// Spellslinger Duels - Doctor Who Commander deck Timey-Wimey (WHO), 2026-12-26. CMD ids start with who_. Rules pack: rules/who4.js. Test: tests/suites/who4.js.
const whoSuspended = P => P.exile.filter(c => c.suspended && c.ctr && c.ctr.time > 0);
const whoTimeCount = o => (o && o.ctr && o.ctr.time) || 0;
TRIG_FN.who_iAttack = (o, ctx) => { if (!(ctx.list || []).some(x => x.owner === o.owner)) return false; const k = `${G.turn}:${G.extraCombatOn ? 1 : 0}`; if (o.whoAttackKey === k) return false; o.whoAttackKey = k; return true; };
TRIG_FN.who_sallyLeaves = (o, ctx) => { const c = ctx.o; if (!c || c === o || c.owner !== o.owner || !/\bCreature\b/.test(c.card.type) || o.whoSallyTurn === G.turn) return false; o.whoSallyTurn = G.turn; return true; };
TRIG_FN.who_selfTimeRemoved = (o, ctx) => ctx.o === o;
TRIG_FN.who_myTimePut = (o, ctx) => !!ctx.P && ctx.P.i === o.owner && !!ctx.o && onBf(ctx.o.uid) && ctx.o.owner === o.owner;
TRIG_FN.who_donnaDmg = (o, ctx) => { const c = ctx.o; if (!c || !(c === o || (o.whoPair !== undefined && c.uid === o.whoPair))) return false; (o.whoDmgQ = o.whoDmgQ || []).push(ctx.n || 0); return true; };
const whoHasRing = X => X.bf.some(x => x.card.name === 'Wedding Ring' && /\bArtifact\b/.test(x.card.type));
TRIG_FN.who_ringDraw = (o, ctx) => !!ctx.P && ctx.P.i !== o.owner && G.active === ctx.P.i && whoHasRing(ctx.P);
TRIG_FN.who_ringGain = (o, ctx) => { if (!ctx.P || ctx.P.i === o.owner || G.active !== ctx.P.i || !whoHasRing(ctx.P)) return false; (o.whoGainQ = o.whoGainQ || []).push(ctx.n || 0); return true; };
{
    const pm = permMatches;
    permMatches = function (o, f, P) {
        if (f === 'whoOppCreature') return isCreature(o) && o.owner !== P.i;
        if (f === 'myCreature') return isCreature(o) && o.owner === P.i;
        if (f === 'nonland') return !/\bLand\b/.test(o.card.type);
        return pm.apply(this, arguments);
    };
}
CMD.who_timeTravel = async function (P, e, t, src) { await whoTimeTravel(P); };
CMD.who_timeTravel2 = async function (P, e, t, src) { await whoTimeTravel(P); await whoTimeTravel(P); };
CMD.who_timeTravel3 = async function (P, e, t, src) { for (let k = 0; k < 3; k++) await whoTimeTravel(P); };
// exile cards from the top until a nonland card; it gets time counters and suspend (The Tenth Doctor)
function whoExileUntilNonland(P, n, minCmc) {
    let hit = null; const rest = [];
    while (P.library.length) { const c = P.library.pop(); if (Rx(c).kind !== 'land' && (c.card.cmc || 0) >= (minCmc || 0)) { hit = c; break; } rest.push(c); }
    return { hit, rest };
}
CMD.who_tenth = function (P, e, t, src) {
    let hit = null;
    while (P.library.length) { const c = P.library.pop(); P.exile.push(c); if (Rx(c).kind !== 'land') { hit = c; break; } }
    if (hit) whoSuspendExile(P, hit, 3, null);
};
CMD.who_roseAttack = async function (P, e, t, src) { const n = whoSuspended(P).length + P.bf.filter(x => x !== src && whoTimeCount(x) > 0).length; if (n > 0 && onBf(src.uid)) await whoTimeChange(P, src, n); };
{
    const sb = staticBuffs;
    staticBuffs = function (o) {
        const b = sb.apply(this, arguments);
        if (!G || !o || !o.card || !isCreature(o)) return b;
        const R = Rx(o);
        if (R.whoRose && !lostAbilities(o)) { const n = whoTimeCount(o); b.p += n; b.q += n; }
        if (R.whoIdris && !lostAbilities(o) && o.whoIdrisCard) { const x = o.whoIdrisCard.card.cmc || 0; b.p += x; b.q += x; }
        if (whoOn('whoStarWhale') && G.players[o.owner].bf.some(x => x !== o && Rx(x).whoStarWhale && !lostAbilities(x)) && b.kw && !b.kw.includes('ward:2')) b.kw.push('ward:2');
        return b;
    };
    const mo = manaOf;
    manaOf = function (o) { const m = mo.apply(this, arguments); if (m && m.whoPerTime) return { ...m, n: whoTimeCount(o) }; return m; };
}
// ---- Everybody Lives! ----
CMD.who_everybodyLives = function (P, e, t, src) {
    allPerms().filter(isCreature).forEach(x => ['hexproof', 'indestructible'].forEach(k => { if (!x.tkw.includes(k)) x.tkw.push(k); }));
    G.players.forEach(X => { X.hexTurn = G.turn; }); G.whoNoLife = G.turn; G.whoNoWinLose = G.turn; permVer++;
    log('All creatures gain hexproof and indestructible; players gain hexproof; players can\'t lose life, lose the game or win the game this turn.');
};
{
    const eg = endGame;
    endGame = function (winner, reason) { if (G && G.whoNoWinLose === G.turn) { log('(Nobody can win or lose the game this turn.)'); return; } return eg.apply(this, arguments); };
    const el = eliminate;
    eliminate = function (P, reason) { if (G && G.whoNoWinLose === G.turn) return; return el.apply(this, arguments); };
}
// ---- Everything Comes to Dust (convoke is tracked per spell) ----
{
    const ts = tapSource;
    tapSource = function (P, s) { if (G && G.whoCast && s && s.convoke && s.o) (G.whoCast.whoConvoked = G.whoCast.whoConvoked || []).push(s.o); return ts.apply(this, arguments); };
    const cs = castSpell;
    castSpell = async function (P, o) { const prev = G.whoCast; if (o) { G.whoCast = o; o.whoConvoked = []; } try { return await cs.apply(this, arguments); } finally { G.whoCast = prev; } };
    const f0 = fire;
    fire = function (ev, ctx) { if (ev === 'sacrificed' && ctx && ctx.o && G && onBf(ctx.o.uid)) { try { ctx.o.whoLkiTou = tou(ctx.o); } catch (er) { } } return f0.apply(this, arguments); };
}
CMD.who_comesToDust = function (P, e, t, src) {
    const types = new Set((src.whoConvoked || []).flatMap(c => creatureTypesOf(c)));
    const hit = allPerms().filter(x => (isCreature(x) && !creatureTypesOf(x).some(ty => types.has(ty)) && !(x.card && Rx(x).kw.has('changeling') && types.size)) || /\bArtifact\b/.test(x.card.type) || /\bEnchantment\b/.test(x.card.type));
    log(`${src.card.name}: exile all creatures except those sharing a type with a creature that convoked it, all artifacts and all enchantments (${hit.length}).`);
    hit.forEach(x => leaveBattlefield(x, 'exile'));
};
// ---- Phasing out "until": The Pandorica, The Moment, Out of Time ----
function whoPhaseUntil(x, srcUid, kind) { x.whoPhaseSrc = srcUid; x.whoPhaseKind = kind; phaseOut(x); }
{
    const pia = phaseInAll;
    phaseInAll = function (P) {
        const held = (P.phased || []).filter(x => x.whoPhaseSrc !== undefined && onBf(x.whoPhaseSrc) && (x.whoPhaseKind !== 'pandorica' || onBf(x.whoPhaseSrc).tapped || true));
        const keep = (P.phased || []).filter(x => x.whoPhaseSrc !== undefined && onBf(x.whoPhaseSrc));
        P.phased = (P.phased || []).filter(x => !keep.includes(x));
        try { return pia.apply(this, arguments); } finally { P.phased = [...(P.phased || []), ...keep]; }
    };
    const sa = sba;
    sba = function () {
        try {
            if (G && !G.over) G.players.forEach(P => (P.phased || []).slice().forEach(x => {
                if (x.whoPhaseSrc === undefined) return; const s = onBf(x.whoPhaseSrc);
                const release = !s || (x.whoPhaseKind === 'pandorica' && !s.tapped);
                if (release) { const Y = G.players[x.owner]; (P.phased || []).splice(P.phased.indexOf(x), 1); delete x.phasedOut; delete x.whoPhaseSrc; delete x.whoPhaseKind; Y.bf.push(x); permVer++; log(`${x.card.name} phases in.`); }
            }));
        } catch (er) { }
        return sa.apply(this, arguments);
    };
}
CMD.who_pandorica = function (P, e, t, src) { const x = t && t.o; if (!x || x === src || !onBf(x.uid)) return; x.tapped = false; whoPhaseUntil(x, src.uid, 'pandorica'); };
CMD.who_momentPhase = function (P, e, t, src) { const x = t && t.o; if (!x || !onBf(x.uid)) return; x.tapped = false; whoPhaseUntil(x, src.uid, 'moment'); };
CMD.who_momentDestroy = function (P, e, t, src) { const n = whoTimeCount(src); allPerms().filter(x => !/\bLand\b/.test(x.card.type) && (x.card.cmc || 0) <= n).forEach(x => destroy(x, src.card.name)); if (onBf(src.uid)) { fire('sacrificed', { o: src }); dieOrLeave(src, 'gy'); } };
CMD.who_outOfTime = async function (P, e, t, src) {
    const cs = allPerms().filter(isCreature); cs.forEach(x => { x.tapped = false; });
    cs.forEach(x => whoPhaseUntil(x, src.uid, 'outOfTime'));
    if (cs.length) await whoTimeChange(P, src, cs.length);
};
// ---- The Wedding of River Song ----
CMD.who_wedding = async function (P, e, t, src) {
    drawCards(P, 2);
    const doIt = async X => {
        const pool = X.hand.filter(c => Rx(c).kind !== 'land'); if (!pool.length) return;
        let c = null;
        if (whoHuman(X)) { if (await askYes(X, `${src.card.name}: exile a nonland card from your hand with time counters equal to its mana value?`, { card: src.card })) c = await pickCard(X, pool, `${src.card.name}: exile a nonland card from your hand`, { required: true }) || pool[0]; }
        else c = pool.slice().sort((a, b) => (a.card.cmc || 0) - (b.card.cmc || 0))[0]; // cheap cards come back soonest
        if (c && (whoHuman(X) || (c.card.cmc || 0) <= 4)) whoSuspendExile(X, c, Math.max(1, c.card.cmc || 0), X.hand);
    };
    await doIt(P);
    const fs = foes(P); const F = fs.length > 1 && whoHuman(P) ? fs[await askMode(P, `${src.card.name}: target opponent`, fs.map(f => f.name), { card: src.card })] : fs.slice().sort((a, b) => b.hand.length - a.hand.length)[0];
    if (F) await doIt(F);
};
// ---- Adipose Offspring, The Girl in the Fireplace, Nanogene Conversion, The Eleventh Hour ----
CMD.who_adipose = function (P, e, t, src) {
    const sac = src.p3Sac; let n = 1;
    if (src.altCast && sac) n = Math.max(0, sac.whoLkiTou !== undefined ? sac.whoLkiTou : 1);
    for (let k = 0; k < n; k++) otcMakeTok(P, otcTokCard('Alien', 'Creature \u2014 Alien', 2, 2, ['W'], ''));
};
CMD.who_girl1 = function (P, e, t, src) { otcMakeTok(P, otcTokCard('Human Noble', 'Creature \u2014 Human Noble', 1, 1, ['W'], 'Vanishing 3\nPrevent all damage that would be dealt to this creature.')); };
CMD.who_girl3 = function (P, e, t, src) { P.whoGirlTurn = G.turn; log(`Whenever a creature ${P.name} controls deals combat damage to a player this turn, ${P.name} time travels.`); };
{
    const f0 = fire;
    fire = function (ev, ctx) {
        if (G && ev === 'hitPlayer' && ctx && ctx.src && ctx.hit && ctx.hit.length) { const P = G.players[ctx.src.owner]; if (P && P.whoGirlTurn === G.turn && ctx.hit.some(H => H.i !== P.i)) (G.trigQ = G.trigQ || []).push({ P, o: ctx.src, effects: [cmd('who_timeTravel')] }); }
        if (G && (ev === 'timeAdded' || ev === 'timeRemoved') && ctx && ctx.o && ctx.o.suspended && Rx(ctx.o).whoDinoSpace && ev === 'timeRemoved' && G.players[ctx.o.owner].exile.includes(ctx.o)) (G.trigQ = G.trigQ || []).push({ P: G.players[ctx.o.owner], o: ctx.o, effects: [cmd('who_dino')] });
        return f0.apply(this, arguments);
    };
}
CMD.who_dino = function (P, e, t, src) { otcMakeTok(P, otcTokCard('Dinosaur', 'Creature \u2014 Dinosaur', 2, 2, ['R', 'W'], 'Flying, haste')); };
CMD.who_nanogene = function (P, e, t, src) {
    const m = t && t.o; if (!m || !onBf(m.uid)) return;
    allPerms().filter(x => x !== m && isCreature(x)).forEach(x => { becomeCopyEOT(x, m, {}); x.card = { ...x.card, type: String(x.card.type || '').replace(/\bLegendary\s+/, '') }; });
    permVer++; log(`Each other creature becomes a copy of ${m.card.name} until end of turn, except it isn't legendary.`);
};
CMD.who_eleventh2 = function (P, e, t, src) { makeArtifactToken(P, 'food'); otcMakeTok(P, otcTokCard('Human', 'Creature \u2014 Human', 1, 1, ['W'], 'Doctor spells you cast cost {1} less to cast.')); };
CMD.who_eleventh3 = function (P, e, t, src) { const x = t && t.o; if (!x || !onBf(x.uid)) return; tokenCopyOf(P, { ...x.card, name: 'Prisoner Zero', fullName: 'Prisoner Zero', type: `Legendary ${String(x.card.type || '').replace(/\bLegendary\s+/, '').split(' \u2014 ')[0]} \u2014 Alien` }); };
// ---- Donna Noble: soulbond ----
async function whoPair(P, a, b) { G.whoPairOn = true; a.whoPair = b.uid; b.whoPair = a.uid; log(`${a.card.name} and ${b.card.name} are paired.`); }
{
    const f0 = fire;
    fire = function (ev, ctx) {
        if (G && ev === 'enters' && ctx && ctx.o && whoOn('whoSoulbond') && isCreature(ctx.o) && G.players[ctx.o.owner]) {
            const P = G.players[ctx.o.owner], e0 = ctx.o;
            const sb = P.bf.filter(x => x !== e0 && isCreature(x) && Rx(x).whoSoulbond && !lostAbilities(x) && x.whoPair === undefined);
            const e0sb = Rx(e0).whoSoulbond && !lostAbilities(e0);
            if (e0.whoPair === undefined && (sb.length || e0sb)) (G.trigQ = G.trigQ || []).push({ P, o: e0, effects: [cmd('who_soulbondPick', { who: e0.uid })] });
        }
        return f0.apply(this, arguments);
    };
    const dm = damage;
    damage = function (target, n, src) { const before = target && target.card && target.dmg !== undefined && whoOn('whoSoulbond') ? target.dmg : null; const r = dm.apply(this, arguments); if (target && target.card && before !== null && onBf(target.uid) && target.dmg > before) fire('whoDmged', { o: target, n: target.dmg - before }); return r; };
    const sa = sba;
    sba = function () { try { if (G && !G.over && G.whoPairOn) allPerms().forEach(x => { if (x.whoPair === undefined) return; const y = onBf(x.whoPair); if (!y || y.whoPair !== x.uid || !isCreature(x) || !isCreature(y) || y.owner !== x.owner) { if (y && y.whoPair === x.uid) delete y.whoPair; delete x.whoPair; } }); } catch (er) { } return sa.apply(this, arguments); };
}
CMD.who_soulbondPick = async function (P, e, t, src) {
    const a = onBf(e.who); if (!a || a.whoPair !== undefined) return;
    let pool;
    if (Rx(a).whoSoulbond) pool = P.bf.filter(x => x !== a && isCreature(x) && x.whoPair === undefined);
    else pool = P.bf.filter(x => x !== a && isCreature(x) && Rx(x).whoSoulbond && x.whoPair === undefined);
    if (!pool.length) return;
    let b = null;
    if (whoHuman(P)) { if (await askYes(P, `Soulbond: pair ${a.card.name} with another unpaired creature?`, { card: a.card })) b = await pickCard(P, pool, `${a.card.name}: pair it with`, { required: true }) || pool[0]; }
    else b = pool.slice().sort((x, y) => creatureValue(y) - creatureValue(x))[0];
    if (b) await whoPair(P, a, b);
};
CMD.who_donna = function (P, e, t, src) { const n = (src.whoDmgQ || []).shift() || 0; const fs = foes(P); if (!n || !fs.length) return; const F = fs.slice().sort((a, b) => a.life - b.life)[0]; damage(F, n, src); };
CMD.who_amy = async function (P, e, t, src) {
    const pool = whoSuspended(P); if (!pool.length) return; const dmg = Math.max(0, pow(src));
    const c = whoHuman(P) ? await pickCard(P, pool, `${src.card.name}: choose a suspended card you own`, { required: true }) || pool[0] : pool.slice().sort((a, b) => whoTimeCount(a) - whoTimeCount(b))[0];
    await whoTimeChange(P, c, -dmg);
};
CMD.who_ecstatic = function (P, e, t, src) {
    for (let k = 0; k < 3; k++) { const c = P.library.pop(); if (!c) break; c.playUntil = G.turn; P.exile.push(c); if (Rx(c).suspend) { c.ctr = c.ctr || {}; c.ctr.time = 4; c.suspended = true; fire('timeAdded', { P, o: c, n: 4 }); } }
    log(`${P.name} exiles the top three cards of their library and may play them this turn.`);
};
CMD.who_coward = async function (P, e, t, src) { const x = t && t.o; if (!x || !onBf(x.uid)) return; x.whoNoBlockTurn = G.turn; x.tempSub = { turn: G.turn, sub: 'Coward' }; permVer++; await whoTimeTravel(P); };
CMD.who_parting1 = function (P, e, t, src) {
    for (let k = 0; k < 5; k++) { const c = P.library.pop(); if (!c) break; P.exile.push(c); if (Rx(c).kind !== 'land') whoSuspendExile(P, c, Math.max(0, c.card.cmc || 0), null); }
};
CMD.who_parting3 = async function (P, e, t, src) {
    for (const F of foes(P)) { const pool = F.bf.filter(x => /\bArtifact\b/.test(x.card.type)); if (!pool.length) continue; const a = whoHuman(P) ? await pickCard(P, pool, `${src.card.name}: destroy up to one target artifact ${F.name} controls`, {}) : pool.sort((x, y) => permValue(y) - permValue(x))[0]; if (a) destroy(a, src.card.name); }
};
CMD.who_rory = function (P, e, t, src) {
    if (src.castFromExile) return;
    const it = G.stack.find(x => x.kind === 'spell' && x.o === src); if (!it) return;
    G.stack.splice(G.stack.indexOf(it), 1); whoSuspendExile(P, src, 3, null); whoInvestigate(P, 1);
};
// ---- The War Doctor ----
{
    const pho = phaseOut;
    phaseOut = function (o) { const r = pho.apply(this, arguments); try { if (G && o) fire('whoPhasedOut', { o }); } catch (er) { } return r; };
    const sa = sba;
    sba = function () {
        try {
            if (G && !G.over && G.phase !== 'setup' && whoOn('whoWarDoc')) {
                const seen = G.whoExSeen = G.whoExSeen || new Set(); let fresh = 0;
                G.players.forEach(X => X.exile.forEach(c => { if (!seen.has(c.uid)) { seen.add(c.uid); fresh++; } }));
                if (fresh && G.whoExInit) allPerms().filter(x => Rx(x).whoWarDoc && !lostAbilities(x)).forEach(wd => { (G.trigQ = G.trigQ || []).push({ P: G.players[wd.owner], o: wd, effects: [cmd('who_warDocCounter')] }); });
                G.whoExInit = true;
            } else if (G && G.whoExSeen) { G.whoExSeen = null; G.whoExInit = false; }
        } catch (er) { }
        return sa.apply(this, arguments);
    };
    const f0 = fire;
    fire = function (ev, ctx) { if (G && ev === 'whoPhasedOut' && ctx && ctx.o) allPerms().filter(x => x !== ctx.o && Rx(x).whoWarDoc && !lostAbilities(x)).forEach(wd => { if (wd.whoPhaseTurn !== G.turn + ':' + ctx.o.uid) { wd.whoPhaseTurn = G.turn + ':' + ctx.o.uid; (G.trigQ = G.trigQ || []).push({ P: G.players[wd.owner], o: wd, effects: [cmd('who_warDocCounter')] }); } }); return f0.apply(this, arguments); };
    const dl = dieOrLeave;
    dieOrLeave = function (o, zone) { if (G && o && zone === 'gy' && o.whoExileIfDies === G.turn && !o.token) { log(`${o.card.name} is exiled instead.`); return dl.call(this, o, 'exile'); } return dl.apply(this, arguments); };
}
CMD.who_warDocCounter = async function (P, e, t, src) { if (onBf(src.uid)) await whoTimeChange(P, src, 1); };
PRE_CMD.who_warDocAttack = async (P, src) => { const pool = [...G.players.filter(X => !X.out).map(X => ({ p: X })), ...allPerms().filter(isCreature).map(o => ({ o }))]; const i = await askMode(P, `${src.card.name}: damage to any target`, pool.map(x => x.p ? x.p.name : x.o.card.name), { card: src.card }); return pool[i]; };
AI_PRE.who_warDocAttack = (P, src) => { const n = whoTimeCount(src); const c = foes(P).flatMap(F => F.bf.filter(x => isCreature(x) && tou(x) <= n)).sort((a, b) => creatureValue(b) - creatureValue(a))[0]; return c ? { o: c } : { p: foes(P).sort((a, b) => a.life - b.life)[0] }; };
CMD.who_warDocAttack = function (P, e, t, src) { const x = ltPre('who_warDocAttack'); const n = whoTimeCount(src); if (!x || !n) return; if (x.p) damage(x.p, n, src); else if (onBf(x.o.uid)) { x.o.whoExileIfDies = G.turn; damage(x.o, n, src); } };
CMD.who_regenRestored = async function (P, e, t, src) {
    if (!onBf(src.uid)) return;
    await resolveEffects(P, [{ t: 'scry', n: 1 }], null, src); gainLifeFor(P, 1);
    if (whoTimeCount(src) === 0) { leaveBattlefield(src, 'exile'); G.extra = G.extra || Z(); G.extra[P.i]++; log(`${P.name} will take an extra turn after this one.`); }
};
// ---- Idris ----
PRE_CMD.who_idrisEnter = async (P, src) => { const pool = P.bf.filter(x => x !== src && /\bArtifact\b/.test(x.card.type)); return pool.length ? await pickCard(P, pool, `${src.card.name}: exile another artifact you control`, { required: true }) : null; };
AI_PRE.who_idrisEnter = (P, src) => P.bf.filter(x => x !== src && /\bArtifact\b/.test(x.card.type) && !x.token).sort((a, b) => permValue(b) - permValue(a))[0] || null;
CMD.who_idrisEnter = function (P, e, t, src) {
    const a = ltPre('who_idrisEnter'); if (!a || !onBf(a.uid) || !onBf(src.uid)) return;
    leaveBattlefield(a, 'exile'); if (!P.exile.includes(a)) return; a.exiledBy = src.uid; src.whoIdrisCard = a; src.whoView = 'idris'; permVer++; log(`${a.card.name} is exiled until ${src.card.name} leaves the battlefield.`);
};
{
    const wv = whoView;
    whoView = function (o, r) {
        if (o.whoView === 'idris') {
            if (!o.whoIdrisCard) return r;
            const x = o.whoIdrisCard; if (!o._whoI || o._whoI.base !== r || o._whoI.x !== x) { const xr = x.card._r || rulesFor(x.card); o._whoI = { base: r, x, r: { ...r, trig: [...(r.trig || []), ...(xr.trig || [])], acts: [...(r.acts || []), ...(xr.acts || [])], mana: xr.mana || r.mana } }; }
            return o._whoI.r;
        }
        return wv.apply(this, arguments);
    };
    const sa = sba;
    sba = function () { try { if (G && !G.over && whoOn('whoIdris')) allPerms().forEach(o => { if (o.whoIdrisCard && (!G.players.some(X => X.exile.includes(o.whoIdrisCard)) || o.whoIdrisCard.exiledBy !== o.uid)) { delete o.whoIdrisCard; if (o.whoView === 'idris') delete o.whoView; permVer++; } }); } catch (er) { } return sa.apply(this, arguments); };
    // when Idris leaves, the exiled card comes back
    const lb = leaveBattlefield;
    leaveBattlefield = function (o, zone) { const c = o && o.whoIdrisCard; const r = lb.apply(this, arguments); if (c && !onBf(o.uid)) { const X = G.players.find(Y => Y.exile.includes(c)); if (X && c.exiledBy === o.uid) { pull(X.exile, c); delete c.exiledBy; resetObj(c); G.players[c.realOwner !== undefined ? c.realOwner : c.owner].bf.push(c); permVer++; fire('enters', { o: c }); log(`${c.card.name} returns to the battlefield.`); } } return r; };
}
const Rx0 = (o, r) => r;
// ---- The Face of Boe ----
CMD.who_faceOfBoe = async function (P, e, t, src) {
    const pool = P.hand.filter(c => Rx(c).suspend); if (!pool.length) return;
    const c = whoHuman(P) ? await pickCard(P, pool, `${src.card.name}: cast a spell with suspend, paying its suspend cost`, {}) : pool.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
    if (!c) return; c.whoAltCost = Rx(c).suspend.cost;
    try { await castSpell(P, c); } finally { delete c.whoAltCost; }
};
{
    const co = costOf;
    costOf = function (P, o) { if (o && o.whoAltCost) return { ...o.whoAltCost }; if (o && o.whoFreeCost) return { generic: 0, W: 0, U: 0, B: 0, R: 0, G: 0, C: 0, x: false, odd: false }; return co.apply(this, arguments); };
    const cs = castSpell;
    castSpell = async function (P, o) {
        if (o && !o.whoFreeCost) {
            const af = P.bf.find(x => Rx(x).whoAsForetold && !lostAbilities(x));
            if (af && P.whoAsForetoldTurn !== G.turn && (o.card.cmc || 0) <= whoTimeCount(af) && (o.card.cmc || 0) > 0 && !o.whoAltCost) {
                const yes = whoHuman(P) ? await askYes(P, `${af.card.name}: pay {0} rather than ${costSymbols(Rx(o).cost || {})} for ${o.card.name}?`, { card: af.card }) : (o.card.cmc || 0) >= 2;
                if (yes) { o.whoFreeCost = true; P.whoAsForetoldTurn = G.turn; log(`${P.name} pays {0} rather than the mana cost (${af.card.name}).`); }
            }
        }
        try { return await cs.apply(this, arguments); } finally { if (o && o.whoFreeCost && !G.stack.some(it => it.o === o)) delete o.whoFreeCost; }
    };
}
// ---- Run for Your Life ----
PRE_CMD.who_runForYourLife = async (P, src) => whoPickMany(P, allPerms().filter(isCreature), 2, `${src.card.name}: one or two target creatures`);
AI_PRE.who_runForYourLife = (P, src) => P.bf.filter(x => isCreature(x) && !x.tapped).sort((a, b) => pow(b) - pow(a)).slice(0, 2);
CMD.who_runForYourLife = function (P, e, t, src) { (ltPre('who_runForYourLife') || []).filter(x => onBf(x.uid)).slice(0, 2).forEach(x => { if (!x.tkw.includes('haste')) x.tkw.push('haste'); x.whoHasteOnly = G.turn; x.sick = false; }); permVer++; log('They gain haste and can only be blocked by creatures with haste this turn.'); };
{
    const cb = canBlock;
    canBlock = function (b, a) { if (a && G && a.whoHasteOnly === G.turn && !has(b, 'haste')) return false; return cb.apply(this, arguments); };
}
// ---- The Day of the Doctor ----
CMD.who_dayDoctor = function (P, e, t, src) {
    const rest = []; let hit = null;
    while (P.library.length) { const c = P.library.pop(); P.exile.push(c); if (/\bLegendary\b/.test(c.card.type)) { hit = c; break; } rest.push(c); }
    rest.forEach(c => pull(P.exile, c)); shuffle(rest); P.library.unshift(...rest);
    if (hit) { hit.whoDayOf = src.uid; hit.playUntil = 1e9; log(`${P.name} exiles ${hit.card.name} (they may play it for as long as ${src.card.name} remains on the battlefield).`); }
};
{
    const cn = canCastNow;
    canCastNow = function (P, o) { if (o && o.whoDayOf !== undefined && !onBf(o.whoDayOf)) return false; return cn.apply(this, arguments); };
    const el = extraLandZones;
    extraLandZones = function (P) { const out = el.apply(this, arguments); P.exile.forEach(c => { if (c.whoDayOf !== undefined && onBf(c.whoDayOf) && Rx(c).kind === 'land' && !out.includes(c)) out.push(c); }); return out; };
}
PRE_CMD.who_dayDoctor4 = async (P, src) => whoPickMany(P, allPerms().filter(x => isCreature(x) && hasType(x, 'Doctor')), 3, `${src.card.name}: choose up to three Doctors`);
AI_PRE.who_dayDoctor4 = (P, src) => allPerms().filter(x => isCreature(x) && hasType(x, 'Doctor') && x.owner === P.i).sort((a, b) => creatureValue(b) - creatureValue(a)).slice(0, 3);
CMD.who_dayDoctor4 = async function (P, e, t, src) {
    const keep = (ltPre('who_dayDoctor4') || AI_PRE.who_dayDoctor4(P, src)).slice(0, 3);
    const others = allPerms().filter(x => isCreature(x) && !keep.includes(x));
    const gain = others.reduce((s, x) => s + (x.owner === P.i ? -creatureValue(x) : creatureValue(x)), 0);
    const yes = whoHuman(P) ? await askYes(P, `${src.card.name}: exile all other creatures? It deals 13 damage to you.`, { card: src.card }) : (gain > 8 && P.life > 20);
    if (!yes) return; others.forEach(x => leaveBattlefield(x, 'exile')); log(`${src.card.name} exiles ${others.length} creatures and deals 13 damage to ${P.name}.`); damage(P, 13, src);
};
// ---- Kate Stewart, Sibylline Soothsayer, Sally, Soldier ----
CMD.who_soldier = function (P, e, t, src) { otcMakeTok(P, otcTokCard('Soldier', 'Creature \u2014 Soldier', 1, 1, ['W'], '')); };
CMD.who_kateAttack = async function (P, e, t, src) {
    const x = P.bf.reduce((a, o) => a + whoTimeCount(o), 0); const plan = planPayment(P, parseCost('{8}')); if (!plan || !x) return;
    if (whoHuman(P) ? !(await askYes(P, `${src.card.name}: pay {8} to give attacking creatures +${x}/+${x}?`, { card: src.card })) : (G.attackers || []).length < 2) return;
    plan.forEach(s => tapSource(P, s)); (G.attackers || []).map(onBf).filter(Boolean).forEach(a => { a.tp += x; a.tq += x; }); permVer++; log(`Attacking creatures get +${x}/+${x} until end of turn.`);
};
CMD.who_sibylline = function (P, e, t, src) { const { hit, rest } = whoExileUntilNonland(P, 0, 3); if (hit) { P.exile.push(hit); whoSuspendExile(P, hit, 3, null); } shuffle(rest); P.library.unshift(...rest); log(`${P.name} reveals ${rest.length + (hit ? 1 : 0)} cards.`); };
// ---- Wedding Ring ----
CMD.who_weddingRing = function (P, e, t, src) {
    if (!src.wasCast && !src.castFromHand && !src.castFromExile && !(G.stack && src.wasCastFlag)) { if (!src.wasCast) return; }
    const fs = foes(P); if (!fs.length) return; const F = fs.slice().sort((a, b) => b.life - a.life)[0]; tokenCopyOf(F, src.card);
};
CMD.who_ringGain = function (P, e, t, src) { const n = (src.whoGainQ || []).shift() || 0; if (n > 0) gainLifeFor(P, n); };
CMD.who_refrain = function (P, e, t, src) { src.suspendAfter = 3; };
// ---- Judoon Enforcers: no more than one creature can attack you each combat ----
{
    const da = declareAttackers;
    declareAttackers = async function () {
        try {
            if (G && G.attackers && G.attackers.length > 1) {
                const by = {}; G.attackers.map(onBf).filter(Boolean).forEach(a => { const D = atkDef(a); if (D && D.bf.some(x => Rx(x).whoJudoon && !lostAbilities(x))) (by[D.i] = by[D.i] || []).push(a); });
                Object.values(by).forEach(list => { if (list.length > 1) { list.sort((a, b) => pow(b) - pow(a)); list.slice(1).forEach(a => { G.attackers = G.attackers.filter(u => u !== a.uid); a.tapped = false; log(`${a.card.name} can't attack: no more than one creature can attack ${atkDef(list[0]).name} each combat.`); }); } });
            }
        } catch (er) { }
        return da.apply(this, arguments);
    };
}
// ---- Clockspinning ----
PRE_CMD.who_clockspinning = async (P, src) => { const pool = [...allPerms().filter(x => ecKindsOf(x).length), ...G.players.flatMap(X => whoSuspended(X))]; return pool.length ? await pickCard(P, pool, `${src.card.name}: target permanent or suspended card`, { required: true }) : null; };
AI_PRE.who_clockspinning = (P, src) => { const mine = [...P.bf.filter(x => ecKindsOf(x).length), ...whoSuspended(P)].sort((a, b) => whoTimeCount(b) - whoTimeCount(a))[0]; return mine || null; };
CMD.who_clockspinning = async function (P, e, t, src) {
    const x = ltPre('who_clockspinning'); if (!x) return;
    const kinds = ecKindsOf(x).concat(x.suspended && !ecKindsOf(x).includes('time') && whoTimeCount(x) ? ['time'] : []); if (!kinds.length) return;
    const kind = kinds.length > 1 && whoHuman(P) ? kinds[await askMode(P, `${src.card.name}: choose a counter`, kinds, { card: src.card })] : kinds[0];
    const add = whoHuman(P) ? (await askMode(P, `${src.card.name}: ${kind} counter on ${x.card.name}`, ['Remove one', 'Put another'], { card: src.card })) === 1 : (x.owner === P.i ? kind !== 'stun' && kind !== '-1/-1' && kind !== 'time' || (kind === 'time' && !x.suspended) : kind === 'stun' || kind === '-1/-1');
    if (kind === 'time') await whoTimeChange(P, x, add ? 1 : -1); else if (add) ecAddKind(x, kind, 1, P); else { if (kind === '+1/+1') x.counters = Math.max(0, x.counters - 1); else if (kind === '-1/-1') x.counters = Math.min(0, x.counters + 1); else if (x.ctr && x.ctr[kind] > 0) x.ctr[kind]--; permVer++; }
};
Object.assign(CMD_SCORE, { who_everybodyLives: () => 0, who_comesToDust: P => { const mine = P.bf.filter(isCreature).length, th = foes(P).reduce((a, F) => a + F.bf.filter(isCreature).length, 0); return th > mine + 2 ? 7 : 0; }, who_wedding: () => 6, who_nanogene: () => 5, who_runForYourLife: P => P.bf.filter(isCreature).length ? 4 : 0, who_ecstatic: () => 6, who_coward: () => 4, who_clockspinning: () => 3, who_refrain: () => 5 });

CMD.who_vanish = async function (P, e, t, src) { if (!onBf(src.uid) || whoTimeCount(src) <= 0) return; await whoTimeChange(P, src, -1); if (whoTimeCount(src) === 0 && onBf(src.uid)) { log(`${src.card.name} is sacrificed (the last time counter was removed).`); fire('sacrificed', { o: src }); dieOrLeave(src, 'gy'); } };
