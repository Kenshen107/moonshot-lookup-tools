// Spellslinger Duels - Server-authoritative client replica & prompt UI bridge (Phase 2, 2026-12-12)
// Design: docs/spellslinger-hidden-info-redesign.md (Section 4.3, protocol pv: 6)
//
// In auth mode (LIVE.mode === 'auth'), this browser NEVER runs game logic or holds opponents'
// hidden cards. The server sends redacted per-seat snapshots ({t:'snap'}) and seat-only prompts
// ({t:'prompt'}); clicks send intents ({t:'intent'}) and prompt answers ({t:'answer'}).

const AUTH_CLIENT = { promptId: 0, promptOpen: false, firstSnap: true };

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
    AUTH_CLIENT.firstSnap = true;
    liveInstall();
    if (typeof liveDockUpdate === 'function') liveDockUpdate();
    if (typeof showModal === 'function') showModal('<h2>Starting game...</h2><p class="loading">Shuffling decks on the server (your hidden cards stay private)...</p>');
}

function authOnHello(m) {
    LIVE.mode = 'auth';
    LIVE.on = true;
    LIVE.loading = false;
    AUTH_CLIENT.firstSnap = true;
    liveInstall();
    if (typeof liveDockUpdate === 'function') liveDockUpdate();
    if (m.snap) authOnSnap(m.snap);
    if (m.prompt) authOnPrompt(m.prompt);
}

function authOnSnap(snap) {
    if (!snap) return;
    LIVE.mode = 'auth';
    LIVE.on = true;
    LIVE.loading = false;
    G = applySnapshot(G, snap);
    G.view = LIVE.seat;
    if (AUTH_CLIENT.firstSnap) {
        AUTH_CLIENT.firstSnap = false;
        if (!AUTH_CLIENT.promptOpen && typeof closeModal === 'function') closeModal();
        const gEl = typeof $ === 'function' ? $('game') : document.getElementById('game');
        if (gEl) gEl.classList.remove('hidden');
        document.body.style.overflow = 'hidden';
    }
    if (typeof renderGame === 'function') renderGame();
    if (typeof liveSeatBanner === 'function') liveSeatBanner();
}

function authSendIntent(fn, args = [], extra = {}) {
    if (!authIsOn() || LIVE.viewer) return;
    liveSend({ t: 'intent', fn, a: args, ...extra });
}

function authUndo() {
    if (!authIsOn() || LIVE.viewer) return;
    liveSend({ t: 'undo' });
}

function authAnswer(id, v) {
    if (AUTH_CLIENT.promptId !== id) return;
    AUTH_CLIENT.promptOpen = false;
    if (typeof closeModal === 'function') closeModal();
    liveSend({ t: 'answer', id, v });
}

// ---- Render server-driven prompts using existing modal UI and return answer by index/value ----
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
        showModal(`<h2>${esc(spec.card ? spec.card.name : 'Choose')}</h2>
            <p class="note">${esc(spec.msg || '')}</p>
            <div class="row" style="gap:8px; justify-content:center; margin-top:12px;">
                <button class="btn primary" onclick="__authAns(true)">${esc(spec.yes || 'Yes')}</button>
                <button class="btn" onclick="__authAns(false)">${esc(spec.no || 'No')}</button>
            </div>`);
        return;
    }

    if (m.kind === 'askNumber') {
        const min = Number(spec.min) || 0, max = Number(spec.max) || 0, def = Number(spec.def) || min;
        showModal(`<h2>${esc(spec.msg || 'Choose a number')}</h2>
            <div class="row" style="gap:8px; justify-content:center; margin:12px 0;">
                <input id="authNumIn" type="number" min="${min}" max="${max}" value="${def}" style="width:90px; text-align:center;">
            </div>
            <div class="row" style="gap:8px; justify-content:center;">
                <button class="btn primary" onclick="__authAns(Number(document.getElementById('authNumIn').value))">${esc(spec.ok || 'Choose')}</button>
                ${spec.noCancel ? '' : '<button class="btn" onclick="__authAns(null)">Cancel</button>'}
            </div>`);
        return;
    }

    if (m.kind === 'askMode' || m.kind === 'pickMode') {
        const lines = String(spec.text || '').split('\n').filter(l => l.trim().startsWith('•'));
        const n = Math.max(lines.length, Number(spec.n) || 1);
        const btns = Array.from({ length: n }, (_, i) => `<button class="btn" onclick="__authAns(${i})">${esc(lines[i] || `Option ${i + 1}`)}</button>`).join('');
        showModal(`<h2>${esc(spec.name || 'Choose one')}</h2><div class="menu-list" style="margin-top:10px;">${btns}</div>`);
        return;
    }

    if (m.kind === 'pickWord') {
        const words = spec.words || [];
        showModal(`<h2>${esc(spec.title || 'Choose')}</h2><div class="menu-list" style="margin-top:10px;">${words.map((w, i) => `<button class="btn" onclick="__authAns(${i})">${esc(w)}</button>`).join('')}</div>`);
        return;
    }

    if (m.kind === 'askName') {
        showModal(`<h2>${esc(spec.title || 'Name a card')}</h2>
            <div class="row" style="gap:8px; justify-content:center; margin:12px 0;"><input id="authNameIn" type="text" value="${esc(spec.def || '')}" style="width:100%;"></div>
            <div class="row" style="gap:8px; justify-content:center;"><button class="btn primary" onclick="__authAns(document.getElementById('authNameIn').value)">Choose</button></div>`);
        return;
    }

    if (m.kind === 'pickCard') {
        const cards = spec.cards || [];
        const hasImgs = cards.some(c => c && (c.imgS || c.img));
        const body = hasImgs
            ? `<div class="pick-grid" style="margin-top:10px;">${cards.map((c, i) => {
                const img = c.imgS || c.img;
                return `<button type="button" class="pick-card" title="${esc(c.name)}" onclick="__authAns(${i})">${img ? `<img src="${esc(img)}" alt="${esc(c.name)}">` : `<span class="noimg">${esc(c.name)}</span>`}</button>`;
            }).join('')}</div>`
            : `<div class="menu-list" style="margin-top:10px;">${cards.map((c, i) => `<button class="btn" onclick="__authAns(${i})">${esc(c.name)}${c.cost ? ` (${esc(c.cost)})` : ''}</button>`).join('')}</div>`;
        showModal(`<h2>${esc(spec.title || 'Choose a card')}</h2>
            ${body}
            ${spec.required ? '' : '<div class="row" style="justify-content:center; margin-top:10px;"><button class="btn" onclick="__authAns(-1)">Done / Skip</button></div>'}`);
        return;
    }

    if (m.kind === 'chooseTarget') {
        const targets = spec.targets || [];
        const btns = targets.map((t, i) => `<button class="btn" onclick="__authAns(${i})">${esc(t.name)}${t.kind === 'player' ? ' (Player)' : ''}</button>`).join('');
        showModal(`<h2>${esc(spec.source || 'Choose target')}</h2>
            <div class="menu-list" style="margin-top:10px;">${btns}</div>
            ${spec.cancelable ? '<div class="row" style="justify-content:center; margin-top:10px;"><button class="btn" onclick="__authAns(-1)">Cancel</button></div>' : ''}`);
        return;
    }

    if (m.kind === 'pickPlayers') {
        const ps = spec.players || [];
        showModal(`<h2>${esc(spec.title || 'Choose player')}</h2><div class="menu-list" style="margin-top:10px;">${ps.map(p => `<button class="btn" onclick="__authAns([${p.seat}])">${esc(p.name)}</button>`).join('')}</div>`);
        return;
    }

    if (m.kind === 'pickScry') {
        const cards = spec.cards || [];
        const keep = cards.map(() => true);
        window.__authScryToggle = (i) => { keep[i] = !keep[i]; const b = document.getElementById('authScry' + i); if (b) b.textContent = keep[i] ? 'Keep on top' : 'Put on bottom'; };
        window.__authScryDone = () => authAnswer(id, keep);
        showModal(`<h2>${esc(spec.title || 'Scry')}</h2>
            <div class="menu-list" style="margin-top:10px;">${cards.map((c, i) => `<div class="row" style="justify-content:space-between; gap:8px;"><strong>${esc(c.name)}</strong><button class="btn small" id="authScry${i}" onclick="__authScryToggle(${i})">Keep on top</button></div>`).join('')}</div>
            <div class="row" style="justify-content:center; margin-top:12px;"><button class="btn primary" onclick="__authScryDone()">Confirm</button></div>`);
        return;
    }

    if (m.kind === 'pickDiscardMany') {
        const cards = spec.cards || [], need = Number(spec.n) || 1, picked = new Set();
        window.__authDiscToggle = (i) => {
            if (picked.has(i)) picked.delete(i); else if (picked.size < need) picked.add(i);
            const b = document.getElementById('authDisc' + i); if (b) b.classList.toggle('primary', picked.has(i));
            const okBtn = document.getElementById('authDiscOk'); if (okBtn) okBtn.disabled = picked.size !== need;
        };
        window.__authDiscDone = () => authAnswer(id, [...picked]);
        showModal(`<h2>${esc(spec.title || `Discard ${need} cards`)}</h2>
            <div class="menu-list" style="margin-top:10px;">${cards.map((c, i) => `<button class="btn" id="authDisc${i}" onclick="__authDiscToggle(${i})">${esc(c.name)}</button>`).join('')}</div>
            <div class="row" style="justify-content:center; margin-top:12px;"><button class="btn primary" id="authDiscOk" disabled onclick="__authDiscDone()">Discard ${need}</button></div>`);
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
