// Spellslinger Duels - rules pack trek2c (2026-12-07): Star Trek cards Starfleet Spanner Jockey to Zefram Cochrane the reader did not fully understand.
// Wordings only; engine pieces are in 15zq-trek2c.js (CMD ids start with t2c_). Uses cl / clx / cmd / act from rules/cmdr.js.
// Line text must use the reader's "~" form (run: node tests/card_status.js --trace "Card name").
const T2C = [];
const t2cRW = (re, id, fx) => { CMD_REWRITES.push([new RegExp(re.source, 'gi'), `§${id}.`]); T2C.push([new RegExp(`^§${id}$`), () => fx]); };
registerRules({ name: 'trek2c', effects: T2C, triggers: [], lines: [] });

// Starfleet Spanner Jockey
clx('As long as you\'ve cast a noncreature spell this turn, ~ can attack as though it didn\'t have defender.', R => { R.t2cSpanner = true; });
// Stray from History
t2cRW(/Return one or two target creature and\/or Spacecraft cards from your graveyard to your hand\./, 't2cStray1', { t: 'regrow', what: 'creature or Spacecraft', count: 2 });
t2cRW(/Target opponent reveals their hand\. You choose a nonland card from it\. Exile that card\./, 't2cStray2', cmd('t2c_peekExile', { target: 'player', oppOnly: true }));
// Subspace Anomaly
clx('{4}{W}, {T}, Sacrifice ~: Create two 1/1 red Officer creature tokens. Create a tapped Planet land token named New Planet with "{T}: Add one mana of any color."', (R, m, ctx) => { act(R, ctx.line, '{4}{W}, {T}, Sacrifice ~', [{ t: 'token', n: 2, p: 1, q: 1, name: 'red Officer', kw: [] }, cmd('gz_planet')]); });
// Sulu, Heroic Helmsman
clx('~ stations Spacecraft and crews Vehicles as though his power were tripled.', R => { R.t2cTriple = true; });
// Sulu, Space Swashbuckler
clx('Whenever ~ becomes tapped, if an Equipment or Spacecraft entered the battlefield under your control this turn, draw a card.', R => { const tr = parseTrigger('Whenever ~ becomes tapped, draw a card.'); if (tr) tr.forEach(x => R.trig.push({ ...x, effects: [cmd('t2c_suluDraw')] })); });
// Sylvia Tilly, Joy of Discovery
clx('At the beginning of combat on your turn, you may pay {1} and exile a card from your graveyard. When you do, put a +1/+1 counter on target creature.', R => { R.trig.push({ ev: 'combat', who: 'your', effects: [cmd('t2c_tilly')] }); });
// Targ Wrangler
clx('At the beginning of your end step, if ~ attacked this turn, sacrifice a nonland permanent.', R => { R.trig.push({ ev: 'end', who: 'your', effects: [cmd('t2c_targ')] }); });
// Tasha Yar, Out of Time
clx('{2}{R}, Exile ~ from your graveyard: Create a token that\'s a copy of ~. Sacrifice it at the beginning of the next end step. Activate only as a sorcery.', (R, m, ctx) => { const a = act(R, ctx.line, '{2}{R}', [cmd('t2c_tasha')], a => { a.cost.exileSelfGy = true; a.sorcery = true; a.gy = true; }); R.acts.pop(); (R.gyActs = R.gyActs || []).push(a); });
// Tell Me What You See
clx('When ~ enters, target opponent may have you draw a card. If they don\'t, they lose 4 life and you surveil 1.', R => { R.etb.push(cmd('t2c_tellMe', { target: 'player', oppOnly: true })); });
// Test of Identity
t2cRW(/Target Klingon gets \+1\/\+1 and gains double strike until end of turn\./, 't2cIdKlingon', cmd('t2c_klingonPump', { target: 'creature', t2cType: 'Klingon', good: true }));
t2cRW(/Discard a card\. If you do, draw two cards\./, 't2cIdStarfleet', cmd('t2c_rummage2'));
// Test of Priorities
t2cRW(/Surveil 2, then draw a card\./, 't2cPrio1', cmd('t2c_surveilDraw'));
t2cRW(/Exile target creature you control\. Return that card to the battlefield under its owner's control at the beginning of the next end step\./, 't2cPrio2', cmd('fr_blinkEnd', { target: 'creature', mine: true, good: true }));
// The Caretaker
clx('At the beginning of each end step, if you faced a dilemma this turn, target opponent exiles cards from the top of their library until they exile a nonland card. You may cast that card without paying its mana cost.', R => { R.trig.push({ ev: 'end', who: 'each', effects: [cmd('t2c_caretaker', { target: 'player', oppOnly: true })] }); });
// The Destruction of Praxis (Strange new worlds)
clx('All creatures get -X/-X until end of turn, where X is the number of differently named lands you control. If X is 6 or more, create two 2/1 red Klingon Warrior creature tokens with haste.', R => { R.spell = [cmd('t2c_praxis')]; });
// The Measure of a Man
t2cRW(/Exile up to one target nontoken artifact or creature\./, 't2cMeasure1', cmd('t2c_measureExile', { target: 'perm', filter: 'artifact or creature', t2cNontoken: true, optional: true }));
t2cRW(/Return the exiled card to the battlefield under its owner's control\. You gain 2 life\./, 't2cMeasure3', cmd('t2c_measureReturn'));
// The Naked Time
t2cRW(/Whenever a creature you control enters this turn, put a \+1\/\+1 counter on it and it gains haste until end of turn\./, 't2cNaked2', cmd('t2c_nakedTime'));
// The Needs of the Many
clx('Creatures you control gain hexproof and indestructible until end of turn. You gain hexproof until end of turn. Prevent all damage that would be dealt to you this turn. Exile ~.', R => { R.spell = [cmd('t2c_needs')]; });
// Troi, Winging It
clx('Whenever an opponent draws a card during your turn, create a 1/1 blue Faerie creature token with flying.', R => { const tr = parseTrigger('Whenever an opponent draws a card, draw a card.'); if (tr) tr.forEach(x => R.trig.push({ ...x, cond: 'it is your turn', effects: [{ t: 'token', n: 1, p: 1, q: 1, name: 'blue Faerie', kw: ['flying'] }] })); });
// Uhura, Xenolinguist
clx('Whenever a non-Human creature enters, you may pay {1}. If you do, draw a card.', R => { R.trig.push({ ev: 'enters', fn: 't2c_nonHuman', effects: [cmd('t2c_uhura')] }); });
// Vulcan Mind-Meld
clx('Target opponent looks at the top card of your library, then exiles it face down. You look at the top two cards of their library, then exile them face down. For each card exiled this way, the player who exiled it may play it for as long as it remains exiled. Mana of any type can be spent to cast spells this way.', R => { R.spell = [cmd('t2c_meld', { target: 'player', oppOnly: true })]; });
// Will Riker, First in the Field
clx('At the beginning of combat on your turn, reveal cards from the top of your library until you reveal two land cards. Put those land cards onto the battlefield and the rest on the bottom of your library in a random order. Sacrifice those lands at the beginning of your next end step.', R => { R.trig.push({ ev: 'combat', who: 'your', effects: [cmd('t2c_riker')] }); });
// Worf, Still Not Merry
clx('Whenever ~ attacks, for each attacking non-Faerie creature, create a tapped and attacking 1/1 blue Faerie creature token with flying.', R => { R.trig.push({ ev: 'attacks', fn: 'selfAttacks', effects: [cmd('t2c_worf')] }); });
// Zefram Cochrane, Warp Pioneer
clx('Once during each of your turns, you may cast an artifact spell from the top of your library.', R => { R.t2cZefram = true; });
clx('Spacecraft you control enter with two additional charge counters on them.', R => { R.t2cSpacecraftCharge = 2; });
