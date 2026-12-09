// A Signet tapped by hand with nothing floating funds its own {1} from a land (2026-12-10, owner: Signets "don't show as available mana to tap").
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

(async () => {
    const h = await launch({ profileDir: undefined });
    await h.ctx.route('http://spellslinger.test/__cards.json', r => r.fulfill({ status: 200, contentType: 'application/json', body: fs.readFileSync(path.join(ROOT, 'tests', 'data', 'cards_all.json')) }));
    const { page, errors } = await openTestPage(h.ctx, h.server);
    await installHelpers(page);
    const r = await page.evaluate(async () => {
        const out = [];
        try {
            const ok = (label, cond, detail) => out.push([label, !!cond, detail]);
            const raw = await (await fetch('/__cards.json')).json(); const C = {};
            const want = ['Island', 'Mountain', 'Forest', 'Izzet Signet', 'Tyrox, Saurid Tyrant'];
            raw.forEach(c => { if (want.includes(c.name) && !C[c.name] && c.type_line) { const sc = slimCard(c); CARDS.set(sc.id, sc); C[c.name] = sc; } });
            const mk = () => ({ name: 'T', format: 'commander', commander: C['Tyrox, Saurid Tyrant'], entries: [{ card: C['Island'], n: 98 }], source: 'test' });
            await newGame(mk(), mk()); T.clear(); G.turn = 6; G.firstTurn = false; G.busy = false; G.hotseat = null; G.view = 0;
            const [A] = G.players; A.isAI = false; G.active = 0; G.phase = 'main1';
            const put = n => { const o = makeObj(C[n], 0); putOntoBattlefield(A, o); o.sick = false; return o; };
            const pay = cost => { G.mode = { type: 'pay', who: 0, cost, extra: 0, opts: {}, label: 'test', exclude: null, taps: [], done: () => { G.mode = null; } }; return G.mode; };
            // 1. nothing floating: tapping the Signet taps a land for its {1} and gives {U}{R}
            const isl = put('Island'), mtn = put('Mountain'), sig = put('Izzet Signet'), fst = put('Forest');
            pay({ generic: 1, U: 1, R: 1 });
            ok('the Signet shows as a source that helps', helpsPay(A, sig));
            tapForMana(sig.uid, 'U');
            ok('the Signet is tapped', sig.tapped);
            ok('a land was tapped for its {1}', [isl, mtn, fst].filter(o => o.tapped).length === 1);
            ok('the Signet gave {U}{R} and the land mana paid its fee (net: U and R floating)', ['U', 'R'].every(c => A.pool.includes(c)) && A.pool.length === 2, A.pool.slice());
            ok('the tap is recorded so Cancel can undo it', G.mode && G.mode.taps.length === 2, G.mode && G.mode.taps.length);
            cancelPay && (G.mode.done = () => { G.mode = null; }); cancelPay();
            ok('Cancel gives everything back', !sig.tapped && [isl, mtn, fst].every(o => !o.tapped) && A.pool.length === 0, A.pool.slice());
            // 2. the land chosen is one the cost needs least: a {1}{U}{R} payment leaves the Forest (not needed) as the fee
            pay({ generic: 1, U: 1, R: 1 });
            tapForMana(sig.uid, 'U');
            ok('the fee came from the land the cost needs least (the Forest)', fst.tapped && !isl.tapped && !mtn.tapped);
        } catch (e) { out.push(['no error', false, String(e && e.stack || e)]); }
        return out;
    });
    const results = formatChecks(r); writeOut('signetfee', results);
    process.exit(printResults('signetfee', results, errors) ? 0 : 1);
})();
