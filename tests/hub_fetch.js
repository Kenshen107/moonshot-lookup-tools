// Downloads the games saved in the Spellslinger games hub into one .jsonl file (one game per line) that
// tests/records_report.js and tests/playbook.js can read. Owner's request, 2026-12-10.
// The hub key is read from the HUB_KEY environment variable only (set it in your own terminal, never commit it).
// Usage: node tests/hub_fetch.js [--source live|bots] [--since <YYYY-MM-DD or ms>] [--out file] [--server https://...] [--all]
//   By default only games not already in the output file are added (the file is appended to), so run it again any time.
//   PowerShell:  $env:HUB_KEY = "your-key"; node tests\hub_fetch.js
'use strict';
const fs = require('fs'), path = require('path');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > -1 ? process.argv[i + 1] : d; };
const key = process.env.HUB_KEY;
if (!key) { console.error('Set HUB_KEY first (PowerShell: $env:HUB_KEY = "your-key"). It is read from the environment only.'); process.exit(1); }
const server = (arg('server', 'https://spellslinger-rooms.herroovi.workers.dev')).replace(/\/$/, '');
const out = arg('out', path.join(__dirname, '.out', 'hub-games.jsonl'));
const source = arg('source', ''), sinceArg = arg('since', '');
const since = sinceArg ? (/^\d+$/.test(sinceArg) ? +sinceArg : Date.parse(sinceArg)) : 0;
const headers = { Authorization: 'Bearer ' + key };
async function get(p) {
    const r = await fetch(server + p, { headers });
    if (r.status === 401 || r.status === 503) throw new Error(`The hub refused the request (${r.status}): ${r.status === 503 ? 'HUB_KEY is not set on the server' : 'wrong key'}.`);
    if (!r.ok) throw new Error(`Hub error ${r.status} on ${p}`);
    return r.json();
}
(async () => {
    fs.mkdirSync(path.dirname(out), { recursive: true });
    const have = new Set();
    if (fs.existsSync(out) && !process.argv.includes('--all')) for (const l of fs.readFileSync(out, 'utf8').split('\n')) { try { have.add(JSON.parse(l).id); } catch (e) { /* blank or partial line */ } }
    const rows = [];
    for (let offset = 0; ; offset += 200) {
        const q = new URLSearchParams({ limit: '200', offset: String(offset) }); if (source) q.set('source', source); if (since) q.set('since', String(since));
        const page = (await get('/api/games?' + q)).games || [];
        rows.push(...page); if (page.length < 200) break;
    }
    const todo = rows.filter(r => !have.has(r.id));
    console.log(`${rows.length} games in the hub${source ? ' (' + source + ')' : ''}, ${todo.length} new.`);
    let n = 0, bytes = 0;
    const fd = fs.openSync(out, process.argv.includes('--all') ? 'w' : 'a');
    for (const r of todo) {
        try { const g = await get('/api/games/' + encodeURIComponent(r.id)); const line = JSON.stringify(g) + '\n'; fs.writeSync(fd, line); n++; bytes += line.length; }
        catch (e) { console.error(`Skipped ${r.id}: ${e.message}`); }
    }
    fs.closeSync(fd);
    console.log(`Saved ${n} games (${(bytes / 1e6).toFixed(1)} MB) to ${out}`);
    console.log('Read them with: node tests/records_report.js ' + out);
})().catch(e => { console.error(e.message); process.exit(1); });
