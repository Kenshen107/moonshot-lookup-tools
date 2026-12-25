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
        forest:   { flame: [242, 204, 112], core: [255, 246, 205], rune: [176, 212, 124], sweep: [232, 210, 134] }
    };
    const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${Math.max(0, Math.min(1, a))})`;

    let W = 0, H = 0, S = 1, OX = 0, OY = 0, raf = 0, timer = 0, lastDraw = 0, flare = 0;
    const mouse = { x: -9999, y: -9999 };
    document.addEventListener('pointermove', e => { mouse.x = e.clientX; mouse.y = e.clientY; }, { passive: true });
    const st = { mat: '', birds: [], nextBird: 0, fish: [], jelly: null, wisps: [], bubbles: [], ash: [], cracks: [], fireballs: [], nextFire: 0,
                 leaves: [], nextLeaf: 0, wind: { cur: 8, gust: 0, nextGust: 0 }, blossomBoost: 0, sunMotes: [], gobo: [], cornerBugs: [], flies: [], pollen: [],
                 plainsBoost: 0, tideBoost: 0, cryptBoost: 0, magmaBoost: 0,
                 feathers: [], nextFeather: 0, dove: null, nextDove: 0,
                 stars: [], tideRipples: [], tapRipples: [], koi: [], mist: [], cinders: [], sparks: [], nextSpark: 0,
                 glyphs: [], dust: [], clouds: [],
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

    // Painterly Whispering Wildwood (Forest) 2x2 sprite sheets (zero vector foliage/moths)
    const FART = { fauna: new Image(), canopy: new Image(), faunaOk: false, canopyOk: false };
    FART.fauna.onload = () => { if (FART.fauna.naturalWidth) FART.faunaOk = true; };
    FART.canopy.onload = () => { if (FART.canopy.naturalWidth) FART.canopyOk = true; };

    // Painterly Radiant Citadel (Plains) 2x2 sprite sheet
    const PART = { fx: new Image(), ok: false };
    PART.fx.onload = () => { if (PART.fx.naturalWidth) PART.ok = true; };

    // Painterly Astral Tidepool (Island), Shadowed Crypt (Swamp), Volcanic Caldera (Mountain) 2x2 sheets
    const IART = { fx: new Image(), ok: false };
    IART.fx.onload = () => { if (IART.fx.naturalWidth) IART.ok = true; };

    const SWART = { fx: new Image(), ok: false };
    SWART.fx.onload = () => { if (SWART.fx.naturalWidth) SWART.ok = true; };

    const MART = { fx: new Image(), ok: false };
    MART.fx.onload = () => { if (MART.fx.naturalWidth) MART.ok = true; };

    // The sprite sheets are fetched only for the mat that is on the table (2026-12-21: all six were fetched at page load, about 5.7 MB, even on the home screen)
    const MAT_SHEETS = {
        sanctum: [[SART.mech, 'spellslinger/art/mats/sanctum/parts-mech.webp'], [SART.vfx, 'spellslinger/art/mats/sanctum/parts-vfx.webp']],
        forest: [[FART.fauna, 'spellslinger/art/mats/forest/sprites-fauna-leaves.webp'], [FART.canopy, 'spellslinger/art/mats/forest/overlays-canopy-fx.webp']],
        plains: [[PART.fx, 'spellslinger/art/mats/plains/sprites-radiance-fx.webp']],
        island: [[IART.fx, 'spellslinger/art/mats/island/sprites-tide-fx.webp']],
        swamp: [[SWART.fx, 'spellslinger/art/mats/swamp/sprites-crypt-fx.webp']],
        mountain: [[MART.fx, 'spellslinger/art/mats/mountain/sprites-caldera-fx.webp']]
    };
    function loadMatSheets(mat) { (MAT_SHEETS[mat] || []).forEach(([img, src]) => { if (!img.src) img.src = src; }); }

    // A sprite sheet with a colour filter (brightness for shadows, hue-rotate / saturate for tints) applied ONCE and kept.
    // Setting ctx.filter on every draw made the browser re-run the filter for every sprite on every frame (2026-12-20: forest 18 fps,
    // island 24 fps in the measurements); these filters are per-pixel colour changes, so filtering the whole sheet once looks the same.
    // Same size as the original, so every source rectangle stays valid. A browser without ctx.filter just gets an unfiltered copy.
    const FILTERED = new Map();
    function filtered(img, f) {
        let m = FILTERED.get(img);
        if (!m) FILTERED.set(img, m = new Map());
        let c = m.get(f);
        if (!c) {
            c = document.createElement('canvas');
            c.width = img.naturalWidth; c.height = img.naturalHeight;
            const x = c.getContext('2d');
            if (x) { x.filter = f; x.drawImage(img, 0, 0); }
            m.set(f, c);
        }
        return c;
    }
    function drawCell(img, col, row, cx, cy, size, rot, alpha, filterStr) {
        if (!img || !img.naturalWidth) return;
        const cw = img.naturalWidth / 2, ch = img.naturalHeight / 2;
        const src = filterStr ? filtered(img, filterStr) : img;
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        ctx.translate(cx, cy);
        if (rot) ctx.rotate(rot);
        ctx.drawImage(src, col * cw, row * ch, cw, ch, -size / 2, -size / 2, size, size);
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
        loadMatSheets(mat);
        st.birds = []; st.fish = []; st.wisps = []; st.bubbles = []; st.ash = []; st.cracks = []; st.fireballs = [];
        st.leaves = []; st.flies = []; st.glyphs = []; st.dust = []; st.clouds = []; st.jelly = null;
        st.sunMotes = []; st.gobo = []; st.cornerBugs = []; st.pollen = [];
        st.feathers = []; st.dove = null; st.stars = []; st.tideRipples = []; st.tapRipples = []; st.koi = []; st.mist = []; st.cinders = []; st.sparks = [];
        st.plainsBoost = 0; st.tideBoost = 0; st.cryptBoost = 0; st.magmaBoost = 0;
        const now = performance.now();
        st.nextBird = now + rnd(4000, 9000); st.nextFire = now + rnd(5000, 9000);
        if (mat === 'plains') {
            for (let i = 0; i < 4; i++) st.clouds.push({ x: rnd(0.2, 0.9) * W, y: rnd(0.15, 0.85) * H, r: rnd(170, 290), v: rnd(4, 8) });
            // 6 soft sunlit dust motes biased near the corner Sun Prisms & perimeter
            for (let i = 0; i < 6; i++) {
                const c = [[0.14, 0.16], [0.86, 0.16], [0.14, 0.84], [0.86, 0.84]][i % 4];
                st.sunMotes.push({
                    x: (c[0] + rnd(-0.10, 0.10)) * W, y: (c[1] + rnd(-0.10, 0.10)) * H,
                    r: rnd(2.2, 4.6), ph: rnd(0, 6.3), life: rnd(0, 1), dur: rnd(6, 10)
                });
            }
            st.nextFeather = now + rnd(800, 2200);
            st.nextDove = now + rnd(3500, 9000);
        }
        if (mat === 'island') {
            // Starlight twinkle anchors strictly along the painted top/bottom/side starry margins (1376x768 coords)
            const starSpots = [
                [565, 28], [640, 22], [735, 30], [815, 24],
                [560, 742], [655, 746], [742, 740], [820, 744],
                [26, 330], [34, 425], [24, 480],
                [1346, 322], [1340, 405], [1350, 475]
            ];
            starSpots.forEach(([x, y], i) => st.stars.push({ x, y, ph: i * 1.17 + rnd(0, 1.5), sz: rnd(14, 24) }));
            // Slow perimeter tide ripples inside the 4 corner pools
            const pools = [[84, 92], [1292, 92], [84, 676], [1292, 676]];
            for (let i = 0; i < 4; i++) st.tideRipples.push({ x: pools[i][0], y: pools[i][1], life: i * 0.25, dur: rnd(5.5, 8.0), maxR: rnd(48, 72) });
            // 2 staggered translucent painted Spirit Koi gliding along outer perimeter arcs
            st.koi.push({
                state: 'swim', t: 0.15, dur: rnd(9, 13), timer: 0, sz: rnd(44, 54), ph: rnd(0, 6.28),
                sx: -45, sy: H * 0.22, cx: W * 0.14, cy: H * 0.48, tx: -45, ty: H * 0.78
            });
            st.koi.push({
                state: 'rest', t: 0, dur: rnd(10, 14), timer: rnd(8, 15), sz: rnd(40, 50), ph: rnd(0, 6.28),
                sx: W + 45, sy: H * 0.76, cx: W * 0.86, cy: H * 0.48, tx: W + 45, ty: H * 0.20
            });
            // 1 ethereal painted Astral Moon-Jellyfish drifting peacefully in an outer corner
            st.jelly = {
                state: 'drift', x: W * 0.88, y: H * 0.78, vx: -rnd(4, 7), vy: -rnd(5, 9),
                ph: rnd(0, 6.28), sz: rnd(46, 56), timer: rnd(12, 18)
            };
        }
        if (mat === 'swamp') {
            // 6 slow creeping crypt mist clouds hugging the outer walls & sarcophagi (quiet center)
            const wallZones = [
                [280, 56], [688, 48], [1100, 56],
                [280, 712], [688, 720], [1100, 712]
            ];
            wallZones.forEach(([x, y], i) => st.mist.push({
                x: x + rnd(-45, 45), y: y + rnd(-18, 18), r: rnd(115, 165),
                vx: rnd(3, 6.5) * (i % 2 ? 1 : -1), ph: rnd(0, 6.3), hue: i >= 3 ? (i % 2) : (x > 688 ? 1 : 0)
            }));
            // 6 tiny rising embers tethered around the 4 painted corner braziers (violet left, emerald right)
            const br = [[86, 86, 0], [86, 686, 0], [1290, 86, 1], [1290, 686, 1]];
            for (let i = 0; i < 6; i++) {
                const b = br[i % 4];
                st.dust.push({ ox: b[0], oy: b[1], x: b[0] + rnd(-18, 18), y: b[1] + rnd(-30, 8), vy: rnd(7, 14), ph: rnd(0, 6.3), r: rnd(1.5, 2.8), hue: b[2], life: rnd(0, 1) });
            }
            // 2 serene perimeter-patrolling Will-o'-Wisps (1 violet on left crypt wall, 1 emerald on right crypt wall)
            st.wisps.push({
                hue: 0, state: 'hover', timer: rnd(9, 16), ph: rnd(0, 6.3), tr: [],
                x: ix(96), y: iy(210), tx: ix(96), ty: iy(210), sx: ix(96), sy: iy(210),
                pts: [[96, 170], [92, 384], [96, 580], [260, 78], [260, 690]], idx: 0, tFly: 0, dFly: 5
            });
            st.wisps.push({
                hue: 1, state: 'offscreen', timer: rnd(5, 11), ph: rnd(0, 6.3), tr: [],
                x: ix(1280), y: iy(540), tx: ix(1280), ty: iy(540), sx: ix(1280), sy: iy(540),
                pts: [[1280, 170], [1284, 384], [1280, 580], [1115, 78], [1115, 690]], idx: 2, tFly: 0, dFly: 5.5
            });
        }
        if (mat === 'mountain') {
            // 6 slow rising warm volcanic smoke/heat-haze clouds along left & right obsidian cliffs
            for (let i = 0; i < 6; i++) {
                const right = i % 2;
                st.mist.push({
                    x: right ? rnd(1210, 1340) : rnd(36, 166),
                    y: rnd(110, 660), r: rnd(95, 145), vy: rnd(6, 12), ph: rnd(0, 6.3), right
                });
            }
            // 8 slow rising perimeter-biased painted glowing obsidian volcanic cinders
            for (let i = 0; i < 8; i++) {
                const edgeX = i < 4 ? rnd(0.03, 0.20) : rnd(0.80, 0.97);
                st.cinders.push({
                    x: edgeX * W, y: rnd(0.08, 0.95) * H,
                    vy: rnd(11, 21), vx: rnd(-5, 5), ph: rnd(0, 6.3), r: rnd(2.0, 3.6),
                    rot: rnd(0, 6.28), vrot: rnd(-0.6, 0.6), flip: rnd(0, 6.28), vflip: rnd(1.0, 1.8), sz: rnd(15, 24)
                });
            }
            st.nextSpark = now + rnd(6000, 12000);
        }
        if (mat === 'forest') {
            st.pollen = []; st.leaves = []; st.sunMotes = []; st.gobo = []; st.cornerBugs = []; st.flies = [];
            st.blossomBoost = 0;
            st.wind = { cur: 8, gust: 0, nextGust: now + rnd(9000, 18000) };
            st.nextLeaf = now + rnd(3500, 8000);
            for (let i = 0; i < 5; i++) st.sunMotes.push({
                x: rnd(0.45, 0.94) * W, y: rnd(0.05, 0.55) * H,
                r: rnd(2.4, 4.8), ph: rnd(0, 6.3), life: rnd(0, 1), dur: rnd(7, 11)
            });
            for (let i = 0; i < 4; i++) st.gobo.push({
                x: rnd(660, 1080), y: rnd(30, 290), r: rnd(120, 210), sp: rnd(4, 7.5), ph: rnd(0, 6.3)
            });
            const nestCenters = [[80, 78], [1305, 100], [72, 622], [1268, 678]];
            for (let i = 0; i < 6; i++) {
                const c = nestCenters[i % 4];
                st.cornerBugs.push({ cx: c[0], cy: c[1], ang: rnd(0, 6.3), rad: rnd(16, 40), sp: rnd(0.18, 0.36) * (i % 2 ? 1 : -1), ph: rnd(0, 6.3) });
            }
            const startFlower = FOREST_FLOWERS[Math.floor(Math.random() * 4)];
            st.flies.push({
                state: 'perched', flowerIdx: FOREST_FLOWERS.indexOf(startFlower),
                x: ix(startFlower[0]), y: iy(startFlower[1]), a: rnd(-0.6, 0.6),
                z: 0.06, flap: rnd(0, 6.3), timer: rnd(11, 18), perchesLeft: 1,
                sz: rnd(0.88, 1.04), tx: 0, ty: 0, sx: 0, sy: 0, cx: 0, cy: 0, tFly: 0, dFly: 4
            });
            st.flies.push({
                state: 'offscreen', flowerIdx: -1,
                x: -60, y: H * 0.3, a: 0,
                z: 0.5, flap: rnd(0, 6.3), timer: rnd(10, 19), perchesLeft: 2,
                sz: rnd(0.84, 0.98), tx: 0, ty: 0, sx: 0, sy: 0, cx: 0, cy: 0, tFly: 0, dFly: 4.5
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
    // Exact base.jpg coordinates (1376x768 reference) for Plains, Island, Swamp, Mountain
    const PLAINS_PRISMS = [[92, 82], [1284, 82], [92, 686], [1284, 686]];
    const ISLAND_POOLS = [[84, 92], [1292, 92], [84, 676], [1292, 676]];
    const ISLAND_RUNES = [[430, 82], [946, 82], [430, 686], [946, 686], [128, 384], [1248, 384]];
    const SWAMP_BRAZIERS = [[92, 84, 0], [92, 684, 0], [1284, 84, 1], [1284, 684, 1]]; // 0=violet left, 1=emerald right
    const MOUNTAIN_CAULDRONS = [[102, 102], [1274, 102], [102, 666], [1274, 666]];
    const MOUNTAIN_MAGMA = [[305, 58], [480, 72], [896, 72], [1070, 58], [305, 710], [480, 696], [896, 696], [1070, 710], [92, 300], [92, 468], [1284, 300], [1284, 468]];

    function spawnPlainsFeather() {
        const fromLeft = Math.random() < 0.5;
        return {
            x: fromLeft ? rnd(0.05, 0.35) * W : rnd(0.65, 0.95) * W,
            y: -26,
            vx: (fromLeft ? 1 : -1) * rnd(7, 15),
            vy: rnd(11, 18),
            rot: rnd(-0.4, 0.4),
            vrot: rnd(-0.35, 0.35),
            flip: rnd(0, 6.28),
            vflip: rnd(0.9, 1.5),
            sz: rnd(26, 36),
            ph: rnd(0, 6.28),
            age: 0,
            maxAge: rnd(18, 26)
        };
    }

    function plains(t, dt, tint, now) {
        const wide = !(tallMq && tallMq.matches);
        st.plainsBoost = Math.max(0, (st.plainsBoost || 0) - dt * 0.55);

        // LAYER A: Soft cathedral cloud-shadow gobo + gentle corner Sun Prism rays
        ctx.save();
        ctx.globalCompositeOperation = 'multiply';
        for (const c of st.clouds) {
            c.x += c.v * dt; if (c.x - c.r > W + 80) { c.x = -c.r - 80; c.y = rnd(0.12, 0.88) * H; }
            const g = ctx.createRadialGradient(c.x, c.y, c.r * 0.12, c.x, c.y, c.r);
            g.addColorStop(0, 'rgba(18, 16, 22, 0.036)');
            g.addColorStop(1, 'rgba(18, 16, 22, 0)');
            ctx.fillStyle = g;
            ctx.save(); ctx.translate(c.x, c.y); ctx.scale(1.6, 0.72); ctx.translate(-c.x, -c.y);
            ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, 6.29); ctx.fill(); ctx.restore();
        }
        ctx.restore();

        const prisms = wide ? PLAINS_PRISMS : LANTERNS;
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        prisms.forEach(([px0, py0], i) => {
            const ax = ix(px0), ay = iy(py0);
            const dx = (W * 0.5 - ax), dy = (H * 0.5 - ay);
            const ang = Math.atan2(dy, dx) + Math.sin(t * 0.00025 + i * 1.4) * 0.04;
            const len = 360 * S;
            const ex = ax + Math.cos(ang) * len, ey = ay + Math.sin(ang) * len;
            const nx = -Math.sin(ang), ny = Math.cos(ang);
            const breath = 0.5 + 0.5 * Math.sin(t * 0.00042 + i * 1.6);
            const peakA = 0.028 + 0.018 * breath + st.plainsBoost * 0.025;
            const rg = ctx.createLinearGradient(ax, ay, ex, ey);
            rg.addColorStop(0, `rgba(255,248,218,${peakA})`);
            rg.addColorStop(0.55, `rgba(232,196,104,${peakA * 0.42})`);
            rg.addColorStop(1, 'rgba(232,196,104,0)');
            ctx.fillStyle = rg;
            ctx.beginPath();
            ctx.moveTo(ax + nx * 24 * S, ay + ny * 24 * S);
            ctx.lineTo(ax - nx * 24 * S, ay - ny * 24 * S);
            ctx.lineTo(ex - nx * 92 * S, ey - ny * 92 * S);
            ctx.lineTo(ex + nx * 92 * S, ey + ny * 92 * S);
            ctx.closePath(); ctx.fill();
        });

        // LAYER B: Painted 4 Corner Sun Prisms (slow rotating sunburst flare + breathing cathedral halo)
        prisms.forEach(([px0, py0], i) => {
            const cx = ix(px0), cy = iy(py0);
            const breath = 0.5 + 0.5 * Math.sin(t * 0.0006 + i * 1.5);
            const boost = st.plainsBoost * 0.22 + flare * 0.10;
            if (PART.ok) {
                // Soft golden cathedral halo cell (1,1)
                drawCell(PART.fx, 1, 1, cx, cy, (148 + 18 * breath) * S, 0, 0.24 + 0.12 * breath + boost);
                // Slowly rotating sunburst prism flare cell (0,1)
                drawCell(PART.fx, 0, 1, cx, cy, (112 + 14 * breath) * S, t * 0.000025 * (i % 2 ? -1 : 1) + i, 0.28 + 0.14 * breath + boost);
            } else {
                const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, 85 * S);
                g.addColorStop(0, `rgba(255,248,215,${0.25 + boost})`);
                g.addColorStop(1, 'rgba(232,196,104,0)');
                ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, 85 * S, 0, 6.29); ctx.fill();
            }
        });
        ctx.restore();

        // Ultra-subtle golden shimmer sweeping along the engraved center sunburst ring
        if (CIRCLES.length) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.lineCap = 'round';
            const [c0x, c0y, r0] = CIRCLES[0];
            const ang = t * 0.00018, cx = ix(c0x), cy = iy(c0y), rad = r0 * S;
            for (let s = 0; s < 5; s++) {
                ctx.strokeStyle = rgba(tint.core, (0.06 - s * 0.01) * (0.8 + st.plainsBoost));
                ctx.lineWidth = (2.2 - s * 0.3) * S;
                ctx.beginPath(); ctx.arc(cx, cy, rad, ang - s * 0.11, ang - (s + 1) * 0.11); ctx.stroke();
            }
            ctx.restore();
        }

        // LAYER C: 6 soft sunlit dust motes (smooth radial gradient, zero bullseyes)
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (const m of st.sunMotes) {
            m.life += dt / m.dur;
            m.x += Math.sin(t * 0.0006 + m.ph) * 4 * dt;
            m.y -= (2.5 + Math.cos(t * 0.0005 + m.ph) * 1.8) * dt;
            if (m.life >= 1) {
                const c = [[0.14, 0.16], [0.86, 0.16], [0.14, 0.84], [0.86, 0.84]][Math.floor(Math.random() * 4)];
                m.x = (c[0] + rnd(-0.10, 0.10)) * W; m.y = (c[1] + rnd(-0.10, 0.10)) * H; m.life = 0; m.dur = rnd(6, 10);
            }
            const a = Math.sin(m.life * Math.PI) * (0.24 + st.plainsBoost * 0.18);
            const r = m.r * S;
            const mg = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, r);
            mg.addColorStop(0, `rgba(255,250,224,${a})`);
            mg.addColorStop(0.5, `rgba(236,204,120,${a * 0.35})`);
            mg.addColorStop(1, 'rgba(236,204,120,0)');
            ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(m.x, m.y, r, 0, 6.29); ctx.fill();
        }
        ctx.restore();

        // LAYER D: Rare painted celestial feather & soaring ivory dove
        if (now > (st.nextFeather || 0) && st.feathers.length < 2) {
            st.feathers.push(spawnPlainsFeather());
            st.nextFeather = now + rnd(10000, 17000);
        }
        if (PART.ok && st.feathers.length) {
            const cw = PART.fx.naturalWidth / 2, ch = PART.fx.naturalHeight / 2;
            for (let i = st.feathers.length - 1; i >= 0; i--) {
                const f = st.feathers[i];
                f.age += dt;
                f.x += (f.vx + Math.sin(t * 0.0011 + f.ph) * 14) * dt;
                f.y += f.vy * dt;
                f.rot += f.vrot * dt * 0.4 + Math.cos(t * 0.0011 + f.ph) * 0.18 * dt;
                f.flip += f.vflip * dt;
                if (f.age >= f.maxAge || f.y > H + 42) { st.feathers.splice(i, 1); continue; }
                const nx = Math.abs(f.x / W - 0.5), ny = Math.abs(f.y / H - 0.5);
                const inCenter = nx < 0.30 && ny < 0.30;
                const fadeEdge = Math.min(1, f.age / 1.4, (f.maxAge - f.age) / 1.6);
                const alpha = fadeEdge * (inCenter ? 0.34 : 0.78);
                const sy = 0.35 + 0.65 * Math.abs(Math.cos(f.flip));
                const sz = f.sz * Math.max(0.75, Math.min(1.15, S));
                ctx.save();
                ctx.translate(f.x, f.y);
                ctx.rotate(f.rot);
                ctx.scale(1, sy);
                ctx.globalAlpha = alpha;
                ctx.drawImage(PART.fx, 0, 0, cw, ch, -sz / 2, -sz / 2, sz, sz);
                ctx.restore();
            }
        }

        // Occasional peaceful soaring painted dove gliding along the outer upper perimeter
        if (!st.dove && now > (st.nextDove || 0)) {
            const fromLeft = Math.random() < 0.5;
            st.dove = {
                x: fromLeft ? -48 : W + 48,
                y: rnd(0.08, 0.22) * H,
                vx: (fromLeft ? 1 : -1) * rnd(54, 72),
                vy: rnd(-4, 6),
                ph: rnd(0, 6.28),
                sz: rnd(44, 54)
            };
            st.nextDove = now + rnd(26000, 42000);
        }
        if (st.dove && PART.ok) {
            const d = st.dove;
            d.x += d.vx * dt;
            d.y += (d.vy + Math.sin(t * 0.0014 + d.ph) * 6) * dt;
            d.ph += dt * 3.8;
            if (d.x < -72 || d.x > W + 72) {
                st.dove = null;
            } else {
                const cw = PART.fx.naturalWidth / 2, ch = PART.fx.naturalHeight / 2;
                const sz = d.sz * Math.max(0.78, Math.min(1.15, S));
                const ang = Math.atan2(d.vy, d.vx) + Math.PI / 2;
                const wingSx = 0.78 + 0.22 * Math.sin(d.ph);
                // Soft stone cast shadow offset down-left
                ctx.save();
                ctx.translate(d.x - 16 * S, d.y + 24 * S);
                ctx.rotate(ang);
                ctx.scale(wingSx * 0.9, 0.9);
                ctx.globalAlpha = 0.16;
                ctx.drawImage(filtered(PART.fx, 'brightness(0.06)'), cw, 0, cw, ch, -sz / 2, -sz / 2, sz, sz);
                ctx.restore();
                // Painted ivory-gold soaring dove
                ctx.save();
                ctx.translate(d.x, d.y);
                ctx.rotate(ang);
                ctx.scale(wingSx, 1);
                ctx.globalAlpha = 0.88;
                ctx.drawImage(PART.fx, cw, 0, cw, ch, -sz / 2, -sz / 2, sz, sz);
                ctx.restore();
            }
        }
    }

    function island(t, dt, tint) {
        const wide = !(tallMq && tallMq.matches);
        st.tideBoost = Math.max(0, (st.tideBoost || 0) - dt * 0.55);
        // Hide legacy clashing purple layer-water.png overlay during live Island play (tests assert !ml.hidden only)
        const gEl = game();
        if (gEl && !gEl.classList.contains('island-vfx-live')) gEl.classList.add('island-vfx-live');

        // LAYER A: Painted underwater caustic shimmer & sapphire starlight pools (Quiet Center preserved)
        const pools = wide ? ISLAND_POOLS : LANTERNS;
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        pools.forEach(([px0, py0], i) => {
            const waveX = Math.sin(t * 0.00055 + i * 1.9) * 12 * S;
            const waveY = Math.cos(t * 0.00046 + i * 2.3) * 9 * S;
            const cx = ix(px0) + waveX, cy = iy(py0) + waveY;
            const pulse = 0.5 + 0.5 * Math.sin(t * 0.0005 + i * 1.4);
            if (IART.ok) {
                // Painted underwater caustic web cell (0,1)
                drawCell(IART.fx, 0, 1, cx, cy, (230 + 24 * pulse) * S, Math.sin(t * 0.00025 + i) * 0.18 + i * 1.2, 0.14 + 0.07 * pulse + st.tideBoost * 0.10);
                // Painted astral starlight ripple halo cell (1,1)
                drawCell(IART.fx, 1, 1, ix(px0), iy(py0), (138 + 18 * pulse) * S, t * 0.00003 * (i % 2 ? -1 : 1), 0.16 + 0.09 * pulse + st.tideBoost * 0.14);
            } else {
                const r = (125 + 22 * pulse) * S;
                const g = ctx.createRadialGradient(cx, cy, r * 0.08, cx, cy, r);
                g.addColorStop(0, `rgba(160, 238, 255, ${0.11 + 0.06 * pulse + st.tideBoost * 0.10})`);
                g.addColorStop(0.5, `rgba(56, 178, 226, ${0.055 + 0.03 * pulse})`);
                g.addColorStop(1, 'rgba(56, 178, 226, 0)');
                ctx.fillStyle = g;
                ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.29); ctx.fill();
            }
        });
        ctx.restore();

        // Delicate painted starlight twinkles along top/bottom/side starry margins (wide + portrait)
        const starAnchors = wide ? st.stars : [
            { x: 240, y: 42, ph: 0.4, sz: 22 }, { x: 540, y: 34, ph: 1.9, sz: 26 }, { x: 840, y: 42, ph: 3.1, sz: 22 },
            { x: 240, y: 1878, ph: 2.2, sz: 22 }, { x: 540, y: 1886, ph: 4.0, sz: 26 }, { x: 840, y: 1878, ph: 5.3, sz: 22 }
        ];
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (const s of starAnchors) {
            const tw = Math.pow(0.5 + 0.5 * Math.sin(t * 0.0014 + s.ph), 5);
            if (tw < 0.08) continue;
            const sx = ix(s.x), sy = iy(s.y);
            if (SART.vfxOk) {
                drawCell(SART.vfx, 0, 1, sx, sy, s.sz * S * (0.75 + tw * 0.5), s.ph, 0.20 + 0.55 * tw, 'hue-rotate(165deg) saturate(1.4)');
            } else {
                const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, s.sz * 0.35 * S);
                g.addColorStop(0, `rgba(220,248,255,${0.55 * tw})`);
                g.addColorStop(1, 'rgba(92,214,255,0)');
                ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, s.sz * 0.35 * S, 0, 6.29); ctx.fill();
            }
        }
        ctx.restore();

        // LAYER B: Async slow breathing cyan-sapphire glow on painted rune arches / portrait top-bottom margins
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const archSpots = wide ? ISLAND_RUNES : [[540, 96], [540, 1824]];
        archSpots.forEach(([rx, ry], i) => {
            const breath = 0.5 + 0.5 * Math.sin(t * 0.00058 + i * 1.15);
            const cx = ix(rx), cy = iy(ry), r = (wide ? 82 + 12 * breath : 120 + 18 * breath) * S;
            const a = 0.08 + 0.09 * breath + st.tideBoost * 0.16 + flare * 0.08;
            const rg = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
            rg.addColorStop(0, `rgba(195,248,255,${a})`);
            rg.addColorStop(0.45, `rgba(64,205,248,${a * 0.45})`);
            rg.addColorStop(1, 'rgba(64,205,248,0)');
            ctx.fillStyle = rg;
            ctx.save(); ctx.translate(cx, cy); ctx.scale(wide && i >= 4 ? 0.55 : 1.45, wide && i >= 4 ? 1.35 : 0.52); ctx.translate(-cx, -cy);
            ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.29); ctx.fill();
            ctx.restore();
        });
        ctx.restore();

        // LAYER C & D: Quiet subtle expanding soft sapphire ripples strictly in the 4 corner pools + tap ripples
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const rpPools = wide ? st.tideRipples : st.tideRipples.map((rp, idx) => ({ ...rp, x: LANTERNS[idx % 4][0], y: LANTERNS[idx % 4][1] }));
        for (let idx = 0; idx < st.tideRipples.length; idx++) {
            const rp = st.tideRipples[idx];
            rp.life += dt / rp.dur;
            if (rp.life >= 1) rp.life = 0;
            const anchor = wide ? rp : { x: LANTERNS[idx % 4][0], y: LANTERNS[idx % 4][1] };
            const rad = (10 + rp.life * rp.maxR) * S;
            const a = Math.sin(rp.life * Math.PI) * (0.16 + st.tideBoost * 0.12);
            ctx.strokeStyle = `rgba(165, 238, 255, ${a})`;
            ctx.lineWidth = (1.6 - rp.life * 0.8) * S;
            ctx.beginPath(); ctx.arc(ix(anchor.x), iy(anchor.y), rad, 0, 6.29); ctx.stroke();
        }
        for (let i = st.tapRipples.length - 1; i >= 0; i--) {
            const tr = st.tapRipples[i];
            tr.life += dt / tr.dur;
            if (tr.life >= 1) { st.tapRipples.splice(i, 1); continue; }
            const e = 1 - Math.pow(1 - tr.life, 2);
            const rad = 10 + e * tr.maxR;
            const a = (1 - tr.life) * 0.34;
            ctx.strokeStyle = `rgba(195, 248, 255, ${a})`;
            ctx.lineWidth = (2.0 - tr.life * 1.1);
            ctx.beginPath(); ctx.arc(tr.x, tr.y, rad, 0, 6.29); ctx.stroke();
        }
        ctx.restore();

        // LAYER D: Translucent Painted Spirit Koi & Ethereal Astral Moon-Jellyfish (strictly perimeter-biased!)
        if (IART.ok) {
            const cw = IART.fx.naturalWidth / 2, ch = IART.fx.naturalHeight / 2;
            // 1. Spirit Koi gliding along outer perimeter Bezier arcs with 12-22s offscreen breathers
            for (const k of st.koi) {
                if (k.state === 'rest') {
                    k.timer -= dt;
                    if (k.timer <= 0) {
                        const rightSide = Math.random() < 0.5;
                        const topDown = Math.random() < 0.5;
                        k.sx = rightSide ? W + 45 : -45;
                        k.sy = (topDown ? rnd(0.12, 0.30) : rnd(0.70, 0.88)) * H;
                        k.cx = (rightSide ? rnd(0.84, 0.94) : rnd(0.06, 0.16)) * W;
                        k.cy = rnd(0.38, 0.62) * H;
                        k.tx = rightSide ? W + 45 : -45;
                        k.ty = (topDown ? rnd(0.70, 0.88) : rnd(0.12, 0.30)) * H;
                        k.t = 0; k.dur = rnd(10, 15); k.state = 'swim';
                    }
                    continue;
                }
                k.t += dt / k.dur;
                if (k.t >= 1) { k.state = 'rest'; k.timer = rnd(12, 22); continue; }
                const u = k.t, inv = 1 - u;
                const x = inv * inv * k.sx + 2 * inv * u * k.cx + u * u * k.tx;
                const y = inv * inv * k.sy + 2 * inv * u * k.cy + u * u * k.ty;
                const dx = 2 * inv * (k.cx - k.sx) + 2 * u * (k.tx - k.cx);
                const dy = 2 * inv * (k.cy - k.sy) + 2 * u * (k.ty - k.cy);
                const ang = Math.atan2(dy, dx) + Math.PI / 2;
                const sway = Math.sin(t * 0.0042 + k.ph) * 0.06;
                const env = Math.sin(u * Math.PI);
                const inCenter = Math.abs(x / W - 0.5) < 0.30 && Math.abs(y / H - 0.5) < 0.30;
                const alpha = env * (inCenter ? 0.28 : 0.68);
                const sz = k.sz * Math.max(0.75, Math.min(1.15, S));
                ctx.save();
                ctx.translate(x, y);
                ctx.rotate(ang + sway);
                ctx.scale(1 + sway * 0.5, 1);
                ctx.globalAlpha = alpha;
                ctx.drawImage(IART.fx, 0, 0, cw, ch, -sz / 2, -sz / 2, sz, sz);
                ctx.restore();
            }

            // 2. Astral Moon-Jellyfish gently pulsing in an outer corner with offscreen rests
            const j = st.jelly;
            if (j) {
                if (j.state === 'rest') {
                    j.timer -= dt;
                    if (j.timer <= 0) {
                        const rightSide = Math.random() < 0.5;
                        j.x = rightSide ? W * rnd(0.86, 0.94) : W * rnd(0.06, 0.14);
                        j.y = H + 42;
                        j.vx = (rightSide ? -1 : 1) * rnd(2, 5);
                        j.vy = -rnd(6, 10);
                        j.state = 'drift'; j.timer = rnd(14, 22);
                    }
                } else {
                    j.ph += dt * 1.45;
                    const pulsePush = Math.max(0, Math.sin(j.ph));
                    j.x += (j.vx + Math.sin(t * 0.0008 + j.ph) * 4) * dt;
                    j.y += (j.vy * (0.55 + 0.9 * pulsePush)) * dt;
                    j.timer -= dt;
                    if (j.y < -52 || j.timer <= 0) {
                        j.state = 'rest'; j.timer = rnd(14, 24);
                    } else {
                        const sq = Math.sin(j.ph) * 0.08;
                        const fade = Math.min(1, j.timer / 2.2, (H + 42 - j.y) / 70);
                        const sz = j.sz * Math.max(0.75, Math.min(1.15, S));
                        ctx.save();
                        ctx.translate(j.x, j.y);
                        ctx.rotate(Math.sin(t * 0.0006 + j.ph) * 0.12);
                        ctx.scale(1 + sq, 1 - sq);
                        ctx.globalAlpha = Math.max(0, Math.min(0.68, fade * 0.64));
                        ctx.drawImage(IART.fx, cw, 0, cw, ch, -sz / 2, -sz / 2, sz, sz);
                        ctx.restore();
                    }
                }
            }
        }
    }

    function swamp(t, dt, tint) {
        const wide = !(tallMq && tallMq.matches);
        st.cryptBoost = Math.max(0, (st.cryptBoost || 0) - dt * 0.55);

        // LAYER A: Slow drifting perimeter crypt mist veils (wide & portrait top/bottom ledges)
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const mistList = wide ? st.mist : [
            { x: 300 + Math.sin(t * 0.00025) * 90, y: 76, r: 190, ph: 0.5, hue: 0 },
            { x: 780 - Math.sin(t * 0.00025) * 90, y: 82, r: 190, ph: 2.0, hue: 1 },
            { x: 300 - Math.sin(t * 0.00022) * 90, y: 1844, r: 190, ph: 1.4, hue: 0 },
            { x: 780 + Math.sin(t * 0.00022) * 90, y: 1838, r: 190, ph: 3.1, hue: 1 }
        ];
        for (const m of mistList) {
            if (wide) {
                m.x += m.vx * dt;
                if (m.x < 120) m.x = 1250;
                if (m.x > 1250) m.x = 120;
            }
            const mx = ix(m.x), my = iy(m.y + Math.sin(t * 0.0004 + m.ph) * 6), mr = m.r * S;
            const a = 0.045 + 0.025 * Math.sin(t * 0.0005 + m.ph) + st.cryptBoost * 0.04;
            if (SWART.ok) {
                drawCell(SWART.fx, 0, 1, mx, my, mr * 2.1, Math.sin(t * 0.0002 + m.ph) * 0.1, Math.min(0.22, a * 2.6));
            } else {
                const col = m.hue ? '78, 198, 150' : '142, 102, 206';
                const mg = ctx.createRadialGradient(mx, my, mr * 0.1, mx, my, mr);
                mg.addColorStop(0, `rgba(${col},${a})`);
                mg.addColorStop(0.55, `rgba(110, 120, 148, ${a * 0.45})`);
                mg.addColorStop(1, 'rgba(0,0,0,0)');
                ctx.fillStyle = mg;
                ctx.save(); ctx.translate(mx, my); ctx.scale(1.8, 0.65); ctx.translate(-mx, -my);
                ctx.beginPath(); ctx.arc(mx, my, mr, 0, 6.29); ctx.fill(); ctx.restore();
            }
        }
        ctx.restore();

        // LAYER B: Color-matched dual-layered painterly soul flames (violet left, emerald right; TALL order is TL,TR,BL,BR so i%2 matches!)
        const braziers = wide ? SWAMP_BRAZIERS : LANTERNS.map(([x, y], i) => [x, y, i % 2]);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        braziers.forEach(([bx, by, isEm], i) => {
            const f = flick(t, i) + flare * 0.35 + st.cryptBoost * 0.45;
            const cx = ix(bx), cy = iy(by);
            const coreCol = isEm ? [210, 255, 236] : [238, 212, 255];
            const flameCol = isEm ? [44, 224, 155] : [155, 77, 255];
            // Soft corner floor spill
            const rGlow = 155 * S * (0.9 + f * 0.18);
            const gg = ctx.createRadialGradient(cx, cy, 4, cx, cy, rGlow);
            gg.addColorStop(0, rgba(coreCol, 0.24 * f));
            gg.addColorStop(0.35, rgba(flameCol, 0.16 * f));
            gg.addColorStop(1, rgba(flameCol, 0));
            ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(cx, cy, rGlow, 0, 6.29); ctx.fill();

            // Native painted violet/emerald soul flame plumes (fallback to hue-matched SART.vfx until SWART loads)
            if (SWART.ok) {
                const lean = Math.sin(t * 0.0048 + i * 2.1) * 0.13;
                const sz = (82 + 16 * f) * S;
                const colIdx = isEm ? 1 : 0;
                drawCell(SWART.fx, colIdx, 0, cx + lean * 7 * S, cy - 12 * S, sz, lean, 0.68 * Math.min(1.15, f));
                drawCell(SWART.fx, colIdx, 0, cx - lean * 4 * S, cy - 16 * S, sz * 0.68, -lean * 1.2, 0.50 * Math.min(1.15, f));
            } else if (SART.vfxOk) {
                const lean = Math.sin(t * 0.0048 + i * 2.1) * 0.13;
                const sz = (74 + 14 * f) * S;
                const fStr = isEm ? 'hue-rotate(118deg) saturate(1.25)' : 'hue-rotate(232deg) saturate(1.35)';
                drawCell(SART.vfx, 0, 0, cx + lean * 7 * S, cy - 10 * S, sz, lean, 0.56 * Math.min(1.15, f), fStr);
                drawCell(SART.vfx, 0, 0, cx - lean * 4 * S, cy - 14 * S, sz * 0.68, -lean * 1.2, 0.42 * Math.min(1.15, f), fStr);
            }
        });

        // LAYER C: 6 tiny rising ghostly embers near the 4 corner braziers
        for (const d of st.dust) {
            d.life += dt * 0.45;
            d.y -= d.vy * dt;
            d.x += Math.sin(t * 0.0018 + d.ph) * 6 * dt;
            if (d.life >= 1) { d.life = 0; d.x = d.ox + rnd(-16, 16); d.y = d.oy + rnd(-6, 6); }
            const a = Math.sin(d.life * Math.PI) * 0.52;
            const px = ix(d.x), py = iy(d.y), r = d.r * 2.4 * S;
            const col = d.hue ? '160, 255, 220' : '220, 175, 255';
            const dg = ctx.createRadialGradient(px, py, 0, px, py, r);
            dg.addColorStop(0, `rgba(${col},${a})`);
            dg.addColorStop(1, `rgba(${col},0)`);
            ctx.fillStyle = dg; ctx.beginPath(); ctx.arc(px, py, r, 0, 6.29); ctx.fill();
        }

        // LAYER D: 1-2 serene perimeter Will-o'-Wisps (long rests, slow border drift, offscreen breathers)
        for (const w of st.wisps) {
            w.timer -= dt;
            if (w.state === 'offscreen') {
                if (w.timer <= 0) {
                    const p = w.pts[w.idx % w.pts.length];
                    w.sx = w.hue ? W + 30 : -30; w.sy = iy(p[1]);
                    w.tx = ix(p[0]); w.ty = iy(p[1]);
                    w.tFly = 0; w.dFly = rnd(3.6, 5.2); w.state = 'transit'; w.nextState = 'hover';
                }
                continue;
            }
            if (w.state === 'hover') {
                const target = w.pts[w.idx % w.pts.length];
                const hx = ix(target[0]) + Math.sin(t * 0.0012 + w.ph) * 14 * S;
                const hy = iy(target[1]) + Math.cos(t * 0.0009 + w.ph) * 10 * S;
                w.x += (hx - w.x) * Math.min(1, dt * 2.5);
                w.y += (hy - w.y) * Math.min(1, dt * 2.5);
                if (w.timer <= 0) {
                    w.idx = (w.idx + 1) % w.pts.length;
                    if (w.idx === 0) {
                        w.sx = w.x; w.sy = w.y; w.tx = w.hue ? W + 36 : -36; w.ty = w.y;
                        w.tFly = 0; w.dFly = rnd(3.5, 4.8); w.state = 'transit'; w.nextState = 'offscreen';
                    } else {
                        const nxt = w.pts[w.idx];
                        w.sx = w.x; w.sy = w.y; w.tx = ix(nxt[0]); w.ty = iy(nxt[1]);
                        w.tFly = 0; w.dFly = rnd(4.5, 6.8); w.state = 'transit'; w.nextState = 'hover';
                    }
                }
            } else if (w.state === 'transit') {
                w.tFly += dt;
                const u = Math.min(1, w.tFly / w.dFly);
                const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
                w.x = w.sx + (w.tx - w.sx) * e;
                w.y = w.sy + (w.ty - w.sy) * e + Math.sin(u * Math.PI) * 18 * S;
                if (u >= 1) {
                    w.state = w.nextState;
                    w.timer = w.state === 'hover' ? rnd(10, 18) : rnd(12, 22);
                    if (w.state === 'offscreen') { w.tr = []; continue; }
                }
            }
            w.tr.push([w.x, w.y]); if (w.tr.length > 14) w.tr.shift();
            const col = w.hue ? [136, 245, 200] : [206, 152, 255];
            for (let i = 0; i < w.tr.length; i++) {
                const a = (i / w.tr.length) * 0.14;
                const r = (2 + (i / w.tr.length) * 4) * S;
                const tg = ctx.createRadialGradient(w.tr[i][0], w.tr[i][1], 0, w.tr[i][0], w.tr[i][1], r);
                tg.addColorStop(0, rgba(col, a)); tg.addColorStop(1, rgba(col, 0));
                ctx.fillStyle = tg; ctx.beginPath(); ctx.arc(w.tr[i][0], w.tr[i][1], r, 0, 6.29); ctx.fill();
            }
            const orbR = 16 * S;
            const og = ctx.createRadialGradient(w.x, w.y, 1, w.x, w.y, orbR);
            og.addColorStop(0, 'rgba(255,255,255,0.55)');
            og.addColorStop(0.35, rgba(col, 0.32));
            og.addColorStop(1, rgba(col, 0));
            ctx.fillStyle = og; ctx.beginPath(); ctx.arc(w.x, w.y, orbR, 0, 6.29); ctx.fill();
            if (SWART.ok) {
                drawCell(SWART.fx, 1, 1, w.x, w.y, 44 * S, Math.sin(t * 0.0012 + w.ph) * 0.25, 0.72, w.hue ? '' : 'hue-rotate(120deg) saturate(1.2)');
            }
        }
        // Interactive brazier tap sparks (hue 0=violet, 1=emerald)
        for (let i = st.sparks.length - 1; i >= 0; i--) {
            const sp = st.sparks[i];
            sp.life += dt * 0.72; sp.x += sp.vx * dt; sp.y += sp.vy * dt;
            if (sp.life >= 1) { st.sparks.splice(i, 1); continue; }
            const a = Math.sin(sp.life * Math.PI) * 0.72;
            const col = sp.hue ? '160, 255, 220' : '220, 175, 255';
            const r = sp.r * 2.5 * S;
            const sg = ctx.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, r);
            sg.addColorStop(0, `rgba(${col},${a})`); sg.addColorStop(1, `rgba(${col},0)`);
            ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sp.x, sp.y, r, 0, 6.29); ctx.fill();
        }
        ctx.restore();
    }

    function mountain(t, dt, tint, now) {
        const wide = !(tallMq && tallMq.matches);
        st.magmaBoost = Math.max(0, (st.magmaBoost || 0) - dt * 0.55);

        // LAYER A: Slow rising warm volcanic smoke & heat-haze wisps along cliffs (wide) or top/bottom borders (portrait)
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const mSmoke = wide ? st.mist : [
            { x: 180, y: 120, r: 150, vy: 0, ph: 0.4 }, { x: 900, y: 120, r: 150, vy: 0, ph: 1.8 },
            { x: 180, y: 1800, r: 150, vy: 0, ph: 2.6 }, { x: 900, y: 1800, r: 150, vy: 0, ph: 4.1 }
        ];
        for (const m of mSmoke) {
            if (wide) { m.y -= m.vy * dt; if (m.y < 30) m.y = 740; }
            const mx = ix(m.x + Math.sin(t * 0.0005 + m.ph) * 10), my = iy(m.y), mr = m.r * S;
            const a = 0.045 + 0.025 * Math.sin(t * 0.0007 + m.ph) + st.magmaBoost * 0.04;
            if (MART.ok) {
                drawCell(MART.fx, 0, 1, mx, my, mr * 1.9, Math.sin(t * 0.0003 + m.ph) * 0.14, Math.min(0.20, a * 2.4));
            } else {
                const mg = ctx.createRadialGradient(mx, my, mr * 0.12, mx, my, mr);
                mg.addColorStop(0, `rgba(195, 108, 54, ${a})`);
                mg.addColorStop(0.55, `rgba(120, 48, 28, ${a * 0.45})`);
                mg.addColorStop(1, 'rgba(0,0,0,0)');
                ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(mx, my, mr, 0, 6.29); ctx.fill();
            }
        }
        ctx.restore();

        // LAYER B: Async molten pulse aligned to painted magma rivers (wide & portrait top/bottom channels)
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const magmaSpots = wide ? MOUNTAIN_MAGMA : [[360, 72], [720, 72], [360, 1848], [720, 1848]];
        magmaSpots.forEach(([mx0, my0], i) => {
            const pulse = Math.pow(0.5 + 0.5 * Math.sin(t * 0.00095 + i * 1.35), 2);
            const cx = ix(mx0), cy = iy(my0);
            const a = 0.07 + 0.11 * pulse + st.magmaBoost * 0.16 + flare * 0.08;
            if (MART.ok) {
                drawCell(MART.fx, 1, 0, cx, cy, (wide ? 116 + 18 * pulse : 165 + 22 * pulse) * S, i * 0.9, Math.min(0.36, a * 1.35));
            } else if (FART.canopyOk) {
                drawCell(FART.canopy, 1, 1, cx, cy, (wide ? 108 : 165 + 22 * pulse) * S, 0, a, 'hue-rotate(-18deg) saturate(1.55)');
            } else {
                const rg = ctx.createRadialGradient(cx, cy, 4, cx, cy, 72 * S);
                rg.addColorStop(0, `rgba(255,215,125,${a})`);
                rg.addColorStop(0.45, `rgba(255,95,24,${a * 0.5})`);
                rg.addColorStop(1, 'rgba(255,60,12,0)');
                ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(cx, cy, 72 * S, 0, 6.29); ctx.fill();
            }
        });
        ctx.restore();

        const cauldrons = wide ? MOUNTAIN_CAULDRONS : LANTERNS;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        cauldrons.forEach(([cx0, cy0], i) => {
            const f = flick(t, i) + flare * 0.35 + st.magmaBoost * 0.45;
            const cx = ix(cx0), cy = iy(cy0), rGlow = 155 * S * (0.9 + f * 0.18);
            const gg = ctx.createRadialGradient(cx, cy, 4, cx, cy, rGlow);
            gg.addColorStop(0, `rgba(255,232,165,${0.22 * f})`);
            gg.addColorStop(0.35, `rgba(255,96,30,${0.16 * f})`);
            gg.addColorStop(1, 'rgba(255,60,16,0)');
            ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(cx, cy, rGlow, 0, 6.29); ctx.fill();
            if (MART.ok) {
                const lean = Math.sin(t * 0.0055 + i * 1.9) * 0.14;
                const sz = (86 + 16 * f) * S;
                drawCell(MART.fx, 0, 0, cx + lean * 7 * S, cy - 12 * S, sz, lean, 0.72 * Math.min(1.15, f));
                drawCell(MART.fx, 0, 0, cx - lean * 4 * S, cy - 16 * S, sz * 0.68, -lean * 1.2, 0.54 * Math.min(1.15, f));
            } else if (SART.vfxOk) {
                const lean = Math.sin(t * 0.0055 + i * 1.9) * 0.14;
                const sz = (78 + 16 * f) * S;
                drawCell(SART.vfx, 0, 0, cx + lean * 7 * S, cy - 10 * S, sz, lean, 0.62 * Math.min(1.15, f));
                drawCell(SART.vfx, 0, 0, cx - lean * 4 * S, cy - 14 * S, sz * 0.68, -lean * 1.2, 0.48 * Math.min(1.15, f));
            }
        });

        // LAYER C: 8 slow rising perimeter-biased painted glowing obsidian volcanic cinders
        const mCw = MART.ok ? MART.fx.naturalWidth / 2 : 0, mCh = MART.ok ? MART.fx.naturalHeight / 2 : 0;
        for (const c of st.cinders) {
            c.y -= c.vy * dt;
            c.x += (c.vx + Math.sin(t * 0.0014 + c.ph) * 8) * dt;
            c.rot = (c.rot || 0) + (c.vrot || 0.3) * dt;
            c.flip = (c.flip || 0) + (c.vflip || 1.2) * dt;
            if (c.y < -22) {
                c.y = H + 16;
                c.x = (Math.random() < 0.5 ? rnd(0.03, 0.20) : rnd(0.80, 0.97)) * W;
            }
            const nx = Math.abs(c.x / W - 0.5), ny = Math.abs(c.y / H - 0.5);
            const inCenter = nx < 0.30 && ny < 0.30;
            const pulse = Math.pow(0.5 + 0.5 * Math.sin(t * 0.003 + c.ph), 2);
            if (MART.ok) {
                const sz = (c.sz || 18) * Math.max(0.75, Math.min(1.15, S));
                const sy = 0.38 + 0.62 * Math.abs(Math.cos(c.flip));
                ctx.save();
                ctx.globalCompositeOperation = 'source-over';
                ctx.translate(c.x, c.y);
                ctx.rotate(c.rot);
                ctx.scale(1, sy);
                ctx.globalAlpha = (inCenter ? 0.34 : 0.78) * (0.75 + 0.25 * pulse);
                ctx.drawImage(MART.fx, mCw, mCh, mCw, mCh, -sz / 2, -sz / 2, sz, sz);
                ctx.restore();
            } else {
                const a = (0.28 + 0.55 * pulse) * (inCenter ? 0.35 : 0.85);
                const r = c.r * 2.2 * S;
                const cg = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, r);
                cg.addColorStop(0, `rgba(255,244,188,${a})`);
                cg.addColorStop(0.42, `rgba(255,108,32,${a * 0.62})`);
                cg.addColorStop(1, 'rgba(255,60,12,0)');
                ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, 6.29); ctx.fill();
            }
        }

        // LAYER D: Occasional gentle cauldron spark lift (zero cartoon cannonball fireballs)
        if (now > (st.nextSpark || 0) && st.sparks.length < 6) {
            const c = cauldrons[Math.floor(Math.random() * cauldrons.length)];
            for (let k = 0; k < 2; k++) {
                st.sparks.push({ x: ix(c[0]) + rnd(-12, 12), y: iy(c[1]) + rnd(-6, 6), vx: rnd(-14, 14), vy: -rnd(18, 34), r: rnd(1.5, 2.6), life: 0 });
            }
            st.nextSpark = now + rnd(9000, 16000);
        }
        for (let i = st.sparks.length - 1; i >= 0; i--) {
            const sp = st.sparks[i];
            sp.life += dt * 0.55;
            sp.x += sp.vx * dt; sp.y += sp.vy * dt;
            if (sp.life >= 1) { st.sparks.splice(i, 1); continue; }
            const a = Math.sin(sp.life * Math.PI) * 0.72;
            const r = sp.r * 2.4 * S;
            const sg = ctx.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, r);
            sg.addColorStop(0, `rgba(255,246,198,${a})`);
            sg.addColorStop(0.45, `rgba(255,120,38,${a * 0.55})`);
            sg.addColorStop(1, 'rgba(255,70,20,0)');
            ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sp.x, sp.y, r, 0, 6.29); ctx.fill();
        }
        ctx.restore();
    }
    // The 5 painted golden lotus flowers in mats/forest/base.jpg (1376 x 768 reference coords)
    const FOREST_FLOWERS = [[198, 166], [1174, 166], [154, 622], [1222, 622], [688, 706]];
    // Exact painted warm-amber corner firefly nests in mats/forest/base.jpg (replaces generic lanterns())
    const FOREST_FIREFLY_NESTS = [
        [50, 95], [82, 82], [110, 58],
        [1272, 62], [1298, 102], [1332, 106], [1325, 145],
        [60, 545], [52, 595], [76, 658], [116, 690],
        [1318, 636], [1274, 700], [1205, 708]
    ];
    // Perimeter fern frond anchors tucked directly under base.jpg's outer gnarled roots (zero visible seam)
    // Cell (0,0) stem root is near (0.07, 0.90); Cell (1,0) stem root is near (0.93, 0.90)
    const FOREST_FERNS = [
        { col: 0, x: -16,  y: 315, size: 225, baseAng:  0.18, dir:  1, ph: 0.4, rx: 0.07, ry: 0.90 },
        { col: 0, x: -14,  y: 545, size: 240, baseAng:  0.04, dir:  1, ph: 2.1, rx: 0.07, ry: 0.90 },
        { col: 1, x: 1392, y: 310, size: 225, baseAng: -0.18, dir: -1, ph: 1.3, rx: 0.93, ry: 0.90 },
        { col: 1, x: 1390, y: 545, size: 240, baseAng: -0.04, dir: -1, ph: 3.6, rx: 0.93, ry: 0.90 }
    ];

    function spawnForestLeaf() {
        // Enter gently from the upper-right canopy matching base.jpg's top-right sunlight & breeze
        const fromTop = Math.random() < 0.65;
        return {
            x: fromTop ? rnd(W * 0.52, W * 0.98) : W + 24,
            y: fromTop ? -26 : rnd(H * 0.05, H * 0.42),
            vx: -rnd(14, 24),
            vy: rnd(10, 19),
            rot: rnd(0, 6.28),
            vrot: rnd(-0.65, 0.65),
            flip: rnd(0, 6.28),
            vflip: rnd(1.1, 1.9),
            sz: rnd(24, 34),
            col: Math.random() < 0.55 ? 0 : 1, // 0 = sunlit olive-gold, 1 = shadowed moss-chestnut
            ph: rnd(0, 6.28),
            age: 0,
            maxAge: rnd(16, 24)
        };
    }

    function launchMothTo(b, tx, ty, dur, nextState, nextFlowerIdx) {
        b.sx = b.x; b.sy = b.y; b.tx = tx; b.ty = ty;
        // Gently arc along the perimeter (control point nudged outward from board center)
        const mx = (b.sx + tx) * 0.5, my = (b.sy + ty) * 0.5;
        const dx = mx - W * 0.5, dy = my - H * 0.5;
        const dist = Math.hypot(dx, dy) || 1;
        b.cx = mx + (dx / dist) * Math.min(W, H) * 0.12 + rnd(-35, 35);
        b.cy = my + (dy / dist) * Math.min(W, H) * 0.12 + rnd(-28, 28);
        b.tFly = 0; b.dFly = dur; b.state = 'transit';
        b.nextState = nextState; b.nextFlowerIdx = nextFlowerIdx;
    }

    function drawPaintedFern(f, t) {
        if (!FART.canopyOk) return;
        const img = FART.canopy;
        const cw = img.naturalWidth / 2, ch = img.naturalHeight / 2;
        const sz = f.size * S;
        const baseSway = Math.sin(t * 0.00055 + f.ph) * 0.022 + Math.sin(t * 0.00125 + f.ph * 1.7) * 0.008;
        const gustSway = (st.wind.gust || 0) * (0.045 + 0.015 * Math.sin(t * 0.003 + f.ph));
        const ang = f.baseAng + baseSway + gustSway * f.dir;
        const px = ix(f.x), py = iy(f.y);
        // Subtle ambient-occlusion cast shadow behind frond
        ctx.save();
        ctx.translate(px + 4 * S, py + 7 * S);
        ctx.rotate(ang);
        ctx.globalAlpha = 0.22;
        ctx.drawImage(filtered(img, 'brightness(0.12)'), f.col * cw, 0, cw, ch, -f.rx * sz, -f.ry * sz, sz, sz);
        ctx.restore();
        // Painted oil-brushwork fern frond
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(ang);
        ctx.globalAlpha = 0.90;
        ctx.drawImage(img, f.col * cw, 0, cw, ch, -f.rx * sz, -f.ry * sz, sz, sz);
        ctx.restore();
    }

    function drawPaintedMoth(b, open) {
        if (!FART.faunaOk) return;
        const img = FART.fauna;
        const cw = img.naturalWidth / 2, ch = img.naturalHeight / 2;
        const sz = (36 * b.sz * (0.88 + b.z * 0.24)) * Math.max(0.72, Math.min(1.18, S));
        const rot = b.a + Math.PI / 2;
        // Choose open cell (0,0) vs mid-flap cell (1,0) and apply subtle horizontal breathing
        const useMid = open < 0.52;
        const col = useMid ? 1 : 0;
        const sx = useMid ? (0.72 + open * 0.55) : (0.82 + open * 0.22);

        // 1. Soft offset ground shadow on the forest floor (aligned with top-right light -> shadow down-left)
        ctx.save();
        ctx.translate(b.x - b.z * 11 * S, b.y + b.z * 14 * S);
        ctx.rotate(rot);
        ctx.scale(sx * 0.92, 0.92);
        ctx.globalAlpha = Math.max(0.08, 0.24 - b.z * 0.12);
        ctx.drawImage(filtered(img, 'brightness(0.06)'), col * cw, 0, cw, ch, -sz / 2, -sz / 2, sz, sz);
        ctx.restore();

        // 2. Painted Golden Moon-Moth sprite (zero vector strokes)
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(rot);
        ctx.scale(sx, 1);
        ctx.globalAlpha = 0.94;
        ctx.drawImage(img, col * cw, 0, cw, ch, -sz / 2, -sz / 2, sz, sz);
        ctx.restore();
    }

    function forest(t, dt, tint, now) {
        const wide = !(tallMq && tallMq.matches);

        // Smooth atmospheric wind & blossom-boost decay
        if (now > (st.wind.nextGust || 0)) {
            st.wind.gust = Math.min(0.85, (st.wind.gust || 0) + rnd(0.28, 0.55));
            st.wind.nextGust = now + rnd(12000, 22000);
        }
        st.wind.gust = Math.max(0, (st.wind.gust || 0) - dt * 0.45);
        st.blossomBoost = Math.max(0, (st.blossomBoost || 0) - dt * 0.55);

        // =====================================================================
        // LAYER A: Top-Right Dappled Canopy Sunbeams, Leaf-Shadow Gobo & Dust
        // =====================================================================
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        // 1. Painted dappled canopy light gobo from overlays-canopy-fx.png cell (0,1)
        if (FART.canopyOk) {
            const cw = FART.canopy.naturalWidth / 2, ch = FART.canopy.naturalHeight / 2;
            const breath = 0.5 + 0.5 * Math.sin(t * 0.00028);
            const goboA = 0.11 + 0.05 * breath + st.blossomBoost * 0.05;
            const gx = ix(900 + Math.sin(t * 0.00022) * 24), gy = iy(215 + Math.cos(t * 0.00018) * 14);
            const gsz = 640 * S;
            ctx.globalAlpha = goboA;
            ctx.drawImage(FART.canopy, 0, ch, cw, ch, gx - gsz * 0.5, gy - gsz * 0.5, gsz, gsz);
        }
        // 2. 3 ultra-soft volumetric sunlight shafts angling top-right -> bottom-left (~132 deg)
        const rayAnchors = [760, 885, 1015];
        for (let i = 0; i < rayAnchors.length; i++) {
            const ax = ix(rayAnchors[i] + Math.sin(t * 0.0002 + i * 1.7) * 26);
            const ay = iy(-24);
            const len = (560 + i * 70) * S;
            const ang = 2.30 + Math.sin(t * 0.00018 + i * 1.5) * 0.025; // ~132 deg down-left
            const ex = ax + Math.cos(ang) * len, ey = ay + Math.sin(ang) * len;
            const breath = 0.5 + 0.5 * Math.sin(t * 0.00032 + i * 2.1);
            const peakA = (0.026 + 0.020 * breath + st.blossomBoost * 0.02);
            const rg = ctx.createLinearGradient(ax, ay, ex, ey);
            rg.addColorStop(0, `rgba(255,244,198,${peakA})`);
            rg.addColorStop(0.55, `rgba(218,224,152,${peakA * 0.42})`);
            rg.addColorStop(1, 'rgba(218,224,152,0)');
            ctx.fillStyle = rg;
            ctx.beginPath();
            ctx.moveTo(ax - 38 * S, ay); ctx.lineTo(ax + 48 * S, ay);
            ctx.lineTo(ex + 105 * S, ey); ctx.lineTo(ex - 70 * S, ey);
            ctx.closePath(); ctx.fill();
        }
        ctx.restore();

        // 3. Soft drifting canopy leaf-shadow gobo (multiply, upper-right sunlit stone)
        if (wide && st.gobo.length) {
            ctx.save();
            ctx.globalCompositeOperation = 'multiply';
            for (const g of st.gobo) {
                const drift = (g.sp + st.wind.gust * 8) * dt;
                g.x -= drift * 0.68; g.y += drift * 0.72;
                if (g.x < 520 || g.y > 410) { g.x = rnd(840, 1140); g.y = rnd(-40, 90); }
                const gx = ix(g.x), gy = iy(g.y), gr = g.r * S;
                const sg = ctx.createRadialGradient(gx, gy, gr * 0.1, gx, gy, gr);
                sg.addColorStop(0, 'rgba(10, 18, 16, 0.048)');
                sg.addColorStop(1, 'rgba(10, 18, 16, 0)');
                ctx.fillStyle = sg;
                ctx.beginPath(); ctx.arc(gx, gy, gr, 0, 6.29); ctx.fill();
            }
            ctx.restore();
        }

        // 4. 5 rare soft sunbeam dust motes (smooth radial gradient, zero bullseye rings)
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (const m of st.sunMotes) {
            m.life += dt / m.dur;
            m.x -= (3.2 + st.wind.gust * 5) * dt;
            m.y += (2.4 + Math.sin(t * 0.0007 + m.ph) * 2.2) * dt;
            if (m.life >= 1 || m.x < W * 0.25 || m.y > H * 0.75) {
                m.x = rnd(0.50, 0.96) * W; m.y = rnd(0.03, 0.48) * H; m.life = 0; m.dur = rnd(7, 11);
            }
            const env = Math.sin(m.life * Math.PI);
            const a = env * (0.20 + 0.14 * Math.sin(t * 0.0014 + m.ph) ** 2);
            const r = m.r * S;
            const mg = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, r);
            mg.addColorStop(0, `rgba(255,246,206,${a})`);
            mg.addColorStop(0.5, `rgba(232,212,130,${a * 0.35})`);
            mg.addColorStop(1, 'rgba(232,212,130,0)');
            ctx.fillStyle = mg;
            ctx.beginPath(); ctx.arc(m.x, m.y, r, 0, 6.29); ctx.fill();
        }
        ctx.restore();

        // =====================================================================
        // LAYER B: Painted Border Art Alive-Light (5 Lotuses + 4 Firefly Nests)
        // =====================================================================
        if (wide) {
            ctx.save();
            ctx.globalCompositeOperation = 'screen';
            const cw = FART.canopyOk ? FART.canopy.naturalWidth / 2 : 0;
            const ch = FART.canopyOk ? FART.canopy.naturalHeight / 2 : 0;
            FOREST_FLOWERS.forEach(([fx, fy], fi) => {
                const cx = ix(fx), cy = iy(fy);
                const breath = 0.5 + 0.5 * Math.sin(t * 0.00055 + fi * 1.45);
                // Painted lotus ambient glow & pollen halo from overlays-canopy-fx.png cell (1,1)
                if (FART.canopyOk) {
                    const hsz = (96 + 16 * breath + st.blossomBoost * 24) * S;
                    ctx.globalAlpha = 0.15 + 0.10 * breath + st.blossomBoost * 0.18;
                    ctx.drawImage(FART.canopy, cw, ch, cw, ch, cx - hsz * 0.5, cy - hsz * 0.5, hsz, hsz);
                }
                // Soft inner golden stamen pulse
                ctx.globalAlpha = 1;
                const rIn = 18 * S;
                const ig = ctx.createRadialGradient(cx, cy, 1, cx, cy, rIn);
                ig.addColorStop(0, `rgba(255,248,205,${0.14 + 0.08 * breath + st.blossomBoost * 0.20})`);
                ig.addColorStop(1, 'rgba(236,210,118,0)');
                ctx.fillStyle = ig;
                ctx.beginPath(); ctx.arc(cx, cy, rIn, 0, 6.29); ctx.fill();
            });
            ctx.restore();

            // 4 Painted Corner Firefly Nests (bioluminescent warm amber pulses)
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            FOREST_FIREFLY_NESTS.forEach(([fx, fy], i) => {
                const pulse = Math.pow(0.5 + 0.5 * Math.sin(t * 0.0012 + i * 1.73), 3);
                const a = (0.12 + 0.42 * pulse + flare * 0.18 + st.blossomBoost * 0.18);
                const cx = ix(fx), cy = iy(fy), r = (14 + 8 * pulse) * S;
                const fg = ctx.createRadialGradient(cx, cy, 0.5, cx, cy, r);
                fg.addColorStop(0, `rgba(255,244,194,${a})`);
                fg.addColorStop(0.38, `rgba(232,168,64,${a * 0.48})`);
                fg.addColorStop(1, 'rgba(232,168,64,0)');
                ctx.fillStyle = fg;
                ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.29); ctx.fill();
            });
            // Tiny wandering micro-fireflies orbiting strictly within the 4 outer corners
            for (const b of st.cornerBugs) {
                b.ang += b.sp * dt;
                const bx = ix(b.cx + Math.cos(b.ang) * b.rad);
                const by = iy(b.cy + Math.sin(b.ang * 1.3) * b.rad * 0.72);
                const blink = Math.pow(0.5 + 0.5 * Math.sin(t * 0.0018 + b.ph), 3);
                if (blink < 0.05) continue;
                const r = (6 + 5 * blink) * S;
                const bg = ctx.createRadialGradient(bx, by, 0, bx, by, r);
                bg.addColorStop(0, `rgba(255,246,202,${0.55 * blink})`);
                bg.addColorStop(0.45, `rgba(232,168,64,${0.22 * blink})`);
                bg.addColorStop(1, 'rgba(232,168,64,0)');
                ctx.fillStyle = bg;
                ctx.beginPath(); ctx.arc(bx, by, r, 0, 6.29); ctx.fill();
            }
            ctx.restore();

            // =================================================================
            // LAYER C: Subtle Perimeter Fern Frond Sway (tucked under roots)
            // =================================================================
            for (const f of FOREST_FERNS) drawPaintedFern(f, t);
        } else {
            // Portrait (base-phone.jpg 1080x1920): subtle corner amber firefly & lotus warmth + delicate edge ferns
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            LANTERNS.forEach(([fx, fy], i) => {
                const pulse = Math.pow(0.5 + 0.5 * Math.sin(t * 0.0012 + i * 1.73), 3);
                const a = 0.14 + 0.36 * pulse + flare * 0.16 + st.blossomBoost * 0.18;
                const cx = ix(fx), cy = iy(fy), r = (34 + 14 * pulse) * S;
                const fg = ctx.createRadialGradient(cx, cy, 1, cx, cy, r);
                fg.addColorStop(0, `rgba(255,244,194,${a})`);
                fg.addColorStop(0.42, `rgba(232,168,64,${a * 0.45})`);
                fg.addColorStop(1, 'rgba(232,168,64,0)');
                ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.29); ctx.fill();
            });
            ctx.restore();
            [
                { col: 0, x: -24,  y: 420, size: 195, baseAng:  0.14, dir:  1, ph: 0.4, rx: 0.07, ry: 0.90 },
                { col: 1, x: 1104, y: 420, size: 195, baseAng: -0.14, dir: -1, ph: 1.7, rx: 0.93, ry: 0.90 }
            ].forEach(f => drawPaintedFern(f, t));
        }

        // =====================================================================
        // LAYER D: Rare Soft Drifting Leaves + 1-2 Perching Golden Moon-Moths
        // =====================================================================
        if (now > (st.nextLeaf || 0) && st.leaves.length < 2) {
            st.leaves.push(spawnForestLeaf());
            st.nextLeaf = now + rnd(9000, 16000);
        }
        if (FART.faunaOk && st.leaves.length) {
            const cw = FART.fauna.naturalWidth / 2, ch = FART.fauna.naturalHeight / 2;
            for (let i = st.leaves.length - 1; i >= 0; i--) {
                const lf = st.leaves[i];
                lf.age += dt;
                const gust = st.wind.gust || 0;
                lf.x += (lf.vx - gust * 22 + Math.sin(t * 0.0012 + lf.ph) * 6) * dt;
                lf.y += (lf.vy + gust * 10 + Math.cos(t * 0.001 + lf.ph) * 4) * dt;
                lf.rot += (lf.vrot + gust * 0.4) * dt;
                lf.flip += lf.vflip * dt;
                if (lf.age >= lf.maxAge || lf.x < -48 || lf.y > H + 48) { st.leaves.splice(i, 1); continue; }
                // Quiet Center rule: gently soften leaf alpha if passing over the central card stone
                const nx = Math.abs(lf.x / W - 0.5), ny = Math.abs(lf.y / H - 0.5);
                const inCenter = nx < 0.30 && ny < 0.30;
                const fadeEdge = Math.min(1, lf.age / 1.4, (lf.maxAge - lf.age) / 1.6);
                const alpha = fadeEdge * (inCenter ? 0.34 : 0.72);
                const sy = 0.32 + 0.68 * Math.abs(Math.cos(lf.flip));
                const sz = lf.sz * Math.max(0.75, Math.min(1.15, S));
                ctx.save();
                ctx.translate(lf.x, lf.y);
                ctx.rotate(lf.rot);
                ctx.scale(1, sy);
                ctx.globalAlpha = alpha;
                ctx.drawImage(FART.fauna, lf.col * cw, ch, cw, ch, -sz / 2, -sz / 2, sz, sz);
                ctx.restore();
            }
        }

        // Subtle warm golden pollen specks (max 14, soft radial dots)
        if (st.pollen.length) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            for (let i = st.pollen.length - 1; i >= 0; i--) {
                const p = st.pollen[i];
                p.life += dt * 0.65; p.x += p.vx * dt; p.y += p.vy * dt;
                if (p.life >= 1) { st.pollen.splice(i, 1); continue; }
                const a = Math.sin(p.life * Math.PI) * 0.55;
                const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 2.6);
                g.addColorStop(0, `rgba(255,244,196,${a})`);
                g.addColorStop(1, 'rgba(232,190,90,0)');
                ctx.fillStyle = g;
                ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 2.6, 0, 6.29); ctx.fill();
            }
            ctx.restore();
        }

        // 1-2 Muted Golden Moon-Moths (10-20s corner perches, lazy perimeter arcs, 12-25s off-screen rests)
        const perches = wide ? FOREST_FLOWERS.map(([fx, fy]) => ({ x: ix(fx), y: iy(fy) }))
                             : [{ x: W * 0.14, y: H * 0.18 }, { x: W * 0.86, y: H * 0.18 }, { x: W * 0.14, y: H * 0.82 }, { x: W * 0.86, y: H * 0.82 }];
        for (let mi = 0; mi < st.flies.length; mi++) {
            const b = st.flies[mi];
            if (b.state === 'offscreen') {
                b.timer -= dt;
                if (b.timer <= 0 && perches.length) {
                    // Pick an unoccupied perimeter flower and glide in smoothly from its nearest screen edge
                    const taken = new Set(st.flies.map(o => o.flowerIdx));
                    const freeIdx = perches.map((_, idx) => idx).filter(idx => !taken.has(idx));
                    const fi = freeIdx.length ? freeIdx[Math.floor(Math.random() * freeIdx.length)] : 0;
                    const dst = perches[fi];
                    const fromLeft = dst.x < W * 0.5;
                    b.x = fromLeft ? -36 : W + 36;
                    b.y = Math.max(40, Math.min(H - 40, dst.y + rnd(-80, 80)));
                    b.z = 0.6; b.perchesLeft = Math.random() < 0.55 ? 2 : 1;
                    launchMothTo(b, dst.x, dst.y, rnd(3.6, 5.2), 'perched', fi);
                }
                continue;
            }
            let open = 0.72;
            if (b.state === 'perched') {
                const anchor = perches[b.flowerIdx] || perches[0];
                b.x += (anchor.x - b.x) * Math.min(1, dt * 5);
                b.y += (anchor.y - b.y) * Math.min(1, dt * 5);
                b.z += (0.06 - b.z) * Math.min(1, dt * 4);
                b.flap += dt * 0.85; // slow meditative wing-breathing
                open = 0.25 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(b.flap), 2);
                b.timer -= dt;
                // Opt-in perimeter interactivity: only gently lifts off if cursor lingers right on its corner flower
                const cursorClose = Math.hypot(b.x - mouse.x, b.y - mouse.y) < 42 * S;
                if (b.timer <= 0 || cursorClose || st.wind.gust > 0.95) {
                    if (b.perchesLeft > 1 && perches.length > 1) {
                        b.perchesLeft--;
                        const taken = new Set(st.flies.map(o => o.flowerIdx));
                        const cands = perches.map((_, idx) => idx).filter(idx => idx !== b.flowerIdx && !taken.has(idx));
                        const nextFi = cands.length ? cands[Math.floor(Math.random() * cands.length)] : ((b.flowerIdx + 1) % perches.length);
                        const dst = perches[nextFi];
                        b.flowerIdx = -1;
                        launchMothTo(b, dst.x, dst.y, rnd(4.2, 6.0), 'perched', nextFi);
                    } else {
                        // Gracefully leave the frame to rest off-screen
                        const exitX = b.x < W * 0.5 ? -44 : W + 44;
                        const exitY = Math.max(30, Math.min(H - 30, b.y + rnd(-110, 110)));
                        b.flowerIdx = -1;
                        launchMothTo(b, exitX, exitY, rnd(3.4, 4.8), 'offscreen', -1);
                    }
                }
            } else if (b.state === 'transit') {
                b.tFly += dt;
                const u = Math.min(1, b.tFly / b.dFly);
                // Smooth ease-in-out along quadratic Bezier perimeter arc
                const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
                const inv = 1 - e;
                const nx = inv * inv * b.sx + 2 * inv * e * b.cx + e * e * b.tx;
                const ny = inv * inv * b.sy + 2 * inv * e * b.cy + e * e * b.ty;
                const vx = nx - b.x, vy = ny - b.y;
                if (Math.hypot(vx, vy) > 0.1) b.a = Math.atan2(vy, vx);
                b.x = nx; b.y = ny;
                b.z = 0.08 + 0.52 * Math.sin(u * Math.PI);
                b.flap += dt * (u > 0.85 ? 5.5 : 10.5);
                open = 0.22 + 0.78 * Math.abs(Math.sin(b.flap));
                if (Math.random() < dt * 0.8 && st.pollen.length < 14) {
                    st.pollen.push({ x: b.x, y: b.y, vx: rnd(-5, 5), vy: rnd(-2, 7), r: rnd(1.0, 1.7), life: 0 });
                }
                if (u >= 1) {
                    b.state = b.nextState;
                    b.flowerIdx = b.nextFlowerIdx;
                    b.timer = b.state === 'perched' ? rnd(10, 20) : rnd(12, 25);
                }
            }
            drawPaintedMoth(b, open);
        }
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
        if (mat === 'sanctum') lanterns(t, tint, mat); // All 5 basic mana mats use their own exact-coordinate lighting
        if (mat === 'sanctum') { runes(t, tint); circles(t, tint); } // only the Sanctum picture has runes and gold circles to light up
        (ACTORS[mat] || sanctum)(t, dt, tint, performance.now());
        raf = requestAnimationFrame(frame);
    }
    function wake() { if (!raf && !timer && ctx) raf = requestAnimationFrame(frame); }

    window.arenaMatTap = function (x, y) {
        if (reduced() || isAuto()) return;
        layout();
        const mat = game()?.dataset.mat || 'sanctum';
        const wide = !(tallMq && tallMq.matches);
        if (mat === 'sanctum') {
            window.sanctumSeal(x, y, 0.9);
            if (CIRCLES.length) {
                const c0 = CIRCLES[0], maxR = (CIRCLES[1] ? CIRCLES[1][2] : c0[2] * 1.6) * S * 1.1;
                if (Math.hypot(x - ix(c0[0]), y - iy(c0[1])) < maxR) st.astroVel = Math.min(2.4, st.astroVel + 1.15);
            }
        } else if (mat === 'plains') {
            const prisms = wide ? PLAINS_PRISMS : LANTERNS;
            const near = prisms.some(([px, py]) => Math.hypot(x - ix(px), y - iy(py)) < 135 * S);
            st.plainsBoost = Math.min(1, (st.plainsBoost || 0) + (near ? 0.78 : 0.28));
            if (near && st.feathers.length < 3) {
                const f = spawnPlainsFeather(); f.x = x; f.y = Math.max(10, y - 10); st.feathers.push(f);
            }
        } else if (mat === 'island') {
            st.tapRipples.push({ x, y, life: 0, dur: 1.45, maxR: 88 * Math.max(0.75, S) });
            if (st.tapRipples.length > 6) st.tapRipples.shift();
            const anchors = wide ? [...ISLAND_POOLS, ...ISLAND_RUNES] : LANTERNS;
            const near = anchors.some(([ax, ay]) => Math.hypot(x - ix(ax), y - iy(ay)) < 140 * S);
            st.tideBoost = Math.min(1, (st.tideBoost || 0) + (near ? 0.74 : 0.25));
        } else if (mat === 'swamp') {
            const braziers = wide ? SWAMP_BRAZIERS : LANTERNS.map(([lx, ly], i) => [lx, ly, i % 2]);
            const hit = braziers.find(([bx, by]) => Math.hypot(x - ix(bx), y - iy(by)) < 140 * S);
            st.cryptBoost = Math.min(1, (st.cryptBoost || 0) + (hit ? 0.78 : 0.25));
            const hue = hit ? hit[2] : (x > W * 0.5 ? 1 : 0);
            for (let k = 0; k < (hit ? 5 : 2); k++) {
                if (st.sparks.length < 18) st.sparks.push({ x: x + rnd(-12, 12), y: y + rnd(-6, 6), vx: rnd(-14, 14), vy: -rnd(18, 36), r: rnd(1.5, 2.5), hue, life: 0 });
            }
            for (const w of st.wisps) {
                if (w.state === 'hover' && Math.hypot(x - w.x, y - w.y) < 110 * S) w.timer = 0;
            }
        } else if (mat === 'mountain') {
            const pts = wide ? [...MOUNTAIN_CAULDRONS, ...MOUNTAIN_MAGMA] : LANTERNS;
            const near = pts.some(([mx, my]) => Math.hypot(x - ix(mx), y - iy(my)) < 140 * S);
            st.magmaBoost = Math.min(1, (st.magmaBoost || 0) + (near ? 0.78 : 0.28));
            for (let k = 0; k < (near ? 5 : 3); k++) {
                if (st.sparks.length < 18) st.sparks.push({ x: x + rnd(-14, 14), y: y + rnd(-6, 6), vx: rnd(-18, 18), vy: -rnd(24, 48), r: rnd(1.6, 2.7), life: 0 });
            }
        } else if (mat === 'forest') {
            const perches = wide ? FOREST_FLOWERS : LANTERNS;
            const fi = perches.findIndex(([fx, fy]) => Math.hypot(x - ix(fx), y - iy(fy)) < 105 * S);
            if (fi >= 0) {
                st.blossomBoost = Math.min(1, (st.blossomBoost || 0) + 0.68);
                for (let k = 0; k < 3; k++) {
                    if (st.pollen.length < 14) st.pollen.push({ x: ix(perches[fi][0]) + rnd(-10, 10), y: iy(perches[fi][1]) + rnd(-6, 6), vx: rnd(-6, 6), vy: -rnd(10, 18), r: rnd(1.1, 1.8), life: 0 });
                }
                for (const b of st.flies) if (b.state === 'perched' && b.flowerIdx === fi) b.timer = 0;
            } else {
                st.wind.gust = Math.min(0.9, (st.wind.gust || 0) + 0.35);
            }
        }
        wake();
    };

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
            if (kind === 'hit' || kind === 'turn') {
                st.wind.gust = Math.min(1.1, (st.wind.gust || 0) + (kind === 'hit' ? 0.75 : 0.38));
                if (kind === 'hit' && Math.random() < 0.5 && st.leaves.length < 2) st.leaves.push(spawnForestLeaf());
            }
            if (kind === 'heal' || kind === 'cast') {
                st.blossomBoost = Math.min(1, (st.blossomBoost || 0) + (kind === 'heal' ? 0.85 : 0.45));
                if (!(tallMq && tallMq.matches)) {
                    for (let k = 0; k < (kind === 'heal' ? 3 : 2); k++) {
                        if (st.pollen.length < 14) {
                            const f = FOREST_FLOWERS[Math.floor(Math.random() * FOREST_FLOWERS.length)];
                            st.pollen.push({ x: ix(f[0]) + rnd(-10, 10), y: iy(f[1]) + rnd(-6, 6), vx: rnd(-6, 6), vy: -rnd(8, 16), r: rnd(1.1, 1.8), life: 0 });
                        }
                    }
                }
            }
            if (kind === 'win') st.blossomBoost = 1.2;
        }
        if (!reduced() && !isAuto()) {
            const wide = !(tallMq && tallMq.matches);
            if (curMat === 'plains') {
                if (kind === 'heal' || kind === 'cast') st.plainsBoost = Math.min(1, (st.plainsBoost || 0) + (kind === 'heal' ? 0.85 : 0.45));
                if (kind === 'turn' && st.feathers.length < 2) st.feathers.push(spawnPlainsFeather());
                if (kind === 'win') st.plainsBoost = 1.2;
            } else if (curMat === 'island') {
                if (kind === 'cast' || kind === 'turn' || kind === 'hit') st.tideBoost = Math.min(1, (st.tideBoost || 0) + (kind === 'cast' ? 0.75 : 0.45));
                if (kind === 'win') st.tideBoost = 1.2;
            } else if (curMat === 'swamp') {
                if (kind === 'hit' || kind === 'cast') st.cryptBoost = Math.min(1, (st.cryptBoost || 0) + 0.75);
                if (kind === 'heal' && st.dust.length) st.dust.forEach(d => { d.vy = Math.min(24, d.vy + 4); });
                if (kind === 'win') st.cryptBoost = 1.2;
            } else if (curMat === 'mountain') {
                if (kind === 'hit' || kind === 'cast' || kind === 'turn') {
                    st.magmaBoost = Math.min(1, (st.magmaBoost || 0) + (kind === 'hit' ? 0.85 : 0.45));
                    if (kind === 'hit' && wide && st.sparks.length < 8) {
                        const c = MOUNTAIN_CAULDRONS[Math.floor(Math.random() * MOUNTAIN_CAULDRONS.length)];
                        for (let k = 0; k < 3; k++) st.sparks.push({ x: ix(c[0]) + rnd(-10, 10), y: iy(c[1]), vx: rnd(-18, 18), vy: -rnd(24, 42), r: rnd(1.8, 2.8), life: 0 });
                    }
                }
                if (kind === 'win') st.magmaBoost = 1.2;
            }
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
