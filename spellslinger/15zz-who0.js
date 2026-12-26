// Spellslinger Duels - Doctor Who Commander decks (WHO), shared systems, 2026-12-26. Rules packs: rules/who1..who4.js. Tests: tests/suites/who*.js.
// Time counters / suspend / time travel, villainous choice, historic, "cast from anywhere other than your hand".
const whoIsHistoric = o => !!o && /\b(Artifact|Legendary|Saga)\b/.test(o.card.type || '');
const whoNotHand = o => !!o && o.castFromHand !== G.turn;
TRIG_FN.who_castNotHand = (o, ctx) => !!ctx.P && ctx.P.i === o.owner && !!ctx.o && whoNotHand(ctx.o);
TRIG_FN.who_castHistoric = (o, ctx) => !!ctx.P && ctx.P.i === o.owner && !!ctx.o && whoIsHistoric(ctx.o);
TRIG_FN.who_leela = (o, ctx) => !!ctx.P && ctx.P.i !== o.owner && !ctx.whoFirst;
TRIG_FN.who_myCycle = (o, ctx) => !!ctx.P && ctx.P.i === o.owner;
TRIG_FN.who_selfEnters = (o, ctx) => ctx.o === o;
TRIG_FN.who_selfAttacks = (o, ctx) => (ctx.list || []).includes(o);
TRIG_FN.who_selfDies = (o, ctx) => ctx.o === o;
// counts of spells cast this turn: from anywhere other than hand, and historic ones
{
    const f0 = fire;
    fire = function (ev, ctx) {
        try {
            if (ev === 'cast' && ctx && ctx.P && ctx.o) {
                const P = ctx.P;
                if (P.whoCastTurn !== G.turn) { P.whoCastTurn = G.turn; P.whoNotHandN = 0; P.whoHistN = 0; P.whoSpellN = 0; }
                P.whoSpellN++;
                if (whoNotHand(ctx.o)) P.whoNotHandN++;
                if (whoIsHistoric(ctx.o)) P.whoHistN++;
            }
            if (ev === 'enters' && ctx && ctx.o && ctx.o.token) ctx.o.whoEntTurn = G.turn;
            if (ev === 'draw' && ctx && ctx.P && G.inDrawStep && ctx.P.whoDsTurn !== G.turn) { ctx.P.whoDsTurn = G.turn; ctx.whoFirst = true; }
        } catch (er) { }
        return f0.apply(this, arguments);
    };
}
const whoNotHandCount = P => (P.whoCastTurn === G.turn ? P.whoNotHandN : 0);
const whoHistCount = P => (P.whoCastTurn === G.turn ? P.whoHistN : 0);
const whoSpellCount = P => (P.whoCastTurn === G.turn ? P.whoSpellN : 0);
const whoHuman = P => !(P.isAI || AUTOPLAY);
// is any permanent with this rules flag on the battlefield? (cached until a battlefield changes: the hot wrappers below check it first)
const whoOn = key => permsBy('who:' + key, x => !!Rx(x)[key] && !lostAbilities(x)).length > 0;
// ---- Time counters (suspend) and time travel (701.56) ----
const whoTimeHolders = P => [...P.bf.filter(o => o.ctr && o.ctr.time > 0), ...P.exile.filter(o => o.suspended && o.ctr && o.ctr.time > 0)];
async function whoSuspendCast(P, o) {
    o.suspended = false; o.suspHaste = true;
    log(`${P.name} ${you(P) ? 'cast' : 'casts'} ${o.card.name} from suspend.`);
    const ok = Rx(o).kind === 'land' ? false : await castFreeNow(P, o, P.exile);
    if (!ok) { o.suspHaste = false; log(`${o.card.name} has no target - it stays in exile.`); }
}
// put (d > 0) or remove (d < 0) time counters; by = the player doing it
async function whoTimeChange(by, o, d) {
    o.ctr = o.ctr || {};
    if (d > 0) { o.ctr.time = (o.ctr.time || 0) + d; log(`${o.card.name} gets ${d === 1 ? 'a time counter' : d + ' time counters'} (${o.ctr.time}).`); fire('timeAdded', { P: by, o, n: d }); permVer++; return; }
    const n = Math.min(-d, o.ctr.time || 0); if (!n) return;
    o.ctr.time -= n; log(`${o.card.name} loses ${n === 1 ? 'a time counter' : n + ' time counters'} (${o.ctr.time} left).`); fire('timeRemoved', { P: by, o, n }); permVer++;
    if (o.suspended && o.ctr.time === 0 && G.players[o.owner].exile.includes(o)) await whoSuspendCast(G.players[o.owner], o);
}
// exile a card with N time counters; it gains suspend if it doesn't have it
function whoSuspendExile(P, c, n, from) {
    if (from) pull(from, c);
    c.ctr = c.ctr || {}; c.ctr.time = n; c.suspended = true; if (!P.exile.includes(c)) P.exile.push(c);
    log(`${c.card.name} is exiled with ${n} time counter${n === 1 ? '' : 's'} on it${Rx(c).suspend ? '' : ' and gains suspend'}.`);
    fire('timeAdded', { P, o: c, n });
}
const whoTimeWant = o => { if (o.suspended) return -1; const r = Rx(o); if (r.whoTimeUp) return 1; if (r.vanishing || /Vanishing/i.test(o.card.text || '')) return 1; return 0; };
async function whoTimeTravel(P) {
    const hs = whoTimeHolders(P);
    log(`${P.name} ${you(P) ? 'time travel' : 'time travels'}.`);
    fire('timeTravelStart', { P });
    for (const o of hs) {
        let d = 0;
        if (whoHuman(P)) {
            const i = await askMode(P, `Time travel: ${o.card.name} (${o.ctr.time} time counter${o.ctr.time === 1 ? '' : 's'})`, ['Put a time counter on it', 'Remove a time counter from it', 'Leave it alone'], { card: o.card });
            d = i === 0 ? 1 : i === 1 ? -1 : 0;
        } else d = whoTimeWant(o);
        if (d) await whoTimeChange(P, o, d);
    }
    fire('timeTravel', { P });
}
// ---- Villainous choice (701.54): the player picks one of two options ----
// A / B: { label, bad: F => number (higher = worse for F), run: async F => any }
async function whoVillain(caster, F, src, A, B) {
    if (!F || F.out) return;
    const times = 1 + allPerms().filter(x => Rx(x).whoValeyard && !lostAbilities(x) && G.players[x.owner] !== F && !G.players[x.owner].out).length;
    for (let k = 0; k < times; k++) {
        let pick;
        if (whoHuman(F)) pick = (await askMode(F, `${src.card.name}: a villainous choice`, [A.label, B.label], { card: src.card })) === 0 ? A : B;
        else pick = (A.bad ? A.bad(F) : 0) <= (B.bad ? B.bad(F) : 1) ? A : B;
        log(`${F.name} ${you(F) ? 'face' : 'faces'} a villainous choice and chooses: ${pick.label}`);
        fire('villainous', { P: F, by: caster });
        await pick.run(F);
    }
}
