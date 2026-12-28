// Spellslinger Duels - Limited Edition Alpha, batch 3 (2026-12-24). Rules pack: rules/lea3.js. Test: tests/suites/lea3.js.
// Cards: Gloom, Jade Statue, Living Lands, Kormus Bell, Nether Shadow, Simulacrum, Living Artifact, Kudzu, Consecrate Land, Earthbind,
// Siren's Call, Nettling Imp, Drain Life, Sacrifice. Uses lea1Human, lea1Land and lea1Active from 15zz-lea1.js.

const lea3White = o => (o.card.colors || []).includes('W');
const lea3Glooms = () => allPerms().filter(a => Rx(a).leaGloom && lea1Active(a)).length; // two sentences, one flag: one count per Gloom
const lea3Dearer = (cost, k) => ({ ...cost, generic: (cost.generic || 0) + 3 * k });
{
    const co = costOf;
    costOf = function (P, o) { const c = co.apply(this, arguments); if (!G || !c || !lea3White(o)) return c; const k = lea3Glooms(); return k ? lea3Dearer(c, k) : c; };
    const ac = actCost;
    actCost = function (o, a) { const c = ac.apply(this, arguments); if (!G || !c || !/\bEnchantment\b/.test(o.card.type) || !lea3White(o) || !onBf(o.uid)) return c; const k = lea3Glooms(); return k ? lea3Dearer(c, k) : c; };
}

// ---- Living Lands, Kormus Bell (read by isCreature and basePT in 06-engine.js) ----
// isCreature runs constantly, so the board is searched for these two once per change to it, not once per land per call
const lea3Makers = new WeakMap(); // allPerms() gives a new list whenever the board changes
function leaLandMakers() {
    const list = allPerms();
    let v = lea3Makers.get(list);
    if (!v) lea3Makers.set(list, v = list.filter(a => Rx(a).leaLivingLands || Rx(a).leaKormus || Rx(a).leaAnimate));
    return v;
}
function leaLandCreature(o) {
    if (!G || !o.uid || !/\bLand\b/.test(o.card.type)) return false;
    const makers = leaLandMakers();
    return makers.length > 0 && makers.some(a => ((Rx(a).leaLivingLands && hasType(o, 'Forest')) || (Rx(a).leaKormus && hasType(o, 'Swamp'))) && lea1Active(a));
}
function lea3BellColor(o) {
    const black = lea1Land(o) && leaLandMakers().some(a => Rx(a).leaKormus && lea1Active(a)) && hasType(o, 'Swamp') && !!onBf(o.uid);
    if (black && !o.leaBellWas) { o.leaBellWas = o.card; o.card = { ...o.card, colors: ['B'] }; }
    else if (!black && o.leaBellWas) { o.card = o.leaBellWas; delete o.leaBellWas; }
}

// ---- Jade Statue: a creature until end of combat ----
function lea3Revert(o) { if (!o.leaStatue) return; o.card = o.leaStatue; delete o.leaStatue; delete o.animated; bumpCaches(); }
{
    const lb = leaveBattlefield;
    leaveBattlefield = function (o) { const r = lb.apply(this, arguments); if (o) { lea3Revert(o); if (o.leaBellWas) { o.card = o.leaBellWas; delete o.leaBellWas; } delete o.leaBound; o.leaLeft = (o.leaLeft || 0) + 1; } return r; };
    const run = sba;
    sba = function () {
        if (G) {
            allPerms().forEach(o => { lea3BellColor(o); if (o.leaStatue && ['main2', 'end', 'upkeep'].includes(G.phase)) lea3Revert(o); });
            // Consecrate Land: any other Aura on the land is put into the graveyard
            allPerms().filter(a => Rx(a).leaConsecrate && a.attachedTo && lea1Active(a)).forEach(c => attachmentsOf(c.attachedTo).filter(x => x !== c && /\bAura\b/.test(x.card.type)).forEach(x => { log(`${x.card.name} can't enchant a consecrated land.`); leaveBattlefield(x, 'gy'); }));
        }
        return run.apply(this, arguments);
    };
    const vt = validTargets;
    validTargets = function (P, e, src) {
        const out = vt.apply(this, arguments);
        if (e.t !== 'aura') return out;
        return out.filter(t => !(t.o && attachmentsOf(t.o.uid).some(c => c !== src && Rx(c).leaConsecrate && lea1Active(c))));
    };
}

// Can this player turn a Jade Statue into an attacker now? (the combat button and the attack step ask)
function leaStatueReady(P, only) {
    return (only ? [only] : P.bf).some(o => !o.tapped && !o.sick && !isCreature(o) && P.bf.includes(o) && actsOf(o).some(a => a.leaCombat && !!actPlan(P, o, a)));
}
async function leaStatueWake(o) {
    const P = G.players[o.owner], a = actsOf(o).find(x => x.leaCombat), mode = G.mode;
    if (!a || !mode) return;
    G.mode = null;
    await activate(P, o, a);
    let n = 0; while (G.stack.length && !G.over && n++ < 20) await resolveTop();
    if (!G.over && G.phase === 'declareAttackers') G.mode = mode;
    renderGame();
}

// ---- "only during combat" / "only during an opponent's turn, before attackers are declared" ----
const lea3BeforeAttack = P => G.active !== P.i && ['beginning', 'upkeep', 'main1'].includes(G.phase) && !G.attackers.length;
{
    const at = actTimingOk;
    actTimingOk = function (P, a) {
        if (a.leaBeforeAttack) return lea3BeforeAttack(P) && (G.priority === null || G.priority === P.i);
        if (a.leaCombat) return ['declareAttackers', 'declareBlocks', 'afterBlocks'].includes(G.phase) && at.apply(this, arguments);
        return at.apply(this, arguments);
    };
    const cc = canCastNow;
    canCastNow = function (P, o) { if (o && o.card && Rx(o).leaBeforeAttack && !lea3BeforeAttack(P)) return false; return cc.apply(this, arguments); };
    const pm = permMatches;
    permMatches = function (o, f, P) {
        if (f === 'lea_nettle') return isCreature(o) && !hasType(o, 'Wall') && o.owner === G.active && lea3Continuous(o);
        return pm.apply(this, arguments);
    };
}
const lea3Continuous = o => o.enteredTurn !== G.turn && o.stolenTurn !== G.turn;

// ---- "At the beginning of the next end step" for Siren's Call and Nettling Imp ----
{
    const f = fire;
    fire = function (ev) {
        if (ev === 'end' && G && G.leaEndQ && G.leaEndQ.length) G.leaEndQ.splice(0).forEach(d => (G.trigQ = G.trigQ || []).push({ P: d.P, o: d.o, effects: [cmd(d.id, d.extra)] }));
        return f.apply(this, arguments);
    };
}

Object.assign(TRIG_FN, {
    lea_shadow: (o, ctx) => { const P = G.players[o.owner]; return G.active === o.owner && P.gy.includes(o) && P.gy.slice(P.gy.indexOf(o) + 1).filter(c => /\bCreature\b/.test(c.card.type)).length >= 3; },
    lea_vitality: (o, ctx) => {
        if (ctx.P && ctx.P.i === o.owner && ctx.n > 0 && !lostAbilities(o)) (G.trigQ = G.trigQ || []).push({ P: ctx.P, o, effects: [cmd('lea_vitality', { n: ctx.n })] });
        return false;
    },
    lea_kudzu: (o, ctx) => !!ctx.o && ctx.o.uid === o.attachedTo
});

Object.assign(CMD, {
    lea_statue(P, e, t, src) {
        if (!onBf(src.uid)) return;
        if (!src.leaStatue) { src.leaStatue = src.card; src.card = { ...src.card, type: 'Artifact Creature — Golem', power: '3', toughness: '6' }; }
        src.animated = { turn: G.turn, p: 3, q: 6, kw: [] }; bumpCaches();
        (G.eocQ = G.eocQ || []).push(() => lea3Revert(src));
        log(`${src.card.name} becomes a 3/6 Golem artifact creature until end of combat.`);
    },
    async lea_shadow(P, e, t, src) {
        if (!TRIG_FN.lea_shadow(src, {})) return; // intervening "if" (603.4)
        if (lea1Human(P) && !(await askYes(P, `Put ${src.card.name} onto the battlefield?`, { card: src.card }))) return;
        pull(P.gy, src); putOntoBattlefield(P, src, false);
    },
    lea_simulacrum(P, e, t, src) {
        const n = P.dmgTakenTurn === G.turn ? P.dmgTakenN || 0 : 0;
        if (!n) return;
        gainLifeFor(P, n);
        if (t && t.o && onBf(t.o.uid)) { log(`${src.card.name} deals ${n} damage to ${t.o.card.name}.`); damage(t.o, n, src); }
    },
    lea_vitality(P, e, t, src) { if (onBf(src.uid)) { addNamedCounter(src, 'vitality', e.n); log(`${src.card.name} gets ${e.n} vitality counter${e.n === 1 ? '' : 's'}.`); } },
    async lea_kudzu(P, e, t, src) {
        const h = src.attachedTo ? onBf(src.attachedTo) : null;
        if (!h) return;
        const X = G.players[h.owner];
        destroy(h, src.card.name);
        if (!onBf(src.uid)) return;
        const lands = allPerms().filter(x => x !== h && lea1Land(x) && !attachmentsOf(x.uid).some(c => Rx(c).leaConsecrate));
        if (!lands.length) return;
        lands.sort((a, b) => (a.owner === X.i) - (b.owner === X.i) || permValue(b) - permValue(a));
        const pick = lea1Human(X) ? await pickCard(X, lands, `${src.card.name}: attach it to a land? (Cancel = don't.)`, {}) : (lands[0].owner !== X.i ? lands[0] : null);
        if (pick) { src.attachedTo = pick.uid; attVer++; log(`${src.card.name} is attached to ${pick.card.name}.`); }
    },
    lea_earthbind(P, e, t, src) {
        const h = src.attachedTo ? onBf(src.attachedTo) : null;
        if (!h || !has(h, 'flying')) return;
        damage(h, 2, src);
        if (onBf(src.uid)) { src.leaBound = true; bumpCaches(); log(`${h.card.name} loses flying.`); }
    },
    lea_siren(P, e, t, src) {
        const X = G.players[G.active];
        X.bf.filter(isCreature).forEach(o => { o.mustAttackTurn = G.turn; });
        X.mustAttackTurn = G.turn;
        log(`${X.name}'s creatures attack this turn if able (${src.card.name}).`);
        (G.leaEndQ = G.leaEndQ || []).push({ P, o: src, id: 'lea_sirenEnd', extra: { who: X.i } });
    },
    lea_sirenEnd(P, e, t, src) {
        G.players[e.who].bf.filter(o => isCreature(o) && !hasType(o, 'Wall') && o.attackedTurn !== G.turn && lea3Continuous(o)).forEach(o => destroy(o, src.card.name));
    },
    lea_nettle(P, e, t, src) {
        const x = t && t.o;
        if (!x || !onBf(x.uid)) return;
        x.mustAttackTurn = G.turn;
        log(`${x.card.name} attacks this turn if able (${src.card.name}).`);
        (G.leaEndQ = G.leaEndQ || []).push({ P, o: src, id: 'lea_nettleEnd', extra: { uid: x.uid, left: x.leaLeft || 0 } });
    },
    lea_nettleEnd(P, e, t, src) { const x = onBf(e.uid); if (x && (x.leaLeft || 0) === e.left && x.attackedTurn !== G.turn) destroy(x, src.card.name); },
    lea_drain(P, e, t, src) {
        if (!t || !e.n) return;
        const x = t.p || t.o;
        const read = () => t.p ? x.life : isCreature(x) ? -(x.dmg || 0) : (x.ctr.loyalty || 0);
        const cap = t.p ? Math.max(0, x.life) : isCreature(x) ? tou(x) : (x.ctr.loyalty || 0);
        const before = read();
        damage(x, e.n, src);
        const gain = Math.min(before - read(), cap);
        if (gain > 0) gainLifeFor(P, gain);
    },
    lea_sacrifice(P, e, t, src) {
        const n = src.sacMv || 0;
        P.pool = (P.pool || []).concat(Array(n).fill('B'));
        log(`${P.name} add${you(P) ? '' : 's'} ${n} {B} (${src.card.name}).`);
    }
});
