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
