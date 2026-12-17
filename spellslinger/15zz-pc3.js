// Spellslinger Duels - engine pieces for Commander precon plan Round 3 (2026-12-17). Wordings: rules/pc3.js. CMD ids start with p3_.
// Decks: Eldrazi Incursion (M3C), Mishra's Burnished Banner (BRC), Chaos Incarnate (SCD), Built From Scratch (C14), Counterpunch (CMD).
// Helpers come from 15zz-pc0.js, 15zz-pc1.js and 15zz-pc2.js.

const p3IsLand = o => /\bLand\b/.test(o.card.type);
const p3Colorless = o => (o.card.colors || []).length === 0;

// ---- Filters ----
{
    const pm = permMatches;
    permMatches = function (o, f, P) {
        if (typeof f === 'string' && f.startsWith('p3:')) {
            const k = f.slice(3);
            if (k === 'colored') return (o.card.colors || []).length >= 1;
            if (k === 'nonbasicLand') return p3IsLand(o) && !/\bBasic\b/.test(o.card.type);
            return false;
        }
        return pm.apply(this, arguments);
    };
}
TRIG_FN.p3_colorlessDies = (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && /\bCreature\b/.test(ctx.o.card.type) && p3Colorless(ctx.o);
COND_EXTRA.push([/^p3: an opponent controls four or more lands$/, () => P => foes(P).some(F => F.bf.filter(p3IsLand).length >= 4)]);

// ---- Inversion Behemoth: switch power and toughness until end of turn ----
{
    const pt0 = ptTimed; let busy = false;
    ptTimed = function (o, which) {
        const t = pt0.apply(this, arguments);
        if (busy || !G || !o || o.p3Sw !== G.turn) return t;
        busy = true;
        try {
            const p = basePT(o, 'p') + o.counters + o.tp + buffsOn(o).p + pt0(o, 'p'), q = basePT(o, 'q') + o.counters + o.tq + buffsOn(o).q + pt0(o, 'q');
            return which === 'p' ? t + (q - p) : t + (p - q);
        } finally { busy = false; }
    };
}
FR_MULTI.p3switch = {
    title: 'switch a creature\'s power and toughness',
    pool: P => allPerms().filter(x => frLegalCreature(P, x)),
    max: () => Infinity,
    ai: (P, pool) => pool.filter(c => c.owner === P.i && !c.tapped && tou(c) > pow(c) + 1 && !c.sick)
};

// ---- Watchers: Vile Redeemer (nontoken creatures that died), Kozilek's Return and Vile Redeemer (cast triggers) ----
{
    const f = fire;
    fire = function (ev, ctx = {}) {
        try {
            if (G && !G.over && ev === 'dies' && ctx.o && ctx.o.card && !ctx.o.token && /\bCreature\b/.test(ctx.o.card.type)) {
                const X = (typeof ctrl === 'function' && ctrl(ctx.o)) || G.players[ctx.o.owner];
                if (X) { if (!X.p3DiedTurn || X.p3DiedTurn.turn !== G.turn) X.p3DiedTurn = { turn: G.turn, n: 0 }; X.p3DiedTurn.n++; }
            }
        } catch (err) { /* never let a watcher stop the game */ }
        const r = f.apply(this, arguments);
        try {
            if (G && !G.over && ev === 'cast' && ctx.o && ctx.P && ctx.o.card) {
                if (Rx(ctx.o).p3Redeemer && !lostAbilities(ctx.o)) (G.trigQ = G.trigQ || []).push({ P: ctx.P, o: ctx.o, effects: [cmd('p3_redeemer')] });
                if (/\bCreature\b/.test(ctx.o.card.type) && /\bEldrazi\b/.test(ctx.o.card.type) && (ctx.o.card.cmc || 0) >= 7)
                    ctx.P.gy.filter(c => Rx(c).p3KozReturn).forEach(c => (G.trigQ = G.trigQ || []).push({ P: ctx.P, o: c, effects: [cmd('p3_kozReturn')] }));
            }
        } catch (err) { /* never let a watcher stop the game */ }
        return r;
    };
}

// ---- Ugin, the Ineffable: when the Spirit token leaves, the exiled card goes to its controller's hand ----
{
    const lb = leaveBattlefield;
    leaveBattlefield = function (o, zone) {
        const link = o && o.p3Ugin;
        const r = lb.apply(this, arguments);
        if (link && !o.p3UginDone) {
            o.p3UginDone = true;
            const X = link.P, c = link.card;
            if (X.exile.includes(c)) { pull(X.exile, c); delete c.faceDown; X.hand.push(c); log(`${X.name} ${you(X) ? 'put' : 'puts'} ${you(X) ? c.card.name : 'the exiled card'} into ${you(X) ? 'your' : 'their'} hand (Ugin's Spirit left the battlefield).`); }
        }
        return r;
    };
}

// ---- Elder Deep-Fiend: emerge (sacrifice a creature, pay the emerge cost reduced by its mana value) ----
{
    const ao = altOk;
    altOk = function (P, o) {
        const r = ao.apply(this, arguments), a = Rx(o).alt;
        if (r && a && a.p3Emerge) return P.bf.some(x => isCreature(x) && x !== o);
        return r;
    };
    const co = costOf;
    costOf = function (P, o) {
        const c = co.apply(this, arguments), a = Rx(o).alt;
        if (a && a.p3Emerge && o.altCast && c && typeof c.generic === 'number') {
            const mv = o.p3EmergeMv !== undefined ? o.p3EmergeMv : Math.max(0, ...P.bf.filter(x => isCreature(x) && x !== o).map(x => x.card.cmc || 0));
            return { ...c, generic: Math.max(0, c.generic - mv) };
        }
        return c;
    };
    const cs = castSpell;
    castSpell = async function (P, o, presetTarget) {
        const a = o && Rx(o).alt;
        if (a && a.p3Emerge && o.altCast && P.hand.includes(o)) {
            const pool = P.bf.filter(x => isCreature(x) && x !== o);
            if (pool.length) {
                let pick;
                if (p0Human(P) && pool.length > 1) pick = await pickCard(P, pool, `${o.card.name}: choose a creature to sacrifice (emerge)`, { required: true });
                if (!pick) { // the computer: its cheapest creature that still lets it afford the spell
                    const sorted = pool.slice().sort((x, y) => creatureValue(x) - creatureValue(y));
                    pick = sorted.find(x => { o.p3EmergeMv = x.card.cmc || 0; return canPay(P, o); }) || sorted[sorted.length - 1];
                }
                o.p3EmergeSac = pick; o.p3EmergeMv = pick.card.cmc || 0;
            }
        }
        try { return await cs.apply(this, arguments); }
        finally { if (o) { delete o.p3EmergeMv; delete o.p3EmergeSac; } }
    };
    const pa = payAddCost;
    payAddCost = async function (P, o) {
        if (o && o.altCast && o.p3EmergeSac && Rx(o).alt && Rx(o).alt.p3Emerge) {
            const sf = o.p3EmergeSac;
            if (onBf(sf.uid)) { log(`${P.name} ${you(P) ? 'sacrifice' : 'sacrifices'} ${sf.card.name} to emerge ${o.card.name}.`); fire('sacrificed', { o: sf, P }); dieOrLeave(sf, 'gy'); }
        }
        return pa.apply(this, arguments);
    };
}

Object.assign(CMD, {
    // ----- Azlask, the Swelling Scourge -----
    p3_azlask(P) {
        const X = P.exp || 0;
        P.bf.filter(isCreature).forEach(c => {
            c.tp += X; c.tq += X;
            if (hasType(c, 'Scion') || hasType(c, 'Spawn')) { c.tkw.push('indestructible'); c.sx_annihTurn = G.turn; }
        });
        log(`${P.name}'s creatures get +${X}/+${X} until end of turn; their Scions and Spawns gain indestructible and annihilator 1.`);
    },
    // ----- Angelic Aberration: sacrifice any number of small creatures, make that many 4/4 Angels -----
    async p3_aberration(P, e, t, src) {
        const pool = P.bf.filter(c => isCreature(c) && (basePT(c, 'p') <= 1 || basePT(c, 'q') <= 1));
        if (!pool.length) return;
        const picks = p0Human(P) ? await jvPickSeveral(P, pool, `${src.card.name}: sacrifice a creature with base power or toughness 1 or less`, pool.length) : pool.filter(c => creatureValue(c) <= 6);
        const gone = picks.filter(c => onBf(c.uid));
        gone.forEach(c => { fire('sacrificed', { o: c, P }); dieOrLeave(c, 'gy'); });
        if (!gone.length) return;
        log(`${P.name} ${you(P) ? 'sacrifice' : 'sacrifices'} ${gone.map(c => c.card.name).join(', ')}.`);
        await applyEffect(P, { t: 'token', n: gone.length, p: 4, q: 4, name: 'colorless Eldrazi Angel', kw: ['flying', 'vigilance'], text: '' }, null, src);
    },
    // ----- Inversion Behemoth -----
    p3_switch(P, e, t, src) {
        const m = G.curMulti || { list: [] };
        const list = (m.list || []).filter(x => onBf(x.uid) && isCreature(x) && slLegal(P, x));
        list.forEach(x => { x.p3Sw = G.turn; });
        if (list.length) log(`${src.card.name} switches the power and toughness of ${list.map(x => x.card.name).join(', ')} until end of turn.`);
    },
    // ----- Ugin, the Ineffable: +1 -----
    async p3_ugin(P, e, t, src) {
        const c = P.library.pop();
        if (c) { c.faceDown = true; P.exile.push(c); log(`${P.name} ${you(P) ? 'exile' : 'exiles'} the top card of ${you(P) ? 'your' : 'their'} library face down${you(P) ? ` (${c.card.name})` : ''}.`); }
        await applyEffect(P, { t: 'token', n: 1, p: 2, q: 2, name: 'colorless Spirit', kw: [] }, null, src);
        const tok = G.lastMade;
        if (c && tok && onBf(tok.uid)) tok.p3Ugin = { card: c, P };
        else if (c && P.exile.includes(c)) { pull(P.exile, c); delete c.faceDown; P.hand.push(c); } // the token already left: the card goes to your hand
    },
    // ----- Ugin's Insight -----
    async p3_insight(P, e, t, src) {
        const X = Math.max(0, ...P.bf.map(o => o.card.cmc || 0));
        await applyChoiceEffect(P, { t: 'scry', n: X }, src);
        drawCards(P, 3);
    },
    // ----- Kozilek's Return (from the graveyard) -----
    async p3_kozReturn(P, e, t, src) {
        if (!P.gy.includes(src)) return;
        const all = allPerms().filter(isCreature);
        const mine = all.filter(c => c.owner === P.i).reduce((a, c) => a + creatureValue(c), 0), theirs = all.filter(c => c.owner !== P.i).reduce((a, c) => a + creatureValue(c), 0);
        const go = p0Human(P) ? await askYes(P, `${src.card.name}: exile it from your graveyard to deal 5 damage to each creature?`, { card: src.card, yes: 'Exile it', no: 'No' }) : theirs > mine;
        if (!go || !P.gy.includes(src)) return;
        pull(P.gy, src); P.exile.push(src);
        log(`${P.name} ${you(P) ? 'exile' : 'exiles'} ${src.card.name} from ${you(P) ? 'your' : 'their'} graveyard: it deals 5 damage to each creature.`);
        allPerms().filter(isCreature).forEach(c => damage(c, 5, src));
    },
    // ----- Vile Redeemer -----
    async p3_redeemer(P, e, t, src) {
        const n = P.p3DiedTurn && P.p3DiedTurn.turn === G.turn ? P.p3DiedTurn.n : 0;
        if (!(await mayPay(P, '{C}', `${src.card.name}: pay {C} to create ${n} Eldrazi Scion token${n === 1 ? '' : 's'}?`, src, n > 0))) return;
        if (n > 0) await applyEffect(P, SV_SCION(n), null, src);
    },
    // ----- Ulamog's Nullifier -----
    async p3_nullifier(P, e, t, src) {
        const pool = G.players.filter(X => X !== P).flatMap(X => X.exile.filter(c => c.card).map(c => ({ c, X })));
        if (pool.length < 2) return;
        let picks;
        if (p0Human(P)) {
            if (!(await askYes(P, `${src.card.name}: put two cards your opponents own from exile into their graveyards to counter the spell?`, { card: src.card, yes: 'Do it', no: 'No' }))) return;
            picks = await jvPickSeveral(P, pool.map(x => x.c), `${src.card.name}: put into its owner's graveyard`, 2);
            if (picks.length < 2) return;
            picks = picks.map(c => pool.find(x => x.c === c));
        } else picks = pool.slice(0, 2);
        picks.forEach(({ c, X }) => { pull(X.exile, c); delete c.faceDown; X.gy.push(c); });
        log(`${P.name} ${you(P) ? 'put' : 'puts'} ${picks.map(x => x.c.card.name).join(' and ')} into their owners' graveyards.`);
        if (t && t.item) await applyEffect(P, { t: 'counter' }, t, src);
    },
    // ----- Ancient Stirrings -----
    async p3_stirrings(P, e, t, src) {
        const top = [];
        for (let k = 0; k < 5 && P.library.length; k++) top.push(P.library.pop());
        if (!top.length) return;
        log(`${P.name} ${you(P) ? 'look' : 'looks'} at the top ${top.length} cards of ${you(P) ? 'your' : 'their'} library.`);
        const ok = top.filter(c => (c.card.colors || []).length === 0);
        let take = null;
        if (ok.length) take = p0Human(P) ? await pickCard(P, ok, `${src.card.name}: reveal a colorless card to put into your hand`, { required: false }) : ok.slice().sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
        if (take) { pull(top, take); P.hand.push(take); log(`${P.name} ${you(P) ? 'reveal' : 'reveals'} ${take.card.name} and put${you(P) ? '' : 's'} it into ${you(P) ? 'your' : 'their'} hand.`); }
        // the rest go to the bottom in any order (the library's bottom is index 0)
        const order = [];
        const rest = top.slice();
        while (rest.length > 1 && p0Human(P)) {
            const c = await pickCard(P, rest, `${src.card.name}: put on the bottom of your library (${order.length + 1} of ${top.length - (take ? 1 : 0)}; the first goes lowest)`, { required: true });
            order.push(c); pull(rest, c);
        }
        order.push(...rest);
        P.library.unshift(...order);
    }
});

Object.assign(CMD_SCORE, {
    p3_azlask: P => ((P.exp || 0) >= 2 && P.bf.filter(isCreature).length >= 3 ? 4 : 0),
    p3_ugin: P => 6,
    p3_insight: P => (P.library.length > 8 ? 6 : 0),
    p3_stirrings: P => (P.library.length > 6 ? 3 : 0)
});
