// Spellslinger Duels - Kamigawa: Neon Dynasty Commander decks (NEC), 2026-12-25. CMD ids start with nk_. Rules pack: rules/nec1.js. Test: tests/suites/nec1.js.
// Uses helpers from 15zz-clb1.js (cbPreMany, cbPrePlayer, cbFoeCreatures, cbMy, cbUntil, cbRemoveTime, cbDefenderOf), 15zz-ncc1.js (ncPre), 15zz-ltc1.js (ltPre, ltLive), 15zz-otc1.js (otcHuman, otcTokCard, otcMakeTok, otcCastFree), 15d-cmdr-msc.js (isModified).
const nkMods = P => P.bf.filter(x => isCreature(x) && isModified(x));
const nkIsVeh = o => !!o && /\bVehicle\b/.test(o.card.type);
const nkHistoric = o => !!o && /\b(Artifact|Legendary|Saga)\b/.test(o.card.type);
COUNT_EXTRA.push([/^nkModified$/, () => o => nkMods(G.players[o.owner]).length]);
COUNT_EXTRA.push([/^nkCountersAmong$/, () => o => G.players[o.owner].bf.filter(x => x !== o && isCreature(x)).reduce((a, x) => a + Math.max(0, x.counters), 0)]);
Object.assign(TRIG_FN, {
    nk_myTurn: o => G.active === o.owner,
    nk_selfAttacks: (o, ctx) => (ctx.list || []).includes(o),
    nk_selfCrewed: (o, ctx) => ctx.o === o,
    nk_selfHit: (o, ctx) => ctx.src === o && !!ctx.hit && ctx.hit.some(p => p.i !== o.owner),
    nk_modAttack: (o, ctx) => (ctx.list || []).some(x => x.owner === o.owner && isModified(x)) && G.players[o.owner].nkAkki !== G.turn,
    nk_myExileCast: (o, ctx) => !!ctx.P && ctx.P.i === o.owner && !!ctx.o && !!ctx.o.cbFromExile,
    nk_selfToGy: (o, ctx) => ctx.o === o,
    nk_oneWithDies: (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && isCreature(ctx.o) && (o.attachedTo === ctx.o.uid || !!ctx.o.nkWasMod) && !!o.attachedTo,
    nk_shadowUpkeep: o => { const h = allPerms().find(x => x.uid === o.attachedTo); return !!h && h.owner === G.active; },
});
// ====================== Buckle Up ======================
ncPre('nk_kotori', P => P.bf.filter(x => isCreature(x) && /\bArtifact\b/.test(x.card.type) && !has(x, 'shroud')), s => `${s.card.name}: target artifact creature gains lifelink and vigilance`, { rank: cbBest });
CMD.nk_kotori = function (P, e, t, src) { const x = ltLive(ltPre('nk_kotori')); if (x) { x.tkw.push('lifelink', 'vigilance'); log(`${x.card.name} gains lifelink and vigilance until end of turn.`); } };
{
    const ac = actsOf;
    actsOf = function (o) {
        const base = ac.apply(this, arguments);
        if (!G || !o || !o.card) return base;
        if (nkIsVeh(o) && base.some(a => a.crew !== undefined) && allPerms().some(b => b.owner === o.owner && Rx(b).nkCrew2 && !lostAbilities(b))) return base.map(a => a.crew !== undefined ? { ...a, crew: 2, text: 'Crew 2' } : a);
        if (o.nkVeh && !base.some(a => a.crew !== undefined)) return base.concat([{ crew: o.nkVeh, effects: [], text: `Crew ${o.nkVeh}` }]);
        if (o.attachedTo !== null && o.attachedTo !== undefined) { const h = allPerms().find(x => x.uid === o.attachedTo); if (h && h === o) return base; }
        const au = allPerms().filter(q => q.attachedTo === o.uid && Rx(q).nkElemMastery && !lostAbilities(q));
        if (au.length) { const a = parseActivated('{0}: Draw a card.', Rx(o)); a.cost = { tap: true, mana: parseCost('') }; a.effects = [cmd('nk_elemental')]; a.text = '{T}: Create X 1/1 red Elemental creature tokens with haste, where X is this creature\'s power. Exile them at the beginning of the next end step.'; return base.concat([a]); }
        return base;
    };
    const ea = enterAsCopy;
    enterAsCopy = async function (P, o, cl) {
        const r = await ea.apply(this, arguments);
        if (cl && cl.nkVehicle && o.copyOf) { const c = { ...o.card, type: 'Artifact \u2014 Vehicle' }; delete c._r; c.id = `${c.id}-veh`; o.card = c; o.nkVeh = 3; o.crewed = undefined; permVer++; }
        return r;
    };
    const cn = canCastNow;
    canCastNow = function (P, o) {
        if (G && o && o.card && P.hand.includes(o) && nkHistoric(o) && Rx(o).kind !== 'land' && !Rx(o).flash && P.bf.some(b => Rx(b).nkRaff && !lostAbilities(b))) { const R0 = Rx(o); R0.flash = true; try { return cn.apply(this, arguments); } finally { R0.flash = false; } }
        return cn.apply(this, arguments);
    };
}
// ---- Jace, Architect of Thought ----
CMD.nk_jacePlus = function (P, e, t, src) { P.nkJace = cbUntil(P); log(`Until ${P.name}'s next turn, creatures their opponents control get -1/-0 when they attack.`); };
CMD.nk_jaceMinus = async function (P, e, t, src) {
    const top = []; for (let i = 0; i < 3 && P.library.length; i++) top.push(P.library.pop()); if (!top.length) return;
    log(`${P.name} reveals ${top.map(c => c.card.name).join(', ')}.`);
    const F = foes(P); const O = F.length > 1 && otcHuman(P) ? await pickPlayer(P, F, `${src.card.name}: an opponent separates the cards:`) : F[0];
    let a = [], b = [];
    if (O && otcHuman(O)) { for (const c of top) { if (await askYes(O, `${src.card.name}: put ${c.card.name} in the first pile? (Cancel = the second pile)`, { card: c.card, yes: 'First pile', no: 'Second pile' })) a.push(c); else b.push(c); } }
    else { const s = top.slice().sort((x, y) => (y.card.cmc || 0) - (x.card.cmc || 0)); let ta = 0, tb = 0; s.forEach(c => { if (ta <= tb) { a.push(c); ta += (c.card.cmc || 0) + 1; } else { b.push(c); tb += (c.card.cmc || 0) + 1; } }); }
    const sum = l => l.reduce((n, c) => n + (c.card.cmc || 0) + 1, 0); let take = sum(a) >= sum(b) ? a : b;
    if (otcHuman(P)) { const i = await askMode(P, `${src.card.name}: take which pile?`, [`Pile 1: ${a.map(c => c.card.name).join(', ') || 'nothing'}`, `Pile 2: ${b.map(c => c.card.name).join(', ') || 'nothing'}`]); take = i === 1 ? b : a; }
    const rest = take === a ? b : a; take.forEach(c => P.hand.push(c)); let left = rest.slice();
    while (left.length > 1 && otcHuman(P)) { const c = await pickCard(P, left, `${src.card.name}: bottom of your library, in any order`, { required: true }) || left[0]; P.library.unshift(c); left = left.filter(x => x !== c); }
    left.forEach(c => P.library.unshift(c)); log(`${P.name} puts ${take.length} card${take.length === 1 ? '' : 's'} into their hand.`);
};
CMD.nk_jaceUlt = async function (P, e, t, src) {
    const got = [];
    for (const X of G.players.filter(x => !x.out)) { const pool = X.library.filter(c => Rx(c).kind !== 'land'); const c = pool.length ? (otcHuman(P) ? await pickCard(P, pool, `${src.card.name}: search ${X.name}'s library for a nonland card`, { optional: true }) : pool.slice().sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0]) : null; if (c) { pull(X.library, c); X.exile.push(c); got.push(c); log(`${c.card.name} is exiled from ${X.name}'s library.`); } shuffle(X.library); }
    for (const c of got) { if (!G.players.some(X => X.exile.includes(c))) continue; await otcMayCast(P, c, src.card.name); }
};
// ---- Katsumasa, the Animator ----
ncPre('nk_katsumasaAnimate', P => P.bf.filter(x => !isCreature(x) && /\bArtifact\b/.test(x.card.type) && !has(x, 'shroud')), s => `${s.card.name}: target noncreature artifact you control becomes an artifact creature`, { rank: (a, b) => permValue(b) - permValue(a) });
CMD.nk_katsumasaAnimate = function (P, e, t, src) { const x = ltLive(ltPre('nk_katsumasaAnimate')); if (!x || isCreature(x)) return; const v = nkIsVeh(x); ttAnimate(x, v ? Number(x.card.power) || 0 : 1, v ? Number(x.card.toughness) || 0 : 1, [], ['flying'], x.card.colors); x.crewed = v ? G.turn : x.crewed; log(`${x.card.name} becomes an artifact creature with flying until end of turn.`); };
cbPreMany('nk_katsumasaCounters', P => allPerms().filter(x => !isCreature(x) && /\bArtifact\b/.test(x.card.type) && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i)), 3, s => `${s.card.name}: put a +1/+1 counter on up to three noncreature artifacts`, (a, b) => (a.owner === b.owner ? 0 : a.owner === 0 ? 1 : -1));
AI_PRE.nk_katsumasaCounters = P => P.bf.filter(x => !isCreature(x) && /\bArtifact\b/.test(x.card.type)).sort((a, b) => permValue(b) - permValue(a)).slice(0, 3);
CMD.nk_katsumasaCounters = function (P, e, t, src) { (ltPre('nk_katsumasaCounters') || []).map(ltLive).filter(Boolean).forEach(x => putCounters(x, 1, P)); };
// ---- Dance of the Manse ----
{
    const pool = (P, src) => P.gy.filter(c => { const x = src.xVal || 0; return ((/\bArtifact\b/.test(c.card.type)) || (/\bEnchantment\b/.test(c.card.type) && !/\bAura\b/.test(c.card.type))) && (c.card.cmc || 0) <= x; });
    PRE_CMD.nk_dance = async (P, src) => { const got = []; for (let i = 0; i < (src.xVal || 0); i++) { const l = pool(P, src).filter(c => !got.includes(c)); if (!l.length) break; const c = await pickCard(P, l, `${src.card.name}: return an artifact or non-Aura enchantment card (${i + 1} of up to ${src.xVal})`, { optional: true }); if (!c) break; got.push(c); } return got; };
    AI_PRE.nk_dance = (P, src) => pool(P, src).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0)).slice(0, src.xVal || 0);
}
CMD.nk_dance = function (P, e, t, src) { const X = src.xVal || 0; (ltPre('nk_dance') || []).filter(c => P.gy.includes(c)).forEach(c => { reanimateFrom(P, P, c); if (X >= 6) { const k = ttMakeCard(c.card, { type: ttTypeLine(c.card.type, ['Creature'], []), power: '4', toughness: '4' }); c.card = k; c.sick = true; permVer++; log(`${c.card.name} is a 4/4 creature in addition to its other types.`); } }); };
cbPrePlayer('nk_release', P => foes(P), s => `${s.card.name}: exile target opponent's graveyard`, (a, b) => b.gy.length - a.gy.length);
CMD.nk_release = function (P, e, t, src) { const X = ltLive(ltPre('nk_release')); if (!X) return; const cards = X.gy.splice(0); X.exile.push(...cards); const n = cards.filter(c => Rx(c).kind === 'creature').length; log(`${X.name}'s graveyard is exiled.`); for (let i = 0; i < n; i++) otcMakeTok(P, otcTokCard('Spirit', 'Creature \u2014 Spirit', 1, 1, [], '')); };
CMD.nk_access = function (P, e, t, src) { const it = G.lastCountered; const n = it && it.o && it.o.card ? (it.o.card.cmc || 0) + (it.x || 0) : 0; for (let i = 0; i < n; i++) otcMakeTok(P, otcTokCard('Thopter', 'Artifact Creature \u2014 Thopter', 1, 1, [], 'Flying')); };
CMD.nk_armed = async function (P, e, t, src) {
    P.bf.filter(nkIsVeh).forEach(v => { v.crewed = G.turn; });
    const dw = P.bf.filter(x => isCreature(x) && hasType(x, 'Dwarf')); if (!dw.length) return;
    const d = otcHuman(P) && dw.length > 1 ? await pickCard(P, dw, `${src.card.name}: choose a Dwarf you control`, { required: true }) || dw[0] : dw.sort(cbBest)[0];
    const eq = P.bf.filter(x => /\bEquipment\b/.test(x.card.type) && x.attachedTo !== d.uid); let pick = eq;
    if (otcHuman(P) && eq.length) { pick = []; for (;;) { const l = eq.filter(x => !pick.includes(x)); if (!l.length) break; const c = await pickCard(P, l, `${src.card.name}: attach an Equipment to ${d.card.name} (cancel when done)`, { optional: true }); if (!c) break; pick.push(c); } }
    for (const q of pick) { q.attachedTo = d.uid; permVer++; log(`${P.name} attaches ${q.card.name} to ${d.card.name}.`); }
};
// ---- vehicles and others ----
ncPre('nk_recoveryUnit', P => P.gy.filter(c => (Rx(c).kind === 'creature' || /\bVehicle\b/.test(c.card.type)) && (c.card.cmc || 0) <= 2), s => `${s.card.name}: return a creature or Vehicle card with mana value 2 or less`, { rank: (a, b) => (b.card.cmc || 0) - (a.card.cmc || 0) });
CMD.nk_recoveryUnit = function (P, e, t, src) { const c = ltPre('nk_recoveryUnit'); if (c && P.gy.includes(c)) { pull(P.gy, c); resetObj(c); P.hand.push(c); log(`${c.card.name} returns to ${P.name}'s hand.`); } };
ncPre('nk_mobilizer', P => P.bf.filter(x => nkIsVeh(x) && !isCreature(x)), s => `${s.card.name}: up to one other target Vehicle becomes an artifact creature`, { optional: true, rank: (a, b) => (Number(b.card.power) || 0) - (Number(a.card.power) || 0) });
CMD.nk_mobilizer = function (P, e, t, src) { const x = ltLive(ltPre('nk_mobilizer')); if (x && x !== src) { x.crewed = G.turn; log(`${x.card.name} becomes an artifact creature until end of turn.`); } };
ncPre('nk_peacewalker', P => P.bf.filter(x => nkIsVeh(x) && x !== null && !isCreature(x)), s => `${s.card.name}: another target Vehicle becomes an artifact creature`, { rank: (a, b) => (Number(b.card.power) || 0) - (Number(a.card.power) || 0) });
CMD.nk_peacewalker = function (P, e, t, src) { const x = ltLive(ltPre('nk_peacewalker')); if (x && x !== src) { x.crewed = G.turn; log(`${x.card.name} becomes an artifact creature until end of turn.`); } };
ncPre('nk_surgehacker', P => allPerms().filter(x => x.owner !== P.i && (isCreature(x) || Rx(x).kind === 'planeswalker') && !has(x, 'shroud') && !has(x, 'hexproof')), s => `${s.card.name}: damage to target creature or planeswalker an opponent controls`, { rank: (a, b) => permValue(b) - permValue(a) });
CMD.nk_surgehacker = function (P, e, t, src) { const x = ltLive(ltPre('nk_surgehacker')); if (!x) return; const n = 2 * P.bf.filter(nkIsVeh).length; if (n > 0) { damage(x, n, src); log(`${src.card.name} deals ${n} damage to ${x.card.name}.`); } };
CMD.nk_karve = async function (P, e, t, src) { const c = P.library[P.library.length - 1]; if (!c) return; if (/\bLand\b/.test(c.card.type) && (!otcHuman(P) || await askYes(P, `${src.card.name}: put ${c.card.name} onto the battlefield tapped?`, { card: c.card, yes: 'Put it onto the battlefield', no: 'Leave it' }))) { pull(P.library, c); resetObj(c); putOntoBattlefield(P, c, true); c.tapped = true; } };
CMD.nk_weatherlight = async function (P, e, t, src) {
    const top = []; for (let i = 0; i < 5 && P.library.length; i++) top.push(P.library.pop()); const h = top.filter(nkHistoric); let pick = null;
    if (h.length) pick = otcHuman(P) ? await pickCard(P, h, `${src.card.name}: you may reveal a historic card and put it into your hand`, { optional: true }) : h.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
    if (pick) { P.hand.push(pick); log(`${P.name} reveals ${pick.card.name} and puts it into their hand.`); }
    shuffle(top.filter(c => c !== pick)).forEach(c => P.library.unshift(c));
};
// ====================== Upgrades Unleashed ======================
CMD.nk_kaima = function (P, e, t, src) { let n = 0; allPerms().filter(x => isCreature(x) && x.owner !== P.i && allPerms().some(a => a.attachedTo === x.uid && a.owner === P.i && /\bAura\b/.test(a.card.type))).forEach(x => { goad(x, P.i, cbUntil(P)); n++; }); if (n && onBf(src.uid)) putCounters(src, n, P); };
CMD.nk_ox = function (P, e, t, src) { P.hand.splice(0).forEach(c => { P.gy.push(c); c.discardTurn = G.turn; fire('discarded', { P, o: c }); }); drawCards(P, 3); };
CMD.nk_akki = function (P, e, t, src) { P.nkAkki = G.turn; nkMods(P).forEach(x => { x.tapped = false; }); G.extraCombat = (G.extraCombat || 0) + 1; log(`${P.name} untaps their modified creatures; there is an additional combat phase.`); };
CMD.nk_kamiExile = function (P, e, t, src) { const c = P.library.pop(); if (!c) return; c.playUntil = G.turn; P.exile.push(c); log(`${P.name} exiles ${c.card.name}; they may play it this turn.`); };
ncPre('nk_kamiCounter', P => cbMy(P).filter(x => !has(x, 'shroud')), s => `${s.card.name}: put a +1/+1 counter on target creature you control`, { rank: cbBest });
CMD.nk_kamiCounter = function (P, e, t, src) { const x = ltLive(ltPre('nk_kamiCounter')); if (x) putCounters(x, 1, P); };
CMD.nk_komainu = function (P, e, t, src) { const X = G.ctxRaw && G.ctxRaw.hitP; if (X && !X.out) X.bf.filter(isCreature).forEach(x => goad(x, P.i, cbUntil(P))); };
CMD.nk_tanuki = function (P, e, t, src) { const x = G.ctxObj; const n = x ? Math.max(0, pow(x)) : 0; if (n > 0) { P.pool = (P.pool || []).concat(Array(n).fill('G')); P.keepPoolTurn = G.turn; log(`${P.name} adds ${'{G}'.repeat(n)}; it stays until end of turn.`); } };
CMD.nk_kosei = function (P, e, t, src) { const r = G.ctxRaw || {}; const n = r.n || 0; if (n <= 0) return; drawCards(P, n); foes(P).filter(X => !(r.hit || []).includes(X)).forEach(X => { damage(X, n, src); log(`${src.card.name} deals ${n} damage to ${X.name}.`); }); };
CMD.nk_elemental = function (P, e, t, src) { const n = Math.max(0, pow(src)); const made = []; for (let i = 0; i < n; i++) { const tk = otcMakeTok(P, otcTokCard('Elemental', 'Creature \u2014 Elemental', 1, 1, ['R'], 'Haste')); if (tk) made.push(tk); } atEndStep(() => { made.forEach(tk => { if (onBf(tk.uid)) { pull(P.bf, tk); } }); }, 'Elemental Mastery'); };
CMD.nk_razerunners = async function (P, e, t, src) { const n = onBf(src.uid) ? Math.max(0, src.counters) : 0; if (n <= 0) return; const F = foes(P); if (!F.length) return; if (otcHuman(P) && !(await askYes(P, `${src.card.name}: deal ${n} damage to a player?`, { card: src.card, yes: 'Deal damage', no: 'No' }))) return; const X = otcHuman(P) && F.length > 1 ? await pickPlayer(P, F, `${src.card.name}: damage to`) : F.slice().sort((a, b) => a.life - b.life)[0]; damage(X, n, src); log(`${src.card.name} deals ${n} damage to ${X.name}.`); };
CMD.nk_collision = async function (P, e, t, src) {
    const shuffled = [];
    for (const X of G.players.filter(y => !y.out)) { const mine = allPerms().filter(c => isCreature(c) && (c.realOwner ?? c.owner) === X.i); let non = 0; mine.forEach(c => { pull(G.players[c.owner].bf, c); if (c.token) return; non++; resetObj(c); X.library.push(c); }); shuffle(X.library); if (non) shuffled.push(X); permVer++; }
    for (const X of shuffled) { const rev = []; let hit = null; while (X.library.length) { const c = X.library.pop(); if (Rx(c).kind === 'creature') { hit = c; break; } rev.push(c); } if (hit) { resetObj(hit); putOntoBattlefield(X, hit, true); log(`${X.name} reveals ${hit.card.name} and puts it onto the battlefield.`); } shuffle(rev).forEach(c => X.library.unshift(c)); }
};
{
    PRE_CMD.nk_smoke = async (P, src) => { const got = []; for (let i = 0; i < (src.xVal || 0); i++) { const l = allPerms().filter(x => isCreature(x) && !got.includes(x) && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i)); if (!l.length) break; const c = await pickCard(P, l, `${src.card.name}: target creature (${i + 1} of up to ${src.xVal})`, { optional: true }); if (!c) break; got.push(c); } return got; };
    AI_PRE.nk_smoke = (P, src) => allPerms().filter(x => isCreature(x) && x.owner === P.i && !has(x, 'hexproof') && x.counters > -1).sort((a, b) => creatureValue(a) - creatureValue(b)).slice(0, src.xVal || 0);
}
CMD.nk_smoke = function (P, e, t, src) {
    (ltPre('nk_smoke') || []).map(ltLive).filter(Boolean).forEach(h => {
        const card = otcTokCard('Smoke Blessing', 'Token Enchantment \u2014 Aura', 0, 0, ['R'], 'Enchant creature\nWhen enchanted creature dies, it deals 1 damage to its controller and you create a Treasure token.');
        const tok = makeObj(card, P.i, { token: true }); tok.attachedTo = h.uid; P.bf.push(tok); permVer++; log(`${P.name} creates a Smoke Blessing token attached to ${h.card.name}.`); fire('enters', { o: tok }); tokenMade(P);
    });
};
CMD.nk_smokeDies = function (P, e, t, src) { const x = G.ctxObj; if (x) { const C = G.players[x.owner]; if (C && !C.out) { damage(C, 1, src); log(`${x.card.name} deals 1 damage to ${C.name}.`); } } applyEffect(P, { t: 'artToken', n: 1, kind: 'treasure' }, null, src); };
CMD.nk_furyBack = function (P, e, t, src) { if (P.gy.includes(src)) { pull(P.gy, src); resetObj(src); P.hand.push(src); log(`${src.card.name} returns to ${P.name}'s hand.`); } };
// Concord with the Kami: choose one or more at the end step; the target for the first mode is chosen as the trigger goes on the stack
PRE_CMD.nk_concord = async (P, src) => { const m = [false, false, false]; const labels = ['Put a +1/+1 counter on target creature with a counter on it.', 'Draw a card if you control an enchanted creature.', 'Create a 1/1 Spirit if you control an equipped creature.']; for (let i = 0; i < 3; i++) m[i] = await askYes(P, `${src.card.name}: ${labels[i]}`, { card: src.card, yes: 'Choose this mode', no: 'Skip' }); const tg = m[0] ? await pickCard(P, P.bf.concat(foes(P).flatMap(F => F.bf)).filter(x => isCreature(x) && (x.counters > 0 || Object.values(x.ctr || {}).some(v => v > 0))), `${src.card.name}: target creature with a counter on it`, { optional: true }) : null; return { m, tg }; };
AI_PRE.nk_concord = (P, src) => ({ m: [true, true, true], tg: P.bf.filter(x => isCreature(x) && (x.counters > 0 || Object.values(x.ctr || {}).some(v => v > 0))).sort(cbBest)[0] || null });
CMD.nk_concord = function (P, e, t, src) {
    const pre = ltPre('nk_concord') || { m: [true, true, true], tg: null };
    if (pre.m[0] && pre.tg && onBf(pre.tg.uid) && (pre.tg.counters > 0 || Object.values(pre.tg.ctr || {}).some(v => v > 0))) putCounters(pre.tg, 1, P);
    if (pre.m[1] && P.bf.some(x => isCreature(x) && allPerms().some(a => a.attachedTo === x.uid && /\bAura\b/.test(a.card.type)))) drawCards(P, 1);
    if (pre.m[2] && P.bf.some(x => isCreature(x) && allPerms().some(a => a.attachedTo === x.uid && /\bEquipment\b/.test(a.card.type)))) otcMakeTok(P, otcTokCard('Spirit', 'Creature \u2014 Spirit', 1, 1, [], ''));
};
CMD.nk_oneWith = function (P, e, t, src) { const lki = G.ctxRaw && G.ctxRaw.lki; const n = Math.max(0, lki ? lki.pow : 0); for (let i = 0; i < n; i++) otcMakeTok(P, otcTokCard('Spirit', 'Creature \u2014 Spirit', 1, 1, [], '')); };
CMD.nk_shadow = function (P, e, t, src) {
    const old = allPerms().find(x => x.uid === src.attachedTo); if (!old) return; const H = G.players[old.owner]; const rev = []; let hit = null;
    while (H.library.length) { const c = H.library.pop(); if (Rx(c).kind === 'creature') { hit = c; break; } rev.push(c); }
    if (hit) { resetObj(hit); putOntoBattlefield(H, hit, true); src.attachedTo = hit.uid; permVer++; log(`${src.card.name} is attached to ${hit.card.name}.`); }
    shuffle(rev).forEach(c => H.library.unshift(c)); dieOrLeave(old, 'gy');
};
CMD.nk_ordeal = async function (P, e, t, src) {
    const h = allPerms().find(x => x.uid === src.attachedTo); if (!h) return; putCounters(h, 1, P);
    if (h.counters >= 3 && onBf(src.uid)) { fire('sacrificed', { o: src }); dieOrLeave(src, 'gy'); log(`${P.name} sacrifices ${src.card.name}.`); await nkOrdealLands(P, src); }
};
async function nkOrdealLands(P, src) { for (let i = 0; i < 2; i++) { const c = await dcSearch(P, x => /\bBasic\b/.test(x.card.type) && /\bLand\b/.test(x.card.type), `${src.card.name}: choose a basic land card`, { optional: true, noShuffle: true }); if (!c) break; resetObj(c); putOntoBattlefield(P, c, true); c.tapped = true; } shuffle(P.library); }
// ---- the wrappers: costs, mana, statics, combat triggers ----
{
    const co = costOf;
    costOf = function (P, o) {
        const c = co.apply(this, arguments);
        if (!G || !o || !o.card || typeof c.generic !== 'number') return c;
        const R0 = Rx(o);
        if (R0.nkSkyscraper) c.generic = Math.max(0, c.generic - nkMods(P).length);
        if (R0.nkProtector) c.generic = Math.max(0, c.generic - foes(P).reduce((a, F) => a + F.bf.filter(isCreature).length, 0));
        return c;
    };
    const mo = manaOf;
    manaOf = function (o) {
        const r = mo.apply(this, arguments);
        if (G && o && o.card && r && Rx(o).nkMerge && isCreature(o) && isModified(o)) return { ...r, colors: ['G'], n: 2 };
        return r;
    };
    const sbf = staticBuffs;
    staticBuffs = function (o) {
        const b = sbf.apply(this, arguments);
        if (G && o && o.card && isCreature(o)) allPerms().filter(q => q.attachedTo === o.uid && Rx(q).nkBonehoard && !lostAbilities(q)).forEach(() => { const n = G.players.reduce((a, X) => a + X.gy.filter(c => Rx(c).kind === 'creature').length, 0); b.p += n; b.q += n; });
        return b;
    };
    const sb = sba;
    sba = function () {
        if (G) allPerms().forEach(x => { if (isCreature(x)) x.nkWasMod = isModified(x); });
        return sb.apply(this, arguments);
    };
    const fr = fire;
    fire = function (ev, ctx) {
        const r = fr.apply(this, arguments);
        try {
            if (G && ev === 'attacks' && ctx && ctx.list) {
                G.players.forEach(J => { if (J.nkJace && G.turn < J.nkJace) ctx.list.filter(x => x.owner !== J.i && onBf(x.uid)).forEach(x => { x.tp -= 1; }); });
                ctx.list.forEach(a => {
                    const P = G.players[a.owner]; const att = allPerms().filter(q => q.attachedTo === a.uid);
                    if (isModified(a)) allPerms().filter(k => Rx(k).nkKamiCeleb && k.owner === a.owner && !lostAbilities(k)).forEach(k => (G.trigQ = G.trigQ || []).push({ P, o: k, effects: [cmd('nk_kamiExile')] }));
                    allPerms().filter(q => Rx(q).nkTanuki && (q === a || q.attachedTo === a.uid) && q.owner === a.owner).forEach(q => (G.trigQ = G.trigQ || []).push({ P, o: q, effects: [cmd('nk_tanuki')], ctx: a }));
                    att.filter(q => Rx(q).nkMageSlayer && !lostAbilities(q)).forEach(() => { const d = cbDefenderOf(a); if (d && !d.out) { const n = Math.max(0, pow(a)); damage(d, n, a); log(`${a.card.name} deals ${n} damage to ${d.name}.`); } });
                    if (allPerms().some(q => q.attachedTo === a.uid && Rx(q).nkFury === true && !lostAbilities(q))) { const d = cbDefenderOf(a); if (d && !d.out) { const n = d.hand.length; if (n > 0) { damage(d, n, a); log(`${a.card.name} deals ${n} damage to ${d.name}.`); } } }
                });
            }
            if (G && ev === 'hitPlayer' && ctx && ctx.src && ctx.hit) {
                const a = ctx.src; const P = G.players[a.owner];
                ctx.hit.filter(h => h.i !== a.owner).forEach(h => allPerms().filter(q => Rx(q).nkKomainu && (q === a || q.attachedTo === a.uid) && q.owner === a.owner).forEach(q => (G.trigQ = G.trigQ || []).push({ P, o: q, effects: [cmd('nk_komainu')], raw: { hitP: h } })));
                if (Rx(a).nkKosei && !lostAbilities(a) && ctx.hit.some(h => h.i !== a.owner) && allPerms().some(q => q.attachedTo === a.uid && /\bAura\b/.test(q.card.type)) && allPerms().some(q => q.attachedTo === a.uid && /\bEquipment\b/.test(q.card.type)) && (a.counters > 0 || Object.entries(a.ctr || {}).some(([k, v]) => k !== 'loyalty' && v > 0))) (G.trigQ = G.trigQ || []).push({ P, o: a, effects: [cmd('nk_kosei')], raw: { n: ctx.n, hit: ctx.hit } });
            }
        } catch (er) { }
        return r;
    };
}
