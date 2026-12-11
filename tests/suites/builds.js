// Stored builds (2026-12-10, docs/spellslinger-bot-chat-plan.md Phase 2): a page opened with ?build=<id> loads that release's scripts, style sheet and data files from one bundle file (served here by the test
// instead of the room server's R2 bucket), computes the same fingerprint as the release did, and falls back to the newest files with a warning when the build is missing. Also: tools/build_bundle.js gives
// the id the browser would compute.
'use strict';
const path = require('path');
const { launch, openTestPage, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');
const { build, fingerprint } = require(path.join(ROOT, 'tools', 'build_bundle.js'));

(async () => {
    const out = [], ok = (l, c, d) => out.push([l, !!c, d]);
    const h = await launch({ profileDir: undefined });
    const A = build(), bA = A.bundle;
    // a second release: one script differs, and one data file
    const bB = JSON.parse(JSON.stringify(bA)); bB.scripts[0] += '\nwindow.__MARK_B = 41 + 1;'; bB.data['data/auto-plans.json'] = '{"marker":"B"}';
    const idB = fingerprint(bB.order.map((n, i) => ({ name: n, text: bB.scripts[i] }))); bB.id = idB;
    ok('two releases have different ids', A.id !== idB && /^[0-9a-f]{8}$/.test(A.id) && /^[0-9a-f]{8}$/.test(idB), [A.id, idB]);
    const bundles = { [A.id]: bA, [idB]: bB };
    await h.ctx.addInitScript(() => { window.__BUILD_BASE = 'http://spellslinger.test/__builds'; });
    await h.ctx.route('http://spellslinger.test/__builds/**', r => {
        const m = new URL(r.request().url()).pathname.match(/^\/__builds\/b\/([0-9a-f]{8})\/bundle\.json$/);
        if (!m || !bundles[m[1]]) return r.fulfill({ status: 404, body: 'no such build' });
        return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(bundles[m[1]]) });
    });
    const errs = [];
    // 1. the normal page: its fingerprint is what the tool computes for the same texts (the test server patches the scripts a little, so use the texts the page got)
    let { page, errors } = await openTestPage(h.ctx, h.server);
    // The files the build tool packs are the ones in the page's loadGame([...]) list (the loader, 00-storage.js, is not among them); read exactly those through the page, as the page itself reads them.
    const order = require(path.join(ROOT, 'tools', 'build_bundle.js')).scriptList(require('fs').readFileSync(path.join(ROOT, 'Spellslinger_Duels.html'), 'utf8'));
    const got = await page.evaluate(async order => {
        const files = []; for (const n of order) files.push({ name: n, text: await (await fetch('spellslinger/' + n)).text() });
        return { files, hash: await liveCodeHash(), build: window.__BUILD, withLoader: [...document.scripts].some(s => /\/spellslinger\/00-storage\.js/.test(s.src)) };
    }, order);
    ok('the loader is on the page but not in the fingerprint (it is not in a stored build)', got.withLoader === true);
    ok('the tool computes the page fingerprint from the loadGame list (so a stored build id is what a room stores as cfg.code)', fingerprint(got.files) === got.hash, [fingerprint(got.files), got.hash]);
    ok('a normal page is not in build mode', got.build === null);
    errs.push(...errors); await page.close();
    // 2. a page opened on build B
    ({ page, errors } = await (async () => {
        const p = await h.ctx.newPage(); const es = []; p.on('pageerror', e => es.push(String(e.message || e)));
        await p.goto(`${h.server.url}/Spellslinger_Duels.html?format=none&build=${idB}`);
        await p.waitForFunction(() => window.__gameLoaded === true, null, { timeout: 60000 });
        return { page: p, errors: es };
    })());
    const b = await page.evaluate(async () => ({ mark: window.__MARK_B, id: window.__BUILD && window.__BUILD.id, hash: await liveCodeHash(), newGame: typeof newGame, live: typeof liveStep, banner: !!document.getElementById('buildBanner'), data: await (await fetch('spellslinger/data/auto-plans.json')).json(), srcs: [...document.scripts].filter(s => /\/spellslinger\//.test(s.src)).length, css: document.querySelectorAll('link[href*="spellslinger/styles.css"]').length, style: document.querySelectorAll('head style').length }));
    ok('build B\'s own script ran (its marker is set)', b.mark === 42, b);
    ok('the page computes build B\'s id as its fingerprint (what a room would store as cfg.code)', b.hash === idB && b.id === idB, [b.hash, idB]);
    ok('the game is there (newGame, the live code)', b.newGame === 'function' && b.live === 'function');
    ok('the game\'s data fetch is answered from the bundle', b.data && b.data.marker === 'B', b.data);
    ok('the game scripts are inline (only the loader itself is a file) and the style sheet came from the bundle', b.srcs === 1 && b.css === 0 && b.style >= 1, b);
    ok('a banner says an older version is loaded', b.banner);
    ok('the page works: a game can be set up', await page.evaluate(() => { try { return typeof makeObj === 'function' && typeof proposeDeal === 'function' && typeof botChatParse === 'function'; } catch (e) { return false; } }));
    errs.push(...errors); await page.close();
    // 3. a build that is not stored: the newest files load, with a warning
    ({ page, errors } = await (async () => {
        const p = await h.ctx.newPage(); const es = []; p.on('pageerror', e => es.push(String(e.message || e)));
        await p.goto(`${h.server.url}/Spellslinger_Duels.html?format=none&build=deadbeef`);
        await p.waitForFunction(() => window.__gameLoaded === true, null, { timeout: 60000 });
        return { page: p, errors: es };
    })());
    const f = await page.evaluate(() => ({ failed: window.__BUILD_FAILED, build: window.__BUILD, newGame: typeof newGame, banner: (document.getElementById('buildBanner') || {}).textContent || '', mark: window.__MARK_B }));
    ok('a missing build falls back to the newest files and says so', f.failed === 'deadbeef' && f.build === null && f.newGame === 'function' && /could not be loaded/.test(f.banner) && f.mark === undefined, f);
    // 4. liveBuildGo opens the build with the room code
    const g = await page.evaluate(() => { LIVE.code = 'ABCDE'; return liveBuildGo('0123abcd'); });
    await page.waitForURL(/build=0123abcd&join=ABCDE/, { timeout: 5000 }).catch(() => {});
    ok('liveBuildGo sends the page to ?build=<id>&join=<room>', g === true && /build=0123abcd&join=ABCDE/.test(page.url()), page.url());
    errs.push(...errors);
    const real = errs.filter(e => !/Failed to load resource|favicon|net::ERR|Scryfall|ERR_BLOCKED/i.test(e));
    ok('no page errors', real.length === 0, real.slice(0, 3));
    const results = formatChecks(out); const okAll = printResults('builds', results, []); writeOut('builds', results);
    await h.close(); process.exit(okAll ? 0 : 1);
})();
