// Spellslinger Duels - engine pieces for Final Fantasy Commander round 1 (2026-12-11): Counter Blitz. Wordings: rules/fic1.js. CMD ids start with ff_.

const ffKinds = o => { const k = []; if (o.counters > 0) k.push('+1/+1'); if (o.counters < 0) k.push('-1/-1'); Object.keys(o.ctr || {}).forEach(x => { if (o.ctr[x] > 0 && x !== 'loyalty') k.push(x); }); return k; };
const ffTotalCounters = o => Math.abs(o.counters || 0) + Object.keys(o.ctr || {}).reduce((a, x) => a + Math.max(0, o.ctr[x]), 0);
const ffHasCounter = o => ffKinds(o).length > 0;
function ffAdd(o, kind, n, P) { if (kind === '+1/+1') putCounters(o, n, P); else if (kind === '-1/-1') { o.counters -= n; fire('counters', { P, o, n: -n }); } else addNamedCounter(o, kind, n); }
function ffRemove(o, kind, n) { if (kind === '+1/+1') o.counters -= n; else if (kind === '-1/-1') o.counters += n; else { o.ctr[kind] = Math.max(0, (o.ctr[kind] || 0) - n); } }
async function ffPickKind(P, o, src) { const k = ffKinds(o); if (k.length <= 1 || P.isAI || AUTOPLAY) return k[0] || null; const w = await pickWord(P, `${src.card.name}: which kind of counter on ${o.card.name}?`, k); return k.includes(w) ? w : k[0]; }
async function ffMove(P, from, to, src) { const kind = await ffPickKind(P, from, src); if (!kind) return false; ffRemove(from, kind, 1); ffAdd(to, kind, 1, P); log(`${P.name} moves a ${kind} counter from ${from.card.name} to ${to.card.name}.`); return true; }

TRIG_FN.ff_counterHit = (o, ctx) => { if (!ctx.src || ctx.src.owner !== o.owner || !isCreature(ctx.src) || !ffHasCounter(ctx.src)) return false; if (o.ffTidusTurn === G.turn) return false; o.ffTidusTurn = G.turn; return true; };
TRIG_FN.ff_firstAttackMine = (o, ctx) => (ctx.list || []).some(x => x.owner === o.owner);
TRIG_FN.ff_myCounters = (o, ctx) => !!ctx.P && ctx.P.i === o.owner && !!ctx.o && isCreature(ctx.o) && ctx.n > 0;
TRIG_FN.ff_selfPlusCounter = (o, ctx) => ctx.o === o && ctx.n > 0;
TRIG_FN.ff_plusHit = (o, ctx) => !!ctx.src && ctx.src.owner === o.owner && isCreature(ctx.src) && ctx.src.counters > 0;
TRIG_FN.ff_myPermLeft = (o, ctx) => !!ctx.o && ctx.holder === o.owner && ctx.snap && (ctx.snap.plus || Object.keys(ctx.snap.named || {}).length);
TRIG_FN.ff_selfDies = (o, ctx) => ctx.o === o;

(function () {
    const f = fire;
    fire = function (ev, ctx = {}) {
        if (G && ev === 'enters' && ctx.o && !ctx.o.token && isCreature(ctx.o)) { const P = G.players[ctx.o.owner]; if (P) P.bf.filter(a => a !== ctx.o && Rx(a).ffTromell && !lostAbilities(a)).forEach(() => putCounters(ctx.o, 1, P)); }
        if (G && ev === 'hitPlayer' && ctx.src && ctx.src.ffStadium === G.turn) { const n = ffKinds(ctx.src).length; if (n > 0) drawCards(G.players[ctx.src.owner], n); }
        return f.apply(this, arguments);
    };
    // Resourceful Defense: counters on a permanent that leaves
    const lb = leaveBattlefield;
    leaveBattlefield = function (o, zone) {
        let snap = null, holder = null;
        if (G && o && onBf(o.uid) && (ffHasCounter(o) || isCreature(o))) { holder = G.players.findIndex(X => X.bf.includes(o)); snap = { plus: Math.max(0, o.counters), minus: Math.max(0, -o.counters), named: { ...(o.ctr || {}) }, equip: attachmentsOf(o.uid).filter(a => /\bEquipment\b/.test(a.card.type)).map(a => a.uid) }; delete snap.named.loyalty; Object.keys(snap.named).forEach(k => { if (!(snap.named[k] > 0)) delete snap.named[k]; }); o.ffLastSnap = snap; if (!(snap.plus || snap.minus || Object.keys(snap.named).length)) snap = null; }
        const wasReturn = G && o && o.ffReturnTurn === G.turn && zone === 'gy' && !o.token && onBf(o.uid);
        const r = lb.apply(this, arguments);
        if (wasReturn) { const X = G.players[o.owner]; if (X.gy.includes(o)) { pull(X.gy, o); X.hand.push(o); log(`${o.card.name} returns to its owner's hand (Together Forever).`); } }
        if (snap && holder >= 0 && G.players[holder].bf.some(a => Rx(a).ffDefense !== undefined || (Rx(a).trig || []).some(t => t.ev === 'ffLeftWithCounters'))) fire('ffLeftWithCounters', { o, holder, snap });
        return r;
    };
    const dm = damage;
    damage = function (target, n, src) {
        if (G && target && target.uid !== undefined && target.ffPrevent === G.turn && n > 0 && onBf(target.uid)) { const P = G.players[target.owner]; log(`Damage to ${target.card.name} is prevented; it gets ${n} +1/+1 counter${n === 1 ? '' : 's'}.`); putCounters(target, n, P); return; }
        return dm.apply(this, arguments);
    };
    const vt = validTargets;
    validTargets = function (P, te, o) {
        const r = vt.apply(this, arguments);
        if (te && te.t === 'cmd' && te.id === 'ff_together') return r.filter(x => x && x.o && ffHasCounter(x.o));
        return r;
    };
})();
// Resourceful Defense's reading flags (the trigger carries a plain event name, no static is needed)
Object.assign(AI_PRE, {
    ff_tidusMove(P) { const mine = P.bf.filter(isCreature); const from = mine.filter(ffHasCounter).sort((a, b) => ffTotalCounters(b) - ffTotalCounters(a))[0]; const to = mine.filter(x => x !== from).sort((a, b) => pow(b) - pow(a))[0]; return from && to && ffTotalCounters(from) >= 2 ? { from, to } : null; },
    ff_gatta(P) { return P.bf.filter(isCreature).sort((a, b) => creatureValue(b) - creatureValue(a))[0] || null; },
    ff_protection(P) { return P.bf.filter(isCreature).sort((a, b) => creatureValue(b) - creatureValue(a)).slice(0, 3); },
    ff_sending(P) { const pool = G.players.flatMap(X => gsT(X.gy).filter(c => /\bCreature\b/.test(c.card.type))); return pool.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] || null; },
    ff_rikkuMove(P) { const from = foes(P).flatMap(F => F.bf).filter(x => isCreature(x) && ffHasCounter(x)).sort((a, b) => ffTotalCounters(b) - ffTotalCounters(a))[0]; const to = P.bf.filter(isCreature).sort((a, b) => pow(b) - pow(a))[0]; return from && to ? { from, to } : null; },
    ff_seymour(P, src) { return P.bf.filter(x => x !== src && isCreature(x)).sort((a, b) => creatureValue(b) - creatureValue(a))[0] || null; },
    ff_whistle(P) { return P.bf.filter(isCreature).sort((a, b) => creatureValue(b) - creatureValue(a))[0] || null; },
    ff_sin(P) { return allPerms().filter(x => x.owner !== P.i && ffHasCounter(x) && /\b(Artifact|Creature|Enchantment)\b/.test(x.card.type)); },
    ff_defenseLeave(P) { return P.bf.filter(isCreature).sort((a, b) => creatureValue(b) - creatureValue(a))[0] || null; },
    ff_decision(P) { return { mode: gsT(P.gy).some(c => !/\b(Instant|Sorcery)\b/.test(c.card.type)) && P.bf.filter(isCreature).length === 0 ? 1 : 0, picks: gsT(P.gy).filter(c => !/\b(Instant|Sorcery)\b/.test(c.card.type)).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0)).slice(0, 2) }; },
    ff_detour(P) { const x = foes(P).flatMap(F => F.bf).filter(c => !/\bLand\b/.test(c.card.type) && !has(c, 'shroud') && !has(c, 'hexproof')).sort((a, b) => permValue(b) - permValue(a))[0]; return x ? { kind: 'perm', o: x } : null; },
    ff_forgeHeroes(P) { return P.bf.filter(x => x.isCommander && x.enteredTurn === G.turn)[0] || allPerms().filter(x => x.isCommander && x.enteredTurn === G.turn)[0] || null; }
});
Object.assign(PRE_CMD, {
    async ff_tidusMove(P, src) { const mine = P.bf.filter(isCreature); const from = await pickCard(P, mine.filter(ffHasCounter), `${src.card.name}: you may move a counter from target creature you control (first target)`, { optional: true }); if (!from) return null; const to = await pickCard(P, mine.filter(x => x !== from), `${src.card.name}: onto a second target creature you control`, { optional: true }); return to ? { from, to } : null; },
    async ff_gatta(P, src) { const pool = P.bf.filter(isCreature); return pool.length ? await pickCard(P, pool, `${src.card.name}: choose target creature you control`, { required: true }) : null; },
    async ff_protection(P, src) { const out = [], pool = allPerms().filter(c => isCreature(c) && !has(c, 'shroud') && !(has(c, 'hexproof') && c.owner !== P.i)); for (let k = 0; k < 3; k++) { const left = pool.filter(c => !out.includes(c)); if (!left.length) break; const c = await pickCard(P, left, `${src.card.name}: choose up to three target creatures (${k + 1})`, { optional: true }); if (!c) break; out.push(c); } return out; },
    async ff_sending(P, src) { const pool = G.players.flatMap(X => gsT(X.gy).filter(c => /\bCreature\b/.test(c.card.type))); return pool.length ? await pickCard(P, pool, `${src.card.name}: you may exile target creature card from a graveyard`, { optional: true }) : null; },
    async ff_rikkuMove(P, src) { const opp = foes(P).flatMap(F => F.bf).filter(x => isCreature(x) && ffHasCounter(x) && !has(x, 'shroud') && !has(x, 'hexproof')); if (!opp.length) return null; const from = await pickCard(P, opp, `${src.card.name}: target creature an opponent controls`, { required: true }); const to = await pickCard(P, P.bf.filter(isCreature), `${src.card.name}: target creature you control`, { required: true }); return from && to ? { from, to } : null; },
    async ff_seymour(P, src) { const pool = P.bf.filter(x => x !== src && isCreature(x)); return pool.length ? await pickCard(P, pool, `${src.card.name}: put counters on another target creature you control`, { required: true }) : null; },
    async ff_whistle(P, src) { const pool = P.bf.filter(isCreature); return pool.length ? await pickCard(P, pool, `${src.card.name}: target creature you control (it gets counters equal to the revealed creature's mana value)`, { optional: true }) : null; },
    async ff_sin(P, src) { const out = [], pool = allPerms().filter(x => x !== src && ffHasCounter(x) && /\b(Artifact|Creature|Enchantment)\b/.test(x.card.type)); for (let k = 0; k < pool.length; k++) { const left = pool.filter(x => !out.includes(x)); const c = await pickCard(P, left, `${src.card.name}: remove all counters from any number of permanents (or none to stop)`, { optional: true }); if (!c) break; out.push(c); } return out; },
    async ff_defenseLeave(P, src) { const pool = P.bf.filter(x => x !== src); return pool.length ? await pickCard(P, pool, `${src.card.name}: put those counters on target permanent you control`, { required: true }) : null; },
    async ff_decision(P, src) {
        const mode = await pickMode(P, [[], []], src); if (mode < 0) return false;
        if (mode === 0) return { mode: 0 };
        const pool = gsT(P.gy).filter(c => !/\b(Instant|Sorcery)\b/.test(c.card.type)), out = [];
        for (let k = 0; k < 2; k++) { const left = pool.filter(c => !out.includes(c)); if (!left.length) break; const c = await pickCard(P, left, `${src.card.name}: choose one or two target permanent cards (${k + 1})`, { optional: k === 1, required: k === 0 }); if (!c) break; out.push(c); }
        return { mode: 1, picks: out };
    },
    async ff_detour(P, src) {
        const opts = [], labels = [];
        G.stack.filter(it => it.kind === 'spell' && it.o !== src).forEach(it => { opts.push({ kind: 'spell', it }); labels.push(`Spell: ${it.name}`); });
        allPerms().filter(c => !/\bLand\b/.test(c.card.type) && !has(c, 'shroud') && !(has(c, 'hexproof') && c.owner !== P.i)).forEach(c => { opts.push({ kind: 'perm', o: c }); labels.push(`${c.card.name} (${G.players[c.owner].name})`); });
        G.players.forEach(X => gsT(X.gy).forEach(c => { opts.push({ kind: 'gy', o: c, X }); labels.push(`In graveyard: ${c.card.name} (${X.name})`); }));
        if (!opts.length) return null;
        const w = await pickWord(P, `${src.card.name}: choose target spell, nonland permanent, or card in a graveyard`, labels); return opts[Math.max(0, labels.indexOf(w))];
    },
    async ff_forgeHeroes(P, src) { const pool = allPerms().filter(x => x.isCommander && x.enteredTurn === G.turn); return pool.length ? await pickCard(P, pool, `${src.card.name}: choose target commander that entered this turn`) : null; },
    async ff_defenseMove(P, src) { const mine = P.bf.filter(ffHasCounter); if (!mine.length) return null; const from = await pickCard(P, mine, `${src.card.name}: move counters from target permanent you control`, { required: true }); const to = await pickCard(P, P.bf.filter(x => x !== from), `${src.card.name}: onto a second target permanent you control`, { required: true }); if (!from || !to) return null; const moves = []; for (const k of ffKinds(from)) { const have = k === '+1/+1' ? from.counters : k === '-1/-1' ? -from.counters : from.ctr[k]; const n = await askNumber(P, `${src.card.name}: how many ${k} counters to move?`, 0, have, have, { card: src.card }); if (n > 0) moves.push([k, n]); } return { from, to, moves }; }
});
Object.assign(CMD_SCORE, { ff_tidusMove: () => 0, ff_gatta: () => 0, ff_protection: () => 6, ff_decision: () => 7, ff_whistle: () => 7, ff_detour: () => 8, ff_defenseMove: () => 0, ff_scholar: () => 3, ff_together: () => 1, ff_stadium: () => 3, ff_rikkuMove: () => 4, ff_seymourMonstrosity: () => 4, ff_forgeHeroes: () => 1, ff_tromellProlif: () => 3 });
Object.assign(CMD, {
    async ff_tidusMove(P, e, t, src) { const pre = slPre('ff_tidusMove'); const c = pre ? pre.v : AI_PRE.ff_tidusMove(P); if (!c || !onBf(c.from.uid) || !onBf(c.to.uid) || !ffHasCounter(c.from)) return; await ffMove(P, c.from, c.to, src); },
    async ff_tidusDraw(P, e, t, src) { const yes = P.isAI || AUTOPLAY ? true : await askYes(P, `${src.card.name}: draw a card and proliferate?`, { card: src.card }); if (!yes) return; drawCards(P, 1); await applyEffect(P, { t: 'proliferate' }, null, src); },
    ff_chocobo(P, e, t, src) { P.bf.filter(x => isCreature(x) && ffHasCounter(x)).forEach(x => x.tkw.push('double strike')); log('Creatures with counters gain double strike until end of turn.'); },
    ff_gatta(P, e, t, src) { const pre = slPre('ff_gatta'); const x = pre ? pre.v : AI_PRE.ff_gatta(P); if (x && onBf(x.uid)) { x.ffPrevent = G.turn; log(`Damage to ${x.card.name} this turn is prevented and becomes +1/+1 counters.`); } },
    ff_protection(P, e, t, src) { const pre = slPre('ff_protection'); const list = (pre ? pre.v : AI_PRE.ff_protection(P)) || []; list.filter(x => x && onBf(x.uid)).forEach(x => { addNamedCounter(x, 'shield', 1); log(`${x.card.name} gets a shield counter.`); }); },
    ff_sending(P, e, t, src) {
        const pre = slPre('ff_sending'); const c = pre ? pre.v : AI_PRE.ff_sending(P); if (!c) return; const X = G.players.find(z => gsT(z.gy).includes(c)); if (!X) return;
        pull(X.gy, c); X.exile.push(c); const card = { id: `token-${uidSeq}`, name: 'Spirit token', fullName: 'Spirit token', cost: '', cmc: 0, type: 'Token Creature — Spirit', text: 'Flying', power: '1', toughness: '1', colors: ['W'], ci: ['W'], img: null, imgS: null, legal: {} };
        const tok = makeObj(card, P.i, { token: true }); P.bf.push(tok); G.lastMade = tok; fire('enters', { o: tok }); tokenMade(P); if ((c.card.cmc || 0) >= 4) putCounters(tok, 1, P); log(`${P.name} exiles ${c.card.name} and creates a Spirit token.`);
    },
    ff_stadium(P, e, t, src) { const x = t && t.o; if (x && onBf(x.uid)) { x.ffStadium = G.turn; x.tkw.push('unblockable'); log(`${x.card.name} can't be blocked this turn and draws cards for each kind of counter on it.`); } },
    ff_rikkuEvade(P, e, t, src) { const x = G.ctxRaw && G.ctxRaw.o; if (x && onBf(x.uid)) { x.tkw.push('unblockable'); log(`${x.card.name} can't be blocked by creatures your opponents control this turn.`); } },
    async ff_rikkuMove(P, e, t, src) { const pre = slPre('ff_rikkuMove'); const c = pre ? pre.v : AI_PRE.ff_rikkuMove(P); if (!c || !onBf(c.from.uid) || !onBf(c.to.uid) || !ffHasCounter(c.from)) return; await ffMove(P, c.from, c.to, src); },
    ff_seymour(P, e, t, src) { const pre = slPre('ff_seymour'); const x = pre ? pre.v : AI_PRE.ff_seymour(P, src); if (x && onBf(x.uid) && onBf(src.uid)) putCounters(x, Math.max(0, pow(src)), P); },
    async ff_seymourMonstrosity(P, e, t, src) { const X = P.bf.filter(isCreature).reduce((a, c) => a + ffTotalCounters(c), 0); if (X > 0) await applyEffect(P, { t: 'monstrosity', n: X }, null, src); },
    async ff_tromellProlif(P, e, t, src) { const X = P.bf.filter(x => isCreature(x) && !x.token && x.enteredTurn === G.turn).length; for (let k = 0; k < X; k++) await applyEffect(P, { t: 'proliferate' }, null, src); },
    async ff_decision(P, e, t, src) {
        const pre = slPre('ff_decision'); const c = pre ? pre.v : AI_PRE.ff_decision(P); if (!c) return;
        if (c.mode === 0) {
            const f = await chooseSac(P, src, 'creature', src.card.name); if (!f) return;
            fire('sacrificed', { o: f }); dieOrLeave(f, 'gy'); log(`${P.name} ${you(P) ? 'sacrifice' : 'sacrifices'} ${f.card.name}.`); drawCards(P, 1);
            for (const kind of ['Creature', 'Land']) { const pool = P.hand.filter(x => new RegExp(`\\b${kind}\\b`).test(x.card.type)); if (!pool.length) continue; const pick = P.isAI || AUTOPLAY ? pool.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] : await pickCard(P, pool, `${src.card.name}: you may put a ${kind.toLowerCase()} card from your hand onto the battlefield`, { optional: true }); if (!pick) continue; pull(P.hand, pick); resetObj(pick); pick.enteredTurn = G.turn; P.bf.push(pick); fire(kind === 'Land' ? 'landfall' : 'enters', { o: pick }); if (Rx(pick).etb.length) (G.trigQ = G.trigQ || []).push({ P, o: pick, effects: Rx(pick).etb }); log(`${P.name} puts ${pick.card.name} onto the battlefield.`); }
        } else (c.picks || []).filter(x => x && gsT(P.gy).includes(x)).forEach(x => { pull(P.gy, x); P.hand.push(x); log(`${x.card.name} returns to ${P.name}'s hand.`); });
        sba();
    },
    async ff_whistle(P, e, t, src) {
        const rev = []; let found = null;
        while (P.library.length) { const c = P.library.pop(); rev.push(c); if (/\bCreature\b/.test(c.card.type)) { found = c; break; } }
        log(`${P.name} reveals ${rev.map(c => c.card.name).join(', ') || 'nothing'}.`);
        if (found) P.hand.push(found);
        shuffle(rev.filter(c => c !== found)).forEach(c => P.library.unshift(c));
        if (found) { const pre = slPre('ff_whistle'); const x = pre ? pre.v : AI_PRE.ff_whistle(P); const n = found.card.cmc || 0; if (x && onBf(x.uid) && n > 0) putCounters(x, n, P); }
    },
    async ff_kimahri(P, e, t, src) {
        if (onBf(src.uid)) putCounters(src, 1, P);
        const pool = foes(P).flatMap(F => F.bf).filter(x => isCreature(x) && !has(x, 'shroud') && !has(x, 'hexproof')); if (!pool.length) return;
        const x = P.isAI || AUTOPLAY ? pool.sort((a, b) => creatureValue(b) - creatureValue(a))[0] : await pickCard(P, pool, `${src.card.name}: tap target creature an opponent controls`, { required: true });
        if (!x) return; x.tapped = true; fire('tapped', { o: x }); log(`${x.card.name} becomes tapped.`);
        if (!onBf(src.uid)) return;
        const yes = P.isAI || AUTOPLAY ? creatureValue(x) > creatureValue(src) + 1 : await askYes(P, `${src.card.name}: become a copy of ${x.card.name}?`, { card: src.card });
        if (!yes) return;
        const own = src.card; const ab = 'At the beginning of combat on your turn, put a +1/+1 counter on ~ and tap target creature an opponent controls. Then you may have ~ become a copy of that creature, except its name is ~ and it has vigilance and this ability.';
        src.copyOf = src.copyOf || own;
        src.card = { ...x.card, id: `${x.card.id}-kim${uidSeq}`, name: own.name, fullName: own.fullName || own.name, text: `${x.card.text || ''}\nVigilance\n${ab}`.trim() };
        log(`${own.name} becomes a copy of ${x.card.name}.`);
    },
    async ff_sin(P, e, t, src) {
        const pre = slPre('ff_sin'); const list = (pre ? pre.v : AI_PRE.ff_sin(P)) || []; let n = 0;
        list.filter(x => x && onBf(x.uid)).forEach(x => { n += ffTotalCounters(x); x.counters = 0; Object.keys(x.ctr || {}).forEach(k => { if (k !== 'loyalty') x.ctr[k] = 0; }); });
        if (n > 0) log(`${n} counters are removed.`);
        if (n > 0 && onBf(src.uid)) putCounters(src, 2 * n, P);
        sba();
    },
    ff_defenseLeave(P, e, t, src) {
        const pre = slPre('ff_defenseLeave'); const x = pre ? pre.v : AI_PRE.ff_defenseLeave(P); const raw = G.ctxRaw || {}; const snap = raw.snap; if (!x || !snap || !onBf(x.uid)) return;
        if (snap.plus) putCounters(x, snap.plus, P); if (snap.minus) { x.counters -= snap.minus; fire('counters', { P, o: x, n: -snap.minus }); } Object.keys(snap.named || {}).forEach(k => addNamedCounter(x, k, snap.named[k]));
    },
    ff_defenseMove(P, e, t, src) { const pre = slPre('ff_defenseMove'); const c = pre ? pre.v : null; if (!c || !onBf(c.from.uid) || !onBf(c.to.uid)) return; (c.moves || []).forEach(([k, n]) => { ffRemove(c.from, k, n); ffAdd(c.to, k, n, P); }); log(`${P.name} moves counters from ${c.from.card.name} to ${c.to.card.name}.`); },
    async ff_scholar(P, e, t, src) {
        const plains = P.library.filter(c => /\bPlains\b/.test(c.card.type)); if (!plains.length) { shuffle(P.library); return; }
        const c = P.isAI || AUTOPLAY ? plains[0] : await pickCard(P, plains, `${src.card.name}: search for a Plains card`, { required: true });
        pull(P.library, c); log(`${P.name} reveals ${c.card.name}.`);
        const lands = X => X.bf.filter(x => /\bLand\b/.test(x.card.type)).length; const more = foes(P).some(F => lands(F) > lands(P));
        const put = more && (P.isAI || AUTOPLAY ? true : await askYes(P, `${src.card.name}: put ${c.card.name} onto the battlefield tapped?`, { card: c.card, yes: 'Put it onto the battlefield', no: 'Put it into my hand' }));
        if (put) { resetObj(c); c.tapped = true; c.enteredTurn = G.turn; P.bf.push(c); fire('landfall', { o: c }); } else P.hand.push(c);
        shuffle(P.library);
    },
    ff_together(P, e, t, src) { const x = t && t.o; if (x && onBf(x.uid)) { x.ffReturnTurn = G.turn; log(`${x.card.name} will return to its owner's hand if it dies this turn.`); } },
    ff_bane(P, e, t, src) { let n = 0; allPerms().filter(x => x !== src && /\b(Artifact|Enchantment)\b/.test(x.card.type) && !has(x, 'indestructible')).forEach(x => { destroy(x, src.card.name); n++; }); sba(); if (n > 0 && onBf(src.uid)) putCounters(src, n, P); },
    async ff_rejuvenator(P, e, t, src) {
        const X = Math.max(0, src.lastPow ?? 0); let k = 0;
        while (k < X) { const lands = P.library.filter(c => /\bBasic\b/.test(c.card.type) && /\bLand\b/.test(c.card.type)); if (!lands.length) break; const c = P.isAI || AUTOPLAY ? lands[0] : await pickCard(P, lands, `${src.card.name}: search for a basic land (${k + 1} of up to ${X})`, { optional: true }); if (!c) break; pull(P.library, c); resetObj(c); c.enteredTurn = G.turn; P.bf.push(c); fire('landfall', { o: c }); k++; }
        shuffle(P.library); if (k) log(`${P.name} puts ${k} basic land${k === 1 ? '' : 's'} onto the battlefield.`);
    },
    async ff_detour(P, e, t, src) {
        const pre = slPre('ff_detour'); const c = pre ? pre.v : AI_PRE.ff_detour(P); if (!c) return;
        let card, owner;
        if (c.kind === 'spell') { const it = c.it; if (G.stack.indexOf(it) < 0) return; G.stack.splice(G.stack.indexOf(it), 1); card = it.o; owner = G.players[card.owner]; removeFromZones(card); }
        else if (c.kind === 'perm') { const x = c.o; if (!onBf(x.uid)) return; owner = G.players[x.owner]; card = x; if (x.token) { leaveBattlefield(x, 'gy'); return; } leaveBattlefield(x, 'library'); if (owner.command.includes(x)) { sba(); return; } /* a commander went to the command zone instead (903.9) */ pull(owner.library, x); }
        else { owner = c.X; card = c.o; if (!gsT(owner.gy).includes(card)) return; pull(owner.gy, card); }
        const top = owner.isAI || AUTOPLAY ? permValue(card) >= 3 : await askYes(owner, `${src.card.name}: put ${card.card.name} on top of your library? (No = bottom)`, { card: card.card, yes: 'Top', no: 'Bottom' });
        if (top) owner.library.push(card); else owner.library.unshift(card);
        log(`${card.card.name} is put on the ${top ? 'top' : 'bottom'} of ${owner.name}'s library.`); sba();
    },
    ff_fathom(P, e, t, src) { drawCards(P, 1); },
    ff_bred(P, e, t, src) { drawCards(P, 1); },
    ff_forgeHeroes(P, e, t, src) { const pre = slPre('ff_forgeHeroes'); const x = pre ? pre.v : AI_PRE.ff_forgeHeroes(P); if (!x || !onBf(x.uid)) return; if (isCreature(x)) putCounters(x, 1, P); if (/\bPlaneswalker\b/.test(x.card.type)) x.ctr.loyalty = (x.ctr.loyalty || 0) + 1; }
});
