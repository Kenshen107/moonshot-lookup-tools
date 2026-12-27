// Spellslinger Duels - live play between two browsers (prototype, 2026-12-09, owner: "Go ahead with the Cloudflare prototype").
//
// How it works. Both browsers run the whole game. They start from the same seed (GAME_RNG, 01-core.js) and the same two decks, so every rule plays out the
// same way. A small relay (the Cloudflare room server in the spellslinger-club/spellslinger-data repo) puts the players' DECISIONS in one order and passes
// them on. Two kinds of decision travel:
//   - an ACTION a player takes on their own turn or at priority (play a land, cast, attack, end turn...). It is sent when the player does it, and the other
//     browser runs the same function when its game has reached the same point (liveDrive).
//   - a PROMPT answer (a target, yes/no, a number, a mode...). Both browsers reach the same prompt at the same moment; the deciding player's browser shows it
//     and sends the answer, the other one waits for it (liveWrapPrompt). Prompts are numbered in the order they come up, so they always pair.
// It reuses the pass-and-play machinery: both players are people (G.hotseat), G.view follows whoever must decide, and the table is always drawn from this
// browser's own seat (renderGame wrapper). Not built yet (listed in docs/spellslinger-live-play.md):
// prompts other than the ones in LIVE_PROMPTS. Added 2026-12-10: a player who drops out (or closes the page) comes back with their token and catches up by replaying
// the stored decisions as fast as the engine can run (16f-replay.js, liveReplayGame); a seat that stays away for 5 minutes is played by the computer (the server writes
// { k:'t', seat } into the ordered decisions, liveTakeApply); a dropped connection is retried by itself (liveReconnect).
const LIVE = { actor: null, mana: ['auto', 'auto'], on: false, ws: null, seat: -1, code: '', token: '', name: '', players: [], infos: [], cfg: null, status: '', nPrompt: 0, answers: new Map(), answerFns: new Map(), waiters: new Map(), queue: [], inAct: false, forceUser: false, rendering: false, driving: false, installed: false, viewer: false, log: [], pend: new Map(), pendTake: new Set(), taken: new Set(), logTakes: new Set(), seqSeen: new Set(), buffered: [], loading: false, fast: false, replaying: false, resume: null, leaving: false, sigPrev: '', stableN: 0,
    // 2026-12-10 (16h-live-chat.js): the link's health, the next decision this browser expects, table chat
    // 2026-12-11 (Phase 1+2 netcode): outbox + cid idempotency, server-ordered local execution, local-only/smart auto-pass, full control, pause, priority clock
    joined: false, link: 'off', lastPong: 0, pingAt: 0, rtt: 0, reconnecting: false, nextSeq: 0, chat: [], chatSeen: new Set(), unread: 0, chatOpen: false, chatTo: '', codeHash: '', cardsHash: '', desyncs: 0, outbox: [], cidSeq: 0, pendingActCid: null, autoPassTurn: null, fullControl: false, paused: null, waitSeat: -1, waitSince: 0, waitTimer: null, authMode: true, isPublic: false };
const LIVE_SERVER_DEFAULT = 'wss://rooms.spellslingerduels.app'; // the deployed room server (Cloudflare Worker); players can type another address in
// Paying mana: each seat's own choice (Tap lands myself / Auto-pay), the same on both browsers. A change is an ordered decision ({k:'m'}), so it takes effect
// between the same two actions everywhere. The engine asks liveManaMode(P) (06-engine.js: manual()).
function liveManaMode(P) { return LIVE.on && G && G.hotseat && G.hotseat.live ? (LIVE.mana[P.i] || 'auto') : manaMode; }
function liveServer() { return String(store.get('liveServer', '') || LIVE_SERVER_DEFAULT || '').trim().replace(/\/+$/, ''); }
const liveHttp = () => liveServer().replace(/^ws/, 'http');
const liveWs = () => liveServer().replace(/^http/, 'ws');
const liveMy = () => (G && G.players ? G.players[LIVE.seat] : null);

// ---- Seeded random numbers for a live game (mulberry32). Same seed, same game.
function liveRng(seed) {
    let s = seed >>> 0;
    const fn = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    fn.getState = () => s;
    fn.setState = v => { s = v >>> 0; };
    return fn;
}

// ---- The connection
async function liveCreateRoom() {
    const r = await fetch(liveHttp() + '/api/rooms', { method: 'POST' });
    if (!r.ok) throw new Error('The room server said no (' + r.status + ').');
    return (await r.json()).code;
}
const LIVE_CID_PREFIX = Math.random().toString(36).slice(2, 8);
function liveSend(obj) { if (LIVE.ws && LIVE.ws.readyState === 1) { LIVE.ws.send(JSON.stringify(obj)); return true; } return false; }
function liveSendDec(d) {
    const cid = `${LIVE_CID_PREFIX}-${++LIVE.cidSeq}`;
    LIVE.outbox.push({ cid, d });
    liveSend({ t: 'dec', cid, d });
    return cid;
}
function liveFlushOutbox() {
    if (!LIVE.outbox.length) return;
    LIVE.outbox.forEach(item => liveSend({ t: 'dec', cid: item.cid, d: item.d }));
}
// The seat token is kept on this device (not only in this tab), so a closed page or fresh-copy reload comes back to the same seat
function liveTokenGet(code) {
    let t = '';
    try { t = sessionStorage.getItem('liveTok:' + code) || store.get('liveTok:' + code, '') || ''; } catch (e) { /* storage blocked */ }
    return t;
}
function liveTokenSet(code, token, name) {
    try { sessionStorage.setItem('liveTok:' + code, token); store.set('liveTok:' + code, token); } catch (e) { /* storage blocked */ }
    try { const gs = (store.get('liveGames', []) || []).filter(g => g.code !== code); gs.unshift({ code, name, at: Date.now() }); store.set('liveGames', gs.slice(0, 12)); } catch (e) { /* ignore */ }
}
function liveForget(code) { try { sessionStorage.removeItem('liveTok:' + code); store.remove('liveTok:' + code); store.set('liveGames', (store.get('liveGames', []) || []).filter(g => g.code !== code)); if (typeof liveNoAutoClear === 'function') liveNoAutoClear(code); } catch (e) { /* ignore */ } }
function liveJoin(code, name, extraQuery = '') {
    code = String(code || '').trim().toUpperCase();
    return new Promise((resolve, reject) => {
        if (!liveServer()) { reject(new Error('Type the room server address first.')); return; }
        const isWatch = /[?&]watch=1(?:&|$)/.test(extraQuery);
        const tok = isWatch ? '' : liveTokenGet(code);
        if (LIVE.code && LIVE.code !== code) liveLeave(); // joining another room: leave the old one first (its socket, its game and its decision numbers)
        else if (LIVE.ws) { const old = LIVE.ws; LIVE.ws = null; old.onclose = null; old.onmessage = null; try { old.close(); } catch (e) { /* already closed */ } } // never keep two sockets to the same room open at once
        LIVE.name = name; LIVE.code = code; LIVE.leaving = false; LIVE.viewer = isWatch;
        const since = !isWatch && LIVE.on && LIVE.nextSeq > 0 ? '&since=' + LIVE.nextSeq : ''; // a browser that only lost its connection asks for what it missed (joining another room left the old one above, so this is only ever the same room)
        const ws = new WebSocket(`${liveWs()}/ws/${code}?name=${encodeURIComponent(name)}${tok ? '&token=' + tok : ''}${since}${extraQuery}`);
        let opened = false;
        ws.onopen = () => { opened = true; LIVE.lastPong = Date.now(); LIVE.pingAt = Date.now(); try { ws.send('{"t":"ping"}'); } catch (e) { /* ignore */ } };
        ws.onerror = () => { if (!opened) reject(new Error('Could not reach the room server.')); };
        ws.onclose = ev => { if (!opened) reject(new Error(ev.reason || 'Could not join that room.')); else if (ws === LIVE.ws) liveClosed(ev); };
        ws.onmessage = ev => { let m; try { m = JSON.parse(ev.data); } catch (e) { return; } LIVE.lastPong = Date.now(); if (m.t === 'hello') resolve(m); liveMsg(m); };
        LIVE.ws = ws;
    });
}
// A dropped connection in a game: keep trying (the server holds the seat), then catch up on what was missed
function liveClosed(ev) { if (ev && ev.code === 4001) return; if (!LIVE.leaving && LIVE.joined && LIVE.code && !LIVE.viewer && !(G && G.over && LIVE.on) && !LIVE.reconnecting) liveReconnect(0); }
async function liveReconnect(tries) {
    if (LIVE.leaving || !LIVE.joined || !LIVE.code || LIVE.viewer || (G && G.over && LIVE.on)) { LIVE.reconnecting = false; return; }
    if (tries === 0) { if (LIVE.reconnecting) return; LIVE.reconnecting = true; if (typeof liveLinkSet === 'function') liveLinkSet('wait'); toast('Lost the connection to the room server. Trying to get back...'); }
    if (tries > 40) { LIVE.reconnecting = false; if (typeof liveLinkSet === 'function') liveLinkSet('down'); toast('Could not get back to the room. Open Play online and use Resume.'); return; }
    try { await liveJoin(LIVE.code, LIVE.name); LIVE.reconnecting = false; toast('Reconnected.'); }
    catch (e) { if (/started|full|no such room/.test(String(e.message))) { LIVE.reconnecting = false; if (typeof liveLinkSet === 'function') liveLinkSet('down'); toast(e.message); return; } setTimeout(() => liveReconnect(tries + 1), Math.min(10000, 1500 + tries * 500)); }
}
function liveMsg(m) {
    if (m.t === 'pong') { if (typeof livePong === 'function') livePong(); return; }
    if (m.t === 'say') { if (typeof liveChatAdd === 'function') liveChatAdd(m); return; }
    if (m.t === 'desync') { if (typeof liveOnDesync === 'function') liveOnDesync(m); return; }
    if (m.t === 'paused') { LIVE.paused = m.paused || null; liveSeatBanner(); return; }
    if (m.t === 'snap') { if (typeof authOnSnap === 'function') authOnSnap(m.snap); return; }
    if (m.t === 'prompt') { if (typeof authOnPrompt === 'function') authOnPrompt(m); return; }
    if (m.t === 'botchat') { if (typeof liveChatAdd === 'function') liveChatAdd(m.entry, !m.entry.counter); return; } // what a computer player on the server says (server mode)
    if (m.t === 'kicked') { const code = LIVE.code; liveForget(code); liveLeave(); if (typeof closeModal === 'function') closeModal(); toast(m.reason || 'The host removed you from the lobby.'); return; }
    if (m.t === 'hello') {
        LIVE.seat = m.you; LIVE.token = m.token || ''; LIVE.players = m.players; LIVE.infos = m.infos || []; LIVE.cfg = m.cfg; LIVE.status = m.status; LIVE.paused = m.paused || null; LIVE.isPublic = !!m.isPublic;
        LIVE.joined = true; LIVE.lastPong = Date.now();
        if (m.watch) { LIVE.viewer = true; }
        else if (m.token) liveTokenSet(m.code, m.token, LIVE.name);
        if (typeof liveChatHello === 'function') liveChatHello(m.chat || []);
        if (typeof liveLinkSet === 'function') liveLinkSet('ok');
        if (m.auth && m.status === 'playing' && m.lost) { // the room's server game was lost from memory (server restart or update): say so, never draw an empty table
            if (typeof showModal === 'function') showModal('<h2>This game was interrupted</h2><p class="note">The game server restarted, so this online game could not be picked back up. Leave the room and start a new one.</p><div class="row" style="justify-content:center;margin-top:12px"><button class="btn primary" onclick="closeModal();liveLeave()">OK</button></div>');
            return;
        }
        if (m.auth && m.status === 'playing' && typeof authOnHello === 'function') { authOnHello(m); return; }
        if (m.status === 'playing' || m.status === 'over') {
            if (LIVE.on) { (m.log || []).forEach(liveOnDec); liveFlushOutbox(); return; } // the page still has the game: only the decisions missed while away are new, then resend any unacknowledged local moves
            if (m.status === 'over') { toast('That game has already ended.'); liveRenderLobby(); return; }
            LIVE.loading = true; LIVE.buffered = []; LIVE.resume = { log: [...(m.log || [])], total: m.total || (m.log || []).length, taken: m.taken || [], ckpt: m.ckpt || null };
            if (LIVE.resume.log.length >= LIVE.resume.total) liveResumeGo();
            else if (typeof showModal === 'function') showModal('<h2>Catching up...</h2><p class="loading">Getting the moves so far...</p><div class="row" style="margin-top:10px;"><button class="btn" onclick="liveCancelResume()">Cancel &amp; leave</button></div>');
            return;
        }
        // Rejoining a lobby after tapping Reload: if this seat already picked a deck earlier, refresh its game-file fingerprint automatically so the version warning clears
        if (typeof liveCodeHash === 'function') {
            const mine = LIVE.infos.find(x => x.seat === LIVE.seat);
            if (mine && mine.info && mine.info.deck) {
                liveCodeHash().then(code => {
                    if (!code || LIVE.on || LIVE.loading || LIVE.status !== 'lobby') return;
                    const cur = LIVE.infos.find(x => x.seat === LIVE.seat);
                    if (cur && cur.info && cur.info.deck && cur.info.code !== code) {
                        liveSend({ t: 'info', info: { ...cur.info, code } });
                    }
                });
            }
        }
    } else if (m.t === 'logmore') {
        if (LIVE.resume) { LIVE.resume.log.push(...m.entries); if (m.last) liveResumeGo(); } else if (LIVE.on) m.entries.forEach(liveOnDec);
        return;
    } else if (m.t === 'players') {
        LIVE.players = m.players;
        if (m.you !== undefined) LIVE.seat = m.you;
        if (Array.isArray(m.infos)) LIVE.infos = m.infos;
        LIVE.taken = new Set((m.players || []).filter(p => p.taken).map(p => p.seat));
        if (LIVE.on) liveSeatBanner();
        if (typeof liveChatOptions === 'function') liveChatOptions();
    }
    else if (m.t === 'info') { LIVE.players = m.players; LIVE.infos = LIVE.infos.filter(x => x.seat !== m.seat).concat([{ seat: m.seat, info: m.info }]); }
    else if (m.t === 'cfg') LIVE.cfg = m.cfg;
    else if (m.t === 'public') LIVE.isPublic = !!m.on;
    else if (m.t === 'start') {
        if (m.auth && typeof authOnStart === 'function') { authOnStart(m); return; }
        LIVE.mode = 'lockstep'; LIVE.status = 'playing'; LIVE.players = m.players; LIVE.infos = m.infos; LIVE.cfg = m.cfg; LIVE.loading = true; LIVE.buffered = []; LIVE.log = []; LIVE.stops = {}; LIVE.seqSeen = new Set(); LIVE.nextSeq = 0; LIVE.desyncs = 0; if (typeof liveDockUpdate === 'function') liveDockUpdate(); liveBegin().catch(e => { console.error(e); toast('Could not start: ' + e.message); }); return;
    }
    else if (m.t === 'undoask' && typeof authOnUndoAsk === 'function') authOnUndoAsk(m);
    else if (m.t === 'undowait') toast('Asked the other player to allow your take back…');
    else if (m.t === 'undono') toast(`${(G && G.players[m.by] || {}).name || 'The other player'} said no to the take back.`);
    else if (m.t === 'over') {
        LIVE.status = 'over';
        if (typeof authIsOn === 'function' && authIsOn() && typeof authOnOver === 'function') { authOnOver(m.result); return; }
        return;
    }
    else if (m.t === 'rematch') {
        LIVE.on = false; LIVE.status = 'lobby'; LIVE.loading = false; LIVE.mode = ''; LIVE.taken = new Set(); LIVE.paused = null;
        if (Array.isArray(m.players)) LIVE.players = m.players;
        if (Array.isArray(m.infos)) LIVE.infos = m.infos;
        if (typeof AUTH_CLIENT !== 'undefined') { AUTH_CLIENT.overShown = false; AUTH_CLIENT.promptOpen = false; AUTH_CLIENT.firstSnap = true; AUTH_CLIENT.logN = undefined; AUTH_CLIENT.lastPassKey = ''; }
        const gEl = typeof $ === 'function' ? $('game') : document.getElementById('game');
        if (gEl) gEl.classList.add('hidden');
        document.body.style.overflow = '';
        if (typeof closeModal === 'function') closeModal();
        if (typeof liveDockUpdate === 'function') liveDockUpdate();
        if (typeof liveRenderLobby === 'function') liveRenderLobby();
        if (typeof toast === 'function') toast('🔄 Back in the lobby — ready for a rematch!');
        return;
    }
    else if (m.t === 'dec') { liveOnDec(m); return; }
    else if (m.t === 'error') { if (LIVE.loading && typeof closeModal === 'function') { LIVE.loading = false; LIVE.status = 'lobby'; if (LIVE.mode === 'auth') { LIVE.on = false; LIVE.mode = null; } closeModal(); if (typeof liveRenderLobby === 'function') liveRenderLobby(); } LIVE.pendingActCid = null; if (LIVE.outbox.length && /computer|started|too long/.test(String(m.error || ''))) LIVE.outbox.shift(); toast(m.error); }
    if (!LIVE.on && !LIVE.loading) liveRenderLobby();
}
// A decision arrives (numbered by the room). Decisions that came while this browser was still loading are held and fed in order once the game exists.
function liveOnDec(m) {
    if (m.cid) {
        const oi = LIVE.outbox.findIndex(x => x.cid === m.cid);
        if (oi >= 0) LIVE.outbox.splice(oi, 1);
        if (LIVE.pendingActCid === m.cid) LIVE.pendingActCid = null;
    }
    if (m.seq !== undefined) {
        if (LIVE.seqSeen.has(m.seq)) return;
        // A decision arrived with a number past the one expected: one went missing on the way. Do not feed it (the order matters); reconnect and ask for everything from the one expected.
        if (m.seq > LIVE.nextSeq && !LIVE.loading && !LIVE.resume && LIVE.on && !(typeof authIsOn === 'function' && authIsOn())) { console.warn(`live: expected decision ${LIVE.nextSeq}, got ${m.seq}: asking the room again`); if (typeof liveDead === 'function') liveDead('a decision went missing'); return; }
        LIVE.seqSeen.add(m.seq); LIVE.nextSeq = Math.max(LIVE.nextSeq, m.seq + 1);
    }
    LIVE.log.push(m);
    if (m.d && (m.d.k === 'ur' || m.d.k === 'ua') && !LIVE.loading && typeof liveOnUndoMsg === 'function') { liveOnUndoMsg(m); return; }
    if (m.d && (m.d.k === 'dl' || (m.d.k === 'da' && !m.d.yes)) && typeof liveOnDealMsg === 'function') { if (!LIVE.loading) liveOnDealMsg(m); return; }
    if (m.d && m.d.k === 'da' && m.d.yes && typeof liveOnDealMsg === 'function' && !LIVE.loading) liveOnDealMsg(m);
    if (LIVE.loading) { LIVE.buffered.push(m); return; }
    liveFeed(m, false);
}
// Puts one decision where the game will find it: every seat's actions, mana switches, concedes, takeovers and reclaims run in exact server seq order.
// Prompt answers still skip our own echo (the prompt already returned locally to the awaiting engine coroutine).
function liveFeed(m, replay) {
    const d = m.d || {};
    if (d.k === 'p') {
        if (m.from === LIVE.seat && !replay) return;
        LIVE.answers.set(d.n, d.v);
        if (d.fn) LIVE.answerFns.set(d.n, d.fn);
        const w = LIVE.waiters.get(d.n); if (w) { LIVE.waiters.delete(d.n); w(d.v); }
        return;
    }
    if (typeof authIsOn === 'function' && authIsOn()) return; // the server owns the game: it carries these out itself, this browser only shows what comes back
    if (d.k === 'da' && d.yes) { LIVE.queue.push(m); if (!replay) liveDrive(); return; } // an accepted deal: made at the same point everywhere (16l-live-extras.js)
    if (d.k === 'sp') { LIVE.queue.push(m); if (!replay) liveDrive(); return; } // a stops change: carried out at the same point everywhere (16l-live-extras.js)
    if (d.k === 'c') { if (replay) { LIVE.queue.push(m); return; } liveConcedeApply(d.s !== undefined ? d.s : m.from); return; }
    if (d.k === 'talk' || d.k === 't' || d.k === 'r' || d.k === 'm' || d.k === 'a') { LIVE.queue.push(m); if (!replay) liveDrive(); return; }
}
function liveAnswer(n) {
    if (LIVE.answers.has(n)) return Promise.resolve(LIVE.answers.get(n));
    return new Promise(res => LIVE.waiters.set(n, res));
}

// ---- Starting the game on both browsers
async function liveBegin(opts = {}) {
    const infos = [...LIVE.infos].sort((a, b) => a.seat - b.seat);
    const decks = infos.map(x => x.info && x.info.deck);
    const botDecks = (LIVE.cfg && LIVE.cfg.bots) || [];
    if (decks.length < 2 || decks.some(d => !d)) throw new Error('Live play needs at least two players with a deck each.');
    if (decks.length + botDecks.length > 4) throw new Error('A table holds four players at most.');
    const seed = LIVE.cfg && Number.isFinite(LIVE.cfg.seed) ? LIVE.cfg.seed : 1;
    showModal('<h2>Shuffling up...</h2><p class="loading">Loading the decks from live card data...</p>');
    const gameIds = [...decks, ...botDecks].flatMap(d => [...Object.keys(d.cards), d.commander, d.commander2]).filter(Boolean);
    // A new game takes every card's text fresh from Scryfall (the shared cache keeps everybody on the same copy for hours), so two browsers never read a card differently because one saved an older version.
    if (opts.preload || typeof liveFreshCards !== 'function') await cardsByIds(gameIds); else await liveFreshCards(gameIds);
    LIVE.cardsHash = typeof liveCardsHash === 'function' ? liveCardsHash(gameIds) : '';
    await loadBasics();
    const pod = decks.length + botDecks.length > 2;
    const fmt = [...decks, ...botDecks].every(d => d.format === 'commander') ? 'commander' : 'casual';
    if (pod && fmt !== 'commander' && !(LIVE.cfg && LIVE.cfg.format === 'casual')) throw new Error('Tables of three or four play Commander: every deck must be a Commander deck.');
    const entries = decks.map(deckToEntries), bots = botDecks.map(d => ({ ...deckToEntries(d), aiStyle: d.aiStyle || undefined, theme: d.theme || undefined, aiLevel: d.aiLevel || undefined }));
    [...entries, ...bots].forEach(e => { e.format = fmt; if (fmt !== 'commander') { e.commander = null; e.commander2 = null; } });
    closeModal();
    liveInstall();
    LIVE.nPrompt = 0; LIVE.answers.clear(); LIVE.answerFns.clear(); LIVE.waiters.clear(); LIVE.queue = []; LIVE.pend.clear(); LIVE.pendTake.clear(); LIVE.taken = new Set(); LIVE.sigPrev = ''; LIVE.stableN = 0; LIVE.outbox = []; LIVE.cidSeq = 0; LIVE.pendingActCid = null; LIVE.autoPassTurn = null; LIVE.waitSeat = -1; LIVE.waitSince = 0; liveStartWaitClock();
    GAME_RNG = liveRng(seed);
    LIVE.mana = ['auto', 'auto', 'auto', 'auto']; manaMode = 'auto'; // everyone starts on auto-pay; the switch changes only your own seat, for everyone
    if (typeof applyManaMode === 'function') applyManaMode();
    LIVE.on = true;
    if (opts.preload) opts.preload(); // a rebuilt game: the stored decisions go in before the game starts
    else { LIVE.loading = false; LIVE.buffered.splice(0).forEach(m => liveFeed(m, false)); }
    if (typeof showView === 'function') { try { showView('play'); } catch (e) { /* the game table opens over everything */ } }
    if (!opts.preload && LIVE.cardsHash && typeof liveSyncSend === 'function') liveSyncSend(0, { h: LIVE.cardsHash, parts: { cards: LIVE.cardsHash } }); // the card text is compared before the first turn
    const np = newGame(entries[0], entries[1], { accounts: LIVE.players.map(p => p.name), live: true, decks: entries, bots });
    if (opts.drive) { np.catch(e => console.error('live: newGame failed', e)); await opts.drive(np); } else await np;
}
function liveLeave() { if (typeof voiceLeave === 'function') voiceLeave(''); LIVE.leaving = true; LIVE.on = false; LIVE.viewer = false; LIVE.isPublic = false; LIVE.mode = ''; LIVE.status = ''; LIVE.loading = false; LIVE.resume = null; LIVE.joined = false; LIVE.reconnecting = false; LIVE.code = ''; LIVE.token = ''; LIVE.seat = 0; LIVE.players = []; LIVE.infos = []; LIVE.cfg = null; LIVE.taken = new Set(); LIVE.outbox = []; LIVE.pendingActCid = null; LIVE.autoPassTurn = null; LIVE.paused = null; LIVE.waitSeat = -1; LIVE.waitSince = 0; if (LIVE.waitTimer) { clearInterval(LIVE.waitTimer); LIVE.waitTimer = null; } const sb = document.getElementById('liveWatchBar'); if (sb) sb.remove(); if (typeof AUTH_CLIENT !== 'undefined') { AUTH_CLIENT.promptOpen = false; AUTH_CLIENT.overShown = false; } GAME_RNG = null; if (typeof liveLinkSet === 'function') liveLinkSet('off'); if (typeof liveChatReset === 'function') liveChatReset(); try { manaMode = store.get('manaMode', 'manual'); if (typeof applyManaMode === 'function') applyManaMode(); } catch (e) { /* no game page yet */ } try { if (LIVE.ws) LIVE.ws.close(); } catch (e) { /* already closed */ } LIVE.ws = null; }

// ---- Wrapping the game's own functions (once)
function liveWrap(name, make) {
    const f = window[name];
    if (typeof f !== 'function' || f.__live) return false;
    const g = make(f); g.__live = true; window[name] = g;
    return true;
}
const liveIsLive = () => LIVE.on && G && G.hotseat && G.hotseat.live;
const liveIsUserEvent = () => LIVE.forceUser || !!(window.event && /^(click|pointerup|mouseup|keydown|keyup|touchend)$/.test(window.event.type));
// Prompts: [first argument is the player to ask]. def = what the computer answers for a seat it has just taken over while that seat's question was open.
const LIVE_PROMPTS = {
    askYes: { enc: r => !!r, dec: v => !!v, def: () => false },
    askNumber: { enc: r => (r === undefined ? null : r), dec: v => v, def: () => null },
    askMode: { enc: r => r, dec: v => v, def: () => 0 },
    pickMode: { enc: r => r, dec: v => v, def: () => 0 },
    pickModes: { enc: r => (r === undefined ? null : r), dec: v => v, def: () => null },
    pickScry: { enc: r => r, dec: v => v, def: a => (a[1] || []).map(() => true) },
    // Added 2026-12-10 after replaying the first online games: these also put a panel in front of a person, but were not carried, so the other player's browser opened the same panel
    // (Turnabout's and Queen's Diamond's choices were shown to both players, and the two browsers could answer differently)
    pickWord: { v2: true, enc: (r, a) => a[2].indexOf(r), dec: (v, a) => a[2][v], def: a => a[2][0] },
    pickPlayers: { v2: true, enc: r => (r || []).map(x => x.i), dec: (v, a) => a[2].filter(x => (v || []).includes(x.i)), def: a => a[2].filter(x => (a[3] || []).includes(x.i)) },
    askName: { v2: true, enc: r => (r === undefined ? null : r), dec: v => v, def: a => (a[2] && a[2].def !== undefined ? a[2].def : null) },
    pickDiscardMany: { v2: true, enc: (r, a) => (r || []).map(o => a[0].hand.indexOf(o)), dec: (v, a) => (v || []).map(i => a[0].hand[i]).filter(Boolean), def: a => a[0].hand.slice().sort((x, y) => (y.card.cmc || 0) - (x.card.cmc || 0)).slice(0, a[1]) },
    pickCard: { skip: a => !a[1] || !a[1].length, enc: (r, a) => (r ? a[1].indexOf(r) : -1), dec: (v, a) => a[1][v] || null, def: a => (a[3] && a[3].required ? a[1][0] : null) }
};
function liveTargetList(a) { const [P, e, source, , exclude = []] = a; return validTargets(P, e, source).filter(v => !exclude.some(x => sameTarget(x, v))); }
// A question that belongs to another seat: wait for their answer (or, if the computer takes the seat meanwhile, for its stand-in answer)
function liveWait(n, seat, def, fn) {
    LIVE.pend.set(n, { seat, def });
    return liveAnswer(n).then(v => {
        LIVE.pend.delete(n);
        const gotFn = LIVE.answerFns.get(n);
        if (fn && gotFn && gotFn !== fn) {
            console.error(`live: prompt mismatch on #${n} (expected ${fn}, got ${gotFn})`);
            if (!LIVE.fast && !LIVE.viewer) {
                liveSend({ t: 'stuck', reason: `prompt mismatch #${n}: expected ${fn}, got ${gotFn}` });
                toast('Sync mismatch detected on a prompt — reloading to resync.');
            }
        }
        return v;
    });
}
// Should this seat's question be answered from the stored decisions instead of asked? (a rebuilt game: the answer is in the list, or the computer has this seat)
const liveFromLog = (P, n) => LIVE.answers.has(n) || (LIVE.replaying && LIVE.logTakes.has(P.i));
function liveWrapPrompt(name, spec) {
    liveWrap(name, f => function (...a) {
        const P = a[0];
        if (!liveIsLive() || !P || P.isAI || (spec.skip && spec.skip(a)) || (spec.v2 && !(LIVE.cfg && LIVE.cfg.pv >= 2)) || (spec.pv && !(LIVE.cfg && LIVE.cfg.pv >= spec.pv))) return f.apply(this, a); // v2 prompts: games started before they were carried (no pv in the setup) never recorded an answer for them
        const n = LIVE.nPrompt++;
        if (P.i === LIVE.seat && !LIVE.viewer && !liveFromLog(P, n)) {
            G.view = P.i; // so the game's own hot-seat check lets its panel open instead of asking to "pass the device"
            return Promise.resolve(f.apply(this, a)).then(r => { liveSendDec({ k: 'p', n, fn: name, v: spec.enc(r, a) }); return r; });
        }
        return liveWait(n, P.i, () => spec.enc(spec.def(a), a), name).then(v => spec.dec(v, a));
    });
}
// Actions (toggleAutoPass is local-only so players can toggle it at any time, even on other players' turns)
const LIVE_ACTS = ['humanPlayLand', 'humanCast', 'humanCastBack', 'humanCastAlt', 'humanCastAs', 'humanCastEvoke', 'humanCastOverload', 'humanActivate', 'humanEquip', 'humanSuspend', 'humanPlot', 'humanNinjutsu', 'humanForetell', 'humanTurnUp',
    'humanCycle', 'humanLandcycle', 'humanWebSling', 'tapAllLands',
    'goToCombat', 'cancelAttack', 'throughCombat', 'dealDamage', 'endMyTurn', 'passPriority', 'confirmAttack', 'confirmBlocks',
    'tapForMana', 'autoPayRest', 'cancelPay']; // the last three are the payment step: each tap is a decision the other browser repeats
const LIVE_PAYLOAD = {
    confirmAttack: () => ({ sel: G.mode && G.mode.sel ? [...G.mode.sel] : [] }),
    confirmBlocks: () => ({ blocks: JSON.parse(JSON.stringify(G.blocks || {})) })
};
const LIVE_PAY_ACTS = new Set(['autoPayRest', 'cancelPay']);
const LIVE_TURN_ACTS = new Set(['endMyTurn', 'goToCombat', 'throughCombat', 'dealDamage']);
// Run fn as the player at `seat` until its promise settles (an action goes on awaiting after the call returns): seatNow() answers with that seat meanwhile
function liveAs(seat, fn) {
    const prev = LIVE.actor; LIVE.actor = seat; let r;
    try { r = fn(); } catch (e) { LIVE.actor = prev; throw e; }
    if (r && typeof r.finally === 'function') return r.finally(() => { if (LIVE.actor === seat) LIVE.actor = prev; });
    LIVE.actor = prev; return r;
}
function liveWrapAct(name) {
    liveWrap(name, f => function (...a) {
        if (!liveIsLive() || LIVE.inAct) return f.apply(this, a);
        if (LIVE.viewer) { if (liveIsUserEvent()) toast('You are watching a replay.'); return; }
        if (!liveIsUserEvent()) return f.apply(this, a);
        // Mirror liveStep()'s preconditions before broadcasting: a double-tap while G.busy is true (or in the wrong mode) is a no-op locally,
        // so broadcasting it would leave a phantom decision at the head of LIVE.queue that deadlocks replay/catch-up.
        const dec = liveDecider();
        if (dec !== LIVE.seat) { toast(dec === null ? 'Wait for the current action to finish.' : `Waiting for ${G.players[dec].name}...`); return; }
        if (LIVE_PAY_ACTS.has(name) && !(G.mode && G.mode.type === 'pay' && G.mode.who === LIVE.seat)) return;
        if (name === 'passPriority' && !(G.mode && G.mode.type === 'respond')) return;
        if (name === 'confirmBlocks' && !(G.mode && G.mode.type === 'block')) return;
        if ((name === 'confirmAttack' || name === 'cancelAttack') && !(G.mode && G.mode.type === 'attack')) return;
        if (LIVE_TURN_ACTS.has(name) && G.mode && G.mode.type !== 'attack') { toast('Finish what you\'re choosing first.'); return; }
        const cleanArgs = a.filter(x => x === null || ['number', 'string', 'boolean'].includes(typeof x));
        // In pv:6 manual mana mode, tapping a multi-color source without an explicit color must open pickManaColor locally so the chosen color is sent to the server
        if (name === 'tapForMana' && cleanArgs.length < 2 && typeof authIsOn === 'function' && authIsOn() && typeof findObj === 'function' && typeof pickManaColor === 'function') {
            const o = findObj(cleanArgs[0]);
            const cols = o && typeof manaColorsOf === 'function' ? manaColorsOf(o) : [];
            if (o && cols && cols.length > 1) { pickManaColor(o, cols); return; }
        }
        const extra = LIVE_PAYLOAD[name] ? LIVE_PAYLOAD[name]() : {};
        if (typeof authIsOn === 'function' && authIsOn()) { authSendIntent(name, cleanArgs, extra); return; }
        const payload = { k: 'a', fn: name, a: cleanArgs, s: LIVE.seat, ...extra };
        // Dedupe identical in-flight action clicks (e.g. double-tapping End Turn before the server echo arrives) without dropping distinct follow-up actions
        const sig = JSON.stringify(payload);
        if (LIVE.outbox.some(x => x.d && x.d.k === 'a' && JSON.stringify(x.d) === sig)) return;
        // Execute from the server-ordered stream (not optimistically) so half-open sockets or takeover races can never silently desync local state
        LIVE.pendingActCid = liveSendDec(payload);
    });
}
// The opening hand: keep or mulligan, then put cards on the bottom. Decisions are carried as "how many mulligans" and "which cards went to the bottom".
function liveWrapMulligan() {
    liveWrap('mulligan', f => async function (P) {
        if (!liveIsLive() || P.isAI) return f.call(this, P);
        const n = LIVE.nPrompt++;
        if (P.i === LIVE.seat && !LIVE.viewer && !liveFromLog(P, n)) {
            G.view = P.i;
            await f.call(this, P);
            const k = mullBottom(P);
            liveSendDec({ k: 'p', n, fn: 'mulligan', v: { mulls: P.mulligans, bottom: k ? P.library.slice(0, k).map(o => o.uid) : [] } });
            return;
        }
        const rec = await liveWait(n, P.i, () => ({ mulls: 0, bottom: [] }), 'mulligan');
        for (let i = 0; i < rec.mulls; i++) { P.mulligans++; P.library.push(...P.hand.splice(0)); shuffle(P.library); drawCards(P, 7, true); }
        const set = new Set(rec.bottom);
        if (set.size) { P.hand.filter(o => set.has(o.uid)).forEach(o => { pull(P.hand, o); P.library.unshift(o); }); log(`${P.name} mulligans to ${P.hand.length}.`); }
    });
}
function liveInstall() {
    if (LIVE.installed) return;
    LIVE.installed = true;
    // Nobody passes a device in live play: whoever must decide becomes G.view at once; the table is drawn from this browser's own seat.
    liveWrap('handTo', f => function (P) { if (!liveIsLive()) return f.call(this, P); if (!LIVE.rendering) G.view = P.i; return Promise.resolve(); });
    liveWrap('renderGame', f => function (...a) {
        if (LIVE.fast) return; // a game being rebuilt is drawn once at the end
        if (!liveIsLive() || LIVE.rendering) return f.apply(this, a);
        let lv = G.view;
        const d = typeof decider === 'function' ? decider() : null;
        if (d !== null && d !== undefined) lv = d;
        const actor0 = LIVE.actor; LIVE.actor = null; // the table is always drawn for this browser's own seat: while another seat's action runs, seatNow() would return that seat and show THEIR hand (owner's report 2026-12-12)
        LIVE.rendering = true; G.view = LIVE.seat;
        // A choice that belongs to another seat (their attack, their blockers, their target) is drawn as "waiting", not as a choice to make: before this the opponent's attack
        // showed me the attack buttons and glowing creatures, and every press said "waiting for ..." (owner's report 2026-12-10)
        const mode = G.mode, owner = mode ? (mode.who !== undefined ? mode.who : (mode.type === 'attack' ? G.active : undefined)) : undefined;
        const mask = !LIVE.viewer && mode && owner !== undefined && owner !== LIVE.seat;
        if (mask) G.mode = null;
        const prevAP = G.autoPassTurn;
        if (!LIVE.viewer && LIVE.autoPassTurn === G.turn) G.autoPassTurn = G.turn;
        try { return f.apply(this, a); } finally { G.autoPassTurn = prevAP; if (mask && G.mode === null) G.mode = mode; LIVE.rendering = false; G.view = lv; LIVE.actor = actor0; liveCheckAutoPass(); liveTrackWait(); if (LIVE.queue.length && !LIVE.driving && !LIVE.fast) liveDrive(); }
    });
    // Local-only Auto-Pass: toggle at any time (even during another player's turn); when priority reaches this seat, it auto-sends passPriority
    liveWrap('toggleAutoPass', f => function () {
        if (!liveIsLive()) return f.call(this);
        if (LIVE.viewer) return;
        LIVE.autoPassTurn = LIVE.autoPassTurn === G.turn ? null : G.turn;
        toast(LIVE.autoPassTurn === G.turn ? 'Auto-pass is ON for this turn.' : 'Auto-pass is OFF.');
        if (typeof renderGame === 'function') renderGame();
    });
    // Paying mana: the switch changes your own seat only via the server-ordered stream so both browsers stay strictly ordered
    liveWrap('setManaMode', f => function (v) {
        if (!liveIsLive() || LIVE.viewer) return f.call(this, v);
        const mode = v === 'manual' ? 'manual' : 'auto';
        if (typeof authIsOn === 'function' && authIsOn()) { LIVE.mana[LIVE.seat] = mode; manaMode = mode; authSendIntent('setManaMode', [], { v: mode }); if (typeof applyManaMode === 'function') applyManaMode(); return; }
        liveSendDec({ k: 'm', v: mode });
    });
    // While the other player is paying, none of your own permanents glow as payable
    liveWrap('helpsPay', f => function (P, o) { if (liveIsLive() && G.mode && G.mode.type === 'pay' && G.mode.who !== LIVE.seat) return false; return f.call(this, P, o); });
    // Concede: asks first, then reaches both browsers at once (it can happen on anybody's turn, so it does not wait for a decision point)
    liveWrap('concede', f => function () { if (!liveIsLive()) return f.call(this); liveConcedePrompt(); });
    // The "..." menu on your own bar (desktop) offers Concede in live games too (the stock menu only does for the one-device "You" seat)
    liveWrap('barMenu', f => function (i) {
        if (!liveIsLive() || i !== LIVE.seat) return f.call(this, i);
        menuSheet(esc(G.players[i].name), `<div class="menu-list"><button class="btn" onclick="closeSheet(); playerSheet(${i})">🧮 Life, poison, energy and experience</button><button class="btn danger" onclick="closeSheet(); concede()">🏳️ Concede</button></div>`);
    });
    // When the game ends, tell the room: it saves the whole game (decks, seed, decisions) to the hub, with names replaced by seat numbers
    liveWrap('endGame', f => function (winner, reason) { const r = f.apply(this, arguments); if (liveIsLive() && !LIVE.fast && !LIVE.viewer) { const res = { winner: winner === undefined ? null : winner, reason: String(reason || ''), turns: G.turn }; liveSend({ t: 'over', result: res }); if (typeof liveSaveRecent === 'function') liveSaveRecent(res); } return r; });
    liveWrap('choosePodTargets', f => function (sel, foesList, pws) {
        if (!liveIsLive()) return f.apply(this, arguments);
        const P = me(), n = LIVE.nPrompt++;
        if (P.i === LIVE.seat && !LIVE.viewer && !liveFromLog(P, n)) return Promise.resolve(f.apply(this, arguments)).then(ok => { liveSendDec({ k: 'p', n, fn: 'choosePodTargets', v: { ok: !!ok, t: sel.map(o => [o.uid, o.atkTo === undefined ? null : o.atkTo, o.attackPW === undefined ? null : o.attackPW]) } }); return ok; });
        return liveWait(n, P.i, () => ({ ok: false, t: [] }), 'choosePodTargets').then(v => { (v.t || []).forEach(([uid, to, pw]) => { const o = onBf(uid); if (!o) return; if (to === null) delete o.atkTo; else o.atkTo = to; if (pw === null) delete o.attackPW; else o.attackPW = pw; }); return !!v.ok; });
    });
    // The attack-target dialog of a two-player game with a planeswalker or a battle on the table (added 2026-12-10, protocol 3): the attacker chooses, the other browser waits for the answer
    liveWrap('chooseAttackTargets', f => function (sel, pws) {
        if (!liveIsLive() || !(LIVE.cfg && LIVE.cfg.pv >= 3)) return f.apply(this, arguments);
        const P = me(), n = LIVE.nPrompt++;
        if (P.i === LIVE.seat && !LIVE.viewer && !liveFromLog(P, n)) return Promise.resolve(f.apply(this, arguments)).then(ok => { liveSendDec({ k: 'p', n, fn: 'chooseAttackTargets', v: { ok: !!ok, t: sel.map(o => [o.uid, o.attackPW === undefined ? null : o.attackPW]) } }); return ok; });
        return liveWait(n, P.i, () => ({ ok: false, t: [] }), 'chooseAttackTargets').then(v => { (v.t || []).forEach(([uid, pw]) => { const o = onBf(uid); if (!o) return; if (pw === null) delete o.attackPW; else o.attackPW = pw; }); return !!v.ok; });
    });
    // At the start of every turn each browser tells the room a fingerprint of its game; the room compares them (16h-live-chat.js). Every 5 turns, seat 0 saves a compact checkpoint once main1 is idle for fast reconnects (16f-replay.js).
    liveWrap('beginTurn', f => function (...a) {
        try { if (liveIsLive() && !LIVE.fast && !LIVE.viewer && G && !G.over && typeof liveSyncTurn === 'function') liveSyncTurn(); } catch (e) { console.warn('live: could not report the turn', e); }
        const r = f.apply(this, a);
        if (liveIsLive() && !LIVE.fast && !LIVE.viewer && typeof liveMaybeSaveCkpt === 'function') Promise.resolve(r).then(() => { try { liveMaybeSaveCkpt(); } catch (e) { /* checkpoint is optional */ } });
        return r;
    });
    liveWrapMulligan();
    Object.entries(LIVE_PROMPTS).forEach(([n, s]) => liveWrapPrompt(n, s));
    liveWrapPrompt('chooseTarget', { skip: a => !a[0] || !liveTargetList(a).length, enc: (r, a) => (r ? liveTargetList(a).findIndex(v => sameTarget(v, r)) : -1), dec: (v, a) => liveTargetList(a)[v] || null, def: a => (a[3] ? null : liveTargetList(a)[0] || null) });
    LIVE_ACTS.forEach(liveWrapAct);
}

// ---- Concede
function liveConcedePrompt() {
    if (!liveIsLive() || G.over || LIVE.viewer) return;
    menuSheet('🏳️ Concede?', `<p class="note">${G.players.length > 2 ? 'Leave this game? The others play on without you.' : `Concede the game to ${esc(G.players[1 - LIVE.seat].name)}? This ends it for both of you.`}</p><div class="menu-list"><button class="btn danger" onclick="closeSheet(); liveConcedeSend()">🏳️ Yes, concede</button><button class="btn" onclick="closeSheet()">Keep playing</button></div>`);
}
function toggleFullControl() {
    LIVE.fullControl = !LIVE.fullControl;
    toast(LIVE.fullControl ? 'Full Control ON — always stops for your priority.' : 'Full Control OFF — smart auto-pass when you have no instant-speed plays.');
    if (typeof renderGame === 'function') renderGame();
}
function liveCanSmartPass() {
    if (LIVE.autoPassTurn === G.turn) return true;
    if (LIVE.fullControl) return false;
    const P = G && G.players && G.players[LIVE.seat];
    return !!P && !P.isAI && typeof instantOptions === 'function' && !instantOptions(P);
}
function liveCheckAutoPass() {
    if (!liveIsLive() || LIVE.viewer || LIVE.fast || LIVE.inAct || LIVE.pendingActCid) return;
    if (G.mode && G.mode.type === 'respond' && liveDecider() === LIVE.seat && liveCanSmartPass()) {
        setTimeout(() => {
            if (!liveIsLive() || LIVE.viewer || LIVE.fast || LIVE.inAct || LIVE.pendingActCid) return;
            if (G.mode && G.mode.type === 'respond' && liveDecider() === LIVE.seat && liveCanSmartPass()) liveDo('passPriority');
        }, 0);
    }
}
function livePauseToggle() {
    if (!liveIsLive() || LIVE.viewer) return;
    liveSend({ t: 'pause', on: !LIVE.paused });
}
function liveTrackWait() {
    if (!liveIsLive() || LIVE.fast || G.over) { LIVE.waitSeat = -1; LIVE.waitSince = 0; return; }
    const dec = liveDecider();
    if (dec === null || dec === undefined || dec === LIVE.seat || !G.players[dec] || G.players[dec].isAI) {
        if (LIVE.waitSeat !== -1) { LIVE.waitSeat = -1; LIVE.waitSince = 0; liveSeatBanner(); }
        return;
    }
    if (LIVE.waitSeat !== dec) { LIVE.waitSeat = dec; LIVE.waitSince = Date.now(); liveSeatBanner(); }
}
function liveStartWaitClock() {
    if (LIVE.waitTimer) clearInterval(LIVE.waitTimer);
    LIVE.waitTimer = setInterval(() => {
        if (!LIVE.on || !G || G.over) return;
        liveTrackWait();
        if (LIVE.waitSeat >= 0 && Date.now() - LIVE.waitSince >= 15000) liveSeatBanner();
    }, 1000);
}
function liveConcedeSend() {
    if (!liveIsLive() || G.over || LIVE.viewer) return;
    if (typeof authIsOn === 'function' && authIsOn()) { authSendIntent('concede', []); return; }
    liveSendDec({ k: 'c', s: LIVE.seat });
}
function liveConcedeApply(seat) {
    if (!G || G.over || !G.players[seat]) return;
    log(`${G.players[seat].name} concedes.`);
    if (G.players.length > 2) { eliminate(G.players[seat], `${G.players[seat].name} conceded.`); if (typeof settle === 'function') settle(); renderGame(); return; } // a pod goes on without them
    endGame(1 - seat, `${G.players[seat].name} conceded.`);
}

// ---- Running the other player's actions here, when this game has reached the same point
function liveDecider() { return typeof decider === 'function' ? decider() : null; }
// A cheap fingerprint of "has anything moved"; the same twice in a row means the game is standing still, waiting for somebody
function liveSig() { return G ? [G.turn, G.phase, G.log ? G.log.length : 0, G.stack ? G.stack.length : 0, G.mode ? G.mode.type : '', LIVE.nPrompt, G.busy ? 1 : 0].join('|') : ''; }
function liveSample() { const s = liveSig(); if (s === LIVE.sigPrev) LIVE.stableN++; else { LIVE.sigPrev = s; LIVE.stableN = 0; } }
// The game is waiting for a person (a turn, a choice, an answer) and nothing else is going on
const liveHumanWait = () => LIVE.stableN >= 1 && (liveDecider() !== null || LIVE.pend.size > 0);
// Tries to carry out the first waiting decision; true if it did
function liveStep() {
    const m = LIVE.queue[0];
    if (!m || !G || G.over) return false;
    const d = m.d;
    if (d.k === 'm') { LIVE.queue.shift(); LIVE.mana[m.from] = d.v === 'manual' ? 'manual' : 'auto'; if (m.from === LIVE.seat) { manaMode = LIVE.mana[LIVE.seat]; if (typeof applyManaMode === 'function') applyManaMode(); if (typeof renderGame === 'function') renderGame(); } return true; }
    if (d.k === 'c') { LIVE.queue.shift(); liveConcedeApply(d.s !== undefined ? d.s : m.from); return true; }
    if (d.k === 't') { if (!liveHumanWait()) return false; LIVE.queue.shift(); liveTakeApply(d.seat); return true; }
    if (d.k === 'r') { if (!liveHumanWait()) return false; LIVE.queue.shift(); liveReclaimApply(d.seat); return true; }
    if (d.k === 'da') { if (!liveHumanWait()) return false; LIVE.queue.shift(); liveDealApply(d, m.from); return true; }
    if (d.k === 'sp') { if (!liveHumanWait()) return false; LIVE.queue.shift(); liveStopsApply(d, m.from); return true; }
    if (d.k === 'talk') { if (!liveHumanWait()) return false; LIVE.queue.shift(); if (typeof bcApplyLive === 'function') bcApplyLive(d, m.from); return true; } // the same point as a takeover: the first time the game stands waiting for a person
    const paying = ['tapForMana', 'autoPayRest', 'cancelPay'].includes(d.fn); // these only make sense inside that seat's payment step
    if (liveDecider() === d.s && !LIVE.inAct && (!paying || (G.mode && G.mode.type === 'pay' && G.mode.who === d.s))) { LIVE.queue.shift(); liveRunAct(m); return true; }
    return false;
}
function liveDrive() {
    if (LIVE.driving) return;
    LIVE.driving = true;
    const tick = () => {
        if (!LIVE.on || !G || G.over || LIVE.fast) { LIVE.driving = false; return; }
        if (!LIVE.queue.length) { LIVE.driving = false; return; }
        liveSample();
        liveStep();
        setTimeout(tick, 30);
    };
    tick();
}
// ---- A seat the computer plays (2026-12-10). The server writes { k:'t', seat } into the ordered decisions once a seat has been away for 5 minutes. Every browser
// carries it out at the same point (the first time the game stands waiting for a person after everything before it): the seat becomes a computer player, and whatever
// that seat was being asked right then is answered or skipped for it (the questions get plain stand-in answers, a block step blocks nothing, the turn ends).
function liveTakeApply(seat) {
    const P = G && G.players[seat];
    if (!P || P.isAI || G.over) return;
    LIVE.taken.add(seat);
    const waits = [...LIVE.pend.entries()].filter(([, w]) => w.seat === seat);
    P.isAI = true; P.aiLevel = P.aiLevel || 'normal';
    log(`${P.name} is away: the computer plays this seat now.`);
    waits.forEach(([n, w]) => { const v = w.def(); LIVE.answers.set(n, v); const r = LIVE.waiters.get(n); if (r) { LIVE.waiters.delete(n); r(v); } });
    if (!waits.length && liveDecider() === seat) liveKickSeat(P);
    liveSeatBanner();
    if (!LIVE.fast && typeof renderGame === 'function') renderGame();
}
function liveKickSeat(P) {
    const keep = G.view;
    LIVE.inAct = true; G.view = P.i;
    try {
        const m = G.mode;
        // run as the taken seat: since the fixed-seat change seatNow() is this browser's own seat unless LIVE.actor says otherwise. Only for the call itself:
        // each of these reads the acting seat on its first line, and keeping it longer would leak into the next player's turn
        const prevActor = LIVE.actor; LIVE.actor = P.i; let r;
        try {
            if (m && m.type === 'block') r = confirmBlocks();
            else if (m && m.type === 'respond') r = passPriority();
            else if (m && m.type === 'target') { if (m.cancelable) r = cancelTarget(); else if (m.valid && m.valid.length) r = pickTarget(m.valid[0]); }
            else if (m && m.type === 'pay') r = cancelPay();
            else r = endMyTurn();
        } finally { LIVE.actor = prevActor; }
        if (r && typeof r.catch === 'function') r.catch(e => console.warn('live: could not skip the turn of the seat the computer took', e));
    } catch (e) { console.warn('live: could not skip the turn of the seat the computer took', e); }
    finally { LIVE.inAct = false; if (!LIVE.fast) G.view = keep; }
}
function liveReclaimApply(seat) {
    const P = G && G.players[seat];
    if (!P || G.over) return;
    LIVE.taken.delete(seat);
    P.isAI = false;
    log(`${P.name} is back and takes control of their seat again.`);
    liveSeatBanner();
    if (!LIVE.fast && typeof renderGame === 'function') renderGame();
}
function liveReclaimClick() {
    if (!liveIsLive() || LIVE.viewer || !LIVE.taken.has(LIVE.seat)) return;
    liveSend({ t: 'reclaim' });
    toast('Reclaiming your seat...');
}
function liveSeatBanner() {
    let el = document.getElementById('liveSeatBanner');
    const mine = LIVE.on && G && LIVE.taken.has(LIVE.seat);
    const paused = LIVE.on && G && !G.over && LIVE.paused;
    const away = LIVE.on && G && !mine && !paused ? (LIVE.players || []).filter(p => p.seat !== LIVE.seat && p.connected === false && G.players[p.seat] && !G.players[p.seat].isAI && !G.over) : [];
    const waitSec = LIVE.on && G && !G.over && !mine && !paused && !away.length && LIVE.waitSeat >= 0 && LIVE.waitSince ? Math.floor((Date.now() - LIVE.waitSince) / 1000) : 0;
    const waiting = waitSec >= 15 && G.players[LIVE.waitSeat];
    if (!mine && !paused && !away.length && !waiting) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'liveSeatBanner'; el.className = 'note'; el.style.cssText = 'position:fixed; top:6px; left:50%; transform:translateX(-50%); z-index:var(--z-toast, 100); background:var(--bg-panel-raised, #333); border:1px solid var(--border, #444); border-radius:var(--radius-md, 8px); padding:6px 12px; max-width:92vw; text-align:center;'; document.body.appendChild(el); }
    if (mine) el.innerHTML = '🤖 You were away, so the computer is playing your seat. <button class="btn small primary" style="margin-left:8px;" onclick="liveReclaimClick()">Take back my seat</button>';
    else if (paused) el.innerHTML = `⏸️ Game paused by ${esc(paused.name || 'a player')} (5-min AI takeover paused). ${!LIVE.viewer ? '<button class="btn small primary" style="margin-left:8px;" onclick="livePauseToggle()">▶ Resume</button>' : ''}`;
    else if (away.length) el.textContent = `⏳ ${away.map(p => p.name).join(', ')} ${away.length > 1 ? 'are' : 'is'} away. The computer takes the seat after 5 minutes.`;
    else el.textContent = `⏳ Waiting on ${waiting.name} · ${Math.floor(waitSec / 60)}:${String(waitSec % 60).padStart(2, '0')}`;
}
function liveRunAct(m) {
    const d = m.d;
    G.view = d.s;
    if (d.fn === 'confirmAttack' && G.mode && G.mode.type === 'attack') G.mode.sel = new Set(d.sel || []);
    if (d.fn === 'confirmBlocks' && G.mode && G.mode.type === 'block') G.blocks = d.blocks || {};
    const f = window[d.fn];
    if (typeof f !== 'function') { console.warn('live: unknown action', d.fn); return; }
    LIVE.inAct = true;
    try { const r = liveAs(d.s, () => f(...(d.a || []))); if (r && r.catch) r.catch(e => console.error('live action failed', d.fn, e)); } catch (e) { console.error('live action failed', d.fn, e); } finally { LIVE.inAct = false; }
    if (typeof renderGame === 'function') renderGame();
}
// For tests and scripts: do something as if the player clicked it
function liveDo(name, ...args) { LIVE.forceUser = true; try { return window[name](...args); } finally { LIVE.forceUser = false; } }

// ---- The lobby (AAA glass redesign, 2026-12-13)
const LIVE_SEAT_COLS = ['var(--gold)', 'var(--mana-U)', 'var(--mana-G)', 'var(--mana-R)'];
function liveInitials(name) {
    const parts = String(name || 'P').trim().split(/\s+/).filter(Boolean);
    return parts.length >= 2 ? (parts[0][0] + parts[1][0]).toUpperCase() : String(name || 'P').slice(0, 2).toUpperCase();
}
function liveCopyCode() {
    if (!LIVE.code) return;
    try { navigator.clipboard.writeText(LIVE.code); toast(`Room code ${LIVE.code} copied!`); } catch (e) { window.prompt('Room code:', LIVE.code); }
}
function liveDeckOptions() {
    const ds = ((profile && profile.decks) || []).map((d, i) => ({ d, i, isPrecon: typeof dgDeckKind === 'function' ? dgDeckKind(d) !== 'yours' : !!d.starter }));
    const tableType = (LIVE.cfg && LIVE.cfg.tableType) || LIVE.tableType || 'any';
    const precons = ds.filter(x => x.isPrecon);
    const custom = ds.filter(x => !x.isPrecon);
    const optOf = x => `<option value="${x.i}" ${String(LIVE.deckIdx) === String(x.i) ? 'selected' : ''}>${esc(x.d.name)} · ${esc(FORMATS[x.d.format].name)}</option>`;
    const preconGrp = precons.length ? `<optgroup label="📚 Your Precons &amp; Starters">${precons.map(optOf).join('')}</optgroup>` : '';
    const customGrp = custom.length ? `<optgroup label="🛠️ Your Custom Decks${tableType === 'precons' ? ' (Precons table)' : ''}">${custom.map(optOf).join('')}</optgroup>` : '';
    const verified = (typeof VERIFIED_DECKS !== 'undefined' && Array.isArray(VERIFIED_DECKS))
        ? `<optgroup label="🎲 Borrow a Ready-Made Precon">${VERIFIED_DECKS.slice(0, 12).map(v => `<option value="v:${esc(v.key)}" ${String(LIVE.deckIdx) === `v:${v.key}` ? 'selected' : ''}>${esc(v.name || v.key)} · Commander</option>`).join('')}</optgroup>`
        : '';
    return (tableType === 'precons' ? (preconGrp + verified + customGrp) : (customGrp + preconGrp + verified)) || '<option value="">No decks yet</option>';
}
function livePanel() {
    const saved = liveServer();
    const curName = (accounts && accounts.current) || 'Player';
    showModal(`<div class="live-hub">
        <div class="lh-head">
            <div><h2 style="margin:0;">🌐 Play Online</h2><p class="note" style="margin:2px 0 0;">2–4 players on any device · Commander &amp; Casual</p></div>
            <span class="lh-priv-pill">🔒 Private Server</span>
        </div>
        <div class="lh-name-row">
            <span class="lh-av" style="--sc:${LIVE_SEAT_COLS[0]}">${esc(liveInitials(curName))}</span>
            <div style="flex:1;"><label class="note" for="liveName" style="display:block; margin-bottom:3px;">Your display name</label><input id="liveName" type="text" maxlength="24" value="${esc(curName)}" style="width:100%;"></div>
        </div>
        <div class="lh-split">
            <div class="lh-card lh-host">
                <div class="lh-card-ico">✨</div>
                <strong>Host a Table</strong>
                <p class="note">Create a private room for 2–4 players. Add AI bots to fill empty seats.</p>
                <button class="btn primary" style="width:100%;" onclick="liveHostClick()">Host a Game</button>
            </div>
            <div class="lh-card lh-join">
                <div class="lh-card-ico">🔑</div>
                <strong>Join with Code</strong>
                <p class="note">Enter your friend's 5-letter room code to sit down.</p>
                <div class="row" style="gap:6px;"><input id="liveCode" type="text" maxlength="8" placeholder="ABCDE" style="flex:1; min-width:0; text-transform:uppercase; text-align:center; letter-spacing:.18em; font-weight:700;" onkeydown="if(event.key==='Enter') liveJoinClick()"><button class="btn primary" onclick="liveJoinClick()">Join</button><button class="btn small" onclick="liveWatchClick()" title="Watch an ongoing match live (hands hidden)">👀</button></div>
            </div>
        </div>
        <p class="note" id="liveNote" style="margin:6px 0 0; min-height:1.1em;"></p>
        <div id="liveOpenTables" style="margin-top:8px;"></div>
        <div id="liveResume"></div>
        <div class="lh-foot">
            <button class="btn small" onclick="replayPanel()">🎞️ Watch a Replay</button>
            <details class="lh-adv"><summary class="note">⚙️ Advanced server</summary>
                <div style="margin-top:6px;"><label class="note" for="liveSrv">Room server URL</label><input id="liveSrv" type="text" value="${esc(saved)}" placeholder="wss://..." style="width:100%; margin-top:3px;" onchange="store.set('liveServer', this.value.trim())"></div>
            </details>
            <button class="btn small" onclick="closeModal()">Close</button>
        </div>
    </div>`);
    liveFillOpenTables();
    liveFillResume();
}
async function liveFillOpenTables() {
    const box = document.getElementById('liveOpenTables'); if (!box) return;
    try {
        const r = await fetch(liveHttp() + '/api/rooms');
        if (!r.ok) return;
        const { rooms = [] } = await r.json();
        if (!rooms.length) {
            box.innerHTML = `<div class="row" style="justify-content:space-between; align-items:center;"><span class="note">🌐 Open Tables: none listed right now.</span><button type="button" class="btn small" onclick="liveFillOpenTables()">↻</button></div>`;
            return;
        }
        const rows = rooms.map(rm => {
            const playing = rm.status === 'playing';
            const fmt = FORMATS[rm.format] ? FORMATS[rm.format].name : (rm.format || 'Commander');
            const tt = rm.tableType === 'precons' ? ' · 📚 Precons' : rm.tableType === 'custom' ? ' · 🛠️ Custom' : '';
            const seats = `${rm.players}${rm.bots ? `+${rm.bots}🤖` : ''}/${rm.maxSeats || 4}`;
            const act = playing
                ? `<button type="button" class="btn small" onclick="liveWatch('${esc(rm.code)}')">👀 Watch</button>`
                : `<button type="button" class="btn small primary" onclick="liveGo('${esc(rm.code)}')">Join</button>`;
            return `<div class="row" style="justify-content:space-between; align-items:center; gap:8px; padding:6px 8px; border:1px solid var(--border); border-radius:8px; margin-top:5px;">
                <div style="min-width:0; flex:1;"><strong>${esc(rm.host)}'s Table</strong> <span class="note">· ${esc(fmt)}${tt} · ${seats}${playing ? ' · Live' : ' · Open'}</span></div>
                ${act}
            </div>`;
        }).join('');
        box.innerHTML = `<div class="row" style="justify-content:space-between; align-items:center;"><strong style="font-size:0.85rem;">🌐 Open Tables (${rooms.length})</strong><button type="button" class="btn small" onclick="liveFillOpenTables()" title="Refresh open tables">↻ Refresh</button></div>${rows}`;
    } catch (e) { /* offline or older server */ }
}
async function liveHostClick() { await liveGo(null); }
async function liveJoinClick() { await liveGo($('liveCode').value); }
async function liveWatchClick() { await liveWatch($('liveCode').value); }
async function liveWatch(code) {
    code = String(code || '').trim().toUpperCase();
    const note = $('liveNote'), say = t => { if (note) note.textContent = t; else if (typeof toast === 'function') toast(t); };
    if (!code) { say('Enter a 5-letter room code to watch.'); return; }
    try {
        if ($('liveSrv')) store.set('liveServer', $('liveSrv').value.trim());
        const name = ($('liveName') && $('liveName').value.trim()) || (accounts && accounts.current) || 'Spectator';
        say(`Connecting to watch ${code}...`);
        await liveJoin(code, name, '&watch=1');
    } catch (e) { say(e.message || String(e)); }
}
function liveSetPublic(on) { if (LIVE.seat !== 0 || LIVE.status !== 'lobby') return; LIVE.isPublic = !!on; liveSend({ t: 'public', on: LIVE.isPublic }); liveRenderLobby(); }
function livePingLabel() {
    if (LIVE.link === 'wait') return '🟡 Reconnecting…';
    if (LIVE.link === 'down') return '🔴 Offline';
    if (!LIVE.rtt) return '🟢 Connected';
    const dot = LIVE.rtt < 100 ? '🟢' : LIVE.rtt < 220 ? '🟡' : '🔴';
    return `${dot} ${LIVE.rtt} ms`;
}
async function liveGo(code) {
    const note = $('liveNote'), say = t => { if (note) note.textContent = t; };
    try {
        store.set('liveServer', $('liveSrv').value.trim());
        const name = $('liveName').value.trim() || 'Player';
        say('Connecting...');
        if (!code) code = await liveCreateRoom();
        await liveJoin(code, name);
        liveRenderLobby();
    } catch (e) { say(e.message || String(e)); }
}
async function liveSetDeck() {
    const i = $('liveDeck') && $('liveDeck').value;
    if (!i && i !== '0') { toast('Pick a deck first.'); return; }
    LIVE.deckIdx = String(i); // the lobby redraws when the server answers; keep the pick
    let deckPayload = null;
    if (String(i).startsWith('v:')) {
        const key = String(i).slice(2);
        toast('Loading starter deck…');
        try {
            const built = await verifiedToOppDeck(key);
            if (built) deckPayload = liveSerializeDeck(built);
        } catch (e) { toast('Could not load starter deck: ' + (e.message || e)); return; }
    } else {
        const d = profile.decks[i];
        if (!d) { toast('Pick a deck first.'); return; }
        deckPayload = { name: d.name, format: d.format, cards: d.cards, commander: d.commander || null, commander2: d.commander2 || null };
    }
    if (!deckPayload) return;
    // The deck goes with a fingerprint of this browser's game files (`code`): the room does not start a game between players whose files differ (16h-live-chat.js)
    const code = typeof liveCodeHash === 'function' ? await Promise.race([liveCodeHash(), new Promise(r => setTimeout(() => r(''), 8000))]) : '';
    liveSend({ t: 'info', info: { deck: deckPayload, ...(code ? { code } : {}) } });
}
// Computer seats: the host builds their decks once (random themed Commander decks, a different playstyle each, at most one quiet style) and sends them with the setup,
// so every browser plays the same decks. The computer then decides the same way everywhere (seeded randomness), so nothing about it travels during the game.
function liveSerializeDeck(d) {
    const cards = {}; d.entries.forEach(e => { cards[e.card.id] = (cards[e.card.id] || 0) + e.n; });
    return { name: d.name, format: d.format, cards, commander: d.commander ? d.commander.id : null, commander2: d.commander2 ? d.commander2.id : null, aiStyle: d.aiStyle || null };
}
async function liveBuildBots(n) {
    const quiet = typeof QUIET_STYLES !== 'undefined' ? QUIET_STYLES : [], keys = Object.keys(PLAYSTYLES);
    const loud = keys.filter(k => !quiet.includes(k)).sort(() => Math.random() - 0.5), calm = keys.filter(k => quiet.includes(k)).sort(() => Math.random() - 0.5);
    const styles = [...loud.slice(0, Math.max(0, n - 1)), ...(n > 1 ? calm.slice(0, 1) : [])].slice(0, n).sort(() => Math.random() - 0.5);
    while (styles.length < n) styles.push(loud[styles.length % loud.length]);
    const out = [];
    for (let k = 0; k < n; k++) {
        const [kind, a] = String((LIVE.botPicks || [])[k] || 'random').split('|'); let d = null;
        try {
            if (kind === 'v') { const v = VERIFIED_DECKS.find(x => x.key === a); if (v) { d = await listToOppDeck(v.text, 'commander'); if (v.style && PLAYSTYLES[v.style]) d.aiStyle = v.style; } }
            else if (kind === 's') d = await savedToOppDeck(accounts.current, Number(a));
        } catch (e) { console.warn('Chosen computer deck failed, using a random one', e); d = null; }
        if (!d) d = await buildRandomCommanderDeck(null, styles[k]);
        if (!PLAYSTYLES[d.aiStyle]) d.aiStyle = inferStyle(d.entries); out.push(liveSerializeDeck(d));
    }
    return out;
}
function liveBotPickHTML(k) {
    const cur = (LIVE.botPicks || [])[k] || 'random', mine = ((profile && profile.decks) || []).map((d, i) => ({ d, i })).filter(x => x.d.format === 'commander');
    const opt = (v, t) => `<option value="${esc(v)}" ${cur === v ? 'selected' : ''}>${esc(t)}</option>`;
    return `<div class="lb-seat lb-bot"><span class="lb-av" style="--sc:var(--text-muted)">🤖</span><div class="lb-info"><strong>Computer ${k + 1}</strong><select id="liveBot${k}" onchange="liveSetBotDeck(${k}, this.value)" style="width:100%; margin-top:3px; font-size:0.78rem;">${opt('random', '🎲 Random Commander')}<optgroup label="✅ Fully working decks">${VERIFIED_DECKS.map(v => opt('v|' + v.key, v.name || v.key)).join('')}</optgroup>${mine.length ? `<optgroup label="Your Commander decks">${mine.map(x => opt('s|' + x.i, x.d.name)).join('')}</optgroup>` : ''}</select></div></div>`;
}
function liveSetBotDeck(k, v) { (LIVE.botPicks = LIVE.botPicks || [])[k] = v; }
function liveBotCount() { return Math.max(0, Math.min(LIVE.botCount || 0, 4 - LIVE.players.length)); }
function liveSetBots(n) { LIVE.botCount = Number(n) || 0; liveSend({ t: 'cfg', cfg: { ...(LIVE.cfg || {}), botCount: LIVE.botCount, tableType: LIVE.tableType || (LIVE.cfg && LIVE.cfg.tableType) || 'any' } }); liveRenderLobby(); }
function liveSetTableType(t) { LIVE.tableType = ['precons', 'custom'].includes(t) ? t : 'any'; liveSend({ t: 'cfg', cfg: { ...(LIVE.cfg || {}), botCount: liveBotCount(), tableType: LIVE.tableType } }); liveRenderLobby(); }
function liveKick(seat) { if (LIVE.seat !== 0 || LIVE.status !== 'lobby') return; liveSend({ t: 'kick', seat: Number(seat) }); }
async function liveStartClick() {
    const decks = LIVE.infos.map(x => x.info && x.info.deck).filter(Boolean), nb = liveBotCount(), seats = decks.length + nb;
    const allCmd = decks.length && decks.every(d => d.format === 'commander');
    if (seats > 2 && !allCmd) { toast('Tables of three or four play Commander: every player needs a Commander deck.'); return; }
    const odd = typeof liveVersionOdd === 'function' ? liveVersionOdd() : [];
    if (odd.length) { toast(`${odd.join(' and ')} ${odd.length > 1 ? 'are' : 'is'} on an old or different copy of the game page. Everyone should open the same fresh-copy link, then join again.`); liveRenderLobby(); return; }
    const btn = document.getElementById('liveStartBtn'); if (btn) { btn.disabled = true; btn.textContent = nb ? 'Building the computer players...' : 'Starting...'; }
    let bots = [];
    try { bots = nb ? await liveBuildBots(nb) : []; } catch (e) { console.error(e); toast('Could not build the computer decks: ' + e.message); liveRenderLobby(); return; }
    const qs = new URLSearchParams(location.search);
    const useAuth = !qs.has('legacy');
    const cfg = { format: seats > 2 || allCmd ? 'commander' : 'casual', tableType: LIVE.tableType || (LIVE.cfg && LIVE.cfg.tableType) || 'any', pv: useAuth ? 6 : 5, bots, code: LIVE.codeHash || '', build: typeof SPV !== 'undefined' ? SPV : '', rules: typeof CARD_COVERAGE !== 'undefined' ? CARD_COVERAGE.measured : '' };
    if (!useAuth) cfg.seed = Math.floor(Math.random() * 4294967296);
    if (!liveSend({ t: 'start', cfg })) { toast('Connection lost — try again in a moment.'); liveRenderLobby(); }
}
function liveRenderLobby() {
    if (!LIVE.code || LIVE.on || LIVE.loading || LIVE.resume) return;
    const host = LIVE.seat === 0, nb = host ? liveBotCount() : Number(LIVE.cfg && LIVE.cfg.botCount) || 0, seats = LIVE.players.length + nb;
    const tableType = (LIVE.cfg && LIVE.cfg.tableType) || LIVE.tableType || 'any';
    const ttBadge = tableType === 'precons' ? ' · 📚 PRECONS' : tableType === 'custom' ? ' · 🛠️ CUSTOM' : '';
    const odd = typeof liveVersionOdd === 'function' ? liveVersionOdd() : [];
    const ready = LIVE.players.length >= 2 && LIVE.players.every(p => p.ready) && !odd.length;
    const room = 4 - LIVE.players.length;
    if (typeof liveCodeHash === 'function' && !LIVE.codeHash) liveCodeHash().then(() => { if (LIVE.codeHash && !LIVE.on) liveRenderLobby(); });
    const seatDeckInfo = (seat) => {
        const entry = (LIVE.infos || []).find(x => x.seat === seat);
        const inf = entry && entry.info;
        if (!inf) return '';
        if (inf.deck) {
            const cnt = inf.deck.cards ? Object.values(inf.deck.cards).reduce((a, b) => a + b, 0) + (inf.deck.commander ? 1 : 0) + (inf.deck.commander2 ? 1 : 0) : 0;
            const fmt = FORMATS[inf.deck.format] ? FORMATS[inf.deck.format].name : (inf.deck.format || '');
            return `${esc(inf.deck.name)} · ${esc(fmt)}${cnt ? ` (${cnt})` : ''}`;
        }
        if (inf.ready) {
            const fmt = FORMATS[inf.format] ? FORMATS[inf.format].name : (inf.format || 'Deck');
            return `${esc(fmt)}${inf.count ? ` (${inf.count} cards)` : ''} · locked in`;
        }
        return '';
    };
    const seatCards = LIVE.players.map(p => {
        const col = LIVE_SEAT_COLS[p.seat % LIVE_SEAT_COLS.length];
        const dInfo = seatDeckInfo(p.seat);
        return `<div class="lb-seat${p.ready ? ' ready' : ''}${p.seat === LIVE.seat ? ' me' : ''}">
            <span class="lb-av" style="--sc:${col}">${esc(liveInitials(p.name))}<i class="lb-dot ${p.connected ? 'on' : 'off'}"></i></span>
            <div class="lb-info">
                <div class="lb-name"><strong>${esc(p.name)}</strong>${p.seat === 0 ? '<span class="lb-tag lb-host">👑 Host</span>' : ''}${p.seat === LIVE.seat ? '<span class="lb-tag">You</span>' : ''}</div>
                <small class="${p.ready ? 'ok' : ''}">${p.ready ? (dInfo || '✓ Deck ready') : 'Choosing a deck…'}</small>
            </div>
            ${host && p.seat > 0 ? `<button class="btn small lb-kick" onclick="if (confirm('Remove ${esc(p.name).replace(/'/g, '&#39;')} from the lobby?')) liveKick(${p.seat})" title="Remove this seat">✕</button>` : ''}
        </div>`;
    }).join('');
    const botCards = Array.from({ length: nb }, (_, k) => host ? liveBotPickHTML(k) : `<div class="lb-seat lb-bot"><span class="lb-av" style="--sc:var(--text-muted)">🤖</span><div class="lb-info"><strong>Computer ${k + 1}</strong><small>AI Commander</small></div></div>`).join('');
    const openSlots = Array.from({ length: Math.max(0, 4 - seats) }, () => `<div class="lb-seat lb-open"><span class="lb-av" style="--sc:var(--border)">+</span><div class="lb-info"><strong>Open Seat</strong><small>Share code to join</small></div></div>`).join('');
    showModal(`<div class="live-lobby">
        <div class="lb-banner">
            <div class="lb-code-wrap">
                <span class="lb-code-lbl">ROOM CODE${LIVE.isPublic ? ' · 🌐 PUBLIC' : ''}${ttBadge}</span>
                <span class="lb-code">${esc(LIVE.code)}</span>
                <span id="liveLobbyPing" class="note" style="font-size:0.75rem; margin-left:4px;">${livePingLabel()}</span>
            </div>
            <div class="lb-tools">
                <button class="btn small" onclick="liveCopyCode()">📋 Copy code</button>
                <button class="btn small" onclick="liveInviteShare()">🔗 Invite link</button>
                <button class="btn small" onclick="liveChatToggle(true)">💬 Chat</button>
                ${typeof voicePanel === 'function' ? '<button class="btn small" onclick="voicePanel()">🎙️ Voice</button>' : ''}
            </div>
        </div>
        ${odd.length ? `<div class="lb-warn">⚠️ ${esc(odd.join(' and '))} ${odd.length > 1 ? 'are' : 'is'} on a different version of the game. Tap Reload so everyone matches (your seat &amp; deck are kept). <button class="btn small" style="margin-left:6px;" onclick="liveReloadInto(LIVE.code)">🔄 Reload</button></div>` : ''}
        <div class="lb-seats">${seatCards}${botCards}${openSlots}</div>
        ${host ? `<div class="lb-host-opts">
            <label class="row note" style="gap:6px; align-items:center; margin:0;">🤖 AI Bots: <select id="liveBots" onchange="liveSetBots(this.value)">${Array.from({ length: Math.max(0, Math.min(2, room)) + 1 }, (_, k) => `<option value="${k}" ${k === nb ? 'selected' : ''}>${k === 0 ? 'None' : k === 1 ? '1 Bot' : '2 Bots'}</option>`).join('')}</select></label>
            <label class="row note" style="gap:6px; align-items:center; margin:0;">🎯 Table: <select id="liveTableType" onchange="liveSetTableType(this.value)"><option value="any" ${tableType === 'any' ? 'selected' : ''}>🌐 Any Deck</option><option value="precons" ${tableType === 'precons' ? 'selected' : ''}>📚 Precons Only</option><option value="custom" ${tableType === 'custom' ? 'selected' : ''}>🛠️ Custom Decks</option></select></label>
            <label class="row note" style="gap:6px; align-items:center; margin:0;"><input type="checkbox" ${LIVE.isPublic ? 'checked' : ''} onchange="liveSetPublic(this.checked)"> 🌐 List in Open Tables</label>
            <span class="note lb-priv-chk" style="margin:0;">🔒 Private Server (hidden hands)</span>
        </div>` : (nb || tableType !== 'any' ? `<p class="note" style="margin:4px 0;">${tableType === 'precons' ? '📚 Precons Only table · ' : tableType === 'custom' ? '🛠️ Custom Decks table · ' : ''}${nb ? `🤖 The host added ${nb} AI player${nb > 1 ? 's' : ''}. ${seats > 2 ? '3–4 player tables play Commander.' : ''}` : ''}</p>` : '')}
        <div class="lb-deck-bar">
            <select id="liveDeck" onchange="liveSetDeck()" style="flex:1; min-width:0;">${liveDeckOptions()}</select>
            <button class="btn" onclick="liveSetDeck()">✓ Use Deck</button>
        </div>
        ${host && !ready ? `<p class="note" style="margin:2px 0 0; text-align:center;">${odd.length ? '⚠️ Resolve the version mismatch above first.' : LIVE.players.length < 2 ? '⏳ Waiting for at least one friend to join with the room code…' : `⏳ Waiting on ${esc(LIVE.players.filter(p => !p.ready).map(p => p.name).join(', '))} to pick a deck…`}</p>` : ''}
        <div class="lb-footer">
            ${host ? `<button class="btn primary lb-start" id="liveStartBtn" onclick="liveStartClick()" ${ready ? '' : 'disabled'}>⚔️ Start Match</button>` : '<span class="note">⏳ Waiting for the host to start…</span>'}
            <button class="btn" onclick="if (LIVE.players.length <= 1 || confirm('Leave room ' + LIVE.code + '?')) { liveLeave(); closeModal(); }">Leave</button>
        </div>
        <p class="note lb-hub-note">Finished games are saved anonymously to the Spellslinger hub to improve AI play.</p>
    </div>`);
}
