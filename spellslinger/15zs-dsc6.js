// Spellslinger Duels - engine pieces for Duskmourn Commander round 6 (2026-12-11). Wordings: rules/dsc6.js. CMD ids start with ds_.

TRIG_FN.ds_believe = (o, ctx) => o.dsInv === 'believe' && !!ctx.o && ctx.o.owner === o.owner && !ctx.o.token && !ctx.o.fdCard;
TRIG_FN.ds_doubt = (o, ctx) => o.dsInv === 'doubt' && G.active === o.owner;
const dsDiscard = (P, c) => { pull(P.hand, c); P.gy.push(c); c.gyTurn = G.turn; c.discardTurn = G.turn; log(`${P.name} ${you(P) ? 'discard' : 'discards'} ${c.card.name}.`); fire('discarded', { P, o: c }); };
const dsAshayaOn = o => !!G && !!o && !!o.card && !o.token && /\bCreature\b/.test(o.card.type) && !o.fdCard && G.players[o.owner] && G.players[o.owner].bf.some(a => Rx(a).dsAshaya && !lostAbilities(a));

(function () {
    // Ashaya: nontoken creatures you control are Forest lands (they tap for {G}, count as lands entering)
    const ht = hasType;
    hasType = function (o, type) {
        if ((type === 'Land' || type === 'Forest') && dsAshayaOn(o)) return true;
        return ht.apply(this, arguments);
    };
    const mo = manaOf;
    manaOf = function (o) {
        const m = mo.apply(this, arguments);
        if (m || !G || !o || !onBf(o.uid) || !dsAshayaOn(o)) return m;
        return { colors: ['G'], n: 1 };
    };
    const f = fire;
    fire = function (ev, ctx = {}) {
        const r = f.apply(this, arguments);
        if (G && ev === 'enters' && ctx.o && !ctx.dsLandfall && dsAshayaOn(ctx.o) && /\bCreature\b/.test(ctx.o.card.type) && !/\bLand\b/.test(ctx.o.card.type)) { try { f.call(this, 'landfall', { o: ctx.o, dsLandfall: true }); } catch (e) { } }
        return r;
    };
    // Mirrormade
    const cm = cloneMatches;
    cloneMatches = function (x, what, P) {
        if (what === 'artifact or enchantment') return /\b(Artifact|Enchantment)\b/.test(x.card.type);
        return cm.apply(this, arguments);
    };
    // Inscription of Abundance: kicked, choose any number of modes
    const mr = modeRange;
    modeRange = function (P, R, src) {
        const r = mr.apply(this, arguments);
        if (R && R.modeKickAny && src && src.kicked) return { min: 1, max: 3 };
        return r;
    };
})();

Object.assign(AI_PRE, {
    ds_disorient(P) {
        return foes(P).map(F => F.bf.filter(x => /\b(Artifact|Enchantment)\b/.test(x.card.type) && !has(x, 'shroud') && !has(x, 'hexproof')).sort((a, b) => permValue(b) - permValue(a))[0] || null);
    }
});
Object.assign(PRE_CMD, {
    async ds_disorient(P, src) {
        const out = [];
        for (const F of foes(P)) {
            const pool = F.bf.filter(x => /\b(Artifact|Enchantment)\b/.test(x.card.type) && !has(x, 'shroud') && !has(x, 'hexproof'));
            out.push(pool.length ? await pickCard(P, pool, `${src.card.name}: choose up to one artifact or enchantment ${F.name} controls`) : null);
        }
        return out;
    }
});
Object.assign(CMD_SCORE, { ds_portent: () => 3, ds_vision: () => 5, ds_thirst: () => 0, ds_disorient: () => 6, ds_gainGreatest: () => 3 });
Object.assign(CMD, {
    ds_gainGreatest(P, e, t, src) { const X = (t && t.p) || P; const n = Math.max(0, ...X.bf.filter(isCreature).map(pow)); gainLifeFor(X, n); },
    async ds_portent(P, e, t, src) {
        const X = (t && t.p) || P;
        const top = X.library.slice(-3).reverse();
        if (!top.length) return;
        let order;
        if (P.isAI || AUTOPLAY) order = top.slice().sort((a, b) => (X === P ? 1 : -1) * (aiKeepValue(X, b) - aiKeepValue(X, a)));
        else {
            order = []; const left = top.slice();
            { const pub = `${P.name} looks at the top ${top.length} of ${X.name}'s library.`, own = `${P.name} looks at the top ${top.length} of ${X.name}'s library: ${top.map(c => c.card.name).join(', ')}.`; if (typeof logFor === 'function') logFor(P, own, pub); else log(you(P) ? own : pub); }
            while (left.length > 1) { const pick = (await pickCard(P, left, `${src.card.name}: choose the card to put ${order.length ? 'next' : 'on top'} (${order.length + 1} of ${top.length})`)) || left[0]; order.push(pick); pull(left, pick); }
            order.push(...left);
        }
        X.library.splice(-top.length, top.length, ...order.slice().reverse());
        const sh = P.isAI || AUTOPLAY ? false : await askYes(P, `${src.card.name}: have ${X.name} shuffle?`, { card: src.card });
        if (sh) { shuffle(X.library); log(`${X.name} shuffles.`); }
        else { const pub = `${P.name} puts the cards back.`, own = `${P.name} puts the cards back (${order.map(c => c.card.name).join(', ')}, top first).`; if (typeof logFor === 'function') logFor(P, own, pub); else log(you(P) ? own : pub); }
    },
    async ds_vision(P, e, t, src) {
        const top = P.library.splice(-Math.min(5, P.library.length)).reverse();
        if (!top.length) return;
        { const pub = `${P.name} looks at the top ${top.length} cards.`, own = `${P.name} ${you(P) ? 'look' : 'looks'} at the top ${top.length} cards: ${top.map(c => c.card.name).join(', ')}.`; if (typeof logFor === 'function') logFor(P, own, pub); else log(you(P) ? own : pub); }
        const pick = P.isAI || AUTOPLAY ? top.slice().sort((a, b) => aiKeepValue(P, b) - aiKeepValue(P, a))[0] : await pickCard(P, top, `${src.card.name}: put one of them into your hand`, { required: true });
        const rest = top.filter(c => c !== pick);
        if (pick) { P.hand.push(pick); log(`${P.name} ${you(P) ? 'put' : 'puts'} ${pick.card.name} into ${you(P) ? 'your' : 'their'} hand.`); }
        let order;
        if (P.isAI || AUTOPLAY) order = rest.slice().sort((a, b) => aiKeepValue(P, b) - aiKeepValue(P, a));
        else { order = []; const left = rest.slice(); while (left.length > 1) { const p = (await pickCard(P, left, `${src.card.name}: choose the card to put ${order.length ? 'next' : 'on top'} (${order.length + 1} of ${rest.length})`)) || left[0]; order.push(p); pull(left, p); } order.push(...left); }
        order.slice().reverse().forEach(c => P.library.push(c));
    },
    async ds_thirst(P, e, t, src) {
        const ench = P.hand.filter(c => /\bEnchantment\b/.test(c.card.type));
        const low = () => P.hand.slice().sort((a, b) => aiKeepValue(P, a) - aiKeepValue(P, b));
        if (P.isAI || AUTOPLAY) {
            if (ench.length) { dsDiscard(P, ench.sort((a, b) => aiKeepValue(P, a) - aiKeepValue(P, b))[0]); return; }
            low().slice(0, 2).forEach(c => dsDiscard(P, c)); return;
        }
        if (ench.length && await askYes(P, `${src.card.name}: discard an enchantment card instead of two cards?`, { card: src.card, yes: 'Discard an enchantment', no: 'Discard two cards' })) {
            const c = ench.length === 1 ? ench[0] : await pickCard(P, ench, `${src.card.name}: discard an enchantment card`, { required: true });
            if (c) dsDiscard(P, c); return;
        }
        for (let k = 0; k < 2 && P.hand.length; k++) { const c = await pickCard(P, P.hand, `${src.card.name}: discard a card (${k + 1} of 2)`, { required: true }); if (c) dsDiscard(P, c); }
    },
    async ds_investChoose(P, e, t, src) {
        let believe;
        if (P.isAI || AUTOPLAY) believe = P.bf.filter(x => isCreature(x) && !x.token).length >= 2;
        else believe = await askYes(P, `${src.card.name}: choose Believe (nontoken creature dies: 2/2 Horror) or Doubt (end step: return a nonland permanent, draw)?`, { card: src.card, yes: 'Believe', no: 'Doubt' });
        src.dsInv = believe ? 'believe' : 'doubt';
        log(`${P.name} ${you(P) ? 'choose' : 'chooses'} ${believe ? 'Believe' : 'Doubt'} for ${src.card.name}.`);
    },
    async ds_doubtBounce(P, e, t, src) {
        const pool = P.bf.filter(x => !/\bLand\b/.test(x.card.type) && x.owner === P.i && !x.token);
        if (!pool.length) return;
        const c = P.isAI || AUTOPLAY ? pool.filter(x => x !== src).sort((a, b) => permValue(a) - permValue(b))[0] : await pickCard(P, pool, `${src.card.name}: you may return a nonland permanent you own to your hand`);
        if (!c || (P.isAI && permValue(c) > 4)) return;
        leaveBattlefield(c, 'hand'); log(`${c.card.name} returns to its owner's hand (${src.card.name}).`);
        drawCards(P, 1);
    },
    async ds_disorient(P, e, t, src) {
        const pre = slPre('ds_disorient');
        const chosen = (pre ? pre.v : AI_PRE.ds_disorient(P)) || [];
        const picks = chosen.filter(x => x && onBf(x.uid));
        for (const x of picks) {
            const F = G.players[x.owner];
            const yes = F.isAI || AUTOPLAY ? permValue(x) <= 3 || x.card.cmc <= 2 : await askYes(F, `${src.card.name}: exile ${x.card.name}? (If it stays, ${P.name} searches for a land.)`, { card: x.card, yes: 'Exile it', no: 'Keep it' });
            if (yes) { leaveBattlefield(x, 'exile'); log(`${x.card.name} is exiled.`); }
        }
        const left = picks.filter(x => onBf(x.uid)).length;
        for (let k = 0; k < left; k++) {
            const lands = P.library.filter(c => /\bLand\b/.test(c.card.type));
            if (!lands.length) break;
            const c = P.isAI || AUTOPLAY ? lands.sort((a, b) => (/\bBasic\b/.test(b.card.type) ? 1 : 0) - (/\bBasic\b/.test(a.card.type) ? 1 : 0))[0] : await pickCard(P, lands, `${src.card.name}: search for a land card (${k + 1} of ${left})`);
            if (!c) break;
            pull(P.library, c); resetObj(c); c.tapped = true; c.enteredTurn = G.turn; P.bf.push(c); fire('landfall', { o: c });
            log(`${P.name} puts ${c.card.name} onto the battlefield tapped.`);
        }
        if (left) shuffle(P.library);
        sba();
    }
});
