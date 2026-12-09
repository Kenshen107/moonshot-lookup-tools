// Cloud saves, leaderboards, the weekly challenge and the shared cache (16d-cloud.js, 16e-boards.js; 2026-12-09).
// Starts a local copy of the cloud server (spellslinger-club/spellslinger-data, folder cloud/, found through LIVE_SERVER_REPO or ../spellslinger-data)
// and opens the game on two separate "devices" (two browser profiles), then: make a cloud save, link the second device with a code, sync both ways,
// resolve a clash, send a finished game to the leaderboard, start the weekly challenge from one seed on both devices, and fetch a card through the cache.
'use strict';
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn } = require('child_process');
const { launch, openTestPage, installHelpers, formatChecks, printResults } = require('../lib/harness');

const SERVER_REPO = process.env.LIVE_SERVER_REPO || path.resolve(__dirname, '..', '..', '..', 'spellslinger-data');
const DIR = path.join(SERVER_REPO, 'cloud');
const PORT = 8797, BASE = `http://127.0.0.1:${PORT}`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const NO_PNA = ['--disable-features=LocalNetworkAccessChecks,PrivateNetworkAccessSendPreflights,PrivateNetworkAccessRespectPreflightResults,BlockInsecurePrivateNetworkRequests'];

(async () => {
    if (!fs.existsSync(path.join(DIR, 'wrangler.toml'))) { console.log('SKIP: cloud server not found at ' + DIR); process.exit(0); }
    const dev = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1', '--local', '--persist-to', fs.mkdtempSync(path.join(os.tmpdir(), 'cloud-state-')), '--var', 'ALLOWED_ORIGINS:http://spellslinger.test'], { cwd: DIR, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
    const stopDev = () => { try { process.kill(-dev.pid, 'SIGTERM'); } catch (e) { try { dev.kill('SIGTERM'); } catch (e2) { /* gone */ } } };
    let devLog = '', ready = false;
    dev.stdout.on('data', d => { devLog += d; if (/Ready on/.test(devLog)) ready = true; });
    dev.stderr.on('data', d => { devLog += d; });
    for (let i = 0; i < 120 && !ready; i++) await sleep(500);
    if (!ready) { console.log('cloud server did not start\n' + devLog.slice(-1200)); stopDev(); process.exit(1); }
    const out = [], ok = (label, cond, detail) => { out.push([label, !!cond, detail]); if (process.env.CLOUD_VERBOSE) console.log((cond ? 'ok ' : 'NO ') + label); };
    const hs = [], errors = [];
    try {
        // two devices: two separate browser profiles (separate saved data)
        const open = async (tag) => {
            const h = await launch({ profileDir: fs.mkdtempSync(path.join(os.tmpdir(), 'cloud-' + tag + '-')), args: NO_PNA });
            hs.push(h);
            await h.ctx.addInitScript(base => { window.__CLOUD_BASE = base; window.__CLOUD_FORCE = true; }, BASE);
            return page(h, 'cloudcache=1');
        };
        // a second page on the same device (same saved data) in autoplay, so test games don't wait for a person's mulligan
        const page = async (h, q) => {
            const p = await openTestPage(h.ctx, h.server, q);
            p.h = h;
            p.reqs = [];
            if (process.env.CLOUD_VERBOSE) p.page.on('pageerror', e => console.log('STACK', q, e.stack));
            p.page.on('request', r => p.reqs.push(r.url()));
            await installHelpers(p.page);
            await p.page.evaluate(() => { closeModal(); });
            return p;
        };
        const A = await open('a'), B = await open('b');
        const ev = (p, fn, arg) => p.page.evaluate(fn, arg);

        // 1. a cloud save on device A
        await ev(A, () => { profile.coins = 1234; saveProfile(); cloudPanel(); });
        ok('the panel offers a new cloud save', await ev(A, () => !!document.querySelector('#modalHost #cloudName') && !!document.querySelector('#modalHost #cloudCode')));
        await ev(A, () => { $('cloudName').value = 'Ana'; return cloudCreate(); });
        let la = await ev(A, () => cloudLink());
        ok('account made and saved (revision 1)', la && la.name === 'Ana' && la.rev === 1 && /^[0-9a-f]{32}$/.test(la.id), la && { name: la.name, rev: la.rev });
        ok('the panel shows it in sync', await ev(A, () => /In sync/.test(($('cloudPanelBox') || {}).textContent || '')));

        // 2. device B joins with a code and gets A's progress
        await ev(A, () => cloudMakeCode());
        await A.page.waitForSelector('#modalHost .cloud-code', { timeout: 10000 });
        const code = await ev(A, () => document.querySelector('#modalHost .cloud-code').textContent.trim());
        ok('a 6-character link code', /^[A-Z2-9]{6}$/.test(code), code);
        await ev(B, c => { profile.coins = 5; profile.decks = []; profile.collection = {}; saveProfile(); cloudPanel(); $('cloudCode').value = c; return cloudClaim(); }, code);
        ok('device B now has device A\'s save', await ev(B, () => profile.coins === 1234 && cloudLink().rev === 1), await ev(B, () => [profile.coins, cloudLink() && cloudLink().rev]));

        // 3. a change on B reaches A
        await ev(B, () => { profile.coins = 999; saveProfile(); return cloudSync(accounts.current); });
        await ev(A, () => cloudSync(accounts.current));
        ok('a change on one device reaches the other', await ev(A, () => profile.coins === 999 && cloudLink().rev === 2), await ev(A, () => [profile.coins, cloudLink().rev]));
        ok('saving waits a few seconds, then sends (one upload for several saves)', await ev(A, async () => { profile.coins = 1000; saveProfile(); profile.coins = 1001; saveProfile(); await new Promise(r => setTimeout(r, 7500)); while (CLOUD.busy) await new Promise(r => setTimeout(r, 200)); return cloudLink().rev === 3; }), await ev(A, () => cloudLink().rev));
        await ev(B, () => cloudSync(accounts.current));
        ok('...and the other device picks it up', await ev(B, () => profile.coins === 1001));

        // 4. both change: the player chooses
        await ev(A, () => { profile.coins = 1; store.set('profile:' + accounts.current, profile); });
        await ev(B, () => { profile.coins = 2; store.set('profile:' + accounts.current, profile); return cloudSync(accounts.current); });
        await ev(A, () => cloudSync(accounts.current));
        ok('a clash asks which save to keep', await ev(A, () => !!document.querySelector('#modalHost .cloud-pick') && /Two different saves/.test($('modalHost').textContent)));
        await ev(A, () => cloudKeep(accounts.current, 'cloud'));
        ok('"Use the cloud\'s" loads the other device\'s save', await ev(A, () => profile.coins === 2 && CLOUD.status[accounts.current].state === 'ok'), await ev(A, () => profile.coins));
        await ev(A, () => { profile.coins = 77; store.set('profile:' + accounts.current, profile); });
        await ev(B, () => { profile.coins = 88; store.set('profile:' + accounts.current, profile); return cloudSync(accounts.current); });
        await ev(A, async () => { await cloudSync(accounts.current); await cloudKeep(accounts.current, 'here'); });
        await ev(B, () => cloudSync(accounts.current));
        ok('"Keep this device\'s" wins on the other device too', await ev(B, () => profile.coins === 77), await ev(B, () => profile.coins));

        // 5. menus have the entries
        ok('the menu has Cloud save and Leaderboards', await ev(A, () => { desktopMenuSheet(); const t = $('sheetHost').textContent; closeSheet(); return /Cloud save/.test(t) && /Leaderboards/.test(t); }));
        ok('Home has the weekly challenge tile', await ev(A, () => !!document.querySelector('#view-home .t-chal')));

        // 6. weekly challenge: same deck and shuffle for both devices
        const wk = await ev(A, () => weeklyChallenge());
        ok('a challenge for this week', wk && /^\d{4}-W\d{2}$/.test(wk.week) && wk.key && wk.seed, wk && { week: wk.week, key: wk.key });
        ok('the same challenge on both devices', JSON.stringify(await ev(B, () => { const c = weeklyChallenge(); return [c.week, c.key, c.seed]; })) === JSON.stringify([wk.week, wk.key, wk.seed]));
        const [AP, BP] = [await page(A.h, 'autoplay&format=none&cloudcache=1'), await page(B.h, 'autoplay&format=none&cloudcache=1')];
        const order = p => ev(p, async () => { const c = weeklyChallenge(); CHAL.pending = { week: c.week, seed: c.seed, at: Date.now() }; await T.newGame(); return { ch: G.challenge, lib: G.players[1].library.map(o => o.uid).join(','), first: G.players.map(P => P.hand.length).join() }; });
        const oa = await order(AP), ob = await order(BP);
        ok('a challenge game is marked and seeded', oa.ch === wk.week && ob.ch === wk.week, [oa.ch, ob.ch]);
        ok('both devices get the same shuffle', oa.lib === ob.lib && oa.lib.length > 20);
        const plain = await ev(AP, async () => { await T.newGame(); return { ch: G.challenge || null, lib: G.players[1].library.map(o => o.uid).join(',') }; });
        ok('an ordinary game afterwards is not a challenge and not seeded', plain.ch === null && plain.lib !== oa.lib);

        // 7. leaderboards: a finished game goes up, with the challenge week
        await ev(AP, async () => { const c = weeklyChallenge(); CHAL.pending = { week: c.week, seed: c.seed, at: Date.now() }; await T.newGame(); G.turn = 9; G.players[0].isAI = false; G.over = false; endGame(0, 'test win'); await new Promise(r => setTimeout(r, 1500)); });
        await ev(AP, () => { closeModal(); leaveGame(); });
        ok('the challenge seed is put away after the game', await ev(AP, () => GAME_RNG === null));
        await ev(BP, async () => { await T.newGame(); G.turn = 14; G.players[0].isAI = false; G.over = false; endGame(1, 'test loss'); await new Promise(r => setTimeout(r, 1500)); closeModal(); leaveGame(); });
        const top = await ev(A, async () => { boardsPanel('chal'); while (!BOARDS.data && !BOARDS.err) await new Promise(r => setTimeout(r, 100)); await new Promise(r => setTimeout(r, 300)); return { d: BOARDS.data, html: $('modalHost').textContent }; });
        ok('this week\'s board lists the account', top.d && top.d.players.length === 1 && top.d.players[0].name === 'Ana' && top.d.players[0].games === 2 && top.d.players[0].wins === 1, top.d && top.d.players);
        ok('the challenge board has the 9-turn win', top.d && top.d.challenge.length === 1 && top.d.challenge[0].best === 9, top.d && top.d.challenge);
        ok('the challenge tab shows the opponent and a Play button', /beat /.test(top.html) && /9 turns/.test(top.html));
        ok('my numbers show on top', top.d && top.d.me && top.d.me.week.games === 2);
        await ev(A, () => cloudSetBoard(false));
        const hid = await ev(A, async () => { BOARDS.data = null; await boardsLoad(); return BOARDS.data; });
        ok('"Show me on the leaderboards" off hides the player', hid && hid.players.length === 0 && hid.me.hidden === true);
        ok('games wait in a queue when the cloud is unreachable', await ev(B, async () => { const real = CLOUD_BASE; window.__off = true; const f = window.fetch; window.fetch = (u, o) => (String(u).startsWith(real) ? Promise.reject(new TypeError('offline')) : f(u, o)); await boardsSend(accounts.current, { result: 'win', format: 'commander', turns: 3 }); const n1 = store.get('cloudQueue:' + accounts.current, []).length; window.fetch = f; await boardsFlush(); return n1 === 1 && store.get('cloudQueue:' + accounts.current, []).length === 0; }));

        // 8. the shared cache
        const got = await ev(A, async () => { const r = await fetch('https://api.scryfall.com/cards/named?exact=Opt'); const j = await r.json(); return { name: j.name, cache: r.headers.get('x-cache') }; });
        ok('a Scryfall request goes through the cache', got.name === 'Opt' && A.reqs.some(u => u.startsWith(BASE + '/c/sf/cards/named')), got);
        const again = await ev(A, async () => (await fetch('https://api.scryfall.com/cards/named?exact=Opt')).headers.get('x-cache'));
        ok('the second time it comes from the cache', again === 'HIT', again);
        const coll = await ev(A, async () => { const r = await fetch('https://api.scryfall.com/cards/collection', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ identifiers: [{ name: 'Opt' }] }) }); return (await r.json()).data.map(c => c.name); });
        ok('the card-collection POST goes through too', coll[0] === 'Opt' && A.reqs.some(u => u.startsWith(BASE + '/c/sf/cards/collection')));
        const fb = await ev(A, async () => { const j = await (await fetch('https://api.scryfall.com/cards/named?exact=Shock&__fail=1')).json(); return j.name; });
        ok('with the cache off the request goes straight to the source', await ev(A, async () => { store.set('cloudCache', false); const n = performance.now(); const r = await fetch('https://api.scryfall.com/cards/named?exact=Opt'); store.set('cloudCache', true); return r.ok && !r.headers.get('x-cache'); }) && fb === 'Shock');

        // 9. sign out and delete
        await ev(B, async () => { window.confirm = () => true; await cloudSignOut(); });
        ok('signing out forgets the key on that device only', await ev(B, () => !cloudLink()) && await ev(A, () => !!cloudLink()));
        await ev(A, async () => { window.prompt = () => 'DELETE'; await cloudDelete(); });
        ok('delete removes the cloud save', await ev(A, () => !cloudLink()));
        await A.page.setViewportSize({ width: 360, height: 740 });
        for (const [label, fn] of [['cloud save', 'cloudPanel'], ['leaderboards', "boardsPanel"]]) {
            const r = await ev(A, async f => { window[f](); await new Promise(res => setTimeout(res, 400)); const b = document.querySelector('#modalHost .box'); const out = { box: b.scrollWidth <= b.clientWidth + 1, page: document.documentElement.scrollWidth <= 361 }; closeModal(); return out; }, fn);
            ok(`the ${label} panel fits at 360px`, r.box && r.page, r);
        }
        errors.push(...A.errors, ...B.errors, ...AP.errors, ...BP.errors);
    } catch (e) { ok('test ran', false, String(e && e.stack || e)); }
    for (const h of hs) { try { await h.close(); } catch (e) { /* closed */ } }
    stopDev();
    process.exit(printResults('cloud', formatChecks(out), errors) ? 0 : 1);
})();
