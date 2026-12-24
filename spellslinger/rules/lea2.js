// Spellslinger Duels - rules pack lea2 (2026-12-24): Limited Edition Alpha, batch 2. Engine: 15zz-lea2.js (CMD ids start with lea_).
const lea2Trig = (ev, id, extra) => R => { R.trig.push({ ev, ...(extra || {}), effects: [cmd(id)] }); };
const lea2Aura = R => { R.buff = R.buff || { p: 0, q: 0, kw: [] }; };
// Chaoslace, Deathlace, Lifelace, Purelace, Thoughtlace
cl(/^Target spell or permanent becomes (white|blue|black|red|green)\.$/, (R, m) => { R.spell = [cmd('lea_lace', { target: 'perm', filter: 'lea_lace', color: { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' }[m[1]] })]; });
clx('Whenever a land is put into a graveyard from the battlefield, ~ deals 2 damage to that land\'s controller.', R => { R.leaDingus = true; });
clx('When enchanted creature dies, ~ deals damage equal to that creature\'s toughness to the creature\'s controller.', lea2Trig('dies', 'lea_bond', { fn: 'lea_bond' }));
clx('At the beginning of each player\'s upkeep, ~ deals X damage to that player, where X is the number of untapped lands they controlled at the beginning of this turn.', lea2Trig('upkeep', 'lea_surge', { who: 'each' }));
clx('At the beginning of the upkeep of enchanted enchantment\'s controller, that player may pay any amount of mana. ~ deals 2 damage to that player. Prevent X of that damage, where X is the amount of mana that player paid this way.', lea2Trig('upkeep', 'lea_powerLeak', { who: 'host' }));
clx('{5}, {T}: Create a 1/1 colorless Insect artifact creature token with flying named Wasp.', (R, m, ctx) => { act(R, ctx.line, '{5}, {T}', [{ t: 'token', n: 1, p: 1, q: 1, name: 'colorless Insect', named: 'Wasp', artifact: true, kw: ['flying'] }]); });
clx('You control enchanted artifact.', R => { R.auraSteal = true; R.buffBad = true; });
clx('Whenever a Mountain is tapped for mana, its controller adds an additional {R}.', R => { R.leaGauntlet = true; });
clx('Enchanted creature can\'t be blocked except by Walls.', R => { R.buff = { p: 0, q: 0, kw: ['blockonly:Wall'] }; });
clx('Enchanted creature can attack as though it had haste.', R => { lea2Aura(R); R.leaAttackHaste = true; });
clx('Enchant Wall', R => { R.aura = true; R.auraTarget = 'lea_wall'; lea2Aura(R); });
clx('Enchanted Wall can attack as though it didn\'t have defender.', R => { lea2Aura(R); R.leaWallAttack = true; });
clx('Tap all lands target player controls and that player loses all unspent mana.', R => { R.spell = [cmd('lea_manaShort', { target: 'player' })]; });
clx('At the beginning of each end step, put a corpse counter on ~ for each creature that died this turn.', lea2Trig('end', 'lea_corpses', { who: 'each' }));
clx('Remove a corpse counter from ~: Regenerate ~.', (R, m, ctx) => { const a = act(R, ctx.line, '{0}', parseEffects('Regenerate ~') || [cmd('lea_regen')]); a.cost.removeNamed = 'corpse'; });
clx('At the beginning of the upkeep of enchanted creature\'s controller, that player may pay {4}. If the player does, untap the creature.', lea2Trig('upkeep', 'lea_paralyze', { who: 'host' }));
clx('You may play any number of lands on each of your turns.', R => { R.extraLand = 1000; });
clx('Whenever you play a land, if it wasn\'t the first land you played this turn, ~ deals 1 damage to you.', R => { R.leaFastbond = true; });
clx('Enchanted creature gets +X/+Y, where X is half the number of Forests you control, rounded down, and Y is half the number of Forests you control, rounded up.', R => { lea2Aura(R); R.leaWolf = true; });
registerRules({ name: 'lea2', effects: [], triggers: [], examples: [] });
