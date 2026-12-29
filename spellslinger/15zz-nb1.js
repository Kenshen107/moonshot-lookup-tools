// Spellslinger Duels - engine pieces for the cards named in players' "Deck Support" reports (2026-12-29). Wordings: rules/nb1.js. CMD ids start with nb_.

const nbPerson = P => !(P.isAI || (AUTOPLAY && !window.__PRE_FORCE));
const nbAsk = async (P, text, src, aiYes) => (nbPerson(P) ? askYes(P, text, { card: src.card }) : aiYes);
const nbHas = flag => !!G && allPerms().some(x => Rx(x)[flag] && !lostAbilities(x));
const nbMine = (P, flag) => P.bf.filter(x => Rx(x)[flag] && !lostAbilities(x));
const nbOpps = P => foes(P).filter(F => !F.out);
// the player the creature dealt combat damage to
const nbHitPlayer = () => (G.ctxRaw && (G.ctxRaw.hit || [])[0]) || null;

COND_EXTRA.push([/^nb an opponent is corrupted$/, () => P => nbOpps(P).some(F => (F.poison || 0) >= 3)]);
COND_EXTRA.push([/^nb three lands in your graveyard$/, () => P => P.gy.filter(x => /\bLand\b/.test(x.card.type)).length >= 3]);
COND_EXTRA.push([/^nb you control a Forest$/, () => P => P.bf.some(x => hasType(x, 'Forest'))]);
COUNT_EXTRA.push([/^nb page counters$/, () => o => (o.ctr && o.ctr.page) || 0]);

Object.assign(TRIG_FN, {
    nb_selfAttacks: (o, ctx) => (ctx.list || []).includes(o),
    nb_myMain: o => G.active === o.owner,
    nb_castExile: (o, ctx) => !!ctx.P && ctx.P.i === o.owner && !!ctx.o && ctx.o.sx_castZone === 'exile',
    // a permanent spell enters from the stack, so only a permanent that went straight from exile to the battlefield counts here
    nb_fromExile: (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && ctx.o.k4From === 'exile' && !ctx.o.nbWasCast && !(/\bLand\b/.test(ctx.o.card.type) && !isCreature(ctx.o)),
    nb_landFromExile: (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && ctx.o.k4From === 'exile' && !ctx.o.nbWasCast && !isCreature(ctx.o),
    nb_valakut: (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && hasType(ctx.o, 'Mountain') && G.players[o.owner].bf.filter(x => x !== ctx.o && hasType(x, 'Mountain')).length >= 5,
    nb_bigEnters: (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && isCreature(ctx.o) && (ctx.o.card.cmc || 0) >= 5,
});

// ---- Ezio's freerunning grant ----
function nbFreerun(P, o) {
    if (!G || !o || !o.card || !hasType(o, 'Assassin')) return null;
    const src = nbMine(P, 'nbFreerunGrant')[0];
    return src ? Rx(src).nbFreerunGrant : null;
}

// ---- Toxic from Karumonix ----
function nbToxic(src) {
    if (!src || !src.card || !hasType(src, 'Rat')) return 0;
    return G.players[src.owner].bf.filter(x => x !== src && Rx(x).nbRatToxic && !lostAbilities(x)).length;
}

// ---- Mirri ----
{
    const da = declareAttackers;
    declareAttackers = function (P, list) {
        // "no more than one creature can attack you each combat" while a Mirri is tapped
        if (G && list && list.length > 1) {
            const guarded = new Set(allPerms().filter(x => Rx(x).nbMirriTapped && x.tapped && !lostAbilities(x)).map(x => x.owner));
            const seen = new Set();
            list = list.filter(o => {
                const to = G.players.length > 2 ? (o.atkTo ?? G.defender) : 1 - P.i;
                if (!guarded.has(to)) return true;
                if (seen.has(to)) { log(`${o.card.name} can't attack ${G.players[to].name}: only one creature may attack that player each combat (Mirri).`); return false; }
                seen.add(to); return true;
            });
        }
        if (G) G.nbCombatN = (G.nbCombatN || 0) + 1;
        return da.call(this, P, list);
    };
    const fm = fixMenace;
    fixMenace = function () {
        const r = fm.apply(this, arguments);
        const m = G && G.nbMirri;
        if (m && m.turn === G.turn && m.combat === G.nbCombatN) {
            const used = new Set();
            for (const [a, bs] of Object.entries(G.blocks)) {
                const keep = bs.filter(uid => {
                    const b = onBf(uid);
                    if (!b || b.owner === m.by) return true;
                    if (used.has(b.owner)) return false;
                    used.add(b.owner); return true;
                });
                if (keep.length !== bs.length) log('Each opponent can block with only one creature this combat (Mirri).');
                if (keep.length) G.blocks[a] = keep; else delete G.blocks[a];
            }
        }
        return r;
    };
}

// ---- "each of your postcombat main phases", and firebending mana that lasts until end of combat ----
{
    const fm2 = fireMain2;
    fireMain2 = function () {
        if (G) {
            G.players.forEach(P => {
                const n = P.nbCombatR || 0;
                if (!n) return;
                P.nbCombatR = 0;
                for (let k = 0; k < n; k++) { const i = P.pool.indexOf('R'); if (i < 0) break; P.pool.splice(i, 1); }
                if (P.keepPoolTurn === G.turn && !P.pool.length) P.keepPoolTurn = 0;
            });
        }
        const r = fm2.apply(this, arguments);
        if (G) { const key = `${G.turn}:${G.nbCombatN || 0}`; if (G.nbMainKey !== key) { G.nbMainKey = key; fire('postMain'); } }
        return r;
    };
}
function nbAddCombatMana(P, n, src) {
    if (n <= 0) return;
    P.pool = (P.pool || []).concat(Array(n).fill('R')); P.keepPoolTurn = G.turn; P.nbCombatR = (P.nbCombatR || 0) + n;
    log(`${P.name} ${you(P) ? 'add' : 'adds'} ${'{R}'.repeat(Math.min(n, 12))} (${src.card.name}: firebending ${n}, until end of combat).`);
}

// ---- marks used by the triggers above ----
{
    const cs = castSpell;
    castSpell = async function (P, o) { if (o) o.nbWasCast = true; return cs.apply(this, arguments); };
    const lb = leaveBattlefield;
    leaveBattlefield = function (o) { const r = lb.apply(this, arguments); if (o) { o.nbWasCast = false; o.nbFb = null; o.nbNoShadow = 0; } return r; };
    const f = fire;
    fire = function (ev, ctx = {}) {
        if (G && ev === 'attacks' && ctx.list) {
            ctx.list.forEach(o => {
                if (o.nbFb && o.nbFb.turn === G.turn) (G.trigQ = G.trigQ || []).push({ P: G.players[o.owner], o, effects: [cmd('nb_firebend', { n: o.nbFb.n })] });
            });
        }
        return f.apply(this, arguments);
    };
    const hh = has;
    has = function (o, k) { if (k === 'shadow' && o && o.nbNoShadow && G && o.nbNoShadow === G.turn) return false; return hh.apply(this, arguments); };
}

// ---- Cover of Darkness ----
{
    const sbf = staticBuffs;
    staticBuffs = function (o) {
        const b = sbf.apply(this, arguments);
        if (G && o && o.card && isCreature(o) && !b.kw.includes('fear') && allPerms().some(a => Rx(a).nbChosenFear && a.chosenType && hasType(o, a.chosenType) && !lostAbilities(a))) b.kw.push('fear');
        return b;
    };
}

// ---- Gond Gate: mana of any color another Gate could produce, and Gates enter untapped ----
{
    const mo = manaOf;
    manaOf = function (o) {
        const m = mo.apply(this, arguments);
        if (!G || !o || !Rx(o).nbGateMana || lostAbilities(o) || G.nbGateBusy) return m;
        G.nbGateBusy = true;
        const cols = new Set((m && m.colors) || []);
        cols.add('C');
        G.players[o.owner].bf.filter(x => x !== o && hasType(x, 'Gate')).forEach(x => { if (Rx(x).nbGateMana) return; const xm = mo.call(this, x); if (xm) (xm.colors || []).filter(c => 'WUBRG'.includes(c)).forEach(c => cols.add(c)); });
        G.nbGateBusy = false;
        return { ...(m || { n: 1 }), colors: [...cols], n: 1 };
    };
    const lu = landsUntappedFor;
    landsUntappedFor = function (X) { return lu.apply(this, arguments); };
    const f = fire;
    fire = function (ev, ctx = {}) {
        if (G && ev === 'landfall' && ctx.o && ctx.o.tapped && hasType(ctx.o, 'Gate') && G.players[ctx.o.owner].bf.some(a => Rx(a).nbGatesUntapped && !lostAbilities(a))) ctx.o.tapped = false;
        return f.apply(this, arguments);
    };
}

// ---- Loading Zone ----
{
    const tk = tkCounterMult;
    tkCounterMult = function (o, kind, n) {
        let k = tk.apply(this, arguments);
        if (G && o && o.card && n > 0 && (isCreature(o) || /\b(Spacecraft|Planet)\b/.test(o.card.type))) {
            const z = G.players[o.owner].bf.filter(a => Rx(a).nbLoadingZone && !lostAbilities(a)).length;
            if (z) k *= 2 ** z;
        }
        return k;
    };
    // -1/-1 counters don't go through the counter doublers, so Loading Zone is applied to them here (cards and wither / infect damage)
    const zones = o => (G && o && o.card && isCreature(o) ? G.players[o.owner].bf.filter(a => Rx(a).nbLoadingZone && !lostAbilities(a)).length : 0);
    const pm = putMinus;
    putMinus = function (o, n, by) { const z = zones(o); return pm.call(this, o, z && n > 0 ? n * 2 ** z : n, by); };
    const dm = damage;
    damage = function (target, n, src) {
        const c = target && target.card ? target.counters : null;
        const r = dm.apply(this, arguments);
        if (c !== null && target.counters < c) { const z = zones(target); if (z) target.counters -= (c - target.counters) * (2 ** z - 1); }
        return r;
    };
}

// ---- All Will Be One: notice every counter as it is put on a permanent or player ----
const nbCtrOf = o => {
    const m = {};
    if (o.counters > 0) m['+1/+1'] = o.counters; else if (o.counters < 0) m['-1/-1'] = -o.counters;
    for (const [k, v] of Object.entries(o.ctr || {})) if (v > 0) m[k] = v;
    return m;
};
const nbPlayerCtr = X => ({ poison: X.poison || 0, energy: X.energy || 0, experience: X.exp || 0, rad: X.rad || 0 });
const nbGrown = (before, after) => Object.keys(after).reduce((a, k) => a + Math.max(0, after[k] - (before[k] || 0)), 0);
// actor: the player who is putting counters now; without one, the controller of the permanent (entering with counters)
function nbScan(actor) {
    if (!G || G.over) return;
    const watchers = allPerms().filter(x => Rx(x).nbAWBO && !lostAbilities(x));
    if (!watchers.length) { G.nbSeen = null; return; }
    const baseline = !G.nbSeen;
    if (baseline) G.nbSeen = { perms: new Map(), players: new Map() };
    const hits = [];
    for (const o of allPerms()) {
        const now = nbCtrOf(o), was = G.nbSeen.perms.get(o);
        G.nbSeen.perms.set(o, now);
        if (baseline) continue;
        const n = nbGrown(was || {}, now);
        if (n > 0) hits.push({ n, who: actor || G.players[o.owner], name: o.card.name });
    }
    for (const o of [...G.nbSeen.perms.keys()]) if (!onBf(o.uid)) G.nbSeen.perms.delete(o);
    for (const X of G.players) {
        const now = nbPlayerCtr(X), was = G.nbSeen.players.get(X);
        G.nbSeen.players.set(X, now);
        if (baseline || !was) continue;
        const n = nbGrown(was, now);
        if (n > 0) hits.push({ n, who: actor || G.players[G.active], name: X.name });
    }
    for (const h of hits) {
        for (const w of watchers) {
            if (G.players[w.owner] !== h.who) continue;
            log(`${w.card.name}: ${h.n} counter${h.n === 1 ? '' : 's'} put on ${h.name}.`);
            (G.trigQ = G.trigQ || []).push({ P: h.who, o: w, effects: [cmd('nb_awbo', { n: h.n, target: 'nbFoeThing' })] });
        }
    }
}
{
    const re = resolveEffects;
    resolveEffects = async function (P) {
        nbScan(null);
        try { return await re.apply(this, arguments); }
        finally { nbScan(P); }
    };
    const ac = activate;
    activate = async function (P, o) {
        nbScan(null);
        const r = await ac.apply(this, arguments);
        nbScan(P);
        return r;
    };
    const cd = combatDamage;
    combatDamage = function () {
        nbScan(null);
        const r = cd.apply(this, arguments);
        nbScan(G && G.players[G.active]);
        return r;
    };
    const sb = sba;
    sba = function () { nbScan(null); const r = sb.apply(this, arguments); nbScan(null); return r; };
}

// ---- custom targets ----
{
    const vt = validTargets;
    validTargets = function (P, e, src) {
        if (e.target === 'nbFoeThing') {
            const out = nbOpps(P).map(p => ({ p }));
            out.push(...allPerms().filter(o => o.owner !== P.i && (isCreature(o) || isPlaneswalker(o)) && !has(o, 'shroud') && !has(o, 'hexproof') && !protFrom(o, src)).map(o => ({ o })));
            return out;
        }
        if (e.target === 'nbHisThing') return allPerms().filter(o => o.owner === e.nbWho && (isCreature(o) || isPlaneswalker(o)) && !has(o, 'shroud') && !(has(o, 'hexproof') && o.owner !== P.i) && !protFrom(o, src)).map(o => ({ o }));
        if (e.target === 'nbMulticolored') return vt.call(this, P, { ...e, target: 'creature' }, src).filter(t => t.o && (t.o.card.colors || []).length > 1);
        return vt.apply(this, arguments);
    };
}

// ---- damage: Chandra's Incinerator ----
{
    const dm = damage;
    damage = function (target, n, src) {
        const isP = target && target.life !== undefined;
        const before = isP ? target.life + 0 : 0, pb = isP ? target.poison || 0 : 0;
        const r = dm.apply(this, arguments);
        if (G && isP && !G.inCombatDamage) {
            const dealt = Math.max(0, before - target.life) + Math.max(0, (target.poison || 0) - pb);
            if (dealt > 0) {
                if (target.nbNcTurn !== G.turn) { target.nbNcTurn = G.turn; target.nbNc = 0; }
                target.nbNc += dealt;
                const S = src && src.owner !== undefined && G.players[src.owner];
                if (S && S !== target) nbMine(S, 'nbIncinerate').forEach(w => (G.trigQ = G.trigQ || []).push({ P: S, o: w, effects: [cmd('nb_incinerate', { n: dealt, target: 'nbHisThing', nbWho: target.i })] }));
            }
        }
        return r;
    };
    const co = costOf;
    costOf = function (P, o) {
        const c = co.apply(this, arguments);
        if (G && o && o.card && Rx(o).nbNonCombatLess) {
            const x = nbOpps(P).reduce((a, F) => a + (F.nbNcTurn === G.turn ? F.nbNc : 0), 0);
            if (x) return { ...c, generic: Math.max(0, (c.generic || 0) - x) };
        }
        return c;
    };
}

// ---- Haste Magic: the exiled card can be played until your next end step ----
{
    const cc = canCastNow;
    canCastNow = function (P, o) { if (G && o && o.nbUntilEnd === G.turn && G.phase === 'end') return false; return cc.apply(this, arguments); };
}

// ---- Sunforger: unattach as part of the cost ----
{
    const ca = canActivate;
    canActivate = function (P, o, a) {
        if (a && a.cost && a.cost.nbUnattach && !o.attachedTo && !G.nbPaying) return false;
        return ca.apply(this, arguments);
    };
    const ac = activate;
    activate = async function (P, o, a) {
        if (!(a && a.cost && a.cost.nbUnattach)) return ac.apply(this, arguments);
        const host = o.attachedTo;
        if (!host || !canActivate(P, o, a)) return false;
        o.attachedTo = null; attVer++; G.nbPaying = true;
        try {
            const ok = await ac.apply(this, arguments);
            if (ok === false) { o.attachedTo = host; attVer++; } else log(`${o.card.name} is unattached.`);
            return ok;
        } finally { G.nbPaying = false; }
    };
}

Object.assign(CMD, {
    async nb_megaTyrant(P, e, t, src) {
        if (!onBf(src.uid) || !src.front || !src.front.back || src.card !== src.front) return;
        lifeWatch();
        const lost = nbOpps(P).reduce((a, F) => a + (F.lostTurn === G.turn ? (F.lostN || 0) : 0), 0);
        if (!(await nbAsk(P, `${src.card.name}: convert it and add {C} for each life your opponents lost this turn (${lost})?`, src, lost >= 3))) return;
        CMD.br_convert(P, e, t, src);
        if (lost > 0) { P.pool = (P.pool || []).concat(Array(lost).fill('C')); log(`${P.name} ${you(P) ? 'add' : 'adds'} ${lost} colorless mana.`); }
    },
    async nb_megaForce(P, e, t, src) {
        const arts = sacCandidates(P, src, 'artifact').filter(x => x !== src);
        if (!arts.length) return;
        const pick = nbPerson(P) ? await pickCard(P, arts, `${src.card.name}: sacrifice another artifact? (optional)`, { required: false })
            : arts.slice().sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0)).find(a => (a.card.cmc || 0) >= 2 || a.token) || null;
        if (!pick) return;
        const mv = pick.card.cmc || 0;
        log(`${P.name} ${you(P) ? 'sacrifice' : 'sacrifices'} ${pick.card.name}.`);
        fire('sacrificed', { o: pick }); dieOrLeave(pick, 'gy');
        // the reflexive "when you do" ability: its target is chosen as it goes on the stack
        (G.trigQ = G.trigQ || []).push({ P, o: src, effects: [cmd('nb_megaBlast', { n: mv, target: 'creature' })] });
    },
    nb_megaBlast(P, e, t, src) {
        const x = t && t.o; if (!x || !onBf(x.uid)) return;
        const need = Math.max(0, (has(src, 'deathtouch') ? 1 : tou(x) - (x.dmg || 0)));
        const n = e.n || 0;
        if (n <= need) { damage(x, n, src); log(`${src.card.name} deals ${n} damage to ${x.card.name}.`); return; }
        const extra = n - need, ctl = G.players[x.owner];
        if (need) damage(x, need, src);
        damage(ctl, extra, src);
        log(`${src.card.name} deals ${need} damage to ${x.card.name} and the excess ${extra} to ${ctl.name}.`);
        if (onBf(src.uid)) CMD.br_convert(P, e, t, src);
    },
    async nb_ezio(P, e, t, src) {
        const X = nbHitPlayer();
        if (!X || X.out || X.life > 10) return;
        const cost = parseCost('{W}{U}{B}{R}{G}'), plan = planPayment(P, cost);
        if (!plan) return;
        if (!(await nbAsk(P, `${src.card.name}: pay {W}{U}{B}{R}{G} and ${X.name} loses the game?`, src, true))) return;
        plan.forEach(x => tapSource(P, x));
        if (X.bf.some(c => Rx(c).cantLose && !lostAbilities(c))) { log(`${X.name} can't lose the game.`); return; }
        const why = `${src.card.name}: ${X.name} loses the game.`;
        log(why);
        if (G.players.length === 2) endGame(1 - X.i, why);
        else { eliminate(X, why); sba(); }
    },
    nb_firebend(P, e, t, src) { nbAddCombatMana(P, e.n !== undefined ? e.n : Math.max(0, pow(src)), src); },
    nb_counterAll(P) { P.bf.filter(isCreature).forEach(c => putCounters(c, 1, P)); },
    nb_iroh(P, e, t, src) {
        P.bf.filter(c => isCreature(c) && (c.counters !== 0 || Object.values(c.ctr || {}).some(v => v > 0))).forEach(c => {
            const n = c.nbFb && c.nbFb.turn === G.turn ? c.nbFb.n : 0;
            c.nbFb = { turn: G.turn, n: n + 2 };
            log(`${c.card.name} gains firebending 2 until end of turn (${src.card.name}).`);
        });
    },
    async nb_dragonMana(P) {
        const COL = ['W', 'U', 'B', 'R', 'G'], NAMES = ['White', 'Blue', 'Black', 'Red', 'Green'], cols = [];
        for (let k = 0; k < 2; k++) {
            let c = 'R';
            if (nbPerson(P)) c = COL[NAMES.indexOf(await pickWord(P, `Sarkhan: mana ${k + 1} of 2 (for Dragon spells)`, NAMES))] || 'R';
            else {
                const need = P.hand.filter(o => hasType(o, 'Dragon')).flatMap(o => Object.keys(costOf(P, o)).filter(x => COL.includes(x) && costOf(P, o)[x]));
                c = need[k % (need.length || 1)] || 'R';
            }
            cols.push(COL.includes(c) ? c : 'R');
        }
        P.pool = (P.pool || []).concat(cols.map(c => `${c}:Dragon`));
        log(`${P.name} ${you(P) ? 'add' : 'adds'} ${cols.map(c => `{${c}}`).join('')} for Dragon spells.`);
    },
    async nb_valakut(P, e, t, src) {
        if (!t || P.bf.filter(x => x !== G.ctxObj && hasType(x, 'Mountain')).length < 5) return; // "if you control at least five other Mountains" is checked again (603.4)
        if (!(await nbAsk(P, `${src.card.name}: deal 3 damage?`, src, true))) return;
        const x = t.p || t.o; if (!x) return;
        damage(x, 3, src); log(`${src.card.name} deals 3 damage to ${x.name || x.card.name}.`);
    },
    nb_mirri(P) { G.nbMirri = { turn: G.turn, combat: G.nbCombatN, by: P.i }; log('Each opponent can block with only one creature this combat.'); },
    async nb_sunforger(P, e, t, src) {
        const pool = P.library.filter(o => /\bInstant\b/.test(o.card.type) && (o.card.colors || []).some(c => c === 'R' || c === 'W') && (o.card.cmc || 0) <= 4 && rulesFor(o.card).support !== 'none');
        const pick = !pool.length ? null : nbPerson(P) ? await pickCard(P, pool, `${src.card.name}: cast a red or white instant (mana value 4 or less) without paying`, { required: false })
            : pool.slice().sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
        if (pick) await castFreeFrom(P, pick);
        else log(`${src.card.name}: nothing found.`);
        shuffle(P.library);
    },
    nb_bodyMind(P, e, t, src) {
        const X = nbHitPlayer();
        resolveEffects(P, [{ t: 'token', n: 1, p: 2, q: 2, name: 'green Wolf', kw: [] }], null, src);
        if (X && !X.out) { doMill(X, 10); log(`${X.name} ${you(X) ? 'mill' : 'mills'} ten cards.`); }
    },
    async nb_truthJustice(P, e, t, src) {
        const mine = P.bf.filter(isCreature);
        if (mine.length) {
            const c = nbPerson(P) && mine.length > 1 ? await pickCard(P, mine, `${src.card.name}: put a +1/+1 counter on a creature you control`, { required: true }) || mine[0]
                : mine.slice().sort((a, b) => creatureValue(b) - creatureValue(a))[0];
            putCounters(c, 1, P); log(`${c.card.name} gets a +1/+1 counter.`);
        }
        await ecProliferate(P, src);
    },
    nb_warPeace(P, e, t, src) {
        const X = nbHitPlayer();
        if (X && !X.out && X.hand.length) { damage(X, X.hand.length, src); log(`${src.card.name} deals ${X.hand.length} damage to ${X.name}.`); }
        if (P.hand.length) gainLifeFor(P, P.hand.length);
    },
    nb_ashcoat(P, e, t, src) {
        const rats = P.bf.filter(x => isCreature(x) && hasType(x, 'Rat'));
        const n = rats.length;
        rats.filter(r => r !== src).forEach(r => { r.tp += n; r.tq += n; });
        if (n) log(`Other Rats you control get +${n}/+${n} until end of turn.`);
    },
    async nb_ashReturn(P, e, t, src) {
        if (!(await nbAsk(P, `${src.card.name}: mill four cards and return up to two Rat creature cards?`, src, P.library.length > 12))) return;
        doMill(P, 4);
        for (let k = 0; k < 2; k++) {
            const pool = P.gy.filter(x => /\bCreature\b/.test(x.card.type) && hasType(x, 'Rat'));
            if (!pool.length) break;
            const c = nbPerson(P) ? await pickCard(P, pool, `${src.card.name}: return a Rat creature card to your hand (up to two)`, { required: false })
                : pool.slice().sort((a, b) => creatureValue(b) - creatureValue(a))[0];
            if (!c) break;
            pull(P.gy, c); P.hand.push(c); log(`${c.card.name} returns to ${you(P) ? 'your' : 'their'} hand.`);
        }
    },
    async nb_ratLook(P, e, t, src) {
        const top = [];
        for (let i = 0; i < 5 && P.library.length; i++) top.push(P.library.pop());
        let rats = top.filter(c => hasType(c, 'Rat'));
        if (nbPerson(P) && rats.length) {
            const taken = [];
            for (;;) {
                const left = rats.filter(c => !taken.includes(c));
                const c = left.length ? await pickCard(P, left, `${src.card.name}: reveal a Rat and put it into your hand (skip to stop)`, { required: false }) : null;
                if (!c) break;
                taken.push(c);
            }
            rats = taken;
        }
        rats.forEach(c => { top.splice(top.indexOf(c), 1); P.hand.push(c); log(`${P.name} ${you(P) ? 'reveal' : 'reveals'} ${c.card.name} and ${you(P) ? 'put' : 'puts'} it into ${you(P) ? 'your' : 'their'} hand.`); });
        shuffle(top);
        P.library.unshift(...top);
    },
    nb_village(P, e, t, src) {
        const pre = slPre('nb_village');
        const c = pre ? pre.v : AI_PRE.nb_village(P);
        if (!c || !P.gy.includes(c)) return;
        pull(P.gy, c); P.hand.push(c); log(`${c.card.name} returns to ${you(P) ? 'your' : 'their'} hand.`);
    },
    async nb_planar(P, e, t, src) {
        const lands = sacCandidates(P, src, 'land');
        const n = Math.min(2, lands.length);
        const gone = !n ? [] : nbPerson(P) ? await chooseSacN(P, lands, n, src.card.name) : lands.slice().sort((a, b) => (b.tapped - a.tapped)).slice(0, n);
        gone.forEach(l => { fire('sacrificed', { o: l }); dieOrLeave(l, 'gy'); });
        if (gone.length) log(`${P.name} ${you(P) ? 'sacrifice' : 'sacrifices'} ${gone.map(l => l.card.name).join(', ')}.`);
        await resolveEffects(P, [{ t: 'fetchLand', n: 4, what: 'basic land', bf: true, tapped: true }], null, src);
    },
    nb_awbo(P, e, t, src) {
        const x = t && (t.p || t.o); if (!x || (t.o && !onBf(t.o.uid))) return;
        damage(x, e.n || 0, src); log(`${src.card.name} deals ${e.n} damage to ${x.name || x.card.name}.`);
    },
    nb_incinerate(P, e, t, src) {
        const x = t && t.o; if (!x || !onBf(x.uid)) return;
        damage(x, e.n || 0, src); log(`${src.card.name} deals ${e.n} damage to ${x.card.name}.`);
    },
    async nb_invigorator(P, e, t, src) {
        const n = (G.ctxRaw && G.ctxRaw.n) || 0;
        if (n <= 0) return;
        const pool = P.library.filter(x => /\bLand\b/.test(x.card.type));
        const got = [];
        while (got.length < n && pool.length > got.length) {
            const left = pool.filter(x => !got.includes(x));
            const c = nbPerson(P) ? await pickCard(P, left, `${src.card.name}: put a land onto the battlefield tapped (${got.length + 1} of up to ${n}; skip to stop)`, { required: false }) : left[0];
            if (!c) break;
            got.push(c);
        }
        for (const c of got) { pull(P.library, c); putOntoBattlefield(P, c, true); }
        if (got.length) log(`${P.name} ${you(P) ? 'put' : 'puts'} ${got.map(c => c.card.name).join(', ')} onto the battlefield tapped.`);
        shuffle(P.library);
    },
    async nb_mazesEnd(P, e, t, src) {
        const pool = P.library.filter(x => /\bGate\b/.test(x.card.type));
        const have = new Set(P.bf.filter(x => hasType(x, 'Gate')).map(x => x.card.name));
        const c = !pool.length ? null : nbPerson(P) ? await pickCard(P, pool, `${src.card.name}: search for a Gate`, { required: false })
            : pool.find(x => !have.has(x.card.name)) || pool[0];
        if (c) { pull(P.library, c); putOntoBattlefield(P, c, false); log(`${P.name} ${you(P) ? 'put' : 'puts'} ${c.card.name} onto the battlefield.`); }
        shuffle(P.library);
        const names = new Set(P.bf.filter(x => hasType(x, 'Gate')).map(x => x.card.name));
        if (names.size >= 10) await applyEffect(P, { t: 'winGame' }, null, src);
    },
    nb_fists(P, e, t, src) {
        drawCards(P, 1);
        const x = t && t.o; if (!x || !onBf(x.uid)) return;
        const n = P.j_drawT === G.turn ? P.j_drawN : 0;
        x.tp += n; x.tkw.push('trample');
        log(`${x.card.name} gets +${n}/+0 and trample until end of turn.`);
    },
    nb_haste(P, e, t, src) {
        const x = t && t.o;
        if (x && onBf(x.uid)) { x.tp += 3; x.tq += 1; x.tkw.push('haste'); x.sick = false; log(`${x.card.name} gets +3/+1 and gains haste until end of turn.`); }
        const c = P.library.pop(); if (!c) return;
        // until your next end step: this turn if your end step is still to come, else your next turn
        const until = G.active === P.i && G.phase !== 'end' ? G.turn : mkUntilNext(P);
        c.playUntil = until; c.nbUntilEnd = until; P.exile.push(c);
        log(`${P.name} ${you(P) ? 'exile' : 'exiles'} ${c.card.name}: ${you(P) ? 'you' : 'they'} may play it until ${you(P) ? 'your' : 'their'} next end step.`);
    },
    nb_shelter(P, e, t, src) {
        const x = t && t.o; if (!x || !onBf(x.uid)) return;
        x.tkw.push('hexproof'); log(`${x.card.name} gains hexproof until end of turn.`);
        gainLifeFor(P, Math.max(0, tou(x)));
    },
    nb_meek(P, e, t, src) {
        const x = t && t.o; if (!x || !onBf(x.uid)) return;
        x.tkw.push('trample');
        const mouse = P.bf.some(c => hasType(c, 'Mouse'));
        if (mouse) x.tp += 1;
        log(`${x.card.name} gains trample${mouse ? ' and gets +1/+0' : ''} until end of turn.`);
    },
    nb_fury(P, e, t, src) { const x = t && t.o; if (!x || !onBf(x.uid)) return; x.tkw.push('double strike'); log(`${x.card.name} gains double strike until end of turn.`); },
    nb_anchor(P, e, t, src) { const x = t && t.o; if (!x || !onBf(x.uid)) return; x.nbNoShadow = G.turn; log(`${x.card.name} loses shadow until end of turn.`); },
    async nb_tentacles(P, e, t, src) {
        const x = G.ctxObj;
        if (!x || !onBf(x.uid) || !onBf(src.uid) || src.attachedTo === x.uid) return;
        const now = src.attachedTo && onBf(src.attachedTo);
        if (!(await nbAsk(P, `${src.card.name}: attach it to ${x.card.name}?`, src, !now || creatureValue(x) > creatureValue(now)))) return;
        pipAttach(src, x);
    },
    nb_maestro(P, e, t, src) {
        const spell = G.ctxRaw && G.ctxRaw.o;
        if (onBf(src.uid)) putCounters(src, 1, P);
        if (spell && (spell.manaSpent || 0) >= 5) {
            const n = Math.max(0, pow(src));
            P.pool = (P.pool || []).concat(Array(n).fill('R'));
            log(`${P.name} ${you(P) ? 'add' : 'adds'} ${n} red mana (${src.card.name}).`);
        }
    },
    nb_rouser(P, e, t, src) {
        P.pool = (P.pool || []).concat(['R']);
        log(`${P.name} ${you(P) ? 'add' : 'adds'} {R}.`);
        (G.trigQ = G.trigQ || []).push({ P, o: src, effects: [cmd('nb_rouserPing')] });
    },
    nb_rouserPing(P, e, t, src) { nbOpps(P).forEach(F => damage(F, 1, src)); log(`${src.card.name} deals 1 damage to each opponent.`); },
});

// ---- targets chosen as the ability is activated ----
const nbVillagePool = P => gsT(P.gy).filter(c => ['Bat', 'Lizard', 'Rat', 'Squirrel'].some(k => hasType(c, k)));
PRE_CMD.nb_village = async (P, src) => {
    const l = nbVillagePool(P);
    return l.length ? (await pickCard(P, l, `${src.card.name}: target a Bat, Lizard, Rat or Squirrel card in your graveyard`, { required: true })) || false : false;
};
AI_PRE.nb_village = P => nbVillagePool(P).slice().sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] || null;

Object.assign(CMD_SCORE, {
    nb_megaTyrant: () => 2, nb_megaForce: () => 4, nb_megaBlast: () => 6, nb_ezio: () => 20, nb_firebend: () => 2, nb_counterAll: () => 6, nb_iroh: () => 3,
    nb_dragonMana: (P) => (P.hand.some(o => hasType(o, 'Dragon')) ? 6 : 0), nb_valakut: () => 6, nb_mirri: () => 2,
    nb_sunforger: (P) => (P.library.some(o => /\bInstant\b/.test(o.card.type) && (o.card.cmc || 0) <= 4) ? 6 : 0),
    nb_bodyMind: () => 6, nb_truthJustice: () => 6, nb_warPeace: () => 6, nb_ashcoat: () => 4, nb_ashReturn: () => 3, nb_ratLook: () => 5, nb_village: () => 3,
    nb_planar: (P) => (P.bf.filter(x => /\bLand\b/.test(x.card.type)).length >= 3 ? 8 : 0), nb_awbo: () => 6, nb_incinerate: () => 5, nb_invigorator: () => 6,
    nb_mazesEnd: () => 7, nb_fists: () => 4, nb_haste: () => 3, nb_shelter: () => 2, nb_meek: () => 2, nb_fury: () => 3, nb_anchor: () => 1, nb_tentacles: () => 3, nb_maestro: () => 3, nb_rouser: () => 2, nb_rouserPing: () => 2,
});
Object.assign(CMD_AITARGET, {
    nb_megaBlast: (P, e, src, valid, c) => c.byValue(c.theirs.filter(v => v.o))[0] || null,
    nb_awbo: (P, e, src, valid, c) => { const k = c.theirs.filter(v => v.o && isCreature(v.o) && tou(v.o) - (v.o.dmg || 0) <= (e.n || 0)); return c.byValue(k)[0] || valid.find(v => v.p) || c.byValue(c.theirs.filter(v => v.o))[0] || null; },
    nb_incinerate: (P, e, src, valid, c) => c.byValue(c.theirs.filter(v => v.o && tou(v.o) - (v.o.dmg || 0) <= (e.n || 0)))[0] || c.byValue(c.theirs.filter(v => v.o))[0] || null,
    nb_valakut: (P, e, src, valid, c) => valid.find(v => v.p && v.p !== P && v.p.life <= 3) || c.byValue(c.theirs.filter(v => v.o && isCreature(v.o) && tou(v.o) - (v.o.dmg || 0) <= 3))[0] || valid.find(v => v.p && v.p !== P) || null,
});

// ---- alternative costs: exiling two cards, an opponent gaining life; buyback by sacrificing a land ----
{
    const ok = altOk;
    altOk = function (P, o) {
        const a = Rx(o).alt;
        if (!ok.apply(this, arguments)) return false;
        if (a.exileN > 1 && P.hand.filter(x => x !== o && (x.card.colors || []).includes(a.exile)).length < a.exileN) return false;
        if (a.oppGain && !nbOpps(P).length) return false;
        return true;
    };
    const pa = payAddCost;
    payAddCost = async function (P, o) {
        const a = o.altCast && Rx(o).alt;
        if (a && (a.exileN > 1 || a.oppGain)) {
            if (a.exileN > 1) {
                const got = [];
                for (let k = 0; k < a.exileN; k++) {
                    const pool = P.hand.filter(c => c !== o && !got.includes(c) && (c.card.colors || []).includes(a.exile)).sort((x, y) => aiKeepValue(P, x) - aiKeepValue(P, y));
                    if (!pool.length) break;
                    got.push(nbPerson(P) && pool.length > 1 ? (await pickCard(P, pool, `${o.card.name}: exile a card from your hand (${k + 1} of ${a.exileN})`, { required: true })) || pool[0] : pool[0]);
                }
                got.forEach(c => { pull(P.hand, c); P.exile.push(c); });
                log(`${P.name} ${you(P) ? 'exile' : 'exiles'} ${got.map(c => c.card.name).join(' and ')} to cast ${o.card.name} (rule 118.9).`);
            } else {
                const fs = nbOpps(P);
                let X = fs.slice().sort((x, y) => y.life - x.life)[0];
                if (nbPerson(P) && fs.length > 1) { const w = await pickWord(P, `${o.card.name}: which opponent gains ${a.oppGain} life?`, fs.map(f => f.name)); X = fs.find(f => f.name === w) || X; }
                log(`${P.name} ${you(P) ? 'have' : 'has'} ${X.name} gain ${a.oppGain} life to cast ${o.card.name} (rule 118.9).`);
                gainLifeFor(X, a.oppGain);
            }
            o.altCast = false;
        }
        if (o.buyback && Rx(o).nbBuybackLand) {
            const lands = sacCandidates(P, o, 'land');
            const l = nbPerson(P) && lands.length > 1 ? (await pickCard(P, lands, `${o.card.name} (buyback): sacrifice a land`, { required: true })) || lands[0] : lands.sort((x, y) => y.tapped - x.tapped)[0];
            if (l) { log(`${P.name} ${you(P) ? 'sacrifice' : 'sacrifices'} ${l.card.name} (buyback).`); fire('sacrificed', { o: l }); dieOrLeave(l, 'gy'); }
        }
        return pa.apply(this, arguments);
    };
    const cb = canBuyback;
    canBuyback = function (P, o) {
        if (Rx(o).nbBuybackLand) return sacCandidates(P, o, 'land').length > 0;
        return cb.apply(this, arguments);
    };
}

// the target kinds added above are real targets (chosen as the spell is cast or the ability goes on the stack)
TARGETED.push('nbMulticolored', 'nbFoeThing', 'nbHisThing');
