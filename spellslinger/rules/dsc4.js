// Spellslinger Duels - rules pack: Duskmourn Commander round 4 (2026-12-11). Engine: 15zs-dsc4.js (CMD ids start with ds_).
clx('Other enchantment creatures you control have flying.', R => { R.dsEnchFly = true; });
clx('Whenever ~ or another enchantment you control enters and whenever you fully unlock a Room, tap up to one target creature and put a stun counter on it.', R => {
    R.trig.push({ ev: 'enters', fn: 'ds_enchEnters', effects: [cmd('ds_stunTap')] });
    R.trig.push({ ev: 'fullyUnlock', fn: 'ds_myUnlock', effects: [cmd('ds_stunTap')] });
});
clx('Stun counters can\'t be removed from permanents your opponents control.', R => { R.dsStunLock = true; });
clx('As an additional cost to cast ~, sacrifice a creature or enchantment.', R => { R.addCost = { sac: 'creature or enchantment' }; });
clx('When ~ enters, each opponent sacrifices a nontoken enchantment of their choice, then sacrifices a nontoken creature of their choice.', R => { R.etb.push(cmd('ds_mutilator')); });
clx('As long as you control your commander, ~ gets +2/+2 and other creatures you control get +2/+2 and have trample.', R => { R.dsBaloth = true; });
clx('Creatures with flying can\'t attack you or planeswalkers you control.', R => { R.dsNoFlyers = true; });
clx('Whenever a nontoken creature dies, you lose 1 life and create a Treasure token.', R => { R.trig.push({ ev: 'creatureDies', fn: 'ds_nontokenDies', effects: [cmd('ds_lifeInsurance')] }); });
clx('Whenever ~ attacks, blocks, or becomes the target of a spell, it deals damage equal to its power to each opponent.', R => {
    R.trig.push({ ev: 'attacks', fn: 'blc_selfAttacks', effects: [cmd('ds_skitterspike')] });
    R.trig.push({ ev: 'blocks', fn: 'ds_selfBlocks', effects: [cmd('ds_skitterspike')] });
    R.trig.push({ ev: 'targeted', fn: 'ds_targetedBySpell', effects: [cmd('ds_skitterspike')] });
});
clx('Whenever ~ deals combat damage to an opponent, it deals that much damage to each other opponent.', R => { R.trig.push({ ev: 'hitPlayer', fn: 'ds_selfHitsOpp', effects: [cmd('ds_omnivore')] }); });
clx('Creatures you control have "{T}: Add {G}."', R => { R.dsCreatureMana = true; });
clx('Whenever equipped creature dies, you may pay X life, where X is its power. If you do, draw X cards.', R => { R.trig.push({ ev: 'dies', fn: 'hostDies', effects: [cmd('ds_maskPay')] }); });
clx('Whenever another nontoken creature you control dies, you may exile it. If you do, create a token that\'s a copy of that creature, except it\'s 1/1 and it\'s a Nightmare in addition to its other types.', R => { R.trig.push({ ev: 'creatureDies', fn: 'ds_myOtherNontokenDies', effects: [cmd('ds_nightmareShepherd')] }); });
