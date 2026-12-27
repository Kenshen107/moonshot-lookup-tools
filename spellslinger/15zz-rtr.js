// Spellslinger Duels - Return to Ravnica cards (2026-12-26). Rules pack: rules/rtr.js. Test: tests/suites/rtr.js.
const rtrHuman = P => !P.isAI && !AUTOPLAY;
const rtrHas = (o, f) => !!o && !!Rx(o)[f] && !lostAbilities(o);
const rtrAny = f => !!G && allPerms().some(a => rtrHas(a, f));
const rtrCanTarget = (P, x) => !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i);
const rtrColors = o => (o.card.colors || []).length;
const rtrIS = c => /\b(Instant|Sorcery)\b/.test(c.card.type);
const rtrPw = o => isPlaneswalker(o);
// pick a card for a person, the first of the (already sorted) list for the computer
const rtrPick = async (P, list, title, required) => !list.length ? null : rtrHuman(P) ? pickCard(P, list, title, { required }) : list[0];
const rtrByValue = l => l.slice().sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0));
const rtrCoin = (P, name) => { const won = flipCoin(P); log(`${name}: ${P.name} ${you(P) ? (won ? 'win' : 'lose') : (won ? 'wins' : 'loses')} the flip.`); return won; };
const rtrChoose = async (id, src, P) => { const got = slPre(id); if (got) return got.v; return rtrHuman(P) ? PRE_CMD[id](P, src, {}) : AI_PRE[id](P, src, {}); };

COUNT_EXTRA.push([/^rtrLost$/, () => o => foes(G.players[o.owner]).concat(G.players.filter(F => F.out && F.i !== o.owner)).reduce((n, F) => n + (F.lostTurn === G.turn ? F.lostN || 0 : 0), 0)]);

// ---- target filters: "dealt damage this turn", "lost life this turn" ----
{
    const pm = permMatches;
    permMatches = function (o, f, P) { if (f === 'rtrDealt') return o.rtrDealtTurn === G.turn; return pm.apply(this, arguments); };
    const vt = validTargets;
    validTargets = function (P, e, src) { const out = vt.apply(this, arguments); return e && e.only === 'rtrLostLife' ? out.filter(t => t.p && t.p.lostTurn === G.turn && (t.p.lostN || 0) > 0) : out; };
    // a creature "dealt damage" when its damage actually changed something (prevented damage doesn't count)
    const dm = damage;
    damage = function (target, n, src) {
        if (!G || n <= 0 || !target) return dm.apply(this, arguments);
        const mark = () => target.life !== undefined ? `${target.life}/${target.poison}` : `${target.dmg}/${target.counters}/${(target.ctr || {}).loyalty}/${(target.ctr || {}).defense}`;
        const before = mark(), r = dm.apply(this, arguments);
        if (src && src.uid !== undefined && mark() !== before) src.rtrDealtTurn = G.turn;
        return r;
    };
}

// ---- Palisade Giant: damage to you and your other permanents goes to it ----
{
    const dm = damage;
    damage = function (target, n, src) {
        if (G && n > 0 && target) {
            const own = target.life !== undefined ? target : (target.uid !== undefined && G.players[target.owner]) || null;
            const giant = own && own.bf.find(x => x !== target && rtrHas(x, 'rtrPalisade') && isCreature(x));
            // each Giant redirects a given damage once, so two of them don't pass it back and forth
            if (giant && !(G.rtrRedirected && G.rtrRedirected.has(giant.uid))) {
                const was = G.rtrRedirected; G.rtrRedirected = new Set([...(was || []), giant.uid, ...(target.uid !== undefined && rtrHas(target, 'rtrPalisade') ? [target.uid] : [])]);
                log(`${n} damage is dealt to ${giant.card.name} instead.`);
                try { return dm.call(this, giant, n, src); } finally { G.rtrRedirected = was; }
            }
        }
        return dm.apply(this, arguments);
    };
}

// ---- "target player or planeswalker" (Hellhole Flailer) ----
{
    const vt = validTargets;
    validTargets = function (P, e, src) { const out = vt.apply(this, arguments); return e && e.rtrPw ? out.concat(allPerms().filter(x => isPlaneswalker(x) && rtrCanTarget(P, x) && !protFrom(x, src)).map(o => ({ o }))) : out; };
}

// ---- Vraska the Unseen +1: a creature that deals combat damage to her is destroyed ----
{
    const dm = damage;
    damage = function (target, n, src) {
        const watch = G && n > 0 && G.inCombatDamage && target && target.rtrVraskaUntil > G.turn && src && src.uid !== undefined && isCreature(src);
        const before = watch ? (target.ctr || {}).loyalty : 0;
        const r = dm.apply(this, arguments);
        if (watch && (target.ctr || {}).loyalty < before) (G.trigQ = G.trigQ || []).push({ P: G.players[target.owner], o: target, effects: [cmd('rtr_vraskaKill', { uid: src.uid })] });
        return r;
    };
}

// ---- hexproof (Oak Street Innkeeper) and defender (Ogre Jailbreaker) ----
{
    const hk = has;
    has = function (o, kw) {
        if (kw === 'hexproof' && G && o && o.uid !== undefined && o.tapped && G.active !== o.owner && G.players[o.owner] && G.players[o.owner].bf.includes(o) && isCreature(o) && G.players[o.owner].bf.some(x => rtrHas(x, 'rtrInnkeeper'))) return true;
        return hk.apply(this, arguments);
    };
    const ld = leaWallAttack;
    leaWallAttack = function (o) { if (rtrHas(o, 'rtrGate') && G.players[o.owner].bf.some(x => hasType(x, 'Gate'))) return true; return ld.apply(this, arguments); };
}

// ---- Civic Saber ----
{
    const sbf = staticBuffs;
    staticBuffs = function (o) {
        const r = sbf.apply(this, arguments);
        if (!G || !o || o.uid === undefined) return r;
        const n = attachmentsOf(o.uid).filter(a => rtrHas(a, 'rtrSaber')).length * rtrColors(o);
        return n ? { ...r, p: r.p + n } : r;
    };
}

// ---- Nivmagus Elemental, Lotleth Troll, Mercurial Chemister, Sphinx of the Chimes: costs ----
const rtrSpellsOf = P => G.stack.filter(it => it.kind === 'spell' && it.P === P && it.o && rtrIS(it.o));
const rtrPairs = P => P.hand.filter(c => !/\bLand\b/.test(c.card.type) && P.hand.some(d => d !== c && d.card.name === c.card.name));
{
    const ca = canActivate;
    canActivate = function (P, o, a) {
        if (a && a.rtrExileSpell && !rtrSpellsOf(P).length) return false;
        if (a && a.rtrDiscardCreature && !P.hand.some(c => /\bCreature\b/.test(c.card.type))) return false;
        if (a && a.rtrDiscardMv && !P.hand.length) return false;
        if (a && a.rtrDiscardPair && !rtrPairs(P).length) return false;
        return ca.apply(this, arguments);
    };
    const rtrDiscard = (P, c) => { pull(P.hand, c); P.gy.push(c); c.discardTurn = G.turn; log(`${P.name} ${you(P) ? 'discard' : 'discards'} ${c.card.name}.`); fire('discarded', { P, o: c }); };
    const ac = activate;
    activate = async function (P, o, a, presetTarget, presetX) {
        if (!a || !(a.rtrExileSpell || a.rtrDiscardCreature || a.rtrDiscardMv || a.rtrDiscardPair) || !canActivate(P, o, a)) return ac.apply(this, arguments);
        // the cost is chosen first (and can be called off), then paid once the ability is really on its way
        let pay = null;
        if (a.rtrExileSpell) {
            const list = rtrSpellsOf(P), c = rtrHuman(P) ? await pickCard(P, list.map(it => it.o), `${o.card.name}: exile which of your spells?`) : list[0].o;
            const it = c && list.find(x => x.o === c); if (!it) return false;
            pay = () => { const i = G.stack.indexOf(it); if (i >= 0) G.stack.splice(i, 1); log(`${it.name} is exiled from the stack.`); if (!it.copy) moveSpellCard(it.o, 'exile'); };
        } else if (a.rtrDiscardPair) {
            const first = rtrHuman(P) ? await pickCard(P, rtrPairs(P), `${o.card.name}: discard the first of two cards with the same name`) : rtrPairs(P)[0];
            if (!first) return false;
            const second = await rtrPick(P, P.hand.filter(d => d !== first && d.card.name === first.card.name), `${o.card.name}: the second ${first.card.name}`, true);
            pay = () => { rtrDiscard(P, first); rtrDiscard(P, second); };
        } else {
            const list = a.rtrDiscardCreature ? P.hand.filter(c => /\bCreature\b/.test(c.card.type)) : P.hand.slice();
            const sorted = list.slice().sort((x, y) => a.rtrDiscardMv ? (y.card.cmc || 0) - (x.card.cmc || 0) : (x.card.cmc || 0) - (y.card.cmc || 0));
            const c = rtrHuman(P) ? await pickCard(P, sorted, `${o.card.name}: discard ${a.rtrDiscardCreature ? 'a creature card' : 'a card'}`) : sorted[0];
            if (!c) return false;
            a.rtrMv = c.card.cmc || 0; pay = () => rtrDiscard(P, c);
        }
        // paid with the other costs (15-rules-conditions.js), before anything can resolve
        a.payExtra = pay;
        if (a.rtrDiscardMv) o.rtrMv = a.rtrMv;
        const ok = await ac.call(this, P, o, a, presetTarget, presetX);
        delete a.payExtra;
        if (a.rtrDiscardMv && ok !== false) { const it = [...G.stack].reverse().find(x => x.o === o && x.kind === 'trigger'); if (it) it.raw = { ...(it.raw || {}), rtrMv: a.rtrMv }; } // two waiting at once each keep their own number
        return ok;
    };
    const os = ownSpellAbilityOptions;
    ownSpellAbilityOptions = function (P, top) {
        if (!P.isAI && top.kind === 'spell' && top.o && rtrIS(top.o) && P.bf.some(o => actsOf(o).some(a => a.rtrExileSpell))) return true;
        return os.apply(this, arguments);
    };
}

// ---- conditions of the triggers ----
Object.assign(TRIG_FN, {
    rtr_fromGy: (o, ctx) => !!ctx.o && ctx.o.sx_castZone === 'gy',
    rtr_damagesMe: (o, ctx) => !!ctx.P && ctx.P.i === o.owner && ctx.n > 0,
    rtr_fewCards: o => G.players[G.active].hand.length <= 1,
    rtr_cityCast: (o, ctx) => !!ctx.o && ctx.P && ctx.P.i === o.owner && rtrCityNames(o).includes(ctx.o.card.name),
    rtr_cityLand: (o, ctx) => !!ctx.o && ctx.P && ctx.P.i === o.owner && rtrCityNames(o).includes(ctx.o.card.name)
});
const rtrCityCards = src => G.players.flatMap(X => X.exile.filter(c => c.rtrCity === src.uid));
function rtrCityNames(src) { return rtrCityCards(src).map(c => c.card.name); }

// ---- targets chosen as cast / as the ability goes on the stack ----
const rtrDeath = (kind) => ({
    pool: () => G.players.flatMap(X => X.gy.filter(c => kind(c.card.type))),
    ai: P => { const l = rtrByValue(G.players.flatMap(X => X.gy.filter(c => kind(c.card.type)))); return l.find(c => c.owner !== P.i) || l[0] || null; }
});
const RTR_SHAMAN = { rtr_shamanLand: rtrDeath(t => /\bLand\b/.test(t)), rtr_shamanSpell: rtrDeath(t => /\b(Instant|Sorcery)\b/.test(t)), rtr_shamanCreature: rtrDeath(t => /\bCreature\b/.test(t)) };
Object.entries(RTR_SHAMAN).forEach(([id, k]) => {
    PRE_CMD[id] = async (P, src) => (await rtrPick(P, gsF(k.pool()), `${src.card.name}: target card in a graveyard`, true)) || false;
    AI_PRE[id] = P => k.ai(P);
});
const rtrSerenityPool = (P, src) => [...allPerms().filter(x => x !== src && isCreature(x) && rtrCanTarget(P, x) && !protFrom(x, src)), ...G.players.flatMap(X => gsT(X.gy).filter(c => /\bCreature\b/.test(c.card.type)))];
AI_PRE.rtr_serenity = (P, src) => [
    ...allPerms().filter(x => x !== src && x.owner !== P.i && isCreature(x) && rtrCanTarget(P, x) && !protFrom(x, src)).sort((a, b) => creatureValue(b) - creatureValue(a)),
    ...rtrByValue(gsT(P.gy).filter(c => /\bCreature\b/.test(c.card.type)))
].slice(0, 3);
PRE_CMD.rtr_serenity = async (P, src) => {
    const out = [];
    while (out.length < 3) { const c = await pickCard(P, rtrSerenityPool(P, src).filter(x => !out.includes(x)), `${src.card.name}: target creature ${out.length + 1} of up to 3 (None to stop)`); if (!c) break; out.push(c); }
    return out;
};
const rtrSpherePool = (P, src) => allPerms().filter(x => !/\bLand\b/.test(x.card.type) && x.card.name !== src.card.name && rtrCanTarget(P, x) && !protFrom(x, src));
AI_PRE.rtr_sphere = (P, src) => rtrSpherePool(P, src).filter(x => x.owner !== P.i).sort((a, b) => permValue(b) - permValue(a))[0] || null;
PRE_CMD.rtr_sphere = async (P, src) => pickCard(P, rtrSpherePool(P, src), `${src.card.name}: target nonland permanent (None if there is nothing to target)`);
const rtrCurrencyPool = (P, src) => allPerms().filter(x => x.owner !== P.i && (x.realOwner ?? x.owner) !== P.i && rtrCanTarget(P, x) && !protFrom(x, src));
AI_PRE.rtr_currency = (P, src) => rtrCurrencyPool(P, src).filter(x => !/\bLand\b/.test(x.card.type) && permValue(x) > permValue(src)).sort((a, b) => permValue(b) - permValue(a))[0] || null;
PRE_CMD.rtr_currency = async (P, src) => pickCard(P, rtrCurrencyPool(P, src), `${src.card.name}: target permanent to exchange for (None if there is nothing to target)`);
const rtrRocPool = (P, src) => { const D = atkDef(src); return D ? D.bf.filter(x => isCreature(x) && tou(x) <= 2 && rtrCanTarget(P, x) && !protFrom(x, src)) : []; };
AI_PRE.rtr_roc = (P, src) => rtrRocPool(P, src).sort((a, b) => creatureValue(b) - creatureValue(a))[0] || null;
PRE_CMD.rtr_roc = async (P, src) => pickCard(P, rtrRocPool(P, src), `${src.card.name}: target creature with toughness 2 or less (None to skip)`);
const rtrAuraLands = () => allPerms().filter(x => /\bLand\b/.test(x.card.type));
AI_PRE.rtr_sweeper = P => rtrAuraLands().filter(x => rtrCanTarget(P, x)).sort((a, b) => rtrAurasOn(b, P) - rtrAurasOn(a, P))[0] || null;
const rtrAurasOn = (l, P) => attachmentsOf(l.uid).filter(a => /\bAura\b/.test(a.card.type)).reduce((n, a) => n + (a.owner === P.i ? -1 : 1), 0);
PRE_CMD.rtr_sweeper = async (P, src) => pickCard(P, rtrAuraLands().filter(x => rtrCanTarget(P, x)), `${src.card.name}: target land`, { required: true });

Object.assign(CMD, {
    async rtr_serenity(P, e, t, src) {
        const list = (await rtrChoose('rtr_serenity', src, P)) || [];
        const live = list.filter(x => onBf(x.uid) ? isCreature(x) : G.players.some(X => gsT(X.gy).includes(x)));
        if (!live.length) return;
        if (rtrHuman(P) && !(await askYes(P, `${src.card.name}: exile ${live.map(x => x.card.name).join(', ')}?`, { card: src.card, yes: 'Exile them', no: 'No' }))) return;
        live.forEach(x => {
            const X = G.players.find(y => gsT(y.gy).includes(x));
            if (X) { pull(X.gy, x); X.exile.push(x); } else leaveBattlefield(x, 'exile');
            x.rtrSerenity = src.uid;
            log(`${x.card.name} is exiled (${src.card.name}).`);
        });
    },
    rtr_serenityBack(P, e, t, src) {
        G.players.forEach(X => X.exile.filter(x => x.rtrSerenity === src.uid).forEach(x => { pull(X.exile, x); delete x.rtrSerenity; const O = G.players[x.owner]; O.hand.push(x); log(`${x.card.name} returns to ${you(O) ? 'your' : O.name + "'s"} hand.`); }));
    },
    rtr_zealot(P, e, t, src) { const F = G.ctxRaw && G.ctxRaw.P; if (F && !F.out) damage(F, 3, src); },
    async rtr_strike(P, e, t, src) {
        const x = t && t.o; if (!x || !onBf(x.uid)) return;
        const F = ctrl(x);
        destroy(x, `is destroyed (${src.card.name})`);
        if (!F.hand.length) return;
        const c = rtrHuman(F) ? await pickCard(F, F.hand, `${src.card.name}: discard a card`, { required: true }) : F.hand.slice().sort((a, b) => aiKeepValue(F, a) - aiKeepValue(F, b))[0];
        pull(F.hand, c); F.gy.push(c); c.discardTurn = G.turn; log(`${F.name} ${you(F) ? 'discard' : 'discards'} ${c.card.name}.`); fire('discarded', { P: F, o: c });
    },
    rtr_filibuster(P, e, t, src) {
        if (!onBf(src.uid)) return;
        addNamedCounter(src, 'filibuster', 1);
        if ((src.ctr.filibuster || 0) >= 5) { log(`${P.name} ${you(P) ? 'win' : 'wins'} the game with ${src.card.name}.`); foes(P).forEach(F => { if (!F.out) eliminate(F, `${P.name} won with ${src.card.name}`); }); }
    },
    rtr_unfilibuster(P, e, t, src) { if (onBf(src.uid) && (src.ctr.filibuster || 0) > 0) { src.ctr.filibuster--; log(`${src.card.name} loses a filibuster counter.`); } },
    rtr_trick(P, e, t, src) { const x = t && t.o; if (!x || !onBf(x.uid)) return; x.tp -= 2; x.mustAttackTurn = G.turn; log(`${x.card.name} gets -2/-0 and attacks this turn if able.`); },
    rtr_trickAll(P) { foes(P).flatMap(F => F.bf.filter(isCreature)).forEach(x => { x.tp -= 2; x.mustAttackTurn = G.turn; }); log('Each creature you don\'t control gets -2/-0 and attacks this turn if able.'); },
    async rtr_currency(P, e, t, src) {
        const x = await rtrChoose('rtr_currency', src, P);
        if (!x || !onBf(x.uid) || !onBf(src.uid) || src.owner !== P.i || x.owner === P.i) return;
        if (rtrHuman(P) && !(await askYes(P, `${src.card.name}: exchange it for ${x.card.name}?`, { card: src.card, yes: 'Exchange', no: 'No' }))) return;
        const F = G.players[x.owner];
        giveControl(src, F); giveControl(x, P);
    },
    async rtr_counterflux(P, e, t, src) { if (t && t.item) await applyEffect(P, { t: 'counter', target: 'spell' }, t, src); },
    async rtr_counterfluxAll(P, e, t, src) { for (const it of G.stack.filter(x => x.kind === 'spell' && x.P !== P)) await applyEffect(P, { t: 'counter', target: 'spell' }, { item: it }, src); },
    rtr_revenant(P, e, t, src) { const X = G.players[src.owner]; if (!X.gy.includes(src)) return; pull(X.gy, src); X.library.push(src); log(`${src.card.name} is put on top of its owner's library.`); },
    async rtr_shamanLand(P, e, t, src) {
        if (!rtrExileGy(await rtrChoose('rtr_shamanLand', src, P), src)) return;
        const names = ['White', 'Blue', 'Black', 'Red', 'Green'], cols = ['W', 'U', 'B', 'R', 'G'];
        const i = rtrHuman(P) ? await askMode(P, `${src.card.name}: add one mana of which color?`, names) : Math.max(0, cols.findIndex(c => P.hand.some(h => (h.card.colors || []).includes(c))));
        (P.pool = P.pool || []).push(cols[i < 0 ? 0 : i]);
        log(`${P.name} ${you(P) ? 'add' : 'adds'} {${cols[i < 0 ? 0 : i]}}.`);
    },
    async rtr_shamanSpell(P, e, t, src) { if (rtrExileGy(await rtrChoose('rtr_shamanSpell', src, P), src)) foes(P).forEach(F => { F.life -= 2; fire('loseLife', { P: F, n: 2 }); log(`${F.name} ${you(F) ? 'lose' : 'loses'} 2 life.`); }); },
    async rtr_shamanCreature(P, e, t, src) { if (rtrExileGy(await rtrChoose('rtr_shamanCreature', src, P), src)) gainLifeFor(P, 2); },
    async rtr_demon(P, e, t, src) {
        if (!onBf(src.uid)) return;
        let any = false;
        const n = G.players.length;
        for (let k = 1; k < n; k++) {
            const F = G.players[(src.owner + k) % n];
            const mine = F.out || F.i === src.owner ? [] : F.bf.filter(isCreature);
            if (!mine.length) continue;
            let c = null;
            if (rtrHuman(F)) c = await pickCard(F, mine, `${src.card.name}: sacrifice a creature to tap it? (None to decline)`);
            else { const w = mine.slice().sort((a, b) => creatureValue(a) - creatureValue(b))[0]; if (!src.tapped && creatureValue(w) <= 4 && pow(src) >= F.life / 4) c = w; }
            if (!c) continue;
            fire('sacrificed', { o: c }); log(`${F.name} ${you(F) ? 'sacrifice' : 'sacrifices'} ${c.card.name}.`); dieOrLeave(c, 'gy'); any = true;
        }
        if (any && onBf(src.uid)) { src.tapped = true; putCounters(src, 1, P); }
    },
    async rtr_sphere(P, e, t, src) {
        const x = await rtrChoose('rtr_sphere', src, P);
        if (!x || !onBf(x.uid)) return;
        if (rtrHuman(P) && !(await askYes(P, `${src.card.name}: exile ${x.card.name} and all others with that name?`, { card: src.card, yes: 'Exile', no: 'No' }))) return;
        const name = x.card.name;
        allPerms().filter(y => y.card.name === name && !/\bLand\b/.test(y.card.type) || y === x).forEach(y => { leaveBattlefield(y, 'exile'); y.rtrSphere = src.uid; log(`${y.card.name} is exiled (${src.card.name}).`); });
    },
    rtr_sphereBack(P, e, t, src) {
        G.players.forEach(X => X.exile.filter(x => x.rtrSphere === src.uid).forEach(x => { pull(X.exile, x); delete x.rtrSphere; const O = G.players[x.owner]; resetObj(x); putOntoBattlefield(O, x, false); log(`${x.card.name} returns to the battlefield.`); }));
    },
    rtr_doorkeeper(P, e, t) { const n = P.bf.filter(x => isCreature(x) && has(x, 'defender')).length; const F = t && t.p; if (F && n) doMill(F, n); },
    async rtr_foresight(P, e, t, src) {
        for (const mv of [3, 2, 1]) {
            const list = P.library.filter(c => /\bInstant\b/.test(c.card.type) && (c.card.cmc || 0) === mv);
            const c = rtrHuman(P) ? await pickCard(P, list, `${src.card.name}: an instant with mana value ${mv}`) : list[0];
            if (c) { pull(P.library, c); P.hand.push(c); log(`${P.name} ${you(P) ? 'reveal' : 'reveals'} ${c.card.name} and ${you(P) ? 'put' : 'puts'} it into ${you(P) ? 'your' : 'their'} hand.`); }
        }
        shuffle(P.library);
    },
    async rtr_feud(P, e, t, src) {
        const F = t && t.p; const put = [];
        for (const X of [F, P]) {
            if (!X || X.out) continue;
            const top = X.library.splice(-3).reverse();
            if (!top.length) continue;
            log(`${X.name} ${you(X) ? 'reveal' : 'reveals'} ${top.map(c => c.card.name).join(', ')}.`);
            const cr = rtrByValue(top.filter(c => /\bCreature\b/.test(c.card.type)));
            const c = !cr.length ? null : rtrHuman(X) ? await pickCard(X, cr, `${src.card.name}: put a creature onto the battlefield? (None to decline)`) : cr[0];
            top.filter(y => y !== c).forEach(y => X.gy.push(y));
            if (c) { putOntoBattlefield(X, c, false); put.push(c); }
        }
        if (put.length === 2 && put.every(c => onBf(c.uid) && isCreature(c))) {
            const [a, b] = put; log(`${a.card.name} fights ${b.card.name}.`);
            const pa = pow(a), pb = pow(b); damage(b, pa, a); damage(a, pb, b); p1Fight(a, b);
        }
    },
    rtr_flail(P, e, t, src) { const n = src.lastPow !== undefined && !onBf(src.uid) ? src.lastPow : pow(src); const to = t && (t.p || t.o); if (to && n > 0) damage(to, n, src); },
    rtr_static(P, e, t, src) {
        const x = t && t.o; if (!x || !onBf(x.uid)) return;
        allPerms().filter(y => isCreature(y) && (y === x || y.card.name === x.card.name)).forEach(y => damage(y, 1, src));
    },
    async rtr_jarad(P, e, t, src) {
        const got = [];
        while (got.length < 2) {
            const list = rtrByValue(P.library.filter(c => /\bCreature\b/.test(c.card.type) && !got.includes(c)));
            const c = rtrHuman(P) ? await pickCard(P, list, `${src.card.name}: creature card ${got.length + 1} of up to 2 (None to stop)`) : list[0];
            if (!c) break;
            got.push(c);
        }
        const keep = got.length === 2 && rtrHuman(P) ? await pickCard(P, got, `${src.card.name}: which one goes to your hand?`, { required: true }) : got[0];
        got.forEach(c => { pull(P.library, c); if (c === keep) P.hand.push(c); else P.gy.push(c); log(`${c.card.name} goes to ${c === keep ? 'the hand' : 'the graveyard'}.`); });
        shuffle(P.library);
    },
    rtr_troll(P, e, t, src) { if (onBf(src.uid)) putCounters(src, 1, P); },
    rtr_chemist(P, e, t, src) { const x = t && t.o; const n = (G.ctxRaw && G.ctxRaw.rtrMv !== undefined) ? G.ctxRaw.rtrMv : src.rtrMv || 0; if (x && onBf(x.uid) && n) damage(x, n, src); },
    rtr_nivmagus(P, e, t, src) { if (onBf(src.uid)) putCounters(src, 2, P); },
    rtr_spiral(P, e, t) {
        const n = P.gy.length;
        P.gy.splice(0).forEach(c => P.library.push(c));
        shuffle(P.library);
        log(`${P.name} ${you(P) ? 'shuffle' : 'shuffles'} ${n} card${n === 1 ? '' : 's'} into the library.`);
        if (t && t.p && n) doMill(t.p, n);
    },
    rtr_guildmage(P, e, t) { const F = t && t.p; if (F && F.lostTurn === G.turn) { F.life -= 1; fire('loseLife', { P: F, n: 1 }); log(`${F.name} ${you(F) ? 'lose' : 'loses'} 1 life.`); } },
    rtr_cityExile(P, e, t, src) {
        for (let k = 0; k < 5 && P.library.length; k++) { const c = P.library.pop(); c.rtrCity = src.uid; P.exile.push(c); log(`${c.card.name} is exiled (${src.card.name}).`); }
    },
    rtr_assassin() { const F = G.ctxRaw && G.ctxRaw.P; if (F && !F.out) { log(`${F.name} ${you(F) ? 'lose' : 'loses'} the game.`); eliminate(F, 'An Assassin dealt them combat damage.'); } },
    async rtr_city(P, e, t, src) {
        const played = G.ctxRaw && G.ctxRaw.o; if (!played) return;
        const list = rtrCityCards(src).filter(c => c.card.name === played.card.name);
        const c = !list.length ? null : rtrHuman(P) ? await pickCard(P, list, `${src.card.name}: put one into its owner's hand? (None to decline)`) : list[0];
        if (c) { const X = G.players.find(y => y.exile.includes(c)); pull(X.exile, c); delete c.rtrCity; G.players[c.owner].hand.push(c); log(`${c.card.name} goes to its owner's hand (${src.card.name}).`); }
        if (!rtrCityCards(src).length && onBf(src.uid) && src.owner === P.i) {
            fire('sacrificed', { o: src }); log(`${src.card.name} is sacrificed.`); dieOrLeave(src, 'gy');
            await applyEffect(P, { t: 'extraTurn' }, null, src);
        }
    },
    rtr_affliction(P, e, t, src) { const F = G.players[G.active]; if (F !== P && F.hand.length <= 1) { F.life -= 3; fire('loseLife', { P: F, n: 3 }); log(`${F.name} ${you(F) ? 'lose' : 'loses'} 3 life (${src.card.name}).`); } },
    async rtr_skullRend(P, e, t, src) {
        const hit = foes(P);
        hit.forEach(F => damage(F, 2, src));
        hit.forEach(F => { const out = []; for (let k = 0; k < 2 && F.hand.length; k++) { const c = F.hand[rand(F.hand.length)]; pull(F.hand, c); F.gy.push(c); c.discardTurn = G.turn; fire('discarded', { P: F, o: c }); out.push(c.card.name); } if (out.length) log(`${F.name} ${you(F) ? 'discard' : 'discards'} ${out.join(' and ')} at random.`); });
    },
    async rtr_roc(P, e, t, src) {
        const x = await rtrChoose('rtr_roc', src, P);
        const D = atkDef(src);
        if (!x || !onBf(x.uid) || !D || x.owner !== D.i || tou(x) > 2) return;
        if (rtrHuman(P) && !(await askYes(P, `${src.card.name}: return ${x.card.name} to its owner's hand?`, { card: src.card, yes: 'Return it', no: 'No' }))) return;
        log(`${x.card.name} returns to its owner's hand.`); leaveBattlefield(x, 'hand');
    },
    async rtr_slaughter(P, e, t, src) {
        const F = t && t.p; if (!F) return;
        const zones = () => [...F.gy, ...F.hand, ...F.library];
        const known = [...new Set(zones().filter(c => !/\bLand\b/.test(c.card.type)).map(c => c.card.name))];
        let name;
        if (rtrHuman(P)) name = await askName(P, `${src.card.name}: choose a nonland card name`, { card: src.card });
        else { const zs = zones(), weight = nm => zs.filter(c => c.card.name === nm).length * 20 + (zs.find(c => c.card.name === nm).card.cmc || 0); name = known.sort((a, b) => weight(b) - weight(a))[0]; }
        if (!name) return;
        log(`${P.name} ${you(P) ? 'name' : 'names'} ${name}.`);
        let n = 0;
        ['gy', 'hand', 'library'].forEach(z => F[z].filter(c => c.card.name.toLowerCase() === name.toLowerCase() && !/\bLand\b/.test(c.card.type)).forEach(c => { pull(F[z], c); F.exile.push(c); n++; }));
        shuffle(F.library);
        log(`${n} card${n === 1 ? '' : 's'} named ${name} exiled; ${F.name} ${you(F) ? 'shuffle' : 'shuffles'}.`);
    },
    async rtr_tithe(P, e, t, src) {
        const h = src.attachedTo && onBf(src.attachedTo); if (!h) return;
        const F = ctrl(h), x = h.card.cmc || 0, cost = { ...parseCost(''), generic: x };
        const plan = planPayment(F, cost);
        const pay = plan && (rtrHuman(F) ? await askYes(F, `${src.card.name}: pay {${x}} to keep ${h.card.name}?`, { card: src.card, yes: 'Pay', no: 'Sacrifice it' }) : true);
        if (pay) { plan.forEach(s => tapSource(F, s)); log(`${F.name} ${you(F) ? 'pay' : 'pays'} {${x}} and ${you(F) ? 'keep' : 'keeps'} ${h.card.name}.`); return; }
        fire('sacrificed', { o: h }); log(`${F.name} ${you(F) ? 'sacrifice' : 'sacrifices'} ${h.card.name}.`); dieOrLeave(h, 'gy');
    },
    async rtr_sweeper(P, e, t, src) {
        const l = await rtrChoose('rtr_sweeper', src, P);
        if (!l || !onBf(l.uid)) return;
        attachmentsOf(l.uid).filter(a => /\bAura\b/.test(a.card.type)).slice().forEach(a => destroy(a, `is destroyed (${src.card.name})`));
    },
    async rtr_swindle(P) { if (rtrCoin(P, 'Tavern Swindler')) gainLifeFor(P, 6); },
    rtr_rigHurt(P, e, t, src) { if (!rtrCoin(P, src.card.name) && onBf(src.uid) && src.owner === P.i) { fire('sacrificed', { o: src }); dieOrLeave(src, 'gy'); } },
    rtr_rigBoom(P, e, t, src) { if (!rtrCoin(P, src.card.name)) { allPerms().filter(isCreature).forEach(x => damage(x, 4, src)); G.players.filter(X => !X.out).forEach(X => damage(X, 4, src)); } },
    rtr_vraska1(P, e, t, src) { if (onBf(src.uid)) { src.rtrVraskaUntil = mkUntilNext(P); log(`Until your next turn, creatures that deal combat damage to ${src.card.name} are destroyed.`); } },
    rtr_vraskaKill(P, e) { const x = onBf(e.uid); if (x) destroy(x, 'is destroyed (Vraska the Unseen)'); },
    rtr_spasmAll(P, e, t, src) { const n = src.xVal || 0; if (n) foes(P).flatMap(F => F.bf.filter(x => isCreature(x) && !has(x, 'flying'))).forEach(x => damage(x, n, src)); }
});
function rtrExileGy(c, src) {
    if (!c) return false;
    const X = G.players.find(y => y.gy.includes(c));
    if (!X) { log(`${src.card.name}'s target is gone.`); return false; } // rule 608.2b
    pull(X.gy, c); X.exile.push(c); log(`${c.card.name} is exiled from the graveyard.`); return true;
}
CMD_SCORE.rtr_strike = (P, e, t) => (t && t.o && t.o.owner !== P.i ? 6 + creatureValue(t.o) : 0);
CMD_SCORE.rtr_trick = (P, e, t) => (G.active !== P.i && t && t.o ? 2 : 0);
CMD_SCORE.rtr_counterflux = () => 5;
CMD_SCORE.rtr_slaughter = () => 3;
CMD_SCORE.rtr_spiral = P => (P.gy.length >= 8 ? 4 : 0);
CMD_SCORE.rtr_jarad = () => 7;
CMD_SCORE.rtr_foresight = () => 7;
CMD_SCORE.rtr_skullRend = P => 5 + foes(P).reduce((n, F) => n + Math.min(2, F.hand.length), 0) * 2;

// an ability that targets a card in a graveyard needs one to target
{
    const ca = canActivate;
    canActivate = function (P, o, a) { const k = a && a.effects && a.effects[0] && RTR_SHAMAN[a.effects[0].id]; if (k && !gsF(k.pool()).length) return false; return ca.apply(this, arguments); };
}
// what each ability is worth to the computer (a cost in cards is only paid when it gets something for it)
CMD_SCORE.rtr_troll = () => 0;
CMD_SCORE.rtr_nivmagus = () => 0;
CMD_SCORE.rtr_shamanLand = () => 0; // the mana would empty unused
CMD_SCORE.rtr_shamanSpell = () => 4;
CMD_SCORE.rtr_shamanCreature = P => (P.life <= 12 ? 3 : 1);
CMD_SCORE.rtr_guildmage = () => 3;
CMD_SCORE.rtr_swindle = P => (P.life > 10 ? 2.5 : 0);
CMD_SCORE.rtr_chemist = (P, e, t) => (t && t.o && t.o.owner !== P.i && P.hand.some(c => (c.card.cmc || 0) >= tou(t.o) - t.o.dmg) ? creatureValue(t.o) - 2 : 0);
CMD_SCORE.rtr_static = (P, e, t) => (t && t.o && t.o.owner !== P.i ? allPerms().filter(y => isCreature(y) && (y === t.o || y.card.name === t.o.card.name) && tou(y) - y.dmg <= 1).reduce((n, y) => n + (y.owner === P.i ? -creatureValue(y) : creatureValue(y)), 0) : 0);
CMD_SCORE.rtr_flail = (P, e, t, src) => (t && t.p && t.p !== P && src && pow(src) >= t.p.life ? 100 : 0);
CMD_SCORE.rtr_doorkeeper = () => 2.5;
