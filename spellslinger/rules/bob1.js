// Spellslinger Duels - rules pack bob1 (2026-12-22): the Bob, Reluctant HYDRA Agent Commander deck (player report: "Return / drain trigger did not happen").
// Engine: 15zz-bob1.js (CMD ids start with bb_). Line text uses the reader's "~" form.

CMD_REWRITES.push(
    [/Each player sacrifices a creature token of their choice\./g, '§bbSacTok.'],
    [/Each player sacrifices a nontoken creature of their choice\./g, '§bbSacNon.'],
    [/Each player sacrifices an enchantment of their choice\./g, '§bbSacEnch.']
);
registerRules({
    name: 'bob1',
    effects: [
        [/^§bbSacTok$/, () => cmd('bb_eachSac', { kind: 'token' })],
        [/^§bbSacNon$/, () => cmd('bb_eachSac', { kind: 'nontoken' })],
        [/^§bbSacEnch$/, () => cmd('bb_eachSac', { kind: 'enchantment' })]
    ],
    triggers: [],
    examples: []
});

// ===== Bob, Reluctant HYDRA Agent =====
clx('Whenever ~ attacks alone, return him to his owner\'s hand. If you do, each opponent loses 2 life and you gain 2 life.', R => { R.trig.push({ ev: 'attacks', fn: 'bb_aloneSelf', effects: [cmd('bb_bob')] }); });

// ===== Imp's Mischief =====
clx('Change the target of target spell with a single target. You lose life equal to that spell\'s mana value.', R => { R.spell = [cmd('bb_imp', { target: 'spell', filter: 'bb:single' })]; });

// ===== Bloodchief Ascension =====
clx('At the beginning of each end step, if an opponent lost 2 or more life this turn, you may put a quest counter on ~.', R => { R.trig.push({ ev: 'end', who: 'each', fn: 'bb_ascEnd', effects: [cmd('bb_ascQuest')] }); });
clx('Whenever a card is put into an opponent\'s graveyard from anywhere, if ~ has three or more quest counters on it, you may have that player lose 2 life. If you do, you gain 2 life.', R => { R.dsGyWatch = true; R.trig.push({ ev: 'gyEnter', fn: 'bb_ascGy', effects: [cmd('bb_ascDrain')] }); });

// ===== Fire Navy Trebuchet =====
clx('Whenever you attack, create a 2/1 colorless Construct artifact creature token with flying named Ballistic Boulder that\'s tapped and attacking. Sacrifice that token at the beginning of the next end step.', R => { R.trig.push({ ev: 'attacks', fn: 'bb_youAttack', effects: [cmd('bb_boulder')] }); });

// ===== Leech Collector // Bloodletting and Scheming Silvertongue // Sign in Blood (the back spells are read from the card's other face) =====
clx('Whenever you gain life for the first time each turn, ~ becomes prepared.', R => { R.trig.push({ ev: 'gainLife', fn: 'bb_firstGain', effects: [cmd('prepare')] }); });
clx('At the beginning of your second main phase, if you gained 2 or more life this turn, ~ becomes prepared.', R => { R.trig.push({ ev: 'main2', fn: 'bb_main2Gain2', effects: [cmd('prepare')] }); });

// ===== Ninja Teen (Class) =====
clx('Whenever a creature you control leaves the battlefield, each opponent loses 1 life.', R => { R.trig.push({ ev: 'leaves', anyLeave: true, fn: 'bb_myCreatureLeaves', effects: [cmd('bb_loseOpp1')] }); });
clx('Creature cards in your graveyard have sneak {3}{B}.', R => { R.lvlFlags = (R.lvlFlags || []).concat('sneakGrant'); });
clx('You may cast creature spells from your graveyard using their sneak abilities.', R => { R.lvlFlags = (R.lvlFlags || []).concat('sneakGrant'); });

// ===== Gaius van Baelsar: the three "each player sacrifices" modes are the sentence readers above =====

// ===== Tinybones Joins Up =====
clx('When ~ enters, any number of target players each discard a card.', R => { R.etb.push(cmd('bb_tinyDiscard')); });
clx('Whenever a legendary creature you control enters, any number of target players each mill a card and lose 1 life.', R => { R.trig.push({ ev: 'enters', fn: 'bb_myLegendEnters', effects: [cmd('bb_tinyMill')] }); });
// Bone Miser (player report, 2026-12-28): the three discard lines
clx('Whenever you discard a creature card, create a 2/2 black Zombie creature token.', R => { R.trig.push({ ev: 'discarded', fn: 'cb_myCreatureDiscard', effects: parseEffects('Create a 2/2 black Zombie creature token.') }); });
clx('Whenever you discard a land card, add {B}{B}.', R => { R.trig.push({ ev: 'discarded', fn: 'discardedLand', effects: parseEffects('Add {B}{B}.') }); });
clx('Whenever you discard a noncreature, nonland card, draw a card.', R => { R.trig.push({ ev: 'discarded', fn: 'miserSpell', effects: parseEffects('Draw a card.') }); });
