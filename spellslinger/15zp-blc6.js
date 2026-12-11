// Spellslinger Duels - engine pieces for Bloomburrow Commander round 6 (2026-12-11). Wordings: rules/blc6.js. CMD ids start with blc_.
// Built to the cards' own text, no approximations (owner's rule of 2026-12-11).

TRIG_FN.blc_castFromHand = (o, ctx) => !!ctx.o && ctx.P.i === o.owner && ctx.o.castFromHand === G.turn;
TRIG_FN.blc_ursineHidden = (o, ctx) => ctx.src === o && blcHiddenWith(o).length > 0;
TRIG_FN.blc_ravineAttacks = (o, ctx) => (ctx.list || []).includes(o) && o.blcRavine === G.turn;
TRIG_FN.blc_myTokenEnters = (o, ctx) => !!ctx.o && ctx.o.token && ctx.o.owner === o.owner;
TRIG_FN.blc_truceBroken = (o, ctx) => {
    if (o.hostPlayer === undefined) return false;
    const aim = x => (G.players.length > 2 && x.atkTo != null ? x.atkTo : (G.players.length === 2 ? 1 - x.owner : G.defender));
    return (ctx.list || []).some(x => (x.owner === o.owner && aim(x) === o.hostPlayer) || (x.owner === o.hostPlayer && aim(x) === o.owner));
};

const blcHiddenKey = o => `${o.uid}:${o.blcEra || 0}`;
const blcHiddenWith = o => G.players[o.owner].exile.filter(x => x.blcHiddenBy === blcHiddenKey(o));
(function () {
    // Evercoat Ursine and the like: a new object each time it leaves the battlefield (the hidden cards are no longer linked to it)
    const lb = leaveBattlefield;
    leaveBattlefield = function (o, zone) {
        if (o) { o.blcEra = (o.blcEra || 0) + 1; if (o.blcRavineBase) { o.card = o.blcRavineBase; o.blcRavineBase = null; o.blcRavine = 0; } }
        return lb.apply(this, arguments);
    };
    // Raging Ravine: red and green Elemental creature until end of turn (its card is swapped back when the turn is over)
    const bt = beginTurn;
    beginTurn = function () {
        try { if (G) allPerms().forEach(x => { if (x.blcRavineBase && x.blcRavine !== G.turn) { x.card = x.blcRavineBase; x.blcRavineBase = null; x.blcRavine = 0; } }); } catch (e) { /* ignore */ }
        return bt.apply(this, arguments);
    };
    // Zinnia: +X/+0 for each other creature you control with base power 1
    const sb = staticBuffs;
    staticBuffs = function (o) {
        const b = sb.apply(this, arguments);
        if (G && isCreature(o) && Rx(o).blcZinnia && !lostAbilities(o)) { const X = ctrl(o); if (X) b.p += X.bf.filter(x => x !== o && isCreature(x) && basePT(x, 'p') === 1).length; }
        return b;
    };
    // Junk Winder: affinity for tokens
    const co = costOf;
    costOf = function (P, o) {
        const c = co.apply(this, arguments);
        if (!G || !c || !Rx(o).blcAffinityTokens || o._free || !(c.generic > 0)) return c;
        const n = P.bf.filter(x => x.token).length;
        return n ? { ...c, generic: Math.max(0, c.generic - n) } : c;
    };
    // the optional additional cost {2} Zinnia gives to creature spells (offspring): charged with the rest of the cost, and its copy token when it enters
    const tc = totalCost;
    totalCost = function (P, o) { const c = tc.apply(this, arguments); if (o && o.blcOffspring && c) c.generic = (c.generic || 0) + 2; return c; };
    // Illusionist's Gambit: cast only in the declare blockers step of an opponent's turn
    const ccn = canCastNow;
    canCastNow = function (P, o) {
        if (G && P && o && Rx(o).blcGambit && !(G.active !== P.i && ['declareBlocks', 'afterBlocks'].includes(G.phase) && G.attackers.length)) return false;
        return ccn.apply(this, arguments);
    };
    const fa = forcedAttack;
    forcedAttack = function (o) { return fa.apply(this, arguments) || !!(G && G.blcGambit && G.blcGambit.turn === G.turn && G.extraCombatOn && G.blcGambit.uids.includes(o.uid)); };
    const cb = cmdBarredFrom;
    cmdBarredFrom = function (o, i) { return cb.apply(this, arguments) || !!(G && G.blcGambit && G.blcGambit.turn === G.turn && G.extraCombatOn && G.blcGambit.cantAttack === i && G.blcGambit.uids.includes(o.uid)); };
    const cba = chooseBlocksAll;
    chooseBlocksAll = async function () {
        const r = await cba.apply(this, arguments);
        if (G && G.blcGambit && G.blcGambit.turn === G.turn && G.blcGambit.removed) { G.attackers = []; G.blocks = {}; } // the Gambit took every attacker out of combat while the blocks were being chosen
        return r;
    };
    // the offspring token when a creature that paid Zinnia's offspring enters
    const f = fire;
    fire = function (ev, ctx = {}) {
        const r = f.apply(this, arguments);
        if (G && ev === 'enters' && ctx.o && ctx.o.blcOffspring && ctx.o.blcWasCast && !ctx.o.token) { ctx.o.blcOffspring = false; (G.trigQ = G.trigQ || []).push({ P: G.players[ctx.o.owner], o: ctx.o, effects: [{ t: 'offspringCopy' }] }); }
        return r;
    };
    const pm = permMatches;
    permMatches = function (o, flt, P) { if (flt === 'blc:nonCommander') return !o.isCommander; return pm.apply(this, arguments); };
    // Shield Broker: control lasts as long as the creature has a shield counter on it; Pyreswipe-style checks run with every state-based check
    const sbaPrev = sba;
    sba = function () {
        const r = sbaPrev.apply(this, arguments);
        try {
            if (G) for (const x of allPerms()) if (x.blcShield && !((x.ctr && x.ctr.shield) > 0)) { x.blcShield = false; const home = G.players[x.realOwner ?? x.owner]; if (home && !home.out) giveControl(x, home); }
        } catch (e) { /* ignore */ }
        return r;
    };
    const castPrev = castSpell;
    castSpell = async function (P, o) {
        if (!o.blcOffspringFresh) o.blcOffspring = false;
        o.blcOffspringFresh = false;
        if ((P.isAI || AUTOPLAY) && P.hand.includes(o) && Rx(o).kind === 'creature' && !Rx(o).offspring && P.bf.some(a => Rx(a).blcOffspringGrant && !lostAbilities(a)) && permValue(o) >= 3) {
            try { const was = o.blcOffspring; o.blcOffspring = true; const ok = !!planPayment(P, totalCost(P, o), extraCost(P, o) + (costOf(P, o).x ? (o.xVal || 0) * xMult(o) : 0), null, payOpts(o)); if (!ok) o.blcOffspring = was; } catch (er) { o.blcOffspring = false; }
        }
        return castPrev.apply(this, arguments);
    };
    // Hazel of the Rootbloom: one mana of any color for each untapped token she taps, 2 life once
    const mo = manaOf;
    manaOf = function (o) {
        const m = mo.apply(this, arguments);
        if (m || !G || !o || !o.card || !onBf(o.uid) || !Rx(o).blcHazel || lostAbilities(o)) return m;
        const P = ctrl(o);
        return P && P.life > 2 && P.bf.some(x => x !== o && x.token && !x.tapped) ? { colors: ['W', 'U', 'B', 'R', 'G'], n: 1, blcHazel: true } : m;
    };
    const ts = tapSource;
    tapSource = function (P, s) {
        if (s && !s.pool && !s.channel && s.card && Rx(s).blcHazel) {
            const k = s._hzK || 1;
            const toks = (s._hzToks && s._hzToks.length === k ? s._hzToks : blcPickTokens(P, s, k, [])).filter(x => !x.tapped);
            toks.forEach(x => { x.tapped = true; fire('tapped', { o: x }); });
            P.life -= 2;
            log(`${P.name} ${you(P) ? 'pay' : 'pays'} 2 life and ${you(P) ? 'tap' : 'taps'} ${toks.length} token${toks.length === 1 ? '' : 's'} (${s.card.name}).`);
            s._hzK = 0; s._hzToks = null;
        }
        return ts.apply(this, arguments);
    };
    // when the plan can't be paid, try Hazel making X mana (any combination of colors) instead of one
    const pp = planPayment;
    planPayment = function (P, cost, extra = 0, exclude = null, opts = {}) {
        const r = pp.apply(this, arguments);
        if (r || !P || opts.poolOnly || opts.blcHz) return r;
        const hzs = P.bf.filter(o => Rx(o).blcHazel && o !== exclude && !o.tapped && !lostAbilities(o) && P.life > 2 && !(isCreature(o) && o.sick && !has(o, 'haste')));
        for (const hz of hzs) {
            const toks = P.bf.filter(x => x !== hz && x.token && !x.tapped);
            for (let k = 2; k <= toks.length; k++) {
                const virt = Array(k).fill(['W', 'U', 'B', 'R', 'G']);
                const plan = pp.call(this, P, cost, extra, hz, { ...opts, virt: [...(opts.virt || []), ...virt], blcHz: true });
                if (!plan) continue;
                const real = plan.filter(x => !x.virtual && !(x.pool && x.virtual));
                const chosen = blcPickTokens(P, hz, k, real);
                if (chosen.length < k) continue;
                hz._hzK = k; hz._hzToks = chosen;
                return real.concat([hz]);
            }
        }
        return r;
    };
    // a person taps Hazel for X mana: how many, which colors, which tokens
    const tfm = tapForMana;
    tapForMana = async function (uid, color) {
        const o = onBf(uid), P = me();
        if (!o || !Rx(o).blcHazel || o.owner !== seatNow() || o.tapped) return tfm.apply(this, arguments);
        closeSheet();
        const toks = P.bf.filter(x => x !== o && x.token && !x.tapped);
        if (!toks.length || P.life <= 2) { toast(`${o.card.name} needs an untapped token and more than 2 life.`); return; }
        const pay = G.mode && G.mode.type === 'pay' ? G.mode : null;
        const need = pay ? stillNeeded(P, pay.cost, pay.extra, pay.opts) : null;
        const def = need ? Math.max(1, Math.min(toks.length, Object.values(need).reduce((a, v) => a + (v || 0), 0))) : 1;
        const x = await askNumber(P, `${o.card.name}: tap how many untapped tokens? (You pay 2 life and add that much mana in any combination of colors.)`, 1, toks.length, def, { card: o.card, ok: 'Tap' });
        if (!x || x < 1) return;
        const cols = [];
        for (let k = 0; k < x; k++) { const w = await pickWord(P, `${o.card.name}: color for mana ${k + 1} of ${x}`, ['{W}', '{U}', '{B}', '{R}', '{G}']); cols.push(String(w || '{G}').replace(/[{}]/g, '')); }
        const tapped = [];
        for (let k = 0; k < x; k++) { const left = toks.filter(t => !tapped.includes(t)); const t = left.length > 1 ? await pickCard(P, left, `${o.card.name}: tap an untapped token (${k + 1} of ${x})`, { required: true }) : left[0]; tapped.push(t || left[0]); }
        tapped.forEach(t => { t.tapped = true; fire('tapped', { o: t }); });
        o.tapped = true; fire('tapped', { o });
        P.life -= 2;
        P.pool = (P.pool || []).concat(cols);
        if (pay) pay.taps.push({ o, pool: cols, life: 2, untap: tapped, fee: [] });
        log(`${P.name} ${you(P) ? 'tap' : 'taps'} ${o.card.name} and ${x} token${x === 1 ? '' : 's'}, pay 2 life, and add ${cols.map(c => `{${c}}`).join('')}.`);
        const done = pay && poolCovers(P, pay.cost, pay.extra, pay.opts);
        if (done) { pay.done(true); return; }
        renderGame();
    };
})();
function blcPickTokens(P, hz, k, planned) {
    return P.bf.filter(x => x !== hz && x.token && !x.tapped && !planned.includes(x)).sort((a, b) => ((a.card.type.includes('Treasure') ? 1 : 0) - (b.card.type.includes('Treasure') ? 1 : 0)) || permValue(a) - permValue(b)).slice(0, k);
}

Object.assign(AI_PRE, {
    blc_shieldBroker(P, src, e) { return null; }
});
Object.assign(CMD_SCORE, { blc_ravine: P => (P.bf.some(x => Rx(x).blcRavineAttackOk) ? 0 : 3), blc_gambit: () => 0, blc_sunbird: () => 0, blc_hideaway3: () => 0, blc_ursinePlay: () => 0, blc_truceDraw: () => 0, blc_hazelCopy: () => 5, blc_junkTap: () => 4, blc_shieldBroker: () => 7 });
Object.assign(CMD, {
    // Hideaway 3: look at the top three cards, exile one face down, the rest on the bottom in a random order
    async blc_hideaway3(P, e, t, src) {
        const top = P.library.splice(-Math.min(3, P.library.length)).reverse(); if (!top.length) return;
        log(`${P.name} ${you(P) ? 'look' : 'looks'} at the top ${top.length} cards${you(P) ? `: ${top.map(x => x.card.name).join(', ')}` : ''}.`);
        const pick = P.isAI || AUTOPLAY ? top.slice().sort((a, b) => aiKeepValue(P, b) - aiKeepValue(P, a))[0] : (await pickCard(P, top, `${src.card.name}: exile a card face down (hideaway 3)`, { required: true })) || top[0];
        pull(top, pick); pick.faceDown = true; pick.blcHiddenBy = blcHiddenKey(src); P.exile.push(pick);
        log(`${src.card.name} exiles a card face down.`);
        shuffle(top).forEach(c => P.library.unshift(c));
    },
    async blc_ursinePlay(P, e, t, src) {
        const list = blcHiddenWith(src); if (!list.length) return;
        const landOk = G.active === P.i && P.landsPlayed < landLimit(P);
        const pool = list.filter(c => Rx(c).kind !== 'land' ? Rx(c).support !== 'none' : landOk);
        if (!pool.length) return;
        let c;
        if (P.isAI || AUTOPLAY) c = pool.slice().sort((a, b) => permValue(b) - permValue(a) || (b.card.cmc || 0) - (a.card.cmc || 0))[0];
        else c = await pickCard(P, pool, `${src.card.name}: play one of the cards exiled with it without paying its mana cost? (skip for none)`, { optional: true });
        if (!c) return;
        c.faceDown = false; c.blcHiddenBy = null;
        if (Rx(c).kind === 'land') { pull(P.exile, c); c.playUntil = G.turn; P.exile.push(c); await playLand(P, c); return; }
        const ok = await castFreeAuto(P, c);
        if (!ok && P.exile.includes(c)) { c.faceDown = true; c.blcHiddenBy = blcHiddenKey(src); }
    },
    async blc_sunbird(P, e, t, src) {
        const sp = G.ctxRaw && G.ctxRaw.o; if (!sp) return;
        const x = (sp.card.cmc || 0) + (sp.xVal || 0) * (((sp.card.cost || '').match(/\{X\}/g) || []).length);
        if (x <= 0) return;
        const top = P.library.splice(-Math.min(x, P.library.length)).reverse();
        if (!top.length) return;
        log(`${P.name} ${you(P) ? 'reveal' : 'reveals'} ${top.map(c => c.card.name).join(', ')} (${src.card.name}).`);
        const pool = top.filter(c => Rx(c).kind !== 'land' && Rx(c).support !== 'none' && (c.card.cmc || 0) <= x);
        let pick = null;
        if (pool.length) {
            if (P.isAI || AUTOPLAY) pick = pool.slice().sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
            else pick = await pickCard(P, pool, `${src.card.name}: cast a spell with mana value ${x} or less without paying its mana cost? (skip for none)`, { optional: true });
        }
        if (pick) { pull(top, pick); P.exile.push(pick); if (Rx(pick).modes) pick.mode = (await pickModes(P, Rx(pick), Rx(pick).modes, pick)) ?? 0; const ok = await castFreeAuto(P, pick); if (!ok && P.exile.includes(pick)) { pull(P.exile, pick); top.push(pick); } }
        shuffle(top).forEach(c => P.library.unshift(c)); // the rest on the bottom in a random order
    },
    blc_ravine(P, e, t, src) {
        if (!onBf(src.uid)) return;
        src.animated = { turn: G.turn, p: 3, q: 3, kw: [] };
        src.blcRavineBase = src.blcRavineBase || src.card;
        src.card = { ...src.blcRavineBase, colors: ['R', 'G'], type: `${(src.blcRavineBase.type || 'Land').split(' —')[0]} Creature — Elemental` };
        src.blcRavine = G.turn;
        log(`${src.card.name} becomes a 3/3 red and green Elemental creature until end of turn. It's still a land.`);
    },
    async blc_shieldBroker(P, e, t, src) {
        const x = t && t.o; if (!x || !onBf(x.uid) || !isCreature(x) || x.isCommander || x.owner === P.i) return;
        addNamedCounter(x, 'shield', 1);
        x.blcShield = true;
        giveControl(x, P);
    },
    async blc_junkTap(P, e, t, src) {
        const x = t && t.o; if (!x || !onBf(x.uid)) return;
        x.tapped = true; fire('tapped', { o: x }); x.skipUntap = true;
        log(`${x.card.name} is tapped and won't untap during its controller's next untap step.`);
    },
    async blc_truceDraw(P, e, t, src) {
        const host = G.players[src.hostPlayer];
        drawCards(P, 1); if (host && !host.out) drawCards(host, 1);
    },
    // Illusionist's Gambit: every attacking creature leaves combat and untaps; an additional combat phase follows in which they must attack, but not the caster
    async blc_gambit(P, e, t, src) {
        const all = (G.blcAllAtk || G.attackers).map(onBf).filter(Boolean);
        const uids = all.map(x => x.uid);
        all.forEach(x => { x.tapped = false; x.atkTo = null; });
        G.attackers = []; G.blocks = {};
        G.blcGambit = { turn: G.turn, uids, cantAttack: P.i, removed: true };
        G.extraCombat = (G.extraCombat || 0) + 1;
        log(`${src.card.name}: ${all.length ? all.map(x => x.card.name).join(', ') : 'no creatures'} ${all.length === 1 ? 'is' : 'are'} removed from combat and untapped. There will be an additional combat phase.`);
    },
    async blc_hazelCopy(P, e, t, src) {
        const x = t && t.o; if (!x || !onBf(x.uid) || !x.token) return;
        const n = /\bSquirrel\b/.test(x.card.type) ? 2 : 1;
        for (let k = 0; k < n; k++) tokenCopyOf(G.players[src.owner], x.card, {});
    }
});
// the offspring question for a person (called from the cast flow, 06-engine.js)
async function blcOffspringAsk(P, o) {
    o.blcOffspring = false; o.blcOffspringFresh = true;
    if (!P.bf.some(a => Rx(a).blcOffspringGrant && !lostAbilities(a)) || Rx(o).kind !== 'creature' || Rx(o).offspring) return;
    o.blcOffspring = true;
    const can = !!planPayment(P, totalCost(P, o), extraCost(P, o) + (costOf(P, o).x ? (o.xVal || 0) * xMult(o) : 0), null, payOpts(o));
    o.blcOffspring = false;
    if (!can) return;
    o.blcOffspring = await askYes(P, `Pay offspring {2} for ${o.card.name}? (Zinnia: a 1/1 token copy of it enters too.)`, { card: o.card });
}
// a card's power while it is in the graveyard: a * power is worth 0 there, "*+1" worth 1 (characteristic-defining abilities count what they would count there)
const blcGyPower = c => { const p = String(c.card.power); if (/^-?\d+$/.test(p)) return Number(p); const m = p.match(/^\*?\s*\+\s*(\d+)$|^(\d+)\s*\+\s*\*$/); return m ? Number(m[1] || m[2]) : (p.includes('*') ? 0 : NaN); };
Object.assign(CMD_SCORE, { blc_dawn: P => P.gy.filter(c => /\bCreature\b/.test(c.card.type) && blcGyPower(c) <= 2).length * 2, blc_castOff: P => { const mine = P.bf.filter(x => isCreature(x) && !/\bGiant\b/.test(x.card.type)).length, theirs = foes(P).reduce((a, F) => a + F.bf.filter(x => isCreature(x) && !/\bGiant\b/.test(x.card.type)).length, 0); return theirs >= mine + 2 ? 8 : 0; } });
Object.assign(CMD, {
    blc_dawn(P) {
        const cs = P.gy.filter(c => /\bCreature\b/.test(c.card.type) && blcGyPower(c) <= 2);
        cs.forEach(c => { pull(P.gy, c); P.hand.push(c); });
        log(`${P.name} returns ${cs.length ? cs.map(c => c.card.name).join(', ') : 'no cards'} to ${you(P) ? 'your' : 'their'} hand.`);
    },
    blc_castOff(P, e, t, src) {
        const all = allPerms().filter(x => isCreature(x) && !/\bGiant\b/.test(x.card.type));
        all.forEach(x => { if (onBf(x.uid)) destroy(x, src.card.name); });
        sba();
    }
});
