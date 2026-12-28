// Spellslinger Duels - rules pack otc1 (2026-12-23): the four Outlaws of Thunder Junction Commander decks (OTC): Desert Bloom, Grand Larceny, Most Wanted, Quick Draw.
// Engine: 15zz-otc1.js (CMD ids start with otc_). Line text uses the reader's "~" form; "97" stands for X.
const otcAdd = fx => R => { R.spell = (R.spell || []).concat(fx); };
const otcChap = (list, fx) => (R) => { R.saga = R.saga || {}; list.forEach(n => (R.saga[n] = R.saga[n] || []).push(...fx)); };
const otcNo = (R, ...fx) => { R.spell = [...fx]; };

// ===================== Desert Bloom =====================
clx(`Create a 4/4 white Angel creature token with flying if there are four or more card types among cards in your graveyard.`, otcAdd([cmd('otc_delirium')]));
clx(`Whenever one or more land cards are put into your graveyard from anywhere, create a 0/1 green Plant creature token.`, R => { R.trig.push({ ev: 'landToGy', fn: 'otc_myLandGy', effects: [cmd('otc_plant')] }); });
clx(`Desertwalk`, R => { (R.blockFns = R.blockFns || []).push('otc_desertwalk'); });
clx(`You may play Desert lands from your graveyard.`, R => { R.otcDesertGy = true; });
clx(`Whenever a Desert you control enters, create two 1/1 red, green, and white Sand Warrior creature tokens.`, R => { R.trig.push({ ev: 'enters', fn: 'otc_desertEnters', effects: [cmd('otc_sand', { n: 2 })] }); });
clx(`When you cast ~, reveal the top 97 cards of your library. You may put a nonland permanent card with mana value 97 or less from among them onto the battlefield. Then shuffle the rest into your library.`, R => { (R.castTrig = R.castTrig || []).push(cmd('otc_genesis', { n: 'X' })); });
clx(`I, II — Mill two cards, then you may return a creature card from your graveyard to your hand.`, otcChap([1, 2], [cmd('otc_mendMill')]));
clx(`III — Return all land cards from your graveyard to the battlefield, then shuffle your graveyard into your library.`, otcChap([3], [cmd('otc_mendReturn')]));
clx(`When ~ enters, if an opponent controls more lands than you, search your library for a Desert card, put it onto the battlefield tapped, then shuffle.`, R => { R.etb.push(cmd('otc_scoutSearch')); });
clx(`Whenever one or more land cards are put into your graveyard from anywhere, create a 1/1 red, green, and white Sand Warrior creature token. This ability triggers only once each turn.`, R => { R.trig.push({ ev: 'landToGy', fn: 'otc_myLandGyOnce', effects: [cmd('otc_sand', { n: 1 })] }); });
clx(`Lands you control and land cards you own that aren't on the battlefield are Deserts in addition to their other types.`, R => { R.otcChanter = true; });
clx(`{T}: Mill two cards. You gain 1 life for each land card milled this way.`, (R, m, ctx) => { act(R, ctx.line, '{T}', [cmd('otc_chanterMill')]); });
clx(`~ deals 97 damage to each creature. For each mana from a Desert spent to cast ~, create a tapped Treasure token.`, R => { R.spell = [cmd('otc_prospect', { n: 'X' })]; });
clx(`Return up to three target land cards from your graveyard to the battlefield tapped. Create that many 4/2 green Plant Warrior creature tokens with reach.`, R => { R.spell = [cmd('otc_regrowth')]; });
clx(`{3}: Until end of turn, ~ becomes an X/X green Plant creature with reach, where X is the greatest mana value among your commanders. It's still a land.`, (R, m, ctx) => { act(R, ctx.line, '{3}', [cmd('otc_preserve')]); });
clx(`When ~ enters, other creatures you control get +3/+3 and gain trample until end of turn.`, R => { R.etb.push(cmd('otc_rumble')); });
clx(`As an additional cost to cast ~, discard a land card.`, R => { R.addCost = { otcDiscardLand: true }; });
clx(`Choose creature or land. Reveal the top four cards of your library. Put all cards of the chosen type revealed this way into your hand and the rest into your graveyard.`, R => { R.spell = [cmd('otc_winding')]; });
clx(`You gain 2 life. Then you may discard two cards. If you do, draw three cards.`, R => { R.spell = [cmd('otc_thrilling')]; });
clx(`When ~ enters, mill three cards, then you may return a land card from your graveyard to your hand.`, R => { R.etb.push(cmd('otc_farmer')); });
clx(`Search your library for up to two basic land cards and/or Desert cards, put them onto the battlefield tapped, then shuffle.`, R => { R.spell = [cmd('otc_frontier')]; });
cl(/^Choose one —$/, (R, m, ctx) => {
    const b = []; let j = ctx.li + 1;
    while (j < ctx.lines.length && ctx.lines[j].startsWith('•')) b.push(ctx.lines[j++].replace(/^•\s*/, ''));
    if (b.length !== 2 || b[0] !== 'Destroy target artifact or enchantment.' || b[1] !== 'Mill five cards, then you may put a land card from your graveyard onto the battlefield tapped.') {
        // the card reader strips bullets: lines may follow without them
        const c = [ctx.lines[ctx.li + 1], ctx.lines[ctx.li + 2]].map(x => String(x || '').replace(/^•\s*/, ''));
        if (c[0] !== 'Destroy target artifact or enchantment.' || c[1] !== 'Mill five cards, then you may put a land card from your graveyard onto the battlefield tapped.') return false;
        ctx.li += 2;
    } else ctx.li = j - 1;
    R.modes = [parseEffects('Destroy target artifact or enchantment'), [cmd('otc_wreck')]]; R.modeN = { min: 1, max: 1 };
    return true;
});
clx(`When ~ enters, you may discard any number of land cards. Put that many +1/+1 counters on ~ and draw that many cards.`, R => { R.etb.push(cmd('otc_cultivator')); });
clx(`Whenever a Desert card is put into your graveyard from anywhere, create a 4/2 green Plant Warrior creature token with reach.`, R => { R.trig.push({ ev: 'landToGy', fn: 'otc_myDesertGy', effects: [cmd('otc_plantWarrior')] }); });

// ===================== Grand Larceny =====================
clx(`Kicker {X}. X can't be 0.`, R => { R.multikicker = { generic: 1 }; R.otcXKick = true; });
clx(`When ~ enters, if it was kicked, gain control of target artifact with mana value X or less. If that artifact is an Equipment, attach it to ~.`, R => { R.etb.push(cmd('otc_skydiver')); });
clx(`Whenever an opponent casts a spell from anywhere other than their hand, draw a card.`, R => { R.trig.push({ ev: 'cast', fn: 'otc_oppCastNotHand', effects: [{ t: 'draw', n: 1 }] }); });
clx(`When ~ enters, for each opponent, you may cast up to one target instant or sorcery card from that player's graveyard without paying its mana cost. If a spell cast this way would be put into a graveyard, exile it instead.`, R => { R.etb.push(cmd('otc_primordial')); });
clx(`Target opponent exiles cards from the top of their library until they exile a nonland card. Until end of turn, you may cast that card without paying its mana cost.`, R => { R.spell = [cmd('otc_stolenGoods')]; });
clx(`You may cast target instant or sorcery card from an opponent's graveyard without paying its mana cost. If that spell would be put into their graveyard, exile it instead.`, R => { R.spell = [cmd('otc_heist')]; });
clx(`When ~ enters, exile target spell an opponent controls.`, R => { R.etb.push(cmd('otc_spelljack', { target: 'spell', filter: 'notMine', good: false })); });
clx(`Whenever ~ attacks, if a card is exiled with it, you may cast the exiled card without paying its mana cost.`, R => { R.trig.push({ ev: 'attacks', fn: 'selfAttacks', effects: [cmd('otc_spelljackCast')] }); });
clx(`Until end of turn, creatures you control gain menace and "Whenever ~ deals combat damage to a player, exile the top card of that player's library face down. You may look at and play that card for as long as it remains exiled, and you may spend mana as though it were mana of any color to cast that spell."`, R => { R.spell = [cmd('otc_predators')]; });
clx(`At the beginning of your end step, exile the top card of each opponent's library. You may play those cards for as long as they remain exiled. If you cast a spell this way, you may spend mana as though it were mana of any color to cast it.`, R => { R.trig.push({ ev: 'end', fn: 'otc_myEnd', effects: [cmd('otc_brainstealer')] }); });
clx(`Whenever a nonland permanent an opponent owns enters the battlefield under your control, they lose life equal to its mana value.`, R => { R.trig.push({ ev: 'enters', fn: 'otc_oppOwned', effects: [cmd('otc_oppOwnedLose')] }); });
clx(`Whenever an opponent attacks you and/or one or more planeswalkers you control, exile the top card of that player's library. You may play that card for as long as it remains exiled, and you may spend mana as though it were mana of any color to cast it.`, R => { R.trig.push({ ev: 'attacks', fn: 'otc_oppAttacksMe', effects: [cmd('otc_rhetoric')] }); });
clx(`At the beginning of each opponent's upkeep, you manifest the top card of that player's library.`, R => { R.trig.push({ ev: 'upkeep', fn: 'otc_oppUpkeep', effects: [cmd('otc_amalgamManifest')] }); });
clx(`Whenever a creature you control but don't own dies, its owner loses 2 life and you gain 2 life.`, R => { R.trig.push({ ev: 'creatureDies', fn: 'otc_foreignDies', effects: [cmd('otc_foreignDrain')] }); });
clx(`Whenever one or more creatures you control deal combat damage to a player, create a Treasure token and manifest the top card of that player's library.`, R => { R.trig.push({ ev: 'hitPlayer', fn: 'otc_groupHit', effects: [cmd('otc_orochi')] }); });
clx(`{T}, Pay 1 life: Add two mana of any one color. Spend this mana only to cast spells you don't own.`, (R, m, ctx) => { act(R, ctx.line, '{T}', [{ t: 'addMana', any: 2, onlyType: 'NotOwn' }], a => { a.cost.life = 1; }); });
clx(`Exile all creatures. For each card exiled this way, you may play that card for as long as it remains exiled, and mana of any type can be spent to cast that spell. Exile ~.`, R => { R.spell = [cmd('otc_conscription')]; });
clx(`Whenever ~ deals combat damage to a player, exile the top card of each player's library. Until end of turn, you may play one of those cards. If you cast a spell this way, pay life equal to its mana value rather than paying its mana cost.`, R => { R.trig.push({ ev: 'hitPlayer', effects: [cmd('otc_nashi')] }); });
clx(`If the {1}{B} cost was paid, an opponent draws a card.`, R => { R.spell = [cmd('otc_balefulDraw')].concat(R.spell || []); });
clx(`When ~ enters, exile target permanent card from your graveyard. You may play that card for as long as it remains exiled.`, R => { R.etb.push(cmd('otc_trader')); });
clx(`Spells you cast from anywhere other than your hand cost {1} less to cast.`, R => { R.otcTraderCost = true; });
clx(`Whenever ~ deals combat damage to a player, look at that player's hand. You may cast a spell from among those cards without paying its mana cost.`, R => { R.trig.push({ ev: 'hitPlayer', effects: [cmd('otc_oniCast')] }); });
clx(`When ~ enters, exile another target creature or artifact until ~ leaves the battlefield. You may cast that card for as long as it remains exiled, and mana of any type can be spent to cast that spell.`, R => { R.etb.push(cmd('otc_hostage')); });
clx(`Whenever ~ deals combat damage to a player, that player exiles the top two cards of their library. Until end of turn, you may play those cards without paying their mana costs.`, R => { R.trig.push({ ev: 'hitPlayer', effects: [cmd('otc_shinobi')] }); });
clx(`Look at the top two cards of target opponent's library. Exile one of them face down and put the other on the bottom of that library. You may play the exiled card for as long as it remains exiled, and you may spend mana as though it were mana of any color to cast that spell.`, R => { R.spell = [cmd('otc_siphon')]; });
clx(`Target opponent chooses 97 cards from their hand. Look at those cards. You may cast a spell from among them without paying its mana cost.`, R => { R.spell = [cmd('otc_extract', { n: 'X' })]; });
clx(`As ~ enters, you may exile two creature cards from graveyards. If you do, it enters as a copy of one of those cards with a number of additional +1/+1 counters on it equal to the power of the other card.`, R => { R.clone = { what: 'otcMimeo', otcMimeo: true }; });
clx(`Counter target spell. At the beginning of your next first main phase, add X mana in any combination of colors, where X is that spell's mana value.`, R => { R.spell = [cmd('otc_plasm', { target: 'spell', filter: 'any', good: false })]; });
clx(`Whenever ~ deals combat damage to a player, destroy target nonland permanent of that player's choice that one of your opponents controls.`, R => { R.trig.push({ ev: 'hitPlayer', effects: [cmd('otc_bladegriff')] }); });
clx(`{4}, {T}: Target opponent exiles cards from the top of their library until they exile an instant or sorcery card. You may cast that card without paying its mana cost. Then put the exiled cards that weren't cast this way on the bottom of that library in a random order.`, (R, m, ctx) => { act(R, ctx.line, '{4}, {T}', [cmd('otc_chaosWand')]); });
clx(`Whenever equipped creature deals combat damage to a player, look at the top card of their library, then exile it face down. For as long as it remains exiled, you may play it, and mana of any type can be spent to cast that spell.`, R => { R.trig.push({ ev: 'hitPlayer', fn: 'otc_equippedHit', effects: [cmd('otc_bandana')] }); });
clx(`~ can't be blocked except by creatures with flying.`, R => { (R.blockFns = R.blockFns || []).push('otc_flyOnly'); });
cl(/^\{1\}\{G\}, Put a card an opponent owns from exile into that player's graveyard: Create a 1\/1 colorless Eldrazi Scion creature token\. It has "Sacrifice ~: Add \{C\}\."$/, (R, m, ctx) => { act(R, ctx.line, '{1}{G}', [cmd('otc_voidScion')], a => { a.cost.otcExileToGy = true; }); });
clx(`Spells you cast from your graveyard or from exile cost {2} less to cast.`, R => { R.otcDocCost = true; });
clx(`Plotting cards from your hand costs {2} less.`, R => { R.otcDocPlot = true; });
clx(`Spells you cast but don't own cost {1} less to cast.`, R => { R.otcGontiCost = true; });
clx(`Whenever one or more creatures you control deal combat damage to a player, look at the top card of that player's library, then exile it face down. You may play that card for as long as it remains exiled, and mana of any type can be spent to cast that spell.`, R => { R.trig.push({ ev: 'hitPlayer', fn: 'otc_groupHit', effects: [cmd('otc_gonti')] }); });

// ===================== Most Wanted =====================
COUNT_EXTRA.push([/^(?:the number of )?instant and sorcery cards? in your graveyard$/, () => o => G.players[o.owner].gy.filter(c => /\b(Instant|Sorcery)\b/.test(c.card.type)).length]);
COUNT_EXTRA.push([/^1 plus the number of card types among cards in your opponents' graveyards$/, () => o => { const s = new Set(); G.players.forEach(X => { if (X.i !== o.owner) X.gy.forEach(c => otcTypes(c).forEach(t => s.add(t))); }); return 1 + s.size; }]);
clx(`Other outlaws you control have vigilance and haste.`, R => { R.otcVihaan = true; });
clx(`At the beginning of combat on your turn, you may have Treasures you control become 3/3 Construct Assassin artifact creatures in addition to their other types until end of turn.`, R => { R.trig.push({ ev: 'combat', fn: 'otc_myCombat', effects: [cmd('otc_vihaanTreasures')] }); });
clx(`~'s power is equal to 1 plus the number of card types among cards in your opponents' graveyards.`, R => { R.cdaSet = { p: `1 plus the number of card types among cards in your opponents' graveyards` }; });
clx(`Undaunted`, R => { R.otcUndaunted = true; });
clx(`Destroy two target creatures.`, R => { R.spell = [cmd('otc_curtains')]; });
clx(`Whenever ~ enters or deals combat damage to a player, exile target card from a graveyard. If it was a creature card, create a 2/2 black Rogue creature token. If it was a land card, create a Treasure token. Otherwise, you gain 3 life.`, R => { R.etb.push(cmd('otc_teller')); R.trig.push({ ev: 'hitPlayer', effects: [cmd('otc_teller')] }); });
clx(`Whenever a creature an opponent controls dies, exile it with a hit counter on it.`, R => { R.trig.push({ ev: 'creatureDies', fn: 'otc_oppCreatureDies', effects: [cmd('otc_mariExile')] }); });
clx(`Assassins, Mercenaries, and Rogues you control have deathtouch and "Whenever ~ deals combat damage to a player, you may remove a hit counter from a card that player owns in exile. If you do, draw a card and create two Treasure tokens."`, R => { R.otcMari = true; });
clx(`Enchanted land has "{T}: Add two mana of any one color. Spend this mana only to cast outlaw spells or activate abilities of outlaw sources."`, R => { R.otcRetreat = true; });
clx(`Whenever you cast your first outlaw spell each turn, you draw a card and you lose 1 life.`, R => { R.trig.push({ ev: 'cast', fn: 'otc_firstOutlaw', effects: [{ t: 'draw', n: 1 }, cmd('otc_loseOne')] }); });
clx(`~ escapes with a +1/+1 counter on it.`, R => { R.otcEscCounter = true; });
clx(`Return 97 target outlaw creature cards from your graveyard to the battlefield.`, R => { R.spell = [cmd('otc_backInTown', { n: 'X' })]; });
cl(/^Whenever ~ deals combat damage to a player, choose any number —$/, (R, m, ctx) => {
    const b = [ctx.lines[ctx.li + 1], ctx.lines[ctx.li + 2], ctx.lines[ctx.li + 3]].map(x => String(x || '').replace(/^•\s*/, ''));
    if (b[0] !== 'Each player discards a card.' || b[1] !== 'Each player loses 1 life and draws a card.' || b[2] !== 'Each player sacrifices a creature of their choice.') return false;
    ctx.li += 3; R.trig.push({ ev: 'hitPlayer', effects: [cmd('otc_rankle')] }); return true;
});
clx(`When ~ enters, each player loses a third of their life, rounded up.`, R => { R.etb.push(cmd('otc_ravager')); });
clx(`When ~ enters, exile target instant or sorcery card from an opponent's graveyard. You may cast it this turn, and mana of any type can be spent to cast that spell. If that spell would be put into a graveyard, exile it instead.`, R => { R.etb.push(cmd('otc_daredevil')); });
clx(`Each opponent chooses fame or fortune. For each player who chose fame, gain control of a creature that player controls until end of turn. Untap those creatures and they gain haste until end of turn. For each player who chose fortune, you draw a card and create a Treasure token.`, R => { R.spell = [cmd('otc_spotlight')]; });
clx(`For each opponent, gain control of up to one target creature that player controls until end of turn. Untap those creatures. They gain haste until end of turn.`, R => { R.spell = [cmd('otc_mutiny')]; });
clx(`Until end of turn, outlaw creatures you control get +1/+0 and gain "{T}: ~ deals damage equal to its power to target creature."`, R => { R.spell = [cmd('otc_sunrise')]; });
clx(`Each outlaw creature card in your graveyard has encore {X}, where X is its mana value.`, R => { R.otcEncore = true; });
clx(`{1}, {T}: Put a bounty counter on target creature. Activate only as a sorcery.`, (R, m, ctx) => { const a = parseActivated('{1}, {T}: Draw a card. Activate only as a sorcery.', R); a.effects = [cmd('otc_bounty', { target: 'creature', good: false })]; a.text = ctx.line; R.acts.push(a); });
clx(`Whenever a creature with a bounty counter on it dies, each of its controller's opponents draws a card and gains 2 life.`, R => { R.trig.push({ ev: 'creatureDies', fn: 'otc_bountyDies', effects: [cmd('otc_bountyPay')] }); });
clx(`Lifelink, protection from mana value 3 or greater`, R => { R.kw.add('lifelink'); R.otcProMv3 = true; });
clx(`When ~ enters, move any number of +1/+1 counters from other permanents you control onto ~.`, R => { R.etb.push(cmd('otc_marauder')); });
clx(`Destroy target non-outlaw creature.`, R => { R.spell = [cmd('otc_sheriff', { target: 'perm', filter: 'otc:nonOutlaw', good: false })]; });
clx(`{T}: Add {R}. Put a stash counter on ~.`, R => { R.mana = { colors: ['R'], n: 1, otcStash: true }; });
clx(`{T}, Sacrifice ~: Add X mana of any one color, where X is the number of stash counters on ~.`, (R, m, ctx) => { act(R, ctx.line, '{T}', [{ t: 'addMana', anyCtr: 'stash' }], a => { a.cost.sacSelf = true; a.otcStash = true; }); });
clx(`Whenever you commit a crime, put a loot counter on ~. This ability triggers only once each turn.`, R => { R.trig.push({ ev: 'crime', fn: 'otc_myCrimeOnce', effects: [cmd('otc_loot')] }); });
clx(`{2}, {T}, Remove two loot counters from ~: Draw a card.`, (R, m, ctx) => { act(R, ctx.line, '{2}', [{ t: 'draw', n: 1 }], a => { a.cost.tap = true; a.cost.removeNamedN = { kind: 'loot', n: 2 }; }); });

// ===================== Quick Draw =====================
clx(`~ costs {2} less to cast for each different mana value among instant and sorcery cards in your graveyard.`, R => { R.otcEris = true; });
clx(`Whenever you cast your second spell each turn, create a 4/4 red Dragon Elemental creature token with flying and prowess.`, R => { R.trig.push({ ev: 'cast', fn: 'otc_secondSpell', effects: [cmd('otc_erisDragon')] }); });
clx(`~ costs {8} less to cast if you have eight or more instant and/or sorcery cards in your graveyard.`, R => { R.otcOctavia = true; });
clx(`Draw a card, then draw a card for each other instant and sorcery spell you've cast this turn.`, R => { R.spell = [cmd('otc_lockAndLoad')]; });
clx(`{T}: Add {U}. When you spend this mana to cast an instant or sorcery spell with mana value 3 or less, you may exile that spell instead of putting it into its owner's graveyard as it resolves.`, R => { R.mana = { colors: ['U'], n: 1, rider: 'otcFoundry' }; });
clx(`{3}{U}{U}, {T}: You may cast any number of spells from among cards exiled with ~ without paying their mana costs. Activate only as a sorcery.`, (R, m, ctx) => { const a = parseActivated('{3}{U}{U}, {T}: Draw a card. Activate only as a sorcery.', R); a.effects = [cmd('otc_foundryCast')]; a.text = ctx.line; R.acts.push(a); });
clx(`When ~ enters, if you cast it, the next instant or sorcery spell you cast this turn has storm.`, R => { R.etb.push(cmd('otc_spellslingerStorm')); });
clx(`Discard your hand, then draw four cards. For each card discarded this way, creatures you control get +1/+0 until end of turn.`, R => { R.spell = [cmd('otc_pyretic')]; });
clx(`Whenever ~ attacks, the next instant spell and the next sorcery spell you cast this turn each have cascade.`, R => { R.trig.push({ ev: 'attacks', fn: 'selfAttacks', effects: [cmd('otc_stagecoach')] }); });
clx(`When ~ enters, you may pay {2}{R} any number of times. When you pay this cost one or more times, put that many +1/+1 counters on ~, then exile up to that many target instant and/or sorcery cards with mana value 3 or less from your graveyard and copy them. You may cast any number of the copies without paying their mana costs.`, R => { R.etb.push(cmd('otc_adversary')); });
clx(`You may cast up to one target instant card and/or up to one target sorcery card from your graveyard each with mana value 97 or less without paying their mana costs. If a spell cast this way would be put into your graveyard, exile it instead. If 97 is 10 or more, copy each of those spells twice. You may choose new targets for the copies.`, R => { R.spell = [cmd('otc_finale', { n: 'X' })]; });
clx(`Whenever you cast your first instant or sorcery spell each turn, exile an instant or sorcery card at random from your graveyard. Then copy each card exiled with ~. You may cast any number of the copies without paying their mana costs.`, R => { R.trig.push({ ev: 'cast', fn: 'otc_firstIS', effects: [cmd('otc_bombardment')] }); });
clx(`{T}: The next instant or sorcery spell you cast this turn costs {X} less to cast, where X is the number of Wizards you control as this ability resolves.`, (R, m, ctx) => { act(R, ctx.line, '{T}', [cmd('otc_kaza')]); });
clx(`Exile the top 97 cards of your library. You may cast instant and sorcery spells with mana value 97 or less from among them without paying their mana costs. Then put all cards exiled this way that weren't cast into your graveyard.`, R => { R.spell = [cmd('otc_experiment', { n: 'X' })]; });
clx(`{1}, {T}: Mill a card. You may put an instant or sorcery card milled this way into your hand.`, (R, m, ctx) => { act(R, ctx.line, '{1}', [cmd('otc_dowser')], a => { a.cost.tap = true; }); });
