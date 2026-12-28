// Spellslinger Duels - Adventures in the Forgotten Realms Commander decks (AFC), 2026-12-27. CMD ids start with af_. Rules pack: rules/afc1.js. Test: tests/suites/afc1.js.
// Uses helpers from 15zz-otc1.js (otcHuman, otcTokCard, otcMakeTok), 15zz-pip1.js (pipRoll, replaced below), 15zz-pip4.js (pipCanAttach, pipAttach), 15zz-cmm1.js (cmStackTrig).
const afHuman = P => !(P.isAI || AUTOPLAY);
const afKnightCard = () => otcTokCard('Knight', 'Token Creature \u2014 Knight', 2, 2, ['W'], 'Vigilance');
const afSac = o => { fire('sacrificed', { o }); dieOrLeave(o, 'gy'); };
const afPerm = o => !!o && onBf(o.uid);
const afFindPerm = uid => allPerms().find(x => x.uid === uid) || null;
const afMyPerms = (P, pred) => P.bf.filter(x => !lostAbilities(x) && pred(Rx(x)));
async function afScry(P, src, n) { await applyEffect(P, { t: 'scry', n }, null, src); }

// ================= Dice =================
// A roll of n dice (CR 706.2). Barbarian Class: roll one more and ignore the lowest. `opts.ignoreLow` ignores that many of the lowest (Berserker's Frenzy).
// Returns { dice: the results that count, total, sides }. Fires 'rolled' with the dice that count.
pipRoll = function (P, n, sides = 6, opts = {}) {
    const barb = P.bf.some(x => Rx(x).afBarbarian && !lostAbilities(x) && (x.level || 1) >= 1);
    const count = n + (barb ? 1 : 0);
    const all = []; for (let i = 0; i < count; i++) all.push(rand(sides) + 1);
    const ignore = (barb ? 1 : 0) + (opts.ignoreLow || 0); // how many are ignored
    const order = all.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]);
    const dropped = new Set(order.slice(0, ignore).map(x => x[1]));
    const dice = all.filter((v, i) => !dropped.has(i));
    const total = dice.reduce((a, b) => a + b, 0);
    log(`${P.name} ${you(P) ? 'roll' : 'rolls'} ${n === 1 ? 'a d' + sides : n + ' d' + sides}: ${all.join(', ')}${ignore ? ` (ignoring ${ignore})` : ''}${dice.length > 1 ? ` (total ${total})` : ''}.`);
    fire('rolled', { P, dice, total, sides, all });
    return { dice, total, sides };
};
const afRowIdx = (rows, r) => { const i = rows.findIndex(x => r >= x[0] && r <= x[1]); return i >= 0 ? i : (r < rows[0][0] ? 0 : rows.length - 1); };
// "Roll two dice and choose one result": a person picks, the computer picks the better by the card's own scorer.
async function afChooseDie(P, src, dice, score) {
    if (dice.length < 2 || dice[0] === dice[1]) return { r: dice[0], other: dice[1] !== undefined ? dice[1] : 0 };
    const [a, b] = dice;
    if (afHuman(P)) {
        const w = await pickWord(P, `${src.card.name}: choose a result (the other is used for the second part)`, [`${a} (the other is ${b})`, `${b} (the other is ${a})`]);
        return /^\d+ \(the other is (\d+)\)$/.test(w) && parseInt(w, 10) === a ? { r: a, other: b } : { r: b, other: a };
    }
    return score(a, b) >= score(b, a) ? { r: a, other: b } : { r: b, other: a };
}
// worth of killing each creature with power >= r, of mine against theirs
const afSweepValue = (P, r) => G.players.flatMap(X => X.bf.filter(isCreature)).reduce((a, c) => a + (pow(c) >= r ? (c.owner === P.i ? -1 : 1) * creatureValue(c) : 0), 0);

// ================= Dungeons =================
const AF_DUNGEONS = {
    'Lost Mine of Phandelver': { first: 'Cave Entrance', rooms: {
        'Cave Entrance': ['Goblin Lair', 'Mine Tunnels'], 'Goblin Lair': ['Storeroom', 'Dark Pool'], 'Mine Tunnels': ['Dark Pool', 'Fungi Cavern'],
        'Storeroom': ['Temple of Dumathoin'], 'Dark Pool': ['Temple of Dumathoin'], 'Fungi Cavern': ['Temple of Dumathoin'], 'Temple of Dumathoin': [] } },
    'Dungeon of the Mad Mage': { first: 'Yawning Portal', rooms: {
        'Yawning Portal': ['Dungeon Level'], 'Dungeon Level': ['Goblin Bazaar', 'Twisted Caverns'], 'Goblin Bazaar': ['Lost Level'], 'Twisted Caverns': ['Lost Level'],
        'Lost Level': ['Runestone Caverns', "Muiral's Graveyard"], 'Runestone Caverns': ['Deep Mines'], "Muiral's Graveyard": ['Deep Mines'], 'Deep Mines': ["Mad Wizard's Lair"], "Mad Wizard's Lair": [] } },
    'Tomb of Annihilation': { first: 'Trapped Entry', rooms: {
        'Trapped Entry': ['Veils of Fear', 'Oubliette'], 'Veils of Fear': ['Sandfall Cell'], 'Sandfall Cell': ['Cradle of the Death God'], 'Oubliette': ['Cradle of the Death God'], 'Cradle of the Death God': [] } }
};
const AF_ROOM_TEXT = {
    'Cave Entrance': 'Scry 1.', 'Goblin Lair': 'Create a 1/1 red Goblin creature token.', 'Mine Tunnels': 'Create a Treasure token.', 'Storeroom': 'Put a +1/+1 counter on target creature.',
    'Dark Pool': 'Each opponent loses 1 life and you gain 1 life.', 'Fungi Cavern': 'Target creature gets -4/-0 until your next turn.', 'Temple of Dumathoin': 'Draw a card.',
    'Yawning Portal': 'You gain 1 life.', 'Dungeon Level': 'Scry 1.', 'Goblin Bazaar': 'Create a Treasure token.', 'Twisted Caverns': "Target creature can't attack until your next turn.", 'Lost Level': 'Scry 2.',
    'Runestone Caverns': 'Exile the top two cards of your library. You may play them.', "Muiral's Graveyard": 'Create two 1/1 black Skeleton creature tokens.', 'Deep Mines': 'Scry 3.',
    "Mad Wizard's Lair": 'Draw three cards and reveal them. You may cast one of them without paying its mana cost.',
    'Trapped Entry': 'Each player loses 1 life.', 'Veils of Fear': 'Each player loses 2 life unless they discard a card.', 'Sandfall Cell': 'Each player loses 2 life unless they sacrifice a creature, artifact, or land of their choice.',
    'Oubliette': 'Discard a card and sacrifice a creature, an artifact, and a land.', 'Cradle of the Death God': 'Create The Atropal, a legendary 4/4 black God Horror creature token with deathtouch.'
};
// Rooms whose ability has a target: the target is chosen as the ability goes on the stack
const AF_ROOM_TARGET = { 'Storeroom': { target: 'creature' }, 'Fungi Cavern': { target: 'creature', good: false }, 'Twisted Caverns': { target: 'creature', good: false } };
const afDungeonOf = room => Object.keys(AF_DUNGEONS).find(k => AF_DUNGEONS[k].rooms[room]);
const afRoomSrc = (P, room) => makeObj({ name: room, type: 'Dungeon', text: AF_ROOM_TEXT[room], id: `af-room-${room}`, cost: '', cmc: 0, colors: [] }, P.i);
// "Venture into the dungeon" (CR 701.49): enter a dungeon of your choice, or move to the next room; the room's ability goes on the stack (once, or again for each Hama Pashar)
async function afVenture(P) {
    if (P.slDungeon && !P.slDungeon.done && typeof slVenture === 'function' && !P.afDun) { return slVenture.__af ? slVenture.__af.call(this, P) : undefined; } // already in the Undercity
    let d = P.afDun, room;
    if (!d) {
        const names = Object.keys(AF_DUNGEONS);
        const name = afHuman(P) ? await pickWord(P, 'Venture into the dungeon: choose a dungeon', names) : names[0];
        room = AF_DUNGEONS[name].first; d = P.afDun = { name, room };
        log(`${P.name} enter${you(P) ? '' : 's'} ${name}.`);
    } else {
        const nx = AF_DUNGEONS[d.name].rooms[d.room];
        room = nx.length === 1 ? nx[0] : afHuman(P) ? await pickWord(P, `${d.name}: choose the next room`, nx) : afBestRoom(P, nx);
        d.room = room;
    }
    log(`${P.name} venture${you(P) ? '' : 's'} into the dungeon: ${room}.`);
    fire('ventured', { P, room });
    const times = 1 + P.bf.filter(x => Rx(x).afHama && !lostAbilities(x)).length;
    for (let i = 0; i < times; i++) await afRoomTrigger(P, room);
    return room;
}
// The computer prefers rooms that help it
const AF_ROOM_RANK = { 'Mine Tunnels': 3, 'Goblin Lair': 2, 'Storeroom': 2, 'Dark Pool': 3, 'Fungi Cavern': 1, 'Goblin Bazaar': 3, 'Twisted Caverns': 1, 'Runestone Caverns': 3, "Muiral's Graveyard": 3, 'Veils of Fear': 1, 'Oubliette': 0 };
const afBestRoom = (P, list) => list.slice().sort((a, b) => (AF_ROOM_RANK[b] || 0) - (AF_ROOM_RANK[a] || 0))[0];
async function afRoomTrigger(P, room) {
    const src = afRoomSrc(P, room);
    const eff = [cmd('af_room', { room, ...(AF_ROOM_TARGET[room] ? { target: 'creature' } : {}) })];
    const tg = AF_ROOM_TARGET[room];
    let target = null;
    if (tg) { const spec = { t: 'pump', target: 'creature', p: 0, q: 0, good: tg.good !== false }; target = await chooseTarget(P, spec, src, false); if (!target) { log(`${room} has no legal target.`); afFinishRoom(P, room); return; } }
    cmStackTrig(P, src, eff, target, room);
    if (!AF_ROOM_TEXT[room]) return;
    log(`${room}: ${AF_ROOM_TEXT[room]}`);
}
function afFinishRoom(P, room) {
    const d = P.afDun; if (!d || d.room !== room) return;
    if (AF_DUNGEONS[d.name].rooms[room].length === 0) { // the bottom room's ability has resolved: the dungeon is completed (CR 309.6)
        P.afDun = null; P.slCompleted = (P.slCompleted || 0) + 1; log(`${P.name} complete${you(P) ? '' : 's'} ${d.name}.`);
        fire('dungeonDone', { P, name: d.name }); fire('cbDungeonDone', { P, name: d.name });
    }
}
async function afRoomEffect(P, room, t, src) {
    const mine = P.bf.filter(isCreature).sort((a, b) => creatureValue(b) - creatureValue(a));
    switch (room) {
        case 'Cave Entrance': case 'Dungeon Level': await afScry(P, src, 1); break;
        case 'Lost Level': await afScry(P, src, 2); break;
        case 'Deep Mines': await afScry(P, src, 3); break;
        case 'Goblin Lair': await applyEffect(P, { t: 'token', n: 1, p: 1, q: 1, name: 'red Goblin', kw: [] }, null, src); break;
        case 'Mine Tunnels': case 'Goblin Bazaar': await applyEffect(P, { t: 'artToken', kind: 'treasure', n: 1 }, null, src); break;
        case 'Storeroom': if (t && t.o && afPerm(t.o)) putCounters(t.o, 1, P); break;
        case 'Dark Pool': foes(P).forEach(F => { F.life -= 1; G.lastLost = 1; }); P.life += 1; log(`Each opponent loses 1 life and ${P.name} ${you(P) ? 'gain' : 'gains'} 1 life.`); break;
        case 'Fungi Cavern': if (t && t.o && afPerm(t.o)) { t.o.pt2 = { p: -4, q: 0, until: afUntilNext(P) }; log(`${t.o.card.name} gets -4/-0 until ${P.name}'s next turn.`); } break;
        case 'Temple of Dumathoin': drawCards(P, 1); break;
        case 'Yawning Portal': P.life += 1; log(`${P.name} ${you(P) ? 'gain' : 'gains'} 1 life.`); break;
        case 'Twisted Caverns': if (t && t.o && afPerm(t.o)) { t.o.afNoAtkUntil = afUntilNext(P); log(`${t.o.card.name} can't attack until ${P.name}'s next turn.`); } break;
        case 'Runestone Caverns': { for (let i = 0; i < 2 && P.library.length; i++) { const c = P.library.pop(); exilePlayFrom(P, P, c, 1e9); } break; }
        case "Muiral's Graveyard": await applyEffect(P, { t: 'token', n: 2, p: 1, q: 1, name: 'black Skeleton', kw: [] }, null, src); break;
        case "Mad Wizard's Lair": {
            const got = []; for (let i = 0; i < 3 && P.library.length; i++) { const c = P.library.pop(); P.hand.push(c); got.push(c); }
            if (got.length) log(`${P.name} ${you(P) ? 'reveal' : 'reveals'} ${got.map(c => c.card.name).join(', ')}.`);
            const ok = got.filter(c => Rx(c).kind !== 'land' && Rx(c).support !== 'none');
            if (ok.length) { const pick = afHuman(P) ? await pickCard(P, ok, "Mad Wizard's Lair: you may cast one of them without paying its mana cost", { optional: true }) : ok.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0]; if (pick) await castFreeFrom(P, pick); }
            break;
        }
        case 'Trapped Entry': G.players.filter(X => !X.out).forEach(X => { X.life -= 1; log(`${X.name} ${you(X) ? 'lose' : 'loses'} 1 life.`); }); break;
        case 'Veils of Fear': for (const X of G.players.filter(x => !x.out)) { if (X.hand.length && (afHuman(X) ? await askYes(X, `Veils of Fear: discard a card? (Otherwise you lose 2 life.)`, { yes: 'Discard', no: 'Lose 2 life' }) : X.hand.length > 1 && X.life <= 12 || (X.hand.length > 3))) { const c = afHuman(X) ? await pickCard(X, X.hand, 'Veils of Fear: discard a card', { required: true }) : X.hand.slice().sort((a, b) => aiKeepValue(X, a) - aiKeepValue(X, b))[0]; if (c) otcDiscard(X, c); } else { X.life -= 2; log(`${X.name} ${you(X) ? 'lose' : 'loses'} 2 life.`); } } break;
        case 'Sandfall Cell': for (const X of G.players.filter(x => !x.out)) { const pool = X.bf.filter(x => isCreature(x) || /\b(Artifact|Land)\b/.test(x.card.type)); let did = false; if (pool.length) { const yes = afHuman(X) ? await askYes(X, 'Sandfall Cell: sacrifice a creature, artifact, or land? (Otherwise you lose 2 life.)', { yes: 'Sacrifice', no: 'Lose 2 life' }) : X.life <= 4 || pool.some(x => x.token || /Land/.test(x.card.type) && X.bf.filter(l => /Land/.test(l.card.type)).length > 6); if (yes) { const c = afHuman(X) ? await pickCard(X, pool, 'Sandfall Cell: choose what to sacrifice', { required: true }) : pool.sort((a, b) => permValue(a) - permValue(b))[0]; if (c) { afSac(c); did = true; } } } if (!did) { X.life -= 2; log(`${X.name} ${you(X) ? 'lose' : 'loses'} 2 life.`); } } break;
        case 'Oubliette': {
            if (P.hand.length) { const c = afHuman(P) ? await pickCard(P, P.hand, 'Oubliette: discard a card', { required: true }) : P.hand.slice().sort((a, b) => aiKeepValue(P, a) - aiKeepValue(P, b))[0]; if (c) otcDiscard(P, c); }
            for (const kind of [isCreature, x => /\bArtifact\b/.test(x.card.type), x => /\bLand\b/.test(x.card.type)]) { const pool = P.bf.filter(kind); if (!pool.length) continue; const c = afHuman(P) ? await pickCard(P, pool, 'Oubliette: choose what to sacrifice', { required: true }) : pool.sort((a, b) => permValue(a) - permValue(b))[0]; if (c) afSac(c); }
            break;
        }
        case 'Cradle of the Death God': otcMakeTok(P, otcTokCard('The Atropal', 'Legendary Token Creature \u2014 God Horror', 4, 4, ['B'], 'Deathtouch')); break;
    }
}
// "until your next turn": the turn number on which P's next turn begins
const afUntilNext = P => (typeof mkUntilNext === 'function' ? mkUntilNext(P) : G.turn + G.players.filter(x => !x.out).length);
// the Undercity is also a dungeon: venturing while in a standard dungeon moves there, and the other way round
{
    const sv = slVenture;
    const wrapped = async function (P) { if (P.afDun) return afVenture(P); const r = await sv.apply(this, arguments); if (P.slDungeon && P.slDungeon.done && !P.slDungeon.afCounted) { P.slDungeon.afCounted = true; fire('dungeonDone', { P, name: 'The Undercity' }); fire('cbDungeonDone', { P, name: 'The Undercity' }); } return r; };
    wrapped.__af = sv; slVenture = wrapped;
}
// "Whenever you complete a dungeon" for cards that wait on `slCompleted` (Baldur's Gate, the Ring decks): "activate only if you've completed a dungeon"
{ const ca = canActivate; canActivate = function (P, o, a) { if (a && a.cbDungeon && !(P.slCompleted > 0)) return false; return ca.apply(this, arguments); }; }
Object.assign(CMD, {
    async af_venture(P) { await afVenture(P); },
    async af_room(P, e, t, src) { await afRoomEffect(P, e.room, t, src); afFinishRoom(P, e.room); }
});
// Midnight Pathlighter, Twisted Caverns, Immovable Rod: block and attack restrictions
{
    const cb = canBlock;
    canBlock = function (b, atk) {
        if (!cb.apply(this, arguments)) return false;
        if (G && atk && !/Legendary/.test(b.card.type) && allPerms().some(x => Rx(x).afLegendBlock && x.owner === atk.owner && !lostAbilities(x))) return false;
        if (G && b.afRodBy && afRodOn(b)) return false;
        return true;
    };
    const cw = canAttackWith;
    canAttackWith = function (P, o) { if (o && ((o.afNoAtkUntil && G.turn < o.afNoAtkUntil) || (o.afRodBy && afRodOn(o)))) return false; return cw.apply(this, arguments); };
}
const afRodOn = o => { const s = o.afRodBy ? afFindPerm(o.afRodBy) : null; return !!s && s.tapped; };
{ const la = lostAbilities; lostAbilities = function (o) { if (G && o && o.afRodBy && afRodOn(o)) return true; return la.apply(this, arguments); }; }
Object.assign(CMD, {
    af_rod(P, e, t, src) { if (!t || !t.o || !afPerm(t.o)) return; t.o.afRodBy = src.uid; log(`${t.o.card.name} loses all abilities and can't attack or block for as long as ${src.card.name} remains tapped.`); }
});
// "Whenever ~ becomes untapped" (Immovable Rod): watched after every state-based check
{
    const sb = sba;
    sba = function () {
        const r = sb.apply(this, arguments);
        try { if (G && allPerms().some(x => Rx(x).afUntapWatch)) allPerms().forEach(x => { if (!Rx(x).afUntapWatch) return; if (x.afWasTapped && !x.tapped) fire('afUntapped', { o: x }); x.afWasTapped = !!x.tapped; }); } catch (er) { /* the watch never blocks the game */ }
        return r;
    };
}
Object.assign(TRIG_FN, {
    af_selfUntaps: (o, ctx) => ctx.o === o,
    af_selfOrNontokenEnters: (o, ctx) => !!ctx.o && (ctx.o === o || (ctx.o.owner === o.owner && !ctx.o.token && isCreature(ctx.o))),
    af_sacClue: (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && /\bClue\b/.test(ctx.o.card.type),
    af_groupHit: (o, ctx) => { const src = ctx.src; if (!src || src.owner !== o.owner || !isCreature(src)) return false; const seen = o.afGrp = o.afGrp || new Set(); for (const H of ctx.hit || []) { if (H.i === o.owner || H.out) continue; const key = `${ctx.step}:${H.i}:${G.turn}`; if (!seen.has(key)) { seen.add(key); return true; } } return false; },
    af_creatureGy: (o, ctx) => !!ctx.P && ctx.P.i === o.owner && (ctx.cards || []).some(c => /\bCreature\b/.test(c.card.type)) && o.afGyTurn !== G.turn && ((o.afGyTurn = G.turn) > 0),
    af_myDungeonDone: (o, ctx) => !!ctx.P && ctx.P.i === o.owner,
    af_selfMonstrous: (o, ctx) => ctx.o === o,
    af_selfHit: (o, ctx) => ctx.src === o && (ctx.hit || []).some(H => H.i !== o.owner),
    af_selfAttacks: (o, ctx) => (ctx.list || []).includes(o),
    af_selfEnters: (o, ctx) => ctx.o === o
});

// ================= Dice cards =================
// Component Pouch: a d20 table and counters
const afNamedCtr = (o, k) => (o.ctr && o.ctr[k]) || 0;
Object.assign(CMD, {
    async af_chaosChanneler(P, e, t, src) {
        const r = pipRoll(P, 1, 20).total, i = afRowIdx(e.rows, r), n = i + 1;
        const got = []; for (let k = 0; k < n && P.library.length; k++) { const c = P.library.pop(); exilePlayFrom(P, P, c, G.turn); got.push(c); }
    },
    async af_earthCult(P, e, t, src) {
        const r = pipRoll(P, 1, 20).total, i = afRowIdx(e.rows, r);
        const doSac = async X => { const pool = X.bf.slice(); if (!pool.length) return; const c = afHuman(X) ? await pickCard(X, pool, 'Earth-Cult Elemental: choose a permanent to sacrifice', { required: true }) : pool.sort((a, b) => permValue(a) - permValue(b))[0]; if (c) afSac(c); };
        if (i === 0) { for (const X of G.players.filter(x => !x.out)) await doSac(X); }
        else { for (const X of foes(P)) { await doSac(X); if (i === 2) await doSac(X); } }
    },
    af_pouchRoll(P, e, t, src) { const r = pipRoll(P, 1, 20).total, i = afRowIdx(e.rows, r); addNamedCounter(src, 'component', i + 1); log(`${src.card.name} gets ${i + 1} component counter${i ? 's' : ''}.`); },
    async af_portent(P, e, t, src) {
        const x = src.xVal || 0, r = pipRoll(P, 1, 20).total + P.hand.length, i = afRowIdx(e.rows, r);
        if (i === 1) await afScry(P, src, x);
        drawCards(P, x);
    },
    async af_song(P, e, t, src) {
        const picks = (G.curMulti && G.curMulti.cmd && G.curMulti.cmd.af_song) || [];
        const here = picks.filter(c => gsT(P.gy).includes(c));
        if (picks.length && !here.length) { log(`${src.card.name} has no legal target and doesn't resolve.`); return; } // 608.2b
        const mv = here.reduce((a, c) => a + (c.card.cmc || 0), 0), r = pipRoll(P, 1, 20).total + mv, i = afRowIdx(e.rows, r);
        here.forEach(c => { pull(P.gy, c); P.hand.push(c); }); if (here.length) log(`${P.name} return${you(P) ? '' : 's'} ${here.map(c => c.card.name).join(', ')} to ${you(P) ? 'your' : 'their'} hand.`);
        if (i === 1 && mv > 0) { P.life += mv; log(`${P.name} ${you(P) ? 'gain' : 'gains'} ${mv} life.`); }
    },
    async af_danse(P, e, t, src) {
        const gone = [];
        let mine = null;
        for (const X of G.players.filter(x => !x.out)) { const pool = X.bf.filter(x => isCreature(x) && !x.token); if (!pool.length) continue; const c = afHuman(X) ? await pickCard(X, pool, 'Danse Macabre: choose a nontoken creature to sacrifice', { required: true }) : pool.sort((a, b) => creatureValue(a) - creatureValue(b))[0]; if (c) { const tt = Math.max(0, tou(c)); afSac(c); gone.push(c); if (X === P) mine = tt; } }
        const r = pipRoll(P, 1, 20).total + (mine || 0), i = afRowIdx(e.rows, r);
        const inGy = () => gone.filter(c => G.players.some(X => X.gy.includes(c)));
        for (let k = 0; k < (i === 0 ? 1 : 2); k++) { const pool = inGy(); if (!pool.length) break; const c = i === 1 && !pool.length ? null : (afHuman(P) ? await pickCard(P, pool, 'Danse Macabre: return a creature card to the battlefield', { required: i === 0 }) : pool.sort((a, b) => creatureValue(b) - creatureValue(a))[0]); if (!c) break; const H = G.players.find(X => X.gy.includes(c)); reanimateFrom(P, H, c); gone.splice(gone.indexOf(c), 1); }
    },
    async af_revivify(P, e, t, src) {
        const here = P.gy.filter(c => /\bCreature\b/.test(c.card.type) && sxFromBfThisTurn(c));
        const r = pipRoll(P, 1, 20).total + here.length, i = afRowIdx(e.rows, r);
        here.forEach(c => { if (!P.gy.includes(c)) return; if (i === 0) { pull(P.gy, c); P.hand.push(c); } else reanimateFrom(P, P, c); });
        if (here.length) log(`${P.name} return${you(P) ? '' : 's'} ${here.length} creature card${here.length > 1 ? 's' : ''} ${i === 0 ? 'to hand' : 'to the battlefield'}.`);
    },
    async af_valiant(P, e, t, src) {
        const dice = pipRoll(P, 2, 6).dice;
        const { r, other } = await afChooseDie(P, src, dice, (a, b) => afSweepValue(P, a) + 3 * b);
        G.players.flatMap(X => X.bf.filter(isCreature)).filter(c => pow(c) >= r).forEach(c => destroy(c, src.card.name));
        if (other > 0) await applyEffect(P, { t: 'token', n: other, p: 2, q: 2, name: 'white Knight', kw: ['vigilance'] }, null, src);
    },
    async af_arcane(P, e, t, src) {
        const dice = pipRoll(P, 2, 8).dice;
        const { r, other } = await afChooseDie(P, src, dice, (a, b) => 2 * a + b);
        drawCards(P, r);
        const ok = P.hand.filter(c => /\b(Instant|Sorcery)\b/.test(c.card.type) && (c.card.cmc || 0) <= other && Rx(c).support !== 'none');
        if (ok.length) { const c = afHuman(P) ? await pickCard(P, ok, `Arcane Endeavor: you may cast an instant or sorcery with mana value ${other} or less without paying its mana cost`, { optional: true }) : ok.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0]; if (c) await castFreeFrom(P, c); }
    },
    async af_graveEndeavor(P, e, t, src) {
        const dice = pipRoll(P, 2, 10).dice;
        const { r, other } = await afChooseDie(P, src, dice, (a, b) => 2 * a + b);
        const pool = P.gy.filter(c => /\bCreature\b/.test(c.card.type));
        if (pool.length) { const c = afHuman(P) ? await pickCard(P, pool, 'Grave Endeavor: return a creature card from your graveyard', { required: true }) : pool.sort((a, b) => creatureValue(b) - creatureValue(a))[0]; if (c) { reanimateFrom(P, P, c); if (r > 0) putCounters(c, r, P); } }
        foes(P).forEach(F => { F.life -= other; G.lastLost = other; }); P.life += other; log(`Each opponent loses ${other} life and ${P.name} ${you(P) ? 'gain' : 'gains'} ${other} life.`);
    },
    async af_reckless(P, e, t, src) {
        const dice = pipRoll(P, 2, 12).dice;
        const { r, other } = await afChooseDie(P, src, dice, (a, b) => G.players.flatMap(X => X.bf.filter(isCreature)).reduce((s, c) => s + (c.owner === P.i ? -1 : 1) * (a >= tou(c) - (c.dmg || 0) ? creatureValue(c) : 0), 0) + b);
        G.players.flatMap(X => X.bf.filter(isCreature)).forEach(c => damage(c, r, src));
        if (other > 0) await applyEffect(P, { t: 'artToken', kind: 'treasure', n: other }, null, src);
    },
    async af_wildEndeavor(P, e, t, src) {
        const dice = pipRoll(P, 2, 4).dice;
        const { r, other } = await afChooseDie(P, src, dice, (a, b) => 3 * a + b);
        if (r > 0) await applyEffect(P, { t: 'token', n: r, p: 3, q: 3, name: 'green Beast', kw: [] }, null, src);
        const basics = () => P.library.filter(c => /\bBasic\b/.test(c.card.type) && /\bLand\b/.test(c.card.type));
        for (let k = 0; k < other && basics().length; k++) { const pool = basics(); const c = afHuman(P) ? await pickCard(P, pool, `Wild Endeavor: choose a basic land card (${k + 1} of ${other})`, { required: true }) : pool.sort((a, b) => 0)[0]; if (!c) break; pull(P.library, c); putOntoBattlefield(P, c, true); }
        shuffleLib(P);
    },
    async af_bagOfTricks(P, e, t, src) {
        const r = pipRoll(P, 1, 8).total; const rest = []; let hit = null;
        while (P.library.length) { const c = P.library.pop(); if (/\bCreature\b/.test(c.card.type) && (c.card.cmc || 0) === r) { hit = c; break; } rest.push(c); }
        if (hit) { resetObj(hit); putOntoBattlefield(P, hit, false); log(`${hit.card.name} is put onto the battlefield.`); }
        shuffle(rest).forEach(c => P.library.unshift(c));
    },
    async af_purse(P, e, t, src) {
        const r = pipRoll(P, 1, 4).total; await applyEffect(P, { t: 'artToken', kind: 'treasure', n: r }, null, src);
        const living = G.players.filter(x => !x.out), n = living.length; if (n < 2) return;
        const right = G.players[(P.i - 1 + G.players.length) % G.players.length]; let R2 = right; for (let k = 1; k < G.players.length && R2.out; k++) R2 = G.players[(P.i - 1 - k + G.players.length * 2) % G.players.length];
        if (R2 && !R2.out && R2 !== P && afPerm(src)) giveControl(src, R2);
    },
    async af_underdark(P, e, t, src) {
        const x = pipRoll(P, 1, 10).total; const T = t && t.o; if (!T || !afPerm(T)) return;
        const H = G.players[T.realOwner ?? T.owner]; leaveBattlefield(T, 'library'); resetObj(T); const lib = H.library; const idx = Math.max(0, lib.length - x); lib.splice(idx, 0, T); log(`${T.card.name} is put into its owner's library beneath the top ${x} cards.`);
    },
    async af_clayGolem(P, e, t, src) { const x = src.afRoll || 0; if (!x) return; await applyEffect(P, { t: 'monstrosity', n: x }, null, src); },
    async af_ebonyFly(P, e, t, src) {
        const x = pipRoll(P, 1, 6).total;
        if (!afPerm(src)) return;
        if (afHuman(P) && !(await askYes(P, `${src.card.name}: become a ${x}/${x} Insect artifact creature with flying until end of turn?`, { card: src.card, yes: 'Yes', no: 'No' }))) return;
        ttAnimate(src, x, x, ['Insect'], ['flying']); permVer++;
        log(`${src.card.name} becomes a ${x}/${x} Insect artifact creature with flying until end of turn.`);
    },
    af_swordHours(P, e, t, src) {
        const host = afFindPerm(src.attachedTo); const dmg = (G.ctxRaw && G.ctxRaw.n) || 0; if (!host) return;
        const r = pipRoll(P, 1, 12).total;
        if ((r > dmg || r === 12) && host.counters > 0) { putCounters(host, host.counters, P); log(`${host.card.name}'s +1/+1 counters are doubled.`); }
    },
    async af_bagDevouring(P, e, t, src) {
        const x = pipRoll(P, 1, 10).total; const pool = P.exile.concat(...G.players.map(X => X.exile)).filter(c => c.afBagBy === src.uid);
        const list = [...new Set(pool)]; const take = afHuman(P) ? [] : list.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0)).slice(0, x);
        if (afHuman(P)) { const left = list.slice(); for (let k = 0; k < x && left.length; k++) { const c = await pickCard(P, left, `Bag of Devouring: return up to ${x} exiled cards to their owners' hands (${k + 1} of ${x})`, { optional: true }); if (!c) break; take.push(c); left.splice(left.indexOf(c), 1); } }
        take.forEach(c => { const H = G.players.find(X => X.exile.includes(c)); if (H) pull(H.exile, c); G.players[c.owner].hand.push(c); delete c.afBagBy; log(`${c.card.name} returns to its owner's hand.`); });
    },
    async af_puzzleWard(P) { const x = pipRoll(P, 1, 4).total; await applyEffect(P, { t: 'scry', n: x }, null, P.bf[0] || null); },
    af_vrondiss(P, e, t, src) { if (!afPerm(src)) return; damage(src, 1, src); },
    af_barbarianPump(P, e, t) { const T = t && t.o; if (!T || !afPerm(T)) return; T.pt2 = T.pt2 && G.turn < T.pt2.until ? { p: T.pt2.p + 2, q: T.pt2.q, until: G.turn + 1 } : { p: 2, q: 0, until: G.turn + 1 }; T.tkw = [...(T.tkw || []), 'menace']; T.afMenaceTurn = G.turn; log(`${T.card.name} gets +2/+0 and menace until end of turn.`); },
    af_highDraw(P, e, t, src) { const n = src.afHigh || 0; src.afHigh = 0; if (n > 0) drawCards(P, n); }
});
// Clay Golem: "{6}, Roll a d8" is part of the cost
{
    const ac = activate;
    activate = async function (P, o, a) { if (a && a.cost && a.cost.afRollD8 && canActivate(P, o, a)) o.afRoll = pipRoll(P, 1, 8).total; return ac.apply(this, arguments); };
}
Object.assign(TRIG_FN, {
    af_myRoll: (o, ctx) => !!ctx.P && ctx.P.i === o.owner,
    af_highRoll: (o, ctx) => { if (!ctx.P || ctx.P.i !== o.owner) return false; const n = (ctx.dice || []).filter(d => d === ctx.sides).length; if (!n) return false; o.afHigh = n; return true; }
});

// ================= Equipment, Auras and statics =================
const afHost = o => afFindPerm(o.attachedTo);
Object.assign(TRIG_FN, {
    af_equippedCombat: (o, ctx) => !!ctx.src && ctx.src.uid === o.attachedTo && !!G.inCombatDamage && ctx.n > 0,
    af_equippedAtk: (o, ctx) => (ctx.list || []).some(x => x.uid === o.attachedTo),
    af_equippedBlk: (o, ctx) => (ctx.list || []).some(x => x.uid === o.attachedTo),
    af_equippedHit: (o, ctx) => !!ctx.src && ctx.src.uid === o.attachedTo && (ctx.hit || []).some(H => H.i !== o.owner || true) && ctx.n > 0,
    af_equippedHurt: (o, ctx) => !!ctx.o && ctx.o.uid === o.attachedTo && ctx.n > 0,
    af_feySteed: (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && ctx.by !== o.owner && (isCreature(ctx.o) || isPlaneswalker(ctx.o)),
    af_curatorCycle: (o, ctx) => !!ctx.P && ctx.P.i === o.owner && ctx.o !== o,
    af_curatorDiscard: (o, ctx) => !!ctx.P && ctx.P.i === o.owner && ctx.o !== o,
    af_bigDamage: (o, ctx) => !!ctx.src && ctx.src.owner === o.owner && ctx.n >= 5 && !!ctx.P && ctx.P.i !== undefined,
    af_deathTyrant: (o, ctx) => { const x = ctx.o; if (!x) return false; if (x.owner === o.owner && (G.attackers || []).includes(x.uid)) return true; return x.owner !== o.owner && Object.values(G.blocks || {}).some(l => (l || []).includes(x.uid)); },
    af_oppCreatureGy: (o, ctx) => !!ctx.P && ctx.P.i !== o.owner && (ctx.cards || []).some(c => /\bCreature\b/.test(c.card.type)),
    af_hexCast: (o, ctx) => !!ctx.P && o.hostPlayer !== undefined && ctx.P.i === o.hostPlayer && !!ctx.o && Rx(ctx.o).kind !== 'creature' && Rx(ctx.o).kind !== 'land',
    af_bagSac: (o, ctx) => !!ctx.o && ctx.o !== o && ctx.o.owner === o.owner && !ctx.o.token && (isCreature(ctx.o) || /\bArtifact\b/.test(ctx.o.card.type)),
    af_nihiloorAtk: (o, ctx) => { const mine = (ctx.list || []).filter(x => x.owner === o.owner && x.realOwner !== undefined && x.realOwner !== o.owner); if (!mine.length) return false; o.afNQ = (o.afNQ || []).concat(mine.map(x => x.realOwner)); return true; },
    af_karaAtk: (o, ctx) => { const mine = (ctx.list || []).filter(x => x.owner === o.owner); if (!mine.length) return false; const ds = G.players.filter(d => !d.out && d.i !== o.owner && mine.some(x => attackAimedAt(x, d.i))).map(d => d.i); if (!ds.length) return false; o.afKQ = (o.afKQ || []).concat(ds); return true; },
    af_karaOpp: (o, ctx) => { const who = new Set((ctx.list || []).map(x => x.owner).filter(i => i !== o.owner)); const out = []; (ctx.list || []).forEach(x => { if (x.owner === o.owner) return; G.players.forEach(d => { if (!d.out && d.i !== o.owner && d.i !== x.owner && attackAimedAt(x, d.i) && !out.some(q => q[0] === x.owner && q[1] === d.i)) out.push([x.owner, d.i]); }); }); if (!out.length) return false; o.afK2Q = (o.afK2Q || []).concat(out); return true; }
});
{ // Fiendlash and friends read "only: af:never" for target player or planeswalker
    const pm = permMatches;
    permMatches = function (o, f, P) {
        if (typeof f === 'string' && f.startsWith('af:')) {
            if (f === 'af:any') return true;
            if (f === 'af:never') return false;
            if (f === 'af:acp') return isCreature(o) || /\bArtifact\b/.test(o.card.type) || isPlaneswalker(o);
            if (f === 'af:combatant') return isCreature(o) && ((G.attackers || []).includes(o.uid) || Object.values(G.blocks || {}).some(l => (l || []).includes(o.uid)));
            const m = f.match(/^af:powle:(\d+):(\d+)$/); if (m) return isCreature(o) && pow(o) <= +m[1] && o.owner === +m[2];
        }
        return pm.apply(this, arguments);
    };
}
Object.assign(CMD, {
    async af_holyAvenger(P, e, t, src) {
        const host = afHost(src); if (!host) return;
        const ok = P.hand.filter(c => pipIsAura(c) && pipCanAttach(c, host, P));
        if (!ok.length) return;
        const c = afHuman(P) ? await pickCard(P, ok, `${src.card.name}: you may put an Aura card from your hand onto the battlefield attached to ${host.card.name}`, { optional: true }) : ok.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
        if (!c) return; pull(P.hand, c); putOntoBattlefield(P, c, false); pipAttach(c, host); fire('enters', { o: c });
    },
    af_robe(P, e, t, src) { const host = afHost(src); if (host) phaseOut(host); },
    async af_wandDeath(P, e, t, src) {
        const host = afHost(src); const list = P.bf.filter(x => isCreature(x) && (x === host || hasType(x, 'Zombie')));
        for (const x of list) await applyEffect(P, { t: 'pump', p: 0, q: 0, kw: ['deathtouch'] }, { o: x }, src);
    },
    async af_wandZombies(P, e, t, src) { const n = (G.ctxRaw && G.ctxRaw.n) || 0; if (n > 0) await applyEffect(P, { t: 'token', n, p: 2, q: 2, name: 'black Zombie', kw: [] }, null, src); },
    async af_fiendlash(P, e, t, src) { const host = afHost(src); if (!host || !t) return; if (!afHuman(P) && t.p === P) t = foes(P).filter(F => !F.out).sort((a, b) => a.life - b.life).map(F => ({ p: F }))[0] || t; await applyEffect(P, { t: 'dmg', n: Math.max(0, pow(host)), target: 'any' }, t, host); },
    async af_gryffBack(P, e, t, src) { const T = t && t.o; if (!T || !afPerm(T) || !isCreature(T)) return; if (!P.gy.includes(src)) return; pull(P.gy, src); putOntoBattlefield(P, src, false); pipAttach(src, T); fire('enters', { o: src }); },
    af_colossus(P, e, t, src) { if (!afPerm(src)) return; const x = Math.max(0, pow(src)); src.tp += x; src.tq += x; log(`${src.card.name} gets +${x}/+${x} until end of turn.`); },
    af_base77(P, e, t, src) { const T = t && t.o; if (T && afPerm(T)) { T.afBase = { p: 7, q: 7, turn: G.turn }; log(`${T.card.name} has base power and toughness 7/7 until end of turn.`); } },
    af_base11(P, e, t, src) { const T = t && t.o; if (T && afPerm(T)) { T.afBase = { p: 1, q: 1, turn: G.turn }; log(`${T.card.name} has base power and toughness 1/1 until end of turn.`); } },
    async af_deadMansChest(P, e, t, src) {
        const raw = G.ctxRaw || {}, X = G.players[raw.o ? (raw.o.realOwner ?? raw.o.owner) : P.i], n = raw.lki && raw.lki.pow !== undefined ? raw.lki.pow : (raw.o ? Math.max(0, pow(raw.o)) : 0);
        for (let i = 0; i < n && X.library.length; i++) { const c = X.library.pop(); otcStealExile(P, X, c, true); }
    },
    af_feyDraw(P) { drawCards(P, 1); },
    async af_lorcan(P, e, t, src) {
        const cards = ((G.ctxRaw && G.ctxRaw.cards) || []).filter(c => /\bCreature\b/.test(c.card.type));
        const H = G.ctxRaw && G.ctxRaw.P;
        for (const c of cards) {
            if (!H || !H.gy.includes(c)) continue; const mv = c.card.cmc || 0;
            if (P.life < mv) continue;
            const yes = afHuman(P) ? await askYes(P, `${src.card.name}: pay ${mv} life to put ${c.card.name} onto the battlefield under your control?`, { card: c.card, yes: `Pay ${mv} life`, no: 'No' }) : (mv > 0 ? P.life - mv > 10 && mv >= 1 : true);
            if (!yes) continue;
            P.life -= mv; log(`${P.name} pay${you(P) ? '' : 's'} ${mv} life.`);
            reanimateFrom(P, H, c); c.addedTypes = (c.addedTypes || []).concat('Warlock');
        }
    },
    async af_fiend(P, e, t, src) {
        const raw = G.ctxRaw || {}, H = (raw.hit || []).find(h => h.i !== P.i && !h.out); if (!H || !H.hand.length) return;
        const c = !afHuman(H) ? H.hand.slice().sort((a, b) => aiKeepValue(H, a) - aiKeepValue(H, b))[0] : await pickCard(H, H.hand, `${src.card.name}: exile a card from your hand`, { required: true });
        if (!c) return; pull(H.hand, c); exilePlayFrom(P, H, c, 1e9);
    },
    async af_nihiloorDrain(P, e, t, src) { const i = (src.afNQ || []).shift(); const H = G.players[i]; P.life += 2; if (H && !H.out) { H.life -= 2; G.lastLost = 2; } log(`${P.name} ${you(P) ? 'gain' : 'gains'} 2 life and ${H ? H.name : 'that player'} ${H && you(H) ? 'lose' : 'loses'} 2 life.`); },
    async af_nihiloor(P, e, t, src) {
        for (const F of foes(P)) {
            const pool = P.bf.filter(x => isCreature(x) && !x.tapped);
            if (!pool.length) continue;
            const c = afHuman(P) ? await pickCard(P, pool, `${src.card.name}: tap up to one untapped creature you control (for ${F.name})`, { optional: true }) : pool.filter(x => F.bf.some(y => isCreature(y) && pow(y) <= pow(x))).sort((a, b) => creatureValue(a) - creatureValue(b))[0] || null;
            if (!c) continue;
            c.tapped = true; fire('tapped', { o: c }); const pw = Math.max(0, pow(c));
            const spec = { t: 'steal', target: 'creature', theirs: true, only: `af:powle:${pw}:${F.i}`, good: false };
            const tg = await chooseTarget(P, spec, src, false);
            if (!tg) { log(`${src.card.name} has no legal target for ${F.name}.`); continue; }
            cmStackTrig(P, src, [cmd('af_nihiSteal', { target: 'creature' })], tg, `${src.card.name}'s ability`);
        }
    },
    af_nihiSteal(P, e, t, src) { const T = t && t.o; if (!T || !afPerm(T) || !afPerm(src)) return; if (giveControl(T, P)) { T.afNihiBy = src.uid; } },
    af_bagExile(P, e, t, src) { const c = G.ctxRaw && G.ctxRaw.o; if (!c) return; const H = G.players.find(X => X.gy.includes(c)); if (!H) return; pull(H.gy, c); G.players[c.owner].exile.push(c); c.afBagBy = src.uid; log(`${c.card.name} is exiled with ${src.card.name}.`); },
    af_cattiCounters(P, e, t, src) { const n = attachmentsOf(src.uid).filter(a => /\bEquipment\b/.test(a.card.type)).length; if (n > 0) putCounters(src, n, P); },
    af_cattiShot(P, e, t, src) { const T = t && t.o; const n = src.afCnt || 0; if (!T || !afPerm(T)) return; if (n > 0) damage(T, n, src); },
    async af_piper(P, e, t, src) { const T = t && t.o; if (T && afPerm(T)) giveControl(T, P); },
    async af_attachTo(P, e, t, src) { const T = t && t.o; if (T && afPerm(src) && pipCanAttach(src, T, P)) { pipAttach(src, T); } }
});
// the creature taken by Nihiloor goes back when Nihiloor leaves the battlefield or changes controller
SV_SYNCS.push(function afNihiSync() {
    if (!G || !G.players) return;
    allPerms().forEach(x => { if (x.afNihiBy) { const s = afFindPerm(x.afNihiBy); if (!s || s.owner !== x.owner) { if (x.realOwner !== undefined && x.owner !== x.realOwner) giveControl(x, G.players[x.realOwner]); delete x.afNihiBy; } } });
});
// Storvald: ward {3} for other creatures; base P/T for the turn; Midnight Pathlighter's legend rule
{
    const sb0 = staticBuffs;
    staticBuffs = function (o) {
        const b = sb0.apply(this, arguments);
        if (!G || !o || !isCreature(o)) return b;
        for (const s of permsBy('afStorvald', a => !!Rx(a).afStorvald)) { if (s !== o && s.owner === o.owner && !lostAbilities(s)) b.kw.push('ward:3'); }
        return b;
    };
    const bp = basePT;
    basePT = function (o, which) { if (G && o && o.afBase && o.afBase.turn === G.turn) return o.afBase[which]; return bp.apply(this, arguments); };
}
// Belt of Giant Strength: Equip {10}, costs {X} less where X is the power of the creature
{ const ec = equipCost; equipCost = function (P, eq, creature) { let c = ec.apply(this, arguments); if (Rx(eq).afBeltEquip && creature) c = { ...c, generic: Math.max(0, (c.generic || 0) - Math.max(0, pow(creature))) }; return c; }; }
// Lorcan: Warlocks you control are exiled instead of dying
{ const dl = dieOrLeave; dieOrLeave = function (o, zone) { if (G && o && zone === 'gy' && isCreature(o) && hasType(o, 'Warlock') && allPerms().some(x => Rx(x).afWarlockExile && x.owner === o.owner && !lostAbilities(x))) { log(`${o.card.name} is exiled instead of dying.`); return dl.call(this, o, 'exile'); } return dl.apply(this, arguments); }; }
// Minimus Containment: the enchanted permanent is a Treasure artifact with its own mana ability and loses all other abilities
SV_SYNCS.push(function afMinimusSync() {
    if (!G || !G.players) return;
    const hosts = new Set();
    allPerms().forEach(a => { if (Rx(a).afMinimus && !lostAbilities(a) && a.attachedTo != null) { const h = onBf(a.attachedTo); if (h) hosts.add(h); } });
    allPerms().forEach(x => {
        if (hosts.has(x) && !x.afMinOrig) { x.afMinOrig = x.card; x.card = { ...x.card, type: 'Artifact \u2014 Treasure', colors: [], text: '{T}, Sacrifice this artifact: Add one mana of any color.', power: undefined, toughness: undefined, loyalty: undefined, keywords: [] }; x._r = null; x.enchOnly = false; x.artOnly = false; permVer++; }
        else if (!hosts.has(x) && x.afMinOrig) { x.card = x.afMinOrig; delete x.afMinOrig; x._r = null; permVer++; }
    });
});
// Maddening Hex: damage, then it moves to another opponent at random
Object.assign(CMD, {
    af_maddeningHex(P, e, t, src) {
        const X = G.players[src.hostPlayer]; if (!X || X.out) return;
        const r = pipRoll(P, 1, 6).total; damage(X, r, src); log(`${src.card.name} deals ${r} damage to ${X.name}.`);
        const others = foes(P).filter(F => F !== X); if (others.length) { const N = others[rand(others.length)]; src.hostPlayer = N.i; log(`${src.card.name} is attached to ${N.name}.`); }
    }
});
// Karazikar
Object.assign(CMD, {
    async af_karazikar(P, e, t, src) {
        const pre = slPre('af_karazikar'); const i = pre && pre.v ? pre.v.i : (src.afKQ || []).shift(); const D = G.players[i]; if (!D || D.out) return;
        let T = pre && pre.v ? pre.v.o : null; if (T && !afPerm(T)) return;
        if (!T) { const tg = await chooseTarget(P, { t: 'tap', target: 'creature', theirs: true, only: `af:powle:9999:${D.i}`, good: false }, src, false); T = tg && tg.o; }
        if (!T) return; T.tapped = true; fire('tapped', { o: T }); goad(T, P.i, mkUntilNext ? mkUntilNext(P) : Infinity);
    },
    async af_karazikarOpp(P, e, t, src) {
        const q = (src.afK2Q || []).shift(); if (!q) return; const A = G.players[q[0]];
        drawCards(P, 1); P.life -= 1; if (A && !A.out) { drawCards(A, 1); A.life -= 1; }
        log(`${P.name} and ${A ? A.name : 'the attacking player'} each draw a card and lose 1 life.`);
    }
});
{ // the target is chosen as the trigger goes on the stack (the queue holds the attacked player)
    // Song of Inspiration: up to two permanent cards in your graveyard, chosen as it is cast
    const afSongPool = P => gsT(P.gy).filter(c => !/\b(Instant|Sorcery)\b/.test(c.card.type));
    PRE_CMD.af_song = async (P, src) => { const picks = []; for (let k = 0; k < 2; k++) { const left = afSongPool(P).filter(c => c !== src && !picks.includes(c)); const c = left.length ? await pickCard(P, left, `${src.card.name}: target permanent card ${k + 1} of up to 2 in your graveyard (skip to stop)`, {}) : null; if (!c) break; picks.push(c); } return picks; };
    AI_PRE.af_song = (P, src) => afSongPool(P).filter(c => c !== src).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0)).slice(0, 2);
    PRE_CMD.af_karazikar = async (P, src) => { const i = (src.afKQ || [])[0]; const D = G.players[i]; if (!D) return null; const spec = { t: 'tap', target: 'creature', theirs: true, only: `af:powle:9999:${D.i}`, good: false }; const tg = await chooseTarget(P, spec, src, false); src.afKQ.shift(); return tg && tg.o ? { i, o: tg.o } : { i, o: null }; };
    AI_PRE.af_karazikar = (P, src) => { const i = (src.afKQ || [])[0]; const D = G.players[i]; if (!D) return null; const best = D.bf.filter(isCreature).sort((a, b) => creatureValue(b) - creatureValue(a))[0] || null; src.afKQ.shift(); return { i, o: best }; };
}

// ================= Spells =================
const afLose = (X, n) => { if (!X || X.out || !(n > 0)) return; X.life -= n; G.lastLost = n; log(`${X.name} ${you(X) ? 'lose' : 'loses'} ${n} life.`); };
Object.assign(CMD, {
    async af_vapors(P, e, t, src) {
        let X = t && t.p; if (X === P && !afHuman(P)) X = foes(P).filter(F => F.bf.some(isCreature))[0] || X; if (!X || X.out) return; const pool = X.bf.filter(isCreature); if (!pool.length) return;
        const c = afHuman(X) ? await pickCard(X, pool, `${src.card.name}: choose a creature to sacrifice`, { required: true }) : pool.sort((a, b) => creatureValue(a) - creatureValue(b))[0];
        if (!c) return; const tt = Math.max(0, tou(c)); afSac(c); P.life += tt; log(`${P.name} ${you(P) ? 'gain' : 'gains'} ${tt} life.`);
    },
    af_phthisis(P, e, t, src) { const T = t && t.o; if (!T || !afPerm(T)) return; const X = G.players[T.owner], n = Math.max(0, pow(T)) + Math.max(0, tou(T)); destroy(T, src.card.name); afLose(X, n); },
    async af_vanish(P, e, t, src) {
        const T = t && t.o; if (!T || !afPerm(T)) return; const pw = Math.max(0, pow(T)), to = Math.max(0, tou(T)), tok = !!T.token;
        leaveBattlefield(T, 'exile'); drawCards(P, pw);
        if (!tok) (G.delayed = G.delayed || []).push({ at: 'upkeep', own: true, P, after: G.turn, effects: [cmd('af_vanishBack', { uid: T.uid, tou: to })], src, label: 'Vanish into Memory' });
    },
    async af_vanishBack(P, e, t, src) {
        const H = G.players.find(X => X.exile.some(c => c.uid === e.uid)); const c = H && H.exile.find(x => x.uid === e.uid); if (!c) return;
        const O = G.players[c.realOwner ?? c.owner]; pull(H.exile, c); resetObj(c); putOntoBattlefield(O, c, false); fire('enters', { o: c }); log(`${c.card.name} returns to the battlefield under ${O.name === 'You' ? 'your' : O.name + "'s"} control.`);
        for (let i = 0; i < e.tou && P.hand.length; i++) { const d = afHuman(P) ? await pickCard(P, P.hand, `Vanish into Memory: discard a card (${i + 1} of ${e.tou})`, { required: true }) : P.hand.slice().sort((a, b) => aiKeepValue(P, a) - aiKeepValue(P, b))[0]; if (d) otcDiscard(P, d); }
    },
    async af_apex(P, e, t, src) {
        const got = []; for (let i = 0; i < 7 && P.library.length; i++) { const c = P.library.pop(); P.exile.push(c); c.playUntil = G.turn; c.afSpellsOnly = true; got.push(c); }
        log(`${P.name} exile${you(P) ? '' : 's'} the top ${got.length} cards of ${you(P) ? 'your' : 'their'} library; ${you(P) ? 'you' : 'they'} may cast spells from among them this turn.`);
        if (Rx(src).afApexMana && src.sx_castZone === 'hand') {
            const col = afHuman(P) ? await pickWord(P, 'Apex of Power: choose a color of mana', ['W', 'U', 'B', 'R', 'G']) : bestPoolColor(P);
            P.pool = (P.pool || []).concat(Array(10).fill(col)); log(`${P.name} add${you(P) ? '' : 's'} ten {${col}}.`);
        }
    },
    af_rebuke(P, e, t, src) { G.players.forEach(X => { if (X.i === P.i) return; X.bf.forEach(x => { x.afRebuke = { by: P.i, turn: G.turn }; }); }); log('Permanents your opponents control gain an ability until end of turn.'); },
    async af_rebukeHit(P, e, t, src) { if (afPerm(src)) afSac(src); afLose(G.players[src.owner], 2); },
    async af_fevered(P, e, t, src) {
        const found = [];
        for (const F of foes(P)) { const pile = []; let hit = null; while (F.library.length) { const c = F.library.pop(); F.exile.push(c); if (!/\bLand\b/.test(c.card.type)) { hit = c; break; } } if (hit) found.push(hit); }
        for (;;) {
            const ok = found.filter(c => G.players.some(X => X.exile.includes(c)) && Rx(c).support !== 'none');
            if (!ok.length) break;
            const c = afHuman(P) ? await pickCard(P, ok, 'Fevered Suspicion: you may cast a spell from among those cards without paying its mana cost', { optional: true }) : ok.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
            if (!c) break; found.splice(found.indexOf(c), 1); await castFreeFrom(P, c);
        }
    },
    async af_hurl(P, e, t, src) {
        const T = t && t.o; if (!T || !afPerm(T)) return; const H = G.players[T.owner];
        leaveBattlefield(T, 'exile'); if (T.token) return; if (!H.exile.includes(T)) return; pull(H.exile, T);
        exilePlayFrom(P, H, T, afUntilNext(P)); T.anyMana = true;
    },
    async af_interrogate(P, e, t, src) {
        let X = t && t.p; if (X === P && !afHuman(P)) X = foes(P)[0] || X; if (!X || X.out) return; const got = []; for (let i = 0; i < 3 && X.library.length; i++) { const c = X.library.pop(); X.exile.push(c); got.push(c); }
        if (!got.length) return;
        const c = afHuman(P) ? await pickCard(P, got, 'You Find Some Prisoners: choose one of them', { required: true }) : got.slice().sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
        if (c) { pull(X.exile, c); exilePlayFrom(P, X, c, afUntilNext(P)); c.anyMana = true; }
    },
    af_avalanche(P) { P.afRide = { turn: G.turn, done: false }; log(`${P.name}'s next spell this turn can be cast as though it had flash.`); },
    af_rideCounters(P, e, t) { const T = t && t.o; if (T && afPerm(T) && e.n > 0) putCounters(T, e.n, P); },
    async af_steedExile(P, e, t, src) {
        const T = t && t.o; if (!T || !afPerm(T) || !afPerm(src)) return;
        leaveBattlefield(T, 'exile'); src.afSteedCard = T; log(`${T.card.name} is exiled until ${src.card.name} leaves the battlefield.`);
    },
    async af_steedAttack(P, e, t, src) {
        const c = src.afSteedCard; if (!c) return; const H = G.players.find(X => X.exile.includes(c)); if (!H) return;
        const tok = tokenCopyOf(P, c.card, { tapped: true }); tok.addedTypes = (tok.addedTypes || []).concat('Illusion'); tok.sacEndCombat = true; putAttacking(tok, src); fire('enters', { o: tok });
    },
    async af_rodCast(P, e, t, src) {
        let budget = e.n || 0; const pool = G.players.flatMap(X => X.exile).filter(c => c.afAbsorbed === src.uid);
        for (;;) {
            const ok = pool.filter(c => (c.card.cmc || 0) <= budget && G.players.some(X => X.exile.includes(c)));
            if (!ok.length) break;
            const c = afHuman(P) ? await pickCard(P, ok, `Rod of Absorption: you may cast a spell (${budget} mana value left)`, { optional: true }) : ok.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
            if (!c) break; budget -= (c.card.cmc || 0); pool.splice(pool.indexOf(c), 1); await castFreeFrom(P, c);
        }
    },
    af_warlockL2(P, e, t, src) {
        const top = []; for (let i = 0; i < 3 && P.library.length; i++) top.push(P.library.pop()); if (!top.length) return;
        const pick = !afHuman(P) ? top.slice().sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] : null;
        return (async () => { const c = pick || await pickCard(P, top, 'Warlock Class: put one of them into your hand', { required: true }); top.forEach(x => { if (x === c) P.hand.push(x); else P.gy.push(x); }); log(`${P.name} put${you(P) ? '' : 's'} one card into ${you(P) ? 'your' : 'their'} hand and the rest into the graveyard.`); })();
    },
    af_warlockEnd(P) { foes(P).forEach(F => afLose(F, F.lostTurn === G.turn ? F.lostN || 0 : 0)); },
    async af_spoilsExile(P, e, t, src) { G.players.filter(X => !X.out).forEach(X => afSpoilsTop(X, src)); },
    af_crucible(P, e, t, src) {
        const n = src.afX || 0; if (n <= 0) return; return (async () => {
            const cols = []; for (let i = 0; i < n; i++) cols.push(afHuman(P) ? await pickWord(P, `Crucible of the Spirit Dragon: choose a color for mana ${i + 1} of ${n}`, ['W', 'U', 'B', 'R', 'G']) : bestPoolColor(P));
            P.pool = (P.pool || []).concat(cols.map(c => `${c}:Dragon`)); log(`${P.name} add${you(P) ? '' : 's'} ${cols.map(c => `{${c}}`).join('')} (only for Dragons).`);
        })();
    }
});
Object.assign(TRIG_FN, {
    af_selfLevel2: (o, ctx) => ctx.o === o && ctx.lvl === 2
});
// Ride the Avalanche: the next spell has flash, and counters go on a creature
{
    const cn = canCastNow;
    canCastNow = function (P, o) {
        if (G && P.afRide && P.afRide.turn === G.turn && !P.afRide.done && !Rx(o).flash && Rx(o).kind !== 'land') { const r = Rx(o); r.flash = true; try { return cn.apply(this, arguments); } finally { r.flash = false; } }
        return cn.apply(this, arguments);
    };
    const f0 = fire;
    fire = function (ev, ctx) {
        const r = f0.apply(this, arguments);
        try {
            if (ev === 'cast' && ctx && ctx.P && ctx.P.afRide && ctx.P.afRide.turn === G.turn && !ctx.P.afRide.done && ctx.o && !ctx.o.afRideSelf) {
                const P = ctx.P; P.afRide.done = true; const X = ctx.o.card.cmc || 0;
                (async () => {
                    const src = makeObj({ name: 'Ride the Avalanche', type: 'Instant', text: '', id: 'af-ride', cost: '', cmc: 0, colors: [] }, P.i);
                    const spec = { t: 'counters', target: 'creature', good: true };
                    const tg = await chooseTarget(P, spec, src, true);
                    if (tg) cmStackTrig(P, src, [cmd('af_rideCounters', { n: X, target: 'creature' })], tg, 'Ride the Avalanche');
                })();
            }
            if (ev === 'enters' && ctx && ctx.o && G.afGalea && G.afGalea.has(ctx.o.uid)) {
                G.afGalea.delete(ctx.o.uid);
                if (pipIsEquip(ctx.o)) (G.trigQ = G.trigQ || []).push({ P: G.players[ctx.o.owner], o: ctx.o, effects: [cmd('af_attachTo', { target: 'perm', filter: 'creature', mine: true })] });
            }
        } catch (er) { /* effects only */ }
        return r;
    };
}
// Hellish Rebuke: a source that deals damage to the player who cast it is sacrificed (and its controller loses 2 life)
{
    const d0 = damage;
    damage = function (target, n, src) {
        const r = d0.apply(this, arguments);
        try { if (G && src && src.afRebuke && src.afRebuke.turn === G.turn && target && target.life !== undefined && target.i === src.afRebuke.by && n > 0 && onBf(src.uid) && src.owner !== target.i) (G.trigQ = G.trigQ || []).push({ P: G.players[src.owner], o: src, effects: [cmd('af_rebukeHit')] }); } catch (er) { /* triggers only */ }
        return r;
    };
}
// Rod of Absorption: instants and sorceries are exiled with it instead of going to a graveyard as they resolve
function afRodExile(o) {
    if (!G || !(Rx(o).kind === 'instant' || Rx(o).kind === 'sorcery')) return false;
    const rod = allPerms().find(x => Rx(x).afRodAbs && !lostAbilities(x)); if (!rod) return false;
    o.afAbsorbed = rod.uid; return true;
}
// Phantom Steed and friends: the exiled card comes back when the Steed leaves
{
    const lb = leaveBattlefield;
    leaveBattlefield = function (o, zone) {
        const r = lb.apply(this, arguments);
        try { if (o && o.afSteedCard) { const c = o.afSteedCard; o.afSteedCard = null; const H = G.players.find(X => X.exile.includes(c)); if (H) { const O = G.players[c.realOwner ?? c.owner]; pull(H.exile, c); resetObj(c); putOntoBattlefield(O, c, false); fire('enters', { o: c }); log(`${c.card.name} returns to the battlefield.`); } } } catch (er) { /* never blocks leaving */ }
        return r;
    };
}
// Apex of Power: only spells, not lands, may be played from exile
{ const cp = canPlayLand; canPlayLand = function (P, o) { if (o && o.afSpellsOnly) return false; return cp.apply(this, arguments); }; }
// Neverwinter Hydra: roll X d6 as it enters
{ const ae = addEtbCounters; addEtbCounters = function (o, n) { if (G && o && Rx(o).afHydra && n > 0 && !o.afRolled) { o.afRolled = true; n = pipRoll(G.players[o.owner], n, 6).total; } return ae.call(this, o, n); }; }
// Galea: cast Aura and Equipment spells from the top of your library
function afGaleaOk(P, o) { return !!o && P.library[P.library.length - 1] === o && (pipIsAura(o) || pipIsEquip(o)) && P.bf.some(x => Rx(x).afGalea && !lostAbilities(x)); }
{ const cs = castSpell; castSpell = async function (P, o) { if (afGaleaOk(P, o)) (G.afGalea = G.afGalea || new Set()).add(o.uid); return cs.apply(this, arguments); }; }
// Custom activation costs: storage / component counters, X storage counters, the d8 roll, all +1/+1 counters
{
    const ca = canActivate;
    canActivate = function (P, o, a) {
        if (a && a.cost) { if (a.cost.afNamed && afNamedCtr(o, a.cost.afNamed) < 1) return false; if (a.cost.afStorage && afNamedCtr(o, 'storage') < 1) return false; }
        return ca.apply(this, arguments);
    };
    const ac = activate;
    activate = async function (P, o, a) {
        if (a && a.cost && canActivate(P, o, a)) {
            if (a.cost.afNamed) { o.ctr[a.cost.afNamed] -= 1; log(`${P.name} remove${you(P) ? '' : 's'} a ${a.cost.afNamed} counter from ${o.card.name}.`); }
            if (a.cost.afStorage) { const mx = afNamedCtr(o, 'storage'); const x = afHuman(P) ? await askNumber(P, `${o.card.name}: remove how many storage counters?`, 1, mx, mx, { card: o.card }) : mx; if (!x) return false; o.ctr.storage -= x; o.afX = x; }
            if (a.afRemoveAll) { o.afCnt = Math.max(0, o.counters); o.counters = Math.min(0, o.counters); log(`${P.name} remove${you(P) ? '' : 's'} ${o.afCnt} +1/+1 counter${o.afCnt === 1 ? '' : 's'} from ${o.card.name}.`); }
        }
        return ac.apply(this, arguments);
    };
}
// Share the Spoils: cards exiled with it can be played by whoever's turn it is
function afSpoilsTop(X, src) { const c = X.library.pop(); if (!c) return; X.exile.push(c); c.afSpoilsBy = src.uid; log(`${c.card.name} is exiled with ${src.card.name}.`); }
function afSpoilsReturn() { G.players.forEach(Y => Y.exile.filter(c => c.afHome !== undefined).forEach(c => { if (c.afHome !== Y.i) { pull(Y.exile, c); const H = G.players[c.afHome]; c.owner = c.afHome; delete c.realOwner; H.exile.push(c); } delete c.afHome; delete c.afLentTurn; c.playUntil = 0; c.anyMana = false; })); }
function afSpoilsLend(X) {
    G.players.forEach(Y => Y.exile.filter(c => c.afSpoilsBy).forEach(c => {
        if (!afFindPerm(c.afSpoilsBy)) { delete c.afSpoilsBy; return; }
        c.afHome = c.afHome !== undefined ? c.afHome : (c.realOwner ?? c.owner);
        if (Y !== X) { pull(Y.exile, c); c.realOwner = c.afHome; c.owner = X.i; X.exile.push(c); }
        c.playUntil = G.turn; c.anyMana = true; c.afLentTurn = G.turn;
    }));
}
{
    const bt = beginTurn;
    beginTurn = async function () { if (G) afSpoilsReturn(); const r = await bt.apply(this, arguments); if (G && !G.over && G.players.some(X => X.exile.some(c => c.afSpoilsBy))) afSpoilsLend(G.players[G.active]); return r; };
    const cs2 = castSpell;
    castSpell = async function (P, o) { const spoils = o && o.afSpoilsBy && o.afLentTurn === G.turn ? o.afSpoilsBy : null; const r = await cs2.apply(this, arguments); if (spoils && !P.exile.includes(o)) { const s = afFindPerm(spoils); if (s) afSpoilsTop(P, s); } return r; };
    const pl = playLand;
    playLand = async function (P, o) { const spoils = o && o.afSpoilsBy && o.afLentTurn === G.turn ? o.afSpoilsBy : null; const r = await pl.apply(this, arguments); if (spoils && !P.exile.includes(o)) { const s = afFindPerm(spoils); if (s) afSpoilsTop(P, s); } return r; };
    const el = eliminate;
    eliminate = function (P, reason) { const r = el.apply(this, arguments); try { allPerms().filter(x => Rx(x).afSpoils && !lostAbilities(x) && x.owner !== P.i).forEach(s => G.players.filter(X => !X.out).forEach(X => afSpoilsTop(X, s))); } catch (er) { /* never blocks a loss */ } return r; };
}
// Berserker's Frenzy: cast only before blockers; blockers are forced or chosen by its caster
{
    const cn = canCastNow;
    canCastNow = function (P, o) { if (G && o && Rx(o).afBeforeBlocks && !['main1', 'beginning', 'combat', 'declareAttackers'].includes(G.phase)) return false; return cn.apply(this, arguments); };
    const cb = chooseBlocksAll;
    chooseBlocksAll = async function () {
        const fz = G.afFrenzy && G.afFrenzy.turn === G.turn ? G.afFrenzy : null;
        if (fz && fz.control) return afControlBlocks(G.players[fz.by]);
        const ok = await cb.apply(this, arguments);
        if (ok && fz) await afEnforceMust();
        return ok;
    };
}
async function afControlBlocks(C) {
    const merged = {};
    for (const g of attackGroups(G.players[G.active])) {
        const D = G.players[g.d], atks = g.uids.map(onBf).filter(Boolean); if (!atks.length) continue;
        const pool = D.bf.filter(b => isCreature(b) && !b.tapped).sort((a, b) => permValue(b) - permValue(a));
        const used = new Set();
        for (const b of pool) {
            const cand = atks.filter(a => canBlock(b, a));
            if (!cand.length) continue;
            let pick = null;
            if (afHuman(C)) { pick = await pickCard(C, cand, `Berserker's Frenzy: choose which attacker ${b.card.name} blocks (or skip)`, {}); }
            else pick = cand.find(a => combatKills(a, b) && !combatKills(b, a) && !(merged[a.uid] || []).length) || null;
            if (pick) { (merged[pick.uid] = merged[pick.uid] || []).push(b.uid); used.add(b.uid); }
        }
        log(`${C.name} ${you(C) ? 'choose' : 'chooses'} how ${D.name === 'You' ? 'your' : D.name + "'s"} creatures block (Berserker's Frenzy): ${used.size ? `${used.size} block${used.size === 1 ? '' : 's'}` : 'no blocks'}.`);
    }
    G.blocks = merged; return true;
}
async function afEnforceMust() {
    for (const g of attackGroups(G.players[G.active])) {
        const D = G.players[g.d], atks = g.uids.map(onBf).filter(Boolean);
        for (const b of D.bf.filter(x => isCreature(x) && !x.tapped && x.afMustBlock === G.turn)) {
            if (Object.values(G.blocks).some(l => (l || []).includes(b.uid))) continue;
            const cand = atks.filter(a => canBlock(b, a)); if (!cand.length) continue;
            const pick = afHuman(D) ? await pickCard(D, cand, `${b.card.name} must block if able: choose an attacker`, { required: true }) : (cand.find(a => !combatKills(a, b)) || cand.sort((a, c) => pow(a) - pow(c))[0]);
            if (pick) { (G.blocks[pick.uid] = G.blocks[pick.uid] || []).push(b.uid); log(`${b.card.name} blocks ${pick.card.name} (it must block if able).`); }
        }
    }
}
Object.assign(CMD, {
    async af_frenzy(P, e, t, src) {
        const r = pipRoll(P, 2, 20, { ignoreLow: 1 }).total, i = afRowIdx(e.rows, r);
        G.afFrenzy = G.afFrenzy && G.afFrenzy.turn === G.turn ? G.afFrenzy : { turn: G.turn };
        if (i === 1) { G.afFrenzy.control = true; G.afFrenzy.by = P.i; log(`${P.name} ${you(P) ? 'choose' : 'chooses'} which creatures block this turn and how.`); return; }
        const pool = G.players.flatMap(X => X.bf.filter(isCreature)); const picked = [];
        if (afHuman(P)) { for (;;) { const left = pool.filter(x => !picked.includes(x)); if (!left.length) break; const c = await pickCard(P, left, "Berserker's Frenzy: choose a creature that must block this turn (skip to finish)", {}); if (!c) break; picked.push(c); } }
        else { const atks = G.players[G.active].bf.filter(x => isCreature(x)); pool.filter(x => x.owner !== P.i && atks.some(a => combatKills(a, x) && !combatKills(x, a))).forEach(x => picked.push(x)); }
        picked.forEach(x => { x.afMustBlock = G.turn; }); log(`${picked.length} creature${picked.length === 1 ? '' : 's'} must block this turn if able.`);
    }
});

// ================= The computer's targets =================
const afOppPlayer = (P, valid, pred) => valid.filter(v => v.p && v.p.i !== P.i && (!pred || pred(v.p))).sort((a, b) => a.p.life - b.p.life)[0] || null;
Object.assign(CMD_AITARGET, {
    af_fiendlash: (P, e, src, valid) => afOppPlayer(P, valid) || valid.find(v => v.o && v.o.owner !== P.i) || null,
    af_vapors: (P, e, src, valid) => afOppPlayer(P, valid, X => X.bf.some(isCreature)) || afOppPlayer(P, valid),
    af_interrogate: (P, e, src, valid) => valid.filter(v => v.p && v.p.i !== P.i).sort((a, b) => b.p.library.length - a.p.library.length)[0] || null,
    af_barbarianPump: (P, e, src, valid) => valid.filter(v => v.o && v.o.owner === P.i).sort((a, b) => pow(b.o) - pow(a.o))[0] || null,
    af_steedExile: (P, e, src, valid) => valid.filter(v => v.o && v.o.owner === P.i && v.o !== src).sort((a, b) => creatureValue(a.o) - creatureValue(b.o))[0] || null,
    af_gryffBack: (P, e, src, valid) => valid.filter(v => v.o && v.o.owner === P.i).sort((a, b) => creatureValue(b.o) - creatureValue(a.o))[0] || null,
    af_base77: (P, e, src, valid) => valid.filter(v => v.o && v.o.owner === P.i).sort((a, b) => (7 - pow(b.o)) - (7 - pow(a.o)))[0] || null,
    af_base11: (P, e, src, valid) => valid.filter(v => v.o && v.o.owner !== P.i).sort((a, b) => pow(b.o) - pow(a.o))[0] || null
});
