// =====================================================================
// Digimon-Style Digital Card Materialization (2026-12-05, owner's request)
// Smooth, non-janky ~740ms card-entry animation rendered cleanly on a
// single fixed overlay canvas (#cardMatCanvas) so P/T shields, counters,
// and badges are never clipped and re-renders mid-animation never stutter:
//   1. 0–220ms:   Digital corruption — rectangular pixel blocks glide smoothly
//                 up & down into the card's exact footprint with gentle RGB split.
//   2. 220–420ms: Exponential block-in assembly — blocks settle onto the frame
//                 and thin out as the card smoothly fades into focus.
//   3. 420–540ms: Lock-in glow — soft white-cyan border pulse + tiny square
//                 data-bit pixels drifting off the card edges.
//   4. 440–740ms: Silky 45° diagonal glossy shine sweep clipped to the card rect.
// Zero gameplay/engine mutation; auto-skipped in reduced-motion / tests / lab.
// =====================================================================
'use strict';

(function initCardMaterialize() {
    // Disabled for desktop solo/online performance (2026-12-22, owner's request)
    return;
    const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isAuto = () => !window.__MAT_FORCE && ((typeof AUTOPLAY !== 'undefined' && AUTOPLAY) || !!window.__TEST || !!window.__LAB);

    let cv = null, ctx = null, raf = 0;
    const active = [];

    const PALETTES = {
        W: { main: '#fff3c4', alt: '#38f6ff', split: '#ffcf5c' },
        U: { main: '#38f6ff', alt: '#7ab8ff', split: '#ff3c9e' },
        B: { main: '#c46bff', alt: '#38f6ff', split: '#4df2b8' },
        R: { main: '#ff7b3b', alt: '#38f6ff', split: '#ffd24d' },
        G: { main: '#4ff08d', alt: '#38f6ff', split: '#e8d85a' },
        M: { main: '#ffd86b', alt: '#38f6ff', split: '#ff4fa3' },
        C: { main: '#38f6ff', alt: '#d9f4ff', split: '#ff3c9e' }
    };

    function paletteFor(cardObj) {
        const cols = (cardObj && cardObj.card && cardObj.card.colors) || [];
        if (cardObj && (cardObj.isCommander || cols.length >= 2)) return PALETTES.M;
        if (cols.length === 1 && PALETTES[cols[0]]) return PALETTES[cols[0]];
        return PALETTES.C;
    }

    function ensureCanvas() {
        if (cv && cv.isConnected) return ctx;
        const g = document.getElementById('game');
        if (!g) return null;
        cv = document.getElementById('cardMatCanvas');
        if (!cv) {
            cv = document.createElement('canvas');
            cv.id = 'cardMatCanvas';
            cv.className = 'card-mat-canvas';
            cv.setAttribute('aria-hidden', 'true');
            g.appendChild(cv);
        }
        ctx = cv.getContext ? cv.getContext('2d') : null;
        return ctx;
    }

    function playChirp() {
        try {
            if (typeof SFX === 'undefined' || !SFX || !SFX.enabled) return;
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return;
            const ac = SFX._ac || (SFX._ac = new AC());
            if (ac.state === 'suspended') ac.resume();
            const now = ac.currentTime;
            [[520, 0, 0.07], [840, 0.065, 0.11]].forEach(([f, off, dur]) => {
                const o = ac.createOscillator(), g = ac.createGain();
                o.type = 'triangle';
                o.frequency.setValueAtTime(f, now + off);
                o.frequency.exponentialRampToValueAtTime(f * 1.14, now + off + dur);
                g.gain.setValueAtTime(0.016, now + off);
                g.gain.exponentialRampToValueAtTime(0.0005, now + off + dur);
                o.connect(g); g.connect(ac.destination);
                o.start(now + off); o.stop(now + off + dur);
            });
        } catch (e) { /* audio optional */ }
    }

    function spawnBlocks(w, h) {
        const blocks = [];
        const count = 20;
        for (let i = 0; i < count; i++) {
            const wide = i % 3 === 0;
            const bw = wide ? w * (0.26 + Math.random() * 0.42) : w * (0.1 + Math.random() * 0.15);
            const bh = wide ? Math.max(3, h * (0.04 + Math.random() * 0.055)) : Math.max(5, h * (0.07 + Math.random() * 0.12));
            const tx = Math.random() * Math.max(2, w - bw);
            const ty = Math.random() * Math.max(2, h - bh);
            const dir = (i % 2 === 0 ? -1 : 1);
            const travel = (22 + Math.random() * 34) * dir;
            blocks.push({
                tx, ty, bw, bh, travel,
                jitterX: (Math.random() - 0.5) * 9,
                delay: Math.random() * 0.16,
                tone: i % 4 === 0 ? 'split' : i % 2 === 0 ? 'alt' : 'main',
                hollow: i % 5 === 0
            });
        }
        return blocks;
    }

    function spawnBits(w, h) {
        const bits = [];
        for (let i = 0; i < 8; i++) {
            const side = i % 4;
            const x = side === 0 ? Math.random() * w : side === 1 ? w : side === 2 ? Math.random() * w : 0;
            const y = side === 0 ? 0 : side === 1 ? Math.random() * h : side === 2 ? h : Math.random() * h;
            bits.push({
                x, y,
                vx: (x - w * 0.5) * 0.35 + (Math.random() - 0.5) * 18,
                vy: -(16 + Math.random() * 28),
                sz: 2.8 + Math.random() * 2.8,
                alt: i % 2 === 0
            });
        }
        return bits;
    }

    function roundRectPath(c, x, y, w, h, r) {
        const rr = Math.min(r, w / 2, h / 2);
        c.beginPath();
        c.moveTo(x + rr, y);
        c.arcTo(x + w, y, x + w, y + h, rr);
        c.arcTo(x + w, y + h, x, y + h, rr);
        c.arcTo(x, y + h, x, y, rr);
        c.arcTo(x, y, x + w, y, rr);
        c.closePath();
    }

    window.playCardMaterialize = function (el, cardObj) {
        if (!el || reduced() || isAuto()) return;
        const c = ensureCanvas();
        if (!c) return;
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) return;

        // Avoid double-animating the same card uid if renderGame fires twice quickly
        const uid = el.dataset.uid || el.dataset.stackId || null;
        if (uid && active.some(a => a.uid === uid && (performance.now() - a.t0) < 260)) return;
        if (active.length >= 6) active.shift();

        const pal = paletteFor(cardObj);
        // Smooth opacity-only card reveal (zero transform/scaleY jitter, zero overflow:hidden badge clipping!)
        el.classList.remove('card-mat-enter');
        void el.offsetWidth;
        el.classList.add('card-mat-enter');
        clearTimeout(el._matT1);
        el._matT1 = setTimeout(() => { if (el.isConnected) el.classList.remove('card-mat-enter'); }, 440);

        active.push({
            mode: 'in',
            el,
            uid,
            isStack: !!el.dataset.stackId,
            rect: { left: r.left, top: r.top, width: r.width, height: r.height },
            pal,
            t0: performance.now(),
            dur: 740,
            blocks: spawnBlocks(r.width, r.height),
            bits: spawnBits(r.width, r.height)
        });
        if (active.length === 1) playChirp();
        if (!raf) raf = requestAnimationFrame(step);
    };

    // Hand De-Rez: crisp ~380ms upward digital dissolve when a card leaves your hand to be played/cast
    window.playCardDerez = function (rect, cardObj) {
        if (!rect || !rect.width || !rect.height || reduced() || isAuto()) return;
        const c = ensureCanvas();
        if (!c) return;
        if (active.length >= 8) active.shift();
        const pal = paletteFor(cardObj);
        const blocks = [];
        for (let i = 0; i < 16; i++) {
            const wide = i % 3 === 0;
            const bw = wide ? rect.width * (0.28 + Math.random() * 0.42) : rect.width * (0.1 + Math.random() * 0.16);
            const bh = wide ? Math.max(3, rect.height * (0.04 + Math.random() * 0.05)) : Math.max(5, rect.height * (0.07 + Math.random() * 0.1));
            blocks.push({
                tx: Math.random() * Math.max(2, rect.width - bw),
                ty: Math.random() * Math.max(2, rect.height - bh),
                bw, bh,
                lift: -(28 + Math.random() * 54), // lifts upward out of hand toward the battlefield!
                driftX: (Math.random() - 0.5) * 16,
                delay: Math.random() * 0.18,
                tone: i % 4 === 0 ? 'split' : i % 2 === 0 ? 'alt' : 'main',
                hollow: i % 5 === 0
            });
        }
        active.push({
            mode: 'out',
            el: null,
            uid: null,
            rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
            pal,
            t0: performance.now(),
            dur: 380,
            blocks,
            bits: spawnBits(rect.width, rect.height)
        });
        if (!raf) raf = requestAnimationFrame(step);
    };

    // Permanent Death / Exile Dissolve: crisp 460ms reverse-dissolve when a card leaves the battlefield
    window.playCardDissolve = function (rect, cardObj, kind = 'gy') {
        if (!rect || !rect.width || !rect.height || reduced() || isAuto()) return;
        const c = ensureCanvas();
        if (!c) return;
        if (active.length >= 8) active.shift();
        const isExile = kind === 'exile';
        const basePal = paletteFor(cardObj);
        const pal = isExile
            ? { main: '#fff8e2', alt: '#e8d4ff', split: '#a0e8ff' }
            : { main: basePal.main, alt: '#ff6a4d', split: '#ffb076' };
        const blocks = [];
        for (let i = 0; i < 18; i++) {
            const wide = i % 3 === 0;
            const bw = wide ? rect.width * (0.24 + Math.random() * 0.36) : rect.width * (0.09 + Math.random() * 0.14);
            const bh = wide ? Math.max(3, rect.height * (0.035 + Math.random() * 0.045)) : Math.max(5, rect.height * (0.06 + Math.random() * 0.09));
            blocks.push({
                tx: Math.random() * Math.max(2, rect.width - bw),
                ty: Math.random() * Math.max(2, rect.height - bh),
                bw, bh,
                lift: isExile ? -(34 + Math.random() * 34) : (22 + Math.random() * 34),
                driftX: (Math.random() - 0.5) * 18,
                delay: Math.random() * 0.18,
                tone: i % 4 === 0 ? 'split' : i % 2 === 0 ? 'alt' : 'main',
                hollow: i % 5 === 0
            });
        }
        active.push({
            mode: isExile ? 'exile' : 'gy',
            el: null,
            uid: null,
            rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
            pal,
            t0: performance.now(),
            dur: 460,
            blocks,
            bits: spawnBits(rect.width, rect.height)
        });
        if (!raf) raf = requestAnimationFrame(step);
    };

    function step(now) {
        raf = 0;
        if (!active.length || !cv || !ctx) {
            if (ctx && cv) ctx.clearRect(0, 0, cv.width, cv.height);
            return;
        }
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const W = Math.round(innerWidth * dpr), H = Math.round(innerHeight * dpr);
        if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, innerWidth, innerHeight);

        for (let i = active.length - 1; i >= 0; i--) {
            const it = active[i];
            const elapsed = now - it.t0;
            if (elapsed >= it.dur) { active.splice(i, 1); continue; }

            // Re-acquire DOM element by uid if renderGame replaced it mid-animation
            if ((!it.el || !it.el.isConnected) && it.uid) {
                it.el = document.querySelector(it.isStack ? `#game [data-stack-id="${it.uid}"]` : `#game .perm[data-uid="${it.uid}"]`);
            }
            if (it.el && it.el.isConnected) {
                const nr = it.el.getBoundingClientRect();
                if (nr.width && nr.height) it.rect = { left: nr.left, top: nr.top, width: nr.width, height: nr.height };
            }
            const { left, top, width, height } = it.rect;
            const p = elapsed / it.dur; // 0..1

            ctx.save();
            ctx.translate(left, top);

            // Hand De-Rez & Battlefield Dissolve modes ('out', 'gy', 'exile')
            if (it.mode === 'out' || it.mode === 'gy' || it.mode === 'exile') {
                const dy = it.mode === 'gy' ? p * 8 : -p * 10;
                ctx.strokeStyle = it.pal.alt;
                ctx.globalAlpha = (1 - p) * (it.mode === 'gy' ? 0.45 : 0.6);
                ctx.lineWidth = 1.5;
                roundRectPath(ctx, 1, 1 + dy, width - 2, height - 2, 7);
                ctx.stroke();

                // Exile beam: slender vertical light flash down card center
                if (it.mode === 'exile' && p < 0.72) {
                    const ep = p / 0.72;
                    const ea = Math.sin(ep * Math.PI);
                    const beamW = (6 + 10 * (1 - ep));
                    const grad = ctx.createLinearGradient(width * 0.5 - beamW, 0, width * 0.5 + beamW, 0);
                    grad.addColorStop(0, 'rgba(255,255,255,0)');
                    grad.addColorStop(0.5, 'rgba(255,248,220,0.85)');
                    grad.addColorStop(1, 'rgba(255,255,255,0)');
                    ctx.save();
                    ctx.globalCompositeOperation = 'lighter';
                    ctx.globalAlpha = ea * 0.85;
                    ctx.fillStyle = grad;
                    ctx.fillRect(width * 0.5 - beamW, -16 * ep, beamW * 2, height + 32 * ep);
                    ctx.restore();
                }

                // Pixel / ember blocks drifting apart
                for (const b of it.blocks) {
                    const lp = Math.max(0, Math.min(1, (p - b.delay) / (1 - b.delay)));
                    const ease = lp * lp;
                    const x = b.tx + b.driftX * ease;
                    const y = b.ty + b.lift * ease;
                    const alpha = (1 - lp) * 0.85;
                    if (alpha <= 0.02) continue;
                    const col = b.tone === 'split' ? it.pal.split : b.tone === 'alt' ? it.pal.alt : it.pal.main;
                    ctx.globalAlpha = alpha;
                    if (b.hollow) {
                        ctx.strokeStyle = col; ctx.lineWidth = 1.3;
                        ctx.strokeRect(x, y, b.bw * (1 - lp * 0.3), b.bh * (1 - lp * 0.3));
                    } else {
                        ctx.fillStyle = col;
                        ctx.fillRect(x, y, b.bw * (1 - lp * 0.3), b.bh * (1 - lp * 0.3));
                    }
                }
                ctx.restore();
                continue;
            }

            // Beat 1 & 2 (0..430ms -> p 0..0.58): Smooth digital block slide & corruption assembly
            if (p < 0.60) {
                const bp = Math.min(1, p / 0.56);
                const glitchAmp = bp < 0.35 ? 1 : Math.max(0, 1 - (bp - 0.35) / 0.65);

                // Crisp wireframe frame
                ctx.strokeStyle = it.pal.alt;
                ctx.globalAlpha = 0.45 * (1 - bp * 0.55);
                ctx.lineWidth = 1.4;
                roundRectPath(ctx, 1, 1, width - 2, height - 2, 7);
                ctx.stroke();

                // Gentle horizontal scanlines
                if (glitchAmp > 0.15) {
                    const tearY = ((elapsed * 0.24) % height);
                    ctx.fillStyle = it.pal.alt;
                    ctx.globalAlpha = 0.32 * glitchAmp;
                    ctx.fillRect(-3, tearY, width + 6, 2);
                    ctx.fillStyle = it.pal.split;
                    ctx.globalAlpha = 0.22 * glitchAmp;
                    ctx.fillRect(-2, (tearY + height * 0.48) % height, width + 4, 1.5);
                }

                // Rectangular pixel blocks gliding up/down smoothly into place
                for (const b of it.blocks) {
                    const lp = Math.max(0, Math.min(1, (bp - b.delay) / (1 - b.delay)));
                    const le = 1 - Math.pow(1 - lp, 3);
                    const y = b.ty + b.travel * (1 - le);
                    const jx = glitchAmp > 0.2 ? b.jitterX * glitchAmp * Math.sin(elapsed * 0.032 + b.ty) : 0;
                    const x = b.tx + jx;
                    const bh = b.bh * (1 - Math.max(0, (lp - 0.62) / 0.38) * 0.72);
                    const alpha = (0.82 - lp * 0.40) * (1 - Math.max(0, (p - 0.48) / 0.12));
                    if (alpha <= 0.02 || bh < 0.8) continue;

                    if (glitchAmp > 0.32) {
                        ctx.fillStyle = it.pal.split;
                        ctx.globalAlpha = alpha * 0.42;
                        ctx.fillRect(x + 2.8 * glitchAmp, y, b.bw, bh);
                    }
                    const col = b.tone === 'split' ? it.pal.split : b.tone === 'alt' ? it.pal.alt : it.pal.main;
                    ctx.globalAlpha = alpha;
                    if (b.hollow) {
                        ctx.strokeStyle = col;
                        ctx.lineWidth = 1.3;
                        ctx.strokeRect(x, y, b.bw, bh);
                    } else {
                        ctx.fillStyle = col;
                        ctx.fillRect(x, y, b.bw, bh);
                    }
                }
            }

            // Beat 3 (390..570ms -> p 0.52..0.77): Soft white-cyan lock-in glow
            if (p >= 0.52 && p <= 0.77) {
                const fp = (p - 0.52) / 0.25;
                const fa = Math.sin(fp * Math.PI);
                ctx.save();
                ctx.globalCompositeOperation = 'lighter';
                roundRectPath(ctx, 0, 0, width, height, 8);
                ctx.strokeStyle = '#ffffff';
                ctx.globalAlpha = fa * 0.75;
                ctx.lineWidth = 2.2;
                ctx.stroke();
                ctx.strokeStyle = it.pal.main;
                ctx.globalAlpha = fa * 0.5;
                ctx.lineWidth = 5;
                ctx.stroke();
                ctx.restore();
            }

            // Beat 4 (420..740ms -> p 0.57..1.0): Silky 45° diagonal glossy shine clipped cleanly to the card rect
            if (p >= 0.57) {
                const sp = (p - 0.57) / 0.43; // 0..1
                const se = 1 - Math.pow(1 - sp, 2.2);
                const sweepX = -width * 0.75 + (width * 2.5) * se;
                ctx.save();
                roundRectPath(ctx, 1, 1, width - 2, height - 2, 7);
                ctx.clip();
                ctx.globalCompositeOperation = 'lighter';
                const bandW = Math.max(26, width * 0.42);
                const grad = ctx.createLinearGradient(sweepX - bandW, 0, sweepX + bandW, height * 0.55);
                grad.addColorStop(0, 'rgba(255,255,255,0)');
                grad.addColorStop(0.38, 'rgba(255,255,255,0.08)');
                grad.addColorStop(0.5, 'rgba(255,255,255,0.58)');
                grad.addColorStop(0.62, 'rgba(120,245,255,0.22)');
                grad.addColorStop(1, 'rgba(255,255,255,0)');
                ctx.fillStyle = grad;
                ctx.globalAlpha = Math.sin(sp * Math.PI);
                ctx.fillRect(0, 0, width, height);
                ctx.restore();
            }

            // Beat 3–4 (400..740ms -> p 0.54..1.0): Crisp square data-bit pixels drifting off edges
            if (p >= 0.54) {
                const dp = (p - 0.54) / 0.46;
                const dtSec = dp * 0.34;
                for (const bit of it.bits) {
                    const bx = bit.x + bit.vx * dtSec;
                    const by = bit.y + bit.vy * dtSec;
                    const s = bit.sz * (1 - dp * 0.5);
                    ctx.fillStyle = bit.alt ? it.pal.alt : it.pal.main;
                    ctx.globalAlpha = (1 - dp) * 0.8;
                    ctx.fillRect(bx - s / 2, by - s / 2, s, s);
                }
            }

            ctx.restore();
        }

        if (active.length) raf = requestAnimationFrame(step);
    }

    window.testCardMaterialize = function () {
        const list = [...document.querySelectorAll('#meSide .perm[data-uid], #oppSide .perm[data-uid]')];
        if (!list.length) return false;
        const pick = list[Math.floor(Math.random() * Math.min(list.length, 6))];
        const obj = typeof onBf === 'function' ? onBf(Number(pick.dataset.uid)) : null;
        window.playCardMaterialize(pick, obj);
        return true;
    };
})();
