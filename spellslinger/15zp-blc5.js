// Spellslinger Duels - engine pieces for Bloomburrow Commander round 5 (2026-12-11). Wordings: rules/blc5.js. CMD ids start with blc_.
// Built to the cards' own text, no approximations (owner's rule of 2026-12-11).

TRIG_FN.blc_selfLeaves = (o, ctx) => ctx.o === o;
TRIG_FN.blc_expend6 = (o, ctx) => !!ctx.P && ctx.P.i === o.owner && ctx.n === 6;
TRIG_FN.blc_otherCreatureMine = (o, ctx) => !!ctx.o && ctx.o !== o && ctx.o.owner === o.owner && isCreature(ctx.o);
TRIG_FN.blc_augHaste = (o, ctx) => !!ctx.o && ctx.o !== o && ctx.o.owner === o.owner && isCreature(ctx.o) && basePT(ctx.o, 'p') === 1;
TRIG_FN.blc_augNotCast = (o, ctx) => !!ctx.o && ctx.o !== o && ctx.o.owner === o.owner && isCreature(ctx.o) && !ctx.o.blcWasCast;

(function () {
    const f = fire;
    fire = function (ev, ctx = {}) {
        if (G && ev === 'cast' && ctx.o) {
            ctx.o.blcWasCast = true; // "if it wasn't cast": the permanent spell that resolves is the cast object
            if (ctx.P && ctx.P.blcUncounter === G.turn && Rx(ctx.o).kind === 'creature') ctx.o.noCounter = true; // Domri
        }
        const r = f.apply(this, arguments);
        try {
            if (G && ev === 'attacks' && ctx.list && ctx.list.length) {
                const P = G.players[G.active];
                // Echoing Assault: one trigger for each player that is attacked
                const as = P.bf.filter(a => Rx(a).blcAssault && !lostAbilities(a));
                if (as.length) for (const g of attackGroups(P)) for (const a of as) (G.trigQ = G.trigQ || []).push({ P, o: a, effects: [{ t: 'cmd', id: 'blc_assault', def: g.d }] });
                // Grothama: every other attacking creature may fight it
                for (const gr of allPerms().filter(x => Rx(x).blcGroth && !lostAbilities(x))) for (const c of ctx.list) if (c !== gr && onBf(c.uid) && isCreature(c)) (G.trigQ = G.trigQ || []).push({ P: ctrl(c) || G.players[c.owner], o: c, effects: [{ t: 'cmd', id: 'blc_grothFight', gUid: gr.uid }] });
            }
            if (G && ev === 'dealsDamage' && G.inCombatDamage && ctx.src && ctx.src.blcTamiyo && G.turn < ctx.src.blcTamiyo.until && ctx.n > 0) {
                const by = G.players[ctx.src.blcTamiyo.by], tm = ctx.src.blcTamiyo.src;
                if (by && !by.out) (G.trigQ = G.trigQ || []).push({ P: by, o: tm && onBf(tm.uid) ? tm : ctx.src, effects: [{ t: 'draw', n: 1 }] });
            }
        } catch (e) { /* never let a watcher stop the game */ }
        return r;
    };
    const lb = leaveBattlefield;
    leaveBattlefield = function (o, zone) { if (o) o.blcWasCast = false; return lb.apply(this, arguments); };
    // emblems: Garruk's (+3/+3 and trample)
    const sb = staticBuffs;
    staticBuffs = function (o) {
        const b = sb.apply(this, arguments);
        if (G && isCreature(o) && (G.players[o.owner].emblems || []).includes('garrukHuntsman')) { b.p += 3; b.q += 3; b.kw.push('trample'); }
        return b;
    };
    // Tamiyo's emblem: you may cast spells from your hand without paying their mana costs (not X spells, as with Omniscience: they cost X more than nothing)
    const co = costOf;
    costOf = function (P, o) {
        const c = co.apply(this, arguments);
        if (!G || !c || o._free || !P || !P.hand.includes(o) || o.castAs || Rx(o).kind === 'land' || c.x) return c;
        if ((P.emblems || []).includes('freeSpells')) { o._free = true; return parseCost(''); }
        return c;
    };
    // Pyreswipe Hawk: control lasts only while its controller still controls the Hawk
    const sbaPrev = sba;
    sba = function () {
        const r = sbaPrev.apply(this, arguments);
        try {
            if (G) for (const x of allPerms()) if (x.blcHawk) {
                const h = onBf(x.blcHawk.hawk);
                if (!h || h.owner !== x.blcHawk.by) { const home = G.players[x.realOwner ?? x.owner]; x.blcHawk = null; if (home && !home.out) giveControl(x, home); }
            }
        } catch (e) { /* ignore */ }
        return r;
    };
    // Grothama: damage dealt to it this turn, by the controller of each source
    const dm = damage;
    damage = function (target, n, src) {
        if (G && target && target.card && onBf(target.uid) && Rx(target).blcGroth) {
            const before = target.dmg || 0;
            const r = dm.apply(this, arguments);
            const d = (target.dmg || 0) - before;
            if (d > 0 && src && src.owner !== undefined) {
                const rec = (G.blcGroth = G.blcGroth || {});
                if (!rec[target.uid] || rec[target.uid].turn !== G.turn) rec[target.uid] = { turn: G.turn, by: {} };
                rec[target.uid].by[src.owner] = (rec[target.uid].by[src.owner] || 0) + d;
            }
            return r;
        }
        return dm.apply(this, arguments);
    };
})();

const blcAttackingMine = (P, def) => G.attackers.map(onBf).filter(x => x && isCreature(x) && !x.token && (G.players.length > 2 && x.atkTo != null ? x.atkTo === def : opp(P).i === def));
Object.assign(AI_PRE, {
    blc_tamiyoMark(P) { return P.bf.filter(x => isCreature(x) && !x.sick && !x.tapped).sort((a, b) => pow(b) - pow(a)).slice(0, 2); },
    blc_assault(P, src, e) { return blcAttackingMine(P, e.def).filter(x => !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i)).sort((a, b) => creatureValue(b) - creatureValue(a))[0] || false; },
    blc_hawkSteal(P, src) { return allPerms().filter(x => /\bArtifact\b/.test(x.card.type) && x.owner !== P.i && !has(x, 'shroud') && !has(x, 'hexproof')).sort((a, b) => permValue(b) - permValue(a))[0] || null; }
});
Object.assign(PRE_CMD, {
    async blc_tamiyoMark(P, src) {
        const pool = allPerms().filter(x => isCreature(x) && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i));
        const out = [];
        for (let k = 0; k < 2; k++) { const left = pool.filter(x => !out.includes(x)); if (!left.length) break; const c = await pickCard(P, left, `${src.card.name}: choose up to two target creatures (${k + 1} of 2; skip to stop)`, { optional: true }); if (!c) break; out.push(c); }
        return out;
    },
    async blc_assault(P, src, e) {
        const pool = blcAttackingMine(P, e.def).filter(x => !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i));
        if (!pool.length) return false; // no legal target: the trigger is removed from the stack
        return await pickCard(P, pool, `${src.card.name}: choose target nontoken creature that's attacking ${G.players[e.def].name}`, { required: true });
    },
    async blc_hawkSteal(P, src) {
        const pool = allPerms().filter(x => /\bArtifact\b/.test(x.card.type) && x.owner !== P.i && !has(x, 'shroud') && !(has(x, 'hexproof')));
        if (!pool.length) return null;
        return await pickCard(P, pool, `${src.card.name}: gain control of up to one target artifact`, { optional: true });
    }
});
Object.assign(CMD_SCORE, { blc_domri: () => 3, blc_emblem: () => 6, blc_tamiyoMark: () => 4, blc_copyToken: () => 5, blc_grothFight: () => 0 });
Object.assign(CMD, {
    async blc_domri(P, e, t, src) {
        let c = 'R';
        if (P.isAI || AUTOPLAY) { const want = P.hand.reduce((a, x) => { const r = Rx(x).cost; a.R += r.R || 0; a.G += r.G || 0; return a; }, { R: 0, G: 0 }); c = want.G > want.R ? 'G' : 'R'; }
        else c = (await pickWord(P, `${src.card.name}: add which mana?`, ['{R}', '{G}'])) === '{G}' ? 'G' : 'R';
        P.pool = (P.pool || []).concat([c]);
        P.blcUncounter = G.turn;
        log(`${P.name} ${you(P) ? 'add' : 'adds'} {${c}}. Creature spells ${you(P) ? 'you' : 'they'} cast this turn can't be countered.`);
    },
    blc_emblem(P, e) {
        (P.emblems = P.emblems || []).push(e.id);
        log(`${P.name} ${you(P) ? 'get' : 'gets'} an emblem${e.id === 'garrukHuntsman' ? ': creatures you control get +3/+3 and have trample' : ': you may cast spells from your hand without paying their mana costs'}.`);
    },
    blc_tamiyoMark(P, e, t, src) {
        const pre = slPre('blc_tamiyoMark');
        const list = (pre && Array.isArray(pre.v) ? pre.v : AI_PRE.blc_tamiyoMark(P)).filter(x => onBf(x.uid) && isCreature(x));
        const until = nextTurnOf(P);
        list.forEach(x => { x.blcTamiyo = { by: P.i, until, src }; });
        log(`${list.map(x => x.card.name).join(' and ') || 'No creature'} will draw ${P.name} a card whenever ${list.length === 1 ? 'it deals' : 'either deals'} combat damage until ${you(P) ? 'your' : 'their'} next turn.`);
    },
    blc_selfUnblockable(P, e, t, src) { if (onBf(src.uid)) { src.tkw.push('unblockable'); log(`${src.card.name} can't be blocked this turn.`); } },
    blc_augHaste(P, e, t, src) { const x = G.ctxRaw && G.ctxRaw.o; if (x && onBf(x.uid)) { x.tkw.push('haste'); log(`${x.card.name} gains haste until end of turn.`); } },
    async blc_roseRoom(P, e, t, src) {
        if (!onBf(src.uid)) return;
        const rec = src.blcAlliance && src.blcAlliance.turn === G.turn ? src.blcAlliance : (src.blcAlliance = { turn: G.turn, n: 0 });
        rec.n++;
        if (rec.n <= 2) { await applyEffect(P, { t: 'artToken', kind: 'treasure', n: 1 }, null, src); return; }
        const mx = maxCount(n => !!planPayment(P, parseCost(''), n), 30);
        if (mx <= 0) return;
        let x = 0;
        if (P.isAI || AUTOPLAY) { const tgtLife = foes(P).map(F => F.life).sort((a, b) => a - b)[0]; x = tgtLife !== undefined && tgtLife <= mx ? tgtLife : (mx >= 3 ? mx : 0); }
        else x = (await askNumber(P, `${src.card.name}: pay {X}? When you do, it deals X damage to any target.`, 0, mx, Math.min(mx, 3), { card: src.card, ok: 'Pay' })) || 0;
        if (!x) return;
        const plan = planPayment(P, parseCost(''), x); if (!plan) return;
        plan.forEach(s => tapSource(P, s));
        log(`${P.name} ${you(P) ? 'pay' : 'pays'} {${x}}.`);
        const tgt = await chooseTarget(P, { target: 'any', good: false }, src, false); // "When you do": the reflexive trigger's target
        if (tgt) { damage(tgt.p || tgt.o, x, src); log(`${src.card.name} deals ${x} damage to ${targetName(tgt)}.`); sba(); }
    },
    async blc_assault(P, e, t, src) {
        const pre = slPre('blc_assault');
        const x = pre ? pre.v : AI_PRE.blc_assault(P, src, e);
        if (!x || !onBf(x.uid) || !G.attackers.includes(x.uid)) { log(`${src.card.name}: its target is no longer attacking.`); return; }
        const tok = tokenCopyOf(P, x.card, { p: 1, q: 1, tapped: true });
        if (!tok) return;
        G.attackers.push(tok.uid);
        if (G.players.length > 2) tok.atkTo = e.def;
        log(`${tok.card.name} token enters tapped and attacking ${G.players[e.def].name}.`);
        atEndStep(() => { if (onBf(tok.uid)) { fire('sacrificed', { o: tok }); dieOrLeave(tok, 'gy'); } }, `${tok.card.name} token is sacrificed (${src.card.name}).`);
    },
    async blc_copyToken(P, e, t, src) {
        const x = t && t.o; if (!x || !onBf(x.uid) || !x.token) return;
        tokenCopyOf(P, x.card, {});
    },
    async blc_grothFight(P, e, t, src) {
        const g = onBf(e.gUid); if (!g || !onBf(src.uid)) return;
        let yes;
        if (P.isAI || AUTOPLAY) yes = pow(src) >= tou(g) - (g.dmg || 0) || (pow(g) < tou(src) && pow(src) > 0);
        else yes = await askYes(P, `${src.card.name} attacked: have it fight ${g.card.name}? (It deals ${pow(src)} damage and takes ${pow(g)}.)`, { card: g.card });
        if (!yes) return;
        await applyEffect(P, { t: 'fight', target: 'creature', self: true }, { o: g }, src);
        sba();
    },
    blc_grothLeaves(P, e, t, src) {
        const rec = G.blcGroth && G.blcGroth[src.uid];
        if (!rec || rec.turn !== G.turn) return;
        for (const X of G.players) { const n = rec.by[X.i] || 0; if (n > 0 && !X.out) { log(`${X.name} ${you(X) ? 'draw' : 'draws'} ${n} card${n === 1 ? '' : 's'} (${src.card.name}).`); drawCards(X, n); } }
    },
    blc_hawkAttack(P, e, t, src) {
        if (!onBf(src.uid)) return;
        const x = Math.max(0, ...P.bf.filter(a => /\bArtifact\b/.test(a.card.type)).map(a => a.card.cmc || 0));
        if (x > 0) { src.tp += x; log(`${src.card.name} gets +${x}/+0 until end of turn.`); }
    },
    async blc_hawkSteal(P, e, t, src) {
        const pre = slPre('blc_hawkSteal');
        const a = pre ? pre.v : AI_PRE.blc_hawkSteal(P, src);
        if (!a || !onBf(a.uid) || !onBf(src.uid) || has(a, 'shroud') || has(a, 'hexproof')) return;
        if (giveControl(a, P)) a.blcHawk = { hawk: src.uid, by: P.i };
    }
});
