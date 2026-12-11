// Spellslinger Duels - rules pack: Bloomburrow Commander round 5 (2026-12-11): planeswalkers, attack triggers, expend. Engine: 15zp-blc5.js (CMD ids start with blc_).
// Domri, Anarch of Bolas
clx('+1: Add {R} or {G}. Creature spells you cast this turn can\'t be countered.', R => { R.acts.push({ loyalty: 1, effects: [cmd('blc_domri')], text: '+1: Add {R} or {G}. Creature spells you cast this turn can\'t be countered.', sorcery: true }); });
// Garruk, Cursed Huntsman
clx('−6: You get an emblem with "Creatures you control get +3/+3 and have trample."', R => { R.acts.push({ loyalty: -6, effects: [cmd('blc_emblem', { id: 'garrukHuntsman' })], text: '−6: You get an emblem with "Creatures you control get +3/+3 and have trample."', sorcery: true }); });
// Tamiyo, Field Researcher
clx('+1: Choose up to two target creatures. Until your next turn, whenever either of those creatures deals combat damage, you draw a card.', R => { R.acts.push({ loyalty: 1, effects: [cmd('blc_tamiyoMark')], text: '+1: Choose up to two target creatures. Until your next turn, whenever either of those creatures deals combat damage, you draw a card.', sorcery: true }); });
clx('−7: Draw three cards. You get an emblem with "You may cast spells from your hand without paying their mana costs."', R => { R.acts.push({ loyalty: -7, effects: [{ t: 'draw', n: 3 }, cmd('blc_emblem', { id: 'freeSpells' })], text: '−7: Draw three cards. You get an emblem with "You may cast spells from your hand without paying their mana costs."', sorcery: true }); });
// Rapid Augmenter
clx('Whenever another creature you control with base power 1 enters, it gains haste until end of turn.', R => { R.trig.push({ ev: 'enters', fn: 'blc_augHaste', effects: [cmd('blc_augHaste')] }); });
clx('Whenever another creature you control enters, if it wasn\'t cast, put a +1/+1 counter on ~ and ~ can\'t be blocked this turn.', R => { R.trig.push({ ev: 'enters', fn: 'blc_augNotCast', effects: [cmd('blc_selfCounter'), cmd('blc_selfUnblockable')] }); });
// Rose Room Treasurer
clx('Alliance — Whenever another creature you control enters, create a Treasure token if this is the first or second time this ability has resolved this turn. Otherwise, you may pay {X}. When you do, ~ deals X damage to any target.', R => { R.trig.push({ ev: 'enters', fn: 'blc_otherCreatureMine', effects: [cmd('blc_roseRoom')] }); });
clx('Whenever another creature you control enters, create a Treasure token if this is the first or second time this ability has resolved this turn. Otherwise, you may pay {X}. When you do, ~ deals X damage to any target.', R => { R.trig.push({ ev: 'enters', fn: 'blc_otherCreatureMine', effects: [cmd('blc_roseRoom')] }); });
// Echoing Assault
clx('Whenever you attack a player, choose target nontoken creature that\'s attacking that player. Create a token that\'s a copy of that creature, except it\'s 1/1. The token enters tapped and attacking that player. Sacrifice it at the beginning of the next end step.', R => { R.blcAssault = true; });
// Esika's Chariot
clx('Whenever ~ attacks, create a token that\'s a copy of target token you control.', R => { R.trig.push({ ev: 'attacks', fn: 'blc_selfAttacks', effects: [cmd('blc_copyToken', { target: 'perm', filter: 'blc:myToken', good: true })] }); });
// Grothama, All-Devouring
clx('Other creatures have "Whenever ~ attacks, you may have it fight ~."', R => { R.blcGroth = true; });
clx('When ~ leaves the battlefield, each player draws cards equal to the amount of damage dealt to ~ this turn by sources they controlled.', R => { R.trig.push({ ev: 'leaves', fn: 'blc_selfLeaves', effects: [cmd('blc_grothLeaves')] }); });
// Pyreswipe Hawk
clx('Whenever ~ attacks, it gets +X/+0 until end of turn, where X is the greatest mana value among artifacts you control.', R => { R.trig.push({ ev: 'attacks', fn: 'blc_selfAttacks', effects: [cmd('blc_hawkAttack')] }); });
clx('Whenever you expend 6, gain control of up to one target artifact for as long as you control ~.', R => { R.trig.push({ ev: 'expend', fn: 'blc_expend6', effects: [cmd('blc_hawkSteal')] }); });
