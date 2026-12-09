// Computer seats for online tables (2026-12-10): the host builds random Commander decks once and sends them with the setup. Needs live Scryfall (EDHREC order) like randomdeck.js.
'use strict';
const { launch, openTestPage, installHelpers, formatChecks, printResults } = require('../lib/harness');
(async () => {
    const h = await launch({ profileDir: undefined });
    const { page, errors } = await openTestPage(h.ctx, h.server);
    await installHelpers(page);
    const r = await page.evaluate(async () => {
        const out = [], ok = (l, c, d) => out.push([l, !!c, d]);
        try {
            const bots = await liveBuildBots(2);
            ok('two computer decks were built', bots.length === 2);
            bots.forEach((d, i) => {
                const total = Object.values(d.cards).reduce((a, n) => a + n, 0) + (d.commander ? 1 : 0) + (d.commander2 ? 1 : 0);
                ok(`deck ${i + 1}: 100 cards with a commander, a playstyle and Commander format`, total === 100 && d.commander && PLAYSTYLES[d.aiStyle] && d.format === 'commander', { total, style: d.aiStyle });
            });
            ok('the two decks play differently', bots[0].aiStyle !== bots[1].aiStyle, bots.map(b => b.aiStyle));
            const size = JSON.stringify({ t: 'cfg', cfg: { seed: 1, format: 'commander', bots, build: 'x', rules: 'y' } }).length;
            ok('the setup message fits the server limit (16 KB)', size < 16000, size);
            // a table of everyone's decks loads: ids resolve to cards and decks come back as entries
            await cardsByIds(bots.flatMap(d => [...Object.keys(d.cards), d.commander]).filter(Boolean));
            const e = deckToEntries(bots[0]);
            ok('the serialized deck comes back as a playable deck', e.commander && e.entries.length > 20, e.entries.length);
        } catch (e) { out.push(['no error', false, String(e && e.stack || e)]); }
        return out;
    });
    const results = formatChecks(r);
    await h.close();
    process.exit(printResults('livebots', results, errors) ? 0 : 1);
})();
