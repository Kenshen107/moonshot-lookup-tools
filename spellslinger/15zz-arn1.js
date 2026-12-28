// Spellslinger Duels - Arabian Nights, batch 1 (2026-12-24). Rules pack: rules/arn1.js. Test: tests/suites/arn1.js.
// Cards: King Suleiman, Giant Tortoise, Ali Baba, Hurr Jackal, Sorceress Queen, Singing Tree, Island of Wak-Wak, Desert Nomads, Camel, War Elephant,
// Library of Alexandria, Oasis, Elephant Graveyard, Diamond Valley, Khabál Ghoul, Unstable Mutation, Sindbad, Rukh Egg, Abu Ja'far, Piety,
// Hasran Ogress, Mijae Djinn, Ghazbán Ogre.
// Uses lea1Human from 15zz-lea1.js.

// the one player with more life than each other player, or null
const arnRichest = () => { const live = G.players.filter(X => !X.out), top = Math.max(...live.map(X => X.life)), who = live.filter(X => X.life === top); return who.length === 1 ? who[0] : null; };
TRIG_FN.arn_richest = o => { const R = arnRichest(); return G.active === o.owner && !!R && R.i !== o.owner; };

// Camel: is this creature an attacking Camel, or banded with one?
function arnCamelCovers(t) {
    return allPerms().some(c => Rx(c).arnCamel && !lostAbilities(c) && G.attackers.includes(c.uid) && (c === t || (c.bandId !== undefined && c.bandId === t.bandId && G.attackers.includes(t.uid))));
}
{
    const pm = permMatches;
    permMatches = function (o, f, P) {
        if (f === 'arn_djinn') return hasType(o, 'Djinn') || hasType(o, 'Efreet');
        if (f === 'arn_wall') return hasType(o, 'Wall');
        if (f === 'arn_elephant') return hasType(o, 'Elephant');
        if (f === 'arn_other') return isCreature(o);
        if (f === 'arn_attacking') return isCreature(o) && (G.attackers || []).includes(o.uid);
        if (f === 'arn_flyer') return isCreature(o) && has(o, 'flying');
        return pm.apply(this, arguments);
    };
    const vt = validTargets;
    validTargets = function (P, e, src) {
        const out = vt.apply(this, arguments);
        return e.filter === 'arn_other' && src ? out.filter(t => t.o !== src) : out;
    };
    // Singing Tree, Island of Wak-Wak: base power 0 (a later effect that sets base power and toughness wins, 613.4b)
    const bp = basePT;
    basePT = function (o, which) {
        if (which === 'p' && G && o.arnZero && o.arnZero.turn === G.turn && o.arnZero.was === o.baseSet) return 0;
        return bp.apply(this, arguments);
    };
    const bo = buffsOn;
    buffsOn = function (o) {
        const b = bo.apply(this, arguments);
        if (o.uid && Rx(o).arnTortoise && !o.tapped && !lostAbilities(o)) b.q += 3;
        return b;
    };
    // Hurr Jackal
    const unshield = o => { if (G && o.arnNoRegen === G.turn) o.regen = 0; };
    const d0 = destroy;
    destroy = function (o) { if (o) unshield(o); return d0.apply(this, arguments); };
    const s0 = sba;
    sba = function () { if (G) allPerms().forEach(unshield); return s0.apply(this, arguments); };
    // Desert Nomads, Camel
    const dmg = damage;
    damage = function (target, n, src) {
        if (G && n > 0 && G.noPrevent !== G.turn && target.card && src && src.card && hasType(src, 'Desert')
            && ((Rx(target).arnDesertProof && !lostAbilities(target)) || arnCamelCovers(target))) { log(`${n} damage from ${src.card.name} to ${target.card.name} is prevented.`); return; }
        return dmg.apply(this, arguments);
    };
    // Library of Alexandria
    const ca = canActivate;
    canActivate = function (P, o, a) { if (a.arnSeven && P.hand.length !== 7) return false; return ca.apply(this, arguments); };
    // Abu Ja'far: who he was blocking or blocked by is taken as he leaves
    const lb = leaveBattlefield;
    leaveBattlefield = function (o, zone) {
        if (o && G && zone === 'gy' && onBf(o.uid) && Rx(o).arnJafar && !lostAbilities(o)) {
            const blocks = G.blocks || {};
            const uids = [...new Set([...(blocks[o.uid] || []), ...Object.keys(blocks).filter(a => blocks[a].includes(o.uid)).map(Number)])];
            if (uids.length) (G.trigQ = G.trigQ || []).push({ P: G.players[o.owner], o, effects: [cmd('arn_jafar', { uids })] });
        }
        const r = lb.apply(this, arguments);
        if (o) { delete o.arnZero; delete o.arnNoRegen; }
        return r;
    };
}

Object.assign(CMD, {
    arn_destroy(P, e, t, src) { if (t && t.o && onBf(t.o.uid)) destroy(t.o, src.card.name); },
    arn_tap(P, e, t, src) { const x = t && t.o; if (x && onBf(x.uid)) { x.tapped = true; log(`${src.card.name} taps ${x.card.name}.`); } },
    arn_noRegen(P, e, t, src) { const x = t && t.o; if (x && onBf(x.uid)) { x.arnNoRegen = G.turn; x.regen = 0; log(`${x.card.name} can't be regenerated this turn.`); } },
    arn_queen(P, e, t, src) { const x = t && t.o; if (x && x !== src && onBf(x.uid)) { x.baseSet = { turn: G.turn, p: 0, q: 2 }; log(`${x.card.name} has base power and toughness 0/2 until end of turn.`); sba(); } },
    arn_powerZero(P, e, t, src) { const x = t && t.o; if (x && onBf(x.uid)) { x.arnZero = { turn: G.turn, was: x.baseSet }; log(`${x.card.name} has base power 0 until end of turn.`); } },
    arn_oasis(P, e, t, src) { const x = t && t.o; if (x && onBf(x.uid)) { x.prevent = { turn: G.turn, n: (x.prevent && x.prevent.turn === G.turn ? x.prevent.n : 0) + 1 }; log(`The next 1 damage to ${x.card.name} this turn is prevented.`); } },
    arn_regen(P, e, t, src) { const x = t && t.o; if (x && onBf(x.uid)) { x.regen = (x.regen || 0) + 1; log(`${x.card.name} gets a regeneration shield.`); } },
    arn_valley(P, e, t, src) {
        const n = (src.arnSacTou || []).pop() || 0; // taken as the cost was paid (activate, 15-rules-conditions.js)
        if (n > 0) { P.life += n; log(`${P.name} ${you(P) ? 'gain' : 'gains'} ${n} life.`); fire('gainLife', { P, n }); }
    },
    arn_ghoul(P, e, t, src) { const n = G.diedN && G.diedN.turn === G.turn ? G.diedN.n : 0; if (n && onBf(src.uid)) { putCounters(src, n, P); log(`${src.card.name} gets ${n} +1/+1 counter${n === 1 ? '' : 's'}.`); } },
    arn_mutate(P, e, t, src) {
        const h = src.attachedTo ? onBf(src.attachedTo) : null;
        if (!h || cmdNoMinus(h)) return;
        h.counters -= 1; if (typeof ecMinusPut === 'function') ecMinusPut(h, 1, P);
        log(`${h.card.name} gets a -1/-1 counter.`); sba();
    },
    arn_sindbad(P, e, t, src) {
        const had = new Set(P.hand);
        drawCards(P, 1);
        P.hand.filter(c => !had.has(c)).forEach(c => {
            log(`${P.name} ${you(P) ? 'reveal' : 'reveals'} ${c.card.name}.`);
            if (/\bLand\b/.test(c.card.type)) return;
            pull(P.hand, c); P.gy.push(c); c.discardTurn = G.turn; noteDiscard(P, 1); log(`${P.name} ${you(P) ? 'discard' : 'discards'} ${c.card.name}.`); fire('discarded', { P, o: c });
        });
    },
    arn_egg(P, e, t, src) { (G.leaEndQ = G.leaEndQ || []).push({ P, o: src, id: 'arn_hatch', extra: {} }); },
    async arn_hatch(P, e, t, src) { await resolveEffects(P, [{ t: 'token', n: 1, p: 4, q: 4, name: 'red Bird', kw: ['flying'] }], null, src); },
    arn_jafar(P, e, t, src) {
        e.uids.map(onBf).filter(x => x && isCreature(x)).forEach(x => { x.regen = 0; destroy(x, src.card.name); });
        sba();
    },
    arn_piety() {
        const uids = new Set(Object.entries(G.blocks || {}).filter(([a]) => onBf(Number(a))).flatMap(([, bs]) => bs));
        [...uids].map(onBf).filter(Boolean).forEach(x => { x.tq += 3; });
        log('Blocking creatures get +0/+3 until end of turn.');
    },
    async arn_ogress(P, e, t, src) {
        const plan = planPayment(P, parseCost('{2}'));
        // the computer pays whenever it can
        const pay = !!plan && (lea1Human(P) ? await askYes(P, `${src.card.name}: pay {2}? (Otherwise it deals 3 damage to you.)`, { card: src.card, yes: 'Pay {2}', no: 'Take 3' }) : true);
        if (pay) { plan.forEach(x => tapSource(P, x)); log(`${P.name} ${you(P) ? 'pay' : 'pays'} {2} for ${src.card.name}.`); return; }
        damage(P, 3, src);
    },
    arn_mijae(P, e, t, src) {
        if (!onBf(src.uid)) return;
        const won = flipCoin(P);
        log(`${P.name} ${you(P) ? 'flip' : 'flips'} a coin for ${src.card.name} and ${won ? (you(P) ? 'win' : 'wins') : (you(P) ? 'lose' : 'loses')}.`);
        if (won) return;
        G.attackers = G.attackers.filter(u => u !== src.uid); delete G.blocks[src.uid]; delete src.atkTo; delete src.attackPW; src.tapped = true;
        log(`${src.card.name} is removed from combat.`);
    },
    arn_ghazban(P, e, t, src) { const R = arnRichest(); if (R && onBf(src.uid)) giveControl(src, R); },
});
