// Spellslinger Duels - engine pieces for Edge of Eternities Commander: World Shaper (2026-12-12). Wordings: rules/eoc2.js. CMD ids start with ec_.
// Sacrifice and land-to-graveyard themes. Shared pieces are in 15zw-eoc0.js.

const ecIsLand = o => !!o && /\bLand\b/.test(o.card.type);
TRIG_FN.ec_sacLandMine = (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && ecIsLand(ctx.o);
TRIG_FN.ec_sacNontokenMine = (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && !ctx.o.token;
TRIG_FN.ec_sacMine = (o, ctx) => !!ctx.o && ctx.o.owner === o.owner;

// a player sacrifices a permanent (a person chooses, the computer takes its least valuable); returns it
async function ecSacrifice(P, pool, label) {
    pool = pool.filter(x => onBf(x.uid)); if (!pool.length) return null;
    const best = pool.slice().sort((a, b) => ((b.token ? 1 : 0) - (a.token ? 1 : 0)) || (permValue(a) - permValue(b)))[0];
    const pick = (P.isAI || AUTOPLAY || pool.length === 1) ? best : (await pickCard(P, pool, label, { required: true }) || best);
    log(`${pick.card.name} is sacrificed.`); fire('sacrificed', { o: pick }); dieOrLeave(pick, 'gy');
    return pick;
}
// land cards that reach a graveyard from anywhere: fired after every state-based check (Centaur Vinecrasher)
function ecGyWatch() {
    if (!G || !G.players) return;
    G.players.forEach(X => {
        const known = X.ecGyKnown || (X.ecGyKnown = new Set(X.gy));
        const fresh = X.gy.filter(c => !known.has(c));
        X.ecGyKnown = new Set(X.gy);
        fresh.filter(c => !c.token && /\bLand\b/.test(c.card.type)).forEach(c => {
            fire('landToGy', { o: c, P: X });
            G.players.forEach(Y => Y.gy.filter(v => Rx(v).ecVinecrasher && v !== c).forEach(v => (G.trigQ = G.trigQ || []).push({ P: Y, o: v, effects: [cmd('ec_vinecrasherReturn')] })));
        });
    });
}
(function () {
    const sba1 = sba;
    sba = function () { const r = sba1.apply(this, arguments); ecGyWatch(); return r; };
    // sacrificed nontoken permanents (Evendo Brushrazer: "as long as you've sacrificed a nontoken permanent this turn")
    const f = fire;
    fire = function (ev, ctx = {}) {
        if (G && ev === 'sacrificed' && ctx.o && !ctx.o.token && G.players[ctx.o.owner]) G.players[ctx.o.owner].ecSacNT = G.turn;
        return f.apply(this, arguments);
    };
    // Evendo Brushrazer: the cards exiled with it can be played during your turn once you have sacrificed a nontoken permanent
    const brushOn = (P, o) => o.ecBrushBy !== undefined && P.exile.includes(o) && G.active === P.i && P.ecSacNT === G.turn && (() => { const b = onBf(o.ecBrushBy); return !!b && b.owner === P.i && Rx(b).ecBrush && !lostAbilities(b); })();
    const cn = canCastNow;
    canCastNow = function (P, o) { if (G && P && o && o.card && brushOn(P, o)) { if (Rx(o).kind === 'land') return false; o.playUntil = 1e9; try { return cn.apply(this, arguments); } finally { o.playUntil = undefined; } } return cn.apply(this, arguments); };
    const el = extraLandZones;
    extraLandZones = function (P) { const out = el.apply(this, arguments); P.exile.filter(c => Rx(c).kind === 'land' && brushOn(P, c)).forEach(c => { if (!out.includes(c)) out.push(c); }); return out; };
    // the land the exile hands you counts as a land drop only when played, which the engine already does for extraLandZones
    // leaving the battlefield: Eumidian Hatchery remembers its hatchling counters
    const lb = leaveBattlefield;
    leaveBattlefield = function (o, zone) { if (o && o.card && G && onBf(o.uid) && Rx(o).ecHatchery) o.ecLkiHatch = (o.ctr && o.ctr.hatchling) || 0; return lb.apply(this, arguments); };
})();
// "Discard a land card" as a cost (Soul of Windgrace)
async function ecDiscardLandCost(P, src) {
    const pool = P.hand.filter(c => /\bLand\b/.test(c.card.type) && c !== src); if (!pool.length) return null;
    const c = (P.isAI || AUTOPLAY) ? pool.sort((a, b) => aiKeepValue(P, a) - aiKeepValue(P, b))[0] : (pool.length === 1 ? pool[0] : await pickCard(P, pool, `${src.card.name}: discard a land card`, { required: true }) || pool[0]);
    pull(P.hand, c); P.gy.push(c); c.discardTurn = G.turn; fire('discarded', { P, o: c }); log(`${P.name} ${you(P) ? 'discard' : 'discards'} ${c.card.name}.`);
    return c;
}
Object.assign(AI_PRE, {
    ec_faun(P) { const lands = P.hand.filter(c => /\bLand\b/.test(c.card.type)); const keep = P.bf.filter(ecIsLand).length >= 5 ? 0 : Math.max(1, 5 - P.bf.filter(ecIsLand).length); const spare = lands.slice(0, Math.max(0, lands.length - keep)); const cand = gsT(P.gy).filter(c => !/\bLand\b/.test(c.card.type) && /\b(Artifact|Creature|Enchantment|Planeswalker|Battle)\b/.test(c.card.type)).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0)); return { lands: spare.slice(0, cand.length), targets: cand.slice(0, spare.length) }; },
    ec_soulLand(P) { const all = G.players.flatMap(X => X.gy.filter(c => !c.token && /\bLand\b/.test(c.card.type))); return all.sort((a, b) => ((a.card.type.includes('Basic') ? 1 : 0) - (b.card.type.includes('Basic') ? 1 : 0)))[0] || null; },
    ec_rage(P, src, e) { return null; }
});
Object.assign(PRE_CMD, {
    async ec_faun(P, src) {
        const lands = P.hand.filter(c => /\bLand\b/.test(c.card.type)); if (!lands.length) return { lands: [], targets: [] };
        const give = []; for (let n = 0; n < lands.length; n++) { const left = lands.filter(x => !give.includes(x)); const pick = await pickCard(P, left, `${src.card.name}: discard land cards (${n + 1}; skip to stop)`, {}); if (!pick) break; give.push(pick); }
        return { lands: give, targets: [] };
    }
});
Object.assign(CMD_SCORE, { ec_drain2: () => 4, ec_wastewaker: () => 0, ec_brushExile: () => 0, ec_balothBeast: () => 8, ec_swarm: () => 5, ec_faun: P => (P.hand.some(c => /\bLand\b/.test(c.card.type)) && gsT(P.gy).some(c => /\b(Artifact|Creature|Enchantment|Planeswalker)\b/.test(c.card.type) && !/\bLand\b/.test(c.card.type)) ? 6 : 0), ec_korvoldSac: () => 0, ec_soulLand: P => (G.players.some(X => X.gy.some(c => /\bLand\b/.test(c.card.type))) ? 5 : 0), ec_rage: () => 10, ec_extraLand: () => 1 });
Object.assign(CMD, {
    ec_extraLand(P) { const cur = P.extraLandTurn === G.turn ? (P.extraLandN || 0) : 0; P.extraLandTurn = G.turn; P.extraLandN = cur + 1; log(`${P.name} may play an additional land this turn.`); },
    ec_drain2(P, e, t, src) { foes(P).forEach(F => { F.life -= 2; fire('loseLife', { P: F, n: 2 }); }); log(`Each opponent loses 2 life.`); sba(); },
    async ec_wastewaker(P, e, t, src) {
        const D = G.players[(G.attackers.map(onBf).find(a => a && a.uid === src.uid) || src).atkTo !== undefined ? src.atkTo : G.defender];
        let lands = 0;
        for (const X of [P, D].filter(Boolean)) {
            if (X.out) continue;
            const cards = X.hand.slice(), perms = X.bf.filter(x => onBf(x.uid));
            if (!cards.length && !perms.length) continue;
            let discard;
            if (!cards.length) discard = false; else if (!perms.length) discard = true;
            else if (X.isAI || AUTOPLAY) { const lowCard = Math.min(...cards.map(c => aiKeepValue(X, c))), lowPerm = Math.min(...perms.map(x => permValue(x) + (x.token ? -6 : 0))); discard = lowCard <= lowPerm; }
            else discard = await askYes(X, `${src.card.name}: discard a card? (Cancel = sacrifice a permanent)`, { card: src.card, yes: 'Discard a card', no: 'Sacrifice a permanent' });
            if (discard) {
                const c = (X.isAI || AUTOPLAY) ? cards.sort((a, b) => aiKeepValue(X, a) - aiKeepValue(X, b))[0] : await pickCard(X, cards, `${src.card.name}: discard a card`, { required: true }) || cards[0];
                pull(X.hand, c); X.gy.push(c); c.discardTurn = G.turn; fire('discarded', { P: X, o: c }); log(`${X.name} ${you(X) ? 'discard' : 'discards'} ${c.card.name}.`);
                if (/\bLand\b/.test(c.card.type)) lands++;
            } else {
                const x = await ecSacrifice(X, perms, `${src.card.name}: choose a permanent to sacrifice`);
                if (x && !x.token && ecIsLand(x)) lands++;
            }
        }
        sba(); if (lands > 0) drawCards(P, lands);
    },
    ec_brushExile(P, e, t, src) { const c = P.library.pop(); if (!c) return; c.ecBrushBy = src.uid; P.exile.push(c); log(`${P.name} exiles ${c.card.name} with ${src.card.name}.`); },
    ec_balothBeast(P, e, t, src) {
        const tk = ffToken(P, 'Beast', 'Token Creature — Beast', 4, 4, '', ['G']); if (tk) tk.tapped = true; tokenMade(P);
        if (onBf(src.uid) && src.tapped) { if (src.ctr.stun > 0) { src.ctr.stun--; log(`A stun counter is removed from ${src.card.name} instead of untapping it.`); } else { src.tapped = false; log(`${src.card.name} untaps.`); } }
    },
    ec_swarm(P, e, t, src) {
        const lands = P.gy.filter(c => !c.token && /\bLand\b/.test(c.card.type)).length;
        if (lands >= 7) tokenCopyOf(P, src.card, { tapped: true });
        else { const tk = ffToken(P, 'Insect', 'Token Creature — Insect', 1, 1, 'Flying', ['B']); if (tk) { tk.tapped = true; tk.tkw.push('flying'); } tokenMade(P); }
    },
    ec_hatchTokens(P, e, t, src) { const n = src.ecLkiHatch || 0; for (let k = 0; k < n; k++) { const tk = ffToken(P, 'Insect', 'Token Creature — Insect', 1, 1, 'Flying', ['B']); if (tk) tk.tkw.push('flying'); tokenMade(P); } if (n) log(`${P.name} creates ${n} 1/1 black Insect creature token${n === 1 ? '' : 's'} with flying.`); },
    async ec_vinecrasherReturn(P, e, t, src) { if (!P.gy.includes(src)) return; if (!(P.isAI || AUTOPLAY) ? await mayPay(P, '{G}{G}', `${src.card.name}: pay {G}{G} to return it to your hand?`, src) : await mayPay(P, '{G}{G}', '', src, true)) { pull(P.gy, src); P.hand.push(src); log(`${src.card.name} returns to ${P.name}'s hand.`); } },
    async ec_faun(P, e, t, src) {
        const pre = slPre('ec_faun'); const c = pre ? pre.v : AI_PRE.ec_faun(P);
        const give = (c.lands || []).filter(x => P.hand.includes(x)); if (!give.length) return;
        for (const x of give) { pull(P.hand, x); P.gy.push(x); x.discardTurn = G.turn; fire('discarded', { P, o: x }); log(`${P.name} ${you(P) ? 'discard' : 'discards'} ${x.card.name}.`); }
        const pool = gsT(P.gy).filter(x => !/\bLand\b/.test(x.card.type) && /\b(Artifact|Creature|Enchantment|Planeswalker|Battle)\b/.test(x.card.type) && !give.includes(x));
        let back;
        if (P.isAI || AUTOPLAY) back = (c.targets || []).filter(x => gsT(P.gy).includes(x)).slice(0, give.length);
        else { back = []; for (let n = 0; n < give.length; n++) { const left = pool.filter(x => !back.includes(x)); if (!left.length) break; const pick = await pickCard(P, left, `${src.card.name}: return up to ${give.length} nonland permanent cards to your hand (${n + 1}; skip to stop)`, {}); if (!pick) break; back.push(pick); } }
        back.forEach(x => { if (gsT(P.gy).includes(x)) { pull(P.gy, x); P.hand.push(x); log(`${x.card.name} returns to ${P.name}'s hand.`); } });
    },
    async ec_korvoldSac(P, e, t, src) { await ecSacrifice(P, P.bf.filter(x => x !== src), `${src.card.name}: sacrifice another permanent`); sba(); },
    async ec_soulLand(P, e, t, src) {
        const all = G.players.flatMap(X => X.gy.filter(c => !c.token && /\bLand\b/.test(c.card.type))); if (!all.length) return;
        const c = (P.isAI || AUTOPLAY) ? AI_PRE.ec_soulLand(P) : await pickCard(P, all, `${src.card.name}: you may put a land card from a graveyard onto the battlefield tapped`, { optional: true });
        if (!c) return; const X = G.players.find(z => z.gy.includes(c)); if (!X) return;
        reanimateFrom(P, X, c); const o = onBf(c.uid); if (o) o.tapped = true; sba();
    },
    ec_soulIndestructible(P, e, t, src) { if (!onBf(src.uid)) return; src.tkw.push('indestructible'); src.tapped = true; log(`${src.card.name} gains indestructible until end of turn and becomes tapped.`); },
    async ec_rage(P, e, t, src) {
        const X = Math.max(0, Number(e.x) || 0);
        if (t && t.o && onBf(t.o.uid)) damage(t.o, X, src); else if (t && t.p) damage(t.p, X, src);
        sba();
        const pool = P.hand.concat(P.gy).filter(c => /\bLand\b/.test(c.card.type)); const out = [];
        if (X > 0 && pool.length) {
            if (P.isAI || AUTOPLAY) pool.sort((a, b) => ((P.hand.includes(b) ? 1 : 0) - (P.hand.includes(a) ? 1 : 0))).slice(0, X).forEach(c => out.push(c));
            else for (let n = 0; n < X; n++) { const left = pool.filter(x => !out.includes(x)); if (!left.length) break; const pick = await pickCard(P, left, `${src.card.name}: put up to ${X} land cards onto the battlefield tapped (${n + 1}; skip to stop)`, {}); if (!pick) break; out.push(pick); }
        }
        out.forEach(c => { const Z = P.hand.includes(c) ? P.hand : P.gy; if (!Z.includes(c)) return; if (Z === P.gy) { reanimateFrom(P, P, c); } else { pull(P.hand, c); resetObj(c); c.enteredTurn = G.turn; P.bf.push(c); fire('enters', { o: c }); if (Rx(c).etb.length) (G.trigQ = G.trigQ || []).push({ P, o: c, effects: Rx(c).etb }); } const o = onBf(c.uid); if (o) o.tapped = true; });
        if (out.length) log(`${P.name} puts ${out.length} land card${out.length === 1 ? '' : 's'} onto the battlefield tapped.`);
        sba();
    },
    async ec_sproutingGoblin(P, e, t, src) {
        if (!src.kicked) return;
        const pool = P.library.filter(c => /\bLand\b/.test(c.card.type) && /\b(Plains|Island|Swamp|Mountain|Forest)\b/.test(c.card.type));
        log(`${P.name} ${you(P) ? 'search' : 'searches'} ${you(P) ? 'your' : 'their'} library for a land card with a basic land type.`);
        const c = pool.length ? await pickOwn(P, pool, `${src.card.name}: search for a land card with a basic land type`, { optional: true }) : null;
        if (c) { pull(P.library, c); P.hand.push(c); log(`${P.name} reveals ${c.card.name} and puts it into their hand.`); }
        shuffle(P.library);
    }
});
