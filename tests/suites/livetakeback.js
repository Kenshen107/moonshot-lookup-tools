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

        // wait for a moment when one seat can play a land with nobody else in the way, then freeze both "humans"
        let X = null, Y = null, landName = '', before = null;
        const t0 = Date.now();
        while (Date.now() - t0 < 150000 && !X) {
            for (const [p, q] of [[A, B], [B, A]]) {
                const r = await p.page.evaluate(() => {
                    if (!G || G.over || G.busy || G.mode || LIVE.queue.length || liveDecider() !== LIVE.seat || G.active !== LIVE.seat || G.phase !== 'main1' || G.turn < 3) return null;
                    const P = G.players[LIVE.seat], land = P.hand.find(o => Rx(o).kind === 'land');
                    if (!land || !canPlayLand(P, land)) return null;
                    window.__botOn = false; return { uid: land.uid, name: land.card.name, hand: P.hand.length, lands: P.bf.length, turn: G.turn, seat: LIVE.seat };
                });
                if (r) { X = p; Y = q; before = r; break; }
            }
            if (!X) await wait(150);
        }
        ok('found a moment to play a land', !!X);
        if (X) {
            await Y.page.evaluate(() => { window.__botOn = false; });
            await X.page.evaluate(u => liveDo('humanPlayLand', u), before.uid);
            await Y.page.waitForFunction(([s, n]) => G.players[s].bf.length === n + 1, [before.seat, before.lands], { timeout: 20000 });
            ok('the other browser saw the land', true);
            ok('the Take back button shows for the player who moved', await X.page.evaluate(() => { liveWaitTick(); return !document.getElementById('liveUndoBtn').classList.contains('hidden'); }));
            ok('and not for the other player', await Y.page.evaluate(() => { liveWaitTick(); return document.getElementById('liveUndoBtn').classList.contains('hidden'); }));
            for (const p of [X, Y]) await p.page.evaluate(() => { window.liveReloadInto = async c => { window.__reload = c; }; });
            await X.page.evaluate(() => liveAskTakeBack());
            await Y.page.waitForFunction(() => /Take back/.test((document.getElementById('modalHost') || {}).innerText || ''), null, { timeout: 15000 });
            ok('the other player is asked', true);
            await Y.page.evaluate(() => { const r = LIVE.log.filter(x => x.d && x.d.k === 'ur').pop(); liveAnswerTakeBack(r.seq, true); });
            await Promise.all([X, Y].map(p => p.page.waitForFunction(() => !!window.__reload, null, { timeout: 15000 })));
            ok('both browsers start the rebuild', true);
            // the rebuilt game (what a reload does): the land is back in the hand
            const tok = await X.page.evaluate(() => LIVE.token), nm = await X.page.evaluate(() => LIVE.name);
            await X.page.evaluate(() => STORAGE.flush()); await X.page.close();
            const X2 = await openTestPage(h.ctx, h.server, 'format=none&legacy=1'); await setup(X2); await X2.page.evaluate(() => { window.__botOn = false; }); // a fresh page must not play the land again by itself
            await X2.page.evaluate(([c, t]) => store.set('liveTok:' + c, t), [code, tok]);
            await X2.page.evaluate(([c, n]) => liveJoin(c, n), [code, nm]);
            await X2.page.waitForFunction(() => typeof G !== 'undefined' && G && LIVE.on && !LIVE.loading && !LIVE.fast, null, { timeout: 120000 });
            const after = await X2.page.evaluate(([s, u]) => ({ lands: G.players[s].bf.length, inHand: G.players[s].hand.some(o => o.uid === u), turn: G.turn }), [before.seat, before.uid]);
            ok('after the take-back the land is back in the hand, not on the battlefield', after.lands === before.lands && after.inHand, [before, after]);
            ok('and it is still the same turn', after.turn === before.turn, [before.turn, after.turn]);
            // the pure rule: a "no" voids nothing
            const kept = await X2.page.evaluate(() => liveEffective([{ seq: 0, from: 0, d: { k: 'a' } }, { seq: 1, from: 0, d: { k: 'ur', to: 0 } }, { seq: 2, from: 1, d: { k: 'ua', ref: 1, yes: false } }]).length);
            ok('a "no" takes nothing back', kept === 3, kept);
            const gone = await X2.page.evaluate(() => liveEffective([{ seq: 0, from: 0, d: { k: 'a' } }, { seq: 1, from: 0, d: { k: 'a' } }, { seq: 2, from: 0, d: { k: 'ur', to: 1 } }, { seq: 3, from: 1, d: { k: 'ua', ref: 2, yes: true } }, { seq: 4, from: 0, d: { k: 'a' } }]).map(x => x.seq));
            ok('a "yes" takes back that move and the request and answer, and keeps the rest', JSON.stringify(gone) === '[0,4]', gone);
            errors = [...X2.errors];
        }

        } catch (e) { ok('test ran', false, String(e && e.message)); console.log('LIVE LOG', JSON.stringify(clog.slice(-14)));
        for (const [nm, pg] of [['B3', B3], ['B2', B2], ['A', A]]) { try { if (pg && !pg.page.isClosed()) console.log('PAGE', nm, JSON.stringify(await pg.page.evaluate(() => ({ modal: (document.getElementById('modalHost') || {}).innerText && document.getElementById('modalHost').innerText.slice(0, 400), on: typeof LIVE !== 'undefined' && LIVE.on, loading: LIVE.loading, fast: LIVE.fast, resume: !!LIVE.resume, turn: typeof G !== 'undefined' && G ? G.turn : null, phase: typeof G !== 'undefined' && G ? G.phase : null, queue: (LIVE.queue || []).slice(0, 2).map(m => JSON.stringify(m.d).slice(0, 160)), pend: [...LIVE.pend.keys()], taken: [...LIVE.taken] })))); } catch (e2) { console.log('PAGE', nm, 'unreadable', String(e2).slice(0, 80)); } } try { console.log('PAGE ERRORS', JSON.stringify([A && A.errors, B2 && B2.errors, B3 && B3.errors]).slice(0, 800)); } catch (e2) { /* page gone */ } }
    try { if (h) await h.close(); } catch (e) { /* closed */ }
    (process.platform === 'win32' ? require('child_process').spawnSync('taskkill', ['/pid', String(dev.pid), '/T', '/F']) : process.kill(-dev.pid, 'SIGTERM'));
    const real = errors.filter(e => !/Failed to load resource|favicon|net::ERR|Scryfall|ERR_BLOCKED/i.test(e));
    ok('no page errors', real.length === 0, real.slice(0, 3));
    out.forEach(([l, c, d]) => console.log((c ? 'PASS ' : 'FAIL ') + l + (c ? '' : ' ' + JSON.stringify(d))));
    const f = out.filter(o => !o[1]).length;
    console.log(`livetakeback: ${out.length - f}/${out.length} passed`);
    process.exit(f ? 1 : 0);
})();
