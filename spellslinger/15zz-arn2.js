// Spellslinger Duels - Arabian Nights, batch 2 (2026-12-24). Rules pack: rules/arn2.js. Test: tests/suites/arn2.js.
// Cards: Serendib Djinn, Erhnam Djinn, Aladdin, Old Man of the Sea, Ali from Cairo, Magnetic Mountain, Ydwen Efreet, Cyclone, Drop of Honey,
// Bottle of Suleiman, Ebony Horse, Jandor's Ring, Sandals of Abdallah, Jeweled Bird, Jihad.
// Uses lea1Human from 15zz-lea1.js and the ante zone from 15zz-lea9.js.

// Ali from Cairo: how much life this damage takes away (the damage itself is unchanged)
function arnLifeLoss(P, n) { return P.life - n < 1 && P.bf.some(o => Rx(o).arnAli && !lostAbilities(o)) ? Math.max(0, P.life - 1) : n; }
const arnJihadOn = a => a.arnFoe !== undefined && !!G.players[a.arnFoe] && G.players[a.arnFoe].bf.some(o => !o.token && (o.card.colors || []).includes(a.arnColor));
// Jandor's Ring: the last card drawn this turn, while it is still in hand
const arnLastDrawn = P => (P.arnLast && P.arnLast.turn === G.turn && P.hand.includes(P.arnLast.o) ? P.arnLast.o : null);
function arnRingPay(P) { const c = arnLastDrawn(P); if (!c) return false; pull(P.hand, c); P.gy.push(c); c.discardTurn = G.turn; noteDiscard(P, 1); log(`${P.name} ${you(P) ? 'discard' : 'discards'} ${c.card.name}.`); fire('discarded', { P, o: c }); return true; }
// control that lasts only while its source allows it: Aladdin (you control him), Old Man of the Sea (tapped, and the power still small enough)
function arnHeldOk(x) {
    const h = x.arnHeld, s = onBf(h.src);
    if (!s || s.owner !== h.by) return false;
    return h.how !== 'oldman' || (s.tapped && pow(x) <= pow(s));
}
// buffsOn runs constantly: the board is searched for Magnetic Mountain and Jihad once per change to it, not once per creature per call
const arnStatics = new WeakMap(); // allPerms() gives a new list whenever the board changes
function arnBoard() {
    const list = allPerms();
    let v = arnStatics.get(list);
    if (!v) arnStatics.set(list, v = { mountain: list.filter(a => Rx(a).arnMountain), jihad: list.filter(a => Rx(a).arnJihad) });
    return v;
}
{
    const f0 = fire;
    fire = function (ev, ctx) {
        if (G && ev === 'draw' && ctx && ctx.o && ctx.P) ctx.P.arnLast = { turn: G.turn, o: ctx.o };
        // Erhnam Djinn: the forestwalk ends as its controller's next upkeep begins
        if (G && ev === 'upkeep') allPerms().forEach(o => { if (o.arnWalk && o.arnWalk.by === G.active && o.arnWalk.turn < G.turn) delete o.arnWalk; });
        return f0.apply(this, arguments);
    };
    const pm = permMatches;
    permMatches = function (o, f, P) {
        if (f === 'arn_erhnam') return isCreature(o) && !hasType(o, 'Wall') && !!P && o.owner !== P.i;
        if (f === 'arn_oldMan') return isCreature(o);
        if (f === 'arn_myAttacker') return isCreature(o) && !!P && o.owner === P.i && (G.attackers || []).includes(o.uid);
        return pm.apply(this, arguments);
    };
    const vt = validTargets;
    validTargets = function (P, e, src) {
        const out = vt.apply(this, arguments);
        return e.filter === 'arn_oldMan' && src ? out.filter(t => t.o && t.o !== src && pow(t.o) <= pow(src)) : out;
    };
    const bo = buffsOn;
    buffsOn = function (o) {
        const b = bo.apply(this, arguments);
        if (!G || !o.uid) return b;
        const all = arnBoard();
        if (o.arnWalk) b.kw = [...(b.kw || []), 'forestwalk'];
        if (all.mountain.length && (o.card.colors || []).includes('U') && all.mountain.some(a => !lostAbilities(a)) && isCreature(o)) b.kw = [...(b.kw || []), 'nountap'];
        if (all.jihad.length && (o.card.colors || []).includes('W') && /\bCreature\b/.test(o.card.type)) all.jihad.filter(a => !lostAbilities(a) && arnJihadOn(a)).forEach(() => { b.p += 2; b.q += 1; });
        return b;
    };
    const dmg = damage;
    damage = function (target, n, src) {
        if (G && n > 0 && G.inCombatDamage && G.noPrevent !== G.turn && ((target.card && target.arnNoCombat === G.turn) || (src && src.arnNoCombat === G.turn))) return;
        return dmg.apply(this, arguments);
    };
    const ca = canActivate;
    canActivate = function (P, o, a) { if (a.arnRing && !arnLastDrawn(P)) return false; return ca.apply(this, arguments); };
    // state triggers (603.8) and control that has run out
    const s0 = sba;
    sba = function () {
        if (G && !G.over && G.phase !== 'setup') {
            allPerms().filter(x => x.arnHeld).forEach(x => {
                if (arnHeldOk(x)) return;
                const back = G.players[x.arnHeld.from]; delete x.arnHeld;
                if (back && !back.out) giveControl(x, back);
            });
            allPerms().forEach(o => {
                const R = Rx(o);
                if (!(R.arnNoLands || R.arnNoCreatures || R.arnJihadEnd) || o.arnStateQ || lostAbilities(o)) return;
                const due = (R.arnNoLands && !G.players[o.owner].bf.some(l => /\bLand\b/.test(l.card.type)))
                    || (R.arnNoCreatures && !allPerms().some(isCreature))
                    || (R.arnJihadEnd && o.arnFoe !== undefined && !arnJihadOn(o));
                if (due) { o.arnStateQ = true; (G.trigQ = G.trigQ || []).push({ P: G.players[o.owner], o, effects: [cmd('arn_sacSelf')] }); }
            });
        }
        return s0.apply(this, arguments);
    };
    const lb = leaveBattlefield;
    leaveBattlefield = function (o, zone) {
        const sandals = o && G && zone === 'gy' && onBf(o.uid) && o.arnSandals && o.arnSandals.turn === G.turn ? o.arnSandals.srcs : [];
        const r = lb.apply(this, arguments);
        sandals.map(onBf).filter(Boolean).forEach(s => (G.trigQ = G.trigQ || []).push({ P: G.players[s.owner], o: s, effects: [cmd('arn_sacSelf', { destroy: true })] }));
        if (o) { delete o.arnHeld; delete o.arnWalk; delete o.arnSandals; delete o.arnStateQ; delete o.arnNoCombat; delete o.arnFoe; delete o.arnColor; }
        return r;
    };
}

Object.assign(CMD, {
    arn_sacSelf(P, e, t, src) {
        delete src.arnStateQ;
        if (!onBf(src.uid)) return;
        if (e.destroy) { destroy(src, 'is destroyed (its creature died)'); return; }
        log(`${src.card.name} is sacrificed.`); fire('sacrificed', { o: src }); dieOrLeave(src, 'gy');
    },
    async arn_serendib(P, e, t, src) {
        const lands = P.bf.filter(l => /\bLand\b/.test(l.card.type));
        if (!lands.length) return;
        // the computer keeps its Islands, and gives up a tapped or basic land first
        const worst = () => lands.slice().sort((a, b) => hasType(a, 'Island') - hasType(b, 'Island') || permValue(a) - permValue(b))[0];
        const l = (lea1Human(P) ? await pickCard(P, lands, `${src.card.name}: sacrifice a land`, { required: true }) : null) || worst();
        const island = hasType(l, 'Island');
        log(`${P.name} ${you(P) ? 'sacrifice' : 'sacrifices'} ${l.card.name}.`); fire('sacrificed', { o: l }); dieOrLeave(l, 'gy');
        if (island) damage(P, 3, src);
        sba();
    },
    arn_erhnam(P, e, t, src) { const x = t && t.o; if (x && onBf(x.uid)) { x.arnWalk = { by: P.i, turn: G.turn }; log(`${x.card.name} gains forestwalk until ${you(P) ? 'your' : `${P.name}'s`} next upkeep.`); } },
    arn_steal(P, e, t, src) {
        const x = t && t.o, s = onBf(src.uid);
        if (!x || !onBf(x.uid) || !s || s.owner !== P.i || x.owner === P.i) return;
        if (e.how === 'oldman' && (!s.tapped || pow(x) > pow(s))) return;
        const from = x.owner;
        if (giveControl(x, P)) x.arnHeld = { src: s.uid, by: P.i, from, how: e.how };
    },
    async arn_mountain(P, e, t, src) {
        const X = G.players[G.active];
        const left = () => X.bf.filter(o => o.tapped && isCreature(o) && (o.card.colors || []).includes('U'));
        for (const o of left().sort((a, b) => permValue(b) - permValue(a))) {
            const plan = planPayment(X, parseCost('{4}'));
            if (!plan) break;
            if (lea1Human(X) && !(await askYes(X, `${src.card.name}: pay {4} to untap ${o.card.name}?`, { card: o.card }))) continue;
            plan.forEach(x => tapSource(X, x)); o.tapped = false;
            log(`${X.name} ${you(X) ? 'pay' : 'pays'} {4} and ${o.card.name} untaps.`);
        }
    },
    arn_ydwen(P, e, t, src) {
        if (!onBf(src.uid) || !Object.values(G.blocks || {}).some(bs => bs.includes(src.uid))) return;
        const won = flipCoin(P);
        log(`${P.name} ${you(P) ? 'flip' : 'flips'} a coin for ${src.card.name} and ${won ? (you(P) ? 'win' : 'wins') : (you(P) ? 'lose' : 'loses')}.`);
        if (won) return;
        for (const a of Object.keys(G.blocks)) { if (!G.blocks[a].includes(src.uid)) continue; G.blocks[a] = G.blocks[a].filter(u => u !== src.uid); if (!G.blocks[a].length) delete G.blocks[a]; }
        src.cantBlockTurn = G.turn; src.tkw.push('cantblock');
        log(`${src.card.name} is removed from combat.`);
    },
    async arn_cyclone(P, e, t, src) {
        if (!onBf(src.uid)) return;
        src.ctr.wind = (src.ctr.wind || 0) + 1;
        const n = src.ctr.wind, plan = planPayment(P, parseCost('{G}'.repeat(n)));
        const safe = P.life > n && !foes(P).every(F => F.life > n * 2);
        const pay = !!plan && (lea1Human(P) ? await askYes(P, `${src.card.name} has ${n} wind counter${n === 1 ? '' : 's'}: pay ${'{G}'.repeat(n)} to deal ${n} damage to each creature and player? (Otherwise it is sacrificed.)`, { card: src.card, yes: 'Pay', no: 'Sacrifice' }) : (safe || P.life > n + 8));
        if (!pay) { log(`${src.card.name} is sacrificed.`); fire('sacrificed', { o: src }); dieOrLeave(src, 'gy'); return; }
        plan.forEach(x => tapSource(P, x));
        allPerms().filter(isCreature).forEach(c => damage(c, n, src));
        G.players.filter(X => !X.out).forEach(X => damage(X, n, src));
        sba();
    },
    async arn_honey(P, e, t, src) {
        const all = allPerms().filter(isCreature);
        if (!all.length) return;
        const low = Math.min(...all.map(pow)), tied = all.filter(c => pow(c) === low);
        let c = tied[0];
        if (tied.length > 1) c = (lea1Human(P) ? await pickCard(P, tied, `${src.card.name}: choose a creature with the least power`, { required: true }) : null)
            || tied.slice().sort((a, b) => (a.owner === P.i) - (b.owner === P.i) || permValue(b) - permValue(a))[0];
        c.regen = 0; destroy(c, src.card.name); sba();
    },
    async arn_bottle(P, e, t, src) {
        const won = flipCoin(P);
        log(`${P.name} ${you(P) ? 'flip' : 'flips'} a coin for ${src.card.name} and ${won ? (you(P) ? 'win' : 'wins') : (you(P) ? 'lose' : 'loses')}.`);
        if (won) await resolveEffects(P, [{ t: 'token', n: 1, p: 5, q: 5, name: 'colorless Djinn', artifact: true, kw: ['flying'] }], null, src);
        else damage(P, 5, src);
    },
    arn_horse(P, e, t, src) { const x = t && t.o; if (x && onBf(x.uid)) { x.tapped = false; x.arnNoCombat = G.turn; log(`${x.card.name} untaps and can neither deal nor take combat damage this turn.`); } },
    arn_sandals(P, e, t, src) {
        const x = t && t.o;
        if (!x || !onBf(x.uid)) return;
        x.tkw.push('islandwalk');
        const s = x.arnSandals && x.arnSandals.turn === G.turn ? x.arnSandals : (x.arnSandals = { turn: G.turn, srcs: [] });
        s.srcs.push(src.uid);
        log(`${x.card.name} gains islandwalk until end of turn.`);
    },
    arn_bird(P, e, t, src) {
        const bird = onBf(src.uid);
        if (!bird || !G.playAnte) return;
        const others = (G.ante || []).filter(c => (G.anteLedger[c.uid] || {}).now === P.i);
        const real = bird.realOwner ?? bird.owner; // the card goes to its owner's ante
        leaveBattlefield(bird, 'exile');
        anteAdd(G.players[real], bird);
        pull(G.players[real].exile, bird);
        if (!(G.ante || []).includes(bird)) return;
        others.forEach(c => { G.ante.splice(G.ante.indexOf(c), 1); c.inAnte = false; c.owner = P.i; P.gy.push(c); log(`${c.card.name} goes from the ante to ${you(P) ? 'your' : `${P.name}'s`} graveyard.`); });
        drawCards(P, 1);
    },
    async arn_jihadChoose(P, e, t, src) {
        const list = foes(P); if (!list.length) return;
        const COLORS = ['W', 'U', 'B', 'R', 'G'], NAMES = ['White', 'Blue', 'Black', 'Red', 'Green'];
        const count = (F, c) => F.bf.filter(o => !o.token && (o.card.colors || []).includes(c)).length;
        let F, c;
        if (lea1Human(P)) {
            F = list.length === 1 ? list[0] : list[await askMode(P, `${src.card.name}: choose an opponent`, list.map(x => x.name))] || list[0];
            c = COLORS[await askMode(P, `${src.card.name}: choose a color`, NAMES)] || COLORS[0];
        } else {
            const best = list.flatMap(X => COLORS.map(k => ({ X, k, n: count(X, k) }))).sort((a, b) => b.n - a.n)[0];
            F = best.X; c = best.k;
        }
        src.arnFoe = F.i; src.arnColor = c;
        log(`${src.card.name} chooses ${F.name} and ${NAMES[COLORS.indexOf(c)].toLowerCase()}.`);
        sba();
    },
});
