// Spellslinger Duels - Fallout Commander decks (PIP) part 3: Science!, 2026-12-23. CMD ids start with pip_. Rules pack: rules/pip3.js. Test: tests/suites/pip1.js.
// Uses ceGet / ceMayPay / ceMayPayAny (15zz-ce1.js), helpers from 15zz-pip1.js, 15zz-pip2.js and 15zz-otc1.js.
const pipIsArtifact = o => /\bArtifact\b/.test(o.card.type);
const pipAttackersAt = P => (G.attackers || []).map(u => allPerms().find(x => x.uid === u)).filter(x => x && x.owner !== P.i && attackAimedAt(x, P.i));
function pipNoMax(P) { return permsBy('pipNerdRage', x => !!Rx(x).pipNerdRage && !lostAbilities(x)).some(a => { const h = a.attachedTo != null ? onBf(a.attachedTo) : null; return !!h && h.owner === P.i; }); }
Object.assign(TRIG_FN, {
    pip_myGotE: (o, ctx) => !!ctx.P && ctx.P.i === o.owner && G.active === o.owner,
    pip_enchOppTurn: (o, ctx) => o.hostPlayer !== undefined && ctx.P && ctx.P.i === o.hostPlayer,
    pip_myArtCreatureDies: (o, ctx) => !!ctx.o && (ctx.o === o || (ctx.o.owner === o.owner && isCreature(ctx.o) && pipIsArtifact(ctx.o))),
    pip_myArtAttacks: (o, ctx) => (ctx.list || []).some(x => x.owner === o.owner && pipIsArtifact(x)),
    pip_myAttackAny: (o, ctx) => (ctx.list || []).some(x => x.owner === o.owner),
    pip_hostAtk10: (o, ctx) => { const h = o.attachedTo != null ? onBf(o.attachedTo) : null; return !!h && G.players[h.owner].hand.length >= 10; },
    selfLeaves: (o, ctx) => ctx.o === o
});
// "At the beginning of combat" for every player (Overencumbered watches the enchanted opponent's turn)
{
    const f = fire;
    fire = function (ev, ctx) {
        const r = f.apply(this, arguments);
        if (ev === 'combat' && G && G.players[G.active]) f.call(this, 'pipCombatAny', { P: G.players[G.active] });
        return r;
    };
    const co = costOf;
    costOf = function (P, o) {
        const c = co.apply(this, arguments);
        if (G && o && o.card && Rx(o).pipSentry && typeof c.generic === 'number') { const n = pipAttackersAt(P).length; if (n) c.generic = Math.max(0, c.generic - n); }
        return c;
    };
    const cb = canBlock;
    canBlock = function (b, atk) {
        if (G && G.players[b.owner] && G.players[b.owner].pipNoFlyBlock === G.turn && !has(b, 'flying')) return false;
        return cb.apply(this, arguments);
    };
    // Owyn Lyons: artifacts you control have ward {1}
    const sbf = staticBuffs;
    staticBuffs = function (o) {
        const b = sbf.apply(this, arguments);
        if (G && o && o.card && pipIsArtifact(o) && !b.kw.some(k => /^ward:/.test(k)) && permsBy('pipOwynWard', x => !!Rx(x).pipOwynWard && !lostAbilities(x)).some(x => x.owner === o.owner)) b.kw.push('ward:1');
        return b;
    };
    // Curie / Rex: the copy and the borrowed abilities; C.A.M.P.: fortified land tapped for mana
    const ac = actsOf;
    actsOf = function (o) {
        const out = ac.apply(this, arguments);
        if (!G || !o || !o.card || !Rx(o).pipRex || !onBf(o.uid)) return out;
        const more = []; G.players.forEach(X => X.exile.forEach(c => { if (c.ctr && c.ctr.brain && c !== o) (Rx(c).acts || []).forEach(a => more.push(a)); }));
        return more.length ? [...out, ...more] : out;
    };
    const ts = tapSource;
    tapSource = function (P, s) {
        const r = ts.apply(this, arguments);
        if (G && s && s.card && s.uid !== undefined && /\bLand\b/.test(s.card.type)) {
            attachmentsOf(s.uid).filter(a => Rx(a).pipCamp && !lostAbilities(a)).forEach(a => { (G.trigQ = G.trigQ || []).push({ P: G.players[a.owner], o: a, effects: [cmd('pip_campCtr')], raw: { color: s.color || null } }); });
        }
        return r;
    };
    // HELIOS One and Behemoth-like "Pay X {E}": X and the target (with that mana value) are chosen as the ability is activated
    const act = activate;
    activate = async function (P, o, a, presetTarget, presetX) {
        if (a && a.pipHelios && presetTarget === undefined) {
            if (P.energy < 1) return false;
            const x = otcHuman(P) ? await askNumber(P, `${o.card.name}: pay X energy (the target's mana value)`, 1, P.energy, Math.min(2, P.energy), { card: o.card, ok: 'Choose X' }) : (() => { const pool = allPerms().filter(p => !/\bLand\b/.test(p.card.type) && p.owner !== P.i && (p.card.cmc || 0) >= 1 && (p.card.cmc || 0) <= P.energy); return pool.length ? Math.max(...pool.map(p => p.card.cmc || 0)) : 0; })();
            if (!x) return false;
            const pool = allPerms().filter(p => !/\bLand\b/.test(p.card.type) && (p.card.cmc || 0) === x && slLegal(P, p)); if (!pool.length) { if (otcHuman(P)) toast(`No nonland permanent with mana value ${x}.`); return false; }
            const T = otcHuman(P) ? await pickCard(P, pool, `${o.card.name}: destroy target nonland permanent with mana value ${x}`, { optional: true }) : pool.filter(p => p.owner !== P.i).sort((p, q) => permValue(q) - permValue(p))[0];
            if (!T) return false;
            P.energy -= x; log(`${P.name} ${you(P) ? 'pay' : 'pays'} ${x} energy.`);
            const r = await act.call(this, P, o, a, { o: T }, presetX);
            if (r === false) P.energy += x;
            return r;
        }
        return act.apply(this, arguments);
    };
    // Vault 13: the cards stay exiled until the Saga leaves the battlefield
    const lb = leaveBattlefield;
    leaveBattlefield = function (o, dest) {
        const held = o && o.pipV13 && o.pipV13.length ? o.pipV13.slice() : null;
        const r = lb.apply(this, arguments);
        if (held && o.pipV13 && o.pipV13.length) { o.pipV13 = []; held.forEach(c => { const H = G.players.find(X => X.exile.includes(c)); if (H) { pull(H.exile, c); putOntoBattlefield(G.players[c.pipV13Owner], c, false); log(`${c.card.name} returns to the battlefield.`); } }); }
        return r;
    };
    // Arcade Gannon: once each of your turns, cast an artifact or Human spell from your graveyard with mana value up to its quest counters
    const cao = castAsOk;
    castAsOk = function (P, o, mode) {
        if (mode === 'goCoram' && o && G && G.active === P.i && P.pipGannonTurn !== G.turn && P.gy.includes(o) && Rx(o).kind !== 'land' && (pipIsArtifact(o) || hasType(o, 'Human')) && P.bf.some(x => Rx(x).pipGannon && !lostAbilities(x) && (o.card.cmc || 0) <= (x.ctr.quest || 0))) return true;
        return cao.apply(this, arguments);
    };
    const cs = castSpell;
    castSpell = async function (P, o) {
        const viaG = o && o.castAs === 'goCoram' && P.pipGannonTurn !== G.turn && P.gy.includes(o) && (pipIsArtifact(o) || hasType(o, 'Human')) && P.bf.some(x => Rx(x).pipGannon && !lostAbilities(x) && (o.card.cmc || 0) <= (x.ctr.quest || 0)) && !(o.pipMilledTurn === G.turn && P.bf.some(x => Rx(x).pipRaul)) && !(typeof goCoramOn === 'function' && goCoramOn(P));
        const r = await cs.apply(this, arguments);
        if (viaG && r !== false) P.pipGannonTurn = G.turn;
        return r;
    };
}
const pipRobot3Card = () => pipRobotCard();
const pipCounterKinds = ['+1/+1 counter', 'first strike counter', 'trample counter'];
Object.assign(PRE_CMD, {
    async pip_v13I(P, src) { const out = []; for (const X of G.players.filter(x => !x.out)) { const pool = X.bf.filter(c => c !== src && (isCreature(c) || /\bEnchantment\b/.test(c.card.type)) && slLegal(P, c)); if (!pool.length) continue; const c = await pickCard(P, pool, `${src.card.name}: exile up to one other target enchantment or creature ${X.i === P.i ? 'you control' : X.name + ' controls'}`, { optional: true }); if (c) out.push(c.uid); } return out; },
    async pip_behemoth(P, src) { const pool = allPerms().filter(p => !/\bLand\b/.test(p.card.type) && slLegal(P, p)); return pool.length ? (await pickCard(P, pool, `${src.card.name}: target a nonland permanent`, { optional: true }) || null) : null; },
    async pip_shaun(P, src) { const pool = (G.attackers || []).map(u => onBf(u)).filter(x => x && x.owner === P.i && x !== src && /\bLegendary\b/.test(x.card.type) && isCreature(x)); return pool.length ? (await pickCard(P, pool, `${src.card.name}: copy which attacking legendary creature?`, { optional: true }) || null) : null; },
    async pip_rexBrain(P, src) { const pool = G.players.flatMap(X => gsT(X.gy).filter(c => /\bCreature\b/.test(c.card.type))); return pool.length ? (await pickCard(P, pool, `${src.card.name}: choose a creature card in a graveyard`, { required: true })) : null; },
    async pip_safe(P, src) { const fs = foes(P); if (fs.length <= 1) return fs[0] ? fs[0].i : null; const i = await askMode(P, `${src.card.name}: target opponent`, fs.map(x => x.name)); return fs[i].i; },
    async pip_campCtr(P, src) { const pool = P.bf.filter(isCreature); return pool.length ? (await pickCard(P, pool, `${src.card.name}: put a +1/+1 counter on target creature you control`, { required: true })) : null; },
    async pip_enduranceBobble(P, src) { const x = P.bf.filter(o => hasType(o, 'Bobblehead')).length; const out = []; let pool = P.bf.filter(isCreature); for (let k = 0; k < x && pool.length; k++) { const c = await pickCard(P, pool, `${src.card.name}: up to ${x} target creatures you control (${k + 1} of ${x}; skip to stop)`, { optional: true }); if (!c) break; out.push(c.uid); pool = pool.filter(y => y !== c); } return out; }
});
Object.assign(AI_PRE, {
    pip_v13I: (P, src) => { const out = []; for (const X of G.players.filter(x => !x.out)) { const pool = X.bf.filter(c => c !== src && (isCreature(c) || /\bEnchantment\b/.test(c.card.type))); if (!pool.length) continue; if (X.i === P.i) continue; out.push(pool.sort((a, b) => permValue(b) - permValue(a))[0].uid); } return out; },
    pip_behemoth: (P, src) => allPerms().filter(p => !/\bLand\b/.test(p.card.type) && p.owner !== P.i && (p.card.cmc || 0) <= P.energy).sort((a, b) => permValue(b) - permValue(a))[0] || null,
    pip_shaun: (P, src) => (G.attackers || []).map(u => onBf(u)).filter(x => x && x.owner === P.i && x !== src && /\bLegendary\b/.test(x.card.type) && isCreature(x)).sort((a, b) => creatureValue(b) - creatureValue(a))[0] || null,
    pip_rexBrain: (P, src) => G.players.flatMap(X => gsT(X.gy).filter(c => /\bCreature\b/.test(c.card.type))).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] || null,
    pip_safe: (P, src) => (foes(P)[0] || {}).i,
    pip_campCtr: (P, src) => P.bf.filter(isCreature).sort((a, b) => creatureValue(b) - creatureValue(a))[0] || null,
    pip_enduranceBobble: (P, src) => { const x = P.bf.filter(o => hasType(o, 'Bobblehead')).length; return P.bf.filter(isCreature).sort((a, b) => creatureValue(b) - creatureValue(a)).slice(0, x).map(c => c.uid); }
});
Object.assign(CMD, {
    pip_robotTapped(P) { otcMakeTok(P, pipRobotCard(), { tapped: true }); },
    pip_scribe(P) { P.bf.filter(isCreature).forEach(c => { c.tp += 1; c.tq += 1; }); log('Creatures you control get +1/+1 until end of turn.'); },
    pip_overETB(P, e, t, src) { const X = src.hostPlayer !== undefined ? G.players[src.hostPlayer] : null; if (!X) return; makeArtifactToken(X, 'clue'); makeArtifactToken(X, 'food'); makeArtifactToken(X, 'junk'); },
    async pip_overCombat(P, e, t, src) {
        const X = G.players[src.hostPlayer]; if (!X || G.active !== X.i) return;
        const n = X.bf.filter(pipIsArtifact).length;
        const plan = n > 0 ? planPayment(X, parseCost(`{${n}}`)) : [];
        let pay = false;
        if (n === 0) pay = true;
        else if (plan) pay = otcHuman(X) ? await askYes(X, `${src.card.name}: pay {${n}} so your creatures can attack this combat?`, { card: src.card, yes: `Pay {${n}}`, no: "Don't pay" }) : X.bf.some(canAttackWith);
        if (pay && plan) { plan.forEach(s => tapSource(X, s)); if (n) log(`${X.name} pays {${n}} for ${src.card.name}.`); }
        else { X.pipNoAtk = G.turn + ':' + (G.extraCombatOn || 0); log(`${X.name}'s creatures can't attack this combat.`); }
    },
    pip_sentryE(P, e, t, src) { const n = pipAttackersAt(P).length; if (n) ceGet(P, n, src); },
    async pip_sentryCtr(P, e, t, src) { if (P.energy < 3) return; if (!(await ceMayPay(P, 3, `${src.card.name}: pay {E}{E}{E} to put a +1/+1 counter on each creature you control?`, src.card, P.bf.filter(isCreature).length >= 2))) return; P.bf.filter(isCreature).forEach(c => putCounters(c, 1, src)); },
    async pip_v13I(P, e, t, src) {
        const sel = slPre('pip_v13I'); const ids = sel && sel.v ? sel.v : [];
        src.pipV13 = src.pipV13 || [];
        ids.forEach(u => { const c = onBf(u); if (!c) return; c.pipV13Owner = c.realOwner !== undefined ? c.realOwner : c.owner; const own = c.owner; leaveBattlefield(c, 'exile'); src.pipV13.push(c); });
        log(`${src.card.name} exiles ${src.pipV13.length} permanent${src.pipV13.length === 1 ? '' : 's'}.`);
    },
    async pip_v13III(P, e, t, src) {
        const held = (src.pipV13 || []).filter(c => G.players.some(X => X.exile.includes(c))); src.pipV13 = [];
        if (!held.length) return;
        let back = [];
        if (held.length <= 2) back = held;
        else if (otcHuman(P)) { const rest = held.slice(); for (let k = 0; k < 2; k++) { const c = await pickCard(P, rest, `${src.card.name}: return two exiled cards to the battlefield (${k + 1} of 2)`, { required: true }); back.push(c); pull(rest, c); } }
        else back = held.slice().sort((a, b) => (b.owner === P.i ? 1 : -1) * 0 + permValue(b) - permValue(a)).slice(0, 2);
        held.forEach(c => { const H = G.players.find(X => X.exile.includes(c)); if (!H) return; pull(H.exile, c); const owner = G.players[c.pipV13Owner !== undefined ? c.pipV13Owner : c.owner]; if (back.includes(c)) { putOntoBattlefield(owner, c, false); log(`${c.card.name} returns to the battlefield.`); } else { owner.library.unshift(c); log(`${c.card.name} goes on the bottom of ${owner.name}'s library.`); } });
    },
    pip_curieDraw(P, e, t, src) { drawCards(P, Math.max(0, Number(src.card.power) || 0)); },
    pip_curieCopy(P, e, t, src) {
        const x = src.pipExiled; src.pipExiled = null; if (!x || !onBf(src.uid)) return;
        src.copyOf = src.copyOf || src.card; src.card = { ...x.card, id: `${x.card.id}-curie${uidSeq++}`, text: `${x.card.text || ''}\nWhenever this creature deals combat damage to a player, draw cards equal to its base power.`.trim() }; delete src.card._r; permVer++;
        log(`${src.copyOf.name} becomes a copy of ${x.card.name}.`);
    },
    async pip_investigate(P, e, t, src) { if (otcHuman(P) && !(await askYes(P, `${src.card.name}: investigate?`, { card: src.card, yes: 'Investigate', no: 'No' }))) return; makeArtifactToken(P, 'clue'); },
    async pip_assaultron(P, e, t, src) {
        const mine = (G.attackers || []).map(u => onBf(u)).filter(x => x && x.owner === P.i && pipIsArtifact(x) && isCreature(x));
        for (const a of mine) {
            if (P.energy < 1) return;
            if (!(await ceMayPay(P, 1, `${src.card.name}: pay {E} to put a counter on ${a.card.name}?`, src.card, true))) continue;
            let i = 0; if (otcHuman(P)) i = await askMode(P, `${src.card.name}: choose a counter for ${a.card.name}`, pipCounterKinds);
            if (i === 0) putCounters(a, 1, src); else { const k = i === 1 ? 'first strike' : 'trample'; a.ctr[k] = (a.ctr[k] || 0) + 1; log(`${a.card.name} gets a ${k} counter.`); }
        }
    },
    pip_motherE(P, e, t, src) { const F = foes(P).slice().sort((a, b) => b.bf.filter(l => /\bLand\b/.test(l.card.type) && !/\bBasic\b/.test(l.card.type)).length - a.bf.filter(l => /\bLand\b/.test(l.card.type) && !/\bBasic\b/.test(l.card.type)).length)[0]; if (!F) return; const n = F.bf.filter(l => /\bLand\b/.test(l.card.type) && !/\bBasic\b/.test(l.card.type)).length; if (n) ceGet(P, n, src); },
    async pip_motherAtk(P, e, t, src) {
        if (P.energy < 4 || !(await ceMayPay(P, 4, `${src.card.name}: pay {E}{E}{E}{E} to destroy a nonbasic land?`, src.card, true))) return;
        const D = atkDef(src); if (!D) return;
        const lands = D.bf.filter(l => /\bLand\b/.test(l.card.type) && !/\bBasic\b/.test(l.card.type) && slLegal(P, l));
        if (lands.length) { const L = otcHuman(P) && lands.length > 1 ? await pickCard(P, lands, `${src.card.name}: destroy a nonbasic land`, { required: true }) : lands.sort((a, b) => permValue(b) - permValue(a))[0]; if (L) destroy(L, src.card.name); }
        D.pipNoFlyBlock = G.turn; log(`${D.name}'s creatures without flying can't block this turn.`);
    },
    async pip_plasma(P, e, t, src) {
        const T = t && t.o; const att = onBf(src.attachedTo); if (!T || !att || !onBf(T.uid)) return;
        if (!(G.blocks[att.uid] || []).includes(T.uid)) return;
        if (rand(2) === 0) { leaveBattlefield(T, 'exile'); log(`${src.card.name}: the coin flip is won; ${T.card.name} is exiled.`); } else { log(`${src.card.name}: the coin flip is lost.`); damage(T, 1, src); }
    },
    async pip_eradicator(P, e, t, src) {
        const c = P.library.pop(); if (!c) return; log(`${P.name} exiles ${c.card.name}.`);
        let getE = true;
        if (otcHuman(P)) getE = await askYes(P, `${src.card.name}: get {E}{E}? (If you don't, you may play ${c.card.name} this turn.)`, { card: src.card, yes: 'Get {E}{E}', no: 'Play the card' });
        else getE = /\bLand\b/.test(c.card.type) ? false : (c.card.cmc || 0) > (P.pool || []).length + 3;
        if (getE) { P.exile.push(c); ceGet(P, 2, src); } else exilePlayFrom(P, P, c, G.turn);
    },
    pip_electro(P, e, t, src) { const it = G.lastCountered; const n = it && it.o ? (it.o.card.cmc || 0) : 0; if (n) ceGet(P, n, src); },
    pip_rexHit(P, e, t, src) { const X = (src.hitTurn && src.hitTurn.players && G.players[src.hitTurn.players[src.hitTurn.players.length - 1]]) || pipOpp(P); doMill(X, 2); ceGet(P, 2, src); },
    pip_rexBrain(P, e, t, src) { const sel = slPre('pip_rexBrain'); const c = sel && sel.v ? sel.v : null; if (!c) return; const X = G.players.find(Y => gsT(Y.gy).includes(c)); if (!X) return; pull(X.gy, c); c.ctr = c.ctr || {}; c.ctr.brain = 1; G.players[c.owner].exile.push(c); log(`${c.card.name} is exiled with a brain counter.`); },
    pip_shaun(P, e, t, src) {
        const sel = slPre('pip_shaun'); const T = sel && sel.v && onBf(sel.v.uid) ? sel.v : null; if (!T) return;
        const typ = T.card.type.replace(/\bLegendary\s+/, '').replace(/^(?!.*\bArtifact\b)/, 'Artifact ').replace(/^(Artifact )?(.*)$/, (m, a, b) => `${a || ''}${b}`);
        const withSynth = /\bSynth\b/.test(typ) ? typ : (/—/.test(typ) ? `${typ} Synth` : `${typ} — Synth`);
        const nc = { ...T.card, type: withSynth }; delete nc._r;
        const tok = tokenCopyOf(P, nc, { tapped: true }); G.attackers = G.attackers || []; G.attackers.push(tok.uid); if (T.atkTo !== undefined) tok.atkTo = T.atkTo;
        log(`${tok.card.name} enters tapped and attacking as a Synth artifact copy.`);
    },
    pip_shaunLeaves(P, e, t, src) { P.bf.filter(x => x.token && hasType(x, 'Synth')).forEach(x => leaveBattlefield(x, 'exile')); },
    async pip_v112III(P, e, t, src) {
        const n = await ceMayPayAny(P, `${src.card.name}: pay any amount of {E}`, src.card, Math.min(P.energy, 3)); if (!n) return;
        P.library = shuffle(P.library); const got = []; for (let i = 0; i < n && P.library.length; i++) { const c = P.library.pop(); P.exile.push(c); got.push(c); }
        log(`${P.name} exiles ${got.length} card${got.length === 1 ? '' : 's'} from the top of their library.`); if (!got.length) return;
        const c = otcHuman(P) ? await pickCard(P, got, `${src.card.name}: play one of these cards without paying its mana cost`, { optional: true }) : got.filter(x => !/\bLand\b/.test(x.card.type)).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
        if (c) { pull(P.exile, c); exilePlayFrom(P, P, c, G.turn); c.freeCast = true; }
    },
    async pip_t45(P, e, t, src) {
        const h = onBf(src.attachedTo); if (!h || P.energy < 1) return;
        if (!(await ceMayPay(P, 1, `${src.card.name}: pay {E} to untap ${h.card.name} and put a counter on it?`, src.card, true))) return;
        h.tapped = false; let i = 0; if (otcHuman(P)) i = await askMode(P, `${src.card.name}: choose a counter`, ['menace', 'trample', 'lifelink']); const k = ['menace', 'trample', 'lifelink'][i];
        h.ctr[k] = (h.ctr[k] || 0) + 1; log(`${h.card.name} is untapped and gets a ${k} counter.`);
    },
    pip_helios(P, e, t, src) { const T = t && t.o; if (T && onBf(T.uid)) destroy(T, src.card.name); },
    pip_nerd(P, e, t, src) { const h = onBf(src.attachedTo); if (h) { h.tp += 10; h.tq += 10; log(`${h.card.name} gets +10/+10 until end of turn.`); } },
    pip_robobrainE(P, e, t, src) { const n = P.bf.filter(x => isCreature(x) && pipIsArtifact(x)).length; if (n) ceGet(P, n, src); },
    async pip_robobrainDraw(P, e, t, src) { if (P.energy < 3) return; if (await ceMayPay(P, 3, `${src.card.name}: pay {E}{E}{E} to draw a card?`, src.card, true)) drawCards(P, 1); },
    pip_bottleCap(P, e, t, src) {
        const T = t && (t.o || t.p); if (!T) return;
        let ex = 0; if (T.card) { const need = isCreature(T) ? Math.max(0, tou(T) - (T.dmg || 0)) : /\bPlaneswalker\b/.test(T.card.type) ? (T.ctr.loyalty || 0) : 5; ex = Math.max(0, 5 - need); }
        damage(T, 5, src); for (let i = 0; i < ex; i++) { const tr = makeArtifactToken(P, 'treasure'); tr.tapped = true; } if (ex) log(`${src.card.name}: ${ex} excess damage - ${ex} tapped Treasure token${ex === 1 ? '' : 's'}.`);
    },
    async pip_behemoth(P, e, t, src) {
        const sel = slPre('pip_behemoth'); const T = sel && sel.v && onBf(sel.v.uid || sel.v) ? onBf(sel.v.uid || sel.v) : null; if (!T) return;
        const mv = T.card.cmc || 0; if (P.energy < mv) return;
        if (!(await ceMayPay(P, mv, `${src.card.name}: pay ${mv} energy to destroy ${T.card.name}?`, src.card, true))) return; destroy(T, src.card.name);
    },
    pip_campCtr(P, e, t, src) {
        const sel = slPre('pip_campCtr'); const T = sel && sel.v ? onBf(sel.v.uid || sel.v) : P.bf.filter(isCreature)[0]; if (!T) return;
        putCounters(T, 1, src); const col = G.ctxRaw && G.ctxRaw.color; if (col && (T.card.colors || []).includes(col)) makeArtifactToken(P, 'junk');
    },
    pip_fortify(P, e, t, src) { const L = t && t.o; if (!L || !onBf(L.uid) || !/\bLand\b/.test(L.card.type) || L.owner !== P.i) return; src.attachedTo = L.uid; attVer++; log(`${src.card.name} is attached to ${L.card.name}.`); },
    pip_enduranceBobble(P, e, t, src) { const sel = slPre('pip_enduranceBobble'); (sel && sel.v ? sel.v : []).map(u => onBf(u)).filter(Boolean).forEach(c => { c.tp += 1; c.tkw = c.tkw || []; c.tkw.push('indestructible'); }); },
    pip_safeETB(P, e, t, src) { src.pipSafe = []; for (let i = 0; i < 2 && P.library.length; i++) { const c = P.library.pop(); c.pipFaceDown = true; P.exile.push(c); src.pipSafe.push(c); } log(`${src.card.name} exiles the top two cards of ${P.name}'s library face down.`); },
    async pip_safe(P, e, t, src) {
        const sel = slPre('pip_safe'); const F = sel && sel.v !== undefined && G.players[sel.v] ? G.players[sel.v] : foes(P)[0]; if (!F || !onBf(src.uid)) return;
        const pick = async (X, who) => otcHuman(X) ? (await askMode(X, `${src.card.name}: secretly choose 1, 2 or 3`, ['1', '2', '3'])) + 1 : rand(3) + 1;
        const a = await pick(P), b = await pick(F); log(`${src.card.name}: ${P.name} chooses ${a}, ${F.name} chooses ${b}.`);
        if (a === b) { const held = (src.pipSafe || []).slice(); fire('sacrificed', { o: src }); dieOrLeave(src, 'gy'); held.forEach(c => { const H = G.players.find(X => X.exile.includes(c)); if (H) { pull(H.exile, c); G.players[c.owner].hand.push(c); c.pipFaceDown = false; } }); log(`The choices match: ${held.length} card${held.length === 1 ? '' : 's'} go to their owners' hands.`); }
        else { const c = P.library.pop(); if (c) { c.pipFaceDown = true; P.exile.push(c); (src.pipSafe = src.pipSafe || []).push(c); log(`${src.card.name} exiles the top card of ${P.name}'s library face down.`); } }
    },
    pip_intBobble(P, e, t, src) { drawCards(P, P.bf.filter(o => hasType(o, 'Bobblehead')).length); }
});
