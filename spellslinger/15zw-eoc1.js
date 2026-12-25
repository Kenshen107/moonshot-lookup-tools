// Spellslinger Duels - engine pieces for Edge of Eternities Commander: Counter Intelligence (2026-12-12). Wordings: rules/eoc1.js. CMD ids start with ec_.
// Shared pieces (proliferate, -1/-1 counters, Phyrexian mana, sunburst, crimes) are in 15zw-eoc0.js.

const ecIsArt = o => !!o && /\bArtifact\b/.test(o.card.type);
TRIG_FN.ec_sensorAttack = (o, ctx) => (ctx.list || []).some(x => x.owner === o.owner);
TRIG_FN.ec_artAttack = (o, ctx) => (ctx.list || []).some(x => x.owner === o.owner && isCreature(x) && ecIsArt(x));
TRIG_FN.ec_thirtyCounters = (o, ctx) => G.players[o.owner].bf.filter(x => ecIsArt(x) || isCreature(x)).reduce((n, x) => n + ecTotalCtr(x), 0) >= 30;

(function () {
    // Gavel of the Righteous: +1/+1 for each counter on it, double strike with four or more
    const sb = staticBuffs;
    staticBuffs = function (o) {
        const b = sb.apply(this, arguments);
        if (!G || !o || !o.card || !isCreature(o)) return b;
        attachmentsOf(o.uid).forEach(a => { const R = Rx(a); if (lostAbilities(a)) return; const n = ecTotalCtr(a); if (R.ecGavel) { b.p += n; b.q += n; } if (R.ecGavelDS && n >= 4) b.kw.push('double strike'); });
        return b;
    };
    // Inspirit, Flagship Vessel: other artifacts you control have hexproof and indestructible once it has enough charge counters
    const ov = svHasOv;
    svHasOv = function (o, k) {
        if (G && o && o.card && (k === 'hexproof' || k === 'indestructible') && ecIsArt(o) && G.players[o.owner] && G.players[o.owner].bf.some(a => a !== o && Rx(a).ecInspirit && (a.ctr.charge || 0) >= Rx(a).ecInspirit && !lostAbilities(a))) return true;
        return ov.apply(this, arguments);
    };
    // Gavel: Equip - pay {3} or remove a counter from the Equipment
    const ec = equipCost;
    equipCost = function (P, eq, creature) {
        const base = ec.apply(this, arguments);
        if (eq && Rx(eq).equipOrCounter && ecTotalCtr(eq) > 0 && !lostAbilities(eq)) {
            const mode = eq.ecEquipMode || (planPayment(P, base, 0, null, { forType: eq.card.type }) ? 'mana' : 'counter');
            return mode === 'counter' ? parseCost('') : base;
        }
        return base;
    };
    const eqp = equip;
    equip = async function (P, eq, creature) {
        const alt = eq && Rx(eq).equipOrCounter && ecTotalCtr(eq) > 0 && !lostAbilities(eq);
        const free = alt && costTotal(equipCost(P, eq, creature)) === 0 && costTotal(ec(P, eq, creature)) > 0;
        const r = await eqp.apply(this, arguments);
        if (r && free && ecTotalCtr(eq) > 0) ecRemoveOne(eq);
        return r;
    };
    const he = humanEquip;
    humanEquip = async function (uid) {
        const eq = onBf(uid);
        if (eq && Rx(eq).equipOrCounter && ecTotalCtr(eq) > 0 && !lostAbilities(eq) && G.active === seatNow()) {
            const P = G.players[seatNow()];
            if (planPayment(P, ec(P, eq, null), 0, null, { forType: eq.card.type })) eq.ecEquipMode = (await askYes(P, `${eq.card.name}: remove a counter instead of paying {3}? (Cancel = pay {3})`, { card: eq.card, yes: 'Remove a counter', no: 'Pay {3}' })) ? 'counter' : 'mana';
            else eq.ecEquipMode = 'counter';
        }
        try { return await he.apply(this, arguments); } finally { if (eq) delete eq.ecEquipMode; }
    };
    // Darksteel Reactor: twenty charge counters win the game
    const sba0 = sba;
    sba = function () {
        const r = sba0.apply(this, arguments);
        if (G && !G.over && G.players) allPerms().forEach(a => {
            if (!Rx(a).ecReactorWin) return;
            const on = (a.ctr.charge || 0) >= 20 && !lostAbilities(a);
            if (on && !a.ecWinQueued) { a.ecWinQueued = true; (G.trigQ = G.trigQ || []).push({ P: G.players[a.owner], o: a, effects: [{ t: 'winGame' }] }); log(`${a.card.name} has twenty charge counters: its controller wins the game.`); }
            else if (!on) a.ecWinQueued = false;
        });
        return r;
    };
})();
function ecRemoveOne(o, kind) {
    kind = kind || ecKindsOf(o)[0]; if (!kind) return false;
    if (kind === '+1/+1') o.counters--; else if (kind === '-1/-1') o.counters++; else o.ctr[kind]--;
    log(`A ${kind} counter is removed from ${o.card.name}.`); return true;
}
// "Remove N counters from among other artifacts, creatures and planeswalkers you control" (Tekuthal)
async function ecRemoveAmong(P, src, n) {
    for (let k = 0; k < n; k++) {
        const pool = P.bf.filter(x => x !== src && (ecIsArt(x) || isCreature(x) || isPlaneswalker(x)) && ecHasCtr(x));
        if (!pool.length) return;
        let x;
        if (P.isAI || AUTOPLAY) x = pool.slice().sort((a, b) => ((ecCount(b, '-1/-1') > 0) - (ecCount(a, '-1/-1') > 0)) || (permValue(a) - permValue(b)))[0];
        else x = await pickCard(P, pool, `${src.card.name}: remove a counter from a permanent (${k + 1} of ${n})`, { required: true }) || pool[0];
        const kinds = ecKindsOf(x);
        let kind = kinds.find(z => z === '-1/-1') || kinds[0];
        if (!(P.isAI || AUTOPLAY) && kinds.length > 1) kind = await pickWord(P, `Which kind of counter to remove from ${x.card.name}?`, kinds) || kind;
        ecRemoveOne(x, kind);
    }
    sba();
}
Object.assign(AI_PRE, {
    ec_gardens(P, src, e) { const X = Number(e.x); return P.bf.filter(x => ecIsArt(x) && !x.token && (x.card.cmc || 0) === X).sort((a, b) => permValue(b) - permValue(a))[0] || null; },
    ec_inspirit(P, src) { const pool = P.bf.filter(x => x !== src && ecIsArt(x) && !has(x, 'shroud')); if (!pool.length) return null; const x = pool.sort((a, b) => (isCreature(b) - isCreature(a)) || permValue(b) - permValue(a))[0]; return { x, mode: isCreature(x) ? 'plus' : 'charge' }; },
    ec_deepglow(P) { return allPerms().filter(o => ecHasCtr(o) && !has(o, 'shroud') && !(o.owner !== P.i && has(o, 'hexproof'))).filter(o => { const mine = o.owner === P.i; return ecKindsOf(o).every(k => k === '-1/-1' ? !mine : mine || (k === 'stun' || k === 'time')); }); }
});
Object.assign(PRE_CMD, {
    async ec_gardens(P, src, e) { const X = Number(e.x); const pool = P.bf.filter(x => ecIsArt(x) && !x.token && (x.card.cmc || 0) === X && !has(x, 'shroud')); return pool.length ? await pickCard(P, pool, `${src.card.name}: becomes a copy of a nontoken artifact with mana value ${X}`, { required: true }) : null; },
    async ec_inspirit(P, src) {
        const pool = allPerms().filter(x => x !== src && ecIsArt(x) && !has(x, 'shroud') && !(x.owner !== P.i && has(x, 'hexproof')));
        if (!pool.length) return null;
        const x = await pickCard(P, pool, `${src.card.name}: put your choice of a +1/+1 counter or two charge counters on up to one other target artifact`, { optional: true }); if (!x) return null;
        const mode = await askYes(P, `${x.card.name}: put a +1/+1 counter? (Cancel = two charge counters)`, { card: x.card, yes: '+1/+1 counter', no: 'Two charge counters' }) ? 'plus' : 'charge';
        return { x, mode };
    },
    async ec_deepglow(P, src) {
        const pool = allPerms().filter(o => ecHasCtr(o) && !has(o, 'shroud') && !(o.owner !== P.i && has(o, 'hexproof')) && o !== src);
        const chosen = [];
        for (let n = 0; n < 30; n++) { const left = pool.filter(x => !chosen.includes(x)); if (!left.length) break; const pick = await pickCard(P, left, `${src.card.name}: double the counters on any number of target permanents (${n + 1}; skip to stop)`, {}); if (!pick) break; chosen.push(pick); }
        return chosen;
    }
});
Object.assign(CMD_SCORE, { ec_inspirit: () => 4, ec_proliferate: P => (allPerms().some(o => o.owner === P.i && ecHasCtr(o)) ? 6 : 1), ec_ripples: P => (allPerms().some(o => o.owner === P.i && ecHasCtr(o)) ? 5 : 1), ec_sensorCharge: () => 0, ec_seedshark: () => 0, ec_deepglow: P => (allPerms().filter(o => o.owner === P.i && ecHasCtr(o)).length * 2), ec_alibou: () => 6, ec_wake: P => P.gy.filter(ecIsArt).length * 3, ec_luxBlast: () => 20, ec_oracle: P => (P.hand.length < 3 ? 6 : 2), ec_reactor: () => 6 });
Object.assign(CMD, {
    async ec_inspirit(P, e, t, src) {
        const pre = slPre('ec_inspirit'); const c = pre ? pre.v : AI_PRE.ec_inspirit(P, src); if (!c || !c.x || !onBf(c.x.uid)) return;
        if (c.mode === 'plus') putCounters(c.x, 1, P); else tkCounters(c.x, 'charge', 2);
    },
    async ec_proliferate(P, e, t, src) { await ecProliferate(P, src); },
    ec_indestructibleCounter(P, e, t, src) { if (onBf(src.uid)) { addNamedCounter(src, 'indestructible', 1); log(`${src.card.name} gets an indestructible counter.`); } },
    async ec_ripples(P, e, t, src) {
        const got = (await ecProliferate(P, src)).filter(x => x.owner === P.i && onBf(x.uid));
        if (!got.length) return;
        const out = [];
        if (!(P.isAI || AUTOPLAY)) { for (let n = 0; n < 30; n++) { const left = got.filter(x => !out.includes(x) && onBf(x.uid)); if (!left.length) break; const pick = await pickCard(P, left, `${src.card.name}: choose a permanent you control that had a counter put on it to phase out (skip to stop)`, {}); if (!pick) break; out.push(pick); } }
        out.forEach(x => { if (onBf(x.uid)) phaseOut(x); });
    },
    ec_sensorCharge(P, e, t, src) {
        const seen = new Set(); G.attackers.map(onBf).filter(a => a && a.owner === P.i).forEach(a => seen.add(a.atkTo !== undefined ? a.atkTo : G.defender));
        const n = [...seen].filter(i => i !== undefined && i !== P.i).length; for (let k = 0; k < n; k++) tkCounters(src, 'charge', 1);
    },
    ec_luxBlast(P, e, t, src) { foes(P).forEach(F => damage(F, 10, src)); sba(); },
    async ec_seedshark(P, e, t, src) { const sp = G.ctxRaw && G.ctxRaw.o; const x = sp ? (sp.card.cmc || 0) : 0; CMD.ag1_incubate(P, { n: x }, null, src); },
    async ec_deepglow(P, e, t, src) {
        const pre = slPre('ec_deepglow'); const list = (pre ? pre.v : AI_PRE.ec_deepglow(P)) || [];
        list.filter(x => onBf(x.uid)).forEach(x => ecKindsOf(x).forEach(kd => ecAddKind(x, kd, ecCount(x, kd), P)));
        sba();
    },
    async ec_alibou(P, e, t, src) {
        const n = P.bf.filter(x => ecIsArt(x) && x.tapped).length;
        if (t && t.o && onBf(t.o.uid)) damage(t.o, n, src); else if (t && t.p) damage(t.p, n, src);
        sba();
        if (n > 0) await applyEffect(P, { t: 'scry', n }, null, src);
    },
    ec_wake(P, e, t, src) {
        const cards = P.gy.filter(ecIsArt);
        cards.forEach(c => { if (P.gy.includes(c)) { reanimateFrom(P, P, c); const o = onBf(c.uid); if (o) o.tkw.push('haste'); } });
        if (cards.length) log(`${cards.map(c => c.card.name).join(', ')} return${cards.length === 1 ? 's' : ''} to the battlefield with haste.`);
        sba();
    },
    async ec_reactor(P, e, t, src) { if (!onBf(src.uid)) return; if (!(P.isAI || AUTOPLAY) && !(await askYes(P, `${src.card.name}: put a charge counter on it?`, { card: src.card }))) return; tkCounters(src, 'charge', 1); },
    ec_chargeTarget(P, e, t, src) { const x = t && t.o; if (x && onBf(x.uid)) tkCounters(x, 'charge', e.n); },
    ec_gardens(P, e, t, src) {
        const pre = slPre('ec_gardens'); const x = pre ? pre.v : AI_PRE.ec_gardens(P, src, e); if (!x || !onBf(x.uid) || !onBf(src.uid)) return;
        src.copyOf = src.copyOf || src.card; src.card = { ...x.card, id: `${x.card.id}-copy${uidSeq++}` };
        log(`${src.copyOf.name} becomes a copy of ${x.card.name}.`);
    },
    ec_oracle(P, e, t, src) { const X = (t && t.p) || P; drawCards(X, 3); }
});
