// Spellslinger Duels - Starter Commander Decks First Flight and Grave Danger (SCD), 2026-12-26. CMD ids start with sc_. Rules pack: rules/scd1.js. Test: tests/suites/scd1.js.
const scFlyKw = (o, b) => !!o && (Rx(o).kw.has('flying') || (o.tkw || []).includes('flying') || (b && b.kw.includes('flying')));
const scMine = (o, P) => !!o && o.owner === P.i && isCreature(o);
const scZombie = o => !!o && hasType(o, 'Zombie');
TRIG_FN.sc_myFlyerEnters = (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && isCreature(ctx.o) && has(ctx.o, 'flying');
TRIG_FN.sc_oppAttackedMe = (o, ctx) => { const l = ctx.list || []; return l.length > 0 && l[0].owner !== o.owner && l.some(x => attackAimedAt(x, o.owner)); };
TRIG_FN.sc_attackTwoFlyers = (o, ctx) => { const l = (ctx.list || []).filter(x => x.owner === o.owner && has(x, 'flying')); return l.length >= 2; };
TRIG_FN.sc_selfBlocks = (o, ctx) => (ctx.list || []).includes(o);
TRIG_FN.sc_gyUsed = (o, ctx) => { const P = G.players[o.owner]; return P.scGyTurn === G.turn; };
COUNT_EXTRA.push([/^scZombies$/, () => o => { const P = G.players[o.owner]; return P.bf.filter(x => x !== o && scZombie(x)).length + P.gy.filter(c => hasType(c, 'Zombie')).length; }]);
// ---- permanents that count flyers: statics ----
{
    const sb = staticBuffs;
    staticBuffs = function (o) {
        const b = sb.apply(this, arguments);
        if (!G || !o || !o.card || !isCreature(o) || G.scBusy) return b;
        G.scBusy = true;
        try {
            if (permsBy('scShift', x => !!Rx(x).scShift && !lostAbilities(x)).length) { const n = permsBy('scShift', x => !!Rx(x).scShift && !lostAbilities(x)).length; b.p += scFlyKw(o, b) ? 2 * n : -2 * n; }
            if (Rx(o).scSkycat) b.p += 0, b.q += 0, (() => { const k = G.players[o.owner].bf.filter(x => x !== o && isCreature(x) && has(x, 'flying')).length; b.p += k; b.q += k; })();
            if (o.token && scZombie(o) && permsBy('scVizier', x => !!Rx(x).scVizier && !lostAbilities(x) && x.owner === o.owner).length && !b.kw.includes('deathtouch')) b.kw.push('deathtouch');
        } finally { G.scBusy = false; }
        return b;
    };
}
// ---- cost changes: Warden of Evos Isle, Jubilant Skybonder ----
{
    const co = costOf;
    costOf = function (P, o) {
        const c = co.apply(this, arguments);
        if (!G || !o || !o.card || !c || typeof c.generic !== 'number') return c;
        let g = c.generic;
        if (Rx(o).kind === 'creature' && Rx(o).kw.has('flying') && P.bf.some(x => Rx(x).scWarden && !lostAbilities(x)) && !(P.bf.some(x => false))) g = Math.max(0, g - P.bf.filter(x => Rx(x).scWarden && !lostAbilities(x)).length);
        if (o._tgt && o._tgt.o && isCreature(o._tgt.o) && has(o._tgt.o, 'flying') && o._tgt.o.owner !== P.i) g += 2 * G.players[o._tgt.o.owner].bf.filter(x => Rx(x).scSkybonder && !lostAbilities(x)).length;
        return g === c.generic ? c : { ...c, generic: g };
    };
}
// ---- Windreader Sphinx: one trigger for each attacking flyer; Curse of Disturbance ----
{
    const fr = fire;
    fire = function (ev, ctx) {
        const r = fr.apply(this, arguments);
        try {
            if (G && !G.over && ev === 'attacks' && ctx && ctx.list && ctx.list.length) {
                const fl = ctx.list.filter(x => has(x, 'flying'));
                if (fl.length) permsBy('scWind', x => !!Rx(x).scWindreader && !lostAbilities(x)).forEach(s => fl.forEach(x => (G.trigQ = G.trigQ || []).push({ P: G.players[s.owner], o: s, effects: [{ t: 'draw', n: 1, may: true }], ctx: x })));
                permsBy('scCurse', s => !!Rx(s).scCurse && !lostAbilities(s) && s.hostPlayer !== undefined).forEach(s => {
                    const owner = G.players[s.owner], at = ctx.list.filter(a => (a.atkTo !== undefined ? a.atkTo : G.defender) === s.hostPlayer);
                    if (!at.length || !owner || owner.out) return;
                    const who = [owner.i, ...new Set(at.map(a => a.owner).filter(i => i !== owner.i))];
                    (G.trigQ = G.trigQ || []).push({ P: owner, o: s, effects: [cmd('sc_curseZombies', { who })] });
                });
            }
        } catch (er) { }
        return r;
    };
}
const scZombieCard = () => otcTokCard('Zombie', 'Creature \u2014 Zombie', 2, 2, ['B'], '');
CMD.sc_curseZombies = function (P, e, t, src) { (e.who || [P.i]).forEach(i => { const X = G.players[i]; if (X && !X.out) { otcMakeTok(X, scZombieCard()); log(`${X.name} creates a 2/2 black Zombie creature token (${src.card.name}).`); } }); };
// ---- First Flight cards ----
CMD.sc_archon = async function (P, e, t, src) { const x = G.ctxObj; if (!x) return; const n = pow(x); if (n <= 0) return; if (!(P.isAI || AUTOPLAY || await askYes(P, `${src.card.name}: gain ${n} life?`, { card: src.card }))) return; gainLifeFor(P, n); };
CMD.sc_pumpFlyers = function (P, e, t, src) { (G.attackers || []).map(onBf).filter(x => x && has(x, 'flying') && (!e.other || (x !== src && x.owner === P.i)) && (e.other || x.owner === P.i)).forEach(x => { x.tp += e.p; x.tq += e.q; }); log(`Attacking creatures with flying get +${e.p}/+${e.q} until end of turn (${src.card.name}).`); };
CMD.sc_pumpBlockers = function (P, e, t, src) { Object.values(G.blocks || {}).flat().map(onBf).filter(x => x && has(x, 'flying') && x.owner === P.i).forEach(x => { x.tq += 2; }); log(`Blocking creatures with flying get +0/+2 until end of turn (${src.card.name}).`); };
CMD.sc_sphinx = function (P, e, t, src) { drawCards(P, foes(P).length); };
CMD.sc_gagglemaster = function (P, e, t, src) { const n = 2 * P.bf.filter(x => isCreature(x) && has(x, 'flying')).length; if (n) gainLifeFor(P, n); };
CMD.sc_rally = function (P, e, t, src) { P.bf.filter(isCreature).forEach(x => { x.tapped = false; }); P.bf.filter(x => isCreature(x) && has(x, 'flying')).forEach(x => { x.tp += 2; x.tq += 2; }); log(`${P.name} untaps their creatures; those with flying get +2/+2 until end of turn.`); };
CMD.sc_haunt = function (P, e, t, src) { otcMakeTok(P, otcTokCard('Spirit', 'Creature \u2014 Spirit', 1, 1, ['W'], 'Flying')); log(`${P.name} creates a 1/1 white Spirit creature token with flying.`); };
CMD.sc_hostDraw = function (P, e, t, src) { const h = src.attachedTo && onBf(src.attachedTo); const X = h ? G.players[h.owner] : P; drawCards(X, 1); };
// Moorland Haunt: exile a creature card from your graveyard as a cost
{
    const ca = canActivate, ac = activate;
    canActivate = function (P, o, a) { if (G && G.scPaying) return ca.apply(this, arguments); if (a && a.scExileCreature && !P.gy.some(c => /\bCreature\b/.test(c.card.type))) return false; if (a && a.scTapZombies && P.bf.filter(x => scZombie(x) && !x.tapped && (isCreature(x) || true)).length < a.scTapZombies) return false; if (a && a.scStudy3 && !((o.ctr && o.ctr.study) >= 3) && !o.scStudyPaid) return false; return ca.apply(this, arguments); };
    activate = async function (P, o, a) {
        if (a && (a.scExileCreature || a.scTapZombies || a.scStudy3) && !canActivate(P, o, a)) return false;
        if (a && a.scExileCreature) {
            const pool = P.gy.filter(c => /\bCreature\b/.test(c.card.type)); if (!pool.length) return false;
            const c = otcHuman(P) && pool.length > 1 ? await pickCard(P, pool, `${o.card.name}: exile a creature card from your graveyard`, { required: true }) : pool.slice().sort((x, y) => (x.card.cmc || 0) - (y.card.cmc || 0))[0];
            if (!c) return false; pull(P.gy, c); P.exile.push(c); log(`${P.name} exiles ${c.card.name} from their graveyard.`);
        }
        if (a && a.scTapZombies) {
            const pool = P.bf.filter(x => scZombie(x) && !x.tapped); let pick = [];
            if (otcHuman(P) && pool.length > a.scTapZombies) { for (let k = 0; k < a.scTapZombies; k++) { const c = await pickCard(P, pool.filter(x => !pick.includes(x)), `${o.card.name}: tap an untapped Zombie you control (${k + 1} of ${a.scTapZombies})`, { required: true }); if (!c) return false; pick.push(c); } }
            else pick = pool.slice().sort((x, y) => creatureValue(x) - creatureValue(y)).slice(0, a.scTapZombies);
            pick.forEach(x => { x.tapped = true; fire('tapped', { o: x }); }); log(`${P.name} taps ${pick.length} Zombies for ${o.card.name}.`);
        }
        if (a && a.scStudy3) { if (!(o.ctr && o.ctr.study >= 3)) return false; o.ctr.study -= 3; o.scStudyPaid = true; }
        const paying = !!(a && (a.scExileCreature || a.scTapZombies || a.scStudy3)); if (paying) G.scPaying = true;
        try { return await ac.apply(this, arguments); } finally { if (paying) G.scPaying = false; }
    };
}
// ---- Grave Danger cards ----
CMD.sc_gyUsedMark = function () { };
{
    const cs = castSpell;
    castSpell = async function (P, o) {
        if (G && o && P && P.gy.includes(o)) P.scGyTurn = G.turn;
        if (G && o && Rx(o).scScourge && P.gy.includes(o) && o.castAs === 'scScourge') o.scScoSac = true;
        return cs.apply(this, arguments);
    };
    const ac = activate;
    activate = async function (P, o, a) { if (G && P && o && P.gy.includes(o)) P.scGyTurn = G.turn; return ac.apply(this, arguments); };
}
ncPre('sc_gravespawn', P => G.players.flatMap(X => X.gy.filter(c => /\bCreature\b/.test(c.card.type))), s => `${s.card.name}: put target creature card from a graveyard onto the battlefield under your control`, { rank: (a, b) => (b.card.cmc || 0) - (a.card.cmc || 0) });
CMD.sc_gravespawn = function (P, e, t, src) { const c = ltPre('sc_gravespawn'); const X = c && G.players.find(y => gsT(y.gy).includes(c)); if (X) { reanimateFrom(P, X, c); log(`${c.card.name} enters the battlefield under ${P.name}'s control.`); } };
CMD.sc_lilianaPlus = function (P, e, t, src) { const m = doMill(P, 3); if (m.some(c => hasType(c, 'Zombie'))) { foes(P).forEach(F => { F.life -= 2; F.lostTurn = G.turn; F.lostN = (F.lostN || 0) + 2; fire('loseLife', { P: F, n: 2 }); }); gainLifeFor(P, 2); log(`A Zombie was milled: each opponent loses 2 life and ${P.name} gains 2.`); } };
CMD.sc_lilianaMinus = function (P, e, t, src) { const x = t && t.o && onBf(t.o.uid); if (!x) return; const X = P.bf.filter(scZombie).length; x.tp -= X; x.tq -= X; log(`${x.card.name} gets -${X}/-${X} until end of turn.`); };
CMD.sc_lilianaUlt = function (P, e, t, src) { P.scLiliZ = G.turn; log(`${P.name} may cast Zombie spells from their graveyard this turn.`); };
{
    const g = gyCastOk;
    gyCastOk = function (P, o) { if (G && P.scLiliZ === G.turn && P.gy.includes(o) && hasType(o, 'Zombie') && Rx(o).kind !== 'land') return true; return g.apply(this, arguments); };
    const cao = castAsOk;
    castAsOk = function (P, o, mode) {
        if (mode === 'scScourge') return !!o && Rx(o).scScourge && P.gy.includes(o) && P.bf.filter(isCreature).length >= 2;
        return cao.apply(this, arguments);
    };
    const co = costOf;
    costOf = function (P, o) { if (G && o && o.card && o.castAs === 'scScourge' && castAsOk(P, o, 'scScourge')) { o._delve = 0; return parseCost('{B}{B}'); } return co.apply(this, arguments); };
    const pa = payAddCost;
    payAddCost = async function (P, o) {
        if (o && o.scScoSac) {
            o.scScoSac = false;
            const pool = P.bf.filter(isCreature); const pick = [];
            if (otcHuman(P)) pick.push(...await chooseSacN(P, pool, 2, o.card.name)); else pick.push(...pool.slice().sort((a, b) => creatureValue(a) - creatureValue(b)).slice(0, 2));
            pick.forEach(f => { fire('sacrificed', { o: f }); dieOrLeave(f, 'gy'); }); log(`${P.name} sacrifices ${pick.map(f => f.card.name).join(' and ')} to cast ${o.card.name} from the graveyard.`);
        }
        return pa.apply(this, arguments);
    };
}
CMD.sc_apocalypse = function (P, e, t, src) { P.gy.filter(c => /\bCreature\b/.test(c.card.type) && hasType(c, 'Zombie')).forEach(c => { if (P.gy.includes(c)) { reanimateFrom(P, P, c); c.tapped = true; } }); allPerms().filter(x => isCreature(x) && hasType(x, 'Human')).forEach(x => destroy(x, src.card.name)); };
// Unbreathing Horde: prevent damage, remove a +1/+1 counter
{
    const dm = damage;
    damage = function (target, n, src) {
        if (G && n > 0 && target && target.card && Rx(target).scHorde && !lostAbilities(target) && !G.noPrevent) { if (target.counters > 0) target.counters--; log(`${target.card.name}: the damage is prevented and a +1/+1 counter is removed.`); return 0; }
        return dm.call(this, target, n, src);
    };
}
// Havengul Lich: cast a creature card from any graveyard this turn; it then gains that card's activated abilities
ncPre('sc_lich', P => G.players.flatMap(X => X.gy.filter(c => /\bCreature\b/.test(c.card.type))), s => `${s.card.name}: you may cast target creature card in a graveyard this turn`, { rank: (a, b) => (b.card.cmc || 0) - (a.card.cmc || 0) });
CMD.sc_lich = function (P, e, t, src) { const c = ltPre('sc_lich'); if (!c || !G.players.some(X => gsT(X.gy).includes(c))) return; c.scLichTurn = G.turn; c.scLichBy = P.i; c.scLichSrc = src.uid; log(`${P.name} may cast ${c.card.name} from a graveyard this turn.`); };
{
    const g = gyCastOk;
    gyCastOk = function (P, o) { if (G && o && o.scLichTurn === G.turn && o.scLichBy === P.i && G.players.some(X => X.gy.includes(o))) return true; return g.apply(this, arguments); };
    const cs = castSpell;
    castSpell = async function (P, o) {
        const lich = G && o && o.scLichTurn === G.turn && o.scLichBy === P.i ? onBf(o.scLichSrc) : null;
        const acts = lich ? rulesFor(o.card).acts.filter(a => !a.loyalty && a.crew === undefined && a.saddle === undefined) : null;
        const r = await cs.apply(this, arguments);
        if (lich && r !== false && onBf(lich.uid)) { lich.scLichActs = { turn: G.turn, acts }; log(`${lich.card.name} gains all activated abilities of ${o.card.name} until end of turn.`); }
        return r;
    };
    const ao = actsOf;
    actsOf = function (o) { const out = ao.apply(this, arguments); if (G && o && o.scLichActs && o.scLichActs.turn === G.turn && onBf(o.uid)) return out.concat(o.scLichActs.acts); return out; };
}
CMD.sc_grimoire = function (P, e, t, src) {
    G.players.forEach(X => X.gy.filter(c => /\bCreature\b/.test(c.card.type)).forEach(c => {
        if (!X.gy.includes(c)) return; reanimateFrom(P, X, c);
        c.card = ttMakeCard(c.card, { type: ttTypeLine(c.card.type, [], ['Zombie']), colors: [...new Set([...(c.card.colors || []), 'B'])] });
    }));
    log(`${P.name} puts all creature cards from all graveyards onto the battlefield; they are black Zombies.`);
};
CMD.sc_plating = function (P, e, t, src) { P.hexTurn = G.turn; P.bf.forEach(x => { if (!x.tkw.includes('hexproof')) x.tkw.push('hexproof'); }); log(`${P.name} and permanents they control gain hexproof until end of turn.`); };
{
    const pm = permMatches;
    permMatches = function (o, f, P) { if (f === 'sc:nonZombie') return isCreature(o) && !scZombie(o); return pm.apply(this, arguments); };
}
ncPre('sc_cruelRevival', P => P.gy.filter(c => hasType(c, 'Zombie')), s => `${s.card.name}: return up to one target Zombie card from your graveyard to your hand`, { optional: true, rank: (a, b) => (b.card.cmc || 0) - (a.card.cmc || 0) });
CMD.sc_cruelRevival = function (P, e, t, src) {
    const x = t && t.o && onBf(t.o.uid); if (x) { x.noRegen = G.turn; destroy(x, src.card.name); }
    const z = ltPre('sc_cruelRevival'); if (z && gsT(P.gy).includes(z)) { pull(P.gy, z); resetObj(z); P.hand.push(z); log(`${z.card.name} returns to ${P.name}'s hand.`); }
};
CMD.sc_lotleth = function (P, e, t, src) { const X = t && t.p; if (!X) return; const n = P.gy.filter(c => /\bCreature\b/.test(c.card.type)).length; if (n) { damage(X, n, src); log(`${src.card.name} deals ${n} damage to ${X.name}.`); } };
Object.assign(CMD_SCORE, { sc_rally: () => 4, sc_apocalypse: () => 6, sc_cruelRevival: () => 5, sc_plating: () => 1, sc_lilianaPlus: () => 3, sc_lilianaMinus: () => 4, sc_lilianaUlt: () => 2, sc_lich: () => 1, sc_grimoire: () => 7, sc_gravespawn: () => 7 });
