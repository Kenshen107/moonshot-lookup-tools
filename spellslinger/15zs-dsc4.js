// Spellslinger Duels - engine pieces for Duskmourn Commander round 4 (2026-12-11). Wordings: rules/dsc4.js. CMD ids start with ds_.

TRIG_FN.ds_enchEnters = (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && (ctx.o === o || /\bEnchantment\b/.test(ctx.o.card.type));
TRIG_FN.ds_myUnlock = (o, ctx) => !!ctx.o && ctx.o.owner === o.owner;
TRIG_FN.ds_nontokenDies = (o, ctx) => !!ctx.o && !ctx.o.token && !ctx.o.fdCard;
TRIG_FN.ds_selfBlocks = (o, ctx) => !!ctx.list && ctx.list.includes(o);
TRIG_FN.ds_targetedBySpell = (o, ctx) => ctx.o === o && ctx.by !== undefined;
TRIG_FN.ds_selfHitsOpp = (o, ctx) => ctx.src === o && !!ctx.hit && ctx.hit.some(F => F && F.i !== undefined && F.i !== o.owner);
TRIG_FN.ds_myOtherNontokenDies = (o, ctx) => !!ctx.o && ctx.o !== o && ctx.o.owner === o.owner && !ctx.o.token && !ctx.o.fdCard && isCreature(ctx.o);

// Stun counters can't be removed from permanents your opponents control (Fear of Sleep Paralysis)
function dsStunLocked(o) { const C = ctrl(o); return !!C && G.players.some(X => X.i !== C.i && X.bf.some(a => Rx(a).dsStunLock && !lostAbilities(a))); }

(function () {
    const sb = staticBuffs;
    staticBuffs = function (o) {
        const b = sb.apply(this, arguments);
        if (!G || !isCreature(o) || !o.card) return b;
        const X = ctrl(o);
        if (!X) return b;
        if (/\bEnchantment\b/.test(o.card.type) && X.bf.some(a => a !== o && Rx(a).dsEnchFly && !lostAbilities(a))) b.kw.push('flying');
        for (const a of X.bf) {
            if (!Rx(a).dsBaloth || lostAbilities(a)) continue;
            if (!X.bf.concat(X.cmd || []).some(c => c.isCommander) && !G.players[a.owner].bf.some(c => c.isCommander)) continue;
            b.p += 2; b.q += 2; if (a !== o) b.kw.push('trample');
        }
        return b;
    };
    // Sandwurm Convergence: creatures with flying can't attack you
    const bar = cmdBarredFrom;
    cmdBarredFrom = function (o, i) {
        if (bar.apply(this, arguments)) return true;
        if (G && i != null && has(o, 'flying') && G.players[i] && G.players[i].bf.some(a => Rx(a).dsNoFlyers && !lostAbilities(a))) return true;
        return false;
    };
    // Citanul Hierophants: your creatures have "{T}: Add {G}."
    const mo = manaOf;
    manaOf = function (o) {
        const m = mo.apply(this, arguments);
        if (m || !G || !o || !o.card || !isCreature(o) || !onBf(o.uid)) return m;
        const X = ctrl(o);
        if (X && X.bf.some(a => Rx(a).dsCreatureMana && !lostAbilities(a))) return { colors: ['G'], n: 1 };
        return m;
    };
})();

Object.assign(AI_PRE, {
    ds_stunTap(P, src) {
        const pool = foes(P).flatMap(F => F.bf).filter(x => isCreature(x) && !has(x, 'shroud') && !has(x, 'hexproof'));
        return pool.sort((a, b) => creatureValue(b) - creatureValue(a))[0] || null;
    }
});
Object.assign(PRE_CMD, {
    async ds_stunTap(P, src) {
        const pool = allPerms().filter(x => isCreature(x) && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i));
        if (!pool.length) return null;
        return await pickCard(P, pool, `${src.card.name}: tap up to one target creature and put a stun counter on it`);
    }
});
Object.assign(CMD_SCORE, { ds_stunTap: () => 0 });
Object.assign(CMD, {
    ds_stunTap(P, e, t, src) {
        const pre = slPre('ds_stunTap');
        const x = pre ? pre.v : AI_PRE.ds_stunTap(P, src);
        if (!x || !onBf(x.uid) || !isCreature(x)) return;
        x.tapped = true; addNamedCounter(x, 'stun', 1); fire('tapped', { o: x });
        log(`${x.card.name} becomes tapped and gets a stun counter.`);
    },
    async ds_mutilator(P, e, t, src) {
        for (const F of foes(P)) {
            for (const kind of ['enchantment', 'creature']) {
                const pool = F.bf.filter(x => !x.token && (kind === 'creature' ? isCreature(x) : /\bEnchantment\b/.test(x.card.type) && x.card));
                if (!pool.length) continue;
                const c = F.isAI || AUTOPLAY || pool.length === 1 ? pool.slice().sort((a, b) => permValue(a) - permValue(b))[0] : await pickCard(F, pool, `${src.card.name}: choose a nontoken ${kind} to sacrifice`, { required: true });
                if (c && onBf(c.uid)) { fire('sacrificed', { o: c }); dieOrLeave(c, 'gy'); log(`${F.name} ${you(F) ? 'sacrifice' : 'sacrifices'} ${c.card.name}.`); }
            }
        }
        sba();
    },
    ds_lifeInsurance(P, e, t, src) {
        P.life -= 1; log(`${P.name} ${you(P) ? 'lose' : 'loses'} 1 life (${src.card.name}).`); fire('loseLife', { P, n: 1 });
        makeArtifactToken(P, 'treasure'); log(`${P.name} ${you(P) ? 'create' : 'creates'} a Treasure token.`);
        sba();
    },
    ds_skitterspike(P, e, t, src) { if (!onBf(src.uid)) return; const n = pow(src); if (n > 0) foes(P).forEach(F => damage(F, n, src)); sba(); },
    ds_omnivore(P, e, t, src) {
        const raw = G.ctxRaw || {};
        const n = raw.n || 0;
        const hitIdx = new Set((raw.hit || []).map(F => F.i));
        if (!n) return;
        foes(P).filter(F => !hitIdx.has(F.i)).forEach(F => damage(F, n, src));
        sba();
    },
    async ds_maskPay(P, e, t, src) {
        const x = G.ctxRaw && G.ctxRaw.o; if (!x) return;
        const X = Math.max(0, pow(x));
        if (X <= 0 || P.life <= X) return;
        const yes = P.isAI || AUTOPLAY ? P.life - X > 8 : await askYes(P, `${src.card.name}: pay ${X} life to draw ${X} cards?`, { card: src.card });
        if (!yes) return;
        P.life -= X; log(`${P.name} ${you(P) ? 'pay' : 'pays'} ${X} life.`); fire('loseLife', { P, n: X });
        drawCards(P, X);
        sba();
    },
    async ds_nightmareShepherd(P, e, t, src) {
        const x = G.ctxRaw && G.ctxRaw.o; if (!x || !P.gy.includes(x)) return;
        const yes = P.isAI || AUTOPLAY ? true : await askYes(P, `${src.card.name}: exile ${x.card.name} and create a 1/1 Nightmare copy of it?`, { card: x.card });
        if (!yes) return;
        pull(P.gy, x); P.exile.push(x);
        tokenCopyOf(P, { ...x.card, type: /Nightmare/.test(x.card.type) ? x.card.type : (/—/.test(x.card.type) ? `${x.card.type} Nightmare` : `${x.card.type} — Nightmare`) }, { p: 1, q: 1 });
    }
});
