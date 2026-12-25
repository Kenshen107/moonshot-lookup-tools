// Spellslinger Duels - Limited Edition Alpha, batch 8 (2026-12-24). Rules pack: rules/lea8.js. Test: tests/suites/lea8.js.
// Cards: Cyclopean Tomb, Personal Incarnation, Vesuvan Doppelganger.
// Uses helpers from 15zz-lea1.js and 15zz-lea4.js.

{
    const lb = leaveBattlefield;
    leaveBattlefield = function (o) { const r = lb.apply(this, arguments); if (o) { delete o.leaPI; if (o.ctr) delete o.ctr.mire; } return r; };

    const pm = permMatches;
    permMatches = function (o, f, P) { return f === 'lea_nonswamp' ? /\bLand\b/.test(o.card.type) && !hasType(o, 'Swamp') : pm.apply(this, arguments); };

    // ---- Personal Incarnation: only the owner, whoever controls it ----
    const ca = canActivate;
    canActivate = function (P, o, a) {
        if (a.leaOwner) { const owner = o.realOwner ?? o.owner; if (owner !== P.i || (a.leaOwner === 'away') !== (o.owner !== P.i)) return false; }
        return ca.apply(this, arguments);
    };
    const dmg = damage;
    damage = function (target, n, src) {
        if (!G || n <= 0) return dmg.apply(this, arguments);
        if (target.life === undefined && target.leaPI && target.leaPI.turn === G.turn && target.leaPI.n > 0) {
            target.leaPI.n--;
            const owner = G.players[target.realOwner ?? target.owner];
            log(`1 damage to ${target.card.name} is dealt to ${you(owner) ? 'you' : owner.name} instead.`);
            damage(owner, 1, src);
            return n > 1 ? damage(target, n - 1, src) : undefined;
        }
        return dmg.apply(this, arguments);
    };
}

Object.assign(CMD, {
    lea_mire(P, e, t, src) {
        const l = t && t.o;
        if (!l || !onBf(l.uid)) return;
        l.ctr.mire = (l.ctr.mire || 0) + 1;
        (src.leaMired = src.leaMired || []).push(l.uid);
        log(`${l.card.name} gets a mire counter and is a Swamp.`);
        sba();
    },
    // The Tomb is gone: at each of your upkeeps from now on, one land it mired is cleaned
    lea_tombGone(P, e, t, src) {
        const owner = G.players[src.realOwner ?? src.owner] || P;
        if ((src.leaMired || []).length) (G.leaTombs = G.leaTombs || []).push({ P: owner.i, src, lands: [...new Set(src.leaMired)] });
    },
    async lea_tombClean(P, e, t, src) {
        const q = e.tomb, lands = q.lands.map(onBf).filter(Boolean);
        if (!lands.length) return;
        const best = lands.slice().sort((a, b) => (b.owner === P.i) - (a.owner === P.i))[0];
        const l = (lea1Human(P) && lands.length > 1 ? await pickCard(P, lands, `${src.card.name}: remove the mire counters from which land?`, { required: true }) : null) || best;
        q.lands = q.lands.filter(u => u !== l.uid);
        delete l.ctr.mire;
        log(`${src.card.name}: the mire counters leave ${l.card.name}.`);
        sba();
    },
    lea_incarnate(P, e, t, src) {
        if (!onBf(src.uid)) return;
        src.leaPI = { turn: G.turn, n: (src.leaPI && src.leaPI.turn === G.turn ? src.leaPI.n : 0) + 1 };
    },
    lea_incarnateDies(P, e, t, src) {
        const owner = G.players[src.realOwner ?? src.owner];
        if (!owner || owner.life <= 0) return;
        const n = Math.ceil(owner.life / 2);
        owner.life -= n; owner.lostTurn = G.turn;
        log(`${owner.name} ${you(owner) ? 'lose' : 'loses'} ${n} life (${src.card.name}).`);
    },
    async lea_vesuvan(P, e, t, src) {
        const x = t && t.o;
        if (!x || !onBf(src.uid) || !onBf(x.uid) || x === src) return;
        if (lea1Human(P) && !(await askYes(P, `${src.card.name}: become a copy of ${x.card.name}?`, { card: x.card }))) return;
        if (!src.copyOf) src.copyOf = src.card;
        const ability = 'At the beginning of your upkeep, you may have this creature become a copy of target creature, except it doesn\'t copy that creature\'s color and it has this ability.';
        const text = (x.card.text || '').split('\n').filter(l => l !== ability).concat(ability).join('\n').trim();
        src.card = { ...x.card, id: `${x.card.id}-copy${uidSeq}-${G.turn}`, colors: src.copyOf.colors, text };
        bumpCaches(); attVer++;
        log(`The Doppelganger is now a copy of ${x.card.name}.`);
    }
});

// The mire counters come off one land at each of the Tomb owner's upkeeps
{
    const f = fire;
    fire = function (ev) {
        if (ev === 'upkeep' && G && G.leaTombs) G.leaTombs.filter(q => q.P === G.active).forEach(q => (G.trigQ = G.trigQ || []).push({ P: G.players[q.P], o: q.src, effects: [cmd('lea_tombClean', { tomb: q })] }));
        return f.apply(this, arguments);
    };
}
