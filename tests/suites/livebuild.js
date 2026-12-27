// Stored builds, end to end (2026-12-10, docs/spellslinger-bot-chat-plan.md Phase 2): two people play on a stored build (?build=<id>, loaded from the room server's R2). One closes the page and comes
// back on the NEWEST page, whose files are different: it must open the build the game started on by itself, rebuild the game there and be in step with the other player.
// Copied from liverejoin.js. Original header:
// Live play (prototype, 2026-12-09): two browsers meet in a room on a local copy of the room server (the spellslinger-club/spellslinger-data repo, found
// through LIVE_SERVER_REPO or ../spellslinger-data), start from one seed, and play real turns (land, creatures, attacks, blocks, end turn). Every turn
// must start in the same state on both browsers. Cards come live from Scryfall.
'use strict';
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const { launch, openTestPage, formatChecks, printResults, ROOT } = require('../lib/harness');
const { build } = require(path.join(ROOT, 'tools', 'build_bundle.js'));
const { spawnSync } = require('child_process');

const SERVER_REPO = process.env.LIVE_SERVER_REPO || path.resolve(__dirname, '..', '..', '..', 'spellslinger-data');
const PORT = 8797;
const LIST = [['Mountain', 6], ['Forest', 6], ['Plains', 6], ['Grizzly Bears', 4], ['Hill Giant', 3], ['Llanowar Elves', 3], ['Elvish Mystic', 3], ['Wind Drake', 3], ['Serra Angel', 2], ['Shivan Dragon', 2], ['Sol Ring', 1], ['Izzet Signet', 2], ['Divination', 1]];

const PREP = async ({ LIST }) => {
    const parsed = parseDeckText(LIST.map(([n, k]) => `${k} ${n}`).join('\n'));
    const rows = await resolveDeckCards([...parsed.commander, ...parsed.main]);
    const cards = {}; rows.forEach(r => { if (r.card) cards[r.card.id] = (cards[r.card.id] || 0) + (r.n || 1); });
    window.__deck = { name: 'Live test', format: 'casual', cards, commander: null, commander2: null };
    window.__trace = [];
    const snap = () => G.players.map(P => `${P.life}|${P.hand.length}|${P.library.length}|${P.bf.map(o => o.card.name).join(',')}|${P.gy.length}`).join(' / ');
    const bt = window.beginTurn;
    window.beginTurn = function (...a) { try { window.__trace.push(`T${G.turn}:${G.active}:${snap()}`); } catch (e) { /* no game yet */ } return bt.apply(this, a); };
    window.__TEST = false;
    window.__sleep = ms => new Promise(r => setTimeout(r, ms));
    // a simple "human": acts whenever this browser's seat must decide
    const tried = new Set();
    window.__acts = 0;
    window.__botOn = true;
    window.__bot = setInterval(() => {
        try {
            if (!window.__botOn || !LIVE.on || !G || G.over) return;
            const kb = document.getElementById('keepBtn'); if (kb) { kb.click(); return; }
            const bb = document.getElementById('bottomBtn');
            if (bb) { const need = mullBottom(G.players[LIVE.seat]); const hs = [...document.querySelectorAll('#modalHost .hc')].slice(0, need); hs.forEach(b => b.click()); const b2 = document.getElementById('bottomBtn'); if (b2 && !b2.disabled) b2.click(); return; }
            const pk = document.querySelector('#modalHost .pick-grid .pick-card'); if (pk) { pk.click(); window.__acts++; return; } // a card to choose (hand-size discard...)
            // paying by hand: tap what helps (Signets first, so their own {1} is funded by a land), then let the game pay the rest
            if (G.mode && G.mode.type === 'pay' && G.mode.who === LIVE.seat) {
                const P0 = G.players[LIVE.seat], srcs = manaSources(P0).filter(o => helpsPay(P0, o)).sort((a, b) => (manaOf(b).fee ? 1 : 0) - (manaOf(a).fee ? 1 : 0));
                window.__tapN = (window.__tapN || 0) + 1;
                if (srcs.length && window.__tapN % 7 !== 0) { const o = srcs[0], need = stillNeeded(P0, G.mode.cost, G.mode.extra, G.mode.opts), cols = landColorsOf(o); window.__taps = (window.__taps || 0) + 1; if (manaOf(o).fee) window.__sigTaps = (window.__sigTaps || 0) + 1; liveDo('tapForMana', o.uid, cols.find(c => need[c] > 0) || cols[0]); }
                else liveDo('autoPayRest');
                return;
            }
            if (liveDecider() !== LIVE.seat || G.busy || LIVE.queue.length) return;
            const P = G.players[LIVE.seat], m = G.mode, key = a => `${G.turn}:${G.phase}:${a}`;
            const once = (a, fn) => { if (tried.has(key(a))) return false; tried.add(key(a)); window.__acts++; fn(); return true; };
            if (m && m.type === 'block') { once('blk', () => liveDo('confirmBlocks')); return; }
            if (m && m.type === 'respond') { once('resp' + G.log.length, () => liveDo('passPriority')); return; }
            if (m && m.type === 'attack') { once('atk', () => { m.sel = new Set(P.bf.filter(canAttackWith).map(o => o.uid)); liveDo('confirmAttack'); }); return; }
            if (m) return;
            if (G.active !== LIVE.seat) return;
            if (G.phase === 'afterBlocks') { once('dmg', () => liveDo('dealDamage')); return; }
            if (G.phase === 'main1' || G.phase === 'main2') {
                const land = P.hand.find(o => Rx(o).kind === 'land');
                if (land && canPlayLand(P, land) && once('land' + P.hand.length, () => liveDo('humanPlayLand', land.uid))) return;
                for (const o of P.hand) if (Rx(o).kind !== 'land' && canCastNow(P, o) && once('cast' + o.uid, () => liveDo('humanCast', o.uid))) return;
                if (G.phase === 'main1' && P.bf.some(canAttackWith) && once('combat', () => liveDo('goToCombat'))) return;
                once('end', () => liveDo('endMyTurn'));
            }
        } catch (e) { window.__botErr = String(e && e.stack || e); }
    }, 120);
};


(async () => {
    if (!fs.existsSync(path.join(SERVER_REPO, 'wrangler.toml'))) { console.log('SKIP: room server repo not found at ' + SERVER_REPO); process.exit(0); }
    const persist = fs.mkdtempSync(require('os').tmpdir() + '/buildrejoin-');
    const { id: BID, bundle } = build();
    fs.writeFileSync(persist + '/bundle.json', JSON.stringify(bundle));
    const seed = spawnSync('npx', ['wrangler', 'r2', 'object', 'put', `spellslinger-builds/builds/${BID}/bundle.json`, '--file', persist + '/bundle.json', '--local', '--persist-to', persist], { cwd: SERVER_REPO, shell: process.platform === 'win32', encoding: 'utf8' });
    if (seed.status !== 0) { console.log('could not seed the local R2', (seed.stdout || '') + (seed.stderr || '')); process.exit(1); }
    const dev = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1', '--local', '--persist-to', persist, '--var', 'ALLOWED_ORIGINS:http://spellslinger.test', '--var', 'HUB_KEY:test-key'], { cwd: SERVER_REPO, shell: process.platform === 'win32', detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'] });
    let devLog = '', ready = false;
    dev.stdout.on('data', d => { devLog += d; if (/Ready on/.test(devLog)) ready = true; });
    dev.stderr.on('data', d => { devLog += d; });
    for (let i = 0; i < 120 && !ready; i++) await new Promise(r => setTimeout(r, 500));
    if (!ready) { console.log('room server did not start\n' + devLog.slice(-1200)); (process.platform === 'win32' ? require('child_process').spawnSync('taskkill', ['/pid', String(dev.pid), '/T', '/F']) : process.kill(-dev.pid, 'SIGTERM')); process.exit(1); }
    const out = [], ok = (label, cond, detail) => out.push([label, !!cond, detail]);
    const wait = ms => new Promise(r => setTimeout(r, ms));
    let h, errors = [], A, B; const clog = [];
    const state = p => p.page.evaluate(() => (typeof G !== 'undefined' && G ? { turn: G.turn, over: G.over, trace: window.__trace, err: window.__botErr, build: window.__BUILD && window.__BUILD.id, code: LIVE.codeHash, cfgCode: LIVE.cfg && LIVE.cfg.code, on: LIVE.on } : null));
    const setup = async p => { await p.page.evaluate(PREP, { LIST }); await p.page.evaluate(`store.set('liveServer', 'ws://127.0.0.1:${PORT}')`); };
    try {
        h = await launch({ profileDir: undefined, args: ['--disable-features=LocalNetworkAccessChecks,PrivateNetworkAccessSendPreflights,PrivateNetworkAccessRespectPreflightResults,BlockInsecurePrivateNetworkRequests'] });
        await h.ctx.addInitScript(port => { window.__BUILD_BASE = 'http://127.0.0.1:' + port; }, PORT);
        h.ctx.on('console', m => { const t = m.text(); if (/live:|build:/.test(t)) clog.push(t.slice(0, 300)); });
        // both players open the stored build, as if they had started the game before the page was updated
        A = await openTestPage(h.ctx, h.server, `format=none&legacy=1&build=${BID}`); B = await openTestPage(h.ctx, h.server, `format=none&legacy=1&build=${BID}`);
        ok('both pages loaded the stored build', (await state({ page: A.page })) === null && await A.page.evaluate(() => window.__BUILD && window.__BUILD.files && window.__BUILD.files.length > 100), BID);
        for (const p of [A, B]) await setup(p);
        const code = await A.page.evaluate(() => liveCreateRoom());
        await A.page.evaluate(c => liveJoin(c, 'Ana'), code); await B.page.evaluate(c => liveJoin(c, 'Bo'), code);
        await A.page.evaluate(() => liveSend({ t: 'info', info: { deck: window.__deck } })); await B.page.evaluate(() => liveSend({ t: 'info', info: { deck: window.__deck } }));
        await A.page.waitForFunction(() => LIVE.players.length === 2 && LIVE.players.every(p => p.ready), null, { timeout: 15000 });
        await A.page.evaluate(() => (LIVE.authMode = false, liveStartClick()));
        await B.page.waitForFunction(() => typeof G !== 'undefined' && G && G.players, null, { timeout: 150000 });
        const tok = await B.page.evaluate(() => LIVE.token);
        const s0 = await state(A);
        ok('the room stores the build id as the game\'s code', s0.cfgCode === BID && s0.code === BID, [s0.cfgCode, s0.code]);
        const t0 = Date.now(); while (Date.now() - t0 < 150000) { const s = await state(A); if (s && s.turn >= 4) break; await wait(1000); }
        await B.page.evaluate(() => STORAGE.flush()); await B.page.close();
        await wait(2000);
        // Bo comes back on the NEWEST page (different files): the game must be opened on the build it started on
        const B2 = await openTestPage(h.ctx, h.server, 'format=none&legacy=1'); await B2.page.evaluate(`store.set('liveServer', 'ws://127.0.0.1:${PORT}')`);
        await B2.page.evaluate(([c, t]) => store.set('liveTok:' + c, t), [code, tok]);
        const newest = await B2.page.evaluate(async () => { await liveCodeHash(); return LIVE.codeHash; });
        ok('the newest page really has other game files than the game started on', newest !== BID, [newest, BID]);
        await B2.page.evaluate(c => liveJoin(c, 'Bo'), code);
        await B2.page.waitForURL(new RegExp('build=' + BID + '.*join=' + code), { timeout: 30000 });
        await B2.page.waitForFunction(() => window.__gameLoaded === true && window.__BUILD && window.__BUILD.files, null, { timeout: 60000 });
        // (the invite link joins by itself in a real page; the test pages skip that, so join the way the other suites do)
        await B2.page.evaluate(PREP, { LIST }); await B2.page.evaluate(`store.set('liveServer', 'ws://127.0.0.1:${PORT}')`);
        await B2.page.evaluate(c => liveJoin(c, 'Bo'), code);
        await B2.page.waitForFunction(() => typeof G !== 'undefined' && G && G.players && LIVE.on && !LIVE.loading && !LIVE.fast, null, { timeout: 150000 });
        const [sa, sb] = await Promise.all([state(A), state(B2)]);
        const codeB = await B2.page.evaluate(() => liveCodeHash());
        ok('the page opened the build the game started on, by itself', sb.build === BID && codeB === BID, [sb.build, codeB]);
        ok('Bo is back in the same game (turn ' + sb.turn + ', Ana on ' + sa.turn + ')', Math.abs(sa.turn - sb.turn) <= 1, [sa.turn, sb.turn]);
        const t1 = Date.now(); let tt = sb.turn;
        while (Date.now() - t1 < 90000) { const s = await state(B2); tt = s.turn; if (tt >= sb.turn + 2 || s.over) break; await wait(1000); }
        const [sa2, sb2] = await Promise.all([state(A), state(B2)]);
        const mapOf = tr => Object.fromEntries((tr || []).map(x => [x.split(':')[0], x]));
        const ma = mapOf(sa2.trace), mb = mapOf(sb2.trace), common = Object.keys(mb).filter(k => ma[k]);
        ok('the game carries on, and every turn since matches Ana\'s (' + common.length + ' turns)', common.length >= 2 && common.every(k => ma[k] === mb[k]) && tt >= sb.turn + 1, { common, tt, from: sb.turn });
        ok('no bot errors', !sa2.err && !sb2.err, [sa2.err, sb2.err]);
        errors = [...A.errors, ...B2.errors];
    } catch (e) { ok('test ran', false, String(e && e.message)); console.log('LOG', JSON.stringify(clog.slice(-12))); }
    try { if (h) await h.close(); } catch (e) { /* closed */ }
    (process.platform === 'win32' ? require('child_process').spawnSync('taskkill', ['/pid', String(dev.pid), '/T', '/F']) : process.kill(-dev.pid, 'SIGTERM'));
    const real = errors.filter(e => !/Failed to load resource|favicon|net::ERR|Scryfall|ERR_BLOCKED/i.test(e));
    ok('no page errors', real.length === 0, real.slice(0, 3));
    out.forEach(([l, c, d]) => console.log((c ? 'PASS ' : 'FAIL ') + l + (c ? '' : ' ' + JSON.stringify(d))));
    const f = out.filter(o => !o[1]).length;
    console.log(`livebuild: ${out.length - f}/${out.length} passed`);
    process.exit(f ? 1 : 0);
})();
