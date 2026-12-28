// Spellslinger Duels - Limited Edition Alpha, batch 1 (2026-12-23). CMD ids start with lea_. Rules pack: rules/lea1.js. Test: tests/suites/lea1.js.
// Cards: Flashfires, Tsunami, Plague Rats, Keldon Warlord, Cursed Land, Warp Artifact, Feedback, Karma, Psychic Venom, Lifetap, Cockatrice,
// Thicket Basilisk, Force of Nature, Lord of the Pit, Demonic Hordes, Meekstone, Winter Orb, Smoke, Stasis, Pestilence.

const lea1Human = P => !(P.isAI || (AUTOPLAY && !window.__PRE_FORCE));
const lea1Land = o => /\bLand\b/.test(o.card.type);
const lea1Active = o => !lostAbilities(o);

// ---- Flashfires, Tsunami ----
{
    const wm = wipeMatches;
    wipeMatches = function (o, what, P) {
        if (what === 'Plains') return lea1Land(o) && hasType(o, 'Plains');
        if (what === 'Islands') return lea1Land(o) && hasType(o, 'Island');
        return wm.apply(this, arguments);
    };
}

// ---- Plague Rats, Keldon Warlord: characteristic-defining power and toughness ----
COUNT_EXTRA.push(
    [/^(?:the number of )?creatures named ~ on the battlefield$/, () => o => allPerms().filter(x => isCreature(x) && x.card.name === o.card.name).length],
    [/^(?:the number of )?non-Wall creatures you control$/, () => o => G.players[o.owner].bf.filter(x => isCreature(x) && !hasType(x, 'Wall')).length]
);

// A permanent that leaves and comes back is a new object (400.7): count departures so delayed effects don't follow it
{
    const lb = leaveBattlefield;
    leaveBattlefield = function (o, zone) { if (o && G && onBf(o.uid)) o.leaLeft = (o.leaLeft || 0) + 1; return lb.apply(this, arguments); };
}

Object.assign(TRIG_FN, {
    lea_venom: (o, ctx) => { if (!ctx.o || ctx.o.uid !== o.attachedTo) return false; o.leaVictim = ctx.o.owner; return true; },
    lea_lifetap: (o, ctx) => !!ctx.o && ctx.o.owner !== o.owner && hasType(ctx.o, 'Forest'),
    lea_noCreatures: () => !allPerms().some(isCreature),
    // Queues one trigger per non-Wall creature itself, so it never matches as an ordinary trigger
    lea_gaze: (o, ctx, tr) => {
        if (lostAbilities(o)) return false;
        let others = [];
        if (tr.ev === 'blocked') { if (ctx.o === o) others = (G.blocks[o.uid] || []).map(onBf); }
        else if ((ctx.list || []).includes(o)) others = Object.entries(G.blocks).filter(([, bs]) => bs.includes(o.uid)).map(([a]) => onBf(Number(a)));
        others.filter(x => x && !hasType(x, 'Wall')).forEach(x => (G.trigQ = G.trigQ || []).push({ P: G.players[o.owner], o, effects: [cmd('lea_gaze', { uid: x.uid, left: x.leaLeft || 0 })] }));
        return false;
    }
});

async function lea1Upkeep(P, src, cost, question) {
    const plan = planPayment(P, parseCost(cost));
    if (!plan) return false;
    if (lea1Human(P) && !(await askYes(P, question, { card: src.card }))) return false;
    plan.forEach(x => tapSource(P, x));
    log(`${P.name} ${you(P) ? 'pay' : 'pays'} ${cost} for ${src.card.name}.`);
    return true;
}

Object.assign(CMD, {
    // "that player": the trigger is for the upkeep being taken
    lea_hostDamage(P, e, t, src) { damage(G.players[G.active], 1, src); },
    lea_karma(P, e, t, src) {
        const X = G.players[G.active], n = X.bf.filter(x => hasType(x, 'Swamp')).length;
        if (n) { log(`${src.card.name} deals ${n} damage to ${X.name}.`); damage(X, n, src); }
    },
    lea_venom(P, e, t, src) {
        const h = src.attachedTo ? onBf(src.attachedTo) : null;
        const X = G.players[h ? h.owner : src.leaVictim];
        if (X) { log(`${src.card.name} deals 2 damage to ${X.name}.`); damage(X, 2, src); }
    },
    lea_lifetap(P) { gainLifeFor(P, 1); },
    lea_gaze(P, e, t, src) {
        const name = src.card.name;
        (G.eocQ = G.eocQ || []).push(() => { const v = onBf(e.uid); if (v && (v.leaLeft || 0) === e.left) destroy(v, `is destroyed (${name})`); });
    },
    async lea_forceOfNature(P, e, t, src) {
        if (await lea1Upkeep(P, src, '{G}{G}{G}{G}', `${src.card.name}: pay {G}{G}{G}{G}? (Cancel = it deals 8 damage to you.)`)) return;
        log(`${src.card.name} deals 8 damage to ${P.name}.`); damage(P, 8, src);
    },
    async lea_lordOfThePit(P, e, t, src) {
        const pool = P.bf.filter(x => isCreature(x) && x !== src).sort((a, b) => creatureValue(a) - creatureValue(b));
        if (!pool.length) { log(`${src.card.name} deals 7 damage to ${P.name}.`); damage(P, 7, src); return; }
        const pick = (lea1Human(P) && pool.length > 1 ? await pickCard(P, pool, `${src.card.name}: sacrifice a creature`, { required: true }) : null) || pool[0];
        log(`${P.name} ${you(P) ? 'sacrifice' : 'sacrifices'} ${pick.card.name}.`); fire('sacrificed', { o: pick }); dieOrLeave(pick, 'gy');
    },
    async lea_hordes(P, e, t, src) {
        if (await lea1Upkeep(P, src, '{B}{B}{B}', `${src.card.name}: pay {B}{B}{B}? (Cancel = tap it and an opponent chooses a land of yours to be sacrificed.)`)) return;
        if (onBf(src.uid) && !src.tapped) { src.tapped = true; fire('tapped', { o: src }); }
        const lands = P.bf.filter(lea1Land);
        if (!lands.length) return;
        // "an opponent's choice": the controller picks which opponent chooses
        const rivals = foes(P);
        let O = rivals[0];
        if (rivals.length > 1 && lea1Human(P)) { const w = await pickWord(P, `${src.card.name}: which opponent chooses the land?`, rivals.map(X => X.name)); O = rivals.find(X => X.name === w) || rivals[0]; }
        if (!O) return;
        const pool = lands.slice().sort((a, b) => permValue(b) - permValue(a));
        const pick = (lea1Human(O) && pool.length > 1 ? await pickCard(O, pool, `${src.card.name}: choose the land ${P.name} sacrifices`, { required: true }) : null) || pool[0];
        log(`${P.name} ${you(P) ? 'sacrifice' : 'sacrifices'} ${pick.card.name} (${O.name}'s choice).`); fire('sacrificed', { o: pick }); dieOrLeave(pick, 'gy');
    },
    lea_pestilence(P, e, t, src) {
        if (!onBf(src.uid) || allPerms().some(isCreature)) return; // intervening "if" (603.4)
        log(`${src.card.name} is sacrificed.`); fire('sacrificed', { o: src }); dieOrLeave(src, 'gy');
    }
});

// ---- Untap restrictions (called from beginTurn in 06-engine.js) ----
function lea1Stasis() { return allPerms().some(a => Rx(a).leaStasis && lea1Active(a)); }
// The permanents of P that a "can't untap" effect keeps tapped this untap step
async function lea1UntapLocks(P) {
    const held = new Set();
    const perms = allPerms().filter(lea1Active);
    const stuck = o => o.skipUntap || (o.ctr.stun || 0) > 0 || has(o, 'nountap');
    if (perms.some(a => Rx(a).leaMeekstone)) P.bf.filter(o => o.tapped && isCreature(o) && pow(o) >= 3).forEach(o => held.add(o));
    // Choose at most one of the group to untap; every other one stays tapped
    const onlyOne = async (group, label, taken) => {
        const pool = group.filter(o => !held.has(o) && !stuck(o)).sort((a, b) => permValue(b) - permValue(a));
        let pick = taken || null;
        if (!pick && pool.length) pick = (lea1Human(P) && pool.length > 1 ? await pickCard(P, pool, `Untap step: choose the one ${label} to untap`, { required: true }) : null) || pool[0];
        group.filter(o => o !== pick).forEach(o => held.add(o));
        return pick;
    };
    let creature = null;
    if (perms.some(a => Rx(a).leaSmoke)) creature = await onlyOne(P.bf.filter(o => o.tapped && isCreature(o)), 'creature', null);
    if (perms.some(a => Rx(a).leaWinterOrb && !a.tapped)) await onlyOne(P.bf.filter(o => o.tapped && lea1Land(o)), 'land', creature && lea1Land(creature) ? creature : null);
    return held;
}
