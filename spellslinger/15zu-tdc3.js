// Spellslinger Duels - engine pieces for Tarkir Dragonstorm Commander round 3 (2026-12-11): Sultai Arisen. Wordings: rules/tdc3.js. CMD ids start with td_.

const tdFromGyMap = () => (G.tdFromGy = G.tdFromGy || {});
const tdEnteredFromGy = o => !!o && tdFromGyMap()[o.uid] === G.turn;
TRIG_FN.td_creatureFromGy = (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && isCreature(ctx.o) && tdEnteredFromGy(ctx.o);
TRIG_FN.td_permFromGy = (o, ctx) => !!ctx.o && (ctx.o === o || tdEnteredFromGy(ctx.o)) && tdEnteredFromGy(ctx.o) && ctx.o.owner === o.owner || (!!ctx.o && ctx.o === o && tdEnteredFromGy(o));
TRIG_FN.td_castFromGy = (o, ctx) => !!ctx.o && tdFromGyMap()['c' + ctx.o.uid] === G.turn;
TRIG_FN.td_myGyLeave = (o, ctx) => !!ctx.P && ctx.P.i === o.owner;
TRIG_FN.td_myCreatureMilled = (o, ctx) => !!ctx.P && ctx.P.i === o.owner && (ctx.cards || []).some(c => /\bCreature\b/.test(c.card.type));
TRIG_FN.td_selfDiesTrig = (o, ctx) => ctx.o === o;
TRIG_FN.td_otherMineDies = (o, ctx) => !!ctx.o && ctx.o !== o && ctx.o.owner === o.owner && isCreature(ctx.o);
TRIG_FN.td_skimmerLeave = (o, ctx) => { if (!ctx.P || ctx.P.i !== o.owner || G.active !== o.owner) return false; if (o.tdSkimTurn === G.turn) return false; o.tdSkimTurn = G.turn; return true; };
COND_EXTRA.push([/^a card left your graveyard this turn$/, () => P => P.tdGyLeftTurn === G.turn]);

function tdKotisOk(P, o) { return P.gy.includes(o) && Rx(o).kind === 'creature' && P.bf.some(a => Rx(a).tdKotis && !lostAbilities(a)) && P.tdKotisTurn !== G.turn && G.active === P.i && P.gy.filter(x => x !== o).length >= 3; }
async function tdKotisPay(P, o) {
    const pool = P.gy.filter(x => x !== o);
    const picked = P.isAI || AUTOPLAY ? pool.slice().sort((a, b) => (a.card.cmc || 0) - (b.card.cmc || 0)).slice(0, 3) : await chooseSacN(P, pool, 3, `${o.card.name}: exile three other cards from your graveyard`);
    picked.forEach(x => { pull(P.gy, x); P.exile.push(x); }); P.tdKotisTurn = G.turn;
    log(`${P.name} ${you(P) ? 'exile' : 'exiles'} ${picked.map(x => x.card.name).join(', ')} from the graveyard (Kotis).`);
}

(function () {
    const cao = dsAltOk;
    dsAltOk = function (P, o, mode) { if (mode === 'tdKotis') return !!G && !!o && !!o.card && tdKotisOk(P, o); return cao.apply(this, arguments); };
    // entered from a graveyard / cast from a graveyard
    const rf = reanimateFrom;
    reanimateFrom = function (P, X, x) { if (G && x) tdFromGyMap()[x.uid] = G.turn; return rf.apply(this, arguments); };
    const cs = castSpell;
    castSpell = function (P, o) {
        if (G && o && P && P.gy.includes(o)) { tdFromGyMap()[o.uid] = G.turn; tdFromGyMap()['c' + o.uid] = G.turn; }
        return cs.apply(this, arguments);
    };
    // counting cards put into the graveyard from hand or library this turn; a card leaving the graveyard
    const f = fire;
    fire = function (ev, ctx = {}) {
        if (G && ev === 'discarded' && ctx.P) { if (!ctx.P.tdGyIn || ctx.P.tdGyIn.turn !== G.turn) ctx.P.tdGyIn = { turn: G.turn, n: 0 }; ctx.P.tdGyIn.n++; }
        if (G && ev === 'libToGy' && ctx.P) { if (!ctx.P.tdGyIn || ctx.P.tdGyIn.turn !== G.turn) ctx.P.tdGyIn = { turn: G.turn, n: 0 }; ctx.P.tdGyIn.n += (ctx.cards || []).length; }
        if (G && ev === 'gyLeave' && ctx.P) ctx.P.tdGyLeftTurn = G.turn;
        return f.apply(this, arguments);
    };
    // exile instead of graveyard (Diviner of Mist)
    const ms = moveSpellCard;
    moveSpellCard = function (x, zone) { if (x && x.tdExileAfter && zone === 'gy') { zone = 'exile'; x.tdExileAfter = false; } return ms.apply(this, arguments); };
    // Steward of the Harvest: creatures you control have the activated abilities of the land cards exiled with it
    const ao = actsOf;
    actsOf = function (o) {
        const base = ao.apply(this, arguments);
        if (!G || !o || !o.card || !isCreature(o) || !onBf(o.uid)) return base;
        const X = G.players[o.owner]; if (!X) return base;
        const stew = X.bf.filter(a => Rx(a).tdSteward && !lostAbilities(a));
        if (!stew.length) return base;
        const extra = []; stew.forEach(s => (s.tdLands || []).forEach(l => (Rx(l).acts || []).forEach(a => { if (!extra.includes(a)) extra.push(a); })));
        return extra.length ? [...base, ...extra] : base;
    };
    const mo = manaOf;
    manaOf = function (o) {
        const m = mo.apply(this, arguments);
        if (m || !G || !o || !o.card || !isCreature(o) || !onBf(o.uid)) return m;
        const X = G.players[o.owner]; if (!X) return m;
        const stew = X.bf.filter(a => Rx(a).tdSteward && !lostAbilities(a));
        if (!stew.length) return m;
        const ms2 = stew.flatMap(s => (s.tdLands || []).map(l => manaOf(l)).filter(Boolean));
        if (!ms2.length) return m;
        const colors = [...new Set(ms2.flatMap(x => x.colors))];
        return { colors, n: Math.max(...ms2.map(x => x.n || 1)) };
    };
    // the "extra cost" abilities: Floral Evoker (discard a creature card), Jarad (sacrifice a Swamp and a Forest)
    const ca = canActivate;
    canActivate = function (P, o, a) {
        if (a && a.cost && a.cost.tdExtra) {
            if (a.cost.tdExtra.id === 'discardCreature' && !P.hand.some(c => /\bCreature\b/.test(c.card.type))) return false;
            if (a.cost.tdExtra.id === 'swampForest' && !(P.bf.some(x => /\bSwamp\b/.test(x.card.type) || hasType(x, 'Swamp')) && P.bf.some(x => /\bForest\b/.test(x.card.type) || hasType(x, 'Forest')))) return false;
        }
        return ca.apply(this, arguments);
    };
    const ac = activate;
    activate = async function (P, o, a, presetTarget, presetX) {
        if (a && a.cost && a.cost.tdExtra && canActivate(P, o, a)) {
            const id = a.cost.tdExtra.id;
            if (id === 'discardCreature') {
                const pool = P.hand.filter(c => /\bCreature\b/.test(c.card.type));
                const c = P.isAI || AUTOPLAY ? pool.sort((x, y) => aiKeepValue(P, x) - aiKeepValue(P, y))[0] : await pickCard(P, pool, `${o.card.name}: discard a creature card`, { required: true });
                if (!c) return false;
                pull(P.hand, c); const ok = await ac.apply(this, arguments);
                if (!ok) { P.hand.push(c); return false; }
                P.gy.push(c); c.gyTurn = G.turn; c.discardTurn = G.turn; log(`${P.name} discards ${c.card.name}.`); fire('discarded', { P, o: c });
                return ok;
            }
            if (id === 'swampForest') {
                const sw = P.bf.filter(x => /\bSwamp\b/.test(x.card.type) || hasType(x, 'Swamp')), fo = P.bf.filter(x => (/\bForest\b/.test(x.card.type) || hasType(x, 'Forest')) && !sw.includes(x) || (/\bForest\b/.test(x.card.type) && !/\bSwamp\b/.test(x.card.type)));
                const a1 = P.isAI || AUTOPLAY ? sw.sort((x, y) => permValue(x) - permValue(y))[0] : await pickCard(P, sw, `${o.card.name}: sacrifice a Swamp`, { required: true });
                const b1 = P.isAI || AUTOPLAY ? fo.filter(x => x !== a1).sort((x, y) => permValue(x) - permValue(y))[0] : await pickCard(P, fo.filter(x => x !== a1), `${o.card.name}: sacrifice a Forest`, { required: true });
                if (!a1 || !b1) return false;
                [a1, b1].forEach(x => { fire('sacrificed', { o: x }); dieOrLeave(x, 'gy'); });
                log(`${P.name} sacrifices ${a1.card.name} and ${b1.card.name}.`);
            }
        }
        return ac.apply(this, arguments);
    };
})();

Object.assign(AI_PRE, {
    td_afterlife(P) { return G.players.map(X => gsT(X.gy).filter(c => /\bCreature\b/.test(c.card.type)).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] || null); },
    td_floral(P) { return gsT(P.gy).filter(c => /\bLand\b/.test(c.card.type))[0] || null; },
    td_steward(P) { return gsT(P.gy).filter(c => /\bLand\b/.test(c.card.type)).slice(0, 3); },
    td_mutineer(P) { return allPerms().filter(c => isCreature(c) && !hasType(c, 'Salamander') && c.owner !== P.i && !has(c, 'shroud') && !has(c, 'hexproof')).sort((a, b) => creatureValue(b) - creatureValue(a))[0] || null; },
    td_junji(P) { const pool = G.players.flatMap(X => gsT(X.gy).filter(c => /\bCreature\b/.test(c.card.type) && !/\bDragon\b/.test(c.card.type))); const best = pool.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0]; return best && P.life > 4 ? { mode: 1, c: best } : { mode: 0 }; },
    td_meren2(P) { return gsT(P.gy).filter(c => /\bCreature\b/.test(c.card.type)).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] || null; },
    td_teval(P) { const used = P.tdTevalUsed && P.tdTevalUsed.turn === G.turn ? P.tdTevalUsed.set : []; return [2, 1, 0].find(i => !used.includes(i)) ?? null; },
    td_fiend(P, src, e) { return null; }
});
Object.assign(PRE_CMD, {
    async td_afterlife(P, src) { const out = []; for (const X of G.players.filter(z => !z.out)) { const pool = gsT(X.gy).filter(c => /\bCreature\b/.test(c.card.type)); out.push(pool.length ? await pickCard(P, pool, `${src.card.name}: choose up to one target creature card in ${X.name}'s graveyard`, { optional: true }) : null); } return out; },
    async td_floral(P, src) { const pool = gsT(P.gy).filter(c => /\bLand\b/.test(c.card.type)); return pool.length ? await pickCard(P, pool, `${src.card.name}: return target land card from your graveyard`) : null; },
    async td_steward(P, src) { const out = []; for (let k = 0; k < 3; k++) { const pool = gsT(P.gy).filter(c => /\bLand\b/.test(c.card.type) && !out.includes(c)); if (!pool.length) break; const c = await pickCard(P, pool, `${src.card.name}: exile up to three target land cards (${k + 1})`, { optional: true }); if (!c) break; out.push(c); } return out; },
    async td_mutineer(P, src) { const pool = allPerms().filter(c => c !== src && isCreature(c) && !hasType(c, 'Salamander') && !has(c, 'shroud') && !(has(c, 'hexproof') && c.owner !== P.i)); return pool.length ? await pickCard(P, pool, `${src.card.name}: exile up to one target non-Salamander creature`, { optional: true }) : null; },
    async td_junji(P, src) {
        const mode = await pickMode(P, [[], []], src);
        if (mode === 1) { const pool = G.players.flatMap(X => gsT(X.gy).filter(c => /\bCreature\b/.test(c.card.type) && !/\bDragon\b/.test(c.card.type))); const c = pool.length ? await pickCard(P, pool, `${src.card.name}: put target non-Dragon creature card from a graveyard onto the battlefield`, { required: true }) : null; return { mode: 1, c }; }
        return { mode: 0 };
    },
    async td_meren2(P, src) { const pool = gsT(P.gy).filter(c => /\bCreature\b/.test(c.card.type)); return pool.length ? await pickCard(P, pool, `${src.card.name}: choose target creature card in your graveyard`) : null; },
    async td_teval(P, src) {
        const used = P.tdTevalUsed && P.tdTevalUsed.turn === G.turn ? P.tdTevalUsed.set : [];
        const labels = ['Draw a card.', 'Create a Treasure token.', 'Create a 2/2 black Zombie Druid creature token.'];
        const avail = [0, 1, 2].filter(i => !used.includes(i)); if (!avail.length) return null;
        const i = await pickMode(P, labels.map(() => []), src); return avail.includes(i) ? i : avail[0];
    },
    async td_fiend(P, src, e) {
        const X = Math.max(0, Number(e.x ?? src.xVal) || 0); const pool = P.gy.slice();
        if (!X) return [];
        const picked = P.isAI || AUTOPLAY ? pool.slice(0, X) : await chooseSacN(P, pool, Math.min(X, pool.length), `${src.card.name}: exile ${X} cards from your graveyard`);
        picked.forEach(x => { pull(P.gy, x); P.exile.push(x); }); log(`${P.name} exiles ${picked.length} cards from the graveyard (${src.card.name}).`);
        return picked;
    }
});
Object.assign(CMD_SCORE, { td_diviner: () => 0, td_afterlife: () => 12, td_welcome: () => 6, td_floral: () => 2, td_alchemy: () => 5, td_fiend: () => 5, td_jaradDrain: () => 2, td_teval: () => 0, td_meren2: () => 0 });
Object.assign(CMD, {
    td_kotisCounters(P, e, t, src) { if (onBf(src.uid)) putCounters(src, 2, P); },
    async td_diviner(P, e, t, src) {
        doMill(P, 4);
        const pool = P.gy.filter(c => (Rx(c).kind === 'instant' || Rx(c).kind === 'sorcery') && (c.card.cmc || 0) <= 4 && Rx(c).support !== 'none'); if (!pool.length) return;
        const c = P.isAI || AUTOPLAY ? pool.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] : await pickCard(P, pool, `${src.card.name}: you may cast an instant or sorcery from your graveyard without paying its mana cost`, { optional: true });
        if (!c) return;
        c.tdExileAfter = true; tdFromGyMap()[c.uid] = G.turn; tdFromGyMap()['c' + c.uid] = G.turn;
        const ok = await castFreeAuto(P, c); if (!ok) c.tdExileAfter = false;
    },
    td_afterlife(P, e, t, src) {
        const pre = slPre('td_afterlife'); const list = (pre ? pre.v : AI_PRE.td_afterlife(P)) || [];
        list.filter(Boolean).forEach(c => { const X = G.players.find(z => gsT(z.gy).includes(c)); if (!X) return; reanimateFrom(P, X, c); if (onBf(c.uid)) { (c.addedTypes = c.addedTypes || []).push('Zombie'); } });
        sba();
    },
    td_teval(P, e, t, src) {
        const pre = slPre('td_teval'); const i = pre ? pre.v : AI_PRE.td_teval(P); if (i === null || i === undefined) return;
        if (!P.tdTevalUsed || P.tdTevalUsed.turn !== G.turn) P.tdTevalUsed = { turn: G.turn, set: [] };
        if (P.tdTevalUsed.set.includes(i)) return; P.tdTevalUsed.set.push(i);
        if (i === 0) drawCards(P, 1); else if (i === 1) { makeArtifactToken(P, 'treasure'); log(`${P.name} creates a Treasure token.`); } else applyEffect(P, { t: 'token', n: 1, p: 2, q: 2, name: 'black Zombie Druid', kw: [] }, null, src);
    },
    async td_welcome(P, e, t, src) {
        drawCards(P, 2);
        if (P.hand.length) { const c = P.isAI || AUTOPLAY ? P.hand.slice().sort((a, b) => aiKeepValue(P, a) - aiKeepValue(P, b))[0] : await pickCard(P, P.hand, `${src.card.name}: discard a card`, { required: true }); if (c) { pull(P.hand, c); P.gy.push(c); c.gyTurn = G.turn; c.discardTurn = G.turn; log(`${P.name} discards ${c.card.name}.`); fire('discarded', { P, o: c }); } }
        P.life -= 2; log(`${P.name} ${you(P) ? 'lose' : 'loses'} 2 life.`); fire('loseLife', { P, n: 2 });
        const X = P.tdGyIn && P.tdGyIn.turn === G.turn ? P.tdGyIn.n : 0;
        if (X > 0) await applyEffect(P, { t: 'token', n: X, p: 2, q: 2, name: 'black Zombie Druid', kw: [], tapped: true }, null, src);
        sba();
    },
    td_floral(P, e, t, src) { const pre = slPre('td_floral'); const c = pre ? pre.v : AI_PRE.td_floral(P); if (!c || !gsT(P.gy).includes(c)) return; pull(P.gy, c); resetObj(c); c.tapped = true; c.enteredTurn = G.turn; tdFromGyMap()[c.uid] = G.turn; P.bf.push(c); fire('landfall', { o: c }); log(`${c.card.name} returns to the battlefield tapped.`); },
    td_steward(P, e, t, src) { const pre = slPre('td_steward'); const list = ((pre ? pre.v : AI_PRE.td_steward(P)) || []).filter(c => c && gsT(P.gy).includes(c)); src.tdLands = src.tdLands || []; list.forEach(c => { pull(P.gy, c); P.exile.push(c); src.tdLands.push(c); }); if (list.length) log(`${P.name} exiles ${list.map(c => c.card.name).join(', ')} with ${src.card.name}.`); },
    async td_reaver(P, e, t, src) {
        const cs = ((G.ctxRaw && G.ctxRaw.cards) || []).filter(c => /\bCreature\b/.test(c.card.type) && P.gy.includes(c)); if (!cs.length) return;
        const c = P.isAI || AUTOPLAY || cs.length === 1 ? cs.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] : await pickCard(P, cs, `${src.card.name}: put one of them onto the battlefield`, { required: true });
        if (c) reanimateFrom(P, P, c);
    },
    td_mutineer(P, e, t, src) {
        const pre = slPre('td_mutineer'); const x = pre ? pre.v : AI_PRE.td_mutineer(P); if (!x || !onBf(x.uid)) return;
        const F = G.players[x.owner]; leaveBattlefield(x, 'exile'); log(`${x.card.name} is exiled (${src.card.name}).`);
        const card = { id: `token-${uidSeq}`, name: 'Salamander Warrior token', fullName: 'Salamander Warrior token', cost: '', cmc: 0, type: 'Token Creature — Salamander Warrior', text: '', power: '4', toughness: '3', colors: ['U'], ci: ['U'], img: null, imgS: null, legal: {} };
        const tok = makeObj(card, F.i, { token: true }); F.bf.push(tok); G.lastMade = tok; fire('enters', { o: tok }); tokenMade(F); log(`${F.name} creates a 4/3 blue Salamander Warrior token.`);
    },
    async td_junji(P, e, t, src) {
        const pre = slPre('td_junji'); const c = pre ? pre.v : AI_PRE.td_junji(P); if (!c) return;
        if (c.mode === 0) { foes(P).forEach(F => { for (let k = 0; k < 2 && F.hand.length; k++) { const d = F.hand.slice().sort((a, b) => aiKeepValue(F, a) - aiKeepValue(F, b))[0]; pull(F.hand, d); F.gy.push(d); d.gyTurn = G.turn; d.discardTurn = G.turn; log(`${F.name} discards ${d.card.name}.`); fire('discarded', { P: F, o: d }); } F.life -= 2; log(`${F.name} loses 2 life.`); fire('loseLife', { P: F, n: 2 }); }); sba(); }
        else if (c.c) { const X = G.players.find(z => gsT(z.gy).includes(c.c)); if (X) { reanimateFrom(P, X, c.c); P.life -= 2; log(`${P.name} ${you(P) ? 'lose' : 'loses'} 2 life.`); fire('loseLife', { P, n: 2 }); sba(); } }
    },
    td_fiend(P, e, t, src) { const pre = slPre('td_fiend'); const n = pre ? (pre.v || []).length : Math.max(0, Number(e.x) || 0); const x = t && t.o; if (x && onBf(x.uid) && n > 0) { x.tp -= n; x.tq -= n; log(`${x.card.name} gets -${n}/-${n} until end of turn.`); sba(); } },
    td_jaradDrain(P, e, t, src) { const n = Math.max(0, G.lastSacPow || 0); foes(P).forEach(F => { F.life -= n; log(`${F.name} ${you(F) ? 'lose' : 'loses'} ${n} life.`); fire('loseLife', { P: F, n }); }); sba(); },
    td_meren1(P, e, t, src) { P.exp = (P.exp || 0) + 1; log(`${P.name} gets an experience counter (${P.exp}).`); },
    td_meren2(P, e, t, src) { const pre = slPre('td_meren2'); const c = pre ? pre.v : AI_PRE.td_meren2(P); if (!c || !gsT(P.gy).includes(c)) return; if ((c.card.cmc || 0) <= (P.exp || 0)) reanimateFrom(P, P, c); else { pull(P.gy, c); P.hand.push(c); log(`${c.card.name} returns to ${P.name}'s hand.`); } },
    async td_alchemy(P, e, t, src) {
        const top = P.library.splice(-Math.min(4, P.library.length)).reverse(); if (!top.length) return;
        const pick = P.isAI || AUTOPLAY ? top.slice().sort((a, b) => aiKeepValue(P, b) - aiKeepValue(P, a))[0] : await pickCard(P, top, `${src.card.name}: put one of them into your hand`, { required: true });
        top.filter(c => c !== pick).forEach(c => P.gy.push(c)); if (pick) P.hand.push(pick);
        const rest = top.filter(c => c !== pick); if (rest.length) fire('libToGy', { P, cards: rest });
    }
});
Object.assign(CMD_SCORE, { td_necroSelection: () => 14 });
Object.assign(CMD, {
    async td_necroSelection(P, e, t, src) {
        const before = allPerms().filter(c => isCreature(c) && !c.token).map(c => c.card);
        allPerms().filter(c => isCreature(c) && !has(c, 'indestructible')).forEach(c => destroy(c, src.card.name)); sba();
        const pool = []; G.players.forEach(X => X.gy.forEach(c => { if (/\bCreature\b/.test(c.card.type) && (before.includes(c.card) || before.includes(c.front))) pool.push([X, c]); }));
        src.tdExileAfter = true; // "Exile ~"
        if (!pool.length) return;
        const cards = pool.map(x => x[1]);
        const c = P.isAI || AUTOPLAY ? cards.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] : await pickCard(P, cards, `${src.card.name}: return a creature card put into a graveyard this way to the battlefield`, { required: true });
        const X = pool.find(x => x[1] === c)[0];
        reanimateFrom(P, X, c);
        if (onBf(c.uid)) { (c.addedTypes = c.addedTypes || []).push('Zombie'); c.card = { ...c.card, colors: [...new Set([...(c.card.colors || []), 'B'])], ci: [...new Set([...(c.card.ci || c.card.colors || []), 'B'])] }; }
        sba();
    }
});

// The Sibsig Ceremony: a creature you cast is destroyed as it enters and leaves a 2/2 Zombie Druid. Tokens, reanimated and blinked creatures were not cast.
TRIG_FN.td_castCreatureMine = (o, ctx) => !!ctx.o && !!ctx.o.wasCast && ctx.o.owner === o.owner && isCreature(ctx.o);
CMD.td_sibsig = async (P, e, t, src) => {
    const x = G.ctxRaw && G.ctxRaw.o;
    if (x && onBf(x.uid)) destroy(x, src);
    await applyEffect(P, { t: 'token', n: 1, p: 2, q: 2, name: 'black zombie druid', kw: [] }, null, src);
};
