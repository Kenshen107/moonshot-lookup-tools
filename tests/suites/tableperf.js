// Table performance (2026-12-20, owner: lag on the desktop game after the graphic update; measured, see CLAUDE.md "Table lag").
// Fix 1: the scenery canvas (#arenaLife) no longer sets ctx.filter on every draw: sprite sheets are filtered once (08h-arena-life.js `filtered`).
// Fix 2: while the table is open the Home page under it is quiet: video paused, lobby canvas stopped, animations paused, stage hidden (08n-table-perf.js).
'use strict';
const fs = require('fs'); const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');
(async () => {
    const h = await launch({ lobbyMotion: true, profileDir: undefined });
    await h.ctx.route('http://spellslinger.test/__cards.json', r => r.fulfill({ status: 200, contentType: 'application/json', body: fs.readFileSync(path.join(ROOT, 'tests', 'data', 'cards_all.json')) }));
    // the harness blocks pictures; the sprite sheets the forest and island scenery use must load for real
    await h.ctx.route(/spellslinger\.test\/.*art\/mats\/(forest|island)\/[^/]+\.(png|webp)/, r => {
        const f = path.join(ROOT, new URL(r.request().url()).pathname);
        return fs.existsSync(f) ? r.fulfill({ status: 200, contentType: f.endsWith(".webp") ? "image/webp" : "image/png", body: fs.readFileSync(f) }) : r.fulfill({ status: 404, body: '' });
    });
    const { page, errors } = await openTestPage(h.ctx, h.server); await installHelpers(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    const results = [];
    const setup = await page.evaluate(async () => {
        const out = [];
        try {
            window.__LIFE_FORCE = true;
            const raw = await (await fetch('/__cards.json')).json(); const C = {};
            ['Island', 'Tyrox, Saurid Tyrant'].forEach(n => { const c = raw.find(x => x.name === n && x.type_line); if (c) { const sc = slimCard(c); CARDS.set(sc.id, sc); C[n] = sc; } });
            const mk = () => ({ name: 'T', format: 'commander', commander: C['Tyrox, Saurid Tyrant'], entries: [{ card: C['Island'], n: 98 }], source: 'test' });
            await newGame(mk(), mk()); T.clear(); G.turn = 7; G.firstTurn = false; G.busy = false; G.hotseat = null; G.view = 0; G.active = 0;
            G.players[0].isAI = false;
            // count every ctx.filter assignment by canvas, and the videos' pause / play calls
            window.__filterSets = {}; window.__vid = { pause: 0, play: 0 };
            const d = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'filter');
            Object.defineProperty(CanvasRenderingContext2D.prototype, 'filter', { get() { return d.get.call(this); }, set(v) { const k = (this.canvas && this.canvas.id) || 'offscreen'; window.__filterSets[k] = (window.__filterSets[k] || 0) + 1; d.set.call(this, v); }, configurable: true });
            const P = HTMLMediaElement.prototype.pause, Pl = HTMLMediaElement.prototype.play;
            HTMLMediaElement.prototype.pause = function () { window.__vid.pause++; return P.apply(this, arguments); };
            HTMLMediaElement.prototype.play = function () { window.__vid.play++; try { return Pl.apply(this, arguments); } catch (e) { return Promise.resolve(); } };
            setBoardStyle('open'); renderGame(); fitTable();
        } catch (e) { out.push(['setup threw: ' + e.message, false, String(e.stack).slice(0, 300)]); }
        return out;
    });
    results.push(...formatChecks(setup));

    // ---- Fix 1: the filtered copy gives the same colours as the per-draw filter ----
    // 1:1 the two are identical pixel for pixel; shrunk and rotated (how the scenery is really drawn) the browser resamples the edges slightly
    // differently, so there the total colour and coverage over the whole sprite must agree.
    const eq = await page.evaluate(async () => {
        const load = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('no ' + src)); i.src = src; });
        const img = await load('spellslinger/art/mats/forest/overlays-canopy-fx.webp');
        const out = [];
        const cw = img.naturalWidth / 2, ch = img.naturalHeight / 2;
        for (const f of ['brightness(0.12)', 'brightness(0.06)', 'hue-rotate(-18deg) saturate(1.55)']) {
            const pre = document.createElement('canvas'); pre.width = img.naturalWidth; pre.height = img.naturalHeight; const px = pre.getContext('2d'); px.filter = f; px.drawImage(img, 0, 0);
            const draw = (src, useFilter, mode) => {
                const c = document.createElement('canvas'); c.width = 260; c.height = 260; const x = c.getContext('2d');
                if (mode === 'one') { if (useFilter) x.filter = f; x.drawImage(src, cw, 0, cw, ch, 0, 0, cw, ch); }
                else { x.translate(130, 130); x.rotate(0.4); x.globalAlpha = 0.9; if (useFilter) x.filter = f; x.drawImage(src, cw, 0, cw, ch, -80, -80, 160, 160); }
                return x.getImageData(0, 0, 260, 260).data;
            };
            const tot = d => { const t = [0, 0, 0, 0]; for (let i = 0; i < d.length; i += 4) { t[0] += d[i] * d[i + 3] / 255; t[1] += d[i + 1] * d[i + 3] / 255; t[2] += d[i + 2] * d[i + 3] / 255; t[3] += d[i + 3]; } return t; };
            let a = draw(img, true, 'one'), b = draw(pre, false, 'one'), max = 0;
            for (let i = 0; i < a.length; i++) max = Math.max(max, Math.abs(a[i] - b[i]));
            const ta = tot(draw(img, true, 'scaled')), tb = tot(draw(pre, false, 'scaled'));
            const rel = ta.map((v, k) => k < 3 ? Math.abs(v - tb[k]) / Math.max(1, ta[3] / 255) : Math.abs(v - tb[k]) / Math.max(1, v)); // colours: average error per covered pixel (0-255); coverage: relative
            out.push([f, max, rel.map(v => +v.toFixed(3)), ta[3] > 20000]);
        }
        return out;
    });
    eq.forEach(([f, max, rel, solid]) => results.push(...formatChecks([[`filtered copy, drawn 1:1, is identical: ${f}`, solid && max <= 1, { max }], [`filtered copy, shrunk and rotated, has the same colour (within 2 of 255 on average) and coverage (within 2%): ${f}`, solid && rel.slice(0, 3).every(v => v < 2) && rel[3] < 0.02, rel.map(v => +v.toFixed(3))]])));

    // ---- Fix 1: the scenery canvas sets no filter while it draws ----
    for (const mat of ['forest', 'island', 'sanctum']) {
        await page.evaluate(m => { window.__filterSets = {}; setArenaMat(m); $('game').classList.remove('hidden'); }, mat);
        await page.waitForTimeout(2200);
        const r = await page.evaluate(() => { const c = document.getElementById('arenaLife'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4 * 40) if (d[i]) n++; return { painted: n, sets: window.__filterSets, mat: $('game').dataset.mat }; });
        results.push(...formatChecks([[`${mat}: the layer paints`, r.painted > 100 && r.mat === mat, r], [`${mat}: no ctx.filter on the scenery canvas`, !r.sets.arenaLife, r.sets]]));
    }

    // ---- Fix 2: the page under the table is quiet ----
    const q = await page.evaluate(async () => {
        const out = []; const ok = (l, c, d) => out.push([l, !!c, d]);
        const home = $('view-home'); ensureProfile(); showView('home');
        const g = $('game');
        const stage = document.querySelector('#view-home .al-stage'), vid = document.querySelector('#view-home video');
        ok('the lobby has its hero video', !!vid && !!stage);
        const cnt = () => { const c = document.getElementById('alMotes'); return c.__clears || 0; };
        const cr = CanvasRenderingContext2D.prototype.clearRect;
        CanvasRenderingContext2D.prototype.clearRect = function () { if (this.canvas && this.canvas.id === 'alMotes') this.canvas.__clears = (this.canvas.__clears || 0) + 1; return cr.apply(this, arguments); };
        const wait = ms => new Promise(r => setTimeout(r, ms));
        // closed table, Home showing: the lobby runs
        g.classList.add('hidden'); await wait(100);
        ok('table closed: body has no table-open class', !document.body.classList.contains('table-open'));
        const c0 = cnt(); await wait(600); const c1 = cnt();
        ok('table closed: the lobby mote canvas draws', c1 - c0 > 5, c1 - c0);
        // open the table
        const p0 = window.__vid.pause;
        g.classList.remove('hidden'); await wait(150);
        ok('table open: body gets table-open', document.body.classList.contains('table-open'));
        ok('table open: the video was paused', window.__vid.pause > p0 && vid.paused, [window.__vid.pause - p0, vid.paused]);
        ok('table open: the lobby stage is not drawn', getComputedStyle(stage).visibility === 'hidden');
        const pip = document.querySelector('#view-home .pip-W');
        ok('table open: the Home animations are paused', !pip || getComputedStyle(pip).animationPlayState === 'paused', pip && getComputedStyle(pip).animationPlayState);
        const d0 = cnt(); await wait(600); const d1 = cnt();
        ok('table open: the lobby mote canvas stops drawing', d1 - d0 <= 1, d1 - d0);
        // a video that starts itself under an open table is stopped again
        const q0 = window.__vid.pause; vid.dispatchEvent(new Event('play')); await wait(20);
        ok('table open: a video that starts is paused again', window.__vid.pause > q0, window.__vid.pause - q0);
        // close the table again
        const pl0 = window.__vid.play;
        g.classList.add('hidden'); await wait(150);
        ok('table closed again: table-open is gone', !document.body.classList.contains('table-open'));
        ok('table closed again: the video plays again', window.__vid.play > pl0 || !vid.autoplay, [window.__vid.play - pl0, vid.autoplay]);
        ok('table closed again: the stage shows', getComputedStyle(stage).visibility === 'visible');
        const e0 = cnt(); await wait(600); const e1 = cnt();
        ok('table closed again: the lobby canvas draws again', e1 - e0 > 5, e1 - e0);
        CanvasRenderingContext2D.prototype.clearRect = cr;
        return out;
    });
    results.push(...formatChecks(q));
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    const good = printResults('tableperf', results); writeOut('tableperf', results); await h.close(); process.exit(good ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
