// Spellslinger Duels - Doctor Who Commander deck Paradox Power (WHO), 2026-12-26. CMD ids start with who_. Rules pack: rules/who3.js. Test: tests/suites/who3.js.
// Rx views for Dan Lewis (artifacts that are Equipment), see the whoView hook in Rx (06-engine.js)
function whoView(o, r) {
    if (!o._whoR || o._whoR.base !== r) o._whoR = { base: r, r: { ...r, isEquipment: true, equip: parseCost('{1}'), equipText: '{1}', equipOnly: undefined, buff: r.buff || { p: 1, q: 0, kw: [] } } };
    return o._whoR.r;
}
const whoMine = (P, flag) => P.bf.some(x => Rx(x)[flag] && !lostAbilities(x));
const whoDemoGrant = (P, o) => !!o && P.bf.some(x => Rx(x).whoTwelfth && !lostAbilities(x)) && whoNotHand(o) && whoNotHandCount(P) === 0;
TRIG_FN.who_selfDealsDamage = (o, ctx) => ctx.src === o;
TRIG_FN.who_selfDmgCreature = (o, ctx) => ctx.src === o && !!ctx.o && isCreature(ctx.o);
TRIG_FN.who_myCopy = (o, ctx) => !!ctx.P && ctx.P.i === o.owner;
TRIG_FN.who_sacClueFood = (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && /\b(Clue|Food)\b/.test(ctx.o.card.type);
TRIG_FN.who_vastraKill = (o, ctx) => !!ctx.o && ctx.o.whoDmgBy === o.uid && ctx.o.whoDmgTurn === G.turn;
TRIG_FN.who_aloneDies = (o, ctx) => {
    const c = ctx.o; if (!c || c === o) return false;
    const atkAlone = !!G.attackers && G.attackers.length === 1 && G.attackers[0] === c.uid;
    const blockers = Object.values(G.blocks || {}).flat();
    const blkAlone = blockers.length === 1 && blockers[0] === c.uid;
    if (!atkAlone && !blkAlone) return false;
    (o.whoDiedQ = o.whoDiedQ || []).push(c); return true;
};
{
    const pm = permMatches;
    permMatches = function (o, f, P) {
        if (f === 'whoNoncommander') return isCreature(o) && !o.isCommander;
        if (f === 'whoArtifactOrLand') return /\b(Artifact|Land)\b/.test(o.card.type);
        return pm.apply(this, arguments);
    };
    // Becoming the Pilot: can't be blocked unless it's attacking its owner or a permanent its owner controls; Fish: can't be blocked by Humans
    const cb = canBlock;
    canBlock = function (b, a) {
        if (a && b && G) {
            if (whoOn('whoPilot') && allPerms().some(x => x.attachedTo === a.uid && Rx(x).whoPilot && !lostAbilities(x))) { const ownerI = a.realOwner !== undefined ? a.realOwner : a.owner; const D = atkDef(a); if (!D || D.i !== ownerI) return false; }
            if (whoOn('whoFishLord') && hasType(a, 'Fish') && hasType(b, 'Human') && G.players[a.owner].bf.some(x => Rx(x).whoFishLord && !lostAbilities(x))) return false;
        }
        return cb.apply(this, arguments);
    };
    const bp = basePT;
    basePT = function (o, which) { if (G && G.whoFlatline && G.whoFlatline.turn === G.turn && o && o.owner !== G.whoFlatline.by && /\bCreature\b/.test(o.card.type)) return which === 'p' ? 0 : 1; return bp.apply(this, arguments); };
    // Nardole: one mana for each counter on it
    const mo = manaOf;
    manaOf = function (o) { const m = mo.apply(this, arguments); if (m && m.whoPerCounter) { const n = Math.max(0, ...[o.counters || 0, ...Object.values(o.ctr || {})]) + 0; return { ...m, n: Math.max(0, (o.counters || 0) + Object.values(o.ctr || {}).reduce((a, b) => a + b, 0)) }; } return m; };
    // Haste for Fish
    const sb = staticBuffs;
    staticBuffs = function (o) { const b = sb.apply(this, arguments); if (!G || !o || !o.card) return b; if (whoOn('whoFishLord') && hasType(o, 'Fish') && isCreature(o) && G.players[o.owner].bf.some(x => Rx(x).whoFishLord && !lostAbilities(x)) && b.kw && !b.kw.includes('haste')) b.kw.push('haste'); return b; };
}
// ---- Thirteenth Doctor, Yasmin Khan ----
CMD.who_untapCounters = function (P, e, t, src) { P.bf.filter(x => isCreature(x) && (x.counters > 0 || Object.values(x.ctr || {}).some(v => v > 0) || x.counters < 0) && x.tapped).forEach(x => { x.tapped = false; }); log(`${P.name} untaps each creature they control with a counter on it.`); };
CMD.who_yasmin = function (P, e, t, src) {
    const c = P.library.pop(); if (!c) return;
    c.whoYasUntil = (G.active === P.i && G.phase !== 'end') ? G.turn : mkUntilNext(P); c.playUntil = c.whoYasUntil; P.exile.push(c); log(`${P.name} ${you(P) ? 'exile' : 'exiles'} ${c.card.name} (they may play it until their next end step).`);
};
{
    const el = extraLandZones;
    extraLandZones = function (P) { const out = el.apply(this, arguments); P.exile.forEach(c => { if (c.whoYasUntil !== undefined && c.whoYasUntil >= G.turn && Rx(c).kind === 'land' && !out.includes(c)) out.push(c); }); return out; };
}
// ---- Danny Pink: one or more counters put on a creature for the first time each turn: draw a card ----
{
    const f0 = fire;
    fire = function (ev, ctx) {
        if (G && ev === 'ncPut' && ctx && ctx.o && isCreature(ctx.o) && ctx.o.whoDannyTurn !== G.turn) {
            const P = G.players[ctx.o.owner], dn = P && P.bf.find(x => Rx(x).whoDanny && !lostAbilities(x));
            if (dn) { ctx.o.whoDannyTurn = G.turn; (G.trigQ = G.trigQ || []).push({ P, o: ctx.o, effects: [{ t: 'draw', n: 1 }] }); }
        }
        // Bill Potts: an instant or sorcery or an ability that targets only Bill is copied (once each turn)
        if (G && ctx && ctx.P && (ev === 'cast' || ev === 'activated')) {
            const P = ctx.P, bill = P.bf.find(x => Rx(x).whoBill && !lostAbilities(x) && x.whoBillTurn !== G.turn);
            if (bill) {
                let it = null;
                if (ev === 'cast' && ctx.o && ['instant', 'sorcery'].includes(Rx(ctx.o).kind)) it = G.stack.slice().reverse().find(x => x.kind === 'spell' && x.o === ctx.o);
                if (ev === 'activated' && ctx.o) it = G.stack.slice().reverse().find(x => x.kind !== 'spell' && x.ability && x.o === ctx.o && x.P === P);
                if (it && it.target && it.target.o === bill && !(it.multi && Object.keys(it.multi).length > 1)) { bill.whoBillTurn = G.turn; (G.trigQ = G.trigQ || []).push({ P, o: bill, effects: [cmd('who_billCopy')], whoItem: it }); }
            }
        }
        return f0.apply(this, arguments);
    };
}
CMD.who_billCopy = async function (P, e, t, src) {
    const it = G.stack.slice().reverse().find(x => x.kind !== undefined && x.P === P && x.target && x.target.o === src && x !== G.stack[G.stack.length - 1]) || G.stack.slice().reverse().find(x => x.target && x.target.o === src);
    if (!it) return;
    if (it.kind === 'spell') await copySpellItem(P, it, { retarget: true });
    else { const cp = { ...it, id: stackSeq++, copy: true, name: `Copy of ${it.name}` }; G.stack.push(cp); log(`${P.name} ${you(P) ? 'copy' : 'copies'} ${it.name}.`); }
};
// ---- Osgood ----
CMD.who_osgood = function (P, e, t, src) { const base = src.front && src.card === src.front ? src.front : src.card; tokenCopyOf(P, { ...base, type: String(base.type || '').replace(/\bLegendary\s+/, '') }); };
// ---- Flatline, Impending Flux, The Flux ----
CMD.who_flatline = function (P, e, t, src) { G.whoFlatline = { turn: G.turn, by: P.i }; permVer++; log(`Creatures ${P.name}'s opponents control have base power and toughness 0/1 until end of turn.`); };
CMD.who_impendingFlux = function (P, e, t, src) {
    const x = 1 + whoNotHandCount(P); log(`${src.card.name}: X is ${x}.`);
    foes(P).forEach(F => { damage(F, x, src); F.bf.filter(isCreature).forEach(c => damage(c, x, src)); });
};
CMD.who_fluxMana = function (P) { P.pool = (P.pool || []).concat(Array(6).fill('R')); log(`${P.name} adds {R}{R}{R}{R}{R}{R}.`); };
// ---- Dan Lewis: noncreature, non-Equipment artifacts are Equipment with equip {1} ----
{
    const sa = sba;
    sba = function () {
        try {
            if (G && !G.over && (whoOn('whoDan') || G.whoDanOn)) { G.whoDanOn = whoOn('whoDan'); allPerms().forEach(o => {
                const want = !!o.card && /\bArtifact\b/.test(o.card.type) && !/\bCreature\b/.test(o.card.type) && !/\bEquipment\b/.test(o.card.type) && G.players[o.owner].bf.some(x => Rx(x).whoDan && !lostAbilities(x));
                if (want && !o.whoView) { o.whoView = 'dan'; permVer++; } else if (!want && o.whoView === 'dan') { delete o.whoView; permVer++; }
            }); }
        } catch (er) { }
        return sa.apply(this, arguments);
    };
}
// ---- Return the Past (flashback for instants and sorceries during your turn), Fugitive Doctor's flashback {2}{R}{G} ----
{
    const sa = sba;
    sba = function () {
        try {
            if (G && !G.over && (whoOn('whoReturnPast') || G.whoFlashOn)) G.players.forEach(P => {
                const rp = G.active === P.i && P.bf.some(x => Rx(x).whoReturnPast && !lostAbilities(x));
                P.gy.forEach(c => {
                    const R = Rx(c); if (!R || !(R.kind === 'instant' || R.kind === 'sorcery')) return;
                    const fug = c.whoFlashUntil === G.turn;
                    if ((rp || fug) && (!R.flashback || R.whoFlashGranted)) { R.flashback = fug ? parseCost('{2}{R}{G}') : { ...R.cost }; R.whoFlashGranted = true; }
                    else if (!rp && !fug && R.whoFlashGranted) { delete R.flashback; delete R.whoFlashGranted; }
                });
            });
        } catch (er) { }
        return sa.apply(this, arguments);
    };
}
// ---- Counters: Sisterhood of Karn, Memory Worm, Tyrannosaurus, Food ----
CMD.who_doubleCounters = function (P, e, t, src) { if (onBf(src.uid) && src.counters > 0) putCounters(src, src.counters, P); };
CMD.who_food = function (P, e, t, src) { makeArtifactToken(P, 'food'); };
PRE_CMD.who_tyranno = async (P, src) => { const pool = [...G.players.filter(X => !X.out).map(X => ({ p: X })), ...allPerms().filter(isCreature).map(o => ({ o }))]; const opts = pool.map(x => x.p ? x.p.name : x.o.card.name); const i = await askMode(P, `${src.card.name}: 3 damage to any target`, opts, { card: src.card }); return pool[i]; };
AI_PRE.who_tyranno = (P, src) => { const c = foes(P).flatMap(F => F.bf.filter(x => isCreature(x) && tou(x) <= 3)).sort((a, b) => creatureValue(b) - creatureValue(a))[0]; return c ? { o: c } : { p: foes(P).sort((a, b) => a.life - b.life)[0] }; };
CMD.who_tyranno = function (P, e, t, src) { const x = ltPre('who_tyranno'); if (x) { const tg = x.p || x.o; if (x.p || onBf(x.o.uid)) damage(tg, 3, src); } if (onBf(src.uid)) putCounters(src, 1, P); };
CMD.who_tyrannoDies = function (P, e, t, src) { const n = Math.max(0, src.lkiPow !== undefined ? src.lkiPow : pow(src)); foes(P).forEach(F => damage(F, n, src)); };
CMD.who_memoryWorm = async function (P, e, t, src) {
    const fs = foes(P); const X = whoHuman(P) && fs.length > 1 ? fs[await askMode(P, `${src.card.name}: 2 damage to target player`, fs.map(f => f.name))] : fs.slice().sort((a, b) => a.life - b.life)[0];
    if (X) { damage(X, 2, src); if (X.hand.length) { await voteDiscard(X, src.card.name); } drawCards(X, 1); }
    if (onBf(src.uid)) putCounters(src, 1, P);
};
// ---- The Foretold Soldier ----
CMD.who_foretoldSoldier = function (P, e, t, src) {
    if (!onBf(src.uid)) return; leaveBattlefield(src, 'exile'); const X = G.players[src.realOwner !== undefined ? src.realOwner : src.owner];
    if (X.exile.includes(src)) { src.foretoldTurn = G.turn; src.playUntil = 1e9; src.owner = X.i; log(`${src.card.name} is exiled face down and becomes foretold.`); }
};
// ---- Fugitive of the Judoon ----
CMD.who_judoon1 = function (P, e, t, src) {
    const h = otcMakeTok(P, otcTokCard('Human', 'Creature \u2014 Human', 1, 1, ['W'], 'Ward {2}')); otcMakeTok(P, otcTokCard('Alien Rhino', 'Creature \u2014 Alien Rhino', 4, 4, ['W'], ''));
};
CMD.who_judoon3 = async function (P, e, t, src) {
    const hs = P.bf.filter(x => isCreature(x) && hasType(x, 'Human')), as = P.bf.filter(x => /\bArtifact\b/.test(x.card.type));
    if (!hs.length || !as.length) return;
    const docs = P.library.filter(c => /\bDoctor\b/.test(c.card.type));
    let h, a;
    if (whoHuman(P)) { if (!(await askYes(P, `${src.card.name}: exile a Human and an artifact you control to search for a Doctor?`, { card: src.card }))) return; h = await pickCard(P, hs, `${src.card.name}: exile a Human you control`, { required: true }) || hs[0]; a = await pickCard(P, as.filter(x => x !== h), `${src.card.name}: exile an artifact you control`, { required: true }) || as.find(x => x !== h); }
    else { if (!docs.length) return; h = hs.slice().sort((x, y) => creatureValue(x) - creatureValue(y))[0]; a = as.filter(x => x !== h).sort((x, y) => permValue(x) - permValue(y))[0]; }
    if (!h || !a) return;
    leaveBattlefield(h, 'exile'); leaveBattlefield(a, 'exile');
    const pool = P.library.filter(c => /\bDoctor\b/.test(c.card.type));
    const d = pool.length ? (whoHuman(P) ? await pickCard(P, pool, `${src.card.name}: search for a Doctor card`, {}) : pool.sort((x, y) => (y.card.cmc || 0) - (x.card.cmc || 0))[0]) : null;
    if (d) { pull(P.library, d); putOntoBattlefield(P, d); }
    shuffle(P.library); log(`${P.name} ${you(P) ? 'search' : 'searches'} their library${d ? ` and puts ${d.card.name} onto the battlefield` : ''}.`);
};
// ---- River Song: draw from the bottom; counters and damage when an opponent scries, surveils or searches ----
{
    const dc = drawCards;
    drawCards = function (P, n, quiet) {
        if (!G || !P || P.out || G.phase === 'setup' || !P.bf.some(x => Rx(x).whoBottomDraw && !lostAbilities(x))) return dc.apply(this, arguments);
        P.library.reverse(); try { return dc.apply(this, arguments); } finally { P.library.reverse(); }
    };
    const ace = applyChoiceEffect;
    applyChoiceEffect = async function (P, e, src, t) { if (G && e && ['tutor', 'fetchLand', 'cultivate'].includes(e.t)) fire('whoSearch', { P }); return ace.apply(this, arguments); };
    const f0 = fire;
    fire = function (ev, ctx) {
        if (G && ctx && ctx.P && (ev === 'scry' || ev === 'surveiled' || ev === 'whoSearch')) {
            G.players.forEach(O => { if (O === ctx.P || O.out) return; O.bf.filter(x => Rx(x).whoRiverSong && !lostAbilities(x)).forEach(rs => { (G.trigQ = G.trigQ || []).push({ P: O, o: rs, effects: [cmd('who_riverSong', { who: ctx.P.i })] }); }); });
        }
        if (G && ev === 'dealsDamage' && ctx && ctx.src && ctx.o && ctx.src.uid !== undefined && isCreature(ctx.o)) { ctx.o.whoDmgBy = ctx.src.uid; ctx.o.whoDmgTurn = G.turn; }
        return f0.apply(this, arguments);
    };
}
CMD.who_riverSong = function (P, e, t, src) { if (!onBf(src.uid)) return; const X = G.players[e.who]; putCounters(src, 1, P); if (X && !X.out) damage(X, Math.max(0, pow(src)), src); };
// ---- Madame Vastra, Jenny Flint, Strax ----
CMD.who_vastra = function (P, e, t, src) { makeArtifactToken(P, 'clue'); makeArtifactToken(P, 'food'); };
PRE_CMD.who_jenny = async (P, src) => { const pool = P.bf.filter(x => isCreature(x) && x !== src); return pool.length ? await pickCard(P, pool, `${src.card.name}: another target creature you control`, { required: true }) : null; };
AI_PRE.who_jenny = (P, src) => P.bf.filter(x => isCreature(x) && x !== src).sort((a, b) => creatureValue(b) - creatureValue(a))[0] || null;
CMD.who_jenny = function (P, e, t, src) { const x = ltPre('who_jenny'); if (x && onBf(x.uid)) putCounters(x, 1, P); };
CMD.who_strax = async function (P, e, t, src) {
    const ps = G.players.filter(X => !X.out); const X = ps[Math.floor(grand() * ps.length)]; log(`${src.card.name}: ${X.name} is chosen at random.`);
    const pool = X.bf.filter(x => isCreature(x) && x !== src); if (!pool.length || !onBf(src.uid)) return;
    const c = whoHuman(P) ? await pickCard(P, pool, `${src.card.name} fights another target creature ${X.name} controls`, { required: true }) || pool[0] : pool.slice().sort((a, b) => (tou(a) <= pow(src) ? 1 : 0) - (tou(b) <= pow(src) ? 1 : 0) || creatureValue(b) - creatureValue(a))[0];
    await applyEffect(P, { t: 'fight', self: true }, { o: c }, src);
};
// ---- The Fugitive Doctor ----
CMD.who_fugitive = async function (P, e, t, src) {
    const clues = P.bf.filter(x => /\bClue\b/.test(x.card.type)); if (!clues.length) return;
    const pool = gsT(P.gy).filter(c => ['instant', 'sorcery'].includes(Rx(c).kind));
    if (whoHuman(P)) { if (!(await askYes(P, `${src.card.name}: sacrifice a Clue?`, { card: src.card }))) return; }
    else if (!pool.length) return;
    const cl = clues[0]; fire('sacrificed', { o: cl }); dieOrLeave(cl, 'gy');
    const tg = whoHuman(P) ? await pickCard(P, pool, `${src.card.name}: target instant or sorcery card in your graveyard`, { required: true }) || pool[0] : pool.slice().sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
    if (tg) { tg.whoFlashUntil = G.turn; G.whoFlashOn = true; sba(); log(`${tg.card.name} gains flashback {2}{R}{G} until end of turn.`); }
};
// ---- Me, the Immortal ----
CMD.who_meImmortal = async function (P, e, t, src) {
    if (!onBf(src.uid)) return;
    const kinds = ['+1/+1', 'first strike', 'vigilance', 'menace']; let k = kinds[0];
    if (whoHuman(P)) k = kinds[await askMode(P, `${src.card.name}: choose a counter`, kinds, { card: src.card })];
    else { const w = foes(P).some(F => F.bf.some(isCreature)); k = has(src, 'menace') ? (has(src, 'first strike') ? '+1/+1' : 'first strike') : (w ? 'menace' : '+1/+1'); }
    ecAddKind(src, k, 1, P); log(`${src.card.name} gets a ${k} counter.`);
};
{
    const lb = leaveBattlefield;
    leaveBattlefield = function (o, zone) { if (G && o && onBf(o.uid) && Rx(o).whoKeepCounters && !lostAbilities(o) && ['gy', 'exile', 'command'].includes(zone)) o.whoKeep = { counters: o.counters, ctr: { ...(o.ctr || {}) } }; else if (o && zone === 'hand') delete o.whoKeep; return lb.apply(this, arguments); };
    const f0 = fire;
    fire = function (ev, ctx) {
        if (G && ev === 'enters' && ctx && ctx.o && ctx.o.whoKeep) { const k = ctx.o.whoKeep; delete ctx.o.whoKeep; ctx.o.counters = (ctx.o.counters || 0) + k.counters; Object.keys(k.ctr).forEach(n => { ctx.o.ctr[n] = (ctx.o.ctr[n] || 0) + k.ctr[n]; }); permVer++; }
        return f0.apply(this, arguments);
    };
}
// keyword counters
if (typeof KW_COUNTERS !== 'undefined') { ['first strike', 'vigilance', 'menace'].forEach(k => { if (Array.isArray(KW_COUNTERS) ? !KW_COUNTERS.includes(k) : !(k in KW_COUNTERS)) { if (Array.isArray(KW_COUNTERS)) KW_COUNTERS.push(k); else KW_COUNTERS[k] = true; } }); }
// ---- Frost Fair Lure Fish ----
CMD.who_lureFish = function (P, e, t, src) { for (let k = 0; k < 2; k++) otcMakeTok(P, otcTokCard('Fish', 'Creature \u2014 Fish', 1, 1, ['U'], '')); for (let k = 0; k < 2; k++) { const tr = makeArtifactToken(P, 'treasure'); if (tr) tr.tapped = true; } };
// ---- Lunar Hatchling: escape with an extra "exile a land you control" ----
{
    const cao = castAsOk;
    castAsOk = function (P, o, mode) { if (mode === 'escape' && o && Rx(o).escape && Rx(o).escape.whoLand && !P.bf.some(x => /\bLand\b/.test(x.card.type))) return false; return cao.apply(this, arguments); };
    const cs = castSpell;
    castSpell = async function (P, o) {
        if (o && o.castAs === 'escape' && Rx(o).escape && Rx(o).escape.whoLand) {
            const lands = P.bf.filter(x => /\bLand\b/.test(x.card.type)); if (!lands.length) return false;
            const ld = whoHuman(P) ? await pickCard(P, lands, `${o.card.name}: exile a land you control`, { required: true }) || lands[0] : lands.slice().sort((a, b) => permValue(a) - permValue(b))[0];
            leaveBattlefield(ld, 'exile'); log(`${P.name} ${you(P) ? 'exile' : 'exiles'} ${ld.card.name} (escape).`);
        }
        return cs.apply(this, arguments);
    };
}
// ---- Heaven Sent ----
CMD.who_heavenSent = function (P, e, t, src) {
    foes(P).forEach(F => damage(F, 1, src));
    if (foes(P).some(F => F.life <= 0)) { drawCards(P, 7); return; }
    if (onBf(src.uid)) { leaveBattlefield(src, 'exile'); if (P.exile.includes(src)) { src.playUntil = G.turn; src.whoRecast = G.turn; log(`${src.card.name} is exiled; ${P.name} may cast it this turn.`); } }
};
// ---- Last Night Together ----
PRE_CMD.who_lastNight = async (P, src) => whoPickMany(P, allPerms().filter(isCreature), 2, `${src.card.name}: choose two target creatures`);
AI_PRE.who_lastNight = (P, src) => P.bf.filter(isCreature).sort((a, b) => creatureValue(b) - creatureValue(a)).slice(0, 2);
CMD.who_lastNight = function (P, e, t, src) {
    const ch = (ltPre('who_lastNight') || []).filter(x => onBf(x.uid)).slice(0, 2); if (!ch.length) return;
    ch.forEach(x => { x.tapped = false; putCounters(x, 2, P); ['vigilance', 'indestructible', 'haste'].forEach(k => { if (!x.tkw.includes(k)) x.tkw.push(k); }); });
    G.extraCombat = (G.extraCombat || 0) + 1; (G.whoOnlyQ = G.whoOnlyQ || []).push(ch.map(x => x.uid)); log(`${ch.map(x => x.card.name).join(' and ')} untap and get two +1/+1 counters; there is an additional combat phase for them alone.`);
};
{
    const sec = startExtraCombat;
    startExtraCombat = async function () { G.whoOnly = (G.whoOnlyQ && G.whoOnlyQ.length) ? G.whoOnlyQ.shift() : null; try { return await sec.apply(this, arguments); } finally { if (!G.extraCombatOn) G.whoOnly = null; } };
    const caw = canAttackWith;
    canAttackWith = function (o) { if (G && G.whoOnly && G.extraCombatOn && !G.whoOnly.includes(o.uid)) return false; return caw.apply(this, arguments); };
}
// ---- River Song's Diary ----
{
    const mv = moveSpellCard;
    moveSpellCard = function (o, zone) {
        if (G && zone === 'gy' && o && !o.token && ['instant', 'sorcery'].includes(Rx(o).kind) && o.castFromHand === G.turn && !o.ceases) {
            const d = allPerms().find(x => Rx(x).whoDiary && !lostAbilities(x));
            if (d) { o.exiledBy = d.uid; log(`${o.card.name} is exiled with ${d.card.name} instead of going to a graveyard.`); return mv.call(this, o, 'exile'); }
        }
        return mv.apply(this, arguments);
    };
}
CMD.who_diaryUpkeep = async function (P, e, t, src) {
    const pool = G.players.flatMap(X => X.exile.filter(c => c.exiledBy === src.uid)); if (pool.length < 4) return;
    const c = pool[Math.floor(grand() * pool.length)]; const X = G.players.find(Y => Y.exile.includes(c));
    if (whoHuman(P) && !(await askYes(P, `${src.card.name}: cast ${c.card.name} without paying its mana cost?`, { card: c.card }))) return;
    await castFreeNow(P, c, X.exile);
};
// ---- Confession Dial ----
PRE_CMD.who_confessionDial = async (P, src) => { const pool = gsT(P.gy).filter(c => /\bLegendary\b/.test(c.card.type) && /\bCreature\b/.test(c.card.type)); return pool.length ? await pickCard(P, pool, `${src.card.name}: target legendary creature card in your graveyard`, { required: true }) : null; };
AI_PRE.who_confessionDial = (P, src) => gsT(P.gy).filter(c => /\bLegendary\b/.test(c.card.type) && /\bCreature\b/.test(c.card.type)).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] || null;
CMD.who_confessionDial = function (P, e, t, src) { const c = ltPre('who_confessionDial'); if (c && gsT(P.gy).includes(c)) { c.whoEscapeUntil = G.turn; G.whoEscOn = true; log(`${c.card.name} gains escape until end of turn (its mana cost plus exile three other cards).`); } };
{
    const sa = sba;
    sba = function () {
        try { if (G && !G.over && G.whoEscOn) G.players.forEach(P => P.gy.forEach(c => { const R = Rx(c); if (!R) return; const on = c.whoEscapeUntil === G.turn && /\bCreature\b/.test(c.card.type); if (on && !R.escape) { R.escape = { cost: { ...R.cost }, n: 3 }; R.whoEscGranted = true; } else if (!on && R.whoEscGranted) { delete R.escape; delete R.whoEscGranted; } })); } catch (er) { }
        return sa.apply(this, arguments);
    };
}
// ---- Clara Oswald ----
{
    const so = sxOpeningHand;
    sxOpeningHand = async function () {
        const r = await so.apply(this, arguments);
        for (const P of G.players) for (const c of P.command.filter(x => Rx(x).whoClara)) {
            let col;
            if (whoHuman(P)) { const i = await askMode(P, `${c.card.name}: choose a color`, ['White', 'Blue', 'Black', 'Red', 'Green'], { card: c.card }); col = 'WUBRG'[i]; }
            else { const cnt = {}; [...P.library, ...P.hand].forEach(x => (x.card.colors || []).forEach(k => { cnt[k] = (cnt[k] || 0) + 1; })); col = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0] || 'W'; }
            c.card = { ...c.card, colors: [col], ci: [col] }; log(`${c.card.name} is ${col === 'W' ? 'white' : col === 'U' ? 'blue' : col === 'B' ? 'black' : col === 'R' ? 'red' : 'green'}.`);
        }
        return r;
    };
    const ce = cmdExtraTriggers;
    cmdExtraTriggers = function (ev, o, tr, ctx) {
        let k = ce.apply(this, arguments);
        if (o && hasType(o, 'Doctor')) k += G.players[o.owner].bf.filter(a => Rx(a).whoClaraTrig && !lostAbilities(a)).length;
        return k;
    };
}
// ---- Psychic Paper ----
{
    const sa = sba;
    sba = function () {
        try {
            if (G && !G.over && (whoOn('whoPaper') || G.whoPaperOn)) { G.whoPaperOn = whoOn('whoPaper'); allPerms().forEach(eq => {
                if (!Rx(eq).whoPaper) return;
                const host = eq.attachedTo != null ? onBf(eq.attachedTo) : null;
                if (eq.whoPaperHost && (!host || host.uid !== eq.whoPaperHost)) { const old = onBf(eq.whoPaperHost); if (old && old.whoPaperOrig) { old.card = old.whoPaperOrig; delete old.whoPaperOrig; permVer++; } eq.whoPaperHost = null; }
                if (host && eq.whoPaperHost !== host.uid) { eq.whoPaperHost = host.uid; host.whoPaperOrig = host.whoPaperOrig || host.card; eq.whoPaperPending = true; }
            }); }
        } catch (er) { }
        return sa.apply(this, arguments);
    };
}
async function whoPaperChoose(eq) {
    const P = G.players[eq.owner], host = onBf(eq.whoPaperHost); if (!host) return;
    let name = host.whoPaperOrig.name, type = creatureTypesOf({ card: host.whoPaperOrig })[0] || 'Human';
    if (whoHuman(P)) { name = (await askName(P, `${eq.card.name}: choose a creature card name`, {})) || name; type = (await askName(P, `${eq.card.name}: choose a creature type`, {})) || type; }
    eq.whoPaperName = name; eq.whoPaperType = type;
    const orig = host.whoPaperOrig; const legendary = /\bLegendary\b/.test(orig.type) ? 'Legendary ' : '';
    host.card = { ...orig, name, fullName: name, type: `${legendary}Creature \u2014 ${type}` }; permVer++; log(`${orig.name} is now named ${name} and is a ${type}.`);
}
{
    const sb2 = settle;
    settle = async function () { const r = await sb2.apply(this, arguments); try { for (const eq of allPerms().filter(x => x.whoPaperPending)) { eq.whoPaperPending = false; await whoPaperChoose(eq); } } catch (er) { } return r; };
}
// ---- Start the TARDIS, Surge of Brilliance, Thijarian Witness, Truth or Consequences, Bigger on the Inside ----
CMD.who_startTardis = async function (P, e, t, src) { await resolveEffects(P, [{ t: 'surveil', n: 2 }], null, src); drawCards(P, 1); log('Planeswalking only happens in a Planechase game.'); };
CMD.who_surge = function (P, e, t, src) { const n = whoNotHandCount(P); if (n) drawCards(P, n); };
CMD.who_witness = function (P, e, t, src) {
    const c = (src.whoDiedQ || []).shift(); if (!c) return; const X = G.players.find(Y => Y.gy.includes(c)); if (!X) return;
    pull(X.gy, c); X.exile.push(c); log(`${c.card.name} is exiled.`); whoInvestigate(P, 1);
};
CMD.who_truthConsequences = async function (P, e, t, src) {
    const res = await ltVote(P, src, src.card.name, ['Truth', 'Consequences'], X => (X === P ? 0 : (X.life > 12 ? 1 : 0)), true);
    if (res.counts[0]) drawCards(P, res.counts[0]);
    const fs = foes(P); if (!fs.length || !res.counts[1]) return; const F = fs[Math.floor(grand() * fs.length)]; log(`${F.name} is chosen at random.`); damage(F, 3 * res.counts[1], src);
};
{
    const ao = actsOf;
    actsOf = function (o) {
        const base = ao.apply(this, arguments);
        const h = o && o.attachedTo != null ? null : null;
        if (!o || !o.card || !G) return base;
        if (!/\b(Artifact|Land)\b/.test(o.card.type) || !allPerms().some(a => a.attachedTo === o.uid && Rx(a).whoBigger && !lostAbilities(a))) return base;
        if (!o.whoBiggerAct) { const a = parseActivated('{T}: Draw a card.', Rx(o)); a.effects = [cmd('who_bigger', { target: 'player' })]; a.text = '{T}: Target player adds two mana of any one color. The next spell they cast this turn has cascade.'; o.whoBiggerAct = a; }
        return [...base, o.whoBiggerAct];
    };
}
CMD.who_bigger = async function (P, e, t, src) {
    const X = (t && t.p) || P; const cols = ['W', 'U', 'B', 'R', 'G'];
    const c = whoHuman(P) ? cols[await askMode(P, `${src.card.name}: choose a color`, ['White', 'Blue', 'Black', 'Red', 'Green'], { card: src.card })] : (Object.entries(X.hand.reduce((m, x) => { (x.card.colors || []).forEach(k => { m[k] = (m[k] || 0) + 1; }); return m; }, {})).sort((a, b) => b[1] - a[1])[0] || ['G'])[0];
    X.pool = (X.pool || []).concat(c, c); X.whoNextCascade = G.turn; log(`${X.name} adds two ${c} mana; the next spell they cast this turn has cascade.`);
};
Object.assign(CMD_SCORE, { who_flatline: P => foes(P).some(F => F.bf.some(isCreature)) && P.bf.some(isCreature) ? 4 : 0, who_impendingFlux: P => foes(P).reduce((a, F) => a + F.bf.filter(isCreature).length, 0) >= 2 ? 6 : 2, who_surge: P => whoNotHandCount(P) >= 2 ? 6 : 0, who_startTardis: () => 4, who_truthConsequences: () => 5, who_lastNight: P => P.bf.filter(isCreature).length >= 2 ? 6 : 0 });
