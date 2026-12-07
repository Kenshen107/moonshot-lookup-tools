// Spellslinger Duels - rules pack trek2a (2026-12-07): the first 26 Star Trek cards (Academy Instructor to H.M.S. Bounty) the reader did not fully understand.
// Wordings only; engine pieces are in 15zq-trek2a.js (CMD ids start with t2a_). Uses cl / clx / cmd / act from rules/cmdr.js.
// Line text must use the reader's "~" form (run: node tests/card_status.js --trace "Card name").
const T2A = [];
const t2aRW = (re, id, fx) => { CMD_REWRITES.push([new RegExp(re.source, 'gi'), `§${id}.`]); T2A.push([new RegExp(`^§${id}$`), () => fx]); };
registerRules({ name: 'trek2a', effects: T2A, triggers: [], lines: [] });

// Academy Instructor: +1/+0 for each Officer token
clx('~ gets +1/+0 for each Officer token you control.', R => { R.t2aOfficer = true; });
// Andromedan Automatons
clx('When ~ enters, you may search your library for any number of cards named ~, reveal them, put them into your hand, then shuffle.', R => { R.etb.push(cmd('t2a_namedSearch')); });
// Cloak and Phaser (Strange new worlds)
clx('~ costs {X} less to cast, where X is the number of differently named lands you control.', R => { R.t2aLessLands = true; });
// B'Elanna Torres, Scrapper
clx('{2}, {T}: Surveil 2, then you may reveal the top card of your library. If an artifact card is revealed this way, draw a card. If you don\'t draw a card this way, put two +1/+1 counters on ~.', (R, m, ctx) => { act(R, ctx.line, '{2}, {T}', [cmd('t2a_belanna')]); });
// Brazen Bluff
clx('Choose target noncreature spell an opponent controls. That player may exile it. If they don\'t, you may cast a noncreature spell from your hand without paying its mana cost.', R => { R.spell = [cmd('t2a_bluff', { target: 'spell', filter: 't2OppNoncr' })]; });
// Chekov and McCoy: draw that many cards, once each turn
clx('Whenever you put one or more +1/+1 counters on ~, you may draw that many cards. Do this only once each turn.', R => {
    const tr = parseTrigger('Whenever you put one or more +1/+1 counters on ~, draw a card.');
    if (tr) tr.forEach(x => R.trig.push({ ...x, effects: [cmd('t2a_drawThatMany', { may: true })], once: 't2a_chekov' }));
});
// Dathon, His Heart Open
clx('Whenever you cast an enchantment spell, draw a card. If it\'s a Saga spell, ~ deals 2 damage to each opponent.', R => {
    const tr = parseTrigger('Whenever you cast an enchantment spell, draw a card.');
    if (tr) tr.forEach(x => R.trig.push({ ...x, effects: [...x.effects, cmd('t2a_sagaPing')] }));
});
clx('{2}: Choose a counter on target enchantment you control. Put another counter of that kind on it. Activate only as a sorcery.', (R, m, ctx) => { act(R, ctx.line, '{2}', [cmd('t2a_dupCounter', { target: 'perm', filter: 'enchantment you control', good: true })], a => { a.sorcery = true; }); });
// De-evolve
clx('Enchanted creature gets -4/-0, can\'t block, and is a Salamander.', R => { R.buff = { p: -4, q: 0, kw: ['cantblock'] }; R.buffBad = true; R.t2aSalamander = true; });
// Deanna Troi, Psychic Counsel
clx('Other creatures you control enter with an additional +1/+1 counter on them.', R => { R.entersPlus = { other: true, n: 1 }; });
// Dominion Infiltration (X)
t2aRW(/Choose 97 target creatures your opponents control\. For each of them, create a token that's a copy of that creature, except it has changeling\. Those tokens gain haste\. Exile those tokens at the beginning of the next end step\./, 't2aDominion', cmd('t2a_dominion', { n: 'X', multi: 'dominion' }));
// Dr. Leonard "Bones" McCoy: the two modes
t2aRW(/Return target non-Doctor permanent card from your graveyard to your hand/, 't2aMcCoy1', { t: 'regrow', what: 'non-Doctor permanent', bf: false });
t2aRW(/Choose up to one other target creature\. When it dies this turn, return that card to the battlefield under its owner's control with a \+1\/\+1 counter on it at the beginning of the next end step\./, 't2aMcCoy2', cmd('t2a_mccoyMark', { target: 'creature', optional: true, t2other: true, good: true }));
// Drivnod, Carnage Dominus: {B/P}{B/P}, exile three creature cards from your graveyard
clx('{B/P}{B/P}, Exile three creature cards from your graveyard: Put an indestructible counter on ~.', (R, m, ctx) => { act(R, ctx.line, '{0}', [cmd('t2a_drivnod')], a => { a.t2aDriv = true; }); });
// Erica Ortegas, Plucky Pilot
t2aRW(/you may put a land card from your hand onto the battlefield\. If you do, return a land you control to its owner's hand at the beginning of the next end step\./, 't2aErica', cmd('t2a_erica'));
// Ertai Resurrected: destroy another creature or planeswalker, its controller draws
t2aRW(/Destroy another target creature or planeswalker\. Its controller draws a card\./, 't2aErtai', cmd('t2a_destroyDraw', { target: 'perm', filter: 'creature or planeswalker', t2other: true }));
// Final Frontier / Genesis Device: basic land or Planet card onto the battlefield tapped
t2aRW(/Search your library for a basic land card or Planet card, put it onto the battlefield tapped, then shuffle\./, 't2aPlanetFetch', cmd('t2a_planetFetch'));
// Gaseous Anomaly
clx('{5}{U}, {T}, Sacrifice ~: Draw two cards. Create a tapped Planet land token named New Planet with "{T}: Add one mana of any color."', (R, m, ctx) => { act(R, ctx.line, '{5}{U}, {T}, Sacrifice ~', [{ t: 'draw', n: 2 }, cmd('gz_planet')]); });
// Genesis Device
clx('{3}{G}{G}, {T}, Sacrifice ~: Sacrifice any number of lands you control, then search your library for up to that many land cards, put them onto the battlefield tapped, then shuffle. Activate only as a sorcery.', (R, m, ctx) => { act(R, ctx.line, '{3}{G}{G}, {T}, Sacrifice ~', [cmd('t2a_genesisDevice')], a => { a.sorcery = true; }); });
// Genesis Effect
t2aRW(/~ deals 6 damage to target creature\. Destroy target land you control\. Create a tapped Planet land token named New Planet with "\{T\}: Add one mana of any color\."/, 't2aGenesisEffect', cmd('t2a_genesisEffect', { target: 'creature' }));
// Ghost of Illyria
t2aRW(/exile up to one other target nonland permanent you control\. Return that card to the battlefield under its owner's control at the beginning of the next end step\./, 't2aGhost', cmd('fr_blinkEnd', { target: 'perm', filter: 'nonland permanent', mine: true, notSelf: true, optional: true, good: true }));
// Gul Dukat, Colonial Prefect
clx('At the beginning of each end step, each opponent loses life equal to the life that player lost this turn. You gain life equal to the life lost this way.', R => { R.trig.push({ ev: 'end', who: 'each', effects: [cmd('t2a_dukat')] }); });
// Gwyndala, the Progeny
clx('When ~ enters, create a colorless Equipment artifact token named Neuroflux Heirloom with "Equipped creature gets +1/+1" and equip {2}. Attach it to ~.', R => { R.etb.push(cmd('t2a_heirloom')); });
clx('{2}: Each Equipment token you control becomes a copy of target Equipment you control until end of turn.', (R, m, ctx) => { act(R, ctx.line, '{2}', [cmd('t2a_equipCopy', { target: 'perm', filter: 'artifact you control', t2equip: true, good: true })]); });
// H.M.S. Bounty, Unlikely Timeship
clx('Whenever ~ deals combat damage to a player, draw a card. If you control a Whale and haven\'t begun an extra turn this game, take an extra turn after this one.', R => {
    const tr = parseTrigger('Whenever ~ deals combat damage to a player, draw a card.');
    if (tr) tr.forEach(x => R.trig.push({ ...x, effects: [cmd('t2a_bounty')] }));
});
