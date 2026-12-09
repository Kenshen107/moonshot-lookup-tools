// Live play, step 0 (2026-12-09): two separate browser pages given the same seed and the same two decks must play the exact same game
// (same turn-by-turn state), with the real table drawing on. If this fails, lockstep live play can't work. Cards come live from Scryfall.
'use strict';
const { launch, openTestPage, installHelpers, formatChecks, printResults } = require('../lib/harness');

const LIST = ['Mountain', 'Forest', 'Island', 'Plains', 'Swamp', 'Lightning Bolt', 'Grizzly Bears', 'Llanowar Elves', 'Shock', 'Giant Growth', 'Counterspell', 'Hill Giant', 'Divination', 'Serra Angel', 'Terror', 'Wind Drake', 'Llanowar Elves', 'Pacifism', 'Coiling Oracle', 'Sol Ring', 'Cancel', 'Doom Blade', 'Elvish Mystic', 'Shivan Dragon'];
const RUN = async ({ seed, LIST }) => {
    const parsed = parseDeckText(LIST.filter((n, i) => LIST.indexOf(n) === i).map(n => (/^(Mountain|Forest|Island|Plains|Swamp)$/.test(n) ? '5 ' : '3 ') + n).join('\n'));
    const rows = await resolveDeckCards([...parsed.commander, ...parsed.main]);
    const entries = rows.filter(r => r.card).map(r => ({ card: r.card, n: r.n || 1 }));
    const mk = nm => ({ name: nm, format: 'casual', commander: null, entries, source: 'test' });
    let s = seed >>> 0;
    GAME_RNG = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    manaMode = 'auto';
    const trace = [];
    const snap = () => G.players.map(P => `${P.life}|${P.hand.length}|${P.library.length}|${P.bf.map(o => o.card.name).join(',')}|${P.gy.map(o => o.card.name).join(',')}`).join(' / ');
    const baseBegin = window.beginTurn;
    window.beginTurn = function (...a) { trace.push(`T${G.turn}:${G.active}:${snap()}`); return baseBegin.apply(this, a); };
    window.__pend = {};
    ['askYes', 'askNumber', 'pickCard', 'pickMode', 'pickModes', 'pickScry', 'actDrain', 'handTo', 'humanPay', 'runStack', 'offerPriority', 'banterStart', 'botThink', 'pickDiscardMany', 'chooseBlocksAll'].forEach(n => { const f = window[n]; if (typeof f !== 'function') return; window[n] = function (...a) { window.__pend[n] = (window.__pend[n] || 0) + 1; const r = f.apply(this, a); Promise.resolve(r).finally(() => { window.__pend[n]--; }); return r; }; });
    window.__TEST = false; // the test harness otherwise stops each turn from starting the next one
    await newGame(mk('A'), mk('B'));
    const deckOrder = G.players.map(P => P.library.map(o => o.card.name).join(',').slice(0, 80));
    const t0 = Date.now();
    while (!G.over && G.turn < 60 && Date.now() - t0 < 60000) await new Promise(r => setTimeout(r, 50));
    return { over: G.over, turns: G.turn, trace, deckOrder, log: G.log.slice(-6), phase: G.phase, active: G.active, busy: G.busy, mode: G.mode && G.mode.type, stack: G.stack.length, final: snap(), pend: Object.entries(window.__pend).filter(e => e[1] > 0) };
};

(async () => {
    const h = await launch({ profileDir: undefined });
    const A = await openTestPage(h.ctx, h.server), B = await openTestPage(h.ctx, h.server);
    const out = [];
    const ok = (label, cond, detail) => out.push([label, !!cond, detail]);
    const [ra, rb] = [await A.page.evaluate(RUN, { seed: 12345, LIST }), await B.page.evaluate(RUN, { seed: 12345, LIST })];
    ok('game finished (page A)', ra.over || ra.turns >= 8, { turns: ra.turns, phase: ra.phase, busy: ra.busy, mode: ra.mode, log: ra.log, pend: ra.pend });
    ok('same shuffled libraries', JSON.stringify(ra.deckOrder) === JSON.stringify(rb.deckOrder));
    ok('same number of turns', ra.turns === rb.turns, [ra.turns, rb.turns]);
    const firstDiff = ra.trace.findIndex((x, i) => x !== rb.trace[i]);
    ok('same state at the start of every turn', firstDiff === -1 && ra.trace.length === rb.trace.length, firstDiff === -1 ? ra.trace.length : { at: firstDiff, a: ra.trace[firstDiff], b: rb.trace[firstDiff] });
    ok('same final state', ra.final === rb.final);
    const rc = await B.page.evaluate(RUN, { seed: 999, LIST });
    ok('a different seed plays a different game', JSON.stringify(rc.trace) !== JSON.stringify(ra.trace));
    const errors = [...A.errors, ...B.errors];
    await h.close();
    process.exit(printResults('livedet', formatChecks(out), errors) ? 0 : 1);
})();
