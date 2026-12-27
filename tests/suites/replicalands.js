// Online (replica) lands: the mana a land makes and the land buttons must match the real game (2026-12-20, owner: "lands seem a bit of a wreck").
'use strict';
const path = require('path'), fs = require('fs');
const { launch, openTestPage, installHelpers, formatChecks, printResults, ROOT } = require('../lib/harness');
(async () => {
    const h = await launch({ profileDir: undefined });
    await h.ctx.route('http://spellslinger.test/__cards.json', r => r.fulfill({ status: 200, contentType: 'application/json', body: fs.readFileSync(path.join(ROOT, 'tests', 'data', 'cards_all.json')) }));
    const { page, errors } = await openTestPage(h.ctx, h.server);
    await installHelpers(page);
    const results = []; const check = (l, ok, d) => results.push(...formatChecks([[l, ok, d]]));
    const r = await page.evaluate(async () => {
        const raw = await (await fetch('/__cards.json')).json();
        const names = ['Mountain', 'Forest', 'Command Tower', 'Llanowar Wastes', 'Blooming Marsh', 'Temple Garden', 'Evolving Wilds', 'Reflecting Pool', 'Overgrown Tomb', 'Path of Ancestry', 'Sol Ring', 'Arcane Signet', 'Birds of Paradise', 'Cultivate'];
        const C = {};
        raw.forEach(c => { const n = c.name.split(' // ')[0]; if (names.includes(n) && !C[n]) { const sc = slimCard(c); CARDS.set(sc.id, sc); C[n] = sc; } });
        const deck = { name: 't', format: 'commander', commander: C['Mountain'], entries: [{ card: C['Mountain'], n: 98 }], source: 'test' };
        await newGame(deck, deck, null, []);
        G.active = 0; G.phase = 'main1'; G.busy = false; G.firstTurn = false; G.turn = 4;
        const P = G.players[0]; P.isAI = false; G.view = 0;
        const objs = [];
        for (const n of names.slice(1)) { if (!C[n]) continue; const o = makeObj(C[n], 0); o.sick = false; P.bf.push(o); objs.push(o); }
        const sig = (o) => { try { const m = manaOf(o); return JSON.stringify({ m: m && { n: m.n, fixed: m.fixed, colors: m.colors }, cols: landColorsOf(o), can: manaSources(G.players[0]).includes(o), tapped: !!o.tapped }); } catch (e) { return 'ERR ' + e.message; } };
        const real = objs.map(o => [o.card.name, sig(o)]);
        const snap = JSON.parse(JSON.stringify(snapshotFor(G, 0)));
        const rep = applySnapshot({}, snap, {});
        const realG = G; G = rep;
        let repSig; try { repSig = rep.players[0].bf.map(o => [o.card.name, sig(o)]); } finally { G = realG; }
        const diff = real.filter((x, i) => !repSig[i] || x[0] !== repSig[i][0] || x[1] !== repSig[i][1]).map(x => [x, repSig[real.indexOf(x)]]);
        return { n: real.length, diff, errs: real.filter(x => /^ERR/.test(x[1])).length, sample: real.slice(0, 3) };
    });
    check('replica lands make the same mana as the real game', r.diff.length === 0 && r.n >= 8, r);
    check('page errors', errors.length === 0, errors.slice(0, 3));
    const ok = printResults('replicalands', results); await h.close();
    process.exit(ok ? 0 : 1);
})();
