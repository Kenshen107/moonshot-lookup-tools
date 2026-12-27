// Spellslinger Duels - engine pieces for Bloomburrow Commander round 4 (2026-12-11). Wordings: rules/blc4.js. CMD ids start with blc_.
// Built to the cards' own text, no approximations (owner's rule of 2026-12-11).

// A static ability of a Class level is stored as a trigger that never fires (ev 'blcFlag'): the Class reader copies the level onto it
const blcLevelFlag = (a, flag) => !lostAbilities(a) && Rx(a).trig.some(t => t.ev === 'blcFlag' && t.blcFlag === flag && (!t.lvl || (a.level || 1) >= t.lvl));
const blcHas = (P, flag) => P.bf.some(a => blcLevelFlag(a, flag));
const blcIsSquirrel = o => !!o && isCreature(o) && /\bSquirrel\b/.test(o.card.type);

TRIG_FN.blc_myDraw = (o, ctx) => !!ctx.P && ctx.P.i === o.owner;
TRIG_FN.blc_castCreature = (o, ctx) => !!ctx.o && ctx.P.i === o.owner && Rx(ctx.o).kind === 'creature';
TRIG_FN.blc_squeakEnters = (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && isCreature(ctx.o) && /\b(Hamster|Mouse|Rat|Squirrel)\b/.test(ctx.o.card.type);
TRIG_FN.blc_squirrelsHit = (o, ctx) => !!ctx.P && ctx.P.i !== o.owner && (ctx.list || []).some(x => x.owner === o.owner && blcIsSquirrel(x));
TRIG_FN.blc_firstGain = (o, ctx) => !!ctx.P && ctx.P.i === o.owner && ctx.P.blcGainTurn === G.turn && ctx.P.blcGainN === 1;

// a token that enters under a Chatterfang player's control brings Squirrels (2^k - 1 for k Chatterfangs: each applies to what the one before it made); sync helper builds the tokens
let blcChatBusy = false;
function blcSyncToken(P, spec) {
    const words = spec.name.split(' ');
    const colors = words.filter(w => Object.values(COLOR_NAMES).includes(w)).map(w => Object.keys(COLOR_NAMES).find(k2 => COLOR_NAMES[k2] === w));
    const sub = words.filter(w => !Object.values(COLOR_NAMES).includes(w) && w !== 'and' && w !== 'colorless').map(w => w[0].toUpperCase() + w.slice(1)).join(' ') || 'Creature';
    const card = { id: `token-${uidSeq}`, name: `${sub} token`, fullName: `${sub} token`, cost: '', cmc: 0, type: `Token Creature — ${sub}`, text: (spec.kw || []).map(k2 => k2[0].toUpperCase() + k2.slice(1)).join(', '), power: String(spec.p), toughness: String(spec.q), colors, ci: colors, img: null, imgS: null, legal: {} };
    const tok = makeObj(card, P.i, { token: true });
    if (spec.tapped) tok.tapped = true;
    P.bf.push(tok); G.lastMade = tok;
    return tok;
}
function blcMakeSquirrels(P, n) {
    if (n <= 0) return;
    blcChatBusy = true;
    try {
        for (let k = 0; k < n; k++) { const sq = blcSyncToken(P, { name: 'green Squirrel', p: 1, q: 1 }); sq.blcSquirrel = true; fire('enters', { o: sq }); }
        log(`${P.name} ${you(P) ? 'create' : 'creates'} ${n} 1/1 green Squirrel token${n === 1 ? '' : 's'} (Chatterfang).`);
        tokenMade(P);
        fire('creatureTokenMade', { P });
    } finally { blcChatBusy = false; }
}
(function () {
    const f = fire;
    fire = function (ev, ctx = {}) {
        if (G && ev === 'gainLife' && ctx.P) { // "for the first time each turn": count this turn's gains before the triggers look
            if (ctx.P.blcGainTurn !== G.turn) { ctx.P.blcGainTurn = G.turn; ctx.P.blcGainN = 0; }
            ctx.P.blcGainN++;
        }
        if (G && ev === 'enters' && ctx.o && ctx.o.blcExtra) { const n = ctx.o.blcExtra; ctx.o.blcExtra = 0; putCounters(ctx.o, n, G.players[ctx.o.owner]); } // Communal Brewing: it enters with additional counters
        const r = f.apply(this, arguments);
        if (G && ev === 'enters' && ctx.o && ctx.o.token && !ctx.o.blcSquirrel && !blcChatBusy) {
            const X = ctrl(ctx.o);
            const k = X ? X.bf.filter(a => Rx(a).blcChatterfang && !lostAbilities(a)).length : 0;
            if (k > 0) { ctx.o.blcSquirrel = ctx.o.blcSquirrel || false; blcMakeSquirrels(X, 2 ** k - 1); }
        }
        return r;
    };
    // Fisher's Talent: a Fish token becomes a 3/3 Shark (level 2), a Shark token an 8/8 Octopus (level 3)
    const ae = applyEffect;
    applyEffect = function (P, e, t, src) {
        if (e && e.t === 'token' && !e.blcRepl && e.n > 0 && /\b(Fish|Shark)\b/.test(e.name || '') && P) {
            let spec = e, changed = false;
            const l2 = blcHas(P, 'fishShark'), l3 = blcHas(P, 'sharkOctopus');
            if (/\bFish\b/.test(spec.name) && l2) { spec = { ...spec, p: 3, q: 3, name: 'blue Shark', named: undefined }; changed = true; }
            if (/\bShark\b/.test(spec.name) && l3) { spec = { ...spec, p: 8, q: 8, name: 'blue Octopus', named: undefined }; changed = true; }
            if (changed) return ae.call(this, P, { ...spec, blcRepl: true }, t, src);
        }
        return ae.apply(this, arguments);
    };
    const tc = tokenCopyOf;
    tokenCopyOf = function (P, card, opts = {}) {
        const ty = card && card.type || '';
        if (P && /\bToken\b/.test(ty) && /\b(Fish|Shark)\b/.test(ty)) {
            let name = null, p, q;
            const l2 = blcHas(P, 'fishShark'), l3 = blcHas(P, 'sharkOctopus');
            if (/\bFish\b/.test(ty) && l2) { name = 'blue Shark'; p = 3; q = 3; }
            if ((name === 'blue Shark' || /\bShark\b/.test(ty)) && l3) { name = 'blue Octopus'; p = 8; q = 8; }
            if (name) { const tok = blcSyncToken(P, { name, p, q, tapped: opts.tapped }); fire('enters', { o: tok }); tokenMade(P); log(`${P.name} ${you(P) ? 'create' : 'creates'} ${name.replace('blue ', 'an/a ').replace('an/a ', /Octopus/.test(name) ? 'an ' : 'a ')} instead of the copy (Fisher's Talent).`); return tok; }
        }
        return tc.apply(this, arguments);
    };
    // statics: Chitterspitter (+1/+1 per acorn counter on Squirrels), Sword of the Squeak (equipped creature)
    const sb = staticBuffs;
    staticBuffs = function (o) {
        const b = sb.apply(this, arguments);
        if (!G || !isCreature(o)) return b;
        const X = ctrl(o); if (!X) return b;
        if (blcIsSquirrel(o)) permsBy('blcAcorn', a => !!Rx(a).blcAcorn).forEach(a => { if (ctrl(a) === X && !lostAbilities(a)) { const n = (a.ctr && a.ctr.acorn) || 0; b.p += n; b.q += n; } });
        attachmentsOf(o.uid).forEach(a => {
            if (!Rx(a).blcSqueak || lostAbilities(a)) return;
            const n = ctrl(a) ? ctrl(a).bf.filter(x => isCreature(x) && (basePT(x, 'p') === 1 || basePT(x, 'q') === 1)).length : 0;
            b.p += n; b.q += n;
        });
        return b;
    };
    // Gourmand's Talent: during your turn your artifacts are Foods
    const ht = hasType;
    hasType = function (o, type) {
        if (type === 'Food' && G && o && o.card && /\bArtifact\b/.test(o.card.type) && onBf(o.uid) && G.active === o.owner && blcHas(G.players[o.owner], 'foods')) return true;
        return ht.apply(this, arguments);
    };
    // granted activated abilities: Gourmand's Talent (artifacts: Food), The Odd Acorn Gang (Squirrels), Hazel's Brewmaster (Foods)
    let foodAct = null, gangAct = null;
    const ao = actsOf;
    actsOf = function (o) {
        const out = ao.apply(this, arguments);
        try {
            if (!G || !o || !o.card || !onBf(o.uid) || lostAbilities(o)) return out;
            const X = ctrl(o); if (!X) return out;
            let more = null;
            if (/\bArtifact\b/.test(o.card.type) && G.active === o.owner && blcHas(X, 'foods')) { if (!foodAct) foodAct = rulesFor({ name: 'Food', type: 'Artifact — Food', cost: '', text: '{2}, {T}, Sacrifice this artifact: You gain 3 life.', id: 'blc-food-act', cmc: 0 }).acts[0]; more = [foodAct]; }
            if (blcIsSquirrel(o) && X.bf.some(a => Rx(a).blcAcornGang && !lostAbilities(a))) {
                if (!gangAct) { const a0 = rulesFor({ name: 'Gang', type: 'Creature', cost: '', text: '{T}: Target creature gets +2/+2 and gains trample until end of turn. Activate only as a sorcery.', id: 'blc-gang-act', cmc: 0 }).acts[0]; gangAct = { ...a0, effects: a0.effects.map(e => (e.t === 'pump' ? { ...e, only: 'blc:squirrel' } : e)), sorcery: true }; }
                more = (more || []).concat([gangAct]);
            }
            if (/\bFood\b/.test(o.card.type) || hasType(o, 'Food')) {
                for (const b of X.bf) if (Rx(b).blcBrewmaster && !lostAbilities(b)) for (const c of (b.blcBrewExiled || [])) { const acts = rulesFor(c.card).acts.filter(a => !a.levelUp && !a.crew && !a.saddle); if (acts.length) more = (more || []).concat(acts); }
            }
            return more ? [...out, ...more] : out;
        } catch (e) { return out; }
    };
    const pm = permMatches;
    permMatches = function (o, f, P) {
        if (f === 'blc:squirrel') return blcIsSquirrel(o);
        if (f === 'blc:myToken') return !!o.token && o.owner === P.i;
        return pm.apply(this, arguments);
    };
    // Fortune Teller's Talent: lands and spells from the top of your library once you've cast a spell this turn
    const el = extraLandZones;
    extraLandZones = function (P) {
        const out = el.apply(this, arguments);
        const top = P.library[P.library.length - 1];
        if (top && Rx(top).kind === 'land' && !out.includes(top) && blcHas(P, 'fortune') && ((G.castBy || [])[P.i] || 0) > 0) out.push(top);
        return out;
    };
    const sf = svForgeOk;
    svForgeOk = function (P, o) {
        if (o && P.library[P.library.length - 1] === o && Rx(o).kind !== 'land' && blcHas(P, 'fortune') && ((G.castBy || [])[P.i] || 0) > 0) return true;
        return sf.apply(this, arguments);
    };
    const prevCast2 = castSpell;
    castSpell = async function (P, o) { o.blcExtra = 0; return prevCast2.apply(this, arguments); };
})();

function blcChatterXAI(P, o, pool) {
    // the computer kills the best opposing creature it can with its Squirrels (X is the creature's toughness)
    const foesCs = foes(P).flatMap(F => F.bf.filter(x => isCreature(x) && !has(x, 'hexproof') && !has(x, 'shroud')));
    const best = foesCs.filter(x => tou(x) > 0 && tou(x) <= pool.length && creatureValue(x) >= 4).sort((a, b) => creatureValue(b) - creatureValue(a))[0];
    return best ? Math.max(1, tou(best)) : 0;
}
Object.assign(AI_PRE, {
    blc_brewing: () => [],
    blc_brewmaster(P, src) {
        const cards = G.players.flatMap(X => gsT(X.gy));
        const mine = P.bf.some(x => Rx(x).blcBrewmaster);
        const c = cards.filter(k => /\bCreature\b/.test(k.card.type) && rulesFor(k.card).acts.length).sort((a, b) => ((b.owner === P.i ? 0 : 1) - (a.owner === P.i ? 0 : 1)) || (b.card.cmc || 0) - (a.card.cmc || 0))[0]
            || foes(P).flatMap(F => gsT(F.gy)).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] || null;
        return c;
    }
});
Object.assign(PRE_CMD, {
    async blc_brewing(P, src) {
        const fs = foes(P);
        if (!fs.length) return [];
        return await pickPlayers(P, `${src.card.name}: choose any number of target opponents (each draws a card)`, fs, []);
    },
    async blc_brewmaster(P, src) {
        const cards = G.players.flatMap(X => gsT(X.gy));
        if (!cards.length) return null;
        return await pickCard(P, cards, `${src.card.name}: exile up to one target card from a graveyard`, { optional: true });
    }
});
Object.assign(CMD_SCORE, { blc_teamPump: () => 0, blc_chitterspitter: () => 0 });
Object.assign(CMD, {
    async blc_hoofprint(P, e, t, src) {
        if (!onBf(src.uid)) return;
        const yes = P.isAI || AUTOPLAY ? true : await askYes(P, `${src.card.name}: put a hoofprint counter on it?`, { card: src.card });
        if (yes) { addNamedCounter(src, 'hoofprint', 1); log(`${src.card.name} gets a hoofprint counter.`); }
    },
    async blc_brewing(P, e, t, src) {
        const pre = slPre('blc_brewing');
        const chosen = (pre && Array.isArray(pre.v) ? pre.v : AI_PRE.blc_brewing(P, src)).filter(F => F && !F.out && foes(P).includes(F));
        let drawn = 0;
        for (const F of chosen) { const before = F.hand.length; drawCards(F, 1); if (F.hand.length > before) drawn++; }
        if (onBf(src.uid)) { addNamedCounter(src, 'ingredient', 1); if (drawn) addNamedCounter(src, 'ingredient', drawn); log(`${src.card.name} gets ${1 + drawn} ingredient counter${1 + drawn === 1 ? '' : 's'}.`); }
    },
    blc_brewCast(P, e, t, src) {
        const sp = G.ctxRaw && G.ctxRaw.o; if (!sp) return;
        const x = (src.ctr && src.ctr.ingredient) || 0;
        if (x > 0) { sp.blcExtra = (sp.blcExtra || 0) + x; log(`${sp.card.name} will enter with ${x} additional +1/+1 counter${x === 1 ? '' : 's'} (${src.card.name}).`); }
    },
    async blc_chitterspitter(P, e, t, src) {
        const toks = P.bf.filter(x => x.token);
        if (!toks.length || !onBf(src.uid)) return;
        let pick;
        if (P.isAI || AUTOPLAY) {
            const sq = toks.filter(blcIsSquirrel);
            pick = toks.filter(x => !blcIsSquirrel(x) && !isCreature(x))[0] || (sq.length >= 2 ? sq.sort((a, b) => permValue(a) - permValue(b))[0] : null);
        } else pick = await pickCard(P, toks, `${src.card.name}: sacrifice a token to put an acorn counter on it? (skip for no)`, { optional: true });
        if (!pick) return;
        fire('sacrificed', { o: pick }); dieOrLeave(pick, 'gy');
        addNamedCounter(src, 'acorn', 1);
        log(`${P.name} ${you(P) ? 'sacrifice' : 'sacrifices'} ${pick.card.name}; ${src.card.name} gets an acorn counter.`);
    },
    blc_swordAttach: async function (P, e, t, src) {
        const en = G.ctxRaw && G.ctxRaw.o; if (!en || !onBf(src.uid) || !onBf(en.uid)) return;
        const yes = P.isAI || AUTOPLAY ? src.attachedTo !== en.uid : await askYes(P, `${src.card.name}: attach it to ${en.card.name}?`, { card: src.card });
        if (!yes) return;
        src.attachedTo = en.uid; log(`${src.card.name} is attached to ${en.card.name}.`);
    },
    async blc_frugivoreEtb(P, e, t, src) {
        for (let guard = 0; guard < 40; guard++) {
            await applyEffect(P, { t: 'artToken', kind: 'food', n: 1 }, null, src);
            if (P.gy.length < 3) return;
            let again;
            if (P.isAI || AUTOPLAY) again = true;
            else again = await askYes(P, `${src.card.name}: exile three cards from your graveyard? (If you do, create another Food and repeat.)`, { card: src.card });
            if (!again) return;
            const chosen = [];
            for (let k = 0; k < 3; k++) {
                const pool = P.gy.filter(c => !chosen.includes(c));
                const c = P.isAI || AUTOPLAY ? pool.slice().sort((a, b) => ((/\bCreature\b/.test(a.card.type) ? 1 : 0) - (/\bCreature\b/.test(b.card.type) ? 1 : 0)) || (a.card.cmc || 0) - (b.card.cmc || 0))[0] : await pickCard(P, pool, `${src.card.name}: choose a card to exile (${k + 1} of 3)`, { required: true });
                chosen.push(c);
            }
            chosen.forEach(c => { pull(P.gy, c); P.exile.push(c); });
            log(`${P.name} ${you(P) ? 'exile' : 'exiles'} ${chosen.map(c => c.card.name).join(', ')} from the graveyard.`);
        }
    },
    blc_teamPump(P, e, t, src) {
        const n = Number(e.n) || 0;
        P.bf.filter(isCreature).forEach(c => { c.tp += n; c.tkw.push('menace'); });
        log(`${P.name}'s creatures get +${n}/+0 and gain menace until end of turn.`);
    },
    async blc_brewmaster(P, e, t, src) {
        if (!onBf(src.uid)) return;
        const pre = slPre('blc_brewmaster');
        const c = pre ? pre.v : AI_PRE.blc_brewmaster(P, src);
        const owner = c && G.players.find(X => gsT(X.gy).includes(c));
        if (c && owner) {
            pull(owner.gy, c); owner.exile.push(c);
            if (/\bCreature\b/.test(c.card.type)) (src.blcBrewExiled = src.blcBrewExiled || []).push(c);
            log(`${src.card.name} exiles ${c.card.name} from ${you(owner) ? 'your' : owner.name + "'s"} graveyard.`);
        }
        await applyEffect(P, { t: 'artToken', kind: 'food', n: 1 }, null, src);
    },
    blc_teamCounter(P, e, t, src) { P.bf.filter(isCreature).forEach(c => putCounters(c, 1, P)); },
    async blc_fisher(P, e, t, src) {
        const top = P.library[P.library.length - 1];
        if (top) {
            log(`${P.name} ${you(P) ? 'look' : 'looks'} at the top card of ${you(P) ? 'your' : 'their'} library.`);
            if (Rx(top).kind === 'land') {
                const reveal = P.isAI || AUTOPLAY ? true : await askYes(P, `${src.card.name}: the top card is ${top.card.name}. Reveal it to create a Fish token?`, { card: top.card });
                if (reveal) { log(`${P.name} reveals ${top.card.name}.`); await applyEffect(P, { t: 'token', n: 1, p: 1, q: 1, name: 'blue Fish', kw: [] }, null, src); }
            }
        }
        drawCards(P, 1);
    }
});
