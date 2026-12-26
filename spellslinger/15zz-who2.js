// Spellslinger Duels - Doctor Who Commander deck Masters of Evil (WHO), 2026-12-26. CMD ids start with who_. Rules pack: rules/who2.js. Test: tests/suites/who2.js.
const whoLostThisTurn = P => (P.dsLost && P.dsLost.turn === G.turn ? P.dsLost.n : 0);
const whoDalek = () => otcTokCard('Dalek', 'Artifact Creature \u2014 Dalek', 3, 3, ['B'], 'Menace');
const whoCybermanCard = () => ({ ...faceDownCard(false), name: 'Cyberman', fullName: 'Cyberman', type: 'Artifact Creature \u2014 Cyberman' });
// put a card (already removed from its zone) onto the battlefield face down under P's control as a 2/2 Cyberman artifact creature
function whoPutCyberman(P, c, tapped) {
    const orig = c.realOwner !== undefined ? c.realOwner : c.owner;
    resetObj(c); c.realOwner = orig; c.fdCard = c.card; c.card = whoCybermanCard(); c.owner = P.i; c.enteredTurn = G.turn; c.tapped = !!tapped; c.sick = true;
    P.bf.push(c); permVer++; log(`${P.name} ${you(P) ? 'put' : 'puts'} ${tapped ? 'a tapped ' : 'a '}face-down 2/2 Cyberman artifact creature onto the battlefield.`);
    fire('enters', { o: c });
    return c;
}
function whoBecomeCopy(x, card) { if (!x.copyOf) x.copyOf = x.card; x.card = { ...card, id: `${card.id}-copy${uidSeq++}` }; permVer++; }
const whoBodyOpts = () => ({});
async function whoEdict(V, pred, src) {
    const pool = V.bf.filter(x => isCreature(x) && pred(x)); if (!pool.length) return;
    const f = whoHuman(V) && pool.length > 1 ? await pickCard(V, pool, `${src.card.name}: choose a creature to sacrifice`, { required: true }) || pool[0] : pool.slice().sort((a, b) => creatureValue(a) - creatureValue(b))[0];
    log(`${V.name} ${you(V) ? 'sacrifice' : 'sacrifices'} ${f.card.name}.`); fire('sacrificed', { o: f }); dieOrLeave(f, 'gy');
}
TRIG_FN.who_otherNonartDies = (o, ctx) => { const c = ctx.o; if (!c || c === o || c.token || /\bArtifact\b/.test(c.card.type) || !/\bCreature\b/.test(c.card.type)) return false; (o.whoDiedQ = o.whoDiedQ || []).push(c); return true; };
TRIG_FN.who_selfHit = (o, ctx) => { if (ctx.src !== o) return false; const h = (ctx.hit || []).filter(H => H.i !== o.owner); if (!h.length) return false; (o.whoHitQ = o.whoHitQ || []).push(h[0].i); return true; };
TRIG_FN.who_myNontokenArtDies = (o, ctx) => { const c = ctx.o; if (!c || c.token || c.owner !== o.owner || !/\bArtifact\b/.test(c.card.type) || !/\bCreature\b/.test(c.card.type)) return false; (o.whoDiedQ = o.whoDiedQ || []).push(c); return true; };
TRIG_FN.who_hitOwner = (o, ctx) => !!ctx.src && ctx.src.realOwner !== undefined && (ctx.hit || []).some(H => H.i === ctx.src.realOwner);
TRIG_FN.who_skulkHit = (o, ctx) => !!ctx.src && has(ctx.src, 'skulk') && (ctx.hit || []).some(H => H.i !== o.owner);
TRIG_FN.who_goadedHit = (o, ctx) => !!ctx.src && isGoaded(ctx.src) && (ctx.hit || []).some(H => H.i !== o.owner);
TRIG_FN.who_mySacOther = (o, ctx) => !!ctx.o && ctx.o !== o && ctx.o.owner === o.owner && /\bCreature\b/.test(ctx.o.card.type);
TRIG_FN.who_selfCast = (o, ctx) => ctx.o === o;
TRIG_FN.who_oppCreatureSpell = (o, ctx) => !!ctx.P && ctx.P.i !== o.owner && !!ctx.o && Rx(ctx.o).kind === 'creature';
TRIG_FN.who_sontaranAttacks = (o, ctx) => (ctx.list || []).includes(o) && (ctx.list || []).length >= 3;
// ---- Davros, Missy ----
CMD.who_davros = async function (P, e, t, src) {
    const losers = foes(P).filter(F => whoLostThisTurn(F) >= 3);
    if (!losers.length) return;
    otcMakeTok(P, whoDalek());
    for (const F of losers) await whoVillain(P, F, src,
        { label: `${P.name} draws a card`, bad: () => 3, run: async () => { drawCards(P, 1); } },
        { label: `${F.name} discards a card`, bad: X => (X.hand.length ? 2 : 0), run: async X => { if (X.hand.length) await voteDiscard(X, src.card.name); } });
};
CMD.who_missyReturn = function (P, e, t, src) {
    const c = (src.whoDiedQ || []).shift(); if (!c) return;
    const X = G.players.find(Y => Y.gy.includes(c)); if (!X) return;
    pull(X.gy, c); whoPutCyberman(P, c, true);
};
CMD.who_missyEnd = async function (P, e, t, src) {
    for (const F of foes(P)) await whoVillain(P, F, src,
        { label: `Each artifact creature ${P.name} controls deals 1 damage to ${F.name}`, bad: () => P.bf.filter(x => isCreature(x) && /\bArtifact\b/.test(x.card.type)).length, run: async X => { P.bf.filter(x => isCreature(x) && /\bArtifact\b/.test(x.card.type)).forEach(x => damage(X, 1, x)); } },
        { label: `${P.name} draws a card and chaos ensues`, bad: () => 3, run: async () => { drawCards(P, 1); log('Chaos ensues (the planar die is only used in a Planechase game).'); } });
};
// ---- The Flood of Mars ----
PRE_CMD.who_flood = async (P, src) => { const pool = allPerms().filter(x => x !== src && (isCreature(x) || /\bLand\b/.test(x.card.type))); return whoHuman(P) ? await pickCard(P, pool, `${src.card.name}: another target creature or land`, { required: true }) : null; };
AI_PRE.who_flood = (P, src) => { const own = P.bf.filter(x => x !== src && isCreature(x) && creatureValue(x) < creatureValue(src)).sort((a, b) => creatureValue(a) - creatureValue(b))[0]; return own || foes(P).flatMap(F => F.bf.filter(x => /\bLand\b/.test(x.card.type)))[0] || null; };
CMD.who_flood = function (P, e, t, src) {
    const x = ltPre('who_flood'); if (!x || !onBf(x.uid) || x === src) return;
    addNamedCounter(x, 'flood', 1);
    if (isCreature(x)) { whoBecomeCopy(x, src.card); log(`${x.card.name} becomes a copy of ${src.card.name}.`); }
    else log(`${x.card.name} becomes an Island in addition to its other types.`);
};
// ---- Cyber Conversion, Hunted by The Family ----
CMD.who_cyberConversion = function (P, e, t, src) { const x = t && t.o; if (!x || !onBf(x.uid) || !isCreature(x)) return; if (!x.fdCard) x.fdCard = x.card; x.card = whoCybermanCard(); x.manifest = false; permVer++; log(`${x.fdCard.name} is turned face down and is a 2/2 Cyberman artifact creature.`); };
{
    PRE_CMD.who_hunted = async (P, src) => whoPickMany(P, foes(P).flatMap(F => F.bf.filter(isCreature)), 4, `${src.card.name}: up to four target creatures you don't control`);
    AI_PRE.who_hunted = (P, src) => foes(P).flatMap(F => F.bf.filter(isCreature)).sort((a, b) => creatureValue(b) - creatureValue(a)).filter(x => creatureValue(x) >= 3).slice(0, 4);
}
CMD.who_hunted = async function (P, e, t, src) {
    for (const x of (ltPre('who_hunted') || []).filter(y => onBf(y.uid))) {
        const F = G.players[x.owner];
        await whoVillain(P, F, src,
            { label: `${x.card.name} becomes a 1/1 white Human creature and loses all abilities`, bad: () => creatureValue(x) - 1, run: async () => { if (!onBf(x.uid)) return; if (!x.copyOf) x.copyOf = x.card; x.card = { ...x.card, id: `${x.card.id}-human${uidSeq++}`, type: 'Creature \u2014 Human', power: '1', toughness: '1', text: '', colors: ['W'] }; x.tp = 0; x.tq = 0; permVer++; } },
            { label: `${P.name} creates a token that's a copy of ${x.card.name}`, bad: () => creatureValue(x), run: async () => { if (onBf(x.uid)) tokenCopyOf(P, x.card); } });
    }
};
// ---- Time Reaper ----
CMD.who_timeReaper = async function (P, e, t, src) {
    const i = (src.whoHitQ || []).shift(); const X = i !== undefined ? G.players[i] : null; if (!X) return;
    const pool = X.exile.filter(c => !c.fdCard && !c.foretoldTurn && !c.exiledBy2 && !c.faceDown);
    if (!pool.length) return;
    const c = whoHuman(P) ? await pickCard(P, pool, `${src.card.name}: put a face-up card ${X.name} owns in exile on the bottom of their library`, { required: true }) || pool[0] : pool.slice().sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
    pull(X.exile, c); X.library.unshift(c); log(`${c.card.name} is put on the bottom of ${X.name}'s library.`); gainLifeFor(P, 3);
};
// ---- Doomsday Confluence: choose five modes (the same mode may be chosen more than once) as it is cast ----
const WHO_DOOM = ['Each player sacrifices a nonartifact creature of their choice.', 'Create a 3/3 black Dalek artifact creature token with menace.', 'Each opponent discards a card.'];
PRE_CMD.who_doomsday = async (P, src) => { const n = src.xVal || 0, out = []; for (let k = 0; k < n; k++) out.push(await askMode(P, `${src.card.name}: choose a mode (${k + 1} of ${n})`, WHO_DOOM, { card: src.card })); return out; };
AI_PRE.who_doomsday = (P, src) => { const N = src.xVal || 0; const mine = P.bf.filter(x => isCreature(x) && !/\bArtifact\b/.test(x.card.type)).length, th = foes(P).reduce((a, F) => a + F.bf.filter(x => isCreature(x) && !/\bArtifact\b/.test(x.card.type)).length, 0); const out = []; for (let k = 0; k < N; k++) out.push(th > mine * 2 + 1 && k < 2 ? 0 : k % 2 ? 2 : 1); return out; };
CMD.who_doomsday = async function (P, e, t, src) {
    const picks = ltPre('who_doomsday') || AI_PRE.who_doomsday(P, src);
    for (let m = 0; m < 3; m++) for (let k = 0; k < picks.filter(x => x === m).length; k++) {
        if (m === 0) { for (const V of G.players.filter(X => !X.out)) await whoEdict(V, x => !/\bArtifact\b/.test(x.card.type), src); }
        else if (m === 1) otcMakeTok(P, whoDalek());
        else for (const F of foes(P)) if (F.hand.length) await voteDiscard(F, src.card.name);
    }
};
// ---- The Toymaker's Trap ----
CMD.who_toymaker = async function (P, e, t, src) {
    src.whoNums = src.whoNums || [];
    const free = [1, 2, 3, 4, 5].filter(n => !src.whoNums.includes(n)); if (!free.length) return;
    const n = whoHuman(P) ? free[await askMode(P, `${src.card.name}: secretly choose a number`, free.map(String), { card: src.card })] : free[Math.floor(grand() * free.length)];
    src.whoNums.push(n);
    const fs = foes(P); if (!fs.length) return;
    const G2 = whoHuman(P) && fs.length > 1 ? fs[await askMode(P, `${src.card.name}: which opponent guesses?`, fs.map(f => f.name))] : fs.slice().sort((a, b) => b.life - a.life)[0];
    const guess = whoHuman(G2) ? 1 + (await askMode(G2, `${src.card.name}: guess ${P.name}'s number`, ['1', '2', '3', '4', '5'], { card: src.card })) : 1 + Math.floor(grand() * 5);
    log(`${G2.name} guesses ${guess}; the number was ${n}.`);
    if (guess === n) { log(`${src.card.name} is sacrificed.`); fire('sacrificed', { o: src }); dieOrLeave(src, 'gy'); }
    else { G2.life -= guess; log(`${G2.name} ${you(G2) ? 'lose' : 'loses'} ${guess} life.`); drawCards(P, 1); }
};
// ---- Vislor Turlough ----
CMD.who_vislor = async function (P, e, t, src) {
    if (!onBf(src.uid)) return; const fs = foes(P).filter(F => !F.out); if (!fs.length) return;
    let to = null;
    if (whoHuman(P)) { if (await askYes(P, `${src.card.name}: have an opponent gain control of it?`, { card: src.card })) to = fs.length > 1 ? fs[await askMode(P, `${src.card.name}: which opponent?`, fs.map(f => f.name))] : fs[0]; }
    if (!to) return;
    giveControl(src, to); goad(src, P.i, Infinity); src.whoGoadCtl = to.i; log(`${src.card.name} is goaded for as long as ${to.name} controls it.`);
};
{
    const ig = isGoaded;
    isGoaded = function (o) {
        if (o && o.whoGoadCtl !== undefined && o.owner !== o.whoGoadCtl) { delete o.goaded; delete o.whoGoadCtl; }
        if (o && G && (G.whoRani || whoOn('whoGoadAura')) && allPerms().some(a => a.attachedTo === o.uid && (a.card.name === 'Mark of the Rani' || Rx(a).whoGoadAura) && !lostAbilities(a))) return true;
        return ig.apply(this, arguments);
    };
}
// ---- This Is How It Ends ----
CMD.who_thisIsHow = async function (P, e, t, src) {
    const x = t && t.o; if (!x || !onBf(x.uid)) return;
    const X = G.players[x.realOwner !== undefined ? x.realOwner : x.owner];
    const shuffleIn = c => { pull(G.players[c.owner].bf, c); if (!c.token) { if (c.fdCard) { c.card = c.fdCard; delete c.fdCard; } c.owner = X.i; X.library.push(c); shuffle(X.library); } log(`${c.card.name} is shuffled into ${X.name}'s library.`); };
    shuffleIn(x);
    await whoVillain(P, X, src,
        { label: `${X.name} loses 5 life`, bad: V => (V.life <= 8 ? 99 : 5), run: async V => { V.life -= 5; log(`${V.name} ${you(V) ? 'lose' : 'loses'} 5 life.`); } },
        { label: `${X.name} shuffles another creature they own into their library`, bad: V => { const c = V.bf.filter(y => isCreature(y) && y.owner === V.i && y.realOwner === undefined).sort((a, b) => creatureValue(a) - creatureValue(b))[0]; return c ? creatureValue(c) : 99; }, run: async V => { const pool = V.bf.filter(y => isCreature(y) && (y.realOwner === undefined ? y.owner : y.realOwner) === V.i); if (!pool.length) return; const c = whoHuman(V) ? await pickCard(V, pool, `${src.card.name}: shuffle another creature you own into your library`, { required: true }) || pool[0] : pool.slice().sort((a, b) => creatureValue(a) - creatureValue(b))[0]; shuffleIn(c); } });
};
// ---- Death in Heaven ----
PRE_CMD.who_deathHeaven = async (P, src) => { const ps = G.players.filter(X => !X.out); return ps[await askMode(P, `${src.card.name}: target player`, ps.map(p => p.name), { card: src.card })]; };
AI_PRE.who_deathHeaven = (P, src) => foes(P).slice().sort((a, b) => b.library.length - a.library.length)[0] || P;
CMD.who_deathHeaven = function (P, e, t, src) {
    const X = ltPre('who_deathHeaven') || (t && t.p) || foes(P)[0]; if (!X) return;
    doMill(X, 2); const gone = X.gy.splice(0); gone.forEach(c => { c.exiledBy = src.uid; X.exile.push(c); });
    log(`${X.name}'s graveyard (${gone.length} card${gone.length === 1 ? '' : 's'}) is exiled.`);
};
CMD.who_deathHeaven3 = function (P, e, t, src) {
    G.players.forEach(X => X.exile.filter(c => c.exiledBy === src.uid && /\bCreature\b/.test(c.card.type)).forEach(c => { pull(X.exile, c); delete c.exiledBy; c.realOwner = X.i; whoPutCyberman(P, c, false); }));
};
// ---- Ensnared by the Mara ----
CMD.who_mara = async function (P, e, t, src) {
    for (const F of foes(P)) await whoVillain(P, F, src,
        { label: `Exile cards from the top of ${F.name}'s library until a nonland card; ${P.name} may cast it for free`, bad: () => 4, run: async X => { let hit = null; while (X.library.length) { const c = X.library.pop(); X.exile.push(c); if (Rx(c).kind !== 'land') { hit = c; break; } } if (hit && (!whoHuman(P) || await askYes(P, `${src.card.name}: cast ${hit.card.name} without paying its mana cost?`, { card: hit.card }))) await castFreeNow(P, hit, X.exile); } },
        { label: `${F.name} exiles the top four cards of their library and takes damage equal to their total mana value`, bad: () => 8, run: async X => { let n = 0; for (let k = 0; k < 4 && X.library.length; k++) { const c = X.library.pop(); X.exile.push(c); n += c.card.cmc || 0; } log(`${src.card.name} deals ${n} damage to ${X.name}.`); damage(X, n, src); } });
};
// ---- Day of the Moon ----
CMD.who_dayMoon = async function (P, e, t, src) {
    src.whoNames = src.whoNames || [];
    let name;
    if (whoHuman(P)) name = await askName(P, `${src.card.name}: choose a creature card name`, {});
    else { const best = foes(P).flatMap(F => F.bf.filter(isCreature)).sort((a, b) => creatureValue(b) - creatureValue(a))[0]; name = best ? best.card.name : null; }
    if (name) { src.whoNames.push(String(name).toLowerCase()); log(`${src.card.name}: chosen name ${name}.`); }
    allPerms().filter(x => isCreature(x) && src.whoNames.includes(x.card.name.toLowerCase())).forEach(x => goad(x, P.i, mkUntilNext(P)));
};
// ---- The Master, Multiplied: triggered abilities you control can't sacrifice or exile your creature tokens ----
{
    const rt = resolveTop;
    resolveTop = async function () { const it = G.stack[G.stack.length - 1];
        if (G.whoDontBlink === G.turn && it && it.kind === 'spell' && it.o && it.o.castFromExile && /\bCreature\b/.test(it.o.card.type)) { G.stack.pop(); const c = it.o, X = G.players[c.realOwner !== undefined ? c.realOwner : c.owner]; if (!c.token) { X.library.push(c); shuffle(X.library); } log(`${c.card.name} is shuffled into ${X.name}'s library instead (Don't Blink).`); return; }
        G.whoTrigP = it && it.kind === 'trigger' && !it.ability ? it.P : null; try { return await rt.apply(this, arguments); } finally { G.whoTrigP = null; } };
    const shielded = o => !!G && !!G.whoTrigP && o && o.token && /\bCreature\b/.test(o.card.type) && G.players[o.owner] === G.whoTrigP && G.players[o.owner].bf.some(x => Rx(x).whoMultiplied && !lostAbilities(x));
    const lb = leaveBattlefield;
    leaveBattlefield = function (o, zone) { if (shielded(o) && zone === 'exile') { log(`${o.card.name} can't be exiled by a triggered ability (The Master, Multiplied).`); return; } return lb.apply(this, arguments); };
    const dl = dieOrLeave;
    dieOrLeave = function (o, zone) { if (shielded(o) && o.whoSacMark) { o.whoSacMark = false; log(`${o.card.name} can't be sacrificed by a triggered ability (The Master, Multiplied).`); return; } return dl.apply(this, arguments); };
    const f0 = fire;
    fire = function (ev, ctx) { if (ev === 'sacrificed' && ctx && ctx.o && shielded(ctx.o)) ctx.o.whoSacMark = true; return f0.apply(this, arguments); };
}
// ---- The Master, Mesmerist ----
CMD.who_mesmerist = function (P, e, t, src) { const x = t && t.o; if (!x || !onBf(x.uid) || x.owner === P.i || pow(x) > pow(src)) return; if (!x.tkw.includes('skulk')) x.tkw.push('skulk'); goad(x, P.i, mkUntilNext(P)); log(`${x.card.name} gains skulk until end of turn and is goaded.`); };
// ---- Rassilon: exile the top card each upkeep, play it; conspire on noncreature spells cast from exile ----
CMD.who_rassilon = function (P, e, t, src) {
    P.life -= 2; log(`${P.name} ${you(P) ? 'lose' : 'loses'} 2 life.`);
    const c = P.library.pop(); if (!c) return; c.whoRass = true; c.playUntil = 1e9; P.exile.push(c); log(`${P.name} ${you(P) ? 'exile' : 'exiles'} ${c.card.name} (they may play it for as long as it remains exiled).`);
};
{
    const el = extraLandZones;
    extraLandZones = function (P) { const out = el.apply(this, arguments); P.exile.forEach(c => { if (c.whoRass && Rx(c).kind === 'land' && !out.includes(c)) out.push(c); }); return out; };
    const cs = castSpell;
    castSpell = async function (P, o) {
        const fromEx = P.exile.includes(o) && Rx(o).kind !== 'creature' && Rx(o).kind !== 'land' && P.bf.some(x => Rx(x).whoRassilonConspire && !lostAbilities(x));
        if (fromEx) {
            const cols = o.card.colors || [];
            const ok = P.bf.filter(x => isCreature(x) && !x.tapped && (x.card.colors || []).some(c => cols.includes(c)));
            if (ok.length >= 2 && (whoHuman(P) ? await askYes(P, `Conspire: tap two untapped creatures that share a color with ${o.card.name} to copy it?`, { card: o.card }) : true)) {
                const pair = whoHuman(P) ? await whoPickMany(P, ok, 2, `Conspire: tap two untapped creatures that share a color with ${o.card.name}`) : ok.slice(0, 2);
                if (pair.length === 2) { pair.forEach(x => { x.tapped = true; }); o.whoCopyN = 1; log(`${P.name} ${you(P) ? 'conspire' : 'conspires'} (${pair.map(x => x.card.name).join(' and ')}).`); }
            }
        }
        return cs.apply(this, arguments);
    };
}
// replicate / conspire: "when you cast this spell, copy it" is a triggered ability that goes on the stack above the spell
{
    const f0 = fire;
    fire = function (ev, ctx) {
        if (G && ev === 'cast' && ctx && ctx.o && ctx.o.whoCopyN > 0) { const n = ctx.o.whoCopyN; ctx.o.whoCopyN = 0; (G.trigQ = G.trigQ || []).push({ P: ctx.P, o: ctx.o, effects: [cmd('who_castCopies', { n })] }); }
        return f0.apply(this, arguments);
    };
}
CMD.who_castCopies = async function (P, e, t, src) {
    const it = G.stack.find(x => x.kind === 'spell' && x.o === src); if (!it) return;
    for (let k = 0; k < (e.n || 1); k++) await copySpellItem(P, it, { retarget: true });
    log(`${P.name} ${you(P) ? 'copy' : 'copies'} ${src.card.name} ${e.n > 1 ? e.n + ' times' : ''}.`.replace(/ \./, '.'));
};
// ---- The Master, Gallifrey's End ----
CMD.who_gallifreysEnd = async function (P, e, t, src) {
    const c = (src.whoDiedQ || []).shift(); if (!c) return;
    const X = G.players.find(Y => Y.gy.includes(c)); if (!X) return;
    if (whoHuman(P) && !(await askYes(P, `${src.card.name}: exile ${c.card.name}?`, { card: c.card }))) return;
    pull(X.gy, c); X.exile.push(c); log(`${c.card.name} is exiled.`);
    const fs = foes(P); if (!fs.length) return; const mx = Math.max(...fs.map(f => f.life)); const cand = fs.filter(f => f.life === mx);
    const F = cand.length > 1 && whoHuman(P) ? cand[await askMode(P, `${src.card.name}: choose an opponent with the most life`, cand.map(f => f.name))] : cand[0];
    await whoVillain(P, F, src,
        { label: `${F.name} loses 4 life`, bad: V => (V.life <= 6 ? 99 : 4), run: async V => { V.life -= 4; log(`${V.name} ${you(V) ? 'lose' : 'loses'} 4 life.`); } },
        { label: `${P.name} creates a token that's a copy of ${c.card.name}`, bad: () => 5, run: async () => { tokenCopyOf(P, c.card); } });
};
// ---- The Beast, Deathless Prince ----
CMD.who_beast = function (P, e, t, src) { if (!onBf(src.uid)) return; src.tapped = false; drawCards(P, 1); log(`${src.card.name} untaps.`); };
// ---- The Rani: Mark of the Rani ----
PRE_CMD.who_raniMark = async (P, src) => { const pool = allPerms().filter(x => x !== src && isCreature(x)); return whoHuman(P) ? await pickCard(P, pool, `${src.card.name}: another target creature`, { required: true }) : null; };
AI_PRE.who_raniMark = (P, src) => { const pool = allPerms().filter(x => x !== src && isCreature(x)); const own = pool.filter(x => x.owner === P.i).sort((a, b) => creatureValue(a) - creatureValue(b))[0]; return own || null; };
CMD.who_raniMark = function (P, e, t, src) {
    const host = ltPre('who_raniMark'); if (!host || !onBf(host.uid) || host === src) return; G.whoRani = true;
    const card = { id: `token-mark-${uidSeq}`, name: 'Mark of the Rani', fullName: 'Mark of the Rani token', cost: '', cmc: 0, type: 'Token Enchantment \u2014 Aura', text: 'Enchant creature\nEnchanted creature gets +2/+2.', colors: ['R'], ci: ['R'], img: null, set: 'who' };
    const tok = makeObj(card, P.i, { token: true }); tok.attachedTo = host.uid; P.bf.push(tok); permVer++;
    log(`${P.name} ${you(P) ? 'create' : 'creates'} a Mark of the Rani token attached to ${host.card.name}.`); fire('enters', { o: tok }); tokenMade(P);
};
CMD.who_investigate = function (P, e, t, src) { whoInvestigate(P, 1); };
// ---- Sycorax Commander, Cult of Skaro, Dalek Emperor ----
CMD.who_sycorax = async function (P, e, t, src) {
    for (const F of foes(P)) await whoVillain(P, F, src,
        { label: `${F.name} discards their hand, then draws that many cards minus one`, bad: V => (V.hand.length ? 1 : 0), run: async V => { const n = V.hand.length; V.gy.push(...V.hand.splice(0)); V.discardTurn = G.turn; drawCards(V, Math.max(0, n - 1)); } },
        { label: `${src.card.name} deals damage to ${F.name} equal to the number of cards in their hand`, bad: V => V.hand.length, run: async V => { damage(V, V.hand.length, src); } });
};
CMD.who_skaro = function (P, e, t, src) {
    const m = Math.floor(grand() * 4);
    if (m === 0) { P.bf.filter(x => isCreature(x) && /\bArtifact\b/.test(x.card.type)).forEach(x => putCounters(x, 1, P)); log(`Thay: a +1/+1 counter on each artifact creature.`); }
    else if (m === 1) { drawCards(P, 2); log('Caan: draw two cards.'); }
    else if (m === 2) { otcMakeTok(P, whoDalek()); log('Sec: a Dalek token.'); }
    else foes(P).forEach(F => { F.life -= 4; log(`Jast: ${F.name} ${you(F) ? 'lose' : 'loses'} 4 life.`); });
};
CMD.who_emperor = async function (P, e, t, src) {
    if (G.active !== P.i) return;
    for (const F of foes(P)) await whoVillain(P, F, src,
        { label: `${F.name} sacrifices a creature of their choice`, bad: V => { const c = V.bf.filter(isCreature).sort((a, b) => creatureValue(a) - creatureValue(b))[0]; return c ? creatureValue(c) : 0; }, run: async V => { await whoEdict(V, () => true, src); } },
        { label: `${P.name} creates a 3/3 black Dalek artifact creature token with menace`, bad: () => 4, run: async () => { otcMakeTok(P, whoDalek()); } });
};
// ---- Ashad: casualty 2 on the first nonlegendary artifact spell each turn ----
{
    const cg = ncCasualtyGrant;
    ncCasualtyGrant = function (P, o) {
        const r = cg.apply(this, arguments); if (r) return r;
        if (o && /\bArtifact\b/.test(o.card.type) && !/\bLegendary\b/.test(o.card.type) && (P.whoArtTurn !== G.turn) && P.bf.some(x => Rx(x).whoAshad && !lostAbilities(x))) { P.whoArtTurn = G.turn; return 2; }
        return 0;
    };
}
// ---- Blink ----
CMD.who_blink1 = function (P, e, t, src) {
    const x = t && t.o; if (!x || !onBf(x.uid)) return; const X = G.players[x.realOwner !== undefined ? x.realOwner : x.owner];
    pull(G.players[x.owner].bf, x); if (!x.token) { if (x.fdCard) { x.card = x.fdCard; delete x.fdCard; } x.owner = X.i; X.library.push(x); shuffle(X.library); }
    log(`${x.card.name} is shuffled into ${X.name}'s library.`); whoInvestigate(X, 1);
};
CMD.who_blink2 = function (P, e, t, src) { otcMakeTok(P, otcTokCard('Alien Angel', 'Artifact Creature \u2014 Alien Angel', 2, 2, ['B'], 'First strike, vigilance\nWhenever an opponent casts a creature spell, this creature isn\'t a creature until end of turn.')); };
CMD.who_notCreature = function (P, e, t, src) { if (!onBf(src.uid)) return; src.hgNotCr = G.turn; permVer++; log(`${src.card.name} isn't a creature until end of turn.`); };
// ---- The Master, Formed Anew ----
CMD.who_takeoverExile = async function (P, e, t, src) {
    const pool = P.bf.filter(x => isCreature(x) && !x.token); if (!pool.length) return;
    const c = whoHuman(P) ? await (async () => { if (!(await askYes(P, `${src.card.name}: exile a creature you control and put a takeover counter on it?`, { card: src.card }))) return null; return await pickCard(P, pool, `${src.card.name}: exile a creature you control`, { required: true }) || pool[0]; })() : (creatureValue(pool.slice().sort((a, b) => creatureValue(b) - creatureValue(a))[0]) > 5 ? pool.slice().sort((a, b) => creatureValue(b) - creatureValue(a))[0] : null);
    if (!c) return;
    leaveBattlefield(c, 'exile'); const X = G.players[c.realOwner !== undefined ? c.realOwner : c.owner]; if (X.exile.includes(c)) { c.ctr = c.ctr || {}; c.ctr.takeover = 1; log(`${c.card.name} is exiled with a takeover counter on it.`); }
};
{
    const ea = enterAsCopy;
    enterAsCopy = async function (P, o, cl) {
        if (cl && cl.whoTakeover) {
            const pool = G.players.flatMap(X => X.exile.filter(c => c.ctr && c.ctr.takeover > 0 && /\bCreature\b/.test(c.card.type)));
            if (!pool.length) return;
            const pick = whoHuman(P) ? await pickCard(P, pool, `${o.card.name}: enter as a copy of a creature card in exile with a takeover counter`, {}) : pool.slice().sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
            if (!pick) return;
            o.copyOf = o.card; o.card = { ...pick.card, id: `${pick.card.id}-copy${uidSeq++}` }; log(`${o.copyOf.name} enters as a copy of ${pick.card.name}.`);
            return;
        }
        return ea.apply(this, arguments);
    };
}
// ---- Cybermen Squadron (myriad for nonlegendary artifact creatures), Cyberman Patrol (afflict 3), Cybership ----
const whoMyriadOn = o => !!o && ((has(o, 'myriad')) || (!/\bLegendary\b/.test(o.card.type) && /\bArtifact\b/.test(o.card.type) && G.players[o.owner].bf.some(x => Rx(x).whoSquadron && !lostAbilities(x))));
{
    const f0 = fire;
    fire = function (ev, ctx) {
        if (G && ev === 'attacks' && ctx && ctx.list) {
            ctx.list.filter(a => a && onBf(a.uid) && whoMyriadOn(a) && a.tdMyriad !== G.turn && !a.token_myriad).forEach(a => { (G.trigQ = G.trigQ || []).push({ P: G.players[a.owner], o: a, effects: [cmd('who_myriad')] }); });
        }
        if (G && ev === 'blocked' && ctx && ctx.o && /\bArtifact\b/.test(ctx.o.card.type) && isCreature(ctx.o)) {
            const P = G.players[ctx.o.owner];
            if (P && P.bf.some(a => Rx(a).whoAfflict && !lostAbilities(a))) { const D = atkDef(ctx.o); if (D && !D.out) { D.life -= 3; log(`${D.name} ${you(D) ? 'lose' : 'loses'} 3 life (afflict 3, ${ctx.o.card.name}).`); f0.call(this, 'loseLife', { P: D, n: 3 }); } }
        }
        return f0.apply(this, arguments);
    };
}
CMD.who_myriad = function (P, e, t, src) {
    if (!onBf(src.uid)) return; const D = atkDef(src);
    foes(P).filter(F => F !== D && !F.out).forEach(F => { const tok = tokenCopyOf(P, { ...src.card }, { tapped: true }); tok.atkTo = F.i; if (G.attackers && !G.attackers.includes(tok.uid)) G.attackers.push(tok.uid); tok.exileAtEnd = G.turn; tok.token_myriad = true; });
};
CMD.who_cybership = function (P, e, t, src) {
    const i = (src.whoHitQ || []).shift(); const X = i !== undefined ? G.players[i] : null; if (!X) return;
    for (let k = 0; k < 2; k++) { const c = X.library.pop(); if (!c) break; c.realOwner = X.i; whoPutCyberman(P, c, false); }
};
// ---- The Sound of Drums: double combat damage; Mark of the Rani / Sound of Drums goad (see isGoaded above) ----
{
    const cd = combatDamage;
    combatDamage = function () { G.whoCombat = true; try { return cd.apply(this, arguments); } finally { G.whoCombat = false; } };
    const dm = damage;
    damage = function (target, n, src) {
        if (G && G.whoCombat && src && src.card && n > 0 && whoOn('whoDrumsDouble') && allPerms().some(a => a.attachedTo === src.uid && Rx(a).whoDrumsDouble && !lostAbilities(a))) n *= 2;
        return dm.call(this, target, n, src);
    };
}
// ---- Lavaclaw Reaches, Renegade Silent, Zygon Infiltrator, Don't Blink ----
CMD.who_lavaclaw = function (P, e, t, src) {
    ttAnimate(src, 2, 2, ['Elemental'], [], ['B', 'R']);
    src.card = { ...src.card, text: `${src.card.text || ''}\n{X}: ${src.card.name} gets +X/+0 until end of turn.`.trim() }; permVer++;
    log(`${src.card.name} becomes a 2/2 black and red Elemental creature until end of turn.`);
};
CMD.who_renegade = function (P, e, t, src) {
    if (!onBf(src.uid)) return; const pool = foes(P).flatMap(F => F.bf.filter(isCreature));
    const x = pool.length ? (whoHuman(P) ? null : pool.sort((a, b) => creatureValue(b) - creatureValue(a))[0]) : null;
    const pick = whoHuman(P) && pool.length ? pickCard(P, pool, `${src.card.name}: goad up to one target creature you don't control`, {}) : Promise.resolve(x);
    return pick.then(c => { if (c) goad(c, P.i, mkUntilNext(P)); putCounters(src, 1, P); phaseOut(src); });
};
CMD.who_zygon = function (P, e, t, src) {
    const x = t && t.o; if (!x || x === src || !onBf(x.uid) || !onBf(src.uid)) return;
    x.tapped = true; addNamedCounter(x, 'stun', 1); G.whoZygOn = true; src.whoZyg = x.uid; whoBecomeCopy(src, x.card); log(`${src.copyOf.name} becomes a copy of ${x.card.name} for as long as it remains tapped.`);
};
{
    const sb = sba;
    sba = function () {
        try { if (G && G.whoZygOn) allPerms().forEach(o => { if (o.whoZyg !== undefined) { const t = onBf(o.whoZyg); if (!t || !t.tapped) { if (o.copyOf) { o.card = o.copyOf; delete o.copyOf; } delete o.whoZyg; permVer++; } } }); } catch (er) { }
        return sb.apply(this, arguments);
    };
}
CMD.who_dontBlink = function (P, e, t, src) { G.whoDontBlink = G.turn; log(`Until end of turn, creatures that would enter from exile are shuffled into their owners' libraries instead.`); };
{
    const pob = putOntoBattlefield;
    putOntoBattlefield = function (P, o, tapped) {
        if (G && G.whoDontBlink === G.turn && o && /\bCreature\b/.test(o.card.type) && (G.players.some(X => X.exile.includes(o)) || o.castFromExileNow)) { const X = G.players[o.realOwner !== undefined ? o.realOwner : o.owner]; pull(X.exile, o); X.library.push(o); shuffle(X.library); log(`${o.card.name} is shuffled into ${X.name}'s library instead (Don't Blink).`); return; }
        return pob.apply(this, arguments);
    };
}
// ---- Exterminate!: replicate by tapping untapped Daleks ----
{
    const cs = castSpell;
    castSpell = async function (P, o) {
        let n = 0;
        if (o && Rx(o).whoExterminate && P.hand.includes(o)) {
            const dal = P.bf.filter(x => isCreature(x) && !x.tapped && hasType(x, 'Dalek'));
            if (dal.length) {
                n = whoHuman(P) ? await askNumber(P, `${o.card.name}: tap how many untapped Daleks (replicate)?`, 0, dal.length, 0, { card: o.card }) : Math.min(dal.length, Math.max(0, foes(P).flatMap(F => F.bf.filter(isCreature)).length - 1));
                dal.slice(0, n).forEach(x => { x.tapped = true; });
            }
        }
        if (n > 0) o.whoCopyN = n;
        return cs.apply(this, arguments);
    };
}
// ---- Sontaran General ----
PRE_CMD.who_sontaran = async (P, src) => { const out = []; for (const F of foes(P)) { const pool = F.bf.filter(isCreature); if (!pool.length) continue; const c = whoHuman(P) ? await pickCard(P, pool, `${src.card.name}: goad up to one target creature ${F.name} controls`, {}) : pool.sort((a, b) => creatureValue(b) - creatureValue(a))[0]; if (c) out.push(c); } return out; };
AI_PRE.who_sontaran = (P, src) => foes(P).map(F => F.bf.filter(isCreature).sort((a, b) => creatureValue(b) - creatureValue(a))[0]).filter(Boolean);
CMD.who_sontaran = function (P, e, t, src) { (ltPre('who_sontaran') || []).filter(x => onBf(x.uid)).forEach(x => { goad(x, P.i, mkUntilNext(P)); x.whoNoBlockTurn = G.turn; log(`${x.card.name} is goaded and can't block this turn.`); }); };
{
    const cb = canBlock;
    canBlock = function (b, a) { if (b && b.whoNoBlockTurn === G.turn) return false; return cb.apply(this, arguments); };
}
// ---- Great Intelligence's Plan, Clockwork Droid, Midnight Crusader Shuttle, Laser Screwdriver ----
PRE_CMD.who_gPlan = async (P, src) => { const fs = foes(P); return fs.length > 1 ? fs[await askMode(P, `${src.card.name}: target opponent`, fs.map(f => f.name), { card: src.card })] : fs[0]; };
AI_PRE.who_gPlan = (P, src) => foes(P).slice().sort((a, b) => b.hand.length - a.hand.length)[0];
CMD.who_gPlan = async function (P, e, t, src) {
    drawCards(P, 3); const F = ltPre('who_gPlan') || AI_PRE.who_gPlan(P, src); if (!F) return;
    await whoVillain(P, F, src,
        { label: `${F.name} discards three cards`, bad: V => Math.min(3, V.hand.length) * 2, run: async V => { for (let k = 0; k < 3 && V.hand.length; k++) await voteDiscard(V, src.card.name); } },
        { label: `${P.name} may cast a spell from their hand without paying its mana cost`, bad: () => 5, run: async () => { const pool = P.hand.filter(c => Rx(c).kind !== 'land'); if (!pool.length) return; const c = whoHuman(P) ? await pickCard(P, pool, `${src.card.name}: cast a spell from your hand without paying its mana cost`, {}) : pool.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0]; if (c) await castFreeNow(P, c, P.hand); } });
};
CMD.who_clockwork = async function (P, e, t, src) { if (!onBf(src.uid)) return; if (!src.tkw.includes('unblockable')) src.tkw.push('unblockable'); log(`${src.card.name} can't be blocked this turn.`); await resolveEffects(P, [{ t: 'scry', n: 1 }], null, src); };
CMD.who_crusader = async function (P, e, t, src) {
    const D = atkDef(src); if (!D || D.out) return;
    await whoVillain(P, D, src,
        { label: `${D.name} sacrifices a creature of their choice`, bad: V => { const c = V.bf.filter(isCreature).sort((a, b) => creatureValue(a) - creatureValue(b))[0]; return c ? creatureValue(c) : 0; }, run: async V => { await whoEdict(V, () => true, src); } },
        { label: `${P.name} gains control of a creature of their choice that ${D.name} controls until end of turn`, bad: V => { const c = V.bf.filter(isCreature).sort((a, b) => creatureValue(b) - creatureValue(a))[0]; return c ? creatureValue(c) + 2 : 0; }, run: async V => { const pool = V.bf.filter(isCreature); if (!pool.length) return; const c = whoHuman(P) ? await pickCard(P, pool, `${src.card.name}: choose a creature to gain control of`, { required: true }) || pool[0] : pool.sort((a, b) => creatureValue(b) - creatureValue(a))[0]; if (cbControl(c, P, {})) { c.tapped = true; c.atkTo = V.i; if (G.attackers && !G.attackers.includes(c.uid)) G.attackers.push(c.uid); log(`${c.card.name} is tapped and attacking ${V.name}.`); } } });
};
CMD.who_screwdriver = function (P, e, t, src) { const x = t && t.o; if (!x || !onBf(x.uid)) return; goad(x, P.i, mkUntilNext(P)); };
Object.assign(CMD_SCORE, { who_doomsday: () => 7, who_hunted: P => foes(P).some(F => F.bf.some(isCreature)) ? 6 : 0, who_cyberConversion: () => 4, who_thisIsHow: () => 4, who_mara: () => 6, who_gPlan: () => 7, who_dontBlink: () => 0 });
