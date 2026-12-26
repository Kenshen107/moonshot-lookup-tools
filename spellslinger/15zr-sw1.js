// Spellslinger Duels - engine pieces of rules pack sw1 (spellslinger/rules/sw1.js, 2026-12-10).
// Surge: castable for the surge cost once you have cast another spell this turn (this one isn't counted yet when the cost is chosen).
COND_EXTRA.push([/^sw1 you cast another spell this turn$/, () => P => ((G.castBy || Z())[P.i] || 0) >= 1]);
// Dark Fortress and the like: colored mana only if the land entered this turn or you control a basic land
{
    const sw1ManaOf = manaOf;
    manaOf = function (o) {
        const m = sw1ManaOf.apply(this, arguments);
        if (!m || !G || !o || !o.card) return m;
        const R = Rx(o);
        if (!R.mana || R.mana.cond !== 'sw1BasicOrNew' || lostAbilities(o)) return m;
        const P = G.players[o.owner];
        if (o.enteredTurn === G.turn || (P && P.bf.some(x => x !== o && isBasic(x.card)))) return m;
        return R.mana.freeC ? { colors: ['C'], n: 1 } : null;
    };
}
// Leeches: your own spells of the color cost one more mana of it
{
    const sw1CostOf = costOf;
    costOf = function (P, o) {
        const c = sw1CostOf.apply(this, arguments);
        if (!G || !c || !P || !o || !o.card || Rx(o).kind === 'land') return c;
        let out = c;
        for (const x of P.bf) {
            const t = Rx(x).selfColorTax;
            if (!t || lostAbilities(x) || !(o.card.colors || []).includes(t.color)) continue;
            if (out === c) out = { ...c };
            out[t.pip] = (out[t.pip] || 0) + 1;
        }
        return out;
    };
}
