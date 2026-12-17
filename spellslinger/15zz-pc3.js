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
            if (k === 'myNoncreatureArtifact') return o.owner === P.i && /\bArtifact\b/.test(o.card.type) && !isCreature(o);
            return false;
        }
        return pm.apply(this, arguments);
    };
}
TRIG_FN.p3_myTurnArtLeft = (o, ctx) => !!ctx.o && !!ctx.P && ctx.P.i === o.owner && G.active === o.owner;
TRIG_FN.p3_myNontokenArtToGy = (o, ctx) => !!ctx.o && !ctx.o.token && ctx.o.owner === o.owner && /\bArtifact\b/.test(ctx.o.card.type);
TRIG_FN.p3_colorlessDies = (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && /\bCreature\b/.test(ctx.o.card.type) && p3Colorless(ctx.o);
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
    settle = async function () {
        const ctx = G && G.p3Act;
        if (ctx && !ctx.done && G.stack.length > ctx.len0) {
            const item = G.stack[G.stack.length - 1];
            if (item && item.ability && item.o === ctx.o) {
                ctx.done = true;
                try {
                    if ([...ctx.before].some(u => !onBf(u))) { // a permanent was sacrificed (or otherwise left) to pay for it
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
        const F = c && G.players.find(Q => Q !== P && Q.gy.includes(c));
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
