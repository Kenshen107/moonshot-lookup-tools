// Deck health (04n-deck-health.js) and engine threats (07o-engine-threats.js), 2026-12-30. Offline, made-up cards.
'use strict';
const { launch, openTestPage, installHelpers, formatChecks, printResults } = require('../lib/harness');
(async () => {
    const h = await launch();
    const { page, errors } = await openTestPage(h.ctx, h.server);
    await installHelpers(page);
    const rows = await page.evaluate(() => {
        const out = [], ok = (l, c, d) => out.push([l, !!c, d]);
        const land = text => ({ name: 'L', type: 'Land', text });
        const tap = [
            ['This land enters tapped.\n{T}: Add {W}.', 1], ['This land enters tapped unless you control two or fewer other lands.\n{T}: Add {B}.', 0.5],
            ['As this land enters, you may pay 2 life. If you don\'t, it enters tapped.', 0.5], ['If you control two or more other lands, this land enters tapped.\n{T}: Add {W}.', 0.5],
            ['{T}, Sacrifice this land: Search your library for a basic land card, put it onto the battlefield tapped, then shuffle.', 1],
            ['{T}: Add {C}.\n{1}, {T}, Sacrifice this land: Search your library for a basic land card, put it onto the battlefield tapped, then shuffle.', 0], ['{T}: Add {G}.', 0]
        ];
        tap.forEach(([t, n]) => ok(`tapped score ${n}: ${t.slice(0, 50)}`, dhTapped(land(t)) === n, dhTapped(land(t))));
        ok('a low curve wants fewer lands than three colors', dhLandTarget(2.5, 1, 3).max < dhLandTarget(2.5, 3, 3).min + 1, [dhLandTarget(2.5, 1, 3), dhLandTarget(2.5, 3, 3)]);
        ok('a six-mana commander never asks for under 36 lands', dhLandTarget(2.5, 1, 6).min === 36, dhLandTarget(2.5, 1, 6));
        const c = (name, type, text, cmc) => ({ card: { name, type, text, cmc } });
        ok('a draw engine is seen', engineKind(c('Arena', 'Enchantment', 'At the beginning of your upkeep, you draw a card and you lose 1 life.', 3)) === 'draw');
        ok('a treasure engine is seen', engineKind(c('Tithe', 'Enchantment', 'Whenever an opponent draws a card, that player may pay {2}. If the player doesn\'t, you create a Treasure token.', 4)) === 'mana');
        ok('a one-time draw is not an engine', engineKind(c('Visionary', 'Creature', 'When this creature enters, draw a card.', 2)) === null);
        ok('a symmetric draw is not an engine', engineKind(c('Mine', 'Artifact', 'At the beginning of each player\'s draw step, if this artifact is untapped, that player draws an additional card.', 2)) === null);
        const br = (cards, combos) => dhBracket(cards.map(([name, text]) => ({ c: { name, text: text || '', type: 'Artifact' }, n: 1 })), 3, combos === undefined ? [] : combos);
        ok('no hard lines is bracket 1 or 2', br([['Bear']]).min === 1);
        ok('one Game Changer is bracket 3', br([['Rhystic Study']]).min === 3);
        ok('one fast-mana Game Changer is bracket 4', br([['Mana Vault']]).min === 4);
        ok('a two-card combo is bracket 4', br([['Bear']], [['A', 'B']]).min === 4);
        ok('mass land destruction is bracket 5', br([['Armageddon', 'Destroy all lands.']]).min === 5);
        ok('unchecked combos are said to be unchecked', /not checked/.test(br([['Bear']], null).say));
        return out;
    });
    rows.push(['no page errors', !errors.length, errors.slice(0, 3)]);
    const results = formatChecks(rows);
    printResults('deckhealth', results, []);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
