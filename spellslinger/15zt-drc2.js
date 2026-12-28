// Spellslinger Duels - engine pieces for Aetherdrift Commander round 2 (2026-12-11): the Eternal Might Zombie deck. Wordings: rules/drc2.js. CMD ids start with dr_.

TRIG_FN.dr_oppAbilityOnce = (o, ctx) => { if (!ctx.P || ctx.P.i === o.owner || ctx.mana || !ctx.o) return false; if (o.drMentorTurn === G.turn) return false; o.drMentorTurn = G.turn; return true; };
TRIG_FN.dr_zombieHitThisTurn = (o, ctx) => G.drZombieHit === G.turn;
TRIG_FN.dr_selfDies = (o, ctx) => ctx.o === o;
TRIG_FN.dr_selfCycled = (o, ctx) => ctx.o === o;
TRIG_FN.dr_myDiscard = (o, ctx) => !!ctx.P && ctx.P.i === o.owner;
const drZombies = P => P.bf.filter(x => hasType(x, 'Zombie'));

(function () {
    // creatures that died under each player's control this turn; combat damage dealt to a player by a Zombie
    const f = fire;
    fire = function (ev, ctx = {}) {
        if (G && ev === 'creatureDies' && ctx.o) { const P = G.players[ctx.o.owner]; if (P) { if (!P.drDied || P.drDied.turn !== G.turn) P.drDied = { turn: G.turn, n: 0 }; P.drDied.n++; } }
        if (G && ev === 'hitPlayer' && ctx.src && hasType(ctx.src, 'Zombie')) G.drZombieHit = G.turn;
        // Lost Monarch of Ifnir: other Zombies you control have afflict 3
        if (G && ev === 'blocked' && ctx.o && hasType(ctx.o, 'Zombie')) {
            const P = G.players[ctx.o.owner];
            if (P && P.bf.some(a => a !== ctx.o && Rx(a).drAfflict && !lostAbilities(a))) {
                const D = atkDef ? atkDef(ctx.o) : opp(P);
                if (D && !D.out) { D.life -= 3; log(`${D.name} ${you(D) ? 'lose' : 'loses'} 3 life (afflict 3, ${ctx.o.card.name}).`); f.call(this, 'loseLife', { P: D, n: 3 }); }
            }
        }
        return f.apply(this, arguments);
    };
    // static grants: On Wings of Gold, Eternal Skylord, Gleaming Overseer, Zombie Master
    const sb = staticBuffs;
    staticBuffs = function (o) {
        const b = sb.apply(this, arguments);
        if (!G || !o || !o.card || !isCreature(o)) return b;
        const X = G.players[o.owner]; if (!X) return b;
        const mine = X.bf.filter(a => !lostAbilities(a));
        const isZ = hasType(o, 'Zombie');
        if ((isZ || o.token) && mine.some(a => Rx(a).drWings)) { b.p += 1; b.q += 1; b.kw.push('flying'); }
        if (isZ && o.token && mine.some(a => Rx(a).drSkylord)) b.kw.push('flying');
        if (isZ && o.token && mine.some(a => Rx(a).drOverseer)) b.kw.push('hexproof', 'menace');
        if (isZ && allPerms().some(a => a !== o && Rx(a).drZombieMaster && !lostAbilities(a))) b.kw.push('swampwalk');
        return b;
    };
    // Zombie Master: other Zombies have "{B}: Regenerate this permanent"
    let regenAct = null;
    const ao = actsOf;
    actsOf = function (o) {
        const base = ao.apply(this, arguments);
        if (!G || !o || !o.card || !hasType(o, 'Zombie') || !onBf(o.uid)) return base;
        if (!allPerms().some(a => a !== o && Rx(a).drZombieMaster && !lostAbilities(a))) return base;
        if (!regenAct) { regenAct = parseActivated('{B}: Draw a card.', { acts: [], trig: [], etb: [], statics: [] }); if (regenAct) { regenAct.effects = [{ t: 'regen' }]; regenAct.text = '{B}: Regenerate this permanent.'; } }
        return regenAct ? [...base, regenAct] : base;
    };
    // Rhet-Tomb Mystic: creature cards in your hand have cycling {1}{U}
    function rhetSync() {
        if (!G || !G.players) return;
        G.players.forEach(P => {
            const on = P.bf.some(x => Rx(x).drRhet && !lostAbilities(x));
            P.hand.forEach(c => {
                const R = Rx(c); if (!R) return;
                if (on && R.kind === 'creature' && !R.cycling) { R.cycling = parseCost('{1}{U}'); R.drCycleGranted = true; }
                else if (!on && R.drCycleGranted) { delete R.cycling; delete R.drCycleGranted; }
            });
        });
    }
    const sba0 = sba; sba = function () { const r = sba0.apply(this, arguments); rhetSync(); return r; };
    // Vizier of Many Faces embalmed: a token that enters as a copy of a creature, but with no mana cost, white and a Zombie
    const ae = applyEffect;
    applyEffect = async function (P, e, t, src) {
        if (e && e.t === 'embalmCopy' && src && Rx(src).clone && Rx(src).clone.drVizier) {
            const { _r, ...c } = src.front || src.card;
            const card = { ...c, colors: ['W'], ci: ['W'], type: /—/.test(c.type) ? `${c.type} Zombie` : `${c.type} — Zombie`, cost: '', cmc: 0 };
            const tok = makeObj({ ...card, id: `token-${uidSeq}`, fullName: `${card.name} (token)` }, P.i, { token: true });
            await enterAsCopy(P, tok, { what: 'creature' });
            tok.card = { ...tok.card, colors: ['W'], ci: ['W'], cost: '', cmc: 0, type: /\bZombie\b/.test(tok.card.type) ? tok.card.type : (/—/.test(tok.card.type) ? `${tok.card.type} Zombie` : `${tok.card.type} — Zombie`) };
            P.bf.push(tok); G.lastMade = tok;
            log(`${P.name} creates an embalmed token copy.`);
            fire('enters', { o: tok });
            if (Rx(tok).etb.length) (G.trigQ = G.trigQ || []).push({ P, o: tok, effects: Rx(tok).etb });
            tokenMade(P);
            return;
        }
        return ae.apply(this, arguments);
    };
})();

const drZombieToken = (P, card, p, q) => { const type = /\bZombie\b/.test(card.type) ? card.type : (/—/.test(card.type) ? `${card.type} Zombie` : `${card.type} — Zombie`); return tokenCopyOf(P, { ...card, type, colors: ['B'], ci: ['B'] }, { p, q }); };

Object.assign(AI_PRE, {
    dr_belcher(P, src) { return onBf(src.uid) ? src : P.bf.filter(isCreature).sort((a, b) => creatureValue(a) - creatureValue(b))[0] || null; },
    dr_rotHulk(P) { const X = foes(P).length; return gsT(P.gy).filter(c => /\bZombie\b/.test(c.card.type) && /\bCreature\b/.test(c.card.type)).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0)).slice(0, X); },
    dr_scarabExile(P) { const pool = G.players.flatMap(X => gsT(X.gy).filter(c => /\bCreature\b/.test(c.card.type))); return pool.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] || null; },
    dr_grotto(P) { return gsT(P.gy).filter(c => /\bZombie\b/.test(c.card.type)).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] || null; }
});
Object.assign(PRE_CMD, {
    async dr_belcher(P, src) { const pool = P.bf.filter(isCreature); return pool.length ? await pickCard(P, pool, `${src.card.name}: put two -1/-1 counters on target creature you control`, { required: true }) : null; },
    async dr_rotHulk(P, src) {
        const X = foes(P).length, out = [];
        for (let k = 0; k < X; k++) { const pool = gsT(P.gy).filter(c => /\bZombie\b/.test(c.card.type) && /\bCreature\b/.test(c.card.type) && !out.includes(c)); if (!pool.length) break; const c = await pickCard(P, pool, `${src.card.name}: choose up to ${X} target Zombie cards (${k + 1})`, { optional: true }); if (!c) break; out.push(c); }
        return out;
    },
    async dr_scarabExile(P, src) { const pool = G.players.flatMap(X => gsT(X.gy).filter(c => /\bCreature\b/.test(c.card.type))); return pool.length ? await pickCard(P, pool, `${src.card.name}: choose target creature card in a graveyard`) : null; },
    async dr_grotto(P, src) { const pool = gsT(P.gy).filter(c => /\bZombie\b/.test(c.card.type)); return pool.length ? await pickCard(P, pool, `${src.card.name}: choose target Zombie card in your graveyard`) : null; }
});
Object.assign(CMD_SCORE, { dr_endgame: () => 7, dr_dread: () => 5, dr_lilianaWipe: () => 20, dr_scarabExile: () => 8, dr_grotto: () => 2, dr_regenTarget: () => 2, dr_priest: () => 0, dr_solidarity: () => 0 });
Object.assign(CMD, {
    dr_priest(P, e, t, src) {
        const A = G.players[G.active]; // "each end step": the creatures that died under your control this turn
        const n = P.drDied && P.drDied.turn === G.turn ? P.drDied.n : 0;
        if (n > 0) P.bf.filter(isCreature).forEach(c => putCounters(c, n, P));
    },
    dr_solidarity(P, e, t, src) {
        const type = src.chosenType; if (!type) return;
        P.bf.filter(x => x.token && x.enteredTurn === G.turn && hasType(x, type)).slice().forEach(x => { tokenCopyOf(P, { ...x.card }); });
    },
    dr_prophet(P, e, t, src) { const n = Math.max(drZombies(P).length, P.gy.filter(c => /\bZombie\b/.test(c.card.type)).length); if (n > 0) drawCards(P, n); },
    async dr_monarchMill(P, e, t, src) {
        doMill(P, 3);
        const pool = P.gy.filter(c => /\bCreature\b/.test(c.card.type)); if (!pool.length) return;
        const c = P.isAI || AUTOPLAY ? pool.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] : await pickCard(P, pool, `${src.card.name}: you may return a creature card from your graveyard to your hand`, { optional: true });
        if (c) { pull(P.gy, c); P.hand.push(c); log(`${P.name} returns ${c.card.name} to hand.`); }
    },
    dr_regenTarget(P, e, t, src) { const x = t && t.o; if (x && onBf(x.uid)) { x.regen = (x.regen || 0) + 1; log(`${x.card.name} gets a regeneration shield.`); } },
    async dr_endgame(P, e, t, src) { const n = P.hand.length; await applyEffect(P, { t: 'amass', n, type: 'Zombie' }, null, src); },
    dr_riderBottom(P, e, t, src) { const X = G.players[src.owner]; if (X.gy.includes(src)) { pull(X.gy, src); X.library.unshift(src); log(`${src.card.name} is put on the bottom of its owner's library.`); } },
    async dr_champion(P, e, t, src) {
        const n = Math.max(0, pow(src)); if (!n) return;
        const yes = P.isAI || AUTOPLAY ? P.library.length > n + 3 : await askYes(P, `${src.card.name}: draw ${n} cards, then discard two?`, { card: src.card });
        if (!yes) return;
        drawCards(P, n);
        for (let k = 0; k < 2 && P.hand.length; k++) { const c = P.isAI || AUTOPLAY ? P.hand.slice().sort((a, b) => aiKeepValue(P, a) - aiKeepValue(P, b))[0] : await pickCard(P, P.hand, `${src.card.name}: discard a card (${k + 1} of 2)`, { required: true }); if (c) { pull(P.hand, c); P.gy.push(c); c.gyTurn = G.turn; c.discardTurn = G.turn; log(`${P.name} ${you(P) ? 'discard' : 'discards'} ${c.card.name}.`); fire('discarded', { P, o: c }); } }
    },
    async dr_creation(P, e, t, src) {
        const n = P.hand.length; if (!n) return;
        const yes = P.isAI || AUTOPLAY ? n <= 2 : await askYes(P, `${src.card.name}: discard your hand (${n} cards) and draw that many?`, { card: src.card });
        if (!yes) return;
        P.hand.splice(0).forEach(c => { P.gy.push(c); c.gyTurn = G.turn; c.discardTurn = G.turn; fire('discarded', { P, o: c }); });
        log(`${P.name} discards their hand.`);
        drawCards(P, n);
    },
    async dr_dread(P, e, t, src) {
        const X = Math.max(0, Number(e.x) || src.xVal || 0);
        let made = 0;
        for (const Y of G.players) { if (Y.out) continue; const before = Y.gy.length; doMill(Y, X); made += Y.gy.slice(before).filter(c => /\bCreature\b/.test(c.card.type)).length; }
        if (made > 0) await applyEffect(P, { t: 'token', n: made, p: 2, q: 2, name: 'black Zombie', kw: [], tapped: true }, null, src);
    },
    dr_lilianaWipe(P, e, t, src) { allPerms().filter(c => isCreature(c) && !hasType(c, 'Zombie')).forEach(c => { if (!has(c, 'indestructible')) destroy(c, src.card.name); }); sba(); },
    dr_belcher(P, e, t, src) {
        const pre = slPre('dr_belcher');
        const x = pre ? pre.v : AI_PRE.dr_belcher(P, src);
        if (!x || !onBf(x.uid) || !isCreature(x)) return;
        x.counters -= 2; x.counterTurn = G.turn; fire('counters', { P, o: x, n: -2 }); log(`${x.card.name} gets two -1/-1 counters.`); sba();
    },
    dr_rotHulk(P, e, t, src) {
        const pre = slPre('dr_rotHulk');
        const picks = (pre ? pre.v : AI_PRE.dr_rotHulk(P)) || [];
        picks.filter(c => c && gsT(P.gy).includes(c)).forEach(c => reanimateFrom(P, P, c));
    },
    async dr_scarabUpkeep(P, e, t, src) {
        const X = drZombies(P).length; if (!X) return;
        foes(P).forEach(F => { F.life -= X; log(`${F.name} ${you(F) ? 'lose' : 'loses'} ${X} life.`); fire('loseLife', { P: F, n: X }); });
        await applyEffect(P, { t: 'scry', n: X }, null, src); sba();
    },
    dr_scarabExile(P, e, t, src) {
        const pre = slPre('dr_scarabExile');
        const x = pre ? pre.v : AI_PRE.dr_scarabExile(P);
        if (!x) return;
        const X = G.players.find(Z => gsT(Z.gy).includes(x)); if (!X) return;
        pull(X.gy, x); X.exile.push(x);
        drZombieToken(P, x.card, 4, 4);
    },
    async dr_gift(P, e, t, src) {
        const pool = P.gy.filter(c => /\bCreature\b/.test(c.card.type)); if (!pool.length) return;
        const c = P.isAI || AUTOPLAY ? pool.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] : await pickCard(P, pool, `${src.card.name}: you may exile a creature card from your graveyard`, { optional: true });
        if (!c) return;
        pull(P.gy, c); P.exile.push(c);
        const tok = drZombieToken(P, c.card, 4, 4); if (tok) tok.tkw.push('haste');
    },
    dr_grotto(P, e, t, src) {
        const pre = slPre('dr_grotto');
        const x = pre ? pre.v : AI_PRE.dr_grotto(P);
        if (!x || !gsT(P.gy).includes(x)) return;
        pull(P.gy, x); P.library.push(x); log(`${x.card.name} is put on top of ${P.name}'s library.`);
    },
    async dr_polluter(P, e, t, src) {
        const X = (t && t.p) || P; if (!X || X.out) return;
        const n = allPerms().filter(c => hasType(c, 'Zombie')).length; if (n <= 0) return;
        const yes = P.isAI || AUTOPLAY ? X !== P : await askYes(P, `${src.card.name}: have ${X.name} lose ${n} life?`, { card: src.card });
        if (!yes) return;
        X.life -= n; log(`${X.name} ${you(X) ? 'lose' : 'loses'} ${n} life.`); fire('loseLife', { P: X, n }); sba();
    },
    async dr_chancellor(P, e, t, src) { if (await mayPay(P, '{1}', `${src.card.name}: pay {1} to amass Zombies 2?`, src)) await applyEffect(P, { t: 'amass', n: 2, type: 'Zombie' }, null, src); },
    dr_gate(P, e, t, src) {
        const name = "God-Pharaoh's Gift";
        const from = ['gy', 'hand', 'library'].find(z => P[z].some(c => c.card.name === name));
        if (!from) return;
        const c = P[from].find(c => c.card.name === name);
        pull(P[from], c); resetObj(c); c.enteredTurn = G.turn; P.bf.push(c); log(`${P.name} puts ${name} onto the battlefield.`);
        fire('enters', { o: c }); if (Rx(c).etb.length) (G.trigQ = G.trigQ || []).push({ P, o: c, effects: Rx(c).etb });
        if (from === 'library') shuffle(P.library);
    }
});
