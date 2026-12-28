// Spellslinger Duels - Fallout Commander decks (PIP) part 4: Scrappy Survivors (Auras and Equipment), 2026-12-23. CMD ids start with pip_. Rules pack: rules/pip4.js. Test: tests/suites/pip1.js.
// Uses helpers from 15zz-pip1.js .. pip3.js and 15zz-otc1.js.
DS_FIRST_CL = new RegExp(DS_FIRST_CL.source.replace(/\)\$$/, '|When ~ enters, choose one \u2014)$'));
const pipIsAura = o => /\bAura\b/.test(o.card.type);
const pipIsEquip = o => /\bEquipment\b/.test(o.card.type);
const pipAttachedTo = h => attachmentsOf(h.uid).filter(a => (pipIsAura(a) || pipIsEquip(a)));
const pipEnchantFilter = a => { const m = String(a.card.text || '').match(/^Enchant ([^\n]+)/m); return m ? m[1].replace(/\s*\(.*$/, '').trim().toLowerCase() : 'creature'; };
function pipCanAttach(a, T, P) {
    if (!T || !onBf(T.uid) || a === T) return false;
    if (pipIsEquip(a)) return isCreature(T);
    if (!pipIsAura(a)) return false;
    const f = pipEnchantFilter(a);
    if (/^(player|opponent)/.test(f)) return false;
    try { return permMatches(T, f, P || G.players[a.owner]); } catch (e) { return isCreature(T); }
}
function pipAttach(a, T) { a.attachedTo = T.uid; attVer++; log(`${a.card.name} is attached to ${T.card.name}.`); }
const pipLKI = (o, key) => o.pipLKI && o.pipLKI[key];
// ---- state tracking: attachments of a dying creature (Cass, Gunner Conscript), untapped creatures (Well Rested) ----
Object.assign(TRIG_FN, {
    pip_hostAlone: (o, ctx) => (ctx.list || []).length === 1 && ctx.list[0].uid === o.attachedTo,
    mk_hostAtk: (o, ctx) => (ctx.list || []).some(x => x.uid === o.attachedTo),
    pip_hostHits: (o, ctx) => ctx.src && ctx.src.uid === o.attachedTo,
    pip_castAuraEquip: (o, ctx) => !!ctx.o && ctx.P.i === o.owner && (pipIsAura(ctx.o) || pipIsEquip(ctx.o)),
    pip_cassDies: (o, ctx) => { if (!ctx.o || !(ctx.o === o || (ctx.o.owner === o.owner && isCreature(ctx.o)))) return false; const att = pipAttachedTo(ctx.o); ctx.o.pipLKI = { auras: att.filter(pipIsAura), equips: att.filter(pipIsEquip) }; return att.length > 0; },
    pip_gunnerEnchDies: (o, ctx) => { if (ctx.o !== o) return false; return pipAttachedTo(o).some(pipIsAura); },
    pip_gunnerEquipDies: (o, ctx) => { if (ctx.o !== o) return false; return pipAttachedTo(o).some(pipIsEquip); },
    pip_gutsyDies: (o, ctx) => { if (ctx.o !== o) return false; o.pipLastCtr = o.counters || 0; return true; },
    pip_ianAttacks: (o, ctx) => (ctx.list || []).includes(o) && (o.counters !== 0 || Object.values(o.ctr || {}).some(v => v > 0) || pipAttachedTo(o).length > 0)
});
{
    const sb = sba;
    sba = function () {
        const r = sb.apply(this, arguments);
        if (G && G.players) allPerms().forEach(a => {
            if (Rx(a).pipWellRested && a.attachedTo != null) { const h = onBf(a.attachedTo); if (h) { if (a.pipPrevTapped && !h.tapped && a.pipOnceTurn !== G.turn) { a.pipOnceTurn = G.turn; (G.trigQ = G.trigQ || []).push({ P: G.players[h.owner], o: a, effects: [cmd('pip_wellRested')] }); } a.pipPrevTapped = h.tapped; } }
        });
        return r;
    };
}
{
    const sbf = staticBuffs;
    staticBuffs = function (o) {
        const b = sbf.apply(this, arguments);
        if (!G || !o || !o.card) return b;
        if (o.isCommander && permsBy('pipCodsworth', x => !!Rx(x).pipCodsworth && !lostAbilities(x)).some(x => x.owner === o.owner) && !b.kw.some(k => /^ward:/.test(k))) b.kw.push('ward:2');
        if (!isCreature(o)) return b;
        const att = attachmentsOf(o.uid); const R = Rx(o);
        if (R.pipGunner && !lostAbilities(o)) { const n = att.filter(a => pipIsAura(a) || pipIsEquip(a)).length; b.p += n; b.q += n; }
        if (att.length) {
            const n = att.filter(a => pipIsAura(a) || pipIsEquip(a)).length;
            if (att.some(a => Rx(a).pipStrongBack && !lostAbilities(a) && pipIsAura(a))) { b.p += 2 * n; b.q += 2 * n; }
            if (att.some(a => Rx(a).pipAlmost && !lostAbilities(a))) b.kw.push('indestructible');
            if (att.some(a => Rx(a).pipStickyMenace && !lostAbilities(a))) b.kw.push('menace');
            att.filter(a => a.card.name === 'Wasteland Survival Guide' && a.token).forEach(a => { const q = G.players[a.owner].bf.reduce((s2, x) => s2 + (x.ctr.quest || 0), 0); b.p += q; b.q += q; });
            if (att.filter(pipIsEquip).length >= 2 && att.some(a => Rx(a).pipBrass && !lostAbilities(a))) b.kw.push('double strike');
        }
        return b;
    };
    const bp = basePT;
    basePT = function (o, which) {
        if (G && o && o.card && isCreature(o) && attachmentsOf(o.uid).some(a => Rx(a).pipAlmost && !lostAbilities(a))) return which === 'p' ? 9 : 10;
        return bp.apply(this, arguments);
    };
    const co = costOf;
    costOf = function (P, o) {
        const c = co.apply(this, arguments);
        if (G && o && o.card && pipIsAura(o) && o._tgt && o._tgt.o && typeof c.generic === 'number' && attachmentsOf(o._tgt.o.uid).some(a => Rx(a).pipStrongBack && !lostAbilities(a) && a.owner === P.i)) c.generic = Math.max(0, c.generic - 3);
        return c;
    };
    const ec = equipCost;
    equipCost = function (P, eq, c) {
        const r = ec.apply(this, arguments);
        if (G && c && r && typeof r.generic === 'number' && attachmentsOf(c.uid).some(x => Rx(x).pipStrongBack && !lostAbilities(x) && x.owner === P.i)) return { ...r, generic: Math.max(0, r.generic - 3) };
        return r;
    };
    const cb = canBlock;
    canBlock = function (b, atk) { if (atk && atk.pipAgility === G.turn && !has(b, 'haste')) return false; return cb.apply(this, arguments); };
    const cc = canCastNow;
    canCastNow = function (P, o) {
        if (G && G.pipSingleCombat && G.turn <= G.pipSingleCombat && o && o.card && (/\bCreature\b/.test(o.card.type) || /\bPlaneswalker\b/.test(o.card.type))) return false;
        return cc.apply(this, arguments);
    };
    // Settlement tokens give their land "{T}: Add one mana of any color": one mana, so it joins the land's own mana ability
    const mo = manaOf;
    manaOf = function (o) {
        const m = mo.apply(this, arguments);
        if (!G || !o || !o.uid || !/\bLand\b/.test(o.card.type) || !attachmentsOf(o.uid).some(a => a.pipSettlement)) return m;
        const all = ['W', 'U', 'B', 'R', 'G'];
        if (!m) return { colors: all, n: 1 };
        if (!m.fixed && (m.n || 1) === 1 && m.colors) return { ...m, colors: [...new Set([...m.colors, ...all])] };
        return m;
    };
}
Object.assign(PRE_CMD, {
    async pip_preston(P, src) { const pool = P.bf.filter(x => /\bLand\b/.test(x.card.type) && slLegal(P, x)); return pool.length ? (await pickCard(P, pool, `${src.card.name}: attach a Settlement to up to one target land you control`, { optional: true }) || null) : null; },
    async pip_formalwear(P, src) { const pool = gsT(P.gy).filter(c => /\bCreature\b/.test(c.card.type) && (c.card.cmc || 0) <= 3); return pool.length ? (await pickCard(P, pool, `${src.card.name}: return target creature card with mana value 3 or less`, { optional: true }) || null) : null; },
    async pip_codsworth(P, src) {
        const att = P.bf.filter(x => (pipIsAura(x) || pipIsEquip(x))); if (!att.length) return null;
        const a = await pickCard(P, att, `${src.card.name}: attach which Aura or Equipment?`, { required: true }); if (!a) return null;
        const cr = P.bf.filter(x => isCreature(x) && pipCanAttach(a, x, P)); if (!cr.length) return null;
        const t = await pickCard(P, cr, `${src.card.name}: attach ${a.card.name} to which creature?`, { required: true }); return t ? { a: a.uid, t: t.uid } : null;
    },
    async pip_cass(P, src) { const pool = P.bf.filter(isCreature); return pool.length ? (await pickCard(P, pool, `${src.card.name}: target creature`, { required: true })) : null; },
    async pip_moiraQuest(P, src) { const pool = P.bf.filter(x => !/\bLand\b/.test(x.card.type)); return pool.length ? (await pickCard(P, pool, `${src.card.name}: put a quest counter on target nonland permanent you control`, { required: true })) : null; },
    async pip_scavengerRet(P, src) { const pool = gsT(P.gy).filter(c => pipIsAura(c) || pipIsEquip(c)); return pool.length ? (await pickCard(P, pool, `${src.card.name}: return up to one target Aura or Equipment card`, { optional: true }) || null) : null; },
    async pip_outcastRet(P, src) { const pool = gsT(P.gy).filter(c => (pipIsAura(c) || pipIsEquip(c)) && (c.card.cmc || 0) <= 3); return pool.length ? (await pickCard(P, pool, `${src.card.name}: return target Aura or Equipment card with mana value 3 or less`, { required: true })) : null; },
    async pip_ian(P, src) { const cands = [...G.players.filter(x => !x.out).map(x => ({ p: x })), ...allPerms().filter(x => isCreature(x) || isPlaneswalker(x)).map(x => ({ o: x }))]; const i = await askMode(P, `${src.card.name}: deal damage equal to its power to you and any target`, cands.map(c => c.p ? c.p.name : c.o.card.name)); return cands[i].p ? { p: cands[i].p.i } : { o: cands[i].o.uid }; }
});
Object.assign(AI_PRE, {
    pip_preston: (P, src) => P.bf.filter(x => /\bLand\b/.test(x.card.type) && !attachmentsOf(x.uid).some(a => a.pipSettlement))[0] || null,
    pip_formalwear: (P, src) => gsT(P.gy).filter(c => /\bCreature\b/.test(c.card.type) && (c.card.cmc || 0) <= 3).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] || null,
    pip_codsworth: (P, src) => { for (const a of P.bf.filter(x => pipIsAura(x) || pipIsEquip(x))) { const best = P.bf.filter(x => isCreature(x) && x.uid !== a.attachedTo && pipCanAttach(a, x, P)).sort((p, q) => creatureValue(q) - creatureValue(p))[0]; if (best && a.attachedTo !== best.uid && pipIsEquip(a)) return { a: a.uid, t: best.uid }; } return null; },
    pip_cass: (P, src) => P.bf.filter(isCreature).sort((a, b) => creatureValue(b) - creatureValue(a))[0] || null,
    pip_moiraQuest: (P, src) => P.bf.filter(x => !/\bLand\b/.test(x.card.type)).sort((a, b) => ((b.ctr.quest || 0) - (a.ctr.quest || 0)))[0] || null,
    pip_scavengerRet: (P, src) => gsT(P.gy).filter(c => pipIsAura(c) || pipIsEquip(c)).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] || null,
    pip_outcastRet: (P, src) => gsT(P.gy).filter(c => (pipIsAura(c) || pipIsEquip(c)) && (c.card.cmc || 0) <= 3).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] || null,
    pip_ian: (P, src) => { const f = foes(P).slice().sort((a, b) => a.life - b.life)[0]; return f ? { p: f.i } : null; }
});
// ---- Duchess: remove a quest counter as a cost ----
{
    const act = activate;
    activate = async function (P, o, a, presetTarget, presetX) {
        if (a && a.cost && a.cost.pipQuest) {
            const holders = P.bf.filter(x => (x.ctr.quest || 0) > 0); if (!holders.length) return false;
            const h = holders.length > 1 && otcHuman(P) ? await pickCard(P, holders, `${o.card.name}: remove a quest counter from a permanent you control`, { required: true }) : holders.sort((x, y) => (y.ctr.quest || 0) - (x.ctr.quest || 0))[0];
            const r = await act.apply(this, arguments);
            if (r !== false && h) { h.ctr.quest--; log(`${h.card.name} loses a quest counter.`); }
            return r;
        }
        return act.apply(this, arguments);
    };
    const ca = canActivate;
    canActivate = function (P, o, a) { if (a && a.cost && a.cost.pipQuest && !P.bf.some(x => (x.ctr.quest || 0) > 0)) return null; return ca.apply(this, arguments); };
}
function pipPutAura(P, c, whereP) {
    if (pipIsEquip(c)) { pull(whereP.gy.includes(c) ? whereP.gy : whereP.hand, c); putOntoBattlefield(P, c, false); return c; }
    const pool = allPerms().filter(x => pipCanAttach(c, x, P) && slLegal(P, x)); if (!pool.length) return null;
    return { aura: c, pool };
}
Object.assign(CMD, {
    pip_preston(P, e, t, src) {
        const sel = slPre('pip_preston'); const L = sel && sel.v ? onBf(sel.v.uid || sel.v) : null;
        const tok = tokenCopyOf(P, otcTokCard('Settlement', 'Token Enchantment — Aura', null, null, ['G'], 'Enchant land'), {}); tok.pipSettlement = true; if (L) { pipAttach(tok, L); } else { log('Settlement has nothing to enchant.'); leaveBattlefield(tok, 'gy'); }
    },
    pip_prestonUntap(P, e, t, src) { P.bf.filter(x => attachmentsOf(x.uid).some(pipIsAura)).forEach(x => { x.tapped = false; }); },
    pip_codsworth(P, e, t, src) { const sel = slPre('pip_codsworth'); const v = sel && sel.v; if (!v) return; const a = onBf(v.a), T = onBf(v.t); if (a && T && pipCanAttach(a, T, P)) pipAttach(a, T); },
    pip_idolized(P, e, t, src) { const h = onBf(src.attachedTo); if (!h) return; const n = G.players[h.owner].bf.filter(x => !/\bLand\b/.test(x.card.type)).length; h.tp += n; h.tq += n; log(`${h.card.name} gets +${n}/+${n} until end of turn.`); },
    pip_formalwear(P, e, t, src) {
        const sel = slPre('pip_formalwear'); const c = sel && sel.v ? sel.v : null; if (!c || !gsT(P.gy).includes(c)) return;
        pull(P.gy, c); putOntoBattlefield(P, c, false); if (onBf(src.uid) && pipCanAttach(src, c, P)) pipAttach(src, c);
    },
    pip_v101I(P) { otcMakeTok(P, pipHumanSoldierCard()); makeArtifactToken(P, 'food'); },
    async pip_v101(P, e, t, src) {
        const pool = [...P.hand, ...P.gy].filter(c => pipIsAura(c) || pipIsEquip(c)); if (!pool.length) return;
        const c = otcHuman(P) ? await pickCard(P, pool, `${src.card.name}: put an Aura or Equipment card onto the battlefield`, { optional: true }) : pool.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
        if (!c) return; const where = P.gy.includes(c) ? P.gy : P.hand;
        if (pipIsEquip(c)) {
            pull(where, c); putOntoBattlefield(P, c, false); const cr = P.bf.filter(isCreature); if (!cr.length) return;
            if (otcHuman(P)) { const T = await pickCard(P, cr, `${c.card.name}: attach to a creature you control (or skip)`, { optional: true }); if (T) pipAttach(c, T); } else pipAttach(c, cr.sort((a, b) => creatureValue(b) - creatureValue(a))[0]);
        } else {
            const cand = allPerms().filter(x => pipCanAttach(c, x, P) && !/\bPlayer\b/.test(x.card.type)); if (!cand.length) return;
            const T = otcHuman(P) ? await pickCard(P, cand, `${c.card.name}: choose what it enchants`, { required: true }) : cand.filter(x => x.owner === P.i).sort((a, b) => creatureValue(b) - creatureValue(a))[0] || cand[0];
            if (!T) return; pull(where, c); putOntoBattlefield(P, c, false); pipAttach(c, T);
        }
    },
    pip_sprint(P) { P.bf.filter(isCreature).forEach(x => { x.tapped = false; }); if (G.active === P.i && (G.phase === 'main1' || G.phase === 'main2')) { G.extraCombat = (G.extraCombat || 0) + 1; log('There is an additional combat phase after this phase.'); } },
    pip_junkJet(P, e, t, src) { const h = onBf(src.attachedTo); if (h) { h.tp += pow(h); log(`${h.card.name}'s power is doubled until end of turn.`); } },
    async pip_megatonA(P, e, t, src) { const T = t && t.o; if (T && onBf(T.uid)) destroy(T, src.card.name); for (let i = 0; i < 4; i++) makeArtifactToken(P, 'treasure'); },
    pip_megatonB(P, e, t, src) { allPerms().filter(isCreature).forEach(c => damage(c, 8, src)); G.players.filter(X => !X.out).forEach(X => addRad(X, 4)); },
    async pip_v21(P, e, t, src) {
        const pool = P.hand.filter(c => !/\bLand\b/.test(c.card.type)); if (!pool.length) return;
        let chosen;
        if (otcHuman(P)) { chosen = []; let rest = pool.slice(); for (let k = 0; k < 5 && rest.length; k++) { const c = await pickCard(P, rest, `${src.card.name}: reveal up to five nonland cards (${k + 1} of 5; skip to stop)`, { optional: true }); if (!c) break; chosen.push(c); rest = rest.filter(x => x !== c); } }
        else { const by = {}; pool.forEach(c => { (by[c.card.cmc || 0] = by[c.card.cmc || 0] || []).push(c); }); chosen = Object.values(by).filter(g => g.length > 1).flat().slice(0, 5); }
        if (!chosen.length) return; log(`${P.name} reveals ${chosen.map(c => c.card.name).join(', ')}.`);
        const cnt = {}; chosen.forEach(c => { cnt[c.card.cmc || 0] = (cnt[c.card.cmc || 0] || 0) + 1; });
        chosen.filter(c => cnt[c.card.cmc || 0] > 1).forEach(() => makeArtifactToken(P, 'treasure'));
    },
    pip_animalFriend(P, e, t, src) {
        const h = onBf(src.attachedTo); if (!h) return; const X = G.players[h.owner];
        const tok = otcMakeTok(X, otcTokCard('Squirrel', 'Token Creature — Squirrel', 1, 1, ['G'], ''));
        const n = attachmentsOf(h.uid).filter(a => a !== src && (pipIsAura(a) || pipIsEquip(a))).length; if (n) putCounters(tok, n, src);
    },
    pip_armory(P, e, t, src) { const c = P.library.pop(); if (!c) return; exilePlayFrom(P, P, c, nextTurnOf(P)); },
    async pip_cass(P, e, t, src) {
        const dead = G.ctxObj; const lki = dead && dead.pipLKI; if (!lki) return;
        const sel = slPre('pip_cass'); const T = sel && sel.v && onBf(sel.v.uid) && sel.v !== dead ? sel.v : P.bf.filter(x => isCreature(x) && x !== dead).sort((a, b) => creatureValue(b) - creatureValue(a))[0]; if (!T) return;
        const auras = lki.auras.filter(a => P.gy.includes(a));
        const takeA = otcHuman(P) ? [] : auras; if (otcHuman(P)) { for (const a of auras) { if (await askYes(P, `${src.card.name}: return ${a.card.name} attached to ${T.card.name}?`, { card: a.card, yes: 'Return', no: 'No' })) takeA.push(a); } }
        takeA.forEach(a => { if (pipCanAttach(a, T, P)) { pull(P.gy, a); putOntoBattlefield(P, a, false); pipAttach(a, T); } });
        for (const q of lki.equips) { if (onBf(q.uid) && q.owner === P.i && pipCanAttach(q, T, P)) { if (!otcHuman(P) || await askYes(P, `${src.card.name}: attach ${q.card.name} to ${T.card.name}?`, { card: q.card, yes: 'Attach', no: 'No' })) pipAttach(q, T); } }
    },
    async pip_inventory(P, e, t, src) {
        const list = P.bf.filter(x => pipIsAura(x) || pipIsEquip(x));
        for (const a of list) {
            const cands = P.bf.filter(x => isCreature(x) && x.uid !== a.attachedTo && pipCanAttach(a, x, P)); if (!cands.length) continue;
            let T = null;
            if (otcHuman(P)) T = await pickCard(P, cands, `${src.card.name}: attach ${a.card.name} to a creature you control (or skip)`, { optional: true });
            else if (pipIsEquip(a)) T = cands.sort((x, y) => creatureValue(y) - creatureValue(x))[0];
            if (T) pipAttach(a, T);
        }
    },
    pip_moira(P) { const tok = tokenCopyOf(P, otcTokCard('Wasteland Survival Guide', 'Token Artifact — Equipment Book', null, null, [], 'Equip {1}'), {}); tok.pipBook = true; },
    pip_moiraQuest(P, e, t, src) { const sel = slPre('pip_moiraQuest'); const T = sel && sel.v ? onBf(sel.v.uid || sel.v) : null; if (T) { T.ctr.quest = (T.ctr.quest || 0) + 1; log(`${T.card.name} gets a quest counter.`); } },
    async pip_threeDog(P, e, t, src) {
        const auras = attachmentsOf(src.uid).filter(pipIsAura); if (!auras.length || !onBf(src.uid)) return;
        const others = (G.attackers || []).map(u => onBf(u)).filter(x => x && x.owner === P.i && x !== src); if (!others.length) return;
        const plan = planPayment(P, parseCost('{2}')); if (!plan) return;
        let a = auras[0]; if (otcHuman(P) && auras.length > 1) a = await pickCard(P, auras, `${src.card.name}: sacrifice which Aura?`, { required: true });
        if (otcHuman(P) && !(await askYes(P, `${src.card.name}: pay {2} and sacrifice ${a.card.name}?`, { card: src.card, yes: 'Pay {2}', no: 'No' }))) return;
        if (!otcHuman(P) && creatureValue(src) > 8 && others.length < 2) return;
        plan.forEach(s => tapSource(P, s)); fire('sacrificed', { o: a }); const cardCopy = a.card; dieOrLeave(a, 'gy'); await settle();
        others.forEach(x => { const c = tokenCopyOf(P, cardCopy, {}); if (pipCanAttach(c, x, P)) pipAttach(c, x); else leaveBattlefield(c, 'gy'); });
    },
    pip_gutsy(P, e, t, src) { const n = src.pipLastCtr || 0; for (let i = 0; i < n; i++) makeArtifactToken(P, 'junk'); },
    pip_junk3(P) { for (let i = 0; i < 3; i++) makeArtifactToken(P, 'junk'); },
    async pip_singleCombat(P, e, t, src) {
        for (const X of G.players.filter(x => !x.out)) {
            const pool = X.bf.filter(x => isCreature(x) || isPlaneswalker(x)); if (pool.length <= 1) continue;
            const keep = otcHuman(X) ? await pickCard(X, pool, `${src.card.name}: choose a creature or planeswalker you control (the rest are sacrificed)`, { required: true }) : pool.slice().sort((a, b) => permValue(b) - permValue(a))[0];
            pool.filter(x => x !== keep).forEach(x => { fire('sacrificed', { o: x }); dieOrLeave(x, 'gy'); });
        }
        await settle(); G.pipSingleCombat = nextTurnOf(P); log(`Players can't cast creature or planeswalker spells until the end of ${P.name}'s next turn.`);
    },
    pip_outcastRet(P, e, t, src) { const sel = slPre('pip_outcastRet'); const c = sel && sel.v ? sel.v : null; if (!c || !gsT(P.gy).includes(c)) return; pull(P.gy, c); putOntoBattlefield(P, c, false); if (pipIsEquip(c) || pipIsAura(c)) { const cr = P.bf.filter(x => isCreature(x) && pipCanAttach(c, x, P)); if (cr.length) pipAttach(c, cr.sort((a, b) => creatureValue(b) - creatureValue(a))[0]); } },
    pip_shieldTarget(P, e, t, src) { const T = t && t.o; if (T && onBf(T.uid)) { T.ctr.shield = (T.ctr.shield || 0) + 1; log(`${T.card.name} gets a shield counter.`); } },
    pip_mutation(P, e, t, src) { const h = onBf(src.attachedTo); if (!h) return; const D = atkDef(h); if (D) addRad(D, 2); },
    pip_ian(P, e, t, src) {
        const sel = slPre('pip_ian'); const v = sel && sel.v; const n = pow(src); const T = v && v.p !== undefined ? G.players[v.p] : v && v.o ? onBf(v.o) : null;
        damage(P, n, src); if (T) damage(T, n, src);
    },
    pip_breakDown(P, e, t, src) { const T = t && t.o; if (T && onBf(T.uid)) destroy(T, src.card.name); makeArtifactToken(P, 'junk'); },
    async pip_scavengerRet(P, e, t, src) { const sel = slPre('pip_scavengerRet'); const c = sel && sel.v ? sel.v : (otcHuman(P) ? null : gsT(P.gy).filter(x => pipIsAura(x) || pipIsEquip(x))[0]); if (!c || !gsT(P.gy).includes(c)) return; pull(P.gy, c); P.hand.push(c); log(`${c.card.name} returns to ${P.name}'s hand.`); },
    pip_wellRested(P, e, t, src) { const h = onBf(src.attachedTo); if (!h) return; putCounters(h, 2, src); gainLifeFor(G.players[h.owner], 2); drawCards(G.players[h.owner], 1); },
    pip_agility(P, e, t, src) { const x = P.bf.filter(o => hasType(o, 'Bobblehead')).length; const pool = P.bf.filter(isCreature).sort((a, b) => creatureValue(b) - creatureValue(a)).slice(0, x); pool.forEach(c => { c.tkw = c.tkw || []; c.tkw.push('haste'); c.sick = false; c.pipAgility = G.turn; }); log(`${pool.length} creature${pool.length === 1 ? '' : 's'} gain haste and can't be blocked except by creatures with haste.`); },
    async pip_perception(P, e, t, src) {
        const x = P.bf.filter(o => hasType(o, 'Bobblehead')).length; const top = []; for (let i = 0; i < x && P.library.length; i++) top.push(P.library.pop());
        if (!top.length) return; log(`${P.name} looks at the top ${top.length} card${top.length === 1 ? '' : 's'} of their library.`);
        const pool = top.filter(c => !/\bLand\b/.test(c.card.type) && (c.card.cmc || 0) <= 3);
        let pick = null; if (pool.length) pick = otcHuman(P) ? await pickCard(P, pool, `${src.card.name}: cast a spell with mana value 3 or less without paying its mana cost`, { optional: true }) : pool.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
        const rest = top.filter(c => c !== pick); P.library.unshift(...shuffle(rest));
        if (pick) { P.exile.push(pick); pick.freeCast = true; const ok = await castFreeFrom(P, pick); if (!ok) { pull(P.exile, pick); P.library.unshift(pick); } }
    },
    pip_treasure(P) { makeArtifactToken(P, 'treasure'); }
});
