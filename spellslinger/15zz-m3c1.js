// Spellslinger Duels - engine pieces for Modern Horizons 3 Commander: Graveyard Overdrive (M3C, 2026-12-22). Wordings: rules/m3c1.js. CMD ids start with go_.

const GO_TARMOGOYF = { id: 'token-tarmogoyf', name: 'Tarmogoyf', fullName: 'Tarmogoyf (token)', cost: '{1}{G}', cmc: 2, type: 'Creature — Lhurgoyf', text: 'Tarmogoyf\'s power is equal to the number of card types among cards in all graveyards and its toughness is equal to that number plus 1.', power: '*', toughness: '1+*', colors: ['G'], ci: ['G'], img: null, imgS: null, legal: {} };
const goTypeCount = () => new Set(G.players.flatMap(P => P.gy.flatMap(x => (x.card.type.split(' — ')[0].match(/\b(Artifact|Battle|Creature|Enchantment|Instant|Kindred|Land|Planeswalker|Sorcery)\b/g) || [])))).size;
const goHuman = P => !(P.isAI || (AUTOPLAY && !window.__PRE_FORCE));
const goLegalPW = (P, x) => !!x && onBf(x.uid) && isPlaneswalker(x) && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i);

TRIG_FN.go_lhurgoyfEnters = (o, ctx) => !!ctx.o && (ctx.o === o || (ctx.o.owner === o.owner && isCreature(ctx.o) && hasType(ctx.o, 'Lhurgoyf')));
TRIG_FN.go_controlsCommander = (o, ctx) => G.active === o.owner && G.players[o.owner].bf.some(x => x.isCommander && x.owner === o.owner);
TRIG_FN.go_myAttackAlone = (o, ctx) => !!ctx.list && ctx.list.length === 1 && ctx.list[0].owner === o.owner && isCreature(ctx.list[0]);

// ---- Sawhorn Nemesis: choose a player as it enters; damage to that player or their permanents is doubled ----
{
    const f = fire;
    fire = function (ev, ctx = {}) {
        if (G && ev === 'enters' && ctx && ctx.o && Rx(ctx.o).goDoubleTo && ctx.o.goChosen === undefined) {
            const o = ctx.o, P = G.players[o.owner], live = G.players.filter(X => !X.out);
            let pick = live.filter(X => X !== P).sort((a, b) => b.life - a.life)[0] || P;
            if (goHuman(P) && live.length > 1) {
                const names = live.map(X => X.name === 'You' ? 'You' : X.name);
                pickWord(P, `${o.card.name}: choose a player`, names).then(w => { const i = names.indexOf(w); if (i >= 0) { o.goChosen = live[i].i; log(`${o.card.name}: chosen player ${live[i].name}.`); } });
                o.goChosen = pick.i; // until the choice is made
            } else { o.goChosen = pick.i; log(`${o.card.name}: chosen player ${pick.name}.`); }
        }
        // Garruk's emblem: whenever a creature attacks you, it gets +5/+5 and gains trample until end of turn
        if (G && ev === 'attacks' && ctx && ctx.list) {
            G.players.forEach(Q => {
                const k = (Q.emblems || []).filter(e => e === 'goGarrukEmblem').length;
                if (!k) return;
                ctx.list.forEach(a => { if (a.owner !== Q.i && attackAimedAt(a, Q.i)) { a.tp += 5 * k; a.tq += 5 * k; if (!a.tkw.includes('trample')) a.tkw.push('trample'); log(`${a.card.name} gets +${5 * k}/+${5 * k} and gains trample (${Q.name}'s emblem).`); } });
            });
        }
        return f.apply(this, arguments);
    };
    const d = damage;
    damage = function (target, n, src) {
        if (G && n > 0 && target) {
            const pi = target.life !== undefined ? target.i : (target.card && target.owner !== undefined ? target.owner : -1);
            if (pi >= 0) { const k = allPerms().filter(a => Rx(a).goDoubleTo && !lostAbilities(a) && a.goChosen === pi).length; if (k) n *= Math.pow(2, k); }
        }
        return d.apply(this, arguments);
    };
}
// ---- Disa the Restless: a Lhurgoyf permanent card put into your graveyard from anywhere but the battlefield ----
{
    const lb = leaveBattlefield;
    leaveBattlefield = function (o, zone) { if (zone === 'gy' && o && G && onBf(o.uid)) o.goFromBf = G.turn; return lb.apply(this, arguments); };
    const sb = sba;
    sba = function () {
        const r = sb.apply(this, arguments);
        if (G && G.players) G.players.forEach(P => {
            const seen = P.goGySeen;
            if (seen) P.gy.forEach(c => {
                if (seen.has(c.uid)) return;
                if (P.goLibSeen && P.goLibSeen.has(c.uid)) c.goFromLib = G.turn; // it was in the library at the last check: put there from the library
                const fromBf = c.goFromBf === G.turn; delete c.goFromBf;
                if (fromBf || c.token || !hasType(c, 'Lhurgoyf') || !/\b(Artifact|Creature|Enchantment|Land|Planeswalker|Battle)\b/.test(c.card.type)) return;
                allPerms().filter(a => a.owner === P.i && Rx(a).goDisa && !lostAbilities(a)).forEach(a => (G.trigQ = G.trigQ || []).push({ P, o: a, effects: [cmd('go_disaReturn')], raw: { card: c } }));
            });
            P.goGySeen = new Set(P.gy.map(c => c.uid));
            P.goLibSeen = new Set(P.library.map(c => c.uid));
        });
        return r;
    };
}

Object.assign(CMD, {
    go_millEach(P, e, t, src) { G.players.filter(X => !X.out).forEach(X => doMill(X, 1)); },
    // ----- Gluttonous Hellkite -----
    async go_hellkite(P, e, t, src) {
        const X = Math.max(0, src.xVal || 0), picks = [];
        for (let k = 0; k < G.players.length; k++) {
            const Q = G.players[(G.active + k) % G.players.length]; if (Q.out) continue;
            let pool = Q.bf.filter(isCreature).slice();
            const n = Math.min(X, pool.length);
            for (let i = 0; i < n; i++) {
                const c = (goHuman(Q) && pool.length > 1) ? (await pickCard(Q, pool, `${src.card.name}: sacrifice a creature (${i + 1} of ${n})`, { required: true })) || pool[0] : pool.slice().sort((a, b) => creatureValue(a) - creatureValue(b))[0];
                picks.push([Q, c]); pool = pool.filter(x => x !== c);
            }
        }
        let made = 0;
        for (const [Q, c] of picks) { if (!onBf(c.uid)) continue; log(`${Q.name} ${you(Q) ? 'sacrifice' : 'sacrifices'} ${c.card.name}.`); fire('sacrificed', { o: c }); dieOrLeave(c, 'gy'); made++; }
        src.extraEnterCounter = (src.extraEnterCounter || 0) + 2 * made;
        log(`${src.card.name} will enter with ${2 * made} +1/+1 counters.`);
    },
    // ----- Pyrogoyf / Barrowgoyf -----
    go_pyrogoyf(P, e, t, src) {
        const c = G.ctxObj || src, T = t && (t.o || t.p); if (!T) return;
        if (T.card && !onBf(T.uid)) return;
        const n = Math.max(0, pow(c)); log(`${c.card.name} deals ${n} damage to ${T.card ? T.card.name : T.name}.`);
        damage(T, n, c);
    },
    async go_barrowgoyf(P, e, t, src) {
        const n = (G.ctxRaw && G.ctxRaw.n) || 0; if (n <= 0 || P.out) return;
        if (goHuman(P) && !(await askYes(P, `${src.card.name}: mill ${n} card${n === 1 ? '' : 's'}?`, { card: src.card }))) return;
        const milled = doMill(P, n).filter(c => P.gy.includes(c) && /\bCreature\b/.test(c.card.type));
        if (!milled.length) return;
        const c = goHuman(P) ? await pickCard(P, milled, `${src.card.name}: put a creature card from among them into your hand`, { optional: true }) : milled.slice().sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
        if (c) { pull(P.gy, c); P.hand.push(c); log(`${P.name} ${you(P) ? 'put' : 'puts'} ${c.card.name} into ${you(P) ? 'your' : 'their'} hand.`); }
    },
    // ----- Siege-Gang Lieutenant -----
    async go_siegeGang(P, e, t, src) {
        if (!P.bf.some(x => x.isCommander && x.owner === P.i)) return; // intervening "if" (603.4)
        const before = P.bf.length;
        await applyEffect(P, { t: 'token', n: 2, p: 1, q: 1, name: 'red Goblin', kw: [] }, null, src);
        P.bf.slice(before).filter(x => x.token).forEach(x => { if (!x.tkw.includes('haste')) x.tkw.push('haste'); x.sick = false; });
    },
    go_tarmogoyfToken(P, e, t, src) { tokenCopyOf(P, GO_TARMOGOYF); },
    // ----- Altar of the Goyf -----
    go_altar(P, e, t, src) {
        const a = G.attackers.length === 1 ? onBf(G.attackers[0]) : null; if (!a) return;
        const X = goTypeCount(); a.tp += X; a.tq += X; log(`${a.card.name} gets +${X}/+${X} until end of turn.`);
    },
    // ----- Disa the Restless -----
    go_disaReturn(P, e, t, src) {
        const c = G.ctxRaw && G.ctxRaw.card; if (!c || !P.gy.includes(c)) return;
        pull(P.gy, c); log(`${src.card.name}: ${c.card.name} is put onto the battlefield.`); putOntoBattlefield(P, c, false);
    },
    // ----- Garruk, Apex Predator -----
    go_garrukDestroy(P, e, t, src) {
        const sel = slPre('go_garrukDestroy');
        const x = sel && sel.v !== undefined && sel.v !== false ? onBf(sel.v) : allPerms().filter(y => goLegalPW(P, y) && y !== src && y.owner !== P.i).sort((a, b) => (b.ctr.loyalty || 0) - (a.ctr.loyalty || 0))[0];
        if (x && x !== src && goLegalPW(P, x)) destroy(x, src.card.name);
    },
    go_garrukEmblem(P, e, t, src) {
        const Q = t && t.p; if (!Q || Q.out) return;
        (Q.emblems = Q.emblems || []).push('goGarrukEmblem');
        log(`${Q.name} ${you(Q) ? 'get' : 'gets'} an emblem: whenever a creature attacks ${you(Q) ? 'you' : 'them'}, it gets +5/+5 and gains trample until end of turn.`);
    }
});
Object.assign(PRE_CMD, {
    async go_garrukDestroy(P, src) {
        const pool = allPerms().filter(x => goLegalPW(P, x) && x !== src);
        if (!pool.length) { toast(`${src.card.name}: no other planeswalker to target.`); return false; }
        const c = pool.length === 1 ? pool[0] : await pickCard(P, pool, `${src.card.name}: destroy another target planeswalker`, { required: true });
        return c ? c.uid : false;
    }
});
Object.assign(AI_PRE, {
    go_garrukDestroy(P, src) { const x = allPerms().filter(y => goLegalPW(P, y) && y !== src && y.owner !== P.i).sort((a, b) => (b.ctr.loyalty || 0) - (a.ctr.loyalty || 0))[0]; return x ? x.uid : false; }
});
Object.assign(CMD_SCORE, { go_garrukDestroy: P => (allPerms().some(y => isPlaneswalker(y) && y.owner !== P.i) ? 6 : 0), go_garrukEmblem: () => 3, go_hellkite: () => 0, go_pyrogoyf: () => 4, go_barrowgoyf: () => 3, go_siegeGang: () => 4, go_altar: () => 3, go_tarmogoyfToken: () => 4 });

// ---- Coram, the Undertaker ----
{
    const bo = buffsOn;
    buffsOn = function (o) {
        const b = bo.apply(this, arguments);
        if (o && o.card && G && Rx(o).goCoram && !lostAbilities(o)) b.p += Math.max(0, ...G.players.flatMap(P => P.gy.filter(c => /\bCreature\b/.test(c.card.type)).map(c => basePT(c, 'p'))));
        return b;
    };
    const dc = drawCards;
    drawCards = function (P, n, quiet) { const r = dc.apply(this, arguments); if (P && P.goLibSeen) P.hand.forEach(x => P.goLibSeen.delete(x.uid)); return r; }; // a drawn card did not go from the library to a graveyard
}
const goCoramOn = P => !!G && G.active === P.i && P.bf.some(x => Rx(x).goCoramPlay && !lostAbilities(x));
const goInAnyGy = o => G.players.some(X => X.gy.includes(o));
{
    const cao = castAsOk;
    castAsOk = function (P, o, mode) {
        if (mode === 'goCoram') return !!o && goCoramOn(P) && P.goSpellTurn !== G.turn && o.goFromLib === G.turn && goInAnyGy(o) && Rx(o).kind !== 'land';
        return cao.apply(this, arguments);
    };
    const cs = castSpell;
    castSpell = async function (P, o) {
        const viaCoram = o && o.castAs === 'goCoram';
        const r = await cs.apply(this, arguments);
        if (viaCoram && r !== false) P.goSpellTurn = G.turn;
        return r;
    };
    const el = extraLandZones;
    extraLandZones = function (P) {
        const out = el.apply(this, arguments);
        if (G && goCoramOn(P) && P.goLandTurn !== G.turn) G.players.forEach(X => X.gy.forEach(c => { if (c.goFromLib === G.turn && Rx(c).kind === 'land' && !c.token && !out.includes(c)) out.push(c); }));
        return out;
    };
    const pl = playLand;
    playLand = async function (P, o) {
        const viaCoram = o && !P.hand.includes(o) && goInAnyGy(o) && o.goFromLib === G.turn && goCoramOn(P) && P.goLandTurn !== G.turn;
        const r = await pl.apply(this, arguments);
        if (viaCoram) P.goLandTurn = G.turn;
        return r;
    };
}

// ---- Exterminator Magmarch: the permanents the spell could also target, controlled by another opponent ----
function goMagmarchItem(ctxO) { return G.stack.find(it => it.kind === 'spell' && it.o === ctxO) || null; }
function goMagmarchOptions(P, item) {
    if (!item || !item.target || !item.target.o || item.multi && ((item.multi.pre || []).filter(Boolean).length || (item.multi.list || []).length)) return [];
    const orig = item.target.o;
    if (orig.owner === P.i || /\bLand\b/.test(orig.card.type)) return [];
    const te = firstTargetEffect(item.o); if (!te) return [];
    return validTargets(item.P, te, item.o).filter(v => v.o && v.o.owner !== P.i && v.o.owner !== orig.owner && !/\bLand\b/.test(v.o.card.type) && !v.o.fdCard).map(v => v.o);
}
TRIG_FN.go_magmarchCast = (o, ctx) => !!ctx.o && ctx.P.i === o.owner && ['instant', 'sorcery'].includes(Rx(ctx.o).kind) && goMagmarchOptions(G.players[o.owner], goMagmarchItem(ctx.o)).length > 0;
Object.assign(CMD, {
    async go_magmarch(P, e, t, src) {
        const item = goMagmarchItem(G.ctxObj); const opts = goMagmarchOptions(P, item);
        if (!item || !opts.length) return; // intervening "if" (603.4): rechecked as it resolves
        const pick = goHuman(P) && opts.length > 1 ? (await pickCard(P, opts, `${src.card.name}: choose a permanent for the copy to target`, { required: true })) || opts[0] : opts.slice().sort((a, b) => permValue(b) - permValue(a))[0];
        await copySpellItem(P, item, { target: { o: pick } });
    },
    // ----- Tempt with Mayhem -----
    async go_tempt(P, e, t, src) {
        const item = t && t.item; if (!item || !G.stack.includes(item) || item.kind !== 'spell') return;
        let n = 0;
        for (const F of foes(P)) {
            if (F.out) continue;
            const targetsF = item.target && ((item.target.p === F) || (item.target.o && item.target.o.owner === F.i));
            const yes = goHuman(F) ? await askYes(F, `${src.card.name}: copy ${item.name}? (${P.name} then copies it too)`, { card: item.o.card, yes: 'Copy it', no: 'No' }) : !targetsF;
            if (!yes) continue;
            n++; await copySpellItem(F, item, { retarget: true });
        }
        for (let k = 0; k < 1 + n; k++) await copySpellItem(P, item, { retarget: true });
    }
});
Object.assign(CMD_SCORE, { go_tempt: () => 4, go_magmarch: () => 5 });
