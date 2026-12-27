// Spellslinger Duels - rules pack leg3 (2026-12-27): Legends, batch 3 (red, green, gold, artifacts, lands). Engine: 15zz-leg3.js (CMD ids start with lg_).
// Falling Star is not built: it is flipped onto the table by hand, like Chaos Orb.
const lg3Fx = text => parseEffects(text);
const lg3Act = (cost, id, extra, patch) => (R, m, ctx) => { const a = parseActivated(`${cost}: Draw ${cost.includes('{X}') ? 'X cards' : 'a card'}.`, R); a.effects = [cmd(id, extra)]; a.text = ctx.line; if (patch) patch(a); R.acts.push(a); };
// ---- red ----
clx('Choose a player who cast one or more sorcery spells this turn. ~ deals damage to that player equal to half the damage dealt by one of those sorcery spells this turn, rounded down.', lgSpell('lg_backdraft'));
clx('When ~ dies, it deals X damage to target creature, where X is 3 plus the amount of damage dealt to ~ this turn by other sources named ~.', R => { R.trig.push({ ev: 'dies', effects: [cmd('lg_effigy', { target: 'creature', good: false })] }); R.lgEffigy = true; });
clx('If target creature has toughness 5 or greater, it gets +4/-4 until end of turn. Otherwise, it gets +4/-X until end of turn, where X is its toughness minus 1.', lgSpell('lg_bloodLust', { target: 'creature', good: true }));
clx('No more than two creatures can attack each combat.', lgFlag('lgDespairA'));
clx('No more than two creatures can block each combat.', lgFlag('lgDespairB'));
clx('~ deals 3 damage to any target. Then that player or that permanent\'s controller may pay {R}{R}. If the player does, they may copy ~ and may choose a new target for that copy.', lgSpell('lg_chain', { target: 'any', good: false }));
clx('Untap target attacking creature and remove it from combat. Gain control of that creature until end of turn.', (R, m, ctx) => { lgSpell('lg_disharmony', { target: 'perm', filter: 'lg_attacking', good: false })(R, m, ctx); R.lea7Win = 'before'; delete R.lea7Tgt; });
clx('Tap all creatures blocking target attacking creature. Prevent all combat damage that would be dealt this turn by that creature and each creature blocking it.', lgSpell('lg_feint', { target: 'perm', filter: 'lg_attacking', good: true }));
clx('If ~ would die, return it to its owner\'s hand instead. Until that player\'s next turn, that player plays with that card revealed in their hand and can\'t play it.', lgFlag('lgPhoenix'));
clx('Target blocking Wall you control gets +10/+0 until end of combat. Prevent all damage that would be dealt to it this turn. Destroy it at the beginning of the next end step.', lgSpell('lg_glyphDestroy', { target: 'perm', filter: 'lg_blockingWall', mine: true, good: true }));
clx('All creatures lose flying.', lgFlag('lgGravity'));
clx('{T}: You may tap or untap target artifact an opponent controls.', lg3Act('{T}', 'lg_blacksmith', { target: 'perm', filter: 'lg_oppArtifact', good: false }));
clx('Discard a card: If the discarded card was a land card, ~ deals 2 damage to target player or planeswalker. Any player may activate this ability.', lg3Act('{0}', 'lg_edge', { target: 'any', lgNoCreature: true, good: false }, a => { a.anyPlayer = true; a.lgEdge = true; }));
clx('At the beginning of your upkeep, put a +1/+1 counter on ~. Then you may pay {X}, where X is the number of +1/+1 counters on it. If you don\'t, tap ~ and it deals X damage to you.', lgOn('upkeep', 'lg_ooze'));
['{T}: If target Plains is tapped for mana, it produces colorless mana instead of white mana.', '{T}: If target Plains is tapped for mana, it produces colorless mana instead of white mana. (This effect lasts indefinitely.)']
    .forEach(t => clx(t, lg3Act('{T}', 'lg_gnomes', { target: 'perm', filter: 'lg_plains', good: false })));
clx('{T}, Sacrifice ~: Target opponent may pay 10 life. If that player doesn\'t, they reveal a card at random from their hand. Exchange ownership of the revealed card and ~. Put the revealed card into your hand and ~ from anywhere into that player\'s graveyard. This change in ownership is permanent.', lg3Act('{T}, Sacrifice ~', 'lg_efreet', { target: 'player', good: false }));
clx('Whenever ~ blocks a creature, that creature can\'t attack during its controller\'s next turn.', R => { R.trig.push({ ev: 'blocks', who: 'any', fn: 'lg_dust', effects: [] }); });
// ---- green ----
clx('Whenever ~ blocks or becomes blocked by a creature, that creature becomes green.', R => { R.trig.push({ ev: 'blocks', who: 'any', fn: 'lg_leprechaun', effects: [] }, { ev: 'blocked', who: 'any', fn: 'lg_leprechaun', effects: [] }); });
clx('Creatures can\'t attack a player unless that player cast a spell or put a nontoken permanent onto the battlefield during their last turn.', lgFlag('lgArboria'));
clx('Counter target instant or Aura spell that targets a permanent you control.', lgSpell('lg_avoid', { target: 'spell', filter: 'any', good: false }));
['three', '3'].forEach(n => clx(`When ~ enters, tap enchanted creature and put ${n} pupa counters on ~.`, R => { R.etb.push(cmd('lg_cocoon')); R.lgCocoon = true; }));
clx('Enchanted creature doesn\'t untap during your untap step if ~ has a pupa counter on it.', () => {});
clx('At the beginning of your upkeep, remove a pupa counter from ~. If you can\'t, sacrifice it, put a +1/+1 counter on enchanted creature, and that creature gains flying.', lgOn('upkeep', 'lg_pupa'));
clx('Starting with you, each player may put a permanent card from their hand onto the battlefield. Repeat this process until no one puts a card onto the battlefield.', lgSpell('lg_eureka'));
clx('Whenever ~ attacks and isn\'t blocked, you may destroy target artifact defending player controls. If you do, ~ assigns no combat damage this turn.', lgOn('unblocked', 'lg_spuzzem', { fn: 'selfUnblocked' }));
clx('~ can\'t attack if it attacked during your last turn.', lgFlag('lgTurtle'));
clx('Cast ~ only after combat.', lgFlag('lgAfterCombat'));
clx('Destroy all creatures that were blocked by target Wall this turn. They can\'t be regenerated. For each creature that died this way, put a creature card from the graveyard of the player who controlled that creature the last time it became blocked by that Wall onto the battlefield under its owner\'s control.', lgSpell('lg_reincGlyph', { target: 'perm', filter: 'lg_wall', good: false }));
clx('Whenever an opponent casts an instant spell other than the first instant spell that player casts each turn, ~ deals 4 damage to that player.', R => { R.trig.push({ ev: 'cast', who: 'any', fn: 'lg_druid', effects: [] }); });
clx('All lands are 1/1 creatures that are still lands.', lgFlag('lgLivingPlane'));
clx('{2}{G}{G}: Create a 1/1 green Wolf creature token named Wolves of the Hunt. It has "bands with other creatures named Wolves of the Hunt."', lg3Act('{2}{G}{G}', 'lg_wolf'));
['~', 'Wolves of the Hunt'].forEach(n => clx(`Bands with other creatures named ${n}.`, lgFlag('lgBandsOther', 'wolves')));
clx('Each player may ante the top card of their library. If a player does, that player\'s life total becomes 20.', lgSpell('lg_rebirth'));
clx('Choose target creature. When that creature dies this turn, return a creature card from its owner\'s graveyard to the battlefield under the control of that creature\'s owner.', lgSpell('lg_reincarnate', { target: 'creature', good: true }));
clx('Players play with their hands revealed.', R => { R.lgRevelation = true; R.revealHands = true; });
clx('{T}: Target creature loses all "bands with other" abilities until end of turn.', lg3Act('{T}', 'lg_noBandOther', { target: 'creature', good: false }));
clx('Prevent all combat damage that would be dealt by target creature this turn. That creature gets +0/+X until end of turn, where X is its mana value.', lgSpell('lg_subdue', { target: 'creature', good: true }));
clx('At the beginning of each end step, if ~ dealt damage to an opponent this turn, put a +1/+1 counter on it.', lgOn('end', 'lg_dervish', { who: 'each' }));
clx('{T}: Gain control of target legendary creature for as long as you control ~ and ~ remains tapped.', (R, m, ctx) => { act(R, ctx.line, '{T}', [cmd('arn_steal', { how: 'lgHold', target: 'perm', filter: 'lg_legend', good: false })]); R.lgMayKeep = true; });
['X', '97'].forEach(x => clx(`Tap ${x} target creatures. ~ deals 2 damage to each of those creatures with flying.`, lgSpell('lg_winter', { n: 'X' })));
clx('As ~ enters, sacrifice any number of untapped Forests.', R => { R.lgWood = true; R.cdaSet = { p: 'lgWood', q: 'lgWood' }; });
clx('~\'s power and toughness are each equal to the number of Forests sacrificed as it entered.', () => {});
// ---- gold ----
clx('{G}{W}{U}, {T}: Prevent all combat damage that would be dealt this turn. Activate only before the combat damage step.', (R, m, ctx) => { const a = act(R, ctx.line, '{G}{W}{U}, {T}', lg3Fx('Prevent all combat damage that would be dealt this turn.')); a.lgBeforeDamage = true; });
clx('Each untapped creature you control gets +0/+2 as long as it\'s not attacking.', lgFlag('lgArcades'));
clx('{T}: Counter target activated ability from an artifact source unless that ability\'s controller pays {W}.', lg3Act('{T}', 'lg_ayesha', { target: 'spell', filter: 'lg_artAbility', good: false }));
clx('At the beginning of your upkeep, choose flying, first strike, trample, or rampage 3. ~ gains that ability until your next upkeep.', lgOn('upkeep', 'lg_gabriel'));
clx('At the beginning of your upkeep, ~\'s base power and toughness become equal to the power and toughness of target creature other than ~ until the end of your next upkeep.', lgOn('upkeep', 'lg_halfdane'));
clx('When ~ enters, create X 1/1 Sand Warrior creature tokens that are red, green, and white at the beginning of your next upkeep, where X is the number of lands you control at that time.', R => { R.etb.push(cmd('lg_hazezon')); });
clx('When ~ leaves the battlefield, exile all Sand Warriors.', lgFlag('lgSandLord'));
clx('At the beginning of combat on your turn, you may have ~ gain "~ can\'t attack" until end of combat. If you do, attacking doesn\'t cause creatures you control to tap this combat if ~ is untapped.', lgOn('combat', 'lg_johan'));
clx('First strike; legendary landwalk', R => { R.kw.add('first strike'); R.lgLegendWalk = true; });
clx('{X}, {T}: Choose a card name. Target opponent reveals X cards at random from their hand. Then that player discards all cards with that name revealed this way. Activate only during your turn.', lg3Act('{X}, {T}', 'lg_nebu', { n: 'X', target: 'player', good: false }, a => { a.lgMyTurn = true; }));
clx('Remove a dream counter from ~: Add {C}.', lg3Act('{0}', 'lg_dreamMana', { manaAbility: true }, a => { a.lgDream = true; }));
clx('Remove a dream counter from ~: Prevent the next 1 damage that would be dealt to ~ this turn.', lg3Act('{0}', 'lg_dreamGuard', {}, a => { a.lgDream = true; }));
clx('At the beginning of your upkeep, if ~ started the turn untapped, put a dream counter on it.', lgOn('upkeep', 'lg_dreamGain'));
clx('~ can\'t have more than seven dream counters on it.', lgFlag('lgDreamCap'));
clx('At the beginning of your upkeep, you may pay {R}{R}{R}. If you don\'t, tap ~ and all creatures named Kobolds of Kher Keep, then an opponent gains control of them.', lgOn('upkeep', 'lg_rohgahh'));
clx('Creatures you control named Kobolds of Kher Keep get +2/+2.', lgFlag('lgKoboldLord'));
clx('{T}: Gain control of target creature for as long as you control ~ and ~ remains tapped.', (R, m, ctx) => { act(R, ctx.line, '{T}', [cmd('arn_steal', { how: 'lgHold', target: 'creature', good: false })]); R.lgMayKeep = true; });
clx('When ~ enters, create ~ Twin, a legendary 3/4 red and green Human Warrior creature token. Exile that token when ~ leaves the battlefield. Sacrifice ~ when that token leaves the battlefield.', R => { R.etb.push(cmd('lg_twin')); R.lgTwinned = true; });
// ---- artifacts ----
clx('{5}, {T}: Prevent all damage that would be dealt to you this turn by attacking creatures without flying.', lg3Act('{5}, {T}', 'lg_carpet'));
clx('{2}, {T}: Target permanent you control becomes the color of your choice.', lg3Act('{2}, {T}', 'lg_tomb', { target: 'perm', filter: 'lg_any', mine: true, good: true }));
clx('Legendary creatures don\'t untap during their controllers\' untap steps.', lgFlag('lgArena'));
clx('When ~ enters, tap all legendary creatures.', R => { R.etb.push(cmd('lg_arenaTap')); });
for (const [c, l] of [['W', 'White'], ['U', 'Blue'], ['B', 'Black'], ['R', 'Red'], ['G', 'Green']]) {
    clx(`{T}, Remove any number of charge counters from ~: Add {${c}}, then add an additional {${c}} for each charge counter removed this way.`, lg3Act('{T}', 'lg_battery', { color: c, manaAbility: true }));
}
clx('As long as you control another creature, prevent all damage that would be dealt to ~ by spells that target it.', lgFlag('lgHorse'));
clx('If an instant or sorcery source would deal 3 or more damage to you, it deals 2 damage to you instead.', lgFlag('lgForethought'));
clx('{5}, Sacrifice ~: Exchange control of target artifact, creature, or land you control and target permanent an opponent controls that shares one of those types with it. If those permanents are exchanged this way, destroy all Auras attached to them.', lg3Act('{5}, Sacrifice ~', 'lg_gauntlets'));
clx('{2}, {T}: Exile the top card of your library face down.', lg3Act('{2}, {T}', 'lg_vault'));
clx('{0}: Sacrifice ~. If you do, discard your hand, then put all cards exiled with ~ into their owner\'s hand.', lg3Act('{0}', 'lg_vaultOpen'));
clx('When ~ leaves the battlefield, put all cards exiled with it into their owner\'s graveyard.', lgFlag('lgVaultBox'));
clx('{2}, {T}: Prevent all damage that would be dealt this turn by target creature you control. That creature gets +0/+X until end of turn, where X is its mana value.', lg3Act('{2}, {T}', 'lg_kry', { target: 'creature', mine: true, good: true }));
clx('{4}, {T}: Put a matrix counter on target creature and that creature gains "Remove a matrix counter from ~: Regenerate ~." Activate only during your upkeep.', lg3Act('{4}, {T}', 'lg_matrix', { target: 'creature', good: true }, a => { a.lgUpkeepOnly = true; }));
clx('Instant and enchantment spells you cast cost {2} less to cast.', lgFlag('lgManaMatrix'));
clx('All Walls able to block ~ do so.', lgFlag('lgWallLure'));
clx('Prevent all combat damage that would be dealt to ~ by Walls.', lgFlag('lgPriest'));
clx('{4}, {T}: For one spell this turn, you may spend mana as though it were mana of any type to pay that spell\'s mana cost.', lg3Act('{4}, {T}', 'lg_star'));
clx('{3}, {T}: The next time a source of your choice would deal damage to you this turn, that damage is dealt to target creature of an opponent\'s choice instead.', lg3Act('{3}, {T}', 'lg_pentacle'));
clx('{3}, {T}: Counter target instant or Aura spell that targets a permanent you control.', lg3Act('{3}, {T}', 'lg_avoid', { target: 'spell', filter: 'any', good: false }));
clx('{0}: ~\'s base toughness becomes equal to 1 plus the power of target creature blocking or blocked by ~.', lg3Act('{0}', 'lg_sentinel', { target: 'perm', filter: 'lg_fighting', good: false }, a => { a.lgFightOnly = true; }));
clx('{4}, {T}: Create a 1/1 colorless Snake artifact creature token. It has "Whenever ~ deals damage to a player, that player gets a poison counter."', lg3Act('{4}, {T}', 'lg_snake'));
clx('Whenever ~ deals damage to a player, that player gets a poison counter.', R => { R.lgVenom = true; });
clx('{T}, Sacrifice ~ and any number of creatures you control: ~ deals X damage to any target, where X is the total power of the creatures sacrificed this way, then exile ~ and those creature cards.', lg3Act('{T}, Sacrifice ~', 'lg_sword', { target: 'any', good: false }, a => { a.lgSword = true; }));
clx('{3}, {T}: Put a hatchling counter on ~.', lg3Act('{3}, {T}', 'lg_hatch'));
clx('Sacrifice ~: Choose one. Activate only if there are two or more hatchling counters on ~.', R => {
    for (const [label, fx] of [['You may put a creature card from your hand onto the battlefield.', lg3Fx('You may put a creature card from your hand onto the battlefield.')], ['Return target creature card from your graveyard to the battlefield.', lg3Fx('Return target creature card from your graveyard to the battlefield.')]]) {
        const a = parseActivated('Sacrifice ~: Draw a card.', R); a.effects = fx; a.text = `Sacrifice ~: ${label}`; a.lgHatch = 2; R.acts.push(a);
    }
});
clx('• You may put a creature card from your hand onto the battlefield.', () => {});
clx('• Return target creature card from your graveyard to the battlefield.', () => {});
clx('At the beginning of your upkeep, put a pin counter on ~.', lgOn('upkeep', 'lg_pin'));
clx('At the beginning of your end step, if ~ is untapped, destroy ~ and it deals damage to you equal to the number of pin counters on it.', lgOn('end', 'lg_dollBite'));
clx('{X}{X}, {T}: ~ deals damage equal to the number of pin counters on it to any target. X is the number of pin counters on ~.', lg3Act('{T}', 'lg_dollStab', { target: 'any', good: false }, a => { a.lgDoll = true; }));
// ---- lands ----
for (const [c, l] of [['W', 'White'], ['U', 'Blue'], ['B', 'Black'], ['R', 'Red'], ['G', 'Green']]) clx(`${l} legendary creatures you control have "bands with other legendary creatures."`, lgFlag('lgBandLand', c));
clx('{T}: Target creature loses all landwalk abilities until end of turn.', lg3Act('{T}', 'lg_noWalk', { target: 'creature', good: false }));
clx('All creatures have "At the beginning of your upkeep, destroy ~ unless you pay {1}."', lgFlag('lgTabernacle'));
clx('{T}: Target creature loses banding and all "bands with other" abilities until end of turn. Activate only during any upkeep step.', lg3Act('{T}', 'lg_noBand', { target: 'creature', good: false }, a => { a.lgAnyUpkeep = true; }));
clx('{T}: Target creature loses first strike or swampwalk until end of turn.', lg3Act('{T}', 'lg_urborg', { target: 'creature', good: false }));
