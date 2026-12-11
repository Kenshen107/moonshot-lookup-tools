// Spellslinger Duels - rules pack: Bloomburrow Commander round 2 (2026-12-11). Engine pieces: 15zp-blc2.js (CMD ids start with blc_).
// Owner's hard rule (2026-12-11): no approximations. Line text uses the reader's "~" form.
// Prosperous Bandit
clx('Whenever ~ deals combat damage to a player, create that many tapped Treasure tokens.', R => { R.trig.push({ ev: 'hitPlayer', effects: [cmd('blc_bandit')] }); });
// Alchemist's Talent (level 1 and level 3)
clx('When ~ enters, create two tapped Treasure tokens.', R => { R.etb.push({ t: 'artToken', kind: 'treasure', n: 2, tapped: true }); });
clx('Whenever you cast a spell, if mana from a Treasure was spent to cast it, ~ deals damage equal to that spell\'s mana value to each opponent.', R => { R.trig.push({ ev: 'cast', fn: 'blc_treasureCast', filter: 'any', effects: [cmd('blc_talentDamage')] }); });
// Rain of Riches
clx('The first spell you cast each turn that mana from a Treasure was spent to cast has cascade.', R => { R.trig.push({ ev: 'cast', fn: 'blc_rainFirst', filter: 'any', effects: [cmd('cascadeCast')] }); });
// Bloodroot Apothecary
clx('When ~ enters, you and target opponent each create a Treasure token.', R => { R.etb.push(cmd('blc_apothecary', { target: 'player', oppOnly: true, good: false })); });
clx('Whenever an opponent sacrifices a noncreature token, that player gets two poison counters.', R => { R.trig.push({ ev: 'sacrificed', fn: 'blc_oppSacNoncreatureToken', effects: [cmd('blc_poison2')] }); });
// Bootleggers' Stash
clx('Lands you control have "{T}: Create a Treasure token."', R => { R.blcLandTreasure = true; });
// Brightcap Badger
clx('Each Fungus and Saproling you control has "{T}: Add {G}."', R => { R.blcFungusMana = true; });
// Twenty-Toed Toad
clx('Your maximum hand size is twenty.', R => { R.blcHand20 = true; });
clx('Whenever ~ attacks, you win the game if there are twenty or more counters on it or you have twenty or more cards in hand.', R => { R.trig.push({ ev: 'attacks', fn: 'blc_selfAttacks', effects: [cmd('blc_toad')] }); });
// Jolrael, Mwonvuli Recluse
clx('{4}{G}{G}: Until end of turn, creatures you control have base power and toughness X/X, where X is the number of cards in your hand.', (R, m, ctx) => { act(R, ctx.line, '{4}{G}{G}', [cmd('blc_jolrael')]); });
// Gratuitous Violence
clx('If a creature you control would deal damage to a permanent or player, it deals double that damage instead.', R => { R.dmgMult = { n: 2, creatureSrc: true }; });
