// Spellslinger Duels - Legends, batch 1 (2026-12-27). Rules pack: rules/leg1.js. Test: tests/suites/leg1.js. (Landwalk that can be blocked anyway is in canBlock, 06-engine.js.)

const lgPerms = flag => allPerms().filter(o => Rx(o)[flag] && !lostAbilities(o));
const lgColor = (o, c) => (o.card.colors || []).includes(c);
const lgOppHas = (P, c) => foes(P).some(F => !F.out && F.bf.some(x => !x.token && lgColor(x, c)));
// "becomes tapped": not every effect that taps says so, so an Aura that watches also compares its host with how it was last seen
function lgScan() {
    if (!G || !G.players || G.over) return;
    for (const w of allPerms()) {
        if (!Rx(w).lgTapAura || !w.attachedTo) continue;
        const h = onBf(w.attachedTo); if (!h) continue;
        if (w.lgSeenOn !== h.uid) { w.lgSeenOn = h.uid; w.lgSeen = !!h.tapped; continue; }
        if (!w.lgSeen && h.tapped && !lostAbilities(w)) (G.trigQ = G.trigQ || []).push({ P: G.players[w.owner], o: w, effects: Rx(w).lgTapAura === 'modal' ? [{ t: 'modal', modes: Rx(w).lgModes, n: 1 }] : [cmd(Rx(w).lgTapAura, { uid: h.uid })] });
        w.lgSeen = !!h.tapped;
    }
}

{
    const pm = permMatches;
    permMatches = function (o, f, P) {
        if (f === 'lg_blue') return lgColor(o, 'U');
        if (f === 'lg_red') return lgColor(o, 'R');
        if (f === 'lg_island') return hasType(o, 'Island');
        if (f === 'lg_mountain') return hasType(o, 'Mountain');
        if (f === 'lg_blackCreature') return isCreature(o) && lgColor(o, 'B');
        if (f === 'lg_enchanted') return isCreature(o) && allPerms().some(a => a.attachedTo === o.uid && /\bAura\b/.test(a.card.type));
        if (f === 'lg_oneOne') return isCreature(o) && pow(o) === 1 && tou(o) === 1;
        return pm.apply(this, arguments);
    };
    // Tetsuo Umezawa, Bartel Runeaxe
    const vt = validTargets;
    validTargets = function (P, e, src) {
        const out = vt.apply(this, arguments);
        return src && src.card && /\bAura\b/.test(src.card.type) && !onBf(src.uid) ? out.filter(t => !(t.o && Rx(t.o).lgNoAuraTarget && !lostAbilities(t.o))) : out;
    };
    const ca = canAttackWith;
    canAttackWith = function (o) {
        if (!ca.apply(this, arguments)) return false;
        const P = G.players[o.owner];
        if (lgPerms('lgMoat').length && !has(o, 'flying')) return false;
        if (P.bf.some(x => Rx(x).lgAkron && !lostAbilities(x)) && o.card.name !== 'Akron Legionnaire' && !/\bArtifact\b/.test(o.card.type)) return false;
        if (P.bf.some(x => Rx(x).lgEye && !lostAbilities(x)) && !hasType(o, 'Eye')) return false;
        return !allPerms().some(a => a.attachedTo === o.uid && Rx(a).lgHostNoAttack && !lostAbilities(a));
    };
    const hk = has;
    has = function (o, k) {
        if (o && G && k === 'defender' && o.lgNoDef) return false;
        if (o && G && k === 'flying' && o.lgNoFly === G.turn) return false;
        return hk.apply(this, arguments);
    };
    const bo = buffsOn;
    buffsOn = function (o) {
        const b = bo.apply(this, arguments);
        if (!G || !o || !o.card || !isCreature(o)) return b;
        const P = G.players[o.owner], R = Rx(o);
        let n = 0;
        const voices = P.bf.filter(x => Rx(x).lgVoices && !lostAbilities(x)).length;
        if (voices && !P.bf.some(x => isCreature(x) && !/\bArtifact\b/.test(x.card.type) && !lgColor(x, 'W'))) n += voices;
        if (o.card.name === 'Ivory Guardians') n += lgPerms('lgGuardians').filter(s => lgOppHas(G.players[s.owner], 'R')).length;
        if (R.lgBeasts && !lostAbilities(o) && lgOppHas(P, 'W')) n += 1;
        return n ? { ...b, p: b.p + n, q: b.q + n } : b;
    };
    const dmg = damage;
    damage = function (target, n, src) {
        if (n > 0 && G && G.inCombatDamage && G.noPrevent !== G.turn && src && src.uid !== undefined && (src.lgNoDmg === G.turn || allPerms().some(a => a.attachedTo === src.uid && Rx(a).lgHostNoDamage && !lostAbilities(a)))) {
            log(`${n} combat damage from ${src.card.name} is prevented.`); return;
        }
        return dmg.apply(this, arguments);
    };
    // Kismet: whatever enters for an opponent enters tapped (etbDue marks an arrival, see etbLate)
    const el = etbLate;
    etbLate = function (o) {
        if (o && o.etbDue && onBf(o.uid) && /\b(Artifact|Creature|Land)\b/.test(o.card.type) && lgPerms('lgKismet').some(k => k.owner !== o.owner)) o.tapped = true;
        return el.apply(this, arguments);
    };
    const fr = fire;
    fire = function () { const r = fr.apply(this, arguments); if (G && !G.over) lgScan(); return r; };
    const s0 = sba;
    sba = function () {
        if (G && !G.over) {
            lgScan();
            // the world rule (704.5k): only the newest World permanent stays
            const worlds = allPerms().filter(o => /\bWorld\b/.test(o.card.type));
            worlds.forEach(o => { if (!o.lgWorld) o.lgWorld = uidSeq++; });
            if (worlds.length > 1) {
                const keep = worlds.reduce((a, b) => (b.lgWorld > a.lgWorld ? b : a));
                worlds.filter(o => o !== keep).forEach(o => { log(`${o.card.name} goes to the graveyard (world rule: ${keep.card.name} is newer).`); dieOrLeave(o, 'gy'); });
            }
        }
        return s0.apply(this, arguments);
    };
    const ae = applyEffect;
    applyEffect = function () { return ae.apply(this, arguments).then(r => { lgScan(); return r; }); };
    const lb = leaveBattlefield;
    leaveBattlefield = function (o) {
        if (o && G && o.tapped && onBf(o.uid)) lgScan(); // tapped and gone in one step
        return lb.apply(this, arguments);
    };
    const ro = resetObj;
    resetObj = function (o) {
        if (o) { if (o.lgBase) { o.card = o.lgBase; delete o.lgBase; } delete o.lgNoDef; delete o.lgNoFly; delete o.lgNoDmg; delete o.lgSeenOn; delete o.lgWorld; }
        return ro.apply(this, arguments);
    };
    const bt = beginTurn;
    beginTurn = async function () {
        if (G) allPerms().forEach(o => { if (o.lgBase) { o.card = o.lgBase; delete o.lgBase; } });
        return bt.apply(this, arguments);
    };
    // "One or more target creatures": the targets are chosen as the spell is cast
    const pc = preChoose;
    preChoose = function (P, src, effects) {
        return (effects || []).some(e => e && e.id === 'lg_paint') ? lgPaintTargets(P, src) : pc.apply(this, arguments);
    };
}

async function lgPaintTargets(P, src) {
    const e = { t: 'cmd', id: 'lg_paint', target: 'creature' };
    const left = validTargets(P, e, src), picks = [];
    if (lea1Human(P)) {
        while (left.length) {
            const t = await pickCard(P, left.map(x => x.o), `${src.card.name}: choose a target creature (Cancel when done)`, { optional: true });
            if (!t) break;
            picks.push(t); left.splice(left.findIndex(x => x.o === t), 1);
        }
    } else picks.push(...left.filter(x => x.o.owner === P.i).map(x => x.o));
    if (!picks.length) return false;
    picks.forEach(o => fire('targeted', { o, by: P.i }));
    return { pre: [], cmd: { lg_paint: picks }, list: [] };
}
const lgKill = (o, why) => destroy(o, why);
async function lgSacLands(P, type, n, src, question) {
    const lands = P.bf.filter(x => hasType(x, type));
    if (lands.length < n) return false;
    if (lea1Human(P) && !(await askYes(P, question, { card: src.card }))) return false;
    for (let i = 0; i < n; i++) {
        const left = P.bf.filter(x => hasType(x, type));
        const x = lea1Human(P) && left.length > 1 ? (await pickCard(P, left, `${src.card.name}: sacrifice a ${type}`, { required: true })) || left[0] : left.sort((a, b) => b.tapped - a.tapped)[0];
        fire('sacrificed', { o: x }); log(`${P.name} ${you(P) ? 'sacrifice' : 'sacrifices'} ${x.card.name}.`); dieOrLeave(x, 'gy');
    }
    return true;
}

Object.assign(TRIG_FN, {
    lg_gaze: (o, ctx, tr) => {
        if (lostAbilities(o)) return false;
        const g = Rx(o).lgGaze || {};
        let others = [], want = g[tr.ev];
        if (tr.ev === 'blocked') { if (ctx.o === o) others = (G.blocks[o.uid] || []).map(onBf); }
        else if ((ctx.list || []).includes(o)) others = Object.entries(G.blocks).filter(([, bs]) => bs.includes(o.uid)).map(([a]) => onBf(Number(a)));
        if (!want) return false;
        others.filter(x => x && (want === 'any' || (want === 'nonWall' && !hasType(x, 'Wall')) || (want === 'GW' && (lgColor(x, 'G') || lgColor(x, 'W')))))
            .forEach(x => (G.trigQ = G.trigQ || []).push({ P: G.players[o.owner], o, effects: [cmd('lea_gaze', { uid: x.uid, left: x.leaLeft || 0 })] }));
        return false;
    },
    lg_toPlayer: (o, ctx) => { if (ctx.src !== o || !ctx.P) return false; o.lgHit = ctx.P.i; return true; },
    lg_enchantCast: (o, ctx) => {
        if (ctx.o && /\bEnchantment\b/.test(ctx.o.card.type) && !lostAbilities(o)) (G.trigQ = G.trigQ || []).push({ P: G.players[o.owner], o, effects: [cmd('lg_counterSpell', { uid: ctx.o.uid })] });
        return false;
    }
});

Object.assign(CMD, {
    lg_paint(P, e) {
        const picks = (G.curMulti && G.curMulti.cmd && G.curMulti.cmd.lg_paint) || [];
        picks.filter(o => onBf(o.uid)).forEach(o => { if (!o.lgBase) o.lgBase = o.card; o.card = ttMakeCard(o.card, { colors: [e.c] }); log(`${o.card.name} becomes ${COLOR_NAMES_LG[e.c]} until end of turn.`); });
        sba();
    },
    lg_cleanse() { allPerms().filter(o => isCreature(o) && lgColor(o, 'B')).forEach(o => lgKill(o, 'Cleanse')); sba(); },
    lg_acidRain() { allPerms().filter(o => hasType(o, 'Forest')).forEach(o => lgKill(o, 'Acid Rain')); sba(); },
    lg_offering(P, e, t, src) { const x = t && t.o; if (!x || !onBf(x.uid)) return; const mv = x.card.cmc || 0; lgKill(x, src.card.name); if (mv > 0) { P.life += mv; fire('gainLife', { P, n: mv }); log(`${P.name} ${you(P) ? 'gain' : 'gains'} ${mv} life.`); } sba(); },
    lg_hellfire(P, e, t, src) {
        const going = allPerms().filter(o => isCreature(o) && !lgColor(o, 'B'));
        going.forEach(o => lgKill(o, 'Hellfire'));
        const died = going.filter(o => !onBf(o.uid)).length;
        damage(P, died + 3, src); sba();
    },
    lg_jovial(P, e, t, src) { const X = t && t.p; if (X) { damage(X, 2 * X.bf.filter(o => isCreature(o) && lgColor(o, 'W')).length, src); sba(); } },
    lg_syphon(P, e, t, src) {
        let total = 0;
        G.players.filter(X => X !== P && !X.out).forEach(X => { const was = X.life; damage(X, 2, src); total += Math.max(0, was - X.life); });
        if (total) { P.life += total; fire('gainLife', { P, n: total }); log(`${P.name} ${you(P) ? 'gain' : 'gains'} ${total} life.`); }
        sba();
    },
    lg_seeker(P, e, t, src) { const X = t && t.p; if (X) { damage(X, X.hand.length, src); sba(); } },
    lg_typhoon(P, e, t, src) { foes(P).filter(F => !F.out).forEach(F => damage(F, F.bf.filter(o => hasType(o, 'Island')).length, src)); sba(); },
    lg_stormWorld(P, e, t, src) { const X = G.players[G.active]; damage(X, 4 - X.hand.length, src); sba(); },
    lg_destroy(P, e, t, src) { if (t && t.o && onBf(t.o.uid)) { lgKill(t.o, src.card.name); sba(); } },
    lg_bounce(P, e, t) { if (t && t.o && onBf(t.o.uid)) { log(`${t.o.card.name} returns to its owner's hand.`); leaveBattlefield(t.o, 'hand'); sba(); } },
    lg_wurm(P, e, t, src) { if (onBf(src.uid)) src.lgNoDef = true; },
    lg_greatDefender(P, e, t) { const x = t && t.o; if (x && onBf(x.uid)) { x.tq += x.card.cmc || 0; log(`${x.card.name} gets +0/+${x.card.cmc || 0} until end of turn.`); } },
    lg_poison(P, e, t, src) { const X = G.players[src.lgHit]; if (X && !X.out) { X.poison += 1; log(`${X.name} ${you(X) ? 'get' : 'gets'} a poison counter.`); sba(); } },
    lg_intervene(P, e, t, src) {
        if (!onBf(src.uid) || !(src.ctr.intervention > 0)) return;
        src.ctr.intervention--; log(`${src.card.name}: ${src.ctr.intervention} intervention counter${src.ctr.intervention === 1 ? '' : 's'} left.`);
        if (!src.ctr.intervention && Rx(src).lgDraw) (G.trigQ = G.trigQ || []).push({ P, o: src, effects: [cmd('lg_draw')] });
    },
    lg_draw() { log('The game is a draw.'); endGame(null, 'Divine Intervention'); },
    lg_sanctuary() { const X = G.players[G.active]; if (X && X.bf.some(o => hasType(o, 'Plains'))) { X.life += 1; fire('gainLife', { P: X, n: 1 }); log(`${X.name} ${you(X) ? 'gain' : 'gains'} 1 life.`); } },
    async lg_counterSpell(P, e, t, src) { const item = G.stack.find(i => i.o && i.o.uid === e.uid); if (item) await applyEffect(P, { t: 'counter', target: 'spell' }, { item }, src); },
    async lg_horror(P, e, t, src) {
        if (!onBf(src.uid)) return;
        if (await lea1Upkeep(P, src, '{3}{B}{B}{B}', `Pay {3}{B}{B}{B} to keep ${src.card.name}?`)) return;
        lgKill(src, src.card.name);
        if (!onBf(src.uid)) damage(P, 7, src);
        sba();
    },
    async lg_moldDemon(P, e, t, src) {
        if (!onBf(src.uid)) return;
        if (await lgSacLands(P, 'Swamp', 2, src, `Sacrifice two Swamps to keep ${src.card.name}?`)) return;
        fire('sacrificed', { o: src }); log(`${src.card.name} is sacrificed.`); dieOrLeave(src, 'gy'); sba();
    },
    async lg_elderSpawn(P, e, t, src) {
        if (await lgSacLands(P, 'Island', 1, src, `Sacrifice an Island to keep ${src.card.name}?`)) return;
        if (onBf(src.uid)) { fire('sacrificed', { o: src }); log(`${src.card.name} is sacrificed.`); dieOrLeave(src, 'gy'); }
        damage(P, 6, src); sba();
    },
    lg_blight(P, e) { const h = onBf(e.uid); if (h) { lgKill(h, 'Blight'); sba(); } },
    lg_mirror(P, e, t) {
        const X = t && t.p; if (!X) return;
        const a = P.life, b = X.life; P.life = b; X.life = a;
        if (b > a) fire('gainLife', { P, n: b - a }); if (a > b) fire('gainLife', { P: X, n: a - b });
        log(`${P.name} and ${X.name} exchange life totals.`); sba();
    },
    lg_chisel(P, e, t, src) { const n = Math.max(0, src.lgSacTou || 0); if (n) { P.life += n; fire('gainLife', { P, n }); log(`${P.name} ${you(P) ? 'gain' : 'gains'} ${n} life.`); } },
    lg_boris(P) {
        const c = { id: `token-${uidSeq}`, name: 'Minor Demon', fullName: 'Minor Demon (token)', type: 'Token Creature — Demon', text: '', power: '1', toughness: '1', colors: ['B', 'R'], cmc: 0, cost: '' };
        putOntoBattlefield(P, makeObj(c, P.i, { token: true }), false); sba();
    },
    lg_noDamage(P, e, t) { const x = t && t.o; if (x && onBf(x.uid)) { x.lgNoDmg = G.turn; log(`${x.card.name} deals no combat damage this turn.`); } },
    lg_ground(P, e, t) { const x = t && t.o; if (x && onBf(x.uid)) { x.lgNoFly = G.turn; log(`${x.card.name} loses flying until end of turn.`); } },
    lg_haven(P, e, t) { const x = t && t.o; if (x && onBf(x.uid) && pow(x) === 1 && tou(x) === 1) { x.tp += 1; x.tq += 2; } },
    lg_psionic(P, e, t, src) { if (t && (t.p || onBf(t.o.uid))) damage(t.p || t.o, 2, src); if (onBf(src.uid)) damage(src, 3, src); sba(); },
    lg_switch(P, e, t) { const x = t && t.o; if (x && onBf(x.uid)) { x.whoSwitch = x.whoSwitch === G.turn ? 0 : G.turn; log(`${x.card.name}'s power and toughness are switched.`); sba(); } },
});
const COLOR_NAMES_LG = { W: 'white', U: 'blue', B: 'black', R: 'red', G: 'green' };
Object.assign(CMD_SCORE, { lg_paint: () => -100, lg_mirror: () => -100, lg_chisel: () => -100, lg_ground: () => -100, lg_haven: () => -100, lg_noDamage: () => -100, lg_psionic: () => -100, lg_boris: () => 4 });
