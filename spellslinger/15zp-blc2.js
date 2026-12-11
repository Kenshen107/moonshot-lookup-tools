// Spellslinger Duels - engine pieces for Bloomburrow Commander round 2 (2026-12-11). Wordings: rules/blc2.js. CMD ids start with blc_.
// Built to the cards' own text, no approximations (owner's rule of 2026-12-11).

const blcMv = o => (o.card.cmc || 0) + (o.xVal || 0) * (((o.card.cost || '').match(/\{X\}/g) || []).length);
TRIG_FN.blc_selfAttacks = (o, ctx) => (ctx.list || []).some(x => x === o);
TRIG_FN.blc_treasureCast = (o, ctx) => !!ctx.o && ctx.P.i === o.owner && !!ctx.o.treasureSpent;
TRIG_FN.blc_rainFirst = (o, ctx) => {
    if (!ctx.o || ctx.P.i !== o.owner || !ctx.o.treasureSpent) return false;
    if (o.blcRainTurn === G.turn && o.blcRainFor !== ctx.o) return false; // only the first such spell each turn
    o.blcRainTurn = G.turn; o.blcRainFor = ctx.o;
    return true;
};
TRIG_FN.blc_oppSacNoncreatureToken = (o, ctx) => !!ctx.o && ctx.o.token && ctx.o.owner !== o.owner && !isCreature(ctx.o);

Object.assign(CMD_SCORE, { blc_jolrael: P => (P.hand.length >= 3 && P.bf.filter(isCreature).length >= 2 ? P.hand.length : 0), blc_stashTreasure: () => 3 });
Object.assign(CMD, {
    async blc_bandit(P, e, t, src) {
        const n = (G.ctxRaw && G.ctxRaw.n) || 0;
        if (n > 0) await applyEffect(P, { t: 'artToken', kind: 'treasure', n, tapped: true }, null, src);
    },
    blc_talentDamage(P, e, t, src) {
        const sp = G.ctxRaw && G.ctxRaw.o; if (!sp) return;
        const n = blcMv(sp);
        if (n > 0) foes(P).forEach(F => damage(F, n, src));
    },
    async blc_apothecary(P, e, t, src) {
        await applyEffect(P, { t: 'artToken', kind: 'treasure', n: 1 }, null, src);
        const F = t && t.p;
        if (F && !F.out) await applyEffect(F, { t: 'artToken', kind: 'treasure', n: 1 }, null, src);
    },
    blc_poison2(P, e, t, src) {
        const sac = G.ctxRaw && G.ctxRaw.o; if (!sac) return;
        const F = G.players[sac.owner]; if (!F || F.out) return;
        F.poison = (F.poison || 0) + 2;
        log(`${F.name} ${you(F) ? 'get' : 'gets'} two poison counters (${src.card.name}).`);
        sba();
    },
    blc_toad(P, e, t, src) {
        if (!onBf(src.uid)) return;
        const ctrs = Math.abs(src.counters || 0) + Object.values(src.ctr || {}).reduce((a, v) => a + Math.max(0, v), 0);
        if (ctrs >= 20 || P.hand.length >= 20) endGame(P.i, `${P.name} wins with ${src.card.name} (${ctrs >= 20 ? 'twenty counters' : 'twenty cards in hand'}).`);
    },
    blc_jolrael(P, e, t, src) {
        const x = P.hand.length;
        const cs = P.bf.filter(isCreature);
        cs.forEach(c => { c.baseSet = { turn: G.turn, p: x, q: x }; });
        log(`${P.name}'s creatures have base power and toughness ${x}/${x} until end of turn.`);
        sba();
    }
});

// "Whenever you cast a spell ... " bookkeeping is in 15zp-blc1.js. Granted abilities and mana below.
(function () {
    // Bootleggers' Stash: lands you control have "{T}: Create a Treasure token."
    let stashAct = null;
    const prevActs = actsOf;
    actsOf = function (o) {
        const out = prevActs.apply(this, arguments);
        try {
            if (G && o && o.card && /\bLand\b/.test(o.card.type) && onBf(o.uid)) {
                const X = ctrl(o);
                if (X && X.bf.some(a => Rx(a).blcLandTreasure && !lostAbilities(a))) {
                    if (!stashAct) stashAct = rulesFor({ name: 'Stash', type: 'Land', cost: '', text: '{T}: Create a Treasure token.', id: 'blc-stash-act', cmc: 0 }).acts[0];
                    return [...out, stashAct];
                }
            }
        } catch (e) { /* never let a watcher stop the game */ }
        return out;
    };
    // Brightcap Badger: each Fungus and Saproling you control has "{T}: Add {G}."
    const prevMana = manaOf;
    manaOf = function (o) {
        const m = prevMana.apply(this, arguments);
        if (m || !G || !o || !o.card || !onBf(o.uid) || !/\b(Fungus|Saproling)\b/.test(o.card.type)) return m;
        const X = ctrl(o);
        return X && X.bf.some(a => Rx(a).blcFungusMana && !lostAbilities(a)) ? { colors: ['G'], n: 1 } : m;
    };
    // Twenty-Toed Toad: your maximum hand size is twenty
    const prevHand = maxHandSize;
    maxHandSize = function (P) {
        const m = prevHand.apply(this, arguments);
        return P.bf.some(a => Rx(a).blcHand20 && !lostAbilities(a)) ? m + 13 : m;
    };
})();
