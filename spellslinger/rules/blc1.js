// Spellslinger Duels - rules pack: Bloomburrow Commander round 1 (2026-12-11, owner: "build bloomburrow first then build all the rest").
// Wordings only; engine pieces are in 15zp-blc1.js (CMD ids start with blc_). Line text uses the reader's "~" form.
// Damage is turned into cards
clx('Whenever ~ is dealt damage, draw that many cards.', R => { R.trig.push({ ev: 'dealtDamage', fn: 'blc_self', effects: [cmd('blc_drawDmg')] }); });
// Sacrifice payoffs
clx('Whenever you sacrifice an artifact, put a +1/+1 counter on ~ and you gain 1 life.', R => { R.trig.push({ ev: 'sacrificed', fn: 'blc_sacArtifact', effects: [cmd('blc_selfCounter'), { t: 'gain', n: 1 }] }); });
clx('Whenever you sacrifice an artifact or creature, put a +1/+1 counter on ~.', R => { R.trig.push({ ev: 'sacrificed', fn: 'blc_sacArtOrCreature', effects: [cmd('blc_selfCounter')] }); });
// Ogre Slumlord
clx('Whenever another nontoken creature dies, you may create a 1/1 black Rat creature token.', R => { R.trig.push({ ev: 'creatureDies', fn: 'blc_otherNontokenDies', effects: [{ t: 'token', n: 1, p: 1, q: 1, name: 'black Rat', kw: [], may: true }] }); });
// Nested Shambler
clx('When ~ dies, create X tapped 1/1 green Squirrel creature tokens, where X is ~\'s power.', R => { R.trig.push({ ev: 'dies', fn: 'blc_self', effects: [cmd('blc_shambler')] }); });
// Chittering Witch
clx('When ~ enters, create a number of 1/1 black Rat creature tokens equal to the number of opponents you have.', R => { R.etb.push(cmd('blc_witch')); });
// Honored Dreyleader
clx('When ~ enters, put a +1/+1 counter on it for each other Squirrel and/or Food you control.', R => { R.etb.push(cmd('blc_dreyleader')); });
clx('Whenever another Squirrel or Food you control enters, put a +1/+1 counter on ~.', R => { R.trig.push({ ev: 'enters', fn: 'blc_squirrelFoodEnters', effects: [cmd('blc_selfCounter')] }); });
// Boss's Chauffeur
clx('~ enters with a number of +1/+1 counters on it equal to one plus the number of other creatures you control.', R => { R.etb.push(cmd('blc_chauffeur')); });
// Skyfisher Spider
clx('When ~ dies, you may gain 1 life for each creature card in your graveyard. If you do, exile ~ from your graveyard.', R => { R.trig.push({ ev: 'dies', fn: 'blc_self', effects: [cmd('blc_skyfisher')] }); });
// Murmuration
clx('At the beginning of your end step, for each spell you\'ve cast this turn, create a 1/2 blue Bird creature token with flying named Storm Crow.', R => { R.trig.push({ ev: 'end', who: 'your', effects: [cmd('blc_murmuration')] }); });
// Ghirapur Orrery
clx('At the beginning of each player\'s upkeep, if that player has no cards in hand, that player draws three cards.', R => { R.trig.push({ ev: 'upkeep', who: 'each', effects: [cmd('blc_orrery')] }); });
// Expend (the mana you spend on spells this turn)
clx('Whenever you expend 4, ~ deals 2 damage to each opponent.', R => { R.trig.push({ ev: 'expend', fn: 'blc_expend4', effects: [{ t: 'dmgOpp', n: 2 }] }); });
clx('Whenever you expend 4, put a +1/+1 counter on ~.', R => { R.trig.push({ ev: 'expend', fn: 'blc_expend4', effects: [cmd('blc_selfCounter')] }); });
clx('Whenever you expend 8, return up to one target permanent card from your graveyard to your hand.', R => { R.trig.push({ ev: 'expend', fn: 'blc_expend8', effects: [cmd('blc_scoutReturn')] }); });
// Spells
clx('~ deals 6 damage to each untapped creature.', R => { R.spell = [cmd('blc_cinders')]; });
clx('Destroy target nonland permanent and all other permanents with the same name as that permanent.', R => { R.spell = [cmd('blc_pulse', { target: 'perm', filter: 'nonland permanent', good: false })]; });
clx('For any number of opponents, destroy target nonland permanent that player controls.', R => { R.spell = [cmd('blc_judgment')]; });
clx('Mill four cards. You may put a permanent card from among the cards milled this way into your hand. If you control a Squirrel or returned a Squirrel card to your hand this way, create a Food token.', R => { R.spell = [cmd('blc_cacheGrab')]; });
clx('Create two 1/1 green Squirrel creature tokens. Then each creature that isn\'t an Insect, Rat, Spider, or Squirrel gets -1/-1 until end of turn for each creature you control that\'s an Insect, Rat, Spider, or Squirrel.', R => { R.spell = [cmd('blc_massacre')]; });
CMD_REWRITES.push([/Choose an opponent\. You and that player each draw three cards\./g, '§blcOfferDraw.']);
CMD_REWRITES.push([/Choose an opponent\. Untap all nonland permanents you control and all nonland permanents that player controls\./g, '§blcOfferUntap.']);
registerRules({
    name: 'blc1',
    effects: [
        [/^§blcOfferDraw$/, () => cmd('blc_offerDraw')],
        [/^§blcOfferUntap$/, () => cmd('blc_offerUntap')]
    ],
    triggers: [],
    lines: []
});
