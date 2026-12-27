// Live play (prototype, 2026-12-09): two browsers meet in a room on a local copy of the room server (the spellslinger-club/spellslinger-data repo, found
// through LIVE_SERVER_REPO or ../spellslinger-data), start from one seed, and play real turns (land, creatures, attacks, blocks, end turn). Every turn
// must start in the same state on both browsers. Cards come live from Scryfall.
'use strict';
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const { launch, openTestPage, formatChecks, printResults } = require('../lib/harness');

const SERVER_REPO = process.env.LIVE_SERVER_REPO || path.resolve(__dirname, '..', '..', '..', 'spellslinger-data');
const PORT = 8798;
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
    const dev = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1', '--local', '--var', 'ALLOWED_ORIGINS:http://spellslinger.test', '--var', 'HUB_KEY:test-key'], { cwd: SERVER_REPO, shell: process.platform === 'win32', detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'] });
    let devLog = '', ready = false;
    dev.stdout.on('data', d => { devLog += d; if (/Ready on/.test(devLog)) ready = true; });
    dev.stderr.on('data', d => { devLog += d; });
    for (let i = 0; i < 120 && !ready; i++) await new Promise(r => setTimeout(r, 500));
    if (!ready) { console.log('room server did not start\n' + devLog.slice(-1200)); (process.platform === 'win32' ? require('child_process').spawnSync('taskkill', ['/pid', String(dev.pid), '/T', '/F']) : process.kill(-dev.pid, 'SIGTERM')); process.exit(1); }
    const out = [], ok = (label, cond, detail) => out.push([label, !!cond, detail]);
    let h, errors = [], A, B;
    try {
        // the test page is plain http on a made-up host; Chrome refuses calls from such a page to a server on this computer unless the private-network checks are off (a real deployed server is https and public)
        h = await launch({ profileDir: undefined, args: ['--disable-features=LocalNetworkAccessChecks,PrivateNetworkAccessSendPreflights,PrivateNetworkAccessRespectPreflightResults,BlockInsecurePrivateNetworkRequests'] });
        A = await openTestPage(h.ctx, h.server, 'format=none&legacy=1'); B = await openTestPage(h.ctx, h.server, 'format=none&legacy=1'); // no ?autoplay: autoplay makes the game pay for you
        for (const p of [A, B]) { await p.page.evaluate(PREP, { LIST }); await p.page.evaluate(`store.set('liveServer', 'ws://127.0.0.1:${PORT}')`); }
        const code = await A.page.evaluate(() => liveCreateRoom());
        ok('room code made', /^[A-Z2-9]{5}$/.test(code), code);
        await A.page.evaluate(c => liveJoin(c, 'Ana'), code); await B.page.evaluate(c => liveJoin(c, 'Bo'), code);
        await A.page.evaluate(() => liveSend({ t: 'info', info: { deck: window.__deck } })); await B.page.evaluate(() => liveSend({ t: 'info', info: { deck: window.__deck } }));
        await A.page.waitForFunction(() => LIVE.players.length === 2 && LIVE.players.every(p => p.ready), null, { timeout: 15000 });
        await A.page.evaluate(() => (LIVE.authMode = false, liveStartClick()));
        // a player who switches to tapping lands by hand must not change how the other browser pays (owner's report 2026-12-10)
        await B.page.waitForFunction(() => typeof G !== 'undefined' && G && G.players, null, { timeout: 150000 });
        // both players switch to tapping lands themselves: each choice applies to that seat on BOTH browsers
        await A.page.evaluate(() => setManaMode('manual')); await B.page.evaluate(() => setManaMode('manual'));
        await Promise.all([A, B].map(p => p.page.waitForFunction(() => LIVE.mana[0] === 'manual' && LIVE.mana[1] === 'manual', null, { timeout: 15000 })));
        ok('manual mana is chosen per seat and reaches both browsers', true);
        // a panel for one seat (Turnabout's and Queen's Diamond's choices used to open on BOTH browsers; owner's report 2026-12-10) opens only on that seat's browser and its answer reaches the other
        await Promise.all([A, B].map(p => p.page.evaluate(() => { window.__botOn = false; })));
        await new Promise(r => setTimeout(r, 800));
        for (const [name, call, click, want] of [
            ['pickWord', "pickWord(G.players[1], 'Test choice', ['red', 'blue', 'green'])", "window.__word(1)", 'blue'],
            ['pickPlayers', "pickPlayers(G.players[1], 'Test players', G.players, [0]).then(r => r.map(x => x.i).join(','))", "{ document.querySelector('#modalHost input[name=pp][value=\"1\"]').checked = true; window.__ppOk(); }", '0,1'],
            ['askName', "askName(G.players[1], 'Test name?', {})", "{ document.getElementById('askNameBox').value = 'Sol Ring'; window.__ask(true); }", 'Sol Ring']]) {
            await Promise.all([A, B].map(p => p.page.evaluate(c => { window.__got = undefined; Promise.resolve(eval(c)).then(v => { window.__got = v; }); }, call)));
            await new Promise(r => setTimeout(r, 700));
            const shown = await Promise.all([A, B].map(p => p.page.evaluate(() => !!document.querySelector('#modalHost h2, #modalHost .ask'))));
            ok(name + ': the panel opens only for the seat that must decide', !shown[0] && shown[1], shown);
            await B.page.evaluate(c => eval(c), click);
            await Promise.all([A, B].map(p => p.page.waitForFunction(() => window.__got !== undefined, null, { timeout: 15000 })));
            const got = await Promise.all([A, B].map(p => p.page.evaluate(() => window.__got)));
            ok(name + ': both browsers get the same answer', got[0] === want && got[1] === want, got);
        }
        // the other player's attack is drawn as waiting, not as attack buttons (owner's report 2026-12-10)
        const seeAtk = await B.page.evaluate(() => { const keep = [G.mode, G.active, G.busy]; G.active = 0; G.busy = false; G.mode = { type: 'attack', sel: new Set() }; renderGame(); const txt = document.body.innerText; const has = /Choose attackers|All Attack/.test(txt), still = !!G.mode; G.mode = keep[0]; G.active = keep[1]; G.busy = keep[2]; renderGame(); return { has, still }; });
        ok("seat 0's attack choice is not offered to seat 1", !seeAtk.has && seeAtk.still, seeAtk);
        // a stale view (left on the other seat by a replayed action) must not make taps on your own creatures vanish (Perry and the owner, 2026-12-11)
        const stale = await B.page.evaluate(() => {
            const keep = [G.mode, G.active, G.busy, G.phase, G.view], me1 = G.players[1];
            let added = null; let o = me1.bf.find(x => isCreature(x)) || null; if (!o) { const c = [...CARDS.values()].find(x => /Creature/.test(x.type || '')); if (!c) return { skip: true }; o = makeObj(c, 1); putOntoBattlefield(me1, o); added = o; }
            o.sick = false; o.tapped = false; G.active = 1; G.busy = false; G.phase = 'declareAttackers'; G.mode = { type: 'attack', sel: new Set() }; G.view = 0;
            let r; try { permClick(o.uid); r = { picked: G.mode.sel.has(o.uid), view: G.view, onbf: !!onBf(o.uid), owner: o.owner, can: canAttackWith(o), mode: G.mode.type }; } catch (e) { r = { err: String(e) }; }
            if (added)  pull(me1.bf, added); G.mode = keep[0]; G.active = keep[1]; G.busy = keep[2]; G.phase = keep[3]; G.view = keep[4]; renderGame(); return r;
        });
        if (!stale.skip) ok('a tap on your own creature counts even if the view was left on the other seat', stale.picked && stale.view === 1, stale);
        // a big hand-size discard: the asker and the other browser must end with the same hand and graveyard (a desync on exactly this was recorded in a real game, 2026-12-10)
        {
            const st = await A.page.evaluate(() => ({ active: G.active, phase: G.phase, mode: G.mode && G.mode.type, busy: G.busy, turn: G.turn }));
            if (st.mode || st.busy) { for (let i = 0; i < 30; i++) { await new Promise(r => setTimeout(r, 500)); const s2 = await A.page.evaluate(() => ({ mode: G.mode && G.mode.type, busy: G.busy })); if (!s2.mode && !s2.busy) break; } }
            const who = await A.page.evaluate(() => G.active), pg = who === 0 ? A : B;
            await Promise.all([A, B].map(p => p.page.evaluate(w => { const P = G.players[w]; for (let i = 0; i < 6 && P.library.length; i++) P.hand.push(P.library.pop()); }, who)));
            await pg.page.evaluate(() => { window.__botOn = true; });
            const t0b = await A.page.evaluate(() => G.turn);
            await pg.page.evaluate(() => { try { liveDo('endMyTurn'); } catch (e) { window.__botErr = String(e); } });
            await Promise.all([A, B].map(p => p.page.waitForFunction(t => G.turn > t, t0b, { timeout: 40000 }).catch(() => {})));
            await new Promise(r => setTimeout(r, 1200));
            const dig = await Promise.all([A, B].map(p => p.page.evaluate(w => { const P = G.players[w]; return { n: [P.hand.length, P.gy.length], hand: P.hand.map(o => o.uid).join(','), gy: P.gy.map(o => o.uid).join(','), turn: G.turn }; }, who)));
            ok('a big hand-size discard leaves both browsers with the same hand and graveyard', dig[0].hand === dig[1].hand && dig[0].gy === dig[1].gy && dig[0].turn === dig[1].turn, dig);
        }
        await Promise.all([A, B].map(p => p.page.evaluate(() => { window.__botOn = true; })));
        // let them play
        const t0 = Date.now();
        while (Date.now() - t0 < 150000) {
            const ts = await Promise.all([A, B].map(p => p.page.evaluate(() => (typeof G !== 'undefined' && G ? { turn: G.turn, over: G.over } : null))));
            if (ts.every(t => t && (t.turn >= 7 || t.over))) break;
            await new Promise(r => setTimeout(r, 1000));
        }
        const R = await Promise.all([A, B].map(p => p.page.evaluate(() => ({ seat: LIVE.seat, turn: G && G.turn, over: G && G.over, trace: window.__trace, acts: window.__acts, taps: window.__taps || 0, sigTaps: window.__sigTaps || 0, err: window.__botErr, queue: LIVE.queue.length, log: G ? G.log.slice(-4) : [], diag: G ? { phase: G.phase, active: G.active, view: G.view, busy: G.busy, mode: G.mode && { t: G.mode.type, who: G.mode.who }, decider: liveDecider(), q: LIVE.queue.map(m => m.d.fn + '@' + m.d.s), stack: G.stack.length, np: LIVE.nPrompt, waiters: [...LIVE.waiters.keys()], answers: [...LIVE.answers.keys()], hand: G.players[LIVE.seat].hand.length } : null }))));
        const [ra, rb] = R;
        // the waiting line: who the game is waiting for, what they are choosing, and a nudge after 45 seconds
        if (!ra.over) {
            const w = await A.page.evaluate(() => {
                window.__botOn = false; const keep = liveDecider; const other = 1 - LIVE.seat;
                liveDecider = () => other; LIVE_WAIT.sig = ''; liveWaitTick(); const t1 = (document.getElementById('liveWait') || {}).textContent || '';
                LIVE_WAIT.since -= 50000; LIVE_WAIT.nudged = 0; liveWaitTick(); const btn = !!document.querySelector('#liveWait button');
                liveDecider = () => LIVE.seat; liveWaitTick(); const hidden = document.getElementById('liveWait').style.display === 'none';
                liveDecider = keep; window.__botOn = true; return { t1, btn, hidden };
            });
            ok('a line says who the game waits for', /is .*\d:\d\d/.test(w.t1), w.t1);
            ok('after 45 seconds it offers a nudge', w.btn);
            ok('the line goes away when it is your move', w.hidden);
            // stops: a seat asks to be stopped on every spell of the other player; the choice reaches both browsers at the same point
            await A.page.evaluate(() => { window.__botOn = false; liveStopsSet(true, true); });
            await Promise.all([A, B].map(p => p.page.waitForFunction(s => LIVE.stops && LIVE.stops[s] && LIVE.stops[s].all === true, ra.seat, { timeout: 15000 }).catch(() => {})));
            const sp = await Promise.all([A, B].map(p => p.page.evaluate(s => !!(LIVE.stops && LIVE.stops[s] && LIVE.stops[s].all), ra.seat)));
            ok('a change of stops reaches both browsers', sp[0] && sp[1], sp);
            await A.page.evaluate(() => { window.__botOn = true; });
        }
        // concede: Bo gives up on his own (or Ana's) turn; both browsers end the game with Ana as the winner
        if (!ra.over) {
            await B.page.evaluate(() => { liveConcedeSend(); });
            await Promise.all([A, B].map(p => p.page.waitForFunction(() => G.over === true, null, { timeout: 15000 })));
            const cr = await Promise.all([A, B].map(p => p.page.evaluate(() => ({ w: window.lastResult && window.lastResult.winner, r: window.lastResult && window.lastResult.reason }))));
            ok('concede ends the game on both browsers with the other player winning', cr.every(x => x.w === 0 && /Bo conceded/.test(x.r || '')), cr);
            // the room saved the finished game to the hub (decks, seed, decisions; names replaced by seats)
            await new Promise(r => setTimeout(r, 800));
            const hg = await (await fetch(`http://127.0.0.1:${PORT}/api/games?source=live`, { headers: { Authorization: 'Bearer test-key' } })).json();
            ok('the finished live game is in the hub', hg.games.length >= 1 && hg.games[0].seats === 2 && hg.games[0].winner === '0' && hg.games[0].turns > 0, hg.games[0]);
            if (hg.games[0]) { const full = await (await fetch(`http://127.0.0.1:${PORT}/api/games/${encodeURIComponent(hg.games[0].id)}`, { headers: { Authorization: 'Bearer test-key' } })).json(); ok('the hub copy has decisions, both decks and no player names', full.decisions.length > 10 && full.players.every(p => p.deck && /^Player \d$/.test(p.name)) && !/Ana|Bo\b/.test(JSON.stringify(full.players)), [full.decisions.length, full.players.map(p => p.name)]); }
            // a game against the computer is always sent, with the player's name scrubbed
            const rec = { id: 'bot-test-1', source: 'x', kind: 'commander', players: [{ name: 'Ovid', ai: false }, { name: 'Greg', ai: true }], result: 'won', winner: 0, turns: 9, log: ['Ovid casts Sol Ring.'] };
            const on = await A.page.evaluate(r => hubUpload(r), rec); ok('a game against the computer is always sent', on === true);
            const bg = await (await fetch(`http://127.0.0.1:${PORT}/api/games/bot-test-1`, { headers: { Authorization: 'Bearer test-key' } })).json();
            // the computer's seats keep their names and commanders (a record marks them human: false); only the person is scrubbed
            const rec2 = { id: 'bot-test-2', source: 'x', kind: 'commander', players: [{ name: 'Ovid', human: true, commander: 'Krenko, Mob Boss' }, { name: 'Marcus', human: false, commander: 'Marcus the Brave', deck: 'Marcus (Control)' }], result: 'won', winner: 0, turns: 9, log: ['Ovid casts Sol Ring.', 'Marcus casts Counterspell.'] };
            await A.page.evaluate(r => hubUpload(r), rec2);
            const bg2 = JSON.stringify(await (await fetch(`http://127.0.0.1:${PORT}/api/games/bot-test-2`, { headers: { Authorization: 'Bearer test-key' } })).json());
            ok('a computer seat keeps its name and commander while the person is scrubbed', bg2.includes('Marcus the Brave') && bg2.includes('Marcus casts Counterspell') && bg2.includes('Player 1 casts Sol Ring') && !bg2.includes('Ovid'), bg2.slice(0, 260));
                        ok('the stored copy says Player 1 instead of the name', JSON.stringify(bg).includes('Player 1 casts Sol Ring') && !JSON.stringify(bg).includes('Ovid') && bg.source === 'bots', JSON.stringify(bg).slice(0, 200));
        }
        ok('both seats assigned', ra.seat === 0 && rb.seat === 1);
        ok('the game got going on both browsers', ra.turn >= 4 && rb.turn >= 4, [ra.turn, rb.turn]);
        const n = Math.min(ra.trace.length, rb.trace.length);
        ok('several turns were compared', n >= 4, n);
        const bad = []; for (let i = 0; i < n; i++) if (ra.trace[i] !== rb.trace[i]) bad.push({ i, a: ra.trace[i], b: rb.trace[i] });
        ok('every turn starts in the same state on both browsers', bad.length === 0, bad.slice(0, 1));
        ok('both players took actions', ra.acts > 3 && rb.acts > 3, [ra.acts, rb.acts]);
        // the table is always drawn for this browser's own seat, even while the other seat's action is running (owner's report 2026-12-12: I could see his hand on his turn)
        const handSeen = await Promise.all([A, B].map(p => p.page.evaluate(() => { const mine = LIVE.seat; LIVE.actor = 1 - mine; try { renderGame(); } finally { LIVE.actor = null; } const lab = (document.querySelector('#handLabel, .hand-label') || {}).textContent || ''; const mineUids = new Set(G.players[mine].hand.map(o => String(o.uid))); const foreign = [...document.querySelectorAll('#hand .hc')].filter(b => !mineUids.has(b.dataset.uid) && !b.classList.contains('from-exile')).length; return { seat: mine, n: G.players[mine].hand.length, other: G.players[1 - mine].hand.length, label: lab, cards: document.querySelectorAll('#hand .hc').length, foreign }; })));
        ok('during the other seat\'s action the hand shown is my own', handSeen.every(h => (h.cards === 0 || h.cards === h.n) && h.foreign === 0), handSeen);
        ok('no bot errors', !ra.err && !rb.err, [ra.err, rb.err]);
        ok('lands were tapped by hand (and Signets too, when there were any)', ra.taps + rb.taps >= 2, [ra.taps, rb.taps, 'signet taps', ra.sigTaps, rb.sigTaps]);
        if (ra.turn < 7 && !ra.over) console.log('STALL', JSON.stringify([ra.diag, rb.diag]));
        console.log('turns', ra.turn, rb.turn, 'compared', n, 'acts', ra.acts, rb.acts, 'last log A:', JSON.stringify(ra.log));
        errors = [...A.errors, ...B.errors];
    } catch (e) { ok('test ran', false, String(e && e.message)); try { console.log('PAGE ERRORS', JSON.stringify([A && A.errors, B && B.errors]).slice(0, 800)); for (const p of [A, B]) console.log('STATE', JSON.stringify(await p.page.evaluate(() => ({ live: LIVE.on, status: LIVE.status, seat: LIVE.seat, g: !!window.G, np: LIVE.nPrompt, modal: (document.getElementById('modalHost') || {}).innerText && document.getElementById('modalHost').innerText.slice(0, 120) })))); } catch (e2) { /* page gone */ } }
    try { if (h) await h.close(); } catch (e) { /* closed */ }
    (process.platform === 'win32' ? require('child_process').spawnSync('taskkill', ['/pid', String(dev.pid), '/T', '/F']) : process.kill(-dev.pid, 'SIGTERM'));
    process.exit(printResults('live', formatChecks(out), errors) ? 0 : 1);
})();
