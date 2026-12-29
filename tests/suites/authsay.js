// Server mode: talking to a computer player and deals between two people, in two real browsers against the real engine host (the same 'dec' handling as
// spellslinger-data/src/index.js): the words reach the server, the answer reaches both chat lists, and a deal accepted on one screen exists on both.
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
    const deck2 = makeDeck('ZzBot', 20, 20);
    let seq = 0;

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
            if (msg.t === 'say') { [0, 1].forEach(to => sendSeat(to, { t: 'chat', n: ++seq, from: seat, text: msg.text, at: Date.now(), isBot: false })); }
            else if (msg.t === 'dec') {
                const entry = { t: 'dec', seq: ++seq, from: seat, d: msg.d, cid: msg.cid };
                const k = msg.d && msg.d.k;
                if (k === 'talk' || k === 'sp') sendSeat(seat, entry); else [0, 1].forEach(to => sendSeat(to, entry));
                host.handleSay(seat, msg.d, entry.seq);
            } else if (msg.t === 'undo' || msg.t === 'undoans') {
                const r = msg.t === 'undo' ? host.requestUndo(seat) : host.answerUndo(seat, msg);
                if (!r.ok) sendSeat(seat, { t: 'error', error: r.error });
                else if (r.asked) sendSeat(seat, { t: 'undowait' });
            } else if (msg.t === 'intent') {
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
        await host.start({ seed: 777, format: 'casual', players, decks: [deck0, deck1], bots: [deck2] });
        host.eng.getG().dealsAlways = true;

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

        const botLines = pg => pg.evaluate(() => LIVE.chat.filter(e => G.players[e.from] && G.players[e.from].isAI).length);
        ok('the Table menu offers deals and stops in server mode', await A.page.evaluate(() => { liveLinkInfo(); const h = document.body.innerHTML; closeSheet(); return /liveDealsPanel\(\)/.test(h) && /liveStopsPanel\(\)/.test(h); }));

        await A.page.evaluate(() => bcSend('hello', 2));
        await B.page.waitForFunction(() => LIVE.chat.some(e => G.players[e.from] && G.players[e.from].isAI), null, { timeout: 10000 });
        ok('the computer player answers a greeting and both chat lists show it', (await botLines(A.page)) >= 1 && (await botLines(B.page)) >= 1);

        const n0 = await botLines(A.page);
        await A.page.evaluate(() => bcSend('peace?', 2));
        await A.page.waitForFunction(n => LIVE.chat.filter(e => G.players[e.from] && G.players[e.from].isAI).length > n, n0, { timeout: 10000 });
        ok('a peace offer to the computer player gets a reply', true);

        await A.page.evaluate(() => liveDealPropose(1, 'spare'));
        await B.page.waitForFunction(() => /offers a deal/.test(document.body.textContent), null, { timeout: 10000 });
        await B.page.evaluate(() => [...document.querySelectorAll('button')].find(b => /liveDealAnswer\(\d+, true\)/.test(b.getAttribute('onclick') || '')).click());
        for (const pg of [A, B]) await pg.page.waitForFunction(() => (G.deals || []).some(d => d.type === 'spare' && !d.over), null, { timeout: 10000 });
        ok('the deal one person offers and the other accepts exists on both screens', true);

        // Taking a land drop back needs the other person's yes
        const act = await A.page.evaluate(() => G.active);
        if (act === 0 || act === 1) {
            const me = act ? B : A, other = act ? A : B;
            const bf = () => me.page.evaluate(s => G.players[s].bf.length, act);
            const before = await bf();
            // A real click: the game only sends actions that a person's own event started
            await me.page.evaluate(() => { const uid = G.players[LIVE.seat].hand.find(o => /Land/.test(o.card.type)).uid; document.body.insertAdjacentHTML('beforeend', `<button id="tLand" style="position:fixed;top:0;left:0;z-index:99999" onclick="humanPlayLand(${uid}); this.remove()">land</button>`); });
            await me.page.click('#tLand');
            await me.page.waitForFunction(([s, n]) => G.players[s].bf.length === n + 1, [act, before], { timeout: 10000 });
            await me.page.evaluate(() => authUndo());
            await other.page.waitForSelector('button[onclick^="authUndoAnswer"]', { timeout: 10000 });
            ok('the other person is asked before a take back', (await bf()) === before + 1);
            await other.page.click('button[onclick^="authUndoAnswer"]');
            await me.page.waitForFunction(([s, n]) => G.players[s].bf.length === n, [act, before], { timeout: 10000 });
            ok('a yes takes the land back on both screens', true);
        } else ok('the take back check had a person to act', false);

        await new Promise(r => setTimeout(r, 500));
        ok('neither browser reconnected or queued anything for its own copy of the game', await A.page.evaluate(() => LIVE.queue.length === 0) && await B.page.evaluate(() => LIVE.queue.length === 0));
    } finally {
        await h.close();
        wss.close();
        srv.close();
    }

    const errs = [...((A && A.errors) || []), ...((B && B.errors) || [])];
    process.exit(printResults('authsay', formatChecks(out), errs) ? 0 : 1);
})();
