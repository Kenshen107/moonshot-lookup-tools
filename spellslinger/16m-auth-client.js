// Spellslinger Duels - Server-authoritative client replica & prompt UI bridge (Phase 2, 2026-12-12)
// Design: docs/spellslinger-hidden-info-redesign.md (Section 4.3, protocol pv: 6)
//
// In auth mode (LIVE.mode === 'auth'), this browser NEVER runs game logic or holds opponents'
// hidden cards. The server sends redacted per-seat snapshots ({t:'snap'}) and seat-only prompts
// ({t:'prompt'}); clicks send intents ({t:'intent'}) and prompt answers ({t:'answer'}).

const AUTH_CLIENT = { promptId: 0, promptOpen: false, firstSnap: true, lastPassKey: '' };

function authIsOn() { return !!(LIVE && LIVE.on && LIVE.mode === 'auth'); }

function authOnStart(m) {
    LIVE.mode = 'auth';
    LIVE.status = 'playing';
    LIVE.players = m.players || [];
    LIVE.infos = m.infos || [];
    LIVE.cfg = m.cfg || {};
    LIVE.on = true;
    LIVE.loading = true;
    AUTH_CLIENT.promptId = 0;
    AUTH_CLIENT.promptOpen = false;
    AUTH_CLIENT.firstSnap = true; AUTH_CLIENT.logN = undefined;
    liveInstall();
    if (typeof liveDockUpdate === 'function') liveDockUpdate();
    if (typeof showModal === 'function') showModal('<h2>Starting game...</h2><p class="loading">Shuffling decks on the server (your hidden cards stay private)...</p>');
}

function authOnHello(m) {
    LIVE.mode = 'auth';
    LIVE.on = true;
    LIVE.loading = false;
    AUTH_CLIENT.firstSnap = true; AUTH_CLIENT.logN = undefined;
    AUTH_CLIENT.overShown = false;
    if (Array.isArray(m.taken)) LIVE.taken = new Set(m.taken);
    if (typeof liveNoAutoClear === 'function' && LIVE.code) liveNoAutoClear(LIVE.code);
    liveInstall();
    if (typeof liveDockUpdate === 'function') liveDockUpdate();
    if (m.snap) authOnSnap(m.snap);
    if (m.prompt) authOnPrompt(m.prompt);
}

function authOnOver(res) {
    if (AUTH_CLIENT.overShown) return;
    AUTH_CLIENT.overShown = true;
    AUTH_CLIENT.promptOpen = false;
    const r = res || {};
    const winner = r.winner !== undefined ? r.winner : (G && G.winner !== undefined ? G.winner : null);
    const reason = String(r.reason || (G && G.reason) || '');
    const turns = Number(r.turns || (G && G.turn) || 0);
    const won = winner === LIVE.seat;
    const draw = winner === null || winner === undefined;
    const winName = !draw && G && G.players && G.players[winner] ? G.players[winner].name : '';
    const title = draw ? '🤝 Draw' : won ? '🏆 Victory!' : `🏁 ${winName ? `${esc(winName)} wins` : 'Defeat'}`;

    // Save to local recent games & update profile record
    try {
        if (typeof liveSaveRecent === 'function') liveSaveRecent({ winner, reason, turns });
        if (typeof profile !== 'undefined' && profile && !LIVE.viewer) {
            if (won) profile.wins = (profile.wins || 0) + 1;
            else if (!draw) profile.losses = (profile.losses || 0) + 1;
            if (typeof saveProfile === 'function') saveProfile();
        }
        // Post verified online result to Cloud Leaderboards if Cloud Save is linked
        if (!LIVE.viewer && typeof cloudLink === 'function' && typeof boardsSend === 'function' && typeof accounts !== 'undefined' && accounts.current && cloudLink(accounts.current) && G && G.players) {
            const meP = G.players[LIVE.seat];
            const foes = G.players.filter((_, i) => i !== LIVE.seat);
            const cmdObj = meP && ((meP.command || [])[0] || (meP.bf || []).find(o => o.isCmd));
            boardsSend(accounts.current, {
                result: draw ? 'draw' : won ? 'win' : 'loss',
                format: ['commander', 'modern', 'casual', 'limited'].includes(G.format) ? G.format : 'other',
                commander: (cmdObj && cmdObj.card && cmdObj.card.name) || '',
                deck: (meP && meP.deckName) || '',
                opp: foes.map(P => P.name).join(' / ').slice(0, 80),
                turns: turns | 0,
                players: G.players.length,
                mode: 'online/pv6',
                challenge: null
            });
        }
    } catch (e) { /* non-fatal */ }

    if (typeof showModal === 'function') {
        AUTH_CLIENT.lastOver = { winner, reason, turns };
        const isHost = LIVE.seat === 0 && !LIVE.viewer;
        showModal(`<div class="auth-over">
            <h2>${title}</h2>
            ${reason ? `<p class="note" style="margin:6px 0 12px;">${esc(reason)}</p>` : ''}
            <div class="end-stats" style="margin:10px 0 14px;">
                <div class="es-card"><strong>${turns}</strong><span>Turns</span></div>
                <div class="es-card"><strong>${G && G.players ? G.players.length : 2}</strong><span>Players</span></div>
            </div>
            <p class="note" style="margin-bottom:12px;">Table chat and voice stay open so you can say GG.${isHost ? '' : ' Waiting for the host to start a rematch, or leave the table.'}</p>
            <div class="row" style="gap:8px; justify-content:center; flex-wrap:wrap;">
                ${isHost ? '<button type="button" class="btn primary" onclick="liveSend({ t: \'rematch\' })">🔄 Play Again (Back to Lobby)</button>' : ''}
                ${typeof copyMatchRecap === 'function' ? '<button type="button" class="btn" onclick="copyMatchRecap(AUTH_CLIENT.lastOver)">📋 Copy Recap for Discord</button>' : ''}
                <button type="button" class="btn${isHost ? '' : ' primary'}" onclick="closeModal(); liveLeave(); if (typeof leaveGame === 'function') leaveGame();">🚪 Leave Table</button>
                <button type="button" class="btn" onclick="closeModal()">👀 Inspect Board</button>
            </div>
        </div>`);
    }
}

// The computer's turns are played on the server, which waits a moment after each step (engine-host.js). Each snapshot carries the log lines since the last one:
// they are shown one at a time in the play-by-play panel, like a game against the computer on this device.
function authFeedLog(snap) {
    try {
        const n = Number(snap.logN) || 0, lines = Array.isArray(snap.log) ? snap.log : [];
        const prev = AUTH_CLIENT.logN;
        AUTH_CLIENT.logN = n;
        if (prev === undefined || LIVE.viewer || typeof showActBanner !== 'function') return; // the first snapshot (joining or rejoining) shows no old steps
        const fresh = Math.max(0, Math.min(lines.length, n - prev));
        for (const l of lines.slice(lines.length - fresh)) showActBanner(typeof l === 'string' ? l : String(l && (l.public || l.text) || ''));
    } catch (e) { /* the panel is only a nicety */ }
}

function authOnSnap(snap) {
    if (!snap) return;
    AUTH_CLIENT.lastPassKey = '';
    LIVE.mode = 'auth';
    LIVE.on = true;
    LIVE.loading = false;
    G = applySnapshot(G, snap);
    G.waitingOn = snap.waitingOn || null;
    authFeedLog(snap);
    G.view = LIVE.viewer ? 0 : LIVE.seat;
    if (AUTH_CLIENT.firstSnap) {
        AUTH_CLIENT.firstSnap = false;
        if (!LIVE.viewer && typeof PHASE_STOPS !== 'undefined') liveSend({ t: 'stops', stops: { ...PHASE_STOPS } });
        if (typeof liveNoAutoClear === 'function' && LIVE.code) liveNoAutoClear(LIVE.code);
        if (!AUTH_CLIENT.promptOpen && typeof closeModal === 'function') closeModal();
        const gEl = typeof $ === 'function' ? $('game') : document.getElementById('game');
        if (gEl) gEl.classList.remove('hidden');
        document.body.style.overflow = 'hidden';
        if (LIVE.viewer && !document.getElementById('liveWatchBar')) {
            const wb = document.createElement('div');
            wb.id = 'liveWatchBar';
            wb.style.cssText = 'position:fixed; top:8px; left:50%; transform:translateX(-50%); z-index:45; background:rgba(15,20,28,0.92); border:1px solid var(--border); border-radius:999px; padding:5px 12px; display:flex; align-items:center; gap:10px; font-size:0.82rem; box-shadow:0 4px 16px rgba(0,0,0,0.45);';
            wb.innerHTML = `<span>👀 Spectating <strong>${esc(LIVE.code)}</strong> · Hands hidden</span><button type="button" class="btn small" onclick="liveLeave(); if (typeof leaveGame === 'function') leaveGame();">Leave</button>`;
            document.body.appendChild(wb);
        }
    }
    if (typeof renderGame === 'function') renderGame();
    if (typeof liveSeatBanner === 'function') liveSeatBanner();
    if (snap.over && !AUTH_CLIENT.overShown) authOnOver({ winner: snap.winner, reason: snap.reason, turns: snap.turn });
}

function authSendIntent(fn, args = [], extra = {}) {
    if (!authIsOn() || LIVE.viewer) return;
    if (fn === 'passPriority' && G) {
        const top = G.stack && G.stack.length ? G.stack[G.stack.length - 1] : null;
        const key = `${G.turn}|${G.phase}|${top ? (top.uid || top.name || '') : ''}|${G.priority ?? ''}`;
        if (AUTH_CLIENT.lastPassKey === key) return;
        AUTH_CLIENT.lastPassKey = key;
    }
    liveSend({ t: 'intent', fn, a: args, ...extra });
}

function authUndo() {
    if (!authIsOn() || LIVE.viewer) return;
    liveSend({ t: 'undo' });
}
// Another person wants their last play back: the server waits for this yes or no
function authOnUndoAsk(m) {
    if (!authIsOn() || LIVE.viewer || !G || typeof showModal !== 'function') return;
    const name = (G.players[m.from] || {}).name || 'The other player';
    showModal(`<h2>↶ Take back?</h2><p>${esc(name)} asks to take back their last play.</p>
        <div class="row" style="justify-content:center; gap:8px; margin-top:12px;"><button class="btn primary" onclick="authUndoAnswer(${Number(m.id)}, true)">Allow it</button><button class="btn" onclick="authUndoAnswer(${Number(m.id)}, false)">No</button></div>`);
}
function authUndoAnswer(id, yes) {
    closeModal();
    liveSend({ t: 'undoans', id, yes: !!yes });
}
function authUnstick() {
    if (!authIsOn() || LIVE.viewer || LIVE.seat !== 0) return;
    if (!confirm('Run server table recovery? This clears any stuck prompt or lock and resyncs everyone.')) return;
    liveSend({ t: 'unstick' });
    if (typeof toast === 'function') toast('🔧 Running server table recovery…');
}

function authAnswer(id, v) {
    if (AUTH_CLIENT.promptId !== id) return;
    AUTH_CLIENT.promptOpen = false;
    if (typeof closeModal === 'function') closeModal();
    liveSend({ t: 'answer', id, v });
}

// ---- Render server-driven prompts using existing modal UI and return answer by index/value ----
// The mode names: what the server sent, unless that is only "Mode 1", "Mode 2"... (the server once built them from the effect lists), then the card's own bullet lines
function authModeLabels(spec) {
    const bullets = String(spec.text || '').split('\n').filter(l => l.trim().startsWith('•')).map(l => l.replace(/^•\s*/, '').trim());
    const sent = Array.isArray(spec.modes) ? spec.modes.map(x => String(x == null ? '' : x)) : [];
    const generic = !sent.length || sent.every(x => /^(Mode|Option)\s*\d+$/i.test(x.trim()) || !x.trim());
    return generic && bullets.length ? bullets : (sent.length ? sent : bullets);
}
function authOnPrompt(m) {
    if (!m || !m.id || !m.kind) return;
    if (AUTH_CLIENT.promptId === m.id && AUTH_CLIENT.promptOpen) return;
    AUTH_CLIENT.promptId = m.id;
    AUTH_CLIENT.promptOpen = true;
    const id = m.id, spec = m.spec || {};
    window.__authAns = (v) => authAnswer(id, v);

    if (m.kind === 'mulligan') {
        const hand = spec.hand || [];
        const mulls = Number(spec.mulls) || 0;
        const isPod = !!spec.pod || (G && G.players && G.players.length > 2);
        const bottomN = isPod ? Math.max(0, mulls - 1) : mulls;
        const mLands = hand.filter(c => /\bLand\b/i.test(c.type || '')).length;
        const mEarly = hand.filter(c => !/\bLand\b/i.test(c.type || '') && (Number(c.cmc) || 0) <= 3).length;
        const coachCls = mLands === 0 || mLands >= 6 ? 'warn' : (mLands >= 2 && mLands <= 4 && mEarly >= 1) ? 'ok' : 'mid';
        const coachTxt = mLands === 0 ? '⚠ 0 lands — strongly consider a mulligan'
            : mLands === 1 ? `⚠ 1 land · ${mEarly} early play${mEarly === 1 ? '' : 's'} — risky keep`
            : mLands >= 6 ? `⚠ ${mLands} lands — land-heavy hand`
            : mEarly >= 1 ? `✓ ${mLands} lands · ${mEarly} early play${mEarly === 1 ? '' : 's'} (MV ≤ 3) ready`
            : `${mLands} lands · slow start (no MV ≤ 3 plays)`;
        const cardsHtml = hand.map(c => {
            const img = c.imgS || c.img;
            const tip = `${c.name}${c.cost ? ' ' + c.cost : ''}${c.type ? ' — ' + c.type : ''}${c.text ? '\n' + c.text : ''}`;
            return `<span class="hc" title="${esc(tip)}">${img ? `<img src="${esc(img)}" alt="${esc(c.name)}">` : `<span class="noimg"><strong>${esc(c.name)}</strong><br><small>${esc(c.cost || '')} ${esc(c.type || '')}</small></span>`}</span>`;
        }).join('');
        const sub = mulls
            ? (bottomN ? `Mulligan ${mulls}: you'll put ${bottomN} card${bottomN === 1 ? '' : 's'} on the bottom if you keep.` : 'Free mulligan: keep all seven of this new hand, or mulligan again.')
            : (isPod ? 'Keep these seven, or take a free mulligan (a new seven, nothing on the bottom).' : 'Keep these seven, or shuffle and draw a new seven (and put one on the bottom).');
        showModal(`<h2>Your opening hand</h2>
            <div class="mull-coach ${coachCls}">${coachTxt}</div>
            <p class="note">${sub} Only you can see these cards.</p>
            <div class="hand mull-hand">${cardsHtml}</div>
            <div class="mull-actions">
                <button class="btn primary" id="authMullKeep" onclick="__authAns(true)">✔ Keep ${Math.max(0, hand.length - bottomN)}</button>
                ${mulls < 6 ? '<button class="btn" id="authMullAgain" onclick="__authAns(false)">↻ Mulligan</button>' : ''}
            </div>`);
        return;
    }

    if (m.kind === 'askYes') {
        const cardImg = spec.card && spec.card.img ? `<div class="ask-card"><img src="${esc(spec.card.img)}" alt="${esc(spec.card.name || '')}"></div>` : '';
        showModal(`<div class="ask">
            ${cardImg}
            <div class="ask-body">
                <h2>${esc(spec.card ? spec.card.name : 'Choose')}</h2>
                <p class="note">${esc(spec.msg || '')}</p>
                <div class="ask-actions">
                    <button type="button" class="btn primary" onclick="__authAns(true)">${esc(spec.yes || 'Yes')}</button>
                    <button type="button" class="btn" onclick="__authAns(false)">${esc(spec.no || 'No')}</button>
                </div>
            </div>
        </div>`);
        return;
    }

    if (m.kind === 'askNumber') {
        const min = Number(spec.min) || 0, max = Number(spec.max) || 0;
        let cur = Math.max(min, Math.min(max, Number(spec.def) || min));
        window.__authNumSet = (v) => {
            cur = Math.max(min, Math.min(max, Number(v) || 0));
            const out = document.getElementById('authNumOut'); if (out) out.textContent = String(cur);
        };
        window.__authNumGo = () => authAnswer(id, cur);
        showModal(`<div class="ask">
            <div class="ask-body">
                <h2>${esc(spec.msg || 'Choose a number')}</h2>
                <div class="ask-num" style="display:flex; align-items:center; justify-content:center; gap:8px; margin:14px 0;">
                    <button type="button" class="btn small" onclick="__authNumSet(${min})">${min}</button>
                    <button type="button" class="btn" onclick="__authNumSet(Number(document.getElementById('authNumOut').textContent) - 1)">−</button>
                    <output id="authNumOut" style="min-width:44px; font-size:1.3rem; font-weight:800; text-align:center;">${cur}</output>
                    <button type="button" class="btn" onclick="__authNumSet(Number(document.getElementById('authNumOut').textContent) + 1)">+</button>
                    <button type="button" class="btn small" onclick="__authNumSet(${max})">${max}</button>
                </div>
                <div class="ask-actions">
                    <button type="button" class="btn primary" onclick="__authNumGo()">${esc(spec.ok || 'Choose')}</button>
                    ${spec.noCancel ? '' : '<button type="button" class="btn" onclick="__authAns(null)">Cancel</button>'}
                </div>
            </div>
        </div>`);
        return;
    }

    if (m.kind === 'askMode' || m.kind === 'pickMode') {
        const list = authModeLabels(spec);
        const n = Math.max(list.length, Number(spec.n) || 1);
        const btns = Array.from({ length: n }, (_, i) => `<button type="button" class="btn" onclick="__authAns(${i})">${esc(list[i] || `Option ${i + 1}`)}</button>`).join('');
        showModal(`<h2>${esc(spec.name || 'Choose one')}</h2>
            <div class="menu-list auth-scroll" style="margin-top:10px;">${btns}</div>
            ${spec.cancelable ? '<div class="row auth-foot" style="justify-content:center; margin-top:10px;"><button type="button" class="btn" onclick="__authAns(-1)">Cancel</button></div>' : ''}`);
        return;
    }

    if (m.kind === 'pickModes') {
        const list = authModeLabels(spec);
        const n = Math.max(list.length, Number(spec.n) || 1);
        const min = Math.max(1, Number(spec.min) || 1);
        const max = Math.min(n, Math.max(min, Number(spec.max) || 2));
        const picked = new Set();
        window.__authModeToggle = (i) => {
            if (picked.has(i)) picked.delete(i);
            else if (picked.size < max) picked.add(i);
            const b = document.getElementById('authMode' + i);
            if (b) b.classList.toggle('primary', picked.has(i));
            const ok = document.getElementById('authModeOk');
            if (ok) { ok.disabled = picked.size < min; ok.textContent = `Confirm (${picked.size}/${max})`; }
        };
        window.__authModeDone = () => authAnswer(id, [...picked].sort((a, b) => a - b));
        const btns = Array.from({ length: n }, (_, i) => `<button type="button" class="btn" id="authMode${i}" onclick="__authModeToggle(${i})">${esc(list[i] || `Mode ${i + 1}`)}</button>`).join('');
        showModal(`<h2>${esc(spec.name || 'Choose modes')}</h2>
            <p class="note">Choose ${min === max ? min : `${min} to ${max}`} mode${max === 1 ? '' : 's'}.</p>
            <div class="menu-list auth-scroll" style="margin-top:10px;">${btns}</div>
            <div class="row auth-foot" style="gap:8px; justify-content:center; margin-top:12px;">
                <button type="button" class="btn primary" id="authModeOk" disabled onclick="__authModeDone()">Confirm (0/${max})</button>
                <button type="button" class="btn" onclick="__authAns(null)">Cancel</button>
            </div>`);
        return;
    }

    if (m.kind === 'pickWord') {
        const words = spec.words || [];
        showModal(`<h2>${esc(spec.title || 'Choose')}</h2><div class="menu-list auth-scroll" style="margin-top:10px;">${words.map((w, i) => `<button type="button" class="btn" onclick="__authAns(${i})">${esc(w)}</button>`).join('')}</div>`);
        return;
    }

    if (m.kind === 'askName') {
        showModal(`<h2>${esc(spec.title || 'Name a card')}</h2>
            <div class="row" style="gap:8px; justify-content:center; margin:12px 0;"><input id="authNameIn" type="text" list="authNameList" value="${esc(spec.def || '')}" style="width:100%;">${/Ma'rûf/.test(spec.title || '') && typeof arnOwnedNames === 'function' ? `<datalist id="authNameList">${arnOwnedNames(profile).map(n => `<option value="${esc(n)}"></option>`).join('')}</datalist>` : ''}</div>
            <div class="row" style="gap:8px; justify-content:center;"><button type="button" class="btn primary" onclick="__authAns(document.getElementById('authNameIn').value)">Choose</button></div>`);
        return;
    }

    if (m.kind === 'pickCard') {
        const cards = spec.cards || [];
        const hasImgs = cards.some(c => c && (c.imgS || c.img));
        let sel = -1;
        window.__authPickSel = (i) => {
            if (sel === i) { authAnswer(id, i); return; } // second tap confirms immediately
            sel = i;
            cards.forEach((_, k) => {
                const el = document.getElementById('authPickC' + k);
                if (el) el.classList.toggle('chosen', k === i);
            });
            const c = cards[i];
            const info = document.getElementById('authPickInfo');
            if (info && c) info.innerHTML = `<strong>${esc(c.name)}</strong>${c.cost ? ` · ${esc(c.cost)}` : ''}${c.type ? `<div class="note">${esc(c.type)}</div>` : ''}`;
            const ok = document.getElementById('authPickOk');
            if (ok) ok.disabled = false;
        };
        window.__authPickConfirm = () => { if (sel >= 0) authAnswer(id, sel); };
        const body = hasImgs
            ? `<div class="pick-grid auth-scroll" style="margin-top:10px;">${cards.map((c, i) => {
                const img = c.imgS || c.img;
                return `<button type="button" class="pick-card" id="authPickC${i}" title="${esc(c.name)}" onclick="__authPickSel(${i})">${img ? `<img src="${esc(img)}" alt="${esc(c.name)}">` : `<span class="noimg">${esc(c.name)}</span>`}</button>`;
            }).join('')}</div>`
            : `<div class="menu-list auth-scroll" style="margin-top:10px;">${cards.map((c, i) => `<button type="button" class="btn" id="authPickC${i}" onclick="__authPickSel(${i})">${esc(c.name)}${c.cost ? ` (${esc(c.cost)})` : ''}</button>`).join('')}</div>`;
        showModal(`<h2>${esc(spec.title || 'Choose a card')}</h2>
            <p class="note" id="authPickInfo" style="margin:4px 0 0;">Tap a card to select it, then tap Confirm (or tap the same card twice).</p>
            ${body}
            <div class="row auth-foot" style="gap:8px; justify-content:center; margin-top:10px;">
                <button type="button" class="btn primary" id="authPickOk" disabled onclick="__authPickConfirm()">✔ Confirm</button>
                ${spec.required ? '' : '<button type="button" class="btn" onclick="__authAns(-1)">Done / Skip</button>'}
            </div>`);
        return;
    }

    if (m.kind === 'chooseTarget') {
        const targets = spec.targets || [];
        const btns = targets.map((t, i) => {
            const thumb = t.imgS ? `<img class="auth-tgt-img" src="${esc(t.imgS)}" alt="">` : '';
            const meta = t.kind === 'player'
                ? `Player${t.life !== undefined ? ` · ${t.life} life` : ''}`
                : [t.pt, t.tapped ? '↪ Tapped' : '', t.ownerName ? `Owner: ${t.ownerName}` : '', t.kind === 'stack' ? 'On Stack' : ''].filter(Boolean).join(' · ');
            return `<button type="button" class="btn auth-tgt-btn" onclick="__authAns(${i})">${thumb}<span class="auth-tgt-txt"><strong>${esc(t.name)}</strong>${meta ? `<small>${esc(meta)}</small>` : ''}</span></button>`;
        }).join('');
        showModal(`<h2>${esc(spec.source || 'Choose target')}</h2>
            <div class="menu-list auth-scroll" style="margin-top:10px;">${btns}</div>
            ${spec.cancelable ? '<div class="row auth-foot" style="justify-content:center; margin-top:10px;"><button type="button" class="btn" onclick="__authAns(-1)">Cancel</button></div>' : ''}`);
        return;
    }

    if (m.kind === 'pickPlayers') {
        const ps = spec.players || [];
        const chosen = new Set(Array.isArray(spec.pre) && spec.pre.length ? spec.pre : (ps.length ? [ps[0].seat] : []));
        window.__authPlToggle = (seat) => {
            if (chosen.has(seat)) chosen.delete(seat); else chosen.add(seat);
            const b = document.getElementById('authPl' + seat);
            if (b) b.classList.toggle('primary', chosen.has(seat));
        };
        window.__authPlDone = () => authAnswer(id, [...chosen]);
        showModal(`<h2>${esc(spec.title || 'Choose players')}</h2>
            <div class="menu-list auth-scroll" style="margin-top:10px;">${ps.map(p => `<button type="button" class="btn${chosen.has(p.seat) ? ' primary' : ''}" id="authPl${p.seat}" onclick="__authPlToggle(${p.seat})">${esc(p.name)}${p.life !== undefined ? ` (${p.life} life)` : ''}</button>`).join('')}</div>
            <div class="row auth-foot" style="justify-content:center; margin-top:12px;"><button type="button" class="btn primary" onclick="__authPlDone()">✔ Confirm</button></div>`);
        return;
    }

    if (m.kind === 'pickScry') {
        const cards = spec.cards || [];
        const keep = cards.map(() => true);
        const awayLbl = spec.surveil ? 'Put in graveyard' : 'Put on bottom';
        window.__authScryToggle = (i) => {
            keep[i] = !keep[i];
            const b = document.getElementById('authScry' + i);
            if (b) { b.textContent = keep[i] ? 'Keep on top' : awayLbl; b.classList.toggle('scry-away', !keep[i]); }
        };
        window.__authScryDone = () => authAnswer(id, keep);
        showModal(`<h2>${esc(spec.title || (spec.surveil ? 'Surveil' : 'Scry'))}</h2>
            <div class="menu-list auth-scroll" style="margin-top:10px;">${cards.map((c, i) => `<div class="row auth-scry-row" style="justify-content:space-between; align-items:center; gap:8px;">${c.imgS ? `<img class="auth-tgt-img" src="${esc(c.imgS)}" alt="">` : ''}<strong style="flex:1; text-align:left;">${esc(c.name)}</strong><button type="button" class="btn small" id="authScry${i}" onclick="__authScryToggle(${i})">Keep on top</button></div>`).join('')}</div>
            <div class="row auth-foot" style="justify-content:center; margin-top:12px;"><button type="button" class="btn primary" onclick="__authScryDone()">✔ Confirm</button></div>`);
        return;
    }

    if (m.kind === 'pickDiscardMany') {
        const cards = spec.cards || [], need = Number(spec.n) || 1, picked = new Set();
        const hasImgs = cards.some(c => c && (c.imgS || c.img));
        window.__authDiscToggle = (i) => {
            if (picked.has(i)) picked.delete(i); else if (picked.size < need) picked.add(i);
            const b = document.getElementById('authDisc' + i);
            if (b) { b.classList.toggle('primary', picked.has(i)); b.classList.toggle('chosen', picked.has(i)); }
            const okBtn = document.getElementById('authDiscOk');
            if (okBtn) { okBtn.disabled = picked.size !== need; okBtn.textContent = `Discard (${picked.size}/${need})`; }
        };
        window.__authDiscDone = () => authAnswer(id, [...picked]);
        const body = hasImgs
            ? `<div class="pick-grid auth-scroll" style="margin-top:10px;">${cards.map((c, i) => {
                const img = c.imgS || c.img;
                return `<button type="button" class="pick-card" id="authDisc${i}" title="${esc(c.name)}" onclick="__authDiscToggle(${i})">${img ? `<img src="${esc(img)}" alt="${esc(c.name)}">` : `<span class="noimg">${esc(c.name)}</span>`}</button>`;
            }).join('')}</div>`
            : `<div class="menu-list auth-scroll" style="margin-top:10px;">${cards.map((c, i) => `<button type="button" class="btn" id="authDisc${i}" onclick="__authDiscToggle(${i})">${esc(c.name)}</button>`).join('')}</div>`;
        showModal(`<h2>${esc(spec.title || `Discard ${need} cards`)}</h2>
            <p class="note">Select ${need} card${need === 1 ? '' : 's'} to discard.</p>
            ${body}
            <div class="row auth-foot" style="justify-content:center; margin-top:12px;"><button type="button" class="btn primary" id="authDiscOk" disabled onclick="__authDiscDone()">Discard (0/${need})</button></div>`);
        return;
    }

    if (m.kind === 'choosePodTargets') {
        const atks = spec.attackers || [], foes = spec.foes || [], pws = spec.pws || [];
        const opts = [
            ...foes.map(f => ({ val: `p:${f.seat}`, label: f.name })),
            ...pws.map(w => ({ val: `w:${w.uid}:${w.owner}`, label: `${w.name} (PW)` }))
        ];
        window.__authPodGo = (ok) => {
            if (!ok) { authAnswer(id, { ok: false, t: [] }); return; }
            const t = atks.map((a, i) => {
                const sel = document.getElementById('authPodSel' + i);
                const v = sel ? sel.value : (opts[0] && opts[0].val) || '';
                if (v.startsWith('w:')) { const [, uid, ow] = v.split(':'); return [a.uid, Number(ow), Number(uid)]; }
                if (v.startsWith('p:')) return [a.uid, Number(v.slice(2)), null];
                return [a.uid, foes[0] ? foes[0].seat : null, null];
            });
            authAnswer(id, { ok: true, t });
        };
        showModal(`<h2>Choose who each creature attacks</h2>
            <div class="menu-list" style="margin-top:10px;">${atks.map((a, i) => `<div class="row" style="justify-content:space-between; gap:8px; align-items:center;"><strong>${esc(a.name)}</strong><select id="authPodSel${i}">${opts.map(o => `<option value="${esc(o.val)}">${esc(o.label)}</option>`).join('')}</select></div>`).join('')}</div>
            <div class="row" style="gap:8px; justify-content:center; margin-top:12px;"><button class="btn primary" onclick="__authPodGo(true)">⚔️ Attack</button><button class="btn" onclick="__authPodGo(false)">Cancel</button></div>`);
        return;
    }

    if (m.kind === 'chooseAttackTargets') {
        const atks = spec.attackers || [], pws = spec.pws || [];
        window.__authAtkGo = (ok) => {
            if (!ok) { authAnswer(id, { ok: false, t: [] }); return; }
            const t = atks.map((a, i) => {
                const sel = document.getElementById('authAtkSel' + i);
                const v = sel ? sel.value : '';
                return [a.uid, v ? Number(v) : null];
            });
            authAnswer(id, { ok: true, t });
        };
        showModal(`<h2>Attack opponent or planeswalker?</h2>
            <div class="menu-list" style="margin-top:10px;">${atks.map((a, i) => `<div class="row" style="justify-content:space-between; gap:8px; align-items:center;"><strong>${esc(a.name)}</strong><select id="authAtkSel${i}"><option value="">Opponent</option>${pws.map(w => `<option value="${w.uid}">${esc(w.name)}</option>`).join('')}</select></div>`).join('')}</div>
            <div class="row" style="gap:8px; justify-content:center; margin-top:12px;"><button class="btn primary" onclick="__authAtkGo(true)">⚔️ Attack</button><button class="btn" onclick="__authAtkGo(false)">Cancel</button></div>`);
        return;
    }

    // Fallback for any other prompt kind: fail loudly in console and close safely
    console.error('authOnPrompt: unhandled prompt kind', m.kind, m);
}
