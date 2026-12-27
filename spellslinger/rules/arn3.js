// Spellslinger Duels - rules pack arn3 (2026-12-25): Arabian Nights, batch 3. Engine: 15zz-arn3.js (CMD ids start with arn_).
clx('The next time a source of your choice would deal damage to you this turn, instead that source deals that much damage to you and ~ deals that much damage to that source\'s controller.', R => { R.spell = [cmd('arn_eye')]; });
clx('{T}: ~ deals 1 damage to any target and 1 damage to any target of an opponent\'s choice.', arnAct('{T}', 'arn_witches'));
clx('As long as ~ is untapped, noncreature artifacts you control can\'t be enchanted, they have indestructible, and other players can\'t gain control of them. This effect doesn\'t remove Auras already attached to those artifacts.', R => { R.arnGuardian = true; });
clx('When ~ enters, target creature phases out until ~ leaves the battlefield. Tap that creature as it phases in this way.', R => { R.etb.push(cmd('arn_oubliette', { target: 'creature', good: false })); });
clx('{G}: ~ deals 1 damage to each creature with flying and each player. Any player may activate this ability.', (R, m, ctx) => { act(R, ctx.line, '{G}', [cmd('p3_squall')], a => { a.anyPlayer = true; a.arnSquall = true; }); });
clx('Add X mana of any one color, where X is 1 plus the sacrificed creature\'s mana value. Spend this mana only to cast creature spells.', R => { R.spell = [cmd('arn_metamorphosis')]; });
clx('Whenever ~ deals damage to a player, that player loses 1 life at the beginning of their next draw step unless they pay {1} before that draw step.', (R, m, ctx) => { R.arnAsp = true; act(R, ctx.line, '{1}', [cmd('arn_aspPay')], a => { a.anyPlayer = true; a.arnAspPay = true; a.text = '{1}: Pay off Nafs Asp\'s bite before your draw step.'; }); });
clx('{X}, {T}: The next time you would draw a card this turn, instead look at the top X cards of your library, put all but one of them on the bottom of your library in a random order, then draw a card. X can\'t be 0.', (R, m, ctx) => { act(R, ctx.line, '{T}', [cmd('arn_lamp', { n: 'X' })], a => { a.arnLamp = true; a.cost.mana = parseCost('{X}'); }); });
clx('Whenever one or more other nontoken permanents with a name originally printed in the Arabian Nights expansion are on the battlefield, their controllers sacrifice them.', R => { R.arnCity = true; });
clx('Players can\'t cast spells or play lands with a name originally printed in the Arabian Nights expansion.', R => { R.arnCityBan = true; });
// Pyramids: the two modes are two abilities with the same cost (a mode is chosen as the ability is activated)
MODAL_ACT_HOOKS.push([/^\{2\}: Choose one —$/, (R, line, bullets) => {
    if (!/Aura attached to a land/.test(bullets[0] || '')) { R.unhandled.push(line, ...bullets); return; }
    act(R, '{2}: Destroy target Aura attached to a land.', '{2}', [cmd('arn_pyrAura', { target: 'perm', filter: 'arn_landAura', good: false })]);
    act(R, '{2}: The next time target land would be destroyed this turn, remove all damage from it instead.', '{2}', [cmd('arn_pyrShield', { target: 'perm', filter: 'land', good: true })]);
}]);
clx('{T}: ~ deals 1 damage to target attacking creature. Activate only during the end of combat step.', (R, m, ctx) => { R.arnDesert = true; act(R, ctx.line, '{T}', [cmd('arn_desert', { target: 'creature', filter: 'arn_attacking', good: false })], a => { a.arnEndCombat = true; }); });
clx('{5}, {T}, Exile ~: The next time you would draw a card this turn, instead put a card you own from outside the game into your hand.', (R, m, ctx) => { act(R, ctx.line, '{5}, {T}, Exile ~', [cmd('arn_ring')]); });
clx('Players play a Magic subgame, using their libraries as their decks. Each player who doesn\'t win the subgame loses half their life, rounded up.', R => { R.spell = [cmd('arn_shahrazad')]; });
registerRules({ name: 'arn3', effects: [], triggers: [], examples: [] });
