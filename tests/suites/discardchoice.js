// Discards: the discarding player chooses unless the card says "at random" (2026-11-30, owner).
'use strict';
const fs = require('fs'); const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');
(async () => {
    const h = await launch({ profileDir: undefined });
    await h.ctx.route('http://spellslinger.test/__cards.json', r => r.fulfill({ status: 200, contentType: 'application/json', body: fs.readFileSync(path.join(ROOT, 'tests', 'data', 'cards_all.json')) }));
    const { page, errors } = await openTestPage(h.ctx, h.server); await installHelpers(page);
    const r = await page.evaluate(async () => {
        const out = []; const ok = (l, c, d) => out.push([l, !!c, d]);
        try {
            const raw = await (await fetch('/__cards.json')).json(); const C = {};
            const names = ['Island', 'Mountain', 'Forest', 'Big Score', 'Tyrox, Saurid Tyrant'];
            raw.forEach(c => { if (names.includes(c.name) && !C[c.name] && c.type_line) { const sc = slimCard(c); CARDS.set(sc.id, sc); C[c.name] = sc; } });
            const mk = () => ({ name: 'T', format: 'commander', commander: C['Tyrox, Saurid Tyrant'], entries: [{ card: C['Island'], n: 98 }], source: 'test' });
            await newGame(mk(), mk()); T.clear(); G.turn = 9; G.firstTurn = false; G.busy = false; G.hotseat = null; G.view = 0; G.active = 0; G.phase = 'main1';
            const [A, B] = G.players; B.isAI = false; A.isAI = true;
            const src = makeObj(C['Island'], A.i);
            const fill = () => { B.hand.length = 0; ['Island', 'Mountain', 'Forest'].forEach(n => B.hand.push(makeObj(C[n], B.i))); };
            const real = pickCard; let asked = 0; let want = 'Forest';
            pickCard = async (X, list) => { asked++; return list.find(o => o.card.name === want); };
            fill(); await applyEffect(A, { t: 'discard', n: 1 }, null, src);
            ok('"target opponent discards a card": the person is asked and the card picked is the one discarded', asked === 1 && B.gy.some(o => o.card.name === 'Forest') && B.hand.length === 2, 'asked ' + asked);
            asked = 0; fill(); await applyEffect(A, { t: 'discard', n: 1, random: true }, null, src);
            ok('"at random": the person is not asked', asked === 0 && B.hand.length === 2);
            asked = 0; fill(); await applyEffect(A, { t: 'discardAll', n: 1 }, null, src);
            ok('"each player discards a card": the person chooses', asked === 1 && B.gy.some(o => o.card.name === 'Forest'));
            { window.__DISCARD_UI = true; const bs = makeObj(C['Big Score'], B.i); B.hand.length = 0; B.hand.push(bs); ['Island', 'Mountain', 'Forest'].forEach(n => B.hand.push(makeObj(C[n], B.i)));
              asked = 0; want = 'Mountain'; await payAddCost(B, bs);
              ok('Big Score: you choose the card to discard as an additional cost', asked === 1 && B.gy.some(o => o.card.name === 'Mountain') && B.hand.length === 3, 'asked ' + asked); }
            { fill(); asked = 0; want = 'Mountain'; await CMD.sl_ringLoot(B, {}, null, src);
              ok('the Ring loot: you draw, then choose the card to discard', asked === 1 && B.gy.some(o => o.card.name === 'Mountain') && B.hand.length === 3, 'asked ' + asked); }
            pickCard = real;
        } catch (e) { out.push(['threw: ' + e.message, false, String(e.stack).slice(0, 300)]); }
        return out;
    });
    const results = formatChecks(r); results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    const good = printResults('discardchoice', results); writeOut('discardchoice', results); await h.close(); process.exit(good ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
