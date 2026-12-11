// Spellslinger Duels - rules pack: Duskmourn Commander round 5 (2026-12-11). Engine: 15zs-dsc5.js (CMD ids start with ds_).
clx('Whenever a player taps a land for mana, if ~ is tapped, that player adds one mana of any type that land produced. Then that land deals 1 damage to that player.', R => { R.dsGremlin = true; });
clx('Whenever ~ attacks, choose up to one target nonland permanent. Its controller may sacrifice it. If they don\'t, ~ deals 5 damage to that player.', R => { R.trig.push({ ev: 'attacks', fn: 'blc_selfAttacks', effects: [cmd('ds_starAthlete')] }); });
clx('As long as ~\'s power is even, you may cast noncreature spells as though they had flash.', R => { R.flashSpec = { dsKianne: true }; });
clx('As long as ~\'s power is odd, you may cast creature spells as though they had flash.', R => { R.flashSpec = { dsKianne: true }; });
clx('Whenever you attack with one or more creatures, untap up to X lands, where X is the greatest power among those creatures.', R => { R.trig.push({ ev: 'attacks', fn: 'ds_firstAttacker', effects: [cmd('ds_shriekwood')] }); });
clx('As an additional cost to cast ~, exile three creature cards from your graveyard.', R => { R.addCost = { dsExileGyCreatures: 3 }; });
clx('You may cast ~ from your graveyard.', R => { R.gyCast = { life: 0, discard: 0 }; });
clx('As long as an opponent controls more lands than you, you may play lands from the top of your library.', R => { R.dsVerge = true; });
clx('Discard a card: ~ gains hexproof until end of turn. Tap it.', (R, m, ctx) => { act(R, ctx.line, '{0}', [cmd('ds_sphinxWard')], a => { a.cost.discard = true; }); });
clx('Each spell you cast that\'s a Demon, Horror, or Nightmare costs {1} less to cast.', R => { R.dsCellarCost = true; });
clx('Whenever you cast a spell, if the amount of mana spent to cast it was less than its mana value, target opponent loses life equal to the difference.', R => { R.trig.push({ ev: 'cast', fn: 'ds_cellarCast', effects: [cmd('ds_cellarDrain')] }); });
clx('When ~ enters, return up to one target creature card from your graveyard to the battlefield with a lifelink counter on it.', R => { R.etb.push(cmd('ds_fanatic')); });
clx('When ~ enters, surveil 4. When you do, you may return target nonland permanent an opponent controls to its owner\'s hand.', R => { R.etb.push({ t: 'surveil', n: 4 }); R.etb.push(cmd('ds_dreamEater')); });
clx('Whenever an enchantment you control enters, you may create a token that\'s a copy of it. Do this only once each turn.', R => { R.trig.push({ ev: 'enters', fn: 'ds_myEnchantEnters', effects: [cmd('ds_ondu')] }); });
