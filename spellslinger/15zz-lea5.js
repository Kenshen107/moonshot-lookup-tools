// Spellslinger Duels - Limited Edition Alpha / Beta, batch 5 (2026-12-24). Rules pack: rules/lea5.js. Test: tests/suites/lea5.js.
// Cards: Black Vise, Library of Leng, Volcanic Eruption, Drain Power. Uses ltX (15zz-ltc1.js), otcHuman (15zz-otc1.js), mayPay (15k-cmdr300.js), chooseFoeTarget (15i-jenova.js).
Object.assign(TRIG_FN, { lea5_viseUp: (o, ctx) => o.lea5Vise !== undefined && G.active === o.lea5Vise });
{
    // Library of Leng: a discard caused by an effect (not the hand-size discard) may go on top of the library
    const f0 = fire;
    fire = function (ev, ctx) {
        const r = f0.apply(this, arguments);
        if (ev === 'discarded' && ctx && ctx.o && ctx.P && !ctx.o.hsDiscard && ctx.P.gy.includes(ctx.o) && ctx.P.bf.some(a => Rx(a).lea5Leng && !lostAbilities(a))) {
            const P = ctx.P, c = ctx.o;
            const put = () => { pull(P.gy, c); P.library.push(c); log(`${P.name} puts ${c.card.name} on top of ${you(P) ? 'your' : 'their'} library (Library of Leng).`); };
            if (otcHuman(P)) askYes(P, `Library of Leng: put ${c.card.name} on top of your library instead of into your graveyard?`, { card: c.card, yes: 'Top of library', no: 'Graveyard' }).then(y => { if (y && P.gy.includes(c)) put(); });
            else if ((c.card.cmc || 0) >= 3) put();
        }
        return r;
    };
}
Object.assign(PRE_CMD, {
    async lea5_eruption(P, src) {
        const X = ltX(src), out = [];
        let pool = allPerms().filter(x => hasType(x, 'Mountain') && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i));
        for (let i = 0; i < X && pool.length; i++) { const c = await pickCard(P, pool, `${src.card.name}: choose a Mountain to destroy (${i + 1} of ${X}; skip to stop)`, {}); if (!c) break; out.push(c); pool = pool.filter(x => x !== c); }
        return out;
    }
});
Object.assign(AI_PRE, {
    lea5_eruption: (P, src) => { const X = ltX(src); return allPerms().filter(x => hasType(x, 'Mountain') && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i)).sort((a, b) => (a.owner === P.i) - (b.owner === P.i)).slice(0, X); }
});
Object.assign(CMD, {
    async lea5_viseChoose(P, e, t, src) {
        const foes_ = foes(P); if (!foes_.length) return;
        const F = foes_.length === 1 ? foes_[0] : (otcHuman(P) ? await chooseFoeTarget(P, `${src.card.name}: choose an opponent`) : foes_.slice().sort((a, b) => (Rx(src).trig || []).some(x => x.fn === 'np_rackUpkeep') ? a.hand.length - b.hand.length : b.hand.length - a.hand.length)[0]); // The Rack wants the emptiest hand, Black Vise the fullest
        if (F) { src.lea5Vise = F.i; log(`${F.name} is chosen for ${src.card.name}.`); }
    },
    lea5_vise(P, e, t, src) { const X = G.players[G.active], n = Math.max(0, X.hand.length - 4); if (n) { log(`${src.card.name} deals ${n} damage to ${X.name}.`); damage(X, n, src); } },
    lea5_eruption(P, e, t, src) {
        const s = slPre('lea5_eruption'); const picks = s && Array.isArray(s.v) ? s.v : [];
        let n = 0;
        picks.forEach(m => { if (onBf(m.uid)) { destroy(m, src.card.name); if (!onBf(m.uid)) n++; } });
        log(`${src.card.name}: ${n} Mountain${n === 1 ? '' : 's'} put into a graveyard.`);
        if (n > 0) { allPerms().filter(isCreature).forEach(c => damage(c, n, src)); G.players.filter(X => !X.out).forEach(X => damage(X, n, src)); }
    },
    async lea5_drain(P, e, t, src) {
        const T = t && t.p; if (!T) return;
        const got = [];
        for (const o of manaSources(T).filter(x => /\bLand\b/.test(x.card.type))) {
            const m = manaOf(o), cols = landColorsOf(o);
            let col = cols[0];
            if (!m.fixed && cols.length > 1) col = otcHuman(T) ? await pickWord(T, `Drain Power: choose the mana ${o.card.name} adds`, cols) : cols[0];
            o.tapped = true; fire('tapped', { o });
            if (m.fixed) cols.forEach(c => { for (let i = 0; i < Math.max(1, Math.floor(m.n / cols.length)); i++) got.push(c); });
            else for (let i = 0; i < m.n; i++) got.push(col);
        }
        const all = got.concat(T.pool || []); T.pool = [];
        P.pool = (P.pool || []).concat(all);
        log(`${T.name} loses all unspent mana (${all.length}) and ${P.name} adds it.`);
    }
});
Object.assign(CMD_SCORE, { lea5_eruption: () => 4, lea5_drain: () => 2 });
