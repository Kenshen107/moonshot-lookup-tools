// Spellslinger Duels - engine pieces for the Bob, Reluctant HYDRA Agent Commander deck (2026-12-22). Wordings: rules/bob1.js. CMD ids start with bb_.
// Cards: Bob, Imp's Mischief, Bloodchief Ascension, Fire Navy Trebuchet, Gaius van Baelsar, Leech Collector, Scheming Silvertongue, Ninja Teen, Tinybones Joins Up.

// A person's life loss goes through the same life watcher the rest of the game uses (so "lost life this turn" and the loseLife event see it)
function bbLose(X, n) {
    if (!X || X.out || !(n > 0)) return;
    X.life -= n; log(`${X.name} ${you(X) ? 'lose' : 'loses'} ${n} life.`);
    if (typeof lifeWatch === 'function') lifeWatch();
}
const bbMV = it => {
    const c = it.o.card, xs = ((c.cost || '').match(/\{X\}/g) || []).length;
    return (c.cmc || 0) + xs * (it.xVal || it.x || 0);
};
// A spell with exactly one target: it has a target and no other chosen picks
const bbSingleTarget = it => it.kind === 'spell' && !!it.target && !(it.multi && ((it.multi.pre || []).filter(Boolean).length || ((it.multi.list || []).length > 1)));

// ---- "bb:single" target filter for stack objects ----
{
    const sm = stackMatches;
    stackMatches = function (it, filter) {
        if (filter === 'bb:single') return bbSingleTarget(it);
        return sm.apply(this, arguments);
    };
}

// ---- "for the first time each turn you gain life": tag the event before anything listens ----
{
    const f = fire;
    fire = function (ev, ctx = {}) {
        if (G && ev === 'gainLife' && ctx && ctx.P && (ctx.n || 0) > 0) { ctx.bbFirst = ctx.P.bbGainT !== G.turn; ctx.P.bbGainT = G.turn; }
        // a sneaked creature spell enters tapped and attacking (before anything that watches it enter looks at it)
        if (G && ev === 'enters' && ctx && ctx.o && ctx.o.bbSneaked === G.turn) {
            const o = ctx.o; delete o.bbSneaked;
            if (isCreature(o)) { o.tapped = true; if (!G.attackers.includes(o.uid)) G.attackers.push(o.uid); if (o.bbSneakAtkTo !== undefined) o.atkTo = o.bbSneakAtkTo; log(`${o.card.name} enters tapped and attacking.`); }
        }
        return f.apply(this, arguments);
    };
}

Object.assign(TRIG_FN, {
    bb_aloneSelf: (o, ctx) => !!ctx.list && ctx.list.length === 1 && ctx.list[0] === o,
    bb_youAttack: (o, ctx) => !!ctx.list && G.active === o.owner && ctx.list.some(x => x.owner === o.owner),
    bb_firstGain: (o, ctx) => !!ctx.P && ctx.P.i === o.owner && !!ctx.bbFirst,
    bb_main2Gain2: (o, ctx) => { const P = G.players[o.owner]; return G.active === o.owner && P.gainedTurn === G.turn && (P.gainedAmt || 0) >= 2; },
    bb_myCreatureLeaves: (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && /\bCreature\b/.test(ctx.o.card.type),
    bb_myLegendEnters: (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && isCreature(ctx.o) && /\bLegendary\b/.test(ctx.o.card.type),
    bb_ascEnd: (o, ctx) => foes(G.players[o.owner]).some(F => F.lostTurn === G.turn && (F.lostN || 0) >= 2),
    bb_ascGy: (o, ctx) => !!ctx.P && ctx.P.i !== o.owner && (o.ctr && o.ctr.quest || 0) >= 3
});
Object.assign(CMD_SCORE, { bb_imp: () => 0, bb_eachSac: () => 3, bb_tinyDiscard: () => 3, bb_tinyMill: () => 3 });

// ---- Sneak (CR 702.190): cast it after blockers if you also return an unblocked attacker you control to hand; a creature spell enters tapped and attacking ----
// Ninja Teen's level 3 gives every creature card in your graveyard sneak {3}{B} and lets you cast it that way.
const bbClassFlag = (x, f) => !!Rx(x).lvlFlagsAt && !lostAbilities(x) && Rx(x).lvlFlagsAt.some(a => a.f === f && (x.level || 1) >= a.lvl);
const bbSneakGrant = (P, o) => P.gy.includes(o) && Rx(o).kind === 'creature' && P.bf.some(x => bbClassFlag(x, 'sneakGrant'));
{
    const cao = castAsOk;
    castAsOk = function (P, o, mode) {
        if (mode === 'sneak' && !Rx(o).sneak && bbSneakGrant(P, o)) return G.active === P.i && G.phase === 'afterBlocks' && typeof frSneakAttackers === 'function' && frSneakAttackers(P).length > 0;
        return cao.apply(this, arguments);
    };
    const co = costOf;
    costOf = function (P, o) {
        if (o.castAs === 'sneak' && !Rx(o).sneak && bbSneakGrant(P, o) && castAsOk(P, o, 'sneak')) { o._delve = 0; o._free = false; return parseCost('{3}{B}'); }
        return co.apply(this, arguments);
    };
    // the returned attacker's target is where a sneaked creature attacks
    frSneakReturn = async function (P, o) {
        const pool = frSneakAttackers(P); if (!pool.length) return;
        const x = await frPick(P, pool, `${o.card.name}: return an unblocked attacker you control to your hand (sneak)`, { rank: (a, b) => (a.card.cmc || 0) - (b.card.cmc || 0) });
        if (x) {
            o.bbSneakAtkTo = x.atkTo; o.bbSneaked = G.turn;
            G.attackers = G.attackers.filter(u => u !== x.uid); leaveBattlefield(x, 'hand'); log(`${P.name} ${you(P) ? 'return' : 'returns'} ${x.card.name} to hand (sneak).`);
        }
    };
}

// ---- Bob: return him to hand, then each opponent loses 2 and you gain 2 ----
Object.assign(CMD, {
    bb_bob(P, e, t, src) {
        if (!src || !onBf(src.uid)) return;
        leaveBattlefield(src, 'hand');
        if (onBf(src.uid)) return;
        log(`${src.card.name} returns to its owner's hand.`);
        foes(P).forEach(F => bbLose(F, 2));
        gainLifeFor(P, 2);
    },
    // Imp's Mischief: the new target is chosen as it resolves (CR 115.7a); it must be legal and different when one exists
    async bb_imp(P, e, t, src) {
        const it = t && t.item;
        if (!it || it.kind !== 'spell' || !G.stack.includes(it)) return;
        const mv = bbMV(it);
        const te = firstTargetEffect(it.o);
        if (te && it.target) {
            const cands = validTargets(it.P, te, it.o).filter(v => !sameTarget(v, it.target));
            if (!cands.length) log(`${it.name} has no other legal target.`);
            else {
                let pick;
                const owner = v => v.o ? v.o.owner : (v.p ? v.p.i : (v.item ? v.item.P.i : -1));
                if (P.isAI || AUTOPLAY) {
                    const harmful = te.good === false || te.good === undefined;
                    const mine = cands.filter(v => (owner(v) === it.P.i) === harmful);
                    pick = (mine.length ? mine : cands).slice().sort((a, b) => (b.o ? permValue(b.o) : 5) - (a.o ? permValue(a.o) : 5))[0];
                } else {
                    const label = v => v.o ? `${v.o.card.name} (${G.players[v.o.owner].name})` : v.p ? v.p.name : (v.item ? `${v.item.name} (on the stack)` : '?');
                    const names = cands.map((v, k) => `${label(v)} #${k + 1}`);
                    const w = await pickWord(P, `${src.card.name}: choose the new target for ${it.name}`, names);
                    pick = cands[Math.max(0, names.indexOf(w))];
                }
                if (pick) { it.target = pick; log(`${it.name} now targets ${pick.o ? pick.o.card.name : pick.p ? pick.p.name : pick.item.name}.`); }
            }
        }
        if (mv > 0) bbLose(P, mv);
    },
    // Bloodchief Ascension
    async bb_ascQuest(P, e, t, src) {
        if (!src || !onBf(src.uid)) return;
        if (!foes(P).some(F => F.lostTurn === G.turn && (F.lostN || 0) >= 2)) return;
        if (!(P.isAI || AUTOPLAY) && !(await askYes(P, `${src.card.name}: put a quest counter on it?`, { card: src.card }))) return;
        addNamedCounter(src, 'quest', 1); log(`${src.card.name} gets a quest counter (${src.ctr.quest}).`);
    },
    async bb_ascDrain(P, e, t, src) {
        const raw = G.ctxRaw || {}, X = raw.P, cards = (raw.cards || []).slice();
        if (!X || X.out || !src) return;
        for (const c of cards) {
            if (!onBf(src.uid) || ((src.ctr && src.ctr.quest) || 0) < 3 || X.out) break; // intervening "if" (603.4), checked again for each card
            if (!(P.isAI || AUTOPLAY) && !(await askYes(P, `${src.card.name}: have ${X.name} lose 2 life for ${c.card.name}?`, { card: src.card }))) continue;
            bbLose(X, 2); gainLifeFor(P, 2);
        }
    },
    // Fire Navy Trebuchet: the token attacks the same player as the creatures that attacked (a person picks when they sent attackers at several)
    async bb_boulder(P, e, t, src) {
        await applyEffect(P, { t: 'token', n: 1, p: 2, q: 1, name: 'colorless Construct', named: 'Ballistic Boulder', artifact: true, kw: ['flying'], attacking: true, sacEnd: true }, null, src);
        const tok = G.lastMade;
        if (!tok || !onBf(tok.uid)) return;
        const targets = [...new Set(P.bf.filter(x => (G.attackers || []).includes(x.uid) && x !== tok && x.atkTo !== undefined).map(x => x.atkTo))];
        if (!targets.length) return;
        let to = targets[0];
        if (targets.length > 1) {
            const counts = {}; P.bf.filter(x => (G.attackers || []).includes(x.uid) && x !== tok && x.atkTo !== undefined).forEach(x => { counts[x.atkTo] = (counts[x.atkTo] || 0) + 1; });
            if (P.isAI || AUTOPLAY) to = targets.slice().sort((a, b) => counts[b] - counts[a])[0];
            else { const names = targets.map(i => G.players[i].name); const w = await pickWord(P, `${src.card.name}: which player does Ballistic Boulder attack?`, names); to = targets[Math.max(0, names.indexOf(w))]; }
        }
        tok.atkTo = to;
    },
    bb_loseOpp1(P, e, t, src) { foes(P).forEach(F => bbLose(F, 1)); },
    // Gaius van Baelsar: every player chooses (starting with the active player), then they are sacrificed together
    async bb_eachSac(P, e, t, src) {
        const A = G.active, order = [];
        for (let k = 0; k < G.players.length; k++) { const X = G.players[(A + k) % G.players.length]; if (!X.out) order.push(X); }
        const fits = x => e.kind === 'token' ? isCreature(x) && x.token : e.kind === 'nontoken' ? isCreature(x) && !x.token : /\bEnchantment\b/.test(x.card.type);
        const chosen = [];
        for (const X of order) {
            const pool = X.bf.filter(fits);
            if (!pool.length) continue;
            let pick;
            if (pool.length === 1) pick = pool[0];
            else if (X.isAI || AUTOPLAY) pick = pool.slice().sort((a, b) => (isCreature(a) ? creatureValue(a) : permValue(a)) - (isCreature(b) ? creatureValue(b) : permValue(b)))[0];
            else pick = await pickCard(X, pool, `${src.card.name}: choose ${e.kind === 'token' ? 'a creature token' : e.kind === 'nontoken' ? 'a nontoken creature' : 'an enchantment'} to sacrifice`, { required: true }) || pool[0];
            chosen.push([X, pick]);
        }
        for (const [X, o] of chosen) { if (!onBf(o.uid)) continue; log(`${X.name} ${you(X) ? 'sacrifice' : 'sacrifices'} ${o.card.name}.`); fire('sacrificed', { o }); dieOrLeave(o, 'gy'); }
    },
    // Tinybones Joins Up: "any number of target players", chosen as the trigger goes on the stack
    async bb_tinyDiscard(P, e, t, src) {
        for (const X of await bbTinyPlayers(P, src, 'discard')) {
            if (X.out || !X.hand.length) continue;
            const d = await chooseDiscard(X, src.card.name); if (!d) continue;
            pull(X.hand, d); X.gy.push(d); d.discardTurn = G.turn; noteDiscard(X, 1); discardByOpp(d, P);
            log(`${X.name} ${you(X) ? 'discard' : 'discards'} ${d.card.name}.`); // the 'discarded' event comes from the discard marker (15-rules-conditions.js)
        }
    },
    async bb_tinyMill(P, e, t, src) {
        for (const X of await bbTinyPlayers(P, src, 'mill')) { if (X.out) continue; doMill(X, 1); bbLose(X, 1); }
    }
});
// the players a person chose as the trigger went on the stack; the computer picks opponents (for the discard, those holding cards)
async function bbTinyPlayers(P, src, kind) {
    const pre = slPre(kind === 'discard' ? 'bb_tinyDiscard' : 'bb_tinyMill');
    const all = G.players.filter(X => !X.out && !(has2(X)));
    if (pre && Array.isArray(pre.v)) return pre.v.filter(X => all.includes(X));
    const def = foes(P).filter(F => kind === 'mill' ? F.library.length > 0 : F.hand.length > 0);
    if (P.isAI || AUTOPLAY) return def;
    return await pickPlayers(P, `${src.card.name}: choose any number of target players`, all, def);
}
const has2 = X => !!X.hexproofPlayer; // no card in the game gives a player hexproof yet; kept so the target rule has one place to change
Object.assign(PRE_CMD, {
    async bb_tinyDiscard(P, src) { return bbTinyPre(P, src, 'discard'); },
    async bb_tinyMill(P, src) { return bbTinyPre(P, src, 'mill'); }
});
async function bbTinyPre(P, src, kind) {
    const all = G.players.filter(X => !X.out);
    const def = foes(P).filter(F => kind === 'mill' ? F.library.length > 0 : F.hand.length > 0);
    return await pickPlayers(P, `${src.card.name}: choose any number of target players (${kind === 'discard' ? 'each discards a card' : 'each mills a card and loses 1 life'})`, all, def);
}
Object.assign(AI_PRE, {
    bb_tinyDiscard(P) { return foes(P).filter(F => F.hand.length > 0); },
    bb_tinyMill(P) { return foes(P).filter(F => F.library.length > 0); }
});
TRIG_FN.miserSpell = (o, ctx) => !!ctx.P && ctx.P.i === o.owner && !!ctx.o && !/\b(Creature|Land)\b/.test(ctx.o.card.type); // Bone Miser
