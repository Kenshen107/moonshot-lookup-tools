// Spellslinger Duels - engine pieces for Duskmourn Commander round 3 (2026-12-11). Wordings: rules/dsc3.js. CMD ids start with ds_.

TRIG_FN.ds_firstLandGy = (o, ctx, tr) => { if (!ctx.P || ctx.P.i !== o.owner || !(ctx.cards || []).some(c => /\bLand\b/.test(c.card.type))) return false; if (o.dsLandGyTurn === G.turn) return false; o.dsLandGyTurn = G.turn; return true; };
TRIG_FN.ds_landGy = (o, ctx) => !!ctx.P && ctx.P.i === o.owner && (ctx.cards || []).some(c => /\bLand\b/.test(c.card.type));
TRIG_FN.ds_oppUpkeep = (o, ctx) => G.active !== o.owner && !G.players[G.active].out;
TRIG_FN.ds_creatureDied = (o, ctx) => G.dsDied === G.turn;
TRIG_FN.ds_oppDrawsRed = (o, ctx) => !!ctx.P && ctx.P.i !== o.owner && G.players[o.owner].bf.some(x => (x.card.colors || []).includes('R'));
TRIG_FN.ds_oppLand = (o, ctx) => !!ctx.o && ctx.o.owner !== o.owner;
TRIG_FN.ds_oppAbility = (o, ctx) => !!ctx.P && ctx.P.i !== o.owner && !ctx.mana && !!ctx.o && (isCreature(ctx.o) || /\b(Artifact|Land)\b/.test(ctx.o.card.type));
TRIG_FN.ds_targetedByOppSpell = (o, ctx) => ctx.o === o && ctx.by !== undefined && ctx.by !== o.owner;

const dsLostLife = P => (P.dsLost && P.dsLost.turn === G.turn ? P.dsLost.n : 0);
(function () {
    const f = fire;
    fire = function (ev, ctx = {}) {
        if (G && ev === 'creatureDies') G.dsDied = G.turn;
        return f.apply(this, arguments);
    };
    // "put into your graveyard from anywhere": the graveyards are compared after every state-based check, and the new cards are reported once per check
    const sbaPrev = sba;
    sba = function () {
        const r = sbaPrev.apply(this, arguments);
        try {
            if (G && permsBy('dsGyWatch', a => !!Rx(a).dsGyWatch).length) {
                for (const X of G.players) {
                    const known = X.dsGyKnown || (X.dsGyKnown = new Set(X.gy));
                    const fresh = X.gy.filter(c => !known.has(c));
                    X.dsGyKnown = new Set(X.gy);
                    if (fresh.length && !G.dsGyBusy) { G.dsGyBusy = true; try { fire('gyEnter', { P: X, cards: fresh }); } finally { G.dsGyBusy = false; } }
                }
            }
        } catch (e) { G.dsGyBusy = false; }
        return r;
    };
    // Carrion Grub: +X/+0, X the greatest power among creature cards in your graveyard
    const sb = staticBuffs;
    staticBuffs = function (o) {
        const b = sb.apply(this, arguments);
        if (G && isCreature(o) && Rx(o).dsGrub && !lostAbilities(o)) { const X = ctrl(o); if (X) b.p += Math.max(0, ...X.gy.filter(c => /\bCreature\b/.test(c.card.type)).map(c => { const p = blcGyPower(c); return isNaN(p) ? 0 : p; })); }
        return b;
    };
    // activated abilities that aren't mana abilities, for Harsh Mentor
    const ac = activate;
    activate = async function (P, o, a, presetTarget, presetX) {
        const ok = await ac.apply(this, arguments);
        if (ok && o && a && a.effects && !a.roomUnlock && !a.cost?.dsExileFD && G && onBf(o.uid) && !a.effects.every(e => e.t === 'addMana')) fire('abilityActivated', { P, o, mana: false });
        return ok;
    };
    // Rakdos: can't be cast unless an opponent lost life this turn; creature spells cost {1} less per life lost
    const cn = canCastNow;
    canCastNow = function (P, o) {
        if (G && P && o && Rx(o).dsRakdosCast && !foes(P).some(F => dsLostLife(F) > 0)) return false;
        if (G && P && o && o.dsTheater !== undefined && P.exile.includes(o) && !(o.playUntil >= G.turn)) { // Theater of Horrors: on your turn, once an opponent lost life
            if (G.active !== P.i || !foes(P).some(F => dsLostLife(F) > 0) || !P.bf.some(a => blcHiddenKey(a) === o.dsTheater && Rx(a).dsTheater && !lostAbilities(a))) return false;
            o.playUntil = G.turn; try { return cn.apply(this, arguments); } finally { o.playUntil = undefined; }
        }
        return cn.apply(this, arguments);
    };
    const co = costOf;
    costOf = function (P, o) {
        const c = co.apply(this, arguments);
        if (!G || !c || o._free || Rx(o).kind !== 'creature' || !(c.generic > 0)) return c;
        const k = P.bf.some(a => Rx(a).dsRakdosCost && !lostAbilities(a)) ? foes(P).reduce((a, F) => a + dsLostLife(F), 0) : 0;
        return k ? { ...c, generic: Math.max(0, c.generic - k) } : c;
    };
    // Theater of Horrors: lands from among the cards exiled with it, in the same conditions
    const el = extraLandZones;
    extraLandZones = function (P) {
        const out = el.apply(this, arguments);
        if (G.active === P.i && foes(P).some(F => dsLostLife(F) > 0)) P.bf.filter(a => Rx(a).dsTheater && !lostAbilities(a)).forEach(a => P.exile.filter(c => c.dsTheater === blcHiddenKey(a) && Rx(c).kind === 'land').forEach(c => { if (!out.includes(c)) out.push(c); }));
        return out;
    };
    // Séance Board: X mana of any one color for instant, sorcery, Demon and Spirit spells
    const mo = manaOf;
    manaOf = function (o) {
        const m = mo.apply(this, arguments);
        if (m || !G || !o || !o.card || !onBf(o.uid) || !Rx(o).dsSeance || lostAbilities(o)) return m;
        const n = (o.ctr && o.ctr.soul) || 0;
        return n > 0 ? { colors: ['W', 'U', 'B', 'R', 'G'], n, onlyType: 'Instant|Sorcery|Demon|Spirit' } : m;
    };
})();

Object.assign(AI_PRE, {
    ds_constrictor(P, src) { const A = G.players[G.active]; const pool = A.bf.filter(x => isCreature(x) && !has(x, 'shroud') && !has(x, 'hexproof')); return pool.sort((a, b) => ((tou(a) + a.counters <= 1 ? 100 : 0) + creatureValue(b)) - ((tou(b) + b.counters <= 1 ? 100 : 0) + creatureValue(a)))[0] || null; },
    ds_tectonic(P) { return foes(P).some(F => F.life <= 6) ? 0 : 1; },
    ds_shellGame() { return null; }
});
Object.assign(PRE_CMD, {
    async ds_constrictor(P, src) { const A = G.players[G.active]; const pool = A.bf.filter(x => isCreature(x) && !has(x, 'shroud') && !has(x, 'hexproof')); if (!pool.length) return null; return await pickCard(P, pool, `${src.card.name}: put a -1/-1 counter on up to one target creature ${A.name} controls (skip for none)`, { optional: true }); },
    async ds_tectonic(P, src) { return await askMode(P, `${src.card.name}: choose one`, ['3 damage to each opponent', 'Exile the top two cards of your library; play one']); }
});
Object.assign(CMD_SCORE, { ds_grapple: () => 4, ds_mulch: () => 4, ds_shellGame: () => 6, ds_sentence: () => 8, ds_prize: () => 0 });
Object.assign(CMD, {
    async ds_grapple(P, e, t, src) {
        doMill(P, 3);
        const pool = P.gy.filter(c => /\b(Creature|Land)\b/.test(c.card.type));
        if (!pool.length) return;
        const c = P.isAI || AUTOPLAY ? pool.slice().sort((a, b) => ((/\bCreature\b/.test(b.card.type) ? 1 : 0) - (/\bCreature\b/.test(a.card.type) ? 1 : 0)) || (b.card.cmc || 0) - (a.card.cmc || 0))[0] : await pickCard(P, pool, `${src.card.name}: return a creature or land card from your graveyard to your hand (skip for none)`, { optional: true });
        if (c) { pull(P.gy, c); P.hand.push(c); log(`${P.name} returns ${c.card.name} to hand.`); }
    },
    ds_mulch(P, e, t, src) {
        const top = P.library.splice(-Math.min(4, P.library.length)).reverse();
        log(`${P.name} ${you(P) ? 'reveal' : 'reveals'} ${top.map(c => c.card.name).join(', ') || 'nothing'}.`);
        const lands = top.filter(c => /\bLand\b/.test(c.card.type)), rest = top.filter(c => !/\bLand\b/.test(c.card.type));
        P.hand.push(...lands); P.gy.push(...rest);
        if (rest.length) fire('libToGy', { P, cards: rest });
        sba();
    },
    ds_millipede(P, e, t, src) { doMill(P, 3); if (onBf(src.uid)) { const n = P.gy.filter(c => /\bCreature\b/.test(c.card.type)).length; if (n > 0) putCounters(src, n, P); } },
    ds_skola(P, e, t, src) { const n = ((G.ctxRaw && G.ctxRaw.cards) || []).filter(c => /\bLand\b/.test(c.card.type)).length; for (let k = 0; k < n; k++) gainLifeFor(P, 1); },
    async ds_constrictor(P, e, t, src) {
        const A = G.players[G.active]; if (!A || A.out) return;
        A.life -= 1; log(`${A.name} ${you(A) ? 'lose' : 'loses'} 1 life (${src.card.name}).`); fire('loseLife', { P: A, n: 1 });
        const pre = slPre('ds_constrictor');
        const x = pre ? pre.v : AI_PRE.ds_constrictor(P, src);
        if (x && onBf(x.uid) && isCreature(x) && x.owner === A.i) { x.counters -= 1; x.counterTurn = G.turn; fire('counters', { P, o: x, n: -1 }); log(`${x.card.name} gets a -1/-1 counter.`); }
        sba();
    },
    async ds_shellGame(P, e, t, src) {
        const order = []; for (let k = 1; k <= G.players.length; k++) { const X = G.players[(P.i + k) % G.players.length]; if (!X.out) order.push(X); }
        const chosen = [];
        for (const X of order) {
            const pool = allPerms().filter(c => isCreature(c) && c.owner !== P.i && !chosen.includes(c));
            if (!pool.length) continue;
            let c;
            if (X.isAI || AUTOPLAY) { c = pool.slice().sort((a, b) => ((X === P ? -1 : 1) * (creatureValue(b) - creatureValue(a))))[0]; if (X !== P) c = pool.slice().sort((a, b) => (((a.owner === X.i) ? 1 : 0) - ((b.owner === X.i) ? 1 : 0)) || (creatureValue(a) - creatureValue(b)))[0]; }
            else c = await pickCard(X, pool, `${src.card.name}: choose a creature that ${P.name} doesn't control (it will be destroyed)`, { required: true });
            if (c) { chosen.push(c); log(`${X.name} ${you(X) ? 'choose' : 'chooses'} ${c.card.name}.`); }
        }
        chosen.forEach(c => { if (onBf(c.uid)) destroy(c, src.card.name); });
        sba();
    },
    async ds_sentence(P, e, t, src) {
        const x = t && t.o; if (!x || !onBf(x.uid)) return;
        const F = G.players[x.owner];
        destroy(x, src.card.name);
        F.life -= 3; log(`${F.name} ${you(F) ? 'lose' : 'loses'} 3 life.`); fire('loseLife', { P: F, n: 3 });
        src.chronoPending = true; // exiled with three time counters (it has suspend)
        sba();
    },
    ds_prize(P, e, t, src) {
        const d = src.costDiscarded; src.costDiscarded = null;
        if (d && !/\bLand\b/.test(d.card.type)) foes(P).forEach(F => damage(F, 2, src));
        sba();
    },
    ds_soul(P, e, t, src) { if (onBf(src.uid)) addNamedCounter(src, 'soul', 1); },
    async ds_parasite(P, e, t, src) {
        const F = G.ctxRaw && G.ctxRaw.P; if (!F || F.out) return;
        const yes = P.isAI || AUTOPLAY ? true : await askYes(P, `${src.card.name}: deal 1 damage to ${F.name}?`, { card: src.card });
        if (yes) { damage(F, 1, src); sba(); }
    },
    ds_harvester(P, e, t, src) { const l = G.ctxRaw && G.ctxRaw.o; const F = l && G.players[l.owner]; if (F) { F.life -= 1; log(`${F.name} ${you(F) ? 'lose' : 'loses'} 1 life.`); fire('loseLife', { P: F, n: 1 }); } if (onBf(src.uid)) putCounters(src, 1, P); sba(); },
    async ds_bane(P, e, t, src) {
        const x = t && t.o; if (!x || !onBf(x.uid)) return;
        const F = G.players[x.owner], mv = x.card.cmc || 0;
        let sac;
        if (F.isAI || AUTOPLAY) sac = permValue(x) <= mv || F.life <= mv + 5;
        else sac = await askYes(F, `${src.card.name}: sacrifice ${x.card.name}? (If not, it deals ${mv} damage to you.)`, { card: x.card, yes: 'Sacrifice it', no: `Take ${mv}` });
        if (sac) { fire('sacrificed', { o: x }); dieOrLeave(x, 'gy'); log(`${F.name} ${you(F) ? 'sacrifice' : 'sacrifices'} ${x.card.name}.`); }
        else damage(F, mv, x);
        sba();
    },
    ds_mentor(P, e, t, src) { const F = G.ctxRaw && G.ctxRaw.P; if (F && !F.out) { damage(F, 2, src); sba(); } },
    async ds_tectonic(P, e, t, src) {
        const pre = slPre('ds_tectonic');
        const mode = pre ? pre.v : AI_PRE.ds_tectonic(P);
        if (mode === 0 || mode === '0' || mode === null) { foes(P).forEach(F => damage(F, 3, src)); sba(); return; }
        const ex = P.library.splice(-Math.min(2, P.library.length)).reverse();
        ex.forEach(c => P.exile.push(c));
        if (!ex.length) return;
        log(`${P.name} exiles ${ex.map(c => c.card.name).join(', ')}.`);
        const c = ex.length === 1 || P.isAI || AUTOPLAY ? ex.slice().sort((a, b) => permValue(b) - permValue(a) || (b.card.cmc || 0) - (a.card.cmc || 0))[0] : await pickCard(P, ex, `${src.card.name}: choose one of them (you may play it until the end of your next turn)`, { required: true });
        if (c) { c.playUntil = nextTurnOf(P); log(`${P.name} may play ${c.card.name} until the end of ${you(P) ? 'your' : 'their'} next turn.`); }
    },
    ds_theaterExile(P, e, t, src) {
        const c = P.library.pop(); if (!c) return;
        c.dsTheater = blcHiddenKey(src); P.exile.push(c);
        log(`${P.name} exiles ${c.card.name} (${src.card.name}).`);
    }
});
