// The Deck Lab AI Gauntlet: Commander plays four-player pods, and notable plays are measured from the board. Cards come live from Scryfall.
'use strict';
const { launch, openTestPage, installHelpers, formatChecks, printResults } = require('../lib/harness');
(async () => {
    const h = await launch();
    const { page, errors } = await openTestPage(h.ctx, h.server);
    await installHelpers(page);
    const rows = await page.evaluate(async () => {
        const out = [], ok = (l, c, d) => out.push([l, !!c, d]);
        const v = VERIFIED_DECKS.find(x => x.key === 'samut');
        await loadBasics();
        const built = await verifiedToOppDeck('samut'), cards = {};
        built.entries.forEach(e => { const id = e.id || (e.card && e.card.id); cards[id] = (cards[id] || 0) + (e.n || 1); });
        const deck = { name: 'Lab test', format: 'commander', commander: built.commander.id, cards };
        profile.decks.push(deck); editDeck(profile.decks.length - 1);
        const before = { beginTurn, castSpell, resolveTop, combatDamage, eliminate, auto: AUTOPLAY, G };
        deckLabSet({ tab: 'gauntlet', gauntletCount: 3 });
        window.__TEST = false; // the harness otherwise stops a game from starting its turns
        const t0 = Date.now();
        await deckLabRunGauntlet();
        const g = store.get('deckLab:Lab test', null);
        ok('the gauntlet finishes and saves a result', g && g.played === 3, g && { played: g.played, secs: (Date.now() - t0) / 1000 });
        if (!g) return out;
        window.__report = JSON.stringify({ secs: (Date.now() - t0) / 1000, wins: g.wins, place: g.avgPlace, cmd: g.cmdTurn, log: g.matchLog, threats: g.threats, plays: g.notablePlays, mvps: g.mvps });
        ok('Commander games are four-player pods with three opponents', g.pod && g.matchLog.every(m => m.opp.split(', ').length === 3), g.matchLog.map(m => m.opp));
        ok('every finished game has a finishing place from 1 to 4', g.matchLog.filter(m => m.res !== 'D').every(m => m.place >= 1 && m.place <= 4), g.matchLog.map(m => [m.res, m.place]));
        ok('notable plays come from the whole game, not just its end', g.notablePlays.length >= 4 && g.notablePlays.some(p => p.turn < Math.max(...g.matchLog.map(m => m.turns)) - 2), g.notablePlays.length);
        ok('cards cast are counted', Object.values(g.cardMap).filter(c => c.cast).length >= 8);
        ok('the engine functions are put back afterwards', beginTurn === before.beginTurn && castSpell === before.castSpell && resolveTop === before.resolveTop && combatDamage === before.combatDamage && eliminate === before.eliminate && AUTOPLAY === before.auto);
        deckLabSet({ tab: 'gauntlet' });
        const html = deckLabHTML(deck);
        ok('the results show the pod numbers', /Avg Finish/.test(html) && /fair share 25%/.test(html) && /Notable Plays/.test(html));
        return out;
    });
    if (process.env.SHOT) {
        await page.setViewportSize({ width: 390, height: 844 });
        await page.evaluate(() => { showModal(`<div id="mxDeckLab" style="text-align:left">${deckLabHTML(editing)}</div>`); });
        await page.locator('.modal .box, #modal .box').first().screenshot({ path: 'tests/.out/decklab.png' });
        console.log('overflow', await page.evaluate(() => { const b = document.getElementById('mxDeckLab'); return b.scrollWidth - b.clientWidth; }));
    }
    if (process.env.REPORT) console.log(await page.evaluate(() => window.__report));
    await h.close();
    process.exit(printResults('decklab', formatChecks(rows), errors) ? 0 : 1);
})();
