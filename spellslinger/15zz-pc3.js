// Spellslinger Duels - engine pieces for Commander precon plan Round 3 (2026-12-17). Wordings: rules/pc3.js. CMD ids start with p3_.
// Decks: Eldrazi Incursion (M3C), Mishra's Burnished Banner (BRC), Chaos Incarnate (SCD), Built From Scratch (C14), Counterpunch (CMD).
// Helpers come from 15zz-pc0.js, 15zz-pc1.js and 15zz-pc2.js.

const p3GethPool = (P, x) => G.players.filter(F => F !== P).flatMap(F => F.gy).filter(c => c.card && /\b(?:Artifact|Creature)\b/.test(c.card.type) && (x === undefined || (c.card.cmc || 0) === x));
const p3GethValue = c => (c.card.cmc || 0) * 2 + (/\bCreature\b/.test(c.card.type) ? (Number(c.card.power) || 0) : 0);
const p3IsLand = o => /\bLand\b/.test(o.card.type);
const p3Colorless = o => (o.card.colors || []).length === 0;

// ---- Filters ----
{
    const pm = permMatches;
    permMatches = function (o, f, P) {
        if (typeof f === 'string' && f.startsWith('p3:')) {
            const k = f.slice(3);
            if (k === 'colored') return (o.card.colors || []).length >= 1;
            if (k === 'nonbasicLand') return p3IsLand(o) && !/\bBasic\b/.test(o.card.type);
            if (k === 'p1Counter') return isCreature(o) && o.counters > 0;
            if (k === 'nonblackCreature') return isCreature(o) && !(o.card.colors || []).includes('B');
            if (k === 'attackingCreature') return isCreature(o) && (G.attackers || []).includes(o.uid);
            if (k === 'myNoncreatureArtifact') return o.owner === P.i && /\bArtifact\b/.test(o.card.type) && !isCreature(o);
            return false;
        }
        return pm.apply(this, arguments);
    };
}
TRIG_FN.p3_myTurnArtLeft = (o, ctx) => !!ctx.o && !!ctx.P && ctx.P.i === o.owner && G.active === o.owner;
TRIG_FN.p3_myNontokenArtToGy = (o, ctx) => !!ctx.o && !ctx.o.token && ctx.o.owner === o.owner && /\bArtifact\b/.test(ctx.o.card.type);
TRIG_FN.myUpkeep = (o, ctx) => !!G && G.active === o.owner; // Into the Wilds (rules/near-precons.js) names this filter; it was never defined, which stopped any game with that card at its upkeep
TRIG_FN.p3_my11Enters = (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && isCreature(ctx.o) && pow(ctx.o) === 1 && tou(ctx.o) === 1;
TRIG_FN.p3_noCreatureDied = () => !!G && G.p3AnyDied !== G.turn;
TRIG_FN.p3_colorlessDies = (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && /\bCreature\b/.test(ctx.o.card.type) && p3Colorless(ctx.o);
COND_EXTRA.push([/^p3: a white creature is attacking$/, () => P => (G.attackers || []).some(u => { const x = onBf(u); return !!x && (x.card.colors || []).includes('W'); })]);
COND_EXTRA.push([/^p3: a noncreature permanent of yours was destroyed by an opponent this turn$/, () => P => P.p3DestroyedTurn === G.turn]);
COND_EXTRA.push([/^p3: an opponent controls four or more lands$/, () => P => foes(P).some(F => F.bf.filter(p3IsLand).length >= 4)]);

// ---- Inversion Behemoth: switch power and toughness until end of turn ----
{
    const pt0 = ptTimed; let busy = false;
    ptTimed = function (o, which) {
        const t = pt0.apply(this, arguments);
        if (busy || !G || !o || o.p3Sw !== G.turn) return t;
        busy = true;
        try {
            const p = basePT(o, 'p') + o.counters + o.tp + buffsOn(o).p + pt0(o, 'p'), q = basePT(o, 'q') + o.counters + o.tq + buffsOn(o).q + pt0(o, 'q');
            return which === 'p' ? t + (q - p) : t + (p - q);
        } finally { busy = false; }
    };
}
FR_MULTI.p3switch = {
    title: 'switch a creature\'s power and toughness',
    pool: P => allPerms().filter(x => frLegalCreature(P, x)),
    max: () => Infinity,
    ai: (P, pool) => pool.filter(c => c.owner === P.i && !c.tapped && tou(c) > pow(c) + 1 && !c.sick)
};

// ---- Watchers: Vile Redeemer (nontoken creatures that died), Kozilek's Return and Vile Redeemer (cast triggers) ----
{
    const f = fire;
    fire = function (ev, ctx = {}) {
        try {
            if (G && ev === 'sacrificed') G.p3SacN = (G.p3SacN || 0) + 1;
            if (G && ev === 'p2destroyedByOpp' && ctx.o && G.players[ctx.o.owner]) G.players[ctx.o.owner].p3DestroyedTurn = G.turn;
            if (G && ev === 'dies' && ctx.o && ctx.o.card && /\bCreature\b/.test(ctx.o.card.type)) G.p3AnyDied = G.turn;
            if (G && !G.over && ev === 'dies' && ctx.o && ctx.o.card && !ctx.o.token && /\bCreature\b/.test(ctx.o.card.type)) {
                const X = (typeof ctrl === 'function' && ctrl(ctx.o)) || G.players[ctx.o.owner];
                if (X) { if (!X.p3DiedTurn || X.p3DiedTurn.turn !== G.turn) X.p3DiedTurn = { turn: G.turn, n: 0 }; X.p3DiedTurn.n++; }
            }
        } catch (err) { /* never let a watcher stop the game */ }
        const r = f.apply(this, arguments);
        try {
            if (G && !G.over && ev === 'cast' && ctx.o && ctx.P && ctx.o.card) {
                if (Rx(ctx.o).p3Redeemer && !lostAbilities(ctx.o)) (G.trigQ = G.trigQ || []).push({ P: ctx.P, o: ctx.o, effects: [cmd('p3_redeemer')] });
                if (/\bCreature\b/.test(ctx.o.card.type) && /\bEldrazi\b/.test(ctx.o.card.type) && (ctx.o.card.cmc || 0) >= 7)
                    ctx.P.gy.filter(c => Rx(c).p3KozReturn).forEach(c => (G.trigQ = G.trigQ || []).push({ P: ctx.P, o: c, effects: [cmd('p3_kozReturn')] }));
            }
        } catch (err) { /* never let a watcher stop the game */ }
        return r;
    };
}

// ---- Ugin, the Ineffable: when the Spirit token leaves, the exiled card goes to its controller's hand ----
{
    const lb = leaveBattlefield;
    leaveBattlefield = function (o, zone) {
        const link = o && o.p3Ugin;
        const wasArt = !!(G && o && o.card && onBf(o.uid) && /\bArtifact\b/.test(o.card.type)), cX = wasArt ? ((typeof ctrl === 'function' && ctrl(o)) || G.players[o.owner]) : null;
        const r = lb.apply(this, arguments);
        if (wasArt && !onBf(o.uid)) fire('p3artLeft', { o, P: cX });
        if (link && !o.p3UginDone) {
            o.p3UginDone = true;
            const X = link.P, c = link.card;
            if (X.exile.includes(c)) { pull(X.exile, c); delete c.faceDown; X.hand.push(c); log(`${X.name} ${you(X) ? 'put' : 'puts'} ${you(X) ? c.card.name : 'the exiled card'} into ${you(X) ? 'your' : 'their'} hand (Ugin's Spirit left the battlefield).`); }
        }
        return r;
    };
}

// ---- Elder Deep-Fiend (emerge) and Blast-Furnace Hellkite (artifact offering): an alternative cost that sacrifices a permanent ----
// Emerge: sacrifice a creature, the emerge cost is reduced by its mana value. Offering: cast it at instant speed by sacrificing an artifact and paying
// the difference in mana costs (mana cost includes color: a color is only reduced by the same color, generic by generic).
const p3SacPool = (P, o, a) => P.bf.filter(x => x !== o && (a.p3Emerge ? isCreature(x) : /\bArtifact\b/.test(x.card.type)));
const p3Reduce = (c, a, sac) => {
    if (a.p3Emerge) return { ...c, generic: Math.max(0, c.generic - (sac.card.cmc || 0)) };
    const sc = parseCost(sac.card.cost || ''), out = { ...c };
    ['W', 'U', 'B', 'R', 'G', 'C'].forEach(k => { out[k] = Math.max(0, (c[k] || 0) - (sc[k] || 0)); });
    out.generic = Math.max(0, c.generic - sc.generic);
    return out;
};
{
    const ao = altOk;
    altOk = function (P, o) {
        const r = ao.apply(this, arguments), a = Rx(o).alt;
        if (r && a && (a.p3Emerge || a.p3Offering)) return p3SacPool(P, o, a).length > 0;
        return r;
    };
    const co = costOf;
    costOf = function (P, o) {
        const c = co.apply(this, arguments), a = Rx(o).alt;
        if (a && (a.p3Emerge || a.p3Offering) && o.altCast && c && typeof c.generic === 'number') {
            const chosen = o.p3Sac;
            const sac = chosen || p3SacPool(P, o, a).map(x => ({ x, c: p3Reduce(c, a, x) })).sort((u, v) => costTotal(u.c) - costTotal(v.c))[0];
            if (chosen) return p3Reduce(c, a, chosen);
            return sac ? sac.c : c;
        }
        return c;
    };
    const cc = canCastNow;
    canCastNow = function (P, o) {
        const a = o && o.card && Rx(o).alt;
        if (a && a.p3Offering && o.altCast) { // offering: any time you could cast an instant
            const r = Rx(o), had = r.flash; r.flash = true;
            try { return cc.apply(this, arguments); } finally { r.flash = had; }
        }
        return cc.apply(this, arguments);
    };
    const cs = castSpell;
    castSpell = async function (P, o, presetTarget) {
        const a = o && o.card && Rx(o).alt;
        if (a && (a.p3Emerge || a.p3Offering) && o.altCast && P.hand.includes(o)) {
            const pool = p3SacPool(P, o, a);
            if (pool.length) {
                let pick;
                if (p0Human(P) && pool.length > 1) pick = await pickCard(P, pool, `${o.card.name}: choose ${a.p3Emerge ? 'a creature' : 'an artifact'} to sacrifice (${a.p3Emerge ? 'emerge' : 'offering'})`, { required: true });
                if (!pick) { // the computer: its cheapest permanent that still lets it afford the spell
                    const val = x => (isCreature(x) ? creatureValue(x) : permValue(x));
                    const sorted = pool.slice().sort((x, y) => val(x) - val(y));
                    pick = sorted.find(x => { o.p3Sac = x; return canPay(P, o); }) || sorted[sorted.length - 1];
                }
                o.p3Sac = pick;
            }
        }
        try { return await cs.apply(this, arguments); }
        finally { if (o) delete o.p3Sac; }
    };
    const pa = payAddCost;
    payAddCost = async function (P, o) {
        const a = o && o.card && Rx(o).alt;
        if (a && (a.p3Emerge || a.p3Offering) && o.altCast && o.p3Sac) {
            const sf = o.p3Sac;
            if (onBf(sf.uid)) { log(`${P.name} ${you(P) ? 'sacrifice' : 'sacrifices'} ${sf.card.name} to ${a.p3Emerge ? 'emerge' : 'offer up'} ${o.card.name}.`); fire('sacrificed', { o: sf, P }); dieOrLeave(sf, 'gy'); }
        }
        return pa.apply(this, arguments);
    };
}

// ---- Mishra's Burnished Banner: statics and hooks ----
ART_TOKENS.scrap = { name: 'Scrap', text: '' };
{
    // Glint Raker: +X/+0, X = the greatest mana value among artifacts you control
    const bp = basePT;
    basePT = function (o, which) {
        let v = bp.apply(this, arguments);
        if (which === 'p' && G && o && o.card && o.owner !== undefined && Rx(o).p3Raker && !lostAbilities(o)) v += Math.max(0, ...G.players[o.owner].bf.filter(x => /\bArtifact\b/.test(x.card.type)).map(x => x.card.cmc || 0));
        return v;
    };
    // Blast-Furnace Hellkite: creatures attacking your opponents have double strike
    const hov = svHasOv;
    svHasOv = function (o, k) {
        if (k === 'double strike' && G && o && o.card && (G.attackers || []).includes(o.uid)) {
            const to = o.atkTo != null ? o.atkTo : G.defender;
            if (to != null && G.players.some(X => X.i !== to && !X.out && X.bf.some(a => Rx(a).p3Blast && !lostAbilities(a)))) return true;
        }
        return hov.apply(this, arguments);
    };
    // Wondrous Crucible: permanents you control have ward {2}
    const wc = wardCheck;
    wardCheck = function (P, target, name) {
        const ok = wc.apply(this, arguments);
        if (!ok || !target || !target.o) return ok;
        const X = (typeof ctrl === 'function' && ctrl(target.o)) || G.players[target.o.owner];
        if (!X || X === P) return ok;
        const k = X.bf.filter(a => Rx(a).p3CrucibleWard && !lostAbilities(a)).length;
        if (!k) return ok;
        const w = 2 * k, plan = planPayment(P, { generic: w, W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 });
        if (plan) { plan.forEach(s => tapSource(P, s)); log(`${P.name} ${you(P) ? 'pay' : 'pays'} ward {${w}} for ${target.o.card.name} (Wondrous Crucible).`); return true; }
        log(`${name} is countered by ward - ${P.name} can't pay {${w}} (Wondrous Crucible).`);
        return false;
    };
    // Strionic Resonator: copy target triggered ability you control
    const vt = validTargets;
    validTargets = function (P, e, src) {
        let out = vt.apply(this, arguments);
        if (e && e.target === 'p3_myTrigger') out = G.stack.filter(it => it.kind === 'trigger' && !it.ability && !it.copy && it.P === P && it.o && it.o.card).map(item => ({ item }));
        return out;
    };
    // Ashnod the Uncaring and Smelting Vat: abilities whose costs sacrificed permanents
    const ac = activate;
    activate = async function (P, o, a, presetTarget, presetX) {
        if (P.isAI && presetX === undefined && (a.effects || []).some(e => e && e.id === 'p3_geth')) { // the computer chooses X from what is in the graveyards
            const mx = maxActX(P, o, a), pool = p3GethPool(P).filter(c => (c.card.cmc || 0) <= mx).sort((u, v) => p3GethValue(v) - p3GethValue(u));
            if (!pool.length) return false;
            presetX = pool[0].card.cmc || 0;
        }
        const ctx = { P, o, a, before: new Set(P.bf.map(x => x.uid)), len0: G.stack.length, done: false };
        const prev = G.p3Act; G.p3Act = ctx;
        try { return await ac.call(this, P, o, a, presetTarget, presetX); }
        finally { G.p3Act = prev; }
    };
    // the ability has just been put on the stack (activate settles right after): add Smelting Vat's sacrificed mana value and Ashnod's triggers
    const st = settle;
    settle = function () { // (not async: it returns the base promise itself, so the order of everything else is unchanged)
        const ctx = G && G.p3Act;
        if (ctx && !ctx.done && G.stack.length > ctx.len0) {
            const item = G.stack[G.stack.length - 1];
            if (item && item.ability && item.o === ctx.o) {
                ctx.done = true;
                try {
                    if (ctx.a.p3RemoveAll) { const n = Math.max(0, ctx.o.counters); ctx.o.counters -= n; item.multi = { ...(item.multi || { pre: [], list: [] }), cmd: { ...((item.multi && item.multi.cmd) || {}), p3_vishN: n } }; log(`${ctx.o.card.name}: ${n} +1/+1 counter${n === 1 ? '' : 's'} removed (cost).`); }
                } catch (err) { /* never stop the game */ }
                try {
                    if ([...ctx.before].some(u => !onBf(u))) { // a permanent was sacrificed (or otherwise left) to pay for it
                        if ((ctx.a.effects || []).some(e => e && e.id === 'p3_vishGrow')) item.multi = { ...(item.multi || { pre: [], list: [] }), cmd: { ...((item.multi && item.multi.cmd) || {}), p3_vishPow: G.lastSacPow || 0 } };
                        if ((ctx.a.effects || []).some(e => e && e.id === 'p3_vat')) item.multi = { ...(item.multi || { pre: [], list: [] }), cmd: { ...((item.multi && item.multi.cmd) || {}), p3_vat: G.lastSacMv || 0 } };
                        if (ctx.o.card && /\b(?:Artifact|Creature)\b/.test(ctx.o.card.type))
                            ctx.P.bf.filter(x => Rx(x).p3Ashnod && !lostAbilities(x)).forEach(x => G.stack.push({ id: stackSeq++, kind: 'trigger', o: x, P: ctx.P, target: null, raw: { ashItem: item }, effects: [cmd('p3_ashnod')], name: `${x.card.name}'s trigger` }));
                    }
                } catch (err) { /* never let a watcher stop the game */ }
            }
        }
        return st.apply(this, arguments);
    };
}

Object.assign(CMD, {
    // ----- Azlask, the Swelling Scourge -----
    p3_azlask(P) {
        const X = P.exp || 0;
        P.bf.filter(isCreature).forEach(c => {
            c.tp += X; c.tq += X;
            if (hasType(c, 'Scion') || hasType(c, 'Spawn')) { c.tkw.push('indestructible'); c.sx_annihTurn = G.turn; }
        });
        log(`${P.name}'s creatures get +${X}/+${X} until end of turn; their Scions and Spawns gain indestructible and annihilator 1.`);
    },
    // ----- Angelic Aberration: sacrifice any number of small creatures, make that many 4/4 Angels -----
    async p3_aberration(P, e, t, src) {
        const pool = P.bf.filter(c => isCreature(c) && (basePT(c, 'p') <= 1 || basePT(c, 'q') <= 1));
        if (!pool.length) return;
        const picks = p0Human(P) ? await jvPickSeveral(P, pool, `${src.card.name}: sacrifice a creature with base power or toughness 1 or less`, pool.length) : pool.filter(c => creatureValue(c) <= 6);
        const gone = picks.filter(c => onBf(c.uid));
        gone.forEach(c => { fire('sacrificed', { o: c, P }); dieOrLeave(c, 'gy'); });
        if (!gone.length) return;
        log(`${P.name} ${you(P) ? 'sacrifice' : 'sacrifices'} ${gone.map(c => c.card.name).join(', ')}.`);
        await applyEffect(P, { t: 'token', n: gone.length, p: 4, q: 4, name: 'colorless Eldrazi Angel', kw: ['flying', 'vigilance'], text: '' }, null, src);
    },
    // ----- Inversion Behemoth -----
    p3_switch(P, e, t, src) {
        const m = G.curMulti || { list: [] };
        const list = (m.list || []).filter(x => onBf(x.uid) && isCreature(x) && slLegal(P, x));
        list.forEach(x => { x.p3Sw = G.turn; });
        if (list.length) log(`${src.card.name} switches the power and toughness of ${list.map(x => x.card.name).join(', ')} until end of turn.`);
    },
    // ----- Ugin, the Ineffable: +1 -----
    async p3_ugin(P, e, t, src) {
        const c = P.library.pop();
        if (c) { c.faceDown = true; P.exile.push(c); log(`${P.name} ${you(P) ? 'exile' : 'exiles'} the top card of ${you(P) ? 'your' : 'their'} library face down${you(P) ? ` (${c.card.name})` : ''}.`); }
        await applyEffect(P, { t: 'token', n: 1, p: 2, q: 2, name: 'colorless Spirit', kw: [] }, null, src);
        const tok = G.lastMade;
        if (c && tok && onBf(tok.uid)) tok.p3Ugin = { card: c, P };
        else if (c && P.exile.includes(c)) { pull(P.exile, c); delete c.faceDown; P.hand.push(c); } // the token already left: the card goes to your hand
    },
    // ----- Ugin's Insight -----
    async p3_insight(P, e, t, src) {
        const X = Math.max(0, ...P.bf.map(o => o.card.cmc || 0));
        await applyChoiceEffect(P, { t: 'scry', n: X }, src);
        drawCards(P, 3);
    },
    // ----- Kozilek's Return (from the graveyard) -----
    async p3_kozReturn(P, e, t, src) {
        if (!P.gy.includes(src)) return;
        const all = allPerms().filter(isCreature);
        const mine = all.filter(c => c.owner === P.i).reduce((a, c) => a + creatureValue(c), 0), theirs = all.filter(c => c.owner !== P.i).reduce((a, c) => a + creatureValue(c), 0);
        const go = p0Human(P) ? await askYes(P, `${src.card.name}: exile it from your graveyard to deal 5 damage to each creature?`, { card: src.card, yes: 'Exile it', no: 'No' }) : theirs > mine;
        if (!go || !P.gy.includes(src)) return;
        pull(P.gy, src); P.exile.push(src);
        log(`${P.name} ${you(P) ? 'exile' : 'exiles'} ${src.card.name} from ${you(P) ? 'your' : 'their'} graveyard: it deals 5 damage to each creature.`);
        allPerms().filter(isCreature).forEach(c => damage(c, 5, src));
    },
    // ----- Vile Redeemer -----
    async p3_redeemer(P, e, t, src) {
        const n = P.p3DiedTurn && P.p3DiedTurn.turn === G.turn ? P.p3DiedTurn.n : 0;
        if (!(await mayPay(P, '{C}', `${src.card.name}: pay {C} to create ${n} Eldrazi Scion token${n === 1 ? '' : 's'}?`, src, n > 0))) return;
        if (n > 0) await applyEffect(P, SV_SCION(n), null, src);
    },
    // ----- Ulamog's Nullifier -----
    async p3_nullifier(P, e, t, src) {
        const pool = G.players.filter(X => X !== P).flatMap(X => X.exile.filter(c => c.card).map(c => ({ c, X })));
        if (pool.length < 2) return;
        let picks;
        if (p0Human(P)) {
            if (!(await askYes(P, `${src.card.name}: put two cards your opponents own from exile into their graveyards to counter the spell?`, { card: src.card, yes: 'Do it', no: 'No' }))) return;
            picks = await jvPickSeveral(P, pool.map(x => x.c), `${src.card.name}: put into its owner's graveyard`, 2);
            if (picks.length < 2) return;
            picks = picks.map(c => pool.find(x => x.c === c));
        } else picks = pool.slice(0, 2);
        picks.forEach(({ c, X }) => { pull(X.exile, c); delete c.faceDown; X.gy.push(c); });
        log(`${P.name} ${you(P) ? 'put' : 'puts'} ${picks.map(x => x.c.card.name).join(' and ')} into their owners' graveyards.`);
        if (t && t.item) await applyEffect(P, { t: 'counter' }, t, src);
    },
    // ----- Ancient Stirrings -----
    async p3_stirrings(P, e, t, src) {
        const top = [];
        for (let k = 0; k < 5 && P.library.length; k++) top.push(P.library.pop());
        if (!top.length) return;
        log(`${P.name} ${you(P) ? 'look' : 'looks'} at the top ${top.length} cards of ${you(P) ? 'your' : 'their'} library.`);
        const ok = top.filter(c => (c.card.colors || []).length === 0);
        let take = null;
        if (ok.length) take = p0Human(P) ? await pickCard(P, ok, `${src.card.name}: reveal a colorless card to put into your hand`, { required: false }) : ok.slice().sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
        if (take) { pull(top, take); P.hand.push(take); log(`${P.name} ${you(P) ? 'reveal' : 'reveals'} ${take.card.name} and put${you(P) ? '' : 's'} it into ${you(P) ? 'your' : 'their'} hand.`); }
        // the rest go to the bottom in any order (the library's bottom is index 0)
        const order = [];
        const rest = top.slice();
        while (rest.length > 1 && p0Human(P)) {
            const c = await pickCard(P, rest, `${src.card.name}: put on the bottom of your library (${order.length + 1} of ${top.length - (take ? 1 : 0)}; the first goes lowest)`, { required: true });
            order.push(c); pull(rest, c);
        }
        order.push(...rest);
        P.library.unshift(...order);
    }
});

Object.assign(CMD_SCORE, {
    p3_azlask: P => ((P.exp || 0) >= 2 && P.bf.filter(isCreature).length >= 3 ? 4 : 0),
    p3_ugin: P => 6,
    p3_insight: P => (P.library.length > 8 ? 6 : 0),
    p3_stirrings: P => (P.library.length > 6 ? 3 : 0)
});

// ---- Mishra's Burnished Banner: choices made as the ability goes on the stack ----
Object.assign(PRE_CMD, {
    async p3_geth(P, src, e) {
        const pool = p3GethPool(P, e.n || 0);
        if (!pool.length) { toast(`${src.card.name}: no artifact or creature card with mana value ${e.n || 0} in an opponent's graveyard.`); return false; }
        return pool.length === 1 ? pool[0] : await pickCard(P, pool, `${src.card.name}: choose an artifact or creature card with mana value ${e.n || 0} in an opponent's graveyard`, { required: true });
    }
});
Object.assign(AI_PRE, { p3_geth: (P, src, e) => p3GethPool(P, e.n || 0).sort((u, v) => p3GethValue(v) - p3GethValue(u))[0] || null });

Object.assign(CMD, {
    // ----- Geth, Lord of the Vault -----
    async p3_geth(P, e, t, src) {
        const X = e.n || 0, sel = slPre('p3_geth');
        const c = (sel && sel.v) || p3GethPool(P, X).sort((u, v) => p3GethValue(v) - p3GethValue(u))[0];
        const F = c && G.players.find(Q => Q !== P && gsT(Q.gy).includes(c));
        if (!F || (c.card.cmc || 0) !== X) return; // the target is gone
        pull(F.gy, c); resetObj(c); c.realOwner = c.owner; c.owner = P.i; c.enteredTurn = G.turn; c.tapped = true; P.bf.push(c);
        log(`${c.card.name} enters the battlefield tapped under ${you(P) ? 'your' : `${P.name}'s`} control.`);
        fire('enters', { o: c });
        if (Rx(c).etb.length) (G.trigQ = G.trigQ || []).push({ P, o: c, effects: Rx(c).etb });
        doMill(F, X);
    },
    // ----- Workshop Elders -----
    async p3_elders(P, e, t, src) {
        const x = t && t.o;
        if (!x || !onBf(x.uid) || isCreature(x) || !/\bArtifact\b/.test(x.card.type)) return;
        if (p0Human(P) && !(await askYes(P, `${src.card.name}: make ${x.card.name} a 0/0 artifact creature with four +1/+1 counters?`, { card: src.card, yes: 'Do it', no: 'No' }))) return;
        x.permAnimated = { p: 0, q: 0 };
        const got = putCounters(x, 4, P);
        log(`${x.card.name} becomes a 0/0 artifact creature with ${got} +1/+1 counters.`);
    },
    // ----- Ashnod the Uncaring -----
    async p3_ashnod(P, e, t, src) {
        const it = G.ctxRaw && G.ctxRaw.ashItem; if (!it || !G.stack.includes(it)) return;
        if (p0Human(P) && !(await askYes(P, `${src.card.name}: copy ${it.name}?`, { card: src.card, yes: 'Copy it', no: 'No' }))) return;
        await CMD.fr_echo(P, e, { item: it }, src);
    },
    // ----- Glint Raker -----
    async p3_raker(P, e, t, src) {
        const n = (G.ctxRaw && G.ctxRaw.n) || 0;
        if (n <= 0 || !P.library.length) return;
        if (p0Human(P) ? !(await askYes(P, `${src.card.name}: reveal ${n} card${n === 1 ? '' : 's'} from the top of your library?`, { card: src.card, yes: 'Reveal', no: 'No' })) : P.library.length <= n + 6) return;
        const top = [];
        for (let k = 0; k < n && P.library.length; k++) top.push(P.library.pop());
        log(`${P.name} ${you(P) ? 'reveal' : 'reveals'} ${top.map(c => c.card.name).join(', ')}.`);
        const arts = top.filter(c => /\bArtifact\b/.test(c.card.type));
        let take = null;
        if (arts.length) take = p0Human(P) && arts.length > 1 ? await pickCard(P, arts, `${src.card.name}: put an artifact card into your hand`, { required: true }) : arts.slice().sort((u, v) => (v.card.cmc || 0) - (u.card.cmc || 0))[0];
        if (take) { pull(top, take); P.hand.push(take); log(`${P.name} put${you(P) ? '' : 's'} ${take.card.name} into ${you(P) ? 'your' : 'their'} hand.`); }
        if (top.length) P.gy.push(...top);
    },
    // ----- Terisiare's Devastation -----
    p3_devast(P, e, t, src) {
        const X = G.curX || 0;
        if (X > 0) { P.life -= X; P.lostTurn = G.turn; fire('loseLife', { P, n: X }); log(`${P.name} ${you(P) ? 'lose' : 'loses'} ${X} life.`); }
        for (let k = 0; k < X; k++) { const p = makeArtifactToken(P, 'powerstone'); p.tapped = true; }
        const n = P.bf.filter(x => /\bArtifact\b/.test(x.card.type)).length;
        allPerms().filter(isCreature).forEach(c => { c.tp -= n; c.tq -= n; });
        log(`All creatures get -${n}/-${n} until end of turn (${n} artifact${n === 1 ? '' : 's'}).`);
    },
    // ----- Farid, Enterprising Salvager -----
    p3_scrap(P) { makeArtifactToken(P, 'scrap'); log(`${P.name} ${you(P) ? 'create' : 'creates'} a Scrap token.`); },
    async p3_rummage(P, e, t, src) {
        if (P.hand.length) { noteDiscard(P, 1); const d = await chooseDiscard(P, src ? src.card.name : 'Discard'); if (d) { pull(P.hand, d); P.gy.push(d); d.discardTurn = G.turn; log(`${P.name} ${you(P) ? 'discard' : 'discards'} ${d.card.name}.`); } }
        drawCards(P, 1);
    },
    // ----- Smelting Vat -----
    async p3_vat(P, e, t, src) {
        const sel = slPre('p3_vat'), mv = sel ? sel.v : (G.lastSacMv || 0);
        const top = [];
        for (let k = 0; k < 8 && P.library.length; k++) top.push(P.library.pop());
        if (!top.length) return;
        log(`${P.name} ${you(P) ? 'reveal' : 'reveals'} ${top.map(c => c.card.name).join(', ')}.`);
        const cands = top.filter(c => /\bArtifact\b/.test(c.card.type) && !/\bCreature\b/.test(c.card.type) && (c.card.cmc || 0) <= mv);
        let picks = [];
        if (cands.length) {
            if (p0Human(P)) picks = await jvPickSeveral(P, cands, `${src.card.name}: put onto the battlefield (total mana value ${mv} or less)`, 2, (c, chosen) => (c.card.cmc || 0) + chosen.reduce((a, x) => a + (x.card.cmc || 0), 0) <= mv);
            else {
                let best = [];
                const val = l => l.reduce((a, x) => a + (x.card.cmc || 0) + 1, 0);
                for (let i = 0; i < cands.length; i++) {
                    if (val([cands[i]]) > val(best)) best = [cands[i]];
                    for (let j = i + 1; j < cands.length; j++) if ((cands[i].card.cmc || 0) + (cands[j].card.cmc || 0) <= mv && val([cands[i], cands[j]]) > val(best)) best = [cands[i], cands[j]];
                }
                picks = best;
            }
        }
        picks.forEach(c => { pull(top, c); reanimateFromLib(P, P, c); });
        shuffle(top); P.library.unshift(...top);
        if (top.length) log(`${P.name} put${you(P) ? '' : 's'} the rest on the bottom of ${you(P) ? 'your' : 'their'} library in a random order.`);
    },
    // ----- Wondrous Crucible -----
    async p3_crucible(P, e, t, src) {
        doMill(P, 2);
        const pool = P.gy.filter(c => !/\bLand\b/.test(c.card.type));
        if (!pool.length) return;
        const c = pool[rand(pool.length)];
        pull(P.gy, c); P.exile.push(c);
        log(`${P.name} ${you(P) ? 'exile' : 'exiles'} ${c.card.name} at random from ${you(P) ? 'your' : 'their'} graveyard.`);
        if (p0Human(P) && !(await askYes(P, `${src.card.name}: cast a copy of ${c.card.name} without paying its mana cost?`, { card: c.card, yes: 'Cast the copy', no: 'No' }))) return;
        await castCopyFree(P, c.card);
    }
});
Object.assign(CMD_SCORE, { p3_geth: P => (p3GethPool(P).length ? 5 : 0), p3_vat: P => (P.library.length > 10 ? 4 : 0), p3_devast: () => 0, p3_rummage: () => 1 });

// ===== Chaos Incarnate (SCD) =====
const p3Players = () => G.players.filter(X => !X.out);
const p3ProfaneModes = X => [`Target player loses ${X} life`, `Return target creature card with mana value ${X} or less from your graveyard to the battlefield`, `Target creature gets -${X}/-${X} until end of turn`, `Up to ${X} target creatures gain fear until end of turn`];
FR_MULTI.p3profane = { title: 'Profane Command', pool: () => [], max: () => 1, ai: () => [] };
const p3ProfaneLegal = (P, X) => [true, gsT(P.gy).some(c => /\bCreature\b/.test(c.card.type) && (c.card.cmc || 0) <= X), allPerms().some(c => isCreature(c) && slLegal(P, c)), true];
async function p3ProfaneChoose(P, src, X) {
    X = X || 0; const name = src && src.card ? src.card.name : 'Profane Command', names = p3ProfaneModes(X), legal = p3ProfaneLegal(P, X), chosen = [];
    for (let k = 0; k < 2; k++) {
        const opts = [0, 1, 2, 3].filter(i => legal[i] && !chosen.includes(i));
        const pick = await askMode(P, `${name}: choose two modes (${k + 1} of 2)`, opts.map(i => names[i]));
        if (pick === null || pick === undefined || pick < 0) return null;
        chosen.push(opts[pick]);
    }
    chosen.sort((a, b) => a - b);
    const out = { modes: chosen, list: [] };
    for (const i of chosen) {
        if (i === 0) { const ps = p3Players(); const k = await askMode(P, `${name}: target player loses ${X} life`, ps.map(q => (q === P ? 'You' : q.name))); out.p = ps[k >= 0 ? k : 0]; }
        if (i === 1) out.card = await pickCard(P, gsT(P.gy).filter(c => /\bCreature\b/.test(c.card.type) && (c.card.cmc || 0) <= X), `${name}: return a creature card with mana value ${X} or less`, { required: true });
        if (i === 2) out.c = await pickCard(P, allPerms().filter(c => isCreature(c) && slLegal(P, c)), `${name}: target creature gets -${X}/-${X}`, { required: true });
        if (i === 3) {
            const pool = allPerms().filter(c => isCreature(c) && slLegal(P, c)); out.fear = [];
            for (let k = 0; k < X && pool.length; k++) { const c = await pickCard(P, pool, `${name}: target creature gains fear (${k + 1} of up to ${X}; skip to stop)`, {}); if (!c) break; out.fear.push(c); pool.splice(pool.indexOf(c), 1); }
        }
    }
    return out;
}
function p3ProfaneAI(P, src, X) {
    X = X || 0; const legal = p3ProfaneLegal(P, X);
    const foesC = allPerms().filter(c => isCreature(c) && ctrl(c) !== P && slLegal(P, c)).sort((a, b) => creatureValue(b) - creatureValue(a));
    const killable = foesC.find(c => tou(c) - c.dmg <= X);
    const gyBest = P.gy.filter(c => /\bCreature\b/.test(c.card.type) && (c.card.cmc || 0) <= X).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
    const weak = foes(P).slice().sort((a, b) => a.life - b.life)[0];
    const score = [weak ? (X >= weak.life ? 100 : X * 0.8) : 0, gyBest ? (gyBest.card.cmc || 0) * 1.5 + 2 : -1, killable ? creatureValue(killable) + 1 : -1, P.bf.filter(isCreature).length * 0.4];
    const modes = [0, 1, 2, 3].filter(i => legal[i]).sort((a, b) => score[b] - score[a]).slice(0, 2).sort((a, b) => a - b);
    const out = { modes, list: [] };
    if (modes.includes(0)) out.p = weak || G.players.find(q => q !== P && !q.out);
    if (modes.includes(1)) out.card = gyBest;
    if (modes.includes(2)) out.c = killable || foesC[0] || null;
    if (modes.includes(3)) out.fear = P.bf.filter(c => isCreature(c) && !c.sick).slice(0, X);
    return out;
}
{
    const fc = frMultiChoose, fa = frMultiAI;
    frMultiChoose = async function (P, src, kind, x) { if (kind === 'p3profane') return p3ProfaneChoose(P, src, x); return fc.apply(this, arguments); };
    frMultiAI = function (P, src, kind, x) { if (kind === 'p3profane') return p3ProfaneAI(P, src, x); return fa.apply(this, arguments); };
}
// Rakshasa Debaser: the creature card is chosen as the attack trigger goes on the stack
const p3DefenderOf = (P, src) => (src && src.atkTo !== undefined && src.atkTo !== null && G.players[src.atkTo]) || G.players[G.defender] || foes(P)[0];
Object.assign(PRE_CMD, {
    async p3_debaser(P, src) {
        const D = p3DefenderOf(P, src); const pool = D ? gsT(D.gy).filter(c => /\bCreature\b/.test(c.card.type)) : [];
        if (!pool.length) return false;
        return pool.length === 1 ? pool[0] : await pickCard(P, pool, `${src.card.name}: put a creature card from ${D.name === 'You' ? 'your' : D.name + "'s"} graveyard onto the battlefield under your control`, { required: true });
    }
});
Object.assign(AI_PRE, { p3_debaser: (P, src) => { const D = p3DefenderOf(P, src); return (D ? gsT(D.gy).filter(c => /\bCreature\b/.test(c.card.type)) : []).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] || null; } });

Object.assign(CMD, {
    // ----- Dredge the Mire -----
    async p3_dredgeMire(P, e, t, src) {
        const picks = [];
        for (const F of foes(P)) {
            const pool = F.gy.filter(c => /\bCreature\b/.test(c.card.type));
            if (!pool.length) continue;
            const c = p0Human(F) ? await pickCard(F, pool, `${src.card.name}: choose a creature card in your graveyard (${P.name} puts it onto the battlefield)`, { required: true }) : pool.slice().sort((a, b) => (a.card.cmc || 0) - (b.card.cmc || 0))[0];
            if (c) picks.push({ F, c });
        }
        picks.forEach(({ F, c }) => { if (F.gy.includes(c)) reanimateFrom(P, F, c); });
    },
    // ----- Profane Command -----
    async p3_profane(P, e, t, src) {
        const X = typeof e.n === 'number' ? e.n : (G.curX || 0);
        const m = (G.curMulti && G.curMulti.modes) ? G.curMulti : await frMultiChoose(P, src, 'p3profane', X);
        if (!m || !m.modes) return;
        for (const i of m.modes) {
            if (i === 0 && m.p && !m.p.out) { m.p.life -= X; m.p.lostTurn = G.turn; fire('loseLife', { P: m.p, n: X }); log(`${m.p.name} ${you(m.p) ? 'lose' : 'loses'} ${X} life.`); }
            if (i === 1 && m.card && gsT(P.gy).includes(m.card) && (m.card.card.cmc || 0) <= X) reanimateFrom(P, P, m.card);
            if (i === 2 && m.c && onBf(m.c.uid) && isCreature(m.c)) { m.c.tp -= X; m.c.tq -= X; log(`${m.c.card.name} gets -${X}/-${X} until end of turn.`); }
            if (i === 3) (m.fear || []).filter(c => onBf(c.uid) && isCreature(c)).forEach(c => { c.tkw.push('fear'); log(`${c.card.name} gains fear until end of turn.`); });
        }
    },
    // ----- Rakshasa Debaser -----
    p3_debaser(P, e, t, src) {
        const sel = slPre('p3_debaser'), c = sel && sel.v;
        const D = c && G.players.find(Q => gsT(Q.gy).includes(c));
        if (D) reanimateFrom(P, D, c);
    },
    // ----- Reign of the Pit -----
    async p3_reign(P, e, t, src) {
        let total = 0; const order = G.players.filter(X => !X.out);
        const i0 = order.indexOf(P); const seq = [...order.slice(i0), ...order.slice(0, i0)];
        const picks = [];
        for (const Q of seq) { if (!Q.bf.some(isCreature)) continue; const f = await chooseSac(Q, src, 'creature', src.card.name); if (f) picks.push({ Q, f, pw: Math.max(0, pow(f)) }); }
        picks.forEach(({ Q, f, pw }) => { if (onBf(f.uid)) { total += pw; fire('sacrificed', { o: f, P: Q }); dieOrLeave(f, 'gy'); log(`${Q.name} ${you(Q) ? 'sacrifice' : 'sacrifices'} ${f.card.name}.`); } });
        sba();
        await applyEffect(P, { t: 'token', n: 1, p: total, q: total, name: 'black Demon', kw: ['flying'], text: '' }, null, src);
    },
    // ----- Scythe Specter -----
    async p3_specter(P, e, t, src) {
        const chosen = [];
        for (const F of foes(P)) {
            if (!F.hand.length) continue;
            const d = await chooseDiscard(F, src.card.name);
            if (d) chosen.push({ F, d });
        }
        if (!chosen.length) return;
        noteDiscard && chosen.forEach(({ F }) => noteDiscard(F, 1));
        chosen.forEach(({ F, d }) => { if (F.hand.includes(d)) { pull(F.hand, d); F.gy.push(d); d.discardTurn = G.turn; log(`${F.name} ${you(F) ? 'discard' : 'discards'} ${d.card.name}.`); } });
        const top = Math.max(...chosen.map(x => x.d.card.cmc || 0));
        chosen.filter(x => (x.d.card.cmc || 0) === top && top > 0).forEach(({ F }) => { F.life -= top; F.lostTurn = G.turn; fire('loseLife', { P: F, n: top }); log(`${F.name} ${you(F) ? 'lose' : 'loses'} ${top} life.`); });
    },
    // ----- Titan Hunter -----
    p3_hunter(P, e, t, src) {
        if (G.p3AnyDied === G.turn) return; // the intervening "if" is checked again as it resolves
        const X = G.players[G.active]; if (!X || X.out) return;
        log(`${src.card.name} deals 4 damage to ${X.name}.`);
        damage(X, 4, src);
    },
    // ----- Geode Rager -----
    p3_rager(P, e, t, src) {
        const Q = t && t.p; if (!Q) return;
        const cs = Q.bf.filter(isCreature); cs.forEach(c => goad(c, P.i, nextTurnOf(P)));
        log(`${src.card.name} goads each creature ${Q.name === 'You' ? 'you control' : `${Q.name} controls`}.`);
    },
    // ----- Wild Ricochet -----
    async p3_ricochet(P, e, t, src) {
        const it = t && t.item; if (!it || !G.stack.includes(it)) return;
        const te = withX(spellEffects(it.o), it.x).find(needsTarget);
        if (te && p0Human(P)) {
            const valid = validTargets(it.P, te, it.o);
            if (valid.length > 1 && await askYes(P, `${src.card.name}: choose a new target for ${it.name}?`, { card: it.o.card, yes: 'New target', no: 'Keep it' })) {
                const k = await askMode(P, `${it.name}: new target`, valid.map(v => targetName(v)));
                if (k !== null && k !== undefined && k >= 0 && valid[k]) it.target = valid[k];
            }
        }
        await copySpellItem(P, it, { retarget: true });
    },
    // ----- Wildfire Devils -----
    async p3_devils(P, e, t, src) {
        const Q = p3Players()[rand(p3Players().length)]; if (!Q) return;
        log(`${src.card.name}: ${Q.name} is chosen at random.`);
        const pool = Q.gy.filter(c => /\b(?:Instant|Sorcery)\b/.test(c.card.type)); if (!pool.length) return;
        const c = p0Human(Q) && pool.length > 1 ? await pickCard(Q, pool, `${src.card.name}: exile an instant or sorcery card from your graveyard`, { required: true }) : pool.slice().sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
        pull(Q.gy, c); Q.exile.push(c);
        log(`${Q.name} ${you(Q) ? 'exile' : 'exiles'} ${c.card.name}.`);
        if (p0Human(P) && !(await askYes(P, `${src.card.name}: cast a copy of ${c.card.name} without paying its mana cost?`, { card: c.card, yes: 'Cast the copy', no: 'No' }))) return;
        await castCopyFree(P, c.card);
    },
    // ----- Indulgent Tormentor -----
    async p3_tormentor(P, e, t, src) {
        const Q = t && t.p; if (!Q || Q.out) { drawCards(P, 1); return; }
        const sac = Q.bf.filter(isCreature);
        let how = 'draw';
        if (p0Human(Q)) {
            const opts = ['Let them draw a card']; if (sac.length) opts.push('Sacrifice a creature'); if (Q.life > 3) opts.push('Pay 3 life');
            const k = await askMode(Q, `${src.card.name}: ${P.name} draws a card unless you sacrifice a creature or pay 3 life`, opts);
            const lab = opts[k >= 0 ? k : 0]; how = lab.startsWith('Sacrifice') ? 'sac' : lab.startsWith('Pay') ? 'life' : 'draw';
        } else {
            const cheap = sac.slice().sort((a, b) => creatureValue(a) - creatureValue(b))[0];
            if (cheap && (cheap.token || creatureValue(cheap) <= 2.5)) how = 'sac'; else if (Q.life > 18) how = 'life';
        }
        if (how === 'sac' && sac.length) { const f = await chooseSac(Q, src, 'creature', src.card.name); if (f) { fire('sacrificed', { o: f, P: Q }); dieOrLeave(f, 'gy'); log(`${Q.name} ${you(Q) ? 'sacrifice' : 'sacrifices'} ${f.card.name}.`); return; } }
        if (how === 'life' && Q.life > 3) { Q.life -= 3; Q.lostTurn = G.turn; fire('loseLife', { P: Q, n: 3 }); log(`${Q.name} ${you(Q) ? 'pay' : 'pays'} 3 life.`); return; }
        drawCards(P, 1);
    },
    // ----- Explosion of Riches -----
    async p3_explosion(P, e, t, src) {
        const hit = () => { const fs = foes(P); if (!fs.length) return; const F = fs[rand(fs.length)]; log(`${src.card.name} deals 5 damage to ${F.name}.`); damage(F, 5, src); };
        const h0 = P.hand.length; drawCards(P, 1); if (P.hand.length > h0) hit();
        for (const Q of G.players) {
            if (Q === P || Q.out) continue;
            const yes = p0Human(Q) ? await askYes(Q, `${src.card.name}: draw a card? (${P.name}'s Explosion deals 5 damage to a random opponent of theirs for each card drawn this way)`, { card: src.card, yes: 'Draw', no: 'No' }) : Q.life > 15 && Q.library.length > 3;
            if (!yes) continue;
            const q0 = Q.hand.length; drawCards(Q, 1); if (Q.hand.length > q0) hit();
        }
    }
});
Object.assign(CMD_SCORE, {
    p3_dredgeMire: P => (foes(P).some(F => F.gy.some(c => /\bCreature\b/.test(c.card.type))) ? 7 : 0),
    p3_profane: P => 6, p3_debaser: () => 0, p3_reign: P => { const mine = P.bf.filter(isCreature).map(creatureValue).sort((a, b) => a - b)[0]; const theirs = foes(P).flatMap(F => F.bf.filter(isCreature)); return theirs.length && mine !== undefined && mine <= 3 ? 6 : 1; },
    p3_ricochet: () => 0, p3_explosion: P => (foes(P).length ? 4 : 0)
});

// ===== Built From Scratch (C14) =====
const p3Art = o => /\bArtifact\b/.test(o.card.type);
const p3Nonbasic = o => /\bLand\b/.test(o.card.type) && !/\bBasic\b/.test(o.card.type);
// Impact Resonance: the greatest amount of damage one source dealt to one permanent or player this turn (kept per source and recipient)
const p3Dmg = () => (G.p3Dmg && G.p3Dmg.turn === G.turn ? G.p3Dmg : (G.p3Dmg = { turn: G.turn, by: {} }));
const p3MaxDmg = () => Math.max(0, ...Object.values(p3Dmg().by));
{
    // Bitter Feud: damage from a chosen player's sources to the other chosen player or their permanents is doubled; Impact Resonance's record
    const dm = damage;
    damage = function (target, n, src) {
        let m = n;
        try {
            if (G && n > 0 && target && src && src.card) {
                const sc = (typeof ctrl === 'function' && src.uid !== undefined && ctrl(src)) || G.players[src.owner];
                const tc = target.life !== undefined ? target : (target.card && target.uid !== undefined ? ((typeof ctrl === 'function' && ctrl(target)) || G.players[target.owner]) : null);
                if (sc && tc && sc !== tc) allPerms().filter(a => a.p3Feud && Rx(a).p3Feud && !lostAbilities(a)).forEach(a => { if (a.p3Feud.includes(sc.i) && a.p3Feud.includes(tc.i)) { m *= 2; log(`${a.card.name}: the damage is doubled.`); } });
            }
        } catch (err) { m = n; }
        const d0 = target && target.card ? target.dmg : target ? target.life : 0;
        const r = dm.call(this, target, m, src);
        try {
            if (G && m > 0 && target) {
                const d1 = target.card ? target.dmg : target.life, got = target.card ? d1 - d0 : d0 - d1;
                if (got > 0) { const k = `${src && src.uid !== undefined ? 'u' + src.uid : 'n' + (src && src.card ? src.card.name : '?')}>${target.card ? 'u' + target.uid : 'p' + target.i}`; const T = p3Dmg(); T.by[k] = (T.by[k] || 0) + got; }
            }
        } catch (err) { /* tracking never stops the game */ }
        return r;
    };
    // Epochrasite: it enters with three +1/+1 counters if you didn't cast it from your hand; Bitter Feud without a stack (the computer chooses)
    const f2 = fire;
    fire = function (ev, ctx = {}) {
        try {
            if (G && !G.over && ev === 'enters' && ctx.o && ctx.o.card && !lostAbilities(ctx.o)) {
                if (ctx.o.p3ChorusN) { const n = ctx.o.p3ChorusN; delete ctx.o.p3ChorusN; if (isCreature(ctx.o)) { ctx.o.counters += n; log(`${ctx.o.card.name} enters with ${n} additional +1/+1 counter${n === 1 ? '' : 's'} (Chorus of the Conclave).`); } }
                if (Rx(ctx.o).p3Epoch && ctx.o.castFromHand !== G.turn && !ctx.o.p3EpochDone) { ctx.o.p3EpochDone = true; ctx.o.counters += 3; log(`${ctx.o.card.name} enters with three +1/+1 counters.`); }
                if (Rx(ctx.o).p3Feud && !ctx.o.p3Feud) p3FeudAuto(ctx.o);
            }
        } catch (err) { /* never let a watcher stop the game */ }
        return f2.apply(this, arguments);
    };
    // Caged Sun: a land that adds mana of the chosen color adds one more
    const ts = tapSource;
    tapSource = function (P, o) {
        const pc = o && o._payColor;
        const was = !!(o && o.tapped);
        const r = ts.apply(this, arguments);
        try {
            if (pc && o && o.card && /\bLand\b/.test(o.card.type) && !was && o.tapped) {
                const k = P.bf.filter(a => Rx(a).p3CagedSun && !lostAbilities(a) && a.chosenColor === pc).length;
                for (let i = 0; i < k; i++) (P.pool = P.pool || []).push(pc);
                if (k) log(`Caged Sun adds an additional {${pc}}.`);
            }
        } catch (err) { /* never stop the game */ }
        return r;
    };
    // Loreseeker's Stone: the ability costs {1} more for each card in your hand
    const ac2 = actCost;
    actCost = function (o, a) {
        const c = ac2.apply(this, arguments);
        if (a && a.p3MoreHand && G && o && o.owner !== undefined) return { ...c, generic: c.generic + G.players[o.owner].hand.length };
        return c;
    };
    // Dormant Volcano: the computer doesn't play it without an untapped Mountain to return
    const al = aiLandsPlayable;
    aiLandsPlayable = function (P, lands) {
        const r = al.apply(this, arguments);
        const hasMtn = P.bf.some(x => !x.tapped && /\bMountain\b/.test(x.card.type));
        return r.filter(l => !(Rx(l).p3Volcano) || hasMtn);
    };
}
function p3FeudAuto(o) {
    const P = G.players[o.owner], alive = p3Players(), foesL = alive.filter(x => x !== P).sort((a, b) => b.bf.filter(isCreature).reduce((s, c) => s + pow(c), 0) - a.bf.filter(isCreature).reduce((s, c) => s + pow(c), 0));
    o.p3Feud = foesL.length >= 2 ? [foesL[0].i, foesL[1].i] : alive.slice(0, 2).map(x => x.i);
    log(`${o.card.name}: ${o.p3Feud.map(i => G.players[i].name).join(' and ')} are chosen.`);
}
async function p3FeudChoose(P, o) {
    const alive = p3Players();
    if (!p0Human(P) || alive.length < 2) { p3FeudAuto(o); return; }
    const a = await askMode(P, `${o.card.name}: choose the first player`, alive.map(x => (x === P ? 'You' : x.name)));
    const first = alive[a >= 0 ? a : 0], rest = alive.filter(x => x !== first);
    const b = await askMode(P, `${o.card.name}: choose the second player`, rest.map(x => (x === P ? 'You' : x.name)));
    o.p3Feud = [first.i, rest[b >= 0 ? b : 0].i];
    log(`${o.card.name}: ${o.p3Feud.map(i => G.players[i].name).join(' and ')} are chosen.`);
}

// Impact Resonance: the targets and the division are chosen as it is cast; X is worked out then
FR_MULTI.p3reso = { title: 'Impact Resonance', pool: () => [], max: () => 1, ai: () => [] };
async function p3ResoChoose(P, src) {
    const X = p3MaxDmg(), pool = allPerms().filter(c => isCreature(c) && slLegal(P, c)), name = src && src.card ? src.card.name : 'Impact Resonance', picked = [];
    for (let k = 0; k < pool.length && X > 0 && picked.length < X; k++) {
        const left = pool.filter(c => !picked.includes(c)); if (!left.length) break;
        const c = await pickCard(P, left, `${name}: ${X} damage divided among target creatures (${k + 1}${picked.length ? '; skip to stop' : ''})`, { required: false });
        if (!c) break; picked.push(c);
    }
    let amts = [];
    if (picked.length) amts = picked.length === 1 ? [X] : await splitDamage(P, X, picked.map(o => ({ o })), 'Damage');
    return { X, alloc: picked.map((o, i) => ({ o, n: amts[i] || 0 })), list: [] };
}
function p3ResoAI(P, src) {
    const X = p3MaxDmg(); let left = X; const alloc = [];
    const foesC = allPerms().filter(c => isCreature(c) && ctrl(c) !== P && slLegal(P, c) && !has(c, 'indestructible')).sort((a, b) => creatureValue(b) - creatureValue(a));
    for (const c of foesC) { const need = Math.max(1, tou(c) - c.dmg); if (need <= left) { alloc.push({ o: c, n: need }); left -= need; } }
    if (left > 0 && alloc.length) alloc[0].n += left;
    return { X, alloc, list: [] };
}
{
    const fc = frMultiChoose, fa = frMultiAI;
    frMultiChoose = async function (P, src, kind, x) { if (kind === 'p3reso') return p3ResoChoose(P, src); return fc.apply(this, arguments); };
    frMultiAI = function (P, src, kind, x) { if (kind === 'p3reso') return p3ResoAI(P, src); return fa.apply(this, arguments); };
}

// Volcanic Offering: two targets are the caster's, two are chosen by an opponent the caster picks (all as it is cast)
const p3OfferLands = P => allPerms().filter(x => p3Nonbasic(x) && ctrl(x) !== P && slLegal(P, x));
const p3OfferCreatures = P => allPerms().filter(x => isCreature(x) && ctrl(x) !== P && slLegal(P, x));
async function p3OfferPick(Q, pool, label, best) { // Q chooses one of pool: a person is asked, the computer takes the one that suits Q (best(Q, pool))
    if (!pool.length) return null;
    if (p0Human(Q)) return pool.length === 1 ? pool[0] : await pickCard(Q, pool, label, { required: true });
    return best(Q, pool);
}
async function p3OfferChoose(P, src) {
    const foesL = foes(P); if (!foesL.length) return {};
    let F = foesL[0];
    if (foesL.length > 1) { if (p0Human(P)) { const k = await askMode(P, `${src.card.name}: choose an opponent (they choose two of the targets)`, foesL.map(x => x.name)); F = foesL[k >= 0 ? k : 0]; } else F = foesL.slice().sort((a, b) => b.bf.filter(isCreature).reduce((s, c) => s + creatureValue(c), 0) - a.bf.filter(isCreature).reduce((s, c) => s + creatureValue(c), 0))[0]; }
    const mineBest = (Q, pool) => pool.slice().sort((a, b) => permValue(b) - permValue(a))[0], theirsWorst = (Q, pool) => pool.slice().sort((a, b) => permValue(a) - permValue(b))[0];
    const crBest = (Q, pool) => pool.slice().sort((a, b) => creatureValue(b) - creatureValue(a))[0], crWorst = (Q, pool) => pool.slice().sort((a, b) => creatureValue(a) - creatureValue(b))[0];
    const l1 = await p3OfferPick(P, p3OfferLands(P), `${src.card.name}: destroy target nonbasic land you don't control`, mineBest);
    const c1 = await p3OfferPick(P, p3OfferCreatures(P), `${src.card.name}: 7 damage to target creature you don't control`, crBest);
    const l2 = await p3OfferPick(F, p3OfferLands(P), `${src.card.name}: choose a nonbasic land ${P.name === 'You' ? 'you' : P.name} doesn't control to be destroyed`, theirsWorst);
    const c2 = await p3OfferPick(F, p3OfferCreatures(P), `${src.card.name}: choose a creature ${P.name === 'You' ? 'you' : P.name} doesn't control to take 7 damage`, crWorst);
    return { F, l1, l2, c1, c2 };
}
Object.assign(PRE_CMD, { p3_offeringLands: (P, src) => p3OfferChoose(P, src) });
Object.assign(AI_PRE, { p3_offeringLands: (P, src) => p3OfferChoose(P, src) });

// Goblin Welder: an artifact a player controls and an artifact card in that player's graveyard
const p3WelderPairs = P => {
    const out = [];
    G.players.filter(Q => !Q.out).forEach(Q => Q.bf.filter(x => p3Art(x) && slLegal(P, x)).forEach(a => Q.gy.filter(c => p3Art(c)).forEach(c => out.push({ Q, a, c }))));
    return out;
};
const p3WelderGain = (P, pr) => ((pr.c.card.cmc || 0) - (pr.a.card.cmc || 0)) * (pr.Q === P ? 1 : -1);
const p3WelderBest = P => p3WelderPairs(P).filter(pr => p3WelderGain(P, pr) >= 2 || (pr.Q !== P && pr.c.card.cmc <= 1 && pr.a.card.cmc >= 3)).sort((u, v) => p3WelderGain(P, v) - p3WelderGain(P, u))[0] || null;
Object.assign(PRE_CMD, {
    async p3_welder(P, src) {
        const arts = G.players.flatMap(Q => Q.bf.filter(x => p3Art(x) && slLegal(P, x) && gsT(Q.gy).some(p3Art)));
        if (!arts.length) { toast(`${src.card.name}: no artifact you can target has an artifact card in its controller's graveyard.`); return false; }
        const a = arts.length === 1 ? arts[0] : await pickCard(P, arts, `${src.card.name}: choose target artifact`, { required: true });
        const Q = G.players.find(X => X.bf.includes(a));
        const cards = gsT(Q.gy).filter(p3Art);
        const c = cards.length === 1 ? cards[0] : await pickCard(P, cards, `${src.card.name}: choose target artifact card in ${Q === P ? 'your' : Q.name + "'s"} graveyard`, { required: true });
        return { a, c, Q };
    }
});
Object.assign(AI_PRE, { p3_welder: P => { const b = p3WelderBest(P); return b ? { a: b.a, c: b.c, Q: b.Q } : null; } });
AI_ACT_GUARDS['Goblin Welder'] = (P, o, a) => !!p3WelderBest(P);

// Necrogenesis: a creature card in any graveyard, chosen as the ability goes on the stack
Object.assign(PRE_CMD, {
    async p3_necro(P, src) {
        const pool = G.players.flatMap(Q => gsT(Q.gy).filter(c => /\bCreature\b/.test(c.card.type)));
        if (!pool.length) { toast(`${src.card.name}: no creature card in any graveyard.`); return false; }
        return pool.length === 1 ? pool[0] : await pickCard(P, pool, `${src.card.name}: exile a creature card from a graveyard`, { required: true });
    }
});

Object.assign(CMD, {
    // ----- Goblin Welder -----
    p3_welder(P, e, t, src) {
        const sel = slPre('p3_welder'), v = sel && sel.v; if (!v) return;
        const { a, c, Q } = v;
        if (!onBf(a.uid) || !Q.bf.includes(a) || !gsT(Q.gy).includes(c)) return; // a target is no longer legal
        fire('sacrificed', { o: a, P: Q }); dieOrLeave(a, 'gy');
        if (gsT(Q.gy).includes(c)) { const cp = c; putOntoBattlefield(Q, cp, false); }
        log(`${src.card.name}: ${a.card.name} is sacrificed and ${c.card.name} returns to the battlefield.`);
    },
    // ----- Epochrasite: exiled with three time counters and suspend -----
    p3_epochDies(P, e, t, src) {
        const X = G.players[src.owner];
        if (!X.gy.includes(src)) return;
        pull(X.gy, src); X.exile.push(src);
        src.ctr = { time: 3 }; src.counters = 0; src.suspended = true;
        log(`${src.card.name} is exiled with three time counters on it and gains suspend.`);
    },
    // ----- Whipflare -----
    p3_whipflare(P, e, t, src) { allPerms().filter(c => isCreature(c) && !p3Art(c)).forEach(c => damage(c, 2, src)); },
    // ----- Scrap Mastery -----
    p3_scrapMastery(P, e, t, src) {
        const order = G.players.filter(X => !X.out), exiled = new Map();
        order.forEach(X => { const arts = X.gy.filter(p3Art); arts.forEach(c => { pull(X.gy, c); X.exile.push(c); }); exiled.set(X, arts); });
        order.forEach(X => X.bf.filter(p3Art).forEach(a => { fire('sacrificed', { o: a, P: X }); dieOrLeave(a, 'gy'); }));
        sba();
        order.forEach(X => (exiled.get(X) || []).forEach(c => { if (X.exile.includes(c)) { pull(X.exile, c); X.gy.push(c); putOntoBattlefield(X, c, false); } }));
        log(`${src.card.name}: every player exiled their graveyard artifacts, sacrificed their artifacts and returned the exiled cards.`);
    },
    // ----- Incite Rebellion -----
    p3_incite(P, e, t, src) {
        const counts = G.players.filter(X => !X.out).map(X => ({ X, n: X.bf.filter(isCreature).length, cs: X.bf.filter(isCreature) }));
        counts.forEach(({ X, n, cs }) => { if (n <= 0) return; damage(X, n, src); cs.forEach(c => damage(c, n, src)); });
    },
    // ----- Impact Resonance -----
    p3_resonance(P, e, t, src) {
        const m = (G.curMulti && G.curMulti.alloc) ? G.curMulti : p3ResoAI(P, src);
        (m.alloc || []).filter(x => onBf(x.o.uid) && isCreature(x.o) && slLegal(P, x.o) && x.n > 0).forEach(x => damage(x.o, x.n, src));
    },
    // ----- Volcanic Offering -----
    p3_offeringLands(P, e, t, src) {
        const sel = slPre('p3_offeringLands'), v = (sel && sel.v) || {};
        [v.l1, v.l2].filter(Boolean).forEach(l => { if (onBf(l.uid) && p3Nonbasic(l) && ctrl(l) !== P && slLegal(P, l)) destroy(l, src); });
    },
    p3_offeringDmg(P, e, t, src) {
        const sel = slPre('p3_offeringLands'), v = (sel && sel.v) || {};
        [v.c1, v.c2].filter(Boolean).forEach(c => { if (onBf(c.uid) && isCreature(c) && ctrl(c) !== P && slLegal(P, c)) damage(c, 7, src); });
    },
    // ----- Liquimetal Coating -----
    p3_liquimetal(P, e, t, src) {
        const x = t && t.o; if (!x || !onBf(x.uid) || p3Art(x)) return;
        if (!x.dcCardBack) x.dcCardBack = x.card;
        x.card = { ...x.dcCardBack, type: x.dcCardBack.type.replace(/^((?:Legendary |Token |Basic |Snow )*)/, '$1Artifact '), _r: Rx(x) };
        log(`${x.dcCardBack.name} becomes an artifact in addition to its other types until end of turn.`);
    },
    // ----- Dormant Volcano -----
    async p3_volcano(P, e, t, src) {
        if (!onBf(src.uid)) return;
        const pool = P.bf.filter(x => x !== src && !x.tapped && /\bMountain\b/.test(x.card.type));
        let pick = null;
        if (pool.length) pick = p0Human(P) ? await pickCard(P, pool, `${src.card.name}: return an untapped Mountain to your hand (or skip to sacrifice it)`, { required: false }) : pool.slice().sort((a, b) => permValue(a) - permValue(b))[0];
        if (pick && onBf(pick.uid)) { leaveBattlefield(pick, 'hand'); log(`${P.name} ${you(P) ? 'return' : 'returns'} ${pick.card.name} to ${you(P) ? 'your' : 'their'} hand.`); return; }
        log(`${src.card.name} is sacrificed.`); fire('sacrificed', { o: src, P }); dieOrLeave(src, 'gy');
    }
});
Object.assign(CMD_SCORE, { p3_welder: () => 4, p3_whipflare: P => { const mine = P.bf.filter(c => isCreature(c) && !p3Art(c)).length, theirs = foes(P).reduce((s, F) => s + F.bf.filter(c => isCreature(c) && !p3Art(c) && tou(c) <= 2).length, 0); return theirs >= 2 && theirs > mine ? 6 : 0; }, p3_scrapMastery: () => 0, p3_incite: P => 0, p3_resonance: P => (p3MaxDmg() >= 3 ? 5 : 0), p3_offeringLands: P => (p3OfferCreatures(P).length ? 8 : 2), p3_offeringDmg: () => 0 });


// ===== Counterpunch (CMD) =====
FR_MULTI.p3feast = { title: 'put a creature card on top of your library', pool: P => P.gy.filter(c => /\bCreature\b/.test(c.card.type)), max: () => Infinity, ai: (P, pool) => pool.filter(c => (c.card.cmc || 0) >= 3) };
{
    // Chorus of the Conclave: you may pay any amount of mana more for a creature spell; it enters with that many extra counters
    const co = costOf;
    costOf = function (P, o) {
        const c = co.apply(this, arguments);
        if (o && o.p3ChorusN && typeof c.generic === 'number') return { ...c, generic: c.generic + o.p3ChorusN };
        return c;
    };
    const cs = castSpell;
    castSpell = async function (P, o, presetTarget) {
        if (o && o.card && Rx(o).kind === 'creature' && P.hand.includes(o) && P.bf.some(a => Rx(a).p3Chorus && !lostAbilities(a))) {
            o.p3ChorusN = 0;
            let mx = 0; while (mx < 30) { o.p3ChorusN = mx + 1; if (!canPay(P, o)) break; mx++; }
            o.p3ChorusN = 0;
            let n = 0;
            if (mx > 0) {
                if (p0Human(P)) { const v = await askNumber(P, `Chorus of the Conclave: pay any amount of extra mana for ${o.card.name} (it enters with that many additional +1/+1 counters)`, 0, mx, 0, { card: o.card, ok: 'Cast it' }); if (v === null || v === undefined) return false; n = v; }
                else { o.p3ChorusN = 0; /* the computer keeps the mana for its best other spell and turns the rest into counters */ const other = P.hand.filter(c => c !== o && Rx(c).kind !== 'land' && canCastNow(P, c) && (c.card.cmc || 0) <= mx).reduce((a, c) => Math.max(a, c.card.cmc || 0), 0); n = mx - other; }
            }
            o.p3ChorusN = n;
        } else if (o) o.p3ChorusN = 0;
        const r = await cs.apply(this, arguments);
        if (r === false && o) o.p3ChorusN = 0;
        return r;
    };
}
Object.assign(CMD, {
    // ----- Squallmonger -----
    p3_squall(P, e, t, src) {
        allPerms().filter(c => isCreature(c) && has(c, 'flying')).forEach(c => damage(c, 1, src));
        G.players.filter(X => !X.out).forEach(X => damage(X, 1, src));
    },
    // ----- Sigil Captain -----
    p3_sigil(P, e, t, src) { const x = G.ctxObj; if (x && onBf(x.uid) && isCreature(x) && pow(x) === 1 && tou(x) === 1) { putCounters(x, 2, P); log(`${x.card.name} gets two +1/+1 counters.`); } },
    // ----- Vish Kal, Blood Arbiter -----
    p3_vishGrow(P, e, t, src) {
        const sel = slPre('p3_vishPow'), n = sel ? sel.v : 0;
        if (onBf(src.uid) && n > 0) { putCounters(src, n, P); log(`${src.card.name} gets ${n} +1/+1 counter${n === 1 ? '' : 's'}.`); }
    },
    p3_vishKill(P, e, t, src) {
        const sel = slPre('p3_vishN'), n = sel ? sel.v : 0, x = t && t.o;
        if (x && onBf(x.uid) && n > 0) { x.tp -= n; x.tq -= n; log(`${x.card.name} gets -${n}/-${n} until end of turn.`); }
    },
    // ----- Alliance of Arms -----
    async p3_alliance(P, e, t, src) {
        const alive = G.players.filter(X => !X.out), i0 = alive.indexOf(P), seq = [...alive.slice(i0), ...alive.slice(0, i0)];
        let total = 0;
        for (const Q of seq) {
            let mx = 0; while (mx < 40 && planPayment(Q, { generic: mx + 1, W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 })) mx++;
            if (mx <= 0) continue;
            let n = 0;
            if (p0Human(Q)) { const v = await askNumber(Q, `${src.card.name}: pay any amount of mana (every player creates that many 1/1 Soldiers; ${total} so far)`, 0, mx, 0, { card: src.card, ok: 'Pay' }); n = v || 0; }
            else if (Q === P) n = Math.min(mx, 3);
            if (n > 0) { const plan = planPayment(Q, { generic: n, W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 }); if (plan) { plan.forEach(s => tapSource(Q, s)); total += n; log(`${Q.name} ${you(Q) ? 'pay' : 'pays'} {${n}}.`); } }
        }
        if (total > 0) for (const Q of seq) await applyEffect(Q, { t: 'token', n: total, p: 1, q: 1, name: 'white Soldier', kw: [] }, null, src);
    },
    // ----- Death Mutation -----
    async p3_deathMutation(P, e, t, src) {
        const x = t && t.o; if (!x || !onBf(x.uid) || !isCreature(x) || (x.card.colors || []).includes('B')) return;
        const mv = x.card.cmc || 0; x.regen = 0;
        destroy(x, src);
        if (mv > 0) await applyEffect(P, { t: 'token', n: mv, p: 1, q: 1, name: 'green Saproling', kw: [] }, null, src);
    },
    // ----- Footbottom Feast -----
    async p3_feast(P, e, t, src) {
        const m = G.curMulti || { list: [] };
        let list = (m.list || []).filter(c => gsT(P.gy).includes(c));
        if (!list.length) return;
        let ordered = list.slice();
        if (list.length > 1) {
            if (p0Human(P)) { ordered = []; const rest = list.slice(); while (rest.length > 1) { const c = await pickCard(P, rest, `${src.card.name}: choose the card that goes on top of your library (${ordered.length + 1} of ${list.length})`, { required: true }); ordered.push(c); pull(rest, c); } ordered.push(...rest); }
            else ordered = list.slice().sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0));
        }
        ordered.slice().reverse().forEach(c => { pull(P.gy, c); P.library.push(c); });
        log(`${P.name} put${you(P) ? '' : 's'} ${ordered.map(c => c.card.name).join(', ')} on top of ${you(P) ? 'your' : 'their'} library.`);
    },
    // ----- Nemesis Trap -----
    p3_nemesis(P, e, t, src) {
        const x = t && t.o; if (!x || !onBf(x.uid) || !(G.attackers || []).includes(x.uid)) return;
        const card = x.card;
        leaveBattlefield(x, 'exile');
        const before = new Set(P.bf.map(o => o.uid));
        tokenCopyOf(P, card);
        P.bf.filter(o => !before.has(o.uid)).forEach(tok => atEndStep(() => { if (onBf(tok.uid)) { log(`${tok.card.name} token is exiled.`); leaveBattlefield(tok, 'exile'); } }, 'Nemesis Trap'));
    },
    // ----- Acorn Catapult -----
    async p3_catapult(P, e, t, src) {
        if (!t) return;
        const Q = t.p || (t.o && onBf(t.o.uid) ? ((typeof ctrl === 'function' && ctrl(t.o)) || G.players[t.o.owner]) : null); if (!Q) return;
        damage(t.p || t.o, 1, src);
        await applyEffect(Q, { t: 'token', n: 1, p: 1, q: 1, name: 'green Squirrel', kw: [] }, null, src);
    },
    // ----- Necrogenesis -----
    async p3_necro(P, e, t, src) {
        const sel = slPre('p3_necro'), c = sel && sel.v; const Q = c && G.players.find(X => gsT(X.gy).includes(c)); if (!Q) return;
        pull(Q.gy, c); Q.exile.push(c); log(`${P.name} ${you(P) ? 'exile' : 'exiles'} ${c.card.name}.`);
        await applyEffect(P, { t: 'token', n: 1, p: 1, q: 1, name: 'green Saproling', kw: [] }, null, src);
    }
});
Object.assign(AI_PRE, { p3_necro: P => G.players.flatMap(Q => gsT(Q.gy).filter(c => /\bCreature\b/.test(c.card.type))).sort((a, b) => (Number(b.card.power) || 0) - (Number(a.card.power) || 0))[0] || null });
AI_ACT_GUARDS['Necrogenesis'] = (P, o, a) => G.players.some(Q => Q.gy.some(c => /\bCreature\b/.test(c.card.type)));
AI_ACT_GUARDS['Squallmonger'] = (P, o, a) => ctrl(o) === P && allPerms().some(c => isCreature(c) && has(c, 'flying') && ctrl(c) !== P) && P.life > 8;
AI_ACT_GUARDS['Vish Kal, Blood Arbiter'] = (P, o, a) => !(a && a.p3RemoveAll && P.vishKeep === G.turn && G.phase === 'main1') && (P.vishGo === G.turn || (a && a.p3RemoveAll ? o.counters >= 3 && foes(P).some(F => F.bf.some(c => isCreature(c) && tou(c) <= o.counters)) : P.bf.some(x => x !== o && x.token && isCreature(x) && pow(x) >= 2))); // his game plan (15y-ai-plans.js) decides when to feed him
AI_ACT_GUARDS['Aquastrand Spider'] = (P, o, a) => foes(P).some(F => F.bf.some(c => isCreature(c) && has(c, 'flying'))) && P.bf.some(c => isCreature(c) && c.counters > 0 && !has(c, 'reach'));
Object.assign(CMD_SCORE, { p3_squall: () => 2, p3_vishGrow: () => 3, p3_vishKill: P => 5, p3_alliance: () => 2, p3_deathMutation: P => 8, p3_feast: P => (gsT(P.gy).some(c => /\bCreature\b/.test(c.card.type)) ? 3 : 0), p3_nemesis: P => ((G.attackers || []).length ? 7 : 0), p3_catapult: () => 2, p3_necro: () => 3 });
Object.assign(CMD_AITARGET, { p3_vishKill: (P, e, src, valid, c) => c.byValue(c.theirs.filter(v => isCreature(v.o) && tou(v.o) - (v.o.dmg || 0) <= src.counters))[0] || null }); // the best creature his counters kill, never the computer's own
