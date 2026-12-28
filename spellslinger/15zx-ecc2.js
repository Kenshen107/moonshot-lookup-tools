// Spellslinger Duels - engine pieces for Lorwyn Eclipsed Commander: Dance of the Elements (2026-12-12). Wordings: rules/ecc2.js. CMD ids start with ed_.

TRIG_FN.ed_sacNontokenElemental = (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && !ctx.o.token && hasType(ctx.o, 'Elemental');
TRIG_FN.ed_selfLeaves = (o, ctx) => ctx.o === o;
TRIG_FN.ed_myCombatHit = (o, ctx) => !!ctx.P && ctx.P.i === o.owner && (ctx.list || []).some(x => x.owner === o.owner);
TRIG_FN.ed_myCreatureEnters = (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && isCreature(ctx.o) && ctx.o.uid !== undefined;
const edColorsAmong = P => { const c = new Set(); P.bf.forEach(x => (x.card.colors || []).forEach(k => c.add(k))); return c.size; };
const edSubtypes = o => { const t = (o.card.type || '').split(' — ')[1]; return t ? t.split(/\s+/).filter(Boolean) : []; };
const edShares = (a, b) => { if (hasType(a, 'Changeling') || (Rx(a).kw && Rx(a).kw.has('changeling')) || (Rx(b).kw && Rx(b).kw.has('changeling'))) return true; const sa = edSubtypes(a); return edSubtypes(b).some(t => sa.includes(t)); };
const edEvokeGrant = (P, o) => !!G && !!o && !!o.card && P.hand.includes(o) && !Rx(o).evoke && !(Rx(o).alt && Rx(o).alt.edEvoke) && Rx(o).kind !== 'instant' && Rx(o).kind !== 'sorcery' && hasType(o, 'Elemental') && P.bf.some(a => Rx(a).edEvokeGrant && !lostAbilities(a));
const edTypesOf = o => ['Artifact', 'Battle', 'Creature', 'Enchantment', 'Planeswalker'].filter(t => new RegExp(`\\b${t}\\b`).test(o.card.type));
const edMuld = P => { if (!P.edMuld || P.edMuld.turn !== G.turn) P.edMuld = { turn: G.turn, used: [] }; return P.edMuld; };
const edMuldOn = P => G.active === P.i && P.bf.some(a => Rx(a).edMuldrotha && !lostAbilities(a));

(function () {
    // Ashling, the Limitless: Elemental permanent spells from your hand gain evoke {4}
    const co = costOf;
    costOf = function (P, o) {
        if (o && o.evoked && P && edEvokeGrant(P, o)) { const R = Rx(o); R.evoke = parseCost('{4}'); try { return co.apply(this, arguments); } finally { delete R.evoke; } }
        return co.apply(this, arguments);
    };
    // Muldrotha: a permanent spell of each permanent type from the graveyard each turn
    const gco = gyCastOk;
    gyCastOk = function (P, o) {
        if (G && P && o && o.card && edMuldOn(P) && P.gy.includes(o) && Rx(o).kind !== 'land' && Rx(o).kind !== 'instant' && Rx(o).kind !== 'sorcery' && edTypesOf(o).some(t => !edMuld(P).used.includes(t))) return true;
        return gco.apply(this, arguments);
    };
    const el = extraLandZones;
    extraLandZones = function (P) { const out = el.apply(this, arguments); if (G && edMuldOn(P) && !edMuld(P).used.includes('Land')) P.gy.filter(c => Rx(c).kind === 'land' && !c.token).forEach(c => { if (!out.includes(c)) out.push(c); }); return out; };
    // which type did the cast use? (a card with several permanent types: the player picks one as it is cast)
    const pa = payAddCost;
    payAddCost = async function (P, o) {
        if (o && o.altCast && Rx(o).alt && Rx(o).alt.edEvoke) o.evoked = true; // Evoke—Exile a card: sacrificed when it enters
        if (edMuldOn(P) && P.gy.includes(o) && Rx(o).kind !== 'land') {
            const free = edTypesOf(o).filter(t => !edMuld(P).used.includes(t));
            let t = free[0];
            if (free.length > 1 && !(P.isAI || AUTOPLAY)) t = (await pickWord(P, `${o.card.name}: which permanent type to cast it as (Muldrotha)?`, free)) || free[0];
            else if (free.length > 1) t = free.slice().sort((a, b) => ['Creature', 'Planeswalker', 'Artifact', 'Enchantment', 'Battle'].indexOf(a) - ['Creature', 'Planeswalker', 'Artifact', 'Enchantment', 'Battle'].indexOf(b))[0];
            o.edMuldType = t;
        }
        return pa.apply(this, arguments);
    };
    const f = fire;
    fire = function (ev, ctx = {}) {
        if (G && ev === 'cast' && ctx.P && ctx.o && ctx.o.edMuldType) { const m = edMuld(ctx.P); if (!m.used.includes(ctx.o.edMuldType)) m.used.push(ctx.o.edMuldType); ctx.o.edMuldType = null; }
        // Subterfuge: the creature draws that many cards when it deals combat damage to a player
        if (G && ev === 'hitPlayer' && ctx.src && ctx.src.edSubterfuge === G.turn && ctx.n > 0) { const P = G.players[ctx.src.owner]; if (P && !P.out) { drawCards(P, ctx.n); log(`${ctx.src.card.name} deals combat damage to a player: ${P.name} draws ${ctx.n} card${ctx.n === 1 ? '' : 's'}.`); } }
        // Ashling's token copies are sacrificed at the beginning of your next end step unless you pay
        if (G && ev === 'end') allPerms().filter(x => x.edAshling === G.turn).forEach(x => { x.edAshling = 0; (G.trigQ = G.trigQ || []).push({ P: G.players[x.owner], o: x, effects: [cmd('ed_ashlingPay')] }); });
        return f.apply(this, arguments);
    };
    const pl = playLand;
    playLand = async function (P, o) { const fromGy = P.gy.includes(o) && !P.bf.some(x => Rx(x).landsFromGy && !lostAbilities(x)); const r = await pl.apply(this, arguments); if (fromGy && edMuldOn(P)) { const m = edMuld(P); if (!m.used.includes('Land')) m.used.push('Land'); } return r; };
    // Jegantha, the Wellspring: {T}: Add {W}{U}{B}{R}{G}, which can't pay for generic costs. Auto-pay taps it for the colored symbols it can pay and floats the rest.
    const base = planPayment;
    planPayment = function (P, cost, extra = 0, exclude = null, opts = {}) {
        const r = base.apply(this, arguments);
        if (r || !P || opts.poolOnly || opts.virt) return r;
        const jeg = P.bf.filter(o => o !== exclude && !o.tapped && Rx(o).edJegantha && !lostAbilities(o) && !(isCreature(o) && o.sick && !has(o, 'haste')));
        for (const j of jeg.slice(0, 1)) {
            const virt = COLORS.map(c => { const v = [c]; v.noGeneric = true; return v; });
            const plan = base.call(this, P, cost, extra, exclude, { ...opts, virt });
            if (!plan) continue;
            const used = plan.filter(x => x.virtual).map(x => x.color);
            const out = plan.filter(x => !x.virtual);
            const unused = COLORS.filter(c => !used.includes(c));
            used.forEach((c, k) => out.push({ pool: true, color: c, edJeg: j, edUnused: k === 0 ? unused : null, edFirst: k === 0 }));
            if (!used.length) continue;
            return out;
        }
        return r;
    };
    const ts = tapSource;
    tapSource = function (P, s) {
        if (s && s.edJeg) { if (s.edFirst) { const j = s.edJeg; j.tapped = true; fire('tapped', { o: j, mana: true }); (s.edUnused || []).forEach(c => (P.pool = P.pool || []).push(c + ':NoGeneric')); } return; }
        return ts.apply(this, arguments);
    };
})();
const edIsLandCard = c => /\bLand\b/.test(c.card.type);
Object.assign(AI_PRE, {
    ed_impulsivity(P) { return G.players.flatMap(X => gsT(X.gy).filter(c => /\b(Instant|Sorcery)\b/.test(c.card.type) && Rx(c).support === 'full')).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] || null; },
    ed_endurance(P) { const big = foes(P).slice().sort((a, b) => b.gy.length - a.gy.length)[0]; if (big && big.gy.length >= 4) return big; return null; },
    ed_titan(P) { const art = foes(P).flatMap(F => F.bf.filter(x => /\b(Artifact|Enchantment)\b/.test(x.card.type) && !has(x, 'hexproof') && !x.token)).sort((a, b) => permValue(b) - permValue(a))[0]; const modes = []; if (art) modes.push(0); modes.push(2); if (modes.length < 2 && P.bf.some(isCreature)) modes.push(3); if (modes.length < 2) modes.push(1); return { modes: modes.slice(0, 2), art: art || null, player: P }; },
    ed_cavalierDies(P, src) { return gsT(P.gy).filter(c => c !== src).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] || null; },
    ed_kindredType(P) { const counts = {}; P.bf.filter(isCreature).forEach(x => edSubtypes(x).forEach(t => { counts[t] = (counts[t] || 0) + 1; })); const inLib = t => P.library.filter(c => /\bCreature\b/.test(c.card.type) && edSubtypes(c).includes(t)).length; return Object.keys(counts).sort((a, b) => Math.min(counts[b], inLib(b)) - Math.min(counts[a], inLib(a)))[0] || null; }
});
Object.assign(PRE_CMD, {
    async ed_impulsivity(P, src) { const pool = G.players.flatMap(X => gsT(X.gy).filter(c => /\b(Instant|Sorcery)\b/.test(c.card.type))); return pool.length ? await pickCard(P, pool, `${src.card.name}: you may cast target instant or sorcery card from a graveyard without paying its mana cost`, { optional: true }) : null; },
    async ed_endurance(P, src) { const names = G.players.filter(X => !X.out).map(X => X.name); const w = await pickWord(P, `${src.card.name}: up to one target player puts their graveyard on the bottom of their library`, [...names, 'No one']); return G.players.find(X => X.name === w) || null; },
    async ed_titan(P, src) {
        const labels = ['Destroy target artifact or enchantment', 'Target player gains 5 life', 'Create a 4/4 green Rhino Warrior creature token', 'Put a shield counter on a creature you control'];
        const first = await pickWord(P, `${src.card.name}: choose two (first mode)`, labels); const m1 = labels.indexOf(first);
        const rest = labels.filter((l, i) => i !== m1); const second = await pickWord(P, `${src.card.name}: choose two (second mode)`, rest); const m2 = labels.indexOf(second);
        const modes = [m1, m2].sort(); const out = { modes, art: null, player: null };
        if (modes.includes(0)) { const pool = allPerms().filter(x => /\b(Artifact|Enchantment)\b/.test(x.card.type) && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i)); out.art = pool.length ? await pickCard(P, pool, `${src.card.name}: destroy target artifact or enchantment`, { required: true }) : null; }
        if (modes.includes(1)) { const names = G.players.filter(X => !X.out); const w = await pickWord(P, `${src.card.name}: target player gains 5 life`, names.map(X => X.name)); out.player = names.find(X => X.name === w) || P; }
        return out;
    },
    async ed_cavalierDies(P, src) { const pool = gsT(P.gy).filter(c => c !== src); return pool.length ? await pickCard(P, pool, `${src.card.name}: put another target card from your graveyard on top of your library`, { required: true }) : null; }
});
Object.assign(CMD_SCORE, { ed_ashling: () => 4, ed_spectacle: P => 6 + 3 * edColorsAmong(P), ed_impulsivity: P => (G.players.some(X => gsT(X.gy).some(c => /\b(Instant|Sorcery)\b/.test(c.card.type))) ? 8 : 0), ed_endurance: () => 1, ed_voyage: P => P.gy.filter(c => /\bCreature\b/.test(c.card.type)).length >= 2 ? 12 : 4, ed_cavalier: () => 6, ed_titan: () => 9, ed_shatter: P => { const mine = P.bf.filter(isCreature).length, theirs = foes(P).reduce((n, F) => n + F.bf.filter(isCreature).length, 0); return theirs >= mine + 2 ? 14 : 0; }, ed_slithermuse: () => 3, ed_descendants: () => 4, ed_cream: () => 2, ed_kindred: P => (AI_PRE.ed_kindredType(P) ? 11 : 0), ed_vernal: () => 8, ed_shimmercreep: P => 4 + 2 * edColorsAmong(P), ed_soulstoke: () => 0, ed_flamekin: () => 3, ed_subterfuge: () => 5, ed_cavalierDies: () => 3 });
Object.assign(CMD, {
    async ed_ashling(P, e, t, src) {
        const c = G.ctxRaw && G.ctxRaw.o; if (!c) return;
        const tok = tokenCopyOf(P, c.card); tok.tkw.push('haste'); tok.edAshling = G.active === P.i ? G.turn : nextTurnOf(P); log(`${tok.card.name} gains haste until end of turn; it is sacrificed at the beginning of ${you(P) ? 'your' : 'their'} next end step unless ${you(P) ? 'you pay' : 'they pay'} {W}{U}{B}{R}{G}.`);
    },
    async ed_ashlingPay(P, e, t, src) {
        if (!onBf(src.uid)) return;
        if (await mayPay(P, '{W}{U}{B}{R}{G}', `${src.card.name}: pay {W}{U}{B}{R}{G} to keep this token?`, src, true)) return;
        log(`${src.card.name} is sacrificed.`); fire('sacrificed', { o: src }); dieOrLeave(src, 'gy'); sba();
    },
    ed_spectacle(P, e, t, src) {
        const n = edColorsAmong(P);
        for (let k = 0; k < n; k++) ffToken(P, 'Elemental', 'Token Creature — Elemental', 5, 5, '', ['R', 'G']);
        if (n) { tokenMade(P); log(`${P.name} creates ${n} 5/5 red and green Elemental creature token${n === 1 ? '' : 's'}.`); }
        const life = P.bf.filter(isCreature).length; if (life > 0) gainLifeFor(P, life);
    },
    async ed_impulsivity(P, e, t, src) {
        const pre = slPre('ed_impulsivity'); const c = pre ? pre.v : AI_PRE.ed_impulsivity(P); if (!c) return; const X = G.players.find(z => gsT(z.gy).includes(c)); if (!X) return;
        if (!(P.isAI || AUTOPLAY) && !(await askYes(P, `${src.card.name}: cast ${c.card.name} without paying its mana cost?`, { card: c.card }))) return;
        c.tdExileAfter = true; const ok = await castFreeAuto(P, c); if (!ok) c.tdExileAfter = false;
    },
    ed_subterfuge(P, e, t, src) { const x = t && t.o; if (!x || !onBf(x.uid)) return; x.tkw.push('flying'); x.edSubterfuge = G.turn; log(`${x.card.name} gains flying and "whenever this creature deals combat damage to a player, draw that many cards" until end of turn.`); },
    ed_endurance(P, e, t, src) {
        const pre = slPre('ed_endurance'); const X = pre ? pre.v : AI_PRE.ed_endurance(P); if (!X) return;
        const cards = shuffle(X.gy.splice(0)); cards.forEach(c => { resetObj(c); X.library.unshift(c); });
        log(`${X.name} puts all ${cards.length} cards from ${X.name === 'You' ? 'your' : 'their'} graveyard on the bottom of ${X.name === 'You' ? 'your' : 'their'} library in a random order.`);
    },
    async ed_voyage(P, e, t, src) {
        const cr = P.gy.filter(c => /\bCreature\b/.test(c.card.type)); if (!cr.length) return;
        const counts = {}; cr.forEach(c => edSubtypes(c).forEach(ty => { counts[ty] = (counts[ty] || 0) + 1; }));
        const types = Object.keys(counts).sort((a, b) => counts[b] - counts[a]); if (!types.length) return;
        const ty = (P.isAI || AUTOPLAY) ? types[0] : await pickWord(P, `${src.card.name}: choose a creature type`, types);
        const pool = cr.filter(c => edSubtypes(c).includes(ty) || hasType(c, 'Changeling'));
        const all = !!src.foretoldTurn; let back = [];
        if (all) back = pool; else if (P.isAI || AUTOPLAY) back = pool.slice().sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0)).slice(0, 2);
        else for (let n = 0; n < 2; n++) { const left = pool.filter(x => !back.includes(x)); if (!left.length) break; const pick = await pickCard(P, left, `${src.card.name}: return up to two ${ty} creature cards (${n + 1}; skip to stop)`, {}); if (!pick) break; back.push(pick); }
        back.forEach(c => { if (P.gy.includes(c)) reanimateFrom(P, P, c); }); sba();
    },
    async ed_cavalier(P, e, t, src) {
        const top = []; for (let k = 0; k < 5; k++) { const c = P.library.pop(); if (!c) break; top.push(c); }
        log(`${P.name} reveals ${top.map(c => c.card.name).join(', ') || 'nothing'}.`);
        const lands = top.filter(edIsLandCard); let pick = null;
        if (lands.length) pick = (P.isAI || AUTOPLAY) ? lands.sort((a, b) => (/\bBasic\b/.test(a.card.type) - /\bBasic\b/.test(b.card.type)))[0] : await pickCard(P, lands, `${src.card.name}: put a land card onto the battlefield`, { required: true }) || lands[0];
        top.forEach(c => { if (c === pick) { resetObj(c); c.enteredTurn = G.turn; P.bf.push(c); fire('enters', { o: c }); if (Rx(c).etb.length) (G.trigQ = G.trigQ || []).push({ P, o: c, effects: Rx(c).etb }); } else { P.gy.push(c); c.toGyTurn = G.turn; } });
        sba();
    },
    async ed_cavalierDies(P, e, t, src) {
        if (!P.gy.includes(src)) return; const pre = slPre('ed_cavalierDies'); const c = pre ? pre.v : AI_PRE.ed_cavalierDies(P, src); if (!c) return;
        if (!(P.isAI || AUTOPLAY) && !(await askYes(P, `${src.card.name}: exile it to put ${c.card.name} on top of your library?`, { card: src.card }))) return;
        pull(P.gy, src); P.exile.push(src); log(`${src.card.name} is exiled.`);
        if (gsT(P.gy).includes(c)) { pull(P.gy, c); P.library.push(c); log(`${c.card.name} is put on top of ${P.name}'s library.`); }
    },
    async ed_titan(P, e, t, src) {
        const pre = slPre('ed_titan'); const c = pre ? pre.v : AI_PRE.ed_titan(P); if (!c) return;
        for (const m of c.modes) {
            if (m === 0 && c.art && onBf(c.art.uid)) destroy(c.art, src.card.name);
            else if (m === 1) gainLifeFor(c.player || P, 5);
            else if (m === 2) { const tk = ffToken(P, 'Rhino Warrior', 'Token Creature — Rhino Warrior', 4, 4, '', ['G']); if (tk) tokenMade(P); }
            else if (m === 3) { const pool = P.bf.filter(isCreature); if (pool.length) { const x = (P.isAI || AUTOPLAY) ? pool.sort((a, b) => creatureValue(b) - creatureValue(a))[0] : await pickCard(P, pool, `${src.card.name}: put a shield counter on a creature you control`, { required: true }) || pool[0]; addNamedCounter(x, 'shield', 1); log(`${x.card.name} gets a shield counter.`); } }
        }
        sba();
    },
    async ed_shatter(P, e, t, src) { G.players.filter(X => !X.out && X.bf.some(x => isCreature(x) && pow(x) >= 4)).forEach(X => drawCards(X, 1)); await applyEffect(P, { t: 'wipe', how: 'destroy', what: 'creatures' }, null, src); },
    async ed_slithermuse(P, e, t, src) { const F = (P.isAI || AUTOPLAY) ? foes(P).slice().sort((a, b) => b.hand.length - a.hand.length)[0] : await chooseFoeTarget(P, `${src.card.name}: choose an opponent`); if (!F) return; const d = F.hand.length - P.hand.length; if (d > 0) drawCards(P, d); log(`${F.name} has ${F.hand.length} cards in hand: ${P.name} draws ${Math.max(0, d)}.`); },
    async ed_descendants(P, e, t, src) {
        const hit = (G.ctxRaw && G.ctxRaw.list || []).filter(x => x.owner === P.i && onBf(x.uid)); if (!hit.length) return;
        const best = x => { const c = P.library.filter(l => /\bCreature\b/.test(l.card.type) && edShares(x, l)).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0]; return c ? (c.card.cmc || 0) - creatureValue(x) : -99; };
        let pick = null;
        if (P.isAI || AUTOPLAY) { const b = hit.slice().sort((a, c) => best(c) - best(a))[0]; if (b && best(b) > 1) pick = b; }
        else if (await askYes(P, `${src.card.name}: sacrifice one of the creatures that dealt combat damage?`, { card: src.card })) pick = hit.length === 1 ? hit[0] : await pickCard(P, hit, `${src.card.name}: choose a creature to sacrifice`, { required: true }) || hit[0];
        if (!pick) return;
        const sac = pick; log(`${sac.card.name} is sacrificed.`); fire('sacrificed', { o: sac }); dieOrLeave(sac, 'gy');
        const revealed = []; let found = null;
        while (P.library.length) { const c = P.library.pop(); revealed.push(c); if (/\bCreature\b/.test(c.card.type) && edShares(sac, c)) { found = c; break; } }
        log(`${P.name} reveals ${revealed.map(c => c.card.name).join(', ')}.`);
        shuffle(revealed.filter(c => c !== found)).forEach(c => P.library.unshift(c));
        if (found) { resetObj(found); found.enteredTurn = G.turn; P.bf.push(found); fire('enters', { o: found }); if (Rx(found).etb.length) (G.trigQ = G.trigQ || []).push({ P, o: found, effects: Rx(found).etb }); }
        sba();
    },
    async ed_cream(P, e, t, src) {
        const c = G.ctxRaw && G.ctxRaw.o; if (!c) return; const X = Math.max(0, pow(c)); if (X <= 0 || !P.library.length) return;
        if (!(P.isAI || AUTOPLAY) && !(await askYes(P, `${src.card.name}: look at the top ${X} cards of your library?`, { card: src.card }))) return;
        const top = []; for (let k = 0; k < X; k++) { const z = P.library.pop(); if (!z) break; top.push(z); }
        let keep;
        if (P.isAI || AUTOPLAY) keep = top.slice().sort((a, b) => aiKeepValue(P, b) - aiKeepValue(P, a))[0];
        else keep = await pickCard(P, top, `${src.card.name}: choose the card to put on top of your library (the rest go on the bottom)`, { required: true }) || top[0];
        let rest = top.filter(z => z !== keep);
        if (!(P.isAI || AUTOPLAY) && rest.length > 1) { const ordered = []; const left = rest.slice(); while (left.length > 1) { const pick = await pickCard(P, left, `${src.card.name}: choose the next card to put on the bottom (the last one chosen is the very bottom)`, { required: true }) || left[0]; ordered.push(pick); left.splice(left.indexOf(pick), 1); } ordered.push(left[0]); rest = ordered; }
        rest.slice().reverse().forEach(z => P.library.unshift(z));
        P.library.push(keep); log(`${P.name} looks at the top ${top.length} cards, puts one on top and the rest on the bottom.`);
    },
    async ed_kindred(P, e, t, src) {
        const types = []; P.bf.filter(isCreature).forEach(x => edSubtypes(x).forEach(ty => { if (!types.includes(ty)) types.push(ty); })); if (!types.length) return;
        const ty = (P.isAI || AUTOPLAY) ? (AI_PRE.ed_kindredType(P) || types[0]) : await pickWord(P, `${src.card.name}: choose a creature type`, types);
        const X = P.bf.filter(x => isCreature(x) && edSubtypes(x).includes(ty)).length;
        const revealed = [], found = [];
        while (P.library.length && found.length < X) { const c = P.library.pop(); revealed.push(c); if (/\bCreature\b/.test(c.card.type) && (edSubtypes(c).includes(ty) || hasType(c, 'Changeling'))) found.push(c); }
        log(`${P.name} reveals ${revealed.map(c => c.card.name).join(', ') || 'nothing'}.`);
        found.forEach(c => { resetObj(c); c.enteredTurn = G.turn; P.bf.push(c); fire('enters', { o: c }); if (Rx(c).etb.length) (G.trigQ = G.trigQ || []).push({ P, o: c, effects: Rx(c).etb }); });
        revealed.filter(c => !found.includes(c)).forEach(c => P.library.push(c)); shuffle(P.library); sba();
    },
    ed_vernal(P, e, t, src) { const tk = ffToken(P, 'Elemental', 'Token Creature — Elemental', 0, 0, 'Elemental\'s power and toughness are each equal to the number of creatures you control.', ['G', 'W']); if (tk) tokenMade(P); },
    ed_shimmercreep(P, e, t, src) { const x = edColorsAmong(P); if (!x) return; foes(P).forEach(F => { F.life -= x; fire('loseLife', { P: F, n: x }); }); gainLifeFor(P, x); log(`Each opponent loses ${x} life and ${P.name} gains ${x}.`); sba(); },
    async ed_soulstoke(P, e, t, src) {
        const pool = P.hand.filter(c => /\bCreature\b/.test(c.card.type) && hasType(c, 'Elemental')); if (!pool.length) return;
        const c = (P.isAI || AUTOPLAY) ? pool.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] : await pickCard(P, pool, `${src.card.name}: you may put an Elemental creature card from your hand onto the battlefield`, { optional: true });
        if (!c) return; pull(P.hand, c); resetObj(c); c.enteredTurn = G.turn; P.bf.push(c); fire('enters', { o: c }); if (Rx(c).etb.length) (G.trigQ = G.trigQ || []).push({ P, o: c, effects: Rx(c).etb });
        const o = onBf(c.uid); if (o) { o.tkw.push('haste'); o.sacAtEnd = G.turn; } sba();
    },
    async ed_flamekin(P, e, t, src) {
        const top = []; for (let k = 0; k < 4; k++) { const c = P.library.pop(); if (!c) break; top.push(c); }
        const pool = top.filter(c => hasType(c, 'Elemental') || /\b(Island|Mountain)\b/.test(c.card.type));
        let pick = null; if (pool.length) pick = (P.isAI || AUTOPLAY) ? pool.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] : await pickCard(P, pool, `${src.card.name}: you may reveal an Elemental, Island, or Mountain card and put it into your hand`, { optional: true });
        if (pick) { P.hand.push(pick); log(`${P.name} reveals ${pick.card.name} and puts it into their hand.`); }
        shuffle(top.filter(c => c !== pick)).forEach(c => P.library.unshift(c));
    }
});
