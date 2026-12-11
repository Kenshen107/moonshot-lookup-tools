// Spellslinger Duels - rules pack: Bloomburrow Commander round 3 (2026-12-11): gifts and their cards. Engine: 15zp-blc3.js (CMD ids start with blc_).
// Gift kinds (the opponent chosen when the gift is promised receives it): card, Treasure, Food, tapped Fish, Octopus, extra turn.
clx('Gift an extra turn', R => { R.gift = 'extraTurn'; });
clx('Gift a Treasure', R => { R.gift = 'treasure'; });
clx('Gift a Food', R => { R.gift = 'food'; });
clx('Gift a tapped Fish', R => { R.gift = 'fish'; });
clx('Gift an Octopus', (R, m, ctx) => { R.gift = 'octopus'; if (!/\b(Instant|Sorcery)\b/.test(ctx.card.type)) R.etb.push(cmd('blc_giftEtb')); });
// Jolly Gerbils
clx('Whenever you give a gift, draw a card.', R => { R.trig.push({ ev: 'giftGiven', fn: 'blc_myGift', effects: [{ t: 'draw', n: 1 }] }); });
// Wear Down, Peerless Recycling, Long River's Pull
clx('Destroy target artifact or enchantment. If the gift was promised, instead destroy two target artifacts and/or enchantments.', R => { R.spell = [cmd('blc_wearDown')]; });
clx('Return target permanent card from your graveyard to your hand. If the gift was promised, instead return two target permanent cards from your graveyard to your hand.', R => { R.spell = [cmd('blc_recycle')]; });
clx('Counter target creature spell. If the gift was promised, instead counter target spell.', R => { R.spell = [cmd('blc_gift'), { t: 'counter', target: 'spell', filter: 'creature' }]; R.giftEffects = [cmd('blc_gift'), { t: 'counter', target: 'spell', filter: 'any' }]; });
// Perch Protection
clx('Create four 2/2 blue Bird creature tokens with flying. If the gift was promised, all permanents you control phase out, and until your next turn, your life total can\'t change and you gain protection from everything.', R => { R.spell = [cmd('blc_perch')]; });
// Octomancer
clx('At the beginning of each end step, create a token that\'s a copy of target creature token that entered the battlefield this turn.', R => { R.trig.push({ ev: 'end', who: 'each', effects: [cmd('blc_octoCopy', { target: 'perm', filter: 'blc:tokenEntered', good: true })] }); });
// Windgrace's Judgment (round 1 chose its targets as it resolved; they are chosen as it is cast)
clx('For any number of opponents, destroy target nonland permanent that player controls.', R => { R.spell = [cmd('blc_judgment')]; });
// Kodama of the East Tree
clx('Whenever another permanent you control enters, if it wasn\'t put onto the battlefield with this ability, you may put a permanent card with equal or lesser mana value from your hand onto the battlefield.', R => { R.trig.push({ ev: 'enters', fn: 'blc_kodamaEnters', effects: [cmd('blc_kodama')] }); });
