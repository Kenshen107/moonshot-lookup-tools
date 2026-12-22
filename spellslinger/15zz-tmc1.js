// Spellslinger Duels - engine pieces for the Teenage Mutant Ninja Turtles Commander deck "Turtle Power!" (TMC, 2026-12-22). Wordings: rules/tmc1.js. CMD ids start with tm_.
// Targets and modes are chosen as the spell is cast or the ability goes on the stack (PRE_CMD); the computer chooses as the effect resolves, or through AI_PRE.

const tmIsNinjaOrTurtle = o => isCreature(o) && (hasType(o, 'Ninja') || hasType(o, 'Turtle'));
const tmLegalCreature = (P, x) => !!x && onBf(x.uid) && isCreature(x) && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i);
const tmLegalPerm = (P, x) => !!x && onBf(x.uid) && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i);
const tmAnyTargets = P => [...G.players.filter(X => !X.out).map(X => ({ p: X })), ...allPerms().filter(x => (isCreature(x) || isPlaneswalker(x) || /\bBattle\b/.test(x.card.type)) && tmLegalPerm(P, x)).map(x => ({ o: x }))];
const tmSameT = (a, b) => !!a && !!b && ((a.o && b.o && a.o.uid === b.o.uid) || (a.p && b.p && a.p === b.p));
const tmTName = t => (t.o ? `${t.o.card.name} (${G.players[t.o.owner].name})` : t.p.name);
async function tmPickT(P, list, title, optional) {
    if (!list.length) return null;
    if (!p0Human(P)) return list.slice().sort((a, b) => tmTValue(P, b) - tmTValue(P, a))[0];
    const names = list.map((t, k) => `${tmTName(t)} #${k + 1}`);
    const w = await pickWord(P, title, optional ? ['None', ...names] : names);
    const i = names.indexOf(w);
    return i >= 0 ? list[i] : null;
}
// how good a thing to hit: opposing creatures by value, an opposing player, never yourself
const tmTValue = (P, t) => t.o ? (t.o.owner === P.i ? -creatureValue(t.o) : (isCreature(t.o) ? creatureValue(t.o) : permValue(t.o))) : (t.p === P ? -99 : 4 + (20 - Math.min(20, t.p.life)) / 4);

// ---- "was dealt damage this turn" ----
{
    const d = damage;
    damage = function (target, n, src) {
        const before = target && target.card && target.uid !== undefined ? target.dmg || 0 : null;
        const r = d.apply(this, arguments);
        if (before !== null && (target.dmg || 0) > before) target.tmDmgTurn = G.turn;
        return r;
    };
}
// ---- Krang: a draw that causes a trigger makes it trigger again ----
{
    const g = cmdExtraTriggers;
    cmdExtraTriggers = function (ev, o, tr, ctx) {
        let k = g.apply(this, arguments);
        if (ev === 'draw') k += allPerms().filter(a => a.owner === o.owner && Rx(a).tmKrang && !lostAbilities(a)).length;
        return k;
    };
}
// ---- Electric Seaweed's "until end of turn" ability, Level Up's granted trigger ----
{
    const f = fire;
    fire = function (ev, ctx = {}) {
        if (G && ev === 'creatureDies' && ctx && ctx.o && G.tmSea) {
            G.tmSea = G.tmSea.filter(s => s.turn === G.turn);
            G.tmSea.forEach(s => { if (ctx.o !== s.src) (G.trigQ = G.trigQ || []).push({ P: s.P, o: s.src, effects: [cmd('tm_seaPing')] }); });
        }
        if (G && ev === 'attacks' && ctx && ctx.list) {
            ctx.list.forEach(a => {
                const lv = allPerms().filter(x => x.attachedTo === a.uid && Rx(x).tmLevelUp && !lostAbilities(x)).length;
                for (let k = 0; k < lv; k++) (G.trigQ = G.trigQ || []).push({ P: G.players[a.owner], o: a, effects: [cmd('tm_levelDouble')] });
            });
        }
        return f.apply(this, arguments);
    };
}
// ---- Ninja Pizza: Foods have a Treasure-like mana ability; Exploding Barrel's pressure counter ----
{
    const mo = manaOf;
    manaOf = function (o) {
        const m = mo.apply(this, arguments);
        if (o && o.card && /\bFood\b/.test(o.card.type) && !m && G && G.players[o.owner] && G.players[o.owner].bf.some(x => Rx(x).tmNinjaPizza && !lostAbilities(x))) return { colors: COLORS.slice(), n: 1, sac: true };
        return m;
    };
    const ts = tapSource;
    tapSource = function (P, s) {
        const m = s && !s.pool && s.card ? manaOf(s) : null;
        const r = ts.apply(this, arguments);
        if (m && m.tmBarrel && onBf(s.uid)) { addNamedCounter(s, 'pressure', 1); log(`${s.card.name} gets a pressure counter (${s.ctr.pressure}).`); }
        return r;
    };
}
{
    const lo = limitOk;
    limitOk = function (o, lim, opts) { if (lim && lim.tmSpellOnly && !(opts && opts.spellKind)) return false; return lo.apply(this, arguments); }; // "only to cast a ... spell": never for an ability
}
COUNT_EXTRA.push([/^pressure counters on ~$/, () => o => (o.ctr && o.ctr.pressure) || 0]);
{
    const pm = permMatches;
    permMatches = function (o, f, P) {
        if (f === 'tm:ninjaOrTurtle') return tmIsNinjaOrTurtle(o);
        return pm.apply(this, arguments);
    };
}
TRIG_FN.tm_myMain2 = (o, ctx) => G.active === o.owner;
TRIG_FN.tm_myOtherCreatureEnters = (o, ctx) => !!ctx.o && ctx.o !== o && ctx.o.owner === o.owner && isCreature(ctx.o) && !(o.tmLitaTurn === G.turn && o.tmLita.length >= 3);

// ---- Fuse: cast both halves of a split card with Fuse from your hand as one spell ----
function tmFuseOk(P, o) {
    return !!o && P.hand.includes(o) && o.front && o.front.back && o.card === o.front && o.front.layout === 'split' && /\bFuse\b/.test(o.front.text || '') && /\bFuse\b/.test(o.front.back.text || '');
}
function tmFusedCard(o) {
    const a = o.front, b = o.front.back;
    const strip = t => (t || '').split('\n').filter(l => !/^Fuse\b/.test(l.trim())).join('\n');
    const add = (x, y) => { const m = c => Object.fromEntries(COLORS.concat(['C']).map(k => [k, ((c.match(new RegExp(`\\{${k}\\}`, 'g')) || []).length)])); const gen = c => (c.match(/\{(\d+)\}/g) || []).reduce((s, t) => s + +t.slice(1, -1), 0); return `{${gen(x) + gen(y)}}` + COLORS.map(k => `{${k}}`.repeat(m(x)[k] + m(y)[k])).join(''); };
    return { ...a, id: `${a.id}~fuse`, name: `${a.name} // ${b.name}`, fullName: `${a.fullName || a.name}`, cost: add(a.cost, b.cost), cmc: (a.cmc || 0) + (b.cmc || 0), text: `${strip(a.text)}\n${strip(b.text)}`, type: a.type, colors: [...new Set([...(a.colors || []), ...(b.colors || [])])], layout: 'fused', back: undefined };
}
async function tmCastFuse(uid) {
    const o = findObj(uid), P = me();
    if (!o || !tmFuseOk(P, o)) return;
    o.card = tmFusedCard(o);
    await humanCast(uid);
    if (P.hand.includes(o)) o.card = o.front; // not cast after all
}
// ---- Specific choices ----
Object.assign(PRE_CMD, {
    // Here Comes a New Hero!
    async tm_hero(P, src) {
        const X = src.xVal || 0;
        const pl = await frPickPlayer(P, `${src.card.name}: target player draws ${X} cards`, G.players.filter(q => !q.out));
        if (!pl) return false;
        const pool = allPerms().filter(x => tmLegalCreature(P, x) && (x.card.cmc || 0) <= X);
        const c = pool.length ? await pickCard(P, pool, `${src.card.name}: copy up to one creature with mana value ${X} or less`, { optional: true }) : null;
        return { p: pl.i, c: c ? c.uid : null };
    },
    // Double Jump
    async tm_jump(P, src) {
        const pool = P.bf.filter(x => tmLegalCreature(P, x));
        if (!pool.length) { toast(`${src.card.name}: you control no creature to target.`); return false; }
        const c = pool.length === 1 ? pool[0] : await pickCard(P, pool, `${src.card.name}: choose a creature you control`, { required: true });
        return c ? c.uid : false;
    },
    // Flying Kick
    async tm_kick(P, src) {
        const mine = P.bf.filter(x => tmLegalCreature(P, x)), theirs = allPerms().filter(x => tmLegalCreature(P, x) && x.owner !== P.i);
        if (!mine.length || !theirs.length) { toast(`${src.card.name}: needs a creature you control and a creature an opponent controls.`); return false; }
        const a = mine.length === 1 ? mine[0] : await pickCard(P, mine, `${src.card.name}: choose a creature you control`, { required: true });
        if (!a) return false;
        const b = theirs.length === 1 ? theirs[0] : await pickCard(P, theirs, `${src.card.name}: choose a creature an opponent controls`, { required: true });
        return b ? { a: a.uid, b: b.uid } : false;
    },
    // Shellshock: up to one creature per opponent
    async tm_shellshock(P, src) {
        const out = [];
        for (const F of foes(P)) {
            const pool = F.bf.filter(x => tmLegalCreature(P, x));
            if (!pool.length) continue;
            const c = await pickCard(P, pool, `${src.card.name}: choose up to one creature ${F.name} controls`, { optional: true });
            if (c) out.push(c.uid);
        }
        return out;
    },
    // Special Move: two modes, each with its targets
    async tm_special(P, src) {
        const jump = allPerms().filter(x => tmLegalPerm(P, x) && /\bArtifact\b/.test(x.card.type));
        const dash = P.bf.filter(x => tmLegalCreature(P, x) && ((G.attackers || []).includes(x.uid) || Object.values(G.blocks || {}).some(b => [].concat(b).includes(x.uid))));
        const toss = P.bf.filter(x => tmLegalCreature(P, x));
        const ok = [jump.length > 0, dash.length > 0, toss.length > 0 && tmAnyTargets(P).some(t => !(t.o && toss.length === 1 && t.o === toss[0]))];
        if (ok.filter(Boolean).length < 2) { toast(`${src.card.name}: needs two modes that have legal targets.`); return false; }
        let modes = null;
        for (let k = 0; k < 4 && !modes; k++) {
            const r = await pickModes(P, { modeN: { min: 2, max: 2 } }, [[], [], []], src);
            if (r === null || r === undefined) return false;
            const m = [].concat(r).sort();
            if (m.length === 2 && m.every(i => ok[i])) modes = m; else toast('Choose two modes that have a legal target.');
        }
        if (!modes) return false;
        const out = { modes };
        if (modes.includes(0)) { const a = await pickCard(P, jump, `${src.card.name}: Jump Kick - destroy target artifact`, { required: true }); if (!a) return false; out.jump = a.uid; }
        if (modes.includes(1)) { const a = await pickCard(P, dash, `${src.card.name}: Dash Attack - put two +1/+1 counters on an attacking or blocking creature you control`, { required: true }); if (!a) return false; out.dash = a.uid; }
        if (modes.includes(2)) {
            const a = toss.length === 1 ? toss[0] : await pickCard(P, toss, `${src.card.name}: Foot Toss - choose a creature you control`, { required: true });
            if (!a) return false; out.toss = a.uid;
            const t = await tmPickT(P, tmAnyTargets(P).filter(x => !(x.o && x.o === a)), `${src.card.name}: Foot Toss - choose any other target for ${a.card.name}'s damage`, false);
            if (!t) return false; out.tossT = t.o ? { o: t.o.uid } : { p: t.p.i };
        }
        return out;
    },
    // Lita: a mode that hasn't been chosen this turn
    async tm_lita(P, src) {
        const left = tmLitaLeft(src);
        if (!left.length) return false;
        const labels = { 0: 'Put a +1/+1 counter on Lita', 1: 'Create a Food token', 2: 'Scry 1' };
        let i = left[0];
        if (left.length > 1) { const w = await pickWord(P, `${src.card.name}: choose one that hasn't been chosen this turn`, left.map(k => labels[k])); i = left.find(k => labels[k] === w) ?? left[0]; }
        tmLitaMark(src, i);
        return i;
    },
    // Everything Pizza: the player, the any-target and up to one creature, all chosen as it is activated
    async tm_everythingPizza(P, src) {
        const pl = await frPickPlayer(P, `${src.card.name}: target player gains 3 life and draws a card`, G.players.filter(q => !q.out));
        if (!pl) return false;
        const dt = await tmPickT(P, tmAnyTargets(P), `${src.card.name}: choose any target for 3 damage`, false);
        if (!dt) return false;
        const pool = allPerms().filter(x => tmLegalCreature(P, x));
        const c = pool.length ? await pickCard(P, pool, `${src.card.name}: put three +1/+1 counters on up to one creature`, { optional: true }) : null;
        return { p: pl.i, d: dt.o ? { o: dt.o.uid } : { p: dt.p.i }, c: c ? c.uid : null };
    }
});
const tmLitaLeft = src => [0, 1, 2].filter(i => !(src.tmLitaTurn === G.turn && src.tmLita.includes(i)));
function tmLitaMark(src, i) { if (src.tmLitaTurn !== G.turn) { src.tmLitaTurn = G.turn; src.tmLita = []; } src.tmLita.push(i); }
Object.assign(AI_PRE, {
    tm_lita(P, src) { const left = tmLitaLeft(src); if (!left.length) return false; const i = (P.life < 12 && left.includes(1)) ? 1 : left[0]; tmLitaMark(src, i); return i; },
    tm_hero(P, src) {
        const X = src.xVal || 0, best = allPerms().filter(x => tmLegalCreature(P, x) && (x.card.cmc || 0) <= X).sort((a, b) => creatureValue(b) - creatureValue(a))[0];
        return { p: P.i, c: best ? best.uid : null };
    },
    tm_jump(P) { const c = P.bf.filter(x => tmLegalCreature(P, x)).sort((a, b) => creatureValue(b) - creatureValue(a))[0]; return c ? c.uid : false; },
    tm_kick(P) {
        const a = P.bf.filter(x => tmLegalCreature(P, x)).sort((x, y) => pow(y) - pow(x))[0];
        const b = a && allPerms().filter(x => tmLegalCreature(P, x) && x.owner !== P.i).sort((x, y) => (pow(a) >= tou(y) - y.dmg ? 1 : 0) - (pow(a) >= tou(x) - x.dmg ? 1 : 0) || creatureValue(y) - creatureValue(x))[0];
        return a && b ? { a: a.uid, b: b.uid } : false;
    },
    tm_shellshock(P, src) {
        const X = src.xVal || 0, out = [];
        foes(P).forEach(F => { const c = F.bf.filter(x => tmLegalCreature(P, x) && tou(x) - (x.dmg || 0) <= X).sort((a, b) => creatureValue(b) - creatureValue(a))[0]; if (c) out.push(c.uid); });
        return out;
    }
});

const tmAliveObj = u => (u === null || u === undefined) ? null : onBf(u) || null;
Object.assign(CMD, {
    // ----- Here Comes a New Hero! -----
    async tm_hero(P, e, t, src) {
        const X = src.xVal || 0, sel = slPre('tm_hero');
        let pl, cr;
        if (sel && sel.v && typeof sel.v === 'object') { pl = G.players[sel.v.p]; cr = tmAliveObj(sel.v.c); }
        else { pl = P; cr = allPerms().filter(x => tmLegalCreature(P, x) && (x.card.cmc || 0) <= X).sort((a, b) => creatureValue(b) - creatureValue(a))[0] || null; }
        const crOk = cr && tmLegalCreature(P, cr) && (cr.card.cmc || 0) <= X;
        if (!pl || pl.out) { if (!crOk) return; } else { drawCards(pl, X); }
        if (crOk) { tokenCopyOf(P, cr.card); log(`${P.name} ${you(P) ? 'create' : 'creates'} a token that's a copy of ${cr.card.name}.`); }
    },
    // ----- Krang -----
    tm_krangCounter(P, e, t, src) { if (onBf(src.uid)) putCounters(src, 1, src); },
    // ----- Swift Demise -----
    tm_demise(P, e, t, src) {
        if (t && t.o && onBf(t.o.uid)) damage(t.o, 1, src);
        allPerms().filter(x => isCreature(x) && x.owner !== P.i && x.tmDmgTurn === G.turn).forEach(x => destroy(x, src.card.name));
    },
    // ----- Electric Seaweed -----
    tm_seaweed(P, e, t, src) { (G.tmSea = G.tmSea || []).push({ turn: G.turn, src, P }); log(`Until end of turn, whenever another creature dies, ${src.card.name} deals 1 damage to each non-Wall creature.`); },
    tm_seaPing(P, e, t, src) {
        allPerms().filter(x => isCreature(x) && !hasType(x, 'Wall')).forEach(x => damage(x, 1, src));
        log(`${src.card.name} deals 1 damage to each non-Wall creature.`);
    },
    // ----- Fast Forward -----
    tm_fastForward(P, e, t, src) {
        const cs = foes(P).flatMap(F => F.bf.filter(isCreature));
        cs.forEach(c => goad(c, P.i, nextTurnOf(P)));
        if (!cs.length) log(`${src.card.name}: your opponents control no creatures.`);
    },
    // ----- Shellshock -----
    async tm_shellshock(P, e, t, src) {
        const X = src.xVal || 0, sel = slPre('tm_shellshock');
        const picks = sel && Array.isArray(sel.v) ? sel.v.map(tmAliveObj).filter(Boolean) : foes(P).map(F => F.bf.filter(x => tmLegalCreature(P, x) && tou(x) - (x.dmg || 0) <= X).sort((a, b) => creatureValue(b) - creatureValue(a))[0]).filter(Boolean);
        let made = 0;
        for (const c of picks) {
            if (!tmLegalCreature(P, c)) continue;
            const before = c.dmg || 0;
            damage(c, X, src);
            if ((c.dmg || 0) > before) made++;
        }
        for (let k = 0; k < made; k++) makeArtifactToken(P, 'mutagen');
        if (made) log(`${P.name} ${you(P) ? 'create' : 'creates'} ${made} Mutagen token${made === 1 ? '' : 's'}.`);
    },
    // ----- Special Move -----
    async tm_special(P, e, t, src) {
        const sel = slPre('tm_special'), v = sel && sel.v && Array.isArray(sel.v.modes) ? sel.v : null;
        if (!v) { // the computer: the two modes that do the most
            const jump = allPerms().filter(x => tmLegalPerm(P, x) && x.owner !== P.i && /\bArtifact\b/.test(x.card.type)).sort((a, b) => permValue(b) - permValue(a))[0];
            const dash = P.bf.filter(x => tmLegalCreature(P, x) && (G.attackers || []).includes(x.uid)).sort((a, b) => pow(b) - pow(a))[0];
            if (jump) { destroy(jump, src.card.name); }
            if (dash) { putCounters(dash, 2, src); log(`${dash.card.name} gets two +1/+1 counters.`); }
            return;
        }
        if (v.modes.includes(0)) { const a = tmAliveObj(v.jump); if (a && tmLegalPerm(P, a) && /\bArtifact\b/.test(a.card.type)) destroy(a, src.card.name); }
        if (v.modes.includes(1)) { const a = tmAliveObj(v.dash); if (a && tmLegalCreature(P, a)) { putCounters(a, 2, src); log(`${a.card.name} gets two +1/+1 counters.`); } }
        if (v.modes.includes(2)) {
            const a = tmAliveObj(v.toss);
            if (a && tmLegalCreature(P, a)) {
                const T = v.tossT.o !== undefined ? tmAliveObj(v.tossT.o) : G.players[v.tossT.p];
                if (T && (T.life !== undefined || tmLegalPerm(P, T))) { log(`${a.card.name} deals damage equal to its power to ${T.life !== undefined ? T.name : T.card.name}.`); damage(T, Math.max(0, pow(a)), a); }
                if (onBf(a.uid)) { log(`${P.name} ${you(P) ? 'sacrifice' : 'sacrifices'} ${a.card.name}.`); fire('sacrificed', { o: a }); dieOrLeave(a, 'gy'); }
            }
        }
    },
    // ----- High Score -----
    tm_highScore(P, e, t, src) {
        const all = allPerms().filter(isCreature); if (!all.length) return;
        const top = Math.max(...all.map(pow));
        if (P.bf.some(x => isCreature(x) && pow(x) >= top)) drawCards(P, 1);
    },
    // ----- Level Up -----
    tm_levelEnters(P, e, t, src) { const h = src.attachedTo !== undefined && src.attachedTo !== null ? onBf(src.attachedTo) : null; if (h) putCounters(h, 1, src); },
    tm_levelDouble(P, e, t, src) {
        if (!onBf(src.uid)) return;
        if (src.counters > 0) { const n = src.counters; putCounters(src, n, src); log(`${src.card.name} doubles its +1/+1 counters (${n} more).`); }
        if (pow(src) >= 10) drawCards(P, 1);
    },
    // ----- Double Jump // Flying Kick -----
    tm_jump(P, e, t, src) {
        const sel = slPre('tm_jump'); const c = sel ? tmAliveObj(sel.v) : P.bf.filter(x => tmLegalCreature(P, x)).sort((a, b) => creatureValue(b) - creatureValue(a))[0];
        if (!c || !tmLegalCreature(P, c)) return;
        addNamedCounter(c, 'flying', 1);
        c.baseSet = { turn: G.turn, p: 5, q: 5 };
        log(`${c.card.name} gets a flying counter and has base power and toughness 5/5 until end of turn.`);
    },
    tm_kick(P, e, t, src) {
        const sel = slPre('tm_kick');
        let a, b;
        if (sel && sel.v && sel.v.a !== undefined) { a = tmAliveObj(sel.v.a); b = tmAliveObj(sel.v.b); }
        else {
            a = P.bf.filter(x => tmLegalCreature(P, x)).sort((x, y) => pow(y) - pow(x))[0];
            b = a && allPerms().filter(x => tmLegalCreature(P, x) && x.owner !== P.i).sort((x, y) => (pow(a) >= tou(y) - y.dmg ? 1 : 0) - (pow(a) >= tou(x) - x.dmg ? 1 : 0) || creatureValue(y) - creatureValue(x))[0];
        }
        if (!a || !b || !tmLegalCreature(P, a) || !tmLegalCreature(P, b)) return;
        log(`${a.card.name} deals damage equal to its power to ${b.card.name}.`);
        damage(b, Math.max(0, pow(a)), a);
    },
    // ----- Exploding Barrel's second ability is a plain 20 damage; the cost cut is `a.lessPer` -----
    // ----- Biogenic Ooze -----
    tm_oozeCounters(P, e, t, src) { P.bf.filter(x => isCreature(x) && hasType(x, 'Ooze')).forEach(x => putCounters(x, 1, src)); },
    // ----- Lita -----
    async tm_litaGo() { },
    // ----- Everything Pizza -----
    async tm_everythingPizza(P, e, t, src) {
        const sel = slPre('tm_everythingPizza'), v = sel && sel.v && sel.v.d ? sel.v : null;
        let pl, dt, cr;
        if (v) { pl = G.players[v.p]; dt = v.d.o !== undefined ? tmAliveObj(v.d.o) : G.players[v.d.p]; cr = tmAliveObj(v.c); }
        else {
            pl = P; cr = P.bf.filter(x => tmLegalCreature(P, x)).sort((a, b) => creatureValue(b) - creatureValue(a))[0] || null;
            dt = tmAnyTargets(P).sort((a, b) => tmTValue(P, b) - tmTValue(P, a))[0]; dt = dt ? (dt.o || dt.p) : null;
        }
        if (pl && !pl.out) { gainLifeFor(pl, 3); drawCards(pl, 1); }
        for (const F of foes(P)) {
            if (F.out || !F.hand.length) continue;
            const d = await chooseDiscard(F, src.card.name); if (!d) continue;
            pull(F.hand, d); F.gy.push(d); d.discardTurn = G.turn; noteDiscard(F, 1);
            log(`${F.name} ${you(F) ? 'discard' : 'discards'} ${d.card.name}.`);
        }
        if (dt && (dt.life !== undefined ? !dt.out : tmLegalPerm(P, dt))) { log(`${src.card.name} deals 3 damage to ${dt.life !== undefined ? dt.name : dt.card.name}.`); damage(dt, 3, src); }
        if (cr && tmLegalCreature(P, cr)) { putCounters(cr, 3, src); log(`${cr.card.name} gets three +1/+1 counters.`); }
    }
});
CMD.tm_lita = async function (P, e, t, src) {
    const sel = slPre('tm_lita');
    let i = sel ? sel.v : null;
    if (i === null || i === undefined || i === false) { const left = tmLitaLeft(src); if (!left.length) return; i = left[0]; tmLitaMark(src, i); }
    if (i === 0) { if (onBf(src.uid)) { putCounters(src, 1, src); log(`${src.card.name} gets a +1/+1 counter.`); } }
    else if (i === 1) makeArtifactToken(P, 'food'), log(`${P.name} ${you(P) ? 'create' : 'creates'} a Food token.`);
    else if (i === 2) await applyEffect(P, { t: 'scry', n: 1 }, null, src);
};
delete CMD.tm_litaGo;
Object.assign(CMD_SCORE, { tm_hero: (P, e, t, src) => 5, tm_demise: () => 5, tm_fastForward: () => 4, tm_shellshock: () => 5, tm_special: () => 4, tm_jump: () => 3, tm_kick: () => 4, tm_highScore: () => 2, tm_everythingPizza: () => 6 });
