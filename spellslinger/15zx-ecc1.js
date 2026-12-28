// Spellslinger Duels - engine pieces for Lorwyn Eclipsed Commander: Blight Curse (2026-12-12). Wordings: rules/ecc1.js. CMD ids start with ek_.
// -1/-1 counters ("blight") use putMinus / ecMinusPut from 15zw-eoc0.js.

const ekIsCreatureCard = c => /\bCreature\b/.test(c.card.type);
TRIG_FN.ek_anyMinus = (o, ctx) => !!ctx.o && isCreature(ctx.o);
TRIG_FN.ek_myMinus = (o, ctx) => !!ctx.o && isCreature(ctx.o) && !!ctx.P && ctx.P.i === o.owner;
TRIG_FN.ek_diesWithMinus = (o, ctx) => !!ctx.o && isCreature(ctx.o) && ctx.o.counters < 0;
TRIG_FN.ek_selfDiesMinus = (o, ctx) => { if (ctx.o !== o || !(o.counters < 0)) return false; o.ekLki = -o.counters; o.ekLkiOwner = o.realOwner ?? o.owner; return true; };
TRIG_FN.ek_oppDiesCtr = (o, ctx) => !!ctx.o && isCreature(ctx.o) && ctx.o.owner !== o.owner && ecHasCtr(ctx.o);
TRIG_FN.ek_myDiesCtr = (o, ctx) => { if (!ctx.o || !isCreature(ctx.o) || ctx.o.owner !== o.owner || !ecHasCtr(ctx.o)) return false; o.ekN = ecTotalCtr(ctx.o); o.ekDying = ctx.o; return true; };
TRIG_FN.ek_oppDiesMinus = (o, ctx) => !!ctx.o && isCreature(ctx.o) && ctx.o.owner !== o.owner && ctx.o.counters < 0;
TRIG_FN.ek_putCounterThisTurn = (o, ctx) => G.players[o.owner].ecPutTurn === G.turn;
const ecAllWither = () => !!G && allPerms().some(a => Rx(a).ekAllWither && !lostAbilities(a));

(function () {
    // enters with -1/-1 counters (not "put": no minusCounters event)
    const f = fire;
    fire = function (ev, ctx = {}) {
        if (G && ev === 'enters' && ctx.o && ctx.o.card && ctx.o.uid !== undefined) { const R = Rx(ctx.o); if (R.ekEntersMinus && isCreature(ctx.o) && !lostAbilities(ctx.o)) { ctx.o.counters -= R.ekEntersMinus; log(`${ctx.o.card.name} enters with ${R.ekEntersMinus} -1/-1 counter${R.ekEntersMinus === 1 ? '' : 's'}.`); } }
        return f.apply(this, arguments);
    };
    // damage can't be prevented (Everlasting Torment)
    const dm = damage;
    damage = function (target, n, src) {
        if (G && G.players && allPerms().some(a => Rx(a).ekNoPrevent && !lostAbilities(a))) { const old = G.noPrevent; G.noPrevent = G.turn; try { return dm.apply(this, arguments); } finally { G.noPrevent = old; } }
        return dm.apply(this, arguments);
    };
    // Kulrath Knight: creatures your opponents control with counters on them can't attack or block
    const kulrath = o => !!G && !!o && !!o.card && ecHasCtr(o) && allPerms().some(a => Rx(a).ekKulrath && a.owner !== o.owner && !lostAbilities(a));
    const cb = canBlock; canBlock = function (blk, atk) { if (kulrath(blk)) return false; return cb.apply(this, arguments); };
    const cc = cmdCantAttack; cmdCantAttack = function (o) { if (kulrath(o)) return true; return cc.apply(this, arguments); };
    const cn = canCastNow;
    canCastNow = function (P, o) { if (G && o && o.card && Rx(o).ekIncremental && allPerms().filter(x => isCreature(x) && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i)).length < 3) return false; return cn.apply(this, arguments); };
    // targets "with a -1/-1 counter on it"
    const vt = validTargets;
    validTargets = function (P, e, src) { const r = vt.apply(this, arguments); return e && e.ekOnlyMinus ? r.filter(x => x.o && x.o.counters < 0) : r; };
    // Ward - Blight 2 (the ward cost is paid automatically, like every other ward cost: the creature with the fewest worth is chosen)
    const wc = wardCheck;
    wardCheck = function (P, target, name) {
        const ok = wc.apply(this, arguments);
        if (!ok || !target || !target.o || target.o.owner === P.i || lostAbilities(target.o)) return ok;
        const n = Rx(target.o).ekWardBlight; if (!n) return ok;
        const pool = P.bf.filter(isCreature).filter(x => !cmdNoMinus(x));
        if (!pool.length) { log(`${name} is countered by ward - ${P.name} has no creature to blight ${n}.`); return false; }
        const weak = pool.slice().sort((a, b) => creatureValue(a) - creatureValue(b))[0];
        if (P.isAI && creatureValue(weak) > 6 + 2 * n && !target.o.token) { log(`${name} is countered by ward - ${P.name} won't blight ${n}.`); return false; }
        putMinus(weak, n, P); log(`${P.name} ${you(P) ? 'blight' : 'blights'} ${n} for ward on ${target.o.card.name} (${weak.card.name} gets ${n} -1/-1 counters).`); sba(); return true;
    };
    // Tree of Perdition: the toughness is whatever was exchanged
    const bp = basePT;
    basePT = function (o, which) { if (o && o.ekToughSet !== undefined && which !== 'p' && onBf(o.uid)) return o.ekToughSet; return bp.apply(this, arguments); };
    // Burning Curiosity: you may blight 1 as an additional cost
    const pa = payAddCost;
    payAddCost = async function (P, o) {
        if (Rx(o).ekBlightOpt) {
            const pool = P.bf.filter(isCreature).filter(x => !cmdNoMinus(x));
            if (pool.length) {
                const yes = (P.isAI || AUTOPLAY) ? pool.some(x => tou(x) >= 2 && creatureValue(x) <= 9) : await askYes(P, `${o.card.name}: blight 1 as an additional cost? (a -1/-1 counter on a creature you control)`, { card: o.card, yes: 'Blight 1', no: 'No' });
                if (yes) { await jvBlight(P, 1, o); o.ekBlighted = true; }
            }
        }
        return pa.apply(this, arguments);
    };
    // Oft-Nabbed Goat: only your opponents may activate it, and only your opponents can see the button
    const ca = canActivate;
    canActivate = function (P, o, a) { if (a && a.oppOnly && ctrl(o).i === P.i) return false; return ca.apply(this, arguments); };
    const ab = abilityButtonsHTML;
    abilityButtonsHTML = function (P, o) { let out = ab.apply(this, arguments); if (o && G && !P.bf.includes(o) && onBf(o.uid) && o.owner !== P.i) actsOf(o).forEach((a, i) => { if (!a.oppOnly) return; const ok = canActivate(P, o, a); out += `<button class="btn${ok ? ' primary' : ''}" ${ok ? '' : 'disabled'} onclick="humanActivate(${o.uid}, ${i})" title="${esc(a.text)}">⚡ ${esc(a.text.replace(/~/g, 'this').slice(0, 60))}${a.text.length > 60 ? '…' : ''}</button>`; }); return out; };
    const aiu = aiUseAbilities;
    aiUseAbilities = async function (P) {
        const r = await aiu.apply(this, arguments);
        if (P.isAI && G.active === P.i && MAIN.includes(G.phase) && !(P.aiLevel === 'easy' && false)) for (const o of foes(P).flatMap(F => F.bf)) {
            if (!Rx(o).acts.some(a => a.oppOnly) || o.counters <= -2 || P.life <= 8) continue;
            for (const a of actsOf(o)) if (a.oppOnly && canActivate(P, o, a)) { await activate(P, o, a); break; }
        }
        return r;
    };
})();
// spells that choose cards or targets as they are cast
const ekCreatureCardsInGys = () => G.players.flatMap(X => X.gy.filter(ekIsCreatureCard));
Object.assign(AI_PRE, {
    ek_aberrant(P) { const all = ekCreatureCardsInGys().sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0)); return all.slice(0, 3); },
    ek_puca(P, src) { const N = src.ekN || 0; return P.gy.filter(c => c !== src.ekDying && !/\b(Instant|Sorcery)\b/.test(c.card.type) && (c.card.cmc || 0) <= N).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] || null; },
    ek_ferrafor(P) { return G.players.filter(X => !X.out).sort((a, b) => X_ctr(b) - X_ctr(a))[0]; },
    ek_clique(P) { return foes(P).flatMap(F => gsT(F.gy).filter(ekIsCreatureCard)).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] || null; },
    ek_incremental(P) { const mine = P.bf.filter(isCreature), theirs = foes(P).flatMap(F => F.bf.filter(x => isCreature(x) && !has(x, 'shroud') && !has(x, 'hexproof'))).sort((a, b) => creatureValue(b) - creatureValue(a)); const worst = mine.slice().sort((a, b) => creatureValue(a) - creatureValue(b)); const pick = []; theirs.slice(0, 3).forEach(x => pick.push(x)); while (pick.length < 3) { const x = worst.find(y => !pick.includes(y)) || foes(P).flatMap(F => F.bf.filter(isCreature)).find(y => !pick.includes(y)); if (!x) break; pick.push(x); } return pick; }
});
const X_ctr = X => X.bf.filter(isCreature).reduce((n, x) => n + ecTotalCtr(x), 0);
Object.assign(PRE_CMD, {
    async ek_aberrant(P, src) {
        const all = ekCreatureCardsInGys(); const out = [];
        for (let n = 0; n < 3; n++) { const left = all.filter(x => !out.includes(x)); if (!left.length) break; const pick = await pickCard(P, left, `${src.card.name}: choose creature cards from graveyards (${n + 1} of up to 3; skip to stop)`, n === 0 ? { required: true } : {}); if (!pick) break; out.push(pick); }
        return out;
    },
    async ek_puca(P, src) {
        const N = src.ekN || 0; const pool = P.gy.filter(c => c !== src.ekDying && !/\b(Instant|Sorcery)\b/.test(c.card.type) && (c.card.cmc || 0) <= N);
        return pool.length ? await pickCard(P, pool, `${src.card.name}: you may return another target permanent card with mana value ${N} or less to your hand`, { optional: true }) : null;
    },
    async ek_ferrafor(P, src) { const names = G.players.filter(X => !X.out); const w = await pickWord(P, `${src.card.name}: choose a target player`, names.map(X => X.name)); return names.find(X => X.name === w) || names[0]; },
    async ek_clique(P, src) { const pool = foes(P).flatMap(F => gsT(F.gy).filter(ekIsCreatureCard)); return pool.length ? await pickCard(P, pool, `${src.card.name}: put a creature card from an opponent's graveyard onto the battlefield under your control`, { required: true }) : null; },
    async ek_incremental(P, src) {
        const pool = allPerms().filter(x => isCreature(x) && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i)); const out = [];
        for (const k of [1, 2, 3]) { const left = pool.filter(x => !out.includes(x)); if (!left.length) return out; out.push(await pickCard(P, left, `${src.card.name}: choose the creature that gets ${k} -1/-1 counter${k === 1 ? '' : 's'}`, { required: true }) || left[0]); }
        return out;
    }
});
Object.assign(CMD_SCORE, { ek_ool: () => 0, ek_blight: () => 0, ek_eventide: P => (P.life > 12 ? 5 : 0), ek_aberrant: P => (ekCreatureCardsInGys().length ? 14 : 0), ek_dreadLand: () => 3, ek_goat: () => 4, ek_puca: () => 3, ek_ferrafor: () => 8, ek_tree: P => (foes(P).some(F => F.life < 10) ? 6 : 0), ek_necroskitter: () => 5, ek_vraskaTreasure: () => 6, ek_vraskaPoison: () => 5, ek_minusTarget: () => 5, ek_destroyMinus: () => 7, ek_lilianaUlt: P => P.gy.filter(ekIsCreatureCard).length * 3, ek_carnifex: P => (foes(P).flatMap(F => F.bf.filter(isCreature)).length > P.bf.filter(isCreature).length ? 6 : 0), ek_clique: () => 8, ek_banshee: () => 0, ek_curiosity: () => 7, ek_greed: P => (P.life > 12 ? 7 : 0), ek_incremental: P => 10, ek_tarfire: () => 0 });
Object.assign(CMD, {
    ek_ool(P, e, t, src) { const x = G.ctxRaw && G.ctxRaw.o; if (!x) return; if (x.owner === P.i) drawCards(P, 1); else { const F = G.players[x.owner]; F.life -= 1; log(`${F.name} loses 1 life.`); fire('loseLife', { P: F, n: 1 }); sba(); } },
    async ek_scarecrows(P, e, t, src) { const n = (src.lkiCtr && src.lkiCtr.charge) || 0; for (let k = 0; k < n; k++) { const tk = ffToken(P, 'Scarecrow', 'Token Artifact Creature — Scarecrow', 2, 2, '', []); if (tk) tk.tapped = true; tokenMade(P); } if (n) log(`${P.name} creates ${n} tapped 2/2 Scarecrow artifact creature tokens.`); },
    async ek_blight(P, e, t, src) { await jvBlight(P, e.n || 1, src); sba(); },
    async ek_eventide(P, e, t, src) {
        let n = 0;
        const all = () => allPerms().filter(x => ecHasCtr(x));
        if (P.isAI || AUTOPLAY) {
            let budget = Math.max(0, Math.min(4, P.life - 12));
            const want = all().flatMap(x => ecKindsOf(x).map(k => ({ x, k, c: ecCount(x, k), mine: x.owner === P.i }))).filter(z => z.k === '-1/-1' ? z.mine : !z.mine && z.k !== 'loyalty').sort((a, b) => (b.c - a.c));
            for (const z of want) { while (budget > 0 && ecCount(z.x, z.k) > 0 && (z.k === '-1/-1' ? z.mine : true)) { ecRemoveOne(z.x, z.k); n++; budget--; if (z.k !== '-1/-1' && ecCount(z.x, z.k) === 0) break; } }
        } else {
            for (let k = 0; k < 60; k++) {
                const pool = all(); if (!pool.length) break;
                const x = await pickCard(P, pool, `${src.card.name}: remove a counter (${n} so far; skip to stop)`, {}); if (!x) break;
                const kinds = ecKindsOf(x); const kind = kinds.length > 1 ? (await pickWord(P, `Which kind of counter to remove from ${x.card.name}?`, kinds) || kinds[0]) : kinds[0];
                ecRemoveOne(x, kind); n++;
            }
        }
        if (n > 0) { drawCards(P, n); P.life -= n; log(`${P.name} ${you(P) ? 'draw' : 'draws'} ${n} card${n === 1 ? '' : 's'} and loses ${n} life.`); }
        sba();
    },
    async ek_aberrant(P, e, t, src) {
        const pre = slPre('ek_aberrant'); const list = (pre ? pre.v : AI_PRE.ek_aberrant(P)) || [];
        for (const c of list) { const X = G.players.find(z => gsT(z.gy).includes(c)); if (!X) continue; reanimateFrom(P, X, c); const o = onBf(c.uid); if (o && isCreature(o)) { o.counters -= 1; log(`${o.card.name} enters with an additional -1/-1 counter.`); } }
        sba();
    },
    async ek_dreadLand(P, e, t, src) {
        const pool = P.hand.concat(P.gy).filter(c => /\bLand\b/.test(c.card.type)); if (!pool.length) return;
        const c = (P.isAI || AUTOPLAY) ? pool.sort((a, b) => (P.hand.includes(b) ? 1 : 0) - (P.hand.includes(a) ? 1 : 0))[0] : await pickCard(P, pool, `${src.card.name}: you may put a land card from your hand or graveyard onto the battlefield tapped`, { optional: true });
        if (!c) return;
        if (P.gy.includes(c)) reanimateFrom(P, P, c); else { pull(P.hand, c); resetObj(c); c.enteredTurn = G.turn; P.bf.push(c); fire('enters', { o: c }); if (Rx(c).etb.length) (G.trigQ = G.trigQ || []).push({ P, o: c, effects: Rx(c).etb }); }
        const o = onBf(c.uid); if (o) o.tapped = true; sba();
    },
    ek_goat(P, e, t, src) { if (!onBf(src.uid)) return; giveControl(src, P); putMinus(src, 1, P); sba(); },
    ek_goatDies(P, e, t, src) { const n = src.ekLki || 0; const O = G.players[src.ekLkiOwner ?? src.owner]; if (!n) return; if (O && !O.out) drawCards(O, n); G.players.filter(X => X !== O && !X.out).forEach(X => { X.life -= n; fire('loseLife', { P: X, n }); }); log(`${O ? O.name : 'Its owner'} draws ${n} and each other player loses ${n} life.`); sba(); },
    ek_treasure(P) { const o = makeArtifactToken(P, 'treasure'); if (o) o.tapped = true; log(`${P.name} creates a tapped Treasure token.`); },
    ek_puca(P, e, t, src) {
        if (src.ekPucaTurn === G.turn) return;
        const pre = slPre('ek_puca'); const c = pre ? pre.v : AI_PRE.ek_puca(P, src); if (!c || !P.gy.includes(c)) return;
        src.ekPucaTurn = G.turn; pull(P.gy, c); P.hand.push(c); log(`${c.card.name} returns to ${P.name}'s hand.`);
    },
    ek_ferrafor(P, e, t, src) { const pre = slPre('ek_ferrafor'); const X = pre ? pre.v : AI_PRE.ek_ferrafor(P); if (!X) return; const n = X_ctr(X); if (n > 0) { for (let k = 0; k < n; k++) ffToken(P, 'Saproling', 'Token Creature — Saproling', 1, 1, '', ['G']); tokenMade(P); log(`${P.name} creates ${n} 1/1 green Saproling creature token${n === 1 ? '' : 's'}.`); } },
    ek_tree(P, e, t, src) {
        const F = t && t.p; if (!F || F.out || !onBf(src.uid)) return;
        const mine = tou(src), theirs = F.life; src.ekToughSet = theirs; F.life = mine; log(`${P.name} exchanges ${F.name}'s life total (${theirs}) with ${src.card.name}'s toughness (${mine}).`); sba();
    },
    async ek_necroskitter(P, e, t, src) {
        const c = G.ctxRaw && G.ctxRaw.o; if (!c) return; const X = G.players.find(z => z.gy.includes(c)); if (!X) return;
        if (!(P.isAI || AUTOPLAY) && !(await askYes(P, `${src.card.name}: return ${c.card.name} to the battlefield under your control?`, { card: c.card }))) return;
        reanimateFrom(P, X, c); sba();
    },
    ek_vraskaTreasure(P, e, t, src) {
        const x = t && t.o; if (!x || !onBf(x.uid)) return;
        x.ekOrigCard = x.ekOrigCard || x.card; x.card = { ...x.card, id: `${x.card.id}-treasure${uidSeq++}`, type: 'Artifact — Treasure', text: ART_TOKENS.treasure.text, power: undefined, toughness: undefined, cost: x.card.cost };
        x.counters = 0; log(`${x.ekOrigCard.name} becomes a Treasure artifact and loses all other card types and abilities.`); sba();
    },
    ek_vraskaPoison(P, e, t, src) { const X = t && t.p; if (!X) return; if ((X.poison || 0) < 9) { const d = 9 - (X.poison || 0); X.poison = 9; log(`${X.name} gets ${d} poison counters.`); } },
    ek_minusTarget(P, e, t, src) { const x = t && t.o; if (x && onBf(x.uid)) { putMinus(x, e.n || 1, P); log(`${x.card.name} gets ${e.n || 1} -1/-1 counter${(e.n || 1) === 1 ? '' : 's'}.`); } sba(); },
    ek_destroyMinus(P, e, t, src) { const x = t && t.o; if (x && onBf(x.uid) && x.counters < 0) destroy(x, src.card.name); sba(); },
    ek_lilianaUlt(P, e, t, src) { P.gy.filter(ekIsCreatureCard).forEach(c => { if (P.gy.includes(c)) reanimateFrom(P, P, c); }); sba(); },
    ek_carnifex(P, e, t, src) { allPerms().filter(x => x !== src && isCreature(x)).forEach(x => putMinus(x, 1, P)); log('Each other creature gets a -1/-1 counter.'); sba(); },
    ek_clique(P, e, t, src) {
        const pre = slPre('ek_clique'); const c = pre ? pre.v : AI_PRE.ek_clique(P); if (!c) return; const X = G.players.find(z => gsT(z.gy).includes(c)); if (!X) return;
        reanimateFrom(P, X, c); const o = onBf(c.uid); if (o) { o.tkw.push('haste'); o.exileAtEnd = G.active === P.i ? G.turn : nextTurnOf(P); } sba();
    },
    ek_selfMinus(P, e, t, src) { if (onBf(src.uid)) { putMinus(src, 1, P); sba(); } },
    ek_urchinDies(P, e, t, src) { const n = src.ekLki || 0; const O = G.players[src.ekLkiOwner ?? src.owner]; if (n && O && !O.out) drawCards(O, n); },
    ek_banshee(P) { allPerms().filter(x => isCreature(x) && !(x.card.colors || []).includes('B')).forEach(x => putMinus(x, 1, P)); sba(); },
    ek_channelerEtb(P, e, t, src) { const x = t && t.o; if (x && onBf(x.uid)) putMinus(x, 3, P); sba(); },
    ek_snake(P) { const tk = ffToken(P, 'Snake', 'Token Creature — Snake', 1, 1, 'Deathtouch', ['G']); if (tk) tk.tkw.push('deathtouch'); tokenMade(P); },
    ek_tarfire(P, e, t, src) { foes(G.players[src.owner]).forEach(F => damage(F, 2, src)); sba(); },
    async ek_curiosity(P, e, t, src) {
        const n = src.ekBlighted ? 3 : 2; const until = nextTurnOf(P); const out = [];
        for (let k = 0; k < n; k++) { const c = P.library.pop(); if (!c) break; c.playUntil = until; P.exile.push(c); out.push(c); }
        if (out.length) log(`${P.name} exiles ${out.map(c => c.card.name).join(', ')}; ${you(P) ? 'you' : 'they'} may play ${out.length === 1 ? 'it' : 'them'} until the end of ${you(P) ? 'your' : 'their'} next turn.`);
    },
    async ek_greed(P, e, t, src) {
        for (let k = 0; k < 20; k++) {
            P.life -= 2; fire('loseLife', { P, n: 2 }); log(`${P.name} loses 2 life.`); drawCards(P, 2); sba(); if (P.out || G.over) return;
            const F = (P.isAI || AUTOPLAY) ? (typeof weakestFoe === 'function' ? weakestFoe(P) : foes(P)[0]) : await chooseFoeTarget(P, `${src.card.name}: clash with an opponent`);
            if (!F || F.out) return;
            const win = await ecClash(P, F, src); if (!win) return;
        }
    },
    ek_elves(P, e, t, src) {
        const n = (G.ctxRaw && G.ctxRaw.n) || 1;
        // one trigger for every -1/-1 counter: each may make a token (a person is asked once for the whole batch)
        for (let k = 0; k < n; k++) { const tk = ffToken(P, 'Elf Warrior', 'Token Creature — Elf Warrior', 1, 1, '', ['G']); if (tk) tokenMade(P); }
    },
    async ek_incremental(P, e, t, src) {
        const pre = slPre('ek_incremental'); const list = (pre ? pre.v : AI_PRE.ek_incremental(P)) || [];
        list.forEach((x, i) => { if (x && onBf(x.uid)) putMinus(x, i + 1, P); }); sba();
    }
});
// Clash (701.23): each player reveals the top card of their library and puts it on the top or the bottom; the one with the greater mana value wins
async function ecClash(P, F, src) {
    const both = [P, F].filter(X => X.library.length);
    const mv = {};
    for (const X of [P, F]) {
        const c = X.library[X.library.length - 1]; mv[X.i] = c ? (c.card.cmc || 0) : -1;
        if (!c) continue;
        log(`${X.name} reveals ${c.card.name} (mana value ${c.card.cmc || 0}) for the clash.`);
        const keep = (X.isAI || AUTOPLAY) ? (Rx(c).kind !== 'land' && (c.card.cmc || 0) >= 2) || (X.bf.filter(ecIsLand).length < 4 && Rx(c).kind === 'land') : await askYes(X, `Clash: ${c.card.name} (mana value ${c.card.cmc || 0}). Keep it on top? (Cancel = bottom)`, { card: c.card, yes: 'Keep on top', no: 'Put on the bottom' });
        if (!keep) { X.library.pop(); X.library.unshift(c); log(`${X.name} puts it on the bottom of the library.`); }
    }
    const win = mv[P.i] > mv[F.i]; log(`${P.name} ${win ? 'wins' : 'does not win'} the clash.`); fire('clash', { P, F, win, winner: win ? P : (mv[F.i] > mv[P.i] ? F : null) });
    return win;
}
