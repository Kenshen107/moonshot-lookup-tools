// =====================================================================
// The game. Players are G.players[0] (you) and [1] (the opponent).
// Objects ("o") are cards in play or in a zone: { uid, card, owner, ... }.
// Simplifications for this base model: no stack (spells resolve at once),
// instants can be cast in your main phases, after blocks on your attack,
// and while blocking; triggered abilities other than "when this enters"
// aren't automated.
// =====================================================================
let G = null;
let uidSeq = 1;
let AUTOPLAY = new URLSearchParams(location.search).has('autoplay'); // testing: the game plays both sides

function makeObj(card, owner, extra) {
    // counters: net +1/+1 (negative = -1/-1; the two cancel, rule 704.5q); ctr: other named counters
    const o = Object.assign({ uid: uidSeq++, card, front: card, owner, tapped: false, sick: true, dmg: 0, counters: 0, ctr: {}, tp: 0, tq: 0, tkw: [], attachedTo: null, dt: false, token: false, isCommander: false, etbDue: !!(extra && extra.token) }, extra || {});
    { let at = o.attachedTo; Object.defineProperty(o, 'attachedTo', { enumerable: true, configurable: true, get() { return at; }, set(v) { if (v !== at) { at = v; attVer++; } } }); } // attachments are looked up by host (attachmentsOf), so changes are counted
    return o;
}
const Rx = o => { const r = o.card._r || rulesFor(o.card); if (o.mcGrant !== undefined && typeof mcView === 'function') return mcView(o, r); if (o.whoView && typeof whoView === 'function') return whoView(o, r); return r.msProps ? msView(o, r) : r; }; // msProps: flags that only work at max speed (15n-samutdf.js)
// The player holding the device (G.view; always 0 except in a pass-and-play game) and the other one
// Fixed seat (live-play redesign, 2026-12-11): in an online game everything this browser's person does or sees belongs to LIVE.seat, whatever G.view says.
// G.view only says who is acting while another seat's replayed action runs (LIVE.inAct) and, in pass-and-play, whose turn at the device it is.
const seatNow = () => (typeof LIVE !== 'undefined' && LIVE.actor != null) ? LIVE.actor : (typeof LIVE !== 'undefined' && LIVE.on && !LIVE.viewer && !LIVE.inAct && LIVE.seat >= 0 && G && G.hotseat && G.hotseat.live) ? LIVE.seat : (G.view || 0);
const me = () => G.players[seatNow() || 0];
// The opponent whose board and bar are shown: the only one in a 1v1; in a pod, the one you tapped, else whose turn it is, else the one being attacked
const foe = () => {
    const v = seatNow() || 0;
    if (G.players.length === 2) return G.players[1 - v];
    const pick = G.players[G.focusPick];
    if (pick && pick.i !== v && !pick.out) return pick;
    const act = G.players[G.active];
    if (act && act.i !== v && !act.out) return act;
    const def = G.players[G.defender];
    if (def && def.i !== v && !def.out) return def;
    return seatAfter(v);
};
const you = P => !!P && P.i === 0 && !(G && G.hotseat);
// Seats and opponents (2 to 4 players; 2026-10-14). A player who has lost has `out` set and takes no more part.
// opp(P) is "the" opponent for code written for two players: the player being attacked while P attacks (or defends),
// otherwise the next living player in turn order. foes(P) is every living opponent; use it for "each opponent" and "an opponent".
const Z = () => G.players.map(() => 0); // a counter per seat
const alive = P => !P.out;
const seatAfter = (i, from = 1) => { const n = G.players.length; for (let k = from; k <= n; k++) { const j = (i + k) % n; if (!G.players[j].out) return G.players[j]; } return G.players[i]; };
const foes = P => G.players.filter(x => x !== P && !x.out);
function opp(P) {
    if (G.players.length === 2) return G.players[1 - P.i];
    if (G.defender != null && !G.players[G.defender].out) { if (P.i === G.active && P.i !== G.defender) return G.players[G.defender]; if (P.i === G.defender) return G.players[G.active]; }
    return seatAfter(P.i);
}
// allPerms() is called inside every power / keyword / static check, so its list is kept until a battlefield changes (2026-10-20, lab profile:
// it was 29% of a 4-player game). Each player's `bf` array counts its own changes (watchBf); a replaced array or a changed length is noticed too.
// The returned array is shared: don't change it (copy with [...allPerms()] first).
let permVer = 0, permCache = null, permCacheVer = -1, permCacheN = -1, permCacheG = null;
const WATCHED = ['push', 'splice', 'unshift', 'pop', 'shift', 'sort', 'reverse', 'fill', 'copyWithin'];
function watchBf(arr) { WATCHED.forEach(m => { const f = Array.prototype[m]; Object.defineProperty(arr, m, { value: function (...a) { permVer++; return f.apply(this, a); }, enumerable: false, configurable: true, writable: true }); }); permVer++; return arr; }
function allPerms() {
    const ps = G.players; let n = 0;
    for (let i = 0; i < ps.length; i++) n += ps[i].bf.length;
    if (permCache !== null && permCacheVer === permVer && permCacheN === n && permCacheG === G) return permCache;
    const out = []; for (let i = 0; i < ps.length; i++) { const b = ps[i].bf; for (let j = 0; j < b.length; j++) out.push(b[j]); }
    permCache = out; permCacheVer = permVer; permCacheN = n; permCacheG = G;
    return out;
}
// The permanents that have static abilities (lords, anthems), kept like allPerms(): staticBuffs asks for them on every power / toughness check
let attVer = 0, amCache = null, amVer = -1, amPerms = null;
const NO_ATT = [];
// The Auras and Equipment attached to one permanent (cached until a battlefield or an attachment changes)
function attachmentsOf(uid) {
    const all = allPerms();
    if (amCache === null || amVer !== attVer || amPerms !== all) {
        amCache = new Map();
        for (let i = 0; i < all.length; i++) { const a = all[i], h = a.attachedTo; if (h != null) { const l = amCache.get(h); if (l) l.push(a); else amCache.set(h, [a]); } }
        amVer = attVer; amPerms = all;
    }
    return amCache.get(uid) || NO_ATT;
}
function bumpCaches() { permVer++; attVer++; }
// A filtered copy of allPerms() kept until the battlefield changes (permsBy('lord', a => Rx(a).lordAddSub)): for rare card properties asked about on every check
const permsByCache = {};
function madOf(c) { return Rx(c).madness || (typeof vcMad === 'function' ? vcMad(c) : null); } // madness cost of a card; Falkenrath Gorger grants it to Vampire cards (15zz-voc1.js)
function permsBy(key, pred) {
    const all = allPerms(), c = permsByCache[key];
    if (c && c.all === all) return c.list;
    const list = all.filter(pred); permsByCache[key] = { all, list };
    return list;
}
const typeRxCache = new Map();
const typeRx = t => { let r = typeRxCache.get(t); if (!r) { r = new RegExp(`\\b${t}\\b`); typeRxCache.set(t, r); } return r; };
let srcCache = null, srcVer = -1, srcN = -1, srcG = null;
function staticSources() {
    const all = allPerms();
    if (srcCache !== null && srcVer === permVer && srcN === all.length && srcG === G && permCache === all) return srcCache;
    srcCache = all.filter(a => { const st = Rx(a).statics; return !!st && st.length > 0; }); srcVer = permVer; srcN = all.length; srcG = G;
    return srcCache;
}
const onBf = uid => { const ps = G.players; for (let i = 0; i < ps.length; i++) { const b = ps[i].bf; for (let j = 0; j < b.length; j++) if (b[j].uid === uid) return b[j]; } return null; };
function findObj(uid) {
    const onStack = G.stack.find(it => it.kind === 'spell' && it.o.uid === uid);
    if (onStack) return onStack.o;
    for (const P of G.players) for (const z of ['bf', 'hand', 'command', 'gy', 'exile']) { const o = P[z].find(x => x.uid === uid); if (o) return o; }
    return null;
}
const ctrl = o => G.players[o.owner];
const isCreature = o => !o.enchOnly && !o.artOnly && !(o.hgNotCr && G && o.hgNotCr === G.turn) && !(o.impending && o.ctr && o.ctr.time > 0) && !(o.bestowed && o.attachedTo) && (marchCreature(o) || (typeof leaLandCreature === 'function' && leaLandCreature(o)) || !!o.permAnimated || (typeof stationCreature === 'function' && stationCreature(o)) || (Rx(o).kind === 'creature' && !(Rx(o).selfCond && Rx(o).selfCond.some(c => c.notCreature && !!G && condOk(c.cond, ctrl(o), o)))) || (!!G && (o.crewed === G.turn || (!!o.animated && o.animated.turn === G.turn))));
function buffsOn(o) {
    const b = { p: 0, q: 0, kw: [] };
    const perms0 = attachmentsOf(o.uid);
    for (let pi = 0; pi < perms0.length; pi++) {
        const a = perms0[pi];
        if (!(Rx(a).buff || Rx(a).buffCond)) continue;
        const R = Rx(a);
        if (R.buffCond && condOk(R.buffCond.cond, ctrl(a), a)) b.kw.push(...R.buffCond.kw);
        if (!R.buff) continue;
        b.p += R.buff.p; b.q += R.buff.q; b.kw.push(...R.buff.kw);
        if (R.buffCmdr) { const x = Math.max(0, ...[...G.players[a.owner].command, ...G.players[a.owner].bf].filter(c => c.isCommander && c.owner === a.owner).map(c => c.card.cmc || 0)); b.p += x; b.q += x; } // Tangleweave Armor
        if (R.buffPerAttached) { const k = attachmentsOf(o.uid).filter(x => /\b(?:Aura|Equipment)\b/.test(x.card.type)).length; b.p += R.buffPerAttached.p * k; b.q += R.buffPerAttached.q * k; } // Mantle of the Ancients
        if (R.buffPer) { const k = countFn(R.buffPer.what)(R.buffPer.host ? o : a); b.p += R.buffPer.p * k; b.q += R.buffPer.q * k; }
        if (R.eidolon) { const k = eidolonN(a); b.p += k; b.q += k; } // Eidolon of Countless Battles, on its host
    }
    if (G && !lostAbilities(o)) {
        if (Rx(o).eidolon) { const k = eidolonN(o); b.p += k; b.q += k; }
        if (Rx(o).spiritdancer) { const k = attachmentsOf(o.uid).filter(a => (hasType(a, 'Aura') || a.bestowed)).length; b.p += 2 * k; b.q += 2 * k; } // Kor Spiritdancer
    }
    const st = staticBuffs(o);
    b.p += st.p; b.q += st.q; b.kw.push(...st.kw);
    // Magic 2010: Coat of Arms (each one counts), Relentless Rats
    if (G && isCreature(o)) {
        const coats = allPerms().filter(a => Rx(a).coatOfArms && !lostAbilities(a)).length;
        if (coats) { const mine = creatureTypesOf(o); const k = mine.length ? allPerms().filter(x => x !== o && isCreature(x) && (Rx(x).kw.has('changeling') || Rx(o).kw.has('changeling') || creatureTypesOf(x).some(ty => mine.includes(ty)))).length : 0; b.p += k * coats; b.q += k * coats; }
        if (Rx(o).namedBuff && !lostAbilities(o)) { const k = allPerms().filter(x => x !== o && isCreature(x) && x.card.name === o.card.name).length; b.p += k; b.q += k; }
    }
    if (!lostAbilities(o)) for (const c of Rx(o).selfCond || []) if (!c.notCreature && !c.base && condOk(c.cond, ctrl(o), o)) { b.p += c.p; b.q += c.q; b.kw.push(...c.kw); }
    return b;
}
// Eidolon of Countless Battles: +1/+1 for each creature and each Aura its controller has
function eidolonN(a) { const X = G.players[a.owner]; return X.bf.filter(isCreature).length + X.bf.filter(y => hasType(y, 'Aura') || y.bestowed).length; }
function creatureTypesOf(o) { const m = (o.card.type || '').match(/—\s*(.+)$/); return m && /Creature/.test(o.card.type) ? m[1].split(/\s+/).filter(Boolean) : []; }
// Convincing Mirage: the basic land type is chosen as it enters; the game picks it (a shortcut):
// a color the land's controller doesn't use if it's their land, else the one they need most
function mirageColor(aura, land) {
    if (aura.chosenLandColor) return aura.chosenLandColor;
    const X = G.players[land.owner], need = { W: 0, U: 0, B: 0, R: 0, G: 0 };
    [...X.hand, ...X.bf, ...X.library].forEach(c => (c.card.colors || []).forEach(k => { if (need[k] !== undefined) need[k]++; }));
    const order = Object.keys(need).sort((a, b) => need[a] - need[b]);
    aura.chosenLandColor = aura.owner !== land.owner ? order[0] : order[order.length - 1];
    log(`${aura.card.name}: the chosen land type is ${{ W: 'Plains', U: 'Island', B: 'Swamp', R: 'Mountain', G: 'Forest' }[aura.chosenLandColor]}.`);
    return aura.chosenLandColor;
}
// Pithing Needle: the name is chosen as it enters (you pick from the opponent's permanents with activated abilities)
async function needleName(P, o) {
    const pool = foes(P).flatMap(F => F.bf).filter(x => actsOf(x).some(a => !a.effects.every(e => e.t === 'addMana')));
    const uniq = pool.filter((x, i) => pool.findIndex(y => y.card.name === x.card.name) === i);
    let pick = null;
    if (P.isAI || AUTOPLAY) pick = uniq.sort((a, b) => permValue(b) - permValue(a))[0] || null;
    else pick = await pickCard(P, uniq, `${o.card.name}: choose a card name (their activated abilities can't be used)`);
    o.needleName = pick ? pick.card.name : null;
    log(`${o.card.name}: ${pick ? `the chosen name is ${pick.card.name}` : 'no card name was chosen'}.`);
}
const needled = (o, a) => !!G && !a.effects.every(e => e.t === 'addMana') && allPerms().some(n => Rx(n).needle && n.needleName && n.needleName === o.card.name && !lostAbilities(n));
function onBfQuick(o) { const X = G.players[o.owner]; return !!X && X.bf.includes(o); }
// March of the Machines: noncreature artifacts on the battlefield are creatures (P/T = mana value)
function marchCreature(o) { return !!G && !!G.marchOn && o.uid !== undefined && /\bArtifact\b/.test(o.card.type) && Rx(o).kind !== 'creature' && onBfQuick(o); }
function basePT(o, which) {
    const R = Rx(o);
    if (G && G.marchOn && R.kind !== 'creature' && /\bArtifact\b/.test(o.card.type) && !o.permAnimated) return o.card.cmc || 0; // March of the Machines
    if (o.permAnimated && o.permAnimated.life && G) return Math.max(0, G.players[o.owner].life); // Ajani Goldmane's Avatar
    if (o.permAnimated && o.permAnimated.p !== undefined) return o.permAnimated[which];
    if (G && isCreature(o) && ((G.players[o.owner].emblems) || []).includes('frNine')) return 9; // The Capitoline Triad's emblem
    if (G && isCreature(o)) { const lb = allPerms().find(a => a.owner === o.owner && a !== o && Rx(a).lordBase && !lostAbilities(a)); if (lb) return Rx(lb).lordBase[which]; } // Graaz: other creatures you control have base power and toughness 5/3
    if (R.duplicant && o.imprinted && /Creature/.test(o.imprinted.card.type)) return Number(which === 'p' ? o.imprinted.card.power : o.imprinted.card.toughness) || 0;
    if (G) { const st = attachmentsOf(o.uid).find(a => Rx(a).buffBase); if (st) return Rx(st).buffBase[which]; }
    if (typeof leaLandCreature === 'function' && leaLandCreature(o)) return leaAnimPT(o); // Living Lands, Kormus Bell, Animate Artifact
    if (o.animated && G && o.animated.turn === G.turn) return o.animated[which];
    if (o.baseSet && G && o.baseSet.turn === G.turn) return o.baseSet[which];
    if (o.permAnimated && G) return countFn(o.permAnimated.what)(o);
    if (which === 'p' && o.bpHand === G.turn && G) return G.players[o.owner].hand.length; // Ms. Marvel: base power equals the cards in hand until end of turn
    if (o.baseForever) return o.baseForever[which]; // Seven of Nine, Unassimilated: base power and toughness 7/9
    const baseSet = (R.selfCond || []).find(c => c.base && G && condOk(c.cond, ctrl(o), o));
    let v = baseSet ? baseSet.base[which] : R.cdaSet && R.cdaSet[which] && !o.card.noCda ? countFn(R.cdaSet[which])(o) + (which === 'q' ? R.cdaSet.qPlus || 0 : 0) : Number(which === 'p' ? o.card.power : o.card.toughness) || 0;
    if (R.cdaAdd) v += R.cdaAdd[which] * countFn(R.cdaAdd.what)(o);
    return v;
}
let pow = o => (o.whoSwitch && G && o.whoSwitch === G.turn) ? (basePT(o, 'q') + o.counters + o.tq + buffsOn(o).q + ptTimed(o, 'q')) : basePT(o, 'p') + o.counters + o.tp + buffsOn(o).p + ptTimed(o, 'p'); // whoSwitch: Reverse the Polarity swaps power and toughness until end of turn
// Combat damage a creature assigns: its power, or its toughness under High Alert / The Kingpin of Crime (15v-sixdecks.js)
const cdmgOf = o => (typeof sxToughDmg === 'function' && sxToughDmg(o)) ? tou(o) : pow(o);
// The computer's estimate of the combat damage a creature deals in combat: its power, or toughness under High Alert / The Kingpin of Crime, plus Doran's +X/+X (sxAdm in 15v-sixdecks.js)
let adm = o => (typeof sxAdm === 'function' ? sxAdm(o) : pow(o));
let tou = o => (o.whoSwitch && G && o.whoSwitch === G.turn) ? (basePT(o, 'p') + o.counters + o.tp + buffsOn(o).p + ptTimed(o, 'p')) : basePT(o, 'q') + o.counters + o.tq + buffsOn(o).q + ptTimed(o, 'q');
const hasBase = (o, k) => ((k === 'indestructible' && o.tkw.includes('-indestructible')) || (k === 'flying' && !!G && attachmentsOf(o.uid).some(a => (a.leaBound || (Rx(a).buff && Rx(a).buff.kw.includes('-flying')))))) ? false : (!!G && o.uid !== undefined && G.players[o.owner] && G.players[o.owner].bf.some(a => a !== o && Rx(a).permKw && Rx(a).permKw.includes(k) && !lostAbilities(a))) || (k === 'indestructible' && o.aegisBy && (() => { const a = onBf(o.aegisBy); return a && a.owner === o.owner; })()) || (Rx(o).kw.has(k) && !lostAbilities(o)) || o.tkw.includes(k) || (k === 'indestructible' && !!o.ctr && o.ctr.indestructible > 0) || (!!o.animated && !!G && o.animated.turn === G.turn && o.animated.kw.includes(k)) || buffsOn(o).kw.includes(k);
let has = (o, k) => (k === 'first strike' && typeof whoBatHas === 'function' && whoBatHas(o)) ? true : (k === 'defender' && !!G && (o.dcNoDefTurn === G.turn || (o.counters >= 3 && Rx(o).mkPhantasm && !lostAbilities(o)))) ? false : ((k === 'hexproof' && typeof tkHexproof === 'function' && tkHexproof(o)) || (k === 'hexproof' && o.card && !o.slDealt && Rx(o).slHexNoDmg)) ? true : (k === 'indestructible' && !!G && o.owner !== undefined && !!G.players[o.owner] && (G.players[o.owner].emblems || []).includes('indestructAll') && /Artifact|Creature|Enchantment|Land/.test(o.card.type)) ? true : (k === 'indestructible' && !!G && !!o.indUntil && G.turn <= o.indUntil) ? true : (!!o.ctr && o.ctr[k] > 0 && KW_COUNTERS.has(k)) ? true : (!!G && !!G.noHexproof && (k === 'hexproof' || k === 'shroud') && G.noHexproof.turn === G.turn && o.owner !== G.noHexproof.by) ? false : (!!G && typeof svHasOv === 'function' && svHasOv(o, k) !== null) ? svHasOv(o, k) : hasBase(o, k); // Arcane Lighthouse
const lockedOut = o => !!o.lockedBy && (() => { const a = onBf(o.lockedBy); return !!a && a.owner === o.owner; })();
let canAttackWith = o => isCreature(o) && !o.tapped && !(G && G.players[o.owner] && G.players[o.owner].pipNoAtk === G.turn + ':' + (G.extraCombatOn || 0)) && !preconCantAttack(o) && !(Rx(o).attackCond && !condOk(Rx(o).attackCond, ctrl(o), o)) && !(typeof cmdCantAttack === 'function' && cmdCantAttack(o)) && !(Rx(o).attackNeedsLand && !opp(ctrl(o)).bf.some(l => hasType(l, Rx(o).attackNeedsLand))) && (!o.sick || has(o, 'haste') || (typeof leaAttackHaste === 'function' && leaAttackHaste(o))) && !(has(o, 'defender') && !(typeof sxDefAttack === 'function' && sxDefAttack(o)) && !(typeof leaWallAttack === 'function' && leaWallAttack(o))) && !has(o, 'cantattack') && !(o.detainedUntil > G.turn) && !lockedOut(o) && !(Rx(o).attackCond && !lostAbilities(o) && !condOk(Rx(o).attackCond, ctrl(o), o));

function logLineClass(l) {
    if (/^— |'s turn —|^Your turn —/.test(l)) return 'log-turn';
    if (/\b(?:attacks? with|deals? \d+.*damage|blocks?\b|combat damage|takes? \d+.*damage)\b|^Blocks:/i.test(l)) return 'log-combat';
    if (/\b(?:dies|is destroyed|destroyed by|exiled|sacrifices?|is out|loses the game|wins the game)\b/i.test(l)) return 'log-death';
    if (/\b(?:casts?|counters?)\b/i.test(l)) return 'log-cast';
    if (/\b(?:peace|alliance|hands off|gang up|breaks? their word|deal)\b/i.test(l)) return 'log-deal';
    if (/: "/.test(l)) return 'log-talk';
    if (/\b(?:gains? \d+ life|loses? \d+ life)\b/i.test(l)) return 'log-life';
    return '';
}
function logText(l) {
    if (typeof l === 'string') return l;
    if (typeof redactLogEntry === 'function') {
        const seat = typeof LIVE_ON !== 'undefined' && LIVE_ON && typeof LIVE !== 'undefined' ? LIVE.seat : 0;
        return redactLogEntry(l, seat);
    }
    return l && typeof l.public === 'string' ? l.public : String(l || '');
}
function log(msg) {
    G.log.push(msg);
    G.logN = (G.logN || 0) + 1; // a running count: G.log is trimmed, so a snapshot's lines can be told apart from lines already seen (16m-auth-client.js)
    showActBanner(logText(msg));
    if (G.log.length > 80) G.log.shift();
    if (!logDue && $('log')) { logDue = true; requestAnimationFrame(drawLog); }
}
// The log on the page is drawn once per frame, however many lines were written: scrolling to its end makes the browser lay out the whole table, and a busy turn writes dozens of lines at once
let logDue = false;
function drawLog() {
    logDue = false;
    const el = $('log');
    if (!el || !G) return;
    el.innerHTML = G.log.slice(-40).map(l => {
        const txt = logText(l);
        const cls = logLineClass(txt);
        return `<div${cls ? ` class="${cls}"` : ''}>${esc(txt).replace(/rule (\d{3}\.\d+[a-z]?)/g, (m, n) => `<a href="#" onclick="openRule('${n}'); return false;">rule ${n}</a>`)}</div>`;
    }).join('');
    el.scrollTop = el.scrollHeight;
}
const pause = ms => sleep(AUTOPLAY ? 0 : ms);
// A bot takes a moment before it acts, longer for a bigger decision (2026-11-11, owner: bots should feel human). No random numbers: the length comes
// from the turn and the card, so seeded games replay. Nothing waits in autoplay or the lab.
function botThink(P, o) {
    if (AUTOPLAY || (typeof window !== 'undefined' && window.__LAB) || !G || (G.hotseat && !G.hotseat.theater)) return Promise.resolve();
    const cmc = o && o.card ? (o.card.cmc || 0) : 3, h = ((G.turn * 37 + P.i * 101 + (o ? o.uid * 13 : 7)) >>> 0) % 350;
    return sleep(420 + Math.min(900, cmc * 110) + h);
}

// ---- Setup ----
function makePlayer(i, name, deck, isAI) {
    const P = { i, name, isAI, life: FORMATS[deck.format].life, startLife: FORMATS[deck.format].life, library: [], hand: [], bf: [], gy: [], exile: [], command: [],
        landsPlayed: 0, tax: 0, cmdCastN: {}, cmdDmg: 0, cmdBy: {}, cmdByC: {}, out: false, deckName: deck.name, source: deck.source || '', drewEmpty: false, mulligans: 0,
        aiLevel: /^random/.test(deck.aiLevel || '') ? 'easy' : /^r:/.test(deck.aiLevel || '') ? 'normal' : deck.aiLevel || 'normal', aiRand: /^random/.test(deck.aiLevel || '') ? { cast: 1, atk: 1, blk: 1, def: 1 } : /^r:/.test(deck.aiLevel || '') ? Object.fromEntries(deck.aiLevel.slice(2).split('+').map(k => [k, 1])) : null, aiStyle: deck.aiStyle || null, theme: deck.theme ? deck.theme.key : null, poison: 0, energy: 0, exp: 0 };
    { let bfArr = watchBf(P.bf); Object.defineProperty(P, 'bf', { enumerable: true, configurable: true, get() { return bfArr; }, set(v) { bfArr = watchBf(v); } }); } // see allPerms
    { let lifeNow = P.life; Object.defineProperty(P, 'life', { enumerable: true, configurable: true, get() { return lifeNow; }, set(v) { if (v > lifeNow && typeof k4PlagueOn === 'function' && k4PlagueOn(P)) v = lifeNow - (v - lifeNow); if (v > lifeNow && typeof noLifeGainActive === 'function' && noLifeGainActive()) return; if (v < lifeNow && typeof G !== 'undefined' && G && G.whoNoLife === G.turn) return; if (v < lifeNow && typeof G !== 'undefined' && G && G.turn !== undefined) { P.dsLost = P.dsLost && P.dsLost.turn === G.turn ? P.dsLost : { turn: G.turn, n: 0 }; P.dsLost.n += lifeNow - v; } lifeNow = v; } }); } // dsLost: the life this player lost this turn (Rakdos, Lord of Riots; Theater of Horrors) // "Players can't gain life" (Rampaging Ferocidon)
    trackGraveyard(P);
    deck.entries.forEach(e => { for (let k = 0; k < e.n; k++) P.library.push(makeObj(e.card, i)); });
    shuffle(P.library);
    if (deck.commander) {
        const c = makeObj(deck.commander, i, { isCommander: true, cmdSlot: 0 });
        P.command.push(c);
        P.commanderUid = c.uid;
        // a second commander (Partner, Friends forever, Background, Doctor's companion...) starts in the command zone too, with its own tax and its own commander damage
        if (deck.commander2) { const c2 = makeObj(deck.commander2, i, { isCommander: true, cmdSlot: 1 }); P.command.push(c2); P.commanderUid2 = c2.uid; }
    }
    return P;
}

function deckToEntries(deck) {
    // an older deck with its partner left in the 99 now starts with both commanders (same 100 cards)
    if (typeof legacyPartnerId === 'function') { const lp = legacyPartnerId(deck); if (lp) { deck = { ...deck, cards: { ...deck.cards }, commander2: lp }; deck.cards[lp]--; if (!deck.cards[lp]) delete deck.cards[lp]; } }
    return {
        name: deck.name, format: deck.format, commander: deck.commander ? CARDS.get(deck.commander) : null, commander2: deck.commander2 ? CARDS.get(deck.commander2) : null,
        entries: Object.entries(deck.cards).map(([id, n]) => ({ card: CARDS.get(id), n })).filter(e => e.card)
    };
}

async function startMatch(again) {
    const deck = profile.decks[$('playDeck').value];
    if (!deck) { toast('Pick a deck first.'); return; }
    if (!chosenOpponent) { toast('Pick an opponent first.'); return; }
    const probs = deckProblems(deck);
    if (probs.length && !again && !startMatch.forced) {
        showModal(`<h2>This deck has things to fix</h2><p class="note">${probs.slice(0, 6).map(esc).join('<br>')}</p>
            <div class="row" style="justify-content:center; margin-top:12px;"><button class="btn primary" onclick="startMatch.forced = true; closeModal(); startMatch();">Play anyway</button><button class="btn" onclick="closeModal()">Go back</button></div>`);
        return;
    }
    startMatch.forced = false;
    showModal('<h2>Shuffling up...</h2><p class="loading">Building your opponent\'s deck from live card data...</p>');
    try {
        await cardsByIds([...Object.keys(deck.cards), deck.commander, deck.commander2].filter(Boolean));
        let oppDeck;
        // Commanders already at the table, so a rolled computer seat never repeats one (lowercase names)
        const tableCommanders = new Set();
        const addCmdr = d => { const c = d && d.commander && (typeof d.commander === 'string' ? CARDS.get(d.commander) : d.commander); if (c && c.name) tableCommanders.add(c.name.toLowerCase()); };
        addCmdr(deck);
        if (chosenOpponent.type === 'theme') {
            const theme = MODERN_THEMES.find(t => t.key === chosenOpponent.key);
            oppDeck = await buildThemeDeck(theme);
            oppDeck.source = 'Scryfall theme deck';
        } else if (chosenOpponent.type === 'random') {
            // A Commander "Surprise me" rolls 60% saved decks and Ready precons, 40% EDHREC (04c-random-decks.js); a theme picked by hand skips the roll
            oppDeck = chosenOpponent.fmt === 'commander' ? (randomThemeChoice ? await buildRandomCommanderDeck(null, undefined, randomThemeChoice) : await buildAiCommanderDeck({ avoid: tableCommanders })) : await buildRandomModernDeck();
        } else if (chosenOpponent.type === 'precon') {
            const pc = (await loadPreconList()).find(x => x.file === chosenOpponent.key);
            oppDeck = await preconForAI(await loadPreconDeck(pc));
            oppDeck.source = pc.type;
        } else if (chosenOpponent.type === 'list') {
            oppDeck = chosenOpponent.gen;
        } else if (chosenOpponent.type === 'saved') {
            oppDeck = await savedToOppDeck(chosenOpponent.who, chosenOpponent.idx);
        } else if (chosenOpponent.type === 'verified') {
            const v = VERIFIED_DECKS.find(x => x.key === chosenOpponent.key);
            oppDeck = await listToOppDeck(v.text, 'commander');
            oppDeck.source = `fully working deck (checked ${v.checked})`;
            if (v.style && PLAYSTYLES[v.style]) oppDeck.aiStyle = v.style; // a deck can name the playstyle it was tuned with
        } else if (chosenOpponent.type === 'commander' && chosenOpponent.random) {
            oppDeck = await buildEdhrecRandomDeck(chosenOpponent.key);
        } else {
            oppDeck = await buildCommanderDeck(chosenOpponent.key);
            oppDeck.source = `EDHREC average deck${oppDeck.swapped ? `, ${oppDeck.swapped} cards swapped for lands` : ''}`;
        }
        // A pod (3 or 4 players, Commander only): the other seats roll 60% saved decks and Ready precons, 40% EDHREC (`buildAiCommanderDeck`)
        const more = [];
        // At most one quiet style (Control, Ramp, Spellslinger) at the table: two or more make a pod where nobody attacks (2026-11-24, from a pod record)
        const quietKeys = typeof QUIET_STYLES !== 'undefined' ? QUIET_STYLES : [];
        const loud = shuffled(PLAYSTYLE_KEYS.filter(k => k !== oppDeck.aiStyle && !quietKeys.includes(k)));
        const quiet = shuffled(PLAYSTYLE_KEYS.filter(k => k !== oppDeck.aiStyle && quietKeys.includes(k)));
        const seatStyles = (oppDeck.aiStyle && quietKeys.includes(oppDeck.aiStyle)) ? loud : shuffled([...loud.slice(0, 3), quiet[0]].filter(Boolean));
        addCmdr(oppDeck);
        for (let k = 2; k < (deck.format === 'commander' ? podSize : 2); k++) {
            const pick = (typeof podSeatPick !== 'undefined' && podSeatPick[k - 2]) || 'random';
            let d = null;
            try { d = await podPickDeck(pick, k - 2); }
            catch (e) { console.warn('Seat deck failed, using a random one', e); d = null; }
            if (!d) d = await buildAiCommanderDeck({ style: seatStyles[k - 2], avoid: tableCommanders });
            addCmdr(d);
            if (!PLAYSTYLES[d.aiStyle]) d.aiStyle = inferStyle(d.entries);
            more.push(d);
        }
        // Every opponent has a way of playing: the style of a built-for-it random deck, or the one a finished deck looks most like
        if (!PLAYSTYLES[oppDeck.aiStyle]) oppDeck.aiStyle = inferStyle(oppDeck.entries);
        closeModal();
        newGame(deckToEntries(deck), oppDeck, null, more);
    } catch (e) {
        console.error(e);
        showModal(`<h2>Couldn't start</h2><p class="warn">${esc(e.message)}</p><div class="row" style="justify-content:center; margin-top:12px;"><button class="btn" onclick="closeModal()">OK</button></div>`);
    }
}

// `more` is a list of extra opponent decks for a pod of 3 or 4 players (free-for-all; seats clockwise)
// Abilities granted by another card ("gains flashback / escape / cycling") are written on the card's cached rules,
// which outlive the turn and the game. The grants are resynced while their source is out, so clear them all here.
function clearGrantedRules() {
    for (const c of CARDS.values()) {
        const R = c._r; if (!R) continue;
        if (R.whoFlashGranted || R.tdFlashGranted) { delete R.flashback; delete R.whoFlashGranted; delete R.tdFlashGranted; }
        if (R.whoEscGranted) { delete R.escape; delete R.whoEscGranted; }
        if (R.escape && (R.escape.dsGranted || R.escape.hsGranted || R.escape.pipGranted)) delete R.escape;
        if (R.drCycleGranted) { delete R.cycling; delete R.drCycleGranted; }
    }
}

async function newGame(myDeck, oppDeck, friend, more = []) {
    clearGrantedRules();
    uidSeq = 1;
    actReset();
    G = { format: myDeck.format, players: [], active: 0, turn: 1, phase: 'setup', log: [], attackers: [], blocks: {}, mode: null, over: false, busy: true,
        stack: [], stackRunning: false, priority: null, campaign: oppDeck.campaign || null, view: 0, hotseat: friend || null, draftRound: oppDeck.draftRound, noAnte: !!oppDeck.noAnte };
    // Live pods (2026-12-10): 2 to 4 people, each on their own device, and computer seats to fill the table (friend.decks = the people's decks in seat order, friend.bots = the computer seats' decks)
    G.players = friend && friend.decks ? [...friend.decks.map((d, i) => makePlayer(i, friend.accounts[i], d, false)), ...(friend.bots || []).map((d, k) => makePlayer(friend.decks.length + k, d.seatName || (d.commander ? d.commander.name : d.name), d, true))]
        : friend ? [makePlayer(0, friend.accounts[0], myDeck, false), makePlayer(1, friend.accounts[1], oppDeck, false)]
        : [makePlayer(0, 'You', myDeck, AUTOPLAY), makePlayer(1, oppDeck.commander ? oppDeck.commander.name : oppDeck.name, oppDeck, true),
            ...more.map((d, k) => makePlayer(2 + k, d.commander ? d.commander.name : d.name, d, true))];
    if (!window.__DECKLAB_SILENT) {
        $('game').classList.remove('hidden');
        document.body.style.overflow = 'hidden';
    }
    log(`${FORMATS[G.format].name} game: ${myDeck.name} vs ${oppDeck.name}${oppDeck.source ? ` (${oppDeck.source})` : ''}.`);
    if (typeof anteStart === 'function') anteStart(); // playing for ante: one random card from each deck goes into the ante zone before anyone draws (rule 407.2)
    G.players.forEach(P => drawCards(P, 7, true));
    renderGame();
    await handTo(G.players[0]); await mulligan(G.players[0]);
    for (const X of G.players.slice(1)) { await handTo(X); await mulligan(X); }
    for (const X of G.players) await leylineStart(X);
    G.active = rand(G.players.length);
    log(`${G.players[G.active].name} ${you(G.players[G.active]) ? 'go' : 'goes'} first (coin flip).`);
    if (typeof sxOpeningHand === 'function') await sxOpeningHand(); // Gemstone Caverns (15v-sixdecks.js)
    G.firstTurn = true;
    await banterStart();
    beginTurn();
}

// London mulligan: draw seven, then put one card on the bottom for each mulligan.
// In a pod (3 or 4 players) the first mulligan is free: draw a new seven and keep all of them (103.5c, multiplayer mulligan)
const mullBottom = P => G.players.length > 2 ? Math.max(0, P.mulligans - 1) : P.mulligans;
async function mulligan(P) {
    if (P.isAI) {
        if (typeof seqOn === 'function' && seqOn(P)) { await aiMulligan(P); return; } // sequencing (07k): judges the hand, not just the land count
        let lands = P.hand.filter(o => Rx(o).kind === 'land').length;
        if ((lands < 2 || lands > 5) && P.mulligans === 0) {
            P.mulligans = 1;
            P.library.push(...P.hand.splice(0));
            shuffle(P.library);
            drawCards(P, 7, true);
            if (G.players.length > 2) { log(`${P.name} takes the free mulligan (keeps seven).`); say(P, 'mulligan', 'nervous', {}, null); return; }
            const nonland = P.hand.filter(o => Rx(o).kind !== 'land').sort((a, b) => b.card.cmc - a.card.cmc);
            const bottom = nonland[0] || P.hand[0];
            pull(P.hand, bottom);
            P.library.unshift(bottom);
            log(`${P.name} mulligans to 6.`);
        }
        return;
    }
    while (true) {
        const choice = await new Promise(resolve => {
            const mLands = P.hand.filter(o => Rx(o).kind === 'land').length;
            const mEarly = P.hand.filter(o => Rx(o).kind !== 'land' && (o.card.cmc || 0) <= 3).length;
            const coachCls = mLands === 0 || mLands >= 6 ? 'warn' : (mLands >= 2 && mLands <= 4 && mEarly >= 1) ? 'ok' : 'mid';
            const coachTxt = mLands === 0 ? '⚠ 0 lands — strongly consider a mulligan'
                : mLands === 1 ? `⚠ 1 land · ${mEarly} early play${mEarly === 1 ? '' : 's'} — risky keep`
                : mLands >= 6 ? `⚠ ${mLands} lands — land-heavy hand`
                : mEarly >= 1 ? `✓ ${mLands} lands · ${mEarly} early play${mEarly === 1 ? '' : 's'} (MV ≤ 3) ready`
                : `${mLands} lands · slow start (no MV ≤ 3 plays)`;
            showModal(`<h2>Your opening hand</h2>
                <div class="mull-coach ${coachCls}">${coachTxt}</div>
                <p class="note">${P.mulligans ? (mullBottom(P) ? `Mulligan ${P.mulligans}: you'll put ${mullBottom(P)} card${mullBottom(P) === 1 ? '' : 's'} on the bottom if you keep.` : `Free mulligan: keep all seven of this new hand, or mulligan again.`) : G.players.length > 2 ? 'Keep these seven, or take a free mulligan (a new seven, nothing on the bottom).' : 'Keep these seven, or shuffle and draw a new seven (and put one on the bottom).'}</p>
                <div class="hand mull-hand">${P.hand.map(o => `<span class="hc">${o.card.img || o.card.imgS ? `<img src="${o.card.img || o.card.imgS}" alt="${esc(o.card.name)}">` : `<span class="noimg">${esc(o.card.name)}</span>`}</span>`).join('')}</div>
                <div class="mull-actions"><button class="btn primary" id="keepBtn">✔ Keep ${P.hand.length - mullBottom(P)}</button><button class="btn" id="mullBtn" ${P.mulligans >= 4 ? 'disabled' : ''}>↻ Mulligan</button></div>`);
            $('keepBtn').onclick = () => resolve('keep');
            $('mullBtn').onclick = () => resolve('mull');
        });
        if (choice === 'keep') break;
        P.mulligans++;
        P.library.push(...P.hand.splice(0));
        shuffle(P.library);
        drawCards(P, 7, true);
    }
    if (mullBottom(P)) {
        const picked = new Set();
        await new Promise(resolve => {
            const draw = () => {
                showModal(`<h2>Put ${mullBottom(P)} on the bottom</h2><p class="note">Tap cards to choose (${picked.size}/${mullBottom(P)}).</p>
                    <div class="hand mull-hand">${P.hand.map(o => `<button class="hc${picked.has(o.uid) ? ' chosen' : ''}" data-uid="${o.uid}">${o.card.img || o.card.imgS ? `<img src="${o.card.img || o.card.imgS}" alt="${esc(o.card.name)}">` : `<span class="noimg">${esc(o.card.name)}</span>`}</button>`).join('')}</div>
                    <div class="mull-actions"><button class="btn primary" id="bottomBtn" ${picked.size === mullBottom(P) ? '' : 'disabled'}>Done</button></div>`);
                document.querySelectorAll('#modalHost .hc').forEach(b => b.onclick = () => {
                    const u = Number(b.dataset.uid);
                    if (picked.has(u)) picked.delete(u); else if (picked.size < mullBottom(P)) picked.add(u);
                    draw();
                });
                $('bottomBtn').onclick = resolve;
            };
            draw();
        });
        P.hand.filter(o => picked.has(o.uid)).forEach(o => { pull(P.hand, o); P.library.unshift(o); });
        log(`You mulligan to ${P.hand.length}.`);
    }
    closeModal();
}

// ---- Zones ----
// How many extra counters a replacement effect adds when `n` counters of `kind` would be put on a permanent. Each effect looks at its own kinds:
// Hardened Scales, Branching Evolution and Mauhúr only see +1/+1 counters; Doubling Season and Winding Constrictor (kinds: 'all') see every kind;
// Doc Samson adds one more of whatever kind it is (counterBonusAll), but not on planeswalkers.
function counterExtra(o, n, kind) {
    kind = kind || '+1/+1';
    const plus1 = kind === '+1/+1', X = G.players[o.owner], walker = /Planeswalker/.test(o.card.type);
    let bonus = X.bf.filter(a => { const r = Rx(a); return (plus1 || r.counterBonusAll) && !(r.counterBonusAll && walker) && !(r.counterBonusAll && lostAbilities(a)) && (r.counterBonus || []).some(ty => hasType(o, ty)); }).length;
    X.bf.forEach(a => { const cm = Rx(a).counterMod; if (!cm || lostAbilities(a)) return; if (!plus1 && cm.kinds !== 'all') return; if (cm.other && a === o) return; if (cm.what === 'creature' && !isCreature(o)) return; if (cm.what === 'artifact or creature' && !isCreature(o) && !/Artifact/.test(o.card.type)) return; const t = (n + bonus) * cm.times + cm.plus; bonus = t - n; });
    if (plus1 && Rx(o).counterPlusOne && !lostAbilities(o)) bonus += 1; // Mowu, Loyal Companion
    if (typeof tkCounterMult === 'function') { const m = tkCounterMult(o, kind, n + bonus); bonus = m - n; }
    return bonus;
}
// Named counters (charge, flying, ...) put on a permanent go through the same replacement effects, by kind
function addNamedCounter(o, kind, n) {
    if (!o || !(n > 0)) return 0;
    o.ctr = o.ctr || {};
    const m = n + counterExtra(o, n, kind);
    o.ctr[kind] = (o.ctr[kind] || 0) + m; return m;
}
// +1/+1 counters a permanent enters with go through the same replacement effects (Hardened Scales, Doubling Season...)
function addEtbCounters(o, n) { if (!(n > 0)) return; o.counters += n + counterExtra(o, n); }
// "Enters with N counters" for a permanent that was put onto the battlefield without being cast (reanimated, fetched, flickered, a token copy): resetObj marks the card
// (etbDue), the cast path clears the mark and counts for itself, and anything else is counted as it enters (fire) or at the next state check (sba). X, mana spent and kicker are 0 here.
function etbLate(o) {
    if (!o || !o.etbDue || !onBf(o.uid)) return;
    o.etbDue = false;
    const r = Rx(o), P = G.players[o.owner];
    if (typeof r.etbCounters === 'number') addEtbCounters(o, r.etbCounters);
    if (r.etbCountersPer) addEtbCounters(o, countFn(r.etbCountersPer)(o));
    if (r.etbCountersIf && condOk(r.etbCountersIf.cond, P, o)) addEtbCounters(o, r.etbCountersIf.n);
    if (r.bloodthirst && foes(P).some(F => F.lostTurn === G.turn)) addEtbCounters(o, r.bloodthirst);
}
function putCounters(o, n, by) {
    if (!o || n <= 0 || !onBf(o.uid)) return 0;
    const X = G.players[o.owner];
    const bonus = counterExtra(o, n);
    o.counters += n + bonus; o.counterTurn = G.turn;
    X.counterTurn = G.turn;
    fire('counters', { P: by || X, o, n: n + bonus });
    return n + bonus;
}
// Doubling Season, Anointed Procession: tokens made are doubled for each
function tokenMult(P) { return 2 ** P.bf.filter(a => Rx(a).tokenDouble && !lostAbilities(a)).length; }
// A token was created: "whenever you create a token" and Peregrin Took's extra Food
function tokenMade(P, quiet) {
    P.tokenTurn = G.turn;
    fire('tokenMade', { P });
    if (G.makingFood) return;
    const n = P.bf.filter(a => Rx(a).extraFood).length;
    if (!n) return;
    G.makingFood = true;
    for (let k = 0; k < n; k++) makeArtifactToken(P, 'food');
    G.makingFood = false;
    if (!quiet) log(`${P.name} ${you(P) ? 'create' : 'creates'} ${n === 1 ? 'an extra Food token' : `${n} extra Food tokens`} (Peregrin Took).`);
}
// A token copy of a card (offspring, Relm's Sketching, Alania's copy of a creature spell)
function tokenCopyOf(P, card, opts = {}) {
    const c = { ...card, id: `token-${uidSeq}`, name: card.name, fullName: `${card.name} (token)` };
    if (opts.p !== undefined) { c.power = String(opts.p); c.toughness = String(opts.q); c.noCda = true; } // a copy with a set power/toughness doesn't keep the */* formula (707.9d)
    const tok = makeObj(c, P.i, { token: true });
    tok.etbDue = true;
    if (opts.tapped) tok.tapped = true;
    P.bf.push(tok);
    G.lastMade = tok;
    log(`${P.name} ${you(P) ? 'create' : 'creates'} a ${opts.tapped ? 'tapped ' : ''}token copy of ${card.name}${opts.p !== undefined ? ` (${opts.p}/${opts.q})` : ''}.`);
    fire('enters', { o: tok });
    if (Rx(tok).etb.length) (G.trigQ = G.trigQ || []).push({ P, o: tok, effects: Rx(tok).etb });
    tokenMade(P);
    return tok;
}
function drawCards(P, n, quiet) {
    if (P.out) return; // a player who has left the game doesn't draw (pod record 2026-11-17: Flumph made eliminated players "draw")
    let drawnNow = null;
    if (G && G.phase !== 'setup' && n > 0 && P.bf.some(a => Rx(a).drawTwo && !lostAbilities(a))) { n *= 2; log('(Mr. Spock: draw two cards instead.)'); }
    const sf = G && G.phase !== 'setup' && allPerms().some(x => Rx(x).sharedFate && !lostAbilities(x));
    if (sf) {
        const O = opp(P);
        for (let k = 0; k < n; k++) { const c = O.library.pop(); if (!c) break; c.realOwner = O.i; c.owner = P.i; c.playUntil = 1e9; P.exile.push(c); }
        log(`${P.name} ${you(P) ? 'exile' : 'exiles'} ${n === 1 ? 'the top card' : `the top ${n} cards`} of ${O.name === 'You' ? 'your' : `${O.name}'s`} library face down instead of drawing (Shared Fate).`);
        return;
    }
    // Asmodeus: "If you would draw a card, exile the top card of your library face down instead"
    const asmo = P.bf.find(a => Rx(a).drawExile && !lostAbilities(a));
    if (asmo && G.phase !== 'setup') {
        for (let k = 0; k < n; k++) { const o = P.library.pop(); if (!o) { P.drewEmpty = true; break; } o.exiledBy2 = asmo.uid; P.exile.push(o); }
        log(`${P.name} ${you(P) ? 'exile' : 'exiles'} ${n === 1 ? 'the top card' : `the top ${n} cards`} face down instead of drawing (${asmo.card.name}).`);
        return;
    }
    // "If you would draw a card except the first one you draw in each of your draw steps, draw two instead"
    if (G && G.phase !== 'setup' && !G.inDrawStep) { const dd = P.bf.filter(a => Rx(a).doubleDraw && !lostAbilities(a)).length; if (dd) { const before = n; n = n * 2 ** dd; log(`${P.name} ${you(P) ? 'draw' : 'draws'} ${n} instead of ${before} (${P.bf.find(a => Rx(a).doubleDraw).card.name}).`); } }
    let dredged = 0;
    for (let k = 0; k < n; k++) {
        if (typeof ecDredgeAI === 'function' && P.isAI && G && G.phase !== 'setup') { const dc = ecDredgeAI(P); if (dc) { ecDoDredge(P, dc); dredged++; continue; } } // Dredge: the computer may mill instead of drawing
        const o = P.library.pop();
        if (!o && P.bf.some(a => Rx(a).labMan && !lostAbilities(a)) && G.phase !== 'setup') { log(`${P.name} would draw from an empty library and ${you(P) ? 'win' : 'wins'} instead (Laboratory Maniac).`); endGame(P.i, `${you(P) ? 'You' : P.name} drew from an empty library with a "win instead" card out.`); return; }
        if (!o) { P.drewEmpty = true; log(`${P.name} can't draw - the library is empty!`); break; }
        P.hand.push(o); (drawnNow = drawnNow || []).push(o);
    }
    n -= dredged;
    if (!quiet && n > 0) log(`${P.name} ${you(P) ? 'draw' : 'draws'} ${n === 1 ? 'a card' : `${n} cards`}.`);
    if (G.phase !== 'setup') for (let k = 0; k < n; k++) fire('draw', { P, o: drawnNow && drawnNow[k] });
}
function removeFromZones(o) {
    for (const P of G.players) for (const z of ['bf', 'hand', 'command', 'gy', 'exile', 'library']) {
        const i = P[z].indexOf(o);
        if (i >= 0) { P[z].splice(i, 1); if (z === 'gy') gyLeft(P, o); return; }
    }
}
function resetObj(o) { Object.assign(o, { usedOnce: {}, actTurn: {}, actCount: {}, cmdSeenZone: null, enchOnly: false, tapped: false, sick: true, dmg: 0, counters: 0, ctr: {}, tp: 0, tq: 0, tkw: [], attachedTo: null, dt: false, kicked: false, sagaDone: false, bestowed: false, blitzed: false, warpExile: 0, saddledTurn: 0, saddlers: null, prepared: false, level: 1, wasCast: false, impending: false, manifest: false, etbDue: true }); }
// A commander that would go to the graveyard or exile goes back to the command zone.
function leaveBattlefield(o, zone) {
    const wasOn = !!(G && onBf(o.uid));
    // Rule 400.7: a permanent that leaves and comes back (a blink) is a new object, so what was aimed at it no longer is
    if (wasOn) for (const it of G.stack) for (const t of [it.target, ...Object.values((it.multi && it.multi.tg) || {}).flat()]) if (t && t.o === o) t.stale = true;
    if (zone !== 'exile') o.paragonExile = false; // Serra Paragon's clause only matters when it dies
    if (wasOn && zone === 'gy' && !o.token && /\bEnchantment\b/.test(o.card.type)) fire('enchantToGy', { o }); // Starfield Mystic
    if (wasOn && zone === 'gy') G.permsToGy = { turn: G.turn, n: (G.permsToGy && G.permsToGy.turn === G.turn ? G.permsToGy.n : 0) + 1 }; // Gravestorm
    if (wasOn && zone === 'gy' && !o.token && /\bArtifact\b/.test(o.card.type) && (G.players[o.realOwner ?? o.owner].emblems || []).includes('artifactReturn')) o.returnAtEnd = true;
    // Unearth (702.84): exiled instead if it would leave the battlefield
    if (wasOn && o.unearthed) { zone = 'exile'; delete o.unearthed; delete o.exileAtEnd; log(`${o.card.name} is exiled (unearth).`); }
    if (o.fdCard) { o.card = o.fdCard; delete o.fdCard; if (wasOn) log(`${o.card.name} was face down (revealed).`); }
    if (wasOn && o.copyOf) { o.card = o.copyOf; delete o.copyOf; delete o.copyTurn; }
    if (wasOn) {
        // Rule 400.7 / 704.5n: Equipment and Auras detach when the permanent they're attached to leaves the battlefield (fixes blink/flicker keeping shields/equipment)
        allPerms().filter(a => a.attachedTo === o.uid).forEach(a => { a.attachedTo = null; });
        // Things that last "for as long as you control ~"
        G.players.forEach(X => X.exile.filter(x => x.playWhile === o.uid).forEach(x => { x.playUntil = -1; delete x.playWhile; }));
        allPerms().filter(x => x.stolenBy === o.uid).forEach(x => {
            const from = G.players[x.owner], back = G.players[x.realOwner ?? x.owner];
            pull(from.bf, x); x.owner = back.i; delete x.realOwner; delete x.stolenBy; back.bf.push(x);
            log(`${x.card.name} goes back to ${you(back) ? 'you' : back.name}.`);
        });
    }
    if (wasOn) { o.lastPow = isCreature(o) ? pow(o) : 0; }
    if (wasOn) allPerms().filter(x => x.permAnimated && x.permAnimated.whileSrc === o.uid).forEach(x => { delete x.permAnimated; log(`${x.card.name} is no longer a creature.`); }); // Awakener Druid
    if (wasOn) { o.lastCounters = Math.max(0, o.counters); if ((Rx(o).trig || []).some(t => t.ev === 'leaves') || (o.token && allPerms().some(a => (Rx(a).trig || []).some(t => t.ev === 'leaves' && (t.tokenMine || t.anyLeave)))) || allPerms().some(a => a !== o && (Rx(a).trig || []).some(t => t.ev === 'leaves' && (t.spec || t.anyLeave)))) fire('leaves', { o }); }
    if (wasOn && zone === 'gy' && /Artifact/.test(o.card.type)) fire('artifactToGy', { o }); // Disciple of the Vault
    // Cards it exiled "until it leaves the battlefield" come back (610.3)
    if (wasOn) G.players.forEach(X => X.exile.filter(x => x.exiledBy === o.uid).forEach(x => {
        pull(X.exile, x); delete x.exiledBy; resetObj(x); X.bf.push(x);
        log(`${x.card.name} returns to the battlefield.`); fire('enters', { o: x });
        if (Rx(x).etb.length) (G.trigQ = G.trigQ || []).push({ P: X, o: x, effects: Rx(x).etb });
    }));
    removeFromZones(o);
    if (o.front) o.card = o.front; // a transformed card is its front face in every other zone (711.8)
    // "When ~ is put into a graveyard from the battlefield" fires once it's there (below)
    if (wasOn && zone === 'gy' && !o.token && (Rx(o).trig || []).some(t => t.ev === 'toGy')) (G.toGyQ = G.toGyQ || []).push(o);
    if (o.realOwner !== undefined) { o.owner = o.realOwner; delete o.realOwner; delete o.stolenTurn; }
    resetObj(o);
    const P = G.players[o.owner];
    if (o.token) return;
    // 903.9: a commander that would go to the library returns to the command zone; one that goes to the graveyard or exile waits there until its owner chooses (commanderChoices)
    if (o.isCommander && zone === 'library' && P.isAI) { P.command.push(o); log(`${o.card.name} returns to the command zone.`); return; }
    P[zone].push(o);
    if (wasOn && zone === 'gy') o.toGyTurn = G.turn;
    if (G && G.toGyQ && G.toGyQ.includes(o)) { G.toGyQ = G.toGyQ.filter(x => x !== o); fire('toGy', { o }); }
}
// 903.9a (owner's report, 2026-10-14): when a commander is put into the graveyard or exile, its owner may put it into the command zone
// the next time state-based actions are checked, or leave it there (to reanimate it, say). A commander that is exiled from the graveyard
// asks again, because it has just arrived in a new zone. Called from settle(); the computer always takes it back.
async function commanderChoices() {
    if (!G || G.over) return;
    for (const P of G.players) {
        for (const z of ['gy', 'exile', 'hand', 'library']) {
            if (P.isAI && (z === 'hand' || z === 'library')) continue; // the computer returns a tucked commander at once and leaves a bounced one in hand
            for (const o of P[z].filter(x => x.isCommander && x.cmdSeenZone !== z)) {
                o.cmdSeenZone = z;
                const zn = { gy: 'graveyard', exile: 'exile', hand: 'hand', library: 'library' }[z];
                const yes = P.isAI ? true : await askYes(P, `${o.card.name} was put into ${z === 'gy' ? (you(P) ? 'your' : `${P.name}'s`) + ' graveyard' : z === 'exile' ? 'exile' : (you(P) ? 'your' : `${P.name}'s`) + ' ' + zn}. Put it into the command zone? (Cancel = leave it there)`, { card: o.card, yes: 'Command zone', no: `Leave it in ${z === 'exile' ? 'exile' : 'the ' + zn}` });
                if (yes && P[z].includes(o)) { G.players.forEach(X => ['bf', 'hand', 'gy', 'exile', 'library', 'command'].forEach(zz => { while (X[zz].includes(o)) pull(X[zz], o); })); P.command.push(o); log(`${o.card.name} returns to the command zone (rule 903.9a).`); }
                else if (P[z].includes(o)) log(`${P.name} ${you(P) ? 'leave' : 'leaves'} ${o.card.name} in ${z === 'exile' ? 'exile' : 'the ' + zn}.`);
            }
        }
    }
}
function umbraSave(o) {
    const a = attachmentsOf(o.uid).find(x => Rx(x).umbra && !lostAbilities(x));
    if (!a) return false;
    o.dmg = 0; o.dt = false;
    log(`${a.card.name}'s umbra armor saves ${o.card.name}: ${a.card.name} is destroyed instead.`);
    dieOrLeave(a, 'gy');
    return true;
}
function destroy(o, why) {
    if (has(o, 'indestructible')) { log(`${o.card.name} is indestructible.`); return; }
    if (o.ctr && o.ctr.shield > 0) { o.ctr.shield--; log(`${o.card.name} loses a shield counter instead of being destroyed.`); return; }
    if (typeof tkMccoySave === 'function' && tkMccoySave(o)) return;
    if (o.regen) { o.regen--; o.tapped = true; o.dmg = 0; G.attackers = G.attackers.filter(u => u !== o.uid); log(`${o.card.name} regenerates (rule 701.19).`); return; }
    if (umbraSave(o)) return;
    // `why` is a phrase ("is destroyed (Stone Giant)") or, from many cards, just the source's name: then say "is destroyed by <name>" (the log used to read "X In Garruk's Wake.")
    const wh = !why ? 'is destroyed' : (typeof why === 'string' && /^(is|are|was|dies|gets|goes)\b/.test(why) ? why : `is destroyed by ${why && why.card ? why.card.name : why}`);
    log(`${o.card.name} ${wh}.`);
    dieOrLeave(o, 'gy');
}

const isPlaneswalker = o => !!o && !!o.card && Rx(o).kind === 'planeswalker' && !isCreature(o);
const isBattle = o => !!o && !!o.card && Rx(o).kind === 'battle';
function damage(target, n, src) {
    if (n <= 0) return;
    if (src && src.uid !== undefined && G.inCombatDamage) src.slDealt = true; // Ruric Thar: hexproof until it has dealt combat damage (15w-sixlists.js)
    if (target.life !== undefined && src && src.owner !== undefined && src.owner !== target.i && G.players[target.i] && G.players[target.i].bf.some(x => Rx(x).slAbsVirtue && !lostAbilities(x))) { log(`${n} damage to ${target.name} is prevented (protection from each opponent).`); return; } // Absolute Virtue
    if (target.slPreventTurn === G.turn && G.noPrevent !== G.turn) { log(`${n} damage to ${target.card ? target.card.name : target.name} is prevented.`); return; } // Mutational Advantage, Ultimate Magic: Holy (15w-sixlists.js)
    if (target.life !== undefined && target.protAll && G.turn < target.protAll) { log(`${target.name === 'You' ? 'You have' : `${target.name} has`} protection from everything: the damage is prevented.`); return; } // Teferi's Reproach
    if (target.life !== undefined && src && src.card && typeof emissaryProtects === 'function' && emissaryProtects(target.i, src)) { log(`${target.name === 'You' ? 'You have' : `${target.name} has`} protection from ${src.card.name}'s card type: the damage is prevented.`); return; } // Serra's Emissary
    if (target.life !== undefined && target.inkshield === G.turn && G.inCombatDamage && G.noPrevent !== G.turn) { (G.trigQ = G.trigQ || []).push({ P: target, o: src && src.uid !== undefined ? src : { card: { name: 'Inkshield' }, uid: -1 }, effects: [{ t: 'token', n, p: 2, q: 1, name: 'white and black Inkling', kw: ['flying'] }] }); log(`${n} combat damage to ${target.name === 'You' ? 'you' : target.name} is prevented (Inkshield): ${n} Inkling${n === 1 ? '' : 's'} follow.`); return; }
    // Heroic Sacrifice: all damage to you and your creatures is dealt to the chosen creature instead
    { const owner = target.life !== undefined ? target : (target.card && target.uid !== undefined ? G.players[target.owner] : null);
      if (owner && owner.hsRedirect && owner.hsRedirect.turn === G.turn && target.uid !== owner.hsRedirect.uid && (target.life !== undefined || isCreature(target))) { const ch = onBf(owner.hsRedirect.uid); if (ch) { log(`${n} damage is dealt to ${ch.card.name} instead (Heroic Sacrifice).`); damage(ch, n, src); return; } } }
    if (target.card && isCreature(target) && attachmentsOf(target.uid).some(a => Rx(a).pantherHabit && !lostAbilities(a)) && G.noPrevent !== G.turn) { log(`${n} damage to ${target.card.name} is prevented and becomes ${n} +1/+1 counter${n === 1 ? '' : 's'} (Panther Habit).`); putCounters(target, n, G.players[target.owner]); return; }
    // Eerie Interference / Surge of Salvation (Odric deck), shield counters
    { const own = target.life !== undefined ? target : (target.card && target.uid !== undefined ? G.players[target.owner] : null);
      if (own && src && src.card && G.noPrevent !== G.turn && (target.life !== undefined || isCreature(target))) {
          if (own.eerieTurn === G.turn && src.uid !== undefined && isCreature(src)) { log(`${n} damage from ${src.card.name} is prevented (Eerie Interference).`); return; }
          if (own.surgeTurn === G.turn && target.life === undefined && (src.card.colors || []).some(c => c === 'B' || c === 'R')) { log(`${n} damage from ${src.card.name} is prevented (Surge of Salvation).`); return; }
      }
      if (target.card && target.uid !== undefined && target.ctr && target.ctr.shield > 0 && G.noPrevent !== G.turn) { target.ctr.shield--; log(`${target.card.name} loses a shield counter instead of being dealt ${n} damage.`); return; } }
    n = preconDamage(target, n, src); if (n <= 0) return;
    // The Mindskinner: damage a source you control would deal to an opponent is prevented; each opponent mills that many cards
    if (target.life !== undefined && src && src.card && src.uid !== undefined && G.players[src.owner] && src.owner !== target.i && G.players[src.owner].bf.some(a => Rx(a).mindskin && !lostAbilities(a))) { log(`${n} damage from ${src.card.name} is prevented (The Mindskinner).`); foes(G.players[src.owner]).forEach(F => doMill(F, n)); return; } // replacement and prevention effects of the precon rounds (15b-precon-effects.js)
    // ---- Magic 2010 (2026-10-08): Safe Passage, Harm's Way, Guardian Seraph, Magebane Armor, Protean Hydra ----
    const tgtP = target.life !== undefined ? target : (target.card && target.uid !== undefined && G.players[target.owner]) || null;
    const oppSrc = !!(src && src.card && src.uid !== undefined && G.players[src.owner] && tgtP && src.owner !== tgtP.i);
    if (tgtP && tgtP.safeTurn === G.turn && G.noPrevent !== G.turn && (target.life !== undefined || isCreature(target))) { log(`Damage to ${target.card ? target.card.name : target.name} is prevented (Safe Passage).`); return; }
    if (tgtP && oppSrc && tgtP.harmsWay && tgtP.harmsWay.turn === G.turn && tgtP.harmsWay.n > 0 && G.noPrevent !== G.turn) {
        const hw = tgtP.harmsWay, k = Math.min(n, hw.n), to = hw.t.p || (hw.t.o && onBf(hw.t.o.uid));
        hw.n -= k; n -= k;
        log(`Harm's Way: ${k} damage from ${src.card.name} is dealt to ${to ? (to.card ? to.card.name : to.name) : 'nothing'} instead.`);
        if (to) damage(to, k, src);
        if (n <= 0) return;
    }
    if (target.life !== undefined && oppSrc && G.noPrevent !== G.turn) { const k = target.bf.filter(x => Rx(x).seraph && !lostAbilities(x)).length; if (k) { n -= k; log(`Guardian Seraph prevents ${Math.min(k, n + k)} damage.`); if (n <= 0) return; } }
    if (target.card && isCreature(target) && !G.inCombatDamage && G.noPrevent !== G.turn && allPerms().some(a2 => Rx(a2).tajic && a2 !== target && a2.owner === target.owner && !lostAbilities(a2))) { log(`Noncombat damage to ${target.card.name} is prevented (Tajic).`); return; }
    if (target.card && !G.inCombatDamage && has(target, 'nononcombat') && G.noPrevent !== G.turn) { log(`Noncombat damage to ${target.card.name} is prevented.`); return; }
    if (target.card && Rx(target).protean && !lostAbilities(target) && G.noPrevent !== G.turn) {
        const k = Math.min(n, Math.max(0, target.counters));
        target.counters -= k; if (k) target.proteanDue = (target.proteanDue || 0) + 2 * k;
        log(`${target.card.name} prevents ${n} damage${k ? ` and loses ${k} +1/+1 counter${k === 1 ? '' : 's'}` : ''}.`);
        return;
    }
    // ---- Mirrodin (2026-10-08): Awe Strike, Mourner's Shield, Pearl Shard, Sphere of Purity ----
    if (src && src.aweStrike && src.aweStrike.turn === G.turn) { const by = G.players[src.aweStrike.by]; delete src.aweStrike; by.life += n; log(`${src.card.name}'s damage is prevented; ${by.name} ${you(by) ? 'gain' : 'gains'} ${n} life (Awe Strike).`); fire('gainLife', { P: by, n }); return; }
    if (src && src.noDmgTurn === G.turn) { log(`Damage from ${src.card.name} is prevented.`); return; }
    if (target.prevent && target.prevent.turn === G.turn && target.prevent.n > 0) { const k = Math.min(n, target.prevent.n); target.prevent.n -= k; n -= k; log(`${k} damage to ${target.card ? target.card.name : target.name} is prevented.`); if (n <= 0) return; }
    if (target.life !== undefined && src && src.card && /Artifact/.test(src.card.type)) { const sp = target.bf.filter(x => Rx(x).sphere && !lostAbilities(x)).length; if (sp) { n -= sp; log(`Sphere of Purity prevents ${sp} damage.`); if (n <= 0) return; } }
    if (target.card && has(target, 'preventdmg') && G.noPrevent !== G.turn) { log(`Damage to ${target.card.name} is prevented.`); return; }
    if (target.card && G.inCombatDamage && has(target, 'preventcombat') && G.noPrevent !== G.turn) { log(`Combat damage to ${target.card.name} is prevented.`); return; }
    if (G.inCombatDamage && G.fogNonType && G.fogNonType.turn === G.turn && G.noPrevent !== G.turn && src && src.card && isCreature(src) && !hasType(src, G.fogNonType.type)) { log(`Combat damage from ${src.card.name} is prevented (it isn't a ${G.fogNonType.type}).`); return; } // Arachnogenesis
    // Fiery Emancipation, Torbran, Dictate of the Twin Gods: more damage from your sources
    if (src && src.card && src.uid !== undefined && G.players[src.owner]) {
        const S = G.players[src.owner], tOwner = target.life !== undefined ? target.i : target.owner, toOpp = tOwner !== S.i;
        S.bf.forEach(a => { const dp = Rx(a).dmgPlus; if (dp && toOpp && !lostAbilities(a) && (src.card.colors || []).includes(dp.color)) n += dp.n; });
        S.bf.forEach(a => { if (Rx(a).thorPlus && a !== src && toOpp && !lostAbilities(a)) n += 1; }); // Thor, Asgard's Avenger
        if (target.life !== undefined && toOpp && !G.inCombatDamage) S.bf.forEach(a => { const nc = Rx(a).dsNoncombatPlus; if (nc && !lostAbilities(a)) n += nc; }); // Torture Pit: noncombat damage to an opponent plus 2
        S.bf.forEach(a => { const dm = Rx(a).dmgMult; if (dm && (!dm.oppOnly || toOpp) && (!dm.creatureSrc || (src.card && isCreature(src))) && (!dm.redSpell || (src.card.colors || []).includes('R') && /\b(Instant|Sorcery)\b/.test(src.card.type) && !onBf(src.uid)) && !lostAbilities(a)) n *= dm.n; });
    }
    // Calamity Bearer: damage from a Giant source you control is doubled
    if (src && src.card && src.uid !== undefined && G.players[src.owner]) { const k = G.players[src.owner].bf.filter(a => Rx(a).doubleType && hasType(src, Rx(a).doubleType) && !lostAbilities(a)).length; if (k) { n *= 2 ** k; log(`${src.card.name}'s damage is doubled.`); } }
    // Ironscale Hydra: combat damage from a creature is prevented and becomes a +1/+1 counter
    if (target.card && G.inCombatDamage && Rx(target).combatShield && !lostAbilities(target) && src && src.card && isCreature(src) && G.noPrevent !== G.turn) { log(`${target.card.name} prevents the damage and gets a +1/+1 counter.`); putCounters(target, 1); return; }
    if (src && src.card && src.uid !== undefined && onBf(src.uid)) fire('dealsDamage', { src, n, o: target.card ? target : null, P: target.life !== undefined ? target : null });
    if (target.life !== undefined) fire('playerDamaged', { P: target, n, src });
    if (target.card && src && src.uid !== undefined) { target.dmgBy = target.dmgBy || {}; target.dmgBy[src.uid] = G.turn; }
    if (target.card && isCreature(target)) fire('dealtDamage', { o: target, n });
    if (target.life !== undefined) target.lostTurn = G.turn;
    if (target.life !== undefined && G.inCombatDamage && src && src.uid !== undefined) { if (!src.hitTurn || src.hitTurn.turn !== G.turn) src.hitTurn = { turn: G.turn, players: [] }; if (!src.hitTurn.players.includes(target.i)) src.hitTurn.players.push(target.i); }
    if (target.card && protFrom(target, src)) { log(`${target.card.name} has protection - the damage from ${src.card.name} is prevented.`); return; }
    const infect = src && src.card && has(src, 'infect'), wither = src && src.card && (has(src, 'wither') || (typeof ecAllWither === 'function' && ecAllWither())); // Everlasting Torment: all damage is dealt as though its source had wither
    if (target.life !== undefined) {
        // Infect: damage to a player is given as poison counters (702.90b)
        if (infect) target.poison += n; else target.life -= typeof arnLifeLoss === 'function' ? arnLifeLoss(target, n) : n;
        noteGrudge(target, src, n);
        if (src && src.isCommander && G.format === 'commander' && isCreature(src)) { target.cmdBy[src.owner] = (target.cmdBy[src.owner] || 0) + n; const ck = `${src.owner}:${src.cmdSlot || 0}`; target.cmdByC[ck] = (target.cmdByC[ck] || 0) + n; target.cmdDmg = Math.max(target.cmdDmg, target.cmdByC[ck]); } // 21 from one commander (each partner counts on its own)
    } else if (isPlaneswalker(target)) {
        target.ctr.loyalty = (target.ctr.loyalty || 0) - n; // damage to a planeswalker removes loyalty (120.3c)
        log(`${target.card.name} loses ${n} loyalty.`);
    } else if (isBattle(target)) {
        target.ctr.defense = (target.ctr.defense || 0) - n; // damage to a battle removes defense counters (120.3h)
        log(`${target.card.name} loses ${n} defense (${Math.max(0, target.ctr.defense)} left).`);
    } else {
        // Infect and wither: damage to a creature is -1/-1 counters (702.80a, 702.90b)
        if (infect || wither) { target.counters -= n; if (typeof ecMinusPut === 'function') ecMinusPut(target, n, src && src.owner !== undefined ? G.players[ctrl(src).i] : null); } else target.dmg += n;
        if (src && src.card && has(src, 'deathtouch')) target.dt = true;
        if (target.willTurn === G.turn && isCreature(target)) { addEtbCounters(target, n); log(`${target.card.name} gets ${n} +1/+1 counter${n === 1 ? '' : 's'} (Strength of Will).`); } // Strength of Will
    }
    if (src && src.card && isCreature(src) && has(src, 'lifelink') && !noLifeGainActive()) { n += lifeGainBonus(ctrl(src)); ctrl(src).life += n; fire('gainLife', { P: ctrl(src), n }); }
}

// State-based actions: lethal damage, 0 toughness, loose Auras, losing.
function sba() {
    if (!G || G.over) return;
    for (const P of G.players) for (const o of P.bf) if (o.etbDue) etbLate(o);
    lifeWatch();
    discardWatch();
    let changed = true, rounds = 0;
    // Palace Jailer: the exiled creature returns when an opponent becomes the monarch
    G.players.forEach(X => X.exile.filter(x => x.jailedBy !== undefined).forEach(x => { const j = G.players[x.jailedBy]; if (G.monarch != null && j && G.monarch !== j.i) { delete x.jailedBy; pull(X.exile, x); const home = G.players[x.realOwner ?? x.owner]; x.owner = home.i; delete x.realOwner; resetObj(x); home.bf.push(x); log(`${x.card.name} returns to the battlefield (${G.players[G.monarch].name} became the monarch).`); fire('enters', { o: x }); if (Rx(x).etb.length) (G.trigQ = G.trigQ || []).push({ P: home, o: x, effects: Rx(x).etb }); } }));
    while (changed && rounds++ < 100) { // a guard against a loop of deaths and returns
        changed = false;
        if (G.dontMove) { // Don't Move: until the caster's next turn, a creature that becomes tapped is destroyed
            const dm = G.dontMove;
            if (G.active === dm.by && G.turn !== dm.turn) G.dontMove = null;
            else allPerms().filter(c => isCreature(c) && c.tapped && !has(c, 'indestructible')).forEach(c => { log(`${c.card.name} is tapped and is destroyed (Don't Move).`); destroy(c); changed = true; });
        }
        for (const o of allPerms()) {
            { const sl = Rx(o).sacNoLand; if (sl && !lostAbilities(o) && !G.players[o.owner].bf.some(x => hasType(x, sl))) { log(`${o.card.name} is sacrificed (no ${sl}s).`); dieOrLeave(o, 'gy'); changed = true; continue; } }
            if (isCreature(o)) {
                const t = tou(o);
                if (t <= 0) { log(`${o.card.name} dies (0 toughness).`); dieOrLeave(o, 'gy'); changed = true; continue; }
                if ((o.dmg >= t || (o.dt && o.dmg > 0)) && !has(o, 'indestructible')) {
                    if (o.regen) { o.regen--; o.tapped = true; o.dmg = 0; o.dt = false; log(`${o.card.name} regenerates (rule 701.19).`); changed = true; continue; }
                    if (umbraSave(o)) { changed = true; continue; }
                    log(`${o.card.name} dies.`); dieOrLeave(o, 'gy'); changed = true; continue;
                }
            }
            if (Rx(o).kind === 'planeswalker' && !isCreature(o) && (o.ctr.loyalty || 0) <= 0 && o.pwReady) { log(`${o.card.name} has no loyalty left and goes to the graveyard (rule 704.5i).`); leaveBattlefield(o, 'gy'); changed = true; continue; }
            if (o.sagaDone && !G.stack.some(it => it.o === o) && !(G.trigQ || []).some(q => q.o === o)) { log(`${o.card.name} is sacrificed - its last chapter is done (rule 714.4).`); leaveBattlefield(o, 'gy'); changed = true; continue; }
            if (Rx(o).isAura && !onBf(o.attachedTo)) { log(`${o.card.name} goes to the graveyard.`); leaveBattlefield(o, 'gy'); changed = true; }
            // Bestow (702.103f): an unattached bestowed Aura becomes a creature again
            if (o.bestowed && !onBf(o.attachedTo)) { o.bestowed = false; o.attachedTo = null; log(`${o.card.name} is no longer attached and becomes a creature again (rule 702.103f).`); changed = true; continue; }
            // A battle with no defense counters is defeated (704.5v); a Siege is exiled and cast transformed (310.11)
            if (isBattle(o) && o.ctr.defense !== undefined && o.ctr.defense <= 0) {
                const X = G.players[o.owner];
                log(`${o.card.name} is defeated (rule 704.5v) and exiled.`);
                leaveBattlefield(o, 'exile');
                if (X.exile.includes(o) && o.front && o.front.back) (G.trigQ = G.trigQ || []).push({ P: X, o, effects: [{ t: 'castBattleBack' }] });
                changed = true; continue;
            }
            if (Rx(o).isEquipment && o.attachedTo && !onBf(o.attachedTo)) o.attachedTo = null;
        }
        // 704.5j the legend rule: two legendary permanents with the same name under one
        // player - one goes to the graveyard. The game keeps the newest (your commander first).
        for (const P of G.players) {
            const byName = new Map();
            P.bf.filter(o => Rx(o).legendary && !(isCreature(o) && P.bf.some(a => Rx(a).noLegendRule && !lostAbilities(a))) && !(hasType(o, 'Spider') && P.bf.some(a => Rx(a).sx_spiderLegend && !lostAbilities(a))) && !(hasType(o, 'Sliver') && P.bf.some(a => Rx(a).cmSliverLegend && !lostAbilities(a))) && !(o.token && P.bf.some(a => Rx(a).cmTokenLegend && !lostAbilities(a)))).forEach(o => { const k = o.card.name; if (!byName.has(k)) byName.set(k, []); byName.get(k).push(o); });
            for (const [name, list] of byName) {
                if (list.length < 2) continue;
                const keep = list.find(o => o.isCommander) || list[list.length - 1];
                list.filter(o => o !== keep).forEach(o => { log(`${name}: legend rule - ${P.name} ${you(P) ? 'keep' : 'keeps'} one, the other goes to the graveyard (rule 704.5j).`); dieOrLeave(o, 'gy'); });
                changed = true;
            }
        }
    }
    G.marchOn = allPerms().some(x => Rx(x).march && !lostAbilities(x));
    const lost = G.players.filter(P => !P.out && ((P.life <= 0 && !P.bf.some(x => Rx(x).noLifeLoss && !lostAbilities(x))) || P.drewEmpty || P.poison >= 10 || (G.format === 'commander' && P.cmdDmg >= 21)) && !P.bf.some(x => Rx(x).cantLose && !lostAbilities(x)));
    if (!lost.length && !G.over) { // a card made somebody lose (an unpaid Pact...): with one player left, or when it was you, the game is over
        const left = G.players.filter(P => !P.out);
        if (left.length < G.players.length && (left.length <= 1 || (G.players[0].out && !AUTOPLAY && !G.hotseat))) endGame(left.length ? left[0].i : null, G.lastOutReason || 'Everyone else has lost.');
    }
    if (lost.length) {
        const reasonOf = P => { const you = P.i === 0 && !G.hotseat; return P.life <= 0 ? `${you ? 'You are' : `${P.name} is`} at ${P.life} life.`
            : P.drewEmpty ? `${you ? 'You have' : `${P.name} has`} no cards left to draw.`
            : P.poison >= 10 ? `${you ? 'You have' : `${P.name} has`} 10 poison counters (rule 704.5c).`
            : `${you ? 'You' : P.name} took 21 commander damage.`; };
        if (G.players.length === 2) {
            endGame(lost.length === 2 ? null : 1 - lost[0].i, lost.length === 2 ? 'Both players lost at the same time.' : reasonOf(lost[0]));
        } else {
            // 800.4: a player who loses leaves the game; the game goes on until one player is left
            const reasons = lost.map(reasonOf);
            lost.forEach((P, k) => eliminate(P, reasons[k]));
            const left = G.players.filter(P => !P.out);
            if (left.length <= 1) endGame(left.length ? left[0].i : null, left.length ? `${reasons[reasons.length - 1]} ${left[0].i === 0 && !G.hotseat ? 'You are' : `${left[0].name} is`} the last player standing.` : 'Everyone lost at the same time.');
            else if (G.players[0].out && !AUTOPLAY && !G.hotseat) endGame(left[0].i, `${reasons[0]} You are out of the game.`);
        }
    }
}
// 800.4: a player who has lost leaves: their cards go away, what they were using of other players' goes back, their spells leave the stack
function eliminate(P, reason) {
    P.out = true; G.lastOutReason = reason;
    (G.deals || []).forEach(d => { if (d.a === P.i || d.b === P.i || d.x === P.i) d.over = true; }); // deals with a player who is gone end with them (a gang-up against you outlived its maker)
    if (typeof banterOut === 'function') banterOut(P, reason);
    if (typeof pol === 'function') pol().outAt.push(G.turn);
    log(`${P.name} ${you(P) ? 'lose' : 'loses'} the game and leaves the pod: ${reason}`);
    G.stack.splice(0, G.stack.length, ...G.stack.filter(it => it.P !== P));
    G.players.forEach(X => {
        if (X === P) return;
        X.bf.filter(o => o.realOwner === P.i).forEach(o => pull(X.bf, o)); // their cards that others were using
    });
    P.bf.filter(o => o.realOwner !== undefined && o.realOwner !== P.i).forEach(o => { // others' cards they were using go home
        pull(P.bf, o); const H = G.players[o.realOwner]; o.owner = o.realOwner; delete o.realOwner; delete o.stolenTurn; if (!H.out) H.bf.push(o);
    });
    ['bf', 'hand', 'gy', 'exile', 'library', 'command'].forEach(z => { P[z].length = 0; });
    G.attackers = G.attackers.filter(u => onBf(u));
    Object.keys(G.blocks).forEach(k => { if (!onBf(Number(k))) delete G.blocks[k]; });
}

// ---- Mana ----
// A permanent's mana ability ("Target land gains '{T}: Add {G}{G}{G}' until end of turn" overrides it)
function manaOf(o) {
    if (o.tempMana && G && o.tempMana.turn === G.turn) return { colors: ['G'], n: 3, fixed: true };
    const R = Rx(o);
    let m = R.mana;
    // Yavimaya, Cradle of Growth: every land is a Forest as well, so it can tap for {G} besides its own mana
    if (typeof LANDS_FOREST !== 'undefined' && LANDS_FOREST.on && G && o.uid && /\bLand\b/.test(o.card.type) && allPerms().some(a => Rx(a).landsForest && !lostAbilities(a))) {
        if (!m) m = { colors: ['G'], n: 1 };
        else if (!m.fixed && m.colors && !m.colors.includes('G')) m = { ...m, colors: [...m.colors, 'G'] };
    }
    if (!G || !o.uid) return m;
    if (m && m.devotionBest) { const X0 = G.players[o.owner]; let bc = 'W', bn = -1; for (const c of COLORS) { const d = devotion(X0, [c]); if (d > bn) { bn = d; bc = c; } } return bn > 0 ? { colors: [bc], n: bn, fixed: true } : { colors: ['W'], n: 0 }; } // Nyx Lotus
    if (m && G && m.colors && m.colors.length === 1 && m.colors[0] === 'C' && o.uid) { const k = G.players[o.owner].bf.filter(a => Rx(a).monumentC && !lostAbilities(a)).length; if (k) m = { ...m, n: (m.n || 1) + k }; } // Forsaken Monument: an additional {C}
    if (m && /\bLand\b/.test(o.card.type)) { // Virtue of Strength: a basic land makes three times as much; Regal Behemoth: the monarch's lands add one more mana of any color
        const X1 = G.players[o.owner];
        if (/\bBasic\b/.test(o.card.type) && X1.bf.some(a => Rx(a).tripleBasic && !lostAbilities(a))) m = { ...m, n: (m.n || 1) * 3 };
        if (G.monarch === o.owner && X1.bf.some(a => Rx(a).monarchMana && !lostAbilities(a))) m = { ...m, n: (m.n || 1) + 1, colors: [...new Set([...(m.colors || []), ...COLORS])] };
        if (G.slHighTide === G.turn && /\bIsland\b/.test(o.card.type) && m.colors && m.colors.includes('U')) m = { ...m, n: (m.n || 1) + 1 }; // High Tide: an additional {U} (15w-sixlists.js)
        if (allPerms().some(a => Rx(a).landDoubleAll && !lostAbilities(a)) || X1.bf.some(a => Rx(a).landDoubleMine && !lostAbilities(a))) m = { ...m, n: (m.n || 1) * 2 }; // Mana Flare, Heartbeat of Spring: every land adds one more of the same type; Mirari's Wake: your lands only
    }
    if (m && m.identity) { const X0 = G.players[o.owner]; if ([...X0.command, ...X0.bf].some(x => x.isCommander && x.owner === o.owner)) { const id = cmdrIdentity(X0).filter(c => COLORS.includes(c)); return id.length ? { ...m, colors: id } : null; } } // Command Tower, Path of Ancestry: the commander's color identity
    if (o.ctr && o.ctr.flood > 0 && /\bLand\b/.test(o.card.type)) return { colors: ['U'], n: 1 }; // an Island while it has a flood counter
    if (m && m.nCtr) { const n = (o.ctr && o.ctr[m.nCtr]) || 0; return n ? { ...m, n, fixed: true } : null; } // Elementalist's Palette
    if (m && m.nPow) { const n = Math.max(0, pow(o)); return n ? { ...m, n, fixed: true, colors: ['G'] } : null; } // Viridian Joiner
    if (m && m.imprintColors) { const cs = o.imprinted ? (o.imprinted.card.colors || []).filter(c => COLORS.includes(c)) : []; return cs.length ? { ...m, colors: cs } : null; } // Chrome Mox
    if (m && /\bLand\b/.test(o.card.type)) { const lens = allPerms().filter(l => Rx(l).lens && l.imprinted && l.imprinted.card.name === o.card.name && !lostAbilities(l)).length; if (lens) m = { ...m, n: (m.n || 1) + lens }; } // Extraplanar Lens
    const X = G.players[o.owner];
    // Cryptolith Rite, Enduring Vitality: creatures tap for any color
    if (!m && isCreature(o) && X.bf.some(a => Rx(a).creatureMana && !lostAbilities(a))) return { colors: [...COLORS], n: 1 };
    // Rishkar (creatures with counters) and Jaheira (tokens): "{T}: Add {G}"
    if (!m && isCreature(o) && ((o.counters > 0 || Object.values(o.ctr || {}).some(v => v > 0)) && X.bf.some(a => Rx(a).counterMana && !lostAbilities(a)))) return { colors: [X.bf.find(a => Rx(a).counterMana).card && Rx(X.bf.find(a => Rx(a).counterMana)).counterMana], n: 1 };
    if (!m && /\bArtifact\b/.test(o.card.type) && X.bf.some(a => Rx(a).artifactAnyInstSorc && !lostAbilities(a))) return { colors: [...COLORS], n: 1, only: 'instant or sorcery' }; // Galazeth Prismari
    if (!m && o.token && X.bf.some(a => Rx(a).tokenMana && !lostAbilities(a))) return { colors: [Rx(X.bf.find(a => Rx(a).tokenMana)).tokenMana], n: 1 };
    if (!m) return m;
    if (o.token && /Treasure/.test(o.card.type) && m.sac && X.bf.some(a => Rx(a).bigTreasure && !lostAbilities(a))) m = { ...m, n: 2 };
    if (m.chosen) { const cols = [...new Set([m.base, o.chosenColor].filter(Boolean))]; const out = { ...m, colors: cols.length ? cols : ['C'] }; if (m.onlyMono && o.chosenColor) out.onlyType = `Mono${o.chosenColor}`; return out; }
    if (m.among) { const cols = amongColors(X, m.among); return { ...m, colors: cols, n: m.each ? cols.length : cols.length ? 1 : 0, fixed: !!m.each }; }
    // Exotic Orchard / Fellwar Stone / Reflecting Pool: the colors those lands could make right now (none: it makes nothing)
    if (m.like) {
        const lands = (m.like === 'opp' ? foes(X).flatMap(F => F.bf) : X.bf.filter(a => a !== o)).filter(a => /\bLand\b/.test(a.card.type));
        const cols = [...new Set(lands.flatMap(a => { const lm = Rx(a).mana; return lm && !lm.like ? lm.colors : []; }))].filter(c => m.like === 'mine' || c !== 'C');
        return { ...m, colors: cols, n: cols.length ? 1 : 0 };
    }
    const isLand = /\bLand\b/.test(o.card.type);
    // Urza's Tower: more mana with the full set (Tron)
    if (m.tron && m.tron.need.every(nm => X.bf.some(a => a.card.name === nm))) m = { ...m, n: m.tron.n };
    // Verge lands: the second color only with the right land types
    if (R.condMana && X.bf.some(a => R.condMana.types.some(t => hasType(a, t)))) m = { ...m, colors: [...new Set([...m.colors, R.condMana.color])] };
    if (isLand) {
        if (X.bf.some(a => Rx(a).landsAnyColor && !lostAbilities(a))) m = { ...m, colors: [...COLORS], fixed: false };
        X.bf.forEach(a => { const ty = Rx(a).landTypeMine; if (ty && !lostAbilities(a)) { const c = LAND_COLOR[ty]; if (c && !m.colors.includes(c)) m = { ...m, colors: [...m.colors.filter(x => x !== 'C'), c], fixed: false }; } });
        allPerms().forEach(a => { const ty = Rx(a).landTypeAll; if (ty && !lostAbilities(a)) { const c = LAND_COLOR[ty]; if (c && !m.colors.includes(c)) m = { ...m, colors: [...m.colors.filter(x => x !== 'C'), c] }; } });
        // Crypt Ghast, Mana Reflection-style: an additional mana
        const extra = [];
        X.bf.forEach(a => { const ex = Rx(a).extraMana; if (ex && !lostAbilities(a) && ((ex.host && a.attachedTo === o.uid) || (ex.type && hasType(o, ex.type)) || ex.all)) extra.push(ex.color === 'any' ? m.colors[0] : ex.color); });
        if (extra.length) m = { ...m, n: m.n + extra.length, extra };
    }
    return m;
}
// "any color among legendary creatures and planeswalkers you control" (Mox Amber), "... among permanents you control" (Bloom Tender)
function amongColors(X, what) {
    const fits = what === 'permanents' ? () => true : what === 'legendary permanents' ? x => /\bLegendary\b/.test(x.card.type) : x => /\bLegendary\b/.test(x.card.type) && (isCreature(x) || isPlaneswalker(x));
    return COLORS.filter(c => X.bf.some(x => fits(x) && (x.card.colors || []).includes(c)));
}
const LAND_COLOR = { Plains: 'W', Island: 'U', Swamp: 'B', Mountain: 'R', Forest: 'G' };
function manaSources(P) {
    return P.bf.filter(o => !o.tapped && manaOf(o) && manaOf(o).n > 0 && !(isCreature(o) && o.sick && !has(o, 'haste')));
}
function availableMana(P) { return manaSources(P).reduce((a, o) => a + manaOf(o).n - (manaOf(o).fee || 0), 0) + (P.pool || []).length; } // a Signet's {1} comes out of what it makes
function emptyPools() { if (G) G.players.forEach(P => { if (P.keepPoolTurn === G.turn) return; if (P.pool && P.pool.length) P.pool = P.bf.some(a => Rx(a).keepColorless && !lostAbilities(a)) ? P.pool.map(() => 'C') : P.bf.some(a => Rx(a).keepRedMana && !lostAbilities(a)) ? P.pool.filter(c => c[0] === 'R') : []; }); } // Leyline Tyrant: red mana stays
// Which sources to tap for a cost: colored symbols first (scarcest color
// first, least flexible source first), then generic from what's left.
// Pays from the mana pool first, then lands and other sources; painlands
// cost life only when they make a colored mana; convoke lets creatures help.
// Mana limited to legendary spells or creature spells of the chosen type (Cavern of Souls): other spells get only the free colors
function limitOk(o, lim, opts) {
    const t = opts.forType || '';
    if (/^type:/.test(lim.test)) return new RegExp(`\\b${lim.test.slice(5)}\\b`).test(t); // Primal Beyond: only to cast a spell or activate an ability of that type
    if (/^kind:/.test(lim.test)) return !!opts.spellKind && lim.test.slice(5).split(' or ').includes(opts.spellKind); // "only to cast a creature spell", "... an instant or sorcery spell"
    if (lim.test === 'legendary') return !!opts.spellKind && /\bLegendary\b/.test(t);
    if (lim.test === 'whoNoncreature') return !!opts.spellKind && opts.spellKind !== 'creature'; // Nardole: only to cast noncreature spells
    const ok = /\bCreature\b/.test(t) && new RegExp(`\\b${chosenTypeOf(o)}\\b`).test(t);
    return ok && (opts.spellKind === 'creature' || (!opts.spellKind && lim.test === 'chosenOrAbil'));
}
function srcColors(o, opts = {}) { const m = manaOf(o); return m && m.limit && !limitOk(o, m.limit, opts) ? [...new Set([...m.limit.free, ...(m.limit.among ? amongColors(G.players[o.owner], m.limit.among) : [])])] : landColorsOf(o); }
function limitTag(o) { const l = manaOf(o).limit; return l.test === 'whoNoncreature' ? 'Noncreature' : l.test === 'legendary' ? 'Legendary' : /^type:/.test(l.test) ? l.test.slice(5) : /^kind:/.test(l.test) ? l.test.slice(5).split(' or ').map(w => w[0].toUpperCase() + w.slice(1)).join('|') : chosenTypeOf(o); }
function landColorsOf(o) {
    if (o.tempMana && G && o.tempMana.turn === G.turn) return ['G'];
    const aura = attachmentsOf(o.uid).find(a => Rx(a).landBecomes);
    if (aura && Rx(aura).landBecomes === 'chosen') return [mirageColor(aura, o)];
    return aura ? [Rx(aura).landBecomes] : manaOf(o).colors;
}
// Hybrid symbols (107.4e): every way to settle them. {G/W} is {G} or {W}; {2/W} is {2} or {W}. The printed first color comes first; the result has no hybrid symbols left.
// A cost that was reduced keeps only as many hybrid symbols as it has symbols of their first color. `_two` counts the {2/W}s paid with one colored mana.
function costOptions(cost) {
    if (!cost || !((cost.hy && cost.hy.length) || (cost.two && cost.two.length))) return [cost];
    let out = [{ ...cost, hy: null, two: null }];
    const pairs = {}; (cost.hy || []).forEach(h => { pairs[h] = (pairs[h] || 0) + 1; });
    for (const h of Object.keys(pairs)) out = out.flatMap(c => Array.from({ length: Math.min(pairs[h], c[h[0]] || 0) + 1 }, (_, k) => (k ? { ...c, [h[0]]: c[h[0]] - k, [h[1]]: (c[h[1]] || 0) + k } : c)));
    const twos = {}; (cost.two || []).forEach(t => { twos[t] = (twos[t] || 0) + 1; });
    for (const t of Object.keys(twos)) out = out.flatMap(c => Array.from({ length: Math.min(twos[t], Math.floor((c.generic || 0) / 2)) + 1 }, (_, i) => { const k = Math.min(twos[t], Math.floor((c.generic || 0) / 2)) - i; return k ? { ...c, generic: c.generic - 2 * k, [t]: (c[t] || 0) + k, _two: (c._two || 0) + k } : c; }));
    return out;
}
const costHasColor = (cost, c) => cost[c] > 0 || (cost.hy || []).some(h => h.includes(c)) || (cost.two || []).includes(c);
// Join another cost's hybrid symbols to a total (kicker, buyback, replicate...)
function joinHybrid(c, x, times = 1) { for (let k = 0; k < times; k++) ['hy', 'two', 'phy'].forEach(f => { if (x && x[f] && x[f].length) c[f] = (c[f] || []).concat(x[f]); }); }
function planPayment(P, cost, extra = 0, exclude = null, opts = {}) {
    if (!cost || !((cost.hy && cost.hy.length) || (cost.two && cost.two.length))) return planPaymentCore(P, cost, extra, exclude, opts);
    for (const c of costOptions(cost)) { const r = planPaymentCore(P, c, extra, exclude, opts); if (r) { if (c._two) r._two = c._two; return r; } }
    return null;
}
function planPaymentCore(P, cost, extra = 0, exclude = null, opts = {}) {
    const real = opts.poolOnly ? [] : manaSources(P).filter(o => o !== exclude && !manaOf(o).fee); // Signets are added by the wrapper below
    const channelN = !opts.poolOnly && P.channelTurn === G.turn ? Math.max(0, Math.min(cost.generic + extra + (cost.C || 0), P.life - 1)) : 0; // Channel (Yavimaya Bloomsage): pay 1 life for {C}
    const srcs = [
        ...Array.from({ length: channelN }, () => ({ o: { pool: true, color: 'C', channel: true }, colors: ['C'], n: 1, rank: 3 })),
        ...(P.pool || []).filter(c => !c.includes(':') || c.endsWith(':NoGeneric') || (opts.forType && new RegExp(`\\b${c.split(':')[1]}\\b`).test(opts.forType))).map(c => ({ o: { pool: true, color: c }, colors: [c[0]], n: 1, rank: -2, noGeneric: c.endsWith(':NoGeneric') })),
        ...real.filter(o => (!manaOf(o).only || (opts.spellKind && manaOf(o).only.split(' or ').includes(opts.spellKind))) && (!manaOf(o).onlyType || (opts.forType && (manaOf(o).onlyType === 'noncreature' ? !/\bCreature\b/.test(opts.forType) : new RegExp(`\\b${manaOf(o).onlyType}\\b`).test(opts.forType))))).map(o => ({ o, colors: srcColors(o, opts), n: manaOf(o).n + (typeof svManaBonus === 'function' ? svManaBonus(o, opts) : 0), fixed: manaOf(o).fixed, pain: manaOf(o).pain, rank: 0 })).filter(s => s.colors.length),
        ...(opts.virt || []).map(c => ({ o: { pool: true, virtual: true, color: Array.isArray(c) ? c[0] : c }, colors: Array.isArray(c) ? c.slice() : [c], n: 1, rank: 3, noGeneric: !!(c && c.noGeneric) })), // the mana a Signet will make (see the planPayment wrapper)
        ...(opts.improvise && !opts.poolOnly ? P.bf.filter(a => /Artifact/.test(a.card.type) && !a.tapped && !real.includes(a)).map(a => ({ o: a, colors: [], n: 1, rank: 2 })) : []),
        ...(opts.convoke && !opts.poolOnly ? P.bf.filter(c => isCreature(c) && !c.tapped && !real.includes(c)).map(c => ({ o: c, colors: (c.card.colors || []).filter(x => COLORS.includes(x)), n: 1, rank: 2, convoke: true })) : [])
    ];
    if (typeof leaWhiteAsRed === 'function' && leaWhiteAsRed(P)) srcs.forEach(s => { if (s.colors.includes('W') && !s.colors.includes('R')) { if (new Set(s.colors).size === 1) s.fixed = false; /* {W}{W} may now pay {R}{R} or {W}{R}; a {W}{U} source stays one of each */ s.colors = [...s.colors, 'R']; } }); // Sunglasses of Urza
    const need = [];
    ['W', 'U', 'B', 'R', 'G', 'C'].forEach(c => { for (let i = 0; i < cost[c]; i++) need.push(c); });
    need.sort((a, b) => srcs.filter(s => s.colors.includes(a)).length - srcs.filter(s => s.colors.includes(b)).length);
    const used = [];
    const painFor = (s, c) => (s.pain && s.pain.colors.includes(c) ? 1 : 0);
    // A source that makes several mana of ONE color (Sol Ring {C}{C}, Black Lotus "three mana of any one color", {G}{G} from The Great Henge) can pay for that many
    // symbols of that color; one that makes mana of different colors (a fixed {R}{G}) pays for one symbol and the rest goes to generic costs
    const sameColor = s => s.n > 1 && !s.o.pool && (!s.fixed || new Set(s.colors).size === 1);
    const take = new Map(); // source -> how many colored symbols it pays so far
    // With many flexible sources and a cost that can't be paid, trying every order takes practically forever (a big board of mana creatures froze the game).
    // After a while, remember the situations that failed: the symbols left, the unused sources by what they can make, and part-used sources. Only dead ends are skipped, so the payment found is the same.
    let tries = 0, dead = null, kinds = null;
    const situation = k => {
        const free = {}, part = [];
        srcs.forEach((s, i) => { if (!used.includes(s)) free[kinds[i]] = (free[kinds[i]] || 0) + 1; else if (sameColor(s) && take.get(s) < s.n) part.push(s.payColor + (s.n - take.get(s))); });
        return k + '|' + Object.keys(free).sort().map(x => x + '*' + free[x]).join() + '|' + part.sort().join();
    };
    const assign = k => {
        if (k === need.length) return true;
        if (++tries === 200) { dead = new Set(); kinds = srcs.map(s => [...new Set(s.colors)].sort().join('') + (sameColor(s) ? s.n : 1)); }
        const spot = dead ? situation(k) : null;
        if (spot && dead.has(spot)) return false;
        const c = need[k];
        const cands = srcs.filter(s => s.colors.includes(c) && (!used.includes(s) || (sameColor(s) && s.payColor === c && take.get(s) < s.n))).sort((a, b) => (used.includes(b) - used.includes(a)) || (a.rank - b.rank) || (painFor(a, c) - painFor(b, c)) || (a.colors.length - b.colors.length));
        for (const s of cands) {
            const was = used.includes(s), oldColor = s.payColor;
            if (!was) used.push(s);
            s.payColor = c; take.set(s, (take.get(s) || 0) + 1);
            if (assign(k + 1)) return true;
            take.set(s, take.get(s) - 1);
            if (!was) { used.pop(); s.payColor = oldColor; }
        }
        if (spot) dead.add(spot);
        return false;
    };
    if (!assign(0)) return null;
    let generic = cost.generic + extra;
    // Colored symbols paid by a source that makes 2+ mana leave the rest for generic
    used.forEach(s => { if (s.n > 1) generic -= (s.n - (take.get(s) || 1)); });
    const rest = srcs.filter(s => !used.includes(s) && !s.noGeneric).sort((a, b) => (a.rank - b.rank) || (b.n - a.n) || (a.colors.length - b.colors.length));
    const chosen = [...used];
    for (const s of rest) { if (generic <= 0) break; s.payColor = null; chosen.push(s); generic -= s.n; }
    if (generic > 0) return null;
    chosen.forEach(s => { if (!s.o.pool) s.o._payColor = s.payColor; });
    const out = chosen.map(s => s.o);
    // Multi-mana sources (Doc Samson, Sol Ring, Throne of Eldraine) float leftover mana into the pool when overpaying (player report 2026-12-10)
    if (generic < 0) {
        let left = -generic;
        const ex = [];
        for (let i = chosen.length - 1; i >= 0 && left > 0; i--) {
            const s = chosen[i];
            if (s.o.pool || s.o.channel || s.n <= 1) continue;
            const avail = s.n - (take.get(s) || 0);
            if (avail <= 0) continue;
            const k = Math.min(left, avail);
            const m = manaOf(s.o);
            const col = s.payColor || (s.fixed && s.colors.length > 1 ? s.colors[s.colors.length - 1] : (s.colors.length === 1 ? s.colors[0] : bestPoolColor(P, s.colors))) || 'C';
            const lfree = m && m.limit ? srcColors(s.o, {}) : [];
            const tag = !m ? '' : m.only ? `:${m.only.split(' or ').map(w => w[0].toUpperCase() + w.slice(1)).join('|')}` : m.onlyType ? `:${m.onlyType}` : m.limit && !lfree.includes(col) ? `:${limitTag(s.o)}` : '';
            const sym = col + (m && m.rider ? `!${m.rider}` : '') + tag;
            for (let j = 0; j < k; j++) ex.push(sym);
            left -= k;
        }
        if (ex.length) out._excess = ex;
    }
    return out;
}
function extraCost(P, o) { return (Rx(o).taxOffTurn && G.active !== P.i ? Rx(o).taxOffTurn : 0) - (Rx(o).costLessHistoricGy ? P.gy.filter(c => /Artifact|Legendary|Saga/.test(c.card.type) && c !== o).length : 0) - (Rx(o).costLessLowLife && G.players.some(X => !X.out && X.life <= Math.floor((X.startLife || 20) / 2)) ? Rx(o).costLessLowLife : 0) + (o.isCommander && P.command.includes(o) ? (P.commanderUid2 ? (P.cmdCastN[o.cmdSlot || 0] || 0) : P.tax) * 2 : 0) - (Rx(o).harmonize && P.gy.includes(o) ? harmonizeCut(P) : 0); } // Harmonize: tapping a creature pays generic mana equal to its power
// X spells need X of at least 1; xVal is the X chosen for this cast
// Flashback (702.34): from the graveyard, for the flashback cost
// Gitrog deck: other ways to cast (o.castAs)
function lockerOk(P, o) { return P.lockerTurn === G.turn && P.gy.includes(o) && Rx(o).kind === 'creature' && P.gy.filter(x => x !== o).length >= (P.lockerN || 4); }
function energyAltN(P) { const a = P.bf.find(x => Rx(x).energyAlt && !lostAbilities(x)); return a ? Rx(a).energyAlt : 0; }
function energyAltOk(P, o) { const n = energyAltN(P); return !!n && (P.energy || 0) >= n && P.hand.includes(o) && !['instant', 'sorcery'].includes(Rx(o).kind) && !Rx(o).cost.x; }
// "You may look at the top card of your library any time" (Fortune Teller's Talent, Case of the Locked Hothouse...): the top card is shown to its owner only (player report 2026-12-15)
function mayLookTop(P) { return !!(P && P.library.length && P.bf.some(x => Rx(x).lookTop && !lostAbilities(x))); }
function libTopForOwner(P, top) { try { return mayLookTop(P) || topCastOk(P, top) || (typeof afGaleaOk === 'function' && afGaleaOk(P, top)) || pitTop(P) === top || (typeof extraLandZones === 'function' && extraLandZones(P).includes(top)); } catch (e) { return false; } }
function pitTop(P) { const top = P.library[P.library.length - 1]; return top && P.bf.some(x => Rx(x).castTopSac && !lostAbilities(x)) && Rx(top).kind !== 'land' && P.bf.some(x => !/\bLand\b/.test(x.card.type)) ? top : null; }
function castAsOk(P, o, mode) {
    const R = Rx(o);
    if (mode === 'disturb') return !!R.disturb && P.gy.includes(o) && !!o.front && !!o.front.back;
    if (mode === 'miracle') return !!(R.miracle || (typeof frMiracle === 'function' && frMiracle(o))) && P.hand.includes(o) && o.miracleTurn === G.turn;
    if (mode === 'sneak') return !!R.sneak && P.hand.includes(o) && G.active === P.i && G.phase === 'afterBlocks' && typeof frSneakAttackers === 'function' && frSneakAttackers(P).length > 0; // Splinter's Technique
    if (mode === 'retrace') return !!R.retrace && P.gy.includes(o) && P.hand.some(x => Rx(x).kind === 'land');
    if (mode === 'beam') return typeof beamOk === 'function' && beamOk(P, o);
    if (mode === 'morph') return !!R.morph && P.hand.includes(o) && R.kind === 'creature' && !o.fdCard;
    if (mode === 'warp') return !!R.warp && P.hand.includes(o);
    if (mode === 'bestow') return !!R.bestow && P.hand.includes(o);
    if (mode === 'blitz') return !!R.blitz && (P.hand.includes(o) || (R.blitzGy && P.gy.includes(o))) && P.life > R.blitz.life;
    if (mode === 'madness') return !!madOf(o) && P.exile.includes(o) && o.madnessTurn === G.turn;
    if (mode === 'dash') return !!R.dash && P.hand.includes(o) && R.kind === 'creature';
    if (mode === 'impending') return !!R.impending && P.hand.includes(o);
    if (mode === 'energy') return energyAltOk(P, o);
    if (mode === 'dsLife' || mode === 'dsFree' || mode === 'dsAug' || mode === 'tdKotis' || mode === 'ffBanon' || mode === 'ffEdgar') return typeof dsAltOk === 'function' && dsAltOk(P, o, mode);
    if (mode === 'escape') return lockerOk(P, o) || (!!R.escape && P.gy.includes(o) && P.gy.filter(x => x !== o).length >= R.escape.n);
    return false;
}
function dashCost(P, o) { const c = { ...Rx(o).dash }; const less = P.bf.filter(x => Rx(x).dashLess && !lostAbilities(x)).length * 2; if (less && typeof c.generic === 'number') c.generic = Math.max(0, c.generic - less); return c; }
function costOf(P, o) {
    const R = Rx(o);
    if (o.airbentCost && P.exile.includes(o)) return { ...parseCost('{2}') }; // airbend: its owner may cast it from exile for {2}
    if (o.castAs && castAsOk(P, o, o.castAs)) {
        o._delve = 0; o._free = o.castAs === 'energy' || o.castAs === 'dsLife' || o.castAs === 'dsFree' || o.castAs === 'dsAug';
        if (o.castAs === 'warp') return { ...R.warp };
        if (o.castAs === 'bestow') return { ...R.bestow };
        if (o.castAs === 'blitz') return { ...R.blitz.cost };
        if (o.castAs === 'madness') return { ...madOf(o) };
        if (o.castAs === 'dash') return dashCost(P, o);
        if (o.castAs === 'impending') return { ...R.impending.cost };
        if (o.castAs === 'morph') return parseCost('{3}');
        if (o.castAs === 'disturb') return { ...R.disturb };
        if (o.castAs === 'retrace') return { ...R.cost };
        if (o.castAs === 'beam') return beamCost(P, o);
        if (o.castAs === 'miracle') return { ...(R.miracle || (typeof frMiracle === 'function' && frMiracle(o))) };
        if (o.castAs === 'sneak') return { ...R.sneak };
        if (o.castAs === 'energy' || o.castAs === 'dsLife' || o.castAs === 'dsFree' || o.castAs === 'dsAug') return parseCost('');
        if (o.castAs === 'escape') return R.escape ? { ...R.escape.cost } : { ...P.lockerCost };
    }
    if (o.overloaded && R.overload) { o._free = false; o._delve = 0; return { ...R.overload.cost }; }
    if (o.altCast && R.alt && P.hand.includes(o)) { o._free = false; o._delve = 0; return { ...R.alt.mana }; }
    if (o.foretoldTurn && R.foretell && P.exile.includes(o)) { o._free = false; o._delve = 0; return { ...R.foretell }; } // foretell (702.143)
    if (o.evoked && R.evoke && P.hand.includes(o)) { o._free = false; o._delve = 0; return { ...R.evoke }; }
    if (o.freeCast && P.exile.includes(o)) { o._free = true; return parseCost(''); }
    o._free = !!(R.freeIf && P.hand.includes(o) && condOk(R.freeIf, P, o));
    if (o._free) return parseCost('');
    const frCost = R.freerun || (typeof nbFreerun === 'function' ? nbFreerun(P, o) : null);
    const freerun = frCost && P.freerunTurn === G.turn && P.hand.includes(o) && costTotal(frCost) < costTotal(R.cost);
    const base = P.gy.includes(o) && R.flashback ? R.flashback : P.gy.includes(o) && R.mayhem ? R.mayhem : o.webSlinging && R.webSling ? R.webSling.cost : freerun ? frCost : R.cost;
    let cut = 0;
    if (R.affinityHistoric && typeof whoIsHistoric === 'function') cut += P.bf.filter(whoIsHistoric).length; // Affinity for historic permanents
    if (R.affinityOf) cut += P.bf.filter(x => hasType(x, R.affinityOf)).length; // Affinity for Islands (702.41)
    if (!R.affinity && P.bf.some(x => Rx(x).affinityAll && !lostAbilities(x))) cut += P.bf.filter(x => /Artifact/.test(x.card.type)).length; // Sami, Wildcat Captain
    if (R.affinity || P.nextAffinityTurn === G.turn) cut += P.bf.filter(x => /Artifact/.test(x.card.type)).length; // affinity for artifacts (702.41); Saheeli's +1
    if (R.costLess) cut += R.costLess.n * countFn(R.costLess.what)(o);
    if (R.costLessX === 'historic') cut += P.bf.filter(x => /\b(?:Artifact|Legendary|Saga)\b/.test(x.card.type)).reduce((a, x) => a + (x.card.cmc || 0), 0);
    else if (R.costLessX === 'noncreatureArtifacts') cut += P.bf.filter(x => /\bArtifact\b/.test(x.card.type) && !isCreature(x)).reduce((a, x) => a + (x.card.cmc || 0), 0);
    else if (R.costLessX) { const ps = P.bf.filter(isCreature).map(x => Math.max(0, pow(x))); cut += R.costLessX === 'total power' ? ps.reduce((a, b) => a + b, 0) : Math.max(0, ...ps); }
    if (R.costLessIf && condOk(R.costLessIf.cond, P, o)) cut += R.costLessIf.n;
    if (R.costLessTgt && (o._tgt ? tgtFits(o._tgt, R.costLessTgt.what, P) : !o._noTgtYet && firstTargetEffect(o) && validTargets(P, firstTargetEffect(o), o).some(v => tgtFits(v, R.costLessTgt.what, P)))) cut += R.costLessTgt.n;
    P.bf.forEach(x => { const rd = Rx(x).reducer; if (rd && (!rd.lvl || (x.level || 1) >= rd.lvl) && (!rd.maxSpeed || (P.speed || 0) >= 4) && spellFits(o, rd, x)) cut += rd.perSpeed ? rd.n * (P.speed || 0) : rd.perCounter ? rd.n * Math.max(0, x.counters) : rd.affinity ? P.bf.filter(y => hasType(y, rd.affinity) || (rd.affinity === 'Aura' && y.bestowed)).length : rd.n; });
    P.command.forEach(x => { const rd = Rx(x).reducer; if (rd && rd.eminence && spellFits(o, rd, x)) cut += rd.n; }); // Eminence: The Ur-Sphinx works from the command zone
    let generic = Math.max(0, base.generic - cut);
    if (typeof spellTaxFor === 'function') generic += spellTaxFor(P, o); // Thalia, Grand Arbiter Augustin IV, Esior
    if (/Artifact/.test(o.card.type)) { const hum = allPerms().filter(x => Rx(x).hum && !lostAbilities(x)).length; if (hum) generic += hum * P.bf.filter(x => /Artifact/.test(x.card.type)).length; } // Hum of the Radix
    if ((R.kind === 'creature' && P.bf.some(x => Rx(x).anyManaCreatures)) || (o.anyMana && P.exile.includes(o))) { const colored = ['W', 'U', 'B', 'R', 'G'].reduce((a, c) => a + (base[c] || 0), 0); return { ...base, W: 0, U: 0, B: 0, R: 0, G: 0, generic: generic + colored }; }
    o._delve = 0;
    if (R.kw.has('delve')) { o._delve = Math.min(P.gy.filter(x => x !== o).length, generic); generic -= o._delve; } // delve (702.66)
    return { ...base, generic };
}
// "costs {3} less if it targets a tapped creature" / "... a Spider" / "... an attacking creature"
function tgtFits(t, what, P) {
    const x = t && t.o;
    if (!x) return false;
    const w = what.replace(/^(?:a|an) /, '');
    if (w === 'creature') return isCreature(x);
    if (w === 'tapped creature') return isCreature(x) && x.tapped;
    if (w === 'attacking creature') return G.attackers.includes(x.uid);
    if (w === 'attacking nontoken creature') return G.attackers.includes(x.uid) && !x.token;
    if (w === 'creature that was dealt damage this turn') return isCreature(x) && x.dmg > 0;
    let m;
    if ((m = w.match(/^([A-Z][a-z]+)( you control)?$/))) return hasType(x, m[1]) && (!m[2] || x.owner === P.i);
    return false;
}
// "Villain spells you cast cost {1} less", "Instant and sorcery spells ...", "Creature spells with power 4 or greater ..."
function spellFits(o, rd, from) {
    const k = Rx(o).kind, t = o.card.type;
    let m;
    if ((m = rd.what.match(/^color:([WUBRG]+)(:creature)?$/))) return (!m[2] || k === 'creature') && (o.card.colors || []).some(c => m[1].includes(c));
    if ((m = String(rd.what).match(/^(White|Blue|Black|Red|Green)$/))) return (o.card.colors || []).includes({ White: 'W', Blue: 'U', Black: 'B', Red: 'R', Green: 'G' }[m[1]]); // the Medallions: "Red spells you cast cost {1} less" is a color, not a card type (player report 2026-12-10)
    if (rd.what === 'chosenType') return k === 'creature' && !!from && !!from.chosenType && hasType(o, from.chosenType);
    if (rd.what === 'chosenCardType') return !!from && !!from.chosenCardType && new RegExp(`\\b${from.chosenCardType}\\b`, 'i').test(o.card.type);
    if (rd.what === 'firstCreature') return k === 'creature' && G.players[o.owner].slCreatureCastTurn !== G.turn; // Radagast of Rhosgobel (15w-sixlists.js)
    if (rd.what === 'firstLegendaryCreature') return k === 'creature' && /Legendary/.test(t) && G.players[o.owner].legendCastTurn !== G.turn;
    if ((m = rd.what.match(/^mv(\d+)$/))) return (o.card.cmc || 0) >= +m[1];
    if (rd.what === 'xFirst') { const Q = G.players[o.owner]; return !!Rx(o).cost.x && !(Q.xCastsTurn === G.turn && Q.xCasts > 0); }
    if (rd.what === 'notHand') return !G.players[o.owner].hand.includes(o);
    if (rd.what === 'Instant and sorcery') return k === 'instant' || k === 'sorcery';
    if (rd.what === 'noncreature') return k !== 'creature' && !/\bLand\b/.test(t);
    if (rd.what === 'any') return !/\bLand\b/.test(t);
    if (rd.what === 'Creature') return k === 'creature' && (Number(o.card.power) || 0) >= rd.minPow;
    if (rd.what === 'Artifact' || rd.what === 'Enchantment') return new RegExp(rd.what).test(t);
    return new RegExp(`\\b${rd.what}\\b`).test(t);
}
const payOpts = o => ({ improvise: Rx(o).kw.has('improvise') || (!/Artifact/.test(o.card.type) && !!G && G.players[o.owner].bf.some(a => Rx(a).improviseAll)), convoke: hasConvoke(o), spellKind: Rx(o).kind, forType: o.card.type + (/\bArtifact\b/.test(o.card.type) ? ' ArtifactSpell' : '') + ((o.card.colors || []).length === 1 ? ` Mono${o.card.colors[0]}` : '') + ((o.card.colors || []).length === 0 ? ' Colorless' + (/\bEldrazi\b/.test(o.card.type) ? ' ColorlessEldrazi' : '') : '') + (Rx(o).kw && Rx(o).kw.has('devoid') ? ' Devoid' : '') + (Rx(o).cost.x ? ' XCOST' : '') + (!/\bCreature\b/.test(o.card.type) ? ' NonCreature' : '') + ((o.card.cmc || 0) >= 5 ? ' MV5PLUS' : '') + (G && G.players[o.owner] && G.players[o.owner].exile.includes(o) ? ' FromExile' : '') + (G && G.players[o.owner] && !G.players[o.owner].hand.includes(o) ? ' NotHand' : '') + (G && G.players[o.owner] && G.players[o.owner].gy.includes(o) ? ' FromGraveyard' : '') + (o.realOwner !== undefined && o.realOwner !== o.owner ? ' NotOwn' : ''), sxCAny: !!o.sx_colorlessAny });
function altExileCard(P, o) { const a = Rx(o).alt; return a && a.exile ? P.hand.filter(x => x !== o && (x.card.colors || []).includes(a.exile)).sort((x, y) => aiKeepValue(P, x) - aiKeepValue(P, y))[0] || null : null; }
function altOk(P, o) {
    const a = Rx(o).alt;
    return !!a && P.hand.includes(o) && (!a.cond || condOk(a.cond, P, o)) && (!a.life || P.life > a.life) && (!a.exile || !!altExileCard(P, o)) && (!a.tapFly || altTapFliers(P, o, a.tapFly).length >= a.tapFly) && (!a.sacKind || sacCandidates(P, o, a.sacKind).filter(x => x !== o).length >= (a.sacN || 1));
}
function altTapFliers(P, o, n) { return P.bf.filter(x => isCreature(x) && !x.tapped && has(x, 'flying') && x !== o).slice(0, n); }
function canPay(P, o) {
    if ((o.altCast && !altOk(P, o)) || !addCostOk(P, o)) return false;
    const c = { ...costOf(P, o) };
    if (!o.sacN && Rx(o).sacReduce) c.generic = Math.max(0, (c.generic || 0) - Rx(o).sacReduce * P.bf.filter(isCreature).length);
    if (!o.exileBlueN && Rx(o).exileBlueReduce) c.generic = Math.max(0, (c.generic || 0) - Rx(o).exileBlueReduce * P.hand.filter(x => x !== o && (x.card.colors || []).includes('U')).length);
    return !!planPayment(P, c, extraCost(P, o) + (c.x ? xMult(o) : 0), null, payOpts(o));
}
// How many times a cost can be paid (multikicker, replicate, X): binary search over the real payment plan, so the limit is the mana you have, not a fixed number.
// With infinite mana (15y-ai-plans.js) a person's limit is 10,000 (1,000 for replicate copies); the computer keeps small caps so a game stays playable.
function maxCount(ok, cap) { if (!ok(1)) return 0; let lo = 1, hi = 2; while (hi <= cap && ok(hi)) { lo = hi; hi *= 2; } hi = Math.min(hi, cap + 1); while (hi - lo > 1) { const m = (lo + hi) >> 1; if (ok(m)) lo = m; else hi = m; } return Math.min(lo, cap); }
const payCapFor = (P, kind) => P.isAI ? ({ x: 30, kick: 20, rep: 10 })[kind] : ((typeof infiniteNow === 'function' && infiniteNow(P)) ? (kind === 'rep' ? 1000 : 10000) : 1000);
function maxKick(P, o) { const m = Rx(o).multikicker; if (!m) return 0; const was = o.kickN; const r = maxCount(n => { o.kickN = n; return !!planPayment(P, totalCost(P, o), extraCost(P, o) + (costOf(P, o).x ? (o.xVal || 1) * xMult(o) : 0), null, payOpts(o)); }, payCapFor(P, 'kick')); o.kickN = was; return r; }
// Replicate (CR 702.56, 2026-11-01): an additional cost paid any number of times as you cast the spell, locked into its total cost; each payment copies the spell.
// Granted by a permanent with R.repGrant ({ type, cost }), e.g. Hugh, First of Many: artifact spells you cast have replicate {2}{U}.
function repCostOf(P, o) {
    if (Rx(o).replicate && typeof Rx(o).replicate === 'object') return Rx(o).replicate;
    const src = P.bf.find(x => { const g = Rx(x).repGrant; return g && !lostAbilities(x) && (!g.type || hasType(o, g.type)); });
    return src ? Rx(src).repGrant.cost : null;
}
function maxRep(P, o) { if (!repCostOf(P, o)) return 0; const was = o.repN; const r = maxCount(n => { o.repN = n; return !!planPayment(P, totalCost(P, o), extraCost(P, o) + (costOf(P, o).x ? (o.xVal || 1) * xMult(o) : 0), null, payOpts(o)); }, payCapFor(P, 'rep')); o.repN = was; return r; }
function canBuyback(P, o) { const b = Rx(o).buyback; if (!b || Rx(o).kind === 'creature') return false; const was = o.buyback; o.buyback = true; const ok = !!planPayment(P, totalCost(P, o), extraCost(P, o) + (costOf(P, o).x ? 1 : 0), null, { convoke: hasConvoke(o) }); o.buyback = was; return ok; }
function canKick(P, o) { const k = Rx(o).kicker; if (!k) return false; if (Rx(o).kickSac && P.bf.filter(x => /\bLand\b/.test(x.card.type)).length < Rx(o).kickSac.n + (P.isAI ? 2 : 0)) return false; const was = o.kicked; o.kicked = true; const ok = !!planPayment(P, totalCost(P, o), extraCost(P, o) + (costOf(P, o).x ? 1 : 0), null, { convoke: hasConvoke(o) }); o.kicked = was; return ok; }
// "As an additional cost to cast ~, sacrifice a creature / discard a card / pay N life"
function addCostOk(P, o) {
    const a = Rx(o).addCost;
    if (Rx(o).flashbackLife && P.gy.includes(o) && P.life <= Rx(o).flashbackLife) return false;
    if (!a) return true;
    if (a.lifeX) return P.life > 1;
    if (a.sacX) return P.bf.some(isCreature);
    if (a.sacMany) return true;
    if (a.returnLand) return P.bf.some(x => /\bLand\b/.test(x.card.type));
    if (a.sac && a.orPay) return !!sacFodder(P, o, a.sac) || !!planPayment(P, a.orPay, costTotal(costOf(P, o)));
    if (a.sac && a.orDiscard) return !!sacFodder(P, o, a.sac) || P.hand.filter(x => x !== o).length >= 1;
    if (a.sac) return !!sacFodder(P, o, a.sac);
    if (a.discard && a.orLife) return P.hand.filter(x => x !== o).length >= 1 || P.life > a.orLife;
    if (a.discard) return P.hand.filter(x => x !== o).length >= 1;
    if (a.life) return P.life > a.life;
    return true;
}
// Yes/no and number questions asked while a spell or ability resolves, shown as
// an in-game choice (2026-10-06, owner's request; they were browser pop-ups).
// They wait for the answer, so the functions that ask are async. In a game on
// one device the table is handed to the player who has to answer first.
function choiceCardHTML(card) { const src = card && (card.img || card.imgS || (typeof aetherTokenImg === 'function' ? aetherTokenImg(card) : '')); return src ? `<img class="ask-card" src="${src}" alt="${esc(card.name)}">` : ''; }
function askYes(P, msg, opts = {}) {
    if (AUTOPLAY && !G?.hotseat && !window.__ASK_UI) return Promise.resolve(opts.auto ?? true); // window.__ASK_UI: a test that wants the real question
    if (G && G.hotseat && P && G.view !== P.i) return handTo(P).then(() => askYes(P, msg, opts));
    if (actBusy()) return actDrain().then(() => askYes(P, msg, opts));
    // "... (Cancel = it enters tapped.)" names the No answer
    const m = msg.match(/^(.*?)\s*\(Cancel = ([^)]+?)\.?\)\s*$/);
    const q = m ? m[1] : msg;
    const yes = opts.yes || 'Yes', no = opts.no || (m ? m[2].replace(/^./, c => c.toUpperCase()) : 'No');
    return new Promise(resolve => {
        window.__ask = v => { closeModal(); window.__ask = null; renderGame(); resolve(v); };
        if (opts.chat !== undefined && typeof bcOffer === 'function' && bcOffer(P, q, yes, no, opts)) return; // a bot's offer is answered in the chat (16i-bot-chat.js)
        showModal(`<div class="ask" role="dialog" aria-label="Choose">${choiceCardHTML(opts.card)}<div class="ask-body">
            ${G && G.hotseat && P ? `<div class="lane-label">${esc(P.name)} decides</div>` : ''}
            <h2>${esc(q)}</h2>
            <div class="ask-actions"><button class="btn primary" id="askYes" onclick="__ask(true)">${esc(yes)}</button><button class="btn" id="askNo" onclick="__ask(false)">${esc(no)}</button></div></div></div>`);
    });
}
// A number from min to max (null = cancelled)
function askNumber(P, msg, min, max, def, opts = {}) {
    if (AUTOPLAY && !G?.hotseat) return Promise.resolve(def);
    if (G && G.hotseat && P && G.view !== P.i) return handTo(P).then(() => askNumber(P, msg, min, max, def, opts));
    if (actBusy()) return actDrain().then(() => askNumber(P, msg, min, max, def, opts));
    let v = Math.max(min, Math.min(max, def ?? max));
    return new Promise(resolve => {
        const show = () => { $('askNum').textContent = v; $('askMinus').disabled = v <= min; $('askPlus').disabled = v >= max; };
        window.__askStep = d => { v = Math.max(min, Math.min(max, d === 'min' ? min : d === 'max' ? max : v + d)); show(); };
        window.__ask = ok => { closeModal(); window.__ask = null; renderGame(); resolve(ok ? v : null); };
        showModal(`<div class="ask" role="dialog" aria-label="Choose a number">${choiceCardHTML(opts.card)}<div class="ask-body">
            ${G && G.hotseat && P ? `<div class="lane-label">${esc(P.name)} decides</div>` : ''}
            <h2>${esc(msg)}</h2>
            <div class="ask-num"><button class="btn" onclick="__askStep('min')" aria-label="Fewest">${min}</button><button class="btn" id="askMinus" onclick="__askStep(-1)" aria-label="One less">−</button>
                <output id="askNum" aria-live="polite">${v}</output>
                <button class="btn" id="askPlus" onclick="__askStep(1)" aria-label="One more">+</button><button class="btn" onclick="__askStep('max')" aria-label="Most">${max}</button></div>
            <div class="ask-actions"><button class="btn primary" id="askYes" onclick="__ask(true)">✔ ${esc(opts.ok || 'Choose')}</button>${opts.noCancel ? '' : '<button class="btn" id="askNo" onclick="__ask(false)">Cancel</button>'}</div></div></div>`);
        show();
    });
}
async function payAddCost(P, o) {
    if (Rx(o).escalateTap && Array.isArray(o.mode) && o.mode.length > 1) { const k = o.mode.length - 1; const pool = P.bf.filter(x => isCreature(x) && !x.tapped); const taps = (P.isAI || AUTOPLAY) ? pool.sort((a, b) => creatureValue(a) - creatureValue(b)).slice(0, k) : await chooseSacN(P, pool, k, `${o.card.name} (escalate): tap creatures`); taps.forEach(x => { x.tapped = true; fire('tapped', { o: x }); }); log(`${P.name} ${you(P) ? 'tap' : 'taps'} ${taps.map(x => x.card.name).join(', ')} (escalate).`); }
    if (o.kicked && Rx(o).kickSac) { const ks = Rx(o).kickSac; const ls = await chooseSacN(P, P.bf.filter(x => /\bLand\b/.test(x.card.type)), ks.n, `${o.card.name} (entwine)`); ls.forEach(l => { fire('sacrificed', { o: l }); dieOrLeave(l, 'gy'); }); log(`${P.name} ${you(P) ? 'sacrifice' : 'sacrifices'} ${ls.length} lands (entwine).`); }
    if (o.altCast && Rx(o).alt) {
        const al = Rx(o).alt;
        let x = null;
        if (al.exile) {
            const pool = P.hand.filter(c => c !== o && (c.card.colors || []).includes(al.exile));
            x = (!P.isAI && (!AUTOPLAY || window.__PICK_UI) && pool.length > 1)
                ? ((await pickCard(P, pool, `${o.card.name}: choose a card to exile from hand`, { required: true })) || altExileCard(P, o))
                : altExileCard(P, o);
        }
        if (al.life) P.life -= al.life;
        if (al.tapFly) altTapFliers(P, o, al.tapFly).forEach(f => { f.tapped = true; fire('tapped', { o: f }); });
        if (al.sacKind && al.sacN > 1) { const fs = await chooseSacN(P, sacCandidates(P, o, al.sacKind).filter(x => x !== o), al.sacN, o.card.name); fs.forEach(f => { fire('sacrificed', { o: f }); dieOrLeave(f, 'gy'); }); log(`${P.name} ${you(P) ? 'sacrifice' : 'sacrifices'} ${fs.map(f => f.card.name).join(', ')} to cast ${o.card.name}.`); }
        else if (al.sacKind) { const sf = await chooseSac(P, o, al.sacKind, o.card.name); if (sf) { G.lastSacMv = sf.card.cmc || 0; G.lastSacPow = Math.max(0, pow(sf)); G.lastSacTou = Math.max(0, tou(sf)); log(`${P.name} ${you(P) ? 'sacrifice' : 'sacrifices'} ${sf.card.name} to cast ${o.card.name}.`); fire('sacrificed', { o: sf }); dieOrLeave(sf, 'gy'); } }
        if (x) { pull(P.hand, x); P.exile.push(x); }
        log(`${P.name} ${you(P) ? 'cast' : 'casts'} ${o.card.name} for its alternative cost${al.life ? `, paying ${al.life} life` : ''}${x ? ` and exiling ${x.card.name} from hand` : ''} (rule 118.9).`);
        o.altCast = false;
    }
    const a = Rx(o).addCost;
    if (!a) { if (P.gy.includes(o) && Rx(o).flashbackLife) { P.life -= Rx(o).flashbackLife; log(`${P.name} ${you(P) ? 'pay' : 'pays'} ${Rx(o).flashbackLife} life (flashback).`); } return; }
    if (a.lifeX) { const x = o.preLifeX !== undefined ? o.preLifeX : await chooseLifeX(P, o); delete o.preLifeX; o.xVal = x; P.life -= x; log(`${P.name} ${you(P) ? 'pay' : 'pays'} ${x} life (X = ${x}).`); return; }
    if (a.sacX || a.sacMany) { // Immoral Bargain (sacrifice X creatures), Plumb the Forbidden (sacrifice any number; copy it for each)
        const pool = P.bf.filter(isCreature).sort((x, y) => (x.token ? -5 : 0) + permValue(x) - ((y.token ? -5 : 0) + permValue(y)));
        let n;
        if (P.isAI || AUTOPLAY) n = a.sacX ? Math.min(pool.length, Math.max(1, pool.filter(x => x.token || permValue(x) < 3).length), allPerms().filter(x => x.owner !== P.i && !/\bLand\b/.test(x.card.type)).length) : Math.min(pool.filter(x => x.token || permValue(x) < 2).length, 3);
        else n = await askNumber(P, `${o.card.name}: sacrifice how many creatures?`, a.sacX ? 0 : 0, pool.length, 0, { card: o.card, ok: 'Sacrifice' });
        n = Math.max(0, Math.min(n || 0, pool.length));
        const fs = n ? await chooseSacN(P, pool, n, o.card.name) : [];
        fs.forEach(f => { fire('sacrificed', { o: f }); dieOrLeave(f, 'gy'); });
        if (fs.length) log(`${P.name} ${you(P) ? 'sacrifice' : 'sacrifices'} ${fs.map(f => f.card.name).join(', ')}.`);
        if (a.sacX) o.xVal = fs.length; else o.sacCopies = fs.length;
        return;
    }
    if (a.returnLand) {
        const lands = P.bf.filter(x => /\bLand\b/.test(x.card.type)).sort((x, y) => (y.tapped - x.tapped));
        const l = (!P.isAI && (!AUTOPLAY || window.__PICK_UI) && lands.length > 1)
            ? ((await pickCard(P, lands, `${o.card.name}: choose a land to return to hand`, { required: true })) || lands[0])
            : lands[0];
        if (l) { leaveBattlefield(l, 'hand'); log(`${P.name} ${you(P) ? 'return' : 'returns'} ${l.card.name} to hand to cast ${o.card.name}.`); }
        return;
    }
    if (a.sac && a.orPay) {
        const f = sacFodder(P, o, a.sac), plan = planPayment(P, a.orPay);
        const sac = f && (!plan || (P.isAI ? f.token || permValue(f) < 3 : await askYes(P, `${o.card.name}: sacrifice ${/^[aeiou]/.test(a.sac) ? 'an' : 'a'} ${a.sac}? (Cancel = pay the extra mana instead)`, { card: o.card, yes: 'Sacrifice', no: 'Pay the mana' })));
        if (!sac && plan) { plan.forEach(x => tapSource(P, x)); log(`${P.name} ${you(P) ? 'pay' : 'pays'} the extra cost for ${o.card.name}.`); return; }
    }
    if (a.sac && a.orDiscard) {
        const f = sacFodder(P, o, a.sac), others = P.hand.filter(x => x !== o);
        const sac = f && (!others.length || (P.isAI ? f.token || permValue(f) < 2 : await askYes(P, `${o.card.name}: sacrifice ${/^[aeiou]/.test(a.sac) ? 'an' : 'a'} ${a.sac}? (Cancel = discard a card instead)`, { card: o.card, yes: 'Sacrifice', no: 'Discard a card' })));
        if (!sac) { const d = (P.isAI || AUTOPLAY ? null : await pickCard(P, others, `${o.card.name}: discard a card`)) || others.sort((x, y) => aiKeepValue(P, x) - aiKeepValue(P, y))[0]; pull(P.hand, d); P.gy.push(d); d.discardTurn = G.turn; noteDiscard(P, 1); log(`${P.name} ${you(P) ? 'discard' : 'discards'} ${d.card.name} to cast ${o.card.name}.`); return; }
    }
    if (a.sac) { const f = await chooseSac(P, o, a.sac, o.card.name); if (!f) return; /* the fodder was tapped for mana first: the cost goes unpaid rather than crashing */ G.lastSacMv = f.card.cmc || 0; o.sacMv = G.lastSacMv; G.lastSacPow = Math.max(0, pow(f)); G.lastSacTou = Math.max(0, tou(f)); G.lastSacLegend = /Legendary/.test(f.card.type); fire('sacrificed', { o: f }); log(`${P.name} ${you(P) ? 'sacrifice' : 'sacrifices'} ${f.card.name} to cast ${o.card.name}.`); dieOrLeave(f, 'gy'); }
    if (a.discard && a.orLife) {
        const others = P.hand.filter(x => x !== o);
        const life = !others.length || (P.life > a.orLife && (P.isAI ? P.life > 10 : !(await askYes(P, `${o.card.name}: discard a card? (Cancel = pay ${a.orLife} life instead)`, { card: o.card, yes: 'Discard a card', no: `Pay ${a.orLife} life` }))));
        if (life) { P.life -= a.orLife; log(`${P.name} ${you(P) ? 'pay' : 'pays'} ${a.orLife} life to cast ${o.card.name}.`); return; }
    }
    if (a.discard) { const others = P.hand.filter(x => x !== o).sort((x, y) => aiKeepValue(P, x) - aiKeepValue(P, y)); const d = others.length > 1 && !P.isAI && (window.__DISCARD_UI || !AUTOPLAY) ? ((await pickCard(P, others, `${o.card.name}: discard a card`, { required: true })) || others[0]) : others[0]; if (d) { pull(P.hand, d); noteDiscard(P, 1); P.gy.push(d); d.discardTurn = G.turn; o.costDiscarded = d; log(`${P.name} ${you(P) ? 'discard' : 'discards'} ${d.card.name} to cast ${o.card.name}.`);  } }
    if (a.life) { P.life -= a.life; log(`${P.name} ${you(P) ? 'pay' : 'pays'} ${a.life} life to cast ${o.card.name}.`); }
}
const xMult = o => Rx(o).cost.xn || 1;
function maxX(P, o) {
    let x = maxCount(n => !!planPayment(P, costOf(P, o), extraCost(P, o) + n * xMult(o), null, { convoke: hasConvoke(o) }), payCapFor(P, 'x'));
    if (Rx(o).xBlackOnly) { const b = manaSources(P).filter(s => !s.tapped && manaOf(s) && manaOf(s).colors.includes('B')).reduce((a, s) => a + (manaOf(s).n || 1), 0) + (P.pool || []).filter(c => c[0] === 'B').length; x = Math.min(x, Math.max(0, b - (Rx(o).cost.B || 0))); } // Consume Spirit
    if (Rx(o).xFromTarget && o._tgt && o._tgt.o) x = Math.min(x, o._tgt.o.card.cmc || 0);
    if (Rx(o).xMaxPlayers) x = Math.min(x, G.players.filter(y => !y.out).length); // Open the Way
    return x;
}
function totalCost(P, o) {
    if (Rx(o).freeOnTurn && G.active === P.i) return { ...parseCost('') }; // Discontinuity: costs {2}{U}{U} less during your turn
    const c = { ...costOf(P, o) };
    if (Rx(o).spreeCosts && o.mode !== undefined && o.mode !== null) [].concat(o.mode).forEach(i => { const sc = Rx(o).spreeCosts[i]; if (sc) Object.keys(sc).forEach(k => { if (typeof c[k] === 'number') c[k] += sc[k]; }); }); // Spree: each chosen mode adds its cost
    if (o.assistN && Rx(o).assist) c.generic = Math.max(0, (c.generic || 0) - o.assistN); // Assist: another player pays part of the generic cost
    if (o.sacN && Rx(o).sacReduce) c.generic = Math.max(0, (c.generic || 0) - Rx(o).sacReduce * o.sacN); // Torgaar
    if (o.exileBlueN && Rx(o).exileBlueReduce) c.generic = Math.max(0, (c.generic || 0) - Rx(o).exileBlueReduce * o.exileBlueN); // March of Swirling Mist
    if (Rx(o).escalate && Array.isArray(o.mode) && o.mode.length > 1) Object.keys(Rx(o).escalate).forEach(k => { if (typeof c[k] === 'number') c[k] += Rx(o).escalate[k] * (o.mode.length - 1); }); // Collective Resistance
    if (o.kicked && Rx(o).kicker) { Object.keys(Rx(o).kicker).forEach(k => { if (typeof c[k] === 'number') c[k] += Rx(o).kicker[k]; }); joinHybrid(c, Rx(o).kicker); }
    if (o.svKickG && typeof c.G === 'number') c.G += 1; // Wastescape Battlemage: kicker {G}
    if (o.svKickU) { if (typeof c.generic === 'number') c.generic += 1; if (typeof c.U === 'number') c.U += 1; } // kicker {1}{U}
    if (o.kickN && Rx(o).multikicker) { Object.keys(Rx(o).multikicker).forEach(k => { if (typeof c[k] === 'number') c[k] += Rx(o).multikicker[k] * o.kickN; }); joinHybrid(c, Rx(o).multikicker, o.kickN); }
    if (o.repN) { const rc = repCostOf(P, o); if (rc) { Object.keys(rc).forEach(k => { if (typeof c[k] === 'number') c[k] += rc[k] * o.repN; }); joinHybrid(c, rc, o.repN); } }
    if (o.buyback && Rx(o).buyback) { Object.keys(Rx(o).buyback).forEach(k => { if (typeof c[k] === 'number') c[k] += Rx(o).buyback[k]; }); joinHybrid(c, Rx(o).buyback); }
    return c;
}
function floatExcess(P, plan) {
    if (!plan || !plan._excess || !plan._excess.length) return;
    P.pool = (P.pool || []).concat(plan._excess);
    log(`${P.name} ${you(P) ? 'keep' : 'keeps'} ${plan._excess.map(c => `{${c[0]}}`).join('')} in ${you(P) ? 'your' : 'their'} mana pool (until the step ends).`);
}
function payFor(P, o) {
    const plan = planPayment(P, totalCost(P, o), extraCost(P, o) + (costOf(P, o).x ? (o.xVal || 0) * xMult(o) : 0), null, payOpts(o));
    if (!plan) return false;
    const twoPaid = plan._two || 0; // each {2/W} paid with {W} is one mana less spent
    o.treasureSpent = plan.some(x => x.pool ? /~T/.test(x.color) : (!!x.card && x.token && /\bTreasure\b/.test(x.card.type))); // mana from a Treasure was spent to cast it
    o.manaSpent = costTotal(totalCost(P, o)) + extraCost(P, o) + (costOf(P, o).x ? (o.xVal || 0) * xMult(o) : 0) - twoPaid; // "the amount of mana spent to cast it"
    // Carnelian Orb: its mana gives a Dragon creature spell haste
    if (Rx(o).kind === 'creature' && /\bDragon\b/.test(o.card.type) && plan.some(x => !x.pool && Rx(x).mana && Rx(x).mana.hasteDragon)) o.hasteOnEnter = G.turn;
    o.convokers = plan.filter(x => !x.pool && isCreature(x) && !manaOf(x)); o.convokedN = o.convokers.length;
    // Cavern of Souls / Delighted Halfling: a spell paid with their limited mana can't be countered
    o.noCounter = plan.some(x => (!x.pool && manaOf(x) && manaOf(x).limit && manaOf(x).limit.uncounter && limitOk(x, manaOf(x).limit, payOpts(o)) && !manaOf(x).limit.free.includes(x._payColor)) || (x.pool && x.color.includes(':') && P.uncTags && P.uncTags.has(x.color.split(':')[1])));
    o.colorsSpent = [...new Set(plan.flatMap(x => x.manaMode ? x.out : x.pool ? x.color[0] : (x._payColor || (manaOf(x) && manaOf(x).colors && manaOf(x).colors[0]))).filter(c => 'WUBRG'.includes(c || '-')))]; // the colors of mana actually spent (sunburst, converge)
    { const ph = plan.filter(x => x.phyLife).length; if (ph) { o.manaSpent -= ph; o.phyLifePaid = ph; } else o.phyLifePaid = 0; } // Phyrexian mana paid with life isn't mana spent (Compleated)
    o.greenSpent = plan.filter(x => (x.pool ? x.color[0] === 'G' : (x._payColor === 'G' || (!x._payColor && manaOf(x) && manaOf(x).colors.includes('G'))))).length; // adamant
    o.colorlessSpent = plan.filter(x => (x.pool ? x.color[0] === 'C' : (x._payColor === 'C' || (!x._payColor && manaOf(x) && manaOf(x).colors.length === 1 && manaOf(x).colors[0] === 'C')))).length; // adamant with colorless mana (Desecrate Reality)
    plan.forEach(s => tapSource(P, s));
    floatExcess(P, plan);
    if (typeof manaRiders === 'function') manaRiders(P, o, plan);
    if (o._delve) {
        const gone = P.gy.filter(x => x !== o).sort((a, b) => (a.card.cmc || 0) - (b.card.cmc || 0)).slice(0, o._delve);
        gone.forEach(x => { pull(P.gy, x); P.exile.push(x); });
        log(`${P.name} ${you(P) ? 'exile' : 'exiles'} ${gone.length} card${gone.length === 1 ? '' : 's'} from the graveyard (delve).`);
    }
    return true;
}

// ---- Tapping your own mana (owner's request, 2026-10-06) ----
// Manual (the default): when you cast or activate, you tap the lands and
// other mana sources you want; their mana goes to your mana pool and pays
// the cost (rule 601.2g-h). "Auto-pay the rest" picks for you. Auto mode is
// the old behavior. Mana you tap outside a payment floats until the step ends.
let manaMode = store.get('manaMode', 'manual');
function setManaMode(v) { manaMode = v; store.set('manaMode', v); applyManaMode(); renderGame(); }
function applyManaMode() { document.querySelectorAll('.seg [data-mm]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mm === manaMode))); }
const manual = P => !P.isAI && !AUTOPLAY && (typeof liveManaMode === 'function' ? liveManaMode(P) : manaMode) === 'manual'; // live games: each seat's own choice, shared by both browsers (16b-live.js)
function poolCovers(P, cost, extra, opts) { return !!planPayment(P, cost, extra, null, { ...opts, poolOnly: true }); }
// What the pool still lacks: colored symbols first, then generic
// What is left to pay. A hybrid cost is shown settled the way that needs the least more mana and that your untapped sources can still finish
function stillNeeded(P, cost, extra, opts = {}) {
    const all = costOptions(cost);
    if (all.length < 2) return stillNeededOne(P, cost, extra, opts);
    const can = all.filter(c => planPaymentCore(P, c, extra || 0, opts.exclude || null, opts)), sum = n => Object.values(n).reduce((a, b) => a + b, 0);
    return (can.length ? can : all).map(c => stillNeededOne(P, c, extra, opts)).sort((a, b) => sum(a) - sum(b))[0];
}
function stillNeededOne(P, cost, extra, opts = {}) {
    const pool = (P.pool || []).filter(c => !c.includes(':') || (opts.forType && new RegExp(`\\b(?:${c.split(':')[1]})\\b`).test(opts.forType))).map(c => c[0]);
    const out = { generic: 0, W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 };
    ['W', 'U', 'B', 'R', 'G', 'C'].forEach(c => { for (let i = 0; i < (cost[c] || 0); i++) { const k = pool.indexOf(c); if (k >= 0) pool.splice(k, 1); else out[c]++; } });
    out.generic = Math.max(0, (cost.generic || 0) + (extra || 0) - pool.length);
    return out;
}
function costSymbols(c) {
    const s = (c.generic ? `{${c.generic}}` : '') + ['W', 'U', 'B', 'R', 'G', 'C'].map(k => `{${k}}`.repeat(c[k] || 0)).join('');
    return s || '{0}';
}
function pipsHTML(syms) { return syms.map(c => `<span class="pip ${c[0]}" title="${c[0]}"></span>`).join(''); }
// Can this source help with what's still needed?
function helpsPay(P, o) {
    const m = G.mode;
    if (!m || m.type !== 'pay' || o === m.exclude || !manaSources(P).includes(o)) return false;
    return costOptions(m.cost).some(k => { const need = stillNeededOne(P, k, m.extra, m.opts); return need.generic > 0 || landColorsOf(o).some(c => need[c] > 0); });
}
// Tap one of your mana sources for one color (asks which, when it makes several)
function tapForMana(uid, color) {
    const P = me(), o = onBf(uid);
    closeSheet();
    if (!G || G.over || !o || o.owner !== seatNow() || !manaSources(P).includes(o)) return;
    const m = manaOf(o), cols = landColorsOf(o);
    if (!color && !m.fixed && cols.length > 1) { pickManaColor(o, cols); return; }
    const pick = color || cols[0];
    // A Signet pays its {1} from mana you already have: tap a land first, then the Signet
    let feePaid = [];
    if (m.fee) {
        // Nothing floating? Tap a land for the Signet's {1} first (2026-12-10, owner: Signets "don't show as available mana to tap"): one that makes a single color, one the cost needs least
        for (let guard = 0; guard < m.fee && (P.pool || []).length < m.fee && guard < 4; guard++) {
            const pay0 = G.mode && G.mode.type === 'pay' ? G.mode : null, need0 = pay0 ? stillNeeded(P, pay0.cost, pay0.extra, pay0.opts) : null;
            const fund = manaSources(P).filter(x => x !== o && !manaOf(x).fee && !manaOf(x).only && !manaOf(x).onlyType && !manaOf(x).limit && !manaOf(x).rider && (manaOf(x).fixed ? manaOf(x).n === 1 : landColorsOf(x).length === 1) && (!pay0 || x !== pay0.exclude))
                .sort((a, b) => (need0 ? (need0[landColorsOf(a)[0]] || 0) - (need0[landColorsOf(b)[0]] || 0) : 0) || (/\bLand\b/.test(b.card.type) ? 1 : 0) - (/\bLand\b/.test(a.card.type) ? 1 : 0))[0];
            if (!fund) break;
            tapForMana(fund.uid, landColorsOf(fund)[0]);
            if (!G.mode || G.mode.type !== 'pay') { if (pay0) return; } // the first tap already covered the whole cost
        }
        const have = P.pool || [];
        if (have.length < m.fee) { toast(`${o.card.name} needs {${m.fee}} first: tap a land, then tap it.`); return; }
        for (let k = 0; k < m.fee; k++) { const i = Math.max(0, have.findIndex(c => c[0] === 'C')); feePaid.push(have.splice(i, 1)[0]); }
    }
    const added = m.extra ? [...Array(m.n - m.extra.length).fill(pick), ...m.extra] : m.fixed ? (cols.length === m.n ? cols.slice() : Array(m.n).fill(cols[0])) : Array(m.n).fill(pick);
    const lfree = m.limit ? srcColors(o, {}) : [];
    const tag = m.only ? `:${m.only.split(' or ').map(w => w[0].toUpperCase() + w.slice(1)).join('|')}` : m.onlyType ? `:${m.onlyType}` : m.limit && !lfree.includes(pick) ? `:${limitTag(o)}` : '';
    if (m.limit && m.limit.uncounter && tag) (P.uncTags = P.uncTags || new Set()).add(tag.slice(1));
    const lifeBefore = P.life;
    o._payColor = pick;
    tapSource(P, o);
    const isTr = o.token && /\bTreasure\b/.test(o.card.type); // the '~T' marker follows the mana into the pool, so "mana from a Treasure was spent" can be told (Alchemist's Talent)
    const pool = added.map(c => c + (isTr ? '~T' : '') + (m.rider ? `!${m.rider}` : '') + tag);
    P.pool = (P.pool || []).concat(pool);
    const pay = G.mode && G.mode.type === 'pay' ? G.mode : null;
    if (pay) pay.taps.push({ o, pool, life: lifeBefore - P.life, sac: !onBf(o.uid), fee: feePaid });
    else log(`You tap ${o.card.name} for ${added.map(c => `{${c}}`).join('')} (it stays in your mana pool until the step ends).`);
    if (pay && poolCovers(P, pay.cost, pay.extra, pay.opts)) { pay.done(true); return; }
    renderGame();
}
// Tap every untapped land that makes one color and float the mana (owner's request, 2026-10-20). Lands with a choice of colors are left for you.
function tapAllLands() {
    if (!G || G.over) return;
    const P = me();
    if (!P || P.isAI) return;
    if (G.mode && G.mode.type === 'pay') { toast('Finish paying first.'); return; }
    const lands = manaSources(P).filter(o => /\bLand\b/.test(o.card.type) && !isCreature(o));
    const single = lands.filter(o => { const m = manaOf(o), c = landColorsOf(o); return m.fixed || c.length === 1; });
    const skipped = lands.length - single.length;
    if (!single.length) { toast(lands.length ? 'Those lands make a choice of colors: tap them yourself.' : 'No untapped lands.'); return; }
    single.forEach(o => tapForMana(o.uid, landColorsOf(o)[0]));
    if (skipped) toast(`${skipped} land${skipped === 1 ? '' : 's'} with a choice of colors left untapped.`);
    renderGame();
}
function pickManaColor(o, cols) {
    const NAMES = { W: 'White', U: 'Blue', B: 'Black', R: 'Red', G: 'Green', C: 'Colorless' };
    const pay = G.mode && G.mode.type === 'pay' ? G.mode : null;
    const need = pay ? stillNeeded(me(), pay.cost, pay.extra, pay.opts) : null;
    showModal(`<h2>Tap ${esc(o.card.name)} for…</h2><div class="row" style="justify-content:center; gap:8px; flex-wrap:wrap;">${cols.map(c => `<button class="btn${need && need[c] ? ' primary' : ''}" onclick="closeModal(); tapForMana(${o.uid}, '${c}')"><span class="pip ${c}"></span> ${NAMES[c]}</button>`).join('')}</div>
        ${need ? `<p class="note" style="text-align:center;">Still needed: ${esc(costSymbols(need))}</p>` : ''}<div class="row" style="justify-content:center; margin-top:10px;"><button class="btn" onclick="closeModal()">Cancel</button></div>`);
}
// Wait for the player to tap enough mana. Resolves true to go on (the
// pool then pays first), false if they cancel (their taps are undone).
function humanPay(P, cost, extra, opts, label) {
    if (!manual(P) || poolCovers(P, cost, extra, opts)) return Promise.resolve(true);
    if (!planPayment(P, cost, extra, opts.exclude || null, opts)) return Promise.resolve(true); // the payment step reports it
    const prev = G.mode;
    return new Promise(resolve => {
        G.mode = { type: 'pay', who: P.i, cost, extra: extra || 0, opts, label, exclude: opts.exclude || null, taps: [], done: ok => { if (G.mode && G.mode.type === 'pay') G.mode = prev; renderGame(); resolve(ok); } };
        renderGame();
    });
}
function autoPayRest() { const m = G.mode; if (m && m.type === 'pay') m.done(true); }
function cancelPay() {
    const m = G.mode, P = me();
    if (!m || m.type !== 'pay') return;
    [...m.taps].reverse().forEach(t => { // newest first: a Signet's fee came out of an earlier tap's mana, so it goes back before that tap is undone
        if (t.sac) return; // a sacrificed source can't come back; its mana stays in your pool
        t.pool.forEach(c => { const i = P.pool.indexOf(c); if (i >= 0) P.pool.splice(i, 1); });
        (t.fee || []).forEach(c => P.pool.push(c));
        if (onBf(t.o.uid)) t.o.tapped = false;
        (t.untap || []).forEach(x => { if (onBf(x.uid)) x.tapped = false; }); // other permanents tapped for the mana (Hazel of the Rootbloom's tokens)
        P.life += t.life;
        if (t.undo) t.undo(); // a counter or energy that paid for the mana
    });
    m.done(false);
}

// ---- Timing ----
const MAIN = ['main1', 'main2'];
function canCastNow(P, o) {
    const r = Rx(o);
    if (G.over || r.support === 'none' || r.kind === 'land') return false;
    if (gyTargetMissing(P, r.spell, o)) return false;
    if (r.castCond && !condOk(r.castCond, P, o)) return false; // "Cast this spell only ..." (Defiant Stand, Feast of Blood)
    if (preconCantCast(P)) return false; // Angelic Arbiter
    if (G.active !== P.i && allPerms().some(x => Rx(x).dosan && !lostAbilities(x))) return false; // Dosan the Falling Leaf: spells only during their controller's own turn
    // Silence and friends; Grand Abolisher-style "your opponents can't cast spells during your turn"
    if (P.noMoreSpellsTurn === G.turn) return false; // Conduit of Worlds
    if (r.kind === 'creature' && P.bf.some(x => Rx(x).noCreatureSpells && !lostAbilities(x))) return false; // Grid Monitor
    if ((G.castBy || Z())[P.i] >= 1 && allPerms().some(x => Rx(x).ruleOfLaw && !lostAbilities(x))) return false; // Rule of Law
    if (P.skip && P.skip.turn === G.turn && P.skip.what === 'main' && G.active === P.i && MAIN.includes(G.phase) && r.kind !== 'instant' && !r.flash) return false; // Fatespinner
    if (r.suspend && !o.card.cost && !o.suspendCast) return false; // Ancestral Vision: no mana cost, so it can only be suspended
    const emry = P.gy.includes(o) && o.gyCastTurn === G.turn;
    if (P.silenced && P.silenced.turn === G.turn && (!P.silenced.noncreature || r.kind !== 'creature')) return false;
    if (G.active !== P.i && G.players[G.active].bf.some(x => Rx(x).noCastOnMyTurn && !lostAbilities(x))) return false;
    if (!P.hand.includes(o) && foes(P).some(F => F.bf.some(x => Rx(x).handOnly && !lostAbilities(x)))) return false;
    const flash = !!r.flash || P.flashTurn === G.turn || (P.svSorceryFlash && r.kind === 'sorcery') || P.bf.some(x => Rx(x).svFlashCreatures && !lostAbilities(x) && r.kind === 'creature') || (P.flashNext && P.flashNext.turn === G.turn && !!P.flashNext.type && hasType(o, P.flashNext.type)) || (r.slFlashPhoto && P.bf.some(x => x.owner === P.i)) || P.bf.some(x => !lostAbilities(x) && ((Rx(x).flashCond && condOk(Rx(x).flashCond, P, x)) || Rx(x).flashAll || (Rx(x).flashSpec && cmdFlashOk(x, o, P)) || (Rx(x).flashTypes && Rx(x).flashTypes.some(ty => new RegExp(`\\b${ty}\\b`).test(o.card.type))) || (Rx(x).svFlashColorless && (o.card.colors || []).length === 0 && Rx(o).kind !== 'land') || (Rx(x).slRadagast && P.slCreatureCastTurn !== G.turn && /\bCreature\b/.test(o.card.type)) || (Rx(x).svFlashNonCreature && !/\bCreature\b/.test(o.card.type) && Rx(o).kind !== 'land')));
    const fromTop = ((r.kind === 'creature' || (r.kind === 'artifact' && typeof t2cZefOk === 'function' && t2cZefOk(P, o)) || (r.kind === 'enchantment' && typeof slHothouseOn === 'function' && slHothouseOn(P))) && P.library[P.library.length - 1] === o && topCastOk(P, o)) || pitTop(P) === o || (typeof svForgeOk === 'function' && svForgeOk(P, o)) || (typeof afGaleaOk === 'function' && afGaleaOk(P, o));
    if (o.castAs && !castAsOk(P, o, o.castAs)) return false;
    if (o.castAs === 'madness') return true;
    if (o.castAs === 'sneak') return G.active === P.i && G.phase === 'afterBlocks' && !G.stack.length && G.priority === null;
    if (o.plotTurn && o.plotTurn >= G.turn && P.exile.includes(o)) return false; // plot: a later turn
    const otherZone = (['blitz', 'disturb', 'retrace', 'beam', 'scScourge', 'k4Flash', 'k4Helbrute', 'fdWurm'].includes(o.castAs) && P.gy.includes(o)) || o.castAs === 'goCoram' || o.castAs === 'escape' || (P.exile.includes(o) && o.warpedTurn && o.warpedTurn < G.turn);
    if (!fromTop && !emry && !otherZone && !P.hand.includes(o) && !P.command.includes(o) && !(P.gy.includes(o) && (r.flashback || mayhemOk(P, o) || gyCastOk(P, o) || (gyCastOf(o) && P.life > gyCastOf(o).life && P.hand.length >= gyCastOf(o).discard))) && !(P.exile.includes(o) && (o.playUntil >= G.turn || (o.advReady && o.card === o.front) || (o.foretoldTurn && o.foretoldTurn < G.turn && r.foretell)))) return false;
    // While something is on the stack, only the player holding priority can
    // cast, and only instant-speed spells (CR 117.1a, 307.1).
    if (G.stack.length || G.priority !== null) return (r.kind === 'instant' || flash) && G.priority === P.i;
    if (r.kind === 'instant' || flash || (r.kind === 'sorcery' && P.bf.some(x => Rx(x).sorceryFlash && !lostAbilities(x)))) { // Hypersonic Dragon: sorceries as though they had flash
        if (G.active === P.i) return [...MAIN, 'afterBlocks'].includes(G.phase);
        return G.phase === 'declareBlocks';
    }
    return G.active === P.i && MAIN.includes(G.phase);
}
function landLimit(P) { if (P.skip && P.skip.turn === G.turn && P.skip.what === 'main') return 0; return 1 + P.bf.reduce((a, x) => a + (Rx(x).extraLand || 0), 0) + allPerms().reduce((a, x) => a + (Rx(x).extraLandAll || 0), 0) + (P.extraLandTurn === G.turn ? P.extraLandN || 1 : 0); }
function canPlayLand(P, o) { return Rx(o).kind === 'land' && G.active === P.i && MAIN.includes(G.phase) && P.landsPlayed < landLimit(P) && (P.hand.includes(o) || (P.exile.includes(o) && (o.playUntil >= G.turn || (o.advReady && o.card === o.front))) || extraLandZones(P).includes(o)) && !G.over; }
// Crucible of Worlds (lands from your graveyard), Courser-style (lands from the top of your library)
function extraLandZones(P) {
    const out = [];
    if (P.bf.some(x => Rx(x).landsFromGy && !lostAbilities(x))) out.push(...P.gy.filter(x => Rx(x).kind === 'land'));
    else if (serraHere(P)) out.push(...P.gy.filter(x => Rx(x).kind === 'land')); // Serra Paragon
    const top = P.library[P.library.length - 1];
    if (top && Rx(top).kind === 'land' && P.bf.some(x => Rx(x).landsFromTop && !lostAbilities(x))) out.push(top);
    return out;
}

// ---- Targets ----
const TARGETED = ['any', 'creature', 'player', 'spell', 'perm', 'spellOrCreature', 'spellOrPerm', 'myCreatureAbility']; // a kind missing here gets no target at all (Sink into Stupor, 2026-12-28)
function needsTarget(e) { return TARGETED.includes(e.target); }
function firstTargetEffect(o) {
    const r = Rx(o);
    if (r.isAura && r.auraTarget) return { t: 'aura', target: 'perm', filter: r.auraTarget, good: !r.buffBad, mine: false };
    if (r.isAura && r.auraLand) return { t: 'aura', target: 'perm', filter: 'land', good: !r.landBecomes && !r.trig.some(x => x.ev === 'tapped'), mine: false };
    if (r.isAura) return { t: 'aura', target: 'creature', good: !r.buffBad && (r.buff.p + r.buff.q) >= 0, mine: !!r.auraMine };
    if (o.castAs === 'bestow' && r.bestow) return { t: 'aura', target: 'creature', good: !r.buffLose };
    return spellEffects(o).find(needsTarget) || null;
}
// Protection (702.16): can't be targeted, blocked, damaged or enchanted by what it's protected from
function cmdrIdentity(P) { const cs = [...P.command, ...allPerms()].filter(x => x.isCommander && x.owner === P.i); return [...new Set(cs.flatMap(c => c.card.ci || c.card.colors || []))]; }
function protFrom(o, src) {
    if (!o || !src || !src.card || !o.card) return false;
    if (Rx(o).mirrorPro && o.imprinted && !lostAbilities(o) && ['Artifact', 'Creature', 'Enchantment', 'Instant', 'Land', 'Planeswalker', 'Sorcery', 'Battle'].some(k => new RegExp(`\\b${k}\\b`).test(o.imprinted.card.type) && new RegExp(`\\b${k}\\b`).test(src.card.type))) return true;
    const cols = src.card.colors || [];
    if (G && cols.length && attachmentsOf(o.uid).some(a => Rx(a).protChosen && a.chosenColor && cols.includes(a.chosenColor))) return true; // Flickering Ward
    if ((Rx(o).proTypes || []).some(t => hasType(src, t)) && !lostAbilities(o)) return true;
    if (G && cols.length && attachmentsOf(o.uid).some(a => Rx(a).plateProt) && cols.some(c => !cmdrIdentity(G.players[o.owner]).includes(c))) return true;
    return (has(o, 'pro:everything')) || cols.some(c => has(o, `pro:${c}`)) || (cols.length > 1 && has(o, 'pro:multicolored'))
        || (has(o, 'pro:creatures') && /Creature/.test(src.card.type)) || (has(o, 'pro:artifacts') && /Artifact/.test(src.card.type));
}
function validTargets(P, e, src) {
    const out = [];
    const creatures = allPerms().filter(isCreature).filter(c => !has(c, 'shroud') && !(has(c, 'hexproof') && c.owner !== P.i) && !protFrom(c, src));
    if (e.target === 'any' || e.target === 'creature') out.push(...creatures.filter(o => (!e.mine || o.owner === P.i) && !(e.theirs && o.owner === P.i) && !(e.notSelf && o === src) && (!e.only || permMatches(o, e.only, P)) && (!e.powLtSrc || pow(o) < pow(src)) && (!e.withCounters || o.counters > 0) && (!e.unenchanted || !attachmentsOf(o.uid).some(a => /\bAura\b/.test(a.card.type)))).map(o => ({ o })));
    if (e.target === 'any') out.push(...allPerms().filter(o => isPlaneswalker(o) && !has(o, 'shroud') && !(has(o, 'hexproof') && o.owner !== P.i) && !protFrom(o, src)).map(o => ({ o })));
    if (e.target === 'perm') out.push(...allPerms().filter(o => !(e.notSelf && o === src) && (!e.mine || o.owner === P.i) && !(e.theirs && o.owner === P.i) && permMatches(o, e.filter, P) && !has(o, 'shroud') && !(has(o, 'hexproof') && o.owner !== P.i) && !protFrom(o, src)).map(o => ({ o })));
    if (e.target === 'spellOrPerm') { out.push(...allPerms().filter(o => !/\bLand\b/.test(o.card.type) && !has(o, 'shroud') && !(has(o, 'hexproof') && o.owner !== P.i) && !(e.theirs && o.owner === P.i)).map(o => ({ o }))); out.push(...G.stack.filter(it => it.kind === 'spell' && !(e.theirs && it.P === P)).map(item => ({ item }))); } // Commit, Sink into Stupor
    if (e.target === 'myCreatureAbility') out.push(...G.stack.filter(it => it.kind === 'trigger' && !it.copy && it.P === P && it.o && onBf(it.o.uid) && isCreature(it.o)).map(item => ({ item }))); // Echo, Perceptive Prodigy
    if (e.target === 'spellOrCreature') { out.push(...creatures.map(o => ({ o }))); out.push(...G.stack.filter(it => it.kind === 'spell').map(item => ({ item }))); }
    if (e.target === 'any' || e.target === 'player') out.push(...G.players.filter(p => !p.out && !(p.protAll && G.turn < p.protAll) && !(e.oppOnly && p === P) && !(p !== P && p.bf.some(a => Rx(a).playerHexproof && !lostAbilities(a))) && !(p !== P && p.hexTurn === G.turn)).map(p => ({ p })));
    if (e.target === 'spell') out.push(...G.stack.filter(it => stackMatches(it, e.filter) && !(e.filter === 'notMine' && it.P === P) && !(e.filter === 'oppInstSorc' && it.P === P) && !(e.filter === 'myInstSorc' && it.P !== P) && !(e.filter === 'targetsMine' && !(it.target && it.target.o && it.target.o.owner === P.i))).map(item => ({ item })));
    return out;
}
function stackMatches(it, filter) {
    if (filter === 'artifactAbility') return it.kind === 'trigger' && !!it.ability && !!it.o && /Artifact/.test(it.o.card.type);
    if (filter === 'ability') return it.kind === 'trigger';
    if (filter === 'spellOrAbility') return it.kind === 'trigger' || it.kind === 'spell';
    if (/^small\d+$/.test(filter)) { const n = +filter.slice(5); return it.kind === 'spell' && Rx(it.o).kind === 'creature' && (Number(it.o.card.power) <= n || Number(it.o.card.toughness) <= n); }
    if (/^mv<=\d+$/.test(filter)) return it.kind === 'spell' && (it.o.card.cmc || 0) <= +filter.slice(4);
    if (filter === 'instant') return it.kind === 'spell' && Rx(it.o).kind === 'instant';
    if (filter === 'sorcery') return it.kind === 'spell' && Rx(it.o).kind === 'sorcery';
    if (filter === 'creature or sorcery') return it.kind === 'spell' && (Rx(it.o).kind === 'creature' || Rx(it.o).kind === 'sorcery');
    if (filter === 'targetsCreature') return it.kind === 'spell' && !!it.target && !!it.target.o && isCreature(it.target.o);
    if (/^mv=\d+$/.test(filter)) return it.kind === 'spell' && (it.o.card.cmc || 0) === +filter.slice(3);
    if (filter === 'creature or planeswalker') return it.kind === 'spell' && (Rx(it.o).kind === 'creature' || Rx(it.o).kind === 'planeswalker');
    if (filter === 'oppInstSorc' || filter === 'myInstSorc') return it.kind === 'spell' && ['instant', 'sorcery'].includes(Rx(it.o).kind);
    if (filter === 'notMine' || filter === 'targetsMine') return it.kind === 'spell';
    if (filter === 'enchantment, instant, or sorcery') return it.kind === 'spell' && (/Enchantment/.test(it.o.card.type) || ['instant', 'sorcery'].includes(Rx(it.o).kind));
    if (COLOR_WORDS[filter]) return it.kind === 'spell' && (it.o.card.colors || []).includes(COLOR_WORDS[filter]);
    { const cm = filter.match(/^(white|blue|black|red|green) or (white|blue|black|red|green)$/); if (cm) return it.kind === 'spell' && [cm[1], cm[2]].some(c => (it.o.card.colors || []).includes(COLOR_WORDS[c])); } // Flashfreeze
    if (it.kind !== 'spell') return false;
    // by card type, so an artifact creature spell is an artifact spell
    if (filter === 'artifact') return /\bArtifact\b/.test(it.o.card.type);
    if (filter === 'artifact or enchantment') return /\b(Artifact|Enchantment)\b/.test(it.o.card.type);
    const k = Rx(it.o).kind;
    return filter === 'any' || (filter === 'creature' && k === 'creature') || (filter === 'noncreature' && k !== 'creature')
        || (filter === 'instant or sorcery' && (k === 'instant' || k === 'sorcery'));
}
function sameTarget(a, b) {
    if (!a || !b) return false;
    if (a.item) return !!b.item && a.item.id === b.item.id;
    return a.o ? !!b.o && a.o.uid === b.o.uid : !!b.p && a.p.i === b.p.i;
}
// A target is still legal if it's still there (CR 608.2b): a permanent on
// the battlefield, a spell or ability on the stack, a player in the game.
function targetStillOk(t, item) {
    if (t.p) return true; if (t.item) return G.stack.includes(t.item); if (t.stale || !onBf(t.o.uid)) return false;
    // Rule 608.2b: a target that has become illegal (hexproof, shroud or protection gained in response, e.g. Overprotect on the target of Swords) makes the spell or ability fizzle
    if (item && item.P && !item.noRecheck) { const o = t.o, src = item.o; if (has(o, 'shroud') || (has(o, 'hexproof') && !G.players[item.P.i].bf.includes(o)) || (src && src.card && protFrom(o, src))) return false; }
    return true;
}

// A target the computer has to choose although none is worth it: a harmful effect goes on somebody else's permanent (the cheapest of its own only when there is nothing else),
// a helpful one on its own (2026-12-25: it used to take the first legal target, often its own best creature)
function aiForcedTarget(P, e, valid) {
    const seat = v => (v.o ? v.o.owner : v.p ? v.p.i : v.item && v.item.P ? v.item.P.i : -1), good = !!e.good || ['counters', 'untap', 'regrow', 'aura'].includes(e.t) && !(e.t === 'aura' && !e.good);
    const want = valid.filter(v => (seat(v) === P.i) === good);
    if (want.length) return want[0];
    return valid.slice().sort((a, b) => (a.o ? permValue(a.o) : 0) - (b.o ? permValue(b.o) : 0))[0];
}
function chooseTarget(P, e, source, cancelable, exclude = []) {
    const valid = validTargets(P, e, source).filter(v => !exclude.some(x => sameTarget(x, v)));
    if (!valid.length) return Promise.resolve(null);
    if (P.isAI) return Promise.resolve(aiPickTarget(P, e, source, valid) || (cancelable ? null : aiForcedTarget(P, e, valid)));
    if (e.tp && e.oppOnly && valid.length === 1) return Promise.resolve(valid[0]); // "target opponent" with one opponent left: nothing to ask
    return new Promise(resolve => {
        G.mode = { type: 'target', who: P.i, e, source, valid, cancelable, resolve };
        renderGame();
    });
}
function pickTarget(t) {
    const m = G.mode;
    if (!m || m.type !== 'target') return;
    if (!m.valid.some(v => sameTarget(v, t))) { toast('That isn\'t a legal target.'); return; }
    G.mode = null;
    m.resolve(t);
}
function cancelTarget() {
    const m = G.mode;
    if (!m || m.type !== 'target' || !m.cancelable) return;
    G.mode = null;
    m.resolve(null);
    renderGame();
}

// ---- Casting and playing ----
// "You may have ~ enter as a copy of ..." (707.2, 707.9b-c: the exceptions are part of the copy)
function cloneMatches(x, what, P) {
    const art = /\bArtifact\b/.test(x.card.type), cre = isCreature(x);
    if (what === 'equipment') return /\bEquipment\b/.test(x.card.type); // Masterwork of Ingenuity
    if (what === 'artifact or creature') return art || cre;
    if (what === 'artifact') return art;
    if (what === 'creature') return cre;
    if (what === 'land') return /\bLand\b/.test(x.card.type);
    if (what === 'creature you control') return cre && x.owner === P.i;
    if (what === 'creature or planeswalker you control') return (cre || isPlaneswalker(x)) && x.owner === P.i;
    if (what === 'nonland permanent') return !/\bLand\b/.test(x.card.type);
    if (what === 'creature you control with power 4 or greater') return cre && x.owner === P.i && pow(x) >= 4;
    return false;
}
async function enterAsCopy(P, o, cl) {
    const pool = allPerms().filter(x => x !== o && cloneMatches(x, cl.what, P));
    if (!pool.length) return;
    const best = pool.slice().sort((a, b) => permValue(b) - permValue(a))[0];
    const pick = P.isAI ? (best.owner !== P.i || !/\bLegendary\b/.test(best.card.type) || cl.notLegendary ? best : pool.find(x => x.owner !== P.i || !/\bLegendary\b/.test(x.card.type)) || null) : await pickCard(P, pool, `${o.card.name}: enter as a copy of ${/^[aeiou]/.test(cl.what) ? 'an' : 'a'} ${cl.what}, or skip`);
    if (!pick) return;
    let type = pick.card.type;
    if (cl.addType && !new RegExp(`\\b${cl.addType}\\b`).test(type)) type = type.replace(/^(Legendary )?/, `$1${cl.addType} `);
    if (cl.notLegendary) type = type.replace(/\bLegendary /, '');
    if (cl.addSub) { const subs = cl.addSub.split(' ').filter(w => !new RegExp(`\\b${w}\\b`).test(type)); if (subs.length) type = /\u2014/.test(type) ? `${type} ${subs.join(' ')}` : `${type} \u2014 ${subs.join(' ')}`; }
    let text = pick.card.text;
    if (cl.addText) { const add = cl.addText(pick.card.name, pick.card); if (add) text = `${text || ''}\n${add}`.trim(); }
    if (cl.vanishing && !/\bVanishing\b/i.test(pick.card.text || '')) { text = `${text || ''}\nVanishing 3`.trim(); o.ctr.time = 3; }
    o.copyOf = o.card;
    o.card = { ...(pick.copyOf ? pick.card : pick.card), id: `${pick.card.id}-copy${uidSeq}`, type, text, ...(cl.keepColor ? { colors: o.copyOf.colors } : {}) }; // Vesuvan Doppelganger keeps its own color
    if (typeof banterCopy === 'function') banterCopy(P, pick);
    if (cl.plusOne && isCreature(o)) addEtbCounters(o, 1);
    if (cl.copyCounters) { o.counters += Math.max(0, pick.counters); Object.keys(pick.ctr || {}).forEach(k => { if (k !== 'loyalty' && pick.ctr[k] > 0) o.ctr[k] = (o.ctr[k] || 0) + pick.ctr[k]; }); } // Dominion Saboteur
    if (Rx(o).kind === 'planeswalker') { o.ctr.loyalty = (Number(o.card.loyalty) || 0) + (cl.plusOne ? 1 : 0) + (typeof cmOathPlus === 'function' ? cmOathPlus(o) : 0); o.pwReady = true; }
    if (cl.tapped) o.tapped = true;
    log(`${o.copyOf.name} enters as a copy of ${pick.card.name}${cl.addType ? ` (also an ${cl.addType.toLowerCase()})` : ''}${cl.notLegendary ? ', not legendary' : ''}${cl.plusOne && isCreature(o) ? ', with an extra +1/+1 counter' : ''} (rule 707.9).`);
}
// "As ~ enters, choose a color": the color most of your cards are (Thriving lands: other than their own)
function pickChosenColor(P, not) {
    const cnt = {};
    [...P.bf, ...P.hand, ...P.library].forEach(x => (x.card.colors || []).forEach(c => { if (c !== not) cnt[c] = (cnt[c] || 0) + 1; }));
    return Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0] || COLORS.find(c => c !== not);
}
async function chooseColorFor(P, o, not) {
    if (P.isAI || (AUTOPLAY && !window.__PICK_UI)) return pickChosenColor(P, not);
    const cols = COLORS.filter(c => c !== not);
    const i = await pickMode(P, cols.map(() => []), { card: { ...o.card, text: cols.map(c => `• ${COLOR_NAMES[c]}`).join('\n') } });
    return cols[i >= 0 && i < cols.length ? i : 0] || pickChosenColor(P, not);
}
async function chooseTypeFor(P, o) {
    if (P.isAI || (AUTOPLAY && !window.__PICK_UI)) return commonType(P);
    const cnt = {};
    [...P.bf, ...P.hand, ...P.library, ...(P.command || [])].filter(x => /Creature/.test(x.card.type)).forEach(x => ((x.card.type.split('—')[1] || '').trim().split(/\s+/)).filter(Boolean).forEach(t => { cnt[t] = (cnt[t] || 0) + 1; }));
    const types = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a]).slice(0, 10);
    if (!types.length) types.push('Human', 'Wizard', 'Elf', 'Goblin', 'Soldier', 'Dragon', 'Warrior', 'Zombie');
    const i = await pickMode(P, types.map(() => []), { card: { ...o.card, text: types.map(t => `• ${t}`).join('\n') } });
    return types[i >= 0 && i < types.length ? i : 0] || commonType(P);
}
async function chooseCardTypeFor(P, o) {
    if (P.isAI || (AUTOPLAY && !window.__PICK_UI)) return commonCardType(P);
    const types = ['Creature', 'Artifact', 'Enchantment', 'Instant', 'Sorcery', 'Planeswalker', 'Land', 'Battle'];
    const i = await pickMode(P, types.map(() => []), { card: { ...o.card, text: types.map(t => `• ${t}`).join('\n') } });
    return types[i >= 0 && i < types.length ? i : 0] || commonCardType(P);
}
// Does a land enter tapped? (reads R.entersTapped, entersTappedUnlessLands and the "unless ..." descriptor from parseTappedUnless)
function permHasTerms(x, words) {
    const t = (x.card.type || '').toLowerCase(), cols = x.card.colors || [];
    const C = { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' };
    return words.every(w => C[w] ? cols.includes(C[w]) : w === 'colorless' ? !cols.length : t.includes(w));
}
function landTappedOnEntry(P, o) {
    const R = Rx(o);
    if (R.entersTapped) return true;
    const isLand = x => /\bLand\b/.test(x.card.type);
    if (R.entersTappedUnlessLands && P.bf.filter(isLand).length < R.entersTappedUnlessLands) return true;
    const d = R.tappedUnless;
    if (!d) return false;
    const living = G.players.filter(X => !X.out);
    if (d.min !== undefined) return P.bf.filter(x => d.of.some(w => permHasTerms(x, w))).length < d.min;
    if (d.max !== undefined) return P.bf.filter(x => d.of.some(w => permHasTerms(x, w))).length > d.max;
    if (d.has) return !P.bf.some(x => d.has.some(w => permHasTerms(x, w)));
    if (d.anyLife) return !living.some(X => X.life <= d.anyLife);
    if (d.opps) return living.length - 1 < d.opps;
    if (d.oppLands) return living.filter(X => X !== P).reduce((n, X) => n + X.bf.filter(isLand).length, 0) < d.oppLands; // all opponents' lands together (Turbulent lands, player report 2026-12-28)
    if (d.earlyTurn) return Math.ceil(G.turn / Math.max(1, living.length)) > d.earlyTurn;
    return false;
}
async function playLand(P, o) {
    const fromExile = P.exile.includes(o);
    if (fromExile) fire('playedFromExile', { P, o });
    const viaParagon = P.gy.includes(o) && !P.bf.some(x => Rx(x).landsFromGy && !lostAbilities(x)) && serraHere(P);
    removeFromZones(o);
    if (fromExile && o.playDmg) { const n = o.playDmg; delete o.playDmg; G.players.forEach(X => damage(X, n, onBf(o.playDmgSrc) || o)); log(`${o.card.name} was played from exile: ${n} damage to each player.`); }
    P.landsPlayed++;
    resetObj(o);
    if (viaParagon) { P.paragonTurn = G.turn; o.paragonExile = true; log(`${o.card.name} was played from the graveyard (Serra Paragon).`); }
    o.tapped = landTappedOnEntry(P, o);
    const rv = Rx(o).revealTypes;
    if (rv) { const show = P.hand.find(h => rv.some(t => new RegExp(`\\b${t}\\b`).test(h.card.type))); o.tapped = !show && !(Rx(o).revealOrControl && P.bf.some(x => permHasTerms(x, [Rx(o).revealOrControl.toLowerCase()]))); if (show) log(`${P.name} ${you(P) ? 'reveal' : 'reveals'} ${show.card.name}.`); }
    const sl = Rx(o).shockLife;
    if (sl) {
        let pay = false;
        if (P.life > sl) {
            if (P.isAI) { const lands = P.bf.filter(x => Rx(x).kind === 'land').length + 1; pay = P.life > sl + 4 && P.hand.some(h => Rx(h).kind !== 'land' && Rx(h).support !== 'none' && (h.card.cmc || 0) === lands); }
            else pay = await askYes(P, `${o.card.name}: pay ${sl} life so it enters untapped? (Cancel = it enters tapped.)`, { card: o.card });
        }
        if (pay) { P.life -= sl; log(`${P.name} ${you(P) ? 'pay' : 'pays'} ${sl} life for ${o.card.name}.`); } else o.tapped = true;
    }
    if (Rx(o).chooseColor) { o.chosenColor = await chooseColorFor(P, o, Rx(o).chooseColorNot); log(`${o.card.name}: chosen color ${COLOR_NAMES[o.chosenColor]}.`); }
    if (Rx(o).chooseType) { o.chosenType = await chooseTypeFor(P, o); log(`${o.card.name}: chosen creature type ${o.chosenType}.`); }
    if (o.tapped && landsUntappedFor(P)) o.tapped = false;
    const cl = Rx(o).clone;
    if (cl && cl.what === 'land') { const was = o.card.name; await enterAsCopy(P, o, cl); if (o.copyOf && cl.tapped) o.tapped = true; if (o.copyOf) log(`(${was} entered as ${o.card.name}.)`); }
    P.bf.push(o);
    log(`${P.name} ${you(P) ? 'play' : 'plays'} ${o.card.name}${o.tapped ? ' (tapped)' : ''}.`);
    fire('landPlayed', { P, o }); // Shanid: playing a legendary land
    fire('landfall', { o });
}

// ---- The stack (CR 405) ----
// Casting puts a spell on the stack (601.2); "when this enters" abilities
// trigger and go on the stack too (603.3), with their targets chosen then
// (603.3d). After something goes on the stack, the other player gets the
// chance to respond (117.3c-117.4, simplified: the player who acted passes).
// When both pass, the top item resolves (608.1); a spell or ability whose
// target is gone doesn't resolve (608.2b). Lands, combat damage and
// state-based actions don't use the stack (305.1, 510, 704.3).
let stackSeq = 1;

function webSlingFodder(P) { return P.bf.filter(x => isCreature(x) && x.tapped).sort((a, b) => (Rx(b).etb.length - Rx(a).etb.length) || (a.card.cmc - b.card.cmc))[0] || null; }
async function humanWebSling(uid) {
    const o = findObj(uid);
    if (!o || !Rx(o).webSling) return;
    if (!webSlingFodder(me())) { closeSheet(); toast('Web-slinging needs a tapped creature you control to return.'); return; }
    o.webSlinging = true;
    if (!canPay(me(), o)) { o.webSlinging = false; closeSheet(); toast('Not enough mana.'); return; }
    await humanCast(uid);
    if (me().hand.includes(o)) o.webSlinging = false;
}
async function castSpell(P, o, presetTarget) {
    o._tgt = presetTarget;
    if (o.teamworked) { const crew = teamworkCrew(P, o); if (crew) { crew.forEach(c => { c.tapped = true; }); log(`${P.name} ${you(P) ? 'tap' : 'taps'} ${crew.map(c => c.card.name).join(', ')} for teamwork.`); } else o.teamworked = false; }
    o.castFromHand = P.hand.includes(o) ? G.turn : 0;
    const fromCommand = P.command.includes(o);
    const fromExile = P.exile.includes(o);
    if (P.flashNext && P.flashNext.turn === G.turn && P.flashNext.type && hasType(o, P.flashNext.type)) P.flashNext = null; // Progenitor's Icon
    if (fromExile) fire('playedFromExile', { P, o });
    const paragon = P.gy.includes(o) && serraOk(P, o) && !Rx(o).flashback && !(Rx(o).gyCastIf && P.bf.some(x => hasType(x, Rx(o).gyCastIf)));
    if (paragon) P.paragonTurn = G.turn;
    const gyCast = P.gy.includes(o) && !!gyCastOf(o) && !Rx(o).flashback;
    const flashback = P.gy.includes(o) && !gyCast && !(Rx(o).gyCastIf && !Rx(o).flashback);
    if (o.webSlinging && !webSlingFodder(P)) o.webSlinging = false;
    const castAs = o.castAs && castAsOk(P, o, o.castAs) ? o.castAs : null;
    const pitCast = P.library.includes(o) && pitTop(P) === o && !(Rx(o).kind === 'creature' && topCastOk(P, o));
    if (P.library.includes(o) && Rx(o).kind === 'creature' && topCastOk(P, o) && P.bf.some(x => { const c = Rx(x).castTopCreatures; return c && c.haste && !lostAbilities(x); })) o.hasteOnEnter = G.turn; // Thundermane Dragon
    const harmonizeBy = flashback && Rx(o).harmonize ? harmonizeCreature(P) : null;
    if (!payFor(P, o)) { o._tgt = null; return false; }
    if (harmonizeBy) { harmonizeBy.tapped = true; fire('tapped', { o: harmonizeBy }); log(`${P.name} ${you(P) ? 'tap' : 'taps'} ${harmonizeBy.card.name} to help pay for ${o.card.name} (harmonize).`); }
    o.castAs = null;
    if (o.assist && o.assist.length && typeof frAssistPay === 'function') frAssistPay(P, o);
    if (o.plotTurn) { delete o.plotTurn; o.freeCast = false; o.playUntil = 0; }
    if (castAs === 'disturb') { o.card = o.front.back; o.disturbed = true; log(`${P.name} ${you(P) ? 'cast' : 'casts'} ${o.card.name} with disturb.`); }
    if (castAs === 'mtmte') { o.card = o.front.back; log(`${P.name} ${you(P) ? 'cast' : 'casts'} ${o.card.name} converted (More Than Meets the Eye).`); }
    if (castAs === 'retrace') { const lands = P.hand.filter(x => Rx(x).kind === 'land'); const d = P.isAI ? lands.sort((a, b) => aiKeepValue(P, a) - aiKeepValue(P, b))[0] : await pickCard(P, lands, `${o.card.name}: discard a land card (retrace)`, { required: true }); if (d) { pull(P.hand, d); P.gy.push(d); d.discardTurn = G.turn; log(`${P.name} ${you(P) ? 'discard' : 'discards'} ${d.card.name} (retrace).`); } }
    if (castAs === 'beam') await beamReturn(P, o);
    if (castAs === 'sneak') await frSneakReturn(P, o);
    // Torgaar: sacrifice the creatures that paid for the discount; March of Swirling Mist: exile the blue cards that paid for it
    if (o.sacList && o.sacList.length) { o.sacList.forEach(x => { if (onBf(x.uid)) { fire('sacrificed', { o: x }); dieOrLeave(x, 'gy'); } }); log(`${P.name} ${you(P) ? 'sacrifice' : 'sacrifices'} ${o.sacList.map(x => x.card.name).join(', ')} (additional cost).`); o.sacList = []; }
    if (o.exileBlueList && o.exileBlueList.length) { o.exileBlueList.forEach(x => { if (P.hand.includes(x)) { pull(P.hand, x); P.exile.push(x); } }); log(`${P.name} ${you(P) ? 'exile' : 'exiles'} ${o.exileBlueList.map(x => x.card.name).join(', ')} from ${you(P) ? 'your' : 'their'} hand (additional cost).`); o.exileBlueList = []; }
    if (castAs === 'morph') { o.fdCard = o.card; o.card = faceDownCard(!!Rx(o).disguise); log(`${P.name} ${you(P) ? 'cast' : 'casts'} a creature face down.`); }
    if (o._tgt && o._tgt.o) fire('targeted', { o: o._tgt.o, by: P.i, spell: true });
    if (o._tgt && o._tgt.p) fire('ncTargetedPlayer', { p: o._tgt.p, by: P.i });
    if (castAs === 'blitz' && Rx(o).blitz.life) { P.life -= Rx(o).blitz.life; log(`${P.name} ${you(P) ? 'pay' : 'pays'} ${Rx(o).blitz.life} life (blitz).`); }
    if (castAs === 'tdKotis' && typeof tdKotisPay === 'function') await tdKotisPay(P, o);
    if ((castAs === 'ffBanon' || castAs === 'ffEdgar') && typeof ffAltPay === 'function') ffAltPay(P, o, castAs);
    if (castAs === 'blitz' && Rx(o).blitz && Rx(o).blitz.ffDiscard && typeof ffBlitzDiscard === 'function') await ffBlitzDiscard(P, o);
    if (castAs === 'dsFree') { P.dsFreeTurn = G.turn; log(`${P.name} ${you(P) ? 'cast' : 'casts'} ${o.card.name} without paying its mana cost (once each turn).`); }
    if (castAs === 'dsAug' && typeof dsAugUse === 'function') await dsAugUse(P, o);
    if (castAs === 'dsLife') { const lf = o.card.cmc || 0; P.life -= lf; P.dsLifeTurn = G.turn; log(`${P.name} ${you(P) ? 'pay' : 'pays'} ${lf} life instead of the mana cost.`); fire('loseLife', { P, n: lf }); }
    if (castAs === 'energy') { P.energy -= energyAltN(P); log(`${P.name} ${you(P) ? 'pay' : 'pays'} ${energyAltN(P)} energy instead of the mana cost.`); }
    if (castAs === 'escape') {
        const need = Rx(o).escape ? Rx(o).escape.n : (P.lockerN || 4);
        const pool = P.gy.filter(x => x !== o);
        let gone = [];
        if (!P.isAI && (!AUTOPLAY || window.__PICK_UI) && pool.length > need) {
            const rem = pool.slice();
            for (let k = 0; k < need && rem.length; k++) {
                const pick = (await pickCard(P, rem, `${o.card.name}: exile a card from your graveyard (${k + 1} of ${need})`, { required: true })) || rem[0];
                gone.push(pick); pull(rem, pick);
            }
        } else {
            gone = pool.sort((a, b) => aiKeepValue(P, a) - aiKeepValue(P, b)).slice(0, need);
        }
        gone.forEach(x => { pull(P.gy, x); P.exile.push(x); x.ncExiledWith = o.uid; });
        log(`${P.name} ${you(P) ? 'exile' : 'exiles'} ${gone.length} other cards from the graveyard (escape).`);
    }
    if (pitCast) {
        const pool = P.bf.filter(x => !/\bLand\b/.test(x.card.type));
        const f = (P.isAI ? null : await pickCard(P, pool, `${o.card.name}: sacrifice a nonland permanent (Into the Pit)`)) || pool.slice().sort((a, b) => (a.token ? -5 : 0) + permValue(a) - ((b.token ? -5 : 0) + permValue(b)))[0];
        if (f) { log(`${P.name} ${you(P) ? 'sacrifice' : 'sacrifices'} ${f.card.name} to cast ${o.card.name} from the top of the library.`); fire('sacrificed', { o: f }); dieOrLeave(f, 'gy'); }
    }
    { const tt = o._tgt && o._tgt.o && o._tgt.o.owner !== P.i ? Rx(o._tgt.o).targetTaxLife : 0; if (tt) { P.life -= tt; log(`${P.name} ${you(P) ? 'pay' : 'pays'} ${tt} life to target ${o._tgt.o.card.name}.`); } }
    o._tgt = null;
    if (o.webSlinging) { const f = webSlingFodder(P); log(`${P.name} ${you(P) ? 'return' : 'returns'} ${f.card.name} to hand (web-slinging).`); leaveBattlefield(f, 'hand'); o.webSlinging = false; }
    await payAddCost(P, o);
    if (gyCast) {
        const gc = gyCastOf(o);
        P.life -= gc.life;
        const d = P.hand.length ? await chooseDiscard(P, o.card.name) : null; // the player chooses; the computer discards its least useful card
        if (d) { pull(P.hand, d); P.gy.push(d); d.discardTurn = G.turn; noteDiscard(P, 1); }
        log(`${P.name} ${you(P) ? 'pay' : 'pays'} ${gc.life} life${d ? ` and ${you(P) ? 'discard' : 'discards'} ${d.card.name}` : ''} to cast ${o.card.name} from the graveyard.`);
        if (gc.exile) o.exileAfter = true; // jump-start
    }
    if (fromExile && o.playDmg) { const n = o.playDmg; delete o.playDmg; G.players.forEach(X => damage(X, n, onBf(o.playDmgSrc) || o)); log(`${o.card.name} was played from exile: ${n} damage to each player.`); }
    o.flashedBack = flashback && !(o.ffAdvUntil >= G.turn && o.front && o.front.layout === 'adventure' && o.card !== o.front); // Hildibrand Manderville: an adventure cast from the graveyard goes on an adventure
    o.castFromExile = fromExile;
    if (P.nextAffinityTurn === G.turn) P.nextAffinityTurn = 0;
    if (o.gyCastTurn === G.turn) o.gyCastTurn = 0;
    if (fromExile) o.warpedTurn = 0;
    o.castPow = Math.max(0, ...P.bf.filter(isCreature).map(pow)); // "greatest power among creatures you controlled as you cast ~"
    if (Rx(o).kind === 'creature' && P.nextCreatureCounter === G.turn) { o.extraEnterCounter = 1; P.nextCreatureCounter = 0; } // Summon: Fenrir II
    removeFromZones(o);
    if (fromCommand) { P.tax++; P.cmdCastN[o.cmdSlot || 0] = (P.cmdCastN[o.cmdSlot || 0] || 0) + 1; }
    // The computer (and a spell cast by an effect) chooses its other targets here; a person chose them in humanCast
    if (presetTarget && !(o.multi && o.multi.tg) && /^(instant|sorcery)$/.test(Rx(o).kind) && typeof chooseAllTargets === 'function' && !(typeof frMultiOf === 'function' && frMultiOf(o))) { const tg = await chooseAllTargets(P, o, withX(spellEffects(o), o.xVal || 0), presetTarget); if (tg) o.multi = { ...(o.multi || { pre: [], cmd: {}, list: [] }), tg }; }
    const moreTargets = o.multi && o.multi.tg ? extraTargets(o.multi.tg, presetTarget) : [];
    const item = { id: stackSeq++, kind: 'spell', o, P, target: presetTarget, name: o.card.name, x: Rx(o).cost.x || (Rx(o).addCost && Rx(o).addCost.lifeX) || (castAs === 'warp' && Rx(o).warp.x) || (castAs === 'bestow' && Rx(o).bestow.x) ? (o.xVal || 0) : undefined, kicked: !!o.kicked, kickN: o.kickN || 0, repN: o.repN || 0, multi: o.multi || null, buyback: !!o.buyback, castAs, paragon };
    if (castAs) log(`(${o.card.name} is cast with ${castAs === 'energy' ? 'energy' : castAs}.)`);
    o.buyback = false; o.multi = null; o.assist = []; o.assistN = 0;
    G.stack.push(item);
    if (item.target && item.target.o) item.target.o.dcLastTargeter = item;
    log(`${P.name} ${you(P) ? 'cast' : 'casts'} ${o.card.name}${item.kicked ? ' (kicked)' : ''}${o._free ? ' without paying its mana cost' : ''}${item.x !== undefined ? ` (X=${item.x})` : ''}${presetTarget ? ` targeting ${targetName(presetTarget)}` : ''}${fromCommand && P.tax > 1 ? ` (commander tax ${((P.cmdCastN[o.cmdSlot || 0] || 1) - 1) * 2})` : ''}.`);
    if (moreTargets.length) log(`Also targeting ${moreTargets.map(targetName).join(', ')}.`);
    moreTargets.forEach(t => { if (t.o) fire('targeted', { o: t.o, by: P.i, spell: true }); else if (t.p) fire('ncTargetedPlayer', { p: t.p, by: P.i }); });
    if (![presetTarget, ...moreTargets].every(t => wardCheck(P, t, o.card.name))) { pull(G.stack, item); moveSpellCard(o, 'gy'); renderGame(); return true; }
    if (typeof brEvidenceWard === 'function' && !(await brEvidenceWard(P, [presetTarget, ...moreTargets], o.card.name))) { pull(G.stack, item); moveSpellCard(o, 'gy'); renderGame(); return true; }
    (G.castNames = (G.castNames || []).filter(c => c.turn === G.turn)).push({ turn: G.turn, p: P.i, name: o.card.name }); // Grim Reminder
    // Chalice of the Void: counter a spell with mana value equal to its charge counters
    allPerms().filter(x => Rx(x).chalice && !lostAbilities(x) && (x.ctr.charge || 0) === (o.card.cmc || 0)).forEach(x => { G.stack.push({ id: stackSeq++, kind: 'trigger', o: x, P: G.players[x.owner], target: { item }, effects: [{ t: 'counter', target: 'spell', filter: 'any' }], name: `${x.card.name}'s ability` }); log(`${x.card.name} triggers (mana value ${o.card.cmc || 0}).`); });
    G.castThisTurn = (G.castThisTurn || 0) + 1;
    (G.castBy = G.castBy || Z())[P.i]++;
    // "When you cast ~" triggers go on the stack above the spell (Hydroid Krasis)
    { const ct = (Rx(o).castTrig || []).filter(ef => !ef.needFlag || o[ef.needFlag]); if (ct.length) G.stack.push({ id: stackSeq++, kind: 'trigger', o, P, target: null, effects: withX(ct, item.x), name: `${o.card.name}'s cast trigger` }); }
    G.lastCastMv = o.card.cmc || 0;
    fire('cast', { P, o, target: item.target });
    // Casualty (702.153): sacrifice a creature with enough power as you cast it, and the spell is copied
    const casN = Rx(o).casualty || (typeof ncCasualtyGrant === 'function' ? ncCasualtyGrant(P, o) : 0); // Anhelo, the Painter grants casualty 2 to the first instant or sorcery each turn
    if (casN && Rx(o).kind !== 'creature') {
        const cs = P.bf.filter(x => isCreature(x) && pow(x) >= casN);
        const sac = cs.length ? (P.isAI ? cs.slice().sort((a, b) => creatureValue(a) - creatureValue(b))[0] : (await askYes(P, `Casualty ${casN}: sacrifice a creature with power ${casN} or more to copy ${o.card.name}?`, { card: o.card }) ? await pickCard(P, cs, `${o.card.name}: sacrifice a creature (casualty)`, { required: true }) : null)) : null;
        if (sac && (!P.isAI || creatureValue(sac) <= 2 || sac.token)) { const casX = pow(sac); fire('sacrificed', { o: sac }); dieOrLeave(sac, 'gy'); if (Rx(o).prCasX) G.stack.push({ id: stackSeq++, kind: 'trigger', o, P, target: null, effects: [{ t: 'cmd', id: 'pr_obCopy', x: casX }], name: `${o.card.name} (casualty copy)`, copy: true }); else await copySpellItem(P, item, { retarget: true }); log(`Casualty: ${sac.card.name} is sacrificed and ${o.card.name} is copied.`); }
    }
    // Storm (702.40): a copy for each spell cast before it this turn
    if ((Rx(o).kw.has('storm') || o.otcStormGrant) && G.castThisTurn > 1) {
        const n = G.castThisTurn - 1;
        for (let k = 0; k < n; k++) G.stack.push({ id: stackSeq++, kind: 'trigger', o, P, target: null, effects: withX(spellEffects(o), item.x), name: `${o.card.name} (storm copy)`, copy: true });
        log(`Storm: ${n} cop${n === 1 ? 'y' : 'ies'} of ${o.card.name}.`);
        if (typeof ncCopyBatch === 'function') await ncCopyBatch(P, item, n);
    }
    // Gravestorm (702.69): a copy for each permanent put into a graveyard from the battlefield this turn; Plumb the Forbidden: a copy for each creature sacrificed
    { const gn = (Rx(o).gravestorm && G.permsToGy && G.permsToGy.turn === G.turn ? G.permsToGy.n : 0) + (o.sacCopies || 0); o.sacCopies = 0;
      for (let k = 0; k < gn; k++) G.stack.push({ id: stackSeq++, kind: 'trigger', o, P, target: item.target, effects: withX(spellEffects(o), item.x), name: `${o.card.name} (copy)`, copy: true });
      if (gn) { log(`${o.card.name}: ${gn} cop${gn === 1 ? 'y' : 'ies'}.`); if (typeof ncCopyBatch === 'function') await ncCopyBatch(P, item, gn); } }
    // Replicate (702.56a): when you cast it, copy it for each time its replicate cost was paid. A copy of a permanent spell becomes a token when it resolves.
    if (item.repN) {
        const perm = !['instant', 'sorcery'].includes(Rx(o).kind);
        for (let k = 0; k < item.repN; k++) G.stack.push({ id: stackSeq++, kind: 'trigger', o, P, target: perm ? null : item.target, effects: perm ? [{ t: 'cmd', id: 'repToken' }] : withX(spellEffects(o), item.x), name: `${o.card.name} (replicate copy)`, copy: true });
        log(`Replicate: ${item.repN} cop${item.repN === 1 ? 'y' : 'ies'} of ${o.card.name}.`);
        if (typeof ncCopyBatch === 'function') await ncCopyBatch(P, item, item.repN);
    }
    o.repN = 0;
    // Cascade (702.85): exile until a cheaper nonland card, cast it free
    if (Rx(o).kw.has('cascade') || o.otcCascadeGrant) await cascade(P, o);
    // Demonstrate (702.144): you may copy it; then an opponent copies it too
    if (Rx(o).demonstrate || (typeof ceDemoGrant === 'function' && ceDemoGrant(P, o)) || (typeof whoDemoGrant === 'function' && whoDemoGrant(P, o))) {
        const Q = opp(P), best = X => Math.max(0, ...X.gy.map(x => x.card.cmc || 0));
        const yes = P.isAI ? best(P) >= best(Q) : await askYes(P, `Demonstrate: copy ${o.card.name}? (If you do, ${Q.name} copies it too.)`, { card: o.card, yes: 'Copy it', no: 'No copy' });
        if (yes) {
            const fx = spellEffects(o).filter(e => e.t !== 'exileSelf');
            G.stack.push({ id: stackSeq++, kind: 'trigger', o, P, target: null, effects: fx, name: `Copy of ${o.card.name}`, copy: true });
            G.stack.push({ id: stackSeq++, kind: 'trigger', o, P: Q, target: null, effects: fx, name: `${Q.name}'s copy of ${o.card.name}`, copy: true });
            log(`${P.name} ${you(P) ? 'copy' : 'copies'} ${o.card.name}, and ${Q.name} ${you(Q) ? 'copy' : 'copies'} it too (demonstrate).`);
        }
    }
    renderGame();
    await settle();
    return true;
}

// Triggered "when this enters" abilities go on the stack (603.3). Targets
// are chosen now; with no legal target the ability is removed (603.3d).
function trigKey(effects) { try { return JSON.stringify(effects); } catch (er) { return null; } }
// Several identical "target player ..." triggers waiting at once (six cards drawn with Teferi's Tutelage): after the first choice a person is asked once
// whether the rest go to the same player; "Choose each" keeps asking (2026-12-25)
async function triggerPlayer(P, te, source, effects) {
    const key = trigKey(effects), mine = t => t.P === P && t.o && t.o.card && t.o.card.name === source.card.name && trigKey(t.effects) === key;
    const person = !P.isAI && (!AUTOPLAY || window.__GROUP_TRIGGERS), all = G.tpAll;
    if (person && all && all.key === key && all.name === source.card.name && all.left > 0) {
        all.left--;
        const again = all.p ? validTargets(P, te, source).find(v => v.p === all.p) : null;
        return again || chooseTarget(P, te, source, false);
    }
    const target = await chooseTarget(P, te, source, false);
    const waiting = person && target && target.p ? (G.trigQ || []).filter(mine).length : 0;
    if (waiting && validTargets(P, te, source).length > 1) {
        const same = await askYes(P, `${source.card.name}: ${waiting} more of these ${waiting === 1 ? 'is' : 'are'} waiting. Aim ${waiting === 1 ? 'it' : 'them all'} at ${you(target.p) ? 'yourself' : target.p.name} too?`, { card: source.card, yes: 'Same player', no: 'Choose each' });
        G.tpAll = { key, name: source.card.name, left: waiting, p: same ? target.p : null };
    }
    return target;
}
async function putTriggers(P, source, effects, ctxObj, ctxCount, raw) {
    // Ground Seal: an ability that needs a target card in a graveyard has none, so it is removed (rule 603.3d)
    if (effects.some(e => e && e.gsReq) && gsOn()) { effects = effects.filter(e => !(e && e.gsReq)); if (!effects.length) return; }
    const te = effects.find(e => needsTarget(e) && !e.late);
    let target = null;
    if (te && te.ctx) { if (!ctxObj || !onBf(ctxObj.uid)) { log(`${source.card.name}'s ability has nothing to affect.`); return; } target = { o: ctxObj }; }
    else if (te) {
        target = te.tp && typeof G.trigQ === 'object' ? await triggerPlayer(P, te, source, effects) : await chooseTarget(P, te, source, false);
        if (!target) { log(`${source.card.name}'s ability has no legal target and is removed from the stack (rule 603.3d).`); return; }
    }
    let multi = null; { const me = effects.find(e => e && typeof e.multi === 'string' && !/^X\d*$/.test(e.multi)); if (me && typeof frMultiChoose === 'function') { multi = await frMultiChoose(P, source, me.multi, 0); if (!multi) return; } else if (typeof preChoose === 'function') { const pc = await preChoose(P, source, effects); if (pc === false) return; if (pc) multi = pc; } if (!me && !(te && te.ctx) && typeof chooseAllTargets === 'function') { const tg = await chooseAllTargets(P, source, effects, target); if (tg) multi = { ...(multi || { pre: [], cmd: {}, list: [] }), tg }; } } // targets chosen as the trigger goes on the stack (15x-casting.js)
    // Identical triggers from permanents with the same name (Scute Swarm, two Starship Enterprises) share one stack line, so a crowd of them doesn't bury the table (2026-10-31). Each source still resolves in turn.
    const tpT = target && target.p && te && te.tp ? target : null; // the same player twice is the same trigger twice
    if ((!target || tpT) && !multi && source && source.card && (!G.hotseat || G.hotseat.theater) && (!AUTOPLAY || window.__GROUP_TRIGGERS)) {
        const key = trigKey(effects);
        // The same triggering object (the same land entering), or effects that never read what triggered them (Teferi's Tutelage: every drawn card mills two,
        // whichever card it was; 2026-11-11, owner's phone screenshot of six identical Tutelage triggers) merge into one line.
        // (plain effects only: a custom `cmd` effect or anything that reads the triggering event keeps its own line)
        const blind = key !== null && !/ctx|nFrom|nCount|"t":"cmd"/i.test(key);
        const same = G.stack.find(it => it.kind === 'trigger' && it.P === P && (tpT ? it.target && it.target.p === tpT.p : !it.target) && it.o && it.o.card.name === source.card.name && key !== null && it.key === key
            && (((it.ctxObj || null) === (ctxObj || null) && (it.ctxCount || 0) === (ctxCount || 0)) || blind));
        if (same) {
            (same.also = same.also || []).push(source);
            same.name = `${source.card.name}'s ability ×${1 + same.also.length}`;
            renderGame();
            return;
        }
    }
    G.stack.push({ id: stackSeq++, kind: 'trigger', o: source, P, target, effects, name: `${source.card.name}'s ability`, ctxObj, ctxCount, raw, multi, key: (!target || tpT) && !multi ? trigKey(effects) : null });
    if (target && target.o) target.o.dcLastTargeter = G.stack[G.stack.length - 1];
    if (target && target.o && !(te && te.ctx)) fire('targeted', { o: target.o, by: P.i }); // Magic 2010: Illusionary Servant, Ice Cage
    if (target && target.p && !(te && te.ctx)) fire('ncTargetedPlayer', { p: target.p, by: P.i });
    if (multi && multi.tg) extraTargets(multi.tg, target).forEach(t => { if (t.o) fire('targeted', { o: t.o, by: P.i }); });
    if (!(te && te.ctx) && typeof brEvidenceWard === 'function') { const it = G.stack[G.stack.length - 1]; if (!(await brEvidenceWard(P, [target, ...(multi && multi.tg ? extraTargets(multi.tg, target) : [])], it.name))) { pull(G.stack, it); renderGame(); return; } }
    log(`${source.card.name}'s ability triggers${target ? ` ${te && te.ctx ? 'for' : 'targeting'} ${targetName(target)}` : ''}.`);
    renderGame();
}

// Resolve the stack until it's empty, offering responses each time.
async function runStack() {
    if (G.stackRunning) return; // an outer loop is already working through it
    G.stackRunning = true;
    try {
        // Comprehensive Rules 117.3b-c and 117.4: whoever casts a spell gets
        // priority next, and the top of the stack resolves only once both
        // players pass in a row; after it resolves, the active player gets
        // priority first. Like Arena, a player auto-passes on their own spell
        // or ability, so in practice the other player is asked.
        let holder = null, passes = 0, offers = 0;
        while (G.stack.length && !G.over) {
            const top = G.stack[G.stack.length - 1];
            if (holder === null) { holder = top.P; passes = 0; } // 117.3c: the caster first
            // A loop guard: after 200 responses in one go, everyone passes
            if (++offers === 200) log('That\'s a lot of responses - the stack now resolves without more.');
            if (offers < 200 && await offerPriority(holder, top)) { holder = null; continue; } // they responded: the new top goes first
            if (++passes < G.players.filter(alive).length) { holder = seatAfter(holder.i); continue; } // 117.4: everyone passes in a row
            await resolveTop();
            await flushTriggers();
            await pause(300);
            holder = G.players[G.active]; if (!holder || holder.out) holder = seatAfter(G.active); passes = 0; // 117.3b
        }
    } finally {
        G.stackRunning = false;
        G.priority = null;
        renderGame();
    }
}

// Give a player priority to respond to the top of the stack. Returns true
// if they cast something.
// Does P have anything to do at instant speed right now: a spell from hand or the command zone, or an activated ability (on the battlefield,
// in the graveyard such as Sandman's, or in hand)? Mana abilities don't count. Used to decide when to stop and ask a person.
function instantOptions(P) {
    const was = G.priority;
    G.priority = P.i; // canCastNow and actTimingOk read it
    try {
        if ([...P.hand, ...P.command].some(o => canCastNow(P, o) && canPay(P, o))) return true;
        for (const o of [...P.bf, ...P.gy, ...P.hand]) for (const a of actsOf(o)) { if ((a.effects || []).length && a.effects.every(e => e.t === 'mana')) continue; if (canActivate(P, o, a)) return true; }
        return false;
    } finally { G.priority = was; }
}
// A stop at the end of an opponent's turn (and any step with nothing on the stack): a person who can still do something is asked (2026-10-15, owner's report:
// Sandman's graveyard ability "can be activated like an instant")
async function humanWindow(P, label) {
    G.priority = P.i;
    if (G.autoPassTurn === G.turn && !P.isAI) { G.priority = null; return false; }
    const prevMode = G.mode && G.mode.type !== 'respond' ? G.mode : null;
    const prevBusy = G.busy;
    await actDrain();
    G.busy = false;
    const acted = await new Promise(resolve => { G.mode = { type: 'respond', who: P.i, item: { name: label, window: true, kind: 'window', P: G.players[G.active] }, resolve }; renderGame(); });
    G.mode = prevMode;
    G.busy = prevBusy;
    G.priority = null;
    return acted;
}
let endStops = store.get('endStops', 'on');
const PHASE_STOPS = Object.assign({ upkeep: false, combat: true, end: true }, store.get('phaseStops', null) || {});
function setEndStops(v) { endStops = v; store.set('endStops', v); renderGame(); }
function togglePhaseStop(step) {
    if (!['upkeep', 'combat', 'end'].includes(step)) return;
    PHASE_STOPS[step] = !PHASE_STOPS[step];
    store.set('phaseStops', { ...PHASE_STOPS });
    if (typeof authIsOn === 'function' && authIsOn() && typeof liveSend === 'function') {
        liveSend({ t: 'stops', stops: { ...PHASE_STOPS } });
    } else if (typeof liveStopsSet === 'function' && typeof liveIsLive === 'function' && liveIsLive() && (step === 'end' || step === 'combat')) {
        liveStopsSet(PHASE_STOPS.end || PHASE_STOPS.combat, !!((LIVE.stops || {})[LIVE.seat] || {}).all);
    }
    const lbl = { upkeep: 'Upkeep', combat: 'Combat', end: 'End step' }[step];
    if (typeof toast === 'function') toast(PHASE_STOPS[step] ? `✋ Stop pinned on ${lbl}` : `⏭️ Stop cleared on ${lbl}`);
    if (typeof renderGame === 'function') renderGame();
}
// Stops (live-play redesign, 2026-12-11; upgraded with per-step phase-rail pins 2026-12-17)
const stopsLive = () => typeof liveStopsOn === 'function' && liveStopsOn();
const stopFor = (X, step = 'end') => {
    if (stopsLive()) return liveStopOf(X.i, step);
    if (endStops === 'off' && step !== 'upkeep') return false;
    return !!PHASE_STOPS[step];
};
async function upkeepWindow(P) {
    if ((AUTOPLAY && !window.__FORCE_WINDOWS) || window.__LAB || (G.hotseat && !stopsLive()) || G.over) return;
    for (const X of G.players) {
        if (X.isAI || X.out || !stopFor(X, 'upkeep')) continue;
        for (let k = 0; k < 8 && !G.over; k++) {
            if (!instantOptions(X)) break;
            const acted = await humanWindow(X, `${P.name.split(',')[0]}'s upkeep`);
            if (!acted) break;
            await settle();
        }
    }
}
async function endStepWindow(P) {
    if ((AUTOPLAY && !window.__FORCE_WINDOWS) || window.__LAB || (G.hotseat && !stopsLive()) || G.over || (!stopsLive() && endStops === 'off')) return; // tests force the stop on with __FORCE_WINDOWS
    for (const X of G.players) {
        if (X === P || X.isAI || X.out || !stopFor(X, 'end')) continue;
        for (let k = 0; k < 8 && !G.over; k++) {
            if (!instantOptions(X)) break;
            const acted = await humanWindow(X, `${P.name.split(',')[0]}'s end step`);
            if (!acted) break;
            await settle();
        }
    }
}
// A stop inside combat (declare attackers, declare blockers, combat damage, end of combat) where every person who is not taking the turn and can still do
// something may respond with instants and abilities (owner, 2026-11-18). Skipped in tests, the lab and games on one device, or when combat stops are off.
async function combatWindow(label) {
    if ((AUTOPLAY && !window.__FORCE_WINDOWS) || window.__LAB || (G.hotseat && !stopsLive()) || G.over || (!stopsLive() && endStops === 'off')) return;
    const A = G.players[G.active];
    for (let i = 1; i < G.players.length; i++) {
        const X = G.players[(G.active + i) % G.players.length];
        if (!X || X === A || X.isAI || X.out || !stopFor(X, 'combat')) continue;
        for (let k = 0; k < 8 && !G.over; k++) {
            if (!instantOptions(X)) break;
            const acted = await humanWindow(X, `${label} (${A.name.split(',')[0]}'s combat)`);
            if (!acted) break;
            await settle();
        }
    }
}
// Go through combat without attacking (owner, 2026-11-18): beginning-of-combat abilities and triggers happen, the others get their stops, then the second main phase
async function throughCombat() {
    const seat0 = seatNow(); // the acting seat, fixed at the start: an await below must not change who is acting
    if (!G || G.over || G.active !== seat0 || G.busy) return;
    if (G.phase !== 'main1' && !(G.phase === 'declareAttackers' && G.mode && G.mode.type === 'attack')) return;
    if (G.phase === 'main1' && forcedCombatNote(G.players[seat0])) { await goToCombat(); return; }
    if (G.mode && G.mode.type === 'attack' && [...(G.mode.sel || [])].some(u => { const o = onBf(u); return o && canAttackWith(o) && forcedAttack(o); })) { toast('Some of your creatures have to attack: press Attack.'); return; }
    G.mode = null; G.combatCk = null; G.busy = true;
    emptyPools();
    if (!G.combatFired) { G.combatFired = true; fire('combat'); await settle(); }
    if (!G.over) { G.phase = 'declareAttackers'; log(`${G.players[seat0].name} ${G.hotseat ? 'moves' : 'move'} through combat without attacking.`); renderGame(); await combatWindow('Beginning of combat'); await combatWindow('End of combat'); }
    if (G.over) return;
    G.phase = 'main2';
    fireMain2(); await settle();
    G.busy = false;
    renderGame();
}
// A person who just cast an instant or sorcery is still asked when one of their permanents has an ability that targets a spell (Rootha: "{2}, return it to
// its owner's hand: copy target instant or sorcery spell you control"), since that ability only works while the spell is on the stack (2026-10-26, owner's report).
function ownSpellAbilityOptions(P, top) {
    if (P.isAI || top.kind !== 'spell' || !top.o) return false;
    const k = Rx(top.o).kind; if (k !== 'instant' && k !== 'sorcery') return false;
    const was = G.priority; G.priority = P.i;
    try { return P.bf.some(o => actsOf(o).some(a => (a.effects || []).some(e => e.target === 'spell') && canActivate(P, o, a))); }
    finally { G.priority = was; }
}
function isOwnWipeSpell(o) {
    if (!o || !o.card) return false;
    const fx = [...(Rx(o).spell || []), ...((Rx(o).modes || []).flat())];
    return fx.some(e => e && (/^(destroyAll|exileAll|damageAll|wrath|bounceAll|sacAll)$/i.test(e.t || '') || (e.id && /(wipe|wrath|destroyAll|exileAll|blasphemous)/i.test(e.id))));
}
async function offerPriority(P, top) {
    if (!P || P.out) return false;
    const ownWipe = top.P === P && !P.isAI && top.kind === 'spell' && isOwnWipeSpell(top.o) && instantOptions(P);
    if (top.P === P && !ownSpellAbilityOptions(P, top) && !ownWipe) return false; // auto-pass on your own spell or ability (except your own board wipes when you hold an instant)
    if (G.stack.some(it => it.kind === 'spell' && Rx(it.o).splitSecond)) return false; // split second (702.61)
    // A person is asked when they have any spell or ability to use; the computer only answers with spells (what aiRespond knows how to do)
    const anything = P.isAI ? [...P.hand, ...P.command].some(o => { G.priority = P.i; return canCastNow(P, o) && canPay(P, o); }) : (top.P === P ? true : (instantOptions(P) || (stopsLive() && top.P !== P && liveStopOf(P.i, 'all'))));
    if (!anything) { G.priority = null; return false; } // nothing they could do: pass automatically
    G.priority = P.i;
    if (P.isAI) {
        const r = aiRespond(P, top);
        if (!r) { G.priority = null; return false; }
        await pause(400);
        G.priority = null;
        await castSpellAsResponse(P, r.o, r.target);
        return true;
    }
    if (G.autoPassTurn === G.turn && !P.isAI) { G.priority = null; return false; }
    const prevMode = G.mode && G.mode.type !== 'respond' ? G.mode : null;
    const prevBusy = G.busy;
    await actDrain();
    G.busy = false;
    const acted = await new Promise(resolve => { G.mode = { type: 'respond', who: P.i, item: top, resolve }; renderGame(); });
    G.mode = prevMode;
    G.busy = prevBusy;
    G.priority = null;
    return acted;
}
async function castSpellAsResponse(P, o, target) {
    G.priority = P.i;
    const ok = canCastNow(P, o) && canPay(P, o);
    G.priority = null;
    if (ok) await castSpell(P, o, target);
}
function passPriority() {
    const m = G.mode;
    if (m && m.type === 'respond') m.resolve(false);
}
function toggleAutoPass() {
    if (!G || G.over) return;
    G.autoPassTurn = G.autoPassTurn === G.turn ? null : G.turn;
    if (G.autoPassTurn === G.turn) {
        toast('⏩ Auto-passing remaining responses this turn.');
        if (G.mode && G.mode.type === 'respond') passPriority();
    } else {
        toast('⏸ Auto-pass cancelled.');
    }
    renderGame();
}
document.addEventListener('keydown', e => {
    if (e.shiftKey && e.key === 'Enter' && typeof G !== 'undefined' && G && !G.over && $('game') && !$('game').classList.contains('hidden')) {
        e.preventDefault();
        toggleAutoPass();
    }
});

async function resolveTop() {
    const item = G.stack.pop();
    if (!item) return;
    renderGame();
    if (item.target && !targetStillOk(item.target, item) && item.castAs === 'bestow') { item.target = null; log(`${item.name}'s creature is gone - it enters as a creature (rule 702.103e).`); }
    const tgAll = item.multi && item.multi.tg ? extraTargets(item.multi.tg, null) : []; // several targets: it still resolves for the ones that are left (rule 608.2b)
    if (item.target && !targetStillOk(item.target, item) && !tgAll.some(t => targetStillOk(t, item))) {
        log(`${item.name} doesn't resolve - its target is gone or no longer legal (rule 608.2b).`);
        if (item.kind === 'spell') moveSpellCard(item.o, 'gy');
        return;
    }
    if (item.kind === 'trigger') {
        G.ctxObj = item.ctxObj || null; G.ctxCount = item.ctxCount || 0; G.ctxRaw = item.raw || null;
        { G.resMap = G.resMap || new Map(); const per = G.resMap.get(item.effects) || {}; G.resMap.set(item.effects, per); const k = item.o ? item.o.uid : 0; per[k] = per[k] && per[k].turn === G.turn ? { turn: G.turn, n: per[k].n + 1 } : { turn: G.turn, n: 1 }; G.resolveN = per[k].n; }
        G.curMulti = item.multi ? { ...item.multi } : null;
        await resolveEffects(item.P, item.effects, item.target, item.o);
        G.curMulti = null;
        if ((item.also || []).length) {
            // a crowd of identical triggers resolves with one summary line instead of hundreds (Scute Swarm)
            const before = G.players.reduce((n, X) => n + X.bf.length, 0), realLog = log; log = () => {};
            try { for (const src2 of item.also) { if (G.over) break; G.resolveN = (G.resolveN || 0) + 1; await resolveEffects(item.P, item.effects, item.target || null, src2); } } finally { log = realLog; }
            log(`${item.name}: ${item.also.length + 1} triggers resolved (${G.players.reduce((n, X) => n + X.bf.length, 0) - before >= 0 ? '+' : ''}${G.players.reduce((n, X) => n + X.bf.length, 0) - before} permanents).`);
        }
        G.ctxObj = null;
    } else {
        const o = item.o, r = Rx(o);
        G.curX = item.x || 0;
        if (r.kind === 'instant' || r.kind === 'sorcery') {
            G.curMulti = item.multi ? { ...item.multi } : null;
            await resolveEffects(item.P, withX(spellEffects(o), item.x), item.target, o);
            if (item.castAs === 'awaken' && typeof ncAwakenDo === 'function') await ncAwakenDo(item.P, o, item); // Awaken (702.113): the land chosen as it was cast
            G.curMulti = null;
            // An adventure goes on an adventure: exile, and the creature can be cast from there (715.4)
            if (o.front && o.front.layout === 'adventure' && o.card !== o.front && !o.flashedBack) {
                o.card = o.front; resetObj(o); o.advReady = true; G.players[o.owner].exile.push(o);
                log(`${o.card.name} goes on an adventure (exiled; you can cast the creature later).`);
            } else if (r.paradigm && !o.ceases && !o.flashedBack) {
                // Paradigm (Secrets of Strixhaven): exile it; each of your first main phases you may cast a copy for free (see 15n-samutdf.js)
                resetObj(o); o.freeCast = false; o.playUntil = 0; o.paradigmP = item.P.i; item.P.exile.push(o); log(`${o.card.name} is exiled (paradigm).`);
            } else if (r.cipher && item.P.bf.some(isCreature) && !o.flashedBack) {
                // Cipher (702.99): exile it encoded on a creature you control
                const host = item.P.isAI ? item.P.bf.filter(isCreature).sort((a, b) => (has(b, 'flying') || has(b, 'unblockable') ? 5 : 0) + pow(b) - ((has(a, 'flying') || has(a, 'unblockable') ? 5 : 0) + pow(a)))[0]
                    : await pickCard(item.P, item.P.bf.filter(isCreature), `${o.card.name}: encode it on a creature (cipher), or skip`);
                if (host) { host.ciphered = [...(host.ciphered || []), o.front || o.card]; o.card = o.front || o.card; resetObj(o); item.P.exile.push(o); log(`${o.card.name} is encoded on ${host.card.name} (cipher).`); }
                else moveSpellCard(o, 'gy');
            } else { if (item.buyback) log(`${o.card.name} returns to its owner's hand (buyback).`); moveSpellCard(o, item.buyback || o.frToHand ? 'hand' : (typeof afRodExile === 'function' && afRodExile(o) ? 'exile' : 'gy')); o.frToHand = false; }
        } else if (r.svMoxRepl && !(await svMoxAsk(item.P, o))) {
            moveSpellCard(o, 'gy');
        } else {
            const mode = o.mode, face = o.card, evoked = o.evoked || (o.altCast && Rx(o).alt && Rx(o).alt.edEvoke); // Evoke—Exile a card: the alternative cost also makes it sacrificed when it enters
            delete o.evoked;
            resetObj(o);
            o.card = face;
            o.advReady = false;
            o.etbDue = false; // counted below, with what was paid
            o.kicked = item.kicked; o.kickN = item.kickN || 0;
            if (o.owner !== item.P.i) { o.realOwner = o.realOwner ?? o.owner; o.owner = item.P.i; } // cast from someone else's zone: the caster controls it
            item.P.bf.push(o);
            if (o.mcMutTarget !== undefined && typeof mcMergeSpell === 'function') mcMergeSpell(item.P, o); // Mutate: it merges with its target instead of entering (Everquill Phoenix)
            if (r.isAura && item.target && item.target.o) o.attachedTo = item.target.o.uid;
            if (r.auraSteal && item.target && item.target.o && item.target.o.owner !== item.P.i) { const x = item.target.o; pull(G.players[x.owner].bf, x); x.realOwner = x.realOwner ?? x.owner; x.owner = item.P.i; x.stolenBy = o.uid; x.sick = true; item.P.bf.push(x); log(`${item.P.name} ${you(item.P) ? 'gain' : 'gains'} control of ${x.card.name} (${o.card.name}).`); }
            if (item.castAs === 'bestow' && item.target && item.target.o) { o.bestowed = true; o.attachedTo = item.target.o.uid; log(`${o.card.name} enters as an Aura on ${item.target.o.card.name} (bestow).`); }
            if (item.castAs === 'warp') o.warpExile = G.turn;
            if (item.castAs === 'escape' && r.escape && r.escape.counters) { addEtbCounters(o, r.escape.counters); log(`${o.card.name} escapes with ${r.escape.counters} +1/+1 counters.`); }
            if (o.suspHaste) { o.suspHaste = false; if (r.kind === 'creature') { o.tkw.push('haste'); log(`${o.card.name} has haste (suspend).`); } }
            if (item.castAs === 'dash') { o.tkw.push('haste'); o.dashTurn = G.turn; }
            o.wasCast = true;
            if (item.paragon) o.paragonExile = true;
            if (item.castAs === 'impending') { o.impending = true; o.ctr.time = r.impending.n; log(`${o.card.name} enters with ${r.impending.n} time counters (impending): it isn't a creature until the last is removed.`); }
            if (item.castAs === 'blitz' || item.castAs === 'ncBlitz') { o.blitzed = true; o.tkw.push('haste'); o.sacAtEnd = G.turn; }
            if (r.kind === 'battle') { const d = Number(o.card.defense); o.ctr.defense = d >= 0 && !isNaN(d) ? d : 4; }
            if (r.alsoLand && !/\bLand\b/.test(o.card.type)) o.card = { ...o.card, type: `Land ${o.card.type}` };
            { const et = foes(item.P).flatMap(F => F.bf).find(x => Rx(x).oppEnterTapped && !lostAbilities(x)); if (et && (r.kind === 'creature' || (Rx(et).oppEnterTapped !== 'creature' && /Artifact/.test(o.card.type)))) { o.tapped = true; log(`${o.card.name} enters tapped (${et.card.name}).`); } }
            o.ttEscaped = item.castAs === 'escape' ? G.turn : 0; if (r.otcEscCounter && item.castAs === 'escape') addEtbCounters(o, 1); // Uro (unless it escaped), Charred Graverobber
            if (r.etbCounters) addEtbCounters(o, r.etbCounters === 'X' ? (item.x || 0) : r.etbCounters === 'X2' ? 2 * (item.x || 0) : r.etbCounters === 'spent' ? costTotal(r.cost) + (item.x || 0) * (r.cost.xn || 1) : r.etbCounters === 'colors' ? (o.colorsSpent || []).length : r.etbCounters);
            if (r.etbNamedX && !r.sunburst) { o.ctr[r.etbNamedX] = 0; addNamedCounter(o, r.etbNamedX, (item.x || 0)); }
            { const sb = (r.sunburst ? 1 : 0) + (o.sbN || 0); if (sb) { const n = (o.colorsSpent || []).length * sb; if (r.kind === 'creature') addEtbCounters(o, n); else { o.ctr.charge = o.ctr.charge || 0; addNamedCounter(o, 'charge', n); } if (n) log(`${o.card.name} enters with ${n} ${r.kind === 'creature' ? '+1/+1' : 'charge'} counter${n === 1 ? '' : 's'} (sunburst).`); } o.sbN = 0; } // counters it enters with go through Doc Samson / Doubling Season too
            if (r.devour) await devourChoice(item.P, o, r.devour);
            if (r.kickPer && o.kickN) { if (r.kickPer === 'plus') addEtbCounters(o, o.kickN); else addNamedCounter(o, r.kickPer, o.kickN); }
            const bt = (r.bloodthirst || 0) + (o.m12Bt || 0); delete o.m12Bt; // m12Bt: Bloodlord of Vaasgoth
            if (bt && foes(item.P).some(F => F.lostTurn === G.turn)) { addEtbCounters(o, bt); log(`${o.card.name} enters with ${bt} +1/+1 counters (bloodthirst).`); }
            // Ravenous: X +1/+1 counters, and a card if X is 5 or more
            if (r.ravenous && (item.x || 0) >= 5) (G.trigQ = G.trigQ || []).push({ P: item.P, o, effects: [{ t: 'draw', n: 1 }] });
            if (r.kickCounters && o.kicked) addEtbCounters(o, r.kickCounters);
            if (r.convokeCounters && o.convokedN) addEtbCounters(o, r.convokeCounters * o.convokedN);
            if (r.etbCountersIf && condOk(r.etbCountersIf.cond, item.P, o)) addEtbCounters(o, r.etbCountersIf.n);
            if (r.etbCountersPer) addEtbCounters(o, countFn(r.etbCountersPer)(o));
            if (o.extraEnterCounter) { addEtbCounters(o, o.extraEnterCounter); o.extraEnterCounter = 0; }
            if (o.opalPalace) { o.opalPalace = false; if (o.isCommander) { addEtbCounters(o, commanderCasts(item.P)); log(`${o.card.name} enters with ${commanderCasts(item.P)} additional +1/+1 counter${commanderCasts(item.P) === 1 ? '' : 's'} (Opal Palace).`); } }
            // Mockingbird: enter as a copy of a creature with mana value up to the mana spent (X + 1), a Bird with flying
            if (r.cloneX) {
                const spent = (item.x || 0) + costTotal({ ...r.cost, x: 0 });
                const pool = allPerms().filter(x => isCreature(x) && (x.card.cmc || 0) <= spent && !x.token);
                const pick = pool.length ? (item.P.isAI ? pool.sort((a, b) => creatureValue(b) - creatureValue(a))[0] : await pickCard(item.P, pool, `${o.card.name}: enter as a copy of a creature (mana value ${spent} or less), or skip`)) : null;
                if (pick) { o.copyOf = o.card; o.card = { ...pick.card, id: `${pick.card.id}-copy${uidSeq}`, type: /\bBird\b/.test(pick.card.type) ? pick.card.type : `${pick.card.type} Bird`, text: `Flying\n${pick.card.text || ''}` }; log(`${o.copyOf.name} enters as a copy of ${pick.card.name} (a Bird with flying).`); }
            }
            if (r.clone) await enterAsCopy(item.P, o, r.clone);
            if (r.saga) { if (r.readAhead || (typeof whoReadAheadOn === 'function' && whoReadAheadOn(item.P))) { o.ctr.lore = 1; await readAheadPick(item.P, o); sagaChapter(item.P, o); } else { o.ctr.lore = 0; sagaLore(item.P, o, 1); } }
            if (r.chooseType) { o.chosenType = await chooseTypeFor(item.P, o); log(`${o.card.name}: chosen creature type ${o.chosenType}.`); }
            if (r.p3Feud && typeof p3FeudChoose === 'function') await p3FeudChoose(item.P, o); // Bitter Feud: choose two players as it enters
            if (r.chooseNumber && typeof tkChooseNumber === 'function') await tkChooseNumber(item.P, o);
            if (r.needle) await needleName(item.P, o);
            if (r.chooseCardType) { o.chosenCardType = await chooseCardTypeFor(item.P, o); log(`${o.card.name}: chosen card type ${o.chosenCardType}.`); }
            o.enteredTurn = G.turn;
            if (o.hasteOnEnter === G.turn) { o.tkw.push('haste'); log(`${o.card.name} gains haste (Dragon mana).`); }
            if (r.chooseColor) { o.chosenColor = await chooseColorFor(item.P, o, r.chooseColorNot); log(`${o.card.name}: chosen color ${COLOR_NAMES[o.chosenColor]}.`); }
            if ((r.ncChoose || r.ncEntersAll) && typeof ncEnterWith === 'function') await ncEnterWith(item.P, o, r); // enters with counters (Denry Klin, Agent's Toolkit)
            if (r.etbNamedN) { o.ctr[r.etbNamedN.kind] = 0; const k = addNamedCounter(o, r.etbNamedN.kind, r.etbNamedN.n); log(`${o.card.name} enters with ${k} ${r.etbNamedN.kind} counters.`); }
            if (r.etbNamed) { const n0 = countFn(r.etbNamed.what)(o); o.ctr[r.etbNamed.kind] = 0; const n = addNamedCounter(o, r.etbNamed.kind, n0); log(`${o.card.name} enters with ${n} ${r.etbNamed.kind} counter${n === 1 ? '' : 's'}.`); }
            if (r.kw.has('unleash') && (item.P.isAI ? item.P.aiStyle !== 'control' : await askYes(item.P, `Unleash ${o.card.name}? It enters with a +1/+1 counter but can't block while it has one.`, { card: o.card }))) { addEtbCounters(o, 1); log(`${o.card.name} is unleashed (+1/+1 counter; it can't block).`); }
            // Riot (702.136): a +1/+1 counter or haste
            if (isCreature(o) && (Rx(o).kw.has('riot') || (!o.token && item.P.bf.some(x => x !== o && Rx(x).riotAll && !lostAbilities(x))))) {
                const haste = item.P.isAI ? (MAIN.includes(G.phase) && G.active === item.P.i && G.phase !== 'main2') : await askYes(item.P, `${o.card.name} has riot: give it haste? (Cancel = a +1/+1 counter instead)`, { card: o.card, yes: 'Haste', no: '+1/+1 counter' });
                if (haste) { o.tkw.push('haste'); o.riotHaste = true; log(`${o.card.name} gains haste (riot).`); } else { putCounters(o, 1); log(`${o.card.name} enters with a +1/+1 counter (riot).`); }
            }
            if (Rx(o).kind === 'planeswalker' && !o.ctr.loyalty) { o.ctr.loyalty = (o.card.loyalty === 'X' ? (item.x || o.xVal || 0) : (Number(o.card.loyalty) || 0)) + (typeof cmOathPlus === 'function' ? cmOathPlus(o) : 0); o.pwReady = true; } // Nissa, Steward of Elements enters with X loyalty
            if (Rx(o).ecCompleated && o.phyLifePaid > 0) { o.ctr.loyalty = Math.max(0, (o.ctr.loyalty || 0) - 2); log(`${o.card.name} enters with two fewer loyalty counters (life was paid).`); }
            if (r.entersTapped && r.kind !== 'land') o.tapped = true; // "This artifact enters tapped." also when cast (Command Chair: player report 2026-12-10; putOntoBattlefield already did it for cards put onto the battlefield)
            log(`${o.card.name} enters the battlefield${o.tapped ? ' tapped' : ''}${o.counters > 0 ? ` with ${o.counters} +1/+1 counter${o.counters === 1 ? '' : 's'}` : ''}.`);
            fire('enters', { o });
            if (r.offspring && o.kicked) (G.trigQ = G.trigQ || []).push({ P: item.P, o, effects: [{ t: 'offspringCopy' }] });
            if (evoked) { log(`${o.card.name} was evoked - it will be sacrificed (rule 702.74).`); G.stack.push({ id: stackSeq++, kind: 'trigger', o, P: item.P, target: null, effects: [{ t: 'sacSelf' }], name: `${o.card.name}'s evoke` }); }
            if (r.echo) o.echoDue = true;
            if (Rx(o).etb.length) await putTriggers(item.P, o, withX(Rx(o).etb, item.x));
            if (r.etbModes) { const i = await pickModes(item.P, r, r.etbModes, o); if (i !== null) await putTriggers(item.P, o, [].concat(i).flatMap(k => r.etbModes[k])); }
            o.mode = mode;
        }
    }
    sba();
    renderGame();
}

// A spell card leaving the stack: to its owner's graveyard, or a commander
// to the command zone (903.9a).
// A card put onto the battlefield by an effect (not cast): "enters" abilities still trigger
function putOntoBattlefield(P, o, tapped) {
    removeFromZones(o);
    resetObj(o);
    if (!tapped && Rx(o).entersTapped && Rx(o).kind !== 'land') tapped = true; // "This artifact enters tapped." (Command Chair: owner's report 2026-12-10; lands are decided by landTappedOnEntry)
    o.owner = P.i;
    o.tapped = !!tapped;
    o.enteredTurn = G.turn;
    P.bf.push(o);
    log(`${o.card.name} enters the battlefield${tapped ? ' tapped' : ''}.`);
    if (Rx(o).kind === 'land') { fire('landfall', { o }); return; }
    if (Rx(o).kind === 'planeswalker') { o.ctr.loyalty = (Number(o.card.loyalty) || 0) + (typeof cmOathPlus === 'function' ? cmOathPlus(o) : 0); o.pwReady = true; }
    if (isBattle(o)) { const d = Number(o.card.defense); o.ctr.defense = d >= 0 && !isNaN(d) ? d : 4; }
    if (Rx(o).chooseType) o.chosenType = commonType(P);
    if (Rx(o).chooseNumber && typeof tkChooseNumber === 'function') tkChooseNumber(P, o, true);
    if (Rx(o).chooseCardType) o.chosenCardType = commonCardType(P);
    if ((Rx(o).ncChoose || Rx(o).ncEntersAll) && typeof ncEnterSync === 'function') ncEnterSync(P, o);
    if (Rx(o).etbNamedN) { o.ctr[Rx(o).etbNamedN.kind] = 0; addNamedCounter(o, Rx(o).etbNamedN.kind, Rx(o).etbNamedN.n); }
    if (Rx(o).needle) needleName(P, o);
    fire('enters', { o });
    if (Rx(o).etb.length) (G.trigQ = G.trigQ || []).push({ P, o, effects: Rx(o).etb });
}
function moveSpellCard(o, zone) {
    if (o.fdCard) { o.card = o.fdCard; delete o.fdCard; } // a face-down spell that is countered is revealed
    if (o.realOwner !== undefined) { o.owner = o.realOwner; delete o.realOwner; }
    const owner = G.players[o.owner];
    if (o.ceases) return; // a copy of a card that was cast ceases to exist (707.10a)
    if (o.suspendAfter) { const n = o.suspendAfter; o.suspendAfter = 0; if (o.front) o.card = o.front; resetObj(o); o.ctr.time = n; o.suspended = true; owner.exile.push(o); log(`${o.card.name} is exiled with ${n} time counters on it.`); return; }
    if (o.bottomIfGy && zone === 'gy') { o.bottomIfGy = false; if (o.front) o.card = o.front; resetObj(o); owner.library.unshift(o); log(`${o.card.name} is put on the bottom of its owner's library instead.`); return; }
    if (o.slFlipBf && zone === 'gy' && o.front && o.front.back) { o.slFlipBf = false; o.front = o.front; o.card = o.front.back; putOntoBattlefield(owner, o, false); o.ctr.finality = 1; o.ctr.lore = 1; if (Rx(o).saga && Object.keys(Rx(o).saga).length) sagaChapter(owner, o); log(`${o.front.name} enters the battlefield transformed with a finality counter.`); return; } // Esper Origins (15w-sixlists.js)
    if (o.exileAfter) { o.exileAfter = false; o.exiledAfterCast = true; zone = 'exile'; }
    if (o.shuffleIn) { o.shuffleIn = false; resetObj(o); if (o.front) o.card = o.front; owner.library.splice(rand(owner.library.length + 1), 0, o); log(`${o.card.name} is shuffled into its owner's library.`); return; }
    if (o.flashedBack) { o.flashedBack = false; if (!Rx(o).flashbackKeep) { zone = 'exile'; log(`${o.card.name} is exiled (flashback).`); } }
    // Rebound (702.88): cast from your hand, it's exiled and you may cast it again at your next upkeep
    if (zone === 'gy' && Rx(o).rebound && o.castFromHand === G.turn && !o.isCommander) { zone = 'exile'; (G.delayed = G.delayed || []).push({ at: 'upkeep', own: true, P: owner, after: G.turn, effects: [{ t: 'reboundCast', uid: o.uid }], src: o, label: `${o.card.name}: rebound` }); log(`${o.card.name} is exiled (rebound).`); }
    const chronoSusp = zone === 'gy' && o.chronoPending && !o.isCommander; // Chronomantic Escape: exiled with three time counters (suspend)
    if (chronoSusp) zone = 'exile';
    o.overloaded = false;
    if (o.front) o.card = o.front;
    resetObj(o);
    if (o.isCommander && zone === 'library') { owner.command.push(o); log(`${o.card.name} returns to the command zone.`); }
    else owner[zone].push(o);
    if (chronoSusp) { o.chronoPending = false; o.suspended = true; o.ctr.time = 3; log(`${o.card.name} is exiled with three time counters on it.`); }
}

function targetName(t) { return !t ? '' : t.p ? (you(t.p) ? 'you' : t.p.name) : t.item ? (t.item.name || 'spell') : (t.o && t.o.card ? t.o.card.name : (t.name || 'target')); }

// Numbers that are worked out when the effect resolves ("equal to the number of creatures you control")
function dynN(P, e, source) {
    const base = source && source.owner === P.i && onBf(source.uid) ? source : { owner: P.i };
    if (e.nCount) return (e.per || 1) * countFn(e.nCount)(base);
    switch (e.nFrom) {
        case 'sacPow': return G.lastSacPow || 0;
        case 'oppHand': return opp(P).hand.length;
        case 'lastCardPow': return G.lastCardPow || 0;
        case 'lastPT': { const x = G.lastTargets && G.lastTargets[0] && G.lastTargets[0].o; return x ? Math.max(0, pow(x)) + Math.max(0, tou(x)) : 0; }
        case 'attackers': return G.attackers.length;
        case 'discardedTurn': return P.discardTurn === G.turn ? P.discardN || 0 : 0;
        case 'greatestPower': return Math.max(0, ...P.bf.filter(isCreature).map(pow));
        case 'greatestPowerNonHuman': return Math.max(0, ...P.bf.filter(x => isCreature(x) && !hasType(x, 'Human')).map(pow));
        case 'lastTou': { const x = G.lastTargets && G.lastTargets[0] && G.lastTargets[0].o; return x && !onBf(x.uid) ? Math.max(0, Number(x.card.toughness) || 0) : 0; }
        case 'lastRoll': return G.lastRoll || 0;
        case 'ctxCount': return G.ctxCount || 0;
        case 'sacTou': return G.lastSacTou || 0;
        case 'castPow': return Math.max(0, (source && source.castPow) || 0);
        case 'castPow2': return 2 * Math.max(0, (source && source.castPow) || 0);
        case 'lastCardMv': return G.lastCardMv || 0;
        case 'ctxPow': { const x = G.ctxObj; return x ? Math.max(0, onBf(x.uid) ? pow(x) : (x.lastPow || Number(x.card.power) || 0)) : 0; }
        case 'srcLastCounters': return (source && (onBf(source.uid) ? Math.max(0, source.counters) : source.lastCounters)) || 0;
        case 'srcLastPow': return Math.max(0, (source && (onBf(source.uid) ? pow(source) : source.lastPow)) || 0);
        case 'srcPow': return Math.max(0, source && onBf(source.uid) ? pow(source) : 0);
        case 'armyPow': return G.lastArmyPow || 0;
        case 'handPlusOne': return P.hand.length + 1;
        case 'commonTypeCount': { const ty = commonType(P); return P.bf.filter(x => hasType(x, ty)).length; }
        case 'countersCreatures': return P.bf.filter(x => isCreature(x) && x.counters > 0).length;
        case 'creaturesAll': return allPerms().filter(isCreature).length;
        case 'lastWipeN': return G.lastWipeN || 0;
        case 'greatestTouOther': return Math.max(0, ...P.bf.filter(x => isCreature(x) && x !== source).map(tou));
        case 'lastMv': return G.lastMv || 0;
        case 'lastEdictN': return G.lastEdictN || 0;
        case 'lastLost': return G.lastLost || 0;
        case 'myCasts': return (G.castBy || Z())[P.i];
        case 'sacMv': return G.lastSacMv || 0;
        case 'lastCastMv': return (G.lastCast && G.lastCast.card.cmc) || 0;
        case 'bigAttackers': return G.attackers.map(onBf).filter(x => x && x.owner === P.i && pow(x) >= 4).length;
    }
    if (/^devotion:/.test(e.nFrom || '')) return devotion(P, [e.nFrom.slice(9)]);
    return e.n;
}
// Effect types that happen on their own once chosen (no pick of their own), so "you may" has to be asked up front
const MAY_ASK = ['draw', 'gain', 'token', 'millSelf', 'untapSelf', 'teamCounters', 'counters', 'dmg', 'pump', 'tap', 'untap', 'destroy', 'exile', 'bounce', 'fight'];
function mayText(e) {
    const n = Number(e.n) || 0, pl = n === 1 ? '' : 's';
    switch (e.t) {
        case 'draw': return `draw ${n || 'a'} card${n === 1 || !n ? '' : 's'}`;
        case 'gain': return `gain ${n} life`;
        case 'token': return `create ${n || 'a'} token${n === 1 || !n ? '' : 's'}`;
        case 'millSelf': return `mill ${n} card${pl}`;
        case 'untapSelf': return 'untap it';
        case 'counters': case 'teamCounters': return `put ${n || 'the'} +1/+1 counter${pl}`;
        default: return 'do this';
    }
}
async function resolveEffects(P, effects, presetTarget, source) {
    G.lastDo = true;
    let usedPreset = false;
    const resTargets = [];
    const tg = G.curMulti && G.curMulti.tg ? G.curMulti.tg : null; if (tg) G.curMulti.tg = null; // every target chosen as it was cast (15x-casting.js); only this list of effects reads them
    let firstTg = true;
    let ei = -1;
    for (let e of effects) {
        ei++;
        G.curPickQ = G.curMulti && G.curMulti.tq && G.curMulti.tq[ei] ? G.curMulti.tq[ei].slice() : null; // picks made as it was cast (15x-casting.js)
        if (G.over) return;
        if ((e.ifDo && !G.lastDo) || (e.ifDont && G.lastDo)) continue;
        if (e.cond && !condOk(e.cond, P, source)) continue;
        if (e.condNot && condOk(e.condNot, P, source)) continue;
        if (e.alt && condOk(e.alt.cond, P, source)) e = { ...e.alt.e, ifDo: e.ifDo, ifDont: e.ifDont };
        if (e.condN && !needsTarget(e) && condOk(e.condN.cond, P, source)) e = { ...e, n: e.condN.n };
        if (['optPay', 'optLife', 'optSac', 'discardSelf'].includes(e.t) && (e.may || e.t !== 'discardSelf')) { G.lastDo = await optionalCost(P, e, source); continue; }
        if (e.kicked && !(source && source.kicked)) continue;
        if (e.kickedN !== undefined && source && source.kicked) e = { ...e, n: e.kickedN };
        // "unless that player pays {1}" (Rhystic Study style): the opponent chooses
        if (e.unless) {
            const un = e.unless === 'pow' ? Math.max(0, source && onBf(source.uid) ? pow(source) : Number(source.card.power) || 0) : e.unless;
            const Q = opp(P), cost = { ...parseCost(''), generic: un }, plan = planPayment(Q, cost);
            if (plan && (Q.isAI ? Q.hand.length < 3 || un <= 1 : await askYes(Q, `${source.card.name}: pay {${un}} to stop it?`, { card: source.card }))) { plan.forEach(x => tapSource(Q, x)); if (un) log(`${Q.name} ${you(Q) ? 'pay' : 'pays'} {${un}}.`); continue; }
        }
        if (e.t === 'modal') { const preM = G.curMulti && G.curMulti.modal ? G.curMulti.modal[ei] : undefined; const i = preM !== undefined ? preM : await pickModes(P, { modeN: { min: e.min ?? 1, max: e.n || 1 } }, e.modes, source); if (i !== null) await resolveEffects(P, [].concat(i).flatMap(k => e.modes[k]), null, source); continue; } // modal: chosen as it went on the stack (15x-casting.js preChoose)
        if (e.kickedP && source && source.kicked) e = { ...e, p: e.kickedP.p, q: e.kickedP.q };
        if (e.t === 'optOppDraw') { G.lastDo = await optionalCost(P, e, source); continue; }
        if (e.nCount || e.nFrom) e = { ...e, n: dynN(P, e, source) * (e.nFrom && e.per && e.t !== 'pump' && typeof e.per === 'number' ? e.per : 1) };
        // "You may ..." (owner's report, 2026-10-27: Consecrated Sphinx drew a person's library empty without asking): a person is always asked,
        // the computer skips an optional draw that would nearly empty its library
        if (e.may === true && MAY_ASK.includes(e.t) && !needsTarget(e)) {
            if (P.isAI) { if (e.t === 'draw' && P.library.length <= (Number(e.n) || 1) + 2) { G.lastDo = false; continue; } }
            else if (!await askYes(P, `${source && source.card ? source.card.name : 'Ability'}: ${mayText(e)}?`, { card: source && source.card })) { G.lastDo = false; continue; }
        }
        if (e.kickedN !== undefined && e.t === 'tokenCopy' && source && source.kicked) e = { ...e, times: e.kickedN };
        if (e.perCtx && e.t === 'pump') e = { ...e, p: e.p * (G.ctxCount || 0), q: e.q * (G.ctxCount || 0) };
        if (e.per && e.t === 'pump') { const k = countFn(e.per)({ owner: P.i }); e = { ...e, p: e.p * k, q: e.q * k }; }
        if (e.pFrom) e = { ...e, p: dynN(P, { nFrom: e.pFrom }, source) };
        if (e.pqFrom) { const k = dynN(P, { nFrom: e.pqFrom }, source); e = { ...e, p: k, q: k }; }
        if (e.pqHand) e = { ...e, p: P.hand.length, q: P.hand.length };
        let target = null, more = null;
        if (e.target === 'last') {
            target = (G.lastTargets || [])[0];
            if (!target || !targetStillOk(target)) continue;
            await applyEffect(P, e, target, source);
            sba(); renderGame();
            continue;
        }
        if (needsTarget(e) && tg && tg[ei]) {
            let mine = tg[ei];
            if (firstTg && presetTarget && mine.length && !sameTarget(mine[0], presetTarget)) mine = [presetTarget, ...mine.slice(1)]; // a copy or an effect gave it a new target
            firstTg = false;
            const chosenN = mine.length;
            mine = mine.filter(t => targetStillOk(t, { P, o: source }) && validTargets(P, e, source).some(v => sameTarget(v, t)));
            if (!mine.length) { if (chosenN) log(`${source.card.name}'s target is gone.`); G.lastTargets = []; continue; }
            target = mine[0]; more = mine.slice(1); resTargets.push(target);
        } else if (needsTarget(e)) {
            // The target chosen on casting goes with the first targeted effect; later ones choose now ("another target")
            if (!usedPreset && presetTarget && validTargets(P, e, source).some(v => sameTarget(v, presetTarget))) { target = presetTarget; usedPreset = true; }
            if (!target) target = await chooseTarget(P, e, source, !!(e.optional || (e.may === true && !P.isAI && MAY_ASK.includes(e.t))), e.notPrev ? resTargets : []);
            if (!target) { if (!e.optional) log(`${source.card.name}: no legal target.`); continue; }
            if (!targetStillOk(target)) { log(`${source.card.name}'s target is gone.`); continue; }
            resTargets.push(target);
        }
        if (e.condN && needsTarget(e) && target) { const was = G.lastTargets; G.lastTargets = [target]; if (condOk(e.condN.cond, P, source)) e = { ...e, n: e.condN.n }; G.lastTargets = was; }
        if (e.div && target) {
            const chosen = await divideTargets(P, e, target, source);
            const amts = await splitDamage(P, e.n, chosen, e.t === 'counters' ? '+1/+1 counters' : 'Damage');
            for (let i = 0; i < chosen.length; i++) if (amts[i] > 0 && targetStillOk(chosen[i])) await applyEffect(P, { ...e, n: amts[i] }, chosen[i], source);
            G.lastTargets = chosen;
            sba(); renderGame();
            continue;
        }
        if (['reorderTop', 'fetchLand', 'tutor', 'regrow', 'brainstorm', 'cultivate', 'dig', 'scry', 'surveil', 'discardPick', 'millPick', 'keepTop', 'populate', 'connive', 'etali', 'digLand', 'topLandOrHand', 'consumingTide', 'gollum', 'pumpChoice', 'becomeCopy', 'tutorNamed', 'castFreeHand', 'reboundCast'].includes(e.t)) await applyChoiceEffect(e.tp === 'self' && target && target.p ? target.p : P, e, source, target);
        else await applyEffect(P, e, target, source);
        if (G.arnDraws && G.arnDraws.length) await arnFlushDraws(); // Aladdin's Lamp: the card arrives before what follows
        if (target && e.t !== 'biteDmg' && e.t !== 'fightLast') G.lastTargets = [target];
        // "up to N targets": choose the others now, one at a time (you can stop)
        if (more && target) {
            const chosen = G.lastTargets = more.length ? [target] : G.lastTargets;
            for (const m of more) { if (G.over || !targetStillOk(m)) continue; chosen.push(m); await applyEffect(P, e, m, source); }
        } else if (e.multi && target) {
            const chosen = G.lastTargets = [target];
            for (let k = 1; k < e.multi && !G.over; k++) {
                const more = await chooseTarget(P, e, source, true, chosen);
                if (!more || !targetStillOk(more)) break;
                chosen.push(more);
                await applyEffect(P, e, more, source);
            }
        }
        if (!(effects[ei + 1] && effects[ei + 1].t === 'attachSelfToMade')) sba(); // Living weapon: the 0/0 Germ must be equipped before state-based actions look at it (2026-10-15 fix)
        renderGame();
    }
}
// Divided damage: the targets (the AI plans them all; you add more one at a time)
async function divideTargets(P, e, first, src) {
    const max = Math.min(e.div, e.n);
    if (P.isAI && e.t === 'counters') {
        const mine = validTargets(P, e, src).filter(v => v.o && v.o.owner === P.i).sort((a, b) => creatureValue(b.o) - creatureValue(a.o));
        return mine.slice(0, Math.max(1, Math.min(max, mine.length))).length ? mine.slice(0, Math.max(1, Math.min(max, mine.length))) : [first];
    }
    if (P.isAI) {
        const valid = validTargets(P, e, src), O = opp(P);
        const kills = valid.filter(v => v.o && v.o.owner !== P.i && isCreature(v.o) && !has(v.o, 'indestructible')).sort((a, b) => creatureValue(b.o) - creatureValue(a.o));
        const out = []; let left = e.n;
        for (const v of kills) { const need = Math.max(1, tou(v.o) - v.o.dmg); if (need <= left && out.length < max) { out.push(v); left -= need; } }
        if ((left > 0 || !out.length) && out.length < max && valid.some(v => v.p === O)) out.push({ p: O });
        return out.length ? out : [first];
    }
    const chosen = [first];
    while (chosen.length < max && !G.over) {
        const more = await chooseTarget(P, e, src, true, chosen);
        if (!more || !targetStillOk(more)) break;
        chosen.push(more);
    }
    return chosen;
}
// Each target gets at least 1 (601.2d). The AI gives creatures lethal damage first; you type the split.
async function splitDamage(P, n, targets, what = 'Damage') {
    if (targets.length === 1) return [n];
    const amts = targets.map(() => 1);
    let left = n - targets.length;
    if (P.isAI && what !== 'Damage') { for (let k = 0; left > 0; k = (k + 1) % targets.length, left--) amts[k]++; return amts; }
    if (P.isAI) {
        targets.forEach((t, i) => { if (t.o && left > 0) { const add = Math.min(left, Math.max(0, tou(t.o) - t.o.dmg - 1)); amts[i] += add; left -= add; } });
        const face = targets.findIndex(t => t.p); amts[face >= 0 ? face : 0] += left;
        return amts;
    }
    for (let i = 0; i < targets.length - 1; i++) {
        const most = left + 1;
        const v = await askNumber(P, `${what} for ${targetName(targets[i])}? (the rest goes to the next target)`, 1, most, 1, { noCancel: true, ok: 'Assign' });
        const got = v >= 1 && v <= most ? v : 1;
        amts[i] = got; left -= got - 1;
    }
    amts[targets.length - 1] = 1 + left;
    return amts;
}
// Effects that pick a card from your library or graveyard
const BASIC_TYPES = ['Plains', 'Island', 'Swamp', 'Mountain', 'Forest'];
function landFits(o, what) {
    const t = o.card.type;
    if (!/\bLand\b/.test(t)) return false;
    if (what === 'land') return true;
    if (what === 'basic land') return /\bBasic\b/.test(t);
    const basic = what.startsWith('basic ');
    const types = what.replace(/^basic /, '').split(' or ').map(x => x[0].toUpperCase() + x.slice(1));
    return (!basic || /\bBasic\b/.test(t)) && types.some(x => new RegExp(`\\b${x}\\b`).test(t));
}
function cardFits(o, what) {
    const k = rulesFor(o.card).kind, t = o.card.type;
    let m;
    if ((m = what.match(/^(.+) mvge(\d+)$/))) return cardFits(o, m[1]) && (o.card.cmc || 0) >= +m[2];
    if ((m = what.match(/^(.+) mv(\d+)$/))) return cardFits(o, m[1]) && (o.card.cmc || 0) <= +m[2];
    if ((m = what.match(/^(white|blue|black|red|green) (.+)$/))) return (o.card.colors || []).includes(COLOR_WORDS[m[1]]) && cardFits(o, m[2]);
    if ((m = what.match(/^(.+) pow(\d+)$/))) return cardFits(o, m[1]) && (Number(o.card.power) || 0) <= +m[2];
    if (/ or /.test(what) && !/, /.test(what) && !['instant or sorcery', 'artifact or enchantment', 'creature or planeswalker'].includes(what)) return what.split(' or ').some(w => cardFits(o, w));
    // "nonlegendary card", "nonlegendary creature" (Unmarked Grave): not Legendary, then whatever follows (2026-10-26, owner's report: no choice was offered)
    if ((m = what.match(/^nonlegendary(?: (.+))?$/))) return !/\bLegendary\b/.test(t) && (!m[1] || cardFits(o, m[1]));
    switch (what) {
        case 'card': return true;
        case 'nonland': return k !== 'land';
        case 'nonartifact nonland': return k !== 'land' && !/Artifact/.test(t); // Chrome Mox
        case 'noncreature': return !/Creature/.test(t);
        case 'legendary': return /Legendary/.test(t);
        case 'creature': return /Creature/.test(t);
        case 'instant': return k === 'instant';
        case 'sorcery': return k === 'sorcery';
        case 'instant or sorcery': return k === 'instant' || k === 'sorcery';
        case 'artifact': return /Artifact/.test(t);
        case 'enchantment': return /Enchantment/.test(t);
        case 'artifact or enchantment': return /Artifact|Enchantment/.test(t);
        case 'land': return /\bLand\b/.test(t);
        case 'permanent': return !['instant', 'sorcery'].includes(k);
        case 'nonland permanent': return !['instant', 'sorcery', 'land'].includes(k);
        case 'creature or planeswalker': return /Creature|Planeswalker/.test(t);
    }
    // Two-word kinds (2026-10-08, owner's report: Skeleton Shard found no "artifact creature card"):
    // "artifact creature", "legendary creature", "colorless creature", "dragon creature", "snow land"
    if ((m = what.match(/^([a-z]+) (creature|land|artifact|enchantment|permanent|card)$/i)) && !/^non/i.test(m[1])) {
        const q = m[1].toLowerCase();
        if (!cardFits(o, m[2].toLowerCase())) return false;
        if (['artifact', 'enchantment', 'legendary', 'snow', 'basic', 'land', 'creature', 'tribal', 'kindred'].includes(q)) return new RegExp(`\\b${q}\\b`, 'i').test(t);
        if (q === 'colorless') return !(o.card.colors || []).length;
        if (COLOR_WORDS[q]) return (o.card.colors || []).includes(COLOR_WORDS[q]);
        return new RegExp(`\\b${q}\\b`, 'i').test(t.split(' — ')[1] || '');
    }
    // A list: "Aura, God or Demigod"
    if (/, /.test(what)) return what.split(/,\s*(?:or\s+)?|\s+or\s+/).filter(Boolean).some(w => cardFits(o, w));
    // A creature type ("Dragon", "Villain", "Elf", "Aura", "Spider Hero")
    if (/^[a-z]+(?: [a-z]+)?$/i.test(what) && what.split(' ').every(w => new RegExp(`\\b${w}\\b`, 'i').test(t.split(' — ')[1] || ''))) return true;
    return typeof wordFits === 'function' && wordFits(o, what, false, null); // any phrase made of card words (02b-token-reader.js)
}
function wipeMatches(o, what, P) {
    if (/ you don't control$/.test(what) && what !== "creatures you don't control") return o.owner !== P.i && wipeMatches(o, what.replace(/ you don't control$/, ''), P);
    if (what === 'permanents') return true;
    switch (what) {
        case 'creatures': case 'other creatures': return isCreature(o);
        case 'artifacts': return /Artifact/.test(o.card.type);
        case 'enchantments': return /Enchantment/.test(o.card.type);
        case 'artifacts and enchantments': return /Artifact|Enchantment/.test(o.card.type);
        case 'artifacts and creatures': return isCreature(o) || /Artifact/.test(o.card.type);
        case 'artifacts, creatures, and enchantments': return isCreature(o) || /Artifact|Enchantment/.test(o.card.type);
        case 'nonland permanents': return !/\bLand\b/.test(o.card.type);
        case "creatures you don't control": case 'creatures your opponents control': return isCreature(o) && o.owner !== P.i;
        case 'nontoken creatures': return isCreature(o) && !o.token;
        case 'lands': return /\bLand\b/.test(o.card.type);
        case 'tapped creatures': return isCreature(o) && o.tapped;
        case 'attacking creatures': return G.attackers.includes(o.uid);
        case 'planeswalkers': return isPlaneswalker(o);
        case 'nonartifact, nonblack creatures': return isCreature(o) && !/Artifact/.test(o.card.type) && !(o.card.colors || []).includes('B');
        case 'battles': return isBattle(o);
        case 'legendary creatures': return isCreature(o) && /\bLegendary\b/.test(o.card.type);
        case 'nonlegendary creatures': return isCreature(o) && !/\bLegendary\b/.test(o.card.type);
        case 'nonartifact creatures': return isCreature(o) && !/\bArtifact\b/.test(o.card.type);
    }
    let m0 = what.match(/^nonland permanents with mana value (\d+) or less$/);
    if (m0) return !/\bLand\b/.test(o.card.type) && (o.card.cmc || 0) <= +m0[1];
    let m = what.match(/creatures with (power|mana value) (\w+) or (less|greater)/);
    if (m) { const v = m[1] === 'power' ? (isCreature(o) ? pow(o) : -1) : (o.card.cmc || 0); return isCreature(o) && (m[3] === 'less' ? v <= num(m[2]) : v >= num(m[2])); }
    return false;
}
// How much the AI wants to keep a card in hand (lowest gets discarded)
function aiKeepValue(P, o) {
    const r = Rx(o);
    if (r.kind === 'land') return P.bf.filter(x => Rx(x).kind === 'land').length >= 6 ? 0 : 5;
    return 3 + (o.card.cmc || 0) * 0.5 - (r.support === 'none' ? 4 : 0);
}
async function applyChoiceEffect(P, e, src, t) {
    // Ponder, Sensei's Divining Top: look at the top N and put them back in any order (top-1000 round 2)
    if (e.t === 'reorderTop') {
        const top = P.library.slice(-e.n).reverse(); // top first
        if (!top.length) return;
        let order;
        if (P.isAI) order = top.slice().sort((a, b) => aiKeepValue(P, b) - aiKeepValue(P, a));
        else {
            order = [];
            const left = top.slice();
            while (left.length > 1) {
                const pick = await pickCard(P, left, `${src.card.name}: choose the card to put ${order.length ? 'next' : 'on top'} (${order.length + 1} of ${top.length})`);
                const x = pick || left[0];
                order.push(x); pull(left, x);
            }
            order.push(...left);
        }
        P.library.splice(-top.length, top.length, ...order.slice().reverse());
        const pubTop = `${P.name} looks at the top ${top.length} card${top.length === 1 ? '' : 's'} and puts them back.`;
        const ownTop = `${P.name} ${you(P) ? 'look' : 'looks'} at the top ${top.length} card${top.length === 1 ? '' : 's'} and ${you(P) ? 'put' : 'puts'} them back (${order.map(x => x.card.name).join(', ')}, top first).`;
        if (typeof logFor === 'function') logFor(P, ownTop, pubTop); else log(you(P) ? ownTop : pubTop);
        return;
    }
    // ---- Starter kits (2026-10-06) ----
    if (e.t === 'digLand') {
        const top = P.library.splice(-e.n).reverse();
        const pick = await pickCard(P, top.filter(x => /\bLand\b/.test(x.card.type)), `${src.card.name}: you may put a land onto the battlefield tapped (the rest go to the bottom)`);
        if (pick) { resetObj(pick); pick.tapped = true; P.bf.push(pick); fire('landfall', { o: pick }); log(`${P.name} ${you(P) ? 'put' : 'puts'} ${pick.card.name} onto the battlefield tapped.`); }
        P.library.unshift(...shuffle(top.filter(x => x !== pick)));
        return;
    }
    if (e.t === 'topLandOrHand') {
        const top = P.library[P.library.length - 1];
        if (!top) return;
        if (/\bLand\b/.test(top.card.type)) {
            if (P.isAI || await askYes(P, `${src.card.name}: put ${top.card.name} onto the battlefield tapped? (Cancel = leave it on top.)`, { card: src.card })) { P.library.pop(); resetObj(top); top.tapped = true; P.bf.push(top); fire('landfall', { o: top }); log(`${P.name} ${you(P) ? 'put' : 'puts'} ${top.card.name} onto the battlefield tapped.`); }
        } else {
            P.library.pop(); P.hand.push(top);
            const pub = `${P.name} puts the top card into their hand.`;
            const own = `${P.name} ${you(P) ? 'put' : 'puts'} ${top.card.name} into ${you(P) ? 'your' : 'their'} hand.`;
            if (typeof logFor === 'function') logFor(P, own, pub); else log(you(P) ? own : pub);
        }
        return;
    }
    if (e.t === 'tutorNamed') {
        const want = e.name === '~' ? src.card.name : e.name;
        const zones = e.gy ? [P.gy, P.library] : [P.library];
        let found = null, zone = null;
        for (const z of zones) { found = z.find(x => x.card.name === want); if (found) { zone = z; break; } }
        if (found) { pull(zone, found); P.hand.push(found); log(`${P.name} ${you(P) ? 'find' : 'finds'} ${want} and ${you(P) ? 'put' : 'puts'} it into ${you(P) ? 'your' : 'their'} hand.`); }
        else log(`${P.name} ${you(P) ? 'find' : 'finds'} no ${want}.`);
        if (zone === P.library || !found) shuffle(P.library);
        return;
    }
    if (e.t === 'pumpChoice') {
        if (!onBf(src.uid)) return;
        let k;
        if (P.isAI) {
            const O = opp(P), atk = G.attackers.includes(src.uid), blocking = Object.values(G.blocks).some(bs => bs.includes(src.uid));
            k = blocking || (atk && (G.blocks[src.uid] || []).length) ? e.kws.find(x => x === 'deathtouch') : atk && !O.bf.some(c => isCreature(c) && (has(c, 'flying') || has(c, 'reach'))) ? e.kws.find(x => x === 'flying') : e.kws.find(x => x === 'lifelink');
            k = k || e.kws[0];
        } else {
            const i = await pickMode(P, e.kws.map(() => []), { card: { name: src.card.name, text: e.kws.map(x => `• ${x}`).join('\n') } });
            if (i === null || i < 0) return;
            k = e.kws[i];
        }
        src.tkw.push(k);
        log(`${src.card.name} gains ${k} until end of turn.`);
        return;
    }
    if (e.t === 'becomeCopy') {
        const x = G.ctxObj;
        if (!x || !onBf(src.uid) || !onBf(x.uid) || x === src) return;
        if (!(P.isAI || await askYes(P, `${src.card.name}: become a copy of ${x.card.name} until end of turn?`, { card: src.card }))) return;
        src.copyOf = src.copyOf || src.card; src.copyTurn = G.turn;
        src.card = { ...x.card, id: `${x.card.id}-copy${uidSeq}`, name: src.copyOf.name, type: /Legendary/.test(x.card.type) ? x.card.type : `Legendary ${x.card.type}` };
        log(`${src.copyOf.name} becomes a copy of ${x.card.name} until end of turn.`);
        return;
    }
    if (e.t === 'consumingTide') {
        // Each player keeps one nonland permanent; the rest go back to hand
        const keep = [];
        for (const X of G.players) {
            const mine = X.bf.filter(x => !/\bLand\b/.test(x.card.type) && !x.attachedTo);
            if (!mine.length) continue;
            const pick = X.isAI ? mine.sort((a, b) => permValue(b) - permValue(a))[0] : await pickCard(X, mine, `${src.card.name}: choose a nonland permanent to keep`) || mine[0];
            keep.push(pick);
        }
        const back = allPerms().filter(x => !/\bLand\b/.test(x.card.type) && !keep.includes(x) && !(x.attachedTo && keep.some(k => k.uid === x.attachedTo)));
        log(`${src.card.name}: ${keep.map(k => k.card.name).join(' and ') || 'nothing'} ${keep.length === 1 ? 'stays' : 'stay'}; ${back.length} permanent${back.length === 1 ? '' : 's'} return${back.length === 1 ? 's' : ''} to hand.`);
        back.forEach(x => leaveBattlefield(x, 'hand'));
        const more = G.players.filter(X => X !== P && X.hand.length > P.hand.length).length;
        if (more) drawCards(P, more);
        return;
    }
    if (e.t === 'gollum') {
        // Look at the top two, keep the order, name land or nonland; the opponent guesses
        const O = opp(P), top2 = P.library.slice(-2).reverse();
        if (!top2.length || !onBf(src.uid)) return;
        const isLand = x => /\bLand\b/.test(x.card.type);
        const kind = P.isAI ? (isLand(top2[0]) ? 'land' : 'nonland') : (await askYes(P, `${src.card.name}: the top card is ${top2[0].card.name}${top2[1] ? ` (then ${top2[1].card.name})` : ''}. Choose land or nonland.`, { card: src.card, yes: 'Land', no: 'Nonland' }) ? 'land' : 'nonland');
        const guess = O.isAI ? (grand() < 0.4 ? 'land' : 'nonland') : (await askYes(O, `${P.name} chose land or nonland for the top card of their library. Your guess?`, { card: src.card, yes: 'Land', no: 'Nonland' }) ? 'land' : 'nonland');
        const top = P.library[P.library.length - 1];
        const actual = isLand(top) ? 'land' : 'nonland';
        log(`${P.name} ${you(P) ? 'reveal' : 'reveals'} ${top.card.name} (${actual}); ${O.name} guessed ${guess}.`);
        if ((guess === kind) === (kind === actual) && guess === kind) { G.attackers = G.attackers.filter(u => u !== src.uid); log(`${O.name} guessed right - ${src.card.name} is removed from combat.`); }
        else { drawCards(P, 1); src.tkw.push('unblockable'); log(`${src.card.name} can't be blocked this turn.`); }
        return;
    }
    if (e.t === 'etali') {
        // Etali: exile the top card of each library, then cast any of the spells free
        const exiled = G.players.map(X => { const c = X.library.pop(); if (c) X.exile.push(c); return c; }).filter(Boolean);
        log(`${src.card.name} exiles ${exiled.map(c => c.card.name).join(', ') || 'nothing'}.`);
        for (const x of exiled) {
            const r = Rx(x);
            if (r.kind === 'land' || r.support === 'none') continue;
            if (!(P.isAI ? aiScore(P, x, firstTargetEffect(x) ? aiPickTarget(P, firstTargetEffect(x), x) : null) > 0 || r.kind === 'creature' : await askYes(P, `${src.card.name}: cast ${x.card.name} without paying its mana cost?`, { card: src.card }))) continue;
            const X = G.players.find(Y => Y.exile.includes(x)); pull(X.exile, x);
            if (X !== P) { x.realOwner = x.owner; x.owner = P.i; }
            if (r.modes) x.mode = (await pickModes(P, r, r.modes, x)) ?? 0;
            const te = firstTargetEffect(x);
            const tg = te ? await chooseTarget(P, te, x, false) : null;
            if (te && !tg) { X.exile.push(x); continue; }
            G.stack.push({ id: stackSeq++, kind: 'spell', o: x, P, target: tg, name: x.card.name, x: 0 });
            log(`${P.name} ${you(P) ? 'cast' : 'casts'} ${x.card.name} without paying its mana cost.`);
        }
        return;
    }
    if (e.t === 'connive') {
        // Connive (701.50): draw, then discard; a nonland discard puts a +1/+1 counter on it
        const who = e.target === 'self' ? (onBf(src.uid) ? src : null) : t && t.o;
        const owner = who ? G.players[who.owner] : P;
        drawCards(owner, 1);
        const d = owner.isAI ? owner.hand.slice().sort((a, b) => aiKeepValue(owner, a) - aiKeepValue(owner, b))[0] : await pickCard(owner, owner.hand, `${who ? who.card.name : src.card.name} connives: choose a card to discard`) || owner.hand[0];
        if (d) { pull(owner.hand, d); owner.gy.push(d); noteDiscard(owner, 1); d.discardTurn = G.turn; log(`${owner.name} ${you(owner) ? 'discard' : 'discards'} ${d.card.name}.`); }
        if (who && d && Rx(d).kind !== 'land' && onBf(who.uid)) { addEtbCounters(who, 1); log(`${who.card.name} connives and gets a +1/+1 counter.`); }
        if (who) fire('connives', { o: who, P: owner });
        return;
    }
    if (e.t === 'millPick') {
        const milled = P.library.splice(-e.n).reverse();
        P.gy.push(...milled);
        log(`${P.name} ${you(P) ? 'mill' : 'mills'} ${milled.length}${milled.length ? `: ${milled.map(x => x.card.name).join(', ')}` : ''}.`);
        const pick = await pickCard(P, milled.filter(x => cardFits(x, e.what)), `${src.card.name}: you may put a ${e.what} card into your hand`);
        if (pick) { pull(P.gy, pick); P.hand.push(pick); log(`${P.name} ${you(P) ? 'put' : 'puts'} ${pick.card.name} into ${you(P) ? 'your' : 'their'} hand.`); }
        return;
    }
    if (e.t === 'keepTop') {
        const top = P.library.splice(-e.n).reverse();
        const pick = await pickCard(P, top, `${src.card.name}: you may put one card back on top (the rest go to your graveyard)`);
        P.gy.push(...top.filter(x => x !== pick));
        if (pick) P.library.push(pick);
        log(`${P.name} ${you(P) ? 'keep' : 'keeps'} ${pick ? 'one card' : 'nothing'} on top and ${you(P) ? 'put' : 'puts'} ${top.length - (pick ? 1 : 0)} into the graveyard.`);
        return;
    }
    if (e.t === 'populate') {
        // Populate (701.36): copy a creature token you control
        const toks = P.bf.filter(x => x.token && isCreature(x));
        const pick = toks.length > 1 ? await pickCard(P, toks.slice().sort((a, b) => creatureValue(b) - creatureValue(a)), `${src.card.name}: populate - choose a token to copy`) : toks[0];
        if (!pick) { log('Populate: no creature token to copy.'); return; }
        const tok = makeObj({ ...pick.card, id: `token-${uidSeq}` }, P.i, { token: true });
        P.bf.push(tok);
        log(`${P.name} ${you(P) ? 'populate' : 'populates'}: a copy of ${pick.card.name}.`);
        fire('enters', { o: tok });
        tokenMade(P);
        return;
    }
    if (e.t === 'discardPick') {
        const O = opp(P);
        const fits = x => e.what.split(' ').filter(w => w !== 'or').every(w => w.startsWith('mvge') ? (x.card.cmc || 0) >= Number(w.slice(4)) : w.startsWith('mv') ? (x.card.cmc || 0) <= Number(w.slice(2)) : w.startsWith('non') ? !cardFits(x, w.slice(3)) : cardFits(x, w));
        log(`${O.name} ${you(O) ? 'reveal' : 'reveals'} ${you(O) ? 'your' : 'their'} hand: ${O.hand.map(x => x.card.name).join(', ') || 'nothing'}.`);
        const pick = await pickCard(P, O.hand.filter(fits), `${src.card.name}: choose a card for ${O.name === 'You' ? 'you' : O.name} to discard`);
        if (pick) { pull(O.hand, pick); O.gy.push(pick); pick.discardTurn = G.turn; log(`${O.name} ${you(O) ? 'discard' : 'discards'} ${pick.card.name}.`); }
        return;
    }
    if (e.t === 'scry' || e.t === 'surveil') {
        const svExtra = e.t === 'surveil' ? 2 * P.bf.filter(x => Rx(x).mkSurvPlus && !lostAbilities(x)).length : 0; // Enhanced Surveillance
        const top = P.library.slice(-(e.n + svExtra)).reverse(); // top card first
        if (!top.length) return;
        if (e.t === 'scry') fire('scry', { P, n: top.length });
        const keep = await pickScry(P, top, e.t === 'surveil', src);
        top.forEach(o => pull(P.library, o));
        const kept = top.filter((o, i) => keep[i]), away = top.filter((o, i) => !keep[i]);
        if (e.t === 'surveil') P.gy.push(...away); else P.library.unshift(...away);
        if (e.t === 'surveil' && away.length) fire('libToGy', { P, cards: away }); // "cards put into your graveyard from your library" (Polluted Cistern)
        P.library.push(...kept.reverse());
        log(`${P.name} ${you(P) ? e.t : e.t === 'scry' ? 'scries' : 'surveils'} ${e.n}: ${kept.length} on top, ${away.length} ${e.t === 'surveil' ? 'to the graveyard' : 'to the bottom'}.`);
        if (e.t === 'surveil') { away.forEach(c => { c.mkSurveilled = G.turn; }); P.svCount = (P.svTurn === G.turn ? P.svCount : 0) + 1; P.svTurn = G.turn; fire('surveiled', { P, n: top.length, away }); } // "whenever you surveil" (Murders at Karlov Manor)
        return;
    }
    if (e.t === 'dig') {
        const top = P.library.splice(-e.n).reverse();
        const pool = top.filter(x => e.what.split(' or ').some(w => cardFits(x, w)));
        const kept = [];
        for (let k = 0; k < (e.keep || 1); k++) {
            const pick = await pickCard(P, pool.filter(x => !kept.includes(x)), `${src.card.name}: choose a card for your hand${e.keep > 1 ? ` (${k + 1} of ${e.keep})` : ''} (the rest go to the bottom)`);
            if (!pick) break;
            kept.push(pick); P.hand.push(pick);
            const pub = `${P.name} puts a card into their hand.`;
            const own = `${P.name} ${you(P) ? 'put' : 'puts'} ${pick.card.name} into ${you(P) ? 'your' : 'their'} hand.`;
            if (typeof logFor === 'function') logFor(P, own, pub); else log(you(P) ? own : pub);
        }
        P.library.unshift(...shuffle(top.filter(x => !kept.includes(x))));
        return;
    }
    if (e.t === 'castFreeHand') {
        // Rishkar's Expertise: cast a spell from your hand free
        const pool = P.hand.filter(x => x !== src && Rx(x).kind !== 'land' && Rx(x).support !== 'none' && (x.card.cmc || 0) <= e.mv && (!firstTargetEffect(x) || validTargets(P, firstTargetEffect(x), x).length));
        const pick = P.isAI ? pool.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] : await pickCard(P, pool, `${src.card.name}: cast a spell with mana value ${e.mv} or less free (or None)`);
        if (pick) await castFreeNow(P, pick, P.hand);
        return;
    }
    if (e.t === 'reboundCast') {
        const x = P.exile.find(c => c.uid === e.uid);
        if (!x || (!P.isAI && !(await askYes(P, `Rebound: cast ${x.card.name} from exile without paying its mana cost?`, { card: x.card })))) return;
        if (!(await castFreeNow(P, x, P.exile))) log(`${x.card.name} has no target - it stays in exile.`);
        return;
    }
    if (e.t === 'brainstorm') {
        drawCards(P, e.draw || 3);
        for (let k = 0; k < 2 && P.hand.length; k++) {
            const pick = P.isAI ? P.hand.slice().sort((a, b) => aiKeepValue(P, a) - aiKeepValue(P, b))[0] : await pickCard(P, P.hand, `${src.card.name}: put a card back on top (${k + 1} of 2)`) || P.hand[0];
            pull(P.hand, pick);
            P.library.push(pick); // the top of the library is the end of the array
        }
        log(`${P.name} ${you(P) ? 'put' : 'puts'} two cards back on top.`);
        return;
    }
    if (e.t === 'cultivate') {
        for (const toBf of [true, false]) {
            const pool = P.library.filter(x => landFits(x, 'basic land'));
            const pick = await pickCard(P, pool, `${src.card.name}: choose a basic land ${toBf ? 'for the battlefield (tapped)' : 'for your hand'}`);
            if (!pick) break;
            pull(P.library, pick);
            resetObj(pick);
            if (toBf) { pick.tapped = true; P.bf.push(pick); fire('landfall', { o: pick }); } else P.hand.push(pick);
            log(`${P.name} ${you(P) ? 'search' : 'searches'} for ${pick.card.name} (${toBf ? 'battlefield, tapped' : 'hand'}).`);
        }
        shuffle(P.library);
        return;
    }
    if (e.t === 'fetchLand') {
        let firstPick = null;
        for (let k = 0; k < e.n; k++) {
            // Myriad Landscape: the second land shares a land type with the first
            const pool = P.library.filter(x => landFits(x, e.what) && (!e.sameType || !firstPick || ['Plains', 'Island', 'Swamp', 'Mountain', 'Forest'].some(ty => hasType(x, ty) && hasType(firstPick, ty))));
            const pick = await pickCard(P, pool, `${src.card.name}: choose a land`);
            if (!pick) break;
            firstPick = firstPick || pick; G.lastFetched = pick;
            pull(P.library, pick);
            resetObj(pick);
            if (e.bf) { pick.tapped = !!e.tapped || landTappedOnEntry(P, pick); P.bf.push(pick); fire('landfall', { o: pick }); }
            else if (e.top) { shuffle(P.library); P.library.push(pick); log(`${P.name} ${you(P) ? 'put' : 'puts'} ${pick.card.name} on top of the library.`); return; }
            else P.hand.push(pick);
            log(`${P.name} ${you(P) ? 'search' : 'searches'} for ${pick.card.name} and ${e.bf ? `${you(P) ? 'put' : 'puts'} it onto the battlefield${pick.tapped ? ' tapped' : ''}` : `${you(P) ? 'put' : 'puts'} it in hand`}.`);
        }
        shuffle(P.library);
    } else if (e.t === 'tutor') {
        const got = [];
        for (let k = 0; k < (e.n || 1); k++) {
            const pool = [...P.library, ...(e.gyToo ? P.gy : [])].filter(x => cardFits(x, e.what) && !got.includes(x));
            const pick = await pickCard(P, pool, `${src.card.name}: choose a card${e.n > 1 ? ` (${k + 1} of ${e.n}; skip to stop)` : ''}`);
            if (!pick) break;
            got.push(pick); removeFromZones(pick);
        }
        shuffle(P.library);
        got.forEach(pick => {
            if (e.top) {
                P.library.push(pick);
                const pub = `${P.name} searches for a card and puts it on top of the library.`;
                const own = `${P.name} ${you(P) ? 'search' : 'searches'} for a card and ${you(P) ? 'put' : 'puts'} it on top of the library (${pick.card.name}).`;
                if (typeof logFor === 'function') logFor(P, own, pub); else log(you(P) ? own : pub);
            }
            else if (e.bf) putOntoBattlefield(P, pick, false);
            else if (e.toGy) { P.gy.push(pick); log(`${P.name} ${you(P) ? 'put' : 'puts'} ${pick.card.name} into the graveyard.`); }
            else {
                P.hand.push(pick);
                const pub = `${P.name} searches for a card and puts it in hand.`;
                const own = `${P.name} ${you(P) ? 'search' : 'searches'} for a card (${pick.card.name}) and ${you(P) ? 'put' : 'puts'} it in hand.`;
                if (typeof logFor === 'function') logFor(P, own, pub); else log(you(P) ? own : pub);
            }
        });
    } else if (e.t === 'regrow') {
      for (let k = 0; k < (e.count || 1); k++) {
        const gys = e.anyGy ? [P, opp(P)] : [P];
        const pool = gys.flatMap(X => gsT(X.gy)).filter(x => cardFits(x, e.what) && !(e.notSelf && x === src));
        const preP = G.curMulti && Array.isArray(G.curMulti.pre) && G.curMulti.pre.length ? G.curMulti.pre : null; // chosen as it was cast (15x-casting.js)
        const pick = preP ? (pool.includes(preP[k]) ? preP[k] : null) : await pickCard(P, pool, `${src.card.name}: choose a card from ${e.anyGy ? 'a' : 'your'} graveyard${e.count > 1 ? ` (${k + 1} of ${e.count}; skip to stop)` : ''}`, { required: !e.may && !(e.count > 1) });
        if (!pick) break;
        G.lastCardPow = Number(pick.card.power) || 0;
        G.lastCardMv = pick.card.cmc || 0;
        if (e.anyGy && !e.bf && !P.gy.includes(pick)) { const X = G.players[pick.owner]; pull(X.gy, pick); X.hand.push(pick); log(`${pick.card.name} returns to ${X.name === 'You' ? 'your' : `${X.name}'s`} hand.`); continue; }
        if (pick && e.top) { pull(P.gy, pick); P.library.push(pick); log(`${P.name} ${you(P) ? 'put' : 'puts'} ${pick.card.name} on top of ${you(P) ? 'your' : 'their'} library.`); continue; }
        if (pick) {
            // From whichever graveyard holds it (an opponent's too)
            const from = gys.find(X => X.gy.includes(pick)) || P;
            pull(from.gy, pick);
            if ((e.bf || (e.bfIf && condOk(e.bfIf, P, src))) && !['instant', 'sorcery'].includes(Rx(pick).kind)) { G.lastMv = pick.card.cmc || 0; if (from !== P) { pick.realOwner = pick.owner; pick.owner = P.i; } resetObj(pick); if (e.tapped) pick.tapped = true; P.bf.push(pick); G.lastReturned = pick; if (e.counters) addEtbCounters(pick, e.counters); if (e.heroCounters && hasType(pick, 'Hero')) pick.counters += e.heroCounters; if (e.finality) pick.ctr.finality = 1; log(`${pick.card.name} returns to the battlefield${e.tapped ? ' tapped' : ''}${e.counters ? ` with ${e.counters} additional +1/+1 counters` : ''}.`); fire(Rx(pick).kind === 'land' ? 'landfall' : 'enters', { o: pick }); if (Rx(pick).etb.length) await putTriggers(P, pick, Rx(pick).etb); }
            else { P.hand.push(pick); log(`${pick.card.name} returns to ${you(P) ? 'your' : `${P.name}'s`} hand.`); }
        }
      }
    }
}
function discardMark(cards) { cards.forEach(c => { if (c) c.discardTurn = G.turn; }); }
// ---- Mirrodin (2026-10-08) helpers ----
// A permanent changes controller for good (Loxodon Peacekeeper, Jinxed Choker, Confusion in the Ranks)
function giveControl(o, to) {
    if (!o || !onBf(o.uid) || !to || to.out || o.owner === to.i) return false;
    const real = o.realOwner ?? o.owner;
    pull(G.players[o.owner].bf, o);
    if (to.i === real) delete o.realOwner; else o.realOwner = real;
    o.owner = to.i; delete o.stolenTurn; o.sick = true;
    to.bf.push(o);
    log(`${to.name} ${you(to) ? 'gain' : 'gains'} control of ${o.card.name}.`);
    return true;
}
// A library shuffled by a spell or ability (Psychogenic Probe)
function libShuffle(P) { shuffle(P.library); if (G && G.phase !== 'setup') fire('shuffled', { P }); }
// A coin flip; Krark's Thumb flips two and keeps the better one
function flipCoin(P) {
    const thumbs = P.bf.filter(x => Rx(x).thumb && !lostAbilities(x)).length;
    let won = grand() < 0.5;
    for (let k = 0; k < thumbs && !won; k++) won = grand() < 0.5;
    return won;
}
// Mesmeric Orb: permanents that untap make their controller mill
function mesmeric(X, n) {
    const orbs = allPerms().filter(x => Rx(x).mesmeric && !lostAbilities(x)).length;
    if (!orbs || !n) return;
    const milled = X.library.splice(-n * orbs).reverse();
    X.gy.push(...milled);
    if (milled.length) log(`${X.name} ${you(X) ? 'mill' : 'mills'} ${milled.length} (Mesmeric Orb).`);
}
const dampingOn = () => !!G && allPerms().some(x => Rx(x).damping && !lostAbilities(x));
// "Remove a counter from a permanent you control" (Power Conduit): a named counter first, else a +1/+1 counter
async function removeAnyCounter(P, src) {
    const pool = P.bf.filter(x => x.counters > 0 || Object.values(x.ctr || {}).some(v => v > 0));
    if (!pool.length) return false;
    const x = P.isAI ? pool.sort((a, b) => (Object.values(b.ctr).some(v => v > 0) ? 1 : 0) - (Object.values(a.ctr).some(v => v > 0) ? 1 : 0))[0] : await pickCard(P, pool, `${src.card.name}: remove a counter from a permanent you control`) || pool[0];
    const named = Object.keys(x.ctr || {}).find(k => x.ctr[k] > 0 && k !== 'loyalty') || (x.ctr.loyalty > 0 && x.counters <= 0 ? 'loyalty' : null);
    if (named && !(x.counters > 0 && !P.isAI && await askYes(P, `Remove a +1/+1 counter from ${x.card.name}? (Cancel = a ${named} counter)`, { card: x.card, yes: '+1/+1 counter', no: `${named} counter` }))) { x.ctr[named]--; log(`A ${named} counter is removed from ${x.card.name}.`); }
    else { x.counters--; log(`A +1/+1 counter is removed from ${x.card.name}.`); }
    return true;
}
// The creatures fighting this one: its blockers if it's attacking, the attackers it blocks if it's blocking (Magic 2010)
function combatPartners(o) {
    const asAtk = (G.blocks[o.uid] || []).map(onBf).filter(Boolean);
    const asBlk = Object.entries(G.blocks).filter(([, bs]) => bs.includes(o.uid)).map(([a]) => onBf(Number(a))).filter(Boolean);
    return [...asAtk, ...asBlk];
}
function noteDiscard(P, n) { if (P.discardTurn !== G.turn) { P.discardTurn = G.turn; P.discardN = 0; } P.discardN += n; }

// In a pod these effects hit every opponent ("each opponent loses N life", "deals N damage to each opponent"); everything else keeps using opp(P)
const STALEMATE_TURN = 500; // total turns (every player's turn counts); no real game gets near it
const EACH_OPP_EFFECTS = new Set(['drain', 'dmgOpp', 'oppDraws', 'oppPump']);
// A card the player chooses to discard (the computer picks its least useful one). Random discards don't use this.
async function chooseDiscard(X, why) {
    const low = X.hand.slice().sort((a, b) => aiKeepValue(X, a) - aiKeepValue(X, b))[0];
    if (X.isAI || X.hand.length < 2) return low;
    return (await pickCard(X, X.hand, `${why}: discard a card`, { required: true })) || low;
}
async function applyEffect(P, e, t, src) {
    if (e.tp === 'self') { // "target player draws two cards": the chosen player does it
        if (!t || !t.p || t.p.out) return;
        await applyEffect(t.p, { ...e, tp: undefined, target: undefined }, null, src);
        return;
    }
    if (G.players.length > 2 && !e._O && e.target !== 'player' && !e.tp && (EACH_OPP_EFFECTS.has(e.t) || (e.t === 'dmg' && (e.target === 'opponents' || e.target === 'oppAll')))) {
        const fs = foes(P);
        for (const F of fs) await applyEffect(P, { ...e, _O: F }, t, src);
        if (e.t === 'drain') G.lastLost = e.n * fs.length; // "gain life equal to the life lost this way"
        return;
    }
    const O = e._O || ((e.target === 'player' || e.tp) && t && t.p ? t.p : opp(P)); // "target player": the player that was chosen, yourself included
    if ((G.players.length > 2 || (G.deals && G.deals.length)) && t && t.o && t.o.owner !== P.i && ['destroy', 'exile', 'bounce', 'dmg', 'tap', 'steal'].includes(e.t)) politicsTargeted(P, G.players[t.o.owner], t.o);
    if (!src) src = { card: { name: 'An effect', type: '', text: '' }, owner: P.i }; // an effect run by the rules, not by a card
    const name = src.card.name;
    switch (e.t) {
        case 'dmg':
            if (e.artN && t && t.o && isCreature(t.o) && /Artifact/.test(t.o.card.type)) e = { ...e, n: e.artN }; // Electrostatic Bolt
            if (t && t.o) { if (e.exileDies) t.o.exileOnDeath = G.turn; if (e.noIndestr) t.o.tkw.push('-indestructible'); }
            if (e.excessTreasure && t && t.o && isCreature(t.o)) { const over = Math.max(0, e.n - Math.max(0, tou(t.o) - t.o.dmg)); damage(t.o, e.n, src); log(`${name} deals ${e.n} to ${t.o.card.name}.`); if (over) { for (let k = 0; k < over; k++) makeArtifactToken(P, 'treasure').tapped = true; log(`${P.name} ${you(P) ? 'create' : 'creates'} ${over} tapped Treasure token${over === 1 ? '' : 's'}.`); tokenMade(P); } break; }
            if (e.excess && t && t.o && isCreature(t.o)) {
                const lethal = Math.max(0, tou(t.o) - t.o.dmg), over = e.n - lethal, X = ctrl(t.o);
                damage(t.o, Math.min(e.n, lethal), src); log(`${name} deals ${Math.min(e.n, lethal)} to ${t.o.card.name}.`);
                if (over > 0) { damage(X, over, src); log(`${name} deals ${over} excess damage to ${X.name}.`); }
                break;
            }
            if (e.target === 'opponents') { damage(O, e.n, src); log(`${name} deals ${e.n} to ${O.name}.`); }
            else if (e.target === 'everyone' || e.target === 'players' || e.target === 'oppAll') {
                const cs = e.target === 'players' ? [] : allPerms().filter(c => isCreature(c) && (e.target === 'everyone' || c.owner !== P.i));
                cs.forEach(c => damage(c, e.n, src));
                (e.target === 'oppAll' ? [O] : G.players).forEach(X => damage(X, e.n, src));
                log(`${name} deals ${e.n} to ${e.target === 'oppAll' ? `${O.name} and each creature they control` : e.target === 'players' ? 'each player' : 'each creature and each player'}.`);
            }
            else if (e.target === 'allCreatures' || e.target === 'oppCreatures' || e.target === 'flyingCreatures' || e.target === 'groundCreatures') {
                allPerms().filter(isCreature).filter(c => (e.target === 'allCreatures' || (e.target === 'oppCreatures' ? c.owner !== P.i : e.target === 'flyingCreatures' ? has(c, 'flying') : !has(c, 'flying')))).forEach(c => damage(c, e.n, src));
                log(`${name} deals ${e.n} to each ${e.target === 'oppCreatures' ? 'opposing ' : ''}creature${e.target === 'flyingCreatures' ? ' with flying' : e.target === 'groundCreatures' ? ' without flying' : ''}.`);
            } else { damage(t.p || t.o, e.n, src); log(`${name} deals ${e.n} to ${targetName(t)}.`); }
            break;
        case 'destroy': { G.lastTouN = Math.max(0, tou(t.o)); G.lastPower = { P: G.players[t.o.owner], n: Math.max(0, pow(t.o)) }; G.lastMv = t.o.card.cmc || 0; const ctl = G.players[t.o.owner], nb = /\bLand\b/.test(t.o.card.type) && !/\bBasic\b/.test(t.o.card.type); if (e.noRegen) t.o.regen = 0; destroy(t.o); if (e.nonbasicDmg && nb) { damage(ctl, e.nonbasicDmg, src); log(`${name} deals ${e.nonbasicDmg} damage to ${ctl.name === 'You' ? 'you' : ctl.name}.`); } break; }
        case 'exile': {
            G.lastPower = { P: G.players[t.o.owner], n: Math.max(0, pow(t.o)) };
            if (e.ctrlToken) await applyEffect(G.players[t.o.owner], { t: 'token', n: 1, p: e.ctrlToken.p, q: e.ctrlToken.q, name: e.ctrlToken.name, kw: [] }, null, src);
            const until = (e.until || Rx(src).leaveReturn) && onBf(src.uid);
            log(`${t.o.card.name} is exiled${until ? ` until ${src.card.name} leaves the battlefield` : ''}.`);
            leaveBattlefield(t.o, 'exile');
            if (until && !t.o.token) t.o.exiledBy = src.uid;
            break;
        }
        case 'lifeFromPower': if (G.lastPower) { G.lastPower.P.life += G.lastPower.n; log(`${G.lastPower.P.name} ${you(G.lastPower.P) ? 'gain' : 'gains'} ${G.lastPower.n} life.`); } break;
        case 'discardSelf': noteDiscard(P, Math.min(e.n, P.hand.length)); for (let k = 0; k < e.n && P.hand.length; k++) { const d = await chooseDiscard(P, name); pull(P.hand, d); P.gy.push(d); d.discardTurn = G.turn; log(`${P.name} ${you(P) ? 'discard' : 'discards'} ${d.card.name}.`); } break;
        case 'bounce':
            if (e.topIfAttacking && G.attackers.includes(t.o.uid) && (P.isAI || await askYes(P, `Put ${t.o.card.name} on top of its owner's library instead?`, { card: t.o.card }))) { leaveBattlefield(t.o, 'library'); log(`${t.o.card.name} is put on top of its owner's library.`); break; }
            G.lastBounced = t.o.owner; G.lastMv = t.o.card.cmc || 0;
            log(`${t.o.card.name} returns to its owner's hand.`); leaveBattlefield(t.o, 'hand'); break;
        case 'topdeck': log(`${t.o.card.name} is put on top of its owner's library.`); leaveBattlefield(t.o, 'library'); break;
        case 'gainAll': G.players.forEach(X => { X.life += e.n; fire('gainLife', { P: X, n: e.n }); }); log(`Each player gains ${e.n} life.`); break;
        case 'lastCtrlLose': if (G.lastPower) { G.lastPower.P.life -= e.n; log(`${G.lastPower.P.name} ${you(G.lastPower.P) ? 'lose' : 'loses'} ${e.n} life.`); if (e.gain) { P.life += e.gain; log(`${P.name} ${you(P) ? 'gain' : 'gains'} ${e.gain} life.`); fire('gainLife', { P }); } } break;
        case 'lastCtrlDmg': { const x = G.lastTargets && G.lastTargets[0] && G.lastTargets[0].o; const X = x ? G.players[x.realOwner ?? x.owner] : O; damage(X, e.n, src); log(`${name} deals ${e.n} to ${X.name}.`); break; }
        case 'markMine': break;
        case 'lastCtrlFetch': {
            const X = G.lastPower ? G.lastPower.P : O;
            const land = X.library.find(x => /\bBasic\b/.test(x.card.type) && /\bLand\b/.test(x.card.type));
            if (land && (X.isAI || await askYes(X, `Search your library for a basic land (${land.card.name}) and put it onto the battlefield${e.tapped ? ' tapped' : ''}?`, { card: land.card }))) {
                pull(X.library, land); resetObj(land); land.tapped = !!e.tapped; X.bf.push(land); fire('landfall', { o: land });
                log(`${X.name} ${you(X) ? 'search' : 'searches'} for ${land.card.name}${e.tapped ? ' (tapped)' : ''}.`);
            }
            shuffle(X.library);
            break;
        }
        case 'eachFetchBasic': G.players.forEach(X => { const land = X.library.find(x => /\bBasic\b/.test(x.card.type) && /\bLand\b/.test(x.card.type)); if (land) { pull(X.library, land); resetObj(land); X.bf.push(land); fire('landfall', { o: land }); log(`${X.name} ${you(X) ? 'search' : 'searches'} for ${land.card.name}.`); } shuffle(X.library); }); break;
        case 'lastCtrlGain': { const X = G.lastPower ? G.lastPower.P : O; X.life += e.n; log(`${X.name} ${you(X) ? 'gain' : 'gains'} ${e.n} life.`); fire('gainLife', { P: X, n: e.n }); break; }
        case 'delayedManaDrain': (G.delayed = G.delayed || []).push({ at: 'main', P, after: G.turn, effects: [{ t: 'addMana', mana: Array(G.lastMv || 0).fill('C') }], src, label: `${name}: add {C} equal to the countered spell's mana value` }); break;
        case 'delayedDraw': { const X = e.who === 'lastCtrl' ? (G.lastPower ? G.lastPower.P : O) : P; (G.delayed = G.delayed || []).push({ at: 'upkeep', P: X, after: G.turn, effects: [{ t: 'draw', n: e.n }], src, label: `${name}: ${X.name} ${you(X) ? 'draw' : 'draws'} ${e.n}` }); break; }
        case 'discardSelfRandom': for (let k = 0; k < e.n && P.hand.length; k++) { const d = P.hand.splice(rand(P.hand.length), 1)[0]; P.gy.push(d); d.discardTurn = G.turn; noteDiscard(P, 1); log(`${P.name} ${you(P) ? 'discard' : 'discards'} ${d.card.name} at random.`); } break;
        case 'wheel': {
            const counts = G.players.map(X => { const n = X.hand.length; X.hand.forEach(c => { c.discardTurn = G.turn; }); X.gy.push(...X.hand.splice(0)); noteDiscard(X, n); return n; });
            const n = e.n === 'most' ? Math.max(...counts) : e.n;
            log(`Each player discards their hand and draws ${n}.`);
            G.players.forEach(X => drawCards(X, n));
            break;
        }
        case 'noMaxHandForever': P.noMaxHand = true; log(`${P.name} ${you(P) ? 'have' : 'has'} no maximum hand size for the rest of the game.`); break;
        case 'putLandFromHand': { G.lastPutLand = null; const l = P.hand.filter(x => Rx(x).kind === 'land' && (!e.what || landFits(x, e.what))).sort((a, b) => hasType(b, 'Cave') - hasType(a, 'Cave'))[0]; if (l) G.lastPutLand = l; if (l && (P.isAI || await askYes(P, `${name}: put ${l.card.name} onto the battlefield?`, { card: src && src.card }))) { pull(P.hand, l); resetObj(l); l.tapped = !!Rx(l).entersTapped; P.bf.push(l); fire('landfall', { o: l }); log(`${P.name} ${you(P) ? 'put' : 'puts'} ${l.card.name} onto the battlefield.`); } break; }
        case 'oppDraws': drawCards(O, e.n); break;
        case 'cutDeal': { // Cut a Deal: each opponent draws a card, then you draw a card for each opponent who drew one this way
            let n = 0;
            for (const F of foes(P)) { if (F.library.length) { drawCards(F, 1); n++; } else drawCards(F, 1); }
            if (n) drawCards(P, n);
            break;
        }
        case 'wipeNotType': {
            const ty = await chooseTypeFor(P, src);
            const hit = allPerms().filter(x => isCreature(x) && !hasType(x, ty));
            log(`${name}: chosen type ${ty}; ${e.how === 'destroy' ? 'destroy' : 'return'} ${hit.length} creature${hit.length === 1 ? '' : 's'}.`);
            hit.forEach(x => { if (e.how === 'destroy') { if (!has(x, 'indestructible')) dieOrLeave(x, 'gy'); } else leaveBattlefield(x, 'hand'); });
            break;
        }
        case 'livingDeath': {
            const back = G.players.map(X => { const cs = X.gy.filter(x => /Creature/.test(x.card.type)); cs.forEach(x => { pull(X.gy, x); X.exile.push(x); }); return cs; });
            G.players.forEach(X => X.bf.filter(isCreature).forEach(x => dieOrLeave(x, 'gy')));
            G.players.forEach((X, i) => back[i].forEach(x => { pull(X.exile, x); resetObj(x); X.bf.push(x); fire('enters', { o: x }); if (Rx(x).etb.length) (G.trigQ = G.trigQ || []).push({ P: X, o: x, effects: Rx(x).etb }); }));
            log(`${name}: ${back[0].length + back[1].length} creature card${back[0].length + back[1].length === 1 ? '' : 's'} return to the battlefield.`);
            break;
        }
        case 'riseDark': {
            const got = G.players.flatMap(X => X.gy.filter(x => /Creature/.test(x.card.type)).map(x => [X, x]));
            got.forEach(([X, x]) => { pull(X.gy, x); resetObj(x); if (X !== P) { x.realOwner = x.owner; x.owner = P.i; } P.bf.push(x); fire('enters', { o: x }); if (Rx(x).etb.length) (G.trigQ = G.trigQ || []).push({ P, o: x, effects: Rx(x).etb }); });
            log(`${name}: ${got.length} creature${got.length === 1 ? '' : 's'} enter under ${you(P) ? 'your' : `${P.name}'s`} control.`);
            break;
        }
        case 'landsFromGy': { const ls = P.gy.filter(x => /\bLand\b/.test(x.card.type)); ls.forEach(x => { pull(P.gy, x); resetObj(x); x.tapped = true; P.bf.push(x); fire('landfall', { o: x }); }); log(`${P.name} ${you(P) ? 'return' : 'returns'} ${ls.length} land${ls.length === 1 ? '' : 's'} to the battlefield tapped.`); break; }
        case 'untapNonland': P.bf.filter(x => !/\bLand\b/.test(x.card.type)).forEach(x => { x.tapped = false; }); log(`${P.name} ${you(P) ? 'untap' : 'untaps'} all nonland permanents.`); break;
        case 'ignition': { const x = t.o; if (!x || !onBf(x.uid)) break; const n = Math.max(0, pow(x)); allPerms().filter(c => isCreature(c) && c !== x).forEach(c => damage(c, n, x)); damage(O, n, x); log(`${x.card.name} deals ${n} damage to each other creature and ${O.name}.`); break; }
        case 'flicker': {
            const x = t.o; if (!x || !onBf(x.uid)) break;
            const X = G.players[x.realOwner ?? x.owner];
            leaveBattlefield(x, 'exile');
            if (!X.exile.includes(x)) break; // a token is gone
            pull(X.exile, x); resetObj(x); x.sick = true; X.bf.push(x); G.lastTargets = [{ o: x }];
            log(`${x.card.name} is exiled and returns to the battlefield.`);
            fire('enters', { o: x });
            if (Rx(x).etb.length) (G.trigQ = G.trigQ || []).push({ P: X, o: x, effects: Rx(x).etb });
            break;
        }
        case 'countersLastIfType': { const x = G.lastTargets && G.lastTargets[0] && G.lastTargets[0].o; if (x && onBf(x.uid) && hasType(x, e.type)) putCounters(x, e.n, P); break; }
        case 'copyEachToken': { const toks = P.bf.filter(x => x.token); toks.forEach(x => tokenCopyOf(P, x.card)); break; }
        case 'silence': O.silenced = { turn: G.turn, noncreature: !!e.noncreature }; log(`${O.name} can't cast ${e.noncreature ? 'noncreature ' : ''}spells this turn.`); break;
        case 'amass': {
            // Amass (701.44): counters on an Army you control, making a 0/0 Orc Army token first if you have none
            let army = P.bf.find(x => isCreature(x) && hasType(x, 'Army'));
            if (!army) {
                const card = { id: `token-${uidSeq}`, name: `${e.type} Army token`, fullName: `${e.type} Army token`, cost: '', cmc: 0, type: `Token Creature — ${e.type} Army`, text: '', power: '0', toughness: '0', colors: ['B'], ci: ['B'], img: null, imgS: null, legal: {} };
                army = makeObj(card, P.i, { token: true }); P.bf.push(army); G.lastMade = army;
                log(`${P.name} ${you(P) ? 'create' : 'creates'} a 0/0 ${e.type} Army token.`);
                fire('enters', { o: army }); tokenMade(P, true);
            }
            const got = putCounters(army, e.n, P);
            G.lastArmyPow = pow(army); G.lastDo = true;
            log(`${P.name} ${you(P) ? 'amass' : 'amasses'} ${e.type}s ${e.n}: ${army.card.name} gets ${got} +1/+1 counter${got === 1 ? '' : 's'} (now ${pow(army)}/${tou(army)}).`);
            break;
        }
        case 'countersMade': if (G.lastMade && onBf(G.lastMade.uid)) { const got = putCounters(G.lastMade, e.n, P); log(`${G.lastMade.card.name} gets ${got} +1/+1 counters.`); } break;
        case 'doubleCounters': { const x = e.target === 'self' ? src : t && t.o; if (x && onBf(x.uid) && x.counters > 0) { const n = x.counters; putCounters(x, n, P); log(`${x.card.name}'s +1/+1 counters are doubled.`); } break; }
        case 'removeCounterSelf': if (onBf(src.uid) && src.counters > 0) { src.counters--; G.lastDo = true; log(`${name}: a +1/+1 counter is removed.`); } else G.lastDo = false; break;
        case 'freeze': if (t.o) { t.o.skipUntap = true; log(`${t.o.card.name} won't untap during its controller's next untap step.`); } break;
        case 'bounceSpell': {
            const it = t.item, i = G.stack.indexOf(it);
            if (i < 0 || it.kind !== 'spell') break;
            G.stack.splice(i, 1); const x = it.o; if (x.front) x.card = x.front; resetObj(x);
            if (x.token) break;
            G.players[x.owner].hand.push(x); log(`${it.name} returns to its owner's hand.`);
            break;
        }
        case 'lockReturned': if (G.lastReturned && onBf(G.lastReturned.uid) && onBf(src.uid)) { G.lastReturned.lockedBy = src.uid; log(`${G.lastReturned.card.name} can't attack or block while ${you(P) ? 'you control' : `${P.name} controls`} ${name}.`); } break;
        case 'exileGyMine': {
            const pool = gsT(P.gy).filter(x => cardFits(x, e.what)).sort((a, b) => creatureValueCard(b) - creatureValueCard(a));
            const x = pool[0];
            if (x) { pull(P.gy, x); x.exiledBy3 = src.uid; P.exile.push(x); log(`${name} exiles ${x.card.name} from the graveyard.`); }
            break;
        }
        case 'returnExiledByMe': {
            const back = P.exile.filter(x => x.exiledBy3 === src.uid);
            back.forEach(x => { pull(P.exile, x); delete x.exiledBy3; resetObj(x); if (!['instant', 'sorcery'].includes(Rx(x).kind)) { P.bf.push(x); fire('enters', { o: x }); if (Rx(x).etb.length) (G.trigQ = G.trigQ || []).push({ P, o: x, effects: Rx(x).etb }); } else P.gy.push(x); });
            log(`${back.length ? back.map(x => x.card.name).join(', ') : 'Nothing'} ${back.length === 1 ? 'returns' : 'return'} to the battlefield.`);
            break;
        }
        case 'asmoReturn': {
            const back = P.exile.filter(x => x.exiledBy2 === src.uid);
            back.forEach(x => { pull(P.exile, x); delete x.exiledBy2; P.hand.push(x); });
            P.life -= back.length;
            log(`${P.name} ${you(P) ? 'put' : 'puts'} ${back.length} card${back.length === 1 ? '' : 's'} into ${you(P) ? 'your' : 'their'} hand and ${you(P) ? 'lose' : 'loses'} ${back.length} life.`);
            break;
        }
        case 'selfToLibrary': {
            const X = G.players[src.owner];
            const zone = onBf(src.uid) ? null : X.gy.includes(src) ? 'gy' : null;
            if (onBf(src.uid)) leaveBattlefield(src, 'library');
            else if (zone) pull(X.gy, src);
            else break;
            if (X.command.includes(src)) break; // a commander goes to the command zone instead (903.9a)
            const li = X.library.indexOf(src); if (li >= 0) X.library.splice(li, 1);
            if (e.pos === 'bottom') X.library.unshift(src); else X.library.splice(Math.max(0, X.library.length - (e.pos - 1)), 0, src);
            log(`${name} is put into its owner's library ${e.pos === 'bottom' ? 'on the bottom' : 'fifth from the top'}.`);
            break;
        }
        case 'copyLastCast': {
            const it = G.stack.slice().reverse().find(x => x.kind === 'spell' && x.o === G.lastCast);
            if (!it) break;
            const r = Rx(it.o);
            if (r.kind === 'instant' || r.kind === 'sorcery') G.stack.push({ id: stackSeq++, kind: 'trigger', o: it.o, P, target: it.target, effects: withX(spellEffects(it.o), it.x), name: `Copy of ${it.name}`, copy: true });
            else G.stack.push({ id: stackSeq++, kind: 'trigger', o: src, P, target: null, effects: [{ t: 'tokenCopyCard', card: it.o.card }], name: `Copy of ${it.name}`, copy: true });
            log(`${P.name} ${you(P) ? 'copy' : 'copies'} ${it.name}.`);
            break;
        }
        case 'tokenCopyCard': tokenCopyOf(P, e.card); break;
        case 'offspringCopy': tokenCopyOf(P, src.copyOf || src.card, { p: 1, q: 1 }); break;
        case 'tokenCopy': if (t.o) for (let k = 0; k < (e.times || 1); k++) { const c = e.addType && !new RegExp(`\\b${e.addType}\\b`).test(t.o.card.type) ? { ...t.o.card, type: t.o.card.type.replace(/^(Legendary )?/, `$1${e.addType} `) } : e.flying ? { ...t.o.card, type: t.o.card.type.replace(/Legendary /, ''), text: `Flying\n${t.o.card.text || ''}` } : t.o.card; tokenCopyOf(P, c); } break;
        case 'arni': if (onBf(src.uid)) { const p = 1 + Math.max(0, ...P.bf.filter(x => isCreature(x) && x !== src).map(pow)); src.baseSet = { turn: G.turn, p, q: basePT(src, 'q') }; log(`${name}'s base power becomes ${p} until end of turn.`); } break;
        case 'stealWhile': {
            const x = t.o;
            if (!x || x.owner === P.i || !onBf(src.uid)) break;
            pull(G.players[x.owner].bf, x);
            x.realOwner = x.realOwner ?? x.owner; x.owner = P.i; x.stolenBy = src.uid; x.sick = true;
            P.bf.push(x);
            log(`${P.name} ${you(P) ? 'gain' : 'gains'} control of ${x.card.name} for as long as ${you(P) ? 'you control' : `${P.name} controls`} ${name}.`);
            break;
        }
        case 'landMana': if (t.o) { t.o.tempMana = { turn: G.turn }; log(`${t.o.card.name} taps for {G}{G}{G} this turn.`); } break;
        case 'exileHost': { const h = src.attachedTo && onBf(src.attachedTo); if (h) { log(`${h.card.name} is exiled.`); leaveBattlefield(h, 'exile'); } break; }
        case 'setBaseOtherAttacker': { const x = G.attackers.map(onBf).find(a => a && a !== src && a.owner === P.i); if (x) { x.baseSet = { turn: G.turn, p: e.p, q: e.q }; log(`${x.card.name}'s base power and toughness become ${e.p}/${e.q} until end of turn.`); } break; }
        case 'eternalize': {
            const c = src.front || src.card;
            tokenCopyOf(G.players[src.owner], { ...c, type: /\bZombie\b/.test(c.type) ? c.type : `${c.type} Zombie`, colors: ['B'], cost: '' }, { p: 4, q: 4 });
            break;
        }
        case 'unearth': {
            const X = G.players[src.owner];
            if (!X.gy.includes(src)) break;
            pull(X.gy, src); resetObj(src); X.bf.push(src);
            src.tkw.push('haste'); src.unearthed = true; src.exileAtEnd = G.turn;
            log(`${name} returns to the battlefield with haste (unearth).`);
            fire('enters', { o: src });
            if (Rx(src).etb.length) (G.trigQ = G.trigQ || []).push({ P: X, o: src, effects: Rx(src).etb });
            break;
        }
        case 'revealToLand': {
            const shown = [];
            let land = null;
            while (P.library.length) { const x = P.library.pop(); if (/\bLand\b/.test(x.card.type)) { land = x; break; } shown.push(x); }
            if (land) { resetObj(land); land.tapped = true; P.bf.push(land); fire('landfall', { o: land }); }
            P.library.unshift(...shuffle(shown));
            log(`${P.name} ${you(P) ? 'reveal' : 'reveals'} ${shown.length + (land ? 1 : 0)} card${shown.length + (land ? 1 : 0) === 1 ? '' : 's'}${land ? ` and ${you(P) ? 'put' : 'puts'} ${land.card.name} onto the battlefield tapped` : ''}.`);
            break;
        }
        case 'peer': {
            const X = t.p || P;
            const n = Math.ceil(X.library.length / 2), l = Math.ceil(X.life / 2);
            drawCards(X, n); X.life -= l;
            log(`${X.name} ${you(X) ? 'lose' : 'loses'} ${l} life (half, rounded up).`);
            break;
        }
        case 'attachSelfToMade': if (onBf(src.uid) && G.lastMade && onBf(G.lastMade.uid)) { src.attachedTo = G.lastMade.uid; log(`${name} is attached to ${G.lastMade.card.name}.`); } break;
        case 'attachSelf': if (onBf(src.uid) && t.o && onBf(t.o.uid)) { src.attachedTo = t.o.uid; log(`${name} is attached to ${t.o.card.name}.`); } break;
        case 'attachEquipToSelf': if (onBf(src.uid) && t.o && onBf(t.o.uid)) { t.o.attachedTo = src.uid; log(`${t.o.card.name} is attached to ${name}.`); } break;
        case 'attachAllEquip': {
            if (!t.o || !onBf(t.o.uid)) break;
            const eqs = P.bf.filter(x => Rx(x).isEquipment && x.attachedTo !== t.o.uid);
            if (!eqs.length || !(P.isAI || await askYes(P, `${name}: attach ${eqs.length === 1 ? eqs[0].card.name : `all ${eqs.length} Equipment`} to ${t.o.card.name}?`, { card: src && src.card }))) break;
            eqs.forEach(x => { x.attachedTo = t.o.uid; });
            log(`${eqs.map(x => x.card.name).join(', ')} ${eqs.length === 1 ? 'is' : 'are'} attached to ${t.o.card.name}.`);
            break;
        }
        case 'destroyAttachedEquip': allPerms().filter(x => x.attachedTo === t.o.uid && Rx(x).isEquipment).forEach(x => destroy(x)); break;
        case 'baseFromSrc': if (onBf(src.uid) && t.o) { t.o.baseSet = { turn: G.turn, p: pow(src), q: tou(src) }; log(`${t.o.card.name} becomes ${pow(src)}/${tou(src)} until end of turn.`); } break;
        case 'permAnimate': if (onBf(src.uid)) { src.permAnimated = { what: e.what }; log(`${name} becomes a creature with power and toughness equal to ${e.what.replace(/^the number of /, 'the number of ')}.`); } break;
        case 'exileGyCreaturesCastable': {
            const got = O.gy.filter(x => /Creature/.test(x.card.type));
            got.forEach(x => { pull(O.gy, x); x.realOwner = x.owner; x.owner = P.i; x.playUntil = 1e9; x.anyMana = true; P.exile.push(x); });
            log(`${name} exiles ${got.length} creature card${got.length === 1 ? '' : 's'} from ${O.name === 'You' ? 'your' : `${O.name}'s`} graveyard - ${P.name === 'You' ? 'you' : P.name} may cast them.`);
            break;
        }
        case 'noop': break;
        case 'dmgBlockers': Object.entries(G.blocks).filter(([a]) => Number(a) === src.uid).flatMap(([, bs]) => bs).map(onBf).filter(Boolean).forEach(b => { damage(b, e.n, src); log(`${name} deals ${e.n} to ${b.card.name}.`); }); break;
        case 'detain': { const until = G.active === P.i ? G.turn + 2 : G.turn + 1; t.o.detainedUntil = until; log(`${t.o.card.name} is detained (it can't attack, block or use abilities until ${you(P) ? 'your' : `${P.name}'s`} next turn).`); break; }
        case 'setBase': t.o.baseSet = { turn: G.turn, p: e.p, q: e.q }; t.o.tkw.push(...e.kw); if (!isCreature(t.o)) t.o.animated = { turn: G.turn, p: e.p, q: e.q, kw: e.kw }; log(`${t.o.card.name} has base power and toughness ${e.p}/${e.q} until end of turn.`); break;
        case 'animateTarget': t.o.animated = { turn: G.turn, p: e.p, q: e.q, kw: e.kw }; log(`${t.o.card.name} becomes a ${e.p}/${e.q} creature until end of turn.`); break;
        case 'punisherSac': {
            const fod = O.bf.filter(isCreature).sort((a, b) => permValue(a) - permValue(b))[0];
            const sac = fod && (O.isAI ? permValue(fod) < e.n || O.life <= e.n : await askYes(O, `${name}: sacrifice ${fod.card.name}? (Cancel = take ${e.n} damage)`, { card: src && src.card }));
            if (sac) { log(`${O.name} ${you(O) ? 'sacrifice' : 'sacrifices'} ${fod.card.name}.`); dieOrLeave(fod, 'gy'); } else { damage(O, e.n, src); log(`${name} deals ${e.n} to ${O.name}.`); }
            break;
        }
        case 'smallHitDraw': P.drawOnSmallHit = G.turn; log(`This turn, ${you(P) ? 'your' : `${P.name}'s`} creatures with power 2 or less draw a card when they hit a player.`); break;
        case 'handToBottom': if (P.hand.length) { const low = P.hand.slice().sort((a, b) => aiKeepValue(P, a) - aiKeepValue(P, b))[0]; const d = (!P.isAI && (!AUTOPLAY || window.__PICK_UI) && P.hand.length > 1) ? ((await pickCard(P, P.hand, `${name}: put a card from your hand on the bottom of your library`, { required: true })) || low) : low; pull(P.hand, d); P.library.unshift(d); log(`${P.name} ${you(P) ? 'put' : 'puts'} a card on the bottom of the library.`); } break;
        case 'removeNamed': if (onBf(src.uid) && (src.ctr[e.kind] || 0) > 0) { src.ctr[e.kind]--; G.lastDo = true; log(`${name}: a ${e.kind} counter is removed.`); } else G.lastDo = false; break;
        case 'removeAnyCounter': { const x = P.bf.find(c => c.counters > 0 || Object.values(c.ctr || {}).some(v => v > 0)); if (x) { if (x.counters > 0) x.counters--; else { const k = Object.keys(x.ctr).find(k2 => x.ctr[k2] > 0); x.ctr[k]--; } G.lastDo = true; log(`A counter is removed from ${x.card.name}.`); } else G.lastDo = false; break; }
        case 'revealTop': { const top = P.library[P.library.length - 1]; G.revealed = top || null; if (top) log(`${P.name} ${you(P) ? 'reveal' : 'reveals'} ${top.card.name}.`); break; }
        case 'aegis': t.o.aegisBy = src.uid; log(`${t.o.card.name} gains indestructible for as long as ${you(P) ? 'you control' : `${P.name} controls`} ${name}.`); break;
        case 'attachEquipLast': { const x = G.lastTargets && G.lastTargets[0] && G.lastTargets[0].o; const eq = P.bf.find(a => Rx(a).isEquipment && a.attachedTo !== (x && x.uid)); if (x && eq && onBf(x.uid)) { eq.attachedTo = x.uid; log(`${eq.card.name} is attached to ${x.card.name}.`); } break; }
        case 'tapTypeDraw': {
            const ty = PLURAL_TYPES[e.type] || e.type;
            const cands = P.bf.filter(x => isCreature(x) && !x.tapped && hasType(x, ty) && !G.attackers.includes(x.uid));
            const n = cands.length && (P.isAI || await askYes(P, `${name}: tap ${cands.length} untapped ${e.type}${cands.length === 1 ? '' : 's'} to draw ${cands.length}?`, { card: src && src.card })) ? cands.length : 0;
            cands.slice(0, n).forEach(x => { x.tapped = true; });
            if (n) drawCards(P, n);
            break;
        }
        case 'odric': {
            const team = P.bf.filter(isCreature);
            const kws = ['first strike', 'flying', 'deathtouch', 'double strike', 'haste', 'hexproof', 'indestructible', 'lifelink', 'menace', 'reach', 'skulk', 'trample', 'vigilance'].filter(k => team.some(c => has(c, k)));
            team.forEach(c => c.tkw.push(...kws));
            if (kws.length) log(`${name}: creatures ${you(P) ? 'you control' : `${P.name} controls`} gain ${kws.join(', ')} until end of turn.`);
            break;
        }
        case 'exchange': {
            const mine = G.lastTargets && G.lastTargets[0] && G.lastTargets[0].o, theirs = t.o;
            if (!mine || !theirs || !onBf(mine.uid) || !onBf(theirs.uid)) break;
            const share = ['Artifact', 'Creature', 'Enchantment', 'Land', 'Planeswalker'].some(k => mine.card.type.includes(k) && theirs.card.type.includes(k));
            if (!share) { log('They don\'t share a card type - nothing happens.'); break; }
            const A = ctrl(mine), B = ctrl(theirs);
            pull(A.bf, mine); pull(B.bf, theirs);
            mine.owner = B.i; theirs.owner = A.i; A.bf.push(theirs); B.bf.push(mine);
            log(`${A.name} and ${B.name} exchange control of ${mine.card.name} and ${theirs.card.name}.`);
            break;
        }
        case 'extort': {
            // Extort (702.101): pay {W/B} - each opponent loses 1 life and you gain 1
            const plan = planPayment(P, { ...parseCost(''), W: 1 }) || planPayment(P, { ...parseCost(''), B: 1 });
            if (!plan || !(P.isAI ? P.hand.filter(x => canPay(P, x)).length === 0 || plan.length > 0 && G.phase !== 'main1' : await askYes(P, `${name}: extort - pay {W/B} to drain 1?`, { card: src && src.card }))) break;
            plan.forEach(x => tapSource(P, x));
            const victims = foes(P);
            victims.forEach(V => { V.life -= 1; P.life += 1; });
            fire('gainLife', { P, n: victims.length });
            log(`${name} extorts: ${victims.map(V => V.name).join(', ')} ${victims.length === 1 && you(O) ? 'lose' : 'loses'} 1 life and ${P.name} ${you(P) ? 'gain' : 'gains'} ${victims.length}.`);
            break;
        }
        case 'evolve': {
            const x = G.ctxObj;
            if (!x || !onBf(src.uid) || x === src) break;
            if (pow(x) > pow(src) || tou(x) > tou(src)) { addEtbCounters(src, 1); log(`${name} evolves (+1/+1 counter).`); fire('evolved', { o: src }); }
            break;
        }
        case 'returnSelfGy': {
            const X = G.players[src.owner];
            if (!X.gy.includes(src)) break;
            pull(X.gy, src);
            if (e.bf) { resetObj(src); src.tapped = !!e.tapped; X.bf.push(src); if (e.counter) addEtbCounters(src, e.counter); log(`${name} returns to the battlefield${e.tapped ? ' tapped' : ''}.`); fire('enters', { o: src }); if (Rx(src).etb.length) (G.trigQ = G.trigQ || []).push({ P: X, o: src, effects: Rx(src).etb }); }
            else { X.hand.push(src); log(`${name} returns to ${you(X) ? 'your' : `${X.name}'s`} hand.`); }
            break;
        }
        case 'tapHost': { const h = src.attachedTo && onBf(src.attachedTo); if (h) { h.tapped = true; log(`${h.card.name} is tapped.`); } break; } // just the target, for the next effect ("target creature you control deals damage...")
        case 'biteDmg': case 'powDmg': {
            const from = e.t === 'powDmg' && Rx(src).kind === 'creature' ? src : G.lastTargets && G.lastTargets[0] && G.lastTargets[0].o;
            if (!from || (e.t === 'biteDmg' && !onBf(from.uid))) break;
            const n = Math.max(0, pow(from)) * (e.mult || 1);
            const to = t.p || t.o;
            G.lastExcess = t.o && isCreature(t.o) ? Math.max(0, n - Math.max(0, tou(t.o) - t.o.dmg)) : 0; // Contest of Claws
            damage(to, n, from); log(`${from.card.name} deals ${n} damage to ${targetName(t)}.`);
            break;
        }
        case 'fightLast': {
            const champ = G.lastTargets && G.lastTargets[0] && G.lastTargets[0].o;
            if (!champ || !onBf(champ.uid) || !onBf(t.o.uid)) break;
            log(`${champ.card.name} fights ${t.o.card.name}.`);
            damage(t.o, pow(champ), champ); damage(champ, pow(t.o), t.o); p1Fight(champ, t.o);
            break;
        }
        case 'counterPowDmg': if (G.lastCountered && G.lastCountered.kind === 'spell') { const n = Number(G.lastCountered.o.card.power) || 0, X = G.lastCountered.P; damage(X, n, src); log(`${name} deals ${n} to ${X.name}.`); } break;
        case 'oppPump': O.bf.filter(isCreature).forEach(c => { c.tp += e.p; c.tq += e.q; }); log(`Creatures ${O.name === 'You' ? 'you control' : `${O.name} controls`} get ${e.p >= 0 ? '+' : ''}${e.p}/${e.q >= 0 ? '+' : ''}${e.q} until end of turn.`); break;
        case 'doublePower': P.bf.filter(isCreature).forEach(c => { c.tp += Math.max(0, pow(c)); }); log('Each creature\'s power is doubled until end of turn.'); break;
        case 'groundCantBlock': allPerms().filter(c => isCreature(c) && !has(c, 'flying')).forEach(c => c.tkw.push('cantblock')); log('Creatures without flying can\'t block this turn.'); break;
        case 'lastAllKw': (G.lastTargets || []).forEach(x => { if (x.o && onBf(x.o.uid)) x.o.tkw.push(...e.kw); }); break;
        case 'moveCounters': { const from = G.lastTargets && G.lastTargets[0] && G.lastTargets[0].o; if (from && onBf(from.uid) && from.counters > 0) { t.o.counters += from.counters; log(`${from.counters} +1/+1 counter${from.counters === 1 ? '' : 's'} move from ${from.card.name} to ${t.o.card.name}.`); from.counters = 0; } break; }
        case 'revealHand': if (typeof reveal === 'function') reveal(O.hand, 'all', 'turn'); log(`${O.name} ${you(O) ? 'reveal' : 'reveals'} ${you(O) ? 'your' : 'their'} hand: ${O.hand.map(x => x.card.name).join(', ') || 'nothing'}.`); break;
        case 'millToLand': {
            const X = G.lastPower ? G.lastPower.P : O, gone = [];
            while (X.library.length) { const c = X.library.pop(); gone.push(c); X.gy.push(c); if (/\bLand\b/.test(c.card.type)) break; }
            log(`${X.name} ${you(X) ? 'reveal' : 'reveals'} ${gone.length} card${gone.length === 1 ? '' : 's'} to a land and ${you(X) ? 'put' : 'puts'} them into the graveyard.`);
            break;
        }
        case 'fogSelf': P.fogSelf = G.turn; log(`Combat damage that would be dealt to ${P.name === 'You' ? 'you' : P.name} this turn is prevented.`); break;
        case 'fogNoCounters': G.fogNoCounters = G.turn; log('Combat damage from creatures with no +1/+1 counters is prevented this turn.'); break;
        case 'draw': { const dleft = (!P.isAI && typeof ecDredgePrompt === 'function') ? await ecDredgePrompt(P, e.n) : e.n; if (dleft > 0) drawCards(P, dleft); break; }
        case 'gain': if (e.caveOnly && !(G.lastPutLand && hasType(G.lastPutLand, 'Cave'))) break; if (e.n <= 0) break; if (noLifeGainActive()) { log(`${P.name} can't gain life.`); break; } e = { ...e, n: e.n + lifeGainBonus(P) }; P.life += e.n; log(`${P.name} ${you(P) ? 'gain' : 'gains'} ${e.n} life.`); fire('gainLife', { P, n: e.n }); break;
        // ---- Top-1000 round 2 (2026-10-07) ----
        case 'minusCounters': { const x = t && t.o; if (!x || !onBf(x.uid)) break; if (cmdNoMinus(x)) { log(`${x.card.name} can't have -1/-1 counters put on it.`); break; } x.counters -= e.n; if (typeof ecMinusPut === 'function') ecMinusPut(x, e.n, P); log(`${x.card.name} gets ${e.n === 1 ? 'a -1/-1 counter' : `${e.n} -1/-1 counters`}.`); break; }
        case 'doubleCountersAll': { const hit = P.bf.filter(c => isCreature(c) && c.counters > 0); hit.forEach(c => putCounters(c, c.counters, P)); log(`${name}: +1/+1 counters doubled on ${hit.length ? hit.map(c => c.card.name).join(', ') : 'nothing'}.`); break; }
        case 'sacColored': G.players.forEach(X => { const hit = X.bf.filter(x => (x.card.colors || []).length); if (hit.length) log(`${X.name} ${you(X) ? 'sacrifice' : 'sacrifices'} ${hit.map(x => x.card.name).join(', ')}.`); hit.forEach(x => { fire('sacrificed', { o: x }); dieOrLeave(x, 'gy'); }); }); break;
        case 'exileGraveyards': G.players.forEach(X => { X.exile.push(...X.gy.splice(0)); }); log(`${name}: all graveyards are exiled.`); break;
        case 'doubleTeam': P.bf.filter(isCreature).forEach(c => { c.tp += pow(c); c.tq += tou(c); }); log(`${name}: creatures ${you(P) ? 'you control' : `${P.name} controls`} double their power and toughness until end of turn.`); break;
        case 'adapt': if (src && onBf(src.uid) && src.counters <= 0) { putCounters(src, e.n, P); log(`${src.card.name} adapts: ${e.n} +1/+1 counters.`); } else log(`${name}: it already has +1/+1 counters, so adapt does nothing.`); break;
        case 'eachLoses': G.players.forEach(X => { X.life -= e.n; }); log(`Each player loses ${e.n} life.`); break;
        case 'selfToTop': if (src && onBf(src.uid)) { leaveBattlefield(src, 'library'); log(`${src.card.name} is put on top of ${you(P) ? 'your' : `${P.name}'s`} library.`); } break;
        case 'sacLands': { const ls = await chooseSacN(P, P.bf.filter(x => /\bLand\b/.test(x.card.type) && x !== src), e.n, name); const pick = ls.length < e.n && src && /\bLand\b/.test(src.card.type) ? [...ls, src] : ls; if (pick.length) log(`${P.name} ${you(P) ? 'sacrifice' : 'sacrifices'} ${pick.map(x => x.card.name).join(', ')}.`); pick.forEach(x => { fire('sacrificed', { o: x }); dieOrLeave(x, 'gy'); }); break; }
        case 'roll': { const rolls = Array.from({ length: e.dice || 1 }, () => 1 + rand(e.sides)); G.lastRoll = rolls.reduce((a, b) => a + b, 0); log(`${P.name} ${you(P) ? 'roll' : 'rolls'} ${e.dice ? `${e.dice}d${e.sides}: ${rolls.join(' + ')} = ${G.lastRoll}` : `a d${e.sides}: ${G.lastRoll}`}.`); break; }
        case 'fightSelf': { const x = t && t.o; if (!x || !src || !onBf(src.uid) || !onBf(x.uid)) break; const a = Math.max(0, pow(src)), b = Math.max(0, pow(x)); damage(x, a, src); damage(src, b, x); log(`${src.card.name} fights ${x.card.name}.`); p1Fight(src, x); break; }
        case 'attachCtx': { const eq = G.ctxObj, x = t && t.o; if (!eq || !x || !onBf(eq.uid) || !Rx(eq).isEquipment) break; eq.attachedTo = x.uid; log(`${eq.card.name} is attached to ${x.card.name}.`); break; }
        case 'tributeTree': { const x = G.ctxObj; if (!x || !onBf(x.uid)) break; if (pow(x) >= 3) drawCards(P, 1); else { putCounters(x, 2, P); log(`${x.card.name} gets two +1/+1 counters.`); } break; }
        case 'heraldHorn': { const top = P.library[P.library.length - 1]; if (!top) break; const ty = chosenTypeOf(src); if (/Creature/.test(top.card.type) && hasType(top, ty) && (P.isAI || await askYes(P, `${name}: put ${top.card.name} (a ${ty}) from the top of your library into your hand?`, { card: top.card }))) { P.library.pop(); P.hand.push(top); log(`${P.name} ${you(P) ? 'reveal' : 'reveals'} ${top.card.name} and ${you(P) ? 'put' : 'puts'} it into ${you(P) ? 'your' : 'their'} hand.`); } else log(`${name}: ${P.isAI || !you(P) ? 'the top card stays.' : `the top card is ${top.card.name}.`}`); break; }
        case 'fabricate': if (src && onBf(src.uid) && (P.isAI ? isCreature(src) : await askYes(P, `Fabricate ${e.n}: put ${e.n} +1/+1 counter${e.n === 1 ? '' : 's'} on ${src.card.name}?`, { card: src.card, no: `Make ${e.n === 1 ? 'a 1/1 Servo' : `${e.n} 1/1 Servos`} instead` }))) { putCounters(src, e.n, P); log(`${src.card.name}: fabricate, ${e.n} +1/+1 counter${e.n === 1 ? '' : 's'}.`); } else await applyEffect(P, { t: 'token', n: e.n, p: 1, q: 1, name: 'colorless Servo', artifact: true, kw: [] }, null, src); break;
        case 'loseSelf': P.life -= e.n; log(`${P.name} ${you(P) ? 'lose' : 'loses'} ${e.n} life.`); break;
        case 'drain': O.life -= e.n; G.lastLost = e.n; log(`${O.name} ${you(O) ? 'lose' : 'loses'} ${e.n} life.`); break;
        case 'discard':
            for (let k = 0; k < e.n && O.hand.length; k++) { // the discarding player chooses, unless the card says "at random"
                const d = e.random ? O.hand[rand(O.hand.length)] : await chooseDiscard(O, name);
                pull(O.hand, d); O.gy.push(d); d.discardTurn = G.turn; discardByOpp(d, P); log(`${O.name} ${you(O) ? 'discard' : 'discards'} ${d.card.name}${e.random ? ' (at random)' : ''}.`);
            }
            break;
        case 'mill': doMill(O, e.n); break;
        case 'pump':
            if (e.target === 'self') { if (!onBf(src.uid)) break; t = { o: src }; }
            if (!t || !t.o) break; // the target is gone
            if (e.exileDies) t.o.exileOnDeath = G.turn;
            t.o.tp += e.p; t.o.tq += e.q; t.o.tkw.push(...e.kw);
            log(`${t.o.card.name} gets ${e.p >= 0 ? '+' : ''}${e.p}/${e.q >= 0 ? '+' : ''}${e.q}${e.kw.length ? ` and ${e.kw.join(', ')}` : ''} until end of turn.`);
            break;
        case 'token':
            if (e.forLastCtrl) { const X = G.lastPower ? G.lastPower.P : O; await applyEffect(X, { ...e, forLastCtrl: false }, null, src); break; }
            if (!e.divine && P.bf.some(a => Rx(a).divineVisit && !lostAbilities(a)) && e.n > 0) { await applyEffect(P, { ...e, p: 4, q: 4, name: 'white Angel', kw: ['flying', 'vigilance'], text: '', artifact: false, divine: true }, t, src); break; } // Divine Visitation
            if (tokenMult(P) > 1 && !e.doubled) { await applyEffect(P, { ...e, n: e.n * tokenMult(P), doubled: true }, t, src); break; }
            const madeNow = [];
            for (let k = 0; k < e.n; k++) {
                const words = e.name.split(' ');
                const colors = words.filter(w => Object.values(COLOR_NAMES).includes(w)).map(w => Object.keys(COLOR_NAMES).find(k2 => COLOR_NAMES[k2] === w));
                const sub = words.filter(w => !Object.values(COLOR_NAMES).includes(w) && w !== 'and' && w !== 'colorless').map(w => w[0].toUpperCase() + w.slice(1)).join(' ') || 'Creature';
                const card = { id: `token-${uidSeq}`, name: e.named || `${sub} token`, fullName: e.named || `${sub} token`, cost: '', cmc: 0, type: `Token ${e.legendary ? 'Legendary ' : ''}${e.artifact ? 'Artifact ' : ''}${e.enchantment ? 'Enchantment ' : ''}Creature — ${sub}`, text: [e.kw.map(k2 => k2[0].toUpperCase() + k2.slice(1)).join(', '), e.text || ''].filter(Boolean).join('\n'), power: String(e.p), toughness: String(e.q), colors, ci: colors, img: null, imgS: null, legal: {} };
                const tok = makeObj(card, P.i, { token: true });
                if (e.tkw) tok.tkw.push(...e.tkw);
                if (e.tapped) tok.tapped = true;
                P.bf.push(tok);
                G.lastMade = tok;
                madeNow.push(tok);
                fire('enters', { o: tok });
            }
            log(`${P.name} ${you(P) ? 'create' : 'creates'} ${e.n} ${e.p}/${e.q} ${e.named || e.name} token${e.n === 1 ? '' : 's'}${e.attacking ? ', tapped and attacking' : ''}.`);
            if (e.attacking) madeNow.forEach(tk => { tk.tapped = true; if (!G.attackers.includes(tk.uid)) G.attackers.push(tk.uid); });
            if (e.sacEndCombat) madeNow.forEach(tk => { tk.sacEndCombat = true; });
            if (e.sacEnd) madeNow.forEach(tk => { tk.sacAtEnd = G.turn; });
            tokenMade(P);
            if (e.artifact && !e.akThop && typeof akThopterQueue === 'function') akThopterQueue(P); // Stridehangar Automaton
            fire('creatureTokenMade', { P });
            if (!e.plusFood && !e.plusSoldier && e.n > 0) { const fa = P.bf.filter(x => Rx(x).tokenPlusFood && !lostAbilities(x)).length; for (let i = 0; i < fa; i++) makeArtifactToken(P, 'food'); } // Tippy-Toe, Terrific Partner
            if (!e.plusSoldier && e.n > 0) { const qa = P.bf.filter(x => Rx(x).tokenPlusSoldier && !lostAbilities(x)).length; for (let i = 0; i < qa; i++) await applyEffect(P, { t: 'token', n: 1, p: 1, q: 1, name: 'white Soldier', kw: [], plusSoldier: true }, null, src); } // Queen Allenal
            break;
        case 'counters': {
            const target = e.target === 'self' ? src : t.o;
            if (!onBf(target.uid)) break;
            const got = putCounters(target, e.n, P);
            log(`${target.card.name} gets ${got} +1/+1 counter${got === 1 ? '' : 's'}.`);
            // Backup (702.165): another creature also gets the abilities printed below it until end of turn
            if (e.backup && target !== src) { target.tkw.push(...(Rx(src).backupKw || [])); if ((Rx(src).backupTrig || []).length) target.mcGrant = { turn: G.turn, trig: Rx(src).backupTrig }; if ((Rx(src).backupKw || []).length) log(`${target.card.name} gains ${Rx(src).backupKw.join(', ')} until end of turn (backup).`); }
            break;
        }
        case 'tap': { t.o.tapped = true; const st = e.stun === true ? 1 : e.stun || 0; if (st) t.o.ctr.stun = (t.o.ctr.stun || 0) + st; log(`${t.o.card.name} is tapped${st ? ` and gets ${st === 1 ? 'a stun counter' : `${st} stun counters`}` : ''}.`); break; }
        case 'untap': t.o.tapped = false; log(`${t.o.card.name} untaps.`); break;
        case 'animate': if (onBf(src.uid)) { src.animated = { turn: G.turn, p: e.p, q: e.q, kw: e.kw }; log(`${src.card.name} becomes a ${e.p}/${e.q} creature until end of turn.`); } break;
        case 'exileTop': {
            const got = P.library.splice(-e.n).reverse();
            if (got.length && typeof exiledOwn === 'function') exiledOwn(P);
            got.forEach(x => { P.exile.push(x); if (e.play !== undefined) x.playUntil = G.turn + e.play; if (e.playWhile) x.playWhile = src.uid; if (e.playDmg) { x.playDmg = e.playDmg; x.playDmgSrc = src.uid; } });
            log(`${P.name} ${you(P) ? 'exile' : 'exiles'} ${got.map(x => x.card.name).join(', ') || 'nothing'} from the top of the library${e.play !== undefined ? ` (playable ${e.play ? 'until the end of the next turn' : 'this turn'})` : ''}.`);
            break;
        }
        case 'extraTurn': G.extra = G.extra || Z(); G.extra[P.i]++; log(`${P.name} will take an extra turn after this one.`); break;
        case 'transform': {
            if (!onBf(src.uid) || !src.front || !src.front.back) break;
            const was = src.card.name;
            src.card = src.card === src.front ? src.front.back : src.front;
            log(`${was} transforms into ${src.card.name}.`);
            fire('transformed', { o: src });
            break;
        }
        case 'revealTransform': {
            const top = P.library[P.library.length - 1];
            if (!top || !onBf(src.uid) || !src.front || !src.front.back) break;
            if (cardFits(top, e.what)) { log(`${P.name} ${you(P) ? 'reveal' : 'reveals'} ${top.card.name}.`); const was = src.card.name; src.card = src.card === src.front ? src.front.back : src.front; log(`${was} transforms into ${src.card.name}.`); }
            break;
        }
        case 'exileReturnTransformed': {
            if (!onBf(src.uid) || !src.front || !src.front.back) break;
            leaveBattlefield(src, 'exile');
            const X = G.players[src.owner];
            pull(X.exile, src);
            resetObj(src);
            src.card = src.front.back;
            X.bf.push(src);
            log(`${src.front.name} returns transformed as ${src.card.name}.`);
            fire('enters', { o: src });
            if (Rx(src).etb.length) (G.trigQ = G.trigQ || []).push({ P: X, o: src, effects: Rx(src).etb });
            break;
        }
        case 'untapLands': P.bf.filter(x => /\bLand\b/.test(x.card.type)).forEach(x => { x.tapped = false; }); log(`${P.name} ${you(P) ? 'untap' : 'untaps'} all lands.`); break;
        case 'freezeLast': (G.lastTargets || []).forEach(x => { if (x.o && onBf(x.o.uid)) { x.o.skipUntap = true; } }); log(`${(G.lastTargets || []).filter(x => x.o).map(x => x.o.card.name).join(', ')} won't untap next time.`); break;
        case 'protChoice': {
            const cnt = {};
            O.bf.concat(O.hand).forEach(x => (x.card.colors || []).forEach(c => { cnt[c] = (cnt[c] || 0) + 1; }));
            const c = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0] || 'R';
            t.o.tkw.push(`pro:${c}`);
            log(`${t.o.card.name} gains protection from ${COLOR_NAMES[c]} until end of turn.`);
            break;
        }
        case 'untapSelf': if (onBf(src.uid)) { src.tapped = false; log(`${src.card.name} untaps.`); } break;
        case 'exileSelf': if (onBf(src.uid)) { log(`${src.card.name} is exiled.`); leaveBattlefield(src, 'exile'); } else if (['instant', 'sorcery'].includes(Rx(src).kind)) src.exileAfter = true; break;
        case 'namedCounter': if (onBf(src.uid)) { const n = addNamedCounter(src, e.kind, e.n); log(`${src.card.name} gets ${n} ${e.kind} counter${n === 1 ? '' : 's'}.`); } break;
        case 'regen': if (onBf(src.uid)) { src.regen = (src.regen || 0) + 1; log(`${src.card.name} gets a regeneration shield.`); } break;
        case 'millSelf': { const milled = P.library.splice(-e.n).reverse(); P.gy.push(...milled); log(`${P.name} ${you(P) ? 'mill' : 'mills'} ${milled.length}.`); break; }
        case 'allPump': allPerms().filter(isCreature).forEach(c => { c.tp += e.p; c.tq += e.q; }); log(`All creatures get ${e.p >= 0 ? '+' : ''}${e.p}/${e.q >= 0 ? '+' : ''}${e.q} until end of turn.`); break;
        case 'fog': if (G.noPrevent === G.turn) { log('Damage can\'t be prevented this turn.'); break; } G.fog = G.turn; log('All combat damage this turn will be prevented.'); break;
        case 'untapLandsN': {
            const pool = P.bf.filter(x => x.tapped && /\bLand\b/.test(x.card.type));
            let ls = [];
            if (P.isAI || (AUTOPLAY && !window.__PICK_UI)) {
                ls = pool.slice().sort((a, b) => ((manaOf(b) && manaOf(b).n) || 1) - ((manaOf(a) && manaOf(a).n) || 1)).slice(0, e.n);
            } else {
                const rem = pool.slice();
                for (let k = 0; k < e.n && rem.length; k++) {
                    const pick = await pickCard(P, rem, `${name}: choose a land to untap (${k + 1} of up to ${e.n}, or Done)`, { optional: true });
                    if (!pick) break;
                    ls.push(pick);
                    pull(rem, pick);
                }
            }
            ls.forEach(x => { x.tapped = false; });
            log(`${P.name} ${you(P) ? 'untap' : 'untaps'} ${ls.length ? ls.map(x => x.card.name).join(', ') : 'no lands'}.`);
            break;
        }
        case 'extraLand': P.extraLandTurn = G.turn; log(`${P.name} may play an additional land this turn.`); break;
        case 'bounceOwnLand': {
            // Karoo lands: return a land (a tapped one, the cheapest kind, first)
            const allLs = P.bf.filter(x => /\bLand\b/.test(x.card.type)), others = allLs.filter(x => x !== src), ls = (P.isAI && others.length ? others : allLs).slice().sort((a, b) => (b.tapped - a.tapped) || (isBasic(b.card) - isBasic(a.card)) || ((a === src) - (b === src)));
            let l = ls[0];
            // a person chooses which land goes back (owner, 2026-10-23); the computer keeps its rule
            if (l && !P.isAI && ls.length > 1) l = (await pickCard(P, ls, `${name}: choose a land to return to your hand`, { required: true })) || l;
            if (l) { leaveBattlefield(l, 'hand'); log(`${P.name} ${you(P) ? 'return' : 'returns'} ${l.card.name} to hand.`); }
            break;
        }
        case 'tapAll': if (e.tp) { O.bf.filter(isCreature).forEach(x => { x.tapped = true; }); log(`${O.name}'s creatures are tapped.`); break; } allPerms().filter(x => isCreature(x) && (e.who === 'all' || x.owner !== P.i)).forEach(x => { x.tapped = true; }); log(`${e.who === 'all' ? 'All creatures are' : `${foes(P).map(F => F.name).join(', ')}'s creatures are`} tapped.`); break;
        case 'noPrevent': G.noPrevent = G.turn; if (G.fog === G.turn) G.fog = null; log('Damage can\'t be prevented this turn.'); break;
        case 'exileGy': { const n = e.all ? O.gy.length : Math.min(e.n || 1, gsT(O.gy).length); const gone = O.gy.splice(0, n); O.exile.push(...gone); log(`${name} exiles ${gone.length ? gone.map(x => x.card.name).join(', ') : 'nothing'} from ${O.name}'s graveyard.`); break; }
        case 'steal': {
            // Threaten effects: you control it until end of turn, untapped and with haste
            const x = t.o;
            if (x.owner === P.i || !onBf(x.uid)) break;
            pull(G.players[x.owner].bf, x);
            x.realOwner = x.realOwner ?? x.owner;
            x.owner = P.i; x.tapped = false; x.tkw.push('haste'); x.stolenTurn = G.turn;
            P.bf.push(x);
            log(`${P.name} ${you(P) ? 'gain' : 'gains'} control of ${x.card.name} until end of turn.`);
            break;
        }
        case 'wipe': {
            const hit = allPerms().filter(x => wipeMatches(x, e.what, P));
            log(`${name}: ${e.how === 'exile' ? 'exile' : 'destroy'} all ${e.what} (${hit.length}).`);
            G.lastWipeN = 0;
            hit.forEach(x => { if (e.how === 'exile') { leaveBattlefield(x, 'exile'); G.lastWipeN++; } else if (!has(x, 'indestructible')) { if (e.noRegen) x.regen = 0; if (x.regen) destroy(x); else { dieOrLeave(x, 'gy'); G.lastWipeN++; } } }); // regeneration shields work unless "can't be regenerated"
            break;
        }
        case 'creaturesHitOwners': allPerms().filter(isCreature).forEach(c => damage(ctrl(c), e.n, c)); log(`Each creature deals ${e.n} damage to its controller.`); break;
        case 'massBounce': {
            const hit = allPerms().filter(x => wipeMatches(x, e.what, P));
            log(`${name}: return all ${e.what} to their owners' hands (${hit.length}).`);
            hit.forEach(x => leaveBattlefield(x, 'hand'));
            break;
        }
        case 'teamPump':
            if (e.other) { P.bf.filter(c => isCreature(c) && c !== src).forEach(c => { c.tp += e.p; c.tq += e.q; c.tkw.push(...e.kw); }); log(`Other creatures ${P.name === 'You' ? 'you control' : `${P.name} controls`} get +${e.p}/+${e.q} until end of turn.`); break; }
            if (e.xFrom) { const x = e.xFrom === 'greatestPower' ? Math.max(0, ...P.bf.filter(isCreature).map(pow)) : P.bf.filter(isCreature).length; e = { ...e, p: x, q: x }; }
            P.bf.filter(c => isCreature(c) && (!e.type || hasType(c, e.type)) && !(e.notType && hasType(c, e.notType)) && (!e.attacking || G.attackers.includes(c.uid)) && (!e.minPow || pow(c) >= e.minPow) && (!e.withCounter || c.counters > 0)).forEach(c => { c.tp += e.p; c.tq += e.q; c.tkw.push(...e.kw); });
            log(`Creatures ${P.name === 'You' ? 'you control' : `${P.name} controls`} get +${e.p}/+${e.q}${e.kw.length ? ` and ${e.kw.join(', ')}` : ''} until end of turn.`);
            break;
        case 'teamCounters': {
            const hit = P.bf.filter(c => isCreature(c) && (!e.withCounter || c.counters > 0) && (!e.attacking || G.attackers.includes(c.uid)) && !(e.other && c === src) && (!e.tokenOr || c.token || hasType(c, e.tokenOr)) && (!e.type || hasType(c, e.type)));
            hit.forEach(c => putCounters(c, e.n, P));
            log(`${hit.length ? hit.map(c => c.card.name).join(', ') : 'Nothing'} ${hit.length === 1 ? 'gets' : 'get'} ${e.n} +1/+1 counter${e.n === 1 ? '' : 's'}.`);
            break;
        }
        case 'proliferate':
            await ecProliferate(P, src);
            break;
        case 'edict': {
            const victims = e.who === 'each player' ? G.players : [O];
            G.lastEdictN = 0;
            G.edictDid = [true, true];
            for (const V of victims) {
                G.edictDid[V.i] = false;
                let pool = V.bf.filter(x => e.what === 'creature' || e.what === 'creature or planeswalker' ? isCreature(x) || Rx(x).kind === 'planeswalker' : permMatches(x, e.what, V)).sort((a, b) => permValue(a) - permValue(b));
                if (e.leastPow && pool.length) { const lo = Math.min(...pool.filter(isCreature).map(pow)); pool = pool.filter(x => isCreature(x) && pow(x) === lo); }
                if (!pool.length) continue;
                // Each player chooses what they sacrifice (701.21a)
                const f = (V.isAI || AUTOPLAY || pool.length === 1 ? null : await pickCard(V, pool, `${name}: choose what to sacrifice`, { required: true })) || pool[0];
                G.edictDid[V.i] = true; log(`${V.name} ${you(V) ? 'sacrifice' : 'sacrifices'} ${f.card.name}.`); G.lastEdictN++; fire('sacrificed', { o: f }); dieOrLeave(f, 'gy');
            }
            break;
        }
        case 'loot': {
            drawCards(P, e.n);
            noteDiscard(P, Math.min(e.d, P.hand.length));
            for (let k = 0; k < e.d && P.hand.length; k++) { const d = await chooseDiscard(P, name); pull(P.hand, d); P.gy.push(d); d.discardTurn = G.turn; log(`${P.name} ${you(P) ? 'discard' : 'discards'} ${d.card.name}.`); }
            break;
        }
        case 'drawAll': G.players.filter(X => !X.out).forEach(X => drawCards(X, e.n)); break;
        case 'drawYouOpp': drawCards(P, e.n); if (O && O !== P && !O.out) drawCards(O, e.n); break; // "you and target opponent each draw"
        // ---- X spells (2026-10-06) ----
        case 'shuffleSelfIn': src.shuffleIn = true; break;
        // ---- Landfall (2026-10-06) ----
        case 'tokenCopySelf': if (onBf(src.uid) || src.card) { if (tokenMult(P) > 1 && !e.doubled) { for (let k = 0; k < tokenMult(P); k++) tokenCopyOf(P, src.front || src.card); } else tokenCopyOf(P, src.front || src.card); } break;
        case 'tapOrUntap': if (t && t.o) { t.o.tapped = t.o.owner === P.i ? false : true; log(`${t.o.card.name} is ${t.o.tapped ? 'tapped' : 'untapped'}.`); } break;
        case 'doublePow': { const c = e.target === 'self' ? (onBf(src.uid) ? src : null) : t && t.o; if (c) { const add = Math.max(0, pow(c)); c.tp += add; log(`${c.card.name}'s power is doubled (+${add}/+0) until end of turn.`); } break; }
        case 'hostPump': { const h = src.attachedTo && onBf(src.attachedTo); if (h) { h.tp += e.p; h.tq += e.q; log(`${h.card.name} gets +${e.p}/+${e.q} until end of turn.`); } break; }
        case 'animateLand': if (t && t.o) { t.o.animated = { turn: G.turn, p: e.p, q: e.q, kw: e.kw }; t.o.sick = false; log(`${t.o.card.name} becomes a ${e.p}/${e.q} creature until end of turn.`); } break;
        case 'baseSelf': if (onBf(src.uid)) { src.baseSet = { turn: G.turn, p: e.p, q: e.q }; log(`${src.card.name} is ${e.p}/${e.q} until end of turn.`); } break;
        case 'energy': P.energy = (P.energy || 0) + e.n; log(`${P.name} ${you(P) ? 'get' : 'gets'} ${e.n} energy (${P.energy}).`); break;
        case 'exileMadeAtEnd': if (G.lastMade) G.lastMade.exileAtEnd = G.turn; break;
        case 'topCreatureElseGy': { const top = P.library[P.library.length - 1]; if (!top) break; if (/Creature/.test(top.card.type)) { P.library.pop(); P.hand.push(top); log(`${P.name} ${you(P) ? 'reveal' : 'reveals'} ${top.card.name} and ${you(P) ? 'put' : 'puts'} it in hand.`); } else if (P.isAI || AUTOPLAY ? Rx(top).kind !== 'land' : await askYes(P, `${name}: put ${top.card.name} into your graveyard? (Cancel = leave it on top.)`, { card: src && src.card })) { P.library.pop(); P.gy.push(top); log(`${P.name} ${you(P) ? 'put' : 'puts'} ${top.card.name} into the graveyard.`); } break; }
        case 'massReanimate': { const back = P.gy.filter(x => cardFits(x, e.what)); back.forEach(x => putOntoBattlefield(P, x, false)); log(`${back.length} card${back.length === 1 ? '' : 's'} return to the battlefield.`); break; }
        case 'millAll': G.players.forEach(X => { const milled = X.library.splice(-e.n).reverse(); X.gy.push(...milled); log(`${X.name} ${you(X) ? 'mill' : 'mills'} ${milled.length}.`); }); break;
        case 'edictN': for (let k = 0; k < e.n; k++) await applyEffect(P, { t: 'edict', who: e.who || 'each player', what: 'creature' }, null, src); break;
        case 'dmgSweep': {
            const hit = allPerms().filter(c => isCreature(c) && (e.filt === 'all' || (e.filt === 'noFly' ? !has(c, 'flying') : e.filt === 'fly' ? has(c, 'flying') : !/Artifact/.test(c.card.type))));
            hit.forEach(c => damage(c, e.n, src));
            if (e.players) G.players.forEach(X => damage(X, e.n, src));
            log(`${name} deals ${e.n} damage to ${hit.length} creature${hit.length === 1 ? '' : 's'}${e.players ? ' and each player' : ''}.`);
            break;
        }
        case 'minusEach': allPerms().filter(isCreature).filter(c => !cmdNoMinus(c)).forEach(c => { c.counters -= e.n; if (typeof ecMinusPut === 'function') ecMinusPut(c, e.n, P); }); log(`Each creature gets ${e.n} -1/-1 counter${e.n === 1 ? '' : 's'}.`); break;
        case 'stealPerm': { const from = G.players[t.o.owner]; if (from === P) break; pull(from.bf, t.o); t.o.realOwner = t.o.realOwner ?? t.o.owner; t.o.owner = P.i; t.o.sick = true; P.bf.push(t.o); log(`${P.name} ${you(P) ? 'gain' : 'gains'} control of ${t.o.card.name}.`); break; }
        // ---- Top-1000 round (2026-10-06) ----
        case 'discardIfNoSac': for (const X of G.players) { if ((G.edictDid || [true, true])[X.i] || !X.hand.length) continue; const d = await chooseDiscard(X, name); pull(X.hand, d); X.gy.push(d); d.discardTurn = G.turn; noteDiscard(X, 1); log(`${X.name} couldn't sacrifice, so ${you(X) ? 'discard' : 'discards'} ${d.card.name}.`); } break;
        case 'lootAll': for (const X of G.players) { drawCards(X, 1); if (!X.hand.length) continue; const d = await chooseDiscard(X, name); pull(X.hand, d); X.gy.push(d); d.discardTurn = G.turn; noteDiscard(X, 1); log(`${X.name} ${you(X) ? 'discard' : 'discards'} ${d.card.name}.`); } break;
        case 'ctxPowDmg': { const from = G.ctxObj && onBf(G.ctxObj.uid) ? G.ctxObj : src; const n = Math.max(0, pow(from)); if (!n || !t) break; damage(t.p || t.o, n, from); log(`${from.card.name} deals ${n} damage to ${targetName(t)}.`); break; }
        case 'cmdToHand': { const c = P.command.find(x => x.isCommander); if (c) { pull(P.command, c); c.cmdSeenZone = 'hand'; P.hand.push(c); log(`${P.name} ${you(P) ? 'put' : 'puts'} ${c.card.name} into ${you(P) ? 'your' : 'their'} hand from the command zone.`); } break; }
        case 'foodOrTreasure': { const needMana = P.hand.some(h => Rx(h).kind !== 'land' && !canPay(P, h)); const kind = P.isAI || AUTOPLAY ? (needMana || P.life > 12 ? 'treasure' : 'food') : (await askYes(P, `${name}: create a Treasure token? (Cancel = a Food token.)`, { card: src && src.card }) ? 'treasure' : 'food'); applyEffect(P, { t: 'artToken', n: 1, kind }, null, src); break; }
        case 'activeDraws': drawCards(G.players[G.active], e.n); break;
        case 'enduring': { const X = G.players[src.owner]; if (!X.gy.includes(src)) break; pull(X.gy, src); resetObj(src); src.enchOnly = true; X.bf.push(src); log(`${src.card.name} returns to the battlefield as an enchantment (it's not a creature).`); fire('enters', { o: src }); break; }
        case 'loseAll': G.players.forEach(X => { X.life -= e.n; }); log(`Each player loses ${e.n} life.`); break;
        case 'discardAll': for (const X of G.players) { for (let k = 0; k < e.n && X.hand.length; k++) { const d = e.random ? X.hand[rand(X.hand.length)] : await chooseDiscard(X, name); pull(X.hand, d); X.gy.push(d); d.discardTurn = G.turn; log(`${X.name} ${you(X) ? 'discard' : 'discards'} ${d.card.name}${e.random ? ' (at random)' : ''}.`); } } break;
        case 'artToken': if (e.forLastCtrl) { await applyEffect(G.lastPower ? G.lastPower.P : O, { ...e, forLastCtrl: false }, null, src); break; } if (e.n <= 0) break;
            if (!e.doubled && (tokenMult(P) > 1 || (e.kind === 'treasure' && P.bf.some(a => Rx(a).extraTreasure)))) { await applyEffect(P, { ...e, n: e.n * tokenMult(P) + (e.kind === 'treasure' ? P.bf.filter(a => Rx(a).extraTreasure && !lostAbilities(a)).length : 0), doubled: true }, t, src); break; }
            { const mf = ['clue', 'food', 'treasure'].includes(e.kind) && !e.mf ? P.bf.filter(a => Rx(a).manufactor && !lostAbilities(a)).length : 0; if (mf) { for (const k2 of ['clue', 'food', 'treasure']) await applyEffect(P, { ...e, kind: k2, n: e.n * 3 ** (mf - 1), mf: true, doubled: true }, t, src); break; } }
            for (let k = 0; k < e.n; k++) { G.lastMade = makeArtifactToken(P, e.kind); if (e.tapped) G.lastMade.tapped = true; } log(`${P.name} ${you(P) ? 'create' : 'creates'} ${e.n} ${ART_TOKENS[e.kind].name} token${e.n === 1 ? '' : 's'}.`); tokenMade(P); break;
        case 'selfBounce':
            if (onBf(src.uid)) { log(`${src.card.name} returns to its owner's hand.`); leaveBattlefield(src, 'hand'); }
            else { const owner = G.players[src.owner]; if (owner.gy.includes(src)) { pull(owner.gy, src); owner.hand.push(src); log(`${src.card.name} returns to ${you(owner) ? 'your' : `${owner.name}'s`} hand.`); } }
            break;
        case 'sacSelf': if (onBf(src.uid)) { log(`${src.card.name} is sacrificed.`); dieOrLeave(src, 'gy'); } break;
        case 'fight': {
            const champ = e.self ? (onBf(src.uid) ? src : null) : P.bf.filter(isCreature).sort((a, b) => pow(b) - pow(a))[0];
            if (!champ || !t || !t.o || !onBf(t.o.uid)) { log(`${name}: nothing to fight with.`); break; }
            log(`${champ.card.name} fights ${t.o.card.name}.`);
            damage(t.o, pow(champ), champ);
            damage(champ, pow(t.o), t.o); p1Fight(champ, t.o);
            break;
        }
        case 'addMana': {
            const askCol = !P.isAI && (!AUTOPLAY || window.__PICK_UI);
            let cols;
            if (e.fromN) cols = Array(Math.max(0, e.n || 0)).fill(e.color);
            else if (e.opts) {
                if (askCol && e.opts.length > 1) {
                    const i = await pickMode(P, e.opts.map(() => []), { card: { ...src.card, text: e.opts.map(opt => `• Add ${opt.map(c => `{${c}}`).join('')}`).join('\n') } });
                    cols = (e.opts[i >= 0 && i < e.opts.length ? i : 0] || e.opts[0]).slice();
                } else {
                    cols = e.opts.slice().sort((a, b) => b.reduce((n, c) => n + (c === bestPoolColor(P) ? 2 : bestPoolColor(P, a.concat(b)) === c ? 1 : 0), 0) - a.reduce((n, c) => n + (c === bestPoolColor(P) ? 2 : bestPoolColor(P, a.concat(b)) === c ? 1 : 0), 0))[0].slice();
                }
            } else if (e.mana) cols = e.mana.slice();
            else if (e.count) cols = Array(countFn(e.count)(src)).fill(e.color);
            else if (e.choice) {
                const n = e.each ? Math.max(0, e.n || 0) : 1;
                let pick = bestPoolColor(P, e.choice);
                if (askCol && n > 0 && e.choice.length > 1) {
                    const i = await pickMode(P, e.choice.map(() => []), { card: { ...src.card, text: e.choice.map(c => `• ${COLOR_NAMES[c] || c}`).join('\n') } });
                    pick = e.choice[i >= 0 && i < e.choice.length ? i : 0] || pick;
                }
                cols = Array(n).fill(pick);
            } else {
                const n = e.anyCtr ? Math.max(0, (src.otcCtrSnap !== undefined ? src.otcCtrSnap : ((src.ctr || {})[e.anyCtr])) || 0) : e.anyPow ? Math.max(0, pow(src)) : e.anyN ? Math.max(0, e.n || 0) : (e.any || 0);
                const poolCols = e.identity && cmdrIdentity(P).filter(c => COLORS.includes(c)).length ? cmdrIdentity(P).filter(c => COLORS.includes(c)) : COLORS;
                let pick = bestPoolColor(P, poolCols);
                if (askCol && n > 0 && poolCols.length > 1) {
                    const i = await pickMode(P, poolCols.map(() => []), { card: { ...src.card, text: poolCols.map(c => `• ${COLOR_NAMES[c] || c}`).join('\n') } });
                    pick = poolCols[i >= 0 && i < poolCols.length ? i : 0] || pick;
                }
                cols = Array(n).fill(pick);
            }
            if (e.only) cols = cols.map(c => `${c}:${e.only}`);
            if (e.rider) cols = cols.map(c => `${c}!${e.rider}`);
            P.pool = (P.pool || []).concat(e.onlyType ? cols.map(c => c + ':' + e.onlyType) : cols);
            log(`${P.name} ${you(P) ? 'add' : 'adds'} ${cols.map(c => `{${c[0]}}`).join('')}${e.only ? ` (only for ${e.only} spells and abilities)` : ''} (until the step ends).`);
            break;
        }
        case 'discover': await cascade(P, src, e.n); break;
        // ---- Brudiclad deck (2026-10-07) ----
        case 'dmgOpp': if (e.n > 0) { damage(O, e.n, src); log(`${name} deals ${e.n} damage to ${O.name === 'You' ? 'you' : O.name}.`); } break;
        case 'emryMark': { const pool = gsT(P.gy).filter(x => /\bArtifact\b/.test(x.card.type) && Rx(x).support !== 'none'); const pick = P.isAI ? pool.filter(x => canPay(P, x)).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] || pool[0] : await pickCard(P, pool, `${name}: choose an artifact card you may cast from your graveyard this turn`); if (pick) { pick.gyCastTurn = G.turn; log(`${P.name} may cast ${pick.card.name} from the graveyard this turn.`); } break; }
        case 'reshape': {
            const shown = []; let hit = null;
            while (P.library.length) { const x = P.library.pop(); shown.push(x); if (/\bArtifact\b/.test(x.card.type)) { hit = x; break; } }
            if (hit) { pull(shown, hit); putOntoBattlefield(P, hit, false); if (Rx(hit).etb.length) (G.trigQ = G.trigQ || []).push({ P, o: hit, effects: Rx(hit).etb }); }
            P.library.unshift(...shuffle(shown));
            const n = shown.length + (hit ? 1 : 0);
            damage(P, n, src); log(`${name} reveals ${n} card${n === 1 ? '' : 's'}${hit ? ` and puts ${hit.card.name} onto the battlefield` : ''}; it deals ${n} damage to ${P.name === 'You' ? 'you' : P.name}.`);
            break;
        }
        case 'brudiclad': {
            const toks = P.bf.filter(x => x.token);
            if (toks.length < 2) break;
            const v = x => (isCreature(x) ? creatureValue(x) : permValue(x));
            let pick = null;
            if (P.isAI) { let best = 0; toks.forEach(c => { const gain = toks.reduce((a, x) => a + (x === c ? 0 : v(c) - v(x)), 0); if (gain > best) { best = gain; pick = c; } }); }
            else pick = await pickCard(P, toks, `${name}: choose a token; every other token you control becomes a copy of it (or None)`);
            if (!pick) break;
            const card = pick.card;
            toks.filter(x => x !== pick).forEach(x => { x.copyOf = x.copyOf || x.card; x.card = { ...card, id: `${card.id}-copy${uidSeq++}` }; });
            log(`Every other token ${P.name} ${you(P) ? 'control' : 'controls'} becomes a copy of ${card.name}.`);
            break;
        }
        case 'chaosWarp': {
            const x = t && t.o; if (!x || !onBf(x.uid)) break;
            const owner = G.players[x.realOwner ?? x.owner];
            leaveBattlefield(x, 'library');
            if (!x.token && !owner.library.includes(x) && !x.isCommander) owner.library.push(x);
            shuffle(owner.library);
            log(`${x.card.name} is shuffled into ${owner.name === 'You' ? 'your' : `${owner.name}'s`} library.`);
            const top = owner.library[owner.library.length - 1];
            if (top) { log(`${owner.name} ${you(owner) ? 'reveal' : 'reveals'} ${top.card.name}.`); if (!['instant', 'sorcery'].includes(Rx(top).kind)) { putOntoBattlefield(owner, top, false); if (Rx(top).etb.length) (G.trigQ = G.trigQ || []).push({ P: owner, o: top, effects: Rx(top).etb }); } }
            break;
        }
        case 'gearhulk': {
            const Q = O, top3 = P.library.slice(-3), mv = top3.reduce((a, x) => a + (x.card.cmc || 0), 0);
            const letDraw = Q.isAI ? Q.life <= 10 : await askYes(Q, `${name}: let ${P.name} draw three cards? (Cancel = ${P.name} mills three and you take damage equal to their total mana value)`, { card: src.card, yes: 'Let them draw', no: 'Take the damage' });
            if (letDraw) { drawCards(P, 3); log(`${Q.name} ${you(Q) ? 'let' : 'lets'} ${P.name} draw three cards.`); }
            else { const milled = P.library.splice(-3).reverse(); P.gy.push(...milled); log(`${P.name} ${you(P) ? 'mill' : 'mills'} ${milled.map(x => x.card.name).join(', ')}.`); damage(Q, mv, src); log(`${name} deals ${mv} damage to ${Q.name === 'You' ? 'you' : Q.name}.`); }
            break;
        }
        case 'factFiction': {
            const five = P.library.splice(-5).reverse();
            if (!five.length) break;
            // The opponent splits them: the best card alone against the rest
            const val = x => aiKeepValue(P, x);
            const sorted = five.slice().sort((a, b) => val(b) - val(a));
            const pileA = [sorted[0]], pileB = sorted.slice(1);
            log(`${P.name} ${you(P) ? 'reveal' : 'reveals'} ${five.map(x => x.card.name).join(', ')}; ${O.name} ${you(O) ? 'split' : 'splits'} them: ${pileA[0].card.name} | the other ${pileB.length}.`);
            const takeA = P.isAI ? val(pileA[0]) > pileB.reduce((a, x) => a + val(x), 0) * 0.6 : await askYes(P, `${name}: take ${pileA[0].card.name} alone? (Cancel = take the other ${pileB.length}: ${pileB.map(x => x.card.name).join(', ')})`, { card: pileA[0].card, yes: `Take ${pileA[0].card.name}`, no: `Take the ${pileB.length}` });
            const take = takeA ? pileA : pileB, rest = takeA ? pileB : pileA;
            P.hand.push(...take); P.gy.push(...rest);
            log(`${P.name} ${you(P) ? 'take' : 'takes'} ${take.length} card${take.length === 1 ? '' : 's'}.`);
            break;
        }
        case 'payCopyCtx': {
            const x = G.ctxObj; if (!x) break;
            const cost = parseCost(e.cost), plan = planPayment(P, cost);
            if (!plan) break;
            const yes = P.isAI ? (isCreature(x) ? creatureValue(x) >= 2 : permValue(x) >= 2) : await askYes(P, `${name}: pay ${e.cost} to make a token copy of ${x.card.name}?`, { card: x.card });
            if (!yes) break;
            planPayment(P, cost).forEach(y => tapSource(P, y));
            const tok = tokenCopyOf(P, x.front && x.card === x.front ? x.front : x.card);
            if (e.haste) { tok.tkw.push('haste'); tok.exileAtEnd = G.turn; }
            break;
        }
        case 'darettiSwap': {
            const arts = P.bf.filter(x => /\bArtifact\b/.test(x.card.type));
            const back = P.gy.filter(x => /\bArtifact\b/.test(x.card.type));
            if (!arts.length) break;
            const sac = P.isAI ? arts.sort((a, b) => permValue(a) - permValue(b))[0] : await pickCard(P, arts, `${name}: sacrifice an artifact`) || arts[0];
            log(`${P.name} ${you(P) ? 'sacrifice' : 'sacrifices'} ${sac.card.name}.`); fire('sacrificed', { o: sac }); dieOrLeave(sac, 'gy');
            const pool = back.length ? back : P.gy.filter(x => /\bArtifact\b/.test(x.card.type));
            const pick = P.isAI ? pool.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] : await pickCard(P, pool, `${name}: return an artifact card to the battlefield`);
            if (pick) { putOntoBattlefield(P, pick, false); if (Rx(pick).etb.length) (G.trigQ = G.trigQ || []).push({ P, o: pick, effects: Rx(pick).etb }); }
            break;
        }
        case 'tempt': {
            const x = t && t.o; if (!x || !onBf(x.uid)) break;
            tokenCopyOf(P, x.card);
            const take = O.isAI ? creatureValue(x) >= 4 : await askYes(O, `${name} (tempting offer): make your own token copy of ${x.card.name}? (If you do, ${P.name} gets another one.)`, { card: x.card });
            if (take) { tokenCopyOf(O, x.card); tokenCopyOf(P, x.card); log(`${O.name} ${you(O) ? 'accept' : 'accepts'} the offer.`); }
            break;
        }
        case 'reflection': if (t && t.o) { G.reflection = { card: t.o.card, turn: G.turn }; log(`The next creatures or planeswalkers to enter this turn enter as copies of ${t.o.card.name}.`); } break;
        case 'treasureMap': {
            await applyChoiceEffect(P, { t: 'scry', n: 1 }, src);
            if (!onBf(src.uid)) break;
            src.ctr.landmark = (src.ctr.landmark || 0) + 1;
            log(`${name} gets a landmark counter (${src.ctr.landmark}).`);
            if (src.ctr.landmark >= 3) { src.ctr.landmark = 0; await applyEffect(P, { t: 'transform' }, null, src); await applyEffect(P, { t: 'artToken', n: 3, kind: 'treasure' }, null, src); }
            break;
        }
        case 'battlesphere': {
            if (!onBf(src.uid)) break;
            const myr = P.bf.filter(x => x !== src && !x.tapped && isCreature(x) && hasType(x, 'Myr') && !G.attackers.includes(x.uid));
            const n = P.isAI ? myr.length : (myr.length ? await askNumber(P, `${name}: tap how many untapped Myr?`, 0, myr.length, myr.length, { card: src.card, noCancel: true }) : 0);
            if (!n) break;
            myr.slice(0, n).forEach(x => { x.tapped = true; });
            src.tp += n;
            damage(O, n, src);
            log(`${name} taps ${n} Myr, gets +${n}/+0 and deals ${n} damage to ${O.name === 'You' ? 'you' : O.name}.`);
            break;
        }
        case 'bounceAllOf': { const X = t && t.p; if (!X) break; const xs = X.bf.filter(x => !/\bLand\b/.test(x.card.type)); xs.forEach(x => { leaveBattlefield(x, 'hand'); if (x.token) pull(G.players[x.realOwner ?? x.owner].hand, x); }); log(`${xs.length} nonland permanent${xs.length === 1 ? '' : 's'} return to ${X.name === 'You' ? 'your' : `${X.name}'s`} hand.`); break; }
        case 'dmgCreaturesPws': { allPerms().filter(x => isCreature(x) || isPlaneswalker(x)).forEach(x => damage(x, e.n, src)); log(`${name} deals ${e.n} damage to each creature and each planeswalker.`); break; }
        case 'commandersHome': { const X = t && t.p; if (!X) break; X.bf.filter(x => x.isCommander).forEach(x => leaveBattlefield(x, 'exile')); break; }
        case 'putFromHand': { const pool = P.hand.filter(x => cardFits(x, e.what)); const pick = P.isAI ? pool.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] : await pickCard(P, pool, `${name}: put an ${e.what} card from your hand onto the battlefield (or None)`); if (pick) { putOntoBattlefield(P, pick, false); if (Rx(pick).etb.length) (G.trigQ = G.trigQ || []).push({ P, o: pick, effects: Rx(pick).etb }); } break; }
        case 'imprintHand': { const pool = P.hand.filter(x => cardFits(x, e.what)); const pick = P.isAI ? pool.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] : await pickCard(P, pool, `${name}: exile an ${e.what} card from your hand (or None)`); if (pick && onBf(src.uid)) { pull(P.hand, pick); P.exile.push(pick); src.imprinted = pick; log(`${P.name} ${you(P) ? 'exile' : 'exiles'} ${pick.card.name} with ${name}.`); } break; }
        case 'imprintCopy': if (src.imprinted) tokenCopyOf(P, src.imprinted.card); break;
        case 'vatImprint': {
            const x = G.ctxObj; const owner = x && G.players[x.realOwner ?? x.owner];
            if (!x || !owner || !owner.gy.includes(x) || !onBf(src.uid)) break;
            const yes = P.isAI ? !src.imprinted || creatureValue(x) > creatureValue(src.imprinted) : await askYes(P, `${name}: exile ${x.card.name} with it${src.imprinted ? ` (${src.imprinted.card.name} goes back to its graveyard)` : ''}?`, { card: x.card });
            if (!yes) break;
            if (src.imprinted) { const old = src.imprinted, ow = G.players[old.realOwner ?? old.owner]; if (pull(ow.exile, old).length) ow.gy.push(old); }
            pull(owner.gy, x); owner.exile.push(x); src.imprinted = x;
            log(`${name} exiles ${x.card.name}.`);
            break;
        }
        case 'vatCopy': if (src.imprinted) { const tok = tokenCopyOf(P, src.imprinted.card); tok.tkw.push('haste'); tok.exileAtEnd = G.turn; } break;
        case 'windfallMay': {
            // "Each player may discard their hand and draw seven cards" (Arc of Fortune): every player still in the game chooses, starting with the active
            // player and going round the table (rule 101.4), then everyone who said yes discards and draws at the same time (player report 2026-12-15:
            // only the caster and one opponent were asked)
            const order = []; for (let k = 0; k < G.players.length; k++) { const X = G.players[(G.active + k) % G.players.length]; if (alive(X)) order.push(X); }
            const takers = [];
            for (const X of order) { const yes = X.isAI ? X.hand.length <= 3 : await askYes(X, `${name}: discard your hand (${X.hand.length}) and draw ${e.n}?`, { card: src.card, yes: 'Discard and draw', no: 'Keep my hand' }); if (yes) takers.push(X); else log(`${X.name} ${you(X) ? 'keep' : 'keeps'} ${you(X) ? 'your' : 'their'} hand.`); }
            const counts = takers.map(X => { const n = X.hand.length; discardMark(X.hand); X.gy.push(...X.hand.splice(0)); noteDiscard(X, n); return n; });
            takers.forEach((X, k) => { drawCards(X, e.n); log(`${X.name} ${you(X) ? 'discard' : 'discards'} ${counts[k]} and ${you(X) ? 'draw' : 'draws'} ${e.n}.`); });
            break;
        }
        case 'discardDrawUpTo': {
            const out = [];
            for (let k = 0; k < e.n && P.hand.length; k++) {
                const lands = P.bf.filter(x => /\bLand\b/.test(x.card.type)).length;
                const pick = P.isAI ? P.hand.filter(x => !out.includes(x) && (Rx(x).kind === 'land' ? lands >= 6 : (x.card.cmc || 0) > lands + 3)).sort((a, b) => aiKeepValue(P, a) - aiKeepValue(P, b))[0] : await pickCard(P, P.hand.filter(x => !out.includes(x)), `${name}: discard a card (${k + 1} of ${e.n}; None to stop)`);
                if (!pick) break;
                out.push(pick);
            }
            out.forEach(x => { pull(P.hand, x); P.gy.push(x); x.discardTurn = G.turn; });
            if (out.length) { noteDiscard(P, out.length); drawCards(P, out.length); }
            log(`${P.name} ${you(P) ? 'discard' : 'discards'} ${out.length} and ${you(P) ? 'draw' : 'draws'} ${out.length}.`);
            break;
        }
        case 'emblem': (P.emblems = P.emblems || []).push(e.kind); log(`${P.name} ${you(P) ? 'get' : 'gets'} an emblem: artifacts that go to ${you(P) ? 'your' : 'their'} graveyard from the battlefield return at the next end step.`); break;
        case 'nextAffinity': P.nextAffinityTurn = G.turn; log(`The next spell ${P.name} ${you(P) ? 'cast' : 'casts'} this turn has affinity for artifacts.`); break;
        case 'copyEachArtifact': { const arts = P.bf.filter(x => /\bArtifact\b/.test(x.card.type)); arts.forEach(x => { const tok = tokenCopyOf(P, x.card); tok.tkw.push('haste'); tok.exileAtEnd = G.turn; }); break; }
        case 'stealArtifacts': { const xs = O.bf.filter(x => /\bArtifact\b/.test(x.card.type)); xs.forEach(x => { pull(O.bf, x); x.realOwner = x.realOwner ?? x.owner; x.owner = P.i; x.sick = true; if (x.attachedTo) x.attachedTo = null; P.bf.push(x); }); log(`${P.name} ${you(P) ? 'gain' : 'gains'} control of ${xs.length} artifact${xs.length === 1 ? '' : 's'}.`); break; }
        case 'winGame': if (O.bf.some(x => Rx(x).cantLose && !lostAbilities(x))) { log(`${O.name} can't lose the game (Platinum Angel).`); break; } endGame(P.i, `${P.name} ${you(P) ? 'win' : 'wins'} with ${name}.`); break;
        case 'nabArtifact': { const x = G.ctxObj; if (!x || !onBf(x.uid) || x.owner === P.i) break; pull(G.players[x.owner].bf, x); x.realOwner = x.realOwner ?? x.owner; x.owner = P.i; x.nabbedUntil = G.active === P.i ? G.turn + 2 : G.turn + 1; P.bf.push(x); log(`${P.name} ${you(P) ? 'gain' : 'gains'} control of ${x.card.name} until the end of ${you(P) ? 'your' : 'their'} next turn.`); break; }
        case 'hellkiteWipe': { const hit = src.hitTurn && src.hitTurn.turn === G.turn ? src.hitTurn.players : []; const xs = hit.flatMap(pi => G.players[pi].bf.filter(x => !/\bLand\b/.test(x.card.type) && (x.card.cmc || 0) === e.n)); xs.forEach(x => destroy(x)); log(`${name} destroys ${xs.length} permanent${xs.length === 1 ? '' : 's'} with mana value ${e.n}.`); break; }
        case 'dmgPartners': case 'freezePartners': {
            const foes = combatPartners(src);
            for (const x of foes) {
                if (e.t === 'dmgPartners') { damage(x, e.n, src); log(`${name} deals ${e.n} damage to ${x.card.name}.`); }
                else { x.skipUntap = true; log(`${x.card.name} doesn't untap during its controller's next untap step.`); }
            }
            break;
        }
        case 'mustAttackT': if (t && t.o) { t.o.mustAttackTurn = G.turn; log(`${t.o.card.name} attacks this turn if able.`); } break;
        case 'reaper': {
            const pool = G.players.flatMap(X => gsT(X.gy).filter(c => /Creature/.test(c.card.type)));
            const pick = P.isAI ? pool.sort((a, b) => (a.owner === P.i) - (b.owner === P.i) || (b.card.cmc || 0) - (a.card.cmc || 0))[0] : await pickCard(P, pool, `${name}: exile a creature card from a graveyard`, { required: true });
            if (!pick) { log(`${name}: there's no creature card in a graveyard.`); break; }
            const X = G.players.find(Y => Y.gy.includes(pick)); pull(X.gy, pick); X.exile.push(pick);
            log(`${name} exiles ${pick.card.name}.`);
            await applyEffect(P, { t: 'token', n: 1, p: 2, q: 2, name: 'black zombie', kw: [] }, null, src);
            break;
        }
        case 'pumpHost': { const h = src.attachedTo && onBf(src.attachedTo); if (!h) break; h.tp += e.p; h.tq += e.q; log(`${h.card.name} gets ${e.p >= 0 ? '+' : ''}${e.p}/${e.q >= 0 ? '+' : ''}${e.q} until end of turn.`); break; }
        case 'dmgYou': damage(P, e.n, src); log(`${name} deals ${e.n} damage to ${you(P) ? 'you' : P.name}.`); break;
        case 'stoneGiant': {
            const x = t && t.o; if (!x || !onBf(x.uid)) break;
            if (!(tou(x) < pow(src))) { log(`${x.card.name}'s toughness isn't less than ${name}'s power, so nothing happens.`); break; }
            x.tkw.push('flying'); x.destroyAtEnd = G.turn;
            log(`${x.card.name} gains flying until end of turn; it will be destroyed at the beginning of the next end step.`);
            break;
        }
        case 'wildHunt': {
            const x = t && t.o, wolves = P.bf.filter(w => isCreature(w) && !w.tapped && hasType(w, 'Wolf'));
            wolves.forEach(w => { w.tapped = true; fire('tapped', { o: w }); });
            if (!x || !onBf(x.uid) || !wolves.length) { log(`${name} taps ${wolves.length} Wolves.`); break; }
            const back = Math.max(0, pow(x));
            wolves.forEach(w => damage(x, Math.max(0, pow(w)), w));
            log(`${wolves.length} Wolves deal ${wolves.reduce((a, w) => a + Math.max(0, pow(w)), 0)} damage to ${x.card.name}.`);
            // Its controller divides its damage among the Wolves: kill as many as it can, smallest first
            let left = back;
            for (const w of wolves.slice().sort((a, b) => (tou(a) - a.dmg) - (tou(b) - b.dmg))) { if (left <= 0) break; const k = Math.min(left, Math.max(1, tou(w) - w.dmg)); damage(w, k, x); left -= k; log(`${x.card.name} deals ${k} damage to ${w.card.name}.`); }
            break;
        }
        case 'mirrorFate': {
            const pool = P.exile.filter(c => (c.realOwner ?? c.owner) === P.i && !c.faceDown);
            const chosen = [];
            if (P.isAI) chosen.push(...pool.slice().sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0)).slice(0, 7));
            else for (let k = 0; k < 7; k++) { const left = pool.filter(c => !chosen.includes(c)); const c = await pickCard(P, left, `${name}: choose an exiled card to put on top of your library (${k + 1} of up to 7; None to stop)`); if (!c) break; chosen.push(c); }
            const lib = P.library.splice(0); P.exile.push(...lib);
            chosen.forEach(c => pull(P.exile, c)); P.library.push(...chosen);
            log(`${name}: ${you(P) ? 'you exile your library and put' : `${P.name} exiles their library and puts`} ${chosen.length} chosen card${chosen.length === 1 ? '' : 's'} on top.`);
            break;
        }
        case 'djinnWish': {
            const c = P.library[P.library.length - 1]; if (!c) break;
            log(`${name} reveals ${c.card.name}.`);
            const isLand = Rx(c).kind === 'land', canLand = isLand && G.active === P.i && P.landsPlayed < landLimit(P);
            const castable = !isLand && (!firstTargetEffect(c) || validTargets(P, firstTargetEffect(c), c).length > 0);
            let yes = false;
            if (canLand || castable) yes = P.isAI ? true : await askYes(P, `${name}: ${isLand ? 'play' : 'cast'} ${c.card.name} without paying its mana cost? (Cancel = exile it.)`, { card: c.card });
            if (yes && canLand) { pull(P.library, c); P.hand.push(c); await playLand(P, c); break; }
            if (yes && castable && await castFreeNow(P, c, P.library)) break;
            pull(P.library, c); P.exile.push(c); log(`${c.card.name} is exiled.`);
            break;
        }
        case 'dmgPlayerAndCreatures': { const X = O; damage(X, e.n, src); X.bf.filter(isCreature).forEach(c => damage(c, e.n, src)); log(`${name} deals ${e.n} damage to ${X.name} and each creature they control.`); break; }
        case 'lifeAvatar': {
            await applyEffect(P, { t: 'token', n: 1, p: 0, q: 0, name: 'white avatar', kw: [] }, null, src);
            const tk = G.lastMade; if (tk) { tk.permAnimated = { life: true }; log(`The Avatar's power and toughness are each equal to ${you(P) ? 'your' : `${P.name}'s`} life total.`); }
            break;
        }
        case 'animateWhile': { const x = t && t.o; if (!x || !onBf(src.uid)) break; x.permAnimated = { p: e.p, q: e.q, whileSrc: src.uid }; log(`${x.card.name} becomes a ${e.p}/${e.q} creature for as long as ${name} remains on the battlefield.`); break; }
        case 'efreet': {
            const own = P.bf.filter(x => !/\bLand\b/.test(x.card.type) && !has(x, 'shroud')), theirs = O.bf.filter(x => !/\bLand\b/.test(x.card.type) && !has(x, 'shroud') && !has(x, 'hexproof') && !protFrom(x, src));
            if (!own.length) { log(`${name}'s ability has no legal target.`); break; }
            const mineT = P.isAI ? own.slice().sort((a, b) => permValue(a) - permValue(b))[0] : await pickCard(P, own, `${name}: choose a nonland permanent you control`, { required: true });
            const theirsT = [];
            if (P.isAI) theirsT.push(...theirs.slice().sort((a, b) => permValue(b) - permValue(a)).slice(0, 2));
            else for (let k = 0; k < 2; k++) { const c = await pickCard(P, theirs.filter(x => !theirsT.includes(x)), `${name}: choose up to two nonland permanents you don't control (${k + 1} of 2; None to stop)`); if (!c) break; theirsT.push(c); }
            const all = [mineT, ...theirsT].filter(Boolean), hit = all[rand(all.length)];
            log(`${name} destroys one of ${all.map(x => x.card.name).join(', ')} at random: ${hit.card.name}.`);
            destroy(hit);
            break;
        }
        case 'hiveMind': {
            const raw = G.ctxRaw, it = raw && G.stack.find(x => x.kind === 'spell' && x.o === raw.o);
            if (!it) break;
            const X = opp(it.P), fx = withX(spellEffects(it.o), it.x), te = fx.find(needsTarget);
            const tg = te ? await chooseTarget(X, te, it.o, false) : null;
            if (te && !tg) { log(`${X.name} can't copy ${it.name} - there's no legal target.`); break; }
            G.stack.push({ id: stackSeq++, kind: 'trigger', o: it.o, P: X, target: tg, effects: fx, name: `Copy of ${it.name}`, copy: true });
            log(`${X.name} ${you(X) ? 'copy' : 'copies'} ${it.name} (Hive Mind)${tg ? `, targeting ${targetName(tg)}` : ''}.`);
            break;
        }
        case 'lurking': {
            const c = P.library[P.library.length - 1]; if (!c) break;
            log(`${name} reveals ${c.card.name}.`);
            if (/Creature/.test(c.card.type)) { putOntoBattlefield(P, c, false); break; }
            const bottom = P.isAI ? (Rx(c).kind === 'land' && P.bf.filter(x => /\bLand\b/.test(x.card.type)).length >= 5) || (c.card.cmc || 0) > 5 : await askYes(P, `${name}: put ${c.card.name} on the bottom of your library?`, { card: c.card, yes: 'Bottom', no: 'Keep on top' });
            if (bottom) { pull(P.library, c); P.library.unshift(c); log(`${c.card.name} goes on the bottom.`); }
            break;
        }
        case 'sphinxAmb': {
            const X = O; if (!X.library.length) break;
            const creatures = X.library.filter(c => /Creature/.test(c.card.type)).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0));
            const pick = P.isAI ? (creatures[1] || creatures[0] || X.library[0]) : await pickCard(P, X.library.slice().sort((a, b) => a.card.name.localeCompare(b.card.name)), `${name}: search ${X.name === 'You' ? 'your' : `${X.name}'s`} library for a card`, { required: true });
            let named = null;
            if (X.isAI || AUTOPLAY) named = creatures[0] ? creatures[0].card.name : null;
            else { const names = creatures.filter((c, i) => creatures.findIndex(y => y.card.name === c.card.name) === i); const n = await pickCard(X, names, `${name}: name a card (if they found a creature with another name, they get it)`, { required: true }); named = n ? n.card.name : null; }
            log(`${X.name} ${you(X) ? 'name' : 'names'} ${named || 'nothing'}.`);
            if (pick && /Creature/.test(pick.card.type) && pick.card.name !== named) {
                const yes = P.isAI || await askYes(P, `${name}: put ${pick.card.name} onto the battlefield under your control?`, { card: pick.card });
                if (yes) { pull(X.library, pick); putOntoBattlefield(P, pick, false); pick.realOwner = X.i; log(`${P.name} ${you(P) ? 'put' : 'puts'} ${pick.card.name} onto the battlefield.`); }
            } else if (pick) log(`${pick.card.name} stays in the library.`);
            shuffle(X.library); fire('libShuffle', { P: X });
            break;
        }
        case 'xathrid': {
            const pool = P.bf.filter(x => isCreature(x) && x !== src);
            if (!pool.length) { if (onBf(src.uid)) { src.tapped = true; fire('tapped', { o: src }); } P.life -= 7; log(`${P.name} can't sacrifice a creature: ${name} taps and ${you(P) ? 'you lose' : `${P.name} loses`} 7 life.`); break; }
            const f = P.isAI || AUTOPLAY ? pool.slice().sort((a, b) => creatureValue(a) - creatureValue(b))[0] : await pickCard(P, pool, `${name}: sacrifice a creature other than ${name}`, { required: true });
            const n = Math.max(0, pow(f));
            fire('sacrificed', { o: f }); dieOrLeave(f, 'gy');
            O.life -= n; log(`${P.name} ${you(P) ? 'sacrifice' : 'sacrifices'} ${f.card.name}; ${O.name === 'You' ? 'you lose' : `${O.name} loses`} ${n} life.`);
            break;
        }
        case 'destroySelf': if (onBf(src.uid)) destroy(src); break;
        // ---- Magic 2010 (2026-10-08) ----
        case 'harmsWay': if (t) { P.harmsWay = { turn: G.turn, n: e.n, t }; log(`${name}: the next ${e.n} damage an opponent's source would deal to ${you(P) ? 'you or your' : `${P.name} or their`} permanents this turn is dealt to ${t.p ? t.p.name : t.o.card.name} instead.`); } break;
        case 'safePassage': if (G.noPrevent === G.turn) { log('Damage can\'t be prevented this turn.'); break; } P.safeTurn = G.turn; log(`All damage to ${you(P) ? 'you and creatures you control' : `${P.name} and their creatures`} is prevented this turn.`); break;
        case 'hauntingEchoes': {
            const X = O, gone = X.gy.filter(x => !isBasic(x.card));
            gone.forEach(x => { pull(X.gy, x); X.exile.push(x); });
            const names = new Set(gone.map(x => x.card.name)), lib = X.library.filter(x => names.has(x.card.name));
            lib.forEach(x => { pull(X.library, x); X.exile.push(x); });
            shuffle(X.library); fire('libShuffle', { P: X });
            log(`${name} exiles ${gone.length} card${gone.length === 1 ? '' : 's'} from ${X.name === 'You' ? 'your' : `${X.name}'s`} graveyard and ${lib.length} with the same names from their library.`);
            break;
        }
        case 'openVaults':
            for (const X of G.players) for (const x of X.gy.filter(c => /Artifact|Enchantment/.test(c.card.type) && !/Aura/.test(c.card.type))) { pull(X.gy, x); putOntoBattlefield(X, x, false); }
            break;
        case 'polymorph': {
            const x = t && t.o; if (!x || !onBf(x.uid)) break;
            const X = ctrl(x); x.regen = 0; destroy(x);
            if (onBf(x.uid)) break; // indestructible
            const shown = [];
            while (X.library.length) { const c = X.library.pop(); if (/Creature/.test(c.card.type)) { putOntoBattlefield(X, c, false); log(`${X.name === 'You' ? 'You reveal' : `${X.name} reveals`} ${shown.length} card${shown.length === 1 ? '' : 's'}, then ${c.card.name}.`); break; } shown.push(c); }
            X.library.push(...shown); shuffle(X.library);
            break;
        }
        case 'zombify': {
            const x = G.lastReturned; if (!x || !onBf(x.uid)) break;
            if (!x.front) x.front = x.card;
            x.card = { ...x.card, type: /—/.test(x.card.type) ? `${x.card.type} Zombie` : `${x.card.type} — Zombie`, colors: [...new Set([...(x.card.colors || []), 'B'])], _r: undefined };
            log(`${x.card.name} is a black Zombie in addition to its other colors and types.`);
            break;
        }
        case 'millHalf': { const k = Math.floor(O.library.length / 2); const milled = O.library.splice(O.library.length - k).reverse(); O.gy.push(...milled); log(`${O.name} ${you(O) ? 'mill' : 'mills'} ${k} (half their library).`); break; }
        case 'warpWorld': {
            const order = G.players.map(X => { const own = allPerms().filter(o => (o.realOwner ?? o.owner) === X.i); return { X, n: own.length, own }; });
            for (const { own } of order) for (const o of own) { leaveBattlefield(o, 'library'); }
            for (const { X, own } of order) {
                const nonTok = own.filter(o => !o.token && !o.isCommander).length;
                shuffle(X.library);
                const shown = X.library.splice(Math.max(0, X.library.length - nonTok));
                const first = shown.filter(c => /Artifact|Creature|\bLand\b/.test(c.card.type) && !/Aura/.test(c.card.type));
                first.forEach(c => putOntoBattlefield(X, c, false));
                const ench = shown.filter(c => !first.includes(c) && /Enchantment/.test(c.card.type) && !/Aura/.test(c.card.type));
                ench.forEach(c => putOntoBattlefield(X, c, false));
                const rest = shown.filter(c => !first.includes(c) && !ench.includes(c));
                X.library.unshift(...rest);
                log(`${X.name} ${you(X) ? 'reveal' : 'reveals'} ${shown.length} cards and ${you(X) ? 'put' : 'puts'} ${first.length + ench.length} onto the battlefield.`);
            }
            break;
        }
        // ---- Mirrodin (2026-10-08) ----
        case 'detonate': {
            const x = t && t.o; if (!x || !onBf(x.uid)) break;
            if ((x.card.cmc || 0) !== e.n) { log(`${name}: ${x.card.name}'s mana value isn't ${e.n}, so nothing happens.`); break; }
            const ctl = G.players[x.owner];
            x.regen = 0; destroy(x);
            damage(ctl, e.n, src); log(`${name} deals ${e.n} damage to ${ctl.name === 'You' ? 'you' : ctl.name}.`);
            break;
        }
        case 'sacFling': {
            const pool = P.bf.filter(isCreature);
            if (!pool.length) break;
            const f = (P.isAI ? pool.slice().sort((a, b) => (a.stolenTurn === G.turn ? -50 : 0) + creatureValue(a) - pow(a) - ((b.stolenTurn === G.turn ? -50 : 0) + creatureValue(b) - pow(b)))[0] : await pickCard(P, pool, `${name}: sacrifice a creature`)) || pool[0];
            const n = Math.max(0, pow(f));
            log(`${P.name} ${you(P) ? 'sacrifice' : 'sacrifices'} ${f.card.name}.`); fire('sacrificed', { o: f }); dieOrLeave(f, 'gy');
            if (t && targetStillOk(t)) { damage(t.p || t.o, n, src); log(`${name} deals ${n} damage to ${targetName(t)}.`); }
            break;
        }
        case 'augur': {
            const X = (t && t.p) || P;
            drawCards(X, 1);
            if (!X.hand.length) break;
            const d = X.isAI ? (X.hand.find(x => /Artifact/.test(x.card.type) && X === P && aiKeepValue(X, x) < 5) || X.hand.slice().sort((a, b) => aiKeepValue(X, a) - aiKeepValue(X, b))[0]) : await pickCard(X, X.hand, `${name}: discard a card`) || X.hand[0];
            pull(X.hand, d); X.gy.push(d); d.discardTurn = G.turn; noteDiscard(X, 1);
            log(`${X.name} ${you(X) ? 'discard' : 'discards'} ${d.card.name}.`);
            if (/Artifact/.test(d.card.type) && onBf(src.uid)) { src.tapped = false; log(`${name} untaps.`); }
            break;
        }
        case 'revealArt': { const c = P.library.pop(); if (!c) break; log(`${P.name} ${you(P) ? 'reveal' : 'reveals'} ${c.card.name}.`); if (/Artifact/.test(c.card.type)) P.hand.push(c); else P.gy.push(c); break; }
        case 'tajNar': {
            const mx = (() => { let x = 0; while (x < 20 && planPayment(P, parseCost(''), x + 1)) x++; return x; })();
            const fits = P.library.filter(x => /\bEquipment\b/.test(x.card.type));
            if (!fits.length || !mx) { if (!fits.length) libShuffle(P); break; }
            const want = Math.max(...fits.map(x => x.card.cmc || 0));
            const X = P.isAI ? Math.min(mx, want) : await askNumber(P, `${name}: pay {X} to search for an Equipment with mana value X or less? (0 = don't pay)`, 0, mx, Math.min(mx, want), { card: src.card, noCancel: true });
            if (!X) break;
            planPayment(P, parseCost(''), X).forEach(s => tapSource(P, s));
            const pool = fits.filter(x => (x.card.cmc || 0) <= X);
            const pick = P.isAI ? pool.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] : await pickCard(P, pool, `${name}: choose an Equipment (mana value ${X} or less)`);
            if (pick) putOntoBattlefield(P, pick, false);
            libShuffle(P);
            break;
        }
        case 'prisonImprint': {
            const X = (t && t.p) || O;
            const pool = X.hand.filter(x => Rx(x).kind !== 'land');
            if (!pool.length) { log(`${X.name} ${you(X) ? 'have' : 'has'} no nonland card.`); break; }
            log(`${X.name} ${you(X) ? 'reveal' : 'reveals'} ${X.hand.map(x => x.card.name).join(', ')}.`);
            const pick = P.isAI ? pool.sort((a, b) => aiKeepValue(X, b) - aiKeepValue(X, a))[0] : await pickCard(P, pool, `${name}: exile a nonland card`) || pool[0];
            pull(X.hand, pick); X.exile.push(pick); if (onBf(src.uid)) src.imprinted = pick;
            log(`${name} exiles ${pick.card.name}.`);
            break;
        }
        case 'rustElem': {
            const pool = P.bf.filter(x => x !== src && /Artifact/.test(x.card.type));
            if (pool.length) { const f = P.isAI ? pool.sort((a, b) => permValue(a) - permValue(b))[0] : await pickCard(P, pool, `${name}: sacrifice another artifact`) || pool[0]; log(`${P.name} ${you(P) ? 'sacrifice' : 'sacrifices'} ${f.card.name}.`); fire('sacrificed', { o: f }); dieOrLeave(f, 'gy'); }
            else if (onBf(src.uid)) { src.tapped = true; P.life -= 4; log(`${name} is tapped and ${P.name} ${you(P) ? 'lose' : 'loses'} 4 life.`); }
            break;
        }
        case 'peacekeeper': { const low = Math.min(...G.players.map(X => X.life)); const lows = G.players.filter(X => X.life === low); const to = lows.includes(P) && lows.length > 1 ? (P.isAI ? O : P) : lows[0]; if (to !== P && onBf(src.uid)) giveControl(src, to); break; }
        case 'coils': {
            const n = src.ctr.charge || 0;
            if (n < 5 || !onBf(src.uid)) break;
            src.ctr.charge = 0;
            const before = new Set(P.bf);
            await applyEffect(P, { t: 'token', n, p: 3, q: 1, name: 'red elemental', kw: ['haste'] }, null, src);
            P.bf.filter(x => !before.has(x) && x.token).forEach(x => { x.exileAtEnd = G.turn; });
            break;
        }
        case 'crown': if (P.handAtStart === 0) drawCards(P, 1); else { damage(P, 1, src); log(`${name} deals 1 damage to ${P.name === 'You' ? 'you' : P.name}.`); } break;
        case 'timesift': {
            for (let round = 0; round < 10; round++) {
                const shown = G.players.map(X => { const c = X.library.pop(); if (c) X.exile.push(c); return c; });
                log(`Timesifter: ${G.players.map((X, i) => `${X.name} ${shown[i] ? shown[i].card.name : 'nothing'}`).join(', ')}.`);
                const mv = shown.map(c => (c ? c.card.cmc || 0 : -1));
                if (mv[0] === mv[1]) { if (!shown.some(Boolean)) break; continue; }
                const w = mv[0] > mv[1] ? 0 : 1;
                G.extra = G.extra || Z(); G.extra[w]++;
                log(`${G.players[w].name} ${you(G.players[w]) ? 'take' : 'takes'} an extra turn after this one.`);
                break;
            }
            break;
        }
        case 'gateAether': {
            const X = G.players[G.active], c = X.library[X.library.length - 1];
            if (!c) break;
            log(`${X.name} ${you(X) ? 'reveal' : 'reveals'} ${c.card.name}.`);
            if (/Artifact|Creature|Enchantment|\bLand\b/.test(c.card.type) && Rx(c).support !== 'none') { const yes = X.isAI ? true : await askYes(X, `${name}: put ${c.card.name} onto the battlefield?`, { card: c.card }); if (yes) putOntoBattlefield(X, c, false); }
            break;
        }
        case 'fatespin': {
            const X = G.players[G.active];
            const opts = ['draw', 'main', 'combat'];
            let pick;
            if (X.isAI) pick = X.bf.some(canAttackWith) && X.hand.length > 2 ? 'draw' : X.hand.filter(x => Rx(x).kind !== 'land').length ? 'combat' : 'main';
            else { const i = await pickMode(X, [[], [], []], { card: { ...src.card, text: '• Skip your draw step\n• Skip your main phases\n• Skip your combat phase' } }); pick = opts[i >= 0 ? i : 0]; }
            X.skip = { turn: G.turn, what: pick };
            log(`${X.name} ${you(X) ? 'skip' : 'skips'} ${pick === 'draw' ? 'the draw step' : pick === 'main' ? 'the main phases' : 'combat'} this turn (Fatespinner).`);
            break;
        }
        case 'floodLand': {
            const X = G.players[G.active];
            const pool = X.bf.filter(x => /\bLand\b/.test(x.card.type) && !hasType(x, 'Island'));
            if (!pool.length) break;
            const l = X.isAI ? pool.sort((a, b) => (Rx(b).mana ? 0 : 1) - (Rx(a).mana ? 0 : 1) || (a.tapped - b.tapped))[0] : await pickCard(X, pool, `${name}: put a flood counter on a non-Island land (it becomes an Island)`) || pool[0];
            l.ctr.flood = (l.ctr.flood || 0) + 1;
            log(`${l.card.name} gets a flood counter and is an Island.`);
            break;
        }
        case 'unflood': { const lands = allPerms().filter(x => /\bLand\b/.test(x.card.type)); if (lands.length && lands.every(x => hasType(x, 'Island'))) { lands.forEach(x => { delete x.ctr.flood; }); log('All flood counters are removed.'); } break; }
        case 'gambit': {
            let wins = 0;
            while (true) {
                const won = flipCoin(P);
                if (!won) { wins = 0; log(`${P.name} ${you(P) ? 'lose' : 'loses'} a flip - ${name} has no effect.`); break; }
                wins++;
                log(`${P.name} ${you(P) ? 'win' : 'wins'} flip ${wins}.`);
                if (wins >= 3) break;
                const go = P.isAI ? (wins === 1 && O.life <= 6) || (wins === 2 && P.hand.length < 3) : await askYes(P, `${name}: you've won ${wins} flip${wins === 1 ? '' : 's'}. Flip again? (Losing a flip means no effect.)`, { card: src.card, yes: 'Flip again', no: 'Stop' });
                if (!go) break;
            }
            if (wins >= 1 && t && targetStillOk(t)) { damage(t.o, 3, src); log(`${name} deals 3 damage to ${t.o.card.name}.`); }
            if (wins >= 2) { damage(O, 6, src); log(`${name} deals 6 damage to ${O.name === 'You' ? 'you' : O.name}.`); }
            if (wins >= 3) { drawCards(P, 9); P.bf.filter(x => /\bLand\b/.test(x.card.type)).forEach(x => { x.tapped = false; }); }
            break;
        }
        case 'spoils': {
            const names = [...new Set(P.library.map(x => x.card.name))];
            if (!names.length) break;
            let nm;
            if (P.isAI) nm = P.library.slice().sort((a, b) => aiKeepValue(P, b) - aiKeepValue(P, a))[0].card.name;
            else { const pool = names.map(n => P.library.find(x => x.card.name === n)); const c = await pickCard(P, pool, `${name}: name a card`); nm = (c || pool[0]).card.name; }
            log(`${P.name} ${you(P) ? 'name' : 'names'} ${nm}.`);
            const ex = [];
            while (P.library.length) { const c = P.library.pop(); if (c.card.name === nm) { P.hand.push(c); log(`${P.name} ${you(P) ? 'find' : 'finds'} ${nm}.`); break; } ex.push(c); }
            P.exile.push(...ex); P.life -= ex.length;
            log(`${ex.length} card${ex.length === 1 ? ' is' : 's are'} exiled; ${P.name} ${you(P) ? 'lose' : 'loses'} ${ex.length} life.`);
            break;
        }
        case 'grimReminder': {
            const pool = P.library.filter(x => Rx(x).kind !== 'land');
            const cast = (G.castNames || []).filter(c => c.turn === G.turn && c.p !== P.i).map(c => c.name);
            const pick = P.isAI ? pool.find(x => cast.includes(x.card.name)) || pool.sort((a, b) => aiKeepValue(P, b) - aiKeepValue(P, a))[0] : await pickCard(P, pool, `${name}: choose a nonland card to reveal and put into your hand`);
            if (pick) { pull(P.library, pick); P.hand.push(pick); log(`${P.name} ${you(P) ? 'reveal' : 'reveals'} ${pick.card.name}.`); if (cast.includes(pick.card.name)) { O.life -= 6; log(`${O.name} cast ${pick.card.name} this turn and ${you(O) ? 'lose' : 'loses'} 6 life.`); } }
            libShuffle(P);
            break;
        }
        case 'charbelcher': {
            const shown = []; let land = null;
            while (P.library.length) { const c = P.library.pop(); if (/\bLand\b/.test(c.card.type)) { land = c; break; } shown.push(c); }
            let n = shown.length; if (land && hasType(land, 'Mountain')) n *= 2;
            log(`${name} reveals ${shown.length} nonland card${shown.length === 1 ? '' : 's'}${land ? ` and ${land.card.name}` : ''}.`);
            P.library.unshift(...shown, ...(land ? [land] : []));
            if (t && targetStillOk(t) && n) { damage(t.p || t.o, n, src); log(`${name} deals ${n} damage to ${targetName(t)}.`); }
            break;
        }
        case 'pendulum': {
            // You name a card; the opponent guesses whether it's in your hand. You draw if they guess wrong and you reveal.
            const inHand = P.hand.length > 0 && (P.isAI ? grand() < 0.5 : true);
            const guessIn = O.isAI ? grand() < 0.5 : await askYes(O, `${name}: ${P.name} named a card. Is it in their hand?`, { card: src.card, yes: 'In their hand', no: 'Not in their hand' });
            log(`${O.name} ${you(O) ? 'guess' : 'guesses'} the card is ${guessIn ? '' : 'not '}in ${P.name}'s hand.`);
            if (guessIn !== inHand) { log(`${P.name} ${you(P) ? 'reveal' : 'reveals'} the hand - wrong guess.`); drawCards(P, 1); }
            else log('Right guess - no card.');
            break;
        }
        case 'incubator': {
            const arts = P.library.filter(x => /Artifact/.test(x.card.type));
            arts.forEach(x => pull(P.library, x)); P.exile.push(...arts);
            libShuffle(P);
            if (arts.length) await applyEffect(P, { t: 'token', n: arts.length, p: 1, q: 1, name: 'colorless myr', kw: [], artifact: true }, null, src);
            break;
        }
        case 'fateCounter': if (t && t.o) { t.o.ctr.fate = (t.o.ctr.fate || 0) + 1; log(`${t.o.card.name} gets a fate counter.`); } break;
        case 'oStone': { const xs = allPerms().filter(x => !/\bLand\b/.test(x.card.type) && !(x.ctr.fate > 0)); xs.forEach(x => destroy(x)); allPerms().forEach(x => { delete x.ctr.fate; }); log(`${name} destroys ${xs.length} nonland permanent${xs.length === 1 ? '' : 's'}.`); break; }
        case 'proteus': {
            const x = t && t.o; if (!x || !onBf(x.uid)) break;
            const X = G.players[x.owner], owner = G.players[x.realOwner ?? x.owner];
            leaveBattlefield(x, 'library');
            if (!x.token && !x.isCommander && !owner.library.includes(x)) owner.library.unshift(x);
            const shown = []; let hit = null;
            while (X.library.length) { const c = X.library.pop(); if (/Creature/.test(c.card.type) && c !== x) { hit = c; break; } shown.push(c); }
            X.library.unshift(...shown);
            if (hit) putOntoBattlefield(X, hit, false);
            log(`${x.card.name} goes to the bottom of its owner's library${hit ? `; ${hit.card.name} enters` : ''}.`);
            break;
        }
        case 'castImprintCopy': {
            const c = src.imprinted; if (!c) break;
            const fx = rulesFor(c.card).spell || [];
            const yes = P.isAI ? true : await askYes(P, `${name}: cast a copy of ${c.card.name} without paying its mana cost?`, { card: c.card });
            if (yes) { G.stack.push({ id: stackSeq++, kind: 'trigger', o: src, P, target: null, effects: fx, name: `Copy of ${c.card.name}`, copy: true }); log(`${P.name} ${you(P) ? 'cast' : 'casts'} a copy of ${c.card.name}.`); fire('cast', { P, o: c }); }
            break;
        }
        case 'nimDevour': {
            const X = G.players[src.owner];
            if (!X.gy.includes(src)) break;
            putOntoBattlefield(X, src, false);
            const pool = X.bf.filter(isCreature);
            const f = (X.isAI ? pool.filter(x => x !== src).sort((a, b) => creatureValue(a) - creatureValue(b))[0] : await pickCard(X, pool, `${name}: sacrifice a creature`)) || src;
            log(`${X.name} ${you(X) ? 'sacrifice' : 'sacrifices'} ${f.card.name}.`); fire('sacrificed', { o: f }); dieOrLeave(f, 'gy');
            break;
        }
        case 'secondSunrise': for (const X of G.players) { const back = X.gy.filter(x => x.toGyTurn === G.turn && /Artifact|Creature|Enchantment|\bLand\b/.test(x.card.type)); back.forEach(x => putOntoBattlefield(X, x, false)); } break;
        case 'timetwister': for (const X of G.players) { X.library.push(...X.hand.splice(0), ...X.gy.splice(0)); libShuffle(X); log(`${X.name} ${you(X) ? 'shuffle' : 'shuffles'} hand and graveyard into the library.`); } break;
        case 'aweStrike': if (t && t.o) { t.o.aweStrike = { turn: G.turn, by: P.i }; log(`The next time ${t.o.card.name} would deal damage this turn, it's prevented.`); } break;
        case 'warElemental': if (!G.players.some(X => X !== P && X.lostTurn === G.turn) && onBf(src.uid)) { log(`No opponent was dealt damage this turn - ${name} is sacrificed.`); fire('sacrificed', { o: src }); dieOrLeave(src, 'gy'); } break;
        case 'discardUnlessArt': {
            const X = (t && t.p) || P;
            if (!X.hand.length) break;
            const arts = X.hand.filter(x => /Artifact/.test(x.card.type));
            const worst = l => l.slice().sort((a, b) => aiKeepValue(X, a) - aiKeepValue(X, b));
            let out;
            if (X.isAI) { const two = worst(X.hand).slice(0, e.n); const art = worst(arts)[0]; out = art && (two.length < e.n || aiKeepValue(X, art) <= two.reduce((a, x) => a + aiKeepValue(X, x), 0)) ? [art] : two; }
            else if (arts.length && await askYes(X, `${name}: discard an artifact card instead of ${e.n} cards?`, { card: src.card, yes: 'Discard an artifact', no: `Discard ${e.n}` })) out = [await pickCard(X, arts, 'Discard an artifact card') || arts[0]];
            else { out = []; for (let k = 0; k < e.n && X.hand.length > out.length; k++) { const c = await pickCard(X, X.hand.filter(x => !out.includes(x)), `Discard a card (${k + 1} of ${e.n})`); out.push(c || X.hand.find(x => !out.includes(x))); } }
            out.forEach(c => { pull(X.hand, c); X.gy.push(c); c.discardTurn = G.turn; });
            noteDiscard(X, out.length);
            log(`${X.name} ${you(X) ? 'discard' : 'discards'} ${out.map(c => c.card.name).join(', ')}.`);
            break;
        }
        case 'toTop': { const x = t && t.o; if (!x) break; const owner = G.players[x.realOwner ?? x.owner]; leaveBattlefield(x, 'library'); if (!x.token && !x.isCommander && !owner.library.includes(x)) owner.library.push(x); log(`${x.card.name} goes on top of its owner's library.`); break; }
        case 'toBottomOwn': { const x = t && t.o; if (!x) break; const owner = G.players[x.realOwner ?? x.owner]; leaveBattlefield(x, 'library'); if (!x.token && !x.isCommander) { if (owner.library.includes(x)) pull(owner.library, x); owner.library.unshift(x); } log(`${x.card.name} goes to the bottom of its owner's library.`); break; } // leaveBattlefield puts a card on TOP of the library: move it to the bottom (found 2026-12-16 with Bant Charm)
        case 'regenTarget': if (t && t.o) { t.o.regen = (t.o.regen || 0) + 1; log(`${t.o.card.name} gets a regeneration shield.`); } break;
        case 'regenAll': P.bf.filter(isCreature).forEach(x => { x.regen = (x.regen || 0) + 1; }); log(`Each creature ${P.name} ${you(P) ? 'control' : 'controls'} gets a regeneration shield.`); break;
        case 'exileLibrary': { const n = P.library.length; P.exile.push(...P.library.splice(0)); log(`${P.name} ${you(P) ? 'exile' : 'exiles'} ${n} cards from the library.`); break; }
        case 'shuffleSelf': libShuffle(P); log(`${P.name} ${you(P) ? 'shuffle' : 'shuffles'} the library.`); break;
        case 'untapAllMine': { const xs = P.bf.filter(x => isCreature(x) && x.tapped); xs.forEach(x => { x.tapped = false; }); mesmeric(P, xs.length); log(`${P.name}'s creatures untap.`); break; }
        case 'extraLands': P.extraLandTurn = G.turn; P.extraLandN = e.n; log(`${P.name} may play ${e.n} additional lands this turn.`); break;
        case 'putFromHandN': for (let k = 0; k < e.n; k++) { const pool = P.hand.filter(x => cardFits(x, e.what)); const pick = P.isAI ? pool.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] : await pickCard(P, pool, `${name}: put a ${e.what} card from your hand onto the battlefield (${k + 1} of up to ${e.n}; None to stop)`); if (!pick) break; putOntoBattlefield(P, pick, false); } break;
        case 'lookHand': { const X = (t && t.p) || O; log(`${P.name} ${you(P) ? 'look' : 'looks'} at ${X.name === 'You' ? 'your' : `${X.name}'s`} hand${you(P) ? `: ${X.hand.map(x => x.card.name).join(', ') || 'empty'}` : ''}.`); break; }
        case 'exileGyCard': { const X = (t && t.p) || O; if (!X.gy.length) break; const c = X.isAI ? X.gy.slice().sort((a, b) => (a.card.cmc || 0) - (b.card.cmc || 0))[0] : await pickCard(X, X.gy, `${name}: exile a card from your graveyard`) || X.gy[0]; pull(X.gy, c); X.exile.push(c); log(`${X.name} ${you(X) ? 'exile' : 'exiles'} ${c.card.name} from the graveyard.`); break; }
        case 'unattachEquip': if (t && t.o) { const eq = allPerms().filter(a => a.attachedTo === t.o.uid && /\bEquipment\b/.test(a.card.type)); eq.forEach(a => { a.attachedTo = null; }); log(`${eq.length} Equipment ${eq.length === 1 ? 'is' : 'are'} unattached from ${t.o.card.name}.`); } break;
        case 'oppHandToTop': { const X = (t && t.p) || O; if (!X.hand.length) break; const c = X.isAI ? X.hand.slice().sort((a, b) => aiKeepValue(X, a) - aiKeepValue(X, b))[0] : await pickCard(X, X.hand, `${name}: put a card from your hand on top of your library`) || X.hand[0]; pull(X.hand, c); X.library.push(c); log(`${X.name} ${you(X) ? 'put' : 'puts'} a card from hand on top of the library.`); break; }
        case 'noUntapNext': { const X = (t && t.p) || O; X.bf.filter(isCreature).forEach(x => { x.skipUntap = true; }); log(`${X.name}'s creatures don't untap during the next untap step.`); break; }
        case 'mustAttackAll': { const X = (t && t.p) || O; X.mustAttackTurn = G.turn + (G.active === X.i ? 0 : 1); log(`Creatures ${X.name} ${you(X) ? 'control' : 'controls'} attack ${G.active === X.i ? 'this' : 'next'} turn if able.`); break; }
        case 'exileWithEquip': { const x = t && t.o; if (!x) break; const eq = attachmentsOf(x.uid).filter(a => /\bEquipment\b/.test(a.card.type)); [x, ...eq].forEach(y => leaveBattlefield(y, 'exile')); log(`${name} exiles ${x.card.name}${eq.length ? ` and ${eq.map(a => a.card.name).join(', ')}` : ''}.`); break; }
        case 'exileImprint': { const x = t && t.o; if (!x || !onBf(x.uid)) break; leaveBattlefield(x, 'exile'); if (onBf(src.uid)) src.imprinted = x; log(`${name} exiles ${x.card.name}.`); break; }
        case 'helixImprint': {
            const gyOf = G.players.map(X => X.gy.filter(x => Rx(x).kind === 'sorcery'));
            const i = gyOf[O.i].length >= 2 && (!P.isAI || gyOf[O.i].length >= gyOf[P.i].length) ? O.i : gyOf[P.i].length >= 2 ? P.i : -1;
            if (i < 0) { log(`${name}: no graveyard has two sorcery cards.`); break; }
            const X = G.players[i], pool = gyOf[i];
            const a = P.isAI ? pool.sort((x, y) => (y.card.cmc || 0) - (x.card.cmc || 0))[0] : await pickCard(P, pool, `${name}: exile a sorcery card (1 of 2)`) || pool[0];
            const b = P.isAI ? pool.filter(x => x !== a)[0] : await pickCard(P, pool.filter(x => x !== a), `${name}: exile a sorcery card (2 of 2)`) || pool.find(x => x !== a);
            [a, b].forEach(x => { pull(X.gy, x); X.exile.push(x); });
            if (onBf(src.uid)) src.helix = [a.card, b.card];
            log(`${name} exiles ${a.card.name} and ${b.card.name}.`);
            break;
        }
        case 'helixCopy': {
            const cast = G.ctxRaw && G.ctxRaw.o;
            if (!src.helix || !cast) break;
            const other = src.helix.find(c => c.name !== cast.card.name);
            if (!other) break;
            const yes = P.isAI ? true : await askYes(P, `${name}: cast a copy of ${other.name} without paying its mana cost?`, { card: other });
            if (yes) { G.stack.push({ id: stackSeq++, kind: 'trigger', o: src, P, target: null, effects: rulesFor(other).spell || [], name: `Copy of ${other.name}`, copy: true }); log(`${P.name} ${you(P) ? 'cast' : 'casts'} a copy of ${other.name}.`); }
            break;
        }
        case 'attachAllEquipAll': if (onBf(src.uid)) { const eq = allPerms().filter(a => /\bEquipment\b/.test(a.card.type)); eq.forEach(a => { a.attachedTo = src.uid; }); if (eq.length) log(`${eq.map(a => a.card.name).join(', ')} ${eq.length === 1 ? 'is' : 'are'} attached to ${name}.`); } break;
        case 'dmgSelfCharge': { const n = src.ctr.charge || 0; if (n) { damage(P, n, src); log(`${name} deals ${n} damage to ${P.name === 'You' ? 'you' : P.name}.`); } break; }
        case 'chokerPass': if (onBf(src.uid)) { giveControl(src, O); src.ctr.charge = (src.ctr.charge || 0) + 1; log(`${name} gets a charge counter (${src.ctr.charge}).`); } break;
        case 'chokerAdjust': {
            if (!onBf(src.uid)) break;
            const ctl = G.players[src.owner];
            const add = P.isAI ? ctl !== P : await askYes(P, `${name}: put a charge counter on it? (Cancel = remove one)`, { card: src.card, yes: 'Put one', no: 'Remove one' });
            if (add) src.ctr.charge = (src.ctr.charge || 0) + 1; else src.ctr.charge = Math.max(0, (src.ctr.charge || 0) - 1);
            log(`${name} now has ${src.ctr.charge} charge counter${src.ctr.charge === 1 ? '' : 's'}.`);
            break;
        }
        case 'mindslave': { const X = (t && t.p) || O; X.slavedTurn = { by: P.i, from: G.turn }; log(`${P.name} will control ${X.name}'s next turn (Mindslaver).`); break; }
        case 'hostCtlLose': { const h = src.attachedTo && onBf(src.attachedTo); const X = h ? G.players[h.owner] : null; if (X) { X.life -= e.n; log(`${X.name} ${you(X) ? 'lose' : 'loses'} ${e.n} life (${name}).`); } break; }
        case 'activeSacArt': { const X = G.players[G.active]; const pool = X.bf.filter(x => /Artifact/.test(x.card.type)); if (!pool.length) break; const f = X.isAI ? pool.sort((a, b) => (a.token ? -5 : 0) + permValue(a) - ((b.token ? -5 : 0) + permValue(b)))[0] : await pickCard(X, pool, `${name}: sacrifice an artifact`) || pool[0]; log(`${X.name} ${you(X) ? 'sacrifice' : 'sacrifices'} ${f.card.name}.`); fire('sacrificed', { o: f }); dieOrLeave(f, 'gy'); break; }
        case 'urnMana': { const X = G.players[G.active]; const n = X.bf.filter(x => /Artifact/.test(x.card.type)).length; X.pool = X.pool || []; for (let k = 0; k < n; k++) X.pool.push('C'); if (n) log(`${X.name} ${you(X) ? 'add' : 'adds'} {C}×${n} (${name}).`); break; }
        case 'cullLowest': {
            const xs = allPerms().filter(x => !/\bLand\b/.test(x.card.type) && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i));
            if (!xs.length) break;
            const low = Math.min(...xs.map(x => x.card.cmc || 0)), tie = xs.filter(x => (x.card.cmc || 0) === low);
            const pick = P.isAI ? tie.sort((a, b) => (a.owner === P.i) - (b.owner === P.i) || permValue(b) - permValue(a))[0] : await pickCard(P, tie, `${name}: destroy a nonland permanent with the lowest mana value (${low})`) || tie[0];
            destroy(pick);
            break;
        }
        case 'exileCtx': { const x = G.ctxObj; if (x && onBf(x.uid)) { leaveBattlefield(x, 'exile'); log(`${name} exiles ${x.card.name}.`); } break; }
        case 'ctxCtlLoseN': { const x = G.ctxObj, n = G.ctxCount || 0; if (x && n) { const X = G.players[x.owner]; X.life -= n; log(`${X.name} ${you(X) ? 'lose' : 'loses'} ${n} life (${name}).`); } break; }
        case 'destroyBlockers': { const bs = (G.blocks[src.uid] || []).map(onBf).filter(b => b && (e.filter !== 'artifact creature' || /Artifact/.test(b.card.type))); bs.forEach(b => destroy(b)); break; }
        case 'destroyCombatPair': {
            const h = src.attachedTo && onBf(src.attachedTo); if (!h) break;
            const partners = (G.combatPairs || []).filter(x => x.turn === G.turn && (x.a === h.uid || x.b === h.uid)).map(x => onBf(x.a === h.uid ? x.b : x.a)).filter(Boolean);
            if (!partners.length) break;
            [h, ...partners].forEach(x => { if (onBf(x.uid)) destroy(x); });
            break;
        }
        case 'regrowNamed': { const c = P.gy.find(x => x.card.name === src.card.name && x !== src); const yes = c && (P.isAI || await askYes(P, `${name}: return ${c.card.name} from your graveyard to your hand?`, { card: c.card })); if (yes) { pull(P.gy, c); P.hand.push(c); log(`${c.card.name} returns to ${you(P) ? 'your' : `${P.name}'s`} hand.`); } break; }
        case 'worldslay': { const xs = allPerms().filter(x => x !== src); xs.forEach(x => destroy(x)); log(`${name} destroys ${xs.length} permanents.`); break; }
        case 'casterMana': { const X = (G.ctxRaw && G.ctxRaw.P) || P; X.pool = X.pool || []; X.pool.push(e.color); log(`${X.name} ${you(X) ? 'add' : 'adds'} {${e.color}} (${name}).`); break; }
        case 'dmgCtxPlayer': { const X = G.ctxRaw && G.ctxRaw.P; if (X) { damage(X, e.n, src); log(`${name} deals ${e.n} damage to ${X.name === 'You' ? 'you' : X.name}.`); } break; }
        case 'confusion': {
            const x = G.ctxObj; if (!x || !onBf(x.uid)) break;
            const X = G.players[x.owner], Y = opp(X);
            const kinds = ['Artifact', 'Creature', 'Enchantment'].filter(k => new RegExp(`\\b${k}\\b`).test(x.card.type));
            const pool = Y.bf.filter(y => kinds.some(k => new RegExp(`\\b${k}\\b`).test(y.card.type)) && !has(y, 'shroud') && !(has(y, 'hexproof')));
            if (!pool.length) break;
            const pick = X.isAI ? pool.sort((a, b) => permValue(b) - permValue(a))[0] : await pickCard(X, pool, `Confusion in the Ranks: exchange ${x.card.name} for a permanent of the same type`) || pool[0];
            giveControl(x, Y); giveControl(pick, X);
            log(`${x.card.name} and ${pick.card.name} change controllers.`);
            break;
        }
        case 'borrowActs': if (t && t.o && onBf(src.uid)) { src.borrowed = { turn: G.turn, acts: actsOf(t.o).filter(a => !a.loyalty) }; log(`${name} gains ${t.o.card.name}'s activated abilities until end of turn.`); } break;
        case 'razorBarrier': {
            if (!t || !t.o) break;
            const cols = COLORS.filter(c => O.bf.some(x => (x.card.colors || []).includes(c)));
            const arts = O.bf.filter(x => /Artifact/.test(x.card.type)).length;
            let k;
            if (P.isAI) k = arts > O.bf.filter(x => (x.card.colors || []).includes(cols[0])).length ? 'artifacts' : cols[0] || 'artifacts';
            else { const i = await pickMode(P, [[], ...COLORS.map(() => [])], { card: { ...src.card, text: ['• Artifacts', ...COLORS.map(c => `• ${COLOR_NAMES[c]}`)].join('\n') } }); k = i <= 0 ? 'artifacts' : COLORS[i - 1]; }
            t.o.tkw.push(k === 'artifacts' ? 'pro:artifacts' : `pro:${k}`);
            log(`${t.o.card.name} gains protection from ${k === 'artifacts' ? 'artifacts' : COLOR_NAMES[k]} until end of turn.`);
            break;
        }
        case 'preventNext': { const x = t && (t.p || t.o); if (x) { x.prevent = { turn: G.turn, n: ((x.prevent && x.prevent.turn === G.turn) ? x.prevent.n : 0) + e.n }; log(`The next ${e.n} damage to ${targetName(t)} this turn is prevented.`); } break; }
        case 'mournerShield': {
            const ex = src.imprinted; if (!ex) break;
            const cols = ex.card.colors || [];
            const pool = O.bf.filter(x => (x.card.colors || []).some(c => cols.includes(c)));
            if (!pool.length) { log(`${name}: no source shares a color with ${ex.card.name}.`); break; }
            const pick = P.isAI ? pool.sort((a, b) => pow(b) - pow(a))[0] : await pickCard(P, pool, `${name}: prevent all damage from a source this turn`) || pool[0];
            pick.noDmgTurn = G.turn; log(`All damage ${pick.card.name} would deal this turn is prevented.`);
            break;
        }
        case 'permAnimatePT': if (onBf(src.uid)) { src.permAnimated = { p: e.p, q: e.q }; src.card = { ...src.card, type: /Creature/.test(src.card.type) ? src.card.type : `${src.card.type.replace(/^(Land)/, 'Artifact Creature Land')} — Elemental` }; log(`${name} becomes a ${e.p}/${e.q} Elemental artifact creature that's still a land.`); } break;
        case 'dmgAttackersNoFly': { const xs = G.attackers.map(onBf).filter(x => x && !has(x, 'flying')); xs.forEach(x => damage(x, e.n, src)); log(`${name} deals ${e.n} damage to each attacking creature without flying (${xs.length}).`); break; }
        case 'exileUntilLeaves': { const x = t && t.o; if (!x || !onBf(x.uid) || !onBf(src.uid)) break; leaveBattlefield(x, 'exile'); const X = G.players[x.owner]; if (X.exile.includes(x)) x.exiledBy = src.uid; log(`${name} exiles ${x.card.name}.`); break; }
        case 'glissa': { const x = t && t.o; if (!x) break; const unspent = (P.pool || []).length; if ((x.card.cmc || 0) === unspent) destroy(x); else log(`${name}: ${x.card.name}'s mana value isn't ${unspent} (your unspent mana).`); break; }
        case 'namedCounterTarget': if (t && t.o) { addNamedCounter(t.o, e.kind, e.n); log(`${t.o.card.name} gets a ${e.kind} counter.`); } break;
        case 'loyaltyFracture': {
            const h = src.attachedTo && onBf(src.attachedTo), by = G.ctxRaw && G.ctxRaw.by;
            if (!h || by === undefined || by === h.owner) break;
            giveControl(h, G.players[by]);
            log(`${G.players[by].name} ${you(G.players[by]) ? 'gain' : 'gains'} control of ${h.card.name} (Fractured Loyalty).`);
            break;
        }
        case 'scytheReturn': {
            const c = G.players.flatMap(X => X.gy).find(x => x.uid === e.uid);
            if (!c || !onBf(src.uid)) break;
            const was = c.owner;
            putOntoBattlefield(P, c, false);
            if (was !== P.i) c.realOwner = was;
            src.attachedTo = c.uid;
            log(`${c.card.name} returns under ${P.name}'s control, and ${name} is attached to it.`);
            break;
        }
        // ---- Gitrog deck (2026-10-08) ----
        case 'blackSun': { const xs = allPerms().filter(x => isCreature(x) && (x.card.cmc || 0) <= e.n); log(`${name}: ${xs.length} creature${xs.length === 1 ? '' : 's'} with mana value ${e.n} or less lose all abilities and are destroyed.`); xs.forEach(x => { if (onBf(x.uid)) dieOrLeave(x, 'gy'); }); break; }
        case 'espers': {
            const got = []; G.players.filter(X => X !== P).forEach(X => { got.push(...X.gy.filter(x => /Creature/.test(x.card.type))); X.exile.push(...X.gy.splice(0)); });
            log(`${name} exiles ${O.name === 'You' ? 'your' : `${O.name}'s`} graveyard.`);
            const pick = P.isAI ? got.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] : await pickCard(P, got, `${name}: choose a creature card exiled this way (a token copy that's only an artifact), or None`);
            if (pick) { const c = pick.front || pick.card; tokenCopyOf(P, { ...c, type: 'Artifact', power: undefined, toughness: undefined }); }
            break;
        }
        case 'thrinax': P.thrinaxN = P.thrinaxTurn === G.turn ? (P.thrinaxN || 0) + 1 : 1; P.thrinaxTurn = G.turn; log(`Until end of turn, whenever a nontoken creature ${P.name} ${you(P) ? 'control' : 'controls'} dies, ${you(P) ? 'you create' : 'they create'} Saprolings equal to its power.`); break;
        case 'emissary': {
            const cs = P.bf.filter(isCreature).length;
            const myVote = P.isAI ? (cs >= 3 ? 'security' : 'profit') : (await askYes(P, `${name}: vote for profit (2 Treasures per profit vote) or security (+1/+1 counters on each of your creatures per security vote)?`, { card: src.card, yes: 'Profit', no: 'Security' }) ? 'profit' : 'security');
            const oppVote = O.isAI ? (cs > 2 ? 'profit' : 'security') : (await askYes(O, `${name}: vote for profit (${P.name} gets 2 Treasures) or security (+1/+1 counters on each of ${P.name}'s creatures)?`, { card: src.card, yes: 'Profit', no: 'Security' }) ? 'profit' : 'security');
            const votes = [myVote, oppVote], profit = votes.filter(v => v === 'profit').length, sec = 2 - profit;
            log(`Votes: ${P.name} ${myVote}, ${O.name} ${oppVote}.`);
            if (profit) await applyEffect(P, { t: 'artToken', n: 2 * profit, kind: 'treasure' }, null, src);
            if (sec) P.bf.filter(isCreature).forEach(x => putCounters(x, sec, P));
            if (sec) log(`Each creature ${P.name} ${you(P) ? 'control' : 'controls'} gets ${sec} +1/+1 counter${sec === 1 ? '' : 's'}.`);
            break;
        }
        case 'willow': {
            const pool = P.bf.filter(x => x !== src && (isCreature(x) || x.token));
            const foes = O.bf.filter(x => isCreature(x) && !has(x, 'shroud') && !has(x, 'hexproof') && !protFrom(x, src));
            if (!pool.length || !foes.length) break;
            const f0 = pool.slice().sort((a, b) => (a.token ? -5 : 0) + permValue(a) - ((b.token ? -5 : 0) + permValue(b)))[0];
            const f = P.isAI ? (foes.some(x => tou(x) - x.dmg <= 2 && creatureValue(x) > permValue(f0)) ? f0 : null) : await pickCard(P, pool, `${name}: sacrifice another creature or a token (or None)`);
            if (!f) break;
            log(`${P.name} ${you(P) ? 'sacrifice' : 'sacrifices'} ${f.card.name}.`); fire('sacrificed', { o: f }); dieOrLeave(f, 'gy');
            const te = { t: 'pump', target: 'creature', theirs: true, good: false, p: -2, q: -2, kw: [] };
            const tt = await chooseTarget(P, te, src, false);
            if (tt && targetStillOk(tt)) await applyEffect(P, te, tt, src);
            break;
        }
        case 'shadowThrow': {
            const pool = P.bf.filter(x => x !== src && !/\bLand\b/.test(x.card.type));
            if (!pool.length) break;
            const f0 = pool.slice().sort((a, b) => (a.token ? -5 : 0) + permValue(a) - (a.card.cmc || 0) - ((b.token ? -5 : 0) + permValue(b) - (b.card.cmc || 0)))[0];
            const f = P.isAI ? (permValue(f0) <= 4 || O.life <= (f0.card.cmc || 0) ? f0 : null) : await pickCard(P, pool, `${name}: sacrifice another nonland permanent (or None)`);
            if (!f) break;
            const mv = f.card.cmc || 0;
            log(`${P.name} ${you(P) ? 'sacrifice' : 'sacrifices'} ${f.card.name}.`); fire('sacrificed', { o: f }); dieOrLeave(f, isCreature(f) ? 'gy' : 'gy');
            drawCards(P, 2);
            G.players.filter(X => X !== P).forEach(X => { X.life -= mv; log(`${X.name} ${you(X) ? 'lose' : 'loses'} ${mv} life.`); });
            break;
        }
        case 'gitrogRide': {
            const pool = src.saddledTurn === G.turn ? (src.saddlers || []).map(onBf).filter(x => x && x.owner === P.i && isCreature(x)) : [];
            if (!pool.length) break;
            const f = P.isAI ? pool.sort((a, b) => pow(b) - pow(a))[0] : await pickCard(P, pool, `${name}: sacrifice a creature that saddled it (draw cards and put lands onto the battlefield), or None`);
            if (!f) break;
            const X = Math.max(0, pow(f));
            log(`${P.name} ${you(P) ? 'sacrifice' : 'sacrifices'} ${f.card.name} (power ${X}).`); fire('sacrificed', { o: f }); dieOrLeave(f, 'gy');
            drawCards(P, X);
            for (let k = 0; k < X; k++) {
                const lands = P.hand.filter(x => Rx(x).kind === 'land');
                const l = P.isAI ? lands[0] : await pickCard(P, lands, `${name}: put a land card from your hand onto the battlefield tapped (${k + 1} of up to ${X}; None to stop)`);
                if (!l) break;
                putOntoBattlefield(P, l, true);
            }
            break;
        }
        case 'conscription': {
            const pool = G.players.filter(X => X !== P).flatMap(X => gsT(X.gy).filter(x => /Creature/.test(x.card.type) && Rx(x).kind === 'creature'));
            const pick = P.isAI ? pool.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] : await pickCard(P, pool, `${name}: choose a creature card from an opponent's graveyard`);
            if (!pick) break;
            const X = G.players[pick.owner];
            putOntoBattlefield(P, pick, true); pick.realOwner = X.i;
            X.exile.push(...X.gy.splice(0));
            log(`${X.name === 'You' ? 'Your' : `${X.name}'s`} graveyard is exiled.`);
            break;
        }
        case 'onceFuture': {
            const adamant = (src.greenSpent || 0) >= 3;
            const first = await pickCard(P, gsT(P.gy).filter(x => x !== src), `${name}: return a card from your graveyard to your hand`);
            if (first) { pull(P.gy, first); P.hand.push(first); log(`${first.card.name} returns to ${you(P) ? 'your' : `${P.name}'s`} hand.`); }
            const second = await pickCard(P, gsT(P.gy).filter(x => x !== src), `${name}: ${adamant ? 'return another card to your hand' : 'put another card on top of your library'} (or None)`);
            if (second) { pull(P.gy, second); if (adamant) { P.hand.push(second); log(`${second.card.name} returns to hand too (adamant).`); } else { P.library.push(second); log(`${P.name} ${you(P) ? 'put' : 'puts'} ${second.card.name} on top of the library.`); } }
            src.exileAfter = true;
            break;
        }
        case 'rejoin': {
            const milled = P.library.splice(-3).reverse(); P.gy.push(...milled);
            log(`${P.name} ${you(P) ? 'mill' : 'mills'} ${milled.map(x => x.card.name).join(', ') || 'nothing'}.`);
            const pool = P.gy.filter(x => Rx(x).kind === 'creature');
            if (!pool.length) break;
            // The opponent chooses (the weakest)
            const pick = O.isAI ? pool.slice().sort((a, b) => (a.card.cmc || 0) - (b.card.cmc || 0))[0] : (await pickCard(O, pool, `${name}: choose a creature card in ${P.name}'s graveyard for them to return`)) || pool[0];
            putOntoBattlefield(P, pick, false);
            break;
        }
        case 'exileGyGain': { const X = t && t.p; if (!X) break; const n = X.gy.length; X.exile.push(...X.gy.splice(0)); if (n) { P.life += n; fire('gainLife', { P, n }); } log(`${name} exiles ${n} card${n === 1 ? '' : 's'} from ${X.name === 'You' ? 'your' : `${X.name}'s`} graveyard; ${P.name} ${you(P) ? 'gain' : 'gains'} ${n} life.`); break; }
        case 'upheaval': {
            let left = P.gy.filter(x => /Creature/.test(x.card.type)).length;
            const mine = () => P.bf.filter(x => isCreature(x) && !has(x, 'shroud'));
            if (!left || !mine().length) break;
            if (P.isAI) { const best = mine().sort((a, b) => creatureValue(b) - creatureValue(a))[0]; const got = putCounters(best, left, P); log(`${best.card.name} gets ${got} +1/+1 counters.`); break; }
            while (left > 0 && mine().length) {
                const c = await pickCard(P, mine(), `${name}: choose a creature for +1/+1 counters (${left} left)`);
                if (!c) break;
                const n = await askNumber(P, `How many of the ${left} counters on ${c.card.name}?`, 1, left, left, { card: c.card, noCancel: true });
                const got = putCounters(c, n || 1, P); log(`${c.card.name} gets ${got} +1/+1 counter${got === 1 ? '' : 's'}.`);
                left -= n || 1;
            }
            break;
        }
        case 'victimize': {
            const chosen = [];
            for (let k = 0; k < 2; k++) { const pool = gsT(P.gy).filter(x => Rx(x).kind === 'creature' && !chosen.includes(x)); const c = await pickCard(P, pool, `${name}: choose a creature card in your graveyard (${k + 1} of 2)`); if (c) chosen.push(c); }
            const pool = P.bf.filter(isCreature);
            if (!pool.length) { log(`${name}: no creature to sacrifice.`); break; }
            const f = (P.isAI ? null : await pickCard(P, pool, `${name}: sacrifice a creature`)) || sacFodder(P, src, 'creature');
            log(`${P.name} ${you(P) ? 'sacrifice' : 'sacrifices'} ${f.card.name}.`); fire('sacrificed', { o: f }); dieOrLeave(f, 'gy');
            chosen.filter(x => gsT(P.gy).includes(x)).forEach(x => putOntoBattlefield(P, x, true));
            break;
        }
        case 'powDoubleN': { if (!t || !t.o) break; const p = Math.max(0, pow(t.o)), k = Math.min(Number(e.n) || 0, 20), add = p * (2 ** k - 1); t.o.tp += add; log(`${t.o.card.name}'s power is doubled ${k} time${k === 1 ? '' : 's'} (+${add}/+0).`); break; }
        case 'oppLoseCounters': G.players.filter(X => X !== P).forEach(X => { X.poison = 0; X.energy = 0; X.exp = 0; log(`${X.name} ${you(X) ? 'lose' : 'loses'} all counters.`); }); break;
        case 'removeAllCounters': if (t && t.o) { t.o.counters = 0; t.o.ctr = {}; log(`All counters are removed from ${t.o.card.name}.`); } break;
        case 'oppExileTop': G.players.filter(X => X !== P).forEach(X => { const got = X.library.splice(-e.n).reverse(); X.exile.push(...got); log(`${X.name} ${you(X) ? 'exile' : 'exiles'} the top ${got.length} card${got.length === 1 ? '' : 's'} of the library.`); }); break;
        case 'grantEscape': P.lockerTurn = G.turn; P.lockerCost = parseCost(e.cost); P.lockerN = e.n; log(`Until end of turn, creature cards in ${you(P) ? 'your' : `${P.name}'s`} graveyard have escape ${e.cost} (exile ${e.n} other cards).`); break;
        case 'castBattleBack': {
            const X = G.players[src.owner];
            if (!X.exile.includes(src) || !src.front || !src.front.back) break;
            src.card = src.front.back;
            log(`${X.name} ${you(X) ? 'cast' : 'casts'} ${src.card.name} transformed, without paying its mana cost (rule 310.11).`);
            src.freeCast = true;
            const ok = await castSpell(X, src, null);
            src.freeCast = false;
            if (!ok) src.card = src.front;
            break;
        }
        // ---- Sandman deck (2026-10-07) ----
        case 'discoverExcess': if ((G.lastExcess || 0) > 0) await cascade(P, src, G.lastExcess); break;
        case 'drawPowTarget': if (t && t.o) drawCards(P, Math.max(0, pow(t.o))); break;
        case 'nextCreatureCounter': P.nextCreatureCounter = G.turn; log(`The next creature spell ${P.name} ${you(P) ? 'cast' : 'casts'} this turn enters with an extra +1/+1 counter.`); break;
        case 'returnSelfHandGy': { const X = G.players[src.owner]; if (X.gy.includes(src)) { pull(X.gy, src); X.hand.push(src); log(`${name} returns to ${you(X) ? 'your' : `${X.name}'s`} hand.`); } break; }
        case 'animateLands': { const ls = P.bf.filter(x => /\bLand\b/.test(x.card.type)); ls.forEach(x => { x.animated = { turn: G.turn, p: e.p, q: e.q, kw: [] }; }); log(`${P.name}'s ${ls.length} lands become ${e.p}/${e.q} creatures until end of turn.`); break; }
        case 'encore': { const tok = tokenCopyOf(P, src.front || src.card); tok.tkw.push('haste'); tok.sacAtEnd = G.turn; tok.mustAttackTurn = G.turn; log(`${tok.card.name} (encore) has haste, attacks this turn if able and is sacrificed at the end step.`); break; }
        case 'spry': {
            const cs = P.bf.filter(isCreature);
            if (cs.length < 2) { log(`${name}: you need two creatures.`); break; }
            const byPow = cs.slice().sort((x, y) => pow(y) - pow(x));
            let a = P.isAI ? byPow[0] : await pickCard(P, cs, `${name}: choose the first creature`);
            a = a || byPow[0];
            let b = P.isAI ? byPow[byPow.length - 1] : await pickCard(P, cs.filter(x => x !== a), `${name}: choose the second creature`);
            b = b || byPow.filter(x => x !== a).pop();
            const X = Math.abs(pow(a) - pow(b));
            drawCards(P, X);
            [a, b].forEach(c => { c.tp += X; c.tq += X; c.tkw.push('trample'); });
            log(`${a.card.name} and ${b.card.name} get +${X}/+${X} and trample; ${P.name} ${you(P) ? 'draw' : 'draws'} ${X}.`);
            break;
        }
        case 'genesis': {
            const n = Math.max(0, e.n || 0);
            const top = P.library.splice(Math.max(0, P.library.length - n)).reverse();
            log(`${P.name} ${you(P) ? 'reveal' : 'reveals'} ${top.length} card${top.length === 1 ? '' : 's'}.`);
            const put = top.filter(x => !['instant', 'sorcery'].includes(Rx(x).kind) && (x.card.cmc || 0) <= n);
            for (const x of put) { putOntoBattlefield(P, x, false); if (Rx(x).etb.length) (G.trigQ = G.trigQ || []).push({ P, o: x, effects: Rx(x).etb }); }
            top.filter(x => !put.includes(x)).forEach(x => P.gy.push(x));
            log(`${put.length} permanent${put.length === 1 ? '' : 's'} enter the battlefield; ${top.length - put.length} go to the graveyard.`);
            break;
        }
        // ---- Tyrox deck (2026-10-08) ----
        case 'goblinGuide': { // Goblin Guide: the defending player reveals their top card and takes it if it's a land
            const top = O.library[O.library.length - 1];
            if (!top) { log(`${name}: ${O.name} ${you(O) ? 'have' : 'has'} no cards in the library.`); break; }
            log(`${O.name} ${you(O) ? 'reveal' : 'reveals'} ${top.card.name}.`);
            if (/\bLand\b/.test(top.card.type)) { O.library.pop(); O.hand.push(top); log(`It's a land: ${O.name} puts it into ${you(O) ? 'your' : 'their'} hand.`); }
            break;
        }
        case 'celebrant': { // Combat Celebrant: untap the other creatures, then an additional combat phase
            const ut = P.bf.filter(x => isCreature(x) && x !== src && x.tapped);
            ut.forEach(x => { x.tapped = false; });
            G.extraCombat = (G.extraCombat || 0) + 1;
            log(`${P.name} untap${you(P) ? '' : 's'} ${ut.length} other creature${ut.length === 1 ? '' : 's'}; there will be an additional combat phase after this one.`);
            break;
        }
        case 'rabble': { // Goblin Rabblemaster: +1/+0 for each other attacking Goblin
            const n = (G.attackers || []).map(onBf).filter(x => x && x !== src && x.owner === src.owner && hasType(x, 'Goblin')).length;
            if (n) { src.tp += n; log(`${name} gets +${n}/+0 until end of turn.`); }
            break;
        }
        case 'druidPurify': {
            const pool = O.bf.filter(x => /\b(?:Artifact|Enchantment)\b/.test(x.card.type));
            const pick = P.isAI ? pool.sort((a, b) => permValue(b) - permValue(a))[0] : await pickCard(P, pool, `${name}: choose an artifact or enchantment you don't control to destroy (or None)`);
            if (pick) { log(`${P.name} ${you(P) ? 'choose' : 'chooses'} ${pick.card.name}.`); destroy(pick); }
            else log(`${name}: nothing chosen.`);
            break;
        }
        case 'feedPack': {
            const pool = P.bf.filter(x => isCreature(x) && !x.token);
            const pick = P.isAI ? pool.filter(x => tou(x) >= 4 && !x.isCommander && creatureValue(x) <= tou(x) * 2).sort((a, b) => tou(b) - tou(a))[0] : await pickCard(P, pool, `${name}: sacrifice a nontoken creature for 2/2 Wolves equal to its toughness (or None)`);
            if (!pick) break;
            const n = Math.max(0, tou(pick));
            log(`${P.name} ${you(P) ? 'sacrifice' : 'sacrifices'} ${pick.card.name}.`);
            fire('sacrificed', { o: pick }); dieOrLeave(pick, 'gy');
            if (n) await applyEffect(P, { t: 'token', n, p: 2, q: 2, name: 'green wolf', kw: [] }, null, src);
            break;
        }
        case 'colossus': {
            for (let k = 0; k < 40; k++) {
                const lands = P.hand.filter(x => Rx(x).kind === 'land');
                if (!lands.length) break;
                const pick = P.isAI ? lands[0] : await pickCard(P, lands, `${name}: put a land onto the battlefield tapped and draw a card (or None to stop)`);
                if (!pick) break;
                pull(P.hand, pick); resetObj(pick); pick.tapped = true; P.bf.push(pick);
                log(`${P.name} ${you(P) ? 'put' : 'puts'} ${pick.card.name} onto the battlefield tapped and ${you(P) ? 'draw' : 'draws'} a card.`);
                fire('landfall', { o: pick });
                drawCards(P, 1);
            }
            break;
        }
        case 'millLands': {
            const n = G.ctxCount || 0;
            const milled = P.library.splice(Math.max(0, P.library.length - n)).reverse();
            P.gy.push(...milled);
            const lands = milled.filter(x => /\bLand\b/.test(x.card.type));
            lands.forEach(x => { pull(P.gy, x); resetObj(x); x.tapped = true; P.bf.push(x); fire('landfall', { o: x }); });
            log(`${P.name} ${you(P) ? 'mill' : 'mills'} ${milled.length} and ${you(P) ? 'put' : 'puts'} ${lands.length} land${lands.length === 1 ? '' : 's'} onto the battlefield tapped.`);
            break;
        }
        case 'zombieCopy': {
            const pool = P.gy.filter(x => /Creature/.test(x.card.type) && (x.card.cmc || 0) === e.n);
            const pick = P.isAI ? pool.sort((a, b) => creatureValue(b) - creatureValue(a))[0] : await pickCard(P, pool, `${name}: exile a creature card with mana value ${e.n}`);
            if (!pick) { log(`${name}: no creature card with mana value ${e.n}.`); break; }
            pull(P.gy, pick); P.exile.push(pick);
            const card = pick.front || pick.card;
            tokenCopyOf(P, { ...card, type: `${card.type.split('—')[0].trim()} — Zombie`, colors: ['B'] }, { p: 4, q: 4 });
            break;
        }
        case 'conduit': {
            if ((G.castBy || Z())[P.i] > 0) { log(`${name}: ${P.name} already cast a spell this turn.`); break; }
            const pool = gsT(P.gy).filter(x => !['instant', 'sorcery', 'land'].includes(Rx(x).kind) && Rx(x).support !== 'none' && canPay(P, x));
            const pick = P.isAI ? pool.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] : await pickCard(P, pool, `${name}: cast a permanent card from your graveyard (or None)`);
            if (!pick) break;
            const te = firstTargetEffect(pick), tg = te ? await chooseTarget(P, te, pick, true) : null;
            if (te && !tg) break;
            if (!payFor(P, pick)) break;
            pull(P.gy, pick);
            G.stack.push({ id: stackSeq++, kind: 'spell', o: pick, P, target: tg, name: pick.card.name, x: 0 });
            (G.castBy = G.castBy || Z())[P.i]++; G.castThisTurn = (G.castThisTurn || 0) + 1;
            P.noMoreSpellsTurn = G.turn;
            log(`${P.name} ${you(P) ? 'cast' : 'casts'} ${pick.card.name} from the graveyard and can't cast more spells this turn.`);
            fire('cast', { P, o: pick });
            break;
        }
        case 'regrowBudget': {
            let left = G.lastRoll || 0;
            for (let k = 0; k < 60; k++) {
                const pool = P.gy.filter(x => x !== src && (x.card.cmc || 0) <= left);
                if (!pool.length) break;
                const pick = P.isAI ? pool.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] : await pickCard(P, pool, `${name}: return a card (mana value ${left} or less left; None to stop)`);
                if (!pick) break;
                left -= pick.card.cmc || 0;
                pull(P.gy, pick); P.hand.push(pick);
                log(`${pick.card.name} returns to ${you(P) ? 'your' : `${P.name}'s`} hand.`);
            }
            break;
        }
        case 'caradhras': {
            // Council's dilemma, two players: each votes once
            const Q = O, bestGy = Math.max(0, ...P.gy.map(x => x.card.cmc || 0)), hasBasic = P.library.some(x => landFits(x, 'basic land'));
            const mine = P.isAI ? (hasBasic && P.bf.filter(x => /\bLand\b/.test(x.card.type)).length < 8 ? 'Redhorn Pass' : 'Mines of Moria') : (await askYes(P, `${name}: vote Redhorn Pass (a basic land onto the battlefield)? (Cancel = Mines of Moria: return a card from your graveyard)`, { card: src.card, yes: 'Redhorn Pass', no: 'Mines of Moria' })) ? 'Redhorn Pass' : 'Mines of Moria';
            // every living opponent votes, in turn order after the caster (pod record 2026-11-25: Odric's vote was missing)
            const others = []; for (let k = 1; k < G.players.length; k++) { const X = G.players[(P.i + k) % G.players.length]; if (X !== P && !X.out) others.push(X); }
            const theirVotes = [];
            for (const X of (others.length ? others : [Q])) theirVotes.push(X.isAI ? (bestGy >= 4 ? 'Redhorn Pass' : 'Mines of Moria') : ((await askYes(X, `${name}: ${P.name} asks for votes. Vote Redhorn Pass? (Cancel = Mines of Moria)`, { card: src.card, yes: 'Redhorn Pass', no: 'Mines of Moria' })) ? 'Redhorn Pass' : 'Mines of Moria'));
            log(`Votes: ${P.name} - ${mine}; ` + (others.length ? others : [Q]).map((X, k) => `${X.name} - ${theirVotes[k]}`).join('; ') + '.');
            const votes = [mine, ...theirVotes];
            for (const v of votes.filter(x => x === 'Redhorn Pass')) { void v; await applyChoiceEffect(P, { t: 'fetchLand', n: 1, what: 'basic land', bf: true, tapped: true }, src); }
            for (const v of votes.filter(x => x === 'Mines of Moria')) { void v; await applyChoiceEffect(P, { t: 'regrow', what: 'card' }, src); }
            break;
        }
        case 'countersEntered': { const xs = P.bf.filter(x => isCreature(x) && (x.card.colors || []).includes(e.color) && (G.entered || []).some(en => en.turn === G.turn && en.o === x)); xs.forEach(x => putCounters(x, 1)); log(`${xs.length} creature${xs.length === 1 ? '' : 's'} get a +1/+1 counter.`); break; }
        case 'flashTurn': P.flashTurn = G.turn; log(`${P.name} may cast spells as though they had flash this turn.`); break;
        case 'monarch': G.monarch = P.i; log(`${P.name} ${you(P) ? 'become' : 'becomes'} the monarch.`); break;
        case 'copySpell': {
            const it = t.item;
            if (!G.stack.includes(it) || it.kind !== 'spell') break;
            G.stack.push({ id: stackSeq++, kind: 'trigger', o: it.o, P, target: null, effects: withX(spellEffects(it.o), it.x), name: `Copy of ${it.name}`, copy: true });
            log(`${P.name} ${you(P) ? 'copy' : 'copies'} ${it.name}.`);
            break;
        }
        case 'counter': {
            const it = t.item;
            const i = G.stack.indexOf(it);
            if (i < 0) break;
            if (e.unlessDiscard) {
                const Q = it.P;
                if (Q.hand.length && (Q.isAI || AUTOPLAY ? Q.hand.length <= 1 + ((it.o.card.cmc || 0) >= 5 ? 1 : 0) : await askYes(Q, `${name}: discard your hand so ${it.name} isn't countered?`, { card: src.card, yes: 'Discard my hand', no: 'Let it be countered' }))) {
                    const gone = Q.hand.splice(0); Q.gy.push(...gone); discardMark(gone);
                    log(`${Q.name} ${you(Q) ? 'discard' : 'discards'} ${gone.length} card${gone.length === 1 ? '' : 's'}, so ${it.name} isn't countered.`);
                    break;
                }
            }
            const unless = e.unlessFrom === 'myArtifacts' ? P.bf.filter(x => /Artifact/.test(x.card.type)).length : e.unlessFrom ? Math.max(0, ...P.bf.filter(isCreature).map(pow)) : e.unless;
            if (unless) {
                const plan = planPayment(it.P, { generic: unless, W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 });
                if (plan) { plan.forEach(x => tapSource(it.P, x)); log(`${it.P.name} ${you(it.P) ? 'pay' : 'pays'} {${unless}}, so ${it.name} isn't countered.`); break; }
            }
            if (it.kind === 'spell' && it.P.dcVeil === G.turn && src && src.card && !onBf(src.uid) && (src.card.colors || []).some(c => c === 'U' || c === 'B')) { log(`${it.name} can't be countered by blue or black spells this turn.`); break; }
            if (it.kind === 'spell' && (Rx(it.o).uncounterable || it.o.noCounter || it.P.bf.some(x => { const u = Rx(x).spellsUncounterable; return u && !lostAbilities(x) && (u === 'all' || (u === 'creature' && Rx(it.o).kind === 'creature') || (u === 'creatureEnchant' && (Rx(it.o).kind === 'creature' || /\bEnchantment\b/.test(it.o.card.type))) || (u === 'mv5' && (it.o.card.cmc || 0) >= 5)); }))) { log(`${it.name} can't be countered.`); break; }
            if (it.kind === 'spell' && ['instant', 'sorcery'].includes(Rx(it.o).kind) && it.P.bf.some(x => Rx(x).protectSpells)) { log(`${it.name} can't be countered.`); break; }
            G.lastCountered = it; G.lastPower = { P: it.P, n: 0 }; G.lastMv = it.o.card.cmc || 0;
            G.stack.splice(i, 1);
            log(`${it.name} is countered (rule 701.6a).`);
            if (typeof ascFxHook === 'function') ascFxHook('countered', { o: it.o });
            if (it.kind === 'spell' && e.exileCast && !['instant', 'sorcery'].includes(Rx(it.o).kind)) {
                const x = it.o; moveSpellCard(x, 'exile');
                const X = G.players[x.owner]; pull(X.exile, x);
                x.realOwner = x.owner; x.owner = P.i; x.playUntil = 1e9; x.freeCast = true; P.exile.push(x);
                log(`${x.card.name} is exiled - ${P.name === 'You' ? 'you' : P.name} may cast it free.`);
            } else if (it.kind === 'spell') moveSpellCard(it.o, e.exileIt ? 'exile' : 'gy');
            break;
        }
        default: await preconEffect(P, e, t, src, O, name); // the precon rounds (15b-precon-effects.js)
    }
}

// Equip: sorcery speed, pay the Equip cost, attach to your creature.
// The Equip cost to pay: "Equip Halfling {1}", minus "Equip abilities you activate cost {1} less"
// "Equip legendary creature {3}", "Equip commander {3}", "Equip Knight {1}"
function equipFits(c, type) { return type === 'worthy' ? (/\bLegendary\b/.test(c.card.type) && !hasType(c, 'Villain') && (c.card.colors || []).some(k => k === 'R' || k === 'W')) : type === 'legendary creature' ? /\bLegendary\b/.test(c.card.type) : type === 'commander' ? !!c.isCommander : hasType(c, type); }
function equipOk(eq, c) { const only = Rx(eq).equipOnly; return !dampingOn() && (!only || equipFits(c, only)); }
function equipCost(P, eq, creature) {
    const cheap = Rx(eq).equipCheap;
    // Puresteel Paladin: equip {0} with metalcraft
    if (P.bf.some(x => Rx(x).equipZeroIf && !lostAbilities(x) && condOk(Rx(x).equipZeroIf, P, x))) return parseCost('{0}');
    const c = cheap && creature && equipFits(creature, cheap.type) && planPayment(P, cheap.cost, 0, null, { forType: eq.card.type.replace(/\bEquipment\b/, 'Equip') }) ? cheap.cost : Rx(eq).equip;
    const cut = P.bf.reduce((a, x) => a + (Rx(x).equipLess || 0), 0) + (creature ? Rx(creature).equipLessSelf || 0 : 0);
    return cut ? { ...c, generic: Math.max(0, c.generic - cut) } : c;
}
async function equip(P, eq, creature) {
    if (!equipOk(eq, creature)) return false;
    if (Rx(eq).equipLife) { if (P.life <= Rx(eq).equipLife) return false; P.life -= Rx(eq).equipLife; log(`${P.name} ${you(P) ? 'pay' : 'pays'} ${Rx(eq).equipLife} life to equip ${eq.card.name}.`); }
    const cost = equipCost(P, eq, creature);
    const plan = planPayment(P, cost, 0, null, { forType: eq.card.type.replace(/\bEquipment\b/, 'Equip') });
    if (!plan) return false;
    plan.forEach(s => tapSource(P, s));
    eq.attachedTo = creature.uid;
    log(`${P.name} ${you(P) ? 'equip' : 'equips'} ${eq.card.name} to ${creature.card.name}.`);
    renderGame();
    return true;
}

// ---- Combat ----
function canBlock(b, atk) {
    if (!isCreature(b) || b.tapped || has(b, 'cantblock') || has(b, 'decayed') || b.cantBlockUntil >= G.turn) return false;
    if (pow(atk) <= 2 && !has(b, 'flying') && !has(b, 'reach') && allPerms().some(a2 => Rx(a2).sidarKondo && a2.owner !== b.owner && !lostAbilities(a2))) return false; // Sidar Kondo of Jamuraa
    if (atk.evadeHaste === G.turn && !has(b, 'haste')) return false; // Gingerbrute: can't be blocked except by creatures with haste
    if (Rx(atk).spy && !lostAbilities(atk) && ctrl(b).bf.some(x => /Artifact/.test(x.card.type))) return false; // Neurok Spy
    if (hasType(b, 'Wall') && hasType(atk, 'Juggernaut') && G.players[atk.owner].bf.some(a => Rx(a).juggernautsAttack && !lostAbilities(a))) return false; // Graaz: Juggernauts can't be blocked by Walls
    if (auraTaxOn(b) && !planPayment(ctrl(b), parseCost(''), auraTaxOn(b))) return false; // Oppressive Rays: it can only block if its controller can pay
    if (Rx(b).protoTax && b.counters > 0 && !planPayment(ctrl(b), parseCost(''), b.counters)) return false; // Myr Prototype
    if (b.detainedUntil > G.turn || lockedOut(b)) return false;
    if (has(b, 'unleash') && b.counters > 0) return false; // unleash (702.98)
    if (Rx(b).blockCond && !condOk(Rx(b).blockCond, ctrl(b), b)) return false;
    if (G.onlyBlocker && G.onlyBlocker.turn === G.turn && b.uid !== G.onlyBlocker.uid && onBf(G.onlyBlocker.uid) && ctrl(onBf(G.onlyBlocker.uid)) === ctrl(b)) return false; // Mark for Death
    for (const f of Rx(b).blockerFns || []) if (!lostAbilities(b) && !BLOCKER_FN[f](b, atk)) return false; // Ironclaw Orcs
    for (const f of Rx(atk).blockFns || []) if (!lostAbilities(atk) && !BLOCK_FN[f](b, atk)) return false; // Elven Riders, Bog Rats
    if (has(b, 'blockflyonly') && !has(atk, 'flying')) return false;
    if (has(atk, 'blockflyreach') && !has(b, 'flying') && !has(b, 'reach')) return false;
    for (const k of [...Rx(atk).kw, ...atk.tkw, ...((buffsOn(atk).kw || []).filter(x => /^block(?:only|powgt)/.test(x)))]) {
        let m;
        if ((m = k.match(/^blockonly:(\w+)$/)) && !hasType(b, m[1])) return false;
        if ((m = k.match(/^blockonlycolor:(\w)$/)) && !(b.card.colors || []).includes(m[1])) return false; // Dread Warlock
        if ((m = k.match(/^blockpowgt:(\d+)$/)) && pow(b) <= +m[1]) return false;
    }
    if (protFrom(atk, b)) return false;
    if (has(atk, 'unblockable')) return false;
    // Lambholt Pacifist-style: "Creatures with power less than ~'s power can't block creatures you control"
    if (ctrl(atk).bf.some(a => Rx(a).lambholt && !lostAbilities(a) && pow(b) < pow(a))) return false;
    if (has(atk, 'flying') && !has(b, 'flying') && !has(b, 'reach')) return false;
    if (has(atk, 'shadow') !== has(b, 'shadow')) return false; // 702.28b
    if (has(atk, 'horsemanship') && !has(b, 'horsemanship')) return false;
    if (has(atk, 'fear') && !(/Artifact/.test(b.card.type) || (b.card.colors || []).includes('B'))) return false;
    if (has(atk, 'intimidate') && !(/Artifact/.test(b.card.type) || (b.card.colors || []).some(c => (atk.card.colors || []).includes(c)))) return false;
    if (has(atk, 'skulk') && pow(b) > pow(atk)) return false;
    if (atk.hasteBlockOnly === G.turn && !has(b, 'haste')) return false; // Speed, Young Avenger
    for (const [kw, land] of [['swampwalk', 'Swamp'], ['islandwalk', 'Island'], ['forestwalk', 'Forest'], ['mountainwalk', 'Mountain'], ['plainswalk', 'Plains']])
        if (has(atk, kw) && ctrl(b).bf.some(l => new RegExp(`\\b${land}\\b`).test(l.card.type)) && !allPerms().some(x => Rx(x).lgWalkOff && Rx(x).lgWalkOff.includes(kw) && !lostAbilities(x))) return false; // Great Wall, Undertow...
    if (has(atk, 'nonbasic landwalk') && ctrl(b).bf.some(l => /\bLand\b/.test(l.card.type) && !/\bBasic\b/.test(l.card.type))) return false;
    return true;
}
// Ghostly Prison, Propaganda: {2} (or {X}) for each creature attacking you
function attackTax(P) {
    return opp(P).bf.reduce((a, x) => { const t = Rx(x).attackTax || (Rx(x).attackTaxUntapped && !x.tapped ? Rx(x).attackTaxUntapped : 0); if (!t || lostAbilities(x)) return a; return a + (t === 'enchantments' ? opp(P).bf.filter(e => /Enchantment/.test(e.card.type)).length : t); }, 0);
}
function declareAttackers(P, list) {
    if (typeof tkAttackFilter === 'function') list = tkAttackFilter(P, list);
    if (G.players.length > 2 && (G.defender == null || G.players[G.defender].out)) G.defender = (aiPickDefender(P) || foes(P)[0]).i; // the player this attack goes at
    if (G.players.length > 2) list.forEach(o => { if (o.atkTo == null || !G.players[o.atkTo] || G.players[o.atkTo].out || o.atkTo === P.i) o.atkTo = G.defender; }); // each attacker has its own target player
    if (G.players.length > 2 && typeof goadersOf === 'function' && list.length) {
        list.forEach(o => {
            const g = goadersOf(o); if (!g.has(o.atkTo)) return;
            const alt = foes(P).filter(F => !g.has(F.i)).sort((a, b) => a.life - b.life)[0];
            if (alt) { o.atkTo = alt.i; delete o.attackPW; log(`${o.card.name} is goaded: it attacks ${alt.name} instead.`); }
        });
        if (!list.some(o => o.atkTo === G.defender)) G.defender = list[0].atkTo;
    }
    if (typeof cmdAttackFilter === 'function') list = cmdAttackFilter(P, list);
    if (typeof leaSanctuaryFilter === 'function') list = leaSanctuaryFilter(P, list);
    if (list.length === 1 && has(list[0], 'notalone')) { log(`${list[0].card.name} can't attack alone.`); list = []; }
    const taxFor = o => { if (G.players.length === 2 || o.atkTo == null || o.atkTo === G.defender) return attackTax(P); const old = G.defender; G.defender = o.atkTo; try { return attackTax(P); } finally { G.defender = old; } }; // Propaganda and friends belong to the player an attacker goes at
    const taxOf = l => l.reduce((a, o) => a + taxFor(o), 0);
    if (list.length && taxOf(list)) {
        let cur = list.slice().sort((a, b) => pow(b) - pow(a));
        while (cur.length && !planPayment(P, parseCost(''), taxOf(cur))) cur.pop();
        const n = cur.length;
        if (n < list.length) { log(n ? `${P.name} can only pay the attack tax for ${n} creature${n === 1 ? '' : 's'}.` : `${P.name} can't pay the attack tax.`); list = cur; }
        if (n) { const tax = taxOf(cur); planPayment(P, parseCost(''), tax).forEach(x => tapSource(P, x)); log(`${P.name} ${you(P) ? 'pay' : 'pays'} {${tax}} to attack.`); }
    }
    // Nils, Discipline Enforcer: a creature with counters pays {X} (its counters) to attack its controller's opponent who controls Nils
    list = list.filter(o => { const k = (o.counters > 0 ? o.counters : 0) + Object.entries(o.ctr || {}).filter(([n]) => n !== 'loyalty' && n !== 'defense').reduce((s, [, v]) => s + (v > 0 ? v : 0), 0); if (!k) return true; if (!foes(P).some(F => (G.players.length === 2 || G.defender === F.i) && F.bf.some(x => Rx(x).nilsTax && !lostAbilities(x)))) return true; const plan = planPayment(P, parseCost(''), k); if (!plan) { log(`${o.card.name} can't attack - ${P.name} can't pay {${k}} (Nils).`); return false; } plan.forEach(x => tapSource(P, x)); log(`${P.name} ${you(P) ? 'pay' : 'pays'} {${k}} for ${o.card.name} to attack (Nils).`); return true; });
    // Myr Prototype: pay {1} for each +1/+1 counter to attack
    list = list.filter(o => { if (!Rx(o).protoTax || o.counters <= 0) return true; const plan = planPayment(P, parseCost(''), o.counters); if (!plan) { log(`${o.card.name} can't attack - ${P.name} can't pay {${o.counters}}.`); return false; } plan.forEach(x => tapSource(P, x)); log(`${P.name} ${you(P) ? 'pay' : 'pays'} {${o.counters}} for ${o.card.name} to attack.`); return true; });
    list = list.filter(o => { const t = auraTaxOn(o); if (!t) return true; const plan = planPayment(P, parseCost(''), t); if (!plan) { log(`${o.card.name} can't attack - ${P.name} can't pay {${t}}.`); return false; } plan.forEach(x => tapSource(P, x)); log(`${P.name} ${you(P) ? 'pay' : 'pays'} {${t}} for ${o.card.name} to attack.`); return true; });
    G.attackedN = { turn: G.turn, p: P.i, n: list.length };
    const hitPlayers = G.players.length === 2 ? [opp(P)] : [...new Set(list.map(o => o.atkTo))].map(i => G.players[i]);
    if (list.length) hitPlayers.filter(Boolean).forEach(D => { D.attackedAt = G.turn; D.attackedBy = P.i; }); // "a player attacked you during their last turn"
    if ((G.players.length > 2 || (G.deals && G.deals.length)) && list.length) hitPlayers.forEach(D => { const at = list.filter(o => G.players.length === 2 || o.atkTo === D.i); politicsAttacked(P, D, at.length, at); });
    G.attackers = list.map(o => o.uid);
    list.forEach(o => { o.attackedTurn = G.turn; if (has(o, 'decayed')) o.sacEndCombat = true; }); // decayed: sacrificed at end of combat
    list.forEach(o => { if (!has(o, 'vigilance')) { o.tapped = true; fire('tapped', { o }); } });
    G.blocks = {};
    if (!list.length) log(`${P.name} ${you(P) ? "don't attack" : "doesn't attack"} (nothing could attack).`); else log(`${P.name} ${you(P) ? 'attack' : 'attacks'} with ${list.map(o => `${o.card.name}${o.attackPW && onBf(o.attackPW) ? ` (at ${onBf(o.attackPW).card.name})` : hitPlayers.length > 1 && G.players[o.atkTo] ? ` (at ${G.players[o.atkTo].name})` : ''}`).join(', ')}.`);
    // Exalted: a creature attacking alone gets +1/+1 for each exalted instance (702.83)
    if (list.length === 1) { const n = P.bf.filter(o => has(o, 'exalted')).length; if (n) { list[0].tp += n; list[0].tq += n; log(`Exalted: ${list[0].card.name} gets +${n}/+${n} until end of turn.`); } }
    fire('attacks', { list });
}
// Blocking rules checked once blocks are set: menace, "three or more", "no more than one",
// "can't block alone", and lure ("all creatures able to block it do so", 509.1c)
function fireBlocked() {
    // Myr Prototype: pay {1} for each +1/+1 counter to block
    Object.values(G.blocks).flat().map(onBf).filter(b => b && Rx(b).protoTax && b.counters > 0).forEach(b => { const plan = planPayment(ctrl(b), parseCost(''), b.counters); if (plan) { plan.forEach(x => tapSource(ctrl(b), x)); log(`${ctrl(b).name} ${you(ctrl(b)) ? 'pay' : 'pays'} {${b.counters}} for ${b.card.name} to block.`); } else Object.keys(G.blocks).forEach(k => { G.blocks[k] = G.blocks[k].filter(u => u !== b.uid); }); });
    G.combatPairs = (G.combatPairs || []).filter(x => x.turn === G.turn);
    Object.entries(G.blocks).forEach(([a, bs]) => bs.forEach(b => G.combatPairs.push({ turn: G.turn, a: Number(a), b })));
    G.attackers.map(onBf).filter(o => o && (G.blocks[o.uid] || []).length).forEach(o => fire('blocked', { o }));
    G.attackers.map(onBf).filter(o => o && !(G.blocks[o.uid] || []).length).forEach(o => fire('unblocked', { o }));
}
// Archangel of Tithes: while it attacks, creatures can't block unless their controller pays {1} for each of them
function blockTaxFix() {
    const taxers = G.attackers.map(onBf).filter(a => a && Rx(a).blockTax && !lostAbilities(a));
    if (!taxers.length) return;
    const per = taxers.reduce((s, a) => s + Rx(a).blockTax, 0);
    const D = opp(G.players[taxers[0].owner]);
    const mine = Object.entries(G.blocks).flatMap(([a, bs]) => bs.filter(u => { const b = onBf(u); return b && b.owner === D.i; }).map(u => [a, u]));
    if (!mine.length) return;
    let keep = mine.length;
    while (keep > 0 && !planPayment(D, { generic: per * keep, W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 })) keep--;
    const drop = mine.slice(keep);
    drop.forEach(([a, u]) => { G.blocks[a] = (G.blocks[a] || []).filter(x => x !== u); if (!G.blocks[a].length) delete G.blocks[a]; });
    if (keep > 0) { const plan = planPayment(D, { generic: per * keep, W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 }); plan.forEach(x => tapSource(D, x)); log(`${D.name} ${you(D) ? 'pay' : 'pays'} {${per * keep}} so ${keep === 1 ? 'a creature can' : `${keep} creatures can`} block (${taxers[0].card.name}).`); }
    if (drop.length) log(`${drop.length} block${drop.length === 1 ? '' : 's'} can't be made - the {${per}} each isn't paid (${taxers[0].card.name}).`);
}
function fixMenace() {
    if (typeof odricActive === 'function' && odricActive()) odricBlocks();
    preconLure();
    blockTaxFix();
    Object.entries(G.blocks).forEach(([a, bs]) => {
        const atk = onBf(Number(a));
        if (atk && has(atk, 'menace') && bs.length === 1) { delete G.blocks[a]; log(`${atk.card.name} has menace - it can't be blocked by just one creature.`); }
        else if (atk && has(atk, 'minblock3') && bs.length < 3) { delete G.blocks[a]; log(`${atk.card.name} can't be blocked except by three or more creatures.`); }
        else if (atk && (has(atk, 'maxoneblock') || G.players[atk.owner].bf.some(a => Rx(a).bigOneBlock && pow(atk) >= Rx(a).bigOneBlock && !lostAbilities(a))) && bs.length > 1) { G.blocks[a] = bs.slice(0, 1); log(`${atk.card.name} can't be blocked by more than one creature.`); }
    });
    // "Must be blocked this turn if able": one creature able to block it does
    G.attackers.map(onBf).filter(o => o && has(o, 'mustbeblocked') && !(G.blocks[o.uid] || []).length).forEach(atk => {
        const D = atkDef(atk);
        const free = D.bf.find(b => canBlock(b, atk) && !Object.values(G.blocks).some(bs => bs.includes(b.uid)));
        if (free) { (G.blocks[atk.uid] = G.blocks[atk.uid] || []).push(free.uid); log(`${free.card.name} must block ${atk.card.name}.`); }
    });
    const lure = G.attackers.map(onBf).find(o => o && has(o, 'lure'));
    if (lure) {
        const D = atkDef(lure);
        D.bf.filter(b => canBlock(b, lure)).forEach(b => {
            if ((G.blocks[lure.uid] || []).includes(b.uid)) return;
            Object.keys(G.blocks).forEach(k => { G.blocks[k] = G.blocks[k].filter(u => u !== b.uid); if (!G.blocks[k].length) delete G.blocks[k]; });
            (G.blocks[lure.uid] = G.blocks[lure.uid] || []).push(b.uid);
        });
        if ((G.blocks[lure.uid] || []).length) log(`Every creature able to block ${lure.card.name} does.`);
    }
    const blockers = [...new Set(Object.values(G.blocks).flat())];
    if (blockers.length === 1 && has(onBf(blockers[0]) || { card: { name: '' }, tkw: [] }, 'notalone')) { G.blocks = {}; log(`${onBf(blockers[0]).card.name} can't block alone.`); }
}
function combatDamage(A) {
    const D = opp(A);
    const defOf = atk => (atk.atkTo != null && G.players[atk.atkTo] && !G.players[atk.atkTo].out) ? G.players[atk.atkTo] : D; // attackers can each go at a different opponent
    const atks = G.attackers.map(onBf).filter(Boolean);
    const blockersOf = atk => (G.blocks[atk.uid] || []).map(onBf).filter(Boolean);
    const everyone = [...atks, ...atks.flatMap(blockersOf)];
    const firstStep = everyone.some(o => has(o, 'first strike') || has(o, 'double strike'));
    for (const step of firstStep ? ['first', 'regular'] : ['regular']) {
        const deals = o => !firstStep || (step === 'first' ? (has(o, 'first strike') || has(o, 'double strike')) : (!has(o, 'first strike') || has(o, 'double strike')));
        const events = [];
        const left = {};
        for (const atk of atks) {
            if (!onBf(atk.uid)) continue;
            const blocked = (G.blocks[atk.uid] || []).length > 0;
            const blks = blockersOf(atk);
            if (deals(atk)) {
                let dmg = cdmgOf(atk);
                if (dmg > 0) {
                    const pw = atk.attackPW && onBf(atk.attackPW);
                    if (!blocked || (((Rx(atk).assignUnblocked && !lostAbilities(atk)) || (typeof wcAssignUn === 'function' && wcAssignUn(atk)) || (!/\bHuman\b/.test(atk.card.type) && G.players[atk.owner].bf.some(z => Rx(z).frZilortha && !lostAbilities(z)))) && assignAsUnblocked(atk, blks, dmg, defOf(atk)))) events.push([atk, pw && (isPlaneswalker(pw) || isBattle(pw)) ? pw : defOf(atk), dmg]);
                    else if (typeof bandAssigned === 'function' && bandAssigned(atk, dmg) && bandAssigned(atk, dmg).forEach(([tg, k]) => events.push([atk, tg, k]) ) === undefined) { /* banding: the defending player divided this damage (702.22) */ }
                    else {
                        blks.forEach((b, i) => {
                            if (dmg <= 0) return;
                            const lethal = has(atk, 'deathtouch') ? 1 : Math.max(0, tou(b) - b.dmg);
                            const give = (i === blks.length - 1 && !has(atk, 'trample')) ? dmg : Math.min(dmg, lethal);
                            if (give > 0) events.push([atk, b, give]);
                            dmg -= give;
                        });
                        if (dmg > 0 && has(atk, 'trample')) { const pw = atk.attackPW && onBf(atk.attackPW); events.push([atk, pw && (isPlaneswalker(pw) || isBattle(pw)) ? pw : defOf(atk), dmg]); }
                    }
                }
            }
            blks.forEach(b => {
                if (!deals(b) || cdmgOf(b) <= 0) return;
                if (typeof bandAssigned === 'function' && bandAssigned(b, cdmgOf(b))) { if (!left['b' + b.uid]) { left['b' + b.uid] = 1; bandAssigned(b, cdmgOf(b)).forEach(([tg, k]) => events.push([b, tg, k])); } return; } // banding: the attacking player divided this blocker's damage (702.22)
                const many = Object.values(G.blocks).filter(bs => bs.includes(b.uid)).length;
                if (many < 2) { events.push([b, atk, cdmgOf(b)]); return; }
                // A blocker on two attackers splits its damage: lethal to the first, the rest to the next (510.1c)
                left[b.uid] = left[b.uid] ?? cdmgOf(b);
                const give = Math.min(left[b.uid], Math.max(1, tou(atk) - atk.dmg));
                if (give > 0) { events.push([b, atk, give]); left[b.uid] -= give; }
            });
        }
        const toPlayer = events.filter(([, t]) => t.life !== undefined).reduce((a, [, , n]) => a + n, 0);
        if (G.fog === G.turn) { if (events.length) log('Combat damage is prevented.'); events.length = 0; }
        if (G.noPrevent !== G.turn) {
            const keep = events.filter(([src, t]) => !(t.life !== undefined && t.fogSelf === G.turn) && !(G.fogNoCounters === G.turn && src.counters <= 0) && !has(src, 'nocombatdmg') && !(t.card && has(t, 'nocombatdmg')));
            if (keep.length < events.length) { log('Some combat damage is prevented.'); events.splice(0, events.length, ...keep); }
        }
        G.combatDmgStep = (G.combatDmgStep || 0) + 1;
        if (typeof miZombieMill === 'function') miZombieMill(events); // Undead Alchemist: a Zombie's combat damage to a player becomes milling
        G.inCombatDamage = true;
        events.forEach(([src, t, n]) => damage(t, n, src));
        G.inCombatDamage = false;
        // Freerunning (702.173): an Assassin or commander dealt combat damage to a player this turn
        events.filter(([src, t]) => t.life !== undefined && (hasType(src, 'Assassin') || src.isCommander)).forEach(([src]) => { G.players[src.owner].freerunTurn = G.turn; });
        [...new Set(events.filter(([, t]) => t.life !== undefined).map(([src]) => src))].forEach(src => {
            [...new Set(events.filter(([s2, t]) => s2 === src && t.life !== undefined).map(([, t]) => t))].forEach(H => {
                if (G.monarch === H.i && src.owner !== H.i) { G.monarch = src.owner; log(`${G.players[src.owner].name} ${you(G.players[src.owner]) ? 'become' : 'becomes'} the monarch.`); }
                const tox = (Rx(src).toxic || 0) + (typeof nbToxic === 'function' ? nbToxic(src) : 0);
                if (tox) { H.poison += tox; log(`${src.card.name}: toxic ${tox} (${H.name} ${you(H) ? 'have' : 'has'} ${H.poison} poison).`); }
            });
            fire('hitPlayer', { src, n: events.filter(([s2, t]) => s2 === src && t.life !== undefined).reduce((a, [, , n]) => a + n, 0), hit: [...new Set(events.filter(([s2, t]) => s2 === src && t.life !== undefined).map(([, t]) => t))], step: G.combatDmgStep });
        });
        [...new Set(events.filter(([src, t]) => t.card && /\bPlaneswalker\b/.test(t.card.type)).map(([src]) => src))].forEach(src => fire('cmHitPW', { src })); // Jaya's Phoenix: combat damage to a planeswalker
        [...new Set(events.filter(([, t]) => t.life !== undefined).map(([, t]) => t))].forEach(H => {
            const n = events.filter(([, t]) => t === H).reduce((a, [, , k]) => a + k, 0);
            if (n) { log(`${H.name} ${you(H) ? 'take' : 'takes'} ${n} combat damage.`); H.combatHitTurn = G.turn; }
        });
        if (toPlayer) fire('combatHitAny', { P: A, list: [...new Set(events.filter(([, t]) => t.life !== undefined).map(([src]) => src))] });
        // Cipher (702.99): a creature with an encoded spell casts a copy when it hits a player
        events.filter(([src, t]) => t.life !== undefined && src.ciphered && src.ciphered.length).forEach(([src]) => src.ciphered.forEach(c => { (G.trigQ = G.trigQ || []).push({ P: A, o: src, effects: rulesFor(c).spell || [] }); log(`${src.card.name} casts a copy of ${c.name} (cipher).`); }));
        // Subira: until end of turn, small creatures that hit draw a card
        if (A.drawOnSmallHit === G.turn) events.filter(([src, t]) => t.life !== undefined && pow(src) <= 2).forEach(() => drawCards(A, 1));
        sba();
        if (G.over) return;
    }
    const finishCombat = () => {
    atks.forEach(a => { delete a.attackPW; delete a.atkTo; });
    if (typeof leaEndCombat === 'function') leaEndCombat(); // Clockwork Beast
    [...new Set([...G.attackers, ...Object.values(G.blocks || {}).flat()])].map(onBf).filter(x => x && Rx(x).clockwork && x.counters > 0 && !lostAbilities(x)).forEach(x => { x.counters--; log(`${x.card.name} loses a +1/+1 counter (end of combat).`); });
    allPerms().filter(o => o.sacEndCombat).forEach(o => { log(`${o.card.name} is sacrificed at end of combat.`); dieOrLeave(o, 'gy'); });
    if (G.eocQ && G.eocQ.length) G.eocQ.splice(0).forEach(fn => { try { fn(); } catch (er) { /* a late effect must never stop combat */ } }); // "until end of combat" / "exile at end of combat" (Tahngarth, Flamerush Rider)
    G.attackers = [];
    G.blocks = {};
    };
    // Desert: somebody can act in the end of combat step, so settle() holds it open before the creatures leave combat (15zz-arn3.js)
    if (typeof arnHoldCombat === 'function' && arnHoldCombat()) G.arnEoc = finishCombat; else finishCombat();
}

// ---- Turns ----
async function beginTurn() {
    if (G.over) return;
    // A lock nobody can break (for example The Mindskinner against Shared Fate with an empty library) would never end: call it a draw
    if (G.turn >= STALEMATE_TURN) { endGame(null, `Stalemate: nobody has been able to win in ${STALEMATE_TURN} turns.`); return; }
    for (const c of CARDS.values()) if (c._r && c._r.escape && c._r.escape.pipGranted) delete c._r.escape; // "gains escape until end of turn"
    const P = G.players[G.active];
    if (typeof leaTimeVault === 'function' && await leaTimeVault(P)) { await passTurn(P); return; }
    G.phase = 'beginning';
    G.focusPick = null; // the pod view follows whoever's turn it is
    politicsTick(P);
    P.landsPlayed = 0;
    P.turnsTaken = (P.turnsTaken || 0) + 1;
    // Stasis (lea1): the whole untap step is skipped. Meekstone, Winter Orb, Smoke: `held` stays tapped (15zz-lea1.js)
    P.handAtStart = P.hand.length;
    const wasTapped = P.bf.filter(o => o.tapped);
    if (!(typeof lea1Stasis === 'function' && lea1Stasis())) {
    const held = typeof lea1UntapLocks === 'function' ? await lea1UntapLocks(P) : new Set();
    if (typeof phaseInAll === 'function') phaseInAll(P);
    foes(P).flatMap(F => F.bf).forEach(o => { if (o.tapped && grantsOn(o).some(g => g.untapEach)) { o.tapped = false; } });
    // Seedborn Muse, Unwinding Clock: untap during each other player's untap step
    foes(P).flatMap(F => F.bf).filter(a => Rx(a).untapOthers && !lostAbilities(a)).forEach(a => { const w = Rx(a).untapOthers; foes(P).flatMap(F => F.bf).forEach(o => { if (o.owner === a.owner && (w === '~' ? o === a : w === 'all artifacts' ? /Artifact/.test(o.card.type) : w === 'creatures' ? isCreature(o) : true)) o.tapped = false; }); });
    P.bf.forEach(o => { if (held.has(o)) { /* a "can't untap" effect */ } else if (o.skipUntap) { o.skipUntap = false; } else if (o.tapped && (o.ctr.stun || 0) > 0) { if (!(typeof dsStunLocked === 'function' && dsStunLocked(o))) o.ctr.stun--; log(`${o.card.name} stays tapped${(typeof dsStunLocked === 'function' && dsStunLocked(o)) ? ' (its stun counter can\'t be removed)' : ' (a stun counter is removed)'}.`); } else if (!has(o, 'nountap') && !cmdNoUntap(o) && !(o.lockedBy && onBf(o.lockedBy) && onBf(o.lockedBy).tapped) && !(Rx(o).mayNotUntap && o.tapped && allPerms().some(l => l.lockedBy === o.uid))) { if (o.tapped) o.whoUntapStepTurn = G.turn; o.tapped = false; } });
    }
    P.bf.forEach(o => { o.sick = false; });
    mesmeric(P, wasTapped.filter(o => !o.tapped).length);
    // Mindslaver: this turn is played by its controller (the computer plays it against this player's interest)
    if (P.slavedTurn && P.slavedTurn.from < G.turn) { P.slaved = P.slavedTurn; delete P.slavedTurn; log(`${G.players[P.slaved.by].name} ${you(G.players[P.slaved.by]) ? 'control' : 'controls'} ${P.name}'s turn (Mindslaver).`); }
    G.trigCount = 0;
    G.combatFired = false; G.extraCombat = 0; G.extraCombatOn = false;
    G.castThisTurn = 0;
    G.lastCastBy = G.castBy || Z();
    G.castBy = Z();
    emptyPools();
    log(`— Turn ${G.turn}: ${you(P) ? 'your' : `${P.name}'s`} turn —`);
    await dealsTick(P); // after the header, so deals made or ended at the start of a turn read under that turn
    G.phase = 'upkeep';
    await runDelayed('upkeep', P);
    await suspendTick(P);
    // Echo (702.30): pay its echo cost at your next upkeep, or sacrifice it
    for (const o of P.bf.filter(x => x.echoDue && Rx(x).echo)) {
        o.echoDue = false;
        const plan = planPayment(P, Rx(o).echo);
        const pay = plan && (P.isAI || AUTOPLAY ? P.hand.filter(h => Rx(h).kind !== 'land').length <= 2 || creatureValue(o) >= 4 : await askYes(P, `Echo: pay ${costSymbols(Rx(o).echo)} to keep ${o.card.name}? (Cancel = sacrifice it.)`, { card: o.card }));
        if (pay) { plan.forEach(x => tapSource(P, x)); log(`${P.name} ${you(P) ? 'pay' : 'pays'} the echo for ${o.card.name}.`); }
        else { log(`${P.name} ${you(P) ? "don't" : "doesn't"} pay the echo - ${o.card.name} is sacrificed.`); fire('sacrificed', { o }); dieOrLeave(o, 'gy'); }
    }
    // Cumulative upkeep (702.24): an age counter, then pay for each or sacrifice it
    for (const o of P.bf.filter(x => Rx(x).cumUpkeep && !lostAbilities(x))) {
        o.ctr.age = (o.ctr.age || 0) + 1;
        const n = o.ctr.age, c = Rx(o).cumUpkeep, cost = { ...c };
        ['generic', 'W', 'U', 'B', 'R', 'G', 'C'].forEach(k => { cost[k] = (c[k] || 0) * n; });
        const plan = planPayment(P, cost);
        const pay = plan && (P.isAI || AUTOPLAY ? n <= 3 && availableMana(P) - costTotal(cost) >= 2 : await askYes(P, `Cumulative upkeep: pay ${costSymbols(cost)} to keep ${o.card.name} (${n} age counter${n === 1 ? '' : 's'})? (Cancel = sacrifice it.)`, { card: o.card }));
        if (pay) { plan.forEach(x => tapSource(P, x)); log(`${P.name} ${you(P) ? 'pay' : 'pays'} ${costSymbols(cost)} cumulative upkeep for ${o.card.name}.`); }
        else { log(`${P.name} ${you(P) ? "don't" : "doesn't"} pay the cumulative upkeep - ${o.card.name} is sacrificed.`); fire('sacrificed', { o }); dieOrLeave(o, 'gy'); }
    }
    for (const nd of P.bf.filter(x => x.whoUntapStepTurn === G.turn && Rx(x).whoNinth && !lostAbilities(x))) { log(`${P.name} gets an additional upkeep step (${nd.card.name}).`); fire('upkeep'); await settle(); if (G.over) return; }
    fire('upkeep');
    await settle();
    if (G.over) return;
    await upkeepGyActs(P);
    if (G.over) return;
    await upkeepWindow(P);
    if (G.over) return;
    const skipDraw = (P.skip && P.skip.turn === G.turn && P.skip.what === 'draw') || P.bf.some(x => Rx(x).skipDraw && !lostAbilities(x));
    if ((!G.firstTurn || G.players.length > 2) && !skipDraw && !(typeof leaSanctuary === 'function' && await leaSanctuary(P))) { G.inDrawStep = true; const dleft = (!P.isAI && typeof ecDredgePrompt === 'function') ? await ecDredgePrompt(P, 1) : 1; if (dleft > 0) drawCards(P, dleft, P.i !== 0); G.inDrawStep = false; }
    if (typeof slLibraryDrawStep === 'function') await slLibraryDrawStep(P); // Sylvan Library (15w-sixlists.js)
    G.firstTurn = false;
    // Sagas get a lore counter at the start of the precombat main phase (714.3b)
    P.bf.filter(o => Rx(o).saga && !o.sagaDone).forEach(o => { sagaLore(P, o, 1); });
    await settle();
    if (G.over) return;
    sba();
    if (G.over) return;
    G.phase = 'main1';
    await runDelayed('main', P);
    await radTick(P);
    fire('main1');
    await settle();
    if (G.over) return;
    G.busy = P.isAI || !!P.slaved;
    renderGame();
    if (P.slaved) { await slavedTurn(P); return; }
    if (P.isAI) await aiTurn(P);
}
// Abilities that work only during your upkeep (Grim Reminder, Nim Devourer): offered then
async function upkeepGyActs(P) {
    for (const o of P.gy.slice()) {
        for (const a of (Rx(o).gyActs || []).filter(x => x.upkeepOnly)) {
            if (!P.gy.includes(o) || !canActivate(P, o, a)) continue;
            const yes = P.isAI || AUTOPLAY ? (a.effects.some(e => e.t === 'nimDevour') ? P.bf.some(x => isCreature(x) && creatureValue(x) < 3) : true) : await askYes(P, `Upkeep: ${o.card.name} - ${a.text.replace(/~/g, o.card.name)}?`, { card: o.card });
            if (yes) { await activate(P, o, a); await settle(); }
        }
    }
}
// A turn under Mindslaver: its controller makes the choices. The computer plays it against the player:
// lands are played, nothing is cast, every creature attacks.
async function slavedTurn(P) {
    const by = G.players[P.slaved.by];
    delete P.slaved;
    aiPlayLand(P);
    await settle();
    if (G.over) return;
    G.phase = 'combat';
    fire('combat'); await settle();
    const atk = P.bf.filter(canAttackWith);
    if (atk.length && !(P.skip && P.skip.turn === G.turn && P.skip.what === 'combat')) {
        G.phase = 'declareAttackers'; declareAttackers(P, atk); await settle(); if (G.over) return;
        G.phase = 'declareBlocks';
        const D = opp(P);
        G.blocks = D.isAI ? aiChooseBlocks(D, P) : {};
        if (!D.isAI && D.bf.some(o => isCreature(o) && !o.tapped)) { G.busy = false; await new Promise(resolve => { G.mode = { type: 'block', who: D.i, picked: null, resolve }; renderGame(); }); G.busy = true; }
        fixMenace(); fireBlocked(); logBlocks(); await settle(); if (G.over) return;
        if (typeof bandChoices === 'function') await bandChoices();
        await combatDamage(P); await settle(); if (G.over) return;
    }
    log(`${by.name} ${you(by) ? 'end' : 'ends'} ${P.name}'s turn.`);
    await endTurn(P);
}

// Delayed triggers: "at the beginning of the next turn's upkeep", "at the beginning of your next main phase"
async function runDelayed(at, active) {
    const due = (G.delayed || []).filter(d => d.at === at && d.after < G.turn && ((at === 'upkeep' && !d.own) || d.P === active));
    if (!due.length) return;
    G.delayed = G.delayed.filter(d => !due.includes(d));
    for (const d of due) { log(d.label); for (const e of d.effects) { if (e.t === 'reboundCast') await applyChoiceEffect(d.P, e, d.src, null); else await applyEffect(d.P, e, null, d.src); } }
}
async function endTurn(P) {
    if (G.over || G.active !== P.i || !G.players.includes(P)) return;
    G.mode = null;
    G.phase = 'end';
    emptyPools();
    const skipEnd = G.endTurnAt === G.turn; // "End the turn": the end step never happens (CR 723.1)
    if (skipEnd) { log('The end step is skipped: the turn goes straight to cleanup.'); }
    else if (G.monarch === P.i) { log(`${P.name} ${you(P) ? 'are' : 'is'} the monarch and ${you(P) ? 'draw' : 'draws'} a card (rule 724.2).`); drawCards(P, 1); }
    if (!skipEnd) P.bf.filter(o => o.impending && o.ctr.time > 0).forEach(o => { o.ctr.time--; log(`${o.card.name} loses a time counter (${o.ctr.time} left).`); });
    if (!skipEnd) { fire('end'); await settle(); if (G.over) return; await endStepWindow(P); if (G.over) return; }
    if (!skipEnd) allPerms().filter(o => o.dashTurn === G.turn).forEach(o => { o.dashTurn = 0; log(`${o.card.name} returns to its owner's hand (dash).`); leaveBattlefield(o, 'hand'); });
    if (!skipEnd) allPerms().filter(o => o.sacAtEnd === G.turn && !(o.token && G.active === o.owner && hasType(o, 'Warrior') && G.players[o.owner].bf.some(a => Rx(a).prWarriorKeep && !lostAbilities(a)))).forEach(o => { log(`${o.card.name} is sacrificed at the end of the turn.`); dieOrLeave(o, 'gy'); });
    if (typeof runEndQueue === 'function' && !skipEnd) await runEndQueue(); // delayed "next end step" abilities wait for a real end step
    // Magic 2010: Stone Giant's flier is destroyed; Protean Hydra gets its counters back
    allPerms().filter(o => o.destroyAtEnd === G.turn).forEach(o => { delete o.destroyAtEnd; destroy(o, 'is destroyed (Stone Giant)'); });
    allPerms().filter(o => o.proteanDue > 0).forEach(o => { const k = o.proteanDue; o.proteanDue = 0; putCounters(o, k); log(`${o.card.name} gets ${k} +1/+1 counters.`); });
    sba();
    // Daretti's emblem; Treasure Nabber's borrowed artifacts go back
    G.players.forEach(X => X.gy.filter(o => o.returnAtEnd).forEach(o => { o.returnAtEnd = false; log(`${o.card.name} returns to the battlefield (Daretti's emblem).`); putOntoBattlefield(X, o, false); }));
    allPerms().filter(o => o.nabbedUntil === G.turn).forEach(o => { const from = G.players[o.owner], to = G.players[o.realOwner]; if (!to) { delete o.nabbedUntil; return; } pull(from.bf, o); o.owner = o.realOwner; delete o.realOwner; delete o.nabbedUntil; to.bf.push(o); log(`${o.card.name} returns to ${to.name}.`); });
    allPerms().filter(o => o.exileAtEnd === G.turn).forEach(o => { leaveBattlefield(o, 'exile'); });
    allPerms().filter(o => o.warpExile === G.turn).forEach(o => { log(`${o.card.name} is exiled (warp); it can be cast from exile on a later turn.`); leaveBattlefield(o, 'exile'); if (G.players[o.owner].exile.includes(o)) o.warpedTurn = G.turn; });
    allPerms().filter(o => o.copyOf && o.copyTurn === G.turn).forEach(o => { o.card = o.copyOf; delete o.copyOf; delete o.copyTurn; log(`${o.card.name} is itself again.`); });
    allPerms().filter(o => o.ttOrig && o.ttTurn === G.turn).forEach(o => { o.card = o.ttOrig; o.ttOrig = null; }); // "until end of turn" animations end at cleanup (Hostile Desert, Tangletrove Kelp, Nissa)
    while (P.hand.length > (typeof maxHandSize === 'function' ? maxHandSize(P) : 7) && !P.noMaxHand && !P.bf.some(x => Rx(x).noMaxHand) && !(typeof pipNoMax === 'function' && pipNoMax(P))) {
        // 514.1: the player chooses what to discard down to seven (the computer throws away its most expensive card)
        const over = P.hand.length - 7;
        // a person with two or more to throw away gets one panel (spellslinger/15zk-discard-many.js), not one question per card
        if (!P.isAI && over >= 2 && !G.hotseat && typeof pickDiscardMany === 'function' && (window.__DISCARD_UI || typeof AUTOPLAY === 'undefined' || !AUTOPLAY)) {
            const chosen = await pickDiscardMany(P, over);
            if (typeof recAdd === 'function') recAdd(`» ${P.name} chose [Hand size panel: discard ${over}]: ${chosen.map(d => d.card.name).join(', ')}`);
            for (const d of chosen) { if (!P.hand.includes(d)) continue; pull(P.hand, d); P.gy.push(d); d.discardTurn = G.turn; d.hsDiscard = G.turn; log(`${P.name} ${you(P) ? 'discard' : 'discards'} ${d.card.name} (hand size).`); }
            if (chosen.length) continue;
        }
        const d = (!P.isAI ? await pickCard(P, P.hand, `Hand size: discard ${over} more card${over === 1 ? '' : 's'} (down to 7)`, { required: true }) : null) || P.hand.slice().sort((a, b) => b.card.cmc - a.card.cmc)[0];
        pull(P.hand, d);
        P.gy.push(d); d.discardTurn = G.turn; d.hsDiscard = G.turn;
        log(`${P.name} ${you(P) ? 'discard' : 'discards'} ${d.card.name} (hand size).`);
    }
    if ((G.trigQ || []).length || P.gy.some(c => c.discardTurn === G.turn && c.discardSeen !== G.turn)) { discardWatch(); await settle(); if (G.over) return; } // Megrim on hand-size discards
    allPerms().forEach(o => { o.dmg = 0; o.dt = false; o.tp = 0; o.tq = 0; o.tkw = []; o.regen = 0; if (o.dcCardBack) { o.card = o.dcCardBack; delete o.dcCardBack; } if (o.p1OrigCard && o.permAnimated && o.permAnimated.until === G.turn) { o.card = o.p1OrigCard; delete o.p1OrigCard; delete o.permAnimated; } }); // Sarkhan, the Dragonspeaker: a creature only until end of turn
    // Stolen creatures go back (threaten effects end, 514.2)
    allPerms().filter(o => o.realOwner !== undefined && o.stolenTurn !== undefined).forEach(o => {
        if (o.realOwner === undefined) return; // already sent home (listed twice)
        pull(G.players[o.owner].bf, o);
        o.owner = o.realOwner; delete o.realOwner; delete o.stolenTurn;
        G.players[o.owner].bf.push(o);
        log(`${o.card.name} goes back to ${you(G.players[o.owner]) ? 'you' : G.players[o.owner].name}.`);
    });
    G.defender = null;
    await passTurn(P);
}

// The turn passes to whoever takes the next one (also used when a turn is skipped: Time Vault)
async function passTurn(P) {
    if (!G.players.includes(P)) return; // a turn left over from a Shahrazad subgame
    G.extra = G.extra || Z();
    while (G.extra[P.i] > 0 && typeof mkSkipExtra === 'function' && mkSkipExtra(P)) { G.extra[P.i]--; log(`${P.name} ${you(P) ? 'skip' : 'skips'} the extra turn.`); }
    while (G.extraQ && G.extraQ.length && G.players[G.extraQ[0]] && typeof mkSkipExtra === 'function' && mkSkipExtra(G.players[G.extraQ[0]])) { const sk = G.players[G.extraQ.shift()]; log(`${sk.name} ${you(sk) ? 'skip' : 'skips'} the extra turn (Trouble in Pairs).`); }
    if (G.extra[P.i] > 0) { G.extra[P.i]--; P.begunExtraTurn = true; log(`${P.name} ${you(P) ? 'take' : 'takes'} an extra turn.`); } // begunExtraTurn: H.M.S. Bounty
    else if (G.extraQ && G.extraQ.length && G.players[G.extraQ[0]] && !G.players[G.extraQ[0]].out) { // an extra turn for another player (a gift): they play it, then the turn order goes on from the player whose turn it was
        if (G.baseActive === undefined || G.baseActive === null) G.baseActive = G.active;
        const w = G.players[G.extraQ.shift()]; G.active = w.i; w.begunExtraTurn = true; log(`${w.name} ${you(w) ? 'take' : 'takes'} an extra turn.`);
    } else {
        if (G.extraQ && G.extraQ.length) G.extraQ = G.extraQ.filter(i => G.players[i] && !G.players[i].out);
        if (G.baseActive !== undefined && G.baseActive !== null && !(G.extraQ && G.extraQ.length)) { G.active = G.baseActive; G.baseActive = null; }
        G.active = G.players.length === 2 ? 1 - G.active : seatAfter(G.active).i;
    }
    G.turn++;
    await pause(250);
    beginTurn();
}

// ---- Your actions ----
async function humanCast(uid) {
    const P = me();
    const o = findObj(uid);
    closeSheet();
    if (G.mode && G.mode.type === 'pay') { toast('Finish paying first (or Cancel).'); return; }
    const responding = G.mode && G.mode.type === 'respond' ? G.mode : null;
    if (!o || G.busy && !(G.mode && (G.mode.type === 'block' || responding))) return;
    if (!canCastNow(P, o)) { toast(G.stack.length ? 'Only instants (and flash) while something is on the stack.' : 'You can\'t cast that right now.'); return; }
    if (!canPay(P, o)) { toast('Not enough mana.'); return; }
    const savedMode = G.mode;
    o.teamworked = false;
    if (Rx(o).teamwork && teamworkCrew(P, o)) o.teamworked = await askYes(P, `${o.card.name}: use teamwork (tap creatures with total power ${Rx(o).teamwork}) to choose both modes?`, { card: o.card });
    if (Rx(o).modes) {
        const i = await pickModes(P, Rx(o), Rx(o).modes, o);
        G.mode = savedMode;
        if (i === null) { renderGame(); return; }
        o.mode = i;
    }
    o.kicked = false;
    if (Rx(o).kicker && canKick(P, o)) o.kicked = await askYes(P, Rx(o).offspring ? `Pay offspring for ${o.card.name}? (A 1/1 token copy of it enters too.)` : Rx(o).entwine ? `Pay the entwine cost ${costSymbols(Rx(o).kicker)} for ${o.card.name}? (You get both modes.)` : `Pay the kicker cost for ${o.card.name}?`, { card: o.card });
    o.kickN = 0;
    if (Rx(o).multikicker) { const mk = maxKick(P, o); if (mk > 0) { const v = await askNumber(P, `How many times do you pay the multikicker cost for ${o.card.name}?`, 0, mk, 0, { card: o.card, ok: 'Continue' }); o.kickN = v > 0 ? Math.min(v, mk) : 0; o.kicked = o.kickN > 0; } }
    o.svKickG = false; o.svKickU = false;
    if (Rx(o).svKickers && typeof svKickAsk === 'function') await svKickAsk(P, o);
    o.repN = 0;
    if (repCostOf(P, o)) { const mr = maxRep(P, o); if (mr > 0) { const v = await askNumber(P, `How many times do you pay the replicate cost ${costSymbols(repCostOf(P, o))} for ${o.card.name}? (One copy each.)`, 0, mr, 0, { card: o.card, ok: 'Continue' }); o.repN = v > 0 ? Math.min(v, mr) : 0; } }
    o.sacN = 0; o.sacList = []; o.exileBlueN = 0; o.exileBlueList = [];
    if (Rx(o).sacReduce) { const fod = P.bf.filter(isCreature); if (fod.length) { const n = await askNumber(P, `Sacrifice how many creatures to reduce the cost of ${o.card.name} by {${Rx(o).sacReduce}} each?`, 0, fod.length, 0, { card: o.card, ok: 'Continue' }); if (n > 0) { const left = fod.slice(); for (let k = 0; k < n; k++) { const x = await pickCard(P, left, `${o.card.name}: sacrifice a creature (${k + 1} of ${n})`, { required: true }); if (!x) break; left.splice(left.indexOf(x), 1); o.sacList.push(x); } o.sacN = o.sacList.length; } } }
    if (Rx(o).exileBlueReduce) { const blue = P.hand.filter(x => x !== o && (x.card.colors || []).includes('U')); if (blue.length) { const n = await askNumber(P, `Exile how many blue cards from your hand to reduce the cost of ${o.card.name}?`, 0, blue.length, 0, { card: o.card, ok: 'Continue' }); if (n > 0) { const left = blue.slice(); for (let k = 0; k < n; k++) { const x = await pickCard(P, left, `${o.card.name}: exile a blue card (${k + 1} of ${n})`, { required: true }); if (!x) break; left.splice(left.indexOf(x), 1); o.exileBlueList.push(x); } o.exileBlueN = o.exileBlueList.length; } } }
    o.giftPromised = false;
    if (Rx(o).gift && oppsOf(P).length) {
        o.giftPromised = await askYes(P, `Promise a gift with ${o.card.name}? (${typeof giftTextOf === 'function' ? giftTextOf(Rx(o).gift) : 'An opponent draws a card'}; you get the bonus effect.)`, { card: o.card, yes: 'Promise the gift', no: 'No gift' });
        o.giftTo = undefined;
        if (o.giftPromised) { const GF = typeof chooseFoeTarget === 'function' ? await chooseFoeTarget(P, `${o.card.name}: which opponent gets the gift?`) : oppsOf(P)[0]; o.giftTo = GF ? GF.i : undefined; }
    }
    if (Rx(o).gift) o.giftFresh = true; // the promise was just asked for: castSpell keeps it (a spell cast another way starts with no promise)
    if (typeof blcOffspringAsk === 'function') await blcOffspringAsk(P, o); // Zinnia gives creature spells offspring {2}
    o.buyback = false;
    if (Rx(o).buyback && canBuyback(P, o)) o.buyback = await askYes(P, `Pay the buyback cost for ${o.card.name}? (It returns to your hand when it resolves.)`, { card: o.card });
    if (Rx(o).cost.x && !Rx(o).xFromTarget) {
        const mx = maxX(P, o);
        const v = await askNumber(P, `Choose X for ${o.card.name}`, 1, mx, mx, { card: o.card, ok: 'Cast' });
        if (!(v >= 1 && v <= mx)) { renderGame(); return; }
        o.xVal = v;
    }
    // Assist: another person at the table may pay part of the generic cost (the computer never helps)
    o.assist = []; o.assistN = 0;
    if (Rx(o).assist && typeof frAssistAsk === 'function') await frAssistAsk(P, o);
    // "Any number of target ...": the targets are chosen now, as the spell is cast (CR 601.2c), not when it resolves
    o.multi = null;
    if (typeof frMultiOf === 'function' && frMultiOf(o)) { o.multi = await frMultiChoose(P, o, frMultiOf(o).multi, o.xVal || 0); if (!o.multi) { renderGame(); return; } }
    else if (typeof preChoose === 'function') { const pc = await preChoose(P, o, spellEffects(o)); if (pc === false) { renderGame(); return; } if (pc) o.multi = pc; } // targets chosen with the cast (15x-casting.js)
    let target = null;
    const te = firstTargetEffect(o);
    if (te) {
        if (!validTargets(P, te, o).length) { toast('There\'s nothing to target.'); return; }
        target = await chooseTarget(P, te, o, true);
        G.mode = savedMode;
        if (!target) { renderGame(); return; }
        if (Rx(o).isAura && !target.o) { toast('Auras go on creatures.'); renderGame(); return; }
        if (Rx(o).xFromTarget && target.o) o.xVal = target.o.card.cmc || 0;
    }
    if (te && !Rx(o).isAura && typeof chooseAllTargets === 'function' && !(typeof frMultiOf === 'function' && frMultiOf(o))) { const tg = await chooseAllTargets(P, o, withX(spellEffects(o), o.xVal || 0), target); if (tg) o.multi = { ...(o.multi || { pre: [], cmd: {}, list: [] }), tg }; G.mode = savedMode; }
    // You tap the mana yourself (manual mode); the target counts for cost reductions
    o._tgt = target;
    const paid = await humanPay(P, totalCost(P, o), extraCost(P, o) + (costOf(P, o).x ? (o.xVal || 0) * xMult(o) : 0), payOpts(o), o.card.name);
    o._tgt = null;
    G.mode = savedMode;
    if (!paid) { renderGame(); return; }
    if (responding) {
        // Our response goes on the stack; the stack loop carries on from there
        G.mode = null;
        G.priority = null;
        await castSpellAsResponse(P, o, target);
        responding.resolve(true);
        return;
    }
    G.busy = true;
    await castSpell(P, o, target);
    G.busy = G.players[G.active].isAI && !(G.mode && G.mode.type === 'block');
    renderGame();
}
// Cast the other half: a modal double-faced card's back, an adventure, a split card's right half
async function humanCastBack(uid) {
    const o = findObj(uid);
    if (!o || !o.front || !o.front.back) return;
    o.card = o.front.back;
    if (rulesFor(o.card).kind === 'land') { if (!canPlayLand(me(), o)) { o.card = o.front; toast('You can only play one land a turn, in your main phase.'); closeSheet(); return; } humanPlayLand(uid); return; }
    await humanCast(uid);
    if (me().hand.includes(o) || me().command.includes(o) || me().gy.includes(o)) o.card = o.front; // not cast after all
}
// Foretell (702.143): during your turn, pay {2} and exile the card face down; cast it on a later turn for its foretell cost
async function humanForetell(uid) {
    const o = findObj(uid), P = me();
    closeSheet();
    if (!o || !P.hand.includes(o) || !Rx(o).foretell || G.active !== P.i) return;
    const cost = parseCost('{2}');
    if (!planPayment(P, cost)) { toast('Not enough mana to foretell.'); return; }
    if (manual(P) && !(await humanPay(P, cost, 0, {}, `Foretell ${o.card.name}`))) { renderGame(); return; }
    const plan = planPayment(P, cost); if (plan) plan.forEach(x => tapSource(P, x));
    pull(P.hand, o); P.exile.push(o); o.foretoldTurn = G.turn;
    log(`${P.name} ${you(P) ? 'foretell' : 'foretells'} a card (exiled face down).`);
    renderGame();
}
async function humanCastAlt(uid) {
    const o = findObj(uid);
    if (!o) return;
    o.altCast = true;
    if (!canCastNow(me(), o) || !canPay(me(), o)) { o.altCast = false; closeSheet(); toast(`Can't ${Rx(o).alt.text} right now.`); return; }
    await humanCast(uid);
    if (me().hand.includes(o)) o.altCast = false;
}
async function humanCastAs(uid, md) {
    const o = findObj(uid);
    if (!o) return;
    o.castAs = md;
    if (!canCastNow(me(), o) || !canPay(me(), o)) { o.castAs = null; closeSheet(); toast('You can\'t cast it that way right now.'); return; }
    await humanCast(uid);
    o.castAs = null;
}
async function humanCastEvoke(uid) {
    const o = findObj(uid);
    if (!o) return;
    o.evoked = true;
    if (!canCastNow(me(), o) || !canPay(me(), o)) { o.evoked = false; closeSheet(); toast('Not enough mana to evoke.'); return; }
    await humanCast(uid);
    if (me().hand.includes(o)) o.evoked = false; // not cast after all
}
async function humanCastOverload(uid) {
    const o = findObj(uid);
    if (!o) return;
    o.overloaded = true;
    if (!canPay(me(), o)) { o.overloaded = false; closeSheet(); toast('Not enough mana to overload.'); return; }
    await humanCast(uid);
    if (me().hand.includes(o)) o.overloaded = false; // not cast after all
}
async function humanPlayLand(uid) {
    const o = findObj(uid);
    closeSheet();
    if (!o || !canPlayLand(me(), o)) { toast('You can only play one land a turn, in your main phase.'); return; }
    G.busy = true;
    await playLand(me(), o);
    renderGame();
    settle().then(() => { G.busy = false; renderGame(); });
}
async function humanEquip(uid) {
    const seat0 = seatNow(); // the acting seat, fixed at the start: an await below must not change who is acting
    closeSheet();
    const eq = onBf(uid);
    const P = G.players[seat0];
    if (!eq || G.active !== seat0 || !MAIN.includes(G.phase)) { toast('Equip at sorcery speed: in your main phase.'); return; }
    const mine = P.bf.filter(c => isCreature(c) && equipOk(eq, c));
    if (!mine.length) { toast(Rx(eq).equipOnly ? `${eq.card.name} can only equip a ${Rx(eq).equipOnly}.` : 'You have no creature to equip.'); return; }
    if (!planPayment(P, equipCost(P, eq, null), 0, null, { forType: eq.card.type.replace(/\bEquipment\b/, 'Equip') }) && !mine.some(c => planPayment(P, equipCost(P, eq, c), 0, null, { forType: eq.card.type.replace(/\bEquipment\b/, 'Equip') }))) { toast('Not enough mana to equip.'); return; }
    const t = await chooseTarget(P, { target: 'creature', ...(Rx(eq).equipOnly === 'legendary creature' ? { only: 'legendary creature' } : {}) }, eq, true);
    if (!t || !t.o || t.o.owner !== seat0) { if (t) toast('Equip your own creature.'); renderGame(); return; }
    if (!equipOk(eq, t.o)) { toast(`${eq.card.name} can only equip a ${Rx(eq).equipOnly}.`); renderGame(); return; }
    if (!(await humanPay(P, equipCost(P, eq, t.o), 0, { forType: eq.card.type.replace(/\bEquipment\b/, 'Equip') }, `Equip ${eq.card.name}`))) return;
    await equip(P, eq, t.o);
}
// Creatures that must attack if able: "attacks each combat", a one-turn order, or Goblin Rabblemaster's Goblins
function forcedAttack(o) {
    return !!(Rx(o).mustAttack || isGoaded(o) || (hasType(o, 'Juggernaut') && G.players[o.owner].bf.some(a => Rx(a).juggernautsAttack && !lostAbilities(a))) || o.mustAttackTurn === G.turn || (hasType(o, 'Goblin') && G.players[o.owner].bf.some(l => l !== o && Rx(l).forceGoblins && !lostAbilities(l))));
}
async function goToCombat() {
    const seat0 = seatNow(); // the acting seat, fixed at the start: an await below must not change who is acting
    if (G.active !== seat0 || G.phase !== 'main1' || G.busy) { // say why, instead of doing nothing (a silent button looked broken: Perry's report 2026-12-10)
        if (G && !G.over && G.active === seat0 && !(typeof AUTOPLAY !== 'undefined' && AUTOPLAY)) toast(G.busy ? 'Wait for the current action to finish, then go to combat.' : G.phase === 'main2' ? 'Combat is over for this turn (you are in your second main phase).' : G.mode ? 'Finish what you are choosing first.' : 'You can go to combat from your first main phase.');
        return;
    }
    if (G.players[seat0].skip && G.players[seat0].skip.turn === G.turn && G.players[seat0].skip.what === 'combat') { toast('You skip combat this turn (Fatespinner).'); return; }
    G.combatCk = typeof slCheckpoint === 'function' && !G.stack.length ? slCheckpoint() : null; // so cancelling the attack can walk everything back (15x-casting.js)
    emptyPools();
    if (!G.combatFired) { G.combatFired = true; fire('combat'); G.busy = true; await settle(); G.busy = false; }
    if (!G.players[seat0].bf.some(canAttackWith) && !(typeof leaStatueReady === 'function' && leaStatueReady(G.players[seat0]))) { G.combatCk = null; G.phase = 'main2'; toast('Combat resolved (no eligible attackers) — moving to Main 2.'); renderGame(); return; }
    G.phase = 'declareAttackers';
    G.mode = { type: 'attack', sel: new Set(G.players[seat0].bf.filter(o => canAttackWith(o) && (forcedAttack(o) || G.players[seat0].mustAttackTurn === G.turn)).map(o => o.uid)) };
    renderGame();
}
// Each attacker attacks the player or one of their planeswalkers (508.1b)
function chooseAttackTargets(sel, pws) {
    sel.forEach(o => { delete o.attackPW; });
    return new Promise(resolve => {
        window.__atkT = (uid, v) => { const o = onBf(uid); if (o) { if (v) o.attackPW = Number(v); else delete o.attackPW; } };
        window.__atkOk = ok => { closeModal(); if (!ok) sel.forEach(o => { delete o.attackPW; }); resolve(ok); };
        showModal(`<h2>What does each creature attack?</h2><p class="note">You can attack ${esc(foe().name)}, their planeswalkers or the battles they protect. Damage to a planeswalker removes loyalty (rule 120.3c); damage to a battle removes defense counters (rule 120.3h).</p>
            <div class="row" style="flex-direction:column; align-items:stretch; gap:8px;">${sel.map(o => `<label class="row" style="justify-content:space-between; gap:8px;"><span>${esc(o.card.name)} (${pow(o)}/${tou(o)})</span>
            <select onchange="__atkT(${o.uid}, this.value)"><option value="">${esc(foe().name)}</option>${pws.map(w => `<option value="${w.uid}">${esc(w.card.name)} (${isBattle(w) ? `battle, defense ${w.ctr.defense || 0}` : `loyalty ${w.ctr.loyalty || 0}`})</option>`).join('')}</select></label>`).join('')}</div>
            <div class="row" style="justify-content:center; margin-top:10px; gap:8px;"><button class="btn" onclick="__atkOk(false)">Cancel</button><button class="btn primary" onclick="__atkOk(true)">Attack</button></div>`);
    });
}
// Cancelling the attack goes back to the main phase as if combat had never started: the beginning-of-combat triggers and abilities, the mana pool, tokens, counters and draws they made are all undone
function cancelAttack() {
    const ck = G.combatCk; G.combatCk = null;
    if (ck && !G.extraCombatOn && typeof slRestore === 'function' && slRestore(ck)) { G.mode = null; G.phase = 'main1'; G.combatFired = false; G.busy = false; toast('Combat cancelled: its beginning-of-combat effects were undone.'); renderGame(); return; }
    G.mode = null; G.phase = G.extraCombatOn ? 'main2' : 'main1'; renderGame();
}
async function confirmAttack() {
    const sel = [...G.mode.sel].map(onBf).filter(o => o && canAttackWith(o));
    me().bf.filter(o => canAttackWith(o) && forcedAttack(o) && !sel.includes(o)).forEach(o => sel.push(o)); // they must attack if able
    G.mode = null;
    if (!sel.length) { toast('No creatures were chosen to attack, so combat was cancelled. Tap your creatures first, then Attack.'); cancelAttack(); return; }
    const pod = G.players.length > 2 && foes(me()).length > 1;
    const pws = pod ? [...foes(me()).flatMap(F => F.bf.filter(isPlaneswalker).filter(w => !jaceNoAttack(w, me()))), ...me().bf.filter(isBattle)] : [...foe().bf.filter(isPlaneswalker).filter(w => !jaceNoAttack(w, me())), ...me().bf.filter(isBattle)];
    if (pod) { const ok = await choosePodTargets(sel, foes(me()), pws); if (!ok) { cancelAttack(); return; } }
    else if (pws.length) { const ok = await chooseAttackTargets(sel, pws); if (!ok) { cancelAttack(); return; } }
    G.busy = true;
    if (pod) { // the player most of the attackers go at is the main defender; ask about each peace deal that would be broken
        const cnt = {}; sel.forEach(o => { cnt[o.atkTo] = (cnt[o.atkTo] || 0) + 1; });
        G.defender = Number(Object.entries(cnt).sort((a, b) => b[1] - a[1])[0][0]);
        for (const i of Object.keys(cnt).map(Number)) {
            const F = G.players[i];
            if (hasPeace(me().i, i) && !(await askYes(me(), `You have a peace deal with ${nm(F)}. Attack anyway? (You break your word and they will remember.)`, { card: F.command[0] && F.command[0].card, yes: 'Break the deal and attack', no: 'Cancel the attack' }))) { sel.forEach(o => { delete o.atkTo; delete o.attackPW; }); G.busy = false; G.defender = null; G.phase = 'main1'; renderGame(); return; }
        }
    } else if (G.players.length > 2) G.defender = foe().i; // a pod: the opponent whose bar you have selected
    if (!pod && (G.players.length > 2 || (G.deals && G.deals.length)) && hasPeace(me().i, G.players.length > 2 ? G.defender : opp(me()).i) && !(await askYes(me(), `You have a peace deal with ${nm(foe())}. Attack anyway? (You break your word and they will remember.)`, { card: foe().command[0] && foe().command[0].card, yes: 'Break the deal and attack', no: 'Cancel the attack' }))) { G.busy = false; G.defender = null; G.phase = 'main1'; renderGame(); return; }
    if (typeof hhAnnexAsk === 'function') await hhAnnexAsk(me(), sel); // Norn's Annex: pay {W}, pay 2 life or don't attack
    G.combatCk = null; // the attack is declared: combat can't be walked back any more
    declareAttackers(me(), sel);
    await exertChoices(me(), sel);
    G.phase = 'declareBlocks';
    renderGame();
    await pause(400);
    await settle();
    if (G.over) return;
    await combatWindow('Attackers declared');
    if (G.over) return;
    if (!(await chooseBlocksAll(me(), { hardRemoval: true }))) return;
    fixMenace(); fireBlocked();
    logBlocks();
    fire('blocks', { list: Object.values(G.blocks).flat().map(onBf).filter(Boolean) });
    await settle();
    await combatWindow('Blockers declared');
    if (G.over) return;
    G.phase = 'afterBlocks';
    G.busy = false;
    renderGame();
}
function logBlocks() {
    const lines = Object.entries(G.blocks).filter(([a, bs]) => onBf(Number(a)) && bs.every(onBf))
        .map(([a, bs]) => `${bs.map(u => onBf(u).card.name).join(' and ')} ${bs.length > 1 ? 'block' : 'blocks'} ${onBf(Number(a)).card.name}`);
    if (!G.attackers.length && !lines.length) return; // nothing attacked, so there is nothing to block
    log(lines.length ? `Blocks: ${lines.join('; ')}.` : 'No blocks.');
}
async function dealDamage() {
    const seat0 = seatNow(); // the acting seat, fixed at the start: an await below must not change who is acting
    if (G.phase !== 'afterBlocks' || G.active !== seat0) return;
    G.busy = true;
    if (typeof bandChoices === 'function') await bandChoices();
    combatDamage(G.players[seat0]);
    await settle();
    await combatWindow('Combat damage dealt');
    if (!G.over && G.extraCombat > 0) { await startExtraCombat(); return; }
    G.phase = 'main2';
    fireMain2(); await settle();
    G.busy = false;
    renderGame();
}
// Exert (701.43): you may exert a creature as it attacks; it won't untap during your next untap step
async function exertChoices(P, list) {
    for (const o of list) {
        if (!Rx(o).exert || lostAbilities(o) || !onBf(o.uid) || o.exertedTurn === G.turn || !(Rx(o).trig || []).some(t => t.ev === 'exerted')) continue;
        const yes = P.isAI || AUTOPLAY ? aiWantsExert(P, o) : await askYes(P, `Exert ${o.card.name}? It won't untap during your next untap step.`, { card: o.card, yes: 'Exert', no: "Don't" });
        if (!yes) continue;
        o.exertedTurn = G.turn; o.skipUntap = true;
        log(`${P.name} ${you(P) ? 'exert' : 'exerts'} ${o.card.name}.`);
        fire('exerted', { o });
    }
}
function aiWantsExert(P, o) {
    const eff = ((Rx(o).trig || []).find(t => t.ev === 'exerted') || { effects: [] }).effects[0];
    if (!eff) return false;
    if (eff.t === 'celebrant') return (G.attackers || []).map(onBf).some(x => x && x !== o && x.owner === o.owner);
    if (needsTarget(eff)) { const t = aiPickTarget(P, eff, o); return !!(t && t.o && creatureValue(t.o) >= 3); }
    return true;
}
// An additional combat phase (Combat Celebrant): beginning of combat triggers again, then attackers
async function startExtraCombat() {
    G.extraCombat--; G.extraCombatOn = true;
    log(`${me().name} ${G.hotseat ? 'gets' : 'get'} an additional combat phase.`);
    emptyPools();
    fire('combat'); await settle();
    G.busy = false;
    if (G.over) return;
    if (!me().bf.some(canAttackWith) && !(typeof leaStatueReady === 'function' && leaStatueReady(me()))) { toast('None of your creatures can attack in the additional combat.'); G.phase = 'main2'; renderGame(); return; }
    G.phase = 'declareAttackers';
    G.mode = { type: 'attack', sel: new Set(me().bf.filter(o => canAttackWith(o) && (forcedAttack(o) || me().mustAttackTurn === G.turn)).map(o => o.uid)) };
    renderGame();
}
// End turn works from any point of your turn where nothing is waiting on a
// choice: it skips an attack you're setting up, or deals combat damage first.
// Creatures a person controls that must attack this combat if able (goaded, "attacks each combat if able"): combat can't be skipped while one can
// attack (rule 508.1d; player report 2026-12-10: goaded Tribbles stayed home when their controller pressed End turn)
function mustAttackers(P) { return !G || G.combatFired || !P ? [] : P.bf.filter(o => canAttackWith(o) && forcedAttack(o)); }
function forcedCombatNote(P) { const f = mustAttackers(P); if (!f.length) return false; toast(`${f.length === 1 ? f[0].card.name + ' has' : f.length + ' creatures have'} to attack this turn (goaded or "attacks each combat if able"), so combat comes first.`); return true; }
async function endMyTurn() {
    const seat0 = seatNow(); // the acting seat, fixed at the start: an await below must not change who is acting
    if (!G || G.active !== seat0 || G.over) return;
    if (!['main1', 'main2', 'declareAttackers', 'afterBlocks'].includes(G.phase)) return; // the turn hasn't reached its main phase yet
    if (G.mode && G.mode.type === 'attack' && mustAttackers(G.players[seat0]).length === 0 && !(G.mode.sel && [...G.mode.sel].some(u => { const o = onBf(u); return o && forcedAttack(o); }))) { G.mode = null; G.phase = G.extraCombatOn ? 'main2' : 'main1'; }
    else if (G.mode && G.mode.type === 'attack') { toast('Some of your creatures have to attack: press Attack.'); return; }
    if (G.phase === 'main1' && !G.busy && !G.mode && forcedCombatNote(G.players[seat0])) { await goToCombat(); return; }
    if (G.busy || G.mode) { toast(G.mode ? 'Finish what you\'re choosing first.' : 'Wait for the current action to finish.'); return; }
    if (G.phase === 'afterBlocks') { await dealDamage(); if (G.over || G.active !== seat0) return; if (G.phase === 'declareAttackers') return; /* an additional combat began */ }
    // An additional combat phase is waiting (Relentless Assault, Waves of Aggression, Seize the Day...): it comes before the turn can end,
    // even when it was made in the second main phase or the first combat was skipped
    if (G.extraCombat > 0 && !G.over && ['main1', 'main2'].includes(G.phase)) { G.busy = true; await startExtraCombat(); return; }
    endTurn(G.players[seat0]);
}
function concede() {
    if (!G || G.over) return;
    if (!G.confirmConcede) { G.confirmConcede = true; toast('Click Concede again to concede the game.'); setTimeout(() => { if (G) G.confirmConcede = false; }, 4000); return; }
    log(`${G.hotseat ? me().name : 'You'} ${G.hotseat ? 'concedes' : 'concede'}.`);
    endGame(1 - seatNow(), G.hotseat ? `${me().name} conceded.` : 'You conceded.');
}
// Blocking: tap one of your creatures, then the attacker it blocks.
function confirmBlocks() {
    if (!G.mode || G.mode.type !== 'block') return;
    const resolve = G.mode.resolve;
    G.mode = null;
    resolve();
}

function permClick(uid) {
    if (!G || G.over) return;
    const o = onBf(uid);
    if (!o) return;
    const m = G.mode;
    if (m && m.type === 'target') { pickTarget({ o }); return; }
    if (m && m.type === 'pay') {
        if (o.owner === seatNow() && o !== m.exclude && manaSources(me()).includes(o)) tapForMana(uid);
        else toast(o.owner === seatNow() && o === m.exclude ? `${o.card.name} taps as part of this cost.` : 'Tap your untapped lands or other mana sources to pay.');
        return;
    }
    if (m && m.type === 'attack') {
        if (o.owner === seatNow() && typeof leaStatueReady === 'function' && leaStatueReady(me(), o)) { leaStatueWake(o); return; } // Jade Statue: activate it, then pick it as an attacker
        if (o.owner !== seatNow() || !canAttackWith(o)) { if (o.owner === seatNow()) toast(`${o.card.name} can't attack now.`); return; }
        if (m.sel.has(uid)) m.sel.delete(uid); else m.sel.add(uid);
        renderGame();
        return;
    }
    if (m && m.type === 'block') {
        if (o.owner === seatNow() && isCreature(o)) {
            const existing = Object.entries(G.blocks).find(([, bs]) => bs.includes(uid));
            const twice = (has(o, 'blockany') || (has(o, 'extrablock') && Object.values(G.blocks).filter(bs => bs.includes(uid)).length === 1)) && m.picked !== uid;
            if (existing && !twice) { G.blocks[existing[0]] = existing[1].filter(u => u !== uid); if (!G.blocks[existing[0]].length) delete G.blocks[existing[0]]; m.picked = null; renderGame(); return; }
            if (o.tapped) { toast(`${o.card.name} is tapped.`); return; }
            m.picked = m.picked === uid ? null : uid;
            renderGame();
            return;
        }
        if (o.owner !== seatNow() && G.attackers.includes(uid) && m.picked) {
            const b = onBf(m.picked);
            if (!canBlock(b, o)) { toast(`${b.card.name} can't block ${o.card.name}${has(o, 'flying') ? ' (it has flying)' : ''}.`); return; }
            (G.blocks[uid] = G.blocks[uid] || []).push(m.picked);
            m.picked = null;
            renderGame();
            return;
        }
    }
    showGameCard(uid);
}

function showGameCard(uid) {
    const o = findObj(uid);
    if (!o) return;
    const P = me();
    const r = Rx(o);
    let actions = '';
    const peekNote = P.library[P.library.length - 1] === o && !P.hand.includes(o) ? `<p class="note">The top card of your library. Only you can see it.</p>` : '';
    if (P.hand.includes(o) || P.command.includes(o) || (P.gy.includes(o) && (r.flashback || gyCastOk(P, o) || castAsOk(P, o, 'beam') || (typeof gyCastOf === 'function' && gyCastOf(o)))) || castAsOk(P, o, 'goCoram') || (P.exile.includes(o) && (o.playUntil >= G.turn || o.advReady || (o.foretoldTurn && o.foretoldTurn < G.turn) || (o.warpedTurn && o.warpedTurn < G.turn))) || extraLandZones(P).includes(o) || pitTop(P) === o || (P.library[P.library.length - 1] === o && Rx(o).kind !== 'land' && (topCastOk(P, o) || (typeof svForgeOk === 'function' && svForgeOk(P, o))))) {
        if (r.kind === 'land') actions = `<button class="btn primary" ${canPlayLand(P, o) ? '' : 'disabled'} onclick="humanPlayLand(${uid})">Play land</button>`;
        else {
            const ok = canCastNow(P, o) && canPay(P, o);
            const extra = extraCost(P, o);
            const why = r.support === 'none' ? r.why : !canCastNow(P, o) ? (r.kind === 'instant' || r.flash ? 'Instants: your main phases, after blocks on your attack, or while blocking.' : r.suspend && !o.card.cost ? 'No mana cost: use Suspend instead.' : 'Cast this in your main phase.') : !canPay(P, o) ? 'Not enough mana.' : '';
            const costPip = typeof costHTML === 'function' && o.card.cost ? costHTML(o.card.cost) : esc(o.card.cost);
            actions = `<button class="btn primary" ${ok ? '' : 'disabled'} onclick="humanCast(${uid})">${P.gy.includes(o) ? (r.flashback ? 'Cast with flashback' : 'Cast from graveyard') : `Cast ${costPip}`}${extra ? ` + {${extra}} tax` : ''}</button>${why ? `<span class="note">${esc(why)}</span>` : ''}`;
        }
    } else if (P.bf.includes(o) && r.isEquipment && r.equip !== null) {
        actions = `<button class="btn primary" onclick="humanEquip(${uid})">Equip ${esc(r.equipText)}</button>`;
    }
    if (P.bf.includes(o) && manaSources(P).includes(o)) {
        const mm = manaOf(o), cols = landColorsOf(o);
        actions += mm.fixed ? `<button class="btn" onclick="tapForMana(${uid})">💧 Tap for ${pipsHTML(cols.length === mm.n ? cols : Array(mm.n).fill(cols[0]))}</button>`
            : cols.map(c => `<button class="btn" onclick="tapForMana(${uid}, '${c}')">💧 Tap for ${pipsHTML(Array(mm.n).fill(c))}</button>`).join('');
    }
    actions += abilityButtonsHTML(P, o);
    if ((P.hand.includes(o) || P.command.includes(o) || (P.gy.includes(o) && o.ffAdvUntil >= G.turn)) && o.front && o.front.back && ['modal_dfc', 'adventure', 'split'].includes(o.front.layout) && o.card === o.front && !rulesFor(o.front.back).aftermath && !(P.command.includes(o) && rulesFor(o.front.back).kind === 'land')) {
        const b = o.front.back, land = rulesFor(b).kind === 'land';
        actions += `<button class="btn" onclick="humanCastBack(${uid})" title="${esc(b.type)}: ${esc(b.text)}">${land ? `Play ${esc(b.name)} (land)` : `Cast ${esc(b.name)} ${esc(b.cost)}`}</button>`;
    }
    if (typeof tmFuseOk === 'function' && tmFuseOk(P, o) && G.active === P.i) actions += `<button class="btn" onclick="tmCastFuse(${uid})" title="Fuse: cast both halves of this card as one spell, paying both costs (rule 702.102)">Fuse: cast both halves</button>`;
    if (P.gy.includes(o) && o.front && o.front.back && o.front.layout === 'split' && rulesFor(o.front.back).aftermath && o.card === o.front) { const b = o.front.back; actions += `<button class="btn" onclick="humanCastBack(${uid})" title="Aftermath: cast it only from your graveyard, then it is exiled">Cast ${esc(b.name)} ${esc(b.cost)} (aftermath)</button>`; }
    if (P.hand.includes(o) && r.foretell && G.active === P.i && !G.stack.length && planPayment(P, parseCost('{2}'))) actions += `<button class="btn" onclick="humanForetell(${uid})" title="Foretell: pay {2} and exile it face down; cast it on a later turn for ${esc(costSymbols(r.foretell))} (rule 702.143)">Foretell {2}</button>`;
    if (P.hand.includes(o) && r.alt && altOk(P, o)) actions += `<button class="btn" onclick="humanCastAlt(${uid})" title="Alternative cost: cast it without paying its mana cost (rule 118.9)">Cast: ${esc(r.alt.text)}</button>`;
    if (P.hand.includes(o) && (r.evoke || (typeof edEvokeGrant === 'function' && edEvokeGrant(P, o)))) actions += `<button class="btn" onclick="humanCastEvoke(${uid})" title="Evoke: cast it for its evoke cost; it's sacrificed when it enters (rule 702.74)">Evoke ${esc(costSymbols(r.evoke || parseCost('{4}')))}</button>`;
    for (const [md, label, tip] of [['k4Flash', r.k4FlashSac && P.gy.includes(o) && 'Flashback\u2014Sacrifice three creatures', 'Cast it from your graveyard by sacrificing three creatures (it is exiled afterwards)'], ['k4Helbrute', r.k4Helbrute && P.gy.includes(o) && 'Cast: exile another creature card from your graveyard', 'Pay its mana cost and exile another creature card from your graveyard'], ['fdWurm', r.fdWurmGy && P.gy.includes(o) && 'Cast from graveyard: remove six counters', 'Pay its mana cost and remove six counters from among your creatures'], ['scScourge', r.scScourge && P.gy.includes(o) && 'Cast: {B}{B} and sacrifice two creatures', 'Pay {B}{B} and sacrifice two creatures rather than paying its mana cost'], ['ncBlitz', typeof ncBlitzLabel === 'function' && ncBlitzLabel(P, o), 'Blitz (Henzie): cast it for its mana cost as a blitz cost; it gains haste and "When this creature dies, draw a card", and is sacrificed at the next end step (rule 702.152)'], ['awaken', r.awaken && `Awaken ${r.awaken.n}\u2014${costSymbols(r.awaken.cost)}`, 'Awaken: cast it for its awaken cost; it also puts counters on a land you choose as you cast it, and that land becomes a 0/0 Elemental creature with haste (rule 702.113)'], ['mutate', r.mcMutate && `Mutate ${costSymbols(r.mcMutate)}`, 'Mutate: cast it for its mutate cost targeting a non-Human creature you own; it merges with that creature, on top or underneath (rule 702.140)'], ['impending', r.impending && `Impending ${r.impending.n}\u2014${costSymbols(r.impending.cost)}`, 'Impending: cast it for its impending cost; it enters with time counters, is not a creature until the last is removed, and loses one at the start of your end step'], ['mtmte', r.mtmte && `Cast converted ${costSymbols(r.mtmte)}`, 'More Than Meets the Eye: cast it converted for this cost (rule 702.162)'], ['warp', r.warp && `Warp ${costSymbols(r.warp)}`, 'Warp: cast it for its warp cost; it\'s exiled at the next end step and can be cast from exile on a later turn'], ['bestow', r.bestow && `Bestow ${costSymbols(r.bestow)}`, 'Bestow: cast it as an Aura on a creature; it becomes a creature again if that creature leaves (rule 702.103)'], ['blitz', r.blitz && `Blitz ${costSymbols(r.blitz.cost)}${r.blitz.life ? `, ${r.blitz.life} life` : ''}`, 'Blitz: haste, draw a card when it dies, sacrificed at the end step (rule 702.152)'], ['disturb', r.disturb && `Disturb ${costSymbols(r.disturb)}`, 'Disturb: cast it transformed from your graveyard; it is exiled if it would die (rule 702.146)'], ['sneak', ((r.sneak && P.hand.includes(o)) || (typeof bbSneakGrant === 'function' && bbSneakGrant(P, o))) && `Sneak ${costSymbols(r.sneak || parseCost('{3}{B}'))}`, 'Sneak: cast it after blockers are declared by also returning an unblocked attacker you control to your hand; a creature spell enters tapped and attacking'], ['goCoram', castAsOk(P, o, 'goCoram') && 'Cast from the graveyard (Coram)', 'Coram, the Undertaker: once each turn, cast a spell from among cards in graveyards that were put there from libraries this turn'], ['dsLife', castAsOk(P, o, 'dsLife') && `Pay ${o.card.cmc || 0} life`, 'Pay life equal to its mana value rather than its mana cost (once each turn)'], ['ffBanon', castAsOk(P, o, 'ffBanon') && 'Cast from graveyard (once each turn)', 'Cast this creature spell from among cards put into your graveyard this turn from anywhere other than the battlefield (once each turn)'], ['ffEdgar', castAsOk(P, o, 'ffEdgar') && 'Cast from graveyard (enters tapped)', 'Cast this artifact spell from your graveyard (once each turn); it enters tapped'], ['tdKotis', castAsOk(P, o, 'tdKotis') && 'Cast (exile three cards)', 'Cast this creature from your graveyard by exiling three other cards from your graveyard in addition to its other costs (once each turn)'], ['dsFree', castAsOk(P, o, 'dsFree') && 'Cast free (once each turn)', 'Cast it without paying its mana cost (once each turn)'], ['dsAug', castAsOk(P, o, 'dsAug') && 'Cast free (Aminatou\'s Augury)', 'Cast it without paying its mana cost: one spell of each nonland card type'], ['beam', castAsOk(P, o, 'beam') && `Beam me up ${costSymbols(beamCost(P, o))}`, 'Beam me up: cast it from your graveyard for its beam me up cost by returning a creature you control to its owner\'s hand; then it is exiled'], ['retrace', r.retrace && 'Retrace (discard a land)', 'Retrace: cast it from your graveyard by discarding a land card too (rule 702.81)'], ['morph', r.morph && 'Cast face down {3}', 'Morph: cast it face down as a 2/2 for {3}; later pay its morph cost to turn it face up (rule 702.37)'], ['dash', r.dash && `Dash ${costSymbols(r.dash)}`, 'Dash: haste, and it returns to your hand at the next end step (rule 702.109)'], ['energy', `Pay ${energyAltN(P)} energy`, 'Cast it by paying energy instead of its mana cost'], ['escape', r.escape ? `Escape ${costSymbols(r.escape.cost)}, exile ${r.escape.n}` : P.lockerCost && `Escape ${costSymbols(P.lockerCost)}, exile ${P.lockerN || 4}`, 'Escape: cast it from your graveyard (The Grim Captain\'s Locker)']]) {
        if (!label || !castAsOk(P, o, md)) continue;
        o.castAs = md; const ok = canCastNow(P, o) && canPay(P, o); o.castAs = null;
        actions += `<button class="btn" ${ok ? '' : 'disabled'} onclick="humanCastAs(${uid}, '${md}')" title="${esc(tip)}">${esc(label)}</button>`;
    }
    if (P.hand.includes(o) && r.plot && canPlot(P, o)) actions += `<button class="btn" ${canPayPlot(P, o) ? '' : 'disabled'} onclick="humanPlot(${uid})" title="Plot: exile it now; on a later turn you may cast it free at sorcery speed (rule 702.170)">Plot ${costSymbols(r.plot)}</button>`;
    if (P.hand.includes(o) && r.suspend && canSuspend(P, o)) actions += `<button class="btn" ${canPaySuspend(P, o) ? '' : 'disabled'} onclick="humanSuspend(${uid})" title="Suspend: exile it with ${r.suspend.n} time counters; at each of your upkeeps remove one, and when the last is gone cast it free (a creature has haste) (rule 702.62)">Suspend ${r.suspend.n}—${costSymbols(r.suspend.cost)}</button>`;
    if (P.hand.includes(o) && r.ninjutsu && canNinjutsu(P, o)) actions += `<button class="btn gold" onclick="humanNinjutsu(${uid})" title="Ninjutsu: return an unblocked attacker to your hand; this enters tapped and attacking (rule 702.49)">Ninjutsu ${costSymbols(r.ninjutsu)}</button>`;
    if (P.hand.includes(o) && r.overload) actions += `<button class="btn" onclick="humanCastOverload(${uid})" title="Overload: every &quot;target&quot; becomes &quot;each&quot; (rule 702.96)">Cast with overload ${esc(r.overload.text)}</button>`;
    if (o.front && o.front.back && o.front.layout === 'transform') actions += `<span class="note">Other face: <strong>${esc(o.card === o.front ? o.front.back.name : o.front.name)}</strong></span>`;
    const statPills = [];
    if (isCreature(o) && onBf(uid)) {
        statPills.push(`<span class="cs-pill pt">⚔️ ${pow(o)}/${tou(o)}</span>`);
        if (o.dmg) statPills.push(`<span class="cs-pill dmg">💥 ${o.dmg} dmg</span>`);
        if (o.counters) statPills.push(`<span class="cs-pill ctr">${o.counters > 0 ? `+1/+1 ×${o.counters}` : `-1/-1 ×${-o.counters}`}</span>`);
        if (o.tp || o.tq) statPills.push(`<span class="cs-pill temp">⏱ ${o.tp >= 0 ? '+' : ''}${o.tp}/${o.tq >= 0 ? '+' : ''}${o.tq}</span>`);
        if (o.tkw.length) statPills.push(`<span class="cs-pill temp">⏱ ${esc(o.tkw.join(', '))}</span>`);
        if (o.sick && !has(o, 'haste') && o.owner === G.active) statPills.push('<span class="cs-pill sick">💤 Summoning sick</span>');
    }
    const zoneTag = P.hand.includes(o) ? '✋ In your hand'
        : P.command.includes(o) ? '👑 Command zone'
        : P.gy.includes(o) ? '🪦 Graveyard'
        : P.exile.includes(o) ? '🌀 Exile'
        : onBf(uid) ? (o.owner === P.i ? '⚔️ Your battlefield' : `⚔️ ${esc(who(G.players[o.owner]))}'s battlefield`)
        : '';
    const stats = statPills.length ? `<div class="cs-stats">${statPills.join('')}</div>` : '';
    const tracker = onBf(uid) ? counterTrackerHTML(o) : '';
    if (o.fdCard && onBf(uid) && o.owner === me().i) actions = `<span class="note">Face-down: it's really <strong>${esc(o.fdCard.fullName || o.fdCard.name)}</strong>.</span> <button class="btn primary" ${canTurnUp(me(), o) ? '' : 'disabled'} onclick="humanTurnUp(${uid})" title="Pay its morph cost to turn it face up (any time you have priority; rule 702.37)">Turn face up ${costSymbols(fdTurnCost(o) || Rx({ card: o.fdCard }).morph)}</button>` + actions;
    const cost = o.card.cost && typeof costHTML === 'function' ? `<span class="cs-cost">${costHTML(o.card.cost)}</span>` : '';
    const sup = o.token ? '<span class="cs-pill">Token</span>' : (r.support !== 'full' ? `<div class="cs-sup">${supportBadge(o.card)} <span class="note">${esc(r.why || '')}</span></div>` : '');
    $('sheetHost').innerHTML = `
        <div class="sheet-bg" onclick="if (event.target === this) closeSheet()">
            <div class="sheet card-sheet" role="dialog" aria-label="${esc(o.card.name)}">
                <span class="sheet-handle phone-only" aria-hidden="true"></span>
                <button type="button" class="sheet-x" onclick="closeSheet()" aria-label="Close">✕</button>
                <div class="cs-art">${typeof cfOtherFace === 'function' && cfOtherFace(o) ? cfSheetArt(o.card.img, cfOtherFace(o).img, o.card.name) : (o.card.img || (typeof aetherTokenImg === 'function' && aetherTokenImg(o.card))) ? `<img src="${o.card.img || aetherTokenImg(o.card)}" alt="${esc(o.card.name)}" onclick="this.classList.toggle('zoomed')" title="Tap to zoom card art">` : `<div class="noimg">${esc(o.card.name)}</div>`}</div>
                <div class="cs-body">
                    <div class="cs-head"><h3>${esc(o.card.fullName || o.card.name)}</h3>${cost}</div>
                    ${zoneTag ? `<div class="cs-meta">${zoneTag}${o.tapped ? ' · ↪ Tapped' : ''}</div>` : ''}
                    ${stats}
                    ${cardTextHTML(o.card)}
                    ${sup}
                    ${tracker}
                    <div id="kwHelp"></div>
                </div>
                <div class="actions cs-actions">${peekNote}${actions}<button class="btn" onclick="closeSheet()">Close</button></div>
            </div>
        </div>`;
    fillKeywordHelp(o.card);
}

// ---- Game over ----
function endGame(winner, reason) {
    if (G.over) return;
    G.over = true;
    G.winner = winner === undefined ? null : winner;
    G.reason = String(reason || '');
    G.busy = true;
    actReset();
    G.mode = null;
    const won = winner === 0;
    let reward = 0;
    if (G.hotseat && !AUTOPLAY) { endFriendGame(winner, reason); return; }
    const talk = !AUTOPLAY ? banterEnd(winner) : null; // style points, salt and cool report (07d-banter.js)
    if (!AUTOPLAY) {
        if (talk && talk.bonus) profile.coins += talk.bonus;
        if (G.campaign || G.draftRound !== undefined) { if (won) profile.wins++; else if (winner !== null) profile.losses++; } // a draw is neither
        else {
            if (won) { reward = G.format === 'commander' ? REWARDS.winCommander : REWARDS.win; profile.wins++; }
            else { reward = REWARDS.loss; if (winner !== null) profile.losses++; }
            profile.coins += reward;
        }
        saveProfile();
    }
    const campLine = !AUTOPLAY && G.campaign && winner !== null ? campaignResult(won) : !AUTOPLAY && G.draftRound !== undefined ? draftResult(won) : '';
    log(`Game over: ${reason}`);
    window.lastResult = { winner, reason, turns: G.turn };
    renderGame();
    if (AUTOPLAY) return;
    const meP = G.players[0];
    const myCrs = meP ? meP.bf.filter(isCreature).length : 0;
    const myGy = meP ? meP.gy.length : 0;
    const myLife = meP ? meP.life : 0;
    const endStats = `<div class="end-stats">
        <div class="es-card"><strong>${G.turn}</strong><span>Turns</span></div>
        <div class="es-card"><strong>${myLife}</strong><span>Your life</span></div>
        <div class="es-card"><strong>${myCrs}</strong><span>Creatures</span></div>
        <div class="es-card"><strong>${myGy}</strong><span>Graveyard</span></div>
        ${G.campaign || G.draftRound !== undefined ? '' : `<div class="es-card gold"><strong>+${reward}</strong><span>🪙 Coins</span></div>`}
    </div>`;
    showModal(`<div class="end-summary ${winner === null ? 'draw' : won ? 'win' : 'loss'}"><h2>${winner === null ? '🤝 Draw' : won ? '🏆 Victory!' : '💀 Defeat'}</h2>${typeof ascResultFlair === 'function' && winner !== null ? ascResultFlair(won) : ''}
        <p class="end-reason">${esc(reason)}</p>${endStats}${talk ? talk.html : ''}${campLine ? `<p class="ok">${esc(campLine)}</p>` : ''}
        <div class="row" style="justify-content:center; margin-top:14px; gap:8px; flex-wrap:wrap;">
            ${G.draftRound !== undefined ? '<button class="btn primary" onclick="closeModal(); leaveGame(); showView(\'draft\');">🃏 Back to the draft</button>' : G.campaign ? '<button class="btn primary" onclick="closeModal(); leaveGame(); showView(\'campaign\');">🗺️ Back to the map</button>' : '<button class="btn primary" onclick="closeModal(); leaveGame(); startMatch(true);">🔁 Rematch</button>'}
            ${typeof copyMatchRecap === 'function' ? '<button type="button" class="btn" onclick="copyMatchRecap(window.lastResult)">📋 Copy Recap for Discord</button>' : ''}
            <button type="button" class="btn" onclick="downloadMatchCard(window.lastResult)">🖼️ Save Match Card</button>
            ${modeAllows('decks') ? '<button class="btn" onclick="closeModal(); leaveGame(); showView(\'decks\');">🗂️ Decks</button>' : ''}
            ${modeAllows('packs') ? '<button class="btn gold" onclick="closeModal(); leaveGame(); showView(\'packs\');">🎴 Open packs</button>' : ''}
            <button class="btn" onclick="closeModal(); leaveGame();">🏠 Lobby</button>
        </div></div>`);
}
// A pass-and-play game: each account gets its own win or loss and coins
function endFriendGame(winner, reason) {
    const lines = G.players.map(P => {
        const name = G.hotseat.accounts[P.i];
        const prof = name === accounts.current ? profile : store.get(`profile:${name}`, null);
        if (!prof) return '';
        upgradeProfile(prof);
        const won = winner === P.i, coins = winner === null ? REWARDS.loss : won ? (G.format === 'commander' ? REWARDS.winCommander : REWARDS.win) : REWARDS.loss;
        if (won) prof.wins++; else prof.losses++;
        prof.coins += coins;
        if (prof === profile) saveProfile(); else store.set(`profile:${name}`, prof);
        return `${name}: ${won ? 'win' : winner === null ? 'draw' : 'loss'} · 🪙 +${coins}`;
    });
    log(`Game over: ${reason}`);
    window.lastResult = { winner, reason, turns: G.turn };
    renderGame();
    showModal(`<h2>${winner === null ? '🤝 Draw' : `🏆 ${esc(G.players[winner].name)} wins!`}</h2><p>${esc(reason)}</p><p class="note">${G.turn} turns<br>${lines.filter(Boolean).map(esc).join('<br>')}</p>
        <div class="row" style="justify-content:center; margin-top:14px;"><button class="btn primary" onclick="closeModal(); leaveGame(); showView('play');">⚔️ Back to Play</button><button class="btn" onclick="closeModal(); leaveGame();">Back</button></div>`);
}
function downloadMatchCard(res) {
    try {
        const cv = document.createElement('canvas');
        cv.width = 1200; cv.height = 630;
        const ctx = cv.getContext('2d');
        const won = res && res.winner === 0;
        const draw = !res || res.winner === null || res.winner === undefined;
        // Background gradient
        const bg = ctx.createLinearGradient(0, 0, 1200, 630);
        bg.addColorStop(0, draw ? '#1b2033' : won ? '#122238' : '#26141d');
        bg.addColorStop(0.55, '#0e1320');
        bg.addColorStop(1, '#090b12');
        ctx.fillStyle = bg; ctx.fillRect(0, 0, 1200, 630);
        // Gold frame
        ctx.strokeStyle = won ? '#e6be6c' : draw ? '#93c5fd' : '#f87171';
        ctx.lineWidth = 4; ctx.strokeRect(24, 24, 1152, 582);
        // Header badge
        ctx.fillStyle = 'rgba(230,190,108,0.16)';
        ctx.font = 'bold 20px system-ui, sans-serif';
        ctx.fillRect(56, 56, ctx.measureText('SPELLSLINGER DUELS · MATCH CARD').width + 32, 40);
        ctx.fillStyle = '#f6d88b';
        ctx.fillText('SPELLSLINGER DUELS · MATCH CARD', 72, 83);
        // Outcome title
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 74px Georgia, serif';
        ctx.fillText(draw ? 'DRAW' : won ? 'VICTORY' : 'DEFEAT', 56, 190);
        // Reason
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '26px system-ui, sans-serif';
        const reason = String((res && res.reason) || (G && G.reason) || 'Match complete').slice(0, 82);
        ctx.fillText(reason, 56, 240);
        // Deck & format line
        const me = G && G.players && G.players[0];
        const deckName = (me && (me.deckName || (me.commander && me.commander.name) || me.name)) || 'Commander Deck';
        const fmt = (G && G.format ? String(G.format).toUpperCase() : 'COMMANDER');
        ctx.fillStyle = '#e6be6c';
        ctx.font = 'bold 28px system-ui, sans-serif';
        ctx.fillText(`${fmt}  ·  ${String(deckName).slice(0, 48)}`, 56, 298);
        // Stat boxes
        const stats = [
            ['TURNS', String((res && res.turns) || (G && G.turn) || 0)],
            ['YOUR LIFE', String(me ? me.life : 0)],
            ['PLAYERS', String((G && G.players && G.players.length) || 2)],
            ['CREATURES', String(me ? me.bf.filter(isCreature).length : 0)],
        ];
        stats.forEach(([lbl, val], idx) => {
            const x = 56 + idx * 276, y = 348;
            ctx.fillStyle = 'rgba(255,255,255,0.06)';
            ctx.fillRect(x, y, 254, 140);
            ctx.strokeStyle = 'rgba(230,190,108,0.32)';
            ctx.lineWidth = 2; ctx.strokeRect(x, y, 254, 140);
            ctx.fillStyle = '#94a3b8';
            ctx.font = 'bold 18px system-ui, sans-serif';
            ctx.fillText(lbl, x + 22, y + 40);
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 54px system-ui, sans-serif';
            ctx.fillText(val, x + 22, y + 108);
        });
        // Footer watermark
        ctx.fillStyle = '#94a3b8';
        ctx.font = 'bold 22px system-ui, sans-serif';
        ctx.fillText('Play free in your browser → spellslingerduels.app', 56, 562);
        const a = document.createElement('a');
        a.download = `spellslinger-match-turn-${(res && res.turns) || 0}.png`;
        a.href = cv.toDataURL('image/png');
        a.click();
        if (typeof toast === 'function') toast('🖼️ Match Card PNG saved!');
    } catch (e) {
        if (typeof toast === 'function') toast('Could not generate match card.');
    }
}
function leaveGame() {
    $('game').classList.add('hidden');
    document.body.style.overflow = '';
    closeSheet();
    renderCoins();
}
// Emergency failsafe: force-closes a stuck/crashed match (or playtester) and returns cleanly to the app,
// even if G is corrupted, renderGame() threw, or a modal/online room is wedged.
let _lastMatchErr = '';
function hideCrashBar() {
    const bar = document.getElementById('gameCrashBar');
    if (bar) { bar.classList.add('hidden'); bar.innerHTML = ''; }
}
function copyMatchErr() {
    if (!_lastMatchErr) return;
    try {
        navigator.clipboard.writeText(_lastMatchErr).then(() => {
            if (typeof toast === 'function') toast('Error details copied — paste into Discord #bug-reports.');
        }).catch(() => {});
    } catch (e) { /* clipboard unavailable */ }
}
function showMatchCrashBar(err) {
    if (window.__TEST || (typeof AUTOPLAY !== 'undefined' && AUTOPLAY)) return;
    const gameEl = document.getElementById('game');
    const ptEl = document.getElementById('playtest');
    const inGame = (gameEl && !gameEl.classList.contains('hidden')) || (ptEl && !ptEl.classList.contains('hidden'));
    if (!inGame) return;
    const msg = (err && (err.message || String(err))) || 'Unexpected error';
    const stack = (err && err.stack) ? `\n${String(err.stack).split('\n').slice(0, 6).join('\n')}` : '';
    const turnInfo = (typeof G !== 'undefined' && G) ? `Turn ${G.turn || '?'} · ${G.step || G.phase || '?'}` : 'No active G';
    _lastMatchErr = `Spellslinger Duels match error (${turnInfo}): ${msg}${stack}`;
    const bar = document.getElementById('gameCrashBar');
    if (!bar) return;
    const safeMsg = typeof esc === 'function' ? esc(msg.slice(0, 120)) : msg.slice(0, 120).replace(/[<>&"]/g, '');
    bar.innerHTML = `<span class="crash-msg">⚠️ Match hit an error: <code>${safeMsg}</code></span>
        <span class="crash-acts">
            <button type="button" class="btn small danger" onclick="forceExitGame('Exited after match error.')">🚪 Exit to menu</button>
            <button type="button" class="btn small" onclick="copyMatchErr()">📋 Copy error</button>
            <button type="button" class="btn small" onclick="hideCrashBar()" aria-label="Dismiss">✕</button>
        </span>`;
    bar.classList.remove('hidden');
}
function forceExitGame(reason) {
    try { if (typeof G !== 'undefined' && G) { G.over = true; G.mode = null; } } catch (e) {}
    try {
        if (typeof actTimer !== 'undefined' && actTimer) { clearTimeout(actTimer); actTimer = null; }
        if (typeof actQ !== 'undefined' && Array.isArray(actQ)) actQ.length = 0;
        if (typeof actCur !== 'undefined') actCur = null;
        if (typeof actWaiters !== 'undefined' && Array.isArray(actWaiters)) { actWaiters.splice(0).forEach(fn => { try { fn(); } catch (e) {} }); }
    } catch (e) {}
    try { if (typeof LIVE !== 'undefined' && (LIVE.on || LIVE.ws || LIVE.code) && typeof liveLeave === 'function') liveLeave(); } catch (e) {}
    try { if (typeof liveCleanUrl === 'function') liveCleanUrl(); } catch (e) {}
    try { if (typeof GAME_RNG !== 'undefined') GAME_RNG = null; } catch (e) {}
    try { const g = document.getElementById('game'); if (g) g.classList.add('hidden'); } catch (e) {}
    try { const pt = document.getElementById('playtest'); if (pt) pt.classList.add('hidden'); } catch (e) {}
    try { const hs = document.getElementById('hsCover'); if (hs) hs.classList.add('hidden'); } catch (e) {}
    try { const pk = document.getElementById('cardPeek'); if (pk) pk.classList.add('hidden'); } catch (e) {}
    try { const ab = document.getElementById('actBanner'); if (ab) { ab.classList.remove('show'); ab.innerHTML = ''; } } catch (e) {}
    try { const gear = document.getElementById('arenaGear'); if (gear) gear.removeAttribute('open'); } catch (e) {}
    try { const mh = document.getElementById('modalHost'); if (mh) mh.innerHTML = ''; } catch (e) {}
    try { const sh = document.getElementById('sheetHost'); if (sh) sh.innerHTML = ''; } catch (e) {}
    try { hideCrashBar(); } catch (e) {}
    try { document.body.style.overflow = ''; document.documentElement.classList.remove('sp-loading'); } catch (e) {}
    try { if (typeof renderCoins === 'function') renderCoins(); } catch (e) {}
    try { if (typeof toast === 'function') toast(reason || 'Exited match and returned to menu.'); } catch (e) {}
}
window.addEventListener('error', e => { showMatchCrashBar(e.error || e.message); });
window.addEventListener('unhandledrejection', e => { showMatchCrashBar(e.reason); });
document.addEventListener('keydown', e => {
    if (e.ctrlKey && e.shiftKey && e.key === 'Escape') {
        const g = document.getElementById('game'), pt = document.getElementById('playtest');
        if ((g && !g.classList.contains('hidden')) || (pt && !pt.classList.contains('hidden'))) {
            e.preventDefault();
            forceExitGame('Emergency exit triggered (Ctrl+Shift+Esc).');
        }
    }
});

