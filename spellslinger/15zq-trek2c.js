// Spellslinger Duels - engine pieces for Star Trek batch c (2026-12-07): Starfleet Spanner Jockey to Zefram Cochrane. CMD ids start with t2c_.
// Approximations (nothing is marked Partly):
//   - Tell Me What You See: the computer opponent lets you draw when its life is 8 or less, otherwise it takes the 4 life loss.
//   - Vulcan Mind-Meld: cards exiled this way can be played for as long as they stay exiled (the engine's long "play from exile" marker);
//     "face down" is not shown: the log does not name the cards.
//   - The Caretaker / Zefram Cochrane / Vulcan Mind-Meld cast opposing cards under your control (they go to their owner's graveyard).
//   - Test of Identity, Make It So style choices: a target "Klingon" must be a creature that is a Klingon (changelings count).
//   - Sylvia Tilly: the creature that gets the counter is chosen after you pay and exile (a reflexive trigger).
//   - Zefram Cochrane: "look at the top card any time" is the engine's usual top-card display for such cards.
const T2C_HUMAN = P => !P.isAI && (window.__DISCARD_UI || !AUTOPLAY);

// ---- wrappers around the engine's own functions ----
(function () {
    // Starfleet Spanner Jockey: can attack as though it didn't have defender after a noncreature spell this turn
    const sda = sxDefAttack;
    sxDefAttack = function (o) { return sda.apply(this, arguments) || (Rx(o).t2cSpanner && !lostAbilities(o) && ctrl(o) && ctrl(o).t2cNoncr === G.turn); };
    // what happened this turn
    const f = fire;
    fire = function (ev, ctx) {
        const r = f.apply(this, arguments);
        try {
            if (ev === 'cast' && ctx && ctx.P && ctx.o && ctx.o.card && !/\bCreature\b/.test(ctx.o.card.type)) ctx.P.t2cNoncr = G.turn; // Starfleet Spanner Jockey
            if (ev === 'dilemma' && ctx && ctx.P) ctx.P.t2cDilemma = G.turn; // The Caretaker
            if (ev === 'attacks' && ctx && ctx.list) ctx.list.forEach(x => { x.t2cAtk = G.turn; }); // Targ Wrangler
            if (ev === 'enters' && ctx && ctx.o && ctx.o.card) {
                const o = ctx.o, X = G.players[o.owner];
                if (X && /\b(Equipment|Spacecraft)\b/.test(o.card.type)) X.t2cEqEntered = G.turn; // Sulu, Space Swashbuckler
                if (X && X.t2cNaked === G.turn && isCreature(o)) { putCounters(o, 1, X); (o.tkw = o.tkw || []).push('haste'); o.sick = false; log(`${o.card.name} gets a +1/+1 counter and haste (The Naked Time).`); }
                if (X && /\bSpacecraft\b/.test(o.card.type) && X.bf.some(z => Rx(z).t2cSpacecraftCharge && !lostAbilities(z))) { const n = X.bf.filter(z => Rx(z).t2cSpacecraftCharge && !lostAbilities(z)).reduce((a, z) => a + Rx(z).t2cSpacecraftCharge, 0); addNamedCounter(o, 'charge', n); log(`${o.card.name} enters with ${n} additional charge counters (Zefram Cochrane).`); }
            }
        } catch (e) { /* ignore */ }
        return r;
    };
    // Test of Identity, The Measure of a Man: extra target filters; The Needs of the Many: the player has hexproof
    const vt = validTargets;
    validTargets = function (P, e, src) {
        let r = vt.apply(this, arguments);
        if (e && e.t2cType) r = r.filter(x => x.o && hasType(x.o, e.t2cType));
        if (e && e.t2cNontoken) r = r.filter(x => x.o && !x.o.token && (isCreature(x.o) || /\bArtifact\b/.test(x.o.card.type)));
        r = r.filter(x => !(x.p && x.p.t2cHex === G.turn && x.p !== P));
        return r;
    };
    const dm = damage;
    damage = function (target, n, src) {
        if (target && target.life !== undefined && target.t2cPrevent === G.turn && n > 0) { log(`${n} damage to ${target.name} is prevented (The Needs of the Many).`); return; }
        return dm.apply(this, arguments);
    };
    // Zefram Cochrane: once each turn, cast an artifact spell from the top of your library
    window.t2cZefOk = function (P, o) {
        return !!P && !!o && P.t2cZefTurn !== G.turn && P.library[P.library.length - 1] === o && /\bArtifact\b/.test(o.card.type) && !/\bLand\b/.test(o.card.type) && Rx(o).support !== 'none' && P.bf.some(x => Rx(x).t2cZefram && !lostAbilities(x));
    };
    const tco = topCastOk;
    topCastOk = function (P, o) { return t2cZefOk(P, o) || tco.apply(this, arguments); };
    const cs = castSpell;
    castSpell = async function (P, o, target) {
        const via = t2cZefOk(P, o) && !(Rx(o).kind === 'creature' && tco(P, o));
        if (via) P.t2cZefTurn = G.turn;
        const r = await cs.apply(this, arguments);
        if (via && P.library.includes(o)) P.t2cZefTurn = 0; // the cast did not happen
        return r;
    };
})();

TRIG_FN.t2c_nonHuman = (o, ctx) => !!ctx.o && isCreature(ctx.o) && !hasType(ctx.o, 'Human') && ctx.o !== o;

// Cast another player's card under your control; if it is not cast, it goes back to being theirs
async function t2cCastForeign(P, F, c) {
    c.realOwner = F.i; c.owner = P.i;
    const ok = await castFreeAuto(P, c);
    if (!ok && !onBf(c.uid)) { c.owner = F.i; delete c.realOwner; }
    return ok;
}

Object.assign(CMD, {
    // Stray from History, mode 2: look at their hand, exile a nonland card
    async t2c_peekExile(P, e, t, src) {
        let F = t && t.p; if (!F || F === P) F = foes(P).slice().sort((a, b) => b.hand.length - a.hand.length)[0]; if (!F) return;
        log(`${F.name}'s hand is revealed: ${F.hand.map(c => c.card.name).join(', ') || 'no cards'}.`);
        const pool = F.hand.filter(c => !/\bLand\b/.test(c.card.type)); if (!pool.length) return;
        const pick = await pickOwn(P, pool, `${src.card.name}: choose a nonland card to exile`, { required: true, rank: (a, b) => (b.card.cmc || 0) - (a.card.cmc || 0) });
        if (pick) { pull(F.hand, pick); F.exile.push(pick); log(`${pick.card.name} is exiled from ${F.name}'s hand.`); }
    },
    // Sulu, Space Swashbuckler
    t2c_suluDraw(P, e, t, src) { if (P.t2cEqEntered === G.turn) drawCards(P, 1); },
    // Sylvia Tilly: pay {1} and exile a card from your graveyard, then a +1/+1 counter on a target creature
    async t2c_tilly(P, e, t, src) {
        if (!P.gy.length || !P.bf.some(isCreature)) return;
        const plan = planPayment(P, parseCost('{1}')); if (!plan) return;
        if (T2C_HUMAN(P) && !(await askYes(P, `${src.card.name}: pay {1} and exile a card from your graveyard?`, { card: src.card }))) return;
        plan.forEach(s => tapSource(P, s));
        const c = await pickOwn(P, P.gy, `${src.card.name}: exile a card from your graveyard`, { required: true, rank: (a, b) => (a.card.cmc || 0) - (b.card.cmc || 0) });
        if (!c) return; pull(P.gy, c); P.exile.push(c); log(`${P.name} ${you(P) ? 'exile' : 'exiles'} ${c.card.name} from ${you(P) ? 'your' : 'their'} graveyard.`);
        const pool = P.bf.filter(isCreature);
        const tgt = T2C_HUMAN(P) ? ((await pickCard(P, pool, `${src.card.name}: put a +1/+1 counter on target creature`, { required: true })) || pool[0]) : pool.slice().sort((a, b) => creatureValue(b) - creatureValue(a))[0];
        if (tgt) putCounters(tgt, 1, P);
    },
    // Targ Wrangler: sacrifice a nonland permanent if it attacked this turn
    async t2c_targ(P, e, t, src) {
        if (src.t2cAtk !== G.turn) return;
        const pool = P.bf.filter(x => !/\bLand\b/.test(x.card.type)); if (!pool.length) return;
        const [x] = await chooseSacN(P, pool, 1, src.card.name);
        if (x) { fire('sacrificed', { o: x }); dieOrLeave(x, 'gy'); log(`${P.name} ${you(P) ? 'sacrifice' : 'sacrifices'} ${x.card.name}.`); }
    },
    // Tasha Yar: exile her from the graveyard, a token copy that is sacrificed at the next end step
    t2c_tasha(P, e, t, src) {
        const tok = tokenCopyOf(P, src.card);
        atEndStep(() => { if (onBf(tok.uid)) { fire('sacrificed', { o: tok }); dieOrLeave(tok, 'gy'); } }, `${tok.card.name}'s token copy is sacrificed.`);
    },
    // Tell Me What You See: the opponent may have you draw a card; if not they lose 4 life and you surveil 1
    async t2c_tellMe(P, e, t, src) {
        let F = t && t.p; if (!F || F === P) F = foes(P).slice().sort((a, b) => a.life - b.life)[0]; if (!F) return;
        const letDraw = T2C_HUMAN(F) ? await askYes(F, `${src.card.name}: let ${P.name} draw a card? If you don't, you lose 4 life and ${P.name} surveils 1.`, { card: src.card, yes: 'Let them draw', no: 'Lose 4 life' }) : F.life <= 8;
        if (letDraw) { drawCards(P, 1); return; }
        F.life -= 4; fire('loseLife', { P: F, n: 4 }); log(`${F.name} ${you(F) ? 'lose' : 'loses'} 4 life.`);
        await applyEffect(P, { t: 'surveil', n: 1 }, null, src);
    },
    // Test of Identity
    t2c_klingonPump(P, e, t, src) {
        const x = t && t.o; if (!x || !onBf(x.uid)) return;
        x.tp = (x.tp || 0) + 1; x.tq = (x.tq || 0) + 1; (x.tkw = x.tkw || []).push('double strike');
        log(`${x.card.name} gets +1/+1 and gains double strike until end of turn.`);
    },
    async t2c_rummage2(P, e, t, src) {
        if (!P.hand.length) return;
        const d = await chooseDiscard(P, src.card.name); if (!d) return;
        pull(P.hand, d); P.gy.push(d); d.discardTurn = G.turn; noteDiscard(P, 1); log(`${P.name} ${you(P) ? 'discard' : 'discards'} ${d.card.name}.`);
        drawCards(P, 2);
    },
    // Test of Priorities
    async t2c_surveilDraw(P, e, t, src) { await applyEffect(P, { t: 'surveil', n: 2 }, null, src); drawCards(P, 1); },
    // The Caretaker: the opponent exiles from the top until a nonland card; you may cast it for free
    async t2c_caretaker(P, e, t, src) {
        if (P.t2cDilemma !== G.turn) return;
        let F = t && t.p; if (!F || F === P || F.out) F = foes(P).slice().sort((a, b) => b.library.length - a.library.length)[0]; if (!F) return;
        let hit = null; const seen = [];
        while (F.library.length) { const c = F.library.pop(); F.exile.push(c); seen.push(c); if (!/\bLand\b/.test(c.card.type)) { hit = c; break; } }
        log(`${F.name} ${you(F) ? 'exile' : 'exiles'} ${seen.map(c => c.card.name).join(', ') || 'nothing'}.`);
        if (!hit) return;
        const yes = (P.isAI || AUTOPLAY) ? Rx(hit).support !== 'none' : await askYes(P, `${src.card.name}: cast ${hit.card.name} without paying its mana cost?`, { card: hit.card, yes: 'Cast it', no: 'No' });
        if (yes) await t2cCastForeign(P, F, hit);
    },
    // The Destruction of Praxis
    t2c_praxis(P, e, t, src) {
        const x = (typeof tkNamedLands === 'function' ? tkNamedLands(P) : 0);
        if (x > 0) { allPerms().filter(isCreature).forEach(c => { c.tp = (c.tp || 0) - x; c.tq = (c.tq || 0) - x; }); log(`All creatures get -${x}/-${x} until end of turn.`); sba(); }
        if (x >= 6) applyEffect(P, { t: 'token', n: 2, p: 2, q: 1, name: 'red Klingon Warrior', kw: ['haste'] }, null, src);
    },
    // The Measure of a Man: chapter I exiles up to one nontoken artifact or creature, chapter III returns it
    t2c_measureExile(P, e, t, src) {
        const x = t && t.o; if (!x || !onBf(x.uid) || x.token) return;
        src.t2cExiled = x; log(`${x.card.name} is exiled (${src.card.name}).`); leaveBattlefield(x, 'exile');
    },
    t2c_measureReturn(P, e, t, src) {
        const x = src.t2cExiled; src.t2cExiled = null;
        if (x) { const X = G.players.find(Z => Z.exile.includes(x)); if (X) { pull(X.exile, x); const own = G.players[x.realOwner ?? x.owner]; if (x.realOwner !== undefined) { x.owner = x.realOwner; delete x.realOwner; } putOntoBattlefield(own, x, false); log(`${x.card.name} returns to the battlefield (${src.card.name}).`); } }
        gainLifeFor(P, 2);
    },
    // The Naked Time, chapter II: creatures that enter this turn get a +1/+1 counter and haste
    t2c_nakedTime(P, e, t, src) { P.t2cNaked = G.turn; log(`Creatures ${you(P) ? 'you control' : `${P.name} controls`} get a +1/+1 counter and haste as they enter this turn.`); },
    // The Needs of the Many
    t2c_needs(P, e, t, src) {
        P.bf.filter(isCreature).forEach(c => { (c.tkw = c.tkw || []).push('hexproof', 'indestructible'); });
        P.t2cHex = G.turn; P.t2cPrevent = G.turn; src.exileAfter = true;
        log(`${P.name}'s creatures gain hexproof and indestructible, ${P.name} gains hexproof, and all damage to ${P.name} is prevented this turn.`);
    },
    // Uhura, Xenolinguist: pay {1} to draw when a non-Human creature enters
    async t2c_uhura(P, e, t, src) {
        const plan = planPayment(P, parseCost('{1}')); if (!plan) return;
        if (T2C_HUMAN(P) && !(await askYes(P, `${src.card.name}: pay {1} to draw a card?`, { card: src.card }))) return;
        if (!T2C_HUMAN(P) && P.library.length < 3) return;
        plan.forEach(s => tapSource(P, s)); drawCards(P, 1);
    },
    // Vulcan Mind-Meld: each player exiles cards from the other's library face down and may play them
    t2c_meld(P, e, t, src) {
        let F = t && t.p; if (!F || F === P || F.out) F = foes(P).slice().sort((a, b) => b.library.length - a.library.length)[0]; if (!F) return;
        const take = (from, to, n) => { for (let k = 0; k < n && from.library.length; k++) { const c = from.library.pop(); c.realOwner = from.i; c.owner = to.i; c.playUntil = 1e9; c.anyMana = true; to.exile.push(c); } };
        const a = P.library.length ? 1 : 0, b = Math.min(2, F.library.length);
        take(P, F, 1); take(F, P, 2);
        log(`${F.name} ${you(F) ? 'exile' : 'exiles'} the top card of ${P.name}'s library face down; ${P.name} ${you(P) ? 'exile' : 'exiles'} the top ${b} card${b === 1 ? '' : 's'} of ${F.name}'s library face down. Each may play the cards they exiled.`);
    },
    // Will Riker: reveal until two lands, put them onto the battlefield, the rest on the bottom, sacrifice the lands at the next end step
    t2c_riker(P, e, t, src) {
        const lands = [], rest = [];
        while (P.library.length && lands.length < 2) { const c = P.library.pop(); (/\bLand\b/.test(c.card.type) ? lands : rest).push(c); }
        log(`${P.name} ${you(P) ? 'reveal' : 'reveals'} ${[...rest, ...lands].map(c => c.card.name).join(', ') || 'nothing'}.`);
        shuffle(rest).forEach(c => P.library.unshift(c));
        lands.forEach(l => { putOntoBattlefield(P, l, false); fire('landfall', { o: l }); });
        if (lands.length) atEndStep(() => { lands.forEach(l => { if (onBf(l.uid)) { fire('sacrificed', { o: l }); dieOrLeave(l, 'gy'); } }); }, `${src.card.name}: the lands are sacrificed.`);
    },
    // Worf, Still Not Merry: a tapped and attacking Faerie for each attacking non-Faerie creature
    async t2c_worf(P, e, t, src) {
        const n = (G.attackers || []).map(u => onBf(u)).filter(x => x && isCreature(x) && !hasType(x, 'Faerie')).length; if (n <= 0) return;
        await applyEffect(P, { t: 'token', n, p: 1, q: 1, name: 'blue Faerie', kw: ['flying'], tapped: true, attacking: true }, null, src);
    }
});
