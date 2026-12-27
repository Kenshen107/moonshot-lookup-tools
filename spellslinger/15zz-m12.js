// Spellslinger Duels - the Magic 2012 cards (2026-12-26). Rules pack: rules/m12.js. Test: tests/suites/m12.js.
const m12Human = P => !P.isAI && !AUTOPLAY;
const m12Perms = f => allPerms().filter(a => Rx(a)[f] && !lostAbilities(a));
const m12Named = (P, names) => names.every(n => P.bf.some(x => x.card.name === n && /\bArtifact\b/.test(x.card.type)));
const m12TriggerQ = (P, o, effects) => { (G.trigQ = G.trigQ || []).push({ P, o, effects }); };

// ---- "becomes a ... until end of turn" (Skinshifter, Turn to Frog) ----
function m12Shape(o, p, q, subs, kw, colors, lose) {
    if (!o.m12Orig) o.m12Orig = o.card;
    o.m12Shape = { turn: G.turn, p, q, lose };
    const [front] = o.m12Orig.type.split(' — ');
    o.card = { ...o.m12Orig, type: subs.length ? `${front} — ${subs.join(' ')}` : front, colors: colors || o.m12Orig.colors, m12Shaped: true };
    (kw || []).forEach(k => { if (!o.tkw.includes(k)) o.tkw.push(k); });
}
function m12Unshape(o) { if (o.m12Orig && o.card.m12Shaped) o.card = o.m12Orig; delete o.m12Orig; delete o.m12Shape; }
{
    const bp = basePT;
    basePT = function (o, which) { if (o && o.m12Shape && G && o.m12Shape.turn === G.turn) return o.m12Shape[which]; return bp.apply(this, arguments); };
    const la = lostAbilities;
    lostAbilities = function (o) { return !!(o && G && o.m12Shape && o.m12Shape.lose && o.m12Shape.turn === G.turn) || la.apply(this, arguments); };
    const bt = beginTurn;
    beginTurn = async function () { if (G) allPerms().forEach(x => { if (x.m12Shape && x.m12Shape.turn !== G.turn) m12Unshape(x); }); return bt.apply(this, arguments); };
    const ro = resetObj;
    resetObj = function (o) { if (o && o.m12Orig) m12Unshape(o); if (o) { delete o.m12Bt; delete o.m12Pow; delete o.m12WasTapped; } return ro.apply(this, arguments); };
}

// ---- "becomes tapped" (Brink of Disaster, Gideon's Avenger): seen after every state-based check, tapping for mana included ----
function m12TapSync() {
    if (!G || !G.players) return;
    const brinks = m12Perms('m12Brink'), avengers = m12Perms('m12Avenger');
    if (!brinks.length && !avengers.length) { if (G.m12Tapping) { allPerms().forEach(o => { delete o.m12WasTapped; }); G.m12Tapping = false; } return; }
    G.m12Tapping = true;
    allPerms().forEach(o => {
        const fresh = o.tapped && o.m12WasTapped === false;
        o.m12WasTapped = !!o.tapped;
        if (!fresh) return;
        brinks.filter(a => a.attachedTo === o.uid).forEach(a => m12TriggerQ(G.players[a.owner], a, [cmd('m12_brinkKill', { uid: o.uid })]));
        if (isCreature(o)) avengers.filter(a => a.owner !== o.owner).forEach(a => m12TriggerQ(G.players[a.owner], a, [cmd('m12_avenge')]));
    });
}
SV_SYNCS.push(m12TapSync);

// ---- damage: Personal Sanctuary, Belltower Sphinx, Vengeful Pharaoh ----
{
    const dm = damage;
    damage = function (target, n, src) {
        if (G && n > 0 && target) {
            if (target.life !== undefined && G.active === target.i && G.noPrevent !== G.turn && G.players[target.i].bf.some(x => Rx(x).m12Sanctuary && !lostAbilities(x))) { log(`${n} damage to ${target.name === 'You' ? 'you' : target.name} is prevented (Personal Sanctuary).`); return; }
        }
        const before = target && target.life !== undefined ? target.life : target && target.dmg;
        const r = dm.apply(this, arguments);
        if (!G || n <= 0 || !target) return r;
        const dealt = target.life !== undefined ? target.life < before : (target.dmg || 0) > (before || 0);
        if (!dealt) return r;
        const owner = src && src.owner !== undefined ? src.owner : null;
        if (target.card && Rx(target).m12Belltower && !lostAbilities(target) && owner !== null) m12TriggerQ(G.players[target.owner], target, [cmd('m12_bellMill', { n: target.life !== undefined ? before - target.life : (target.dmg || 0) - (before || 0), who: owner })]);
        const victim = target.life !== undefined ? target : (target.card && isPlaneswalker(target) ? G.players[target.owner] : null);
        if (victim && G.inCombatDamage) G.players[victim.i].gy.filter(c => Rx(c).m12Pharaoh && !c.m12Queued).forEach(c => {
            c.m12Queued = true; c.owner = victim.i;
            m12TriggerQ(G.players[victim.i], c, [cmd('m12_pharaoh', { target: 'creature', filter: 'attacking creature', good: false })]);
        });
        return r;
    };
}

// ---- Circle of Flame ----
{
    const fr = fire;
    fire = function (ev, ctx) {
        const r = fr.apply(this, arguments);
        if (ev === 'attacks' && G && ctx && ctx.list) m12Perms('m12Circle').forEach(c => ctx.list.filter(x => x.owner !== c.owner && !has(x, 'flying') && attackAimedAt(x, c.owner)).forEach(x => m12TriggerQ(G.players[c.owner], c, [cmd('m12_circle', { uid: x.uid })])));
        return r;
    };
}

// ---- Sutured Ghoul: exile creature cards as it enters ----
const m12GhoulPool = (P, o) => P.gy.filter(c => c !== o && /\bCreature\b/.test(c.card.type));
function m12GhoulTake(P, o, list) {
    list.forEach(c => { pull(P.gy, c); P.exile.push(c); });
    o.m12Pow = { p: list.reduce((s, c) => s + (Number(c.card.power) || 0), 0), q: list.reduce((s, c) => s + (Number(c.card.toughness) || 0), 0) };
    if (list.length) log(`${P.name} ${you(P) ? 'exile' : 'exiles'} ${list.map(c => c.card.name).join(', ')} for ${o.card.name}.`);
}
const m12GhoulAuto = (P, o) => m12GhoulPool(P, o);
async function m12GhoulAsk(P, o) {
    const pool = m12GhoulPool(P, o), picks = [];
    while (pool.length > picks.length) {
        const c = await pickCard(P, pool.filter(x => !picks.includes(x)), `${o.card.name}: exile a creature card (${picks.length} chosen; skip to stop)`);
        if (!c) break;
        picks.push(c);
    }
    return picks;
}
{
    const ew = ncEnterWith;
    ncEnterWith = async function (P, o, r) { if (r.m12Ghoul) { m12GhoulTake(P, o, m12Human(P) ? await m12GhoulAsk(P, o) : m12GhoulAuto(P, o)); return; } return ew.apply(this, arguments); };
    const es = ncEnterSync;
    ncEnterSync = function (P, o) { if (!Rx(o).m12Ghoul) return es.apply(this, arguments); m12GhoulTake(P, o, m12GhoulAuto(P, o)); };
}
COUNT_EXTRA.push([/^m12Ghoul([PQ])$/, m => o => (o.m12Pow ? o.m12Pow[m[1] === 'P' ? 'p' : 'q'] : 0)]);

// ---- targets and choices made as spells and abilities go on the stack ----
{
    const pm = permMatches;
    permMatches = function (o, f, P) { if (f === 'm12CreatureOrLand') return isCreature(o) || /\bLand\b/.test(o.card.type); return pm.apply(this, arguments); };
    const ca = canActivate;
    canActivate = function (P, o, a) { if (a && a.m12Disc2 && !G.m12Paying && P.hand.filter(x => x !== o).length < 2) return false; return ca.apply(this, arguments); };
    const ac = activate;
    activate = async function (P, o, a) {
        if (a && a.m12Disc2) {
            if (!canActivate(P, o, a)) return;
            let n = 0;
            for (let k = 0; k < 2; k++) {
                const d = await chooseDiscard(P, o.card.name);
                if (!d) break;
                pull(P.hand, d); P.gy.push(d); d.discardTurn = G.turn; n++; log(`${P.name} ${you(P) ? 'discard' : 'discards'} ${d.card.name}.`);
            }
            noteDiscard(P, n);
            G.m12Paying = true;
            try { return await ac.apply(this, arguments); } finally { G.m12Paying = false; }
        }
        return ac.apply(this, arguments);
    };
}
const M12_SHAPES = [
    { name: 'Rhino (4/4, trample)', sub: 'Rhino', p: 4, q: 4, kw: ['trample'] },
    { name: 'Bird (2/2, flying)', sub: 'Bird', p: 2, q: 2, kw: ['flying'] },
    { name: 'Plant (0/8)', sub: 'Plant', p: 0, q: 8, kw: [] }
];
const m12SkinPick = P => (G.phase === 'combat' || G.active !== P.i ? 2 : 0); // the computer: a wall when blocking, a Rhino on its own turn
PRE_CMD.m12_skin = async P => { if (!m12Human(P)) return m12SkinPick(P); const i = await askMode(P, 'Skinshifter: which shape?', M12_SHAPES.map(s => s.name), { cancel: true }); return i < 0 ? false : i; };
AI_PRE.m12_skin = m12SkinPick;
const m12JacePick = P => G.players.filter(X => !X.out && X !== P && X.library.length < 20);
PRE_CMD.m12_jace7 = async P => { if (!m12Human(P)) return m12JacePick(P).map(X => X.i); const got = await pickPlayers(P, 'Jace: who draws twenty cards?', G.players.filter(X => !X.out), []); return got.map(X => X.i); };
AI_PRE.m12_jace7 = P => m12JacePick(P).map(X => X.i);

Object.assign(TRIG_FN, {
    m12_vampCast: (o, ctx) => { if (!ctx.o || !/\bCreature\b/.test(ctx.o.card.type) || !/\bVampire\b/.test(ctx.o.card.type)) return false; o.m12Vamp = ctx.o; return true; },
    m12_noCreatures: () => !allPerms().some(isCreature)
});
Object.assign(CMD, {
    m12_arbalest(P, e, t, src) { if (t && t.o) damage(t.o, 3, src); if (onBf(src.uid)) src.skipUntap = true; },
    m12_vampThirst(P, e, t, src) { const c = src.m12Vamp; if (!c || onBf(c.uid)) return; c.m12Bt = (c.m12Bt || 0) + 3; log(`${c.card.name} gains bloodthirst 3 (${src.card.name}).`); },
    m12_bellMill(P, e) { const X = G.players[e.who]; if (X && !X.out && e.n > 0) doMill(X, e.n); },
    m12_brinkKill(P, e) { const x = onBf(e.uid); if (x) destroy(x, 'Brink of Disaster'); },
    m12_avenge(P, e, t, src) { if (onBf(src.uid)) putCounters(src, 1, P); },
    async m12_callSac(P, e, t, src) {
        const X = G.players[G.active];
        const pool = X.bf.filter(x => isCreature(x) && !hasType(x, 'Zombie'));
        if (!pool.length) return;
        const picks = await chooseSacN(X, pool, 1, src.card.name);
        picks.forEach(x => { log(`${X.name} ${you(X) ? 'sacrifice' : 'sacrifices'} ${x.card.name}.`); fire('sacrificed', { o: x }); dieOrLeave(x, 'gy'); });
    },
    m12_callEnd(P, e, t, src) { if (onBf(src.uid) && !allPerms().some(isCreature)) { log(`${src.card.name} is sacrificed: no creatures are on the battlefield.`); fire('sacrificed', { o: src }); dieOrLeave(src, 'gy'); } },
    m12_circle(P, e, t, src) { const x = onBf(e.uid); if (x) damage(x, 1, src); },
    m12_crown(P, e, t, src) {
        const x = t && t.o;
        if (!x || !onBf(x.uid)) return;
        if (m12Named(P, ['Scepter of Empires', 'Throne of Empires'])) { giveControl(x, P); log(`${P.name} ${you(P) ? 'gain' : 'gains'} control of ${x.card.name}.`); return; }
        if (!x.tapped) { x.tapped = true; fire('tapped', { o: x }); log(`${x.card.name} is tapped.`); }
    },
    m12_crumble(P, e, t, src) { if (onBf(src.uid)) src.sacEndCombat = true; },
    async m12_chant(P, e, t, src) {
        const names = P.bf.filter(isCreature).map(x => x.card.name);
        const found = [];
        for (const n of names) {
            const c = P.library.find(x => x.card.name === n && !found.includes(x) && /\bCreature\b/.test(x.card.type));
            if (!c) continue;
            if (m12Human(P) && !(await askYes(P, `${src.card.name}: search for ${n}?`, { card: c.card }))) continue;
            found.push(c);
        }
        found.forEach(c => pull(P.library, c));
        found.forEach(c => { putOntoBattlefield(P, c, false); log(`${c.card.name} enters (${src.card.name}).`); });
        shuffle(P.library);
    },
    m12_bang(P, e, t, src) {
        const won = flipCoin(P);
        log(`${P.name} ${you(P) ? 'flip' : 'flips'} a coin for ${src.card.name} and ${won ? 'win' : 'lose'}${you(P) ? '' : 's'} the flip.`);
        if (!won) { if (onBf(src.uid)) damage(src, 2, src); return; }
        const x = t && (t.o || t.p);
        if (x) damage(x, 2, src);
    },
    m12_pledge(P) { P.bf.filter(x => isCreature(x) && (x.card.colors || []).includes('W')).forEach(x => { x.tp += 2; x.tq += 2; }); log(`${P.name}'s white creatures get +2/+2 until end of turn.`); },
    m12_jace7(P) { const l = slPre('m12_jace7'); (l ? l.v : m12JacePick(P).map(X => X.i)).forEach(i => { const X = G.players[i]; if (X && !X.out) drawCards(X, 20); }); },
    m12_thief(P, e, t, src) {
        const x = t && t.o;
        if (!x || !onBf(x.uid) || !onBf(src.uid) || src.owner !== P.i || x.owner === P.i) return;
        const from = x.owner;
        if (giveControl(x, P)) { x.m12Thief = { by: src.uid, ctl: P.i, from }; log(`${P.name} ${you(P) ? 'gain' : 'gains'} control of ${x.card.name} (${src.card.name}).`); }
    },
    async m12_mind(P, e, t, src) { if (!onBf(src.uid)) return; addNamedCounter(src, 'lore', 1); drawCards(P, src.ctr.lore || 0); },
    async m12_monomania(P, e, t) {
        const X = t && t.p;
        if (!X || !X.hand.length) return;
        let keep = X.hand.length === 1 ? X.hand[0] : null;
        if (!keep) keep = m12Human(X) ? await pickCard(X, X.hand, 'Monomania: choose one card to keep', { required: true }) : X.hand.slice().sort((a, b) => aiKeepValue(X, b) - aiKeepValue(X, a))[0];
        const rest = X.hand.filter(c => c !== keep);
        rest.forEach(d => { pull(X.hand, d); X.gy.push(d); d.discardTurn = G.turn; });
        noteDiscard(X, rest.length);
        if (rest.length) log(`${X.name} ${you(X) ? 'discard' : 'discards'} ${rest.map(c => c.card.name).join(', ')}.`);
    },
    m12_scepter(P, e, t, src) { const x = t && (t.o || t.p); if (x) damage(x, m12Named(P, ['Crown of Empires', 'Throne of Empires']) ? 3 : 1, src); },
    m12_scramble(P) {
        const live = G.players.filter(X => !X.out);
        const moves = allPerms().filter(o => !/\bLand\b/.test(o.card.type)).map(o => ({ o, to: live[rand(live.length)] }));
        moves.forEach(m => { if (m.to.i !== m.o.owner) giveControl(m.o, m.to); m.o.tapped = false; });
        log(`${P.name} scrambles the universe: ${moves.length} permanent${moves.length === 1 ? '' : 's'} are dealt out again.`);
    },
    m12_skin(P, e, t, src) {
        if (!onBf(src.uid)) return;
        const got = slPre('m12_skin'), s = M12_SHAPES[got ? got.v : m12SkinPick(P)];
        m12Shape(src, s.p, s.q, [s.sub], s.kw, null, false);
        log(`${src.card.name} becomes a ${s.sub} with base power and toughness ${s.p}/${s.q} until end of turn.`);
    },
    async m12_pox(P) {
        const order = G.players.slice(P.i).concat(G.players.slice(0, P.i)).filter(X => !X.out);
        order.forEach(X => { X.life -= 1; log(`${X.name} ${you(X) ? 'lose' : 'loses'} 1 life.`); fire('loseLife', { P: X, n: 1 }); });
        const discards = [];
        for (const X of order) if (X.hand.length) discards.push([X, await chooseDiscard(X, 'Smallpox')]);
        discards.forEach(([X, d]) => { if (!d) return; pull(X.hand, d); X.gy.push(d); d.discardTurn = G.turn; noteDiscard(X, 1); log(`${X.name} ${you(X) ? 'discard' : 'discards'} ${d.card.name}.`); });
        for (const kind of ['creature', 'land']) {
            const sacs = [];
            for (const X of order) {
                const pool = X.bf.filter(x => (kind === 'creature' ? isCreature(x) : /\bLand\b/.test(x.card.type)));
                if (pool.length) sacs.push([X, (await chooseSacN(X, pool, 1, 'Smallpox'))[0]]);
            }
            sacs.forEach(([X, x]) => { if (!x || !onBf(x.uid)) return; log(`${X.name} ${you(X) ? 'sacrifice' : 'sacrifices'} ${x.card.name}.`); fire('sacrificed', { o: x }); dieOrLeave(x, 'gy'); });
        }
    },
    m12_sorin(P, e, t) {
        const F = t && t.p;
        if (!F) return;
        const d = F.life - 10;
        if (d > 0) { F.life -= d; fire('loseLife', { P: F, n: d }); } else if (d < 0) gainLifeFor(F, -d);
        log(`${F.name}'s life total becomes ${F.life}.`);
    },
    async m12_staveOff(P, e, t, src) {
        const x = t && t.o;
        if (!x || !onBf(x.uid)) return;
        const cols = ['W', 'U', 'B', 'R', 'G'], names = { W: 'white', U: 'blue', B: 'black', R: 'red', G: 'green' };
        let col;
        if (m12Human(P)) col = cols[await askMode(P, `${src.card.name}: protection from which color?`, cols.map(c => names[c]))] || 'W';
        else { const cnt = {}; foes(P).forEach(F => F.bf.forEach(y => (y.card.colors || []).forEach(c => { cnt[c] = (cnt[c] || 0) + 1; }))); col = cols.slice().sort((a, b) => (cnt[b] || 0) - (cnt[a] || 0))[0]; }
        x.tkw.push('pro:' + col);
        log(`${x.card.name} gains protection from ${names[col]} until end of turn.`);
    },
    m12_stonehorn(P, e, t, src) {
        const F = t && t.p;
        if (!F || F === P) return;
        const alive = G.players.filter(X => !X.out).length;
        F.skip = { turn: G.turn + Math.max(1, alive - 1), what: 'combat', until: G.turn + alive + 2, by: src.card.name };
        log(`${src.card.name}: ${F.name} skips their next combat phase.`);
    },
    m12_throne(P, e, t, src) { return applyEffect(P, { t: 'token', n: m12Named(P, ['Crown of Empires', 'Scepter of Empires']) ? 5 : 1, p: 1, q: 1, name: 'white Soldier', kw: [] }, null, src); },
    m12_timely(P, e, t, src) {
        const behindLife = foes(P).some(F => F.life > P.life), mine = P.bf.filter(isCreature).length, behindBoard = foes(P).some(F => F.bf.filter(isCreature).length > mine);
        if (behindLife) gainLifeFor(P, 6);
        if (behindBoard) return applyEffect(P, { t: 'token', n: 3, p: 1, q: 1, name: 'white Soldier', kw: [] }, null, src);
    },
    m12_frog(P, e, t) {
        const x = t && t.o;
        if (!x || !onBf(x.uid)) return;
        m12Shape(x, 1, 1, ['Frog'], [], ['U'], true);
        log(`${x.card.name} loses all abilities and becomes a blue 1/1 Frog until end of turn.`);
    },
    m12_pharaoh(P, e, t, src) {
        src.m12Queued = false;
        const x = t && t.o;
        if (!x || !onBf(x.uid)) return;
        destroy(x, src.card.name);
        const Own = G.players.find(X => X.gy.includes(src));
        if (!Own) return;
        pull(Own.gy, src); Own.library.push(src); log(`${src.card.name} goes on top of ${Own.name === 'You' ? 'your' : Own.name + "'s"} library.`);
    },
    m12_visions(P) { drawCards(P, G.players.some(X => X.gy.length >= 20) ? 3 : 1); },
    m12_zombie(P, e, t, src) { return applyEffect(P, { t: 'token', n: 1, p: 2, q: 2, name: 'black Zombie', kw: [] }, null, src); }
});
// Master Thief: the artifact goes back when the Thief leaves or changes controller
SV_SYNCS.push(() => {
    if (!G || !G.players) return;
    allPerms().filter(o => o.m12Thief).forEach(o => {
        const k = o.m12Thief, thief = onBf(k.by);
        if (thief && thief.owner === k.ctl) return;
        delete o.m12Thief;
        const back = G.players[k.from];
        if (back && !back.out && o.owner === k.ctl) { giveControl(o, back); log(`${o.card.name} returns to ${back.name === 'You' ? 'you' : back.name}.`); }
    });
});
Object.assign(CMD_SCORE, {
    m12_chant: P => { const n = P.bf.filter(x => isCreature(x) && P.library.some(c => c.card.name === x.card.name)).length; return n ? 4 + n * 3 : 0; },
    m12_pledge: P => (P.bf.filter(x => isCreature(x) && (x.card.colors || []).includes('W')).length >= 3 ? 4 : 0),
    m12_monomania: P => (foes(P).some(F => F.hand.length >= 3) ? 6 : 0),
    m12_scramble: P => { const v = L => L.reduce((s, x) => s + (/\bLand\b/.test(x.card.type) ? 0 : permValue(x)), 0); return foes(P).reduce((s, F) => s + v(F.bf), 0) > v(P.bf) * 2 + 8 ? 8 : 0; },
    m12_pox: P => { const n = P.bf.filter(isCreature).length; return foes(P).some(F => F.bf.filter(isCreature).length > n || F.hand.length > P.hand.length) ? 4 : 0; },
    m12_timely: P => (foes(P).some(F => F.life > P.life || F.bf.filter(isCreature).length > P.bf.filter(isCreature).length) ? 6 : 0),
    m12_visions: () => 3,
    m12_staveOff: () => 0,
    m12_frog: P => (foes(P).some(F => F.bf.some(x => isCreature(x) && pow(x) >= 3)) ? 5 : 0),
    m12_zombie: P => (P.hand.length >= 4 ? 4 : 0),
    m12_jace7: P => (m12JacePick(P).length ? 20 : 0),
    m12_sorin: P => (foes(P).some(F => F.life >= 16) ? 8 : 0),
    m12_crown: () => 4, m12_skin: () => 3, m12_scepter: () => 4, m12_bang: () => 3, m12_arbalest: () => 6, m12_throne: () => 5
});
Object.assign(CMD_AITARGET, {
    m12_crown: (P, e, src, valid) => valid.filter(v => v.o && v.o.owner !== P.i).sort((a, b) => creatureValue(b.o) - creatureValue(a.o))[0] || null,
    m12_frog: (P, e, src, valid) => valid.filter(v => v.o && v.o.owner !== P.i).sort((a, b) => creatureValue(b.o) - creatureValue(a.o))[0] || null,
    m12_thief: (P, e, src, valid) => valid.filter(v => v.o && v.o.owner !== P.i).sort((a, b) => permValue(b.o) - permValue(a.o))[0] || null,
    m12_sorin: (P, e, src, valid) => valid.filter(v => v.p && v.p !== P).sort((a, b) => b.p.life - a.p.life)[0] || null,
    m12_stonehorn: (P, e, src, valid) => valid.filter(v => v.p && v.p !== P).sort((a, b) => b.p.bf.filter(isCreature).length - a.p.bf.filter(isCreature).length)[0] || null,
    m12_staveOff: (P, e, src, valid) => valid.filter(v => v.o && v.o.owner === P.i)[0] || null
});
