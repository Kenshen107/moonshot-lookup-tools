// Spellslinger Duels - the replay viewer (2026-12-10, owner's plan: item 1 after rejoin). Watch a stored game of people from its start: step through it move by move,
// jump, play it on, or see it from another seat. It rebuilds the game with liveReplayGame (16f-replay.js) and feeds the stored decisions in as you go; going back
// rebuilds from the start up to that point. Read only: clicks on the table do nothing, and a replay never touches coins, wins or the leaderboards.
// Where a game comes from: a file saved from the hub (tests/hub_fetch.js writes one game per line) or a single .json record; the hub itself (needs the hub key, typed
// in this tab only, never saved); or the last three online games played on this device (kept when a game ends). Games against the computer are stored as a play log
// without the decisions, so they can't be replayed: only games between people carry them.
const VIEW = { on: false, rec: null, dec: [], marks: [0], k: 0, idx: 0, seat: 0, timer: null, busy: false, files: [] };

// Keep the last three online games on this device, so you can watch the game you just played without any key
function liveSaveRecent(result) {
    try {
        if (!LIVE.log || !LIVE.log.length || LIVE.viewer) return;
        const rec = { id: `${LIVE.code}-${Date.now().toString(36)}`, at: Date.now(), code: LIVE.code, cfg: LIVE.cfg, infos: LIVE.infos, players: (LIVE.players || []).map(p => ({ seat: p.seat, name: p.name })), decisions: LIVE.log.map(({ seq, from, d }) => ({ seq, from, d })), result: result || null };
        store.set('liveRecent', [rec, ...(store.get('liveRecent', []) || [])].slice(0, 3));
    } catch (e) { /* storage full: not worth stopping the game for */ }
}
const viewResultText = r => (r && r.reason ? r.reason : '');
const viewDate = t => { try { return new Date(t).toLocaleString(); } catch (e) { return ''; } };

function replayPanel() {
    const recent = store.get('liveRecent', []) || [];
    showModal(`<h2>🎞️ Replay a game</h2>
        <p class="note">Watch a saved online game move by move. Only games between people can be replayed (they are stored with every move).</p>
        ${recent.length ? `<p class="note" style="margin:8px 0 2px;"><strong>Your recent online games</strong></p><ul style="list-style:none; padding:0; margin:0;">${recent.map((g, i) => `<li style="margin:4px 0;">${esc(viewDate(g.at))} · ${esc((g.players || []).map(p => p.name).join(' vs '))} · ${g.decisions.length} moves ${esc(viewResultText(g.result))} <button class="btn" onclick="viewOpenRecent(${i})">Watch</button> <button class="btn" onclick="viewSaveFile(${i})">Save file</button></li>`).join('')}</ul>` : ''}
        <p class="note" style="margin:10px 0 2px;"><strong>From a file</strong> (a game saved from the hub, .json or .jsonl)</p>
        <input type="file" id="viewFile" accept=".json,.jsonl,application/json,text/plain" onchange="viewFilePicked(this)">
        <p class="note" style="margin:10px 0 2px;"><strong>From the hub</strong> (needs the hub key; it stays in this tab only)</p>
        <div class="row" style="gap:6px; flex-wrap:wrap;"><input type="password" id="viewKey" placeholder="Hub key" autocomplete="off" style="width:150px;" value="${esc(viewKeyGet())}"><input type="text" id="viewId" placeholder="Game id (optional)" style="width:190px;"><button class="btn" onclick="viewHubGo()">Open or list</button></div>
        <div id="viewList"></div>
        <p class="note" id="viewNote" style="margin-top:8px;"></p>
        <div class="row" style="margin-top:8px;"><button class="btn" onclick="closeModal()">Close</button></div>`);
}
function viewKeyGet() { try { return sessionStorage.getItem('hubKeyView') || ''; } catch (e) { return ''; } }
function viewNote(t) { const n = $('viewNote'); if (n) n.textContent = t; }
function viewOpenRecent(i) { const g = (store.get('liveRecent', []) || [])[i]; if (g) viewOpen(g); }
function viewSaveFile(i) {
    const g = (store.get('liveRecent', []) || [])[i]; if (!g) return;
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(g)], { type: 'application/json' })); a.download = `spellslinger-game-${g.code || 'online'}-${g.id}.json`; document.body.appendChild(a); a.click(); a.remove();
}
function viewFilePicked(input) {
    const f = input.files && input.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = () => {
        const recs = [];
        String(r.result).split('\n').forEach(line => { line = line.trim(); if (!line) return; try { const o = JSON.parse(line); if (Array.isArray(o)) recs.push(...o); else recs.push(o); } catch (e) { /* a line that is not JSON */ } });
        if (!recs.length) { try { const o = JSON.parse(r.result); recs.push(...(Array.isArray(o) ? o : [o])); } catch (e) { /* not JSON at all */ } }
        const ok = recs.filter(x => x && Array.isArray(x.decisions) && x.decisions.length);
        VIEW.files = ok;
        if (!ok.length) { viewNote(recs.length ? 'None of the games in that file has stored moves (games against the computer are kept as a play log only).' : 'That file is not a saved game.'); return; }
        if (ok.length === 1) { viewOpen(ok[0]); return; }
        $('viewList').innerHTML = `<ul style="list-style:none; padding:0; margin:6px 0;">${ok.slice(0, 60).map((g, i) => `<li style="margin:3px 0;">${esc(g.id || '')} · ${(g.decisions || []).length} moves · ${esc(viewResultText(g.result))} <button class="btn" onclick="viewOpen(VIEW.files[${i}])">Watch</button></li>`).join('')}</ul>`;
        viewNote(`${ok.length} games with stored moves in that file.`);
    };
    r.readAsText(f);
}
async function viewHubFetch(path) {
    const key = ($('viewKey') && $('viewKey').value.trim()) || viewKeyGet();
    try { sessionStorage.setItem('hubKeyView', key); } catch (e) { /* storage blocked */ }
    const r = await fetch(liveHttp() + path, { headers: { Authorization: 'Bearer ' + key } });
    if (r.status === 401) throw new Error('The hub says no: wrong key.');
    if (r.status === 503) throw new Error('Reading the hub is switched off (no key set on the server).');
    if (!r.ok) throw new Error('The hub answered ' + r.status + '.');
    return r.json();
}
async function viewHubGo() {
    const id = $('viewId').value.trim();
    try {
        viewNote('Asking the hub...');
        if (id) { viewOpen(await viewHubFetch('/api/games/' + encodeURIComponent(id))); return; }
        const list = await viewHubFetch('/api/games?source=live&limit=25');
        $('viewList').innerHTML = (list.games || []).length ? `<ul style="list-style:none; padding:0; margin:6px 0;">${list.games.map(g => `<li style="margin:3px 0;">${esc(viewDate(g.ts))} · ${g.seats} seats · ${g.turns || '?'} turns <button class="btn" onclick="viewHubOpen('${esc(g.id)}')">Watch</button></li>`).join('')}</ul>` : '';
        viewNote((list.games || []).length ? 'The newest online games in the hub:' : 'No online games in the hub yet.');
    } catch (e) { viewNote(e.message || String(e)); }
}
async function viewHubOpen(id) { try { viewNote('Getting the game...'); viewOpen(await viewHubFetch('/api/games/' + encodeURIComponent(id))); } catch (e) { viewNote(e.message || String(e)); } }

// Steps: the state just before each action, with that action's questions and answers going in together
function viewMarks(dec) {
    const m = [0];
    dec.forEach((x, i) => { if (i > 0 && ['a', 'c', 't'].includes(x.d.k) && m[m.length - 1] !== i) m.push(i); });
    if (m[m.length - 1] !== dec.length) m.push(dec.length);
    return m;
}
async function viewOpen(rec) {
    if (LIVE.on && !VIEW.on && G && !G.over) { toast('Finish or leave your online game first.'); return; }
    const dec = ((rec && rec.decisions) || []).filter(x => x && x.d).sort((a, b) => a.seq - b.seq);
    const infos = (rec && rec.infos) || liveRecInfos(rec || {});
    if (!dec.length || !rec.cfg || !Number.isFinite(rec.cfg.seed) || !infos.length || infos.some(x => !x.info || !x.info.deck)) { viewNote('That game has no stored moves, seed or decks, so it can\'t be replayed.'); return; }
    if (VIEW.on) viewStop();
    VIEW.on = true; VIEW.rec = { ...rec, infos }; VIEW.dec = dec; VIEW.marks = viewMarks(dec); VIEW.k = 0; VIEW.idx = 0; VIEW.seat = 0;
    LIVE.viewer = true; LIVE.seat = 0; LIVE.ws = null; LIVE.code = rec.code || '';
    LIVE.players = (rec.players || infos.map((x, i) => ({ seat: x.seat, name: `Player ${i + 1}` }))).map((p, i) => ({ seat: p.seat !== undefined ? p.seat : i, name: p.name || `Player ${i + 1}`, ready: true, connected: false }));
    closeModal();
    const res = await liveReplayGame(VIEW.rec, { upTo: 0 });
    if (!res.ok) { viewFail(res.error); return; }
    viewShow();
}
function viewFail(msg) { viewStop(); showModal(`<h2>Could not replay this game</h2><p class="note">${esc(msg)}</p><p class="note">A game can only be replayed by the same version of the game that played it.</p><div class="row"><button class="btn" onclick="closeModal()">Close</button></div>`); }
async function viewGoto(k) {
    if (!VIEW.on || VIEW.busy) return;
    k = Math.max(0, Math.min(VIEW.marks.length - 1, k));
    if (k === VIEW.k) { viewShow(); return; }
    VIEW.busy = true; viewShow('Working...');
    const mark = VIEW.marks[k];
    try {
        if (mark >= VIEW.idx && G && !G.over) { // forward: carry on from here
            liveFast(true);
            VIEW.dec.slice(VIEW.idx, mark).forEach(m => { LIVE.log.push(m); liveFeed(m, true); });
            const r = await liveReplayRun(20000);
            liveFast(false);
            if (!r.ok) throw new Error(r.error);
        } else { // backward (or the game already ended): rebuild from the start up to there
            const r = await liveReplayGame(VIEW.rec, { upTo: mark });
            if (!r.ok) throw new Error(r.error);
        }
        VIEW.idx = mark; VIEW.k = k;
    } catch (e) { VIEW.busy = false; viewFail(e.message || String(e)); return; }
    VIEW.busy = false; viewShow();
}
function viewStop() { clearInterval(VIEW.timer); VIEW.timer = null; }
async function viewPlayToggle() {
    if (VIEW.timer) { viewStop(); viewShow(); return; }
    if (VIEW.k >= VIEW.marks.length - 1) await viewGoto(0); // played to the end: start again
    VIEW.timer = setInterval(async () => { if (VIEW.busy) return; if (VIEW.k >= VIEW.marks.length - 1) { viewStop(); viewShow(); return; } await viewGoto(VIEW.k + 1); }, 1100);
    viewShow();
}
function viewSeat(i) { VIEW.seat = Number(i) || 0; viewShow(); }
function viewClose() {
    viewStop(); VIEW.on = false; LIVE.viewer = false;
    if (G) G.over = true;
    liveFast(false); LIVE.on = false; GAME_RNG = null;
    const b = $('replayBar'); if (b) b.remove();
    const s = $('liveSeatBanner'); if (s) s.remove();
    if (typeof leaveGame === 'function') leaveGame();
}
function viewShow(busyText) {
    if (!VIEW.on) return;
    LIVE.seat = VIEW.seat;
    if (typeof renderGame === 'function' && G) renderGame();
    let bar = $('replayBar');
    if (!bar) { bar = document.createElement('div'); bar.id = 'replayBar'; bar.className = 'replay-bar'; document.body.appendChild(bar); }
    const last = VIEW.marks.length - 1, P = G && G.players && G.players[G.active];
    const where = busyText || (G ? `Move ${VIEW.k}/${last} · turn ${G.turn}${P ? ` · ${P.name}'s ${G.phase || 'turn'}` : ''}${G.over ? ' · game over' : ''}` : '');
    bar.innerHTML = `<button class="btn" onclick="viewGoto(0)" aria-label="To the start" title="To the start">⏮</button><button class="btn" onclick="viewGoto(VIEW.k - 1)" aria-label="Back one move" title="Back one move">◀</button><button class="btn primary" onclick="viewPlayToggle()" aria-label="${VIEW.timer ? 'Pause' : 'Play'}">${VIEW.timer ? '⏸' : '▶'}</button><button class="btn" onclick="viewGoto(VIEW.k + 1)" aria-label="Forward one move" title="Forward one move">▶|</button><button class="btn" onclick="viewGoto(${last})" aria-label="To the end" title="To the end">⏭</button>
        <input type="range" min="0" max="${last}" value="${VIEW.k}" onchange="viewGoto(Number(this.value))" aria-label="Move" style="flex:1 1 120px; min-width:90px;"><span class="note" id="viewWhere">${esc(where)}</span>
        <label class="note" style="display:flex; gap:4px; align-items:center;">View as <select onchange="viewSeat(this.value)">${(G ? G.players : []).map((p, i) => `<option value="${i}" ${i === VIEW.seat ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label><button class="btn" onclick="viewClose()" aria-label="Close the replay">✕</button>`;
}

// A replay never pays out: the game-over step of an online game would give coins and a win or loss to the names in it
liveWrap('endFriendGame', f => function (winner, reason) {
    if (!LIVE.viewer) return f.apply(this, arguments);
    log(`Game over: ${reason}`); window.lastResult = { winner, reason, turns: G.turn }; viewShow();
});
