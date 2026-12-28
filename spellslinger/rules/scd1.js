// Spellslinger Duels - rules pack scd1 (2026-12-26): Starter Commander Decks (SCD) First Flight and Grave Danger. Engine: 15zz-scd1.js (CMD ids start with sc_).
// ===== First Flight =====
clx('Whenever ~ or another creature you control with flying enters, you may gain life equal to that creature\'s power.', R => { R.trig.push({ ev: 'enters', fn: 'sc_myFlyerEnters', effects: [cmd('sc_archon')] }); });
clx('Whenever ~ attacks, other attacking creatures you control with flying get +2/+2 until end of turn.', R => { R.trig.push({ ev: 'attacks', fn: 'cm_selfAttacks', effects: [cmd('sc_pumpFlyers', { p: 2, q: 2, other: true })] }); });
clx('Whenever an opponent attacks, if they attacked you and/or a planeswalker you control, draw a card.', R => { R.trig.push({ ev: 'attacks', fn: 'sc_oppAttackedMe', effects: [{ t: 'draw', n: 1 }] }); });
clx('Creatures with flying get +2/+0.', R => { R.scShift = true; });
clx('Creatures without flying get -2/-0.', R => { });
clx('When ~ enters, draw cards equal to the number of opponents you have.', R => { R.trig.push({ ev: 'enters', fn: 'cm_selfEnters', effects: [cmd('sc_sphinx')] }); });
clx('Whenever a creature with flying attacks, you may draw a card.', R => { R.scWindreader = true; });
clx('~ gets +1/+1 for each other creature you control with flying.', R => { R.scSkycat = true; });
clx('{W}{U}, {T}, Exile a creature card from your graveyard: Create a 1/1 white Spirit creature token with flying.', (R, m, ctx) => { act(R, ctx.line, '{W}{U}, {T}', [cmd('sc_haunt')], a => { a.scExileCreature = true; }); });
clx('When ~ enters, you gain 2 life for each creature you control with flying.', R => { R.trig.push({ ev: 'enters', fn: 'cm_selfEnters', effects: [cmd('sc_gagglemaster')] }); });
clx('Whenever ~ attacks, attacking creatures with flying get +1/+1 until end of turn.', R => { R.trig.push({ ev: 'attacks', fn: 'cm_selfAttacks', effects: [cmd('sc_pumpFlyers', { p: 1, q: 1 })] }); });
clx('Untap all creatures you control. Creatures you control with flying get +2/+2 until end of turn.', R => { R.spell = [cmd('sc_rally')]; });
clx('Whenever you attack with two or more creatures with flying, draw a card.', R => { R.trig.push({ ev: 'attacks', fn: 'sc_attackTwoFlyers', effects: [{ t: 'draw', n: 1 }] }); });
clx('Creature spells with flying you cast cost {1} less to cast.', R => { R.scWarden = true; });
clx('Creatures you control with flying have "Spells your opponents cast that target ~ cost {2} more to cast."', R => { R.scSkybonder = true; });
clx('Whenever ~ attacks, attacking creatures with flying get +2/+0 until end of turn.', R => { R.trig.push({ ev: 'attacks', fn: 'cm_selfAttacks', effects: [cmd('sc_pumpFlyers', { p: 2, q: 0 })] }); });
clx('Whenever ~ blocks, blocking creatures with flying get +0/+2 until end of turn.', R => { R.trig.push({ ev: 'blocks', fn: 'sc_selfBlocks', effects: [cmd('sc_pumpBlockers')] }); });
clx('Enchanted creature gets +1/+1 and has lifelink and "Whenever ~ deals combat damage to a player, draw a card."', R => { R.buff = { p: 1, q: 1, kw: ['lifelink'] }; R.trig.push({ ev: 'hitPlayer', fn: 'bt_hostHit', host: true, effects: [cmd('sc_hostDraw')] }); });
// ===== Grave Danger =====
clx('At the beginning of each end step, draw a card if you\'ve cast a spell from a graveyard or activated an ability of a card in a graveyard this turn.', R => { R.trig.push({ ev: 'end', who: 'each', fn: 'sc_gyUsed', effects: [{ t: 'draw', n: 1 }] }); });
clx('Tap five untapped Zombies you control: Put target creature card from a graveyard onto the battlefield under your control.', (R, m, ctx) => { act(R, ctx.line, '{0}', [cmd('sc_gravespawn')], a => { a.scTapZombies = 5; }); });
clx('+1: Mill three cards. If at least one Zombie card is milled this way, each opponent loses 2 life and you gain 2 life.', (R, m, ctx) => { R.acts.push({ loyalty: 1, effects: [cmd('sc_lilianaPlus')], text: ctx.line, sorcery: true }); });
clx('\u22122: Target creature gets -X/-X until end of turn, where X is the number of Zombies you control.', (R, m, ctx) => { R.acts.push({ loyalty: -2, effects: [cmd('sc_lilianaMinus', { target: 'perm', filter: 'creature', good: false })], text: ctx.line, sorcery: true }); });
clx('\u22123: You may cast Zombie spells from your graveyard this turn.', (R, m, ctx) => { R.acts.push({ loyalty: -3, effects: [cmd('sc_lilianaUlt')], text: ctx.line, sorcery: true }); });
clx('You may cast ~ from your graveyard by paying {B}{B} and sacrificing two creatures rather than paying its mana cost.', R => { R.scScourge = true; });
clx('~ enters with a +1/+1 counter on it for each other Zombie you control and each Zombie card in your graveyard.', R => { R.etbCountersPer = 'scZombies'; });
clx('If ~ would be dealt damage, prevent that damage and remove a +1/+1 counter from it.', R => { R.scHorde = true; });
clx('Return all Zombie creature cards from your graveyard to the battlefield tapped, then destroy all Humans.', R => { R.spell = [cmd('sc_apocalypse')]; });
clx('{1}: You may cast target creature card in a graveyard this turn. When you cast it this turn, ~ gains all activated abilities of that card until end of turn.', (R, m, ctx) => { act(R, ctx.line, '{1}', [cmd('sc_lich')]); });
clx('{1}, {T}, Discard a card: Put a study counter on ~.', (R, m, ctx) => { act(R, ctx.line, '{1}, {T}, Discard a card', [{ t: 'namedCounter', kind: 'study', n: 1 }]); });
clx('{T}, Remove three study counters from ~ and sacrifice it: Put all creature cards from all graveyards onto the battlefield under your control. They\'re black Zombies in addition to their other colors and types.', (R, m, ctx) => { act(R, ctx.line, '{T}, Sacrifice ~', [cmd('sc_grimoire')], a => { a.scStudy3 = true; }); });
clx('You and permanents you control gain hexproof until end of turn.', R => { (R.spell = R.spell || []).push(cmd('sc_plating')); });
clx('Destroy target non-Zombie creature. It can\'t be regenerated. Return up to one target Zombie card from your graveyard to your hand.', R => { R.spell = [cmd('sc_cruelRevival', { target: 'perm', filter: 'sc:nonZombie', good: false })]; });
clx('Whenever enchanted player is attacked, create a 2/2 black Zombie creature token. Each opponent attacking that player does the same.', R => { R.etb.push(cmd('sx_enchantChoose', { curse: true })); R.scCurse = true; });
clx('When ~ enters, it deals 1 damage to target opponent for each creature card in your graveyard.', R => { R.trig.push({ ev: 'enters', fn: 'cm_selfEnters', effects: [cmd('sc_lotleth', { target: 'player', oppOnly: true })] }); });
clx('{3}, Sacrifice a creature or planeswalker: You gain 1 life and draw a card.', (R, m, ctx) => { act(R, ctx.line, '{3}', [{ t: 'gain', n: 1 }, { t: 'draw', n: 1 }], a => { a.cost.sacPerm = 'creature or planeswalker'; }); });
clx('Zombie tokens you control have deathtouch.', R => { R.scVizier = true; });
