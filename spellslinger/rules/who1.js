// Spellslinger Duels - rules pack who1 (2026-12-26): Doctor Who Commander deck Blast from the Past (WHO). Engine: 15zz-who1.js (CMD ids start with who_).
// Shared helpers for the whole Doctor Who round (who1..who4 load after this file).
const whoSaga = (R, chapters, effects) => { R.saga = R.saga || {}; chapters.forEach(n => { (R.saga[n] = R.saga[n] || []).push(...effects); }); };
// a "Choose one —" line followed by its bullets: build(R, bullets) must return true when it reads that exact card
const whoModalLines = (ctx, n) => Array.from({ length: n }, (_, k) => String(ctx.lines[ctx.li + 1 + k] || '').replace(/^•\s*/, ''));
// ===== The Doctors and companions =====
clx('Would You Like A...? — Once each turn, you may play a historic land or cast a historic spell from the top of your library. When you do, create a Food token.', R => { R.whoTop = true; });
clx('{1}, {T}: Create a tapped token that\'s a copy of target token that entered this turn.', (R, m, ctx) => { act(R, ctx.line, '{1}, {T}', [cmd('who_romana', { target: 'perm', filter: 'whoTokenNew' })]); });
clx('Each historic card in your hand has cycling {2}{W}.', R => { R.whoJo = true; });
clx('Whenever you cycle a card, put a +1/+1 counter on ~.', R => { R.trig.push({ ev: 'cycled', fn: 'who_myCycle', effects: [{ t: 'counters', n: 1, target: 'self' }] }); });
clx('Sagas you control have read ahead.', R => { R.whoReadAhead = true; });
clx('Each Saga spell you cast has replicate. The replicate cost is equal to its mana cost.', R => { R.whoReplicateSaga = true; });
clx('The first historic spell you cast each turn has convoke.', R => { R.whoPeri = true; });
clx('{2}{U}, {T}: Copy target activated or triggered ability you control. You may choose new targets for the copy.', (R, m, ctx) => { act(R, ctx.line, '{2}{U}, {T}', [cmd('fr_echo', { target: 'sx_myAbility' })]); });
clx('Whenever ~ attacks, sacrifice any number of artifacts. When you sacrifice one or more artifacts this way, tap up to that many target creatures and draw that many cards.', R => { R.trig.push({ ev: 'attacks', fn: 'who_selfAttacks', effects: [cmd('who_nyssa')] }); });
clx('Whenever an opponent draws a card except the first one they draw in each of their draw steps, put a +1/+1 counter on ~.', R => { R.trig.push({ ev: 'draw', fn: 'who_leela', effects: [{ t: 'counters', n: 1, target: 'self' }] }); });
clx('Nitro-9 — Whenever ~ attacks, you may sacrifice an artifact. When you do, put a +1/+1 counter on ~, then it fights up to one target creature defending player controls.', R => { R.trig.push({ ev: 'attacks', fn: 'who_selfAttacks', effects: [cmd('who_ace')] }); });
clx('If you would planeswalk, instead look at the top two cards of your planar deck, put one on the bottom of your planar deck and the other on top, then planeswalk.', R => { R.whoInert = true; }); // there is no planar deck outside a Planechase game (CR 701.31a)
clx('Whenever you cast a historic spell, ~ gets +X/+X until end of turn, where X is that spell\'s mana value.', R => { R.trig.push({ ev: 'cast', fn: 'who_castHistoric', effects: [cmd('who_jamie')] }); });
clx('Players have no maximum hand size.', R => { R.whoNoMax = true; });
clx('At the beginning of your end step, each player may draw a card. Each opponent who does can\'t attack you or permanents you control during their next turn.', R => { R.trig.push({ ev: 'end', who: 'your', effects: [cmd('who_second')] }); });
clx('~ gets +1/+1 for each noncreature token you control.', R => { R.whoThird = true; });
clx('When ~ enters, create your choice of a Clue token, a Food token, or a Treasure token.', R => { R.etb.push(cmd('who_third')); });
clx('Whenever you cast a historic spell, copy it, except the copy isn\'t legendary. This ability triggers only once each turn.', R => { R.trig.push({ ev: 'cast', fn: 'who_sixth', effects: [cmd('who_sixthCopy')] }); });
clx('Whenever ~ attacks, choose a card in your hand. Defending player guesses whether that card\'s mana value is greater than the number of artifacts you control. If they guessed wrong, you may cast it without paying its mana cost. If you don\'t cast a spell this way, investigate.', R => { R.trig.push({ ev: 'attacks', fn: 'who_selfAttacks', effects: [cmd('who_seventh')] }); });
clx('Once during each of your turns, you may play a historic land or cast a historic permanent spell from your graveyard. If you do, it gains "If ~ would leave the battlefield, exile it instead of putting it anywhere else."', R => { R.whoEighth = true; });
clx('The Most Important Punch in History — {1}{G}, {T}: ~ deals damage equal to twice its power to another target creature. Activate only once.', (R, m, ctx) => { act(R, ctx.line, '{1}{G}, {T}', [cmd('who_punch')], a => { a.onceEver = true; }); });
clx('Whenever ~ attacks, another target legendary creature can\'t be blocked this turn.', R => { R.trig.push({ ev: 'attacks', fn: 'who_selfAttacks', effects: [cmd('who_bessie')] }); });
clx('As long as equipped creature is attacking, it has first strike and must be blocked by a Dalek if able.', R => { R.whoBat = true; });
// ===== Spells =====
clx('Draw cards equal to the greatest mana value among historic permanents you control.', R => { R.spell = [cmd('who_traverse')]; });
clx('Search your library and/or graveyard for up to five Doctor cards, reveal them, and put them into your hand. If you search your library this way, shuffle. If ~ was kicked, put those cards onto the battlefield instead of putting them into your hand.', R => { R.spell = [cmd('who_fiveDoctors')]; });
clx('Cast ~ only if you control two or more Doctors.', R => { R.whoDoctors2 = true; });
clx('Affinity for historic permanents', R => { R.affinityHistoric = true; });
clx('Until end of turn, target Time Lord you control gains "When ~ dies, reveal cards from the top of your library until you reveal a Time Lord creature card. Put that card onto the battlefield and the rest on the bottom of your library in a random order."', R => { R.spell = [cmd('who_regen', { target: 'perm', filter: 'whoTimeLordMine', good: true })]; });
clx('Whenever ~ attacks, if you control a Time Lord, the next spell you cast this turn has cascade and you may planeswalk.', R => { R.trig.push({ ev: 'attacks', fn: 'who_selfAttacks', effects: [cmd('who_tardis')] }); });
cl(/^Choose one \u2014$/, (R, m, ctx) => {
    const b = whoModalLines(ctx, 3);
    if (b[0] === 'Destroy all tokens.' && b[1] === 'Destroy all nonland, nontoken permanents.') {
        R.modes = [[{ t: 'wipe', how: 'destroy', what: 'tokens' }], [{ t: 'wipe', how: 'destroy', what: 'nonland nontoken permanents' }]]; R.modeN = { min: 1, max: 1 }; ctx.li += 2; return true;
    }
    if (b[0] === 'Counter all other spells.' && b[1] === 'Switch each creature\'s power and toughness until end of turn.' && b[2] === 'Creatures can\'t be blocked this turn.') {
        R.modes = [[cmd('who_reverseCounter')], [cmd('who_reverseSwitch')], [cmd('who_reverseUnblock')]]; R.modeN = { min: 1, max: 1 }; ctx.li += 3; return true;
    }
    return false;
});
// ===== Sagas =====
clx('I — Put two stun counters on each of up to two target tapped creatures.', R => { whoSaga(R, [1], [cmd('who_androzani1')]); });
clx('II, III — For each non-Saga permanent, choose a counter on it. You may put an additional counter of that kind on that permanent.', R => { whoSaga(R, [2, 3], [cmd('who_androzani2')]); });
clx('I — Each player creates three tapped 1/1 white Warrior creature tokens. The tokens are goaded for as long as ~ remains on the battlefield.', R => { whoSaga(R, [1], [cmd('who_warGames1')]); });
clx('II, III — Put a +1/+1 counter on each Warrior creature.', R => { whoSaga(R, [2, 3], [cmd('who_warGames2')]); });
clx('IV — You may exile a nontoken creature you control. When you do, exile all Warriors.', R => { whoSaga(R, [4], [cmd('who_warGames4')]); });
clx('I, II, III — Exile target nontoken creature an opponent controls until ~ leaves the battlefield.', R => { whoSaga(R, [1, 2, 3], [{ t: 'exileUntilLeaves', target: 'perm', filter: 'whoOppNontokenCreature', good: false }]); });
clx('IV — Starting with you, each player votes for innocent or guilty. If guilty gets more votes, the owner of each card exiled with ~ puts that card on the bottom of their library.', R => { whoSaga(R, [4], [cmd('who_trialVote')]); });
clx('I, II, III — Reveal cards from the top of your library until you reveal a Doctor card, a card with doctor\'s companion, or a Vehicle card. Put that card into your hand and the rest on the bottom of your library in a random order.', R => { whoSaga(R, [1, 2, 3], [cmd('who_unearthly')]); });
clx('III — Until end of turn, whenever a Salamander deals combat damage to a player, it deals that much damage to target creature that player controls.', R => { whoSaga(R, [3], [cmd('who_seaDevils')]); });
clx('I — For each player, destroy up to one target creature that player controls. For each creature destroyed this way, its controller creates a 3/3 green Mutant creature token with deathtouch.', R => { whoSaga(R, [1], [cmd('who_fenric1')]); });
clx('II — Target nontoken creature becomes a 6/6 legendary Horror creature named Fenric and loses all abilities.', R => { whoSaga(R, [2], [cmd('who_fenric2')]); });
clx('III — Target Mutant fights another target creature named Fenric.', R => { whoSaga(R, [3], [cmd('who_fenric3')]); });
clx('When ~ enters, return all Doctor cards from your graveyard to your hand.', R => { R.etb.push(cmd('who_gallifreyReturn')); });
clx('At the beginning of your upkeep, you may put a Doctor creature card from your hand onto the battlefield. Then if you control thirteen or more Doctors, you win the game.', R => { R.trig.push({ ev: 'upkeep', effects: [cmd('who_gallifreyUp')] }); });
// ===== Lands =====
clx('{T}: Add one mana of any color. Spend this mana only to cast a Time Lord or Alien spell or activate an ability of a Time Lord or Alien.', R => { R.mana = { colors: ['C', ...COLORS], n: 1, fixed: false, limit: { test: 'type:(Time Lord|Alien)', free: ['C'] } }; });
clx('{T}: Add {U}. Put a time counter on ~.', R => { R.mana = { colors: ['U'], n: 1 }; R.whoClock = true; });
clx('{1}{U}, {T}, Remove twelve time counters from ~ and exile it: Shuffle your graveyard and hand into your library, then draw seven cards. Activate only if you control a Time Lord.', (R, m, ctx) => { act(R, ctx.line, '{1}{U}, {T}', [cmd('who_clocktower')], a => { a.whoClock12 = true; }); });
clx('{5}, {T}, Exile ~: Target creature\'s owner shuffles it into their library.', (R, m, ctx) => { act(R, ctx.line, '{5}, {T}', [cmd('who_cemetery', { target: 'perm', filter: 'creature', good: false })], a => { a.cost.exileSelf = true; }); });
