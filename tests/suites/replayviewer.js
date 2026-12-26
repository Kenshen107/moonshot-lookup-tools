// Live play (prototype, 2026-12-09): two browsers meet in a room on a local copy of the room server (the spellslinger-club/spellslinger-data repo, found
// through LIVE_SERVER_REPO or ../spellslinger-data), start from one seed, and play real turns (land, creatures, attacks, blocks, end turn). Every turn
// must start in the same state on both browsers. Cards come live from Scryfall.
'use strict';
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const { launch, openTestPage, formatChecks, printResults } = require('../lib/harness');

const SERVER_REPO = process.env.LIVE_SERVER_REPO || path.resolve(__dirname, '..', '..', '..', 'spellslinger-data');
const PORT = 8796;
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
    const dev = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1', '--local', '--persist-to', fs.mkdtempSync(require('os').tmpdir() + '/viewer-'), '--var', 'ALLOWED_ORIGINS:http://spellslinger.test', '--var', 'HUB_KEY:test-key'], { cwd: SERVER_REPO, shell: process.platform === 'win32', detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'] });
    let devLog = '', ready = false;
    dev.stdout.on('data', d => { devLog += d; if (/Ready on/.test(devLog)) ready = true; });
    dev.stderr.on('data', d => { devLog += d; });
    for (let i = 0; i < 120 && !ready; i++) await new Promise(r => setTimeout(r, 500));
    if (!ready) { console.log('room server did not start\n' + devLog.slice(-1200)); (process.platform === 'win32' ? require('child_process').spawnSync('taskkill', ['/pid', String(dev.pid), '/T', '/F']) : process.kill(-dev.pid, 'SIGTERM')); process.exit(1); }
    const out = [], ok = (label, cond, detail) => out.push([label, !!cond, detail]);
    const wait = ms => new Promise(r => setTimeout(r, ms));
    let h, errors = [], A, B, C;
    const setup = async p => { await p.page.evaluate(PREP, { LIST }); await p.page.evaluate(`store.set('liveServer', 'ws://127.0.0.1:${PORT}')`); };
    const snap = p => p.page.evaluate(() => G ? { turn: G.turn, over: G.over, life: G.players.map(P => P.life), hands: G.players.map(P => P.hand.length), libs: G.players.map(P => P.library.length), bf: G.players.map(P => P.bf.map(o => o.card.name).join(',')), trace: window.__trace.slice(), err: window.__botErr } : null);
    const idle = p => p.page.waitForFunction(() => VIEW.on && !VIEW.busy && typeof G !== 'undefined' && G && !LIVE.fast, null, { timeout: 120000 });
    try {
        h = await launch({ profileDir: undefined, args: ['--disable-features=LocalNetworkAccessChecks,PrivateNetworkAccessSendPreflights,PrivateNetworkAccessRespectPreflightResults,BlockInsecurePrivateNetworkRequests'] });
        A = await openTestPage(h.ctx, h.server, 'format=none&legacy=1'); B = await openTestPage(h.ctx, h.server, 'format=none&legacy=1');
        for (const p of [A, B]) await setup(p);
        const code = await A.page.evaluate(() => liveCreateRoom());
        await A.page.evaluate(c => liveJoin(c, 'Ana'), code); await B.page.evaluate(c => liveJoin(c, 'Bo'), code);
        await A.page.evaluate(() => liveSend({ t: 'info', info: { deck: window.__deck } })); await B.page.evaluate(() => liveSend({ t: 'info', info: { deck: window.__deck } }));
        await A.page.waitForFunction(() => LIVE.players.length === 2 && LIVE.players.every(p => p.ready), null, { timeout: 15000 });
        await A.page.evaluate(() => (LIVE.authMode = false, liveStartClick())); // the viewer replays stored lockstep moves; private-mode games keep no such list
        await B.page.waitForFunction(() => typeof G !== 'undefined' && G && G.players, null, { timeout: 150000 });
        const t0 = Date.now();
        while (Date.now() - t0 < 150000) { const s = await snap(A); if (s && s.turn >= 6) break; await wait(1000); }
        await B.page.evaluate(() => liveConcedeSend());
        await Promise.all([A, B].map(p => p.page.waitForFunction(() => G.over === true, null, { timeout: 20000 })));
        await wait(800);
        const finalA = await snap(A);
        const kept = await A.page.evaluate(() => (store.get('liveRecent', []) || []).map(g => g.decisions.length));
        ok('the finished game is kept on this device for a replay', kept.length >= 1 && kept.length <= 3 && kept[0] > 20, kept);
        // a third page watches it, from the hub
        C = await openTestPage(h.ctx, h.server, 'format=none&legacy=1'); await setup(C);
        await C.page.evaluate(() => { window.__botOn = false; });
        const coins0 = await C.page.evaluate(() => [profile.coins, profile.wins, profile.losses]);
        const list = await C.page.evaluate(async () => { document.body.insertAdjacentHTML('beforeend', '<input id="viewKey" value="test-key">'); return viewHubFetch('/api/games?source=live&limit=5'); });
        ok('the hub lists the online game for a page that has the key', list.games && list.games.length === 1 && list.games[0].seats === 2, JSON.stringify(list).slice(0, 120));
        const rec = await C.page.evaluate(id => viewHubFetch('/api/games/' + encodeURIComponent(id)), list.games[0].id);
        ok('and gives its stored moves', rec.decisions.length > 20 && rec.cfg && Number.isFinite(rec.cfg.seed), rec.decisions && rec.decisions.length);
        await C.page.evaluate(r => viewOpen(r), rec); await idle(C);
        const s0 = await snap(C), marks = await C.page.evaluate(() => VIEW.marks.length);
        ok('it opens at the start (turn ' + s0.turn + ', ' + marks + ' steps)', s0.turn <= 1 && marks > 6 && !s0.over, [s0.turn, marks]);
        await C.page.evaluate(() => viewGoto(VIEW.marks.length - 1)); await idle(C);
        const s1 = await snap(C);
        // a concede takes effect the moment it arrives while played, and in line with the earlier moves in a replay, so the very last details (a card or two) may differ; the turns and the result do not
        ok('stepping to the end reaches the finished game', s1.over && Math.abs(s1.turn - finalA.turn) <= 1, [s1.turn, finalA.turn, s1.life, finalA.life]);
        const n = Math.min(s1.trace.length, finalA.trace.length), bad = []; for (let i = 0; i < n; i++) if (s1.trace[i] !== finalA.trace[i]) bad.push({ i, a: finalA.trace[i], b: s1.trace[i] });
        ok('every turn started in the same state as when it was played (' + n + ' turns)', n >= 5 && bad.length === 0, bad.slice(0, 1));
        ok('the replay paid nothing out (coins, wins and losses are unchanged)', JSON.stringify(await C.page.evaluate(() => [profile.coins, profile.wins, profile.losses])) === JSON.stringify(coins0));
        // back to the middle, then forward again: the same final game
        await C.page.evaluate(() => viewGoto(Math.floor(VIEW.marks.length / 2))); await idle(C);
        const sm = await snap(C);
        ok('going back rebuilds the game at that point (turn ' + sm.turn + ' of ' + finalA.turn + ')', !sm.over && sm.turn < finalA.turn && sm.turn >= 2, [sm.turn]);
        await C.page.evaluate(() => viewGoto(VIEW.marks.length - 1)); await idle(C);
        const s2 = await snap(C);
        ok('and forward again ends in the same state as the first time', s2.over && JSON.stringify([s2.life, s2.hands, s2.libs, s2.bf]) === JSON.stringify([s1.life, s1.hands, s1.libs, s1.bf]));
        await C.page.evaluate(() => viewGoto(0)); await idle(C);
        await C.page.evaluate(() => viewPlayToggle()); await C.page.waitForFunction(() => VIEW.k >= 2, null, { timeout: 30000 }).catch(() => {});
        const kPlay = await C.page.evaluate(() => VIEW.k); await C.page.evaluate(() => viewPlayToggle()); await idle(C);
        ok('Play steps through the game by itself and Pause stops it', kPlay >= 2 && (await C.page.evaluate(() => VIEW.timer === null)), kPlay);
        // read only
        const ws0 = await C.page.evaluate(() => { const l = LIVE.log.length; window.liveDo('endMyTurn'); window.liveDo('humanPlayLand', 1); return [l, LIVE.log.length, !!LIVE.ws]; });
        ok('clicks do nothing in a replay and send nothing', ws0[0] === ws0[1] && ws0[2] === false, ws0);
        await C.page.evaluate(() => { viewSeat(1); }); await wait(300);
        ok('the table can be seen from the other seat', await C.page.evaluate(() => LIVE.seat === 1 && !!document.getElementById('replayBar')));
        // a file saved from the hub opens too
        const tmp = path.join(require('os').tmpdir(), 'viewer-game-' + process.pid + '.jsonl'); fs.writeFileSync(tmp, JSON.stringify(rec) + '\n');
        await C.page.evaluate(() => viewClose()); await C.page.evaluate(() => replayPanel());
        await C.page.setInputFiles('#viewFile', tmp); await idle(C);
        ok('a game file from the hub opens', await C.page.evaluate(() => VIEW.on && VIEW.dec.length > 20));
        await C.page.evaluate(() => viewClose());
        ok('closing the replay leaves the table', await C.page.evaluate(() => !VIEW.on && !LIVE.viewer && !document.getElementById('replayBar') && document.getElementById('game').classList.contains('hidden')));
        errors = [...A.errors, ...B.errors, ...C.errors];
    } catch (e) { ok('test ran', false, String(e && e.message)); try { console.log('PAGE ERRORS', JSON.stringify([A && A.errors, C && C.errors]).slice(0, 800)); } catch (e2) { /* page gone */ } }
    try { if (h) await h.close(); } catch (e) { /* closed */ }
    (process.platform === 'win32' ? require('child_process').spawnSync('taskkill', ['/pid', String(dev.pid), '/T', '/F']) : process.kill(-dev.pid, 'SIGTERM'));
    const real = errors.filter(e => !/Failed to load resource|favicon|net::ERR|Scryfall|ERR_BLOCKED/i.test(e));
    ok('no page errors', real.length === 0, real.slice(0, 3));
    out.forEach(([l, c, d]) => console.log((c ? 'PASS ' : 'FAIL ') + l + (c ? '' : ' ' + JSON.stringify(d))));
    const f = out.filter(o => !o[1]).length;
    console.log(`replayviewer: ${out.length - f}/${out.length} passed`);
    process.exit(f ? 1 : 0);
})();
