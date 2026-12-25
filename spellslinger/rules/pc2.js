// Spellslinger Duels - rules pack pc2: Commander precon plan, Round 2 (2026-12-16): Call the Spirits (C15), Primal Genesis (C19), Urza's Iron Alliance (BRC).
// Engine: 15zz-pc2.js (CMD ids start with p2_). Line text uses the reader's "~" form; "97" stands for X.

CMD_REWRITES.push(
    [/Choose target artifact creature you control\. For each creature chosen this way, create a token that's a copy of it\./g, '§p2March.'],
    [/Choose (?:each|all) artifacts? creatures? you control\. For each creature chosen this way, create a token that's a copy of it\./g, '§p2MarchAll.']
);
registerRules({
    name: 'pc2',
    effects: [
        [/^§p2March$/, () => ({ t: 'tokenCopy', target: 'perm', filter: 'p0:artCreature', mine: true, good: true })],
        [/^§p2MarchAll$/, () => cmd('p2_marchAll')]
    ],
    triggers: [],
    examples: []
});

// ===== Call the Spirits =====
clx('~ and enchanted creature each get +X/+X, where X is the number of creature cards in all graveyards.', R => { R.cdaSet = { p: 'the number of creature cards in all graveyards', q: 'the number of creature cards in all graveyards' }; R.buff = { p: 0, q: 0, kw: [] }; R.buffPer = { what: 'creature cards in all graveyards', p: 1, q: 1 }; });
clx('As ~ enters, remove all counters from all permanents. ~ enters with a +1/+1 counter on it for each counter removed this way.', R => { R.p2Thief = true; });
clx('Whenever ~ attacks, you may return target artifact, creature, or enchantment card from your graveyard to your hand.', R => { R.trig.push({ ev: 'attacks', fn: 'p1_selfAttacks', effects: [cmd('p2_thrull')] }); });
clx('{3}, {T}, Sacrifice ~: Return all enchantment cards from your graveyard to your hand.', (R, m, ctx) => { act(R, ctx.line, '{3}, {T}, Sacrifice ~', [cmd('p2_chimes')]); });
clx('When a nonblack creature enters, sacrifice ~. If you do, destroy that creature.', R => { R.trig.push({ ev: 'enters', fn: 'p2_nonblackEnters', effects: [cmd('p2_gravePeril')] }); });
clx('Whenever a spell or ability an opponent controls destroys a noncreature permanent you control, you may destroy target permanent that opponent controls.', R => { R.trig.push({ ev: 'p2destroyedByOpp', fn: 'p2_myPermByOpp', effects: [cmd('p2_karmic')] }); });
clx('Artifact and enchantment spells your opponents cast cost {2} more to cast.', R => { R.p2AuraTax = 2; });
clx('When ~ enters, exile all creature cards from target player\'s graveyard, then create a 2/2 black Zombie creature token for each card exiled this way.', R => { R.etb.push(cmd('p2_covenant')); });
clx('Whenever you cast an enchantment spell, you get an experience counter.', R => { R.trig.push({ ev: 'cast', filter: 'types:Enchantment', effects: [cmd('p2_experience')] }); });
clx('{1}{W}{B}: Create a white and black Spirit enchantment creature token. It has "~\'s power and toughness are each equal to the number of experience counters you have."', (R, m, ctx) => { act(R, ctx.line, '{1}{W}{B}', [cmd('p2_daxosSpirit')]); });

// ===== Primal Genesis =====
clx('Sculptures you control can\'t attack or block.', R => { R.p2Artisan = true; });
clx('At the beginning of your end step, create a colorless Sculpture artifact creature token with "~\'s power and toughness are each equal to the number of Sculptures you control."', R => { R.trig.push({ ev: 'end', who: 'your', effects: [cmd('p2_sculpture')] }); });
clx('Whenever ~ attacks, each player who controls the most lands sacrifices two lands of their choice.', R => { R.trig.push({ ev: 'attacks', fn: 'p1_selfAttacks', effects: [cmd('p2_hellion')] }); });
clx('{2}{G}: Exile target creature card from a graveyard, then populate.', (R, m, ctx) => { act(R, ctx.line, '{2}{G}', [cmd('p2_eulogist')]); });
clx('Whenever an opponent attacks with one or more creatures, if ~ is tapped, you may have that opponent gain control of ~ until end of combat. If you do, choose a player or planeswalker that opponent is attacking. ~ is attacking that player or planeswalker.', R => { R.trig.push({ ev: 'attacks', fn: 'p2_oppAttacksTapped', effects: [cmd('p2_tahngarth')] }); });
clx('Whenever ~ attacks, create a token that\'s a copy of another target attacking creature and that\'s tapped and attacking. Exile the token at end of combat.', R => { R.trig.push({ ev: 'attacks', fn: 'p1_selfAttacks', effects: [cmd('p2_flamerush', { target: 'perm', filter: 'attacking creature', notSelf: true, good: true })] }); });
clx('{T}, Sacrifice ~: Target permanent you control gains protection from each of your opponents until end of turn.', (R, m, ctx) => { act(R, ctx.line, '{T}, Sacrifice ~', [cmd('p2_rescuer', { target: 'perm', filter: 'permanent you control', mine: true, good: true })]); });
clx('~ deals 97 damage divided as you choose among any number of target creatures. Whenever a creature dealt damage this way dies this turn, populate.', R => { R.spell = [{ t: 'dmg', n: 97, target: 'creature', div: 99 }, cmd('p2_belligerence')]; });
clx('Populate 97 times.', R => { R.spell = [cmd('p2_flowering', { n: 'X' })]; });
clx('Choose up to two target creatures you don\'t control. For each of those creatures, create a token that\'s a copy of that creature. Those tokens gain haste. Exile them at the beginning of the next end step.', R => { R.spell = [cmd('p2_mirage', { multi: 'p2mirage' })]; });
clx('Create a 3/3 green Beast creature token for each creature put into your graveyard from the battlefield this turn.', R => { R.spell = [cmd('p2_freshMeat')]; });

// ===== Urza's Iron Alliance =====
clx('Artifacts you control have shroud as long as you control three or more artifacts.', R => { R.p2Indomitable = true; });
clx('Whenever an artifact you control is put into a graveyard from the battlefield, target opponent loses life equal to ~\'s power.', R => { R.trig.push({ ev: 'artifactToGy', fn: 'p2_myArtAny', effects: [cmd('p2_marionette')] }); });
clx('When ~ enters, reveal the top two cards of your library. Put one of them into your hand and the other into your graveyard. If you put an artifact card into your hand this way, you gain 3 life.', R => { R.etb.push(cmd('p2_courier')); });
clx('{T}: Add {U}. If you played a land this turn, add {B} instead.', R => { R.mana = { colors: ['U'], n: 1, p2River: true }; });
clx('{2}, {T}: Create a token that\'s a copy of up to one target artifact token you control. Mill two cards.', (R, m, ctx) => { act(R, ctx.line, '{2}, {T}', [cmd('p2_tawnosCopy')]); });
clx('{1}{W}{U}{B}, {T}, Sacrifice two artifact tokens, Exile an artifact or creature card from your graveyard: Create a token that\'s a copy of the exiled card, except it\'s an artifact in addition to its other types. Activate only as a sorcery.', (R, m, ctx) => { act(R, ctx.line, '{1}{W}{U}{B}, {T}', [cmd('p2_tawnosReborn')], a => { a.sorcery = true; a.cost.p2TawnosCost = true; }); });
clx('As long as an artifact creature you control is attacking, prevent all damage that would be dealt to ~.', R => { R.p2Sanwell = true; });
clx('Whenever ~ becomes tapped, exile the top six cards of your library. You may cast a Vehicle or artifact creature spell from among them. Then put the rest on the bottom of your library in a random order.', R => { R.trig.push({ ev: 'tapped', fn: 'p2_selfTapped', effects: [cmd('p2_sanwell')] }); });
clx('Each artifact creature card in your graveyard has encore. Its encore cost is equal to its mana cost.', R => { R.p2WireSurgeons = true; });
clx('{1}, Remove a +1/+1 counter from ~: Put a flying counter on another target creature.', (R, m, ctx) => { act(R, ctx.line, '{1}', [cmd('p2_hexFly', { target: 'creature', notSelf: true, good: true })], a => { a.cost.removeCounter = 1; }); });
clx('{1}, Remove a counter from another creature you control: Put a +1/+1 counter on ~.', (R, m, ctx) => { act(R, ctx.line, '{1}', [cmd('p2_hexGrow')], a => { a.cost.p2RemoveOther = true; }); });
clx('{W}, {T}: Look at the top card of your library, then exile it face down.', (R, m, ctx) => { act(R, ctx.line, '{W}, {T}', [cmd('p2_boxExile')]); });
clx('{T}: Until end of turn, you may play cards you own exiled with ~.', (R, m, ctx) => { act(R, ctx.line, '{T}', [cmd('p2_boxPlay')]); });
clx('Whenever one or more artifact creatures you control die, draw a card. This ability triggers only once each turn.', R => { R.trig.push({ ev: 'dies', fn: 'p2_myArtCreatureDies', once: 'thopterShop', effects: [{ t: 'draw', n: 1 }] }); });
