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
        const hands = [], bt = beginTurn;
        beginTurn = function () { if (G && G.turn === 1 && !G.labHandSeen) { G.labHandSeen = true; hands.push(G.players[0].hand.map(o => o.card.name).sort().join(', ')); } return bt.apply(this, arguments); };
        before.beginTurn = beginTurn;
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
        const first = g.matchLog.map(m => m.opp);
        await deckLabRunGauntlet();
        beginTurn = bt;
        const g2 = store.get('deckLab:Lab test', null);
        ok('a second run adds to the first', g2.played === 6 && g2.wins + g2.losses + g2.draws === 6 && g2.matchLog.length === 6 && Object.values(g2.cardMap).some(c => c.seen > 1), { played: g2.played, rate: g2.winRate });
        ok('every game starts with different cards', new Set(hands).size === 6 && hands.length === 6, hands.length);
        ok('the second run meets reshuffled opponents', g2.matchLog.slice(3).map(m => m.opp).join() !== first.join(), [first, g2.matchLog.slice(3).map(m => m.opp)]);
        // A game a person played with this deck is tallied separately
        AUTOPLAY = true;
        const mine = deckToEntries(deck), theirs = await verifiedToOppDeck('samut');
        newGame(mine, theirs);
        await new Promise(r => setTimeout(r, 300));
        const P0 = G.players[0], stuck = P0.hand.find(o => !/\bLand\b/.test(o.card.type));
        P0.isAI = false; AUTOPLAY = false; G.dl.turns = 6; G.over = false;
        endGame(1, 'test');
        AUTOPLAY = before.auto;
        const real = store.get(`deckLabReal:${accounts.current}:Lab test`, null);
        ok('your own game is recorded with what was stuck in hand', real && real.tot.played === 1 && real.tot.losses === 1 && (!stuck || real.cards[stuck.card.name].stranded === 1), real && real.tot);
        ok('the real games show in the Deck Lab', /Your Real Games: 1 played/.test(deckLabHTML(deck)));
        window.confirm = () => true;
        deckLabClear('sim'); deckLabClear('real');
        ok('both records can be cleared', !store.get('deckLab:Lab test', null) && !store.get(`deckLabReal:${accounts.current}:Lab test`, null));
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
