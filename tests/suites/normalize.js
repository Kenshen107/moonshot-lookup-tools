// Wording normalizer and composed readers (2026-12-07): every NORMALIZE row does what its example says, and it only ever helps (a card that reads as printed is read as printed).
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
            NORMALIZE.forEach(([re, to, a, b]) => ok(`row ${re.source} turns "${a}" into "${b}"`, normalizeOracle(a) === b, normalizeOracle(a)));
            const raw = await (await fetch('/__cards.json')).json();
            const mad = raw.find(c => c.name === 'Madlands'); const sc = slimCard(mad);
            ok('Madlands (old "enters the battlefield tapped" wording) is fully read', rulesFor(sc).support === 'full', rulesFor(sc).why);
            ok('and it enters tapped', rulesFor(sc).entersTapped === true);
            const rd = n => rulesFor(slimCard(raw.find(c => c.name === n)));
            const sh = rd('Dapper Shieldmate'), vc = rd('Vivid Crag');
            ok('composed reader: "enters with a shield counter" (Dapper Shieldmate)', sh.etbNamedN && sh.etbNamedN.kind === 'shield' && sh.etbNamedN.n === 1 && sh.support === 'full', JSON.stringify(sh.etbNamedN));
            ok('composed reader: "enters tapped with two charge counters" (Vivid Crag)', vc.entersTapped && vc.etbNamedN && vc.etbNamedN.kind === 'charge' && vc.etbNamedN.n === 2, JSON.stringify(vc.etbNamedN));
            ok('a +1/+1 counter line is left to its own reader', !rd('Hangarback Walker').etbNamedN);
            const bolt = slimCard(raw.find(c => c.name === 'Lightning Bolt')); const before = JSON.stringify(Object.keys(rulesFor(bolt)));
            ok('a card that already reads is untouched', rulesFor(bolt).support === 'full' && !rulesFor(bolt).why);
        } catch (e) { out.push(['threw: ' + e.message, false, String(e.stack).slice(0, 300)]); }
        return out;
    });
    const results = formatChecks(r); results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    const good = printResults('normalize', results); writeOut('normalize', results); await h.close(); process.exit(good ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
