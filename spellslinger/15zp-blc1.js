// Spellslinger Duels - engine pieces for Bloomburrow Commander round 1 (2026-12-11). Wordings: rules/blc1.js. CMD ids start with blc_.
// Expend counts the mana actually spent to cast each spell (`manaSpent`, set when it is paid for). (2026-12-11: no approximations.)

TRIG_FN.blc_self = (o, ctx) => ctx.o === o;
TRIG_FN.blc_sacArtifact = (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && /\bArtifact\b/.test(ctx.o.card.type);
TRIG_FN.blc_sacArtOrCreature = (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && /\b(Artifact|Creature)\b/.test(ctx.o.card.type);
TRIG_FN.blc_otherNontokenDies = (o, ctx) => !!ctx.o && ctx.o !== o && !ctx.o.token;
TRIG_FN.blc_squirrelFoodEnters = (o, ctx) => !!ctx.o && ctx.o !== o && ctx.o.owner === o.owner && /\b(Squirrel|Food)\b/.test(ctx.o.card.type);
TRIG_FN.blc_expend4 = (o, ctx) => !!ctx.P && ctx.P.i === o.owner && ctx.n === 4;
TRIG_FN.blc_expend8 = (o, ctx) => !!ctx.P && ctx.P.i === o.owner && ctx.n === 8;

// expend: count the mana spent on spells each turn and fire 'expend' once for each new total
(function () {
    const f = fire;
    fire = function (ev, ctx = {}) {
        if (G && ev === 'dies' && ctx.o) { try { ctx.o.blcLki = { p: pow(ctx.o), q: tou(ctx.o) }; } catch (e) { /* ignore */ } } // last known information: its power as it died
        const r = f.apply(this, arguments);
        if (ev === 'cast' && ctx.P && ctx.o && G) {
            try {
                const E = G.blcExpend && G.blcExpend.turn === G.turn ? G.blcExpend : (G.blcExpend = { turn: G.turn, by: {} });
                const a = E.by[ctx.P.i] || 0, b = a + (ctx.o.manaSpent || 0); // the mana actually spent on the spell (payFor sets it; a free spell spends none)
                E.by[ctx.P.i] = b;
                for (let n = a + 1; n <= b; n++) f.call(this, 'expend', { P: ctx.P, n });
            } catch (e) { /* never let a watcher stop the game */ }
        }
        return r;
    };
})();

const blcIsType = (o, re) => !!o && re.test(o.card.type);
Object.assign(CMD_SCORE, { blc_cinders: () => 6, blc_pulse: () => 7, blc_judgment: () => 8, blc_cacheGrab: () => 5, blc_massacre: () => 5, blc_offerDraw: () => 4, blc_offerUntap: () => 1 });
Object.assign(CMD, {
    blc_drawDmg(P, e, t, src) { const n = (G.ctxRaw && G.ctxRaw.n) || 0; if (n > 0) drawCards(P, n); },
    blc_selfCounter(P, e, t, src) { if (onBf(src.uid)) putCounters(src, 1, P); },
    async blc_shambler(P, e, t, src) {
        const x = Math.max(0, src.blcLki ? src.blcLki.p : pow(src));
        if (x > 0) await applyEffect(P, { t: 'token', n: x, p: 1, q: 1, name: 'green Squirrel', kw: [], tapped: true }, null, src);
    },
    async blc_witch(P, e, t, src) {
        const n = foes(P).length;
        if (n > 0) await applyEffect(P, { t: 'token', n, p: 1, q: 1, name: 'black Rat', kw: [] }, null, src);
    },
    blc_dreyleader(P, e, t, src) {
        if (!onBf(src.uid)) return;
        const n = P.bf.filter(x => x !== src && /\b(Squirrel|Food)\b/.test(x.card.type)).length;
        if (n > 0) putCounters(src, n, P);
    },
    blc_chauffeur(P, e, t, src) {
        if (!onBf(src.uid)) return;
        putCounters(src, 1 + P.bf.filter(x => x !== src && isCreature(x)).length, P);
    },
    async blc_skyfisher(P, e, t, src) {
        if (!P.gy.includes(src)) return;
        const n = P.gy.filter(c => /\bCreature\b/.test(c.card.type)).length;
        if (n <= 0) return;
        const yes = P.isAI || AUTOPLAY ? true : await askYes(P, `${src.card.name}: gain ${n} life and exile it?`, { card: src.card });
        if (!yes) return;
        gainLifeFor(P, n);
        pull(P.gy, src); P.exile.push(src);
        log(`${src.card.name} is exiled from the graveyard.`);
    },
    async blc_murmuration(P, e, t, src) {
        const n = (G.castBy || Z())[P.i] || 0;
        if (n > 0) await applyEffect(P, { t: 'token', n, p: 1, q: 2, name: 'blue Bird', kw: ['flying'], named: 'Storm Crow' }, null, src);
    },
    blc_orrery(P, e, t, src) {
        const A = G.players[G.active];
        if (A && !A.out && A.hand.length === 0) { log(`${src.card.name}: ${A.name} has no cards in hand.`); drawCards(A, 3); }
    },
    async blc_scoutReturn(P, e, t, src) {
        const pool = gsT(P.gy).filter(c => !/\b(Instant|Sorcery)\b/.test(c.card.type));
        if (!pool.length) return;
        const c = await chooseFrom(P, pool, `${src.card.name}: return a permanent card to your hand`, true);
        if (c) { pull(P.gy, c); P.hand.push(c); log(`${P.name} returns ${c.card.name} to hand.`); }
    },
    blc_cinders(P, e, t, src) {
        allPerms().filter(x => isCreature(x) && !x.tapped).forEach(x => damage(x, 6, src));
        log(`${src.card.name} deals 6 damage to each untapped creature.`);
    },
    blc_pulse(P, e, t, src) {
        const x = t && t.o; if (!x || !onBf(x.uid)) return;
        const name = x.card.name;
        const all = allPerms().filter(y => y === x || (y.card.name === name && !/\bLand\b/.test(y.card.type) === !/\bLand\b/.test(x.card.type)));
        all.forEach(y => { if (onBf(y.uid)) destroy(y, src.card.name); });
    },
    async blc_judgment(P, e, t, src) {
        for (const F of foes(P)) {
            const pool = F.bf.filter(x => !/\bLand\b/.test(x.card.type) && !has(x, 'hexproof') && !has(x, 'shroud'));
            if (!pool.length) continue;
            let c;
            if (P.isAI || AUTOPLAY) c = pool.slice().sort((a, b) => permValue(b) - permValue(a))[0];
            else c = await pickCard(P, pool, `${src.card.name}: destroy a nonland permanent ${F.name} controls`, { optional: true });
            if (c) destroy(c, src.card.name);
        }
    },
    async blc_cacheGrab(P, e, t, src) {
        const before = P.gy.length; doMill(P, 4);
        const milled = P.gy.slice(before).filter(c => !/\b(Instant|Sorcery)\b/.test(c.card.type));
        let squirrel = P.bf.some(x => /\bSquirrel\b/.test(x.card.type));
        if (milled.length) {
            const c = await chooseFrom(P, milled, `${src.card.name}: put a permanent card into your hand`, true);
            if (c) { pull(P.gy, c); P.hand.push(c); log(`${P.name} puts ${c.card.name} into hand.`); if (/\bSquirrel\b/.test(c.card.type)) squirrel = true; }
        }
        if (squirrel) makeArtifactToken(P, 'food');
    },
    async blc_massacre(P, e, t, src) {
        await applyEffect(P, { t: 'token', n: 2, p: 1, q: 1, name: 'green Squirrel', kw: [] }, null, src);
        const k = P.bf.filter(x => isCreature(x) && /\b(Insect|Rat|Spider|Squirrel)\b/.test(x.card.type)).length;
        if (k <= 0) return;
        allPerms().filter(x => isCreature(x) && !/\b(Insect|Rat|Spider|Squirrel)\b/.test(x.card.type)).forEach(x => { x.tp -= k; x.tq -= k; });
        log(`Each creature that isn't an Insect, Rat, Spider or Squirrel gets -${k}/-${k} until end of turn.`);
        sba();
    },
    async blc_offerDraw(P, e, t, src) {
        const F = await chooseFoeTarget(P, `${src.card.name}: choose an opponent`);
        drawCards(P, 3); if (F) drawCards(F, 3);
    },
    async blc_offerUntap(P, e, t, src) {
        const F = await chooseFoeTarget(P, `${src.card.name}: choose an opponent`);
        [P, F].filter(Boolean).forEach(X => X.bf.filter(x => !/\bLand\b/.test(x.card.type)).forEach(x => { x.tapped = false; }));
        log(`${P.name} untaps all nonland permanents.`);
    }
});
