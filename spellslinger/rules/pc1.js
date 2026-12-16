// Spellslinger Duels - rules pack pc1: Commander precon plan, Round 1 (2026-12-16): the Tier A decks. Engine: 15zz-pc1.js (CMD ids start with p1_).
// Decks: Token Triumph (SCD), Exquisite Invention (C18), Lorehold Legacies (C21), Witherbloom Witchcraft (C21), Draconic Destruction (SCD).
// Line text uses the reader's "~" form; "97" stands for X in spell lines.

CMD_REWRITES.push([/Return up to one target artifact card, up to one target enchantment card, up to one target instant card, up to one target sorcery card, and up to one target planeswalker card from your graveyard to your hand\./g, '§p1Recon.']);
registerRules({
    name: 'pc1',
    effects: [
        // Reconstruct History: up to one target of each of five kinds, from your graveyard
        [/^§p1Recon$/, () => cmd('p1_reconstruct', { multi: 'p1recon' })]
    ],
    triggers: [],
    examples: []
});

// ===== Token Triumph =====
clx('−8: Create X 2/2 white Cat creature tokens, where X is your life total.', (R, m, ctx) => { R.acts.push({ loyalty: -8, effects: [cmd('p1_cats')], text: ctx.line, sorcery: true }); });
clx('Destroy all creatures with toughness 4 or greater.', R => { R.spell = [cmd('p1_bust')]; });
clx('You gain X life and draw X cards, where X is the number of creatures you control. Creatures you control get +1/+1 until end of turn.', R => { R.spell = [cmd('p1_camaraderie')]; });
clx('Whenever enchanted player is attacked, untap all nonland permanents you control. Each opponent attacking that player untaps all nonland permanents they control.', R => { R.etb.push(cmd('sx_enchantChoose', { curse: true })); R.p1Bounty = true; });
clx('Tap four untapped creatures you control: Destroy target artifact or enchantment.', (R, m, ctx) => { act(R, ctx.line, '{0}', [{ t: 'destroy', target: 'perm', filter: 'artifact or enchantment' }], a => { a.cost.dcTapN = { n: 4, sub: 'Creature' }; }); });
clx('Whenever you attack with three or more creatures, draw a card.', R => { R.trig.push({ ev: 'attacks', fn: 'p1_atk3', effects: [{ t: 'draw', n: 1 }] }); });
clx('When ~ enters, draw a card for each opponent who controls fewer creatures than you.', R => { R.etb.push(cmd('p1_voice')); });

// ===== Exquisite Invention =====
clx('{1}{R}: ~ gets +X/+0 until end of turn, where X is the number of artifacts you control.', (R, m, ctx) => { act(R, ctx.line, '{1}{R}', [cmd('p1_igniter')]); });
clx('When ~ enters, put target card from a graveyard on the bottom of its owner\'s library.', R => { R.etb.push(cmd('p1_vessel')); });
clx('{U}{R}, {T}: Copy target activated or triggered ability you control from an artifact source. You may choose new targets for the copy.', (R, m, ctx) => { act(R, ctx.line, '{U}{R}, {T}', [cmd('fr_echo', { target: 'p1_myArtifactAbility' })]); });
clx('When you cast ~, copy it for each time you\'ve cast your commander from the command zone this game. You may choose new targets for the copies.', R => { R.castTrig = [cmd('p1_echoStorm')]; });
clx('Whenever ~ attacks, if you control three or more artifacts, creatures your opponents control lose all abilities and have base power and toughness 1/1 until end of turn.', R => { R.trig.push({ ev: 'attacks', fn: 'p1_selfAttacks', cond: 'you control three or more artifacts', effects: [cmd('p1_humiliator')] }); });
clx('Reveal the top 97 cards of your library. You may put any number of artifact cards with mana value 97 or less from among them onto the battlefield. Then put all cards revealed this way that weren\'t put onto the battlefield into your graveyard.', R => { R.spell = [cmd('p1_directive', { n: 'X' })]; });
clx('Whenever ~ deals combat damage to a player, that player creates that many 1/1 red Survivor creature tokens.', R => { R.trig.push({ ev: 'hitPlayer', effects: [cmd('p1_varchildHit')] }); });
clx('Survivors your opponents control can\'t block, and they can\'t attack you or planeswalkers you control.', R => { R.p1Varchild = true; });
clx('When ~ leaves the battlefield, gain control of all Survivors.', R => { R.trig.push({ ev: 'leaves', fn: 'p1_selfLeaves', effects: [cmd('p1_varchildLeave')] }); });
clx('Whenever ~ deals combat damage to a player, you may cast your commander from the command zone without paying its mana cost.', R => { R.trig.push({ ev: 'hitPlayer', effects: [cmd('p1_golem')] }); });

// ===== Lorehold Legacies =====
clx('Prevent all combat damage that would be dealt to attacking artifact creatures you control.', R => { R.p1Losheel = true; });
clx('Whenever one or more artifact creatures you control enter, draw a card. This ability triggers only once each turn.', R => { R.trig.push({ ev: 'enters', fn: 'p1_myArtCreature', once: 'losheel', effects: [{ t: 'draw', n: 1 }] }); });
clx('{3}{R}: Destroy target artifact. ~ gets +X/+0 until end of turn, where X is that artifact\'s mana value.', (R, m, ctx) => { act(R, ctx.line, '{3}{R}', [cmd('p1_hoard', { target: 'perm', filter: 'artifact' })]); });
clx('Whenever ~ dies or another artifact you control is put into a graveyard from the battlefield, return to your hand target artifact card in your graveyard with lesser mana value.', R => {
    R.trig.push({ ev: 'dies', fn: 'selfDies', effects: [cmd('p1_trawler')] });
    R.trig.push({ ev: 'artifactToGy', fn: 'p1_otherArtMine', effects: [cmd('p1_trawler')] });
});
clx('You may cast ~ as though it had flash if you pay {2} more to cast it.', R => { R.p1FlashTax = 2; });
clx('Whenever an ability of equipped creature is activated, if it isn\'t a mana ability, you may pay {1}. If you do, copy that ability. You may choose new targets for the copy.', R => { R.trig.push({ ev: 'abilityActivated', fn: 'p1_hostActivated', effects: [cmd('p1_bracers')] }); });
clx('{X}, {T}, Exile an artifact card with mana value X from your graveyard: Create two tokens that are copies of the exiled card. Activate only as a sorcery.', (R, m, ctx) => { const a = parseActivated('{X}, {T}: Draw X cards.', R); a.effects = [cmd('p1_osgir')]; a.text = ctx.line; a.sorcery = true; a.cost.p1ExileArtX = true; R.acts.push(a); });

// ===== Witherbloom Witchcraft =====
clx('{1}{B}, {T}: Rather than pay the mana cost of the next spell you cast this turn, you may pay life equal to that spell\'s mana value.', (R, m, ctx) => { act(R, ctx.line, '{1}{B}, {T}', [cmd('p1_bloodcaster')]); });
clx('Creature spells you cast cost {X} less to cast, where X is the amount of life you gained this turn.', R => { R.p1LifeCut = 'creature'; });
clx('~ costs {X} less to cast, where X is the amount of life you gained this turn.', R => { R.p1LifeCut = 'self'; });
clx('At the beginning of your end step, if you gained life this turn, you may cast ~ from your graveyard.', R => { (R.gyTrig = R.gyTrig || []).push({ ev: 'end', who: 'your', fn: 'p1_gainedAny', effects: [cmd('p1_trudge')] }); });
clx('When ~ enters, create a number of Food tokens equal to the number of opponents you have.', R => { R.etb.push(cmd('p1_troll')); });
clx('{1}{G}, Sacrifice another nonland permanent: ~ gets +2/+2 until end of turn.', (R, m, ctx) => { act(R, ctx.line, '{1}{G}', [cmd('p1_selfPump', { p: 2, q: 2 })], a => { a.cost.sacPerm = 'another nonland permanent'; }); });
clx('At the beginning of your end step, if you gained 3 or more life this turn, return ~ from your graveyard to the battlefield tapped.', R => { (R.gyTrig = R.gyTrig || []).push({ ev: 'end', who: 'your', fn: 'p1_gained3', effects: [cmd('p1_ghoul')] }); });
clx('For each permanent type, return up to one card of that type from your graveyard to the battlefield. You lose 3 life for each card returned this way. Exile ~.', R => { R.spell = [cmd('p1_revival'), { t: 'exileSelf' }]; });
clx('Destroy all creatures. Each player loses life equal to the number of creatures they controlled that were destroyed this way.', R => { R.spell = [cmd('p1_tempest')]; });
clx('Destroy two target nonblack creatures. You lose 5 life.', R => { R.spell = [cmd('p1_spite', { multi: 'p1spite' })]; R.p1Need = 'p1spite'; });
clx('{2}, {T}: Reveal the top card of your library. If it\'s a creature card, create a 1/1 green Saproling creature token. If it\'s a land card, put that card onto the battlefield under your control. If it\'s a noncreature, nonland card, you gain 2 life.', (R, m, ctx) => { act(R, ctx.line, '{2}, {T}', [cmd('p1_satchel')]); });

// ===== Draconic Destruction =====
clx('Boast abilities you activate cost {1} less to activate for each Dragon you control.', R => { R.p1Boast = true; });
clx('Whenever ~ deals combat damage to a player, exile that many cards from the top of your library. Until end of turn, you may cast spells from among those exiled cards.', R => { R.trig.push({ ev: 'hitPlayer', effects: [cmd('p1_pillager')] }); });
clx('Whenever ~ deals combat damage to a player, you may have it deal that much damage to target creature that player controls.', R => { R.trig.push({ ev: 'hitPlayer', effects: [cmd('p1_mordant')] }); });
clx('+1: Until end of turn, ~ becomes a legendary 4/4 red Dragon creature with flying, indestructible, and haste.', (R, m, ctx) => { R.acts.push({ loyalty: 1, effects: [cmd('p1_sarkhanDragon')], text: ctx.line, sorcery: true }); });
clx('−6: You get an emblem with "At the beginning of your draw step, draw two additional cards" and "At the beginning of your end step, discard your hand."', (R, m, ctx) => { R.acts.push({ loyalty: -6, effects: [cmd('p1_sarkhanEmblem')], text: ctx.line, sorcery: true }); });
clx('When ~ enters, it deals 1 damage to each creature with flying your opponents control. Tap those creatures.', R => { R.etb.push(cmd('p1_thundermaw')); });
clx('Whenever a creature you control fights, put two +1/+1 counters on it at the beginning of the next end step.', R => { R.trig.push({ ev: 'fights', fn: 'p1_myFight', effects: [cmd('p1_foeRazer')] }); });
clx('Until end of turn, target creature gets +3/+3 and gains trample and "Whenever ~ deals combat damage to a player, draw that many cards."', R => { R.spell = [cmd('p1_prowess', { target: 'creature', good: true })]; });
clx('~ deals 3 damage to any target. If a creature is dealt damage this way, it gets +5/+0 until end of turn.', R => { R.spell = [{ t: 'dmg', n: 3, target: 'any' }, cmd('p1_provokeBoost')]; });
clx('When ~ enters, target player shuffles any number of target cards from their graveyard into their library.', R => { R.etb.push(cmd('p1_loaming')); });
clx('Whenever ~ attacks, add {R}{R}{R}{G}{G}{G}. Until end of turn, you don\'t lose this mana as steps and phases end.', R => { R.trig.push({ ev: 'attacks', fn: 'p1_selfAttacks', effects: [cmd('p1_ventmaw')] }); });
