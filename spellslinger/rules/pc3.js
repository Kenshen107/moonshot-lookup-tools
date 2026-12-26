// Spellslinger Duels - rules pack pc3: Commander precon plan, Round 3 (2026-12-17): Eldrazi Incursion (M3C), Mishra's Burnished Banner (BRC),
// Chaos Incarnate (SCD), Built From Scratch (C14) and Counterpunch (CMD).
// Engine: 15zz-pc3.js (CMD ids start with p3_). Line text uses the reader's "~" form; "97" stands for X; "−" is the real minus sign.

registerRules({
    name: 'pc3',
    effects: [],
    triggers: [],
    examples: []
});

// ===== Eldrazi Incursion (M3C) =====
clx('Whenever ~ or another colorless creature you control dies, you get an experience counter.', R => { R.trig.push({ ev: 'dies', fn: 'p3_colorlessDies', effects: [cmd('p2_experience')] }); });
clx('{W}{U}{B}{R}{G}: Creatures you control get +X/+X until end of turn, where X is the number of experience counters you have. Scions and Spawns you control gain indestructible and annihilator 1 until end of turn.', (R, m, ctx) => { act(R, ctx.line, '{W}{U}{B}{R}{G}', [cmd('p3_azlask')]); });
clx('When ~ enters, sacrifice any number of creatures each with base power or toughness 1 or less. Create that many 4/4 colorless Eldrazi Angel creature tokens with flying and vigilance.', R => { R.etb.push(cmd('p3_aberration')); });
clx('At the beginning of combat on your turn, switch the power and toughness of each of any number of target creatures until end of turn.', R => { R.trig.push({ ev: 'combat', effects: [cmd('p3_switch', { multi: 'p3switch' })] }); });
clx('+1: Exile the top card of your library face down and look at it. Create a 2/2 colorless Spirit creature token. When that token leaves the battlefield, put the exiled card into your hand.', (R, m, ctx) => { R.acts.push({ loyalty: 1, effects: [cmd('p3_ugin')], text: ctx.line, sorcery: true }); });
clx('−3: Destroy target permanent that\'s one or more colors.', (R, m, ctx) => { R.acts.push({ loyalty: -3, effects: [{ t: 'destroy', target: 'perm', filter: 'p3:colored' }], text: ctx.line, sorcery: true }); });
clx('Scry X, where X is the greatest mana value among permanents you control, then draw three cards.', R => { R.spell = [cmd('p3_insight')]; });
clx('Whenever you cast an Eldrazi creature spell with mana value 7 or greater, you may exile ~ from your graveyard. If you do, ~ deals 5 damage to each creature.', R => { R.p3KozReturn = true; });
clx('When you cast ~, you may pay {C}. If you do, create a 1/1 colorless Eldrazi Scion creature token for each nontoken creature that died under your control this turn. Those tokens have "Sacrifice ~: Add {C}."', R => { R.p3Redeemer = true; });
cl(/^Emerge (\{[^ ]+)$/, (R, m) => { R.alt = { mana: parseCost(m[1]), life: 0, exile: null, cond: null, text: `cast it with emerge (${m[1]}, sacrificing a creature)`, p3Emerge: true }; });
clx('When ~ enters, you may put two cards your opponents own from exile into their owners\' graveyards. If you do, counter target spell.', R => { R.etb.push(cmd('p3_nullifier', { target: 'spell' })); });
clx('{1}, {T}, Sacrifice ~: Destroy target nonbasic land. Activate only if an opponent controls four or more lands.', (R, m, ctx) => { act(R, ctx.line, '{1}, {T}, Sacrifice ~', [{ t: 'destroy', target: 'perm', filter: 'p3:nonbasicLand' }], a => { a.onlyIf = 'p3: an opponent controls four or more lands'; }); });
clx('Look at the top five cards of your library. You may reveal a colorless card from among them and put it into your hand. Then put the rest on the bottom of your library in any order.', R => { R.spell = [cmd('p3_stirrings')]; });

// ===== Mishra's Burnished Banner (BRC) =====
DS_FIRST_CL = new RegExp(DS_FIRST_CL.source.replace(/\)\$$/, '|\\{1\\}\\{R\\}, Sacrifice an artifact: Choose one \u2014|Choose two \u2014)$'));
clx('{X}{B}: Put target artifact or creature card with mana value X from an opponent\'s graveyard onto the battlefield tapped under your control. Then that player mills X cards.', (R, m, ctx) => { const a = parseActivated('{X}{B}: Draw X cards.', R); a.effects = [cmd('p3_geth', { n: 'X' })]; a.text = ctx.line; R.acts.push(a); });
clx('At the beginning of combat on your turn, you may have target noncreature artifact you control become a 0/0 artifact creature. If you do, put four +1/+1 counters on it.', R => { R.trig.push({ ev: 'combat', effects: [cmd('p3_elders', { target: 'perm', filter: 'p3:myNoncreatureArtifact', mine: true, good: true })] }); });
clx('{2}, {T}: Copy target triggered ability you control. You may choose new targets for the copy.', (R, m, ctx) => { act(R, ctx.line, '{2}, {T}', [cmd('fr_echo', { target: 'p3_myTrigger' })]); });
clx('Whenever one or more artifacts you control leave the battlefield during your turn, create a 1/1 colorless Construct artifact creature token. This ability triggers only once each turn.', R => { R.trig.push({ ev: 'p3artLeft', fn: 'p3_myTurnArtLeft', once: 'p3OniAnvil', effects: [{ t: 'token', n: 1, p: 1, q: 1, name: 'colorless Construct', artifact: true, kw: [], text: '' }] }); });
clx('Whenever you activate an ability of an artifact or creature that isn\'t a mana ability, if one or more permanents were sacrificed to activate it, you may copy that ability. You may choose new targets for the copy.', R => { R.p3Ashnod = true; });
clx('~ gets +X/+0, where X is the greatest mana value among artifacts you control.', R => { R.p3Raker = true; });
clx('Whenever ~ deals combat damage to a player, you may reveal that many cards from the top of your library. Put an artifact card revealed this way into your hand and the rest into your graveyard.', R => { R.trig.push({ ev: 'hitPlayer', effects: [cmd('p3_raker')] }); });
clx('You lose 97 life and create 97 tapped Powerstone tokens. Then all creatures get -1/-1 until end of turn for each artifact you control.', R => { R.spell = [cmd('p3_devast', { n: 'X' })]; });
cl(/^Artifact offering$/, (R, m, ctx) => { R.alt = { mana: parseCost(ctx.card.cost || ''), life: 0, exile: null, cond: null, text: 'cast it with artifact offering (sacrificing an artifact, at instant speed)', p3Offering: 'Artifact' }; });
clx('Creatures attacking your opponents have double strike.', R => { R.p3Blast = true; });
clx('Whenever a nontoken artifact you control is put into a graveyard from the battlefield, create a colorless artifact token named Scrap.', R => { R.trig.push({ ev: 'artifactToGy', fn: 'p3_myNontokenArtToGy', effects: [cmd('p3_scrap')] }); });
cl(/^\{1\}\{R\}, Sacrifice an artifact: Choose one —$/, (R, m, ctx) => {
    const bullets = []; let j = ctx.li + 1;
    while (j < ctx.lines.length && /^(?:•\s*)?(?:Put a \+1\/\+1 counter on|Goad target creature|Discard a card, then draw a card)/.test(ctx.lines[j])) bullets.push(ctx.lines[j++]);
    if (bullets.length !== 3) return false;
    ctx.li = j - 1;
    act(R, ctx.line, '{1}{R}', [{ t: 'modal', n: 1, modes: [
        [{ t: 'counters', n: 1, target: 'self' }, { t: 'pump', p: 0, q: 0, kw: ['menace'], target: 'self' }],
        [cmd('goadTarget', { target: 'creature', good: false })],
        [cmd('p3_rummage')]
    ] }], a => { a.cost.sacPerm = 'artifact'; });
});
clx('You may have ~ enter as a copy of any creature on the battlefield, except it\'s an artifact and it has "{T}: Add {U}."', R => { R.clone = { what: 'creature', addType: 'Artifact', addText: () => '{T}: Add {U}.' }; });
clx('{1}, {T}, Sacrifice another artifact: Reveal the top eight cards of your library. Put up to two noncreature artifact cards with total mana value less than or equal to the sacrificed artifact\'s mana value from among them onto the battlefield and the rest on the bottom of your library in a random order.', (R, m, ctx) => { act(R, ctx.line, '{1}, {T}', [cmd('p3_vat')], a => { a.cost.sacPerm = 'another artifact'; }); });
clx('Permanents you control have ward {2}.', R => { R.p3CrucibleWard = true; });
clx('At the beginning of your end step, mill two cards, then exile a nonland card at random from your graveyard. Copy it. You may cast the copy without paying its mana cost.', R => { R.trig.push({ ev: 'end', who: 'your', effects: [cmd('p3_crucible')] }); });

// ===== Chaos Incarnate (SCD) =====
clx('Each opponent chooses a creature card in their graveyard. Put those cards onto the battlefield under your control.', R => { R.spell = [cmd('p3_dredgeMire')]; });
cl(/^Choose two —$/, (R, m, ctx) => {
    const b = []; let j = ctx.li + 1;
    while (j < ctx.lines.length && ctx.lines[j].startsWith('•')) b.push(ctx.lines[j++]);
    if (b.length !== 4 || !/^•\s*Target player loses 97 life\.$/.test(b[0]) || !/^•\s*Return target creature card with mana value 97 or less from your graveyard to the battlefield\.$/.test(b[1]) || !/^•\s*Target creature gets -97\/-97 until end of turn\.$/.test(b[2]) || !/^•\s*Up to 97 target creatures gain fear until end of turn\./.test(b[3])) return false;
    ctx.li = j - 1; R.spell = [cmd('p3_profane', { n: 'X', multi: 'p3profane' })];
});
clx('Whenever ~ attacks, put target creature card from defending player\'s graveyard onto the battlefield under your control.', R => { R.trig.push({ ev: 'attacks', fn: 'p1_selfAttacks', effects: [cmd('p3_debaser')] }); });
clx('Each player sacrifices a creature of their choice. Create an X/X black Demon creature token with flying, where X is the total power of the creatures sacrificed this way.', R => { R.spell = [cmd('p3_reign')]; });
clx('Whenever ~ deals combat damage to a player, each opponent discards a card. Each player who discarded a card with the greatest mana value among cards discarded this way loses life equal to that mana value.', R => { R.trig.push({ ev: 'hitPlayer', effects: [cmd('p3_specter')] }); });
clx('At the beginning of each player\'s end step, if no creatures died this turn, ~ deals 4 damage to that player.', R => { R.trig.push({ ev: 'end', who: 'any', fn: 'p3_noCreatureDied', effects: [cmd('p3_hunter')] }); });
clx('Whenever a land you control enters, goad each creature target player controls.', R => { R.trig.push({ ev: 'landfall', effects: [cmd('p3_rager', { target: 'player', good: false })] }); });
clx('You may choose new targets for target instant or sorcery spell. Then copy that spell. You may choose new targets for the copy.', R => { R.spell = [cmd('p3_ricochet', { target: 'spell', filter: 'instant or sorcery' })]; });
clx('When ~ enters and at the beginning of your upkeep, choose a player at random. That player exiles an instant or sorcery card from their graveyard. Copy that card. You may cast the copy without paying its mana cost.', R => { R.etb.push(cmd('p3_devils')); R.trig.push({ ev: 'upkeep', who: 'your', effects: [cmd('p3_devils')] }); });
clx('At the beginning of your upkeep, draw a card unless target opponent sacrifices a creature of their choice or pays 3 life.', R => { R.trig.push({ ev: 'upkeep', who: 'your', effects: [cmd('p3_tormentor', { target: 'player', oppOnly: true, good: false })] }); });
clx('Draw a card, then each other player may draw a card. Whenever a card is drawn this way, ~ deals 5 damage to target opponent chosen at random from among your opponents.', R => { R.spell = [cmd('p3_explosion')]; });

// ===== Built From Scratch (C14) =====
clx('{T}: Choose target artifact a player controls and target artifact card in that player\'s graveyard. If both targets are still legal as this ability resolves, that player simultaneously sacrifices the artifact and returns the artifact card to the battlefield.', (R, m, ctx) => { act(R, ctx.line, '{T}', [cmd('p3_welder')]); });
clx('~ enters with three +1/+1 counters on it if you didn\'t cast it from your hand.', R => { R.p3Epoch = true; });
clx('When ~ dies, exile it with three time counters on it and it gains suspend.', R => { R.trig.push({ ev: 'dies', effects: [cmd('p3_epochDies')] }); });
clx('When ~ dies, create ~ the Returned, a legendary 5/5 colorless Goblin Golem artifact creature token.', R => { R.trig.push({ ev: 'dies', effects: [{ t: 'token', n: 1, p: 5, q: 5, name: 'colorless Goblin Golem', named: 'Tuktuk the Returned', legendary: true, artifact: true, kw: [], text: '' }] }); });
clx('~ deals 2 damage to each nonartifact creature.', R => { R.spell = [cmd('p3_whipflare')]; });
clx('Each player exiles all artifact cards from their graveyard, then sacrifices all artifacts they control, then puts all cards they exiled this way onto the battlefield.', R => { R.spell = [cmd('p3_scrapMastery')]; });
clx('For each player, ~ deals damage to that player and each creature that player controls equal to the number of creatures they control.', R => { R.spell = [cmd('p3_incite')]; });
clx('~ deals X damage divided as you choose among any number of target creatures, where X is the greatest amount of damage dealt by a source to a permanent or player this turn.', R => { R.spell = [cmd('p3_resonance', { multi: 'p3reso' })]; });
clx('Destroy target nonbasic land you don\'t control and target nonbasic land of an opponent\'s choice you don\'t control.', R => { R.spell = [cmd('p3_offeringLands')]; });
clx('~ deals 7 damage to target creature you don\'t control and 7 damage to target creature of an opponent\'s choice you don\'t control.', R => { R.spell.push(cmd('p3_offeringDmg')); R.p3OfferChoose = true; });
clx('{T}: Target permanent becomes an artifact in addition to its other types until end of turn.', (R, m, ctx) => { act(R, ctx.line, '{T}', [cmd('p3_liquimetal', { target: 'perm', filter: 'permanent', good: true })]); });
clx('Whenever a land\'s ability causes you to add one or more mana of the chosen color, add an additional one mana of that color.', R => { R.p3CagedSun = true; });
clx('{3}, {T}: Draw three cards. This ability costs {1} more to activate for each card in your hand.', (R, m, ctx) => { act(R, ctx.line, '{3}, {T}', [{ t: 'draw', n: 3 }], a => { a.p3MoreHand = true; }); });
clx('As ~ enters, choose two players.', R => { R.p3Feud = true; });
clx('If a source controlled by one of the chosen players would deal damage to the other chosen player or a permanent that player controls, that source deals double that damage to that player or permanent instead.', R => { /* part of the Bitter Feud reading above (15zz-pc3.js, damage wrapper) */ });
clx('When ~ enters, sacrifice it unless you return an untapped Mountain you control to its owner\'s hand.', R => { R.etb.push(cmd('p3_volcano')); R.p3Volcano = true; });

// ===== Counterpunch (CMD) =====
clx('{G}: Target creature with a +1/+1 counter on it gains reach until end of turn.', (R, m, ctx) => { act(R, ctx.line, '{G}', [{ t: 'pump', p: 0, q: 0, kw: ['reach'], target: 'perm', filter: 'p3:p1Counter', good: true }]); });
clx('{2}: ~ deals 1 damage to each creature with flying and each player. Any player may activate this ability.', (R, m, ctx) => { act(R, ctx.line, '{2}', [cmd('p3_squall')], a => { a.anyPlayer = true; a.arnSquall = true; }); });
clx('Whenever a creature you control enters, if that creature is 1/1, put two +1/+1 counters on it.', R => { R.trig.push({ ev: 'enters', fn: 'p3_my11Enters', effects: [cmd('p3_sigil')] }); });
clx('Sacrifice a creature: Put X +1/+1 counters on ~, where X is the sacrificed creature\'s power.', (R, m, ctx) => { act(R, ctx.line, '{0}', [cmd('p3_vishGrow')], a => { a.cost.sacPerm = 'creature'; }); });
clx('Remove all +1/+1 counters from ~: Target creature gets -1/-1 until end of turn for each +1/+1 counter removed this way.', (R, m, ctx) => { act(R, ctx.line, '{0}', [cmd('p3_vishKill', { target: 'creature', good: false })], a => { a.p3RemoveAll = true; }); });
clx('As an additional cost to cast creature spells, you may pay any amount of mana. If you do, that creature enters with that many additional +1/+1 counters on it.', R => { R.p3Chorus = true; });
clx('Starting with you, each player may pay any amount of mana. Each player creates X 1/1 white Soldier creature tokens, where X is the total amount of mana paid this way.', R => { R.spell = [cmd('p3_alliance')]; });
clx('Destroy target nonblack creature. It can\'t be regenerated. Create X 1/1 green Saproling creature tokens, where X is that creature\'s mana value.', R => { R.spell = [cmd('p3_deathMutation', { target: 'perm', filter: 'p3:nonblackCreature', good: false })]; });
clx('Put any number of target creature cards from your graveyard on top of your library.', R => { R.spell = [cmd('p3_feast', { multi: 'p3feast' })]; });
clx('If a white creature is attacking, you may pay {B}{B} rather than pay ~\'s mana cost.', R => { R.alt = { mana: parseCost('{B}{B}'), life: 0, exile: null, cond: 'p3: a white creature is attacking', text: 'cast it for {B}{B} (a white creature is attacking)' }; });
clx('Exile target attacking creature. Create a token that\'s a copy of that creature. Exile it at the beginning of the next end step.', R => { R.spell = [cmd('p3_nemesis', { target: 'perm', filter: 'p3:attackingCreature', good: false })]; });
clx('If a noncreature permanent under your control was destroyed this turn by a spell or ability an opponent controlled, you may pay {G} rather than pay ~\'s mana cost.', R => { R.alt = { mana: parseCost('{G}'), life: 0, exile: null, cond: 'p3: a noncreature permanent of yours was destroyed by an opponent this turn', text: 'cast it for {G} (a noncreature permanent of yours was destroyed by an opponent this turn)' }; });
clx('{1}, {T}: ~ deals 1 damage to any target. That permanent\'s controller or that player creates a 1/1 green Squirrel creature token.', (R, m, ctx) => { act(R, ctx.line, '{1}, {T}', [cmd('p3_catapult', { target: 'any', good: false })]); });
clx('{2}: Exile target creature card from a graveyard. Create a 1/1 green Saproling creature token.', (R, m, ctx) => { act(R, ctx.line, '{2}', [cmd('p3_necro')]); });
