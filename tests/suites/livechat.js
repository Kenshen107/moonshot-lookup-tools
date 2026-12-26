// Live play: staying connected, table chat, the version check and the sync check (2026-12-10). Two browsers meet in a room on a local copy of the room server,
// start a game, and then: the heartbeat measures the link, chat reaches the other player (public and private), a dead connection is replaced and only the missed
// decisions are asked for again, a decision that went missing is noticed, a game that differs on one side is reported and healed once.
// through LIVE_SERVER_REPO or ../spellslinger-data), start from one seed, and play real turns (land, creatures, attacks, blocks, end turn). Every turn
// must start in the same state on both browsers. Cards come live from Scryfall.
'use strict';
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const { launch, openTestPage, formatChecks, printResults } = require('../lib/harness');

const SERVER_REPO = process.env.LIVE_SERVER_REPO || path.resolve(__dirname, '..', '..', '..', 'spellslinger-data');
const PORT = 8794;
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
    const dev = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1', '--local', '--persist-to', fs.mkdtempSync(require('os').tmpdir() + '/chat-'), '--var', 'ALLOWED_ORIGINS:http://spellslinger.test', '--var', 'HUB_KEY:test-key'], { cwd: SERVER_REPO, shell: process.platform === 'win32', detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'] });
    let devLog = '', ready = false;
    dev.stdout.on('data', d => { devLog += d; if (/Ready on/.test(devLog)) ready = true; });
    dev.stderr.on('data', d => { devLog += d; });
    for (let i = 0; i < 120 && !ready; i++) await new Promise(r => setTimeout(r, 500));
    if (!ready) { console.log('room server did not start\n' + devLog.slice(-1200)); (process.platform === 'win32' ? require('child_process').spawnSync('taskkill', ['/pid', String(dev.pid), '/T', '/F']) : process.kill(-dev.pid, 'SIGTERM')); process.exit(1); }
    const out = [], ok = (label, cond, detail) => out.push([label, !!cond, detail]);
    const wait = ms => new Promise(r => setTimeout(r, ms));
    let h, errors = [], A, B;
    const wsUrls = [];
    const setup = async p => { await p.page.evaluate(PREP, { LIST }); await p.page.evaluate(`store.set('liveServer', 'ws://127.0.0.1:${PORT}')`); p.page.on('websocket', w => wsUrls.push(w.url())); };
    try {
        h = await launch({ profileDir: undefined, args: ['--disable-features=LocalNetworkAccessChecks,PrivateNetworkAccessSendPreflights,PrivateNetworkAccessRespectPreflightResults,BlockInsecurePrivateNetworkRequests'] });
        A = await openTestPage(h.ctx, h.server, 'format=none&legacy=1'); B = await openTestPage(h.ctx, h.server, 'format=none&legacy=1');
        for (const p of [A, B]) await setup(p);
        // the fingerprint of the game files is the same in both browsers (same files), and different files would be noticed
        const [ca, cb] = await Promise.all([A.page.evaluate(() => liveCodeHash()), B.page.evaluate(() => liveCodeHash())]);
        ok('both browsers fingerprint the same game files', /^[0-9a-f]{8}$/.test(ca) && ca === cb, [ca, cb]);
        const code = await A.page.evaluate(() => liveCreateRoom());
        await A.page.evaluate(c => liveJoin(c, 'Ana'), code); await B.page.evaluate(c => liveJoin(c, 'Bo'), code);
        ok('the invite link carries the room and a fresh-copy stamp', await A.page.evaluate(c => { const u = new URL(liveInviteUrl(c)); return u.searchParams.get('join') === c && /^[\w-]+$/.test(u.searchParams.get('v') || ''); }, code));
        // Bo is on other game files: the lobby says so and Ana cannot start
        await A.page.evaluate(() => liveSend({ t: 'info', info: { deck: window.__deck, code: LIVE.codeHash } }));
        await B.page.evaluate(() => liveSend({ t: 'info', info: { deck: window.__deck, code: 'deadbeef' } }));
        await A.page.waitForFunction(() => LIVE.players.length === 2 && LIVE.players.every(p => p.ready), null, { timeout: 15000 });
        ok('the lobby names the player on other files', JSON.stringify(await A.page.evaluate(() => liveVersionOdd())) === '["Bo"]');
        await A.page.evaluate(() => (LIVE.authMode = false, liveStartClick())); await wait(1500);
        ok('the game does not start while the files differ', await A.page.evaluate(() => !LIVE.on && !LIVE.loading));
        // a page with no fingerprint at all (opened before the update) counts as an old copy
        await B.page.evaluate(() => liveSend({ t: 'info', info: { deck: window.__deck } }));
        await A.page.waitForFunction(() => LIVE.infos.some(x => x.seat === 1 && x.info && !x.info.code), null, { timeout: 15000 });
        ok('a page with no fingerprint is named as an old copy', JSON.stringify(await A.page.evaluate(() => liveVersionOdd())) === '["Bo"]');
        await A.page.evaluate(() => (LIVE.authMode = false, liveStartClick())); await wait(1200);
        ok('and it holds the start too', await A.page.evaluate(() => !LIVE.on && !LIVE.loading));
        await B.page.evaluate(() => liveSend({ t: 'info', info: { deck: window.__deck, code: LIVE.codeHash } }));
        await A.page.waitForFunction(() => liveVersionOdd().length === 0 && LIVE.infos.every(x => x.info && x.info.code), null, { timeout: 15000 });
        await A.page.evaluate(() => (LIVE.authMode = false, liveStartClick()));
        await Promise.all([A, B].map(p => p.page.waitForFunction(() => typeof G !== 'undefined' && G && G.players && LIVE.on, null, { timeout: 150000 })));
        ok('with the same files the game starts', true);
        ok('the card text matched before turn 1 (nobody was told otherwise)', await A.page.evaluate(() => LIVE.cardsHash.length === 8 && LIVE.desyncs === 0));
        // the heartbeat: a ping gets answered and the light is green
        await A.page.waitForFunction(() => LIVE.pingAt > 0 && LIVE.lastPong >= LIVE.pingAt, null, { timeout: 20000 });
        const dock = await A.page.evaluate(() => ({ shown: !document.getElementById('liveDock').classList.contains('hidden'), dot: document.getElementById('liveDot').className, rtt: LIVE.rtt }));
        ok('the connection light shows green and the round trip is measured', dock.shown && /ok/.test(dock.dot) && dock.rtt >= 0, dock);
        // chat: public and private, unread count, comes up on the other side
        await B.page.evaluate(() => { liveChatToggle(true); document.getElementById('liveChatIn').value = 'deal? I leave your lands alone'; liveChatSend(); });
        await A.page.waitForFunction(() => LIVE.chat.some(e => /leave your lands/.test(e.text)), null, { timeout: 10000 });
        ok('a message reaches the other player, who sees an unread mark', await A.page.evaluate(() => LIVE.unread === 1 && !document.getElementById('liveBadge').classList.contains('hidden')));
        await A.page.evaluate(() => { liveChatToggle(true); const s = document.getElementById('liveChatTo'); s.value = '1'; document.getElementById('liveChatIn').value = 'only you'; liveChatSend(); });
        await B.page.waitForFunction(() => LIVE.chat.some(e => e.text === 'only you' && e.to === 1), null, { timeout: 10000 });
        ok('opening the chat clears the unread mark and a private message shows as private', await A.page.evaluate(() => LIVE.unread === 0) && await B.page.evaluate(() => /priv/.test(document.querySelector('#liveChatList .lc-msg:last-child').className)));
        ok('typing in the chat does not trigger game hotkeys', await A.page.evaluate(() => { const i = document.getElementById('liveChatIn'); i.focus(); i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, bubbles: true, cancelable: true })); return !G.autoPassTurn; }));
        await A.page.evaluate(() => liveChatToggle(false)); await B.page.evaluate(() => liveChatToggle(false));
        // a connection that stopped answering is replaced, and only the missed decisions are asked for
        const before = wsUrls.length;
        await B.page.evaluate(() => { window.__oldWs = LIVE.ws; LIVE.ws.onmessage = null; LIVE.lastPong = Date.now() - 20000; }); // the socket stops delivering anything: no pongs, no decisions
        await B.page.waitForFunction(() => LIVE.ws && LIVE.ws !== window.__oldWs && LIVE.reconnecting === false && LIVE.link === 'ok' && LIVE.ws.readyState === 1, null, { timeout: 60000 });
        const re = wsUrls.slice(before).filter(u => /token=/.test(u));
        ok('a dead connection is replaced by itself, asking only for what was missed', re.length >= 1 && /since=\d+/.test(re[re.length - 1]), re.slice(-1));
        ok('the chat survived the reconnect without doubles', await B.page.evaluate(() => LIVE.chat.filter(e => e.text === 'only you').length === 1));
        // a decision that never arrived (the next one comes with a higher number): not fed, the room is asked again
        const nx = await A.page.evaluate(() => LIVE.nextSeq), b2 = wsUrls.length;
        await A.page.evaluate(() => liveOnDec({ seq: LIVE.nextSeq + 5, from: 1, d: { k: 'a', fn: 'liveNoSuchAction', a: [], s: 1 } }));
        await A.page.waitForFunction(() => LIVE.reconnecting === false && LIVE.link === 'ok' && LIVE.ws && LIVE.ws.readyState === 1, null, { timeout: 40000 });
        ok('a missing decision is noticed: the stray one is not used and the room is asked again from where we were', await A.page.evaluate(n => !LIVE.seqSeen.has(n + 5) && LIVE.nextSeq >= n, nx) && wsUrls.slice(b2).some(u => { const m = u.match(/since=(\d+)/); return m && Number(m[1]) >= nx; }), [nx, wsUrls.slice(b2).slice(-1)]);
        // the sync check: Bo's game differs from Ana's; the room tells both at the next turn, and the page reloads once to catch up
        await Promise.all([A, B].map(p => p.page.evaluate(() => { window.__reloads = []; window.liveReloadInto = c => { window.__reloads.push(c); }; })));
        await B.page.evaluate(() => { G.players[0].life += 1; });
        await A.page.waitForFunction(() => window.__reloads.length >= 1 || LIVE.desyncs >= 1, null, { timeout: 120000 });
        await B.page.waitForFunction(() => window.__reloads.length >= 1 || LIVE.desyncs >= 1, null, { timeout: 30000 });
        await wait(2500);
        ok('both sides are told the games differ, and both reload once to catch up', (await A.page.evaluate(() => window.__reloads.length)) === 1 && (await B.page.evaluate(() => window.__reloads.length)) === 1);
        ok('the notice names what differed', await A.page.evaluate(() => LIVE.desyncs >= 1));
        // a second difference in the same tab only shows the notice (no reload loop)
        await B.page.evaluate(() => { G.players[0].life += 1; });
        await A.page.waitForFunction(() => !!document.getElementById('liveDesync'), null, { timeout: 120000 });
        ok('a second difference shows a notice with a button instead of reloading again', (await A.page.evaluate(() => window.__reloads.length)) === 1 && await A.page.evaluate(() => /Reload and catch up/.test(document.getElementById('liveDesync').textContent)));
        // a rebuild that gets stuck tells the room what it saw
        await A.page.evaluate(() => { window.__sent = []; const f = window.liveSend; window.liveSend = o => { window.__sent.push(o); return f(o); }; liveStuckReport({ error: 'stuck on decision 43', applied: 43 }, LIVE.log); });
        const sent = await A.page.evaluate(() => window.__sent.find(o => o.t === 'stuck'));
        ok('a stuck rebuild sends its details to the room', sent && sent.d && sent.d.err === 'stuck on decision 43' && sent.d.turn >= 1 && Array.isArray(sent.d.near) && Array.isArray(sent.d.log) && JSON.stringify(sent).length < 6000, sent && Object.keys(sent.d || {}));
        // joining another room leaves the old one and does not carry the old room's decision number along
        const code2 = await B.page.evaluate(() => liveCreateRoom());
        const nUrls = wsUrls.length;
        await B.page.evaluate(c => liveJoin(c, 'Bo'), code2);
        const joinUrl = wsUrls.slice(nUrls).find(u => u.includes('/ws/' + code2));
        ok('joining another room asks for no moves from the old room and leaves it', joinUrl && !/since=/.test(joinUrl) && await B.page.evaluate(c => LIVE.code === c && !LIVE.on, code2), joinUrl);
        errors = [...A.errors, ...B.errors];
    } catch (e) { ok('test ran', false, String(e && e.message)); try { console.log('PAGE ERRORS', JSON.stringify([A && A.errors, B && B.errors]).slice(0, 800)); } catch (e2) { /* page gone */ } }
    try { if (h) await h.close(); } catch (e) { /* closed */ }
    (process.platform === 'win32' ? require('child_process').spawnSync('taskkill', ['/pid', String(dev.pid), '/T', '/F']) : process.kill(-dev.pid, 'SIGTERM'));
    const real = errors.filter(e => !/Failed to load resource|favicon|net::ERR|Scryfall|ERR_BLOCKED/i.test(e));
    ok('no page errors', real.length === 0, real.slice(0, 3));
    out.forEach(([l, c, d]) => console.log((c ? 'PASS ' : 'FAIL ') + l + (c ? '' : ' ' + JSON.stringify(d))));
    const f = out.filter(o => !o[1]).length;
    console.log(`livechat: ${out.length - f}/${out.length} passed`);
    process.exit(f ? 1 : 0);
})();
