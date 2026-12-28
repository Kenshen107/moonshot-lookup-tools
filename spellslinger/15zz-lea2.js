// Spellslinger Duels - Limited Edition Alpha, batch 2 (2026-12-24). Rules pack: rules/lea2.js. Test: tests/suites/lea2.js.
// Cards: Chaoslace, Deathlace, Lifelace, Purelace, Thoughtlace, Dingus Egg, Creature Bond, Power Surge, Power Leak, The Hive, Steal Artifact,
// Gauntlet of Might, Invisibility, Instill Energy, Animate Wall, Mana Short, Scavenging Ghoul, Paralyze, Fastbond, Aspect of Wolf.
// Uses lea1Human, lea1Land and lea1Active from 15zz-lea1.js.

const lea2On = (o, key) => attachmentsOf(o.uid).some(a => Rx(a)[key] && lea1Active(a));
// Used by canAttackWith (06-engine.js): "can attack as though it had haste" / "as though it didn't have defender"
function leaAttackHaste(o) { return !!(G && o.uid) && lea2On(o, 'leaAttackHaste'); }
function leaWallAttack(o) { return !!(G && o.uid) && lea2On(o, 'leaWallAttack'); }

{
    const pm = permMatches;
    permMatches = function (o, f, P) {
        if (f === 'lea_lace') return true;
        if (f === 'lea_wall') return isCreature(o) && hasType(o, 'Wall');
        return pm.apply(this, arguments);
    };
    const vt = validTargets;
    validTargets = function (P, e, src) {
        const out = vt.apply(this, arguments);
        if (e.filter === 'lea_lace') out.push(...G.stack.filter(it => it.kind === 'spell' && it.o !== src).map(item => ({ item })));
        return out;
    };
}

// ---- The Laces: the color lasts as long as the object does (it survives a permanent spell resolving, 400.7a) ----
function lea2Paint(o) { if (o.leaColor && (o.card.colors || []).join('') !== o.leaColor) o.card = { ...o.card, colors: [o.leaColor] }; }
function lea2Unpaint(o) { if (!o.leaColor) return; o.card = o.front || o.leaPrinted || o.card; delete o.leaColor; delete o.leaPrinted; }
{
    const run = sba;
    sba = function () {
        if (G) {
            G.players.forEach(X => [X.hand, X.library, X.gy, X.exile, X.command].forEach(z => (z || []).forEach(lea2Unpaint)));
            allPerms().forEach(lea2Paint);
        }
        return run.apply(this, arguments);
    };
    const ms = moveSpellCard;
    moveSpellCard = function (o) { if (o) lea2Unpaint(o); return ms.apply(this, arguments); };
}

// ---- Dingus Egg (the land's controller as it left) and leaving with a lace ----
{
    const lb = leaveBattlefield;
    leaveBattlefield = function (o, zone) {
        const was = !!(o && G && onBf(o.uid));
        if (was && zone === 'gy' && lea1Land(o)) {
            const who = o.owner;
            allPerms().filter(a => Rx(a).leaDingus && lea1Active(a)).forEach(a => (G.trigQ = G.trigQ || []).push({ P: G.players[a.owner], o: a, effects: [cmd('lea_dingus', { who })] }));
        }
        const r = lb.apply(this, arguments);
        if (was) lea2Unpaint(o); // after: "dies" abilities still see the color it had
        return r;
    };
}

// ---- Gauntlet of Might: each one adds {R} when a Mountain is tapped for mana ----
{
    const mo = manaOf;
    manaOf = function (o) {
        let m = mo.apply(this, arguments);
        if (!m || !G || !o.uid || !lea1Land(o) || !hasType(o, 'Mountain')) return m;
        const k = allPerms().filter(a => Rx(a).leaGauntlet && lea1Active(a)).length;
        return k ? { ...m, n: (m.n || 1) + k, extra: [...(m.extra || []), ...Array(k).fill('R')] } : m;
    };
}

// ---- Aspect of Wolf ----
{
    const bo = buffsOn;
    buffsOn = function (o) {
        const b = bo.apply(this, arguments);
        attachmentsOf(o.uid).filter(a => Rx(a).leaWolf && lea1Active(a)).forEach(a => {
            const n = G.players[a.owner].bf.filter(x => hasType(x, 'Forest')).length;
            b.p += Math.floor(n / 2); b.q += Math.ceil(n / 2);
        });
        return b;
    };
}

// ---- Fastbond ----
{
    const pl = playLand;
    playLand = async function (P, o) {
        const bonds = P.bf.filter(a => Rx(a).leaFastbond && lea1Active(a)); // those there before this land
        const r = await pl.apply(this, arguments);
        if (P.landsPlayed > 1 && bonds.length) {
            bonds.forEach(a => (G.trigQ = G.trigQ || []).push({ P, o: a, effects: [cmd('lea_fastbond')] }));
            await settle();
        }
        return r;
    };
}

// ---- Power Surge: count untapped lands before the untap step ----
{
    const bt = beginTurn;
    beginTurn = async function () {
        const P = G && G.players[G.active];
        if (P) G.leaUntapped = P.bf.filter(o => lea1Land(o) && !o.tapped).length;
        return bt.apply(this, arguments);
    };
}

Object.assign(TRIG_FN, {
    // queued here so the toughness and controller are the ones the creature had as it died
    lea_bond: (o, ctx) => {
        if (ctx.o && ctx.o.uid === o.attachedTo && !lostAbilities(o)) (G.trigQ = G.trigQ || []).push({ P: G.players[o.owner], o, effects: [cmd('lea_bond', { n: Math.max(0, tou(ctx.o)), who: ctx.o.owner })] });
        return false;
    }
});

Object.assign(CMD, {
    lea_lace(P, e, t, src) {
        const x = t && (t.o || (t.item && t.item.o));
        if (!x) return;
        x.leaPrinted = x.leaPrinted || x.card; x.leaColor = e.color; lea2Paint(x); bumpCaches();
        log(`${x.card.name} becomes ${COLOR_NAMES[e.color]} (${src.card.name}).`);
    },
    lea_dingus(P, e, t, src) { const X = G.players[e.who]; log(`${src.card.name} deals 2 damage to ${X.name}.`); damage(X, 2, src); },
    lea_bond(P, e, t, src) { const X = G.players[e.who]; if (e.n) { log(`${src.card.name} deals ${e.n} damage to ${X.name}.`); damage(X, e.n, src); } },
    lea_surge(P, e, t, src) { const X = G.players[G.active], n = G.leaUntapped || 0; if (n) { log(`${src.card.name} deals ${n} damage to ${X.name}.`); damage(X, n, src); } },
    async lea_powerLeak(P, e, t, src) {
        const X = G.players[G.active], most = availableMana(X);
        let n = !lea1Human(X) ? Math.min(2, most) : most ? await askNumber(X, `${src.card.name}: pay how much? Each {1} prevents 1 of its 2 damage.`, 0, most, Math.min(2, most)) : 0;
        if (n > 0) { const plan = planPayment(X, parseCost(''), n); if (plan) { plan.forEach(x => tapSource(X, x)); log(`${X.name} ${you(X) ? 'pay' : 'pays'} {${n}} (${src.card.name}).`); } else n = 0; }
        if (n < 2) { log(`${src.card.name} deals ${2 - n} damage to ${X.name}.`); damage(X, 2 - n, src); }
    },
    async lea_paralyze(P, e, t, src) {
        const X = G.players[G.active], h = src.attachedTo ? onBf(src.attachedTo) : null;
        const plan = planPayment(X, parseCost('{4}'));
        if (!h || !plan) return;
        if (lea1Human(X) ? !(await askYes(X, `${src.card.name}: pay {4} to untap ${h.card.name}?`, { card: src.card })) : !h.tapped) return;
        plan.forEach(x => tapSource(X, x)); h.tapped = false;
        log(`${X.name} ${you(X) ? 'pay' : 'pays'} {4} and ${h.card.name} untaps.`);
    },
    lea_manaShort(P, e, t, src) {
        const X = t && t.p;
        if (!X) return;
        X.bf.filter(o => lea1Land(o) && !o.tapped).forEach(o => { o.tapped = true; fire('tapped', { o }); });
        X.pool = [];
        log(`${src.card.name}: ${X.name}'s lands are tapped and unspent mana is lost.`);
    },
    lea_corpses(P, e, t, src) {
        const n = G.diedN && G.diedN.turn === G.turn ? G.diedN.n : 0;
        if (n && onBf(src.uid)) { addNamedCounter(src, 'corpse', n); log(`${src.card.name} gets ${n} corpse counter${n === 1 ? '' : 's'}.`); }
    },
    lea_regen(P, e, t, src) { if (onBf(src.uid)) { src.regen = (src.regen || 0) + 1; log(`${src.card.name} gets a regeneration shield.`); } },
    lea_fastbond(P, e, t, src) { log(`${src.card.name} deals 1 damage to ${P.name}.`); damage(P, 1, src); }
});
