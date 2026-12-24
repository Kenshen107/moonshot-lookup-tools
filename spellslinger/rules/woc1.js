// Spellslinger Duels - rules pack woc1 (2026-12-24): Wilds of Eldraine Commander decks (WOC): Fae Dominion and Virtue and Valor. Engine: 15zz-woc1.js (CMD ids start with wc_).
const wcAct = (R, line, costText, effects, patch) => { const a = parseActivated(`${costText}: Draw a card.`, R); a.effects = effects; a.text = line; if (patch) patch(a); R.acts.push(a); return a; };
// ===== Fae Dominion =====
clx('Whenever you cast your first spell during each opponent\'s turn, create a 1/1 black Faerie Rogue creature token with flying.', R => { R.trig.push({ ev: 'cast', who: 'you', filter: 'any', fn: 'wc_firstOppTurnSpell', effects: [cmd('wc_faerieTok')] }); });
clx('Whenever one or more Faeries you control deal combat damage to a player, goad target creature that player controls.', R => { R.trig.push({ ev: 'hitPlayer', fn: 'wc_faeHit', effects: [cmd('wc_alelaGoad')] }); });
clx('Whenever you cast a Faerie or Wizard permanent spell, copy it.', R => { R.trig.push({ ev: 'cast', who: 'you', filter: 'any', fn: 'wc_castFaeWizPerm', effects: [cmd('wc_archmage')] }); });
clx('You may have ~ enter as a copy of a creature an opponent controls, except it\'s a Faerie Shapeshifter in addition to its other types and it has flying.', R => { R.clone = { what: 'wcOppCreature', addSub: 'Faerie Shapeshifter', addText: () => 'Flying' }; });
clx('Whenever a creature you control with flying attacks, you may have it become a red Dragon with base power and toughness 4/4 in addition to its other colors and types until end of turn.', R => { R.trig.push({ ev: 'attacks', fn: 'wc_myFlierAttacks', effects: [cmd('wc_puppeteers')] }); });
clx('Whenever you cast your first spell during each opponent\'s turn, look at the top card of that player\'s library, then exile it face down. You may play that card for as long as it remains exiled, and mana of any type can be spent to cast it.', R => { R.trig.push({ ev: 'cast', who: 'you', filter: 'any', fn: 'wc_firstOppTurnSpell', effects: [cmd('wc_bandit')] }); });
clx('Whenever one or more Faeries you control deal combat damage to a player, put a +1/+1 counter on ~.', R => { R.trig.push({ ev: 'hitPlayer', fn: 'wc_faeHit', effects: [cmd('wc_bladeCounter')] }); });
clx('When ~ dies, each opponent loses X life and you gain X life, where X is its power.', R => { R.trig.push({ ev: 'dies', effects: [cmd('wc_bladeDies')] }); });
clx('Whenever one or more Faeries you control deal combat damage to a player, that player creates a 4/2 red Pirate creature token with "~ can\'t block." The token is goaded for the rest of the game.', R => { R.trig.push({ ev: 'hitPlayer', fn: 'wc_faeHit', effects: [cmd('wc_nuisance')] }); });
clx('You may cast ~ as though it had flash by tapping three untapped creatures you control with flying in addition to paying its other costs.', R => { R.wcScouring = true; });
clx('When ~ enters, gain control of target creature for as long as ~ remains on the battlefield.', R => { R.etb.push(cmd('wc_sower')); });
clx('Whenever a nontoken creature an opponent controls enters this turn, create a token that\'s a copy of that creature.', R => { R.spell = (R.spell || []).concat([cmd('wc_dup')]); });
registerRules({ name: 'woc1', effects: [
    [/^exile each creature with power greater than the number of cards in your hand$/i, () => cmd('wc_unmakeMore')],
    [/^exile each creature with power less than the number of cards in your hand$/i, () => cmd('wc_unmakeLess')]
], triggers: [], examples: [] });
clx('Put onto the battlefield under your control all creature cards in all graveyards that were put there from the battlefield this turn.', R => { R.spell = (R.spell || []).concat([cmd('wc_encore')]); });
clx('Counter target spell unless its controller pays {2} plus an additional {1} for each Faerie you control.', R => { R.spell = [cmd('wc_stutter', { target: 'spell', filter: 'any', good: false })]; });
clx('When ~ enters, sacrifice it unless you return another creature you control to its owner\'s hand.', R => { R.etb.push(cmd('wc_quickling')); });
clx('Choose two target creatures controlled by different players. Return those creatures to their owners\' hands.', R => { R.spell = (R.spell || []).concat([cmd('wc_runAway')]); });
clx('When ~ enters, you may pay {X}. When you do, you may cast target instant or sorcery card with mana value X from a graveyard without paying its mana cost. If that spell would be put into a graveyard, exile it instead.', R => { R.etb.push(cmd('wc_forager')); });
// ===== Virtue and Valor =====
clx('Whenever ~ enters or attacks, create a Virtuous Role token attached to another target creature you control.', R => { R.trig.push({ ev: 'selfEnters', effects: [cmd('wc_ellivere')] }); R.trig.push({ ev: 'attacks', fn: 'mk_selfAttacks', effects: [cmd('wc_ellivere')] }); });
clx('Whenever an enchanted creature you control deals combat damage to a player, draw a card.', R => { R.trig.push({ ev: 'hitPlayer', fn: 'wc_enchantedHit', effects: [cmd('wc_drawOne')] }); });
var DS_MODAL_CL = (typeof DS_MODAL_CL !== 'undefined' ? DS_MODAL_CL : []); DS_MODAL_CL.push(/^Whenever ~ or another nontoken creature you control enters, choose one \u2014$/);
cl(/^Whenever ~ or another nontoken creature you control enters, choose one \u2014$/, (R, m, ctx) => { let j = ctx.li + 1; while (j < ctx.lines.length && ctx.lines[j].startsWith('\u2022')) j++; ctx.li = j - 1; R.trig.push({ ev: 'enters', fn: 'wc_selfOrNontokenEnters', effects: [cmd('wc_gylwain')] }); });
clx('When ~ dies, create a 1/1 white Cat creature token with lifelink, a 1/1 white Bird creature token with flying, and a 2/4 white Ox creature token. For each of those tokens, you may put an Aura card from your hand and/or graveyard onto the battlefield attached to it.', R => { R.trig.push({ ev: 'dies', effects: [cmd('wc_livestock')] }); });
clx('~ can\'t be blocked by Oxen.', R => { R.blockFns = R.blockFns || []; R.blockFns.push('wc_noOx'); });
clx('Whenever ~ enters or attacks, target opponent creates a 2/4 white Ox creature token and you draw a card.', R => { R.trig.push({ ev: 'selfEnters', effects: [cmd('wc_oxDrover')] }); R.trig.push({ ev: 'attacks', fn: 'mk_selfAttacks', effects: [cmd('wc_oxDrover')] }); });
clx('Enchanted creature gets +5/+5 and has "Whenever ~ attacks, create a Monster Role token attached to up to one target attacking creature."', R => { R.buff = { p: 5, q: 5, kw: [] }; R.wcGiantInh = true; });
clx('When ~ enters, reveal the top 97 cards of your library. You may put any number of Aura cards with mana value 97 or less from among them onto the battlefield. Then put all cards revealed this way that weren\'t put onto the battlefield on the bottom of your library in a random order.', R => { R.etb.push(cmd('wc_ouphe', { n: 'X' })); });
clx('As long as ~ is enchanted by exactly one Aura, it has base power and toughness 3/3.', R => { R.wcPaladin = true; });
clx('As long as ~ is enchanted by exactly two Auras, it has base power and toughness 5/5 and vigilance.', R => { R.wcPaladin = true; });
clx('As long as ~ is enchanted by three or more Auras, it has base power and toughness 10/10, vigilance, and trample.', R => { R.wcPaladin = true; });
clx('Enchant creature with another Aura attached to it', R => { R.aura = true; R.auraTarget = 'wcAnotherAura'; });
clx('Return each Aura card from your graveyard to the battlefield. Only creatures can be enchanted this way.', R => { R.spell = (R.spell || []).concat([cmd('wc_retether')]); });
clx('During your turn, spells your opponents cast cost {1} more to cast and abilities your opponents activate cost {1} more to activate unless they\'re mana abilities.', R => { R.wcTithe = true; });
clx('Auras attached to permanents you control have umbra armor.', R => { R.wcUmbraMystic = true; });
clx('Enchanted creature\'s controller may have it assign its combat damage as though it weren\'t blocked.', R => { R.wcAssignUnblocked = true; });
clx('{1}{W}, Exile ~ from your graveyard: Return another target Aura or Equipment card from your graveyard to your hand.', (R, m, ctx) => { wcAct(R, ctx.line, '{1}{W}, Exile ~ from your graveyard', [cmd('wc_spectral')]); });
clx('Enchanted creature gets +2/+2 for each other enchantment on the battlefield.', R => { R.buff = { p: 0, q: 0, kw: [] }; R.wcMask = true; });
clx('As long as enchanted permanent is a creature, it gets +1/+3 and has reach and "{T}: Add {G}{G}."', R => { R.wcCultivation = true; });
clx('Creature and enchantment spells you control can\'t be countered.', R => { R.spellsUncounterable = 'creatureEnchant'; });
clx('{3}{G}: Target land you control becomes an X/X Elemental creature with trample and haste until end of turn, where X is the number of enchantments you control. It\'s still a land.', (R, m, ctx) => { wcAct(R, ctx.line, '{3}{G}', [cmd('wc_spinner')]); });
clx('When ~ enters, enchanted creature fights up to one target creature you don\'t control.', R => { R.etb.push(cmd('wc_warbriar')); });
clx('Whenever enchanted creature deals combat damage to a player, create that many 1/1 green Saproling creature tokens.', R => { R.trig.push({ ev: 'hitPlayer', host: true, fn: 'lc_hostHits', effects: [cmd('wc_pollenbright')] }); });
clx('When ~ enters, look at the top seven cards of your library. You may reveal an Aura card from among them and put it into your hand. Put the rest on the bottom of your library in a random order.', R => { R.etb.push(cmd('wc_siona')); });
clx('Whenever an Aura you control becomes attached to a creature you control, create a 1/1 white Human Soldier creature token.', R => { R.trig.push({ ev: 'auraAttached', fn: 'wc_myAuraOnMine', effects: [cmd('wc_humanSoldier')] }); });
clx('Whenever an Aura you control enters, draw a card.', R => { R.trig.push({ ev: 'enters', fn: 'wc_myAuraEnters', effects: [cmd('wc_drawOne')] }); });
clx('When ~ enters, create a Monster Role token attached to another target creature you control.', R => { R.etb.push(cmd('wc_syr')); });
