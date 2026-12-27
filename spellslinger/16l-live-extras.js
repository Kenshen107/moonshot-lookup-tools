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
    if (which === 'end' || which === 'combat') return !s || s.end !== false; // end-step and combat stops: on unless the seat turned them off
    if (which === 'upkeep') return !!(s && s.upkeep);
    return !!(s && s.all); // "always ask me when the other player casts": off unless asked for
}
function liveStopsSet(end, all) {
    if (!liveIsLive() || LIVE.viewer) return;
    liveSendDec({ k: 'sp', end: !!end, all: !!all });
    if (typeof authIsOn === 'function' && authIsOn()) liveStopsApply({ end: !!end, all: !!all }, LIVE.seat); // the server keeps the real one; this is what the panel shows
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

// ---- Deals between two people ---------------------------------------------------------------------------------------------------------------------
// The deals of a pod are made with computer players. Two people at a table (a duel included) make them like this: one proposes ({k:'dl', to, type}), the other answers
// ({k:'da', ref: <seq of the proposal>, yes}); a yes makes the deal at the same point on every browser, and from then on it is the same deal the computer's are: attacking
// a peace partner asks "break the deal?", it is logged, and it runs out when the one who proposed starts their next turn.
const LIVE_DEAL_TYPES = ['peace', 'spare'];
function liveDealPeers() { return (LIVE.players || []).filter(p => p.seat !== LIVE.seat && G && G.players[p.seat] && !G.players[p.seat].isAI && !G.players[p.seat].out); }
function liveDealsPanel() {
    if (!liveIsLive() || LIVE.viewer || G.over) return;
    const mine = (typeof dealsOf === 'function' ? dealsOf(LIVE.seat) : []).map(d => { const o = G.players[d.a === LIVE.seat ? d.b : d.a]; return `<li>${DEAL_TYPES[d.type].emoji} ${DEAL_TYPES[d.type].name} with <b>${esc(o.name)}</b></li>`; }).join('');
    const peers = liveDealPeers();
    showModal(`<h2>🤝 Make a deal</h2><p class="note">A deal lasts until the end of the round: it runs out when the one who proposed it starts their next turn. Break one and it is written in the game log. The other player decides; nothing is forced.</p>
        ${mine ? `<p><b>Active deals</b></p><ul class="deal-active">${mine}</ul>` : ''}
        ${peers.length ? peers.map(p => `<div class="panel" style="margin:8px 0;"><b>${esc(G.players[p.seat].name)}</b><div class="row" style="flex-wrap:wrap; gap:6px; margin-top:6px;">${LIVE_DEAL_TYPES.map(t => `<button class="btn small" title="${esc(DEAL_TYPES[t].desc)}" onclick="liveDealPropose(${p.seat}, '${t}')">${DEAL_TYPES[t].emoji} ${DEAL_TYPES[t].name}</button>`).join('')}</div></div>`).join('') : '<p class="note">There is nobody else to make a deal with.</p>'}
        <div class="row" style="justify-content:center; margin-top:10px;"><button class="btn" onclick="closeModal()">Close</button></div>`);
}
function liveDealPropose(seat, type) {
    if (!LIVE_DEAL_TYPES.includes(type) || !liveIsLive() || LIVE.viewer) return;
    if (dealBetween(LIVE.seat, seat, type)) { toast('You already have that deal.'); return; }
    liveSendDec({ k: 'dl', to: seat, type });
    closeModal();
    toast(`Asked ${G.players[seat].name} for a ${DEAL_TYPES[type].name.toLowerCase()} deal.`);
}
function liveOnDealMsg(m) {
    const d = m.d || {};
    if (d.k === 'dl') {
        if (m.from === LIVE.seat || d.to !== LIVE.seat || LIVE.viewer || !LIVE.on || LIVE.loading || !DEAL_TYPES[d.type]) return;
        const who = G.players[m.from] ? G.players[m.from].name : 'The other player';
        showModal(`<h2>🤝 ${esc(who)} offers a deal</h2><p><b>${DEAL_TYPES[d.type].emoji} ${esc(DEAL_TYPES[d.type].name)}</b>: ${esc(DEAL_TYPES[d.type].desc.replace(/my next turn/, `${who}'s next turn`))}</p><div class="row" style="margin-top:10px; gap:8px;"><button class="btn primary" onclick="liveDealAnswer(${m.seq}, true)">Accept</button><button class="btn" onclick="liveDealAnswer(${m.seq}, false)">No deal</button></div>`);
    } else if (d.k === 'da' && !d.yes) {
        const req = LIVE.log.find(x => x.seq === d.ref && x.d && x.d.k === 'dl');
        if (req && req.from === LIVE.seat && !LIVE.loading) toast(`${G.players[m.from] ? G.players[m.from].name : 'They'} said no to the deal.`);
    }
}
function liveDealAnswer(ref, yes) { if (typeof closeModal === 'function') closeModal(); liveSendDec({ k: 'da', ref, yes: !!yes }); }
// Carried out at the same point everywhere: the deal exists from here on
function liveDealApply(d, from) {
    const req = LIVE.log.find(x => x.seq === d.ref && x.d && x.d.k === 'dl');
    if (!req || req.from === from || req.d.to !== from) return;
    const A = G.players[req.from], B = G.players[from];
    if (!A || !B || A.out || B.out || !LIVE_DEAL_TYPES.includes(req.d.type) || dealBetween(A.i, B.i, req.d.type)) return;
    makeDeal(A, B, req.d.type);
    if (typeof renderGame === 'function' && !LIVE.fast) renderGame();
}
