// Spellslinger Duels - engine pieces for Modern Horizons 3 Commander: Tricky Terrain (M3C, 2026-12-22). Wordings: rules/tt1.js. CMD ids start with tt_.

const ttHuman = P => !(P.isAI || (AUTOPLAY && !window.__PRE_FORCE));
const ttIsLand = o => /\bLand\b/.test(o.card.type);
const ttGates = P => P.bf.filter(x => hasType(x, 'Gate')).length;
const ttMakeCard = (c, o) => ({ ...c, ...o, id: `${c.id}-tt${uidSeq++}` });
function ttTypeLine(type, addTypes, addSubs) {
    const [front, back] = type.split(' — '); const types = front.split(' ');
    addTypes.forEach(t => { if (!types.includes(t)) types.push(t); });
    const subs = (back ? back.split(' ') : []); addSubs.forEach(s => { if (!subs.includes(s)) subs.push(s); });
    return types.join(' ') + (subs.length ? ' — ' + subs.join(' ') : '');
}
// a land that is a creature until end of turn, with extra types and maybe a color (a card swap that is undone when the next turn begins)
function ttAnimate(o, p, q, subs, kw, colors) {
    if (!o.ttOrig) o.ttOrig = o.card;
    o.ttTurn = G.turn;
    o.card = ttMakeCard(o.card, { type: ttTypeLine(o.card.type, ['Creature'], subs), colors: colors || o.card.colors });
    o.animated = { turn: G.turn, p, q, kw: kw || [] };
    (kw || []).forEach(k => { if (!o.tkw.includes(k)) o.tkw.push(k); });
}
{
    const bt = beginTurn;
    beginTurn = async function () {
        const r = await bt.apply(this, arguments);
        if (G) allPerms().forEach(x => { if (x.ttOrig && x.ttTurn !== G.turn) { x.card = x.ttOrig; x.ttOrig = null; } });
        return r;
    };
    // Lair of the Hydra: enters tapped while you control two or more other lands
    const lt = landTappedOnEntry;
    landTappedOnEntry = function (P, o) {
        const n = Rx(o).ttTappedIfLands;
        if (n && P.bf.filter(x => x !== o && ttIsLand(x)).length >= n) return true;
        return lt.apply(this, arguments);
    };
    // Uro: was it cast with escape?
    const cs = castSpell;
    castSpell = async function (P, o) { if (o) o.ttEscaped = o.castAs === 'escape' ? G.turn : 0; return cs.apply(this, arguments); };
    // Dark Depths and the Desert Warfare watcher
    const sb = sba;
    sba = function () {
        const r = sb.apply(this, arguments);
        if (G && G.players) {
            allPerms().filter(x => Rx(x).ttDepths && !lostAbilities(x) && !((x.ctr && x.ctr.ice) > 0) && x.ttDepthsDone !== true).forEach(x => {
                x.ttDepthsDone = true; const P = G.players[x.owner];
                log(`${x.card.name} has no ice counters: it is sacrificed.`); fire('sacrificed', { o: x }); dieOrLeave(x, 'gy');
                const mk = { t: 'token', n: 1, p: 20, q: 20, name: 'black Avatar named Marit Lage', legendary: true, kw: ['flying', 'indestructible'], named: 'Marit Lage' };
                applyEffect(P, mk, null, x);
            });
            G.players.forEach(P => {
                const seen = P.ttGySeen;
                if (seen && allPerms().some(a => a.owner === P.i && Rx(a).ttDesertWarfare && !lostAbilities(a))) P.gy.forEach(c => {
                    if (seen.has(c.uid) || c.token || !/\bDesert\b/.test(c.card.type)) return;
                    if (c.goFromBf === G.turn) return; // sacrifice is handled by the 'sacrificed' event
                    if (c.goFromLib === G.turn || c.discardTurn === G.turn) (P.ttDesertQ = P.ttDesertQ || []).push(c);
                });
                P.ttGySeen = new Set(P.gy.map(c => c.uid));
            });
        }
        return r;
    };
    const f = fire;
    fire = function (ev, ctx = {}) {
        if (G && ev === 'sacrificed' && ctx.o && hasType(ctx.o, 'Desert') && !ctx.o.token) { const P = G.players[ctx.o.owner]; if (allPerms().some(a => a.owner === P.i && Rx(a).ttDesertWarfare && !lostAbilities(a))) (P.ttDesertQ = P.ttDesertQ || []).push(ctx.o); }
        if (G && ev === 'end') G.players.forEach(P => { if (G.active === P.i && P.ttDesertQ && P.ttDesertQ.length && allPerms().some(a => a.owner === P.i && Rx(a).ttDesertWarfare && !lostAbilities(a))) { const q = P.ttDesertQ; P.ttDesertQ = []; (G.trigQ = G.trigQ || []).push({ P, o: allPerms().find(a => a.owner === P.i && Rx(a).ttDesertWarfare), effects: [cmd('tt_desertReturn')], raw: { cards: q } }); } });
        return f.apply(this, arguments);
    };
    // Mana Reflection: a permanent tapped for mana produces twice as much
    const mo = manaOf;
    manaOf = function (o) {
        let m = mo.apply(this, arguments);
        if (o && o.card && o.ctr && o.ctr.everything > 0 && ttIsLand(o) && (!m || m.colors.length < 5)) m = { ...(m || { n: 1 }), colors: ['W', 'U', 'B', 'R', 'G'], n: Math.max(1, (m && m.n) || 1) }; // every land type: it taps for each basic land's color
        if (m && o && o.card && G && G.players[o.owner]) {
            const k = G.players[o.owner].bf.filter(x => Rx(x).ttManaReflection && !lostAbilities(x)).length;
            if (k) m = { ...m, n: m.n * Math.pow(2, k) };
        }
        return m;
    };
    // Omo: everything counters
    const ht = hasType;
    hasType = function (o, type) {
        if (o && o.ctr && o.ctr.everything > 0) {
            if (ttIsLand(o) && /^(Plains|Island|Swamp|Mountain|Forest|Desert|Gate|Locus|Cave|Lair|Urza's|Mine|Power-Plant|Tower|Sphere)$/.test(type)) return true;
            if (!ttIsLand(o) && isCreature(o) && !/^(Artifact|Battle|Creature|Enchantment|Instant|Kindred|Land|Planeswalker|Sorcery|Legendary|Basic|Snow|World|Token)$/.test(type)) return true;
        }
        return ht.apply(this, arguments);
    };
    const lc = landColorsOf;
    landColorsOf = function (o) { if (o && o.ctr && o.ctr.everything > 0 && ttIsLand(o)) return ['W', 'U', 'B', 'R', 'G']; return lc.apply(this, arguments); };
}
{ const pm = permMatches; permMatches = function (o, f, P) { if (f === 'ce:myLand') return ttIsLand(o) && !!P && o.owner === P.i; return pm.apply(this, arguments); }; }
{
    const sbf = staticBuffs;
    staticBuffs = function (o) {
        const b = sbf.apply(this, arguments);
        if (G && o && o.card && isCreature(o)) { const k = (G.players[o.owner].emblems || []).filter(e => e === 'ttVivien').length; if (k) { b.p += 2 * k; b.q += 2 * k; ['vigilance', 'trample', 'indestructible'].forEach(w => b.kw.push(w)); } }
        return b;
    };
}
TRIG_FN.tt_anyCombat = () => true;
TRIG_FN.tt_fiveDeserts = (o, ctx) => G.active === o.owner && G.players[o.owner].bf.filter(x => hasType(x, 'Desert')).length >= 5;
const ttDryadCard = { id: 'token-forest-dryad', name: 'Forest Dryad', fullName: 'Forest Dryad (token)', cost: '', cmc: 0, type: 'Land Creature — Forest Dryad', text: '', power: '1', toughness: '1', colors: ['G'], ci: ['G'], img: null, imgS: null, legal: {} };
const ttSandCard = { id: 'token-sand-warrior', name: 'Sand Warrior', fullName: 'Sand Warrior (token)', cost: '', cmc: 0, type: 'Creature — Sand Warrior', text: '', power: '1', toughness: '1', colors: ['R', 'G', 'W'], ci: ['R', 'G', 'W'], img: null, imgS: null, legal: {} };

Object.assign(CMD, {
    // ----- Jyoti -----
    tt_dryads(P, e, t, src) {
        const n = commanderCasts(P) ? Object.values(P.cmdCastN || {}).reduce((a, b) => a + b, 0) : 0;
        for (let k = 0; k < n; k++) { const tk = tokenCopyOf(P, ttDryadCard); if (tk) tk.permAnimated = { p: 1, q: 1 }; }
        if (n) log(`${src.card.name}: ${n} Forest Dryad land creature token${n === 1 ? '' : 's'}.`);
    },
    tt_jyotiPump(P, e, t, src) {
        if (!onBf(src.uid)) return; const X = pow(src);
        G.players[src.owner].bf.filter(x => ttIsLand(x) && isCreature(x)).forEach(x => { x.tp += X; x.tq += X; });
    },
    // ----- Desert Warfare -----
    tt_desertReturn(P, e, t, src) {
        ((G.ctxRaw && G.ctxRaw.cards) || []).forEach(c => { const z = [P.gy, P.exile].find(a => a.includes(c)); if (z) { pull(z, c); log(`${src.card.name}: ${c.card.name} is put onto the battlefield.`); putOntoBattlefield(P, c, false); } });
    },
    tt_sandWarriors(P, e, t, src) {
        const n = P.bf.filter(x => hasType(x, 'Desert')).length;
        for (let k = 0; k < n; k++) { const tk = tokenCopyOf(P, ttSandCard); if (tk) { tk.tkw.push('haste'); tk.sick = false; } }
        log(`${src.card.name}: ${n} Sand Warrior token${n === 1 ? '' : 's'} with haste.`);
    },
    // ----- Trenchpost -----
    tt_trenchpost(P, e, t, src) { const Q = t && t.p; if (!Q || Q.out) return; doMill(Q, P.bf.filter(x => hasType(x, 'Locus')).length); },
    // ----- Sage of the Maze / Basilisk Gate -----
    tt_sage(P, e, t, src) {
        const l = t && t.o; if (!l || !onBf(l.uid) || !ttIsLand(l)) return;
        const X = 2 * ttGates(P); ttAnimate(l, X, X, ['Citizen'], ['haste']); log(`${l.card.name} becomes a ${X}/${X} Citizen creature with haste until end of turn.`);
    },
    tt_gatePump(P, e, t, src) { const c = t && t.o; if (!c || !onBf(c.uid)) return; const X = ttGates(P); c.tp += X; c.tq += X; log(`${c.card.name} gets +${X}/+${X} until end of turn.`); },
    // ----- Aggressive Biomancy -----
    async tt_biomancy(P, e, t, src) {
        const c = t && t.o; if (!c || !onBf(c.uid)) return;
        const X = Math.max(0, e.n || src.xVal || 0);
        for (let k = 0; k < X; k++) {
            const tok = tokenCopyOf(P, c.card); if (!tok) continue;
            const pool = foes(P).flatMap(F => F.bf.filter(x => isCreature(x) && !has(x, 'shroud') && !has(x, 'hexproof')));
            if (!pool.length) continue;
            const tg = ttHuman(P) ? await pickCard(P, pool, `${tok.card.name} token: fight up to one target creature you don't control`, { optional: true }) : pool.slice().sort((a, b) => (pow(tok) >= tou(b) ? 1 : 0) * 100 + creatureValue(b) - ((pow(tok) >= tou(a) ? 1 : 0) * 100 + creatureValue(a)))[0];
            if (tg && onBf(tg.uid)) await applyEffect(P, { t: 'fight', self: true }, { o: tg }, tok);
        }
    },
    // ----- Lair of the Hydra -----
    tt_lair(P, e, t, src) {
        const X = Math.max(1, e.n || 0); if (!onBf(src.uid)) return;
        ttAnimate(src, X, X, ['Hydra'], [], ['G']); log(`${src.card.name} becomes a ${X}/${X} green Hydra creature until end of turn.`);
    },
    // ----- Nissa -----
    async tt_nissaLook(P, e, t, src) {
        const top = P.library[P.library.length - 1]; if (!top) return;
        const L = (src.ctr && src.ctr.loyalty) || 0, ok = ttIsLand(top) || (/\bCreature\b/.test(top.card.type) && (top.card.cmc || 0) <= L);
        log(`${P.name} ${you(P) ? 'look' : 'looks'} at the top card of ${you(P) ? 'your' : 'their'} library: ${ttHuman(P) ? top.card.name : 'a card'}.`);
        if (!ok) return;
        if (ttHuman(P) && !(await askYes(P, `${src.card.name}: put ${top.card.name} onto the battlefield?`, { card: top.card, yes: 'Put it onto the battlefield', no: 'Leave it' }))) return;
        P.library.pop(); log(`${top.card.name} is put onto the battlefield.`); putOntoBattlefield(P, top, false);
    },
    async tt_nissaLands(P, e, t, src) {
        let pool = P.bf.filter(x => ttIsLand(x)), picks = [];
        for (let k = 0; k < 2 && pool.length; k++) {
            const c = ttHuman(P) ? await pickCard(P, pool, `${src.card.name}: untap up to two lands (${k + 1} of 2)`, { optional: true }) : pool.slice().sort((a, b) => (b.tapped ? 1 : 0) - (a.tapped ? 1 : 0))[0];
            if (!c) break; picks.push(c); pool = pool.filter(x => x !== c);
        }
        picks.forEach(c => { c.tapped = false; ttAnimate(c, 5, 5, ['Elemental'], ['flying', 'haste']); });
        if (picks.length) log(`${picks.map(c => c.card.name).join(' and ')} untap and become 5/5 Elemental creatures with flying and haste until end of turn.`);
    },
    // ----- Magus of the Candelabra -----
    async tt_magus(P, e, t, src) {
        const X = Math.max(0, e.n || 0); let pool = P.bf.filter(ttIsLand).filter(x => x.tapped), n = 0;
        const picks = [];
        for (let k = 0; k < X && pool.length; k++) {
            const c = ttHuman(P) ? await pickCard(P, pool, `${src.card.name}: untap a land (${k + 1} of ${X})`, { optional: true }) : pool[0];
            if (!c) break; picks.push(c); pool = pool.filter(x => x !== c);
        }
        picks.forEach(c => { c.tapped = false; n++; }); if (n) log(`${n} land${n === 1 ? '' : 's'} untapped.`);
    },
    // ----- Summary Dismissal -----
    tt_dismissal(P, e, t, src) {
        const mine = G.stack.find(it => it.o === src && it.kind === 'spell');
        G.stack.slice().forEach(it => {
            if (it === mine) return;
            G.stack.splice(G.stack.indexOf(it), 1);
            if (it.kind === 'spell') { if (it.o && !it.copy && !it.o.token) { const own = G.players[it.o.owner]; own.exile.push(it.o); if (it.o.front) it.o.card = it.o.front; } log(`${it.name} is exiled.`); }
            else log(`${it.name} is countered.`);
        });
    },
    // ----- Vivien -----
    tt_vivienEmblem(P, e, t, src) { (P.emblems = P.emblems || []).push('ttVivien'); log(`${P.name} ${you(P) ? 'get' : 'gets'} an emblem: creatures get +2/+2 and have vigilance, trample and indestructible.`); },
    // ----- Finale of Revelation -----
    async tt_finale(P, e, t, src) {
        const X = Math.max(0, e.n || src.xVal || 0);
        if (X >= 10) {
            P.library.push(...P.gy.splice(0)); shuffle(P.library); log(`${P.name} ${you(P) ? 'shuffle' : 'shuffles'} ${you(P) ? 'your' : 'their'} graveyard into ${you(P) ? 'your' : 'their'} library.`);
            drawCards(P, X);
            const lands = P.bf.filter(x => ttIsLand(x) && x.tapped); let n = 0;
            for (let k = 0; k < 5 && lands.length; k++) { const c = ttHuman(P) ? await pickCard(P, lands, `${src.card.name}: untap up to five lands (${k + 1} of 5)`, { optional: true }) : lands[0]; if (!c) break; c.tapped = false; lands.splice(lands.indexOf(c), 1); n++; }
            if (n) log(`${n} land${n === 1 ? '' : 's'} untapped.`);
            P.noMaxHand = true; log(`${P.name} ${you(P) ? 'have' : 'has'} no maximum hand size for the rest of the game.`);
        } else drawCards(P, X);
        src.exileAfter = true;
    },
    // ----- Uro -----
    tt_uroSac(P, e, t, src) { if (src.ttEscaped === G.turn || !onBf(src.uid)) return; log(`${src.card.name} was not escaped: it is sacrificed.`); fire('sacrificed', { o: src }); dieOrLeave(src, 'gy'); },
    // ----- Omo -----
    tt_omoCounters(P, e, t, src) {
        const sel = slPre('tt_omoCounters'), v = sel && sel.v;
        let land = v && v.land !== undefined && v.land !== null ? onBf(v.land) : null, cr = v && v.cr !== undefined && v.cr !== null ? onBf(v.cr) : null;
        if (!v) { land = P.bf.filter(x => ttIsLand(x) && !(x.ctr && x.ctr.everything)).sort((a, b) => ((manaOf(a) || { colors: [] }).colors.length) - ((manaOf(b) || { colors: [] }).colors.length))[0] || null; cr = P.bf.filter(x => isCreature(x) && !ttIsLand(x) && !(x.ctr && x.ctr.everything))[0] || null; }
        [land, cr].forEach(x => { if (x) { addNamedCounter(x, 'everything', 1); log(`${x.card.name} gets an everything counter.`); } });
    },
    // ----- March from Velis Vel -----
    async tt_march(P, e, t, src) {
        const sel = slPre('tt_march'), v = sel && sel.v;
        const c = v && v.c !== undefined && v.c !== null ? onBf(v.c) : P.bf.filter(isCreature).sort((a, b) => creatureValue(b) - creatureValue(a))[0];
        const type = v && v.type;
        if (!c || !type) return;
        const lands = P.bf.filter(x => ttIsLand(x) && hasType(x, type) && x !== c);
        lands.forEach(l => { if (!l.ttOrig) l.ttOrig = l.card; l.ttTurn = G.turn; l.card = ttMakeCard(c.card, {}); l.animated = undefined; l.tkw.push('haste'); l.sick = false; });
        log(`${lands.length} ${type} land${lands.length === 1 ? '' : 's'} become${lands.length === 1 ? 's' : ''} a copy of ${c.card.name} until end of turn and gain haste.`);
    }
});
const ttLandTypes = P => [...new Set(P.bf.filter(ttIsLand).flatMap(l => ((l.card.type.split(' — ')[1] || '').split(' ')).filter(w => w && !/^(Plains|Island|Swamp|Mountain|Forest)$/.test(w))))];
Object.assign(PRE_CMD, {
    async tt_march(P, src) {
        const types = ttLandTypes(P), cs = P.bf.filter(x => isCreature(x) && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i));
        if (!types.length || !cs.length) { toast(`${src.card.name}: you need a nonbasic land type and a creature.`); return false; }
        const type = types.length === 1 ? types[0] : await pickWord(P, `${src.card.name}: choose a nonbasic land type`, types);
        const c = cs.length === 1 ? cs[0] : await pickCard(P, cs, `${src.card.name}: target creature you control`, { required: true });
        return c ? { type, c: c.uid } : false;
    },
    async tt_omoCounters(P, src) {
        const lands = P.bf.concat(foes(P).flatMap(F => F.bf)).filter(x => ttIsLand(x) && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i)), crs = allPerms().filter(x => isCreature(x) && !ttIsLand(x) && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i));
        const land = lands.length ? await pickCard(P, lands, `${src.card.name}: up to one target land gets an everything counter`, { optional: true }) : null;
        const cr = crs.length ? await pickCard(P, crs, `${src.card.name}: up to one target creature gets an everything counter`, { optional: true }) : null;
        return { land: land ? land.uid : null, cr: cr ? cr.uid : null };
    }
});
Object.assign(AI_PRE, {
    tt_march(P) { const types = ttLandTypes(P); if (!types.length) return false; const c = P.bf.filter(isCreature).sort((a, b) => creatureValue(b) - creatureValue(a))[0]; if (!c) return false; return { type: types.slice().sort((a, b) => P.bf.filter(l => ttIsLand(l) && hasType(l, b)).length - P.bf.filter(l => ttIsLand(l) && hasType(l, a)).length)[0], c: c.uid }; }
});
Object.assign(CMD_SCORE, { tt_dryads: () => 3, tt_trenchpost: () => 0, tt_sage: () => 1, tt_gatePump: () => 1, tt_biomancy: () => 6, tt_lair: () => 0, tt_nissaLook: () => 3, tt_nissaLands: () => 0, tt_magus: () => 0, tt_dismissal: () => 0, tt_vivienEmblem: () => 5, tt_finale: () => 5, tt_march: () => 2, tt_omoCounters: () => 2 });

// ----- Sunken Palace: {U} that copies the spell or ability it is spent on -----
CMD.tt_palaceMana = function (P) { (P.pool = P.pool || []).push('U!ttPalace'); log(`${P.name} add${you(P) ? '' : 's'} {U}.`); };
MANA_RIDERS.ttPalace = function (P) { P.ttPalace = (G.turn || 0) + 1; };
{
    const cs = castSpell;
    castSpell = async function (P, o) {
        P.ttPalace = 0; const r = await cs.apply(this, arguments);
        if (P.ttPalace === (G.turn || 0) + 1) {
            P.ttPalace = 0; const it = [...G.stack].reverse().find(x => x.kind === 'spell' && x.o === o);
            if (it) { log(`${o.card.name}: the Sunken Palace mana copies it.`); await copySpellItem(P, it, { retarget: true }); }
        }
        return r;
    };
    const ac = activate;
    activate = async function (P, src, a) {
        P.ttPalace = 0; const r = await ac.apply(this, arguments);
        if (r !== false && P.ttPalace === (G.turn || 0) + 1) {
            P.ttPalace = 0; const it = [...G.stack].reverse().find(x => x.o === src && x.kind !== 'spell');
            if (it) {
                const copy = { ...it, id: stackSeq++, copy: true, name: `${it.name} (copy)` };
                const te = (it.effects || []).find(needsTarget);
                if (te && it.target) {
                    const valid = validTargets(P, te, src);
                    if (ttHuman(P) && valid.length > 1) { const pick = await pickCard(P, valid.map(v => v.o || v), `${src.card.name}: choose a new target for the copy`, { optional: true }); if (pick) copy.target = valid.find(v => (v.o || v) === pick) || it.target; }
                }
                log(`${src.card.name}: the Sunken Palace mana copies the ability.`); G.stack.push(copy);
            }
        }
        return r;
    };
}
CMD_SCORE.tt_palaceMana = () => 0;
