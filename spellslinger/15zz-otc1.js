// Spellslinger Duels - engine pieces for the four Outlaws of Thunder Junction Commander decks (OTC, 2026-12-23). Wordings: rules/otc1.js. CMD ids start with otc_.

const otcHuman = P => !(P.isAI || (AUTOPLAY && !window.__PRE_FORCE));
const otcIsLand = o => /\bLand\b/.test(o.card.type);
const otcTokCards = {};
function otcTokCard(name, type, p, q, colors, text) {
    const k = `${name}|${type}|${p}|${q}|${colors.join('')}|${text || ''}`;
    return otcTokCards[k] || (otcTokCards[k] = { id: `token-otc-${name.replace(/\W/g, '').toLowerCase()}-${Object.keys(otcTokCards).length}`, name, fullName: `${name} (token)`, cost: '', cmc: 0, type, text: text || '', power: p === null ? null : String(p), toughness: q === null ? null : String(q), colors, ci: colors, img: null, imgS: null, legal: {} });
}
const otcSandCard = () => otcTokCard('Sand Warrior', 'Creature — Sand Warrior', 1, 1, ['R', 'G', 'W'], '');
const otcPlantWarCard = () => otcTokCard('Plant Warrior', 'Creature — Plant Warrior', 4, 2, ['G'], 'Reach');
function otcMakeTok(P, card, opts = {}) { const t = tokenCopyOf(P, card, opts); return t; }
const otcTypes = c => { const t = (c.card.type.split(' — ')[0] || '').split(' ').filter(w => w && !/^(Legendary|Basic|Snow|World|Tribal|Token)$/.test(w)); return t; };
const otcNoLife = (P, n) => { if (n > 0) { P.life -= n; log(`${P.name} ${you(P) ? 'lose' : 'loses'} ${n} life.`); fire('loseLife', { P, n }); } };
function otcDiscard(X, c) { if (!X.hand.includes(c)) return; pull(X.hand, c); X.gy.push(c); c.discardTurn = G.turn; log(`${X.name} ${you(X) ? 'discard' : 'discards'} ${c.card.name}.`); fire('discarded', { P: X, o: c }); }
const otcLibTop = (X, n) => X.library.slice(-n).reverse();
const otcGreatestCmdr = P => { const all = G.players.flatMap(X => [...X.command, ...X.bf, ...X.gy, ...X.exile, ...X.hand, ...X.library]).filter(c => c.isCommander && (c.owner === P.i || c.realOwner === P.i)); return Math.max(0, ...all.map(c => c.card.cmc || 0)); };
// the cards you may "play for as long as they remain exiled", spending mana as though it were any type (Gonti, Dream-Thief's Bandana ...)
function otcStealExile(P, H, c, forever = true) { exilePlayFrom(P, H, c, forever ? 1e9 : G.turn); c.anyMana = true; return c; }
// pick one card from a list: a person chooses, the computer takes the dearest
async function otcPick(P, list, title, opts = {}) {
    if (!list.length) return null;
    if (!otcHuman(P) || (list.length === 1 && opts.required)) return list.slice().sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
    return await pickCard(P, list, title, opts);
}

// ===================== Desert Bloom =====================
TRIG_FN.otc_myLandGy = (o, ctx) => { if (!ctx.P || ctx.P.i !== o.owner) return false; const k = `${G.otcPass || 0}`; if (o.otcLgPass === k) return false; o.otcLgPass = k; return true; };
TRIG_FN.otc_myLandGyOnce = (o, ctx) => { if (!TRIG_FN.otc_myLandGy(o, ctx)) return false; if (o.otcOnceTurn === G.turn) return false; o.otcOnceTurn = G.turn; return true; };
TRIG_FN.otc_myDesertGy = (o, ctx) => !!ctx.P && ctx.P.i === o.owner && !!ctx.o && hasType(ctx.o, 'Desert');
TRIG_FN.otc_desertEnters = (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && otcIsLand(ctx.o) && hasType(ctx.o, 'Desert');
BLOCK_FN.otc_desertwalk = (b, atk) => !ctrl(b).bf.some(x => hasType(x, 'Desert'));
BLOCK_FN.otc_flyOnly = (b, atk) => has(b, 'flying');
{
    const sb = sba;
    sba = function () { G.otcPass = (G.otcPass || 0) + 1; return sb.apply(this, arguments); };
    // Dune Chanter: lands you control and land cards you own that aren't on the battlefield are Deserts
    const ht = hasType;
    hasType = function (o, type) {
        if (type === 'Desert' && o && o.card && G && G.players && /\bLand\b/.test(o.card.type) && !/\bDesert\b/.test(o.card.type)) {
            const ch = permsBy('otcChanter', x => !!Rx(x).otcChanter); if (ch.length && ch.some(x => x.owner === o.owner && !lostAbilities(x))) return true;
        }
        return ht.apply(this, arguments);
    };
    // Hazezon: you may play Desert lands from your graveyard
    const el = extraLandZones;
    extraLandZones = function (P) {
        const out = el.apply(this, arguments);
        if (P.bf.some(x => Rx(x).otcDesertGy && !lostAbilities(x))) P.gy.filter(x => Rx(x).kind === 'land' && hasType(x, 'Desert') && !out.includes(x)).forEach(x => out.push(x));
        return out;
    };
    // Mana from a Desert: tag the mana so a spell paid with it can count it (Cataclysmic Prospecting)
    const mo = manaOf;
    manaOf = function (o) {
        const m = mo.apply(this, arguments);
        if (m && !m.rider && o && o.card && G && G.players && /\bLand\b/.test(o.card.type) && (/\bDesert\b/.test(o.card.type) || hasType(o, 'Desert'))) return { ...m, rider: 'otcDesert' };
        return m;
    };
    // Magmatic Insight: discard a land card as an additional cost
    const ao = addCostOk;
    addCostOk = function (P, o) { const a = Rx(o).addCost; if (a && a.otcDiscardLand) return P.hand.some(x => x !== o && otcIsLand(x)); return ao.apply(this, arguments); };
    const pa = payAddCost;
    payAddCost = async function (P, o) {
        const a = Rx(o).addCost;
        if (a && a.otcDiscardLand) {
            const pool = P.hand.filter(x => x !== o && otcIsLand(x));
            const c = await otcPick(P, pool, `${o.card.name}: discard a land card`, { required: true }) || pool[0];
            otcDiscard(P, c); return;
        }
        return pa.apply(this, arguments);
    };
    const cs = castSpell;
    castSpell = async function (P, o) { if (o) o.otcDesertN = 0; return cs.apply(this, arguments); };
}
MANA_RIDERS.otcDesert = function (P, o) { o.otcDesertN = (o.otcDesertN || 0) + 1; };
const otcCardTypes = P => { const s = new Set(); P.gy.forEach(c => otcTypes(c).forEach(t => s.add(t))); return s.size; };

Object.assign(CMD, {
    otc_delirium(P, e, t, src) { if (otcCardTypes(P) >= 4) { const k = otcMakeTok(P, otcTokCard('Angel', 'Creature — Angel', 4, 4, ['W'], 'Flying')); log(`${src.card.name}: delirium — a 4/4 Angel with flying.`); } },
    otc_plant(P, e, t, src) { otcMakeTok(P, otcTokCard('Plant', 'Creature — Plant', 0, 1, ['G'], '')); },
    otc_sand(P, e, t, src) { for (let k = 0; k < (e.n || 1); k++) otcMakeTok(P, otcSandCard()); },
    otc_plantWarrior(P, e, t, src) { otcMakeTok(P, otcPlantWarCard()); },
    async otc_genesis(P, e, t, src) {
        const X = Math.max(0, e.n || 0), top = P.library.splice(-Math.min(X, P.library.length)).reverse();
        log(`${P.name} ${you(P) ? 'reveal' : 'reveals'} ${top.map(c => c.card.name).join(', ') || 'nothing'}.`);
        const pool = top.filter(c => !otcIsLand(c) && !/\b(Instant|Sorcery)\b/.test(c.card.type) && (c.card.cmc || 0) <= X);
        const pick = pool.length ? await otcPick(P, pool, `${src.card.name}: put a nonland permanent card with mana value ${X} or less onto the battlefield`, { optional: true }) : null;
        if (pick) { top.splice(top.indexOf(pick), 1); log(`${pick.card.name} is put onto the battlefield.`); putOntoBattlefield(P, pick, false); }
        P.library.push(...top); shuffle(P.library);
    },
    async otc_mendMill(P, e, t, src) {
        doMill(P, 2);
        const pool = P.gy.filter(c => /\bCreature\b/.test(c.card.type));
        if (!pool.length) return;
        if (otcHuman(P) && !(await askYes(P, `${src.card.name}: return a creature card from your graveyard to your hand?`, { card: src.card, yes: 'Choose a creature', no: 'No' }))) return;
        const c = await otcPick(P, pool, `${src.card.name}: return a creature card to your hand`, { optional: true });
        if (c) { pull(P.gy, c); P.hand.push(c); log(`${c.card.name} returns to ${you(P) ? 'your' : 'their'} hand.`); }
    },
    otc_mendReturn(P, e, t, src) {
        P.gy.filter(otcIsLand).forEach(c => { log(`${c.card.name} is put onto the battlefield.`); putOntoBattlefield(P, c, false); });
        P.library.push(...P.gy.splice(0)); shuffle(P.library); log(`${P.name} ${you(P) ? 'shuffle' : 'shuffles'} ${you(P) ? 'your' : 'their'} graveyard into ${you(P) ? 'your' : 'their'} library.`);
    },
    async otc_scoutSearch(P, e, t, src) {
        const mine = P.bf.filter(otcIsLand).length;
        if (!foes(P).some(F => F.bf.filter(otcIsLand).length > mine)) return;
        const pool = P.library.filter(c => otcIsLand(c) && hasType(c, 'Desert'));
        const c = pool.length ? await otcPick(P, pool, `${src.card.name}: search for a Desert card`, { optional: true }) : null;
        if (c) { log(`${P.name} ${you(P) ? 'search' : 'searches'} for ${c.card.name}.`); putOntoBattlefield(P, c, true); }
        shuffle(P.library);
    },
    otc_chanterMill(P, e, t, src) { const n = doMill(P, 2).filter(otcIsLand).length; if (n) gainLifeFor(P, n); },
    otc_prospect(P, e, t, src) {
        const X = Math.max(0, e.n || src.xVal || 0);
        allPerms().filter(isCreature).forEach(c => damage(c, X, src));
        const n = src.otcDesertN || 0;
        for (let k = 0; k < n; k++) { const tr = makeArtifactToken(P, 'treasure'); if (tr) tr.tapped = true; }
        if (n) log(`${src.card.name}: ${n} tapped Treasure token${n === 1 ? '' : 's'}.`);
    },
    otc_regrowth(P, e, t, src) {
        const sel = slPre('otc_regrowth'); const picks = ((sel && sel.v) || gsT(P.gy).filter(otcIsLand).sort((a, b) => landColorsOf(b).length - landColorsOf(a).length).slice(0, 3).map(c => c.uid)).map(u => gsT(P.gy).find(c => c.uid === u)).filter(Boolean);
        picks.forEach(c => { log(`${c.card.name} returns to the battlefield tapped.`); putOntoBattlefield(P, c, true); });
        for (let k = 0; k < picks.length; k++) otcMakeTok(P, otcPlantWarCard());
    },
    otc_preserve(P, e, t, src) {
        if (!onBf(src.uid)) return;
        const X = otcGreatestCmdr(P); ttAnimate(src, X, X, ['Plant'], ['reach'], ['G']); log(`${src.card.name} becomes a ${X}/${X} green Plant creature with reach until end of turn.`);
    },
    otc_rumble(P, e, t, src) {
        P.bf.filter(x => isCreature(x) && x !== src).forEach(x => { x.tp += 3; x.tq += 3; if (!x.tkw.includes('trample')) x.tkw.push('trample'); });
        log(`${src.card.name}: other creatures you control get +3/+3 and gain trample until end of turn.`);
    },
    async otc_winding(P, e, t, src) {
        const w = await pickWord(P, `${src.card.name}: choose creature or land`, ['creature', 'land']);
        const top = P.library.splice(-Math.min(4, P.library.length)).reverse();
        log(`${P.name} ${you(P) ? 'reveal' : 'reveals'} ${top.map(c => c.card.name).join(', ') || 'nothing'}.`);
        top.forEach(c => { if ((w === 'creature' && /\bCreature\b/.test(c.card.type)) || (w === 'land' && otcIsLand(c))) P.hand.push(c); else { P.gy.push(c); } });
    },
    async otc_thrilling(P, e, t, src) {
        gainLifeFor(P, 2);
        if (P.hand.length < 2) return;
        if (otcHuman(P) && !(await askYes(P, `${src.card.name}: discard two cards to draw three?`, { card: src.card, yes: 'Discard two, draw three', no: 'No' }))) return;
        if (!otcHuman(P) && P.hand.length < 4) return;
        const cards = [];
        for (let k = 0; k < 2; k++) { const c = await otcPick(P, P.hand.filter(x => !cards.includes(x)).sort((a, b) => (otcIsLand(b) ? 1 : 0) - (otcIsLand(a) ? 1 : 0)), `${src.card.name}: discard a card (${k + 1} of 2)`, { required: true }) || P.hand.find(x => !cards.includes(x)); cards.push(c); }
        // the computer discards its two worst cards
        cards.forEach(c => otcDiscard(P, c)); drawCards(P, 3);
    },
    async otc_farmer(P, e, t, src) {
        doMill(P, 3);
        const pool = P.gy.filter(otcIsLand); if (!pool.length) return;
        if (otcHuman(P) && !(await askYes(P, `${src.card.name}: return a land card from your graveyard to your hand?`, { card: src.card, yes: 'Choose a land', no: 'No' }))) return;
        const c = await otcPick(P, pool, `${src.card.name}: return a land card to your hand`, { optional: true });
        if (c) { pull(P.gy, c); P.hand.push(c); log(`${c.card.name} returns to ${you(P) ? 'your' : 'their'} hand.`); }
    },
    async otc_frontier(P, e, t, src) {
        const got = [];
        for (let k = 0; k < 2; k++) {
            const pool = P.library.filter(c => otcIsLand(c) && (/\bBasic\b/.test(c.card.type) || hasType(c, 'Desert')) && !got.includes(c));
            if (!pool.length) break;
            const c = await otcPick(P, pool.sort((a, b) => landColorsOf(b).length - landColorsOf(a).length), `${src.card.name}: search for a basic land or Desert card (${k + 1} of 2)`, { optional: true });
            if (!c) break; got.push(c);
        }
        got.forEach(c => { log(`${P.name} ${you(P) ? 'search' : 'searches'} for ${c.card.name}.`); putOntoBattlefield(P, c, true); });
        shuffle(P.library);
    },
    async otc_wreck(P, e, t, src) {
        doMill(P, 5);
        const pool = P.gy.filter(otcIsLand); if (!pool.length) return;
        if (otcHuman(P) && !(await askYes(P, `${src.card.name}: put a land card from your graveyard onto the battlefield tapped?`, { card: src.card, yes: 'Choose a land', no: 'No' }))) return;
        const c = await otcPick(P, pool, `${src.card.name}: put a land card onto the battlefield tapped`, { optional: true });
        if (c) { log(`${c.card.name} is put onto the battlefield tapped.`); putOntoBattlefield(P, c, true); }
    },
    async otc_cultivator(P, e, t, src) {
        const lands = P.hand.filter(otcIsLand); if (!lands.length) return;
        let n = 0;
        if (otcHuman(P)) {
            const k = await askNumber(P, `${src.card.name}: discard how many land cards?`, 0, lands.length, 0, { card: src.card });
            const ch = [];
            for (let i = 0; i < (k || 0); i++) { const c = await otcPick(P, lands.filter(x => !ch.includes(x)), `${src.card.name}: discard a land card (${i + 1} of ${k})`, { required: true }); ch.push(c); }
            ch.forEach(c => otcDiscard(P, c)); n = ch.length;
        } else { const keep = Math.max(2, P.bf.filter(otcIsLand).length >= 6 ? 0 : 2); const extra = lands.slice(keep); extra.forEach(c => otcDiscard(P, c)); n = extra.length; }
        if (n && onBf(src.uid)) { putCounters(src, n, src); drawCards(P, n); }
    }
});
Object.assign(PRE_CMD, {
    async otc_regrowth(P, src) {
        const pool = gsT(P.gy).filter(otcIsLand), got = [];
        for (let k = 0; k < 3 && pool.length; k++) { const c = await pickCard(P, pool.filter(x => !got.includes(x)), `${src.card.name}: target land card in your graveyard (${k + 1} of 3)`, { optional: true }); if (!c) break; got.push(c); }
        return got.map(c => c.uid);
    }
});
Object.assign(AI_PRE, { otc_regrowth(P) { return gsT(P.gy).filter(otcIsLand).sort((a, b) => landColorsOf(b).length - landColorsOf(a).length).slice(0, 3).map(c => c.uid); } });
Object.assign(CMD_SCORE, { otc_delirium: () => 4, otc_prospect: () => 1, otc_regrowth: () => 6, otc_winding: () => 4, otc_thrilling: () => 2, otc_frontier: () => 7 });

// ===================== Grand Larceny =====================
const otcFoeOf = (P, id) => { const s = slPre(id); const F = s && s.v !== false && s.v !== undefined ? G.players[s.v] : null; return F && !F.out ? F : foes(P).find(x => x.library.length) || foes(P)[0]; };
const otcFoePre = id => async (P, src) => { const F = await chooseFoeTarget(P, `${src.card.name}: choose a target opponent`); return F ? F.i : false; };
const otcFoeAI = P => (foes(P).slice().sort((a, b) => b.library.length - a.library.length)[0] || foes(P)[0] || {}).i;
// a card of another player's zone becomes one you may cast or play (any mana type, free, or this turn only)
function otcGrant(P, c, o = {}) {
    const X = G.players.find(Y => ['library', 'gy', 'exile', 'hand'].some(z => Y[z].includes(c)));
    if (X) ['library', 'gy', 'exile', 'hand'].forEach(z => pull(X[z], c));
    if (c.owner !== P.i) { c.realOwner = c.realOwner ?? c.owner; c.owner = P.i; }
    c.playUntil = o.until ?? 1e9; if (o.any !== false) c.anyMana = true; if (o.free) c.freeCast = true;
    P.exile.push(c); return c;
}
async function otcCastFree(P, c, o = {}) {
    const X = G.players.find(Y => ['gy', 'exile', 'library', 'hand'].some(z => Y[z].includes(c)));
    if (!X) return false;
    const was = { owner: c.owner, real: c.realOwner };
    if (c.owner !== P.i) { c.realOwner = c.realOwner ?? c.owner; c.owner = P.i; }
    if (o.exile) c.exileAfter = true;
    const ok = await castFreeFrom(P, c, o.target);
    if (!ok) { c.owner = was.owner; if (was.real === undefined) delete c.realOwner; else c.realOwner = was.real; delete c.exileAfter; }
    return ok;
}
async function otcMayCast(P, c, title) {
    if (!c || Rx(c).kind === 'land') return false;
    if (otcHuman(P) && !(await askYes(P, `${title}: cast ${c.card.name} without paying its mana cost?`, { card: c.card, yes: 'Cast it', no: 'Not now' }))) return false;
    return await otcCastFree(P, c);
}
function otcManifest(P, H) {
    const x = H.library.pop(); if (!x) return null;
    resetObj(x); x.fdCard = x.card; x.card = faceDownCard(false); x.manifest = true;
    x.realOwner = H.i; x.owner = P.i; x.enteredTurn = G.turn; P.bf.push(x);
    log(`${P.name} ${you(P) ? 'manifest' : 'manifests'} the top card of ${H.name === 'You' ? 'your' : H.name + "'s"} library.`); fire('enters', { o: x }); return x;
}
TRIG_FN.otc_oppCastNotHand = (o, ctx) => !!ctx.o && ctx.P.i !== o.owner && !ctx.o.castFromHand;
TRIG_FN.otc_myEnd = (o, ctx) => G.active === o.owner;
TRIG_FN.otc_oppOwned = (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && ctx.o.realOwner !== undefined && ctx.o.realOwner !== o.owner && !otcIsLand(ctx.o) && !ctx.o.token;
TRIG_FN.otc_oppAttacksMe = (o, ctx) => (ctx.list || []).some(x => x.owner !== o.owner && attackAimedAt(x, o.owner));
TRIG_FN.otc_oppUpkeep = (o, ctx) => G.active !== o.owner;
TRIG_FN.otc_foreignDies = (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && ctx.o.realOwner !== undefined && ctx.o.realOwner !== o.owner && !ctx.o.token;
TRIG_FN.otc_groupHit = (o, ctx) => {
    const src = ctx.src; if (!src || src.owner !== o.owner) return false;
    const seen = o.otcGrp = o.otcGrp || new Set();
    for (const H of ctx.hit || []) { if (H.i === o.owner || H.out) continue; const key = `${ctx.step}:${H.i}`; if (!seen.has(key)) { seen.add(key); (o.otcHitQ = o.otcHitQ || []).push(H.i); return true; } }
    return false;
};
TRIG_FN.otc_equippedHit = (o, ctx) => !!ctx.src && ctx.src.uid === o.attachedTo;
const otcHitPlayer = src => { const i = (src.otcHitQ || []).shift(); const H = i !== undefined ? G.players[i] : null; return H && !H.out ? H : null; };
{
    // costs: Savvy Trader, Doc Aurlock, Gonti, Nashi
    const co = costOf;
    costOf = function (P, o) {
        const c = co.apply(this, arguments);
        if (!G || !c || !o || !o.card || o._free) return c;
        if (o.otcNashi && P.exile.includes(o) && o.otcNashiOn && !otcIsLand(o)) return { ...c, generic: 0, W: 0, U: 0, B: 0, R: 0, G: 0, C: 0, x: false };
        const mine = permsBy('otcCostAny', x => !!(Rx(x).otcTraderCost || Rx(x).otcDocCost || Rx(x).otcGontiCost)).filter(x => x.owner === P.i && !lostAbilities(x));
        let cut = 0;
        if (!mine.length) return c;
        if (!P.hand.includes(o)) cut += mine.filter(x => Rx(x).otcTraderCost).length;
        if (P.gy.includes(o) || P.exile.includes(o)) cut += 2 * mine.filter(x => Rx(x).otcDocCost).length;
        if (o.realOwner !== undefined && o.realOwner !== P.i) cut += mine.filter(x => Rx(x).otcGontiCost).length;
        if (cut && typeof c.generic === 'number' && c.generic > 0) return { ...c, generic: Math.max(0, c.generic - cut) };
        return c;
    };
    // Doc Aurlock: plotting costs {2} less
    const withPlot = (P, o, fn) => { const R = Rx(o), orig = R.plot; const n = P.bf.filter(x => Rx(x).otcDocPlot && !lostAbilities(x)).length; if (n && orig && typeof orig.generic === 'number') R.plot = { ...orig, generic: Math.max(0, orig.generic - 2 * n) }; try { return fn(); } finally { R.plot = orig; } };
    const cpp = canPayPlot; canPayPlot = function (P, o) { return withPlot(P, o, () => cpp.apply(this, arguments)); };
    const pc = plotCard; plotCard = function (P, o) { return withPlot(P, o, () => pc.apply(this, arguments)); };
    // Nashi: life instead of mana, and only one of the exiled cards
    const pf = payFor;
    payFor = function (P, o) {
        const r = pf.apply(this, arguments);
        if (r && o.otcNashi && o.otcNashiOn && P.exile.includes(o)) {
            const n = o.card.cmc || 0; otcNoLife(P, n); log(`${P.name} ${you(P) ? 'pay' : 'pays'} ${n} life instead of the mana cost.`);
            P.exile.filter(x => x !== o && x.otcNashi === o.otcNashi).forEach(x => { x.playUntil = 0; x.otcNashiOn = false; });
        }
        return r;
    };
    const ccn = canCastNow;
    canCastNow = function (P, o) {
        if (o && o.otcNashi && o.otcNashiOn && P.exile.includes(o) && !otcIsLand(o) && P.life < (o.card.cmc || 0)) return false;
        return ccn.apply(this, arguments);
    };
    const pl = playLand;
    playLand = async function (P, o) {
        const r = await pl.apply(this, arguments);
        if (o && o.otcNashi && o.otcNashiOn) P.exile.filter(x => x !== o && x.otcNashi === o.otcNashi).forEach(x => { x.playUntil = 0; x.otcNashiOn = false; });
        return r;
    };
    // Predators' Hour: menace
    const sbf = staticBuffs;
    staticBuffs = function (o) { const b = sbf.apply(this, arguments); if (G && o && o.otcPred === G.turn && isCreature(o)) b.kw.push('menace'); return b; };
    // Hostage Taker: the exiled card returns when it leaves the battlefield
    const lb = leaveBattlefield;
    leaveBattlefield = function (o, zone) {
        const wasOn = !!(G && onBf(o.uid)); const r = lb.apply(this, arguments);
        if (wasOn && G) G.players.forEach(X => X.exile.filter(x => x.otcHostage === o.uid).forEach(x => {
            const real = G.players[x.realOwner ?? x.owner]; delete x.otcHostage; if (!real || real.out) return;
            pull(X.exile, x); x.owner = real.i; delete x.realOwner; x.playUntil = 0; x.anyMana = false; log(`${x.card.name} returns to the battlefield.`); putOntoBattlefield(real, x, false);
        }));
        return r;
    };
    const f = fire;
    fire = function (ev, ctx = {}) {
        if (G && ev === 'hitPlayer' && ctx.src && ctx.src.otcPred === G.turn && G.players[ctx.src.owner]) (G.trigQ = G.trigQ || []).push({ P: G.players[ctx.src.owner], o: ctx.src, effects: [cmd('otc_predHit')], raw: { hit: ctx.hit } });
        return f.apply(this, arguments);
    };
    // The Mimeoplasm
    const eac = enterAsCopy;
    enterAsCopy = async function (P, o, cl) {
        if (!cl || !cl.otcMimeo) return eac.apply(this, arguments);
        const pool = G.players.flatMap(X => X.gy).filter(c => /\bCreature\b/.test(c.card.type));
        if (pool.length < 2) return;
        let a, b;
        if (otcHuman(P)) {
            if (!(await askYes(P, `${o.card.name}: exile two creature cards from graveyards?`, { card: o.card, yes: 'Choose two', no: 'No' }))) return;
            a = await pickCard(P, pool, `${o.card.name}: exile a creature card (1 of 2)`, { required: true }); if (!a) return;
            b = await pickCard(P, pool.filter(x => x !== a), `${o.card.name}: exile another creature card (2 of 2)`, { required: true }); if (!b) return;
            const w = await pickWord(P, `${o.card.name}: enter as a copy of which card? (the other gives +1/+1 counters equal to its power)`, [a.card.name, b.card.name]);
            if (w !== a.card.name) [a, b] = [b, a];
        } else {
            const s = pool.slice().sort((x, y) => permValue(y) - permValue(x)); a = s[0]; b = s.slice(1).sort((x, y) => basePT(y, 'p') - basePT(x, 'p'))[0];
        }
        const n = Math.max(0, basePT(b, 'p'));
        [a, b].forEach(c => { const X = G.players.find(Y => Y.gy.includes(c)); if (X) { pull(X.gy, c); X.exile.push(c); } });
        o.copyOf = o.card; o.card = { ...a.card, id: `${a.card.id}-copy${uidSeq}` };
        if (n) addEtbCounters(o, n);
        log(`${o.copyOf.name} exiles ${a.card.name} and ${b.card.name} and enters as a copy of ${a.card.name} with ${n} additional +1/+1 counter${n === 1 ? '' : 's'}.`);
    };
}
// an activation cost: put a card an opponent owns from exile into that player's graveyard (Void Attendant)
function otcVoidPool(P) { return G.players.flatMap(X => X.exile).filter(c => (c.realOwner ?? c.owner) !== P.i); }
async function otcVoidCost(P, o) {
    const pool = otcVoidPool(P); if (!pool.length) return;
    const c = await otcPick(P, pool.slice().sort((a, b) => (a.card.cmc || 0) - (b.card.cmc || 0)), `${o.card.name}: put a card an opponent owns from exile into that player's graveyard`, { required: true }) || pool[0];
    const X = G.players.find(Y => Y.exile.includes(c)); if (X) pull(X.exile, c);
    const O = G.players[c.realOwner ?? c.owner]; if (c.realOwner !== undefined) { c.owner = c.realOwner; delete c.realOwner; } O.gy.push(c);
    log(`${c.card.name} is put from exile into ${O.name === 'You' ? 'your' : O.name + "'s"} graveyard.`);
}

Object.assign(CMD, {
    async otc_skydiver(P, e, t, src) {
        if (!src.kicked) return;
        const X = src.kickN || 0, sel = slPre('otc_skydiver');
        const tg = sel && sel.v ? onBf(sel.v) : null;
        if (!tg || (tg.card.cmc || 0) > X || !/\bArtifact\b/.test(tg.card.type)) return;
        if (tg.owner !== P.i) giveControl(tg, P);
        if (Rx(tg).isEquipment && onBf(src.uid)) { tg.attachedTo = src.uid; log(`${tg.card.name} is attached to ${src.card.name}.`); }
    },
    async otc_primordial(P, e, t, src) {
        const sel = slPre('otc_primordial'); const uids = sel && sel.v ? sel.v : [];
        for (const u of uids) { const c = G.players.flatMap(X => gsT(X.gy)).find(x => x.uid === u); if (c) await otcCastFree(P, c, { exile: true }); }
    },
    async otc_stolenGoods(P, e, t, src) {
        const F = otcFoeOf(P, 'otc_stolenGoods'); if (!F) return;
        const gone = []; let hit = null;
        while (F.library.length) { const c = F.library.pop(); F.exile.push(c); gone.push(c); if (!otcIsLand(c)) { hit = c; break; } }
        log(`${F.name} exile${you(F) ? '' : 's'} ${gone.map(c => c.card.name).join(', ') || 'nothing'}.`);
        if (!hit) return;
        otcGrant(P, hit, { until: G.turn, free: true, any: false });
        if (!otcHuman(P) || await askYes(P, `${src.card.name}: cast ${hit.card.name} without paying its mana cost now?`, { card: hit.card, yes: 'Cast it', no: 'Later this turn' })) await otcCastFree(P, hit);
    },
    async otc_heist(P, e, t, src) {
        const sel = slPre('otc_heist'); const c = sel && sel.v ? G.players.flatMap(X => gsT(X.gy)).find(x => x.uid === sel.v) : null;
        if (c) await otcCastFree(P, c, { exile: true });
    },
    otc_spelljack(P, e, t, src) {
        const it = t && t.item; if (!it || G.stack.indexOf(it) < 0 || it.kind !== 'spell') return;
        G.stack.splice(G.stack.indexOf(it), 1); const x = it.o;
        moveSpellCard(x, 'exile'); G.players.forEach(X => pull(X.exile, x));
        x.realOwner = x.realOwner ?? x.owner; x.owner = P.i; x.playUntil = 0; x.otcJack = src.uid; P.exile.push(x);
        log(`${src.card.name} exiles ${x.card.name}.`);
    },
    async otc_spelljackCast(P, e, t, src) {
        const c = P.exile.find(x => x.otcJack === src.uid); if (!c) return;
        await otcMayCast(P, c, src.card.name);
    },
    otc_predators(P, e, t, src) { P.bf.filter(isCreature).forEach(x => { x.otcPred = G.turn; }); log(`${src.card.name}: creatures you control gain menace and the combat damage ability until end of turn.`); },
    otc_predHit(P, e, t, src) {
        const H = (G.ctxRaw && G.ctxRaw.hit || [])[0]; if (!H || H.out || H.i === P.i) return;
        const c = H.library.pop(); if (c) otcStealExile(P, H, c);
    },
    otc_brainstealer(P, e, t, src) { foes(P).forEach(F => { const c = F.library.pop(); if (c) otcStealExile(P, F, c); }); },
    otc_oppOwnedLose(P, e, t, src) { const o = G.ctxRaw && G.ctxRaw.o; if (!o || o.realOwner === undefined) return; const H = G.players[o.realOwner]; if (H && !H.out) otcNoLife(H, o.card.cmc || 0); },
    otc_rhetoric(P, e, t, src) {
        const a = ((G.ctxRaw && G.ctxRaw.list) || []).find(x => x.owner !== P.i && attackAimedAt(x, P.i)); if (!a) return;
        const H = G.players[a.owner]; const c = H.library.pop(); if (c) otcStealExile(P, H, c);
    },
    otc_amalgamManifest(P, e, t, src) { const H = G.players[G.active]; if (H && H.i !== P.i) otcManifest(P, H); },
    otc_foreignDrain(P, e, t, src) { const o = G.ctxRaw && G.ctxRaw.o; if (!o) return; const H = G.players[o.realOwner]; if (H && !H.out) { otcNoLife(H, 2); gainLifeFor(P, 2); } },
    otc_orochi(P, e, t, src) { const H = otcHitPlayer(src); makeArtifactToken(P, 'treasure'); if (H) otcManifest(P, H); },
    otc_gonti(P, e, t, src) { const H = otcHitPlayer(src); if (!H) return; const c = H.library.pop(); if (!c) return; log(`${P.name} look${you(P) ? '' : 's'} at ${otcHuman(P) ? c.card.name : 'the top card'} of ${H.name === 'You' ? 'your' : H.name + "'s"} library and exile${you(P) ? '' : 's'} it face down.`); otcStealExile(P, H, c); },
    otc_conscription(P, e, t, src) {
        const cs = allPerms().filter(isCreature); const cards = cs.filter(x => !x.token);
        cs.forEach(c => leaveBattlefield(c, 'exile'));
        cards.forEach(c => { const X = G.players.find(Y => Y.exile.includes(c)); if (!X) return; pull(X.exile, c); c.realOwner = c.realOwner ?? c.owner; c.owner = P.i; if (c.realOwner === P.i) delete c.realOwner; c.playUntil = 1e9; c.anyMana = true; P.exile.push(c); });
        log(`${P.name} exile${you(P) ? '' : 's'} ${cs.length} creature${cs.length === 1 ? '' : 's'}; ${you(P) ? 'you' : 'they'} may play those cards.`);
        src.exileAfter = true;
    },
    otc_nashi(P, e, t, src) {
        const grp = `${G.turn}:${src.uid}:${uidSeq}`;
        G.players.forEach(X => { if (X.out) return; const c = X.library.pop(); if (!c) return; otcGrant(P, c, { until: G.turn, any: false }); c.otcNashi = grp; c.otcNashiOn = true; log(`${c.card.name} is exiled from ${X.name === 'You' ? 'your' : X.name + "'s"} library.`); });
    },
    async otc_balefulDraw(P, e, t, src) {
        if (!src.altCast) return;
        const F = otcHuman(P) ? await chooseFoeTarget(P, `${src.card.name}: choose an opponent to draw a card`) : foes(P)[0];
        if (F) drawCards(F, 1);
    },
    async otc_trader(P, e, t, src) {
        const sel = slPre('otc_trader'); const c = sel && sel.v ? gsT(P.gy).find(x => x.uid === sel.v) : null; if (!c) return;
        otcGrant(P, c, { any: false }); log(`${P.name} exile${you(P) ? '' : 's'} ${c.card.name}; ${you(P) ? 'you' : 'they'} may play it for as long as it remains exiled.`);
    },
    async otc_oniCast(P, e, t, src) {
        const H = (G.ctxRaw && G.ctxRaw.hit || [])[0]; if (!H || H.out) return;
        const pool = H.hand.filter(c => Rx(c).kind !== 'land' && Rx(c).support !== 'none'); if (!pool.length) return;
        if (otcHuman(P)) log(`${P.name} look${you(P) ? '' : 's'} at ${H.name}'s hand: ${H.hand.map(c => c.card.name).join(', ')}.`);
        const c = await otcPick(P, pool, `${src.card.name}: cast a spell from among ${H.name}'s hand without paying its mana cost`, { optional: true }); if (c) await otcCastFree(P, c);
    },
    async otc_hostage(P, e, t, src) {
        const sel = slPre('otc_hostage'); const x = sel && sel.v ? onBf(sel.v) : null;
        if (!x || !onBf(src.uid)) return;
        leaveBattlefield(x, 'exile'); const X = G.players.find(Y => Y.exile.includes(x)); if (!X || x.token) return;
        pull(X.exile, x); x.realOwner = x.realOwner ?? x.owner; x.owner = P.i; if (x.realOwner === P.i) delete x.realOwner; x.playUntil = 1e9; x.anyMana = true; x.otcHostage = src.uid; P.exile.push(x);
        log(`${src.card.name} exiles ${x.card.name} until it leaves the battlefield.`);
    },
    async otc_shinobi(P, e, t, src) {
        const H = (G.ctxRaw && G.ctxRaw.hit || [])[0]; if (!H || H.out) return;
        const got = []; for (let k = 0; k < 2 && H.library.length; k++) { const c = H.library.pop(); H.exile.push(c); got.push(c); }
        log(`${H.name} exile${you(H) ? '' : 's'} ${got.map(c => c.card.name).join(', ') || 'nothing'}.`);
        got.forEach(c => otcGrant(P, c, { until: G.turn, free: true, any: false }));
        for (const c of got) if (Rx(c).kind !== 'land' && P.exile.includes(c) && (!otcHuman(P) || await askYes(P, `${src.card.name}: cast ${c.card.name} without paying its mana cost now?`, { card: c.card, yes: 'Cast it', no: 'Later this turn' }))) await otcCastFree(P, c);
    },
    async otc_siphon(P, e, t, src) {
        const F = otcFoeOf(P, 'otc_siphon'); if (!F) return;
        const two = otcLibTop(F, 2); if (!two.length) return;
        if (otcHuman(P)) log(`${P.name} look${you(P) ? '' : 's'} at ${two.map(c => c.card.name).join(' and ')}.`);
        const keep = two.length === 1 ? two[0] : await otcPick(P, two, `${src.card.name}: exile one face down (the other goes on the bottom)`, { required: true }) || two[0];
        pull(F.library, keep); two.filter(c => c !== keep).forEach(c => { pull(F.library, c); F.library.unshift(c); });
        otcGrant(P, keep); log(`${P.name} exile${you(P) ? '' : 's'} a card face down and may play it.`);
    },
    async otc_extract(P, e, t, src) {
        const F = otcFoeOf(P, 'otc_extract'); if (!F) return;
        const X = Math.min(Math.max(0, e.n || src.xVal || 0), F.hand.length), chosen = [];
        for (let k = 0; k < X; k++) { const c = await otcPick(F, F.hand.filter(x => !chosen.includes(x)), `${src.card.name}: choose a card from your hand (${k + 1} of ${X})`, { required: true }) || F.hand.find(x => !chosen.includes(x)); if (c) chosen.push(c); }
        if (otcHuman(P)) log(`${P.name} look${you(P) ? '' : 's'} at ${chosen.map(c => c.card.name).join(', ') || 'nothing'}.`);
        const pool = chosen.filter(c => Rx(c).kind !== 'land' && Rx(c).support !== 'none'); if (!pool.length) return;
        const c = await otcPick(P, pool, `${src.card.name}: cast a spell from among them without paying its mana cost`, { optional: true }); if (c) await otcCastFree(P, c);
    },
    async otc_plasm(P, e, t, src) {
        const it = t && t.item; if (!it || G.stack.indexOf(it) < 0) return;
        const x = it.o; const xs = ((x.card.cost || '').match(/\{X\}/g) || []).length; const mv = (x.card.cmc || 0) + xs * (it.x || 0);
        await applyEffect(P, { t: 'counter', target: 'spell', filter: 'any' }, t, src);
        if (mv > 0) { P.otcPlasm = (P.otcPlasm || []).concat([{ mv, after: G.turn }]); log(`At the beginning of ${you(P) ? 'your' : P.name + "'s"} next first main phase, ${you(P) ? 'you' : 'they'} will add ${mv} mana.`); }
    },
    async otc_bladegriff(P, e, t, src) {
        const sel = slPre('otc_bladegriff'); const x = sel && sel.v ? onBf(sel.v) : null; if (x) destroy(x, src.card.name);
    },
    async otc_chaosWand(P, e, t, src) {
        const F = otcFoeOf(P, 'otc_chaosWand'); if (!F) return;
        const gone = []; let hit = null;
        while (F.library.length) { const c = F.library.pop(); F.exile.push(c); gone.push(c); if (/\b(Instant|Sorcery)\b/.test(c.card.type)) { hit = c; break; } }
        log(`${F.name} exile${you(F) ? '' : 's'} ${gone.map(c => c.card.name).join(', ') || 'nothing'}.`);
        let cast = false;
        if (hit && (!otcHuman(P) || await askYes(P, `${src.card.name}: cast ${hit.card.name} without paying its mana cost?`, { card: hit.card, yes: 'Cast it', no: 'No' }))) cast = await otcCastFree(P, hit);
        const rest = gone.filter(c => !(cast && c === hit)).filter(c => F.exile.includes(c)); rest.forEach(c => pull(F.exile, c));
        shuffle(rest); rest.forEach(c => F.library.unshift(c));
    },
    async otc_bandana(P, e, t, src) {
        const H = (G.ctxRaw && G.ctxRaw.hit || [])[0]; if (!H || H.out) return;
        const c = H.library.pop(); if (c) { if (otcHuman(P)) log(`${P.name} look${you(P) ? '' : 's'} at ${c.card.name}.`); otcStealExile(P, H, c); }
    },
    otc_voidScion(P, e, t, src) { const tk = makeArtifactToken(P, 'scion'); if (!tk) otcMakeTok(P, otcTokCard('Eldrazi Scion', 'Creature — Eldrazi Scion', 1, 1, [], 'Sacrifice this creature: Add {C}.')); }
});
Object.assign(PRE_CMD, {
    async otc_skydiver(P, src) {
        if (!src.kicked) return false;
        const X = src.kickN || 0, pool = allPerms().filter(x => /\bArtifact\b/.test(x.card.type) && (x.card.cmc || 0) <= X && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i));
        if (!pool.length) return false;
        const c = await pickCard(P, pool, `${src.card.name}: gain control of target artifact with mana value ${X} or less`, { optional: true }); return c ? c.uid : false;
    },
    async otc_primordial(P, src) {
        const out = [];
        for (const F of foes(P)) { const pool = gsT(F.gy).filter(c => /\b(Instant|Sorcery)\b/.test(c.card.type) && Rx(c).support !== 'none'); if (!pool.length) continue; const c = await pickCard(P, pool, `${src.card.name}: up to one instant or sorcery card in ${F.name}'s graveyard`, { optional: true }); if (c) out.push(c.uid); }
        return out;
    },
    otc_stolenGoods: otcFoePre('otc_stolenGoods'), otc_siphon: otcFoePre('otc_siphon'), otc_extract: otcFoePre('otc_extract'), otc_chaosWand: otcFoePre('otc_chaosWand'),
    async otc_heist(P, src) {
        const pool = foes(P).flatMap(F => gsT(F.gy)).filter(c => /\b(Instant|Sorcery)\b/.test(c.card.type) && Rx(c).support !== 'none');
        if (!pool.length) return false;
        const c = await pickCard(P, pool, `${src.card.name}: target instant or sorcery card in an opponent's graveyard`, { optional: true }); return c ? c.uid : false;
    },
    async otc_trader(P, src) {
        const pool = gsT(P.gy).filter(c => !/\b(Instant|Sorcery)\b/.test(c.card.type)); if (!pool.length) return false;
        const c = await pickCard(P, pool, `${src.card.name}: exile target permanent card from your graveyard`, { optional: true }); return c ? c.uid : false;
    },
    async otc_hostage(P, src) {
        const pool = allPerms().filter(x => x !== src && (isCreature(x) || /\bArtifact\b/.test(x.card.type)) && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i));
        if (!pool.length) return false;
        const c = await pickCard(P, pool, `${src.card.name}: exile another target creature or artifact`, { optional: false, required: true }); return c ? c.uid : false;
    },
    // Bladegriff Prototype: the damaged player chooses the target among permanents of the controller's opponents
    async otc_bladegriff(P, src) {
        const H = (G.ctxRaw && G.ctxRaw.hit || [])[0];
        const pool = foes(P).flatMap(F => F.bf).filter(x => !otcIsLand(x) && !has(x, 'shroud') && !(has(x, 'hexproof')));
        if (!pool.length || !H) return false;
        const pick = otcHuman(H) ? await pickCard(H, pool, `${src.card.name}: choose a nonland permanent an opponent of ${P.name} controls (it will be destroyed)`, { required: true }) : pool.slice().sort((a, b) => permValue(a) - permValue(b))[0];
        return pick ? pick.uid : false;
    }
});
Object.assign(AI_PRE, {
    otc_skydiver(P, src) { const X = src.kickN || 0; const pool = allPerms().filter(x => /\bArtifact\b/.test(x.card.type) && (x.card.cmc || 0) <= X && x.owner !== P.i && !has(x, 'shroud') && !has(x, 'hexproof')); const c = pool.sort((a, b) => permValue(b) - permValue(a))[0]; return c ? c.uid : false; },
    otc_primordial(P) { const out = []; foes(P).forEach(F => { const c = gsT(F.gy).filter(x => /\b(Instant|Sorcery)\b/.test(x.card.type) && Rx(x).support !== 'none').sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0]; if (c) out.push(c.uid); }); return out; },
    otc_stolenGoods: otcFoeAI, otc_siphon: otcFoeAI, otc_extract: P => (foes(P).slice().sort((a, b) => b.hand.length - a.hand.length)[0] || {}).i, otc_chaosWand: otcFoeAI,
    otc_heist(P) { const c = foes(P).flatMap(F => gsT(F.gy)).filter(x => /\b(Instant|Sorcery)\b/.test(x.card.type) && Rx(x).support !== 'none').sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0]; return c ? c.uid : false; },
    otc_trader(P) { const c = gsT(P.gy).filter(x => !/\b(Instant|Sorcery)\b/.test(x.card.type)).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0]; return c ? c.uid : false; },
    otc_hostage(P, src) { const c = allPerms().filter(x => x !== src && x.owner !== P.i && (isCreature(x) || /\bArtifact\b/.test(x.card.type)) && !has(x, 'shroud') && !has(x, 'hexproof')).sort((a, b) => permValue(b) - permValue(a))[0]; return c ? c.uid : false; },
    otc_bladegriff(P, src) { const H = (G.ctxRaw && G.ctxRaw.hit || [])[0]; const pool = foes(P).flatMap(F => F.bf).filter(x => !otcIsLand(x) && !has(x, 'shroud') && !has(x, 'hexproof')); if (!pool.length || !H) return false; const pick = otcHuman(H) ? null : pool.sort((a, b) => permValue(a) - permValue(b))[0]; return pick ? pick.uid : (async () => { const p = await pickCard(H, pool, `${src.card.name}: choose a nonland permanent (it will be destroyed)`, { required: true }); return p ? p.uid : false; })(); }
});
Object.assign(CMD_SCORE, { otc_stolenGoods: () => 6, otc_heist: () => 4, otc_predators: () => 4, otc_conscription: () => 5, otc_balefulDraw: () => 0, otc_siphon: () => 5, otc_extract: () => 3, otc_plasm: () => 6 });

// Plasm Capture / Nashi cleanup: mana at the beginning of your next first main phase
{
    const f2 = fire;
    fire = function (ev, ctx = {}) {
        const r = f2.apply(this, arguments);
        if (G && ev === 'main1' && G.players[G.active]) {
            const P = G.players[G.active];
            if (P.otcPlasm && P.otcPlasm.length) {
                const due = P.otcPlasm.filter(x => x.after < G.turn || x.after === G.turn && false); P.otcPlasm = P.otcPlasm.filter(x => !due.includes(x));
                for (const d of due) (G.trigQ = G.trigQ || []).push({ P, o: P.bf[0] || { uid: -1, card: { name: 'Plasm Capture' }, owner: P.i }, effects: [cmd('otc_plasmMana', { n: d.mv })] });
            }
        }
        return r;
    };
}
CMD.otc_plasmMana = async function (P, e) {
    const n = e.n || 0; const cols = [];
    for (let k = 0; k < n; k++) cols.push(otcHuman(P) ? await pickWord(P, `Plasm Capture: add a mana (${k + 1} of ${n})`, ['W', 'U', 'B', 'R', 'G']) : bestPoolColor(P));
    P.pool = (P.pool || []).concat(cols); log(`${P.name} add${you(P) ? '' : 's'} ${cols.map(c => `{${c}}`).join('')}.`);
};

// ===================== Most Wanted =====================
const OTC_OUTLAW = ['Assassin', 'Mercenary', 'Pirate', 'Rogue', 'Warlock'];
const otcIsOutlaw = o => !!o && !!o.card && OTC_OUTLAW.some(t => hasType(o, t));
const otcIsOutlawCard = c => !!c && !!c.card && OTC_OUTLAW.some(t => new RegExp(`\\b${t}\\b`).test(c.card.type) || Rx(c).kw.has('changeling'));
const otcIsIS = c => /\b(Instant|Sorcery)\b/.test(c.card.type);
TRIG_FN.otc_myCombat = (o, ctx) => G.active === o.owner;
TRIG_FN.otc_oppCreatureDies = (o, ctx) => !!ctx.o && ctx.o.owner !== o.owner && !ctx.o.token;
TRIG_FN.otc_firstOutlaw = (o, ctx) => { const P = G.players[o.owner]; if (!ctx.o || ctx.P.i !== o.owner || !otcIsOutlaw(ctx.o)) return false; if (P.otcOutlawT === G.turn) return false; P.otcOutlawT = G.turn; return true; };
TRIG_FN.otc_bountyDies = (o, ctx) => !!ctx.o && ((ctx.o.ctr && ctx.o.ctr.bounty) || 0) > 0;
TRIG_FN.otc_myCrimeOnce = (o, ctx) => { if (!ctx.P || ctx.P.i !== o.owner || o.otcCrimeT === G.turn) return false; o.otcCrimeT = G.turn; return true; };
TRIG_FN.otc_secondSpell = (o, ctx) => !!ctx.P && ctx.P.i === o.owner && (G.castBy || [])[ctx.P.i] === 2;
TRIG_FN.otc_firstIS = (o, ctx) => !!ctx.P && ctx.P.i === o.owner && !!ctx.o && otcIsIS(ctx.o) && ctx.P.otcIS && ctx.P.otcIS.turn === G.turn && ctx.P.otcIS.n === 1;
permsBy; // (defined by the engine)
{
    const pm = permMatches;
    permMatches = function (o, f, P) {
        if (f === 'otc:nonOutlaw') return isCreature(o) && !otcIsOutlaw(o);
        return pm.apply(this, arguments);
    };
    const sbf = staticBuffs;
    staticBuffs = function (o) {
        const b = sbf.apply(this, arguments);
        if (G && o && o.card && isCreature(o) && G.players[o.owner]) {
            const vh = permsBy('otcVihaan', x => !!Rx(x).otcVihaan), mr = permsBy('otcMari', x => !!Rx(x).otcMari);
            if (vh.length && otcIsOutlaw(o) && vh.some(x => x !== o && x.owner === o.owner && !lostAbilities(x))) { b.kw.push('vigilance'); b.kw.push('haste'); }
            if (mr.length && mr.some(x => x.owner === o.owner && !lostAbilities(x)) && ['Assassin', 'Mercenary', 'Rogue'].some(t => hasType(o, t))) b.kw.push('deathtouch');
        }
        return b;
    };
    const pf = protFrom;
    protFrom = function (o, src) { if (o && src && src.card && Rx(o).otcProMv3 && !lostAbilities(o) && (src.card.cmc || 0) >= 3) return true; return pf.apply(this, arguments); };
    // Discreet Retreat: the enchanted land has "{T}: Add two mana of any one color" (outlaw spells and abilities of outlaw sources only)
    let retreatAct = null, sunAct = null;
    const ac = actsOf;
    actsOf = function (o) {
        const out = ac.apply(this, arguments);
        if (!G || !o || !o.card) return out;
        const hasRet = permsBy('otcRetreat', x => !!Rx(x).otcRetreat).length, hasEnc = permsBy('otcEncore', x => !!Rx(x).otcEncore).length;
        if (!hasRet && !hasEnc && o.otcSunrise !== G.turn) return out;
        try {
            if (G && o && o.card && hasRet && otcIsLand(o) && onBf(o.uid) && attachmentsOf(o.uid).some(a => Rx(a).otcRetreat && !lostAbilities(a))) {
                if (!retreatAct) { retreatAct = rulesFor({ name: 'Retreat', type: 'Land', cost: '', text: '{T}: Add two mana of any one color.', id: 'otc-retreat-act', cmc: 0 }).acts[0]; retreatAct = { ...retreatAct, effects: [{ t: 'addMana', any: 2, onlyType: 'Assassin|Mercenary|Pirate|Rogue|Warlock' }] }; }
                return [...out, retreatAct];
            }
            if (G && o.otcSunrise === G.turn && onBf(o.uid) && isCreature(o)) { sunAct = sunAct || (() => { const x = parseActivated('{T}: Draw a card.', Rx(o)); x.effects = [cmd('otc_sunDmg', { target: 'creature', good: false })]; x.text = '{T}: This creature deals damage equal to its power to target creature.'; return x; })(); return [...out, sunAct]; }
            // Graywater's Fixer: outlaw creature cards in your graveyard have encore {X}
            const P = hasEnc && G.players.find(X => X.gy.includes(o));
            if (P && otcIsOutlawCard(o) && /\bCreature\b/.test(o.card.type) && P.bf.some(x => Rx(x).otcEncore && !lostAbilities(x))) {
                o.otcEncoreAct = o.otcEncoreAct || rulesFor({ name: 'Encore', type: 'Creature', cost: '', text: `{${o.card.cmc || 0}}, Exile this card from your graveyard: Draw a card. Activate only as a sorcery.`, id: 'otc-encore-act', cmc: 0 }).gyActs[0]; // a "from your graveyard" cost is read into gyActs, not acts
                const a = { ...o.otcEncoreAct, effects: [cmd('otc_encore')], gy: true, text: `Encore {${o.card.cmc || 0}}` };
                return [...out, a];
            }
        } catch (e) { /* never let a watcher stop the game */ }
        return out;
    };
    // Glittering Stockpile: a stash counter each time it taps for mana; Bounty counters etc. are plain named counters
    const ts = tapSource;
    tapSource = function (P, s) { const r = ts.apply(this, arguments); try { if (s && s.card && !s.pool && Rx(s).mana && Rx(s).mana.otcStash && onBf(s.uid)) addNamedCounter(s, 'stash', 1); } catch (e) { } return r; };
    const act0 = activate;
    activate = async function (P, src, a) { if (a && a.otcStash && src && src.ctr) src.otcCtrSnap = src.ctr.stash || 0; try { return await act0.apply(this, arguments); } finally { if (src) delete src.otcCtrSnap; } };
    // Seize the Spotlight / Mass Mutiny cleanup is the engine's own stolenTurn
    const fi = fire;
    fire = function (ev, ctx = {}) {
        if (G && ev === 'hitPlayer' && ctx.src && G.players[ctx.src.owner]) {
            const P = G.players[ctx.src.owner];
            if (['Assassin', 'Mercenary', 'Rogue'].some(t => hasType(ctx.src, t)) && P.bf.some(x => Rx(x).otcMari && !lostAbilities(x))) (G.trigQ = G.trigQ || []).push({ P, o: P.bf.find(x => Rx(x).otcMari && !lostAbilities(x)), effects: [cmd('otc_mariHit')], raw: { hit: ctx.hit } });
        }
        if (G && ev === 'cast' && ctx.o && ctx.P && otcIsIS(ctx.o)) { const P = ctx.P; P.otcIS = P.otcIS && P.otcIS.turn === G.turn ? { turn: G.turn, n: P.otcIS.n + 1 } : { turn: G.turn, n: 1 }; }
        return fi.apply(this, arguments);
    };
    // costs: Undaunted, Eris, Octavia, Kaza's next spell
    const co2 = costOf;
    costOf = function (P, o) {
        const c = co2.apply(this, arguments);
        if (!G || !c || !o || !o.card || o._free || typeof c.generic !== 'number' || c.generic <= 0) return c;
        const R = Rx(o); let cut = 0;
        if (R.otcUndaunted) cut += foes(P).length;
        if (R.otcEris) cut += 2 * new Set(P.gy.filter(otcIsIS).map(x => x.card.cmc || 0)).size;
        if (R.otcOctavia && P.gy.filter(otcIsIS).length >= 8) cut += 8;
        if (otcIsIS(o) && (o.otcKazaN || (P.otcKaza && P.otcKaza.turn === G.turn))) cut += o.otcKazaN || P.otcKaza.n;
        return cut ? { ...c, generic: Math.max(0, c.generic - cut) } : c;
    };
    // casting: remember how it was cast, and hand out the granted storm / cascade / Kaza discount
    const cs2 = castSpell;
    castSpell = async function (P, o) {
        if (o) {
            o.otcWasCast = G.turn; o.otcStormGrant = false; o.otcCascadeGrant = false; o.otcKazaN = 0;
            if (otcIsIS(o)) {
                if (P.otcKaza && P.otcKaza.turn === G.turn) { o.otcKazaN = P.otcKaza.n; P.otcKaza = null; }
                if (P.otcStorm === G.turn) { o.otcStormGrant = true; P.otcStorm = 0; }
                const k = Rx(o).kind;
                if (k === 'instant' && P.otcCascI === G.turn) { o.otcCascadeGrant = true; P.otcCascI = 0; }
                if (k === 'sorcery' && P.otcCascS === G.turn) { o.otcCascadeGrant = true; P.otcCascS = 0; }
            }
        }
        return cs2.apply(this, arguments);
    };
    // Forger's Foundry: exile the spell as it resolves
    const rt = resolveTop;
    resolveTop = async function () {
        const it = G.stack[G.stack.length - 1];
        if (it && it.kind === 'spell' && it.o && it.o.otcFoundry) it.o.otcFoundryResolving = true;
        try { return await rt.apply(this, arguments); } finally { if (it && it.o) it.o.otcFoundryResolving = false; }
    };
    const msc = moveSpellCard;
    moveSpellCard = function (o, zone) {
        if (zone === 'gy' && o && o.otcFoundryResolving && o.otcFoundry) {
            const by = onBf(o.otcFoundry); const P = G.players[o.owner]; const uid = o.otcFoundry; o.otcFoundry = 0; o.otcFoundryResolving = false;
            if (by && P && (!otcHuman(P) || true)) {
                const r = msc.apply(this, [o, 'exile']); const X = G.players.find(Y => Y.exile.includes(o));
                o.otcFoundryBy = uid; o.playUntil = 0; log(`${o.card.name} is exiled with ${by.card.name}.`); return r;
            }
        }
        return msc.apply(this, arguments);
    };
}
MANA_RIDERS.otcFoundry = function (P, o, srcPerm) { if (o && o.card && otcIsIS(o) && (o.card.cmc || 0) <= 3 && srcPerm && srcPerm.uid) { if (!otcHuman(P) || true) o.otcFoundry = srcPerm.uid; } };

Object.assign(CMD, {
    async otc_vihaanTreasures(P, e, t, src) {
        const tr = P.bf.filter(x => /\bTreasure\b/.test(x.card.type) && !isCreature(x)); if (!tr.length) return;
        if (otcHuman(P) && !(await askYes(P, `${src.card.name}: have Treasures you control become 3/3 Construct Assassin creatures?`, { card: src.card, yes: 'Yes', no: 'No' }))) return;
        tr.forEach(x => { ttAnimate(x, 3, 3, ['Construct', 'Assassin'], [], undefined); x.tapped = x.tapped; });
        log(`${src.card.name}: Treasures become 3/3 Construct Assassin creatures until end of turn.`);
    },
    async otc_curtains(P, e, t, src) {
        const sel = slPre('otc_curtains'); const ids = sel && sel.v ? sel.v : [];
        ids.map(u => onBf(u)).filter(Boolean).forEach(x => { if (!has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i) && !protFrom(x, src)) destroy(x, src.card.name); });
    },
    async otc_teller(P, e, t, src) {
        const sel = slPre('otc_teller'); const c = sel && sel.v ? G.players.flatMap(X => gsT(X.gy)).find(x => x.uid === sel.v) : null; if (!c) return;
        const X = G.players.find(Y => gsT(Y.gy).includes(c)); pull(X.gy, c); X.exile.push(c); log(`${c.card.name} is exiled from a graveyard.`);
        if (/\bCreature\b/.test(c.card.type)) otcMakeTok(P, otcTokCard('Rogue', 'Creature — Rogue', 2, 2, ['B'], ''));
        else if (otcIsLand(c)) makeArtifactToken(P, 'treasure'); else gainLifeFor(P, 3);
    },
    otc_mariExile(P, e, t, src) {
        const d = G.ctxRaw && G.ctxRaw.o; if (!d || d.token) return;
        const X = G.players.find(Y => Y.gy.includes(d)); if (!X) return;
        pull(X.gy, d); X.exile.push(d); d.ctr = d.ctr || {}; d.ctr.hit = 1; d.otcHitBy = src.uid; log(`${d.card.name} is exiled with a hit counter.`);
    },
    async otc_mariHit(P, e, t, src) {
        const H = (G.ctxRaw && G.ctxRaw.hit || [])[0]; if (!H) return;
        const pool = G.players.flatMap(X => X.exile).filter(c => ((c.realOwner ?? c.owner) === H.i) && c.ctr && c.ctr.hit > 0); if (!pool.length) return;
        if (otcHuman(P) && !(await askYes(P, `${src.card.name}: remove a hit counter from a card ${H.name === 'You' ? 'you' : H.name} own${H.name === 'You' ? '' : 's'} in exile to draw a card and create two Treasures?`, { card: src.card, yes: 'Yes', no: 'No' }))) return;
        pool[0].ctr.hit--; drawCards(P, 1); makeArtifactToken(P, 'treasure'); makeArtifactToken(P, 'treasure');
    },
    otc_loseOne(P) { otcNoLife(P, 1); },
    async otc_backInTown(P, e, t, src) {
        const sel = slPre('otc_backInTown'); const ids = sel && sel.v ? sel.v : [];
        ids.map(u => gsT(P.gy).find(c => c.uid === u)).filter(Boolean).forEach(c => { log(`${c.card.name} returns to the battlefield.`); putOntoBattlefield(P, c, false); });
    },
    async otc_rankle(P, e, t, src) {
        const sel = slPre('otc_rankle'); const m = sel && sel.v ? sel.v : [true, true, true];
        const order = G.players.filter(X => !X.out); order.sort((a, b) => ((a.i - P.i + G.players.length) % G.players.length) - ((b.i - P.i + G.players.length) % G.players.length));
        if (m[0]) for (const X of order) { if (!X.hand.length) continue; const c = X.hand.length === 1 ? X.hand[0] : (otcHuman(X) ? await pickCard(X, X.hand, `${src.card.name}: discard a card`, { required: true }) : X.hand.slice().sort((a, b) => aiKeepValue(X, a) - aiKeepValue(X, b))[0]); otcDiscard(X, c || X.hand[0]); }
        if (m[1]) for (const X of order) { otcNoLife(X, 1); drawCards(X, 1); }
        if (m[2]) for (const X of order) await ecSacrifice(X, X.bf.filter(isCreature), `${src.card.name}: sacrifice a creature`);
    },
    otc_ravager(P) { G.players.filter(X => !X.out).forEach(X => { const n = Math.ceil(Math.max(0, X.life) / 3); otcNoLife(X, n); }); },
    otc_daredevil(P, e, t, src) {
        const sel = slPre('otc_daredevil'); const c = sel && sel.v ? foes(P).flatMap(F => gsT(F.gy)).find(x => x.uid === sel.v) : null; if (!c) return;
        otcGrant(P, c, { until: G.turn }); c.exileAfter = true; log(`${P.name} exile${you(P) ? '' : 's'} ${c.card.name} and may cast it this turn.`);
    },
    async otc_spotlight(P, e, t, src) {
        let fortune = 0;
        for (const F of foes(P)) {
            const fame = otcHuman(F) ? await askYes(F, `${src.card.name}: choose fame (${P.name} gains control of a creature you control until end of turn) or fortune (${P.name} draws a card and makes a Treasure)`, { card: src.card, yes: 'Fame', no: 'Fortune' }) : F.bf.filter(isCreature).length === 0;
            if (fame) {
                const pool = F.bf.filter(x => isCreature(x) && !has(x, 'shroud') && !has(x, 'hexproof'));
                const x = pool.length ? await otcPick(P, pool, `${src.card.name}: gain control of a creature ${F.name} controls until end of turn`, { required: true }) || pool[0] : null;
                if (x) await applyEffect(P, { t: 'steal' }, { o: x }, src);
            } else fortune++;
        }
        for (let k = 0; k < fortune; k++) { drawCards(P, 1); makeArtifactToken(P, 'treasure'); }
    },
    async otc_mutiny(P, e, t, src) {
        const sel = slPre('otc_mutiny'); const ids = sel && sel.v ? sel.v : [];
        for (const u of ids) { const x = onBf(u); if (x && x.owner !== P.i && !has(x, 'shroud') && !(has(x, 'hexproof'))) await applyEffect(P, { t: 'steal' }, { o: x }, src); }
    },
    otc_sunrise(P, e, t, src) {
        P.bf.filter(x => isCreature(x) && otcIsOutlaw(x)).forEach(x => { x.tp += 1; x.otcSunrise = G.turn; });
        P.otcSunriseTurn = G.turn; log(`${src.card.name}: outlaw creatures get +1/+0 and "{T}: this creature deals damage equal to its power to target creature" until end of turn.`);
    },
    async otc_encore(P, e, t, src) {
        // src is the card (now exiled by the cost)
        foes(P).forEach(F => {
            const tk = tokenCopyOf(P, src.card); if (!tk) return;
            tk.tkw.push('haste'); tk.sick = false; tk.sacAtEnd = G.turn; tk.mustAttackTurn = G.turn; tk.otcEncoreTo = F.i;
        });
        log(`${src.card.name}: encore.`);
    },
    otc_bounty(P, e, t, src) { const x = t && t.o; if (x && onBf(x.uid)) { addNamedCounter(x, 'bounty', 1); log(`${x.card.name} gets a bounty counter.`); } },
    otc_bountyPay(P, e, t, src) { const d = G.ctxRaw && G.ctxRaw.o; if (!d) return; const C = G.players[d.owner]; foes(C).forEach(F => { drawCards(F, 1); gainLifeFor(F, 2); }); },
    async otc_marauder(P, e, t, src) {
        for (const x of P.bf.filter(y => y !== src && y.counters > 0)) {
            if (!onBf(src.uid)) break;
            const n = otcHuman(P) ? await askNumber(P, `${src.card.name}: move how many +1/+1 counters from ${x.card.name}?`, 0, x.counters, 0, { card: src.card }) : x.counters;
            if (n > 0) { x.counters -= n; putCounters(src, n, src); log(`${n} +1/+1 counter${n === 1 ? '' : 's'} move from ${x.card.name} to ${src.card.name}.`); }
        }
    },
    otc_sunDmg(P, e, t, src) { const x = t && t.o; if (x && onBf(x.uid) && onBf(src.uid)) damage(x, Math.max(0, pow(src)), src); },
    otc_sheriff(P, e, t, src) { const x = t && t.o; if (x && onBf(x.uid)) destroy(x, src.card.name); },
    otc_loot(P, e, t, src) { addNamedCounter(src, 'loot', 1); }
});
Object.assign(PRE_CMD, {
    async otc_curtains(P, src) {
        const pool = allPerms().filter(x => isCreature(x) && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i) && !protFrom(x, src));
        if (pool.length < 2) return false;
        const a = await pickCard(P, pool, `${src.card.name}: first target creature`, { required: true }); if (!a) return false;
        const b = await pickCard(P, pool.filter(x => x !== a), `${src.card.name}: second target creature`, { required: true }); return b ? [a.uid, b.uid] : false;
    },
    async otc_teller(P, src) {
        const pool = G.players.flatMap(X => gsT(X.gy)); if (!pool.length) return false;
        const c = await pickCard(P, pool, `${src.card.name}: exile target card from a graveyard`, { required: true }); return c ? c.uid : false;
    },
    async otc_backInTown(P, src) {
        const X = Math.max(0, src.xVal || 0), pool = gsT(P.gy).filter(c => /\bCreature\b/.test(c.card.type) && otcIsOutlawCard(c));
        const got = []; for (let k = 0; k < Math.min(X, pool.length); k++) { const c = await pickCard(P, pool.filter(x => !got.includes(x)), `${src.card.name}: target outlaw creature card (${k + 1} of ${X})`, { required: true }); if (!c) break; got.push(c); }
        return got.map(c => c.uid);
    },
    async otc_rankle(P, src) {
        const out = [];
        for (const t of ['Each player discards a card.', 'Each player loses 1 life and draws a card.', 'Each player sacrifices a creature of their choice.']) out.push(await askYes(P, `${src.card.name}: choose this mode?\n${t}`, { card: src.card, yes: 'Choose it', no: 'Skip' }));
        return out;
    },
    async otc_daredevil(P, src) {
        const pool = foes(P).flatMap(F => gsT(F.gy)).filter(c => otcIsIS(c)); if (!pool.length) return false;
        const c = await pickCard(P, pool, `${src.card.name}: exile target instant or sorcery card from an opponent's graveyard`, { required: true }); return c ? c.uid : false;
    },
    async otc_mutiny(P, src) {
        const out = [];
        for (const F of foes(P)) { const pool = F.bf.filter(x => isCreature(x) && !has(x, 'shroud') && !has(x, 'hexproof')); if (!pool.length) continue; const c = await pickCard(P, pool, `${src.card.name}: up to one target creature ${F.name} controls`, { optional: true }); if (c) out.push(c.uid); }
        return out;
    }
});
Object.assign(AI_PRE, {
    otc_curtains(P, src) { const pool = allPerms().filter(x => isCreature(x) && x.owner !== P.i && !has(x, 'shroud') && !has(x, 'hexproof') && !protFrom(x, src)).sort((a, b) => creatureValue(b) - creatureValue(a)); return pool.length >= 2 ? [pool[0].uid, pool[1].uid] : false; },
    otc_teller(P) { const opp = foes(P).flatMap(F => gsT(F.gy)); const c = opp.find(x => /\bCreature\b/.test(x.card.type)) || opp.find(otcIsLand) || opp[0] || G.players.flatMap(X => gsT(X.gy))[0]; return c ? c.uid : false; },
    otc_backInTown(P, src) { const X = Math.max(0, src.xVal || 0); return gsT(P.gy).filter(c => /\bCreature\b/.test(c.card.type) && otcIsOutlawCard(c)).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0)).slice(0, X).map(c => c.uid); },
    otc_rankle(P) { const myCre = P.bf.filter(isCreature).length, theirs = foes(P).reduce((n, F) => n + F.bf.filter(isCreature).length, 0); return [P.hand.length <= 2, P.life > 6, theirs > myCre * 2 && myCre <= 1 ? false : theirs >= 2 && P.bf.filter(isCreature).every(x => x.token || creatureValue(x) < 4)]; },
    otc_daredevil(P) { const c = foes(P).flatMap(F => gsT(F.gy)).filter(otcIsIS).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0]; return c ? c.uid : false; },
    otc_mutiny(P) { return foes(P).map(F => F.bf.filter(x => isCreature(x) && !has(x, 'shroud') && !has(x, 'hexproof')).sort((a, b) => creatureValue(b) - creatureValue(a))[0]).filter(Boolean).map(c => c.uid); }
});
Object.assign(CMD_SCORE, { otc_curtains: () => 6, otc_ravager: () => 4, otc_backInTown: () => 5, otc_spotlight: () => 5, otc_mutiny: () => 6, otc_sunrise: () => 3 });

// ===================== Quick Draw =====================
const otcMVn = (P, n) => P.gy.filter(c => otcIsIS(c) && (c.card.cmc || 0) <= n);
Object.assign(CMD, {
    otc_erisDragon(P, e, t, src) { otcMakeTok(P, otcTokCard('Dragon Elemental', 'Creature — Dragon Elemental', 4, 4, ['R'], 'Flying\nProwess')); },
    otc_lockAndLoad(P, e, t, src) { const n = P.otcIS && P.otcIS.turn === G.turn ? P.otcIS.n : 1; drawCards(P, 1 + Math.max(0, n - 1)); },
    async otc_foundryCast(P, e, t, src) {
        const pool = P.exile.filter(c => c.otcFoundryBy === src.uid);
        for (const c of pool) { if (!P.exile.includes(c)) continue; if (otcHuman(P) && !(await askYes(P, `${src.card.name}: cast ${c.card.name} without paying its mana cost?`, { card: c.card, yes: 'Cast it', no: 'Skip' }))) continue; c.otcFoundryBy = undefined; await otcCastFree(P, c); }
    },
    otc_spellslingerStorm(P, e, t, src) { if (src.otcWasCast === G.turn) { P.otcStorm = G.turn; log(`${P.name}: the next instant or sorcery spell ${you(P) ? 'you cast' : 'they cast'} this turn has storm.`); } },
    otc_pyretic(P, e, t, src) {
        const n = P.hand.length; const gone = P.hand.splice(0); gone.forEach(c => { P.gy.push(c); c.discardTurn = G.turn; }); if (n) log(`${P.name} ${you(P) ? 'discard' : 'discards'} ${n} card${n === 1 ? '' : 's'}.`);
        drawCards(P, 4); P.bf.filter(isCreature).forEach(x => { x.tp += n; }); if (n) log(`Creatures ${you(P) ? 'you control' : P.name + ' controls'} get +${n}/+0 until end of turn.`);
    },
    otc_stagecoach(P, e, t, src) { P.otcCascI = G.turn; P.otcCascS = G.turn; log(`${src.card.name}: the next instant spell and the next sorcery spell ${you(P) ? 'you cast' : 'they cast'} this turn each have cascade.`); },
    async otc_adversary(P, e, t, src) {
        const eligible = gsF(otcMVn(P, 3)).length;
        let maxN = 0; while (maxN < 20 && planPayment(P, parseCost('{2}{R}'.repeat(maxN + 1)))) maxN++;
        maxN = Math.min(maxN, otcHuman(P) ? maxN : eligible);
        if (maxN <= 0) return;
        const n = otcHuman(P) ? await askNumber(P, `${src.card.name}: pay {2}{R} how many times?`, 0, maxN, 0, { card: src.card }) : maxN;
        if (!n) return;
        const plan = planPayment(P, parseCost('{2}{R}'.repeat(n))); if (!plan) return; plan.forEach(s => tapSource(P, s)); if (typeof floatExcess === 'function') floatExcess(P, plan);
        log(`${P.name} ${you(P) ? 'pay' : 'pays'} {2}{R} ${n} time${n === 1 ? '' : 's'}.`);
        // the reflexive trigger: its targets are chosen as it goes on the stack
        const picks = []; const pool = () => gsF(otcMVn(P, 3)).filter(c => !picks.includes(c));
        for (let k = 0; k < n && pool().length; k++) { const c = otcHuman(P) ? await pickCard(P, pool(), `${src.card.name}: target instant or sorcery card with mana value 3 or less (${k + 1} of up to ${n})`, { optional: true }) : pool().sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0]; if (!c) break; picks.push(c); }
        (G.trigQ = G.trigQ || []).push({ P, o: src, effects: [cmd('otc_advReflex')], raw: { n, picks: picks.map(c => c.uid) } });
    },
    async otc_advReflex(P, e, t, src) {
        const raw = G.ctxRaw || {}; const n = raw.n || 0;
        if (onBf(src.uid) && n) putCounters(src, n, src);
        const cards = (raw.picks || []).map(u => P.gy.find(c => c.uid === u)).filter(Boolean);
        cards.forEach(c => { pull(P.gy, c); P.exile.push(c); c.playUntil = 0; });
        for (const c of cards) { if (otcHuman(P) && !(await askYes(P, `${src.card.name}: cast a copy of ${c.card.name} without paying its mana cost?`, { card: c.card, yes: 'Cast the copy', no: 'No' }))) continue; await castCopyFree(P, c.card); }
    },
    async otc_finale(P, e, t, src) {
        const X = Math.max(0, e.n || src.xVal || 0), sel = slPre('otc_finale'); const ids = sel && sel.v ? sel.v : [];
        const cards = ids.map(u => gsT(P.gy).find(c => c.uid === u)).filter(Boolean).filter(c => (c.card.cmc || 0) <= X);
        for (const c of cards) {
            const ok = await otcCastFree(P, c, { exile: true });
            if (ok && X >= 10) { const it = [...G.stack].reverse().find(i => i.kind === 'spell' && i.o === c); if (it) { await copySpellItem(P, it, { retarget: true }); await copySpellItem(P, it, { retarget: true }); } }
        }
    },
    async otc_bombardment(P, e, t, src) {
        const pool = P.gy.filter(otcIsIS);
        if (pool.length) { const c = pool[rand(pool.length)]; pull(P.gy, c); P.exile.push(c); c.otcBomb = src.uid; c.playUntil = 0; log(`${c.card.name} is exiled with ${src.card.name}.`); }
        const all = P.exile.filter(c => c.otcBomb === src.uid);
        for (const c of all) { if (otcHuman(P) && !(await askYes(P, `${src.card.name}: cast a copy of ${c.card.name} without paying its mana cost?`, { card: c.card, yes: 'Cast the copy', no: 'No' }))) continue; await castCopyFree(P, c.card); }
    },
    otc_kaza(P, e, t, src) { const n = P.bf.filter(x => hasType(x, 'Wizard')).length; P.otcKaza = { turn: G.turn, n }; log(`The next instant or sorcery spell ${you(P) ? 'you cast' : P.name + ' casts'} this turn costs {${n}} less.`); },
    async otc_experiment(P, e, t, src) {
        const X = Math.max(0, e.n || src.xVal || 0); const ex = P.library.splice(-Math.min(X, P.library.length)).reverse(); ex.forEach(c => { P.exile.push(c); c.playUntil = 0; });
        log(`${P.name} ${you(P) ? 'exile' : 'exiles'} ${ex.map(c => c.card.name).join(', ') || 'nothing'}.`);
        for (const c of ex.filter(c => otcIsIS(c) && (c.card.cmc || 0) <= X)) { if (!P.exile.includes(c)) continue; if (otcHuman(P) && !(await askYes(P, `${src.card.name}: cast ${c.card.name} without paying its mana cost?`, { card: c.card, yes: 'Cast it', no: 'No' }))) continue; await otcCastFree(P, c); }
        ex.filter(c => P.exile.includes(c)).forEach(c => { pull(P.exile, c); P.gy.push(c); });
    },
    async otc_dowser(P, e, t, src) {
        const m = doMill(P, 1); const c = m.find(otcIsIS); if (!c || !P.gy.includes(c)) return;
        if (otcHuman(P) && !(await askYes(P, `${src.card.name}: put ${c.card.name} into your hand?`, { card: c.card, yes: 'Put it into my hand', no: 'No' }))) return;
        pull(P.gy, c); P.hand.push(c); log(`${c.card.name} is put into ${you(P) ? 'your' : 'their'} hand.`);
    }
});
Object.assign(PRE_CMD, {
    async otc_finale(P, src) {
        const X = Math.max(0, src.xVal || 0); const out = [];
        for (const kind of ['Instant', 'Sorcery']) { const pool = gsT(P.gy).filter(c => new RegExp(`\\b${kind}\\b`).test(c.card.type) && (c.card.cmc || 0) <= X && Rx(c).support !== 'none'); if (!pool.length) continue; const c = await pickCard(P, pool, `${src.card.name}: up to one target ${kind.toLowerCase()} card with mana value ${X} or less`, { optional: true }); if (c) out.push(c.uid); }
        return out;
    }
});
Object.assign(AI_PRE, {
    otc_finale(P, src) { const X = Math.max(0, src.xVal || 0); const out = []; ['Instant', 'Sorcery'].forEach(kind => { const c = gsT(P.gy).filter(x => new RegExp(`\\b${kind}\\b`).test(x.card.type) && (x.card.cmc || 0) <= X && Rx(x).support !== 'none').sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0]; if (c) out.push(c.uid); }); return out; }
});
Object.assign(CMD_SCORE, { otc_lockAndLoad: () => 5, otc_pyretic: () => 3, otc_finale: () => 6, otc_experiment: () => 6, otc_adversary: () => 0, otc_kaza: () => 0, otc_dowser: () => 0 });
