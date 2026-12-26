// Spellslinger Duels - Doctor Who Commander deck Blast from the Past (WHO), 2026-12-26. CMD ids start with who_. Rules pack: rules/who1.js. Test: tests/suites/who1.js.
const whoArt = o => /\bArtifact\b/.test(o.card.type);
const whoDoctors = P => P.bf.filter(o => hasType(o, 'Doctor'));
const whoDefenderOf = o => { const i = o.atkTo !== undefined ? o.atkTo : G.defender; return G.players[i] || null; };
function whoPickMany(P, pool, max, prompt) {
    return (async () => { const got = []; for (; got.length < max;) { const l = pool.filter(x => !got.includes(x)); if (!l.length) break; const c = await pickCard(P, l, `${prompt} (${got.length} chosen${max < 99 ? `, up to ${max}` : ''}; skip to stop)`, {}); if (!c) break; got.push(c); } return got; })();
}
function whoInvestigate(P, n = 1) { for (let k = 0; k < n; k++) { makeArtifactToken(P, 'clue'); fire('investigated', { P }); } log(`${P.name} ${you(P) ? 'investigate' : 'investigates'}${n > 1 ? ` ${n} times` : ''}.`); }
// filters
{
    const pm = permMatches;
    permMatches = function (o, f, P) {
        if (f === 'whoTokenNew') return !!o.token && o.whoEntTurn === G.turn;
        if (f === 'whoTimeLordMine') return isCreature(o) && hasType(o, 'Time Lord') && o.owner === P.i;
        if (f === 'whoOppNontokenCreature') return isCreature(o) && !o.token && o.owner !== P.i;
        return pm.apply(this, arguments);
    };
    const wm = wipeMatches;
    wipeMatches = function (o, what, P) {
        if (what === 'tokens') return !!o.token;
        if (what === 'nonland nontoken permanents') return !/\bLand\b/.test(o.card.type) && !o.token;
        return wm.apply(this, arguments);
    };
}
// ---- The Fourth Doctor: historic lands and spells from the top of the library, once each turn; Food when you do ----
const whoTopOn = P => !!G && P.whoTopTurn !== G.turn && P.bf.some(x => Rx(x).whoTop && !lostAbilities(x));
const whoTopOk = (P, o) => !!o && P.library[P.library.length - 1] === o && whoIsHistoric(o) && whoTopOn(P);
{
    const sf = svForgeOk;
    svForgeOk = function (P, o) { if (whoTopOk(P, o) && Rx(o).kind !== 'land') return true; return sf.apply(this, arguments); };
    const el = extraLandZones;
    extraLandZones = function (P) { const out = el.apply(this, arguments); const top = P.library[P.library.length - 1]; if (top && Rx(top).kind === 'land' && whoTopOk(P, top) && !out.includes(top)) out.push(top); return out; };
    const cs = castSpell;
    castSpell = async function (P, o) {
        const top = P.library[P.library.length - 1] === o && whoTopOk(P, o) && !topCastOk(P, o) ? o : null;
        const r = await cs.apply(this, arguments);
        if (top && !P.library.includes(top)) { P.whoTopTurn = G.turn; makeArtifactToken(P, 'food'); log(`${P.name} ${you(P) ? 'create' : 'creates'} a Food token (Would You Like A...?).`); }
        return r;
    };
    const pl = playLand;
    playLand = async function (P, o) {
        const top = P.library[P.library.length - 1] === o && whoTopOk(P, o) ? o : null;
        const r = await pl.apply(this, arguments);
        if (top && !P.library.includes(top)) { P.whoTopTurn = G.turn; makeArtifactToken(P, 'food'); log(`${P.name} ${you(P) ? 'create' : 'creates'} a Food token (Would You Like A...?).`); }
        return r;
    };
}
// ---- The Eighth Doctor: a historic land or permanent spell from the graveyard once each turn; exiled if it would leave ----
const whoEighthOn = P => !!G && P.whoEighthTurn !== G.turn && P.bf.some(x => Rx(x).whoEighth && !lostAbilities(x));
const whoEighthOk = (P, o) => !!o && P.gy.includes(o) && whoIsHistoric(o) && whoEighthOn(P) && (Rx(o).kind === 'land' || ['creature', 'artifact', 'enchantment', 'planeswalker', 'battle'].includes(Rx(o).kind));
{
    const gc = gyCastOk;
    gyCastOk = function (P, o) { if (whoEighthOk(P, o) && Rx(o).kind !== 'land') return true; return gc.apply(this, arguments); };
    const el = extraLandZones;
    extraLandZones = function (P) { const out = el.apply(this, arguments); P.gy.forEach(c => { if (Rx(c).kind === 'land' && whoEighthOk(P, c) && !out.includes(c)) out.push(c); }); return out; };
    const cs = castSpell;
    castSpell = async function (P, o) {
        const fromGy = P.gy.includes(o) && whoEighthOk(P, o) && !(Rx(o).flashback);
        const r = await cs.apply(this, arguments);
        if (fromGy && !P.gy.includes(o)) { P.whoEighthTurn = G.turn; o.cbExileLeave = true; log(`${o.card.name} gains "if it would leave the battlefield, exile it instead".`); }
        return r;
    };
    const pl = playLand;
    playLand = async function (P, o) {
        const fromGy = P.gy.includes(o) && whoEighthOk(P, o);
        const r = await pl.apply(this, arguments);
        if (fromGy && !P.gy.includes(o)) { P.whoEighthTurn = G.turn; o.cbExileLeave = true; log(`${o.card.name} gains "if it would leave the battlefield, exile it instead".`); }
        return r;
    };
}
// ---- Jo Grant: each historic card in your hand has cycling {2}{W} ----
const whoJoOn = (P, o) => !!G && !!o && P.hand.includes(o) && whoIsHistoric(o) && !Rx(o).cycling && P.bf.some(x => Rx(x).whoJo && !lostAbilities(x));
{
    const cc = canCycle;
    canCycle = function (P, o) { if (!whoJoOn(P, o)) return cc.apply(this, arguments); const R = Rx(o); R.cycling = parseCost('{2}{W}'); try { return cc.apply(this, arguments); } finally { delete R.cycling; } };
    const cy = cycle;
    cycle = async function (P, o) { if (!whoJoOn(P, o)) return cy.apply(this, arguments); const R = Rx(o); R.cycling = parseCost('{2}{W}'); try { return await cy.apply(this, arguments); } finally { delete R.cycling; } };
}
// ---- Barbara Wright (read ahead), Ian Chesterton (replicate), Peri Brown (convoke) ----
const whoReadAheadOn = P => !!G && P.bf.some(x => Rx(x).whoReadAhead && !lostAbilities(x));
{
    const rc = repCostOf;
    repCostOf = function (P, o) {
        const r = rc.apply(this, arguments); if (r) return r;
        if (Rx(o).saga && P.bf.some(x => Rx(x).whoReplicateSaga && !lostAbilities(x)) && Rx(o).cost) return Rx(o).cost;
        return null;
    };
    const hc = hasConvoke;
    hasConvoke = function (o) {
        if (hc.apply(this, arguments)) return true;
        const P = G && o && G.players[o.owner];
        return !!P && whoIsHistoric(o) && whoHistCount(P) === 0 && P.bf.some(x => Rx(x).whoPeri && !lostAbilities(x));
    };
}
// ---- Cast restrictions: Twice Upon a Time (two or more Doctors) ----
{
    const cn = canCastNow;
    canCastNow = function (P, o) {
        if (o && Rx(o).whoDoctors2 && (!o.front || o.card === o.front) && o.castAs !== 'adventure' && whoDoctors(P).length < 2) return false;
        return cn.apply(this, arguments);
    };
}
// ---- Second Doctor: no maximum hand size ----
{
    const mh = maxHandSize;
    maxHandSize = function (P) { if (G && allPerms().some(x => Rx(x).whoNoMax && !lostAbilities(x))) return Infinity; return mh.apply(this, arguments); };
    const cb = cmdBarredFrom;
    cmdBarredFrom = function (o, i) {
        const X = G && G.players[o.owner];
        if (X && X.whoNoAtk && X.whoNoAtk[i] !== undefined) {
            const arm = X.whoNoAtk[i];
            if (G.active === X.i && G.turn > arm) { if (X.whoNoAtkOn === undefined || X.whoNoAtkOn < arm) X.whoNoAtkOn = G.turn; if (X.whoNoAtkOn === G.turn) return true; }
        }
        return cb.apply(this, arguments);
    };
}
// ---- Third Doctor: +1/+1 per noncreature token; Ace's Baseball Bat ----
const whoBatHas = o => !!G && !!o && !!G.attackers && G.attackers.includes(o.uid) && allPerms().some(a => a.attachedTo === o.uid && Rx(a).whoBat && !lostAbilities(a));
{
    const sb = staticBuffs;
    staticBuffs = function (o) {
        const b = sb.apply(this, arguments);
        if (!G || !o || !o.card) return b;
        if (Rx(o).whoThird && !lostAbilities(o) && isCreature(o)) { const n = G.players[o.owner].bf.filter(x => x.token && !isCreature(x)).length; b.p += n; b.q += n; }
        return b;
    };
    // Ace's Baseball Bat: an attacker with the bat must be blocked by a Dalek if able
    const fm = fixMenace;
    fixMenace = function () {
        const r = fm.apply(this, arguments);
        try {
            if (G && G.attackers && G.blocks) G.attackers.map(onBf).filter(a => a && allPerms().some(x => x.attachedTo === a.uid && Rx(x).whoBat && !lostAbilities(x))).forEach(atk => {
                const D = G.players[G.defender] || opp(G.players[atk.owner]); if (!D) return;
                const bl = G.blocks[atk.uid] || [];
                if (bl.some(uid => { const b = onBf(uid); return b && hasType(b, 'Dalek'); })) return;
                const used = new Set(Object.values(G.blocks).flat());
                const dal = D.bf.find(b => isCreature(b) && hasType(b, 'Dalek') && !b.tapped && !used.has(b.uid) && canBlock(b, atk));
                if (dal) { (G.blocks[atk.uid] = G.blocks[atk.uid] || []).push(dal.uid); log(`${dal.card.name} must block ${atk.card.name}.`); }
            });
        } catch (er) { }
        return r;
    };
}
// ---- goaded for as long as a source remains on the battlefield (The War Games) ----
{
    const ig = isGoaded;
    isGoaded = function (o) { if (o && o.whoGoadSrc && !onBf(o.whoGoadSrc.uid)) { delete o.goaded; delete o.whoGoadSrc; } return ig.apply(this, arguments); };
}
// ---- Time Lord Regeneration: "when this creature dies, reveal until a Time Lord creature card ..." ----
{
    const f0 = fire;
    fire = function (ev, ctx) {
        if (ev === 'dies' && ctx && ctx.o && ctx.o.whoRegen === G.turn && !ctx.o.whoRegenDone) {
            ctx.o.whoRegenDone = true; (G.trigQ = G.trigQ || []).push({ P: G.players[ctx.o.owner], o: ctx.o, effects: [cmd('who_regenReturn')] });
        }
        if (ev === 'hitPlayer' && G.whoSalamander === G.turn && ctx && ctx.src && hasType(ctx.src, 'Salamander') && ctx.n > 0 && ctx.hit && ctx.hit.length) {
            (G.trigQ = G.trigQ || []).push({ P: G.players[ctx.src.owner], o: ctx.src, effects: [cmd('who_salamanderHit', { n: ctx.n, hitI: ctx.hit[0].i })] });
        }
        return f0.apply(this, arguments);
    };
}
// ================= CMDs =================
CMD.who_romana = function (P, e, t, src) { if (!t || !t.o || !t.o.token) return; tokenCopyOf(P, t.o.card, { tapped: true }); };
CMD.who_nyssa = async function (P, e, t, src) {
    const arts = P.bf.filter(whoArt);
    if (!arts.length) return;
    const foesUntapped = foes(P).flatMap(F => F.bf.filter(x => isCreature(x) && !x.tapped));
    let chosen = [];
    if (whoHuman(P)) chosen = await whoPickMany(P, arts, 99, `${src.card.name}: sacrifice any number of artifacts`);
    else if (foesUntapped.length) chosen = arts.filter(x => x.token || permValue(x) < 3).sort((a, b) => permValue(a) - permValue(b)).slice(0, Math.min(2, foesUntapped.length));
    if (!chosen.length) return;
    chosen.forEach(a => { log(`${P.name} ${you(P) ? 'sacrifice' : 'sacrifices'} ${a.card.name}.`); fire('sacrificed', { o: a }); dieOrLeave(a, 'gy'); });
    const n = chosen.length;
    const creatures = allPerms().filter(x => isCreature(x) && !has(x, 'hexproof') && !has(x, 'shroud') || (isCreature(x) && x.owner === P.i));
    let tg = [];
    if (whoHuman(P)) tg = await whoPickMany(P, creatures.filter(x => !x.tapped), n, `${src.card.name}: tap up to ${n} target creatures`);
    else tg = creatures.filter(x => x.owner !== P.i && !x.tapped).sort((a, b) => creatureValue(b) - creatureValue(a)).slice(0, n);
    tg.slice(0, n).forEach(x => { x.tapped = true; log(`${x.card.name} becomes tapped.`); });
    drawCards(P, n);
};
CMD.who_ace = async function (P, e, t, src) {
    if (!onBf(src.uid)) return;
    const arts = P.bf.filter(whoArt);
    if (!arts.length) return;
    const D = whoDefenderOf(src);
    const foesC = D ? D.bf.filter(x => isCreature(x) && !has(x, 'hexproof') && !has(x, 'shroud')) : [];
    let art = null, tg = null;
    if (whoHuman(P)) {
        if (!(await askYes(P, `${src.card.name}: sacrifice an artifact for Nitro-9?`, { card: src.card }))) return;
        art = await pickCard(P, arts, `${src.card.name}: sacrifice an artifact`, { required: true }) || arts[0];
    } else {
        const cheap = arts.filter(x => x.token || permValue(x) < 3).sort((a, b) => permValue(a) - permValue(b))[0];
        const win = foesC.find(x => pow(src) + 1 >= tou(x) && pow(x) < tou(src) + 1);
        if (!cheap || !win) return;
        art = cheap; tg = win;
    }
    log(`${P.name} ${you(P) ? 'sacrifice' : 'sacrifices'} ${art.card.name}.`); fire('sacrificed', { o: art }); dieOrLeave(art, 'gy');
    putCounters(src, 1, P);
    if (whoHuman(P) && foesC.length) tg = await pickCard(P, foesC, `${src.card.name} fights up to one target creature`, {});
    if (tg && onBf(tg.uid) && onBf(src.uid)) await applyEffect(P, { t: 'fight', self: true }, { o: tg }, src);
};
CMD.who_jamie = function (P, e, t, src) { const c = ltCastSpell(P); const x = c ? (c.card.cmc || 0) : 0; if (!x || !onBf(src.uid)) return; src.tp += x; src.tq += x; permVer++; log(`${src.card.name} gets +${x}/+${x} until end of turn.`); };
CMD.who_second = async function (P, e, t, src) {
    for (const X of G.players.filter(y => !y.out)) {
        let yes;
        if (whoHuman(X)) yes = await askYes(X, `${src.card.name}: draw a card?${X !== P ? ` (you can't attack ${P.name} or their permanents during your next turn)` : ''}`, { card: src.card });
        else yes = X === P ? true : X.library.length > 10 && opp(X) !== P && X.life > 10 ? true : (X.isAI && foes(X).length >= 1 && P.life > 0 && X.hand.length < 4);
        if (!yes) continue;
        drawCards(X, 1);
        if (X !== P) { X.whoNoAtk = X.whoNoAtk || {}; X.whoNoAtk[P.i] = G.turn; log(`${X.name} can't attack ${P.name} or their permanents during their next turn.`); }
    }
};
CMD.who_third = async function (P, e, t, src) {
    let kind = 'treasure';
    if (whoHuman(P)) kind = ['clue', 'food', 'treasure'][await askMode(P, `${src.card.name}: create your choice of a token`, ['Clue', 'Food', 'Treasure'], { card: src.card })];
    else kind = P.hand.length < 3 ? 'clue' : 'treasure';
    makeArtifactToken(P, kind); if (kind === 'clue') fire('investigated', { P });
};
CMD.who_sixthCopy = async function (P, e, t, src) {
    const c = ltCastSpell(P); if (!c) return;
    const item = G.stack.find(it => it.kind === 'spell' && it.o === c); if (!item) return;
    if (['instant', 'sorcery'].includes(Rx(c).kind)) { await copySpellItem(P, item, { retarget: true }); return; }
    G.stack.push({ id: stackSeq++, kind: 'trigger', o: c, P, target: null, effects: [{ t: 'cmd', id: 'who_nonLegCopy' }], name: `${c.card.name} (copy)`, copy: true });
    log(`${P.name} ${you(P) ? 'copy' : 'copies'} ${c.card.name}, except the copy isn't legendary.`);
};
CMD.who_nonLegCopy = function (P, e, t, src) { if (!src || !src.card) return; const base = src.front && src.card === src.front ? src.front : src.card; tokenCopyOf(P, { ...base, type: String(base.type || '').replace(/\bLegendary\s+/, '') }); };
TRIG_FN.who_sixth = (o, ctx) => { if (!TRIG_FN.who_castHistoric(o, ctx)) return false; if (o.whoSixTurn === G.turn) return false; o.whoSixTurn = G.turn; return true; };
CMD.who_seventh = async function (P, e, t, src) {
    const D = whoDefenderOf(src) || foes(P)[0];
    const n = P.bf.filter(whoArt).length;
    let chosen = null;
    if (P.hand.length) chosen = whoHuman(P) ? await pickCard(P, P.hand, `${src.card.name}: choose a card in your hand`, { required: true }) || P.hand[0] : P.hand.slice().sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
    let wrong = false;
    if (chosen) {
        const greater = (chosen.card.cmc || 0) > n;
        let guess;
        if (D && whoHuman(D)) guess = (await askMode(D, `${src.card.name}: is the chosen card's mana value greater than ${n}?`, ['Greater', 'Not greater'], { card: src.card })) === 0;
        else guess = n <= 2;
        wrong = guess !== greater;
        log(`${D ? D.name : 'The defender'} guesses ${guess ? 'greater' : 'not greater'} - ${wrong ? 'wrong' : 'right'}.`);
    }
    let cast = false;
    if (wrong && chosen && Rx(chosen).kind !== 'land') {
        const yes = whoHuman(P) ? await askYes(P, `${src.card.name}: cast ${chosen.card.name} without paying its mana cost?`, { card: chosen.card }) : true;
        if (yes) cast = await castFreeNow(P, chosen, P.hand);
    }
    if (!cast) whoInvestigate(P, 1);
};
CMD.who_punch = async function (P, e, t, src) {
    const pre = ltPre('who_punch'); const x = pre || t && t.o;
    if (!x || !onBf(x.uid) || x === src) return;
    damage(x, 2 * pow(src), src);
};
PRE_CMD.who_punch = async (P, src) => { const pool = allPerms().filter(x => isCreature(x) && x !== src); return whoHuman(P) ? await pickCard(P, pool, `${src.card.name}: choose another target creature`, { required: true }) : null; };
AI_PRE.who_punch = (P, src) => { const pool = allPerms().filter(x => isCreature(x) && x !== src && x.owner !== P.i); const best = pool.filter(x => tou(x) <= 2 * pow(src)).sort((a, b) => creatureValue(b) - creatureValue(a))[0] || pool.sort((a, b) => creatureValue(b) - creatureValue(a))[0]; return best || null; };
PRE_CMD.who_bessie = async (P, src) => { const pool = allPerms().filter(x => isCreature(x) && x !== src && /\bLegendary\b/.test(x.card.type)); return whoHuman(P) ? await pickCard(P, pool, `${src.card.name}: another target legendary creature can't be blocked`, {}) : null; };
AI_PRE.who_bessie = (P, src) => P.bf.filter(x => isCreature(x) && x !== src && /\bLegendary\b/.test(x.card.type) && (G.attackers || []).includes(x.uid))[0] || P.bf.filter(x => isCreature(x) && x !== src && /\bLegendary\b/.test(x.card.type))[0] || null;
CMD.who_bessie = function (P, e, t, src) { const x = ltPre('who_bessie'); if (!x || !onBf(x.uid)) return; if (!x.tkw.includes('unblockable')) x.tkw.push('unblockable'); log(`${x.card.name} can't be blocked this turn.`); };
CMD.who_traverse = function (P, e, t, src) { const n = Math.max(0, ...P.bf.filter(whoIsHistoric).map(x => x.card.cmc || 0)); log(`${src.card.name}: greatest mana value among historic permanents is ${n}.`); if (n) drawCards(P, n); };
CMD.who_fiveDoctors = async function (P, e, t, src) {
    const lib = P.library.filter(c => /\bDoctor\b/.test(c.card.type)), gy = P.gy.filter(c => /\bDoctor\b/.test(c.card.type));
    let searchLib = lib.length > 0;
    if (whoHuman(P) && lib.length) searchLib = await askYes(P, `${src.card.name}: search your library?`, { card: src.card, yes: 'Search the library', no: 'Only the graveyard' });
    const pool = [...(searchLib ? lib : []), ...gy];
    let got = [];
    if (whoHuman(P)) got = await whoPickMany(P, pool, 5, `${src.card.name}: choose Doctor cards`);
    else got = pool.slice().sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0)).slice(0, 5);
    const kicked = !!src.kicked;
    got.forEach(c => {
        if (!P.library.includes(c) && !P.gy.includes(c)) return;
        pull(P.library, c); pull(P.gy, c);
        if (kicked) { if (Rx(c).kind === 'land') { c.sick = false; P.bf.push(c); } else putOntoBattlefield(P, c); } else P.hand.push(c);
    });
    log(`${P.name} ${you(P) ? 'reveal' : 'reveals'} ${got.length ? got.map(c => c.card.name).join(', ') : 'nothing'} and ${kicked ? 'puts them onto the battlefield' : 'puts them into their hand'}.`);
    if (searchLib) { shuffle(P.library); log(`${P.name} ${you(P) ? 'shuffle' : 'shuffles'} their library.`); }
};
CMD.who_regen = function (P, e, t, src) { const x = t && t.o; if (!x || !onBf(x.uid)) return; x.whoRegen = G.turn; x.whoRegenDone = false; log(`${x.card.name} gains "when this creature dies, reveal until a Time Lord creature card" until end of turn.`); };
CMD.who_regenReturn = function (P, e, t, src) {
    const rest = []; let hit = null;
    while (P.library.length) { const c = P.library.pop(); if (/\bCreature\b/.test(c.card.type) && /\bTime Lord\b/.test(c.card.type)) { hit = c; break; } rest.push(c); }
    shuffle(rest); P.library.unshift(...rest);
    log(`${P.name} ${you(P) ? 'reveal' : 'reveals'} ${rest.length + (hit ? 1 : 0)} card${rest.length + (hit ? 1 : 0) === 1 ? '' : 's'} and ${hit ? `puts ${hit.card.name} onto the battlefield` : 'finds no Time Lord creature'}.`);
    if (hit) putOntoBattlefield(P, hit);
};
CMD.who_tardis = async function (P, e, t, src) {
    if (!P.bf.some(x => hasType(x, 'Time Lord'))) return; // intervening "if"
    P.whoNextCascade = G.turn;
    log(`The next spell ${P.name} ${you(P) ? 'cast' : 'casts'} this turn has cascade (planeswalking only happens in a Planechase game).`);
};
// cascade on the next spell this turn: granted through the engine's own flag on the spell as it is cast
{
    const cs = castSpell;
    castSpell = async function (P, o) { if (P.whoNextCascade === G.turn && !o.whoCascaded) { P.whoNextCascade = 0; o.whoCascaded = true; o.otcCascadeGrant = true; } return cs.apply(this, arguments); };
}
CMD.who_reverseCounter = async function (P, e, t, src) {
    const me = G.stack.find(it => it.o === src);
    for (const it of G.stack.slice()) { if (it === me || it.kind !== 'spell' || it.o === src) continue; await applyEffect(P, { t: 'counter' }, { item: it }, src); }
};
CMD.who_reverseSwitch = function (P, e, t, src) { allPerms().filter(isCreature).forEach(o => { o.whoSwitch = (o.whoSwitch === G.turn ? 0 : G.turn); }); permVer++; log(`Each creature's power and toughness are switched until end of turn.`); };
CMD.who_reverseUnblock = function (P, e, t, src) { G.whoNoBlock = G.turn; log(`Creatures can't be blocked this turn.`); };
{
    const cb = canBlock;
    canBlock = function (b, a) { if (G && G.whoNoBlock === G.turn) return false; return cb.apply(this, arguments); };
}
// ---- Sagas ----
{
    PRE_CMD.who_androzani1 = async (P, src) => whoPickMany(P, allPerms().filter(x => isCreature(x) && x.tapped), 2, `${src.card.name}: up to two target tapped creatures`);
    AI_PRE.who_androzani1 = (P, src) => allPerms().filter(x => isCreature(x) && x.tapped && x.owner !== P.i).sort((a, b) => creatureValue(b) - creatureValue(a)).slice(0, 2);
}
CMD.who_androzani1 = function (P, e, t, src) { (ltPre('who_androzani1') || []).filter(x => onBf(x.uid) && x.tapped).forEach(x => { addNamedCounter(x, 'stun', 2); log(`${x.card.name} gets two stun counters.`); }); };
CMD.who_androzani2 = async function (P, e, t, src) {
    for (const o of allPerms().filter(x => !hasType(x, 'Saga'))) {
        const kinds = ecKindsOf(o); if (!kinds.length) continue;
        let kind = kinds[0];
        if (whoHuman(P)) {
            if (kinds.length > 1) kind = kinds[await askMode(P, `${src.card.name}: choose a counter on ${o.card.name}`, kinds, { card: o.card })];
            if (!(await askYes(P, `${src.card.name}: put an additional ${kind} counter on ${o.card.name}?`, { card: o.card }))) continue;
        } else {
            const mine = o.owner === P.i;
            const bad = kind === 'stun' || kind === '-1/-1' || kind === 'time' || kind === 'doom';
            if (mine === bad) continue;
        }
        ecAddKind(o, kind, 1, P);
    }
};
CMD.who_warGames1 = function (P, e, t, src) {
    G.players.filter(X => !X.out).forEach(X => { for (let k = 0; k < 3; k++) { const tok = otcMakeTok(X, otcTokCard('Warrior', 'Creature \u2014 Warrior', 1, 1, ['W'], ''), { tapped: true }); tok.tapped = true; goad(tok, P.i, Infinity); tok.whoGoadSrc = src; } });
    log(`${src.card.name}: each player creates three tapped 1/1 white Warrior tokens, goaded for as long as it remains.`);
};
CMD.who_warGames2 = function (P, e, t, src) { allPerms().filter(x => isCreature(x) && hasType(x, 'Warrior')).forEach(x => putCounters(x, 1, P)); };
CMD.who_warGames4 = async function (P, e, t, src) {
    const mine = P.bf.filter(x => isCreature(x) && !x.token);
    const war = allPerms().filter(x => isCreature(x) && hasType(x, 'Warrior'));
    let pick = null;
    if (whoHuman(P)) { if (mine.length && await askYes(P, `${src.card.name}: exile a nontoken creature you control to exile all Warriors?`, { card: src.card })) pick = await pickCard(P, mine, `${src.card.name}: exile a nontoken creature you control`, { required: true }) || mine[0]; }
    else if (mine.length) { const c = mine.slice().sort((a, b) => creatureValue(a) - creatureValue(b))[0]; const gain = war.filter(x => x.owner !== P.i).reduce((s, x) => s + creatureValue(x), 0) - war.filter(x => x.owner === P.i).reduce((s, x) => s + creatureValue(x), 0) - creatureValue(c); if (gain > 0) pick = c; }
    if (!pick) return;
    leaveBattlefield(pick, 'exile');
    allPerms().filter(x => isCreature(x) && hasType(x, 'Warrior')).forEach(x => leaveBattlefield(x, 'exile'));
    log(`${src.card.name}: all Warriors are exiled.`);
};
VOTE_DEFS.who_trial = { name: 'Trial of a Time Lord', options: [{ key: 'innocent', label: 'Innocent', desc: 'the exiled cards stay exiled' }, { key: 'guilty', label: 'Guilty', desc: 'the owners put the exiled cards on the bottom of their libraries' }],
    value: (k, X, caster, ctx) => { const sag = ctx && ctx.src; const ex = G.players.flatMap(Y => Y.exile.filter(c => sag && c.exiledBy === sag.uid)); const mineEx = ex.filter(c => c.owner === X.i).length; const theirs = ex.length - mineEx; return k === 'guilty' ? (X === caster ? 4 : -4 * mineEx + 0.5 * theirs) : (X === caster ? -1 : 4 * mineEx); } };
CMD.who_trialVote = async function (P, e, t, src) {
    const res = await holdVote(P, src, 'who_trial', { src });
    if (res.counts[1] > res.counts[0]) {
        G.players.forEach(X => X.exile.filter(c => c.exiledBy === src.uid).forEach(c => { pull(X.exile, c); X.library.unshift(c); delete c.exiledBy; log(`${c.card.name} is put on the bottom of ${X.name}'s library.`); }));
    }
};
CMD.who_unearthly = function (P, e, t, src) {
    const rest = []; let hit = null;
    while (P.library.length) { const c = P.library.pop(); const ty = c.card.type || ''; if (/\bDoctor\b/.test(ty) || /\bVehicle\b/.test(ty) || /doctor's companion/i.test(c.card.text || '')) { hit = c; break; } rest.push(c); }
    shuffle(rest); P.library.unshift(...rest);
    log(`${P.name} ${you(P) ? 'reveal' : 'reveals'} ${rest.length + (hit ? 1 : 0)} cards.`);
    if (hit) { P.hand.push(hit); log(`${P.name} ${you(P) ? 'put' : 'puts'} ${hit.card.name} into their hand and the rest on the bottom of their library.`); }
};
CMD.who_seaDevils = function (P, e, t, src) { G.whoSalamander = G.turn; log(`Until end of turn, whenever a Salamander deals combat damage to a player, it deals that much damage to target creature that player controls.`); };
CMD.who_salamanderHit = async function (P, e, t, src) {
    const D = (e && e.hitI !== undefined && G.players[e.hitI]) || foes(P)[0]; if (!D) return;
    const pool = D.bf.filter(x => isCreature(x) && !has(x, 'hexproof') && !has(x, 'shroud'));
    if (!pool.length) return;
    const c = whoHuman(P) ? await pickCard(P, pool, `${src.card.name}: choose a target creature ${D.name} controls`, { required: true }) || pool[0] : pool.sort((a, b) => creatureValue(b) - creatureValue(a))[0];
    damage(c, e.n || 0, src);
};
PRE_CMD.who_fenric1 = async (P, src) => { const out = []; for (const X of G.players.filter(y => !y.out)) { const pool = X.bf.filter(isCreature); if (!pool.length) continue; if (whoHuman(P)) { const c = await pickCard(P, pool, `${src.card.name}: destroy up to one creature ${X.name} controls`, {}); if (c) out.push(c); } } return out; };
AI_PRE.who_fenric1 = (P, src) => foes(P).map(F => F.bf.filter(isCreature).sort((a, b) => creatureValue(b) - creatureValue(a))[0]).filter(x => x && creatureValue(x) >= 3);
CMD.who_fenric1 = function (P, e, t, src) {
    (ltPre('who_fenric1') || []).filter(x => onBf(x.uid)).forEach(x => {
        const X = G.players[x.owner]; destroy(x, src.card.name);
        if (!onBf(x.uid)) { otcMakeTok(X, otcTokCard('Mutant', 'Creature \u2014 Mutant', 3, 3, ['G'], 'Deathtouch')); }
    });
};
PRE_CMD.who_fenric2 = async (P, src) => { const pool = allPerms().filter(x => isCreature(x) && !x.token); return whoHuman(P) ? await pickCard(P, pool, `${src.card.name}: target nontoken creature`, { required: true }) : null; };
AI_PRE.who_fenric2 = (P, src) => { const pool = allPerms().filter(x => isCreature(x) && !x.token && x.owner !== P.i); return pool.sort((a, b) => creatureValue(b) - creatureValue(a))[0] || null; };
CMD.who_fenric2 = function (P, e, t, src) {
    const x = ltPre('who_fenric2'); if (!x || !onBf(x.uid) || x.token) return;
    x.whoFenricOrig = x.whoFenricOrig || x.card;
    x.card = { ...x.card, name: 'Fenric', type: 'Legendary Creature \u2014 Horror', power: '6', toughness: '6', text: '', mana_cost: x.card.mana_cost };
    x.tp = 0; x.tq = 0; permVer++; log(`${x.whoFenricOrig.name} becomes a 6/6 legendary Horror creature named Fenric and loses all abilities.`);
};
PRE_CMD.who_fenric3 = async (P, src) => { const m = allPerms().filter(x => isCreature(x) && hasType(x, 'Mutant')); const f = allPerms().filter(x => isCreature(x) && x.card.name === 'Fenric'); if (!m.length || !f.length) return null; const a = whoHuman(P) ? await pickCard(P, m, `${src.card.name}: target Mutant`, { required: true }) : m[0]; const fl = f.filter(x => x !== a); const b = whoHuman(P) ? await pickCard(P, fl, `${src.card.name}: another target creature named Fenric`, { required: true }) : fl[0]; return a && b ? { a, b } : null; };
AI_PRE.who_fenric3 = (P, src) => { const m = allPerms().filter(x => isCreature(x) && hasType(x, 'Mutant')).sort((a, b) => (x => 0)(a)); const mine = m.filter(x => x.owner === P.i)[0] || m[0]; const f = allPerms().filter(x => isCreature(x) && x.card.name === 'Fenric' && x !== mine); const fo = f.filter(x => x.owner !== P.i)[0] || f[0]; return mine && fo ? { a: mine, b: fo } : null; };
CMD.who_fenric3 = function (P, e, t, src) {
    const p = ltPre('who_fenric3'); if (!p || !onBf(p.a.uid) || !onBf(p.b.uid) || p.a === p.b) return;
    if (!hasType(p.a, 'Mutant') || p.b.card.name !== 'Fenric') return;
    log(`${p.a.card.name} fights ${p.b.card.name}.`); damage(p.b, pow(p.a), p.a); damage(p.a, pow(p.b), p.b); if (typeof p1Fight === 'function') p1Fight(p.a, p.b);
};
CMD.who_gallifreyReturn = function (P, e, t, src) { const ds = P.gy.filter(c => /\bDoctor\b/.test(c.card.type)); ds.forEach(c => { pull(P.gy, c); P.hand.push(c); }); log(`${P.name} ${you(P) ? 'return' : 'returns'} ${ds.length} Doctor card${ds.length === 1 ? '' : 's'} from the graveyard to their hand.`); };
CMD.who_gallifreyUp = async function (P, e, t, src) {
    const pool = P.hand.filter(c => /\bCreature\b/.test(c.card.type) && /\bDoctor\b/.test(c.card.type));
    if (pool.length) { const c = whoHuman(P) ? await pickCard(P, pool, `${src.card.name}: put a Doctor creature card onto the battlefield`, {}) : pool.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0]; if (c) { pull(P.hand, c); putOntoBattlefield(P, c); } }
    const n = whoDoctors(P).length; if (n >= 13) { log(`${P.name} controls ${n} Doctors and wins the game!`); endGame(P.i, `${P.name} controls thirteen or more Doctors (Gallifrey Stands).`); }
};
// Trenzalore Clocktower: a time counter whenever it taps for mana; the activated ability removes twelve
{
    const ts = tapSource;
    tapSource = function (P, s) { const r = ts.apply(this, arguments); try { if (s && s.card && Rx(s).whoClock && s.ctr) { s.ctr.time = (s.ctr.time || 0) + 1; fire('timeAdded', { P, o: s, n: 1 }); } } catch (er) { } return r; };
    const ca = canActivate;
    canActivate = function (P, o, a) { if (a && a.whoClock12) { if ((o.ctr && o.ctr.time || 0) < 12 || !P.bf.some(x => hasType(x, 'Time Lord'))) return false; } return ca.apply(this, arguments); };
    const ac = activate;
    activate = async function (P, o, a) { if (a && a.whoClock12) { o.ctr.time -= 12; fire('timeRemoved', { P, o, n: 12 }); } return ac.apply(this, arguments); };
}
CMD.who_clocktower = function (P, e, t, src) {
    P.library.push(...P.gy.splice(0), ...P.hand.splice(0)); shuffle(P.library); drawCards(P, 7);
    log(`${P.name} ${you(P) ? 'shuffle' : 'shuffles'} their graveyard and hand into their library and ${you(P) ? 'draw' : 'draws'} seven cards.`);
};
CMD.who_cemetery = function (P, e, t, src) { const x = t && t.o; if (!x || !onBf(x.uid)) return; const X = G.players[x.owner]; pull(X.bf, x); if (!x.token) { X.library.push(x); shuffle(X.library); } log(`${x.card.name}'s owner shuffles it into their library.`); };
Object.assign(CMD_SCORE, { who_traverse: P => Math.max(0, ...P.bf.filter(whoIsHistoric).map(x => x.card.cmc || 0)) >= 3 ? 6 : 1, who_fiveDoctors: P => (P.library.filter(c => /\bDoctor\b/.test(c.card.type)).length ? 6 : 0), who_reverseCounter: () => 0, who_reverseSwitch: () => 0, who_reverseUnblock: () => 0, who_regen: () => 0 });
