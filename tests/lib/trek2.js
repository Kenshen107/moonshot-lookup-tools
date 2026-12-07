// Shared set-up for the Star Trek batch suites (tests/suites/trek2a.js, trek2b.js, trek2c.js), 2026-12-07.
// run(name, body): opens the game with the offline card file and tests/data/trek2_cards.json (the 76 Star Trek cards these suites cover),
// gives `body` the helpers ok(label, cond, detail), need(name), put(P, name), lands(P, n, name), fresh(), settle2(), logged(), and
// prints the checks. `body` runs in the page, so it is passed as a function and written without access to Node variables.
'use strict';
const fs = require('fs'); const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('./harness');
async function run(name, body) {
    const h = await launch({ profileDir: undefined });
    await h.ctx.route('http://spellslinger.test/__cards.json', r => r.fulfill({ status: 200, contentType: 'application/json', body: fs.readFileSync(path.join(ROOT, 'tests', 'data', 'cards_all.json')) }));
    await h.ctx.route('http://spellslinger.test/__trek2.json', r => r.fulfill({ status: 200, contentType: 'application/json', body: fs.readFileSync(path.join(ROOT, 'tests', 'data', 'trek2_cards.json')) }));
    const { page, errors } = await openTestPage(h.ctx, h.server); await installHelpers(page);
    const r = await page.evaluate(`(async () => {
        const out = []; const ok = (l, c, d) => out.push([l, !!c, d]);
        try {
            const raw = await (await fetch('/__cards.json')).json(); const trek = await (await fetch('/__trek2.json')).json(); const C = {};
            const byName = new Map(raw.map(c => [c.name, c])); trek.forEach(c => byName.set(c.name, c));
            const need = n => { if (!C[n]) { const c = byName.get(n); if (!c) throw new Error('no card ' + n); const sc = slimCard(c); CARDS.set(sc.id, sc); C[n] = sc; } return C[n]; };
            ['Plains', 'Island', 'Swamp', 'Mountain', 'Forest', 'Grizzly Bears', 'Tyrox, Saurid Tyrant'].forEach(need);
            manaMode = 'auto';
            window.pickCard = async (P, list) => list[0];
            const mk = () => ({ name: 'T', format: 'commander', commander: C['Tyrox, Saurid Tyrant'], entries: [{ card: C['Island'], n: 98 }], source: 'test' });
            const fresh = async () => { await newGame(mk(), mk()); T.clear(); G.turn = 6; G.phase = 'main1'; G.firstTurn = false; G.active = 0; G.busy = false; G.hotseat = null; G.view = 0; const [A, B] = G.players; A.isAI = true; B.isAI = true; return [A, B]; };
            const put = (P, n, extra) => { need(n); return T.put(P, C[n], extra); };
            const lands = (P, k, n = 'Plains') => { need(n); for (let i = 0; i < k; i++) T.put(P, C[n]); };
            const settle2 = async () => { await settle(); await settle(); };
            const logged = () => G.log.map(l => l.text || l).join('\\n');
            const etb = async (P, o) => { (G.trigQ = G.trigQ || []).push({ P, o, effects: Rx(o).etb }); await settle2(); };
            const full = n => rulesFor(need(n)).support === 'full';
            await (${body.toString()})({ ok, need, put, lands, fresh, settle2, logged, etb, full, C });
        } catch (e) { out.push(['threw: ' + e.message, false, String(e.stack).slice(0, 500)]); }
        return out;
    })()`);
    const results = formatChecks(r); results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    const good = printResults(name, results); writeOut(name, results); await h.close(); process.exit(good ? 0 : 1);
}
module.exports = { run };
