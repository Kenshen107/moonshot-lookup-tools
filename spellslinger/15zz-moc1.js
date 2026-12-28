// Spellslinger Duels - March of the Machine Commander decks (MOC), 2026-12-23. CMD ids start with mc_. Rules pack: rules/moc1.js. Test: tests/suites/moc1.js.
// Uses helpers from 15zz-pip1..4.js, 15zz-lcc1.js and 15zz-otc1.js.
const mcCreatureCard = c => /\bCreature\b/.test(c.card.type);
const mcModified = o => isCreature(o) && (o.counters !== 0 || Object.values(o.ctr || {}).some(v => v > 0) || attachmentsOf(o.uid).some(a => /\bAura\b|\bEquipment\b/.test(a.card.type)) || !!o.mcMerged);
const mcCtrCount = o => (o.counters || 0) > 0;
const mcDrawn = P => (P.mcDrawn && P.mcDrawn.turn === G.turn ? P.mcDrawn.n : 0);
const mcKnightTok = n => otcTokCard('Knight', 'Token Creature — Knight', 2, 2, ['W'], 'Vigilance');
const mcUntapTreasure = P => { const t = makeArtifactToken(P, 'treasure'); t.tapped = true; return t; };
Object.assign(TRIG_FN, {
    mc_myCounterNontokenDies: (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && !ctx.o.token && isCreature(ctx.o) && (ctx.o.counters || 0) > 0,
    mc_counterOnOther: (o, ctx) => !!ctx.o && ctx.o !== o && ctx.o.owner === o.owner && isCreature(ctx.o) && ctx.n > 0,
    mc_otherCreatureEnters: (o, ctx) => !!ctx.o && ctx.o !== o && ctx.o.owner === o.owner && isCreature(ctx.o),
    mc_anyEnd: (o, ctx) => true,
    mc_myNontokenKnightDies: (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && !ctx.o.token && hasType(ctx.o, 'Knight'),
    mc_iDraw: (o, ctx) => !!ctx.P && ctx.P.i === o.owner,
    mc_myKnightAttacks: (o, ctx) => (ctx.list || []).some(x => x.owner === o.owner && hasType(x, 'Knight')),
    mc_castKnight: (o, ctx) => !!ctx.o && ctx.P.i === o.owner && hasType(ctx.o, 'Knight'),
    mc_blackRose: (o, ctx) => !!ctx.P && ctx.P.i !== o.owner && G.mcMonarchStart === o.owner,
    mc_castConvoke: (o, ctx) => !!ctx.o && ctx.P.i === o.owner && ctx.o !== o && hasConvoke(ctx.o),
    selfTapped: (o, ctx) => ctx.o === o,
    mc_myTokenEnters: (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && ctx.o.token && isCreature(ctx.o),
    mc_castPhyrexianArtCreature: (o, ctx) => !!ctx.o && ctx.P.i === o.owner && (hasType(ctx.o, 'Phyrexian') && /\bCreature\b/.test(ctx.o.card.type) || (/\bArtifact\b/.test(ctx.o.card.type) && /\bCreature\b/.test(ctx.o.card.type))),
    mc_myPhyrexianDied: (o, ctx) => !!G.players[o.owner].mcPhyDied && G.players[o.owner].mcPhyDied === G.turn,
    mc_castHistoric: (o, ctx) => !!ctx.o && ctx.P.i === o.owner && (/\bArtifact\b/.test(ctx.o.card.type) || /\bLegendary\b/.test(ctx.o.card.type) || /\bSaga\b/.test(ctx.o.card.type)),
    mc_selfOrNontokenPhyrexian: (o, ctx) => !!ctx.o && (ctx.o === o || (ctx.o.owner === o.owner && !ctx.o.token && hasType(ctx.o, 'Phyrexian') && isCreature(ctx.o))),
    mc_phyrexiansAttack: (o, ctx) => (ctx.list || []).some(x => x.owner === o.owner && hasType(x, 'Phyrexian')),
    mc_hostHits: (o, ctx) => !!ctx.src && ctx.src.uid === o.attachedTo,
    mc_oppLandEnters: (o, ctx) => !!ctx.o && ctx.o.owner !== o.owner && /\bLand\b/.test(ctx.o.card.type),
    mc_firstSpellMyTurn: (o, ctx) => ctx.P.i === o.owner && G.active === o.owner && mcCastN(ctx.P) === 1,
    mc_firstSpellOfTurnAnyone: (o, ctx) => mcCastN(ctx.P) === 1,
    mc_oppArtifactToGy: (o, ctx) => !!ctx.o && ctx.o.owner !== o.owner && /\bArtifact\b/.test(ctx.o.card.type),
    mc_revolt: (o, ctx) => G.active === o.owner && G.players[o.owner].mcLeftTurn === G.turn,
    selfMutates: (o, ctx) => ctx.o === o
});
const mcCastN = P => (P.mcCast && P.mcCast.turn === G.turn ? P.mcCast.n : 0);
// -------- bookkeeping through fire(): draws, casts, deaths, becoming tapped, monarch --------
{
    const f = fire;
    fire = function (ev, ctx) {
        if (ev === 'enters' && ctx && ctx.o && ctx.o.mcMerging) { ctx.o.mcMerging = false; return; }
        if (ev === 'cast' && ctx && ctx.P) { ctx.P.mcCast = ctx.P.mcCast && ctx.P.mcCast.turn === G.turn ? ctx.P.mcCast : { turn: G.turn, n: 0 }; ctx.P.mcCast.n++; }
        if (ev === 'draw' && ctx && ctx.P) { ctx.P.mcDrawn = ctx.P.mcDrawn && ctx.P.mcDrawn.turn === G.turn ? ctx.P.mcDrawn : { turn: G.turn, n: 0 }; ctx.P.mcDrawn.n++; }
        if (ev === 'dies' && ctx && ctx.o && isCreature(ctx.o)) { const X = G.players[ctx.o.owner]; X.mcDied = X.mcDied && X.mcDied.turn === G.turn ? X.mcDied : { turn: G.turn, n: 0 }; X.mcDied.n++; if (hasType(ctx.o, 'Phyrexian')) X.mcPhyDied = G.turn; }
        const r = f.apply(this, arguments);
        if (ev === 'cast' && ctx && ctx.P && ctx.P.mcNextConvoke === G.turn) ctx.P.mcNextConvoke = 0;
        return r;
    };
    const sb = sba;
    sba = function () {
        const r = sb.apply(this, arguments);
        if (G && G.players) {
            permsBy('mcTap', x => !!Rx(x).mcBecomesTapped).forEach(o => { if (o.tapped && o.mcWasTapped === false) fire('becameTapped', { o }); o.mcWasTapped = !!o.tapped; });
            if (G.mcMonarchSeen !== G.monarch) { const prev = G.mcMonarchSeen; G.mcMonarchSeen = G.monarch; if (G.monarch !== null && G.monarch !== undefined && prev !== undefined) fire('becameMonarch', { P: G.players[G.monarch], prev }); }
        }
        return r;
    };
    const bt = beginTurn;
    beginTurn = async function () { if (G) G.mcMonarchStart = G.monarch; return bt.apply(this, arguments); };
    const lb = leaveBattlefield;
    leaveBattlefield = function (o, dest) { if (G && o && o.owner !== undefined && G.players[o.owner]) G.players[o.owner].mcLeftTurn = G.turn; return lb.apply(this, arguments); };
    const dl = dieOrLeave;
    dieOrLeave = function (o, dest) {
        if (G && o && o.owner !== undefined && G.players[o.owner]) G.players[o.owner].mcLeftTurn = G.turn;
        const comp = o && o.mcComp ? o.mcComp.slice() : null, wasTok = o && o.token;
        const r = dl.apply(this, arguments);
        if (comp) { comp.forEach(c => { const X = G.players[c.owner]; if (!X.gy.includes(c) && !X.exile.includes(c)) X.gy.push(c); }); o.mcComp = null; }
        return r;
    };
    const hc = hasConvoke;
    hasConvoke = function (o) { if (G && o && o.owner !== undefined && G.players[o.owner] && G.players[o.owner].mcNextConvoke === G.turn) return true; return hc.apply(this, arguments); };
    const ro = resetObj;
    resetObj = function (o) { if (o && o.mcOrig) { o.card = o.mcOrig; o.mcOrig = null; o.mcMerged = false; } return ro.apply(this, arguments); };
}
// A creature that backed up gains the triggered abilities that follow Backup until end of turn (Mirror-Style Master, Conclave Sledge-Captain)
function mcView(o, r) { const g = o.mcGrant; const base = r.msProps ? msView(o, r) : r; if (!g || !G || g.turn !== G.turn) return base; if (!o._mcR || o._mcR.base !== base) o._mcR = { base, r: { ...base, trig: [...(base.trig || []), ...g.trig] } }; return o._mcR.r; }
// -------- static effects --------
{
    const sbf = staticBuffs;
    staticBuffs = function (o) {
        const b = sbf.apply(this, arguments);
        if (!G || !o || !o.card || !isCreature(o)) return b;
        const R = Rx(o), mine = (flag) => permsBy('mc_' + flag, x => !!Rx(x)[flag] && !lostAbilities(x));
        if (R.mcSentinels && !lostAbilities(o)) { const n = G.players[o.owner].bf.filter(x => x !== o && isCreature(x) && mcCtrCount(x)).length; b.p += n; b.q += n; }
        if (mcCtrCount(o)) {
            if (mine('mcLifelink').some(x => x.owner === o.owner)) b.kw.push('lifelink');
            if (mine('mcFlying').some(x => x.owner === o.owner)) b.kw.push('flying');
        }
        return b;
    };
    const co = costOf;
    costOf = function (P, o) {
        const c = co.apply(this, arguments);
        if (!G || !o || !o.card) return c;
        if (o.castAs === 'mutate' && Rx(o).mcMutate) return { ...Rx(o).mcMutate };
        if (o.castAs === 'goCoram' && Rx(o).mcScreech && P.gy.includes(o)) return parseCost('{0}');
        if (typeof c.generic === 'number') {
            const k = P.bf.filter(x => isCreature(x) && mcCtrCount(x)).length;
            if (k && Rx(o).mcHamzaSelf) c.generic = Math.max(0, c.generic - k);
            if (k && Rx(o).kind === 'creature' && permsBy('mc_mcHamza', x => !!Rx(x).mcHamza && !lostAbilities(x)).some(x => x.owner === P.i)) c.generic = Math.max(0, c.generic - k);
            if (o._tgt && o._tgt.o && o._tgt.o.owner !== P.i && Rx(o._tgt.o).mcElenora && !lostAbilities(o._tgt.o)) c.generic += 2;
        }
        return c;
    };
    const dm = damage;
    damage = function (target, n, src) {
        if (G && n > 0) {
            if (src && src.card && isCreature(src) && (src.counters || 0) > 0 && permsBy('mc_mcUncivil', x => !!Rx(x).mcUncivil && !lostAbilities(x)).some(x => x.owner === src.owner)) n *= 2;
            if (src && src.mcNoDmgTurn === G.turn) return;
            if (G.mcChant && G.mcChant.turn === G.turn && src && src.card && isCreature(src)) { gainLifeFor(G.players[G.mcChant.P], n); log(`${src.card.name}'s damage is prevented (Chant of Vitu-Ghazi).`); return; }
            const sh = target && (target.card ? target.mcPrevent : target.mcPrevent);
            if (sh && sh.turn === G.turn && sh.n > 0) { const k = Math.min(sh.n, n); sh.n -= k; n -= k; log(`${k} damage is prevented.`); if (n <= 0) return; }
        }
        return dm.apply(this, arguments);
    };
    const cao = castAsOk;
    castAsOk = function (P, o, mode) {
        if (mode === 'mutate') return !!o && Rx(o).mcMutate && P.hand.includes(o) && P.bf.some(x => isCreature(x) && !hasType(x, 'Human') && x.owner === P.i && (x.realOwner === undefined || x.realOwner === P.i));
        if (mode === 'goCoram' && o && P.gy.includes(o)) {
            if (Rx(o).mcHaakonSelf) return true;
            if (Rx(o).mcScreech && P.bf.filter(x => isCreature(x) && !x.tapped && (x.card.colors || []).includes('W')).length >= 3) return true;
            if (hasType(o, 'Knight') && Rx(o).kind !== 'land' && permsBy('mc_mcHaakon', x => !!Rx(x).mcHaakon && !lostAbilities(x)).some(x => x.owner === P.i)) return true;
        }
        return cao.apply(this, arguments);
    };
    const cs = castSpell;
    castSpell = async function (P, o, target) {
        if (o && o.card && o.castAs === 'goCoram' && Rx(o).mcScreech && P.gy.includes(o)) {
            const pool = P.bf.filter(x => isCreature(x) && !x.tapped && (x.card.colors || []).includes('W')); if (pool.length < 3) return false;
            const pick = otcHuman(P) && pool.length > 3 ? await chooseSacN(P, pool, 3, `${o.card.name} (tap)`) : pool.slice(0, 3); pick.forEach(x => { x.tapped = true; fire('tapped', { o: x }); });
            return cs.apply(this, arguments);
        }
        if (o && o.card && o.castAs === 'mutate' && Rx(o).mcMutate) {
            const pool = P.bf.filter(x => isCreature(x) && !hasType(x, 'Human') && x.owner === P.i && (x.realOwner === undefined || x.realOwner === P.i)); if (!pool.length) return false;
            const T = otcHuman(P) && pool.length > 1 ? await pickCard(P, pool, `${o.card.name}: mutate onto which non-Human creature you own?`, { required: true }) : pool.sort((a, b) => creatureValue(b) - creatureValue(a))[0]; if (!T) return false;
            o.mcMutTarget = T.uid; o.mcOver = otcHuman(P) ? await askYes(P, `${o.card.name}: put it on top of ${T.card.name}?`, { card: o.card, yes: 'On top', no: 'Underneath' }) : true;
        }
        return cs.apply(this, arguments);
    };
}
// Mutate (rule 702.140): the creature spell merges with a non-Human creature its caster owns, on top or underneath (the target is chosen as it is cast)
function mcMergeSpell(P, o) {
    const T = onBf(o.mcMutTarget); o.mcMutTarget = undefined;
    if (!T || !isCreature(T) || hasType(T, 'Human') || T.owner !== P.i || T === o) return false;
    pull(P.bf, o); permVer++;
    T.mcOrig = T.mcOrig || T.card; T.mcMerged = true;
    const top = o.mcOver ? o.card : T.card, bottom = o.mcOver ? T.card : o.card;
    const nc = { ...top, id: `${top.id}-mut${uidSeq++}`, text: `${top.text || ''}\n${bottom.text || ''}`.trim() }; delete nc._r;
    (T.mcComp = T.mcComp || []).push(o); o.mcMerging = true;
    T.card = nc; permVer++; log(`${o.card.name} mutates ${o.mcOver ? 'on top of' : 'under'} ${T.mcOrig.name}.`); fire('mutates', { o: T });
    return true;
}
// -------- planar die, helper picks --------
function mcPlanarRoll(P) { const ich = P.bf.some(x => Rx(x).mcIchor && !lostAbilities(x)); const n = ich ? 2 : 1; const rolls = []; for (let i = 0; i < n; i++) rolls.push(['blank', 'blank', 'blank', 'blank', 'chaos', 'planeswalk'][rand(6)]); const kept = rolls[0]; log(`${P.name} rolls the planar die${ich ? ' (plus one, ignoring one)' : ''}: ${kept}.`); fire('planarRoll', { P, result: kept }); return kept; }
const mcOppDraw = P => foes(P)[0];
Object.assign(PRE_CMD, {
    async mc_alharu(P, src) { const out = []; let pool = allPerms().filter(x => isCreature(x) && x !== src && slLegal(P, x)); for (let k = 0; k < 2 && pool.length; k++) { const c = await pickCard(P, pool, `${src.card.name}: +1/+1 counter on up to two other target creatures (${k + 1} of 2; skip to stop)`, { optional: true }); if (!c) break; out.push(c.uid); pool = pool.filter(x => x !== c); } return out; },
    async mc_sidarReturn(P, src) { const pool = gsT(P.gy).filter(c => mcCreatureCard(c) && /\bKnight\b/.test(c.card.type)); return pool.length ? (await pickCard(P, pool, `${src.card.name}: return target Knight creature card`, { required: true })) : null; },
    async mc_moira(P, src) { const pool = gsT(P.gy).filter(c => !/\bLand\b/.test(c.card.type) && !/\bInstant\b|\bSorcery\b/.test(c.card.type)); return pool.length ? (await pickCard(P, pool, `${src.card.name}: return target nonland permanent card`, { required: true })) : null; },
    async mc_vanisher(P, src) { const pool = allPerms().filter(x => !/\bLand\b/.test(x.card.type) && !x.token && slLegal(P, x)); return pool.length ? (await pickCard(P, pool, `${src.card.name}: exile up to one target nonland, nontoken permanent`, { optional: true }) || null) : null; },
    async mc_angelSalvation(P, src) { const out = []; let left = 5; let pool = [...G.players.filter(x => !x.out).map(x => ({ p: x })), ...allPerms().filter(x => isCreature(x) || isPlaneswalker(x)).map(x => ({ o: x }))]; while (left > 0 && pool.length) { const labels = pool.map(c => c.p ? c.p.name : c.o.card.name); const i = await askMode(P, `${src.card.name}: choose a target to protect (${left} damage left to divide)`, labels); const c = pool[i]; const n = await askNumber(P, `How much damage to prevent for ${labels[i]}?`, 1, left, left, { card: src.card, ok: 'Prevent' }); out.push({ p: c.p ? c.p.i : undefined, u: c.o ? c.o.uid : undefined, n }); left -= n; pool = pool.filter(x => x !== c); } return out; },
    async mc_cutShort(P, src) { const pool = allPerms().filter(x => (isCreature(x) && x.tapped) || (isPlaneswalker(x) && x.loyaltyTurn === G.turn)); return pool.length ? (await pickCard(P, pool, `${src.card.name}: destroy target planeswalker activated this turn or tapped creature`, { required: true })) : null; },
    async mc_vector(P, src) { const cr = []; let pool = allPerms().filter(x => isCreature(x) && slLegal(P, x)); for (let k = 0; k < 10 && pool.length; k++) { const c = await pickCard(P, pool, `${src.card.name}: +1/+1 counter on any number of target creatures (skip to stop)`, { optional: true }); if (!c) break; cr.push(c.uid); pool = pool.filter(x => x !== c); } const ar = []; pool = allPerms().filter(x => /\bArtifact\b/.test(x.card.type) && slLegal(P, x)); for (let k = 0; k < 10 && pool.length; k++) { const c = await pickCard(P, pool, `${src.card.name}: charge counter on any number of target artifacts (skip to stop)`, { optional: true }); if (!c) break; ar.push(c.uid); pool = pool.filter(x => x !== c); } return { cr, ar }; },
    async mc_harvester(P, src) { const tot = (G.attackers || []).map(u => onBf(u)).filter(x => x && x.owner === P.i && hasType(x, 'Phyrexian')).reduce((a, x) => a + pow(x), 0); const pool = gsT(P.gy).filter(c => /\bArtifact\b/.test(c.card.type) && (c.card.cmc || 0) <= tot); return pool.length ? (await pickCard(P, pool, `${src.card.name}: return target artifact card with mana value ${tot} or less`, { required: true })) : null; },
    async mc_schemaThief(P, src) { return null; },
    async mc_featherReturn(P, src) { const pool = P.gy.filter(c => /\bPhoenix\b/.test(c.card.type)); return pool.length ? (await pickCard(P, pool, `${src.card.name}: return target Phoenix card`, { required: true })) : null; },
    async mc_sidar(P, src) { return null; }
});
Object.assign(AI_PRE, {
    mc_alharu: (P, src) => P.bf.filter(x => isCreature(x) && x !== src).sort((a, b) => creatureValue(b) - creatureValue(a)).slice(0, 2).map(x => x.uid),
    mc_sidarReturn: (P, src) => gsT(P.gy).filter(c => mcCreatureCard(c) && /\bKnight\b/.test(c.card.type)).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] || null,
    mc_moira: (P, src) => gsT(P.gy).filter(c => !/\bLand\b/.test(c.card.type) && !/\bInstant\b|\bSorcery\b/.test(c.card.type)).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] || null,
    mc_vanisher: (P, src) => allPerms().filter(x => !/\bLand\b/.test(x.card.type) && !x.token && x.owner !== P.i).sort((a, b) => permValue(b) - permValue(a))[0] || null,
    mc_angelSalvation: (P, src) => [{ u: src.uid, n: 5 }],
    mc_cutShort: (P, src) => allPerms().filter(x => x.owner !== P.i && ((isCreature(x) && x.tapped) || (isPlaneswalker(x) && x.loyaltyTurn === G.turn))).sort((a, b) => permValue(b) - permValue(a))[0] || null,
    mc_vector: (P, src) => ({ cr: P.bf.filter(isCreature).map(x => x.uid), ar: P.bf.filter(x => /\bArtifact\b/.test(x.card.type) && !x.token).map(x => x.uid) }),
    mc_harvester: (P, src) => { const tot = (G.attackers || []).map(u => onBf(u)).filter(x => x && x.owner === P.i && hasType(x, 'Phyrexian')).reduce((a, x) => a + pow(x), 0); return gsT(P.gy).filter(c => /\bArtifact\b/.test(c.card.type) && (c.card.cmc || 0) <= tot).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] || null; },
    mc_featherReturn: (P, src) => P.gy.filter(c => /\bPhoenix\b/.test(c.card.type))[0] || null
});
const mcOnBfOr = (v) => v ? onBf(v.uid !== undefined ? v.uid : v) : null;
Object.assign(CMD, {
    mc_planar(P) { mcPlanarRoll(P); },
    mc_mirrorStyle(P, e, t, src) { const list = (G.attackers || []).map(u => onBf(u)).filter(x => x && x.owner === P.i && isCreature(x) && mcModified(x) && !x.token); const made = list.map(x => { const tk = tokenCopyOf(P, x.card, { tapped: true }); G.attackers.push(tk.uid); if (x.atkTo !== undefined) tk.atkTo = x.atkTo; tk.mcExileEoc = G.turn; return tk; }); if (made.length) log(`${src.card.name} copies ${made.length} attacking modified creature${made.length === 1 ? '' : 's'}.`); },
    async mc_woodwurm(P, e, t, src) {
        const x = pow(src), top = []; for (let i = 0; i < x && P.library.length; i++) top.push(P.library.pop()); if (!top.length) return;
        const pool = top.filter(c => !/\bInstant\b|\bSorcery\b/.test(c.card.type) && (c.card.cmc || 0) <= x); let pick = null;
        if (pool.length) pick = otcHuman(P) ? await pickCard(P, pool, `${src.card.name}: put a permanent card with mana value ${x} or less onto the battlefield`, { optional: true }) : pool.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
        P.library.unshift(...shuffle(top.filter(c => c !== pick))); if (pick) putOntoBattlefield(P, pick, false);
    },
    mc_dromokaPrevent(P, e, t, src) { const it = t && t.item; if (it && it.o) { it.o.mcNoDmgTurn = G.turn; log(`All damage ${it.name} would deal is prevented this turn.`); } },
    async mc_dromokaSac(P, e, t, src) { const X = t && t.p ? t.p : foes(P)[0]; if (!X) return; const f = otcHuman(X) ? await chooseSac(X, src, 'enchantment') : sacFodder(X, src, 'enchantment'); if (f) { fire('sacrificed', { o: f }); dieOrLeave(f, 'gy'); } },
    mc_ionStorm(P, e, t, src) { const T = t && (t.o || t.p); if (T) damage(T, 2, src); },
    mc_alharu(P, e, t, src) { const sel = slPre('mc_alharu'); (sel && sel.v ? sel.v : []).map(u => onBf(u)).filter(Boolean).forEach(c => putCounters(c, 1, src)); },
    mc_spirit(P) { otcMakeTok(P, otcTokCard('Spirit', 'Token Creature — Spirit', 1, 1, ['W'], 'Flying')); },
    mc_scalelord(P, e, t, src) { if (onBf(src.uid)) putCounters(src, 1, src); },
    mc_juniper(P, e, t, src) { const x = G.ctxObj; if (x && onBf(x.uid)) putCounters(x, 1, src); if (onBf(src.uid)) putCounters(src, 1, src); },
    mc_sidarReturn(P, e, t, src) { const sel = slPre('mc_sidarReturn'); const c = sel && sel.v ? sel.v : null; if (!c || !gsT(P.gy).includes(c)) return; pull(P.gy, c); putOntoBattlefield(P, c, false); },
    async mc_elendaAttack(P, e, t, src) { const x = otcHuman(P) ? await askNumber(P, `${src.card.name}: pay {X}{W}{U}{B} to draw X cards`, 0, 20, 1, { card: src.card, ok: 'Pay' }) : 1; if (x === null || x < 0) return; const plan = planPayment(P, parseCost(`{${x}}{W}{U}{B}`)); if (!plan) return; plan.forEach(s => tapSource(P, s)); drawCards(P, x); },
    async mc_elendaEnd(P, e, t, src) { const n = mcDrawn(P); if (!n || P.life <= 4) return; if (otcHuman(P) && !(await askYes(P, `${src.card.name}: pay 4 life for ${n} Vampire Knight token${n === 1 ? '' : 's'}?`, { card: src.card, yes: 'Pay 4 life', no: 'No' }))) return; otcNoLife(P, 4); for (let i = 0; i < n; i++) otcMakeTok(P, otcTokCard('Vampire Knight', 'Token Creature — Vampire Knight', 1, 1, ['B'], 'Lifelink')); },
    mc_lancer(P, e, t, src) { foes(P).forEach(F => otcNoLife(F, 1)); drawCards(P, 1); },
    mc_waveKnight(P, e, t, src) { P.bf.filter(x => x !== src && isCreature(x) && (hasType(x, 'Merfolk') || hasType(x, 'Knight'))).forEach(x => putCounters(x, 1, src)); },
    async mc_mantle(P, e, t, src) {
        const h = onBf(src.attachedTo); if (!h) return; const top = []; for (let i = 0; i < 6 && P.library.length; i++) top.push(P.library.pop());
        const types = (h.card.type.split(' — ')[1] || '').split(' ').filter(Boolean); const opts = top.filter(c => types.some(w => new RegExp(`\\b${w}\\b`).test(c.card.type))); let pick = null;
        if (opts.length) pick = otcHuman(P) ? await pickCard(P, opts, `${src.card.name}: reveal a card that shares a creature type with ${h.card.name}`, { optional: true }) : opts.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
        if (pick) { P.hand.push(pick); log(`${P.name} reveals ${pick.card.name} and puts it into their hand.`); } P.library.unshift(...shuffle(top.filter(c => c !== pick)));
    },
    async mc_contender(P, e, t, src) {
        if (!P.bf.some(x => x !== src && hasType(x, 'Knight'))) return; const top = []; for (let i = 0; i < 5 && P.library.length; i++) top.push(P.library.pop());
        const opts = top.filter(c => /\bKnight\b|\bAura\b|\bEquipment\b/.test(c.card.type) || (/\bLegendary\b/.test(c.card.type) && /\bArtifact\b/.test(c.card.type))); let pick = null;
        if (opts.length) pick = otcHuman(P) ? await pickCard(P, opts, `${src.card.name}: reveal a Knight, Aura, Equipment, or legendary artifact card`, { optional: true }) : opts.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
        if (pick) { P.hand.push(pick); log(`${P.name} reveals ${pick.card.name} and puts it into their hand.`); } P.library.unshift(...shuffle(top.filter(c => c !== pick)));
    },
    mc_aryel(P, e, t, src) { const T = t && t.o; const x = src.mcAryelX || 0; if (T && onBf(T.uid) && pow(T) <= x) destroy(T, src.card.name); },
    mc_knightsCharge(P) { const n = (G.attackers || []).map(u => onBf(u)).filter(x => x && x.owner === P.i && hasType(x, 'Knight')).length; for (let i = 0; i < n; i++) { foes(P).forEach(F => otcNoLife(F, 1)); gainLifeFor(P, 1); } },
    mc_knightsReturn(P) { P.gy.filter(c => mcCreatureCard(c) && /\bKnight\b/.test(c.card.type)).forEach(c => { pull(P.gy, c); putOntoBattlefield(P, c, false); }); },
    mc_bearer(P, e, t, src) { const n = P.mcDied && P.mcDied.turn === G.turn ? P.mcDied.n : 0; if (n) drawCards(P, n); },
    mc_sword(P, e, t, src) { const h = onBf(src.attachedTo); const tk = otcMakeTok(P, mcKnightTok()); G.attackers = G.attackers || []; G.attackers.push(tk.uid); tk.tapped = false; if (h && h.atkTo !== undefined) tk.atkTo = h.atkTo; },
    mc_squadron(P, e, t, src) { const n = foes(P).length; for (let i = 0; i < n; i++) { const tk = otcMakeTok(P, mcKnightTok()); } },
    mc_valiant(P) { P.bf.filter(x => isCreature(x) && hasType(x, 'Knight')).forEach(x => { x.tkw = x.tkw || []; x.tkw.push('double strike'); }); },
    mc_human(P) { otcMakeTok(P, otcTokCard('Human', 'Token Creature — Human', 1, 1, ['W'], '')); },
    mc_lastBreath(P) { otcMakeTok(P, otcTokCard('Spirit', 'Token Creature — Spirit', 1, 1, ['W', 'B'], 'Flying')); },
    mc_blackRoseDrain(P, e, t, src) { const X = G.ctxRaw && G.ctxRaw.P; const L = X && X !== P ? X : foes(P)[0]; if (L) otcNoLife(L, 2); gainLifeFor(P, 2); },
    mc_kasla(P, e, t, src) { applyEffect(P, { t: 'scry', n: 2 }, null, src); drawCards(P, 1); },
    mc_traft(P, e, t, src) { src.mcTapN = src.mcTapN && src.mcTapN.turn === G.turn ? src.mcTapN : { turn: G.turn, n: 0 }; const n = ++src.mcTapN.n; if (n === 1) otcMakeTok(P, otcTokCard('Human', 'Token Creature — Human', 1, 1, ['R'], '')); else if (n === 2) otcMakeTok(P, otcTokCard('Spirit', 'Token Creature — Spirit', 1, 1, ['U'], 'Flying')); else if (n === 3) otcMakeTok(P, otcTokCard('Angel', 'Token Creature — Angel', 4, 4, ['W'], 'Flying')); },
    mc_untapSelf(P, e, t, src) { if (onBf(src.uid)) src.tapped = false; },
    mc_nextConvoke(P) { P.mcNextConvoke = G.turn; log('The next spell you cast this turn has convoke.'); },
    mc_awakener(P, e, t, src) { const x = src.xVal || 0; for (let i = 0; i < x; i++) otcMakeTok(P, otcTokCard('Elemental', 'Token Creature — Elemental', 1, 1, ['R'], 'Whenever ~ becomes tapped, it deals 1 damage to target player.')); },
    mc_ping(P, e, t, src) { const X = t && t.p; if (X) damage(X, 1, src); },
    mc_vanisher(P, e, t, src) { const sel = slPre('mc_vanisher'); const T = sel && sel.v ? onBf(sel.v.uid || sel.v) : null; if (!T || T.token) return; const home = T.owner; const card = T.card; leaveBattlefield(T, 'exile'); G.endQ = G.endQ || []; const back = () => { const H = G.players.find(X => X.exile.includes(T)); if (H) { pull(H.exile, T); putOntoBattlefield(G.players[home], T, false); log(`${T.card.name} returns to the battlefield.`); } }; (G.mcEndBack = G.mcEndBack || []).push({ turn: G.turn, fn: back }); },
    mc_angelSalvation(P, e, t, src) { const sel = slPre('mc_angelSalvation'); (sel && sel.v ? sel.v : [{ u: src.uid, n: 5 }]).forEach(v => { const T = v.p !== undefined ? G.players[v.p] : onBf(v.u); if (T) T.mcPrevent = { turn: G.turn, n: v.n }; }); log('Damage is prevented.'); },
    mc_loxodon(P, e, t, src) { (src.convokers || []).forEach(c => { if (onBf(c.uid)) putCounters(c, 1, src); }); },
    mc_chant(P, e, t, src) { G.mcChant = { turn: G.turn, P: P.i }; log('All damage dealt by creatures is prevented this turn.'); },
    async mc_cleansing(P, e, t, src) { const T = t && t.o; if (!T || !onBf(T.uid)) return; const O = G.players[T.realOwner ?? T.owner]; const second = otcHuman(O) ? await askYes(O, `${T.card.name}: put it second from the top of your library? (No = on the bottom)`, { card: T.card, yes: 'Second from the top', no: 'On the bottom' }) : false; leaveBattlefield(T, 'library'); if (!T.token && !O.command.includes(T)) { pull(O.library, T); if (second) O.library.splice(Math.max(0, O.library.length - 1), 0, T); else O.library.unshift(T); } },
    mc_shatter6(P, e, t, src) { const T = t && t.o; if (T && onBf(T.uid)) damage(T, 6, src); },
    mc_shatterArt(P, e, t, src) { const T = t && t.o; if (T && onBf(T.uid)) destroy(T, src.card.name); },
    mc_cutShort(P, e, t, src) { const sel = slPre('mc_cutShort'); const T = sel && sel.v ? onBf(sel.v.uid || sel.v) : null; if (T && ((isCreature(T) && T.tapped) || isPlaneswalker(T))) destroy(T, src.card.name); },
    mc_stormsculptor(P) { foes(P).forEach(F => damage(F, 1, G.ctxObj || F)); },
    // ---- Growing Threat ----
    mc_brimazIncubate(P, e, t, src) { const x = G.ctxObj ? (G.ctxObj.card.cmc || 0) : 0; CMD.ag1_incubate(P, { n: x }, null, src); },
    async mc_proliferate(P, e, t, src) { await ecProliferate(P, src); },
    mc_moira(P, e, t, src) { const sel = slPre('mc_moira'); const c = sel && sel.v ? sel.v : null; if (!c || !gsT(P.gy).includes(c)) return; pull(P.gy, c); putOntoBattlefield(P, c, false); c.tkw = c.tkw || []; c.tkw.push('haste'); c.sick = false; c.mcExileEnd = G.turn; c.mcExileInstead = true; (G.mcEndBack = G.mcEndBack || []).push({ turn: G.turn, fn: () => { if (onBf(c.uid)) { leaveBattlefield(c, 'exile'); log(`${c.card.name} is exiled.`); } } }); },
    mc_blightTitan(P, e, t, src) { doMill(P, 2); const x = P.gy.filter(mcCreatureCard).length; CMD.ag1_incubate(P, { n: x }, null, src); },
    mc_splicer(P, e, t, src) { const n = foes(P).length; for (let i = 0; i < n; i++) otcMakeTok(P, otcTokCard('Phyrexian Golem', 'Token Artifact Creature — Phyrexian Golem', 3, 3, [], '')); },
    mc_excise(P, e, t, src) { const T = t && t.o; if (!T || !onBf(T.uid)) return; const O = G.players[T.owner]; const x = T.card.cmc || 0; leaveBattlefield(T, 'exile'); CMD.ag1_incubate(O, { n: x }, null, src); },
    mc_vector(P, e, t, src) { const sel = slPre('mc_vector'); const v = sel && sel.v ? sel.v : { cr: [], ar: [] }; v.cr.map(u => onBf(u)).filter(Boolean).forEach(c => putCounters(c, 1, src)); v.ar.map(u => onBf(u)).filter(Boolean).forEach(a => { a.ctr.charge = (a.ctr.charge || 0) + 1; }); },
    async mc_schemer(P, e, t, src) { G.players.filter(X => !X.out).forEach(X => doMill(X, 2)); const pool = G.players.flatMap(X => X.gy.filter(mcCreatureCard)); if (!pool.length) return; const c = await otcPick(P, pool, `${src.card.name}: put a creature card from a graveyard onto the battlefield under your control`, { required: true }); if (!c) return; const H = G.players.find(X => X.gy.includes(c)); pull(H.gy, c); putOntoBattlefield(P, c, false); c.addedTypes = c.addedTypes || []; if (!c.addedTypes.includes('Artifact')) c.addedTypes.push('Artifact'); c.card = { ...c.card, id: `${c.card.id}-art${uidSeq++}`, type: c.card.type.replace(/^((?:Legendary )?)/, '$1Artifact ') }; delete c.card._r; permVer++; },
    mc_harvester(P, e, t, src) { const sel = slPre('mc_harvester'); const c = sel && sel.v ? sel.v : null; if (!c || !gsT(P.gy).includes(c)) return; const tot = (G.attackers || []).map(u => onBf(u)).filter(x => x && x.owner === P.i && hasType(x, 'Phyrexian')).reduce((a, x) => a + pow(x), 0); if ((c.card.cmc || 0) > tot) return; pull(P.gy, c); putOntoBattlefield(P, c, false); },
    mc_scripturesI(P, e, t, src) { const pool = P.bf.filter(isCreature); if (!pool.length) return; const c = otcHuman(P) ? null : pool.sort((a, b) => creatureValue(a) - creatureValue(b))[0]; const go = (x) => { if (!x) return; putCounters(x, 1, src); x.addedTypes = x.addedTypes || []; if (!x.addedTypes.includes('Artifact')) x.addedTypes.push('Artifact'); x.card = { ...x.card, id: `${x.card.id}-art${uidSeq++}`, type: /\bArtifact\b/.test(x.card.type) ? x.card.type : x.card.type.replace(/^((?:Legendary )?)/, '$1Artifact ') }; delete x.card._r; permVer++; }; if (c) go(c); else return pickCard(P, allPerms().filter(isCreature), `${src.card.name}: put a +1/+1 counter on up to one target creature`, { optional: true }).then(go); },
    mc_scripturesIII(P) { foes(P).forEach(F => { F.gy.splice(0).forEach(c => F.exile.push(c)); }); log('All opponents\' graveyards are exiled.'); },
    mc_scytheclaw(P, e, t, src) { const h = onBf(src.attachedTo); const X = (h && h.hitTurn && h.hitTurn.players && G.players[h.hitTurn.players[h.hitTurn.players.length - 1]]) || foes(P)[0]; if (X) otcNoLife(X, Math.ceil(X.life / 2)); },
    async mc_keskit(P, e, t, src) { const top = []; for (let i = 0; i < 3 && P.library.length; i++) top.push(P.library.pop()); if (!top.length) return; let gyC = top.slice().sort((a, b) => (a.card.cmc || 0) - (b.card.cmc || 0))[0]; if (otcHuman(P) && top.length === 3) gyC = await pickCard(P, top, `${src.card.name}: put one into your graveyard (the other two go to your hand)`, { required: true }) || gyC; top.forEach(c => { if (c === gyC && top.length === 3) P.gy.push(c); else P.hand.push(c); }); },
    async mc_shatteredAngel(P, e, t, src) { if (otcHuman(P) && !(await askYes(P, `${src.card.name}: gain 3 life?`, { card: src.card, yes: 'Gain 3', no: 'No' }))) return; gainLifeFor(P, 3); },
    // ---- Tinker Time ----
    mc_gimbal(P, e, t, src) { const names = new Set(P.bf.filter(x => x.token && /\bArtifact\b/.test(x.card.type)).map(x => x.card.name)); const tk = otcMakeTok(P, otcTokCard('Gremlin', 'Token Artifact Creature — Gremlin', 0, 0, ['R'], '')); names.add('Gremlin'); const n = new Set(P.bf.filter(x => x.token && /\bArtifact\b/.test(x.card.type)).map(x => x.card.name)).size; if (n > 0) putCounters(tk, n, src); },
    async mc_rashmi(P, e, t, src) {
        const F = foes(P).slice().sort((a, b) => b.library.length - a.library.length)[0]; if (!F || !F.library.length) { makeArtifactToken(P, 'treasure'); return; }
        const c = F.library.pop(); F.exile.push(c); log(`${P.name} exiles ${c.card.name} from ${F.name}'s library.`); makeArtifactToken(P, 'treasure');
        const arts = P.bf.filter(x => /\bArtifact\b/.test(x.card.type)).length; let cast = false;
        if (Rx(c).kind !== 'land' && (c.card.cmc || 0) < arts) { const yes = otcHuman(P) ? await askYes(P, `${src.card.name}: cast ${c.card.name} without paying its mana cost?`, { card: c.card, yes: 'Cast free', no: 'No' }) : true; if (yes) { cast = !!(await castFreeFrom(P, c)); } }
        if (!cast && !F.exile.includes(c)) return; if (!cast) { pull(F.exile, c); P.exile.push(c); c.realOwner = F.i; c.owner = P.i; c.playUntil = G.turn; }
    },
    mc_schemaThief(P, e, t, src) { const D = (src.hitTurn && src.hitTurn.players && G.players[src.hitTurn.players[src.hitTurn.players.length - 1]]) || foes(P)[0]; const pool = D.bf.filter(x => /\bArtifact\b/.test(x.card.type)); if (!pool.length) return; const a = otcHuman(P) ? null : pool.sort((x, y) => permValue(y) - permValue(x))[0]; const mk = (z) => { if (z) tokenCopyOf(P, z.card, {}); }; if (a) mk(a); else return pickCard(P, pool, `${src.card.name}: copy target artifact`, { required: true }).then(mk); },
    mc_riders(P, e, t, src) { const n = new Set(P.bf.filter(x => x.token && /\bArtifact\b/.test(x.card.type)).map(x => x.card.name)).size; if (n > 0) applyEffect(P, { t: 'bolster', n }, null, src); },
    mc_cutthroat(P, e, t, src) { let n = 0; G.players.filter(X => !X.out).forEach(X => { const c = X.library[X.library.length - 1]; if (c) { log(`${X.name} reveals ${c.card.name}.`); if (!/\bLand\b/.test(c.card.type)) n++; } }); for (let i = 0; i < n; i++) mcUntapTreasure(P); G.players.filter(X => !X.out).forEach(X => drawCards(X, 1)); },
    mc_painTreasure(P, e, t, src) { const X = G.ctxRaw && G.ctxRaw.P ? G.ctxRaw.P : P; makeArtifactToken(X, 'treasure'); },
    mc_painDamage(P, e, t, src) { const x = G.ctxObj; const X = x ? G.players[x.owner] : null; if (X) damage(X, 1, src); },
    async mc_aid(P, e, t, src) { const c = P.library[P.library.length - 1]; if (!c) return; log(`${P.name} reveals ${c.card.name}.`); if (!/\bInstant\b|\bSorcery\b/.test(c.card.type)) { const yes = otcHuman(P) ? await askYes(P, `${src.card.name}: put ${c.card.name} onto the battlefield?`, { card: c.card, yes: 'Put it onto the battlefield', no: 'Leave it' }) : true; if (yes) { P.library.pop(); putOntoBattlefield(P, c, false); } } else { const bottom = otcHuman(P) ? await askYes(P, `${src.card.name}: put ${c.card.name} on the bottom of your library?`, { card: c.card, yes: 'Bottom', no: 'Leave it' }) : true; if (bottom) { P.library.pop(); P.library.unshift(c); } } },
    mc_feather(P, e, t, src) { const f = otcMakeTok(P, otcTokCard('Feather', 'Token Artifact', null, null, ['R'], '{1}, Sacrifice ~: Return target Phoenix card from your graveyard to the battlefield tapped.')); },
    mc_featherReturn(P, e, t, src) { const sel = slPre('mc_featherReturn'); const c = sel && sel.v ? sel.v : null; if (!c || !P.gy.includes(c)) return; pull(P.gy, c); putOntoBattlefield(P, c, true); },
    mc_golems(P) { for (let i = 0; i < 2; i++) otcMakeTok(P, otcTokCard('Golem', 'Token Artifact Creature — Golem', 3, 3, [], '')); },
    mc_replicate(P, e, t, src) { const T = t && t.o; if (!T || !onBf(T.uid)) return; P.bf.filter(x => x !== T && /\bArtifact\b/.test(x.card.type)).forEach(x => becomeCopyEOT(x, T, {})); },
    mc_rise(P, e, t, src) { const T = t && t.o; if (!T || !onBf(T.uid) || isCreature(T)) return; mcRiseOne(T, src); },
    mc_riseAll(P, e, t, src) { P.bf.filter(x => /\bArtifact\b/.test(x.card.type) && !isCreature(x)).slice().forEach(x => mcRiseOne(x, src)); },
    mc_vengeance(P, e, t, src) { allPerms().filter(x => isCreature(x) && !hasType(x, 'Vampire')).forEach(x => damage(x, 2, src)); makeArtifactToken(P, 'blood'); }
});
function mcRiseOne(T, src) { T.mcOrig = T.mcOrig || T.card; T.card = { ...T.card, id: `${T.card.id}-rise${uidSeq++}`, type: T.card.type.replace(/^((?:Legendary )?)Artifact/, '$1Artifact Creature'), power: '0', toughness: '0' }; delete T.card._r; permVer++; putCounters(T, 4, src); log(`${T.card.name} becomes a 0/0 artifact creature with four +1/+1 counters.`); }
// end-of-turn returns / exiles, and the tokens Mirror-Style Master exiles at end of combat
{
    const en = endTurn;
    endTurn = async function () { const r = await en.apply(this, arguments); return r; };
    const fm = fireMain2;
    fireMain2 = function () { if (G) { allPerms().filter(x => x.mcExileEoc === G.turn).forEach(x => { x.mcExileEoc = 0; leaveBattlefield(x, 'exile'); }); } return fm.apply(this, arguments); };
    const f2 = fire;
    fire = function (ev, ctx) {
        const r = f2.apply(this, arguments);
        if (ev === 'end' && G && G.mcEndBack && G.mcEndBack.length) { const due = G.mcEndBack.filter(x => x.turn === G.turn); G.mcEndBack = G.mcEndBack.filter(x => x.turn !== G.turn); due.forEach(x => x.fn()); }
        return r;
    };
    // Aryel: choose X and the target as the ability is activated
    const act = activate;
    activate = async function (P, o, a, presetTarget, presetX) {
        if (a && a.mcAryel && presetTarget === undefined) {
            const kn = P.bf.filter(x => hasType(x, 'Knight') && isCreature(x) && !x.tapped && x !== o); if (!kn.length && true) { /* X may be 0 */ }
            const max = kn.length; const x = otcHuman(P) ? await askNumber(P, `${o.card.name}: tap X untapped Knights (X)`, 0, max, Math.min(1, max), { card: o.card, ok: 'Choose X' }) : max;
            if (x === null) return false;
            const pool = allPerms().filter(c => isCreature(c) && pow(c) <= x && slLegal(P, c)); if (!pool.length) return false;
            const T = otcHuman(P) ? await pickCard(P, pool, `${o.card.name}: destroy target creature with power ${x} or less`, { optional: true }) : pool.filter(c => c.owner !== P.i).sort((p, q) => creatureValue(q) - creatureValue(p))[0]; if (!T) return false;
            const tapped = kn.slice(0, x); tapped.forEach(k => { k.tapped = true; fire('tapped', { o: k }); }); o.mcAryelX = x;
            const r = await act.call(this, P, o, a, { o: T }, presetX); if (r === false) tapped.forEach(k => { k.tapped = false; }); return r;
        }
        if (a && a.cost && a.cost.mcRemoveCtr) {
            const holders = P.bf.filter(x => (x.counters || 0) > 0 || (x.ctr.charge || 0) > 0); if (!holders.length) return false;
            const h = holders.length > 1 && otcHuman(P) ? await pickCard(P, holders, `${o.card.name}: remove a +1/+1 counter or a charge counter`, { required: true }) : holders[0];
            const r = await act.apply(this, arguments); if (r !== false && h) { if ((h.ctr.charge || 0) > 0) h.ctr.charge--; else h.counters--; } return r;
        }
        return act.apply(this, arguments);
    };
    const ca = canActivate;
    canActivate = function (P, o, a) { if (a && a.cost && a.cost.mcRemoveCtr && !P.bf.some(x => (x.counters || 0) > 0 || (x.ctr.charge || 0) > 0)) return false; return ca.apply(this, arguments); };
}
COUNT_EXTRA.push([/^Knights you control$/, () => o => G.players[o.owner].bf.filter(x => isCreature(x) && hasType(x, 'Knight')).length]);
