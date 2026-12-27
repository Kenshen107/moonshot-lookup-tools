// Spellslinger Duels - Wilds of Eldraine Commander decks (WOC), 2026-12-24. CMD ids start with wc_. Rules pack: rules/woc1.js. Test: tests/suites/woc1.js.
// Uses helpers from 15zz-ltc1.js (ltPre, ltLive, ltCastSpell, ltAttackers, ltX), 15zz-otc1.js (otcHuman, otcTokCard, otcMakeTok, otcGrant, otcCastFree), 15zz-mkc1.js (mkPlayerPick, mkUntilNext).
const wcIsAura = c => !!c && !!c.card && /\bAura\b/.test(c.card.type);
const wcCreatures = P => P.bf.filter(isCreature);
const wcAuraLegal = c => !!c && Rx(c).isAura && Rx(c).aura && !Rx(c).auraTarget;
const wcAurasOn = o => attachmentsOf(o.uid).filter(a => /\bAura\b/.test(a.card.type));
const wcRoleColors = { Virtuous: ['W'], Royal: ['W'], Monster: ['R'], Sorcerer: ['U'] };
const wcRoleText = { Virtuous: 'Enchant creature\nEnchanted creature gets +1/+1 for each enchantment you control.', Royal: 'Enchant creature\nEnchanted creature gets +1/+1 and has ward {1}.', Monster: 'Enchant creature\nEnchanted creature gets +1/+1 and has trample.', Sorcerer: 'Enchant creature\nEnchanted creature has "Whenever this creature attacks, scry 1."' };
// A Role token attached to a creature: a creature has at most one Role from each player
function wcRole(P, host, kind) {
    if (!host || !onBf(host.uid) || !isCreature(host)) return null;
    attachmentsOf(host.uid).filter(a => a.wcRole && a.owner === P.i).forEach(a => { log(`${a.card.name} is put into its owner's graveyard (a creature has one Role from each player).`); leaveBattlefield(a, 'gy'); });
    const card = { id: `token-role-${uidSeq}`, name: `${kind} Role`, fullName: `${kind} Role token`, cost: '', cmc: 0, type: 'Token Enchantment — Aura Role', text: 'Enchant creature', colors: wcRoleColors[kind], ci: wcRoleColors[kind], img: null, set: 'woe' };
    const tok = makeObj(card, P.i, { token: true }); tok.wcRole = kind; tok.attachedTo = host.uid; P.bf.push(tok); permVer++;
    log(`${P.name} ${you(P) ? 'create' : 'creates'} a ${kind} Role token attached to ${host.card.name}.`);
    fire('enters', { o: tok }); tokenMade(P);
    return tok;
}
// Put an Aura card onto the battlefield attached to a creature (it isn't cast)
function wcAttach(P, aura, host) { putOntoBattlefield(P, aura, false); aura.attachedTo = host.uid; permVer++; log(`${aura.card.name} is attached to ${host.card.name}.`); }
const wcBestOwn = (P, pool) => pool.filter(x => x.owner === P.i).sort((a, b) => creatureValue(b) - creatureValue(a))[0] || pool.sort((a, b) => creatureValue(b) - creatureValue(a))[0] || null;
const wcHitPlayer = src => { const i = (src.wcHitQ || []).shift(); const H = i !== undefined ? G.players[i] : null; return H && !H.out ? H : null; };
BLOCK_FN.wc_noOx = b => !hasType(b, 'Ox');
Object.assign(TRIG_FN, {
    wc_firstOppTurnSpell: (o, ctx) => !!ctx.P && ctx.P.i === o.owner && G.active !== o.owner && !!ctx.P.wcOppCast && ctx.P.wcOppCast.turn === G.turn && ctx.P.wcOppCast.n === 1,
    wc_faeHit: (o, ctx) => {
        const src = ctx.src; if (!src || src.owner !== o.owner || !hasType(src, 'Faerie')) return false;
        const seen = o.wcGrp = o.wcGrp || new Set();
        for (const H of ctx.hit || []) { if (H.i === o.owner || H.out) continue; const key = `${ctx.step}:${H.i}`; if (!seen.has(key)) { seen.add(key); (o.wcHitQ = o.wcHitQ || []).push(H.i); return true; } }
        return false;
    },
    wc_castFaeWizPerm: (o, ctx) => !!ctx.o && !!ctx.P && ctx.P.i === o.owner && !/\b(Instant|Sorcery)\b/.test(ctx.o.card.type) && (hasType(ctx.o, 'Faerie') || hasType(ctx.o, 'Wizard')),
    wc_myFlierAttacks: (o, ctx) => (ctx.list || []).some(x => x.owner === o.owner && isCreature(x) && has(x, 'flying')),
    wc_enchantedHit: (o, ctx) => !!ctx.src && ctx.src.owner === o.owner && isCreature(ctx.src) && wcAurasOn(ctx.src).length > 0,
    wc_selfOrNontokenEnters: (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && isCreature(ctx.o) && (ctx.o === o || !ctx.o.token),
    wc_myAuraOnMine: (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && !!ctx.host && isCreature(ctx.host) && ctx.host.owner === o.owner,
    wc_myAuraEnters: (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && wcIsAura(ctx.o)
});
// -------- trackers, statics, costs --------
{
    const f0 = fire;
    fire = function (ev, ctx) {
        if (G && ctx) {
            if (ev === 'cast' && ctx.P && ctx.o && G.active !== ctx.P.i) ctx.P.wcOppCast = ctx.P.wcOppCast && ctx.P.wcOppCast.turn === G.turn ? { turn: G.turn, n: ctx.P.wcOppCast.n + 1 } : { turn: G.turn, n: 1 };
            if (ev === 'enters' && ctx.o && ctx.o.card && isCreature(ctx.o) && !ctx.o.token && G.wcDups) G.wcDups.filter(d => d.turn === G.turn && ctx.o.owner !== d.P).forEach(d => { const Q = G.players[d.P]; if (Q && !Q.out) { log(`Theoretical Duplication: ${Q.name} create${you(Q) ? '' : 's'} a token copy of ${ctx.o.card.name}.`); tokenCopyOf(Q, ctx.o.card); } });
            if (ev === 'attacks' && ctx.list) ctx.list.forEach(a => {
                attachmentsOf(a.uid).forEach(x => {
                    if (Rx(x).wcGiantInh && !lostAbilities(x)) (G.trigQ = G.trigQ || []).push({ P: G.players[a.owner], o: x, effects: [cmd('wc_giantTrig')] });
                    if (x.wcRole === 'Sorcerer') (G.trigQ = G.trigQ || []).push({ P: G.players[a.owner], o: x, effects: [{ t: 'scry', n: 1 }] });
                });
            });
        }
        return f0.apply(this, arguments);
    };
    const sb = sba;
    sba = function () {
        const r = sb.apply(this, arguments);
        if (G && !G.over && G.players) {
            allPerms().forEach(o => {
                if (wcIsAura(o) && o.attachedTo && o.wcLastHost !== o.attachedTo) { o.wcLastHost = o.attachedTo; const h = onBf(o.attachedTo); if (h) fire('auraAttached', { o, host: h }); }
                if (o.wcOrigCard && o.wcDragon !== G.turn) { o.card = o.wcOrigCard; delete o.wcOrigCard; delete o.wcDragon; }
            });
        }
        return r;
    };
    const ht = hasType;
    hasType = function (o, type) { if (G && o && o.card && type === 'Dragon' && o.wcDragon === G.turn) return true; return ht.apply(this, arguments); };
    const bp = basePT;
    basePT = function (o, which) {
        if (G && o && o.card) {
            if (o.wcDragon === G.turn) return 4;
            if (Rx(o).wcPaladin && !lostAbilities(o)) { const n = wcAurasOn(o).length; if (n === 1) return 3; if (n === 2) return 5; if (n >= 3) return 10; }
        }
        return bp.apply(this, arguments);
    };
    const sbf = staticBuffs;
    staticBuffs = function (o) {
        const b = sbf.apply(this, arguments);
        if (!G || !o || !o.card || !isCreature(o)) return b;
        const R = Rx(o);
        if (R.wcPaladin && !lostAbilities(o)) { const n = wcAurasOn(o).length; if (n >= 2) b.kw.push('vigilance'); if (n >= 3) b.kw.push('trample'); }
        if (o.wcDragon === G.turn && !b.kw.includes('flying')) { /* the flying it had stays */ }
        attachmentsOf(o.uid).forEach(a => {
            if (a.wcRole === 'Virtuous') { const n = allPerms().filter(x => x.owner === a.owner && /\bEnchantment\b/.test(x.card.type)).length; b.p += n; b.q += n; }
            else if (a.wcRole === 'Monster') { b.p += 1; b.q += 1; b.kw.push('trample'); }
            else if (a.wcRole === 'Royal') { b.p += 1; b.q += 1; if (!b.kw.some(k => /^ward:/.test(k))) b.kw.push('ward:1'); }
            const ar = Rx(a);
            if (ar.wcMask && !lostAbilities(a)) { const n = allPerms().filter(x => x !== a && /\bEnchantment\b/.test(x.card.type)).length; b.p += 2 * n; b.q += 2 * n; }
            if (ar.wcCultivation && !lostAbilities(a)) { b.p += 1; b.q += 3; b.kw.push('reach'); }
        });
        return b;
    };
    const mo = manaOf;
    manaOf = function (o) {
        const m = mo.apply(this, arguments);
        if (!m && G && o && o.card && isCreature(o) && attachmentsOf(o.uid).some(a => Rx(a).wcCultivation && !lostAbilities(a))) return { colors: ['G'], n: 2, fixed: true };
        return m;
    };
    const co = costOf;
    costOf = function (P, o) {
        const c = co.apply(this, arguments);
        if (c && G && o && o.card && typeof c.generic === 'number' && G.active !== P.i) { const k = permsBy('wcTithe', x => !!Rx(x).wcTithe && !lostAbilities(x)).filter(x => x.owner === G.active).length; if (k) return { ...c, generic: c.generic + k }; }
        return c;
    };
    const ac = actCost;
    actCost = function (o, a) {
        const m = ac.apply(this, arguments);
        if (!G || !o || !o.card || !a || typeof m.generic !== 'number' || (a.effects || []).some(e => e && e.t === 'addMana')) return m;
        const k = permsBy('wcTithe', x => !!Rx(x).wcTithe && !lostAbilities(x)).filter(x => x.owner === G.active && x.owner !== o.owner).length;
        return k ? { ...m, generic: m.generic + k } : m;
    };
    const us = umbraSave;
    umbraSave = function (o) {
        if (us.apply(this, arguments)) return true;
        if (!G || !o || !o.card) return false;
        if (!permsBy('wcUmb', x => !!Rx(x).wcUmbraMystic && !lostAbilities(x)).some(x => x.owner === o.owner)) return false;
        const a = attachmentsOf(o.uid).find(x => wcIsAura(x)); if (!a) return false;
        o.dmg = 0; o.dt = false; log(`${a.card.name}'s umbra armor (Umbra Mystic) saves ${o.card.name}: ${a.card.name} is destroyed instead.`); dieOrLeave(a, 'gy'); return true;
    };
    const pm = permMatches;
    permMatches = function (o, filter, P) { if (filter === 'wcAnotherAura') return !!o && isCreature(o) && wcAurasOn(o).length > 0; return pm.apply(this, arguments); };
    const cm = cloneMatches;
    cloneMatches = function (x, what, P) { if (what === 'wcOppCreature') return isCreature(x) && x.owner !== P.i; return cm.apply(this, arguments); };
    // Tegwyll's Scouring: flash by tapping three untapped creatures with flying
    const fliers = P => P.bf.filter(x => isCreature(x) && !x.tapped && has(x, 'flying'));
    const normalTiming = P => G.active === P.i && ['main1', 'main2'].includes(G.phase) && G.stack.length === 0;
    const cs = canCastNow;
    canCastNow = function (P, o) {
        if (G && o && o.card && Rx(o).wcScouring && P.hand.includes(o) && !Rx(o).flash && fliers(P).length >= 3) { const R0 = Rx(o); R0.flash = true; try { return cs.apply(this, arguments); } finally { R0.flash = false; } }
        return cs.apply(this, arguments);
    };
    const cst = castSpell;
    castSpell = async function (P, o) {
        if (o && o.card && Rx(o).wcScouring && P.hand.includes(o) && !normalTiming(P) && fliers(P).length >= 3) {
            const pool = fliers(P); const pick = otcHuman(P) ? await ltPickN(P, pool, 3, `${o.card.name}: tap three untapped creatures with flying`) : pool.slice().sort((a, b) => creatureValue(a) - creatureValue(b)).slice(0, 3);
            pick.forEach(x => { x.tapped = true; }); log(`${P.name} tap${you(P) ? '' : 's'} three creatures with flying to cast ${o.card.name} as though it had flash.`);
        }
        return cst.apply(this, arguments);
    };
}
// -------- picks made as a spell is cast or a trigger goes on the stack --------
Object.assign(PRE_CMD, {
    async wc_alelaGoad(P, src) { const H = G.players[(src.wcHitQ || [])[0]]; const pool = H ? H.bf.filter(x => isCreature(x) && !has(x, 'shroud') && !has(x, 'hexproof')) : []; return pool.length ? (await pickCard(P, pool, `${src.card.name}: goad target creature that player controls`, { required: true })) || null : null; },
    async wc_sower(P, src) { const pool = allPerms().filter(x => isCreature(x) && x !== src && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i) && !protFrom(x, src)); return pool.length ? (await pickCard(P, pool, `${src.card.name}: gain control of target creature`, { required: true })) || null : null; },
    async wc_runAway(P, src) {
        const all = allPerms().filter(x => isCreature(x) && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i) && !protFrom(x, src));
        if (new Set(all.map(x => x.owner)).size < 2) return false;
        const a = await pickCard(P, all, `${src.card.name}: choose two target creatures controlled by different players (first)`, { required: true }); if (!a) return false;
        const rest = all.filter(x => x.owner !== a.owner); const b = await pickCard(P, rest, `${src.card.name}: choose the second creature (a different player's)`, { required: true }); if (!b) return false;
        return { a, b };
    },
    async wc_forager(P, src) { const pool = G.players.flatMap(X => gsT(X.gy).filter(c => /\b(Instant|Sorcery)\b/.test(c.card.type) && planPayment(P, { ...parseCost(''), generic: c.card.cmc || 0 }))); return pool.length ? (await pickCard(P, pool, `${src.card.name}: you may pay {X} and cast an instant or sorcery with mana value X from a graveyard`, { optional: true })) || null : null; },
    async wc_ellivere(P, src) { const pool = wcCreatures(P).filter(x => x !== src && !has(x, 'shroud')); return pool.length ? (await pickCard(P, pool, `${src.card.name}: attach a Virtuous Role to another creature you control`, { required: true })) || null : null; },
    async wc_gylwain(P, src) { const i = await askMode(P, `${src.card.name}: choose one`, ['Create a Royal Role token attached to that creature', 'Create a Sorcerer Role token attached to that creature', 'Create a Monster Role token attached to that creature']); return i; },
    async wc_oxDrover(P, src) { const list = foes(P); return list.length ? await mkPlayerPick(P, list, `${src.card.name}: target opponent creates a 2/4 Ox`) : null; },
    async wc_giantTrig(P, src) { const pool = ltAttackers(); return pool.length ? (await pickCard(P, pool, `${src.card.name}: up to one target attacking creature gets a Monster Role`, { optional: true })) || null : null; },
    async wc_syr(P, src) { const pool = wcCreatures(P).filter(x => x !== src); return pool.length ? (await pickCard(P, pool, `${src.card.name}: attach a Monster Role to another creature you control`, { required: true })) || null : null; },
    async wc_warbriar(P, src) { const pool = allPerms().filter(x => isCreature(x) && x.owner !== P.i && !has(x, 'shroud') && !has(x, 'hexproof')); return pool.length ? (await pickCard(P, pool, `${src.card.name}: enchanted creature fights up to one target creature you don't control`, { optional: true })) || null : null; },
    async wc_spectral(P, src) { const pool = gsT(P.gy).filter(c => c !== src && /\b(Aura|Equipment)\b/.test(c.card.type)); return pool.length ? (await pickCard(P, pool, `${src.card.name}: return another target Aura or Equipment card to your hand`, { required: true })) || false : false; },
    async wc_spinner(P, src) { const pool = P.bf.filter(x => /\bLand\b/.test(x.card.type)); return pool.length ? (await pickCard(P, pool, `${src.card.name}: target land you control becomes an Elemental creature`, { required: true })) || false : false; }
});
const wcAssignUn = atk => attachmentsOf(atk.uid).some(a => Rx(a).wcAssignUnblocked && !lostAbilities(a));
const wcFoeBest = P => allPerms().filter(x => isCreature(x) && x.owner !== P.i && !has(x, 'hexproof') && !has(x, 'shroud')).sort((a, b) => creatureValue(b) - creatureValue(a))[0] || null;
Object.assign(AI_PRE, {
    wc_alelaGoad: (P, src) => { const H = G.players[(src.wcHitQ || [])[0]]; return H ? H.bf.filter(isCreature).sort((a, b) => creatureValue(b) - creatureValue(a))[0] || null : null; },
    wc_sower: P => wcFoeBest(P),
    wc_runAway: P => { const a = wcFoeBest(P); if (!a) return false; const mine = P.bf.filter(x => isCreature(x) && !x.token).sort((x, y) => creatureValue(x) - creatureValue(y))[0] || allPerms().filter(x => isCreature(x) && x.owner !== P.i && x.owner !== a.owner).sort((x, y) => creatureValue(y) - creatureValue(x))[0]; return mine && mine.owner !== a.owner ? { a, b: mine } : false; },
    wc_forager: P => G.players.flatMap(X => gsT(X.gy).filter(c => /\b(Instant|Sorcery)\b/.test(c.card.type) && planPayment(P, { ...parseCost(''), generic: c.card.cmc || 0 }))).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] || null,
    wc_ellivere: (P, src) => wcCreatures(P).filter(x => x !== src).sort((a, b) => pow(b) - pow(a))[0] || null,
    wc_gylwain: P => 2,
    wc_oxDrover: P => foes(P).sort((a, b) => a.bf.length - b.bf.length)[0] || null,
    wc_giantTrig: P => ltAttackers().filter(x => x.owner === P.i).sort((a, b) => pow(b) - pow(a))[0] || null,
    wc_syr: (P, src) => wcCreatures(P).filter(x => x !== src).sort((a, b) => pow(b) - pow(a))[0] || null,
    wc_warbriar: P => wcFoeBest(P),
    wc_spectral: (P, src) => gsT(P.gy).filter(c => c !== src && /\b(Aura|Equipment)\b/.test(c.card.type)).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] || false,
    wc_spinner: P => P.bf.filter(x => /\bLand\b/.test(x.card.type) && !x.tapped)[0] || P.bf.filter(x => /\bLand\b/.test(x.card.type))[0] || false
});
// -------- the cards --------
Object.assign(CMD, {
    wc_faerieTok(P) { otcMakeTok(P, otcTokCard('Faerie Rogue', 'Token Creature — Faerie Rogue', 1, 1, ['B'], 'Flying')); },
    wc_alelaGoad(P, e, t, src) { wcHitPlayer(src); const x = ltLive(ltPre('wc_alelaGoad')); if (x) goad(x, P.i, mkUntilNext(P)); },
    async wc_archmage(P, e, t, src) {
        const sp = ltCastSpell(P), item = sp && G.stack.find(it => it.kind === 'spell' && it.o === sp); if (!item) return;
        G.stack.push({ id: stackSeq++, kind: 'trigger', o: item.o, P, target: null, effects: [{ t: 'cmd', id: 'repToken' }], name: `${item.o.card.name} (copy)`, copy: true }); log(`${P.name} ${you(P) ? 'copy' : 'copies'} ${item.name}.`);
    },
    async wc_puppeteers(P, e, t, src) {
        for (const x of ltAttackers().filter(y => y.owner === P.i && has(y, 'flying'))) {
            const yes = !otcHuman(P) ? pow(x) < 4 || tou(x) < 4 : await askYes(P, `${src.card.name}: have ${x.card.name} become a red Dragon with base power and toughness 4/4 until end of turn?`, { card: x.card, yes: 'Yes', no: 'No' });
            if (!yes) continue;
            x.wcDragon = G.turn; if (!x.wcOrigCard) { x.wcOrigCard = x.card; x.card = { ...x.card, colors: [...new Set([...(x.card.colors || []), 'R'])] }; }
            log(`${x.card.name} becomes a red Dragon with base power and toughness 4/4 until end of turn.`);
        }
    },
    wc_bandit(P, e, t, src) { const A = G.players[G.active]; if (!A || A === P) return; const c = A.library.pop(); if (!c) return; log(`${P.name} look${you(P) ? '' : 's'} at ${c.card.name} and exile${you(P) ? '' : 's'} it face down.`); otcGrant(P, c, { until: 1e9 }); c.faceDown = true; },
    wc_bladeCounter(P, e, t, src) { wcHitPlayer(src); if (onBf(src.uid)) putCounters(src, 1, P); },
    wc_bladeDies(P, e, t, src) { const n = Math.max(0, pow(src)); foes(P).forEach(F => { F.life -= n; F.lostTurn = G.turn; fire('loseLife', { P: F, n }); }); gainLifeFor(P, n); log(`${src.card.name}: each opponent loses ${n} life.`); },
    wc_nuisance(P, e, t, src) { const H = wcHitPlayer(src); if (!H) return; const tok = otcMakeTok(H, otcTokCard('Pirate', 'Token Creature — Pirate', 4, 2, ['R'], '~ can\'t block.')); if (tok) { tok.tkw = tok.tkw || []; tok.tkw.push('cantblock'); goad(tok, P.i, Infinity); } },
    wc_sower(P, e, t, src) { const x = ltLive(ltPre('wc_sower')); if (x && x.owner !== P.i) pipSteal(P, x, src); },
    wc_dup(P) { (G.wcDups = G.wcDups || []).push({ turn: G.turn, P: P.i }); log('Whenever a nontoken creature an opponent controls enters this turn, its token copy is created.'); },
    wc_unmakeMore(P) { const n = P.hand.length; allPerms().filter(x => isCreature(x) && pow(x) > n).forEach(x => leaveBattlefield(x, 'exile')); },
    wc_unmakeLess(P) { const n = P.hand.length; allPerms().filter(x => isCreature(x) && pow(x) < n).forEach(x => leaveBattlefield(x, 'exile')); },
    wc_encore(P) { G.players.forEach(H => H.gy.filter(c => /\bCreature\b/.test(c.card.type) && c.goFromBf === G.turn).forEach(c => reanimateFrom(P, H, c))); },
    async wc_stutter(P, e, t, src) { if (!t || !t.item) return; const n = 2 + P.bf.filter(x => hasType(x, 'Faerie')).length; await applyEffect(P, { t: 'counter', unless: n }, t, src); },
    async wc_quickling(P, e, t, src) {
        const others = wcCreatures(P).filter(x => x !== src); let back = null;
        if (others.length) { if (!otcHuman(P)) back = others.filter(x => !x.token).sort((a, b) => creatureValue(a) - creatureValue(b))[0] || null; else back = (await pickCard(P, others, `${src.card.name}: return another creature you control to its owner's hand (or None to sacrifice it)`, { optional: true })) || null; }
        if (back) { leaveBattlefield(back, 'hand'); log(`${back.card.name} returns to its owner's hand.`); } else if (onBf(src.uid)) { log(`${src.card.name} is sacrificed.`); fire('sacrificed', { o: src }); dieOrLeave(src, 'gy'); }
    },
    wc_runAway(P, e, t, src) { const v = ltPre('wc_runAway'); if (!v || !v.a || !v.b) return; [v.a, v.b].forEach(x => { const y = ltLive(x); if (y) leaveBattlefield(y, 'hand'); }); },
    async wc_forager(P, e, t, src) {
        const c = ltPre('wc_forager'); if (!c || !G.players.some(X => gsT(X.gy).includes(c))) return; const X = c.card.cmc || 0;
        const plan = planPayment(P, { ...parseCost(''), generic: X }); if (!plan) return;
        const yes = !otcHuman(P) ? true : await askYes(P, `${src.card.name}: pay {${X}} to cast ${c.card.name} without paying its mana cost?`, { card: c.card, yes: 'Pay and cast', no: 'No' }); if (!yes) return;
        plan.forEach(s => tapSource(P, s)); await otcCastFree(P, c, { exile: true });
    },
    wc_ellivere(P, e, t, src) { const x = ltLive(ltPre('wc_ellivere')); if (x) wcRole(P, x, 'Virtuous'); },
    wc_drawOne(P) { drawCards(P, 1); },
    wc_gylwain(P, e, t, src) { const i = ltPre('wc_gylwain'); const host = G.ctxObj && onBf(G.ctxObj.uid) ? G.ctxObj : src; wcRole(P, host, ['Royal', 'Sorcerer', 'Monster'][i >= 0 && i <= 2 ? i : 2]); },
    async wc_livestock(P, e, t, src) {
        const toks = [otcMakeTok(P, otcTokCard('Cat', 'Token Creature — Cat', 1, 1, ['W'], 'Lifelink')), otcMakeTok(P, otcTokCard('Bird', 'Token Creature — Bird', 1, 1, ['W'], 'Flying')), otcMakeTok(P, otcTokCard('Ox', 'Token Creature — Ox', 2, 4, ['W'], ''))].filter(Boolean);
        for (const tok of toks) {
            const pool = [...P.hand, ...P.gy].filter(wcAuraLegal); if (!pool.length || !onBf(tok.uid)) continue;
            const a = !otcHuman(P) ? pool.slice().sort((x, y) => (y.card.cmc || 0) - (x.card.cmc || 0))[0] : await pickCard(P, pool, `${src.card.name}: you may put an Aura card from your hand or graveyard onto the battlefield attached to ${tok.card.name}`, { optional: true });
            if (a) wcAttach(P, a, tok);
        }
    },
    wc_oxDrover(P, e, t, src) { const F = ltPre('wc_oxDrover'); if (F && !F.out) otcMakeTok(F, otcTokCard('Ox', 'Token Creature — Ox', 2, 4, ['W'], '')); drawCards(P, 1); },
    wc_giantTrig(P, e, t, src) { const x = ltLive(ltPre('wc_giantTrig')); if (x) wcRole(P, x, 'Monster'); },
    async wc_ouphe(P, e, t, src) {
        const X = ltX(src); const top = P.library.splice(Math.max(0, P.library.length - X), X); top.forEach(c => log(`${P.name} reveals ${c.card.name}.`));
        const hits = top.filter(c => wcAuraLegal(c) && (c.card.cmc || 0) <= X); const used = [];
        for (const a of hits) {
            const pool = allPerms().filter(x => isCreature(x) && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i)); if (!pool.length) break;
            if (otcHuman(P)) { if (!(await askYes(P, `${src.card.name}: put ${a.card.name} onto the battlefield?`, { card: a.card, yes: 'Put it onto the battlefield', no: 'No' }))) continue; }
            const host = !otcHuman(P) ? wcBestOwn(P, pool) : (await pickCard(P, pool, `${src.card.name}: choose the creature ${a.card.name} enchants`, { required: true })) || pool[0];
            top.splice(top.indexOf(a), 1); wcAttach(P, a, host); used.push(a);
        }
        P.library.unshift(...shuffle(top.slice()));
    },
    async wc_retether(P) {
        for (const a of P.gy.filter(wcAuraLegal)) {
            const pool = allPerms().filter(x => isCreature(x) && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i)); if (!pool.length) break;
            const host = !otcHuman(P) ? wcBestOwn(P, pool) : (await pickCard(P, pool, `Retether: choose the creature ${a.card.name} enchants`, { required: true })) || pool[0];
            wcAttach(P, a, host);
        }
    },
    wc_spectral(P, e, t, src) { const c = ltPre('wc_spectral'); if (c && gsT(P.gy).includes(c)) { pull(P.gy, c); P.hand.push(c); log(`${P.name} return${you(P) ? '' : 's'} ${c.card.name} to ${you(P) ? 'your' : 'their'} hand.`); } },
    wc_spinner(P, e, t, src) { const l = ltLive(ltPre('wc_spinner')); if (!l) return; const X = allPerms().filter(x => x.owner === P.i && /\bEnchantment\b/.test(x.card.type)).length; ttAnimate(l, X, X, ['Elemental'], ['trample', 'haste'], null); log(`${l.card.name} becomes a ${X}/${X} Elemental creature with trample and haste until end of turn.`); },
    wc_warbriar(P, e, t, src) { const a = onBf(src.attachedTo), b = ltLive(ltPre('wc_warbriar')); if (!a || !b) return; log(`${a.card.name} fights ${b.card.name}.`); damage(b, pow(a), a); damage(a, pow(b), b); },
    wc_pollenbright(P, e, t, src) { const n = (G.ctxRaw && G.ctxRaw.n) || 0; for (let i = 0; i < n; i++) otcMakeTok(P, otcTokCard('Saproling', 'Token Creature — Saproling', 1, 1, ['G'], '')); if (n) log(`${P.name} create${you(P) ? '' : 's'} ${n} Saproling token${n === 1 ? '' : 's'}.`); },
    async wc_siona(P, e, t, src) {
        const top = P.library.splice(Math.max(0, P.library.length - 7), 7); const auras = top.filter(wcIsAura);
        if (auras.length) { const a = !otcHuman(P) ? auras.slice().sort((x, y) => (y.card.cmc || 0) - (x.card.cmc || 0))[0] : await pickCard(P, auras, `${src.card.name}: you may reveal an Aura card and put it into your hand`, { optional: true }); if (a) { top.splice(top.indexOf(a), 1); P.hand.push(a); log(`${P.name} reveal${you(P) ? '' : 's'} ${a.card.name} and put${you(P) ? '' : 's'} it into ${you(P) ? 'your' : 'their'} hand.`); } }
        P.library.unshift(...shuffle(top.slice()));
    },
    wc_humanSoldier(P) { otcMakeTok(P, otcTokCard('Human Soldier', 'Token Creature — Human Soldier', 1, 1, ['W'], '')); },
    wc_syr(P, e, t, src) { const x = ltLive(ltPre('wc_syr')); if (x) wcRole(P, x, 'Monster'); }
});
Object.assign(CMD_SCORE, { wc_unmakeMore: () => 5, wc_unmakeLess: () => 5, wc_encore: () => 5, wc_stutter: () => 4, wc_runAway: () => 4, wc_dup: () => 4, wc_retether: () => 6 });
