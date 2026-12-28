// Spellslinger Duels - The Lost Caverns of Ixalan Commander decks (LCC), 2026-12-23. CMD ids start with lc_. Rules pack: rules/lcc1.js. Test: tests/suites/lcc1.js.
// Uses helpers from 15zz-pip1..4.js and 15zz-otc1.js (otcHuman, otcTokCard, otcMakeTok, otcPick).
const lcIs = (o, t) => !!o && !!o.card && hasType(o, t);
const lcCreatureCard = c => /\bCreature\b/.test(c.card.type);
const lcPowers = P => new Set(P.bf.filter(isCreature).map(pow)).size;
const lcMerfolkTok = (hex) => otcTokCard('Merfolk', 'Token Creature — Merfolk', 1, 1, ['U'], hex ? 'Hexproof' : '');
const lcPirateTok = () => otcTokCard('Pirate', 'Token Creature — Pirate', 2, 2, ['B'], 'Menace');
const lcSkeletonTok = () => otcTokCard('Skeleton Pirate', 'Token Creature — Skeleton Pirate', 2, 2, ['B'], '');
const lcVampTok = () => otcTokCard('Vampire', 'Token Creature — Vampire', 1, 1, ['W'], 'Lifelink');
const lcBatTok = () => otcTokCard('Bat', 'Token Creature — Bat', 1, 1, ['B'], 'Flying\nWhen ~ deals combat damage to a player, sacrifice it and return the exiled card to the battlefield tapped.');
const lcFromGyOrDiscard = c => c.goFromLib === G.turn || c.discardTurn === G.turn || c.pipMilledTurn === G.turn;
Object.assign(TRIG_FN, {
    lc_selfOrPirateEnters: (o, ctx) => !!ctx.o && (ctx.o === o || (ctx.o.owner === o.owner && isCreature(ctx.o) && hasType(ctx.o, 'Pirate'))),
    lc_castNotOwned: (o, ctx) => !!ctx.o && ctx.P.i === o.owner && ctx.o.realOwner !== undefined && ctx.o.realOwner !== ctx.P.i && !/\bCreature\b/.test(ctx.o.card.type),
    lc_myCreatureLeavesGy: (o, ctx) => !!ctx.P && ctx.P.i === o.owner && (ctx.P.gyLeftLast || []).some(lcCreatureCard),
    lc_hostHits: (o, ctx) => !!ctx.src && ctx.src.uid === o.attachedTo,
    lc_captainAttacks: (o, ctx) => (ctx.list || []).includes(o) && G.players[o.owner].bf.some(x => x !== o && !x.token && hasType(x, 'Pirate')),
    lc_myEndDescended: (o, ctx) => G.active === o.owner && G.players[o.owner].descendTurn === G.turn,
    lc_selfTargeted: (o, ctx) => ctx.o === o,
    lc_oppEntersUntapped: (o, ctx) => !!ctx.o && ctx.o.owner !== o.owner && (isCreature(ctx.o) || /\bArtifact\b/.test(ctx.o.card.type)) && !ctx.o.tapped,
    lc_selfEntersThreePowers: (o, ctx) => ctx.o === o && lcPowers(G.players[o.owner]) >= 3,
    lc_selfAttacksThreePowers: (o, ctx) => (ctx.list || []).includes(o) && lcPowers(G.players[o.owner]) >= 3,
    lc_anyCreatureDiesSelfOr: (o, ctx) => !!ctx.o && (ctx.o === o || isCreature(ctx.o)),
    lc_oppCreatureDies: (o, ctx) => !!ctx.o && ctx.o.owner !== o.owner && isCreature(ctx.o),
    lc_vampireAttacks: (o, ctx) => (ctx.list || []).some(x => x.owner === o.owner && hasType(x, 'Vampire')),
    lc_otherNontokenVampireDies: (o, ctx) => !!ctx.o && ctx.o !== o && ctx.o.owner === o.owner && !ctx.o.token && hasType(ctx.o, 'Vampire'),
    lc_anyDies: (o, ctx) => !!ctx.o && isCreature(ctx.o),
    lc_myCounterCreatureDies: (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && isCreature(ctx.o) && ctx.o.counters > 0,
    lc_castMerfolk: (o, ctx) => !!ctx.o && ctx.P.i === o.owner && hasType(ctx.o, 'Merfolk'),
    lc_myExploreLand: (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && ctx.land === true,
    lc_myExploreNonland: (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && ctx.land === false,
    lc_myDinoDamaged: (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && hasType(ctx.o, 'Dinosaur') && ((G.lcDmg = ctx.n || 0) > 0),
    lc_oppActivates: (o, ctx) => !!ctx.P && ctx.P.i !== o.owner && !!ctx.o && (isCreature(ctx.o) || /\bLand\b/.test(ctx.o.card.type))
});
BLOCK_FN.lc_notMonarch = b => G.monarch !== b.owner;
BLOCK_FN.lc_toughness3 = b => tou(b) < 3;
// -------- statics --------
{
    const ht = hasType;
    hasType = function (o, type) {
        if (G && o && o.card && type === 'Pirate' && o.realOwner !== undefined && o.realOwner !== o.owner && permsBy('lcDon', x => !!Rx(x).lcDon && !lostAbilities(x)).some(x => x.owner === o.owner)) return true;
        return ht.apply(this, arguments);
    };
    const sbf = staticBuffs;
    staticBuffs = function (o) {
        const b = sbf.apply(this, arguments);
        if (!G || !o || !o.card) return b;
        const mine = (key, flag) => permsBy(key, x => !!Rx(x)[flag] && !lostAbilities(x));
        if (isCreature(o)) {
            if (o.realOwner !== undefined && o.realOwner !== o.owner && mine('lcDon', 'lcDon').some(x => x.owner === o.owner)) { b.p += 2; b.q += 2; b.kw.push('menace', 'deathtouch'); }
            if ((hasType(o, 'Skeleton') || hasType(o, 'Pirate')) && mine('lcSkLord', 'lcSkeletonLord').some(x => x.owner === o.owner && x !== o)) { b.p += 1; b.q += 1; }
            for (const l of mine('lcChosen', 'lcChosenLord')) if (l.owner === o.owner && l.chosenType && hasType(o, l.chosenType)) { b.p += 1; b.q += 1; if (Rx(l).lcChosenVig && G.players[o.owner].cityBlessing) b.kw.push('vigilance'); }
            if (o.ctr.divinity > 0 && mine('lcDiv', 'lcDivinity').some(x => x.owner === o.owner)) b.kw.push('indestructible');
            if (G.players[o.owner].lcEmblem) { b.p += G.players[o.owner].lcEmblem; }
            if (attachmentsOf(o.uid).some(a => a.token && /\bTreasure\b/.test(a.card.type) && mine('lcGem', 'lcGemcutter').some(x => x.owner === a.owner))) b.p += 2 * attachmentsOf(o.uid).filter(a => a.token && /\bTreasure\b/.test(a.card.type)).length;
            const R = Rx(o);
            if (R.lcLevel && !lostAbilities(o)) { const lv = o.ctr.level || 0; if (lv >= 2) b.kw.push('flying'); }
            if (R.lcSvyelun && !lostAbilities(o) && G.players[o.owner].bf.filter(x => x !== o && hasType(x, 'Merfolk')).length >= 2) b.kw.push('indestructible');
            if (hasType(o, 'Merfolk') && mine('lcSvW', 'lcSvyelunWard').some(x => x.owner === o.owner && x !== o) && !b.kw.some(k => /^ward:/.test(k))) b.kw.push('ward:1');
            for (const c of mine('lcCoral', 'lcLevel')) if (c !== o && c.owner === o.owner && (c.ctr.level || 0) >= 4 && hasType(o, 'Merfolk')) { b.p += 1; b.q += 1; }
        }
        return b;
    };
    const bp = basePT;
    basePT = function (o, which) {
        if (G && o && o.card && Rx(o).lcLevel && !lostAbilities(o)) { const lv = o.ctr.level || 0; if (lv >= 4) return 4; if (lv >= 2) return 3; }
        if (G && o && o.lcWarkite === G.turn) return which === 'p' ? 0 : 1;
        return bp.apply(this, arguments);
    };
    const la = lostAbilities;
    lostAbilities = function (o) { return !!(o && G && o.lcWarkite === G.turn) || la.apply(this, arguments); };
    const co = costOf;
    costOf = function (P, o) {
        const c = co.apply(this, arguments);
        if (!G || !o || !o.card) return c;
        if (typeof c.generic === 'number') {
            if ((hasType(o, 'Merfolk') || hasType(o, 'Wizard')) && mine2('lcBanneret').some(x => x.owner === P.i)) c.generic = Math.max(0, c.generic - 1);
            if (o._tgt && o._tgt.o && hasType(o._tgt.o, 'Merfolk') && o._tgt.o.owner !== P.i && mine2('lcKopala').some(x => x.owner === o._tgt.o.owner)) c.generic += 2;
            if (Rx(o).lcMigration && !(P.hand.some(x => x !== o && /\bDinosaur\b/.test(x.card.type)))) c.generic += 1;
        }
        return c;
    };
    function mine2(flag) { return permsBy(flag, x => !!Rx(x)[flag] && !lostAbilities(x)); }
    const ac = actCost;
    actCost = function (o, a) {
        const c = ac.apply(this, arguments);
        if (G && G.actTarget && G.actTarget.o && hasType(G.actTarget.o, 'Merfolk') && ctrl(o) && G.actTarget.o.owner !== o.owner && mine2('lcKopala').some(x => x.owner === G.actTarget.o.owner) && typeof c.generic === 'number') return { ...c, generic: c.generic + 2 };
        return c;
    };
    const ec = equipCost;
    equipCost = function (P, eq, c) {
        const r = ec.apply(this, arguments);
        if (G && Rx(eq).lcAnchor && P.hand.length <= 1 && typeof r.generic === 'number') return { ...r, generic: Math.max(0, r.generic - 2) };
        return r;
    };
    const cb = canBlock;
    canBlock = function (b, atk) { if (atk && atk.lcUnblockable === G.turn) return false; if (atk && atk.lcSpiritsOnly === G.turn && !hasType(b, 'Spirit')) return false; return cb.apply(this, arguments); };
    const cs = canCastNow;
    canCastNow = function (P, o) {
        if (G && o && o.card && Rx(o).lcTapVamp && !P.bf.some(x => hasType(x, 'Vampire') && isCreature(x) && !x.tapped)) return false;
        if (G && o && P.hand.includes(o) && hasType(o, 'Merfolk') && !Rx(o).flash && mine2('lcMerfolkFlash').some(x => x.owner === P.i)) { const R0 = Rx(o); R0.flash = true; try { return cs.apply(this, arguments); } finally { R0.flash = false; } }
        return cs.apply(this, arguments);
    };
    const dm = damage;
    damage = function (target, n, src) {
        if (target && target.card && n > 1 && isCreature(target) && hasType(target, 'Dinosaur') && G.pipDamageNoLc !== true && mine2('lcAltisaur').some(x => x.owner === target.owner && x !== target)) { n = 1; }
        return dm.apply(this, arguments);
    };
    const tc = topCastOk;
    topCastOk = function (P, o) { if (tc.apply(this, arguments)) return true; return !!o && P.library[P.library.length - 1] === o && hasType(o, 'Merfolk') && Rx(o).kind !== 'land' && mine2('lcMihail').some(x => x.owner === P.i); };
    const cao = castAsOk;
    castAsOk = function (P, o, mode) {
        if (mode === 'goCoram' && o && G && P.gy.includes(o)) {
            if (Rx(o).lcIndomitable && P.bf.filter(x => x.tapped && (hasType(x, 'Pirate') || hasType(x, 'Vehicle'))).length >= 3) return true;
            if (Rx(o).lcOathsworn && (P.gainedTurn === G.turn)) return true;
        }
        if (mode === 'retrace' && o && P.gy.includes(o) && (hasType(o, 'Merfolk') || hasType(o, 'Druid')) && Rx(o).kind !== 'land' && P.hand.some(x => Rx(x).kind === 'land') && mine2('lcHistorian').some(x => x.owner === P.i)) return true;
        return cao.apply(this, arguments);
    };
}
// -------- entering effects, casting, activation --------
{
    const pb = putOntoBattlefield;
    putOntoBattlefield = function (P, o, tapped) {
        const r = pb.apply(this, arguments);
        if (o && o.card && onBf(o.uid)) {
            if (Rx(o).lcZegana) { const g = Math.max(0, ...P.bf.filter(x => x !== o && isCreature(x)).map(pow)); if (g > 0) addEtbCounters(o, g); }
            if (isCreature(o) && hasType(o, 'Wizard') && mine2s('lcSage').some(x => x.owner === P.i && x !== o)) addEtbCounters(o, 1);
        }
        return r;
    };
    function mine2s(flag) { return permsBy(flag, x => !!Rx(x)[flag] && !lostAbilities(x)); }
    const cs = castSpell;
    castSpell = async function (P, o) {
        if (o && o.card && Rx(o).lcTapVamp) { const pool = P.bf.filter(x => hasType(x, 'Vampire') && isCreature(x) && !x.tapped); const v = pool.length > 1 && otcHuman(P) ? await pickCard(P, pool, `${o.card.name}: tap an untapped Vampire you control`, { required: true }) : pool.sort((a, b) => creatureValue(a) - creatureValue(b))[0]; if (!v) return false; v.tapped = true; fire('tapped', { o: v }); }
        if (o && o.card && Rx(o).lcMigration) { /* reveals a Dinosaur card from hand when able, else {1} is added to the cost (costOf) */ }
        const r = await cs.apply(this, arguments);
        return r;
    };
    const ac = activate;
    activate = async function (P, o, a, presetTarget, presetX) {
        try {
            const r = await ac.apply(this, arguments);
            if (r !== false && a && a.effects && !a.effects.every(e => e.t === 'addMana') && !a.loyalty && a.crew === undefined) fire('activated', { o, P });
            return r;
        } finally { G.actTarget = null; }
    };
    // Port Razer: can't attack a player it has already attacked this turn; Kopala etc. need no hook
    const cc = cmdCantAttack;
    cmdCantAttack = function (o) {
        if (G && o && o.card && Rx(o).lcRazer && o.lcAttacked && o.lcAttacked.turn === G.turn && ctrl(o) && foes(ctrl(o)).every(F => o.lcAttacked.set.includes(F.i))) return true;
        return cc.apply(this, arguments);
    };
    const f1 = fire;
    fire = function (ev, ctx) {
        if (ev === 'attacks' && ctx && ctx.list) ctx.list.filter(x => Rx(x).lcRazer).forEach(x => { try { const D = atkDef(x); x.lcAttacked = x.lcAttacked && x.lcAttacked.turn === G.turn ? x.lcAttacked : { turn: G.turn, set: [] }; if (D && !x.lcAttacked.set.includes(D.i)) x.lcAttacked.set.push(D.i); } catch (er) { /* no defender yet */ } });
        return f1.apply(this, arguments);
    };
}
function lcDiscover(P, x, src) {
    const seen = []; let hit = null;
    while (P.library.length) { const c = P.library.pop(); if (!/\bLand\b/.test(c.card.type) && (c.card.cmc || 0) <= x) { hit = c; break; } seen.push(c); P.exile.push(c); }
    log(`${P.name} discovers ${x}${hit ? `: ${hit.card.name}` : ' and finds nothing'}.`);
    return { hit, seen };
}
async function lcDiscoverDo(P, x, src) {
    const { hit, seen } = lcDiscover(P, x, src);
    if (hit) {
        const cast = otcHuman(P) ? await askYes(P, `${src.card.name}: cast ${hit.card.name} without paying its mana cost?`, { card: hit.card, yes: 'Cast it', no: 'Put it in hand' }) : true;
        P.exile.push(hit); let ok = false;
        if (cast) ok = await castFreeFrom(P, hit);
        if (!ok) { pull(P.exile, hit); P.hand.push(hit); }
    }
    seen.forEach(c => pull(P.exile, c)); P.library.unshift(...shuffle(seen.slice()));
}
const lcPickOpp = P => foes(P).slice().sort((a, b) => b.life - a.life)[0] || P;
Object.assign(PRE_CMD, {
    async lc_warkite(P, src) { return null; },
    async lc_recruiter(P, src) { const pool = allPerms().filter(x => isCreature(x) && x.owner !== P.i && slLegal(P, x)); return pool.length ? (await pickCard(P, pool, `${src.card.name}: gain control of target creature until end of turn`, { required: true })) : null; },
    async lc_merchant(P, src) { const pool = allPerms().filter(x => isCreature(x) && slLegal(P, x)); return pool.length ? (await pickCard(P, pool, `${src.card.name}: tap up to one target creature`, { optional: true }) || null) : null; },
    async lc_beckett(P, src) { const hurt = foes(P).filter(F => P.bf.filter(x => hasType(x, 'Pirate') && x.hitTurn && x.hitTurn.turn === G.turn && x.hitTurn.players.includes(F.i)).length >= 3); const pool = allPerms().filter(x => !/\bLand\b/.test(x.card.type) && hurt.some(F => F.i === x.owner) && slLegal(P, x)); return pool.length ? (await pickCard(P, pool, `${src.card.name}: gain control of target nonland permanent`, { required: true })) : null; },
    async lc_ghost(P, src) { const pool = G.players.flatMap(X => gsT(X.gy).filter(lcFromGyOrDiscard)); return pool.length ? (await pickCard(P, pool, `${src.card.name}: put a discarded or milled card into its owner's hand`, { optional: true }) || null) : null; },
    async lc_rubble(P, src) { const pool = gsT(P.gy).filter(c => lcCreatureCard(c) && src.chosenType && new RegExp(`\\b${src.chosenType}\\b`).test(c.card.type)); return pool.length ? (await pickCard(P, pool, `${src.card.name}: return target creature card of the chosen type`, { optional: true }) || null) : null; },
    async lc_choir(P, src) { if (lcPowers(P) < 3) return null; const pool = gsT(P.gy).filter(c => (c.card.cmc || 0) <= 3 && !/\bInstant\b|\bSorcery\b/.test(c.card.type)); return pool.length ? (await pickCard(P, pool, `${src.card.name}: return target permanent card with mana value 3 or less`, { required: true })) : null; },
    async lc_necromancer(P, src) { const pool = gsT(P.gy).filter(c => lcCreatureCard(c) && (/\bVampire\b|\bWizard\b/.test(c.card.type))); return pool.length ? (await pickCard(P, pool, `${src.card.name}: return target Vampire or Wizard creature card`, { optional: true }) || null) : null; },
    async lc_sorinUlt(P, src) { const out = []; let pool = allPerms().filter(x => (isCreature(x) || isPlaneswalker(x)) && x !== src && slLegal(P, x)); for (let k = 0; k < 3 && pool.length; k++) { const c = await pickCard(P, pool, `${src.card.name}: destroy up to three target creatures and/or other planeswalkers (${k + 1} of 3; skip to stop)`, { optional: true }); if (!c) break; out.push(c.uid); pool = pool.filter(x => x !== c); } return out; },
    async lc_ruinous(P, src) { const a = allPerms().filter(x => (/\bArtifact\b/.test(x.card.type) || /\bEnchantment\b/.test(x.card.type)) && slLegal(P, x)); const c = P.bf.filter(isCreature); if (!a.length || !c.length) return null; const A = await pickCard(P, a, `${src.card.name}: exile target artifact or enchantment`, { required: true }); const C = await pickCard(P, c, `${src.card.name}: put counters on target creature you control`, { required: true }); return A && C ? { a: A.uid, c: C.uid } : null; },
    async lc_singer(P, src) { return null; },
    async lc_reejerey(P, src) { const pool = allPerms().filter(x => slLegal(P, x)); return pool.length ? (await pickCard(P, pool, `${src.card.name}: tap or untap target permanent`, { optional: true }) || null) : null; },
    async lc_scavenger(P, src) { const pool = G.players.flatMap(X => gsT(X.gy)); return pool.length ? (await pickCard(P, pool, `${src.card.name}: exile target card from a graveyard`, { optional: true }) || null) : null; },
    async lc_bronzebeak(P, src) { return null; },
    async lc_imitator(P, src) { const pool = P.bf.filter(x => x !== src && hasType(x, 'Dinosaur') && isCreature(x)); return pool.length ? (await pickCard(P, pool, `${src.card.name}: become a copy of another target Dinosaur you control`, { optional: true }) || null) : null; },
    async lc_scion(P, src) { return null; },
    async lc_raptors(P, src) { return null; },
    async lc_xolatoyac(P, src) { return null; },
    async lc_nicanzilLand(P, src) { return null; }
});
Object.assign(AI_PRE, {
    lc_recruiter: (P, src) => allPerms().filter(x => isCreature(x) && x.owner !== P.i).sort((a, b) => creatureValue(b) - creatureValue(a))[0] || null,
    lc_merchant: (P, src) => allPerms().filter(x => isCreature(x) && x.owner !== P.i).sort((a, b) => creatureValue(b) - creatureValue(a))[0] || null,
    lc_beckett: (P, src) => { const hurt = foes(P).filter(F => P.bf.filter(x => hasType(x, 'Pirate') && x.hitTurn && x.hitTurn.turn === G.turn && x.hitTurn.players.includes(F.i)).length >= 3); return allPerms().filter(x => !/\bLand\b/.test(x.card.type) && hurt.some(F => F.i === x.owner)).sort((a, b) => permValue(b) - permValue(a))[0] || null; },
    lc_ghost: (P, src) => G.players.flatMap(X => gsT(X.gy).filter(lcFromGyOrDiscard)).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] || null,
    lc_rubble: (P, src) => gsT(P.gy).filter(c => lcCreatureCard(c) && src.chosenType && new RegExp(`\\b${src.chosenType}\\b`).test(c.card.type)).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] || null,
    lc_choir: (P, src) => lcPowers(P) < 3 ? null : gsT(P.gy).filter(c => (c.card.cmc || 0) <= 3 && !/\bInstant\b|\bSorcery\b/.test(c.card.type)).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] || null,
    lc_necromancer: (P, src) => gsT(P.gy).filter(c => lcCreatureCard(c) && /\bVampire\b|\bWizard\b/.test(c.card.type)).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] || null,
    lc_sorinUlt: (P, src) => allPerms().filter(x => (isCreature(x) || isPlaneswalker(x)) && x !== src && x.owner !== P.i).sort((a, b) => permValue(b) - permValue(a)).slice(0, 3).map(x => x.uid),
    lc_ruinous: (P, src) => { const a = allPerms().filter(x => (/\bArtifact\b/.test(x.card.type) || /\bEnchantment\b/.test(x.card.type))).sort((x, y) => (y.card.cmc || 0) - (x.card.cmc || 0))[0]; const c = P.bf.filter(isCreature).sort((x, y) => creatureValue(y) - creatureValue(x))[0]; return a && c ? { a: a.uid, c: c.uid } : null; },
    lc_reejerey: (P, src) => P.bf.find(x => x.tapped) || null,
    lc_scavenger: (P, src) => G.players.filter(X => X.i !== P.i).flatMap(X => gsT(X.gy)).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] || null,
    lc_imitator: (P, src) => P.bf.filter(x => x !== src && hasType(x, 'Dinosaur') && isCreature(x) && creatureValue(x) > creatureValue(src) + 1).sort((a, b) => creatureValue(b) - creatureValue(a))[0] || null
});
Object.assign(CMD, {
    pip_noop() {},
    async lc_bygone(P, e, t, src) { const item = G.stack.find(it => it.kind === 'spell' && it.o === src); if (!item) return; log(`${src.card.name}: descend 8 - copy it twice.`); for (let k = 0; k < 2; k++) await copySpellItem(P, item, { retarget: true }); },
    lc_treasure2(P) { for (let i = 0; i < 2; i++) { const t = makeArtifactToken(P, 'treasure'); t.tapped = true; } },
    lc_treasure(P) { makeArtifactToken(P, 'treasure'); },
    lc_treasureTapped(P) { const t = makeArtifactToken(P, 'treasure'); t.tapped = true; },
    lc_negotiator(P, e, t, src) {
        let n = 0; G.players.filter(X => !X.out).forEach(X => { const c = X.library[X.library.length - 1]; if (c) { log(`${X.name} reveals ${c.card.name}.`); if (!/\bLand\b/.test(c.card.type)) n++; } });
        for (let i = 0; i < n; i++) makeArtifactToken(P, 'map'); G.players.filter(X => !X.out).forEach(X => drawCards(X, 1));
    },
    lc_skeleton(P) { otcMakeTok(P, lcSkeletonTok()); },
    lc_bombardiers(P, e, t, src) { const T = t && (t.o || t.p); if (T) damage(T, 2 + (G.lastSacMv || 0), src); },
    async lc_anchor(P, e, t, src) {
        drawCards(P, 2);
        const pirates = P.hand.filter(c => /\bPirate\b/.test(c.card.type));
        if (pirates.length) { const pk = otcHuman(P) ? await pickCard(P, pirates, `${src.card.name}: discard a Pirate card instead of two cards? (skip to discard two)`, { optional: true }) : pirates[0]; if (pk) { otcDiscard(P, pk); return; } }
        for (let i = 0; i < 2 && P.hand.length; i++) { const d = otcHuman(P) ? await pickCard(P, P.hand, `${src.card.name}: discard a card (${i + 1} of 2)`, { required: true }) : P.hand.slice().sort((a2, b2) => aiKeepValue(P, a2) - aiKeepValue(P, b2))[0]; if (d) otcDiscard(P, d); }
    },
    lc_timestream(P, e, t, src) { applyEffect(P, { t: 'extraTurn' }, null, src); },
    lc_warkite(P, e, t, src) { const T = t && t.o; if (T && onBf(T.uid)) { T.lcWarkite = G.turn; permVer++; log(`${T.card.name} loses all abilities and becomes 0/1 until end of turn.`); } },
    async lc_captain(P, e, t, src) { const plan = planPayment(P, parseCost('{2}')); if (!plan) return; if (otcHuman(P) && !(await askYes(P, `${src.card.name}: pay {2} to create a 2/2 Pirate with menace?`, { card: src.card, yes: 'Pay {2}', no: 'No' }))) return; plan.forEach(s => tapSource(P, s)); otcMakeTok(P, lcPirateTok()); },
    lc_recruiter(P, e, t, src) {
        const sel = slPre('lc_recruiter'); const T = sel && sel.v ? onBf(sel.v.uid || sel.v) : null; if (!T) return;
        pipSteal(P, T, null); T.tapped = false; T.addedTypes = T.addedTypes || []; if (!T.addedTypes.includes('Pirate')) T.addedTypes.push('Pirate');
    },
    lc_razer(P, e, t, src) { P.bf.filter(isCreature).forEach(x => { x.tapped = false; }); G.extraCombat = (G.extraCombat || 0) + 1; log('There is an additional combat phase after this phase.'); },
    lc_beckett(P, e, t, src) { const sel = slPre('lc_beckett'); const T = sel && sel.v ? onBf(sel.v.uid || sel.v) : null; if (!T) return; pull(G.players[T.owner].bf, T); T.realOwner = T.realOwner ?? T.owner; T.owner = P.i; P.bf.push(T); permVer++; log(`${P.name} gains control of ${T.card.name}.`); },
    async lc_narfiI(P, e, t, src) { G.players.filter(X => !X.out).forEach(X => doMill(X, 4)); src.lcExiled = src.lcExiled || []; for (const X of G.players.filter(x => !x.out)) { const pool = X.gy.filter(c => lcCreatureCard(c) || /\bPlaneswalker\b/.test(c.card.type)); if (!pool.length) continue; const c = otcHuman(P) ? await pickCard(P, pool, `${src.card.name}: exile a creature or planeswalker card from ${X.name}'s graveyard`, { optional: true }) : pool.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0]; if (c) { pull(X.gy, c); X.exile.push(c); src.lcExiled.push(c); log(`${src.card.name} exiles ${c.card.name}.`); } } },
    lc_narfiII(P, e, t, src) { (src.lcExiled || []).forEach(c => { const H = G.players.find(X => X.exile.includes(c)); if (H) { c.owner = P.i; c.realOwner = c.realOwner ?? H.i; c.playUntil = G.turn; c.anyMana = true; } }); },
    lc_sacSelf(P, e, t, src) { if (onBf(src.uid)) { fire('sacrificed', { o: src }); dieOrLeave(src, 'gy'); } },
    lc_deckhand(P, e, t, src) { const T = t && t.o; if (T && onBf(T.uid)) T.lcSpiritsOnly = G.turn; },
    lc_ghost(P, e, t, src) { const sel = slPre('lc_ghost'); const c = sel && sel.v ? sel.v : null; if (!c) return; const H = G.players.find(X => gsT(X.gy).includes(c)); if (!H || !lcFromGyOrDiscard(c)) return; pull(H.gy, c); G.players[c.realOwner ?? c.owner].hand.push(c); log(`${c.card.name} returns to its owner's hand.`); },
    lc_merchant(P, e, t, src) { const sel = slPre('lc_merchant'); const T = sel && sel.v ? onBf(sel.v.uid || sel.v) : null; if (!T) return; T.tapped = true; T.lcFrozenBy = src.uid; log(`${T.card.name} is tapped and doesn't untap while ${src.card.name} is controlled.`); },
    lc_icon(P, e, t, src) {
        const top = []; for (let i = 0; i < 3 && P.library.length; i++) top.push(P.library.pop()); const ty = src.chosenType;
        const opts = top.filter(c => lcCreatureCard(c) && ty && new RegExp(`\\b${ty}\\b`).test(c.card.type)); let pick = null;
        if (opts.length) pick = opts.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
        if (pick) { P.hand.push(pick); log(`${P.name} reveals ${pick.card.name} and puts it into their hand.`); }
        P.library.unshift(...shuffle(top.filter(c => c !== pick)));
    },
    lc_boon(P, e, t, src) { const ty = src.chosenType; const pool = P.bf.filter(x => isCreature(x) && ty && hasType(x, ty)); if (!pool.length) return; const T = otcHuman(P) && pool.length > 1 ? null : pool.sort((a, b) => creatureValue(b) - creatureValue(a))[0]; if (T) { T.ctr.divinity = (T.ctr.divinity || 0) + 1; } else if (otcHuman(P)) return pickCard(P, pool, `${src.card.name}: put a divinity counter on a creature of the chosen type`, { required: true }).then(c => { if (c) c.ctr.divinity = (c.ctr.divinity || 0) + 1; }); },
    lc_etchings(P, e, t, src) { const T = t && t.o; if (T && onBf(T.uid)) { T.tkw = T.tkw || []; T.tkw.push('indestructible'); } },
    async lc_rubble(P, e, t, src) { const sel = slPre('lc_rubble'); const c = sel && sel.v ? sel.v : null; if (!c || !gsT(P.gy).includes(c)) return; pull(P.gy, c); putOntoBattlefield(P, c, false); c.ctr.finality = 1; },
    // ---- Blood Rites ----
    async lc_conqueror(P, e, t, src) { const x = G.ctxObj || G.lastMade; if (!x || !onBf(x.uid)) return; const O = G.players[x.owner]; let tap = false; if (otcHuman(O)) tap = await askYes(O, `${src.card.name}: tap ${x.card.name}? (If you don't, ${P.name} creates a 1/1 Vampire with lifelink.)`, { card: src.card, yes: 'Tap it', no: "Don't" }); else tap = !!(isCreature(x) && creatureValue(x) < 3); if (tap) { x.tapped = true; fire('tapped', { o: x }); log(`${O.name} taps ${x.card.name}.`); } else otcMakeTok(P, lcVampTok()); },
    lc_choir(P, e, t, src) { const sel = slPre('lc_choir'); const c = sel && sel.v ? sel.v : null; if (!c || !gsT(P.gy).includes(c) || lcPowers(P) < 3) return; pull(P.gy, c); putOntoBattlefield(P, c, false); },
    async lc_promise(P, e, t, src) { const pool = P.bf.filter(x => isCreature(x) && !hasType(x, 'Demon')); if (!pool.length) return; const f = otcHuman(P) ? await (async () => { if (!(await askYes(P, `${src.card.name}: sacrifice a non-Demon creature to populate?`, { card: src.card, yes: 'Sacrifice', no: 'No' }))) return null; return pickCard(P, pool, `${src.card.name}: sacrifice which creature?`, { required: true }); })() : pool.filter(x => x.token || creatureValue(x) < 3)[0]; if (!f) return; fire('sacrificed', { o: f }); dieOrLeave(f, 'gy'); await settle(); applyEffect(P, { t: 'populate' }, null, src); },
    lc_dusk(P, e, t, src) { const n = P.bf.filter(x => hasType(x, 'Vampire')).length; drawCards(P, n); otcNoLife(P, n); },
    lc_cordial(P, e, t, src) { P.bf.filter(x => hasType(x, 'Vampire') && isCreature(x)).forEach(x => putCounters(x, 1, src)); },
    lc_glassHeart(P, e, t, src) { foes(P).forEach(F => otcNoLife(F, 13)); gainLifeFor(P, 13); },
    async lc_newBlood(P, e, t, src) {
        const T = t && t.o; if (!T || !onBf(T.uid)) return;
        pull(G.players[T.owner].bf, T); T.realOwner = T.realOwner ?? T.owner; T.owner = P.i; P.bf.push(T); permVer++; T.sick = true;
        const subs = (T.card.type.split(' — ')[1] || '').split(' ').filter(w => w && w !== 'Vampire'); let pick = null;
        if (subs.length) pick = otcHuman(P) && subs.length > 1 ? subs[await askMode(P, `${src.card.name}: replace which creature type with Vampire?`, subs)] : subs[0];
        if (pick) { T.pipOrig = T.pipOrig || T.card; const nc = { ...T.card, id: `${T.card.id}-vamp`, type: T.card.type.replace(new RegExp(`\\b${pick}\\b`), 'Vampire'), text: String(T.card.text || '').replace(new RegExp(`\\b${pick}\\b`, 'g'), 'Vampire') }; delete nc._r; T.card = nc; permVer++; }
        log(`${P.name} gains control of ${T.card.name}${pick ? ` (${pick} becomes Vampire)` : ''}.`);
    },
    lc_patron(P, e, t, src) { const x = G.ctxObj; if (x) { const H = G.players.find(X => X.gy.includes(x)); if (H) { pull(H.gy, x); H.exile.push(x); log(`${x.card.name} is exiled.`); } } P.bf.filter(v => hasType(v, 'Vampire') && isCreature(v)).forEach(v => putCounters(v, 1, src)); },
    lc_seeker(P, e, t, src) { const n = (G.attackers || []).map(u => onBf(u)).filter(x => x && x.owner === P.i && hasType(x, 'Vampire')).length; for (let i = 0; i < n; i++) { foes(P).forEach(F => otcNoLife(F, 1)); gainLifeFor(P, 1); } },
    async lc_timothar(P, e, t, src) {
        const x = G.ctxObj; if (!x) return; const plan = planPayment(P, parseCost('{1}')); if (!plan) return; if (otcHuman(P) && !(await askYes(P, `${src.card.name}: pay {1} and exile ${x.card.name} to create a Bat?`, { card: src.card, yes: 'Pay {1}', no: 'No' }))) return;
        const H = G.players.find(X => X.gy.includes(x)); if (!H) return; plan.forEach(s => tapSource(P, s)); pull(H.gy, x); H.exile.push(x); const bat = otcMakeTok(P, lcBatTok()); bat.lcReturn = x; log(`${src.card.name} exiles ${x.card.name} and creates a Bat.`);
    },
    lc_batReturn(P, e, t, src) { const c = src.lcReturn; if (onBf(src.uid)) { fire('sacrificed', { o: src }); dieOrLeave(src, 'gy'); } const H = c && G.players.find(X => X.exile.includes(c)); if (H) { pull(H.exile, c); putOntoBattlefield(G.players[c.owner], c, true); log(`${c.card.name} returns to the battlefield tapped.`); } },
    lc_sorinEmblem(P) { P.lcEmblem = (P.lcEmblem || 0) + 1; log(`${P.name} gets an emblem: creatures you control get +1/+0.`); },
    lc_sorinUlt(P, e, t, src) { const sel = slPre('lc_sorinUlt'); const ids = sel && sel.v ? sel.v : []; const back = []; ids.forEach(u => { const x = onBf(u); if (!x) return; const H = G.players[x.owner]; destroy(x, src.card.name); if (!x.token && H.gy.includes(x)) back.push({ x, H }); }); back.forEach(({ x, H }) => { if (H.gy.includes(x)) { pull(H.gy, x); putOntoBattlefield(P, x, false); log(`${x.card.name} returns under ${P.name}'s control.`); } }); },
    lc_bladeBloodchief(P, e, t, src) { const h = onBf(src.attachedTo); if (h) putCounters(h, hasType(h, 'Vampire') ? 2 : 1, src); },
    lc_necromancer(P, e, t, src) { const sel = slPre('lc_necromancer'); const c = sel && sel.v ? sel.v : null; if (!c || !gsT(P.gy).includes(c)) return; pull(P.gy, c); putOntoBattlefield(P, c, false); },
    lc_aristocrat(P, e, t, src) { P.bf.filter(x => hasType(x, 'Vampire') && isCreature(x)).forEach(x => putCounters(x, 1, src)); },
    // ---- Explorers ----
    lc_xolatoyac(P, e, t, src) { const T = t && t.o; if (T && onBf(T.uid)) { T.ctr.flood = (T.ctr.flood || 0) + 1; log(`${T.card.name} gets a flood counter and is an Island.`); } },
    lc_untapCounters(P) { P.bf.filter(x => x.tapped && (x.counters !== 0 || Object.values(x.ctr || {}).some(v => v > 0))).forEach(x => { x.tapped = false; }); },
    lc_singer(P, e, t, src) { const T = t && t.o; if (T && onBf(T.uid) && T !== src) { T.ctr.shield = (T.ctr.shield || 0) + 1; log(`${T.card.name} gets a shield counter.`); } },
    lc_levelUp(P, e, t, src) { src.ctr.level = (src.ctr.level || 0) + 1; permVer++; log(`${src.card.name} gets a level counter (${src.ctr.level}).`); },
    async lc_mihail(P, e, t, src) { const plan = planPayment(P, parseCost('{1}')); if (!plan) return; if (otcHuman(P) && !(await askYes(P, `${src.card.name}: pay {1} to create a 1/1 Merfolk?`, { card: src.card, yes: 'Pay {1}', no: 'No' }))) return; plan.forEach(s => tapSource(P, s)); otcMakeTok(P, lcMerfolkTok(false)); },
    lc_ruinous(P, e, t, src) { const sel = slPre('lc_ruinous'); const v = sel && sel.v; if (!v) return; const a = onBf(v.a), c = onBf(v.c); if (!a || !c) return; const mv = a.card.cmc || 0; leaveBattlefield(a, 'exile'); if (mv > 0) putCounters(c, mv, src); },
    lc_kumenaUnblock(P, e, t, src) { src.lcUnblockable = G.turn; },
    lc_kumenaCtr(P, e, t, src) { P.bf.filter(x => hasType(x, 'Merfolk') && isCreature(x)).forEach(x => putCounters(x, 1, src)); },
    lc_zeganaDraw(P, e, t, src) { drawCards(P, Math.max(0, pow(src))); },
    lc_waters(P) { otcMakeTok(P, lcMerfolkTok(true)); },
    lc_reejerey(P, e, t, src) { const sel = slPre('lc_reejerey'); const T = sel && sel.v ? onBf(sel.v.uid || sel.v) : null; if (!T) return; T.tapped = !T.tapped; log(`${T.card.name} is ${T.tapped ? 'tapped' : 'untapped'}.`); },
    async lc_nicanzilLand(P, e, t, src) { const lands = P.hand.filter(c => Rx(c).kind === 'land'); if (!lands.length) return; const c = otcHuman(P) ? await pickCard(P, lands, `${src.card.name}: put a land card from your hand onto the battlefield tapped`, { optional: true }) : lands[0]; if (c) { pull(P.hand, c); putOntoBattlefield(P, c, true); } },
    // ---- Veloci-Ramp-Tor ----
    pip_noop2() {},
    lc_bronzebeak(P, e, t, src) {
        const x = G.curX || 0; const pool = G.players.flatMap(X => X.exile.filter(c => c.exiledBy === src.uid && (c.card.cmc || 0) === x)); if (!pool.length) return;
        const c = pool[0]; const H = G.players.find(X => X.exile.includes(c)); pull(H.exile, c); delete c.exiledBy; G.players[c.owner].gy.push(c); gainLifeFor(P, x);
    },
    lc_raptors(P, e, t, src) { const T = t && (t.o || t.p); if (!T || (T.card && hasType(T, 'Dinosaur'))) return; damage(T, G.lcDmg || 0, G.lastDinoSrc || src); },
    async lc_egg(P, e, t, src) { const x = Number(src.card.toughness) || 0; if (otcHuman(P) && !(await askYes(P, `${src.card.name}: discover ${x}?`, { card: src.card, yes: 'Discover', no: 'No' }))) return; await lcDiscoverDo(P, x, src); },
    lc_scion(P, e, t, src) { const D = (src.hitTurn && src.hitTurn.players && G.players[src.hitTurn.players[src.hitTurn.players.length - 1]]) || lcPickOpp(P); const pool = D.bf.filter(x => /\bArtifact\b/.test(x.card.type) || /\bEnchantment\b/.test(x.card.type)); if (!pool.length) return; const T = pool.sort((a, b) => permValue(b) - permValue(a))[0]; destroy(T, src.card.name); },
    lc_imitator(P, e, t, src) { const sel = slPre('lc_imitator'); const c = sel && sel.v ? onBf(sel.v.uid || sel.v) : null; if (!c || !onBf(src.uid)) return; src.copyOf = src.copyOf || src.card; src.card = { ...c.card, id: `${c.card.id}-imit${uidSeq++}`, name: src.copyOf.name, text: `${c.card.text || ''}\nWhenever ~ attacks, you may have it become a copy of another target Dinosaur you control, except its name is ~ and it has this ability.`.trim() }; delete src.card._r; permVer++; log(`${src.copyOf.name} becomes a copy of ${c.card.name}.`); },
    async lc_scavenger(P, e, t, src) { const sel = slPre('lc_scavenger'); const c = sel && sel.v ? sel.v : null; if (!c) return; const H = G.players.find(X => gsT(X.gy).includes(c)); if (!H) return; pull(H.gy, c); H.exile.push(c); log(`${src.card.name} exiles ${c.card.name}.`); if (lcCreatureCard(c)) gainLifeFor(P, 2); else { src.tp += 1; src.tq += 1; } },
    async lc_path(P, e, t, src) {
        const top = P.library[P.library.length - 1]; if (!top) return; log(`${P.name} reveals ${top.card.name}.`);
        const sh = lcCreatureCard(top) && P.bf.some(x => isCreature(x) && (top.card.type.split(' — ')[1] || '').split(' ').some(w => w && hasType(x, w)));
        if (sh) { const yes = otcHuman(P) ? await askYes(P, `${src.card.name}: cast ${top.card.name} without paying its mana cost?`, { card: top.card, yes: 'Cast it', no: 'Put on the bottom' }) : true; if (yes) { const ok = await castFreeFrom(P, top); if (ok) return; } }
        P.library.pop(); P.library.unshift(top); log(`${top.card.name} goes to the bottom of the library.`);
    },
    lc_armasaur(P, e, t, src) { drawCards(P, 1); },
    lc_huntmaster(P, e, t, src) { const T = t && t.o; if (T && onBf(T.uid) && hasType(T, 'Dinosaur')) { T.tkw = T.tkw || []; T.tkw.push('haste'); T.sick = false; } }
});
// Quartzwood Crasher: after combat damage, X/X Dinosaur Beast with trample for the damage trampling creatures dealt to a player; Wayta: damage-triggered abilities trigger again
{
    const f0 = fire;
    fire = function (ev, ctx) {
        if (ev === 'cast' && ctx && ctx.o && ctx.P && Rx(ctx.o).lcBygone && ctx.P.gy.filter(c => /\b(Artifact|Creature|Enchantment|Land|Planeswalker|Battle)\b/.test(c.card.type)).length >= 8) { (G.trigQ = G.trigQ || []).push({ P: ctx.P, o: ctx.o, effects: [cmd('lc_bygone')] }); }
        if (ev === 'dealtDamage' && ctx && ctx.o) G.lastDinoSrc = G.lastDinoSrc || null;
        if (ev === 'playerDamaged' && ctx && ctx.P && G.inCombatDamage && ctx.src && ctx.src.card && has(ctx.src, 'trample')) { const k = ctx.src.owner + ':' + ctx.P.i + ':' + G.turn; G.lcTramplers = G.lcTramplers || {}; const rec = G.lcTramplers[k] = G.lcTramplers[k] || { n: 0, owner: ctx.src.owner, to: ctx.P.i, turn: G.turn }; rec.n += ctx.n; }
        const r = f0.apply(this, arguments);
        if (ev === 'dealtDamage' && ctx && ctx.o && G && permsBy('lcWayta', x => !!Rx(x).lcWayta && !lostAbilities(x)).some(x => x.owner === ctx.o.owner)) {
            // the triggered abilities of permanents its controller controls that were caused by that damage trigger once more
            if (!G.lcWaytaBusy) { G.lcWaytaBusy = true; try { f0.call(this, ev, { ...ctx, lcWayta: true }); } finally { G.lcWaytaBusy = false; } }
        }
        return r;
    };
    const dd = fireMain2;
    fireMain2 = function () {
        if (G && G.lcTramplers) { Object.values(G.lcTramplers).filter(r => r.turn === G.turn && r.n > 0).forEach(rec => { const P = G.players[rec.owner]; if (P && !P.out && permsBy('lcCrasher', x => !!Rx(x).lcCrasher && !lostAbilities(x)).some(x => x.owner === P.i)) { const tok = otcMakeTok(P, otcTokCard('Dinosaur Beast', 'Token Creature — Dinosaur Beast', rec.n, rec.n, ['G'], 'Trample')); log(`${P.name} creates a ${rec.n}/${rec.n} Dinosaur Beast with trample.`); } rec.n = 0; }); }
        return dd.apply(this, arguments);
    };
}
