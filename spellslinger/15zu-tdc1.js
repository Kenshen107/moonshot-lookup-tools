// Spellslinger Duels - engine pieces for Tarkir Dragonstorm Commander round 1 (2026-12-11). Wordings: rules/tdc1.js. CMD ids start with td_.

TRIG_FN.td_selfMonstrous = (o, ctx) => ctx.o === o;
TRIG_FN.td_myCreatureEnters = (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && isCreature(ctx.o);
TRIG_FN.td_myDefenderDies = (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && has(ctx.o, 'defender');
TRIG_FN.td_otherDefenderEnters = (o, ctx) => !!ctx.o && ctx.o !== o && ctx.o.owner === o.owner && isCreature(ctx.o) && has(ctx.o, 'defender');
TRIG_FN.td_urnDies = (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && Math.max(ctx.o.lastTou ?? 0, Number(ctx.o.card.toughness) || 0) >= 4;
TRIG_FN.td_urnThree = (o, ctx) => (o.tdUrn || []).length >= 3;
TRIG_FN.td_gained3 = (o, ctx) => { const P = G.players[o.owner]; return !!P.tdGained && P.tdGained.turn === G.turn && P.tdGained.n >= 3; };

const tdLife = (F, n, label) => { if (!F || F.out || n <= 0) return; F.life -= n; log(`${F.name} ${you(F) ? 'lose' : 'loses'} ${n} life${label ? ` (${label})` : ''}.`); fire('loseLife', { P: F, n }); };
const tdAllPlayers = () => G.players.filter(X => !X.out);
async function tdPickPlayer(P, src, label, prefer) { // prefer: 'foe' | 'self'
    const list = tdAllPlayers();
    if (list.length <= 1) return list[0] || null;
    if (P.isAI || AUTOPLAY) return prefer === 'self' ? P : (typeof weakestFoe === 'function' ? weakestFoe(P) : foes(P)[0]);
    const w = await pickWord(P, `${src.card.name}: ${label}`, list.map(x => x.name));
    return list.find(x => x.name === w) || list[0];
}
async function tdModes(P, src, labels, avail) { // "Choose one. If you control a commander as you cast ~, you may choose both instead." -> a sorted list of mode indexes
    const ok = labels.map((_, i) => avail[i]);
    const both = P.bf.some(x => x.isCommander) || (P.command || []).length === 0 && P.bf.some(x => x.isCommander);
    const idx = ok.map((v, i) => v ? i : -1).filter(i => i >= 0);
    if (!idx.length) return [];
    if (P.isAI || AUTOPLAY) return both ? idx : [idx[0]];
    const r = await pickModes(P, { modeN: { min: 1, max: both ? 2 : 1 } }, labels.map(() => []), src);
    if (r === null || r === undefined) return null;
    return [].concat(r).filter(i => ok[i]);
}

(function () {
    // a monstrous creature ("becomes monstrous" triggers: Protector of the Wastes, Stormbreath Dragon)
    const ae = applyEffect;
    applyEffect = async function (P, e, t, src) {
        const was = e && e.t === 'monstrosity' && src ? !!src.monstrous : true;
        const r = await ae.apply(this, arguments);
        if (e && e.t === 'monstrosity' && src && !was && src.monstrous) fire('becameMonstrous', { o: src });
        return r;
    };
    // life gained this turn (Indulging Patrician)
    const f = fire;
    fire = function (ev, ctx = {}) {
        if (G && ev === 'attacks' && ctx.o) { const A = G.players[ctx.o.owner]; const d = ctx.o.atkTo !== undefined ? ctx.o.atkTo : G.defender; if (A && d !== undefined && d !== null) { if (!A.tdAtk || A.tdAtk.tt !== A.turnsTaken) A.tdAtk = { tt: A.turnsTaken, to: [] }; if (!A.tdAtk.to.includes(d)) A.tdAtk.to.push(d); } }
        if (G && ev === 'gainLife' && ctx.P && ctx.n > 0) { const P = ctx.P; if (!P.tdGained || P.tdGained.turn !== G.turn) P.tdGained = { turn: G.turn, n: 0 }; P.tdGained.n += ctx.n; }
        return f.apply(this, arguments);
    };
    // sacrifice "a creature with defender"
    const sc = sacCandidates;
    sacCandidates = function (P, src, kind) {
        if (kind === 'creature with defender') return P.bf.filter(x => isCreature(x) && has(x, 'defender'));
        return sc.apply(this, arguments);
    };
    // damage equal to toughness: Baldin (your turn) and Walking Bulwark (until end of turn)
    const st = sxToughDmg;
    sxToughDmg = function (o) {
        if (G && o && isCreature(o)) {
            if (o.tdToughTurn === G.turn) return true;
            if (G.players[G.active] && G.players[G.active].bf.some(a => Rx(a).tdBaldinTou && !lostAbilities(a))) return true;
        }
        return st.apply(this, arguments);
    };
    // defenders that can attack: Wakestone Gargoyle, Assault Formation, Walking Bulwark, Weathered Sentinels
    const sd = sxDefAttack;
    sxDefAttack = function (o) {
        if (o && G) {
            if (o.tdDefAtkTurn === G.turn) return true;
            const X = G.players[o.owner];
            if (X && X.tdDefAtk === G.turn && has(o, 'defender')) return true;
            if (Rx(o).tdSentinels && !lostAbilities(o) && X && foes(X).some(F => F.tdAtk && F.tdAtk.tt === F.turnsTaken && F.tdAtk.to.includes(X.i))) return true;
        }
        return sd.apply(this, arguments);
    };
    // Sentinels may only attack the players who attacked you last turn
    const bar = cmdBarredFrom;
    cmdBarredFrom = function (o, i) {
        if (bar.apply(this, arguments)) return true;
        if (G && i != null && o && has(o, 'defender') && Rx(o).tdSentinels && !lostAbilities(o) && o.tdDefAtkTurn !== G.turn) { const X = G.players[o.owner]; const F = G.players[i]; if (X && F && X.tdDefAtk !== G.turn && !(F.tdAtk && F.tdAtk.tt === F.turnsTaken && F.tdAtk.to.includes(X.i))) return true; }
        return false;
    };
    // mana: Arbor Adherent (X of any one color), Overgrown Battlement ({G} each defender), Axebane Guardian (X, any combination)
    const mo = manaOf;
    manaOf = function (o) {
        const m = mo.apply(this, arguments);
        if (!G || !o || !o.card || !onBf(o.uid)) return m;
        const R = Rx(o); if (lostAbilities(o)) return m;
        const P = G.players[o.owner];
        if (R.tdArbor) { const X = Math.max(0, ...P.bf.filter(x => x !== o && isCreature(x)).map(tou)); return X > 0 ? { colors: ['W', 'U', 'B', 'R', 'G'], n: X } : null; }
        if (R.tdBattlement) { const n = P.bf.filter(x => isCreature(x) && has(x, 'defender')).length; return n > 0 ? { colors: ['G'], n } : null; }
        if (m && m.tdAnyEach) { const n = P.bf.filter(x => isCreature(x) && has(x, m.tdAnyEach)).length; return n > 0 ? { ...m, n, fixed: false } : null; }
        return m;
    };
    // Axebane Guardian pays with X separate mana of any color (auto-pay)
    const pp = planPayment;
    planPayment = function (P, cost, extra = 0, exclude = null, opts = {}) {
        const r = pp.apply(this, arguments);
        if (r || !P || opts.poolOnly) return r;
        const srcs = P.bf.filter(o => o !== exclude && !o.tapped && Rx(o).mana && Rx(o).mana.tdAnyEach && manaOf(o) && !(isCreature(o) && o.sick && !has(o, 'haste')));
        if (!srcs.length) return r;
        const virt = (opts.virt || []).concat(srcs.flatMap(o => Array(manaOf(o).n).fill(['W', 'U', 'B', 'R', 'G'])));
        srcs.forEach(o => { o.tapped = true; });
        let plan = null;
        try { plan = pp.call(this, P, cost, extra, exclude, { ...opts, virt }); } finally { srcs.forEach(o => { o.tapped = false; }); }
        return plan ? plan.filter(x => !x.virtual).concat(srcs) : null;
    };
    // Wall of Roots: put a -0/-1 counter on it: add {G}, once each turn (it can be used while tapped)
    const ms = manaSources;
    manaSources = function (P) {
        const base = ms.apply(this, arguments);
        const extra = P.bf.filter(o => Rx(o).tdWallRoots && !lostAbilities(o) && o.tdRootsTurn !== G.turn && tou(o) > 1 && !base.includes(o));
        return extra.length ? base.concat(extra) : base;
    };
    const mo2 = manaOf;
    manaOf = function (o) {
        const m = mo2.apply(this, arguments);
        if (m || !G || !o || !o.card || !Rx(o).tdWallRoots || lostAbilities(o) || !onBf(o.uid) || o.tdRootsTurn === G.turn) return m;
        return { colors: ['G'], n: 1, tdRoots: true };
    };
    const ts = tapSource;
    tapSource = function (P, s) {
        if (G && s && s.card && !s.pool && Rx(s).tdWallRoots && !lostAbilities(s) && onBf(s.uid)) { s.ctr.m01 = (s.ctr.m01 || 0) + 1; s.tdRootsTurn = G.turn; log(`${s.card.name} gets a -0/-1 counter.`); sba(); return; }
        return ts.apply(this, arguments);
    };
    const sb = staticBuffs;
    staticBuffs = function (o) { const b = sb.apply(this, arguments); if (o && o.ctr && o.ctr.m01 > 0) b.q -= o.ctr.m01; return b; };
    // Tree of Redemption: its toughness was set by an exchange
    const bp = basePT;
    basePT = function (o, which) { if (o && o.tdTou !== undefined && which === 'q') return o.tdTou; return bp.apply(this, arguments); };
    // Flashback granted to instants and sorceries in your graveyard: Lier (always), Will of the Jeskai (until end of turn)
    function flashSync() {
        if (!G || !G.players) return;
        G.players.forEach(P => {
            const lier = P.bf.some(x => Rx(x).tdLier && !lostAbilities(x));
            P.gy.forEach(c => {
                const R = Rx(c); if (!R) return;
                const on = (lier || c.tdFlashTurn === G.turn) && (R.kind === 'instant' || R.kind === 'sorcery');
                if (on && !R.flashback) { R.flashback = { ...R.cost }; R.tdFlashGranted = true; }
                else if (!on && R.tdFlashGranted) { delete R.flashback; delete R.tdFlashGranted; }
            });
        });
    }
    const sba0 = sba; sba = function () { const r = sba0.apply(this, arguments); flashSync(); return r; };
})();
registerRules({ name: 'tdc1', lines: [] });

Object.assign(AI_PRE, {
    td_protector(P, src) {
        const per = G.players.map(X => X.bf.filter(x => /\b(Artifact|Enchantment)\b/.test(x.card.type) && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i)));
        const mine = P.i; const out = [];
        const foeBest = foes(P).map(F => per[F.i].filter(x => x !== src).sort((a, b) => permValue(b) - permValue(a))[0]).filter(Boolean).sort((a, b) => permValue(b) - permValue(a));
        if (foeBest[0]) out.push(foeBest[0]);
        if (foeBest[1]) out.push(foeBest[1]);
        return out;
    },
    td_jaws(P) { return typeof weakestFoe === 'function' ? weakestFoe(P) : foes(P)[0]; },
    td_reverence(P) { return P.bf.filter(isCreature).sort((a, b) => pow(b) - pow(a))[0] || null; },
    td_limbs(P) { return typeof weakestFoe === 'function' ? weakestFoe(P) : foes(P)[0]; },
    td_baldin(P) { return P.bf.filter(isCreature); }
});
Object.assign(PRE_CMD, {
    async td_protector(P, src) {
        const out = [];
        const all = G.players.map(X => X.bf.filter(x => x !== src && /\b(Artifact|Enchantment)\b/.test(x.card.type) && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i)));
        const a = await pickCard(P, all.flat(), `${src.card.name}: exile up to two target artifacts and/or enchantments controlled by different players (first)`, { optional: true });
        if (!a) return out; out.push(a);
        const b = await pickCard(P, all.flat().filter(x => x.owner !== a.owner), `${src.card.name}: second target (controlled by a different player)`, { optional: true });
        if (b) out.push(b);
        return out;
    },
    async td_jaws(P, src) { return await chooseFoeTarget(P, `${src.card.name}: target opponent`); },
    async td_reverence(P, src) { const pool = P.bf.filter(isCreature); return pool.length ? await pickCard(P, pool, `${src.card.name}: choose target creature you control`, { optional: true }) : null; },
    async td_limbs(P, src) { return null; },
    async td_baldin(P, src) {
        const out = [], pool = allPerms().filter(c => isCreature(c) && !has(c, 'shroud') && !(has(c, 'hexproof') && c.owner !== P.i));
        for (let k = 0; k < pool.length; k++) { const left = pool.filter(c => !out.includes(c)); const c = await pickCard(P, left, `${src.card.name}: choose a target creature to get +0/+X (or none to stop)`, { optional: true }); if (!c) break; out.push(c); }
        return out;
    }
});
const tdFlash = P => ({ ok: P.gy.some(c => (Rx(c).kind === 'instant' || Rx(c).kind === 'sorcery')) });
// the five "Will of the ..." spells: modes and targets are chosen as the spell is cast
const TD_WILL = {
    td_willAbzan: {
        labels: ['Any number of target opponents each sacrifice a creature with the greatest power among creatures that player controls and lose 3 life.', 'Return target creature card from your graveyard to the battlefield.'],
        avail: P => [foes(P).some(F => F.bf.some(isCreature)), gsT(P.gy).some(c => /\bCreature\b/.test(c.card.type))],
        async pre(P, src, modes) { const o = {}; if (modes.includes(0)) { const fs = foes(P).filter(F => !F.out); o.opps = P.isAI || AUTOPLAY ? fs.filter(F => F.bf.some(isCreature)) : (await pickPlayers(P, `${src.card.name}: choose any number of target opponents`, fs)); } if (modes.includes(1)) { const pool = gsT(P.gy).filter(c => /\bCreature\b/.test(c.card.type)); o.gy = P.isAI || AUTOPLAY ? pool.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] : await pickCard(P, pool, `${src.card.name}: return target creature card from your graveyard`, { required: true }); } return o; },
        async run(P, src, modes, o) {
            if (modes.includes(0)) for (const F of (o.opps || [])) { const pool = F.bf.filter(isCreature); if (pool.length) { const mx = Math.max(...pool.map(pow)); const c = pool.filter(x => pow(x) === mx); const pick = F.isAI || AUTOPLAY || c.length === 1 ? c.sort((a, b) => creatureValue(a) - creatureValue(b))[0] : await pickCard(F, c, `${src.card.name}: sacrifice a creature with the greatest power`, { required: true }); if (pick) { fire('sacrificed', { o: pick }); dieOrLeave(pick, 'gy'); log(`${F.name} ${you(F) ? 'sacrifice' : 'sacrifices'} ${pick.card.name}.`); } } tdLife(F, 3, src.card.name); }
            if (modes.includes(1) && o.gy && P.gy.includes(o.gy)) reanimateFrom(P, P, o.gy);
        }
    },
    td_willJeskai: {
        labels: ['Each player may discard their hand and draw five cards.', 'Each instant and sorcery card in your graveyard gains flashback until end of turn. The flashback cost is equal to its mana cost.'],
        avail: P => [true, P.gy.some(c => Rx(c).kind === 'instant' || Rx(c).kind === 'sorcery')],
        async pre() { return {}; },
        async run(P, src, modes) {
            if (modes.includes(0)) for (const X of tdAllPlayers()) { const yes = X.isAI || AUTOPLAY ? X.hand.length <= 2 : await askYes(X, `${src.card.name}: discard your hand and draw five cards?`, { card: src.card }); if (yes) { const n = X.hand.length; X.hand.splice(0).forEach(c => { X.gy.push(c); c.gyTurn = G.turn; c.discardTurn = G.turn; fire('discarded', { P: X, o: c }); }); log(`${X.name} discards their hand (${n}).`); drawCards(X, 5); } }
            if (modes.includes(1)) { P.gy.filter(c => Rx(c).kind === 'instant' || Rx(c).kind === 'sorcery').forEach(c => { c.tdFlashTurn = G.turn; }); sba(); log(`Instant and sorcery cards in ${P.name}'s graveyard gain flashback until end of turn.`); }
        }
    },
    td_willMardu: {
        labels: ['Create a number of 1/1 red Warrior creature tokens equal to the number of creatures target player controls.', '~ deals damage to target creature equal to the number of creatures you control.'],
        avail: P => [true, allPerms().some(isCreature)],
        async pre(P, src, modes) { const o = {}; if (modes.includes(0)) o.player = await tdPickPlayer(P, src, 'target player (a Warrior for each creature they control)', 'self'); if (modes.includes(1)) { const pool = allPerms().filter(c => isCreature(c) && !has(c, 'shroud') && !(has(c, 'hexproof') && c.owner !== P.i)); o.creature = P.isAI || AUTOPLAY ? pool.filter(c => c.owner !== P.i).sort((a, b) => creatureValue(b) - creatureValue(a))[0] || null : await pickCard(P, pool, `${src.card.name}: target creature`, { required: true }); } return o; },
        async run(P, src, modes, o) {
            if (modes.includes(0) && o.player) { const n = o.player.bf.filter(isCreature).length; if (n > 0) await applyEffect(P, { t: 'token', n, p: 1, q: 1, name: 'red Warrior', kw: [] }, null, src); }
            if (modes.includes(1) && o.creature && onBf(o.creature.uid)) { damage(o.creature, P.bf.filter(isCreature).length, src); sba(); }
        }
    },
    td_willSultai: {
        labels: ['Target player mills three cards. Return all land cards from your graveyard to the battlefield tapped.', 'Put X +1/+1 counters on target creature, where X is the number of lands you control. It gains trample until end of turn.'],
        avail: P => [true, allPerms().some(isCreature)],
        async pre(P, src, modes) { const o = {}; if (modes.includes(0)) o.player = await tdPickPlayer(P, src, 'target player mills three cards', 'self'); if (modes.includes(1)) { const pool = allPerms().filter(c => isCreature(c) && !has(c, 'shroud') && !(has(c, 'hexproof') && c.owner !== P.i)); o.creature = P.isAI || AUTOPLAY ? pool.filter(c => c.owner === P.i).sort((a, b) => creatureValue(b) - creatureValue(a))[0] || null : await pickCard(P, pool, `${src.card.name}: target creature`, { required: true }); } return o; },
        async run(P, src, modes, o) {
            if (modes.includes(0)) { if (o.player) doMill(o.player, 3); P.gy.filter(c => /\bLand\b/.test(c.card.type)).slice().forEach(c => { pull(P.gy, c); resetObj(c); c.tapped = true; c.enteredTurn = G.turn; P.bf.push(c); fire('landfall', { o: c }); log(`${c.card.name} returns to the battlefield tapped.`); }); }
            if (modes.includes(1) && o.creature && onBf(o.creature.uid)) { const X = P.bf.filter(x => /\bLand\b/.test(x.card.type)).length; if (X > 0) putCounters(o.creature, X, P); o.creature.tkw.push('trample'); log(`${o.creature.card.name} gains trample until end of turn.`); }
        }
    },
    td_willTemur: {
        labels: ['Create a token that\'s a copy of target permanent, except it\'s a 4/4 Dragon creature with flying in addition to its other types.', 'Target player draws cards equal to the greatest mana value among permanents you control.'],
        avail: P => [allPerms().length > 0, true],
        async pre(P, src, modes) { const o = {}; if (modes.includes(0)) { const pool = allPerms().filter(c => !has(c, 'shroud') && !(has(c, 'hexproof') && c.owner !== P.i)); o.perm = P.isAI || AUTOPLAY ? pool.sort((a, b) => permValue(b) - permValue(a))[0] || null : await pickCard(P, pool, `${src.card.name}: target permanent to copy`, { required: true }); } if (modes.includes(1)) o.player = await tdPickPlayer(P, src, 'target player draws cards', 'self'); return o; },
        async run(P, src, modes, o) {
            if (modes.includes(0) && o.perm && onBf(o.perm.uid)) { let type = o.perm.card.type; if (!/\bCreature\b/.test(type)) type = type.replace(/^((?:Legendary |Basic |Snow )*(?:Artifact |Enchantment |Land )*)/, '$1Creature '); if (!/\bDragon\b/.test(type)) type = /—/.test(type) ? `${type} Dragon` : `${type} — Dragon`; const tok = tokenCopyOf(P, { ...o.perm.card, type }, { p: 4, q: 4 }); tok.tkw.push('flying'); }
            if (modes.includes(1) && o.player) { const n = Math.max(0, ...P.bf.map(x => x.card.cmc || 0)); if (n > 0) drawCards(o.player, n); }
        }
    }
};
Object.keys(TD_WILL).forEach(id => {
    PRE_CMD[id] = async (P, src) => { const W = TD_WILL[id]; const modes = await tdModes(P, src, W.labels, W.avail(P)); if (modes === null) return false; const o = await W.pre(P, src, modes); return { modes, o }; };
    AI_PRE[id] = (P, src) => { const W = TD_WILL[id]; const av = W.avail(P); const idx = av.map((v, i) => v ? i : -1).filter(i => i >= 0); const both = P.bf.some(x => x.isCommander); const modes = both ? idx : idx.slice(0, 1); const o = {}; if (id === 'td_willAbzan') { if (modes.includes(0)) o.opps = foes(P).filter(F => F.bf.some(isCreature)); if (modes.includes(1)) o.gy = gsT(P.gy).filter(c => /\bCreature\b/.test(c.card.type)).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0]; } else if (id === 'td_willMardu') { if (modes.includes(0)) o.player = P; if (modes.includes(1)) o.creature = allPerms().filter(c => isCreature(c) && c.owner !== P.i).sort((a, b) => creatureValue(b) - creatureValue(a))[0] || null; } else if (id === 'td_willSultai') { if (modes.includes(0)) o.player = P; if (modes.includes(1)) o.creature = P.bf.filter(isCreature).sort((a, b) => creatureValue(b) - creatureValue(a))[0] || null; } else if (id === 'td_willTemur') { if (modes.includes(0)) o.perm = allPerms().sort((a, b) => permValue(b) - permValue(a))[0] || null; if (modes.includes(1)) o.player = P; } return { modes, o }; };
    CMD[id] = async (P, e, t, src) => { const pre = slPre(id); const c = pre ? pre.v : AI_PRE[id](P, src); if (!c) return; await TD_WILL[id].run(P, src, c.modes, c.o || {}); sba(); };
    CMD_SCORE[id] = () => 9;
});
Object.assign(CMD_SCORE, { td_felothar: () => 3, td_tipScales: () => 8, td_expel: () => 8, td_gargoyle: () => 0, td_defAttack: () => 0, td_bulwark: () => 0, td_treeSwap: () => 0, td_limbs: () => 5 });
Object.assign(CMD, {
    td_felothar(P, e, t, src) { const T = G.lastSacTou || 0, W = G.lastSacPow || 0; if (T > 0) drawCards(P, T); for (let k = 0; k < W && P.hand.length; k++) { const c = P.hand.slice().sort((a, b) => aiKeepValue(P, a) - aiKeepValue(P, b))[0]; pull(P.hand, c); P.gy.push(c); c.gyTurn = G.turn; c.discardTurn = G.turn; log(`${P.name} discards ${c.card.name}.`); fire('discarded', { P, o: c }); } },
    td_protector(P, e, t, src) { const pre = slPre('td_protector'); const picks = ((pre ? pre.v : AI_PRE.td_protector(P, src)) || []).filter(x => x && onBf(x.uid)); const owners = new Set(); picks.forEach(x => { if (owners.has(x.owner)) return; owners.add(x.owner); leaveBattlefield(x, 'exile'); log(`${x.card.name} is exiled (${src.card.name}).`); }); },
    td_jaws(P, e, t, src) { const pre = slPre('td_jaws'); const F = pre ? pre.v : AI_PRE.td_jaws(P); const c = G.ctxRaw && G.ctxRaw.o; if (!F || !c) return; tdLife(F, Math.abs(pow(c) - tou(c)), src.card.name); sba(); },
    async td_tipScales(P, e, t, src) {
        const pool = P.bf.filter(isCreature); if (!pool.length) return;
        const f = await chooseSac(P, src, 'creature', src.card.name); if (!f) return;
        const X = Math.max(0, tou(f));
        fire('sacrificed', { o: f }); dieOrLeave(f, 'gy'); log(`${P.name} ${you(P) ? 'sacrifice' : 'sacrifices'} ${f.card.name}.`);
        if (X > 0) { allPerms().filter(isCreature).forEach(c => { c.tp -= X; c.tq -= X; }); log(`All creatures get -${X}/-${X} until end of turn.`); }
        sba();
    },
    td_gargantuan(P, e, t, src) { P.bf.filter(x => x !== src && isCreature(x)).forEach(c => { const n = Math.max(0, tou(c)); if (n > 0) putCounters(c, n, P); }); },
    async td_rampart(P, e, t, src) {
        const lands = P.library.filter(c => /\bBasic\b/.test(c.card.type) && /\bLand\b/.test(c.card.type)); if (!lands.length) return;
        const yes = P.isAI || AUTOPLAY ? true : await askYes(P, `${src.card.name}: search for a basic land?`, { card: src.card }); if (!yes) return;
        const c = P.isAI || AUTOPLAY ? lands[0] : await pickCard(P, lands, `${src.card.name}: search for a basic land card`, { required: true });
        pull(P.library, c); resetObj(c); c.tapped = true; c.enteredTurn = G.turn; P.bf.push(c); fire('landfall', { o: c }); shuffle(P.library); log(`${P.name} puts ${c.card.name} onto the battlefield tapped.`);
    },
    td_treeSwap(P, e, t, src) { if (!onBf(src.uid)) return; const T = Math.max(0, tou(src)); const L = P.life; P.life = T; src.tdTou = L; log(`${P.name} exchanges their life total (${L}) with ${src.card.name}'s toughness (${T}).`); sba(); },
    td_baldin(P, e, t, src) { const pre = slPre('td_baldin'); const list = (pre ? pre.v : AI_PRE.td_baldin(P)) || []; const X = P.hand.length; list.filter(c => c && onBf(c.uid)).forEach(c => { c.tq += X; }); if (X) log(`${list.length} creature${list.length === 1 ? '' : 's'} get +0/+${X} until end of turn.`); },
    async td_expel(P, e, t, src) {
        let n;
        if (P.isAI || AUTOPLAY) { let best = 11, bs = -1e9; for (let k = 0; k <= 10; k++) { const s = allPerms().filter(c => isCreature(c) && pow(c) >= k).reduce((a, c) => a + (c.owner === P.i ? -1 : 1) * creatureValue(c), 0); if (s > bs) { bs = s; best = k; } } n = best; }
        else n = await askNumber(P, `${src.card.name}: choose a number between 0 and 10`, 0, 10, 4, { card: src.card });
        if (n === null || n === undefined) return;
        log(`${P.name} chooses ${n}.`);
        allPerms().filter(c => isCreature(c) && pow(c) >= n && !has(c, 'indestructible')).forEach(c => destroy(c, src.card.name)); sba();
    },
    td_gargoyle(P, e, t, src) { P.tdDefAtk = G.turn; log(`${P.name}'s creatures with defender can attack this turn.`); },
    td_reverence(P, e, t, src) { const pre = slPre('td_reverence'); const c = pre ? pre.v : AI_PRE.td_reverence(P); if (c && onBf(c.uid)) gainLifeFor(P, Math.max(0, pow(c))); },
    td_defAttack(P, e, t, src) { const x = t && t.o; if (x && onBf(x.uid)) { x.tdDefAtkTurn = G.turn; log(`${x.card.name} can attack this turn as though it didn't have defender.`); } },
    td_titan(P, e, t, src) { const X = P.bf.filter(x => x !== src && isCreature(x)).reduce((a, c) => a + Math.max(0, tou(c)), 0); if (X > 0 && onBf(src.uid)) putCounters(src, X, P); },
    td_titanTrample(P, e, t, src) { allPerms().filter(isCreature).forEach(c => c.tkw.push('trample')); log('All creatures gain trample until end of turn.'); },
    td_urnExile(P, e, t, src) { const c = G.ctxRaw && G.ctxRaw.o; if (!c || !P.gy.includes(c) || !onBf(src.uid)) return; pull(P.gy, c); P.exile.push(c); (src.tdUrn = src.tdUrn || []).push(c); log(`${c.card.name} is exiled with ${src.card.name}.`); },
    td_urnReturn(P, e, t, src) { if (!onBf(src.uid) || (src.tdUrn || []).length < 3) return; const list = src.tdUrn.slice(); fire('sacrificed', { o: src }); dieOrLeave(src, 'gy'); log(`${P.name} sacrifices ${src.card.name}.`); list.forEach(c => { const X = G.players[c.owner]; if (X.exile.includes(c)) { pull(X.exile, c); resetObj(c); c.enteredTurn = G.turn; X.bf.push(c); log(`${c.card.name} returns to the battlefield.`); fire('enters', { o: c }); if (Rx(c).etb.length) (G.trigQ = G.trigQ || []).push({ P: X, o: c, effects: Rx(c).etb }); } }); sba(); },
    async td_chaplain(P, e, t, src) { const n = P.bf.filter(x => isCreature(x) && has(x, 'defender')).length; if (n > 0) await applyEffect(P, { t: 'token', n, p: 1, q: 1, name: 'white Bird', kw: ['flying'] }, null, src); },
    td_limbs(P, e, t, src) { const F = (t && t.p) || P; tdLife(F, Math.max(0, src.lastPow ?? pow(src)), src.card.name); sba(); },
    async td_grazer(P, e, t, src) { const lands = P.hand.filter(c => Rx(c).kind === 'land'); if (!lands.length) return; const c = P.isAI || AUTOPLAY ? lands[0] : await pickCard(P, lands, `${src.card.name}: you may put a land card from your hand onto the battlefield tapped`, { optional: true }); if (!c) return; pull(P.hand, c); resetObj(c); c.tapped = true; c.enteredTurn = G.turn; P.bf.push(c); fire('landfall', { o: c }); log(`${P.name} puts ${c.card.name} onto the battlefield tapped.`); },
    td_patrician(P, e, t, src) { foes(P).forEach(F => tdLife(F, 3, src.card.name)); sba(); },
    td_bulwark(P, e, t, src) { const x = t && t.o; if (x && onBf(x.uid)) { x.tdDefAtkTurn = G.turn; x.tdToughTurn = G.turn; x.tkw.push('haste'); log(`${x.card.name} gains haste, can attack as though it didn't have defender and assigns combat damage equal to its toughness.`); } }
});
