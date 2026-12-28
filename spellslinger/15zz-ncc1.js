// Spellslinger Duels - Streets of New Capenna Commander decks (NCC), 2026-12-24. CMD ids start with nc_. Rules pack: rules/ncc1.js. Test: tests/suites/ncc1.js.
// Uses helpers from 15zz-ltc1.js (ltPre, ltLive, ltPickN, ltAttackers, ltX, ltCastSpell), 15zz-otc1.js (otcHuman, otcTokCard, otcMakeTok), 15zw-eoc0.js (ecKindsOf, ecCount, ecAddKind, ecProliferate, putMinus), 15zz-mkc1.js (mkUntilNext, mkPlayerPick).
const ncCreatures = P => P.bf.filter(isCreature);
const ncTargetable = (P, x) => !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i);
const ncFoeCreatures = P => allPerms().filter(x => isCreature(x) && x.owner !== P.i && ncTargetable(P, x));
const ncAnyCreatures = P => allPerms().filter(x => isCreature(x) && ncTargetable(P, x));
const ncKindsAmong = (P, pool) => [...new Set((pool || P.bf).flatMap(ecKindsOf))];
const NC_KIND_SCORE = { '+1/+1': 5, flying: 6, 'double strike': 7, shield: 6, deathtouch: 5, lifelink: 5, 'first strike': 4, menace: 4, hexproof: 4, reach: 3, trample: 3, vigilance: 2, '-1/-1': -5 };
const ncKindScore = k => (k in NC_KIND_SCORE ? NC_KIND_SCORE[k] : 1);
const ncKindLabel = k => (k === '+1/+1' || k === '-1/-1') ? `${k} counter` : `${k} counter`;
// put a counter of any kind (the effect's controller is P)
function ncPut(o, kind, n, P) { if (!o || !onBf(o.uid)) return 0; return ecAddKind(o, kind, n === undefined ? 1 : n, P); }
// pick a kind of counter from a list (a person chooses; the computer takes the most useful)
async function ncPickKind(P, kinds, title, rank) {
    if (!kinds.length) return null;
    if (kinds.length === 1) return kinds[0];
    if (!otcHuman(P)) return kinds.slice().sort(rank || ((a, b) => ncKindScore(b) - ncKindScore(a)))[0];
    const i = await askMode(P, title, kinds.map(ncKindLabel)); return kinds[i] || kinds[0];
}
// the computer's pick of a target with a rank; PRE_CMD asks a person
function ncPre(id, pool, prompt, opts = {}) {
    PRE_CMD[id] = async (P, src) => { const l = gsF(pool(P, src)); return l.length ? (await pickCard(P, l, prompt(src), opts.optional ? { optional: true } : { required: true })) || null : null; };
    AI_PRE[id] = (P, src) => { const l = gsF(pool(P, src)); return l.slice().sort(opts.rank || ((a, b) => creatureValue(b) - creatureValue(a)))[0] || null; };
}
const ncMyBest = (a, b) => creatureValue(b) - creatureValue(a);
const ncFoeBest = ncMyBest;
// ---- counters put on things: the "ncPut" event (Kros) and the actor who is resolving ----
{
    const fireNc = (o, kind, n, by) => {
        if (!G || !o || o.uid === undefined || !onBf(o.uid)) return;
        const byI = by && by.i !== undefined ? by.i : (G.ncActor ? G.ncActor.i : undefined);
        if (byI === undefined) return;
        fire('ncPut', { o, kind, n, byI });
    };
    const pc = putCounters;
    putCounters = function (o, n, by) { const r = pc.apply(this, arguments); if (r > 0) fireNc(o, '+1/+1', r, by); return r; };
    const an = addNamedCounter;
    addNamedCounter = function (o, kind, n) { const r = an.apply(this, arguments); if (r > 0) fireNc(o, kind, r); return r; };
    const pm = putMinus;
    putMinus = function (o, n, by) { const r = pm.apply(this, arguments); if (r > 0) fireNc(o, '-1/-1', r, by); return r; };
    const re = resolveEffects;
    resolveEffects = function (P) { const prev = G && G.ncActor; if (G) G.ncActor = P; const p = re.apply(this, arguments); const back = () => { if (G) G.ncActor = prev; }; p.then(back, back); return p; };
}
// ---- statics: feather counters (base 3/1 flying), Kros's trample ----
{
    const bp = basePT;
    basePT = function (o, which) {
        if (G && o && o.card && o.ctr && o.ctr.feather > 0 && isCreature(o) && !o.permAnimated) return which === 'p' ? 3 : 1;
        return bp.apply(this, arguments);
    };
    const sbf = staticBuffs;
    staticBuffs = function (o) {
        const b = sbf.apply(this, arguments);
        if (!G || !o || !o.card || !isCreature(o)) return b;
        if (o.ctr && o.ctr.feather > 0 && !b.kw.includes('flying')) b.kw.push('flying');
        if (o.ncTramUntil && G.turn < o.ncTramUntil && !b.kw.includes('trample')) b.kw.push('trample');
        return b;
    };
}
// ---- entering with counters (Denry Klin's choice, Agent's Toolkit's four) ----
async function ncEnterWith(P, o, r) {
    if (r.ncEntersAll) { r.ncEntersAll.forEach(k => ncPut(o, k, 1, P)); log(`${o.card.name} enters with ${r.ncEntersAll.map(ncKindLabel).join(', ')}.`); }
    if (r.ncChoose) {
        let k = r.ncChoose[0];
        if (otcHuman(P)) { const i = await askMode(P, `${o.card.name} enters with your choice of a counter`, r.ncChoose.map(ncKindLabel)); k = r.ncChoose[i] || k; }
        o.ctr = o.ctr || {}; if (k === '+1/+1') addEtbCounters(o, 1); else addNamedCounter(o, k, 1);
        log(`${o.card.name} enters with a ${ncKindLabel(k)}.`);
    }
}
function ncEnterSync(P, o) {
    const r = Rx(o);
    if (r.ncEntersAll) { r.ncEntersAll.forEach(k => ncPut(o, k, 1, P)); log(`${o.card.name} enters with ${r.ncEntersAll.map(ncKindLabel).join(', ')}.`); }
    if (r.ncChoose) {
        if (otcHuman(P)) (G.trigQ = G.trigQ || []).push({ P, o, effects: [cmd('nc_enterChoose')] });
        else { const k = r.ncChoose[0]; if (k === '+1/+1') addEtbCounters(o, 1); else addNamedCounter(o, k, 1); log(`${o.card.name} enters with a ${ncKindLabel(k)}.`); }
    }
}
// ---- triggers ----
const ncPlayerOf = o => G.players[o.owner];
Object.assign(TRIG_FN, {
    nc_selfAttacks: (o, ctx) => (ctx.list || []).includes(o),
    nc_selfHit: (o, ctx) => { if (ctx.src !== o) return false; o.ncHitTo = ((ctx.hit || [])[0] || {}).i; return true; },
    nc_myTurn: (o, ctx) => G.active === o.owner,
    nc_myAttack: (o, ctx) => (ctx.list || []).some(x => x.owner === o.owner),
    nc_krosPut: (o, ctx) => !!ctx.o && ctx.byI === o.owner && isCreature(ctx.o) && ctx.o.owner !== o.owner,
    nc_denryEnters: (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && isCreature(ctx.o) && !ctx.o.token && ecKindsOf(o).length > 0,
    nc_myCreatureEnters: (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && isCreature(ctx.o) && ecKindsOf(o).length > 0,
    nc_evangelistAtk: (o, ctx) => (ctx.list || []).some(x => ncEvAtk(o, x))
});
const ncEvAtk = (ev, x) => { if (!ecKindsOf(x).length) return false; try { return atkDef(x).i !== ev.owner; } catch (e) { return false; } };
// ---- picks made as a spell is cast or a trigger goes on the stack ----
ncPre('nc_shieldTarget', P => ncAnyCreatures(P), s => `${s.card.name}: put a shield counter on target creature`, { rank: (a, b) => 0 });
AI_PRE.nc_shieldTarget = P => ncCreatures(P).filter(x => !(x.ctr && x.ctr.shield > 0)).sort(ncMyBest)[0] || ncCreatures(P).sort(ncMyBest)[0] || null;
ncPre('nc_perrieAtk', P => ncCreatures(P).filter(x => ncTargetable(P, x)), s => `${s.card.name}: target creature you control gains trample and +X/+X`);
ncPre('nc_krosUp', P => ncFoeCreatures(P), s => `${s.card.name}: put a shield counter on target creature an opponent controls`, { rank: ncFoeBest });
ncPre('nc_courier', P => P.bf.filter(x => !has(x, 'shroud')), s => `${s.card.name}: target permanent you control gets a counter of a kind you choose`, { rank: (a, b) => (isCreature(b) ? 1 : 0) - (isCreature(a) ? 1 : 0) || ecKindsOf(a).length - ecKindsOf(b).length });
ncPre('nc_feather', P => ncAnyCreatures(P), s => `${s.card.name}: you may put a feather counter on target creature`, { optional: true });
AI_PRE.nc_feather = P => { const mine = ncCreatures(P).filter(x => pow(x) + tou(x) < 4 && !(x.ctr && x.ctr.feather)).sort((a, b) => pow(a) - pow(b))[0]; if (mine) return mine; return ncFoeCreatures(P).filter(x => pow(x) >= 3 && !(x.ctr && x.ctr.feather)).sort((a, b) => pow(b) - pow(a))[0] || null; };
ncPre('nc_huntbonder', (P, s) => ltAttackers().filter(x => x !== s && ncTargetable(P, x)), s => `${s.card.name}: put a double strike counter on another target attacking creature`, { rank: (a, b) => pow(b) - pow(a) });
AI_PRE.nc_huntbonder = (P, s) => ltAttackers().filter(x => x !== s && x.owner === P.i).sort((a, b) => pow(b) - pow(a))[0] || null;
ncPre('nc_mentorEtb', (P, s) => ncCreatures(P).filter(x => !hasType(x, 'Human') && !has(x, 'shroud')), s => `${s.card.name}: put a flying counter on target non-Human creature you control`, { rank: (a, b) => (has(a, 'flying') ? 1 : 0) - (has(b, 'flying') ? 1 : 0) || pow(b) - pow(a) });
ncPre('nc_bogbonder', P => ncAnyCreatures(P), s => `${s.card.name}: put a hexproof counter on target creature`);
AI_PRE.nc_bogbonder = P => ncCreatures(P).sort(ncMyBest)[0] || null;
ncPre('nc_declaration', P => ncAnyCreatures(P), s => `${s.card.name}: exile target creature and all other creatures its controller controls with the same name`, { rank: ncFoeBest });
AI_PRE.nc_declaration = P => ncFoeCreatures(P).sort((a, b) => ncSameName(b).length * 5 + creatureValue(b) - (ncSameName(a).length * 5 + creatureValue(a)))[0] || null;
const ncSameName = o => G.players[o.owner].bf.filter(x => isCreature(x) && x.card.name === o.card.name);
ncPre('nc_favor', P => ltAttackers().filter(x => x.owner === P.i && ncTargetable(P, x)), s => `${s.card.name}: put a shield counter on target attacking creature`, { rank: (a, b) => pow(b) - pow(a) });
ncPre('nc_mirrorlake', P => ncCreatures(P).filter(x => ncTargetable(P, x)), s => `${s.card.name}: create a token copy of target creature you control`);
PRE_CMD.nc_plunderer = async (P, src) => {
    const perms = allPerms().filter(x => ecKindsOf(x).length && ncTargetable(P, x)); const players = G.players.filter(X => !X.out && ((X.poison || 0) > 0 || (X.energy || 0) > 0 || (X.exp || 0) > 0 || (X.rad || 0) > 0));
    if (!perms.length && !players.length) return null;
    if (perms.length && players.length) { const i = await askMode(P, `${src.card.name}: target a permanent or a player?`, ['A permanent', 'A player']); if (i === 1) return await mkPlayerPick(P, players, `${src.card.name}: give a player another counter of each kind they have`); }
    return perms.length ? (await pickCard(P, perms, `${src.card.name}: give target permanent another counter of each kind on it`, { required: true })) || null : await mkPlayerPick(P, players, `${src.card.name}: give a player another counter of each kind they have`);
};
AI_PRE.nc_plunderer = P => { const mine = P.bf.filter(x => ecKindsOf(x).length).sort((a, b) => ecKindsOf(b).filter(k => ncKindScore(k) > 0).length - ecKindsOf(a).filter(k => ncKindScore(k) > 0).length)[0]; if (mine) return mine; return foes(P).filter(X => (X.poison || 0) > 0)[0] || null; };
// ---- the cards: Bedecked Brokers ----
const ncDistinctKinds = P => ncKindsAmong(P).length;
const ncRemoveKind = (o, k, n) => { if (k === '+1/+1') o.counters = Math.max(0, o.counters - n); else if (k === '-1/-1') o.counters += n; else if (o.ctr && o.ctr[k] > 0) o.ctr[k] = Math.max(0, o.ctr[k] - n); };
const ncCountKind = (o, k) => ecCount(o, k);
Object.assign(CMD, {
    nc_shieldTarget(P, e, t, src) { const x = ltLive(ltPre('nc_shieldTarget')); if (x) { ncPut(x, 'shield', 1, P); log(`${x.card.name} gets a shield counter.`); } },
    nc_perrieAtk(P, e, t, src) { const x = ltLive(ltPre('nc_perrieAtk')); if (!x) return; const n = ncDistinctKinds(P); x.tp += n; x.tq += n; x.tkw.push('trample'); log(`${x.card.name} gains trample and gets +${n}/+${n} until end of turn.`); },
    nc_krosUp(P, e, t, src) { const x = ltLive(ltPre('nc_krosUp')); if (x) { ncPut(x, 'shield', 1, P); log(`${x.card.name} gets a shield counter.`); } },
    nc_krosHit(P, e, t, src) { const x = G.ctxObj; if (!x || !onBf(x.uid)) return; x.tapped = true; fire('tapped', { o: x }); const u = mkUntilNext(P); goad(x, P.i, u); x.ncTramUntil = u; log(`${x.card.name} becomes tapped and goaded, and gains trample until ${P.name}'s next turn.`); },
    async nc_ajaniPlus(P, e, t, src) {
        const top = P.library.splice(Math.max(0, P.library.length - 3)).reverse();
        log(`${P.name} ${you(P) ? 'reveal' : 'reveals'} ${top.map(c => c.card.name).join(', ') || 'nothing'}.`);
        const take = top.filter(c => !/\bLand\b/.test(c.card.type) && !/\b(Instant|Sorcery)\b/.test(c.card.type) && !/\b(Plane|Scheme|Conspiracy)\b/.test(c.card.type));
        take.forEach(c => { P.hand.push(c); });
        let rest = top.filter(c => !take.includes(c));
        const order = [];
        while (rest.length > 1 && otcHuman(P)) { const c = await pickCard(P, rest, `${src.card.name}: put on the bottom of your library (first = deepest)`, { required: true }) || rest[0]; order.push(c); rest = rest.filter(x => x !== c); }
        [...order, ...rest].forEach(c => P.library.unshift(c));
        log(`${P.name} ${you(P) ? 'put' : 'puts'} ${take.length} card${take.length === 1 ? '' : 's'} into ${you(P) ? 'your' : 'their'} hand and the rest on the bottom of ${you(P) ? 'your' : 'their'} library.`);
    },
    nc_ajaniUlt(P, e, t, src) { ncCreatures(P).forEach(x => putCounters(x, 5, P)); P.bf.filter(x => isPlaneswalker(x) && x !== src).forEach(x => addNamedCounter(x, 'loyalty', 5)); log(`${src.card.name}: five +1/+1 counters on each creature and five loyalty counters on each other planeswalker.`); },
    async nc_courier(P, e, t, src) {
        const tgt = ltLive(ltPre('nc_courier')); const kinds = ncKindsAmong(P); if (!tgt || !kinds.length) return;
        const lacking = kinds.filter(k => !ncCountKind(tgt, k));
        const k = await ncPickKind(P, kinds, `${src.card.name}: choose a kind of counter on a permanent you control`, (a, b) => (lacking.includes(b) ? 100 : 0) + ncKindScore(b) - ((lacking.includes(a) ? 100 : 0) + ncKindScore(a)));
        if (!k) return; log(`${src.card.name}: ${P.name} ${you(P) ? 'choose' : 'chooses'} ${ncKindLabel(k)}.`);
        if (!ncCountKind(tgt, k)) { ncPut(tgt, k, 1, P); log(`${tgt.card.name} gets a ${ncKindLabel(k)}.`); }
    },
    async nc_feather(P, e, t, src) {
        const x = ltLive(ltPre('nc_feather')); if (!x) return;
        const yes = otcHuman(P) ? await askYes(P, `${src.card.name}: put a feather counter on ${x.card.name}?`, { card: src.card, yes: 'Yes', no: 'No' }) : true;
        if (!yes) return; ncPut(x, 'feather', 1, P); log(`${x.card.name} gets a feather counter: base power and toughness 3/1 and flying while it has one.`);
    },
    nc_huntbonder(P, e, t, src) { const x = ltLive(ltPre('nc_huntbonder')); if (x) { ncPut(x, 'double strike', 1, P); log(`${x.card.name} gets a double strike counter.`); } },
    async nc_bribeTaker(P, e, t, src) {
        const kinds = ncKindsAmong(P);
        for (const k of kinds) {
            if (!onBf(src.uid)) break;
            let pick;
            if (otcHuman(P)) { const i = await askMode(P, `${src.card.name}: put a +1/+1 counter or a ${ncKindLabel(k)} on it?`, ['A +1/+1 counter', `A ${ncKindLabel(k)}`, 'Neither'], {}); pick = i === 0 ? '+1/+1' : i === 1 ? k : null; }
            else pick = ncKindScore(k) > 5 || (k !== '+1/+1' && ncKindScore(k) >= 5) ? k : '+1/+1';
            if (pick) { ncPut(src, pick, 1, P); log(`${src.card.name} gets a ${ncKindLabel(pick)}.`); }
        }
    },
    nc_crystalline(P, e, t, src) {
        if (!onBf(src.uid)) return;
        const all = ['flying', 'first strike', 'deathtouch', 'hexproof', 'lifelink', 'menace', 'reach', 'trample', 'vigilance', '+1/+1'];
        const list = all.filter(k => !ncCountKind(src, k)); if (!list.length) return;
        const k = list[rand(list.length)]; ncPut(src, k, 1, P); log(`${src.card.name}: a random kind, ${ncKindLabel(k)}, is put on it.`);
    },
    nc_enterChoose: async (P, e, t, src) => { const r = Rx(src); if (!r.ncChoose || !onBf(src.uid)) return; const i = await askMode(P, `${src.card.name} enters with your choice of a counter`, r.ncChoose.map(ncKindLabel)); const k = r.ncChoose[i] || r.ncChoose[0]; ncPut(src, k, 1, P); },
    nc_denry(P, e, t, src) {
        const x = G.ctxObj; if (!x || !onBf(x.uid) || !onBf(src.uid)) return;
        ecKindsOf(src).forEach(k => { const n = ncCountKind(src, k); if (n > 0) ncPut(x, k, n, P); });
        log(`${src.card.name}: ${x.card.name} gets the same counters.`);
    },
    async nc_proliferate(P, e, t, src) { await ecProliferate(P, src); },
    nc_evangelist(P, e, t, src) { const list = (G.attackers || []).map(u => onBf(u && u.uid !== undefined ? u.uid : u)).filter(x => x && ncEvAtk(src, x)); list.forEach(x => { x.tkw.push('flying'); log(`${x.card.name} gains flying until end of turn.`); }); },
    nc_plunderer(P, e, t, src) {
        const x = ltPre('nc_plunderer'); if (!x) return;
        if (x.card) { const live = ltLive(x); if (!live) return; ecKindsOf(live).forEach(k => ncPut(live, k, 1, P)); log(`${live.card.name} gets another counter of each kind on it.`); }
        else { ['poison', 'energy', 'exp', 'rad'].forEach(f => { if ((x[f] || 0) > 0) { x[f] += 1; } }); log(`${x.name} gets another counter of each kind they have.`); }
    },
    async nc_bogbonder(P, e, t, src) {
        const x = ltLive(ltPre('nc_bogbonder')); if (!x) return;
        ncPut(x, 'hexproof', 1, P); log(`${x.card.name} gets a hexproof counter.`);
        const move = (from, k, n) => { if (!n || !onBf(from.uid) || !onBf(x.uid)) return; ncRemoveKind(from, k, n); ncPut(x, k, n, P); log(`${n} ${ncKindLabel(k)}${n === 1 ? '' : 's'} move from ${from.card.name} to ${x.card.name}.`); };
        if (!otcHuman(P)) { ncCreatures(P).filter(y => y !== x).forEach(y => ecKindsOf(y).filter(k => k !== '-1/-1').forEach(k => move(y, k, ncCountKind(y, k)))); return; }
        for (let guard = 0; guard < 30; guard++) {
            const srcs = ncCreatures(P).filter(y => y !== x && ecKindsOf(y).length); if (!srcs.length) break;
            const from = await pickCard(P, srcs, `${src.card.name}: move counters onto ${x.card.name} (choose a creature, or cancel when done)`, { optional: true }); if (!from) break;
            const ks = ecKindsOf(from); const k = await ncPickKind(P, ks, `${from.card.name}: which kind of counter?`); if (!k) break;
            const max = ncCountKind(from, k); const n = max > 1 ? await askNumber(P, `${from.card.name}: how many ${ncKindLabel(k)}s to move?`, 1, max, max, { card: from.card }) : 1;
            if (n) move(from, k, Math.min(max, n));
        }
    },
    nc_mentorEtb(P, e, t, src) { const x = ltLive(ltPre('nc_mentorEtb')); if (x) { ncPut(x, 'flying', 1, P); log(`${x.card.name} gets a flying counter.`); } },
    nc_mentorAct(P, e, t, src) { ncCreatures(P).filter(x => has(x, 'flying')).forEach(x => putCounters(x, 1, P)); log(`${src.card.name}: a +1/+1 counter on each creature with flying.`); },
    async nc_declaration(P, e, t, src) {
        const x = ltLive(ltPre('nc_declaration')); if (!x) return;
        const H = G.players[x.owner]; const group = H.bf.filter(y => isCreature(y) && y.card.name === x.card.name);
        let nontoken = 0; group.forEach(y => { if (!y.token) nontoken++; leaveBattlefield(y, 'exile'); });
        log(`${src.card.name}: ${group.length} creature${group.length === 1 ? '' : 's'} named ${x.card.name} exiled.`);
        for (let k = 0; k < nontoken; k++) await applyEffect(H, { t: 'artToken', n: 1, kind: 'clue', inv: true }, null, src);
    },
    nc_outburst(P, e, t, src) { allPerms().filter(x => isCreature(x) && !/\bLand\b/.test(x.card.type)).forEach(x => { if (!has(x, 'indestructible')) dieOrLeave(x, 'gy'); else log(`${x.card.name} is indestructible.`); }); },
    async nc_safeguard1(P, e, t, src) {
        if (!(G.active === P.i && ['main1', 'main2'].includes(G.phase))) return;
        const pool = ncCreatures(P); if (!pool.length) return;
        const x = otcHuman(P) && pool.length > 1 ? await pickCard(P, pool, `${src.card.name}: put a shield counter on a creature you control`, { required: true }) : pool.sort(ncMyBest)[0];
        if (x) { ncPut(x, 'shield', 1, P); log(`${x.card.name} gets a shield counter.`); }
    },
    async nc_safeguard2(P, e, t, src) {
        const have = ncCreatures(P).filter(x => ecKindsOf(x).length); if (!have.length) return;
        let from, k;
        if (otcHuman(P)) { from = have.length > 1 ? await pickCard(P, have, `${src.card.name}: choose a creature with the counter to copy`, { required: true }) : have[0]; k = await ncPickKind(P, ecKindsOf(from), `${src.card.name}: choose a kind of counter`); }
        else { const best = have.map(x => ({ x, k: ecKindsOf(x).sort((a, b) => ncKindScore(b) - ncKindScore(a))[0] })).sort((a, b) => ncKindScore(b.k) - ncKindScore(a.k))[0]; from = best.x; k = best.k; }
        if (!from || !k) return;
        ncCreatures(P).filter(x => x !== from).forEach(x => ncPut(x, k, 1, P)); log(`${src.card.name}: a ${ncKindLabel(k)} on each other creature you control.`);
    },
    async nc_exoticPets(P, e, t, src) {
        const toks = [];
        for (let k = 0; k < 2; k++) { const tk = otcMakeTok(P, otcTokCard('Fish', 'Token Creature — Fish', 1, 1, ['U'], '~ can\'t be blocked.')); if (tk) toks.push(tk); }
        const kinds = ncKindsAmong(P, ncCreatures(P)); log(`${src.card.name}: ${kinds.length} kind${kinds.length === 1 ? '' : 's'} of counter among creatures you control.`);
        for (const k of kinds) { const live = toks.filter(x => onBf(x.uid)); if (!live.length) break; const x = otcHuman(P) && live.length > 1 ? (await pickCard(P, live, `${src.card.name}: put a ${ncKindLabel(k)} on which Fish?`, { required: true })) || live[0] : live[0]; ncPut(x, k, 1, P); }
    },
    async nc_stormForms(P, e, t, src) {
        const item = G.stack.find(it => it.kind === 'spell' && it.o === src); if (!item) return;
        const n = ncDistinctKinds(P); for (let k = 0; k < n; k++) await copySpellItem(P, item, { retarget: true });
    },
    nc_favor(P, e, t, src) { const x = ltLive(ltPre('nc_favor')); if (!x) return; ncPut(x, 'shield', 1, P); x.ncFavorTurn = G.turn; log(`${x.card.name} gets a shield counter and, until end of turn, draws a card when it deals combat damage to a player and loses a shield counter.`); },
    nc_empathy(P, e, t, src) {
        const mine = ncCreatures(P); const max = Math.max(0, ...allPerms().filter(isCreature).map(pow));
        if (mine.some(x => pow(x) === max && max >= 0 && allPerms().filter(isCreature).length)) { drawCards(P, 1); log(`${src.card.name}: ${P.name} ${you(P) ? 'control' : 'controls'} a creature with the greatest power, so draws a card.`); return; }
        const pool = mine; if (!pool.length) return; const x = pool.sort(ncMyBest)[0]; putCounters(x, 1, P); log(`${src.card.name}: a +1/+1 counter on ${x.card.name}.`);
    },
    async nc_toolkit(P, e, t, src) {
        const x = G.ctxObj; if (!x || !onBf(x.uid) || !onBf(src.uid)) return; const ks = ecKindsOf(src); if (!ks.length) return;
        let k;
        if (otcHuman(P)) { const i = await askMode(P, `${src.card.name}: move a counter onto ${x.card.name}?`, [...ks.map(ncKindLabel), 'No'], {}); k = ks[i]; }
        else { const mv = ks.filter(q => ncKindScore(q) > 0 && !(q === '+1/+1')).sort((a, b) => ncKindScore(b) - ncKindScore(a)); k = mv.find(q => !ncCountKind(x, q)) || null; }
        if (!k) return; ncRemoveKind(src, k, 1); ncPut(x, k, 1, P); log(`${src.card.name}: a ${ncKindLabel(k)} moves onto ${x.card.name}.`);
    },
    nc_mirrorlake(P, e, t, src) { const x = ltLive(ltPre('nc_mirrorlake')); if (!x) return; const tk = tokenCopyOf(P, x.card); if (tk) putCounters(tk, 1, P); }
});
// ---- Awaken (rule 702.113): cast for the awaken cost, it also puts counters on a land you choose as you cast it and that land becomes a 0/0 Elemental creature with haste ----
async function ncAwakenDo(P, o, item) {
    const x = onBf(o.ncAwTgt); o.ncAwTgt = undefined;
    const R = Rx(o); if (!x || !R.awaken || x.owner !== P.i || !/\bLand\b/.test(x.card.type)) return;
    x.permAnimated = { p: 0, q: 0 }; x.sick = false; x.ncHaste = true;
    if (!hasType(x, 'Elemental')) x.card = { ...x.card, type: /—/.test(x.card.type) ? `${x.card.type} Elemental` : `${x.card.type} — Elemental` };
    permVer++;
    const got = putCounters(x, R.awaken.n, P); log(`${x.card.name} gets ${got} +1/+1 counters and becomes a 0/0 Elemental creature with haste. It's still a land (awaken ${R.awaken.n}).`);
}
{
    const cao = castAsOk;
    castAsOk = function (P, o, mode) { if (mode === 'awaken') return !!o && !!o.card && !!Rx(o).awaken && P.hand.includes(o) && P.bf.some(x => /\bLand\b/.test(x.card.type)); return cao.apply(this, arguments); };
    const co = costOf;
    costOf = function (P, o) { if (G && o && o.card && o.castAs === 'awaken' && Rx(o).awaken) return { ...Rx(o).awaken.cost }; return co.apply(this, arguments); };
    const cs = castSpell;
    castSpell = async function (P, o, target) {
        if (o && o.card && o.castAs === 'awaken' && Rx(o).awaken) {
            const pool = P.bf.filter(x => /\bLand\b/.test(x.card.type)); if (!pool.length) return false;
            const L = otcHuman(P) && pool.length > 1 ? await pickCard(P, pool, `${o.card.name}: awaken - put counters on which land you control?`, { required: true }) : pool.slice().sort((a, b) => (isCreature(a) ? 1 : 0) - (isCreature(b) ? 1 : 0) || (/\bBasic\b/.test(b.card.type) ? 1 : 0) - (/\bBasic\b/.test(a.card.type) ? 1 : 0))[0];
            if (!L) return false; o.ncAwTgt = L.uid;
        }
        return cs.apply(this, arguments);
    };
    const sbf = staticBuffs;
    staticBuffs = function (o) { const b = sbf.apply(this, arguments); if (G && o && o.card && o.ncHaste && isCreature(o) && !b.kw.includes('haste')) b.kw.push('haste'); return b; };
    // Family's Favor: the granted ability, as the creature deals combat damage to a player
    const f0 = fire;
    fire = function (ev, ctx) {
        if (G && ev === 'hitPlayer' && ctx && ctx.src && ctx.src.ncFavorTurn === G.turn && ctx.src.ctr && ctx.src.ctr.shield > 0) {
            const x = ctx.src; x.ctr.shield--; log(`${x.card.name} loses a shield counter (Family's Favor): ${G.players[x.owner].name} draws a card.`); drawCards(G.players[x.owner], 1);
        }
        return f0.apply(this, arguments);
    };
}
Object.assign(CMD_SCORE, { nc_outburst: P => { const mine = ncCreatures(P).reduce((a, x) => a + creatureValue(x), 0); const theirs = foes(P).flatMap(F => F.bf.filter(isCreature)).reduce((a, x) => a + creatureValue(x), 0); return theirs > mine + 4 ? 10 : 0; }, nc_ajaniPlus: () => 5, nc_ajaniUlt: () => 8, nc_declaration: P => ncFoeCreatures(P).length ? 7 : 0, nc_safeguard1: () => 3, nc_safeguard2: () => 3, nc_exoticPets: () => 5, nc_stormForms: P => 3 });
// =====================================================================================================
// ===== Cabaretti Cacophony, Maestros Massacre, Obscura Operation, Riveteers Rampage =====
// =====================================================================================================
const ncCitizen = () => otcTokCard('Citizen', 'Token Creature — Citizen', 1, 1, ['G', 'W'], '');
const ncMakeCitizens = (P, n) => { for (let k = 0; k < n; k++) otcMakeTok(P, ncCitizen()); };
const ncOppsOf = P => foes(P);
const ncDefOf = x => { try { return atkDef(x); } catch (e) { return null; } };
const ncBase1 = o => isCreature(o) && basePT(o, 'p') === 1 && basePT(o, 'q') === 1;
const ncIsIS = o => ['instant', 'sorcery'].includes(Rx(o).kind);
const ncTotalValue = list => list.reduce((a, x) => a + creatureValue(x), 0);
const ncNextCombatTurn = X => (G.active === X.i && ['main1', 'upkeep', 'draw', 'untap'].includes(G.phase) && !G.combatFired) ? G.turn : mkUntilNext(X);
// ---- shared trackers (draws, instants and sorceries cast, combat damage, cards leaving graveyards, creatures entering tapped, Indulge) ----
{
    const f0 = fire;
    fire = function (ev, ctx) {
        if (G && G.players && ctx) {
            if (ev === 'draw' && ctx.P) { const X = ctx.P; X.ncDrawN = X.ncDrawN && X.ncDrawN.turn === G.turn ? { turn: G.turn, n: X.ncDrawN.n + 1 } : { turn: G.turn, n: 1 }; }
            if (ev === 'cast' && ctx.P && ctx.o && ncIsIS(ctx.o)) { const X = ctx.P; X.ncIS = X.ncIS && X.ncIS.turn === G.turn ? { turn: G.turn, n: X.ncIS.n + 1, o: X.ncIS.o } : { turn: G.turn, n: 1, o: ctx.o }; }
            if (ev === 'hitPlayer' && ctx.src) { ctx.src.ncDealtTurn = G.turn; G.ncHit = G.ncHit && G.ncHit.turn === G.turn ? G.ncHit : { turn: G.turn, set: new Set() }; (ctx.hit || []).forEach(H => G.ncHit.set.add(H.i)); }
            if (ev === 'gyLeave' && ctx.P && (ctx.P.gyLeftLast || []).some(c => c && c.card && /\bCreature\b/.test(c.card.type))) ctx.P.ncGyCreatureLeft = G.turn;
            if (ev === 'enters' && ctx.o && ctx.o.card && isCreature(ctx.o) && permsBy('ncFloor', x => !!Rx(x).ncCreaturesTapped && !lostAbilities(x)).length && !ctx.o.tapped) { ctx.o.tapped = true; log(`${ctx.o.card.name} enters tapped (False Floor).`); }
            if (ev === 'landfall' && ctx.o) { const X = G.players[ctx.o.owner]; if (X && G.active === X.i) X.gy.filter(c => Rx(c).ncShade).forEach(c => { c.ncGyCastTurn = G.turn; log(`${X.name} ${you(X) ? 'may' : 'may'} cast ${c.card.name} from the graveyard this turn.`); }); }
            if (ev === 'creatureDies' && ctx.o && hasType(ctx.o, 'Phoenix')) { const X = G.players[ctx.o.owner]; if (X) X.gy.filter(c => Rx(c).ncSyrix && c !== ctx.o).forEach(c => (G.trigQ = G.trigQ || []).push({ P: X, o: c, effects: [cmd('nc_syrixCast')] })); }
            if (ev === 'attacks' && ctx.list) {
                const mine = ctx.list.filter(x => G.players[x.owner] && G.players[x.owner].ncIndulge === G.turn);
                mine.forEach(x => { const X = G.players[x.owner]; const tk = otcMakeTok(X, ncCitizen(), { tapped: true }); if (tk) { tk.atkTo = x.atkTo; (G.attackers = G.attackers || []).push(tk.uid); log(`${tk.card.name} enters tapped and attacking (Indulge).`); } });
            }
        }
        const r = f0.apply(this, arguments);
        if (G && ev === 'combat' && G.players && G.players[G.active]) f0('ncCombatAny', { P: G.players[G.active] });
        return r;
    };
}
// fireMain2: Vivien's Stampede draws at the next main phase
{
    const fm = fireMain2;
    fireMain2 = function () {
        const r = fm.apply(this, arguments);
        try {
            if (G && G.players) G.players.forEach(X => { const s = X.ncStampede; if (s && s.turn === G.turn && s.from !== 'main2') { X.ncStampede = null; const n = G.ncHit && G.ncHit.turn === G.turn ? G.ncHit.set.size : 0; if (n) { drawCards(X, n); log(`Vivien's Stampede: ${X.name} ${you(X) ? 'draw' : 'draws'} ${n} card${n === 1 ? '' : 's'}.`); } } });
        } catch (e) { /* ignore */ }
        return r;
    };
}
// ---- Kess, Skyclave Shade, Syrix, Oskar: casting from the graveyard ----
const ncKessOn = P => P.bf.some(x => Rx(x).ncKess && !lostAbilities(x));
{
    const cao = castAsOk;
    castAsOk = function (P, o, mode) {
        if (mode === 'goCoram' && o && o.card && P.gy.includes(o)) {
            const R = Rx(o);
            if (ncIsIS(o) && ncKessOn(P) && P.ncKessTurn !== G.turn) return true;
            if (R.kind === 'creature' && (R.ncShade || R.ncSyrix) && o.ncGyCastTurn === G.turn) return true;
            if (o.ncOskarTurn === G.turn && R.kind !== 'land') return true;
        }
        if (mode === 'ncBlitz') return !!o && !!o.card && P.hand.includes(o) && Rx(o).kind === 'creature' && !Rx(o).blitz && (o.card.cmc || 0) >= 4 && P.bf.some(x => Rx(x).ncHenzie && !lostAbilities(x));
        return cao.apply(this, arguments);
    };
    const cs = castSpell;
    castSpell = async function (P, o, target) {
        let kess = false, lifePaid = 0;
        if (o && o.card && o.castAs === 'goCoram' && P.gy.includes(o) && ncIsIS(o) && ncKessOn(P) && P.ncKessTurn !== G.turn && !(o.ncGyCastTurn === G.turn)) { kess = true; P.ncKessTurn = G.turn; o.exileAfter = true; }
        if (o && o.card && o.ncLifeCost && P.exile.includes(o)) { const n = o.card.cmc || 0; if (P.life < n) return false; P.life -= n; lifePaid = n; P.lostTurn = G.turn; log(`${P.name} ${you(P) ? 'pay' : 'pays'} ${n} life (Xander's Pact).`); fire('loseLife', { P, n }); }
        const r = await cs.apply(this, arguments);
        if (r === false) { if (kess) { P.ncKessTurn = 0; o.exileAfter = false; } if (lifePaid) P.life += lifePaid; }
        return r;
    };
    const co = costOf;
    costOf = function (P, o) {
        if (G && o && o.card && o.ncLifeCost && P.exile.includes(o)) return parseCost('{0}');
        if (G && o && o.card && o.castAs === 'ncBlitz') { const sv = o.castAs; o.castAs = null; let c; try { c = co.apply(this, arguments); } finally { o.castAs = sv; } const less = ncHenzieLess(P); return typeof c.generic === 'number' && less ? { ...c, generic: Math.max(0, c.generic - less) } : c; }
        let c = co.apply(this, arguments);
        if (G && o && o.card && typeof c.generic === 'number') {
            if (o.castAs === 'blitz' && P.bf.some(x => Rx(x).ncHenzieLess && !lostAbilities(x))) { const less = ncHenzieLess(P); if (less) c = { ...c, generic: Math.max(0, c.generic - less) }; }
            if (Rx(o).ncOskarCost) { const k = new Set(P.gy.map(x => x.card.cmc || 0)).size; if (k) c = { ...c, generic: Math.max(0, c.generic - k) }; }
            if (ncIsIS(o) && P.ncSoprano && P.ncSoprano.turn === G.turn) c = { ...c, generic: Math.max(0, c.generic - P.ncSoprano.n) };
        }
        return c;
    };
}
const ncHenzieLess = P => P.bf.some(x => Rx(x).ncHenzieLess && !lostAbilities(x)) ? ((typeof commanderCasts === 'function' ? commanderCasts(P) : (P.tax || 0) / 2) || 0) : 0;
function ncBlitzLabel(P, o) { return castAsOk(P, o, 'ncBlitz') ? `Blitz ${costSymbols(parseCost(o.card.cost || ''))}` : null; }
// Anhelo, the Painter: the first instant or sorcery you cast each turn has casualty 2
function ncCasualtyGrant(P, o) { if (!ncIsIS(o) || !P.bf.some(x => Rx(x).ncCasualty && !lostAbilities(x))) return 0; return P.ncIS && P.ncIS.turn === G.turn && P.ncIS.n === 1 && P.ncIS.o === o ? 2 : 0; }
// copying a spell: Twinning Staff adds a copy, Parnesse shares it
async function ncCopyBatch(P, item, n) {
    if (!item || !(n > 0)) return;
    const extra = permsBy('ncTwin', x => !!Rx(x).ncTwin && !lostAbilities(x)).filter(x => x.owner === P.i).length;
    for (let k = 0; k < extra; k++) { log(`Twinning Staff: an additional copy of ${item.name}.`); await copySpellItem(P, item, { retarget: true, noBatch: true }); }
    fire('ncCopied', { P, o: item.o });
}
{
    const cp = copySpellItem;
    copySpellItem = async function (P, item, opts = {}) {
        const cpy = await cp.apply(this, arguments);
        if (!opts.noBatch && item && item.ncSeen !== G.ncBatch) { item.ncSeen = G.ncBatch; await ncCopyBatch(P, item, 1); }
        return cpy;
    };
    const re = resolveEffects;
    resolveEffects = function () { if (G) G.ncBatch = (G.ncBatch || 0) + 1; return re.apply(this, arguments); };
    const cs0 = castSpell;
    castSpell = async function () { if (G) G.ncBatch = (G.ncBatch || 0) + 1; return cs0.apply(this, arguments); };
}
// Archon of Coronation: as long as you're the monarch, damage doesn't cause you to lose life
{
    const dm = damage;
    damage = function (target, n, src) {
        if (G && target && target.life !== undefined && target.i !== undefined && G.monarch === target.i && target.bf && target.bf.some(x => Rx(x).ncArchon && !lostAbilities(x))) { const before = target.life, lt = target.lostTurn; const r = dm.apply(this, arguments); target.life = before; target.lostTurn = lt; return r; }
        return dm.apply(this, arguments);
    };
    // Dodgy Jalopy: its power is the greatest mana value among creatures you control
    const bp = basePT;
    basePT = function (o, which) { if (G && o && o.card && which === 'p' && Rx(o).ncJalopy) return Math.max(0, ...G.players[o.owner].bf.filter(x => isCreature(x)).map(x => x.card.cmc || 0)); return bp.apply(this, arguments); };
    // Inkfathom Witch and Cephalid Facetaker: base power and toughness changes until end of turn
    const bp2 = basePT;
    basePT = function (o, which) { if (G && o && o.ncBase && o.ncBase.turn === G.turn && isCreature(o)) return which === 'p' ? o.ncBase.p : o.ncBase.q; return bp2.apply(this, arguments); };
}
// ---- triggers ----
Object.assign(TRIG_FN, {
    nc_always: () => true,
    nc_notToken: (o, ctx) => ctx.o === o && !o.token,
    nc_bessEnters: (o, ctx) => { if (!ctx.o || ctx.o === o || ctx.o.owner !== o.owner || !ncBase1(ctx.o)) return false; const key = `${G.turn}:${stackSeq}`; if (o.ncBessKey === key) return false; o.ncBessKey = key; return true; },
    nc_zurzothDraw: (o, ctx) => !!ctx.P && ctx.P.i !== o.owner && G.active !== ctx.P.i && !!ctx.P.ncDrawN && ctx.P.ncDrawN.turn === G.turn && ctx.P.ncDrawN.n === 1,
    nc_devilsAttack: (o, ctx) => (ctx.list || []).some(x => x.owner === o.owner && hasType(x, 'Devil')),
    nc_myOtherCreatureEnters: (o, ctx) => !!ctx.o && ctx.o !== o && ctx.o.owner === o.owner && isCreature(ctx.o),
    nc_equippedHit: (o, ctx) => { if (!ctx.src || ctx.src.uid !== o.attachedTo) return false; o.ncHitN = ctx.n || 0; return true; },
    nc_parnesseTarget: (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && ctx.by !== undefined && ctx.by !== o.owner && !!ncTargetingItem(ctx.o, o),
    nc_parnesseTargetP: (o, ctx) => !!ctx.p && ctx.p.i === o.owner && ctx.by !== o.owner && !!ncTargetingItem(ctx.p, o, true),
    nc_iCopied: (o, ctx) => !!ctx.P && ctx.P.i === o.owner,
    nc_castISFromHand: (o, ctx) => !!ctx.o && ncIsIS(ctx.o) && ctx.o.castFromHand === G.turn,
    nc_fdDies: (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && ctx.o !== o && !!ctx.o.fdCard,
    nc_firstIS: (o, ctx) => !!ctx.o && ncIsIS(ctx.o) && !!ctx.P && ctx.P.ncIS && ctx.P.ncIS.turn === G.turn && ctx.P.ncIS.n === 1 && ctx.P.ncIS.o === ctx.o,
    nc_syrixEnd: (o, ctx) => !!G.players[o.owner].ncGyCreatureLeft && G.players[o.owner].ncGyCreatureLeft === G.turn && G.players[o.owner].bf.some(x => hasType(x, 'Phoenix')),
    nc_phoenixDies: (o, ctx) => !!ctx.o && hasType(ctx.o, 'Phoenix') && ctx.o !== o,
    nc_robberHit: (o, ctx) => ctx.src === o && !!o.ttEscaped,
    nc_myNonlandDiscard: (o, ctx) => !!ctx.P && ctx.P.i === o.owner && !!ctx.o && Rx(ctx.o).kind !== 'land',
    nc_iBecameMonarch: (o, ctx) => !!ctx.P && ctx.P.i === o.owner,
    nc_attackedMyOpps: (o, ctx) => (ctx.list || []).some(x => { const d = ncDefOf(x); return !!d && d.i !== o.owner && x.owner !== d.i; }),
    nc_cmc4Dies: (o, ctx) => !!ctx.o && ctx.o !== o && ctx.o.owner === o.owner && (ctx.o.card.cmc || 0) >= 4,
    nc_dealtThisTurn: (o, ctx) => ctx.o === o && o.ncDealtTurn === G.turn,
    nc_regentEnters: (o, ctx) => ctx.o === o && o.castFromHand === G.turn && allPerms().filter(x => isCreature(x) && x !== o).length >= 5,
    nc_turfHit: (o, ctx) => !!ctx.src && !!(ctx.hit || []).some(H => H.bf.some(l => l.ctr && l.ctr.contested > 0)),
});
function ncTargetingItem(x, o, isPlayer) { return G.stack.slice().reverse().find(it => it.target && (isPlayer ? it.target.p === x : it.target.o === x) && it.P && it.P.i !== o.owner) || null; }
// ---- picks made as a spell is cast or a trigger goes on the stack (part 2) ----
ncPre('nc_soloist', P => ncFoeCreatures(P), s => `${s.card.name}: target creature an opponent controls can't block this turn`, { rank: ncFoeBest });
ncPre('nc_concierge', P => ncAnyCreatures(P), s => `${s.card.name}: exile up to one target creature and put three time counters on it`, { optional: true, rank: ncFoeBest });
AI_PRE.nc_concierge = P => ncFoeCreatures(P).sort(ncFoeBest)[0] || null;
ncPre('nc_sever', P => ncAnyCreatures(P), s => `${s.card.name}: exile target creature and all other creatures with the same name`, { rank: ncFoeBest });
AI_PRE.nc_sever = P => { const all = ncAnyCreatures(P); const score = x => allPerms().filter(y => isCreature(y) && y.card.name === x.card.name).reduce((a, y) => a + (y.owner === P.i ? -creatureValue(y) : creatureValue(y)), 0); return all.sort((a, b) => score(b) - score(a))[0] || null; };
ncPre('nc_swap', P => allPerms().filter(x => !/\bEnchantment\b/.test(x.card.type) && ncTargetable(P, x)), s => `${s.card.name}: target nonenchantment permanent`, { rank: (a, b) => permValue(b) - permValue(a) });
AI_PRE.nc_swap = P => allPerms().filter(x => !/\bEnchantment\b/.test(x.card.type) && ncTargetable(P, x) && x.owner !== P.i).sort((a, b) => (isCreature(b) ? creatureValue(b) : permValue(b)) - (isCreature(a) ? creatureValue(a) : permValue(a)))[0] || null;
PRE_CMD.nc_cloneLegion = async (P, src) => await mkPlayerPick(P, G.players.filter(X => !X.out), `${src.card.name}: for each creature target player controls, create a token copy`);
AI_PRE.nc_cloneLegion = P => G.players.filter(X => !X.out).sort((a, b) => ncTotalValue(b.bf.filter(isCreature)) - ncTotalValue(a.bf.filter(isCreature)))[0] || null;
ncPre('nc_forgery', P => foes(P).flatMap(F => F.gy.filter(c => /\b(Instant|Sorcery)\b/.test(c.card.type))).map(c => ({ card: c.card, ncCard: c })), s => `${s.card.name}: exile target instant or sorcery card from an opponent's graveyard`, { rank: (a, b) => (b.card.cmc || 0) - (a.card.cmc || 0) });
PRE_CMD.nc_forgery = async (P, src) => { const l = foes(P).flatMap(F => gsT(F.gy).filter(c => /\b(Instant|Sorcery)\b/.test(c.card.type))); return l.length ? (await pickCard(P, l, `${src.card.name}: exile target instant or sorcery card from an opponent's graveyard`, { required: true })) || null : null; };
AI_PRE.nc_forgery = P => foes(P).flatMap(F => gsT(F.gy).filter(c => /\b(Instant|Sorcery)\b/.test(c.card.type))).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] || null;
PRE_CMD.nc_waste = async (P, src) => {
    if (src.kicked) return await mkPlayerPick(P, G.players.filter(X => !X.out), `${src.card.name}: exile target player's graveyard`);
    const owners = G.players.filter(X => gsT(X.gy).length); if (!owners.length) return { cards: [] };
    const X = owners.length > 1 ? await mkPlayerPick(P, owners, `${src.card.name}: choose a graveyard`) : owners[0]; if (!X) return { cards: [] };
    const cards = []; let rest = gsT(X.gy).slice();
    for (let k = 0; k < 2 && rest.length; k++) { const c = await pickCard(P, rest, `${src.card.name}: exile up to two target cards (${k + 1} of 2)`, { optional: true }); if (!c) break; cards.push(c); rest = rest.filter(y => y !== c); }
    return { cards };
};
AI_PRE.nc_waste = (P, src) => {
    if (src.kicked) return foes(P).sort((a, b) => b.gy.filter(c => /\bCreature\b/.test(c.card.type)).length - a.gy.filter(c => /\bCreature\b/.test(c.card.type)).length)[0] || null;
    const best = G.players.filter(X => gsT(X.gy).length).map(X => ({ X, l: gsT(X.gy).slice().sort((a, b) => (/\bCreature\b/.test(b.card.type) ? 1 : 0) - (/\bCreature\b/.test(a.card.type) ? 1 : 0)).slice(0, 2) })).sort((a, b) => b.l.filter(c => /\bCreature\b/.test(c.card.type)).length - a.l.filter(c => /\bCreature\b/.test(c.card.type)).length)[0];
    return { cards: best ? best.l : [] };
};
PRE_CMD.nc_syrix = async (P, src) => {
    const ph = P.bf.filter(x => hasType(x, 'Phoenix')); const p = ph.length > 1 ? await pickCard(P, ph, `${src.card.name}: target Phoenix you control`, { required: true }) : ph[0]; if (!p) return null;
    const pool = [...allPerms().filter(x => isCreature(x) && ncTargetable(P, x)), ...G.players.filter(X => !X.out)];
    const i = await askMode(P, `${src.card.name}: ${p.card.name} deals ${pow(p)} damage to any target`, pool.map(x => x.card ? `${x.card.name} (${x.owner === P.i ? 'yours' : G.players[x.owner].name})` : `${x.name}`));
    return { p, t: pool[i] || pool[0] };
};
AI_PRE.nc_syrix = P => { const ph = P.bf.filter(x => hasType(x, 'Phoenix')).sort((a, b) => pow(b) - pow(a))[0]; if (!ph) return null; const n = pow(ph); const kill = foes(P).flatMap(F => F.bf.filter(x => isCreature(x) && ncTargetable(P, x) && tou(x) <= n)).sort((a, b) => creatureValue(b) - creatureValue(a))[0]; const face = foes(P).sort((a, b) => a.life - b.life)[0]; return { p: ph, t: face && face.life <= n ? face : kill || face }; };
ncPre('nc_facetaker', (P, s) => ncAnyCreatures(P).filter(x => x !== s), s => `${s.card.name}: you may have it become a copy of another target creature`, { optional: true });
AI_PRE.nc_facetaker = (P, s) => ncAnyCreatures(P).filter(x => x !== s && pow(x) + tou(x) > 5 && has(x, 'flying') ).sort(ncMyBest)[0] || ncAnyCreatures(P).filter(x => x !== s && x.card && (Rx(x).trig || []).length > 1).sort(ncMyBest)[0] || null;
ncPre('nc_thief', (P, s) => allPerms().filter(x => isCreature(x) && x !== s && !x.token && ncTargetable(P, x)), s => `${s.card.name}: you may exile another target nontoken creature`, { optional: true });
AI_PRE.nc_thief = (P, s) => allPerms().filter(x => isCreature(x) && x !== s && !x.token && ncTargetable(P, x) && x.owner !== P.i && creatureValue(x) > creatureValue(s)).sort(ncMyBest)[0] || null;
PRE_CMD.nc_lich = async (P, src) => await mkPlayerPick(P, G.players.filter(X => !X.out && X.bf.some(isCreature)), `${src.card.name}: target player sacrifices a creature`);
AI_PRE.nc_lich = P => foes(P).filter(F => F.bf.some(isCreature)).sort((a, b) => b.bf.filter(isCreature).length - a.bf.filter(isCreature).length)[0] || foes(P)[0] || null;
ncPre('nc_stolenIdentity', P => allPerms().filter(x => (isCreature(x) || /\bArtifact\b/.test(x.card.type)) && ncTargetable(P, x)), s => `${s.card.name}: create a token copy of target artifact or creature`);
ncPre('nc_jailbreak', P => foes(P).flatMap(F => F.gy.filter(c => Rx(c).kind !== 'instant' && Rx(c).kind !== 'sorcery')), s => `${s.card.name}: return target permanent card in an opponent's graveyard to the battlefield under their control`, { rank: (a, b) => (b.card.cmc || 0) - (a.card.cmc || 0) });
PRE_CMD.nc_jailbreak = async (P, src) => { const l = foes(P).flatMap(F => gsT(F.gy).filter(c => !/\b(Instant|Sorcery)\b/.test(c.card.type) && !/\bPlane\b/.test(c.card.type))); return l.length ? (await pickCard(P, l, `${src.card.name}: return target permanent card in an opponent's graveyard to the battlefield under their control`, { required: true })) || null : null; };
AI_PRE.nc_jailbreak = P => foes(P).flatMap(F => gsT(F.gy).filter(c => !/\b(Instant|Sorcery)\b/.test(c.card.type))).sort((a, b) => (a.card.cmc || 0) - (b.card.cmc || 0))[0] || null;
PRE_CMD.nc_changePlans = async (P, src) => { const pool = ncCreatures(P).filter(x => ncTargetable(P, x)); return pool.length ? await ltPickN(P, pool, Math.min(pool.length, Math.max(1, ltX(src))), `${src.card.name}: target creatures that connive`) : []; };
AI_PRE.nc_changePlans = (P, src) => ncCreatures(P).sort(ncMyBest).slice(0, Math.max(1, ltX(src)));
ncPre('nc_bullies', P => G.players[G.active] && G.active !== P.i ? P.gy.filter(c => /\bCreature\b/.test(c.card.type) && !/\bLegendary\b/.test(c.card.type)) : [], s => `${s.card.name}: target nonlegendary creature card in your graveyard`, { rank: (a, b) => (a.card.cmc || 0) - (b.card.cmc || 0) });
PRE_CMD.nc_bullies = async (P, src) => { const l = gsT(P.gy).filter(c => /\bCreature\b/.test(c.card.type) && !/\bLegendary\b/.test(c.card.type)); return l.length ? (await pickCard(P, l, `${src.card.name}: target nonlegendary creature card in your graveyard`, { required: true })) || null : null; };
AI_PRE.nc_bullies = P => gsT(P.gy).filter(c => /\bCreature\b/.test(c.card.type) && !/\bLegendary\b/.test(c.card.type)).sort((a, b) => (a.card.cmc || 0) - (b.card.cmc || 0))[0] || null;
PRE_CMD.nc_vengeance = async (P, src) => await mkPlayerPick(P, foes(P), `${src.card.name}: target player takes damage equal to that creature's power`);
AI_PRE.nc_vengeance = P => foes(P).sort((a, b) => a.life - b.life)[0] || null;
PRE_CMD.nc_turfWar = async (P, src) => { const out = {}; for (const X of G.players.filter(Y => !Y.out)) { const lands = X.bf.filter(l => /\bLand\b/.test(l.card.type) && ncTargetable(P, l)); if (!lands.length) continue; out[X.i] = lands.length > 1 ? (await pickCard(P, lands, `${src.card.name}: put a contested counter on target land ${X.name} controls`, { required: true })) || lands[0] : lands[0]; } return out; };
AI_PRE.nc_turfWar = P => { const out = {}; G.players.filter(Y => !Y.out).forEach(X => { const lands = X.bf.filter(l => /\bLand\b/.test(l.card.type) && ncTargetable(P, l)); if (lands.length) out[X.i] = lands.sort((a, b) => X.i === P.i ? (a.tapped ? -1 : 1) : ((b.ctr && b.ctr.loyalty) || 0) - 0 || (b.tapped ? 1 : 0) - (a.tapped ? 1 : 0))[0]; }); return out; };
// ---- the cards ----
Object.assign(CMD, {
    // ===== Cabaretti Cacophony =====
    async nc_kitt(P, e, t, src) {
        if (!onBf(src.uid)) return; const A = G.players[G.active]; const pool = P.bf.filter(x => isCreature(x) && !x.tapped); if (pool.length < 2 || !A || A.out) return;
        const targets = A.bf.filter(x => isCreature(x) && ncTargetable(P, x)); if (!targets.length) return;
        let two;
        if (otcHuman(P)) { if (!(await askYes(P, `${src.card.name}: tap two untapped creatures you control to give a creature of ${A.name} +2/+2, trample and goad?`, { card: src.card, yes: 'Tap two', no: 'No' }))) return; two = await ltPickN(P, pool, 2, `${src.card.name}: tap two untapped creatures`); }
        else {
            const spare = pool.filter(x => x.sick || x.token || creatureValue(x) <= 2); if (A === P ? spare.length < 2 : pool.length < 4) return;
            two = (A === P ? spare : pool).slice().sort((a, b) => creatureValue(a) - creatureValue(b)).slice(0, 2);
        }
        two.forEach(x => { x.tapped = true; fire('tapped', { o: x }); });
        const x = otcHuman(P) && targets.length > 1 ? (await pickCard(P, targets, `${src.card.name}: target creature ${A.name} controls`, { required: true })) || targets[0] : (A === P ? targets.sort(ncMyBest)[0] : targets.sort((a, b) => creatureValue(a) - creatureValue(b))[0]);
        x.tp += 2; x.tq += 2; x.tkw.push('trample'); goad(x, P.i, mkUntilNext(P)); log(`${x.card.name} gets +2/+2 and gains trample until end of turn, and is goaded.`);
    },
    nc_bessCounter(P, e, t, src) { if (onBf(src.uid)) { putCounters(src, 1, P); log(`${src.card.name} gets a +1/+1 counter.`); } },
    nc_bessAtk(P, e, t, src) { const x = Math.max(0, src.counters); if (!x) return; ncCreatures(P).filter(y => y !== src && ncBase1(y)).forEach(y => { y.tp += x; y.tq += x; }); log(`${src.card.name}: each other creature with base power and toughness 1/1 gets +${x}/+${x} until end of turn.`); },
    nc_devil(P, e, t, src) { otcMakeTok(P, otcTokCard('Devil', 'Token Creature — Devil', 1, 1, ['R'], 'When ~ dies, it deals 1 damage to any target.')); },
    async nc_zurzothWheel(P, e, t, src) {
        const who = [P]; (G.attackers || []).map(u => onBf(u && u.uid !== undefined ? u.uid : u)).filter(x => x && x.owner === P.i && hasType(x, 'Devil')).forEach(x => { const d = ncDefOf(x); if (d && !who.includes(d)) who.push(d); });
        for (const X of who) { if (X.out) continue; drawCards(X, 1); if (X.hand.length) { const c = X.hand[rand(X.hand.length)]; pull(X.hand, c); X.gy.push(c); discardMark([c]); log(`${X.name} ${you(X) ? 'discard' : 'discards'} ${c.card.name} at random.`); } }
    },
    nc_lotpAtk(P, e, t, src) { const n = ncCreatures(P).length; src.tp += n; log(`${src.card.name} gets +${n}/+0 until end of turn.`); },
    nc_lotpEnter(P, e, t, src) { foes(P).forEach(F => { const tk = tokenCopyOf(F, src.card); if (tk) goad(tk, P.i, Infinity); }); log(`${src.card.name}: each opponent creates a token copy of it, goaded for the rest of the game.`); },
    async nc_ceremonies(P, e, t, src) {
        const choice = {};
        for (const F of foes(P)) {
            if (otcHuman(F)) { const i = await askMode(F, `${src.card.name}: choose money, friends or secrets`, ['Money (each of you creates a Treasure)', 'Friends (each of you creates a 1/1 Citizen)', 'Secrets (each of you draws a card)']); choice[F.i] = ['money', 'friends', 'secrets'][i] || 'money'; }
            else choice[F.i] = F.library.length > 12 && F.hand.length <= 4 ? 'secrets' : (F.bf.filter(isCreature).length < 3 ? 'friends' : 'money');
            log(`${F.name} chooses ${choice[F.i]}.`);
        }
        for (const F of foes(P)) { const c = choice[F.i]; for (const X of [P, F]) { if (c === 'money') makeArtifactToken(X, 'treasure'); else if (c === 'friends') otcMakeTok(X, ncCitizen()); else drawCards(X, 1); } }
    },
    nc_soloist(P, e, t, src) {
        const x = ltLive(ltPre('nc_soloist')); if (!x) return;
        x.tkw.push('cantblock'); log(`${x.card.name} can't block this turn.`);
        src.ncSolo = src.ncSolo && src.ncSolo.turn === G.turn ? { turn: G.turn, n: src.ncSolo.n + 1 } : { turn: G.turn, n: 1 };
        if (src.ncSolo.n === 2) { const C = G.players[x.owner]; x.mustAttackTurn = ncNextCombatTurn(C); log(`${x.card.name} attacks during its controller's next combat phase if able.`); }
    },
    nc_indulge(P) { P.ncIndulge = G.turn; log(`Whenever a creature ${P.name} ${you(P) ? 'control' : 'controls'} attacks this turn, a tapped and attacking Citizen is created.`); },
    nc_stampede1(P) { ncCreatures(P).forEach(x => x.tkw.push('vigilance', 'trample', 'melee')); log('Each creature gains vigilance, trample and melee until end of turn.'); },
    nc_stampede2(P) { P.ncStampede = { turn: G.turn, from: G.phase }; },
    nc_crash(P) { const n = ncCreatures(P).filter(x => x.tapped).length; for (let k = 0; k < n; k++) otcMakeTok(P, otcTokCard('Rhino Warrior', 'Token Creature — Rhino Warrior', 4, 4, ['G'], ''), { tapped: true }); log(`${P.name} ${you(P) ? 'create' : 'creates'} ${n} tapped 4/4 Rhino Warrior token${n === 1 ? '' : 's'}.`); },
    nc_scepter(P, e, t, src) { ncMakeCitizens(P, src.ncHitN || 0); },
    nc_falseFloor(P) { const hit = allPerms().filter(x => isCreature(x) && !x.tapped); hit.forEach(x => leaveBattlefield(x, 'exile')); log(`${hit.length} untapped creature${hit.length === 1 ? '' : 's'} exiled.`); },
    // ===== Maestros Massacre =====
    async nc_parnesseCounter(P, e, t, src) {
        const x = G.ctxObj; const it = (x && ncTargetingItem(x, src)) || ncTargetingItem(P, src, true); if (!it || !G.stack.includes(it)) return;
        const Q = it.P; let pay;
        if (otcHuman(Q)) pay = Q.life > 4 && await askYes(Q, `${src.card.name}: pay 4 life so ${it.name} isn't countered?`, { card: src.card, yes: 'Pay 4 life', no: 'Let it be countered' });
        else pay = Q.life >= 14 || ((it.o && it.o.card && (it.o.card.cmc || 0) >= 5) && Q.life > 8);
        if (pay) { Q.life -= 4; Q.lostTurn = G.turn; log(`${Q.name} ${you(Q) ? 'pay' : 'pays'} 4 life, so ${it.name} isn't countered.`); fire('loseLife', { P: Q, n: 4 }); return; }
        G.stack.splice(G.stack.indexOf(it), 1); log(`${it.name} is countered (${src.card.name}).`); if (it.kind === 'spell') moveSpellCard(it.o, 'gy');
    },
    async nc_parnesseShare(P, e, t, src) {
        const item = G.stack.find(it => it.kind === 'spell' && it.o === G.ctxObj); if (!item) return;
        const F = ltPre('nc_parnesseShare'); if (!F || F.out) return;
        const yes = otcHuman(F) ? await askYes(F, `${src.card.name}: copy ${item.name}?`, { card: item.o.card, yes: 'Copy it', no: 'No' }) : true; if (!yes) return;
        await copySpellItem(F, item, { retarget: true, noBatch: true });
    },
    nc_soprano(P, e, t, src) { P.ncSoprano = P.ncSoprano && P.ncSoprano.turn === G.turn ? { turn: G.turn, n: P.ncSoprano.n + 1 } : { turn: G.turn, n: 1 }; log(`Instant and sorcery spells ${P.name} ${you(P) ? 'cast' : 'casts'} this turn cost {${P.ncSoprano.n}} less.`); },
    async nc_concierge(P, e, t, src) {
        const own = G.players[src.owner]; if (!own.gy.includes(src)) return;
        const yes = otcHuman(P) ? await askYes(P, `${src.card.name}: exile it with three time counters?`, { card: src.card, yes: 'Exile it', no: 'No' }) : true; if (!yes) return;
        pull(own.gy, src); resetObj(src); src.ctr.time = 3; src.suspended = true; own.exile.push(src); log(`${src.card.name} is exiled with three time counters and gains suspend.`);
        const x = ltLive(ltPre('nc_concierge')); if (x) { const H = G.players[x.owner]; leaveBattlefield(x, 'exile'); const c = H.exile.includes(x) ? x : null; if (c) { c.ctr = c.ctr || {}; c.ctr.time = 3; c.suspended = true; log(`${c.card.name} is exiled with three time counters and gains suspend.`); } }
    },
    async nc_syrix(P, e, t, src) { const s = ltPre('nc_syrix'); if (!s || !s.p || !onBf(s.p.uid)) return; const tgt = s.t && s.t.uid !== undefined ? onBf(s.t.uid) : s.t; if (!tgt) return; damage(tgt, pow(s.p), s.p); log(`${s.p.card.name} deals ${pow(s.p)} damage to ${tgt.card ? tgt.card.name : tgt.name}.`); },
    async nc_syrixCast(P, e, t, src) {
        if (!P.gy.includes(src)) return;
        const yes = otcHuman(P) ? await askYes(P, `${src.card.name}: cast it from your graveyard?`, { card: src.card, yes: 'Cast it', no: 'No' }) : (planPayment(P, costOf(P, src)) && true); if (!yes) return;
        src.ncGyCastTurn = G.turn; src.castAs = 'goCoram'; await castPaying(P, src); src.castAs = null;
    },
    nc_cloneLegion(P, e, t, src) { const X = ltPre('nc_cloneLegion'); if (!X) return; const list = X.bf.filter(isCreature); list.forEach(x => tokenCopyOf(P, x.card)); log(`${src.card.name}: ${list.length} token cop${list.length === 1 ? 'y' : 'ies'}.`); },
    async nc_forgery(P, e, t, src) {
        const c = ltPre('nc_forgery'); if (!c) return; const X = G.players.find(Y => gsT(Y.gy).includes(c)); if (!X) return;
        pull(X.gy, c); X.exile.push(c); log(`${c.card.name} is exiled from ${X.name}'s graveyard.`);
        await castCopyFree(P, c.card);
    },
    async nc_example(P, e, t, src) {
        for (const F of foes(P)) {
            const list = F.bf.filter(isCreature); if (!list.length) continue;
            let a = [], b = [];
            if (otcHuman(F)) { let rest = list.slice(); while (rest.length) { const c = await pickCard(F, rest, `${src.card.name}: choose creatures for the first pile (cancel when done; the rest form the second pile)`, { optional: true }); if (!c) break; a.push(c); rest = rest.filter(y => y !== c); } b = rest; }
            else { list.sort((x, y) => creatureValue(y) - creatureValue(x)).forEach(x => { (ncTotalValue(a) <= ncTotalValue(b) ? a : b).push(x); }); }
            const names = l => l.length ? l.map(x => x.card.name).join(', ') : 'no creatures';
            let pile;
            if (otcHuman(P)) { const i = await askMode(P, `${src.card.name}: ${F.name} sacrifices which pile?`, [`Pile 1: ${names(a)}`, `Pile 2: ${names(b)}`]); pile = i === 1 ? b : a; }
            else pile = ncTotalValue(a) >= ncTotalValue(b) ? a : b;
            log(`${F.name} sacrifices ${names(pile)}.`);
            pile.forEach(x => { if (onBf(x.uid)) { fire('sacrificed', { o: x }); dieOrLeave(x, 'gy'); } });
        }
    },
    nc_sever(P, e, t, src) { const x = ltLive(ltPre('nc_sever')); if (!x) return; const hit = allPerms().filter(y => isCreature(y) && y.card.name === x.card.name); hit.forEach(y => leaveBattlefield(y, 'exile')); log(`${src.card.name}: ${hit.length} creature${hit.length === 1 ? '' : 's'} named ${x.card.name} exiled.`); },
    nc_xander(P, e, t, src) {
        foes(P).forEach(F => { const c = F.library.pop(); if (!c) return; log(`${F.name} exiles ${c.card.name} from the top of their library.`); otcGrant(P, c, { until: G.turn }); c.ncLifeCost = true; c.anyMana = false; });
    },
    async nc_zndrsplt(P, e, t, src) {
        const order = G.players.filter(X => !X.out); const friend = {};
        for (const X of order) { if (otcHuman(P)) { const i = await askMode(P, `${src.card.name}: is ${X.name} a friend or a foe?`, ['Friend (creates a token copy of a creature they control)', 'Foe (returns a creature they control to its owner\'s hand)']); friend[X.i] = i === 0; } else friend[X.i] = X === P || (X.bf.filter(isCreature).length === 0 ? false : X.life > 0 && X.bf.filter(isCreature).length > 0 && X === P); }
        for (const X of order) {
            const list = X.bf.filter(isCreature); if (!list.length) continue;
            if (friend[X.i]) { const x = otcHuman(X) && list.length > 1 ? (await pickCard(X, list, `${src.card.name}: choose a creature to copy`, { required: true })) || list[0] : list.sort(ncMyBest)[0]; tokenCopyOf(X, x.card); }
            else { const x = otcHuman(X) && list.length > 1 ? (await pickCard(X, list, `${src.card.name}: return a creature you control to its owner's hand`, { required: true })) || list[0] : list.sort((a, b) => creatureValue(a) - creatureValue(b))[0]; log(`${x.card.name} returns to its owner's hand.`); leaveBattlefield(x, 'hand'); }
        }
    },
    nc_waste(P, e, t, src) {
        const sel = ltPre('nc_waste'); let n = 0;
        if (src.kicked) { const X = sel; if (!X) return; const cards = X.gy.splice(0); cards.forEach(c => { X.exile.push(c); if (/\bCreature\b/.test(c.card.type)) n++; }); log(`${X.name}'s graveyard is exiled.`); }
        else { const cards = (sel && sel.cards) || []; cards.forEach(c => { const X = G.players.find(Y => gsT(Y.gy).includes(c)); if (!X) return; pull(X.gy, c); X.exile.push(c); if (/\bCreature\b/.test(c.card.type)) n++; log(`${c.card.name} is exiled.`); }); }
        for (let k = 0; k < n; k++) otcMakeTok(P, otcTokCard('Rogue', 'Token Creature — Rogue', 2, 2, ['B'], ''));
    },
    async nc_swap(P, e, t, src) {
        const x = ltLive(ltPre('nc_swap')); if (!x) return; const O = G.players[x.owner];
        log(`${x.card.name} is shuffled into ${O.name}'s library.`); leaveBattlefield(x, x.token ? 'exile' : 'library'); if (!x.token) shuffle(O.library);
        const c = O.library.pop(); if (!c) return; log(`${O.name} exiles ${c.card.name} from the top of their library.`);
        if (/\bLand\b/.test(c.card.type)) { putOntoBattlefield(O, c, false); log(`${c.card.name} is put onto the battlefield.`); return; }
        O.exile.push(c);
        const yes = otcHuman(O) ? await askYes(O, `${src.card.name}: cast ${c.card.name} without paying its mana cost?`, { card: c.card, yes: 'Cast it', no: 'No' }) : true;
        if (yes) { const ok = await castFreeFrom(O, c); if (!ok) log(`${c.card.name} stays exiled.`); }
    },
    nc_bodyCount(P) { const n = P.mcDied && P.mcDied.turn === G.turn ? P.mcDied.n : 0; if (n) drawCards(P, n); log(`${P.name} ${you(P) ? 'draw' : 'draws'} ${n} card${n === 1 ? '' : 's'}.`); },
    async nc_buggy(P, e, t, src) {
        const key = typeof blcHiddenKey === 'function' ? blcHiddenKey(src) : src.uid; const c = src.hidden || P.exile.find(x => x.blcHiddenBy === key && x.faceDown); if (!c || Rx(c).kind === 'land') return;
        const yes = otcHuman(P) ? await askYes(P, `${src.card.name}: cast ${c.card.name} without paying its mana cost?`, { card: c.card, yes: 'Cast it', no: 'No' }) : true; if (!yes) return;
        const from = src.hidden === c ? 'hidden' : 'exile'; if (from === 'hidden') src.hidden = null; else { c.faceDown = false; delete c.blcHiddenBy; pull(P.exile, c); }
        c.freeCast = true; c.playUntil = G.turn; P.exile.push(c);
        try { await castSpell(P, c); } catch (er) { /* the spell could not be cast */ }
        if (P.exile.includes(c)) { pull(P.exile, c); if (from === 'hidden') src.hidden = c; else { c.faceDown = true; c.blcHiddenBy = key; P.exile.push(c); } log(`${c.card.name} could not be cast.`); return; }
        if (onBf(src.uid)) { log(`${src.card.name} returns to its owner's hand.`); leaveBattlefield(src, 'hand'); }
    },
    nc_manifest(P) { otcManifest(P, P); },
    async nc_pursuit(P, e, t, src) {
        const d = G.ctxObj; if (!d || !d.fdCard) return; const X = G.players[d.owner]; const real = d.fdCard || d.card; if (!/\b(Instant|Sorcery)\b/.test(real.type)) return;
        const c = X.gy.find(y => y === d) || null; if (!c) return; pull(X.gy, c); c.card = c.fdCard || c.card; delete c.fdCard; X.exile.push(c); otcGrant(P, c, { until: mkUntilNext(P) + 1, any: false }); log(`${c.card.name} is exiled; ${P.name} may cast it until the end of their next turn.`);
    },
    async nc_doubleVision(P, e, t, src) { const item = G.stack.find(it => it.kind === 'spell' && it.o === G.ctxObj); if (item) await copySpellItem(P, item, { retarget: true }); },
    // ===== Obscura Operation =====
    nc_facetaker(P, e, t, src) {
        const x = ltLive(ltPre('nc_facetaker')); if (!x || !onBf(src.uid) || x === src) return;
        src.copyOf = src.copyOf || src.card; src.copyTurn = G.turn; src.ncBase = { turn: G.turn, p: 1, q: 4 };
        src.card = { ...x.card, id: `${x.card.id}-copy${uidSeq}`, power: '1', toughness: '4', text: `${x.card.text || ''}\n~ can't be blocked.`.trim(), _r: undefined };
        permVer++; log(`${src.copyOf.name} becomes a copy of ${x.card.name} until end of turn, except it's 1/4 and can't be blocked.`);
    },
    async nc_robber(P, e, t, src) {
        const pool = P.exile.filter(c => c.ncExiledWith === src.uid).filter(c => /\b(Artifact|Instant|Sorcery)\b/.test(c.card.type)); if (!pool.length) return;
        const c = otcHuman(P) ? await pickCard(P, pool, `${src.card.name}: cast an artifact, instant or sorcery from among cards exiled with it for free`, { optional: true }) : pool.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0]; if (c) await castFreeFrom(P, c);
    },
    async nc_oskar(P, e, t, src) {
        const c = G.ctxObj; if (!c || !P.gy.includes(c)) return;
        const yes = otcHuman(P) ? await askYes(P, `${src.card.name}: cast ${c.card.name} from your graveyard?`, { card: c.card, yes: 'Cast it', no: 'No' }) : planPayment(P, costOf(P, c)); if (!yes) return;
        c.ncOskarTurn = G.turn; c.castAs = 'goCoram'; await castPaying(P, c); c.castAs = null;
    },
    async nc_thief(P, e, t, src) {
        const x = ltLive(ltPre('nc_thief')); if (!x || !onBf(src.uid)) return;
        const yes = otcHuman(P) ? await askYes(P, `${src.card.name}: exile ${x.card.name}?`, { card: x.card, yes: 'Exile it', no: 'No' }) : true; if (!yes) return;
        const home = G.players[x.owner], card0 = x.card; leaveBattlefield(x, 'exile');
        src.copyOf = src.copyOf || src.card; src.copyTurn = G.turn; src.card = { ...card0, id: `${card0.id}-copy${uidSeq}`, _r: undefined }; permVer++; log(`${src.copyOf.name} becomes a copy of ${card0.name} until end of turn.`);
        atEndStep(async () => { if (home.exile.includes(x)) { pull(home.exile, x); putOntoBattlefield(home, x, false); } }, `${card0.name} returns to the battlefield.`);
    },
    async nc_lich(P, e, t, src) { const X = ltPre('nc_lich'); if (!X) return; const l = X.bf.filter(isCreature); if (!l.length) return; const x = otcHuman(X) && l.length > 1 ? (await pickCard(X, l, `${src.card.name}: sacrifice a creature`, { required: true })) || l[0] : l.slice().sort((a, b) => creatureValue(a) - creatureValue(b))[0]; fire('sacrificed', { o: x }); dieOrLeave(x, 'gy'); log(`${X.name} sacrifices ${x.card.name}.`); },
    nc_marauder(P, e, t, src) { const H = (G.ncHit && G.ncHit.turn === G.turn) ? null : null; const n = P.gy.filter(c => /\bCreature\b/.test(c.card.type)).length; if (!n) return; const X = G.players.find(Y => Y !== P && !Y.out && (src.ncHitTo === Y.i)) || foes(P)[0]; X.life -= n; X.lostTurn = G.turn; fire('loseLife', { P: X, n }); log(`${X.name} loses ${n} life.`); },
    nc_inkfathom(P) { allPerms().filter(isCreature).forEach(x => { if (ncUnblocked(x)) x.ncBase = { turn: G.turn, p: 4, q: 1 }; }); permVer++; log('Each unblocked creature has base power and toughness 4/1 until end of turn.'); },
    async nc_jailbreak(P, e, t, src) {
        const c = ltPre('nc_jailbreak'); if (!c) return; const X = G.players.find(Y => gsT(Y.gy).includes(c)); if (!X) return;
        pull(X.gy, c); putOntoBattlefield(X, c, false); log(`${c.card.name} returns to the battlefield under ${X.name}'s control.`);
        const pool = gsT(P.gy).filter(y => !/\b(Instant|Sorcery)\b/.test(y.card.type) && (y.card.cmc || 0) <= (c.card.cmc || 0)); if (!pool.length) return;
        const y = otcHuman(P) ? await pickCard(P, pool, `${src.card.name}: return up to one permanent card with equal or lesser mana value from your graveyard`, { optional: true }) : pool.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0]; if (y) { pull(P.gy, y); putOntoBattlefield(P, y, false); }
    },
    nc_stolenIdentity(P, e, t, src) { const x = ltLive(ltPre('nc_stolenIdentity')); if (x) tokenCopyOf(P, x.card); },
    async nc_changePlans(P, e, t, src) {
        const list = (ltPre('nc_changePlans') || []).map(ltLive).filter(Boolean); if (!list.length) return;
        for (const x of list) await applyChoiceEffect(P, { t: 'connive', target: 'creature' }, src, { o: x });
        const out = otcHuman(P) ? await ltPickN(P, list.filter(x => onBf(x.uid)), 0, '') : [];
        if (otcHuman(P)) { for (const x of list.filter(y => onBf(y.uid))) { if (await askYes(P, `${src.card.name}: phase ${x.card.name} out?`, { card: x.card, yes: 'Phase out', no: 'No' })) phaseOut(x); } }
    },
    async nc_maskConnive(P, e, t, src) { const x = onBf(src.attachedTo); const n = src.ncHitN || 0; if (!x || !n) return; for (let k = 0; k < n; k++) await applyChoiceEffect(P, { t: 'connive', target: 'creature' }, src, { o: x }); },
    // ===== Riveteers Rampage =====
    async nc_bullies(P, e, t, src) {
        const A = G.players[G.active]; if (!A || A === P || A.out) return; const c = ltPre('nc_bullies'); if (!c || !gsT(P.gy).includes(c)) return;
        pull(P.gy, c); putOntoBattlefield(A, c, false); c.tkw.push('haste'); goad(c, P.i, mkUntilNext(P)); atEndStep(async () => { if (onBf(c.uid)) leaveBattlefield(c, 'exile'); }, `${c.card.name} is exiled.`); log(`${A.name} puts ${c.card.name} onto the battlefield under their control; it gains haste and is goaded.`);
    },
    nc_jolene(P, e, t, src) { const A = G.players[G.active]; if (A && !A.out) makeArtifactToken(A, 'treasure'); },
    nc_joleneGrow(P, e, t, src) { if (onBf(src.uid)) { putCounters(src, 5, P); log(`${src.card.name} gets five +1/+1 counters.`); } },
    nc_caldaia(P) { ncMakeCitizens(P, 2); },
    nc_mugger(P, e, t, src) { G.players.filter(X => !X.out).forEach(X => { const c = X.library.pop(); if (!c) return; log(`${c.card.name} is exiled from the top of ${X.name}'s library.`); otcGrant(P, c, { until: G.turn }); }); },
    nc_waveRats(P, e, t, src) { const X = G.players[src.owner]; if (!X.gy.includes(src)) return; pull(X.gy, src); putOntoBattlefield(X, src, false); log(`${src.card.name} returns to the battlefield.`); },
    async nc_mauler(P, e, t, src) {
        for (const X of G.players.filter(Y => !Y.out)) {
            const pool = X.bf.filter(x => isCreature(x) && !x.token); let sac = null;
            if (pool.length) { if (otcHuman(X)) { if (await askYes(X, `${src.card.name}: sacrifice a nontoken creature instead of losing 4 life?`, { card: src.card, yes: 'Sacrifice', no: 'Lose 4 life' })) sac = (await pickCard(X, pool, `${src.card.name}: sacrifice a nontoken creature`, { required: true })) || pool[0]; } else if (X.life <= 8 || creatureValue(pool.slice().sort((a, b) => creatureValue(a) - creatureValue(b))[0]) <= 3) sac = pool.slice().sort((a, b) => creatureValue(a) - creatureValue(b))[0]; }
            if (sac) { fire('sacrificed', { o: sac }); dieOrLeave(sac, 'gy'); log(`${X.name} sacrifices ${sac.card.name}.`); } else { X.life -= 4; X.lostTurn = G.turn; fire('loseLife', { P: X, n: 4 }); log(`${X.name} loses 4 life.`); }
        }
    },
    nc_gorger(P, e, t, src) {
        const D = (() => { const a = (G.attackers || []).includes(src.uid) ? ncDefOf(src) : null; return a || foes(P)[0]; })(); if (!D) return;
        const types = ['Artifact', 'Creature', 'Enchantment', 'Instant', 'Land', 'Planeswalker', 'Sorcery', 'Battle', 'Kindred', 'Tribal']; let n = 0;
        types.forEach(ty => { const c = D.gy.find(x => new RegExp(`\\b${ty}\\b`).test(x.card.type)); if (c) { pull(D.gy, c); D.exile.push(c); n++; } });
        if (n && onBf(src.uid)) { putCounters(src, n, P); log(`${src.card.name} exiles ${n} card${n === 1 ? '' : 's'} and gets ${n} +1/+1 counter${n === 1 ? '' : 's'}.`); }
    },
    async nc_responder(P, e, t, src) {
        if (!onBf(src.uid)) return; const pool = ncCreatures(P).filter(x => x !== src); if (!pool.length) return;
        let x; if (otcHuman(P)) { if (!(await askYes(P, `${src.card.name}: return another creature you control to its owner's hand?`, { card: src.card, yes: 'Yes', no: 'No' }))) return; x = pool.length > 1 ? (await pickCard(P, pool, `${src.card.name}: return which creature?`, { required: true })) || pool[0] : pool[0]; } else { x = pool.sort((a, b) => pow(b) - pow(a))[0]; if (pow(x) < 3 || !(x.token || (x.card.cmc || 0) <= 3)) return; }
        const n = Math.max(0, pow(x)); leaveBattlefield(x, 'hand'); log(`${x.card.name} returns to its owner's hand.`); if (n) putCounters(src, n, P);
    },
    nc_regent(P, e, t, src) { allPerms().filter(x => isCreature(x) && x !== src).forEach(x => { if (!has(x, 'indestructible')) dieOrLeave(x, 'gy'); }); log(`${src.card.name} destroys all other creatures.`); },
    nc_vengeance(P, e, t, src) { const d = G.ctxObj; const n = d ? Math.max(0, d.lastPow !== undefined ? d.lastPow : pow(d)) : 0; const X = ltPre('nc_vengeance'); if (!X || !n) return; damage(X, n, d || src); log(`${d ? d.card.name : 'A creature'} deals ${n} damage to ${X.name}.`); },
    nc_slime(P, e, t, src) { for (let k = 0; k < 2; k++) otcMakeTok(P, otcTokCard('Ooze', 'Token Creature — Ooze', 2, 2, ['G'], 'When ~ dies, create two 1/1 green Ooze creature tokens.')); },
    nc_aetherSnap(P) { allPerms().forEach(x => { if (x.token) leaveBattlefield(x, 'exile'); else { x.counters = 0; if (x.ctr) Object.keys(x.ctr).forEach(k => { x.ctr[k] = 0; }); } }); G.players.forEach(X => { X.poison = 0; }); log('All counters are removed from all permanents and all tokens are exiled.'); },
    async nc_racket(P, e, t, src) {
        for (const F of foes(P)) {
            const c = P.library.pop(); if (!c) break; log(`${P.name} ${you(P) ? 'reveal' : 'reveals'} ${c.card.name}.`); const mv = c.card.cmc || 0;
            const pay = mv > 0 && F.life > mv && (otcHuman(F) ? await askYes(F, `${src.card.name}: pay ${mv} life so ${c.card.name} is exiled instead of going to ${P.name}'s hand?`, { card: c.card, yes: `Pay ${mv} life`, no: 'No' }) : (F.life > mv + 8 && mv >= 3));
            if (pay) { F.life -= mv; F.lostTurn = G.turn; fire('loseLife', { P: F, n: mv }); P.exile.push(c); log(`${F.name} pays ${mv} life; ${c.card.name} is exiled.`); } else { P.hand.push(c); log(`${c.card.name} is put into ${P.name}'s hand.`); }
        }
    },
    async nc_advancement(P, e, t, src) {
        const pool = ncCreatures(P); if (!pool.length) return; let x;
        if (otcHuman(P)) { if (!(await askYes(P, `${src.card.name}: sacrifice a creature?`, { card: src.card, yes: 'Sacrifice', no: 'No' }))) return; x = (await pickCard(P, pool, `${src.card.name}: sacrifice a creature`, { required: true })) || pool[0]; } else { x = pool.sort((a, b) => creatureValue(a) - creatureValue(b))[0]; if (!x.token && creatureValue(x) > 3) return; if ((x.card.cmc || 0) < 2) return; }
        const X = Math.max(0, x.card.cmc || 0); fire('sacrificed', { o: x }); dieOrLeave(x, 'gy'); await settle();
        const top = P.library.splice(Math.max(0, P.library.length - X)).reverse(); const cr = top.filter(c => /\bCreature\b/.test(c.card.type));
        let pick = null; if (cr.length) pick = otcHuman(P) ? await pickCard(P, cr, `${src.card.name}: put a creature card onto the battlefield`, { optional: true }) : cr.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
        const rest = top.filter(c => c !== pick); shuffle(rest); rest.forEach(c => P.library.unshift(c)); if (pick) putOntoBattlefield(P, pick, false);
    },
    nc_turfWar(P, e, t, src) { const sel = ltPre('nc_turfWar') || {}; Object.keys(sel).forEach(k => { const l = ltLive(sel[k]); if (l) { addNamedCounter(l, 'contested', 1); log(`${l.card.name} gets a contested counter.`); } }); },
    async nc_turfSteal(P, e, t, src) {
        const creature = G.ctxObj; if (!creature) return; const C = G.players[creature.owner]; const H = G.players.find(X => X.bf.some(l => l.ctr && l.ctr.contested > 0) && (G.ncHit ? G.ncHit.set.has(X.i) : true) && X !== C); if (!H) return;
        const lands = H.bf.filter(l => l.ctr && l.ctr.contested > 0); if (!lands.length) return;
        const l = otcHuman(C) && lands.length > 1 ? (await pickCard(C, lands, `${src.card.name}: gain control of which land?`, { required: true })) || lands[0] : lands[0];
        pull(H.bf, l); l.realOwner = l.realOwner ?? l.owner; l.owner = C.i; l.tapped = false; C.bf.push(l); permVer++; log(`${C.name} gains control of ${l.card.name} and untaps it.`);
    },
    async nc_nextOfKin(P, e, t, src) {
        const d = G.ctxObj; if (!d) return; const mv = d.card.cmc || 0; const owner = P;
        const pool = [...owner.hand, ...owner.command].filter(c => /\bCreature\b/.test(c.card.type) && (c.card.cmc || 0) < mv); if (!pool.length) return;
        const c = otcHuman(owner) ? await pickCard(owner, pool, `${src.card.name}: put a creature card with lesser mana value onto the battlefield`, { optional: true }) : pool.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0]; if (!c) return;
        pull(owner.hand, c); pull(owner.command, c); putOntoBattlefield(owner, c, false);
        atEndStep(async () => { const host = onBf(c.uid); const Q = G.players[src.owner]; if (!host || !Q.gy.includes(src)) return; pull(Q.gy, src); putOntoBattlefield(Q, src, false); src.attachedTo = host.uid; permVer++; }, `${src.card.name} returns to the battlefield attached to ${c.card.name}.`);
    },
    async nc_leap(P, e, t, src) {
        const rev = []; let found = null; while (P.library.length) { const c = P.library.pop(); rev.push(c); if (/\bCreature\b/.test(c.card.type)) { found = c; break; } }
        const rest = rev.filter(c => c !== found); shuffle(rest); rest.forEach(c => P.library.unshift(c)); if (found) { P.hand.push(found); log(`${P.name} ${you(P) ? 'reveal' : 'reveals'} ${found.card.name} and ${you(P) ? 'put' : 'puts'} it into ${you(P) ? 'your' : 'their'} hand.`); }
    }
});
const ncUnblocked = x => (G.attackers || []).some(u => (u && u.uid !== undefined ? u.uid : u) === x.uid) && !((G.blocks && (G.blocks[x.uid] || []).length) || false);
Object.assign(CMD_SCORE, { nc_clone: () => 5, nc_cloneLegion: P => (ncCreatures(P).length >= 2 ? 6 : 2), nc_forgery: P => (foes(P).some(F => gsT(F.gy).some(c => /\b(Instant|Sorcery)\b/.test(c.card.type))) ? 5 : 0), nc_example: P => (foes(P).some(F => F.bf.filter(isCreature).length >= 2) ? 7 : 0), nc_sever: P => 6, nc_xander: () => 5, nc_zndrsplt: () => 4, nc_waste: () => 3, nc_swap: P => (foes(P).some(F => F.bf.length) ? 5 : 0), nc_bodyCount: P => (P.mcDied && P.mcDied.turn === G.turn ? P.mcDied.n * 1.5 : 0), nc_jailbreak: () => 4, nc_stolenIdentity: () => 6, nc_changePlans: () => 3, nc_aetherSnap: () => 2, nc_stampede1: () => 4, nc_stampede2: () => 0, nc_crash: P => ncCreatures(P).filter(x => x.tapped).length * 2, nc_indulge: () => 4 });
// ---- In Too Deep: the enchanted permanent is a colorless Clue artifact with "{2}, Sacrifice ~: Draw a card" and loses all other abilities ----
{
    const pm = permMatches;
    permMatches = function (o, filter, P) { if (filter === 'ncCreaturePwClue') return !!o && (isCreature(o) || isPlaneswalker(o) || /\bClue\b/.test(o.card.type)); return pm.apply(this, arguments); };
    const clueCard = c => ({ id: `${c.id}-clue`, name: c.name, fullName: c.fullName || c.name, cost: '', cmc: c.cmc || 0, type: 'Artifact \u2014 Clue', text: '{2}, Sacrifice ~: Draw a card', colors: [], ci: [], img: c.img, set: c.set, power: null, toughness: null, loyalty: null, rarity: c.rarity });
    const sb = sba;
    sba = function () {
        if (G && G.players) {
            const on = new Set(allPerms().filter(a => Rx(a).ncInTooDeep && a.attachedTo && !lostAbilities(a)).map(a => a.attachedTo));
            allPerms().forEach(x => {
                if (on.has(x.uid) && !x.ncClueOrig) { x.ncClueOrig = x.card; x.card = clueCard(x.card); x.permAnimated = undefined; permVer++; log(`${x.ncClueOrig.name} becomes a colorless Clue artifact and loses all other abilities (In Too Deep).`); }
                else if (!on.has(x.uid) && x.ncClueOrig) { x.card = x.ncClueOrig; delete x.ncClueOrig; permVer++; }
            });
        }
        return sb.apply(this, arguments);
    };
}
