// Spellslinger Duels - rules pack lea5 (2026-12-24): Limited Edition Alpha / Beta, batch 5. Engine: 15zz-lea5.js (CMD ids start with lea5_).
clx('As ~ enters, choose an opponent.', R => { R.etb.push(cmd('lea5_viseChoose')); });
clx('At the beginning of the chosen player\'s upkeep, ~ deals X damage to that player, where X is the number of cards in their hand minus 4.', R => { R.trig.push({ ev: 'upkeep', who: 'each', fn: 'lea5_viseUp', effects: [cmd('lea5_vise')] }); });
clx('If an effect causes you to discard a card, discard it, but you may put it on top of your library instead of into your graveyard.', R => { R.lea5Leng = true; });
clx('Destroy 97 target Mountains. ~ deals damage to each creature and each player equal to the number of Mountains put into a graveyard this way.', R => { R.spell = [cmd('lea5_eruption', { n: 'X' })]; });
clx('Target player activates a mana ability of each land they control. Then that player loses all unspent mana and you add the mana lost this way.', R => { R.spell = [cmd('lea5_drain', { target: 'player', good: false })]; });
registerRules({ name: 'lea5', effects: [], triggers: [], examples: [] });
