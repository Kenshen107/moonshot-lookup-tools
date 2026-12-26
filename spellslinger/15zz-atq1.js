// Spellslinger Duels - Antiquities, batch 1 (2026-12-26). Rules pack: rules/atq1.js. Test: tests/suites/atq1.js.
// Cards: Argivian Blacksmith, Argothian Pixies, Argothian Treefolk, Artifact Ward, Circle of Protection: Artifacts, Artifact Blast, Crumble, Hurkyl's Recall,
// Feldon's Cane, Mightstone, Weakstone, Gaea's Avenger, Tawnos's Weaponry, Ashnod's Battle Gear, Obelisk of Undoing, Priest of Yawgmoth, Yawgmoth Demon,
// Mishra's War Machine, Tablet of Epityr, Urza's Miter, Armageddon Clock, Rakalite, Rocket Launcher, Energy Flux, Cursed Rack, Urza's Avenger, Damping Field.
// Uses lea1Human from 15zz-lea1.js.

const atqArtifact = o => !!(o && o.card) && hasType(o, 'Artifact');
// Gaea's Avenger: 1 plus the number of artifacts your opponents control
COUNT_EXTRA.push([/^atqArtifacts$/, () => o => (G && G.players[o.owner] ? 1 + foes(G.players[o.owner]).flatMap(F => F.bf).filter(atqArtifact).length : 1)]);
const atqHas = (flag) => allPerms().filter(x => Rx(x)[flag] && !lostAbilities(x));
// pay an optional or compulsory cost: a person is asked, the computer pays when it can
async function atqPay(P, mana, question, card, yes, no) {
    const plan = planPayment(P, parseCost(mana));
    if (!plan) return false;
    if (lea1Human(P) && !(await askYes(P, question, { card, yes, no }))) return false;
    const still = planPayment(P, parseCost(mana));
    if (!still) return false;
    still.forEach(x => tapSource(P, x)); floatExcess(P, still);
    return true;
}
// a "for as long as ~ remains tapped" pump: it ends for good the first time its source is seen untapped
function atqPumpOn(o, e) {
    const s = onBf(e.src);
    if (!s || !s.atqPumping || !s.atqPumping.includes(o.uid)) return false;
    if (!s.tapped) { delete s.atqPumping; return false; }
    return true;
}
{
    const pm = permMatches;
    permMatches = function (o, f, P) {
        if (f === 'atq_artCreature') return isCreature(o) && atqArtifact(o);
        if (f === 'atq_ownCtl') return !!P && o.owner === P.i && (o.realOwner ?? o.owner) === P.i;
        return pm.apply(this, arguments);
    };
    // Artifact Ward: blocking and targeting
    const cb = canBlock;
    canBlock = function (b, atk) {
        if (G && atk && b && atqArtifact(b) && isCreature(b) && allPerms().some(a => a.attachedTo === atk.uid && Rx(a).atqWardBlock && !lostAbilities(a))) return false;
        return cb.apply(this, arguments);
    };
    const vt = validTargets;
    validTargets = function (P, e, src) {
        const out = vt.apply(this, arguments);
        if (!G || !src || !src.uid || !atqArtifact(src) || !onBf(src.uid)) return out;
        const warded = new Set(atqHas('atqWardTarget').map(a => a.attachedTo).filter(Boolean));
        return warded.size ? out.filter(t => !(t.o && warded.has(t.o.uid))) : out;
    };
    // prevention of damage from artifacts
    const dmg = damage;
    damage = function (target, n, src) {
        if (G && n > 0 && G.noPrevent !== G.turn && src && src.card && atqArtifact(src)) {
            if (target.card) {
                const R = Rx(target);
                if (!lostAbilities(target) && (R.atqProofArt || (R.atqProofBeast && isCreature(src)))) { log(`${n} damage from ${src.card.name} to ${target.card.name} is prevented.`); return; }
                if (atqHas('atqWardDamage').some(a => a.attachedTo === target.uid)) { log(`${n} damage from ${src.card.name} to ${target.card.name} is prevented (Artifact Ward).`); return; }
            } else if (target.atqCop) {
                const i = target.atqCop.findIndex(x => x.turn === G.turn && x.uid === src.uid);
                if (i >= 0) { target.atqCop.splice(i, 1); log(`${n} damage from ${src.card.name} to ${you(target) ? 'you' : target.name} is prevented (Circle of Protection: Artifacts).`); return; }
            }
        }
        return dmg.apply(this, arguments);
    };
    // Mightstone, Weakstone; Weaponry and Battle Gear
    const bo = buffsOn;
    buffsOn = function (o) {
        const b = bo.apply(this, arguments);
        if (G && o.uid && (G.attackers || []).includes(o.uid)) atqHas('atqAttackers').forEach(a => { b.p += Rx(a).atqAttackers.p; b.q += Rx(a).atqAttackers.q; });
        if (G && o.atqPumps) o.atqPumps.forEach(e => { if (atqPumpOn(o, e)) { b.p += e.p; b.q += e.q; } });
        return b;
    };
    const s0 = sba;
    // Tablet of Epityr, Urza's Miter see artifacts that leave at the same moment they do: those on the battlefield are noted before each effect and check
    sba = function () {
        if (!G) return s0.apply(this, arguments);
        allPerms().forEach(s => { if (s.atqPumping && !s.tapped) delete s.atqPumping; });
        const w = allPerms().filter(x => Rx(x).atqTablet || Rx(x).atqMiter);
        if (!w.length || G.atqSnap) return s0.apply(this, arguments);
        G.atqSnap = w.map(x => ({ x, i: x.owner }));
        try { return s0.apply(this, arguments); } finally { G.atqSnap = null; }
    };
    const ae = applyEffect;
    applyEffect = function () {
        const w = G && !G.atqSnap ? allPerms().filter(x => Rx(x).atqTablet || Rx(x).atqMiter) : [];
        if (!w.length) return ae.apply(this, arguments);
        const game = G; game.atqSnap = w.map(x => ({ x, i: x.owner }));
        return ae.apply(this, arguments).finally(() => { game.atqSnap = null; });
    };
    const lb = leaveBattlefield;
    leaveBattlefield = function (o, zone) {
        if (o && G && zone === 'gy' && onBf(o.uid) && atqArtifact(o)) {
            const seen = new Map();
            (G.atqSnap || []).forEach(w => seen.set(w.x, w.i));
            allPerms().forEach(x => { if (Rx(x).atqTablet || Rx(x).atqMiter) seen.set(x, x.owner); });
            const who = o.owner, sacked = o.atqSacked === G.turn;
            for (const [w, i] of seen) {
                if (i !== who || lostAbilities(w)) continue;
                if (Rx(w).atqTablet) (G.trigQ = G.trigQ || []).push({ P: G.players[i], o: w, effects: [cmd('atq_tablet')] });
                if (Rx(w).atqMiter && !sacked) (G.trigQ = G.trigQ || []).push({ P: G.players[i], o: w, effects: [cmd('atq_miter')] });
            }
        }
        const r = lb.apply(this, arguments);
        if (o) { delete o.atqPumping; delete o.atqPumps; delete o.atqSacked; }
        return r;
    };
    const fr = fire;
    fire = function (ev, ctx) {
        if (ev === 'sacrificed' && ctx && ctx.o && G) ctx.o.atqSacked = G.turn;
        const r = fr.apply(this, arguments);
        // Energy Flux: each artifact of the active player has its own upkeep trigger, once per Flux
        if (ev === 'upkeep' && G && !G.over) {
            const fluxes = atqHas('atqFlux').length, P = G.players[G.active];
            if (fluxes) for (const o of P.bf.filter(atqArtifact)) for (let i = 0; i < fluxes; i++) (G.trigQ = G.trigQ || []).push({ P, o, effects: [cmd('atq_flux')] });
        }
        return r;
    };
    // Armageddon Clock: "at the beginning of your draw step" (triggers resolve after the draw)
    const lib = typeof slLibraryDrawStep === 'function' ? slLibraryDrawStep : null;
    slLibraryDrawStep = function (P) {
        const clocks = P.bf.filter(x => Rx(x).atqDoom && !lostAbilities(x));
        const skipped = G.firstTurn && G.players.length === 2;
        if (!clocks.length || skipped) return lib ? lib.apply(this, arguments) : Promise.resolve();
        return (async () => {
            if (lib) await lib.apply(this, arguments);
            clocks.forEach(o => (G.trigQ = G.trigQ || []).push({ P, o, effects: [cmd('atq_doomDeal')] }));
            await settle();
        })();
    };
    // Cursed Rack
    const mh = maxHandSize;
    maxHandSize = function (P) {
        const m = mh.apply(this, arguments);
        return atqHas('atqCursedRack').some(x => x.lea5Vise === P.i) ? Math.min(m, 4) : m;
    };
    const ca = canActivate;
    canActivate = function (P, o, a) {
        if (a.atqUpkeep && G.phase !== 'upkeep') return false;
        if (a.atqSteady && o.sick) return false;
        return ca.apply(this, arguments);
    };
    // Untap step: Damping Field, and the choice to leave Weaponry or Battle Gear tapped
    const locks = lea1UntapLocks;
    lea1UntapLocks = async function (P) {
        const held = await locks.apply(this, arguments);
        for (const o of P.bf.filter(x => x.tapped && x.atqPumping && !held.has(x))) {
            const live = o.atqPumping.some(u => onBf(u));
            const keep = lea1Human(P) ? await askYes(P, `${o.card.name}: keep it tapped, so its effect goes on?`, { card: o.card, yes: 'Keep tapped', no: 'Untap' }) : live;
            if (keep) held.add(o);
        }
        if (atqHas('atqDamping').length) {
            const arts = P.bf.filter(x => x.tapped && atqArtifact(x) && !held.has(x) && !x.skipUntap && !has(x, 'nountap'));
            if (arts.length > 1) {
                const best = arts.slice().sort((a, b) => permValue(b) - permValue(a))[0];
                const one = lea1Human(P) ? (await pickCard(P, arts, 'Damping Field: untap one artifact', { required: true })) || best : best;
                arts.filter(x => x !== one).forEach(x => held.add(x));
            }
        }
        return held;
    };
}

Object.assign(CMD, {
    atq_smith(P, e, t, src) { const x = t && t.o; if (x && onBf(x.uid)) { x.prevent = { turn: G.turn, n: (x.prevent && x.prevent.turn === G.turn ? x.prevent.n : 0) + 2 }; log(`The next 2 damage to ${x.card.name} this turn is prevented.`); } },
    async atq_cop(P, e, t, src) {
        const list = [...new Set([...G.stack.map(it => it.o).filter(Boolean), ...allPerms()])].filter(atqArtifact);
        if (!list.length) return;
        const theirs = list.filter(o => o.owner !== P.i);
        const s = lea1Human(P) ? await pickCard(P, list, `${src.card.name}: choose an artifact source`, { required: true }) : theirs.find(o => (G.attackers || []).includes(o.uid)) || theirs[0];
        if (!s) return;
        (P.atqCop = (P.atqCop || []).filter(x => x.turn === G.turn)).push({ turn: G.turn, uid: s.uid });
        log(`${P.name} ${you(P) ? 'choose' : 'chooses'} ${s.card.name} (${src.card.name}).`);
    },
    atq_crumble(P, e, t, src) {
        const x = t && t.o; if (!x || !onBf(x.uid)) return;
        const C = G.players[x.owner], n = x.card.cmc || 0;
        x.arnNoRegen = G.turn; x.regen = 0; destroy(x, src.card.name);
        if (n > 0) { C.life += n; log(`${C.name} ${you(C) ? 'gain' : 'gains'} ${n} life.`); fire('gainLife', { P: C, n }); }
    },
    atq_recall(P, e, t, src) {
        const X = t && t.p; if (!X) return;
        const back = allPerms().filter(o => atqArtifact(o) && (o.realOwner ?? o.owner) === X.i);
        back.forEach(o => leaveBattlefield(o, 'hand'));
        log(`${src.card.name} returns ${back.length} artifact${back.length === 1 ? '' : 's'} to ${you(X) ? 'your' : `${X.name}'s`} hand.`);
        sba();
    },
    atq_cane(P) { const n = P.gy.length; P.library.push(...P.gy.splice(0)); shuffle(P.library); log(`${P.name} ${you(P) ? 'shuffle' : 'shuffles'} ${n} card${n === 1 ? '' : 's'} from the graveyard into the library.`); },
    atq_pump(P, e, t, src) {
        const x = t && t.o; if (!x || !onBf(x.uid) || !onBf(src.uid) || !src.tapped) return;
        (src.atqPumping = src.atqPumping || []).push(x.uid);
        (x.atqPumps = (x.atqPumps || []).filter(y => y.src !== src.uid)).push({ src: src.uid, p: e.p, q: e.q });
        log(`${x.card.name} gets ${e.p > 0 ? '+' : ''}${e.p}/${e.q > 0 ? '+' : ''}${e.q} for as long as ${src.card.name} stays tapped.`); sba();
    },
    atq_obelisk(P, e, t, src) { const x = t && t.o; if (x && onBf(x.uid)) { log(`${x.card.name} returns to ${you(P) ? 'your' : 'its owner\'s'} hand.`); leaveBattlefield(x, 'hand'); } },
    atq_priest(P, e, t, src) { const n = src.atqSacMv || 0; delete src.atqSacMv; for (let i = 0; i < n; i++) P.pool.push('B'); log(`${P.name} ${you(P) ? 'add' : 'adds'} ${n ? '{B}'.repeat(n) : 'no mana'} (${src.card.name}).`); },
    async atq_demon(P, e, t, src) {
        const arts = P.bf.filter(atqArtifact).sort((a, b) => permValue(a) - permValue(b));
        let give = null;
        if (arts.length) give = lea1Human(P) ? await pickCard(P, arts, `${src.card.name}: sacrifice an artifact? (Otherwise it is tapped and deals 2 damage to you.)`, { optional: true }) : (arts[0].token || permValue(arts[0]) <= 3 || P.life <= 6 ? arts[0] : null);
        if (give) { log(`${P.name} ${you(P) ? 'sacrifice' : 'sacrifices'} ${give.card.name}.`); fire('sacrificed', { o: give }); dieOrLeave(give, 'gy'); return; }
        if (onBf(src.uid)) src.tapped = true;
        damage(P, 2, src);
    },
    async atq_warMachine(P, e, t, src) {
        const worst = P.hand.slice().sort((a, b) => aiKeepValue(P, a) - aiKeepValue(P, b))[0];
        let give = null;
        if (worst) give = lea1Human(P) ? await pickCard(P, P.hand, `${src.card.name}: discard a card? (Otherwise it deals 3 damage to you and is tapped.)`, { optional: true }) : (P.hand.length > 1 || P.life <= 6 ? worst : null);
        if (give && P.hand.includes(give)) { pull(P.hand, give); P.gy.push(give); give.discardTurn = G.turn; noteDiscard(P, 1); log(`${P.name} ${you(P) ? 'discard' : 'discards'} ${give.card.name}.`); fire('discarded', { P, o: give }); return; }
        const was = P.life; damage(P, 3, src);
        if (P.life < was && onBf(src.uid)) src.tapped = true;
    },
    async atq_tablet(P, e, t, src) { if (await atqPay(P, '{1}', `${src.card.name}: pay {1} to gain 1 life?`, src.card, 'Pay {1}', 'No')) { P.life += 1; log(`${P.name} ${you(P) ? 'gain' : 'gains'} 1 life.`); fire('gainLife', { P, n: 1 }); } },
    async atq_miter(P, e, t, src) { if (await atqPay(P, '{3}', `${src.card.name}: pay {3} to draw a card?`, src.card, 'Pay {3}', 'No')) drawCards(P, 1); },
    atq_doomAdd(P, e, t, src) { if (onBf(src.uid)) { src.ctr.doom = (src.ctr.doom || 0) + 1; log(`${src.card.name} gets a doom counter (${src.ctr.doom}).`); } },
    atq_doomRemove(P, e, t, src) { if (onBf(src.uid) && src.ctr.doom > 0) { src.ctr.doom--; log(`A doom counter is removed from ${src.card.name} (${src.ctr.doom}).`); } },
    atq_doomDeal(P, e, t, src) { const n = (src.ctr && src.ctr.doom) || (src.lkiCtr && src.lkiCtr.doom) || 0; if (n > 0) { G.players.filter(X => !X.out).forEach(X => damage(X, n, src)); sba(); } },
    atq_rakalite(P, e, t, src) {
        const x = t && (t.p || (t.o && onBf(t.o.uid)));
        if (x) { x.prevent = { turn: G.turn, n: (x.prevent && x.prevent.turn === G.turn ? x.prevent.n : 0) + 1 }; log(`The next 1 damage to ${x.card ? x.card.name : x.name} this turn is prevented.`); }
        if (x) (G.leaEndQ = G.leaEndQ || []).push({ P, o: src, id: 'atq_rakReturn', extra: {} });
    },
    atq_rakReturn(P, e, t, src) { if (onBf(src.uid)) { log(`${src.card.name} returns to its owner's hand.`); leaveBattlefield(src, 'hand'); } },
    atq_rocket(P, e, t, src) {
        const x = t && (t.p || (t.o && onBf(t.o.uid)));
        if (!x) return;
        damage(x, 1, src); (G.leaEndQ = G.leaEndQ || []).push({ P, o: src, id: 'atq_rocketBoom', extra: {} }); sba();
    },
    atq_rocketBoom(P, e, t, src) { if (onBf(src.uid)) destroy(src, src.card.name); },
    async atq_flux(P, e, t, src) {
        if (!onBf(src.uid)) return;
        if (await atqPay(P, '{2}', `Energy Flux: pay {2} to keep ${src.card.name}?`, src.card, 'Pay {2}', 'Sacrifice it')) { log(`${P.name} ${you(P) ? 'pay' : 'pays'} {2} for ${src.card.name}.`); return; }
        log(`${P.name} ${you(P) ? 'sacrifice' : 'sacrifices'} ${src.card.name} (Energy Flux).`); fire('sacrificed', { o: src }); dieOrLeave(src, 'gy');
    },
    async atq_avenger(P, e, t, src) {
        if (!onBf(src.uid)) return;
        const words = ['banding', 'flying', 'first strike', 'trample'];
        const k = lea1Human(P) ? await pickWord(P, `${src.card.name}: gains which ability?`, words) : 'flying';
        src.tp -= 1; src.tq -= 1; (src.tkw = src.tkw || []).push(k);
        log(`${src.card.name} gets -1/-1 and gains ${k} until end of turn.`); sba();
    }
});
Object.assign(CMD_SCORE, { atq_smith: () => -100, atq_cop: () => -100, atq_cane: P => (P.library.length < 8 ? 3 : -100), atq_priest: () => -100, atq_doomRemove: () => -100, atq_rakalite: () => -100, atq_avenger: () => -100, atq_obelisk: () => -100 });
