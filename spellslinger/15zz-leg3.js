// Spellslinger Duels - Legends, batch 3 (2026-12-27). Rules pack: rules/leg3.js. Test: tests/suites/leg3.js. Uses helpers from 15zz-leg1.js and 15zz-leg2.js.

const lg3Perm = flag => allPerms().filter(o => Rx(o)[flag] && !lostAbilities(o));
const lg3On = flag => allPerms().some(o => Rx(o)[flag] && !lostAbilities(o));
const lg3Legend = o => /\bLegendary\b/.test(o.card.type);
const lg3Color = async (P, src, title) => {
    const names = [['White', 'W'], ['Blue', 'U'], ['Black', 'B'], ['Red', 'R'], ['Green', 'G']];
    if (!lea1Human(P)) return 'U';
    const i = await askMode(P, title, names.map(n => n[0]));
    return names[i < 0 ? 0 : i][1];
};
const lg3Token = (P, name, type, p, q, colors, text) => tokenCopyOf(P, { id: `token-${uidSeq}`, name, fullName: `${name} (token)`, type, text: text || '', power: String(p), toughness: String(q), colors, cmc: 0, cost: '' });
const lg3Random = list => list[rand(list.length)];
const lg3Legendary = P => P.bf.some(l => /\bLand\b/.test(l.card.type) && lg3Legend(l));

// ---- "bands with other": which qualities a creature has and belongs to ----
const LG3_BANDS = {
    legendary: { fits: o => lg3Legend(o), has: o => o.lgNoBandOther !== G.turn && o.lgNoBand !== G.turn && lg3Legend(o) && G.players[o.owner].bf.some(l => Rx(l).lgBandLand && !lostAbilities(l) && lgColor(o, Rx(l).lgBandLand)) },
    wolves: { fits: o => o.card.name === 'Wolves of the Hunt', has: o => o.lgNoBandOther !== G.turn && o.lgNoBand !== G.turn && !!Rx(o).lgBandsOther && !lostAbilities(o) }
};
// can this group be one band through a "bands with other" ability? (all of the quality, at least one with the ability)
const lg3Group = list => Object.values(LG3_BANDS).some(b => list.every(b.fits) && list.some(b.has));
// does this group give its controller the damage division? (two or more of the quality, one with the ability)
const lg3Divides = list => Object.values(LG3_BANDS).some(b => { const q = list.filter(b.fits); return q.length >= 2 && q.some(b.has); });

{
    // Bands with other: forming the band
    const d0 = declareAttackers;
    declareAttackers = function (P, list) {
        // Caverns of Despair, Arboria and "can't attack" restrictions on the whole declaration
        list = lg3AttackFilter(P, list);
        const r = d0.call(this, P, list);
        const atk = (G.attackers || []).map(onBf).filter(Boolean);
        atk.forEach(o => { o.lgAttacked = G.turn; });
        if (!lea6Human(P)) for (const b of Object.values(LG3_BANDS)) {
            const group = atk.filter(o => !o.bandId && b.fits(o));
            if (group.length > 1 && group.some(b.has)) lea6Band(group);
        }
        // Johan: attacking doesn't tap them
        const J = G.lgJohan;
        if (J && J.turn === G.turn && J.seat === P.i) { const j = onBf(J.uid); if (j && !j.tapped) atk.forEach(o => { o.tapped = false; }); }
        return r;
    };
    const e0 = exertChoices;
    exertChoices = async function (P, list) {
        const r = await e0.apply(this, arguments);
        if (lea6Human(P)) for (const b of Object.values(LG3_BANDS)) {
            let pool = (G.attackers || []).map(onBf).filter(o => o && !o.bandId && b.fits(o));
            while (pool.length > 1) {
                const first = pool.find(b.has); if (!first) break;
                pool = pool.filter(x => x !== first);
                if (!(await askYes(P, `Attack with ${first.card.name} in a band?`, { card: first.card, yes: 'Form a band', no: 'Attack alone' }))) continue;
                const band = [first];
                while (pool.length) { const c = await pickCard(P, pool, `${first.card.name}'s band: add a creature (skip to finish)`, {}); if (!c) break; band.push(c); pool = pool.filter(x => x !== c); }
                if (band.length > 1) lea6Band(band);
            }
        }
        return r;
    };
    const bc = bandChoices;
    bandChoices = async function () {
        await bc.apply(this, arguments);
        if (!G.attackers || !G.attackers.length) return;
        for (const atk of lea6Atk()) {
            const blks = lea6Blockers(atk);
            if (!G.bandDmg[atk.uid] && blks.length > 1 && lg3Divides(blks) && !has(atk, 'trample') && cdmgOf(atk) > 0) {
                const D = G.players[blks[0].owner], dmg = cdmgOf(atk);
                const r = lea6Human(D) ? await lea6Divide(D, atk, blks, dmg, 'the defending player divides it') : lea6AiDivide(atk, blks, dmg, true);
                if (r) G.bandDmg[atk.uid] = { total: dmg, list: r };
            }
            for (const b of blks) {
                const as = lea6BlockedBy(b);
                if (!G.bandDmg[b.uid] && as.length > 1 && lg3Divides(as) && cdmgOf(b) > 0) {
                    const A = G.players[as[0].owner], dmg = cdmgOf(b);
                    const r = lea6Human(A) ? await lea6Divide(A, b, as, dmg, 'the attacking player divides it') : lea6AiDivide(b, as, dmg, false);
                    if (r) G.bandDmg[b.uid] = { total: dmg, list: r };
                }
            }
        }
    };
    // Caverns of Despair: two blockers in all
    const fm = fixMenace;
    fixMenace = function () {
        if (lg3On('lgDespairB')) {
            const used = [...new Set(Object.values(G.blocks).flat())];
            if (used.length > 2) {
                const keep = used.slice(0, 2);
                for (const a of Object.keys(G.blocks)) { G.blocks[a] = G.blocks[a].filter(u => keep.includes(u)); if (!G.blocks[a].length) delete G.blocks[a]; }
                log('Caverns of Despair: only two creatures can block.');
            }
        }
        // Marble Priest: every Wall able to block it does
        for (const u of G.attackers || []) {
            const a = onBf(u); if (!a || !Rx(a).lgWallLure || lostAbilities(a)) continue;
            const D = G.players.length > 2 ? G.players[a.atkTo ?? G.defender] : opp(G.players[a.owner]);
            for (const w of D.bf.filter(x => isCreature(x) && hasType(x, 'Wall') && canBlock(x, a))) {
                if (Object.values(G.blocks).some(bs => bs.includes(w.uid))) continue;
                if (lg3On('lgDespairB') && new Set(Object.values(G.blocks).flat()).size >= 2) break;
                (G.blocks[u] = G.blocks[u] || []).push(w.uid);
            }
        }
        return fm.apply(this, arguments);
    };

    const ca = canAttackWith;
    canAttackWith = function (o) {
        if (!ca.apply(this, arguments)) return false;
        if (!G) return true;
        const P = G.players[o.owner];
        if (o.lgNoAtkTurn === G.turn) return false;
        if (G.lgJohan && G.lgJohan.turn === G.turn && G.lgJohan.uid === o.uid) return false;
        if (Rx(o).lgTurtle && !lostAbilities(o) && P.lgLastTurn && o.lgAttacked === P.lgLastTurn) return false;
        if (lg3On('lgArboria') && foes(P).every(F => F.out || !F.lgBusy)) return false;
        return true;
    };
    const cb = canBlock;
    canBlock = function (b, atk) {
        if (atk && Rx(atk).lgLegendWalk && !lostAbilities(atk) && atk.lgNoWalk !== G.turn && lg3Legendary(G.players[b.owner]) && !allPerms().some(x => Rx(x).lgWalkOff && Rx(x).lgWalkOff.includes('legendary landwalk'))) return false;
        return cb.apply(this, arguments);
    };
    const has0 = has;
    has = function (o, k) {
        if (o && G) {
            if (k === 'flying' && lg3On('lgGravity')) return false;
            if (o.lgNoWalk === G.turn && /walk$/.test(k)) return false;
            if (k === 'first strike' && o.lgNoFirst === G.turn) return false;
            if (k === 'swampwalk' && o.lgNoSwalk === G.turn) return false;
            if (k === 'banding' && o.lgNoBand === G.turn) return false;
            if (k === 'flying' && o.lgWings) return true;
            if (o.lgGift && o.lgGift === k) return true;
            if (k === 'nountap') {
                if (lg3Legend(o) && isCreature(o) && lg3On('lgArena')) return true;
                if (lgAurasOn(o).some(a => Rx(a).lgCocoon && a.ctr.pupa > 0 && a.owner === o.owner)) return true;
            }
        }
        return has0.apply(this, arguments);
    };
    const bo = buffsOn;
    buffsOn = function (o) {
        const b = bo.apply(this, arguments);
        if (!G || !o || !o.card || !isCreature(o)) return b;
        const P = G.players[o.owner]; let p = 0, q = 0;
        if (!o.tapped && !(G.attackers || []).includes(o.uid)) q += 2 * P.bf.filter(x => Rx(x).lgArcades && !lostAbilities(x)).length;
        if (o.card.name === 'Kobolds of Kher Keep') { const n = P.bf.filter(x => Rx(x).lgKoboldLord && !lostAbilities(x)).length; p += 2 * n; q += 2 * n; }
        return p || q ? { ...b, p: b.p + p, q: b.q + q } : b;
    };
    // Living Plane: every land is a 1/1 creature
    const land = leaLandCreature;
    leaLandCreature = function (o) { return (!!G && !!o.uid && /\bLand\b/.test(o.card.type) && lg3On('lgLivingPlane')) || land.apply(this, arguments); };
    const ma = manaOf;
    manaOf = function (o) {
        const m = ma.apply(this, arguments);
        if (m && o.lgGray && m.colors && m.colors.includes('W')) return { ...m, colors: [...new Set(m.colors.map(c => (c === 'W' ? 'C' : c)))] };
        return m;
    };
    const co = costOf;
    costOf = function (P, o) {
        let c = co.apply(this, arguments);
        if (!c || !G) return c;
        if (/\b(Instant|Enchantment)\b/.test(o.card.type)) { const n = P.bf.filter(x => Rx(x).lgManaMatrix && !lostAbilities(x)).length; if (n) c = { ...c, generic: Math.max(0, (c.generic || 0) - 2 * n) }; }
        // North Star: used by the first spell that needs it
        if (P.lgStar === G.turn && !planPayment(P, c)) {
            const colored = ['W', 'U', 'B', 'R', 'G', 'C'].reduce((s, k) => s + (c[k] || 0), 0);
            const any = { ...c, generic: (c.generic || 0) + colored + (c.hy || []).length + (c.two || []).length, W: 0, U: 0, B: 0, R: 0, G: 0, C: 0, hy: null, two: null, lgStar: true };
            if (planPayment(P, any)) return any;
        }
        return c;
    };
    const pf = payFor;
    payFor = function (P, o) {
        const star = G && P.lgStar === G.turn && costOf(P, o).lgStar;
        const r = pf.apply(this, arguments);
        if (star && r !== false) { delete P.lgStar; log('North Star: mana of any type paid for this spell.'); }
        return r;
    };
    const ac = actCost;
    actCost = function (o, a) { const c = ac.apply(this, arguments); return a && a.lgDoll ? { ...(c || parseCost('{0}')), generic: 2 * ((o.ctr && o.ctr.pin) || 0) } : c; };
    const cv = canActivate;
    canActivate = function (P, o, a) {
        if (a.lgEdge && !P.hand.length) return false;
        if (a.lgDream && !(o.ctr.dream > 0)) return false;
        if (a.lgHatch && !((o.ctr.hatchling || 0) >= a.lgHatch)) return false;
        if (a.lgBeforeDamage && (G.lgDamaged === G.turn)) return false;
        if (a.lgMyTurn && G.active !== P.i) return false;
        if (a.lgUpkeepOnly && !(G.active === P.i && G.phase === 'upkeep')) return false;
        if (a.lgAnyUpkeep && G.phase !== 'upkeep') return false;
        if (a.lgFightOnly && !((G.blocks[o.uid] || []).length || Object.values(G.blocks).some(bs => bs.includes(o.uid)))) return false;
        if (a.lgMatrix && !(o.ctr.matrix > 0)) return false;
        return cv.apply(this, arguments);
    };
    const ao = actsOf;
    actsOf = function (o) {
        const out = ao.apply(this, arguments);
        return o.lgMatrix && onBf(o.uid) && !lostAbilities(o) ? [...out, LG3_MATRIX_ACT] : out;
    };
    const act0 = activate;
    activate = async function (P, o, a, presetTarget, presetX) {
        if (a.lgEdge) {
            if (!canActivate(P, o, a)) return false;
            const lands = P.hand.filter(c => Rx(c).kind === 'land');
            const d = lea1Human(P) ? await pickCard(P, P.hand, `${o.card.name}: discard a card`) : lands[0] || P.hand.slice().sort((x, y) => aiKeepValue(P, x) - aiKeepValue(P, y))[0];
            if (!d) return false;
            const fx = [cmd('lg_edge', { target: 'any', lgNoCreature: true, good: false, land: Rx(d).kind === 'land' })];
            const ok = await act0.call(this, P, o, { ...a, lgEdge: false, effects: fx }, presetTarget, presetX);
            if (ok !== false) { pull(P.hand, d); P.gy.push(d); d.discardTurn = G.turn; noteDiscard(P, 1); fire('discarded', { P, o: d }); log(`${P.name} ${you(P) ? 'discard' : 'discards'} ${d.card.name}.`); }
            return ok;
        }
        if (a.lgSword) {
            if (!canActivate(P, o, a)) return false;
            let pool = P.bf.filter(x => isCreature(x) && x !== o), chosen = [];
            if (lea1Human(P)) while (pool.length) { const c = await pickCard(P, pool, `${o.card.name}: also sacrifice which creature? (skip to finish)`, { optional: true }); if (!c) break; chosen.push(c); pool = pool.filter(x => x !== c); }
            else chosen = pool.filter(x => pow(x) > 0);
            // the creatures are part of the cost: they go when the Sword is sacrificed for it (below, in leaveBattlefield)
            const list = chosen.filter(c => onBf(c.uid));
            const fx = [cmd('lg_sword', { target: 'any', good: false, x: list.reduce((n, c) => n + Math.max(0, pow(c)), 0), cards: [o, ...list] })];
            G.lgSwordPay = { uid: o.uid, list };
            const ok = await act0.call(this, P, o, { ...a, lgSword: false, effects: fx }, presetTarget, presetX);
            delete G.lgSwordPay;
            return ok;
        }
        if (a.lgDream || a.lgMatrix || a.lgHatch) {
            if (!canActivate(P, o, a)) return false;
            const ok = await act0.apply(this, arguments);
            if (ok !== false) { if (a.lgDream) o.ctr.dream--; if (a.lgMatrix) o.ctr.matrix--; renderGame(); }
            return ok;
        }
        return act0.apply(this, arguments);
    };
    const dmg = damage;
    damage = function (target, n, src) {
        if (!(n > 0) || !G) return dmg.apply(this, arguments);
        const c = target.card && target.uid !== undefined ? target : null, s = src && src.uid !== undefined ? src : null;
        const stopped = why => { log(`${n} damage to ${c ? c.card.name : target.name} is prevented (${why}).`); };
        const canStop = G.noPrevent !== G.turn;
        if (G.inCombatDamage) G.lgDamaged = G.turn;
        if (!c && s && target.lgPentacle) {
            const i = target.lgPentacle.findIndex(x => x.turn === G.turn && x.src === s.uid);
            if (i >= 0) { const w = target.lgPentacle.splice(i, 1)[0], body = onBf(w.to); if (body) { log(`Nova Pentacle: the damage goes to ${body.card.name}.`); return damage(body, n, src); } }
        }
        if (canStop && s) {
            if (s.lgMute === G.turn) return stopped('Kry Shield');
            if (c && Rx(c).lgPriest && !lostAbilities(c) && G.inCombatDamage && isCreature(s) && hasType(s, 'Wall')) return stopped(c.card.name);
            if (c && Rx(c).lgHorse && !lostAbilities(c) && !onBf(s.uid) && (G.lgAimed || []).includes(c.uid) && G.players[c.owner].bf.some(x => x !== c && isCreature(x))) return stopped(c.card.name);
            if (!c && target.lgCarpet === G.turn && (G.attackers || []).includes(s.uid) && !has(s, 'flying')) return stopped("Al-abara's Carpet");
            if (!c && n > 2 && s.card && /\b(Instant|Sorcery)\b/.test(s.card.type) && target.bf.some(x => Rx(x).lgForethought && !lostAbilities(x))) { log('Forethought Amulet: the damage becomes 2.'); n = 2; }
        }
        const was = c ? c.dmg : target.life;
        const r = dmg.call(this, target, n, src);
        const dealt = c ? c.dmg - was : was - target.life;
        if (dealt > 0 && s) {
            if (!c) {
                if (s.card && isCreature(s) && target.i !== s.owner) s.lgHitOpp = G.turn;
                else if (target.i !== s.owner) s.lgHitOpp = G.turn;
                if (Rx(s).lgVenom && !lostAbilities(s)) lgPush(G.players[s.owner], s, 'lg_venom', { who: target.i });
            }
            if (c && s.card && s.card.name === 'Blazing Effigy' && s !== c && Rx(c).lgEffigy) { const rec = (c.lgFed && c.lgFed.turn === G.turn) ? c.lgFed : (c.lgFed = { turn: G.turn, n: 0 }); rec.n += dealt; }
            const spell = (G.lgSorceries || []).find(x => x.turn === G.turn && x.uid === s.uid);
            if (spell) spell.dmg += dealt;
        }
        return r;
    };
    // who cast which sorcery, instants counted, who did something during their own turn
    const fr = fire;
    fire = function (ev, ctx) {
        const r = fr.apply(this, arguments);
        if (!G || G.over) return r;
        if (ev === 'cast' && ctx && ctx.o) {
            if (/\bSorcery\b/.test(ctx.o.card.type)) (G.lgSorceries = (G.lgSorceries || []).filter(x => x.turn === G.turn)).push({ turn: G.turn, uid: ctx.o.uid, by: ctx.P.i, dmg: 0, name: ctx.o.card.name });
            if (G.active === ctx.P.i) ctx.P.lgBusyNow = true;
        }
        if (ev === 'enters' && ctx && ctx.o && !ctx.o.token && G.active === ctx.o.owner) G.players[ctx.o.owner].lgBusyNow = true;
        if (ev === 'upkeep') lg3Upkeep();
        return r;
    };
    const pl = playLand;
    playLand = function (P) { if (G && P && G.active === P.i) P.lgBusyNow = true; return pl.apply(this, arguments); };
    const bt = beginTurn;
    beginTurn = function () {
        if (G && !G.over) {
            // the turn that is ending, for its player
            const was = G.players[G.active];
            if (was && G.turn > 0) { was.lgBusy = !!was.lgBusyNow; was.lgLastTurn = G.turn; was.lgBusyNow = false; }
        }
        return bt.apply(this, arguments);
    };
    const lua = lea1UntapLocks;
    lea1UntapLocks = async function (P) {
        // at the start of P's untap step
        for (const o of P.bf) {
            o.lgStartUntapped = !o.tapped;
            if (o.lgDustPending) { delete o.lgDustPending; o.lgNoAtkTurn = G.turn; }
        }
        for (const c of P.hand) if (c.lgHeld) { delete c.lgHeld; delete c.revealedTo; }
        const held = await lua.apply(this, arguments);
        for (const o of P.bf) if (!o.tapped) continue; else if (Rx(o).lgMayKeep && lea1Human(P) && allPerms().some(x => x.arnHeld && x.arnHeld.src === o.uid)) { if (await askYes(P, `Keep ${o.card.name} tapped (and keep what it holds)?`, { card: o.card, yes: 'Keep tapped', no: 'Untap' })) held.add(o); } else if (Rx(o).lgMayKeep && allPerms().some(x => x.arnHeld && x.arnHeld.src === o.uid)) held.add(o);
        return held;
    };
    const ho = arnHeldOk;
    arnHeldOk = function (x) {
        if (x.arnHeld && x.arnHeld.how === 'lgHold') { const s = onBf(x.arnHeld.src); return !!s && s.owner === x.arnHeld.by && s.tapped; }
        return ho.apply(this, arguments);
    };
    const cc = canCastNow;
    canCastNow = function (P, o) {
        if (o && o.lgHeld && P.hand.includes(o)) return false;
        if (o && o.card) {
            const R = Rx(o);
            if (R.lgAfterCombat && !(G.phase === 'main2' || G.phase === 'end' || (G.combatFired && G.phase === 'main1'))) return false;
        }
        return cc.apply(this, arguments);
    };
    const pld = playLand;
    playLand = function (P, o) { if (o && o.lgHeld) return false; return pld.apply(this, arguments); };
    const anc = addNamedCounter;
    addNamedCounter = function (o, kind, n) { if (kind === 'dream' && o && Rx(o).lgDreamCap) n = Math.min(n, 7 - (o.ctr.dream || 0)); if (kind === 'dream' && n <= 0) return; return anc.call(this, o, kind, n); };
    const lb = leaveBattlefield;
    leaveBattlefield = function (o, zone) {
        if (!o || !G || !onBf(o.uid)) return lb.apply(this, arguments);
        const R = Rx(o), owner = o.owner;
        if (R.lgPhoenix && zone === 'gy' && !lostAbilities(o) && !o.token) {
            const r = lb.call(this, o, 'hand'); o.lgHeld = true; o.revealedTo = { seats: 'all' };
            log(`${o.card.name} returns to its owner's hand instead of dying.`); return r;
        }
        if (R.lgEffigy) o.lgFedLKI = o.lgFed && o.lgFed.turn === G.turn ? o.lgFed.n : 0;
        const reinc = zone === 'gy' && o.lgReinc && o.lgReinc.turn === G.turn ? o.lgReinc.by.slice() : [];
        const twin = o.lgTwin, parent = o.lgParent, sand = R.lgSandLord, box = o.lgVault;
        const sword = G.lgSwordPay && G.lgSwordPay.uid === o.uid ? G.lgSwordPay.list : null;
        const r = lb.apply(this, arguments);
        if (sword) { delete G.lgSwordPay; sword.filter(x => onBf(x.uid)).forEach(lgSac); }
        reinc.forEach(seat => lgPush(G.players[seat], o, 'lg_reincReturn', { owner: o.realOwner ?? owner }));
        if (twin) lgPush(G.players[owner], o, 'lg_twinGone', { uid: twin });
        if (parent) lgPush(G.players[parent.seat], parent.o, 'lg_twinDied', { life: parent.life });
        if (sand) lgPush(G.players[owner], o, 'lg_sandExile');
        if (box && box.length) lgPush(G.players[owner], o, 'lg_vaultSpill', { cards: box });
        return r;
    };
    const ro = resetObj;
    resetObj = function (o) {
        if (o) for (const k of ['lgNoAtkTurn', 'lgDustPending', 'lgNoWalk', 'lgNoFirst', 'lgNoSwalk', 'lgNoBand', 'lgNoBandOther', 'lgMute', 'lgWings', 'lgGift', 'lgRampage3', 'lgGray', 'lgMatrix', 'lgAttacked', 'lgTwin', 'lgParent', 'lgReinc', 'lgHitOpp', 'lgFed', 'lgVault', 'lgHalf', 'lgWoodN']) delete o[k];
        return ro.apply(this, arguments);
    };
    const s0 = sba;
    sba = function () {
        // Halfdane: a shape taken in an earlier upkeep ends when a later upkeep ends
        if (G && !G.over && G.phase !== 'upkeep') for (const o of allPerms()) if (o.lgHalf && o.lgHalf.over) { delete o.baseForever; delete o.lgBase02; delete o.lgHalf; }
        return s0.apply(this, arguments);
    };
    const vt = validTargets;
    validTargets = function (P, e, src) {
        let out = vt.apply(this, arguments);
        if (e && e.lgNoCreature) out = out.filter(t => !t.o || isPlaneswalker(t.o));
        if (e && e.id === 'lg_avoid') out = out.filter(t => { const it = t.item || t; return it.kind === 'spell' && (/\bInstant\b/.test(it.o.card.type) || /\bAura\b/.test(it.o.card.type)) && lg3Aimed(it).some(x => onBf(x.uid) && x.owner === P.i); });
        if (e && e.id === 'lg_sentinel' && src) out = out.filter(t => t.o && ((G.blocks[src.uid] || []).includes(t.o.uid) || (G.blocks[t.o.uid] || []).includes(src.uid)));
        return out;
    };
    const pm = permMatches;
    permMatches = function (o, f, P) {
        if (f === 'lg_any') return true;
        if (f === 'lg_blockingWall') return isCreature(o) && hasType(o, 'Wall') && Object.values(G.blocks).some(bs => bs.includes(o.uid));
        if (f === 'lg_oppArtifact') return /\bArtifact\b/.test(o.card.type) && !!P && o.owner !== P.i;
        if (f === 'lg_plains') return /\bLand\b/.test(o.card.type) && hasType(o, 'Plains');
        if (f === 'lg_legend') return isCreature(o) && lg3Legend(o);
        return pm.apply(this, arguments);
    };
    const sm = stackMatches;
    stackMatches = function (it, f) { return f === 'lg_artAbility' ? !!it.ability && !!it.o && /\bArtifact\b/.test(it.o.card.type) : sm.apply(this, arguments); };
    const pc = preChoose;
    preChoose = function (P, src, effects) {
        const id = (effects || []).map(e => e && e.id).find(i => i === 'lg_winter' || i === 'lg_gauntlets' || i === 'lg_pentacle' || i === 'lg_halfdane');
        if (id === 'lg_winter') return lg3WinterTargets(P, src);
        if (id === 'lg_gauntlets') return lg3Gauntlets(P, src);
        if (id === 'lg_pentacle') return lg3PentacleTarget(P, src);
        if (id === 'lg_halfdane') return lg3HalfTarget(P, src);
        return pc.apply(this, arguments);
    };
    // Wood Elemental: the Forests go as it arrives
    const el = etbLate;
    etbLate = function (o) {
        if (o && o.etbDue && onBf(o.uid) && Rx(o).lgWood) lg3Wood(o);
        return el.apply(this, arguments);
    };
}
// what a spell on the stack targets
function lg3Aimed(it) {
    const out = [];
    if (it.target && it.target.o) out.push(it.target.o);
    const m = it.multi || (it.o && it.o.multi);
    if (m) { (m.list || []).forEach(x => x && out.push(x.o || x)); (m.tg || []).forEach(x => x && x.o && out.push(x.o)); }
    return out.filter(x => x && x.uid !== undefined);
}
// the person picks the Forests in the same moment the card arrives (it waits in a queue the rest of the arrival drains)
function lg3Wood(o) {
    const P = G.players[o.owner], forests = P.bf.filter(x => x !== o && !x.tapped && hasType(x, 'Forest'));
    const take = list => { list.filter(x => onBf(x.uid)).forEach(lgSac); o.lgWoodN = list.length; permVer++; };
    if (!lea1Human(P) || !forests.length) { take(forests.slice(0, Math.max(0, forests.length - 2))); return; }
    G.lgWoodWait = (G.lgWoodWait || 0) + 1;
    (async () => {
        let pool = forests.slice(); const chosen = [];
        while (pool.length) { const c = await pickCard(P, pool, `${o.card.name}: sacrifice which Forest? (${chosen.length} so far, skip to finish)`, { optional: true }); if (!c) break; chosen.push(c); pool = pool.filter(x => x !== c); }
        take(chosen); G.lgWoodWait--; sba(); renderGame();
    })();
}
COUNT_EXTRA.push([/^lgWood$/, () => o => o.lgWoodN || 0]);
// the state check waits while a person is still picking Forests (the choice is part of arriving)
{ const s1 = sba; sba = function () { if (G && G.lgWoodWait) return; return s1.apply(this, arguments); }; }
function lg3AttackFilter(P, list) {
    let out = list.slice();
    if (lg3On('lgArboria')) out = out.filter(o => { const F = G.players.length > 2 ? G.players[o.atkTo ?? G.defender] : opp(P); return !!(F && F.lgBusy); });
    if (lg3On('lgDespairA') && out.length > 2) { out = out.slice(0, 2); log('Caverns of Despair: only two creatures can attack.'); }
    return out;
}
async function lg3WinterTargets(P, src) {
    const n = src.xVal || 0, left = validTargets(P, { t: 'cmd', id: 'lg_winter', target: 'creature' }, src).map(t => t.o), picks = [];
    while (picks.length < n && left.length) {
        const x = lea1Human(P) ? await pickCard(P, left, `${src.card.name}: target creature ${picks.length + 1} of ${n}`, { optional: true }) : left.filter(o => o.owner !== P.i).sort((a, b) => permValue(b) - permValue(a))[0];
        if (!x) break;
        picks.push(x); pull(left, x);
    }
    picks.forEach(o => fire('targeted', { o, by: P.i }));
    return { pre: [], cmd: { lg_winter: picks }, list: [] };
}
async function lg3Gauntlets(P, src) {
    const kinds = o => ['Artifact', 'Creature', 'Land'].filter(k => new RegExp(`\\b${k}\\b`).test(o.card.type));
    const open = (o, mine) => !has(o, 'shroud') && !(has(o, 'hexproof') && !mine) && !protFrom(o, src) && kinds(o).length;
    const theirs = foes(P).flatMap(F => F.bf).filter(o => open(o, false));
    const mine = P.bf.filter(o => o !== src && open(o, true) && theirs.some(t => kinds(t).some(k => kinds(o).includes(k))));
    if (!mine.length) return false;
    const a = await lgOne(P, mine, `${src.card.name}: give up which of yours?`, (x, y) => permValue(x) - permValue(y));
    const b = await lgOne(P, theirs.filter(t => kinds(t).some(k => kinds(a).includes(k))), `${src.card.name}: take which of theirs?`);
    [a, b].forEach(o => fire('targeted', { o, by: P.i }));
    return { pre: [], cmd: { lg_gauntlets: [a, b] }, list: [] };
}
async function lg3PentacleTarget(P, src) {
    const F = foes(P).find(x => !x.out); if (!F) return false;
    const pool = allPerms().filter(o => isCreature(o) && !has(o, 'shroud') && !(has(o, 'hexproof') && o.owner !== P.i) && !protFrom(o, src));
    if (!pool.length) return false;
    if (lea1Human(F)) await handTo(F);
    const x = await lgOne(F, pool, `${src.card.name}: choose the creature that takes the damage`, (a, b) => (a.owner === F.i ? 1 : 0) - (b.owner === F.i ? 1 : 0) || permValue(a) - permValue(b));
    if (lea1Human(F)) await handTo(P);
    fire('targeted', { o: x, by: P.i });
    return { pre: [], cmd: { lg_pentacle: x }, list: [] };
}
async function lg3HalfTarget(P, src) {
    const pool = validTargets(P, { t: 'cmd', id: 'lg_halfdane', target: 'creature' }, src).map(t => t.o).filter(o => o !== src);
    if (!pool.length) return false;
    const x = await lgOne(P, pool, `${src.card.name}: take the power and toughness of`, (a, b) => (pow(b) + tou(b)) - (pow(a) + tou(a)));
    fire('targeted', { o: x, by: P.i });
    return { pre: [], cmd: { lg_halfdane: x }, list: [] };
}
function lg3Upkeep() {
    const P = G.players[G.active];
    for (const o of allPerms()) if (o.lgHalf && !o.lgHalf.over && o.owner === G.active && o.lgHalf.turn < G.turn) o.lgHalf.over = true;
    for (const o of P.bf) if (o.lgGift && Rx(o).trig.some(t => (t.effects || []).some(e => e.id === 'lg_gabriel'))) delete o.lgGift, delete o.lgRampage3;
    const n = lg3Perm('lgTabernacle').length;
    if (n) for (const o of P.bf.filter(isCreature)) for (let k = 0; k < n; k++) lgPush(P, o, 'lg_toll');
    (G.lgSand || []).filter(d => d.seat === G.active && d.turn < G.turn).forEach(d => lgPush(P, d.o, 'lg_sandRise'));
    G.lgSand = (G.lgSand || []).filter(d => !(d.seat === G.active && d.turn < G.turn));
}
Object.assign(TRIG_FN, {
    lg_dust: (o, ctx) => {
        if (!(ctx.list || []).includes(o) || lostAbilities(o)) return false;
        for (const [a, bs] of Object.entries(G.blocks)) if (bs.includes(o.uid)) { const x = onBf(Number(a)); if (x) lgPush(G.players[o.owner], o, 'lg_dustHold', { uid: x.uid }); }
        return false;
    },
    lg_leprechaun: (o, ctx, tr) => {
        if (lostAbilities(o)) return false;
        let others = [];
        if (tr.ev === 'blocked') { if (ctx.o === o) others = (G.blocks[o.uid] || []).map(onBf); }
        else if ((ctx.list || []).includes(o)) others = Object.entries(G.blocks).filter(([, bs]) => bs.includes(o.uid)).map(([a]) => onBf(Number(a)));
        others.filter(Boolean).forEach(x => lgPush(G.players[o.owner], o, 'lg_greening', { uid: x.uid }));
        return false;
    },
    lg_druid: (o, ctx) => {
        if (!ctx.o || !/\bInstant\b/.test(ctx.o.card.type)) return false;
        // counted once for each cast, whoever is watching
        if (ctx.lgCount === undefined) { const X = ctx.P; if (!X.lgInstants || X.lgInstants.turn !== G.turn) X.lgInstants = { turn: G.turn, n: 0 }; ctx.lgCount = ++X.lgInstants.n; }
        if (ctx.P.i !== o.owner && ctx.lgCount > 1 && !lostAbilities(o)) lgPush(G.players[o.owner], o, 'lg_druidBite', { who: ctx.P.i });
        return false;
    }
});
const LG3_MATRIX_ACT = (() => { const a = parseActivated('{0}: Draw a card.', { acts: [], trig: [], kw: new Set() }); a.effects = [cmd('lg_matrixRegen')]; a.text = 'Remove a matrix counter: Regenerate this creature.'; a.lgMatrix = true; return a; })();
Object.assign(CMD, {
    async lg_backdraft(P, e, t, src) {
        const all = (G.lgSorceries || []).filter(x => x.turn === G.turn);
        if (!all.length) return;
        const seats = [...new Set(all.map(x => x.by))];
        let seat = seats.filter(s => s !== P.i).sort((a, b) => Math.max(...all.filter(x => x.by === b).map(x => x.dmg)) - Math.max(...all.filter(x => x.by === a).map(x => x.dmg)))[0] ?? seats[0];
        if (lea1Human(P) && seats.length > 1) { const i = await askMode(P, `${src.card.name}: which player?`, seats.map(s => G.players[s].name)); if (i >= 0) seat = seats[i]; }
        const mine = all.filter(x => x.by === seat).sort((a, b) => b.dmg - a.dmg);
        let pick = mine[0];
        if (lea1Human(P) && mine.length > 1) { const i = await askMode(P, `${src.card.name}: which sorcery?`, mine.map(x => `${x.name} (${x.dmg} damage)`)); if (i >= 0) pick = mine[i]; }
        damage(G.players[seat], Math.floor(pick.dmg / 2), src); sba();
    },
    lg_effigy(P, e, t, src) { const x = t && t.o; if (x && onBf(x.uid)) { damage(x, 3 + (src.lgFedLKI || 0), src); sba(); } },
    lg_bloodLust(P, e, t) { const x = t && t.o; if (!x || !onBf(x.uid)) return; const q = tou(x); x.tp += 4; x.tq -= q >= 5 ? 4 : q - 1; sba(); },
    async lg_chain(P, e, t, src) {
        const who = t && t.p ? t.p : t && t.o && onBf(t.o.uid) ? G.players[t.o.owner] : null;
        if (!who) return;
        damage(t.p || t.o, 3, src); sba();
        if (who.out || G.over) return;
        if (!planPayment(who, parseCost('{R}{R}'))) return;
        const opts = validTargets(who, { t: 'cmd', id: 'lg_chain', target: 'any', good: false }, src);
        const aim = opts.find(x => x.p && x.p !== who) || opts.find(x => x.o && x.o.owner !== who.i);
        if (!lea1Human(who) && !aim) return;
        if (!await atqPay(who, '{R}{R}', `${src.card.name}: pay {R}{R} to copy it?`, src.card, 'Pay {R}{R}', 'No')) return;
        let target = aim || opts[0];
        if (lea1Human(who)) {
            const i = await askMode(who, `${src.card.name} (copy): choose its target`, opts.map(x => (x.p ? x.p.name : `${x.o.card.name} (${G.players[x.o.owner].name})`)));
            target = opts[i < 0 ? 0 : i];
        }
        if (target) G.stack.push({ id: stackSeq++, kind: 'trigger', o: src, P: who, target: target.p ? { p: target.p } : { o: target.o }, effects: [cmd('lg_chain', { target: 'any', good: false })], name: `Copy of ${src.card.name}`, copy: true });
    },
    lg_disharmony(P, e, t) {
        const x = t && t.o; if (!x || !onBf(x.uid)) return;
        x.tapped = false; G.attackers = G.attackers.filter(u => u !== x.uid); delete G.blocks[x.uid];
        const from = x.owner;
        if (from !== P.i && giveControl(x, P)) (G.lgReturns = G.lgReturns || []).push({ uid: x.uid, to: from, turn: G.turn });
        log(`${x.card.name} leaves combat and changes sides until end of turn.`);
    },
    lg_feint(P, e, t) {
        const x = t && t.o; if (!x || !onBf(x.uid)) return;
        x.lgNoDmg = G.turn;
        (G.blocks[x.uid] || []).map(onBf).filter(Boolean).forEach(b => { if (!b.tapped) { b.tapped = true; fire('tapped', { o: b }); } b.lgNoDmg = G.turn; });
    },
    lg_glyphDestroy(P, e, t, src) {
        const w = t && t.o; if (!w || !onBf(w.uid)) return;
        const life = w.lgLife || 0, same = () => onBf(w.uid) && (w.lgLife || 0) === life;
        w.tp += 10; w.lgNoHarm = G.turn;
        (G.eocQ = G.eocQ || []).push(() => { if (same()) w.tp -= 10; });
        (G.leaEndQ = G.leaEndQ || []).push({ P, o: src, id: 'lg_crumble', extra: { uid: w.uid, life } });
    },
    lg_crumble(P, e) { const w = onBf(e.uid); if (w && (w.lgLife || 0) === e.life) { destroy(w, 'is destroyed (Glyph of Destruction)'); sba(); } },
    async lg_blacksmith(P, e, t, src) {
        const x = t && t.o; if (!x || !onBf(x.uid)) return;
        const i = lea1Human(P) ? await askMode(P, `${src.card.name}: ${x.card.name}`, ['Tap it', 'Untap it', 'Leave it']) : x.tapped ? 2 : 0;
        if (i === 0 && !x.tapped) { x.tapped = true; fire('tapped', { o: x }); } else if (i === 1) x.tapped = false;
    },
    lg_edge(P, e, t, src) { if (!e.land) { log(`${src.card.name}: not a land, no damage.`); return; } if (t && (t.p || (t.o && onBf(t.o.uid)))) { damage(t.p || t.o, 2, src); sba(); } },
    async lg_ooze(P, e, t, src) {
        if (!onBf(src.uid)) return;
        putCounters(src, 1, P);
        const n = src.counters || 0;
        if (!n || await atqPay(P, `{${n}}`, `${src.card.name}: pay {${n}}? (Otherwise it is tapped and deals ${n} damage to you.)`, src.card, `Pay {${n}}`, 'No')) return;
        if (!src.tapped) { src.tapped = true; fire('tapped', { o: src }); }
        damage(P, n, src); sba();
    },
    lg_gnomes(P, e, t) { const x = t && t.o; if (x && onBf(x.uid)) { x.lgGray = true; log(`${x.card.name} now makes colorless mana instead of white.`); } },
    async lg_efreet(P, e, t, src) {
        const X = t && t.p; if (!X) return;
        if (X.life >= 10 && (lea1Human(X) ? await askYes(X, `${src.card.name}: pay 10 life?`, { card: src.card, yes: 'Pay 10 life', no: 'Reveal a card instead' }) : X.life > 14)) { X.life -= 10; fire('loseLife', { P: X, n: 10 }); log(`${X.name} ${you(X) ? 'pay' : 'pays'} 10 life.`); return; }
        if (!X.hand.length) return;
        const c = lg3Random(X.hand);
        log(`${X.name} ${you(X) ? 'reveal' : 'reveals'} ${c.card.name}: it changes owners with ${src.card.name}.`);
        const own = (o, to, from) => { if (!G.playAnte) return; const L = (G.anteLedger = G.anteLedger || {}); L[o.uid] = L[o.uid] || { id: o.card.id, name: o.card.name, orig: from, now: from }; L[o.uid].now = to; };
        pull(X.hand, c); own(c, P.i, X.i); c.owner = P.i; delete c.realOwner; P.hand.push(c);
        const at = G.players.find(Y => ['gy', 'exile', 'hand', 'library'].some(z => Y[z].includes(src)));
        if (at) { ['gy', 'exile', 'hand', 'library'].forEach(z => pull(at[z], src)); }
        else if (onBf(src.uid)) leaveBattlefield(src, 'gy'), pull(G.players[src.owner].gy, src);
        own(src, X.i, P.i); src.owner = X.i; delete src.realOwner; X.gy.push(src);
    },
    lg_dustHold(P, e) { const x = onBf(e.uid); if (x) { x.lgDustPending = true; log(`${x.card.name} can't attack during its controller's next turn.`); } },
    lg_greening(P, e) { const x = onBf(e.uid); if (x) { lgRecolor(x, ['G']); sba(); } },
    async lg_cocoon(P, e, t, src) {
        const h = src.attachedTo && onBf(src.attachedTo);
        if (h && !h.tapped) { h.tapped = true; fire('tapped', { o: h }); }
        addNamedCounter(src, 'pupa', 3);
    },
    lg_pupa(P, e, t, src) {
        if (!onBf(src.uid)) return;
        if (src.ctr.pupa > 0) { src.ctr.pupa--; return; }
        const h = src.attachedTo && onBf(src.attachedTo);
        lgSac(src);
        if (h && onBf(h.uid)) { putCounters(h, 1, P); h.lgWings = true; log(`${h.card.name} emerges with wings.`); }
        sba();
    },
    async lg_eureka(P, e, t, src) {
        const order = G.players.map((_, k) => G.players[(P.i + k) % G.players.length]).filter(X => !X.out);
        for (let quiet = 0, k = 0; quiet < order.length && k < 200; k++) {
            const X = order[k % order.length];
            const fits = c => !/\b(Instant|Sorcery)\b/.test(c.card.type) && (!/\bAura\b/.test(c.card.type) || validTargets(X, { t: 'attach', target: Rx(c).auraTarget || 'creature' }, c).length);
            const pool = X.hand.filter(c => !c.lgHeld && fits(c));
            const c = pool.length ? (lea1Human(X) ? await pickCard(X, pool, `${src.card.name}: put a permanent card onto the battlefield? (skip to pass)`, { optional: true }) : pool.sort((a, b) => aiKeepValue(X, b) - aiKeepValue(X, a))[0]) : null;
            if (!c) { quiet++; continue; }
            quiet = 0; pull(X.hand, c);
            if (/\bAura\b/.test(c.card.type)) {
                const hosts = validTargets(X, { t: 'attach', target: Rx(c).auraTarget || 'creature' }, c).map(v => v.o).filter(Boolean);
                const h = await lgOne(X, hosts, `${c.card.name}: attach to`);
                c.attachedTo = h.uid;
            }
            putOntoBattlefield(X, c, false); sba(); renderGame();
        }
    },
    async lg_spuzzem(P, e, t, src) {
        if (!onBf(src.uid)) return;
        const D = G.players.length > 2 ? G.players[src.atkTo ?? G.defender] : opp(P);
        const pool = D.bf.filter(o => /\bArtifact\b/.test(o.card.type) && !has(o, 'shroud') && !has(o, 'hexproof') && !protFrom(o, src));
        if (!pool.length) return;
        const x = lea1Human(P) ? await pickCard(P, pool, `${src.card.name}: destroy an artifact? (skip to deal damage instead)`, { optional: true }) : pool.sort((a, b) => permValue(b) - permValue(a))[0];
        if (!x || (!lea1Human(P) && permValue(x) < pow(src))) return;
        fire('targeted', { o: x, by: P.i }); destroy(x, `is destroyed (${src.card.name})`); src.lgNoDmg = G.turn; sba();
    },
    async lg_reincGlyph(P, e, t, src) {
        const w = t && t.o; const rec = w && w.lgBlockedList; if (!rec || rec.turn !== G.turn) return;
        const list = rec.list.map(onBf).filter(Boolean), by = list.map(o => o.owner);
        const dead = [];
        list.forEach((o, i) => { o.regen = 0; o.lgCantRegen = G.turn; destroy(o, `is destroyed (${src.card.name})`); if (!onBf(o.uid)) dead.push(by[i]); });
        sba();
        for (const seat of dead) {
            const X = G.players[seat], pool = X.gy.filter(c => /\bCreature\b/.test(c.card.type));
            if (!pool.length) continue;
            const c = lea1Human(P) ? (await pickCard(P, pool, `${src.card.name}: return which creature from ${you(X) ? 'your' : `${X.name}'s`} graveyard?`, { required: true })) || pool[0] : pool.slice().sort((a, b) => (X === P ? 1 : -1) * (aiKeepValue(X, b) - aiKeepValue(X, a)))[0];
            pull(X.gy, c); putOntoBattlefield(G.players[c.realOwner ?? c.owner], c, false);
        }
        sba();
    },
    lg_druidBite(P, e, t, src) { const X = G.players[e.who]; if (X) { damage(X, 4, src); sba(); } },
    lg_wolf(P) { lg3Token(P, 'Wolves of the Hunt', 'Token Creature — Wolf', 1, 1, ['G'], 'Bands with other creatures named Wolves of the Hunt.'); sba(); },
    async lg_rebirth(P, e, t, src) {
        if (!G.playAnte) return;
        for (const X of [P, ...foes(P)]) {
            if (X.out || !X.library.length) continue;
            const yes = lea1Human(X) ? await askYes(X, `${src.card.name}: ante the top card of your library to set your life to 20?`, { card: src.card, yes: 'Ante it', no: 'No' }) : X.life <= 8;
            if (!yes) continue;
            anteAdd(X, anteTop(X));
            const d = 20 - X.life; X.life = 20; if (d > 0) fire('gainLife', { P: X, n: d }); else if (d < 0) fire('loseLife', { P: X, n: -d });
            log(`${X.name}'s life total becomes 20.`);
        }
        sba();
    },
    lg_reincarnate(P, e, t) { const x = t && t.o; if (!x || !onBf(x.uid)) return; if (!x.lgReinc || x.lgReinc.turn !== G.turn) x.lgReinc = { turn: G.turn, by: [] }; x.lgReinc.by.push(P.i); },
    async lg_reincReturn(P, e) {
        const X = G.players[e.owner], pool = X.gy.filter(c => /\bCreature\b/.test(c.card.type));
        if (!pool.length) return;
        const c = lea1Human(P) ? (await pickCard(P, pool, `Reincarnation: return which creature?`, { required: true })) || pool[0] : pool.slice().sort((a, b) => (X === P ? 1 : -1) * (aiKeepValue(X, b) - aiKeepValue(X, a)))[0];
        pull(X.gy, c); putOntoBattlefield(X, c, false); sba();
    },
    lg_avoid(P, e, t, src) { const item = t && (t.item || t); return item && G.stack.includes(item) ? applyEffect(P, { t: 'counter', target: 'spell', filter: 'any' }, { item }, src) : null; },
    lg_noBandOther(P, e, t) { if (t && t.o) t.o.lgNoBandOther = G.turn; },
    lg_noBand(P, e, t) { if (t && t.o) { t.o.lgNoBand = G.turn; t.o.lgNoBandOther = G.turn; } },
    lg_noWalk(P, e, t) { if (t && t.o) t.o.lgNoWalk = G.turn; },
    async lg_urborg(P, e, t, src) {
        const x = t && t.o; if (!x || !onBf(x.uid)) return;
        const i = lea1Human(P) ? await askMode(P, `${src.card.name}: ${x.card.name} loses`, ['First strike', 'Swampwalk']) : has(x, 'first strike') ? 0 : 1;
        if (i === 1) x.lgNoSwalk = G.turn; else x.lgNoFirst = G.turn;
    },
    lg_subdue(P, e, t) { const x = t && t.o; if (x && onBf(x.uid)) { x.lgNoDmg = G.turn; x.tq += x.card.cmc || 0; sba(); } },
    lg_dervish(P, e, t, src) { if (onBf(src.uid) && src.lgHitOpp === G.turn) { putCounters(src, 1, P); sba(); } },
    lg_winter(P, e, t, src) {
        const list = ((G.curMulti && G.curMulti.cmd && G.curMulti.cmd.lg_winter) || []).filter(o => onBf(o.uid));
        list.forEach(o => { if (!o.tapped) { o.tapped = true; fire('tapped', { o }); } });
        list.filter(o => has(o, 'flying')).forEach(o => damage(o, 2, src));
        sba();
    },
    lg_ayesha(P, e, t, src) {
        const item = t && t.item; if (!item || !G.stack.includes(item)) return;
        const X = item.P;
        return atqPay(X, '{W}', `${src.card.name}: pay {W} or your ability is countered`, src.card, 'Pay {W}', 'No').then(paid => { if (!paid && G.stack.includes(item)) { G.stack.splice(G.stack.indexOf(item), 1); log(`${item.name} is countered.`); } });
    },
    async lg_gabriel(P, e, t, src) {
        if (!onBf(src.uid)) return;
        const opts = ['flying', 'first strike', 'trample', 'rampage 3'];
        let i = lea1Human(P) ? await askMode(P, `${src.card.name}: choose an ability`, opts) : 0;
        if (i < 0) i = 0;
        delete src.lgRampage3; delete src.lgGift;
        if (i === 3) src.lgRampage3 = true; else src.lgGift = opts[i];
        log(`${src.card.name} gains ${opts[i]}.`);
    },
    lg_halfdane(P, e, t, src) {
        const x = G.curMulti && G.curMulti.cmd && G.curMulti.cmd.lg_halfdane;
        if (!onBf(src.uid) || !x || !onBf(x.uid)) return;
        src.baseForever = { p: pow(x), q: tou(x) }; src.lgBase02 = true; src.lgHalf = { turn: G.turn, over: false }; sba();
    },
    lg_hazezon(P, e, t, src) { (G.lgSand = G.lgSand || []).push({ seat: P.i, turn: G.turn, o: src }); },
    lg_sandRise(P) {
        const n = P.bf.filter(x => /\bLand\b/.test(x.card.type)).length;
        for (let k = 0; k < n; k++) lg3Token(P, 'Sand Warrior', 'Token Creature — Sand Warrior', 1, 1, ['R', 'G', 'W']);
        sba();
    },
    lg_sandExile() { allPerms().filter(o => hasType(o, 'Sand') && hasType(o, 'Warrior')).forEach(o => leaveBattlefield(o, 'exile')); sba(); },
    lg_johan(P, e, t, src) {
        if (!onBf(src.uid) || G.active !== P.i) return;
        const go = () => { G.lgJohan = { turn: G.turn, uid: src.uid, seat: P.i }; log(`${src.card.name} stands back: your creatures don't tap to attack this combat.`); (G.eocQ = G.eocQ || []).push(() => { delete G.lgJohan; }); };
        if (!lea1Human(P)) { if (!src.tapped && P.bf.filter(x => x !== src && isCreature(x)).reduce((s, x) => s + pow(x), 0) > pow(src) * 2) go(); return; }
        return askYes(P, `${src.card.name}: have it stay back so your creatures don't tap when they attack?`, { card: src.card, yes: 'Stay back', no: 'No' }).then(y => { if (y) go(); });
    },
    async lg_nebu(P, e, t, src) {
        const X = t && t.p; if (!X) return;
        const known = [...new Set(G.players.flatMap(Y => [...Y.hand, ...Y.library, ...Y.gy]).map(c => c.card.name))];
        const count = n => X.gy.filter(c => c.card.name === n).length;
        const name = lea1Human(P) ? await askName(P, `${src.card.name}: name a card`) : known.sort((a, b) => count(b) - count(a))[0];
        const pool = X.hand.slice(), shown = [];
        while (shown.length < (e.n || 0) && pool.length) shown.push(pool.splice(rand(pool.length), 1)[0]);
        if (!shown.length) return;
        log(`${X.name} ${you(X) ? 'reveal' : 'reveals'} ${shown.map(c => c.card.name).join(', ')} (named: ${name || 'nothing'}).`);
        shown.filter(c => name && c.card.name.toLowerCase() === String(name).trim().toLowerCase()).forEach(c => { pull(X.hand, c); X.gy.push(c); c.discardTurn = G.turn; noteDiscard(X, 1); fire('discarded', { P: X, o: c }); });
    },
    lg_dreamMana(P, e, t, src) { P.pool = (P.pool || []).concat('C'); log(`${src.card.name}: ${P.name} ${you(P) ? 'add' : 'adds'} {C}.`); },
    lg_dreamGuard(P, e, t, src) { if (onBf(src.uid)) src.prevent = { turn: G.turn, n: (src.prevent && src.prevent.turn === G.turn ? src.prevent.n : 0) + 1 }; },
    lg_dreamGain(P, e, t, src) { if (onBf(src.uid) && src.lgStartUntapped) addNamedCounter(src, 'dream', 1); },
    async lg_rohgahh(P, e, t, src) {
        if (await atqPay(P, '{R}{R}{R}', `Pay {R}{R}{R} to keep ${src.card.name}?`, src.card, 'Pay {R}{R}{R}', 'No')) return;
        const F = foes(P).find(x => !x.out); if (!F) return;
        const list = allPerms().filter(o => o === src || o.card.name === 'Kobolds of Kher Keep');
        list.forEach(o => { if (!o.tapped) { o.tapped = true; fire('tapped', { o }); } });
        let to = F;
        const live = foes(P).filter(x => !x.out);
        if (live.length > 1 && lea1Human(P)) { const i = await askMode(P, `${src.card.name}: which opponent gets them?`, live.map(x => x.name)); if (i >= 0) to = live[i]; }
        list.filter(o => o.owner !== to.i).forEach(o => giveControl(o, to));
        sba();
    },
    lg_twin(P, e, t, src) {
        const tok = lg3Token(P, `${src.card.name} Twin`, 'Token Legendary Creature — Human Warrior', 3, 4, ['R', 'G']);
        if (onBf(src.uid)) { src.lgTwin = tok.uid; tok.lgParent = { o: src, seat: P.i, life: src.lgLife || 0 }; } else leaveBattlefield(tok, 'exile');
        sba();
    },
    lg_twinGone(P, e) { const x = onBf(e.uid); if (x) { leaveBattlefield(x, 'exile'); sba(); } },
    lg_twinDied(P, e, t, src) { if (onBf(src.uid) && (src.lgLife || 0) === e.life && src.owner === P.i) { lgSac(src); sba(); } },
    lg_carpet(P) { P.lgCarpet = G.turn; },
    async lg_tomb(P, e, t, src) { const x = t && t.o; if (!x || !onBf(x.uid)) return; const c = await lg3Color(P, src, `${src.card.name}: which color?`); lgRecolor(x, [c]); log(`${x.card.name} changes color.`); sba(); },
    lg_arenaTap() { allPerms().filter(o => isCreature(o) && lg3Legend(o) && !o.tapped).forEach(o => { o.tapped = true; fire('tapped', { o }); }); },
    async lg_battery(P, e, t, src) {
        const have = src.ctr.charge || 0;
        let k = have;
        if (have && lea1Human(P)) k = await askNumber(P, `${src.card.name}: remove how many charge counters?`, 0, have, have, { card: src.card });
        k = Math.max(0, Math.min(have, k || 0));
        src.ctr.charge = have - k;
        P.pool = (P.pool || []).concat(Array(1 + k).fill(e.color));
        log(`${src.card.name}: ${P.name} ${you(P) ? 'add' : 'adds'} ${`{${e.color}}`.repeat(1 + k)}.`);
    },
    lg_gauntlets() {
        const v = G.curMulti && G.curMulti.cmd && G.curMulti.cmd.lg_gauntlets; if (!v) return;
        const [a, b] = v; if (!onBf(a.uid) || !onBf(b.uid) || a.owner === b.owner) return;
        const A = G.players[a.owner], B = G.players[b.owner];
        giveControl(a, B); giveControl(b, A);
        [a, b].forEach(x => lgAurasOn(x).forEach(au => destroy(au, 'is destroyed (Gauntlets of Chaos)')));
        sba();
    },
    lg_vault(P, e, t, src) { const c = P.library.pop(); if (!c) return; if (onBf(src.uid)) { (src.lgVault = src.lgVault || []).push(c); } P.exile.push(c); c.faceDown = true; },
    lg_vaultOpen(P, e, t, src) {
        if (!onBf(src.uid)) return;
        const cards = src.lgVault || []; delete src.lgVault;
        lgSac(src);
        for (const c of P.hand.splice(0)) { P.gy.push(c); c.discardTurn = G.turn; noteDiscard(P, 1); fire('discarded', { P, o: c }); }
        cards.forEach(c => { const X = G.players.find(Y => Y.exile.includes(c)); if (X) { pull(X.exile, c); delete c.faceDown; G.players[c.realOwner ?? c.owner].hand.push(c); } });
        sba();
    },
    lg_vaultSpill(P, e) { (e.cards || []).forEach(c => { const X = G.players.find(Y => Y.exile.includes(c)); if (X) { pull(X.exile, c); delete c.faceDown; G.players[c.realOwner ?? c.owner].gy.push(c); } }); },
    lg_kry(P, e, t) { const x = t && t.o; if (x && onBf(x.uid)) { x.lgMute = G.turn; x.tq += x.card.cmc || 0; sba(); } },
    lg_matrix(P, e, t) { const x = t && t.o; if (x && onBf(x.uid)) { addNamedCounter(x, 'matrix', 1); x.lgMatrix = true; } },
    lg_matrixRegen(P, e, t, src) { if (onBf(src.uid)) { src.regen = (src.regen || 0) + 1; log(`${src.card.name} gets a regeneration shield.`); } },
    lg_star(P) { P.lgStar = G.turn; },
    async lg_pentacle(P, e, t, src) {
        const body = G.curMulti && G.curMulti.cmd && G.curMulti.cmd.lg_pentacle; if (!body) return;
        const list = [...new Set([...G.stack.map(it => it.o).filter(Boolean), ...allPerms()])];
        const theirs = list.filter(o => o.owner !== P.i);
        const s = lea1Human(P) ? await pickCard(P, list, `${src.card.name}: choose a source`, { required: true }) : theirs.find(o => (G.attackers || []).includes(o.uid)) || theirs.sort((a, b) => permValue(b) - permValue(a))[0];
        if (!s) return;
        (P.lgPentacle = (P.lgPentacle || []).filter(x => x.turn === G.turn)).push({ turn: G.turn, src: s.uid, to: body.uid });
        log(`${P.name} ${you(P) ? 'choose' : 'chooses'} ${s.card.name} (${src.card.name}).`);
    },
    lg_sentinel(P, e, t, src) { const x = t && t.o; if (onBf(src.uid) && x && onBf(x.uid)) { src.baseForever = { p: Number(src.card.power) || 0, q: 1 + Math.max(0, pow(x)) }; src.lgBase02 = true; sba(); } },
    lg_snake(P) { lg3Token(P, 'Snake', 'Token Artifact Creature — Snake', 1, 1, [], 'Whenever Snake deals damage to a player, that player gets a poison counter.'); sba(); },
    lg_venom(P, e) { const X = G.players[e.who]; if (X) { X.poison = (X.poison || 0) + 1; log(`${X.name} ${you(X) ? 'get' : 'gets'} a poison counter.`); sba(); } },
    lg_sword(P, e, t, src) {
        if (t && (t.p || (t.o && onBf(t.o.uid)))) { damage(t.p || t.o, e.x || 0, src); sba(); }
        for (const c of e.cards || []) { const X = G.players.find(Y => Y.gy.includes(c)); if (X) { pull(X.gy, c); X.exile.push(c); } }
    },
    lg_hatch(P, e, t, src) { if (onBf(src.uid)) addNamedCounter(src, 'hatchling', 1); },
    lg_pin(P, e, t, src) { if (onBf(src.uid)) addNamedCounter(src, 'pin', 1); },
    lg_dollBite(P, e, t, src) {
        if (!onBf(src.uid) || src.tapped) return;
        const n = src.ctr.pin || 0; destroy(src, 'is destroyed (Voodoo Doll)'); damage(P, n, src); sba();
    },
    lg_dollStab(P, e, t, src) { if (t && (t.p || (t.o && onBf(t.o.uid)))) { damage(t.p || t.o, (src.ctr && src.ctr.pin) || 0, src); sba(); } },
    lg_toll(P, e, t, src) {
        if (!onBf(src.uid)) return;
        return atqPay(P, '{1}', `The Tabernacle: pay {1} or ${src.card.name} is destroyed`, src.card, 'Pay {1}', 'No').then(paid => { if (!paid) { destroy(src, 'is destroyed (The Tabernacle at Pendrell Vale)'); sba(); } });
    }
});
// Disharmony's creature goes home at cleanup; Gabriel's rampage fires when it becomes blocked
{
    const fr = fire;
    fire = function (ev, ctx) {
        const r = fr.apply(this, arguments);
        if (!G || G.over) return r;
        if (ev === 'blocked' && ctx && ctx.o && ctx.o.lgRampage3) (G.trigQ = G.trigQ || []).push({ P: G.players[ctx.o.owner], o: ctx.o, effects: [{ t: 'rampage', n: 3 }] });
        return r;
    };
    const bt = beginTurn;
    beginTurn = function () {
        if (G && G.lgReturns) G.lgReturns.splice(0).forEach(x => { const o = onBf(x.uid); if (o && G.players[x.to] && !G.players[x.to].out) giveControl(o, G.players[x.to]); });
        return bt.apply(this, arguments);
    };
}
Object.assign(CMD_SCORE, { lg_edge: () => -100, lg_blacksmith: () => -100, lg_gnomes: () => -100, lg_dreamMana: () => -100, lg_dreamGuard: () => -100, lg_noBandOther: () => -100, lg_noBand: () => -100, lg_noWalk: () => -100, lg_urborg: () => -100, lg_battery: () => -100, lg_gauntlets: () => -100, lg_vault: () => -100, lg_vaultOpen: () => -100, lg_star: () => -100, lg_pentacle: () => -100, lg_matrix: () => -100, lg_matrixRegen: () => -100, lg_kry: () => -100, lg_carpet: () => -100, lg_tomb: () => -100, lg_sentinel: () => -100, lg_sword: () => -100, lg_ayesha: () => -100, lg_avoid: () => -100 });
