// Spellslinger Duels - engine pieces for Duskmourn Commander round 7 (2026-12-11). Wordings: rules/dsc7.js. CMD ids start with ds_.

TRIG_FN.ds_myElementalDies = (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && /\bElemental\b/.test(ctx.o.card.type);
const dsIsInsect = c => !!c && !!c.card && (/\bInsect\b/.test(c.card.type) || !!Rx(c).dsGrist);

(function () {
    // Ob Nixilis's emblem: whenever a player draws a card, its owner loses 2 life
    const f = fire;
    fire = function (ev, ctx = {}) {
        const r = f.apply(this, arguments);
        if (G && ev === 'draw' && ctx.P) {
            G.players.forEach(Y => {
                const k = (Y.emblems || []).filter(e => e === 'dsObNix').length;
                if (k && !Y.out) { Y.life -= 2 * k; log(`${Y.name} ${you(Y) ? 'lose' : 'loses'} ${2 * k} life (Ob Nixilis's emblem).`); f.call(this, 'loseLife', { P: Y, n: 2 * k }); }
            });
        }
        return r;
    };
    // Titania: you may play Forests from your graveyard
    const el = extraLandZones;
    extraLandZones = function (P) {
        const out = el.apply(this, arguments);
        if (P.bf.some(a => Rx(a).dsTitania && !lostAbilities(a))) P.gy.filter(c => Rx(c).kind === 'land' && /\bForest\b/.test(c.card.type)).forEach(c => { if (!out.includes(c)) out.push(c); });
        return out;
    };
    // Grist: a 1/1 Insect creature in addition while it isn't on the battlefield
    const ht = hasType;
    hasType = function (o, type) {
        if (o && o.card && (type === 'Insect' || type === 'Creature') && !onBf(o.uid) && Rx(o).dsGrist) return true;
        return ht.apply(this, arguments);
    };
    // Aminatou, Veil Piercer: enchantment cards in your hand have miracle (cost reduced by {4})
    const fm = typeof frMiracle === 'function' ? frMiracle : null;
    frMiracle = function (o) {
        const base = fm ? fm.apply(this, arguments) : null;
        if (base || !G || !o || o.owner === undefined || !o.card) return base;
        const P = G.players[o.owner];
        if (!P || !P.hand.includes(o) || !/\bEnchantment\b/.test(o.card.type) || /\b(Instant|Sorcery)\b/.test(o.card.type) || !P.bf.some(a => Rx(a).dsAminatou && !lostAbilities(a))) return base;
        const c = { ...parseCost(o.card.cost || '') }; c.generic = Math.max(0, (c.generic || 0) - 4);
        return c;
    };
    // The Master of Keys: every enchantment card in your graveyard has escape (mana cost plus exile three other cards)
    function masterSync() {
        if (!G || !G.players) return;
        G.players.forEach(P => {
            const on = P.bf.some(x => Rx(x).dsMasterEscape && !lostAbilities(x));
            P.gy.forEach(c => {
                const R = Rx(c); if (!R) return;
                if (on && /\bEnchantment\b/.test(c.card.type) && R.kind !== 'land' && !R.escape) R.escape = { n: 3, cost: { ...R.cost }, dsGranted: true };
                else if (!on && R.escape && R.escape.dsGranted) delete R.escape;
            });
        });
    }
    const sb = sba; sba = function () { const r = sb.apply(this, arguments); masterSync(); return r; };
    const st = settle; settle = async function () { const r = await st.apply(this, arguments); masterSync(); return r; };
})();

Object.assign(AI_PRE, {
    ds_whip(P) { return gsT(P.gy).filter(c => /\bCreature\b/.test(c.card.type)).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] || null; },
    ds_sisterCall(P) {
        const pool = gsT(P.gy).filter(c => Rx(c).kind !== 'instant' && Rx(c).kind !== 'sorcery' && /\b(Artifact|Creature|Enchantment|Land|Planeswalker|Battle)\b/.test(c.card.type) && !/\b(Instant|Sorcery)\b/.test(c.card.type));
        return pool.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] || null;
    },
    ds_eldest(P) {
        const pool = G.players.flatMap(X => gsT(X.gy).filter(c => /\b(Creature|Planeswalker)\b/.test(c.card.type)));
        return pool.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] || null;
    }
});
Object.assign(PRE_CMD, {
    async ds_whip(P, src) { const pool = gsT(P.gy).filter(c => /\bCreature\b/.test(c.card.type)); return pool.length ? await pickCard(P, pool, `${src.card.name}: return target creature card from your graveyard to the battlefield`) : null; },
    async ds_sisterCall(P, src) { const pool = gsT(P.gy).filter(c => /\b(Artifact|Creature|Enchantment|Land|Planeswalker|Battle)\b/.test(c.card.type) && !/\b(Instant|Sorcery)\b/.test(c.card.type)); return pool.length ? await pickCard(P, pool, `${src.card.name}: choose target permanent card in your graveyard`) : null; },
    async ds_eldest(P, src) { const pool = G.players.flatMap(X => gsT(X.gy).filter(c => /\b(Creature|Planeswalker)\b/.test(c.card.type))); return pool.length ? await pickCard(P, pool, `${src.card.name}: choose a creature or planeswalker card from a graveyard`) : null; }
});
Object.assign(CMD_SCORE, { ds_obEmblem: () => 25, ds_onyx: () => 20, ds_whip: () => 6, ds_wrennLands: () => 4, ds_wrennUlt: () => 10, ds_gristPlus: () => 6, ds_chant: () => 0, ds_stickfingers: () => 0, ds_masterKeys: () => 0 });
Object.assign(CMD, {
    ds_obEmblem(P, e, t, src) { const X = t && t.p; if (!X) return; (X.emblems = X.emblems || []).push('dsObNix'); log(`${X.name} gets an emblem: whenever a player draws a card, ${X.name} loses 2 life.`); },
    async ds_onyx(P, e, t, src) {
        for (let k = 0; k < 7; k++) {
            for (const F of foes(P)) {
                if (F.out) continue;
                let disc = false;
                if (F.hand.length) disc = F.isAI || AUTOPLAY ? (F.life <= 9 || F.hand.length > 4) : await askYes(F, `${src.card.name}: discard a card? (If not, you lose 3 life.)  [${k + 1} of 7]`, { card: src.card, yes: 'Discard a card', no: 'Lose 3 life' });
                if (disc) { const c = F.isAI || AUTOPLAY ? F.hand.slice().sort((a, b) => aiKeepValue(F, a) - aiKeepValue(F, b))[0] : await pickCard(F, F.hand, `${src.card.name}: discard a card`, { required: true }); if (c) { pull(F.hand, c); F.gy.push(c); c.gyTurn = G.turn; c.discardTurn = G.turn; log(`${F.name} ${you(F) ? 'discard' : 'discards'} ${c.card.name}.`); fire('discarded', { P: F, o: c }); } }
                else { F.life -= 3; log(`${F.name} ${you(F) ? 'lose' : 'loses'} 3 life.`); fire('loseLife', { P: F, n: 3 }); }
            }
            sba(); if (G.over) return;
        }
    },
    ds_whip(P, e, t, src) {
        const pre = slPre('ds_whip');
        const x = pre ? pre.v : AI_PRE.ds_whip(P);
        if (!x || !gsT(P.gy).includes(x)) return;
        reanimateFrom(P, P, x);
        if (onBf(x.uid)) { x.tkw.push('haste'); x.unearthed = true; x.exileAtEnd = G.turn; }
        sba();
    },
    async ds_titaniaMill(P, e, t, src) {
        const yes = P.isAI || AUTOPLAY ? P.library.length > 15 : await askYes(P, `${src.card.name}: mill three cards?`, { card: src.card });
        if (yes) doMill(P, 3);
    },
    ds_chant(P, e, t, src) {
        if (!P.gy.length) return;
        const c = P.gy[Math.floor(grand() * P.gy.length)];
        log(`${src.card.name} chooses ${c.card.name} at random.`);
        if (/\bCreature\b/.test(c.card.type)) reanimateFrom(P, P, c); else { pull(P.gy, c); P.hand.push(c); log(`${c.card.name} returns to ${P.name}'s hand.`); }
        sba();
    },
    async ds_gristPlus(P, e, t, src) {
        let again = true, guard = 0;
        while (again && guard++ < 40) {
            again = false;
            await applyEffect(P, { t: 'token', n: 1, p: 1, q: 1, name: 'black and green Insect', kw: [] }, null, src);
            const c = P.library[P.library.length - 1];
            if (!c) break;
            const before = P.gy.length;
            doMill(P, 1);
            const m = P.gy[P.gy.length - 1];
            if (P.gy.length > before && dsIsInsect(m) && onBf(src.uid)) { src.loyalty = (src.loyalty || 0) + 1; log(`${src.card.name} gets a loyalty counter (Insect milled).`); again = true; }
        }
    },
    ds_stickfingers(P, e, t, src) {
        const X = Math.max(0, src.xVal || 0);
        const rev = [], creatures = [];
        while (creatures.length < X && P.library.length) { const c = P.library.pop(); rev.push(c); if (/\bCreature\b/.test(c.card.type)) creatures.push(c); }
        log(`${P.name} reveals ${rev.length} card${rev.length === 1 ? '' : 's'} (${creatures.length} creature card${creatures.length === 1 ? '' : 's'}).`);
        creatures.forEach(c => P.gy.push(c));
        if (creatures.length) fire('libToGy', { P, cards: creatures });
        shuffle(rev.filter(c => !creatures.includes(c))).forEach(c => P.library.unshift(c));
        sba();
    },
    async ds_sisterCall(P, e, t, src) {
        const pre = slPre('ds_sisterCall');
        const x = pre ? pre.v : AI_PRE.ds_sisterCall(P);
        if (!x || !gsT(P.gy).includes(x)) return;
        const types = (x.card.type.split('—')[0].match(/\b(Artifact|Creature|Enchantment|Land|Planeswalker|Battle)\b/g)) || [];
        const pool = P.bf.filter(a => types.some(ty => new RegExp(`\\b${ty}\\b`).test(a.card.type)));
        if (!pool.length) return;
        const s = P.isAI || AUTOPLAY ? pool.sort((a, b) => permValue(a) - permValue(b))[0] : await pickCard(P, pool, `${src.card.name}: you may sacrifice a permanent that shares a card type with ${x.card.name}`, { optional: true });
        if (!s || (P.isAI && permValue(s) >= permValue(x))) return;
        fire('sacrificed', { o: s }); dieOrLeave(s, 'gy'); log(`${P.name} ${you(P) ? 'sacrifice' : 'sacrifices'} ${s.card.name}.`);
        if (gsT(P.gy).includes(x)) { reanimateFrom(P, P, x); if (onBf(x.uid)) x.unearthed = true; }
        sba();
    },
    ds_eldest(P, e, t, src) {
        const pre = slPre('ds_eldest');
        const x = pre ? pre.v : AI_PRE.ds_eldest(P);
        if (!x) return;
        const X = G.players.find(Z => gsT(Z.gy).includes(x)); if (!X) return;
        reanimateFrom(P, X, x);
        sba();
    },
    ds_masterKeys(P, e, t, src) {
        const X = Math.max(0, src.xVal || 0);
        if (X > 0 && onBf(src.uid)) putCounters(src, X, P);
        if (X > 0) doMill(P, 2 * X);
    },
    async ds_wrennLands(P, e, t, src) {
        const pool = P.hand.filter(c => Rx(c).kind === 'land');
        if (!pool.length) return;
        let chosen;
        if (P.isAI || AUTOPLAY) chosen = pool.slice();
        else { chosen = []; const left = pool.slice(); while (left.length) { const c = await pickCard(P, left, `${src.card.name}: put a land card onto the battlefield tapped (or none to stop)`, { optional: true }); if (!c) break; chosen.push(c); pull(left, c); } }
        chosen.forEach(c => { pull(P.hand, c); resetObj(c); c.tapped = true; c.enteredTurn = G.turn; P.bf.push(c); fire('landfall', { o: c }); log(`${P.name} puts ${c.card.name} onto the battlefield tapped.`); });
    },
    ds_wrennUlt(P, e, t, src) {
        const back = P.gy.filter(c => /\b(Artifact|Creature|Enchantment|Land|Planeswalker|Battle)\b/.test(c.card.type) && !/\b(Instant|Sorcery)\b/.test(c.card.type));
        back.forEach(c => { pull(P.gy, c); P.hand.push(c); });
        log(`${P.name} returns ${back.length} permanent card${back.length === 1 ? '' : 's'} from the graveyard to hand.`);
        P.noMaxHand = true; (P.emblems = P.emblems || []).push('noMaxHand'); log(`${P.name} gets an emblem: no maximum hand size.`);
    }
});
