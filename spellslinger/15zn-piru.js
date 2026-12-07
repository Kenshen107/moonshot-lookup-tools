// Spellslinger Duels - engine pieces for the Piru, the Volatile Mardu deck (2026-12-02). Wordings: rules/piru.js. CMD ids start with pr_.
// Approximations (nothing is marked Partly): choices inside resolving spells are made as they resolve (Call the Coppercoats' opponents,
// Benevolent Offering's opponent); Judith's first mode gives the spell deathtouch and lifelink for its damage (life gained equals the damage dealt);
// Kambal copies the tokens made together by one effect; Athreos only returns nontoken cards that reach a graveyard or exile from the battlefield.

TRIG_FN.pr_oppEnd = (o, ctx) => G.active !== o.owner;
TRIG_FN.pr_oppTokenMade = (o, ctx) => !!ctx.P && ctx.P.i !== o.owner;
TRIG_FN.pr_myTokenMade = (o, ctx) => !!ctx.P && ctx.P.i === o.owner;

(function () {
    // tokens made together, so Kambal can copy each one
    const f = fire;
    fire = function (ev, ctx = {}) {
        if (ev === 'enters' && ctx.o && ctx.o.token && G) (G.prNewTok = G.prNewTok || []).push(ctx.o);
        return f.apply(this, arguments);
    };
    // Goblin Spymaster's token: creatures you control attack each combat if able
    const fa = forcedAttack;
    forcedAttack = function (o) { return fa.apply(this, arguments) || allPerms().some(a => a.owner === o.owner && Rx(a).prAllAttack && !lostAbilities(a)); };
    // Judith: a spell with deathtouch and lifelink
    const dm = damage;
    damage = function (target, n, src) {
        const isP = target && target.life !== undefined;
        const before = target ? (isP ? target.life : target.dmg) : 0;
        const r = dm.apply(this, arguments);
        try {
            if (src && src.prDtLl === G.turn && n > 0 && src.owner !== undefined && target) {
                const dealt = isP ? before - target.life : target.dmg - before;
                if (dealt > 0) {
                    gainLifeFor(G.players[src.owner], dealt);
                    if (!isP && target.uid !== undefined && onBf(target.uid) && isCreature(target) && !has(target, 'indestructible')) destroy(target, src);
                }
            }
        } catch (e) { /* never let a watcher stop the game */ }
        return r;
    };
    // Athreos: a creature with a coin counter that dies or is exiled comes back under his controller's control
    const lb = leaveBattlefield;
    leaveBattlefield = function (o, zone) {
        const had = !!(o && o.ctr && o.ctr.coin > 0 && !o.token && G && onBf(o.uid));
        const r = lb.apply(this, arguments);
        if (had && (zone === 'gy' || zone === 'exile')) {
            try {
                const ath = allPerms().find(a => Rx(a).prAthreos && !lostAbilities(a));
                const X = G.players[o.realOwner ?? o.owner];
                if (ath && X && (X.gy.includes(o) || X.exile.includes(o))) {
                    const C = G.players[ath.owner];
                    log(`${ath.card.name} returns ${o.card.name} to the battlefield under ${you(C) ? 'your' : C.name + "'s"} control.`);
                    putOntoBattlefield(C, o, false);
                }
            } catch (e) { /* ignore */ }
        }
        return r;
    };
})();

// pick one opponent: the computer takes the one with the most life, a person chooses
async function prPickFoe(P, title) {
    const fs = foes(P);
    if (fs.length <= 1) return fs[0] || null;
    if (P.isAI || AUTOPLAY) return fs.slice().sort((a, b) => b.life - a.life)[0];
    return (await pickPlayer(P, fs, title)) || fs[0];
}

Object.assign(CMD_SCORE, { pr_offering: () => 7, pr_coppercoats: () => 5, pr_entrap: () => 6, pr_cadets: () => 5, pr_oppTokens: () => 0, pr_spellDtLl: () => 0 });
Object.assign(CMD, {
    // Akroan Horse: an opponent gains control of it
    async pr_horseGive(P, e, t, src) {
        if (!onBf(src.uid)) return;
        const F = await prPickFoe(P, 'Akroan Horse: give it to');
        if (F) giveControl(src, F);
    },
    // "each opponent creates ..." (Akroan Horse's Soldiers, Tribute to Horobi's Rats, Eiganjo Uprising's Samurai)
    async pr_oppTokens(P, e, t, src) {
        const n = e.n - (e.minus || 0); if (n <= 0) return;
        for (const F of foes(P)) await applyEffect(F, { t: 'token', n, p: e.p, q: e.q, name: e.tname, kw: e.kw || [] }, null, src);
    },
    // Athreos: a coin counter on another creature (the computer marks an opposing creature, or its own best one if none)
    async pr_coin(P, e, t, src) {
        const pool = allPerms().filter(x => isCreature(x) && x !== src && !x.token && !has(x, 'hexproof') && !has(x, 'shroud'));
        if (!pool.length) return;
        const pre = slPre('pr_coin');
        const tgt = pre && pre.v && pool.includes(pre.v) ? pre.v : P.isAI || AUTOPLAY
            ? pool.slice().sort((a, b) => ((a.owner === P.i ? 0 : 3) + creatureValue(a)) - ((b.owner === P.i ? 0 : 3) + creatureValue(b)))[pool.some(x => x.owner !== P.i) ? pool.length - 1 : pool.length - 1]
            : await pickCard(P, pool, `${src.card.name}: put a coin counter on`, { required: true });
        const x = tgt || pool[0];
        x.ctr.coin = (x.ctr.coin || 0) + 1;
        log(`${src.card.name} puts a coin counter on ${x.card.name}.`);
    },
    // Benevolent Offering: both halves, each choosing an opponent
    async pr_offering(P, e, t, src) {
        const F = await prPickFoe(P, 'Benevolent Offering: choose');
        if (F) {
            await applyEffect(P, { t: 'token', n: 3, p: 1, q: 1, name: 'white Spirit', kw: ['flying'] }, null, src);
            await applyEffect(F, { t: 'token', n: 3, p: 1, q: 1, name: 'white Spirit', kw: ['flying'] }, null, src);
        }
        const G2 = await prPickFoe(P, 'Benevolent Offering: choose');
        if (G2) {
            gainLifeFor(P, 2 * P.bf.filter(isCreature).length);
            gainLifeFor(G2, 2 * G2.bf.filter(isCreature).length);
        }
    },
    // Call the Coppercoats: 1 + (extra targets paid for) opponents; tokens equal to the creatures they control
    async pr_coppercoats(P, e, t, src) {
        const n = 1 + (src.kickN || 0), fs = foes(P);
        if (!fs.length) return;
        let chosen;
        const pre = slPre('pr_coppercoats');
        if (pre && Array.isArray(pre.v)) chosen = pre.v.filter(F => fs.includes(F)).slice(0, n);
        else if (P.isAI || AUTOPLAY || fs.length === 1) chosen = fs.slice().sort((a, b) => b.bf.filter(isCreature).length - a.bf.filter(isCreature).length).slice(0, n);
        else chosen = (await pickPlayers(P, `${src.card.name}: choose up to ${n} opponents`, fs, [])).slice(0, n);
        const x = chosen.reduce((s, F) => s + F.bf.filter(isCreature).length, 0);
        if (x > 0) await applyEffect(P, { t: 'token', n: x, p: 1, q: 1, name: 'white Human Soldier', kw: [] }, null, src);
        else log(`${src.card.name}: those opponents control no creatures.`);
    },
    // Entrapment Maneuver
    async pr_entrap(P, e, t, src) {
        const V = t && t.p; if (!V) return;
        const pool = V.bf.filter(x => isCreature(x) && (G.attackers || []).includes(x.uid));
        if (!pool.length) { log(`${V.name} has no attacking creature to sacrifice.`); return; }
        const sac = await chooseFrom(V, pool, `${src.card.name}: sacrifice an attacking creature`, false);
        if (!sac) return;
        const x = Math.max(0, tou(sac));
        log(`${V.name} ${you(V) ? 'sacrifice' : 'sacrifices'} ${sac.card.name}.`);
        fire('sacrificed', { o: sac }); dieOrLeave(sac, 'gy');
        if (x > 0) await applyEffect(P, { t: 'token', n: x, p: 1, q: 1, name: 'white Soldier', kw: [] }, null, src);
    },
    // Germinate Recruits
    async pr_cadets(P, e, t, src) {
        const x = lifeGainedNow(P);
        if (x > 0) await applyEffect(P, { t: 'token', n: x, p: 2, q: 2, name: 'colorless Wizard Soldier', kw: [], named: 'Cadet' }, null, src);
        else log(`${P.name} has gained no life this turn.`);
    },
    // Goblin Spymaster: the token goes to the opponent whose end step it is
    async pr_spyToken(P, e, t, src) {
        const A = G.players[G.active]; if (!A || A.out || A.i === P.i) return;
        await applyEffect(A, { t: 'token', n: 1, p: 1, q: 1, name: 'red Goblin', kw: [], text: 'Creatures you control attack each combat if able.' }, null, src);
    },
    // Judith: that spell gains deathtouch and lifelink
    pr_spellDtLl(P, e, t, src) {
        const o = G.ctxRaw && G.ctxRaw.o; if (!o) return;
        o.prDtLl = G.turn;
        log(`${o.card.name} gains deathtouch and lifelink.`);
    },
    // Kambal: a tapped copy of each token an opponent just made
    async pr_kambalCopy(P, e, t, src) {
        const mine = G.prNewTok || []; G.prNewTok = [];
        const toks = mine.filter(x => x.owner !== P.i && !x.prCopy && (G.players[x.owner].bf.includes(x)));
        for (const x of toks) {
            const c = tokenCopyOf(P, x.card);
            c.tapped = true; c.prCopy = true;
        }
    },
    // Ob Nixilis, the Adversary: +1
    async pr_obPlus(P, e, t, src) {
        for (const F of foes(P)) {
            const disc = F.hand.length && (F.isAI || AUTOPLAY ? F.hand.length >= 3 : await askYes(F, `${src.card.name}: discard a card? (No = lose 2 life)`, { card: src.card, yes: 'Discard', no: 'Lose 2 life' }));
            if (disc) {
                const c = F.isAI || AUTOPLAY ? F.hand.slice().sort((a, b) => (a.card.cmc || 0) - (b.card.cmc || 0))[0] : await pickCard(F, F.hand, `${src.card.name}: discard a card`, { required: true });
                if (c) { pull(F.hand, c); F.gy.push(c); log(`${F.name} ${you(F) ? 'discard' : 'discards'} ${c.card.name}.`); fire('discarded', { P: F, o: c }); continue; }
            }
            F.life -= 2; F.lostTurn = G.turn; log(`${F.name} ${you(F) ? 'lose' : 'loses'} 2 life.`); fire('loseLife', { P: F, n: 2 });
        }
        if (P.bf.some(x => isCreature(x) && (hasType(x, 'Demon') || hasType(x, 'Devil')))) gainLifeFor(P, 2);
    },
    // Ob Nixilis casualty copy: a nonlegendary token copy with X loyalty
    async pr_obCopy(P, e, t, src) {
        const tok = tokenCopyOf(P, src.card);
        tok.card.type = String(tok.card.type).replace(/Legendary /, '');
        tok.ctr.loyalty = Math.max(0, e.x || 0);
        log(`${tok.card.name} enters with ${tok.ctr.loyalty} loyalty (casualty).`);
    }
});

// ---- second batch: Plague of Vermin, Rise of the Deathbringer, Stuffy Doll, The Queen of Dale, Yes Man ----
TRIG_FN.pr_selfLeaves = (o, ctx) => ctx.o === o;
TRIG_FN.pr_firstNoncreature = (o, ctx) => !!ctx.P && ctx.P.i !== o.owner && !!ctx.o && !isCreature(ctx.o) && Rx(ctx.o).kind !== 'land' && !!ctx.P.prNc && ctx.P.prNc.turn === G.turn && ctx.P.prNc.n === 1;
(function () {
    const f = fire;
    fire = function (ev, ctx = {}) {
        if (ev === 'cast' && ctx.P && ctx.o && G && !(Rx(ctx.o).kind === 'creature' || /\bCreature\b/.test(ctx.o.card.type) && Rx(ctx.o).kind !== 'instant' && Rx(ctx.o).kind !== 'sorcery')) {
            const X = ctx.P, c = X.prNc && X.prNc.turn === G.turn ? X.prNc : (X.prNc = { turn: G.turn, n: 0 });
            c.n++;
        }
        return f.apply(this, arguments);
    };
    // Stuffy Doll: damage dealt to it is dealt to the chosen player
    const dm = damage;
    damage = function (target, n, src) {
        const r = dm.apply(this, arguments);
        try {
            if (target && target.uid !== undefined && n > 0 && Rx(target).prDoll && !lostAbilities(target) && target.dollP !== undefined) {
                const V = G.players[target.dollP];
                if (V && !V.out) { log(`${target.card.name} deals ${n} damage to ${V.name}.`); dm.call(this, V, n, target); }
            }
        } catch (e) { /* ignore */ }
        return r;
    };
    // Yes Man: only during your turn
    const ca = canActivate;
    canActivate = function (P, o, a) { if (a && a.prYes && G.active !== o.owner) return false; return ca.apply(this, arguments); };
})();
Object.assign(CMD_SCORE, { pr_plague: () => 0, pr_deathDraw: () => 6, pr_dollChoose: () => 0, pr_dollSelf: () => 0, pr_yesMan: () => 0 });
Object.assign(CMD, {
    // Echo of Death's Wail: gain control of all Rat tokens
    pr_ratsGain(P, e, t, src) { allPerms().filter(x => x.token && hasType(x, 'Rat') && x.owner !== P.i).forEach(x => giveControl(x, P)); },
    // Plague of Vermin: rounds of paying life, then Rats for each life paid
    async pr_plague(P, e, t, src) {
        const order = [P, ...foes(P)];
        const paid = {}; order.forEach(X => { paid[X.i] = 0; });
        for (let round = 0; round < 12 && !G.over; round++) {
            let any = false;
            for (const X of order) {
                if (X.out || X.life <= 1) continue;
                let pay = 0;
                if (X.isAI || AUTOPLAY) pay = round === 0 && X === P ? Math.max(0, Math.min(4, Math.floor((X.life - 8) / 5))) : 0;
                else pay = await askNumber(X, `${src.card.name}: pay any amount of life for 1/1 Rats?`, 0, X.life - 1, 0, { card: src.card, ok: 'Pay' });
                pay = Math.max(0, Math.min(X.life - 1, pay || 0));
                if (pay > 0) { X.life -= pay; X.lostTurn = G.turn; paid[X.i] += pay; any = true; log(`${X.name} ${you(X) ? 'pay' : 'pays'} ${pay} life.`); fire('loseLife', { P: X, n: pay }); }
            }
            if (!any) break;
        }
        for (const X of order) if (paid[X.i] > 0) await applyEffect(X, { t: 'token', n: paid[X.i], p: 1, q: 1, name: 'black Rat', kw: [] }, null, src);
    },
    // Rise of the Deathbringer, first mode
    pr_deathDraw(P, e, t, src) {
        const n = Math.max(0, ...P.bf.filter(isCreature).map(x => pow(x)));
        if (n <= 0) return;
        drawCards(P, n);
        P.life -= n; P.lostTurn = G.turn; log(`${P.name} ${you(P) ? 'lose' : 'loses'} ${n} life.`); fire('loseLife', { P, n });
    },
    // Stuffy Doll: choose a player as it enters (the computer chooses its most dangerous opponent)
    async pr_dollChoose(P, e, t, src) {
        const all = G.players.filter(x => !x.out);
        let V;
        if (P.isAI || AUTOPLAY) V = foes(P).slice().sort((a, b) => b.life - a.life)[0] || all[0];
        else V = (await pickPlayer(P, all, `${src.card.name}: choose a player`)) || all[0];
        src.dollP = V.i;
        log(`${src.card.name}: ${V.name} is the chosen player.`);
    },
    // Stuffy Doll: {T}: it deals 1 damage to itself (and so 1 to the chosen player)
    pr_dollSelf(P, e, t, src) { if (onBf(src.uid)) damage(src, 1, src); },
    // Yes Man: give it to an opponent, draw two, quest counter
    pr_yesMan(P, e, t, src) {
        const F = t && t.p; if (!F || !onBf(src.uid)) return;
        if (giveControl(src, F)) { drawCards(P, 2); src.ctr.quest = (src.ctr.quest || 0) + 1; log(`${src.card.name} gets a quest counter.`); }
    },
    async pr_wildCard(P, e, t, src) {
        const n = src.ctr && src.ctr.quest || 0; if (n <= 0) return;
        const X = G.players[src.realOwner ?? src.owner]; if (!X || X.out) return;
        await applyEffect(X, { t: 'token', n, p: 1, q: 1, name: 'white Soldier', kw: [], tapped: true }, null, src);
    }
});

// ---- targets chosen as the spell is cast or the ability goes on the stack (CR 601.2c), for a person ----
Object.assign(PRE_CMD, {
    // Athreos: another target creature
    async pr_coin(P, src) { const pool = allPerms().filter(x => isCreature(x) && x !== src && slLegal(P, x)); return pool.length ? await slAsk(P, pool, `${src.card.name}: choose another target creature for the coin counter`, true) : null; },
    // Call the Coppercoats: one opponent, and one more for each {1}{W} paid
    async pr_coppercoats(P, src) {
        const fs = foes(P), n = 1 + (src.kickN || 0);
        if (fs.length <= 1) return fs.slice();
        return (await pickPlayers(P, `${src.card.name}: choose up to ${n} target opponent${n > 1 ? 's' : ''}`, fs, [])).slice(0, n);
    },
    // Fire Covenant: X is announced first (CR 601.2b), then the targets and how the damage is divided (601.2c-d); the life is paid with the other costs
    async pr_covenant(P, src) {
        delete src.preLifeX;
        if (!(Rx(src).addCost && Rx(src).addCost.lifeX)) return undefined; // Infernal Harvest, Nahiri's Sacrifice: X is paid another way
        const max = Math.max(0, P.life - 1);
        if (max < 1) return false;
        const x = await askNumber(P, `${src.card.name}: pay how much life (X)?`, 1, max, Math.min(3, max), { card: src.card, ok: 'Choose X' });
        if (!(x >= 1 && x <= max)) return false;
        const out = [];
        for (let k = 0; k < Math.min(x, 40); k++) {
            const pool = allPerms().filter(c => isCreature(c) && slLegal(P, c) && !out.includes(c));
            if (!pool.length) break;
            const c = await slAsk(P, pool, `${src.card.name}: choose target creature ${out.length + 1} of at most ${x} (skip to stop)`, k === 0);
            if (!c) break; out.push(c);
        }
        if (!out.length) return false;
        const amts = await splitDamage(P, x, out.map(o => ({ o })), 'Damage');
        src.preLifeX = x;
        return { x, targets: out, amts };
    }
});
Object.assign(CMD_SCORE, { pr_covenant: () => 6 });
Object.assign(CMD, {
    // Fire Covenant: X damage divided among target creatures (X = life paid)
    async pr_covenant(P, e, t, src) {
        const pre0 = slPre('pr_covenant');
        // e.n is the reader's X placeholder (97) here, never a real amount: X is what was paid as the spell was cast
        const X = Math.max(0, e.n === 97 ? (pre0 && pre0.v ? pre0.v.x : (src.xVal | 0)) : (e.n | 0)); if (X <= 0) return;
        const pre = pre0;
        let tg;
        if (pre && pre.v && pre.v.targets) {
            const ok = pre.v.targets.map((o, i) => ({ o, a: pre.v.amts[i] })).filter(r => onBf(r.o.uid) && isCreature(r.o));
            for (const r of ok) { damage(r.o, r.a, src); log(`${src.card.name} deals ${r.a} damage to ${r.o.card.name}.`); }
            sba(); return;
        }
        else {
            const de = { t: 'dmg', n: X, target: 'creature', div: 99 }, valid = validTargets(P, de, src);
            if (!valid.length) return;
            tg = await divideTargets(P, de, valid[0], src);
        }
        tg = tg.slice(0, X);
        if (!tg.length) { log(`${src.card.name}: no target.`); return; }
        const amts = await splitDamage(P, X, tg, 'Damage');
        for (let i = 0; i < tg.length; i++) if (amts[i] > 0 && tg[i].o && onBf(tg[i].o.uid)) { damage(tg[i].o, amts[i], src); log(`${src.card.name} deals ${amts[i]} damage to ${tg[i].o.card.name}.`); }
        sba();
    }
});
