// Live play extras (live-play redesign, 2026-12-11, owner: "I want all of these"): take-back requests, deals between two people, and the priority line.
// Everything here travels as ordinary decisions through the room (the server stores any JSON), so a rejoined or replayed game sees the same thing.

// ---- Take-back -------------------------------------------------------------------------------------------------------------------------------------
// A player asks to undo their own last move: { k:'ur', to: <seq of that move> }. The other player answers { k:'ua', ref: <seq of the request>, yes }.
// A yes voids every stored decision from that move up to the answer, and both browsers rebuild the game from what is left (the same rebuild a closed page uses).
// liveEffective() is the one place that knows how: replays, rejoins and the replay viewer all go through it.
function liveEffective(list) {
    const arr = (list || []).slice().sort((a, b) => a.seq - b.seq), reqs = new Map(), ranges = [];
    for (const x of arr) { if (x.d && x.d.k === 'ur') reqs.set(x.seq, x); }
    for (const x of arr) {
        if (!x.d || x.d.k !== 'ua' || !x.d.yes) continue;
        const r = reqs.get(x.d.ref);
        if (r && r.from !== x.from && Number.isInteger(r.d.to) && r.d.to < r.seq) ranges.push([r.d.to, x.seq]);
    }
    if (!ranges.length) return arr;
    return arr.filter(x => !ranges.some(([a, b]) => x.seq >= a && x.seq <= b));
}
const LIVE_ACT_WORDS = { humanPlayLand: 'playing a land', humanCast: 'casting a spell', humanCastBack: 'casting a spell', humanCastAlt: 'casting a spell', humanCastAs: 'casting a spell', humanActivate: 'using an ability', humanEquip: 'equipping', goToCombat: 'going to combat', confirmAttack: 'attacking', confirmBlocks: 'blocking', endMyTurn: 'ending the turn', dealDamage: 'dealing damage', throughCombat: 'skipping combat', passPriority: 'passing priority', tapForMana: 'tapping mana', autoPayRest: 'paying' };
// The move this player can still take back: their latest action, as long as the other player has not made a decision since
function liveTakeBackStart() {
    if (!liveIsLive() || LIVE.viewer || G.over) return null;
    const log = LIVE.log.slice().sort((a, b) => a.seq - b.seq);
    let mineAt = -1;
    for (let i = log.length - 1; i >= 0; i--) { const x = log[i]; if (x.from === LIVE.seat && x.d && x.d.k === 'a') { mineAt = i; break; } }
    if (mineAt < 0) return null;
    for (let i = mineAt + 1; i < log.length; i++) { const x = log[i]; if (x.from !== LIVE.seat && x.d && ['a', 'p', 'c', 't'].includes(x.d.k)) return null; }
    if (LIVE.undoReq && Date.now() - LIVE.undoReq.at < 60000) return null;
    return log[mineAt];
}
function liveAskTakeBack() {
    const m = liveTakeBackStart();
    if (!m) { toast('Nothing to take back: the other player has already moved, or you have not moved yet.'); return; }
    const others = (LIVE.players || []).filter(p => p.seat !== LIVE.seat && G.players[p.seat] && !G.players[p.seat].isAI && !G.players[p.seat].out);
    if (others.length !== 1) { toast('Take-backs work when one other person is at the table.'); return; }
    LIVE.undoReq = { at: Date.now(), to: m.seq };
    liveSendDec({ k: 'ur', to: m.seq, s: LIVE.seat });
    toast(`Asked ${G.players[others[0].seat].name} to let you take back ${LIVE_ACT_WORDS[m.d.fn] || 'your last move'}.`);
    closeSheet && closeSheet();
}
function liveOnUndoMsg(m) {
    const d = m.d || {};
    if (d.k === 'ur') {
        if (m.from === LIVE.seat || LIVE.viewer || !LIVE.on || LIVE.loading) return;
        const was = LIVE.log.find(x => x.seq === d.to), what = LIVE_ACT_WORDS[was && was.d && was.d.fn] || 'their last move', who = G.players[m.from] ? G.players[m.from].name : 'The other player';
        const ref = m.seq;
        if (typeof showModal === 'function') showModal(`<h2>↶ Take back?</h2><p>${esc(who)} asks to take back ${esc(what)}. If you say yes, the game goes back to just before it.</p><div class="row" style="margin-top:10px; gap:8px;"><button class="btn primary" onclick="liveAnswerTakeBack(${ref}, true)">Yes, take it back</button><button class="btn" onclick="liveAnswerTakeBack(${ref}, false)">No</button></div>`);
    } else if (d.k === 'ua') {
        const req = LIVE.log.find(x => x.seq === d.ref && x.d && x.d.k === 'ur');
        if (!req || req.from === m.from) return;
        if (d.yes) { toast('Taking the move back: rebuilding the game...'); setTimeout(() => liveReloadInto(LIVE.code), 400); }
        else if (req.from === LIVE.seat) { toast('They would rather keep it.'); LIVE.undoReq = null; }
    }
}
function liveAnswerTakeBack(ref, yes) {
    if (typeof closeModal === 'function') closeModal();
    liveSendDec({ k: 'ua', ref, yes: !!yes });
}

// ---- Stops ----------------------------------------------------------------------------------------------------------------------------------------
// Protocol 5 (cfg.pv >= 5): every person gets a chance to respond at the end step and inside combat, and each seat can ask to be stopped whenever the other player puts
// something on the stack. The choice is a decision ({k:'sp', end, all}) carried out at the same point on every browser (the first time the game stands waiting
// for a person, like a table-talk message), so both games stop in the same places. Older games (pv 4) keep their no-stops behaviour so their stored moves still replay.
const liveStopsOn = () => !!(typeof liveIsLive === 'function' && liveIsLive() && LIVE.cfg && LIVE.cfg.pv >= 5);
function liveStopOf(seat, which) {
    const s = (LIVE.stops || {})[seat];
    if (which === 'end') return !s || s.end !== false; // end-step and combat stops: on unless the seat turned them off
    return !!(s && s.all); // "always ask me when the other player casts": off unless asked for
}
function liveStopsSet(end, all) {
    if (!liveIsLive() || LIVE.viewer) return;
    liveSendDec({ k: 'sp', end: !!end, all: !!all });
    toast('Stops changed: they start at the next point where the game waits.');
}
function liveStopsApply(d, from) {
    LIVE.stops = LIVE.stops || {};
    LIVE.stops[from] = { end: d.end !== false, all: !!d.all };
}
function liveStopsPanel() {
    const mine = (LIVE.stops || {})[LIVE.seat] || { end: true, all: false };
    showModal(`<h2>✋ Stops</h2><p class="note">A stop is where the game waits for you to say whether you want to respond. Only your own stops change; the other player has theirs.</p>
        <div class="menu-list">
        <label style="display:flex; gap:8px; align-items:center;"><input type="checkbox" id="spEnd" ${mine.end !== false ? 'checked' : ''}> Stop at the end of turns and in combat when I could respond</label>
        <label style="display:flex; gap:8px; align-items:center;"><input type="checkbox" id="spAll" ${mine.all ? 'checked' : ''}> Always ask me before the other player's spell resolves, even if I have nothing to cast</label></div>
        <div class="row" style="margin-top:10px; gap:8px;"><button class="btn primary" onclick="liveStopsSet(document.getElementById('spEnd').checked, document.getElementById('spAll').checked); closeModal();">Save</button><button class="btn" onclick="closeModal()">Cancel</button></div>`);
}
