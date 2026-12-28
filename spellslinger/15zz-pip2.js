// Spellslinger Duels - Fallout Commander decks (PIP) part 2: Mutant Menace, 2026-12-23. CMD ids start with pip_. Rules pack: rules/pip2.js. Test: tests/suites/pip2.js.
// Uses helpers from 15zz-pip1.js, 15zz-otc1.js and 15zz-mkc1.js (mkUntilNext).
const pipNonland = cards => (cards || []).filter(c => !/\bLand\b/.test(c.card.type));
const pipZombieMutantCard = () => otcTokCard('Zombie Mutant', 'Token Creature — Zombie Mutant', 2, 2, ['B'], '');
const pipCtrTotal = o => Math.abs(o.counters || 0) + Object.values(o.ctr || {}).reduce((a, b) => a + (b || 0), 0);
const pipPlayerCtr = X => (X.rad || 0) + (X.poison || 0) + (X.energy || 0) + (X.experience || 0);
Object.assign(TRIG_FN, {
    pip_milledNonland: (o, ctx) => pipNonland(ctx.cards).length > 0 && ((G.pipNonlandN = pipNonland(ctx.cards).length) > 0),
    pip_milledNonlandOnce: (o, ctx) => { const n = pipNonland(ctx.cards).length; if (!n || o.pipOnceTurn === G.turn) return false; o.pipOnceTurn = G.turn; G.pipNonlandN = n; return true; },
    pip_milledNonlandAny: (o, ctx) => pipNonland(ctx.cards).length > 0 && ((G.pipNonlandN = pipNonland(ctx.cards).length) > 0),
    pip_ghoulDies: (o, ctx) => { if (ctx.o !== o) return false; o.pipLastPow = pow(o); return true; },
    pip_myLandEnters: (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && /\bLand\b/.test(ctx.o.card.type),
    pip_equippedAttacks: (o, ctx) => !!o.attachedTo && (ctx.list || []).some(x => x.uid === o.attachedTo)
});
Object.assign(TRIG_FN, { selfHits: (o, ctx) => ctx.src === o, selfMonstrous: (o, ctx) => ctx.o === o, selfEvolved: (o, ctx) => ctx.o === o });
function pipAddRad(X, n) { addRad(X, n); }
const pipRadAll = n => G.players.filter(X => !X.out).forEach(X => pipAddRad(X, n));
// -------- helpers for choosing a player / creatures as an ability is put on the stack --------
async function pipPickPlayer(P, src, title) { const list = G.players.filter(x => !x.out); const i = await askMode(P, title, list.map(x => x.name)); return list[i].i; }
Object.assign(PRE_CMD, {
    pip_radTarget: async (P, src) => pipPickPlayer(P, src, `${src.card.name}: target player gets rad counters`),
    async pip_mothman(P, src) { const n = G.pipNonlandN || 0; const out = []; let pool = allPerms().filter(x => isCreature(x) && slLegal(P, x)); for (let k = 0; k < n && pool.length; k++) { const c = await pickCard(P, pool, `${src.card.name}: +1/+1 counter on up to ${n} target creatures (${k + 1} of ${n}; skip to stop)`, { optional: true }); if (!c) break; out.push(c.uid); pool = pool.filter(x => x !== c); } return { n, v: out }; },
    async pip_master(P, src) { const pool = G.players.flatMap(X => gsT(X.gy).filter(c => /\bCreature\b/.test(c.card.type) && c.pipMilledTurn === G.turn)); return pool.length ? (await pickCard(P, pool, `${src.card.name}: target a creature card milled this turn`, { optional: true }) || null) : null; },
    async pip_tatoLand(P, src) { const pool = G.players.flatMap(X => gsT(X.gy).filter(c => /\bLand\b/.test(c.card.type) && c.pipMilledTurn === G.turn)); return pool.length ? (await pickCard(P, pool, `${src.card.name}: target a land card milled this turn`, { optional: true }) || null) : null; },
    async pip_acolyte(P, src) { const pool = allPerms().filter(x => isCreature(x) && x.enteredTurn === G.turn && slLegal(P, x)); return pool.length ? (await pickCard(P, pool, `${src.card.name}: target a creature that entered this turn`, { optional: true }) || null) : null; }
});
Object.assign(AI_PRE, {
    pip_radTarget: (P, src) => { const f = foes(P).slice().sort((a, b) => b.life - a.life)[0]; return (f || P).i; },
    pip_mothman: (P, src) => { const n = G.pipNonlandN || 0; return { n, v: P.bf.filter(isCreature).sort((a, b) => creatureValue(b) - creatureValue(a)).slice(0, n).map(x => x.uid) }; },
    pip_master: (P, src) => G.players.flatMap(X => gsT(X.gy).filter(c => /\bCreature\b/.test(c.card.type) && c.pipMilledTurn === G.turn)).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] || null,
    pip_tatoLand: (P, src) => G.players.flatMap(X => gsT(X.gy).filter(c => /\bLand\b/.test(c.card.type) && c.pipMilledTurn === G.turn))[0] || null,
    pip_acolyte: (P, src) => P.bf.filter(x => isCreature(x) && x.enteredTurn === G.turn).sort((a, b) => creatureValue(b) - creatureValue(a))[0] || null
});
// -------- bookkeeping: milled this turn, Radroach from the graveyard, Nuka-Nuke's rad on cast, evolve / monstrous events --------
{
    const f = fire;
    fire = function (ev, ctx) {
        if (ev === 'milled' && ctx && ctx.cards) { ctx.cards.forEach(c => { c.pipMilledTurn = G.turn; }); G.pipNonlandN = pipNonland(ctx.cards).length; }
        const r = f.apply(this, arguments);
        if (ev === 'milled' && ctx && ctx.cards && pipNonland(ctx.cards).length) {
            G.players.filter(X => !X.out && X !== ctx.P).forEach(X => X.gy.filter(c => Rx(c).pipRadroachBack).forEach(c => { (G.trigQ = G.trigQ || []).push({ P: X, o: c, effects: [cmd('pip_radroachBack')] }); }));
        }
        if (ev === 'cast' && ctx && ctx.P && ctx.P.pipNukeTurn !== undefined && G.turn <= ctx.P.pipNukeTurn) addRad(ctx.P, 2);
        return r;
    };
    const ae = applyEffect;
    applyEffect = async function (P, e, t, src) {
        const was = src && src.monstrous;
        const r = await ae.apply(this, arguments);
        if (e && e.t === 'monstrosity' && src && !was && src.monstrous) { fire('monstrous', { o: src }); }
        return r;
    };
    const ro = resetObj;
    resetObj = function (o) { if (o && o.pipOrig) { o.card = o.pipOrig; o.pipOrig = null; o.pipHB = false; } return ro.apply(this, arguments); };
}
COUNT_EXTRA.push([/^rad counters you have$/, () => o => (G.players[o.owner].rad || 0)]);
// -------- static effects --------
{
    const sbf = staticBuffs;
    staticBuffs = function (o) {
        const b = sbf.apply(this, arguments);
        if (!G || !o || !o.card || !isCreature(o)) return b;
        const R = Rx(o);
        if (R.pipHorrigan && !lostAbilities(o) && o.attackedTurn === G.turn) b.kw.push('indestructible');
        for (const h of permsBy('pipHancock', x => !!Rx(x).pipHancock && !lostAbilities(x))) {
            if (h !== o && h.owner === o.owner && (hasType(o, 'Zombie') || hasType(o, 'Mutant'))) { const x = pipCtrTotal(h); b.p += x; b.q += x; }
        }
        if (permsBy('pipAcolyteWard', x => !!Rx(x).pipAcolyteWard && !lostAbilities(x)).some(x => x.owner === o.owner) && pipCtrTotal(o) > 0 && !b.kw.some(k => /^ward:/.test(k))) b.kw.push('ward:1');
        return b;
    };
    const co = costOf;
    costOf = function (P, o) {
        const c = co.apply(this, arguments);
        if (!G || !o || !o.card || !Rx(o).pipMegasloth) return c;
        const n = G.players.reduce((a, X) => a + pipPlayerCtr(X), 0) + allPerms().reduce((a, x) => a + pipCtrTotal(x), 0);
        if (n > 0 && typeof c.generic === 'number') c.generic = Math.max(0, c.generic - n);
        return c;
    };
    const cb = canBlock;
    canBlock = function (b, atk) {
        if (atk && Rx(atk).pipNightkin && !lostAbilities(atk) && G.players[b.owner] && (G.players[b.owner].rad || 0) > 0) return false;
        return cb.apply(this, arguments);
    };
    const dm = damage;
    damage = function (target, n, src) {
        if (target && target.card && Rx(target).pipBloat && !lostAbilities(target) && (target.counters || 0) > 0 && n > 0 && G.noPrevent !== G.turn) {
            const k = Math.min(n, target.counters); target.counters -= k; log(`${target.card.name} prevents the damage and loses ${k} +1/+1 counter${k === 1 ? '' : 's'}.`); G.players.filter(X => !X.out).forEach(X => addRad(X, k)); return;
        }
        return dm.apply(this, arguments);
    };
    // Raul: once each of your turns, cast a spell from your graveyard that was milled this turn (shares Coram's graveyard casting)
    const cao = castAsOk;
    castAsOk = function (P, o, mode) {
        if (mode === 'goCoram' && o && G && G.active === P.i && P.pipRaulTurn !== G.turn && o.pipMilledTurn === G.turn && P.gy.includes(o) && Rx(o).kind !== 'land' && P.bf.some(x => Rx(x).pipRaul && !lostAbilities(x))) return true;
        return cao.apply(this, arguments);
    };
    const cs = castSpell;
    castSpell = async function (P, o) {
        const viaRaul = o && o.castAs === 'goCoram' && o.pipMilledTurn === G.turn && P.pipRaulTurn !== G.turn && P.bf.some(x => Rx(x).pipRaul && !lostAbilities(x)) && !(typeof goCoramOn === 'function' && goCoramOn(P));
        const r = await cs.apply(this, arguments);
        if (viaRaul && r !== false) P.pipRaulTurn = G.turn;
        return r;
    };
    // Harold and Bob's Aura gives its Forest a mana ability; Young Deathclaws gives scavenge to creature cards in your graveyard
    const ac = actsOf; let hbAct = null;
    actsOf = function (o) {
        const out = ac.apply(this, arguments);
        if (!G || !o || !o.card) return out;
        if (onBf(o.uid) && /\bLand\b/.test(o.card.type) && attachmentsOf(o.uid).some(a => a.pipHB)) {
            if (!hbAct) { hbAct = rulesFor({ name: 'Harold', type: 'Land', cost: '', text: '{T}: Add three mana of any one color.', id: 'pip-hb-act', cmc: 0 }).acts[0]; hbAct = { ...hbAct, effects: [...(hbAct.effects || []), cmd('pip_radSelf', { n: 2 })], text: '{T}: Add three mana of any one color. You get two rad counters.' }; }
            return [...out, hbAct];
        }
        const X = G.players.find(P2 => P2.gy.includes(o));
        if (X && /\bCreature\b/.test(o.card.type) && permsBy('pipScavenge', x => !!Rx(x).pipScavenge && !lostAbilities(x)).some(x => x.owner === X.i)) {
            o.pipScavAct = o.pipScavAct || (() => { const a = rulesFor({ name: 'Scavenge', type: 'Creature', cost: '', text: `${o.card.cost || '{0}'}, Exile this card from your graveyard: Draw a card. Activate only as a sorcery.`, id: 'pip-scav-act', cmc: 0 }).acts[0]; return { ...a, effects: [cmd('pip_scavenge', { target: 'perm', filter: 'creature', good: true })], text: `Scavenge ${o.card.cost || ''}` }; })();
            return [...out, o.pipScavAct];
        }
        return out;
    };
}
const pipOpp = P => foes(P).slice().sort((a, b) => b.life - a.life)[0] || P;
Object.assign(CMD, {
    pip_eachRad(P, e) { pipRadAll(e.n || 1); },
    pip_radSelf(P, e) { addRad(P, e.n || 1); },
    pip_radTarget(P, e, t, src) { const pre = slPre('pip_radTarget'); const X = pre && pre.v !== undefined && G.players[pre.v] ? G.players[pre.v] : pipOpp(P); addRad(X, e.n || 2); },
    pip_mothman(P, e, t, src) {
        const pre = slPre('pip_mothman'); const list = (pre && pre.v ? pre.v.v : []).map(u => onBf(u)).filter(Boolean);
        const n = pre && pre.v ? pre.v.n : (G.ctxRaw ? pipNonland(G.ctxRaw.cards).length : 0);
        list.slice(0, n).forEach(c => putCounters(c, 1, src));
    },
    pip_master(P, e, t, src) {
        const pre = slPre('pip_master'); const c = pre && pre.v ? pre.v : null; if (!c) return;
        const X = G.players.find(Y => gsT(Y.gy).includes(c)); if (!X || c.pipMilledTurn !== G.turn) return;
        pull(X.gy, c); putOntoBattlefield(P, c, false);
        const typ = (c.card.type.split(' — ')[0] || 'Creature').split(' ').filter(w => w !== 'Creature').concat('Creature').join(' ');
        c.pipOrig = c.card; const nc = { ...c.card, id: `${c.card.id}-mut`, type: `${typ} — Mutant`, colors: ['G'], power: '3', toughness: '3' }; delete nc._r; c.card = nc; permVer++;
        log(`${c.card.name} enters under ${P.name}'s control as a green Mutant 3/3.`);
    },
    pip_queen(P, e, t, src) { drawCards(P, 1); if (onBf(src.uid)) putCounters(src, 1, src); },
    pip_ghoul(P, e, t, src) { const n = src.pipLastPow || 0; foes(P).forEach(F => addRad(F, n)); },
    async pip_scorchbeast(P, e, t, src) { const n = G.ctxRaw ? pipNonland(G.ctxRaw.cards).length : (G.pipNonlandN || 0); if (!n) return; if (otcHuman(P) && !(await askYes(P, `${src.card.name}: create ${n} 2/2 Zombie Mutant token${n === 1 ? '' : 's'}?`, { card: src.card, yes: 'Create', no: 'No' }))) return; for (let i = 0; i < n; i++) otcMakeTok(P, pipZombieMutantCard()); },
    pip_necropolis(P, e, t, src) { const x = G.players.reduce((a, X) => a + (X.rad || 0), 0); for (let i = 0; i < x; i++) otcMakeTok(P, pipZombieMutantCard()); },
    pip_necropolisIII(P, e, t, src) { P.bf.filter(c => isCreature(c) && (hasType(c, 'Zombie') || hasType(c, 'Mutant'))).forEach(c => putCounters(c, 2, src)); },
    async pip_harold(P, e, t, src) {
        if (!P.gy.includes(src)) return;
        const forests = P.bf.filter(x => hasType(x, 'Forest')); if (!forests.length) return;
        const F = otcHuman(P) && forests.length > 1 ? await pickCard(P, forests, `${src.card.name}: choose a Forest you control to enchant`, { required: true }) : forests.find(x => !x.tapped) || forests[0];
        if (!F) return;
        pull(P.gy, src); putOntoBattlefield(P, src, false);
        src.pipOrig = src.card; const nc = { ...src.card, id: `${src.card.id}-aura`, type: 'Enchantment — Aura', text: 'Enchant Forest you control', power: null, toughness: null, loyalty: undefined }; delete nc._r; src.card = nc;
        src.pipHB = true; src.attachedTo = F.uid; attVer++; permVer++;
        log(`${src.card.name} returns as an Aura enchanting ${F.card.name}.`);
    },
    pip_strong(P, e, t, src) { addRad(P, 3); if (onBf(src.uid)) putCounters(src, 3, src); },
    async pip_tato(P, e, t, src) { if (otcHuman(P) && !(await askYes(P, `${src.card.name}: get two rad counters?`, { card: src.card, yes: 'Get two', no: 'No' }))) return; if (!otcHuman(P) && P.rad > 2) return; addRad(P, 2); },
    pip_tatoLand(P, e, t, src) {
        const pre = slPre('pip_tatoLand'); const c = pre && pre.v ? pre.v : null; if (!c) return;
        const X = G.players.find(Y => gsT(Y.gy).includes(c)); if (!X || c.pipMilledTurn !== G.turn) return;
        pull(X.gy, c); putOntoBattlefield(P, c, true);
    },
    pip_radstag(P, e, t, src) { if (onBf(src.uid)) { const tok = tokenCopyOf(P, src.card); } },
    async pip_prolif2(P, e, t, src) { await ecProliferate(P, src); await ecProliferate(P, src); },
    pip_deathclaw(P, e, t, src) { const T = t && t.o; if (T && onBf(T.uid)) destroy(T, src.card.name); },
    pip_v87I(P, e, t, src) {
        const pool = allPerms().filter(x => isCreature(x) && !hasType(x, 'Mutant') && x.owner !== P.i); if (!pool.length) return;
        const sel = slPre('pip_v87I'); let T = sel && sel.v ? onBf(sel.v) : null;
        if (!T) T = otcHuman(P) ? null : pool.sort((a, b) => creatureValue(b) - creatureValue(a))[0];
        if (!T) return; pipSteal(P, T, src);
    },
    pip_v87II(P, e, t, src) {
        const sel = slPre('pip_v87II'); let T = sel && sel.v ? onBf(sel.v) : null;
        if (!T) T = P.bf.filter(isCreature).sort((a, b) => creatureValue(b) - creatureValue(a))[0]; if (!T) return;
        putCounters(T, 1, src); T.addedTypes = T.addedTypes || []; if (!T.addedTypes.includes('Mutant')) T.addedTypes.push('Mutant'); log(`${T.card.name} becomes a Mutant.`);
    },
    pip_v87III(P, e, t, src) { const g = Math.max(0, ...P.bf.filter(x => isCreature(x) && hasType(x, 'Mutant')).map(pow)); if (g > 0) drawCards(P, g); },
    pip_nuke(P, e, t, src) { const att = onBf(src.attachedTo); if (!att) return; const D = atkDef(att); if (!D) return; D.pipNukeTurn = mkUntilNext(D); log(`${D.name} gets two rad counters whenever they cast a spell until the end of their next turn.`); },
    async pip_mariposa(P, e, t, src) {
        if (otcHuman(P) && !(await askYes(P, `${src.card.name}: have it enter tapped and get two rad counters?`, { card: src.card, yes: 'Tapped, +2 rad', no: 'No' }))) return;
        if (!otcHuman(P) && P.rad > 0) return; src.tapped = true; addRad(P, 2);
    },
    pip_radgull(P, e, t, src) { const D = G.defender !== undefined && G.players[G.defender] ? G.players[G.defender] : null; const X = (src.hitTurn && src.hitTurn.players && G.players[src.hitTurn.players[src.hitTurn.players.length - 1]]) || D || pipOpp(P); if (!X.rad) addRad(X, 2); else return ecProliferate(P, src); },
    pip_radroach(P, e, t, src) { const X = (src.hitTurn && src.hitTurn.players && G.players[src.hitTurn.players[src.hitTurn.players.length - 1]]) || pipOpp(P); addRad(X, pow(src)); },
    async pip_radroachBack(P, e, t, src) { if (!P.gy.includes(src)) return; if (otcHuman(P) && !(await askYes(P, `${src.card.name}: return it to your hand?`, { card: src.card, yes: 'Return', no: 'No' }))) return; pull(P.gy, src); P.hand.push(src); log(`${src.card.name} returns to ${P.name}'s hand.`); },
    pip_acolyte(P, e, t, src) { const pre = slPre('pip_acolyte'); const T = pre && pre.v ? onBf(pre.v.uid || pre.v) : null; if (T && T.enteredTurn === G.turn) putCounters(T, 1, src); },
    pip_glowing(P, e, t, src) { const X = (src.hitTurn && src.hitTurn.players && G.players[src.hitTurn.players[src.hitTurn.players.length - 1]]) || pipOpp(P); addRad(X, 4); },
    pip_glowingLife(P, e, t, src) { const n = G.ctxRaw ? pipNonland(G.ctxRaw.cards).length : 1; gainLifeFor(P, n); },
    pip_drink(P, e, t, src) { const x = src.xVal || 0; drawCards(P, x); addRad(P, Math.ceil(x / 2)); },
    pip_millEach(P, e, t, src) { G.players.filter(X => !X.out).forEach(X => doMill(X, 1)); },
    pip_scavenge(P, e, t, src) { const T = t && t.o; const n = Number(src.card.power) || 0; if (T && onBf(T.uid) && n > 0) putCounters(T, n, src); },
    pip_strengthBobble(P, e, t, src) { const T = t && t.o; const x = P.bf.filter(o => hasType(o, 'Bobblehead')).length; if (T && onBf(T.uid)) putCounters(T, x, src); }
});
