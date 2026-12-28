// Shared helpers for the Spellslinger Duels tests.
// - answers requests for http://spellslinger.test/ from the repo's files (no web server)
// - launches the installed Chromium through the proxy when HTTPS_PROXY is set
// - opens the game in "test" mode: autoplay URL, but no turn starts by itself
//   (the served game file gets `if (!window.__TEST) beginTurn();`), so a test can
//   build any board it wants and call the engine directly.
'use strict';
const fs = require('fs');
const path = require('path');

// GAME_ROOT lets a test run against another checkout (for example a git worktree of an older commit) to compare results
const ROOT = process.env.GAME_ROOT ? path.resolve(process.env.GAME_ROOT) : path.resolve(__dirname, '..', '..');
const OUT_ROOT = path.resolve(__dirname, '..', '..');

function loadPlaywright() {
    const tries = [process.env.PLAYWRIGHT_MODULE, 'playwright', '/opt/node22/lib/node_modules/playwright', '/usr/lib/node_modules/playwright', '/usr/local/lib/node_modules/playwright'].filter(Boolean);
    for (const t of tries) { try { return require(t); } catch (e) { /* try the next */ } }
    throw new Error('Playwright for Node was not found. Set PLAYWRIGHT_MODULE=/path/to/node_modules/playwright');
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.gz': 'application/gzip' };

// Patches applied to every served text file, only active when window.__TEST is set: no turn starts by itself
// (the game begins one at the end of newGame() and endTurn()) and ?autoplay doesn't start its own game.
// Both patches are plain text matches, so they keep working after the file is split.
function patch(text) {
    return text
        .replace(/^(\s*)beginTurn\(\);(\s*\n\})/mg, '$1if (!window.__TEST) beginTurn();$2')
        // the test lab (tests/lab.js, window.__LAB) skips the zero-length waits between steps
        .replace('const pause = ms => sleep(AUTOPLAY ? 0 : ms);', 'const pause = ms => (window.__LAB ? Promise.resolve() : sleep(AUTOPLAY ? 0 : ms));')
        // ?autoplay would also start its own background game while a test is running
        .replace(/if \(AUTOPLAY\) autoTest\(\);/g, 'if (AUTOPLAY && !window.__TEST && !window.__LAB) autoTest();');
}

const SITE = 'http://spellslinger.test';
// The repo's files, and the card file, come from a small web server inside this process (2026-12-27; it was a Playwright route before, which passes every byte of
// 330 scripts and the 21 MB card file through the debugging channel on every page load). The address stays http://spellslinger.test: the browser is told where it is.
const CARD_FILE = path.join(ROOT, 'tests', 'data', 'cards_all.json');
const served = new Map(); // file -> { key, body }: a patched script is kept until the file changes
function fileBody(file, ext) {
    const st = fs.statSync(file), key = st.mtimeMs + ':' + st.size, had = served.get(file);
    if (had && had.key === key) return had.body;
    let body = fs.readFileSync(file);
    if (ext === '.html' || ext === '.js') body = Buffer.from(patch(body.toString('utf8')));
    served.set(file, { key, body });
    return body;
}
const NO_PICTURES = /\.(png|jpe?g|gif|webp|svg|woff2?)$/;
function startServer() {
    const server = require('http').createServer((req, res) => {
        try {
            let p = decodeURIComponent(new URL(req.url, SITE).pathname);
            if (p === '/') p = '/Spellslinger_Duels.html';
            const file = p === '/__cards.json' ? CARD_FILE : path.join(ROOT, p);
            if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('not found'); }
            if (NO_PICTURES.test(p)) { res.writeHead(404); return res.end(); }
            const ext = path.extname(file), body = fileBody(file, ext), tag = `"${served.get(file).key}"`;
            // the browser asks every time but keeps its compiled copy of an unchanged script, also between runs (a profile folder is reused)
            const head = { 'content-type': TYPES[ext] || 'application/octet-stream', 'cache-control': 'no-cache', etag: tag };
            if (req.headers['if-none-match'] === tag) { res.writeHead(304, head); return res.end(); }
            res.writeHead(200, head);
            res.end(body);
        } catch (e) { res.writeHead(500); res.end(String(e)); }
    });
    return new Promise(done => server.listen(0, '127.0.0.1', () => done(server)));
}

const PICTURES = /\.(png|jpe?g|gif|webp|svg|woff2?)(\?.*)?$|cards\.scryfall\.io|fonts\.(googleapis|gstatic)\.com|api\.qrserver\.com/;
async function launch(opts = {}) {
    const pw = loadPlaywright();
    const profileDir = opts.profileDir || path.join(OUT_ROOT, 'tests', '.cache', process.env.TEST_PROFILE || 'profile');
    fs.mkdirSync(profileDir, { recursive: true });
    const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
    const files = await startServer();
    const ctx = await pw.chromium.launchPersistentContext(profileDir, {
        executablePath: process.env.PW_CHROMIUM || '/opt/pw-browsers/chromium',
        args: ['--no-sandbox', `--host-resolver-rules=MAP spellslinger.test 127.0.0.1:${files.address().port}`, ...(opts.args || [])],
        proxy: proxy ? { server: proxy, bypass: '127.0.0.1,localhost,spellslinger.test' } : undefined,
        ignoreHTTPSErrors: true,
        viewport: opts.viewport || { width: 1280, height: 800 }
    });
    // Suites used to serve the card file with a route of their own; the server above does it now
    const route = ctx.route.bind(ctx);
    let pictures = false; // a suite that serves some of the game's pictures itself needs them let through to its route; the others are refused by a route instead
    ctx.route = async (url, ...rest) => {
        if (url === `${SITE}/__cards.json` && fs.existsSync(CARD_FILE)) return;
        if (!pictures && url instanceof RegExp && /png|jpg|webp/.test(url.source)) { pictures = true; await route(PICTURES, r => r.abort()); }
        return route(url, ...rest);
    };
    // Card pictures and web fonts are not needed (and are blocked by the sandbox proxy anyway)
    // Blocked by the browser itself: any Playwright route makes every request of every page wait for this process, and turns the browser's cache off
    const BLOCKED = [...(opts.lobbyMotion ? [] : ['*.mp4', '*.mp4?*', '*.webm', '*.webm?*']), '*.png', '*.jpg', '*.jpeg', '*.gif', '*.webp', '*.svg', '*.woff', '*.woff2', '*.png?*', '*.jpg?*', '*.jpeg?*', '*.gif?*', '*.webp?*', '*.svg?*', '*.woff?*', '*.woff2?*', '*cards.scryfall.io*', '*fonts.googleapis.com*', '*fonts.gstatic.com*', '*api.qrserver.com*'];
    // The lobby's moving decoration (hero video, motes, bobbing mana dots) is still in tests: while anything on a page moves the browser repaints all of it 60 times a second,
    // more than one processor core for every open test page. A suite about that decoration passes { lobbyMotion: true }.
    if (!opts.lobbyMotion) await ctx.addInitScript(() => {
        const add = () => { const st = document.createElement('style'); st.textContent = '#view-home .al-motes { visibility: hidden !important; } #view-home .mana-pips *, #view-home [class*="pip"] { animation: none !important; }'; (document.head || document.documentElement).appendChild(st); };
        if (document.documentElement) add(); else document.addEventListener('readystatechange', add, { once: true });
    });
    const newPage = ctx.newPage.bind(ctx);
    ctx.newPage = async () => {
        const page = await newPage();
        if (pictures) return page;
        const cdp = await ctx.newCDPSession(page);
        await cdp.send('Network.enable');
        await cdp.send('Network.setBlockedURLs', { urls: BLOCKED });
        return page;
    };
    const server = { url: SITE };
    return { ctx, server, close: async () => { await ctx.close(); files.closeAllConnections(); files.close(); } };
}

// Opens the game with no game running yet; the page's functions are then called through page.evaluate.
async function openTestPage(ctx, server, query = 'autoplay&format=none') {
    await ctx.addInitScript(() => { window.__TEST = true; });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(String(e.message || e)));
    await page.goto(`${server.url}/Spellslinger_Duels.html?${query}`);
    await page.waitForFunction(() => typeof newGame === 'function' && typeof rulesFor === 'function', null, { timeout: 30000 });
    // ...and the last script too: under load a suite could start before the late files (banter, politics, cosmetics) had arrived
    await page.waitForFunction(() => window.__gameLoaded === true, null, { timeout: 60000 }).catch(() => {});
    await page.waitForTimeout(800);
    return { page, errors };
}

// In-page helpers every suite uses. Installed once with installHelpers(page).
const HELPERS = `
// A suite that plays a seat as a person can call T.answerTargets(): a target prompt nobody answers for a moment gets the computer's pick (and a "respond?" prompt lets it resolve), so one prompt can't stop every later check
window.T = {
    answerTargets(ms = 250) { let last = null, since = 0; return setInterval(() => { const m = G && G.mode; if (!m || !['target', 'respond'].includes(m.type) || !m.resolve) { last = null; return; } if (m !== last) { last = m; since = Date.now(); return; } if (Date.now() - since < ms) return; last = null; G.mode = null; if (m.type === 'respond') { m.resolve(false); return; } m.resolve(aiPickTarget(G.players[m.who], m.e, m.source, m.valid) || aiForcedTarget(G.players[m.who], m.e, m.valid) || null); }, 60); },
    // Cards by name from Scryfall (through the game's own loader and card cache)
    async cards(names) {
        const parsed = parseDeckText(names.map(n => '1 ' + n).join('\\n'));
        const rows = await resolveDeckCards([...parsed.commander, ...parsed.main]);
        const C = {};
        rows.forEach(r => { if (r.card) C[r.card.name] = r.card; });
        return C;
    },
    async newGame(extra) {
        T._decks = T._decks || [await listToOppDeck('1 Tyrox, Saurid Tyrant\\n98 Mountain', 'commander'), await listToOppDeck('1 Tyrox, Saurid Tyrant\\n98 Mountain', 'commander')];
        await newGame(T._decks[0], T._decks[1]);
        G.active = 0; G.turn = 5; G.phase = 'main1'; G.busy = false; G.firstTurn = false;
        return [G.players[0], G.players[1]];
    },
    put(P, card, extra) { const o = makeObj(card, P.i); putOntoBattlefield(P, o); o.sick = false; Object.assign(o, extra || {}); return o; },
    lands(P, C, n) { for (let i = 0; i < n; i++) { const m = makeObj(C['Mountain'], P.i); putOntoBattlefield(P, m); m.sick = false; } },
    clear() { G.players.forEach(P => { ['bf', 'hand', 'gy', 'exile'].forEach(z => P[z].splice(0)); }); G.stack.length = 0; G.attackers = []; G.blocks = {}; G.trigQ = []; G.mode = null; G.over = false; G.extraCombat = 0; G.combatFired = false; },
    // Every card in exactly one zone, no NaN life or power: returns a list of problems
    invariants() {
        const bad = [], seen = new Set();
        G.players.forEach(P => ['hand', 'bf', 'gy', 'exile', 'library', 'command'].forEach(z => (P[z] || []).forEach(x => { if (seen.has(x.uid)) bad.push('duplicate ' + x.card.name); seen.add(x.uid); })));
        G.players.forEach(P => { if (isNaN(P.life)) bad.push('NaN life ' + P.name); });
        allPerms().filter(isCreature).forEach(x => { if (isNaN(pow(x)) || isNaN(tou(x))) bad.push('NaN P/T ' + x.card.name); });
        return bad;
    }
};
`;
async function installHelpers(page) { await page.evaluate(HELPERS); }

// Runs a list of named checks in the page. A check is [label, passed, detail?].
// A check's detail may hold game objects that point at each other
function safeJSON(v) { const up = []; try { return JSON.stringify(v) || ''; } catch (e) { return JSON.stringify(v, function (k, x) { if (x && typeof x === 'object') { while (up.length && up[up.length - 1] !== this) up.pop(); if (up.includes(x)) return '[circular]'; up.push(x); } return x; }) || ''; } }
function formatChecks(list) {
    return list.map(([label, ok, detail]) => ({ label, ok: !!ok, detail: detail === undefined ? undefined : safeJSON(detail).slice(0, 300) }));
}

function printResults(suite, results, extraErrors = []) {
    const failed = results.filter(r => !r.ok);
    results.forEach(r => console.log(`${r.ok ? 'PASS' : 'FAIL'} ${r.label}${r.detail !== undefined ? ' ' + r.detail : ''}`));
    extraErrors.forEach(e => console.log('PAGE ERROR', e));
    console.log(`${suite}: ${results.length - failed.length}/${results.length} passed${extraErrors.length ? `, ${extraErrors.length} page errors` : ''}`);
    return failed.length === 0 && extraErrors.length === 0;
}

function writeOut(name, data) {
    const dir = path.join(OUT_ROOT, 'tests', '.out');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, name + '.json'), JSON.stringify(data, null, 1));
}

module.exports = { ROOT, launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, loadPlaywright };
