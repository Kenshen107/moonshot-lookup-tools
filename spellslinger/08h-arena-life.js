// =====================================================================
// Living battlefields, part 2 (2026-11-27, owner: "tune the look and add more elements ... elements of them that move and make the
// board feel alive"). A second canvas (#arenaLife, behind the cards, never clickable) draws moving scenery on top of the playmat:
//   - on every mat: flickering lantern flames in the four painted corners, a rune chase along the stone border, and a light that
//     travels around the gold circles (all tinted by the mat's colors, so the same painted picture feels different per plane)
//   - Sanctum: rising glyphs and twinkling gold dust
//   - Radiant Citadel: drifting cloud shadows, a bird that crosses now and then, glinting motes
//   - Astral Tidepool: fish, a jellyfish, wandering caustic light
//   - Shadowed Crypt: wandering wisps with trails, bubbling mist rings
//   - Volcanic Caldera: pulsing lava cracks, drifting ash, an occasional fireball arc
//   - Whispering Wildwood: swaying vines, butterflies
// Draws at about 30 frames a second, stops when the table is hidden, the tab is in the background, reduced motion is on, or in
// autoplay / the lab / tests. Colors are fixed per mat (they copy the painted lanterns and runes), everything else is drawn in code.
// =====================================================================
'use strict';
(function initArenaLife() {
    const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isAuto = () => !window.__LIFE_FORCE && ((typeof AUTOPLAY !== 'undefined' && AUTOPLAY) || !!window.__TEST || !!window.__LAB);
    const game = () => document.getElementById('game');
    const host = game();
    if (!host) return;
    let cv = document.getElementById('arenaLife');
    if (!cv) {
        cv = document.createElement('canvas');
        cv.id = 'arenaLife'; cv.className = 'arena-life'; cv.setAttribute('aria-hidden', 'true');
        const motes = document.getElementById('arenaMotes');
        if (motes && motes.parentNode === host) motes.insertAdjacentElement('afterend', cv); else host.insertBefore(cv, host.firstChild);
    }
    const ctx = cv.getContext ? cv.getContext('2d') : null;
    if (!ctx) return;

    // The painted mat is 1376 x 768 and drawn "cover, center"; these are positions of its features in that picture.
    // The wide picture (desktop): mats/<mat>/base.jpg, 1920 x 1080, the same layout as the first 1376 x 768 painting, so these numbers still fit.
    const WIDE = { w: 1376, h: 768, lanterns: [[103, 80], [1262, 84], [103, 686], [1262, 682]],
        runes: [[368, 57, 0, 150], [1005, 57, 0, 150], [350, 713, 0, 150], [1008, 713, 0, 150],
                [88, 270, 1, 130], [88, 495, 1, 130], [1300, 270, 1, 130], [1300, 495, 1, 130]],
        circles: [[688, 383, 203], [688, 383, 349]] };
    // The tall picture (base-phone.jpg, 1080 x 1920) used on portrait screens (styles.css, same media test): no runes, corner ornaments, one big circle.
    const TALL = { w: 1080, h: 1920, lanterns: [[70, 90], [1010, 90], [70, 1830], [1010, 1830]], runes: [], circles: [[540, 962, 480], [540, 962, 506]] };
    let IMG_W = WIDE.w, IMG_H = WIDE.h, LANTERNS = WIDE.lanterns, RUNES = WIDE.runes, CIRCLES = WIDE.circles;
    const tallMq = window.matchMedia ? matchMedia('(max-aspect-ratio: 10/13)') : null;
    const TINT = {
        sanctum:  { flame: [255, 168, 72],  core: [255, 232, 170], rune: [90, 232, 224],  sweep: [240, 200, 100] },
        plains:   { flame: [255, 226, 140], core: [255, 250, 220], rune: [255, 224, 130], sweep: [255, 236, 170] },
        island:   { flame: [96, 214, 255],  core: [200, 246, 255], rune: [92, 225, 255],  sweep: [130, 230, 255] },
        swamp:    { flame: [170, 110, 255], core: [190, 255, 220], rune: [82, 224, 155],  sweep: [160, 100, 235] },
        mountain: { flame: [255, 96, 36],   core: [255, 214, 120], rune: [255, 150, 60],  sweep: [255, 120, 50] },
        forest:   { flame: [160, 236, 100], core: [255, 244, 160], rune: [120, 240, 150], sweep: [190, 240, 110] }
    };
    const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${Math.max(0, Math.min(1, a))})`;

    let W = 0, H = 0, S = 1, OX = 0, OY = 0, raf = 0, timer = 0, lastDraw = 0, flare = 0;
    const mouse = { x: -9999, y: -9999 };
    document.addEventListener('pointermove', e => { mouse.x = e.clientX; mouse.y = e.clientY; }, { passive: true });
    const st = { mat: '', birds: [], nextBird: 0, fish: [], jelly: null, wisps: [], bubbles: [], ash: [], cracks: [], fireballs: [], nextFire: 0,
                 vines: [], creepers: [], leaves: [], wind: { cur: 14, gust: 0, nextGust: 0 }, flies: [], pollen: [], glyphs: [], dust: [], clouds: [],
                 // Living Sanctum rigged state (parts-mech.png + parts-vfx.png, 2x2 512px grids)
                 astroAng: 0, innerAng: 0, astroVel: 0, seals: [], arcs: [], beams: [], awaken: 0 };

    // Optional painterly Sanctum parts (loaded once; graceful fallback to vector drawing if absent)
    const SART = { mech: new Image(), vfx: new Image(), mechOk: false, vfxOk: false };
    SART.mech.onload = () => { if (SART.mech.naturalWidth) { SART.mechOk = true; window._sanctumPartsReady = true; if (typeof window._sanctumSyncProps === 'function') window._sanctumSyncProps(); } };
    SART.vfx.onload = () => {
        if (SART.vfx.naturalWidth) {
            SART.vfxOk = true;
            // Hide legacy pink layer-lights overlay on sanctum once painterly flames are live
            const g = game();
            if (g) g.classList.add('sanctum-vfx-live');
        }
    };
    SART.mech.src = 'spellslinger/art/mats/sanctum/parts-mech.png';
    SART.vfx.src = 'spellslinger/art/mats/sanctum/parts-vfx.png';

    function drawCell(img, col, row, cx, cy, size, rot, alpha) {
        if (!img || !img.naturalWidth) return;
        const cw = img.naturalWidth / 2, ch = img.naturalHeight / 2;
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        ctx.translate(cx, cy);
        if (rot) ctx.rotate(rot);
        ctx.drawImage(img, col * cw, row * ch, cw, ch, -size / 2, -size / 2, size, size);
        ctx.restore();
    }

    const ix = x => OX + x * S, iy = y => OY + y * S;
    const rnd = (a, b) => a + Math.random() * (b - a);
    const flick = (t, i) => 0.62 + 0.18 * Math.sin(t * 0.011 + i * 2.1) + 0.12 * Math.sin(t * 0.027 + i * 5.3) + 0.08 * Math.sin(t * 0.061 + i);

    function layout() {
        const w = innerWidth, h = innerHeight;
        if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
        W = w; H = h;
        const g = tallMq && tallMq.matches ? TALL : WIDE;
        IMG_W = g.w; IMG_H = g.h; LANTERNS = g.lanterns; RUNES = g.runes; CIRCLES = g.circles;
        S = Math.max(W / IMG_W, H / IMG_H);
        OX = (W - IMG_W * S) / 2; OY = (H - IMG_H * S) / 2;
    }

    function seed(mat) {
        st.mat = mat;
        st.birds = []; st.fish = []; st.wisps = []; st.bubbles = []; st.ash = []; st.cracks = []; st.fireballs = [];
        st.vines = []; st.flies = []; st.glyphs = []; st.dust = []; st.clouds = []; st.jelly = null;
        st.nextBird = performance.now() + rnd(4000, 9000); st.nextFire = performance.now() + rnd(5000, 9000);
        if (mat === 'plains') for (let i = 0; i < 4; i++) st.clouds.push({ x: rnd(0, W), y: rnd(0.15, 0.85) * H, r: rnd(160, 300), v: rnd(5, 11) });
        if (mat === 'island') {
            for (let i = 0; i < 5; i++) st.fish.push({ x: rnd(0, W), y: rnd(0.2, 0.85) * H, v: rnd(16, 34) * (i % 2 ? 1 : -1), s: rnd(9, 17), ph: rnd(0, 6.3), amp: rnd(14, 34) });
            st.jelly = { x: rnd(0.2, 0.8) * W, y: rnd(0.3, 0.7) * H, ph: 0, vx: rnd(-8, 8) };
        }
        if (mat === 'swamp') {
            for (let i = 0; i < 6; i++) st.wisps.push({ x: rnd(0, W), y: rnd(0, H), a: rnd(0, 6.3), sp: rnd(18, 36), tr: [], hue: i % 2 });
        }
        if (mat === 'mountain') {
            [[0.0, 0.3, 1], [0.0, 0.74, 1], [1.0, 0.3, -1], [1.0, 0.74, -1]].forEach(([fx, fy, dir], k) => {
                let x = fx * W, y = fy * H; const pts = [[x, y]];
                for (let i = 0; i < 9; i++) { x += dir * rnd(5, 13); y += rnd(-24, 24); pts.push([x, y]); }
                st.cracks.push({ pts, ph: k * 1.3 });
            });
            for (let i = 0; i < 26; i++) st.ash.push({ x: rnd(0, W), y: rnd(0, H), v: rnd(8, 22), sw: rnd(0, 6.3), r: rnd(1, 2.4) });
        }
        if (mat === 'forest') {
            st.pollen = []; st.creepers = []; st.leaves = []; st.vines = [];
            st.wind = { cur: 11, gust: 0, nextGust: performance.now() + rnd(6000, 12000) };
            // 4 slow, meditative, winding creeping vines staggered across lifecycle stages
            for (let i = 0; i < 4; i++) st.creepers.push(makeCreeper(i, rnd(4, 34)));
            // 10 3D tumbling veined leaves drifting gently in the breeze
            for (let i = 0; i < 10; i++) st.leaves.push(makeLeaf(rnd(0, W), rnd(0, H), i % 4 === 0 ? 1 : 0));
            for (let i = 0; i < 5; i++) st.flies.push({
                x: rnd(0.12, 0.88) * W, y: rnd(0.16, 0.84) * H, a: rnd(0, 6.3),
                sp: rnd(24, 38), baseSp: rnd(24, 38), flap: rnd(0, 6.3),
                z: rnd(0.35, 0.85), glide: rnd(0, 2.5), morph: i % 3, sz: rnd(0.9, 1.22), panic: 0,
                perch: null, restCd: rnd(2, 7)
            });
        }
        if (mat === 'sanctum') {
            for (let i = 0; i < 34; i++) st.dust.push({ x: rnd(0, W), y: rnd(0, H), v: rnd(4, 12), ph: rnd(0, 6.3), r: rnd(0.8, 2) });
        }
    }

    // ---------------- layers every mat shares (positions come from the painted picture) ----------------
    function lanterns(t, tint, mat) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        LANTERNS.forEach(([x, y], i) => {
            const f = flick(t, i) + flare * 0.5 + st.awaken * 0.4, cx = ix(x), cy = iy(y), r = 64 * S * (0.9 + f * 0.35);
            let g = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
            g.addColorStop(0, rgba(tint.core, 0.55 * f)); g.addColorStop(0.35, rgba(tint.flame, 0.28 * f)); g.addColorStop(1, rgba(tint.flame, 0));
            ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
            // light spilling onto the stone
            const R = 240 * S * (0.9 + f * 0.2);
            g = ctx.createRadialGradient(cx, cy, 10, cx, cy, R);
            g.addColorStop(0, rgba(tint.flame, 0.09 * f)); g.addColorStop(1, rgba(tint.flame, 0));
            ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fill();
            if (mat === 'sanctum' && SART.vfxOk) {
                // Dual-layered painterly flame plume from parts-vfx.png cell (0,0)
                const lean = Math.sin(t * 0.006 + i * 1.9) * 0.14;
                const sz = (78 + 18 * f) * S;
                drawCell(SART.vfx, 0, 0, cx + lean * 8 * S, cy - 10 * S, sz, lean, 0.72 * Math.min(1.2, f));
                drawCell(SART.vfx, 0, 0, cx - lean * 5 * S, cy - 14 * S, sz * 0.68, -lean * 1.2, 0.55 * Math.min(1.2, f));
            } else {
                // a flame tongue that leans and jumps
                ctx.fillStyle = rgba(tint.core, 0.3 * f);
                ctx.beginPath(); ctx.ellipse(cx + Math.sin(t * 0.009 + i) * 2 * S, cy - 4 * S, 5 * S, 11 * S * f, Math.sin(t * 0.007 + i * 3) * 0.25, 0, 7); ctx.fill();
            }
        });
        ctx.restore();
    }
    function runes(t, tint) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        RUNES.forEach(([x, y, vert, len], i) => {
            // a bright wave that chases clockwise around the border
            const wave = Math.pow(0.5 + 0.5 * Math.sin(t * 0.0011 - i * 0.8), 3);
            const a = 0.1 + 0.5 * wave + flare * 0.2;
            ctx.save(); ctx.translate(ix(x), iy(y)); if (vert) ctx.rotate(Math.PI / 2);
            const g = ctx.createRadialGradient(0, 0, 1, 0, 0, len * 0.55 * S);
            g.addColorStop(0, rgba(tint.rune, a)); g.addColorStop(1, rgba(tint.rune, 0));
            ctx.fillStyle = g; ctx.scale(1, 0.22); ctx.beginPath(); ctx.arc(0, 0, len * 0.55 * S, 0, 7); ctx.fill();
            ctx.restore();
        });
        ctx.restore();
    }
    function circles(t, tint) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
        CIRCLES.forEach(([x, y, r], k) => {
            const a0 = t * (k ? -0.00022 : 0.00031) + k * 2, cx = ix(x), cy = iy(y), rad = r * S;
            for (let s = 0; s < 6; s++) {
                ctx.strokeStyle = rgba(tint.sweep, (0.5 - s * 0.075) * (0.55 + flare * 0.3));
                ctx.lineWidth = (2.4 - s * 0.25) * S;
                const sgn = k ? -1 : 1;
                ctx.beginPath(); ctx.arc(cx, cy, rad, a0 - sgn * s * 0.09, a0 - sgn * (s + 1) * 0.09, k === 1); ctx.stroke();
            }
        });
        ctx.restore();
    }

    // ---------------- per mat actors ----------------
    function sanctum(t, dt, tint) {
        // Advance inlaid celestial astrolabe rings & decay reaction velocity (calm, subtle etched rotation)
        st.astroVel *= Math.pow(0.28, dt);
        st.awaken = Math.max(0, st.awaken - dt * 0.45);
        st.astroAng += dt * (0.018 + st.astroVel * 0.42 + st.awaken * 0.35);
        st.innerAng -= dt * (0.028 + st.astroVel * 0.65 + st.awaken * 0.55);

        // Inlaid rotating Astrolabe rings over base.jpg's central gold circles (parts-mech.png cells (0,0) & (1,0))
        if (SART.mechOk && CIRCLES.length) {
            const [cx0, cy0, r0] = CIRCLES[0];
            const outerR = CIRCLES[1] ? CIRCLES[1][2] : r0 * 1.6;
            const cx = ix(cx0), cy = iy(cy0);
            const boost = Math.min(0.20, flare * 0.08 + st.awaken * 0.14);
            ctx.save();
            ctx.globalCompositeOperation = 'screen';
            drawCell(SART.mech, 0, 0, cx, cy, outerR * 2.05 * S, st.astroAng, 0.13 + boost);
            drawCell(SART.mech, 1, 0, cx, cy, r0 * 1.65 * S, st.innerAng, 0.11 + boost * 1.1);
            ctx.restore();
        }

        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        for (const d of st.dust) {
            d.y -= d.v * dt; d.x += Math.sin(t * 0.0006 + d.ph) * 6 * dt;
            if (d.y < -6) { d.y = H + 6; d.x = rnd(0, W); }
            const tw = Math.pow(0.5 + 0.5 * Math.sin(t * 0.003 + d.ph * 3), 4);
            if (SART.vfxOk && tw > 0.25) {
                drawCell(SART.vfx, 0, 1, d.x, d.y, (14 + d.r * 9) * (0.6 + tw * 0.7), d.ph, 0.2 + 0.55 * tw);
            } else {
                ctx.fillStyle = rgba(tint.core, 0.12 + 0.55 * tw);
                const s = d.r * (1 + tw);
                ctx.fillRect(d.x - s * 0.15, d.y - s, s * 0.3, s * 2); ctx.fillRect(d.x - s, d.y - s * 0.15, s * 2, s * 0.3); // a four-point twinkle
            }
        }
        // Interactive & spell-cast Rune Seals (parts-vfx.png cell (1,0))
        for (let i = st.seals.length - 1; i >= 0; i--) {
            const sl = st.seals[i];
            sl.life += dt / sl.dur;
            if (sl.life >= 1) { st.seals.splice(i, 1); continue; }
            const p = sl.life, a = Math.sin(p * Math.PI) * sl.alpha;
            const sz = sl.size * (0.65 + 0.55 * Math.sin(p * Math.PI * 0.5));
            if (SART.vfxOk) {
                drawCell(SART.vfx, 1, 0, sl.x, sl.y, sz, sl.rot + p * 1.4, a);
            } else {
                ctx.strokeStyle = rgba(tint.rune, a * 0.55); ctx.lineWidth = 1.6;
                ctx.beginPath(); ctx.arc(sl.x, sl.y, sz * 0.36, 0, 7); ctx.stroke();
            }
        }
        // Reaction shockwaves & turn-handoff / Awakening energy arcs (parts-vfx.png cell (1,1))
        for (let i = st.arcs.length - 1; i >= 0; i--) {
            const ar = st.arcs[i];
            ar.life += dt / ar.dur;
            if (ar.life >= 1) { st.arcs.splice(i, 1); continue; }
            const p = ar.life, a = Math.sin(p * Math.PI) * ar.alpha;
            if (SART.vfxOk) {
                drawCell(SART.vfx, 1, 1, ar.x, ar.y, ar.size * (0.7 + p * 0.65), ar.rot + p * ar.spin, a);
            } else {
                ctx.strokeStyle = rgba(tint.sweep, a * 0.5); ctx.lineWidth = 2.2;
                ctx.beginPath(); ctx.arc(ar.x, ar.y, ar.size * (0.25 + p * 0.3), ar.rot, ar.rot + 1.4); ctx.stroke();
            }
        }
        // Sanctum Awakening corner-to-center convergence beams
        for (let i = st.beams.length - 1; i >= 0; i--) {
            const bm = st.beams[i];
            bm.life += dt / bm.dur;
            if (bm.life >= 1) { st.beams.splice(i, 1); continue; }
            const p = bm.life, a = Math.sin(p * Math.PI) * 0.85;
            const gr = ctx.createLinearGradient(bm.x1, bm.y1, bm.x2, bm.y2);
            gr.addColorStop(0, rgba(tint.rune, a));
            gr.addColorStop(0.5, rgba(tint.core, a));
            gr.addColorStop(1, rgba(tint.sweep, a * 0.9));
            ctx.strokeStyle = gr;
            ctx.lineWidth = (5 + Math.sin(p * Math.PI) * 5) * S;
            ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(bm.x1, bm.y1); ctx.lineTo(bm.x2, bm.y2); ctx.stroke();
            ctx.strokeStyle = rgba([255, 255, 255], a * 0.7);
            ctx.lineWidth = 1.8 * S;
            ctx.beginPath(); ctx.moveTo(bm.x1, bm.y1); ctx.lineTo(bm.x2, bm.y2); ctx.stroke();
        }
        // a glyph drifts up now and then, glows, and fades
        if (Math.random() < dt * 0.45 && st.glyphs.length < 7) st.glyphs.push({ x: rnd(0.12, 0.88) * W, y: rnd(0.55, 0.95) * H, life: 0, ch: 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗ'[Math.floor(Math.random() * 20)] });
        ctx.font = `${Math.round(22 * S)}px serif`; ctx.textAlign = 'center';
        for (let i = st.glyphs.length - 1; i >= 0; i--) {
            const g = st.glyphs[i]; g.life += dt / 5; g.y -= 16 * dt;
            if (g.life >= 1) { st.glyphs.splice(i, 1); continue; }
            ctx.fillStyle = rgba(tint.rune, Math.sin(g.life * Math.PI) * 0.45);
            ctx.fillText(g.ch, g.x, g.y);
        }
        ctx.restore();
    }
    function plains(t, dt, tint, now) {
        // slow cloud shadows
        ctx.save();
        for (const c of st.clouds) {
            c.x += c.v * dt; if (c.x - c.r > W) { c.x = -c.r; c.y = rnd(0.1, 0.9) * H; }
            const g = ctx.createRadialGradient(c.x, c.y, 4, c.x, c.y, c.r);
            g.addColorStop(0, 'rgba(10,10,20,0.14)'); g.addColorStop(1, 'rgba(10,10,20,0)');
            ctx.fillStyle = g; ctx.save(); ctx.translate(c.x, c.y); ctx.scale(1.7, 0.7); ctx.translate(-c.x, -c.y); ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, 7); ctx.fill(); ctx.restore();
        }
        ctx.restore();
        // a bird crosses the sky
        if (now > st.nextBird && st.birds.length < 2) { st.birds.push({ x: -30, y: rnd(0.12, 0.35) * H, v: rnd(70, 110), ph: 0, s: rnd(0.9, 1.4) }); st.nextBird = now + rnd(16000, 32000); }
        ctx.save(); ctx.strokeStyle = 'rgba(30,26,20,0.55)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
        for (let i = st.birds.length - 1; i >= 0; i--) {
            const b = st.birds[i]; b.x += b.v * dt; b.ph += dt * 7; b.y += Math.sin(b.ph * 0.35) * 8 * dt;
            if (b.x > W + 40) { st.birds.splice(i, 1); continue; }
            const w = (7 + Math.sin(b.ph) * 5) * b.s, up = Math.sin(b.ph) * 6 * b.s;
            ctx.beginPath(); ctx.moveTo(b.x - 12 * b.s, b.y - up); ctx.quadraticCurveTo(b.x - 5 * b.s, b.y - w, b.x, b.y); ctx.quadraticCurveTo(b.x + 5 * b.s, b.y - w, b.x + 12 * b.s, b.y - up); ctx.stroke();
        }
        ctx.restore();
        // glints on the stone
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 6; i++) {
            const k = (t * 0.00018 + i / 6) % 1, x = (0.1 + 0.8 * ((i * 0.37) % 1)) * W, y = (0.15 + 0.7 * ((i * 0.61) % 1)) * H, a = Math.pow(Math.sin(k * Math.PI), 6);
            ctx.fillStyle = rgba(tint.core, a * 0.6); const s = 6 + a * 8;
            ctx.fillRect(x - s * 0.1, y - s, s * 0.2, s * 2); ctx.fillRect(x - s, y - s * 0.1, s * 2, s * 0.2);
        }
        ctx.restore();
    }
    function island(t, dt, tint) {
        // wandering caustic light
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineWidth = 1.4;
        for (let i = 0; i < 7; i++) {
            ctx.strokeStyle = rgba([150, 235, 255], 0.045);
            ctx.beginPath();
            for (let x = 0; x <= W; x += 28) {
                const y = H * (0.1 + i * 0.13) + Math.sin(x * 0.008 + t * 0.0009 + i) * 18 + Math.sin(x * 0.019 - t * 0.0014 + i * 2) * 8;
                if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
            }
            ctx.stroke();
        }
        ctx.restore();
        // fish
        ctx.save();
        for (const f of st.fish) {
            f.x += f.v * dt; f.ph += dt * 3;
            if (f.v > 0 && f.x > W + 40) { f.x = -40; f.y = rnd(0.2, 0.85) * H; }
            if (f.v < 0 && f.x < -40) { f.x = W + 40; f.y = rnd(0.2, 0.85) * H; }
            const y = f.y + Math.sin(f.ph + f.x * 0.01) * f.amp * 0.4, dir = f.v > 0 ? 1 : -1, tail = Math.sin(f.ph * 3) * f.s * 0.4;
            ctx.save(); ctx.translate(f.x, y); ctx.scale(dir, 1);
            ctx.fillStyle = 'rgba(120,226,255,0.22)';
            ctx.beginPath(); ctx.ellipse(0, 0, f.s, f.s * 0.42, 0, 0, 7); ctx.fill();
            ctx.beginPath(); ctx.moveTo(-f.s * 0.8, 0); ctx.lineTo(-f.s * 1.7, -f.s * 0.5 + tail); ctx.lineTo(-f.s * 1.7, f.s * 0.5 + tail); ctx.closePath(); ctx.fill();
            ctx.fillStyle = 'rgba(220,250,255,0.4)'; ctx.beginPath(); ctx.arc(f.s * 0.55, -f.s * 0.1, f.s * 0.1, 0, 7); ctx.fill();
            ctx.restore();
        }
        // a jellyfish pulses upward and sinks
        const j = st.jelly;
        if (j) {
            j.ph += dt * 1.6; j.x += j.vx * dt; j.y += (-Math.cos(j.ph) * 14 + 3) * dt;
            if (j.x < 40 || j.x > W - 40) j.vx = -j.vx; if (j.y < 60) j.y = H - 60; if (j.y > H - 40) j.y = 60;
            const sq = 1 + Math.sin(j.ph) * 0.18;
            ctx.save(); ctx.translate(j.x, j.y);
            ctx.fillStyle = 'rgba(150,236,255,0.18)'; ctx.beginPath(); ctx.ellipse(0, 0, 18 * sq, 13 / sq, 0, Math.PI, 0); ctx.fill();
            ctx.strokeStyle = 'rgba(180,244,255,0.22)'; ctx.lineWidth = 1.5;
            for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(k * 6, 0); for (let n = 1; n <= 5; n++) ctx.lineTo(k * 6 + Math.sin(j.ph + n + k) * 4, n * 7); ctx.stroke(); }
            ctx.restore();
        }
        ctx.restore();
    }
    function swamp(t, dt, tint) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        for (const w of st.wisps) {
            w.a += Math.sin(t * 0.0007 + w.sp) * dt * 1.4; w.x += Math.cos(w.a) * w.sp * dt; w.y += Math.sin(w.a) * w.sp * dt * 0.8;
            if (w.x < -20) w.x = W + 20; if (w.x > W + 20) w.x = -20; if (w.y < -20) w.y = H + 20; if (w.y > H + 20) w.y = -20;
            w.tr.push([w.x, w.y]); if (w.tr.length > 18) w.tr.shift();
            const col = w.hue ? [100, 255, 180] : [190, 130, 255];
            for (let i = 0; i < w.tr.length; i++) { const a = i / w.tr.length; ctx.fillStyle = rgba(col, a * 0.18); ctx.beginPath(); ctx.arc(w.tr[i][0], w.tr[i][1], 1 + a * 3, 0, 7); ctx.fill(); }
            const g = ctx.createRadialGradient(w.x, w.y, 0, w.x, w.y, 16); g.addColorStop(0, rgba(col, 0.55)); g.addColorStop(1, rgba(col, 0));
            ctx.fillStyle = g; ctx.beginPath(); ctx.arc(w.x, w.y, 16, 0, 7); ctx.fill();
        }
        if (Math.random() < dt * 0.9 && st.bubbles.length < 8) st.bubbles.push({ x: rnd(0.1, 0.9) * W, y: rnd(0.3, 0.95) * H, life: 0 });
        for (let i = st.bubbles.length - 1; i >= 0; i--) {
            const b = st.bubbles[i]; b.life += dt / 1.8; if (b.life >= 1) { st.bubbles.splice(i, 1); continue; }
            ctx.strokeStyle = rgba([120, 255, 190], (1 - b.life) * 0.35); ctx.lineWidth = 1.4;
            ctx.beginPath(); ctx.arc(b.x, b.y, 3 + b.life * 16, 0, 7); ctx.stroke();
        }
        ctx.restore();
    }
    function mountain(t, dt, tint, now) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineJoin = 'round';
        for (const c of st.cracks) {
            const a = 0.16 + 0.34 * Math.pow(0.5 + 0.5 * Math.sin(t * 0.0016 + c.ph), 2) + flare * 0.2;
            ctx.strokeStyle = rgba([255, 120, 40], a); ctx.lineWidth = 3;
            ctx.beginPath(); c.pts.forEach(([x, y], i) => { if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.stroke();
            ctx.strokeStyle = rgba([255, 220, 140], a * 0.7); ctx.lineWidth = 1;
            ctx.beginPath(); c.pts.forEach(([x, y], i) => { if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.stroke();
        }
        for (const p of st.ash) {
            p.y -= p.v * dt * 0.6; p.x += Math.sin(t * 0.0007 + p.sw) * 9 * dt;
            if (p.y < -6) { p.y = H + 6; p.x = rnd(0, W); }
            ctx.fillStyle = rgba([255, 150, 70], 0.2 + 0.3 * Math.sin(t * 0.002 + p.sw) ** 2); ctx.fillRect(p.x, p.y, p.r, p.r);
        }
        if (now > st.nextFire && st.fireballs.length < 2) {
            const left = Math.random() < 0.5, x0 = left ? 0.04 * W : 0.96 * W;
            st.fireballs.push({ x: x0, y: 0.96 * H, vx: (left ? 1 : -1) * rnd(80, 140), vy: -rnd(260, 360), life: 0, tr: [] });
            st.nextFire = now + rnd(11000, 20000);
        }
        for (let i = st.fireballs.length - 1; i >= 0; i--) {
            const f = st.fireballs[i]; f.vy += 300 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.life += dt;
            f.tr.push([f.x, f.y]); if (f.tr.length > 16) f.tr.shift();
            if (f.y > H + 20 && f.life > 0.5) { st.fireballs.splice(i, 1); continue; }
            for (let k = 0; k < f.tr.length; k++) { const a = k / f.tr.length; ctx.fillStyle = rgba([255, 110, 40], a * 0.3); ctx.beginPath(); ctx.arc(f.tr[k][0], f.tr[k][1], 2 + a * 5, 0, 7); ctx.fill(); }
            const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, 18); g.addColorStop(0, 'rgba(255,230,150,0.8)'); g.addColorStop(1, 'rgba(255,90,30,0)');
            ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, f.y, 18, 0, 7); ctx.fill();
        }
        ctx.restore();
    }
    // The 5 painted golden lotus flowers in mats/forest/base.jpg (1376 x 768 reference coords)
    const FOREST_FLOWERS = [[198, 166], [1174, 166], [154, 622], [1222, 622], [688, 706]];

    function makeCreeper(slot, ageOffset = 0) {
        // Sprout from the painted woody roots around the 4 quadrants with natural S-curve meandering + side branches
        const anchors = [
            { x: 0.07 * W, y: rnd(0.24, 0.44) * H, baseAng: rnd(-0.25, 0.35) },
            { x: 0.93 * W, y: rnd(0.24, 0.44) * H, baseAng: Math.PI + rnd(-0.35, 0.25) },
            { x: 0.08 * W, y: rnd(0.56, 0.78) * H, baseAng: rnd(-0.45, 0.15) },
            { x: 0.92 * W, y: rnd(0.56, 0.78) * H, baseAng: Math.PI + rnd(-0.15, 0.45) }
        ];
        const an = anchors[slot % anchors.length];
        const pts = [[an.x, an.y]];
        let cx = an.x, cy = an.y, ang = an.baseAng;
        const turnSign = Math.random() < 0.5 ? 1 : -1;
        const segs = 14;
        const stepLen = rnd(11, 16) * Math.max(0.8, S);
        const branches = [];
        for (let i = 1; i <= segs; i++) {
            // Smooth natural S-bend curvature instead of straight jagged lines
            const sBend = Math.sin((i / segs) * Math.PI * 1.7) * 0.34 * turnSign;
            ang += sBend * 0.45 + rnd(-0.22, 0.22);
            cx += Math.cos(ang) * stepLen;
            cy += Math.sin(ang) * stepLen;
            pts.push([cx, cy]);
            // Add 2-3 natural branching side shoots with curling tendrils
            if ((i === 4 || i === 8 || i === 11) && Math.random() < 0.8) {
                const side = (i % 2 ? 1 : -1) * turnSign;
                const bPts = [[cx, cy]];
                let bx = cx, by = cy, bang = ang + side * rnd(0.55, 0.95);
                for (let k = 0; k < 4; k++) {
                    bang += side * rnd(0.18, 0.42);
                    bx += Math.cos(bang) * (stepLen * 0.72);
                    by += Math.sin(bang) * (stepLen * 0.72);
                    bPts.push([bx, by]);
                }
                branches.push({ at: i / segs, pts: bPts, curl: side });
            }
        }
        return {
            slot, pts, branches, age: ageOffset,
            // Slow, meditative botanical lifecycle (~50s total)
            growDur: rnd(18, 26), bloomDur: rnd(16, 24), witherDur: rnd(10, 14),
            shed: 0, ph: rnd(0, 6.3)
        };
    }
    function makeLeaf(x, y, autumn = 0) {
        return {
            x, y, z: rnd(0.25, 0.95),
            vx: rnd(10, 22), vy: rnd(7, 17),
            rot: rnd(0, 6.3), vrot: rnd(-1.5, 1.5),
            flip: rnd(0, 6.3), vflip: rnd(1.6, 3.2),
            sz: rnd(7, 12.5), autumn, ph: rnd(0, 6.3)
        };
    }
    function drawShadedLeaf(c, len, wid, colDark, colLight, vein, shadowOnly) {
        c.beginPath();
        c.moveTo(0, 0);
        c.bezierCurveTo(len * 0.32, -wid * 1.15, len * 0.76, -wid * 0.72, len, 0);
        c.bezierCurveTo(len * 0.76, wid * 0.72, len * 0.32, wid * 1.15, 0, 0);
        c.closePath();
        if (shadowOnly) { c.fillStyle = 'rgba(4, 10, 6, 0.24)'; c.fill(); return; }
        const g = c.createLinearGradient(0, -wid, len, wid);
        g.addColorStop(0, colDark);
        g.addColorStop(0.55, colLight);
        g.addColorStop(1, colDark);
        c.fillStyle = g;
        c.fill();
        c.strokeStyle = 'rgba(18, 34, 16, 0.45)';
        c.lineWidth = 0.65;
        c.stroke();
        if (vein) {
            c.strokeStyle = vein; c.lineWidth = 0.65;
            c.beginPath();
            c.moveTo(1.5, 0); c.lineTo(len * 0.86, 0);
            // Subtle branching side veins
            c.moveTo(len * 0.32, 0); c.lineTo(len * 0.50, -wid * 0.42);
            c.moveTo(len * 0.32, 0); c.lineTo(len * 0.50,  wid * 0.42);
            c.moveTo(len * 0.58, 0); c.lineTo(len * 0.72, -wid * 0.30);
            c.moveTo(len * 0.58, 0); c.lineTo(len * 0.72,  wid * 0.30);
            c.stroke();
        }
    }
    function drawSmoothSpline(c, pts, progress, swayX, swayY, baseW, col, shadowOffset) {
        if (pts.length < 2 || progress <= 0.01) return null;
        const maxF = progress * (pts.length - 1);
        const lastIdx = Math.floor(maxF), frac = maxF - lastIdx;
        const out = [];
        for (let i = 0; i <= lastIdx; i++) {
            const u = i / (pts.length - 1);
            out.push([pts[i][0] + swayX * u * u + shadowOffset[0], pts[i][1] + swayY * u * u + shadowOffset[1]]);
        }
        if (lastIdx < pts.length - 1 && frac > 0) {
            const a = pts[lastIdx], b = pts[lastIdx + 1], u = maxF / (pts.length - 1);
            out.push([a[0] + (b[0] - a[0]) * frac + swayX * u * u + shadowOffset[0], a[1] + (b[1] - a[1]) * frac + swayY * u * u + shadowOffset[1]]);
        }
        // Tapered smooth quadratic spline segments from woody base -> delicate shoot tip
        c.strokeStyle = col;
        for (let i = 0; i < out.length - 1; i++) {
            const u = i / Math.max(1, pts.length - 1);
            c.lineWidth = Math.max(0.9, baseW * (1 - u * 0.74));
            const p0 = out[i], p1 = out[i + 1];
            const mx = (p0[0] + p1[0]) * 0.5, my = (p0[1] + p1[1]) * 0.5;
            c.beginPath();
            if (i === 0) { c.moveTo(p0[0], p0[1]); c.lineTo(mx, my); }
            else {
                const prev = out[i - 1];
                c.moveTo((prev[0] + p0[0]) * 0.5, (prev[1] + p0[1]) * 0.5);
                c.quadraticCurveTo(p0[0], p0[1], mx, my);
            }
            c.stroke();
        }
        if (out.length >= 2) {
            const pLast = out[out.length - 1], pPrev = out[out.length - 2];
            c.lineWidth = Math.max(0.9, baseW * (1 - progress * 0.74));
            c.beginPath(); c.moveTo((pPrev[0] + pLast[0]) * 0.5, (pPrev[1] + pLast[1]) * 0.5); c.lineTo(pLast[0], pLast[1]); c.stroke();
        }
        return out;
    }

    function forest(t, dt, tint, now) {
        ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        // 1. Shared living wind field (calm forest breeze + unhurried gusts)
        if (!st.wind) st.wind = { cur: 11, gust: 0, nextGust: now + 7000 };
        if (now > st.wind.nextGust) {
            st.wind.gust = Math.min(1.4, st.wind.gust + rnd(0.55, 1.05));
            st.wind.nextGust = now + rnd(9000, 17000);
        }
        st.wind.gust = Math.max(0, st.wind.gust - dt * 0.30);
        const wTarget = 10 + Math.sin(t * 0.0004) * 6 + st.wind.gust * 40;
        st.wind.cur += (wTarget - st.wind.cur) * Math.min(1, dt * 2.2);
        const windForce = st.wind.cur;

        // Collect live landing perches for butterflies (the 5 painted golden flowers in base.jpg + live blooming vine blossoms!)
        const perches = [];
        if (!(tallMq && tallMq.matches)) {
            FOREST_FLOWERS.forEach(([fx, fy], fi) => {
                const px = ix(fx), py = iy(fy);
                perches.push({ x: px, y: py });
                // Gentle breathing warm glow on the painted forest blossoms
                const glowA = 0.08 + 0.08 * Math.sin(t * 0.0014 + fi * 1.5);
                const g = ctx.createRadialGradient(px, py, 2, px, py, 34 * S);
                g.addColorStop(0, `rgba(255, 240, 150, ${glowA})`);
                g.addColorStop(1, 'rgba(255, 240, 150, 0)');
                ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, 34 * S, 0, 7); ctx.fill();
            });
        }

        // 2. Slow, natural, shaded & branching creeping vines matching forest/base.jpg's gnarled roots & golden blossoms
        const mix = (a, b, u) => Math.round(a + (b - a) * u);
        for (let ci = 0; ci < st.creepers.length; ci++) {
            const cr = st.creepers[ci];
            cr.age += dt;
            const totalLife = cr.growDur + cr.bloomDur + cr.witherDur;
            if (cr.age >= totalLife) { st.creepers[ci] = makeCreeper(cr.slot, 0); continue; }
            const growP = Math.min(1, cr.age / cr.growDur);
            const bloomP = cr.age > cr.growDur ? Math.min(1, (cr.age - cr.growDur) / 3.2) : 0;
            const witherP = cr.age > (cr.growDur + cr.bloomDur) ? (cr.age - cr.growDur - cr.bloomDur) / cr.witherDur : 0;
            const fadeOut = witherP > 0.60 ? 1 - (witherP - 0.60) / 0.40 : 1;

            const swayX = Math.sin(t * 0.0008 + cr.ph) * (3 + st.wind.gust * 6) + (windForce - 10) * 0.14;
            const swayY = Math.cos(t * 0.0007 + cr.ph) * (2.5 + st.wind.gust * 4);

            // Gnarled woody bark underside + sunlit moss highlight ridge (matches base.jpg's chestnut-olive roots!)
            const barkCol  = `rgba(${mix(52, 92, witherP)},${mix(42, 54, witherP)},${mix(24, 26, witherP)},${(0.76 * fadeOut).toFixed(2)})`;
            const mossCol  = `rgba(${mix(106, 178, witherP)},${mix(144, 122, witherP)},${mix(58, 48, witherP)},${(0.68 * fadeOut).toFixed(2)})`;
            const leafDark = `rgba(${mix(36, 128, witherP)},${mix(94, 72, witherP)},${mix(42, 28, witherP)},${(0.84 * fadeOut).toFixed(2)})`;
            const leafLit  = `rgba(${mix(118, 224, witherP)},${mix(196, 152, witherP)},${mix(84, 52, witherP)},${(0.88 * fadeOut).toFixed(2)})`;
            const veinCol  = `rgba(${mix(210, 255, witherP)},${mix(245, 220, witherP)},${mix(165, 130, witherP)},${(0.42 * fadeOut).toFixed(2)})`;

            // Ground drop shadow -> woody bark -> sunlit moss highlight
            drawSmoothSpline(ctx, cr.pts, growP, swayX, swayY, 4.8 * S, `rgba(4, 10, 6, ${(0.28 * fadeOut).toFixed(2)})`, [3, 5]);
            const drawn = drawSmoothSpline(ctx, cr.pts, growP, swayX, swayY, 4.4 * S, barkCol, [0, 0]);
            drawSmoothSpline(ctx, cr.pts, growP, swayX, swayY, 1.9 * S, mossCol, [-0.8, -0.8]);

            // Natural side-branches & delicate curling tendrils
            for (const br of cr.branches) {
                if (growP <= br.at) continue;
                const bp = Math.min(1, (growP - br.at) / 0.28);
                drawSmoothSpline(ctx, br.pts, bp, swayX * 0.9, swayY * 0.9, 2.5 * S, `rgba(4, 10, 6, ${(0.22 * fadeOut).toFixed(2)})`, [2, 4]);
                const bDrawn = drawSmoothSpline(ctx, br.pts, bp, swayX * 0.9, swayY * 0.9, 2.2 * S, barkCol, [0, 0]);
                drawSmoothSpline(ctx, br.pts, bp, swayX * 0.9, swayY * 0.9, 1.0 * S, mossCol, [-0.5, -0.5]);
                if (bDrawn && bDrawn.length >= 2) {
                    const bt = bDrawn[bDrawn.length - 1], bp0 = bDrawn[bDrawn.length - 2];
                    const bAng = Math.atan2(bt[1] - bp0[1], bt[0] - bp0[0]);
                    const lsz = 12 * bp * (1 - witherP * 0.25);
                    ctx.save(); ctx.translate(bt[0] + 2, bt[1] + 3); ctx.rotate(bAng + 0.3 * br.curl);
                    drawShadedLeaf(ctx, lsz, lsz * 0.38, leafDark, leafLit, null, true); ctx.restore();
                    ctx.save(); ctx.translate(bt[0], bt[1]); ctx.rotate(bAng + 0.3 * br.curl);
                    drawShadedLeaf(ctx, lsz, lsz * 0.38, leafDark, leafLit, veinCol, false); ctx.restore();
                }
            }

            // Shaded veined leaves unfurling along the main stem
            if (drawn && drawn.length >= 2) {
                for (let i = 1; i < drawn.length - 1; i++) {
                    const nodeP = Math.min(1, (growP * (cr.pts.length - 1) - i + 0.8) / 1.8);
                    if (nodeP <= 0.05) continue;
                    const p = drawn[i], prev = drawn[i - 1];
                    const baseAng = Math.atan2(p[1] - prev[1], p[0] - prev[0]);
                    const side = i % 2 ? 1 : -1;
                    const rot = baseAng + side * (0.72 + Math.sin(t * 0.0012 + i + cr.ph) * (0.12 + st.wind.gust * 0.2));
                    const lsz = (12.5 + (i % 3) * 3) * nodeP * (1 - witherP * 0.28);
                    ctx.save(); ctx.translate(p[0] + 2.5, p[1] + 3.5); ctx.rotate(rot);
                    drawShadedLeaf(ctx, lsz, lsz * 0.4, leafDark, leafLit, null, true); ctx.restore();
                    ctx.save(); ctx.translate(p[0], p[1]); ctx.rotate(rot);
                    drawShadedLeaf(ctx, lsz, lsz * 0.4, leafDark, leafLit, veinCol, false); ctx.restore();
                }

                // Layered golden-chartreuse lotus blossom at tip (matches base.jpg's 5 painted flowers!)
                const tip = drawn[drawn.length - 1];
                if (bloomP > 0.05 && witherP < 0.72) {
                    const bScale = bloomP * (1 - witherP / 0.72);
                    const br = 8.5 * bScale;
                    if (bScale > 0.55) perches.push({ x: tip[0], y: tip[1] });
                    ctx.save();
                    ctx.translate(tip[0], tip[1]);
                    ctx.rotate(Math.sin(t * 0.0008 + cr.ph) * 0.18);
                    // Outer chartreuse-gold petals
                    for (let p = 0; p < 8; p++) {
                        ctx.rotate((Math.PI * 2) / 8);
                        drawShadedLeaf(ctx, br * 1.15, br * 0.34,
                            `rgba(${mix(125, 165, witherP)},${mix(152, 110, witherP)},42,${(0.75 * bScale).toFixed(2)})`,
                            `rgba(248,${mix(238, 185, witherP)},${mix(140, 82, witherP)},${(0.88 * bScale).toFixed(2)})`,
                            null, false);
                    }
                    // Warm luminous golden stamen core
                    const cg = ctx.createRadialGradient(0, 0, 0.5, 0, 0, br * 0.55);
                    cg.addColorStop(0, `rgba(255, 252, 215, ${(0.95 * bScale).toFixed(2)})`);
                    cg.addColorStop(1, `rgba(240, 192, 62, 0)`);
                    ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(0, 0, br * 0.55, 0, 7); ctx.fill();
                    ctx.restore();
                }
            }

            // Shed autumn leaves into the blowing wind stream as the vine withers
            if (witherP > 0.25 && cr.shed < 3 && Math.random() < dt * (0.45 + st.wind.gust * 1.5) && st.leaves.length < 18) {
                cr.shed++;
                const pick = cr.pts[Math.max(1, Math.floor(Math.random() * cr.pts.length))];
                st.leaves.push(makeLeaf(pick[0], pick[1], 1));
            }
        }

        // 3. 3D tumbling veined leaves blowing gently across the forest floor
        for (let i = st.leaves.length - 1; i >= 0; i--) {
            const lf = st.leaves[i];
            lf.x += (lf.vx + windForce * (0.85 + lf.z * 0.65)) * dt;
            lf.y += (lf.vy + Math.sin(t * 0.0014 + lf.ph) * 12 - st.wind.gust * 7) * dt;
            lf.rot += (lf.vrot + st.wind.gust * 1.2) * dt;
            lf.flip += (lf.vflip + st.wind.gust * 1.8) * dt;
            if (lf.x > W + 30 || lf.y > H + 30) {
                if (st.leaves.length > 10) { st.leaves.splice(i, 1); continue; }
                lf.x = rnd(-24, W * 0.35); lf.y = rnd(-24, H * 0.65); lf.autumn = Math.random() < 0.22 ? 1 : 0;
            }
            const cosF = Math.cos(lf.flip);
            const scaleY = (cosF >= 0 ? 1 : -1) * Math.max(0.18, Math.abs(cosF));
            const topSide = cosF >= 0;
            const cDark = lf.autumn ? 'rgba(138, 76, 28, 0.68)' : 'rgba(42, 108, 48, 0.62)';
            const cLit  = lf.autumn ? (topSide ? 'rgba(228, 162, 62, 0.78)' : 'rgba(166, 98, 40, 0.66)')
                                    : (topSide ? 'rgba(138, 214, 104, 0.72)' : 'rgba(66, 146, 74, 0.62)');
            const vein = lf.autumn ? 'rgba(255, 224, 145, 0.36)' : 'rgba(210, 248, 165, 0.34)';
            ctx.save(); ctx.translate(lf.x + lf.z * 11, lf.y + lf.z * 15); ctx.rotate(lf.rot); ctx.scale(1, scaleY);
            drawShadedLeaf(ctx, lf.sz, lf.sz * 0.42, cDark, cLit, null, true); ctx.restore();
            ctx.save(); ctx.translate(lf.x, lf.y); ctx.rotate(lf.rot); ctx.scale(1, scaleY);
            drawShadedLeaf(ctx, lf.sz, lf.sz * 0.44, cDark, cLit, vein, false); ctx.restore();
        }
        // Upgraded storybook-fantasy butterflies: 4-wing Bézier anatomy, 3 color morphs, floating ground shadows, flutter-glide rhythm, cursor scatter & pollen dust
        const MORPHS = [
            { inner: '#ffe07d', outer: '#e87a24', rim: 'rgba(38,20,10,0.82)', dot: 'rgba(255,248,220,0.9)', glow: [255, 200, 90] },  // Monarch Gold
            { inner: '#8ef5ff', outer: '#2a78e8', rim: 'rgba(14,22,48,0.82)', dot: 'rgba(230,252,255,0.92)', glow: [110, 225, 255] }, // Morpho Azure
            { inner: '#f4ffb0', outer: '#43b864', rim: 'rgba(16,38,22,0.8)',  dot: 'rgba(255,252,215,0.88)', glow: [155, 240, 120] }  // Emerald Swallowtail
        ];
        const drawWingPair = (c, open, sz, pal, shadow) => {
            const sx = (0.18 + 0.82 * open) * sz;
            for (const dir of [-1, 1]) {
                c.save();
                c.scale(dir * sx, sz);
                // Swept upper forewing
                c.beginPath();
                c.moveTo(0, -1);
                c.bezierCurveTo(5, -11, 14, -10, 13, -1.5);
                c.bezierCurveTo(12, 2.5, 5, 3, 0, 1.5);
                c.closePath();
                // Rounded lower hindwing
                c.moveTo(0, 1);
                c.bezierCurveTo(7, 1.5, 11, 7.5, 6.5, 10.5);
                c.bezierCurveTo(3, 12, 0.5, 7, 0, 3);
                c.closePath();
                if (shadow) {
                    c.fillStyle = 'rgba(6, 12, 8, 0.24)';
                    c.fill();
                } else {
                    const g = c.createRadialGradient(3, -1, 1, 7, 0, 13);
                    g.addColorStop(0, pal.inner);
                    g.addColorStop(0.75, pal.outer);
                    g.addColorStop(1, pal.rim);
                    c.fillStyle = g;
                    c.fill();
                    c.strokeStyle = pal.rim;
                    c.lineWidth = 0.85;
                    c.stroke();
                    // Tiny luminous wingtip spots
                    c.fillStyle = pal.dot;
                    c.beginPath(); c.arc(9.5, -5.2, 1.05, 0, 7); c.arc(7.5, 6.5, 0.85, 0, 7); c.fill();
                }
                c.restore();
            }
        };

        // Fading golden pollen dust left behind by wingbeats
        for (let i = st.pollen.length - 1; i >= 0; i--) {
            const p = st.pollen[i];
            p.life += dt / 1.1; p.x += p.vx * dt; p.y += p.vy * dt;
            if (p.life >= 1) { st.pollen.splice(i, 1); continue; }
            ctx.fillStyle = rgba(p.col, (1 - p.life) * 0.55);
            ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1 - p.life * 0.5), 0, 7); ctx.fill();
        }

        for (const b of st.flies) {
            const pal = MORPHS[b.morph % MORPHS.length];
            const dx = b.x - mouse.x, dy = b.y - mouse.y, dist = Math.hypot(dx, dy);
            const startled = dist < 95 && dist > 1;
            if (startled) {
                b.perch = null;
                b.restCd = rnd(4, 9);
                const away = Math.atan2(dy, dx);
                b.a += Math.sin(away - b.a) * dt * 7;
                b.panic = Math.min(1, b.panic + dt * 4);
                if (Math.random() < dt * 10 && st.pollen.length < 28) {
                    st.pollen.push({ x: b.x, y: b.y, vx: rnd(-12, 12), vy: rnd(-8, 12), r: rnd(1.2, 2.2), life: 0, col: pal.glow });
                }
            } else {
                b.panic = Math.max(0, b.panic - dt * 1.4);
            }

            let open = 0.7;
            if (b.perch) {
                // Resting peacefully on a painted forest blossom or blooming vine tip!
                b.perch.t -= dt;
                b.x += (b.perch.x - b.x) * Math.min(1, dt * 5);
                b.y += (b.perch.y - b.y) * Math.min(1, dt * 5);
                b.z += (0.07 - b.z) * Math.min(1, dt * 4);
                b.flap += dt * 1.4; // slow, relaxed resting wing-breathing
                open = 0.22 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(b.flap), 2);
                if (b.perch.t <= 0 || st.wind.gust > 0.9) {
                    b.perch = null;
                    b.restCd = rnd(7, 15);
                    b.a = rnd(0, 6.3);
                }
            } else {
                b.restCd = Math.max(0, (b.restCd || 0) - dt);
                // Look for an open blossom perch when ready for a break
                if (b.restCd <= 0 && b.panic < 0.1 && perches.length) {
                    const near = perches.find(p => Math.hypot(p.x - b.x, p.y - b.y) < 110);
                    if (near) {
                        const d2 = Math.hypot(near.x - b.x, near.y - b.y);
                        const toP = Math.atan2(near.y - b.y, near.x - b.x);
                        b.a += Math.sin(toP - b.a) * dt * 4.5;
                        if (d2 < 14) b.perch = { x: near.x, y: near.y, t: rnd(3.5, 7.5) };
                    }
                }
                // Normal flutter-and-glide flight (same natural speed when flying!)
                b.glide -= dt;
                if (b.glide < -0.65) b.glide = rnd(0.8, 2.1);
                const gliding = b.glide < 0 && b.panic < 0.2;
                const flapRate = gliding ? 2.5 : (14 + b.panic * 14);
                b.flap += dt * flapRate;
                open = gliding ? (0.78 + 0.16 * Math.sin(b.flap)) : (0.15 + 0.85 * Math.abs(Math.sin(b.flap)));
                b.z = Math.max(0.28, Math.min(1, b.z + ((gliding ? -0.16 : 0.22 * Math.sin(b.flap * 2)) + b.panic * 0.35) * dt));
                const curSp = (b.baseSp * (gliding ? 0.72 : 1) + b.panic * 68);
                b.a += Math.sin(t * 0.0008 + b.baseSp) * dt * (gliding ? 0.8 : 2.1);
                b.x += Math.cos(b.a) * curSp * dt + (windForce - 10) * 0.18 * dt;
                b.y += Math.sin(b.a) * curSp * dt * 0.75 - (gliding ? -3 : 4) * dt;
                if (b.x < -28) b.x = W + 28; if (b.x > W + 28) b.x = -28;
                if (b.y < -28) b.y = H + 28; if (b.y > H + 28) b.y = -28;
                if (!gliding && Math.random() < dt * 1.4 && st.pollen.length < 28) {
                    st.pollen.push({ x: b.x, y: b.y, vx: rnd(-6, 6), vy: rnd(2, 10), r: rnd(1, 1.8), life: 0, col: pal.glow });
                }
            }

            const drawSz = b.sz * (0.85 + b.z * 0.32);
            const rot = b.a + Math.PI / 2;
            // 1. Soft floating ground shadow on the forest floor
            ctx.save();
            ctx.translate(b.x + b.z * 14, b.y + b.z * 18);
            ctx.rotate(rot);
            drawWingPair(ctx, open, drawSz * 0.92, pal, true);
            ctx.restore();

            // 2. Detailed 4-wing butterfly + body + curved antennae
            ctx.save();
            ctx.translate(b.x, b.y);
            ctx.rotate(rot);
            drawWingPair(ctx, open, drawSz, pal, false);
            ctx.fillStyle = 'rgba(28, 20, 14, 0.88)';
            ctx.beginPath(); ctx.ellipse(0, 0.5, 1.3 * drawSz, 5.2 * drawSz, 0, 0, 7); ctx.fill();
            ctx.strokeStyle = 'rgba(35, 25, 18, 0.75)';
            ctx.lineWidth = 0.7;
            ctx.beginPath();
            ctx.moveTo(-0.4 * drawSz, -4 * drawSz); ctx.quadraticCurveTo(-2.5 * drawSz, -8 * drawSz, -3.5 * drawSz, -8.5 * drawSz);
            ctx.moveTo(0.4 * drawSz, -4 * drawSz);  ctx.quadraticCurveTo(2.5 * drawSz, -8 * drawSz, 3.5 * drawSz, -8.5 * drawSz);
            ctx.stroke();
            ctx.restore();
        }
        ctx.restore();
    }
    const ACTORS = { sanctum, plains, island, swamp, mountain, forest };

    function frame(t) {
        raf = 0;
        const g = game();
        const on = ctx && g && !g.classList.contains('hidden') && g.classList.contains('open-board') && !document.hidden && !reduced() && !isAuto();
        if (!on) { lastDraw = 0; timer = setTimeout(() => { timer = 0; wake(); }, 600); return; }
        if (t - lastDraw < 30) { raf = requestAnimationFrame(frame); return; }
        const dt = lastDraw ? Math.min(0.08, (t - lastDraw) / 1000) : 0.03;
        lastDraw = t;
        layout();
        const mat = g.dataset.mat || 'sanctum';
        if (st.mat !== mat || !st.clouds) seed(mat);
        flare = Math.max(0, flare - dt * 1.6);
        ctx.clearRect(0, 0, W, H);
        const tint = TINT[mat] || TINT.sanctum;
        lanterns(t, tint, mat);
        if (mat === 'sanctum') { runes(t, tint); circles(t, tint); } // only the Sanctum picture has runes and gold circles to light up
        (ACTORS[mat] || sanctum)(t, dt, tint, performance.now());
        raf = requestAnimationFrame(frame);
    }
    function wake() { if (!raf && !timer && ctx) raf = requestAnimationFrame(frame); }

    window.sanctumSeal = function (x, y, power = 1) {
        if (reduced() || isAuto()) return;
        st.seals.push({ x, y, size: 150 * power * Math.max(0.75, S), rot: Math.random() * 6.28, life: 0, dur: 1.35, alpha: 0.72 });
        if (st.seals.length > 8) st.seals.shift();
        wake();
    };
    window.sanctumAwaken = function (origins) {
        if (reduced() || isAuto()) return;
        layout();
        st.awaken = 1.8; st.astroVel = Math.min(3.8, st.astroVel + 2.8); flare = 1.5;
        const cx = CIRCLES[0] ? ix(CIRCLES[0][0]) : W * 0.5, cy = CIRCLES[0] ? iy(CIRCLES[0][1]) : H * 0.5;
        st.seals.push({ x: cx, y: cy, size: Math.min(W, H) * 0.64, rot: 0, life: 0, dur: 2.4, alpha: 0.88 });
        for (let k = 0; k < 4; k++) {
            st.arcs.push({ x: cx, y: cy, size: Math.min(W, H) * 0.56, rot: k * (Math.PI / 2), spin: 2.4, life: 0, dur: 1.6, alpha: 0.85 });
        }
        const pts4 = Array.isArray(origins) && origins.length ? origins : LANTERNS.map(([x, y]) => ({ x: ix(x), y: iy(y) }));
        pts4.forEach(pt => st.beams.push({ x1: pt.x, y1: pt.y, x2: cx, y2: cy, life: 0, dur: 1.25 }));
        wake();
    };

    // hits, healing, spell casts, turns and victories flare the Sanctum astrolabe, lanterns and runes
    const basePulse = window.arenaMatPulse;
    window.arenaMatPulse = function (kind) {
        flare = Math.min(1.4, flare + (kind === 'hit' || kind === 'win' ? 1.1 : 0.6));
        const curMat = game()?.dataset.mat || 'sanctum';
        if (curMat === 'forest' && !reduced() && !isAuto()) {
            if (kind === 'hit' || kind === 'turn') st.wind.gust = Math.min(1.8, (st.wind.gust || 0) + (kind === 'hit' ? 1.25 : 0.55));
            if (kind === 'heal') st.creepers.forEach(cr => { if (cr.age < cr.growDur) cr.age = Math.min(cr.growDur, cr.age + 2.5); });
        }
        if (curMat === 'sanctum' && !reduced() && !isAuto()) {
            layout();
            const cx = CIRCLES[0] ? ix(CIRCLES[0][0]) : W * 0.5, cy = CIRCLES[0] ? iy(CIRCLES[0][1]) : H * 0.5;
            if (kind === 'cast') {
                st.astroVel = Math.min(2.6, st.astroVel + 1.15);
                st.seals.push({ x: cx, y: cy, size: 220 * S, rot: st.astroAng, life: 0, dur: 1.15, alpha: 0.55 });
            } else if (kind === 'hit') {
                st.astroVel = -1.6;
                st.arcs.push({ x: cx, y: cy, size: 320 * S, rot: Math.random() * 6.28, spin: 1.4, life: 0, dur: 0.9, alpha: 0.72 });
            } else if (kind === 'heal') {
                st.astroVel = Math.min(2.0, st.astroVel + 0.85);
            } else if (kind === 'turn') {
                st.astroVel = Math.min(2.2, st.astroVel + 0.95);
                st.arcs.push({ x: cx, y: cy, size: 380 * S, rot: st.astroAng, spin: 3.1, life: 0, dur: 1.1, alpha: 0.6 });
            } else if (kind === 'win') {
                window.sanctumAwaken();
            }
            if (st.seals.length > 8) st.seals.shift();
            if (st.arcs.length > 10) st.arcs.shift();
        }
        wake();
        if (basePulse) return basePulse.apply(this, arguments);
    };
    document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
    const baseWake = window._arenaWakeMotes;
    window._arenaWakeMotes = function () { if (baseWake) baseWake.apply(this, arguments); wake(); };
    wake();
})();
