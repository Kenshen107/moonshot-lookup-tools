// Modal double-faced cards (2026-12-20, owner: "cards with lands on back don't work correctly"): play the land back, cast the spell front.
'use strict';
const path = require('path'), fs = require('fs');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');
(async () => {
    const h = await launch({ profileDir: undefined });
    await h.ctx.route('http://spellslinger.test/__cards.json', r => r.fulfill({ status: 200, contentType: 'application/json', body: fs.readFileSync(path.join(ROOT, 'tests', 'data', 'cards_all.json')) }));
    const { page, errors } = await openTestPage(h.ctx, h.server);
    await installHelpers(page);
    const results = []; const check = (l, ok, d) => results.push(...formatChecks([[l, ok, d]]));
    const r = await page.evaluate(async () => {
        const raw = await (await fetch('/__cards.json')).json();
        const want = ['Mountain', "Agadeem's Awakening", 'Shatterskull Smashing', 'Sea Gate Restoration'];
        const nm = c => c.name.split(' // ')[0];
        const C = {}; raw.forEach(c => { if (want.includes(nm(c)) && !C[nm(c)] && (c.layout === 'modal_dfc' || nm(c) === 'Mountain') && !(c.type_line || '').includes('Basic Land') === (nm(c) !== 'Mountain')) { const sc = slimCard(c); CARDS.set(sc.id, sc); if (sc.back) CARDS.set(sc.back.id, sc.back); C[nm(c)] = sc; } });
        const out = { have: Object.keys(C) };
        const deck = { name: 't', format: 'commander', commander: C['Mountain'], entries: [{ card: C['Mountain'], n: 98 }], source: 'test' };
        await newGame(deck, deck, null, []);
        G.active = 0; G.phase = 'main1'; G.busy = false; G.firstTurn = false; G.turn = 3;
        const P = G.players[0]; P.isAI = false; P.landsPlayed = 0; G.view = 0;
        for (const n of want.slice(1)) {
            const c = C[n]; if (!c) { out[n] = 'missing'; continue; }
            const o = makeObj ? makeObj(c, P) : null;
            out[n + ':back'] = c.back ? { name: c.back.name, type: c.back.type, layout: c.layout, kind: rulesFor(c.back).kind, support: rulesFor(c.back).support } : null;
            out[n + ':front'] = { support: rulesFor(c).support, kind: rulesFor(c).kind };
        }
        // play the land back of Agadeem's Awakening
        const c = C["Agadeem's Awakening"];
        if (c && typeof makeObj === 'function') {
            const o = makeObj(c, P.i); P.hand.push(o);
            try {
                const snap = JSON.parse(JSON.stringify(snapshotFor(G, 0)));
                const rep = applySnapshot({}, snap, { freeze: false }) || {};
                const rp = (rep.players || [])[0], ro = rp && rp.hand.find(x => x.uid === o.uid);
                out.repHasFront = !!(ro && ro.front && ro.front === ro.card && ro.front.back && ro.front.back.name === 'Agadeem, the Undercrypt');
            } catch (e) { out.repErr = String(e).slice(0, 200); }
            showGameCard(o.uid);
            out.btns = [...document.querySelectorAll('#sheetHost button, .sheet button, .modal button, #modalHost button')].map(b => b.textContent.trim().slice(0, 50));
            out.hasBackBtn = !!document.querySelector('button[onclick^="humanCastBack"]');
            closeSheet();
            await humanCastBack(o.uid);
            out.landPlayed = P.bf.includes(o); out.cardName = o.card.name; out.inHand = P.hand.includes(o); out.landsPlayed = P.landsPlayed;
            out.tapped = o.tapped;
            const sheet = (typeof showGameCard === 'function');
            out.sheet = sheet;
        }
        return out;
    });
    console.log(JSON.stringify(r, null, 1));
    check('a replica (online) card keeps its front face so the back-face button works', r.repHasFront === true, [r.repHasFront, r.repErr]);
    check('the land back can be played from the card sheet', r.hasBackBtn && r.landPlayed && r.landsPlayed === 1, r);
    check('page errors', errors.length === 0, errors.slice(0, 3));
    const ok = printResults('mdfc', results); await h.close();
    process.exit(ok ? 0 : 1);
})();
