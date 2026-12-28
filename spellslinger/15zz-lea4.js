// Spellslinger Duels - Limited Edition Alpha, batch 4 (2026-12-24). Rules pack: rules/lea4.js. Test: tests/suites/lea4.js.
// Cards: Animate Artifact, Balance, Berserk, Clockwork Beast, Conversion, Fork, Gaea's Liege, Island Sanctuary, Sunglasses of Urza,
// Veteran Bodyguard, Time Vault, Rock Hydra, Reverse Damage, Jade Monolith. Uses helpers from 15zz-lea1.js and 15zz-lea3.js.

// ---- Animate Artifact (read by isCreature through leaLandCreature, and by basePT through leaAnimPT) ----
const lea4Animated = o => !!G && !!o.uid && !/\bCreature\b/.test(o.card.type) && !(o.crewed === G.turn) && !(o.animated && o.animated.turn === G.turn) && !o.permAnimated
    && leaLandMakers().some(a => Rx(a).leaAnimate) && attachmentsOf(o.uid).some(a => Rx(a).leaAnimate && !lostAbilities(a));
{
    const land = leaLandCreature;
    leaLandCreature = function (o) { return lea4Animated(o) || land.apply(this, arguments); };
}
function leaAnimPT(o) { return lea4Animated(o) ? o.card.cmc || 0 : 1; }

// ---- Conversion, Gaea's Liege: a land's type is replaced (305.7: it loses its other land types and its abilities) ----
const LEA4_MANA = { Plains: 'W', Forest: 'G', Swamp: 'B' };
function lea4WantType(o) {
    if (!/\bLand\b/.test(o.card.type) && !o.leaTypeWas) return null;
    const src = o.leaForestBy && onBf(o.leaForestBy.uid);
    if (src && (src.leaLeft || 0) === o.leaForestBy.left) return 'Forest';
    if (o.ctr && o.ctr.mire > 0) return 'Swamp'; // Cyclopean Tomb (lea8)
    const printed = (o.leaTypeWas || o.leaBellWas || o.card).type;
    return /\bMountain\b/.test(printed) && allPerms().some(a => Rx(a).leaConversion && lea1Active(a)) ? 'Plains' : null;
}
function lea4SetType(o, want) {
    if ((o.leaTypeIs || null) === want) return;
    if (o.leaBellWas) { o.card = o.leaBellWas; delete o.leaBellWas; } // Kormus Bell puts its color back on in the same pass
    if (o.leaTypeWas) { o.card = o.leaTypeWas; delete o.leaTypeWas; delete o.leaTypeIs; }
    if (want) {
        o.leaTypeWas = o.card; o.leaTypeIs = want;
        o.card = { ...o.card, type: `${o.card.type.split('—')[0].trim()} — ${want}`, text: `({T}: Add {${LEA4_MANA[want]}}.)` };
    }
    bumpCaches(); attVer++;
}
{
    const run = sba;
    sba = function () { if (G) allPerms().forEach(o => lea4SetType(o, lea4WantType(o))); return run.apply(this, arguments); };
    const lb = leaveBattlefield;
    leaveBattlefield = function (o) {
        const r = lb.apply(this, arguments);
        if (o) { if (o.leaTypeWas) { o.card = o.leaTypeWas; delete o.leaTypeWas; delete o.leaTypeIs; } delete o.leaForestBy; delete o.leaJade; if (o.ctr) delete o.ctr['+1/+0']; }
        return r;
    };
    const pm = permMatches;
    permMatches = function (o, f, P) { return f === 'lea_land' ? /\bLand\b/.test(o.card.type) : pm.apply(this, arguments); };
    const sm = stackMatches;
    stackMatches = function (it, f) { return f === 'lea_instsorc' ? it.kind === 'spell' && ['instant', 'sorcery'].includes(Rx(it.o).kind) : sm.apply(this, arguments); };
    const cf = countFn;
    countFn = function (phrase) {
        if (phrase !== 'lea_liege') return cf.apply(this, arguments);
        return o => {
            if (!G) return 0;
            const atk = G.attackers.includes(o.uid);
            const who = atk ? G.players[o.atkTo ?? G.defender ?? foes(ctrl(o))[0].i] : ctrl(o);
            return who.bf.filter(l => hasType(l, 'Forest')).length;
        };
    };
    const bo = buffsOn;
    buffsOn = function (o) { const b = bo.apply(this, arguments), k = o.ctr && o.ctr['+1/+0']; return k ? { ...b, p: b.p + k } : b; };
    const put = putOntoBattlefield;
    putOntoBattlefield = function (P, o) {
        const r = put.apply(this, arguments);
        if (o && onBf(o.uid) && Rx(o).leaSeven) addNamedCounter(o, '+1/+0', 7);
        return r;
    };
}
// Clockwork Beast: called by 06-engine.js at end of combat, while attackers and blockers are still marked
function leaEndCombat() {
    [...new Set([...G.attackers, ...Object.values(G.blocks || {}).flat()])].map(onBf)
        .filter(x => x && Rx(x).leaClockwork && x.ctr['+1/+0'] > 0 && !lostAbilities(x))
        .forEach(x => { x.ctr['+1/+0']--; log(`${x.card.name} winds down (${x.ctr['+1/+0']} +1/+0 counters).`); });
}

// ---- Berserk ----
{
    const cc = canCastNow;
    canCastNow = function (P, o) {
        if (o && o.card && Rx(o).leaBeforeDamage && !['beginning', 'upkeep', 'main1', 'combat', 'declareAttackers', 'declareBlocks', 'afterBlocks'].includes(G.phase)) return false;
        return cc.apply(this, arguments);
    };
}

// ---- Sunglasses of Urza (read by planPayment in 06-engine.js) ----
const leaWhiteAsRed = P => P.bf.some(a => Rx(a).leaWhiteAsRed && lea1Active(a));

// ---- Damage: Rock Hydra, Veteran Bodyguard, Reverse Damage, Jade Monolith ----
{
    const dmg = damage;
    damage = function (target, n, src) {
        if (!G || n <= 0) return dmg.apply(this, arguments);
        const sid = src && src.uid;
        if (target.life !== undefined) {
            const i = (target.leaReverse || []).findIndex(s => s.turn === G.turn && s.uid === sid);
            if (i >= 0) {
                target.leaReverse.splice(i, 1);
                if (G.noPrevent !== G.turn) { log(`${n} damage from ${src.card.name} is prevented (Reverse Damage).`); gainLifeFor(target, n); return; }
            }
            const unblocked = sid !== undefined && G.attackers.includes(sid) && !((G.blocks || {})[sid] || []).length && (G.inCombatDamage || G.phase === 'afterBlocks');
            const guard = unblocked && target.bf.find(x => Rx(x).leaGuard && !x.tapped && isCreature(x) && !lostAbilities(x));
            if (guard) { log(`${n} damage is dealt to ${guard.card.name} instead.`); return dmg.call(this, guard, n, src); }
        } else if (target.card && target.uid !== undefined) {
            const i = (target.leaJade || []).findIndex(s => s.turn === G.turn && s.uid === sid);
            if (i >= 0 && isCreature(target)) {
                const [s] = target.leaJade.splice(i, 1);
                log(`${src.card.name} deals that damage to ${G.players[s.to].name} instead (Jade Monolith).`);
                return damage(G.players[s.to], n, src);
            }
            if (Rx(target).leaRockHydra && !lostAbilities(target) && isCreature(target) && !protFrom(target, src)) {
                const stop = G.noPrevent !== G.turn;
                let left = n;
                // the paid shield first, so it saves a counter
                if (stop && target.prevent && target.prevent.turn === G.turn && target.prevent.n > 0) { const k = Math.min(left, target.prevent.n); target.prevent.n -= k; left -= k; }
                const k = Math.min(left, Math.max(0, target.counters));
                target.counters -= k;
                if (stop) left -= k;
                if (k) log(`${target.card.name} loses ${k} +1/+1 counter${k === 1 ? '' : 's'}${stop ? ' and prevents that damage' : ''}.`);
                return left > 0 ? dmg.call(this, target, left, src) : undefined;
            }
        }
        return dmg.apply(this, arguments);
    };
}
// "A source of your choice": a permanent, or a spell or ability's card on the stack
async function lea4Source(P, title) {
    const list = [...new Set([...G.stack.map(it => it.o).filter(Boolean), ...allPerms()])].filter(o => o.card);
    if (!list.length) return null;
    if (lea1Human(P)) return pickCard(P, list, title, { required: true });
    const theirs = list.filter(o => o.owner !== P.i);
    return theirs.find(o => G.stack.some(it => it.o === o)) || theirs.sort((a, b) => (isCreature(b) ? pow(b) : -1) - (isCreature(a) ? pow(a) : -1))[0] || list[0];
}

// ---- Island Sanctuary ----
async function leaSanctuary(P) {
    const a = P.bf.find(x => Rx(x).leaSanctuary && lea1Active(x));
    if (!a) return false;
    const ground = foes(P).flatMap(F => F.bf).filter(o => isCreature(o) && !has(o, 'flying') && !has(o, 'islandwalk')).reduce((n, o) => n + Math.max(0, pow(o)), 0);
    const yes = lea1Human(P) ? await askYes(P, `${a.card.name}: skip your draw? Only flyers and islandwalkers can attack you until your next turn.`, { card: a.card, yes: 'Skip the draw', no: 'Draw' }) : ground >= Math.ceil(P.life / 3);
    if (yes) { P.leaSanct = true; log(`${P.name} ${you(P) ? 'skip' : 'skips'} the draw (${a.card.name}).`); }
    return yes;
}
// Called by declareAttackers once each attacker has its player
function leaSanctuaryFilter(P, list) {
    return list.filter(o => {
        const D = G.players.length > 2 ? G.players[o.atkTo] : opp(P);
        if (!D || !D.leaSanct || o.attackPW || has(o, 'flying') || has(o, 'islandwalk')) return true;
        log(`${o.card.name} can't attack ${you(D) ? 'you' : D.name} (Island Sanctuary).`);
        return false;
    });
}

// ---- Time Vault: asked before the turn begins (beginTurn in 06-engine.js) ----
async function leaTimeVault(P) {
    const v = P.bf.find(x => Rx(x).leaVault && x.tapped && !lostAbilities(x));
    if (!v || !lea1Human(P)) return false; // the computer keeps its turn
    if (!(await askYes(P, `${v.card.name}: skip this turn to untap it?`, { card: v.card, yes: 'Skip the turn', no: 'Take the turn' }))) return false;
    v.tapped = false;
    log(`${P.name} ${you(P) ? 'skip' : 'skips'} the turn and ${you(P) ? 'untap' : 'untaps'} ${v.card.name}.`);
    return true;
}
{
    const bt = beginTurn;
    beginTurn = function () { if (G && !G.over) G.players[G.active].leaSanct = false; return bt.apply(this, arguments); };
}

Object.assign(CMD, {
    // Balance: everyone chooses in turn order, then each step's cards go together
    async lea_balance(P) {
        const order = [G.players[G.active], ...G.players.filter(X => X.i !== G.active)].filter(X => !X.out);
        const step = async (zoneOf, verb, go) => {
            const low = Math.min(...order.map(X => zoneOf(X).length)), going = [];
            for (const X of order) {
                const pool = zoneOf(X).slice();
                let drop = pool.length - low;
                while (drop-- > 0) {
                    const pick = (lea1Human(X) ? await pickCard(X, pool, `Balance: choose a card to ${verb} (${drop + 1} left)`, { required: true }) : null)
                        || pool.slice().sort((a, b) => permValue(a) - permValue(b))[0];
                    pool.splice(pool.indexOf(pick), 1);
                    going.push([X, pick]);
                }
            }
            going.forEach(([X, c]) => go(X, c));
        };
        const sacrifice = (X, o) => { if (!onBf(o.uid)) return; log(`${X.name} ${you(X) ? 'sacrifice' : 'sacrifices'} ${o.card.name}.`); fire('sacrificed', { o }); dieOrLeave(o, 'gy'); };
        await step(X => X.bf.filter(o => /\bLand\b/.test(o.card.type)), 'sacrifice', sacrifice);
        await step(X => X.hand, 'discard', (X, c) => { pull(X.hand, c); X.gy.push(c); c.discardTurn = G.turn; log(`${X.name} ${you(X) ? 'discard' : 'discards'} ${c.card.name}.`); });
        discardWatch();
        await step(X => X.bf.filter(isCreature), 'sacrifice', sacrifice);
    },
    lea_berserk(P, e, t) {
        const x = t && t.o;
        if (!x || !onBf(x.uid)) return;
        const n = Math.max(0, pow(x));
        x.tp += n; x.tkw.push('trample');
        log(`${x.card.name} goes berserk: +${n}/+0 and trample.`);
        (G.leaEndQ = G.leaEndQ || []).push({ P, o: x, id: 'lea_berserkEnd', extra: { uid: x.uid, left: x.leaLeft || 0 } });
    },
    lea_berserkEnd(P, e) { const x = onBf(e.uid); if (x && (x.leaLeft || 0) === e.left && x.attackedTurn === G.turn) destroy(x, 'Berserk'); },
    async lea_wind(P, e, t, src) {
        if (!onBf(src.uid)) return;
        const max = Math.max(0, Math.min(e.n || 0, 7 - (src.ctr['+1/+0'] || 0)));
        if (!max) return;
        const k = lea1Human(P) && max > 1 ? max - await askMode(P, `${src.card.name}: how many +1/+0 counters?`, Array.from({ length: max }, (x, i) => String(max - i))) : max;
        addNamedCounter(src, '+1/+0', k);
        log(`${src.card.name} is wound up (+${k}/+0).`);
    },
    async lea_fork(P, e, t, src) {
        const it = t && t.item;
        if (!it || !G.stack.includes(it) || it.kind !== 'spell') return;
        const red = { ...it.o, owner: P.i, card: { ...it.o.card, colors: ['R'] } };
        await copySpellItem(P, { ...it, o: red }, { retarget: true });
    },
    lea_forest(P, e, t, src) {
        const l = t && t.o;
        if (!l || !onBf(l.uid) || !onBf(src.uid)) return;
        l.leaForestBy = { uid: src.uid, left: src.leaLeft || 0 };
        log(`${l.card.name} becomes a Forest.`);
        sba();
    },
    lea_hydraShield(P, e, t, src) {
        if (!onBf(src.uid)) return;
        src.prevent = { turn: G.turn, n: (src.prevent && src.prevent.turn === G.turn ? src.prevent.n : 0) + 1 };
    },
    lea_hydraGrow(P, e, t, src) { if (onBf(src.uid)) putCounters(src, 1, P); },
    async lea_reverse(P, e, t, src) {
        const s = await lea4Source(P, 'Reverse Damage: choose a source');
        if (!s) return;
        (P.leaReverse = (P.leaReverse || []).filter(x => x.turn === G.turn)).push({ turn: G.turn, uid: s.uid });
        log(`${P.name} ${you(P) ? 'choose' : 'chooses'} ${s.card.name} (Reverse Damage).`);
    },
    async lea_monolith(P, e, t, src) {
        const x = t && t.o;
        if (!x || !onBf(x.uid)) return;
        const s = await lea4Source(P, `${src.card.name}: choose a source`);
        if (!s) return;
        (x.leaJade = (x.leaJade || []).filter(y => y.turn === G.turn)).push({ turn: G.turn, uid: s.uid, to: P.i });
        log(`${src.card.name} will turn damage from ${s.card.name} away from ${x.card.name}.`);
    }
});
