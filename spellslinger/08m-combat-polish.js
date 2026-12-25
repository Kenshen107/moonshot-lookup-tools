// =====================================================================
// Combat and spell-casting polish (2026-12-19, owner: "start with the combat and spell-casting polish pass").
// Visual only: it reads the table after every renderGame() and never changes G.
//   1. Attackers wind up and lunge toward the defender when they are declared.
//   2. Blockers brace when they are declared.
//   3. A creature that takes damage flashes and shows the damage as a number over it.
//   4. A targeted spell or ability that leaves the stack (and was not countered)
//      lands with two expanding rings on its target, in the spell's color.
// Off in autoplay, the lab and tests (window.__CP_FORCE turns it on for tests),
// and for reduced motion. Colors come from the theme tokens (see styles.css).
// =====================================================================
'use strict';

(function initCombatPolish() {
    const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const silent = () => !window.__CP_FORCE && ((typeof AUTOPLAY !== 'undefined' && AUTOPLAY) || !!window.__TEST || !!window.__LAB);
    const CP = { game: null, atk: new Set(), blk: new Set(), dmg: {}, stack: {}, seeded: false };
    const MAX_POPS = 6;

    function center(el) {
        if (!el || !el.getBoundingClientRect) return null;
        const r = el.getBoundingClientRect();
        if (!r.width && !r.height) return null;
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }
    function playerEl(P) {
        if (!P || typeof G === 'undefined' || !G) return null;
        if (P === me()) return document.querySelector('#meBar .life');
        if (G.players.length > 2) {
            const seat = document.querySelector(`.pod-chip[data-seat="${P.i}"]`);
            if (seat) return seat;
        }
        return document.querySelector('#oppBar .life') || document.getElementById('oppBar');
    }
    // Where a stack item's target is on the screen right now (null if it isn't drawn)
    function anchorOf(t) {
        if (!t) return null;
        if (t.o) return center(document.querySelector(`#game [data-uid="${t.o.uid}"]`));
        if (t.p) return center(playerEl(t.p));
        return null; // a target on the stack has its own arrow; no ring
    }
    function colorOf(card) {
        const cols = (card && card.colors) || [];
        if (cols.length > 1) return 'var(--gold)';
        if (cols.length === 1 && 'WUBRG'.includes(cols[0])) return `var(--mana-${cols[0]})`;
        return 'var(--text-soft)';
    }
    function play(el, cls, ms) {
        el.classList.remove(cls);
        void el.offsetWidth;
        el.classList.add(cls);
        setTimeout(() => el.classList.remove(cls), ms);
    }
    function pop(el, text) {
        const c = center(el);
        if (!c) return;
        const tag = document.createElement('div');
        tag.className = 'arena-delta hit cp-dmg';
        tag.setAttribute('aria-hidden', 'true');
        tag.textContent = text;
        tag.style.left = Math.round(c.x) + 'px';
        tag.style.top = Math.round(c.y - 8) + 'px';
        document.body.appendChild(tag);
        setTimeout(() => tag.remove(), 1000);
    }
    function rings(at, col) {
        if (!at) return;
        [0, 0.14].forEach((delay, i) => {
            const r = document.createElement('div');
            r.className = 'cp-ring' + (i ? ' second' : '');
            r.setAttribute('aria-hidden', 'true');
            r.style.left = Math.round(at.x) + 'px';
            r.style.top = Math.round(at.y) + 'px';
            r.style.setProperty('--cp-c', col);
            r.style.animationDelay = delay + 's';
            document.body.appendChild(r);
            setTimeout(() => r.remove(), 900);
        });
    }

    function afterRender() {
        if (typeof G === 'undefined' || !G || silent() || reduced()) return;
        const g = document.getElementById('game');
        if (!g || g.classList.contains('hidden')) return;
        if (CP.game !== G) { CP.game = G; CP.atk = new Set(); CP.blk = new Set(); CP.dmg = {}; CP.stack = {}; CP.seeded = false; }

        // 1 to 3: attackers, blockers and damage, read from the drawn permanents
        const atk = new Set(), blk = new Set(), dmg = {};
        let pops = 0;
        document.querySelectorAll('#game .perm[data-uid]').forEach(el => {
            const uid = el.dataset.uid;
            const compact = !!(el.closest && el.closest('.lane.compact'));
            if (el.classList.contains('attacking')) {
                atk.add(uid);
                if (CP.seeded && !CP.atk.has(uid) && !compact) {
                    el.style.setProperty('--cp-dir', el.closest && el.closest('#oppSide') ? '1' : '-1');
                    play(el, 'cp-charge', 480);
                }
            }
            if (el.classList.contains('blocking')) {
                blk.add(uid);
                if (CP.seeded && !CP.blk.has(uid) && !compact) play(el, 'cp-brace', 420);
            }
            const o = typeof onBf === 'function' ? onBf(Number(uid)) : null;
            const d = (o && o.dmg) || 0;
            if (d) dmg[uid] = d;
            const was = CP.dmg[uid] || 0;
            if (CP.seeded && d > was) {
                play(el, 'cp-flash', 380);
                if (pops < MAX_POPS) { pop(el, '-' + (d - was)); pops++; }
            }
        });
        CP.atk = atk; CP.blk = blk; CP.dmg = dmg;

        // 4: spells and abilities with a target that leave the stack without being countered
        const cur = {};
        (G.stack || []).forEach(it => {
            if (!it || it.id == null) return;
            const prev = CP.stack[it.id];
            const at = it.target ? (anchorOf(it.target) || (prev && prev.at)) : null;
            cur[it.id] = { at, col: colorOf(it.o && it.o.card) };
        });
        if (CP.seeded) {
            Object.keys(CP.stack).forEach(id => {
                if (cur[id]) return;
                const info = CP.stack[id];
                if (!info || !info.at) return;
                if (G.lastCountered && String(G.lastCountered.id) === String(id)) return;
                rings(info.at, info.col);
            });
        }
        CP.stack = cur;
        CP.seeded = true;
    }

    if (typeof window.renderGame === 'function') {
        const base = window.renderGame;
        window.renderGame = function () {
            const res = base.apply(this, arguments);
            try { afterRender(); } catch (e) { /* polish must never break the table */ }
            return res;
        };
    }
    window.cpPolishState = CP; // for tests
})();
