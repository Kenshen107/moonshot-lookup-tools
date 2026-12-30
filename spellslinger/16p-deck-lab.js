// =====================================================================
// Spellslinger Duels — The Deck Lab (2026-12-14)
// Empirical deck testing powered by the real rules engine:
//   1. Turn-4 Auto-Goldfish & Mana Stress-Tester (200 seeded hands in <120ms)
//   2. Live Engine Auto-Gauntlet (real AI vs AI matches with MVP & Dead-Card telemetry)
//   3. Seeded A/B Card Swap Tester ("Should I cut X for Y?" on identical seeds + 1-click apply)
// Lives inside the Deckbuilder's Stats & Math tab (#mxDeckLab).
// =====================================================================
(function () {
    const LAB = {
        tab: 'stress',          // 'stress' | 'gauntlet' | 'ab'
        stress: null,           // last stress-test result
        stressSig: '',          // deck signature for last stress result
        gauntlet: null,         // last gauntlet result
        gauntletRunning: false,
        gauntletStop: false,
        gauntletProg: null,     // { i, total, oppName, turn }
        gauntletCount: 5,
        gauntletOpp: 'verified', // 'verified' | 'saved:<idx>'
        abCut: '',              // card id to cut
        abAdd: '',              // card id to add
        abRes: null,            // last A/B comparison
        tuneRes: null,          // last Mana Auto-Tuner result
        tuneSig: ''             // deck sig for last Mana Auto-Tuner
    };

    const freshSeed = () => Math.floor(Math.random() * 2147483646) + 1; // lab seeds only, never a rule
    const COLS = ['W', 'U', 'B', 'R', 'G'];
    const COL_NAME = { W: 'White', U: 'Blue', B: 'Black', R: 'Red', G: 'Green' };

    function labRng(seed) {
        let a = (seed >>> 0) || 1;
        return function () {
            a |= 0; a = (a + 0x6D2B79F5) | 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    function deckSig(d) {
        if (!d) return '';
        const ks = Object.keys(d.cards || {}).sort().map(k => `${k}:${d.cards[k]}`).join(',');
        return `${d.format}|${d.commander || ''}|${d.commander2 || ''}|${ks}`;
    }

    function labStoreKey(d) { return d && d.name ? `deckLab:${d.name}` : ''; }
    function loadSavedGauntlet(d) {
        if (!d || !d.name || typeof store === 'undefined') return null;
        if (LAB.gauntlet && LAB.gauntlet.deckName === d.name) return LAB.gauntlet;
        const saved = store.get(labStoreKey(d), null);
        if (saved && saved.played) { LAB.gauntlet = saved; return saved; }
        return null;
    }
    function saveGauntlet(d, data) {
        if (!d || !d.name || typeof store === 'undefined') return;
        try { store.set(labStoreKey(d), data); } catch (e) { /* storage full */ }
    }

    // ---- Totals that build up run after run (simulated games) and game after game (your own) ----
    const blankTotals = () => ({ played: 0, wins: 0, losses: 0, draws: 0, turns: 0, winTurns: 0, screw: 0, placeSum: 0, placed: 0, cmdSum: 0, cmdGames: 0 });
    function addGame(t, g) {
        t.tot.played++; t.tot[g.res === 'W' ? 'wins' : g.res === 'L' ? 'losses' : 'draws']++;
        t.tot.turns += g.turns; if (g.res === 'W') t.tot.winTurns += g.turns;
        if (g.screw) t.tot.screw++;
        if (g.place) { t.tot.placeSum += g.place; t.tot.placed++; }
        if (g.cmdTurn) { t.tot.cmdSum += g.cmdTurn; t.tot.cmdGames++; }
        const names = new Set([...g.seen, ...g.cast, ...g.stranded]);
        names.forEach(name => {
            const c = t.cards[name] || (t.cards[name] = { seen: 0, cast: 0, stranded: 0, winsWhenCast: 0 });
            c.seen++;
            if (g.cast.has(name)) { c.cast++; if (g.res === 'W') c.winsWhenCast++; }
            if (g.stranded.has(name)) c.stranded++;
        });
    }
    // Drawn and left in hand often: at least 4 in 10 of the games it showed up
    const isDeadCard = (c, played) => c.stranded >= (played >= 5 ? 2 : 1) && c.stranded / Math.max(1, c.seen) >= 0.4;
    function cardLists(t) {
        const n = t.tot.played, rate = n ? t.tot.wins / n : 0;
        const all = Object.entries(t.cards).map(([name, c]) => ({ name, ...c, cmc: ([...CARDS.values()].find(x => x.name === name) || {}).cmc || 0 }));
        const mvps = all.filter(c => c.cast >= (n >= 8 ? 3 : 1) && c.winsWhenCast > 0)
            .sort((a, b) => (b.winsWhenCast + 1) / (b.cast + 3) - (a.winsWhenCast + 1) / (a.cast + 3) || b.cast - a.cast).slice(0, 5);
        const deadCards = all.filter(c => isDeadCard(c, n)).sort((a, b) => b.stranded / b.seen - a.stranded / a.seen || b.stranded - a.stranded || b.cmc - a.cmc).slice(0, 8);
        // Cast often but the deck does clearly worse in those games than usual (needs a fair number of casts to mean anything)
        const weakCards = all.filter(c => c.cast >= 5 && c.winsWhenCast / c.cast <= rate - 0.15).sort((a, b) => a.winsWhenCast / a.cast - b.winsWhenCast / b.cast || b.cast - a.cast).slice(0, 5);
        return { all, mvps, deadCards, weakCards };
    }
    // The numbers the screen shows, worked out from the running totals
    function viewOf(t) {
        const x = t.tot, one = v => Math.round(v * 10) / 10, { all, mvps, deadCards, weakCards } = cardLists(t);
        const cardMap = {}; all.forEach(c => { cardMap[c.name] = { seen: c.seen, cast: c.cast, stranded: c.stranded, winsWhenCast: c.winsWhenCast, cmc: c.cmc }; });
        return {
            ...t, played: x.played, wins: x.wins, losses: x.losses, draws: x.draws,
            winRate: x.played ? Math.round((x.wins / x.played) * 100) : 0,
            avgTurns: x.played ? one(x.turns / x.played) : 0, avgWinTurn: x.wins ? one(x.winTurns / x.wins) : null,
            avgPlace: x.placed ? one(x.placeSum / x.placed) : null,
            cmdTurn: x.cmdGames ? one(x.cmdSum / x.cmdGames) : null, cmdGames: x.cmdGames,
            screwPct: x.played ? Math.round((x.screw / x.played) * 100) : 0,
            threats: Object.entries(t.threats || {}).map(([name, v]) => ({ name, ...v })).sort((a, b) => b.games - a.games || b.hits - a.hits).slice(0, 5),
            mvps, deadCards, weakCards, cardMap
        };
    }

    // ---- Your real games: which cards sat dead when you were the one playing ----
    const realKey = name => `deckLabReal:${(typeof accounts !== 'undefined' && accounts.current) || ''}:${name}`;
    const loadReal = d => (d && d.name && typeof store !== 'undefined' ? store.get(realKey(d.name), null) : null);
    // A person at seat 0 on this device: not a simulation, not a game on one device or online (there the hand isn't known here)
    const personGame = () => typeof G !== 'undefined' && G && G.players && G.players[0] && !G.players[0].isAI && !G.hotseat && !AUTOPLAY && !window.__DECKLAB_SILENT;
    const handCards = P => P.hand.filter(o => !/\bLand\b/.test((o.card && o.card.type) || '')).map(o => o.card.name);
    const seenCards = P => [...P.hand, ...P.bf, ...P.gy, ...(P.exile || [])].filter(o => o.card && !o.token).map(o => o.card.name);
    function recordReal(winner) {
        const r = G.dl; if (!r || r.done || !personGame()) return;
        r.done = true;
        if (r.turns < 4) return; // a quick concede says nothing about the cards
        if (!(profile.decks || []).some(x => x.name === r.name)) return;
        const P0 = G.players[0];
        const t = store.get(realKey(r.name), null) || { tot: blankTotals(), cards: {} };
        addGame(t, {
            res: winner === 0 ? 'W' : winner === null || winner === undefined ? 'D' : 'L', turns: r.turns,
            seen: new Set([...r.seen, ...seenCards(P0)]), cast: r.cast, stranded: new Set(r.stranded || handCards(P0))
        });
        try { store.set(realKey(r.name), t); } catch (e) { /* storage full */ }
    }
    {
        const ng = newGame, cs = castSpell, bt = beginTurn, el = eliminate, eg = endGame;
        newGame = function (myDeck) {
            const p = ng.apply(this, arguments);
            if (G && myDeck) G.dl = { name: myDeck.name, cast: new Set(), seen: new Set(), stranded: null, turns: 0, done: false };
            return p;
        };
        beginTurn = function () { if (G && G.dl && G.active === 0 && !G.over && personGame()) G.dl.turns++; return bt.apply(this, arguments); };
        castSpell = async function (P, o) {
            const r = await cs.apply(this, arguments);
            if (G && G.dl && personGame() && P.i === 0 && o && o.card && !/\bLand\b/.test(o.card.type || '') && !P.hand.includes(o)) G.dl.cast.add(o.card.name);
            return r;
        };
        eliminate = function (P) {
            if (G && G.dl && !P.out && P.i === 0 && personGame()) { G.dl.stranded = handCards(P); seenCards(P).forEach(n => G.dl.seen.add(n)); }
            return el.apply(this, arguments);
        };
        endGame = function (winner) {
            const first = G && !G.over;
            const r = eg.apply(this, arguments);
            if (first && G && G.over) { try { recordReal(winner); } catch (e) { console.warn('Deck Lab real game', e); } }
            return r;
        };
    }

    // ---- Game recorder: notable plays are measured from what a spell, attack or knockout actually changed ----
    // (the game log keeps only its last 80 lines, so reading it missed almost the whole game)
    const nameShort = n => String(n || '').split(',')[0];
    const isLandCard = o => /\bLand\b/.test((o.card && o.card.type) || '');
    function labSnapshot() {
        return G.players.map(X => ({
            life: X.life, hand: X.hand.length,
            perms: new Map(X.bf.filter(o => !isLandCard(o)).map(o => [o.uid, { name: o.card.name, creature: isCreature(o), pow: isCreature(o) ? Math.max(0, pow(o)) : 0, cmd: !!o.isCommander }]))
        }));
    }
    function labRemoved(before, after) {
        const still = new Set(); after.forEach(x => x.perms.forEach((v, uid) => still.add(uid)));
        const out = []; before.forEach((x, seat) => x.perms.forEach((v, uid) => { if (!still.has(uid)) out.push({ ...v, seat }); }));
        return out;
    }
    const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

    function labRecorder(gameNum, onTurn) {
        const rec = { events: [], cast: new Set(), seen: new Set(), stranded: null, landsT4: null, mine: 0, cmdTurn: null, place: null, outBy: '', threats: new Map(), game: null };
        const who = i => (i === 0 ? 'You' : nameShort(G.players[i].name));
        const add = (seat, tag, icon, text, score) => rec.events.push({ game: gameNum, turn: Math.max(1, rec.mine), seat, tag, icon, text, score });
        const live = () => rec.game && G === rec.game && !G.over;
        const lands = X => X.bf.filter(isLandCard).length;
        const threat = (name, n) => rec.threats.set(name, (rec.threats.get(name) || 0) + n);
        const look = () => {
            const P0 = G.players[0]; if (!P0 || P0.out) return;
            [...P0.hand, ...P0.bf, ...P0.gy, ...(P0.exile || [])].forEach(o => { if (o && o.card && !o.token) rec.seen.add(o.card.name); });
            if (rec.cmdTurn === null) { const c = P0.bf.find(o => o.isCommander); if (c) { rec.cmdTurn = Math.max(1, rec.mine); add(0, 'Commander', '👑', `${c.card.name} hit the battlefield`, 45); } }
        };
        rec.note = look;

        // What one resolving spell or ability did
        const measure = (c, name, before, after) => {
            const gone = labRemoved(before, after), theirs = gone.filter(x => x.seat !== c), mine = gone.filter(x => x.seat === c);
            if (theirs.length >= 3) add(c, 'Board wipe', '💥', `${who(c)} used ${name}: removed ${plural(theirs.length, 'opposing permanent')}${mine.length ? ` (and ${mine.length} of their own)` : ''}`, 70 + Math.min(20, theirs.length * 2) + (c === 0 ? 5 : 0));
            else if (theirs.some(x => x.cmd)) { const x = theirs.find(y => y.cmd); add(c, 'Commander answered', '🎯', `${who(c)} removed ${x.name} (${x.seat === 0 ? 'your' : who(x.seat) + "'s"} commander) with ${name}`, x.seat === 0 || c === 0 ? 82 : 58); }
            else if (theirs.length && (c === 0 || theirs.some(x => x.seat === 0))) { const x = theirs.slice().sort((a, b) => b.pow - a.pow)[0]; add(c, 'Removal', '🎯', `${who(c)} removed ${x.seat === 0 ? 'your ' : ''}${x.name} with ${name}`, 55 + Math.min(20, x.pow * 2)); }
            if (c !== 0) theirs.filter(x => x.seat === 0).forEach(() => threat(name, 1));
            const fresh = [...after[c].perms].filter(([uid]) => !before[c].perms.has(uid)).map(([, v]) => v).filter(v => v.creature);
            const power = fresh.reduce((a, v) => a + v.pow, 0);
            if (fresh.length >= 4 || power >= 10) add(c, 'Board surge', '⚡', `${who(c)} got ${plural(fresh.length, 'creature')} (${power} power) from ${name}`, 55 + Math.min(30, power) + (c === 0 ? 5 : 0));
            const drawn = after[c].hand - before[c].hand;
            if (drawn >= 3) add(c, 'Card draw', '📚', `${who(c)} netted ${plural(drawn, 'card')} with ${name}`, 48 + Math.min(20, drawn * 3) + (c === 0 ? 8 : 0));
            after.forEach((x, seat) => {
                const lost = before[seat].life - x.life;
                if (seat !== c && lost >= 8) add(c, 'Burn / drain', '🔥', `${name} took ${lost} life from ${seat === 0 ? 'you' : who(seat)}`, 65 + Math.min(30, lost));
                if (seat === 0 && c !== 0 && lost >= 5) threat(name, 1);
            });
        };

        const base = { beginTurn, castSpell, resolveTop, combatDamage, eliminate };
        let prevActive = null;
        beginTurn = async function () {
            if (!live()) return base.beginTurn.apply(this, arguments);
            if (prevActive === 0 && rec.mine === 4 && rec.landsT4 === null) rec.landsT4 = lands(G.players[0]);
            if (G.active === 0) rec.mine++;
            prevActive = G.active;
            look(); onTurn(rec.mine);
            await new Promise(r => setTimeout(r, 0)); // let the page draw the progress bar and hear the Stop button
            if (!live()) return;
            return base.beginTurn.apply(this, arguments);
        };
        castSpell = async function (P, o) {
            const r = await base.castSpell.apply(this, arguments);
            if (live() && P.i === 0 && o && o.card && !isLandCard(o) && !P.hand.includes(o)) { rec.cast.add(o.card.name); rec.seen.add(o.card.name); }
            return r;
        };
        resolveTop = async function () {
            const item = live() ? G.stack[G.stack.length - 1] : null;
            if (!item || !item.P) return base.resolveTop.apply(this, arguments);
            const before = labSnapshot(), under = G.stack.slice(0, -1);
            const r = await base.resolveTop.apply(this, arguments);
            if (G !== rec.game) return r;
            const name = item.name || (item.o && item.o.card && item.o.card.name) || 'an ability';
            under.filter(x => x.kind === 'spell' && !G.stack.includes(x) && x.P !== item.P).forEach(x => {
                add(item.P.i, 'Counterspell', '🚫', `${who(item.P.i)} stopped ${x.P.i === 0 ? 'your ' : who(x.P.i) + "'s "}${x.name} with ${name}`, x.P.i === 0 || item.P.i === 0 ? 68 : 45);
                if (x.P.i === 0) threat(name, 1);
            });
            measure(item.P.i, name, before, labSnapshot()); look();
            return r;
        };
        combatDamage = function (A) {
            if (!live() || !A) return base.combatDamage.apply(this, arguments);
            const before = labSnapshot(), attackers = (G.attackers || []).map(u => onBf(u)).filter(Boolean).map(o => o.card.name);
            const r = base.combatDamage.apply(this, arguments);
            if (G !== rec.game) return r;
            const after = labSnapshot(), hits = [];
            let total = 0;
            after.forEach((x, seat) => { const lost = before[seat].life - x.life; if (seat !== A.i && lost > 0) { total += lost; hits.push(`${seat === 0 ? 'you' : who(seat)} ${lost}`); } });
            const names = [...new Set(attackers)];
            if (total >= 10) add(A.i, 'Big swing', '⚔️', `${who(A.i)} attacked for ${total} (${hits.join(', ')}) with ${names.slice(0, 3).join(', ')}${names.length > 3 ? ` +${names.length - 3} more` : ''}`, 62 + Math.min(30, total) + (A.i === 0 ? 5 : 0));
            if (A.i !== 0 && before[0].life - after[0].life >= 5) names.slice(0, 3).forEach(n => threat(n, 1));
            const dead = labRemoved(before, after).filter(x => x.creature);
            if (dead.length >= 4) add(A.i, 'Bloody combat', '🩸', `${plural(dead.length, 'creature')} died when ${who(A.i)} attacked`, 50 + dead.length * 2);
            return r;
        };
        eliminate = function (P, reason) {
            if (!rec.game || G !== rec.game || P.out) return base.eliminate.apply(this, arguments);
            const left = G.players.filter(X => !X.out && X !== P).length;
            const on = G.active === P.i ? 'their own turn' : G.active === 0 ? 'your turn' : `${who(G.active)}'s turn`;
            add(P.i, 'Knockout', '💀', `${P.i === 0 ? 'You were' : who(P.i) + ' was'} knocked out on ${P.i === 0 && G.active === 0 ? 'your own turn' : on}: ${reason}`, P.i === 0 || G.active === 0 ? 95 : 75);
            if (P.i === 0) {
                look();
                rec.stranded = P.hand.filter(o => !isLandCard(o)).map(o => o.card.name);
                if (rec.landsT4 === null) rec.landsT4 = lands(P);
                rec.place = left + 1;
                rec.outBy = `${G.active === 0 ? '' : who(G.active) + ': '}${reason}`;
            }
            const r = base.eliminate.apply(this, arguments);
            if (P.i === 0 && left >= 2 && !G.over) endGame(null, `You were knocked out (${reason})`); // the rest of the pod doesn't tell you anything about your deck
            return r;
        };
        rec.restore = () => { beginTurn = base.beginTurn; castSpell = base.castSpell; resolveTop = base.resolveTop; combatDamage = base.combatDamage; eliminate = base.eliminate; };
        return rec;
    }

    // The best few plays of one game, at most two of a kind, so one wide board can't fill the list
    function pickPlays(events, max) {
        const kinds = {}, seen = new Set();
        return events.slice().sort((a, b) => b.score - a.score).filter(e => {
            if (seen.has(e.text) || (kinds[e.tag] || 0) >= 2) return false;
            seen.add(e.text); kinds[e.tag] = (kinds[e.tag] || 0) + 1; return true;
        }).slice(0, max);
    }

    // Parse exact colored pip requirements for a card (e.g. {2}{U}{U} -> { total: 4, req: { U: 2 } })
    function parsePips(card) {
        const req = { W: 0, U: 0, B: 0, R: 0, G: 0 };
        const cost = String(card.cost || '');
        const syms = cost.match(/\{[^}]+\}/g) || [];
        let colored = 0;
        for (const s of syms) {
            const inner = s.slice(1, -1);
            if (inner.length === 1 && req[inner] !== undefined) { req[inner]++; colored++; }
            else if (inner.includes('/')) {
                // Hybrid or Phyrexian: count first color if both are colors (conservative)
                const parts = inner.split('/').filter(p => req[p] !== undefined);
                if (parts.length === 1 && !inner.includes('P')) { req[parts[0]]++; colored++; }
            }
        }
        return { cmc: Math.max(colored, Number(card.cmc) || 0), req, colored };
    }

    // Classify a card for fast Turn-4 simulation using the real rulesFor() parser
    function classifyCard(c) {
        const R = typeof rulesFor === 'function' ? rulesFor(c) : { kind: /\bLand\b/.test(c.type || '') ? 'land' : 'other' };
        const isLand = R.kind === 'land' || /\bLand\b/.test(c.type || '');
        const pips = parsePips(c);
        let prod = [];
        if (R.mana && Array.isArray(R.mana.colors) && R.mana.colors.length) prod = R.mana.colors.slice();
        else if (isLand) {
            const t = (c.type || '') + ' ' + (c.text || '');
            if (/\bPlains\b|\{W\}/.test(t)) prod.push('W');
            if (/\bIsland\b|\{U\}/.test(t)) prod.push('U');
            if (/\bSwamp\b|\{B\}/.test(t)) prod.push('B');
            if (/\bMountain\b|\{R\}/.test(t)) prod.push('R');
            if (/\bForest\b|\{G\}/.test(t)) prod.push('G');
            if (/any color/i.test(t)) prod = COLS.slice();
            if (!prod.length) prod = ['C'];
        }
        const entersTapped = isLand && /enters (?:the battlefield )?tapped/i.test(c.text || '') && !/unless|pay 2 life/i.test(c.text || '');
        const isRamp = !isLand && pips.cmc <= 3 && (!!R.mana || /search your library for a(?: basic)? land/i.test(c.text || ''));
        const rampAmt = isRamp ? ((R.mana && R.mana.amount) || 1) : 0;
        const rampCols = isRamp ? (prod.length ? prod : ['C']) : [];
        return {
            id: c.id, name: c.name, isLand, entersTapped,
            cmc: pips.cmc, req: pips.req,
            prod, isRamp, rampAmt, rampCols,
            isSpell: !isLand,
            // A land on the back of a spell (MDFC): the simulated player may play it as its land for the turn
            landBack: typeof cfLandBack === 'function' && cfLandBack(c) ? { prod: cfBackLandColors(c), entersTapped: /enters (?:the battlefield )?tapped/i.test(c.back.text || '') && !/unless|pay 3 life|pay 2 life/i.test(c.back.text || '') } : null
        };
    }

    // Check if current mana sources can pay a card's cost
    function canCast(card, sources, totalMana) {
        if (totalMana < card.cmc) return { ok: false, reason: 'mana' };
        const missing = [];
        for (const col of COLS) {
            if (card.req[col] > 0 && (sources[col] || 0) < card.req[col]) missing.push(col);
        }
        if (missing.length) return { ok: false, reason: 'color', missing };
        return { ok: true };
    }

    function expandDeck(d, swaps) {
        const map = { ...(d.cards || {}) };
        if (swaps) {
            if (swaps.cut && map[swaps.cut]) {
                map[swaps.cut]--;
                if (map[swaps.cut] <= 0) delete map[swaps.cut];
            }
            if (swaps.add) map[swaps.add] = (map[swaps.add] || 0) + 1;
        }
        const list = [];
        Object.entries(map).forEach(([id, n]) => {
            const c = CARDS.get(id);
            if (!c) return;
            const info = classifyCard(c);
            for (let i = 0; i < n; i++) list.push(info);
        });
        const cmd = d.commander && CARDS.get(d.commander) ? classifyCard(CARDS.get(d.commander)) : null;
        return { list, cmd, format: d.format };
    }

    // ---- TOOL 1: Turn-4 Auto-Goldfish & Mana Stress-Tester ----
    function runStressTest(d, opts = {}) {
        const trials = opts.trials || 200;
        const baseSeed = opts.seed || 20261214;
        const { list, cmd, format } = expandDeck(d, opts.swaps);
        if (list.length < 10) return null;

        const freeFirstMull = format === 'commander';
        let keepFirst = 0, totalMulls = 0, onCurveT3 = 0, onCurveT4 = 0;
        let colorScrewedGames = 0, manaScrewedGames = 0, cmdOnCurve = 0, cmdEligible = 0;
        let totalPlaysByT4 = 0;
        const turnManaSum = [0, 0, 0, 0];
        const turnCastSum = [0, 0, 0, 0];
        const colorShortCounts = { W: 0, U: 0, B: 0, R: 0, G: 0 };

        for (let t = 0; t < trials; t++) {
            const rng = labRng(baseSeed + t * 7919);
            const shuffle = (arr) => {
                const a = arr.slice();
                for (let i = a.length - 1; i > 0; i--) {
                    const j = Math.floor(rng() * (i + 1));
                    const tmp = a[i]; a[i] = a[j]; a[j] = tmp;
                }
                return a;
            };

            let mulls = 0, lib = [], hand = [];
            for (let attempt = 0; attempt <= 2; attempt++) {
                lib = shuffle(list);
                hand = lib.splice(0, 7);
                const lands = hand.filter(c => c.isLand || c.landBack).length;
                if ((lands >= 2 && lands <= 5) || attempt === 2) {
                    if (attempt === 0) keepFirst++;
                    break;
                }
                mulls++;
            }
            totalMulls += mulls;
            const toBottom = freeFirstMull ? Math.max(0, mulls - 1) : mulls;
            for (let b = 0; b < toBottom && hand.length > 1; b++) {
                // Bottom highest-CMC nonland, or excess land if >4 lands
                const lands = hand.filter(c => c.isLand);
                let idx = -1;
                if (lands.length > 4) idx = hand.findIndex(c => c.isLand);
                else {
                    let maxCmc = -1;
                    hand.forEach((c, i) => { if (!c.isLand && c.cmc > maxCmc) { maxCmc = c.cmc; idx = i; } });
                }
                if (idx < 0) idx = hand.length - 1;
                lib.push(hand.splice(idx, 1)[0]);
            }

            const sources = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 };
            let landsInPlay = 0, extraMana = 0, playsByT4 = 0;
            let hadColorScrew = false, cmdCast = false;
            const cmdTurnTarget = cmd ? Math.max(2, Math.min(4, Math.round(cmd.cmc))) : 0;
            if (cmd && cmd.cmc <= 5) cmdEligible++;

            for (let turn = 1; turn <= 4; turn++) {
                if (turn > 1 && lib.length) hand.push(lib.shift());
                // Play best land (prefer untapped land that fills missing color)
                const landIdx = hand.findIndex(c => c.isLand && !c.entersTapped);
                const anyLandIdx = landIdx >= 0 ? landIdx : hand.findIndex(c => c.isLand);
                let tappedPenalty = 0;
                // No real land to play: use a spell with a land on the back (the cheapest one, keeping the big spells)
                const mdfcIdx = anyLandIdx >= 0 ? -1 : hand.reduce((b, c, i) => c.landBack && (b < 0 || c.cmc < hand[b].cmc) ? i : b, -1);
                if (anyLandIdx >= 0 || mdfcIdx >= 0) {
                    const card = hand.splice(anyLandIdx >= 0 ? anyLandIdx : mdfcIdx, 1)[0], L = card.isLand ? card : card.landBack;
                    landsInPlay++;
                    if (L.entersTapped) tappedPenalty = 1;
                    L.prod.forEach(col => { if (sources[col] !== undefined) sources[col]++; });
                }
                let avail = Math.max(0, landsInPlay + extraMana - tappedPenalty);
                turnManaSum[turn - 1] += landsInPlay + extraMana;

                // Greedily cast playable spells (prioritize ramp first, then highest CMC <= avail)
                let castsThisTurn = 0;
                let progressed = true;
                while (progressed) {
                    progressed = false;
                    const candidates = hand
                        .map((c, idx) => ({ c, idx }))
                        .filter(x => x.c.isSpell && x.c.cmc <= avail);
                    // Check color screw on affordable spells
                    for (const x of candidates) {
                        const chk = canCast(x.c, sources, avail);
                        if (!chk.ok && chk.reason === 'color') {
                            hadColorScrew = true;
                            chk.missing.forEach(m => { colorShortCounts[m]++; });
                        }
                    }
                    const castable = candidates.filter(x => canCast(x.c, sources, avail).ok);
                    if (!castable.length) break;
                    castable.sort((a, b) => (b.c.isRamp - a.c.isRamp) || (b.c.cmc - a.c.cmc));
                    const pick = castable[0];
                    hand.splice(pick.idx, 1);
                    avail -= pick.c.cmc;
                    castsThisTurn++;
                    playsByT4++;
                    if (pick.c.isRamp) {
                        extraMana += pick.c.rampAmt;
                        pick.c.rampCols.forEach(col => { if (sources[col] !== undefined) sources[col]++; });
                    }
                    progressed = true;
                }
                if (cmd && !cmdCast && turn >= cmdTurnTarget && canCast(cmd, sources, landsInPlay + extraMana - tappedPenalty).ok) {
                    cmdCast = true;
                }
                turnCastSum[turn - 1] += castsThisTurn;
                if (turn === 3 && (landsInPlay + extraMana) >= 3) onCurveT3++;
                if (turn === 4 && (landsInPlay + extraMana) >= 4) onCurveT4++;
            }
            if (landsInPlay <= 2) manaScrewedGames++;
            if (hadColorScrew) colorScrewedGames++;
            if (cmdCast) cmdOnCurve++;
            totalPlaysByT4 += playsByT4;
        }

        const pct = (v, n = trials) => Math.round((v / n) * 1000) / 10;
        const worstColor = COLS
            .map(c => ({ c, n: colorShortCounts[c] }))
            .filter(x => x.n > 0)
            .sort((a, b) => b.n - a.n);

        return {
            trials,
            keepFirstPct: pct(keepFirst),
            avgMulls: Math.round((totalMulls / trials) * 100) / 100,
            onCurveT3Pct: pct(onCurveT3),
            onCurveT4Pct: pct(onCurveT4),
            manaScrewPct: pct(manaScrewedGames),
            colorScrewPct: pct(colorScrewedGames),
            cmdName: cmd ? cmd.name : '',
            cmdCmc: cmd ? cmd.cmc : 0,
            cmdOnCurvePct: cmdEligible ? pct(cmdOnCurve, cmdEligible) : null,
            avgPlaysByT4: Math.round((totalPlaysByT4 / trials) * 100) / 100,
            avgManaByTurn: turnManaSum.map(v => Math.round((v / trials) * 100) / 100),
            avgCastByTurn: turnCastSum.map(v => Math.round((v / trials) * 100) / 100),
            worstColor
        };
    }

    // ---- TOOL 2: Live Engine Auto-Gauntlet (Real AI vs AI Matches) ----
    async function buildOppForGauntlet(d, idx) {
        await loadBasics();
        if (LAB.gauntletOpp.startsWith('saved:')) {
            const sIdx = Number(LAB.gauntletOpp.slice(6));
            if (typeof savedToOppDeck === 'function') return await savedToOppDeck(accounts.current, sIdx);
        }
        if (typeof MODERN_THEMES !== 'undefined' && MODERN_THEMES.length && typeof buildThemeDeck === 'function') {
            const th = MODERN_THEMES[(idx + (LAB.runSeed || 0)) % MODERN_THEMES.length];
            return await buildThemeDeck(th);
        }
        // Fallback: mirror match
        return deckToEntries(d);
    }

    // Three opponents for a Commander pod: the chosen sparring deck (if any) next to you, the rest verified decks.
    // The pool is reshuffled on every run, so the results build up over different opponents.
    async function buildPodForGauntlet(d, idx, skipNames = []) {
        await loadBasics();
        const opps = [], taken = new Set([...skipNames, ...[d.commander, d.commander2].map(id => id && CARDS.get(id) && CARDS.get(id).name)].filter(Boolean));
        const take = deck => { const n = deck && deck.commander && deck.commander.name; if (!deck || (n && taken.has(n))) return false; if (n) taken.add(n); opps.push(deck); return true; };
        if (LAB.gauntletOpp.startsWith('saved:') && typeof savedToOppDeck === 'function') {
            const deck = await savedToOppDeck(accounts.current, Number(LAB.gauntletOpp.slice(6)));
            if (deck) { opps.push(deck); if (deck.commander) taken.add(deck.commander.name); }
        }
        const pool = VERIFIED_DECKS.filter(v => v && v.key && v.text), rng = labRng(LAB.runSeed);
        for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
        for (let k = 0; k < pool.length && opps.length < 3 && k < 12; k++) {
            try { take(await verifiedToOppDeck(pool[(idx * 3 + k) % pool.length].key)); } catch (e) { console.warn('Deck Lab opponent', e); }
        }
        if (opps.length < 3) throw new Error('Could not load three opponent decks (check the connection).');
        return opps;
    }

    // One silent AI game with your deck at seat 0. Returns null if it was stopped.
    async function playLabGame(myDeck, opps, seed, num, pod, onTurn, stopped) {
        if (typeof liveRng === 'function') GAME_RNG = liveRng(seed); // the seed sets the shuffles and coin flips
        window.lastResult = null;
        const rec = labRecorder(num, onTurn);
        let finished = false;
        try {
            // Kick off a real rules-enforced AI game silently
            const gamePromise = newGame(myDeck, opps[0], null, opps.slice(1));
            const game = rec.game = G;
            const startMs = Date.now();
            while (!stopped() && !game.over && Date.now() - startMs < (pod ? 120000 : 25000) && game.turn <= (pod ? 200 : 60)) await new Promise(r => setTimeout(r, 90));
            finished = game.over;
            if (!game.over) endGame(null, stopped() ? 'Stopped.' : 'Turn cap reached in Deck Lab.');
            try { await Promise.race([gamePromise, new Promise(r => setTimeout(r, 250))]); } catch (e) { /* ok */ }
        } finally { rec.restore(); }
        if (stopped()) return null;

        rec.note();
        const P0 = G.players[0];
        const won = G.winner === 0;
        const lost = !won && (P0.out || (G.winner !== null && G.winner !== undefined));
        const turns = Math.max(1, rec.mine);
        const place = won ? 1 : rec.place || (lost ? 2 : null);
        const lands = rec.landsT4 !== null ? rec.landsT4 : P0.bf.filter(isLandCard).length;
        const stranded = new Set(rec.stranded || P0.hand.filter(o => !isLandCard(o)).map(o => o.card.name));
        return { rec, won, lost, turns, place, finished, stats: { res: won ? 'W' : lost ? 'L' : 'D', turns, place, cmdTurn: rec.cmdTurn, screw: lands <= 2, seen: rec.seen, cast: rec.cast, stranded } };
    }

    // Before-and-after test (Creator Studio's link, 16s-share-link.js): two Commander decks each play `games` four-player games.
    // Game N of both has the same three opponents and the same random seed. Nothing is saved.
    async function compareDecks(before, after, games, onProg, stopped) {
        if (LAB.gauntletRunning) throw new Error('The AI Gauntlet is already running.');
        LAB.gauntletRunning = true;
        const prevAuto = AUTOPLAY, prevLab = window.__LAB, prevSilent = window.__DECKLAB_SILENT;
        const prevRng = typeof GAME_RNG !== 'undefined' ? GAME_RNG : null;
        const prevG = typeof G !== 'undefined' ? G : null;
        const prevOpp = LAB.gauntletOpp, prevSeed = LAB.runSeed;
        const styled = deck => { if (!PLAYSTYLES[deck.aiStyle] && typeof inferStyle === 'function') deck.aiStyle = inferStyle(deck.entries); return deck; };
        const sides = [before, after].map(deck => ({ deck, t: { tot: blankTotals(), cards: {}, threats: {} } }));
        try {
            await loadBasics();
            styled(before);
            after.aiStyle = before.aiStyle; // the computer plays both lists the same way
            const names = [before, after].flatMap(x => [x.commander, x.commander2]).filter(Boolean).map(c => c.name);
            const runSeed = freshSeed();
            AUTOPLAY = true; window.__LAB = true; window.__DECKLAB_SILENT = true;
            for (let i = 0; i < games; i++) {
                const seed = freshSeed();
                for (let k = 0; k < 2; k++) {
                    if (stopped()) break;
                    LAB.gauntletOpp = ''; LAB.runSeed = runSeed;
                    const opps = (await buildPodForGauntlet({}, i, names)).map(styled);
                    onProg(i + 1, k, 1);
                    const g = await playLabGame(sides[k].deck, opps, seed, i + 1, true, turn => onProg(i + 1, k, turn), stopped);
                    if (g) addGame(sides[k].t, g.stats);
                }
                if (stopped()) break;
            }
            return { before: viewOf(sides[0].t), after: viewOf(sides[1].t) };
        } finally {
            AUTOPLAY = prevAuto; window.__LAB = prevLab; window.__DECKLAB_SILENT = prevSilent;
            if (typeof GAME_RNG !== 'undefined') GAME_RNG = prevRng;
            G = prevG; LAB.gauntletOpp = prevOpp; LAB.runSeed = prevSeed;
            if ($('game')) $('game').classList.add('hidden');
            document.body.style.overflow = '';
            LAB.gauntletRunning = false;
        }
    }

    async function runGauntlet() {
        if (LAB.gauntletRunning || !editing) return;
        const d = editing;
        if (deckCount(d) < 20) { toast('Add at least 20 cards to run an AI Gauntlet.'); return; }

        const pod = d.format === 'commander';
        LAB.gauntletRunning = true;
        LAB.runSeed = freshSeed();
        LAB.gauntletStop = false;
        const total = LAB.gauntletCount || 5;
        LAB.gauntletProg = { i: 0, total, oppName: 'Loading decks…', turn: 0 };
        renderDeckLab();

        const prevAuto = AUTOPLAY;
        const prevLab = window.__LAB;
        const prevSilent = window.__DECKLAB_SILENT;
        const prevRng = typeof GAME_RNG !== 'undefined' ? GAME_RNG : null;
        const prevG = typeof G !== 'undefined' ? G : null;

        const prevRun = loadSavedGauntlet(d);
        const t = prevRun && prevRun.tot && prevRun.pod === pod ? { tot: { ...prevRun.tot }, cards: prevRun.cards, threats: prevRun.threats, matchLog: prevRun.matchLog, sigs: prevRun.sigs }
            : { tot: blankTotals(), cards: {}, threats: {}, matchLog: [], sigs: [] };
        const notablePlays = [];
        let added = 0;
        const styled = deck => { if (!PLAYSTYLES[deck.aiStyle] && typeof inferStyle === 'function') deck.aiStyle = inferStyle(deck.entries); return deck; };

        try {
            await loadBasics();
            await cardsByIds([...Object.keys(d.cards || {}), d.commander, d.commander2].filter(Boolean));
            const myDeck = deckToEntries(d);
            myDeck.name = d.name || 'Your Deck';
            if (pod) styled(myDeck);

            AUTOPLAY = true;
            window.__LAB = true;
            window.__DECKLAB_SILENT = true;

            for (let i = 0; i < total; i++) {
                if (LAB.gauntletStop) break;
                const opps = pod ? (await buildPodForGauntlet(d, i)).map(styled) : [await buildOppForGauntlet(d, i)];
                const oppName = opps.map(x => nameShort((x.commander && x.commander.name) || x.name || 'AI')).join(', ');
                LAB.gauntletProg = { i: i + 1, total, oppName, turn: 1 };
                renderDeckLab();

                const g = await playLabGame(myDeck, opps, freshSeed(), i + 1, pod,
                    turn => { LAB.gauntletProg.turn = turn; renderDeckLab(); }, () => LAB.gauntletStop);
                if (!g) break;
                const { rec, won, lost, turns, place, finished } = g;
                addGame(t, g.stats);
                added++;
                rec.threats.forEach((n, name) => { const x = t.threats[name] || (t.threats[name] = { hits: 0, games: 0 }); x.hits += n; x.games++; });

                const winner = !won && G.winner !== null && G.winner !== undefined ? nameShort(G.players[G.winner].name) : '';
                t.matchLog.push({
                    n: t.tot.played, opp: oppName, res: won ? 'W' : lost ? 'L' : 'D', turns, place,
                    reason: won ? String(G.reason || '') : rec.outBy || (finished ? String(G.reason || '') : 'Turn cap reached'), winner
                });
                if (won || (finished && !rec.outBy)) rec.events.push({ game: t.tot.played, turn: turns, seat: G.winner, tag: won ? 'Win' : 'Finish', icon: won ? '🏆' : '🏁', text: won ? `You won: ${G.reason}` : String(G.reason), score: 100 });
                notablePlays.push(...pickPlays(rec.events.map(e => ({ ...e, game: t.tot.played })), 5));
            }

            if (added) {
                const sig = deckSig(d);
                LAB.gauntlet = viewOf({
                    ...t, deckName: d.name || '', sig, pod,
                    sigs: [...new Set([...(t.sigs || []), sig])].slice(-20), matchLog: t.matchLog.slice(-20),
                    notablePlays: notablePlays.sort((a, b) => b.score - a.score).slice(0, 15).sort((a, b) => a.game - b.game || a.turn - b.turn)
                });
                saveGauntlet(d, LAB.gauntlet);
            }
        } catch (e) {
            console.error('Deck Lab Gauntlet error:', e);
            toast('Deck Lab Gauntlet stopped: ' + (e.message || e));
        } finally {
            AUTOPLAY = prevAuto;
            window.__LAB = prevLab;
            window.__DECKLAB_SILENT = prevSilent;
            if (typeof GAME_RNG !== 'undefined') GAME_RNG = prevRng;
            G = prevG;
            if ($('game')) $('game').classList.add('hidden');
            document.body.style.overflow = '';
            LAB.gauntletRunning = false;
            LAB.gauntletProg = null;
            if (typeof renderDeckPanel === 'function' && editing) renderDeckPanel();
            else renderDeckLab();
        }
    }

    // ---- TOOL 3: Seeded A/B Card Swap Tester ----
    function runABSwap() {
        if (!editing || !LAB.abCut || !LAB.abAdd) {
            toast('Pick both a card to cut and a card to try.');
            return;
        }
        const a = runStressTest(editing, { trials: 200, seed: 551122 });
        const b = runStressTest(editing, { trials: 200, seed: 551122, swaps: { cut: LAB.abCut, add: LAB.abAdd } });
        if (!a || !b) return;
        const cutCard = CARDS.get(LAB.abCut), addCard = CARDS.get(LAB.abAdd);
        const dKeep = Math.round((b.keepFirstPct - a.keepFirstPct) * 10) / 10;
        const dT4 = Math.round((b.onCurveT4Pct - a.onCurveT4Pct) * 10) / 10;
        const dColor = Math.round((a.colorScrewPct - b.colorScrewPct) * 10) / 10; // positive = less color screw!
        const dPlays = Math.round((b.avgPlaysByT4 - a.avgPlaysByT4) * 100) / 100;
        const score = dKeep * 0.4 + dT4 * 0.5 + dColor * 0.8 + dPlays * 12;
        const verdict = score >= 1.5 ? 'upgrade' : score <= -1.5 ? 'worse' : 'sidegrade';
        LAB.abRes = {
            cutId: LAB.abCut, addId: LAB.abAdd,
            cutName: cutCard ? cutCard.name : LAB.abCut,
            addName: addCard ? addCard.name : LAB.abAdd,
            a, b, dKeep, dT4, dColor, dPlays, verdict
        };
        renderDeckLab();
    }

    function applyABSwap() {
        if (!editing || !LAB.abRes) return;
        const { cutId, addId, cutName, addName } = LAB.abRes;
        if (!editing.cards[cutId]) { toast('That card is no longer in the deck.'); return; }
        editing.cards[cutId]--;
        if (editing.cards[cutId] <= 0) delete editing.cards[cutId];
        editing.cards[addId] = (editing.cards[addId] || 0) + 1;
        LAB.abRes = null;
        LAB.stressSig = '';
        LAB.tuneSig = '';
        toast(`✅ Swapped ${cutName} → ${addName}`);
        if (typeof renderDeckPanel === 'function') renderDeckPanel();
    }

    // ---- TOOL 4: Rule-Parsed Role & Synergy Audit (#3) ----
    function analyzeRoles(d) {
        const isCmd = d.format === 'commander';
        const roles = [
            { key: 'ramp', icon: '💎', name: 'Ramp & Mana', min: isCmd ? 10 : 0, max: isCmd ? 14 : 6, cards: [] },
            { key: 'removal', icon: '🎯', name: 'Removal & Counters', min: isCmd ? 8 : 6, max: isCmd ? 12 : 12, cards: [] },
            { key: 'wipes', icon: '💥', name: 'Board Wipes', min: isCmd ? 2 : 0, max: isCmd ? 4 : 3, cards: [] },
            { key: 'draw', icon: '📚', name: 'Card Draw & Advantage', min: isCmd ? 10 : 4, max: isCmd ? 14 : 10, cards: [] },
            { key: 'protect', icon: '🛡️', name: 'Protection & Recursion', min: isCmd ? 3 : 0, max: isCmd ? 7 : 4, cards: [] },
            { key: 'synergy', icon: '⚡', name: 'Engines & Tokens', min: isCmd ? 8 : 4, max: isCmd ? 20 : 16, cards: [] },
            { key: 'finish', icon: '🏆', name: 'Finishers & Threats', min: isCmd ? 5 : 8, max: isCmd ? 12 : 24, cards: [] }
        ];
        const byKey = Object.fromEntries(roles.map(r => [r.key, r]));
        const addRole = (k, name, n) => {
            const r = byKey[k];
            const prev = r.cards.find(x => x.name === name);
            if (prev) prev.n += n; else r.cards.push({ name, n });
        };

        const all = Object.entries(d.cards || {}).map(([id, n]) => ({ c: CARDS.get(id), n })).filter(x => x.c);
        if (d.commander && CARDS.get(d.commander)) all.push({ c: CARDS.get(d.commander), n: 1 });
        if (d.commander2 && CARDS.get(d.commander2)) all.push({ c: CARDS.get(d.commander2), n: 1 });

        let totalNonlands = 0, instantSpeedAnswers = 0;
        all.forEach(({ c, n }) => {
            const R = typeof rulesFor === 'function' ? rulesFor(c) : { kind: /\bLand\b/.test(c.type || '') ? 'land' : 'other' };
            if (R.kind === 'land' || /\bLand\b/.test(c.type || '')) return;
            totalNonlands += n;
            const txt = [c.text, c.back && c.back.text].filter(Boolean).join(' ');
            const type = String(c.type || '');
            const isInst = /\bInstant\b/i.test(type) || /\bFlash\b/i.test(txt);

            // 1. Ramp & Mana
            if (R.mana || /search your library for (?:a|up to \w+) (?:basic )?land|create (?:a|\w+) Treasure token|add \{[WUBRGC]\}/i.test(txt)) {
                addRole('ramp', c.name, n);
            }
            // 2. Board Wipes
            const isWipe = /(?:destroy|exile) all (?:creatures|nonland|artifacts|enchantments|permanents)|each creature gets -\d+\/-\d+|deals? (?:\d+|X) damage to each creature/i.test(txt);
            if (isWipe) addRole('wipes', c.name, n);
            // 3. Targeted Removal & Counters
            if (!isWipe && (R.counter || /\b(?:destroy|exile) target (?:creature|artifact|enchantment|permanent|planeswalker|nonland)|counter target (?:spell|noncreature|creature)|return target (?:creature|nonland|permanent) to its owner's hand|deals? (?:\d+|X) damage to (?:any target|target creature)/i.test(txt))) {
                addRole('removal', c.name, n);
                if (isInst) instantSpeedAnswers += n;
            }
            // 4. Card Draw & Advantage
            if (R.draw || /\bdraw (?:a|two|three|four|X|\d+) cards?|look at the top \w+ cards? of your library.*put .* into your hand|exile the top \w+ cards? of your library.*you may play/i.test(txt)) {
                addRole('draw', c.name, n);
            }
            // 5. Protection & Recursion
            if (/\b(?:hexproof|indestructible|shroud|ward|phase out|regenerate)\b|return target .* card from your graveyard to/i.test(txt)) {
                addRole('protect', c.name, n);
            }
            // 6. Engines & Tokens
            if (/create (?:a|X|\w+) .* tokens?|\+1\/\+1 counter|whenever (?:you cast|a creature|another creature|a land)/i.test(txt)) {
                addRole('synergy', c.name, n);
            }
            // 7. Finishers & Threats
            if (/\b(?:extra turn|extra combat|you win the game|double|triple)\b/i.test(txt) || (/\b(?:Creature|Planeswalker)\b/i.test(type) && (Number(c.cmc) || 0) >= (isCmd ? 5 : 3)) || /\b(?:Creature)\b/i.test(type) && !isCmd) {
                addRole('finish', c.name, n);
            }
        });

        const gaps = [];
        roles.forEach(r => {
            r.count = r.cards.reduce((a, x) => a + x.n, 0);
            r.status = r.count < r.min ? 'low' : r.count > r.max + 4 ? 'high' : 'ok';
            if (r.count < r.min) {
                gaps.push(`${r.icon} <strong>Low on ${r.name}</strong> (${r.count} vs. ${r.min}–${r.max} target) — consider adding +${r.min - r.count}.`);
            }
        });
        if (isCmd && instantSpeedAnswers < 4) {
            gaps.push(`⚡ <strong>Low Instant-Speed Interaction</strong> (${instantSpeedAnswers} instant-speed answers) — vulnerable to combos on opponents' turns.`);
        }
        return { roles, gaps, totalNonlands, instantSpeedAnswers };
    }

    // ---- TOOL 5: 1-Click Auto-Tuned Mana Base (#4) ----
    async function runManaTuner() {
        if (!editing) return;
        if (typeof loadBasics === 'function') await loadBasics();
        const d = editing;
        const basicMap = {}; // col -> id
        const curBasics = { W: 0, U: 0, B: 0, R: 0, G: 0 };
        const usedCols = new Set();

        Object.entries(d.cards || {}).forEach(([id, n]) => {
            const c = CARDS.get(id);
            if (!c) return;
            const info = classifyCard(c);
            if (info.isLand && typeof isBasic === 'function' && isBasic(c)) {
                const col = COLS.find(k => (c.name || '') === (typeof BASIC_FOR !== 'undefined' ? BASIC_FOR[k] : '') || info.prod.includes(k));
                if (col) { curBasics[col] += n; basicMap[col] = id; usedCols.add(col); }
            } else if (!info.isLand) {
                COLS.forEach(k => { if (info.req[k] > 0) usedCols.add(k); });
            }
        });
        if (d.commander && CARDS.get(d.commander)) {
            const cmdInfo = classifyCard(CARDS.get(d.commander));
            COLS.forEach(k => { if (cmdInfo.req[k] > 0) usedCols.add(k); });
        }
        COLS.forEach(k => {
            if (!basicMap[k] && typeof BASIC_IDS !== 'undefined' && BASIC_IDS[k] && CARDS.get(BASIC_IDS[k])) {
                basicMap[k] = BASIC_IDS[k];
            }
        });

        const cols = COLS.filter(k => usedCols.has(k) && basicMap[k]);
        const totalBasics = COLS.reduce((a, k) => a + curBasics[k], 0);
        if (cols.length < 2 || totalBasics < 4) {
            toast('Add at least 2 colors and 4 basic lands to auto-tune your mana base.');
            return;
        }

        // Helper: clone deck with a candidate basic-land split
        const withBasics = (split) => {
            const nextCards = { ...(d.cards || {}) };
            COLS.forEach(k => {
                Object.keys(nextCards).forEach(id => {
                    const c = CARDS.get(id);
                    if (c && typeof isBasic === 'function' && isBasic(c) && (c.name === (typeof BASIC_FOR !== 'undefined' ? BASIC_FOR[k] : '') || (basicMap[k] === id))) {
                        delete nextCards[id];
                    }
                });
            });
            cols.forEach(k => { if (split[k] > 0) nextCards[basicMap[k]] = split[k]; });
            return { ...d, cards: nextCards };
        };

        const scoreOf = (st) => st ? (st.colorScrewPct * 1.6 - st.keepFirstPct * 0.35 - st.onCurveT4Pct * 0.45 - st.avgPlaysByT4 * 4) : 9999;
        const seed = 773311;
        const baseStress = runStressTest(d, { trials: 150, seed });
        let bestSplit = { ...curBasics };
        let bestStress = baseStress;
        let bestScore = scoreOf(baseStress);

        // Coordinate ascent: move 1 basic at a time between colors until local optimum
        for (let step = 0; step < 12; step++) {
            let improved = false;
            for (const from of cols) {
                if (bestSplit[from] <= 1) continue;
                for (const to of cols) {
                    if (from === to) continue;
                    const cand = { ...bestSplit, [from]: bestSplit[from] - 1, [to]: bestSplit[to] + 1 };
                    const st = runStressTest(withBasics(cand), { trials: 150, seed });
                    const sc = scoreOf(st);
                    if (sc < bestScore - 0.15) {
                        bestScore = sc;
                        bestSplit = cand;
                        bestStress = st;
                        improved = true;
                    }
                }
            }
            if (!improved) break;
        }

        const changed = cols.some(k => bestSplit[k] !== curBasics[k]);
        LAB.tuneRes = { cols, curBasics, bestSplit, basicMap, baseStress, bestStress, changed };
        LAB.tuneSig = deckSig(d);
        renderDeckLab();
    }

    function applyManaTune() {
        if (!editing || !LAB.tuneRes || !LAB.tuneRes.changed) return;
        const { cols, bestSplit, basicMap } = LAB.tuneRes;
        COLS.forEach(k => {
            Object.keys(editing.cards).forEach(id => {
                const c = CARDS.get(id);
                if (c && typeof isBasic === 'function' && isBasic(c) && (c.name === (typeof BASIC_FOR !== 'undefined' ? BASIC_FOR[k] : '') || basicMap[k] === id)) {
                    delete editing.cards[id];
                }
            });
        });
        cols.forEach(k => { if (bestSplit[k] > 0) editing.cards[basicMap[k]] = bestSplit[k]; });
        LAB.tuneRes = null;
        LAB.tuneSig = '';
        LAB.stressSig = '';
        const summary = cols.map(k => `${bestSplit[k]} ${typeof BASIC_FOR !== 'undefined' ? BASIC_FOR[k] : COL_NAME[k]}`).join(' · ');
        toast(`✨ Applied optimal basics: ${summary}`);
        if (typeof renderDeckPanel === 'function') renderDeckPanel();
    }

    function rolesManaTabHTML(d) {
        const audit = analyzeRoles(d);
        const sig = deckSig(d);
        const t = LAB.tuneRes && LAB.tuneSig === sig ? LAB.tuneRes : null;
        const health = d.format === 'commander' ? dhHealth(Object.entries(d.cards || {}).map(([id, n]) => ({ c: CARDS.get(id), n })).filter(x => x.c && x.n > 0), [d.commander, d.commander2].map(id => id && CARDS.get(id)).filter(Boolean)) : null;
        const healthHTML = health ? `<div class="dl-gaps dl-health"><h4>🩺 Deck health</h4>
            <div class="dl-gap">Lands <strong>${health.lands.total}</strong> (aim ${health.target.min}–${health.target.max} for ${esc(health.target.why)}) · tapped-land score <strong>${health.tapped}</strong> · early ramp <strong>${health.rampEarly}</strong> of ${health.rampAll} · instant speed <strong>${health.instant}</strong></div>
            <div class="dl-gap">🎲 Rule 0: ${esc(health.bracket.say)}</div>
            ${health.tips.map(x => `<div class="dl-gap">⚠ ${esc(x)}</div>`).join('')}</div>` : '';
        const roleRows = audit.roles.map(r => {
            const pct = Math.min(100, Math.round((r.count / Math.max(1, r.max)) * 100));
            const badge = r.status === 'low' ? '⚠ Low' : r.status === 'high' ? 'ℹ Heavy' : '✓ Good';
            const cardList = r.cards.slice(0, 8).map(x => `${x.n > 1 ? `${x.n}× ` : ''}${esc(x.name)}`).join(', ') + (r.cards.length > 8 ? ` +${r.cards.length - 8} more` : '');
            return `<div class="dl-role ${r.status}">
                <div class="dl-role-top">
                    <span>${r.icon} <strong>${r.name}</strong></span>
                    <span class="dl-role-cnt">${r.count} <small>(target ${r.min}–${r.max})</small> <em class="dl-rtag ${r.status}">${badge}</em></span>
                </div>
                <div class="dl-role-bar"><i style="width:${pct}%"></i></div>
                ${cardList ? `<div class="dl-role-cards">${cardList}</div>` : '<div class="dl-role-cards empty">None found in this deck</div>'}
            </div>`;
        }).join('');

        const tuneHTML = t ? (t.changed ? `<div class="dl-tune-res">
            <div class="dl-ab-head">
                <span><strong>Optimal Basic Split Found</strong> (tested on 150 shared Turn-4 seeds)</span>
                <span class="dl-verdict ok">✨ ${Math.round((t.baseStress.colorScrewPct - t.bestStress.colorScrewPct) * 10) / 10}% Less Color-Screw</span>
            </div>
            <div class="dl-tune-grid">
                <div><small>Current Basics</small><strong>${t.cols.map(k => `${t.curBasics[k]} ${typeof BASIC_FOR !== 'undefined' ? BASIC_FOR[k] : COL_NAME[k]}`).join(' · ')}</strong><span>Color-Screw: ${t.baseStress.colorScrewPct}% · T4 Mana: ${t.baseStress.onCurveT4Pct}%</span></div>
                <div><small>Auto-Tuned Basics</small><strong class="ok">${t.cols.map(k => `${t.bestSplit[k]} ${typeof BASIC_FOR !== 'undefined' ? BASIC_FOR[k] : COL_NAME[k]}`).join(' · ')}</strong><span>Color-Screw: ${t.bestStress.colorScrewPct}% ${deltaPill(Math.round((t.bestStress.colorScrewPct - t.baseStress.colorScrewPct) * 10) / 10, '%', true)}</span></div>
            </div>
            <div class="row" style="margin-top:8px; justify-content:flex-end;">
                <button type="button" class="btn primary small" onclick="deckLabApplyTune()">✨ Apply Optimal Basics</button>
            </div>
        </div>` : `<div class="dl-tip" style="margin-top:8px;">✅ <strong>Your basic land split is already optimal!</strong> (${t.cols.map(k => `${t.curBasics[k]} ${typeof BASIC_FOR !== 'undefined' ? BASIC_FOR[k] : COL_NAME[k]}`).join(' · ')} — ${t.baseStress.colorScrewPct}% color-screw across 150 seeds.)</div>`) : '';

        return `
            ${healthHTML}
            <div class="dl-roles-grid">${roleRows}</div>
            ${audit.gaps.length ? `<div class="dl-gaps"><h4>🔎 Engine Role Callouts</h4>${audit.gaps.map(g => `<div class="dl-gap">${g}</div>`).join('')}</div>` : '<div class="dl-tip">✅ <strong>Well-balanced deck roles!</strong> Every core category hits its format target.</div>'}
            <div class="dl-tuner-box">
                <div class="dl-tuner-head">
                    <div><h4>🗺️ 1-Click Auto-Tuned Mana Base</h4><p class="note" style="margin:2px 0 0;">Optimizes your basic land split by simulating 150 Turn-4 hands per permutation to minimize color-screw.</p></div>
                    <button type="button" class="btn primary" onclick="deckLabRunTune()">✨ Auto-Tune Basics</button>
                </div>
                ${tuneHTML}
            </div>`;
    }

    // ---- Rendering ----
    function deltaPill(val, suffix = '%', invert = false) {
        const good = invert ? val < 0 : val > 0;
        const cls = Math.abs(val) < 0.05 ? 'flat' : good ? 'up' : 'down';
        const sign = val > 0 ? '+' : '';
        return `<span class="dl-delta ${cls}">${sign}${val}${suffix}</span>`;
    }

    function stressTabHTML(d) {
        const sig = deckSig(d);
        if (!LAB.stress || LAB.stressSig !== sig) {
            LAB.stress = runStressTest(d);
            LAB.stressSig = sig;
        }
        const s = LAB.stress;
        if (!s) return `<p class="note">Add at least 10 cards to run the Turn-4 Auto-Goldfish Stress Test.</p>`;
        const keepTone = s.keepFirstPct >= 75 ? 'ok' : s.keepFirstPct >= 62 ? 'gold' : 'warn';
        const curveTone = s.onCurveT4Pct >= 72 ? 'ok' : s.onCurveT4Pct >= 55 ? 'gold' : 'warn';
        const screwTone = s.colorScrewPct <= 15 ? 'ok' : s.colorScrewPct <= 30 ? 'gold' : 'warn';
        const topShort = s.worstColor[0];
        const fixHint = topShort
            ? `💡 <strong>Mana Base Tip:</strong> <strong>${COL_NAME[topShort.c]}</strong> was your #1 color bottleneck (${topShort.n} blocked cast checks across ${s.trials} hands). Consider adding +2 ${COL_NAME[topShort.c]} sources.`
            : `✅ <strong>Mana Base Looking Solid:</strong> Low color-screw across ${s.trials} simulated opening hands!`;

        return `
            <div class="dl-kpis">
                <div class="dl-kpi ${keepTone}"><span>Keepable Openers</span><strong>${s.keepFirstPct}%</strong><small>Avg ${s.avgMulls} mulls</small></div>
                <div class="dl-kpi ${curveTone}"><span>4+ Mana by Turn 4</span><strong>${s.onCurveT4Pct}%</strong><small>Turn 3: ${s.onCurveT3Pct}%</small></div>
                <div class="dl-kpi ${screwTone}"><span>Color-Screw Rate</span><strong>${s.colorScrewPct}%</strong><small>Mana screw (≤2): ${s.manaScrewPct}%</small></div>
                <div class="dl-kpi ok">${s.cmdOnCurvePct !== null
                    ? `<span>Commander on Curve</span><strong>${s.cmdOnCurvePct}%</strong><small>${esc(s.cmdName.split(',')[0])} (${s.cmdCmc} MV)</small>`
                    : `<span>Avg Spells by T4</span><strong>${s.avgPlaysByT4}</strong><small>Auto-goldfished</small>`}</div>
            </div>
            <div class="dl-turns">
                ${[1, 2, 3, 4].map((t, i) => `<div class="dl-tbox"><span>Turn ${t}</span><strong>${s.avgManaByTurn[i]} mana</strong><small>${s.avgCastByTurn[i]} spells/turn</small></div>`).join('')}
            </div>
            <div class="dl-tip">${fixHint}</div>
            <div class="row" style="margin-top:8px; justify-content:space-between; align-items:center;">
                <span class="note" style="margin:0;">Simulated <strong>${s.trials}</strong> London-mulligan hands through Turn 4 using the live rules parser.</span>
                <button type="button" class="btn small" onclick="deckLabRerunStress()">🔄 Resimulate</button>
            </div>`;
    }

    function gauntletTabHTML(d) {
        const saved = (profile && profile.decks || [])
            .map((dk, idx) => ({ dk, idx }))
            .filter(x => x.dk.format === d.format && x.dk.name !== d.name);
        const oppOpts = `<option value="verified"${LAB.gauntletOpp === 'verified' ? ' selected' : ''}>🤖 Automated ${d.format === 'commander' ? 'Commander Precons' : 'Modern Themes'}</option>`
            + saved.map(x => `<option value="saved:${x.idx}"${LAB.gauntletOpp === `saved:${x.idx}` ? ' selected' : ''}>⚔️ Spar vs: ${esc(x.dk.name)}</option>`).join('');

        const controls = `<div class="dl-controls">
            <label class="dl-ctl"><span>Games</span>
                <div class="seg" role="group">${[3, 5, 10].map(n => `<button type="button" aria-pressed="${LAB.gauntletCount === n}" onclick="deckLabSet({gauntletCount:${n}})">${n}</button>`).join('')}</div>
            </label>
            <label class="dl-ctl" style="flex:1 1 200px;"><span>${d.format === 'commander' ? 'Pod of four: seat next to you' : 'Opponents'}</span>
                <select id="labOpp" aria-label="Sparring opponent" onchange="deckLabSet({gauntletOpp:this.value})">${oppOpts}</select>
            </label>
            ${LAB.gauntletRunning
                ? `<button type="button" class="btn" onclick="deckLabStopGauntlet()">⏹ Stop</button>`
                : `<button type="button" class="btn primary" onclick="deckLabRunGauntlet()">🤖 ${loadSavedGauntlet(d) ? 'Add more games' : 'Run AI Gauntlet'}</button>`}
        </div>`;

        if (LAB.gauntletRunning && LAB.gauntletProg) {
            const p = LAB.gauntletProg;
            const pct = Math.round(((p.i - 0.5) / p.total) * 100);
            return `${controls}
                <div class="dl-prog">
                    <div class="dl-prog-top"><strong>Simulating Game ${p.i} of ${p.total}</strong><span>vs. ${esc(p.oppName)} · your turn ${p.turn}</span></div>
                    <div class="dl-prog-bar"><i style="width:${Math.max(8, pct)}%"></i></div>
                </div>`;
        }

        const g = loadSavedGauntlet(d);
        if (!g) {
            return `${controls}${realGamesHTML(d)}<p class="note" style="margin-top:8px;">Plays real rules-enforced AI games in the background using your exact decklist (Commander: four-player pods), then lights up your decklist with <strong>🏆 MVP</strong> badges, <strong>💀 Dead-Card</strong> flags, and <strong>🎬 Notable Plays</strong>.</p>`;
        }

        const plays = g.notablePlays || [];
        return `${controls}
            <div class="dl-kpis" style="margin-top:10px;">
                <div class="dl-kpi ${g.winRate >= (g.pod ? 30 : 55) ? 'ok' : g.winRate >= (g.pod ? 20 : 40) ? 'gold' : 'warn'}"><span>Win Rate</span><strong>${g.winRate}%</strong><small>${g.wins}W – ${g.losses}L${g.draws ? ` – ${g.draws}D` : ''}${g.pod ? ' · fair share 25%' : ''}</small></div>
                ${g.pod ? `<div class="dl-kpi ${g.avgPlace !== null && g.avgPlace <= 2.2 ? 'ok' : g.avgPlace !== null && g.avgPlace <= 2.8 ? 'gold' : 'warn'}"><span>Avg Finish</span><strong>${g.avgPlace !== null ? g.avgPlace : '—'}</strong><small>1 = won, 4 = out first</small></div>
                <div class="dl-kpi"><span>Commander Out</span><strong>${g.cmdTurn ? `T${g.cmdTurn}` : '—'}</strong><small>in ${g.cmdGames} of ${g.played} games</small></div>` : ''}
                <div class="dl-kpi ok"><span>Avg Win Turn</span><strong>${g.avgWinTurn !== null ? `T${g.avgWinTurn}` : '—'}</strong><small>Avg game: T${g.avgTurns}</small></div>
                <div class="dl-kpi ${g.screwPct <= 15 ? 'ok' : 'warn'}"><span>Real Mana Screw</span><strong>${g.screwPct}%</strong><small>≤2 lands by T4</small></div>
                <div class="dl-kpi"><span>Games Simulated</span><strong>${g.played}</strong><small>All runs added up</small></div>
            </div>
            <p class="note" style="margin-top:6px;">${(g.sigs || []).length > 1 ? `Includes games from ${g.sigs.length} versions of this deck; clear to measure only the current one. ` : ''}<button type="button" class="btn small" onclick="deckLabClear('sim')">🗑️ Clear simulated games</button></p>
            <div class="dl-lists">
                <div class="dl-list-box">
                    <h4>🏆 MVP Cards (Cast in Wins)</h4>
                    ${g.mvps.length ? g.mvps.map(c => `<div class="dl-row"><span>${esc(c.name)}</span><strong>${Math.round((c.winsWhenCast / c.cast) * 100)}% WR · ${c.cast}×</strong></div>`).join('') : `<p class="note">${g.wins ? 'No card has been cast in enough wins to rank yet. Add more games.' : `No wins yet in ${g.played} game${g.played === 1 ? '' : 's'}, so there are no MVPs. This isn't an error: add more games.`}</p>`}
                </div>
                <div class="dl-list-box">
                    <h4>💀 Dead Cards (Stuck in Hand)</h4>
                    ${g.deadCards.length ? g.deadCards.map(c => `<div class="dl-row"><span>${esc(c.name)}</span><strong class="warn">${c.stranded} of ${c.seen} · ${c.cmc} MV</strong></div>`).join('') : '<p class="note">No cards stuck in hand often.</p>'}
                </div>
            </div>
            ${weakHTML(g.weakCards)}
            ${realGamesHTML(d)}
            ${(g.threats || []).length ? `<div class="dl-plays"><h4>🧨 What Hurt You Most</h4>${g.threats.map(t => `<div class="dl-row"><span>${esc(t.name)}</span><strong>${t.games} of ${g.played} games</strong></div>`).join('')}</div>` : ''}
            ${plays.length ? `<div class="dl-plays"><h4>🎬 Notable Plays From Simulated Games</h4>${plays.map(p => `<div class="dl-play"><span class="dl-ptag">${p.icon} ${esc(p.tag)} · G${p.game} T${p.turn}</span><span class="dl-ptxt">${esc(p.text)}</span></div>`).join('')}</div>` : ''}
            <div class="dl-matches">${g.matchLog.slice(-10).map((m, i) => `<span class="dl-mpill r-${m.res}" title="${esc(m.reason || '')}">G${m.n || i + 1}: ${m.res}${g.pod && m.place ? ` · ${['', '1st', '2nd', '3rd', '4th'][m.place]}` : ''} (T${m.turns}) vs ${esc(g.pod ? m.opp : m.opp.split(',')[0])}${m.winner ? ` · ${esc(m.winner)} won` : ''}</span>`).join('')}</div>`;
    }

    const weakHTML = list => ((list || []).length ? `<div class="dl-plays"><h4>🪫 Rarely Pays Off (cast, but the deck does worse in those games)</h4>${list.map(c => `<div class="dl-row"><span>${esc(c.name)}</span><strong class="warn">won ${c.winsWhenCast} of ${c.cast}</strong></div>`).join('')}</div>` : '');
    function realGamesHTML(d) {
        const t = loadReal(d);
        if (!t || !t.tot.played) return `<p class="note" style="margin-top:8px;">🧑 Your own games with this deck are tracked too, once one reaches your 4th turn (saved on this device).</p>`;
        const g = viewOf({ ...t, threats: {} });
        return `<div class="dl-plays"><h4>🧑 Your Real Games: ${g.played} played, ${g.wins}W – ${g.losses}L${g.draws ? ` – ${g.draws}D` : ''}</h4>
            <strong>💀 Dead for you</strong>
            ${g.deadCards.length ? g.deadCards.map(c => `<div class="dl-row"><span>${esc(c.name)}</span><strong class="warn">stuck in ${c.stranded} of ${c.seen}</strong></div>`).join('') : '<p class="note">Nothing stuck in hand often yet.</p>'}
            ${weakHTML(g.weakCards)}
            <p><button type="button" class="btn small" onclick="deckLabClear('real')">🗑️ Clear my games</button></p></div>`;
    }

    function abTabHTML(d) {
        const deckCards = Object.keys(d.cards || {})
            .map(id => CARDS.get(id))
            .filter(Boolean)
            .sort((a, b) => a.name.localeCompare(b.name));
        if (!LAB.abCut && deckCards.length) LAB.abCut = deckCards[0].id;

        // Candidate replacements: basics + cards in collection/CARDS not currently maxed
        const candMap = new Map();
        ['W', 'U', 'B', 'R', 'G'].forEach(col => {
            const bid = typeof BASIC_IDS !== 'undefined' && BASIC_IDS[col];
            if (bid && CARDS.get(bid)) candMap.set(bid, CARDS.get(bid));
        });
        Object.keys((profile && profile.collection) || {}).slice(0, 120).forEach(id => {
            const c = CARDS.get(id);
            if (c) candMap.set(id, c);
        });
        deckCards.forEach(c => candMap.set(c.id, c));
        const cands = [...candMap.values()].sort((a, b) => a.name.localeCompare(b.name));
        if (!LAB.abAdd && cands.length) LAB.abAdd = (cands.find(c => c.id !== LAB.abCut) || cands[0]).id;

        const r = LAB.abRes;
        const vMap = { upgrade: ['✅ Clear Upgrade', 'ok'], sidegrade: ['⚖️ Sidegrade / Even', 'gold'], worse: ['⚠️ Step Back', 'warn'] };
        return `
            <div class="dl-controls">
                <label class="dl-ctl" style="flex:1 1 180px;"><span>Cut 1× from deck</span>
                    <select onchange="deckLabSet({abCut:this.value, abRes:null})">${deckCards.map(c => `<option value="${esc(c.id)}"${c.id === LAB.abCut ? ' selected' : ''}>${esc(c.name)} (${c.cmc || 0} MV)</option>`).join('')}</select>
                </label>
                <label class="dl-ctl" style="flex:1 1 180px;"><span>Try 1× instead</span>
                    <select onchange="deckLabSet({abAdd:this.value, abRes:null})">${cands.map(c => `<option value="${esc(c.id)}"${c.id === LAB.abAdd ? ' selected' : ''}>${esc(c.name)} (${c.cmc || 0} MV)</option>`).join('')}</select>
                </label>
                <button type="button" class="btn primary" onclick="deckLabRunAB()">⚖️ Compare (200 Seeds)</button>
            </div>
            ${r ? `<div class="dl-ab-res">
                <div class="dl-ab-head">
                    <span><strong>−1</strong> ${esc(r.cutName)} → <strong>+1</strong> ${esc(r.addName)}</span>
                    <span class="dl-verdict ${vMap[r.verdict][1]}">${vMap[r.verdict][0]}</span>
                </div>
                <div class="dl-kpis">
                    <div class="dl-kpi"><span>Keepable Hands</span><strong>${r.b.keepFirstPct}%</strong>${deltaPill(r.dKeep, '%')}</div>
                    <div class="dl-kpi"><span>4+ Mana by T4</span><strong>${r.b.onCurveT4Pct}%</strong>${deltaPill(r.dT4, '%')}</div>
                    <div class="dl-kpi"><span>Color-Screw</span><strong>${r.b.colorScrewPct}%</strong>${deltaPill(-r.dColor, '%', true)}</div>
                    <div class="dl-kpi"><span>Avg Plays by T4</span><strong>${r.b.avgPlaysByT4}</strong>${deltaPill(r.dPlays, '')}</div>
                </div>
                <div class="row" style="margin-top:8px; justify-content:flex-end;">
                    <button type="button" class="btn primary small" onclick="deckLabApplyAB()">✔ Apply Swap to Deck</button>
                </div>
            </div>` : `<p class="note" style="margin-top:8px;">Runs both lists through the <strong>exact same 200 shuffled seeds</strong> so you can measure whether a cut or land swap genuinely improves your curve and color consistency.</p>`}`;
    }

    function deckLabHTML(d) {
        if (!d) return '';
        const tabs = [
            ['stress', '⚡ Turn-4 Stress Test'],
            ['gauntlet', '🤖 AI Gauntlet'],
            ['ab', '⚖️ A/B Swap Tester'],
            ['roles', '🧭 Roles & Mana Tuner']
        ];
        const body = LAB.tab === 'stress' ? stressTabHTML(d)
            : LAB.tab === 'gauntlet' ? gauntletTabHTML(d)
            : LAB.tab === 'roles' ? rolesManaTabHTML(d)
            : abTabHTML(d);
        return `
            <div class="dl-head">
                <div><h3>🧪 Deck Lab <span class="dl-badge">ENGINE-POWERED</span></h3><p class="note" style="margin:2px 0 0;">Empirical simulation using the real rules engine — not just static math.</p></div>
                <div class="seg" role="tablist" aria-label="Deck Lab tools">
                    ${tabs.map(([k, lbl]) => `<button type="button" role="tab" aria-pressed="${LAB.tab === k}" onclick="deckLabSet({tab:'${k}'})">${lbl}</button>`).join('')}
                </div>
            </div>
            <div class="dl-body">${body}</div>`;
    }

    function renderDeckLab() {
        const el = $('mxDeckLab');
        if (!el || typeof editing === 'undefined' || !editing) return;
        el.innerHTML = deckLabHTML(editing);
    }

    // ---- Inline Deckbuilder Telemetry Strip & Per-Card Badges ----
    function deckLabCardBadge(d, c) {
        if (!d || !c) return '';
        const g = loadSavedGauntlet(d);
        if (!g || !g.cardMap || !g.played) return '';
        const st = g.cardMap[c.name];
        if (!st) return '';
        const isDead = isDeadCard(st, g.played);
        const isMvp = st.cast > 0 && (g.mvps || []).slice(0, 3).some(m => m.name === c.name) && (g.wins === 0 ? st.cast >= 2 : st.winsWhenCast > 0);
        const pills = [];
        if (isMvp) {
            const wr = Math.round((st.winsWhenCast / st.cast) * 100);
            pills.push(`<span class="dl-ibadge dl-mvp" title="Deck Lab MVP: cast ${st.cast}× across ${g.played} games (${wr}% WR when cast)">🏆 MVP</span>`);
        }
        if (isDead) {
            pills.push(`<button type="button" class="dl-ibadge dl-dead" onclick="event.stopPropagation(); deckLabTestCut('${esc(c.id)}')" title="Stuck in hand in ${st.stranded} of the ${st.seen} simulated games it showed up. Tap to test cutting it in A/B Swap Tester.">💀 Dead ${st.stranded}/${st.seen}</button>`);
        }
        return pills.join('');
    }

    function deckLabInlineStrip(d) {
        if (!d || deckCount(d) < 10) return '';
        const sig = deckSig(d);
        if (!LAB.stress || LAB.stressSig !== sig) {
            LAB.stress = runStressTest(d);
            LAB.stressSig = sig;
        }
        const s = LAB.stress;
        const g = loadSavedGauntlet(d);
        if (!s) return '';
        const deadN = g && g.deadCards ? g.deadCards.length : 0;
        const topPlay = g && g.notablePlays && g.notablePlays[0];
        const stale = g && g.sig && g.sig !== sig;
        return `<div class="dl-inline-strip">
            <div class="dl-is-stats">
                <span class="dl-is-pill">⚡ Keepable <strong>${s.keepFirstPct}%</strong></span>
                <span class="dl-is-pill">🗺️ T4 Mana <strong>${s.onCurveT4Pct}%</strong></span>
                <span class="dl-is-pill${s.colorScrewPct > 25 ? ' warn' : ''}">🎨 Color-Screw <strong>${s.colorScrewPct}%</strong></span>
                ${g ? `<span class="dl-is-pill${g.winRate >= (g.pod ? 25 : 50) ? ' ok' : ' warn'}">🤖 Gauntlet <strong>${g.wins}W–${g.losses}L</strong>${stale ? ' (edited)' : ''}</span>` : ''}
                ${deadN ? `<span class="dl-is-pill warn">💀 <strong>${deadN}</strong> Dead Card${deadN === 1 ? '' : 's'}</span>` : ''}
            </div>
            <div class="dl-is-act">
                ${topPlay ? `<button type="button" class="btn small" onclick="deckLabJump('gauntlet')" title="${esc(topPlay.text)}">🎬 ${g.notablePlays.length} Notable Plays</button>` : ''}
                <button type="button" class="btn small primary" onclick="deckLabQuickGauntlet()">${g ? '➕ Add 3 Games' : '🤖 Test vs AI (3 Games)'}</button>
            </div>
        </div>`;
    }

    window.deckLabHTML = deckLabHTML;
    window.deckLabCompare = compareDecks;
    window.renderDeckLab = renderDeckLab;
    window.deckLabCardBadge = deckLabCardBadge;
    window.deckLabInlineStrip = deckLabInlineStrip;
    window.deckLabSet = function (patch) { Object.assign(LAB, patch); renderDeckLab(); };
    window.deckLabRerunStress = function () {
        if (!editing) return;
        LAB.stress = runStressTest(editing, { seed: (Date.now() & 0xffffff) || 1337 });
        LAB.stressSig = deckSig(editing);
        renderDeckLab();
    };
    window.deckLabRunGauntlet = runGauntlet;
    window.deckLabQuickGauntlet = function () {
        LAB.tab = 'gauntlet';
        LAB.gauntletCount = 3;
        window.deckLabJump('gauntlet');
        runGauntlet();
    };
    window.deckLabStopGauntlet = function () { LAB.gauntletStop = true; };
    window.deckLabClear = function (kind) {
        if (!editing || !editing.name || LAB.gauntletRunning || !confirm(kind === 'real' ? 'Clear the record of your own games with this deck?' : 'Clear the simulated games for this deck?')) return;
        store.remove(kind === 'real' ? realKey(editing.name) : labStoreKey(editing));
        if (kind !== 'real') LAB.gauntlet = null;
        if (typeof renderDeckPanel === 'function') renderDeckPanel(); else renderDeckLab();
    };
    window.deckLabRunAB = runABSwap;
    window.deckLabApplyAB = applyABSwap;
    window.deckLabRunTune = runManaTuner;
    window.deckLabApplyTune = applyManaTune;
    window.deckLabTestCut = function (cardId) {
        LAB.tab = 'ab';
        LAB.abCut = cardId;
        LAB.abRes = null;
        window.deckLabJump('ab');
    };
    window.deckLabJump = function (tab) {
        if (tab) LAB.tab = tab;
        if (typeof bxSetMob === 'function') bxSetMob('stats');
        renderDeckLab();
        const el = $('mxDeckLab');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
})();
