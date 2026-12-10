// Replays saved online games (the archive's games/*.json, or any file with "decisions" and a "cfg") on the current code and writes what happened:
// the game log, whether the replay finished, and every pop-up the game tried to open while replaying (a replay answers every wrapped question from the
// stored moves, so a pop-up here is a question the live game would also have put in front of a person: whose turn it was, and what it asked).
// Usage: node tests/replay_games.js <games folder or file> [--out tests/.out/replays]
'use strict';
const fs = require('fs'), path = require('path');
const { launch, openTestPage } = require('./lib/harness');
const src = process.argv[2], out = process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : path.join(__dirname, '.out', 'replays');
if (!src) { console.error('Usage: node tests/replay_games.js <games folder or file>'); process.exit(1); }
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : '';
const files = fs.statSync(src).isDirectory() ? fs.readdirSync(src).filter(f => /^live-.*\.json$/.test(f)).filter(f => !only || f.includes(only)).map(f => path.join(src, f)) : [src];
(async () => {
    fs.mkdirSync(out, { recursive: true });
    const h = await launch({ profileDir: undefined });
    for (const f of files) {
        const rec = JSON.parse(fs.readFileSync(f, 'utf8')), id = rec.id || path.basename(f, '.json');
        const { page } = await openTestPage(h.ctx, h.server, 'format=none');
        page.on('pageerror', e => console.log('  page error:', String(e).slice(0, 200)));
        const res = await page.evaluate(async rec => {
            window.__pops = []; window.__full = []; const lg = window.log; window.log = function (m) { try { window.__full.push(m); } catch (e) { /* ignore */ } return lg.apply(this, arguments); };
            const note = (kind, html) => { try { window.__pops.push({ kind, turn: G && G.turn, phase: G && G.phase, active: G && G.active, who: G && G.mode && G.mode.who, stack: new Error().stack.split('\n').slice(2, 9).map(x => x.replace(/^\s*at /, '').replace(/https?:\/\/[^/]+\/(spellslinger\/)?/, '')).join(' < '), text: String(html).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 140) }); } catch (e) { /* no game yet */ } };
            ['showModal', 'menuSheet', 'toast'].forEach(n => { const o = window[n]; if (typeof o === 'function') window[n] = function (...a) { if (n !== 'toast') note(n, a.join(' ')); return o.apply(this, a); }; });
            window.__TEST = false; LIVE.viewer = true; LIVE.seat = 0; LIVE.on = false;
            const t0 = Date.now(); let r;
            try { r = await liveReplayGame(rec, { maxMs: 45000 }); } catch (e) { r = { ok: false, error: String(e && e.stack || e) }; }
            return { r, secs: (Date.now() - t0) / 1000, turn: G && G.turn, over: !!(G && G.over), log: (window.__full || []).map(l => typeof l === 'string' ? l : (l.text || JSON.stringify(l))), stuck: G && !G.over ? { turn: G.turn, phase: G.phase, active: G.active, busy: G.busy, mode: G.mode ? { type: G.mode.type, who: G.mode.who } : null, queue: (LIVE.queue || []).slice(0, 3).map(q => JSON.stringify(q).slice(0, 200)), pend: [...LIVE.pend.keys()], nPrompt: LIVE.nPrompt, hands: G.players.map(P => P.hand.map(o => o.card.name)) } : null, pops: window.__pops, players: G ? G.players.map(P => ({ name: P.name, life: P.life, out: !!P.out, isAI: !!P.isAI })) : [] };
        }, rec).catch(e => ({ r: { ok: false, error: String(e) }, log: [], pops: [] }));
        fs.writeFileSync(path.join(out, id + '.json'), JSON.stringify(res));
        fs.writeFileSync(path.join(out, id + '.log.txt'), (res.log || []).join('\n'));
        console.log(`${id}: replay ${res.r && res.r.ok ? 'finished' : 'FAILED: ' + (res.r && res.r.error)} in ${res.secs}s, turn ${res.turn}, over ${res.over}, ${res.log.length} log lines, ${res.pops.length} pop-ups`);
        await page.close();
    }
    await h.close();
})();
