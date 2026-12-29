// Spellslinger Duels - rules pack: cards named in players' "Deck Support" reports (2026-12-29). Wordings only; engine pieces in 15zz-nb1.js (ids start with nb_).
// Uses the cl / clx / cmd / act helpers from rules/cmdr.js. Lines are matched whole, exactly as the reader prints them.

// The same effects the reader gives a sentence it already knows (used so an ability's effect is read by the usual rules).
const nbFx = s => parseEffects(s);
const nbSpell = (R, effects) => { R.spell = (R.spell || []).concat(effects); };
// "{cost}: <effect>" lines
const nbAct = (R, ctx, cost, effects, patch) => act(R, ctx.line, cost, effects, patch);
// "+1: ..." loyalty lines
const nbLoyalty = (R, ctx, n, effects) => { R.acts.push({ loyalty: n, effects, text: ctx.line, sorcery: true }); };
const nbHit = (R, fn) => { R.trig.push({ ev: 'hitPlayer', host: true, effects: [cmd(fn)] }); };

// ---- Megatron, Tyrant // Megatron, Destructive Force ----
cl(/^More Than Meets the Eye ((?:\{[^}]+\})+)(?: \(.*\))?$/, (R, m) => { R.mtmte = parseCost(m[1]); });
clx("At the beginning of each of your postcombat main phases, you may convert ~. If you do, add {C} for each 1 life your opponents have lost this turn.", R => { R.trig.push({ ev: 'postMain', fn: 'nb_myMain', effects: [cmd('nb_megaTyrant')] }); });
clx("Whenever ~ attacks, you may sacrifice another artifact. When you do, ~ deals damage equal to the sacrificed artifact's mana value to target creature. If excess damage would be dealt to that creature this way, instead that damage is dealt to that creature's controller and you convert ~.", R => { R.trig.push({ ev: 'attacks', fn: 'nb_selfAttacks', effects: [cmd('nb_megaForce')] }); });

// ---- Ezio Auditore da Firenze ----
clx("Assassin spells you cast have freerunning {B}{B}.", R => { R.nbFreerunGrant = parseCost('{B}{B}'); });
clx("Whenever ~ deals combat damage to a player, you may pay {W}{U}{B}{R}{G} if that player has 10 or less life. When you do, that player loses the game.", R => { R.trig.push({ ev: 'hitPlayer', effects: [cmd('nb_ezio')] }); });

// ---- Firebending ----
clx("Firebending X, where X is ~'s power.", R => { R.trig.push({ ev: 'attacks', fn: 'nb_selfAttacks', effects: [cmd('nb_firebend')] }); });
clx("Whenever you cast a spell from exile and whenever a permanent you control enters from exile, put a +1/+1 counter on each creature you control.", R => {
    R.trig.push({ ev: 'cast', fn: 'nb_castExile', effects: [cmd('nb_counterAll')] });
    R.trig.push({ ev: 'enters', fn: 'nb_fromExile', effects: [cmd('nb_counterAll')] });
    R.trig.push({ ev: 'landfall', fn: 'nb_landFromExile', effects: [cmd('nb_counterAll')] });
});
clx("At the beginning of combat on your turn, each creature you control with a counter on it gains firebending 2 until end of turn.", R => { R.trig.push({ ev: 'combat', effects: [cmd('nb_iroh')] }); });

// ---- Fury of the Horde ----
clx("You may exile two red cards from your hand rather than pay ~'s mana cost.", R => { R.alt = { mana: parseCost(''), life: 0, exile: 'R', exileN: 2, cond: null, text: 'exile two red cards from your hand' }; });

// ---- Moonveil Dragon, Sarkhan, Valakut ----
clx("{R}: Each creature you control gets +1/+0 until end of turn.", (R, m, ctx) => { nbAct(R, ctx, '{R}', nbFx('creatures you control get +1/+0 until end of turn')); });
clx("+1: Add two mana in any combination of colors. Spend this mana only to cast Dragon spells.", (R, m, ctx) => { nbLoyalty(R, ctx, 1, [cmd('nb_dragonMana')]); });
clx("Whenever a Mountain you control enters, if you control at least five other Mountains, you may have ~ deal 3 damage to any target.", R => { R.trig.push({ ev: 'landfall', fn: 'nb_valakut', effects: [cmd('nb_valakut', { target: 'any', optional: true })] }); });

// ---- Mirri, Weatherlight Duelist ----
clx("Whenever ~ attacks, each opponent can't block with more than one creature this combat.", R => { R.trig.push({ ev: 'attacks', fn: 'nb_selfAttacks', effects: [cmd('nb_mirri')] }); });
clx("As long as ~ is tapped, no more than one creature can attack you each combat.", R => { R.nbMirriTapped = true; });

// ---- Sunforger and the Swords ----
clx("{R}{W}, Unattach ~: Search your library for a red or white instant card with mana value 4 or less and cast that card without paying its mana cost. Then shuffle.", (R, m, ctx) => { nbAct(R, ctx, '{R}{W}', [cmd('nb_sunforger')], a => { a.cost.nbUnattach = true; }); });
clx("Whenever equipped creature deals combat damage to a player, you create a 2/2 green Wolf creature token and that player mills ten cards.", R => { nbHit(R, 'nb_bodyMind'); });
clx("Whenever equipped creature deals combat damage to a player, put a +1/+1 counter on a creature you control, then proliferate.", R => { nbHit(R, 'nb_truthJustice'); });
clx("Whenever equipped creature deals combat damage to a player, ~ deals damage to that player equal to the number of cards in their hand and you gain 1 life for each card in your hand.", R => { nbHit(R, 'nb_warPeace'); });

// ---- Rats ----
clx("Whenever ~ attacks or blocks, other Rats you control get +X/+X until end of turn, where X is the number of Rats you control.", R => {
    R.trig.push({ ev: 'attacks', fn: 'nb_selfAttacks', effects: [cmd('nb_ashcoat')] });
    R.trig.push({ ev: 'blocks', effects: [cmd('nb_ashcoat')] });
});
clx("At the beginning of your end step, you may mill four cards. If you do, return up to two Rat creature cards from your graveyard to your hand.", R => { R.trig.push({ ev: 'end', who: 'your', effects: [cmd('nb_ashReturn')] }); });
clx("Sacrifice an artifact or creature: Draw a card. Activate only if an opponent has three or more poison counters and only once each turn.", (R, m, ctx) => { nbAct(R, ctx, 'Sacrifice an artifact or creature', [{ t: 'draw', n: 1 }], a => { a.onlyIf = 'nb an opponent is corrupted'; a.once = true; }); });
clx("Creatures of the chosen type have fear.", R => { R.nbChosenFear = true; });
clx("Each opponent's maximum hand size is reduced by one.", R => { R.oppHandReduce = 1; });
clx("Other Rats you control have toxic 1.", R => { R.nbRatToxic = 1; });
clx("When ~ enters, look at the top five cards of your library. You may reveal any number of Rat cards from among them and put the revealed cards into your hand. Put the rest on the bottom of your library in a random order.", R => { R.etb.push(cmd('nb_ratLook')); });
clx("{1}{B}, {T}, Sacrifice ~: Return target Bat, Lizard, Rat, or Squirrel card from your graveyard to your hand.", (R, m, ctx) => { nbAct(R, ctx, '{1}{B}, {T}, Sacrifice ~', [cmd('nb_village')]); });

// ---- Lands and ramp ----
clx("Sacrifice two lands. Search your library for four basic land cards, put them onto the battlefield tapped, then shuffle.", R => { nbSpell(R, [cmd('nb_planar')]); });
clx("Whenever you put one or more counters on a permanent or player, ~ deals that much damage to target opponent, creature an opponent controls, or planeswalker an opponent controls.", R => { R.nbAWBO = true; });
clx("Buyback—Sacrifice a land.", R => { R.buyback = parseCost(''); R.nbBuybackLand = true; });
clx("~ gets +2/+2 as long as there are three or more land cards in your graveyard.", R => { selfCond(R, { cond: 'nb three lands in your graveyard', p: 2, q: 2, kw: [] }); });
clx("Gates you control enter untapped.", R => { R.nbGatesUntapped = true; });
clx("{T}: Add one mana of any color that a Gate you control could produce.", R => { R.nbGateMana = true; if (!R.mana) R.mana = { colors: ['C'], n: 1 }; });
clx("Whenever ~ is dealt damage, you may search your library for up to that many land cards, put them onto the battlefield tapped, then shuffle.", R => { R.trig.push({ ev: 'dealtDamage', effects: [cmd('nb_invigorator')] }); });
clx("If one or more counters would be put on a creature, Spacecraft, or Planet you control, twice that many of each of those kinds of counters are put on it instead.", R => { R.nbLoadingZone = true; });
clx("{3}, {T}, Return ~ to its owner's hand: Search your library for a Gate card, put it onto the battlefield, then shuffle. If you control ten or more Gates with different names, you win the game.", (R, m, ctx) => { nbAct(R, ctx, "{3}, {T}, Return ~ to its owner's hand", [cmd('nb_mazesEnd')]); });

// ---- Spells ----
clx("Draw a card. Until end of turn, target creature gains trample and gets +1/+0 for each card you've drawn this turn.", R => { nbSpell(R, [cmd('nb_fists', { target: 'creature', good: true })]); });
clx("Target creature gets +3/+1 and gains haste until end of turn. Exile the top card of your library. You may play it until your next end step.", R => { nbSpell(R, [cmd('nb_haste', { target: 'creature', good: true })]); });
clx("Target creature you control gains hexproof until end of turn. You gain life equal to that creature's toughness.", R => { nbSpell(R, [cmd('nb_shelter', { target: 'creature', mine: true, good: true })]); });
clx("Target creature gains trample until end of turn. It also gets +1/+0 until end of turn if you control a Mouse.", R => { nbSpell(R, [cmd('nb_meek', { target: 'creature', good: true })]); });
clx("Target multicolored creature gains double strike until end of turn.", R => { nbSpell(R, [cmd('nb_fury', { target: 'nbMulticolored', good: true })]); });
clx("Target creature loses shadow until end of turn.", R => { nbSpell(R, [cmd('nb_anchor', { target: 'creature' })]); });
clx("If you control a Forest, rather than pay ~'s mana cost, you may have an opponent gain 3 life.", R => { R.alt = { mana: parseCost(''), life: 0, exile: null, cond: 'nb you control a Forest', oppGain: 3, text: 'have an opponent gain 3 life (you control a Forest)' }; });

// ---- Creatures and artifacts ----
clx("~ costs {X} less to cast, where X is the total amount of noncombat damage dealt to your opponents this turn.", R => { R.nbNonCombatLess = true; });
clx("Whenever a source you control deals noncombat damage to an opponent, ~ deals that much damage to target creature or planeswalker that player controls.", R => { R.nbIncinerate = true; });
clx("Whenever you cast an instant or sorcery spell, put a page counter on ~.", R => { R.trig.push({ ev: 'cast', filter: 'instant or sorcery', effects: [{ t: 'namedCounter', n: 1, kind: 'page' }] }); });
clx("{5}, {T}: Draw a card. This ability costs {1} less to activate for each page counter on ~.", (R, m, ctx) => { nbAct(R, ctx, '{5}, {T}', [{ t: 'draw', n: 1 }], a => { a.lessPer = { n: 1, what: 'nb page counters' }; }); });
clx("Whenever a creature you control with mana value 5 or greater enters, you may attach ~ to it.", R => { R.trig.push({ ev: 'enters', fn: 'nb_bigEnters', effects: [cmd('nb_tentacles')] }); });
clx("Whenever you cast an instant or sorcery spell, put a +1/+1 counter on ~. If five or more mana was spent to cast that spell, add an amount of {R} equal to ~'s power.", R => { R.trig.push({ ev: 'cast', filter: 'instant or sorcery', effects: [cmd('nb_maestro')] }); });
clx("{T}, Exile a card from your graveyard: Add {R}. When you do, ~ deals 1 damage to each opponent.", (R, m, ctx) => { nbAct(R, ctx, '{T}', [cmd('nb_rouser')], a => { a.cost.exileGy = 1; a.mana = true; }); });
