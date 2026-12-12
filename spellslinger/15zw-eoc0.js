// Spellslinger Duels - shared engine pieces for the Edge of Eternities and Lorwyn Eclipsed Commander decks (2026-12-12; no approximations).
// Proliferate (a real choice), -1/-1 counters as an event, "commits a crime", Phyrexian mana paid with life, the colors of mana actually spent
// (sunburst, converge) and a Crystalline Crawler style mana source. Deck wordings: rules/eoc1.js, eoc2.js, ecc1.js, ecc2.js.

// ---- counters ----
const ecKindsOf = o => { const k = []; if (o.counters > 0) k.push('+1/+1'); if (o.counters < 0) k.push('-1/-1'); Object.keys(o.ctr || {}).forEach(x => { if (o.ctr[x] > 0) k.push(x); }); return k; };
const ecCount = (o, kind) => kind === '+1/+1' ? Math.max(0, o.counters) : kind === '-1/-1' ? Math.max(0, -o.counters) : ((o.ctr && o.ctr[kind]) || 0);
const ecHasCtr = o => !!o && ecKindsOf(o).length > 0;
const ecTotalCtr = o => ecKindsOf(o).reduce((a, k) => a + ecCount(o, k), 0);
// bookkeeping after -1/-1 counters were put on a creature (the engine edits `counters` directly in many places: wither damage, blight, minus effects)
function ecMinusPut(o, n, by) {
    if (!o || !(n > 0) || !G) return;
    const X = G.players[o.owner]; o.counterTurn = G.turn; if (X) X.counterTurn = G.turn;
    const P = by && by.i !== undefined ? by : X;
    if (P) P.ecPutTurn = G.turn;
    fire('minusCounters', { P: P, o, n });
}
// put n -1/-1 counters on a creature (a replacement may stop it)
function putMinus(o, n, by) {
    if (!o || !(n > 0) || !onBf(o.uid) || !isCreature(o)) return 0;
    if (cmdNoMinus(o)) { log(`${o.card.name} can't have -1/-1 counters put on it.`); return 0; }
    o.counters -= n; ecMinusPut(o, n, by); return n;
}
// give a permanent n more counters of a kind (proliferate and doubling)
function ecAddKind(o, kind, n, P) {
    if (!onBf(o.uid) || !(n > 0)) return 0;
    if (kind === '+1/+1') return putCounters(o, n, P);
    if (kind === '-1/-1') return putMinus(o, n, P);
    const m = typeof tkCounters === 'function' && kind === 'charge' ? tkCounters(o, kind, n) : addNamedCounter(o, kind, n);
    if (P) P.ecPutTurn = G.turn;
    return m;
}
// ---- proliferate (701.34): choose any number of permanents and/or players with a counter, each gets another of each kind already there ----
// returns the permanents that got counters
async function ecProliferate(P, src) {
    let times = 1;
    P.bf.filter(a => Rx(a).ecTekuthal && !lostAbilities(a)).forEach(() => { times *= 2; }); // each "proliferate twice instead" doubles
    const all = [];
    for (let k = 0; k < times; k++) {
        const perms = allPerms().filter(o => ecHasCtr(o));
        const players = G.players.filter(X => !X.out && ((X.poison || 0) > 0 || (X.energy || 0) > 0 || (X.experience || 0) > 0));
        const gain = [], who = [];
        if (P.isAI || AUTOPLAY) {
            // the computer proliferates what helps it: its own +1/+1 and other counters, its opponents' -1/-1 counters and poison
            perms.forEach(o => { const mine = o.owner === P.i, kinds = ecKindsOf(o); const good = kinds.some(kd => kd === '-1/-1' ? !mine : (kd === 'stun' || kd === 'time' ? !mine : mine)); if (good) gain.push(o); });
            players.forEach(X => { if (X === P ? (X.energy || X.experience) : X.poison > 0) who.push(X); });
        } else {
            const pool = perms.slice();
            for (let n = 0; n < 40; n++) {
                const left = pool.filter(x => !gain.includes(x)); if (!left.length) break;
                const pick = await pickCard(P, left, `${src ? src.card.name : 'Proliferate'}: choose a permanent to give another counter of each kind (${n + 1}; skip to stop)`, {});
                if (!pick) break; gain.push(pick);
            }
            for (const X of players) { const has = [(X.poison || 0) > 0 ? 'poison' : '', (X.energy || 0) > 0 ? 'energy' : '', (X.experience || 0) > 0 ? 'experience' : ''].filter(Boolean).join(' and '); if (await askYes(P, `Proliferate: give ${X.name} another ${has} counter?`, { card: src ? src.card : null })) who.push(X); }
        }
        gain.forEach(o => { if (!onBf(o.uid)) return; ecKindsOf(o).forEach(kd => ecAddKind(o, kd, 1, P)); if (!all.includes(o)) all.push(o); });
        who.forEach(X => { if ((X.poison || 0) > 0) X.poison++; if ((X.energy || 0) > 0) X.energy++; if ((X.experience || 0) > 0) X.experience++; });
        log(`${P.name} ${you(P) ? 'proliferate' : 'proliferates'}${gain.length || who.length ? ` (${[...gain.map(o => o.card.name), ...who.map(X => X.name)].join(', ')})` : ''}.`);
        sba();
    }
    return all;
}
// ---- crimes: a player commits a crime when a spell or ability they control targets an opponent, anything an opponent controls, or cards in an opponent's graveyard ----
function ecCommits(P, target) {
    if (!target || !P) return false;
    const mine = x => x === P || (x && x.i === P.i);
    const ownerOf = x => { if (x.life !== undefined) return x; if (x.owner !== undefined) { return onBf(x.uid) ? G.players[x.owner] : G.players[x.realOwner ?? x.owner]; } return null; };
    const list = [];
    if (target.p) list.push(target.p); if (target.o) list.push(target.o); if (target.item && target.item.P) list.push(target.item.P);
    if (target.multi) [].concat(target.multi).forEach(x => { if (x && (x.o || x.p)) list.push(x.o || x.p); });
    return list.some(x => { const w = x.item ? x.item.P : ownerOf(x); return !!w && !mine(w); });
}
function ecInstallStack() {
    if (!G || !G.stack || G.stack.ecInstalled) return;
    G.stack.ecInstalled = true;
    const push = G.stack.push;
    G.stack.push = function (...items) {
        items.forEach(it => { try { if (it && it.P && !it.copy && (it.kind === 'spell' || it.kind === 'trigger' || it.kind === 'ability') && ecCommits(it.P, it.target)) { it.P.ecCrimeTurn = G.turn; fire('crime', { P: it.P, item: it }); } } catch (e) { } });
        return push.apply(this, items);
    };
}
TRIG_FN.ec_oppCrime = (o, ctx) => !!ctx.P && ctx.P.i !== o.owner;
// ---- sunburst and converge: the colors of mana actually spent (06-engine.js payFor sets `colorsSpent`) ----
// "gains sunburst": Solar Array (the next artifact spell this turn) and Lux Artillery (artifact creature spells you cast)
function ecSunburstN(P, o) {
    let n = 0;
    if (Rx(o).kind === 'creature') n += P.bf.filter(a => Rx(a).ecLux && !lostAbilities(a)).length;
    if (/\bArtifact\b/.test(o.card.type) && P.ecSolar && P.ecSolar.turn === G.turn) { n += P.ecSolar.n; P.ecSolar = null; }
    return n;
}
(function () {
    const f = fire;
    fire = function (ev, ctx = {}) {
        if (G) ecInstallStack();
        if (G && ev === 'cast' && ctx.P && ctx.o && /\bArtifact\b/.test(ctx.o.card.type)) { const n = ecSunburstN(ctx.P, ctx.o); if (n > 0) ctx.o.sbN = (ctx.o.sbN || 0) + n; }
        if (G && ev === 'tapped' && ctx.mana && ctx.o && Rx(ctx.o).ecSolar && !lostAbilities(ctx.o)) { const P = G.players[ctx.o.owner]; P.ecSolar = P.ecSolar && P.ecSolar.turn === G.turn ? { turn: G.turn, n: P.ecSolar.n + 1 } : { turn: G.turn, n: 1 }; }
        return f.apply(this, arguments);
    };
    // the counters the engine puts through putCounters / addNamedCounter on behalf of a player (for "if you put a counter on a creature this turn")
    const pc = putCounters;
    putCounters = function (o, n, by) { const r = pc.apply(this, arguments); if (r > 0 && o && G) { const P = by && by.i !== undefined ? by : G.players[o.owner]; if (P) P.ecPutTurn = G.turn; } return r; };
})();
// ---- Phyrexian mana, and counters spent as mana (Crystalline Crawler) ----
(function () {
    const base = planPayment;
    const combosOf = (arr, k) => k === 0 ? [[]] : arr.flatMap((x, i) => combosOf(arr.slice(i + 1), k - 1).map(c => [x, ...c]));
    planPayment = function (P, cost, extra = 0, exclude = null, opts = {}) {
        let r = base.apply(this, arguments);
        if (r || !P || !cost || opts.poolOnly) return r;
        // Phyrexian: each {X/P} symbol is paid with mana or with 2 life; the computer and Auto-pay use mana when they can and life when they can't
        if (cost.phy && cost.phy.length) {
            for (let k = 1; k <= Math.min(3, cost.phy.length); k++) {
                if (P.life <= 2 * k) break;
                for (const set of combosOf(cost.phy.map((c, i) => i), k)) {
                    const c2 = { ...cost, phy: cost.phy.filter((c, i) => !set.includes(i)) };
                    set.forEach(i => { c2[cost.phy[i]] = Math.max(0, c2[cost.phy[i]] - 1); });
                    const plan = base.call(this, P, c2, extra, exclude, opts);
                    if (plan) return plan.concat(set.map(() => ({ pool: true, color: 'P:life', phyLife: 2 })));
                }
            }
        }
        // Crystalline Crawler: each +1/+1 counter removed is one mana of any color
        if (!opts.virt) {
            const cr = P.bf.filter(a => Rx(a).ecCrawlerMana && a.counters > 0 && !lostAbilities(a));
            const total = cr.reduce((a, x) => a + x.counters, 0);
            for (let k = 1; k <= Math.min(4, total); k++) {
                const virt = Array.from({ length: k }, () => [...COLORS]);
                const plan = base.call(this, P, cost, extra, exclude, { ...opts, virt });
                if (!plan) continue;
                const left = cr.map(x => ({ x, n: x.counters })); let ok = true;
                const out = plan.map(s => { if (!s.virtual) return s; const c = left.find(z => z.n > 0); if (!c) { ok = false; return s; } c.n--; return { pool: true, color: s.color, ecCrawler: c.x }; });
                if (ok) return out;
            }
        }
        return r;
    };
    const ts = tapSource;
    tapSource = function (P, s) {
        if (s && s.phyLife) { P.life -= 2; log(`${P.name} ${you(P) ? 'pay' : 'pays'} 2 life for a Phyrexian mana symbol.`); return; }
        if (s && s.ecCrawler) { const o = s.ecCrawler; if (o.counters > 0) { o.counters--; log(`A +1/+1 counter is removed from ${o.card.name}: one mana of any color.`); sba(); } return; }
        const r = ts.apply(this, arguments);
        if (s && s.uid !== undefined && !s.pool) {
            const R = Rx(s);
            if (R.ecHatchery && onBf(s.uid)) addNamedCounter(s, 'hatchling', 1);
            if (R.ecChanneler && onBf(s.uid) && s.counters < 0) { s.counters += 1; log(`A -1/-1 counter is removed from ${s.card.name}.`); }
        }
        return r;
    };
    // a creature that can only make mana while it has a -1/-1 counter (Channeler Initiate)
    const mo = manaOf;
    manaOf = function (o) { const m = mo.apply(this, arguments); if (m && o && o.card && Rx(o).ecChanneler && !(o.counters < 0)) return null; return m; };
})();

// ---- Dredge (702.52): if you would draw a card, you may mill N cards instead; if you do, return the dredge card from your graveyard to your hand ----
// A replacement effect: a person is asked at the draw step and for every draw effect (06-engine.js asks before drawCards); the computer decides inside drawCards, so it dredges at any draw.
// Draws done by special routines for a person (a mass draw such as Wheel of Fortune) don't offer it: those code paths are synchronous.
const ecDredgeCards = P => (P.library && P.gy ? P.gy.filter(c => Rx(c).dredge > 0 && P.library.length >= Rx(c).dredge) : []);
function ecDoDredge(P, c) {
    const n = Rx(c).dredge; const milled = P.library.splice(-n).reverse(); P.gy.push(...milled); milled.forEach(m => { m.toGyTurn = G.turn; });
    pull(P.gy, c); P.hand.push(c);
    log(`${P.name} ${you(P) ? 'dredge' : 'dredges'} ${c.card.name}: ${you(P) ? 'mill' : 'mills'} ${milled.length} card${milled.length === 1 ? '' : 's'} instead of drawing and ${you(P) ? 'return' : 'returns'} it to ${you(P) ? 'your' : 'their'} hand.`);
}
function ecDredgeAI(P) {
    const opts = ecDredgeCards(P); if (!opts.length) return null;
    const c = opts.slice().sort((a, b) => Rx(a).dredge - Rx(b).dredge)[0];
    // the computer dredges when it has cards to spare and the library can afford it
    return P.library.length >= Rx(c).dredge + 14 && P.hand.length >= 4 ? c : null;
}
async function ecDredgePrompt(P, n) {
    if (!Number.isFinite(n) || n <= 0) return n;
    let left = n;
    for (let k = 0; k < n; k++) {
        if (P.out || !G || G.phase === 'setup') break;
        const opts = ecDredgeCards(P); if (!opts.length) break;
        const pick = await pickCard(P, opts, `Dredge: instead of drawing, mill ${Rx(opts[0]).dredge} card${Rx(opts[0]).dredge === 1 ? '' : 's'} and return a dredge card to your hand (skip to draw normally)`, { optional: true });
        if (!pick) break;
        ecDoDredge(P, pick); left--;
    }
    return left;
}

// "the number of artifacts your opponents control" (Avalanche of Sector 7's power; fic2 read it but nothing could count it, which hung games in the lab)
COUNT_EXTRA.push([/^the number of artifacts your opponents control$/, () => o => foes(G.players[o.owner]).reduce((n, F) => n + F.bf.filter(x => /\bArtifact\b/.test(x.card.type)).length, 0)]);
