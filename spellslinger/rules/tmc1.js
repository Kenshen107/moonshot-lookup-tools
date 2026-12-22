// Spellslinger Duels - rules pack tmc1 (2026-12-22): the Teenage Mutant Ninja Turtles Commander deck "Turtle Power!" (TMC), 17 cards. Engine: 15zz-tmc1.js (CMD ids start with tm_).
// Line text uses the reader's "~" form; "97" stands for X. Targets and modes are chosen as the spell is cast (PRE_CMD).

// ===== Here Comes a New Hero! =====
clx('Target player draws 97 cards. Create a token that\'s a copy of up to one target creature with mana value 97 or less.', R => { R.spell = [cmd('tm_hero', { n: 'X' })]; });

// ===== Krang, the All-Powerful =====
clx('If a player drawing a card causes a triggered ability of a permanent you control to trigger, that ability triggers an additional time.', R => { R.tmKrang = true; });
clx('Whenever a player draws their second card each turn, put a +1/+1 counter on ~.', R => { R.trig.push({ ev: 'draw', fn: 'anySecondDraw', effects: [cmd('tm_krangCounter')] }); });

// ===== Swift Demise =====
clx('~ deals 1 damage to target creature. Then destroy each creature you don\'t control that was dealt damage this turn.', R => { R.spell = [cmd('tm_demise', { target: 'creature', good: false })]; });

// ===== Electric Seaweed =====
clx('When ~ enters, until end of turn, whenever another creature dies, ~ deals 1 damage to each non-Wall creature.', R => { R.etb.push(cmd('tm_seaweed')); });

// ===== Fast Forward =====
clx('Goad all creatures your opponents control.', R => { R.spell = [cmd('tm_fastForward')]; });

// ===== Shellshock =====
clx('For each opponent, choose up to one target creature that player controls. ~ deals 97 damage to each of those creatures. You create a Mutagen token for each creature dealt damage this way.', R => { R.spell = [cmd('tm_shellshock', { n: 'X' })]; });

// ===== Special Move =====
cl(/^Choose two —$/, (R, m, ctx) => {
    const b = []; let j = ctx.li + 1;
    while (j < ctx.lines.length && ctx.lines[j].startsWith('•')) b.push(ctx.lines[j++]);
    const nm = '(?:[A-Z][A-Za-z\' -]* — )?';
    if (b.length !== 3 || !new RegExp(`^•\\s*${nm}Destroy target artifact\\.$`).test(b[0]) || !new RegExp(`^•\\s*${nm}Put two \\+1\\/\\+1 counters on target attacking or blocking creature you control\\.$`).test(b[1]) || !new RegExp(`^•\\s*${nm}Target creature you control deals damage equal to its power to any other target\\. Then sacrifice it\\.$`).test(b[2])) return false;
    ctx.li = j - 1; R.spell = [cmd('tm_special')];
});

// ===== High Score =====
clx('At the beginning of your end step, draw a card if you control a creature with the greatest power among creatures on the battlefield.', R => { R.trig.push({ ev: 'end', who: 'your', effects: [cmd('tm_highScore')] }); });

// ===== Level Up =====
clx('When ~ enters, put a +1/+1 counter on enchanted creature.', R => { R.etb.push(cmd('tm_levelEnters')); });
clx('Enchanted creature has "Whenever ~ attacks, double the number of +1/+1 counters on it. Then if it has power 10 or greater, draw a card."', R => { R.tmLevelUp = true; });

// ===== Ninja Pizza =====
clx('Foods you control have "{T}, Sacrifice ~: Add one mana of any color."', R => { R.tmNinjaPizza = true; });
clx('At the beginning of your second main phase, create a Food token.', R => { R.trig.push({ ev: 'main2', fn: 'tm_myMain2', effects: [{ t: 'artToken', n: 1, kind: 'food' }] }); });

// ===== Double Jump // Flying Kick (fuse) =====
clx('Put a flying counter on target creature you control. Until end of turn, it has base power and toughness 5/5.', R => { R.spell = (R.spell || []).concat([cmd('tm_jump')]); });
cl(/^Target creature you control deals damage equal to its power to target creature an opponent controls\.$/, R => { R.spell = (R.spell || []).concat([cmd('tm_kick')]); });
cl(/^Fuse$/, R => { R.tmFuse = true; });

// ===== Exploding Barrel =====
clx('{T}: Add one mana of any color. Put a pressure counter on ~.', R => { R.mana = { colors: COLORS.slice(), n: 1, tmBarrel: true }; });
cl(/^\{8\}, \{T\}, Sacrifice ~: (?:It|~) deals 20 damage to target creature\. This ability costs \{1\} less to activate for each pressure counter on ~\. Activate only as a sorcery\.$/i, (R, m, ctx) => {
    const a = parseActivated('{8}, {T}, Sacrifice ~: ~ deals 20 damage to target creature. Activate only as a sorcery.', R);
    a.text = ctx.line; a.lessPer = { n: 1, what: 'pressure counters on ~' }; R.acts.push(a);
});

// ===== Roadkill Rodney =====
clx('Whenever ~ deals combat damage to a player, create a Mutagen token.', R => { R.trig.push({ ev: 'hitPlayer', effects: [{ t: 'artToken', n: 1, kind: 'mutagen' }] }); });

// ===== Biogenic Ooze =====
clx('At the beginning of your end step, put a +1/+1 counter on each Ooze you control.', R => { R.trig.push({ ev: 'end', who: 'your', effects: [cmd('tm_oozeCounters')] }); });

// ===== Lita, Little Orphan Amphibian =====
cl(/^Whenever another creature you control enters, choose one that hasn't been chosen this turn\.$/, (R, m, ctx) => {
    const b = []; let j = ctx.li + 1;
    while (j < ctx.lines.length && ctx.lines[j].startsWith('•')) b.push(ctx.lines[j++]);
    if (b.length !== 3 || !/^•\s*Put a \+1\/\+1 counter on ~\.$/.test(b[0]) || !/^•\s*Create a Food token\.$/.test(b[1]) || !/^•\s*Scry 1\.$/.test(b[2])) return false;
    ctx.li = j - 1; R.trig.push({ ev: 'enters', fn: 'tm_myOtherCreatureEnters', effects: [cmd('tm_lita')] });
});

// ===== Everything Pizza =====
clx('{2}{W}{U}{B}{R}{G}, {T}, Sacrifice ~: Target player gains 3 life and draws a card. Each of your opponents discards a card. ~ deals 3 damage to any target. Put three +1/+1 counters on up to one target creature.', (R, m, ctx) => {
    act(R, ctx.line, '{2}{W}{U}{B}{R}{G}, {T}, Sacrifice ~', [cmd('tm_everythingPizza')]);
});

// ===== Turtle Lair =====
clx('{3}, {T}: Target Ninja or Turtle can\'t be blocked this turn.', (R, m, ctx) => {
    act(R, ctx.line, '{3}, {T}', [{ t: 'pump', p: 0, q: 0, kw: ['unblockable'], target: 'creature', filter: 'tm:ninjaOrTurtle', good: true }]);
});

// ===== Turtle Lair (the mana line; the unrestricted {C} stays free) =====
clx('{T}: Add one mana of any color. Spend this mana only to cast a Ninja or Turtle spell.', R => { R.mana = { colors: ['C', ...COLORS], n: 1, fixed: false, limit: { test: 'type:(Ninja|Turtle)', free: ['C'], tmSpellOnly: true } }; });
