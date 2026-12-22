// Spellslinger Duels - rules pack m3c1 (2026-12-22): Modern Horizons 3 Commander, Graveyard Overdrive (M3C). Engine: 15zz-m3c1.js (CMD ids start with go_).
// Line text uses the reader's "~" form; "97" stands for X.

// ===== Coram, the Undertaker =====
COUNT_EXTRA.push([/^the greatest power among creature cards in all graveyards$/, () => o => Math.max(0, ...G.players.flatMap(P => P.gy.filter(c => /\bCreature\b/.test(c.card.type)).map(c => basePT(c, 'p'))))]);
clx('~ gets +X/+0, where X is the greatest power among creature cards in all graveyards.', R => { R.goCoram = true; });
clx('During each of your turns, you may play a land and cast a spell from among cards in graveyards that were put there from libraries this turn.', R => { R.goCoramPlay = true; });
clx('Whenever ~ attacks, each player mills a card.', R => { R.trig.push({ ev: 'attacks', fn: 'selfAttacks', effects: [cmd('go_millEach')] }); });

// ===== Bloodbraid Challenger =====
cl(/^Escape—\{3\}\{R\}\{G\}, Exile three other cards from your graveyard\.$/, R => { R.escape = { cost: parseCost('{3}{R}{G}'), n: 3 }; });

// ===== Gluttonous Hellkite =====
clx('When you cast ~, each player sacrifices 97 creatures. ~ enters with two +1/+1 counters on it for each creature sacrificed this way.', R => { R.castTrig = [cmd('go_hellkite', { n: 'X' })]; });

// ===== Pyrogoyf / Barrowgoyf =====
clx('Whenever ~ or another Lhurgoyf creature you control enters, that creature deals damage equal to its power to any target.', R => { R.trig.push({ ev: 'enters', fn: 'go_lhurgoyfEnters', effects: [cmd('go_pyrogoyf', { target: 'any', good: false })] }); });
clx('Whenever ~ deals combat damage to a player, you may mill that many cards. If you do, you may put a creature card from among them into your hand.', R => { R.trig.push({ ev: 'hitPlayer', effects: [cmd('go_barrowgoyf')] }); });

// ===== Sawhorn Nemesis =====
clx('As ~ enters, choose a player.', R => { R.goChoosePlayer = true; });
clx('If a source would deal damage to the chosen player or a permanent they control, it deals double that damage instead.', R => { R.goDoubleTo = true; });

// ===== Siege-Gang Lieutenant =====
clx('Lieutenant — At the beginning of combat on your turn, if you control your commander, create two 1/1 red Goblin creature tokens. Those tokens gain haste until end of turn.', R => { R.trig.push({ ev: 'combat', fn: 'go_controlsCommander', effects: [cmd('go_siegeGang')] }); });
clx('At the beginning of combat on your turn, if you control your commander, create two 1/1 red Goblin creature tokens. Those tokens gain haste until end of turn.', R => { R.trig.push({ ev: 'combat', fn: 'go_controlsCommander', effects: [cmd('go_siegeGang')] }); });

// ===== Tarmogoyf Nest =====
clx('Enchanted land has "{1}{G}, {T}: Create a Tarmogoyf token."', R => {
    const a = parseActivated('{1}{G}, {T}: Draw a card.', R); a.effects = [cmd('go_tarmogoyfToken')]; a.text = '{1}{G}, {T}: Create a Tarmogoyf token.';
    R.grant = { trig: [], acts: [a] };
});

// ===== Altar of the Goyf =====
clx('Whenever a creature you control attacks alone, it gets +X/+X until end of turn, where X is the number of card types among cards in all graveyards.', R => { R.trig.push({ ev: 'attacks', fn: 'go_myAttackAlone', effects: [cmd('go_altar')] }); });

// ===== Disa the Restless =====
clx('Whenever a Lhurgoyf permanent card is put into your graveyard from anywhere other than the battlefield, put it onto the battlefield.', R => { R.goDisa = true; });
clx('Whenever one or more creatures you control deal combat damage to a player, create a Tarmogoyf token.', R => { R.trig.push({ ev: 'combatHitAny', fn: 'ds_myCreaturesHit', effects: [cmd('go_tarmogoyfToken')] }); });

// ===== Garruk, Apex Predator =====
clx('+1: Destroy another target planeswalker.', (R, m, ctx) => { R.acts.push({ loyalty: 1, effects: [cmd('go_garrukDestroy')], text: ctx.line, sorcery: true }); });
clx('−8: Target opponent gets an emblem with "Whenever a creature attacks you, it gets +5/+5 and gains trample until end of turn."', (R, m, ctx) => { R.acts.push({ loyalty: -8, effects: [cmd('go_garrukEmblem', { target: 'player', oppOnly: true, good: false })], text: ctx.line, sorcery: true }); });

// ===== Tempt with Mayhem =====
clx('Tempting offer — Choose target instant or sorcery spell. Each opponent may copy that spell and may choose new targets for the copy they control. You copy that spell once plus an additional time for each opponent who copied the spell this way. You may choose new targets for the copies you control.', R => { R.spell = [cmd('go_tempt', { target: 'spell', filter: 'instant or sorcery' })]; });
clx('Choose target instant or sorcery spell. Each opponent may copy that spell and may choose new targets for the copy they control. You copy that spell once plus an additional time for each opponent who copied the spell this way. You may choose new targets for the copies you control.', R => { R.spell = [cmd('go_tempt', { target: 'spell', filter: 'instant or sorcery' })]; });

// ===== Exterminator Magmarch =====
clx('Whenever you cast an instant or sorcery spell that targets only a single nonland permanent an opponent controls, if another opponent controls one or more nonland permanents that spell could target, choose one of those permanents. Copy that spell. The copy targets the chosen permanent.', R => { R.trig.push({ ev: 'cast', fn: 'go_magmarchCast', filter: 'any', effects: [cmd('go_magmarch')] }); });
