// Spellslinger Duels - engine pieces for the Roxanne, Starfall Savant deck (2026-12-07). CMD ids start with rx_.
// Approximations (nothing is marked Partly): Autumn Willow adds one more {G} when a land creature taps for mana (a land creature that
// makes several colors keeps them and gains {G} as an option); Rok-Tahk's grant gives every creature you control "{T}: Add {G}{G}"
// only while she is on the battlefield; copies from Storm King's Thunder keep the original's targets.
Object.assign(CMD, {
    // Spatial Anomaly: 2 damage to the target creature, then a tapped New Planet land token
    rx_spatial(P, e, t, src) {
        if (t && t.o && onBf(t.o.uid)) { damage(t.o, 2, src); log(`${src.card.name} deals 2 damage to ${t.o.card.name}.`); sba(); }
        CMD.gz_planet(P, e, t, src);
    },
    // Overlord of the Hauntwoods: a tapped colorless land token that is every basic land type (so it taps for any color)
    rx_everywhere(P) {
        const card = { id: `token-everywhere-${uidSeq}`, name: 'Everywhere', fullName: 'Everywhere token', cost: '', cmc: 0, type: 'Token Land — Plains Island Swamp Mountain Forest', text: '{T}: Add one mana of any color.', colors: [], ci: [], img: null, imgS: null, legal: {} };
        const o = makeObj(card, P.i, { token: true, sick: false });
        o.tapped = true; o.enteredTurn = G.turn; P.bf.push(o);
        log(`${P.name} ${you(P) ? 'create' : 'creates'} a tapped colorless land token named Everywhere that is every basic land type.`);
        fire('landfall', { o });
    },
    // Storm King's Thunder: the next instant or sorcery this turn is copied X times
    rx_storm(P, e, t, src) {
        const x = Number(e.n) || 0;
        P.rxStorm = { turn: G.turn, n: x };
        log(`${P.name} ${you(P) ? 'will' : 'will'} copy the next instant or sorcery spell ${you(P) ? 'you cast' : 'they cast'} this turn ${x} times.`);
    }
});
// copy the next instant or sorcery spell (Storm King's Thunder)
(function () {
    const prevFire = fire;
    fire = function (ev, ctx) {
        const r = prevFire.apply(this, arguments);
        try {
            if (ev === 'cast' && ctx && ctx.P && ctx.o && ctx.P.rxStorm && ctx.P.rxStorm.turn === G.turn && /\b(Instant|Sorcery)\b/.test(ctx.o.card.type || '') && !ctx.P.rxStormBusy) {
                const P = ctx.P, n = P.rxStorm.n; P.rxStorm = null;
                const item = [...G.stack].reverse().find(s => s.o === ctx.o && s.kind !== 'trigger' && !s.copy);
                if (item && n > 0) { P.rxStormBusy = true; (async () => { for (let i = 0; i < n; i++) await copySpellItem(P, item); P.rxStormBusy = false; })(); }
            }
        } catch (e) { if (ctx && ctx.P) ctx.P.rxStormBusy = false; }
        return r;
    };
    // Rok-Tahk: every creature you control taps for {G}{G}; Autumn Willow: land creatures add one more {G}
    const prevMana = manaOf;
    manaOf = function (o) {
        let m = prevMana.apply(this, arguments);
        if (!G || !o || !o.uid) return m;
        const X = G.players[o.owner];
        if (!m && isCreature(o) && X.bf.some(a => Rx(a).rxCreatureGG && !lostAbilities(a))) m = { colors: ['G'], n: 2, fixed: true };
        if (m && /\bLand\b/.test(o.card.type) && isCreature(o) && X.bf.some(a => Rx(a).rxLandCreatureG && !lostAbilities(a))) m = { ...m, n: (m.n || 1) + 1, colors: [...new Set([...(m.colors || []), 'G'])] };
        return m;
    };
})();
