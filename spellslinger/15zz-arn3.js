// Spellslinger Duels - Arabian Nights, batch 3 (2026-12-25). Rules pack: rules/arn3.js. Test: tests/suites/arn3.js.
// Cards: Eye for an Eye, Cuombajj Witches, Guardian Beast, Oubliette, Ifh-Bíff Efreet, Metamorphosis, Nafs Asp, Aladdin's Lamp,
// City in a Bottle, Pyramids, Desert, Ring of Ma'rûf, Shahrazad.

// ---- City in a Bottle: the names first printed in Arabian Nights (its Mountain was first printed in Alpha) ----
const ARN_NAMES = new Set(("Abu Ja'far|Aladdin|Aladdin's Lamp|Aladdin's Ring|Ali Baba|Ali from Cairo|Army of Allah|Bazaar of Baghdad|Bird Maiden|Bottle of Suleiman|Brass Man|Camel|City in a Bottle|City of Brass|Cuombajj Witches|Cyclone|Dancing Scimitar|Dandân|Desert|Desert Nomads|Desert Twister|Diamond Valley|Drop of Honey|Ebony Horse|El-Hajjâj|Elephant Graveyard|Erg Raiders|Erhnam Djinn|Eye for an Eye|Fishliver Oil|Flying Carpet|Flying Men|Ghazbán Ogre|Giant Tortoise|Guardian Beast|Hasran Ogress|Hurr Jackal|Ifh-Bíff Efreet|Island Fish Jasconius|Island of Wak-Wak|Jandor's Ring|Jandor's Saddlebags|Jeweled Bird|Jihad|Junún Efreet|Juzám Djinn|Khabál Ghoul|King Suleiman|Kird Ape|Library of Alexandria|Magnetic Mountain|Merchant Ship|Metamorphosis|Mijae Djinn|Moorish Cavalry|Nafs Asp|Oasis|Old Man of the Sea|Oubliette|Piety|Pyramids|Repentant Blacksmith|Ring of Ma'rûf|Rukh Egg|Sandals of Abdallah|Sandstorm|Serendib Djinn|Serendib Efreet|Shahrazad|Sindbad|Singing Tree|Sorceress Queen|Stone-Throwing Devils|Unstable Mutation|War Elephant|Wyluli Wolf|Ydwen Efreet").split('|'));
// these checks run constantly: the board is searched for the Bottle and the Beast once per change to it (allPerms() gives a new list then)
const arn3Statics = new WeakMap();
function arn3Board() {
    const list = allPerms();
    let v = arn3Statics.get(list);
    if (!v) arn3Statics.set(list, v = { city: list.filter(a => Rx(a).arnCity || Rx(a).arnCityBan), beasts: list.filter(a => Rx(a).arnGuardian) });
    return v;
}
const arnBottled = o => !!G && !!o && !!o.card && ARN_NAMES.has(o.card.name) && arn3Board().city.some(a => Rx(a).arnCityBan && !lostAbilities(a));

// ---- Guardian Beast ----
const arnGuards = i => arn3Board().beasts.some(b => b.owner === i && !b.tapped && !lostAbilities(b));
const arnGuardable = o => /\bArtifact\b/.test(o.card.type) && !isCreature(o);
const arnGuarded = o => !!G && !!o && !!o.card && onBf(o.uid) && arnGuardable(o) && arnGuards(o.owner);

// ---- Nafs Asp: what a player still owes ----
const arnOwes = i => (G.arnAsp || []).filter(d => d.victim === i);
async function arnAspSettleOne(P, ask) {
    const d = arnOwes(P.i)[0];
    if (!d) return false;
    const plan = planPayment(P, parseCost('{1}'), 0, null, { forType: 'AbilityPay' });
    if (!plan) return false;
    if (ask && lea1Human(P) && !(await askYes(P, `Nafs Asp: pay {1} now, or lose 1 life at your next draw step?`, { yes: 'Pay {1}', no: 'Not now' }))) return false;
    return arnAspPayNow(P);
}
async function arnAspPayNow(P) {
    const i = (G.arnAsp || []).findIndex(d => d.victim === P.i);
    if (i < 0) return false;
    const cost = parseCost('{1}'), opts = { forType: 'AbilityPay' };
    if (manual(P)) { if (!(await humanPay(P, cost, 0, opts, 'Nafs Asp'))) return false; }
    else { const plan = planPayment(P, cost, 0, null, opts); if (!plan) return false; plan.forEach(s => tapSource(P, s)); floatExcess(P, plan); }
    G.arnAsp.splice(i, 1);
    log(`${P.name} ${you(P) ? 'pay' : 'pays'} {1} for Nafs Asp's bite.`);
    renderGame();
    return true;
}
async function arnAspDrawStep(P) {
    while (arnOwes(P.i).length && await arnAspSettleOne(P, true)) { /* one bite at a time */ }
    const n = arnOwes(P.i).length;
    if (!n) return;
    G.arnAsp = G.arnAsp.filter(d => d.victim !== P.i);
    log(`${P.name} ${you(P) ? 'lose' : 'loses'} ${n} life (Nafs Asp).`);
    P.life -= n; P.lostTurn = G.turn; sba();
}

// ---- Aladdin's Lamp: the replaced draw ----
const arnLamps = P => (P.arnLamp || []).filter(l => l.turn === G.turn);
function arnLampLook(P, x, keep) {
    const top = P.library.splice(Math.max(0, P.library.length - x));
    const rest = top.filter(c => c !== keep);
    shuffle(rest);
    P.library.unshift(...rest);
    P.library.push(keep);
    log(`${P.name} ${you(P) ? 'look' : 'looks'} at the top ${top.length} card${top.length === 1 ? '' : 's'} and ${you(P) ? 'put' : 'puts'} ${rest.length} on the bottom (Aladdin's Lamp).`);
}
const arnLampBest = (P, top) => top.slice().sort((a, b) => aiKeepValue(P, b) - aiKeepValue(P, a))[0];
let arnDrawFn = null, arnFlushing = false;
async function arnFlushDraws() {
    if (arnFlushing || !G || !(G.arnDraws || []).length) return;
    arnFlushing = true;
    try {
        while (G.arnDraws.length && !G.over) {
            const d = G.arnDraws.shift(), P = d.P;
            const armed = arnLamps(P), ring = armed.find(l => l.ring);
            // two replacements for one draw: the player picks which applies (the Ring takes the draw away, so the Lamp then waits for the next one)
            const ringFirst = !!ring && (armed.length === 1 || await askYes(P, 'Apply Ring of Ma\'rûf to this draw? (No: Aladdin\'s Lamp first)', { yes: 'Ring', no: 'Lamp first' }));
            for (const l of ringFirst ? [] : armed.filter(x => !x.ring)) {
                P.arnLamp.splice(P.arnLamp.indexOf(l), 1);
                if (!P.library.length) continue;
                const top = P.library.slice(Math.max(0, P.library.length - l.x)).reverse();
                const keep = (await pickCard(P, top, 'Aladdin\'s Lamp: choose the card to draw (the rest go to the bottom)', { required: true })) || arnLampBest(P, top);
                arnLampLook(P, l.x, keep);
            }
            if (ring && arnLamps(P).includes(ring)) { P.arnLamp.splice(P.arnLamp.indexOf(ring), 1); await arnRingFetch(P); } // no card is drawn
            else { const was = G.inDrawStep; G.inDrawStep = d.step; arnDrawFn(P, 1); G.inDrawStep = was; }
            if (d.n > 1) drawCards(P, d.n - 1);
            renderGame();
        }
    } finally { arnFlushing = false; }
}

// ---- Ring of Ma'rûf: a card you own from outside the game is a card of your collection that isn't in this game (basic lands are unlimited) ----
const ARN_BASICS = ['Plains', 'Island', 'Swamp', 'Mountain', 'Forest'];
function arnOwnedNames(prof, inGame) {
    const have = {};
    for (const [id, n] of Object.entries((prof && prof.collection) || {})) { const c = CARDS.get(id); if (c && n > 0) have[c.name] = (have[c.name] || 0) + n; }
    for (const [name, n] of Object.entries(inGame || {})) if (have[name]) have[name] -= n;
    return [...new Set([...ARN_BASICS, ...Object.keys(have).filter(k => have[k] > 0)])].sort();
}
function arnInGame(P) {
    const out = {};
    for (const X of G.players) for (const z of [X.bf, X.hand, X.library, X.gy, X.exile, X.command, X.phased || []]) for (const o of z) if (!o.token && (o.realOwner ?? o.owner) === P.i) out[o.card.name] = (out[o.card.name] || 0) + 1;
    return out;
}
// whose collection: the other account's in a game on one device, this browser's otherwise (online, only the chooser's own browser shows the list)
const arnProfileOf = P => (G.hotseat && !(typeof liveIsLive === 'function' && liveIsLive()) ? store.get('profile:' + P.name, null) || profile : profile);
async function arnRingFetch(P) {
    const name = await askName(P, 'Ring of Ma\'rûf: a card you own from outside the game', { names: arnOwnedNames(arnProfileOf(P), arnInGame(P)), ok: 'Put it in your hand' });
    if (!name) { log(`${P.name} ${you(P) ? 'choose' : 'chooses'} no card (Ring of Ma'rûf).`); return; }
    const found = [...CARDS.values()].find(c => c.name === name) || ((await resolveDeckCards(parseDeckText('1 ' + name).main))[0] || {}).card;
    if (!found) { log(`Ring of Ma'rûf: no card is called ${name}.`); return; }
    P.hand.push(makeObj(found, P.i));
    log(`${P.name} ${you(P) ? 'put' : 'puts'} ${found.name} into ${you(P) ? 'your' : 'their'} hand from outside the game (Ring of Ma'rûf).`);
}

// ---- Shahrazad (rule 720): a subgame with the libraries as decks. The main game waits, untouched, in `main`; the subgame is a G of its own. ----
// Every zone of the subgame that holds cards, so that all of them find their way back to their owner's library
const arnZones = P => [P.library, P.hand, P.bf, P.gy, P.exile, P.command, P.phased || []];
function arnSubPlayer(M) {
    const P = makePlayer(M.i, M.name, { name: M.deckName, source: M.source, format: G.format, entries: [] }, M.isAI);
    for (const k of Object.keys(M)) if (/^(ai|persona|avatar|color)/.test(k)) P[k] = M[k];
    P.out = M.out;
    return P;
}
async function arnSubgame() {
    const main = G;
    const sub = { format: main.format, players: [], active: 0, turn: 1, phase: 'setup', log: main.log, attackers: [], blocks: {}, mode: null, over: false, busy: true,
        stack: [], stackRunning: false, priority: null, campaign: null, view: main.view, hotseat: main.hotseat, arnSub: { main } };
    const moved = new Set();
    const take = (from, to, o, i) => { pull(from, o); resetObj(o); o.owner = i; delete o.realOwner; moved.add(o); to.push(o); };
    G = sub; // makePlayer and everything after it work on the subgame
    const realEnd = endGame;
    try {
        sub.players = main.players.map(arnSubPlayer);
        for (const [i, M] of main.players.entries()) {
            const P = sub.players[i];
            if (M.out) continue;
            for (const o of M.library.slice()) take(M.library, P.library, o, i);
            for (const o of M.command.slice().filter(c => c.isCommander)) take(M.command, P.command, o, i); // 720.4b: a commander in the command zone goes along
            P.commanderUid = M.commanderUid; P.commanderUid2 = M.commanderUid2;
            shuffle(P.library);
        }
        // the end of the subgame is not the end of the match: no result screen, no rewards, no record
        endGame = function (winner, reason) {
            if (G !== sub) return realEnd.apply(this, arguments);
            if (G.over) return;
            G.over = true; G.winner = winner === undefined ? null : winner; G.reason = String(reason || ''); G.busy = true; G.mode = null;
            log(`The subgame is over: ${reason}`);
            renderGame();
        };
        actReset();
        log('Shahrazad: a subgame begins, each library as that player\'s deck.');
        const playing = () => sub.players.filter(P => !P.out);
        playing().forEach(P => drawCards(P, 7, true));
        renderGame();
        for (const X of playing()) { await handTo(X); await mulligan(X); }
        for (const X of playing()) await leylineStart(X);
        const seats = playing();
        G.active = seats[rand(seats.length)].i;
        log(`${G.players[G.active].name} ${you(G.players[G.active]) ? 'go' : 'goes'} first in the subgame.`);
        if (typeof sxOpeningHand === 'function') await sxOpeningHand();
        G.firstTurn = true;
        beginTurn();
        // wait for the subgame to end, then for whatever was still finishing in it
        await new Promise(resolve => { const t = setInterval(() => { if (sub.over) { clearInterval(t); setTimeout(resolve, AUTOPLAY ? 60 : 1500); } }, 50); });
    } finally {
        endGame = realEnd;
        G = main;
    }
    for (const [i, P] of sub.players.entries()) {
        const M = main.players[i];
        for (const zone of arnZones(P)) for (const o of zone) {
            if (!moved.has(o) || o.token) continue; // tokens, copies and cards brought in from outside stay behind
            resetObj(o); o.owner = i; delete o.realOwner; delete o.phasedOut; delete o.stolenTurn; delete o.stolenBy;
            (o.isCommander && zone === P.command ? M.command : M.library).push(o);
        }
        shuffle(M.library);
    }
    renderGame();
    return sub.winner;
}

// ---- Desert: the end of combat step, held open only when somebody has a Desert to use in it ----
const arnReadyDeserts = P => P.bf.filter(o => Rx(o).arnDesert && !o.tapped && !lostAbilities(o));
function arnHoldCombat() { return G.attackers.some(u => onBf(u)) && G.players.some(P => !P.out && arnReadyDeserts(P).length); }
async function arnEndCombatStep() {
    const finish = G.arnEoc;
    if (!finish) return;
    G.arnEoc = null;
    const back = G.phase;
    G.phase = 'endCombat';
    renderGame();
    for (let i = 0; i < G.players.length && !G.over; i++) {
        const P = G.players[(G.active + i) % G.players.length];
        if (P.out) continue;
        for (const d of arnReadyDeserts(P)) {
            if (G.over || !onBf(d.uid) || d.tapped) continue;
            const a = Rx(d).acts.find(x => x.arnEndCombat);
            const pool = validTargets(P, a.effects[0], d).map(t => t.o).filter(Boolean);
            const pick = lea1Human(P) ? await pickCard(P, pool, `${d.card.name}: end of combat. Deal 1 damage to an attacking creature?`)
                : pool.filter(o => o.owner !== P.i && !has(o, 'indestructible') && tou(o) - o.dmg <= 1).sort((x, y) => creatureValue(y) - creatureValue(x))[0];
            if (pick) { const was = G.priority; G.priority = P.i; await activate(P, d, a, { o: pick }); G.priority = was; await settle(); }
        }
    }
    if (G.over) return;
    if (G.phase === 'endCombat') G.phase = back;
    finish();
}

{
    const pm = permMatches;
    permMatches = function (o, f, P) {
        if (f === 'arn_attacking') return isCreature(o) && (G.attackers || []).includes(o.uid);
        if (f === 'arn_landAura') { const host = o.attachedTo && onBf(o.attachedTo); return !!Rx(o).isAura && !!host && /\bLand\b/.test(host.card.type); }
        return pm.apply(this, arguments);
    };
    const vt = validTargets;
    validTargets = function (P, e, src) {
        const out = vt.apply(this, arguments);
        return G && src && src.card && /\bAura\b/.test(src.card.type) ? out.filter(t => !(t.o && arnGuarded(t.o))) : out;
    };
    const bo = buffsOn;
    buffsOn = function (o) {
        const b = bo.apply(this, arguments);
        if (G && o.uid && arn3Board().beasts.length && arnGuarded(o)) b.kw = [...(b.kw || []), 'indestructible'];
        return b;
    };
    const gc = giveControl;
    giveControl = function (o, to) {
        if (o && to && o.owner !== to.i && arnGuarded(o)) { log(`${o.card.name} can't change controller (Guardian Beast).`); return false; }
        return gc.apply(this, arguments);
    };

    const ds = destroy;
    destroy = function (o, why) {
        if (o && o.arnPyr === G.turn && /\bLand\b/.test(o.card.type) && !has(o, 'indestructible')) { delete o.arnPyr; o.dmg = 0; o.dt = false; log(`${o.card.name} is saved by the Pyramids.`); return; }
        return ds.apply(this, arguments);
    };

    const f0 = fire;
    fire = function (ev, ctx) {
        const r = f0.apply(this, arguments);
        if (G && ev === 'playerDamaged' && ctx && ctx.src && ctx.src.uid !== undefined) {
            const P = ctx.P, src = ctx.src;
            if (src.card && onBf(src.uid) && Rx(src).arnAsp && !lostAbilities(src)) (G.trigQ = G.trigQ || []).push({ P: G.players[src.owner], o: src, effects: [cmd('arn_aspBite', { victim: P.i })] });
            const i = (P.arnEye || []).findIndex(x => x.turn === G.turn && x.uid === src.uid);
            if (i >= 0 && ctx.n > 0) {
                const eye = P.arnEye.splice(i, 1)[0], foe = G.players[src.owner];
                if (foe && !foe.out) {
                    log(`Eye for an Eye: ${ctx.n} damage goes back to ${you(foe) ? 'you' : foe.name}.`);
                    const combat = G.inCombatDamage; G.inCombatDamage = false;
                    damage(foe, ctx.n, eye.src); G.inCombatDamage = combat;
                }
            }
        }
        return r;
    };

    // City in a Bottle: nothing with an Arabian Nights name is cast or played
    const cc = canCastNow;
    canCastNow = function (P, o) { if (arnBottled(o)) return false; return cc.apply(this, arguments); };
    const cl2 = canPlayLand;
    canPlayLand = function (P, o) { if (arnBottled(o)) return false; return cl2.apply(this, arguments); };
    const cs = castSpell;
    castSpell = function (P, o) { if (arnBottled(o)) { if (!P.isAI) toast('City in a Bottle: that card can\'t be cast.'); return Promise.resolve(false); } return cs.apply(this, arguments); };
    const pl = playLand;
    playLand = function (P, o) { if (arnBottled(o)) { if (!P.isAI) toast('City in a Bottle: that land can\'t be played.'); return Promise.resolve(false); } return pl.apply(this, arguments); };

    const ca = canActivate;
    canActivate = function (P, o, a) {
        if (a.arnEndCombat && G.phase !== 'endCombat') return false;
        if (a.arnAspPay && !arnOwes(P.i).length) return false;
        if (a.arnLamp && maxActX(P, o, a) < 1) return false;
        return ca.apply(this, arguments);
    };
    const av = activate;
    activate = function (P, o, a, presetTarget, presetX) {
        if (a.arnAspPay) return canActivate(P, o, a) ? arnAspPayNow(P) : Promise.resolve(false); // a special action: it doesn't use the stack
        if (a.arnLamp && presetX === 0) return Promise.resolve(false);
        return av.apply(this, arguments);
    };
    // abilities any player may activate: a person sees the button on a permanent that isn't theirs, and is stopped for it
    const ab = abilityButtonsHTML;
    abilityButtonsHTML = function (P, o) {
        let out = ab.apply(this, arguments);
        if (o && G && !P.bf.includes(o) && onBf(o.uid) && o.owner !== P.i) actsOf(o).forEach((a, i) => { if (!a.anyPlayer) return; const ok = canActivate(P, o, a); out += `<button class="btn${ok ? ' primary' : ''}" ${ok ? '' : 'disabled'} onclick="humanActivate(${o.uid}, ${i})" title="${esc(a.text)}">⚡ ${esc(a.text.replace(/~/g, o.card.name.split(',')[0]))}</button>`; });
        return out;
    };
    const io = instantOptions;
    instantOptions = function (P) {
        if (io.apply(this, arguments)) return true;
        const was = G.priority; G.priority = P.i;
        try { return allPerms().some(o => o.owner !== P.i && actsOf(o).some(a => a.anyPlayer && canActivate(P, o, a))); }
        finally { G.priority = was; }
    };
    const aiu = aiUseAbilities;
    aiUseAbilities = async function (P) {
        const r = await aiu.apply(this, arguments);
        if (!P.isAI || G.over) return r;
        // the computer and the "any player" storm: when it wins the game, or hurts the others' fliers more than its own
        for (const o of allPerms().filter(x => Rx(x).acts.some(a => a.arnSquall))) {
            const a = actsOf(o).find(x => x.arnSquall);
            for (let k = 0; a && k < 20 && !G.over && onBf(o.uid) && canActivate(P, o, a); k++) {
                const dies = x => isCreature(x) && has(x, 'flying') && tou(x) - x.dmg <= 1;
                const theirs = foes(P).flatMap(F => F.bf).filter(dies), mine = P.bf.filter(dies);
                const sum = l => l.reduce((n, x) => n + creatureValue(x), 0);
                const lethal = foes(P).every(F => F.life <= 1) && P.life > 1;
                if (!lethal && !(P.life > 6 && sum(theirs) > sum(mine) + 2)) break;
                await activate(P, o, a); await settle();
            }
        }
        for (const o of P.bf.filter(x => Rx(x).acts.some(a => a.effects.some(e => e.id === 'arn_witches')))) {
            const a = actsOf(o).find(x => x.effects.some(e => e.id === 'arn_witches'));
            const useful = foes(P).some(F => F.life <= 1 || F.bf.some(x => isCreature(x) && tou(x) - x.dmg <= 1));
            if (a && useful && P.life > 3 && canActivate(P, o, a)) { await activate(P, o, a); await settle(); }
        }
        return r;
    };

    // Cuombajj Witches: both targets are chosen as the ability is activated, the second one by an opponent
    const pc = preChoose;
    preChoose = function (P, src, effects) {
        return (effects || []).some(e => e && e.id === 'arn_witches') ? arnWitchTargets(P, src) : pc.apply(this, arguments);
    };
    async function arnWitchTargets(P, src) {
        const any = { t: 'damage', target: 'any', good: false };
        const mine = validTargets(P, any, src);
        if (!mine.length) return false;
        const value = t => (t.p ? (t.p.i === P.i ? -100 : 5 - t.p.life / 10) : (t.o.owner === P.i ? -100 : (tou(t.o) - t.o.dmg <= 1 ? 10 + creatureValue(t.o) : 0)));
        const first = lea1Human(P) ? await chooseTarget(P, any, src, true) : mine.slice().sort((a, b) => value(b) - value(a))[0];
        if (!first) return false;
        const others = foes(P).filter(F => !F.out);
        let F = others.slice().sort((a, b) => a.life - b.life)[0];
        if (others.length > 1 && lea1Human(P)) { const i = await pickMode(P, others.map(() => []), { card: { ...src.card, text: others.map(x => `• ${x.name} chooses the second target`).join('\n') } }); F = others[i] || F; }
        if (!F) return false;
        let second = null;
        const legal = validTargets(P, any, src);
        if (lea1Human(F)) { await handTo(F); second = await chooseTarget(F, any, src, true); if (second && !legal.some(t => (second.o ? t.o === second.o : t.p === second.p))) second = null; await handTo(P); }
        const theirValue = t => (t.p ? (t.p.i === F.i ? -100 : t.p.i === P.i ? 6 : 1) : (t.o.owner === F.i ? -100 + creatureValue(t.o) * (tou(t.o) - t.o.dmg > 1 ? 1 : -1) : (tou(t.o) - t.o.dmg <= 1 ? 10 + creatureValue(t.o) : 0)));
        if (!second) second = legal.slice().sort((a, b) => theirValue(b) - theirValue(a))[0];
        for (const t of [first, second]) if (t.o) fire('targeted', { o: t.o, by: P.i });
        log(`Cuombajj Witches: ${targetName(first)}, and ${targetName(second)} (${F.name}'s choice).`);
        return { pre: [], cmd: { arn_witches: [first, second] }, list: [] };
    };

    const pi = phaseInAll;
    phaseInAll = function (P) {
        const held = (P.phased || []).filter(o => o.arnOub);
        if (held.length) P.phased = P.phased.filter(o => !o.arnOub);
        pi.apply(this, arguments);
        if (held.length) (P.phased = P.phased || []).push(...held);
    };
    const lb = leaveBattlefield;
    leaveBattlefield = function (o, zone) {
        const was = !!(G && o && onBf(o.uid));
        const r = lb.apply(this, arguments);
        if (o) { delete o.arnPyr; delete o.arnGuard; }
        if (!was) return r;
        for (const P of G.players) {
            const back = (P.phased || []).filter(x => x.arnOub === o.uid);
            if (!back.length) continue;
            P.phased = P.phased.filter(x => x.arnOub !== o.uid);
            back.forEach(x => { delete x.arnOub; delete x.phasedOut; if (x.arnOubHead) { x.tapped = true; delete x.arnOubHead; } P.bf.push(x); });
            log(`${back.map(x => x.card.name).join(', ')} phase${back.length === 1 ? 's' : ''} in (Oubliette left).`);
        }
        return r;
    };

    const s0 = sba;
    sba = function () {
        if (G && !G.over && G.phase !== 'setup') {
            for (const o of allPerms()) {
                // Guardian Beast: a control change that got past giveControl is undone while the Beast is untapped
                if (o.arnGuard !== undefined && o.arnGuard !== o.owner && arnGuards(o.arnGuard) && arnGuardable(o)) {
                    const back = G.players[o.arnGuard];
                    pull(G.players[o.owner].bf, o); if ((o.realOwner ?? o.owner) === back.i) delete o.realOwner; o.owner = back.i; delete o.stolenBy; delete o.stolenTurn; back.bf.push(o);
                    log(`${o.card.name} stays with ${you(back) ? 'you' : back.name} (Guardian Beast).`);
                }
                if (arnGuardable(o) && arnGuards(o.owner)) o.arnGuard = o.owner; else delete o.arnGuard;
                // Pyramids: a shielded land creature loses its damage instead of dying
                if (o.arnPyr === G.turn && isCreature(o) && tou(o) > 0 && (o.dmg >= tou(o) || (o.dt && o.dmg > 0)) && /\bLand\b/.test(o.card.type) && !has(o, 'indestructible')) { delete o.arnPyr; o.dmg = 0; o.dt = false; log(`${o.card.name} is saved by the Pyramids.`); }
                // City in a Bottle: a state trigger
                if (Rx(o).arnCity && !o.arnStateQ && !lostAbilities(o) && allPerms().some(x => x !== o && !x.token && ARN_NAMES.has(x.card.name))) { o.arnStateQ = true; (G.trigQ = G.trigQ || []).push({ P: G.players[o.owner], o, effects: [cmd('arn_bottleSweep')] }); }
            }
        }
        return s0.apply(this, arguments);
    };

    // These wrappers add no await of their own unless there is something to do: an extra tick changes the order of the combat flow
    const cdis = chooseDiscard;
    chooseDiscard = function (...args) { return (G.arnDraws || []).length ? arnFlushDraws().then(() => cdis.apply(this, args)) : cdis.apply(this, args); };
    const dc = drawCards;
    arnDrawFn = dc;
    drawCards = function (P, n, quiet) {
        if (G && G.phase !== 'setup' && n > 0 && !P.out && arnLamps(P).length) {
            if (lea1Human(P)) { (G.arnDraws = G.arnDraws || []).push({ P, n, step: !!G.inDrawStep }); return; }
            // the computer owns no card outside its deck: the Ring's replaced draw gives it nothing
            const ring = arnLamps(P).find(l => l.ring);
            if (ring) { P.arnLamp.splice(P.arnLamp.indexOf(ring), 1); log(`${P.name} has no card outside the game (Ring of Ma'rûf).`); return n > 1 ? drawCards(P, n - 1, quiet) : undefined; }
            for (const l of arnLamps(P)) {
                P.arnLamp.splice(P.arnLamp.indexOf(l), 1);
                if (P.library.length) arnLampLook(P, l.x, arnLampBest(P, P.library.slice(Math.max(0, P.library.length - l.x))));
            }
        }
        return dc.apply(this, arguments);
    };
    const sl = slLibraryDrawStep;
    slLibraryDrawStep = function (...args) { return (G.arnDraws || []).length ? arnFlushDraws().then(() => sl.apply(this, args)) : sl.apply(this, args); };

    const sanct = leaSanctuary;
    leaSanctuary = function (P) {
        if (!arnOwes(P.i).length) return sanct.apply(this, arguments);
        return arnAspDrawStep(P).then(() => G.over || sanct.call(this, P));
    };
    const esw = endStepWindow;
    endStepWindow = function (P) {
        // the last moment before their lands untap: a person who owes for a bite is asked
        const debtors = G.players.filter(X => !X.out && X !== P && arnOwes(X.i).length);
        if (!debtors.length) return esw.apply(this, arguments);
        return (async () => { for (const X of debtors) while (arnOwes(X.i).length && await arnAspSettleOne(X, true)) { /* pay while they want to */ } return esw.call(this, P); })();
    };
}

Object.assign(CMD, {
    async arn_eye(P, e, t, src) {
        const s = await lea4Source(P, 'Eye for an Eye: choose a source');
        if (!s) return;
        (P.arnEye = (P.arnEye || []).filter(x => x.turn === G.turn)).push({ turn: G.turn, uid: s.uid, src });
        log(`${P.name} ${you(P) ? 'choose' : 'chooses'} ${s.card.name} (Eye for an Eye).`);
    },
    arn_witches(P, e, t, src) {
        const picks = G.curMulti && G.curMulti.cmd && G.curMulti.cmd.arn_witches;
        if (!picks) return;
        const legal = validTargets(P, { t: 'damage', target: 'any', good: false }, src);
        const still = picks.map(x => x && legal.some(l => (x.o ? l.o === x.o : l.p === x.p)) ? x : null);
        still.forEach(x => { if (x) damage(x.o || x.p, 1, src); });
        sba();
    },
    arn_oubliette(P, e, t, src) {
        const x = t && t.o;
        if (!x || !onBf(x.uid) || !onBf(src.uid)) return;
        const group = [x, ...allPerms().filter(a => a.attachedTo === x.uid)];
        x.arnOubHead = true;
        group.forEach(g => { g.arnOub = src.uid; });
        phaseOut(x);
    },
    async arn_metamorphosis(P, e, t, src) {
        const n = 1 + (src.sacMv || 0);
        const c = await chooseColorFor(P, src);
        P.pool = (P.pool || []).concat(Array(n).fill(c + ':^(?!.*AbilityPay).*Creature'));
        log(`${P.name} add${you(P) ? '' : 's'} ${n} {${c}} for creature spells (Metamorphosis).`);
    },
    async arn_aspBite(P, e, t, src) {
        const V = G.players[e.victim];
        if (!V || V.out) return;
        (G.arnAsp = G.arnAsp || []).push({ victim: V.i });
        log(`${V.name} ${you(V) ? 'lose' : 'loses'} 1 life at ${you(V) ? 'your' : 'their'} next draw step unless ${you(V) ? 'you pay' : 'they pay'} {1}.`);
        if (lea1Human(V)) await arnAspSettleOne(V, true);
        else if (G.active !== V.i) await arnAspSettleOne(V, false);
    },
    arn_aspPay() { /* a special action, paid in activate */ },
    arn_lamp(P, e, t, src) {
        const x = Number(e.n) || 0;
        if (x < 1) return;
        (P.arnLamp = arnLamps(P)).push({ turn: G.turn, x });
        log(`Aladdin's Lamp: ${you(P) ? 'your' : `${P.name}'s`} next draw this turn looks at ${x} card${x === 1 ? '' : 's'}.`);
    },
    async arn_shahrazad(P, e, t, src) {
        const winner = await arnSubgame();
        for (const X of G.players) {
            if (X.out || X.i === winner || X.life <= 0) continue;
            const n = Math.ceil(X.life / 2);
            X.life -= n; X.lostTurn = G.turn;
            log(`${X.name} didn\'t win the subgame and ${you(X) ? 'lose' : 'loses'} ${n} life.`);
        }
        sba();
    },
    arn_ring(P) {
        (P.arnLamp = arnLamps(P)).push({ turn: G.turn, ring: true });
        log(`Ring of Ma'rûf: ${you(P) ? 'your' : `${P.name}'s`} next draw this turn takes a card from outside the game instead.`);
    },
    arn_bottleSweep(P, e, t, src) {
        delete src.arnStateQ;
        const gone = allPerms().filter(x => x !== src && !x.token && ARN_NAMES.has(x.card.name));
        gone.forEach(x => { log(`${x.card.name} is sacrificed (City in a Bottle).`); fire('sacrificed', { o: x }); dieOrLeave(x, 'gy'); });
        sba();
    },
    arn_pyrAura(P, e, t, src) { const x = t && t.o; if (x && onBf(x.uid)) destroy(x, src); },
    arn_pyrShield(P, e, t, src) { const x = t && t.o; if (x && onBf(x.uid)) { x.arnPyr = G.turn; log(`The Pyramids shield ${x.card.name}.`); } },
    arn_desert(P, e, t, src) { const x = t && t.o; if (x && onBf(x.uid)) { damage(x, 1, src); sba(); } }
});
if (typeof CMD_SCORE !== 'undefined') Object.assign(CMD_SCORE, {
    arn_metamorphosis: () => -100, arn_eye: () => -100, arn_lamp: () => -100, arn_ring: () => -100, arn_shahrazad: () => -100, arn_pyrAura: () => -100, arn_pyrShield: () => -100, arn_witches: () => -100, arn_desert: () => -100
});
