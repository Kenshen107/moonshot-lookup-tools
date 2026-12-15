// =====================================================================
// Game Feel & QoL Suite (2026-11-28):
//  1) Web Audio Synth SFX (zero external files, mute toggle)
//  2) Pod-chip floating damage/heal deltas + Creature hit recoil shake
//  3) Quick-Play double-tap on playable hand cards + Undo manual mana tap
//  4) Arena-style Mana Tap Preview on hand hover/focus
//  5) Remember Last Match Setup ("Instant Match" card on Play tab)
//  6) "New Pulls That Fit This Deck" 1-tap add strip in Deck Builder
// Loaded right before 16-startup.js.
// =====================================================================
'use strict';

(function initGameFeel() {
    const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const silent = () => (typeof AUTOPLAY !== 'undefined' && AUTOPLAY) || !!window.__TEST || !!window.__LAB;

    // ---- 1. Web Audio Synth SFX (zero asset files) ----
    let sfxOn = store.get('sfxOn', '1') !== '0';
    let audioCtx = null;
    function ctx() {
        if (!sfxOn || silent()) return null;
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        if (!audioCtx) { try { audioCtx = new AC(); } catch (e) { return null; } }
        if (audioCtx.state === 'suspended') { try { audioCtx.resume(); } catch (e) { /* ok */ } }
        return audioCtx;
    }
    function tone(freq, dur, type = 'sine', vol = 0.08, endFreq = null, delay = 0) {
        const c = ctx();
        if (!c) return;
        try {
            const t0 = c.currentTime + delay;
            const osc = c.createOscillator();
            const g = c.createGain();
            osc.type = type;
            osc.frequency.setValueAtTime(freq, t0);
            if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
            g.gain.setValueAtTime(0.0001, t0);
            g.gain.linearRampToValueAtTime(vol, t0 + 0.012);
            g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
            osc.connect(g); g.connect(c.destination);
            osc.start(t0); osc.stop(t0 + dur + 0.02);
        } catch (e) { /* audio blocked */ }
    }
    function vibe(pat) {
        if (!sfxOn || silent() || reduced()) return;
        try {
            if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
            if (navigator && typeof navigator.vibrate === 'function') navigator.vibrate(pat);
        } catch (e) { /* unsupported */ }
    }
    let noiseBuf = null;
    function noise(dur = 0.04, freq = 1200, q = 1.2, vol = 0.05, delay = 0, filterType = 'bandpass') {
        const c = ctx();
        if (!c) return;
        try {
            if (!noiseBuf || noiseBuf.sampleRate !== c.sampleRate) {
                const len = Math.floor(c.sampleRate * 0.25);
                noiseBuf = c.createBuffer(1, len, c.sampleRate);
                const ch = noiseBuf.getChannelData(0);
                for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
            }
            const t0 = c.currentTime + delay;
            const src = c.createBufferSource();
            src.buffer = noiseBuf;
            const flt = c.createBiquadFilter();
            flt.type = filterType;
            flt.frequency.setValueAtTime(freq, t0);
            flt.Q.setValueAtTime(q, t0);
            const g = c.createGain();
            g.gain.setValueAtTime(0.0001, t0);
            g.gain.linearRampToValueAtTime(vol, t0 + 0.005);
            g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
            src.connect(flt); flt.connect(g); g.connect(c.destination);
            src.start(t0); src.stop(t0 + dur + 0.01);
        } catch (e) { /* audio blocked */ }
    }
    const CAST_ROOT = { W: 523.25, U: 587.33, B: 349.23, R: 440, G: 392 };
    const PITCH_STEPS = [1, 1.12, 1.26, 1.33, 1.5, 1.68, 1.89, 2.0];
    let streakN = 0, streakAt = 0;
    function streakMult() {
        const now = Date.now();
        streakN = (now - streakAt) < 1100 ? Math.min(PITCH_STEPS.length - 1, streakN + 1) : 0;
        streakAt = now;
        return PITCH_STEPS[streakN];
    }
    const SFX = {
        get enabled() { return sfxOn; },
        get _ac() { return ctx(); },
        snap() {
            const m = streakMult();
            noise(0.028, 1450 * Math.min(1.25, m), 1.4, 0.045, 0, 'bandpass');
            tone(210 * Math.min(1.3, m), 0.055, 'triangle', 0.045, 105 * Math.min(1.3, m));
            vibe(10);
        },
        tap() {
            tone(620, 0.045, 'sine', 0.036, 740);
            tone(1240, 0.035, 'sine', 0.015, 1480);
            vibe(8);
        },
        cast(colors) {
            const m = streakMult();
            const root = (Array.isArray(colors) && colors.length === 1 && CAST_ROOT[colors[0]]) || 440;
            const r = root * Math.min(1.35, m);
            tone(r, 0.14, 'triangle', 0.055, r * 1.12);
            tone(r * 1.5, 0.18, 'sine', 0.045, r * 1.56, 0.024);
            tone(r * 2, 0.16, 'sine', 0.022, r * 2.04, 0.048);
            vibe(14);
        },
        hit() {
            const m = streakMult();
            tone(135 * Math.min(1.25, m), 0.15, 'sine', 0.11, 42);
            noise(0.085, 340, 0.9, 0.065, 0, 'lowpass');
            vibe(32);
        },
        heal() {
            [440, 554.37, 659.25, 880].forEach((f, i) => tone(f, 0.17, i === 0 ? 'triangle' : 'sine', 0.042 - i * 0.005, f * 1.01, i * 0.045));
        },
        dissolve(kind) {
            if (kind === 'exile') {
                tone(660, 0.22, 'sine', 0.045, 1320);
                tone(990, 0.20, 'sine', 0.025, 1980, 0.04);
                noise(0.14, 2400, 1.2, 0.028, 0.02, 'highpass');
            } else {
                tone(260, 0.18, 'triangle', 0.048, 92);
                noise(0.16, 420, 0.8, 0.045, 0, 'lowpass');
            }
        },
        turnStart() {
            tone(523.25, 0.30, 'sine', 0.028, 526);
            tone(1046.5, 0.22, 'sine', 0.010, 1052, 0.015);
        },
        sparkle() { const m = streakMult(); [659, 880, 1175, 1568].forEach((f, i) => tone(f * Math.min(1.25, m), 0.16, 'sine', 0.055, f * 1.04, i * 0.055)); vibe([16, 30, 22]); },
        victory() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.24, 'triangle', 0.068, null, i * 0.09)); vibe([20, 40, 25, 40, 40]); },
        defeat() { [293.66, 261.63, 220, 174.61].forEach((f, i) => tone(f, 0.26, 'triangle', 0.05, null, i * 0.11)); vibe(45); }
    };
    window.SFX = SFX;
    function syncSfxBtn() {
        const b = $('sfxBtn');
        if (!b) return;
        b.textContent = sfxOn ? '🔊' : '🔇';
        b.setAttribute('aria-pressed', String(sfxOn));
        b.title = sfxOn ? 'Sound effects: ON (tap to mute)' : 'Sound effects: OFF (tap to enable)';
    }
    window.toggleSfx = function () {
        sfxOn = !sfxOn;
        store.set('sfxOn', sfxOn ? '1' : '0');
        syncSfxBtn();
        if (sfxOn) SFX.tap();
        toast(sfxOn ? '🔊 Sound effects on' : '🔇 Sound effects muted');
    };
    syncSfxBtn();

    // ---- 2. Pod-Chip Floating Deltas, Creature Hit Shake & SFX Hooks ----
    const TRACK = { game: null, life: {}, dmg: {}, handN: 0, over: false, seeded: false };
    function spawnPodDelta(seatIdx, diff) {
        if (!diff || reduced()) return;
        const chip = document.querySelector(`.pod-chip[data-seat="${seatIdx}"]`);
        if (!chip) return;
        const r = chip.getBoundingClientRect();
        if (!r.width && !r.height) return;
        const tag = document.createElement('div');
        tag.className = 'arena-delta ' + (diff < 0 ? 'hit' : 'heal');
        tag.setAttribute('aria-hidden', 'true');
        tag.textContent = (diff > 0 ? '+' : '') + diff;
        tag.style.left = Math.round(r.left + r.width / 2) + 'px';
        tag.style.top = Math.round(r.top + r.height / 2) + 'px';
        document.body.appendChild(tag);
        setTimeout(() => tag.remove(), 1000);
    }

    function afterRenderGame() {
        if (typeof G === 'undefined' || !G) return;
        if (TRACK.game !== G) {
            TRACK.game = G; TRACK.life = {}; TRACK.dmg = {}; TRACK.over = false; TRACK.seeded = false;
            TRACK.handN = me() ? me().hand.length : 0;
        }
        const curLife = {};
        const curDmg = {};
        G.players.forEach(P => {
            curLife[P.i] = P.life;
            (P.bf || []).forEach(o => { if (o.dmg) curDmg[o.uid] = o.dmg; });
        });
        if (TRACK.seeded) {
            let anyHit = false, anyHeal = false;
            G.players.forEach(P => {
                const prev = TRACK.life[P.i];
                if (prev !== undefined && prev !== P.life) {
                    const diff = P.life - prev;
                    if (diff < 0) anyHit = true; else anyHeal = true;
                    if (G.players.length > 2 && P.i !== seatNow()) spawnPodDelta(P.i, diff);
                }
            });
            Object.entries(curDmg).forEach(([uid, d]) => {
                if ((TRACK.dmg[uid] || 0) < d) {
                    anyHit = true;
                    if (!reduced()) {
                        const el = document.querySelector(`.perm[data-uid="${uid}"]`);
                        if (el) { el.classList.remove('perm-hit-shake'); void el.offsetWidth; el.classList.add('perm-hit-shake'); setTimeout(() => el.classList.remove('perm-hit-shake'), 420); }
                    }
                }
            });
            const myHandN = me() ? me().hand.length : 0;
            if (myHandN > TRACK.handN) SFX.snap();
            TRACK.handN = myHandN;
            if (anyHit) SFX.hit();
            else if (anyHeal) SFX.heal();
            if (G.over && !TRACK.over) {
                TRACK.over = true;
                if (window.lastResult && window.lastResult.winner === 0) {
                    SFX.victory();
                    if (typeof window.arenaMatPulse === 'function') window.arenaMatPulse('win');
                } else if (window.lastResult && window.lastResult.winner !== null) SFX.defeat();
            }
        }
        TRACK.life = curLife;
        TRACK.dmg = curDmg;
        TRACK.seeded = true;
        renderUndoManaBtn();
        clearManaPreview();
    }

    if (typeof window.renderGame === 'function') {
        const origRenderGame = window.renderGame;
        window.renderGame = function () {
            const res = origRenderGame.apply(this, arguments);
            try { afterRenderGame(); } catch (e) { /* non-fatal */ }
            return res;
        };
    }
    if (typeof window.humanCast === 'function') {
        const origCast = window.humanCast;
        window.humanCast = function () {
            const obj = typeof findObj === 'function' ? findObj(arguments[0]) : null;
            SFX.cast(obj && obj.card && obj.card.colors);
            clearUndoMana();
            return origCast.apply(this, arguments);
        };
    }
    if (typeof window.humanPlayLand === 'function') {
        const origLand = window.humanPlayLand;
        window.humanPlayLand = function () { SFX.snap(); return origLand.apply(this, arguments); };
    }
    if (typeof window.celebratePull === 'function') {
        const origCel = window.celebratePull;
        window.celebratePull = function () { SFX.sparkle(); return origCel.apply(this, arguments); };
    }
    if (typeof window.peelPack === 'function') {
        const origPeel = window.peelPack;
        window.peelPack = function () { SFX.snap(); return origPeel.apply(this, arguments); };
    }

    // ---- 3. Quick-Play Double-Tap & Undo Last Manual Mana Tap ----
    let lastHandTap = { uid: null, at: 0 };
    if (typeof window.showGameCard === 'function') {
        const origShow = window.showGameCard;
        window.showGameCard = function (uid) {
            const now = Date.now();
            const o = typeof findObj === 'function' ? findObj(uid) : null;
            const P = typeof me === 'function' ? me() : null;
            if (o && P && P.hand && P.hand.includes(o) && lastHandTap.uid === uid && (now - lastHandTap.at) < 380) {
                lastHandTap = { uid: null, at: 0 };
                closeSheet();
                const r = Rx(o);
                if (r.kind === 'land' && canPlayLand(P, o)) { humanPlayLand(uid); return; }
                if (r.kind !== 'land' && canCastNow(P, o) && canPay(P, o)) { humanCast(uid); return; }
            }
            lastHandTap = { uid, at: now };
            return origShow.apply(this, arguments);
        };
    }

    function clearUndoMana() { if (typeof G !== 'undefined' && G) G._undoMana = []; }
    if (typeof window.tapForMana === 'function') {
        const origTap = window.tapForMana;
        window.tapForMana = function (uid, color) {
            const P = typeof me === 'function' ? me() : null;
            const o = typeof onBf === 'function' ? onBf(uid) : null;
            const beforePool = P ? (P.pool || []).length : 0;
            const beforeLife = P ? P.life : 0;
            const inPay = typeof G !== 'undefined' && G && G.mode && G.mode.type === 'pay';
            const res = origTap.apply(this, arguments);
            if (!inPay && P && o && o.tapped && (P.pool || []).length > beforePool) {
                SFX.tap();
                G._undoMana = G._undoMana || [];
                G._undoMana.push({ uid: o.uid, added: (P.pool || []).length - beforePool, lifeDelta: beforeLife - P.life, turn: G.turn, phase: G.phase });
                renderUndoManaBtn();
            }
            return res;
        };
    }
    window.undoManaTap = function () {
        if (typeof G === 'undefined' || !G || !G._undoMana || !G._undoMana.length) return;
        const P = me();
        const rec = G._undoMana.pop();
        if (!rec || rec.turn !== G.turn || rec.phase !== G.phase) { clearUndoMana(); renderUndoManaBtn(); return; }
        const o = onBf(rec.uid);
        if (!o || !o.tapped || (P.pool || []).length < rec.added) { toast('That mana has already been used.'); clearUndoMana(); renderUndoManaBtn(); return; }
        o.tapped = false;
        P.pool.splice(P.pool.length - rec.added, rec.added);
        if (rec.lifeDelta) P.life += rec.lifeDelta;
        SFX.tap();
        toast(`↩ Untapped ${o.card.name}`);
        renderGame();
    };
    function renderUndoManaBtn() {
        const mc = document.querySelector('#midBar .mid-controls');
        if (!mc || typeof G === 'undefined' || !G) return;
        const old = $('undoManaBtn');
        const list = (G._undoMana || []).filter(r => r.turn === G.turn && r.phase === G.phase);
        G._undoMana = list;
        const P = me();
        const show = list.length > 0 && P && (P.pool || []).length > 0 && !(G.mode && G.mode.type === 'pay');
        if (!show) { if (old) old.remove(); return; }
        if (!old) {
            const btn = document.createElement('button');
            btn.id = 'undoManaBtn';
            btn.type = 'button';
            btn.className = 'btn small';
            btn.textContent = '↩ Undo mana tap';
            btn.title = 'Untap the last land you tapped manually';
            btn.onclick = () => window.undoManaTap();
            mc.appendChild(btn);
        }
    }

    // ---- 4. Arena-Style Mana Tap Preview on Hand Hover / Focus ----
    function clearManaPreview() {
        document.querySelectorAll('.perm.mana-preview').forEach(el => el.classList.remove('mana-preview'));
    }
    function previewManaFor(uid) {
        clearManaPreview();
        if (typeof G === 'undefined' || !G || G.over || G.busy || typeof planPayment !== 'function') return;
        const P = me();
        const o = findObj(uid);
        if (!P || !o || Rx(o).kind === 'land' || !canCastNow(P, o)) return;
        try {
            const plan = planPayment(P, parseCost(o.card.cost), typeof extraCost === 'function' ? extraCost(P, o) : 0);
            if (!plan || !plan.length) return;
            plan.forEach(src => {
                const u = src && (src.uid || (src.o && src.o.uid));
                if (!u) return;
                const el = document.querySelector(`#meSide .perm[data-uid="${u}"]`);
                if (el) el.classList.add('mana-preview');
            });
        } catch (e) { /* safe ignore */ }
    }
    document.addEventListener('pointerover', e => {
        const hc = e.target && e.target.closest ? e.target.closest('#hand .hc.playable') : null;
        if (hc && hc.dataset.uid) previewManaFor(Number(hc.dataset.uid));
    }, { passive: true });
    document.addEventListener('pointerout', e => {
        const hc = e.target && e.target.closest ? e.target.closest('#hand .hc.playable') : null;
        if (hc) clearManaPreview();
    }, { passive: true });

    // ---- 5. Remember Last Match Setup ("Instant Match" Card on Play Tab) ----
    if (typeof window.startMatch === 'function') {
        const origStart = window.startMatch;
        window.startMatch = function () {
            try {
                const sel = $('playDeck');
                const idx = sel ? Number(sel.value) : 0;
                const d = profile && profile.decks && profile.decks[idx];
                if (d) {
                    store.set('lastMatchSetup:' + (accounts && accounts.current || 'default'), {
                        deckId: d.id, deckName: d.name, format: d.format,
                        oppName: (typeof chosenOpponent !== 'undefined' && chosenOpponent && chosenOpponent.name) || ''
                    });
                }
            } catch (e) { /* ignore */ }
            return origStart.apply(this, arguments);
        };
    }
    window.launchInstantMatch = function () {
        const saved = store.get('lastMatchSetup:' + (accounts && accounts.current || 'default'), null);
        if (!saved || !profile || !profile.decks.length) return;
        const idx = profile.decks.findIndex(d => d.id === saved.deckId);
        if (idx >= 0 && $('playDeck')) { $('playDeck').value = String(idx); if (typeof renderPlayView === 'function') renderPlayView(); }
        if (typeof startMatch === 'function') startMatch();
    };
    if (typeof window.renderPlayView === 'function') {
        const origPlay = window.renderPlayView;
        window.renderPlayView = function () {
            const res = origPlay.apply(this, arguments);
            try {
                const box = $('deckPick');
                const saved = store.get('lastMatchSetup:' + (accounts && accounts.current || 'default'), null);
                if (!box || !saved || !profile || !profile.decks.length) return res;
                const d = profile.decks.find(x => x.id === saved.deckId);
                if (!d || deckProblems(d).length) return res;
                const existing = $('instantMatchCard');
                if (existing) existing.remove();
                const card = document.createElement('div');
                card.id = 'instantMatchCard';
                card.className = 'instant-match-card';
                card.innerHTML = `<div class="im-info"><strong>⚡ Jump Right Back In</strong><span class="note">Last deck: <b>${esc(d.name)}</b> (${esc(FORMATS[d.format].name)})${saved.oppName ? ` · vs ${esc(saved.oppName)}` : ''}</span></div><button type="button" class="btn primary" onclick="launchInstantMatch()">⚔️ Instant Match</button>`;
                box.prepend(card);
            } catch (e) { /* ignore */ }
            return res;
        };
    }

    // ---- 6. "New Pulls That Fit This Deck" Strip in Deck Builder ----
    if (typeof window.renderDeckPanel === 'function') {
        const origDeckPanel = window.renderDeckPanel;
        window.renderDeckPanel = function () {
            const res = origDeckPanel.apply(this, arguments);
            try {
                if (!editing || editing.starter || !$('mxStats')) return res;
                const old = $('newPullsStrip');
                if (old) old.remove();
                const cmd = editing.commander && CARDS.get(editing.commander);
                const allowedCi = cmd ? deckCi(editing) : null;
                const candidates = Object.entries(profile.collection || {})
                    .filter(([id, cnt]) => cnt > 0 && !editing.cards[id] && editing.commander !== id && editing.commander2 !== id)
                    .map(([id]) => CARDS.get(id))
                    .filter(c => c && !isBasic(c) && rulesFor(c).support === 'full' && (!allowedCi || (c.ci || []).every(col => allowedCi.includes(col))))
                    .sort((a, b) => (+b.usd || 0) - (+a.usd || 0))
                    .slice(0, 8);
                if (!candidates.length) return res;
                const strip = document.createElement('div');
                strip.id = 'newPullsStrip';
                strip.className = 'panel new-pulls-strip';
                strip.innerHTML = `<h3>✨ Owned cards that fit this deck</h3><div class="new-pulls-row">${candidates.map(c => `<button type="button" class="new-pull-chip" onclick="addCardToDeck('${c.id}')" onmouseenter="if(typeof mxHover==='function') mxHover('${c.id}')" title="Add ${esc(c.name)} to deck">${c.imgS ? `<img src="${c.imgS}" alt="">` : ''}<span><strong>${esc(c.name)}</strong><small>${esc(c.cost || '')}${+c.usd ? ` · ${usd(+c.usd)}` : ''}</small></span><b>＋</b></button>`).join('')}</div>`;
                $('mxStats').after(strip);
            } catch (e) { /* ignore */ }
            return res;
        };
    }
    window.addCardToDeck = function (id) {
        if (!editing || !CARDS.get(id)) return;
        editing.cards[id] = (editing.cards[id] || 0) + 1;
        SFX.snap();
        toast(`＋ Added ${CARDS.get(id).name}`);
        if (typeof builderChanged === 'function') builderChanged();
    };

    // ---- 7. Sticky "Match Ready" Bar & Commander Art Portraits on Play Tab ----
    function updateStickyMatchBar() {
        const vp = $('view-play');
        if (!vp || vp.classList.contains('hidden')) return;
        const sel = $('playDeck');
        const d = sel && profile && profile.decks && profile.decks[Number(sel.value)];
        const opp = typeof chosenOpponent !== 'undefined' ? chosenOpponent : null;
        let bar = $('stickyMatchBar');
        // Only show the sticky Match Ready bar once both a deck AND an opponent are picked (so it never occludes step 2 or misleads!)
        if (!d || !opp) { if (bar) bar.remove(); }
        else {
            if (!bar) {
                bar = document.createElement('div');
                bar.id = 'stickyMatchBar';
                bar.className = 'sticky-match-bar';
                vp.appendChild(bar);
            }
            const probs = typeof deckProblems === 'function' ? deckProblems(d) : [];
            const cmdr = d.commander && CARDS.get(d.commander);
            const art = cmdr && (cmdr.imgS || cmdr.img);
            bar.innerHTML = `<div class="smb-info">${art ? `<img class="smb-av" src="${art}" alt="">` : ''}<div class="smb-txt"><strong>${esc(d.name)}</strong><span class="note">vs ${esc(opp.name || 'Opponent')} · ${esc(FORMATS[d.format].name)}${probs.length ? ` · ⚠ ${probs.length} to fix` : ''}</span></div></div>
                <button type="button" class="btn primary smb-go" ${probs.length ? 'disabled' : ''} onclick="const sb = document.getElementById('startBtn'); if (sb && !sb.disabled) sb.click(); else startMatch();">⚔️ Start Match</button>`;
        }
        // Inject commander art thumbnails into deck tiles inside #deckPick
        document.querySelectorAll('#deckPick .opp.dk').forEach(btn => {
            if (btn.querySelector('.dk-art')) return;
            const m = (btn.getAttribute('onclick') || '').match(/playPickDeck\((\d+)\)/);
            if (!m) return;
            const dk = profile.decks[Number(m[1])];
            const c = dk && dk.commander && CARDS.get(dk.commander);
            if (c && (c.imgS || c.img)) {
                const img = document.createElement('img');
                img.className = 'dk-art';
                img.src = c.imgS || c.img;
                img.alt = '';
                btn.prepend(img);
            }
        });
    }
    if (typeof window.renderOpponents === 'function') {
        const origOpp = window.renderOpponents;
        window.renderOpponents = function () {
            const res = origOpp.apply(this, arguments);
            try { updateStickyMatchBar(); } catch (e) { /* ok */ }
            return res;
        };
    }

    // ---- 8. Mobile Deck Builder Sub-Tabs (Decklist | Collection | Curve & Hand) ----
    let mobDeckTab = 'deck';
    window.setMobDeckTab = function (t) {
        mobDeckTab = t;
        const b = $('builder');
        if (b) b.dataset.mobTab = t;
        document.querySelectorAll('#mobDeckTabs [data-mt]').forEach(el => el.classList.toggle('on', el.dataset.mt === t));
    };
    // Duplicate #mobDeckTabs removed (2026-12-13): Deckbuilder has its own native mobile tab strip.

    // ---- 9. Locker "Live Setup Preview" Banner ----
    function injectLockerPreview() {
        const host = document.querySelector('#modalHost .locker');
        if (!host || typeof cosState !== 'function') return;
        const old = $('lockerPreview');
        if (old) old.remove();
        const s = cosState();
        const slv = cosItem(s.sleeve) || COSMETICS[0];
        const comp = cosItem(s.companion);
        const look = (() => { try { return JSON.parse(localStorage.getItem('spLook') || '{}').name || 'classic'; } catch (e) { return 'classic'; } })();
        const matKey = (() => { try { return localStorage.getItem('spArenaMat') || 'auto'; } catch (e) { return 'auto'; } })();
        const matObj = typeof ARENA_MATS !== 'undefined' ? (ARENA_MATS.find(m => m.id === matKey) || ARENA_MATS[0]) : null;
        const bgStyle = matObj && matObj.img ? `background-image: linear-gradient(color-mix(in srgb, var(--bg-canvas) 45%, transparent), color-mix(in srgb, var(--bg-canvas) 65%, transparent)), url('${matObj.img}');` : '';
        const slvHTML = slv && slv.img ? `<img class="lp-sleeve" src="${slv.img}" alt="${esc(slv.name)}">` : `<span class="lp-sleeve lp-css" style="background:${slv && slv.css ? slv.css : 'var(--bg-inset)'}"></span>`;
        const compHTML = comp && comp.thumb ? `<img class="lp-comp" src="${comp.thumb}" alt="${esc(comp.name)}">` : `<span class="lp-comp empty">🐾</span>`;
        const prev = document.createElement('div');
        prev.id = 'lockerPreview';
        prev.className = 'locker-preview';
        if (bgStyle) prev.setAttribute('style', bgStyle);
        prev.innerHTML = `<div class="lp-items">${slvHTML}${compHTML}</div><div class="lp-meta"><small>Active table loadout</small><strong>${esc(look.charAt(0).toUpperCase() + look.slice(1))} · ${esc(slv ? slv.name : 'Classic')}</strong><span>${esc(matObj ? matObj.name : 'Auto Playmat')} · ${esc(comp && comp.id !== 'none' ? comp.name : 'No companion')}</span></div>`;
        const tabs = host.querySelector('.locker-tabs');
        if (tabs) tabs.before(prev);
    }
    if (typeof window.lockerPanel === 'function') {
        const origLP = window.lockerPanel;
        window.lockerPanel = function () {
            const res = origLP.apply(this, arguments);
            try { injectLockerPreview(); } catch (e) { /* ok */ }
            return res;
        };
        window.lookPanel = function () { window.lockerPanel(); };
    }

    // ---- 10. Desktop Power-User Hotkeys & ? Cheat-Sheet ----
    window.showHotkeysModal = function () {
        showModal(`<h2>⌨️ Keyboard Shortcuts</h2>
            <div class="hotkey-grid">
                <div><kbd>E</kbd><span>End your turn</span></div>
                <div><kbd>A</kbd><span>Go to combat / All Attack</span></div>
                <div><kbd>R</kbd><span>Resolve / Pass priority</span></div>
                <div><kbd>Shift+Enter</kbd><span>Toggle Auto-pass turn</span></div>
                <div><kbd>Space</kbd><span>Skip opponent play-by-play</span></div>
                <div><kbd>L</kbd><span>Open / close Game Log</span></div>
                <div><kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd><span>Switch opponent seat (4P Pod)</span></div>
                <div><kbd>Esc</kbd><span>Close sheet / modal</span></div>
            </div>
            <div class="row" style="justify-content:center; margin-top:12px;"><button class="btn primary" onclick="closeModal()">Got it</button></div>`);
    };
    document.addEventListener('keydown', e => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const tag = (document.activeElement && document.activeElement.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
        if (!$('game') || $('game').classList.contains('hidden')) return;
        if (e.key === '?') { e.preventDefault(); window.showHotkeysModal(); return; }
        if ($('modalHost') && $('modalHost').innerHTML.trim()) return;
        const k = e.key.toLowerCase();
        if (k === 'e' && $('turnBtn') && !$('turnBtn').disabled && typeof endMyTurn === 'function') { e.preventDefault(); endMyTurn(); }
        else if (k === 'a') {
            if (typeof G !== 'undefined' && G && G.mode && G.mode.type === 'attack' && typeof allAttack === 'function') { e.preventDefault(); allAttack(); }
            else if (typeof G !== 'undefined' && G && G.phase === 'main1' && G.active === seatNow() && !G.busy && typeof goToCombat === 'function') { e.preventDefault(); goToCombat(); }
        }
        else if (k === 'r' && typeof G !== 'undefined' && G && G.mode && G.mode.type === 'respond' && typeof passPriority === 'function') { e.preventDefault(); passPriority(); }
        else if (k === 'l') {
            e.preventDefault();
            if (typeof toggleLog === 'function' && !isPhone()) toggleLog();
            else if (typeof logSheet === 'function') logSheet();
        }
    });

    // ---- 11. Pokémon TCG Pocket-Style Drag-to-Tear Pack Seam & Swipe-to-Flip Stack ----
    let packDrag = null;
    document.addEventListener('pointerdown', e => {
        const pk = e.target && e.target.closest ? e.target.closest('.pack3d:not(.peeling)') : null;
        if (pk) { packDrag = { kind: 'tear', el: pk, x0: e.clientX, done: false }; return; }
        const st = e.target && e.target.closest ? e.target.closest('.pstack') : null;
        if (st) { packDrag = { kind: 'flip', el: st, x0: e.clientX, done: false }; }
    }, { passive: true });
    document.addEventListener('pointermove', e => {
        if (!packDrag || packDrag.done) return;
        const dx = Math.abs(e.clientX - packDrag.x0);
        if (packDrag.kind === 'tear') {
            const pct = Math.min(100, Math.round(dx / 65 * 100));
            packDrag.el.style.setProperty('--tear-pct', pct + '%');
            if (dx >= 58) {
                packDrag.done = true;
                packDrag.el.style.removeProperty('--tear-pct');
                const areaId = (packDrag.el.id || '').replace(/^p3d-/, '');
                if (areaId && typeof peelPack === 'function') peelPack(areaId);
                else packDrag.el.click();
            }
        } else if (packDrag.kind === 'flip' && dx >= 46) {
            packDrag.done = true;
            const areaId = (packDrag.el.id || '').replace(/^ps-/, '');
            if (areaId && typeof nextPackCard === 'function') nextPackCard(areaId);
        }
    }, { passive: true });
    document.addEventListener('pointerup', () => {
        if (packDrag && packDrag.el) packDrag.el.style.removeProperty('--tear-pct');
        packDrag = null;
    }, { passive: true });

    // ---- 12. Balatro-Style 3D Card Hover Tilt + Creature Damage Popups + Daily Quest Match Hook ----
    if (!reduced()) {
        let tilted = null;
        document.addEventListener('pointermove', e => {
            if (e.pointerType === 'touch') return;
            const card = e.target && e.target.closest ? e.target.closest('#game .hcard, #game .perm') : null;
            if (tilted && tilted !== card) { tilted.style.removeProperty('--rx'); tilted.style.removeProperty('--ry'); tilted = null; }
            if (!card) return;
            tilted = card;
            const r = card.getBoundingClientRect();
            if (!r.width || !r.height) return;
            const nx = ((e.clientX - r.left) / r.width - 0.5) * 2;
            const ny = ((e.clientY - r.top) / r.height - 0.5) * 2;
            card.style.setProperty('--ry', (nx * 7).toFixed(2) + 'deg');
            card.style.setProperty('--rx', (-ny * 7).toFixed(2) + 'deg');
        }, { passive: true });
        document.addEventListener('pointerout', e => {
            if (tilted && (!e.relatedTarget || !tilted.contains(e.relatedTarget))) {
                tilted.style.removeProperty('--rx'); tilted.style.removeProperty('--ry'); tilted = null;
            }
        }, { passive: true });
    }

    // Track creature damage deltas & game-end quest credit after renderGame
    const prevDmg = new Map();
    let questGameRef = null;
    if (typeof window.renderGame === 'function') {
        const origRG = window.renderGame;
        window.renderGame = function () {
            const ret = origRG.apply(this, arguments);
            try {
                if (typeof G !== 'undefined' && G && G.players) {
                    if (G.over && questGameRef !== G && typeof questProgress === 'function' && !silent()) {
                        questGameRef = G;
                        questProgress('games', 1);
                        const mySeat = typeof seatNow === 'function' ? seatNow() : 0;
                        if (G.winner === mySeat) questProgress('wins', 1);
                    }
                    if (!reduced() && !silent()) {
                        const seen = new Set();
                        G.players.forEach(P => (P.bf || []).forEach(o => {
                            seen.add(o.uid);
                            const prev = prevDmg.get(o.uid) || 0;
                            const cur = o.dmg || 0;
                            if (cur > prev) {
                                const el = document.querySelector(`#game .perm[data-uid="${o.uid}"]`);
                                if (el) {
                                    const pop = document.createElement('span');
                                    pop.className = 'gf-dmg-pop';
                                    pop.textContent = `-${cur - prev}`;
                                    el.appendChild(pop);
                                    setTimeout(() => pop.remove(), 900);
                                }
                            }
                            prevDmg.set(o.uid, cur);
                        }));
                        for (const k of prevDmg.keys()) if (!seen.has(k)) prevDmg.delete(k);
                    }
                }
            } catch (e) { /* non-fatal */ }
            return ret;
        };
    }

    // ---- 13. Native Phone Touch Gestures (Long-Press Card Inspect & Swipe Hand Drawer) ----
    let lpTimer = null, lpStart = null, lpFired = false;
    let handSwipe = null;
    function clearLP() { if (lpTimer) { clearTimeout(lpTimer); lpTimer = null; } lpStart = null; }

    document.addEventListener('pointerdown', e => {
        if (e.pointerType !== 'touch') return;
        const game = $('game');
        if (!game || game.classList.contains('hidden')) return;

        // Track swipe-up/down on the hand dock or toggle pill
        const dock = e.target.closest && e.target.closest('#game .dock, #game .phone-hand-toggle');
        if (dock) handSwipe = { x: e.clientX, y: e.clientY, t: Date.now() };

        // 380ms long-press on any battlefield permanent or hand card opens full card inspection safely
        const cardEl = e.target.closest && e.target.closest('#game .perm[data-uid], #game .hc[data-uid]');
        if (cardEl && typeof window.showGameCard === 'function') {
            const uid = Number(cardEl.dataset.uid);
            if (!uid) return;
            lpStart = { x: e.clientX, y: e.clientY };
            lpFired = false;
            lpTimer = setTimeout(() => {
                lpTimer = null;
                lpFired = true;
                try { if (navigator.vibrate) navigator.vibrate(14); } catch (err) { /* ok */ }
                window.showGameCard(uid);
            }, 380);
        }
    }, { passive: true });

    document.addEventListener('pointermove', e => {
        if (lpStart && (Math.hypot(e.clientX - lpStart.x, e.clientY - lpStart.y) > 10)) clearLP();
    }, { passive: true });

    document.addEventListener('pointerup', e => {
        clearLP();
        if (handSwipe && e.pointerType === 'touch') {
            const dy = e.clientY - handSwipe.y;
            const dx = Math.abs(e.clientX - handSwipe.x);
            const dt = Date.now() - handSwipe.t;
            const game = $('game');
            if (game && dt < 500 && Math.abs(dy) >= 28 && Math.abs(dy) > dx * 1.2) {
                const wantOpen = dy < 0;
                const isOpen = game.classList.contains('phone-hand-open');
                if (wantOpen !== isOpen && typeof window.togglePhoneHand === 'function') window.togglePhoneHand();
                else if (wantOpen !== isOpen) game.classList.toggle('phone-hand-open', wantOpen);
            }
        }
        handSwipe = null;
    }, { passive: true });

    document.addEventListener('pointercancel', () => { clearLP(); handSwipe = null; }, { passive: true });

    // Suppress accidental click right after a long-press card inspection
    document.addEventListener('click', e => {
        if (lpFired) {
            lpFired = false;
            e.preventDefault();
            e.stopPropagation();
        }
    }, true);
})();
