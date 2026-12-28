// Spellslinger Duels - Antiquities, batch 2 (2026-12-26). Rules pack: rules/atq2.js. Test: tests/suites/atq2.js.
// Cards: Artifact Possession, Haunting Wind, Powerleech, Ashnod's Transmogrant, Battering Ram, Bronze Tablet, Clockwork Avian, Coral Helm, Drafna's Restoration,
// Gate to Phyrexia, Goblin Artisans, Golgothian Sylex, Martyrs of Korlis, Mishra's Factory, Power Artifact, Reverse Polarity, Shapeshifter, Tawnos's Coffin,
// Tetravus, Titania's Song, Transmute Artifact, Xenic Poltergeist. (Mishra's Workshop is read by 02-card-reader.js.) Uses helpers from 15zz-atq1.js.

const ATQ_NAMES = new Set(("Amulet of Kroog|Argivian Archaeologist|Argivian Blacksmith|Argothian Pixies|Argothian Treefolk|Armageddon Clock|Artifact Blast|Artifact Possession|Artifact Ward|Ashnod's Altar|Ashnod's Battle Gear|Ashnod's Transmogrant|Atog|Battering Ram|Bronze Tablet|Candelabra of Tawnos|Circle of Protection: Artifacts|Citanul Druid|Clay Statue|Clockwork Avian|Colossus of Sardia|Coral Helm|Crumble|Cursed Rack|Damping Field|Detonate|Drafna's Restoration|Dragon Engine|Dwarven Weaponsmith|Energy Flux|Feldon's Cane|Gaea's Avenger|Gate to Phyrexia|Goblin Artisans|Golgothian Sylex|Grapeshot Catapult|Haunting Wind|Hurkyl's Recall|Ivory Tower|Jalum Tome|Martyrs of Korlis|Mightstone|Millstone|Mishra's Factory|Mishra's War Machine|Mishra's Workshop|Obelisk of Undoing|Onulet|Orcish Mechanics|Ornithopter|Phyrexian Gremlins|Power Artifact|Powerleech|Priest of Yawgmoth|Primal Clay|Rakalite|Reconstruction|Reverse Polarity|Rocket Launcher|Sage of Lat-Nam|Shapeshifter|Shatterstorm|Staff of Zegon|Strip Mine|Su-Chi|Tablet of Epityr|Tawnos's Coffin|Tawnos's Wand|Tawnos's Weaponry|Tetravus|The Rack|Titania's Song|Transmute Artifact|Triskelion|Urza's Avenger|Urza's Chalice|Urza's Mine|Urza's Miter|Urza's Power Plant|Urza's Tower|Wall of Spears|Weakstone|Xenic Poltergeist|Yawgmoth Demon|Yotian Soldier").split('|'));
const atqOnField = o => !!(o && G && G.players[o.owner] && G.players[o.owner].bf.includes(o));

// ---- "becomes tapped, or a player activates its ability without {T}": Artifact Possession, Haunting Wind, Powerleech ----
const atqWatchers = () => allPerms().filter(x => { const R = Rx(x); return R.atqPossess || R.atqWind || R.atqLeech; });
function atqNotice(o, ws) {
    for (const w of ws) {
        if (lostAbilities(w)) continue;
        const R = Rx(w), hit = R.atqPossess ? w.attachedTo === o.uid : R.atqLeech ? o.owner !== w.owner : true;
        if (hit) (G.trigQ = G.trigQ || []).push({ P: G.players[w.owner], o: w, effects: [cmd('atq_tapWatch', { who: o.owner })] });
    }
}
// Not every effect that taps says so, so the watchers also compare each artifact with how it was last seen
function atqScan() {
    if (!G || !G.players || G.over) return;
    const ws = atqWatchers();
    if (!ws.length) { G.atqWatching = false; return; }
    const fresh = !G.atqWatching;
    G.atqWatching = true;
    for (const o of allPerms()) {
        if (!atqArtifact(o)) continue;
        if (!fresh && o.atqSeen === false && o.tapped) atqNotice(o, ws);
        o.atqSeen = !!o.tapped;
    }
}

// ---- Titania's Song ----
const atqSongOn = () => !!G && (G.atqSongTurn === G.turn || allPerms().some(x => Rx(x).atqSong && !lostAbilities(x)));
const atqSung = o => !!(G && G.atqSongActive && o && o.card && o.uid !== undefined && /\bArtifact\b/.test(o.card.type) && Rx(o).kind !== 'creature' && atqOnField(o));

// ---- cards that change their type: a swapped card, taken back when the effect ends or the object leaves ----
function atqRetype(o, types, subs, extra) {
    if (!o.atqBase) o.atqBase = o.card;
    o.card = ttMakeCard(o.card, { type: ttTypeLine(o.card.type, types, subs), ...(extra || {}) });
}

// ---- Tawnos's Coffin ----
function atqCoffinCheck() {
    if (!G || !G.atqCoffins || !G.atqCoffins.length) return;
    G.atqCoffins = G.atqCoffins.filter(rec => {
        const c = rec.coffin, here = atqOnField(c) && c.atqLife === rec.life;
        if (here && c.tapped) { rec.sawTapped = true; return true; }
        if (here && !rec.sawTapped) return true;
        (G.trigQ = G.trigQ || []).push({ P: G.players[rec.by], o: c, effects: [cmd('atq_coffinReturn', { rec })] });
        return false;
    });
}

{
    const pm = permMatches;
    permMatches = function (o, f, P) {
        if (f === 'atq_nonArtCreature') return isCreature(o) && !atqArtifact(o);
        if (f === 'atq_nonCreatureArt') return !isCreature(o) && atqArtifact(o);
        if (f === 'atq_worker') return isCreature(o) && hasType(o, 'Assembly-Worker');
        if (f === 'atq_oppOwns') return !!P && !o.token && (o.realOwner ?? o.owner) !== P.i;
        return pm.apply(this, arguments);
    };
    // Goblin Artisans: your own artifact spell, not one another Artisans is already aimed at. Tetravite tokens can't be enchanted.
    const vt = validTargets;
    validTargets = function (P, e, src) {
        let out = vt.apply(this, arguments);
        if (e && e.id === 'atq_artisans') out = out.filter(t => t.item && t.item.P === P && !G.stack.some(it => it !== t.item && it.o && it.o !== src && it.o.card.name === 'Goblin Artisans' && it.target && it.target.item === t.item));
        if (src && src.card && /\bAura\b/.test(src.card.type)) out = out.filter(t => !(t.o && t.o.atqNoAura));
        return out;
    };
    const fr = fire;
    fire = function (ev, ctx) {
        const r = fr.apply(this, arguments);
        if (!G || G.over) return r;
        if (ev === 'tapped' && ctx && ctx.o && atqArtifact(ctx.o) && atqOnField(ctx.o)) {
            const ws = atqWatchers();
            if (ws.length) { if (ctx.o.atqSeen !== true) atqNotice(ctx.o, ws); ctx.o.atqSeen = true; }
        } else atqScan();
        if (ev === 'upkeep' && G.atqPolt && G.atqPolt.length) {
            const due = G.atqPolt.filter(x => x.by === G.active && x.turn < G.turn);
            G.atqPolt = G.atqPolt.filter(x => !due.includes(x));
            due.forEach(x => { const o = onBf(x.uid); if (o && o.atqBase && o.atqPoltN === x.n) { o.card = o.atqBase; delete o.atqBase; log(`${o.card.name} stops being a creature.`); } });
        }
        atqCoffinCheck();
        return r;
    };
    const mc = marchCreature;
    marchCreature = function (o) { return atqSung(o) || mc.apply(this, arguments); };
    const bp = basePT;
    basePT = function (o, which) { return atqSung(o) && !o.permAnimated ? o.card.cmc || 0 : bp.apply(this, arguments); };
    const s0 = sba;
    sba = function () {
        if (!G) return s0.apply(this, arguments);
        G.atqSongActive = atqSongOn();
        atqScan(); atqCoffinCheck();
        return s0.apply(this, arguments);
    };
    const ae = applyEffect;
    applyEffect = function () {
        if (!G || (!G.atqWatching && !(G.atqCoffins && G.atqCoffins.length))) return ae.apply(this, arguments);
        return ae.apply(this, arguments).then(r => { atqScan(); atqCoffinCheck(); return r; });
    };
    const act0 = activate;
    activate = function (P, o, a) {
        if (!a || !o || (a.cost && a.cost.tap) || a.loyalty !== undefined || !atqOnField(o) || !atqArtifact(o)) return act0.apply(this, arguments);
        const who = o.owner, attached = o.uid;
        return act0.apply(this, arguments).then(async ok => {
            const ws = ok === false ? [] : atqWatchers();
            if (ws.length) { atqNotice({ uid: attached, owner: who }, ws); await settle(); }
            return ok;
        });
    };
    const eq0 = equip;
    equip = function (P, eq) {
        const who = eq.owner;
        return eq0.apply(this, arguments).then(async ok => { const ws = ok === false ? [] : atqWatchers(); if (ws.length && atqArtifact(eq)) { atqNotice({ uid: eq.uid, owner: who }, ws); await settle(); } return ok; });
    };
    // Power Artifact: {2} less, never below one mana
    const atqCheaper = (o, cost) => {
        const n = 2 * allPerms().filter(x => x.attachedTo === o.uid && Rx(x).atqPowerArt && !lostAbilities(x)).length;
        if (!n || !cost) return cost;
        const total = ['generic', 'W', 'U', 'B', 'R', 'G', 'C'].reduce((s, k) => s + (cost[k] || 0), 0);
        const cut = Math.max(0, Math.min(n, cost.generic || 0, total - 1));
        return cut ? { ...cost, generic: cost.generic - cut } : cost;
    };
    const ac = actCost;
    actCost = function (o, a) { return atqCheaper(o, ac.apply(this, arguments)); };
    const ec = equipCost;
    equipCost = function (P, eq) { return atqCheaper(eq, ec.apply(this, arguments)); };
    const ca = canActivate;
    canActivate = function (P, o, a) {
        if (a.cost && a.cost.discardRandom && !P.hand.length) return false;
        if (atqSung(o)) return false;
        return ca.apply(this, arguments);
    };
    const mo = manaOf;
    manaOf = function (o) { return atqSung(o) ? null : mo.apply(this, arguments); };
    const la = lostAbilities;
    lostAbilities = function (o) { return atqSung(o) || la.apply(this, arguments); };
    // Martyrs of Korlis takes artifact damage for its controller; Reverse Polarity counts what got through
    const dmg = damage;
    damage = function (target, n, src) {
        const art = !!(G && n > 0 && target && target.life !== undefined && src && src.card && atqArtifact(src));
        if (art) {
            const m = target.bf.filter(x => Rx(x).atqMartyr && !x.tapped && !lostAbilities(x)).sort((a, b) => (tou(b) - b.dmg) - (tou(a) - a.dmg))[0];
            if (m) { log(`${m.card.name} takes the ${n} damage from ${src.card.name}.`); return damage(m, n, src); }
        }
        const was = art ? target.life : 0;
        const r = dmg.apply(this, arguments);
        if (art && target.life < was) { const d = target.atqArtDmg && target.atqArtDmg.turn === G.turn ? target.atqArtDmg.n : 0; target.atqArtDmg = { turn: G.turn, n: d + was - target.life }; }
        return r;
    };
    const put = putOntoBattlefield;
    putOntoBattlefield = function (P, o) {
        const r = put.apply(this, arguments);
        if (o && onBf(o.uid) && Rx(o).atqFour) addNamedCounter(o, '+1/+0', 4);
        return r;
    };
    // Shapeshifter: the number is chosen as it enters
    const ew = ncEnterWith;
    ncEnterWith = async function (P, o, r) {
        if (!r.atqShape) return ew.apply(this, arguments);
        o.atqNum = lea1Human(P) ? await askNumber(P, `${o.card.name}: choose its power (its toughness is 7 minus it)`, 0, 7, 4, { card: o.card, noCancel: true }) : 4;
    };
    const es = ncEnterSync;
    ncEnterSync = function (P, o) { if (!Rx(o).atqShape) return es.apply(this, arguments); o.atqNum = 4; };
    const lb = leaveBattlefield;
    leaveBattlefield = function (o) {
        // tapped and gone in one step (a Treasure): it still became tapped
        if (o && G && G.atqWatching && o.tapped && o.atqSeen === false && atqArtifact(o) && atqOnField(o)) { o.atqSeen = true; atqNotice({ uid: o.uid, owner: o.owner }, atqWatchers()); }
        if (o && G && onBf(o.uid) && Rx(o).atqSong && !lostAbilities(o)) G.atqSongTurn = G.turn;
        return lb.apply(this, arguments);
    };
    const ro = resetObj;
    resetObj = function (o) {
        if (o) { if (o.atqBase) { o.card = o.atqBase; delete o.atqBase; } delete o.atqNum; delete o.atqSeen; delete o.atqNoAura; delete o.atqTetra; o.atqLife = (o.atqLife || 0) + 1; }
        return ro.apply(this, arguments);
    };
    // Drafna's Restoration: the player and the cards are targets, chosen as it is cast
    const pc = preChoose;
    preChoose = function (P, src, effects) {
        return (effects || []).some(e => e && e.id === 'atq_drafna') ? atqDrafnaTargets(P, src) : pc.apply(this, arguments);
    };
}
COUNT_EXTRA.push([/^atqShape([PQ])$/, m => o => { const n = o.atqNum; return m[1] === 'P' ? (n || 0) : 7 - (n || 0); }]);

async function atqDrafnaTargets(P, src) {
    const has = G.players.filter(X => !X.out && gsT(X.gy).some(atqArtifact));
    let X = has.includes(P) ? P : has[0] || P;
    const picks = [];
    if (lea1Human(P)) {
        const live = G.players.filter(x => !x.out);
        const i = await askMode(P, `${src.card.name}: target player`, live.map(x => x.name));
        if (i < 0) return false;
        X = live[i] || P;
        const left = gsT(X.gy).filter(atqArtifact);
        while (left.length) { const c = await pickCard(P, left, `${src.card.name}: choose an artifact card (Cancel when done)`, { optional: true }); if (!c) break; picks.push(c); pull(left, c); }
    } else picks.push(...gsT(X.gy).filter(atqArtifact).sort((a, b) => aiKeepValue(P, b) - aiKeepValue(P, a)));
    log(`${src.card.name}: ${picks.length ? picks.map(c => c.card.name).join(', ') : 'no cards'} (${X.name}'s graveyard).`);
    return { pre: [], cmd: { atq_drafna: { who: X.i, cards: picks } }, list: [] };
}

Object.assign(CMD, {
    atq_tapWatch(P, e, t, src) {
        const X = G.players[e.who]; if (!X || X.out) return;
        if (Rx(src).atqLeech) { P.life += 1; log(`${P.name} ${you(P) ? 'gain' : 'gains'} 1 life (${src.card.name}).`); fire('gainLife', { P, n: 1 }); return; }
        damage(X, Rx(src).atqPossess ? 2 : 1, src); sba();
    },
    atq_transmogrant(P, e, t, src) {
        const x = t && t.o; if (!x || !onBf(x.uid)) return;
        putCounters(x, 1, P); atqRetype(x, ['Artifact'], []); log(`${x.card.name} is an artifact too now.`); sba();
    },
    atq_ramBand(P, e, t, src) {
        if (!onBf(src.uid)) return;
        (src.tkw = src.tkw || []).push('banding');
        (G.eocQ = G.eocQ || []).push(() => { const i = (src.tkw || []).indexOf('banding'); if (i >= 0) src.tkw.splice(i, 1); });
    },
    atq_ramWall(P, e, t, src) {
        const walls = (G.blocks[src.uid] || []).map(onBf).filter(b => b && hasType(b, 'Wall'));
        walls.forEach(w => (G.eocQ = G.eocQ || []).push(() => { if (onBf(w.uid)) destroy(w, `is destroyed (${src.card.name})`); }));
    },
    async atq_tabletSwap(P, e, t, src) {
        const x = t && t.o; if (!x || !onBf(x.uid)) return;
        const tab = onBf(src.uid) ? src : null, other = G.players[x.realOwner ?? x.owner], mine = tab ? tab.realOwner ?? tab.owner : P.i;
        if (tab) leaveBattlefield(tab, 'exile');
        leaveBattlefield(x, 'exile');
        const pay = other.life >= 10 && (lea1Human(other) ? await askYes(other, `${src.card.name}: pay 10 life to keep ${x.card.name}? (Otherwise you get the Tablet and lose that card for good.)`, { card: src.card, yes: 'Pay 10 life', no: 'Swap' }) : other.life > 20 && creatureValue(x) >= 8);
        if (pay) {
            other.life -= 10; log(`${other.name} ${you(other) ? 'pay' : 'pays'} 10 life.`);
            if (tab && G.players[mine].exile.includes(tab)) { pull(G.players[mine].exile, tab); G.players[mine].gy.push(tab); }
            return;
        }
        const give = (o, to) => {
            const from = G.players.find(X => X.exile.includes(o)); if (!from) return;
            if (G.playAnte) { const L = (G.anteLedger = G.anteLedger || {}); L[o.uid] = L[o.uid] || { id: o.card.id, name: o.card.name, orig: from.i, now: from.i }; L[o.uid].now = to; }
            pull(from.exile, o); o.owner = to; delete o.realOwner; G.players[to].exile.push(o);
        };
        if (tab) give(tab, other.i);
        give(x, P.i);
        log(`${other.name} now owns ${src.card.name}, and ${P.name} ${you(P) ? 'own' : 'owns'} ${x.card.name}.`);
    },
    async atq_wind4(P, e, t, src) {
        if (!onBf(src.uid)) return;
        const max = Math.max(0, Math.min(e.n || 0, 4 - (src.ctr['+1/+0'] || 0)));
        if (!max) return;
        const k = lea1Human(P) && max > 1 ? await askNumber(P, `${src.card.name}: how many +1/+0 counters?`, 0, max, max, { card: src.card, noCancel: true }) : max;
        if (k > 0) { addNamedCounter(src, '+1/+0', k); log(`${src.card.name} is wound up (+${k}/+0).`); }
    },
    atq_helm(P, e, t, src) { const x = t && t.o; if (x && onBf(x.uid)) { x.tp += 2; x.tq += 2; log(`${x.card.name} gets +2/+2 until end of turn.`); } },
    async atq_drafna(P, e, t, src) {
        const picks = G.curMulti && G.curMulti.cmd && G.curMulti.cmd.atq_drafna; if (!picks) return;
        const X = G.players[picks.who];
        const left = picks.cards.filter(c => gsT(X.gy).includes(c)), order = [];
        // chosen from the top of the library downwards
        while (left.length > 1 && lea1Human(P)) { const c = (await pickCard(P, left, `${src.card.name}: which goes ${order.length ? 'next' : 'on top'}?`, { required: true })) || left[0]; order.push(c); pull(left, c); }
        order.push(...left);
        order.slice().reverse().forEach(c => { pull(X.gy, c); resetObj(c); X.library.push(c); });
        if (order.length) log(`${order.length} artifact card${order.length === 1 ? '' : 's'} go${order.length === 1 ? 'es' : ''} on top of ${you(X) ? 'your' : `${X.name}'s`} library.`);
    },
    atq_gate(P, e, t, src) { if (t && t.o && onBf(t.o.uid)) destroy(t.o, src.card.name); },
    async atq_artisans(P, e, t, src) {
        const won = flipCoin(P);
        log(`${P.name} ${you(P) ? 'flip' : 'flips'} a coin for ${src.card.name} and ${won ? (you(P) ? 'win' : 'wins') : (you(P) ? 'lose' : 'loses')}.`);
        if (won) { drawCards(P, 1); return; }
        if (t && t.item && G.stack.includes(t.item)) await applyEffect(P, { t: 'counter', target: 'spell', filter: 'artifact' }, t, src);
    },
    atq_sylex() {
        const going = allPerms().filter(o => !o.token && ATQ_NAMES.has(o.card.name));
        going.forEach(o => { log(`${o.card.name} is sacrificed.`); fire('sacrificed', { o }); dieOrLeave(o, 'gy'); }); sba();
    },
    atq_factory(P, e, t, src) {
        if (!onBf(src.uid)) return;
        if (!src.ttOrig) src.ttOrig = src.card;
        src.ttTurn = G.turn;
        src.card = ttMakeCard(src.card, { type: ttTypeLine(src.card.type, ['Artifact', 'Creature'], ['Assembly-Worker']), power: '2', toughness: '2' });
        log(`${src.card.name} becomes a 2/2 Assembly-Worker artifact creature until end of turn.`); sba();
    },
    atq_workerPump(P, e, t, src) { const x = t && t.o; if (x && onBf(x.uid)) { x.tp += 1; x.tq += 1; log(`${x.card.name} gets +1/+1 until end of turn.`); } },
    atq_polarity(P) { const n = P.atqArtDmg && P.atqArtDmg.turn === G.turn ? 2 * P.atqArtDmg.n : 0; if (n > 0) { P.life += n; fire('gainLife', { P, n }); } log(`${P.name} ${you(P) ? 'gain' : 'gains'} ${n} life.`); },
    async atq_shape(P, e, t, src) {
        if (!onBf(src.uid) || !lea1Human(P)) return;
        const n = await askNumber(P, `${src.card.name}: choose its power (its toughness is 7 minus it)`, 0, 7, src.atqNum ?? 4, { card: src.card });
        if (n !== null && n !== undefined) { src.atqNum = n; log(`${src.card.name} is now ${n}/${7 - n}.`); sba(); }
    },
    atq_coffin(P, e, t, src) {
        const x = t && t.o; if (!x || !onBf(x.uid)) return;
        const owner = x.realOwner ?? x.owner;
        const rec = { coffin: src, life: src.atqLife, by: P.i, sawTapped: atqOnField(src) && src.tapped, card: x, owner, counters: x.counters, ctr: { ...x.ctr }, auras: [] };
        const gone = !atqOnField(src);
        const auras = allPerms().filter(a => a.attachedTo === x.uid && /\bAura\b/.test(a.card.type)).map(a => ({ o: a, owner: a.realOwner ?? a.owner }));
        auras.forEach(a => leaveBattlefield(a.o, 'exile'));
        leaveBattlefield(x, 'exile');
        rec.auras = auras;
        log(`${x.card.name} is sealed in ${src.card.name}.`);
        if (!gone) (G.atqCoffins = G.atqCoffins || []).push(rec);
        sba();
    },
    atq_coffinReturn(P, e) {
        const rec = e.rec, X = G.players[rec.owner], x = rec.card;
        if (!X || X.out || !X.exile.includes(x)) return; // a token, or it has left exile
        pull(X.exile, x); putOntoBattlefield(X, x, true);
        if (!onBf(x.uid)) return;
        x.tapped = true; x.counters += rec.counters; for (const [k, v] of Object.entries(rec.ctr)) x.ctr[k] = (x.ctr[k] || 0) + v; // on top of any it enters with
        for (const a of rec.auras) {
            const Y = G.players[a.owner];
            if (!Y || Y.out || !Y.exile.includes(a.o)) continue;
            pull(Y.exile, a.o); resetObj(a.o); a.o.owner = a.owner; a.o.attachedTo = x.uid; a.o.enteredTurn = G.turn; Y.bf.push(a.o);
        }
        log(`${x.card.name} comes back from the Coffin, tapped.`); sba();
    },
    async atq_tetraOut(P, e, t, src) {
        if (!onBf(src.uid) || !(src.counters > 0) || !lea1Human(P)) return;
        const n = await askNumber(P, `${src.card.name}: turn how many +1/+1 counters into Tetravites?`, 0, src.counters, 0, { card: src.card });
        if (!n) return;
        src.counters -= n;
        for (let i = 0; i < n; i++) {
            const c = { id: `token-${uidSeq}`, name: 'Tetravite', fullName: 'Tetravite (token)', type: 'Token Artifact Creature — Tetravite', text: 'Flying', power: '1', toughness: '1', colors: [], cmc: 0, cost: '' };
            const tok = makeObj(c, P.i, { token: true }); tok.atqNoAura = true;
            putOntoBattlefield(P, tok, false); tok.atqNoAura = true; tok.atqTetra = src.uid;
        }
        sba();
    },
    async atq_tetraIn(P, e, t, src) {
        if (!onBf(src.uid) || !lea1Human(P)) return;
        const mine = allPerms().filter(o => o.token && o.atqTetra === src.uid);
        if (!mine.length) return;
        const n = await askNumber(P, `${src.card.name}: exile how many of its Tetravites for +1/+1 counters?`, 0, mine.length, 0, { card: src.card });
        if (!n) return;
        mine.slice(0, n).forEach(o => leaveBattlefield(o, 'exile'));
        putCounters(src, n, P); log(`${src.card.name} takes back ${n} Tetravite${n === 1 ? '' : 's'}.`); sba();
    },
    async atq_transmute(P, e, t, src) {
        const arts = P.bf.filter(atqArtifact).sort((a, b) => permValue(a) - permValue(b));
        if (!arts.length) return;
        const give = lea1Human(P) ? (await pickCard(P, arts, `${src.card.name}: sacrifice an artifact`, { required: true })) || arts[0] : arts[0];
        const had = give.card.cmc || 0;
        fire('sacrificed', { o: give }); log(`${P.name} ${you(P) ? 'sacrifice' : 'sacrifices'} ${give.card.name}.`); dieOrLeave(give, 'gy');
        const can = P.library.filter(atqArtifact);
        const found = !can.length ? null : lea1Human(P) ? await pickCard(P, can, `${src.card.name}: search your library for an artifact card`, { optional: true })
            : can.filter(c => (c.card.cmc || 0) <= had || planPayment(P, parseCost(`{${(c.card.cmc || 0) - had}}`))).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
        if (found) {
            const extra = (found.card.cmc || 0) - had;
            const yes = extra <= 0 || await atqPay(P, `{${extra}}`, `${src.card.name}: pay {${extra}} for ${found.card.name}? (Otherwise it goes to your graveyard.)`, found.card, `Pay {${extra}}`, 'No');
            pull(P.library, found);
            if (yes) putOntoBattlefield(P, found, false); else { P.gy.push(found); log(`${found.card.name} goes to the graveyard.`); }
        }
        shuffle(P.library); sba();
    },
    atq_poltergeist(P, e, t, src) {
        const x = t && t.o; if (!x || !onBf(x.uid)) return;
        const mv = x.card.cmc || 0;
        atqRetype(x, ['Creature'], [], { power: String(mv), toughness: String(mv) });
        x.atqPoltN = (x.atqPoltN || 0) + 1;
        (G.atqPolt = G.atqPolt || []).push({ uid: x.uid, by: P.i, turn: G.turn, n: x.atqPoltN });
        log(`${x.card.name} becomes a ${mv}/${mv} artifact creature until ${you(P) ? 'your' : `${P.name}'s`} next upkeep.`); sba();
    },
});
Object.assign(CMD_SCORE, { atq_factory: P => (G.active === P.i && G.phase === 'main1' ? 3 : -100), atq_workerPump: () => -100, atq_poltergeist: () => -100, atq_sylex: () => -100, atq_helm: () => -100, atq_tabletSwap: () => -100, atq_artisans: () => -100, atq_wind4: () => 3, atq_coffin: () => 4, atq_gate: () => -100 });
