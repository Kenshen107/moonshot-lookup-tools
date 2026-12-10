// Spellslinger Duels - fast replay of a stored list of decisions (2026-12-10).
// Built for rejoining a live game (and the computer taking a seat); the replay viewer, "resume against the computer" and bug reports use the same function.
//
// A live game is fully described by its setup (the seed and the decks) and the ordered list of decisions the players made (see 16b-live.js and the room server).
// liveReplayGame(rec) builds the game again from the setup and feeds the stored decisions in, as fast as the engine can run: no waiting (sleep() returns at once while
// window.__LIVE_FAST is set), no drawing (renderGame is skipped), no sounds or messages. When it stops, the game stands exactly where it stood after the last stored
// decision, waiting for the next one: with live play carrying on from there, or left paused for a viewer.
//
//   rec  = { cfg: { seed, bots, format, ... }, infos: [{ seat, info: { deck } }], decisions: [{ seq, from, d }] }   (a hub record works too: players[].deck gives the infos)
//   opts = { upTo: how many decisions to use (default all), maxMs: give up when nothing moves for this long (default 20000), keepFast: leave the fast mode on }
//   returns { ok, error, applied, total, warn }
// A replay needs the same card data as the original (cards load by id from Scryfall, as for a live start) and the same game build. If the game and the stored decisions
// disagree (a build that plays differently), it stops and says where, instead of hanging.
function liveRecInfos(rec) { return (rec.players || []).map((p, i) => ({ seat: p.seat !== undefined ? p.seat : i, info: { deck: p.deck } })); }
const liveYield = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
function liveFast(on) { LIVE.fast = !!on; LIVE.replaying = !!on; window.__LIVE_FAST = !!on; }

// Runs the game until it has used every fed decision and stands waiting
async function liveReplayRun(maxMs) {
    maxMs = maxMs || 20000;
    let idle = 0, sig = '', last = Date.now();
    for (;;) {
        if (G && G.over) return { ok: true };
        if (G) liveSample();
        if (G && liveStep()) { idle = 0; last = Date.now(); await liveYield(); continue; }
        await liveYield();
        const s = G ? liveSig() : '';
        if (s === sig) idle++; else { idle = 0; sig = s; last = Date.now(); }
        if (!LIVE.queue.length && idle >= 6) return { ok: true };
        if (Date.now() - last > maxMs) {
            const h = LIVE.queue[0];
            return { ok: false, error: `The replay got stuck on decision ${h && h.seq} (${h ? h.d.k + (h.d.fn ? ' ' + h.d.fn : '') : 'none'}) at turn ${G && G.turn}, ${G && G.phase}: the game and the stored moves disagree.` };
        }
    }
}
async function liveReplayGame(rec, opts = {}) {
    const all = (rec.decisions || []).slice().sort((a, b) => a.seq - b.seq);
    const dec = opts.upTo === undefined ? all : all.slice(0, opts.upTo);
    LIVE.infos = rec.infos || liveRecInfos(rec); LIVE.cfg = rec.cfg || {};
    if (!LIVE.players || !LIVE.players.length) LIVE.players = (rec.players || []).map((p, i) => ({ seat: i, name: p.name || `Player ${i + 1}`, ready: true, connected: false }));
    LIVE.logTakes = new Set(dec.filter(x => x.d && x.d.k === 't').map(x => x.d.seat));
    const out = { ok: true, error: '', applied: dec.length, total: all.length, warn: '' };
    liveFast(true);
    try {
        await liveBegin({
            preload() { LIVE.log = dec.slice(); LIVE.seqSeen = new Set(dec.map(x => x.seq)); LIVE.nextSeq = Math.max(LIVE.nextSeq || 0, ...dec.map(x => x.seq + 1), 0); LIVE.buffered.forEach(m => { LIVE.seqSeen.add(m.seq); LIVE.log.push(m); }); dec.forEach(m => liveFeed(m, true)); },
            async drive() { Object.assign(out, await liveReplayRun(opts.maxMs)); }
        });
        const maxN = Math.max(-1, ...dec.filter(x => x.d && x.d.k === 'p').map(x => x.d.n));
        if (out.ok && !(G && G.over) && LIVE.nPrompt <= maxN) out.warn = `Stored answers up to question ${maxN} but the game only asked ${LIVE.nPrompt} questions.`;
    } catch (e) { out.ok = false; out.error = String((e && e.message) || e); console.error(e); }
    if (!opts.keepFast) liveFast(false);
    return out;
}

// Back at the table after a closed page: the room has sent every stored decision; rebuild the game and carry on from there
// Opens this page again on the release a game was started on (Phase 2: stored builds, see 00-storage.js). Same address, so saves and seat tokens are still there.
function liveBuildGo(id) {
    if (!id || !LIVE.code || window.__BUILD) return false;
    try { if (typeof toast === 'function') toast('This game was started on an older version. Opening that version...'); } catch (e) { /* no toast yet */ }
    const base = location.href.split('#')[0].split('?')[0];
    try { if (typeof STORAGE !== 'undefined' && STORAGE.flush) STORAGE.flush(); } catch (e) { /* the saves are written on the way out anyway */ }
    setTimeout(() => { location.href = `${base}?build=${encodeURIComponent(id)}&join=${encodeURIComponent(LIVE.code)}`; }, 700);
    return true;
}
async function liveResumeGo() {
    const r = LIVE.resume; LIVE.resume = null;
    if (!r) return;
    { // a game started on other game files than this page's cannot be rebuilt here: open the release it started on instead of trying
        const gc0 = LIVE.cfg && LIVE.cfg.code;
        if (gc0 && !window.__BUILD && !window.__BUILD_FAILED && typeof liveCodeHash === 'function') {
            try { await Promise.race([liveCodeHash(), new Promise(r => setTimeout(r, 3000))]); } catch (e) { /* no fingerprint */ }
            if (LIVE.codeHash && gc0 !== LIVE.codeHash && liveBuildGo(gc0)) return;
        }
    }
    const dec = r.log.slice().sort((a, b) => a.seq - b.seq);
    showModal(`<h2>Catching up...</h2><p class="loading">Replaying ${dec.length} move${dec.length === 1 ? '' : 's'}...</p>`);
    const res = await liveReplayGame({ cfg: LIVE.cfg, infos: LIVE.infos, decisions: dec });
    LIVE.loading = false;
    if (!res.ok) {
        LIVE.on = false;
        try { if (typeof liveCodeHash === 'function') await Promise.race([liveCodeHash(), new Promise(r => setTimeout(r, 3000))]); } catch (e) { /* no fingerprint: the report says so */ }
        if (typeof liveStuckReport === 'function') liveStuckReport(res, dec); // the room logs what this browser saw
        const gc = LIVE.cfg && LIVE.cfg.code, other = !!(gc && LIVE.codeHash && gc !== LIVE.codeHash);
        showModal(`<h2>Could not catch up</h2><p class="note">${esc(res.error)}</p>
            <p class="note">${other ? 'This page runs different game files from the ones this game was started with, so it cannot rebuild it. Open the newest copy of the page and try again. If the game was started on an older copy, ask the host to start a new one.' : 'The room still has the game. A page that was open before an update plays by older rules; the newest copy may fix it. Details were sent to the room so the cause can be found.'}</p>
            <div class="row" style="gap:8px; flex-wrap:wrap;">${other && !window.__BUILD ? `<button class="btn primary" onclick="liveBuildGo('${esc(LIVE.cfg.code)}')">📦 Open the version this game started on</button>` : ''}<button class="btn ${other && !window.__BUILD ? '' : 'primary'}" onclick="liveReloadInto(LIVE.code)">🔄 Reload with the newest files and try again</button><button class="btn" onclick="liveLeave(); closeModal();">Close</button></div>`);
        return;
    }
    LIVE.buffered.splice(0).forEach(m => liveFeed(m, false));
    closeModal();
    if (typeof renderGame === 'function') renderGame();
    liveSeatBanner();
    liveDrive();
}

// The Play online window lists the games this device has a seat in
async function liveFillResume() {
    const el = $('liveResume'), gs = store.get('liveGames', []) || [];
    if (!el || !gs.length || !liveServer()) return;
    const rows = [];
    for (const g of gs) {
        try {
            const p = await (await fetch(`${liveHttp()}/api/rooms/${g.code}?token=${encodeURIComponent(liveTokenGet(g.code))}`)).json();
            if (!p.exists || p.status === 'over' || p.mine === undefined) { liveForget(g.code); continue; }
            const names = (p.players || []).map(x => esc(x.name)).join(', ');
            rows.push(`<li style="margin:4px 0;"><strong style="letter-spacing:.12em;">${esc(g.code)}</strong> · ${p.status === 'playing' ? 'game in progress' : 'waiting to start'} · ${names} <button class="btn" onclick="liveResumeClick('${esc(g.code)}', '${esc(g.name || '')}')">${p.status === 'playing' ? (p.taken ? 'Watch' : 'Resume') : 'Rejoin'}</button> <button class="btn" onclick="liveForget('${esc(g.code)}'); liveFillResume()" aria-label="Forget this room">✕</button></li>`);
        } catch (e) { /* the server is not reachable: leave the list out */ }
    }
    const box = $('liveResume');
    if (box) box.innerHTML = rows.length ? `<p class="note" style="margin:10px 0 2px;"><strong>Your games</strong></p><ul style="list-style:none; padding:0; margin:0;">${rows.join('')}</ul>` : '';
}
function liveResumeClick(code, name) { const n = $('liveName'); if (n && name) n.value = name; liveGo(code); }

// A phone drops a background tab and reloads it with a blank board: go straight back into a game this device is still seated in
async function liveAutoResume() {
    if ((window.__TEST && !window.__LIVE_AUTO) || AUTOPLAY || window.__LAB || LIVE.on || LIVE.joined || !liveServer()) return;
    if (/[?&]join=/.test(location.search)) return;
    for (const g of (store.get('liveGames', []) || []).slice(0, 3)) {
        if (Date.now() - (g.at || 0) > 6 * 3600e3) continue;
        const tok = liveTokenGet(g.code); if (!tok) continue;
        try {
            const p = await (await fetch(`${liveHttp()}/api/rooms/${g.code}?token=${encodeURIComponent(tok)}`)).json();
            if (!p.exists || p.status !== 'playing' || p.mine === undefined) continue;
            if (LIVE.on || LIVE.joined) return;
            toast('Rejoining your online game…');
            await liveJoin(g.code, g.name || 'Player');
            return;
        } catch (e) { /* server unreachable: leave it to the manual list */ }
    }
}
