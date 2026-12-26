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
    const dev = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1', '--local', '--persist-to', fs.mkdtempSync(require('os').tmpdir() + '/rejoin-'), '--var', 'ALLOWED_ORIGINS:http://spellslinger.test', '--var', 'HUB_KEY:test-key', '--var', 'TAKEOVER_MS:25000', '--var', 'LOG_CHUNK:40'], { cwd: SERVER_REPO, shell: process.platform === 'win32', detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'] });
    let devLog = '', ready = false;
    dev.stdout.on('data', d => { devLog += d; if (/Ready on/.test(devLog)) ready = true; });
    dev.stderr.on('data', d => { devLog += d; });
    for (let i = 0; i < 120 && !ready; i++) await new Promise(r => setTimeout(r, 500));
    if (!ready) { console.log('room server did not start\n' + devLog.slice(-1200)); (process.platform === 'win32' ? require('child_process').spawnSync('taskkill', ['/pid', String(dev.pid), '/T', '/F']) : process.kill(-dev.pid, 'SIGTERM')); process.exit(1); }
    const out = [], ok = (label, cond, detail) => out.push([label, !!cond, detail]);
    const wait = ms => new Promise(r => setTimeout(r, ms));
    let h, errors = [], A, B, B2, B3; const clog = [];
    const state = p => p.page.evaluate(() => (typeof G !== 'undefined' && G ? { turn: G.turn, over: G.over, taken: [...LIVE.taken], ai: G.players.map(P => !!P.isAI), trace: window.__trace, err: window.__botErr, on: LIVE.on, loading: LIVE.loading, acts: window.__acts } : null));
    const setup = async p => { await p.page.evaluate(PREP, { LIST }); await p.page.evaluate(`store.set('liveServer', 'ws://127.0.0.1:${PORT}')`); };
    try {
        h = await launch({ profileDir: undefined, args: ['--disable-features=LocalNetworkAccessChecks,PrivateNetworkAccessSendPreflights,PrivateNetworkAccessRespectPreflightResults,BlockInsecurePrivateNetworkRequests'] });
        h.ctx.on('console', m => { const t = m.text(); if (/live:/.test(t)) clog.push(t.slice(0, 400)); }); // what the live code said, shown when a step fails
        A = await openTestPage(h.ctx, h.server, 'format=none&legacy=1'); B = await openTestPage(h.ctx, h.server, 'format=none&legacy=1');
        for (const p of [A, B]) await setup(p);
        const code = await A.page.evaluate(() => liveCreateRoom());
        await A.page.evaluate(c => liveJoin(c, 'Ana'), code); await B.page.evaluate(c => liveJoin(c, 'Bo'), code);
        await A.page.evaluate(() => liveSend({ t: 'info', info: { deck: window.__deck } })); await B.page.evaluate(() => liveSend({ t: 'info', info: { deck: window.__deck } }));
        await A.page.waitForFunction(() => LIVE.players.length === 2 && LIVE.players.every(p => p.ready), null, { timeout: 15000 });
        await A.page.evaluate(() => (LIVE.authMode = false, liveStartClick()));
        await B.page.waitForFunction(() => typeof G !== 'undefined' && G && G.players, null, { timeout: 150000 });
        const tok = await B.page.evaluate(() => LIVE.token);
        ok('the room remembers a token for the seat on this device', await B.page.evaluate(c => !!store.get('liveTok:' + c, ''), code));
        // play until the third turn, then Bo's page is closed (a player who shut the tab)
        const t0 = Date.now();
        while (Date.now() - t0 < 150000) { const s = await state(A); if (s && s.turn >= 4) break; await wait(1000); }
        await B.page.evaluate(() => STORAGE.flush());
        await B.page.close();
        const stalled = await (async () => { await wait(3000); return (await state(A)).turn; })();
        // Bo comes back on a fresh page with the token: the game is rebuilt from the stored decisions and carries on
        B2 = await openTestPage(h.ctx, h.server, 'format=none&legacy=1'); await setup(B2);
        await B2.page.evaluate(([c, t]) => store.set('liveTok:' + c, t), [code, tok]);
        const tr = Date.now();
        await B2.page.evaluate(c => liveJoin(c, 'Bo'), code);
        await B2.page.waitForFunction(() => typeof G !== 'undefined' && G && LIVE.on && !LIVE.loading && !LIVE.fast, null, { timeout: 120000 });
        const replayMs = Date.now() - tr;
        const [sa, sb] = await Promise.all([state(A), state(B2)]);
        ok('Bo is back in the same game (turn ' + sb.turn + ', Ana on ' + sa.turn + ')', sb && sb.turn >= stalled && Math.abs(sb.turn - sa.turn) <= 1, [sa.turn, sb.turn, replayMs + ' ms']);
        const n = Math.min(sa.trace.length, sb.trace.length), bad = [];
        for (let i = 0; i < n; i++) if (sa.trace[i] !== sb.trace[i]) bad.push({ i, a: sa.trace[i], b: sb.trace[i] });
        ok('every turn started in the same state on the rebuilt game (' + n + ' turns)', n >= 3 && bad.length === 0, bad.slice(0, 1));
        // and it plays on: both bots act again
        const t1 = Date.now(); let tt = sb.turn;
        while (Date.now() - t1 < 90000) { const s = await state(B2); tt = s.turn; if (tt >= sb.turn + 3 || s.over) break; await wait(1000); }
        const [sa2, sb2] = await Promise.all([state(A), state(B2)]);
        ok('the game carries on after the catch-up', tt >= sb.turn + 2 || sb2.over, [sb.turn, tt]);
        ok('no errors on either side', !sa2.err && !sb2.err, [sa2.err, sb2.err]);
        const bad2 = []; for (let i = 0; i < Math.min(sa2.trace.length, sb2.trace.length); i++) if (sa2.trace[i] !== sb2.trace[i]) bad2.push(i);
        ok('still the same state on both browsers a few turns later', bad2.length === 0, bad2.slice(0, 3));
        // Bo leaves for good: after the wait the computer takes his seat, and Ana's game does not stall
        const tokB = await B2.page.evaluate(() => LIVE.token);
        await B2.page.evaluate(() => STORAGE.flush()); await B2.page.close();
        const turnAtLeave = (await state(A)).turn;
        ok('before the wait the seat is still Bo\'s', !(await state(A)).ai[1]);
        await A.page.waitForFunction(() => LIVE.taken.has(1), null, { timeout: 70000 });
        ok('the computer takes the seat of the player who stayed away', (await state(A)).ai[1] === true);
        const t2 = Date.now(); let ta = turnAtLeave;
        while (Date.now() - t2 < 90000) { const s = await state(A); ta = s.turn; if (ta >= turnAtLeave + 4 || s.over) break; await wait(1000); }
        const goesOn = ta >= turnAtLeave + 3 || (await state(A)).over;
        const diag = goesOn ? null : await A.page.evaluate(() => ({ phase: G.phase, active: G.active, busy: G.busy, mode: G.mode && { type: G.mode.type, who: G.mode.who }, stack: G.stack.length, prio: G.priority, dec: typeof liveDecider === 'function' ? liveDecider() : null, queue: LIVE.queue && LIVE.queue.length, nPrompt: LIVE.nPrompt, wait: LIVE.waitSeat, ai: G.players.map(P => P.isAI), modal: !!document.querySelector('#modalHost h2'), modalTxt: (document.querySelector('#modalHost') || {}).innerText ? document.querySelector('#modalHost').innerText.slice(0, 200) : '', err: window.__botErr || null, log: G.log.slice(-8) }));
        ok('the game goes on with the computer in his seat (turn ' + turnAtLeave + ' -> ' + ta + ')', goesOn, diag || [turnAtLeave, ta]);
        // Bo returns once more: he sees the computer has his seat, and the rebuilt game agrees with Ana's. (If the game already finished while the computer played, a rejoin has nothing to rebuild: skipped.)
        if ((await state(A)).over) { ok('the game ended before the last rejoin (it finished with the computer in his seat): that step is skipped', true); } else {
            B3 = await openTestPage(h.ctx, h.server, 'format=none&legacy=1'); await setup(B3);
            await B3.page.evaluate(([c, t]) => store.set('liveTok:' + c, t), [code, tokB]);
            await B3.page.evaluate(c => liveJoin(c, 'Bo'), code);
            await B3.page.waitForFunction(() => typeof G !== 'undefined' && G && LIVE.on && !LIVE.loading && !LIVE.fast, null, { timeout: 150000 });
            const [sa3, sb3] = await Promise.all([state(A), state(B3)]);
            ok('the returning player finds the computer in his seat', sb3.taken.includes(1) && sb3.ai[1] === true, sb3.taken);
            ok('and the rebuilt game is in step with Ana\'s', Math.abs(sa3.turn - sb3.turn) <= 1, [sa3.turn, sb3.turn]);
            const bad3 = []; for (let i = 0; i < Math.min(sa3.trace.length, sb3.trace.length); i++) if (sa3.trace[i] !== sb3.trace[i]) bad3.push({ i, a: sa3.trace[i], b: sb3.trace[i] });
            ok('every turn matches, takeover included (' + Math.min(sa3.trace.length, sb3.trace.length) + ' turns)', bad3.length === 0, bad3.slice(0, 1));
            ok('a banner tells him', await B3.page.evaluate(() => !!document.getElementById('liveSeatBanner')));
            // a reloaded phone tab goes back into the game by itself (liveAutoResume, run from init())
            const B4 = await openTestPage(h.ctx, h.server, 'format=none&legacy=1'); await setup(B4);
            await B4.page.evaluate(([c, t]) => { window.__LIVE_AUTO = true; store.set('liveTok:' + c, t); store.set('liveGames', [{ code: c, name: 'Bo', at: Date.now() }]); }, [code, tokB]);
            await B4.page.evaluate(() => liveAutoResume());
            await B4.page.waitForFunction(() => typeof G !== 'undefined' && G && LIVE.on && !LIVE.loading && !LIVE.fast, null, { timeout: 150000 }).catch(() => {});
            ok('a reloaded page rejoins the game on its own', await B4.page.evaluate(() => !!(LIVE.on && LIVE.code)));
            await B4.page.close().catch(() => {});
        }
        errors = [...A.errors, ...B2.errors, ...(B3 ? B3.errors : [])];
    } catch (e) { ok('test ran', false, String(e && e.message)); console.log('LIVE LOG', JSON.stringify(clog.slice(-14)));
        for (const [nm, pg] of [['B3', B3], ['B2', B2], ['A', A]]) { try { if (pg && !pg.page.isClosed()) console.log('PAGE', nm, JSON.stringify(await pg.page.evaluate(() => ({ modal: (document.getElementById('modalHost') || {}).innerText && document.getElementById('modalHost').innerText.slice(0, 400), on: typeof LIVE !== 'undefined' && LIVE.on, loading: LIVE.loading, fast: LIVE.fast, resume: !!LIVE.resume, turn: typeof G !== 'undefined' && G ? G.turn : null, phase: typeof G !== 'undefined' && G ? G.phase : null, queue: (LIVE.queue || []).slice(0, 2).map(m => JSON.stringify(m.d).slice(0, 160)), pend: [...LIVE.pend.keys()], taken: [...LIVE.taken] })))); } catch (e2) { console.log('PAGE', nm, 'unreadable', String(e2).slice(0, 80)); } } try { console.log('PAGE ERRORS', JSON.stringify([A && A.errors, B2 && B2.errors, B3 && B3.errors]).slice(0, 800)); } catch (e2) { /* page gone */ } }
    try { if (h) await h.close(); } catch (e) { /* closed */ }
    (process.platform === 'win32' ? require('child_process').spawnSync('taskkill', ['/pid', String(dev.pid), '/T', '/F']) : process.kill(-dev.pid, 'SIGTERM'));
    const real = errors.filter(e => !/Failed to load resource|favicon|net::ERR|Scryfall|ERR_BLOCKED/i.test(e));
    ok('no page errors', real.length === 0, real.slice(0, 3));
    out.forEach(([l, c, d]) => console.log((c ? 'PASS ' : 'FAIL ') + l + (c ? '' : ' ' + JSON.stringify(d))));
    const f = out.filter(o => !o[1]).length;
    console.log(`liverejoin: ${out.length - f}/${out.length} passed`);
    process.exit(f ? 1 : 0);
})();
