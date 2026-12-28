// Spellslinger Duels - rules pack tt1 (2026-12-22): Modern Horizons 3 Commander, Tricky Terrain (M3C). Engine: 15zz-tt1.js (CMD ids start with tt_).
const ttActS = (R, line, cost, effects, patch) => { const a = parseActivated(`${cost}: Draw a card. Activate only as a sorcery.`, R); a.effects = effects; a.text = line; if (patch) patch(a); R.acts.push(a); return a; };

// Jyoti, Moag Ancient
clx('When ~ enters, create a 1/1 green Forest Dryad land creature token for each time you\'ve cast your commander from the command zone this game.', R => { R.etb.push(cmd('tt_dryads')); });
clx('At the beginning of each combat, land creatures you control get +X/+X until end of turn, where X is ~\'s power.', R => { R.trig.push({ ev: 'combat', fn: 'tt_anyCombat', effects: [cmd('tt_jyotiPump')] }); });
// Desert Warfare
clx('Whenever you sacrifice a Desert and whenever a Desert card is put into your graveyard from your hand or library, put that card onto the battlefield under your control at the beginning of your next end step.', R => { R.ttDesertWarfare = true; });
clx('At the beginning of combat on your turn, if you control five or more Deserts, create that many 1/1 red, green, and white Sand Warrior creature tokens. They gain haste.', R => { R.trig.push({ ev: 'combat', fn: 'tt_fiveDeserts', effects: [cmd('tt_sandWarriors')] }); });
// Trenchpost
clx('{3}, {T}: Target player mills a card for each Locus you control.', (R, m, ctx) => { act(R, ctx.line, '{3}, {T}', [cmd('tt_trenchpost', { target: 'player', good: false })]); });
// Sage of the Maze
clx('{T}: Until end of turn, target land you control becomes an X/X Citizen creature with haste in addition to its other types, where X is twice the number of Gates you control. Activate only as a sorcery.', (R, m, ctx) => { ttActS(R, ctx.line, '{T}', [cmd('tt_sage', { target: 'perm', filter: 'ce:myLand', good: true })]); });
// Basilisk Gate
clx('{2}, {T}: Target creature gets +X/+X until end of turn, where X is the number of Gates you control. Activate only as a sorcery.', (R, m, ctx) => { ttActS(R, ctx.line, '{2}, {T}', [cmd('tt_gatePump', { target: 'creature', good: true })]); });
// Aggressive Biomancy
clx('Create 97 tokens that are copies of target creature you control, except they have "When ~ enters, it fights up to one target creature you don\'t control."', R => { R.spell = [cmd('tt_biomancy', { n: 'X', target: 'creature', filter: 'ce:mine', good: true })]; });
// Lair of the Hydra
clx('If you control two or more other lands, ~ enters tapped.', R => { R.ttTappedIfLands = 2; });
cl(/^\{X\}\{G\}: Until end of turn, ~ becomes an X\/X green Hydra creature\. It's still a land\. X can't be 0\.$/, (R, m, ctx) => {
    const a = parseActivated('{X}{G}: Draw X cards.', R); a.effects = [cmd('tt_lair', { n: 'X' })]; a.text = ctx.line; R.acts.push(a);
});
// Nissa, Steward of Elements
clx('0: Look at the top card of your library. If it\'s a land card or a creature card with mana value less than or equal to the number of loyalty counters on ~, you may put that card onto the battlefield.', (R, m, ctx) => { R.acts.push({ loyalty: 0, effects: [cmd('tt_nissaLook')], text: ctx.line, sorcery: true }); });
clx('−6: Untap up to two target lands you control. They become 5/5 Elemental creatures with flying and haste until end of turn. They\'re still lands.', (R, m, ctx) => { R.acts.push({ loyalty: -6, effects: [cmd('tt_nissaLands')], text: ctx.line, sorcery: true }); });
// Magus of the Candelabra
clx('{X}, {T}: Untap X target lands.', (R, m, ctx) => { const a = parseActivated('{X}, {T}: Draw X cards.', R); a.effects = [cmd('tt_magus', { n: 'X' })]; a.text = ctx.line; R.acts.push(a); });
// Summary Dismissal
clx('Exile all other spells and counter all abilities.', R => { R.spell = [cmd('tt_dismissal')]; });
// Vivien Reid
clx('−8: You get an emblem with "Creatures you control get +2/+2 and have vigilance, trample, and indestructible."', (R, m, ctx) => { R.acts.push({ loyalty: -8, effects: [cmd('tt_vivienEmblem')], text: ctx.line, sorcery: true }); });
// Finale of Revelation
clx('Draw 97 cards. If 97 is 10 or more, instead shuffle your graveyard into your library, draw 97 cards, untap up to five lands, and you have no maximum hand size for the rest of the game.', R => { R.spell = [cmd('tt_finale', { n: 'X' })]; });
// Mana Reflection
clx('If you tap a permanent for mana, it produces twice as much of that mana instead.', R => { R.ttManaReflection = true; });
// Uro
clx('When ~ enters, sacrifice it unless it escaped.', (R, m, ctx) => { if (!ctx || !ctx.card || ctx.card.name !== 'Uro, Titan of Nature\'s Wrath') return false; R.etb.push(cmd('tt_uroSac')); });
cl(/^Escape—\{G\}\{G\}\{U\}\{U\}, Exile five other cards from your graveyard\.$/, R => { R.escape = { cost: parseCost('{G}{G}{U}{U}'), n: 5 }; });
// Dark Depths
clx('When ~ has no ice counters on it, sacrifice it. If you do, create Marit Lage, a legendary 20/20 black Avatar creature token with flying and indestructible.', R => { R.ttDepths = true; });
// Omo, Queen of Vesuva
clx('Whenever ~ enters or attacks, put an everything counter on each of up to one target land and up to one target creature.', R => { R.etb.push(cmd('tt_omoCounters')); R.trig.push({ ev: 'attacks', fn: 'selfAttacks', effects: [cmd('tt_omoCounters')] }); });
clx('Each land with an everything counter on it is every land type in addition to its other types.', R => { R.ttEverything = true; });
clx('Each nonland creature with an everything counter on it is every creature type.', R => { R.ttEverything = true; });
// March from Velis Vel
clx('Choose a nonbasic land type. Each land you control of that type becomes a copy of target creature you control until end of turn and gains haste until end of turn.', R => { R.spell = [cmd('tt_march')]; });
// Sunken Palace: the exile cost and the {U} are a mana ability; the rider copies what the mana is spent on
clx('{1}{U}, {T}, Exile seven cards from your graveyard: Add {U}. When you spend this mana to cast a spell or activate an ability, copy that spell or ability. You may choose new targets for the copy.', (R, m, ctx) => { act(R, ctx.line, '{1}{U}, {T}', [cmd('tt_palaceMana')], a => { a.cost.exileGy = 7; }); });
