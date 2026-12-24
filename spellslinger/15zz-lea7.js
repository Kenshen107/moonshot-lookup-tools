// Spellslinger Duels - Limited Edition Alpha / Beta, batch 7: the combat-window cards (2026-12-24). Rules pack: rules/lea7.js. Test: tests/suites/lea7.js.
// Blaze of Glory (before blockers), Camouflage (your declare attackers step, replaces blocking with random piles), False Orders (declare blockers step),
// Raging River (left / right piles), Forcefield (prevent all but 1 combat damage from one unblocked creature).
const lea7Human = P => !(P.isAI || AUTOPLAY);
Object.assign(TRIG_FN, { lea7_anyAtk: (o, ctx) => (ctx.list || []).some(x => ctrl(x) === ctrl(o)) });
// ---- which step of combat we are in: 'attackers' (after attackers are declared, before blocks), 'blockers' (blocks declared, before damage) ----
const lea7Step = () => (G.lea7Step && G.lea7Step.turn === G.turn ? G.lea7Step.step : null);
{
    const d0 = declareAttackers;
    declareAttackers = function (P, list) {
        allPerms().forEach(o => { delete o.lea7Riv; });
        const r = d0.apply(this, arguments);
        if (G.attackers && G.attackers.length) G.lea7Step = { turn: G.turn, step: 'attackers' };
        return r;
    };
    const f0 = fixMenace;
    fixMenace = function () {
        // Blaze of Glory: the creature blocks each attacking creature this turn if able
        allPerms().filter(b => b.lea7Must === G.turn && isCreature(b) && !b.tapped).forEach(b => {
            G.attackers.map(onBf).filter(a => a && ctrl(b) === atkDef(a) && canBlock(b, a)).forEach(a => { const l = (G.blocks[a.uid] = G.blocks[a.uid] || []); if (!l.includes(b.uid)) l.push(b.uid); });
        });
        const r = f0.apply(this, arguments);
        if (lea7Step()) G.lea7Step.step = 'blockers';
        return r;
    };
    const c0 = combatDamage;
    combatDamage = function () { try { return c0.apply(this, arguments); } finally { G.lea7Step = null; } };
}
// ---- casting windows ----
const lea7Defenders = () => [...new Set(G.attackers.map(onBf).filter(Boolean).map(a => atkDef(a)))];
const lea7Cands = (P, src) => lea7Defenders().flatMap(D => D.bf.filter(x => isCreature(x) && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i) && !(src && protFrom(x, src))));
{
    const cc0 = canCastNow;
    canCastNow = function (P, o) {
        const r = cc0.apply(this, arguments);
        if (!r || !o || !o.card || !G) return r;
        const R = Rx(o), w = R.lea7Win;
        if (!w) return r;
        const st = lea7Step();
        if (!st || !G.attackers.some(a => onBf(a))) return false;
        if (w === 'blockers') { if (st !== 'blockers') return false; }
        else { if (st !== 'attackers' || (G.mode && G.mode.type === 'block')) return false; if (w === 'declare' && P.i !== G.active) return false; }
        if (R.lea7Tgt && !lea7Cands(P, o).length) return false;
        return true;
    };
    // the attacking player holds priority in their own declare attackers step: a person with one of these cards in hand gets a stop there
    const w0 = combatWindow;
    combatWindow = async function (label) {
        if (label === 'Attackers declared' && !((AUTOPLAY && !window.__FORCE_WINDOWS) || window.__LAB || (G.hotseat && !stopsLive()) || G.over || (!stopsLive() && endStops === 'off'))) {
            const A = G.players[G.active];
            if (A && !A.isAI && !A.out && stopFor(A, 'combat') && A.hand.some(o => ['before', 'declare'].includes(Rx(o).lea7Win))) {
                for (let k = 0; k < 8 && !G.over; k++) {
                    if (!instantOptions(A)) break;
                    const acted = await humanWindow(A, `Your declare attackers step`);
                    if (!acted) break;
                    await settle();
                }
            }
        }
        return w0.apply(this, arguments);
    };
}
// ---- Camouflage: piles instead of blockers ----
const lea7Cap = (b, n) => has(b, 'blockany') ? n : 1 + (has(b, 'extrablock') ? 1 : 0);
async function lea7CamoBlocks() {
    const merged = {};
    for (const g of attackGroups(G.players[G.active])) {
        const D = G.players[g.d], atks = g.uids.map(onBf).filter(Boolean);
        if (!atks.length) continue;
        const N = atks.length, piles = atks.map(() => []), used = new Map();
        const pool = D.bf.filter(b => isCreature(b) && !b.tapped);
        if (lea7Human(D)) {
            for (let k = 0; k < N; k++) {
                for (;;) {
                    const cand = pool.filter(b => !piles[k].includes(b) && (used.get(b) || 0) < lea7Cap(b, N));
                    if (!cand.length) break;
                    const c = await pickCard(D, cand, `Camouflage: pile ${k + 1} of ${N} (${piles[k].length} creature${piles[k].length === 1 ? '' : 's'}). Add a creature, or skip to finish this pile`, {});
                    if (!c) break; piles[k].push(c); used.set(c, (used.get(c) || 0) + 1);
                }
            }
        } else pool.slice().sort((a, b) => pow(b) - pow(a)).forEach((b, i) => { piles[i % N].push(b); used.set(b, 1); });
        const order = shuffle(atks.slice());
        log(`Camouflage: ${D.name} divides ${[...used.keys()].length} creature${used.size === 1 ? '' : 's'} into ${N} pile${N === 1 ? '' : 's'}; the piles go to the attackers at random.`);
        piles.forEach((pl, i) => pl.forEach(b => { if (canBlock(b, order[i])) { const l = (merged[order[i].uid] = merged[order[i].uid] || []); if (!l.includes(b.uid)) l.push(b.uid); } }));
    }
    G.blocks = merged;
    return true;
}
{
    const cb0 = chooseBlocksAll;
    chooseBlocksAll = async function () { if (G.lea7Camo === G.turn) return lea7CamoBlocks(); return cb0.apply(this, arguments); };
}
// ---- Raging River: a creature without flying can block an attacker only from the pile it chose (or with flying) ----
{
    const cb1 = canBlock;
    canBlock = function (b, atk) {
        if (!cb1.apply(this, arguments)) return false;
        const rv = atk && atk.lea7Riv;
        if (rv && !has(b, 'flying')) return rv.map[b.uid] === rv.side;
        return true;
    };
}
// ---- Forcefield: prevent all but 1 of the next combat damage from the chosen unblocked creature ----
{
    const d0 = damage;
    damage = function (target, n, src) {
        if (n > 0 && target && target.life !== undefined && G.inCombatDamage && src && src.uid !== undefined && target.lea7FF && target.lea7FF.length && G.noPrevent !== G.turn) {
            const i = target.lea7FF.findIndex(s => s.turn === G.turn && s.uid === src.uid);
            if (i >= 0) { target.lea7FF.splice(i, 1); if (n > 1) { log(`Forcefield prevents ${n - 1} of the ${n} combat damage ${src.card.name} would deal to ${target.name}.`); n = 1; } }
        }
        return d0.call(this, target, n, src);
    };
}
Object.assign(PRE_CMD, {
    async lea7_blaze(P, src) { return pickCard(P, lea7Cands(P, src), `${src.card.name}: choose a creature a defending player controls`, { required: true }); },
    async lea7_orders(P, src) { return pickCard(P, lea7Cands(P, src), `${src.card.name}: choose a creature a defending player controls`, { required: true }); }
});
Object.assign(AI_PRE, { lea7_blaze: (P, src) => lea7Cands(P, src)[0] || null, lea7_orders: (P, src) => lea7Cands(P, src)[0] || null });
Object.assign(CMD, {
    lea7_blaze(P, e, t, src) {
        const s = slPre('lea7_blaze'), b = s && s.v;
        if (!b || !onBf(b.uid) || !lea7Defenders().includes(ctrl(b))) { log(`${src.card.name} has no legal target and does nothing.`); return; }
        b.tkw.push('blockany'); b.lea7Must = G.turn;
        log(`${b.card.name} can block any number of creatures this turn and blocks each attacking creature if able (${src.card.name}).`);
    },
    lea7_camo(P, e, t, src) { G.lea7Camo = G.turn; log(`${src.card.name}: instead of declaring blockers this turn, each defending player divides creatures into piles that are assigned to attackers at random.`); },
    async lea7_orders(P, e, t, src) {
        const s = slPre('lea7_orders'), b = s && s.v;
        if (!b || !onBf(b.uid)) { log(`${src.card.name} has no legal target and does nothing.`); return; }
        const freed = [];
        Object.keys(G.blocks).forEach(k => {
            const l = G.blocks[k]; if (!l.includes(b.uid)) return;
            G.blocks[k] = l.filter(u => u !== b.uid);
            if (!G.blocks[k].length) { delete G.blocks[k]; const a = onBf(Number(k)); if (a) freed.push(a); }
        });
        log(`${b.card.name} is removed from combat (${src.card.name}).`);
        freed.forEach(a => { log(`${a.card.name} becomes unblocked.`); fire('unblocked', { o: a }); });
        const opts = G.attackers.map(onBf).filter(a => a && canBlock(b, a));
        if (!opts.length || !lea7Human(P)) return;
        const a = await pickCard(P, opts, `${src.card.name}: have ${b.card.name} block an attacking creature? (skip to leave it out of combat)`, {});
        if (!a || !onBf(a.uid) || !onBf(b.uid)) return;
        const first = !(G.blocks[a.uid] || []).length;
        (G.blocks[a.uid] = G.blocks[a.uid] || []).push(b.uid);
        log(`${b.card.name} blocks ${a.card.name}.`);
        if (first) fire('blocked', { o: a });
        fire('blocks', { list: [b] });
    },
    async lea7_river(P, e, t, src) {
        const atks = G.attackers.map(onBf).filter(a => a && ctrl(a) === P);
        if (!atks.length) return;
        const maps = new Map();
        for (const D of [...new Set(atks.map(a => atkDef(a)))]) {
            const map = {}, pool = D.bf.filter(x => isCreature(x) && !has(x, 'flying'));
            if (lea7Human(D)) { for (const c of pool) map[c.uid] = (await pickWord(D, `Raging River: put ${c.card.name} (${pow(c)}/${tou(c)}) in the left or the right pile`, ['left', 'right'])) === 'right' ? 'right' : 'left'; }
            else pool.slice().sort((a, b) => pow(b) - pow(a)).forEach((c, i) => { map[c.uid] = i % 2 ? 'right' : 'left'; });
            maps.set(D, map);
            log(`${D.name} divides ${pool.length} creature${pool.length === 1 ? '' : 's'} without flying into a left pile (${pool.filter(c => map[c.uid] === 'left').length}) and a right pile (${pool.filter(c => map[c.uid] === 'right').length}).`);
        }
        for (const a of atks) {
            const map = maps.get(atkDef(a)), pool = atkDef(a).bf.filter(x => map[x.uid]);
            const sum = side => pool.filter(c => map[c.uid] === side && canBlock(c, Object.assign(Object.create(a), { lea7Riv: null }))).reduce((s, c) => s + 1 + pow(c) / 10, 0);
            const side = lea7Human(P) ? await pickWord(P, `Raging River: ${a.card.name} can't be blocked except by creatures with flying and creatures in which pile?`, ['left', 'right']) : (sum('left') <= sum('right') ? 'left' : 'right');
            a.lea7Riv = { side: side === 'right' ? 'right' : 'left', map };
            log(`${a.card.name} can't be blocked except by creatures with flying and the ${a.lea7Riv.side} pile.`);
        }
    },
    async lea7_ff(P, e, t, src) {
        const cand = G.attackers.map(onBf).filter(a => a && atkDef(a) === P && !(G.blocks[a.uid] || []).length);
        if (!cand.length) { log(`${src.card.name}: no unblocked creature to choose.`); return; }
        const a = lea7Human(P) && cand.length > 1 ? await pickCard(P, cand, `${src.card.name}: choose an unblocked creature`, { required: true }) : cand.slice().sort((x, y) => adm(y) - adm(x))[0];
        if (!a) return;
        (P.lea7FF = P.lea7FF || []).push({ turn: G.turn, uid: a.uid });
        log(`${P.name} chooses ${a.card.name}: the next combat damage it deals to ${you(P) ? 'you' : P.name} this turn is reduced to 1 (${src.card.name}).`);
    }
});
