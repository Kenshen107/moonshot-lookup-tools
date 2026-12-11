// Spellslinger Duels - rules pack: Bloomburrow Commander round 6 (2026-12-11): the last cards of the four decks. Engine: 15zp-blc6.js (CMD ids start with blc_).
// Evercoat Ursine
clx('Hideaway 3, hideaway 3', R => { R.etb.push(cmd('blc_hideaway3'), cmd('blc_hideaway3')); });
clx('Whenever ~ deals combat damage to a player, if there are cards exiled with it, you may play one of them without paying its mana cost.', R => { R.trig.push({ ev: 'hitPlayer', fn: 'blc_ursineHidden', effects: [cmd('blc_ursinePlay')] }); });
// Sunbird's Invocation
clx('Whenever you cast a spell from your hand, reveal the top X cards of your library, where X is that spell\'s mana value. You may cast a spell with mana value X or less from among cards revealed this way without paying its mana cost. Put the rest on the bottom of your library in a random order.', R => { R.trig.push({ ev: 'cast', fn: 'blc_castFromHand', filter: 'any', effects: [cmd('blc_sunbird')] }); });
// Zinnia, Valley's Voice
clx('~ gets +X/+0, where X is the number of other creatures you control with base power 1.', R => { R.blcZinnia = true; });
clx('Creature spells you cast gain offspring {2} as you cast them.', R => { R.blcOffspringGrant = true; });
// Raging Ravine
clx('{2}{R}{G}: Until end of turn, ~ becomes a 3/3 red and green Elemental creature with "Whenever ~ attacks, put a +1/+1 counter on it." It\'s still a land.', (R, m, ctx) => { act(R, ctx.line, '{2}{R}{G}', [cmd('blc_ravine')]); R.trig.push({ ev: 'attacks', fn: 'blc_ravineAttacks', effects: [cmd('blc_selfCounter')] }); });
// Shield Broker
clx('When ~ enters, put a shield counter on target noncommander creature you don\'t control. You gain control of that creature for as long as it has a shield counter on it.', R => { R.etb.push(cmd('blc_shieldBroker', { target: 'creature', theirs: true, only: 'blc:nonCommander', good: true })); });
// Junk Winder
clx('Affinity for tokens', R => { R.blcAffinityTokens = true; });
clx('Whenever a token you control enters, tap target nonland permanent an opponent controls. It doesn\'t untap during its controller\'s next untap step.', R => { R.trig.push({ ev: 'enters', fn: 'blc_myTokenEnters', effects: [cmd('blc_junkTap', { target: 'perm', filter: "nonland permanent you don't control", good: false })] }); });
// Tenuous Truce
clx('At the beginning of enchanted opponent\'s end step, you and that player each draw a card.', R => { R.trig.push({ ev: 'end', who: 'each', fn: 'sx_hostActive', effects: [cmd('blc_truceDraw')] }); });
clx('When you attack enchanted opponent or a planeswalker they control or when they attack you or a planeswalker you control, sacrifice this Aura.', R => { R.trig.push({ ev: 'attacks', fn: 'blc_truceBroken', effects: [{ t: 'sacSelf' }] }); });
clx('When you attack enchanted opponent or a planeswalker they control or when they attack you or a planeswalker you control, sacrifice ~.', R => { R.trig.push({ ev: 'attacks', fn: 'blc_truceBroken', effects: [{ t: 'sacSelf' }] }); });
// Illusionist's Gambit
clx('Cast ~ only during the declare blockers step on an opponent\'s turn.', R => { R.blcGambit = true; });
clx('Remove all attacking creatures from combat and untap them. After this phase, there is an additional combat phase. Each of those creatures attacks that combat if able. They can\'t attack you or planeswalkers you control that combat.', R => { R.spell = [cmd('blc_gambit')]; });
// Hazel of the Rootbloom
clx('{T}, Pay 2 life, Tap X untapped tokens you control: Add X mana in any combination of colors.', R => { R.blcHazel = true; });
clx('At the beginning of your end step, create a token that\'s a copy of target token you control. If that token is a Squirrel, instead create two tokens that are copies of it.', R => { R.trig.push({ ev: 'end', who: 'your', effects: [cmd('blc_hazelCopy', { target: 'perm', filter: 'blc:myToken', good: true })] }); });
// Dawn (back face of Dusk // Dawn) and Cast Off (back face of Realm-Cloaked Giant)
clx('Return all creature cards with power 2 or less from your graveyard to your hand.', R => { R.spell = [cmd('blc_dawn')]; });
clx('Destroy all non-Giant creatures.', R => { R.spell = [cmd('blc_castOff')]; });
