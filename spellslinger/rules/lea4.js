// Spellslinger Duels - rules pack lea4 (2026-12-24): Limited Edition Alpha, batch 4. Engine: 15zz-lea4.js (CMD ids start with lea_).
clx('As long as enchanted artifact isn\'t a creature, it\'s an artifact creature with power and toughness each equal to its mana value.', R => { R.buff = { p: 0, q: 0, kw: [] }; R.leaAnimate = true; });
clx('Each player chooses a number of lands they control equal to the number of lands controlled by the player who controls the fewest, then sacrifices the rest. Players discard cards and sacrifice creatures the same way.', R => { R.spell = [cmd('lea_balance')]; });
clx('Cast ~ only before the combat damage step.', R => { R.leaBeforeDamage = true; });
clx('Target creature gains trample and gets +X/+0 until end of turn, where X is its power. At the beginning of the next end step, destroy that creature if it attacked this turn.', R => { R.spell = [cmd('lea_berserk', { target: 'creature' })]; });
clx('~ enters with seven +1/+0 counters on it.', R => { R.leaClockwork = true; });
clx('At end of combat, if ~ attacked or blocked this combat, remove a +1/+0 counter from it.', R => { R.leaClockwork = true; });
clx('{X}, {T}: Put up to X +1/+0 counters on ~. This ability can\'t cause the total number of +1/+0 counters on ~ to be greater than seven. Activate only during your upkeep.', (R, m, ctx) => {
    const a = parseActivated('{X}, {T}: Draw X cards.', R); a.effects = [cmd('lea_wind', { n: 'X' })]; a.text = ctx.line; a.upkeepOnly = true; R.acts.push(a);
});
clx('All Mountains are Plains.', R => { R.leaConversion = true; });
clx('Copy target instant or sorcery spell, except that the copy is red. You may choose new targets for the copy.', R => { R.spell = [cmd('lea_fork', { target: 'spell', filter: 'lea_instsorc' })]; });
clx('As long as ~ isn\'t attacking, its power and toughness are each equal to the number of Forests you control. As long as ~ is attacking, its power and toughness are each equal to the number of Forests defending player controls.', R => { R.leaLiege = true; R.cdaSet = { p: 'lea_liege', q: 'lea_liege' }; });
clx('{T}: Target land becomes a Forest until ~ leaves the battlefield.', (R, m, ctx) => { act(R, ctx.line, '{T}', [cmd('lea_forest', { target: 'perm', filter: 'lea_land' })]); });
clx('If you would draw a card during your draw step, instead you may skip that draw. If you do, until your next turn, you can\'t be attacked except by creatures with flying and/or islandwalk.', R => { R.leaSanctuary = true; });
clx('You may spend white mana as though it were red mana.', R => { R.leaWhiteAsRed = true; });
clx('As long as ~ is untapped, all damage that would be dealt to you by unblocked creatures is dealt to ~ instead.', R => { R.leaGuard = true; });
clx('If you would begin your turn while ~ is tapped, you may skip that turn instead. If you do, untap ~.', R => { R.leaVault = true; });
clx('For each 1 damage that would be dealt to ~, if it has a +1/+1 counter on it, remove a +1/+1 counter from it and prevent that 1 damage.', R => { R.leaRockHydra = true; });
clx('{R}: Prevent the next 1 damage that would be dealt to ~ this turn.', (R, m, ctx) => { act(R, ctx.line, '{R}', [cmd('lea_hydraShield')]); });
clx('{R}{R}{R}: Put a +1/+1 counter on ~. Activate only during your upkeep.', (R, m, ctx) => { const a = act(R, ctx.line, '{R}{R}{R}', [cmd('lea_hydraGrow')]); a.upkeepOnly = true; });
clx('The next time a source of your choice would deal damage to you this turn, prevent that damage. You gain life equal to the damage prevented this way.', R => { R.spell = [cmd('lea_reverse')]; });
clx('{1}: The next time a source of your choice would deal damage to target creature this turn, that source deals that damage to you instead.', (R, m, ctx) => { act(R, ctx.line, '{1}', [cmd('lea_monolith', { target: 'creature' })]); });
registerRules({ name: 'lea4', effects: [], triggers: [], examples: [] });
