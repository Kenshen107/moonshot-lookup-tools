// Spellslinger Duels - engine pieces for Modern Horizons 3 Commander: Creative Energy (M3C, 2026-12-22). Wordings: rules/ce1.js. CMD ids start with ce_.
// Energy is now an accessor on every player (ceInstall): every gain goes through the "if you would get energy" replacements (Aether Refinery, Izzet Generatorium)
// and every drop is counted as paid or lost this turn (Blaster Hulk, Izzet Generatorium).

const ceHuman = P => !(P.isAI || (AUTOPLAY && !window.__PRE_FORCE));
function ceInstall(P) {
    let e = P.energy || 0;
    Object.defineProperty(P, 'energy', {
        enumerable: true, configurable: true, get() { return e; },
        set(v) {
            v = Math.max(0, Number(v) || 0);
            if (!G || !G.players || window.__ceRaw) { e = v; return; }
            const d = v - e;
            if (d > 0) {
                const own = P.bf.filter(x => !lostAbilities(x));
                const gen = own.filter(x => Rx(x).ceGenerator).length, ref = own.filter(x => Rx(x).ceRefinery).length;
                e += (d + gen) * Math.pow(2, ref); // the best order for the controller: plus one first, then doubled
                if (G.turn !== undefined && G.active === P.i) fire('gotEnergy', { P }); // Brotherhood Scribe
            } else {
                if (d < 0) { P.cePaid = P.cePaid && P.cePaid.turn === G.turn ? P.cePaid : { turn: G.turn, n: 0 }; P.cePaid.n += -d; }
                e = v;
            }
        }
    });
}
const cePaidNow = P => (P.cePaid && G && P.cePaid.turn === G.turn ? P.cePaid.n : 0);
{
    const mp = makePlayer;
    makePlayer = function () { const P = mp.apply(this, arguments); ceInstall(P); return P; };
    const sr = slRestore;
    slRestore = function () { window.__ceRaw = true; try { return sr.apply(this, arguments); } finally { window.__ceRaw = false; } };
}
const ceGet = (P, n, src) => { if (n <= 0) return 0; const b = P.energy; P.energy += n; const g = P.energy - b; log(`${P.name} ${you(P) ? 'get' : 'gets'} ${g} energy (${P.energy}).`); return g; };
// "you may pay N energy": a person is asked, the computer says yes when the yes is worth it
async function ceMayPay(P, n, text, card, aiYes = true) {
    if (P.energy < n) return false;
    if (ceHuman(P) && !(await askYes(P, text, { card, yes: `Pay ${n} energy`, no: 'No' }))) return false;
    if (!ceHuman(P) && !aiYes) return false;
    P.energy -= n; log(`${P.name} ${you(P) ? 'pay' : 'pays'} ${n} energy.`); return true;
}
// "you may pay one or more energy": how many (0 = none)
async function ceMayPayAny(P, text, card, aiN) {
    if (P.energy < 1) return 0;
    let n = ceHuman(P) ? await askNumber(P, text, 0, P.energy, Math.min(P.energy, 1), { card, ok: 'Pay' }) : Math.min(P.energy, aiN);
    n = Math.max(0, Math.min(P.energy, n || 0));
    if (n > 0) { P.energy -= n; log(`${P.name} ${you(P) ? 'pay' : 'pays'} ${n} energy.`); }
    return n;
}
const ceLegalCreature = (P, x) => !!x && onBf(x.uid) && isCreature(x) && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i);

TRIG_FN.ce_castNotHand = (o, ctx) => !!ctx.o && ctx.P.i === o.owner && !ctx.o.castFromHand;

// ---- Jump-start granted until end of turn (Filigree Racer) ----
function gyCastOf(o) { const g = Rx(o).gyCast; return g || (o && G && o.ceJump === G.turn && /\b(Instant|Sorcery)\b/.test(o.card.type) ? { life: 0, discard: 1, exile: true } : null); }
// ---- Demonstrate granted to creature spells (Silverquill Lecturer) ----
const ceDemoGrant = (P, o) => Rx(o).kind === 'creature' && P.bf.some(x => Rx(x).ceDemoGrant && !lostAbilities(x));

// ---- Costs: Blaster Hulk, Hourglass of the Lost's X, Reconfigure ----
{
    const co = costOf;
    costOf = function (P, o) {
        const c = co.apply(this, arguments);
        if (o && Rx(o).ceHulkCost && c && c.generic > 0) { const n = cePaidNow(P); if (n > 0) return { ...c, generic: Math.max(0, c.generic - n) }; }
        return c;
    };
    const ca = canActivate;
    canActivate = function (P, o, a) {
        if (a && a.cePaidMin && cePaidNow(P) < a.cePaidMin) return false;
        if (a && a.ceReconf) { const att = o.ceAttached && onBf(o.attachedTo); if (a.ceReconf === 'attach' && att) return false; if (a.ceReconf === 'unattach' && !att) return false; }
        return ca.apply(this, arguments);
    };
    const tapS = tapSource;
    tapSource = function (P, s) {
        const m = s && !s.pool && s.card ? manaOf(s) : null;
        const r = tapS.apply(this, arguments);
        if (m && m.ceTime && onBf(s.uid)) { addNamedCounter(s, 'time', 1); log(`${s.card.name} gets a time counter (${s.ctr.time}).`); }
        return r;
    };
    // Hourglass of the Lost: X is chosen as the ability is activated; the counters come off and it is exiled as a cost
    const act0 = activate;
    activate = async function (P, o, a) {
        if (a && a.ceHourglass) {
            const have = (o.ctr && o.ctr.time) || 0;
            const val = X => P.gy.filter(c => !/\bLand\b/.test(c.card.type) && /\b(Artifact|Creature|Enchantment|Planeswalker|Battle)\b/.test(c.card.type) && (c.card.cmc || 0) === X).length;
            let X = 0;
            if (ceHuman(P)) { const pick = await askNumber(P, `${o.card.name}: remove how many time counters (X)? Returns each nonland permanent card with mana value X from your graveyard.`, 0, have, Math.min(have, 1), { card: o.card, ok: 'Activate' }); if (pick === null || pick === undefined) return false; X = Math.max(0, Math.min(have, pick)); }
            else { let best = 0; for (let k = 0; k <= have; k++) if (val(k) > val(best)) best = k; X = best; if (!val(X)) return false; }
            o.ceX = X;
            const r = await act0.apply(this, arguments);
            if (r !== false && onBf(o.uid)) { o.ctr.time = Math.max(0, have - X); log(`${P.name} ${you(P) ? 'remove' : 'removes'} ${X} time counter${X === 1 ? '' : 's'} and ${you(P) ? 'exile' : 'exiles'} ${o.card.name}.`); leaveBattlefield(o, 'exile'); }
            return r;
        }
        return act0.apply(this, arguments);
    };
    // Reconfigure: attached, it isn't a creature
    const sb = sba;
    sba = function () {
        const r = sb.apply(this, arguments);
        if (G && G.players) allPerms().forEach(x => { if (x.ceAttached && (x.attachedTo === null || x.attachedTo === undefined || !onBf(x.attachedTo))) { x.attachedTo = null; x.ceAttached = false; x.artOnly = false; } });
        return r;
    };
}
// target filter for Reconfigure ("a creature you control")
{ const pm = permMatches; permMatches = function (o, f, P) { if (f === 'ce:mine') return isCreature(o) && !!P && o.owner === P.i && !Rx(o).ceReconf; return pm.apply(this, arguments); }; }

// ---- Excess damage (Overclocked Electromancer) ----
{
    const d = damage;
    damage = function (target, n, src) {
        let before = null, tou0 = 0;
        if (G && n > 0 && target && target.card && target.uid !== undefined && isCreature(target)) { before = target.dmg || 0; tou0 = tou(target); }
        const r = d.apply(this, arguments);
        if (before !== null) {
            const dealt = (target.dmg || 0) - before;
            if (dealt > 0) {
                const lethal = Math.max(0, tou0 - before), ex = Math.max(0, dealt - lethal);
                if (ex > 0) { target.ceExcess = target.ceExcess && target.ceExcess.turn === G.turn ? target.ceExcess : { turn: G.turn, n: 0 }; target.ceExcess.n += ex; }
                if (G.inCombatDamage && src && src.card && src.uid !== undefined && Rx(src).ceElectro && !lostAbilities(src) && target.ceExcess && target.ceExcess.turn === G.turn && target.ceExcess.n > 0)
                    (G.trigQ = G.trigQ || []).push({ P: G.players[src.owner], o: src, effects: [cmd('ce_electroGain')], raw: { n: target.ceExcess.n } });
            }
        }
        return r;
    };
}
// ---- fire: equipped Ripper, Satya's token sacrifice ----
{
    const f = fire;
    fire = function (ev, ctx = {}) {
        if (G && ev === 'attacks' && ctx && ctx.list) ctx.list.forEach(a => allPerms().filter(x => x.ceAttached && x.attachedTo === a.uid && Rx(x).ceRipper && !lostAbilities(x)).forEach(eq => (G.trigQ = G.trigQ || []).push({ P: G.players[eq.owner], o: eq, effects: [cmd('ce_ripper')], raw: { att: a } })));
        if (G && ev === 'end') allPerms().filter(x => x.ceSatya === G.turn).forEach(x => { x.ceSatya = 0; (G.trigQ = G.trigQ || []).push({ P: G.players[x.owner], o: x, effects: [cmd('ce_satyaPay')] }); });
        return f.apply(this, arguments);
    };
}

const ceCreatureWorth = (P, X) => P.bf.filter(isCreature).filter(c => pow(c) === X).reduce((s, c) => s + creatureValue(c), 0);
Object.assign(CMD, {
    // ----- Filigree Racer -----
    async ce_racer(P, e, t, src) {
        const pool = gsT(P.gy).filter(c => /\b(Instant|Sorcery)\b/.test(c.card.type));
        if (!pool.length || P.energy < 2) return;
        if (!(await ceMayPay(P, 2, `${src.card.name}: pay {E}{E} so an instant or sorcery card in your graveyard gains jump-start?`, src.card))) return;
        const c = ceHuman(P) ? await pickCard(P, pool, `${src.card.name}: target instant or sorcery card in your graveyard`, { required: true }) : pool.slice().sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
        if (c) { c.ceJump = G.turn; log(`${c.card.name} gains jump-start until end of turn.`); }
    },
    // ----- Localized Destruction -----
    async ce_localized(P, e, t, src) {
        ceGet(P, 1, src);
        let aiN = 0, best = 0;
        for (let k = 1; k <= P.energy; k++) { const w = ceCreatureWorth(P, k); if (w > best) { best = w; aiN = k; } }
        if (aiN === 0) aiN = 0;
        const n = ceHuman(P) ? await ceMayPayAny(P, `${src.card.name}: pay how much energy? Each creature you control with that power gains indestructible until end of turn.`, src.card, 0) : (aiN ? (P.energy -= aiN, log(`${P.name} pays ${aiN} energy.`), aiN) : 0);
        if (n > 0) { const save = P.bf.filter(c => isCreature(c) && pow(c) === n); save.forEach(c => { if (!c.tkw.includes('indestructible')) c.tkw.push('indestructible'); }); log(`${save.length} creature${save.length === 1 ? '' : 's'} with power ${n} gain${save.length === 1 ? 's' : ''} indestructible until end of turn.`); }
    },
    // ----- Aether Refinery -----
    async ce_refinery(P, e, t, src) {
        ceGet(P, 1, src);
        const n = await ceMayPayAny(P, `${src.card.name}: pay how much energy for an X/X Aetherborn?`, src.card, Math.min(P.energy, 6));
        if (n > 0) await applyEffect(P, { t: 'token', n: 1, p: n, q: n, name: 'black Aetherborn', kw: [] }, null, src);
    },
    // ----- Hourglass of the Lost -----
    ce_hourglass(P, e, t, src) {
        const X = src.ceX || 0;
        const back = P.gy.filter(c => !/\bLand\b/.test(c.card.type) && /\b(Artifact|Creature|Enchantment|Planeswalker|Battle)\b/.test(c.card.type) && (c.card.cmc || 0) === X);
        back.forEach(c => { if (P.gy.includes(c)) { pull(P.gy, c); log(`${src.card.name}: ${c.card.name} returns to the battlefield.`); putOntoBattlefield(P, c, false); } });
    },
    // ----- Blaster Hulk -----
    async ce_hulk(P, e, t, src) {
        ceGet(P, 2, src);
        if (P.energy < 8) return;
        if (!(await ceMayPay(P, 8, `${src.card.name}: pay eight energy to deal 8 damage divided among up to eight targets?`, src.card))) return;
        let left = 8; const plan = [];
        if (ceHuman(P)) {
            const used = [];
            while (left > 0 && plan.length < 8) {
                const list = tmAnyTargets(P).filter(x => !used.some(u => tmSameT(u, x)));
                if (!list.length) break;
                const tg = await tmPickT(P, list, `${src.card.name}: choose a target (${8 - plan.length} left, ${left} damage to divide; stop with None)`, true);
                if (!tg) break;
                const amt = left === 1 ? 1 : await askNumber(P, `${src.card.name}: how much damage to ${tmTName(tg)}? (${left} left)`, 1, left, Math.min(left, 3), { card: src.card, ok: 'Assign' });
                if (!amt) break;
                plan.push([tg, amt]); used.push(tg); left -= amt;
            }
            if (left > 0 && plan.length) plan[plan.length - 1][1] += left; // everything must be assigned
        } else {
            const foesC = foes(P).flatMap(F => F.bf.filter(c => isCreature(c) && !has(c, 'hexproof') && !has(c, 'shroud'))).sort((a, b) => creatureValue(b) - creatureValue(a));
            for (const c of foesC) { const need = Math.max(1, tou(c) - (c.dmg || 0)); if (need <= left && plan.length < 7) { plan.push([{ o: c }, need]); left -= need; } }
            const F = foes(P).slice().sort((a, b) => a.life - b.life)[0];
            if (left > 0 && F) plan.push([{ p: F }, left]);
        }
        for (const [tg, amt] of plan) { const T = tg.o || tg.p; if (T.card && !onBf(T.uid)) continue; damage(T, amt, src); }
        log(`${src.card.name} deals 8 damage divided among ${plan.length} target${plan.length === 1 ? '' : 's'}.`);
    },
    // ----- Razorfield Ripper -----
    ce_ripper(P, e, t, src) {
        ceGet(P, 1, src);
        const a = (G.ctxRaw && G.ctxRaw.att) || src; if (!onBf(a.uid)) return;
        const X = P.energy; a.tp += X; a.tq += X; log(`${a.card.name} gets +${X}/+${X} until end of turn.`);
    },
    ce_reattach(P, e, t, src) {
        const h = t && t.o; if (!h || !onBf(h.uid) || !isCreature(h) || !onBf(src.uid)) return;
        src.attachedTo = h.uid; src.ceAttached = true; src.artOnly = true; src.tapped = src.tapped; log(`${src.card.name} attaches to ${h.card.name}.`);
    },
    ce_unattach(P, e, t, src) { if (!onBf(src.uid) || !src.ceAttached) return; src.attachedTo = null; src.ceAttached = false; src.artOnly = false; log(`${src.card.name} becomes unattached and is a creature again.`); },
    // ----- Overclocked Electromancer -----
    async ce_electroCounter(P, e, t, src) {
        if (!onBf(src.uid) || G.active !== P.i || P.energy < 3) return;
        if (await ceMayPay(P, 3, `${src.card.name}: pay {E}{E}{E} for a +1/+1 counter?`, src.card)) putCounters(src, 1, src);
    },
    ce_electroDouble(P, e, t, src) { if (!onBf(src.uid)) return; const n = pow(src); src.tp += n; log(`${src.card.name}'s power is doubled until end of turn (+${n}).`); },
    ce_electroGain(P, e, t, src) { const n = (G.ctxRaw && G.ctxRaw.n) || 0; ceGet(P, n, src); },
    // ----- Aurora Shifter -----
    ce_shifterGain(P, e, t, src) { const n = (G.ctxRaw && G.ctxRaw.n) || 0; ceGet(P, n, src); },
    async ce_shifterCopy(P, e, t, src) {
        if (!onBf(src.uid) || G.active !== P.i || P.energy < 2) return;
        const pool = P.bf.filter(x => x !== src && ceLegalCreature(P, x));
        if (!pool.length) return;
        if (!(await ceMayPay(P, 2, `${src.card.name}: pay {E}{E} to become a copy of another creature you control?`, src.card, pool.some(c => creatureValue(c) > creatureValue(src) + 1)))) return;
        const c = ceHuman(P) ? await pickCard(P, pool, `${src.card.name}: choose another creature you control to copy`, { required: true }) : pool.slice().sort((a, b) => creatureValue(b) - creatureValue(a))[0];
        if (!c) return;
        const extra = 'Whenever this creature deals combat damage to a player, you get that many {E}.\nAt the beginning of combat on your turn, you may pay {E}{E}. When you do, this creature becomes a copy of another target creature you control, except it has this ability and "Whenever this creature deals combat damage to a player, you get that many {E}."';
        src.copyOf = src.copyOf || src.card;
        src.card = { ...c.card, id: `${c.card.id}-shift${uidSeq++}`, text: `${c.card.text || ''}\n${extra}`.trim() };
        log(`${src.copyOf.name} becomes a copy of ${c.card.name}, with Aurora Shifter's abilities.`);
    },
    // ----- Aethergeode Miner -----
    ce_blink(P, e, t, src) { if (onBf(src.uid)) rrBlinkNow(src); },
    // ----- Aetherstorm Roc -----
    async ce_roc(P, e, t, src) {
        if (!onBf(src.uid) || P.energy < 2) return;
        const sel = slPre('ce_roc'); let tg = sel && sel.v !== false && sel.v !== undefined ? onBf(sel.v) : null;
        if (!sel) { const D = G.players[(G.defender !== undefined ? G.defender : opp(P).i)]; tg = D && D !== P ? D.bf.filter(x => ceLegalCreature(P, x) && !x.tapped).sort((a, b) => creatureValue(b) - creatureValue(a))[0] : null; }
        if (!(await ceMayPay(P, 2, `${src.card.name}: pay {E}{E} for a +1/+1 counter${tg ? ` and to tap ${tg.card.name}` : ''}?`, src.card))) return;
        putCounters(src, 1, src);
        if (tg && ceLegalCreature(P, tg)) { tg.tapped = true; fire('tapped', { o: tg }); log(`${tg.card.name} is tapped.`); }
    },
    // ----- Jolted Awake -----
    async ce_jolted(P, e, t, src) {
        const sel = slPre('ce_jolted'); let c = sel && sel.v !== undefined && sel.v !== false ? sel.v : null;
        if (c && !gsT(P.gy).includes(c)) c = null;
        ceGet(P, 2, src);
        if (!c) return;
        const mv = c.card.cmc || 0;
        if (P.energy >= mv && await ceMayPay(P, mv, `${src.card.name}: pay ${mv} energy to return ${c.card.name} to the battlefield?`, c.card)) { pull(P.gy, c); log(`${c.card.name} returns to the battlefield.`); putOntoBattlefield(P, c, false); }
    },
    // ----- Unstable Amulet -----
    ce_amulet(P, e, t, src) {
        P.exile.filter(c => c.ceAmulet === src.uid).forEach(c => { c.playUntil = 0; c.ceAmulet = 0; });
        const c = P.library.pop(); if (!c) return;
        P.exile.push(c); c.ceAmulet = src.uid; c.playUntil = Infinity; c.exiledBy3 = undefined;
        log(`${P.name} ${you(P) ? 'exile' : 'exiles'} ${c.card.name}; ${you(P) ? 'you' : 'they'} may play it until another card is exiled with ${src.card.name}.`);
    },
    // ----- Amped Raptor -----
    async ce_raptor(P, e, t, src) {
        ceGet(P, 2, src);
        if (src.castFromHand !== G.turn) return;
        const out = [];
        while (P.library.length) { const c = P.library.pop(); P.exile.push(c); c.playUntil = 0; if (!/\bLand\b/.test(c.card.type)) { out.push(c); break; } }
        const c = out[0]; if (!c) return;
        log(`${P.name} ${you(P) ? 'exile' : 'exiles'} ${c.card.name}.`);
        const mv = c.card.cmc || 0;
        if (P.energy >= mv && await ceMayPay(P, mv, `${src.card.name}: pay ${mv} energy to cast ${c.card.name} from exile?`, c.card, true)) { await castFreeFrom(P, c); }
    },
    // ----- Scurry of Gremlins -----
    async ce_scurry(P, e, t, src) {
        await applyEffect(P, { t: 'token', n: 2, p: 1, q: 1, name: 'red Gremlin', kw: [] }, null, src);
        ceGet(P, P.bf.filter(isCreature).length, src);
    },
    ce_scurryPump(P, e, t, src) { P.bf.filter(isCreature).forEach(c => { c.tp += 1; if (!c.tkw.includes('haste')) c.tkw.push('haste'); c.sick = false; }); log('Creatures you control get +1/+0 and gain haste until end of turn.'); },
    // ----- Satya -----
    async ce_satya(P, e, t, src) {
        const sel = slPre('ce_satya'); let c = sel && sel.v !== undefined && sel.v !== false ? onBf(sel.v) : null;
        if (!sel) c = P.bf.filter(x => x !== src && isCreature(x) && !x.token && ceLegalCreature(P, x)).sort((a, b) => creatureValue(b) - creatureValue(a))[0] || null;
        if (c && c.token) c = null;
        if (c && onBf(src.uid) && ceLegalCreature(P, c)) {
            const tok = tokenCopyOf(P, c.card, { tapped: true });
            if (tok) { if (!G.attackers.includes(tok.uid)) G.attackers.push(tok.uid); if (src.atkTo !== undefined) tok.atkTo = src.atkTo; tok.ceSatya = G.turn; log(`${tok.card.name} enters tapped and attacking.`); }
        }
        ceGet(P, 2, src);
    },
    async ce_satyaPay(P, e, t, src) {
        if (!onBf(src.uid)) return;
        const mv = src.card.cmc || 0;
        if (P.energy >= mv && await ceMayPay(P, mv, `${src.card.name}: pay ${mv} energy or sacrifice this token?`, src.card, true)) return;
        log(`${src.card.name} is sacrificed.`); fire('sacrificed', { o: src }); dieOrLeave(src, 'gy');
    }
});
Object.assign(PRE_CMD, {
    async ce_roc(P, src) {
        const D = G.players[G.defender !== undefined ? G.defender : opp(P).i];
        const pool = D && D !== P ? D.bf.filter(x => ceLegalCreature(P, x)) : [];
        if (!pool.length) return undefined;
        const c = await pickCard(P, pool, `${src.card.name}: tap up to one target creature defending player controls`, { optional: true });
        return c ? c.uid : false;
    },
    async ce_jolted(P, src) {
        const pool = gsT(P.gy).filter(c => /\b(Artifact|Creature)\b/.test(c.card.type));
        if (!pool.length) return undefined;
        const c = await pickCard(P, pool, `${src.card.name}: choose up to one target artifact or creature card in your graveyard`, { optional: true });
        return c || false;
    },
    async ce_satya(P, src) {
        const pool = P.bf.filter(x => x !== src && isCreature(x) && !x.token && ceLegalCreature(P, x));
        if (!pool.length) return undefined;
        const c = await pickCard(P, pool, `${src.card.name}: copy up to one other nontoken creature you control`, { optional: true });
        return c ? c.uid : false;
    }
});
Object.assign(AI_PRE, {
    ce_jolted(P) { return gsT(P.gy).filter(c => /\b(Artifact|Creature)\b/.test(c.card.type) && (c.card.cmc || 0) <= P.energy + 2).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] || false; }
});
Object.assign(CMD_SCORE, { ce_racer: () => 2, ce_localized: P => (foes(P).flatMap(F => F.bf.filter(isCreature)).length > P.bf.filter(isCreature).length + 1 ? 8 : 0), ce_refinery: () => 4, ce_hourglass: () => 3, ce_hulk: () => 0, ce_ripper: () => 0, ce_reattach: () => 0, ce_unattach: () => 0, ce_blink: () => 0, ce_scurryPump: P => (P.bf.filter(c => isCreature(c) && !c.sick).length >= 3 ? 4 : 0), ce_amulet: () => 3, ce_jolted: P => (gsT(P.gy).some(c => /\b(Artifact|Creature)\b/.test(c.card.type)) ? 5 : 0) });
