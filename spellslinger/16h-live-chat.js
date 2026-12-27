// Spellslinger Duels - live play: staying connected, table chat, invite links and the "are we still in sync" check (2026-12-10).
// Owner's go-ahead: "build them all ... can we make a chat function so that players can talk between each other? helps to make deals and politic and you can
// capture this data and use it to improve the bots". The protocol side (what travels, what the room server does) is in 16b-live.js and the spellslinger-data repo.
//
// What is here:
//   - the heartbeat: a ping every 8 seconds, answered by the room server itself; no answer for 24 seconds (or a page waking up with a dead socket) means the connection is dead,
//     and the game reconnects by itself (liveDead -> liveReconnect, which asks only for the decisions it missed);
//   - the dock: a small connection light and a chat button, fixed at the top right while you are in a room;
//   - table chat: public messages and private ones ("whispers"). The room stores them with the game and saves them to the hub, names replaced by seat numbers;
//   - invite links: ?join=CODE opens Play online and joins that room (liveInviteCheck, called from init());
//   - the version check: a fingerprint of the game files each browser runs (liveCodeHash); the room refuses to start a game between different ones;
//   - the sync check: a fingerprint of the card text (before turn 1) and of the whole game at the start of every turn (liveDigest); the room compares them across seats
//     and tells everybody when two differ (liveOnDesync), which reloads the page once to catch up from the saved moves.

// ---- Small helpers
function liveHash(str, h) { h = h === undefined ? 2166136261 : h >>> 0; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
const liveHex = n => (n >>> 0).toString(16).padStart(8, '0');
const liveSeatName = seat => { const p = (LIVE.players || []).find(x => x.seat === seat); return p ? p.name : (G && G.players && G.players[seat] ? G.players[seat].name : `Player ${seat + 1}`); };
const liveInRoom = () => !!(LIVE.joined && LIVE.code && !LIVE.leaving && !LIVE.viewer);
// The chat panel is also open in a game against the computer with nobody else in it (16i-bot-chat.js): then there is no connection light and nothing leaves the browser
const liveChatHere = () => liveInRoom() || (typeof bcLocal === 'function' && bcLocal());

// ---- The heartbeat and the connection light
const LIVE_PING_MS = 8000, LIVE_DEAD_MS = 24000;
function liveLinkSet(s) { if (LIVE.link === s) return; LIVE.link = s; liveDockUpdate(); }
function livePong() { const now = Date.now(); LIVE.lastPong = now; LIVE.rtt = LIVE.pingAt ? Math.max(0, now - LIVE.pingAt) : LIVE.rtt; if (LIVE.link !== 'ok') liveLinkSet('ok'); else liveDockUpdate(); }
// The connection is dead (no answers, a decision went missing, a page waking up): drop it and reconnect, asking only for what was missed
function liveDead(why) {
    console.warn('live: the connection looks dead (' + why + ')');
    const ws = LIVE.ws; LIVE.ws = null;
    if (ws) { ws.onclose = null; ws.onmessage = null; try { ws.close(); } catch (e) { /* already gone */ } }
    liveLinkSet('wait');
    if (!LIVE.reconnecting) liveReconnect(0);
}
function liveBeatTick() {
    if (!liveInRoom()) { liveDockUpdate(); return; }
    liveDockUpdate();
    if (G && G.over && LIVE.on) return;
    const ws = LIVE.ws, now = Date.now();
    if (!ws || ws.readyState > 1) { if (!LIVE.reconnecting) liveReconnect(0); return; }
    if (ws.readyState === 0) return; // still connecting
    if (LIVE.lastPong && now - LIVE.lastPong > LIVE_DEAD_MS) { liveDead(`no answer for ${Math.round((now - LIVE.lastPong) / 1000)} seconds`); return; }
    if (now - LIVE.pingAt >= LIVE_PING_MS) { LIVE.pingAt = now; try { ws.send('{"t":"ping"}'); } catch (e) { /* the close handler takes it from here */ } }
}
// The page woke up (tab shown again, network back): a phone that slept has usually lost its socket without being told
function liveProbe() {
    if (!liveInRoom() || (G && G.over && LIVE.on)) return;
    const ws = LIVE.ws;
    if (!ws || ws.readyState > 1) { if (!LIVE.reconnecting) liveReconnect(0); return; }
    if (ws.readyState !== 1) return;
    const at = Date.now(); LIVE.pingAt = at;
    try { ws.send('{"t":"ping"}'); } catch (e) { liveDead('wake: could not send'); return; }
    setTimeout(() => { if (LIVE.lastPong < at && LIVE.ws === ws && liveInRoom()) liveDead('wake: no answer'); }, 4000);
}
setInterval(liveBeatTick, 4000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) liveProbe(); });
window.addEventListener('online', () => liveProbe());
window.addEventListener('offline', () => { if (liveInRoom()) liveLinkSet('wait'); });
window.addEventListener('pageshow', e => { if (e.persisted) liveProbe(); });

function liveDockEl() {
    let el = document.getElementById('liveDock');
    if (el) return el;
    el = document.createElement('div'); el.id = 'liveDock'; el.className = 'live-dock hidden';
    el.innerHTML = '<button type="button" class="live-link" id="liveLinkBtn" onclick="liveLinkInfo()" aria-label="Connection to the room"><span class="live-dot off" id="liveDot"></span><span id="liveRtt" class="live-rtt"></span></button>'
        + '<button type="button" class="live-chat-btn" id="liveMenuBtn" onclick="liveLinkInfo()" title="Table menu: stops, deals, take back, connection" aria-label="Table menu">☰</button>'
        + '<button type="button" class="live-chat-btn hidden" id="liveUndoBtn" onclick="liveAskTakeBack()" title="Ask to take back my last move" aria-label="Ask to take back my last move">↶</button>'
        + '<button type="button" class="live-chat-btn" id="liveChatBtn" onclick="liveChatToggle()" aria-label="Table chat">💬<span class="live-badge hidden" id="liveBadge"></span></button>';
    document.body.appendChild(el);
    return el;
}
function liveDockUpdate() {
    const lp = document.getElementById('liveLobbyPing');
    if (lp && typeof livePingLabel === 'function') lp.textContent = livePingLabel();
    const show = liveChatHere();
    const el = liveDockEl(); el.classList.toggle('hidden', !show);
    const lb = document.getElementById('liveLinkBtn'); if (lb) lb.classList.toggle('hidden', !liveInRoom());
    if (!show) { if (LIVE.chatOpen && !liveChatHere()) liveChatToggle(false); return; }
    const dot = document.getElementById('liveDot'), rtt = document.getElementById('liveRtt'), b = document.getElementById('liveBadge');
    if (dot) dot.className = 'live-dot ' + (LIVE.link === 'ok' || LIVE.link === 'wait' || LIVE.link === 'down' ? LIVE.link : 'off');
    if (rtt) rtt.textContent = LIVE.link === 'ok' && LIVE.rtt ? `${LIVE.rtt} ms` : LIVE.link === 'wait' ? 'reconnecting' : LIVE.link === 'down' ? 'offline' : '';
    if (b) { b.textContent = LIVE.unread > 9 ? '9+' : String(LIVE.unread); b.classList.toggle('hidden', !LIVE.unread); }
    const btn = document.getElementById('liveLinkBtn'); if (btn) btn.title = LIVE.link === 'ok' ? `Connected to room ${LIVE.code}${LIVE.rtt ? ` (${LIVE.rtt} ms)` : ''}` : LIVE.link === 'wait' ? 'Connection lost, trying to get back' : 'Not connected';
}
function liveLinkInfo() {
    const auth = typeof authIsOn === 'function' && authIsOn();
    const state = LIVE.link === 'ok' ? `Connected to room <strong>${esc(LIVE.code)}</strong>${LIVE.rtt ? ` · ${LIVE.rtt} ms to the room server` : ''}.` : LIVE.link === 'wait' ? 'The connection dropped. Trying to get back...' : 'Not connected to the room.';
    const privNote = auth ? '<p class="note" style="color:var(--color-success); margin-top:4px;">🔒 Private server mode: your opponent\'s hidden cards are never sent to your browser.</p>' : '';
    const undoBtn = auth
        ? `<button class="btn" onclick="closeSheet(); authUndo()">↶ ${G && G.players.some(P => !P.isAI && !P.out && P.i !== LIVE.seat) ? 'Ask to take back my last move' : 'Undo my last move'}</button>`
        : '<button class="btn" onclick="closeSheet(); liveAskTakeBack()">↶ Ask to take back my last move</button>';
    const footNote = auth
        ? 'The room server runs the rules and sends each player only what they are allowed to see. Reloading pulls the latest snapshot directly from the server.'
        : 'If the game ever looks different on the two screens, the reload rebuilds it from the room\'s saved moves. The game also does this by itself once if it notices a difference.';
    menuSheet('☰ Table', `<div data-live-menu="1"><p class="note">${state}</p>${privNote}<div class="menu-list">
        <button class="btn" onclick="closeSheet(); liveInviteShare()">🔗 Share invite link</button>
        ${LIVE.on && !LIVE.viewer && typeof liveStopsOn === 'function' && liveStopsOn() ? '<button class="btn" onclick="closeSheet(); liveStopsPanel()">✋ Stops: when the game waits for me</button>' : ''}
        ${LIVE.on && !LIVE.viewer && typeof liveStopsOn === 'function' && liveStopsOn() ? '<button class="btn" onclick="closeSheet(); liveDealsPanel()">🤝 Make a deal with another player</button>' : ''}
        ${LIVE.on && !LIVE.viewer ? `<button class="btn" onclick="closeSheet(); toggleFullControl()">🎛️ Full Control: ${LIVE.fullControl ? 'ON (always stop)' : 'OFF (smart auto-pass)'}</button>` : ''}
        ${LIVE.on && !LIVE.viewer ? `<button class="btn" onclick="closeSheet(); livePauseToggle()">${LIVE.paused ? '▶ Resume game' : '⏸️ Pause 5-min AI takeover'}</button>` : ''}
        ${LIVE.on && !LIVE.viewer ? undoBtn : ''}
        ${LIVE.on && !LIVE.viewer && auth && LIVE.seat === 0 ? '<button class="btn" onclick="closeSheet(); authUnstick()">🔧 Unstick / Recover Turn</button>' : ''}
        <button class="btn" onclick="closeSheet(); ${LIVE.on ? 'liveReloadInto(LIVE.code)' : "liveDead('asked for')"}">🔌 Having trouble? Reconnect</button></div>
        <p class="note">${footNote}</p></div>`);
}

// ---- Invite links and joining a room from one
function liveInviteUrl(code) {
    const c = encodeURIComponent(code || LIVE.code);
    if (/^(www\.)?spellslingerduels\.app$/i.test(location.hostname)) return `https://spellslingerduels.app/?join=${c}`;
    const base = location.href.split('#')[0].split('?')[0], v = typeof SPV === 'string' && SPV ? SPV.slice(3) : Date.now().toString(36); // the fresh-copy stamp makes a friend's browser load the same game files as this one
    return `${base}?v=${encodeURIComponent(v)}&join=${c}`;
}
async function liveInviteShare() {
    if (!LIVE.code) return;
    const url = liveInviteUrl();
    try { if (navigator.share && /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)) { await navigator.share({ title: 'Spellslinger Duels', text: 'Join my Spellslinger Duels game', url }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(url); toast('Invite link copied. Send it to your friends.'); return; } catch (e) { /* clipboard blocked: show it instead */ }
    window.prompt('Copy this invite link and send it to your friends:', url);
}
// Reloads this page with a new fresh-copy stamp and joins the room again (with the seat token kept on this device): the way to pick up newer game files and to rebuild a game from the saved moves
async function liveReloadInto(code) {
    if (!code) { location.reload(); return; }
    if (LIVE.token && typeof liveTokenSet === 'function') liveTokenSet(code, LIVE.token, LIVE.name);
    LIVE.leaving = true;
    const ws = LIVE.ws; LIVE.ws = null;
    if (ws) { ws.onclose = null; ws.onmessage = null; try { ws.close(); } catch (e) { /* already closed */ } }
    if (typeof STORAGE !== 'undefined' && STORAGE.flush) {
        try { await Promise.race([STORAGE.flush(), new Promise(r => setTimeout(r, 300))]); } catch (e) { /* ignore */ }
    }
    location.href = `${location.href.split('#')[0].split('?')[0]}?v=${Date.now().toString(36)}&join=${encodeURIComponent(code)}`;
}
function liveInviteCheck() {
    if (window.__TEST || AUTOPLAY) return;
    const wm = location.search.match(/[?&]watch=([A-Za-z0-9]{3,8})(?:&|$)/);
    if (wm) {
        const code = wm[1].toUpperCase();
        LIVE.inviteJoining = true;
        try { history.replaceState(null, '', location.href.replace(/([?&])watch=[^&#]*&?/, '$1').replace(/[?&]$/, '')); } catch (e) { /* ignore */ }
        if (typeof liveWatch === 'function') liveWatch(code);
        return;
    }
    const m = location.search.match(/[?&]join=([A-Za-z0-9]{3,8})(?:&|$)/);
    if (!m) return;
    const code = m[1].toUpperCase();
    LIVE.inviteJoining = true; // prevent liveAutoResume() from also joining the same room after ?join= is stripped
    try { history.replaceState(null, '', location.href.replace(/([?&])join=[^&#]*&?/, '$1').replace(/[?&]$/, '')); } catch (e) { /* the address stays as it is */ }
    livePanel();
    const c = document.getElementById('liveCode'); if (c) c.value = code;
    const nm = document.getElementById('liveName');
    const note = document.getElementById('liveNote');
    // If this is a first-time friend with the default "Player" name, let them type their name before joining!
    if (nm && (!nm.value.trim() || nm.value.trim() === 'Player')) {
        if (note) note.textContent = `Room ${code} is ready — enter your display name above, then tap Join!`;
        nm.focus(); nm.select();
        return;
    }
    if (note) note.textContent = `Joining room ${code}...`;
    liveGo(code);
}

// ---- The version check: a fingerprint of the game files this browser is running
let liveCodeP = null;
function liveCodeHash() {
    if (LIVE.codeHash) return Promise.resolve(LIVE.codeHash);
    if (liveCodeP) return liveCodeP;
    liveCodeP = (async () => {
        try {
            if (window.__BUILD && window.__BUILD.files) { // loaded from a stored build: its scripts are inline, the fingerprint comes from the same names and texts (tools/build_bundle.js)
                const fs = window.__BUILD.files.map(([n, t]) => ({ n, t, u: 'https://x/spellslinger/' + n })).sort((a, b) => (a.u < b.u ? -1 : a.u > b.u ? 1 : 0));
                let h = 2166136261; fs.forEach(f => { h = liveHash(f.n, h); h = liveHash(f.t, h); });
                LIVE.codeHash = liveHex(h); return LIVE.codeHash;
            }
            const nameOf = u => u.replace(/^.*\/spellslinger\//, '').replace(/[?#].*$/, '');
            const urls = [...document.scripts].map(s => s.src).filter(u => /\/spellslinger\/[^?#]+\.js(\?|#|$)/.test(u) && !/\/spellslinger\/00-storage\.js(\?|#|$)/.test(u)).sort((a, b) => { const na = nameOf(a), nb = nameOf(b); return na < nb ? -1 : na > nb ? 1 : 0; }); // the loader (00-storage.js) is not in loadGame([...]), so it is not in a stored build's script list either: leave it out, or this page's fingerprint never equals the stored build's id (tools/build_bundle.js)
            if (!urls.length) return '';
            const texts = new Array(urls.length); let next = 0;
            const worker = async () => { while (next < urls.length) { const i = next++; const r = await fetch(urls[i]); if (!r.ok) throw new Error('script ' + r.status); texts[i] = await r.text(); } };
            await Promise.all(Array.from({ length: 8 }, worker)); // the browser already holds these files, so this mostly reads its saved copies
            let h = 2166136261;
            urls.forEach((u, i) => { h = liveHash(nameOf(u), h); h = liveHash(texts[i], h); });
            LIVE.codeHash = liveHex(h);
            return LIVE.codeHash;
        } catch (e) { console.warn('live: could not fingerprint the game files', e); return ''; }
    })();
    return liveCodeP;
}
// Players on an old or different copy of the page (the room refuses to start a game with them). A page opened before the fingerprint existed sends none, which counts as old.
function liveVersionOdd() {
    const seats = (LIVE.infos || []).filter(x => x.info).map(x => x.seat).sort((a, b) => a - b);
    const code = sd => { const x = (LIVE.infos || []).find(i => i.seat === sd); return (x && x.info && x.info.code) || ''; };
    const codes = seats.map(code);
    if (!codes.some(Boolean) || new Set(codes).size < 2) return [];
    const without = seats.filter((sd, k) => !codes[k]);
    const off = without.length ? without : seats.filter((sd, k) => codes[k] !== codes[0]);
    return off.map(liveSeatName);
}
// A rebuild from the stored moves got stuck: tell the room what this browser saw (the room writes it to its logs and keeps it with the game), so the cause can be found
function liveStuckReport(res, dec) {
    try {
        const c = x => JSON.stringify(x).slice(0, 200), head = LIVE.queue[0] ? LIVE.queue[0].seq : dec.length;
        liveSend({ t: 'stuck', d: {
            err: String(res.error || '').slice(0, 300), pageCode: LIVE.codeHash || '', gameCode: (LIVE.cfg && LIVE.cfg.code) || '', pv: LIVE.cfg && LIVE.cfg.pv, build: (LIVE.cfg && LIVE.cfg.build) || '', decisions: dec.length, applied: res.applied,
            turn: G && G.turn, phase: G && G.phase, active: G && G.active, decider: liveDecider(), mode: G && G.mode ? { type: G.mode.type, who: G.mode.who } : null, busy: G && G.busy ? 1 : 0, stack: G && G.stack ? G.stack.length : null,
            pend: [...LIVE.pend.entries()].map(([n, w]) => [n, w.seat]), nPrompt: LIVE.nPrompt, taken: [...LIVE.taken],
            queue: LIVE.queue.slice(0, 3).map(m => `${m.seq}:${m.from}:${c(m.d)}`), near: dec.filter(m => m.seq >= head - 6 && m.seq <= head + 3).map(m => `${m.seq}:${m.from}:${c(m.d)}`),
            players: G && G.players ? G.players.map(P => ({ life: P.life, hand: P.hand.length, lib: P.library.length, bf: P.bf.length, ai: !!P.isAI, out: !!P.out })) : null,
            log: ((G && G.log) || []).slice(-12).map(l => String(typeof l === 'string' ? l : l.text).slice(0, 120))
        } });
    } catch (e) { console.warn('live: could not send the stuck report', e); }
}

// ---- Cards: the same text on every browser
async function liveFreshCards(ids) {
    const uniq = [...new Set((ids || []).filter(Boolean))];
    try { await fetchCollection(uniq.map(id => ({ id }))); } catch (e) { console.warn('live: could not refresh the cards, using the saved copies', e); }
    return cardsByIds(uniq); // anything the refresh missed comes from the saved copies, or is fetched now
}
function liveCardsHash(ids) {
    let h = 2166136261;
    [...new Set(ids)].sort().forEach(id => {
        const c = CARDS.get(id);
        if (!c) { h = liveHash(id + '?', h); return; }
        const b = c.back;
        h = liveHash(JSON.stringify([c.id, c.name, c.fullName, c.cost, c.type, c.text, c.power, c.toughness, c.loyalty, c.defense, b ? [b.name, b.cost, b.type, b.text, b.power, b.toughness] : null]), h);
    });
    return liveHex(h);
}

// ---- The sync check
const LIVE_DIGEST_FIELDS = ['life', 'cards in hand', 'cards in the library', 'permanents', 'cards in the graveyard', 'cards in exile', 'the hand', 'the library order', 'the battlefield', 'the graveyard'];
function liveDigest() {
    const z = list => liveHex(liveHash(list.map(o => `${o.uid}${o.tapped ? 't' : ''}${o.counters || 0}`).join(',')));
    const p = G.players.map(P => [P.life, P.hand.length, P.library.length, P.bf.length, P.gy.length, (P.exile || []).length, z(P.hand), z(P.library), z(P.bf), z(P.gy)]);
    // the cards themselves (ids, in order), so a report of two seats that differ shows which cards, not only that a hash changed (a real desync on a hand-size discard, 2026-12-10, could not be traced from hashes)
    const parts = { a: G.active, p, l: G.players.map(P => [P.hand.map(o => o.uid), P.gy.map(o => o.uid), P.bf.map(o => o.uid + (o.tapped ? 't' : ''))]) };
    return { h: liveHex(liveHash(JSON.stringify(parts))), parts };
}
function liveSyncSend(turn, d) { liveSend({ t: 'sync', turn, h: d.h, parts: d.parts }); }
function liveSyncTurn() { liveSyncSend(G.turn, liveDigest()); }
// What differed, in words, from two seats' reports
function liveDesyncWhat(m) {
    const [a, b] = (m.seats || []);
    if (m.turn === 0) return 'the card text differs';
    if (!a || !b || !a.parts || !b.parts || !a.parts.p || !b.parts.p) return 'something differs';
    if (a.parts.a !== b.parts.a) return 'whose turn it is';
    for (let i = 0; i < a.parts.p.length; i++) for (let k = 0; k < LIVE_DIGEST_FIELDS.length; k++) if (String(a.parts.p[i][k]) !== String((b.parts.p[i] || [])[k])) return `${G && G.players[i] ? G.players[i].name : 'a player'}'s ${LIVE_DIGEST_FIELDS[k]}`;
    return 'something differs';
}
function liveOnDesync(m) {
    if (!LIVE.on || LIVE.viewer || LIVE.fast || !G || G.over) return;
    LIVE.desyncs++;
    const who = (m.seats || []).map(s => liveSeatName(s.seat)).join(' and '), what = liveDesyncWhat(m);
    console.warn('live: the games differ', m);
    // Once per room per tab the page reloads and catches up from the room's saved moves (a missed or reordered decision is healed that way); a difference that comes back
    // (different game files or card text) only shows the notice, so it never loops.
    const key = 'liveAutoFix:' + LIVE.code;
    let tried = 0, canMark = true;
    try { tried = Number(sessionStorage.getItem(key)) || 0; } catch (e) { canMark = false; }
    if (tried < 1 && canMark && m.turn > 0) {
        try { sessionStorage.setItem(key, String(tried + 1)); } catch (e) { canMark = false; }
        if (canMark) { toast(`Your game and ${who}'s looked different (${what}). Reloading to catch up...`); setTimeout(() => liveReloadInto(LIVE.code), 1800); return; }
    }
    liveDesyncBanner(who, what, m.turn);
}
function liveDesyncBanner(who, what, turn) {
    let el = document.getElementById('liveDesync');
    if (!el) { el = document.createElement('div'); el.id = 'liveDesync'; el.className = 'live-desync'; document.body.appendChild(el); }
    el.innerHTML = `⚠️ ${esc(turn === 0 ? `The card text differs between ${who}` : `The game looks different between ${who} at turn ${turn}`)} (${esc(what)}). The room has the details. `
        + `<button class="btn small primary" onclick="liveReloadInto(LIVE.code)">🔄 Reload and catch up</button> <button class="btn small" onclick="document.getElementById('liveDesync').remove()">Dismiss</button>`;
}

// ---- Table chat
function liveHasMixedChat() { return liveInRoom() && !!(G && G.players && G.players.some(P => P.isAI)); }
function liveChatTab() { return liveHasMixedChat() ? (LIVE.chatTab || 'players') : 'all'; }
function liveChatSetTab(tab) {
    LIVE.chatTab = tab === 'bots' ? 'bots' : 'players';
    const el = document.getElementById('liveChat');
    if (el) { el.remove(); LIVE.chatOpen = false; liveChatToggle(true); }
}
function liveChatIsBotMsg(e) {
    if (e && typeof e.isBot === 'boolean') return e.isBot;
    if (!G || !G.players) return false;
    if (e.from >= 0 && G.players[e.from] && G.players[e.from].isAI) return true;
    if (e.to !== undefined && e.to !== null && G.players[e.to] && G.players[e.to].isAI) return true;
    return !!(e.offer || e.counter || e.botOnly);
}
function liveChatAdd(e, quiet) {
    if (!e || typeof e.text !== 'string') return;
    const key = e.n === undefined ? `x${LIVE.chat.length}:${e.from}:${e.text}` : e.n;
    if (LIVE.chatSeen.has(key)) return;
    LIVE.chatSeen.add(key);
    const isBot = typeof e.isBot === 'boolean' ? e.isBot : liveChatIsBotMsg(e);
    LIVE.chat.push({ n: e.n, from: e.from, to: e.to, text: e.text, at: e.at || Date.now(), isBot, ...(e.offer ? { offer: e.offer } : {}), ...(e.counter ? { counter: e.counter, forSeat: e.forSeat } : {}) });
    if (LIVE.chat.length > 500) LIVE.chat.shift();
    if (e.offer && liveHasMixedChat()) LIVE.chatTab = 'bots';
    const mine = e.from === LIVE.seat;
    const ambientBot = liveHasMixedChat() && liveChatIsBotMsg(e) && !e.offer && !e.counter;
    if (!quiet && !mine && !LIVE.chatOpen && !ambientBot) { LIVE.unread++; toast(`💬 ${liveSeatName(e.from)}${e.to !== undefined ? ' (private)' : ''}: ${e.text.slice(0, 80)}`); }
    liveChatDraw(); liveDockUpdate();
}
function liveChatHello(list) { (list || []).forEach(e => liveChatAdd(e, true)); }
function liveChatReset() { LIVE.chat = []; LIVE.chatSeen = new Set(); LIVE.unread = 0; LIVE.chatTab = 'players'; liveChatToggle(false); liveDockUpdate(); }
function liveChatDraw() {
    const box = document.getElementById('liveChatList'); if (!box) return;
    const stick = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
    const tab = liveChatTab();
    const list = tab === 'players' ? LIVE.chat.filter(e => !liveChatIsBotMsg(e))
        : tab === 'bots' ? LIVE.chat.filter(e => liveChatIsBotMsg(e) || e.from < 0)
        : LIVE.chat;
    box.innerHTML = list.length ? list.map(e => {
        const me0 = !liveInRoom() && typeof bcMySeat === 'function' ? bcMySeat() : LIVE.seat, mine = e.from === me0, priv = e.to !== undefined && e.to !== null;
        const who = mine ? 'You' : e.from < 0 ? 'Table' : liveSeatName(e.from), to = priv ? (mine ? ` → ${liveSeatName(e.to)}` : ' → you') : '';
        return `<div class="lc-msg${mine ? ' mine' : ''}${priv ? ' priv' : ''}"><span class="lc-who">${priv ? (G && G.players[e.to] && G.players[e.to].isAI ? '' : '🤫 ') : ''}${e.from >= 0 && G && G.players[e.from] && G.players[e.from].isAI ? '🤖 ' : ''}${esc(who)}${esc(to)}</span> <span class="lc-text">${esc(e.text)}</span>${typeof bcEntryButtons === 'function' ? bcEntryButtons(e) : ''}</div>`;
    }).join('') : `<p class="note">${tab === 'players' ? 'Players-only chat. Bots cannot see or reply here.' : tab === 'bots' ? 'Talk to the bots here (make deals, ask questions, or type "help").' : 'No messages yet. Say hello, or make a deal.'}</p>`;
    if (stick) box.scrollTop = box.scrollHeight;
}
function liveChatOptions() {
    const sel = document.getElementById('liveChatTo'); if (!sel) return;
    const keep = sel.value;
    const mySeat = typeof bcMySeat === 'function' ? bcMySeat() : LIVE.seat;
    const tab = liveChatTab();
    if (tab === 'players') {
        sel.innerHTML = '<option value="">👥 All players</option>' + (LIVE.players || []).filter(p => p.seat !== LIVE.seat).map(p => `<option value="${p.seat}">🤫 ${esc(p.name)} only</option>`).join('');
    } else if (tab === 'bots') {
        sel.innerHTML = '<option value="">🤖 All bots</option>' + (G && G.players ? G.players.filter(p => p.isAI && !p.out).map(p => `<option value="${p.i}">🤖 ${esc(p.name.split(',')[0])}</option>`).join('') : '');
    } else {
        sel.innerHTML = '<option value="">Everyone</option>' + (G && G.players && G.players.some(P => P.isAI) ? G.players.filter(p => p.i !== mySeat && !p.out).map(p => `<option value="${p.i}">${p.isAI ? '🤖' : '🤫'} ${esc(p.name.split(',')[0])}${p.isAI ? '' : ' only'}</option>`) : (LIVE.players || []).filter(p => p.seat !== LIVE.seat).map(p => `<option value="${p.seat}">🤫 ${esc(p.name)} only</option>`)).join('');
    }
    sel.value = [...sel.options].some(o => o.value === keep) ? keep : '';
}
function liveChatToggle(force) {
    const open = force === undefined ? !LIVE.chatOpen : !!force;
    if (!open && typeof bcOfferOpen === 'function' && bcOfferOpen()) { toast('Answer the offer first (Accept or No).'); return; } // the game is waiting for the answer
    LIVE.chatOpen = open;
    let el = document.getElementById('liveChat');
    if (!open) { if (el) el.remove(); liveDockUpdate(); return; }
    if (!liveChatHere()) { LIVE.chatOpen = false; return; }
    LIVE.unread = 0;
    const mixed = liveHasMixedChat(), tab = liveChatTab();
    const showBotControls = !mixed ? !!(G && G.players && G.players.some(P => P.isAI)) : tab === 'bots';
    if (!el) {
        el = document.createElement('div'); el.id = 'liveChat'; el.className = 'live-chat'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Table chat');
        el.innerHTML = `<div class="lc-head"><strong>💬 Table chat</strong>${typeof bcAiToggle === 'function' && showBotControls ? `<button type="button" class="btn small" onclick="bcAiToggle()" title="Let an AI work out what you mean when the bots do not understand you (off by default)">🧠 AI: ${store.get('botAi', 'off') === 'on' ? 'on' : 'off'}</button>` : ''}<button type="button" class="btn small" onclick="liveChatToggle(false)" aria-label="Close the chat">✕</button></div>
            ${mixed ? `<div class="lc-tabs" role="tablist"><button type="button" class="btn small${tab === 'players' ? ' primary' : ''}" role="tab" aria-selected="${tab === 'players'}" onclick="liveChatSetTab('players')">👥 Players</button><button type="button" class="btn small${tab === 'bots' ? ' primary' : ''}" role="tab" aria-selected="${tab === 'bots'}" onclick="liveChatSetTab('bots')">🤖 Bots</button></div>` : ''}
            <div class="lc-list" id="liveChatList" aria-live="polite"></div>
            <div class="lc-quick">${typeof bcQuickHTML === 'function' && showBotControls ? bcQuickHTML() : ['🤝 Want to make a deal?', '👍 Deal!', '👎 No deal', '⚔️ I am coming for you', '😇 I will leave you alone'].map(t => `<button type="button" class="btn small" onclick="liveChatQuick(this.textContent)">${t}</button>`).join('')}</div>
            <div class="lc-form"><select id="liveChatTo" aria-label="Send to"></select><input type="text" id="liveChatIn" maxlength="300" autocomplete="off" placeholder="${tab === 'players' ? 'Chat with players...' : 'Say something...'}" aria-label="Message"><button type="button" class="btn primary small" onclick="liveChatSend()">Send</button></div>
            <p class="lc-note">${tab === 'players' ? 'Players-only channel: bots ignore messages here.' : liveInRoom() ? 'Public table chat is saved with the game (names replaced by seat numbers) to help teach the bots. Private whispers between players are not saved.' : 'Type in your own words (try "help"). What you say to the computer players is saved with the game record, to help teach them.'}</p>`;
        document.body.appendChild(el);
        const inp = el.querySelector('#liveChatIn');
        inp.addEventListener('keydown', ev => { ev.stopPropagation(); if (ev.key === 'Enter') { ev.preventDefault(); liveChatSend(); } else if (ev.key === 'Escape') liveChatToggle(false); });
    }
    liveChatOptions(); liveChatDraw(); liveDockUpdate();
    const inp = document.getElementById('liveChatIn'); if (inp) setTimeout(() => inp.focus(), 50);
}
function liveChatQuick(text) { const inp = document.getElementById('liveChatIn'); if (!inp) return; inp.value = text.replace(/^[^\w]+/u, '').trim(); liveChatSend(); }
function liveChatSend() {
    const inp = document.getElementById('liveChatIn'), sel = document.getElementById('liveChatTo');
    if (!inp) return;
    const text = inp.value.trim(); if (!text) return;
    const tab = liveChatTab();
    if (tab !== 'players' && typeof bcSend === 'function' && G && G.players && G.players.some(P => P.isAI) && (liveInRoom() ? true : bcLocal())) { if (bcSend(text, sel ? sel.value : '')) { inp.value = ''; inp.focus(); } return; } // a message to a computer player (16i-bot-chat.js)
    if (!LIVE.ws || LIVE.ws.readyState !== 1) { toast('Not connected right now. Your message was not sent.'); return; }
    liveSend({ t: 'say', text, ...(sel && sel.value !== '' ? { to: Number(sel.value) } : {}) });
    inp.value = ''; inp.focus();
}
