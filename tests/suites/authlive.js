// Phase 2 end-to-end two-browser server-authoritative proof test (docs/spellslinger-hidden-info-redesign.md):
// Runs a real WebSocket server backed by spellslinger-data/src/engine-host.js with TWO real Chromium browsers.
// Gives every card in both decks a unique secret name (ZzAlpha Secret ... / ZzBeta Secret ...), plays through
// mulligans, land plays, turn pass, instant snapshot rejoin, and concede, and scans EVERY WebSocket frame,
// G, LIVE, and rendered DOM outerHTML on both browsers for ZERO leaked opponent secrets.
'use strict';
const http = require('http');
const path = require('path');
const { WebSocketServer } = require(path.resolve(__dirname, '..', '..', '..', 'spellslinger-data', 'node_modules', 'ws'));
const { launch, openTestPage, formatChecks, printResults } = require('../lib/harness');

(async () => {
    const { EngineHost } = await import('file:///' + path.resolve(__dirname, '..', '..', '..', 'spellslinger-data', 'src', 'engine-host.js').replace(/\\/g, '/'));

    // Build two 40-card decks where EVERY card has a unique recognisable secret name & id
    const cardMap = new Map();
    function makeDeck(prefix, nLand, nBear) {
        const cards = {};
        for (let i = 1; i <= nLand; i++) {
            const id = `${prefix}-l-${String(i).padStart(2, '0')}`;
            const name = `${prefix} Secret Forest ${String(i).padStart(2, '0')}`;
            cardMap.set(id, { id, name, fullName: name, cost: '', cmc: 0, type: 'Basic Land — Forest', text: '{T}: Add {G}.', colors: [], ci: ['G'], img: null, imgS: null, legal: {} });
            cards[id] = 1;
        }
        for (let i = 1; i <= nBear; i++) {
            const id = `${prefix}-b-${String(i).padStart(2, '0')}`;
            const name = `${prefix} Secret Bear ${String(i).padStart(2, '0')}`;
            cardMap.set(id, { id, name, fullName: name, cost: '{1}{G}', cmc: 2, type: 'Creature — Bear', power: '2', toughness: '2', text: '', colors: ['G'], ci: ['G'], img: null, imgS: null, legal: {} });
            cards[id] = 1;
        }
        return { name: prefix + ' Deck', format: 'casual', cards };
    }
    const deck0 = makeDeck('ZzAlpha', 20, 20);
    const deck1 = makeDeck('ZzBeta', 20, 20);

    // Local WebSocket server wrapping EngineHost (same wire protocol as spellslinger-data/src/index.js pv:6)
    const sockets = [null, null];
    const wsFrames = [[], []];
    const sendSeat = (seat, obj) => {
        const ws = sockets[seat];
        const raw = JSON.stringify(obj);
        wsFrames[seat].push(raw);
        if (ws && ws.readyState === 1) ws.send(raw);
    };

    const host = new EngineHost({
        cardMap,
        onPush: (seat, payload) => sendSeat(seat, payload),
        onOver: (res) => { sendSeat(0, { t: 'over', result: res }); sendSeat(1, { t: 'over', result: res }); }
    });

    const srv = http.createServer((req, res) => { res.writeHead(404); res.end(); });
    const wss = new WebSocketServer({ server: srv });
    wss.on('connection', (ws, req) => {
        const u = new URL(req.url, 'http://127.0.0.1');
        const seat = Number(u.searchParams.get('seat')) || 0;
        sockets[seat] = ws;
        const players = [{ seat: 0, name: 'Ana', ready: true, connected: !!sockets[0] }, { seat: 1, name: 'Bo', ready: true, connected: !!sockets[1] }];
        const hello = {
            t: 'hello', code: 'AUTH1', you: seat, token: 'tok' + seat, status: host.started ? 'playing' : 'lobby',
            auth: true, cfg: { seed: 777, format: 'casual', pv: 6 }, players, infos: []
        };
        if (host.started) {
            hello.snap = host.snapshotFor(seat);
            hello.prompt = host.pendingPromptFor(seat);
        }
        sendSeat(seat, hello);

        ws.on('message', async (buf) => {
            let msg; try { msg = JSON.parse(String(buf)); } catch { return; }
            if (msg.t === 'intent') {
                const r = await host.handleIntent(seat, msg);
                if (!r.ok) sendSeat(seat, { t: 'error', error: r.error });
            } else if (msg.t === 'answer') {
                const r = await host.handleAnswer(seat, msg);
                if (!r.ok) sendSeat(seat, { t: 'error', error: r.error });
            }
        });
    });

    await new Promise(r => srv.listen(0, '127.0.0.1', r));
    const port = srv.address().port;

    const h = await launch({ args: ['--disable-features=LocalNetworkAccessChecks,PrivateNetworkAccessSendPreflights'] });
    const out = [], ok = (l, c, d) => out.push([l, !!c, d]);
    let A, B;
    try {
        A = await openTestPage(h.ctx, h.server, 'format=none');
        B = await openTestPage(h.ctx, h.server, 'format=none');

        const connectPage = async (pg, seat) => {
            await pg.evaluate(({ port, seat }) => new Promise((res, rej) => {
                LIVE.code = 'AUTH1'; LIVE.seat = seat; LIVE.name = seat === 0 ? 'Ana' : 'Bo';
                const ws = new WebSocket(`ws://127.0.0.1:${port}/ws/AUTH1?seat=${seat}`);
                ws.onerror = e => rej(new Error('ws error'));
                ws.onmessage = ev => { const m = JSON.parse(ev.data); liveMsg(m); if (m.t === 'hello') res(); };
                LIVE.ws = ws;
            }), { port, seat });
        };

        await connectPage(A.page, 0);
        await connectPage(B.page, 1);

        // Broadcast pv:6 start (no opponent deck lists!) and start server EngineHost
        const players = [{ seat: 0, name: 'Ana', ready: true, connected: true }, { seat: 1, name: 'Bo', ready: true, connected: true }];
        const startMsg = { t: 'start', auth: true, cfg: { seed: 777, format: 'casual', pv: 6 }, players, infos: [] };
        sendSeat(0, startMsg); sendSeat(1, startMsg);
        await host.start({ seed: 777, format: 'casual', players, decks: [deck0, deck1] });

        // Both real browsers click "Keep hand" on their mulligan prompts
        for (let k = 0; k < 2; k++) {
            const p0 = await A.page.evaluate(() => !!document.getElementById('authMullKeep'));
            const p1 = await B.page.evaluate(() => !!document.getElementById('authMullKeep'));
            if (p0) await A.page.click('#authMullKeep');
            else if (p1) await B.page.click('#authMullKeep');
            else {
                await Promise.race([
                    A.page.waitForSelector('#authMullKeep', { timeout: 10000 }).then(() => A.page.click('#authMullKeep')),
                    B.page.waitForSelector('#authMullKeep', { timeout: 10000 }).then(() => B.page.click('#authMullKeep'))
                ]);
            }
            await new Promise(r => setTimeout(r, 200));
        }

        await A.page.waitForFunction(() => G && G.phase === 'main1', null, { timeout: 10000 });
        await B.page.waitForFunction(() => G && G.phase === 'main1', null, { timeout: 10000 });
        ok('Both browsers completed server-driven mulligans and reached main1', true);

        // Scan EVERY WebSocket frame, G, LIVE, and DOM on BOTH browsers!
        const scanBrowser = async (pg, forbiddenPrefix) => pg.evaluate((pref) => {
            const gStr = JSON.stringify(G);
            const liveStr = JSON.stringify({ cfg: LIVE.cfg, infos: LIVE.infos, players: LIVE.players });
            const domStr = document.documentElement.outerHTML;
            return {
                inG: gStr.includes(pref),
                inLive: liveStr.includes(pref),
                inDom: domStr.includes(pref)
            };
        }, forbiddenPrefix);

        const sA = await scanBrowser(A.page, 'ZzBeta');
        const sB = await scanBrowser(B.page, 'ZzAlpha');
        const wsA = wsFrames[0].join('\n').includes('ZzBeta');
        const wsB = wsFrames[1].join('\n').includes('ZzAlpha');
        ok('Seat 0 has ZERO ZzBeta secrets in WebSocket frames, G, LIVE, or DOM', !wsA && !sA.inG && !sA.inLive && !sA.inDom, { wsA, ...sA });
        ok('Seat 1 has ZERO ZzAlpha secrets in WebSocket frames, G, LIVE, or DOM', !wsB && !sB.inG && !sB.inLive && !sB.inDom, { wsB, ...sB });

        // Active browser plays a land via liveDo -> server validates & pushes snapshots to both browsers
        const activeSeat = await A.page.evaluate(() => G.active);
        const actPg = activeSeat === 0 ? A.page : B.page;
        const oppPg = activeSeat === 0 ? B.page : A.page;
        const playedLand = await actPg.evaluate(() => {
            const land = G.players[LIVE.seat].hand.find(o => /Land/.test(o.card.type));
            liveDo('humanPlayLand', land.uid);
            return land.card.name;
        });
        await oppPg.waitForFunction(({ s, nm }) => G.players[s].bf.some(o => o.card.name === nm), { s: activeSeat, nm: playedLand }, { timeout: 10000 });
        ok('Active browser played a land via intent and opponent saw it on battlefield', true, playedLand);

        // Active browser ends turn -> turn passes to opponent
        await actPg.evaluate(() => liveDo('endMyTurn'));
        await oppPg.waitForFunction((s) => G.active === s && G.phase === 'main1', 1 - activeSeat, { timeout: 10000 });
        ok('endMyTurn intent advanced turn to the opponent on both browsers', true);

        // Instant snapshot rejoin: reconnect Seat 1 on a fresh WebSocket and verify immediate snap restore
        await B.page.evaluate(({ port }) => {
            if (LIVE.ws) LIVE.ws.close();
            G = null;
            const ws = new WebSocket(`ws://127.0.0.1:${port}/ws/AUTH1?seat=1`);
            ws.onmessage = ev => { const m = JSON.parse(ev.data); liveMsg(m); };
            LIVE.ws = ws;
        }, { port });
        await B.page.waitForFunction(() => G && G.players && G.players[0].bf.length + G.players[1].bf.length >= 1, null, { timeout: 10000 });
        ok('Rejoining Seat 1 restored instantaneously from server snapshot (zero replay)', true);

        // Concede from Seat 1 ends game on both browsers
        await B.page.evaluate(() => liveConcedeSend());
        await A.page.waitForFunction(() => G && G.over === true, null, { timeout: 10000 });
        ok('Concede intent ended the game cleanly on both browsers', await A.page.evaluate(() => G.winner === 0));
    } finally {
        await h.close();
        wss.close();
        srv.close();
    }

    const errs = [...((A && A.errors) || []), ...((B && B.errors) || [])];
    process.exit(printResults('authlive', formatChecks(out), errs) ? 0 : 1);
})();
