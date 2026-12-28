// Spellslinger Duels - Murders at Karlov Manor Commander decks (MKC), 2026-12-23. CMD ids start with mk_. Rules pack: rules/mkc1.js. Test: tests/suites/mkc1.js.
// Uses helpers from 15zz-otc1.js (otcHuman, otcTokCard, otcMakeTok, otcPick, otcIsLand).
const mkIsCreatureCard = c => /\bCreature\b/.test(c.card.type);
Object.assign(TRIG_FN, {
    mk_mySurv: (o, ctx) => ctx.P.i === o.owner,
    mk_firstSurv: (o, ctx) => ctx.P.i === o.owner && ctx.P.svCount === 1,
    mk_myEnd: (o, ctx) => G.active === o.owner,
    mk_myUpkeep: (o, ctx) => G.active === o.owner,
    mk_libCreatureGy: (o, ctx) => ctx.P.i === o.owner && (ctx.cards || []).some(mkIsCreatureCard),
    mk_milledCreature: (o, ctx) => ctx.P.i === o.owner && (ctx.cards || []).some(mkIsCreatureCard)
});
// Thoughtbound Phantasm: 'has' (06-engine.js) drops defender while it has three or more +1/+1 counters
Object.assign(CMD, {
    mk_selfCtr(P, e, t, src) { if (onBf(src.uid)) putCounters(src, 1, src); },
    async mk_mirko(P, e, t, src) {
        if (!onBf(src.uid)) return;
        const pool = gsT(P.gy).filter(c => mkIsCreatureCard(c) && Number(c.card.power) < pow(src));
        if (!pool.length) return;
        const sel = slPre('mk_mirko'); let c = sel && sel.v ? gsT(P.gy).find(x => x.uid === sel.v) : null;
        if (!c && otcHuman(P) && !sel) c = await pickCard(P, pool, `${src.card.name}: return a creature card with power less than ${pow(src)}`, { optional: true });
        if (!c && !otcHuman(P)) c = pool.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
        if (!c || !gsT(P.gy).includes(c)) return;
        pull(P.gy, c); putOntoBattlefield(P, c, false); c.ctr.finality = 1; log(`${c.card.name} returns to the battlefield with a finality counter.`);
    },
    mk_snitch(P, e, t, src) { foes(P).forEach(F => damage(F, 1, src)); gainLifeFor(P, 1); },
    mk_bounceSelf(P, e, t, src) { if (onBf(src.uid)) leaveBattlefield(src, 'hand'); },
    async mk_catchers(P, e, t, src) {
        if (!onBf(src.uid)) return;
        const cost = parseCost('{1}{U}'), plan = planPayment(P, cost); if (!plan) return;
        if (otcHuman(P) && !(await askYes(P, `${src.card.name}: pay {1}{U} to create a token copy of it?`, { card: src.card, yes: 'Pay {1}{U}', no: 'No' }))) return;
        plan.forEach(s => tapSource(P, s)); const tok = tokenCopyOf(P, src.card); fire('enters', { o: tok });
        if (Rx(tok).etb.length) (G.trigQ = G.trigQ || []).push({ P, o: tok, effects: Rx(tok).etb });
    },
    mk_shuffleGy(P, e, t, src) { const g = P.gy.splice(0); P.library.push(...g); shuffle(P.library); log(`${P.name} ${you(P) ? 'shuffle' : 'shuffles'} ${you(P) ? 'your' : 'their'} graveyard into ${you(P) ? 'your' : 'their'} library.`); fire('shuffled', { P }); },
    async mk_briefing(P, e, t, src) {
        await resolveEffects(P, [{ t: 'surveil', n: 2 }], null, src);
        const pool = P.gy.filter(otcIsIS); if (!pool.length) return;
        const c = otcHuman(P) ? await pickCard(P, pool, `${src.card.name}: choose an instant or sorcery card in your graveyard to cast this turn`, { optional: true }) : pool.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
        if (c) { c.mkBrief = G.turn; log(`${P.name} may cast ${c.card.name} from the graveyard this turn.`); }
    },
    async mk_serenade(P, e, t, src) {
        await resolveEffects(P, [{ t: 'surveil', n: 3 }], null, src);
        const pool = P.gy.filter(mkIsCreatureCard);
        if (pool.length) { const c = otcHuman(P) ? await pickCard(P, pool, `${src.card.name}: return a creature card from your graveyard`, { required: true }) : pool.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0]; if (c && P.gy.includes(c)) { pull(P.gy, c); putOntoBattlefield(P, c, false); c.ctr.finality = 1; log(`${c.card.name} returns with a finality counter.`); } }
        src.suspendAfter = 3;
    }
});
Object.assign(PRE_CMD, { async mk_mirko(P, src) { const pool = gsT(P.gy).filter(c => mkIsCreatureCard(c) && Number(c.card.power) < pow(src)); if (!pool.length) return false; const c = await pickCard(P, pool, `${src.card.name}: return a creature card with power less than ${pow(src)}`, { optional: true }); return c ? c.uid : false; } });
Object.assign(AI_PRE, { mk_mirko(P, src) { const c = gsT(P.gy).filter(c => mkIsCreatureCard(c) && Number(c.card.power) < pow(src)).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0]; return c ? c.uid : false; } });
// Mission Briefing: the chosen spell may be cast from the graveyard this turn and is exiled instead of going to the graveyard
{
    const g = gyCastOk; gyCastOk = function (P, o) { return g.apply(this, arguments) || (!!o && o.mkBrief === G.turn && P.gy.includes(o)); };
    const cs = castSpell;
    castSpell = async function (P, o, target) { if (o && o.mkBrief === G.turn && P.gy.includes(o)) { o.exileAfter = true; o.mkBrief = 0; } return cs.apply(this, arguments); };
}
// Eye of Duskmantle: lands and spells from among cards you surveilled into your graveyard this turn; spells cost life equal to their mana value
{
    const eye = (P, o) => !!G && !!o && o.mkSurveilled === G.turn && P.gy.includes(o) && P.bf.some(x => Rx(x).mkEye && !lostAbilities(x));
    const g = gyCastOk; gyCastOk = function (P, o) { return g.apply(this, arguments) || (eye(P, o) && !otcIsLand(o) && P.life >= (o.card.cmc || 0)); };
    const co = costOf;
    costOf = function (P, o) { const c = co.apply(this, arguments); if (c && o && !o._free && eye(P, o) && !otcIsLand(o)) return { ...c, generic: 0, W: 0, U: 0, B: 0, R: 0, G: 0, C: 0, x: false }; return c; };
    const lz = extraLandZones;
    extraLandZones = function (P) { const out = lz.apply(this, arguments); P.gy.filter(x => otcIsLand(x) && eye(P, x) && !out.includes(x)).forEach(x => out.push(x)); return out; };
    const pf = payFor;
    payFor = function (P, o) { const wasEye = eye(P, o) && !otcIsLand(o); const r = pf.apply(this, arguments); if (r && wasEye) { const n = o.card.cmc || 0; otcNoLife(P, n); log(`${P.name} ${you(P) ? 'pay' : 'pays'} ${n} life instead of the mana cost.`); o.mkSurveilled = 0; } return r; };
}
// Watcher of Hours: a time counter removed while it's exiled surveils (the suspend tick logs "a time counter is removed")
{
    const st = suspendTick;
    suspendTick = async function (P) {
        const watchers = P.exile.filter(x => x.suspended && x.ctr && x.ctr.time > 0 && Rx(x).mkWatcher);
        const r = await st.apply(this, arguments);
        for (const w of watchers) { const c = P.library.length; await resolveEffects(P, [{ t: 'surveil', n: 1 }], null, w); }
        return r;
    };
}
Object.assign(CMD_SCORE, { mk_serenade: () => 6, mk_briefing: () => 4, mk_shuffleGy: () => 0 });

// ===== Dimir and blue-black cards =====
Object.assign(TRIG_FN, {
    mk_oppNontokenDies: (o, ctx) => ctx.o && !ctx.o.token && ctx.o.owner !== o.owner,
    mk_blessedUpkeep: (o, ctx) => G.active === o.owner && !!G.players[o.owner].cityBlessing,
    mk_castNonlegCreature: (o, ctx) => ctx.P && ctx.P.i === o.owner && !!ctx.o && /\bCreature\b/.test(ctx.o.card.type) && !/Legendary/.test(ctx.o.card.type),
    mk_myMain2: (o, ctx) => G.active === o.owner,
    mk_selfAttacks: (o, ctx) => (ctx.list || []).includes(o)
});
// The city's blessing (Ascend): ten or more permanents, kept for the rest of the game
{
    const sb = sba;
    sba = function () {
        const r = sb.apply(this, arguments);
        if (G && !G.over) G.players.forEach(P => { if (!P.out && !P.cityBlessing && P.bf.length >= 10 && P.bf.some(x => Rx(x).kw.has('ascend') || /\bAscend\b/.test(x.card.text || ''))) { P.cityBlessing = true; log(`${P.name} ${you(P) ? 'get' : 'gets'} the city's blessing.`); } });
        return r;
    };
}
Object.assign(CMD, {
    async mk_lazav(P, e, t, src) {
        if (!onBf(src.uid)) return;
        const X = e.n || 0, sel = slPre('mk_lazav'); const c = sel && sel.v ? gsT(P.gy).find(x => x.uid === sel.v) : null;
        if (!c || (c.card.cmc || 0) !== X) return;
        const base = c.card, extra = '{X}: this creature becomes a copy of target creature card in your graveyard with mana value X, except its name is Lazav, the Multifarious, it\'s legendary in addition to its other types, and it has this ability.';
        src.copyOf = src.copyOf || src.card; src.mkLazavBase = src.mkLazavBase || src.card;
        src.card = { ...base, id: `${base.id}-lazav${uidSeq++}`, name: 'Lazav, the Multifarious', fullName: 'Lazav, the Multifarious', type: /Legendary/.test(base.type) ? base.type : `Legendary ${base.type}`, text: `${base.text || ''}\n${extra}`.trim() };
        delete src.copyTurn; log(`Lazav, the Multifarious becomes a copy of ${base.name}.`);
    },
    async mk_masterBack(P, e, t, src) { if (!P.gy.includes(src)) return; pull(P.gy, src); P.hand.push(src); log(`${src.card.name} returns to ${you(P) ? 'your' : 'their'} hand.`); },
    async mk_karfell(P, e, t, src) {
        doMill(P, 4); const pool = P.gy.filter(mkIsCreatureCard); if (!pool.length) return;
        const c = otcHuman(P) ? await pickCard(P, pool, `${src.card.name}: return a creature card from your graveyard to the battlefield tapped`, { required: true }) : pool.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
        if (c && P.gy.includes(c)) { pull(P.gy, c); putOntoBattlefield(P, c, true); }
    },
    mk_hostile(P, e, t, src) { if (onBf(src.uid)) ttAnimate(src, 3, 4, ['Elemental'], [], []); },
    mk_zombie(P, e, t, src) { otcMakeTok(P, otcTokCard('Zombie', 'Creature — Zombie', 2, 2, ['B'], ''), { tapped: true }); },
    mk_prophet(P, e, t, src) {
        const c = P.library[P.library.length - 1]; if (!c) return;
        P.library.pop(); P.hand.push(c); const x = c.card.cmc || 0; log(`${P.name} ${you(P) ? 'reveal' : 'reveals'} ${c.card.name} (mana value ${x}) and puts it into ${you(P) ? 'your' : 'their'} hand.`);
        foes(P).forEach(F => otcNoLife(F, x)); gainLifeFor(P, x);
    },
    mk_connive(P, e, t, src) { const x = t && t.o; if (x && onBf(x.uid) && pow(x) <= 2) giveControl(x, P); },
    async mk_counterpoint(P, e, t, src) {
        const it = t && t.item; if (!it || !G.stack.includes(it)) return;
        const mv = it.o && it.o.card ? (it.o.card.cmc || 0) : 0;
        await applyEffect(P, { t: 'counter' }, { item: it }, src);
        const pool = P.gy.filter(c => ['creature', 'instant', 'sorcery', 'planeswalker'].includes(Rx(c).kind) && (c.card.cmc || 0) <= mv && c !== src);
        if (!pool.length) return;
        const c = otcHuman(P) ? await pickCard(P, pool, `${src.card.name}: cast a creature, instant, sorcery, or planeswalker spell with mana value ${mv} or less from your graveyard without paying its mana cost`, { optional: true }) : pool.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
        if (c && P.gy.includes(c)) await otcCastFree(P, c);
    },
    mk_caseSolve(P, e, t, src) { if (src.mkSolved || !onBf(src.uid)) return; if (P.gy.length >= 15) { src.mkSolved = true; log(`${src.card.name} is solved.`); } },
    async mk_caseCopy(P, e, t, src) { if (!src.mkSolved) return; const it = [...G.stack].reverse().find(i => i.kind === 'spell' && i.P === P); if (it) await copySpellItem(P, it, {}); },
    async mk_extraBeginning(P, e, t, src) {
        log(`${P.name} ${you(P) ? 'get' : 'gets'} an additional beginning phase.`);
        P.bf.forEach(o => { if (o.tapped && !o.skipUntap && !((o.ctr.stun || 0) > 0)) o.tapped = false; });
        await runDelayed('upkeep', P); await suspendTick(P); fire('upkeep'); await settle();
        drawCards(P, 1);
    },
    async mk_steamboatEnter(P, e, t, src) {
        const order = [P, ...G.players.filter(X => X !== P && !X.out)];
        for (const X of order) {
            const pool = X.bf.filter(x => isCreature(x) && !x.token && !/\bVehicle\b/.test(x.card.type) && x !== src);
            const k = Math.min(2, pool.length); if (!k) continue;
            const chosen = (otcHuman(X) && pool.length > k) ? await chooseSacN(X, pool, k, `${src.card.name}: choose ${k} nontoken, non-Vehicle creatures to exile`) : pool.slice().sort((a, b) => creatureValue(a) - creatureValue(b)).slice(0, k);
            for (const x of chosen) { if (!onBf(x.uid)) continue; leaveBattlefield(x, 'exile'); x.mkSteamboat = src.uid; x.mkSteamboatFor = X.i; }
        }
    },
    async mk_steamboatAttack(P, e, t, src) {
        const cards = G.players.flatMap(X => X.exile).filter(c => c.mkSteamboat === src.uid); if (!cards.length) return;
        const c = (otcHuman(P) && cards.length > 1) ? await pickCard(P, cards, `${src.card.name}: put a card exiled with it into its owner's graveyard`, { required: true }) : cards.sort((a, b) => creatureValue(a) - creatureValue(b))[0];
        const X = G.players.find(Q => Q.exile.includes(c)); if (!X) return;
        pull(X.exile, c); c.mkSteamboat = 0; X.gy.push(c); log(`${c.card.name} is put into its owner's graveyard.`);
        await applyEffect(P, { t: 'artToken', n: 1, kind: 'clue' }, null, src);
    },
    async mk_necromancy(P, e, t, src) {
        if (!onBf(src.uid)) return;
        const sel = slPre('mk_necromancy'); let c = null;
        if (sel && sel.v) c = G.players.flatMap(X => gsT(X.gy)).find(x => x.uid === sel.v) || null;
        else if (!sel) c = (await AI_PRE.mk_necromancy(P, src));
        if (c && c.uid !== undefined && typeof c === 'number') c = G.players.flatMap(X => gsT(X.gy)).find(x => x.uid === c);
        if (G.mkFlashNecro === src.uid) { src.sacAtEnd = G.turn; G.mkFlashNecro = 0; }
        if (!c) { return; }
        const X = G.players.find(Q => gsT(Q.gy).includes(c)); if (!X) return;
        pull(X.gy, c); resetObj(c); c.realOwner = X.i === P.i ? undefined : c.owner; c.owner = P.i; c.enteredTurn = G.turn; P.bf.push(c); fire('enters', { o: c });
        if (Rx(c).etb.length) (G.trigQ = G.trigQ || []).push({ P, o: c, effects: Rx(c).etb });
        src.attachedTo = c.uid; src.mkNecroTarget = c.uid; log(`Necromancy becomes an Aura attached to ${c.card.name}.`);
    }
});
Object.assign(PRE_CMD, {
    async mk_lazav(P, src, e) { const X = e.n || 0; const pool = gsT(P.gy).filter(c => mkIsCreatureCard(c) && (c.card.cmc || 0) === X); if (!pool.length) return false; return (await pickCard(P, pool, `${src.card.name}: choose a creature card with mana value ${X} in your graveyard`, { required: true })).uid; },
    async mk_necromancy(P, src) { const pool = G.players.flatMap(X => gsT(X.gy)).filter(mkIsCreatureCard); if (!pool.length) return false; const c = await pickCard(P, pool, `${src.card.name}: choose a creature card from a graveyard`, { required: true }); return c ? c.uid : false; }
});
Object.assign(AI_PRE, {
    mk_lazav(P, src, e) { const X = e.n || 0; const c = gsT(P.gy).filter(c => mkIsCreatureCard(c) && (c.card.cmc || 0) === X).sort((a, b) => creatureValue(b) - creatureValue(a))[0]; return c ? c.uid : false; },
    mk_necromancy(P, src) { const c = G.players.flatMap(X => gsT(X.gy)).filter(mkIsCreatureCard).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0]; return c ? c.uid : false; }
});
// Necromancy: flash outside sorcery timing makes it be sacrificed at cleanup; leaving takes the creature with it; Steamboat's exiled creatures come back when it leaves
{
    const cs = castSpell;
    castSpell = async function (P, o, target) {
        if (o && o.card && Rx(o).mkNecromancy && !(G.active === P.i && (G.phase === 'main1' || G.phase === 'main2') && !G.stack.length)) G.mkFlashNecro = o.uid;
        return cs.apply(this, arguments);
    };
    const lb = leaveBattlefield;
    leaveBattlefield = function (o, zone) {
        const wasOn = !!(G && o && onBf(o.uid)); const necro = wasOn && o.mkNecroTarget, boat = wasOn && G.players.flatMap(X => X.exile).some(c => c.mkSteamboat === o.uid);
        const r = lb.apply(this, arguments);
        if (necro) { o.mkNecroTarget = 0; const c = onBf(necro); if (c) { log(`${c.card.name} is sacrificed (Necromancy left the battlefield).`); fire('sacrificed', { o: c }); dieOrLeave(c, 'gy'); } }
        if (boat) G.players.forEach(X => X.exile.filter(c => c.mkSteamboat === o.uid).forEach(c => { const own = G.players[c.mkSteamboatFor ?? c.owner]; c.mkSteamboat = 0; if (!own || own.out) return; pull(X.exile, c); log(`${c.card.name} returns to the battlefield.`); putOntoBattlefield(own, c, false); }));
        return r;
    };
    const sb2 = sba;
    sba = function () { const r = sb2.apply(this, arguments); if (G && !G.over) allPerms().filter(o => o.mkNecroTarget && !onBf(o.mkNecroTarget)).forEach(o => { o.mkNecroTarget = 0; log(`${o.card.name} is put into its owner's graveyard (nothing is enchanted).`); leaveBattlefield(o, 'gy'); }); return r; };
    // Final-Word Phantom: flash during each opponent's end step
    const cn = canCastNow;
    canCastNow = function (P, o) {
        if (G && P && G.phase === 'end' && G.active !== P.i && permsBy('mkFinal', x => !!Rx(x).mkFinalWord).some(x => x.owner === P.i && !lostAbilities(x))) { const was = P.flashTurn; P.flashTurn = G.turn; try { return cn.apply(this, arguments); } finally { P.flashTurn = was; } }
        return cn.apply(this, arguments);
    };
    // Detective of the Month: with the city's blessing your Detectives can't be blocked
    const cb = canBlock;
    canBlock = function (b, a) { if (a && a.card && G.players[a.owner] && G.players[a.owner].cityBlessing && hasType(a, 'Detective') && permsBy('mkDetBless', x => !!Rx(x).mkDetectiveBless).some(x => x.owner === a.owner && !lostAbilities(x))) return false; return cb.apply(this, arguments); };
}
Object.assign(CMD_SCORE, { mk_prophet: () => 0, mk_counterpoint: () => 5, mk_connive: () => 7 });

const mkActE = (R, line, costText, effects, patch) => { const a = parseActivated(`${costText}: Draw a card.`, R); a.effects = effects; a.text = line; if (patch) patch(a); R.acts.push(a); return a; };
// ===== Face-down creatures =====
Object.assign(TRIG_FN, {
    mk_trueIdent: (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && o.mkTrueTurn !== G.turn && (o.mkTrueTurn = G.turn) > 0,
    mk_myTurnedUp: (o, ctx) => !!ctx.o && ctx.o.owner === o.owner,
    mk_myCreatureUp: (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && isCreature(ctx.o),
    mk_otherCreatureUp: (o, ctx) => !!ctx.o && ctx.o !== o && ctx.o.owner === o.owner && isCreature(ctx.o),
    mk_castColorlessCreature: (o, ctx) => !!ctx.P && ctx.P.i === o.owner && !!ctx.o && /\bCreature\b/.test(ctx.o.card.type) && !(ctx.o.card.colors || []).length,
    mk_attackPower6: (o, ctx) => (ctx.list || []).some(x => x.owner === o.owner) && (ctx.list || []).filter(x => x.owner === o.owner).reduce((s, x) => s + Math.max(0, pow(x)), 0) >= 6,
    mk_upTurnHit: (o, ctx) => !!ctx.src && ctx.src.owner === o.owner && ctx.src.mkUpTurn === G.turn
});
// A face-down permanent's mana-value-free turn face up (special action effects), cloak and manifest
function mkTurnUpFree(o) {
    if (!o || !o.fdCard || !onBf(o.uid)) return false;
    const P = G.players[o.owner], R = Rx({ card: o.fdCard });
    o.card = o.fdCard; delete o.fdCard; delete o.manifest; delete o.cloaked;
    log(`${P.name} ${you(P) ? 'turn' : 'turns'} ${o.card.name} face up.`);
    if (R.megamorph) { putCounters(o, 1, P); log(`${o.card.name} gets a +1/+1 counter (megamorph).`); }
    fire('turnedUp', { o }); renderGame(); return true;
}
function mkCloak(P, H) {
    const x = H.library.pop(); if (!x) return null;
    resetObj(x); x.fdCard = x.card; x.card = faceDownCard(true); x.manifest = true; x.cloaked = true; x.owner = H.i; x.enteredTurn = G.turn; H.bf.push(x);
    log(`${H.name} ${you(H) ? 'cloak' : 'cloaks'} the top card of ${you(H) ? 'your' : 'their'} library.`); fire('enters', { o: x }); return x;
}
{
    const f = fire;
    fire = function (ev, ctx) {
        if (G && ev === 'turnedUp' && ctx && ctx.o) { ctx.o.mkUpTurn = G.turn; if (Rx(ctx.o).mkHydra && !lostAbilities(ctx.o)) { putCounters(ctx.o, 5, ctx.o); log(`${ctx.o.card.name} gets five +1/+1 counters as it is turned face up.`); } }
        if (G && ev === 'enters' && ctx && ctx.o && ctx.o.fdCard && !(ctx.o.ctr && ctx.o.ctr.flying) && permsBy('mkDownFly', x => !!Rx(x).mkDownFlying).some(x => x.owner === ctx.o.owner && !lostAbilities(x))) { ctx.o.ctr = ctx.o.ctr || {}; ctx.o.ctr.flying = 1; log(`${ctx.o.card.name} enters with a flying counter.`); }
        return f.apply(this, arguments);
    };
    const ce = cmdExtraTriggers;
    cmdExtraTriggers = function (ev, o, tr, ctx) {
        let k = ce.apply(this, arguments);
        if (ev === 'turnedUp') k += allPerms().filter(a => a.owner === o.owner && Rx(a).mkProjektorDouble && !lostAbilities(a)).length;
        return k;
    };
    // face-down spell costs: Obscuring Aether {1} less each, Panoptic Projektor's next spell {3} less
    const co = costOf;
    costOf = function (P, o) {
        const c = co.apply(this, arguments);
        if (!G || !c || !o || !o.card || o.castAs !== 'morph' || typeof c.generic !== 'number') return c;
        let cut = permsBy('mkDownCost', x => !!Rx(x).mkDownCostLess).filter(x => x.owner === P.i && !lostAbilities(x)).length;
        if (P.mkProjektor && P.mkProjektor.turn === G.turn) cut += 3 * P.mkProjektor.n;
        return cut ? { ...c, generic: Math.max(0, c.generic - cut) } : c;
    };
    const cs = castSpell;
    castSpell = async function (P, o, target) { const was = o && o.castAs === 'morph' && P.mkProjektor && P.mkProjektor.turn === G.turn; const r = await cs.apply(this, arguments); if (was && r !== false) P.mkProjektor = null; return r; };
}
Object.assign(CMD, {
    mk_trueIdent(P, e, t, src) { resolveEffects(P, [{ t: 'scry', n: 1 }], null, src).then(() => drawCards(P, 1)); },
    mk_flyingDown(P, e, t, src) { P.bf.filter(x => x.fdCard && isCreature(x)).forEach(x => { x.ctr = x.ctr || {}; x.ctr.flying = 1; }); },
    async mk_cloakMay(P, e, t, src) { if (!P.library.length) return; if (otcHuman(P) && !(await askYes(P, `${src.card.name}: cloak the top card of your library?`, { card: src.card, yes: 'Cloak it', no: 'No' }))) return; mkCloak(P, P); },
    mk_manifestTop(P, e, t, src) { otcManifest(P, P); },
    mk_experiment12(P, e, t, src) { const x = G.ctxRaw && G.ctxRaw.o; if (x && onBf(x.uid)) putCounters(x, Math.max(0, pow(x)), src); },
    mk_printlifter(P, e, t, src) { const n = P.bf.filter(x => isCreature(x)).length - 0; const tok = otcMakeTok(P, otcTokCard('Ooze', 'Creature — Ooze', 0, 0, ['G'], 'Trample')); const others = P.bf.filter(x => isCreature(x) && x !== tok).length; putCounters(tok, others, src); fire('enters', { o: tok }); },
    mk_projektor(P, e, t, src) { P.mkProjektor = { turn: G.turn, n: (P.mkProjektor && P.mkProjektor.turn === G.turn ? P.mkProjektor.n : 0) + 1 }; },
    mk_masteryLife(P, e, t, src) { const n = P.bf.filter(isCreature).length; if (n) gainLifeFor(P, n); },
    async mk_turnOneUp(P, e, t, src) {
        const pool = P.bf.filter(x => x.fdCard && isCreature(x)); if (!pool.length) return;
        if (otcHuman(P) && !(await askYes(P, `${src.card.name}: turn a face-down creature you control face up?`, { card: src.card, yes: 'Turn one up', no: 'No' }))) return;
        const c = (otcHuman(P) && pool.length > 1) ? await pickCard(P, pool, `${src.card.name}: choose a face-down creature to turn face up`, { required: true }) : pool.sort((a, b) => (b.fdCard.cmc || 0) - (a.fdCard.cmc || 0))[0];
        if (c) mkTurnUpFree(c);
    },
    mk_phoenixBack(P, e, t, src) {
        const H = G.players[src.owner]; if (!H || !H.gy.includes(src)) return;
        pull(H.gy, src); resetObj(src); src.fdCard = src.card; src.card = faceDownCard(false); src.morphFd = true; src.owner = H.i; src.enteredTurn = G.turn; H.bf.push(src);
        log(`${src.fdCard.name} returns to the battlefield face down.`); fire('enters', { o: src });
    },
    mk_turnDown(P, e, t, src) { if (!onBf(src.uid) || src.fdCard) return; src.fdCard = src.card; src.card = faceDownCard(false); log(`${src.fdCard.name} is turned face down.`); },
    async mk_gardener(P, e, t, src) {
        const pool = P.library.filter(c => /\b(Plains|Island|Swamp|Mountain|Forest)\b/.test(c.card.type) && /\bLand\b/.test(c.card.type)); if (!pool.length) { shuffle(P.library); return; }
        const c = otcHuman(P) ? await pickCard(P, pool, `${src.card.name}: search for a land card with a basic land type`, { optional: true }) : pool[0];
        if (c) { pull(P.library, c); P.hand.push(c); log(`${P.name} ${you(P) ? 'reveal' : 'reveals'} ${c.card.name} and puts it into ${you(P) ? 'your' : 'their'} hand.`); }
        shuffle(P.library); fire('shuffled', { P });
    },
    mk_saltRoad(P, e, t, src) { const x = G.ctxRaw && G.ctxRaw.o; if (x && onBf(x.uid) && isCreature(x)) putCounters(x, 2, src); },
    async mk_branch(P, e, t, src) {
        const cols = ['W', 'U', 'B', 'R', 'G'];
        const w = otcHuman(P) ? await pickWord(P, `${src.card.name}: choose a color`, ['White', 'Blue', 'Black', 'Red', 'Green']) : null;
        const c = w ? cols['White Blue Black Red Green'.split(' ').indexOf(w)] : 'G';
        P.pool = (P.pool || []).concat([c, c]); P.keepPoolTurn = G.turn; log(`${P.name} add${you(P) ? '' : 's'} {${c}}{${c}}, which doesn't empty this turn.`);
    },
    mk_kaustTurn(P, e, t, src) { const x = t && t.o; if (x && x.fdCard && onBf(x.uid) && G.attackers.includes(x.uid)) mkTurnUpFree(x); },
    async mk_absence(P, e, t, src) {
        const sel = slPre('mk_absence'); const ids = sel && sel.v ? sel.v : [];
        for (const u of ids) { const x = onBf(u); if (!x) continue; const H = G.players[x.owner]; leaveBattlefield(x, 'exile'); mkCloak(H, H); }
    },
    async mk_showstopping(P, e, t, src) {
        const x = t && t.o; if (!x || !onBf(x.uid)) return;
        if (x.fdCard) mkTurnUpFree(x);
        const n = Math.max(0, pow(x)); allPerms().filter(y => isCreature(y) && y !== x).forEach(y => damage(y, n, x));
    },
    async mk_ransom(P, e, t, src) {
        const sel = slPre('mk_ransom'); const v = sel && sel.v ? sel.v : { mode: 'draw' };
        if (v.mode === 'cloak') mkCloak(P, P); else if (v.mode === 'goad') { const x = onBf(v.target); if (x) goad(x, P.i, mkUntilNext(P)); } else drawCards(P, 1);
    }
});
Object.assign(PRE_CMD, {
    async mk_absence(P, src) {
        const out = [];
        for (const X of [P, ...G.players.filter(Q => Q !== P && !Q.out)]) {
            const pool = X.bf.filter(x => !/\bLand\b/.test(x.card.type) && !protFrom(x, src) && !(X !== P && has(x, 'hexproof')));
            if (!pool.length) continue;
            const c = await pickCard(P, pool, `${src.card.name}: up to one nonland permanent ${X === P ? 'you control' : `${X.name} controls`}`, { optional: true }); if (c) out.push(c.uid);
        }
        return out;
    },
    async mk_ransom(P, src) {
        const w = await pickWord(P, `${src.card.name}: choose one`, ['Cloak the top card of your library', 'Goad target creature', 'Draw a card']);
        if (w && /^Goad/.test(w)) { const pool = allPerms().filter(x => isCreature(x) && !(x.owner !== P.i && has(x, 'hexproof'))); const c = await pickCard(P, pool, `${src.card.name}: goad target creature`, { required: true }); return { mode: 'goad', target: c && c.uid }; }
        return { mode: /^Cloak/.test(w || '') ? 'cloak' : 'draw' };
    }
});
Object.assign(AI_PRE, {
    mk_absence(P, src) { const out = []; foes(P).forEach(X => { const c = X.bf.filter(x => !/\bLand\b/.test(x.card.type) && !has(x, 'hexproof')).sort((a, b) => creatureValue(b) - creatureValue(a))[0]; if (c) out.push(c.uid); }); return out; },
    mk_ransom(P, src) { return { mode: P.library.length > 8 && P.bf.length < 6 ? 'cloak' : 'draw' }; }
});
Object.assign(CMD_SCORE, { mk_absence: () => 8, mk_showstopping: () => 6 });

// Ransom Note's modal ability: read here because MODAL_ACT_HOOKS (rules/trekdecks.js) is declared after the rule packs run
MODAL_ACT_HOOKS.push([/^\{2\}, Sacrifice ~: Choose one —$/, (R, line) => { mkActE(R, line, '{2}, Sacrifice ~', [cmd('mk_ransom')]); }]);

// ===== Goad, suspect, investigate =====
// The turn number on which P's next turn begins (a goad "until your next turn" lasts while G.turn is below it)
function mkUntilNext(P) { const live = G.players.filter(X => !X.out); const order = []; let i = live.findIndex(X => X.i === G.active); if (i < 0) i = 0; for (let k = 0; k < live.length; k++) order.push(live[(i + k) % live.length]); const d = order.findIndex(X => X.i === P.i); return G.turn + (d <= 0 ? live.length : d); }
const mkSuspect = x => { x.suspected = true; x.ctr = x.ctr || {}; x.ctr.menace = 1; log(`${x.card.name} is suspected (menace, can't block).`); };
const mkIsSuspected = x => !!x.suspected;
const mkMyGoaded = P => P.bf.filter(x => isCreature(x) && isGoaded(x));
async function mkPickFoeCreature(P, src, title) {
    const pool = allPerms().filter(x => isCreature(x) && x.owner !== P.i && !has(x, 'hexproof') && !protFrom(x, src)); if (!pool.length) return false;
    const c = await pickCard(P, pool, title, { required: true }); return c ? c.uid : false;
}
const mkAIFoeCreature = P => { const c = allPerms().filter(x => isCreature(x) && x.owner !== P.i && !has(x, 'hexproof')).sort((a, b) => creatureValue(b) - creatureValue(a))[0]; return c ? c.uid : false; };
Object.assign(TRIG_FN, {
    mk_always: () => true,
    mk_twoLost: (o, ctx) => G.active === o.owner && G.players.filter(X => X.out).length >= 2,
    mk_myCombat: (o, ctx) => G.active === o.owner,
    mk_nellyHit: (o, ctx) => { if (!ctx.src || ctx.src.owner === o.owner || !(ctx.hit || []).some(h => h.i !== o.owner)) return false; const key = `${ctx.step}:${ctx.src.owner}`; if (o.mkNellyKey === key) return false; o.mkNellyKey = key; return true; },
    mk_attacksOpp: (o, ctx) => (ctx.list || []).some(x => { const at = x.atkTo !== undefined ? x.atkTo : G.defender; return at !== o.owner && at !== undefined && at !== null && G.players[at] && !G.players[at].out; }),
    mk_firstInv: (o, ctx) => ctx.P.i === o.owner && ctx.P.mkInv && ctx.P.mkInv.turn === G.turn && ctx.P.mkInv.n === 1,
    mk_selfHit: (o, ctx) => ctx.src === o,
    mk_selfDamaged: (o, ctx) => ctx.o === o,
    mk_iWonClash: (o, ctx) => !!ctx.winner && ctx.winner.i === o.owner,
    mk_featherCast: (o, ctx) => { if (!ctx.P || ctx.P.i !== o.owner || !ctx.o || /\bCreature\b/.test(ctx.o.card.type)) return false; const it = [...G.stack].reverse().find(i => i.kind === 'spell' && i.o === ctx.o); return !!it && !!it.target && it.target.o === o; },
    mk_escortDies: (o, ctx) => ctx.o === o && !hasType(o, 'Spirit'),
    mk_troubleAttack: (o, ctx) => { const by = {}; (ctx.list || []).forEach(x => { if (x.owner !== o.owner && attackAimedAt(x, o.owner)) by[x.owner] = (by[x.owner] || 0) + 1; }); return Object.values(by).some(n => n >= 2); },
    mk_troubleDraw: (o, ctx) => ctx.P.i !== o.owner && ctx.P.mkDraw && ctx.P.mkDraw.turn === G.turn && ctx.P.mkDraw.n === 2,
    mk_troubleCast: (o, ctx) => ctx.P && ctx.P.i !== o.owner && (G.castBy || [])[ctx.P.i] === 2,
    mk_duskanaAtk: (o, ctx) => (ctx.list || []).some(x => x.owner === o.owner && mkBase22(x))
});
const mkBase22 = x => !!x.card && Number(x.card.power) === 2 && Number(x.card.toughness) === 2 && isCreature(x);
function mkSkipExtra(X) { return !!G && permsBy('mkTrouble', a => !!Rx(a).mkTroubleExtra).some(a => a.owner !== X.i && !lostAbilities(a)); }
{
    // per-turn counters: cards drawn, lands entered, investigations
    const f = fire;
    fire = function (ev, ctx) {
        if (G && ctx) {
            if (ev === 'draw' && ctx.P) ctx.P.mkDraw = { turn: G.turn, n: (ctx.P.mkDraw && ctx.P.mkDraw.turn === G.turn ? ctx.P.mkDraw.n : 0) + 1 };
            if (ev === 'landfall' && ctx.o) { const X = G.players[ctx.o.owner]; if (X) X.mkLands = { turn: G.turn, n: (X.mkLands && X.mkLands.turn === G.turn ? X.mkLands.n : 0) + 1 }; }
            if (ev === 'investigated' && ctx.P) ctx.P.mkInv = { turn: G.turn, n: (ctx.P.mkInv && ctx.P.mkInv.turn === G.turn ? ctx.P.mkInv.n : 0) + 1 };
        }
        return f.apply(this, arguments);
    };
    // "investigate" actions fire an event (Erdwal Illuminator)
    const ae = applyEffect;
    applyEffect = async function (P, e, t, src) {
        // Esix, Fractal Bloom: the first time you would create one or more tokens during each of your turns, you may copy a creature instead
        if (G && P && e && (e.t === 'token' || e.t === 'artToken') && Number(e.n) > 0 && G.active === P.i && P.mkEsixTurn !== G.turn && !e.mkEsixDone && !e.forLastCtrl) {
            const esix = permsBy('mkEsixP', x => !!Rx(x).mkEsix).filter(x => x.owner === P.i && !lostAbilities(x));
            if (esix.length) {
                P.mkEsixTurn = G.turn;
                const pool = P.bf.filter(x => isCreature(x) && !esix.includes(x));
                if (pool.length) {
                    let c = null;
                    if (otcHuman(P)) c = await pickCard(P, pool, `${esix[0].card.name}: create ${e.n} token${e.n === 1 ? '' : 's'} that ${e.n === 1 ? 'is a copy' : 'are copies'} of a creature instead? (Esc to create the tokens normally)`, { optional: true });
                    else { const best = pool.slice().sort((a, b) => creatureValue(b) - creatureValue(a))[0]; if (creatureValue(best) >= 4) c = best; }
                    if (c) {
                        log(`${esix[0].card.name}: ${P.name} ${you(P) ? 'create' : 'creates'} ${e.n} token${e.n === 1 ? '' : 's'} that ${e.n === 1 ? 'is a copy' : 'are copies'} of ${c.card.name} instead.`);
                        for (let k = 0; k < e.n; k++) { const tok = tokenCopyOf(P, c.front && c.card === c.front ? c.front : c.card); fire('enters', { o: tok }); if (Rx(tok).etb.length) (G.trigQ = G.trigQ || []).push({ P, o: tok, effects: Rx(tok).etb }); tokenMade(P); }
                        if (e.t === 'artToken' && e.kind === 'clue' && e.inv) { for (let k = 0; k < Math.max(1, Number(e.n) || 1); k++) fire('investigated', { P }); }
                        return;
                    }
                }
            }
        }
        const r = await ae.apply(this, arguments);
        if (G && e && e.t === 'artToken' && e.kind === 'clue' && e.inv) { const n = Math.max(1, Number(e.n) || 1); for (let k = 0; k < n; k++) fire('investigated', { P }); }
        return r;
    };
}
Object.assign(CMD, {
    async mk_hotPursuit(P, e, t, src) {
        const sel = slPre('mk_hotPursuit'); let x = sel && sel.v ? onBf(sel.v) : null;
        if (!sel && !x) x = onBf(mkAIFoeCreature(P)); if (!x || !onBf(src.uid)) return;
        mkSuspect(x); goad(x, P.i, Infinity); x.mkHotBy = src.uid;
    },
    async mk_hotCombat(P, e, t, src) { for (const x of allPerms().filter(y => isCreature(y) && y.owner !== P.i && (isGoaded(y) || mkIsSuspected(y)))) await applyEffect(P, { t: 'steal' }, { o: x }, src); },
    async mk_nelly(P, e, t, src) {
        const sel = slPre('mk_nelly'); const x = sel && sel.v ? onBf(sel.v) : null;
        if (x) mkSuspect(x);
        allPerms().filter(y => isCreature(y) && mkIsSuspected(y)).forEach(y => goad(y, P.i, mkUntilNext(P)));
    },
    mk_nellyDraw(P, e, t, src) { const h = G.ctxRaw && G.ctxRaw.src; drawCards(P, 1); const X = h && G.players[h.owner]; if (X && !X.out && X !== P) drawCards(X, 1); },
    async mk_sleuth(P, e, t, src) { const g = mkMyGoaded(P); if (g.length) await applyEffect(P, { t: 'artToken', n: g.length, kind: 'clue', inv: true }, null, src); mkMyGoaded(P).forEach(x => { delete x.goaded; }); P.bf.filter(isCreature).forEach(x => { if (x.goaded) delete x.goaded; }); },
    mk_showdown(P, e, t, src) { const x = t && t.o; if (!x || !onBf(x.uid)) return; x.ctr = x.ctr || {}; x.ctr['double strike'] = 1; log(`${x.card.name} gets a double strike counter.`); goad(x, P.i, mkUntilNext(P)); },
    mk_showdownAll(P, e, t, src) { allPerms().filter(isCreature).forEach(x => { x.ctr = x.ctr || {}; x.ctr['double strike'] = 1; log(`${x.card.name} gets a double strike counter.`); goad(x, P.i, mkUntilNext(P)); }); },
    mk_obligation(P, e, t, src) {
        const sel = slPre('mk_obligation'); const c = sel && sel.v ? G.players.flatMap(X => gsT(X.gy)).find(x => x.uid === sel.v) : null; if (!c) return;
        const X = G.players.find(Q => gsT(Q.gy).includes(c)); if (!X || X === P) return;
        pull(X.gy, c); putOntoBattlefield(X, c, false); c.ctr.duty = 1; c.mkDutyBy = P.i; goad(c, P.i, Infinity); log(`${c.card.name} returns to the battlefield with a duty counter.`);
    },
    mk_bait(P, e, t, src) {
        P.mkBaitTurn = G.turn; const until = mkUntilNext(P);
        allPerms().filter(x => G.attackers.includes(x.uid)).forEach(x => { x.tapped = false; goad(x, P.i, until); });
        G.extraCombat = (G.extraCombat || 0) + 1; log('There will be an additional combat phase after this one.');
    },
    mk_warmonger(P, e, t, src) { (G.ctxRaw && G.ctxRaw.list || []).forEach(x => { const at = x.atkTo !== undefined ? x.atkTo : G.defender; if (at !== src.owner && at !== undefined && at !== null && !x.tkw.includes('menace')) x.tkw.push('menace'); }); },
    mk_investOpps(P, e, t, src) { const n = foes(P).length; if (n) return applyEffect(P, { t: 'artToken', n, kind: 'clue', inv: true }, null, src); },
    async mk_marvoClash(P, e, t, src) { const D = G.players[src.atkTo !== undefined ? src.atkTo : (G.defender ?? opp(P).i)] || opp(P); if (D && D !== P) await ecClash(P, D, src); },
    async mk_marvoWin(P, e, t, src) {
        drawCards(P, 1);
        const pool = P.hand.filter(c => Rx(c).kind !== 'land' && (c.card.cmc || 0) <= 8 && Rx(c).support !== 'none');
        if (!pool.length) return;
        const c = otcHuman(P) ? await pickCard(P, pool, `${src.card.name}: cast a spell with mana value 8 or less from your hand without paying its mana cost`, { optional: true }) : pool.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
        if (c) await otcCastFree(P, c);
    },
    async mk_parley(P, e, t, src) {
        let n = 0; for (const X of G.players.filter(Q => !Q.out)) { const c = X.library[X.library.length - 1]; if (!c) continue; log(`${X.name} reveals ${c.card.name}.`); if (!/\bLand\b/.test(c.card.type)) n++; }
        if (n) await applyEffect(P, { t: 'artToken', n, kind: 'clue', inv: true }, null, src);
        for (const X of G.players.filter(Q => !Q.out)) drawCards(X, 1);
    },
    async mk_untapLands(P, e, t, src) {
        const lands = P.bf.filter(x => otcIsLand(x) && x.tapped); if (!lands.length) return;
        if (otcHuman(P) && !(await askYes(P, `${src.card.name}: untap all your lands? You can't cast spells until your next turn.`, { card: src.card, yes: 'Untap them', no: 'No' }))) return;
        if (!otcHuman(P) && (P.hand.some(c => Rx(c).kind !== 'land' && Rx(c).support !== 'none') || lands.length < 2)) return;
        lands.forEach(x => { x.tapped = false; }); P.mkNoCast = mkUntilNext(P); log(`${P.name} ${you(P) ? "can't" : "can't"} cast spells until ${you(P) ? 'your' : 'their'} next turn.`);
    },
    mk_tiny(P, e, t, src) { otcMakeTok(P, otcTokCard('Tiny', 'Legendary Creature — Dog Detective', 2, 2, ['G'], 'Trample')); },
    mk_sophia(P, e, t, src) { P.bf.filter(x => hasType(x, 'Dog')).forEach(x => putCounters(x, 1, src)); },
    mk_kelp(P, e, t, src) { P.bf.filter(x => x !== src && /\bClue\b/.test(x.card.type)).forEach(x => ttAnimate(x, 6, 6, ['Plant'], [], [])); },
    async mk_extortion(P, e, t, src) {
        const sel = slPre('mk_extortion'); const x = sel && sel.v ? onBf(sel.v) : null; if (!x) return;
        const H = G.players[x.owner]; const keep = !x.token; leaveBattlefield(x, 'exile');
        if (keep) { const c = H.exile.find(y => y === x); if (c) { c.playUntil = 1e9; log(`${H.name} may cast ${c.card.name} for as long as it remains exiled.`); } }
    },
    async mk_killerService(P, e, t, src) {
        const toks = P.bf.filter(x => x.token); const plan = planPayment(P, parseCost('{2}')); if (!toks.length || !plan) return;
        if (otcHuman(P) && !(await askYes(P, `${src.card.name}: pay {2} and sacrifice a token to create a 4/4 Rhino Warrior?`, { card: src.card, yes: 'Pay {2}', no: 'No' }))) return;
        if (!otcHuman(P) && toks.every(x => creatureValue(x) > 4)) return;
        const f = otcHuman(P) && toks.length > 1 ? await pickCard(P, toks, `${src.card.name}: sacrifice a token`, { required: true }) : toks.sort((a, b) => permValue(a) - permValue(b))[0];
        plan.forEach(s => tapSource(P, s)); fire('sacrificed', { o: f }); dieOrLeave(f, 'gy');
        otcMakeTok(P, otcTokCard('Rhino Warrior', 'Creature — Rhino Warrior', 4, 4, ['G'], ''));
    },
    async mk_disorder(P, e, t, src) {
        const X = e.n || src.xVal || 0; const sel = slPre('mk_disorder'); const ids = sel && sel.v ? sel.v : [];
        const gone = []; ids.forEach(u => { const x = onBf(u); if (x) { gone.push([x, x.owner]); leaveBattlefield(x, 'exile'); } });
        if (X > 0) await applyEffect(P, { t: 'artToken', n: X, kind: 'clue', inv: true }, null, src);
        const back = gone.map(([x]) => x).filter(x => !x.token);
        (G.endQ = G.endQ || []).push({ label: 'The exiled creatures return.', fn: async () => { back.forEach(x => { const H = G.players[x.realOwner ?? x.owner]; if (!H || H.out) return; const own = G.players.find(Q => Q.exile.includes(x)); if (own) pull(own.exile, x); else return; delete x.realOwner; putOntoBattlefield(H, x, true); }); } });
    }
});
Object.assign(PRE_CMD, {
    async mk_hotPursuit(P, src) { return mkPickFoeCreature(P, src, `${src.card.name}: suspect target creature an opponent controls`); },
    async mk_nelly(P, src) { const pool = allPerms().filter(x => isCreature(x) && !(x.owner !== P.i && has(x, 'hexproof'))); const c = await pickCard(P, pool, `${src.card.name}: suspect target creature`, { required: true }); return c ? c.uid : false; },
    async mk_obligation(P, src) { const pool = foes(P).flatMap(X => gsT(X.gy)).filter(mkIsCreatureCard); if (!pool.length) return false; const c = await pickCard(P, pool, `${src.card.name}: return target creature card from an opponent's graveyard`, { required: true }); return c ? c.uid : false; },
    async mk_extortion(P, src) { const pool = allPerms().filter(x => !otcIsLand(x) && x !== src && !(x.owner !== P.i && has(x, 'hexproof')) && !protFrom(x, src)); if (!pool.length) return false; const c = await pickCard(P, pool, `${src.card.name}: exile up to one target nonland permanent`, { optional: true }); return c ? c.uid : false; },
    async mk_disorder(P, src) { const X = src.xVal || 0; const out = []; for (let k = 0; k < X; k++) { const pool = allPerms().filter(x => isCreature(x) && !out.includes(x.uid) && !(x.owner !== P.i && has(x, 'hexproof'))); if (!pool.length) break; const c = await pickCard(P, pool, `${src.card.name}: target creature (${k + 1} of ${X})`, { optional: true }); if (!c) break; out.push(c.uid); } return out; }
});
Object.assign(AI_PRE, {
    mk_hotPursuit: P => mkAIFoeCreature(P), mk_nelly: P => mkAIFoeCreature(P),
    mk_obligation(P) { const c = foes(P).flatMap(X => gsT(X.gy)).filter(mkIsCreatureCard).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0]; return c ? c.uid : false; },
    mk_extortion(P, src) { const c = allPerms().filter(x => !otcIsLand(x) && x.owner !== P.i && !has(x, 'hexproof')).sort((a, b) => permValue(b) - permValue(a))[0]; return c && permValue(c) >= 4 ? c.uid : false; },
    mk_disorder(P, src) { const X = src.xVal || 0; return allPerms().filter(x => isCreature(x) && x.owner !== P.i && !has(x, 'hexproof')).sort((a, b) => creatureValue(b) - creatureValue(a)).slice(0, X).map(x => x.uid); }
});
// the goad ends when its source leaves (Hot Pursuit); a duty counter that is gone ends the duty; can't-attack / can't-block restrictions
{
    const sb = sba;
    sba = function () {
        const r = sb.apply(this, arguments);
        if (G && !G.over) allPerms().forEach(x => {
            if (x.mkHotBy && !onBf(x.mkHotBy)) { delete x.goaded; x.mkHotBy = 0; }
            if (x.mkDutyBy !== undefined && !(x.ctr && x.ctr.duty > 0)) { delete x.goaded; delete x.mkDutyBy; }
        });
        return r;
    };
    // creatures that can't attack certain players: Immortal Obligation's duty, Rite of the Raging Storm's Lightning Ragers
    const noAtk = o => { const s = new Set(); if (!G || !o || !o.card) return s; if (o.mkDutyBy !== undefined && o.ctr && o.ctr.duty > 0) s.add(o.mkDutyBy); if (o.card.name === 'Lightning Rager') permsBy('mkRite', a => !!Rx(a).mkRiteNoAtk).filter(a => !lostAbilities(a)).forEach(a => s.add(a.owner)); return s; };
    const bA = typeof cmdCantAttack === 'function' ? cmdCantAttack : () => false;
    cmdCantAttack = function (o) {
        if (bA.apply(this, arguments)) return true;
        const s = noAtk(o); if (!s.size) return false; const X = ctrl(o); return !!X && foes(X).every(F => s.has(F.i));
    };
    const f = fire;
    fire = function (ev, ctx) {
        if (G && !G.over && ev === 'attacks' && ctx && ctx.list) ctx.list.forEach(a => {
            const s = noAtk(a); if (!s.size) return; const X = ctrl(a); if (!X) return;
            const at = a.atkTo !== undefined ? a.atkTo : G.defender; if (!s.has(at)) return;
            const other = foes(X).filter(F => !s.has(F.i)).sort((p, q) => p.life - q.life)[0];
            if (other) { a.atkTo = other.i; log(`${a.card.name} can't attack ${G.players[at].name}: it attacks ${other.name} instead.`); }
        });
        return f.apply(this, arguments);
    };
    const cb = canBlock;
    canBlock = function (b, a) { if (b && a && b.mkDutyBy !== undefined && b.ctr && b.ctr.duty > 0 && a.owner === b.mkDutyBy) return false; return cb.apply(this, arguments); };
    // can't cast (Innocuous Researcher) and Take the Bait's timing
    const cn = canCastNow;
    canCastNow = function (P, o) {
        if (G && P && P.mkNoCast && G.turn < P.mkNoCast) return false;
        if (G && P && o && o.card && Rx(o).mkBait && !(G.active !== P.i && ['combat', 'declareAttackers', 'declareBlocks', 'afterBlocks'].includes(G.phase))) return false;
        return cn.apply(this, arguments);
    };
}
Object.assign(CMD_SCORE, { mk_bait: () => 4, mk_obligation: () => 5, mk_disorder: () => 5, mk_showdown: () => 4, mk_showdownAll: () => 5 });

// ===== Damage, prevention, secrets, votes, tokens, artifacts =====
const mkPlayerPick = async (P, list, title) => { if (list.length === 1) return list[0]; const names = list.map(X => X.name); const w = await pickWord(P, title, names); return list[Math.max(0, names.indexOf(w))]; };
function mkSquireNote(X, k) { if (k > 0) X.bf.filter(a => Rx(a).mkSquire && !lostAbilities(a)).forEach(a => { putCounters(a, k, a); log(`${a.card.name} gets ${k} +1/+1 counter${k === 1 ? '' : 's'} (damage to ${X.name} was prevented).`); }); }
{
    const d = damage;
    damage = function (target, n, src) {
        if (!G || !target || !(n > 0)) return d.apply(this, arguments);
        const isP = target.life !== undefined, tP = isP ? target : (target.card && target.uid !== undefined ? G.players[target.owner] : null);
        if (isP) { const k = permsBy('mkDuo', x => !!Rx(x).mkDuo).filter(x => x.owner !== target.i && !lostAbilities(x)).length; if (k) { n *= 2 ** k; log(`The damage to ${target.name} is doubled (Fiendish Duo).`); } }
        if (tP && tP.mkGideon && tP.mkGideon.turn === G.turn) {
            const ch = onBf(tP.mkGideon.uid), mine = isP || (target.uid !== undefined && target.owner === tP.i && onBf(target.uid));
            if (ch && mine && target !== ch) { log(`${n} damage that would be dealt to ${isP ? target.name : target.card.name} is dealt to ${ch.card.name} instead (Gideon's Sacrifice).`); return d.call(this, ch, n, src); }
        }
        if (tP && tP.mkCome && tP.mkCome.turn === G.turn && src && src.card && G.noPrevent !== G.turn && (isP || isPlaneswalker(target))) {
            const sc = src.owner !== undefined ? G.players[src.owner] : null;
            if (!sc || sc.i !== tP.i) {
                log(`${n} damage from ${src.card.name} is prevented (Comeuppance).`); const cs = tP.mkCome.src;
                if (src.uid !== undefined && isCreature(src) && onBf(src.uid)) d.call(this, src, n, cs); else if (sc && !sc.out) d.call(this, sc, n, cs);
                if (isP) mkSquireNote(target, n);
                return;
            }
        }
        const L0 = isP ? target.life : 0, p0 = isP ? target.poison : 0;
        const r = d.apply(this, arguments);
        if (isP) {
            const lost = (L0 - target.life) + (target.poison - p0);
            if (lost > 0 && src && src.uid !== undefined) { target.mkDmgBy = target.mkDmgBy || {}; target.mkDmgBy[src.uid] = G.turn; }
            if (n - lost > 0 && !(lost < 0)) mkSquireNote(target, n - lost);
        }
        return r;
    };
}
const mkVoteAI = (X, P, pool) => pool.slice().sort((a, b) => { const sc = Q => (typeof podThreat === 'function' ? podThreat(Q) : 0) + Q.life / 10 - ((Q.trust && Q.trust[X.i]) || 0); return sc(b) - sc(a); })[0];
Object.assign(CMD, {
    async mk_feather(P, e, t, src) {
        const raw = G.ctxRaw || {}; const it = [...G.stack].reverse().find(i => i.kind === 'spell' && i.o === raw.o); if (!it || !G.stack.includes(it)) return;
        const fx = withX(spellEffects(it.o), it.x); const te = fx.find(needsTarget); if (!te) return;
        const pool = validTargets(P, te, it.o).filter(v => v.o && isCreature(v.o) && v.o !== src); if (!pool.length) return;
        const plan0 = n => planPayment(P, parseCost(`{${2 * n}}`));
        let max = 0; while (max < pool.length && plan0(max + 1)) max++; if (!max) return;
        const wantMine = te.good !== false, cand = pool.filter(v => (v.o.owner === P.i) === wantMine);
        const n = otcHuman(P) ? await askNumber(P, `${src.card.name}: choose how many other creatures to copy ${it.name} for ({2} each)`, 0, max, 0, { card: src.card }) : Math.min(max, cand.length);
        if (!n) return;
        const picks = [];
        for (let k = 0; k < n; k++) { const left = (otcHuman(P) ? pool : cand).filter(v => !picks.includes(v)); if (!left.length) break; const v = otcHuman(P) ? await pickCard(P, left.map(x => x.o), `${src.card.name}: creature ${k + 1} of ${n}`, { required: true }) : left.sort((a, b) => creatureValue(b.o) - creatureValue(a.o))[0].o; picks.push(left.find(x => x.o === v) || left[0]); }
        const plan = plan0(picks.length); if (!plan) return; plan.forEach(s => tapSource(P, s));
        for (const v of picks) await copySpellItem(P, it, { target: v });
    },
    mk_escortBack(P, e, t, src) {
        const H = G.players[src.owner]; if (!H || !H.gy.includes(src)) return;
        pull(H.gy, src); const c0 = src.card; putOntoBattlefield(H, src, false);
        src.card = { ...c0, id: `${c0.id}-spirit${uidSeq++}`, type: c0.type.replace(/—.*$/, '— Spirit Detective') }; src.ctr.charge = 4; log(`${src.card.name} returns to the battlefield as a Spirit Detective with four charge counters.`);
    },
    mk_escortKill(P, e, t, src) { const x = t && t.o; if (x && onBf(x.uid)) destroy(x, src); },
    async mk_verdict(P, e, t, src) {
        const live = G.players.filter(X => !X.out), votes = {};
        for (const X of live) { const pool = live.filter(Q => Q !== X); if (!pool.length) continue; const pick = otcHuman(X) ? await mkPlayerPick(X, pool, `${src.card.name}: secretly vote for another player`) : mkVoteAI(X, P, pool); votes[X.i] = pick.i; }
        const got = {}; Object.entries(votes).forEach(([v, to]) => { got[to] = (got[to] || 0) + 1; log(`🗳️ ${G.players[v].name} votes for ${G.players[to].name}.`); });
        for (const F of foes(P)) { const k = got[F.i] || 0; for (let j = 0; j < k; j++) { damage(F, 2, src); F.bf.filter(isCreature).forEach(c => damage(c, 2, src)); } }
        if (got[P.i]) drawCards(P, got[P.i]);
    },
    async mk_dilemma(P, e, t, src) {
        const opps = foes(P), ch = {};
        for (const F of opps) { if (otcHuman(F)) { const w = await pickWord(F, `${src.card.name}: secretly choose`, ['Silence', 'Snitch']); ch[F.i] = w === 'Snitch' ? 'snitch' : 'silence'; } else ch[F.i] = opps.length === 1 ? 'silence' : 'snitch'; }
        opps.forEach(F => log(`${F.name} chose ${ch[F.i]}.`));
        const silent = opps.filter(F => ch[F.i] === 'silence'), snitch = opps.filter(F => ch[F.i] === 'snitch');
        if (!snitch.length) silent.forEach(F => damage(F, 4, src)); else if (!silent.length) snitch.forEach(F => damage(F, 8, src)); else silent.forEach(F => damage(F, 12, src));
    },
    mk_comeuppance(P, e, t, src) { P.mkCome = { turn: G.turn, src }; log(`Damage dealt to ${P.name} and planeswalkers by sources ${you(P) ? 'you don\'t' : 'they don\'t'} control is prevented this turn.`); },
    mk_squireEnter(P, e, t, src) { P.slPreventTurn = G.turn; log(`All damage that would be dealt to ${you(P) ? 'you' : P.name} this turn is prevented.`); },
    mk_smuggler(P, e, t, src) {
        const opps = foes(P); const d = opps.filter(F => F.mkDraw && F.mkDraw.turn === G.turn && F.mkDraw.n >= 2).length, l = opps.filter(F => F.mkLands && F.mkLands.turn === G.turn && F.mkLands.n >= 2).length;
        if (d) drawCards(P, d); for (let k = 0; k < l; k++) makeArtifactToken(P, 'treasure');
    },
    async mk_leoninChoose(P, e, t, src) { const fs = foes(P); if (!fs.length) return; const F = otcHuman(P) ? await mkPlayerPick(P, fs, `${src.card.name}: secretly choose an opponent`) : fs.slice().sort((a, b) => (typeof podThreat === 'function' ? podThreat(b) - podThreat(a) : 0))[0]; src.mkSecret = F.i; },
    mk_leoninExile(P, e, t, src) { const x = t && t.o; if (x && onBf(x.uid) && x.owner === src.mkSecret) { log(`${P.name} ${you(P) ? 'reveal' : 'reveals'} the chosen player: ${G.players[src.mkSecret].name}.`); leaveBattlefield(x, 'exile'); } },
    mk_reckoner(P, e, t, src) { const n = (G.ctxRaw && G.ctxRaw.n) || 0; const x = t && (t.p || t.o); if (x && n > 0) damage(x, n, src); },
    mk_removeCombat(P, e, t, src) { const x = t && t.o; if (!x) return; G.attackers = G.attackers.filter(u => u !== x.uid); Object.keys(G.blocks).forEach(k => { G.blocks[k] = (G.blocks[k] || []).filter(u => u !== x.uid); }); delete G.blocks[x.uid]; log(`${x.card.name} is removed from combat.`); },
    async mk_gideonSac(P, e, t, src) {
        const sel = slPre('mk_gideonSac'); let c = sel && sel.v ? onBf(sel.v) : null; if (!c) { const pool = P.bf.filter(x => isCreature(x) || isPlaneswalker(x)); c = pool.sort((a, b) => (pow(b) + tou(b)) - (pow(a) + tou(a)))[0]; } if (!c) return;
        P.mkGideon = { turn: G.turn, uid: c.uid }; log(`All damage that would be dealt to ${you(P) ? 'you' : P.name} and ${you(P) ? 'your' : 'their'} permanents this turn is dealt to ${c.card.name} instead.`);
    },
    mk_rager(P, e, t, src) { const X = G.players[G.active]; if (!X || X.out) return; otcMakeTok(X, otcTokCard('Lightning Rager', 'Creature — Elemental', 5, 1, ['R'], 'Trample\nHaste\nAt the beginning of the end step, sacrifice this creature.')); },
    mk_duskanaDraw(P, e, t, src) { const n = P.bf.filter(mkBase22).length; if (n) drawCards(P, n); },
    mk_duskanaPump(P, e, t, src) { ((G.ctxRaw && G.ctxRaw.list) || []).filter(x => x.owner === src.owner && mkBase22(x)).forEach(x => { x.tp += 3; x.tq += 3; log(`${x.card.name} gets +3/+3 until end of turn.`); }); },
    mk_komaCoil(P, e, t, src) { otcMakeTok(G.players[src.owner], otcTokCard('Koma\'s Coil', 'Creature — Serpent', 3, 3, ['U'], '')); },
    mk_saryth(P, e, t, src) { const x = t && t.o; if (x) x.tapped = false; },
    mk_mechanized(P, e, t, src) {
        const h = onBf(src.attachedTo); if (!h) return; tokenCopyOf(P, h.card); const n = P.bf.filter(x => /Artifact/.test(x.card.type) && x.card.name === h.card.name).length;
        if (n >= 8) applyEffect(P, { t: 'winGame' }, null, src);
    },
    async mk_tezzPlus(P, e, t, src) {
        drawCards(P, 2); const arts = P.hand.filter(c => /Artifact/.test(c.card.type));
        if (arts.length && (!otcHuman(P) || await askYes(P, `${src.card.name}: discard an artifact card instead of two cards?`, { card: src.card, yes: 'Discard an artifact', no: 'Discard two cards' }))) { const c = otcHuman(P) && arts.length > 1 ? await pickCard(P, arts, `${src.card.name}: discard an artifact card`, { required: true }) : arts.sort((a, b) => (a.card.cmc || 0) - (b.card.cmc || 0))[0]; otcDiscard(P, c); return; }
        for (let k = 0; k < 2 && P.hand.length; k++) { const c = otcHuman(P) ? await pickCard(P, P.hand, `${src.card.name}: discard a card (${k + 1} of 2)`, { required: true }) : P.hand.slice().sort((a, b) => (a.card.cmc || 0) - (b.card.cmc || 0))[0]; otcDiscard(P, c); }
    },
    mk_tezzMinus(P, e, t, src) {
        const x = t && t.o; if (!x || !onBf(x.uid) || !/Artifact/.test(x.card.type)) return;
        const veh = /\bVehicle\b/.test(x.card.type), c0 = x.card;
        x.card = { ...c0, id: `${c0.id}-tezz${uidSeq++}`, type: /\bCreature\b/.test(c0.type) ? c0.type : c0.type.replace(/^((?:Legendary )?)Artifact/, '$1Artifact Creature'), power: veh ? c0.power : '4', toughness: veh ? c0.toughness : '4' };
        x.animated = undefined; log(`${c0.name} becomes an artifact creature${veh ? '' : ' with base power and toughness 4/4'}.`);
    },
    mk_tezzEmblem(P, e, t, src) { P.mkTezzEmblem = true; log(`${P.name} ${you(P) ? 'get' : 'gets'} an emblem: whenever an artifact you control becomes tapped, draw a card.`); }
});
Object.assign(PRE_CMD, {
    async mk_gideonSac(P, src) { const pool = P.bf.filter(x => isCreature(x) || isPlaneswalker(x)); if (!pool.length) return false; const c = await pickCard(P, pool, `${src.card.name}: choose a creature or planeswalker you control`, { required: true }); return c ? c.uid : false; }
});
Object.assign(AI_PRE, { mk_gideonSac(P) { const c = P.bf.filter(x => isCreature(x) || isPlaneswalker(x)).sort((a, b) => (pow(b) + tou(b)) - (pow(a) + tou(a)))[0]; return c ? c.uid : false; } });
// Targets limited to what the card says; Knowledge Is Power; Saryth; Armed with Proof; Tezzeret; Esix; Escort's charge counter; Koma
{
    const vt = validTargets;
    validTargets = function (P, e, src) {
        let out = vt.apply(this, arguments);
        if (e && e.mkOther) out = out.filter(v => v.o !== src);
        if (e && e.mkCombatOnly) out = out.filter(v => v.o && (G.attackers.includes(v.o.uid) || Object.values(G.blocks).some(l => (l || []).includes(v.o.uid))));
        if (e && e.mkDmgToMe) out = out.filter(v => v.o && P.mkDmgBy && P.mkDmgBy[v.o.uid] === G.turn);
        if (e && e.mkLeonin) out = out.filter(v => v.o && src && src.mkSecret !== undefined && v.o.owner === src.mkSecret && attackAimedAt(v.o, P.i));
        return out;
    };
    const sbf = staticBuffs;
    staticBuffs = function (o) {
        const b = sbf.apply(this, arguments);
        if (G && o && o.card && isCreature(o) && G.players[o.owner]) {
            const X = G.players[o.owner];
            const kp = permsBy('mkKnow', x => !!Rx(x).mkKnowledge).filter(x => x.owner === o.owner && !lostAbilities(x)).length;
            if (kp && X.mkDraw && X.mkDraw.turn === G.turn) { b.p += kp * X.mkDraw.n; b.q += kp * X.mkDraw.n; }
            permsBy('mkSar', x => !!(Rx(x).mkSarythTapped || Rx(x).mkSarythUntapped)).filter(x => x !== o && x.owner === o.owner && !lostAbilities(x)).forEach(x => { if (o.tapped && Rx(x).mkSarythTapped) b.kw.push('deathtouch'); if (!o.tapped && Rx(x).mkSarythUntapped) b.kw.push('hexproof'); });
        }
        return b;
    };
    // Armed with Proof: Clues become Equipment with equip {2} (the card is swapped; swapped back when Armed with Proof leaves)
    const sb = sba;
    sba = function () {
        const r = sb.apply(this, arguments);
        if (G && !G.over) {
            const armed = new Set(permsBy('mkArmed', x => !!Rx(x).mkArmed).filter(x => !lostAbilities(x)).map(x => x.owner));
            allPerms().filter(x => /\bClue\b/.test(x.card.type)).forEach(c => {
                if (armed.has(c.owner) && !c.mkArmed) { c.mkArmed = true; c.mkOrigCard = c.card; c.card = { ...c.card, id: `${c.card.id}-armed${uidSeq++}`, type: c.card.type.replace(/Clue$/, 'Clue Equipment'), text: `${c.card.text || ''}\nEquipped creature gets +2/+0.\nEquip {2}`.trim() }; }
                else if (!armed.has(c.owner) && c.mkArmed) { c.mkArmed = false; c.card = c.mkOrigCard; c.attachedTo = undefined; }
            });
        }
        return r;
    };
    // Tezzeret's emblem and cost cut
    const f = fire;
    fire = function (ev, ctx) {
        if (G && ev === 'tapped' && ctx && ctx.o && /Artifact/.test(ctx.o.card.type)) { const X = G.players[ctx.o.owner]; if (X && X.mkTezzEmblem && !ctx.mana) drawCards(X, 1); else if (X && X.mkTezzEmblem) drawCards(X, 1); }
        return f.apply(this, arguments);
    };
    const ca = typeof actCost === 'function' ? actCost : null;
    if (ca) actCost = function (P, o, a) {
        const c = ca.apply(this, arguments);
        if (c && o && o.card && /Artifact/.test(o.card.type) && P.mkTezzUsed !== G.turn && typeof c.generic === 'number' && c.generic > 0 && permsBy('mkTez', x => !!Rx(x).mkTezzCost).some(x => x.owner === P.i && !lostAbilities(x))) return { ...c, generic: Math.max(0, c.generic - 2) };
        return c;
    };
    const ac = activate;
    activate = async function (P, o, a, presetTarget, presetX) {
        let took = false;
        if (a && a.cost && a.cost.mkRemoveCharge && o.ctr) { if (!(o.ctr.charge > 0)) return false; o.ctr.charge--; took = true; }
        if (G && o && o.card && /Artifact/.test(o.card.type) && !a.loyalty && P.mkTezzUsed !== G.turn && permsBy('mkTez', x => !!Rx(x).mkTezzCost).some(x => x.owner === P.i && !lostAbilities(x))) P.mkTezzUsed = G.turn;
        const r = await ac.apply(this, arguments);
        if (took && r === false) o.ctr.charge++;
        return r;
    };
    const ca2 = canActivate;
    canActivate = function (P, o, a) { if (a && a.cost && a.cost.mkRemoveCharge && !(o.ctr && o.ctr.charge > 0)) return false; if (o && o.mkNoActTurn === G.turn && !a.mana) return false; return ca2.apply(this, arguments); };
    // sacrifice an artifact token (Sophia)
    const sc = sacCandidates;
    sacCandidates = function (P, src, kind) { if (kind === 'artifact token') return P.bf.filter(x => x.token && /Artifact/.test(x.card.type)); return sc.apply(this, arguments); };
}
Object.assign(CMD_SCORE, { mk_verdict: () => 5, mk_dilemma: () => 6, mk_comeuppance: () => 0, mk_gideonSac: () => 0 });

// ===== Koma, Cosmos Serpent =====
MODAL_ACT_HOOKS.push([/^Sacrifice another Serpent: Choose one —$/, (R, line) => { const a = parseActivated('Sacrifice a token: Draw a card.', R); a.cost = { ...a.cost, sacPerm: 'another Serpent' }; a.effects = [cmd('mk_koma')]; a.text = line; R.acts.push(a); }]);
Object.assign(CMD, {
    mk_koma(P, e, t, src) {
        const sel = slPre('mk_koma'); const v = sel && sel.v ? sel.v : { mode: 'indestructible' };
        if (v.mode === 'tap') { const x = onBf(v.target); if (x) { x.tapped = true; x.mkNoActTurn = G.turn; log(`${x.card.name} is tapped and its activated abilities can't be activated this turn.`); } }
        else if (onBf(src.uid)) { src.tkw.push('indestructible'); log(`${src.card.name} gains indestructible until end of turn.`); }
    }
});
Object.assign(PRE_CMD, {
    async mk_koma(P, src) {
        const w = await pickWord(P, `${src.card.name}: choose one`, ['Tap target permanent; its activated abilities can\'t be activated this turn', `${src.card.name} gains indestructible until end of turn`]);
        if (w && /^Tap/.test(w)) { const pool = allPerms().filter(x => !(x.owner !== P.i && has(x, 'hexproof'))); const c = await pickCard(P, pool, `${src.card.name}: tap target permanent`, { required: true }); return { mode: 'tap', target: c && c.uid }; }
        return { mode: 'indestructible' };
    }
});
Object.assign(AI_PRE, { mk_koma(P, src) { const c = allPerms().filter(x => x.owner !== P.i && !x.tapped && !has(x, 'hexproof') && permValue(x) >= 5).sort((a, b) => permValue(b) - permValue(a))[0]; return c ? { mode: 'tap', target: c.uid } : { mode: 'indestructible' }; } });

// Boltbender: choose new targets for any number of other spells and abilities
Object.assign(CMD, {
    async mk_boltbender(P, e, t, src) {
        const items = G.stack.filter(it => it.kind !== undefined && it.o !== src && !it.mkNoRetarget);
        for (const it of items) {
            if (!G.stack.includes(it)) continue;
            const te = it.kind === 'spell' ? firstTargetEffect(it.o) : (it.effects || []).find(needsTarget);
            if (!te || !it.target) continue;
            const valid = validTargets(it.P, te, it.o); if (valid.length < 2) continue;
            if (otcHuman(P)) {
                if (!(await askYes(P, `${src.card.name}: choose a new target for ${it.name}?`, { card: src.card, yes: 'Choose new targets', no: 'Keep' }))) continue;
                const names = valid.map(v => targetName(v)); const w = await pickWord(P, `${src.card.name}: new target for ${it.name}`, names); const pick = valid[Math.max(0, names.indexOf(w))]; it.target = pick; log(`${it.name} now targets ${targetName(pick)}.`);
            } else if (it.P !== P && it.target && ((it.target.o && it.target.o.owner === P.i) || (it.target.p && it.target.p === P))) {
                const alt = valid.filter(v => !(v.o && v.o.owner === P.i) && !(v.p && v.p === P)); if (alt.length) { it.target = alt[0]; log(`${it.name} now targets ${targetName(alt[0])}.`); }
            }
        }
    }
});
