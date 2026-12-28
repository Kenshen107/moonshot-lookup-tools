// Spellslinger Duels - Foundations cards (2026-12-27). Rules pack: rules/fdn.js. Test: tests/suites/fdn.js.
const fdHuman = P => !P.isAI && (!AUTOPLAY || !!window.__PICK_UI);
const fdHas = (o, f) => !!o && !!Rx(o)[f] && !lostAbilities(o);
const fdAny = f => !!G && allPerms().some(a => fdHas(a, f));
const fdCan = (P, x, src) => !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i) && !(src && protFrom(x, src));
const fdMine = P => P.bf.filter(isCreature);
const fdNonLand = x => !/\bLand\b/.test(x.card.type);
const fdDesc = l => l.slice().sort((a, b) => creatureValue(b) - creatureValue(a));
const fdPick = async (P, list, title, required) => !list.length ? null : fdHuman(P) ? pickCard(P, list, title, { required }) : list[0];
const fdSpellKicked = src => !!src.kicked;

// ---- "creature or planeswalker" targets ----
{
    const vt = validTargets;
    validTargets = function (P, e, src) {
        const out = vt.apply(this, arguments);
        if (!e || !e.fdCreaturePw) return out;
        return out.filter(t => t.o).concat(allPerms().filter(x => isPlaneswalker(x) && !isCreature(x) && fdCan(P, x, src)).map(o => ({ o })));
    };
}

// ---- restoring card swaps, and marks that end when the permanent leaves ----
{
    const lb = leaveBattlefield;
    leaveBattlefield = function (o) {
        const r = lb.apply(this, arguments);
        if (o && !onBf(o.uid)) {
            if (o.fdOrig) { o.card = o.fdOrig; delete o.fdOrig; o._r = null; }
            if (o.fdWitOrig) { o.card = o.fdWitOrig; delete o.fdWitOrig; o._r = null; }
            delete o.fdStage; delete o.fdDet; delete o.fdDemon; delete o.fdAngel; delete o.fdNoCombat; delete o.fdWasTapped;
        }
        return r;
    };
    const ht = hasType;
    hasType = function (o, ty) { if (o && ((o.fdDemon && ty === 'Demon') || (o.fdAngel && ty === 'Angel'))) return true; return ht.apply(this, arguments); };
    const hk = has;
    has = function (o, kw) {
        if (G && o && o.uid !== undefined && G.players[o.owner]) {
            if (kw === 'flying' && o.fdAngel) return true;
            if (kw === 'double strike' && o.fdStage === 2) return true;
            if (kw === 'first strike' && G.active === o.owner && isCreature(o) && G.players[o.owner].bf.includes(o)) {
                if (o.counters > 0 && G.players[o.owner].bf.some(a => fdHas(a, 'fdPaladin'))) return true;
                if (attachmentsOf(o.uid).some(a => fdHas(a, 'fdKatana') && a.owner === G.active)) return true;
            }
        }
        return hk.apply(this, arguments);
    };
    const sb = staticBuffs;
    staticBuffs = function (o) {
        let r = sb.apply(this, arguments);
        if (!G || !o || o.uid === undefined || !G.players[o.owner]) return r;
        if (G.active === o.owner) {
            const k = attachmentsOf(o.uid).filter(a => fdHas(a, 'fdKatana') && a.owner === G.active).length;
            if (k) r = { ...r, p: r.p + 2 * k };
        }
        if (isCreature(o)) {
            let n = 0;
            G.players[o.owner].bf.forEach(a => { if (fdHas(a, 'fdBannerLord') && a.chosenType && a !== o && hasType(o, a.chosenType)) n += a.ctr.fellowship || 0; });
            if (n) r = { ...r, p: r.p + n, q: r.q + n };
        }
        return r;
    };
    // Cephalid Inkmage: threshold
    const cb = canBlock;
    canBlock = function (b, atk) { if (G && atk && fdHas(atk, 'fdThreshold') && G.players[atk.owner].gy.length >= 7) return false; return cb.apply(this, arguments); };
}

// ---- Banner of Kinship: fellowship counters as it enters ----
{
    const ct = chooseTypeFor;
    chooseTypeFor = async function (P, o) {
        const type = await ct.apply(this, arguments);
        if (o && Rx(o).fdBanner) {
            const n = P.bf.filter(x => x !== o && isCreature(x) && hasType(x, type)).length;
            if (n) { o.ctr.fellowship = (o.ctr.fellowship || 0) + n; log(`${o.card.name} enters with ${n} fellowship counter${n === 1 ? '' : 's'}.`); }
        }
        return type;
    };
}

// ---- events: first life gain of a turn, Kaito's emblem, Nine-Lives' counters ----
{
    const fr = fire;
    fire = function (ev, ctx) {
        if (G && !G.over && ctx) {
            if (ev === 'gainLife' && ctx.P) { const g = ctx.P.fdGain; ctx.P.fdGain = g && g.turn === G.turn ? { turn: G.turn, n: g.n + 1 } : { turn: G.turn, n: 1 }; }
            if (ev === 'enters' && ctx.o && ctx.o.wasCast && Rx(ctx.o).fdNine && !ctx.o.ctr.revival) { ctx.o.ctr.revival = 8; log(`${ctx.o.card.name} enters with eight revival counters.`); }
            if (ev === 'cast' && ctx.o) G.players.forEach(X => (X.emblems || []).forEach(em => { if (em === 'fdKaito' && !X.out && X.fdKaitoSrc) (G.trigQ = G.trigQ || []).push({ P: X, o: X.fdKaitoSrc, effects: [{ t: 'token', n: 1, p: 2, q: 1, name: 'blue Ninja', kw: [] }] }); }));
        }
        return fr.apply(this, arguments);
    };
}
Object.assign(TRIG_FN, {
    fd_threeAttack: (o, ctx) => (ctx.list || []).filter(x => x.owner === o.owner).length >= 3,
    fd_castOnOppTurn: (o, ctx) => !!ctx.P && ctx.P.i === o.owner && G.active !== o.owner,
    fd_firstGain: (o, ctx) => !!ctx.P && ctx.P.i === o.owner && G.active === o.owner && !!ctx.P.fdGain && ctx.P.fdGain.turn === G.turn && ctx.P.fdGain.n === 1,
    fd_pandaDies: (o, ctx) => ctx.o === o,
    fd_vesselDies: (o, ctx) => ctx.o === o && !hasType(o, 'Demon'),
    fd_nineDies: (o, ctx) => { if (ctx.o !== o || !((o.ctr.revival || 0) > 0)) return false; o.fdRev = o.ctr.revival; return true; },
    fd_det: (o, ctx) => ctx.src === o && !!o.fdDet,
    fd_valkyrieDies: (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && !ctx.o.token && !hasType(ctx.o, 'Angel'),
    fd_scourge: (o, ctx) => ctx.n > 0 && ctx.o !== o && !!ctx.o && ctx.o.owner === o.owner && isCreature(ctx.o) && !hasType(ctx.o, 'Hydra'),
    fd_scourgeEnter: (o, ctx) => ctx.o !== o && !!ctx.o && ctx.o.owner === o.owner && ctx.o.counters > 0 && isCreature(ctx.o) && !hasType(ctx.o, 'Hydra'),
    fd_stormCast: (o, ctx) => {
        if (!ctx.P || ctx.P.i !== o.owner || !ctx.o) return false;
        const k = G.castKinds && G.castKinds[ctx.P.i];
        ctx.o.fdStorm = { prior: k && k.turn === G.turn ? Math.max(0, k.instant + k.sorcery - 1) : 0, item: G.stack.find(it => it.o === ctx.o) || null };
        return true;
    }
});

// ---- Fishing Pole ----
{
    const ao = actsOf;
    actsOf = function (o) {
        const out = ao.apply(this, arguments);
        if (!G || !o || o.uid === undefined || !isCreature(o)) return out;
        const poles = attachmentsOf(o.uid).filter(a => fdHas(a, 'fdPole'));
        if (!poles.length) return out;
        return out.concat(poles.map(p => {
            const a = parseActivated('{1}, {T}: Draw a card.', Rx(o));
            a.effects = [cmd('fd_bait', { pole: p.uid, good: true })]; a.text = `{1}, {T}, Tap ${p.card.name}: Put a bait counter on ${p.card.name}.`; a.fdPole = p.uid;
            return a;
        }));
    };
    const canA = canActivate;
    canActivate = function (P, o, a) {
        if (a && a.fdPole) { const p = onBf(a.fdPole); if (!p || p.attachedTo !== o.uid || p.tapped) return false; }
        return canA.apply(this, arguments);
    };
    const act2 = activate;
    activate = async function (P, o, a) {
        if (a && a.fdPole) a.payExtra = () => { const p = onBf(a.fdPole); if (p) { p.tapped = true; fire('tapped', { o: p }); } };
        if (a && a.fdPowCap) o.fdPow = Math.max(0, pow(o));
        if (a && a.fdSoulCap) o.fdSouls = (o.ctr && o.ctr.soul) || 0;
        return act2.apply(this, arguments);
    };
}
function fdPoleSync() {
    if (!G || !G.players) return;
    allPerms().forEach(o => {
        const poles = attachmentsOf(o.uid).filter(a => fdHas(a, 'fdPole'));
        if (!poles.length) { if (o.fdWasTapped !== undefined) delete o.fdWasTapped; return; }
        const fresh = !o.tapped && o.fdWasTapped === true;
        o.fdWasTapped = !!o.tapped;
        if (fresh) poles.filter(p => (p.ctr.bait || 0) > 0).forEach(p => (G.trigQ = G.trigQ || []).push({ P: G.players[p.owner], o: p, effects: [cmd('fd_fish')] }));
    });
}
SV_SYNCS.push(fdPoleSync);
{ const bt = beginTurn; beginTurn = async function () { fdPoleSync(); const r = await bt.apply(this, arguments); fdPoleSync(); return r; }; }

// ---- Fleeting Flight and Quilled Greatwurm ----
{
    const dm = damage;
    damage = function (target, n, src) {
        if (!G || n <= 0 || !target) return dm.apply(this, arguments);
        if (G.inCombatDamage && target.uid !== undefined && target.fdNoCombat === G.turn) return;
        const track = G.inCombatDamage && G.fdDealt && src && src.uid !== undefined;
        if (!track) return dm.apply(this, arguments);
        const snap = () => target.life !== undefined ? { life: target.life, poison: target.poison || 0 } : { dmg: target.dmg || 0, counters: target.counters || 0, loy: (target.ctr || {}).loyalty || 0, def: (target.ctr || {}).defense || 0 };
        const a = snap(), r = dm.apply(this, arguments), b = snap();
        const got = target.life !== undefined ? Math.max(0, a.life - b.life) + Math.max(0, b.poison - a.poison)
            : Math.max(0, b.dmg - a.dmg) || Math.max(0, a.counters - b.counters) || Math.max(0, a.loy - b.loy) || Math.max(0, a.def - b.def);
        if (got > 0) G.fdDealt.set(src, (G.fdDealt.get(src) || 0) + got);
        return r;
    };
    const cdm = combatDamage;
    combatDamage = function () {
        if (!G || !fdAny('fdWurm')) return cdm.apply(this, arguments);
        G.fdDealt = new Map();
        const r = cdm.apply(this, arguments), dealt = G.fdDealt; G.fdDealt = null;
        allPerms().filter(a => fdHas(a, 'fdWurm') && a.owner === G.active).forEach(w => dealt.forEach((n, c) => {
            if (isCreature(c) && c.owner === w.owner) (G.trigQ = G.trigQ || []).push({ P: G.players[w.owner], o: w, effects: [cmd('fd_wurmCounters', { uid: c.uid, n })] });
        }));
        return r;
    };
}

// ---- Quilled Greatwurm: cast from the graveyard by removing six counters ----
const fdCounters = x => Math.abs(x.counters || 0) + Object.values(x.ctr || {}).reduce((n, v) => n + Math.max(0, v), 0);
const fdCounterTotal = P => P.bf.filter(isCreature).reduce((n, x) => n + fdCounters(x), 0);
{
    const cao = castAsOk;
    castAsOk = function (P, o, mode) {
        if (mode === 'fdWurm') return !!o && !!Rx(o).fdWurmGy && P.gy.includes(o) && fdCounterTotal(P) >= 6;
        return cao.apply(this, arguments);
    };
    const cs = castSpell;
    castSpell = async function (P, o) { if (G && o && o.castAs === 'fdWurm' && P.gy.includes(o)) o.fdWurmPay = true; return cs.apply(this, arguments); };
    const pa = payAddCost;
    payAddCost = async function (P, o) {
        if (o && o.fdWurmPay) {
            o.fdWurmPay = false;
            for (let k = 0; k < 6; k++) {
                const pool = P.bf.filter(x => isCreature(x) && fdCounters(x) > 0);
                if (!pool.length) return false;
                // the computer gives up -1/-1 counters first, then counters from its weakest creature
                const auto = pool.slice().sort((a, b) => (a.counters < 0 ? 0 : 1) - (b.counters < 0 ? 0 : 1) || creatureValue(a) - creatureValue(b))[0];
                const x = fdHuman(P) ? (await pickCard(P, pool, `${o.card.name}: remove a counter from (${k + 1} of 6)`, { required: true })) || auto : auto;
                const kinds = [];
                if (x.counters > 0) kinds.push('+1/+1'); if (x.counters < 0) kinds.push('-1/-1');
                Object.keys(x.ctr || {}).forEach(c => { if (x.ctr[c] > 0) kinds.push(c); });
                const kind = kinds.length > 1 && fdHuman(P) ? kinds[await askMode(P, `Which counter on ${x.card.name}?`, kinds)] : (x.counters < 0 ? '-1/-1' : kinds[0]);
                if (kind === '+1/+1') x.counters--; else if (kind === '-1/-1') x.counters++; else x.ctr[kind]--;
                log(`A ${kind} counter is removed from ${x.card.name}.`);
            }
        }
        return pa.apply(this, arguments);
    };
}

// ---- Witness Protection: the enchanted creature is a plain 1/1 Citizen ----
function fdWitnessSync() {
    if (!G || !G.players) return;
    const hosts = new Set();
    allPerms().forEach(a => { if (Rx(a).fdWitness && !lostAbilities(a) && a.attachedTo != null) { const h = onBf(a.attachedTo); if (h) hosts.add(h); } });
    allPerms().forEach(x => {
        if (hosts.has(x) && !x.fdWitOrig) {
            x.fdWitOrig = x.card;
            x.card = { ...x.card, id: `${x.card.id}-fdwit`, name: 'Legitimate Businessperson', type: 'Creature — Citizen', colors: ['G', 'W'], text: '', power: '1', toughness: '1' };
            x._r = null;
        } else if (!hosts.has(x) && x.fdWitOrig) { x.card = x.fdWitOrig; delete x.fdWitOrig; x._r = null; }
    });
}
SV_SYNCS.push(fdWitnessSync);

// ---- Tinybones: stash counters, played on your own turn ----
function fdStashSync() {
    if (!G || !G.players) return;
    const A = G.players[G.active];
    const on = A && !A.out && A.bf.some(a => fdHas(a, 'fdTiny'));
    G.players.forEach(X => X.exile.filter(c => c.fdStash).forEach(c => {
        const own = c.realOwner ?? c.owner;
        if (on && own !== A.i) {
            if (X !== A) otcGrant(A, c, { until: G.turn }); else { c.playUntil = G.turn; c.anyMana = true; }
        } else c.playUntil = 0;
    }));
}
SV_SYNCS.push(fdStashSync);
{ const bt = beginTurn; beginTurn = async function () { const r = await bt.apply(this, arguments); fdStashSync(); return r; }; }

// ===================== Targets chosen as cast or as the trigger goes on the stack =====================
const fdGyIS = P => P.gy.filter(c => /\b(Instant|Sorcery)\b/.test(c.card.type)).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0));
const fdHarvestPool = () => G.players.flatMap(X => gsT(X.gy).filter(c => c.gyTurn === G.turn && /\bCreature\b/.test(c.card.type))).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0));
const fdPandaPool = (P, src) => P.gy.filter(c => c !== src && /\bCreature\b/.test(c.card.type) && !/\bBear\b/.test(c.card.type) && (c.card.cmc || 0) <= (src.lastPow || 0)).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0));
const fdHealerPool = P => P.gy.filter(c => /\b(Creature|Artifact|Enchantment|Planeswalker|Battle)\b/.test(c.card.type) && (c.card.cmc || 0) <= 2).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0));
const fdOppCreatures = (P, src) => fdDesc(allPerms().filter(x => x.owner !== P.i && isCreature(x) && fdCan(P, x, src)));
const fdOwnCreatures = (P, src) => fdDesc(P.bf.filter(x => isCreature(x) && fdCan(P, x, src)));
const fdBlinkPool = (P, src) => fdOwnCreatures(P, src).filter(x => x !== src).sort((a, b) => (Rx(b).etb.length - Rx(a).etb.length) || permValue(b) - permValue(a));
Object.assign(PRE_CMD, {
    fd_harvest: async (P, src) => (await fdPick(P, fdHarvestPool(), `${src.card.name}: target creature card put into a graveyard this turn`, true)) || false,
    fd_ashroot: async (P, src) => (await fdPick(P, fdOwnCreatures(P, src).filter(x => x !== src), `${src.card.name}: target another creature you control`, true)) || false,
    fd_resilience: async (P, src) => {
        const pool = fdOwnCreatures(P, src);
        if (!src.kicked) { const x = await fdPick(P, pool, `${src.card.name}: target creature you control`, true); return x ? [x.uid] : false; }
        const out = [];
        for (;;) {
            const left = pool.filter(x => !out.includes(x.uid));
            if (!left.length) break;
            const x = fdHuman(P) ? await pickCard(P, left, `${src.card.name}: target creatures you control (${out.length} chosen; skip to stop)`) : left[0];
            if (!x) break;
            out.push(x.uid);
        }
        return out;
    },
    fd_twoCounters: async (P, src) => {
        const pool = fdOwnCreatures(P, src).filter(x => x !== src), out = [];
        for (let k = 0; k < 2; k++) {
            const left = pool.filter(x => !out.includes(x.uid)); if (!left.length) break;
            const x = fdHuman(P) ? await pickCard(P, left, `${src.card.name}: target creature for a +1/+1 counter (${k + 1} of up to 2; skip to stop)`) : left[0];
            if (!x) break; out.push(x.uid);
        }
        return out;
    },
    fd_felling: async (P, src) => {
        const mine = fdOwnCreatures(P, src), theirs = fdOppCreatures(P, src);
        if (!mine.length || !theirs.length) return false;
        const a = await fdPick(P, mine, `${src.card.name}: target creature you control`, true);
        const b = a && await fdPick(P, theirs, `${src.card.name}: target creature an opponent controls`, true);
        return b ? { a: a.uid, b: b.uid } : false;
    },
    fd_panda: async (P, src) => (await fdPick(P, fdPandaPool(P, src), `${src.card.name}: target non-Bear creature card with mana value ${src.lastPow || 0} or less`, true)) || false,
    fd_fiery: async (P, src) => {
        const pool = fdOppCreatures(P, src).concat(fdOwnCreatures(P, src));
        const c = await fdPick(P, pool, `${src.card.name}: target creature (5 damage)`, true);
        if (!c) return false;
        const eq = attachmentsOf(c.uid).filter(a => /\bEquipment\b/.test(a.card.type) && fdCan(P, a, src));
        const pick = eq.length ? (fdHuman(P) ? await pickCard(P, eq, `${src.card.name}: exile an Equipment attached to it (skip for none)`) : eq[0]) : null;
        return { c: c.uid, eq: pick ? pick.uid : null };
    },
    fd_pup: async (P, src) => {
        const pool = P.bf.filter(x => x !== src && fdCan(P, x, src));
        if (!pool.length) return undefined;
        if (!fdHuman(P)) { const w = pool.filter(x => !x.token && Rx(x).etb.length && fdNonLand(x)); return w.length ? w[0].uid : null; }
        const x = await pickCard(P, pool, `${src.card.name}: return another permanent you control to hand (skip for none)`);
        return x ? x.uid : null;
    },
    fd_shackled: async (P, src) => {
        const all = G.players.flatMap(X => gsT(X.gy));
        if (!all.length) return [];
        const theirs = G.players.filter(X => X !== P).flatMap(X => gsT(X.gy)).filter(c => /\bCreature\b/.test(c.card.type));
        const first = fdHuman(P) ? await pickCard(P, all, `${src.card.name}: target a card in a graveyard (skip for none)`) : theirs[0] || null;
        if (!first) return [];
        const X = G.players.find(y => gsT(y.gy).includes(first));
        const rest = gsT(X.gy).filter(c => c !== first);
        const second = rest.length ? (fdHuman(P) ? await pickCard(P, rest, `${src.card.name}: a second card from the same graveyard (skip for one)`) : rest.find(c => /\bCreature\b/.test(c.card.type)) || rest[0]) : null;
        return second ? [first, second] : [first];
    },
    fd_sphinx: async (P, src) => (await fdPick(P, fdGyIS(P), `${src.card.name}: target instant or sorcery card in your graveyard`, true)) || false,
    // an "if" trigger that isn't true doesn't go on the stack
    fd_raider: async P => (P.attackedTurn === G.turn ? true : false),
    // Kykar's first mode: its target is chosen with the mode, as the ability goes on the stack
    fd_kykarBlink: async (P, src) => (await fdPick(P, fdBlinkPool(P, src), `${src.card.name}: target another creature you control`, true)) || false,
    fd_healer: async (P, src) => { if (!fdSpellKicked(src)) return false; return (await fdPick(P, fdHealerPool(P), `${src.card.name}: target nonland permanent card with mana value 2 or less`, true)) || false; }
});
['fd_harvest', 'fd_ashroot', 'fd_resilience', 'fd_twoCounters', 'fd_felling', 'fd_panda', 'fd_fiery', 'fd_pup', 'fd_shackled', 'fd_sphinx', 'fd_healer', 'fd_raider', 'fd_kykarBlink'].forEach(id => { AI_PRE[id] = PRE_CMD[id]; });
const fdChoice = async (id, P, src) => { const got = slPre(id); if (got) return got.v; return PRE_CMD[id](P, src, {}); };

// ===================== Effects =====================
const fdMoveGyToExile = c => { const X = G.players.find(y => y.gy.includes(c)); if (!X) return false; pull(X.gy, c); X.exile.push(c); return true; };
const fdAllLose = (P, n) => foes(P).forEach(F => { F.life -= n; F.lostTurn = G.turn; F.lostN = (F.lostN || 0) + n; log(`${F.name} ${you(F) ? 'lose' : 'loses'} ${n} life.`); fire('loseLife', { P: F, n }); });
Object.assign(CMD, {
    async fd_harvest(P, e, t, src) {
        const c = await fdChoice('fd_harvest', P, src);
        if (!c || !fdMoveGyToExile(c)) return;
        log(`${src.card.name} exiles ${c.card.name}.`);
        const card = c.card, type = card.type.includes('—') ? `${card.type} Nightmare` : `${card.type} — Nightmare`;
        const tok = tokenCopyOf(P, { ...card, type });
        P.bf.filter(x => x.token && x !== tok && hasType(x, 'Nightmare')).forEach(x => leaveBattlefield(x, 'exile'));
    },
    async fd_arbiter(P, e, t, src) {
        for (const F of foes(P)) await discardChosen(F, `${src.card.name}: discard a card`);
        fdAllLose(P, 2); drawCards(P, 1); gainLifeFor(P, 2);
    },
    async fd_ashroot(P, e, t, src) {
        const x = await fdChoice('fd_ashroot', P, src);
        if (!x || !onBf(x.uid) || x.owner !== P.i) return;
        const X = Math.max(0, onBf(src.uid) ? pow(src) : src.lastPow || 0);
        x.tp += X; x.tq += X; x.tkw.push('trample');
        log(`${x.card.name} gets +${X}/+${X} and trample until end of turn.`);
    },
    async fd_chandraPlus(P, e, t, src) {
        await resolveEffects(P, [{ t: 'addMana', n: 3, color: 'R', fromN: true }], null, src);
        const got = [];
        for (let k = 0; k < 3 && P.library.length; k++) { const c = P.library.pop(); P.exile.push(c); got.push(c); }
        if (!got.length) return;
        const best = got.slice().sort((a, b) => (Rx(b).kind !== 'land') - (Rx(a).kind !== 'land') || (b.card.cmc || 0) - (a.card.cmc || 0))[0];
        const pick = fdHuman(P) ? (await pickCard(P, got, `${src.card.name}: choose a card you may play this turn`, { required: true })) || best : best;
        pick.playUntil = G.turn;
        log(`${src.card.name} exiles ${got.map(c => c.card.name).join(', ')}; ${P.name} may play ${pick.card.name} this turn.`);
    },
    fd_copyHaste(P, e, t, src) {
        const x = t && t.o && onBf(t.o.uid);
        if (!x || x.owner !== P.i) return;
        const tok = tokenCopyOf(P, x.fdWitOrig || x.card);
        tok.tkw.push('haste'); tok.sacAtEnd = G.turn;
    },
    async fd_piles(P, e, t, src) {
        const five = []; for (let k = 0; k < 5 && P.library.length; k++) five.push(P.library.pop());
        if (!five.length) return;
        const F = await chooseFoeTarget(P, `${src.card.name}: choose the opponent who picks a pile`);
        let down = [];
        if (fdHuman(P)) {
            for (;;) {
                const left = five.filter(c => !down.includes(c));
                const c = left.length ? await pickCard(P, left, `${src.card.name}: put into the face-down pile (${down.length} there; skip when done)`) : null;
                if (!c) break;
                down.push(c);
            }
        } else down = five.slice().sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0)).filter((c, i) => i % 2 === 1);
        const up = five.filter(c => !down.includes(c));
        const names = up.length ? up.map(c => c.card.name).join(', ') : 'nothing';
        log(`${src.card.name}: face-up pile: ${names}; face-down pile: ${down.length} card${down.length === 1 ? '' : 's'}.`);
        // the chosen pile goes to the hand: the computer gives the weaker one (a face-down card counts as an average card)
        const worth = l => l.reduce((n, c) => n + 1 + (c.card.cmc || 0), 0);
        let takeUp;
        if (F.isAI || (AUTOPLAY && !window.__PICK_UI)) takeUp = worth(up) <= down.length * 4;
        else takeUp = await askYes(F, `${src.card.name}: give ${P.name} the face-up pile (${names})? (Cancel = give the ${down.length}-card face-down pile)`, { card: src.card, yes: 'Face-up pile', no: 'Face-down pile' });
        const take = takeUp ? up : down, bin = takeUp ? down : up;
        take.forEach(c => P.hand.push(c));
        bin.forEach(c => { c.gyTurn = G.turn; P.gy.push(c); });
        log(`${F.name} ${you(F) ? 'choose' : 'chooses'} the ${takeUp ? 'face-up' : 'face-down'} pile: ${P.name} ${you(P) ? 'take' : 'takes'} ${take.length} card${take.length === 1 ? '' : 's'}.`);
    },
    async fd_resilience(P, e, t, src) {
        const ids = await fdChoice('fd_resilience', P, src);
        (ids || []).map(onBf).filter(x => x && x.owner === P.i && fdCan(P, x, src)).forEach(x => { x.tkw.push('indestructible'); log(`${x.card.name} gains indestructible until end of turn.`); });
    },
    fd_hatch(P, e, t, src) { const n = (G.ctxRaw && G.ctxRaw.n) || 0; if (n && onBf(src.uid)) { addNamedCounter(src, 'incubation', n); log(`${src.card.name} gets ${n} incubation counter${n === 1 ? '' : 's'}.`); } },
    async fd_twoCounters(P, e, t, src) {
        const ids = await fdChoice('fd_twoCounters', P, src);
        (ids || []).map(onBf).filter(x => x && x.owner === P.i && fdCan(P, x, src)).forEach(x => putCounters(x, 1, P));
    },
    async fd_felling(P, e, t, src) {
        const sel = await fdChoice('fd_felling', P, src);
        if (!sel) return;
        const a = onBf(sel.a), b = onBf(sel.b);
        if (!a || a.owner !== P.i || !isCreature(a) || !fdCan(P, a, src)) return;
        putCounters(a, 1, P);
        if (b && b.owner !== P.i && isCreature(b) && fdCan(P, b, src)) { log(`${a.card.name} deals ${pow(a)} damage to ${b.card.name}.`); damage(b, pow(a), a); }
    },
    async fd_panda(P, e, t, src) {
        const c = await fdChoice('fd_panda', P, src);
        if (c && P.gy.includes(c)) reanimateFrom(P, P, c);
    },
    async fd_fiery(P, e, t, src) {
        const sel = await fdChoice('fd_fiery', P, src);
        const c = sel && onBf(sel.c);
        if (!c || !isCreature(c) || !fdCan(P, c, src)) return;
        c.exileOnDeath = G.turn;
        damage(c, 5, src);
        const eq = sel.eq && onBf(sel.eq);
        if (eq && eq.attachedTo === c.uid) { log(`${eq.card.name} is exiled.`); leaveBattlefield(eq, 'exile'); }
    },
    fd_bait(P, e, t, src) { const p = onBf(e.pole); if (p) { addNamedCounter(p, 'bait', 1); log(`${p.card.name} gets a bait counter.`); } },
    async fd_fish(P, e, t, src) { if (onBf(src.uid) && (src.ctr.bait || 0) > 0) { src.ctr.bait--; await resolveEffects(P, [{ t: 'token', n: 1, p: 1, q: 1, name: 'blue Fish', kw: [] }], null, src); } },
    fd_fleeting(P, e, t, src) { const x = t && t.o && onBf(t.o.uid); if (!x) return; putCounters(x, 1, P); x.tkw.push('flying'); x.fdNoCombat = G.turn; log(`${x.card.name} gains flying and can't be dealt combat damage this turn.`); },
    async fd_goblin(P, e, t, src) {
        const x = t && t.o && onBf(t.o.uid); if (!x || !isCreature(x)) return;
        const lethal = Math.max(0, tou(x) - (x.dmg || 0)), before = x.dmg || 0;
        damage(x, src.xVal || 0, src);
        const excess = Math.max(0, (x.dmg || 0) - before - lethal);
        if (excess) await resolveEffects(P, [{ t: 'token', n: excess, p: 1, q: 1, name: 'red Goblin', kw: [] }], null, src);
    },
    async fd_grow(P, e, t, src) {
        const need = src.kicked ? 2 : 1;
        for (let k = 0; k < need; k++) {
            const pool = P.library.filter(c => isBasic(c.card));
            const c = pool.length ? (fdHuman(P) ? await pickCard(P, pool, `${src.card.name}: search for a basic land card (skip to fail to find)`) : pool[0]) : null;
            if (!c) break;
            pull(P.library, c); resetObj(c); c.enteredTurn = G.turn; P.bf.push(c); log(`${P.name} ${you(P) ? 'put' : 'puts'} ${c.card.name} onto the battlefield.`); fire('landfall', { o: c });
        }
        shuffle(P.library); fire('whoSearch', { P });
    },
    async fd_hares(P, e, t, src) {
        const n = P.bf.filter(x => x !== src && isCreature(x) && x.card.name === 'Hare Apparent').length;
        if (n) await resolveEffects(P, [{ t: 'token', n, p: 1, q: 1, name: 'white Rabbit', kw: [] }], null, src);
    },
    fd_immolate(P, e, t, src) { const x = t && t.o && onBf(t.o.uid); if (!x || !(isCreature(x) || isPlaneswalker(x))) return; const n = onBf(src.uid) ? pow(src) : src.fdPow || 0; if (n > 0) damage(x, n, src); },
    fd_rite(P, e, t, src) { const F = t && t.p; if (F && F.life === 10) damage(F, 10, src); else log(`${src.card.name}: the target doesn't have exactly 10 life.`); },
    fd_vessel(P, e, t, src) {
        const X = G.players[src.realOwner ?? src.owner];
        if (!X || !X.gy.includes(src)) return;
        pull(X.gy, src); resetObj(src); src.owner = X.i; delete src.realOwner;
        src.fdDemon = true; addEtbCounters(src, 2); src.enteredTurn = G.turn; X.bf.push(src);
        log(`${src.card.name} returns with two +1/+1 counters; it's a Demon too.`);
        fire('enters', { o: src }); if (Rx(src).etb.length) (G.trigQ = G.trigQ || []).push({ P: X, o: src, effects: Rx(src).etb });
    },
    fd_kaitoGrow(P, e, t, src) { if (onBf(src.uid) && isPlaneswalker(src)) { src.ctr.loyalty = (src.ctr.loyalty || 0) + 1; log(`${src.card.name} gets a loyalty counter.`); } },
    fd_kaitoEmblem(P, e, t, src) { P.emblems = P.emblems || []; P.emblems.push('fdKaito'); P.fdKaitoSrc = src; log(`${P.name} gets an emblem: whenever a player casts a spell, they create a 2/1 blue Ninja.`); },
    fd_detective(P, e, t, src) {
        if (!onBf(src.uid) || !hasType(src, 'Scout')) return;
        src.fdOrig = src.fdOrig || src.card;
        src.card = { ...src.fdOrig, id: `${src.fdOrig.id}-det`, type: 'Legendary Creature — Human Faerie Detective' }; src._r = null;
        src.fdDet = true; src.fdStage = 1;
        log(`${src.card.name} becomes a Human Faerie Detective.`);
    },
    fd_rogue(P, e, t, src) {
        if (!onBf(src.uid) || !hasType(src, 'Detective')) return;
        src.fdOrig = src.fdOrig || src.card;
        src.card = { ...src.fdOrig, id: `${src.fdOrig.id}-rogue`, type: 'Legendary Creature — Human Faerie Rogue', power: '3', toughness: '2' }; src._r = null;
        src.fdStage = 2;
        log(`${src.card.name} becomes a 3/2 Human Faerie Rogue with double strike.`);
    },
    fd_kellanExile(P) { const c = P.library.pop(); if (!c) return; c.playUntil = G.turn; P.exile.push(c); log(`${P.name} ${you(P) ? 'exile' : 'exiles'} ${c.card.name} and may play it this turn.`); },
    fd_kykarBlink(P, e, t, src) { return fdBlink(P, src); },
    async fd_lathrilElves(P, e, t, src) { const n = (G.ctxRaw && G.ctxRaw.n) || 0; if (n) await resolveEffects(P, [{ t: 'token', n, p: 1, q: 1, name: 'green Elf Warrior', kw: [] }], null, src); },
    fd_lathrilDrain(P) { fdAllLose(P, 10); gainLifeFor(P, 10); },
    async fd_lilianaUlt(P, e, t, src) {
        for (const F of foes(P)) {
            const keep = new Set();
            for (const type of ['Artifact', 'Creature', 'Enchantment', 'Land', 'Planeswalker', 'Battle']) {
                const pool = F.bf.filter(x => hasType(x, type)).sort((a, b) => permValue(b) - permValue(a));
                const pick = pool.length ? await fdPick(F, pool, `${src.card.name}: choose a ${type.toLowerCase()} to keep`, true) : null;
                if (pick) keep.add(pick);
            }
            F.bf.filter(x => !keep.has(x)).forEach(x => { if (!onBf(x.uid)) return; fire('sacrificed', { o: x }); dieOrLeave(x, 'gy'); });
            log(`${F.name} ${you(F) ? 'keep' : 'keeps'} ${[...keep].map(x => x.card.name).join(', ') || 'nothing'}.`);
        }
    },
    fd_lunar(P) { const n = new Set(P.bf.filter(fdNonLand).map(x => x.card.cmc || 0)).size; if (n) drawCards(P, n); },
    async fd_micro(P, e, t, src) {
        const pool = P.library.filter(c => /\b(Instant|Sorcery)\b/.test(c.card.type) && (c.card.cmc || 0) === 1);
        const c = pool.length ? (fdHuman(P) ? await pickCard(P, pool, `${src.card.name}: search for an instant or sorcery card with mana value 1 (skip for none)`) : pool[0]) : null;
        if (c) { pull(P.library, c); P.hand.push(c); log(`${P.name} ${you(P) ? 'reveal' : 'reveals'} ${c.card.name} and ${you(P) ? 'put' : 'puts'} it into ${you(P) ? 'your' : 'their'} hand.`); }
        shuffle(P.library); fire('whoSearch', { P });
    },
    fd_snack(P, e, t, src) {
        const F = t && t.p; if (!F) return;
        const X = P.gainedTurn === G.turn ? P.gainedAmt || 0 : 0;
        if (X > 0) { F.life -= X; F.lostTurn = G.turn; F.lostN = (F.lostN || 0) + X; log(`${F.name} ${you(F) ? 'lose' : 'loses'} ${X} life.`); fire('loseLife', { P: F, n: X }); }
    },
    async fd_pup(P, e, t, src) {
        const id = await fdChoice('fd_pup', P, src);
        const x = id && onBf(id);
        if (x && x.owner === P.i && x !== src && fdCan(P, x, src)) leaveBattlefield(x, 'hand');
    },
    fd_nine(P, e, t, src) {
        const rev = src.fdRev || 0;
        if (!rev) return;
        const card = src;
        (G.endQ = G.endQ || []).push({
            label: null, fn: () => {
                const X = G.players[card.realOwner ?? card.owner];
                if (!X || !X.gy.includes(card)) return;
                pull(X.gy, card); resetObj(card); card.owner = X.i; delete card.realOwner; card.enteredTurn = G.turn;
                if (rev > 1) card.ctr.revival = rev - 1;
                X.bf.push(card);
                log(`${card.card.name} returns with ${rev - 1} revival counter${rev === 2 ? '' : 's'}.`);
                fire('enters', { o: card }); if (Rx(card).etb.length) (G.trigQ = G.trigQ || []).push({ P: X, o: card, effects: Rx(card).etb });
            }
        });
    },
    async fd_artist(P, e, t, src) {
        for (const F of foes(P)) {
            const sacs = F.bf.filter(fdNonLand).sort((a, b) => permValue(a) - permValue(b));
            const opts = [['lose', 'Lose 3 life']];
            if (sacs.length) opts.push(['sac', 'Sacrifice a nonland permanent']);
            if (F.hand.length) opts.push(['discard', 'Discard a card']);
            let how;
            if (fdHuman(F)) how = opts[await askMode(F, `${src.card.name}: ${F.name}, choose`, opts.map(o => o[1]))][0];
            else how = sacs.length && (sacs[0].token || permValue(sacs[0]) <= 3) ? 'sac' : (F.hand.length > 2 || F.life <= 6 && F.hand.length) ? 'discard' : 'lose';
            if (how === 'sac') { const x = (await fdPick(F, sacs, `${src.card.name}: choose a nonland permanent to sacrifice`, true)) || sacs[0]; log(`${F.name} ${you(F) ? 'sacrifice' : 'sacrifices'} ${x.card.name}.`); fire('sacrificed', { o: x }); dieOrLeave(x, 'gy'); }
            else if (how === 'discard') await discardChosen(F, `${src.card.name}: discard a card`);
            else { F.life -= 3; F.lostTurn = G.turn; F.lostN = (F.lostN || 0) + 3; log(`${F.name} ${you(F) ? 'lose' : 'loses'} 3 life.`); fire('loseLife', { P: F, n: 3 }); }
        }
    },
    fd_wurmCounters(P, e) { const c = onBf(e.uid); if (c && isCreature(c)) putCounters(c, e.n, P); },
    fd_soul(P, e, t, src) { if (onBf(src.uid)) { addNamedCounter(src, 'soul', 1); log(`${src.card.name} gets a soul counter.`); } },
    fd_amulet(P, e, t, src) { const n = src.fdSouls || 0; if (n) fdAllLose(P, n); },
    async fd_rats(P, e, t, src) {
        const n = P.gy.filter(c => /\bCreature\b/.test(c.card.type)).length;
        if (!n) return;
        const before = new Set(P.bf);
        await resolveEffects(P, [{ t: 'token', n, p: 1, q: 1, name: 'black Rat', kw: [] }], null, src);
        P.bf.filter(x => x.token && !before.has(x)).forEach(x => { x.tapped = true; });
    },
    async fd_shackled(P, e, t, src) {
        const cards = await fdChoice('fd_shackled', P, src);
        let creature = false;
        (cards || []).forEach(c => { if (/\bCreature\b/.test(c.card.type)) { if (fdMoveGyToExile(c)) creature = true; } else fdMoveGyToExile(c); });
        if (creature) { fdAllLose(P, 2); gainLifeFor(P, 2); }
    },
    async fd_sphinx(P, e, t, src) {
        const c = await fdChoice('fd_sphinx', P, src);
        if (c && gsT(P.gy).includes(c)) { c.tdFlashTurn = G.turn; sba(); log(`${c.card.name} gains flashback until end of turn.`); }
    },
    async fd_spinner(P, e, t, src) {
        if (fdHuman(P) && !(await askYes(P, `${src.card.name}: reveal cards until you reveal a creature card?`, { card: src.card }))) return;
        const rest = []; let got = null;
        while (P.library.length) { const c = P.library.pop(); if (/\bCreature\b/.test(c.card.type)) { got = c; break; } rest.push(c); }
        if (got) { P.hand.push(got); log(`${P.name} ${you(P) ? 'reveal' : 'reveals'} ${got.card.name} and ${you(P) ? 'put' : 'puts'} it into ${you(P) ? 'your' : 'their'} hand.`); }
        P.library.unshift(...shuffle(rest));
    },
    async fd_raider(P, e, t, src) {
        if (P.attackedTurn !== G.turn) return;
        const got = [];
        for (let k = 0; k < 2 && P.library.length; k++) { const c = P.library.pop(); P.exile.push(c); got.push(c); }
        if (!got.length) return;
        const best = got.slice().sort((a, b) => (Rx(b).kind !== 'land') - (Rx(a).kind !== 'land') || (b.card.cmc || 0) - (a.card.cmc || 0))[0];
        const pick = fdHuman(P) ? (await pickCard(P, got, `${src.card.name}: choose a card you may play until the end of your next turn`, { required: true })) || best : best;
        pick.playUntil = mkUntilNext(P);
        log(`${src.card.name} exiles ${got.map(c => c.card.name).join(' and ')}; ${P.name} may play ${pick.card.name} until the end of their next turn.`);
    },
    async fd_healer(P, e, t, src) {
        const c = await fdChoice('fd_healer', P, src);
        if (c && gsT(P.gy).includes(c)) reanimateFrom(P, P, c);
    },
    async fd_storm(P) {
        const st = G.ctxRaw && G.ctxRaw.o && G.ctxRaw.o.fdStorm;
        if (!st || !st.item) return;
        for (let i = 0; i < st.prior && !G.over; i++) await copySpellItem(P, st.item, { retarget: true });
    },
    fd_stash(P, e, t, src) {
        const c = G.ctxRaw && G.ctxRaw.o, X = G.ctxRaw && G.ctxRaw.P;
        if (!c || !X || !X.gy.includes(c)) return;
        pull(X.gy, c); c.fdStash = true; X.exile.push(c);
        log(`${src.card.name} exiles ${c.card.name} with a stash counter.`);
        fdStashSync();
    },
    fd_valkyrie(P, e, t, src) {
        const c = G.ctxRaw && G.ctxRaw.o;
        if (!c) return;
        const X = G.players[c.realOwner ?? c.owner];
        if (!X || !X.gy.includes(c)) return;
        pull(X.gy, c); resetObj(c); c.owner = X.i; delete c.realOwner; c.enteredTurn = G.turn;
        c.fdAngel = true; addEtbCounters(c, 1); X.bf.push(c);
        log(`${c.card.name} returns as an Angel with a +1/+1 counter and flying.`);
        fire('enters', { o: c }); if (Rx(c).etb.length) (G.trigQ = G.trigQ || []).push({ P: X, o: c, effects: Rx(c).etb });
    }
});
// Kykar: exile another creature you control, back at the beginning of the next end step
async function fdBlink(P, src) {
    const x = await fdChoice('fd_kykarBlink', P, src);
    if (!x || !onBf(x.uid) || x.owner !== P.i || !fdCan(P, x, src)) return;
    const owner = x.realOwner ?? x.owner;
    log(`${x.card.name} is exiled until the next end step.`);
    leaveBattlefield(x, 'exile');
    if (x.token) return;
    (G.endQ = G.endQ || []).push({
        label: null, fn: () => {
            const X = G.players[owner];
            if (!X || !X.exile.includes(x)) return;
            pull(X.exile, x); resetObj(x); x.owner = X.i; delete x.realOwner; x.enteredTurn = G.turn; X.bf.push(x);
            log(`${x.card.name} returns to the battlefield.`);
            fire('enters', { o: x }); if (Rx(x).etb.length) (G.trigQ = G.trigQ || []).push({ P: X, o: x, effects: Rx(x).etb });
        }
    });
}

// Abyssal Harvester needs a creature card that went to a graveyard this turn
{ const ca = canActivate; canActivate = function (P, o, a) { if (a && a.effects && a.effects.some(e => e.id === 'fd_harvest') && !fdHarvestPool().length) return false; return ca.apply(this, arguments); }; }

// Lathril: tap ten other untapped Elves
{
    const canA = canActivate;
    const elves = (P, o) => P.bf.filter(x => x !== o && !x.tapped && hasType(x, 'Elf'));
    canActivate = function (P, o, a) { if (a && a.fdElves && !a.fdPaying && elves(P, o).length < 10) return false; return canA.apply(this, arguments); };
    const act3 = activate;
    activate = async function (P, o, a) {
        if (!a || !a.fdElves) return act3.apply(this, arguments);
        const pool = elves(P, o); if (pool.length < 10) return;
        const chosen = [];
        for (let k = 0; k < 10; k++) {
            const left = pool.filter(x => !chosen.includes(x)).sort((x, y) => creatureValue(x) - creatureValue(y));
            chosen.push(fdHuman(P) ? (await pickCard(P, left, `${o.card.name}: tap an untapped Elf (${k + 1} of 10)`, { required: true })) || left[0] : left[0]);
        }
        a.payExtra = () => chosen.forEach(x => { x.tapped = true; fire('tapped', { o: x }); });
        a.fdPaying = true;
        try { return await act3.apply(this, arguments); } finally { a.fdPaying = false; }
    };
}

// ===================== AI scores =====================
Object.assign(CMD_SCORE, {
    fd_resilience: P => (P.bf.some(isCreature) ? 2 : 0),
    fd_felling: (P, e, t, src) => (P.bf.some(isCreature) && foes(P).some(F => F.bf.some(isCreature)) ? 8 : 0),
    fd_fiery: P => (foes(P).some(F => F.bf.some(x => isCreature(x) && tou(x) <= 5)) ? 8 : 0),
    fd_fleeting: (P, e, t) => (t && t.o && t.o.owner === P.i ? 3 : 0),
    fd_goblin: (P, e, t) => (t && t.o && t.o.owner !== P.i ? 6 + creatureValue(t.o) : 0),
    fd_grow: () => 6,
    fd_rite: (P, e, t) => (t && t.p && t.p !== P && t.p.life === 10 ? 50 : 0),
    fd_lunar: P => 2 * new Set(P.bf.filter(fdNonLand).map(x => x.card.cmc || 0)).size,
    fd_rats: P => P.gy.filter(c => /\bCreature\b/.test(c.card.type)).length * 2,
    fd_copyHaste: (P, e, t) => (t && t.o && t.o.owner === P.i ? 3 + creatureValue(t.o) : 0),
    fd_harvest: () => (fdHarvestPool().length ? 5 : 0),
    fd_lathrilDrain: () => 100,
    fd_lilianaUlt: () => 40,
    fd_snack: P => (P.gainedTurn === G.turn ? (P.gainedAmt || 0) : 0),
    fd_amulet: P => (P.bf.some(x => (x.ctr.soul || 0) >= 3) ? 6 : 0),
    fd_bait: () => 1,
    fd_chandraPlus: () => 6,
    fd_detective: (P, e, t, src) => 4,
    fd_rogue: () => 4
});
