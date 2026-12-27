// Voice chat for online games (2026-12-11, owner: "build out voice chat with limits"). Audio only, through Cloudflare RealtimeKit; the room server hands out passes and
// enforces the limits (see spellslinger-data/src/voice.js): 8,000 minutes a month for everybody, 2 hours of voice per game, 30-minute passes that are renewed.
// Billing is per minute CONNECTED (muting saves nothing), so this file also leaves voice by itself when a player has been idle 10 minutes. Nothing is recorded.
// The SDK (@cloudflare/realtimekit 2.2.0) is loaded only when somebody taps Join voice, from jsDelivr with an integrity hash; tests put a fake `RealtimeKitClient` on the page.
const VOICE_SDK_URL = 'https://cdn.jsdelivr.net/npm/@cloudflare/realtimekit@2.2.0/dist/browser.js';
const VOICE_SDK_SRI = 'sha384-Hl7G7VjcCICnlMlizaZVbcB1wLZWgdYYSdAigYnePeHkIntFN2gP7SkDcLF+d0OA';
const VOICE_IDLE_MS = 10 * 60 * 1000;     // no mic use and no tap for this long: leave voice (it is billed while connected)
const VOICE_RENEW_BEFORE_MS = 3 * 60 * 1000;
const VOICE = { st: 'off', meeting: null, until: 0, gameEnds: 0, active: Date.now(), ptt: true, held: false, err: '', timer: null, joining: false, talk: new Set(), audios: new Map() };

function voiceClearAudio() {
    for (const entry of VOICE.audios.values()) {
        try { entry.el.pause(); entry.el.srcObject = null; entry.el.remove(); } catch { /* gone */ }
    }
    VOICE.audios.clear();
}
function voiceSyncAudio() {
    const m = VOICE.meeting;
    if (!m || VOICE.st !== 'on') { voiceClearAudio(); return; }
    let list = [];
    try { list = [...m.participants.joined.toArray()]; } catch { list = []; }
    const activeIds = new Set();
    for (const p of list) {
        if (!p || !p.audioEnabled || !p.audioTrack) continue;
        const id = p.id || p.userId || p.name;
        if (!id) continue;
        activeIds.add(id);
        const cur = VOICE.audios.get(id);
        if (cur && cur.track === p.audioTrack) {
            if (cur.el.paused) cur.el.play().catch(() => {});
            continue;
        }
        if (cur) { try { cur.el.pause(); cur.el.srcObject = null; cur.el.remove(); } catch { /* gone */ } }
        try {
            const el = document.createElement('audio');
            el.autoplay = true; el.playsInline = true; el.style.display = 'none';
            el.srcObject = new MediaStream([p.audioTrack]);
            document.body.appendChild(el);
            el.play().catch(() => {});
            VOICE.audios.set(id, { el, track: p.audioTrack });
        } catch { /* MediaStream unavailable in mock */ }
    }
    for (const [id, entry] of [...VOICE.audios.entries()]) {
        if (!activeIds.has(id)) {
            try { entry.el.pause(); entry.el.srcObject = null; entry.el.remove(); } catch { /* gone */ }
            VOICE.audios.delete(id);
        }
    }
}
function voiceUnlockAudio() {
    for (const entry of VOICE.audios.values()) {
        if (entry.el && entry.el.paused) entry.el.play().catch(() => {});
    }
}

// Voice belongs to one room at a time: the online game you are in, else the shared deckbuilding room (16q-deck-room.js). VOICE.room is the one you joined.
const voiceInGame = () => typeof liveInRoom === 'function' && liveInRoom() && (LIVE.status === 'lobby' || LIVE.status === 'playing' || LIVE.status === 'over') && !LIVE.viewer;
function voiceRoom() {
    if (voiceInGame()) return { kind: 'game', path: `/api/rooms/${encodeURIComponent(LIVE.code)}/voice`, token: LIVE.token };
    if (typeof DR === 'object' && DR.joined) return { kind: 'deck', path: `/api/decks/${encodeURIComponent(DR.code)}/voice`, token: DR.token };
    return null;
}
const voiceHere = () => { const r = voiceRoom(); return !!r && (VOICE.st !== 'on' || !VOICE.room || VOICE.room.path === r.path); }; // still in the room whose voice you joined
const voiceTouch = () => { VOICE.active = Date.now(); };
function voiceLoadSdk() {
    if (window.RealtimeKitClient) return Promise.resolve(window.RealtimeKitClient);
    return new Promise((res, rej) => {
        const s = document.createElement('script'); s.src = VOICE_SDK_URL; s.integrity = VOICE_SDK_SRI; s.crossOrigin = 'anonymous';
        s.onload = () => (window.RealtimeKitClient ? res(window.RealtimeKitClient) : rej(new Error('The voice library did not start.')));
        s.onerror = () => rej(new Error('Could not load the voice library. Check your connection.'));
        document.head.appendChild(s);
    });
}
async function voicePass(op) {
    const at = op === 'leave' ? VOICE.room || voiceRoom() : VOICE.room = (VOICE.st === 'on' && VOICE.room) || voiceRoom(); // a pass goes back to the room that gave it
    if (!at) return {};
    const r = await fetch(liveHttp() + at.path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: at.token, op }), keepalive: op === 'leave' });
    let j = {}; try { j = await r.json(); } catch { /* not JSON */ }
    return j;
}
async function voiceJoin() {
    if (VOICE.joining || VOICE.st === 'on') return;
    if (!voiceHere()) { toast('Voice works in an online game or a shared deck room.'); return; }
    VOICE.joining = true; VOICE.err = ''; VOICE.st = 'joining'; voiceDraw();
    try {
        const pass = await voicePass('join');
        if (!pass.ok) { VOICE.st = pass.code === 'month' ? 'resting' : 'off'; VOICE.err = pass.error || 'Voice is not available.'; return; }
        const Client = await voiceLoadSdk();
        const meeting = await Client.init({ authToken: pass.authToken, defaults: { audio: false, video: false } });
        await meeting.join();
        VOICE.meeting = meeting; VOICE.until = pass.until; VOICE.gameEnds = pass.gameEndsAt; VOICE.st = 'on'; VOICE.held = false; VOICE.talk = new Set(); voiceTouch();
        voiceSyncAudio();
        try {
            const onRemote = () => { voiceSyncAudio(); voiceDraw(); };
            meeting.participants.joined.on('participantJoined', onRemote);
            meeting.participants.joined.on('audioUpdate', onRemote);
            meeting.participants.joined.on('participantLeft', onRemote);
        } catch { /* the list is only for display */ }
        try {
            meeting.self.on('audioUpdate', () => voiceDraw());
            meeting.self.on('roomLeft', () => {
                if (VOICE.meeting !== meeting) return;
                VOICE.meeting = null; VOICE.held = false; VOICE.talk = new Set();
                voiceClearAudio(); VOICE.st = 'off'; voiceDraw();
            });
        } catch { /* optional */ }
        try { meeting.participants.active.on('activeSpeaker', p => { VOICE.talk = new Set([p && p.name].filter(Boolean)); voiceDraw(); setTimeout(() => { VOICE.talk = new Set(); voiceDraw(); }, 2500); }); } catch { /* optional */ }
        clearInterval(VOICE.timer); VOICE.timer = setInterval(voiceTick, 15000);
        toast('🎙️ You are in voice. Your microphone is off until you press and hold Talk.');
    } catch (e) {
        VOICE.st = 'off'; VOICE.err = String(e && e.message || e).slice(0, 140); voicePass('leave').catch(() => {});
    } finally { VOICE.joining = false; voiceDraw(); }
}
async function voiceLeave(why) {
    clearInterval(VOICE.timer); VOICE.timer = null;
    const m = VOICE.meeting; VOICE.meeting = null; VOICE.held = false;
    voiceClearAudio();
    if (VOICE.st === 'on' || m) { try { if (m) { try { await m.self.disableAudio(); } catch { /* already off */ } await m.leave(); } } catch { /* gone */ } voicePass('leave').catch(() => {}); }
    VOICE.st = VOICE.st === 'resting' ? 'resting' : 'off'; if (why) VOICE.err = why; voiceDraw();
}
async function voiceMic(on) {
    const m = VOICE.meeting; if (!m) return;
    try { if (on) await m.self.enableAudio(); else await m.self.disableAudio(); voiceTouch(); } catch (e) { VOICE.err = on ? 'Allow the microphone for this page, then try again.' : ''; }
    voiceDraw();
}
const voiceMicOn = () => !!(VOICE.meeting && VOICE.meeting.self && VOICE.meeting.self.audioEnabled);
function voiceTalkDown() { if (VOICE.st !== 'on' || !VOICE.ptt) return; VOICE.held = true; voiceMic(true); }
function voiceTalkUp() { if (VOICE.st !== 'on' || !VOICE.ptt) return; VOICE.held = false; voiceMic(false); }
function voiceTogglePtt() { VOICE.ptt = !VOICE.ptt; if (VOICE.ptt && voiceMicOn()) voiceMic(false); voiceTouch(); voiceDraw(); }
function voiceToggleMute() { if (VOICE.st === 'on') voiceMic(!voiceMicOn()); }
async function voiceTick() {
    if (VOICE.st !== 'on') return;
    if (!voiceHere()) { voiceLeave('The game ended, so voice ended.'); return; }
    if (voiceMicOn()) voiceTouch();
    if (Date.now() - VOICE.active > VOICE_IDLE_MS) { voiceLeave('You were away for 10 minutes, so voice was switched off to save minutes. Tap Join voice to come back.'); return; }
    if (Date.now() >= VOICE.gameEnds) { voiceLeave('Voice here has reached its 2-hour limit. Text chat still works.'); return; }
    if (VOICE.until - Date.now() < VOICE_RENEW_BEFORE_MS && !VOICE.renewing) {
        VOICE.renewing = true;
        try {
            const pass = await voicePass('join').catch(() => ({}));
            if (pass.ok && pass.authToken) {
                VOICE.until = pass.until;
                if (pass.gameEndsAt) VOICE.gameEnds = pass.gameEndsAt;
                // Reconnect SDK session with the freshly minted 30-min token, preserving mic state
                try {
                    const wasHot = voiceMicOn();
                    const oldM = VOICE.meeting;
                    const Client = await voiceLoadSdk();
                    const fresh = await Client.init({ authToken: pass.authToken, defaults: { audio: wasHot, video: false } });
                    await fresh.join();
                    VOICE.meeting = fresh;
                    if (oldM && oldM !== fresh) { try { await oldM.leave(); } catch { /* ignore */ } }
                    voiceSyncAudio();
                    try {
                        const onRemote = () => { voiceSyncAudio(); voiceDraw(); };
                        fresh.participants.joined.on('participantJoined', onRemote);
                        fresh.participants.joined.on('audioUpdate', onRemote);
                        fresh.participants.joined.on('participantLeft', onRemote);
                        fresh.self.on('audioUpdate', () => voiceDraw());
                        fresh.self.on('roomLeft', () => {
                            if (VOICE.meeting !== fresh) return;
                            VOICE.meeting = null; VOICE.held = false; VOICE.talk = new Set();
                            voiceClearAudio(); VOICE.st = 'off'; voiceDraw();
                        });
                    } catch { /* optional */ }
                } catch { /* keep existing session if reconnect fails */ }
                voiceDraw();
            } else if (Date.now() >= VOICE.until) {
                VOICE.st = pass.code === 'month' ? 'resting' : 'on';
                voiceLeave(pass.error || 'Voice ended.');
            }
        } finally { VOICE.renewing = false; }
    }
}
function voiceLeft() { // minutes left in this game's voice, for display
    return Math.max(0, Math.round((VOICE.gameEnds - Date.now()) / 60000));
}
function voicePanel() {
    if (!voiceHere()) { toast('Voice works in an online room.'); return; }
    voiceDraw(true);
}
function voiceDraw(open) {
    if (typeof drRender === 'function' && DR.shown) drRender();
    const btn = document.getElementById('liveVoiceBtn');
    const liveHot = VOICE.st === 'on' && voiceMicOn();
    if (btn) {
        btn.classList.toggle('on', VOICE.st === 'on');
        btn.classList.toggle('speak', liveHot);
        btn.textContent = liveHot ? '🔴' : '🎙️';
        btn.title = liveHot ? 'Mic is LIVE (tap for voice settings)' : VOICE.st === 'on' ? 'In voice (muted)' : 'Voice chat';
    }
    const pttBtn = document.getElementById('livePttBtn');
    if (pttBtn) {
        pttBtn.classList.toggle('hidden', !(VOICE.st === 'on' && VOICE.ptt));
        pttBtn.classList.toggle('speak', liveHot);
    }
    const talkPill = document.getElementById('liveTalkPill');
    if (talkPill) {
        const sp = [...(VOICE.talk || [])];
        talkPill.classList.toggle('hidden', !sp.length || VOICE.st !== 'on');
        if (sp.length) talkPill.textContent = `🔊 ${sp[0].slice(0, 12)}`;
    }
    const host = document.getElementById('sheetHost'), mine = host && host.querySelector('[data-voice]');
    if (!open && !mine) return;
    const names = (() => { try { return [...VOICE.meeting.participants.joined.toArray()].map(p => p.name); } catch { return []; } })();
    const state = VOICE.st === 'on' ? `You are in voice${names.length ? ` with ${esc(names.join(', '))}` : ''}. About ${voiceLeft()} minutes of voice are left.`
        : VOICE.st === 'joining' ? 'Joining voice...' : VOICE.st === 'resting' ? 'Voice chat is resting until next month. Text chat still works.' : 'Voice is not on. Joining uses your microphone only when you talk.';
    const talking = VOICE.talk.size ? `<p class="note">🔊 ${esc([...VOICE.talk].join(', '))} talking</p>` : '';
    const body = `<div data-voice="1"><p class="note">${state}</p>${talking}${VOICE.err ? `<p class="note" style="color:var(--color-warning)">${esc(VOICE.err)}</p>` : ''}<div class="menu-list">`
        + (VOICE.st === 'on'
            ? `${VOICE.ptt
                ? '<button class="btn primary" id="voiceTalk" onpointerdown="voiceTalkDown()" onpointerup="voiceTalkUp()" onpointerleave="voiceTalkUp()">🎙️ Hold to talk (or hold V)</button>'
                : `<button class="btn ${liveHot ? 'danger' : 'primary'}" id="voiceTalk" onclick="voiceToggleMute()">${liveHot ? '🔴 Mic is LIVE — Tap to Mute' : '🔇 Mic is Muted — Tap to Unmute'}</button>`}
               <button class="btn" onclick="voiceTogglePtt()">${VOICE.ptt ? 'Switch to open mic (mute / unmute)' : 'Switch to push-to-talk'}</button>
               <button class="btn" onclick="voiceLeave('')">Leave voice</button>`
            : VOICE.st === 'resting' ? '' : '<button class="btn primary" onclick="voiceJoin()">🎙️ Join voice</button>')
        + `</div><p class="note">Voice goes between players through Cloudflare and is never recorded. Each game, and each shared deck room each day, gets 2 hours of voice. You are switched out after 10 idle minutes.</p></div>`;
    menuSheet('🎙️ Voice chat', body);
}
document.addEventListener('keydown', e => { if (e.key && e.key.toLowerCase() === 'v' && !e.repeat && VOICE.st === 'on' && VOICE.ptt && !/INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || '')) voiceTalkDown(); });
document.addEventListener('keyup', e => { if (e.key && e.key.toLowerCase() === 'v' && VOICE.st === 'on' && VOICE.ptt) voiceTalkUp(); });
window.addEventListener('blur', () => { if (VOICE.held) voiceTalkUp(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && VOICE.held) voiceTalkUp(); });
window.addEventListener('pagehide', () => { if (VOICE.st === 'on') voicePass('leave').catch(() => {}); });
document.addEventListener('pointerdown', () => { if (VOICE.st === 'on') { voiceTouch(); voiceUnlockAudio(); } }, true);

// the button lives in the dock the chat already made
(function () {
    const base = liveDockUpdate;
    liveDockUpdate = function () {
        base.apply(this, arguments);
        const el = document.getElementById('liveDock'); if (!el) return;
        let tp = document.getElementById('liveTalkPill');
        if (!tp) { tp = document.createElement('span'); tp.id = 'liveTalkPill'; tp.className = 'live-talk-pill hidden'; el.appendChild(tp); }
        let ptt = document.getElementById('livePttBtn');
        if (!ptt) {
            ptt = document.createElement('button'); ptt.type = 'button'; ptt.id = 'livePttBtn';
            ptt.className = 'live-chat-btn live-ptt-btn hidden';
            ptt.textContent = 'Hold'; ptt.title = 'Press and hold to talk';
            ptt.setAttribute('aria-label', 'Hold to talk');
            ptt.onpointerdown = (e) => { e.preventDefault(); voiceTalkDown(); };
            ptt.onpointerup = () => voiceTalkUp();
            ptt.onpointercancel = () => voiceTalkUp();
            ptt.onpointerleave = () => { if (VOICE.held) voiceTalkUp(); };
            el.appendChild(ptt);
        }
        let b = document.getElementById('liveVoiceBtn');
        if (!b) { b = document.createElement('button'); b.type = 'button'; b.id = 'liveVoiceBtn'; b.className = 'live-chat-btn live-voice-btn'; b.setAttribute('aria-label', 'Voice chat'); b.textContent = '🎙️'; b.onclick = voicePanel; el.appendChild(b); }
        b.classList.toggle('hidden', !voiceInGame());
        if (!voiceHere() && VOICE.st === 'on') voiceLeave('');
        voiceDraw();
    };
})();
