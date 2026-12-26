// =====================================================================
// Attack planner (2026-12-25, owner: "do more ai bot design updates by researching how other bots do theirs and how we could do better"). Write-up: docs/spellslinger-attack-planner.md.
// The older attack code picks one opponent by habit, then asks of each creature on its own "is it safe to send?". It never compared two whole attacks. This does, the way the Prismata bot
// does it (Hierarchical Portfolio Search: Churchill and Buro, AIIDE 2015): the old rules stay as SUGGESTIONS, other simple plans are added next to them (stay home, everything at one
// player, only what is safe, only what can't be blocked), each plan is played out (the defender's blocks, who dies, what gets through, what the table can swing back with), the best one
// is improved one creature at a time, and it replaces the old choice only when it is clearly better.
// What it keeps: easy bots, deals, quiet bots that are hiding, doomed bots, forced attackers and creatures a game plan keeps home all behave as before. It reads only what is on the
// table (never a hand, only how many cards), and it uses no random numbers and no clock, so seeded games and online games replay the same.
// Knobs: AI_TUNE.attackSearch 0 = off, 1 = games with 3 or 4 players, 2 = duels too. The ap* numbers are the weights of planScore.
// =====================================================================
Object.assign(AI_TUNE, { attackSearch: 1, apMargin: 0.5, apDmg: 0.2, apDmgLow: 4, apKill: 20, apTrade: 0.8, apBack: 1, apFocus: 1.25 });
const apPol = k => { const p = pol(); p.ap = p.ap || {}; p.ap[k] = (p.ap[k] || 0) + 1; };

function apOn(P) {
    const k = tn(P, 'attackSearch');
    if (!P || !P.isAI || P.aiRand || P.aiLevel === 'easy' || !(k > 0)) return false;
    return G.players.length > 2 ? true : k >= 2;
}

// The blocks a sensible defender makes against this group, asked from the bots' own blocking code (a guess at a person's blocks, the real thing for a normal bot)
function apBlocks(P, F, list) {
    const keep = { d: G.defender, a: G.attackers, b: G.blocks, lvl: F.aiLevel, rnd: F.aiRand, to: list.map(o => [o, o.atkTo]) };
    try {
        G.defender = F.i; G.attackers = list.map(o => o.uid); G.blocks = {}; F.aiLevel = 'normal'; F.aiRand = null;
        if (G.players.length > 2) list.forEach(o => { o.atkTo = F.i; });
        return aiChooseBlocks(F, P) || {};
    } finally {
        G.defender = keep.d; G.attackers = keep.a; G.blocks = keep.b; F.aiLevel = keep.lvl;
        if (keep.rnd === undefined) delete F.aiRand; else F.aiRand = keep.rnd;
        keep.to.forEach(([o, t]) => { if (t === undefined) delete o.atkTo; else o.atkTo = t; });
    }
}
const HIT_RE = /deals combat damage to (a player|an opponent|one of your opponents)/i;
// One group at one player: damage that gets through, commander damage, what dies on each side
function apGroup(P, F, list) {
    const blocks = apBlocks(P, F, list), r = { dmg: 0, cmd: 0, hits: 0, life: 0, lost: [], killed: [] };
    for (const a of list) {
        const bs = (blocks[a.uid] || []).map(onBf).filter(Boolean);
        let through = 0;
        if (!bs.length) through = dmgVs(a, F);
        else {
            const s = simCombat(a, bs, null);
            if (s.aDies) r.lost.push(a);
            r.killed.push(...s.killed);
            if (has(a, 'trample')) through = Math.max(0, adm(a) - bs.reduce((t, b) => t + (has(a, 'deathtouch') ? 1 : Math.max(0, tou(b) - b.dmg)), 0));
        }
        if (through > 0) {
            r.dmg += through;
            if (a.isCommander && G.format === 'commander') r.cmd = Math.max(r.cmd, through);
            if (HIT_RE.test(String(a.card.text || ''))) r.hits++;
        }
        if (has(a, 'lifelink') && (bs.length || through > 0)) r.life += Math.max(0, adm(a));
    }
    return r;
}
const apKeyOf = list => list.map(o => o.uid).sort((a, b) => a - b).join(',');

// Everything about the table that doesn't change from plan to plan
function apContext(P, focus) {
    const fs = foes(P), top = Math.max(1, ...fs.map(podThreat));
    return {
        focus, fs, cache: new Map(),
        want: new Map(fs.map(F => [F.i, (F.i === focus ? tn(P, 'apFocus') : 1) * (fs.length === 1 ? 1 : 0.6 + 0.4 * podThreat(F) / top)])), // hitting the player the bot already wanted to hit counts for more
        tricky: new Map(fs.map(F => [F.i, typeof showsMana === 'function' && showsMana(F)])),
        army: new Map(fs.map(F => [F.i, F.bf.filter(o => isCreature(o) && adm(o) > 0)])),
        bodies: P.bf.filter(o => isCreature(o) && (!o.tapped || has(o, 'vigilance'))),
        careful: 0.75 / ((typeof styleOf === 'function' && styleOf(P) ? styleOf(P).hold : 0.75) || 0.75), // control guards its life, aggro doesn't
        wanted: G.arch === P.i ? 1 : fs.length === 1 ? 1 : 0.55
    };
}
// How good is a whole attack? `plan` is a Map: creature -> seat it attacks. Compared against staying home, scored the same way.
function planScore(P, plan, cx) {
    const groups = new Map();
    plan.forEach((seat, o) => { if (!groups.has(seat)) groups.set(seat, []); groups.get(seat).push(o); });
    let score = 0, life = P.life;
    const dead = new Set(), gone = new Set();
    groups.forEach((list, seat) => {
        const F = G.players[seat], key = seat + ':' + apKeyOf(list);
        let r = cx.cache.get(key);
        if (!r) { r = apGroup(P, F, list); cx.cache.set(key, r); }
        const w = cx.want.get(seat) || 1, dmg = Math.min(r.dmg, F.life);
        score += dmg * (tn(P, 'apDmg') + tn(P, 'apDmgLow') / Math.max(5, F.life)) * w + r.hits * 1.5;
        if (r.dmg >= F.life || (r.cmd && ((F.cmdBy && F.cmdBy[P.i]) || 0) + r.cmd >= 21)) { score += tn(P, 'apKill') + podThreat(F) * 0.5; gone.add(seat); }
        r.killed.forEach(b => { score += creatureValue(b) * tn(P, 'apTrade') * Math.min(1, w); dead.add(b); });
        r.lost.forEach(a => { score -= creatureValue(a); dead.add(a); });
        if (cx.tricky.get(seat)) list.forEach(a => { if (!r.lost.includes(a) && !has(a, 'hexproof')) score -= creatureValue(a) * 0.04; }); // open mana: something may go wrong
        life += r.life;
    });
    // What can the table do to us before our creatures untap?
    const home = cx.bodies.filter(o => !dead.has(o) && (!plan.has(o) || has(o, 'vigilance')));
    let sum = 0, worst = 0;
    cx.fs.forEach(F => {
        if (gone.has(F.i)) return;
        const army = cx.army.get(F.i).filter(o => !dead.has(o)), fly = army.filter(o => has(o, 'flying')).sort((a, b) => adm(b) - adm(a)), gnd = army.filter(o => !has(o, 'flying')).sort((a, b) => adm(b) - adm(a));
        const airGuards = home.filter(b => has(b, 'flying') || has(b, 'reach')).length;
        const leaks = fly.slice(airGuards).concat(gnd.slice(Math.max(0, home.length - Math.min(airGuards, fly.length)))).reduce((s, o) => s + dmgVs(o, P), 0);
        sum += leaks; worst = Math.max(worst, leaks);
    });
    const back = tn(P, 'apBack') * cx.careful;
    score -= back * cx.wanted * Math.min(sum, life * 2) * (tn(P, 'apDmg') + tn(P, 'apDmgLow') / Math.max(5, life));
    if (worst >= life) score -= back * (cx.wanted >= 1 ? 40 : 28);
    else if (sum >= life) score -= back * 8;
    return score;
}

// Nothing on the table changes while the planner thinks, so each question ("how big is it?", "can it block that?") is worked out once per search and remembered.
// Without this a crowded pod (150 permanents) spent a minute on what now takes a moment.
function apRemember(fn) {
    const keep = [canBlock, tou, has, creatureValue, protFrom, pow, adm];
    const one = f => { const m = new Map(); return function (o) { if (arguments.length !== 1 || !o || o.uid === undefined) return f.apply(this, arguments); if (!m.has(o.uid)) m.set(o.uid, f.call(this, o)); return m.get(o.uid); }; };
    const two = (f, id) => { const m = new Map(); return function (a, b) { if (arguments.length !== 2 || !a || a.uid === undefined || !b) return f.apply(this, arguments); let r = m.get(a.uid); if (!r) m.set(a.uid, r = new Map()); const k = id(b); if (k === undefined) return f.apply(this, arguments); if (!r.has(k)) r.set(k, f.call(this, a, b)); return r.get(k); }; };
    const uid = b => b.uid, word = b => (typeof b === 'string' ? b : undefined);
    canBlock = two(keep[0], uid); tou = one(keep[1]); has = two(keep[2], word); creatureValue = one(keep[3]); protFrom = two(keep[4], uid); pow = one(keep[5]); adm = one(keep[6]);
    try { return fn(); } finally { [canBlock, tou, has, creatureValue, protFrom, pow, adm] = keep; }
}
// Look for a better attack than `base`. Returns null (keep the old choice) or { plan, focus, score, was }.
function apSearch(P, base) {
    const cur = G.defender != null ? G.defender : opp(P).i;
    const main = G.players.length > 2 ? cur : opp(P).i;
    const pl = typeof planOn === 'function' && planOn(P) ? planOf(P) : null;
    const guarded = o => pl && pl.protectSet && pl.protectSet.has(o.card.name) && !base.includes(o);
    const free = seat => seat === main || !(typeof hasPeace === 'function' && hasPeace(P.i, seat));
    const seats = foes(P).map(F => F.i).filter(free).filter(i => { // a tax on attacking isn't worth planning around: leave that player to the old rules
        const was = G.defender; let tax = 0; try { G.defender = i; tax = attackTax(P) || 0; } finally { G.defender = was; }
        return i === main || !tax;
    });
    const can = (o, seat) => !(typeof cmdBarredFrom === 'function' && cmdBarredFrom(o, seat));
    const pinned = new Set(base.filter(o => P.tsTricked && P.tsTricked.has(o.uid)));      // a trick in hand backs this one, against this player
    const scared = o => P.tsScared && P.tsScared.has(o.uid) && !base.includes(o) && !forcedAttack(o);
    const cands = P.bf.filter(o => canAttackWith(o) && (adm(o) > 0 || base.includes(o)) && !guarded(o) && !scared(o));
    if (!cands.length || !seats.length || base.some(o => !cands.includes(o)) || base.some(o => !can(o, main))) return null;
    const must = new Set(cands.filter(o => forcedAttack(o)));
    const cx = apContext(P, main);
    const toPlan = (list, seat) => { const m = new Map(); cands.forEach(o => { if (list.includes(o) || must.has(o) || pinned.has(o)) m.set(o, !pinned.has(o) && can(o, seat) ? seat : main); }); return m; };
    // The portfolio
    const basePlan = toPlan(base, main), plans = [basePlan, toPlan([], main)];
    for (const seat of seats) {
        const F = G.players[seat], walls = F.bf.filter(b => isCreature(b) && !b.tapped);
        plans.push(toPlan(cands, seat));
        plans.push(toPlan(cands.filter(a => !walls.some(b => canBlock(b, a))), seat));
        plans.push(toPlan(cands.filter(a => !walls.some(b => canBlock(b, a) && combatKills(b, a))), seat));
    }
    // One more: each creature goes where it is safest, the best-liked player first
    const order = seats.slice().sort((a, b) => cx.want.get(b) - cx.want.get(a) || a - b), spread = new Map();
    cands.forEach(o => { const s = order.find(i => can(o, i) && !G.players[i].bf.some(b => isCreature(b) && !b.tapped && canBlock(b, o) && combatKills(b, o))); if (s !== undefined) spread.set(o, s); else if (must.has(o)) spread.set(o, main); if (pinned.has(o)) spread.set(o, main); });
    plans.push(spread);
    const was = planScore(P, basePlan, cx);
    let best = basePlan, top = was;
    plans.forEach(p => { const s = planScore(P, p, cx); if (s > top + 1e-9) { top = s; best = p; } });
    // Improve it one creature at a time (home, or at another player). The number of looks shrinks with the board so a crowded table stays quick.
    let looks = Math.floor(240 / (1 + cands.length * allPerms().filter(isCreature).length / 90));
    for (let again = true; again && looks > 0;) {
        again = false;
        for (const o of cands) {
            if (pinned.has(o)) continue;
            const now = best.get(o);
            for (const to of [undefined, ...seats]) {
                if (to === now || (to === undefined && must.has(o)) || (to !== undefined && !can(o, to)) || looks-- <= 0) continue;
                const p = new Map(best);
                if (to === undefined) p.delete(o); else p.set(o, to);
                const s = planScore(P, p, cx);
                if (s > top + 1e-9) { top = s; best = p; again = true; break; }
            }
        }
    }
    if (best === basePlan || top < was + tn(P, 'apMargin')) return null;
    // The main target is the player who takes the most
    const load = new Map(); best.forEach((seat, o) => load.set(seat, (load.get(seat) || 0) + adm(o) + 0.01));
    const focus = best.size ? [...load.entries()].sort((a, b) => b[1] - a[1] || (a[0] === main ? -1 : b[0] === main ? 1 : a[0] - b[0]))[0][0] : main;
    const kill = cx.cache.get(focus + ':' + apKeyOf([...best.keys()].filter(o => best.get(o) === focus)));
    return { plan: best, focus, score: top, was, lethal: !!(kill && kill.dmg >= G.players[focus].life) };
}

{
    const choose = aiChooseAttackers;
    aiChooseAttackers = function (P) {
        if (P) { delete P.tsTricked; delete P.tsScared; }                                  // table sense fills these in while the old choice is made
        const base = choose.apply(this, arguments);
        if (P && P.bf) P.bf.forEach(o => { delete o.apTo; });
        if (!base || !apOn(P) || G.endTurnAt === G.turn) return base;
        if (typeof quietState === 'function' && quietState(P).hiding) return base;       // a quiet bot that is hiding keeps its word
        if (typeof isDoomed === 'function' && isDoomed(P)) return base;                    // nothing left to protect: the old all-in at whoever it is angry at
        if (P.planLoopTurn === G.turn || (typeof pactTarget === 'function' && pactTarget(P) && !base.length)) return base;
        const r = apRemember(() => apSearch(P, base));
        apPol('looks');
        if (!r) return base;
        apPol('changed'); if (!base.length) apPol('fromNothing'); if (!r.plan.size) apPol('stayedHome');
        const list = [...r.plan.keys()];
        if (G.players.length > 2) {
            const pact = typeof pactTarget === 'function' ? pactTarget(P) : null;
            if (pact && ![...r.plan.values()].includes(pact.i)) return base;             // a gang-up deal names who to hit
            list.forEach(o => { o.apTo = r.plan.get(o); });
            if (new Set(r.plan.values()).size > 1) apPol('split');
            if (list.length && r.focus !== G.defender) { apPol('retarget'); G.defender = r.focus; P.lastWhy = { turn: G.turn, defender: r.focus, reason: r.lethal ? 'lethal' : 'open' }; }
        }
        // Planeswalkers and battles: the old rule, for each group at its own player
        const main = G.defender;
        new Set(r.plan.values()).forEach(seat => { try { G.defender = seat; aiAimAtPlaneswalkers(P, list.filter(o => r.plan.get(o) === seat)); } finally { G.defender = main; } });
        return list;
    };
    const assign = aiAssignTargets;
    aiAssignTargets = function (P, attackers) {
        const planned = G.players.length > 2 ? (attackers || []).filter(o => o.apTo !== undefined && G.players[o.apTo] && !G.players[o.apTo].out) : [];
        if (!planned.length) return assign.apply(this, arguments);
        attackers.forEach(o => { o.atkTo = planned.includes(o) ? o.apTo : G.defender; });
        const n = new Map(); attackers.forEach(o => n.set(o.atkTo, (n.get(o.atkTo) || 0) + 1));
        if (n.size > 1) log(`${P.name} splits the attack: ${[...n.entries()].map(([i, k]) => `${k} at ${G.players[i].name}`).join(', ')}.`);
        attackers.forEach(o => { delete o.apTo; });
    };
}
