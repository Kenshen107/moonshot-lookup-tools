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
        if (LIVE.leaving) return { ok: false, cancelled: true, error: 'Cancelled.' };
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
    const dec = opts.upTo === undefined ? liveEffective(all) : liveEffective(all.slice(0, opts.upTo)); // moves taken back are left out (16l-live-extras.js)
    LIVE.infos = rec.infos || liveRecInfos(rec); LIVE.cfg = rec.cfg || {};
    if (!LIVE.players || !LIVE.players.length) LIVE.players = (rec.players || []).map((p, i) => ({ seat: i, name: p.name || `Player ${i + 1}`, ready: true, connected: false }));
    LIVE.logTakes = new Set();
    dec.forEach(x => { if (!x.d) return; if (x.d.k === 't') LIVE.logTakes.add(x.d.seat); else if (x.d.k === 'r') LIVE.logTakes.delete(x.d.seat); });
    const out = { ok: true, error: '', applied: dec.length, total: all.length, warn: '' };
    liveFast(true);
    try {
        await liveBegin({
            preload() { LIVE.stops = {}; LIVE.log = dec.slice(); LIVE.seqSeen = new Set(all.map(x => x.seq)); LIVE.nextSeq = Math.max(LIVE.nextSeq || 0, ...all.map(x => x.seq + 1), 0); LIVE.buffered.forEach(m => { LIVE.seqSeen.add(m.seq); LIVE.log.push(m); }); dec.forEach(m => liveFeed(m, true)); },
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
// Circuit breaker for auto-rejoin: if rejoining a room fails, hangs, or is cancelled, stop auto-rejoining it so a bad session never locks the player out of the app.
function liveNoAutoMap() {
    const now = Date.now(), out = {};
    let ls = {};
    try { ls = JSON.parse(localStorage.getItem('duels:liveNoAuto') || '{}') || {}; } catch (e) { /* storage blocked */ }
    const raw = { ...ls, ...(store.get('liveNoAuto', {}) || {}) };
    for (const [k, t] of Object.entries(raw)) if (now - (t || 0) < 24 * 3600e3) out[k] = t;
    return out;
}
function liveNoAutoHas(code) { return !!(code && liveNoAutoMap()[String(code).toUpperCase()]); }
function liveNoAutoAdd(code) {
    if (!code) return;
    try {
        const m = liveNoAutoMap(); m[String(code).toUpperCase()] = Date.now();
        localStorage.setItem('duels:liveNoAuto', JSON.stringify(m));
        store.set('liveNoAuto', m);
    } catch (e) { /* storage blocked */ }
}
function liveNoAutoClear(code) {
    if (!code) return;
    try {
        const m = liveNoAutoMap(); delete m[String(code).toUpperCase()];
        localStorage.setItem('duels:liveNoAuto', JSON.stringify(m));
        store.set('liveNoAuto', m);
    } catch (e) { /* storage blocked */ }
}
function liveCleanUrl() {
    try {
        const u = new URL(location.href);
        if (!u.searchParams.has('join') && !u.searchParams.has('build')) return;
        u.searchParams.delete('join');
        u.searchParams.delete('build');
        history.replaceState(null, '', u.pathname + (u.search || '') + (u.hash || ''));
    } catch (e) { /* ignore */ }
}
function liveCancelResume() {
    const code = LIVE.code;
    if (code) liveNoAutoAdd(code);
    liveFast(false);
    liveLeave();
    liveCleanUrl();
    if (typeof closeModal === 'function') closeModal();
    if (typeof toast === 'function') toast('Stopped rejoining that game. You can resume or forget it under Play online.');
}
// ---- Periodic state checkpoints (Phase 3A: fast reconnects without replaying from Turn 0)
function liveCkptCardIds() {
    const infos = [...(LIVE.infos || [])].sort((a, b) => a.seat - b.seat);
    const decks = infos.map(x => x.info && x.info.deck).filter(Boolean);
    const bots = (LIVE.cfg && LIVE.cfg.bots) || [];
    return [...decks, ...bots].flatMap(d => [...Object.keys(d.cards || {}), d.commander, d.commander2]).filter(Boolean);
}
function liveMaybeSaveCkpt() {
    if (!LIVE.on || LIVE.seat !== 0 || LIVE.fast || LIVE.viewer || !G || G.over) return;
    if (G.turn < 5 || G.turn % 5 !== 0) return;
    if (G.phase !== 'main1' || G.busy || G.mode || (G.stack && G.stack.length) || (G.trigQ && G.trigQ.length)) return;
    if (LIVE.queue.length || LIVE.pend.size || LIVE.nextSeq <= (LIVE.lastCkptSeq || 0)) return;
    const knownIds = new Set(liveCkptCardIds());
    const snap = {
        v: 1, seq: LIVE.nextSeq, turn: G.turn, nPrompt: LIVE.nPrompt,
        mana: (LIVE.mana || []).slice(), taken: [...(LIVE.taken || [])],
        rng: GAME_RNG && GAME_RNG.getState ? GAME_RNG.getState() : 0,
        uidSeq: typeof uidSeq !== 'undefined' ? uidSeq : 1,
        stackSeq: typeof stackSeq !== 'undefined' ? stackSeq : 1,
        G: { ...G, log: (G.log || []).slice(-40) }
    };
    const data = JSON.stringify(snap, (k, v) => {
        if (v instanceof Set) return { __set: [...v] };
        if (k === 'card' && v && typeof v === 'object' && v.id && knownIds.has(v.id)) return { __cid: v.id };
        if (typeof v === 'function') return undefined;
        return v;
    });
    if (!data || data.length > 110000) return;
    const digest = typeof liveDigest === 'function' ? liveDigest().h : '';
    LIVE.lastCkptSeq = snap.seq;
    liveSend({ t: 'ckpt', seq: snap.seq, turn: snap.turn, digest, data });
}
async function liveReplayFromCkpt(ckpt, dec) {
    const out = { ok: true, error: '', applied: dec.length, total: dec.length, warn: '', fromCkpt: true };
    liveFast(true);
    try {
        const ids = liveCkptCardIds();
        const cardMap = await cardsByIds(ids);
        await loadBasics();
        const parsed = JSON.parse(ckpt.data, (k, v) => {
            if (v && typeof v === 'object' && Array.isArray(v.__set)) return new Set(v.__set);
            if (v && typeof v === 'object' && typeof v.__cid === 'string') {
                const c = cardMap[v.__cid];
                if (!c) throw new Error('missing card ' + v.__cid);
                return c;
            }
            return v;
        });
        if (!parsed || parsed.v !== 1 || !parsed.G || !Array.isArray(parsed.G.players)) throw new Error('bad checkpoint');
        liveInstall();
        G = parsed.G;
        if (typeof uidSeq !== 'undefined') uidSeq = parsed.uidSeq;
        if (typeof stackSeq !== 'undefined') stackSeq = parsed.stackSeq;
        const seed = LIVE.cfg && Number.isFinite(LIVE.cfg.seed) ? LIVE.cfg.seed : 1;
        GAME_RNG = liveRng(seed);
        if (GAME_RNG.setState) GAME_RNG.setState(parsed.rng >>> 0);
        LIVE.nPrompt = parsed.nPrompt || 0;
        LIVE.answers.clear(); LIVE.answerFns.clear(); LIVE.waiters.clear(); LIVE.queue = []; LIVE.pend.clear(); LIVE.pendTake.clear();
        LIVE.mana = (parsed.mana || ['auto', 'auto', 'auto', 'auto']).slice();
        manaMode = LIVE.mana[LIVE.seat] || 'auto';
        if (typeof applyManaMode === 'function') applyManaMode();
        LIVE.taken = new Set(parsed.taken || []);
        LIVE.sigPrev = ''; LIVE.stableN = 0; LIVE.outbox = []; LIVE.pendingActCid = null;
        LIVE.on = true;
        if (ckpt.digest && typeof liveDigest === 'function' && liveDigest().h !== ckpt.digest) throw new Error('checkpoint digest mismatch');
        LIVE.log = dec.slice();
        LIVE.seqSeen = new Set(dec.map(x => x.seq));
        LIVE.nextSeq = Math.max(ckpt.seq, ...dec.map(x => x.seq + 1));
        LIVE.logTakes = new Set(parsed.taken || []);
        dec.forEach(x => { if (!x.d) return; if (x.d.k === 't') LIVE.logTakes.add(x.d.seat); else if (x.d.k === 'r') LIVE.logTakes.delete(x.d.seat); });
        LIVE.buffered.forEach(m => { if (m.seq >= ckpt.seq) { LIVE.seqSeen.add(m.seq); LIVE.log.push(m); } });
        dec.forEach(m => liveFeed(m, true));
        if (typeof showView === 'function') { try { showView('play'); } catch (e) { /* ok */ } }
        Object.assign(out, await liveReplayRun(20000));
    } catch (e) {
        out.ok = false; out.error = String((e && e.message) || e);
        console.warn('live: checkpoint restore failed, will fall back to full replay:', out.error);
    }
    liveFast(false);
    return out;
}
async function liveResumeGo() {
    if (LIVE.replaying) return;
    const r = LIVE.resume; LIVE.resume = null;
    if (!r) return;
    const code = LIVE.code;
    { // a game started on other game files than this page's cannot be rebuilt here: open the release it started on instead of trying
        const gc0 = LIVE.cfg && LIVE.cfg.code;
        if (gc0 && !window.__BUILD && !window.__BUILD_FAILED && typeof liveCodeHash === 'function') {
            try { await Promise.race([liveCodeHash(), new Promise(r => setTimeout(r, 3000))]); } catch (e) { /* no fingerprint */ }
            if (LIVE.codeHash && gc0 !== LIVE.codeHash && liveBuildGo(gc0)) return;
        }
    }
    const dec = r.log.slice().sort((a, b) => a.seq - b.seq);
    let res;
    if (r.ckpt) {
        showModal(`<h2>Catching up...</h2><p class="loading">Restoring turn ${r.ckpt.turn} checkpoint + ${dec.length} move${dec.length === 1 ? '' : 's'}...</p><div class="row" style="margin-top:10px;"><button class="btn" onclick="liveCancelResume()">Cancel &amp; leave</button></div>`);
        res = await liveReplayFromCkpt(r.ckpt, dec);
        if (!res.ok && !res.cancelled && !r.fullFallback) {
            // Seamless automatic fallback to full Turn-0 replay if checkpoint ever mismatches
            LIVE.on = false; LIVE.loading = true;
            try { await liveJoin(code, LIVE.name, '&full=1'); return; } catch (e) { /* fall through to error modal */ }
        }
    } else {
        showModal(`<h2>Catching up...</h2><p class="loading">Replaying ${dec.length} move${dec.length === 1 ? '' : 's'}...</p><div class="row" style="margin-top:10px;"><button class="btn" onclick="liveCancelResume()">Cancel &amp; leave</button></div>`);
        res = await liveReplayGame({ cfg: LIVE.cfg, infos: LIVE.infos, decisions: dec });
    }
    LIVE.loading = false;
    if (res.cancelled) { LIVE.on = false; return; }
    if (!res.ok) {
        LIVE.on = false;
        if (code) liveNoAutoAdd(code);
        liveCleanUrl();
        try { if (typeof liveCodeHash === 'function') await Promise.race([liveCodeHash(), new Promise(r => setTimeout(r, 3000))]); } catch (e) { /* no fingerprint: the report says so */ }
        if (typeof liveStuckReport === 'function') liveStuckReport(res, dec); // the room logs what this browser saw
        const gc = LIVE.cfg && LIVE.cfg.code, other = !!(gc && LIVE.codeHash && gc !== LIVE.codeHash);
        showModal(`<h2>Could not catch up</h2><p class="note">${esc(res.error)}</p>
            <p class="note">${other ? 'This page runs different game files from the ones this game was started with, so it cannot rebuild it. Open the newest copy of the page and try again. If the game was started on an older copy, ask the host to start a new one.' : 'The room still has the game, but auto-rejoin has been paused for it so you are not stuck. You can retry manually from Play online, or forget this game.'}</p>
            <div class="row" style="gap:8px; flex-wrap:wrap;">${other && !window.__BUILD ? `<button class="btn primary" onclick="liveBuildGo('${esc(LIVE.cfg.code)}')">📦 Open the version this game started on</button>` : ''}<button class="btn ${other && !window.__BUILD ? '' : 'primary'}" onclick="liveReloadInto('${esc(code)}')">🔄 Reload with the newest files and try again</button><button class="btn" onclick="liveForget('${esc(code)}'); liveLeave(); liveCleanUrl(); closeModal();">🗑️ Forget this game</button><button class="btn" onclick="liveNoAutoAdd('${esc(code)}'); liveLeave(); liveCleanUrl(); closeModal();">Close</button></div>`);
        return;
    }
    if (code) liveNoAutoClear(code);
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
function liveResumeClick(code, name) { liveNoAutoClear(code); const n = $('liveName'); if (n && name) n.value = name; liveGo(code); }

// A phone drops a background tab and reloads it with a blank board: go straight back into a game this device is still seated in
async function liveAutoResume() {
    if ((window.__TEST && !window.__LIVE_AUTO) || AUTOPLAY || window.__LAB || LIVE.on || LIVE.joined || LIVE.loading || LIVE.replaying || LIVE.inviteJoining || LIVE.ws || !liveServer()) return;
    if (/[?&]join=/.test(location.search)) return;
    for (const g of (store.get('liveGames', []) || []).slice(0, 3)) {
        if (Date.now() - (g.at || 0) > 6 * 3600e3) continue;
        if (liveNoAutoHas(g.code)) continue;
        const tok = liveTokenGet(g.code); if (!tok) continue;
        try {
            const p = await (await fetch(`${liveHttp()}/api/rooms/${g.code}?token=${encodeURIComponent(tok)}`)).json();
            if (!p.exists || p.status !== 'playing' || p.mine === undefined) continue;
            if (LIVE.on || LIVE.joined) return;
            // Mark before joining so a crash, hang, or refresh mid-replay never traps the player in a reload loop; liveResumeGo clears this on success.
            liveNoAutoAdd(g.code);
            toast('Rejoining your online game…');
            await liveJoin(g.code, g.name || 'Player');
            return;
        } catch (e) { /* server unreachable or join failed: leave it to the manual list */ }
    }
}
