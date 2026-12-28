// Spellslinger Duels - engine pieces for Bloomburrow Commander round 3 (2026-12-11): gifts and their cards. Wordings: rules/blc3.js.
// Built to the cards' own text, no approximations (owner's rule of 2026-12-11). The gift system itself (giftGive, giftTextOf, giftWanted) is in 15d-cmdr-core.js.

const AI_PRE = {}; // CMD id -> (P, src, e) => the computer's choice at cast time (read back with slPre, like PRE_CMD for a person)
TRIG_FN.blc_myGift = (o, ctx) => !!ctx.P && ctx.P.i === o.owner;
TRIG_FN.blc_kodamaEnters = (o, ctx) => !!ctx.o && ctx.o !== o && ctx.o.owner === o.owner && !(G.kodamaPut && G.kodamaPut.card === ctx.o && G.kodamaPut.src === o);

(function () {
    // a spell with a gift: the "if the gift was promised, instead ..." wording is its own effect list
    const prevSE = spellEffects;
    spellEffects = function (o) { const r = Rx(o); return o.giftPromised && r.giftEffects ? r.giftEffects : prevSE.apply(this, arguments); };
    // every cast: a promise left over from an earlier cast does not carry over; the computer picks the targets of these spells as it casts them
    const prevCast = castSpell;
    castSpell = async function (P, o) {
        if (Rx(o).gift && !o.giftFresh) { o.giftPromised = false; o.giftTo = undefined; }
        o.giftFresh = false;
        if ((P.isAI || AUTOPLAY) && !o.multi) {
            try {
                const out = { pre: [], cmd: {}, list: [] }; let any = false;
                for (const e of spellEffects(o)) if (e && e.t === 'cmd' && AI_PRE[e.id]) { out.cmd[e.id] = AI_PRE[e.id](P, o, e); any = true; }
                if (any) o.multi = out;
            } catch (er) { /* the choice is made as it resolves instead */ }
        }
        return prevCast.apply(this, arguments);
    };
    // "blc:" permanent filters for effects that need a test the filter strings don't have
    const prevPM = permMatches;
    permMatches = function (o, f, P) {
        if (f === 'blc:tokenEntered') return !!o.token && isCreature(o) && (G.entered || []).some(e => e.turn === G.turn && e.o === o);
        return prevPM.apply(this, arguments);
    };
    // an extra turn for another player comes before the normal order goes on
    const prevNext = nextTurnOf;
    nextTurnOf = function (P) {
        if (!G.extraQ || !G.extraQ.length) return prevNext.apply(this, arguments);
        const n = G.players.length; let t = G.turn;
        for (const i of G.extraQ) { t++; if (i === P.i) return t; }
        let cur = G.baseActive !== undefined && G.baseActive !== null ? G.baseActive : G.active;
        do { t++; cur = n === 2 ? 1 - cur : (cur + 1) % n; } while (cur !== P.i);
        return t;
    };
})();

const blcLegalTarget = (P, src, x) => !!x && onBf(x.uid) && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i) && !protFrom(x, src);
const blcArtEnch = x => /\b(Artifact|Enchantment)\b/.test(x.card.type);
const blcPermCard = c => !/\b(Instant|Sorcery)\b/.test(c.card.type);
const blcBestFirst = (P, a, b) => ((a.owner === P.i ? 1 : 0) - (b.owner === P.i ? 1 : 0)) || (permValue(b) - permValue(a));

Object.assign(AI_PRE, {
    blc_wearDown(P, src) { return allPerms().filter(x => blcArtEnch(x) && blcLegalTarget(P, src, x) && x.owner !== P.i).sort((a, b) => permValue(b) - permValue(a)).slice(0, src.giftPromised ? 2 : 1); },
    blc_recycle(P, src) { return gsT(P.gy).filter(blcPermCard).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0)).slice(0, src.giftPromised ? 2 : 1); },
    blc_judgment(P, src) { return foes(P).map(F => F.bf.filter(x => !/\bLand\b/.test(x.card.type) && blcLegalTarget(P, src, x)).sort((a, b) => permValue(b) - permValue(a))[0]).filter(Boolean); }
});
Object.assign(PRE_CMD, {
    // Wear Down: one target artifact or enchantment, two if the gift was promised (it needs both to be cast that way)
    async blc_wearDown(P, src) {
        const need = src.giftPromised ? 2 : 1, out = [];
        for (let k = 0; k < need; k++) {
            const pool = allPerms().filter(x => blcArtEnch(x) && blcLegalTarget(P, src, x) && !out.includes(x));
            if (!pool.length) { toast(`${src.card.name} needs ${need} target artifacts and/or enchantments.`); return false; }
            const c = await pickCard(P, pool, `${src.card.name}: choose target artifact or enchantment${need > 1 ? ` (${k + 1} of ${need})` : ''}`, { required: true });
            if (!c) return false;
            out.push(c);
        }
        return out;
    },
    // Peerless Recycling: one target permanent card in your graveyard, two if the gift was promised
    async blc_recycle(P, src) {
        const need = src.giftPromised ? 2 : 1, out = [];
        for (let k = 0; k < need; k++) {
            const pool = gsT(P.gy).filter(c => blcPermCard(c) && !out.includes(c));
            if (!pool.length) { toast(`${src.card.name} needs ${need} permanent cards in your graveyard.`); return false; }
            const c = await pickCard(P, pool, `${src.card.name}: choose target permanent card${need > 1 ? ` (${k + 1} of ${need})` : ''}`, { required: true });
            if (!c) return false;
            out.push(c);
        }
        return out;
    },
    // Windgrace's Judgment: for any number of opponents, one target nonland permanent that player controls
    async blc_judgment(P, src) {
        const out = [];
        for (const F of foes(P)) {
            const pool = F.bf.filter(x => !/\bLand\b/.test(x.card.type) && blcLegalTarget(P, src, x));
            if (!pool.length) continue;
            const c = await pickCard(P, pool, `${src.card.name}: choose a target nonland permanent ${F.name} controls (skip to leave ${F.name} alone)`, { optional: true });
            if (c) out.push(c);
        }
        return out;
    }
});
const blcPre = (id, P, src) => { const pre = slPre(id); return pre && Array.isArray(pre.v) ? pre.v : (AI_PRE[id] ? AI_PRE[id](P, src) : []); };

Object.assign(CMD_SCORE, {
    blc_wearDown: P => (foes(P).some(F => F.bf.some(blcArtEnch)) ? 6 : 0),
    blc_recycle: P => (gsT(P.gy).some(blcPermCard) ? 5 : 0),
    blc_judgment: P => Math.min(14, foes(P).filter(F => F.bf.some(x => !/\bLand\b/.test(x.card.type))).length * 6),
    blc_perch: P => 9, blc_gift: () => 0, blc_octoCopy: () => 5, blc_kodama: () => 4, blc_giftEtb: () => 0
});
Object.assign(CMD, {
    async blc_gift(P, e, t, src) { await giftGive(P, src); },
    async blc_giftEtb(P, e, t, src) { if (src.giftPromised) { await giftGive(P, src); src.giftPromised = false; } },
    async blc_wearDown(P, e, t, src) {
        const list = blcPre('blc_wearDown', P, src).filter(x => blcLegalTarget(P, src, x) && blcArtEnch(x));
        if (!list.length) { log(`${src.card.name}: every target is illegal, so it does nothing.`); return; }
        await giftGive(P, src);
        list.forEach(x => { if (onBf(x.uid)) destroy(x, src.card.name); });
        sba();
    },
    async blc_recycle(P, e, t, src) {
        const list = blcPre('blc_recycle', P, src).filter(c => gsT(P.gy).includes(c));
        if (!list.length) { log(`${src.card.name}: every target is gone, so it does nothing.`); return; }
        await giftGive(P, src);
        list.forEach(c => { pull(P.gy, c); P.hand.push(c); log(`${P.name} returns ${c.card.name} to hand.`); });
    },
    async blc_judgment(P, e, t, src) {
        const list = blcPre('blc_judgment', P, src).filter(x => blcLegalTarget(P, src, x));
        list.forEach(x => { if (onBf(x.uid)) destroy(x, src.card.name); });
        sba();
    },
    async blc_perch(P, e, t, src) {
        const promised = !!src.giftPromised;
        if (promised) await giftGive(P, src);
        await applyEffect(P, { t: 'token', n: 4, p: 2, q: 2, name: 'blue Bird', kw: ['flying'] }, null, src);
        if (!promised) return;
        const until = nextTurnOf(P);
        P.bf.filter(c => !c.attachedTo).forEach(phaseOut);
        P.protAll = until; P.lifeLock = until;
        log(`${P.name} ${you(P) ? 'gain' : 'gains'} protection from everything, and ${you(P) ? 'your' : 'their'} life total can't change, until ${you(P) ? 'your' : 'their'} next turn.`);
    },
    // Octomancer: a token copy of the creature token that entered this turn (the target was chosen as the trigger went on the stack)
    async blc_octoCopy(P, e, t, src) {
        const x = t && t.o; if (!x || !onBf(x.uid) || !x.token) return;
        const who = G.players[src.owner];
        if (tokenMult(who) > 1) { for (let k = 0; k < tokenMult(who); k++) tokenCopyOf(who, x.card, {}); } else tokenCopyOf(who, x.card, {});
    },
    // Kodama of the East Tree
    async blc_kodama(P, e, t, src) {
        const en = G.ctxRaw && G.ctxRaw.o; if (!en) return;
        const mv = en.card.cmc || 0;
        const pool = P.hand.filter(c => blcPermCard(c) && (c.card.cmc || 0) <= mv);
        if (!pool.length) return;
        let c;
        if (P.isAI || AUTOPLAY) c = pool.slice().sort((a, b) => permValue(b) - permValue(a))[0];
        else c = await pickCard(P, pool, `${src.card.name}: put a permanent card with mana value ${mv} or less onto the battlefield?`, { optional: true });
        if (!c) return;
        G.kodamaPut = { card: c, src };
        putOntoBattlefield(P, c, false);
        G.kodamaPut = null;
    }
});
