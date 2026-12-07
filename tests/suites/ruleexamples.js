// Reader rule gate (2026-12-07): (1) every example a rule pack lists reads as claimed and is not stolen by another pack's rule,
// (2) no NEW shadowed-different rule pair has appeared since tests/rule_conflicts_known.json was saved.
// Accepting a new pair on purpose: node tests/rule_conflicts.js (rewrites the known file), then commit it.
'use strict';
const fs = require('fs'); const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');
const { BODY, pairKey } = require('../rule_conflicts');
(async () => {
    const h = await launch({ profileDir: undefined });
    await h.ctx.route('http://spellslinger.test/__cards.json', r => r.fulfill({ status: 200, contentType: 'application/json', body: fs.readFileSync(path.join(ROOT, 'tests', 'data', 'cards_all.json')) }));
    const { page, errors } = await openTestPage(h.ctx, h.server); await installHelpers(page);
    const ex = await page.evaluate(() => {
        readerTraceInstall();
        const out = [];
        for (const [pn, pack] of Object.entries(RULE_PACKS)) for (const e of (pack.examples || [])) {
            READER_TRACE.log = []; READER_TRACE.on = true;
            let got; try { got = e.kind === 'trigger' ? parseTrigger(e.s) : parseEffects(e.s); } finally { READER_TRACE.on = false; }
            const first = got && got[0];
            const fits = !!first && Object.entries(e.expect).every(([k, v]) => JSON.stringify(first[k]) === JSON.stringify(v));
            const winner = (READER_TRACE.log.find(x => x.kind === e.kind) || {}).pack;
            out.push({ pack: pn, s: e.s, fits, winner, first: first && JSON.stringify(first).slice(0, 120) });
        }
        return out;
    });
    const rows = [];
    ex.forEach(x => rows.push([`[${x.pack}] "${x.s.slice(0, 60)}" reads as expected`, x.fits, x.first]), ex.forEach(x => rows.push([`[${x.pack}] "${x.s.slice(0, 60)}" is read by its own pack`, x.winner === x.pack, 'won by ' + x.winner])));
    rows.push(['at least one pack example exists', ex.length > 0]);
    const r = await page.evaluate(`(${BODY.toString()})()`);
    const known = new Set(JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'rule_conflicts_known.json'), 'utf8')));
    const fresh = r.shadow.filter(x => !x.same).map(pairKey).filter((k, i, a) => a.indexOf(k) === i && !known.has(k));
    rows.push(['no new shadowed-different rule pairs', fresh.length === 0, fresh.slice(0, 5).join(' | ')]);
    const results = formatChecks(rows); results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    const good = printResults('ruleexamples', results); writeOut('ruleexamples', results); await h.close(); process.exit(good ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
