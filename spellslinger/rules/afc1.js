// Spellslinger Duels - rules pack afc1 (2026-12-27): Adventures in the Forgotten Realms Commander, Aura of Courage / Draconic Rage / Dungeons of Death / Planar Portal (AFC). Engine: 15zz-afc1.js (CMD ids start with af_).
// Line text uses the reader's "~" form; "97" stands for X. A rolled table is read from its header line, which takes the table rows after it.
const afAct = (R, line, cost, effects, patch) => {
    let a = /\{X\}/.test(cost) ? parseActivated(`${cost}: Draw X cards.`, R) : parseActivated(`${cost}: Draw a card.`, R);
    if (!a) a = parseActivated(`${cost.replace(/\{X\}/g, '{1}')}: Draw a card.`, R);
    a.effects = effects; a.text = line; if (patch) patch(a); R.acts.push(a); return a;
};
// Read a table header and the "1—9 | ..." rows after it: returns the rows as [low, high, text]
const afRows = ctx => {
    const out = []; let k = 1;
    for (;; k++) {
        const l = String(ctx.lines[ctx.li + k] || ''), m = l.match(/^(\d+)(?:(—|\+)(\d*))? \| (.*)$/);
        if (!m) break;
        out.push([+m[1], m[2] === '+' ? 999 : m[2] === '—' ? +m[3] : +m[1], m[4]]);
    }
    return { rows: out, n: k - 1 };
};
const afTable = (R, ctx, build) => { const t = afRows(ctx); if (!t.rows.length) return false; build(t.rows); ctx.li += t.n; return true; };

// ===== Dungeons =====
clx('Whenever ~ becomes untapped, venture into the dungeon.', R => { R.afUntapWatch = true; R.trig.push({ ev: 'afUntapped', fn: 'af_selfUntaps', effects: [cmd('af_venture')] }); });
clx('{3}{W}, {T}: For as long as ~ remains tapped, another target permanent loses all abilities and can\'t attack or block.', (R, m, ctx) => { afAct(R, ctx.line, '{3}{W}, {T}', [cmd('af_rod', { target: 'perm', filter: 'af:any', notSelf: true, good: false })]); });
clx('Whenever ~ or another nontoken creature you control enters, venture into the dungeon.', R => { R.trig.push({ ev: 'enters', fn: 'af_selfOrNontokenEnters', effects: [cmd('af_venture')] }); });
clx('{W}, Discard ~: Venture into the dungeon and you gain 3 life.', (R, m, ctx) => { const a = afAct(R, ctx.line, '{W}, Discard ~', [cmd('af_venture'), { t: 'gain', n: 3 }]); if (a.hand) { R.acts.pop(); (R.handActs = R.handActs || []).push(a); } });
clx('Whenever you sacrifice a Clue, venture into the dungeon.', R => { R.trig.push({ ev: 'sacrificed', fn: 'af_sacClue', effects: [cmd('af_venture')] }); });
clx('Creatures you control can\'t be blocked except by legendary creatures.', R => { R.afLegendBlock = true; });
clx('Whenever one or more creatures you control deal combat damage to a player, venture into the dungeon.', R => { R.trig.push({ ev: 'hitPlayer', fn: 'af_groupHit', effects: [cmd('af_venture')] }); });
clx('{3}, {T}: Venture into the dungeon. Activate only as a sorcery.', (R, m, ctx) => { afAct(R, ctx.line, '{3}, {T}', [cmd('af_venture')], a => { a.sorcery = true; }); });
clx('Whenever one or more creature cards are put into your graveyard from anywhere, venture into the dungeon. This ability triggers only once each turn.', R => { R.dsGyWatch = true; R.trig.push({ ev: 'gyEnter', fn: 'af_creatureGy', effects: [cmd('af_venture')] }); });
clx('Whenever you complete a dungeon, return target creature card from your graveyard to the battlefield.', R => { R.trig.push({ ev: 'dungeonDone', fn: 'af_myDungeonDone', effects: [{ t: 'regrow', what: 'creature', bf: true }] }); });
clx('Room abilities of dungeons you own trigger an additional time.', R => { R.afHama = true; });

// ===== Counters, equipment, auras =====
clx('{2}{G}{G}: ~ gets +X/+X until end of turn, where X is its power.', (R, m, ctx) => { afAct(R, ctx.line, '{2}{G}{G}', [cmd('af_colossus')]); });
clx('{6}, Roll a d8: Monstrosity X, where X is the result.', (R, m, ctx) => { afAct(R, ctx.line, '{6}', [cmd('af_clayGolem')], a => { a.cost.afRollD8 = true; }); });
clx('When ~ becomes monstrous, destroy target permanent.', R => { R.trig.push({ ev: 'monstrous', fn: 'af_selfMonstrous', effects: [{ t: 'destroy', target: 'perm', filter: 'af:any' }] }); });
clx('{4}: Roll a d6. Until end of turn, you may have ~ become an X/X Insect artifact creature with flying, where X is the result.', (R, m, ctx) => { afAct(R, ctx.line, '{4}', [cmd('af_ebonyFly')]); });
clx('Whenever equipped creature deals combat damage, roll a d12. If the result is greater than the damage dealt or the result is 12, double the number of +1/+1 counters on that creature.', R => { R.trig.push({ ev: 'dealsDamage', fn: 'af_equippedCombat', effects: [cmd('af_swordHours')] }); });
clx('{T}, Remove X storage counters from ~: Add X mana in any combination of colors. Spend this mana only to cast Dragon spells or activate abilities of Dragons.', (R, m, ctx) => { afAct(R, ctx.line, '{T}', [cmd('af_crucible', { manaAbility: true })], a => { a.cost.afStorage = true; a.manaAbility = true; }); });
clx('Whenever equipped creature deals combat damage, you may put an Aura card from your hand onto the battlefield attached to it.', R => { R.trig.push({ ev: 'dealsDamage', fn: 'af_equippedCombat', effects: [cmd('af_holyAvenger')] }); });
clx('{1}{W}: Equipped creature phases out.', (R, m, ctx) => { afAct(R, ctx.line, '{1}{W}', [cmd('af_robe')]); });
clx('Equipped creature has base power and toughness 10/10.', R => { R.buffBase = { p: 10, q: 10 }; R.buff = { p: 0, q: 0, kw: [] }; });
clx('Equip {10}. This ability costs {X} less to activate, where X is the power of the creature it targets.', R => { R.equip = parseCost('{10}'); R.equipText = '{10}'; R.isEquipment = true; R.afBeltEquip = true; });
clx('Whenever equipped creature attacks or blocks, it and Zombies you control gain deathtouch until end of turn.', R => { R.trig.push({ ev: 'attacks', host: true, effects: [cmd('af_wandDeath')] }, { ev: 'blocks', host: true, effects: [cmd('af_wandDeath')] }); });
clx('Whenever equipped creature deals combat damage to a player, create that many 2/2 black Zombie creature tokens.', R => { R.trig.push({ ev: 'hitPlayer', fn: 'af_equippedHit', effects: [cmd('af_wandZombies')] }); });
clx('Whenever equipped creature is dealt damage, it deals damage equal to its power to target player or planeswalker.', R => { R.trig.push({ ev: 'dealtDamage', fn: 'af_equippedHurt', effects: [cmd('af_fiendlash', { target: 'any', only: 'af:never', good: false })] }); });
clx('Enchanted creature can\'t be the target of spells or abilities your opponents control.', R => { R.buff = { p: 0, q: 0, kw: ['hexproof'] }; });
clx('{3}{W}: Return ~ from your graveyard to the battlefield attached to target creature. Activate only as a sorcery.', (R, m, ctx) => { const a = afAct(R, ctx.line, '{3}{W}', [cmd('af_gryffBack', { target: 'perm', filter: 'creature' })], a2 => { a2.sorcery = true; a2.gy = true; }); R.acts.pop(); (R.gyActs = R.gyActs || []).push(a); });
clx('Enchanted permanent is a Treasure artifact with "{T}, Sacrifice ~: Add one mana of any color," and it loses all other abilities.', R => { R.afMinimus = true; });
clx('When enchanted creature dies, exile cards equal to its power from the top of its owner\'s library. You may cast spells from among those cards for as long as they remain exiled, and mana of any type can be spent to cast them.', R => { R.trig.push({ ev: 'dies', host: true, effects: [cmd('af_deadMansChest')] }); });
clx('Whenever enchanted player casts a noncreature spell, roll a d6. ~ deals damage to that player equal to the result. Then attach ~ to another one of your opponents chosen at random.', R => { R.etb.push(cmd('sx_enchantChoose', { curse: true })); R.trig.push({ ev: 'cast', who: 'any', fn: 'af_hexCast', effects: [cmd('af_maddeningHex')] }); });

// ===== Static abilities and triggers =====
clx('Other creatures you control have ward {3}.', R => { R.afStorvald = true; });
clx('Whenever a creature or planeswalker you control becomes the target of a spell or ability an opponent controls, you may draw a card.', R => { R.trig.push({ ev: 'targeted', fn: 'af_feySteed', effects: [{ t: 'draw', n: 1, may: true }] }); });
clx('Whenever you cycle or discard another card, scry 1.', R => { R.trig.push({ ev: 'cycled', fn: 'af_curatorCycle', effects: [{ t: 'scry', n: 1 }] }, { ev: 'discarded', fn: 'af_curatorDiscard', effects: [{ t: 'scry', n: 1 }] }); });
clx('Whenever a source you control deals 5 or more damage to a player, draw a card.', R => { R.trig.push({ ev: 'playerDamaged', fn: 'af_bigDamage', effects: [{ t: 'draw', n: 1 }] }); });
clx('Whenever you roll one or more dice, you may have ~ deal 1 damage to itself.', R => { R.trig.push({ ev: 'rolled', fn: 'af_myRoll', effects: [cmd('af_vrondiss')] }); });
clx('At the beginning of your upkeep, roll a d4. Scry X, where X is the result.', R => { R.trig.push({ ev: 'upkeep', who: 'your', effects: [cmd('af_puzzleWard')] }); });
clx('Whenever you roll a die\'s highest natural result, draw a card.', R => { R.trig.push({ ev: 'rolled', fn: 'af_highRoll', effects: [cmd('af_highDraw')] }); });
clx('If you would roll one or more dice, instead roll that many dice plus one and ignore the lowest roll.', R => { R.afBarbarian = true; });
clx('Whenever you roll one or more dice, target creature you control gets +2/+0 and gains menace until end of turn.', R => { R.trig.push({ ev: 'rolled', fn: 'af_myRoll', effects: [cmd('af_barbarianPump', { target: 'perm', filter: 'creature', mine: true, good: true })] }); });
clx('Whenever an attacking creature you control or a blocking creature an opponent controls dies, create a 2/2 black Zombie creature token.', R => { R.trig.push({ ev: 'dies', fn: 'af_deathTyrant', effects: [{ t: 'token', n: 1, p: 2, q: 2, name: 'black Zombie', kw: [] }] }); });
clx('Whenever a creature card is put into an opponent\'s graveyard from anywhere, you may pay life equal to its mana value. If you do, put it onto the battlefield under your control. It\'s a Warlock in addition to its other types.', R => { R.dsGyWatch = true; R.trig.push({ ev: 'gyEnter', fn: 'af_oppCreatureGy', effects: [cmd('af_lorcan')] }); });
clx('If a Warlock you control would die, exile it instead.', R => { R.afWarlockExile = true; });
clx('Whenever ~ deals combat damage to a player, that player exiles a card from their hand. You may play that card for as long as it remains exiled.', R => { R.trig.push({ ev: 'hitPlayer', fn: 'af_selfHit', effects: [cmd('af_fiend')] }); });
clx('Whenever you attack a player, tap target creature that player controls and goad it.', R => { R.trig.push({ ev: 'attacks', fn: 'af_karaAtk', effects: [cmd('af_karazikar')] }); });
clx('Whenever an opponent attacks another one of your opponents, you and the attacking player each draw a card and lose 1 life.', R => { R.trig.push({ ev: 'attacks', fn: 'af_karaOpp', effects: [cmd('af_karazikarOpp')] }); });
clx('Whenever you attack with a creature an opponent owns, you gain 2 life and that player loses 2 life.', R => { R.trig.push({ ev: 'attacks', fn: 'af_nihiloorAtk', effects: [cmd('af_nihiloorDrain')] }); });
clx('When ~ enters, for each opponent, tap up to one untapped creature you control. When you do, gain control of target creature that player controls with power less than or equal to the tapped creature\'s power for as long as you control ~.', R => { R.etb.push(cmd('af_nihiloor')); });
clx('{2}{B}{B}, {T}, Sacrifice three Rats: Gain control of target creature.', (R, m, ctx) => { afAct(R, ctx.line, '{2}{B}{B}, {T}', [cmd('af_piper', { target: 'perm', filter: 'creature', good: false })], a => { a.cost.sacN = { n: 3, kind: 'Rat' }; }); });
clx('Whenever you sacrifice another nontoken artifact or creature, exile it.', R => { R.trig.push({ ev: 'sacrificed', fn: 'af_bagSac', effects: [cmd('af_bagExile')] }); });
clx('{3}, {T}, Sacrifice ~: Roll a d10. Return up to X cards from among cards exiled with ~ to their owners\' hands, where X is the result.', (R, m, ctx) => { afAct(R, ctx.line, '{3}, {T}', [cmd('af_bagDevouring')], a => { a.cost.sacSelf = true; }); });
clx('Whenever ~ attacks, put a +1/+1 counter on it for each Equipment attached to it.', R => { R.trig.push({ ev: 'attacks', fn: 'af_selfAttacks', effects: [cmd('af_cattiCounters')] }); });
clx('{1}, Remove all +1/+1 counters from ~: It deals X damage to target attacking or blocking creature an opponent controls, where X is the number of counters removed this way.', (R, m, ctx) => { afAct(R, ctx.line, '{1}', [cmd('af_cattiShot', { target: 'perm', filter: 'af:combatant', theirs: true, good: false })], a => { a.afRemoveAll = true; }); });
clx('You may cast Aura and Equipment spells from the top of your library. When you cast an Equipment spell this way, it gains "When ~ enters, attach it to target creature you control."', R => { R.afGalea = true; });

// ===== Dice tables =====
cl(/^(?:Wild Magic Surge — )?Whenever ~ attacks, roll a d20\.$/, (R, m, ctx) => afTable(R, ctx, rows => { R.trig.push({ ev: 'attacks', fn: 'af_selfAttacks', effects: [cmd('af_chaosChanneler', { rows })] }); }));
cl(/^(?:Siege Monster — )?When ~ enters, roll a d20\.$/, (R, m, ctx) => afTable(R, ctx, rows => { R.etb.push(cmd('af_earthCult', { rows })); }));
cl(/^\{T\}: Roll a d20\.$/, (R, m, ctx) => afTable(R, ctx, rows => { afAct(R, ctx.line, '{T}', [cmd('af_pouchRoll', { rows })]); }));
clx('{T}, Remove a component counter from ~: Add two mana of different colors.', (R, m, ctx) => { const P2 = []; ['W', 'U', 'B', 'R', 'G'].forEach((a, i, c) => c.slice(i + 1).forEach(b => P2.push([a, b]))); afAct(R, ctx.line, '{T}', [{ t: 'addMana', opts: P2 }], a => { a.cost.afNamed = 'component'; a.manaAbility = true; }); });
cl(/^Roll a d20 and add the number of cards in your hand\.$/, (R, m, ctx) => afTable(R, ctx, rows => { R.spell = [cmd('af_portent', { n: 97, rows })]; }));
cl(/^Choose up to two target permanent cards in your graveyard\. Roll a d20 and add the total mana value of those cards\.$/, (R, m, ctx) => afTable(R, ctx, rows => { R.spell = [cmd('af_song', { rows })]; }));
cl(/^Each player sacrifices a nontoken creature of their choice\. Roll a d20 and add the toughness of the creature you sacrificed this way\.$/, (R, m, ctx) => afTable(R, ctx, rows => { R.spell = [cmd('af_danse', { rows })]; }));
cl(/^Roll a d20 and add the number of creature cards in your graveyard that were put there from the battlefield this turn\.$/, (R, m, ctx) => afTable(R, ctx, rows => { R.spell = [cmd('af_revivify', { rows })]; }));
cl(/^Cast ~ only before combat or during combat before blockers are declared\.$/, R => { R.afBeforeBlocks = true; return true; });
cl(/^Roll two d20 and ignore the lower roll\.$/, (R, m, ctx) => afTable(R, ctx, rows => { R.spell = [cmd('af_frenzy', { rows })]; }));
clx('Roll two d6 and choose one result. Destroy each creature with power greater than or equal to that result. Then create a number of 2/2 white Knight creature tokens with vigilance equal to the other result.', R => { R.spell = [cmd('af_valiant')]; });
clx('Roll two d8 and choose one result. Draw cards equal to that result. Then you may cast an instant or sorcery spell with mana value less than or equal to the other result from your hand without paying its mana cost.', R => { R.spell = [cmd('af_arcane')]; });
clx('Roll two d10 and choose one result. Return a creature card from your graveyard to the battlefield with a number of +1/+1 counters on it equal to that result. Then each opponent loses X life and you gain X life, where X is the other result.', R => { R.spell = [cmd('af_graveEndeavor')]; });
clx('Roll two d12 and choose one result. ~ deals damage equal to that result to each creature. Then create a number of Treasure tokens equal to the other result.', R => { R.spell = [cmd('af_reckless')]; });
clx('Roll two d4 and choose one result. Create a number of 3/3 green Beast creature tokens equal to that result. Then search your library for a number of basic land cards equal to the other result, put them onto the battlefield tapped, then shuffle.', R => { R.spell = [cmd('af_wildEndeavor')]; });
clx('As ~ enters, roll 97 d6. It enters with a number of +1/+1 counters on it equal to the total of those results.', R => { R.etbCounters = 'X'; R.afHydra = true; });
clx('{4}{G}, {T}: Roll a d8. Reveal cards from the top of your library until you reveal a creature card with mana value equal to the result. Put that card onto the battlefield and the rest on the bottom of your library in a random order.', (R, m, ctx) => { afAct(R, ctx.line, '{4}{G}, {T}', [cmd('af_bagOfTricks')]); });
clx('{1}, {T}: Roll a d4 and create a number of Treasure tokens equal to the result. The player to your right gains control of ~.', (R, m, ctx) => { afAct(R, ctx.line, '{1}, {T}', [cmd('af_purse')]); });
clx('{5}, {T}, Exile ~: Roll a d10. Put target artifact, creature, or planeswalker into its owner\'s library just beneath the top X cards of that library, where X is the result. Activate only as a sorcery.', (R, m, ctx) => { afAct(R, ctx.line, '{5}, {T}', [cmd('af_underdark', { target: 'perm', filter: 'af:acp', good: false })], a => { a.cost.exileSelf = true; a.sorcery = true; }); });

// ===== Spells =====
clx('Target player sacrifices a creature of their choice. You gain life equal to that creature\'s toughness.', R => { R.spell = [cmd('af_vapors', { target: 'player' })]; });
clx('Exile the top seven cards of your library. Until end of turn, you may cast spells from among them.', R => { R.spell = [cmd('af_apex')]; });
clx('If ~ was cast from your hand, add ten mana of any one color.', R => { R.afApexMana = true; });
clx('Destroy target creature. Its controller loses life equal to its power plus its toughness.', R => { R.spell = [cmd('af_phthisis', { target: 'perm', filter: 'creature', good: false })]; });
clx('Exile target creature. You draw cards equal to that creature\'s power. At the beginning of your next upkeep, return that card to the battlefield under its owner\'s control. If you do, discard cards equal to that creature\'s toughness.', R => { R.spell = [cmd('af_vanish', { target: 'perm', filter: 'creature', good: false })]; });
clx('The next spell you cast this turn can be cast as though it had flash. When you next cast a spell this turn, put X +1/+1 counters on up to one target creature, where X is the mana value of that spell.', R => { R.spell = [cmd('af_avalanche')]; });
clx('When ~ enters, exile another target creature you control until ~ leaves the battlefield.', R => { R.etb.push(cmd('af_steedExile', { target: 'perm', filter: 'creature', mine: true, notSelf: true, good: true })); });
clx('Whenever ~ attacks, create a tapped and attacking token that\'s a copy of the exiled card, except it\'s an Illusion in addition to its other types. Sacrifice that token at end of combat.', R => { R.trig.push({ ev: 'attacks', fn: 'af_selfAttacks', effects: [cmd('af_steedAttack')] }); });
clx('Whenever a player casts an instant or sorcery spell, exile it instead of putting it into a graveyard as it resolves.', R => { R.afRodAbs = true; });
clx('{X}, {T}, Sacrifice ~: You may cast any number of spells from among cards exiled with ~ with total mana value X or less without paying their mana costs.', (R, m, ctx) => { afAct(R, ctx.line, '{X}, {T}', [cmd('af_rodCast', { n: 'X' })], a => { a.cost.sacSelf = true; }); });
clx('Until end of turn, permanents your opponents control gain "When ~ deals damage to the player who cast ~, sacrifice ~. You lose 2 life."', R => { R.spell = [cmd('af_rebuke')]; });
clx('When ~ enters and whenever an opponent loses the game, exile the top card of each player\'s library.', R => { R.etb.push(cmd('af_spoilsExile')); R.afSpoils = true; });
clx('During each player\'s turn, that player may play a land or cast a spell from among cards exiled with ~, and they may spend mana as though it were mana of any color to cast that spell. When they do, exile the top card of their library.', R => { R.afSpoils = true; });
clx('Each opponent exiles cards from the top of their library until they exile a nonland card. You may cast any number of spells from among those nonland cards without paying their mana costs.', R => { R.spell = [cmd('af_fevered')]; });
clx('Exile target creature. Until the end of your next turn, you may cast that card and you may spend mana as though it were mana of any color to cast that spell.', R => { R.spell = [cmd('af_hurl', { target: 'perm', filter: 'creature', good: false })]; });
clx('When ~ becomes level 2, look at the top three cards of your library. Put one of them into your hand and the rest into your graveyard.', R => { R.trig.push({ ev: 'levelUp', fn: 'af_selfLevel2', effects: [cmd('af_warlockL2')] }); });
clx('At the beginning of your end step, each opponent loses life equal to the life they lost this turn.', R => { R.trig.push({ ev: 'end', who: 'your', effects: [cmd('af_warlockEnd')] }); });
cl(/^Choose one —$/, (R, m, ctx) => {
    const b = [1, 2].map(k => String(ctx.lines[ctx.li + k] || '').replace(/^•\s*/, ''));
    if (/^Break Their Chains — Destroy target artifact\.$/.test(b[0]) && /^Interrogate Them — /.test(b[1])) { R.modes = [[{ t: 'destroy', target: 'perm', filter: 'artifact' }], [cmd('af_interrogate', { target: 'player', oppOnly: true })]]; R.modeN = { min: 1, max: 1 }; ctx.li += 2; return true; }
    return false;
});
cl(/^Whenever ~ enters or attacks, choose one or both —$/, (R, m, ctx) => {
    const b = [1, 2].map(k => String(ctx.lines[ctx.li + k] || '').replace(/^•\s*/, ''));
    if (!/base power and toughness 7\/7 until end of turn\.$/.test(b[0]) || !/base power and toughness 1\/1 until end of turn\.$/.test(b[1])) return false;
    const modes = [[cmd('af_base77', { target: 'perm', filter: 'creature' })], [cmd('af_base11', { target: 'perm', filter: 'creature', good: false })]];
    const fx = [{ t: 'modal', n: 2, min: 1, modes }]; R.trig.push({ ev: 'enters', fn: 'af_selfEnters', effects: fx }, { ev: 'attacks', fn: 'af_selfAttacks', effects: fx });
    ctx.li += 2; return true;
});
