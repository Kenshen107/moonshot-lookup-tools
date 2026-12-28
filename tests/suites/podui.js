// Multiplayer table audit (2026-12-10, owner: "make sure our ui for multi-player is good and clean to use"):
// opens the hidden UI lab's 3 and 4 player boards at phone, tablet and desktop sizes and checks that every
// permanent, seat card and table button can actually be tapped (nothing on top of it), that your lands stay
// on screen, that chat bubbles let taps through, and that the page never scrolls sideways.
'use strict';
const path = require('path');
const { launch, formatChecks, printResults } = require('../lib/harness');

const AUDIT = `
(() => {
  const vis = el => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 2 && r.height > 2 && s.visibility !== 'hidden' && s.display !== 'none' && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; };
  const lab = el => (el.id ? '#' + el.id : '') + '.' + [...el.classList].slice(0, 3).join('.') + ' "' + (el.getAttribute('title') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 30) + '"';
  const out = { w: innerWidth, h: innerHeight, covered: [], offscreen: [], tiny: [] };
  const sel = '#oppSide .perm, #meSide .perm, .pod-chip, #turnBtn, #midBar button, #oppBar button, #meBar button, .bar button, #hand .hc, .seat-card button';
  const els = [...document.querySelectorAll(sel)].filter(vis);
  for (const el of els) {
    const r = el.getBoundingClientRect();
    let sc = el.parentElement, clipped = false;
    while (sc && sc !== document.body) { const cs = getComputedStyle(sc); if (/auto|scroll/.test(cs.overflowY + cs.overflowX) && (sc.scrollHeight > sc.clientHeight + 1 || sc.scrollWidth > sc.clientWidth + 1)) { const q = sc.getBoundingClientRect(); const cy = r.top + r.height / 2, cx = r.left + r.width / 2; if (cy < q.top || cy > q.bottom || cx < q.left || cx > q.right) { clipped = true; break; } } sc = sc.parentElement; }
    if (clipped) { out.scrolled = (out.scrolled || 0) + 1; continue; }
    // sample 5 points
    const pts = [[0.5, 0.5], [0.2, 0.25], [0.8, 0.25], [0.2, 0.8], [0.8, 0.8]];
    let hit = 0, by = {};
    for (const [fx, fy] of pts) {
      const x = r.left + r.width * fx, y = r.top + r.height * fy;
      if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
      const t = document.elementFromPoint(x, y);
      if (t && (el === t || el.contains(t) || t.contains(el))) hit++;
      else if (t) { const k = lab(t.closest('[id],[class]') || t); by[k] = (by[k] || 0) + 1; }
    }
    if (hit <= 1 && !el.matches('#hand .hc')) out.covered.push({ el: lab(el), hit, by });
    if (r.right > innerWidth + 1 || r.left < -1) out.offscreen.push(lab(el));
    if (el.matches('button') && (r.width < 28 || r.height < 24)) out.tiny.push(lab(el) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
  }
  return out;
})()
`;
const CASES = [['pod', ''], ['stress', ''], ['attack', ''], ['target', ''], ['crowded', ''], ['custom', '&players=3&creatures=5&oppCreatures=4&talk=1&deals=1']];
const SIZES = [[1440, 900], [768, 1024], [412, 915], [360, 740]];

(async () => {
    const h = await launch({ profileDir: path.join(__dirname, '..', '.cache', process.env.TEST_PROFILE || 'podui') });
    const results = [], errors = [];
    // three pages at a time (each board and size is its own page, so they don't affect each other); results are kept in the listed order
    const jobs = CASES.flatMap(([preset, extra]) => SIZES.map(([w, hh]) => ({ preset, extra, w, hh, out: [] })));
    let next = 0;
    await Promise.all([0, 1, 2].map(async () => {
        while (next < jobs.length) {
            const job = jobs[next++], { preset, extra, w, hh } = job;
            const check = (label, ok, detail) => job.out.push(...formatChecks([[label, ok, detail]]));
            const page = await h.ctx.newPage();
            page.on('pageerror', e => errors.push(`${preset} ${w}: ${e.message}`));
            await page.setViewportSize({ width: w, height: hh });
            await page.goto(`${h.server.url}/Spellslinger_Duels.html?uilab=${preset}&panel=0${extra}`);
            await page.waitForFunction('typeof needsOnboarding === "function" && (needsOnboarding = () => false, true)', null, { timeout: 30000 }); // (and don't open it later than this)
            await page.waitForFunction('typeof G !== "undefined" && G && G.players && G.players.length >= 2 && document.querySelector("#oppBar .pod-strip")', null, { timeout: 30000 });
            await page.waitForTimeout(1800);
            // a new player's "Choose your first deck" box can open after the test board on a busy machine; it isn't part of the table
            if (await page.evaluate(() => { const m = document.querySelector('.modal'); if (!m || !/Choose your first deck/.test(m.textContent)) return false; closeModal(); return true; })) await page.waitForTimeout(400);
            // the table fits its rows again after it is drawn; on a busy machine that takes longer, so wait until your rows
            // are inside your side (at most 8 s: rows that never fit still fail below)
            await page.waitForFunction('!sideSpills(document.getElementById("meSide"))', null, { timeout: 8000 }).catch(() => {});
            await page.waitForTimeout(200);
            const r = await page.evaluate(AUDIT);
            const lands = await page.evaluate(() => {
                const s = document.getElementById('meSide'), b = s.querySelector('.row-back');
                const sr = s.getBoundingClientRect(), br = b.getBoundingClientRect();
                const bubble = document.querySelector('#talkLayer .talk-bubble');
                const at = q => { const e = document.querySelector(q); if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom)]; };
                return { at: { side: at('#meSide'), creatures: at('#meSide .lane.creatures'), back: at('#meSide .row-back'), opp: at('#oppSide'), mid: at('#midBar'), hand: at('#hand'), css: s.style.cssText, refits: s._refits || 0 }, inside: br.top >= sr.top - 1 && br.bottom <= sr.bottom + 1, bubblePE: bubble ? getComputedStyle(bubble).pointerEvents : 'none', sx: document.documentElement.scrollWidth > innerWidth };
            });
            const tag = `${preset}${extra ? ' (3 players)' : ''} at ${w}px`;
            check(`${tag}: nothing covers a permanent, seat or table button`, r.covered.length === 0, r.covered.slice(0, 3));
            check(`${tag}: your lands and other permanents stay inside your side`, lands.inside, lands);
            check(`${tag}: chat bubbles let taps through and the page doesn't scroll sideways`, lands.bubblePE === 'none' && !lands.sx, lands);
            await page.close();
        }
    }));
    jobs.forEach(j => results.push(...j.out));
    await h.close();
    process.exit(printResults('podui', results, errors) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
