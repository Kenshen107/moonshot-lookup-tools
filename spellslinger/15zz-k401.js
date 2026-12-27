// Spellslinger Duels - Warhammer 40,000 Commander decks (40K), 2026-12-26. CMD ids start with k4_. Rules pack: rules/k401.js. Test: tests/suites/k401.js.
const k4Warrior = () => otcTokCard('Astartes Warrior', 'Creature \u2014 Astartes Warrior', 2, 2, ['W'], 'Vigilance');
const k4Soldier = () => otcTokCard('Soldier', 'Creature \u2014 Soldier', 1, 1, ['W'], '');
const k4Human = P => !(P.isAI || AUTOPLAY);
async function k4Choose(P, pool, n, label, rank) {
    const auto = pool.slice().sort(rank || ((a, b) => permValue(a) - permValue(b))).slice(0, n);
    if (!k4Human(P) || pool.length <= n) return auto;
    const out = []; for (let k = 0; k < n; k++) { const left = pool.filter(x => !out.includes(x)); const c = await pickCard(P, left, `${label} (${k + 1} of ${n})`, { required: true }); out.push(c || left[0]); }
    return out;
}
// "any number of target ..." chosen as the spell is cast; the computer picks every creature it controls
function k4Any(id, pool, prompt, aiPool) {
    PRE_CMD[id] = async (P, src) => { const got = []; for (; ;) { const l = pool(P, src).filter(x => !got.includes(x)); if (!l.length) break; const c = await pickCard(P, l, `${prompt(src)} (${got.length} chosen; cancel when done)`, { optional: true }); if (!c) break; got.push(c); } return got; };
    AI_PRE[id] = (P, src) => (aiPool || pool)(P, src);
}
TRIG_FN.k4_selfHit = (o, ctx) => ctx.src === o && (ctx.hit || []).some(H => H.i !== o.owner);
const k4HitFoe = P => ((G.p1Raw && G.p1Raw.hit) || []).find(H => H.i !== P.i) || foes(P)[0];
TRIG_FN.k4_selfToGy = (o, ctx) => ctx.o === o;
TRIG_FN.k4_equippedAttacks = (o, ctx) => !!o.attachedTo && (ctx.list || []).some(x => x.uid === o.attachedTo);
TRIG_FN.k4_redemptorAtk = (o, ctx) => (ctx.list || []).includes(o) && !!o.k4Exiled;
{ const sm = stackMatches; stackMatches = function (it, f) { if (f === 'k4SA') return it.kind === 'trigger' || (it.kind === 'spell' && ['instant', 'sorcery'].includes(Rx(it.o).kind)); return sm.apply(this, arguments); }; }
// a token that is put onto the battlefield attacking (the same player or planeswalker as the creature that made it)
function k4Attacking(X, card, like, tapped) {
    const tok = otcMakeTok(X, card); if (tapped) tok.tapped = true;
    if (like && like.atkTo !== undefined) tok.atkTo = like.atkTo;
    if (G.attackers && !G.attackers.includes(tok.uid)) G.attackers.push(tok.uid);
    return tok;
}
// ---- Launch the Fleet ----
k4Any('k4_fleet', P => allPerms().filter(isCreature), s => `${s.card.name}: choose any number of target creatures`, P => P.bf.filter(isCreature));
CMD.k4_fleet = function (P, e, t, src) { const l = (ltPre('k4_fleet') || []).filter(x => onBf(x.uid)); l.forEach(x => { x.k4Fleet = G.turn; }); log(`${l.length} creature${l.length === 1 ? '' : 's'} gain "Whenever this creature attacks, create a 1/1 white Soldier creature token that's tapped and attacking" until end of turn.`); };
{
    const fr = fire;
    fire = function (ev, ctx) {
        const r = fr.apply(this, arguments);
        try {
            if (G && !G.over && ev === 'attacks' && ctx && ctx.list) ctx.list.filter(a => a.k4Fleet === G.turn && onBf(a.uid)).forEach(a => { const X = ctrl(a); if (X) k4Attacking(X, k4Soldier(), a, true); });
        } catch (er) { }
        return r;
    };
}
// ---- Defenders of Humanity (its own ability), Cawl, Katherine, Company Commander, Callidus, Datasmith, Hospitaller ----
{
    const ca = canActivate;
    canActivate = function (P, o, a) { if (a && a.k4NoCreatures && (G.active !== P.i || P.bf.some(isCreature))) return false; return ca.apply(this, arguments); };
}
CMD.k4_defenders = function (P, e, t, src) { const n = Number(e.n) || 0; for (let k = 0; k < n; k++) otcMakeTok(P, k4Warrior()); log(`${P.name} creates ${n} 2/2 white Astartes Warrior creature token${n === 1 ? '' : 's'} with vigilance.`); };
CMD.k4_katherine = function (P, e, t, src) {
    if (!P.gy.includes(src)) return;
    const top = P.library.splice(-Math.min(6, P.library.length)); pull(P.gy, src); resetObj(src);
    const pile = shuffle([...top, src]); P.library.push(...pile);
    log(`${src.card.name} and the top ${top.length} cards of ${P.name}'s library are shuffled face down and put back on top.`);
};
CMD.k4_soldiersPerOpp = function (P, e, t, src) { const n = foes(P).length; for (let k = 0; k < n; k++) otcMakeTok(P, k4Soldier()); log(`${P.name} creates ${n} 1/1 white Soldier creature token${n === 1 ? '' : 's'}.`); };
CMD.k4_warriorsPerOpp = function (P, e, t, src) { const n = foes(P).length; for (let k = 0; k < n; k++) otcMakeTok(P, k4Warrior()); log(`${P.name} creates ${n} 2/2 white Astartes Warrior creature token${n === 1 ? '' : 's'}.`); };
CMD.k4_birthDraw = function (P, e, t, src) { const mine = P.bf.filter(isCreature).length; const n = foes(P).filter(F => F.bf.filter(isCreature).length < mine).length; if (n) drawCards(P, 2 * n); };
ncPre('k4_callidus', (P, src) => allPerms().filter(x => x !== src && isCreature(x) && x.card.name === src.card.name), s => `${s.card.name}: destroy up to one other creature with the same name`, { optional: true, rank: (a, b) => permValue(b) - permValue(a) });
CMD.k4_callidus = function (P, e, t, src) { const x = ltPre('k4_callidus'); if (x && onBf(x.uid) && x !== src) destroy(x, src.card.name); };
CMD.k4_datasmith = function (P, e, t, src) {
    const v = ltPre('k4_datasmith') || {}; const a = v.a || P, b = v.b || foes(P)[0] || P;
    drawCards(a, 1);
    otcMakeTok(b, otcTokCard('Robot', 'Artifact Creature \u2014 Robot', 4, 4, [], 'This creature can\'t block.')); log(`${b.name} creates a 4/4 colorless Robot artifact creature token.`);
};
PRE_CMD.k4_datasmith = async (P, src) => { const pl = G.players.filter(X => !X.out); const a = pl.length > 1 ? await pickPlayer(P, pl, `${src.card.name}: target player draws a card`) : pl[0]; const rest = pl.filter(X => X !== a); const b = rest.length > 1 ? await pickPlayer(P, rest, `${src.card.name}: another target player creates a 4/4 Robot`) : rest[0] || a; return { a, b }; };
AI_PRE.k4_datasmith = (P, src) => ({ a: P, b: foes(P).sort((a, b) => b.life - a.life)[0] || P });
ncPre('k4_hospitaller', P => P.gy.filter(c => /\bCreature\b/.test(c.card.type)), s => `${s.card.name}: return target creature card from your graveyard to the battlefield`, { rank: (a, b) => (b.card.cmc || 0) - (a.card.cmc || 0) });
CMD.k4_hospitaller = function (P, e, t, src) { const c = ltPre('k4_hospitaller'); if (!c || !gsT(P.gy).includes(c)) return; const n = c.card.cmc || 0; reanimateFrom(P, P, c); gainLifeFor(P, n); log(`${P.name} gains ${n} life.`); };
// ---- Belisarius Cawl: tap X untapped creatures as part of the cost ----
{
    const ac = activate;
    activate = async function (P, o, a) {
        if (a && a.k4TapX) {
            const pool = P.bf.filter(x => isCreature(x) && !x.tapped && x !== o);
            let x = 0;
            if (pool.length) x = k4Human(P) ? (await askNumber(P, `${o.card.name}: tap how many untapped creatures?`, 0, pool.length, Math.min(3, pool.length), { card: o.card })) : Math.min(2, pool.length);
            if (x === null) return false;
            const pick = await k4Choose(P, pool, x, `${o.card.name}: tap an untapped creature`);
            pick.forEach(c => { c.tapped = true; fire('tapped', { o: c }); });
            o.k4X = pick.length; log(`${P.name} taps ${pick.length} creature${pick.length === 1 ? '' : 's'} for ${o.card.name}.`);
        }
        return ac.apply(this, arguments);
    };
}
CMD.k4_cawl = async function (P, e, t, src) {
    const n = src.k4X || 0; if (!n) return;
    const seen = P.library.splice(-Math.min(n, P.library.length)).reverse();
    const arts = seen.filter(c => /\bArtifact\b/.test(c.card.type)); let take = null;
    if (arts.length) take = k4Human(P) ? await pickCard(P, arts, `${src.card.name}: reveal an artifact card and put it into your hand`, { optional: true }) : arts.slice().sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
    if (take) { pull(seen, take); resetObj(take); P.hand.push(take); log(`${P.name} reveals ${take.card.name} and puts it into their hand.`); }
    P.library.unshift(...shuffle(seen));
};
// ---- Epistolary Librarian ----
CMD.k4_librarian = async function (P, e, t, src) {
    const X = (G.attackers || []).length;
    const pool = P.hand.filter(c => Rx(c).kind !== 'land' && (c.card.cmc || 0) <= X && Rx(c).support !== 'none');
    if (!pool.length) return;
    const c = k4Human(P) ? await pickCard(P, pool, `${src.card.name}: cast a spell with mana value ${X} or less without paying its mana cost`, { optional: true }) : pool.slice().sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
    if (c && P.hand.includes(c)) await castFreeAuto(P, c);
};
// ---- Exterminatus, And They Shall Know No Fear, Deny the Witch ----
CMD.k4_exterminatus = function (P, e, t, src) { foes(P).forEach(F => F.bf.filter(x => !/\bLand\b/.test(x.card.type)).forEach(x => { if (!x.tkw.includes('-indestructible')) x.tkw.push('-indestructible'); })); log('Nonland permanents the opponents control lose indestructible until end of turn.'); };
CMD.k4_noFear = async function (P, e, t, src) {
    const types = [...new Set(P.bf.filter(isCreature).flatMap(creatureTypesOf))]; if (!types.length) return;
    let ty = types[0];
    if (k4Human(P) && types.length > 1) ty = await pickWord(P, `${src.card.name}: choose a creature type`, types) || ty;
    else ty = types.slice().sort((a, b) => P.bf.filter(x => creatureTypesOf(x).includes(b)).length - P.bf.filter(x => creatureTypesOf(x).includes(a)).length)[0];
    P.bf.filter(x => isCreature(x) && creatureTypesOf(x).includes(ty)).forEach(x => { x.tp += 1; if (!x.tkw.includes('indestructible')) x.tkw.push('indestructible'); });
    log(`Creatures ${P.name} controls of the chosen type (${ty}) get +1/+0 and indestructible until end of turn.`);
};
CMD.k4_witch = function (P, e, t, src) { const c = G.lastCountered; if (!c || !c.P) return; const n = P.bf.filter(isCreature).length; if (n) otcNoLife(c.P, n); };
// ---- statics: The Flesh Is Weak; protection; The Golden Throne; Inquisitor Eisenhorn ----
const k4FleshArt = o => !!o && isCreature(o) && o.counters > 0 && permsBy('k4Artifacts', x => !!Rx(x).k4Artifacts && !lostAbilities(x) && x.owner === o.owner).length > 0;
{
    const ht = hasType;
    hasType = function (o, type) { if (type === 'Artifact' && o && o.card && !G.k4Busy && k4FleshArt(o)) return true; return ht.apply(this, arguments); };
    const sb = staticBuffs;
    staticBuffs = function (o) {
        const b = sb.apply(this, arguments);
        if (!G || !o || !o.card || !isCreature(o) || G.k4Busy) return b;
        const n = permsBy('k4Weak', x => !!Rx(x).k4Weak && !lostAbilities(x)).length;
        if (n && !/\bArtifact\b/.test(o.card.type) && !k4FleshArt(o)) { b.p -= n; b.q -= n; }
        return b;
    };
    const pf = protFrom;
    protFrom = function (o, src) { if (o && src && src.card && Rx(o).k4ProLow && !lostAbilities(o) && (src.card.cmc || 0) <= 3) return true; return pf.apply(this, arguments); };
    const sa = sba;
    sba = function () {
        try { if (G && !G.over) G.players.forEach(P => { if (P.out) return; const th = P.bf.find(x => Rx(x).k4Throne && !lostAbilities(x)); if (th && (P.life <= 0 || P.drewEmpty || P.poison >= 10 || (G.format === 'commander' && P.cmdDmg >= 21))) { leaveBattlefield(th, 'exile'); P.life = 1; P.drewEmpty = false; log(`${P.name} would lose the game: ${th.card.name} is exiled instead and their life total becomes 1.`); } }); } catch (er) { }
        return sa.apply(this, arguments);
    };
    const dc = drawCards;
    drawCards = function (P, n, quiet) {
        const before = P.hand.length, r = dc.apply(this, arguments);
        try {
            if (G && !G.over && P.hand.length > before && P.k4DrawTurn !== G.turn) {
                P.k4DrawTurn = G.turn;
                const eis = P.bf.find(x => Rx(x).k4Eisenhorn && !lostAbilities(x)), c = P.hand[before];
                if (eis && c && /\b(Instant|Sorcery)\b/.test(c.card.type)) (G.trigQ = G.trigQ || []).push({ P, o: eis, effects: [cmd('k4_cherubael', { card: c.uid })] });
            }
        } catch (er) { }
        return r;
    };
}
CMD.k4_cherubael = async function (P, e, t, src) {
    const c = P.hand.find(x => x.uid === e.card); if (!c) return;
    if (k4Human(P) && !(await askYes(P, `${src.card.name}: reveal ${c.card.name} as you draw it?`, { card: c.card }))) return;
    log(`${P.name} reveals ${c.card.name}.`); otcMakeTok(P, otcTokCard('Cherubael', 'Legendary Creature \u2014 Demon', 4, 4, ['B'], 'Flying'));
};
// ---- Neyam Shai Murad ----
CMD.k4_neyam = async function (P, e, t, src) {
    const F = k4HitFoe(P); if (!F || F.out) return;
    const perm = c => !/\b(Instant|Sorcery)\b/.test(c.card.type);
    const pool = gsT(F.gy).filter(perm); if (!pool.length) return;
    if (k4Human(P) && !(await askYes(P, `${src.card.name}: have ${F.name} return a permanent card from their graveyard to their hand?`, { card: src.card }))) return;
    const c = k4Human(P) ? await pickCard(P, pool, `${src.card.name}: target permanent card in ${F.name}'s graveyard`, { required: true }) : pool.slice().sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
    if (!c || !gsT(F.gy).includes(c)) return;
    pull(F.gy, c); resetObj(c); F.hand.push(c); log(`${F.name} returns ${c.card.name} to their hand.`);
    const mine = gsT(P.gy).filter(perm); if (!mine.length) return;
    const g = k4Human(F) ? await pickCard(F, mine, `${src.card.name}: choose a permanent card in ${P.name}'s graveyard (it goes onto the battlefield under ${P.name}'s control)`, { required: true }) : mine.slice().sort((a, b) => (a.card.cmc || 0) - (b.card.cmc || 0))[0];
    if (g && gsT(P.gy).includes(g)) { reanimateFrom(P, P, g); }
};
// ---- Inquisitorial Rosette ----
CMD.k4_rosette = function (P, e, t, src) {
    const host = onBf(src.attachedTo); const X = host ? ctrl(host) : P;
    k4Attacking(X, k4Warrior(), host, false);
    (G.attackers || []).map(onBf).filter(Boolean).forEach(x => { if (!x.tkw.includes('menace')) x.tkw.push('menace'); });
    log('Attacking creatures gain menace until end of turn.');
};
// ---- Redemptor Dreadnought ----
{
    const pa = payAddCost;
    payAddCost = async function (P, o) {
        if (o && o.card && Rx(o).k4Redemptor && P.hand !== undefined && o.castFromHand) {
            const pool = P.gy.filter(c => /\bCreature\b/.test(c.card.type));
            if (pool.length) {
                const c = k4Human(P) ? await pickCard(P, pool, `${o.card.name}: you may exile a creature card from your graveyard`, { optional: true }) : pool.slice().sort((a, b) => (Number(b.card.power) || 0) - (Number(a.card.power) || 0))[0];
                if (c && P.gy.includes(c)) { pull(P.gy, c); P.exile.push(c); o.k4Exiled = c; log(`${P.name} exiles ${c.card.name} from their graveyard.`); }
            }
        }
        return pa.apply(this, arguments);
    };
}
CMD.k4_redemptorPump = function (P, e, t, src) { const c = src.k4Exiled; if (!c) return; const x = Number(c.card.power) || 0; src.tp += x; src.tq += x; log(`${src.card.name} gets +${x}/+${x} until end of turn.`); };
Object.assign(CMD_SCORE, { k4_fleet: P => P.bf.filter(isCreature).length >= 2 ? 6 : 0, k4_exterminatus: () => 0, k4_noFear: P => P.bf.filter(isCreature).length >= 3 ? 4 : 0, k4_witch: () => 3 });
// ===== Necron Dynasties =====
const k4Necron = () => otcTokCard('Necron Warrior', 'Artifact Creature \u2014 Necron Warrior', 2, 2, ['B'], '');
const k4Insect = () => otcTokCard('Insect', 'Artifact Creature \u2014 Insect', 1, 1, [], 'Flying');
const k4Art = o => !!o && /\bArtifact\b/.test(o.card.type);
const k4ArtCre = o => !!o && isCreature(o) && /\bArtifact\b/.test(o.card.type);
// where a card came from (a graveyard) when it enters, and where a permanent went when it left
{
    const pl = pull;
    pull = function (a, x) { if (G && x && G.players && x.card) { let z = 'other'; for (const X of G.players) { if (X.hand === a) z = 'hand'; else if (X.gy === a) z = 'gy'; else if (X.library === a) z = 'library'; else if (X.exile === a) z = 'exile'; else if (X.bf === a) z = 'bf'; else if (X.command === a) z = 'command'; } x.k4Gy = z === 'gy'; x.k4From = z; } return pl.apply(this, arguments); };
    const lb = leaveBattlefield;
    leaveBattlefield = function (o, zone) { if (o) { o.k4LeaveZone = zone; if (G && o.card && onBf(o.uid)) { o.k4Had = o.counters > 0 || Object.values(o.ctr || {}).some(v => v > 0); o.k4Inf = (o.ctr && o.ctr.infection) || 0; try { o.k4LastPow = isCreature(o) ? pow(o) : 0; } catch (er) { o.k4LastPow = 0; } } if (G) allPerms().filter(x => x.attachedTo === o.uid && (Rx(x).k4OrbEq || Rx(x).k4RotEq)).forEach(x => { x.k4Host = o.uid; }); } return lb.apply(this, arguments); };
    const fr = fire;
    fire = function (ev, ctx) { if (ev === 'end' && G) G.k4EndFired = G.turn; return fr.apply(this, arguments); };
}
TRIG_FN.k4_selfEntersFromGy = (o, ctx) => ctx.o === o && o.k4Gy === true;
TRIG_FN.k4_artGyLeave = (o, ctx) => !!ctx.P && ctx.P.i === o.owner && (ctx.P.gyLeftLast || []).some(c => /\bArtifact\b/.test(c.card.type));
TRIG_FN.k4_artifactLeaves = (o, ctx) => !!ctx.o && k4Art(ctx.o) && ['gy', 'exile'].includes(ctx.o.k4LeaveZone);
TRIG_FN.k4_myArtifactLeaves = (o, ctx) => !!ctx.o && k4Art(ctx.o) && !ctx.o.token && ctx.o.owner === o.owner && ['gy', 'exile'].includes(ctx.o.k4LeaveZone);
TRIG_FN.k4_equippedDies = (o, ctx) => !!ctx.o && !!o.k4Host && o.k4Host === ctx.o.uid;
CMD.k4_necronWarriors = function (P, e, t, src) { const n = e.n || 0; for (let k = 0; k < n; k++) otcMakeTok(P, k4Necron(), { tapped: !!e.tapped }); log(`${P.name} creates ${n} ${e.tapped ? 'tapped ' : ''}2/2 black Necron Warrior artifact creature tokens.`); };
CMD.k4_legion = function (P, e, t, src) { const n = Number(e.n) || 0; for (let k = 0; k < n; k++) otcMakeTok(P, k4Necron(), { tapped: true }); const a = P.bf.filter(k4Art).length; gainLifeFor(P, a); src.exileAfter = true; log(`${P.name} creates ${n} tapped Necron Warriors and gains ${a} life.`); };
// ---- Beacon of Unrest, Technomancer, The War in Heaven (several cards from one graveyard) ----
ncPre('k4_beacon', P => G.players.flatMap(X => X.gy.filter(c => k4Art(c) || /\bCreature\b/.test(c.card.type))), s => `${s.card.name}: put target artifact or creature card from a graveyard onto the battlefield under your control`, { rank: (a, b) => (b.card.cmc || 0) - (a.card.cmc || 0) });
CMD.k4_beacon = function (P, e, t, src) { const c = ltPre('k4_beacon'); const X = c && G.players.find(y => gsT(y.gy).includes(c)); if (X) reanimateFrom(P, X, c); };
// the best set of cards with a total mana value of at most `cap` (the computer), or the player's own picks
async function k4Budget(P, pool, cap, label, max) {
    if (!pool.length) return [];
    if (k4Human(P)) {
        const out = []; let left = cap;
        for (; ;) { const l = pool.filter(c => !out.includes(c) && (c.card.cmc || 0) <= left); if (!l.length || (max && out.length >= max)) break; const c = await pickCard(P, l, `${label} (mana value left: ${left}; cancel when done)`, { optional: true }); if (!c) break; out.push(c); left -= c.card.cmc || 0; }
        return out;
    }
    let best = [], bv = -1; const n = Math.min(pool.length, 14), cs = pool.slice(0, n);
    for (let m = 0; m < (1 << n); m++) { let mv = 0, v = 0, cnt = 0; const pick = []; for (let i = 0; i < n; i++) if (m & (1 << i)) { mv += cs[i].card.cmc || 0; v += (Number(cs[i].card.power) || 0) + (cs[i].card.cmc || 0) + 1; cnt++; pick.push(cs[i]); } if (mv <= cap && (!max || cnt <= max) && v > bv) { bv = v; best = pick; } }
    return best;
}
PRE_CMD.k4_war = async (P, src) => k4Budget(P, P.gy.filter(c => /\bCreature\b/.test(c.card.type)), 8, `${src.card.name}: choose up to three target creature cards`, 3);
AI_PRE.k4_war = (P, src) => { const pool = P.gy.filter(c => /\bCreature\b/.test(c.card.type)); let best = [], bv = -1; const n = Math.min(pool.length, 14); for (let m = 0; m < (1 << n); m++) { let mv = 0, v = 0, cnt = 0; const pick = []; for (let i = 0; i < n; i++) if (m & (1 << i)) { mv += pool[i].card.cmc || 0; v += (Number(pool[i].card.power) || 0) + (pool[i].card.cmc || 0) + 1; cnt++; pick.push(pool[i]); } if (mv <= 8 && cnt <= 3 && v > bv) { bv = v; best = pick; } } return best; };
CMD.k4_warInHeaven = function (P, e, t, src) {
    const list = (ltPre('k4_warInHeaven') || []).filter(c => P.gy.includes(c));
    list.forEach(c => { reanimateFrom(P, P, c); addNamedCounter(c, 'necrodermis', 1); if (!/\bArtifact\b/.test(c.card.type)) c.card = ttMakeCard(c.card, { type: ttTypeLine(c.card.type, ['Artifact'], []) }); });
    if (list.length) log(`${list.map(c => c.card.name).join(', ')} return${list.length === 1 ? 's' : ''} with a necrodermis counter and ${list.length === 1 ? 'is an artifact' : 'are artifacts'}.`);
};
CMD.k4_technomancer = async function (P, e, t, src) {
    doMill(P, 3);
    const pool = P.gy.filter(c => /\bCreature\b/.test(c.card.type) && /\bArtifact\b/.test(c.card.type));
    const pick = await k4Budget(P, pool, 6, `${src.card.name}: return artifact creature cards`);
    pick.forEach(c => { if (P.gy.includes(c)) reanimateFrom(P, P, c); });
};
// ---- Imotekh, Cryptek, Lychguard, Deathmark, Overlord ----
ncPre('k4_imotekh', (P, src) => P.bf.filter(x => k4ArtCre(x) && x !== src), s => `${s.card.name}: choose another target artifact creature you control`, { rank: ncMyBest });
CMD.k4_imotekh = function (P, e, t, src) { const x = ltPre('k4_imotekh'); if (!x || !onBf(x.uid)) return; x.tp += 2; x.tq += 2; if (!x.tkw.includes('menace')) x.tkw.push('menace'); log(`${x.card.name} gets +2/+2 and menace until end of turn.`); };
ncPre('k4_cryptek', (P, src) => P.bf.filter(x => k4ArtCre(x) && x !== src), s => `${s.card.name}: choose another target artifact creature you control`, { rank: ncMyBest });
CMD.k4_cryptek = function (P, e, t, src) { const x = ltPre('k4_cryptek'); if (!x || !onBf(x.uid)) return; x.k4Cryptek = G.turn; x.k4CrypBy = P.i; log(`When ${x.card.name} dies this turn, it returns to the battlefield tapped under ${P.name}'s control.`); };
CMD.k4_crypBack = function (P, e, t, src) { const c = G.players.flatMap(X => X.gy).find(x => x.uid === e.uid); const X = c && G.players.find(y => y.gy.includes(c)); if (!c || !X) return; reanimateFrom(P, X, c); c.tapped = true; };
{
    const fr = fire;
    fire = function (ev, ctx) {
        const r = fr.apply(this, arguments);
        try {
            if (G && !G.over && ev === 'dies' && ctx && ctx.o && ctx.o.k4Cryptek === G.turn && !ctx.o.token) { const by = G.players[ctx.o.k4CrypBy]; if (by && !by.out) (G.trigQ = G.trigQ || []).push({ P: by, o: ctx.o, effects: [cmd('k4_crypBack', { uid: ctx.o.uid })] }); }
        } catch (er) { }
        return r;
    };
}
CMD.k4_lychguard = function (P, e, t, src) { const l = P.gy.filter(c => /\bCreature\b/.test(c.card.type) && /\bLegendary\b/.test(c.card.type)); l.forEach(c => { pull(P.gy, c); resetObj(c); P.hand.push(c); }); log(`${P.name} returns ${l.length} legendary creature card${l.length === 1 ? '' : 's'} to their hand.`); };
PRE_CMD.k4_deathmark = async (P, src) => { const pool = allPerms().filter(isCreature); const x = pool.length ? await pickCard(P, pool, `${src.card.name}: destroy up to one target creature`, { optional: true }) : null; const pl = G.players.filter(X => !X.out); const X = pl.length > 1 ? await pickPlayer(P, pl, `${src.card.name}: target player mills three cards`) : pl[0]; return { x, X }; };
AI_PRE.k4_deathmark = (P, src) => ({ x: foes(P).flatMap(F => F.bf.filter(isCreature)).sort((a, b) => permValue(b) - permValue(a))[0] || null, X: foes(P).sort((a, b) => a.library.length - b.library.length)[0] || foes(P)[0] });
CMD.k4_deathmark = function (P, e, t, src) { const v = ltPre('k4_deathmark') || {}; if (v.x && onBf(v.x.uid)) destroy(v.x, src.card.name); if (v.X) doMill(v.X, 3); };
cbPrePlayer('k4_overlord', P => foes(P), s => `${s.card.name}: target opponent loses X life`, (a, b) => a.life - b.life);
{
    const ac = activate;
    activate = async function (P, o, a, presetTarget, presetX) {
        if (a && a.k4TapArt && presetX === undefined) {
            const pool = P.bf.filter(x => k4Art(x) && !x.tapped);
            const mx = Math.min(pool.length, a.cost && a.cost.mana ? maxActX(P, o, a) : 0);
            let x = mx;
            if (k4Human(P) && mx > 0) { x = await askNumber(P, `${o.card.name}: choose X (also taps X untapped artifacts)`, 0, mx, mx, { card: o.card, ok: 'Activate' }); if (x === null) return false; }
            const pick = await k4Choose(P, pool, x, `${o.card.name}: tap an untapped artifact`);
            pick.forEach(c => { c.tapped = true; fire('tapped', { o: c }); });
            return ac.call(this, P, o, a, presetTarget, x);
        }
        return ac.apply(this, arguments);
    };
}
CMD.k4_overlord = function (P, e, t, src) { const X = ltPre('k4_overlord') || foes(P)[0]; const n = Number(e.n) || 0; if (X && n) otcNoLife(X, n); };
// ---- Out of the Tombs, Skorpekh Lord, Cryptothrall, Biotransference, Triarch Stalker, Hexmark Destroyer, Trazyn, Convergence ----
CMD.k4_eon = function (P, e, t, src) { addNamedCounter(src, 'eon', 2); const n = (src.ctr && src.ctr.eon) || 0; doMill(P, n); log(`${P.name} puts two eon counters on ${src.card.name} and mills ${n}.`); };
CMD.k4_tombsBack = async function (P, e, t, src) { const pool = P.gy.filter(c => /\bCreature\b/.test(c.card.type)); const c = k4Human(P) && pool.length > 1 ? await pickCard(P, pool, `${src.card.name}: return a creature card from your graveyard to the battlefield`, { required: true }) : pool.slice().sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0]; if (c && P.gy.includes(c)) reanimateFrom(P, P, c); };
{
    const dc = drawCards;
    drawCards = function (P, n, quiet) {
        if (G && !G.over && P && n > 0 && !P.out && !P.library.length && P.bf.some(x => Rx(x).k4Tombs && !lostAbilities(x))) {
            const tomb = P.bf.find(x => Rx(x).k4Tombs && !lostAbilities(x));
            for (let k = 0; k < n; k++) {
                if (P.library.length) { dc.call(this, P, 1, quiet); continue; }
                if (P.gy.some(c => /\bCreature\b/.test(c.card.type))) (G.trigQ = G.trigQ || []).push({ P, o: tomb, effects: [cmd('k4_tombsBack')] });
                else { P.drewEmpty = true; log(`${P.name} has no creature card to return for ${tomb.card.name} and loses the game.`); }
            }
            return;
        }
        return dc.apply(this, arguments);
    };
    const sb = staticBuffs;
    staticBuffs = function (o) {
        const b = sb.apply(this, arguments);
        if (!G || !o || !o.card || !isCreature(o) || G.k4Busy) return b;
        G.k4Busy = true;
        try {
            if (/\bArtifact\b/.test(o.card.type)) {
                permsBy('k4SkorpekhLord', x => !!Rx(x).k4SkorpekhLord && !lostAbilities(x) && x !== o && x.owner === o.owner).forEach(() => { b.p += 1; if (!b.kw.includes('menace')) b.kw.push('menace'); });
                if (permsBy('k4Cryptothrall', x => !!Rx(x).k4Cryptothrall && !lostAbilities(x) && x !== o && x.owner === o.owner).length && !b.kw.includes('hexproof')) b.kw.push('hexproof');
            }
            if (G.attackers && G.attackers.includes(o.uid) && permsBy('k4Stalker', x => !!Rx(x).k4Stalker && !lostAbilities(x) && x.k4Chosen !== undefined && attackAimedAt(o, x.k4Chosen)).length && !b.kw.includes('menace')) b.kw.push('menace');
        } finally { G.k4Busy = false; }
        return b;
    };
    const ao = actsOf;
    actsOf = function (o) {
        const out = ao.apply(this, arguments);
        if (!G || !o || !o.card || !Rx(o).k4Trazyn || lostAbilities(o) || !onBf(o.uid)) return out;
        const extra = []; const P = G.players[o.owner];
        P.gy.filter(k4Art).forEach(c => rulesFor(c.card).acts.forEach(a => { if (!a.loyalty && a.crew === undefined && a.saddle === undefined && !a.gy) extra.push(a); }));
        return out.concat(extra);
    };
    const acx = actCost;
    actCost = function (o, a) {
        const m = acx.apply(this, arguments);
        const P = G && o ? G.players[o.owner] : null;
        if (!P || !P.gy.includes(o) || !m) return m;
        if (!permsBy('k4Convergence', x => !!Rx(x).k4Convergence && !lostAbilities(x) && x.owner === P.i).length || !P.bf.some(x => x.isCommander)) return m;
        let cut = Math.min(2, m.generic || 0);
        const total = (m.generic || 0) + ['W', 'U', 'B', 'R', 'G', 'C'].reduce((s, c) => s + (m[c] || 0), 0);
        if (total - cut < 1) cut = Math.max(0, total - 1);
        return cut ? { ...m, generic: (m.generic || 0) - cut } : m;
    };
    const fm = fixMenace;
    fixMenace = function () {
        Object.entries(G.blocks || {}).forEach(([a, bs]) => { const atk = onBf(Number(a)); if (atk && Rx(atk).k4SixBlock && !lostAbilities(atk) && bs.length < 6) { delete G.blocks[a]; log(`${atk.card.name} can't be blocked except by six or more creatures.`); } });
        return fm.apply(this, arguments);
    };
}
CMD.k4_stalkerChoose = function (P, e, t, src) { const fs = foes(P); if (!fs.length) return; const pick = k4Human(P) && fs.length > 1 ? null : fs.slice().sort((a, b) => b.life - a.life)[0]; src.k4Chosen = (pick || fs[0]).i; log(`${P.name} chooses ${(pick || fs[0]).name} (${src.card.name}).`); };
{
    // a person chooses the opponent; settled asynchronously
    const sc = CMD.k4_stalkerChoose;
    CMD.k4_stalkerChoose = async function (P, e, t, src) { const fs = foes(P); if (k4Human(P) && fs.length > 1) { const X = await pickPlayer(P, fs, `${src.card.name}: choose an opponent`); if (X) { src.k4Chosen = X.i; log(`${P.name} chooses ${X.name}.`); return; } } return sc.apply(this, arguments); };
}
// ---- Scarab Swarm, Tomb Sentinel, Wraith, Psychomancer, Orb, Tomb Blade ----
cbPrePlayer('k4_scarabs', P => G.players.filter(X => !X.out), s => `${s.card.name}: exile target player's graveyard`, (a, b) => b.gy.length - a.gy.length);
CMD.k4_scarabs = function (P, e, t, src) { const X = ltPre('k4_scarabs') || foes(P)[0]; if (!X) return; const l = X.gy.splice(0); l.forEach(c => { c.exiledBy = undefined; X.exile.push(c); }); const n = l.filter(c => k4Art(c) || /\bLand\b/.test(c.card.type)).length; for (let k = 0; k < n; k++) otcMakeTok(P, k4Insect()); log(`${P.name} exiles ${X.name}'s graveyard (${l.length}) and creates ${n} Insect token${n === 1 ? '' : 's'}.`); };
ncPre('k4_tombSentinel', P => allPerms().filter(x => !/\bLand\b/.test(x.card.type)), s => `${s.card.name}: exile up to one target nonland permanent`, { optional: true, rank: (a, b) => permValue(b) - permValue(a) });
CMD.k4_tombSentinel = function (P, e, t, src) { const x = ltPre('k4_tombSentinel'); if (x && onBf(x.uid)) { leaveBattlefield(x, 'exile'); log(`${x.card.name} is exiled.`); } };
CMD.k4_wraith = async function (P, e, t, src) {
    if (!onBf(src.uid) || !P.bf.some(x => /\bLand\b/.test(x.card.type))) return;
    if (!(await optionalCost(P, { t: 'optPay', cost: parseCost('{3}') }, src))) return;
    fire('sacrificed', { o: src }); dieOrLeave(src, 'gy');
    const lands = P.bf.filter(x => /\bLand\b/.test(x.card.type));
    const c = k4Human(P) && lands.length > 1 ? await pickCard(P, lands, `${src.card.name}: choose a land you control`, { required: true }) : lands.slice().sort((a, b) => P.library.filter(l => l.card.name === b.card.name).length - P.library.filter(l => l.card.name === a.card.name).length)[0];
    if (!c) return;
    const found = P.library.filter(l => l.card.name === c.card.name && /\bBasic\b/.test(l.card.type)).slice(0, 2);
    found.forEach(l => { pull(P.library, l); resetObj(l); l.tapped = true; l.enteredTurn = G.turn; P.bf.push(l); fire('enters', { o: l }); });
    libShuffle(P); log(`${P.name} puts ${found.length} ${c.card.name}${found.length === 1 ? '' : 's'} onto the battlefield tapped.`);
};
cbPrePlayer('k4_psychomancer', P => foes(P), s => `${s.card.name}: target opponent loses 1 life`, (a, b) => a.life - b.life);
CMD.k4_psychomancer = function (P, e, t, src) { const X = ltPre('k4_psychomancer') || foes(P)[0]; if (X) otcNoLife(X, 1); gainLifeFor(P, 1); };
CMD.k4_orb = function (P, e, t, src) {
    const c = G.ctxObj; if (!c || c.token) return;
    const home = G.players[c.realOwner ?? c.owner], turn = G.k4EndFired === G.turn ? G.turn + 1 : G.turn;
    (G.mcEndBack = G.mcEndBack || []).push({ turn, fn: () => { if (home.gy.includes(c)) { reanimateFrom(home, home, c); log(`${c.card.name} returns to the battlefield (${src.card.name}).`); } } });
    log(`${c.card.name} will return at the beginning of the next end step.`);
};
CMD.k4_tombBlade = async function (P, e, t, src) {
    const X = k4HitFoe(P); if (!X || X.out) return;
    const n = X.bf.filter(isCreature).length; if (!n) return;
    const pool = X.bf.filter(isCreature);
    let sac = false;
    if (k4Human(X)) sac = await askYes(X, `${src.card.name}: sacrifice a creature instead of losing ${n} life?`, { card: src.card });
    else sac = pool.length > 1 && (n >= 4 || X.life <= n * 2) ? true : false;
    if (sac) { const f = (await k4Choose(X, pool, 1, `${src.card.name}: sacrifice a creature`))[0]; if (f) { fire('sacrificed', { o: f }); dieOrLeave(f, 'gy'); log(`${X.name} sacrifices ${f.card.name}.`); return; } }
    otcNoLife(X, n);
};
Object.assign(CMD_SCORE, { k4_legion: P => P.bf.length >= 0 ? 7 : 0, k4_beacon: P => G.players.some(X => gsT(X.gy).some(c => k4Art(c) || /\bCreature\b/.test(c.card.type))) ? 6 : 0 });

// Biotransference: creatures you control, creature spells you control and creature cards you own are artifacts too (a type-line swap that is undone when it leaves)
function k4BioSync() {
    if (!G || !G.players) return;
    const any = G.players.some(P => P.bf.some(x => Rx(x).k4Bio && !lostAbilities(x)));
    if (!any && !G.k4BioOn) return;
    G.k4BioOn = any;
    const objs = P => [...P.bf, ...P.hand, ...P.library, ...P.gy, ...P.exile, ...P.command, ...G.stack.filter(it => it.o && it.o.owner === P.i).map(it => it.o)];
    G.players.forEach(P => {
        const on = P.bf.some(x => Rx(x).k4Bio && !lostAbilities(x));
        objs(P).forEach(o => {
            if (!o || !o.card) return;
            if (on) { if (!o.k4BioOrig && /\bCreature\b/.test(o.card.type) && !/\bArtifact\b/.test(o.card.type)) { o.k4BioOrig = o.card; o.card = ttMakeCard(o.card, { type: ttTypeLine(o.card.type, ['Artifact'], []) }); } }
            else if (o.k4BioOrig) { o.card = o.k4BioOrig; o.k4BioOrig = null; }
        });
    });
}
{ const sa = sba; sba = function () { try { k4BioSync(); } catch (er) { } return sa.apply(this, arguments); }; }
// ===== The Ruinous Powers =====
const k4Demon = () => otcTokCard('Plaguebearer of Nurgle', 'Creature \u2014 Demon', 1, 3, ['B'], '');
const k4Spawn = () => otcTokCard('Spawn', 'Creature \u2014 Spawn', 3, 3, ['R'], '');
const k4Creat = c => /\bCreature\b/.test(c.card.type);
TRIG_FN.k4_castNotHand = (o, ctx) => !!ctx.P && ctx.P.i === o.owner && !!ctx.o && ctx.o.castFromHand !== G.turn;
TRIG_FN.k4_castNotHandMine = TRIG_FN.k4_castNotHand;
TRIG_FN.k4_landNotHand = (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && /\bLand\b/.test(ctx.o.card.type) && !!ctx.o.k4From && ctx.o.k4From !== 'hand';
TRIG_FN.k4_suitUpkeep = o => !!o.attachedTo && G.active !== o.owner && !!onBf(o.attachedTo);
TRIG_FN.k4_enchantedDies = (o, ctx) => !!ctx.o && !!o.k4Host && o.k4Host === ctx.o.uid;
CMD.k4_past = function (P, e, t, src) { P.gy.filter(c => /\b(Instant|Sorcery)\b/.test(c.card.type)).forEach(c => { c.tdFlashTurn = G.turn; }); sba(); log(`Each instant and sorcery card in ${P.name}'s graveyard gains flashback until end of turn.`); };
CMD.k4_bile = function (P, e, t, src) { const x = t && t.o && onBf(t.o.uid); if (!x) return; allPerms().filter(y => isCreature(y) && y.card.name === x.card.name).forEach(y => { y.tp -= 3; y.tq -= 3; }); log(`${x.card.name} and each other creature with that name get -3/-3 until end of turn.`); };
// Assault Suit
const k4SuitOn = o => o && o.uid !== undefined ? allPerms().filter(a => a.attachedTo === o.uid && Rx(a).k4Suit && !lostAbilities(a)) : [];
{
    const sb = staticBuffs;
    staticBuffs = function (o) {
        const b = sb.apply(this, arguments);
        if (!G || !o || !o.card || !isCreature(o) || G.k4Busy) return b;
        const su = k4SuitOn(o).length; if (su) { b.p += 2 * su; b.q += 2 * su; if (!b.kw.includes('haste')) b.kw.push('haste'); }
        if (Rx(o).k4Clamavus === undefined) { const cl = permsBy('k4Clamavus', x => !!Rx(x).k4Clamavus && !lostAbilities(x) && x.owner === o.owner); if (cl.length && o.counters > 0) { b.p += o.counters * cl.length; b.q += o.counters * cl.length; } }
        allPerms().filter(a => a.attachedTo === o.uid && Rx(a).k4Daemon && !lostAbilities(a)).forEach(a => { b.p += a.k4ExP || 0; if (!b.kw.includes('menace')) b.kw.push('menace'); });
        if (permsBy('k4HiveMind', x => !!Rx(x).k4HiveMind && !lostAbilities(x) && x !== o && x.owner === o.owner).length && (o.counters > 0 || Object.values(o.ctr || {}).some(v => v > 0))) { ['flying', 'haste'].forEach(k => { if (!b.kw.includes(k)) b.kw.push(k); }); }
        return b;
    };
    const bf = cmdBarredFrom;
    cmdBarredFrom = function (o, i) { if (G && o && i != null) { const su = k4SuitOn(o); if (su.some(a => a.owner === i)) return true; } return bf.apply(this, arguments); };
    const sc = sacCandidates;
    sacCandidates = function (P, src, kind) { return sc.apply(this, arguments).filter(x => !k4SuitOn(x).length); };
}
CMD.k4_suitSwap = async function (P, e, t, src) {
    const h = onBf(src.attachedTo), X = G.players[G.active]; if (!h || !X || X === P || X.out) return;
    const yes = k4Human(P) ? await askYes(P, `${src.card.name}: have ${X.name} gain control of ${h.card.name} until end of turn (untap it)?`, { card: src.card }) : foes(P).length > 1 && G.arch !== X.i;
    if (!yes) return;
    const real = h.realOwner ?? h.owner; if (giveControl(h, X)) { h.tapped = false; h.k4Back = G.turn; (G.k4Back = G.k4Back || []).push({ turn: G.turn, uid: h.uid, to: real }); }
};
CMD.k4_unclean = function (P, e, t, src) { foes(P).forEach(F => otcNoLife(F, 2)); const n = foes(P).filter(F => F.life < P.life).length; for (let k = 0; k < n; k++) otcMakeTok(P, k4Demon()); log(`${P.name} creates ${n} Plaguebearer of Nurgle token${n === 1 ? '' : 's'}.`); };
ncPre('k4_mandate', P => P.bf.filter(isCreature), s => `${s.card.name}: choose target creature you control`, { rank: (a, b) => pow(b) - pow(a) });
CMD.k4_mandate = function (P, e, t, src) { const x = ltPre('k4_mandate'); if (!x || !onBf(x.uid)) return; const n = pow(x); allPerms().filter(y => isCreature(y) && pow(y) < n).forEach(y => destroy(y, src.card.name)); };
{ const hold = {}; }
function k4PlagueOn(P) { return !!G && !!G.players && allPerms().some(x => Rx(x).k4Plague && !lostAbilities(x) && x.owner !== P.i); }
CMD.k4_poxBack = function (P, e, t, src) { if (!P.gy.includes(src)) return; reanimateFrom(P, P, src); src.tapped = true; };
CMD.k4_cascadeNext = function (P, e, t, src) { P.k4Casc = { turn: G.turn, kind: e.kind }; log(`The next ${e.kind} spell ${P.name} casts this turn has cascade.`); };
{
    const cs = castSpell;
    castSpell = async function (P, o) {
        if (G && o && o.card && P) {
            if (P.k4Casc && P.k4Casc.turn === G.turn) { const cre = Rx(o).kind === 'creature'; if ((P.k4Casc.kind === 'creature') === cre && Rx(o).kind !== 'land') { o.otcCascadeGrant = true; P.k4Casc = null; } }
            if (o.castAs === 'k4Flash') o.k4Pay = 'flash'; else if (o.castAs === 'k4Helbrute') o.k4Pay = 'helb';
        }
        const r = await cs.apply(this, arguments);
        if (r !== false && o && o.k4Ruin !== undefined && o.k4RuinCast !== G.turn) { o.k4RuinCast = G.turn; const own = G.players[o.realOwner ?? o.owner]; if (own && !own.out) otcNoLife(own, o.card.cmc || 0); }
        return r;
    };
    const cao = castAsOk;
    castAsOk = function (P, o, mode) {
        if (mode === 'k4Flash') return !!o && Rx(o).k4FlashSac && P.gy.includes(o) && P.bf.filter(isCreature).length >= 3;
        if (mode === 'k4Helbrute') return !!o && Rx(o).k4Helbrute && P.gy.includes(o) && P.gy.some(c => c !== o && k4Creat(c));
        return cao.apply(this, arguments);
    };
    const co = costOf;
    costOf = function (P, o) {
        if (G && o && o.card) { if (o.castAs === 'k4Flash' && castAsOk(P, o, 'k4Flash')) { o._delve = 0; return parseCost(''); } if (o.castAs === 'k4Helbrute' && castAsOk(P, o, 'k4Helbrute')) { o._delve = 0; return { ...Rx(o).cost }; } }
        const c = co.apply(this, arguments);
        if (G && o && o.card && c && typeof c.generic === 'number' && ['instant', 'sorcery'].includes(Rx(o).kind)) { const m = permsBy('k4Magnus', x => !!Rx(x).k4Magnus && !lostAbilities(x) && x.owner === P.i).length; if (m) { const n = P.bf.filter(x => isCreature(x) && x.token).length * m; if (n) return { ...c, generic: Math.max(0, c.generic - n) }; } }
        return c;
    };
    const pa = payAddCost;
    payAddCost = async function (P, o) {
        if (o && o.k4Pay === 'flash') {
            o.k4Pay = null; const pool = P.bf.filter(isCreature); const pick = await k4Choose(P, pool, 3, `${o.card.name}: sacrifice a creature`);
            pick.forEach(f => { fire('sacrificed', { o: f }); dieOrLeave(f, 'gy'); }); log(`${P.name} sacrifices ${pick.map(f => f.card.name).join(', ')} to cast ${o.card.name} from the graveyard.`);
        } else if (o && o.k4Pay === 'helb') {
            o.k4Pay = null; const pool = P.gy.filter(c => c !== o && k4Creat(c)); const c = (await k4Choose(P, pool, 1, `${o.card.name}: exile another creature card from your graveyard`, (a, b) => (a.card.cmc || 0) - (b.card.cmc || 0)))[0];
            if (c && P.gy.includes(c)) { pull(P.gy, c); P.exile.push(c); log(`${P.name} exiles ${c.card.name} from their graveyard.`); }
        }
        return pa.apply(this, arguments);
    };
}
CMD.k4_champion = async function (P, e, t, src) {
    if (!onBf(src.uid)) return; fire('sacrificed', { o: src }); dieOrLeave(src, 'gy');
    const rest = []; let hit = null;
    while (P.library.length) { const c = P.library.pop(); if (k4Creat(c)) { hit = c; break; } rest.push(c); }
    P.library.push(...rest); if (rest.length) libShuffle(P);
    if (!hit) return; reanimateFromLib(P, P, hit);
    if (hasType(hit, 'Demon')) { const d = pow(hit); foes(P).forEach(F => { damage(F, d, hit); log(`${hit.card.name} deals ${d} damage to ${F.name}.`); }); }
};
CMD.k4_bloodthirster = function (P, e, t, src) { src.tapped = false; G.extraCombat = (G.extraCombat || 0) + 1; log(`${src.card.name} untaps; there is an additional combat phase after this one.`); };
cbPrePlayer('k4_keeper', P => foes(P), s => `${s.card.name}: deal damage to target opponent`, (a, b) => a.life - b.life);
CMD.k4_keeper = function (P, e, t, src) { const sp = G.ctxObj || (G.p1Raw && G.p1Raw.o); const X = ltPre('k4_keeper') || foes(P)[0]; const n = sp ? (sp.card.cmc || 0) : 0; if (X && n) { damage(X, n, src); log(`${src.card.name} deals ${n} damage to ${X.name}.`); } };
// Khârn
CMD.k4_kharnGive = async function (P, e, t, src) {
    const fs = foes(P); if (!fs.length || !onBf(src.uid)) return;
    const X = k4Human(P) && fs.length > 1 ? (await pickPlayer(P, fs, `${src.card.name}: an opponent of your choice gains control of it`)) || fs[0] : fs.slice().sort((a, b) => a.bf.filter(isCreature).length - b.bf.filter(isCreature).length)[0];
    giveControl(src, X);
};
{
    const dm = damage;
    damage = function (target, n, src) {
        if (G && n > 0 && target && target.card && Rx(target).k4KharnDmg && !lostAbilities(target) && onBf(target.uid) && G.noPrevent !== G.turn) { log(`${target.card.name}: the damage is prevented.`); (G.trigQ = G.trigQ || []).push({ P: G.players[target.owner], o: target, effects: [cmd('k4_kharnGive')] }); return; }
        return dm.call(this, target, n, src);
    };
    const sa = sba;
    sba = function () {
        try {
            if (G && !G.over) { permsBy('k4Kharn', x => !!Rx(x).k4Kharn).forEach(x => { const cur = x.owner; if (x.k4Ctl !== undefined && x.k4Ctl !== cur) { const prev = G.players[x.k4Ctl]; if (prev && !prev.out && !lostAbilities(x)) drawCards(prev, 2); } x.k4Ctl = cur; });
                (G.k4Back || []).filter(b => b.turn !== G.turn).forEach(b => { const x = onBf(b.uid); if (x && x.k4Back && G.players[b.to] && x.owner !== b.to) giveControl(x, G.players[b.to]); }); G.k4Back = (G.k4Back || []).filter(b => b.turn === G.turn); }
        } catch (er) { }
        return sa.apply(this, arguments);
    };
    const fm = fixMenace;
    fixMenace = function () {
        try { permsBy('k4MustBlock', x => !!Rx(x).k4MustBlock && !lostAbilities(x)).forEach(k => { if (k.tapped || Object.values(G.blocks || {}).flat().includes(k.uid)) return; const atk = (G.attackers || []).map(onBf).find(a => a && a.owner !== k.owner && attackAimedAt(a, k.owner) && canBlock(k, a)); if (atk) { (G.blocks[atk.uid] = G.blocks[atk.uid] || []).push(k.uid); log(`${k.card.name} blocks each combat if able.`); } }); } catch (er) { }
        return fm.apply(this, arguments);
    };
}
CMD.k4_galaxy = function (P, e, t, src) { const n = (Number(e.n) || 0) + 2; allPerms().filter(x => isCreature(x) && x.enteredTurn !== G.turn).forEach(x => damage(x, n, src)); log(`${src.card.name} deals ${n} damage to each creature that didn't enter this turn.`); };
CMD.k4_blood = function (P, e, t, src) { [...P.hand].forEach(c => otcDiscard(P, c)); drawCards(P, 8); foes(P).forEach(F => { damage(F, 8, src); }); src.exileAfter = true; };
CMD.k4_defiler = async function (P, e, t, src) {
    const chosen = [];
    for (const F of foes(P)) { const pool = F.bf.filter(x => !/\bLand\b/.test(x.card.type)); if (!pool.length) continue; const c = k4Human(P) && pool.length > 1 ? await pickCard(P, pool, `${src.card.name}: choose a nonland permanent ${F.name} controls`, { required: true }) : pool.slice().sort((a, b) => permValue(b) - permValue(a))[0]; if (c) chosen.push(c); }
    if (!chosen.length) return; const x = shuffle(chosen.slice())[0]; log(`${x.card.name} is chosen at random from ${chosen.map(c => c.card.name).join(', ')}.`); destroy(x, src.card.name);
};
PRE_CMD.k4_mut = async (P, src) => { const got = []; for (const X of G.players.filter(Y => !Y.out)) { const pool = X.bf.filter(isCreature); if (!pool.length) continue; const c = await pickCard(P, pool, `${src.card.name}: choose up to one creature ${X.i === P.i ? 'you control' : X.name + ' controls'} (cancel for none)`, { optional: true }); if (c) got.push(c); } return got; };
AI_PRE.k4_mut = (P, src) => foes(P).map(F => F.bf.filter(isCreature).sort((a, b) => permValue(b) - permValue(a))[0]).filter(Boolean);
CMD.k4_mutation = function (P, e, t, src) {
    const list = (ltPre('k4_mutation') || []).filter(c => onBf(c.uid) && c.owner !== undefined);
    list.forEach(c => { const X = G.players[c.owner]; leaveBattlefield(c, 'exile'); log(`${c.card.name} is exiled.`);
        const rest = []; let hit = null; while (X.library.length) { const d = X.library.pop(); if (k4Creat(d)) { hit = d; break; } rest.push(d); }
        X.library.unshift(...shuffle(rest)); if (hit) reanimateFromLib(X, X, hit); });
};
ncPre('k4_drachEnter', P => allPerms().filter(isCreature), s => `${s.card.name}: exile up to one target creature`, { optional: true, rank: (a, b) => permValue(b) - permValue(a) });
CMD.k4_drachEnter = function (P, e, t, src) { const x = ltPre('k4_drachEnter'); if (!x || !onBf(x.uid)) return; src.k4ExP = Number(x.card.power) || 0; leaveBattlefield(x, 'exile'); log(`${x.card.name} is exiled (power ${src.k4ExP}).`); };
CMD.k4_flamer = function (P, e, t, src) { const l = P.gy.filter(c => /\b(Instant|Sorcery)\b/.test(c.card.type)); if (!l.length) return; const c = shuffle(l.slice())[0]; pull(P.gy, c); resetObj(c); P.hand.push(c); log(`${P.name} returns ${c.card.name} at random to their hand.`); };
// The Horus Heresy
PRE_CMD.k4_heresy1 = async (P, src) => { const got = []; for (const F of foes(P)) { const pool = F.bf.filter(x => isCreature(x) && !/\bLegendary\b/.test(x.card.type)); if (!pool.length) continue; const c = await pickCard(P, pool, `${src.card.name}: gain control of up to one nonlegendary creature ${F.name} controls`, { optional: true }); if (c) got.push(c); } return got; };
AI_PRE.k4_heresy1 = (P, src) => foes(P).map(F => F.bf.filter(x => isCreature(x) && !/\bLegendary\b/.test(x.card.type)).sort((a, b) => creatureValue(b) - creatureValue(a))[0]).filter(Boolean);
CMD.k4_heresy1 = function (P, e, t, src) { (ltPre('k4_heresy1') || []).filter(c => onBf(c.uid)).forEach(c => { if (giveControl(c, P)) { c.k4Heresy = src.uid; c.sick = true; } }); };
CMD.k4_heresy2 = function (P, e, t, src) { const n = P.bf.filter(x => isCreature(x) && x.realOwner !== undefined && x.realOwner !== P.i).length; if (n) drawCards(P, n); };
CMD.k4_heresy3 = async function (P, e, t, src) {
    const order = G.players.filter(X => !X.out); const start = order.findIndex(X => X === P); const chosen = [];
    for (let k = 0; k < order.length; k++) { const X = order[(start + k) % order.length]; const pool = allPerms().filter(isCreature); if (!pool.length) break;
        const c = k4Human(X) ? await pickCard(X, pool, `${src.card.name}: choose a creature (it will be destroyed)`, { required: true }) : pool.filter(y => y.owner !== X.i).sort((a, b) => permValue(b) - permValue(a))[0] || pool.sort((a, b) => permValue(a) - permValue(b))[0];
        if (c && !chosen.includes(c)) chosen.push(c); }
    chosen.forEach(c => destroy(c, src.card.name));
};
{ const sa2 = sba; sba = function () { try { if (G && !G.over) allPerms().filter(x => x.k4Heresy !== undefined).forEach(x => { if (!onBf(x.k4Heresy)) { const real = x.realOwner; delete x.k4Heresy; if (real !== undefined && G.players[real] && !G.players[real].out) giveControl(x, G.players[real]); } }); } catch (er) { } return sa2.apply(this, arguments); }; }
ncPre('k4_lucius', P => allPerms().filter(x => isCreature(x) && x.owner !== P.i), s => `${s.card.name}: choose target creature an opponent controls`, { rank: (a, b) => creatureValue(b) - creatureValue(a) });
CMD.k4_lucius = function (P, e, t, src) { const x = ltPre('k4_lucius'); if (!x || !onBf(x.uid) || !P.gy.includes(src)) return; pull(P.gy, src); P.exile.push(src); src.exiledBy = x.uid; log(`${src.card.name} is exiled until ${x.card.name} leaves the battlefield.`); };
CMD.k4_spawn = function (P, e, t, src) { otcMakeTok(P, k4Spawn()); log(`${P.name} creates a 3/3 red Spawn creature token.`); };
CMD.k4_mutalith = function (P, e, t, src) { foes(P).forEach(F => { if (flipCoin(P)) { drawCards(P, 1); log(`${P.name} wins the flip and draws a card.`); } else { damage(F, 3, src); log(`${P.name} loses the flip: ${src.card.name} deals 3 damage to ${F.name}.`); } }); };
CMD.k4_pinkHorror = function (P, e, t, src) { for (let k = 0; k < 2; k++) otcMakeTok(P, otcTokCard('Blue Horror', 'Creature \u2014 Demon Horror', 2, 2, ['U', 'R'], 'Whenever you cast an instant or sorcery spell, this creature deals 1 damage to any target.')); log(`${P.name} creates two 2/2 Blue Horror tokens.`); };
CMD.k4_ruinousUpkeep = function (P, e, t, src) {
    const fs = foes(P); if (!fs.length) return; const F = shuffle(fs.slice())[0]; if (!F.library.length) return;
    const c = F.library.pop(); const own = c.owner; c.k4Ruin = P.i; c.k4OwnerI = own; P.exile.push(c); c.realOwner = c.realOwner ?? c.owner; c.playUntil = G.turn; c.anyMana = true; log(`${P.name} exiles ${c.card.name} from ${F.name}'s library; ${P.name} may play it this turn.`);
};
CMD.k4_tzaangor = function (P, e, t, src) { P.k4CopyNext = G.turn; };
{
    const fr = fire;
    fire = function (ev, ctx) {
        const r = fr.apply(this, arguments);
        try {
            if (G && !G.over && ev === 'cast' && ctx && ctx.P && ctx.o && ctx.P.k4CopyNext === G.turn && /\b(Instant|Sorcery)\b/.test(ctx.o.card.type)) { ctx.P.k4CopyNext = 0; const it = [...G.stack].reverse().find(i => i.o === ctx.o && i.kind !== 'trigger'); if (it) (G.cbQ = G.cbQ || []).push({ P: ctx.P, item: it, spell: true }); }
        } catch (er) { }
        return r;
    };
}
CMD.k4_rot = function (P, e, t, src) { if (P.gy.includes(src)) { pull(P.gy, src); resetObj(src); G.players[src.realOwner ?? src.owner].hand.push(src); } otcMakeTok(P, k4Demon()); };
CMD.k4_noise = function (P, e, t, src) { const n = P.castTurn === G.turn ? (P.castN || 0) : 0; if (!n) return; if (t && t.o && onBf(t.o.uid)) damage(t.o, n, src); else if (t && t.p) damage(t.p, n, src); log(`${src.card.name} deals ${n} damage.`); };
{
    const fa = confirmAttack, em = endMyTurn, fo = forcedAttack;
    const needs = X => !!G && !G.combatFired && X && !X.out && G.active === X.i && X.bf.some(canAttackWith) && permsBy('k4Seeker', s => !!Rx(s).k4Seeker && !lostAbilities(s) && s.owner !== X.i).length > 0 && !X.bf.some(o => canAttackWith(o) && fo(o));
    confirmAttack = function () { try { const X = G.players[seatNow()]; if (G.mode && G.mode.type === 'attack' && (!G.mode.sel || !G.mode.sel.size) && needs(X) && !X.isAI) { toast('Seeker of Slaanesh: you must attack with at least one creature if able.'); return; } } catch (er) { } return fa.apply(this, arguments); };
    endMyTurn = function () { try { const X = G.players[seatNow()]; if (needs(X) && !X.isAI && !G.extraCombat && ['main1', 'main'].includes(G.phase)) { toast('Seeker of Slaanesh: you must attack with at least one creature if able.'); return; } } catch (er) { } return em.apply(this, arguments); };
    forcedAttack = function (o) {
        if (fo.apply(this, arguments)) return true;
        try { if (G && o && o.card && ctrl(o) && ctrl(o).isAI && needs(ctrl(o)) && !ctrl(o).bf.some(x => fo(x))) { const pick = ctrl(o).bf.filter(canAttackWith).sort((a, b) => creatureValue(a) - creatureValue(b))[0]; return pick === o; } } catch (er) { }
        return false;
    };
}
Object.assign(CMD_SCORE, { k4_past: P => P.gy.filter(c => /\b(Instant|Sorcery)\b/.test(c.card.type)).length >= 2 ? 5 : 0, k4_bile: () => 4, k4_mandate: P => P.bf.filter(isCreature).length ? 4 : 0, k4_galaxy: () => 5, k4_blood: P => P.hand.length <= 2 ? 8 : 2, k4_mutation: () => 6 });
// ===== Tyranid Swarm =====
const k4Gargoyle = () => otcTokCard('Tyranid Gargoyle', 'Creature \u2014 Tyranid Gargoyle', 1, 1, ['U'], 'Flying');
const k4Warrior3 = () => otcTokCard('Tyranid Warrior', 'Creature \u2014 Tyranid Warrior', 3, 3, ['G'], 'Trample');
const k4HasCtr = o => !!o && (o.counters > 0 || Object.values(o.ctr || {}).some(v => v > 0));
COUNT_EXTRA.push([/^k4Swarmlord$/, () => o => 2 * (((G.players[o.owner].cmdCastN || [])[o.cmdSlot || 0]) || 0)]);
TRIG_FN.k4_myCounterDies = (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && isCreature(ctx.o) && !!ctx.o.k4Had;
TRIG_FN.k4_myCreatureDies = (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && isCreature(ctx.o);
TRIG_FN.k4_infectedDies = (o, ctx) => !!ctx.o && isCreature(ctx.o) && (ctx.o.k4Inf || 0) > 0;
TRIG_FN.k4_tyranidHit = (o, ctx) => !!ctx.src && ctx.src.owner === o.owner && (ctx.src === o || hasType(ctx.src, 'Tyranid')) && (ctx.hit || []).some(H => H.i !== o.owner);
TRIG_FN.k4_myCreatureEnteredEnd = (o, ctx) => G.active === o.owner && !!(G.k4Entered && G.k4Entered[G.turn + ':' + o.owner]);
TRIG_FN.k4_locusMe = (o, ctx) => (ctx.list || []).some(a => attackAimedAt(a, o.owner));
TRIG_FN.k4_locusOpp = (o, ctx) => (ctx.list || []).some(a => { const d = cbDefenderOf(a); return d && d.i !== o.owner && d.i !== a.owner; });
{
    const fr = fire;
    fire = function (ev, ctx) {
        if (G && ev === 'enters' && ctx && ctx.o && isCreature(ctx.o)) { (G.k4Entered = G.k4Entered || {})[G.turn + ':' + ctx.o.owner] = true; }
        if (G && ev === 'attacks' && ctx && ctx.list) ctx.list.filter(a => a.k4MustAtk === G.turn && a.k4MustOpp !== undefined && a.atkTo !== undefined && a.atkTo !== a.k4MustOpp && a.k4MustOpp !== a.owner).forEach(a => { a.atkTo = a.k4MustOpp; });
        const r = fr.apply(this, arguments);
        try {
            if (G && !G.over && ev === 'cast' && ctx && ctx.P && ctx.o && Rx(ctx.o).kind === 'creature' && ctx.P.k4CreTurn !== G.turn) ctx.P.k4CreTurn = G.turn;
            if (G && !G.over && ev === 'cast' && ctx && ctx.P && ctx.o && ctx.P.k4MagusN > 0 && ctx.P.k4MagusTurn === G.turn && Rx(ctx.o).cost && Rx(ctx.o).cost.x) { ctx.P.k4MagusN--; const it = [...G.stack].reverse().find(i => i.o === ctx.o && i.kind !== 'trigger'); if (it) (G.cbQ = G.cbQ || []).push({ P: ctx.P, item: it, spell: true }); }
        } catch (er) { }
        return r;
    };
}
function k4MagusReady(P) { return !!P && P.k4MagusN > 0 && P.k4MagusTurn === G.turn; }
function k4MagusTake(P) { if (!k4MagusReady(P)) return false; P.k4MagusN--; return true; }
{
    const ts = tapSource;
    tapSource = function (P, o) {
        if (G && o && o.card && P) {
            if (o.k4NexosTick && o.k4NexosTick === G.k4Tick) { o.k4NexosMode = true; o.k4NexosTick = 0; try { return ts.apply(this, arguments); } finally { o.k4NexosMode = false; } }
            const r = ts.apply(this, arguments);
            if (Rx(o).k4Magus) { P.k4MagusN = (P.k4MagusTurn === G.turn ? (P.k4MagusN || 0) : 0) + 1; P.k4MagusTurn = G.turn; }
            const gg = allPerms().filter(a => a.attachedTo === o.uid && Rx(a).k4Overgrowth && !lostAbilities(a)).length;
            if (gg) { P.pool = (P.pool || []).concat(Array(2 * gg).fill('G')); log(`${P.name} adds an additional {G}{G} (Overgrowth).`); }
            return r;
        }
        return ts.apply(this, arguments);
    };
    const mo = manaOf;
    manaOf = function (o) {
        if (G && o && o.k4NexosMode) return { colors: ['C', 'C'], n: 2, fixed: true, onlyType: 'XCOST' };
        if (G && o && o.card && /\bLand\b/.test(o.card.type) && permsBy('k4Toxicrene', x => !!Rx(x).k4Toxicrene && !lostAbilities(x)).length) return { colors: ['W', 'U', 'B', 'R', 'G'], n: 1 };
        return mo.apply(this, arguments);
    };
    const ao = actsOf;
    let nexAct = null;
    actsOf = function (o) {
        let out = ao.apply(this, arguments);
        if (!G || !o || !o.card) return out;
        if (/\bLand\b/.test(o.card.type) && permsBy('k4Toxicrene', x => !!Rx(x).k4Toxicrene && !lostAbilities(x)).length) out = out.filter(a => a.effects && a.effects.every(e => e.t === 'addMana') && false);
        if (/\bBasic\b/.test(o.card.type) && /\bLand\b/.test(o.card.type) && permsBy('k4Nexos', x => !!Rx(x).k4Nexos && !lostAbilities(x) && x.owner === o.owner).length) {
            if (!nexAct) { nexAct = rulesFor({ name: 'Nexos', type: 'Land', cost: '', text: '{T}: Draw a card.', id: 'k4-nexos-act', cmc: 0 }).acts[0]; nexAct = { ...nexAct, effects: [{ t: 'addMana', mana: ['C', 'C'], onlyType: 'XCOST' }], text: '{T}: Add {C}{C}. Spend this mana only on costs that contain {X}.' }; }
            return [...out, nexAct];
        }
        return out;
    };
    const pp = planPayment;
    planPayment = function (P, cost, extra = 0, exclude = null, opts = {}) {
        const r = pp.apply(this, arguments);
        if (!G || !P || opts.virt || opts.poolOnly || !opts.forType || !/XCOST/.test(opts.forType)) return r;
        if (!permsBy('k4Nexos', x => !!Rx(x).k4Nexos && !lostAbilities(x) && x.owner === P.i).length) return r;
        P.bf.forEach(l => { l.k4NexosTick = 0; });
        if (r) return r;
        const need = c => (cost[c] || 0) > 0;
        const lands = P.bf.filter(l => /\bBasic\b/.test(l.card.type) && /\bLand\b/.test(l.card.type) && !l.tapped && l !== exclude).sort((a, b) => ((manaOf(a) || { colors: [] }).colors.some(need) ? 1 : 0) - ((manaOf(b) || { colors: [] }).colors.some(need) ? 1 : 0));
        for (let k = 1; k <= Math.min(lands.length, 10); k++) {
            const T = lands.slice(0, k); T.forEach(l => { l.tapped = true; });
            let plan = null; try { plan = pp.call(this, P, cost, extra, exclude, { ...opts, virt: Array(2 * k).fill('C') }); } finally { T.forEach(l => { l.tapped = false; }); }
            if (plan) { const real = plan.filter(x => !x.virtual); G.k4Tick = (G.k4Tick || 0) + 1; T.forEach(l => { l.k4NexosTick = G.k4Tick; }); return real.concat(T.filter(l => !real.includes(l))); }
        }
        return r;
    };
}
CMD.k4_deathsPresence = function (P, e, t, src) { const x = ltPre('k4_deathsPresence'); const n = (G.ctxObj && G.ctxObj.k4LastPow) || 0; if (x && onBf(x.uid) && n > 0) { const got = putCounters(x, n, P); log(`${x.card.name} gets ${got} +1/+1 counters.`); } };
ncPre('k4_deathsPresence', P => P.bf.filter(isCreature), s => `${s.card.name}: put counters on target creature you control`, { rank: ncMyBest });
ncPre('k4_infect', (P, src) => { const d = cbDefenderOf(src) || foes(P)[0]; return allPerms().filter(x => isCreature(x) && x.owner === d.i); }, s => `${s.card.name}: put an infection counter on target creature defending player controls`, { rank: (a, b) => creatureValue(b) - creatureValue(a) });
CMD.k4_infect = function (P, e, t, src) { const x = ltPre('k4_infect'); if (x && onBf(x.uid)) { addNamedCounter(x, 'infection', 1); log(`${x.card.name} gets an infection counter.`); } };
CMD.k4_infectCopy = function (P, e, t, src) { const d = G.ctxObj; if (!d) return; const tok = tokenCopyOf(P, ttMakeCard(d.card, { type: ttTypeLine(d.card.type, [], ['Tyranid']) })); log(`${P.name} creates a token copy of ${d.card.name}, a Tyranid.`); };
// The Red Terror: one counter for each red source that deals damage in one event
{
    const dm = damage;
    damage = function (target, n, src) {
        const r = dm.apply(this, arguments);
        try {
            if (G && n > 0 && src && src.card && (src.card.colors || []).includes('R') && target && (target.card || target.life !== undefined)) {
                const key = src.uid + ':' + (G.k4Seq || 0);
                permsBy('k4RedTerror', x => !!Rx(x).k4RedTerror && !lostAbilities(x) && x.owner === (src.owner !== undefined ? src.owner : -1)).forEach(t => { const k = key + ':' + t.uid; G.k4Red = G.k4Red || {}; if (!G.k4Red[k]) { G.k4Red[k] = true; (G.trigQ = G.trigQ || []).push({ P: G.players[t.owner], o: t, effects: [{ t: 'counters', n: 1, target: 'self' }] }); } });
            }
        } catch (er) { }
        return r;
    };
    const rt = resolveTop; resolveTop = function () { if (G) G.k4Seq = (G.k4Seq || 0) + 1; return rt.apply(this, arguments); };
    const cd = combatDamage; combatDamage = function () { if (G) G.k4Seq = (G.k4Seq || 0) + 1; return cd.apply(this, arguments); };
}
// Broodlord: distribute X counters among any number of other target creatures you control
PRE_CMD.k4_broodlord = async (P, src) => { const pool = P.bf.filter(x => isCreature(x) && x !== src); const X = Number(src.xVal) || Number(src.card.xv) || 0; const n = X || (await askNumber(P, `${src.card.name}: how many counters (X)?`, 0, 40, 0, { card: src.card })) || 0; const out = []; let left = n; for (const c of pool) { if (left <= 0) break; const k = pool.length === 1 ? left : await askNumber(P, `${src.card.name}: counters on ${c.card.name} (${left} left)`, 0, left, 0, { card: c.card }); if (k > 0) { out.push([c, k]); left -= k; } } return out; };
AI_PRE.k4_broodlord = (P, src) => { const X = Number(src.xVal) || 0; const best = P.bf.filter(x => isCreature(x) && x !== src).sort((a, b) => creatureValue(b) - creatureValue(a)); return best.length && X ? [[best[0], X]] : []; };
CMD.k4_broodlord = function (P, e, t, src) { (ltPre('k4_broodlord') || []).forEach(([c, k]) => { if (onBf(c.uid) && k > 0) { const got = putCounters(c, k, P); log(`${c.card.name} gets ${got} +1/+1 counters.`); } }); };
// Haruspex: remove X counters, add X mana of one color
{
    const ac = activate;
    activate = async function (P, o, a, presetTarget, presetX) {
        if (a && a.k4RemX) {
            const mx = Math.max(0, o.counters || 0); let x = mx; if (k4Human(P) && mx > 0) { x = await askNumber(P, `${o.card.name}: remove how many +1/+1 counters?`, 0, mx, mx, { card: o.card, ok: 'Activate' }); if (x === null) return false; }
            if (!x) return false;
            o.counters -= x; permVer++; return ac.call(this, P, o, { ...a, k4RemX: false, effects: [{ t: 'addMana', anyN: true, n: x }] }, presetTarget, presetX);
        }
        return ac.apply(this, arguments);
    };
    const ca = canActivate; canActivate = function (P, o, a) { if (a && a.k4RemX && !(o.counters > 0)) return false; return ca.apply(this, arguments); };
}
// Hierophant Bio-Titan: remove counters from creatures as an additional cost, {2} less for each
{
    const cs = castSpell;
    castSpell = async function (P, o) {
        if (G && o && o.card && Rx(o).k4Titan && P.hand.includes(o) && !o.k4RemDone) {
            const total = P.bf.filter(isCreature).reduce((s, c) => s + Math.max(0, c.counters), 0); o.k4Rem = 0;
            if (total > 0) { let mn = 0; for (; mn <= total; mn++) { o.k4Rem = mn; if (canPay(P, o)) break; } if (mn > total) o.k4Rem = 0;
                if (k4Human(P)) { const x = await askNumber(P, `${o.card.name}: remove how many +1/+1 counters from your creatures (costs {2} less each)?`, Math.min(mn, total), total, Math.min(mn, total), { card: o.card }); if (x === null) { o.k4Rem = 0; return false; } o.k4Rem = x; } else o.k4Rem = Math.min(mn, total) <= total && mn <= total ? mn : 0; }
            o.k4RemPay = o.k4Rem;
        }
        try { return await cs.apply(this, arguments); } finally { if (o) { o.k4Rem = 0; } }
    };
    const co = costOf;
    costOf = function (P, o) { const c = co.apply(this, arguments); if (G && o && o.card && Rx(o).k4Titan && c && typeof c.generic === 'number') { const n = o.k4Rem !== undefined ? o.k4Rem : 0; if (n) return { ...c, generic: Math.max(0, c.generic - 2 * n) }; } return c; };
    const pa = payAddCost;
    payAddCost = async function (P, o) {
        if (o && o.k4RemPay) { let n = o.k4RemPay; o.k4RemPay = 0; while (n > 0) { const pool = P.bf.filter(c => isCreature(c) && c.counters > 0); if (!pool.length) break; const c = k4Human(P) && pool.length > 1 ? await pickCard(P, pool, `${o.card.name}: remove a +1/+1 counter from which creature? (${n} left)`, { required: true }) : pool.sort((a, b) => creatureValue(a) - creatureValue(b))[0]; c.counters--; n--; log(`${P.name} removes a +1/+1 counter from ${c.card.name}.`); } }
        return pa.apply(this, arguments);
    };
}
CMD.k4_lictor = function (P, e, t, src) { if (!(G.k4Entered && foes(P).some(F => G.k4Entered[G.turn + ':' + F.i]))) return; otcMakeTok(P, k4Warrior3()); log(`${P.name} creates a 3/3 green Tyranid Warrior creature token with trample.`); };
CMD.k4_tervigon = function (P, e, t, src) { const n = (G.ctxRaw && G.ctxRaw.n) || (G.p1Raw && G.p1Raw.n) || 0; for (let k = 0; k < n; k++) otcMakeTok(P, otcTokCard('Tyranid', 'Creature \u2014 Tyranid', 1, 1, ['G'], '')); log(`${P.name} creates ${n} 1/1 green Tyranid creature tokens.`); };
CMD.k4_tyrantGuard = function (P, e, t, src) { P.bf.filter(x => isCreature(x) && k4HasCtr(x)).forEach(x => { ['hexproof', 'indestructible'].forEach(k => { if (!x.tkw.includes(k)) x.tkw.push(k); }); }); log('Creatures with counters gain hexproof and indestructible until end of turn.'); };
PRE_CMD.k4_tyrannic1 = async (P, src) => { const pool = P.hand.filter(c => k4Creat(c)); if (!pool.length) return null; return await pickCard(P, pool, `${src.card.name}: you may put a creature card from your hand onto the battlefield`, { optional: true }); };
AI_PRE.k4_tyrannic1 = (P, src) => P.hand.filter(k4Creat).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] || null;
CMD.k4_tyrannic1 = function (P, e, t, src) { const c = ltPre('k4_tyrannic1'); if (!c || !P.hand.includes(c)) return; pull(P.hand, c); putOntoBattlefield(P, c, false); if (Rx(c).cost && Rx(c).cost.x) { const n = P.bf.filter(x => /\bLand\b/.test(x.card.type)).length; const got = putCounters(c, n, P); log(`${c.card.name} enters with ${got} +1/+1 counters.`); } };
ncPre('k4_tyrannicDouble', P => P.bf.filter(isCreature), s => `${s.card.name}: double the counters on target creature you control`, { rank: (a, b) => (b.counters || 0) - (a.counters || 0) });
CMD.k4_tyrannicDouble = function (P, e, t, src) { const x = ltPre('k4_tyrannicDouble'); if (!x || !onBf(x.uid)) return; if (x.counters > 0) putCounters(x, x.counters, P); Object.keys(x.ctr || {}).forEach(k => { if (x.ctr[k] > 0 && k !== 'loyalty') x.ctr[k] *= 2; }); log(`${x.card.name}'s counters are doubled.`); };
CMD.k4_gargoyle = function (P, e, t, src) { otcMakeTok(P, k4Gargoyle()); log(`${P.name} creates a 1/1 blue Tyranid Gargoyle creature token with flying.`); };
PRE_CMD.k4_ravener = async (P, src) => { const pool = allPerms().filter(isCreature); const c = await pickCard(P, pool, `${src.card.name}: choose target creature`, { required: true }); const fs = foes(P); const X = fs.length > 1 ? await pickPlayer(P, fs, `${src.card.name}: choose target opponent`) : fs[0]; return { c, X }; };
AI_PRE.k4_ravener = (P, src) => ({ c: foes(P).flatMap(F => F.bf.filter(isCreature)).sort((a, b) => creatureValue(a) - creatureValue(b))[0] || null, X: foes(P).sort((a, b) => b.life - a.life)[0] });
CMD.k4_ravener = function (P, e, t, src) { const v = ltPre('k4_ravener') || {}; if (!v.c || !onBf(v.c.uid) || !v.X) return; v.c.mustAttackTurn = G.turn; v.c.k4MustAtk = G.turn; v.c.k4MustOpp = v.X.i; log(`${v.c.card.name} attacks ${v.X.name} this turn if able.`); };
{
    const co = costOf;
    costOf = function (P, o) { const c = co.apply(this, arguments); if (G && o && o.card && c && typeof c.generic === 'number' && Rx(o).kind === 'creature' && P.k4CreTurn !== G.turn) { const n = permsBy('k4ShadowWarp', x => !!Rx(x).k4ShadowWarp && !lostAbilities(x) && x.owner === P.i).length; if (n) return { ...c, generic: Math.max(0, c.generic - 2 * n) }; } return c; };
}
CMD.k4_locusMe = function (P, e, t, src) { (G.attackers || []).map(onBf).filter(a => a && attackAimedAt(a, src.owner)).forEach(a => { a.tp -= 1; }); log('Creatures attacking you get -1/-0 until end of turn.'); };
CMD.k4_locusOpp = function (P, e, t, src) { (G.attackers || []).map(onBf).filter(a => a && (() => { const d = cbDefenderOf(a); return d && d.i !== src.owner && d.i !== a.owner; })()).forEach(a => { a.tq += 1; }); log('Creatures attacking your opponents get +0/+1 until end of turn.'); };
ncPre('k4_acolyte', P => allPerms().filter(x => /\bArtifact\b/.test(x.card.type)), s => `${s.card.name}: destroy up to one target artifact`, { optional: true, rank: (a, b) => permValue(b) - permValue(a) });
CMD.k4_acolyte = function (P, e, t, src) { const x = ltPre('k4_acolyte'); if (!x || !onBf(x.uid)) return; const X = G.players[x.owner]; destroy(x, src.card.name); if (!onBf(x.uid)) drawCards(X, 1); };
CMD.k4_invasion = function (P, e, t, src) { const n = foes(P).length; for (let k = 0; k < n; k++) otcMakeTok(P, k4Warrior3()); log(`${P.name} creates ${n} 3/3 green Tyranid Warrior creature tokens with trample.`); };
ncPre('k4_trygon', (P, src) => (G.attackers || []).map(onBf).filter(x => x && x !== src && x.owner === P.i || (x && x !== src)), s => `${s.card.name}: up to one other target attacking creature`, { optional: true, rank: ncMyBest });
CMD.k4_trygon = function (P, e, t, src) { putCounters(src, 1, P); const x = ltPre('k4_trygon'); if (x && onBf(x.uid)) { putCounters(x, 1, P); x.k4Unblock = G.turn; log(`${x.card.name} can't be blocked this turn.`); } };
ncPre('k4_truck', (P, src) => (G.attackers || []).map(onBf).filter(x => x && x !== src), s => `${s.card.name}: another target attacking creature`, { rank: ncMyBest });
CMD.k4_truck = function (P, e, t, src) { const x = ltPre('k4_truck'); if (x && onBf(x.uid)) { const got = putCounters(x, 2, P); log(`${x.card.name} gets ${got} +1/+1 counters.`); } };
{ const cb = canBlock; canBlock = function (b, atk) { if (G && atk && atk.k4Unblock === G.turn) return false; return cb.apply(this, arguments); }; }
Object.assign(CMD_SCORE, { k4_invasion: () => 6, k4_tyrantGuard: () => 0 });
