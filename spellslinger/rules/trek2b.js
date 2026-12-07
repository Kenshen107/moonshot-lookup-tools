// Spellslinger Duels - rules pack trek2b (2026-12-07): Star Trek cards Holo-Engineer to Starfleet Security the reader did not fully understand.
// Wordings only; engine pieces are in 15zq-trek2b.js (CMD ids start with t2b_). Uses cl / clx / cmd / act from rules/cmdr.js.
// Line text must use the reader's "~" form (run: node tests/card_status.js --trace "Card name").
const T2B = [];
const t2bRW = (re, id, fx) => { CMD_REWRITES.push([new RegExp(re.source, 'gi'), `§${id}.`]); T2B.push([new RegExp(`^§${id}$`), () => fx]); };
registerRules({ name: 'trek2b', effects: T2B, triggers: [], lines: [] });
const t2bSkipBullets = ctx => { while (ctx.lines[ctx.li + 1] && ctx.lines[ctx.li + 1].startsWith('•')) ctx.li++; };

// Holo-Engineer: every token you would create is a 3/3 Illusion instead
clx('If one or more tokens would be created under your control, that many 3/3 colorless Illusion artifact creature tokens are created instead.', R => { R.t2bHolo = true; });
// Hologram Janeway
clx('Whenever you attack while creatures you control have total power 8 or greater, put a +1/+1 counter on target creature.', R => { const fx = parseEffects('put a +1/+1 counter on target creature'); R.trig.push({ ev: 'attacks', fn: 't2b_janeway', effects: fx }); });
// Infinite Diversity (Federation)
clx('Exile target instant or sorcery card from your graveyard. Copy that card X times, where X is the number of creature types among non-Borg creatures you control. You may cast the copies without paying their mana costs. Exile ~.', R => { R.spell = [cmd('t2b_infDiv')]; });
// Jadzia Dax, Living Legacy
clx('At the beginning of your first main phase, put a +1/+1 counter on ~, then add an amount of {G} equal to the number of counters on it.', R => { R.trig.push({ ev: 'main1', effects: [cmd('t2b_jadzia')] }); });
// Jean-Luc, Mon Capitaine (Federation)
clx('Faeries you control enter with an additional +1/+1 counter on them for each creature type among non-Borg creatures you already control.', R => { R.entersPlus = { sub: 'Faerie', perFedTypes: true }; });
// Jett Reno, Problem Solver
clx('Whenever ~ becomes tapped, surveil 1. If her power is 4 or greater, instead draw a card.', R => { const tr = parseTrigger('Whenever ~ becomes tapped, draw a card.'); if (tr) tr.forEach(x => R.trig.push({ ...x, effects: [cmd('t2b_jett')] })); });
// Kai Winn, Faithless Leader
clx('As ~ enters, choose a nonland card name.', R => { R.etb.push(cmd('t2b_kaiName')); });
clx('Whenever an opponent casts a spell with the chosen name or activates an ability of a source with the chosen name, that player loses 3 life.', R => { R.t2bKai = true; });
// Khan, Despot by Design
clx('When ~ enters, ~ deals 1 damage to each opponent and each creature your opponents control.', R => { R.etb.push(cmd('t2b_khan')); });
// Kirk, Man of Action
clx('Other Officers, Artificers, Doctors, Pilots, Scientists, and Spacecraft creatures you control get +2/+2.', R => { R.statics.push({ other: true, spec: { type: 'Creature', sub: ['Officer', 'Artificer', 'Doctor', 'Pilot', 'Scientist', 'Spacecraft'] }, p: 2, q: 2, kw: [] }); });
// La Forge, Thoughtful as Ever
clx('{T}: For each permanent you control that you\'ve put a counter on this turn, create a 1/1 blue Faerie creature token with flying.', (R, m, ctx) => { act(R, ctx.line, '{T}', [cmd('t2b_laforge')]); });
// Lwaxana Troi, Charming Guest
clx('{2}, {T}: Choose another target creature you control. For as long as ~ remains tapped, if a triggered ability of that creature triggers, that ability triggers an additional time.', (R, m, ctx) => { act(R, ctx.line, '{2}, {T}', [cmd('t2b_lwaxana', { target: 'creature', mine: true, t2other: true, good: true })]); });
// MACO Strike Team
clx('Whenever a creature you control becomes the target of a spell or ability an opponent controls, create a tapped 1/1 red Officer creature token.', R => { R.trig.push({ ev: 'targeted', fn: 't2b_macoTarget', effects: [{ t: 'token', n: 1, p: 1, q: 1, name: 'red Officer', kw: [], tapped: true }] }); });
// Make It So (first mode; the second mode already reads)
t2bRW(/Untap target permanent you control\. Target player draws two cards\./, 't2bMakeItSo', cmd('t2b_makeItSo', { target: 'perm', filter: 'permanent you control', good: true }));
// Overflow Submatrix
clx('Once during each of your turns, you may cast an artifact creature spell from your graveyard. If you cast a spell this way, that artifact creature enters with a finality counter on it.', R => { R.t2bSubmatrix = true; });
// Pah-Wraith (Strange new worlds)
clx('Whenever ~ attacks, creatures you control get +X/+0 until end of turn, where X is the number of differently named lands you control.', R => { R.trig.push({ ev: 'attacks', fn: 'selfAttacks', effects: [cmd('t2b_pah')] }); });
// Pattern Buffer Preservation
clx('Look at the top two cards of your library. Put one of them into your hand and the other into your graveyard.', R => { R.spell = [cmd('t2b_buffer')]; });
// Q, Your Illustrious Host
clx('Tap three untapped Faeries you control: Exile cards from the top of your library until you exile a nonland card. You may cast that card without paying its mana cost.', (R, m, ctx) => { act(R, ctx.line, '{0}', [cmd('t2b_q')], a => { a.cost.tapOtherN = 3; a.cost.tapOtherType = 'Faerie'; a.cost.tapOtherIncl = true; }); });
// Riku of Many Paths: the trigger line and its three bullets
clx('Whenever you cast a modal spell, choose up to X, where X is the number of times you chose a mode for that spell —', (R, m, ctx) => { R.trig.push({ ev: 'cast', fn: 't2b_rikuCast', effects: [cmd('t2b_riku')] }); t2bSkipBullets(ctx); });
// Rules of Acquisition: the two modes (the bullets start with "Follow the 3rd Rule — ")
t2bRW(/Gain control of target nonland permanent an opponent controls\. That opponent draws three cards\./, 't2bRule3', cmd('t2b_rule3', { target: 'perm', filter: 'nonland permanent', theirs: true }));
t2bRW(/Target opponent gains control of target nonland permanent you control\. If they do, you draw three cards\./, 't2bRule98', cmd('t2b_rule98', { target: 'perm', filter: 'nonland permanent you control', good: false }));
// Sarek, Federation Ambassador
clx('At the beginning of combat on your turn, draw a card for every five creature types among non-Borg creatures you control. If you draw three or more cards this way, put two +1/+1 counters on each creature you control.', R => { R.trig.push({ ev: 'combat', who: 'your', effects: [cmd('t2b_sarek')] }); });
// Sela, Tal Shiar Paradox
clx('Whenever one or more cards leave your graveyard, create a tapped 2/2 black Romulan creature token.', R => { R.trig.push({ ev: 'gyLeave', effects: [{ t: 'token', n: 1, p: 2, q: 2, name: 'black Romulan', kw: [], tapped: true }] }); });
// Sen Triplets
clx('At the beginning of your upkeep, choose target opponent. This turn, that player can\'t cast spells or activate abilities and plays with their hand revealed. You may play lands and cast spells from that player\'s hand this turn.', R => { R.trig.push({ ev: 'upkeep', who: 'your', effects: [cmd('t2b_sen', { target: 'player', oppOnly: true })] }); });
// Sisay, Weatherlight Captain
clx('~ gets +1/+1 for each color among other legendary permanents you control.', R => { R.t2bSisay = true; });
clx('{W}{U}{B}{R}{G}: Search your library for a legendary permanent card with mana value less than ~\'s power, put that card onto the battlefield, then shuffle.', (R, m, ctx) => { act(R, ctx.line, '{W}{U}{B}{R}{G}', [cmd('t2b_sisay')]); });
// Species 8472 (Strange new worlds)
clx('~ can\'t be the target of abilities from artifact sources your opponents control.', R => { R.t2bNoArtifactAbilities = true; });
// Spock, Voice of Reason
clx('{2}, {T}: Draw a card for each nontoken permanent you control that entered this turn.', (R, m, ctx) => { act(R, ctx.line, '{2}, {T}', [cmd('t2b_spock')]); });
// Starfleet Security
clx('When ~ dies during your turn, investigate.', R => { const tr = parseTrigger('When ~ dies, investigate.'); if (tr) tr.forEach(x => R.trig.push({ ...x, cond: 'it is your turn' })); });
