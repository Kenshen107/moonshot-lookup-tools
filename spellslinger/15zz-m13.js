// Spellslinger Duels - Magic 2013 cards (2026-12-26). Rules pack: rules/m13.js. Test: tests/suites/m13.js.
const m13Human = P => !P.isAI && !AUTOPLAY;
const m13Put = (P, o, effects) => { (G.trigQ = G.trigQ || []).push({ P, o, effects }); };
const m13Lands = P => P.bf.filter(x => /\bLand\b/.test(x.card.type));
const m13SetLife = (P, n) => { const d = P.life - n; if (d > 0) { P.life -= d; fire('loseLife', { P, n: d }); } else if (d < 0) gainLifeFor(P, -d); };

COND_EXTRA.push([/^an opponent has ten or more cards in their graveyard$/, () => P => foes(P).some(F => F.gy.length >= 10)]);
COUNT_EXTRA.push([/^m13Life$/, () => o => Math.max(0, G.players[o.owner].life)]);
COUNT_EXTRA.push([/^m13Clay([PQ])$/, m => o => (o.m13Clay ? o.m13Clay[m[1] === 'P' ? 'p' : 'q'] : 0)]);

// ---- Primal Clay: the shape is chosen as it enters ----
const M13_CLAY = [
    { name: '3/3', p: 3, q: 3, kw: [] },
    { name: '2/2 with flying', p: 2, q: 2, kw: ['flying'] },
    { name: '1/6 Wall with defender', p: 1, q: 6, kw: ['defender'], wall: true }
];
const m13ClayPick = P => (G.players.some(F => F !== P && !F.out && F.bf.some(x => isCreature(x) && pow(x) >= 4)) ? 2 : 0);
{
    const ew = ncEnterWith;
    ncEnterWith = async function (P, o, r) { if (r.m13Clay) { let i = m13ClayPick(P); if (m13Human(P)) i = await askMode(P, 'Primal Clay enters as:', M13_CLAY.map(c => c.name)); o.m13Clay = M13_CLAY[i < 0 ? 0 : i]; return; } return ew.apply(this, arguments); };
    const es = ncEnterSync;
    ncEnterSync = function (P, o) { if (!Rx(o).m13Clay) return es.apply(this, arguments); o.m13Clay = M13_CLAY[m13ClayPick(P)]; };
    const hk = has;
    has = function (o, kw) { if (o && o.m13Clay && o.m13Clay.kw.includes(kw) && !lostAbilities(o)) return true; return hk.apply(this, arguments); };
    const ht = hasType;
    hasType = function (o, t) { if (o && o.m13Clay && o.m13Clay.wall && t === 'Wall') return true; return ht.apply(this, arguments); };
    const ro = resetObj;
    resetObj = function (o) { if (o) { delete o.m13Clay; delete o.m13Queued; delete o.m13MustBlock; } return ro.apply(this, arguments); };
}

// ---- Slumbering Dragon, War Falcon, "blocks this turn if able" ----
{
    const ca = canAttackWith;
    canAttackWith = function (o) {
        if (G && o && Rx(o).m13Slumber && !lostAbilities(o) && (o.counters || 0) < 5) return false;
        if (G && o && Rx(o).m13Falcon && !lostAbilities(o) && !G.players[o.owner].bf.some(x => hasType(x, 'Knight') || hasType(x, 'Soldier'))) return false;
        return ca.apply(this, arguments);
    };
    const cb = canBlock;
    canBlock = function (b, a) { if (G && b && Rx(b).m13Slumber && !lostAbilities(b) && (b.counters || 0) < 5) return false; return cb.apply(this, arguments); };
    const fm = fixMenace;
    fixMenace = function () {
        if (G && G.attackers.length) allPerms().filter(b => b.m13MustBlock === G.turn && !Object.values(G.blocks).some(bs => bs.includes(b.uid))).forEach(b => {
            const a = G.attackers.map(onBf).find(x => x && atkDef(x).i === b.owner && canBlock(b, x));
            if (a) { (G.blocks[a.uid] = G.blocks[a.uid] || []).push(b.uid); log(`${b.card.name} must block ${a.card.name}.`); }
        });
        return fm.apply(this, arguments);
    };
}

// ---- Timberpack Wolf: +1/+1 for each other creature you control with the same name ----
{
    const sbf = staticBuffs;
    staticBuffs = function (o) {
        const r = sbf.apply(this, arguments);
        if (G && o && o.card && Rx(o).m13Pack && !lostAbilities(o)) { const n = G.players[o.owner].bf.filter(x => x !== o && isCreature(x) && x.card.name === o.card.name).length; if (n) return { ...r, p: r.p + n, q: r.q + n }; }
        return r;
    };
}

// ---- Elderscale Wurm: damage can't take you below 7 while you have 7 or more ----
{
    const dm = damage;
    damage = function (target, n, src) {
        if (G && n > 0 && target && target.life !== undefined && target.life >= 7 && target.life - n < 7 && G.players[target.i] && G.players[target.i].bf.some(x => Rx(x).m13Wurm && !lostAbilities(x))) {
            n = target.life - 7;
            log(`Elderscale Wurm: ${target.name === 'You' ? 'your' : target.name + "'s"} life total can't drop below 7 from damage.`);
        }
        return dm.call(this, target, n, src);
    };
}
// ---- Liliana's emblem: your Swamps tap for four black ----
{
    const mo = manaOf;
    manaOf = function (o) { if (G && o && o.uid && hasType(o, 'Swamp') && (G.players[o.owner].emblems || []).includes('m13Lili')) return { colors: ['B'], n: 4, fixed: true }; return mo.apply(this, arguments); };
}
// ---- Serra Avatar: back into the library from the graveyard ----
function m13AvatarSync() {
    if (!G || !G.players) return;
    G.players.forEach(X => X.gy.filter(c => c.card && Rx(c).m13Avatar && !c.m13Queued).forEach(c => { c.m13Queued = true; m13Put(X, c, [cmd('m13_avatar')]); }));
}
SV_SYNCS.push(m13AvatarSync);

// ---- hellion crucible cost, targets chosen as cast ----
{
    const ca = canActivate;
    canActivate = function (P, o, a) { if (a && a.m13Pressure && !((o.ctr && o.ctr.pressure >= a.m13Pressure))) return false; return ca.apply(this, arguments); };
}
const m13GyIs = X => X.gy.filter(c => /\b(Instant|Sorcery)\b/.test(c.card.type) && Rx(c).support !== 'none');
const m13TwinAI = P => { const best = l => l.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] || null; return [best(m13GyIs(P)), best(foes(P).flatMap(m13GyIs))]; };
PRE_CMD.m13_spelltwine = async P => {
    if (!m13Human(P)) return m13TwinAI(P);
    const mine = await pickCard(P, m13GyIs(P), 'Spelltwine: an instant or sorcery in your graveyard', { required: true });
    const theirs = await pickCard(P, foes(P).flatMap(m13GyIs), "Spelltwine: an instant or sorcery in an opponent's graveyard", { required: true });
    return mine && theirs ? [mine, theirs] : false;
};
AI_PRE.m13_spelltwine = m13TwinAI;
const m13SwitchAI = P => {
    const theirs = foes(P).flatMap(F => F.bf.filter(isCreature)).sort((a, b) => creatureValue(b) - creatureValue(a))[0];
    const mine = P.bf.filter(isCreature).sort((a, b) => creatureValue(a) - creatureValue(b))[0];
    return theirs && mine && creatureValue(theirs) > creatureValue(mine) ? [theirs, mine] : null;
};
PRE_CMD.m13_switch = async (P, src) => {
    if (!m13Human(P)) return m13SwitchAI(P);
    const all = allPerms().filter(x => isCreature(x) && !(has(x, 'hexproof') && x.owner !== P.i) && !has(x, 'shroud'));
    const a = await pickCard(P, all, `${src.card.name}: first creature`, { required: true });
    const b = a && await pickCard(P, all.filter(x => x !== a), `${src.card.name}: second creature`, { required: true });
    return a && b ? [a, b] : false;
};
AI_PRE.m13_switch = m13SwitchAI;
const m13LiliAI = P => {
    const swamps = P.bf.filter(x => hasType(x, 'Swamp')).length;
    return foes(P).some(F => F.bf.some(x => isCreature(x) && tou(x) <= swamps && creatureValue(x) >= 4)) ? -1 : 1;
};
PRE_CMD.m13_lili3 = async P => { if (!m13Human(P)) return m13LiliAI(P); const i = await askMode(P, 'Liliana: the creature gets', ['+X/+X', '−X/−X']); return i === 1 ? -1 : 1; };
AI_PRE.m13_lili3 = m13LiliAI;

Object.assign(TRIG_FN, {
    m13_wits: (o) => G.players[o.owner].library.length >= 200,
    m13_dryad: (o, ctx) => !!ctx.o && ['W', 'U', 'B', 'R'].some(c => (ctx.o.card.colors || []).includes(c)),
    m13_specterHit: (o, ctx) => { if (ctx.src !== o) return false; o.m13Hit = (ctx.hit || []).map(t => t.i); return true; }
});

Object.assign(CMD, {
    m13_wits(P, e, t, src) { if (P.library.length < 200) return; log(`${P.name} ${you(P) ? 'win' : 'wins'} the game with ${src.card.name} (${P.library.length} cards in the library).`); foes(P).forEach(F => { if (!F.out) eliminate(F, `${P.name} won with ${src.card.name}`); }); },
    async m13_realms(P, e, t, src) {
        const max = m13Lands(P).length, got = [];
        while (got.length < max) {
            const left = P.library.filter(c => /\bBasic\b/.test(c.card.type) && /\bLand\b/.test(c.card.type) && !got.includes(c));
            if (!left.length) break;
            const c = m13Human(P) ? await pickCard(P, left, `${src.card.name}: basic land ${got.length + 1} of up to ${max} (skip to stop)`) : left[0];
            if (!c) break;
            got.push(c);
        }
        got.forEach(c => { pull(P.library, c); putOntoBattlefield(P, c, true); });
        shuffle(P.library);
        log(`${P.name} ${you(P) ? 'put' : 'puts'} ${got.length} basic land${got.length === 1 ? '' : 's'} onto the battlefield tapped.`);
    },
    m13_mustBlock(P, e, t) { if (t && t.o) { t.o.m13MustBlock = G.turn; log(`${t.o.card.name} blocks this turn if able.`); } },
    async m13_revelation(P, e, t, src) {
        const x = src.xVal || 0, got = [];
        while (got.length < x) {
            const left = P.library.filter(c => !got.includes(c));
            if (!left.length) break;
            const c = m13Human(P) ? await pickCard(P, left, `${src.card.name}: card ${got.length + 1} of up to ${x} (skip to stop)`) : left.slice().sort((a, b) => aiKeepValue(P, b) - aiKeepValue(P, a))[0];
            if (!c) break;
            got.push(c);
        }
        got.forEach(c => { pull(P.library, c); P.hand.push(c); });
        shuffle(P.library);
        log(`${P.name} ${you(P) ? 'search' : 'searches'} for ${got.length} card${got.length === 1 ? '' : 's'} and shuffles.`);
    },
    m13_door(P, e, t, src) { const F = t && t.p; if (F && !F.out) { log(`${F.name} ${you(F) ? 'lose' : 'loses'} the game (${src.card.name}).`); eliminate(F, `${src.card.name} made them lose the game.`); } },
    m13_wurm(P) { if (P.life < 7) { m13SetLife(P, 7); log(`${P.name}'s life total becomes 7.`); } },
    m13_faith(P) {
        const list = P.gy.filter(c => c.cmFromBfTurn === G.turn && !/\b(Instant|Sorcery)\b/.test(c.card.type));
        list.forEach(c => pull(P.gy, c));
        list.forEach(c => { putOntoBattlefield(P, c, false); log(`${c.card.name} returns to the battlefield.`); });
    },
    m13_sprout(P, e, t, src) {
        const n = P.bf.filter(isCreature).reduce((m, c) => Math.max(m, pow(c)), 0);
        if (n > 0) return applyEffect(P, { t: 'token', n, p: 1, q: 1, name: 'green Saproling', kw: [] }, null, src);
    },
    async m13_gem(P, e, t, src) {
        const got = [];
        for (const kind of ['Island', 'Swamp', 'Mountain']) {
            const left = P.library.filter(c => new RegExp(`\\b${kind}\\b`).test(c.card.type) && !got.includes(c));
            if (!left.length) continue;
            const c = m13Human(P) ? await pickCard(P, left, `${src.card.name}: a ${kind} card`) : left[0];
            if (c) got.push(c);
        }
        got.forEach(c => { pull(P.library, c); P.hand.push(c); });
        shuffle(P.library);
        log(`${P.name} ${you(P) ? 'search' : 'searches'} for ${got.map(c => c.card.name).join(', ') || 'nothing'} and shuffles.`);
    },
    m13_pressure(P, e, t, src) { if (onBf(src.uid)) addNamedCounter(src, 'pressure', 1); },
    m13_hellion(P, e, t, src) { return applyEffect(P, { t: 'token', n: 1, p: 4, q: 4, name: 'red Hellion', kw: ['haste'] }, null, src); },
    m13_lili3(P, e, t, src) {
        const x = t && t.o;
        if (!x || !onBf(x.uid)) return;
        const n = P.bf.filter(c => hasType(c, 'Swamp')).length, got = slPre('m13_lili3'), s = got ? got.v : m13LiliAI(P);
        x.tp += s * n; x.tq += s * n;
        log(`${x.card.name} gets ${s > 0 ? '+' : '−'}${n}/${s > 0 ? '+' : '−'}${n} until end of turn.`);
    },
    m13_liliEmblem(P) { P.emblems = P.emblems || []; P.emblems.push('m13Lili'); log(`${P.name} gets an emblem: their Swamps tap for {B}{B}{B}{B}.`); },
    async m13_mutiny(P, e, t, src) {
        const x = t && t.o;
        if (!x || !onBf(x.uid)) return;
        await applyEffect(P, { t: 'steal', target: 'creature' }, t, src);
        if (!onBf(x.uid)) return;
        putCounters(x, 1, P); x.tapped = false; if (!x.tkw.includes('haste')) x.tkw.push('haste'); x.sick = false;
    },
    async m13_mindclaw(P, e, t, src) {
        const F = t && t.p;
        if (!F || F === P) return;
        log(`${F.name} ${you(F) ? 'reveal' : 'reveals'} their hand: ${F.hand.map(c => c.card.name).join(', ') || 'empty'}.`);
        const list = F.hand.filter(c => /\b(Instant|Sorcery)\b/.test(c.card.type) && Rx(c).support !== 'none');
        if (!list.length) return;
        const c = m13Human(P) ? await pickCard(P, list, `${src.card.name}: cast one of these without paying its mana cost (skip for none)`) : list.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
        if (c) await otcCastFree(P, c);
    },
    async m13_tracker(P, e, t, src) {
        const list = P.library.filter(c => /\bCreature\b/.test(c.card.type) && /\b(Deathtouch|Hexproof|Reach|Trample)\b/i.test(c.card.text || ''));
        if (!list.length) { shuffle(P.library); return; }
        const c = m13Human(P) ? await pickCard(P, list, `${src.card.name}: a creature card with deathtouch, hexproof, reach or trample`) : list.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
        if (!c) { shuffle(P.library); return; }
        pull(P.library, c); shuffle(P.library); P.library.push(c);
        log(`${P.name} ${you(P) ? 'reveal' : 'reveals'} ${c.card.name} and ${you(P) ? 'put' : 'puts'} it on top.`);
    },
    m13_bolas2(P, e, t) { const x = t && t.o; if (x && onBf(x.uid)) { giveControl(x, P); log(`${P.name} ${you(P) ? 'gain' : 'gains'} control of ${x.card.name}.`); } },
    async m13_bolas9(P, e, t, src) {
        const F = t && t.p;
        if (!F) return;
        damage(F, 7, src);
        if (F.out) return;
        const n = Math.min(7, F.hand.length);
        for (let k = 0; k < n; k++) { const d = await chooseDiscard(F, src.card.name); if (!d) break; pull(F.hand, d); F.gy.push(d); d.discardTurn = G.turn; }
        if (n) noteDiscard(F, n);
        const sacs = await chooseSacN(F, F.bf.slice(), Math.min(7, F.bf.length), src.card.name);
        sacs.forEach(x => { if (onBf(x.uid)) { fire('sacrificed', { o: x }); dieOrLeave(x, 'gy'); } });
        log(`${F.name} discards ${n} card${n === 1 ? '' : 's'} and sacrifices ${sacs.length} permanent${sacs.length === 1 ? '' : 's'}.`);
    },
    m13_rampage(P) {
        P.bf.filter(isCreature).forEach(x => { x.tp += 3; x.tq += 3; });
        foes(P).forEach(F => F.bf.filter(isCreature).forEach(x => { x.m13MustBlock = G.turn; }));
        log(`${P.name}'s creatures get +3/+3; each opposing creature blocks this turn if able.`);
    },
    m13_execution(P, e, t, src) {
        const x = t && t.o;
        if (!x || !onBf(x.uid)) return;
        const F = G.players[x.owner];
        destroy(x, src.card.name);
        F.bf.filter(c => isCreature(c) && c !== x).forEach(c => { c.tp -= 2; });
    },
    m13_dryad(P, e, t, src) { if (onBf(src.uid)) putCounters(src, 1, P); },
    m13_evos(P, e, t, src) { const h = src.attachedTo && onBf(src.attachedTo); if (h && !h.tkw.includes('hexproof')) { h.tkw.push('hexproof'); log(`${h.card.name} gains hexproof until end of turn.`); } },
    m13_ringCounter(P, e, t, src) { const h = src.attachedTo && onBf(src.attachedTo); if (h && (h.card.colors || []).includes(e.color)) putCounters(h, 1, P); },
    m13_avatar(P, e, t, src) {
        const Own = G.players.find(X => X.gy.includes(src));
        src.m13Queued = false;
        if (!Own) return;
        pull(Own.gy, src); Own.library.push(src); shuffle(Own.library);
        log(`${src.card.name} is shuffled into ${Own.name === 'You' ? 'your' : Own.name + "'s"} library.`);
    },
    async m13_specter(P, e, t, src) {
        for (const i of src.m13Hit || []) {
            const F = G.players[i];
            if (!F || F.out) continue;
            log(`${F.name} ${you(F) ? 'reveal' : 'reveals'} their hand: ${F.hand.map(c => c.card.name).join(', ') || 'empty'}.`);
            const list = F.hand.filter(c => !/\bLand\b/.test(c.card.type));
            if (!list.length) continue;
            const c = m13Human(P) ? await pickCard(P, list, `${src.card.name}: choose a nonland card`, { required: true }) : list.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
            if (!c) continue;
            const name = c.card.name;
            let n = 0;
            ['gy', 'hand', 'library'].forEach(z => F[z].filter(x => x.card.name === name).forEach(x => { pull(F[z], x); F.exile.push(x); n++; }));
            shuffle(F.library);
            log(`${n} card${n === 1 ? '' : 's'} named ${name} exiled; ${F.name} shuffles.`);
        }
    },
    async m13_spelltwine(P, e, t, src) {
        const got = slPre('m13_spelltwine'), [a, b] = got ? got.v : m13TwinAI(P);
        const cards = [a, b].filter(c => c && G.players.some(X => gsT(X.gy).includes(c)));
        cards.forEach(c => { const X = G.players.find(Y => gsT(Y.gy).includes(c)); pull(X.gy, c); X.exile.push(c); });
        src.exileAfter = true;
        for (const c of cards) await castCopyFree(P, c.card);
    },
    m13_switch(P, e, t, src) {
        const got = slPre('m13_switch'), l = got ? got.v : m13SwitchAI(P);
        if (!l) return;
        const [a, b] = l;
        if (!a || !b || !onBf(a.uid) || !onBf(b.uid) || a.owner === b.owner) return;
        const A = G.players[a.owner], B = G.players[b.owner];
        giveControl(a, B); giveControl(b, A);
        log(`${src.card.name}: ${a.card.name} and ${b.card.name} switch controllers.`);
    },
    m13_stalker(P, e, t, src) {
        const list = [onBf(src.uid), t && t.o && onBf(t.o.uid)].filter(Boolean);
        const owners = [];
        list.forEach(x => { const X = G.players[x.realOwner !== undefined ? x.realOwner : x.owner]; leaveBattlefield(x, 'library'); if (!owners.includes(X)) owners.push(X); });
        owners.forEach(X => shuffle(X.library));
    },
    m13_touch(P, e, t, src) { m13SetLife(P, P.bf.length); log(`${src.card.name}: ${P.name}'s life total becomes ${P.life}.`); },
    m13_witsEnd(P, e, t) {
        const F = t && t.p;
        if (!F) return;
        const list = F.hand.slice();
        list.forEach(d => { pull(F.hand, d); F.gy.push(d); d.discardTurn = G.turn; });
        noteDiscard(F, list.length);
        log(`${F.name} discards ${list.length} card${list.length === 1 ? '' : 's'}.`);
    },
    m13_worldfire() {
        allPerms().slice().forEach(o => { if (onBf(o.uid)) leaveBattlefield(o, 'exile'); });
        G.players.forEach(X => {
            ['hand', 'gy'].forEach(z => X[z].splice(0).forEach(c => X.exile.push(c)));
            if (!X.out) m13SetLife(X, 1);
        });
        log('Worldfire: everything is exiled and every life total becomes 1.');
    }
});
Object.assign(CMD_SCORE, {
    m13_realms: P => (m13Lands(P).length >= 3 ? 5 : 0), m13_revelation: () => 6, m13_door: () => 100, m13_mustBlock: () => 0,
    m13_faith: P => P.gy.filter(c => c.cmFromBfTurn === G.turn).length * 5, m13_sprout: P => (P.bf.some(x => isCreature(x) && pow(x) >= 2) ? 6 : 0),
    m13_gem: P => (P.hand.length <= 3 ? 3 : 0), m13_pressure: () => 1, m13_hellion: () => 6, m13_lili3: () => 6, m13_liliEmblem: () => 10,
    m13_mutiny: P => (foes(P).some(F => F.bf.some(x => isCreature(x) && pow(x) >= 3)) && G.phase === 'main1' ? 7 : 0),
    m13_mindclaw: () => 3, m13_tracker: () => 3, m13_bolas2: () => 9, m13_bolas9: () => 20,
    m13_rampage: P => (P.bf.filter(isCreature).length >= 3 && G.phase === 'main1' ? 7 : 0), m13_execution: () => 8, m13_evos: () => 0,
    m13_spelltwine: P => (m13TwinAI(P).every(Boolean) ? 8 : 0), m13_switch: P => (m13SwitchAI(P) ? 9 : 0), m13_stalker: () => 5,
    m13_witsEnd: P => (foes(P).some(F => F.hand.length >= 3) ? 8 : 0),
    m13_worldfire: P => (foes(P).some(F => F.bf.length > P.bf.length + 5) ? 5 : 0)
});
const m13BestFoe = (P, valid) => valid.filter(v => v.o && v.o.owner !== P.i).sort((a, b) => permValue(b.o) - permValue(a.o))[0] || null;
Object.assign(CMD_AITARGET, {
    m13_mutiny: (P, e, src, valid) => m13BestFoe(P, valid), m13_bolas2: (P, e, src, valid) => m13BestFoe(P, valid),
    m13_execution: (P, e, src, valid) => m13BestFoe(P, valid), m13_stalker: (P, e, src, valid) => m13BestFoe(P, valid),
    m13_mustBlock: (P, e, src, valid) => m13BestFoe(P, valid),
    m13_lili3: (P, e, src, valid) => (m13LiliAI(P) < 0 ? m13BestFoe(P, valid) : valid.filter(v => v.o && v.o.owner === P.i).sort((a, b) => creatureValue(b.o) - creatureValue(a.o))[0] || null),
    m13_door: (P, e, src, valid) => valid.filter(v => v.p && v.p !== P).sort((a, b) => b.p.life - a.p.life)[0] || null,
    m13_bolas9: (P, e, src, valid) => valid.filter(v => v.p && v.p !== P)[0] || null,
    m13_mindclaw: (P, e, src, valid) => valid.filter(v => v.p && v.p !== P).sort((a, b) => b.p.hand.length - a.p.hand.length)[0] || null,
    m13_witsEnd: (P, e, src, valid) => valid.filter(v => v.p && v.p !== P).sort((a, b) => b.p.hand.length - a.p.hand.length)[0] || null
});

// ---- Ground Seal: cards in graveyards can't be the targets of spells or abilities ----
// Every place that picks a target card in a graveyard reads it through gsT, so there is nothing to choose while Ground Seal is out,
// and a target chosen before it arrived is illegal as the spell or ability resolves (rule 608.2b).
function gsOn() { return !!G && allPerms().some(o => o.card && Rx(o).gsSeal && !lostAbilities(o)); }
const gsT = gy => (gsOn() ? [] : gy);
const gsF = list => (gsOn() ? list.filter(c => !G.players.some(X => X.gy.includes(c))) : list); // for a list of targets that may mix graveyard cards with others
{
    const cc = canCastNow;
    canCastNow = function (P, o) {
        if (G && o && o.card && gsOn()) {
            const R = Rx(o);
            if (R.gsReqSpell) return false;
            if (R.modes) { const b = gsModeBlocked(o, R.modes.length); if (b.length && R.modes.filter((_, i) => !b[i]).length < (R.modeN ? R.modeN.min : 1)) return false; }
        }
        return cc.apply(this, arguments);
    };
    const ca = canActivate;
    canActivate = function (P, o, a) { if (G && a && (a.gsReq || gsReq(a.text)) && gsOn()) return false; return ca.apply(this, arguments); };
}

// A mode that needs a graveyard card can't be chosen under Ground Seal (rule 700.2a). One flag per bullet of the card's n-mode list.
function gsModeBlocked(src, n) {
    if (!gsOn() || !src || !src.card) return [];
    const groups = []; let cur = null;
    for (const l of String(src.card.text || '').split('\n')) {
        const m = l.match(/^\s*(?:•|\+ (?:\{[^}]*\})+\s*—)\s*(.*)$/);
        if (!m) { cur = null; continue; }
        if (!cur) groups.push(cur = []);
        cur.push(gsReq(m[1]));
    }
    return groups.find(g => g.length === n && g.some(Boolean)) || [];
}
