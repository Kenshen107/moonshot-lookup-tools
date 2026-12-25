// Spellslinger Duels - rules pack pc0: Commander precon plan, Round 0 (2026-12-16): wordings that many older Commander precons share.
// Engine pieces: spellslinger/15zz-pc0.js (CMD ids start with p0_). Line text uses the reader's "~" form.
// Every card is read exactly as printed: targets and modes are chosen as the spell is cast or the ability goes on the stack.

CMD_REWRITES.push(
    [/Exile the top three cards of your library\. Until your next end step, you may play those cards\./g, '§p0Riv.'],
    [/Look at the top five cards of your library\. Put one of those cards into your hand and the rest into your graveyard\./g, '§p0Dig.']
);
// ---- Sentence-level readers (used inside "Choose one" modes, so the whole Charm reads) ----
registerRules({
    name: 'pc0',
    effects: [
        // Naya Charm
        [/^return target card from a graveyard to its owner's hand$/i, () => cmd('p0_gyAnyHand')],
        [/^tap all creatures target player controls$/i, () => cmd('p0_tapAllOf', { target: 'player' })],
        // Bant Charm
        [/^put target creature on the bottom of its owner's library$/i, () => ({ t: 'toBottomOwn', target: 'creature' })],
        // Sultai Charm
        [/^destroy target monocolored creature$/i, () => ({ t: 'destroy', target: 'perm', filter: 'p0:monoCreature' })],
        // Temur Charm
        [/^creatures with power 3 or less can't block this turn$/i, () => cmd('p0_smallNoBlock')],
        // Riveteers Charm
        [/^target opponent sacrifices a creature or planeswalker they control with the greatest mana value among creatures and planeswalkers they control$/i, () => cmd('p0_riveteers', { target: 'player', oppOnly: true })],
        [/^§p0Riv$/, () => cmd('p0_riveteersExile')],
        [/^exile target player's graveyard$/i, () => cmd('p0_exileGyOf', { target: 'player' })],
        // Brokers Charm
        [/^(?:it|~) deals damage equal to its power to target creature or planeswalker an opponent controls$/i, () => ({ t: 'biteDmg', target: 'perm', filter: 'creature or planeswalker', theirs: true, notPrev: true })],
        // Maestros Charm
        [/^§p0Dig$/, () => cmd('p0_dig5')],
        [/^~ deals 5 damage to target creature or planeswalker$/i, () => ({ t: 'dmg', n: 5, target: 'perm', filter: 'creature or planeswalker' })],
        // Obscura Charm
        [/^return target multicolored permanent card with mana value 3 or less from your graveyard to the battlefield tapped$/i, () => ({ t: 'regrow', what: 'p0:multiMv3', bf: true, tapped: true })],
        // Merciless Eviction
        [/^exile all planeswalkers$/i, () => ({ t: 'wipe', how: 'exile', what: 'planeswalkers' })],
        // Scaretiller
        [/^(?:you may )?put a land card from your hand onto the battlefield tapped$/i, () => cmd('p0_handLand')],
        [/^return target land card from your graveyard to the battlefield tapped$/i, () => ({ t: 'regrow', what: 'land', bf: true, tapped: true })]
    ],
    triggers: [],
    examples: []
});

// ---- Whole lines ----
// Vow cycle (Duty, Malice, Flight, Wildness, Lightning): the aura's controller is safe from the enchanted creature
cl(/^Enchanted creature gets \+(\d+)\/\+(\d+)(?:, has | and has )([a-z ]+), and can't attack you or planeswalkers you control\.$/, (R, m) => {
    const kw = splitKw(m[3]); if (!allKnown(kw)) return false;
    R.buff = { p: +m[1], q: +m[2], kw }; R.p0Vow = true;
});
// Soul Snare
clx("{W}, Sacrifice ~: Exile target creature that's attacking you or a planeswalker you control.", (R, m, ctx) => { act(R, ctx.line, '{W}, Sacrifice ~', [{ t: 'exile', target: 'perm', filter: 'p0:attackingMe' }]); });
// Terastodon
clx('When ~ enters, you may destroy up to three target noncreature permanents. For each permanent put into a graveyard this way, its controller creates a 3/3 green Elephant creature token.', R => { R.etb.push(cmd('p0_terastodon', { multi: 'p0tera' })); });
// Fell the Mighty
clx("Destroy all creatures with power greater than target creature's power.", R => { R.spell = [cmd('p0_fell', { target: 'creature' })]; });
// Oreskos Explorer
clx('When ~ enters, search your library for up to X Plains cards, where X is the number of players who control more lands than you. Reveal those cards, put them into your hand, then shuffle.', R => { R.etb.push(cmd('p0_oreskos')); });
// Heirloom Blade
clx('Whenever equipped creature dies, you may reveal cards from the top of your library until you reveal a creature card that shares a creature type with it. Put that card into your hand and the rest on the bottom of your library in a random order.', R => { R.trig.push({ ev: 'dies', host: true, effects: [cmd('p0_heirloom')] }); });
// Skullwinder
clx('When ~ enters, return target card from your graveyard to your hand, then choose an opponent. That player returns a card from their graveyard to their hand.', R => { R.etb.push(cmd('p0_skullwinder')); });
// Tribute to the Wild
clx('Each opponent sacrifices an artifact or enchantment of their choice.', R => { R.spell = [cmd('p0_tribute')]; });
// Orzhov Advokist
clx('At the beginning of your upkeep, each player may put two +1/+1 counters on a creature they control. If a player does, creatures that player controls can\'t attack you or planeswalkers you control until your next turn.', R => { R.trig.push({ ev: 'upkeep', who: 'your', effects: [cmd('p0_advokist')] }); });
// Great Oak Guardian
clx('When ~ enters, creatures target player controls get +2/+2 until end of turn. Untap them.', R => { R.etb.push(cmd('p0_oak')); });
// Hex
clx('Destroy six target creatures.', R => { R.spell = [cmd('p0_hex', { multi: 'p0hex' })]; R.p0Hex = true; });
// Phyrexian Rebirth
clx('Destroy all creatures, then create an X/X colorless Phyrexian Horror artifact creature token, where X is the number of creatures destroyed this way.', R => { R.spell = [cmd('p0_rebirth')]; });
// Marshal's Anthem (the +1/+1 line is already read; the multikicker is a cost)
clx('When ~ enters, return up to X target creature cards from your graveyard to the battlefield, where X is the number of times ~ was kicked.', R => { R.etb.push(cmd('p0_anthem')); });
// Molten Slagheap
clx('{1}, Remove X storage counters from ~: Add X mana in any combination of {B} and/or {R}.', (R, m, ctx) => { act(R, ctx.line, '{1}', [cmd('p0_slagheap')]); });
// Cold-Eyed Selkie
clx('Whenever ~ deals combat damage to a player, you may draw that many cards.', R => { R.trig.push({ ev: 'hitPlayer', effects: [cmd('p0_selkie')] }); });
// Comet Storm (X, multikicker {1}): one target, and another for each kick, chosen as it is cast
clx('Choose any target, then choose another target for each time ~ was kicked. ~ deals 97 damage to each of them.', R => { R.spell = [cmd('p0_comet', { n: 'X', multi: 'p0comet' })]; });
// Bloodthirsty Blade
clx('Equipped creature gets +2/+0 and is goaded.', R => { goadBuff(R, 2, 0); R.p0NoEquip = true; });
clx('{1}: Attach ~ to target creature an opponent controls. Activate only as a sorcery.', (R, m, ctx) => { act(R, ctx.line, '{1}', [{ t: 'attachSelf', target: 'creature', theirs: true }], a => { a.sorcery = true; }); });
