// Spellslinger Duels - rules pack: Bloomburrow Commander round 4 (2026-12-11): counters, Foods, Squirrels, Talents. Engine: 15zp-blc4.js (CMD ids start with blc_).
// Hoofprints of the Stag
clx('Whenever you draw a card, you may put a hoofprint counter on ~.', R => { R.trig.push({ ev: 'draw', fn: 'blc_myDraw', effects: [cmd('blc_hoofprint')] }); });
clx('{2}{W}, Remove four hoofprint counters from ~: Create a 4/4 white Elemental creature token with flying. Activate only during your turn.', (R, m, ctx) => { act(R, ctx.line, '{2}{W}', [{ t: 'token', n: 1, p: 4, q: 4, name: 'white Elemental', kw: ['flying'] }], a => { a.cost.removeNamedN = { kind: 'hoofprint', n: 4 }; a.yourTurn = true; }); });
// Communal Brewing
clx('When ~ enters, any number of target opponents each draw a card. Put an ingredient counter on ~, then put an ingredient counter on it for each card drawn this way.', R => { R.etb.push(cmd('blc_brewing')); });
clx('Whenever you cast a creature spell, that creature enters with X additional +1/+1 counters on it, where X is the number of ingredient counters on ~.', R => { R.trig.push({ ev: 'cast', fn: 'blc_castCreature', filter: 'any', effects: [cmd('blc_brewCast')] }); });
// Chitterspitter
clx('At the beginning of your upkeep, you may sacrifice a token. If you do, put an acorn counter on ~.', R => { R.trig.push({ ev: 'upkeep', who: 'your', effects: [cmd('blc_chitterspitter')] }); });
clx('Squirrels you control get +1/+1 for each acorn counter on ~.', R => { R.blcAcorn = true; });
// Sword of the Squeak
clx('Equipped creature gets +1/+1 for each creature you control with base power or toughness 1.', R => { R.blcSqueak = true; });
clx('Whenever a Hamster, Mouse, Rat, or Squirrel you control enters, you may attach ~ to that creature.', R => { R.trig.push({ ev: 'enters', fn: 'blc_squeakEnters', effects: [cmd('blc_swordAttach')] }); });
// Insatiable Frugivore
clx('When ~ enters, create a Food token, then you may exile three cards from your graveyard. If you do, repeat this process.', R => { R.etb.push(cmd('blc_frugivoreEtb')); });
clx('{3}{B}, Sacrifice X Foods: Creatures you control get +X/+0 and gain menace until end of turn.', (R, m, ctx) => { act(R, ctx.line, '{3}{B}', [cmd('blc_teamPump', { n: 'X' })], a => { a.cost.sacXKind = 'Food'; a.sacXAI = () => 0; }); });
// Chatterfang, Squirrel General
clx('If one or more tokens would be created under your control, those tokens plus that many 1/1 green Squirrel creature tokens are created instead.', R => { R.blcChatterfang = true; });
clx('{B}, Sacrifice X Squirrels: Target creature gets +X/-X until end of turn.', (R, m, ctx) => { act(R, ctx.line, '{B}', [{ t: 'pump', target: 'creature', p: 'X', q: '-X', kw: [], good: false }], a => { a.cost.sacXKind = 'Squirrel'; a.sacXAI = blcChatterXAI; }); });
// Hazel's Brewmaster
clx('Whenever ~ enters or attacks, exile up to one target card from a graveyard and create a Food token.', R => { R.etb.push(cmd('blc_brewmaster')); R.trig.push({ ev: 'attacks', fn: 'blc_selfAttacks', effects: [cmd('blc_brewmaster')] }); });
clx('Foods you control have all activated abilities of all creature cards exiled with ~.', R => { R.blcBrewmaster = true; });
// The Odd Acorn Gang
clx('Squirrels you control have "{T}: Target Squirrel gets +2/+2 and gains trample until end of turn. Activate only as a sorcery."', R => { R.blcAcornGang = true; });
clx('Whenever one or more Squirrels you control deal combat damage to a player, draw a card.', R => { R.trig.push({ ev: 'combatHitAny', fn: 'blc_squirrelsHit', effects: [{ t: 'draw', n: 1 }] }); });
// Gourmand's Talent (levels 1-3)
clx('During your turn, artifacts you control are Foods in addition to their other types and have "{2}, {T}, Sacrifice ~: You gain 3 life."', R => { R.trig.push({ ev: 'blcFlag', blcFlag: 'foods', effects: [] }); });
clx('Whenever you gain life for the first time each turn, create a 3/3 green Raccoon creature token.', R => { R.trig.push({ ev: 'gainLife', fn: 'blc_firstGain', effects: [{ t: 'token', n: 1, p: 3, q: 3, name: 'green Raccoon', kw: [] }] }); });
clx('Whenever you gain life for the first time each turn, put a +1/+1 counter on each creature you control.', R => { R.trig.push({ ev: 'gainLife', fn: 'blc_firstGain', effects: [cmd('blc_teamCounter')] }); });
// Fisher's Talent (levels 1-3)
clx('At the beginning of your upkeep, look at the top card of your library. You may reveal it if it\'s a land card. Create a 1/1 blue Fish creature token if you revealed it this way. Then draw a card.', R => { R.trig.push({ ev: 'upkeep', who: 'your', effects: [cmd('blc_fisher')] }); });
clx('If you would create a Fish token, create a 3/3 blue Shark creature token instead.', R => { R.trig.push({ ev: 'blcFlag', blcFlag: 'fishShark', effects: [] }); });
clx('If you would create a Shark token, create an 8/8 blue Octopus creature token instead.', R => { R.trig.push({ ev: 'blcFlag', blcFlag: 'sharkOctopus', effects: [] }); });
// Fortune Teller's Talent (level 2)
clx('As long as you\'ve cast a spell this turn, you may play cards from the top of your library.', R => { R.trig.push({ ev: 'blcFlag', blcFlag: 'fortune', effects: [] }); });
