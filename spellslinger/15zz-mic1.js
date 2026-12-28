// Spellslinger Duels - Innistrad: Midnight Hunt Commander decks (MIC), 2026-12-27. CMD ids start with mi_. Rules pack: rules/mic1.js. Test: tests/suites/mic1.js.
// Uses helpers from 15zz-otc1.js (otcHuman, otcTokCard, otcMakeTok), 15zz-ncc1.js (ncPre), 15zz-ltc1.js (ltPre), 15x-casting.js (PRE_CMD, AI_PRE, slPre), 15p-trekdecks.js (tdCoven), 15c-uldaros-effects.js (doMill, reanimateFrom).
const miCreatureCard = c => /\bCreature\b/.test(c.card.type);
const miPowerOfCard = c => parseInt(c.card.power, 10) || 0;
const miTokenSpec = (P, name, p, q, colors, text, kw) => { const t = otcMakeTok(P, otcTokCard(name, `Token Creature \u2014 ${name.split(' ').pop()}`, p, q, colors, text)); if (kw) t.tkw = t.tkw || []; return t; };
const miZombie = (P, decayed) => { const t = otcMakeTok(P, otcTokCard('Zombie', 'Token Creature \u2014 Zombie', 2, 2, ['B'], decayed ? 'Decayed' : '')); return t; };
const miGroupByPower = list => { const m = new Map(); list.forEach(c => { const k = pow(c); if (!m.has(k)) m.set(k, []); m.get(k).push(c); }); return m; };
const miCoven = P => tdCoven(P);
const miZombies = P => P.bf.filter(x => isCreature(x) && hasType(x, 'Zombie'));
const miDecayedOn = o => !!o && !!o.miDecayed;

// ---------- triggers ----------
Object.assign(TRIG_FN, {
    mi_selfAttacks: (o, ctx) => (ctx.list || []).includes(o),
    mi_selfEnters: (o, ctx) => ctx.o === o,
    mi_siegeKhans: o => o.word === 'Khans' && G.active === o.owner,
    mi_siegeDragons: o => o.word === 'Dragons' && G.active !== o.owner,
    mi_coven: o => G.active === o.owner && miCoven(G.players[o.owner]),
    mi_always: o => G.active === o.owner,
    mi_hostCreatureDies: (o, ctx) => o.hostPlayer !== undefined && !!ctx.o && !ctx.o.token && isCreature(ctx.o) && ctx.o.owner === o.hostPlayer,
    mi_hostLand: (o, ctx) => o.hostPlayer !== undefined && !!ctx.o && ctx.o.owner === o.hostPlayer,
    mi_oppMilled: (o, ctx) => !!ctx.P && ctx.P.i !== o.owner && (ctx.cards || []).some(c => miCreatureCard(c) && ctx.P.gy.includes(c)),
    mi_mySacCreature: (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && isCreature(ctx.o),
    mi_mySacOther: (o, ctx) => !!ctx.o && ctx.o !== o && ctx.o.owner === o.owner && isCreature(ctx.o),
    mi_selfLeaves: (o, ctx) => ctx.o === o,
    mi_wilhelt: (o, ctx) => !!ctx.o && ctx.o !== o && ctx.o.owner === o.owner && hasType(ctx.o, 'Zombie') && !has(ctx.o, 'decayed'),
    mi_zombieHit: (o, ctx) => {
        const src = ctx.src; if (!src || src.owner !== o.owner || !hasType(src, 'Zombie')) return false;
        const opps = (ctx.hit || []).filter(H => H.i !== o.owner && !H.out); if (!opps.length) return false;
        if (o.miZStep === ctx.step && o.miZTurn === G.turn) return false;
        o.miZStep = ctx.step; o.miZTurn = G.turn; return true;
    }
});

// ---------- wrappers: static abilities ----------
let miConfBusy = false;
const miConformed = o => {
    if (miConfBusy || !G || !o || !o.card || !/\bCreature\b/.test(o.card.type) || /\bLegendary\b/.test(o.card.type)) return false;
    miConfBusy = true;
    try { return permsBy('miCf', s => !!Rx(s).miConform && !lostAbilities(s) && s.hostPlayer !== undefined).some(s => s.hostPlayer === o.owner); } finally { miConfBusy = false; }
};
const MI_NONCREATURE_TYPES = new Set(['Creature', 'Artifact', 'Enchantment', 'Land', 'Planeswalker', 'Battle', 'Instant', 'Sorcery', 'Legendary', 'Basic', 'Snow', 'Tribal', 'Kindred', 'Token', 'Equipment', 'Aura', 'Vehicle', 'Saga', 'Class', 'Case', 'Room', 'Treasure', 'Food', 'Clue', 'Blood', 'Curse']);
{
    const ht = hasType;
    hasType = function (o, t) {
        if (G && o && o.card && typeof t === 'string' && !MI_NONCREATURE_TYPES.has(t) && miConformed(o)) return false;
        if (G && o && o.card && t === 'Zombie' && o.miZombie) return true;
        return ht.apply(this, arguments);
    };
    const bp = basePT;
    basePT = function (o, which) { if (miConformed(o)) return 3; return bp.apply(this, arguments); };
    const sbf = staticBuffs;
    staticBuffs = function (o) {
        const b = sbf.apply(this, arguments);
        if (!G || !o || !o.card || !isCreature(o)) return b;
        if (o.miDecayed && !b.kw.includes('decayed')) b.kw.push('decayed');
        if (o.counters > 0 && permsBy('miBond', s => !!Rx(s).miBond && !lostAbilities(s)).some(s => s.owner === o.owner)) { if (!b.kw.includes('first strike')) b.kw.push('first strike'); }
        permsBy('miKy', s => !!Rx(s).miKyler && !lostAbilities(s)).forEach(s => {
            if (s === o || s.owner !== o.owner || !hasType(o, 'Human')) return;
            const n = Math.max(0, s.counters) + Object.values(s.ctr || {}).reduce((a, v) => a + (+v || 0), 0);
            if (n > 0) { b.p += n; b.q += n; }
        });
        return b;
    };
    const pf = protFrom;
    protFrom = function (o, src) {
        if (G && o && src && src.card && isCreature(src) && o.card && isCreature(o) && hasType(o, 'Human')) {
            if (permsBy('miRd', s => !!Rx(s).miRiders && !lostAbilities(s) && !!s.chosenType).some(s => s.owner === o.owner && hasType(src, s.chosenType))) return true;
        }
        return pf.apply(this, arguments);
    };
    const pm = permMatches;
    permMatches = function (o, filter, P) { if (filter === 'mi:counter') return !!o && !!o.card && isCreature(o) && o.counters > 0; return pm.apply(this, arguments); };
}

// ---------- Kurbis: prevent all damage to a creature this turn; Undead Alchemist: combat damage by Zombies becomes milling ----------
{
    const dm = damage;
    damage = function (target, n, src) {
        if (G && target && target.card && isCreature(target) && target.miPrevent === G.turn && G.noPrevent !== G.turn) { log(`Damage to ${target.card.name} is prevented (Kurbis).`); return; }
        return dm.apply(this, arguments);
    };
    // Called from combatDamage before damage is dealt: each Zombie's combat damage to a player is replaced by that player milling
    window.miZombieMill = function (events) {
        if (!G || !permsBy('miAl', s => !!Rx(s).miAlchemist && !lostAbilities(s)).length) return;
        for (let i = events.length - 1; i >= 0; i--) {
            const [s, t, n] = events[i];
            if (!t || t.life === undefined || !s || !s.card || !isCreature(s) || !hasType(s, 'Zombie')) continue;
            if (!permsBy('miAl', x => !!Rx(x).miAlchemist && !lostAbilities(x)).some(x => x.owner === s.owner)) continue;
            events.splice(i, 1);
            log(`${s.card.name}'s combat damage to ${t.name} is replaced: ${t.name} mills ${n} (Undead Alchemist).`);
            doMill(t, n);
        }
    };
}

// ---------- Zombie damage groups for Hordewing Skaab ----------
{
    const dm = damage;
    damage = function (target, n, src) {
        if (G && G.inCombatDamage && target && target.life !== undefined && src && src.card && src.owner !== target.i && isCreature(src) && hasType(src, 'Zombie')) {
            const z = G.miZStep && G.miZStep.step === G.combatDmgStep && G.miZStep.turn === G.turn ? G.miZStep : (G.miZStep = { step: G.combatDmgStep, turn: G.turn, by: {} });
            (z.by[src.owner] = z.by[src.owner] || new Set()).add(target.i);
        }
        return dm.apply(this, arguments);
    };
}

// ---------- trackers: enters (lists reset), sacrifices (Cleaver Skaab), leaving (Ghoul changes undone) ----------
{
    const f0 = fire;
    fire = function (ev, ctx) {
        if (G && ev === 'enters' && ctx && ctx.o) {
            const R = Rx(ctx.o);
            if (R.miGorex) { ctx.o.miExiledList = ctx.o.miPendingList || []; ctx.o.miPendingList = null; }
            if (R.miGeistFlag) ctx.o.miGeist = [];
        }
        if (G && ev === 'sacrificed' && ctx && ctx.o && G.miAct && G.miAct.miCapture) { G.miAct.miSacCard = ctx.o.card; G.miAct.miSacTok = !!ctx.o.token; }
        return f0.apply(this, arguments);
    };
    const lb = leaveBattlefield;
    leaveBattlefield = function (o, zone) {
        if (G && o && o.miGhoul) {
            if (o.miGhoul.card) o.card = o.miGhoul.card;
            if (o.miGhoul.zombie && o.addedTypes) o.addedTypes = o.addedTypes.filter(t => t !== 'Zombie');
            delete o.miGhoul; delete o.miDecayed;
        }
        return lb.apply(this, arguments);
    };
    const ac = activate;
    activate = async function (P, o, a) {
        if (a && a.miCopySac) { o.miCapture = true; G.miAct = o; }
        try { return await ac.apply(this, arguments); } finally { if (a && a.miCopySac) { o.miCapture = false; G.miAct = null; } }
    };
    const ca = canActivate;
    canActivate = function (P, o, a) {
        if (a && a.miTyrant) {
            if (G.active !== P.i) return null;
            if (P.gy.filter(c => miCreatureCard(c) && hasType(c, 'Zombie')).length < 3) return null;
        }
        return ca.apply(this, arguments);
    };
}

// ---------- Gorex (additional cost, cost cut), Rooftop Storm (alternative cost {0}) ----------
const miRooftopOn = P => !!P && P.bf.some(x => !!Rx(x).miRooftop && !lostAbilities(x));
const miZombieSpell = o => !!o && !!o.card && /\bCreature\b/.test(o.card.type) && hasType(o, 'Zombie');
{
    const co = costOf;
    costOf = function (P, o) {
        let c = co.apply(this, arguments);
        if (!G || !c || !o || !o.card || o._free) return c;
        if (miRooftopOn(P) && miZombieSpell(o) && o.miFree !== false && !o.castAs) return { ...c, generic: 0, W: 0, U: 0, B: 0, R: 0, G: 0, C: 0, x: false };
        if (o.miGorexN && Rx(o).miGorex) c = { ...c, generic: Math.max(0, (c.generic || 0) - 2 * o.miGorexN) };
        return c;
    };
    const cc = canCastNow;
    canCastNow = function (P, o) {
        if (G && o && o.card && Rx(o).miGorex && o.miGorexN === undefined) {
            o.miGorexN = Math.min(P.gy.filter(miCreatureCard).length, Math.ceil(((parseCost(o.card.cost || '').generic) || 0) / 2));
            try { return cc.apply(this, arguments); } finally { o.miGorexN = undefined; }
        }
        return cc.apply(this, arguments);
    };
    const cpay = canPay;
    canPay = function (P, o) {
        if (G && o && o.card && Rx(o).miGorex && o.miGorexN === undefined) {
            o.miGorexN = Math.min(P.gy.filter(miCreatureCard).length, Math.ceil(((parseCost(o.card.cost || '').generic) || 0) / 2));
            try { return cpay.apply(this, arguments); } finally { o.miGorexN = undefined; }
        }
        return cpay.apply(this, arguments);
    };
    const pfr = payFor;
    payFor = function (P, o) {
        const r = pfr.apply(this, arguments);
        if (r && G && o && o.miGorexList && o.miGorexList.length) {
            const done = [];
            o.miGorexList.forEach(c => { if (P.gy.includes(c)) { pull(P.gy, c); P.exile.push(c); done.push(c); } });
            o.miPendingList = (o.miPendingList || []).concat(done);
            log(`${P.name} ${you(P) ? 'exile' : 'exiles'} ${done.map(c => c.card.name).join(', ')} from their graveyard (${o.card.name}).`);
            o.miGorexList = []; o.miGorexN = 0;
        }
        return r;
    };
    const ask = blcOffspringAsk;
    blcOffspringAsk = async function (P, o) {
        await ask.apply(this, arguments);
        o.miFree = undefined; o.miGorexN = 0; o.miGorexList = [];
        if (miRooftopOn(P) && miZombieSpell(o)) o.miFree = await askYes(P, `Pay {0} rather than the mana cost of ${o.card.name}? (Rooftop Storm)`, { card: o.card, yes: 'Pay {0}', no: 'Pay its cost' });
        if (Rx(o).miGorex) {
            const pool = P.gy.filter(miCreatureCard); const mx = Math.min(pool.length, Math.ceil((((costOf(P, o).generic) || 0) + 2 * 0) / 2));
            if (pool.length && mx > 0) {
                const n = await askNumber(P, `Exile how many creature cards from your graveyard to reduce the cost of ${o.card.name} by {2} each?`, 0, mx, 0, { card: o.card, ok: 'Continue' });
                const left = pool.slice();
                for (let k = 0; k < (n || 0); k++) { const x = await pickCard(P, left, `${o.card.name}: exile a creature card (${k + 1} of ${n})`, { required: true }); if (!x) break; left.splice(left.indexOf(x), 1); o.miGorexList.push(x); }
                o.miGorexN = o.miGorexList.length;
            }
        }
    };
    const mx0 = maxX;
    maxX = function (P, o) { const m = mx0.apply(this, arguments); if (o && Rx(o).miHour) return Math.min(m, gsT(P.gy).filter(miCreatureCard).length); return m; };
}

// ---------- the commands ----------
const miAsk = async (P, msg, card) => (otcHuman(P) ? await askYes(P, msg, { card: card && card.card ? card.card : card }) : true);
const miPutBf = (P, c) => {
    const X = G.players.find(y => y.gy.includes(c) || y.exile.includes(c) || y.library.includes(c) || y.hand.includes(c)); if (!X) return null;
    [X.gy, X.exile, X.library, X.hand].forEach(z => { if (z.includes(c)) pull(z, c); });
    resetObj(c); if (X !== P) { c.realOwner = c.owner; c.owner = P.i; }
    c.enteredTurn = G.turn; P.bf.push(c);
    log(`${c.card.name} enters the battlefield under ${you(P) ? 'your' : `${P.name}'s`} control.`);
    fire('enters', { o: c }); if (Rx(c).etb.length) (G.trigQ = G.trigQ || []).push({ P, o: c, effects: Rx(c).etb });
    return c;
};
const miBlackZombie = (P, x) => {
    x.miGhoul = x.miGhoul || {};
    if (!x.miGhoul.card) x.miGhoul.card = x.card;
    x.card = { ...x.card, colors: [...new Set([...(x.card.colors || []), 'B'])], ci: [...new Set([...(x.card.ci || []), 'B'])] };
    if (!hasType(x, 'Zombie')) { x.addedTypes = (x.addedTypes || []).concat('Zombie'); x.miGhoul.zombie = true; }
    x.miDecayed = true;
};
const miPickPowers = async (P, src, msg, pool) => {
    // choose any number of creatures with different powers
    const groups = miGroupByPower(pool); const out = [];
    if (!otcHuman(P)) {
        groups.forEach(list => { const mine = list.filter(c => c.owner === P.i).sort((a, b) => creatureValue(b) - creatureValue(a)); if (mine.length) out.push(mine[0]); });
        return out;
    }
    for (const [pw, list] of [...groups.entries()].sort((a, b) => b[0] - a[0])) {
        const c = list.length === 1 ? ((await askYes(P, `${src.card.name}: ${msg} ${list[0].card.name} (power ${pw})?`, { card: list[0].card })) ? list[0] : null) : await pickCard(P, list, `${src.card.name}: ${msg} (power ${pw}) \u2014 or none`, {});
        if (c) out.push(c);
    }
    return out;
};
// targets chosen as the spell or trigger is put on the stack
Object.assign(PRE_CMD, {
    async mi_siegeTap(P, src) {
        const A = G.players[G.active]; const pool = A.bf.filter(c => isCreature(c) && !has(c, 'shroud') && !protFrom(c, src) && !(has(c, 'hexproof') && c.owner !== P.i));
        if (!pool.length) return null;
        return pool.length === 1 ? pool[0] : await pickCard(P, pool, `${src.card.name}: tap target creature ${A.name} controls`, { required: true });
    },
    async mi_biogenic(P, src) {
        const pool = G.players.flatMap(X => X.bf).filter(c => isCreature(c) && !has(c, 'shroud') && !protFrom(c, src) && !(has(c, 'hexproof') && c.owner !== P.i));
        if (!pool.length) return null;
        const picks = [];
        for (let k = 0; k < 3; k++) { const c = await pickCard(P, pool.filter(x => !picks.includes(x)), `${src.card.name}: target creature ${k + 1} of up to 3${k ? ' (none to stop)' : ''}`, k ? {} : { required: true }); if (!c) break; picks.push(c); }
        const out = picks.map(o => ({ o, n: 0 })); let left = 3;
        for (let k = 0; k < out.length; k++) {
            const last = k === out.length - 1; const mx = left - (out.length - 1 - k);
            const v = last ? left : await askNumber(P, `${src.card.name}: how many of the 3 counters go on ${out[k].o.card.name}?`, 1, Math.max(1, mx), 1, { card: src.card, noCancel: true });
            out[k].n = Math.max(1, Math.min(v || 1, last ? left : mx)); left -= out[k].n;
        }
        return out;
    },
    async mi_hour(P, src) {
        const X = src.xVal || 0; const pool = gsT(P.gy).filter(miCreatureCard); const picks = [];
        for (let k = 0; k < Math.min(X, pool.length); k++) { const c = await pickCard(P, pool.filter(x => !picks.includes(x)), `${src.card.name}: target creature card ${k + 1} of ${X} in your graveyard`, { required: true }); if (!c) break; picks.push(c); }
        return picks;
    },
    async mi_salvation(P, src) {
        const ps = G.players.filter(X => !X.out); const pl = ps.length === 1 ? ps[0] : (await pickPlayer(P, ps, `${src.card.name}: target player (they create the Zombies)`)) || P;
        const pool = G.players.flatMap(X => X.bf).filter(c => isCreature(c) && !has(c, 'shroud') && !protFrom(c, src) && !(has(c, 'hexproof') && c.owner !== P.i));
        const c = pool.length ? await pickCard(P, pool, `${src.card.name}: up to one target creature gets -1/-1 for each Zombie ${pl.name} controls (none to skip)`, {}) : null;
        return { p: pl.i, c };
    }
});
Object.assign(AI_PRE, {
    mi_biogenic: P => {
        const pool = P.bf.filter(c => isCreature(c) && !has(c, 'shroud')); if (!pool.length) return null;
        const best = pool.slice().sort((a, b) => (b.counters - a.counters) || (creatureValue(b) - creatureValue(a)))[0];
        return [{ o: best, n: 3 }];
    },
    mi_hour: (P, src) => gsT(P.gy).filter(miCreatureCard).sort((a, b) => creatureValue(b) - creatureValue(a)).slice(0, src.xVal || 0),
    mi_salvation: (P, src) => {
        const X = src.xVal || 0; const mine = miZombies(P).length + X;
        const foesC = foes(P).flatMap(F => F.bf).filter(c => isCreature(c) && !has(c, 'shroud') && !(has(c, 'hexproof')) && !protFrom(c, src));
        const kill = foesC.filter(c => tou(c) - c.dmg <= mine).sort((a, b) => creatureValue(b) - creatureValue(a))[0] || null;
        return { p: P.i, c: kill };
    }
});
const miSacPick = async (P, pool, n, label) => {
    if (!pool.length || n <= 0) return [];
    if (!otcHuman(P)) return pool.slice().sort((a, b) => (a.token ? -1 : 0) - (b.token ? -1 : 0) || creatureValue(a) - creatureValue(b)).slice(0, n);
    return await chooseSacN(P, pool, Math.min(n, pool.length), label);
};
const miSac = (P, list) => { list.forEach(f => { log(`${P.name} ${you(P) ? 'sacrifice' : 'sacrifices'} ${f.card.name}.`); fire('sacrificed', { o: f }); dieOrLeave(f, 'gy'); }); };
Object.assign(CMD, {
    mi_counters2(P, e, t) { if (t && t.o && onBf(t.o.uid)) { putCounters(t.o, 2, P); log(`${t.o.card.name} gets two +1/+1 counters (Citadel Siege).`); } },
    async mi_siegeTap(P, e, t, src) {
        const x = ltPre('mi_siegeTap'); const A = G.players[G.active];
        let c = x; if (c === undefined) { const pool = A.bf.filter(isCreature); c = pool.length ? (otcHuman(P) ? await pickCard(P, pool, `${src.card.name}: tap target creature ${A.name} controls`, { required: true }) : pool.sort((a, b) => creatureValue(b) - creatureValue(a))[0]) : null; }
        if (!c || !onBf(c.uid) || c.owner !== A.i) return;
        c.tapped = true; fire('tapped', { o: c }); log(`${c.card.name} becomes tapped (Citadel Siege).`);
    },
    mi_cagebreakers(P, e, t, src) {
        const n = P.gy.filter(miCreatureCard).length; if (!n) return;
        for (let k = 0; k < n; k++) { const tok = otcMakeTok(P, otcTokCard('Wolf', 'Token Creature \u2014 Wolf', 2, 2, ['G'], '')); tok.sick = false; putAttacking(tok, src); }
    },
    async mi_angel(P, e, t, src) {
        G.players.forEach(X => X.bf.filter(x => isCreature(x) && hasType(x, 'Zombie')).forEach(z => { log(`${z.card.name} is exiled (${src.card.name}).`); leaveBattlefield(z, 'exile'); }));
        const hum = P.gy.filter(c => miCreatureCard(c) && hasType(c, 'Human'));
        hum.forEach(c => { reanimateFrom(P, P, c); });
    },
    mi_heron(P, e, t, src) { P.bf.filter(x => x !== src && isCreature(x) && hasType(x, 'Human')).forEach(x => { x.tp += 1; x.tq += 1; x.tkw.push('lifelink'); log(`${x.card.name} gets +1/+1 and lifelink until end of turn.`); }); },
    async mi_biogenic(P, e, t, src) {
        const pre = ltPre('mi_biogenic'); let plan = pre;
        if (!Array.isArray(plan)) plan = AI_PRE.mi_biogenic(P, src) || [];
        for (const { o, n } of plan) { if (!o || !onBf(o.uid) || !isCreature(o) || protFrom(o, src)) continue; putCounters(o, n, P); }
        for (const { o } of plan) { if (!o || !onBf(o.uid) || !isCreature(o) || protFrom(o, src)) continue; if (o.counters > 0) putCounters(o, o.counters, P); }
        if (plan.length) log(`${src.card.name}: ${plan.map(x => x.o.card.name).join(', ')} get three +1/+1 counters in all, then double.`);
    },
    async mi_judgment(P, e, t, src) {
        const all = allPerms().filter(isCreature); if (!all.length) return;
        const groups = miGroupByPower(all); const keep = new Set();
        for (const [pw, list] of groups.entries()) {
            let c;
            if (list.length === 1) c = list[0];
            else if (otcHuman(P)) c = await pickCard(P, list, `${src.card.name}: choose a creature with power ${pw} to keep`, { required: true }) || list[0];
            else { const mine = list.filter(x => x.owner === P.i).sort((a, b) => creatureValue(b) - creatureValue(a)); c = mine[0] || list.slice().sort((a, b) => creatureValue(a) - creatureValue(b))[0]; }
            keep.add(c);
        }
        all.filter(c => !keep.has(c)).forEach(c => destroy(c, src.card.name));
    },
    async mi_rescuer(P, e, t, src) {
        const X = Math.max(0, (G.ctxRaw && G.ctxRaw.lki && G.ctxRaw.lki.pow) || 0); let left = X;
        const pool = () => P.gy.filter(c => c !== src && miCreatureCard(c) && miPowerOfCard(c) <= left);
        const picked = [];
        if (otcHuman(P)) { for (;;) { const p = pool(); if (!p.length) break; const c = await pickCard(P, p, `${src.card.name}: return a creature card (power ${left} or less left) \u2014 or stop`, {}); if (!c) break; left -= miPowerOfCard(c); picked.push(c); } }
        else { const all = P.gy.filter(c => c !== src && miCreatureCard(c)).sort((a, b) => creatureValue(b) - creatureValue(a)); all.forEach(c => { if (miPowerOfCard(c) <= left) { left -= miPowerOfCard(c); picked.push(c); } }); }
        picked.forEach(c => { if (P.gy.includes(c)) reanimateFrom(P, P, c); });
        if (P.gy.includes(src)) { pull(P.gy, src); P.exile.push(src); log(`${src.card.name} is exiled.`); }
    },
    async mi_doubleStrike(P, e, t, src) {
        const pool = G.players.flatMap(X => X.bf).filter(isCreature); const list = await miPickPowers(P, src, 'give double strike to', pool);
        list.forEach(c => { c.tkw.push('double strike'); }); if (list.length) log(`${list.map(c => c.card.name).join(', ')} gain double strike until end of turn.`);
    },
    mi_indestructible(P, e, t, src) { if (!miCoven(P)) return; P.bf.filter(isCreature).forEach(c => c.tkw.push('indestructible')); log(`Creatures ${P.name} controls gain indestructible until end of turn.`); },
    mi_wardens(P, e, t, src) { if (!miCoven(P)) return; P.bf.filter(isCreature).forEach(c => { c.tp += 1; }); log(`Creatures ${P.name} controls get +1/+0 until end of turn.`); },
    mi_wallEnter(P, e, t, src) {
        src.miWall = [];
        for (let k = 0; k < foes(P).length; k++) { const c = P.library.pop(); if (!c) break; c.miFaceDown = true; P.exile.push(c); src.miWall.push(c); }
        log(`${P.name} exiles ${src.miWall.length} card${src.miWall.length === 1 ? '' : 's'} from the top of their library face down (${src.card.name}).`);
    },
    mi_wallEnd(P, e, t, src) {
        if (!miCoven(P)) return;
        const c = (src.miWall || []).find(x => P.exile.includes(x)); if (!c) return;
        pull(P.exile, c); delete c.miFaceDown; P.hand.push(c); src.miWall = src.miWall.filter(x => x !== c); log(`${P.name} puts ${c.card.name} into their hand (${src.card.name}).`);
    },
    async mi_harvest(P, e, t, src) {
        const X = new Set(P.bf.filter(isCreature).map(pow)).size; if (!X) { shuffleLib(P); return; }
        const pool = P.library.filter(c => /\bBasic\b/.test(c.card.type) && /\bLand\b/.test(c.card.type)); const picks = [];
        if (otcHuman(P)) { for (let k = 0; k < Math.min(X, pool.length); k++) { const c = await pickCard(P, pool.filter(x => !picks.includes(x)), `${src.card.name}: search for a basic land (${k + 1} of up to ${X}) \u2014 or stop`, {}); if (!c) break; picks.push(c); } }
        else { const have = {}; P.bf.forEach(x => (x.card.colors || []).forEach(c => { have[c] = (have[c] || 0) + 1; })); pool.slice().sort((a, b) => ((have[(a.card.colors || [])[0]] || 0) - (have[(b.card.colors || [])[0]] || 0))).slice(0, X).forEach(c => picks.push(c)); }
        picks.forEach(c => { pull(P.library, c); putOntoBattlefield(P, c, true); });
        if (picks.length) log(`${P.name} puts ${picks.length} basic land${picks.length === 1 ? '' : 's'} onto the battlefield tapped.`);
        shuffleLib(P);
    },
    mi_webs(P, e, t, src) {
        const c = G.ctxRaw && G.ctxRaw.o; if (!c) return; const X = gyOwnerOf(c);
        if (X) { pull(X.gy, c); X.exile.push(c); log(`${c.card.name} is exiled (${src.card.name}).`); }
        otcMakeTok(P, otcTokCard('Spider', 'Token Creature \u2014 Spider', 1, 2, ['G'], 'Reach'));
    },
    mi_kurbis(P, e, t, src) { if (t && t.o && onBf(t.o.uid) && isCreature(t.o)) { t.o.miPrevent = G.turn; log(`All damage that would be dealt to ${t.o.card.name} this turn is prevented (Kurbis).`); } },
    async mi_zealot(P, e, t, src) {
        if (!onBf(src.uid)) return;
        const X = Math.max(0, pow(src)); const pool = G.players.flatMap(Y => Y.bf).filter(isCreature); const list = await miPickPowers(P, src, 'give +X/+X and vigilance to', pool);
        list.forEach(c => { c.tp += X; c.tq += X; c.tkw.push('vigilance'); }); if (list.length) log(`${list.map(c => c.card.name).join(', ')} get +${X}/+${X} and vigilance until end of turn.`);
    },
    mi_runebinder(P, e, t, src) { miZombie(P, false); miZombies(P).forEach(z => putCounters(z, 1, P)); },
    async mi_geralf(P, e, t, src) {
        const milled = [];
        const order = G.players.filter(X => !X.out); const from = order.indexOf(P);
        const seq = order.slice(from).concat(order.slice(0, from));
        seq.forEach(X => { const m = doMill(X, 3) || []; m.forEach(c => milled.push([X, c])); });
        const pool = milled.filter(([X, c]) => miCreatureCard(c) && X.gy.includes(c)); const chosen = [];
        if (otcHuman(P) && pool.length) { for (let k = 0; k < Math.min(2, pool.length); k++) { const c = await pickCard(P, pool.map(x => x[1]).filter(x => !chosen.includes(x)), `${src.card.name}: exile a creature card put into a graveyard this way (up to 2) \u2014 or stop`, {}); if (!c) break; chosen.push(c); } }
        else pool.map(x => x[1]).sort((a, b) => miPowerOfCard(b) - miPowerOfCard(a)).slice(0, 2).forEach(c => chosen.push(c));
        let X = 0; chosen.forEach(c => { const H = G.players.find(y => y.gy.includes(c)); if (H) { pull(H.gy, c); H.exile.push(c); X += miPowerOfCard(c); } });
        log(`${P.name} exiles ${chosen.length} creature card${chosen.length === 1 ? '' : 's'} (total power ${X}).`);
        otcMakeTok(P, otcTokCard('Zombie', 'Token Creature \u2014 Zombie', X, X, ['U'], ''));
    },
    async mi_alchemist(P, e, t, src) {
        const cards = ((G.ctxRaw && G.ctxRaw.cards) || []).filter(miCreatureCard); const F = G.ctxRaw && G.ctxRaw.P; if (!F) return;
        for (const c of cards) { if (!F.gy.includes(c)) continue; pull(F.gy, c); F.exile.push(c); log(`${c.card.name} is exiled (${src.card.name}).`); miZombie(P, false); }
    },
    async mi_deathfang(P, e, t, src) {
        const F = otcHuman(P) ? await chooseFoeTarget(P, `${src.card.name}: target opponent sacrifices a creature`) : weakestFoe(P); if (!F || F.out) return;
        const pool = F.bf.filter(isCreature); if (!pool.length) return;
        const c = pool.length === 1 ? pool[0] : (otcHuman(F) ? await pickCard(F, pool, `${src.card.name}: sacrifice a creature`, { required: true }) : pool.sort((a, b) => creatureValue(a) - creatureValue(b))[0]);
        if (c) miSac(F, [c]);
    },
    async mi_hour(P, e, t, src) {
        const pre = ltPre('mi_hour'); let list = Array.isArray(pre) ? pre : AI_PRE.mi_hour(P, src);
        list = list.filter(c => gsT(P.gy).includes(c)); const copies = [];
        list.forEach(c => { pull(P.gy, c); P.exile.push(c); copies.push(c); });
        copies.forEach(c => {
            const sup = (c.card.type.split(' \u2014 ')[0] || 'Creature'); const card = { ...c.card, type: `${sup} \u2014 Zombie`, colors: ['B'], ci: [...new Set([...(c.card.ci || []), 'B'])] };
            tokenCopyOf(P, card, { p: 4, q: 4 });
        });
        if (copies.length) log(`${P.name} exiles ${copies.length} creature card${copies.length === 1 ? '' : 's'} and creates 4/4 black Zombie copies (${src.card.name}).`);
    },
    async mi_salvation(P, e, t, src) {
        const pre = ltPre('mi_salvation'); const X = src.xVal || 0;
        const pl = pre && G.players[pre.p] ? G.players[pre.p] : P; if (pl.out) return;
        for (let k = 0; k < X; k++) miZombie(pl, false);
        const c = pre ? pre.c : null;
        if (c && onBf(c.uid) && isCreature(c) && !protFrom(c, src)) { const n = miZombies(pl).length; c.tp -= n; c.tq -= n; log(`${c.card.name} gets -${n}/-${n} until end of turn (${src.card.name}).`); }
    },
    mi_cleaver(P, e, t, src) {
        const card = src.miSacCard; if (!card) return;
        for (let k = 0; k < 2; k++) tokenCopyOf(P, card);
        log(`${src.card.name}: two token copies of ${card.name}.`);
    },
    async mi_unbinding(P, e, t, src) {
        const F = G.players[src.hostPlayer]; if (!F || F.out) return;
        const rest = []; let found = null;
        while (F.library.length) { const c = F.library.pop(); if (miCreatureCard(c)) { found = c; break; } rest.push(c); }
        log(`${F.name} reveals ${rest.length + (found ? 1 : 0)} card${rest.length + (found ? 1 : 0) === 1 ? '' : 's'} (${src.card.name}).`);
        rest.forEach(c => F.gy.push(c));
        if (found) { F.library.push(found); reanimateFromLib(P, F, found); }
    },
    async mi_laboratory(P, e, t, src) {
        const X = src.xVal || 0; const pool = miZombies(P); const sacrificed = await miSacPick(P, pool, X, src.card.name);
        miSac(P, sacrificed); const n = sacrificed.length; if (!n) return;
        const revealed = []; const zs = [];
        for (let i = P.library.length - 1; i >= 0 && zs.length < n; i--) { const c = P.library[i]; revealed.push(c); if (miCreatureCard(c) && hasType(c, 'Zombie')) zs.push(c); }
        log(`${P.name} reveals ${revealed.length} card${revealed.length === 1 ? '' : 's'}.`);
        const rest = revealed.filter(c => !zs.includes(c));
        rest.forEach(c => pull(P.library, c)); P.library.unshift(...shuffle(rest.slice()));
        zs.forEach(c => reanimateFromLib(P, P, c));
    },
    async mi_hordewing(P, e, t, src) {
        const z = G.miZStep; const n = z && z.by[P.i] ? z.by[P.i].size : 0; if (!n) return;
        if (!(await miAsk(P, `${src.card.name}: draw ${n} card${n === 1 ? '' : 's'}, then discard that many?`, src))) return;
        drawCards(P, n); for (let k = 0; k < n; k++) { if (!P.hand.length) break; const c = await chooseDiscard(P, src.card.name); if (c) otcDiscard(P, c); }
    },
    async mi_shadowKin(P, e, t, src) {
        if (!onBf(src.uid)) return;
        const milled = []; const order = G.players.filter(X => !X.out); const from = order.indexOf(P); const seq = order.slice(from).concat(order.slice(0, from));
        seq.forEach(X => { (doMill(X, 3) || []).forEach(c => milled.push([X, c])); });
        const pool = milled.filter(([X, c]) => miCreatureCard(c) && X.gy.includes(c)).map(x => x[1]); if (!pool.length) return;
        let pick;
        if (otcHuman(P)) pick = await pickCard(P, pool, `${src.card.name}: exile a creature card milled this way to become a copy of it \u2014 or none`, {});
        else { const best = pool.slice().sort((a, b) => creatureValue(b) - creatureValue(a))[0]; pick = best && creatureValue(best) > creatureValue(src) ? best : null; }
        if (!pick) return;
        const H = G.players.find(y => y.gy.includes(pick)); if (!H) return; pull(H.gy, pick); H.exile.push(pick);
        src.copyOf = src.copyOf || src.card;
        const ability = 'At the beginning of your upkeep, each player mills three cards. You may exile a creature card from among the cards milled this way. If you do, this creature becomes a copy of that card, except it has this ability.';
        src.card = { ...pick.card, id: `${pick.card.id}-skin${uidSeq}`, text: `${pick.card.text || ''}\n${ability}` };
        log(`${src.copyOf.name} becomes a copy of ${pick.card.name}.`);
    },
    mi_restless(P, e, t, src) { const tok = miZombie(P, true); tok.miDecayed = true; },
    async mi_ghouls(P, e, t, src) {
        const taken = [];
        for (const X of G.players.filter(y => !y.out)) {
            const pool = X.gy.filter(miCreatureCard); if (!pool.length) continue;
            const c = otcHuman(P) && pool.length > 1 ? await pickCard(P, pool, `${src.card.name}: choose a creature card in ${X.name}'s graveyard`, { required: true }) : pool.slice().sort((a, b) => creatureValue(b) - creatureValue(a))[0];
            if (c) taken.push([X, c]);
        }
        taken.forEach(([X, c]) => { if (!X.gy.includes(c)) return; reanimateFrom(P, X, c); miBlackZombie(P, c); });
        if (taken.length) log(`${taken.map(x => x[1].card.name).join(', ')} are black Zombies with decayed.`);
    },
    mi_gorexHand(P, e, t, src) {
        const list = (src.miExiledList || []).filter(c => P.exile.includes(c)); if (!list.length) return;
        const c = list[rand(list.length)]; pull(P.exile, c); P.hand.push(c); src.miExiledList = src.miExiledList.filter(x => x !== c);
        log(`${P.name} puts ${c.card.name} (chosen at random) into their hand (${src.card.name}).`);
    },
    mi_geistcatch(P, e, t, src) {
        const c = G.ctxRaw && G.ctxRaw.o; if (!c || !onBf(src.uid)) return;
        const tok = c.token; const X = G.players.find(y => y.gy.includes(c));
        if (X && !tok) { pull(X.gy, c); X.exile.push(c); (src.miGeist = src.miGeist || []).push(c); log(`${c.card.name} is exiled (${src.card.name}).`); }
        if (tok) { putCounters(src, 1, P); log(`${src.card.name} gets a +1/+1 counter (a token was sacrificed).`); }
    },
    mi_geistReturn(P, e, t, src) {
        const list = (src.miGeist || []).slice(); src.miGeist = [];
        list.forEach(c => { if (G.players.some(X => X.exile.includes(c))) miPutBf(P, c); });
    },
    async mi_rotbelly(P, e, t, src) {
        const pool = miZombies(P); if (!pool.length) return;
        let list = [];
        if (otcHuman(P)) { const left = pool.slice(); for (let k = 0; k < 3; k++) { const c = await pickCard(P, left, `${src.card.name}: sacrifice a Zombie (${k + 1} of up to 3) \u2014 or stop`, {}); if (!c) break; left.splice(left.indexOf(c), 1); list.push(c); } }
        else { const foeMax = Math.max(0, ...foes(P).map(F => F.bf.filter(isCreature).length)); list = pool.filter(c => c.token || creatureValue(c) < 3).sort((a, b) => creatureValue(a) - creatureValue(b)).slice(0, Math.min(3, foeMax)); }
        if (!list.length) return;
        miSac(P, list);
        for (const F of foes(P)) { const fp = F.bf.filter(isCreature); const n = Math.min(list.length, fp.length); if (!n) continue; const fs = otcHuman(F) ? await chooseSacN(F, fp, n, src.card.name) : fp.sort((a, b) => creatureValue(a) - creatureValue(b)).slice(0, n); miSac(F, fs); }
    },
    mi_tyrant(P, e, t, src) {
        const pool = P.gy.filter(c => miCreatureCard(c) && hasType(c, 'Zombie')); if (!pool.length) return;
        const c = pool[rand(pool.length)]; reanimateFrom(P, P, c);
    },
    mi_wilhelt(P, e, t, src) { miZombie(P, true).miDecayed = true; },
    async mi_wilheltEnd(P, e, t, src) {
        const pool = miZombies(P); if (!pool.length) return;
        let c;
        if (otcHuman(P)) c = await pickCard(P, pool, `${src.card.name}: you may sacrifice a Zombie to draw a card \u2014 or none`, {});
        else { const fodder = pool.filter(x => x !== src && (x.token || has(x, 'decayed') || creatureValue(x) < 3)).sort((a, b) => creatureValue(a) - creatureValue(b)); c = fodder[0] || null; }
        if (!c) return; miSac(P, [c]); drawCards(P, 1);
    }
});
Object.assign(CMD_SCORE, {
    mi_biogenic: P => (P.bf.some(isCreature) ? 6 : 0),
    mi_judgment: P => { const all = allPerms().filter(isCreature); const mine = P.bf.filter(isCreature).length; const dist = new Set(all.map(pow)).size; return all.length - dist >= 3 && all.length - dist > mine - dist ? 9 : 0; },
    mi_harvest: P => (P.bf.some(isCreature) && P.library.some(c => /\bBasic\b/.test(c.card.type)) ? 5 : 0),
    mi_hour: P => (P.gy.filter(miCreatureCard).length >= 2 ? 7 : 0),
    mi_salvation: () => 7,
    mi_laboratory: P => (miZombies(P).length >= 2 ? 6 : 0),
    mi_ghouls: () => 9,
    mi_runebinder: () => 6, mi_geralf: () => 5, mi_cleaver: P => (miZombies(P).length >= 2 ? 6 : 0), mi_tyrant: () => 5,
    mi_kurbis: () => 0, mi_deathfang: () => 6, mi_rotbelly: () => 4, mi_hordewing: () => 3,
    mi_zealot: () => 3, mi_doubleStrike: () => 4, mi_cagebreakers: () => 6, mi_siegeTap: () => 4, mi_counters2: () => 5,
    mi_webs: () => 4, mi_unbinding: () => 5, mi_restless: () => 3, mi_shadowKin: () => 4, mi_alchemist: () => 4, mi_rescuer: () => 4
});
