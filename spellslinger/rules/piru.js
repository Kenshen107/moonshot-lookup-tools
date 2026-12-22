// Spellslinger Duels - rules pack: Piru, the Volatile Mardu deck (2026-12-02, owner pasted the list).
// Wordings only; engine pieces are in 15zn-piru.js (CMD ids start with pr_). Uses cl / clx / cmd / act from rules/cmdr.js.
// Line text must use the reader's "~" form.
// Akroan Horse
clx('When ~ enters, an opponent gains control of it.', R => { R.etb.push(cmd('pr_horseGive')); });
clx('At the beginning of your upkeep, each opponent creates a 1/1 white Soldier creature token.', R => { R.trig.push({ ev: 'upkeep', who: 'your', effects: [cmd('pr_oppTokens', { n: 1, p: 1, q: 1, tname: 'white Soldier' })] }); });
// Athreos, Shroud-Veiled
clx('At the beginning of your end step, put a coin counter on another target creature.', R => { R.trig.push({ ev: 'end', who: 'your', effects: [cmd('pr_coin')] }); });
clx('Whenever a creature with a coin counter on it dies or is put into exile, return that card to the battlefield under your control.', R => { R.prAthreos = true; });
// Benevolent Offering
clx('Choose an opponent. You and that player each create three 1/1 white Spirit creature tokens with flying.', R => { R.spell = [cmd('pr_offering')]; });
clx('Choose an opponent. You gain 2 life for each creature you control and that player gains 2 life for each creature they control.', R => { /* part of pr_offering */ });
// Call the Coppercoats
cl(/^~ costs \{1\}\{W\} more to cast for each target beyond the first\.$/, R => { R.multikicker = parseCost('{1}{W}'); R.strive = true; });
clx('Choose any number of target opponents. Create X 1/1 white Human Soldier creature tokens, where X is the number of creatures those opponents control.', R => { R.spell = [cmd('pr_coppercoats')]; });
// Entrapment Maneuver
clx('Target player sacrifices an attacking creature of their choice. You create X 1/1 white Soldier creature tokens, where X is that creature\'s toughness.', R => { R.spell = [cmd('pr_entrap', { target: 'player', oppOnly: true, good: false })]; });
// Fire Covenant
clx('~ deals X damage divided as you choose among any number of target creatures.', R => { R.spell = [cmd('pr_covenant', { n: 97 })]; });
// Germinate Recruits
clx('Create X 2/2 colorless Wizard Soldier creature tokens named Cadet, where X is the amount of life you gained this turn.', R => { R.spell = [cmd('pr_cadets')]; });
// Goblin Spymaster
clx('At the beginning of each opponent\'s end step, that player creates a 1/1 red Goblin creature token with "Creatures you control attack each combat if able."', R => { R.trig.push({ ev: 'end', who: 'each', fn: 'pr_oppEnd', effects: [cmd('pr_spyToken')] }); });
clx('Creatures you control attack each combat if able.', R => { R.prAllAttack = true; });
// Kambal, Profiteering Mayor
clx('Whenever one or more tokens your opponents control enter, for each of them, create a tapped token that\'s a copy of it. This ability triggers only once each turn.', R => { R.trig.push({ ev: 'tokenMade', who: 'each', fn: 'pr_oppTokenMade', once: 'pr_kambal', effects: [cmd('pr_kambalCopy')] }); });
clx('Whenever one or more tokens you control enter, each opponent loses 1 life and you gain 1 life.', R => { R.trig.push({ ev: 'tokenMade', who: 'each', fn: 'pr_myTokenMade', effects: [{ t: 'drain', n: 1 }, { t: 'gain', n: 1 }] }); });
// Ob Nixilis, the Adversary
clx('Casualty X. The copy isn\'t legendary and has starting loyalty X.', R => { R.casualty = 1; R.prCasX = true; });
CMD_REWRITES.push([/Draw cards equal to the greatest power among creatures you control\. You lose life equal to the number of cards drawn this way\./g, '§prDeathDraw.']);
CMD_REWRITES.push([/Each opponent loses 2 life unless they discard a card\. If you control a Demon or Devil, you gain 2 life\./g, '§prObPlus.']);
// Echo of Death's Wail (Tribute to Horobi's back face)
clx('When ~ enters, gain control of all Rat tokens.', R => { R.etb.push(cmd('pr_ratsGain')); });
// Plague of Vermin
clx('Starting with you, each player may pay any amount of life. Repeat this process until no one pays life. Each player creates a 1/1 black Rat creature token for each 1 life they paid this way.', R => { R.spell = [cmd('pr_plague')]; });
// Stuffy Doll
clx('As ~ enters, choose a player.', (R, m, ctx) => { if (ctx.card.name !== 'Stuffy Doll') return false; R.prDoll = true; R.etb.push(cmd('pr_dollChoose')); });
clx('Whenever ~ is dealt damage, it deals that much damage to the chosen player.', R => { R.prDoll = true; });
clx('{T}: ~ deals 1 damage to itself.', (R, m, ctx) => { act(R, ctx.line, '{T}', [cmd('pr_dollSelf')]); });
// The Queen of Dale
clx('Whenever an opponent casts their first noncreature spell each turn, you recruit.', R => { R.trig.push({ ev: 'cast', who: 'any', fn: 'pr_firstNoncreature', effects: [cmd('hg_recruit')] }); });
// Yes Man, Personal Securitron
clx('{T}: Target opponent gains control of ~. When they do, you draw two cards and put a quest counter on ~. Activate only during your turn.', (R, m, ctx) => { act(R, ctx.line, '{T}', [cmd('pr_yesMan', { target: 'player', oppOnly: true })], a => { a.prYes = true; }); });
clx('Wild Card — When ~ leaves the battlefield, its owner creates a tapped 1/1 white Soldier creature token for each quest counter on it.', R => { R.trig.push({ ev: 'leaves', fn: 'pr_selfLeaves', effects: [cmd('pr_wildCard')] }); });
clx('When ~ leaves the battlefield, its owner creates a tapped 1/1 white Soldier creature token for each quest counter on it.', R => { R.trig.push({ ev: 'leaves', fn: 'pr_selfLeaves', effects: [cmd('pr_wildCard')] }); });
// Zurgo, Thunder's Decree
clx('During your end step, Warrior tokens you control have "~ can\'t be sacrificed."', R => { R.prWarriorKeep = true; });
registerRules({
    name: 'piru',
    effects: [
        [/^§prObPlus$/, () => cmd('pr_obPlus')],
        [/^that spell gains deathtouch and lifelink$/i, () => cmd('pr_spellDtLl')],
        [/^each opponent creates (?:a|one) 1\/1 ((?:white|black|red|green|blue) [a-z ]+?) creature token$/i, m => cmd('pr_oppTokens', { n: 1, p: 1, q: 1, tname: m[1].toLowerCase() })],
        [/^§prDeathDraw$/, () => cmd('pr_deathDraw')],
        [/^each opponent creates 97 minus one 2\/2 white Samurai creature tokens with vigilance$/i, () => cmd('pr_oppTokens', { n: 97, minus: 1, p: 2, q: 2, tname: 'white Samurai', kw: ['vigilance'] })]
    ],
    triggers: [],
    lines: []
});
