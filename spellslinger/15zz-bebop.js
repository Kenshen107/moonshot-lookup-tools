// Spellslinger Duels - engine pieces for the Bebop & Rocksteady counters deck (2026-12-29). Wordings: rules/bebop.js. CMD ids start with br_.
// Cards: Axebane Ferox, Cleopatra, Dragon-Cursed Halls, Master Chef, Thunderous Velocipede, Roaring Earth, Starscream.

const brPerson = P => !(P.isAI || (AUTOPLAY && !window.__PRE_FORCE));

// ---- Ward—Collect evidence N (Axebane Ferox): the opponent exiles cards with total mana value N or more from their graveyard, or the spell or ability is countered ----
// Called from castSpell, putTriggers and activate (06-engine.js, 15-rules-conditions.js) once the item is on the stack. A person chooses the cards and may decline.
async function brEvidenceWard(P, targets, name) {
    const done = new Set();
    for (const t of targets) {
        const o = t && t.o;
        if (!o || done.has(o) || o.owner === P.i || !onBf(o.uid) || !Rx(o).evidenceWard || lostAbilities(o)) continue;
        done.add(o);
        const n = Rx(o).evidenceWard;
        if (!(await slCollectEvidence(P, n, o))) { log(`${name} is countered by ward - ${P.name} can't or won't collect evidence ${n} (rule 702.21a).`); return false; }
    }
    return true;
}

// ---- entering with additional counters: Thunderous Velocipede and Master Chef (one replacement for each source, added up before counter doublers) ----
function brEntersHooks(x) {
    if (!x) return;
    const creature = isCreature(x), vehicle = /\bVehicle\b/.test(x.card.type);
    if (!creature && !vehicle) return;
    const mine = G.players[x.owner].bf;
    let n = 0; const from = [];
    for (const a of mine) {
        if (a === x || !Rx(a).velocipede || lostAbilities(a)) continue;
        const k = (x.card.cmc || 0) <= 4 ? 1 : 3; n += k; from.push(a.card.name);
    }
    if (creature) {
        for (const chef of allPerms()) {
            if (!Rx(chef).masterChef || lostAbilities(chef)) continue;
            // the two abilities Master Chef gives each commander creature that player owns
            for (const c of allPerms()) {
                if (!c.isCommander || !isCreature(c) || (c.realOwner ?? c.owner) !== chef.owner || lostAbilities(c)) continue;
                if (c === x || c.owner === x.owner) { n += 1; from.push(chef.card.name); }
            }
        }
    }
    if (n > 0) { addEtbCounters(x, n); log(`${x.card.name} enters with ${n} additional +1/+1 counter${n === 1 ? '' : 's'} (${[...new Set(from)].join(', ')}).`); }
}

{
    const f = fire;
    fire = function (ev, ctx = {}) {
        if (G && ctx && ctx.o && (ev === 'enters' || (ev === 'landfall' && isCreature(ctx.o)))) brEntersHooks(ctx.o);
        // Dragon-Cursed Halls: the creature has the granted ability until end of turn (once for each activation)
        if (G && ev === 'hitPlayer' && ctx && ctx.src && ctx.src.brHalls && ctx.src.brHalls.turn === G.turn && onBf(ctx.src.uid) && !lostAbilities(ctx.src)) {
            for (let k = 0; k < ctx.src.brHalls.n; k++) (G.trigQ = G.trigQ || []).push({ P: G.players[ctx.src.owner], o: ctx.src, effects: [{ t: 'artToken', n: 1, kind: 'treasure' }] });
        }
        return f.apply(this, arguments);
    };
    // Starscream, Seeker Leader has living metal: the Vehicle is also a creature during its controller's turn
    const mc = marchCreature;
    marchCreature = function (o) { return (!!G && G.active === o.owner && !!o.card && /\bLiving metal\b/.test(o.card.text || '') && /\bVehicle\b/.test(o.card.type)) || mc.apply(this, arguments); };
}

Object.assign(TRIG_FN, {
    br_legendDied: (o, ctx) => !!ctx.o && /\bLegendary\b/.test(ctx.o.card.type) && (ctx.o.counters !== 0 || Object.values(ctx.o.ctr || {}).some(v => v > 0)),
    // Starscream: "one or more creatures deal combat damage to you" triggers once for each combat damage step
    br_hitMe: (o, ctx) => {
        if (!ctx.src || !(ctx.hit || []).some(H => H.i === o.owner) || !isCreature(ctx.src)) return false;
        const key = `${G.turn}:${ctx.step}`;
        if (o.brHitKey === key) return false;
        o.brHitKey = key; return true;
    },
    br_noMonarch: (o, ctx) => !!ctx.src && ctx.src.uid === o.uid && (G.monarch === null || G.monarch === undefined) && (ctx.hit || []).length > 0,
    br_iAmMonarch: (o, ctx) => !!ctx.P && ctx.P.i === o.owner
});

// ---- Cleopatra ----
const brAlliesPool = (P, src) => validTargets(P, { t: 'counters', target: 'creature', notSelf: true }, src).map(t => t.o).filter(c => /\bLegendary\b/.test(c.card.type));
const brAlliesAI = (P, src) => brAlliesPool(P, src).filter(c => c.owner === P.i).sort((a, b) => creatureValue(b) - creatureValue(a)).slice(0, 2);
PRE_CMD.br_allies = async (P, src) => {
    const out = [];
    for (let k = 0; k < 2; k++) {
        const left = brAlliesPool(P, src).filter(c => !out.includes(c));
        const c = left.length ? await pickCard(P, left, `${src.card.name}: target up to two other legendary creatures (${k + 1} of 2; skip to stop)`, { required: false }) : null;
        if (!c) break;
        out.push(c);
    }
    return out;
};
if (typeof AI_PRE !== 'undefined') AI_PRE.br_allies = (P, src) => brAlliesAI(P, src);

Object.assign(CMD, {
    async br_allies(P, e, t, src) {
        const pre = slPre('br_allies');
        const chosen = pre ? pre.v : brPerson(P) ? await PRE_CMD.br_allies(P, src) : brAlliesAI(P, src);
        const still = new Set(brAlliesPool(P, src));
        for (const c of chosen || []) if (still.has(c)) { const got = putCounters(c, 1, P); log(`${c.card.name} gets ${got} +1/+1 counter${got === 1 ? '' : 's'}.`); }
    },
    br_betrayal(P, e, t, src) {
        const l = G.ctxRaw && G.ctxRaw.lki; if (!l) return;
        const n = Math.abs(l.counters || 0) + Object.values(l.ctr || {}).reduce((a, v) => a + (v > 0 ? v : 0), 0);
        if (n > 0) drawCards(P, n);
        P.life -= 2; log(`${P.name} ${you(P) ? 'draw' : 'draws'} ${n} card${n === 1 ? '' : 's'} and ${you(P) ? 'lose' : 'loses'} 2 life (${src.card.name}).`);
        if (typeof lifeWatch === 'function') lifeWatch();
    },
    br_halls(P, e, t, src) {
        const x = t && t.o; if (!x || !onBf(x.uid)) return;
        x.brHalls = x.brHalls && x.brHalls.turn === G.turn ? { turn: G.turn, n: x.brHalls.n + 1 } : { turn: G.turn, n: 1 };
        log(`${x.card.name} gains "Whenever this creature deals combat damage to a player, create a Treasure token" until end of turn.`);
    },
    br_channel(P, e, t, src) {
        const x = t && t.o; if (!x || !onBf(x.uid) || x.owner !== P.i) return;
        const n = Math.max(0, +e.x || 0);
        x.permAnimated = { p: 0, q: 0 }; x.brRoar = true; x.sick = false; if (!x.tkw.includes('haste')) x.tkw.push('haste');
        x.addedTypes = x.addedTypes || []; if (!x.addedTypes.includes('Spirit')) x.addedTypes.push('Spirit');
        if (!(x.card.colors || []).includes('G')) { x.brColorOrig = x.brColorOrig || x.card; x.card = { ...x.card, colors: [...(x.card.colors || []), 'G'] }; }
        const got = putCounters(x, n, P);
        log(`${x.card.name} gets ${got} +1/+1 counter${got === 1 ? '' : 's'} and becomes a 0/0 green Spirit creature with haste. It's still a land.`);
    },
});
// the green Spirit stops being one when the land leaves the battlefield (400.7)
{
    const lb = leaveBattlefield;
    leaveBattlefield = function (o, zone) {
        const r = lb.apply(this, arguments);
        if (o && o.brColorOrig) { o.card = o.brColorOrig; o.brColorOrig = null; }
        if (o && o.brRoar) { o.brRoar = false; o.addedTypes = null; delete o.permAnimated; }
        return r;
    };
}
Object.assign(CMD_SCORE, { br_allies: () => 4, br_betrayal: () => 2, br_halls: () => 3, br_channel: () => 3 });
Object.assign(CMD_AITARGET, {
    // the Treasure ability goes on your best creature that can still attack this turn
    br_halls: (P, e, src, valid, c) => (G.active === P.i && G.phase === 'main1' ? c.byValue(c.mine.filter(v => v.o && isCreature(v.o) && !v.o.tapped && !v.o.sick && pow(v.o) > 0))[0] || null : null),
    br_channel: (P, e, src, valid, c) => c.mine.find(v => v.o && /\bLand\b/.test(v.o.card.type) && !isCreature(v.o)) || null,
});

// ---- Starscream ----
Object.assign(CMD, {
    br_convert(P, e, t, src) {
        if (!onBf(src.uid) || !src.front || !src.front.back) return;
        const was = src.card.name;
        src.card = src.card === src.front ? src.front.back : src.front;
        log(`${was} converts into ${src.card.name}.`);
        fire('transformed', { o: src });
    },
    br_crown(P, e, t, src) {
        const H = G.ctxRaw && (G.ctxRaw.hit || [])[0];
        if (!H || H.out || (G.monarch !== null && G.monarch !== undefined)) return;
        G.monarch = H.i; log(`${H.name} ${you(H) ? 'become' : 'becomes'} the monarch.`);
    },
});
Object.assign(CMD_SCORE, { br_convert: () => 2, br_crown: () => 1 });

// More Than Meets the Eye: cast it converted for its alternative cost (702.162)
{
    const cao = castAsOk;
    castAsOk = function (P, o, mode) {
        if (mode === 'mtmte') return !!Rx(o).mtmte && P.hand.includes(o) && !!o.front && !!o.front.back;
        return cao.apply(this, arguments);
    };
    const co = costOf;
    costOf = function (P, o) {
        if (o.castAs === 'mtmte' && castAsOk(P, o, 'mtmte')) { const c = { ...Rx(o).mtmte }; o._delve = 0; o._free = false; return c; }
        return co.apply(this, arguments);
    };
}
