// Spellslinger Duels - rules pack: high-leverage near-ready precon blockers (2026-12-12).
// Engine: 15zy-near-precons.js (CMD ids start with np_).
// Unlocks: Symbiosis (2 precons), Flameblast Dragon (3 precons), Bolrac-Clan Crusher,
// Concussive Bolt, The Rack, Into the Wilds, Ray of Command, Renewing Touch.

clx('Two target creatures each get +2/+2 until end of turn.', R => { R.spell = [cmd('np_symbiosis')]; });
clx('Whenever ~ attacks, you may pay {X}{R}. If you do, it deals X damage to any target.', R => { R.trig.push({ ev: 'attacks', fn: 'blc_selfAttacks', effects: [cmd('np_flameblast')] }); });
clx('{T}, Remove a +1/+1 counter from a creature you control: ~ deals 2 damage to any target.', (R, m, ctx) => { act(R, ctx.line, '{T}', [cmd('np_bolrac', { target: 'any' })]); });
clx('~ deals 4 damage to target player or planeswalker.', R => { R.spell = [cmd('np_concussive')]; });
clx('If you control three or more artifacts, creatures controlled by that player or by that planeswalker\'s controller can\'t block this turn.', R => { R.npConcussiveMetal = true; });
clx('As ~ enters, choose an opponent.', R => { R.etb.push(cmd('np_rackChoose')); });
clx('At the beginning of the chosen player\'s upkeep, ~ deals X damage to that player, where X is 3 minus the number of cards in their hand.', R => { R.trig.push({ ev: 'upkeep', fn: 'np_rackUpkeep', effects: [cmd('np_rackDmg')] }); });
clx('At the beginning of your upkeep, look at the top card of your library. If it\'s a land card, you may put it onto the battlefield.', R => { R.trig.push({ ev: 'upkeep', fn: 'myUpkeep', effects: [cmd('np_wilds')] }); });
clx('Untap target creature an opponent controls and gain control of it until end of turn. That creature gains haste until end of turn. When you lose control of the creature, tap it.', R => { R.spell = [cmd('np_rayOfCommand', { target: 'oppCreature' })]; });
clx('Shuffle any number of target creature cards from your graveyard into your library.', R => { R.spell = [cmd('np_renewingTouch')]; });
// Ovika, Enigma Goliath
clx('Ward—{3}, Pay 3 life.', R => { R.ward = Math.max(R.ward || 0, 3); R.npWardLife = 3; });
clx('Whenever you cast a noncreature spell, create X 1/1 red Phyrexian Goblin creature tokens, where X is the mana value of that spell. They gain haste until end of turn.', R => { R.trig.push({ ev: 'cast', fn: 'np_myNoncreature', effects: [cmd('np_ovika')] }); });
