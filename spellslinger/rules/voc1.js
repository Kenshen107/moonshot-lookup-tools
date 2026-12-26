// Spellslinger Duels - rules pack voc1 (2026-12-26): Innistrad: Crimson Vow Commander, Spirit Squadron and Vampiric Bloodline (VOC). Engine: 15zz-voc1.js (CMD ids start with vc_).
// Line text uses the reader's "~" form; "97" stands for X.
const vcAct = (R, line, cost, effects, patch) => act(R, line, cost, effects, patch);

// ===== Spirits =====
clx('Affinity for Spirits', R => { R.affinityOf = 'Spirit'; });
clx('Whenever ~ or another nontoken Spirit you control dies or deals combat damage to a player, create a 1/1 white Spirit creature token with flying.', R => { R.trig.push({ ev: 'dies', fn: 'vc_nontokSpiritDies', effects: [cmd('vc_spirit')] }, { ev: 'hitPlayer', fn: 'vc_nontokSpiritHit', effects: [cmd('vc_spirit')] }); });
clx('+1: Until end of turn, whenever a creature you control deals combat damage to a player, put a loyalty counter on ~.', (R, m, ctx) => { R.acts.push({ loyalty: 1, effects: [cmd('vc_dovin')], text: ctx.line, sorcery: true }); });
clx('Whenever a creature an opponent controls becomes tapped, if it isn\'t being declared as an attacker, put a +1/+1 counter on ~.', R => { R.vcTapWatch = true; R.trig.push({ ev: 'vcTapped', fn: 'vc_oppTapped', effects: [cmd('vc_counter')] }); });
clx('Whenever a creature an opponent controls becomes tapped, if it isn\'t being declared as an attacker, you may draw a card.', R => { R.vcTapWatch = true; R.trig.push({ ev: 'vcTapped', fn: 'vc_oppTapped', effects: [cmd('vc_circleDraw')] }); });
clx('Other Spirits you control have melee.', R => { R.trig.push({ ev: 'attacks', fn: 'vc_otherSpiritAttacks', effects: [cmd('vc_melee')] }); });
clx('Prevent all noncombat damage that would be dealt to Spirits you control.', R => { R.vcSpiritShield = true; });
clx('At the beginning of your end step, create X 1/1 white Spirit creature tokens with flying, where X is the number of opponents who control more lands than you.', R => { R.trig.push({ ev: 'end', who: 'your', effects: [cmd('vc_priest')] }); });
clx('When ~ enters, you may cast an instant or sorcery spell with mana value less than or equal to the number of Spirits you control from a graveyard without paying its mana cost. If that spell would be put into a graveyard, exile it instead.', R => { R.etb.push(cmd('vc_arcanist')); });
clx('When ~ leaves the battlefield, choose an opponent who controls more lands than you. Search your library for a number of Plains cards equal to the difference, reveal those cards, put one of them onto the battlefield tapped and the rest into your hand, then shuffle.', R => { R.trig.push({ ev: 'leaves', fn: 'vc_selfLeaves', effects: [cmd('vc_boreas')] }); });
clx('~ enters with X +1/+1 counters on it, where X is the number of other creatures on the battlefield.', R => { R.etbCountersPer = 'vc_otherCreatures'; });
clx('When ~ enters, target Spirit gains hexproof until end of turn.', R => { R.etb.push(cmd('vc_hexSpirit', { target: 'perm', filter: 'Spirit', good: true })); });
clx('You may cast Spirit spells as though they had flash.', R => { R.flashSpec = { spec: { type: 'Spirit' } }; });
clx('Whenever you cast a creature spell during an opponent\'s turn, tap up to one target creature.', R => { R.trig.push({ ev: 'cast', who: 'any', fn: 'vc_creatureSpellOppTurn', effects: [cmd('vc_tapOne', { target: 'perm', filter: 'creature', optional: true, good: false })] }); });
clx('Tap two untapped Spirits you control: Tap target creature you don\'t control.', (R, m, ctx) => { vcAct(R, ctx.line, '{0}', [cmd('vc_tapOne', { target: 'perm', filter: 'creature', theirs: true, good: false })], a => { a.cost.tapOtherN = 2; a.cost.tapOtherType = 'Spirit'; a.cost.tapOtherIncl = true; }); });
clx('When ~ enters, starting with you, each player votes for an artifact, creature, or enchantment card in your graveyard. Return each card with the most votes or tied for most votes to your hand.', R => { R.etb.push(cmd('vc_squire')); });
clx('{1}{U}: Return target Spirit you control to its owner\'s hand.', (R, m, ctx) => { vcAct(R, ctx.line, '{1}{U}', [cmd('vc_bounceSpirit', { target: 'perm', filter: 'Spirit', mine: true, good: true })]); });
clx('Whenever ~ or another Spirit you control enters, tap target creature an opponent controls.', R => { R.trig.push({ ev: 'enters', fn: 'vc_selfOrSpiritEnters', effects: [cmd('vc_tapOne', { target: 'perm', filter: 'creature', theirs: true, good: false })] }); });
clx('Whenever you cast a Spirit or Arcane spell, you may draw a card.', R => { R.trig.push({ ev: 'cast', fn: 'vc_spiritArcaneCast', effects: [cmd('vc_circleDraw')] }); });
clx('Each player reveals the top card of their library. For each creature card revealed this way, create a token that\'s a copy of that card, except it\'s 1/1, it\'s a Spirit in addition to its other types, and it has flying. If no creature cards were revealed this way, return ~ to its owner\'s hand.', R => { R.spell = [cmd('vc_imitation')]; });
clx('If there are seven or more cards in your graveyard, instead destroy all creatures, then create two 1/1 white Spirit creature tokens with flying. Creatures destroyed this way can\'t be regenerated.', R => { R.spell = [cmd('vc_kirtar')]; });
clx('Return all nonland permanents to their owners\' hands. If you return four or more nontoken permanents you control this way, you may put a permanent card from your hand onto the battlefield.', R => { R.spell = [cmd('vc_flood')]; });
clx('Choose up to three target permanent cards in graveyards that were put there from the battlefield this turn. Return them to the battlefield tapped under their owners\' control. You draw a card for each opponent who controls one or more of those permanents.', R => { R.spell = [cmd('vc_salvation')]; });
clx('When a creature you control dies, sacrifice ~. If you do, create four 1/1 colorless Spirit creature tokens.', R => { R.trig.push({ ev: 'dies', fn: 'vc_myCreatureDies', effects: [cmd('vc_bunrei')] }); });
clx('Whenever a nontoken creature is put into your graveyard from the battlefield, create a 1/1 white Spirit creature token with flying.', R => { R.trig.push({ ev: 'dies', fn: 'vc_myNontokenDies', effects: [cmd('vc_spirit')] }); });

// ===== Vampires =====
clx('At the beginning of your end step, create a Blood token for each player who lost life this turn.', R => { R.trig.push({ ev: 'end', who: 'your', effects: [cmd('vc_strefanEnd')] }); });
clx('Whenever ~ attacks, you may sacrifice two Blood tokens. If you do, you may put a Vampire card from your hand onto the battlefield tapped and attacking. It gains indestructible until end of turn.', R => { R.trig.push({ ev: 'attacks', fn: 'vc_selfAttacks', effects: [cmd('vc_strefanAtk')] }); });
clx('When ~ enters, each opponent sacrifices a creature with the greatest power among creatures they control. You gain life equal to the greatest power among creatures sacrificed this way.', R => { R.etb.push(cmd('vc_archfiend')); });
clx('Madness\u2014{2}{B}, Pay 8 life.', R => { R.madness = parseCost('{2}{B}'); R.vcMadLife = 8; });
clx('Whenever ~ or another Vampire you control enters, ~ fights up to one target creature an opponent controls.', R => { R.trig.push({ ev: 'enters', fn: 'vc_selfOrVampireEnters', effects: [{ t: 'fight', target: 'creature', self: true, theirs: true, optional: true }] }); });
clx('When ~ enters, destroy up to X target artifacts without mana abilities, where X is the number of Vampires you control.', R => { R.etb.push(cmd('vc_arsonist')); });
clx('Whenever ~ or another nontoken Vampire you control dies, create a Treasure token.', R => { R.trig.push({ ev: 'dies', fn: 'vc_nontokVampireDies', effects: [{ t: 'artToken', n: 1, kind: 'treasure' }] }); });
clx('{4}{B}{B}: Exile target creature and put a +1/+1 counter on this creature.', (R, m, ctx) => { vcAct(R, ctx.line, '{4}{B}{B}', [cmd('vc_impostor', { target: 'perm', filter: 'creature', good: false })]); });
clx('~ has all activated abilities of all creature cards exiled with it.', R => { R.vcImpostor = true; });
clx('Whenever ~ attacks, discard your hand, then draw three cards.', R => { R.trig.push({ ev: 'attacks', fn: 'vc_selfAttacks', effects: [cmd('vc_ravager')] }); });
clx('At the beginning of each player\'s end step, ~ deals 4 damage to that player unless they control a commander.', R => { R.trig.push({ ev: 'end', who: 'each', effects: [cmd('vc_honorGuard')] }); });
clx('Each Vampire creature card you own that isn\'t on the battlefield has madness. The madness cost is equal to its mana cost.', R => { R.vcGorger = true; });
clx('{T}, Sacrifice ~: Target creature gets -X/-X until end of turn, where X is twice the number of Blood tokens you control. Activate only as a sorcery.', (R, m, ctx) => { vcAct(R, ctx.line, '{T}', [cmd('vc_harvester', { target: 'perm', filter: 'creature', good: false })], a => { a.cost.sacSelf = true; a.sorcery = true; }); });
clx('Each player may discard their hand and draw cards equal to the greatest mana value of a commander they own on the battlefield or in the command zone.', R => { R.spell = [cmd('vc_grandeur')]; });
clx('Choose three target creature cards in your graveyard. Return two of them at random to the battlefield and put the other on the bottom of your library.', R => { R.vcNeed3 = true; R.spell = [cmd('vc_waltz')]; });
clx('~ deals 2 damage divided as you choose among any number of targets. If ~\'s madness cost was paid, it deals X damage divided as you choose among those permanents and/or players instead.', R => { R.spell = [cmd('vc_judgment')]; });
cl(/^Choose one \u2014$/, (R, m, ctx) => {
    const b = [1, 2].map(k => String(ctx.lines[ctx.li + k] || '').replace(/^\u2022\s*/, ''));
    if (b[0] === 'Gain control of all creatures with power 4 or greater until end of turn. Untap those creatures. They gain haste until end of turn.' && b[1] === 'Gain control of all creatures with power 3 or less until end of turn. Untap those creatures. They gain haste until end of turn.') {
        R.modes = [[cmd('vc_mobBig')], [cmd('vc_mobSmall')]]; R.modeN = { min: 1, max: 1 }; ctx.li += 2; return true;
    }
    return false;
});
clx('Target creature gets -3/-3 until end of turn. You may tap any number of untapped Vampire creatures you control. If you do, put a +1/+1 counter on each of those Vampires.', R => { R.spell = [cmd('vc_urge', { target: 'perm', filter: 'creature', good: false })]; });
clx('When ~ enters, create a Blood token for each opponent you have.', R => { R.etb.push(cmd('vc_bloodPerOpp')); });
clx('Blood tokens you control are Equipment in addition to their other types and have "Equipped creature gets +2/+0" and equip {2}.', R => { R.vcBloodEquip = true; });
clx('Whenever a nontoken creature you control of the chosen type enters, create a token that\'s a copy of that creature. That token gains haste. Exile it at the beginning of the next end step.', R => { R.trig.push({ ev: 'enters', fn: 'vc_echoEnters', effects: [cmd('vc_echo')] }); });
