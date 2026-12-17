// Spellslinger Duels - rules pack pc3: Commander precon plan, Round 3 (2026-12-17): Eldrazi Incursion (M3C), Mishra's Burnished Banner (BRC),
// Chaos Incarnate (SCD), Built From Scratch (C14) and Counterpunch (CMD).
// Engine: 15zz-pc3.js (CMD ids start with p3_). Line text uses the reader's "~" form; "97" stands for X; "−" is the real minus sign.

registerRules({
    name: 'pc3',
    effects: [],
    triggers: [],
    examples: []
});

// ===== Eldrazi Incursion (M3C) =====
clx('Whenever ~ or another colorless creature you control dies, you get an experience counter.', R => { R.trig.push({ ev: 'dies', fn: 'p3_colorlessDies', effects: [cmd('p2_experience')] }); });
clx('{W}{U}{B}{R}{G}: Creatures you control get +X/+X until end of turn, where X is the number of experience counters you have. Scions and Spawns you control gain indestructible and annihilator 1 until end of turn.', (R, m, ctx) => { act(R, ctx.line, '{W}{U}{B}{R}{G}', [cmd('p3_azlask')]); });
clx('When ~ enters, sacrifice any number of creatures each with base power or toughness 1 or less. Create that many 4/4 colorless Eldrazi Angel creature tokens with flying and vigilance.', R => { R.etb.push(cmd('p3_aberration')); });
clx('At the beginning of combat on your turn, switch the power and toughness of each of any number of target creatures until end of turn.', R => { R.trig.push({ ev: 'combat', effects: [cmd('p3_switch', { multi: 'p3switch' })] }); });
clx('+1: Exile the top card of your library face down and look at it. Create a 2/2 colorless Spirit creature token. When that token leaves the battlefield, put the exiled card into your hand.', (R, m, ctx) => { R.acts.push({ loyalty: 1, effects: [cmd('p3_ugin')], text: ctx.line, sorcery: true }); });
clx('−3: Destroy target permanent that\'s one or more colors.', (R, m, ctx) => { R.acts.push({ loyalty: -3, effects: [{ t: 'destroy', target: 'perm', filter: 'p3:colored' }], text: ctx.line, sorcery: true }); });
clx('Scry X, where X is the greatest mana value among permanents you control, then draw three cards.', R => { R.spell = [cmd('p3_insight')]; });
clx('Whenever you cast an Eldrazi creature spell with mana value 7 or greater, you may exile ~ from your graveyard. If you do, ~ deals 5 damage to each creature.', R => { R.p3KozReturn = true; });
clx('When you cast ~, you may pay {C}. If you do, create a 1/1 colorless Eldrazi Scion creature token for each nontoken creature that died under your control this turn. Those tokens have "Sacrifice ~: Add {C}."', R => { R.p3Redeemer = true; });
cl(/^Emerge (\{[^ ]+)$/, (R, m) => { R.alt = { mana: parseCost(m[1]), life: 0, exile: null, cond: null, text: `cast it with emerge (${m[1]}, sacrificing a creature)`, p3Emerge: true }; });
clx('When ~ enters, you may put two cards your opponents own from exile into their owners\' graveyards. If you do, counter target spell.', R => { R.etb.push(cmd('p3_nullifier', { target: 'spell' })); });
clx('{1}, {T}, Sacrifice ~: Destroy target nonbasic land. Activate only if an opponent controls four or more lands.', (R, m, ctx) => { act(R, ctx.line, '{1}, {T}, Sacrifice ~', [{ t: 'destroy', target: 'perm', filter: 'p3:nonbasicLand' }], a => { a.onlyIf = 'p3: an opponent controls four or more lands'; }); });
clx('Look at the top five cards of your library. You may reveal a colorless card from among them and put it into your hand. Then put the rest on the bottom of your library in any order.', R => { R.spell = [cmd('p3_stirrings')]; });
