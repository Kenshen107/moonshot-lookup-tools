// The twelve "Choose three. You may choose the same mode more than once." Confluences (2026-12-27). Until then every one of them played as Eldrazi
// Confluence. The reader (rules/sevendecks.js) gives them all cmd 'sv_confluence'; each card's own modes are here. Modes and targets are chosen as the
// spell is cast (rules 601.2b-c), carried out in printed order (700.2d), and a spell whose targets are all illegal does nothing (608.2b).
// A plan is [{ m: mode index, c: target }]; c is a permanent, a card in a graveyard, a player or a stack item, by the mode's `t`.
const cfMine = P => P.bf.filter(isCreature);
const cfTheirs = P => foes(P).flatMap(F => F.bf);
const cfBest = list => list.slice().sort((a, b) => permValue(b) - permValue(a))[0] || null;
const cfPerm = (label, ok, ai, run) => ({ label, t: 'perm', ok, ai, run });
const cfAny = (label, ai, run) => ({ label, t: 'none', ai, run });
const cfGy = (label, ok, run) => ({ label, t: 'gy', ok, ai: (P, src, left) => { const c = cfBest(left); return c ? { c, v: 4 + (c.card.cmc || 0) / 2 } : null; }, run });
const cfKill = (label, ok, run, v) => cfPerm(label, ok, (P, src, left) => { const c = cfBest(left.filter(x => x.owner !== P.i)); return c ? { c, v: v || permValue(c) } : null; }, run);
const cfReturn = (P, c) => { if (!c || !P.gy.includes(c)) return; pull(P.gy, c); P.hand.push(c); log(`${c.card.name} returns to ${P.name}'s hand.`); };
const cfFx = e => async (P, src, c) => { await applyEffect(P, e, c ? { o: c } : null, src); };
const cfToken = (n, p, q, name, kw) => cfAny('', () => ({ v: 5 }), cfFx({ t: 'token', n, p, q, name, kw }));
const cfCounter = (label, t, unless) => ({
    label, t, ai: (P, src, left) => { const it = left.filter(x => x.P !== P).pop(); return it ? { c: it, v: 20 } : null; },
    run: async (P, src, it) => { await applyEffect(P, { t: 'counter', unless }, { item: it }, src); }
});
const cfSearch = (label, what) => cfAny(label, () => ({ v: 3 }), async (P, src) => { await applyChoiceEffect(P, { t: 'fetchLand', what, n: 1, bf: true, tapped: true }, src, null); });
const CF = {
    'Brokers Confluence': [
        cfAny('Proliferate', P => ({ v: P.bf.some(x => x.counters > 0 || Object.values(x.ctr || {}).some(n => n > 0)) ? 6 : 1 }), async (P, src) => { await ecProliferate(P, src); }),
        cfPerm('Target creature phases out', isCreature, () => null, async (P, src, c) => { phaseOut(c); }),
        cfCounter('Counter target activated or triggered ability', 'ability')
    ],
    'Cabaretti Confluence': [
        cfPerm('Copy target creature you control; the token gains haste, sacrifice it at the next end step', (c, P) => isCreature(c) && c.owner === P.i,
            (P, src, left) => { const c = cfBest(left); return c ? { c, v: permValue(c) / 2 + 2 } : null; },
            async (P, src, c) => { const tok = tokenCopyOf(P, c.card); tok.cfHaste = true; tok.sick = false; tok.sacAtEnd = G.turn; }),
        cfKill('Exile target artifact or enchantment', c => /\b(Artifact|Enchantment)\b/.test(c.card.type), cfFx({ t: 'exile' })),
        { label: 'Creatures target player controls get +1/+1 and gain first strike', t: 'player', ai: P => (cfMine(P).length ? { c: P, v: 1 + cfMine(P).length } : null),
            run: async (P, src, F) => { for (const c of F.bf.filter(isCreature)) await applyEffect(P, { t: 'pump', p: 1, q: 1, kw: ['first strike'], good: true }, { o: c }, src); } }
    ],
    'Cosmium Confluence': [
        cfSearch('Search your library for a Cave card, put it onto the battlefield tapped', 'cave'),
        cfAny('Put three +1/+1 counters on a Cave you control; it becomes a 0/0 Elemental creature with haste', P => (P.bf.some(x => hasType(x, 'Cave')) ? { v: 7 } : { v: 0 }), async (P, src) => {
            const caves = P.bf.filter(x => hasType(x, 'Cave')); if (!caves.length) return;
            const c = await pickOwn(P, caves, `${src.card.name}: choose a Cave you control`, { rank: (a, b) => (b.counters || 0) - (a.counters || 0) }); if (!c) return;
            const creature = isCreature(c);
            if (!creature) { c.permAnimated = { p: 0, q: 0 }; c.sick = false; }
            c.addedTypes = [...new Set([...(c.addedTypes || []), 'Elemental'])]; c.cfHaste = true;
            putCounters(c, 3, P);
            log(`${c.card.name} is a ${creature ? '' : '0/0 '}Elemental creature with haste. It's still a land.`);
        }),
        cfKill('Destroy target enchantment', c => /\bEnchantment\b/.test(c.card.type), cfFx({ t: 'destroy' }))
    ],
    'Eldrazi Confluence': [
        cfPerm('Target creature gets +3/-3', isCreature, (P, src, left) => { const c = cfBest(left.filter(x => x.owner !== P.i && tou(x) - x.dmg <= 3)); return c ? { c, v: permValue(c) } : null; }, cfFx({ t: 'pump', p: 3, q: -3, kw: [] })),
        cfPerm('Exile target nonland permanent, then return it tapped', c => !/\bLand\b/.test(c.card.type), (P, src, left) => { const c = left.find(x => x.owner === P.i && frEtbValue(x) >= 3); return c ? { c, v: 4 } : null; },
            async (P, src, c) => { await CMD.sv_blinkTapped(P, null, { o: c }, src); }),
        cfAny('Create a 1/1 colorless Eldrazi Scion', () => ({ v: 3 }), async (P, src) => { await applyEffect(P, SV_SCION(1), null, src); })
    ],
    'Fiery Confluence': [
        cfAny('Deals 1 damage to each creature', P => { const dies = F => F.bf.filter(c => isCreature(c) && tou(c) - c.dmg <= 1).reduce((a, c) => a + permValue(c), 0); return { v: foes(P).reduce((a, F) => a + dies(F), 0) - dies(P) }; },
            async (P, src) => { allPerms().filter(isCreature).forEach(c => damage(c, 1, src)); }),
        cfAny('Deals 2 damage to each opponent', () => ({ v: 5 }), async (P, src) => { foes(P).forEach(F => damage(F, 2, src)); }),
        cfKill('Destroy target artifact', c => /\bArtifact\b/.test(c.card.type), cfFx({ t: 'destroy' }))
    ],
    'Maestros Confluence': [
        cfGy('Return target monocolored instant or sorcery card from your graveyard to your hand', c => /\b(Instant|Sorcery)\b/.test(c.card.type) && (c.card.colors || []).length === 1, async (P, src, c) => cfReturn(P, c)),
        cfKill('Target creature gets -3/-3', isCreature, cfFx({ t: 'pump', p: -3, q: -3, kw: [] })),
        { label: 'Goad each creature target player controls', t: 'player', ai: P => { const F = foes(P).slice().sort((a, b) => cfMine(b).length - cfMine(a).length)[0]; return F && cfMine(F).length ? { c: F, v: cfMine(F).length * 2 } : null; },
            run: async (P, src, F) => { F.bf.filter(isCreature).forEach(c => goad(c, P.i, mkUntilNext(P))); } }
    ],
    'Mystic Confluence': [
        cfCounter('Counter target spell unless its controller pays {3}', 'spell', 3),
        cfKill("Return target creature to its owner's hand", isCreature, cfFx({ t: 'bounce' })),
        cfAny('Draw a card', () => ({ v: 4 }), async P => { drawCards(P, 1); })
    ],
    'Obscura Confluence': [
        cfKill('Target creature loses all abilities and has base power and toughness 1/1', isCreature, async (P, src, c) => {
            const subs = (c.card.type.split(' — ')[1] || '').split(' ').filter(Boolean);
            m12Shape(c, 1, 1, subs, [], null, true); log(`${c.card.name} loses all abilities and is a 1/1 until end of turn.`);
        }),
        cfPerm('Target creature connives', isCreature, (P, src, left) => { const c = cfBest(left.filter(x => x.owner === P.i)); return c ? { c, v: 4 } : null; },
            async (P, src, c) => { await applyChoiceEffect(P, { t: 'connive', target: 'creature' }, src, { o: c }); }),
        { label: 'Target player returns a creature card from their graveyard to their hand', t: 'player', ai: P => (P.gy.some(c => /\bCreature\b/.test(c.card.type)) ? { c: P, v: 4 } : null),
            run: async (P, src, F) => {
                const pool = F.gy.filter(c => /\bCreature\b/.test(c.card.type)); if (!pool.length) return;
                cfReturn(F, await pickOwn(F, pool, `${src.card.name}: return a creature card from your graveyard to your hand`));
            } }
    ],
    'Righteous Confluence': [
        cfToken(1, 2, 2, 'white Knight', ['vigilance']),
        cfKill('Exile target enchantment', c => /\bEnchantment\b/.test(c.card.type), cfFx({ t: 'exile' })),
        cfAny('You gain 5 life', P => ({ v: P.life <= 10 ? 7 : 3 }), async P => { gainLifeFor(P, 5); })
    ],
    'Riveteers Confluence': [
        cfAny('You draw a card and you lose 1 life', P => ({ v: P.life > 3 ? 4 : 0 }), async P => { drawCards(P, 1); P.life -= 1; log(`${P.name} ${you(P) ? 'lose' : 'loses'} 1 life.`); }),
        cfAny("Deals 1 damage to each creature and planeswalker you don't control", P => ({ v: cfTheirs(P).filter(c => isCreature(c) && tou(c) - c.dmg <= 1).reduce((a, c) => a + permValue(c), 0) }),
            async (P, src) => { allPerms().filter(c => c.owner !== P.i && (isCreature(c) || /\bPlaneswalker\b/.test(c.card.type))).forEach(c => damage(c, 1, src)); }),
        cfAny('You may put a land card from your hand or graveyard onto the battlefield tapped', P => ({ v: [...P.hand, ...P.gy].some(c => /\bLand\b/.test(c.card.type)) ? 6 : 0 }), async (P, src) => {
            const pool = [...P.gy, ...P.hand].filter(c => /\bLand\b/.test(c.card.type)); if (!pool.length) return;
            const c = await pickOwn(P, pool, `${src.card.name}: you may put a land card from your hand or graveyard onto the battlefield tapped`, { optional: true, rank: () => 0 });
            if (c) putOntoBattlefield(P, c, true);
        })
    ],
    // The same header with four modes and another name
    'Rootcast Apprenticeship': [
        cfPerm('Put two +1/+1 counters on target creature', isCreature, (P, src, left) => { const c = cfBest(left.filter(x => x.owner === P.i)); return c ? { c, v: 5 } : null; }, async (P, src, c) => { putCounters(c, 2, P); }),
        cfPerm('Create a token that\'s a copy of target token you control', (c, P) => !!c.token && c.owner === P.i,
            (P, src, left) => { const c = cfBest(left); return c ? { c, v: permValue(c) } : null; }, async (P, src, c) => { tokenCopyOf(P, c.card); }),
        { label: 'Target player creates a 1/1 green Squirrel', t: 'player', ai: P => ({ c: P, v: 3 }), run: async (P, src, F) => { await applyEffect(F, { t: 'token', n: 1, p: 1, q: 1, name: 'green Squirrel', kw: [] }, null, src); } },
        { label: 'Target opponent sacrifices a nontoken artifact of their choice', t: 'player', ok: (F, P) => F !== P,
            ai: P => { const F = foes(P).find(X => sacCandidates(X, null, 'artifact').some(x => !x.token)); return F ? { c: F, v: 5 } : null; },
            run: async (P, src, F) => {
                const pool = sacCandidates(F, null, 'artifact').filter(x => !x.token); if (!pool.length) return;
                const x = await pickOwn(F, pool, `${src.card.name}: sacrifice a nontoken artifact`, { rank: (a, b) => permValue(a) - permValue(b) }); if (!x) return;
                log(`${F.name} ${you(F) ? 'sacrifice' : 'sacrifices'} ${x.card.name}.`); fire('sacrificed', { o: x }); dieOrLeave(x, 'gy');
            } }
    ],
    'Verdant Confluence': [
        cfPerm('Put two +1/+1 counters on target creature', isCreature, (P, src, left) => { const c = cfBest(left.filter(x => x.owner === P.i)); return c ? { c, v: 5 } : null; }, async (P, src, c) => { putCounters(c, 2, P); }),
        cfGy('Return target permanent card from your graveyard to your hand', c => !/\b(Instant|Sorcery)\b/.test(c.card.type), async (P, src, c) => cfReturn(P, c)),
        cfSearch('Search your library for a basic land card, put it onto the battlefield tapped', 'basic land')
    ],
    'Wretched Confluence': [
        { label: 'Target player draws a card and loses 1 life', t: 'player', ai: P => { const dead = foes(P).find(F => F.life <= 1); return dead ? { c: dead, v: 50 } : P.life > 3 ? { c: P, v: 4 } : null; },
            run: async (P, src, F) => { drawCards(F, 1); F.life -= 1; log(`${F.name} ${you(F) ? 'lose' : 'loses'} 1 life.`); } },
        cfKill('Target creature gets -2/-2', isCreature, cfFx({ t: 'pump', p: -2, q: -2, kw: [] })),
        cfGy('Return target creature card from your graveyard to your hand', c => /\bCreature\b/.test(c.card.type), async (P, src, c) => cfReturn(P, c))
    ]
};

// Is this a legal target for this mode, now or as it was chosen?
function cfLegal(P, src, mode, c) {
    if (!c) return false;
    if (mode.t === 'perm') return onBf(c.uid) && mode.ok(c, P) && targetStillOk({ o: c }, { P, o: src });
    if (mode.t === 'gy') return !gsOn() && P.gy.includes(c) && mode.ok(c);
    if (mode.t === 'player') return !c.out && (!mode.ok || mode.ok(c, P)) && validTargets(P, { target: 'player' }, src).some(t => t.p === c);
    if (mode.t === 'spell') return G.stack.includes(c) && c.o !== src && (c.kind === 'spell' || !!c.copy);
    return G.stack.includes(c) && c.kind === 'trigger' && !c.copy; // an activated or triggered ability
}
function cfPool(P, src, mode) {
    const all = mode.t === 'perm' ? allPerms() : mode.t === 'gy' ? P.gy : mode.t === 'player' ? G.players : G.stack;
    return all.filter(c => cfLegal(P, src, mode, c));
}
const cfIsPerson = P => !P.isAI && (!AUTOPLAY || !!window.__PRE_FORCE);
// The computer: the best mode three times over, one at a time, without pointing two of them at the same thing when it would be wasted
function cfAI(P, src) {
    const modes = CF[src.card.name], plan = [], used = new Set();
    for (let k = 0; k < 3; k++) {
        let best = null;
        modes.forEach((mode, m) => {
            const left = mode.t === 'none' ? null : cfPool(P, src, mode).filter(c => mode.t === 'player' || !used.has(c));
            if (left && !left.length) return;
            const r = mode.ai(P, src, left);
            if (!r) return;
            const v = (r.v || 0) - (mode.t === 'none' ? plan.filter(x => x.m === m).length * 0.5 : 0);
            if (!best || v > best.v) best = { m, c: r.c || null, v };
        });
        if (!best) { const m = modes.findIndex(x => x.t === 'none'); const f = m >= 0 ? { m, c: null } : modes.map((mode, i) => ({ m: i, c: cfPool(P, src, mode)[0] })).find(x => x.c); if (!f) break; best = f; }
        if (best.c && modes[best.m].t !== 'player') used.add(best.c);
        plan.push({ m: best.m, c: best.c });
    }
    return plan.sort((a, b) => a.m - b.m);
}
async function cfTarget(P, src, mode, title) {
    const pool = cfPool(P, src, mode);
    if (!pool.length) return null;
    if (mode.t === 'perm' || mode.t === 'gy') return pickCard(P, pool, `${title}: ${mode.label}`, { required: true });
    if (mode.t === 'player') return frPickPlayer(P, `${title}: ${mode.label}`, pool);
    const names = pool.map((it, i) => `${i + 1}. ${it.name} (${it.P.name})`);
    const w = await pickWord(P, `${title}: ${mode.label}`, names);
    return pool[Math.max(0, names.indexOf(w))];
}
// A person: three modes, each with its target; only modes that have a legal target are offered. false = cancelled.
async function cfChoose(P, src) {
    if (!cfIsPerson(P)) return cfAI(P, src);
    const modes = CF[src.card.name], plan = [];
    for (let k = 0; k < 3; k++) {
        const open = modes.map((mode, m) => ({ mode, m })).filter(x => x.mode.t === 'none' || cfPool(P, src, x.mode).length);
        if (!open.length) break;
        const r = await askMode(P, `${src.card.name}: choose a mode (${k + 1}/3)`, open.map(x => x.mode.label || 'Create a 2/2 white Knight with vigilance'), { cancel: true });
        if (typeof r !== 'number' || r < 0 || !open[r]) return false;
        const { mode, m } = open[r];
        const c = mode.t === 'none' ? null : await cfTarget(P, src, mode, src.card.name);
        if (mode.t !== 'none' && !c) return false;
        plan.push({ m, c });
    }
    return plan.sort((a, b) => a.m - b.m);
}
const cfTargets = plan => plan.filter(x => x.c).map(x => (x.c.uid !== undefined ? { o: x.c } : x.c.hand ? { p: x.c } : { item: x.c }));

PRE_CMD.sv_confluence = cfChoose;
AI_PRE.sv_confluence = cfAI;
CMD_SCORE.sv_confluence = () => 9;
CMD.sv_confluence = async function (P, e, t, src) {
    const modes = CF[src.card.name];
    if (!modes) return;
    const pre = slPre('sv_confluence');
    const plan = (pre && pre.v) || src.cfPlan || await cfChoose(P, src);
    if (!plan) return;
    const aimed = plan.filter(x => modes[x.m].t !== 'none');
    const legal = new Set(aimed.filter(x => cfLegal(P, src, modes[x.m], x.c)));
    if (aimed.length && !legal.size) { log(`${src.card.name} doesn't resolve - its targets are gone or no longer legal (rule 608.2b).`); return; }
    for (const step of plan.slice().sort((a, b) => a.m - b.m)) {
        const mode = modes[step.m];
        if (mode.t === 'none') await mode.run(P, src, null);
        else if (legal.has(step) && (mode.t !== 'perm' || onBf(step.c.uid))) await mode.run(P, src, step.c);
    }
    sba();
};

(function () {
    // Every way of casting one chooses modes and targets first, and the targets count as targets (ward, "becomes the target")
    const cs = castSpell;
    castSpell = async function (P, o) {
        if (o && o.card && CF[o.card.name] && Rx(o).kind !== 'creature') {
            const have = o.multi && o.multi.cmd && o.multi.cmd.sv_confluence;
            const plan = have || await cfChoose(P, o);
            if (!plan) return false;
            o.multi = { pre: [], list: [], ...(o.multi || {}), cmd: { ...((o.multi && o.multi.cmd) || {}), sv_confluence: plan }, tg: { cf: cfTargets(plan) } };
            o.cfPlan = plan; // copies of the spell keep its modes and targets (707.10)
        }
        return cs.apply(this, arguments);
    };
    // A copy keeps the modes; "you may choose new targets" asks for each of them
    const cp = copySpellItem;
    copySpellItem = async function (P, item, opts) {
        const made = await cp.apply(this, arguments);
        const src = item && item.o, plan = src && CF[src.card.name] && ((item.multi && item.multi.cmd && item.multi.cmd.sv_confluence) || src.cfPlan);
        if (made && plan) {
            let next = plan;
            if (opts && opts.retarget && cfIsPerson(P) && plan.some(x => x.c) && await askYes(P, `Copy of ${item.name}: choose new targets?`, { card: src.card, yes: 'New targets', no: 'Same targets' })) {
                next = [];
                for (const x of plan) next.push(x.c ? { m: x.m, c: (await cfTarget(P, src, CF[src.card.name][x.m], `Copy of ${item.name}`)) || x.c } : x);
            }
            made.multi = { pre: [], list: [], cmd: { sv_confluence: next }, tg: { cf: cfTargets(next) } };
        }
        return made;
    };
    // The computer keeps a confluence's counter mode for a spell or ability worth stopping
    const ar = aiRespond;
    aiRespond = function (P, top) {
        const r = ar.apply(this, arguments);
        if (r || !top || top.P === P || P.aiLevel === 'easy') return r;
        const o = P.hand.find(x => CF[x.card.name] && Rx(x).kind === 'instant' && CF[x.card.name].some(m => (m.t === 'spell' && top.kind === 'spell') || (m.t === 'ability' && top.kind === 'trigger' && !top.copy)) && canCastNow(P, x) && canPay(P, x));
        return o && stackThreat(top, P) >= 5 + (P.life > 12 ? 1.5 : 0) ? { o, target: null } : r;
    };
    const hk = has;
    has = function (o, kw) { if (kw === 'haste' && o && o.cfHaste) return true; return hk.apply(this, arguments); };
    const ro = resetObj;
    resetObj = function (o) { if (o) { delete o.cfHaste; delete o.cfPlan; } return ro.apply(this, arguments); };
})();
