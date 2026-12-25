// Spellslinger Duels - rules pack onc1 (2026-12-24): Phyrexia: All Will Be One Commander decks (ONC): Corrupting Influence and Rebellion Rising. Engine: 15zz-onc1.js (CMD ids start with on_).
const onMite = n => ({ t: 'token', n, p: 1, q: 1, name: 'colorless Phyrexian Mite', artifact: true, kw: [], text: 'Toxic 1\n~ can\'t block.' });
// "Flying, vigilance, toxic 2": a keyword line that ends in (or holds) toxic N
cl(/^(?:[A-Za-z ]+, )*toxic \d+(?:, [A-Za-z ]+)*$/i, (R, m, ctx) => {
    const parts = ctx.line.split(', ').map(s => s.trim().toLowerCase()); const kws = [];
    for (const p of parts) { const t = p.match(/^toxic (\d+)$/); if (t) R.toxic = Number(t[1]); else if (KEYWORDS.includes(p)) kws.push(p); else return false; }
    kws.forEach(k => R.kw.add(k));
});
// ===== Corrupting Influence =====
clx('At the beginning of your end step, each opponent who has three or more poison counters exiles the top card of their library face down. You may look at and play those cards for as long as they remain exiled, and you may spend mana as though it were mana of any color to cast those spells.', R => { R.trig.push({ ev: 'end', who: 'your', effects: [cmd('on_ixhel')] }); });
clx('Whenever one or more creatures you control deal combat damage to one or more players, proliferate.', R => { R.trig.push({ ev: 'hitPlayer', fn: 'on_myHit', effects: [cmd('on_proliferate')] }); });
clx('When ~ dies, exile it. When you do, return up to X target cards from your graveyard to your hand, where X is the number of opponents who have three or more poison counters.', R => { R.trig.push({ ev: 'dies', effects: [cmd('on_retriever')] }); });
clx('When ~ enters, each player gets a poison counter.', R => { R.etb.push(cmd('on_rats')); });
clx('~ gets +1/+1 for each poison counter your opponents have.', R => { R.oncPoisonLord = true; });
clx('At the beginning of your upkeep, create a 1/1 green Phyrexian Insect creature token with infect for each poison counter your opponents have.', R => { R.trig.push({ ev: 'upkeep', who: 'your', effects: [cmd('on_swarmlord')] }); });
clx('When ~ enters, create three 1/1 colorless Phyrexian Mite artifact creature tokens with toxic 1 and "~ can\'t block."', R => { R.etb.push(onMite(3)); });
clx('Target player draws three cards, loses 3 life, and gets three poison counters.', R => { R.spell = [cmd('on_caress', { target: 'player', good: false })]; });
clx('Look at the top six cards of your library. Put up to two land cards from among them onto the battlefield tapped and the rest on the bottom of your library in a random order. If you put fewer than two lands onto the battlefield this way, proliferate a number of times equal to the difference.', R => { R.spell = [cmd('on_expand')]; });
clx('Each opponent who has three or more poison counters loses 3 life.', R => { R.spell = [cmd('on_feed')]; });
clx('For each opponent who has three or more poison counters as you cast ~, put up to one target creature card from that player\'s graveyard onto the battlefield under your control.', R => { R.spell = [cmd('on_geth')]; });
clx('Creatures you control get +2/+2 until end of turn. Whenever a creature blocks this turn, its controller gets a poison counter.', R => { R.spell = [cmd('on_assault')]; });
clx('Each opponent gets a poison counter. Then each creature your opponents control gets -1/-1 until end of turn for each poison counter its controller has.', R => { R.spell = [cmd('on_outbreak')]; });
clx('Create an X/X green Phyrexian Wurm creature token with trample and toxic 1, where X is the amount of mana spent to cast ~. Then for each opponent with three or more poison counters, you create another one of those tokens.', R => { R.spell = [cmd('on_wurmquake')]; });
clx('Whenever one or more creatures an opponent controls deal combat damage to you, that opponent gets a poison counter.', R => { R.trig.push({ ev: 'hitPlayer', fn: 'on_decreeHit', effects: [cmd('on_decreePoison')] }); });
clx('Whenever a player attacks, if one or more players being attacked are poisoned, the attacking player draws a card.', R => { R.trig.push({ ev: 'attacks', fn: 'on_decreeAttack', effects: [cmd('on_decreeDraw')] }); });
clx('Whenever ~ becomes unattached from a permanent, sacrifice that permanent.', R => { R.oncExo = true; });
clx('Whenever ~ becomes tapped, each opponent who has three or more poison counters loses 1 life.', R => { R.mcBecomesTapped = true; R.trig.push({ ev: 'becameTapped', fn: 'selfTapped', effects: [cmd('on_feed1')] }); });
// ===== Rebellion Rising =====
clx('Attacking tokens you control have double strike.', R => { R.oncNeyali = true; });
clx('Whenever one or more tokens you control attack a player, exile the top card of your library. During any turn you attacked with a token, you may play that card.', R => { R.trig.push({ ev: 'attacks', fn: 'on_tokensAttack', effects: [cmd('on_neyali')] }); });
registerRules({ name: 'onc1', effects: [
    [/^destroy all other permanents except for lands and tokens$/i, () => cmd('on_tirel')]
], triggers: [], examples: [] });
clx('Non-Archon creatures have base power and toughness 3/3.', R => { R.oncArchon = true; });
clx('Affinity for Equipment', R => { R.affinityOf = 'Equipment'; });
clx('Create five 2/2 red Rebel creature tokens. They gain haste until end of turn. For each of those tokens, you may attach an Equipment you control to it.', R => { R.spell = [cmd('on_gambit')]; });
clx('Whenever one or more creatures attack, you may pay {1}{R}. If you do, creatures attacking your opponents and/or planeswalkers they control get +2/+0 until end of turn.', R => { R.trig.push({ ev: 'attacks', fn: 'on_anyAttack', effects: [cmd('on_roar')] }); });
clx('Whenever equipped creature and at least one other creature attack, draw a card.', R => { R.trig.push({ ev: 'attacks', fn: 'on_lensAttack', effects: [cmd('on_lensDraw')] }); });
clx('Whenever equipped creature attacks, if it\'s the first combat phase of the turn, untap each attacking creature. After this phase, there is an additional combat phase.', R => { R.trig.push({ ev: 'attacks', fn: 'on_wallAttack', effects: [cmd('on_wallbreaker')] }); });
clx('{2}{R}, {T}, Sacrifice ~: Create an X/X colorless Golem artifact creature token with haste, where X is the number of charge counters on ~. Activate only as a sorcery.', (R, m, ctx) => { const a = parseActivated('{2}{R}, {T}, Sacrifice ~: Draw a card.', R); a.effects = [cmd('on_factory')]; a.text = ctx.line; a.sorcery = true; R.acts.push(a); });
