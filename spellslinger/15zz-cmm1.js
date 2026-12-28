// Spellslinger Duels - Commander Masters and Dominaria United Commander decks, 2026-12-25. CMD ids start with cm_. Rules pack: rules/cmm1.js. Test: tests/suites/cmm1.js.
// Uses ncPre (15zz-ncc1.js), cbPreMany / cbBest / cbMy / cbUntil (15zz-clb1.js), otcHuman / otcTokCard / otcMakeTok (15zz-otc1.js).
const pumpUntilEnd = (x, a, b) => { x.tp += a; x.tq += b; };
const cmSliver = o => !!o && isCreature(o) && hasType(o, 'Sliver');
const cmSrcs = (flag, o, all) => allPerms().filter(s => Rx(s)[flag] && !lostAbilities(s) && (all || s.owner === o.owner));
TRIG_FN.cm_myNontokenSliver = (o, ctx) => !!ctx.o && !ctx.o.token && ctx.o.owner === o.owner && hasType(ctx.o, 'Sliver');
// ---- granted abilities for Slivers ----
{
    const grantActs = {};
    const mk = (id, cost, text, effects, patch) => { const a = parseActivated(`${cost}: Draw a card.`, {}); a.effects = effects; a.text = text; if (patch) patch(a); grantActs[id] = a; return a; };
    mk('clot', '{2}', '{2}: Regenerate this permanent.', [{ t: 'regen' }]);
    mk('crypt', '{T}', '{T}: Regenerate target Sliver.', [cmd('cm_regenTarget')]);
    mk('hollowhead', '{T}, Discard a card', '{T}, Discard a card: Draw a card.', [{ t: 'draw', n: 1 }]);
    mk('firewake', '{1}, Sacrifice ~', '{1}, Sacrifice this permanent: Target Sliver creature gets +2/+2 until end of turn.', [cmd('cm_firewake')]);
    mk('hibernation', '{0}', 'Pay 2 life: Return this permanent to its owner\'s hand.', [cmd('cm_bounceSelf')], a => { a.cost.life = 2; });
    mk('necrotic', '{3}, Sacrifice ~', '{3}, Sacrifice this permanent: Destroy target permanent.', [cmd('cm_necrotic')]);
    window.__cmGrantActs = grantActs;
    const ac = actsOf;
    actsOf = function (o) {
        const base = ac.apply(this, arguments);
        if (!G || !o || !o.card || !cmSliver(o) || !onBf(o.uid) || lostAbilities(o)) {
            if (G && o && o.card && onBf(o.uid) && !lostAbilities(o) && Rx(o).cmSliverEncore) return base;
            return base;
        }
        const out = base.slice();
        for (const id of Object.keys(grantActs)) {
            const n = allPerms().filter(s => Rx(s).cmGrantAct === id && !lostAbilities(s) && (Rx(s).cmGrantAll || s.owner === o.owner)).length;
            if (n) out.push(grantActs[id]);
        }
        return out;
    };
    const mo = manaOf;
    manaOf = function (o) {
        const r = mo.apply(this, arguments);
        if (G && o && o.card && !r && cmSliver(o) && allPerms().some(s => Rx(s).cmSliverMana && !lostAbilities(s) && (Rx(s).cmGrantAll || s.owner === o.owner))) return { colors: ['W', 'U', 'B', 'R', 'G'], n: 1, fixed: false };
        return r;
    };
    const cb = canBlock;
    canBlock = function (a, b) {
        const r = cb.apply(this, arguments);
        if (r && G && a && b && cmSliver(a) && !hasType(b, 'Sliver') && allPerms().some(s => Rx(s).cmShifting && !lostAbilities(s))) return false;
        return r;
    };
    const ccn = canCastNow;
    canCastNow = function (P, o) {
        if (G && o && o.card && P.hand.includes(o) && hasType(o, 'Sliver') && !Rx(o).flash && allPerms().some(s => Rx(s).cmQuick && !lostAbilities(s))) { const R0 = Rx(o); R0.flash = true; try { return ccn.apply(this, arguments); } finally { R0.flash = false; } }
        return ccn.apply(this, arguments);
    };
    const cr = repCostOf;
    repCostOf = function (P, o) {
        const r = cr.apply(this, arguments);
        if (r) return r;
        if (G && o && o.card && hasType(o, 'Sliver') && P.bf.some(s => Rx(s).cmHatchery && !lostAbilities(s))) return parseCost(o.card.cost || '');
        return null;
    };
    // encore on Sliver creature cards in a graveyard (Sliver Gravemother)
    const ac2 = actsOf;
    let encAct = null;
    actsOf = function (o) {
        const out = ac2.apply(this, arguments);
        try {
            if (G && o && o.card && /\bCreature\b/.test(o.card.type) && hasType(o, 'Sliver')) {
                const P = G.players.find(X => X.gy.includes(o));
                if (P && P.bf.some(x => Rx(x).cmSliverEncore && !lostAbilities(x)) && !out.some(a => a.cmEnc)) {
                    encAct = encAct || parseActivated('{0}: Draw a card. Activate only as a sorcery.', {});
                    return [...out, { ...encAct, cost: { ...encAct.cost, mana: parseCost(`{${o.card.cmc || 0}}`) }, effects: [cmd('otc_encore')], gy: true, cmEnc: true, text: `Encore {${o.card.cmc || 0}}`, sorcery: true }];
                }
            }
        } catch (er) { }
        return out;
    };
}
// The legend rule doesn't apply to Slivers you control (the check is in 06-engine.js)
CMD.cm_regenTarget = function (P, e, t, src) { const x = ltLive(ltPre('cm_regenTarget')); if (x && cmSliver(x)) { x.regen = (x.regen || 0) + 1; log(`${x.card.name} gets a regeneration shield.`); } };
ncPre('cm_regenTarget', P => allPerms().filter(cmSliver), s => `${s.card.name}: regenerate target Sliver`, { rank: (a, b) => (a.owner === b.owner ? 0 : a.owner === 0 ? 1 : -1) || creatureValue(b) - creatureValue(a) });
ncPre('cm_firewake', P => allPerms().filter(cmSliver).filter(x => !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i)), s => `${s.card.name}: target Sliver creature gets +2/+2`, { rank: cbBest });
CMD.cm_firewake = function (P, e, t, src) { const x = ltLive(ltPre('cm_firewake')); if (x) { pumpUntilEnd(x, 2, 2); log(`${x.card.name} gets +2/+2 until end of turn.`); } };
CMD.cm_bounceSelf = function (P, e, t, src) { if (onBf(src.uid)) { leaveBattlefield(src, 'hand'); log(`${src.card.name} returns to its owner's hand.`); } };
ncPre('cm_necrotic', P => allPerms().filter(x => !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i)), s => `${s.card.name}: destroy target permanent`, { rank: (a, b) => (a.owner === 0 ? 1 : -1) - (b.owner === 0 ? 1 : -1) || permValue(b) - permValue(a) });
CMD.cm_necrotic = function (P, e, t, src) { const x = ltLive(ltPre('cm_necrotic')); if (x) destroy(x, src.card.name); };
// ---- granted enters abilities ----
const cmEtb = {
    regal: (P, o, k) => { if (G.monarch === P.i) P.bf.filter(cmSliver).forEach(x => pumpUntilEnd(x, 1, 1)); else { G.monarch = P.i; log(`${P.name} ${you(P) ? 'become' : 'becomes'} the monarch.`); } },
};
CMD.cm_etbRegal = function (P, e, t, src) { cmEtb.regal(P, src); };
ncPre('cm_taunting', P => foes(P).flatMap(F => F.bf.filter(isCreature)).filter(x => !has(x, 'shroud') && !has(x, 'hexproof')), s => `${s.card.name}: goad target creature an opponent controls`, { rank: cbBest });
CMD.cm_taunting = function (P, e, t, src) { const x = ltLive(ltPre('cm_taunting')); if (x) { goad(x, P.i, cbUntil(P)); log(`${x.card.name} is goaded.`); } };
ncPre('cm_constricting', P => foes(P).flatMap(F => F.bf.filter(isCreature)).filter(x => !has(x, 'shroud') && !has(x, 'hexproof')), s => `${s.card.name}: you may exile target creature an opponent controls until this creature leaves the battlefield`, { optional: true, rank: cbBest });
CMD.cm_constricting = async function (P, e, t, src) { const x = ltLive(ltPre('cm_constricting')); if (x && onBf(src.uid)) await applyEffect(P, { t: 'exileUntilLeaves' }, { o: x }, src); };
ncPre('cm_lavabelly', P => foes(P), s => `${s.card.name}: 1 damage to target player`, { rank: (a, b) => a.life - b.life });
CMD.cm_lavabelly = function (P, e, t, src) { const X = ltLive(ltPre('cm_lavabelly')) || foes(P)[0]; if (X) { damage(X, 1, src); log(`${src.card.name} deals 1 damage to ${X.name}.`); } gainLifeFor(P, 1); };
ncPre('cm_harmonic', P => allPerms().filter(x => /\b(Artifact|Enchantment)\b/.test(x.card.type) && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i)), s => `${s.card.name}: destroy target artifact or enchantment`, { rank: (a, b) => (a.owner === 0 ? 1 : -1) - (b.owner === 0 ? 1 : -1) || permValue(b) - permValue(a) });
CMD.cm_harmonic = function (P, e, t, src) { const x = ltLive(ltPre('cm_harmonic')); if (x) destroy(x, src.card.name); };
// ---- triggers of the Slivers ----
{
    const fr = fire;
    const queue = (P, o, effects, raw) => (G.trigQ = G.trigQ || []).push({ P, o, effects, raw });
    fire = function (ev, ctx) {
        const r = fr.apply(this, arguments);
        try {
            if (!G || !ctx) return r;
            if (ev === 'enters' && ctx.o && cmSliver(ctx.o)) {
                const x = ctx.o, P = G.players[x.owner];
                allPerms().filter(s => Rx(s).cmGrantEtb && !lostAbilities(s) && (Rx(s).cmGrantAll || s.owner === x.owner)).forEach(s => {
                    const id = Rx(s).cmGrantEtb; const eff = id === 'regal' ? cmd('cm_etbRegal') : cmd(`cm_${id}`);
                    queue(P, x, [eff]);
                });
            }
            if (ev === 'hitPlayer' && ctx.src && cmSliver(ctx.src) && ctx.hit && ctx.hit.some(h => h.i !== ctx.src.owner)) {
                const C = G.players[ctx.src.owner];
                allPerms().filter(s => Rx(s).cmSynapse && !lostAbilities(s)).forEach(() => queue(C, ctx.src, [cmd('cm_synapse')]));
                allPerms().filter(s => Rx(s).cmBrood && !lostAbilities(s)).forEach(() => queue(C, ctx.src, [cmd('cm_brood')]));
            }
            if (ev === 'blocked' && ctx.o && cmSliver(ctx.o)) {
                const n = allPerms().filter(s => Rx(s).cmAfflict && !lostAbilities(s) && s.owner === ctx.o.owner).length;
                if (n) { const d = cbDefenderOf(ctx.o); if (d && !d.out) queue(G.players[ctx.o.owner], ctx.o, [cmd('cm_afflict')], { o: ctx.o }); }
            }
            if (ev === 'targeted' && ctx.o && cmSliver(ctx.o) && ctx.by !== ctx.o.owner) {
                const n = allPerms().filter(s => Rx(s).cmDiffusion && !lostAbilities(s) && s.owner === ctx.o.owner).length;
                if (n) queue(G.players[ctx.o.owner], ctx.o, [cmd('cm_diffusion')], { o: ctx.o, by: ctx.by });
            }
        } catch (er) { }
        return r;
    };
    const dm = damage;
    damage = function (t, n, src) {
        const before = t && t.card && t.dmg !== undefined ? t.dmg : null;
        const r = dm.apply(this, arguments);
        try {
            if (before !== null && G && cmSliver(t) && onBf(t.uid)) {
                const got = t.dmg - before;
                if (got > 0) allPerms().filter(s => Rx(s).cmSpiteful && !lostAbilities(s) && s.owner === t.owner).forEach(() => (G.trigQ = G.trigQ || []).push({ P: G.players[t.owner], o: t, effects: [cmd('cm_spiteful')], raw: { n: got } }));
            }
        } catch (er) { }
        return r;
    };
}
CMD.cm_synapse = async function (P, e, t, src) { if (!otcHuman(P) || await askYes(P, `${src.card.name}: draw a card?`, { card: src.card, yes: 'Draw a card', no: 'No' })) drawCards(P, 1); };
CMD.cm_brood = async function (P, e, t, src) { if (!otcHuman(P) || await askYes(P, `${src.card.name}: create a 1/1 Sliver token?`, { card: src.card, yes: 'Create a token', no: 'No' })) otcMakeTok(P, otcTokCard('Sliver', 'Creature \u2014 Sliver', 1, 1, [], '')); };
CMD.cm_afflict = function (P, e, t, src) { const d = cbDefenderOf(src); if (d && !d.out) { d.life -= 2; log(`${d.name} loses 2 life (afflict 2).`); } };
CMD.cm_diffusion = async function (P, e, t, src) {
    const by = G.ctxRaw && G.ctxRaw.by; const it = [...G.stack].reverse().find(x => x.P && x.P.i === by && ((x.target && x.target.o === G.ctxRaw.o) || (x.t && x.t.o === G.ctxRaw.o) || x._tgt === G.ctxRaw.o || (x.o && x.o._tgt && x.o._tgt.o === G.ctxRaw.o)));
    if (!it) return; await applyEffect(P, { t: 'counter', unless: 2 }, { item: it }, src);
};
CMD.cm_spiteful = function (P, e, t, src) { const n = G.ctxRaw && G.ctxRaw.n; if (!n) return; const X = foes(P).sort((a, b) => a.life - b.life)[0]; if (X) { damage(X, n, src); log(`${src.card.name} deals ${n} damage to ${X.name}.`); } };
// ---- For the Ancestors / Harsh Mercy ----
CMD.cm_ancestors = async function (P, e, t, src) {
    const top = []; for (let i = 0; i < 6 && P.library.length; i++) top.push(P.library.pop()); if (!top.length) return;
    const types = {}; top.filter(c => /\bCreature\b/.test(c.card.type)).forEach(c => (c.card.type.split('\u2014')[1] || '').trim().split(/\s+/).filter(Boolean).forEach(w => { types[w] = (types[w] || 0) + 1; }));
    const list = Object.keys(types).sort((a, b) => types[b] - types[a]); let ty = list[0];
    if (otcHuman(P) && list.length) ty = await pickWord(P, `${src.card.name}: choose a creature type`, list);
    const take = ty ? top.filter(c => (c.card.type.split('\u2014')[1] || '').split(/\s+/).includes(ty) || (/Changeling/i.test(c.card.text || ''))) : [];
    let chosen = take; if (otcHuman(P) && take.length) { chosen = []; for (;;) { const l = take.filter(x => !chosen.includes(x)); if (!l.length) break; const c = await pickCard(P, l, `${src.card.name}: reveal a ${ty} card (cancel when done)`, { optional: true }); if (!c) break; chosen.push(c); } }
    chosen.forEach(c => P.hand.push(c)); log(`${P.name} chooses ${ty || 'nothing'}, reveals ${chosen.length} card${chosen.length === 1 ? '' : 's'} and puts them into their hand.`);
    shuffle(top.filter(c => !chosen.includes(c))).forEach(c => P.library.unshift(c));
};
CMD.cm_harshMercy = async function (P, e, t, src) {
    const chosen = [];
    for (const X of G.players.filter(y => !y.out)) {
        const types = {}; X.bf.filter(isCreature).forEach(c => (c.card.type.split('\u2014')[1] || '').trim().split(/\s+/).filter(Boolean).forEach(w => { types[w] = (types[w] || 0) + 1; }));
        const list = Object.keys(types).sort((a, b) => types[b] - types[a]); if (!list.length) { chosen.push(null); continue; }
        chosen.push(otcHuman(X) ? await pickWord(X, `${src.card.name}: choose a creature type`, list) : list[0]);
    }
    const ok = chosen.filter(Boolean); log(`Chosen creature types: ${ok.join(', ') || 'none'}.`);
    allPerms().filter(c => isCreature(c) && !ok.some(ty => hasType(c, ty))).forEach(c => { c.regen = 0; destroy(c, src.card.name); });
};
// ====================== Eldrazi Unbound ======================
const cmColorless = o => !!o && o.card && (o.card.colors || []).length === 0;
TRIG_FN.cm_selfDies = (o, ctx) => ctx.o === o;
TRIG_FN.cm_selfAttacks = (o, ctx) => (ctx.list || []).includes(o);
{
    const fr = fire;
    fire = function (ev, ctx) {
        const r = fr.apply(this, arguments);
        try {
            if (!G || !ctx) return r;
            const q = (P, o, effects, raw) => (G.trigQ = G.trigQ || []).push({ P, o, effects, raw });
            if (ev === 'cast' && ctx.o && ctx.P) {
                const P = ctx.P, sp = ctx.o;
                if (cmColorless(sp)) {
                    if (sp.castFromHand && (sp.card.cmc || 0) >= 7) P.bf.filter(s => Rx(s).cmZhulodok && !lostAbilities(s)).forEach(s => { q(P, s, [cmd('cascadeCast')], { o: sp }); q(P, s, [cmd('cascadeCast')], { o: sp }); });
                    P.bf.filter(s => Rx(s).cmCicada && !lostAbilities(s)).forEach(s => q(P, s, [cmd('cm_cicada')], { o: sp }));
                    if (sp.castFromHand && P.cmMonoTurn !== G.turn && !sp.cmMonoNo && P.bf.some(s => Rx(s).cmMonolith && !lostAbilities(s))) P.cmMonoTurn = G.turn;
                }
            }
            if (ev === 'sacrificed' && ctx.o && !ctx.o.token) {
                const X = G.players[ctx.o.owner];
                allPerms().filter(s => Rx(s).cmBetrays && !lostAbilities(s) && s.owner !== X.i).forEach(s => q(G.players[s.owner], s, [cmd('cm_betrays')], { o: ctx.o }));
            }
            if (ev === 'enters' && ctx.o && ctx.o.card) {
                const o = ctx.o, R0 = Rx(o);
                if (R0.cmJournal) { const n = Math.max(0, ...G.players.map(X => X.bf.filter(isCreature).length)); if (n > 0) addNamedCounter(o, 'suspect', n); }
                if (R0.cmMyriadKick && o.kicked) { const n = foes(G.players[o.owner]).reduce((a, F) => a + F.bf.filter(x => /\bLand\b/.test(x.card.type) && !/\bBasic\b/.test(x.card.type)).length, 0); if (n > 0) addEtbCounters(o, n); }
            }
            if (ev === 'targeted' && ctx.o && ctx.spell && Rx(ctx.o).cmMyriadTarget && !lostAbilities(ctx.o)) q(G.players[ctx.o.owner], ctx.o, [cmd('cm_myriadTarget')], {});
            if (ev === 'attacks' && ctx.list) ctx.list.forEach(a => { if (a.cmAnn2 === G.turn) q(ctrl(a), a, [cmd('sx_annihilate', { n: 2 })], {}); });
        } catch (er) { }
        return r;
    };
    const pc = putCounters;
    putCounters = function (o, n, by) {
        const r = pc.apply(this, arguments);
        try {
            if (G && n > 0 && o && o.card && isCreature(o) && cmColorless(o)) {
                const ow = by && by.i !== undefined ? by.i : o.owner;
                allPerms().filter(s => s !== o && Rx(s).cmOmarthis && !lostAbilities(s) && s.owner === ow).forEach(s => (G.trigQ = G.trigQ || []).push({ P: G.players[s.owner], o: s, effects: [cmd('cm_omarCounter')], raw: {} }));
            }
        } catch (er) { }
        return r;
    };
    const cn = canCastNow;
    canCastNow = function (P, o) {
        if (G && o && o.card && P.hand.includes(o)) {
            const R0 = Rx(o);
            if (R0.cmReveal && !P.hand.some(c => c !== o && cmColorless(c) && /\bCreature\b/.test(c.card.type))) return false;
            if (cmColorless(o) && !R0.flash && P.bf.some(b => Rx(b).cmColorlessFlash && !lostAbilities(b))) { R0.flash = true; try { return cn.apply(this, arguments); } finally { R0.flash = false; } }
        }
        return cn.apply(this, arguments);
    };
    const ccf = canActivate;
    canActivate = function (P, o, a) {
        if (a && a.cmKoz) { const stk = G.stack.filter(it => it.kind === 'spell' && it.o && it.o.card); if (!P.hand.some(c => stk.some(it => (it.o.card.cmc || 0) === (c.card.cmc || 0)))) return false; }
        if (a && a.cmJournal && !o.cmJPaid && !(o.ctr && o.ctr.suspect > 0)) return false;
        return ccf.apply(this, arguments);
    };
    const act0 = activate;
    activate = function (P, o, a) {
        if (a && a.cmJournal && o.ctr && o.ctr.suspect > 0) { o.ctr.suspect--; o.cmJPaid = true; const p = act0.apply(this, arguments); return Promise.resolve(p).then(r => { o.cmJPaid = false; return r; }); }
        return act0.apply(this, arguments);
    };
    const co = costOf;
    costOf = function (P, o) {
        const c = co.apply(this, arguments);
        if (G && o && o.card && c && P.hand.includes(o) && cmColorless(o) && !o.cmMonoNo && P.cmMonoTurn !== G.turn && P.bf.some(s => Rx(s).cmMonolith && !lostAbilities(s))) return { ...c, generic: 0, W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 };
        return c;
    };
    const cs = castSpell;
    castSpell = function (P, o) {
        if (G && o && o.card && !P.isAI && !AUTOPLAY && P.hand.includes(o) && cmColorless(o) && P.cmMonoTurn !== G.turn && !o.cmMonoNo && P.bf.some(s => Rx(s).cmMonolith && !lostAbilities(s)) && costTotal(o.card.cost ? parseCost(o.card.cost) : {}) > 0) {
            const args = arguments, self = this;
            return (async () => { if (!(await askYes(P, `Darksteel Monolith: pay {0} rather than the mana cost of ${o.card.name}?`, { card: o.card, yes: 'Pay {0}', no: 'Pay the mana cost' }))) o.cmMonoNo = true; return cs.apply(self, args); })();
        }
        return cs.apply(this, arguments);
    };
    const vt = validTargets;
    validTargets = function (P, e, src) {
        if (e && e.target === 'cm_colorlessAbility') return G.stack.filter(it => it.kind !== 'spell' && it.P === P && it.o && cmColorless(it.o)).map(item => ({ item }));
        if (e && e.target === 'cm_legendAbility') return G.stack.filter(it => it.kind !== 'spell' && it.P === P && it.o && /\bLegendary\b/.test(it.o.card.type) && !it.o.isCommander && it.o !== src).map(item => ({ item }));
        if (e && e.target === 'spell' && e.filter === 'cm_targetsMine') return G.stack.filter(it => it.target && it.target.o && it.target.o.owner === P.i && it !== undefined).map(item => ({ item }));
        return vt.apply(this, arguments);
    };
    const bp = basePT;
    basePT = function (o, which) { if (G && o && o.cmFlayer === G.turn) return 10; return bp.apply(this, arguments); };
}
CMD.cm_cicada = function (P, e, t, src) { const sp = G.ctxRaw && G.ctxRaw.o; const n = sp ? (sp.card.cmc || 0) : 0; if (!src.tkw.includes('trample')) src.tkw.push('trample'); src.tp += n; src.tq += n; log(`${src.card.name} gains trample and +${n}/+${n} until end of turn.`); };
CMD.cm_omarCounter = async function (P, e, t, src) { if (!onBf(src.uid)) return; if (!otcHuman(P) || await askYes(P, `${src.card.name}: put a +1/+1 counter on it?`, { card: src.card, yes: 'Put a counter', no: 'No' })) putCounters(src, 1, P); };
CMD.cm_omarDies = function (P, e, t, src) { const l = G.ctxRaw && G.ctxRaw.lki; const n = l ? Math.max(0, l.counters || 0) + Object.values(l.ctr || {}).reduce((a, v) => a + Math.max(0, v), 0) : 0; for (let i = 0; i < n; i++) otcManifest(P, P); };
CMD.cm_kozDraw = function (P, e, t, src) { const n = 7 - P.hand.length; if (n > 0) drawCards(P, n); };
{
    const koz = (P) => { const stk = G.stack.filter(it => it.kind === 'spell' && it.o && it.o.card); return P.hand.filter(c => stk.some(it => (it.o.card.cmc || 0) === (c.card.cmc || 0))).map(c => ({ c, its: stk.filter(it => (it.o.card.cmc || 0) === (c.card.cmc || 0)) })); };
    const pay = (P, c) => { pull(P.hand, c); P.gy.push(c); c.discardTurn = G.turn; fire('discarded', { P, o: c }); log(`${P.name} discards ${c.card.name}.`); };
    PRE_CMD.cm_kozCounter = async (P, src) => { const opts = koz(P); if (!opts.length) return null; const cs = opts.map(x => x.c); const c = cs.length === 1 ? cs[0] : await pickCard(P, cs, `${src.card.name}: discard a card with mana value X`, { required: true }); const o = opts.find(x => x.c === c); const its = o.its; const it = its.length === 1 ? its[0] : its[(await askNumber(P, `${src.card.name}: counter which spell? (1 = the first listed)`, 1, its.length, 1)) - 1] || its[0]; pay(P, c); return { item: it }; };
    AI_PRE.cm_kozCounter = (P, src) => { const o = koz(P).filter(x => x.its.some(it => it.P !== P))[0]; if (!o) return null; const it = o.its.find(i => i.P !== P); pay(P, o.c); return { item: it }; };
}
CMD.cm_kozCounter = async function (P, e, t, src) { const p = ltPre('cm_kozCounter'); if (p && p.item && G.stack.includes(p.item)) await applyEffect(P, { t: 'counter' }, { item: p.item }, src); };
// Calamity of the Titans and Titan's Presence: reveal a colorless creature card as an additional cost
{
    const pickRev = async (P, src, rank) => { const l = P.hand.filter(c => c !== src && cmColorless(c) && /\bCreature\b/.test(c.card.type)); if (!l.length) return null; if (!otcHuman(P)) return l.sort((a, b) => rank(b) - rank(a))[0]; return l.length === 1 ? l[0] : await pickCard(P, l, `${src.card.name}: reveal a colorless creature card`, { required: true }); };
    PRE_CMD.cm_calamity = async (P, src) => { const c = await pickRev(P, src, x => x.card.cmc || 0); if (c) log(`${P.name} reveals ${c.card.name}.`); return c ? { mv: c.card.cmc || 0 } : null; };
    AI_PRE.cm_calamity = (P, src) => { const l = P.hand.filter(c => c !== src && cmColorless(c) && /\bCreature\b/.test(c.card.type)).sort((a, b) => (a.card.cmc || 0) - (b.card.cmc || 0)); const mine = P.bf.filter(x => isCreature(x) || Rx(x).kind === 'planeswalker'); const c = l.filter(x => { const mv = x.card.cmc || 0; const own = mine.filter(m => (m.card.cmc || 0) < mv).length; const theirs = foes(P).reduce((a, F) => a + F.bf.filter(m => (isCreature(m) || Rx(m).kind === 'planeswalker') && (m.card.cmc || 0) < mv).length, 0); return theirs > own; })[0]; return c ? { mv: c.card.cmc || 0 } : null; };
    PRE_CMD.cm_titan = async (P, src) => { const l = P.hand.filter(c => c !== src && cmColorless(c) && /\bCreature\b/.test(c.card.type)); if (!l.length) return null; const c = l.length === 1 ? l[0] : await pickCard(P, l, `${src.card.name}: reveal a colorless creature card`, { required: true }); const tg = foes(P).flatMap(F => F.bf).concat(P.bf).filter(x => isCreature(x) && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i)); const t = await pickCard(P, tg, `${src.card.name}: exile target creature if its power is the revealed card's power (${Number(c.card.power) || 0}) or less`, { required: true }); log(`${P.name} reveals ${c.card.name}.`); return { pow: Number(c.card.power) || 0, tgt: t }; };
    AI_PRE.cm_titan = (P, src) => { const l = P.hand.filter(c => c !== src && cmColorless(c) && /\bCreature\b/.test(c.card.type)).sort((a, b) => (Number(b.card.power) || 0) - (Number(a.card.power) || 0)); if (!l.length) return null; const pw = Number(l[0].card.power) || 0; const t = foes(P).flatMap(F => F.bf).filter(x => isCreature(x) && pow(x) <= pw && !has(x, 'hexproof') && !has(x, 'shroud')).sort((a, b) => creatureValue(b) - creatureValue(a))[0]; return t ? { pow: pw, tgt: t } : null; };
}
CMD.cm_calamity = function (P, e, t, src) { const p = ltPre('cm_calamity'); if (!p) return; allPerms().filter(x => (isCreature(x) || Rx(x).kind === 'planeswalker') && (x.card.cmc || 0) < p.mv).forEach(x => leaveBattlefield(x, 'exile')); log(`Each creature and planeswalker with mana value less than ${p.mv} is exiled.`); };
CMD.cm_titan = function (P, e, t, src) { const p = ltPre('cm_titan'); if (!p || !p.tgt || !onBf(p.tgt.uid)) return; if (pow(p.tgt) <= p.pow) leaveBattlefield(p.tgt, 'exile'); else log(`${p.tgt.card.name}'s power is greater than ${p.pow}.`); };
{
    PRE_CMD.cm_desecrate = async (P, src) => { const out = []; for (const F of foes(P)) { const l = F.bf.filter(x => (x.card.cmc || 0) % 2 === 0 && !has(x, 'shroud') && !has(x, 'hexproof')); if (!l.length) continue; const x = await pickCard(P, l, `${src.card.name}: exile up to one permanent ${F.name} controls with an even mana value`, { optional: true }); if (x) out.push(x); } return out; };
    AI_PRE.cm_desecrate = P => foes(P).map(F => F.bf.filter(x => (x.card.cmc || 0) % 2 === 0 && !has(x, 'shroud') && !has(x, 'hexproof')).sort((a, b) => permValue(b) - permValue(a))[0]).filter(Boolean);
}
CMD.cm_desecrate = async function (P, e, t, src) {
    (ltPre('cm_desecrate') || []).forEach(x => { if (onBf(x.uid) && (x.card.cmc || 0) % 2 === 0) leaveBattlefield(x, 'exile'); });
    if (Rx(src).cmAdamant && (src.colorlessSpent || 0) >= 3) { const l = P.gy.filter(c => Rx(c).kind !== 'instant' && Rx(c).kind !== 'sorcery' && (c.card.cmc || 0) % 2 === 1); if (l.length) { const c = otcHuman(P) ? await pickCard(P, l, `${src.card.name}: return a permanent card with an odd mana value`, { required: true }) : l.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0]; if (c) reanimateFrom(P, P, c); } }
};
ncPre('cm_flayer', P => foes(P).flatMap(F => F.bf.filter(isCreature)).filter(x => !has(x, 'shroud') && !has(x, 'hexproof')), s => `${s.card.name}: gain control of target creature until end of turn`, { rank: cbBest });
CMD.cm_flayer = function (P, e, t, src) { const x = ltLive(ltPre('cm_flayer')); if (!x) return; cbControl(x, P, { untap: true, haste: true }); x.tapped = false; x.cmFlayer = G.turn; x.cmAnn2 = G.turn; if (!x.tkw.includes('trample')) x.tkw.push('trample'); permVer++; log(`${x.card.name} is a 10/10 with trample, annihilator 2 and haste until end of turn.`); };
CMD.cm_betrays = function (P, e, t, src) { const c = G.ctxRaw && G.ctxRaw.o; if (!c) return; const X = G.players.find(y => y.gy.includes(c)); if (X) { reanimateFrom(P, X, c); } };
CMD.cm_reshaper = function (P, e, t, src) { const c = P.library[P.library.length - 1]; if (!c) return; log(`${P.name} reveals ${c.card.name}.`); const perm = Rx(c).kind !== 'instant' && Rx(c).kind !== 'sorcery'; if (perm && (c.card.cmc || 0) <= 3) { pull(P.library, c); resetObj(c); putOntoBattlefield(P, c, true); } else { pull(P.library, c); P.hand.push(c); } };
CMD.cm_myriadTarget = function (P, e, t, src) { if (!onBf(src.uid)) return; const n = Math.max(0, pow(src)); dieOrLeave(src, 'gy'); for (let i = 0; i < n; i++) otcMakeTok(P, otcTokCard('Construct', 'Artifact Creature \u2014 Construct', 1, 1, [], '')); };
ncPre('cm_tyriteGod', P => allPerms().filter(x => isCreature(x) && /\bLegendary\b/.test(x.card.type) && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i)), s => `${s.card.name}: target legendary creature becomes a God`, { rank: cbBest });
CMD.cm_tyriteGod = function (P, e, t, src) { const x = ltLive(ltPre('cm_tyriteGod')); if (!x) return; x.addedTypes = x.addedTypes || []; if (!x.addedTypes.includes('God')) x.addedTypes.push('God'); permVer++; putCounters(x, 1, P); log(`${x.card.name} becomes a God.`); };
ncPre('cm_tyriteInd', P => allPerms().filter(x => hasType(x, 'God') && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i)), s => `${s.card.name}: put an indestructible counter on target God`, { rank: cbBest });
CMD.cm_tyriteInd = function (P, e, t, src) { const x = ltLive(ltPre('cm_tyriteInd')); if (x) { x.ctr.indestructible = (x.ctr.indestructible || 0) + 1; permVer++; log(`${x.card.name} gets an indestructible counter.`); } };
CMD.cm_bane = async function (P, e, t, src) { const D = cbDefenderOf(src); if (!D || D.out) return; let n = 2; while (n-- > 0 && D.bf.length) { const x = otcHuman(D) ? await pickCard(D, D.bf, `${src.card.name}: exile a permanent you control (${2 - n} of 2)`, { required: true }) : D.bf.slice().sort((a, b) => permValue(a) - permValue(b))[0]; if (x) leaveBattlefield(x, 'exile'); } };
// ====================== Enduring Enchantments ======================
TRIG_FN.cm_selfEnters = (o, ctx) => ctx.o === o;
const cmEnch = o => !!o && o.card && /\bEnchantment\b/.test(o.card.type);
const cmMVsum = (P, f) => P.bf.filter(f).reduce((a, x) => a + (x.card.cmc || 0), 0);
const cmStarfieldOn = o => !!G && !!o && !!o.uid && !!o.card && cmEnch(o) && !/\bAura\b/.test(o.card.type) && !/\bCreature\b/.test(o.card.type) && permsBy('cmStarfield', a => !!Rx(a).cmStarfield).some(s => s !== o && s.owner === o.owner && !lostAbilities(s)) && onBf(o.uid) && G.players[o.owner].bf.filter(cmEnch).length >= 5;
{
    const land = leaLandCreature;
    leaLandCreature = function (o) { return cmStarfieldOn(o) || land.apply(this, arguments); };
    const apt = leaAnimPT;
    leaAnimPT = function (o) { return cmStarfieldOn(o) ? (o.card.cmc || 0) : apt.apply(this, arguments); };
    const sbf = staticBuffs;
    staticBuffs = function (o) {
        const b = sbf.apply(this, arguments);
        if (G && o && o.card && isCreature(o)) allPerms().filter(s => s.owner === o.owner && Rx(s).cmBoonStatic && !lostAbilities(s)).forEach(s => { const n = (s.ctr && s.ctr.blessing) || 0; b.p += n; b.q += n; });
        return b;
    };
    const fr = fire;
    fire = function (ev, ctx) {
        const r = fr.apply(this, arguments);
        try {
            if (!G || !ctx) return r;
            const q = (P, o, effects, raw) => (G.trigQ = G.trigQ || []).push({ P, o, effects, raw });
            if (ev === 'cast' && ctx.o) ctx.o.cmWasCast = G.turn;
            if (ev === 'enters' && ctx.o && ctx.o.card) {
                const o = ctx.o, P = G.players[o.owner];
                if (Rx(o).cmCacophonyEtb && o.cmWasCast) q(P, o, [cmd('cm_wrathNonEnch')], {});
                if (cmEnch(o)) {
                    P.bf.filter(s => Rx(s).cmBoon && !lostAbilities(s)).forEach(s => { addNamedCounter(s, 'blessing', 1); });
                    P.bf.filter(s => Rx(s).cmCacophony && !lostAbilities(s)).forEach(s => q(P, s, [cmd('cm_cacophonyAnimate')], {}));
                    P.bf.filter(s => Rx(s).cmComposer && !lostAbilities(s)).forEach(s => q(P, s, [cmd('cm_composer')], {}));
                }
            }
            if (ev === 'sacrificed' && ctx.o && cmEnch(ctx.o)) { const P = G.players[ctx.o.owner]; P.bf.filter(s => Rx(s).cmNarci && !lostAbilities(s)).forEach(s => q(P, s, [{ t: 'draw', n: 1 }], {})); }
            if (ev === 'sagaFinal' && ctx.o) { const P = G.players[ctx.o.owner]; P.bf.filter(s => Rx(s).cmNarciSaga && !lostAbilities(s)).forEach(s => q(P, s, [cmd('cm_narciDrain')], { o: ctx.o })); }
        } catch (er) { }
        return r;
    };
    const sca = sagaChapterAt;
    sagaChapterAt = function (P, o, n) {
        const r = sca.apply(this, arguments);
        try { const R = Rx(o); const last = Math.max(...Object.keys(R.saga).map(Number)); if (n >= last && P.bf.some(s => Rx(s).cmNarciSaga && !lostAbilities(s))) { const it = [...(G.trigQ || [])].reverse().find(x => x.o === o); if (it) it.effects = [...it.effects, cmd('cm_sagaMark')]; } } catch (er) { }
        return r;
    };
    const co = costOf;
    costOf = function (P, o) {
        const c = co.apply(this, arguments);
        if (G && o && o.card && c && Rx(o).cmBehemoth && P.hand.includes(o) && typeof c.generic === 'number') { const x = cmMVsum(P, s => cmEnch(s) && !/\bCreature\b/.test(s.card.type)); return { ...c, generic: Math.max(0, c.generic - x) }; }
        return c;
    };
    const ccf = canActivate;
    canActivate = function (P, o, a) { if (a && a.cmQuest3 && !o.cmQPaid && !(o.ctr && o.ctr.quest >= 3)) return false; return ccf.apply(this, arguments); };
    const act0 = activate;
    activate = function (P, o, a) { if (a && a.cmQuest3 && o.ctr && o.ctr.quest >= 3) { o.ctr.quest -= 3; o.cmQPaid = true; const p = act0.apply(this, arguments); return Promise.resolve(p).then(r => { o.cmQPaid = false; return r; }); } return act0.apply(this, arguments); };
    const dp = ecDredgePrompt;
    ecDredgePrompt = async function (P, n) {
        if (G && !P.out && Number.isFinite(n) && n > 0 && P.bf.some(s => Rx(s).cmAbundance && !lostAbilities(s))) {
            let left = n;
            for (let k = 0; k < n; k++) { if (!(await cmAbundance(P))) break; left--; }
            return dp.call(this, P, left);
        }
        return dp.apply(this, arguments);
    };
}
async function cmAbundance(P) {
    const src = P.bf.find(s => Rx(s).cmAbundance && !lostAbilities(s)); if (!src || !P.library.length) return false;
    const w = await pickWord(P, 'Abundance: instead of drawing, reveal until a land or nonland card (or draw normally)', ['Land', 'Nonland', 'Draw normally']);
    if (w !== 'Land' && w !== 'Nonland') return false;
    const want = c => (w === 'Land') === /\bLand\b/.test(c.card.type);
    const rest = []; let hit = null;
    while (P.library.length) { const c = P.library.pop(); if (want(c)) { hit = c; break; } rest.push(c); }
    if (hit) { P.hand.push(hit); log(`${P.name} reveals ${rest.length + 1} card${rest.length ? 's' : ''} and puts ${hit.card.name} into their hand.`); } else log(`${P.name} reveals their whole library and finds no ${w.toLowerCase()} card.`);
    let left = rest.slice();
    while (left.length > 1) { const c = await pickCard(P, left, `Abundance: put on the bottom of your library, in any order (first = nearest the top of the bottom pile)`, { required: true }) || left[0]; P.library.unshift(c); left = left.filter(x => x !== c); }
    left.forEach(c => P.library.unshift(c));
    return true;
}
CMD.cm_sagaMark = function (P, e, t, src) { fire('sagaFinal', { o: src }); };
CMD.cm_narciDrain = function (P, e, t, src) { const sg = G.ctxRaw && G.ctxRaw.o; const x = sg ? (sg.card.cmc || 0) : 0; if (x <= 0) return; foes(P).forEach(F => { F.life -= x; log(`${F.name} loses ${x} life.`); }); gainLifeFor(P, x); };
ncPre('cm_anikthea', P => P.gy.filter(c => cmEnch(c) && !/\bAura\b/.test(c.card.type)), s => `${s.card.name}: exile up to one non-Aura enchantment card from your graveyard`, { optional: true, rank: (a, b) => (b.card.cmc || 0) - (a.card.cmc || 0) });
CMD.cm_anikthea = function (P, e, t, src) { const c = ltPre('cm_anikthea'); if (!c || !gsT(P.gy).includes(c)) return; pull(P.gy, c); P.exile.push(c); const k = ttMakeCard(c.card, { type: ttTypeLine(c.card.type, ['Creature'], ['Zombie']), power: '3', toughness: '3', colors: ['B'] }); tokenCopyOf(P, k); log(`${P.name} creates a 3/3 black Zombie token copy of ${c.card.name}.`); };
{
    const pool = (P, F) => F.bf.filter(x => !/\bSaga\b/.test(x.card.type) && !/\bLand\b/.test(x.card.type) && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i));
    PRE_CMD.cm_helvault = async (P, src) => { const out = []; for (const F of G.players.filter(y => !y.out)) { const l = pool(P, F); if (!l.length) continue; const x = await pickCard(P, l, `${src.card.name}: exile up to one non-Saga, nonland permanent ${F.name} controls`, { optional: true }); if (x) out.push(x); } return out; };
    AI_PRE.cm_helvault = P => G.players.filter(y => !y.out).map(F => pool(P, F).sort((a, b) => (F.i === P.i ? permValue(a) - permValue(b) : permValue(b) - permValue(a)))[0]).filter((x, i) => x && (x.owner !== P.i));
}
CMD.cm_helvault = async function (P, e, t, src) { for (const x of (ltPre('cm_helvault') || [])) if (onBf(x.uid) && onBf(src.uid)) await applyEffect(P, { t: 'exileUntilLeaves' }, { o: x }, src); };
CMD.cm_avacyn = function (P, e, t, src) { otcMakeTok(P, otcTokCard('Avacyn', 'Legendary Creature \u2014 Angel', 8, 8, ['W'], 'Flying, vigilance, indestructible')); };
CMD.cm_cacophonyAnimate = function (P, e, t, src) { if (!onBf(src.uid)) return; ttAnimate(src, 6, 6, ['Nightmare', 'God'], ['menace', 'deathtouch']); src.card = ttMakeCard(src.card, { type: 'Legendary ' + src.card.type }); src.animated = { turn: G.turn, p: 6, q: 6, kw: ['menace', 'deathtouch'] }; permVer++; log(`${src.card.name} becomes a legendary 6/6 Nightmare God creature until end of turn.`); };
CMD.cm_composer = async function (P, e, t, src) { const six = P.bf.filter(cmEnch).length >= 6; const l = P.hand.filter(c => /\bLand\b/.test(c.card.type) || (six && /\bCreature\b/.test(c.card.type))); if (!l.length) return; const c = otcHuman(P) ? await pickCard(P, l, `${src.card.name}: put a ${six ? 'creature or land' : 'land'} card from your hand onto the battlefield tapped`, { optional: true }) : l.sort((a, b) => (/\bLand\b/.test(b.card.type) ? 1 : 0) - (/\bLand\b/.test(a.card.type) ? 1 : 0) || (b.card.cmc || 0) - (a.card.cmc || 0))[0]; if (!c) return; pull(P.hand, c); resetObj(c); putOntoBattlefield(P, c, true); c.tapped = true; };
ncPre('cm_starfield', P => P.gy.filter(cmEnch), s => `${s.card.name}: you may return target enchantment card from your graveyard to the battlefield`, { optional: true, rank: (a, b) => (b.card.cmc || 0) - (a.card.cmc || 0) });
CMD.cm_starfield = function (P, e, t, src) { const c = ltPre('cm_starfield'); if (c && gsT(P.gy).includes(c)) reanimateFrom(P, P, c); };
CMD.cm_bretagard = async function (P, e, t, src) {
    const toks = P.bf.filter(x => x.token && (isCreature(x) || /\bArtifact\b/.test(x.card.type))); const byName = {}; toks.forEach(x => { if (!byName[x.card.name]) byName[x.card.name] = x; });
    let list = Object.values(byName);
    if (otcHuman(P)) { const pick = []; for (;;) { const l = list.filter(x => !pick.includes(x)); if (!l.length) break; const c = await pickCard(P, l, `${src.card.name}: choose a token to copy (cancel when done)`, { optional: true }); if (!c) break; pick.push(c); } list = pick; }
    list.forEach(x => tokenCopyOf(P, x.card));
};
ncPre('cm_calix3', P => allPerms().filter(x => x.owner !== P.i && (isCreature(x) || cmEnch(x)) && !has(x, 'shroud') && !has(x, 'hexproof')), s => `${s.card.name}: exile target creature or enchantment you don't control`, { rank: (a, b) => permValue(b) - permValue(a) });
ncPre('cm_calix3b', P => P.bf.filter(x => cmEnch(x) && !has(x, 'shroud')), s => `${s.card.name}: until target enchantment you control leaves the battlefield`, { rank: (a, b) => (b.card.cmc || 0) - (a.card.cmc || 0) });
CMD.cm_calix3 = async function (P, e, t, src) { const x = ltLive(ltPre('cm_calix3')), en = ltLive(ltPre('cm_calix3b')); if (x && en) await applyEffect(P, { t: 'exileUntilLeaves' }, { o: x }, { ...src, uid: en.uid, card: en.card, owner: en.owner, __cm: true }); };
CMD.cm_calix7 = function (P, e, t, src) { P.gy.filter(cmEnch).forEach(c => { if (P.gy.includes(c)) reanimateFrom(P, P, c); }); };
CMD.cm_wrathNonEnch = function (P, e, t, src) { allPerms().filter(x => isCreature(x) && !cmEnch(x)).forEach(x => destroy(x, src.card.name)); };
CMD.cm_millAll = function (P, e, t, src) { G.players.filter(y => !y.out).forEach(X => doMill(X, e.n)); };
{
    PRE_CMD.cm_bindII = async (P, src) => { const l = G.players.flatMap(X => X.gy); const out = []; for (let i = 0; i < 2; i++) { const r = l.filter(c => !out.includes(c)); if (!r.length) break; const c = await pickCard(P, r, `${src.card.name}: exile up to two target cards from graveyards (${i + 1} of 2)`, { optional: true }); if (!c) break; out.push(c); } return out; };
    AI_PRE.cm_bindII = P => G.players.filter(y => y.i !== P.i).flatMap(X => X.gy).filter(c => /\bCreature\b/.test(c.card.type)).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0)).slice(0, 2);
}
CMD.cm_bindII = function (P, e, t, src) { let n = 0; (ltPre('cm_bindII') || []).forEach(c => { const X = G.players.find(y => y.gy.includes(c)); if (X) { pull(X.gy, c); X.exile.push(c); if (/\bCreature\b/.test(c.card.type)) n++; } }); if (n) gainLifeFor(P, n); };
ncPre('cm_bindIII', P => P.gy.filter(c => /\b(Creature|Land)\b/.test(c.card.type)), s => `${s.card.name}: return target creature or land card from your graveyard to your hand`, { rank: (a, b) => (b.card.cmc || 0) - (a.card.cmc || 0) });
CMD.cm_bindIII = function (P, e, t, src) { const c = ltPre('cm_bindIII'); if (c && P.gy.includes(c)) { pull(P.gy, c); resetObj(c); P.hand.push(c); log(`${c.card.name} returns to ${P.name}'s hand.`); } };
CMD.cm_indestructible = function (P, e, t, src) { if (onBf(src.uid) && !src.tkw.includes('indestructible')) { src.tkw.push('indestructible'); log(`${src.card.name} gains indestructible until end of turn.`); } };
CMD.cm_khalni = async function (P, e, t, src) { await nkOrdealLands(P, src); };
// ===== Planeswalker Party (CMM) =====
const cmIsPW = o => !!o && !!o.card && /\bPlaneswalker\b/.test(o.card.type);
const cmPWs = P => P.bf.filter(cmIsPW);
const cmPWTypes = o => ((o.card.type.split('\u2014')[1] || '').trim().split(/\s+/)).filter(Boolean);
COUNT_EXTRA.push([/^cmLegPW$/, () => o => G.players[o.owner].bf.filter(x => (isCreature(x) && /\bLegendary\b/.test(x.card.type)) || cmIsPW(x)).length]);
TRIG_FN.cm_myPWEnters = (o, ctx) => !!ctx.o && ctx.o !== o && cmIsPW(ctx.o) && ctx.o.owner === o.owner && (o.ctr.loyalty || 0) > 0;
TRIG_FN.cm_selfKicked = (o, ctx) => ctx.o === o && !!o.kicked;
TRIG_FN.cm_castPW = (o, ctx) => !!ctx.o && ctx.P && ctx.P.i === o.owner && /\bPlaneswalker\b/.test(ctx.o.card.type);
TRIG_FN.cm_noLoy = (o, ctx) => { const P = G.players[o.owner]; return P.cmLoyTurn !== G.turn; };
{
    const pm = permMatches;
    permMatches = function (o, f, P) {
        if (f === 'cm:myPW') return cmIsPW(o) && ctrl(o) === P;
        if (f === 'cm:myPerm') return ctrl(o) === P;
        return pm.apply(this, arguments);
    };
}
const cmLoyPlus = (P, n) => { n = Math.max(0, n); return n; };
const cmAddLoy = (x, n) => { x.ctr.loyalty = (x.ctr.loyalty || 0) + n; log(`${x.card.name} gets ${n === 1 ? 'a loyalty counter' : n + ' loyalty counters'}.`); };
// Oath of Gideon: planeswalkers enter with an additional loyalty counter
function cmOathPlus(o) { if (!G || !o) return 0; return G.players[o.owner].bf.filter(x => Rx(x).cmOathGideon && !lostAbilities(x)).length; }
// loyalty abilities more than once a turn: Oath of Teferi (twice) and The Chain Veil (one more)
function cmLoyAgain(P, o) {
    const base = 1 + (P.bf.some(x => Rx(x).cmOathTeferi && !lostAbilities(x)) ? 1 : 0) + (o.cmVeil === G.turn ? 1 : 0);
    return (o.loyNTurn === G.turn ? o.loyN || 0 : 0) < base;
}
// ---- stack helpers for emblems and reflexive triggers ----
const cmStackTrig = (P, src, effects, target, name) => { const it = { id: stackSeq++, kind: 'trigger', o: src, P, target, effects, name, key: null }; G.stack.push(it); if (target && target.o) fire('targeted', { o: target.o, by: P.i }); renderGame(); return it; };
const cmEmbSrc = (P, name) => makeObj({ name, type: 'Emblem', text: '', id: `cm-emb-${name}`, cost: '', cmc: 0, colors: [] }, P.i);
async function cmEmblemFire(q) {
    const src = cmEmbSrc(q.P, q.name), fx = [{ t: 'dmg', n: q.n, target: 'any' }];
    const target = await chooseTarget(q.P, fx[0], src, false);
    if (!target) { log(`${q.name} has no legal target.`); return; }
    cmStackTrig(q.P, src, fx, target, q.name);
    log(`${q.name} triggers targeting ${targetName(target)}.`);
}
// ---- Teyo: attacks only at the nearest opponent in a direction ----
const cmNearest = (X, dir) => { const n = G.players.length; for (let k = 1; k < n; k++) { const j = (X.i + (dir === 'Left' ? k : -k) + n * 2) % n; if (!G.players[j].out) return j; } return null; };
{
    const cb = cmdBarredFrom;
    cmdBarredFrom = function (o, i) {
        if (G && G.cmTeyo && G.turn < G.cmTeyo.until && o && o.owner !== undefined && cmNearest(G.players[o.owner], G.cmTeyo.dir) !== i) return true;
        return cb.apply(this, arguments);
    };
}
// ---- Silent Arbiter ----
{
    const arb = () => !!G && permsBy('cmArb', x => !!Rx(x).cmArbiter && !lostAbilities(x)).length > 0;
    const caf = cmdAttackFilter;
    cmdAttackFilter = function (P, list) { const l = caf.apply(this, arguments); if (arb() && l.length > 1) { log(`No more than one creature can attack each combat (Silent Arbiter): only ${l[0].card.name} attacks.`); return l.slice(0, 1); } return l; };
    const fm = fixMenace;
    fixMenace = function () {
        const r = fm.apply(this, arguments);
        if (arb()) { const all = Object.entries(G.blocks); let kept = false; all.forEach(([a, bs]) => { if (kept) { delete G.blocks[a]; return; } if (bs.length) { G.blocks[a] = bs.slice(0, 1); kept = true; if (bs.length > 1 || all.length > 1) log('No more than one creature can block each combat (Silent Arbiter).'); } }); }
        return r;
    };
}
// ---- Onakke Oathkeeper: attacking a planeswalker costs {1} each ----
{
    const at = auraTaxOn;
    auraTaxOn = function (o) {
        let n = at.apply(this, arguments);
        if (G && o && o.attackPW) { const w = onBf(o.attackPW); if (w && permsBy('cmOath', x => !!Rx(x).cmOathkeeper && !lostAbilities(x) && x.owner === w.owner).length) n += 1; }
        return n;
    };
}
// ---- Gideon Jura: creatures attack him if able ----
{
    const fa = forcedAttack;
    forcedAttack = function (o) {
        const X = G && o && G.players[o.owner];
        if (X && X.cmGideon && G.turn === X.cmGideon.turn && onBf(X.cmGideon.uid) && isCreature(o)) return true;
        return fa.apply(this, arguments);
    };
    const da = declareAttackers;
    declareAttackers = function (P, list) {
        const g = P && P.cmGideon && G.turn === P.cmGideon.turn ? onBf(P.cmGideon.uid) : null;
        if (g) list.forEach(o => { o.attackPW = g.uid; if (G.players.length > 2) o.atkTo = g.owner; });
        return da.apply(this, arguments);
    };
}
// ---- prevention: Gideon this turn, Ajani's emblem ----
{
    const dm = damage;
    damage = function (target, n, src) {
        if (G && n > 0 && target) {
            if (target.card && target.cmPrevent === G.turn) { log(`All damage to ${target.card.name} is prevented.`); return 0; }
            const victim = target.life !== undefined ? target : (cmIsPW(target) ? ctrl(target) : null);
            if (victim && (victim.emblems || []).includes('cmAjani') && n > 1) { log(`${victim.name}'s emblem prevents all but 1 of that damage.`); n = 1; }
        }
        return dm.call(this, target, n, src);
    };
}
// ---- loyalty abilities: record, copy (Leori, Jaya's Phoenix, Repeated Reverberation) ----
{
    const ac = activate;
    activate = async function (P, o, a) {
        if (a && a.cmShaku) {
            const pool = P.bf.filter(x => !x.tapped && /\bLegendary\b/.test(x.card.type));
            if (!pool.length) return false;
            const x = otcHuman(P) && pool.length > 1 ? await pickCard(P, pool, `${o.card.name}: tap an untapped legendary permanent you control`, { required: true }) : pool.slice().sort((p, q) => permValue(p) - permValue(q))[0];
            if (!x) return false;
            x.tapped = true; fire('tapped', { o: x });
        }
        if (a && G && (a.loyalty !== undefined || (a.cost && a.cost.mana && a.cost.mana.x && typeof k4MagusReady === 'function' && k4MagusReady(P)))) G.cmLoyPending = { P, o, a };
        let r; try { r = await ac.apply(this, arguments); } finally { if (G) G.cmLoyPending = null; }
        if (r !== false && a && a.loyalty !== undefined && G) P.cmLoyTurn = G.turn;
        return r;
    };
    const fr = fire;
    fire = function (ev, ctx) {
        const r = fr.apply(this, arguments);
        try {
            if (G && ev === 'cast' && ctx && ctx.P && ctx.o) {
                const P = ctx.P, noncre = !/\bCreature\b/.test(ctx.o.card.type);
                if (P.cmReverb === G.turn && /\b(Instant|Sorcery)\b/.test(ctx.o.card.type)) { const it = [...G.stack].reverse().find(i => i.o === ctx.o && i.kind !== 'trigger'); if (it) { P.cmReverb = 0; (G.cbQ = G.cbQ || []).push({ P, item: it, spell: true }); (G.cbQ = G.cbQ || []).push({ P, item: it, spell: true }); log('Repeated Reverberation copies the spell twice.'); } }
                (P.emblems || []).forEach(e => {
                    if (e === 'cmChandra') (G.cmEmbQ = G.cmEmbQ || []).push({ P, n: 5, name: 'Chandra\'s emblem' });
                    if (e === 'cmNarset' && noncre) (G.cmEmbQ = G.cmEmbQ || []).push({ P, n: 2, name: 'Narset\'s emblem' });
                });
            }
            if (G && ev === 'hitPlayer' && ctx && ctx.src && ctx.src.cmBird === G.turn && onBf(ctx.src.uid)) (G.cmBirdQ = G.cmBirdQ || []).push(ctx.src);
        } catch (er) { }
        return r;
    };
    const rs = runStack;
    // a loyalty ability is on the stack: copy it for Leori, Jaya's Phoenix and Repeated Reverberation before anyone passes
    const loyCopies = () => {
        const pend = G && G.cmLoyPending; if (!pend) return;
        const it = [...G.stack].reverse().find(i => i.o === pend.o && i.ability && !i.copy && !i.cmLoySeen); if (!it) return;
        G.cmLoyPending = null; it.cmLoySeen = true; const P = pend.P, o = pend.o;
        if (pend.a && pend.a.loyalty === undefined) { if (typeof k4MagusTake === 'function' && k4MagusTake(P)) (G.cbQ = G.cbQ || []).push({ P, item: it }); return; }
        if (P.cmLeori && P.cmLeori.turn === G.turn && hasType(o, P.cmLeori.type)) (G.cbQ = G.cbQ || []).push({ P, item: it });
        if (P.cmCopyNext && P.cmCopyNext.length) { P.cmCopyNext.shift(); (G.cbQ = G.cbQ || []).push({ P, item: it }); }
        if (P.cmReverb === G.turn) { P.cmReverb = 0; (G.cbQ = G.cbQ || []).push({ P, item: it }); (G.cbQ = G.cbQ || []).push({ P, item: it }); log('Repeated Reverberation copies the ability twice.'); }
    };
    runStack = function () {
        loyCopies();
        if (!(G && ((G.cmEmbQ && G.cmEmbQ.length) || (G.cmBirdQ && G.cmBirdQ.length)))) return rs.apply(this, arguments);
        const self = this, args = arguments;
        return (async () => {
            for (let n = 0; G && G.cmEmbQ && G.cmEmbQ.length && n < 20; n++) await cmEmblemFire(G.cmEmbQ.shift());
            for (let n = 0; G && G.cmBirdQ && G.cmBirdQ.length && n < 20; n++) { const b = G.cmBirdQ.shift(); if (onBf(b.uid)) cmStackTrig(ctrl(b), b, [{ t: 'scry', n: 1 }], null, `${b.card.name}'s ability`); }
            return rs.apply(self, args);
        })();
    };
}
// ---- Commodore Guff ----
CMD.cm_guffEnd = function (P, e, t, src) { const x = t && t.o && onBf(t.o.uid); if (x && cmIsPW(x)) cmAddLoy(x, 1); };
CMD.cm_guffMinus = function (P, e, t, src) { const X = cmPWs(P).length; drawCards(P, X); foes(P).forEach(F => { damage(F, X, src); log(`${src.card.name} deals ${X} damage to ${F.name}.`); }); };
// ---- Leori ----
CMD.cm_leori = async function (P, e, t, src) {
    const all = new Set(); P.bf.concat(P.hand, P.gy, P.library, P.exile).filter(cmIsPW).forEach(x => cmPWTypes(x).forEach(w => all.add(w)));
    G.players.forEach(X => X.bf.filter(cmIsPW).forEach(x => cmPWTypes(x).forEach(w => all.add(w))));
    const list = [...all]; if (!list.length) return;
    const mine = cmPWs(P).flatMap(cmPWTypes); const count = w => mine.filter(m => m === w).length;
    let pick = list.slice().sort((a, b) => count(b) - count(a))[0];
    if (otcHuman(P) && list.length > 1) pick = await pickWord(P, `${src.card.name}: choose a planeswalker type`, list) || pick;
    P.cmLeori = { turn: G.turn, type: pick };
    log(`${P.name} chooses the planeswalker type ${pick}: abilities of ${pick} planeswalkers are copied this turn.`);
};
// ---- Gatewatch Beacon ----
CMD.cm_beaconMove = async function (P, e, t, src) {
    const w = G.ctxObj; if (!w || !onBf(w.uid) || (src.ctr.loyalty || 0) <= 0) return;
    if (!(P.isAI || AUTOPLAY || await askYes(P, `${src.card.name}: move a loyalty counter onto ${w.card.name}?`, { card: src.card }))) return;
    src.ctr.loyalty--; w.ctr.loyalty = (w.ctr.loyalty || 0) + 1; log(`${src.card.name} moves a loyalty counter onto ${w.card.name}.`);
};
// ---- Onakke Oathkeeper ----
ncPre('cm_oathReturn', P => P.gy.filter(c => /\bPlaneswalker\b/.test(c.card.type)), s => `${s.card.name}: return target planeswalker card from your graveyard to the battlefield`, { rank: (a, b) => (b.card.cmc || 0) - (a.card.cmc || 0) });
CMD.cm_oathReturn = function (P, e, t, src) { const c = ltPre('cm_oathReturn'); if (!c || !P.gy.includes(c)) return; pull(P.gy, c); putOntoBattlefield(P, c, false); log(`${c.card.name} returns to the battlefield.`); };
// ---- Teyo ----
CMD.cm_teyo = async function (P, e, t, src) {
    let dir = 'Left'; if (otcHuman(P)) dir = await pickWord(P, `${src.card.name}: choose left or right`, ['Left', 'Right']) || dir;
    G.cmTeyo = { dir, until: mkUntilNext(P), by: P.i };
    log(`${src.card.name}: until ${P.name}'s next turn, each player may attack only the nearest opponent to the ${dir.toLowerCase()} and planeswalkers that opponent controls.`);
};
// ---- Sparkshaper Visionary ----
cbPreMany('cm_sparkshaper', P => cmPWs(P), 99, s => `${s.card.name}: choose planeswalkers to become 3/3 Birds`, (a, b) => (b.ctr.loyalty || 0) - (a.ctr.loyalty || 0));
CMD.cm_sparkshaper = function (P, e, t, src) {
    (ltPre('cm_sparkshaper') || []).map(ltLive).filter(Boolean).forEach(x => { ttAnimate(x, 3, 3, ['Bird'], ['flying', 'hexproof'], ['U']); x.cmBird = G.turn; log(`${x.card.name} becomes a 3/3 blue Bird creature with flying and hexproof until end of turn.`); });
};
// ---- Vronos ----
cbPreMany('cm_vronosPlus', (P, src) => cmPWs(P).filter(x => x !== src), 2, s => `${s.card.name}: up to two other planeswalkers phase out at the next end step`, (a, b) => (a.ctr.loyalty || 0) - (b.ctr.loyalty || 0));
CMD.cm_vronosPlus = function (P, e, t, src) {
    (ltPre('cm_vronosPlus') || []).map(ltLive).filter(Boolean).forEach(x => { (G.mcEndBack = G.mcEndBack || []).push({ turn: G.turn, fn: () => { if (onBf(x.uid)) phaseOut(x); } }); log(`${x.card.name} will phase out at the beginning of the next end step.`); });
};
{
    const okTarget = (P, x) => !/\bLand\b/.test(x.card.type) && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i) && !protFrom(x, null);
    PRE_CMD.cm_vronosMinus = async (P, src) => { const out = []; for (const F of foes(P)) { const l = F.bf.filter(x => okTarget(P, x)); if (!l.length) continue; const c = await pickCard(P, l, `${src.card.name}: return up to one target nonland permanent ${F.name} controls to its owner's hand`, { optional: true }); if (c) out.push(c); } return out; };
    AI_PRE.cm_vronosMinus = (P, src) => foes(P).map(F => F.bf.filter(x => okTarget(P, x)).sort((a, b) => permValue(b) - permValue(a))[0]).filter(Boolean);
}
CMD.cm_vronosMinus = function (P, e, t, src) { (ltPre('cm_vronosMinus') || []).map(ltLive).filter(Boolean).forEach(x => { log(`${x.card.name} returns to ${G.players[x.owner].name}'s hand.`); leaveBattlefield(x, 'hand'); }); };
ncPre('cm_vronosUlt', P => P.bf.filter(x => /\bArtifact\b/.test(x.card.type)), s => `${s.card.name}: target artifact you control becomes a 9/9 Construct`, { rank: (a, b) => (b.card.cmc || 0) - (a.card.cmc || 0) });
CMD.cm_vronosUlt = function (P, e, t, src) {
    const x = ltLive(ltPre('cm_vronosUlt')); if (!x) return;
    x.card = ttMakeCard(x.card, { type: ttTypeLine(x.card.type, ['Artifact', 'Creature'], ['Construct']) }); x.permAnimated = { p: 9, q: 9 };
    ['vigilance', 'indestructible', 'unblockable'].forEach(k => { if (!x.tkw.includes(k)) x.tkw.push(k); });
    x.sick = x.enteredTurn === G.turn && !x.noSick ? x.sick : false;
    log(`${x.card.name} becomes a 9/9 Construct artifact creature with vigilance, indestructible and "can't be blocked".`);
};
// ---- Chandra, Legacy of Fire ----
CMD.cm_chandraEnd = function (P, e, t, src) { const X = cmPWs(P).length; foes(P).forEach(F => { damage(F, X, src); log(`${src.card.name} deals ${X} damage to ${F.name}.`); }); };
CMD.cm_chandraMana = function (P, e, t, src) { const n = cmPWs(P).length; P.pool = (P.pool || []).concat(Array(n).fill('R')); log(`${P.name} adds ${'{R}'.repeat(n)}.`); };
CMD.cm_chandraZero = async function (P, e, t, src) {
    const chosen = []; const pool = () => P.bf.filter(x => (x.ctr.loyalty || 0) > 0 && !chosen.includes(x));
    if (otcHuman(P)) { for (let g = 0; g < 40; g++) { const l = pool(); if (!l.length) break; const c = await pickCard(P, l, `${src.card.name}: remove a loyalty counter from a permanent you control (${chosen.length} so far; None to stop)`, { optional: true }); if (!c) break; chosen.push(c); } }
    else { pool().filter(x => x !== src && (x.ctr.loyalty || 0) >= 4).forEach(x => chosen.push(x)); if ((src.ctr.loyalty || 0) >= 3) chosen.push(src); }
    chosen.forEach(x => { x.ctr.loyalty--; });
    const n = chosen.length; if (!n) return; log(`${src.card.name} removes ${n} loyalty counter${n === 1 ? '' : 's'}.`);
    let k = 0; for (let i = 0; i < n && P.library.length; i++) { const c = P.library.pop(); P.exile.push(c); c.playUntil = G.turn; k++; }
    log(`${P.name} exiles ${k} card${k === 1 ? '' : 's'} from the top of their library and may play them this turn.`);
};
// ---- Guff Rewrites History ----
{
    const okT = (P, X, x) => !/\bEnchantment\b/.test(x.card.type) && !/\bLand\b/.test(x.card.type) && !has(x, 'shroud') && !(has(x, 'hexproof') && X.i !== P.i) && !protFrom(x, null);
    PRE_CMD.cm_guffHistory = async (P, src) => {
        const out = [];
        for (const X of G.players.filter(y => !y.out)) { const l = X.bf.filter(x => okT(P, X, x)); if (!l.length) continue; const c = await pickCard(P, l, `${src.card.name}: choose target nonenchantment, nonland permanent ${X.i === P.i ? 'you control' : X.name + ' controls'}`, { required: true }); if (c) out.push(c); }
        return out;
    };
    AI_PRE.cm_guffHistory = (P, src) => G.players.filter(y => !y.out).map(X => { const l = X.bf.filter(x => okT(P, X, x)); return X.i === P.i ? l.sort((a, b) => permValue(a) - permValue(b))[0] : l.sort((a, b) => permValue(b) - permValue(a))[0]; }).filter(Boolean);
}
CMD.cm_guffHistory = async function (P, e, t, src) {
    const picks = (ltPre('cm_guffHistory') || []).map(ltLive).filter(Boolean); if (!picks.length) return;
    const who = [];
    picks.forEach(x => { const X = G.players[x.owner], C = ctrl(x); if (!C) return; who.push(C); const nm = x.card.name; leaveBattlefield(x, 'library'); if (!x.token) { const H = G.players[x.owner]; H.library = shuffle(H.library); } log(`${nm} is shuffled into ${X.name}'s library.`); });
    for (const C of [...new Set(who)]) {
        const shown = []; let hit = null;
        while (C.library.length) { const c = C.library.pop(); shown.push(c); if (!/\bLand\b/.test(c.card.type)) { hit = c; break; } }
        if (hit) { pull(shown, hit); C.exile.push(hit); log(`${C.name} exiles ${hit.card.name}.`); }
        C.library.unshift(...shuffle(shown));
        if (hit && C.exile.includes(hit) && (C.isAI || AUTOPLAY || await askYes(C, `${hit.card.name}: cast it without paying its mana cost?`, { card: hit.card }))) await castFreeFrom(C, hit);
    }
};
// ---- Jaya's Phoenix ----
CMD.cm_phoenixArm = function (P, e, t, src) { (P.cmCopyNext = P.cmCopyNext || []).push(G.turn); P.cmCopyNext = P.cmCopyNext.filter(n => n === G.turn); log(`${src.card.name}: the next loyalty ability ${P.name} activates this turn will be copied.`); };
CMD.cm_phoenixBack = async function (P, e, t, src) {
    if (!P.gy.includes(src)) return;
    if (!(P.isAI || AUTOPLAY || await askYes(P, `${src.card.name}: return it from your graveyard to the battlefield?`, { card: src.card }))) return;
    pull(P.gy, src); putOntoBattlefield(P, src, false); log(`${src.card.name} returns to the battlefield.`);
};
// ---- Ajani Steadfast ----
CMD.cm_ajaniMinus = function (P, e, t, src) { P.bf.filter(isCreature).forEach(x => putCounters(x, 1, P)); cmPWs(P).filter(x => x !== src).forEach(x => cmAddLoy(x, 1)); };
CMD.cm_ajaniEmblem = function (P, e, t, src) { P.emblems = P.emblems || []; P.emblems.push('cmAjani'); log(`${P.name} gets an emblem: damage to them or their planeswalkers is prevented except for 1.`); };
// ---- Deploy the Gatewatch ----
CMD.cm_deploy = async function (P, e, t, src) {
    const top = []; for (let i = 0; i < 7 && P.library.length; i++) top.push(P.library.pop());
    const chosen = [];
    for (let k = 0; k < 2; k++) { const l = top.filter(c => cmIsPW(c) && !chosen.includes(c)); if (!l.length) break; const c = (P.isAI || AUTOPLAY) ? l.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] : await pickCard(P, l, `${src.card.name}: put up to two planeswalker cards onto the battlefield (${k + 1} of 2)`, { optional: true }); if (!c) break; chosen.push(c); }
    chosen.forEach(c => { pull(top, c); putOntoBattlefield(P, c, false); if (Rx(c).etb.length) (G.trigQ = G.trigQ || []).push({ P, o: c, effects: Rx(c).etb }); });
    P.library.unshift(...shuffle(top)); log(`${P.name} puts ${chosen.length} planeswalker${chosen.length === 1 ? '' : 's'} onto the battlefield and the rest on the bottom of their library.`);
};
// ---- Gideon Jura ----
CMD.cm_gideonPlus = function (P, e, t, src) {
    const X = t && t.p; if (!X) return;
    let n = 1, s = seatAfter(G.active); while (s !== X && n < 12) { s = seatAfter(s.i); n++; }
    X.cmGideon = { turn: G.turn + n, uid: src.uid }; log(`During ${X.name}'s next turn, their creatures attack ${src.card.name} if able.`);
};
CMD.cm_gideonZero = function (P, e, t, src) { ttAnimate(src, 6, 6, ['Human', 'Soldier'], [], null); src.cmPrevent = G.turn; log(`${src.card.name} becomes a 6/6 Human Soldier creature until end of turn; all damage to him is prevented.`); };
// ---- Jace, Mirror Mage ----
CMD.cm_jaceCopy = function (P, e, t, src) {
    const card = ttMakeCard(src.card, { type: src.card.type.replace(/\bLegendary\s+/, '') });
    const tok = otcMakeTok(P, card); if (tok) { tok.ctr.loyalty = 1; log(`A copy of ${src.card.name} enters with 1 loyalty.`); }
};
CMD.cm_jaceZero = function (P, e, t, src) {
    const c = P.library[P.library.length - 1]; if (!c) return; drawCards(P, 1); const mv = c.card.cmc || 0; log(`${P.name} reveals ${c.card.name} (mana value ${mv}).`);
    src.ctr.loyalty = Math.max(0, (src.ctr.loyalty || 0) - mv);
};
CMD.cm_oathJace = function (P, e, t, src) { const X = cmPWs(P).length; if (X > 0) resolveEffects(P, [{ t: 'scry', n: X }], null, src); };
// ---- Chandra, Torch of Defiance ----
CMD.cm_chandraTorch = async function (P, e, t, src) {
    const c = P.library.pop(); if (!c) return; P.exile.push(c); log(`${P.name} exiles ${c.card.name}.`);
    let cast = false;
    if (!/\bLand\b/.test(c.card.type) && canPay(P, c) && (P.isAI || AUTOPLAY || await askYes(P, `${c.card.name}: cast it?`, { card: c.card, yes: 'Cast it', no: 'Don\'t cast' }))) cast = await castPaying(P, c);
    if (!cast) foes(P).forEach(F => { damage(F, 2, src); log(`${src.card.name} deals 2 damage to ${F.name}.`); });
};
CMD.cm_chandraEmblem = function (P, e, t, src) { P.emblems = P.emblems || []; P.emblems.push('cmChandra'); log(`${P.name} gets an emblem: whenever they cast a spell, it deals 5 damage to any target.`); };
// ---- Repeated Reverberation ----
CMD.cm_reverb = function (P, e, t, src) { P.cmReverb = G.turn; log(`${P.name}: when they next cast an instant or sorcery spell or activate a loyalty ability this turn, it is copied twice.`); };
// ---- Sarkhan the Masterless ----
CMD.cm_sarkhanTrig = function (P, e, t, src) { const x = G.ctxObj; if (!x || !onBf(x.uid)) return; P.bf.filter(d => hasType(d, 'Dragon') && isCreature(d)).forEach(d => { if (onBf(x.uid)) { damage(x, 1, d); log(`${d.card.name} deals 1 damage to ${x.card.name}.`); } }); };
CMD.cm_sarkhanPlus = function (P, e, t, src) { cmPWs(P).forEach(x => { ttAnimate(x, 4, 4, ['Dragon'], ['flying'], ['R']); log(`${x.card.name} becomes a 4/4 red Dragon creature with flying until end of turn.`); }); };
// ---- Nahiri, the Harbinger ----
CMD.cm_nahiriUlt = async function (P, e, t, src) {
    const x = await bSearch(P, c => /\b(Artifact|Creature)\b/.test(c.card.type), 'search for an artifact or creature card to put onto the battlefield', src, 'bf');
    if (!x || !onBf(x.uid)) return;
    if (!x.tkw.includes('haste')) x.tkw.push('haste'); x.sick = false;
    (G.mcEndBack = G.mcEndBack || []).push({ turn: G.turn, fn: () => { if (onBf(x.uid) && !x.token) { leaveBattlefield(x, 'hand'); log(`${x.card.name} returns to ${P.name}'s hand.`); } } });
};
// ---- Narset of the Ancient Way ----
CMD.cm_narsetPlus = async function (P, e, t, src) {
    gainLifeFor(P, 2);
    let c = 'U'; const opts = ['U', 'R', 'W'];
    if (otcHuman(P)) c = await pickWord(P, `${src.card.name}: add one mana (only for noncreature spells)`, opts) || c;
    P.pool = (P.pool || []).concat([`${c}:NonCreature`]); log(`${P.name} adds {${c}} (only for noncreature spells).`);
};
CMD.cm_narsetMinus = async function (P, e, t, src) {
    drawCards(P, 1);
    if (!P.hand.length) return;
    const c = (P.isAI || AUTOPLAY) ? (() => { const nl = P.hand.filter(x => !/\bLand\b/.test(x.card.type)); return nl.length ? nl.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] : null; })() : await pickCard(P, P.hand, `${src.card.name}: you may discard a card`, { optional: true });
    if (!c) return;
    pull(P.hand, c); P.gy.push(c); log(`${P.name} discards ${c.card.name}.`); fire('discarded', { o: c, P });
    if (!/\bLand\b/.test(c.card.type)) {
        const fx = cmd('cm_narsetHit', { target: 'perm', filter: 'creature or planeswalker', n: c.card.cmc || 0, good: false });
        const target = await chooseTarget(P, fx, src, false);
        if (target) cmStackTrig(P, src, [fx], target, `${src.card.name}'s ability`);
        else log(`${src.card.name}'s ability has no legal target.`);
    }
};
CMD.cm_narsetEmblem = function (P, e, t, src) { P.emblems = P.emblems || []; P.emblems.push('cmNarset'); log(`${P.name} gets an emblem: whenever they cast a noncreature spell, it deals 2 damage to any target.`); };
// ---- Oath of Teferi ----
CMD.cm_oathTeferi = function (P, e, t, src) {
    const x = t && t.o && onBf(t.o.uid); if (!x || x === src) return;
    const nm = x.card.name, home = x.owner, tok = x.token; leaveBattlefield(x, 'exile'); log(`${nm} is exiled.`);
    if (tok) return;
    (G.mcEndBack = G.mcEndBack || []).push({ turn: G.turn, fn: () => { const H = G.players.find(X => X.exile.includes(x)); if (H) { pull(H.exile, x); putOntoBattlefield(G.players[home], x, false); log(`${nm} returns to the battlefield.`); } } });
};
// ---- The Chain Veil ----
CMD.cm_veilLose = function (P, e, t, src) { P.life -= 2; P.lostTurn = G.turn; P.lostN = (P.lostN || 0) + 2; fire('loseLife', { P, n: 2 }); log(`${P.name} loses 2 life (${src.card.name}).`); };
CMD.cm_veilAgain = function (P, e, t, src) { cmPWs(P).forEach(x => { x.cmVeil = G.turn; }); log(`${P.name} may activate one more loyalty ability of each planeswalker this turn.`); };
// ---- Mobilized District ----
CMD.cm_district = function (P, e, t, src) { ttAnimate(src, 3, 3, ['Citizen'], ['vigilance'], null); log(`${src.card.name} becomes a 3/3 Citizen creature with vigilance until end of turn. It's still a land.`); };
// ---- scores for the computer ----
Object.assign(CMD_SCORE, { cm_guffMinus: () => 6, cm_chandraMana: () => 2, cm_chandraZero: () => 3, cm_guffHistory: () => 5, cm_ajaniMinus: () => 4, cm_ajaniEmblem: () => 5, cm_deploy: () => 8, cm_gideonPlus: () => 3, cm_gideonZero: () => 1, cm_jaceZero: () => 3, cm_chandraTorch: () => 5, cm_chandraEmblem: () => 6, cm_reverb: () => 2, cm_sarkhanPlus: () => 3, cm_nahiriUlt: () => 7, cm_narsetPlus: () => 3, cm_narsetMinus: () => 4, cm_narsetEmblem: () => 6, cm_teyo: () => 2, cm_vronosPlus: () => 2, cm_vronosMinus: () => 5, cm_vronosUlt: () => 6, cm_leori: () => 2, cm_veilAgain: () => 3, cm_district: () => 2 });
CMD.cm_narsetHit = function (P, e, t, src) { const x = t && t.o && onBf(t.o.uid); if (x) { damage(x, e.n || 0, src); log(`${src.card.name} deals ${e.n || 0} damage to ${x.card.name}.`); } };
Object.assign(CMD_AITARGET, { cm_narsetHit: (P, e, src, valid, c) => { const th = valid.filter(v => v.o && v.o.owner !== P.i); return th.sort((a, b) => permValue(b.o) - permValue(a.o))[0] || null; } });
// ===== Legends' Legacy (DMC) =====
const cmLegend = o => !!o && !!o.card && /\bLegendary\b/.test(o.card.type);
TRIG_FN.cm_castLegend = (o, ctx) => !!ctx.o && ctx.P && ctx.P.i === o.owner && cmLegend(ctx.o);
TRIG_FN.cm_landLegend = (o, ctx) => !!ctx.o && ctx.P && ctx.P.i === o.owner && cmLegend(ctx.o) && /\bLand\b/.test(ctx.o.card.type);
TRIG_FN.cm_cadricEnters = (o, ctx) => !!ctx.o && ctx.o !== o && !ctx.o.token && ctx.o.owner === o.owner && cmLegend(ctx.o) && !/\bToken\b/.test(ctx.o.card.type);
COUNT_EXTRA.push([/^cmBorca$/, () => o => (o.cmNote && o.cmNote.turn === G.turn ? o.cmNote.max : 0)]);
// ---- Dihada ----
ncPre('cm_dihadaPlus', P => allPerms().filter(x => isCreature(x) && cmLegend(x) && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i)), s => `${s.card.name}: up to one target legendary creature gains vigilance, lifelink and indestructible`, { optional: true, rank: (a, b) => (a.owner === b.owner ? 0 : a.owner === G.active ? -1 : 1) || creatureValue(b) - creatureValue(a) });
CMD.cm_dihadaPlus = function (P, e, t, src) { const x = ltLive(ltPre('cm_dihadaPlus')); if (!x) return; x.cmDihada = { until: mkUntilNext(P) }; log(`${x.card.name} gains vigilance, lifelink and indestructible until ${P.name}'s next turn.`); };
CMD.cm_dihadaMinus = async function (P, e, t, src) {
    const top = []; for (let i = 0; i < 4 && P.library.length; i++) top.push(P.library.pop());
    const take = [];
    if (otcHuman(P)) { for (let k = 0; k < 4; k++) { const l = top.filter(c => cmLegend(c) && !take.includes(c)); if (!l.length) break; const c = await pickCard(P, l, `${src.card.name}: put any number of legendary cards into your hand (${take.length} so far; None to stop)`, { optional: true }); if (!c) break; take.push(c); } }
    else top.filter(cmLegend).forEach(c => take.push(c));
    take.forEach(c => { pull(top, c); P.hand.push(c); }); top.forEach(c => { P.gy.push(c); });
    log(`${P.name} puts ${take.length} legendary card${take.length === 1 ? '' : 's'} into their hand and ${top.length} into their graveyard.`);
    for (let i = 0; i < top.length; i++) makeArtifactToken(P, 'treasure');
};
CMD.cm_dihadaUlt = function (P, e, t, src) {
    allPerms().filter(x => !/\bLand\b/.test(x.card.type)).forEach(x => { if (x.owner !== P.i && ctrl(x) !== P) cbControl(x, P, { untap: true, haste: true }); else { x.tapped = false; if (!x.tkw.includes('haste')) x.tkw.push('haste'); } });
    log(`${P.name} gains control of all nonland permanents until end of turn, untaps them, and they gain haste.`);
};
{
    const sb = staticBuffs;
    staticBuffs = function (o) {
        const b = sb.apply(this, arguments);
        if (!G || !o || !o.card) return b;
        if (o.cmDihada && G.turn < o.cmDihada.until) ['vigilance', 'lifelink', 'indestructible'].forEach(k => { if (!b.kw.includes(k)) b.kw.push(k); });
        if (isCreature(o) && cmLegend(o)) {
            const P = ctrl(o);
            if (P) {
                const pod = P.bf.filter(x => Rx(x).cmPodium && !lostAbilities(x)).length;
                if (pod) { const n = P.bf.filter(x => x !== o && isCreature(x) && cmLegend(x)).length; b.p += pod * n; b.q += pod * n; }
                if (!b.kw.includes('menace') && P.bf.some(x => x !== o && Rx(x).cmShanidMenace && !lostAbilities(x))) b.kw.push('menace');
            }
        }
        if (isCreature(o)) attachmentsOf(o.uid).filter(a => Rx(a).cmTenza && !lostAbilities(a)).forEach(a => { b.p += 1; b.q += 1; if (cmLegend(o)) { b.p += 2; b.q += 2; } if ((o.card.colors || []).includes('R') && !b.kw.includes('trample')) b.kw.push('trample'); });
        return b;
    };
}
// ---- Bell Borca: note the mana value of each card put into exile ----
function cmExileWatch() {
    if (!G) return;
    const bells = permsBy('cmBell', x => !!Rx(x).cmBell && !lostAbilities(x)), init = !!G.cmExSeen, old = G.cmExSeen || new Set(), now = new Set();
    G.players.forEach(X => X.exile.forEach(c => {
        now.add(c);
        if (init && !old.has(c) && bells.length) { const mv = c.card.cmc || 0; bells.forEach(b => { if (!b.cmNote || b.cmNote.turn !== G.turn) b.cmNote = { turn: G.turn, max: 0 }; if (mv > b.cmNote.max) b.cmNote.max = mv; }); }
    }));
    G.cmExSeen = now;
}
{ const sb = sba; sba = function () { const r = sb.apply(this, arguments); try { cmExileWatch(); } catch (er) { } return r; }; }
// ---- Primevals' Glorious Rebirth, Kaya's Wrath ----
CMD.cm_rebirth = function (P, e, t, src) { P.gy.filter(c => cmLegend(c) && !/\b(Instant|Sorcery)\b/.test(c.card.type)).forEach(c => { if (P.gy.includes(c)) reanimateFrom(P, P, c); }); };
CMD.cm_kayaWrath = function (P, e, t, src) {
    const mine = P.bf.filter(isCreature); allPerms().filter(isCreature).forEach(x => destroy(x, src.card.name));
    const n = mine.filter(x => !onBf(x.uid)).length; if (n) gainLifeFor(P, n);
};
// ---- Heroes' Podium ----
CMD.cm_podium = async function (P, e, t, src) {
    const X = e.n || 0, top = []; for (let i = 0; i < X && P.library.length; i++) top.push(P.library.pop());
    const l = top.filter(c => cmLegend(c) && /\bCreature\b/.test(c.card.type));
    let pick = null; if (l.length) pick = otcHuman(P) ? await pickCard(P, l, `${src.card.name}: you may reveal a legendary creature card and put it into your hand`, { optional: true }) : l.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
    if (pick) { pull(top, pick); P.hand.push(pick); log(`${P.name} reveals ${pick.card.name} and puts it into their hand.`); }
    P.library.unshift(...shuffle(top));
};
// ---- Circle of Loyalty: affinity for Knights ----
{
    const co = costOf;
    costOf = function (P, o) {
        const c = co.apply(this, arguments);
        if (G && o && o.card && c && Rx(o).cmAffinityKnights && P.hand.includes(o) && typeof c.generic === 'number') { const n = P.bf.filter(x => hasType(x, 'Knight')).length; return { ...c, generic: Math.max(0, c.generic - n) }; }
        return c;
    };
}
// ---- Cadric ----
CMD.cm_cadric = async function (P, e, t, src) {
    const x = G.ctxObj; if (!x || !onBf(x.uid)) return;
    const plan = planPayment(P, parseCost('{1}')); if (!plan) return;
    if (!(P.isAI || AUTOPLAY || await askYes(P, `${src.card.name}: pay {1} to create a hasty token copy of ${x.card.name}?`, { card: src.card }))) return;
    const pay = planPayment(P, parseCost('{1}')); if (!pay) return; pay.forEach(s => tapSource(P, s));
    const tok = tokenCopyOf(P, x.card); if (!tok) return; if (!tok.tkw.includes('haste')) tok.tkw.push('haste'); tok.sick = false;
    (G.mcEndBack = G.mcEndBack || []).push({ turn: G.turn, fn: () => { if (onBf(tok.uid)) { log(`${tok.card.name} is sacrificed.`); dieOrLeave(tok, 'gy'); } } });
    log(`${P.name} pays {1}: a token copy of ${x.card.name} with haste enters; it is sacrificed at the next end step.`);
};
// ---- Gerrard's Hourglass Pendant and Moira: things put into a graveyard from the battlefield this turn ----
{
    const lb = leaveBattlefield;
    leaveBattlefield = function (o, zone) { const was = !!(G && o && onBf(o.uid)); const r = lb.apply(this, arguments); if (was && zone === 'gy' && !o.token) o.cmFromBfTurn = G.turn; return r; };
    if (typeof mkSkipExtra === 'function') { const ms = mkSkipExtra; mkSkipExtra = function (P) { return ms.apply(this, arguments) || (!!G && permsBy('cmPendant', x => !!Rx(x).cmPendantSkip && !lostAbilities(x)).length > 0); }; }
}
CMD.cm_pendantBack = function (P, e, t, src) {
    const back = P.gy.filter(c => c.cmFromBfTurn === G.turn && /\b(Artifact|Creature|Enchantment|Land)\b/.test(c.card.type));
    back.forEach(c => { if (P.gy.includes(c)) { reanimateFrom(P, P, c); c.tapped = true; } }); log(`${P.name} returns ${back.length} card${back.length === 1 ? '' : 's'} to the battlefield tapped.`);
};
ncPre('cm_moira', P => P.gy.filter(c => c.cmFromBfTurn === G.turn && /\bCreature\b/.test(c.card.type)), s => `${s.card.name}: return target creature card put into your graveyard from the battlefield this turn`, { rank: (a, b) => (b.card.cmc || 0) - (a.card.cmc || 0) });
CMD.cm_moira = function (P, e, t, src) { const c = ltPre('cm_moira'); if (c && gsT(P.gy).includes(c)) { reanimateFrom(P, P, c); log(`${c.card.name} returns to the battlefield.`); } };
// ---- Verrak: pay the life again to copy the ability ----
{
    const ac = activate;
    activate = async function (P, o, a) {
        const paid = a && a.loyalty === undefined && a.cost ? (a.cost.life || 0) + (a.cost.lifeIdentity ? cmdrIdentity(P).length : 0) : 0;
        if (paid > 0 && G && !(a.effects || []).every(x => x.t === 'addMana') && permsBy('cmVerrak', x => !!Rx(x).cmVerrak && !lostAbilities(x)).length) G.cmVerrakPending = { P, o, a, paid };
        try { return await ac.apply(this, arguments); } finally { if (G) G.cmVerrakPending = null; }
    };
    const rs = runStack;
    runStack = function () {
        const pend = G && G.cmVerrakPending;
        if (!pend) return rs.apply(this, arguments);
        const it = [...G.stack].reverse().find(i => i.o === pend.o && i.ability && !i.copy && !i.cmVerSeen);
        if (!it) return rs.apply(this, arguments);
        G.cmVerrakPending = null; it.cmVerSeen = true;
        const self = this, args = arguments;
        return (async () => {
            const { P, paid } = pend;
            for (const v of P.bf.filter(x => Rx(x).cmVerrak && !lostAbilities(x))) {
                if (P.life <= paid) break;
                if (!(P.isAI || AUTOPLAY ? P.life >= paid + 8 : await askYes(P, `${v.card.name}: pay ${paid} life again to copy ${it.name}?`, { card: v.card }))) continue;
                P.life -= paid; P.lostTurn = G.turn; P.lostN = (P.lostN || 0) + paid; fire('loseLife', { P, n: paid }); log(`${P.name} pays ${paid} life again (${v.card.name}).`);
                await cbCopyAbility(P, it);
            }
            return rs.apply(self, args);
        })();
    };
}
Object.assign(CMD_SCORE, { cm_dihadaPlus: () => 3, cm_dihadaMinus: () => 6, cm_dihadaUlt: () => 8, cm_rebirth: () => 7, cm_kayaWrath: () => 5, cm_podium: () => 3, cm_pendantBack: () => 3 });
// ===== Painbow (DMC) =====
const cmNColors = o => ((o && o.card && o.card.colors) || []).length;
const cmMulti = o => cmNColors(o) >= 2;
TRIG_FN.cm_myMultiDies = (o, ctx) => !!ctx.o && ctx.o !== o && ctx.o.owner === o.owner && cmMulti(ctx.o);
TRIG_FN.cm_firstSpell = (o, ctx) => !!ctx.P && ctx.P.i === o.owner && ctx.n === 1;
TRIG_FN.cm_myLandTapped = (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && ctx.o.tapped && /\bLand\b/.test(ctx.o.card.type);
TRIG_FN.cm_castMulti = (o, ctx) => !!ctx.o && ctx.P && ctx.P.i === o.owner && cmMulti(ctx.o);
TRIG_FN.cm_spawnLeaves = (o, ctx) => ctx.o === o;
TRIG_FN.cm_okaHit = (o, ctx) => (ctx.hit || []).some(H => cmAttackedMe(H, o.owner));
// ---- who attacked whom: the last turn of each player ----
function cmAttackedMe(H, myIdx) { const e = (H.cmAtkHist || []).filter(x => x.turn < G.turn).slice(-1)[0]; return !!e && e.set.includes(myIdx); }
{
    const fr = fire;
    fire = function (ev, ctx) {
        const r = fr.apply(this, arguments);
        try {
            if (G && ev === 'attacks' && ctx && ctx.list && ctx.list.length) {
                const X = G.players[ctx.list[0].owner]; if (X) {
                    X.cmAtkHist = X.cmAtkHist || []; let e = X.cmAtkHist[X.cmAtkHist.length - 1]; if (!e || e.turn !== G.turn) { e = { turn: G.turn, set: [] }; X.cmAtkHist.push(e); if (X.cmAtkHist.length > 4) X.cmAtkHist.shift(); }
                    G.players.forEach(Y => { if (Y.i !== X.i && ctx.list.some(a => attackAimedAt(a, Y.i)) && !e.set.includes(Y.i)) e.set.push(Y.i); });
                }
            }
            // Archelos: other permanents enter tapped (while it is tapped) or untapped (while it is untapped)
            if (G && (ev === 'enters' || ev === 'landfall') && ctx && ctx.o && ctx.o.card) {
                const a = permsBy('cmArch', x => (Rx(x).cmArchelos || Rx(x).cmArchelosUp) && x !== ctx.o && !lostAbilities(x))[0];
                if (a) { const want = !!a.tapped; if (ctx.o.tapped !== want) { ctx.o.tapped = want; log(`${ctx.o.card.name} enters ${want ? 'tapped' : 'untapped'} (${a.card.name}).`); } }
            }
        } catch (er) { }
        return r;
    };
}
// ---- statics: Knight of New Alara, Rienne ----
{
    const sb = staticBuffs;
    staticBuffs = function (o) {
        const b = sb.apply(this, arguments);
        if (!G || !o || !o.card || !isCreature(o) || !cmMulti(o)) return b;
        const P = ctrl(o); if (!P) return b;
        const kn = P.bf.filter(x => x !== o && Rx(x).cmKnightNA && !lostAbilities(x)).length; if (kn) { b.p += kn * cmNColors(o); b.q += kn * cmNColors(o); }
        const ri = P.bf.filter(x => x !== o && Rx(x).cmRienne && !lostAbilities(x)).length; if (ri) b.p += ri;
        return b;
    };
    const hc = hasConvoke;
    hasConvoke = function (o) { if (G && o && o.card && o.owner !== undefined && G.players[o.owner] && cmMulti(o) && G.players[o.owner].bf.some(x => Rx(x).cmWayfarer && !lostAbilities(x))) return true; return hc.apply(this, arguments); };
}
// ---- Jared Carthalion ----
CMD.cm_jaredPlus = function (P, e, t, src) { const k = otcMakeTok(P, otcTokCard('Kavu', 'Creature \u2014 Kavu', 3, 3, ['W', 'U', 'B', 'R', 'G'], 'Trample')); if (k) log(`${P.name} creates a 3/3 Kavu creature token with trample that's all colors.`); };
cbPreMany('cm_jaredMinus', P => allPerms().filter(x => isCreature(x) && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i)), 2, s => `${s.card.name}: choose up to two target creatures`, (a, b) => (a.owner === b.owner ? 0 : a.owner === G.active ? -1 : 1) || cmNColors(b) - cmNColors(a));
CMD.cm_jaredMinus = function (P, e, t, src) { (ltPre('cm_jaredMinus') || []).map(ltLive).filter(Boolean).forEach(x => { const n = cmNColors(x); if (n) { putCounters(x, n, P); log(`${x.card.name} gets ${n} +1/+1 counter${n === 1 ? '' : 's'}.`); } }); };
ncPre('cm_jaredUlt', P => P.gy.filter(cmMulti), s => `${s.card.name}: return target multicolored card from your graveyard to your hand`, { rank: (a, b) => cmNColors(b) - cmNColors(a) || (b.card.cmc || 0) - (a.card.cmc || 0) });
CMD.cm_jaredUlt = function (P, e, t, src) { const c = ltPre('cm_jaredUlt'); if (!c || !gsT(P.gy).includes(c)) return; pull(P.gy, c); resetObj(c); P.hand.push(c); log(`${c.card.name} returns to ${P.name}'s hand.`); if (cmNColors(c) >= 5) { drawCards(P, 1); makeArtifactToken(P, 'treasure'); makeArtifactToken(P, 'treasure'); } };
// ---- O-Kagachi ----
{
    const pool = (P, hit) => (hit || []).filter(H => cmAttackedMe(H, P.i)).flatMap(H => H.bf.filter(x => !/\bLand\b/.test(x.card.type) && !has(x, 'shroud') && !(has(x, 'hexproof') && H.i !== P.i)));
    PRE_CMD.cm_oka = async (P, src) => { const l = pool(P, G.p1Raw && G.p1Raw.hit); if (!l.length) return null; return await pickCard(P, l, `${src.card.name}: exile target nonland permanent that player controls`, { required: true }); };
    AI_PRE.cm_oka = (P, src) => pool(P, G.p1Raw && G.p1Raw.hit).sort((a, b) => permValue(b) - permValue(a))[0] || null;
}
CMD.cm_oka = function (P, e, t, src) { const x = ltLive(ltPre('cm_oka')); if (x) { log(`${x.card.name} is exiled.`); leaveBattlefield(x, 'exile'); } };
// ---- Illuna and Nethroi (mutate) ----
CMD.cm_illuna = async function (P, e, t, src) {
    let hit = null; const seen = [];
    while (P.library.length) { const c = P.library.pop(); seen.push(c); if (!/\b(Land|Instant|Sorcery)\b/.test(c.card.type)) { hit = c; break; } }
    seen.forEach(c => P.exile.push(c)); if (!hit) { log(`${P.name} exiles ${seen.length} cards and finds no nonland permanent card.`); return; }
    pull(P.exile, hit); log(`${P.name} exiles ${seen.length} card${seen.length === 1 ? '' : 's'} and finds ${hit.card.name}.`);
    const bf = P.isAI || AUTOPLAY ? true : await askYes(P, `${hit.card.name}: put it onto the battlefield? (No = into your hand)`, { card: hit.card, yes: 'Battlefield', no: 'Hand' });
    if (bf) { putOntoBattlefield(P, hit, false); if (Rx(hit).etb.length) (G.trigQ = G.trigQ || []).push({ P, o: hit, effects: Rx(hit).etb }); } else P.hand.push(hit);
};
{
    const pick = async (P, src) => {
        const pool = gsT(P.gy).filter(c => /\bCreature\b/.test(c.card.type)), out = []; let total = 0;
        if (!otcHuman(P)) { pool.slice().sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0)).forEach(c => { const pw = Number(c.card.power) || 0; if (total + pw <= 10) { out.push(c); total += pw; } }); return out; }
        for (let k = 0; k < 20; k++) { const l = pool.filter(c => !out.includes(c) && total + (Number(c.card.power) || 0) <= 10); if (!l.length) break; const c = await pickCard(P, l, `${src.card.name}: return creature cards with total power 10 or less (${total} so far; None to stop)`, { optional: true }); if (!c) break; out.push(c); total += Number(c.card.power) || 0; }
        return out;
    };
    PRE_CMD.cm_nethroi = pick; AI_PRE.cm_nethroi = (P, src) => { const out = []; let total = 0; gsT(P.gy).filter(c => /\bCreature\b/.test(c.card.type)).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0)).forEach(c => { const pw = Number(c.card.power) || 0; if (total + pw <= 10) { out.push(c); total += pw; } }); return out; };
}
CMD.cm_nethroi = function (P, e, t, src) { (ltPre('cm_nethroi') || []).forEach(c => { if (gsT(P.gy).includes(c)) { reanimateFrom(P, P, c); log(`${c.card.name} returns to the battlefield.`); } }); };
// ---- Maelstrom Archangel ----
CMD.cm_maelstromAngel = async function (P, e, t, src) {
    const l = P.hand.filter(c => !/\bLand\b/.test(c.card.type) && Rx(c).support !== 'none'); if (!l.length) return;
    const c = otcHuman(P) ? await pickCard(P, l, `${src.card.name}: you may cast a spell from your hand without paying its mana cost`, { optional: true }) : l.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
    if (c) await otcCastFree(P, c);
};
// ---- Rienne ----
CMD.cm_rienneBack = function (P, e, t, src) {
    const c = G.ctxObj; if (!c || c.token) return;
    (G.mcEndBack = G.mcEndBack || []).push({ turn: G.turn, fn: () => { const H = G.players[c.owner]; if (H && H.gy.includes(c)) { pull(H.gy, c); resetObj(c); H.hand.push(c); log(`${c.card.name} returns to ${H.name}'s hand (Rienne).`); } } });
};
// ---- Duneblast, Radiant Flames, Echoing Truth, Iridian Maelstrom ----
CMD.cm_duneblast = async function (P, e, t, src) {
    const all = allPerms().filter(isCreature); if (!all.length) return;
    let keep = null;
    if (otcHuman(P)) keep = await pickCard(P, all, `${src.card.name}: choose up to one creature (destroy the rest)`, { optional: true });
    else { const mine = all.filter(x => x.owner === P.i).sort((a, b) => creatureValue(b) - creatureValue(a))[0]; const worth = mine && creatureValue(mine) > all.filter(x => x.owner !== P.i).reduce((m, x) => Math.max(m, creatureValue(x)), 0) * 0.5; keep = worth ? mine : null; }
    all.filter(x => x !== keep).forEach(x => destroy(x, src.card.name));
};
CMD.cm_radiantFlames = function (P, e, t, src) { const X = (src.colorsSpent || []).length; log(`${src.card.name}: ${X} color${X === 1 ? '' : 's'} of mana was spent.`); if (X > 0) allPerms().filter(isCreature).forEach(x => damage(x, X, src)); };
CMD.cm_echoingTruth = function (P, e, t, src) { const x = t && t.o && onBf(t.o.uid); if (!x) return; const nm = x.card.name; allPerms().filter(y => y.card.name === nm && !/\bLand\b/.test(y.card.type)).forEach(y => { log(`${y.card.name} returns to its owner's hand.`); leaveBattlefield(y, 'hand'); }); };
CMD.cm_iridian = function (P, e, t, src) { allPerms().filter(x => isCreature(x) && cmNColors(x) < 5).forEach(x => destroy(x, src.card.name)); };
// ---- Tiller Engine ----
{
    const foePool = P => foes(P).flatMap(F => F.bf.filter(x => !/\bLand\b/.test(x.card.type) && !has(x, 'shroud') && !has(x, 'hexproof')));
    PRE_CMD.cm_tiller = async (P, src) => {
        const l = foePool(P); let mode = 0;
        if (otcHuman(P)) { const i = await askMode(P, `${src.card.name}: choose one`, ['Untap that land', ...(l.length ? ['Tap target nonland permanent an opponent controls'] : [])]); mode = i === 1 ? 1 : 0; }
        if (mode === 1) { const x = await pickCard(P, l, `${src.card.name}: tap target nonland permanent an opponent controls`, { required: true }); return { mode, x }; }
        return { mode: 0 };
    };
    AI_PRE.cm_tiller = (P, src) => ({ mode: 0 });
}
CMD.cm_tiller = function (P, e, t, src) {
    const s = ltPre('cm_tiller') || { mode: 0 };
    if (s.mode === 1) { const x = ltLive(s.x); if (x) { x.tapped = true; fire('tapped', { o: x }); log(`${x.card.name} becomes tapped.`); } }
    else { const l = G.ctxObj; if (l && onBf(l.uid)) { l.tapped = false; log(`${l.card.name} untaps.`); } }
};
// ---- Unite the Coalition ----
{
    const MODES = ['Target permanent phases out', 'Target player draws a card', 'Exile target player\'s graveyard', '~ deals 2 damage to any target', 'Destroy target artifact or enchantment'];
    const okPerm = (P, x) => !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i);
    const livePl = () => G.players.filter(x => !x.out);
    async function pickAny(P, src) { const l = allPerms().filter(x => (isCreature(x) || cmIsPW(x)) && okPerm(P, x)); const w = l.length ? await askMode(P, `${src.card.name}: deal 2 damage to`, ['A player', 'A creature or planeswalker']) : 0; return w === 1 ? { o: await pickCard(P, l, `${src.card.name}: deals 2 damage to`, { required: true }) } : { p: await pickPlayer(P, livePl(), `${src.card.name}: 2 damage to`) }; }
    PRE_CMD.cm_unite = async (P, src) => {
        const out = [];
        for (let k = 0; k < 5; k++) {
            const arts = allPerms().filter(x => /\b(Artifact|Enchantment)\b/.test(x.card.type) && okPerm(P, x));
            const labels = MODES.map(m => m.replace('~', src.card.name)); const i = await askMode(P, `${src.card.name}: choose mode ${k + 1} of 5`, labels); const m = i >= 0 ? i : 1;
            let tgt = null;
            if (m === 0) { const l = allPerms().filter(x => okPerm(P, x)); tgt = { o: await pickCard(P, l, `${src.card.name}: target permanent phases out`, { required: true }) }; }
            else if (m === 1 || m === 2) tgt = { p: await pickPlayer(P, livePl(), m === 1 ? `${src.card.name}: target player draws` : `${src.card.name}: exile the graveyard of`) };
            else if (m === 3) tgt = await pickAny(P, src);
            else tgt = arts.length ? { o: await pickCard(P, arts, `${src.card.name}: destroy target artifact or enchantment`, { required: true }) } : null;
            out.push({ m, tgt });
        }
        return out;
    };
    AI_PRE.cm_unite = (P, src) => {
        const out = [], foesL = foes(P).filter(x => !x.out); const arts = allPerms().filter(x => /\b(Artifact|Enchantment)\b/.test(x.card.type) && x.owner !== P.i && okPerm(P, x)).sort((a, b) => permValue(b) - permValue(a)); const hit = {};
        for (let k = 0; k < 5; k++) {
            const killable = allPerms().filter(x => isCreature(x) && x.owner !== P.i && okPerm(P, x) && tou(x) - (x.dmg || 0) - (hit[x.uid] || 0) <= 2).sort((a, b) => creatureValue(b) - creatureValue(a))[0];
            if (arts.length && out.filter(o => o.m === 4).length < arts.length && k % 2 === 0) { out.push({ m: 4, tgt: { o: arts[out.filter(o => o.m === 4).length] } }); continue; }
            if (killable) { hit[killable.uid] = (hit[killable.uid] || 0) + 2; out.push({ m: 3, tgt: { o: killable } }); continue; }
            if (k < 3 && foesL.length) { out.push({ m: 3, tgt: { p: foesL.slice().sort((a, b) => a.life - b.life)[0] } }); continue; }
            out.push({ m: 1, tgt: { p: P } });
        }
        return out;
    };
    CMD.cm_unite = function (P, e, t, src) {
        const list = (ltPre('cm_unite') || []).slice().sort((a, b) => a.m - b.m);
        list.forEach(({ m, tgt }) => {
            if (!tgt) return; const x = tgt.o ? onBf(tgt.o.uid) : null, X = tgt.p;
            if (m === 0 && x) phaseOut(x);
            else if (m === 1 && X) drawCards(X, 1);
            else if (m === 2 && X) { const n = X.gy.length; X.gy.splice(0).forEach(c => X.exile.push(c)); log(`${X.name}'s graveyard (${n} cards) is exiled.`); }
            else if (m === 3) { if (x) { damage(x, 2, src); log(`${src.card.name} deals 2 damage to ${x.card.name}.`); } else if (X) { damage(X, 2, src); log(`${src.card.name} deals 2 damage to ${X.name}.`); } }
            else if (m === 4 && x) destroy(x, src.card.name);
        });
    };
}
// ---- Mana Cannons ----
CMD.cm_cannons = function (P, e, t, src) {
    const sp = G.ctxRaw && G.ctxRaw.o; const X = sp ? cmNColors(sp) : 0; if (!X || !t) return;
    const x = t.o ? onBf(t.o.uid) : null; if (x) damage(x, X, src); else if (t.p) damage(t.p, X, src); else return;
    log(`${src.card.name} deals ${X} damage to ${x ? x.card.name : t.p.name}.`);
};
Object.assign(CMD_AITARGET, { cm_cannons: (P, e, src, valid, c) => { const X = (G.p1Raw && G.p1Raw.o ? cmNColors(G.p1Raw.o) : 2) || 2; const th = valid.filter(v => v.o && v.o.owner !== P.i && tou(v.o) - (v.o.dmg || 0) <= X).sort((a, b) => permValue(b.o) - permValue(a.o))[0]; if (th) return th; const p = valid.filter(v => v.p && v.p.i !== P.i).sort((a, b) => a.p.life - b.p.life)[0]; return p || valid.find(v => v.o && v.o.owner !== P.i) || null; } });
// ---- Primeval Spawn ----
{
    const cs = castSpell;
    castSpell = async function (P, o) { if (o && o.card && Rx(o).cmColorsSpent) o.colorsSpent = []; return cs.apply(this, arguments); };
    const rt = resolveTop;
    resolveTop = async function () {
        const top = G && G.stack[G.stack.length - 1];
        if (top && top.kind === 'spell' && top.o && Rx(top.o).cmSpawn) top.o.cmResolving = { paid: (top.o.colorsSpent || []).length > 0 };
        try { return await rt.apply(this, arguments); } finally { if (top && top.o) delete top.o.cmResolving; }
    };
    const fr = fire;
    fire = function (ev, ctx) {
        if (G && ev === 'enters' && ctx && ctx.o && ctx.o.card && Rx(ctx.o).cmSpawn && !lostAbilities(ctx.o) && onBf(ctx.o.uid) && !(ctx.o.cmResolving && ctx.o.cmResolving.paid)) {
            const o = ctx.o, H = G.players[o.owner]; pull(H.bf, o); H.exile.push(o); log(`${o.card.name} is exiled instead of entering (it wasn't cast, or no mana was spent to cast it).`); return;
        }
        return fr.apply(this, arguments);
    };
}
CMD.cm_spawn = async function (P, e, t, src) {
    const shown = []; for (let i = 0; i < 10 && P.library.length; i++) { const c = P.library.pop(); P.exile.push(c); shown.push(c); }
    log(`${P.name} exiles ${shown.length} cards from the top of their library.`);
    let budget = 10;
    for (let k = 0; k < 12; k++) {
        const l = shown.filter(c => P.exile.includes(c) && !/\bLand\b/.test(c.card.type) && (c.card.cmc || 0) <= budget && Rx(c).support !== 'none'); if (!l.length) break;
        const c = otcHuman(P) ? await pickCard(P, l, `${src.card.name}: cast spells with total mana value 10 or less for free (${budget} left; None to stop)`, { optional: true }) : l.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
        if (!c) break; const ok = await otcCastFree(P, c); if (ok) budget -= c.card.cmc || 0; else shown.splice(shown.indexOf(c), 1);
    }
};
Object.assign(CMD_SCORE, { cm_jaredPlus: () => 4, cm_jaredMinus: () => 5, cm_jaredUlt: () => 6, cm_duneblast: () => 6, cm_radiantFlames: () => 4, cm_echoingTruth: () => 5, cm_iridian: () => 6, cm_unite: () => 9, cm_rienneBack: () => 1 });
