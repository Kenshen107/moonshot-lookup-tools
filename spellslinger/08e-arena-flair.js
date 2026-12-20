// =====================================================================
// Arena UI Flair (2026-11-27): subtle ambient backdrop, 3D holographic
// card tilt & specular glare on desktop hover, live life-total impact +
// floating damage/heal deltas, summon entrance slam, card-draw glide,
// and turn-handoff glow sweep. Skips timers/effects in tests & autoplay.
// Loaded right after 08d-open-board.js.
// =====================================================================
'use strict';

(function initArenaFlair() {
    const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isAuto = () => (typeof AUTOPLAY !== 'undefined' && AUTOPLAY) || !!window.__TEST || !!window.__LAB;

    // 1. Ambient arcane backdrop behind the non-game shell (pure CSS tokens)
    if (document.body && !$('arenaBg')) {
        const bg = document.createElement('div');
        bg.id = 'arenaBg';
        bg.setAttribute('aria-hidden', 'true');
        document.body.prepend(bg);
    }

    // 2. Delegated 3D holographic tilt & specular glare (desktop fine pointer only)
    const TILT_SEL = '.ctile, .mx-preview, .asc-tile, .vault-slot:not(.empty), .hc, .pk-card, .pack-card';
    let activeTilt = null;
    function clearTilt() {
        if (!activeTilt) return;
        activeTilt.classList.remove('arena-tilting');
        activeTilt.style.removeProperty('--tilt-rx');
        activeTilt.style.removeProperty('--tilt-ry');
        activeTilt.style.removeProperty('--glare-x');
        activeTilt.style.removeProperty('--glare-y');
        activeTilt = null;
    }
    if (typeof matchMedia === 'function' && matchMedia('(hover: hover) and (pointer: fine)').matches) {
        document.addEventListener('pointermove', e => {
            if (reduced() || isAuto()) { clearTilt(); return; }
            const el = e.target && e.target.closest ? e.target.closest(TILT_SEL) : null;
            if (!el || !el.querySelector('img')) { clearTilt(); return; }
            if (activeTilt && activeTilt !== el) clearTilt();
            activeTilt = el;
            const r = el.getBoundingClientRect();
            if (!r.width || !r.height) return;
            const px = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
            const py = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
            const ry = ((px - 0.5) * 8).toFixed(2);
            const rx = ((0.5 - py) * 8).toFixed(2);
            el.style.setProperty('--tilt-rx', rx + 'deg');
            el.style.setProperty('--tilt-ry', ry + 'deg');
            el.style.setProperty('--glare-x', (px * 100).toFixed(1) + '%');
            el.style.setProperty('--glare-y', (py * 100).toFixed(1) + '%');
            el.classList.add('arena-tilting');
        }, { passive: true });
        document.addEventListener('pointerdown', clearTilt, { passive: true });
        window.addEventListener('scroll', clearTilt, { passive: true });
    }

    // 2b. 60fps Canvas Spell & Combat Particle VFX Layer (#arenaVfx) — sleeps when idle
    const VFX_PALETTE = {
        W: ['#fef08a', '#fde68a', '#ffffff'],
        U: ['#38bdf8', '#7dd3fc', '#e0f2fe'],
        B: ['#c084fc', '#a855f7', '#e9d5ff'],
        R: ['#fb7185', '#f97316', '#fde047'],
        G: ['#4ade80', '#22c55e', '#bbf7d0'],
        M: ['#f59e0b', '#ec4899', '#38bdf8'],
        C: ['#cbd5e1', '#94a3b8', '#f8fafc'],
        hit: ['#ef4444', '#f97316', '#fca5a5'],
        heal: ['#4ade80', '#fde68a', '#bbf7d0']
    };
    const vfx = { cv: null, ctx: null, parts: [], rings: [], raf: 0, last: 0 };
    function vfxPaletteFor(card) {
        const cols = (card && (card.colors || card.color_identity)) || [];
        if (cols.length > 1) return VFX_PALETTE.M;
        if (cols.length === 1 && VFX_PALETTE[cols[0]]) return VFX_PALETTE[cols[0]];
        const cost = String((card && card.cost) || '');
        const found = ['W', 'U', 'B', 'R', 'G'].filter(c => cost.includes('{' + c + '}'));
        if (found.length > 1) return VFX_PALETTE.M;
        if (found.length === 1) return VFX_PALETTE[found[0]];
        return VFX_PALETTE.C;
    }
    function vfxEnsure() {
        const g = $('game');
        if (!g || isAuto() || reduced()) return null;
        if (!vfx.cv || !vfx.cv.isConnected) {
            let cv = $('arenaVfx');
            if (!cv) {
                cv = document.createElement('canvas');
                cv.id = 'arenaVfx';
                cv.className = 'arena-vfx';
                cv.setAttribute('aria-hidden', 'true');
                g.appendChild(cv);
            }
            vfx.cv = cv;
            vfx.ctx = cv.getContext('2d');
        }
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight);
        if (vfx.cv.width !== Math.round(w * dpr) || vfx.cv.height !== Math.round(h * dpr)) {
            vfx.cv.width = Math.round(w * dpr);
            vfx.cv.height = Math.round(h * dpr);
            vfx.cv.style.width = w + 'px';
            vfx.cv.style.height = h + 'px';
        }
        return vfx.ctx;
    }
    function vfxWake() {
        if (vfx.raf || isAuto() || reduced()) return;
        vfx.last = performance.now();
        vfx.raf = requestAnimationFrame(vfxTick);
    }
    function vfxTick(now) {
        vfx.raf = 0;
        const ctx = vfxEnsure();
        if (!ctx) { vfx.parts.length = 0; vfx.rings.length = 0; return; }
        const dt = Math.min(0.05, Math.max(0.004, (now - vfx.last) / 1000));
        vfx.last = now;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, innerWidth, innerHeight);
        ctx.globalCompositeOperation = 'lighter';
        for (let i = vfx.rings.length - 1; i >= 0; i--) {
            const rg = vfx.rings[i];
            rg.t += dt;
            if (rg.t >= rg.life) { vfx.rings.splice(i, 1); continue; }
            const p = rg.t / rg.life, ease = 1 - Math.pow(1 - p, 3);
            const rad = rg.r0 + (rg.r1 - rg.r0) * ease;
            ctx.beginPath();
            ctx.arc(rg.x, rg.y, rad, 0, Math.PI * 2);
            ctx.strokeStyle = rg.col;
            ctx.globalAlpha = (1 - p) * 0.72;
            ctx.lineWidth = Math.max(1, (1 - p) * rg.w);
            ctx.stroke();
        }
        for (let i = vfx.parts.length - 1; i >= 0; i--) {
            const pt = vfx.parts[i];
            pt.t += dt;
            if (pt.t >= pt.life) { vfx.parts.splice(i, 1); continue; }
            const p = pt.t / pt.life;
            pt.vx *= Math.pow(pt.drag, dt * 60);
            pt.vy = pt.vy * Math.pow(pt.drag, dt * 60) + pt.g * dt;
            pt.x += pt.vx * dt;
            pt.y += pt.vy * dt;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, Math.max(0.6, pt.r * (1 - p * 0.65)), 0, Math.PI * 2);
            ctx.fillStyle = pt.col;
            ctx.globalAlpha = (1 - p) * pt.a;
            ctx.fill();
        }
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
        if (vfx.parts.length || vfx.rings.length) vfx.raf = requestAnimationFrame(vfxTick);
    }
    function vfxBurst(x, y, pal, count = 18, opts = {}) {
        if (isAuto() || reduced() || !vfxEnsure()) return;
        const speed = opts.speed || 180, life = opts.life || 0.55, g = opts.g ?? 120;
        if (opts.ring !== false) {
            vfx.rings.push({ x, y, r0: opts.r0 || 8, r1: opts.r1 || 64, w: opts.rw || 3.5, col: pal[0], t: 0, life: life * 0.85 });
        }
        const n = Math.min(count, Math.max(0, 140 - vfx.parts.length));
        for (let i = 0; i < n; i++) {
            const ang = (opts.up ? (-Math.PI / 2 + (Math.random() - 0.5) * 1.4) : Math.random() * Math.PI * 2);
            const sp = speed * (0.35 + Math.random() * 0.85);
            vfx.parts.push({
                x: x + (Math.random() - 0.5) * 8, y: y + (Math.random() - 0.5) * 8,
                vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
                r: (opts.size || 3.2) * (0.55 + Math.random() * 0.75),
                col: pal[i % pal.length], a: 0.9, drag: 0.94, g,
                t: 0, life: life * (0.65 + Math.random() * 0.55)
            });
        }
        vfxWake();
    }
    function vfxTrail(a, b, pal) {
        if (!a || !b || isAuto() || reduced() || !vfxEnsure()) return;
        const steps = 14, dx = b.x - a.x, dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 1, nx = -dy / dist, ny = dx / dist;
        const curve = Math.min(60, dist * 0.2) * (a.x > b.x ? -1 : 1);
        for (let i = 0; i <= steps; i++) {
            const u = i / steps, inv = 1 - u;
            const mx = (a.x + b.x) / 2 + nx * curve, my = (a.y + b.y) / 2 + ny * curve;
            const x = inv * inv * a.x + 2 * inv * u * mx + u * u * b.x;
            const y = inv * inv * a.y + 2 * inv * u * my + u * u * b.y;
            vfx.parts.push({
                x, y, vx: (Math.random() - 0.5) * 28, vy: (Math.random() - 0.5) * 28 - 10,
                r: 2.2 + u * 2.4, col: pal[i % pal.length], a: 0.85, drag: 0.92, g: -15,
                t: 0, life: 0.28 + u * 0.32
            });
        }
        vfxBurst(b.x, b.y, pal, 16, { speed: 150, life: 0.48, r1: 52 });
    }
    function vfxShake(heavy) {
        const g = $('game');
        if (!g || reduced() || isAuto()) return;
        const cls = heavy ? 'arena-shake-heavy' : 'arena-shake';
        g.classList.remove('arena-shake', 'arena-shake-heavy');
        void g.offsetWidth;
        g.classList.add(cls);
        setTimeout(() => g.classList.remove(cls), heavy ? 420 : 280);
    }
    function flyCard(el, fromRect, toRect, obj) {
        if (!el || !fromRect || !toRect || reduced() || isAuto()) return false;
        const dx = (fromRect.left + fromRect.width / 2) - (toRect.left + toRect.width / 2);
        const dy = (fromRect.top + fromRect.height / 2) - (toRect.top + toRect.height / 2);
        if (Math.hypot(dx, dy) < 16) return false;
        const srcImg = el.querySelector('img');
        const imgUrl = (srcImg && srcImg.src) || (obj && obj.card && (obj.card.imgS || obj.card.img));
        if (!imgUrl || typeof document.body.appendChild !== 'function') return false;
        const ghost = document.createElement('img');
        ghost.className = 'arena-fly-card';
        ghost.src = imgUrl;
        ghost.alt = '';
        ghost.style.left = fromRect.left + 'px';
        ghost.style.top = fromRect.top + 'px';
        ghost.style.width = fromRect.width + 'px';
        ghost.style.height = fromRect.height + 'px';
        document.body.appendChild(ghost);
        const prevVis = el.style.visibility;
        el.style.visibility = 'hidden';
        const sx = toRect.width / Math.max(1, fromRect.width);
        const sy = toRect.height / Math.max(1, fromRect.height);
        const tx = (toRect.left + toRect.width / 2) - (fromRect.left + fromRect.width / 2);
        const ty = (toRect.top + toRect.height / 2) - (fromRect.top + fromRect.height / 2);
        const anim = ghost.animate([
            { transform: 'translate(0px, 0px) scale(1.06) rotate(-3deg)', opacity: 0.96 },
            { transform: `translate(${(tx * 0.55).toFixed(1)}px, ${(ty * 0.55 - 24).toFixed(1)}px) scale(1.12) rotate(2deg)`, opacity: 1, offset: 0.55 },
            { transform: `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) scale(${sx.toFixed(3)}, ${sy.toFixed(3)}) rotate(0deg)`, opacity: 1 }
        ], { duration: 310, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
        const finish = () => { ghost.remove(); el.style.visibility = prevVis; };
        anim.onfinish = finish;
        anim.oncancel = finish;
        setTimeout(finish, 360);
        return true;
    }

    // 3. Battle table feedback hooked cleanly around renderGame()
    const FX = { game: null, life: {}, perms: new Set(), permInfo: {}, piles: {}, hand: new Set(), handInfo: {}, stack: new Set(), turnKey: '', seeded: false };

    function spawnDelta(anchorEl, diff) {
        if (!anchorEl || !diff || reduced()) return;
        const r = anchorEl.getBoundingClientRect();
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

    function pulseLife(barId, diff, low) {
        const el = document.querySelector(`#${barId} .life`);
        if (!el) return;
        el.classList.toggle('life-low', !!low);
        if (!diff || reduced()) return;
        const cls = diff < 0 ? 'life-hit' : 'life-heal';
        el.classList.remove('life-hit', 'life-heal');
        void el.offsetWidth;
        el.classList.add(cls);
        spawnDelta(el, diff);
        const r = el.getBoundingClientRect();
        if (r.width || r.height) {
            const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
            if (diff < 0) {
                const amt = Math.abs(diff);
                vfxBurst(cx, cy, VFX_PALETTE.hit, Math.min(34, 12 + amt * 2), { speed: 160 + amt * 12, r1: 48 + Math.min(60, amt * 5), rw: amt >= 5 ? 4.5 : 3 });
                if (amt >= 4 || low) vfxShake(amt >= 8);
            } else {
                vfxBurst(cx, cy, VFX_PALETTE.heal, 14, { speed: 120, up: true, g: -60, r1: 44 });
            }
        }
        setTimeout(() => el.classList.remove(cls), 600);
        if (typeof window.arenaMatPulse === 'function') window.arenaMatPulse(diff < 0 ? 'hit' : 'heal');
    }

    let cmdBannerTimer = null;
    function showCommanderBanner(obj) {
        if (!obj || !obj.card || reduced() || isAuto()) return;
        const g = $('game');
        if (!g || g.classList.contains('hidden')) return;
        let el = document.getElementById('cmdEntranceBanner');
        if (!el) {
            el = document.createElement('div');
            el.id = 'cmdEntranceBanner';
            el.className = 'cmd-entrance';
            g.appendChild(el);
        }
        const pal = vfxPaletteFor(obj.card);
        const img = typeof cardImg === 'function' ? cardImg(obj.card) : (obj.card.img || '');
        const owner = (G && G.players && G.players[obj.owner]) ? G.players[obj.owner].name : '';
        el.style.setProperty('--cmd-c1', pal[0] || '#e6be6c');
        el.style.setProperty('--cmd-c2', pal[1] || '#58a6ff');
        el.innerHTML = `${img ? `<img class="ce-art" src="${img}" alt="">` : ''}
            <div class="ce-copy">
                <span class="ce-kicker">EXEC // COMMANDER ONLINE${owner ? ` · ${esc(owner.toUpperCase())}` : ''}</span>
                <strong class="ce-name">${esc(obj.card.name)}</strong>
            </div>`;
        el.classList.remove('show');
        void el.offsetWidth;
        el.classList.add('show');
        clearTimeout(cmdBannerTimer);
        cmdBannerTimer = setTimeout(() => el.classList.remove('show'), 1650);
    }

    // Living Aether-OS Lobby ambient leyline motes (auto-pauses when Home is hidden)
    (function initLobbyMotes() {
        const cv = document.getElementById('alMotes');
        if (!cv || reduced()) return;
        const ctx = cv.getContext('2d');
        if (!ctx) return;
        const motes = Array.from({ length: 34 }, (_, i) => ({
            x: Math.random(),
            y: Math.random(),
            r: 1.1 + Math.random() * 2.1,
            vy: -(0.008 + Math.random() * 0.018),
            vx: (Math.random() - 0.5) * 0.009,
            ph: Math.random() * Math.PI * 2,
            col: i % 3 === 0 ? '#58a6ff' : (i % 5 === 0 ? '#b794f4' : '#e6be6c')
        }));
        let last = 0, w = 0, h = 0;
        function syncSize() {
            const rect = cv.getBoundingClientRect();
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            const nw = Math.max(1, Math.round(rect.width * dpr));
            const nh = Math.max(1, Math.round(rect.height * dpr));
            if (nw !== w || nh !== h) { w = cv.width = nw; h = cv.height = nh; }
        }
        function tick(ts) {
            requestAnimationFrame(tick);
            const home = document.getElementById('view-home');
            if (document.hidden || !home || home.classList.contains('hidden') || document.body.classList.contains('table-open')) { last = ts; return; }
            const dt = Math.min(0.05, (ts - (last || ts)) / 1000);
            last = ts;
            syncSize();
            ctx.clearRect(0, 0, w, h);
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            for (const m of motes) {
                m.x = (m.x + m.vx * dt + 1) % 1;
                m.y = (m.y + m.vy * dt + 1) % 1;
                m.ph += dt * 1.9;
                const a = 0.22 + 0.42 * (0.5 + 0.5 * Math.sin(m.ph));
                const px = m.x * w, py = m.y * h, rr = m.r * dpr;
                ctx.globalAlpha = a * 0.35;
                ctx.fillStyle = m.col;
                ctx.beginPath(); ctx.arc(px, py, rr * 2.6, 0, Math.PI * 2); ctx.fill();
                ctx.globalAlpha = a;
                ctx.beginPath(); ctx.arc(px, py, rr, 0, Math.PI * 2); ctx.fill();
            }
            ctx.globalAlpha = 1;
        }
        requestAnimationFrame(tick);
    })();

    let turnToastTimer = null;
    function showTurnToast() {
        const el = $('turnToast');
        if (!el || !G || G.over || G.phase === 'setup' || reduced()) return;
        const A = G.players[G.active];
        if (!A) return;
        const mine = G.active === seatNow();
        const cmdr = typeof playerCmdr === 'function' ? playerCmdr(A) : null;
        const col = mine ? 'var(--gold)' : (cmdr && cmdr.col ? cmdr.col : 'var(--brand-light)');
        const title = mine ? 'Your Turn' : `${who(A)}'s Turn`;
        const sub = cmdr ? cmdr.card.name : (A.deckName || '');
        const av = cmdr && cmdr.art
            ? `<span class="tt-av has-art"><img src="${cmdr.art}" alt=""></span>`
            : `<span class="tt-av">${mine ? '🧙' : '🤖'}</span>`;
        el.style.setProperty('--tt-c', col);
        el.className = `turn-toast${mine ? ' mine' : ''}`;
        el.innerHTML = `${av}<span class="tt-copy"><small>Turn ${G.turn}</small><strong>${esc(title)}</strong>${sub ? `<em>${esc(sub)}</em>` : ''}</span>`;
        void el.offsetWidth;
        el.classList.add('show');
        clearTimeout(turnToastTimer);
        const dur = Math.max(700, Math.round(1450 / (window._gameSpeed || 1)));
        turnToastTimer = setTimeout(() => el.classList.remove('show'), dur);
    }

    function flashTurn(mine) {
        const g = $('game');
        if (!g || reduced()) return;
        const cls = mine ? 'turn-flash-mine' : 'turn-flash-theirs';
        g.classList.remove('turn-flash-mine', 'turn-flash-theirs');
        void g.offsetWidth;
        g.classList.add(cls);
        setTimeout(() => g.classList.remove(cls), 700);
        showTurnToast();
        if (mine && typeof SFX !== 'undefined' && SFX && typeof SFX.turnStart === 'function') SFX.turnStart();
        if (typeof window.arenaMatPulse === 'function') window.arenaMatPulse('turn');
    }

    // Keyboard shortcuts during a live game (desktop): 1/2/3 focus pod seats, Space skips action banner
    document.addEventListener('keydown', e => {
        if (isAuto() || !G || !$('game') || $('game').classList.contains('hidden')) return;
        const t = e.target;
        if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
        if (document.querySelector('#modalHost .modal, #sheetHost .sheet-bg')) return;
        if (G.players.length > 2 && ['1', '2', '3'].includes(e.key)) {
            const opps = G.players.filter(X => X !== me() && !X.out);
            const pick = opps[Number(e.key) - 1];
            if (pick && typeof podFocus === 'function') { podFocus(pick.i); e.preventDefault(); }
        } else if (e.key === ' ' && typeof actCur !== 'undefined' && actCur && typeof actSkip === 'function') {
            actSkip(); e.preventDefault();
        }
    });

    function arenaAfterRender() {
        const g = $('game');
        if (g && G) g.classList.toggle('pod-mode', G.players.length > 2);
        if (typeof applyGameSpeed === 'function') applyGameSpeed();
        if (isAuto() || !G || !g || g.classList.contains('hidden')) return;
        if (FX.game !== G) {
            FX.game = G;
            FX.life = {};
            FX.perms = new Set();
            FX.permInfo = {};
            FX.piles = {};
            FX.hand = new Set();
            FX.handInfo = {};
            FX.stack = new Set();
            FX.turnKey = `${G.turn}|${G.active}`;
            FX.seeded = false;
            // In Open Board on desktop, start the Game Log cleanly collapsed into a floating drawer button so the playmat stays full-bleed
            const lw = $('logWrap');
            if (lw && typeof openBoard === 'function' && openBoard() && innerWidth >= 760) lw.open = false;
        }

        const lowCut = G.format === 'commander' ? 10 : 5;
        const pairs = [['meBar', me()], ['oppBar', foe()]];
        for (const [barId, P] of pairs) {
            if (!P) continue;
            const prev = FX.life[P.i];
            const diff = (FX.seeded && typeof prev === 'number') ? P.life - prev : 0;
            FX.life[P.i] = P.life;
            pulseLife(barId, diff, P.life <= lowCut && P.life > 0);
        }

        // Turn handoff glow
        const tk = `${G.turn}|${G.active}`;
        if (FX.seeded && tk !== FX.turnKey && !G.over && G.phase !== 'setup') {
            flashTurn(G.active === seatNow());
        }
        FX.turnKey = tk;

        // Newly entered battlefield permanents (and piled copies whose ×N count just grew!)
        const curPerms = new Set(), curPermInfo = {}, curPiles = {};
        let entryVfxCount = 0;
        document.querySelectorAll('#meSide .perm[data-uid], #oppSide .perm[data-uid]').forEach(el => {
            const uid = el.dataset.uid;
            const pileBadge = el.querySelector('.pile-n');
            const pileN = pileBadge ? (parseInt(pileBadge.textContent.replace(/\D/g, ''), 10) || 1) : 1;
            const obj = typeof onBf === 'function' ? onBf(Number(uid)) : null;
            const rect = el.getBoundingClientRect();
            if (rect.width && rect.height) curPermInfo[uid] = { rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height }, obj };
            curPerms.add(uid);
            curPiles[uid] = pileN;
            const isNew = !FX.perms.has(uid);
            const pileGrew = FX.perms.has(uid) && pileN > (FX.piles[uid] || 1);
            if (FX.seeded && (isNew || pileGrew) && !reduced()) {
                const fromHand = FX.handInfo[uid] && FX.handInfo[uid].rect;
                const flew = fromHand && rect.width && rect.height ? flyCard(el, fromHand, rect, obj) : false;
                if (!flew && entryVfxCount < 6 && typeof window.playCardMaterialize === 'function') {
                    window.playCardMaterialize(el, obj);
                    entryVfxCount++;
                } else if (!flew) {
                    el.classList.add('just-entered');
                    setTimeout(() => el.classList.remove('just-entered'), 450);
                }
                const isBig = obj && (obj.isCmd || (typeof isCreature === 'function' && isCreature(obj) && typeof pow === 'function' && pow(obj) >= 4));
                if (rect.width || rect.height) {
                    const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
                    const pal = vfxPaletteFor(obj && obj.card);
                    if (isBig) {
                        vfxBurst(cx, cy, pal, obj.isCmd ? 28 : 20, { speed: 185, r1: obj.isCmd ? 82 : 64, rw: 4 });
                        if (obj.isCmd) showCommanderBanner(obj);
                    } else if (entryVfxCount <= 6) {
                        vfxBurst(cx, cy, pal, 12, { speed: 120, life: 0.42, r1: 42, rw: 2.5 });
                    }
                }
            }
        });
        if (FX.seeded && !reduced() && typeof window.playCardDissolve === 'function') {
            const leftBf = [...FX.perms].filter(uid => !curPerms.has(uid));
            if (leftBf.length >= 1 && leftBf.length <= 6) {
                let soundPlayed = false;
                leftBf.forEach(uid => {
                    const prev = FX.permInfo[uid];
                    if (!prev || !prev.rect) return;
                    const inExile = G.players.some(P => (P.exile || []).some(o => String(o.uid) === String(uid)));
                    const inGy = !inExile && G.players.some(P => (P.gy || []).some(o => String(o.uid) === String(uid)));
                    if (!inExile && !inGy) return;
                    const kind = inExile ? 'exile' : 'gy';
                    window.playCardDissolve(prev.rect, prev.obj, kind);
                    if (!soundPlayed && typeof SFX !== 'undefined' && SFX && typeof SFX.dissolve === 'function') {
                        SFX.dissolve(kind);
                        soundPlayed = true;
                    }
                });
            }
        }
        FX.perms = curPerms;
        FX.permInfo = curPermInfo;
        FX.piles = curPiles;

        // Newly cast spells / abilities hitting the stack: color-matched mana trail + board pulse
        const curStack = new Set();
        document.querySelectorAll('#game [data-stack-id]').forEach(el => {
            const sid = el.dataset.stackId;
            curStack.add(sid);
            if (FX.seeded && !FX.stack.has(sid) && !reduced()) {
                if (typeof window.arenaMatPulse === 'function') window.arenaMatPulse('cast');
                const it = (G.stack || []).find(x => String(x.id) === String(sid));
                const to = centerOf(el);
                const from = (it && it.P && playerAnchor(it.P)) || centerOf($('meBar'));
                if (from && to) vfxTrail(from, to, vfxPaletteFor(it && it.o ? it.o.card : null));
            }
        });
        FX.stack = curStack;

        // Newly drawn hand cards + digital de-rez for cards just played/cast out of hand
        const curHand = new Set(), curHandInfo = {};
        const myHandList = (viewP() && viewP().hand) || [];
        document.querySelectorAll('#hand .hc[data-uid]').forEach(el => {
            const uid = el.dataset.uid;
            curHand.add(uid);
            const r = el.getBoundingClientRect();
            const obj = myHandList.find(x => String(x.uid) === String(uid)) || null;
            if (r.width && r.height) curHandInfo[uid] = { rect: { left: r.left, top: r.top, width: r.width, height: r.height }, obj };
            if (FX.seeded && !FX.hand.has(uid) && !reduced()) {
                el.classList.add('just-drawn');
                setTimeout(() => el.classList.remove('just-drawn'), 400);
            }
        });
        if (FX.seeded && !reduced() && typeof window.playCardDerez === 'function') {
            const leftHand = [...FX.hand].filter(uid => !curHand.has(uid));
            // Skip bulk mulligan/wheel resets; play crisp de-rez when 1-2 cards are played/cast from hand
            if (leftHand.length >= 1 && leftHand.length <= 2) {
                leftHand.forEach(uid => {
                    const prev = FX.handInfo[uid];
                    if (prev && prev.rect) {
                        window.playCardDerez(prev.rect, prev.obj);
                        // Also fire a crisp mana trail when casting a non-land spell out of hand
                        const isLand = prev.obj && prev.obj.card && /\bLand\b/i.test(prev.obj.card.type || '');
                        if (!isLand && !curPerms.has(uid)) {
                            const from = { x: prev.rect.left + prev.rect.width / 2, y: prev.rect.top + prev.rect.height / 2 };
                            const to = centerOf($('midBar')) || { x: innerWidth / 2, y: innerHeight * 0.45 };
                            vfxTrail(from, to, vfxPaletteFor(prev.obj && prev.obj.card));
                        }
                    }
                });
            }
        }
        FX.hand = curHand;
        FX.handInfo = curHandInfo;
        FX.seeded = true;
        drawArenaArrows();
    }

    // 4. MTG Arena Live SVG Targeting & Combat Arrows (#arenaArrows)
    let liveCursor = null;
    function centerOf(el) {
        if (!el) return null;
        const r = el.getBoundingClientRect();
        if (!r.width && !r.height) return null;
        return { x: r.left + r.width / 2, y: r.top + r.height / 2, r };
    }
    function playerAnchor(P) {
        if (!P || !G) return null;
        if (P === me()) return centerOf(document.querySelector('#meBar .life'));
        if (G.players.length > 2) {
            const seat = document.querySelector(`.pod-chip[data-seat="${P.i}"]`);
            if (seat) return centerOf(seat);
        }
        return centerOf(document.querySelector('#oppBar .life')) || centerOf($('oppBar'));
    }
    function targetAnchor(t) {
        if (!t) return null;
        if (t.o) return centerOf(document.querySelector(`#game [data-uid="${t.o.uid}"]`));
        if (t.item) return centerOf(document.querySelector(`#game [data-stack-id="${t.item.id}"]`));
        if (t.p) return playerAnchor(t.p);
        return null;
    }
    function arrowPath(a, b, bend) {
        const dx = b.x - a.x, dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 1;
        const trimEnd = Math.min(18, dist * 0.18);
        const ex = b.x - (dx / dist) * trimEnd, ey = b.y - (dy / dist) * trimEnd;
        const mx = (a.x + ex) / 2, my = (a.y + ey) / 2;
        const nx = -dy / dist, ny = dx / dist;
        const curve = Math.min(72, dist * 0.22) * (bend || 1);
        return `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} Q ${(mx + nx * curve).toFixed(1)} ${(my + ny * curve).toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`;
    }
    function drawArenaArrows() {
        const svg = $('arenaArrows');
        if (!svg) return;
        if (isAuto() || !G || G.over || !$('game') || $('game').classList.contains('hidden')) {
            if (svg.innerHTML) svg.innerHTML = '';
            return;
        }
        const lines = [];
        // (a) Stack item -> target (electric cyan)
        (G.stack || []).forEach(it => {
            if (!it || !it.target) return;
            const from = centerOf(document.querySelector(`#game [data-stack-id="${it.id}"]`)) || (it.o && centerOf(document.querySelector(`#game [data-uid="${it.o.uid}"]`)));
            const to = targetAnchor(it.target);
            if (from && to) lines.push({ kind: 'spell', d: arrowPath(from, to, from.x > to.x ? -1 : 1) });
        });
        // (b) Declared attackers -> defender / seat / planeswalker (crimson-orange)
        // Group by defender so massive token swarms (e.g. 289 Rat tokens) collapse into one clean charge arrow + count badge instead of flooding the screen.
        const atkUids = G.attackers && G.attackers.length ? G.attackers : (G.mode && G.mode.type === 'attack' && G.mode.sel ? [...G.mode.sel] : []);
        const atkByDef = new Map();
        atkUids.forEach(uid => {
            const o = typeof onBf === 'function' ? onBf(uid) : null;
            if (!o) return;
            let defKey = '', to = null;
            if (o.attackPW) {
                defKey = 'pw:' + o.attackPW;
                to = centerOf(document.querySelector(`#game [data-uid="${o.attackPW}"]`));
            }
            if (!to) {
                const defIdx = o.atkTo != null ? o.atkTo : (G.defender != null ? G.defender : (o.owner === me().i ? foe().i : me().i));
                defKey = 'p:' + defIdx;
                to = playerAnchor(G.players[defIdx]);
            }
            if (!to) return;
            let grp = atkByDef.get(defKey);
            if (!grp) { grp = { to, total: 0, anchors: [] }; atkByDef.set(defKey, grp); }
            grp.total++;
            const from = centerOf(document.querySelector(`#game [data-uid="${uid}"]`));
            if (from) grp.anchors.push(from);
        });
        const badges = [];
        atkByDef.forEach(grp => {
            if (!grp.anchors.length) return;
            if (grp.anchors.length <= 8) {
                grp.anchors.forEach((from, idx) => {
                    lines.push({ kind: 'attack', d: arrowPath(from, grp.to, (idx % 2 === 0 ? 1 : -1) * 0.7) });
                });
            } else {
                const cx = grp.anchors.reduce((s, p) => s + p.x, 0) / grp.anchors.length;
                const cy = grp.anchors.reduce((s, p) => s + p.y, 0) / grp.anchors.length;
                const from = { x: cx, y: cy };
                lines.push({ kind: 'attack', mass: true, d: arrowPath(from, grp.to, 0.35) });
                badges.push({ x: (cx + grp.to.x) / 2, y: (cy + grp.to.y) / 2, label: `⚔️ ${grp.total}` });
            }
        });
        // (c) Blockers -> attackers they block (arcane blue)
        Object.entries(G.blocks || {}).forEach(([atkUid, blockers]) => {
            const to = centerOf(document.querySelector(`#game [data-uid="${atkUid}"]`));
            if (!to) return;
            (blockers || []).forEach(bUid => {
                const from = centerOf(document.querySelector(`#game [data-uid="${bUid}"]`));
                if (from) lines.push({ kind: 'block', d: arrowPath(from, to, 0.8) });
            });
        });
        // (d) Interactive cursor targeting arrow when choosing a target
        if (G.mode && G.mode.type === 'target' && liveCursor) {
            const src = G.mode.source;
            const from = (src && centerOf(document.querySelector(`#game [data-uid="${src.uid}"]`)))
                || centerOf(document.querySelector('#midBar .stack-item.top'))
                || centerOf(document.querySelector('#midBar .prompt'))
                || centerOf(document.querySelector('#meBar .life'));
            if (from) {
                const hoveringValid = !!(liveCursor.el && liveCursor.el.closest && liveCursor.el.closest('.selectable, .targetable'));
                lines.push({ kind: hoveringValid ? 'target-lock' : 'spell', d: arrowPath(from, liveCursor, 0.65) });
            }
        }
        if (!lines.length) { if (svg.innerHTML) svg.innerHTML = ''; return; }
        svg.setAttribute('viewBox', `0 0 ${innerWidth} ${innerHeight}`);
        svg.innerHTML = `<defs>
            <marker id="arw-spell" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" class="arw-head spell"/></marker>
            <marker id="arw-attack" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" class="arw-head attack"/></marker>
            <marker id="arw-block" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" class="arw-head block"/></marker>
            <marker id="arw-lock" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" class="arw-head target-lock"/></marker>
        </defs>${lines.map(l => {
            const mk = l.kind === 'target-lock' ? 'arw-lock' : `arw-${l.kind}`;
            const cls = l.mass ? `${l.kind} mass` : l.kind;
            return `<path class="arw-glow ${cls}" d="${l.d}"/><path class="arw-line ${cls}" d="${l.d}" marker-end="url(#${mk})"/>`;
        }).join('')}${badges.map(b => `<g class="arw-badge" transform="translate(${b.x.toFixed(1)},${b.y.toFixed(1)})"><rect x="-34" y="-14" width="68" height="28" rx="14"/><text text-anchor="middle" dominant-baseline="central">${b.label}</text></g>`).join('')}`;
    }
    window.addEventListener('resize', () => drawArenaArrows(), { passive: true });
    document.addEventListener('pointermove', e => {
        if (!G || !G.mode || G.mode.type !== 'target') {
            if (liveCursor) { liveCursor = null; drawArenaArrows(); }
            return;
        }
        liveCursor = { x: e.clientX, y: e.clientY, el: e.target };
        drawArenaArrows();
    }, { passive: true });

    if (typeof renderGame === 'function') {
        const origRenderGame = renderGame;
        window.renderGame = function () {
            origRenderGame.apply(this, arguments);
            try { arenaAfterRender(); if (typeof window._arenaWakeMotes === 'function') window._arenaWakeMotes(); } catch (e) { /* flair must never break the table */ }
        };
    }

    // 5. Living Interactive Battlefields canvas (#arenaMotes) is powered by 08g-arena-mats.js
    // (woken automatically via window._arenaWakeMotes on renderGame).
})();
