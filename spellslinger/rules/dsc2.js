// Spellslinger Duels - rules pack: Duskmourn Commander round 2 (2026-12-11): Rooms, manifest dread and face-down permanents. Engine: 15zs-dsc2.js (CMD ids start with ds_).
// ---- Rooms (door text) ----
clx('When you unlock this door, create three 1/1 red Devil creature tokens with "When ~ dies, it deals 1 damage to any target."', R => { R.trig.push({ ev: 'unlock', fn: 'ds_unlockThis', effects: [{ t: 'token', n: 3, p: 1, q: 1, name: 'red Devil', kw: [], text: 'When this creature dies, it deals 1 damage to any target.' }] }); });
clx('If a source you control would deal noncombat damage to an opponent, it deals that much damage plus 2 instead.', R => { R.dsNoncombatPlus = 2; });
clx('When you unlock this door, ~ deals 6 damage to target creature an opponent controls. You gain life equal to the excess damage dealt this way.', R => { R.trig.push({ ev: 'unlock', fn: 'ds_unlockThis', effects: [cmd('ds_vents', { target: 'creature', theirs: true, good: false })] }); });
clx('When you unlock this door, this Room deals 6 damage to target creature an opponent controls. You gain life equal to the excess damage dealt this way.', R => { R.trig.push({ ev: 'unlock', fn: 'ds_unlockThis', effects: [cmd('ds_vents', { target: 'creature', theirs: true, good: false })] }); });
clx('Once during each of your turns, you may cast a spell from your hand by paying life equal to its mana value rather than paying its mana cost.', R => { R.dsLifeCast = 'any'; });
clx('Whenever a creature you control deals combat damage to a player, turn that creature face up or put a +1/+1 counter on it.', R => { R.trig.push({ ev: 'hitPlayer', anyMine: true, effects: [cmd('ds_staffRoom')] }); });
clx('When you unlock this door, mill three cards, then return a creature card from your graveyard to the battlefield.', R => { R.trig.push({ ev: 'unlock', fn: 'ds_unlockThis', effects: [cmd('ds_oubliette')] }); });
clx('Nonland permanents you control and permanent spells you control are enchantments in addition to their other types.', R => { R.dsArcade = true; });
clx('Whenever you cast an enchantment spell, put a number of +1/+1 counters equal to that spell\'s mana value on up to one target creature.', R => { R.trig.push({ ev: 'cast', filter: 'any', fn: 'ds_castEnchantment', effects: [cmd('ds_parlor', { target: 'creature', optional: true, good: true, mine: true })] }); });
clx('When you unlock this door, return up to one target creature to its owner\'s hand.', R => { R.trig.push({ ev: 'unlock', fn: 'ds_unlockThis', effects: [cmd('ds_pool', { target: 'creature', optional: true, good: false })] }); });
clx('Whenever one or more creatures you control deal combat damage to a player, draw a card.', R => { R.trig.push({ ev: 'combatHitAny', fn: 'ds_myCreaturesHit', effects: [{ t: 'draw', n: 1 }] }); });
clx('When you unlock this door, manifest dread, then put two +1/+1 counters and a trample counter on that creature.', R => { R.trig.push({ ev: 'unlock', fn: 'ds_unlockThis', effects: [cmd('ds_expLab')] }); });
// ---- manifest dread and face-down permanents ----
clx('Whenever a land you control enters, manifest dread if this is the first time this ability has resolved this turn. Otherwise, you may turn a permanent you control face up.', R => { R.trig.push({ ev: 'landfall', fn: 'ds_myLandEnters', effects: [cmd('ds_zimone')] }); });
clx('When ~ enters, if you control no face-down permanents, return ~ to its owner\'s hand and manifest dread.', R => { R.etb.push(cmd('ds_glitch')); });
clx('Whenever one or more colorless creatures you control deal combat damage to a player, draw a card.', R => { R.trig.push({ ev: 'combatHitAny', fn: 'ds_colorlessHit', effects: [{ t: 'draw', n: 1 }] }); });
clx('When ~ enters, manifest dread twice.', R => { R.etb.push(cmd('ds_dread'), cmd('ds_dread')); });
clx('Whenever a face-down creature you control enters, draw a card.', R => { R.trig.push({ ev: 'enters', fn: 'ds_myFaceDownEnters', effects: [{ t: 'draw', n: 1 }] }); });
clx('Colorless creatures you control enter with two additional +1/+1 counters on them.', R => { R.dsColorlessCounters = true; });
clx('Whenever ~ enters or attacks, manifest dread.', R => { R.etb.push(cmd('ds_dread')); R.trig.push({ ev: 'attacks', fn: 'blc_selfAttacks', effects: [cmd('ds_dread')] }); });
clx('At the beginning of your end step, you may manifest the top card of your library.', R => { R.trig.push({ ev: 'end', who: 'your', effects: [cmd('ds_mistManifest')] }); });
clx('Exile a face-down permanent you control face up: You may play that card this turn.', (R, m, ctx) => { act(R, ctx.line, '{0}', [cmd('ds_mistPlay')], a => { a.cost.dsExileFD = true; }); });
clx('At the beginning of your end step, manifest the top card of your library.', R => { R.trig.push({ ev: 'end', who: 'your', effects: [cmd('ds_manifestTop')] }); });
clx('Sacrifice ~: Until end of turn, face-up nontoken creatures you control gain "When this creature dies, manifest the top card of your library."', (R, m, ctx) => { act(R, ctx.line, '{0}', [cmd('ds_whisper')], a => { a.cost.sacSelf = true; }); });
clx('When ~ enters, manifest the top card of your library.', R => { R.etb.push(cmd('ds_manifestTop')); });
clx('Whenever a permanent you control is turned face up, if it\'s a creature, you may have it fight target creature you don\'t control.', R => { R.trig.push({ ev: 'turnedUp', fn: 'ds_myFaceUpCreature', effects: [cmd('ds_faceUpFight', { target: 'creature', theirs: true, good: false })] }); });
clx('Whenever a face-down creature you control enters, you may search your library for a basic land card, reveal it, put it into your hand, then shuffle.', R => { R.trig.push({ ev: 'enters', fn: 'ds_myFaceDownEnters', effects: [cmd('ds_trailSearch')] }); });
clx('Whenever a permanent you control is turned face up, if it\'s a creature, it gets +2/+2 until end of turn.', R => { R.trig.push({ ev: 'turnedUp', fn: 'ds_myFaceUpCreature', effects: [cmd('ds_trailPump')] }); });
clx('When ~ enters, manifest dread.', R => { R.etb.push(cmd('ds_dread')); });
clx('Whenever you turn a permanent face up, put a +1/+1 counter on it.', R => { R.trig.push({ ev: 'turnedUp', fn: 'ds_myFaceUp', effects: [cmd('ds_growingDread')] }); });
clx('{T}: Manifest a card from your hand.', (R, m, ctx) => { act(R, ctx.line, '{T}', [cmd('ds_scroll')]); });
clx('{T}: Add two mana of any one color. Spend this mana only to turn permanents face up.', R => { R.mana = { colors: ['W', 'U', 'B', 'R', 'G'], n: 2, onlyType: 'TurnUp' }; });
clx('When ~ is turned face up, counter target spell. If that spell is countered this way, exile it instead of putting it into its owner\'s graveyard. You may cast that card without paying its mana cost for as long as it remains exiled.', R => { R.trig.push({ ev: 'turnedUp', fn: 'blc_self', effects: [cmd('ds_snatch', { target: 'spell', filter: 'any', good: false })] }); });
clx('Whenever a permanent you control is turned face up, you may return ~ from your graveyard to the battlefield face up or face down.', R => { R.dsRaptor = true; });
clx('Whenever another nontoken creature you control dies, you may return it to the battlefield face down under its owner\'s control. It\'s a Forest land.', R => { R.trig.push({ ev: 'creatureDies', fn: 'ds_yedora', effects: [cmd('ds_yedora')] }); });
clx('As long as ~ has a slumber counter on it, it\'s a land.', R => { R.dsSlumber = true; });
