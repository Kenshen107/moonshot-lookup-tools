// Spellslinger Duels - rules pack m11 (2026-12-26): the twelve Magic 2011 cards the draft needed. Engine: 15zz-m11.js (CMD ids start with m11_).
clx('If a card would be put into an opponent\'s graveyard from anywhere, exile it instead.', R => { R.m11Void = true; });
clx('Whenever ~ deals combat damage to a player, that player reveals a card at random from their hand.', R => { R.trig.push({ ev: 'hitPlayer', fn: 'm11_spyHit', effects: [cmd('m11_spy')] }); });
clx('{4}, {T}: Exile target attacking creature an opponent controls. At the beginning of the next end step, return it to the battlefield tapped under its owner\'s control.', (R, m, ctx) => { act(R, ctx.line, '{4}, {T}', [cmd('m11_maze', { target: 'creature', filter: 'm11_attackingFoe', good: false })]); });
clx('When enchanted creature dies, its controller chooses target creature one of their opponents controls. Return ~ from its owner\'s graveyard to the battlefield attached to that creature.', R => { R.trig.push({ ev: 'dies', fn: 'm11_plagueDies', effects: [cmd('m11_plague')] }); });
clx('If a spell or ability an opponent controls causes you to discard ~, put it onto the battlefield instead of putting it into your graveyard.', R => { R.m11Baloth = true; });
clx('As ~ enters, put a phylactery counter on an artifact you control.', R => { R.m11Lich = true; R.ncEntersAll = []; });
clx('When you control no permanents with phylactery counters on them, sacrifice ~.', R => { R.m11LichState = true; });
clx('At the beginning of your upkeep, put a +1/+1 counter on enchanted creature.', R => { R.trig.push({ ev: 'upkeep', effects: [cmd('m11_cocoon')] }); });
clx('When enchanted creature attacks or blocks, sacrifice ~.', R => { R.trig.push({ ev: 'attacks', host: true, effects: [cmd('m11_cocoonSac')] }, { ev: 'blocks', host: true, effects: [cmd('m11_cocoonSac')] }); });
clx('Enchanted creature gets -1/-1 for each Swamp you control.', R => { R.buff = R.buff || { p: 0, q: 0, kw: [] }; R.buffPer = { p: -1, q: -1, what: 'Swamps you control' }; });
clx('{2}, {T}: Flip a coin. If you win the flip, sacrifice ~ and draw three cards.', (R, m, ctx) => { act(R, ctx.line, '{2}, {T}', [cmd('m11_strongbox')]); });
clx('When ~ enters, you may search your library for up to three cards named ~, reveal them, put them into your hand, then shuffle.', R => { R.etb.push(cmd('m11_hawk')); });
clx('All lands are Islands in addition to their other types.', R => { R.m11Islands = true; });
clx('Creatures without flying or islandwalk can\'t attack.', R => { R.m11NoWalk = true; });
clx('At the beginning of each player\'s upkeep, that player reveals a card at random from their hand. If it\'s a land card, the player puts it onto the battlefield. Otherwise, the player casts it without paying its mana cost if able.', R => { R.trig.push({ ev: 'upkeep', fn: 'm11_always', effects: [cmd('m11_evocation')] }); });
registerRules({ name: 'm11', effects: [], triggers: [], examples: [] });
