// Spellslinger Duels - engine pieces for Duskmourn Commander round 8 (2026-12-11). Wordings: rules/dsc8.js. CMD ids start with ds_.

const DS_NONLAND_TYPES = ['Artifact', 'Creature', 'Enchantment', 'Instant', 'Sorcery', 'Planeswalker', 'Battle'];
const dsFrontTypes = o => { const t = (o.card.type || '').split('—')[0]; return DS_NONLAND_TYPES.filter(k => new RegExp(`\\b${k}\\b`).test(t)); };
const dsSorcerySpeed = P => G.active === P.i && MAIN.includes(G.phase) && !G.stack.length && G.priority === null;
const dsAugUnused = (P, o) => { const used = (P.dsAugUsed && P.dsAugUsed.turn === G.turn) ? P.dsAugUsed.set : []; return dsFrontTypes(o).filter(k => !used.includes(k)); };

// The three "cast it another way" permissions: dsLife (pay life), dsFree (once a turn, free) and dsAug (Aminatou's Augury)
function dsAltOk(P, o, mode) {
    if (!G || !o || !o.card || Rx(o).kind === 'land') return false;
    if (mode === 'dsLife') {
        const src = P.bf.find(a => Rx(a).dsLifeCast && !lostAbilities(a) && (Rx(a).dsLifeCast === 'any' || /\bEnchantment\b/.test(o.card.type)));
        const k = src && Rx(src).dsLifeCast;
        if (!k || P.dsLifeTurn === G.turn || G.active !== P.i || !P.hand.includes(o)) return false;
        if (k === 'enchantment' && !/\bEnchantment\b/.test(o.card.type)) return false;
        if (Rx(o).cost.x) return false;
        return P.life > (o.card.cmc || 0) + (P.isAI ? 8 : 0);
    }
    if (mode === 'dsFree') {
        if (!P.bf.some(a => Rx(a).dsFreeCast && !lostAbilities(a)) || P.dsFreeTurn === G.turn || G.active !== P.i) return false;
        return P.hand.includes(o) || P.library[P.library.length - 1] === o;
    }
    if (mode === 'dsAug') return P.exile.includes(o) && o.dsAug === G.turn && dsAugUnused(P, o).length > 0;
    return false;
}
async function dsAugUse(P, o) {
    const free = dsAugUnused(P, o);
    let pick = free[0];
    if (free.length > 1) {
        const others = P.exile.filter(c => c !== o && c.dsAug === G.turn);
        const score = k => others.filter(c => dsFrontTypes(c).includes(k) && dsAugUnused(P, c).includes(k)).length;
        if (P.isAI || AUTOPLAY) pick = free.slice().sort((a, b) => score(a) - score(b))[0];
        else { const w = await pickWord(P, `${o.card.name}: which card type is this free spell for?`, free); pick = free.includes(w) ? w : free[0]; }
    }
    if (!P.dsAugUsed || P.dsAugUsed.turn !== G.turn) P.dsAugUsed = { turn: G.turn, set: [] };
    P.dsAugUsed.set.push(pick);
    log(`${P.name} ${you(P) ? 'use' : 'uses'} the ${pick} permission of Aminatou's Augury.`);
}

(function () {
    const cao = castAsOk;
    // timing and zones: the extra cast permissions
    const cn = canCastNow;
    canCastNow = function (P, o) {
        if (G && P && o && o.card) {
            // Aminatou's Augury: only through its own free cast, never by paying mana
            if (o.dsAug !== undefined && P.exile.includes(o)) {
                if (o.dsAug !== G.turn || o.castAs !== 'dsAug' || !dsAltOk(P, o, 'dsAug')) return false;
                o.playUntil = G.turn; try { return cn.apply(this, arguments); } finally { o.playUntil = undefined; }
            }
            // Arvinox: permanent spells from among the cards exiled with it
            if (o.dsArv !== undefined && P.exile.includes(o)) {
                if (!['creature', 'artifact', 'enchantment', 'planeswalker', 'battle', 'other'].includes(Rx(o).kind) || /\b(Instant|Sorcery)\b/.test(o.card.type) || o.dsArvBy !== P.i) return false;
                o.playUntil = G.turn; try { return cn.apply(this, arguments); } finally { o.playUntil = undefined; }
            }
            // Timely Ward: flash if it targets a commander
            if (Rx(o).dsTimelyFlash && P.hand.includes(o) && !dsSorcerySpeed(P) && !Rx(o).flash) {
                if (!allPerms().some(x => x.isCommander && isCreature(x) && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i))) return cn.apply(this, arguments);
                const R = Rx(o); R.flash = true; try { return cn.apply(this, arguments); } finally { R.flash = false; }
            }
        }
        return cn.apply(this, arguments);
    };
    const vt = validTargets;
    validTargets = function (P, te, o) {
        const r = vt.apply(this, arguments);
        if (G && o && o.card && Rx(o).dsTimelyFlash && !dsSorcerySpeed(P) && P.hand.includes(o)) return r.filter(x => x && x.o && x.o.isCommander);
        return r;
    };
    // Arvinox pays with mana of any color
    const co = costOf;
    costOf = function (P, o) {
        const c = co.apply(this, arguments);
        if (!G || !o || !c || o.dsArv === undefined || !P.exile.includes(o)) return c;
        const col = ['W', 'U', 'B', 'R', 'G'].reduce((a, k) => a + (c[k] || 0), 0);
        return col ? { ...c, W: 0, U: 0, B: 0, R: 0, G: 0, generic: (c.generic || 0) + col } : c;
    };
    // One with the Multiverse: spells from the top of your library
    const sf = svForgeOk;
    svForgeOk = function (P, o) {
        if (o && P.library[P.library.length - 1] === o && Rx(o).kind !== 'land' && P.bf.some(a => Rx(a).dsCastTopAll && !lostAbilities(a))) return true;
        return sf.apply(this, arguments);
    };
    // Arvinox isn't a creature unless you control three or more permanents you don't own (re-checked after state-based actions)
    function arvSync() {
        if (!G || !G.players) return;
        G.players.forEach(P => P.bf.forEach(o => {
            if (!o.card || !Rx(o).dsArvinox) return;
            const n = P.bf.filter(x => x.owner !== P.i).length;
            o.enchOnly = !(n >= 3) || !!lostAbilities(o);
        }));
    }
    const sb = sba; sba = function () { const r = sb.apply(this, arguments); arvSync(); return r; };
    const st = settle; settle = function () { const r = st.apply(this, arguments); if (!(G && G.dsAugPending && !G.stack.length)) return r; return Promise.resolve(r).then(async v => { const q = G.dsAugPending; G.dsAugPending = null; if (q) for (const e of q) await dsAugAI(e.P); return v; }); };
})();

async function dsAugAI(P) {
    for (const k of DS_NONLAND_TYPES) {
        const pool = P.exile.filter(c => c.dsAug === G.turn && dsAltOk(P, c, 'dsAug') && dsAugUnused(P, c).includes(k) && Rx(c).support !== 'none');
        if (!pool.length) continue;
        const c = pool.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
        c.castAs = 'dsAug';
        let ok = false;
        try { ok = await castFreeAuto(P, c); } catch (e) { ok = false; }
        c.castAs = null;
        if (!ok) { /* could not cast (no target): the permission stays unused */ }
    }
}

Object.assign(AI_PRE, {});
Object.assign(PRE_CMD, {
    async ds_shigeki2(P, src, e) {
        const X = Math.max(0, Number(e.x ?? e.n) || 0);
        const out = [];
        for (let k = 0; k < X; k++) {
            const pool = P.gy.filter(c => !/\bLegendary\b/.test(c.card.type) && !out.includes(c));
            if (!pool.length) break;
            const c = await pickCard(P, pool, `${src.card.name}: choose target nonlegendary card ${k + 1} of ${X} from your graveyard`, { optional: true });
            if (!c) break; out.push(c);
        }
        return out;
    }
});
Object.assign(AI_PRE, {
    ds_shigeki2(P, src, e) { const X = Math.max(0, Number(e.x ?? e.n) || 0); return P.gy.filter(c => !/\bLegendary\b/.test(c.card.type)).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0)).slice(0, X); }
});
Object.assign(CMD_SCORE, { ds_demonPump: () => 3, ds_arvinoxExile: () => 0, ds_shigeki1: () => 4, ds_shigeki2: () => 5, ds_augury: () => 14 });
Object.assign(CMD, {
    ds_demonPump(P, e, t, src) { const X = G.lastSacMv || 0; if (onBf(src.uid) && X > 0) { src.tp += X; log(`${src.card.name} gets +${X}/+0 until end of turn.`); } },
    ds_arvinoxExile(P, e, t, src) {
        foes(P).forEach(F => {
            const c = F.library.shift(); if (!c) return;
            c.dsArv = G.turn; c.dsArvBy = P.i; c.dsFaceDown = true;
            P.exile.push(c); log(`${P.name} exiles the bottom card of ${F.name}'s library face down (${src.card.name}).`);
        });
    },
    ds_shigeki1(P, e, t, src) {
        const top = P.library.splice(-Math.min(4, P.library.length)).reverse();
        log(`${P.name} ${you(P) ? 'reveal' : 'reveals'} ${top.map(c => c.card.name).join(', ') || 'nothing'}.`);
        const lands = top.filter(c => /\bLand\b/.test(c.card.type));
        const rest = top.filter(c => !lands.includes(c));
        return (async () => {
            let pick = null;
            if (lands.length) pick = P.isAI || AUTOPLAY ? lands.sort((a, b) => (/\bBasic\b/.test(a.card.type) ? 1 : 0) - (/\bBasic\b/.test(b.card.type) ? 1 : 0))[0] : await pickCard(P, lands, `${src.card.name}: you may put a land card onto the battlefield tapped`, { optional: true });
            const gone = rest.concat(lands.filter(c => c !== pick));
            if (pick) { resetObj(pick); pick.tapped = true; pick.enteredTurn = G.turn; P.bf.push(pick); fire('landfall', { o: pick }); log(`${P.name} puts ${pick.card.name} onto the battlefield tapped.`); }
            gone.forEach(c => P.gy.push(c));
            if (gone.length) fire('libToGy', { P, cards: gone });
            sba();
        })();
    },
    ds_shigeki2(P, e, t, src) {
        const pre = slPre('ds_shigeki2');
        const picks = (pre ? pre.v : AI_PRE.ds_shigeki2(P, src, e)) || [];
        picks.filter(c => c && P.gy.includes(c)).forEach(c => { pull(P.gy, c); P.hand.push(c); log(`${P.name} returns ${c.card.name} to hand.`); });
    },
    async ds_augury(P, e, t, src) {
        const top = P.library.splice(-Math.min(8, P.library.length)).reverse();
        top.forEach(c => { c.dsAug = G.turn; P.exile.push(c); });
        log(`${P.name} exiles ${top.map(c => c.card.name).join(', ') || 'nothing'} (${src.card.name}).`);
        const lands = top.filter(c => /\bLand\b/.test(c.card.type));
        if (lands.length) {
            const c = P.isAI || AUTOPLAY ? lands[0] : await pickCard(P, lands, `${src.card.name}: you may put a land card onto the battlefield`, { optional: true });
            if (c) { pull(P.exile, c); delete c.dsAug; resetObj(c); c.enteredTurn = G.turn; P.bf.push(c); fire('landfall', { o: c }); log(`${P.name} puts ${c.card.name} onto the battlefield.`); }
        }
        P.dsAugUsed = { turn: G.turn, set: [] };
        if (P.isAI || AUTOPLAY) (G.dsAugPending = G.dsAugPending || []).push({ P });
    }
});
