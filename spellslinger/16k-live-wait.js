// Live play: what the other player is doing, and a nudge (live-play redesign, 2026-12-11, owner: "the game still feels jank against 2 people").
// Against the computer you see "is thinking"; against a person the table used to just sit there. This shows who the game is waiting for,
// what they are choosing and for how long, and after 45 seconds offers a one-tap nudge (a table chat line, so it is saved like any other).
const LIVE_WAIT = { sig: '', since: 0, el: null, nudged: 0, timer: null };
const LIVE_NUDGE_MS = 45000, LIVE_NUDGE_GAP = 60000;
function liveWaitWhat(seat) {
    const m = G.mode;
    if (m && (m.who === seat || (m.type === 'attack' && G.active === seat))) {
        return { attack: 'choosing attackers', block: 'choosing blockers', target: 'choosing a target', respond: m.item && m.item.window ? `deciding whether to respond (${m.item.name})` : `deciding whether to respond${m.item && m.item.name ? ' to ' + m.item.name : ''}`, pay: 'paying mana' }[m.type] || 'making a choice';
    }
    if (G.active === seat && ['main1', 'main2'].includes(G.phase)) return G.phase === 'main1' ? 'in their first main phase' : 'in their second main phase';
    return 'thinking';
}
// The other person the game is waiting for right now, or null
function liveWaitSeat() {
    if (!liveIsLive() || LIVE.viewer || G.over || LIVE.fast || LIVE.loading) return null;
    let s = typeof liveDecider === 'function' ? liveDecider() : null;
    if (s === null || s === undefined) { const w = [...LIVE.pend.values()].find(x => x.seat !== LIVE.seat); s = w ? w.seat : null; }
    if (s === null || s === LIVE.seat) return null;
    const P = G.players[s];
    return P && !P.isAI && !P.out ? s : null;
}
function liveWaitFmt(ms) { const t = Math.floor(ms / 1000); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; }
function liveWaitTick() {
    try { const ub = document.getElementById('liveUndoBtn'); if (ub) ub.classList.toggle('hidden', !(typeof G !== 'undefined' && G && typeof liveTakeBackStart === 'function' && liveTakeBackStart())); } catch (e) { /* the button is optional */ }
    try {
        const s = typeof G !== 'undefined' && G ? liveWaitSeat() : null;
        let el = LIVE_WAIT.el || document.getElementById('liveWait');
        if (s === null) { if (el) el.style.display = 'none'; LIVE_WAIT.sig = ''; return; }
        const what = liveWaitWhat(s), sig = `${s}|${G.turn}|${G.phase}|${G.mode ? G.mode.type : ''}|${LIVE.nPrompt}|${G.log ? G.log.length : 0}`;
        if (sig !== LIVE_WAIT.sig) { LIVE_WAIT.sig = sig; LIVE_WAIT.since = Date.now(); }
        if (!el) {
            el = LIVE_WAIT.el = document.createElement('div'); el.id = 'liveWait'; el.setAttribute('role', 'status');
            el.style.cssText = 'position:fixed; top:6px; left:50%; transform:translateX(-50%); z-index:var(--z-toast, 100); background:var(--bg-panel-raised); color:var(--text-primary); border:1px solid var(--border); border-radius:var(--radius-md, 8px); padding:4px 10px; font-size:0.85em; display:flex; gap:8px; align-items:center; max-width:94vw; box-shadow:0 2px 8px rgba(0,0,0,.35)';
            document.body.appendChild(el);
        }
        const ms = Date.now() - LIVE_WAIT.since, name = esc(G.players[s].name);
        const canNudge = ms >= LIVE_NUDGE_MS && Date.now() - LIVE_WAIT.nudged >= LIVE_NUDGE_GAP;
        el.style.display = 'flex';
        el.innerHTML = `<span>⏳ ${name} is ${esc(what)} · ${liveWaitFmt(ms)}</span>${canNudge ? `<button type="button" class="btn small" onclick="liveNudge(${s})">👋 Nudge</button>` : ''}`;
    } catch (e) { /* never let the status line break a game */ }
}
function liveNudge(seat) {
    if (!liveIsLive() || LIVE.viewer) return;
    LIVE_WAIT.nudged = Date.now();
    liveSend({ t: 'say', text: `👋 Your move, ${G.players[seat].name}.` });
    toast('Nudge sent in the table chat.');
    liveWaitTick();
}
if (typeof window !== 'undefined' && !window.__LIVE_WAIT_OFF) LIVE_WAIT.timer = setInterval(liveWaitTick, 1000);
