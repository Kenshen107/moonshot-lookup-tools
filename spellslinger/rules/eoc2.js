// Spellslinger Duels - rules pack: Edge of Eternities Commander, World Shaper (2026-12-12). Engine: 15zw-eoc2.js (CMD ids start with ec_).
// Line text uses the reader's "~" form; "97" stands for X.
clx('2+ | {1}, {T}, Sacrifice a land: Draw two cards. You may play an additional land this turn.', (R, m, ctx) => { ecTier(R, 2, ctx); act(R, ctx.line, '{1}, {T}', [{ t: 'draw', n: 2 }, cmd('ec_extraLand')], a => { a.cost.sacPerm = 'land'; a.onlyIf = TK_COND(2); }); });
clx('Whenever you sacrifice a land, each opponent loses 2 life.', R => { R.trig.push({ ev: 'sacrificed', fn: 'ec_sacLandMine', cond: TK_COND(8), effects: [cmd('ec_drain2')] }); });
clx('Whenever ~ attacks, you and defending player each discard a card or sacrifice a permanent. You draw a card for each land card put into a graveyard this way.', R => { R.trig.push({ ev: 'attacks', fn: 'blc_selfAttacks', effects: [cmd('ec_wastewaker')] }); });
clx('Whenever you sacrifice a nontoken permanent, exile the top card of your library.', R => { R.trig.push({ ev: 'sacrificed', fn: 'ec_sacNontokenMine', effects: [cmd('ec_brushExile')] }); });
clx('During your turn, as long as you\'ve sacrificed a nontoken permanent this turn, you may play cards exiled with ~.', R => { R.ecBrush = true; });
clx('Whenever you sacrifice a land, create a tapped 4/4 green Beast creature token and untap ~.', R => { R.trig.push({ ev: 'sacrificed', fn: 'ec_sacLandMine', effects: [cmd('ec_balothBeast')] }); });
clx('Whenever you sacrifice a land, create a tapped token that\'s a copy of ~ if seven or more land cards are in your graveyard. Otherwise, create a tapped 1/1 black Insect creature token with flying.', R => { R.trig.push({ ev: 'sacrificed', fn: 'ec_sacLandMine', effects: [cmd('ec_swarm')] }); });
clx('{T}, Pay 1 life: Add {B}. Put a hatchling counter on ~.', R => { R.mana = { colors: ['B'], n: 1, fixed: false, life: 1 }; R.ecHatchery = true; });
clx('When ~ is put into a graveyard from the battlefield, for each hatchling counter on it, create a 1/1 black Insect creature token with flying.', R => { R.trig.push({ ev: 'toGy', fn: 'selfToGy', effects: [cmd('ec_hatchTokens')] }); });
clx('~ enters with a number of +1/+1 counters on it equal to the number of land cards in all graveyards.', R => { R.etbCountersPer = 'the number of Land cards in all graveyards'; });
clx('Whenever a land card is put into a graveyard from anywhere, you may pay {G}{G}. If you do, return ~ from your graveyard to your hand.', R => { R.ecVinecrasher = true; });
clx('When ~ enters, you may discard one or more land cards. When you do, return up to that many target nonland permanent cards from your graveyard to your hand.', R => { R.etb.push(cmd('ec_faun')); });
clx('Whenever ~ enters or attacks, sacrifice another permanent.', R => { R.etb.push(cmd('ec_korvoldSac')); R.trig.push({ ev: 'attacks', fn: 'blc_selfAttacks', effects: [cmd('ec_korvoldSac')] }); });
clx('Whenever you sacrifice a permanent, put a +1/+1 counter on ~ and draw a card.', R => { R.trig.push({ ev: 'sacrificed', fn: 'ec_sacMine', effects: [{ t: 'counters', n: 1, target: 'self' }, { t: 'draw', n: 1 }] }); });
clx('Whenever ~ enters or attacks, you may put a land card from a graveyard onto the battlefield tapped under your control.', R => { R.etb.push(cmd('ec_soulLand')); R.trig.push({ ev: 'attacks', fn: 'blc_selfAttacks', effects: [cmd('ec_soulLand')] }); });
clx('{G}, Discard a land card: You gain 3 life.', (R, m, ctx) => { act(R, ctx.line, '{G}', [{ t: 'gain', n: 3 }], a => { a.cost.ecDiscardLand = true; }); });
clx('{1}{R}, Discard a land card: Draw a card.', (R, m, ctx) => { act(R, ctx.line, '{1}{R}', [{ t: 'draw', n: 1 }], a => { a.cost.ecDiscardLand = true; }); });
clx('{2}{B}, Discard a land card: ~ gains indestructible until end of turn. Tap it.', (R, m, ctx) => { act(R, ctx.line, '{2}{B}', [cmd('ec_soulIndestructible')], a => { a.cost.ecDiscardLand = true; }); });
clx('~ deals 97 damage to any target. Put up to 97 land cards from your hand and/or graveyard onto the battlefield tapped.', R => { R.spell = [cmd('ec_rage', { x: 97, target: 'any', good: false })]; });
clx('When ~ enters, if it was kicked, search your library for a land card with a basic land type, reveal it, put it into your hand, then shuffle.', R => { R.etb.push(cmd('ec_sproutingGoblin')); });
clx('{1}{G}: Return target basic land card from your graveyard to your hand.', (R, m, ctx) => { act(R, ctx.line, '{1}{G}', [{ t: 'regrow', what: 'basic land' }]); });
// Dakmor Salvage: Dredge 2 is read by rules/ecc2.js's companion in 15zw-eoc2.js (the awaitable draw)
cl(/^Dredge (\d+)$/, (R, m) => { R.dredge = Number(m[1]); });
clx('Return up to three target land cards from your graveyard to your hand.', R => { R.spell = [{ t: 'regrow', what: 'land', count: 3, may: true }]; });
