// Spellslinger Duels - rules pack pip1 (2026-12-23): Fallout Commander decks (PIP). Part 1: Hail, Caesar. Engine: 15zz-pip1.js (CMD ids start with pip_).
const pipAct = (R, line, costText, effects, patch) => { const a = parseActivated(`${costText}: Draw a card.`, R); a.effects = effects; a.text = line; if (patch) patch(a); R.acts.push(a); return a; };
const pipChap = (list, fx) => R => { R.saga = R.saga || {}; list.forEach(n => (R.saga[n] = R.saga[n] || []).push(...fx)); };

// ===== Hail, Caesar =====
cl(/^Whenever you attack, you may sacrifice another creature\. When you do, choose two —$/, (R, m, ctx) => {
    const n = [1, 2, 3].map(k => String(ctx.lines[ctx.li + k] || '').replace(/^•\s*/, ''));
    if (!/^Create two 1\/1 red and white Soldier/.test(n[0]) || !/^You draw a card and you lose 1 life/.test(n[1]) || !/damage equal to the number of creature tokens/.test(n[2])) return false;
    ctx.li += 3; R.trig.push({ ev: 'attacks', fn: 'myAttack', effects: [cmd('pip_caesar')] }); return true;
});
clx('Whenever you roll a 4 or higher, create a 3/3 colorless Robot artifact creature token. If you rolled 6 or higher, instead create that token and a Treasure token.', R => { R.trig.push({ ev: 'rolled', fn: 'pip_myRoll4', effects: [cmd('pip_houseRobot')] }); });
clx('{4}, {T}: Roll a six-sided die plus an additional six-sided die for each mana from Treasures spent to activate this ability.', (R, m, ctx) => { pipAct(R, ctx.line, '{4}, {T}', [cmd('pip_houseRoll')], a => { a.pipHouse = true; }); });
clx('Whenever a creature you control attacks, if it enlisted a creature this combat, the creature that attacked gains double strike until end of turn. If that creature\'s power is 4 or greater, draw a card.', R => { R.trig.push({ ev: 'attacks', fn: 'pip_myEnlistAtk', effects: [cmd('pip_aradesh')] }); });
clx('As ~ enters, choose NCR or Legion.', R => { R.etb.push(cmd('pip_hooverChoose')); });
cl(/^•?\s*NCR — At the beginning of your end step, return target creature card with mana value 3 or less from your graveyard to the battlefield with a finality counter on it\.$/, R => { R.trig.push({ ev: 'end', fn: 'pip_hooverNCR', effects: [cmd('pip_hooverReturn')] }); });
cl(/^•?\s*Legion — Whenever a creature you control dies, put two \+1\/\+1 counters on target creature you control\.$/, R => { R.trig.push({ ev: 'creatureDies', fn: 'pip_hooverLegion', effects: [cmd('pip_hooverCtr')] }); });
clx('Whenever ~ or another creature you control with power 3 or less enters, put a quest counter on ~.', R => { R.trig.push({ ev: 'enters', fn: 'pip_myPow3Enters', effects: [cmd('pip_quest')] }); });
clx('At the beginning of combat on your turn, you may remove three quest counters from among permanents you control. When you do, put a +1/+1 counter on each creature you control and they gain vigilance until end of turn.', R => { R.trig.push({ ev: 'combat', fn: 'mk_myCombat', effects: [cmd('pip_overseer')] }); });
clx('Whenever a creature token you control enters, put a +1/+1 counter on it.', R => { R.trig.push({ ev: 'enters', fn: 'pip_myTokenEnters', effects: [cmd('pip_tokenCtr')] }); });
clx('Choose any number of target creatures with equal toughness. Destroy the chosen creatures.', R => { R.spell = [cmd('pip_vats')]; R.pipSplit = true; });
clx('When ~ enters, for each graveyard with an instant or sorcery card in it, exile target instant or sorcery card from that graveyard. If two or more cards are exiled this way, choose one of them at random and copy it. You may cast the copy without paying its mana cost.', R => { R.etb.push(cmd('pip_stranger')); });
clx('At end of combat on your turn, if you attacked this turn, create a Junk token for each opponent you attacked.', R => { R.trig.push({ ev: 'combatEnd', fn: 'pip_myCombatEnd', effects: [cmd('pip_rose')] }); });
clx('Squad—{1}, Discard a card.', R => { R.multikicker = parseCost('{1}'); R.pipSquadX = 'discard'; R.trig.push({ ev: 'selfEnters', effects: [{ t: 'squadCopies' }] }); });
clx('Squad—Exile four cards from your graveyard.', R => { R.multikicker = parseCost('{0}'); R.pipSquadX = 'gy4'; R.trig.push({ ev: 'selfEnters', effects: [{ t: 'squadCopies' }] }); });
clx('When ~ dies, create a Junk token.', R => { R.trig.push({ ev: 'creatureDies', fn: 'selfDies', effects: [cmd('pip_junk')] }); });
clx('Whenever ~ enters or attacks, you lose 1 life and create a Junk token.', R => { R.etb.push(cmd('pip_boomer')); R.trig.push({ ev: 'attacks', fn: 'mk_selfAttacks', effects: [cmd('pip_boomer')] }); });
clx('Exploit', R => { R.etb.push(cmd('pip_exploit')); R.pipExploit = true; });
clx('Other legendary creatures you control have exploit.', R => { R.pipExploitGrant = true; });
clx('Whenever a creature you control exploits a creature, put a +1/+1 counter on each creature you control.', R => { R.trig.push({ ev: 'exploited', fn: 'pip_myExploit', effects: [cmd('pip_autumn')] }); });
clx('Whenever ~ attacks, target creature card in your graveyard that\'s an artifact or that has mana value 3 or less gains escape until end of turn. The escape cost is equal to its mana cost plus exile two other cards from your graveyard.', R => { R.trig.push({ ev: 'attacks', fn: 'mk_selfAttacks', effects: [cmd('pip_desdemona')] }); });
clx('Creature tokens you control have training.', R => { R.trig.push({ ev: 'attacks', fn: 'myAttack', effects: [cmd('pip_tokenTraining')] }); });
clx('Sacrifice five Treasures: Gain control of target creature for as long as you control ~. Activate only as a sorcery.', (R, m, ctx) => { pipAct(R, ctx.line, '{0}', [cmd('pip_kellogg', { target: 'perm', filter: 'creature', good: false })], a => { a.cost.pipTreasures = 5; a.sorcery = true; }); });
clx('When ~ enters, each opponent sacrifices a tenth of the creatures they control of their choice, rounded up.', R => { R.etb.push(cmd('pip_decimate')); });
clx('Whenever an opponent sacrifices a creature, put a +1/+1 counter on ~.', R => { R.trig.push({ ev: 'sacrificed', fn: 'pip_oppSacrifices', effects: [cmd('mk_selfCtr')] }); });
clx('Whenever a creature you control with power 2 or less attacks, it gains skulk until end of turn.', R => { R.trig.push({ ev: 'attacks', fn: 'myAttack', effects: [cmd('pip_skulk')] }); });
clx('Whenever a creature with power 4 or greater attacks you, its controller loses 2 life and you gain 2 life.', R => { R.trig.push({ ev: 'attacks', fn: 'pip_bigAtkMe', effects: [cmd('pip_macCready')] }); });
clx('Choose a creature at random. You gain control of that creature until end of turn. Untap it. It gains haste until end of turn. Then destroy all other creatures.', R => { R.spell = [cmd('pip_lottery')]; });
cl(/^I — For each opponent, you create a 1\/1 white Human Soldier creature token\.$/, R => { R.saga = R.saga || {}; R.saga[1] = [cmd('pip_voterI')]; });
cl(/^II, III — Each player secretly votes for up to one creature, then those votes are revealed\. If no creature got votes, each player draws a card\. Otherwise, destroy each creature with the most votes or tied for most votes\.$/, R => { R.saga = R.saga || {}; R.saga[2] = [cmd('pip_voterVote')]; R.saga[3] = [cmd('pip_voterVote')]; });
clx('~ My Love — Whenever you attack, if the number of attacking creatures is greater than the number of quest counters on ~, put a quest counter on it.', R => { R.trig.push({ ev: 'attacks', fn: 'myAttack', effects: [cmd('pip_ede')] }); });
clx('{2}, Sacrifice ~: Draw a card, then draw an additional card for each quest counter on ~.', (R, m, ctx) => { pipAct(R, ctx.line, '{2}, Sacrifice ~', [cmd('pip_edeDraw')]); });
clx('This land enters with a shield counter on it.', R => { R.pipShieldLand = true; });
clx('{T}: Move a shield counter from ~ onto target creature. Activate only if two or more creatures entered the battlefield under your control this turn.', (R, m, ctx) => { pipAct(R, ctx.line, '{T}', [cmd('pip_diamond', { target: 'perm', filter: 'creature', good: true, mine: true })], a => { a.pipTwoEntered = true; }); });
clx('At the beginning of your upkeep, put a muster counter on ~. Then create a 1/1 red and white Soldier creature token with haste for each muster counter on ~.', R => { R.trig.push({ ev: 'upkeep', fn: 'mk_myUpkeep', effects: [cmd('pip_muster')] }); });
clx('Whenever ~ attacks, each creature you control named ~ gets +1/+0 until end of turn.', R => { R.trig.push({ ev: 'attacks', fn: 'mk_selfAttacks', effects: [cmd('pip_gary')] }); });
clx('Whenever ~ attacks, it gets +1/+1 until end of turn for each other Rogue and/or Snake you control.', R => { R.trig.push({ ev: 'attacks', fn: 'mk_selfAttacks', effects: [cmd('pip_butch')] }); });
clx('{1}{B}: Put a menace counter on another target creature. It becomes a Rogue in addition to its other types.', (R, m, ctx) => { pipAct(R, ctx.line, '{1}{B}', [cmd('pip_butchMenace', { target: 'perm', filter: 'creature', good: true, other: true })]); });
clx('At the beginning of your end step, if another Human died under your control this turn, create a Food token.', R => { R.trig.push({ ev: 'end', fn: 'mk_myEnd', effects: [cmd('pip_gourmand')] }); });
clx('{1}, {T}: Roll X six-sided dice, where X is the number of Bobbleheads you control. Create a tapped Treasure token for each even result. If you rolled 6 exactly seven times, you win the game.', (R, m, ctx) => { pipAct(R, ctx.line, '{1}, {T}', [cmd('pip_luckBobble')]); });
clx('Legendary Humans you control have indestructible.', R => { R.pipLegHumanIndestr = true; });
clx('{2}{W}{B}: Exile target card from a graveyard. If it was a creature card, create a 1/1 white Human Soldier creature token.', (R, m, ctx) => { pipAct(R, ctx.line, '{2}{W}{B}', [cmd('pip_enforcer')]); });
cl(/^\{1\}, \{T\}: Choose one that hasn't been chosen —$/, (R, m, ctx) => {
    const n = [1, 2, 3].map(k => String(ctx.lines[ctx.li + k] || '').replace(/^•\s*/, ''));
    if (!/^Stimpak — Draw a card/.test(n[0]) || !/^Fancy Lads Snack Cakes/.test(n[1]) || !/^RadAway/.test(n[2])) return false;
    ctx.li += 3; pipAct(R, ctx.line, '{1}, {T}', [cmd('pip_medKit')]); return true;
});
clx('Whenever a token you control leaves the battlefield, put a +1/+1 counter on ~.', R => { R.trig.push({ ev: 'leaves', anyLeave: true, fn: 'pip_tokenLeaves', effects: [cmd('mk_selfCtr')] }); });
clx('Whenever you sacrifice a Junk, add {R}.', R => { R.pipRoseMana = true; });
clx('As ~ enters, choose a color.', R => false);
