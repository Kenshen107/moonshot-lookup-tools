// Spellslinger Duels - engine pieces for Commander precon plan Round 1 (2026-12-16). Wordings: rules/pc1.js. CMD ids start with p1_.
// Decks: Token Triumph (SCD), Exquisite Invention (C18), Lorehold Legacies (C21), Witherbloom Witchcraft (C21), Draconic Destruction (SCD).
// p0Human, slPre, slLegal, frMulti and friends come from 15zz-pc0.js / 15x-casting.js / 15r-fivedecks.js.

const p1Human = P => p0Human(P);
const p1IsArt = o => /\bArtifact\b/.test(o.card.type);
const p1AtkTo = a => (a.atkTo !== undefined && a.atkTo !== null ? a.atkTo : G.defender);

// ---- Trigger filters ----
TRIG_FN.p1_atk3 = (o, ctx) => !!ctx.list && ctx.list.filter(x => x.owner === o.owner).length >= 3;
TRIG_FN.p1_selfAttacks = (o, ctx) => !!ctx.list && ctx.list.includes(o);
TRIG_FN.p1_selfLeaves = (o, ctx) => ctx.o === o;
TRIG_FN.p1_myArtCreature = (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && p1IsArt(ctx.o) && isCreature(ctx.o);
TRIG_FN.p1_otherArtMine = (o, ctx) => !!ctx.o && ctx.o !== o && ctx.o.owner === o.owner && p1IsArt(ctx.o);
TRIG_FN.p1_hostActivated = (o, ctx) => !!ctx.o && ctx.o.uid === o.attachedTo && !ctx.mana;
TRIG_FN.p1_gainedAny = (o, ctx) => lifeGainedNow(G.players[o.owner]) >= 1;
TRIG_FN.p1_gained3 = (o, ctx) => lifeGainedNow(G.players[o.owner]) >= 3;
TRIG_FN.p1_myFight = (o, ctx) => !!ctx.o && ctx.o.owner === o.owner;

// ---- The raw event of the trigger being put on the stack (for choices made as it goes on) ----
{
    const pt = putTriggers;
    putTriggers = async function (P, source, effects, ctxObj, ctxCount, raw) { G.p1Raw = raw || null; try { return await pt.apply(this, arguments); } finally { G.p1Raw = null; } };
}

// ---- 'fights' event: every fight (the core effects; the other card packs' own fights call p1Fight too) ----
function p1Fight(a, b) { if (a && onBf(a.uid)) fire('fights', { o: a, other: b }); if (b && b !== a && onBf(b.uid)) fire('fights', { o: b, other: a }); }

// ---- Watchers on fire: Curse of Bounty, Hunter's Prowess, Sarkhan's emblem ----
{
    const f = fire;
    fire = function (ev, ctx = {}) {
        const r = f.apply(this, arguments);
        try {
            if (G && !G.over && ev === 'attacks' && ctx.list && ctx.list.length) {
                allPerms().filter(s => Rx(s).p1Bounty && !lostAbilities(s) && s.hostPlayer !== undefined).forEach(s => {
                    const owner = G.players[s.owner], at = ctx.list.filter(a => p1AtkTo(a) === s.hostPlayer);
                    if (!at.length || !owner || owner.out) return;
                    const opps = [...new Set(at.map(a => a.owner).filter(i => i !== owner.i))];
                    (G.trigQ = G.trigQ || []).push({ P: owner, o: s, effects: [cmd('p1_bounty', { who: opps })] });
                });
            }
            if (G && !G.over && ev === 'hitPlayer' && ctx.src && ctx.src.p1Draw === G.turn && (ctx.n || 0) > 0 && onBf(ctx.src.uid)) { const X = ctrl(ctx.src); if (X && !X.out) { log(`${ctx.src.card.name} draws ${ctx.n} card${ctx.n === 1 ? '' : 's'} (Hunter's Prowess).`); drawCards(X, ctx.n); } }
            if (G && !G.over && ev === 'end') G.players.forEach(X => { if (X.p1SarkhanEmblem && !X.out && G.active === X.i && X.hand.length) { const n = X.hand.length; discardMark(X.hand); X.gy.push(...X.hand.splice(0)); noteDiscard(X, n); log(`${X.name} ${you(X) ? 'discard' : 'discards'} ${you(X) ? 'your' : 'their'} hand (Sarkhan's emblem).`); } });
        } catch (err) { /* never let a watcher stop the game */ }
        return r;
    };
    // Sarkhan's emblem: two additional cards in your draw step
    if (typeof slLibraryDrawStep === 'function') {
        const sd = slLibraryDrawStep;
        slLibraryDrawStep = async function (P) { if (P && P.p1SarkhanEmblem) { drawCards(P, 2); log(`${P.name} ${you(P) ? 'draw' : 'draws'} two additional cards (Sarkhan's emblem).`); } return sd.apply(this, arguments); };
    }
}

// ---- Static effects: Varchild's Survivors, Losheel's prevention, Hunter... ----
{
    const bar = cmdBarredFrom;
    cmdBarredFrom = function (o, i) {
        if (G && i != null && o && o.uid !== undefined && hasType(o, 'Survivor') && o.owner !== i && allPerms().some(v => v.owner === i && Rx(v).p1Varchild && !lostAbilities(v))) return true; // they can't attack Varchild's controller
        return bar.apply(this, arguments);
    };
    const cb = canBlock;
    canBlock = function (b, atk) {
        if (G && b && hasType(b, 'Survivor') && allPerms().some(v => v.owner !== b.owner && Rx(v).p1Varchild && !lostAbilities(v))) return false; // Survivors can't block
        return cb.apply(this, arguments);
    };
    const dm = damage;
    damage = function (target, n, src) {
        if (G && n > 0 && G.inCombatDamage && G.noPrevent !== G.turn && target && target.uid !== undefined && target.card && isCreature(target) && p1IsArt(target) && (G.attackers || []).includes(target.uid) && G.players[target.owner].bf.some(l => Rx(l).p1Losheel && !lostAbilities(l))) { log(`${n} combat damage to ${target.card.name} is prevented (Losheel).`); return; }
        const before = target && target.uid !== undefined ? (target.dmg || 0) : 0;
        const r = dm.apply(this, arguments);
        if (G && target && target.uid !== undefined && (target.dmg || 0) > before) G.p1LastDamaged = target;
        return r;
    };
}

// ---- Costs: Rout's flash tax, the life-gained cuts, Marshland Bloodcaster ----
{
    const co = costOf;
    costOf = function (P, o) {
        let c = co.apply(this, arguments);
        if (!o || !o.card || !G) return c;
        const R = Rx(o);
        if (o.p1LifeMV !== undefined) c = { ...c, generic: 0, W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 }; // Marshland Bloodcaster: life instead of the mana cost
        if (R.p1FlashTax && P && !(G.active === P.i && MAIN.includes(G.phase) && !G.stack.length && G.priority === null)) c = { ...c, generic: (c.generic || 0) + R.p1FlashTax };
        if (P) {
            let cut = 0;
            if (R.p1LifeCut === 'self') cut += lifeGainedNow(P);
            if (R.kind === 'creature') cut += P.bf.filter(x => Rx(x).p1LifeCut === 'creature' && !lostAbilities(x)).length * lifeGainedNow(P);
            if (cut > 0) c = { ...c, generic: Math.max(0, (c.generic || 0) - cut) };
        }
        if (o.p1NoMana) c = { ...c, generic: 0, W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 }; // Geode Golem: without paying its mana cost
        return c;
    };
    const cc = canCastNow;
    canCastNow = function (P, o) {
        if (o && o.card && Rx(o).p1Need && FR_MULTI[Rx(o).p1Need].pool(P, 0, o).length < FR_MULTI[Rx(o).p1Need].min) return false; // two target creatures are needed to cast it (601.2c)
        const ok = cc.apply(this, arguments);
        if (!ok && o && o.card && Rx(o).p1FlashTax && P && (P.hand.includes(o) || P.command.includes(o)) && (G.stack.length || G.priority !== null || G.active !== P.i || !MAIN.includes(G.phase))) { // Rout: flash for {2} more
            const was = P.flashTurn; P.flashTurn = G.turn;
            try { return cc.apply(this, arguments); } finally { P.flashTurn = was; }
        }
        return ok;
    };
    const pf = payFor;
    payFor = function (P, o) {
        const ok = pf.apply(this, arguments);
        if (ok && o && o.p1LifeMV !== undefined && o.p1LifeMV > 0) { P.life -= o.p1LifeMV; log(`${P.name} ${you(P) ? 'pay' : 'pays'} ${o.p1LifeMV} life instead of the mana cost of ${o.card.name}.`); o.p1LifeMV = 0; }
        return ok;
    };
    const cs = castSpell;
    castSpell = async function (P, o) {
        if (G && P && o && o.card && P.p1LifeNext === G.turn && o.p1LifeMV === undefined && !(o.card.type && /\bLand\b/.test(o.card.type))) {
            P.p1LifeNext = 0; // "the next spell you cast this turn"
            const mv = (o.card.cmc || 0) + (Rx(o).cost.x ? (o.xVal || 0) * xMult(o) : 0);
            if (mv > 0 && P.life > mv) {
                const yes = p1Human(P) ? await askYes(P, `Marshland Bloodcaster: pay ${mv} life rather than the mana cost of ${o.card.name}?`, { card: o.card, yes: `Pay ${mv} life`, no: 'Pay mana' }) : (mv >= 3 && P.life - mv >= 14);
                if (yes) o.p1LifeMV = mv;
            }
        }
        try { return await cs.apply(this, arguments); } finally { if (o) delete o.p1LifeMV; }
    };
    // Dragonkin Berserker: boast abilities cost {1} less for each Dragon you control
    const ac = actCost;
    actCost = function (o, a) {
        let c = ac.apply(this, arguments);
        if (a && a.once && a.onlyIf === '~ attacked this turn' && G && o && o.owner !== undefined) {
            const P = G.players[o.owner];
            const cut = P.bf.filter(x => Rx(x).p1Boast && !lostAbilities(x)).length * P.bf.filter(x => hasType(x, 'Dragon')).length;
            if (cut > 0) c = { ...c, generic: Math.max(0, (c.generic || 0) - cut) };
        }
        return c;
    };
    // Pillager: spells only from the exiled cards
    const cpl = canPlayLand;
    canPlayLand = function (P, o) { if (o && o.p1SpellsOnly) return false; return cpl.apply(this, arguments); };
}

// ---- Osgir: {X}, {T}, exile an artifact card with mana value X from your graveyard (a cost) ----
{
    const eligible = (P, o, a) => P.gy.filter(c => p1IsArt(c) && actPlan(P, o, a, c.card.cmc || 0));
    const ca = canActivate;
    canActivate = function (P, o, a) {
        if (a && a.cost && a.cost.p1ExileArtX && !o.p1Paying) return !G.over && !needled(o, a) && actTimingOk(P, a) && eligible(P, o, a).length > 0;
        return ca.apply(this, arguments);
    };
    const ac = activate;
    activate = async function (P, o, a, presetTarget, presetX) {
        if (!(a && a.cost && a.cost.p1ExileArtX) || o.p1Paying) return ac.apply(this, arguments);
        if (!canActivate(P, o, a)) return false;
        const pool = eligible(P, o, a);
        const card = await pickOwn(P, pool, `${o.card.name}: exile an artifact card from your graveyard (X is its mana value)`, { rank: (x, y) => (y.card.cmc || 0) - (x.card.cmc || 0) });
        if (!card) return false;
        const x = card.card.cmc || 0;
        pull(P.gy, card); P.exile.push(card); o.p1Exiled = card;
        log(`${P.name} ${you(P) ? 'exile' : 'exiles'} ${card.card.name} from ${you(P) ? 'your' : 'their'} graveyard (X = ${x}).`);
        o.p1Paying = true;
        let ok = false;
        try { ok = await ac.call(this, P, o, a, presetTarget, x); } finally { o.p1Paying = false; }
        if (!ok) { pull(P.exile, card); P.gy.push(card); o.p1Exiled = null; }
        return ok;
    };
}

// ---- Target kinds for Tawnos; a person's choices for Reconstruct History / Reckless Spite ----
{
    const vt = validTargets;
    validTargets = function (P, e, src) {
        if (e && e.target === 'p1_myArtifactAbility') return G.stack.filter(it => it.kind !== 'spell' && it.P === P && it.o && it.o.card && p1IsArt(it.o)).map(item => ({ item }));
        return vt.apply(this, arguments);
    };
}
FR_MULTI.p1spite = {
    title: 'destroy a nonblack creature (exactly two)', max: () => 2, min: 2,
    pool: P => allPerms().filter(c => frLegalCreature(P, c) && !(c.card.colors || []).includes('B')),
    ai: (P, pool) => {
        const foesC = pool.filter(x => x.owner !== P.i).sort((a, b) => creatureValue(b) - creatureValue(a));
        return foesC.slice(0, 2);
    }
};
const P1_RECON_TYPES = [['artifact', /\bArtifact\b/], ['enchantment', /\bEnchantment\b/], ['instant', /\bInstant\b/], ['sorcery', /\bSorcery\b/], ['planeswalker', /\bPlaneswalker\b/]];
{
    const fc = frMultiChoose, fa = frMultiAI;
    frMultiChoose = async function (P, src, kind, x) {
        if (kind === 'p1recon') {
            const out = [], name = src && src.card ? src.card.name : 'Reconstruct History';
            for (const [nm, re] of P1_RECON_TYPES) {
                const pool = gsT(P.gy).filter(c => re.test(c.card.type) && !out.includes(c) && c !== src);
                if (!pool.length) continue;
                const c = await pickOwn(P, pool, `${name}: choose up to one target ${nm} card in your graveyard`, { optional: true, rank: (a, b) => aiKeepValue(P, b) - aiKeepValue(P, a) });
                if (c) out.push(c);
            }
            return { list: out };
        }
        const cfg = FR_MULTI[kind];
        if (cfg && cfg.min && p1Human(P)) { // exactly N targets (Reckless Spite)
            const pool = cfg.pool(P, x, src).slice(), out = [], name = src && src.card ? src.card.name : 'Spell';
            if (pool.length < cfg.min) return null;
            for (let k = 0; k < cfg.min; k++) { const c = await pickCard(P, pool, `${name}: ${cfg.title} (${k + 1} of ${cfg.min})`, { required: true }); if (!c) return null; out.push(c); pool.splice(pool.indexOf(c), 1); }
            return { list: out };
        }
        return fc.apply(this, arguments);
    };
    frMultiAI = function (P, src, kind, x) {
        if (kind === 'p1recon') return { list: P1_RECON_TYPES.map(([nm, re]) => P.gy.filter(c => re.test(c.card.type) && c !== src).sort((a, b) => aiKeepValue(P, b) - aiKeepValue(P, a))[0]).filter(Boolean) };
        return fa.apply(this, arguments);
    };
}

// ---- The CMD effects ----
Object.assign(CMD, {
    // Ajani, Caller of the Pride -8
    async p1_cats(P, e, t, src) { const n = Math.max(0, P.life); if (n > 0) await applyEffect(P, { t: 'token', n, p: 2, q: 2, name: 'white Cat', kw: [] }, null, src); },
    // Citywide Bust
    p1_bust(P, e, t, src) { allPerms().filter(c => isCreature(c) && tou(c) >= 4).forEach(c => destroy(c, src)); },
    // Camaraderie
    p1_camaraderie(P, e, t, src) {
        const x = P.bf.filter(isCreature).length;
        if (x > 0) { gainLifeFor(P, x); drawCards(P, x); }
        P.bf.filter(isCreature).forEach(c => { c.tp += 1; c.tq += 1; });
        log(`Creatures ${you(P) ? 'you control' : `${P.name} controls`} get +1/+1 until end of turn.`);
    },
    // Curse of Bounty: the Curse's controller untaps all nonland permanents; so does each opponent attacking the enchanted player
    p1_bounty(P, e, t, src) {
        const untapAll = X => { X.bf.filter(x => !p0IsLand(x) && x.tapped).forEach(x => { x.tapped = false; }); log(`${X.name} untap${you(X) ? '' : 's'} all nonland permanents.`); };
        untapAll(P);
        (e.who || []).map(i => G.players[i]).filter(X => X && !X.out).forEach(untapAll);
    },
    // Voice of Many
    p1_voice(P, e, t, src) { const mine = P.bf.filter(isCreature).length; const n = foes(P).filter(F => F.bf.filter(isCreature).length < mine).length; if (n > 0) drawCards(P, n); log(`${P.name} ${you(P) ? 'draw' : 'draws'} ${n} card${n === 1 ? '' : 's'} (Voice of Many).`); },
    // Hellkite Igniter
    p1_igniter(P, e, t, src) { if (!onBf(src.uid)) return; const n = P.bf.filter(p1IsArt).length; src.tp += n; log(`${src.card.name} gets +${n}/+0 until end of turn.`); },
    // Vessel of Endless Rest: the card chosen as the ability went on the stack goes to the bottom of its owner's library
    async p1_vessel(P, e, t, src) {
        const pre = slPre('p1_vessel');
        let c = pre ? pre.v : null;
        if (!pre) c = await pickOwn(P, G.players.flatMap(X => gsT(X.gy)), `${src.card.name}: put a card from a graveyard on the bottom of its owner's library`, { rank: (a, b) => (a.owner === P.i ? 1 : 0) - (b.owner === P.i ? 1 : 0) || aiKeepValue(P, b) - aiKeepValue(P, a) });
        if (!c) return;
        const X = G.players.find(y => gsT(y.gy).includes(c)); if (!X) return;
        pull(X.gy, c); G.players[c.owner].library.unshift(c); log(`${c.card.name} is put on the bottom of its owner's library.`);
    },
    // Echo Storm: copy it for each time you've cast your commander from the command zone
    async p1_echoStorm(P, e, t, src) {
        const o = src; // the cast trigger's source is the spell itself
        const item = G.stack.find(i => i.o === o && i.kind === 'spell'); const n = commanderCasts(P);
        if (!item || n <= 0) return;
        log(`${o.card.name}: ${n} cop${n === 1 ? 'y' : 'ies'}.`);
        for (let k = 0; k < n; k++) await copySpellItem(P, item, { retarget: true });
    },
    // Vedalken Humiliator
    p1_humiliator(P, e, t, src) {
        if (P.bf.filter(p1IsArt).length < 3) return; // the "if" is checked again as it resolves
        foes(P).forEach(F => F.bf.filter(isCreature).forEach(c => { c.rk6NoAbil = G.turn; c.baseSet = { turn: G.turn, p: 1, q: 1 }; }));
        log("Creatures your opponents control lose all abilities and have base power and toughness 1/1 until end of turn.");
    },
    // Saheeli's Directive
    async p1_directive(P, e, t, src) {
        const X = G.curX || 0; if (X <= 0) { return; }
        const rev = P.library.splice(Math.max(0, P.library.length - X)).reverse();
        log(`${P.name} ${you(P) ? 'reveal' : 'reveals'} ${rev.map(c => c.card.name).join(', ') || 'nothing'}.`);
        const pool = rev.filter(c => p1IsArt(c) && (c.card.cmc || 0) <= X), put = [];
        if (!p1Human(P)) put.push(...pool);
        else { const left = pool.slice(); while (left.length) { const c = await pickCard(P, left, `${src.card.name}: put an artifact card onto the battlefield (or stop)`, { optional: true }); if (!c) break; put.push(c); left.splice(left.indexOf(c), 1); } }
        rev.filter(c => !put.includes(c)).forEach(c => P.gy.push(c));
        put.forEach(c => putOntoBattlefield(P, c, false));
        log(`${put.length} artifact${put.length === 1 ? '' : 's'} enter${put.length === 1 ? 's' : ''} the battlefield; ${rev.length - put.length} to the graveyard.`);
    },
    // Varchild: the player hit creates that many Survivors; when it leaves, you gain control of all Survivors
    async p1_varchildHit(P, e, t, src) {
        const n = (G.ctxRaw && G.ctxRaw.n) || 0, V = G.ctxRaw && G.ctxRaw.hit && G.ctxRaw.hit[0]; if (n <= 0 || !V || V.out) return;
        await applyEffect(V, { t: 'token', n, p: 1, q: 1, name: 'red Survivor', kw: [] }, null, src);
    },
    p1_varchildLeave(P, e, t, src) { allPerms().filter(x => hasType(x, 'Survivor') && x.owner !== P.i).forEach(x => giveControl(x, P)); },
    // Geode Golem: cast your commander from the command zone without paying its mana cost (you still pay the commander tax)
    async p1_golem(P, e, t, src) {
        const cs = P.command.filter(c => c.isCommander && Rx(c).kind !== 'land'); if (!cs.length) return;
        if (p1Human(P) && !(await askYes(P, `${src.card.name}: cast your commander without paying its mana cost?`, { card: src.card }))) return;
        const c = cs.length > 1 && p1Human(P) ? (await pickCard(P, cs, `${src.card.name}: choose a commander to cast`, { required: true })) || cs[0] : cs[0];
        c.p1NoMana = true;
        try {
            if (!canPay(P, c)) return;
            const te = firstTargetEffect(c); let target;
            if (te) { const valid = validTargets(P, te, c); if (!valid.length) return; if (!p1Human(P)) target = aiPickTarget(P, te, c, valid); else { const saved = G.mode; target = await chooseTarget(P, te, c, true); G.mode = saved; } if (!target) return; }
            await castSpell(P, c, target);
        } finally { delete c.p1NoMana; }
    },
    // Hoard-Smelter Dragon
    p1_hoard(P, e, t, src) { const x = t && t.o; if (!x || !onBf(x.uid)) return; const mv = x.card.cmc || 0; destroy(x, src); if (onBf(src.uid)) { src.tp += mv; log(`${src.card.name} gets +${mv}/+0 until end of turn.`); } },
    // Scrap Trawler: target artifact card in your graveyard with lesser mana value
    async p1_trawler(P, e, t, src) {
        const mv = (G.ctxRaw && G.ctxRaw.o ? G.ctxRaw.o.card.cmc : src.card.cmc) || 0;
        const pre = slPre('p1_trawler'); let c = pre ? pre.v : null;
        if (!pre) c = await pickOwn(P, gsT(P.gy).filter(x => p1IsArt(x) && (x.card.cmc || 0) < mv), `${src.card.name}: return an artifact card with lesser mana value`, { optional: true, rank: (a, b) => (b.card.cmc || 0) - (a.card.cmc || 0) });
        if (!c || !gsT(P.gy).includes(c) || !((c.card.cmc || 0) < mv)) return;
        pull(P.gy, c); P.hand.push(c); log(`${c.card.name} returns to ${you(P) ? 'your' : `${P.name}'s`} hand.`);
    },
    // Reconstruct History
    p1_reconstruct(P, e, t, src) {
        const m = G.curMulti || { list: [] };
        (m.list || []).filter(c => c && gsT(P.gy).includes(c)).forEach(c => { pull(P.gy, c); P.hand.push(c); log(`${c.card.name} returns to ${you(P) ? 'your' : `${P.name}'s`} hand.`); });
    },
    // Battlemage's Bracers: pay {1} to copy the ability (the copy goes on the stack above it)
    async p1_bracers(P, e, t, src) {
        const host = G.ctxRaw && G.ctxRaw.o; if (!host) return;
        const it = [...G.stack].reverse().find(i => i.kind !== 'spell' && i.o === host && !i.copy); if (!it) return;
        if (!(await mayPay(P, '{1}', `${src.card.name}: pay {1} to copy ${it.name}?`, src))) return;
        await CMD.fr_echo(P, {}, { item: it }, src);
    },
    // Osgir: two tokens that are copies of the exiled card
    p1_osgir(P, e, t, src) { const c = src.p1Exiled; if (!c) return; for (let k = 0; k < 2; k++) tokenCopyOf(P, c.card); log(`${src.card.name}: two tokens that are copies of ${c.card.name}.`); },
    // Marshland Bloodcaster
    p1_bloodcaster(P, e, t, src) { P.p1LifeNext = G.turn; log(`${P.name}'s next spell this turn may be cast by paying life instead of its mana cost.`); },
    // Sproutback Trudge / Silversmote Ghoul at the end step
    async p1_trudge(P, e, t, src) {
        if (!P.gy.includes(src)) return;
        if (p1Human(P) && !(await askYes(P, `${src.card.name}: cast it from your graveyard?`, { card: src.card }))) return;
        pull(P.gy, src); P.exile.push(src); src.playUntil = G.turn;
        if (!canPay(P, src)) { pull(P.exile, src); P.gy.push(src); return; }
        let cast = false;
        try { cast = await castSpell(P, src); } catch (er) { cast = false; }
        if (P.exile.includes(src)) { pull(P.exile, src); P.gy.push(src); }
    },
    p1_ghoul(P, e, t, src) { if (!P.gy.includes(src)) return; reanimateFrom(P, P, src); src.tapped = true; },
    // Gluttonous Troll
    p1_troll(P, e, t, src) { const n = foes(P).length; for (let k = 0; k < n; k++) makeArtifactToken(P, 'food'); log(`${P.name} ${you(P) ? 'create' : 'creates'} ${n} Food token${n === 1 ? '' : 's'}.`); },
    p1_selfPump(P, e, t, src) { if (!onBf(src.uid)) return; src.tp += e.p; src.tq += e.q; log(`${src.card.name} gets +${e.p}/+${e.q} until end of turn.`); },
    // Revival Experiment: for each permanent type, up to one card of that type returns; 3 life for each
    async p1_revival(P, e, t, src) {
        const types = [['artifact', /\bArtifact\b/], ['creature', /\bCreature\b/], ['enchantment', /\bEnchantment\b/], ['land', /\bLand\b/], ['planeswalker', /\bPlaneswalker\b/], ['battle', /\bBattle\b/]];
        const got = [];
        for (const [nm, re] of types) {
            const pool = P.gy.filter(c => re.test(c.card.type) && !got.includes(c)); if (!pool.length) continue;
            if (!p1Human(P) && P.life - 3 * (got.length + 1) < 8) break;
            const c = await pickOwn(P, pool, `${src.card.name}: return up to one ${nm} card (you lose 3 life for each)`, { optional: true, rank: (a, b) => (b.card.cmc || 0) - (a.card.cmc || 0) });
            if (c) got.push(c);
        }
        got.forEach(c => reanimateFrom(P, P, c));
        if (got.length) { P.life -= 3 * got.length; P.lostTurn = G.turn; fire('loseLife', { P, n: 3 * got.length }); log(`${P.name} ${you(P) ? 'lose' : 'loses'} ${3 * got.length} life.`); }
    },
    // Deadly Tempest
    p1_tempest(P, e, t, src) {
        const by = new Map();
        allPerms().filter(isCreature).forEach(c => { const X = ctrl(c); destroy(c, src); if (!onBf(c.uid)) by.set(X, (by.get(X) || 0) + 1); });
        by.forEach((n, X) => { if (n > 0 && !X.out) { X.life -= n; X.lostTurn = G.turn; fire('loseLife', { P: X, n }); log(`${X.name} ${you(X) ? 'lose' : 'loses'} ${n} life.`); } });
    },
    // Reckless Spite
    p1_spite(P, e, t, src) {
        const m = G.curMulti || { list: [] };
        (m.list || []).filter(x => onBf(x.uid) && isCreature(x) && slLegal(P, x) && !(x.card.colors || []).includes('B')).forEach(x => destroy(x, src));
        P.life -= 5; P.lostTurn = G.turn; fire('loseLife', { P, n: 5 }); log(`${P.name} ${you(P) ? 'lose' : 'loses'} 5 life.`);
    },
    // Druidic Satchel
    async p1_satchel(P, e, t, src) {
        const top = P.library[P.library.length - 1]; if (!top) return;
        log(`${P.name} ${you(P) ? 'reveal' : 'reveals'} ${top.card.name}.`);
        if (/\bCreature\b/.test(top.card.type)) await applyEffect(P, { t: 'token', n: 1, p: 1, q: 1, name: 'green Saproling', kw: [] }, null, src);
        else if (/\bLand\b/.test(top.card.type)) { pull(P.library, top); putOntoBattlefield(P, top, false); }
        else gainLifeFor(P, 2);
    },
    // Dream Pillager
    p1_pillager(P, e, t, src) {
        const n = (G.ctxRaw && G.ctxRaw.n) || 0; if (n <= 0) return;
        const cs = P.library.splice(Math.max(0, P.library.length - n)).reverse();
        cs.forEach(c => { c.playUntil = G.turn; c.p1SpellsOnly = true; P.exile.push(c); });
        log(`${P.name} ${you(P) ? 'exile' : 'exiles'} ${cs.map(c => c.card.name).join(', ') || 'nothing'}; spells among them may be cast this turn.`);
    },
    // Mordant Dragon: the creature was chosen as the trigger went on the stack
    async p1_mordant(P, e, t, src) {
        const pre = slPre('p1_mordant'); const c = pre && pre.v ? pre.v.o : null, n = pre && pre.v ? pre.v.n : 0;
        if (!c || !onBf(c.uid) || n <= 0) return;
        damage(c, n, src); log(`${src.card.name} deals ${n} damage to ${c.card.name}.`);
    },
    // Sarkhan, the Dragonspeaker
    p1_sarkhanDragon(P, e, t, src) {
        if (!onBf(src.uid)) return;
        if (!src.p1OrigCard) src.p1OrigCard = src.card;
        src.card = { ...src.p1OrigCard, type: 'Legendary Creature — Dragon', colors: ['R'], power: '4', toughness: '4', _r: Rx(src) };
        src.permAnimated = { p: 4, q: 4, until: G.turn };
        src.tkw.push('flying', 'indestructible', 'haste');
        log(`${src.card.name} becomes a legendary 4/4 red Dragon creature with flying, indestructible and haste until end of turn.`);
    },
    p1_sarkhanEmblem(P, e, t, src) { P.p1SarkhanEmblem = true; log(`${P.name} ${you(P) ? 'get' : 'gets'} an emblem: draw two additional cards in the draw step; discard the hand at the end step.`); },
    // Thundermaw Hellkite
    p1_thundermaw(P, e, t, src) {
        const list = foes(P).flatMap(F => F.bf.filter(c => isCreature(c) && has(c, 'flying')));
        list.forEach(c => damage(c, 1, src)); list.forEach(c => { if (onBf(c.uid)) c.tapped = true; });
        if (list.length) log(`${src.card.name} deals 1 damage to each creature with flying your opponents control and taps ${list.length === 1 ? 'it' : 'them'}.`);
    },
    // Foe-Razer Regent: two +1/+1 counters at the beginning of the next end step
    p1_foeRazer(P, e, t, src) {
        const c = G.ctxRaw && G.ctxRaw.o; if (!c) return;
        atEndStep(async () => { if (onBf(c.uid)) { putCounters(c, 2, src); log(`${c.card.name} gets two +1/+1 counters (Foe-Razer Regent).`); } }, null);
    },
    // Hunter's Prowess
    p1_prowess(P, e, t, src) {
        const x = t && t.o; if (!x || !onBf(x.uid)) return;
        x.tp += 3; x.tq += 3; x.tkw.push('trample'); x.p1Draw = G.turn;
        log(`${x.card.name} gets +3/+3, trample and "Whenever this creature deals combat damage to a player, draw that many cards" until end of turn.`);
    },
    // Provoke the Trolls: a creature dealt damage this way gets +5/+0
    p1_provokeBoost(P, e, t, src) {
        const x = G.lastTargets && G.lastTargets[0] && G.lastTargets[0].o;
        if (!x || G.p1LastDamaged !== x || !onBf(x.uid) || !isCreature(x)) return;
        x.tp += 5; log(`${x.card.name} gets +5/+0 until end of turn.`);
    },
    // Loaming Shaman: target player shuffles any number of target cards from their graveyard into their library
    async p1_loaming(P, e, t, src) {
        const pre = slPre('p1_loaming'); const v = pre ? pre.v : null; if (!v || !v.X) return;
        const X = v.X, cs = (v.cards || []).filter(c => gsT(X.gy).includes(c));
        cs.forEach(c => { pull(X.gy, c); X.library.push(c); });
        libShuffle(X);
        log(`${X.name} shuffle${you(X) ? '' : 's'} ${cs.length} card${cs.length === 1 ? '' : 's'} from ${you(X) ? 'your' : 'their'} graveyard into ${you(X) ? 'your' : 'their'} library.`);
    },
    // Savage Ventmaw
    p1_ventmaw(P, e, t, src) { P.pool = (P.pool || []).concat(['R', 'R', 'R', 'G', 'G', 'G']); P.keepPoolTurn = G.turn; log(`${P.name} ${you(P) ? 'add' : 'adds'} {R}{R}{R}{G}{G}{G}; the mana stays until end of turn.`); }
});

// ---- Choices made as the ability goes on the stack ----
Object.assign(PRE_CMD, {
    async p1_vessel(P, src) { const pool = G.players.flatMap(X => gsT(X.gy)); if (!pool.length) return false; return await pickCard(P, pool, `${src.card.name}: choose a target card in a graveyard`, { required: true }); },
    async p1_trawler(P, src) {
        const mv = (G.p1Raw && G.p1Raw.o ? G.p1Raw.o.card.cmc : src.card.cmc) || 0;
        const pool = gsT(P.gy).filter(x => p1IsArt(x) && (x.card.cmc || 0) < mv); if (!pool.length) return false;
        return await pickCard(P, pool, `${src.card.name}: choose a target artifact card with lesser mana value`, { required: true });
    },
    async p1_mordant(P, src) {
        const raw = G.p1Raw, V = raw && raw.hit && raw.hit[0], n = raw ? raw.n || 0 : 0;
        const pool = V ? V.bf.filter(c => isCreature(c) && slLegal(P, c)) : []; if (!pool.length || n <= 0) return false;
        if (!(await askYes(P, `${src.card.name}: deal ${n} damage to a creature ${V.name} controls?`, { card: src.card }))) return false;
        const c = await pickCard(P, pool, `${src.card.name}: choose a target creature`, { required: true });
        return c ? { o: c, n } : false;
    },
    async p1_loaming(P, src) {
        const ps = G.players.filter(X => !X.out);
        const X = ps.length <= 1 ? ps[0] : (await frPickPlayer(P, `${src.card.name}: choose target player`, ps)) || P;
        const out = [], left = gsT(X.gy).slice();
        while (left.length) { const c = await pickCard(P, left, `${src.card.name}: choose a target card from ${X === P ? 'your' : `${X.name}'s`} graveyard (or stop)`, { optional: true }); if (!c) break; out.push(c); left.splice(left.indexOf(c), 1); }
        return { X, cards: out };
    }
});
Object.assign(AI_PRE, {
    p1_vessel: P => { const pool = G.players.flatMap(X => gsT(X.gy)); return pool.sort((a, b) => (a.owner === P.i ? 1 : 0) - (b.owner === P.i ? 1 : 0) || aiKeepValue(P, b) - aiKeepValue(P, a))[0] || null; },
    p1_trawler: P => { const mv = (G.p1Raw && G.p1Raw.o ? G.p1Raw.o.card.cmc : 0) || 0; return gsT(P.gy).filter(x => p1IsArt(x) && (x.card.cmc || 0) < mv).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] || null; },
    p1_mordant: P => { const raw = G.p1Raw, V = raw && raw.hit && raw.hit[0], n = raw ? raw.n || 0 : 0; const pool = V ? V.bf.filter(c => isCreature(c) && slLegal(P, c) && tou(c) - c.dmg <= n) : []; const c = pool.sort((a, b) => creatureValue(b) - creatureValue(a))[0]; return c ? { o: c, n } : null; },
    p1_loaming: P => ({ X: P, cards: gsT(P.gy).filter(c => (c.card.cmc || 0) >= 3 || /\bLand\b/.test(c.card.type) === false).sort((a, b) => aiKeepValue(P, b) - aiKeepValue(P, a)).slice(0, 4) })
});

// ---- Computer: scores ----
Object.assign(CMD_SCORE, {
    p1_cats: P => (P.life >= 12 ? P.life : 0),
    p1_bust: P => { const net = allPerms().filter(c => isCreature(c) && tou(c) >= 4).reduce((a, c) => a + (c.owner === P.i ? -1 : 1) * creatureValue(c), 0); return net >= 5 ? net : 0; },
    p1_camaraderie: P => { const n = P.bf.filter(isCreature).length; return n >= 3 ? 3 + n * 1.5 : 0; },
    p1_voice: P => 2,
    p1_igniter: (P, e, t, src) => (src && G.attackers.includes(src.uid) && G.phase === 'afterBlocks' ? P.bf.filter(p1IsArt).length : 0),
    p1_vessel: () => 1,
    p1_echoStorm: () => 5,
    p1_humiliator: () => 4,
    p1_directive: () => 6,
    p1_varchildHit: () => 3,
    p1_golem: P => (P.command.some(c => c.isCommander) ? 6 : 0),
    p1_hoard: P => (foes(P).some(F => F.bf.some(p1IsArt)) ? 4 : 0),
    p1_trawler: () => 2,
    p1_reconstruct: P => Math.min(10, gsT(P.gy).filter(c => /\b(?:Artifact|Enchantment|Instant|Sorcery|Planeswalker)\b/.test(c.card.type)).length * 2),
    p1_bracers: () => 3,
    p1_osgir: () => 6,
    p1_bloodcaster: P => (P.hand.some(c => (c.card.cmc || 0) >= 4 && P.life > 20) ? 3 : 0),
    p1_trudge: () => 5,
    p1_ghoul: () => 5,
    p1_troll: P => foes(P).length * 1.5,
    p1_selfPump: () => 0,
    p1_revival: P => (P.life > 14 ? 3 * Math.min(4, P.gy.filter(c => /\b(?:Artifact|Creature|Enchantment|Land|Planeswalker)\b/.test(c.card.type)).length) : 0),
    p1_tempest: P => { const cs = allPerms().filter(isCreature); const net = cs.reduce((a, c) => a + (c.owner === P.i ? -1 : 1) * creatureValue(c), 0) + cs.filter(c => c.owner !== P.i).length; return net >= 6 ? net : 0; },
    p1_spite: P => { const pool = FR_MULTI.p1spite.pool(P).filter(c => c.owner !== P.i); return pool.length >= 2 && P.life > 12 ? pool.slice(0, 2).reduce((a, c) => a + creatureValue(c), 0) : 0; },
    p1_satchel: () => 2,
    p1_provokeBoost: () => 0,
    p1_prowess: P => (P.bf.some(c => isCreature(c) && !c.tapped) ? 5 : 0),
    p1_loaming: () => 1,
    p1_sarkhanDragon: P => 3,
    p1_sarkhanEmblem: P => (P.hand.length <= 1 ? 6 : 0)
});
Object.assign(CMD_AITARGET, {
    p1_hoard: (P, e, src, valid, c) => { const v = valid.filter(x => x.o && x.o.owner !== P.i).sort((a, b) => permValue(b.o) - permValue(a.o))[0]; return v || null; },
    p1_prowess: (P, e, src, valid, c) => { const v = valid.filter(x => x.o && x.o.owner === P.i && !x.o.tapped).sort((a, b) => pow(b.o) - pow(a.o))[0]; return v || valid[0] || null; }
});
AI_ACT_GUARDS['Marshland Bloodcaster'] = (P, o, a) => P.hand.some(c => (c.card.cmc || 0) >= 4) && P.life > 22;
AI_ACT_GUARDS['Hellkite Igniter'] = (P, o, a) => G.attackers.includes(o.uid) && P.bf.filter(p1IsArt).length > 0;
AI_ACT_GUARDS['Osgir, the Reconstructor'] = (P, o, a) => o.p1Paying || !(a && a.cost && a.cost.p1ExileArtX) || P.gy.some(c => p1IsArt(c) && (c.card.cmc || 0) >= 2); // the cost has already been paid while p1Paying
AI_ACT_GUARDS['Gluttonous Troll'] = (P, o, a) => a && a.cost && a.cost.sacPerm ? P.bf.some(x => x !== o && x.token && !p0IsLand(x)) && G.attackers.includes(o.uid) : true;
