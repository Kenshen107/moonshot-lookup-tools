// Spellslinger Duels - Phyrexia: All Will Be One Commander decks (ONC), 2026-12-24. CMD ids start with on_. Rules pack: rules/onc1.js. Test: tests/suites/onc1.js.
// Uses helpers from 15zz-otc1.js (otcHuman, otcTokCard, otcMakeTok), 15zw-eoc0.js (ecProliferate), 15k-cmdr300.js (mayPay, exilePlayFrom), 15zz-mkc1/moc1 (becameTapped through R.mcBecomesTapped).
const onPoisoned = P => foes(P).filter(F => F.poison >= 3);
const onPoisonSum = P => foes(P).reduce((s, F) => s + F.poison, 0);
const onTokTop = (P, name, p, q, kw, text, artifact) => applyEffect(P, { t: 'token', n: 1, p, q, name, artifact: !!artifact, kw, text: text || '' }, null, null);
Object.assign(TRIG_FN, {
    on_myHit: (o, ctx) => {
        const src = ctx.src; if (!src || src.owner !== o.owner || !(ctx.hit || []).length) return false;
        const key = `${ctx.step}`; if (o.onHitKey === key) return false; o.onHitKey = key; return true;
    },
    on_decreeHit: (o, ctx) => {
        const src = ctx.src; if (!src || src.owner === o.owner || !(ctx.hit || []).some(H => H.i === o.owner)) return false;
        const seen = o.onSeen = o.onSeen || new Set(); const key = `${ctx.step}:${src.owner}`; if (seen.has(key)) return false; seen.add(key); (o.onQ = o.onQ || []).push(src.owner); return true;
    },
    on_decreeAttack: (o, ctx) => { const l = ctx.list || []; if (!l.length) return false; o.onAtk = l[0].owner; return G.players.some(Q => !Q.out && Q.poison > 0 && l.some(a => attackAimedAt(a, Q.i))); },
    on_tokensAttack: (o, ctx) => (ctx.list || []).some(x => x.owner === o.owner && x.token),
    on_anyAttack: (o, ctx) => { if (!(ctx.list || []).length) return false; o.onList = ctx.list.slice(); return true; },
    on_lensAttack: (o, ctx) => { const l = ctx.list || []; return !!o.attachedTo && l.some(x => x.uid === o.attachedTo) && l.length >= 2; },
    on_wallAttack: (o, ctx) => { const l = ctx.list || []; if (!o.attachedTo || G.extraCombatOn || !l.some(x => x.uid === o.attachedTo)) return false; o.onList = l.slice(); return true; }
});
// -------- trackers, statics, costs --------
{
    const f0 = fire;
    fire = function (ev, ctx) {
        if (G && ctx) {
            if (ev === 'attacks' && ctx.list) { const A = ctx.list[0] && G.players[ctx.list[0].owner]; if (A && ctx.list.some(x => x.token)) A.oncTokAtk = G.turn; }
            if (ev === 'blocks' && G.oncBlockPoison === G.turn && ctx.list) ctx.list.forEach(b => { const X = G.players[b.owner]; if (X && !X.out) { X.poison++; log(`${X.name} ${you(X) ? 'get' : 'gets'} a poison counter (${b.card.name} blocked).`); } });
        }
        return f0.apply(this, arguments);
    };
    const sf0 = staticBuffs;
    staticBuffs = function (o) {
        const b = sf0.apply(this, arguments);
        if (!G || !o || !o.card || !isCreature(o)) return b;
        const R = Rx(o);
        if (R.oncPoisonLord && !lostAbilities(o)) { const n = onPoisonSum(G.players[o.owner]); b.p += n; b.q += n; }
        if (o.token && G.attackers && G.attackers.includes(o.uid) && permsBy('onNey', x => !!Rx(x).oncNeyali && !lostAbilities(x)).some(x => x.owner === o.owner) && !b.kw.includes('double strike')) b.kw.push('double strike');
        return b;
    };
    const bp0 = basePT;
    basePT = function (o, which) {
        if (G && o && o.card && isCreature(o) && !hasType(o, 'Archon') && permsBy('onArc', x => !!Rx(x).oncArchon && !lostAbilities(x)).length) return 3;
        return bp0.apply(this, arguments);
    };
    const sb0 = sba;
    sba = function () {
        const r = sb0.apply(this, arguments);
        if (G) allPerms().filter(x => Rx(x).oncExo && !lostAbilities(x)).forEach(x => {
            const prev = x.onHost, cur = x.attachedTo || null;
            if (prev && prev !== cur) { const h = onBf(prev); if (h) { log(`${x.card.name} became unattached from ${h.card.name}: sacrifice it.`); leaveBattlefield(h, 'gy'); fire('sacrificed', { o: h }); } }
            x.onHost = cur;
        });
        return r;
    };
    const ccn = canCastNow;
    canCastNow = function (P, o) { if (G && o && o.oncNeyali && P.exile.includes(o) && P.oncTokAtk !== G.turn) return false; return ccn.apply(this, arguments); };
    const cpl = canPlayLand;
    canPlayLand = function (P, o) { if (G && o && o.oncNeyali && P.exile.includes(o) && P.oncTokAtk !== G.turn) return false; return cpl.apply(this, arguments); };
}
// -------- effects --------
Object.assign(PRE_CMD, {
    async on_geth(P, src) {
        const out = [];
        for (const F of onPoisoned(P)) {
            const pool = gsT(F.gy).filter(c => /\bCreature\b/.test(c.card.type)); if (!pool.length) continue;
            const c = await pickCard(P, pool, `${src.card.name}: choose a creature card in ${F.name}'s graveyard (skip for none)`, {});
            if (c) out.push({ i: F.i, c });
        }
        return out;
    }
});
Object.assign(AI_PRE, { on_geth: (P, src) => onPoisoned(P).map(F => ({ i: F.i, c: gsT(F.gy).filter(c => /\bCreature\b/.test(c.card.type)).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] })).filter(x => x.c) });
Object.assign(CMD, {
    on_ixhel(P, e, t, src) {
        for (const F of onPoisoned(P)) { const c = F.library.pop(); if (!c) continue; log(`${F.name} exiles the top card of their library face down.`); otcGrant(P, c, { until: 1e9 }); c.faceDown = true; }
    },
    async on_proliferate(P, e, t, src) { await ecProliferate(P, src); },
    async on_retriever(P, e, t, src) {
        const H = G.players[src.owner]; if (!H.gy.includes(src)) return;
        pull(H.gy, src); H.exile.push(src); log(`${src.card.name} is exiled.`);
        let X = onPoisoned(P).length;
        while (X-- > 0 && gsT(P.gy).length) {
            let c;
            if (otcHuman(P)) c = await pickCard(P, gsT(P.gy), `${src.card.name}: return a card from your graveyard to your hand (skip to stop)`, {});
            else c = gsT(P.gy).slice().sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
            if (!c) break; pull(P.gy, c); P.hand.push(c); log(`${P.name} returns ${c.card.name} to hand.`);
        }
    },
    on_rats(P, e, t, src) { G.players.filter(X => !X.out).forEach(X => { X.poison++; log(`${X.name} ${you(X) ? 'get' : 'gets'} a poison counter.`); }); },
    async on_swarmlord(P, e, t, src) { const n = onPoisonSum(P); if (n > 0) await applyEffect(P, { t: 'token', n, p: 1, q: 1, name: 'green Phyrexian Insect', kw: ['infect'], text: '' }, null, src); },
    on_caress(P, e, t, src) { const T = t && t.p; if (!T) return; drawCards(T, 3); T.life -= 3; log(`${T.name} ${you(T) ? 'lose' : 'loses'} 3 life.`); T.poison += 3; log(`${T.name} ${you(T) ? 'get' : 'gets'} three poison counters.`); },
    async on_expand(P, e, t, src) {
        const top = P.library.splice(Math.max(0, P.library.length - 6), 6).reverse(); top.forEach(c => log(`${P.name} looks at ${c.card.name}.`));
        let lands = top.filter(c => /\bLand\b/.test(c.card.type)), put = 0;
        while (put < 2 && lands.length) {
            const c = otcHuman(P) ? await pickCard(P, lands, `${src.card.name}: put a land onto the battlefield tapped (skip to stop)`, {}) : lands[0];
            if (!c) break; lands = lands.filter(x => x !== c); top.splice(top.indexOf(c), 1); putOntoBattlefield(P, c, true); put++;
        }
        P.library.unshift(...shuffle(top));
        for (let k = put; k < 2; k++) await ecProliferate(P, src);
    },
    on_feed(P, e, t, src) { onPoisoned(P).forEach(F => { F.life -= 3; log(`${F.name} ${you(F) ? 'lose' : 'loses'} 3 life.`); }); },
    on_feed1(P, e, t, src) { onPoisoned(P).forEach(F => { F.life -= 1; log(`${F.name} ${you(F) ? 'lose' : 'loses'} 1 life.`); }); },
    async on_geth(P, e, t, src) {
        const s = slPre('on_geth'); const picks = s && Array.isArray(s.v) ? s.v : [];
        for (const { i, c } of picks) { const F = G.players[i]; if (F && gsT(F.gy).includes(c)) reanimateFrom(P, F, c); }
    },
    on_assault(P, e, t, src) { P.bf.filter(isCreature).forEach(x => { x.tp += 2; x.tq += 2; }); G.oncBlockPoison = G.turn; log(`Creatures ${P.name} controls get +2/+2 until end of turn; blockers this turn get a poison counter.`); },
    on_outbreak(P, e, t, src) {
        foes(P).forEach(F => { F.poison++; log(`${F.name} ${you(F) ? 'get' : 'gets'} a poison counter.`); });
        foes(P).forEach(F => F.bf.filter(isCreature).forEach(x => { x.tp -= F.poison; x.tq -= F.poison; }));
    },
    async on_wurmquake(P, e, t, src) {
        const X = src.manaSpent || 0, n = 1 + onPoisoned(P).length;
        await applyEffect(P, { t: 'token', n, p: X, q: X, name: 'green Phyrexian Wurm', kw: ['trample'], text: 'Toxic 1' }, null, src);
    },
    on_decreePoison(P, e, t, src) { const i = (src.onQ || []).shift(); const H = i !== undefined ? G.players[i] : null; if (H && !H.out) { H.poison++; log(`${H.name} ${you(H) ? 'get' : 'gets'} a poison counter.`); } },
    on_decreeDraw(P, e, t, src) { const A = G.players[src.onAtk]; if (A && !A.out) drawCards(A, 1); },
    on_tirel(P, e, t, src) { allPerms().filter(x => x !== src && !x.token && !/\bLand\b/.test(x.card.type)).forEach(x => destroy(x, src.card.name)); },
    async on_neyali(P, e, t, src) { const c = P.library.pop(); if (!c) return; exilePlayFrom(P, P, c, 1e9); c.oncNeyali = true; },
    async on_gambit(P, e, t, src) {
        const toks = []; for (let k = 0; k < 5; k++) { const tok = otcMakeTok(P, otcTokCard('Rebel', 'Token Creature \u2014 Rebel', 2, 2, ['R'], '')); if (tok) { tok.tkw.push('haste'); toks.push(tok); } }
        let eq = P.bf.filter(x => Rx(x).isEquipment);
        for (const tok of toks) {
            if (!eq.length) break;
            let q;
            if (otcHuman(P)) q = await pickCard(P, eq, `${src.card.name}: attach an Equipment to a Rebel token (skip for none)`, {});
            else q = eq.slice().sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
            if (!q) { if (otcHuman(P)) continue; break; }
            eq = eq.filter(x => x !== q); q.attachedTo = tok.uid; permVer++; log(`${q.card.name} is attached to ${tok.card.name}.`);
        }
    },
    async on_roar(P, e, t, src) {
        const list = (src.onList || []).filter(a => onBf(a.uid)); if (!list.length) return;
        if (!(await mayPay(P, '{1}{R}', `${src.card.name}: pay {1}{R} to give creatures attacking your opponents +2/+0?`, src, true))) return;
        list.forEach(a => { if (foes(P).some(F => attackAimedAt(a, F.i))) { a.tp += 2; } });
        log(`Creatures attacking ${P.name}'s opponents get +2/+0 until end of turn.`);
    },
    on_lensDraw(P, e, t, src) { drawCards(G.players[src.owner], 1); },
    on_wallbreaker(P, e, t, src) { (src.onList || []).forEach(x => { if (onBf(x.uid)) x.tapped = false; }); G.extraCombat = (G.extraCombat || 0) + 1; log(`${src.card.name}: untap each attacking creature; there is an additional combat phase after this one.`); },
    async on_factory(P, e, t, src) { const X = (src.ctr && src.ctr.charge) || 0; await applyEffect(P, { t: 'token', n: 1, p: X, q: X, name: 'colorless Golem', artifact: true, kw: ['haste'], text: '' }, null, src); }
});
Object.assign(CMD_SCORE, { on_caress: () => 6, on_expand: () => 6, on_feed: () => 5, on_geth: () => 6, on_assault: () => 4, on_outbreak: () => 7, on_wurmquake: () => 7, on_gambit: () => 8, on_tirel: () => 6 });
