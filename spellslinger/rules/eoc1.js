// Spellslinger Duels - rules pack: Edge of Eternities Commander, Counter Intelligence (2026-12-12). Engine: 15zw-eoc1.js (CMD ids start with ec_).
// Station / Spacecraft lines are read by rules/trek.js when they are keywords or simple statics; the rest are read here. A continuation line
// (no "N+ |" in front) belongs to the last tier that was read, which the card prints in a block.
const ecTier = (R, n, ctx) => { R.stationTiers = (R.stationTiers || []).concat(n); R.ecLastTier = n; if (typeof tkShip === 'function' && tkShip(ctx.card)) R.stationAt = Math.max(R.stationAt || 0, n); };
// Inspirit, Flagship Vessel
clx('1+ | At the beginning of combat on your turn, put your choice of a +1/+1 counter or two charge counters on up to one other target artifact.', (R, m, ctx) => { ecTier(R, 1, ctx); R.trig.push({ ev: 'combat', fn: 'myTurnCombat', cond: TK_COND(1), effects: [cmd('ec_inspirit')] }); });
clx('Other artifacts you control have hexproof and indestructible.', R => { R.ecInspirit = 8; });
// Uthros Research Craft
clx('3+ | Whenever you cast an artifact spell, draw a card. Put a charge counter on ~.', (R, m, ctx) => { ecTier(R, 3, ctx); R.trig.push({ ev: 'cast', filter: 'artifact', cond: TK_COND(3), effects: [{ t: 'draw', n: 1 }, cmd('tkCharge', { n: 1 })] }); });
// Patrolling Peacemaker, Tekuthal, Ripples of Potential: proliferate is real now (ecProliferate)
clx('Whenever an opponent commits a crime, proliferate.', R => { R.trig.push({ ev: 'crime', fn: 'ec_oppCrime', effects: [cmd('ec_proliferate')] }); });
clx('If you would proliferate, proliferate twice instead.', R => { R.ecTekuthal = true; });
clx('{1}{U/P}{U/P}, Remove three counters from among other artifacts, creatures, and planeswalkers you control: Put an indestructible counter on ~.', (R, m, ctx) => { act(R, ctx.line, '{1}{U/P}{U/P}', [cmd('ec_indestructibleCounter')], a => { a.cost.ecAmong = 3; }); });
clx('Proliferate, then choose any number of permanents you control that had a counter put on them this way. Those permanents phase out.', R => { R.spell = [cmd('ec_ripples')]; });
// Long-Range Sensor
clx('Whenever you attack a player, put a charge counter on ~.', R => { R.trig.push({ ev: 'attacks', fn: 'ec_sensorAttack', effects: [cmd('ec_sensorCharge')] }); });
clx('{1}, Remove two charge counters from ~: Discover 4. Activate only as a sorcery.', (R, m, ctx) => { act(R, ctx.line, '{1}', [{ t: 'discover', n: 4 }], a => { a.cost.removeNamedN = { kind: 'charge', n: 2 }; a.sorcery = true; }); });
// Solar Array, Lux Artillery: sunburst granted to the next artifact spell
clx('{T}: Add one mana of any color. When you next cast an artifact spell this turn, that spell gains sunburst.', R => { R.mana = { colors: [...COLORS], n: 1 }; R.ecSolar = true; });
clx('Whenever you cast an artifact creature spell, it gains sunburst.', R => { R.ecLux = true; });
clx('At the beginning of your end step, if there are thirty or more counters among artifacts and creatures you control, ~ deals 10 damage to each opponent.', R => { R.trig.push({ ev: 'end', who: 'your', fn: 'ec_thirtyCounters', effects: [cmd('ec_luxBlast')] }); });
// Gavel of the Righteous
clx('At the beginning of combat on your turn, put a charge counter on ~.', R => { R.trig.push({ ev: 'combat', fn: 'myTurnCombat', effects: [cmd('tkCharge', { n: 1 })] }); });
clx('Equipped creature gets +1/+1 for each counter on ~.', R => { R.ecGavel = true; });
clx('As long as ~ has four or more counters on it, equipped creature has double strike.', R => { R.ecGavelDS = true; });
clx('Equip—Pay {3} or remove a counter from ~.', R => { R.equip = parseCost('{3}'); R.equipText = '{3}'; R.equipOrCounter = true; });
// Chrome Host Seedshark
clx('Whenever you cast a noncreature spell, incubate X, where X is that spell\'s mana value.', R => { R.trig.push({ ev: 'cast', filter: 'noncreature', effects: [cmd('ec_seedshark')] }); });
// Deepglow Skate
clx('When ~ enters, double the number of each kind of counter on any number of target permanents.', R => { R.etb.push(cmd('ec_deepglow')); });
// Alibou
clx('Other artifact creatures you control have haste.', R => { R.statics.push({ type: 'Artifact', other: true, p: 0, q: 0, kw: ['haste'] }); });
clx('Whenever one or more artifact creatures you control attack, ~ deals X damage to any target and you scry X, where X is the number of tapped artifacts you control.', R => { R.trig.push({ ev: 'attacks', fn: 'ec_artAttack', effects: [cmd('ec_alibou', { target: 'any', good: false })] }); });
// Wake the Past
clx('Return all artifact cards from your graveyard to the battlefield. They gain haste until end of turn.', R => { R.spell = [cmd('ec_wake')]; });
// Crystalline Crawler
clx('~ enters with a +1/+1 counter on it for each color of mana spent to cast it.', R => { R.etbCounters = 'colors'; });
clx('Remove a +1/+1 counter from ~: Add one mana of any color.', R => { R.ecCrawlerMana = true; });
// Darksteel Reactor
clx('At the beginning of your upkeep, you may put a charge counter on ~.', R => { R.trig.push({ ev: 'upkeep', who: 'your', effects: [cmd('ec_reactor', { may: true })] }); });
clx('When ~ has twenty or more charge counters on it, you win the game.', R => { R.ecReactorWin = true; });
// Lux Cannon, Titan Forge, Golem Foundry, Coretapper
clx('{T}, Remove three charge counters from ~: Destroy target permanent.', (R, m, ctx) => { act(R, ctx.line, '{T}', parseEffects('Destroy target permanent'), a => { a.cost.removeNamedN = { kind: 'charge', n: 3 }; }); });
clx('{T}, Remove three charge counters from ~: Create a 9/9 colorless Golem artifact creature token.', (R, m, ctx) => { act(R, ctx.line, '{T}', parseEffects('Create a 9/9 colorless Golem artifact creature token'), a => { a.cost.removeNamedN = { kind: 'charge', n: 3 }; }); });
clx('Remove three charge counters from ~: Create a 3/3 colorless Golem artifact creature token.', (R, m, ctx) => { act(R, ctx.line, '{0}', parseEffects('Create a 3/3 colorless Golem artifact creature token'), a => { a.cost.removeNamedN = { kind: 'charge', n: 3 }; }); });
clx('Sacrifice ~: Put two charge counters on target artifact.', (R, m, ctx) => { act(R, ctx.line, '{0}', [cmd('ec_chargeTarget', { n: 2, target: 'perm', filter: 'artifact', good: true })], a => { a.cost.sacSelf = true; }); });
// The Mycosynth Gardens
clx('{X}, {T}: ~ becomes a copy of target nontoken artifact you control with mana value X.', (R, m, ctx) => { c_actX(R, ctx.line, '{X}, {T}', cmd('ec_gardens', { x: '{X}' })); });
// Etched Oracle
clx('{1}, Remove four +1/+1 counters from ~: Target player draws three cards.', (R, m, ctx) => { act(R, ctx.line, '{1}', [cmd('ec_oracle', { target: 'player', good: true })], a => { a.cost.removeP1 = 4; }); });
