// Spellslinger Duels - engine pieces for Duskmourn Commander round 2 (2026-12-11): Rooms, manifest dread, face-down permanents. Wordings: rules/dsc2.js.
// Rooms (CR 709.5, 721): a Room permanent has two doors, each a half of the card; a door is locked until it is unlocked. Only unlocked doors' abilities exist.
//   o.roomDoors = [front unlocked, back unlocked]; Rx(o) is a view that merges the unlocked halves' rules (see dsRoomView).

TRIG_FN.ds_unlockThis = (o, ctx, tr) => ctx.o === o && ctx.half === (tr.half || 0);
TRIG_FN.ds_myCreaturesHit = (o, ctx) => !!ctx.P && ctx.P.i !== o.owner && (ctx.list || []).some(x => x.owner === o.owner && isCreature(x));
TRIG_FN.ds_colorlessHit = (o, ctx) => !!ctx.P && ctx.P.i !== o.owner && (ctx.list || []).some(x => x.owner === o.owner && isCreature(x) && !(x.card.colors || []).length);
TRIG_FN.ds_castEnchantment = (o, ctx) => !!ctx.o && ctx.P.i === o.owner && /\bEnchantment\b/.test(ctx.o.card.type);
TRIG_FN.ds_myLandEnters = (o, ctx) => !!ctx.o && ctx.o.owner === o.owner;
TRIG_FN.ds_myFaceDownEnters = (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && !!ctx.o.fdCard && isCreature(ctx.o);
TRIG_FN.ds_myFaceUp = (o, ctx) => !!ctx.o && ctx.o.owner === o.owner;
TRIG_FN.ds_myFaceUpCreature = (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && isCreature(ctx.o);
TRIG_FN.ds_yedora = (o, ctx) => !!ctx.o && ctx.o !== o && ctx.o.owner === o.owner && !ctx.o.token;

const DS_ROOM_KEEP = new Set(['kind', 'cost', 'support', 'why', 'unhandled', 'kw', '_r', 'msProps', 'msOn', 'isRoom', '_spellText']);
function dsRoomView(o, r) {
    const key = o.roomDoors.map(Number).join('');
    const cache = r._roomViews || (r._roomViews = {});
    const back = o.front && o.front.back ? rulesFor(o.front.back) : null;
    if (cache[key] && cache[key].back === back) return cache[key].view;
    const halves = [r, back];
    const view = {};
    for (const k of Object.keys(r)) if (DS_ROOM_KEEP.has(k)) view[k] = r[k];
    view.msProps = r.msProps;
    view.kw = new Set(r.kw);
    halves.forEach((H, i) => {
        if (!H || !o.roomDoors[i]) return;
        for (const k of Object.keys(H)) {
            if (DS_ROOM_KEEP.has(k)) { if (k === 'kw') H.kw.forEach(x => view.kw.add(x)); continue; }
            const v = H[k];
            if (Array.isArray(v)) view[k] = (view[k] || []).concat(k === 'trig' ? v.map(t => ({ ...t, half: i })) : v);
            else if (v !== undefined && v !== null && v !== false) view[k] = v;
        }
    });
    ['trig', 'etb', 'acts', 'statics'].forEach(k => { if (!view[k]) view[k] = []; });
    cache[key] = { view, back };
    return view;
}
function dsFullyUnlocked(o) { return !!o.roomDoors && o.roomDoors[0] && o.roomDoors[1]; }
function dsUnlock(o, half) {
    if (!o.roomDoors || o.roomDoors[half]) return false;
    o.roomDoors[half] = true;
    const nm = half === 0 ? o.front.name : o.front.back.name;
    log(`${G.players[o.owner].name} ${you(G.players[o.owner]) ? 'unlock' : 'unlocks'} ${nm}.`);
    fire('unlock', { o, half });
    if (dsFullyUnlocked(o)) fire('fullyUnlock', { o });
    return true;
}
(function () {
    const rf = rulesFor;
    rulesFor = function (card) {
        const R = rf.apply(this, arguments);
        if (R && !R.isRoom && /\bRoom\b/.test(card.type || '')) { R.isRoom = true; R.msProps = R.msProps || {}; }
        return R;
    };
    const mv = msView;
    msView = function (o, r) {
        if (r.isRoom) return o.roomDoors ? dsRoomView(o, r) : r;
        return mv.apply(this, arguments);
    };
    const f = fire;
    fire = function (ev, ctx = {}) {
        // a Room entering: it enters with the door that was cast unlocked (the card goes back to showing its front)
        let roomEntered = null;
        if (G && ev === 'enters' && ctx.o && ctx.o.front && /\bRoom\b/.test(ctx.o.front.type || '') && !ctx.o.roomDoors) {
            const o = ctx.o, half = o.card === o.front ? 0 : 1;
            o.card = o.front; o.roomDoors = [false, false];
            if (o.blcWasCast) { o.roomDoors[half] = true; roomEntered = { o, half }; }
            else (G.trigQ = G.trigQ || []).push({ P: G.players[o.owner], o, effects: [{ t: 'cmd', id: 'ds_roomChoose' }] }); // put onto the battlefield: its controller chooses the door
        }
        // Curator Beastie: colorless creatures you control enter with two additional counters
        if (G && ev === 'enters' && ctx.o && isCreature(ctx.o) && !(ctx.o.card.colors || []).length) { const X = G.players[ctx.o.owner]; const k = X ? X.bf.filter(a => Rx(a).dsColorlessCounters && !lostAbilities(a) && a !== ctx.o).length : 0; if (k > 0 && !ctx.o.dsBeastieDone) { ctx.o.dsBeastieDone = G.turn; putCounters(ctx.o, 2 * k, X); } }
        // Secret Arcade: permanent spells are enchantments as they are cast
        if (G && ev === 'cast' && ctx.o && ctx.P && ctx.P.bf.some(a => Rx(a).dsArcade && !lostAbilities(a)) && !/\b(Instant|Sorcery|Land)\b/.test(ctx.o.card.type) && !/\bEnchantment\b/.test(ctx.o.card.type)) { ctx.o.dsArcadeBase = ctx.o.dsArcadeBase || ctx.o.card; ctx.o.card = { ...ctx.o.card, type: ctx.o.card.type.replace(/^([^—]*?)(\s*—|$)/, '$1 Enchantment$2').replace('  ', ' ') }; }
        const r = f.apply(this, arguments);
        if (roomEntered) { f.call(this, 'unlock', { o: roomEntered.o, half: roomEntered.half }); }
        if (G && ev === 'turnedUp' && ctx.o) { // Deathmist Raptor: its controller may return it from the graveyard
            const X = G.players[ctx.o.owner];
            X.gy.filter(c => Rx(c).dsRaptor).forEach(c => (G.trigQ = G.trigQ || []).push({ P: X, o: c, effects: [{ t: 'cmd', id: 'ds_raptor' }] }));
        }
        if (G && ev === 'dies' && ctx.o && ctx.o.dsManifestOnDie === G.turn) (G.trigQ = G.trigQ || []).push({ P: G.players[ctx.o.owner], o: ctx.o, effects: [{ t: 'cmd', id: 'ds_manifestTop' }] });
        return r;
    };
    // Rooms: unlock a locked door as a special action (sorcery timing, no stack)
    const ao = actsOf;
    const unlockActs = {};
    actsOf = function (o) {
        const out = ao.apply(this, arguments);
        try {
            if (G && o && o.roomDoors && onBf(o.uid) && !dsFullyUnlocked(o) && !lostAbilities(o)) {
                const extra = [];
                [0, 1].forEach(h => {
                    if (o.roomDoors[h]) return;
                    const face = h === 0 ? o.front : o.front.back;
                    const key = `${o.front.id}:${h}`;
                    if (!unlockActs[key]) { const a = rulesFor({ name: 'Unlock', type: 'Land', cost: '', text: `${face.cost}: Draw a card.`, id: `ds-unlock-${key}`, cmc: 0 }).acts[0]; unlockActs[key] = { ...a, effects: [], text: `Unlock ${face.name} (${face.cost}): as a sorcery, pay its mana cost`, sorcery: true, roomUnlock: h }; }
                    extra.push(unlockActs[key]);
                });
                return out.concat(extra);
            }
        } catch (e) { /* ignore */ }
        return out;
    };
    const ac = activate;
    activate = async function (P, o, a, presetTarget, presetX) {
        if (a && a.roomUnlock !== undefined) {
            if (!canActivate(P, o, a) || o.roomDoors[a.roomUnlock]) return false;
            if (manual(P) && !(await humanPay(P, actCost(o, a), 0, { forType: o.card.type, exclude: null }, o.card.name))) { renderGame(); return false; }
            const plan = actPlan(P, o, a, 0); if (!plan) return false;
            plan.forEach(s => tapSource(P, s)); if (typeof floatExcess === 'function') floatExcess(P, plan);
            dsUnlock(o, a.roomUnlock);
            await settle();
            renderGame();
            return true;
        }
        if (a && a.cost && a.cost.dsExileFD) { // Primordial Mist: exile a face-down permanent you control face up
            const pool = P.bf.filter(x => x.fdCard);
            if (!pool.length) return false;
            const x = P.isAI || AUTOPLAY ? pool[0] : await pickCard(P, pool, `${o.card.name}: exile a face-down permanent you control face up`, { required: true });
            if (!x) return false;
            x.card = x.fdCard; delete x.fdCard; delete x.manifest;
            leaveBattlefield(x, 'exile'); x.playUntil = G.turn; log(`${P.name} exiles ${x.card.name} face up; ${you(P) ? 'you' : 'they'} may play it this turn.`);
            return true;
        }
        return ac.apply(this, arguments);
    };
    const ca = canActivate;
    canActivate = function (P, o, a) {
        if (a && a.roomUnlock !== undefined) return !G.over && !!o.roomDoors && !o.roomDoors[a.roomUnlock] && actTimingOk(P, a) && !!actPlan(P, o, a);
        return ca.apply(this, arguments);
    };
    // Arixmethes: while it has a slumber counter it is a land (not a creature); Secret Arcade: permanents are enchantments; both follow the board through the state-based check
    const sbaPrev = sba;
    sba = function () {
        const r = sbaPrev.apply(this, arguments);
        try {
            if (G) {
                for (const x of allPerms()) {
                    if (Rx(x).dsSlumber && !lostAbilities(x)) {
                        const asleep = (x.ctr && x.ctr.slumber) > 0;
                        if (asleep && !x.dsSlumberBase) { x.dsSlumberBase = x.card; x.card = { ...x.card, type: x.card.type.replace(/\bCreature\b/, 'Land').replace(/Land Land/, 'Land') }; }
                        else if (!asleep && x.dsSlumberBase) { x.card = x.dsSlumberBase; x.dsSlumberBase = null; }
                    }
                }
                const arcades = permsBy('dsArcadeSrc', a => !!Rx(a).dsArcade);
                const owners = new Set(arcades.filter(a => !lostAbilities(a)).map(a => a.owner));
                for (const x of allPerms()) {
                    if (/\bLand\b/.test(x.card.type) && !x.dsArcadeBase) continue;
                    if (owners.has(x.owner) && !/\bLand\b/.test(x.card.type) && !/\bEnchantment\b/.test(x.card.type)) { x.dsArcadeBase = x.card; x.card = { ...x.card, type: x.card.type.replace(/^([^—]*?)(\s*—|$)/, '$1 Enchantment$2').replace('  ', ' ') }; }
                    else if (!owners.has(x.owner) && x.dsArcadeBase) { x.card = x.dsArcadeBase; x.dsArcadeBase = null; }
                }
            }
        } catch (e) { /* ignore */ }
        return r;
    };
    // a card put into the graveyard from a Room's source etc. needs nothing more; "face-down creature enters" is read from the fdCard marker
})();

// manifest the given card (from anywhere) face down; the engine's manifestTop does the same for the top card
function dsManifestCard(X, x, fromLib) {
    if (fromLib) pull(X.library, x); else removeFromZones(x);
    resetObj(x);
    x.fdCard = x.card; x.card = faceDownCard(false); x.manifest = true;
    x.owner = X.i; x.enteredTurn = G.turn;
    X.bf.push(x);
    fire('enters', { o: x });
    return x;
}
// Turn a face-down permanent face up without paying (an effect does it): not an instant or sorcery card
function dsTurnUpFree(P, o) {
    if (!o || !o.fdCard || !onBf(o.uid) || /\b(Instant|Sorcery)\b/.test(o.fdCard.type)) return false;
    const R = Rx({ card: o.fdCard });
    o.card = o.fdCard; delete o.fdCard; delete o.manifest;
    log(`${P.name} ${you(P) ? 'turn' : 'turns'} ${o.card.name} face up.`);
    if (R.megamorph) putCounters(o, 1, P);
    fire('turnedUp', { o });
    return true;
}

Object.assign(AI_PRE, {
    ds_vents(P, src) { return null; },
    ds_parlor(P, src) { return null; }
});
Object.assign(CMD_SCORE, { ds_dread: () => 0, ds_vents: () => 0, ds_pool: () => 3, ds_parlor: () => 3, ds_faceUpFight: () => 4, ds_scroll: () => 3, ds_snatch: () => 6, ds_mistPlay: () => 0, ds_whisper: () => 0 });
Object.assign(CMD, {
    async ds_roomChoose(P, e, t, src) {
        if (!src.roomDoors || src.roomDoors.some(Boolean)) return;
        let half = 0;
        if (!(P.isAI || AUTOPLAY)) { const w = await pickWord(P, `${src.front.name} // ${src.front.back.name}: which door is unlocked as it enters?`, [src.front.name, src.front.back.name]); half = w === src.front.back.name ? 1 : 0; }
        else half = (src.front.back.cmc || 0) < (src.front.cmc || 0) ? 1 : 0;
        src.roomDoors[half] = true;
        fire('unlock', { o: src, half });
    },
    ds_vents(P, e, t, src) {
        const x = t && t.o; if (!x || !onBf(x.uid) || !isCreature(x) || x.owner === P.i) return;
        const lethal = Math.max(0, tou(x) - (x.dmg || 0));
        const before = x.dmg || 0;
        damage(x, 6, src);
        const dealt = (x.dmg || 0) - before;
        const excess = Math.max(0, dealt - lethal);
        if (excess > 0) gainLifeFor(P, excess);
        sba();
    },
    async ds_staffRoom(P, e, t, src) {
        const hitBy = G.ctxRaw && G.ctxRaw.src; if (!hitBy || !onBf(hitBy.uid)) return;
        const canUp = !!hitBy.fdCard && !/\b(Instant|Sorcery)\b/.test(hitBy.fdCard.type);
        let up = canUp;
        if (canUp && !(P.isAI || AUTOPLAY)) up = await askYes(P, `${src.card.name}: turn ${hitBy.card.name} face up? (No: put a +1/+1 counter on it.)`, { card: src.card, yes: 'Turn it face up', no: '+1/+1 counter' });
        if (up) dsTurnUpFree(P, hitBy); else putCounters(hitBy, 1, P);
    },
    async ds_oubliette(P, e, t, src) {
        doMill(P, 3);
        const pool = P.gy.filter(c => /\bCreature\b/.test(c.card.type));
        if (!pool.length) return;
        const c = P.isAI || AUTOPLAY ? pool.slice().sort((a, b) => permValue(b) - permValue(a))[0] : await pickCard(P, pool, `${src.card.name}: return a creature card from your graveyard to the battlefield`, { required: true });
        if (c) putOntoBattlefield(P, c, false);
    },
    ds_parlor(P, e, t, src) {
        const x = t && t.o; if (!x || !onBf(x.uid) || !isCreature(x)) return;
        const sp = G.ctxRaw && G.ctxRaw.o; const n = sp ? (sp.card.cmc || 0) + (sp.xVal || 0) * (((sp.card.cost || '').match(/\{X\}/g) || []).length) : 0;
        if (n > 0) putCounters(x, n, P);
    },
    ds_pool(P, e, t, src) { const x = t && t.o; if (x && onBf(x.uid)) { leaveBattlefield(x, 'hand'); if (x.token) pull(G.players[x.owner].hand, x); log(`${x.card.name} returns to its owner's hand.`); } },
    async ds_expLab(P, e, t, src) {
        const x = await CMD.ds_dread(P, e, t, src);
        if (x && onBf(x.uid)) { putCounters(x, 2, P); addNamedCounter(x, 'trample', 1); }
    },
    // manifest dread: look at the top two cards, put one onto the battlefield face down as a 2/2 and the other into the graveyard
    async ds_dread(P, e, t, src) {
        const top = P.library.splice(-Math.min(2, P.library.length)).reverse();
        if (!top.length) return null;
        let pick = top[0];
        if (top.length > 1) {
            if (P.isAI || AUTOPLAY) pick = top.slice().sort((a, b) => ((/\bCreature\b/.test(b.card.type) ? 3 : 0) + aiKeepValue(P, b)) - ((/\bCreature\b/.test(a.card.type) ? 3 : 0) + aiKeepValue(P, a)))[0];
            else pick = (await pickCard(P, top, `${src ? src.card.name : 'Manifest dread'}: choose the card that becomes a face-down 2/2 creature (the other goes to your graveyard)`, { required: true })) || top[0];
        }
        top.forEach(c => { if (c !== pick) { P.gy.push(c); } });
        const rest = top.filter(c => c !== pick);
        if (rest.length) fire('libToGy', { P, cards: rest });
        log(`${P.name} ${you(P) ? 'manifest' : 'manifests'} dread.`);
        P.library.push(pick); // dsManifestCard pulls it from the library
        return dsManifestCard(P, pick, true);
    },
    ds_manifestTop(P, e, t, src) { const x = P.library[P.library.length - 1]; if (x) manifestTop(P); },
    async ds_mistManifest(P, e, t, src) { if (!P.library.length) return; const yes = P.isAI || AUTOPLAY ? true : await askYes(P, `${src.card.name}: manifest the top card of your library?`, { card: src.card }); if (yes) manifestTop(P); },
    ds_mistPlay() { /* the cost did it: the exiled card can be played this turn */ },
    ds_whisper(P, e, t, src) { P.bf.filter(x => isCreature(x) && !x.token && !x.fdCard && x !== src).forEach(x => { x.dsManifestOnDie = G.turn; }); log(`Face-up nontoken creatures ${P.name} controls gain "When this creature dies, manifest the top card of your library" until end of turn.`); },
    async ds_zimone(P, e, t, src) {
        const rec = src.dsZimone && src.dsZimone.turn === G.turn ? src.dsZimone : (src.dsZimone = { turn: G.turn, n: 0 });
        rec.n++;
        if (rec.n === 1) { await CMD.ds_dread(P, e, t, src); return; }
        const pool = P.bf.filter(x => x.fdCard && !/\b(Instant|Sorcery)\b/.test(x.fdCard.type));
        if (!pool.length) return;
        const x = P.isAI || AUTOPLAY ? pool.slice().sort((a, b) => (/\bCreature\b/.test(b.fdCard.type) ? 1 : 0) - (/\bCreature\b/.test(a.fdCard.type) ? 1 : 0) || (b.fdCard.cmc || 0) - (a.fdCard.cmc || 0))[0] : await pickCard(P, pool, `${src.card.name}: turn a permanent you control face up? (skip for none)`, { optional: true });
        if (x) dsTurnUpFree(P, x);
    },
    async ds_glitch(P, e, t, src) {
        if (!onBf(src.uid) || P.bf.some(x => x.fdCard)) return;
        if (P.bf.some(x => x.fdCard)) return;
        leaveBattlefield(src, 'hand'); log(`${src.card.name} returns to its owner's hand.`);
        await CMD.ds_dread(P, e, t, src);
    },
    ds_trailPump(P, e, t, src) { const x = G.ctxRaw && G.ctxRaw.o; if (x && onBf(x.uid)) { x.tp += 2; x.tq += 2; log(`${x.card.name} gets +2/+2 until end of turn.`); } },
    async ds_trailSearch(P, e, t, src) {
        const pool = P.library.filter(c => /\bBasic\b/.test(c.card.type) && /\bLand\b/.test(c.card.type));
        if (!pool.length) { libShuffle(P); return; }
        const c = P.isAI || AUTOPLAY ? pool[0] : await pickCard(P, pool, `${src.card.name}: search for a basic land card (skip for none)`, { optional: true });
        if (c) { pull(P.library, c); P.hand.push(c); log(`${P.name} reveals ${c.card.name} and puts it into hand.`); libShuffle(P); }
    },
    ds_growingDread(P, e, t, src) { const x = G.ctxRaw && G.ctxRaw.o; if (x && onBf(x.uid)) putCounters(x, 1, P); },
    async ds_scroll(P, e, t, src) {
        if (!P.hand.length) return;
        const c = P.isAI || AUTOPLAY ? P.hand.slice().sort((a, b) => aiKeepValue(P, a) - aiKeepValue(P, b))[0] : await pickCard(P, P.hand, `${src.card.name}: manifest a card from your hand`, { required: true });
        if (c) { log(`${P.name} ${you(P) ? 'manifest' : 'manifests'} a card from ${you(P) ? 'your' : 'their'} hand.`); dsManifestCard(P, c, false); }
    },
    async ds_faceUpFight(P, e, t, src) {
        const me2 = G.ctxRaw && G.ctxRaw.o, tgt = t && t.o;
        if (!me2 || !onBf(me2.uid) || !isCreature(me2) || !tgt || !onBf(tgt.uid)) return;
        const yes = P.isAI || AUTOPLAY ? pow(me2) >= tou(tgt) || pow(tgt) < tou(me2) : await askYes(P, `${me2.card.name} fights ${tgt.card.name}?`, { card: me2.card });
        if (yes) { await applyEffect(P, { t: 'fight', target: 'creature', self: true }, { o: tgt }, me2); sba(); }
    },
    async ds_snatch(P, e, t, src) {
        const it = t && t.item; if (!it || !G.stack.includes(it) || !it.o) return;
        const c = it.o;
        G.stack.splice(G.stack.indexOf(it), 1);
        const own = G.players[c.owner];
        own.exile.push(c); c.freeCast = true; c.playUntil = 1e9; c.dsSnatchedBy = P.i;
        c.realOwner = c.realOwner; if (c.owner !== P.i) { c.realOwner = c.owner; }
        log(`${it.name} is countered and exiled (${src.card.name}); ${P.name} may cast it without paying its mana cost.`);
    },
    async ds_raptor(P, e, t, src) {
        if (!P.gy.includes(src)) return;
        let down = false;
        if (!(P.isAI || AUTOPLAY)) { const yes = await askYes(P, `${src.card.name}: return it to the battlefield?`, { card: src.card, yes: 'Return it', no: 'No' }); if (!yes) return; down = await askYes(P, `Face down or face up?`, { card: src.card, yes: 'Face down', no: 'Face up' }); }
        else { if (P.bf.length < 1) return; }
        if (down) { removeFromZones(src); resetObj(src); src.fdCard = src.card; src.card = faceDownCard(false); src.owner = P.i; src.enteredTurn = G.turn; P.bf.push(src); src.morphFd = true; fire('enters', { o: src }); }
        else putOntoBattlefield(P, src, false);
    },
    async ds_yedora(P, e, t, src) {
        const d = G.ctxRaw && G.ctxRaw.o; const own = d && G.players[d.realOwner ?? d.owner];
        if (!d || !own || !own.gy.includes(d)) return;
        const yes = P.isAI || AUTOPLAY ? true : await askYes(P, `${src.card.name}: return ${d.card.name} to the battlefield face down as a Forest land?`, { card: d.card });
        if (!yes) return;
        removeFromZones(d); resetObj(d);
        d.fdCard = d.card; d.card = { ...faceDownCard(false), type: 'Land — Forest', power: undefined, toughness: undefined, text: '' }; d.owner = own.i; d.enteredTurn = G.turn; d.dsYedora = true;
        own.bf.push(d);
        log(`${d.fdCard.name} returns face down as a Forest land.`);
        fire('enters', { o: d });
        fire('landfall', { o: d });
    }
});
