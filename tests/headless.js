// Phase 0 headless proof (docs/spellslinger-hidden-info-redesign.md):
// Runs the real Spellslinger Duels engine directly in plain Node (no browser) with a minimal DOM shim,
// verifies parity against tests/baseline_lab2p.json, audits every DOM/showModal call reached during gameplay,
// and benchmarks CPU, heap memory, and bundle size on heavy 4-player Commander pods for Cloudflare DO sizing.
//
// Usage:
//   node tests/headless.js                  # 50-game parity + DOM audit + 4-player pod benchmark
//   node tests/headless.js --n 300          # full 300-game parity against baseline_lab2p.json
//   node tests/headless.js --pod 4          # run 4 heavy 4-player Commander pods
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const zlib = require('zlib');

const ROOT = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const arg = (name, def) => {
    const i = args.indexOf('--' + name);
    return i >= 0 && i + 1 < args.length ? args[i + 1] : def;
};
const N_GAMES = Number(arg('n', 50));
const START_SEED = Number(arg('seed', 1));
const N_PODS = Number(arg('pod', 3));

// 1. Extract exact loadGame([...]) script list from Spellslinger_Duels.html
function readScriptList() {
    const html = fs.readFileSync(path.join(ROOT, 'Spellslinger_Duels.html'), 'utf8');
    const m = html.match(/loadGame\((\[[\s\S]*?\])\)/);
    if (!m) throw new Error('Could not find loadGame([...]) in Spellslinger_Duels.html');
    return JSON.parse(m[1]);
}

// 2. Measure uncompressed + gzipped bundle sizes (full vs engine-only)
const UI_ONLY_RE = /^(04d-about|04j-cosmetics|05-draft|08[a-z]?-|09-playtest|10-shop|11-grading|12|13|16[a-z]?-|16-startup)/;
function measureBundles(scripts) {
    let fullRaw = [], engRaw = [];
    for (const s of scripts) {
        const buf = fs.readFileSync(path.join(ROOT, 'spellslinger', s));
        fullRaw.push(buf);
        if (!UI_ONLY_RE.test(s)) engRaw.push(buf);
    }
    const fBuf = Buffer.concat(fullRaw), eBuf = Buffer.concat(engRaw);
    return {
        scriptCount: scripts.length,
        engineCount: engRaw.length,
        fullKB: Math.round(fBuf.length / 1024),
        fullGzipKB: Math.round(zlib.gzipSync(fBuf).length / 1024),
        engineKB: Math.round(eBuf.length / 1024),
        engineGzipKB: Math.round(zlib.gzipSync(eBuf).length / 1024)
    };
}

// 3. Minimal instrumented DOM shim (records every DOM/UI call site reached during gameplay)
function createHeadlessContext() {
    const domHits = new Map();
    let tracking = false;
    const hit = (api) => {
        if (!tracking) return;
        const lines = String(new Error().stack || '').split('\n').slice(2);
        const site = (lines.find(l => /spellslinger[\\/]/.test(l)) || lines[0] || '').trim().replace(/^at /, '');
        const key = `${api} @ ${site}`;
        domHits.set(key, (domHits.get(key) || 0) + 1);
    };

    const makeEl = (tag = 'div') => {
        const el = {
            tagName: String(tag).toUpperCase(),
            id: '', className: '', innerHTML: '', textContent: '', value: '', checked: false, disabled: false,
            style: { setProperty() {}, removeProperty() {}, getPropertyValue() { return ''; } }, dataset: {}, children: [],
            classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
            setAttribute() {}, getAttribute() { return null; }, removeAttribute() {},
            addEventListener() {}, removeEventListener() {},
            appendChild(c) { this.children.push(c); return c; },
            prepend(...cs) { this.children.unshift(...cs); },
            append(...cs) { this.children.push(...cs); },
            insertBefore(c) { this.children.push(c); return c; },
            removeChild() {}, remove() {}, insertAdjacentHTML() {},
            closest() { return null; }, matches() { return false; }, contains() { return false; },
            querySelector(sel) { hit('el.querySelector:' + sel); return null; },
            querySelectorAll(sel) { hit('el.querySelectorAll:' + sel); return []; },
            focus() {}, blur() {}, click() {}, scrollIntoView() {},
            getBoundingClientRect() { return { top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 }; }
        };
        return el;
    };

    const memStore = new Map();
    const storageStub = () => ({
        getItem: k => (memStore.has(k) ? memStore.get(k) : null),
        setItem: (k, v) => { memStore.set(k, String(v)); },
        removeItem: k => { memStore.delete(k); },
        clear: () => { memStore.clear(); },
        key: i => [...memStore.keys()][i] || null,
        get length() { return memStore.size; }
    });

    const byId = new Map();
    const document = {
        body: makeEl('body'),
        head: makeEl('head'),
        documentElement: makeEl('html'),
        hidden: false,
        visibilityState: 'visible',
        activeElement: null,
        getElementById(id) {
            hit('document.getElementById:' + id);
            if (!byId.has(id)) { const el = makeEl('div'); el.id = id; byId.set(id, el); }
            return byId.get(id);
        },
        querySelector(sel) { hit('document.querySelector:' + sel); return null; },
        querySelectorAll(sel) { hit('document.querySelectorAll:' + sel); return []; },
        createElement(tag) { hit('document.createElement:' + tag); return makeEl(tag); },
        createTextNode(t) { return { textContent: String(t) }; },
        addEventListener() {},
        removeEventListener() {}
    };

    const sandbox = {
        console, setTimeout, clearTimeout, setInterval, clearInterval,
        Promise, Map, Set, WeakMap, WeakSet, Symbol, Proxy, Reflect,
        Array, Object, String, Number, Boolean, RegExp, Date, Math, JSON, Error, TypeError, RangeError,
        Uint8Array, Int32Array, Float64Array, ArrayBuffer, DataView,
        URL, URLSearchParams, TextEncoder, TextDecoder, performance,
        MessageChannel, structuredClone, queueMicrotask,
        document,
        localStorage: storageStub(),
        sessionStorage: storageStub(),
        navigator: { userAgent: 'NodeHeadless/1.0', onLine: true },
        location: { href: 'http://headless.local/Spellslinger_Duels.html?autoplay', search: '?autoplay', pathname: '/Spellslinger_Duels.html', hash: '', origin: 'http://headless.local', reload() {} },
        history: { replaceState() {}, pushState() {} },
        matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
        requestAnimationFrame: fn => setTimeout(() => fn(performance.now()), 0),
        cancelAnimationFrame: id => clearTimeout(id),
        addEventListener() {}, removeEventListener() {},
        fetch: async (url) => {
            const u = String(url);
            if (u.startsWith('/tests/')) {
                const p = path.join(ROOT, u.slice(1));
                const txt = fs.readFileSync(p, 'utf8');
                return { ok: true, status: 200, text: async () => txt, json: async () => JSON.parse(txt) };
            }
            throw new Error('Unexpected fetch in headless mode: ' + u);
        },
        __LAB: true,
        __TEST: true,
        __LIVE_FAST: true
    };
    sandbox.window = sandbox;
    sandbox.self = sandbox;
    sandbox.globalThis = sandbox;
    // Storage shim (00-storage.js is normally inline in Spellslinger_Duels.html)
    const rawStore = new Map();
    sandbox.STORAGE = {
        ready: Promise.resolve(),
        get: (k, d) => (rawStore.has(k) ? rawStore.get(k) : d),
        set: (k, v) => { rawStore.set(k, v); return true; },
        remove: k => { rawStore.delete(k); },
        flush: () => Promise.resolve()
    };
    sandbox.store = sandbox.STORAGE;
    sandbox.T = { invariants: () => [] };

    const ctx = vm.createContext(sandbox);
    const load = (relPath) => {
        const full = path.join(ROOT, relPath);
        const code = fs.readFileSync(full, 'utf8');
        vm.runInContext(code, ctx, { filename: relPath });
    };

    return {
        ctx, sandbox, load,
        startTracking: () => { domHits.clear(); tracking = true; },
        stopTracking: () => { tracking = false; return domHits; },
        recordUiCall: (name) => hit('UI.' + name)
    };
}

async function main() {
    const scripts = readScriptList().filter(s => s !== '16-startup.js');
    const sizes = measureBundles(scripts);
    console.log(`Bundle sizes: full=${sizes.fullKB} KB (${sizes.fullGzipKB} KB gz, ${sizes.scriptCount} scripts) | engine-only=${sizes.engineKB} KB (${sizes.engineGzipKB} KB gz, ${sizes.engineCount} scripts)`);

    const tLoad0 = performance.now();
    const h = createHeadlessContext();
    for (const s of scripts) {
        h.load(path.join('spellslinger', s));
    }
    const loadMs = Math.round(performance.now() - tLoad0);
    const memAfterLoad = Math.round(process.memoryUsage().heapUsed / 1024 / 1024);
    console.log(`Headless script load & compile: ${loadMs} ms | heap: ${memAfterLoad} MB`);

    // Wrap UI functions to record any gameplay calls to showModal/toast/closeSheet/etc.
    ['showModal', 'closeModal', 'closeSheet', 'toast', 'menuSheet', 'showActBanner'].forEach(fn => {
        if (typeof h.sandbox[fn] === 'function') {
            h.sandbox[fn] = function () { h.recordUiCall(fn); };
        }
    });
    // Load LAB runner inside the same headless VM
    h.load('tests/lib/lab-page.js');

    // Load offline card pool
    const rawCards = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'data', 'cards_all.json'), 'utf8'));
    const fullNames = fs.readFileSync(path.join(ROOT, 'tests', 'baseline_full_cards.txt'), 'utf8')
        .split('\n').map(x => x.trim()).filter(Boolean)
        .filter(x => !['Homunculus Horde', 'Troubling Tribbles'].includes(x));
    const cardInfo = h.sandbox.LAB.load(rawCards, fullNames);
    const memAfterCards = Math.round(process.memoryUsage().heapUsed / 1024 / 1024);
    console.log(`Loaded ${cardInfo.cards} cards (${cardInfo.automated} full) in ${cardInfo.ms} ms | heap: ${memAfterCards} MB`);

    // ---- 1. Parity test against tests/baseline_lab2p.json ----
    const baseline = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'baseline_lab2p.json'), 'utf8'));
    const bySeed = new Map(baseline.map(r => [r.seed, r]));

    h.startTracking();
    let matched = 0, mismatched = 0, errors = 0;
    const diffs = [];
    const tPar0 = performance.now();
    const cpuPar0 = process.cpuUsage();

    for (let i = 0; i < N_GAMES; i++) {
        const seed = START_SEED + i;
        const r = await h.sandbox.LAB.play({ seed, kind: 'mix', la: 'normal', lb: 'normal', timeout: 30000, maxTurns: 150, stats: false });
        if (r.error || r.err || r.hang || r.stepLimit) {
            errors++;
            if (diffs.length < 10) diffs.push({ seed, err: r.error || r.err || r.hang || r.stepLimit });
            continue;
        }
        const exp = bySeed.get(seed);
        if (!exp) continue;
        if (r.winner === exp.winner && r.turns === exp.turns && r.reason === exp.reason) {
            matched++;
        } else {
            mismatched++;
            if (diffs.length < 10) diffs.push({ seed, got: { w: r.winner, t: r.turns, r: r.reason }, exp: { w: exp.winner, t: exp.turns, r: exp.reason } });
        }
    }
    const parWallMs = Math.round(performance.now() - tPar0);
    const parCpu = process.cpuUsage(cpuPar0);
    const parCpuMs = Math.round((parCpu.user + parCpu.system) / 1000);
    const domHits = h.stopTracking();

    console.log(`\n=== Parity vs baseline_lab2p.json (${N_GAMES} games, seeds ${START_SEED}..${START_SEED + N_GAMES - 1}) ===`);
    console.log(`Matched: ${matched}/${N_GAMES} | Mismatched: ${mismatched} | Errors: ${errors}`);
    console.log(`Time: ${parWallMs} ms wall (${Math.round(parWallMs / N_GAMES)} ms/game) | ${parCpuMs} ms CPU (${Math.round(parCpuMs / N_GAMES)} ms/game)`);
    if (diffs.length) console.log('Sample diffs:', JSON.stringify(diffs.slice(0, 5), null, 2));

    console.log(`\n=== DOM / UI Calls Reached During ${N_GAMES} Headless Games ===`);
    const sortedHits = [...domHits.entries()].sort((a, b) => b[1] - a[1]);
    if (!sortedHits.length) console.log('  (none!)');
    else sortedHits.slice(0, 25).forEach(([k, n]) => console.log(`  ${String(n).padStart(6)}x  ${k}`));

    // ---- 2. Heavy 4-Player Commander Pod Benchmark (Cloudflare DO sizing) ----
    if (N_PODS > 0) {
        console.log(`\n=== Heavy 4-Player Commander Pod Benchmark (${N_PODS} pods) ===`);
        let peakHeapMB = 0, peakRssMB = 0, totalCpu = 0, totalTurns = 0, maxGameCpu = 0;
        for (let p = 0; p < N_PODS; p++) {
            const c0 = process.cpuUsage(), t0 = performance.now();
            const r = await h.sandbox.LAB.play({ seed: 9001 + p, kind: 'commander', players: 4, la: 'normal', lb: 'normal', timeout: 60000, maxTurns: 120, stats: false });
            const wall = Math.round(performance.now() - t0);
            const cpu = process.cpuUsage(c0);
            const cpuMs = Math.round((cpu.user + cpu.system) / 1000);
            const mu = process.memoryUsage();
            peakHeapMB = Math.max(peakHeapMB, Math.round(mu.heapUsed / 1024 / 1024));
            peakRssMB = Math.max(peakRssMB, Math.round(mu.rss / 1024 / 1024));
            totalCpu += cpuMs;
            totalTurns += r.turns || 0;
            maxGameCpu = Math.max(maxGameCpu, cpuMs);
            console.log(`  Pod ${p + 1} (seed ${9001 + p}): ${r.turns} turns | ${wall} ms wall | ${cpuMs} ms CPU (${r.turns ? (cpuMs / r.turns).toFixed(1) : '?'} ms/turn) | winner=${r.winner} | ${r.reason || r.err || r.hang}`);
        }
        console.log(`Pod summary: avg ${(totalCpu / N_PODS).toFixed(0)} ms CPU/game, ${(totalCpu / Math.max(1, totalTurns)).toFixed(1)} ms CPU/turn, max game ${maxGameCpu} ms CPU | peak heap ${peakHeapMB} MB (RSS ${peakRssMB} MB)`);
        console.log(`Cloudflare DO reference: 128 MB isolate RAM, 30s-5min paid CPU/request, 10 MB gzipped Worker bundle.`);
    }

    const STRICT = args.includes('--strict');
    process.exit(errors === 0 && (!STRICT || mismatched === 0) ? 0 : 1);
}

main().catch(e => { console.error(e); process.exit(1); });
