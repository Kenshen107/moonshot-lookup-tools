// Spellslinger Duels - engine pieces for Tarkir Dragonstorm Commander round 2 (2026-12-11): Jeskai Striker and Mardu Surge. Wordings: rules/tdc2.js. CMD ids start with td_.

const tdCastN = P => (G.castBy || [])[P.i] || 0;
TRIG_FN.td_mySecondSpell = (o, ctx) => !!ctx.P && ctx.P.i === o.owner && tdCastN(ctx.P) === 2;
TRIG_FN.td_myInstantSorcery = (o, ctx) => !!ctx.P && ctx.P.i === o.owner && !!ctx.o && (Rx(ctx.o).kind === 'instant' || Rx(ctx.o).kind === 'sorcery') && (o.ctr.charge || 0) < 3;
TRIG_FN.td_mySpellWithTargets = (o, ctx) => !!ctx.P && ctx.P.i === o.owner && !!ctx.target;
TRIG_FN.td_myFirstInstantSorcery = (o, ctx) => { if (!ctx.P || ctx.P.i !== o.owner || !ctx.o || !(Rx(ctx.o).kind === 'instant' || Rx(ctx.o).kind === 'sorcery')) return false; if (ctx.P.tdFirstIS === G.turn) return false; ctx.P.tdFirstIS = G.turn; return true; };
TRIG_FN.td_selfOrCommanderAttacks = (o, ctx) => { if (!ctx.o || ctx.o.owner !== o.owner || !(ctx.o === o || ctx.o.isCommander)) return false; const k = `${G.turn}:${G.extraCombatOn ? 1 : 0}`; if (o.tdAinokKey === k) return false; o.tdAinokKey = k; return true; };
TRIG_FN.td_controlCommander = (o, ctx) => G.players[o.owner].bf.some(x => x.isCommander);
TRIG_FN.td_selfDiesTrig = (o, ctx) => ctx.o === o;
TRIG_FN.td_firstAttackThisCombat = (o, ctx) => { if (!ctx.o || ctx.o.owner !== o.owner) return false; const k = `${G.turn}:${G.extraCombatOn ? 1 : 0}`; if (o.tdWithinKey === k) return false; o.tdWithinKey = k; return true; };
TRIG_FN.td_creatureTokenLeaves = (o, ctx) => !!ctx.o && ctx.o !== o && ctx.o.token && /\bCreature\b/.test(ctx.o.card.type);
TRIG_FN.td_warriorHitsOpp = (o, ctx) => { if (!ctx.src || !hasType(ctx.src, 'Warrior') || G.players[ctx.src.owner] === undefined || ctx.src.owner !== o.owner) return false; const k = `${G.turn}:${G.tdStep || 0}`; if (o.tdMindKey === k) return false; o.tdMindKey = k; return true; };

(function () {
    const f = fire;
    fire = function (ev, ctx = {}) {
        if (G && ev === 'creatureDies') { if (!G.tdDiedN || G.tdDiedN.turn !== G.turn) G.tdDiedN = { turn: G.turn, n: 0 }; G.tdDiedN.n++; }
        if (G && ev === 'attacks' && ctx.o) {
            if (ctx.o.isCommander) G.players[ctx.o.owner].tdCmdAtk = G.turn;
            // myriad (Ironwill Forger) and mobilize (Infantry Shield)
            const o = ctx.o, P = G.players[o.owner];
            if (o.tdMyriad === G.turn && !o.token) {
                const D = o.atkTo !== undefined ? o.atkTo : G.defender;
                foes(P).filter(F => F.i !== D && !F.out).forEach(F => { const tok = tokenCopyOf(P, { ...o.card }, { tapped: true }); tok.atkTo = F.i; tok.tkw.push('haste'); G.attackers.push(tok.uid); tok.exileAtEnd = G.turn; });
            }
            const shield = allPerms().find(a => a.attachedTo === o.uid && Rx(a).tdInfantry && !lostAbilities(a));
            if (shield && !o.tdMobilizeKey) { o.tdMobilizeKey = `${G.turn}:${G.extraCombatOn ? 1 : 0}`; const n = Math.max(0, pow(o)); const D = o.atkTo !== undefined ? o.atkTo : G.defender; for (let k = 0; k < n; k++) { const card = { id: `token-${uidSeq}`, name: 'Warrior token', fullName: 'Warrior token', cost: '', cmc: 0, type: 'Token Creature — Warrior', text: '', power: '1', toughness: '1', colors: ['R'], ci: ['R'], img: null, imgS: null, legal: {} }; const tok = makeObj(card, P.i, { token: true }); tok.tapped = true; P.bf.push(tok); G.attackers.push(tok.uid); if (D !== undefined) tok.atkTo = D; tok.sacAtEnd = G.turn; } if (n) log(`${o.card.name} mobilizes ${n}.`); }
            // Curse of Opulence: whenever enchanted player is attacked
            const d = o.atkTo !== undefined ? o.atkTo : G.defender;
            if (d !== undefined && d !== null) allPerms().filter(c => Rx(c).tdCurseOpulence && c.hostPlayer === d && !lostAbilities(c)).forEach(c => {
                const key = `${G.turn}:${G.extraCombatOn ? 1 : 0}:${d}`;
                if (c.tdCurseKey !== key) { c.tdCurseKey = key; makeArtifactToken(G.players[c.owner], 'gold'); log(`${c.card.name}: ${G.players[c.owner].name} creates a Gold token.`); }
                const A = G.players[o.owner];
                if (A.i !== c.owner && !(A.tdCurseDone && A.tdCurseDone === key + ':' + c.uid)) { A.tdCurseDone = key + ':' + c.uid; makeArtifactToken(A, 'gold'); log(`${A.name} creates a Gold token (${c.card.name}).`); }
            });
        }
        return f.apply(this, arguments);
    };
    // Commander's Insignia
    const sb = staticBuffs;
    staticBuffs = function (o) {
        const b = sb.apply(this, arguments);
        if (!G || !o || !o.card || !isCreature(o)) return b;
        const X = G.players[o.owner]; if (!X) return b;
        const n = X.bf.filter(a => Rx(a).tdInsignia && !lostAbilities(a)).length;
        if (n && commanderCasts(X) > 0) { b.p += n * commanderCasts(X); b.q += n * commanderCasts(X); }
        if (allPerms().some(a => a.attachedTo === o.uid && Rx(a).tdInfantry && !lostAbilities(a))) b.kw.push('menace');
        return b;
    };
    // Kaya: twice as many tokens
    const tm = tokenMult;
    tokenMult = function (P) { return tm.apply(this, arguments) * (P.tdKayaTurn === G.turn ? 2 : 1); };
    // Neriv: play the exiled cards during a turn you attacked with a commander
    const cn = canCastNow;
    canCastNow = function (P, o) {
        if (G && P && o && o.card && o.tdNerivBy === P.i && P.exile.includes(o)) {
            if (P.tdCmdAtk !== G.turn || Rx(o).kind === 'land') return false;
            o.playUntil = G.turn; try { return cn.apply(this, arguments); } finally { o.playUntil = undefined; }
        }
        return cn.apply(this, arguments);
    };
    const el = extraLandZones;
    extraLandZones = function (P) { const out = el.apply(this, arguments); if (P.tdCmdAtk === G.turn) P.exile.filter(c => c.tdNerivBy === P.i && Rx(c).kind === 'land').forEach(c => { if (!out.includes(c)) out.push(c); }); return out; };
    // combat damage steps (Mindblade Render counts each step once)
    if (typeof combatDamage === 'function') { const dc = combatDamage; combatDamage = function () { G.tdStep = (G.tdStep || 0) + 1; return dc.apply(this, arguments); }; }
})();

Object.assign(AI_PRE, {
    td_transcendent(P) { const sp = G.stack.filter(it => it.kind === 'spell' && it.P !== P); return sp.length ? sp[sp.length - 1] : null; },
    td_flourish() { return null; },
    td_expansion(P) { const sp = G.stack.filter(it => it.kind === 'spell' && it.P === P && ['instant', 'sorcery'].includes(Rx(it.o).kind) && (it.o.card.cmc || 0) <= 4); return sp.length ? sp[sp.length - 1] : null; },
    td_forger(P) { return P.bf.filter(x => isCreature(x) && !/\bLegendary\b/.test(x.card.type)).sort((a, b) => pow(b) - pow(a))[0] || null; },
    td_eliminate(P, src) { const X = src.xVal || 0; return allPerms().filter(c => isCreature(c) && c.owner !== P.i && !has(c, 'shroud') && !has(c, 'hexproof')).sort((a, b) => creatureValue(b) - creatureValue(a)).slice(0, X); },
    td_research(P) { return P; }
});
Object.assign(PRE_CMD, {
    async td_transcendent(P, src) { const sp = G.stack.filter(it => it.kind === 'spell'); if (!sp.length) return null; const names = sp.map(it => it.name); const w = await pickWord(P, `${src.card.name}: counter target spell`, names); return sp[names.indexOf(w)] || sp[sp.length - 1]; },
    async td_expansion(P, src) { const sp = G.stack.filter(it => it.kind === 'spell' && ['instant', 'sorcery'].includes(Rx(it.o).kind) && (it.o.card.cmc || 0) <= 4); if (!sp.length) return null; const names = sp.map(it => it.name); const w = await pickWord(P, `${src.card.name}: copy target instant or sorcery spell`, names); return sp[names.indexOf(w)] || sp[0]; },
    async td_forger(P, src) { const pool = P.bf.filter(x => isCreature(x) && !/\bLegendary\b/.test(x.card.type)); return pool.length ? await pickCard(P, pool, `${src.card.name}: target nonlegendary creature you control gains myriad`) : null; },
    async td_eliminate(P, src) { const X = src.xVal || 0, out = []; const pool = allPerms().filter(c => isCreature(c) && !has(c, 'shroud') && !(has(c, 'hexproof') && c.owner !== P.i)); for (let k = 0; k < X; k++) { const left = pool.filter(c => !out.includes(c)); if (!left.length) break; const c = await pickCard(P, left, `${src.card.name}: choose target creature ${k + 1} of ${X}`, { required: true }); if (!c) break; out.push(c); } return out; }
});
Object.assign(CMD_SCORE, { td_postArm: () => 4, td_flourish: () => 9, td_research: () => 6, td_eliminate: () => 9, td_expansion: () => 7, td_transcendent: () => 0, td_kayaDouble: () => 3, td_kayaUlt: () => 8, td_ainokSac: () => 0 });
Object.assign(CMD, {
    td_alignedHeart(P, e, t, src) { addNamedCounter(src, 'rally', 1); const n = src.ctr.rally || 0; for (let k = 0; k < n; k++) { const card = { id: `token-${uidSeq}`, name: 'Monk token', fullName: 'Monk token', cost: '', cmc: 0, type: 'Token Creature — Monk', text: 'Prowess', power: '1', toughness: '1', colors: ['W'], ci: ['W'], img: null, imgS: null, legal: {} }; const tok = makeObj(card, P.i, { token: true }); P.bf.push(tok); G.lastMade = tok; fire('enters', { o: tok }); } if (n) { tokenMade(P); log(`${P.name} creates ${n} 1/1 white Monk token${n === 1 ? '' : 's'} with prowess.`); } },
    td_postCharge(P, e, t, src) { if (onBf(src.uid) && (src.ctr.charge || 0) < 3) addNamedCounter(src, 'charge', 1); },
    td_postArm(P, e, t, src) { P.tdCopyNext = G.turn; log(`${P.name}'s next instant or sorcery spell this turn will be copied.`); },
    async td_transcendent(P, e, t, src) {
        if (!src.blcWasCast && !src.castFromHand && !src.tdCast) { /* cast check below */ }
        const it0 = slPre('td_transcendent'); const it = it0 ? it0.v : AI_PRE.td_transcendent(P);
        if (!it || G.stack.indexOf(it) < 0 || it.kind !== 'spell') return;
        if (G.players.some(X => X.bf.some(x => Rx(x).spellsUncounterable && !lostAbilities(x))) || it.o.noCounter || Rx(it.o).uncounterable) { log(`${it.name} can't be countered.`); return; }
        G.stack.splice(G.stack.indexOf(it), 1);
        log(`${it.name} is countered by ${src.card.name}.`);
        const x = it.o; moveSpellCard(x, 'exile'); const X = G.players[x.owner]; pull(X.exile, x); P.exile.push(x);
        if (Rx(x).kind === 'land') return;
        const yes = P.isAI || AUTOPLAY ? true : await askYes(P, `${src.card.name}: cast ${x.card.name} without paying its mana cost?`, { card: x.card });
        if (yes) await castFreeAuto(P, x);
    },
    td_bibliophile(P, e, t, src) { const raw = G.ctxRaw || {}; const n = (raw.target ? 1 : 0) + (raw.o && raw.o.multi && raw.o.multi.list ? Math.max(0, raw.o.multi.list.length - 1) : 0); if (n > 0) drawCards(P, n); },
    async td_flourish(P, e, t, src) {
        const x = t && t.o; if (!x || !onBf(x.uid)) return;
        const F = G.players[x.owner];
        if (has(x, 'indestructible')) return;
        destroy(x, src.card.name); sba();
        if (onBf(x.uid)) return;
        const exiled = []; let hit = null;
        while (F.library.length) { const c = F.library.pop(); F.exile.push(c); exiled.push(c); if (!/\bLand\b/.test(c.card.type)) { hit = c; break; } }
        if (exiled.length) log(`${F.name} exiles ${exiled.map(c => c.card.name).join(', ')}.`);
        if (hit && Rx(hit).support !== 'none') { const yes = F.isAI || AUTOPLAY ? true : await askYes(F, `${src.card.name}: cast ${hit.card.name} without paying its mana cost?`, { card: hit.card }); if (yes) await castFreeAuto(F, hit); }
    },
    async td_baral(P, e, t, src) {
        const sp = G.ctxRaw && G.ctxRaw.o; if (!sp) return;
        const types = ['Instant', 'Sorcery'].filter(k => new RegExp(`\\b${k}\\b`).test(sp.card.type));
        const pool = P.hand.filter(c => Rx(c).kind !== 'land' && (c.card.cmc || 0) < (sp.card.cmc || 0) && types.some(k => new RegExp(`\\b${k}\\b`).test(c.card.type)) && Rx(c).support !== 'none');
        let cast = false;
        if (pool.length) { const c = P.isAI || AUTOPLAY ? pool.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] : await pickCard(P, pool, `${src.card.name}: you may cast a spell with lesser mana value that shares a type, free`, { optional: true }); if (c) { pull(P.hand, c); P.exile.push(c); cast = await castFreeAuto(P, c); if (!cast && P.exile.includes(c)) { pull(P.exile, c); P.hand.push(c); } } }
        if (!cast) {
            const card = { id: `token-ragavan-${uidSeq}`, name: 'First Mate Ragavan', fullName: 'First Mate Ragavan token', cost: '', cmc: 0, type: 'Token Legendary Creature — Monkey Pirate', text: '', power: '2', toughness: '1', colors: ['R'], ci: ['R'], img: null, imgS: null, legal: {} };
            const tok = makeObj(card, P.i, { token: true }); tok.tkw.push('haste'); P.bf.push(tok); G.lastMade = tok; fire('enters', { o: tok }); tokenMade(P); log(`${P.name} creates First Mate Ragavan.`);
        }
    },
    async td_expansion(P, e, t, src) { const pre = slPre('td_expansion'); const it = pre ? pre.v : AI_PRE.td_expansion(P); if (!it) return; await copySpellItem(P, it, { retarget: true }); },
    async td_research(P, e, t, src) {
        const X = (t && t.p) || P;
        drawCards(X, 3);
        const lands = X.hand.filter(c => /\bLand\b/.test(c.card.type));
        const disc = c => { pull(X.hand, c); X.gy.push(c); c.gyTurn = G.turn; c.discardTurn = G.turn; log(`${X.name} ${you(X) ? 'discard' : 'discards'} ${c.card.name}.`); fire('discarded', { P: X, o: c }); };
        if (X.isAI || AUTOPLAY) { if (lands.length) { disc(lands.sort((a, b) => aiKeepValue(X, a) - aiKeepValue(X, b))[0]); return; } X.hand.slice().sort((a, b) => aiKeepValue(X, a) - aiKeepValue(X, b)).slice(0, 2).forEach(disc); return; }
        if (lands.length && await askYes(X, `${src.card.name}: discard a land card instead of two cards?`, { card: src.card, yes: 'Discard a land', no: 'Discard two cards' })) { const c = lands.length === 1 ? lands[0] : await pickCard(X, lands, `${src.card.name}: discard a land card`, { required: true }); if (c) disc(c); return; }
        for (let k = 0; k < 2 && X.hand.length; k++) { const c = await pickCard(X, X.hand, `${src.card.name}: discard a card (${k + 1} of 2)`, { required: true }); if (c) disc(c); }
    },
    td_neriv(P, e, t, src) {
        const names = new Set(P.bf.filter(x => x.token).map(x => x.card.name)); const n = names.size;
        const ex = P.library.splice(-Math.min(n, P.library.length)).reverse();
        ex.forEach(c => { c.tdNerivBy = P.i; P.exile.push(c); });
        if (ex.length) log(`${P.name} exiles ${ex.map(c => c.card.name).join(', ')} (${src.card.name}).`);
    },
    td_ainok(P, e, t, src) {
        const D0 = G.defender;
        foes(P).filter(F => !F.out).forEach(F => { const card = { id: `token-${uidSeq}`, name: 'Goblin token', fullName: 'Goblin token', cost: '', cmc: 0, type: 'Token Creature — Goblin', text: '', power: '1', toughness: '1', colors: ['R'], ci: ['R'], img: null, imgS: null, legal: {} }; const tok = makeObj(card, P.i, { token: true }); tok.tapped = true; P.bf.push(tok); G.lastMade = tok; G.attackers.push(tok.uid); tok.atkTo = F.i; fire('enters', { o: tok }); log(`${P.name} creates a tapped and attacking 1/1 Goblin (attacking ${F.name}).`); });
        tokenMade(P);
    },
    td_ainokSac(P, e, t, src) { P.bf.filter(x => x.token && isCreature(x)).forEach(x => x.tkw.push('indestructible')); log('Creature tokens gain indestructible until end of turn.'); },
    td_forger(P, e, t, src) { const pre = slPre('td_forger'); const x = pre ? pre.v : AI_PRE.td_forger(P); if (x && onBf(x.uid)) { x.tdMyriad = G.turn; log(`${x.card.name} gains myriad until end of turn.`); } },
    td_devourerEnter(P, e, t, src) { const n = G.tdDiedN && G.tdDiedN.turn === G.turn ? G.tdDiedN.n : 0; if (n > 0 && onBf(src.uid)) putCounters(src, n, P); },
    td_devourerDies(P, e, t, src) { const n = Math.max(0, src.lastCounters || 0); if (n > 0) { drawCards(P, n); P.life -= n; log(`${P.name} ${you(P) ? 'lose' : 'loses'} ${n} life.`); fire('loseLife', { P, n }); sba(); } },
    td_withinRange(P, e, t, src) { foes(P).forEach(F => { const n = G.attackers.map(onBf).filter(a => a && a.owner === P.i && (a.atkTo !== undefined ? a.atkTo : G.defender) === F.i).length; if (n > 0) { F.life -= n; log(`${F.name} ${you(F) ? 'lose' : 'loses'} ${n} life (${src.card.name}).`); fire('loseLife', { P: F, n }); } }); sba(); },
    td_drover(P, e, t, src) { if (onBf(src.uid)) putCounters(src, 1, P); },
    td_eliminate(P, e, t, src) { const pre = slPre('td_eliminate'); const list = (pre ? pre.v : AI_PRE.td_eliminate(P, src)) || []; list.filter(c => c && onBf(c.uid)).forEach(c => { if (!has(c, 'indestructible')) destroy(c, src.card.name); }); sba(); },
    td_mindblade(P, e, t, src) { drawCards(P, 1); P.life -= 1; log(`${P.name} ${you(P) ? 'lose' : 'loses'} 1 life.`); fire('loseLife', { P, n: 1 }); sba(); },
    td_warboss(P, e, t, src) { const card = { id: `token-${uidSeq}`, name: 'Goblin token', fullName: 'Goblin token', cost: '', cmc: 0, type: 'Token Creature — Goblin', text: '', power: '1', toughness: '1', colors: ['R'], ci: ['R'], img: null, imgS: null, legal: {} }; const tok = makeObj(card, P.i, { token: true }); tok.tkw.push('haste'); tok.forceAtk = G.turn; P.bf.push(tok); G.lastMade = tok; fire('enters', { o: tok }); tokenMade(P); log(`${P.name} creates a 1/1 Goblin that must attack.`); },
    td_kayaDouble(P, e, t, src) { P.tdKayaTurn = G.turn; log(`Tokens ${P.name} creates this turn are doubled.`); },
    async td_kayaUlt(P, e, t, src) { let n = 0; G.players.forEach(X => { n += X.gy.length; X.exile.push(...X.gy.splice(0)); }); log(`${n} cards are exiled from all graveyards.`); if (n > 0) await applyEffect(P, { t: 'token', n, p: 1, q: 1, name: 'white Spirit', kw: ['flying'] }, null, src); }
});
