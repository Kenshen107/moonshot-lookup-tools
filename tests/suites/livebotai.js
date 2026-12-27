// AI talk online (2026-12-10, docs/spellslinger-bot-chat-plan.md Phase 5): two people and a computer seat. One person types words the parser does not know; THEIR browser asks the (fake) AI once and the
// reading and the reply travel inside the ordered decision, so both browsers make the same deal and show the same line, and the other browser never asks. Copied from livebotchat.js, from livepod.js: two people on two browsers plus a computer seat meet in a room on a local copy of the room server (the spellslinger-club/spellslinger-data repo, found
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
            if (document.getElementById('atkTargets') && window.__atkOk) { window.__atkOk(true); window.__acts++; return; } // pod: who does each creature attack? (the default: the opponent shown)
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

const HUMANS = Number(process.env.HUMANS || 2), BOTS = Number(process.env.BOTS || 1);
(async () => {
    if (!fs.existsSync(path.join(SERVER_REPO, 'wrangler.toml'))) { console.log('SKIP: room server repo not found at ' + SERVER_REPO); process.exit(0); }
    const dev = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1', '--local', '--var', 'ALLOWED_ORIGINS:http://spellslinger.test', '--var', 'HUB_KEY:test-key'], { cwd: SERVER_REPO, shell: process.platform === 'win32', detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'] });
    let devLog = '', ready = false;
    dev.stdout.on('data', d => { devLog += d; if (/Ready on/.test(devLog)) ready = true; });
    dev.stderr.on('data', d => { devLog += d; });
    for (let i = 0; i < 120 && !ready; i++) await new Promise(r => setTimeout(r, 500));
    if (!ready) { console.log('room server did not start\n' + devLog.slice(-1200)); (process.platform === 'win32' ? require('child_process').spawnSync('taskkill', ['/pid', String(dev.pid), '/T', '/F']) : process.kill(-dev.pid, 'SIGTERM')); process.exit(1); }
    const out = [], ok = (label, cond, detail) => out.push([label, !!cond, detail]);
    let h, errors = [], pages = [];
    try {
        const aiCalls = [];
        h = await launch({ profileDir: undefined, args: ['--disable-features=LocalNetworkAccessChecks,PrivateNetworkAccessSendPreflights,PrivateNetworkAccessRespectPreflightResults,BlockInsecurePrivateNetworkRequests'] });
        await h.ctx.addInitScript(() => { window.__AI_BASE = 'http://spellslinger.test/__ai'; });
        await h.ctx.route('http://spellslinger.test/__ai/api/talk', r => { const b = JSON.parse(r.request().postData() || '{}'); aiCalls.push(b.mode); const o = b.mode === 'understand' ? { intent: 'peace', target: null, turns: 3 } : { text: 'Alright, three turns of quiet. Do not make me regret it.' }; return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(o) }); });
        for (let k = 0; k < HUMANS; k++) pages.push(await openTestPage(h.ctx, h.server, 'format=none&legacy=1'));
        for (const p of pages) { await p.page.evaluate(PREP, { LIST }); await p.page.evaluate(`store.set('liveServer', 'ws://127.0.0.1:${PORT}')`); }
        const code = await pages[0].page.evaluate(() => liveCreateRoom());
        const names = ['Ana', 'Bo', 'Cy', 'Di'];
        for (let k = 0; k < HUMANS; k++) await pages[k].page.evaluate(([c, n]) => liveJoin(c, n), [code, names[k]]);
        for (const p of pages) await p.page.evaluate(() => liveSend({ t: 'info', info: { deck: window.__deck } }));
        await pages[0].page.waitForFunction(n => LIVE.players.length === n && LIVE.players.every(p => p.ready), HUMANS, { timeout: 15000 });
        await pages[0].page.evaluate(b => { liveSend({ t: 'cfg', cfg: { seed: 4242, format: 'casual', pv: 4, bots: Array.from({ length: b }, () => window.__deck) } }); liveSend({ t: 'start' }); }, BOTS);
        await Promise.all(pages.map(p => p.page.waitForFunction(() => typeof G !== 'undefined' && G && G.players, null, { timeout: 150000 })));
        // each person chooses their own way of paying
        await Promise.all(pages.map((p, k) => p.page.evaluate(m => setManaMode(m), k % 2 ? 'auto' : 'manual')));
        // the bot's seat is the last one; let deals always count (as the unit tests do) so a peace is answered with a deal on every browser
        await Promise.all(pages.map(p => p.page.waitForFunction(() => G && G.turn >= 2 && LIVE.cfg && LIVE.cfg.pv >= 4, null, { timeout: 120000 })));
        const botSeat = HUMANS;
        await Promise.all(pages.map(p => p.page.evaluate(() => { G.dealsAlways = true; G.players[2].trust = { 0: 6 }; })));
        await pages[0].page.evaluate(() => store.set('botAi', 'on'));
        await pages[0].page.evaluate(s => { window.__sent = bcSend('let us bury the hatchet for a while', String(s)); }, botSeat);
        await pages[0].page.waitForFunction(() => LIVE.chat.some(e => e.from >= 2 && /three turns of quiet/.test(e.text)), null, { timeout: 15000 }).catch(() => {});
        await Promise.all(pages.map(p => p.page.waitForFunction(() => (G.deals || []).length > 0 || G.log.some(l => /nothing to deal|No\./.test(l.text || l)), null, { timeout: 60000 }).catch(() => null)));
        const dealSig = await Promise.all(pages.map(p => p.page.evaluate(() => ({ sent: window.__sent, deals: JSON.stringify((G.deals || []).map(d => [d.type, d.a, d.b, d.left])), bot: LIVE.chat.filter(e => e.from >= 2).map(e => e.text).slice(0, 4), person: LIVE.chat.filter(e => e.from < 2 && e.from >= 0).map(e => e.text) }))));
        ok('the message was sent on the sender', dealSig[0].sent === true, dealSig[0]);
        ok('every browser has the same deals after the chat message', dealSig.every(d => d.deals === dealSig[0].deals), dealSig.map(d => d.deals));
        ok('the bot agreed: a three-turn peace exists on every browser', dealSig.every(d => d.deals !== '[]' && /peace/.test(d.deals) && /,3\]/.test(d.deals)), dealSig.map(d => d.deals));
        ok('every browser shows the same answer from the bot', dealSig.every(d => JSON.stringify(d.bot) === JSON.stringify(dealSig[0].bot)) && dealSig[0].bot.length > 0, dealSig.map(d => d.bot));
        ok('the person\'s words reached the other browser through the room chat', dealSig[1].person.some(x => /hatchet/.test(x)), dealSig[1].person);
        ok('both browsers show the AI\'s line', dealSig.every(d => d.bot.concat([]).length >= 0) && (await Promise.all(pages.map(p => p.page.evaluate(() => LIVE.chat.some(e => e.from >= 2 && /three turns of quiet/.test(e.text)))))).every(Boolean));
        ok('only the sender asked the AI (one understand, one reply)', aiCalls.join() === 'understand,reply', aiCalls);
        const t0 = Date.now();
        while (Date.now() - t0 < 150000) {
            const ts = await Promise.all(pages.map(p => p.page.evaluate(() => (typeof G !== 'undefined' && G ? { turn: G.turn, over: G.over } : null))));
            if (ts.every(t => t && (t.turn >= 7 || t.over))) break;
            await new Promise(r => setTimeout(r, 1000));
        }
        const R = await Promise.all(pages.map(p => p.page.evaluate(() => ({ seats: G.players.length, seat: LIVE.seat, turn: G && G.turn, over: G && G.over, trace: window.__trace, acts: window.__acts, err: window.__botErr, log: G ? G.log.slice(-3) : [] }))));
        ok(`the table has ${HUMANS + BOTS} seats on every browser`, R.every(r => r.seats === HUMANS + BOTS), R.map(r => r.seats));
        ok('every person got their own seat', R.every((r, k) => r.seat === k));
        ok('the game got going on every browser', R.every(r => r.turn >= 4), R.map(r => r.turn));
        const n = Math.min(...R.map(r => r.trace.length));
        ok('several turns were compared', n >= 4, n);
        const bad = []; for (let i = 0; i < n; i++) for (let k = 1; k < R.length; k++) if (R[0].trace[i] !== R[k].trace[i]) bad.push({ i, k, a: R[0].trace[i], b: R[k].trace[i] });
        ok('every turn starts in the same state on every browser (computer seats included)', bad.length === 0, bad.slice(0, 1));
        ok('every person took actions', R.every(r => r.acts > 2), R.map(r => r.acts));
        ok('no bot errors', R.every(r => !r.err), R.map(r => r.err));
        console.log('turns', R.map(r => r.turn).join(' '), 'compared', n, 'acts', R.map(r => r.acts).join(' '), 'last log:', JSON.stringify(R[0].log));
        if (!R[0].over) {
            const last = HUMANS - 1;
            await pages[last].page.evaluate(() => { liveConcedeSend(); });
            await Promise.all(pages.map(p => p.page.waitForFunction(k => G.players[k].out === true, last, { timeout: 15000 })));
            const outs = await Promise.all(pages.map(p => p.page.evaluate(() => ({ out: G.players.map(x => !!x.out), over: G.over }))));
            ok('a player who concedes leaves the pod and the others play on', outs.every(x => x.out[last] && x.out.filter(Boolean).length === 1 && !x.over), outs);
        }
        errors = pages.flatMap(p => p.errors);
    } catch (e) { ok('test ran', false, String(e && e.message)); try { console.log('PAGE ERRORS', JSON.stringify(pages.map(p => p.errors)).slice(0, 800)); } catch (e2) { /* gone */ } }
    try { if (h) await h.close(); } catch (e) { /* closed */ }
    (process.platform === 'win32' ? require('child_process').spawnSync('taskkill', ['/pid', String(dev.pid), '/T', '/F']) : process.kill(-dev.pid, 'SIGTERM'));
    process.exit(printResults('livebotai', formatChecks(out), errors) ? 0 : 1);
})();
