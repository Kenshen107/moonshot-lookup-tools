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
const cmStarfieldOn = o => !!G && !!o && !!o.uid && !!o.card && cmEnch(o) && !/\bAura\b/.test(o.card.type) && !/\bCreature\b/.test(o.card.type) && onBf(o.uid) && allPerms().some(s => s !== o && s.owner === o.owner && Rx(s).cmStarfield && !lostAbilities(s)) && G.players[o.owner].bf.filter(cmEnch).length >= 5;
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
CMD.cm_anikthea = function (P, e, t, src) { const c = ltPre('cm_anikthea'); if (!c || !P.gy.includes(c)) return; pull(P.gy, c); P.exile.push(c); const k = ttMakeCard(c.card, { type: ttTypeLine(c.card.type, ['Creature'], ['Zombie']), power: '3', toughness: '3', colors: ['B'] }); tokenCopyOf(P, k); log(`${P.name} creates a 3/3 black Zombie token copy of ${c.card.name}.`); };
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
CMD.cm_starfield = function (P, e, t, src) { const c = ltPre('cm_starfield'); if (c && P.gy.includes(c)) reanimateFrom(P, P, c); };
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
