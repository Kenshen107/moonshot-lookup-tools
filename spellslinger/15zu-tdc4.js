// Spellslinger Duels - engine pieces for Tarkir Dragonstorm Commander round 4 (2026-12-11): Temur Roar. Wordings: rules/tdc4.js. CMD ids start with td_.

TRIG_FN.td_myCast = (o, ctx) => !!ctx.P && ctx.P.i === o.owner && !!ctx.o;
TRIG_FN.td_dragonHit = (o, ctx) => { if (!ctx.src || ctx.src.owner !== o.owner || !hasType(ctx.src, 'Dragon')) return false; const k = `${G.turn}:${G.tdStep || 0}`; (o.tdBrood = o.tdBrood && o.tdBrood.k === k ? o.tdBrood : { k, n: 0 }).n += (ctx.n || 0); if (o.tdBroodQueued === k) return false; o.tdBroodQueued = k; return true; };
TRIG_FN.td_myLand = (o, ctx) => !!ctx.o && ctx.o.owner === o.owner;
TRIG_FN.td_siegeKhans = (o, ctx) => o.word === 'Khans';
TRIG_FN.td_siegeDragons = (o, ctx) => o.word === 'Dragons' && !!ctx.o && ctx.o.owner === o.owner && isCreature(ctx.o) && has(ctx.o, 'flying');
COND_EXTRA.push([/^it has a \+1\/\+1 counter on it$/, () => (P, o) => !!o && o.counters > 0]);

(function () {
    const f = fire;
    fire = function (ev, ctx = {}) {
        if (G && ev === 'creatureDies' && ctx.o && !ctx.o.token) { if (!G.tdDiedNT || G.tdDiedNT.turn !== G.turn) G.tdDiedNT = { turn: G.turn, n: 0 }; G.tdDiedNT.n++; }
        if (G && ev === 'attacks' && ctx.o) { const d = ctx.o.atkTo !== undefined ? ctx.o.atkTo : G.defender; if (ctx.o.tdForceTurn === G.turn && ctx.o.tdForceTo !== undefined) ctx.o.atkTo = ctx.o.tdForceTo; const dd = ctx.o.atkTo !== undefined ? ctx.o.atkTo : d; if (dd !== undefined && dd !== null) { if (!ctx.o.tdAtkHist || ctx.o.tdAtkHist.turn !== G.turn) ctx.o.tdAtkPrev = ctx.o.tdAtkHist && ctx.o.tdAtkHist.turn !== G.turn ? ctx.o.tdAtkHist : ctx.o.tdAtkPrev, ctx.o.tdAtkHist = { turn: G.turn, to: [] }; if (!ctx.o.tdAtkHist.to.includes(dd)) ctx.o.tdAtkHist.to.push(dd); } }
        return f.apply(this, arguments);
    };
    // Opportunistic Dragon: control returns to the previous controller when the Dragon leaves
    function oppSync() {
        if (!G || !G.players) return;
        allPerms().forEach(x => {
            if (x.tdOppBy === undefined) return;
            if (!allPerms().some(a => a.uid === x.tdOppBy)) { const back = x.tdOppFrom; delete x.tdOppBy; delete x.tdOppFrom; delete x.noAbilBy; if (back !== undefined && G.players[back] && !G.players[back].out && x.owner !== back) giveControl(x, G.players[back]); }
        });
    }
    const sba0 = sba; sba = function () { const r = sba0.apply(this, arguments); oppSync(); return r; };
    const sb = staticBuffs;
    staticBuffs = function (o) { const b = sb.apply(this, arguments); if (o && o.tdOppBy !== undefined) b.kw.push('cantattack', 'cantblock'); return b; };
})();

Object.assign(AI_PRE, {
    td_hammerhead(P) { const sp = G.lastCast; const n = sp && sp.card ? (sp.card.cmc || 0) : 0; return foes(P).flatMap(F => F.bf).filter(x => !/\bLand\b/.test(x.card.type) && (x.card.cmc || 0) <= n && !has(x, 'shroud') && !has(x, 'hexproof')).sort((a, b) => permValue(b) - permValue(a))[0] || null; },
    td_opportunist(P, src) { return foes(P).flatMap(F => F.bf).filter(x => x !== src && (hasType(x, 'Human') || /\bArtifact\b/.test(x.card.type)) && !has(x, 'shroud') && !has(x, 'hexproof')).sort((a, b) => permValue(b) - permValue(a))[0] || null; },
    td_siegeFight(P) { const c = G.ctxRaw && G.ctxRaw.o; if (!c) return null; return foes(P).flatMap(F => F.bf).filter(x => isCreature(x) && pow(c) >= tou(x) && pow(x) < tou(c) && !has(x, 'shroud') && !has(x, 'hexproof')).sort((a, b) => creatureValue(b) - creatureValue(a))[0] || null; },
    td_skarrgan(P) { const t = foes(P).flatMap(F => F.bf).filter(x => isCreature(x) && tou(x) - x.dmg <= 2 && !has(x, 'shroud') && !has(x, 'hexproof')).sort((a, b) => creatureValue(b) - creatureValue(a))[0]; return t ? [{ o: t, n: 2 }] : [{ p: weakestFoe(P), n: 2 }]; }
});
Object.assign(PRE_CMD, {
    async td_hammerhead(P, src) { const n = G.lastCast && G.lastCast.card ? (G.lastCast.card.cmc || 0) : 0; const pool = foes(P).flatMap(F => F.bf).filter(x => !/\bLand\b/.test(x.card.type) && (x.card.cmc || 0) <= n && !has(x, 'shroud') && !has(x, 'hexproof')); return pool.length ? await pickCard(P, pool, `${src.card.name}: return up to one target nonland permanent with mana value ${n} or less`, { optional: true }) : null; },
    async td_opportunist(P, src) { const pool = foes(P).flatMap(F => F.bf).filter(x => x !== src && (hasType(x, 'Human') || /\bArtifact\b/.test(x.card.type)) && !has(x, 'shroud') && !has(x, 'hexproof')); return pool.length ? await pickCard(P, pool, `${src.card.name}: choose target Human or artifact an opponent controls`, { required: true }) : null; },
    async td_siegeFight(P, src) { const pool = foes(P).flatMap(F => F.bf).filter(x => isCreature(x) && !has(x, 'shroud') && !has(x, 'hexproof')); return pool.length ? await pickCard(P, pool, `${src.card.name}: you may have it fight target creature you don't control`, { optional: true }) : null; },
    async td_skarrgan(P, src) {
        const opts = [], labels = [];
        allPerms().filter(x => (isCreature(x) || isPlaneswalker(x)) && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i)).forEach(x => { opts.push({ o: x }); labels.push(`${x.card.name} (${G.players[x.owner].name})`); });
        G.players.filter(X => !X.out).forEach(X => { opts.push({ p: X }); labels.push(`Player: ${X.name}`); });
        const w1 = await pickWord(P, `${src.card.name}: first target (2 damage divided as you choose)`, labels); const i1 = Math.max(0, labels.indexOf(w1));
        const w2 = await pickWord(P, `${src.card.name}: second target, or the same to deal all 2 damage to it`, ['None (all 2 damage to the first)'].concat(labels)); const i2 = ['None (all 2 damage to the first)'].concat(labels).indexOf(w2) - 1;
        if (i2 < 0 || i2 === i1) return [{ ...opts[i1], n: 2 }];
        return [{ ...opts[i1], n: 1 }, { ...opts[i2], n: 1 }];
    }
});
Object.assign(CMD_SCORE, { td_hammerhead: () => 0, td_skarrgan: () => 5, td_harbinger: () => 3, td_territorial: () => 0, td_courser: () => 0 });
Object.assign(CMD, {
    td_hammerhead(P, e, t, src) { const pre = slPre('td_hammerhead'); const x = pre ? pre.v : AI_PRE.td_hammerhead(P); if (!x || !onBf(x.uid)) return; leaveBattlefield(x, 'hand'); log(`${x.card.name} returns to its owner's hand (${src.card.name}).`); },
    async td_broodcaller(P, e, t, src) {
        const k = `${G.turn}:${G.tdStep || 0}`; const n = src.tdBrood && src.tdBrood.k === k ? src.tdBrood.n : (G.ctxRaw && G.ctxRaw.n) || 0; if (n <= 0) return;
        const pool = P.hand.filter(c => !['instant', 'sorcery'].includes(Rx(c).kind) && (c.card.cmc || 0) <= n); if (!pool.length) return;
        const c = P.isAI || AUTOPLAY ? pool.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] : await pickCard(P, pool, `${src.card.name}: you may put a permanent card with mana value ${n} or less onto the battlefield`, { optional: true });
        if (!c) return; pull(P.hand, c); resetObj(c); c.enteredTurn = G.turn; P.bf.push(c); log(`${P.name} puts ${c.card.name} onto the battlefield.`);
        fire(Rx(c).kind === 'land' ? 'landfall' : 'enters', { o: c }); if (Rx(c).etb.length) (G.trigQ = G.trigQ || []).push({ P, o: c, effects: Rx(c).etb });
    },
    td_gadrak(P, e, t, src) { const n = G.tdDiedNT && G.tdDiedNT.turn === G.turn ? G.tdDiedNT.n : 0; for (let k = 0; k < n; k++) makeArtifactToken(P, 'treasure'); if (n) log(`${P.name} creates ${n} Treasure token${n === 1 ? '' : 's'}.`); },
    async td_courser(P, e, t, src) {
        const cmds = (P.command || []).filter(c => c.isCommander && (c.owner === P.i)); if (!cmds.length) return;
        const c = cmds[0];
        const yes = P.isAI || AUTOPLAY ? true : await askYes(P, `${src.card.name}: put ${c.card.name} onto the battlefield?`, { card: c.card }); if (!yes) return;
        pull(P.command, c); resetObj(c); c.isCommander = true; c.enteredTurn = G.turn; c.tkw.push('haste'); P.bf.push(c); fire('enters', { o: c }); if (Rx(c).etb.length) (G.trigQ = G.trigQ || []).push({ P, o: c, effects: Rx(c).etb });
        log(`${c.card.name} enters with haste; it returns to the command zone at the beginning of the next end step.`);
        atEndStep(() => { if (onBf(c.uid)) { pull(P.bf, c); P.command.push(c); resetObj(c); c.isCommander = true; log(`${c.card.name} returns to the command zone.`); } }, `${c.card.name} returns`);
    },
    td_opportunist(P, e, t, src) {
        const pre = slPre('td_opportunist'); const x = pre ? pre.v : AI_PRE.td_opportunist(P, src); if (!x || !onBf(x.uid)) return;
        x.tdOppFrom = x.owner; x.tdOppBy = src.uid; x.noAbilBy = src.uid; giveControl(x, P); x.sick = true; log(`${P.name} gains control of ${x.card.name}; it loses all abilities and can't attack or block.`);
    },
    td_skarrgan(P, e, t, src) {
        const pre = slPre('td_skarrgan'); const list = (pre ? pre.v : AI_PRE.td_skarrgan(P)) || [];
        list.forEach(x => { if (x.o && onBf(x.o.uid)) damage(x.o, x.n, src); else if (x.p && !x.p.out) damage(x.p, x.n, src); }); sba();
    },
    td_stormbreath(P, e, t, src) { foes(P).forEach(F => { const n = F.hand.length; if (n > 0) damage(F, n, src); }); sba(); },
    td_territorial(P, e, t, src) {
        if (!onBf(src.uid)) return;
        const prev = src.tdAtkPrev && src.tdAtkPrev.turn < G.turn ? src.tdAtkPrev.to : (src.tdAtkHist && src.tdAtkHist.turn < G.turn ? src.tdAtkHist.to : []);
        const cand = foes(P).filter(F => !F.out && !prev.includes(F.i));
        if (!cand.length) { src.tapped = true; log(`${src.card.name} becomes tapped (no opponent to attack).`); return; }
        const F = cand[Math.floor(grand() * cand.length)];
        src.forceAtk = G.turn; src.tdForceTurn = G.turn; src.tdForceTo = F.i; log(`${src.card.name} attacks ${F.name} this combat if able.`);
    },
    td_siegeMana(P, e, t, src) { P.pool = (P.pool || []).concat(['G', 'G']); log(`${P.name} adds {G}{G} (${src.card.name}).`); },
    async td_siegeFight(P, e, t, src) {
        const c = G.ctxRaw && G.ctxRaw.o; if (!c) return;
        const pre = slPre('td_siegeFight'); const x = pre ? pre.v : AI_PRE.td_siegeFight(P); if (!x || !onBf(x.uid) || !onBf(c.uid)) return;
        log(`${c.card.name} fights ${x.card.name}.`); damage(x, pow(c), c); damage(c, pow(x), x); p1Fight(c, x); sba();
    },
    td_harbinger(P, e, t, src) { allPerms().filter(c => c !== src && isCreature(c) && has(c, 'flying')).forEach(c => damage(c, 1, src)); sba(); }
});
