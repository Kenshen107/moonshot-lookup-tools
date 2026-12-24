// Spellslinger Duels - Baldur's Gate Commander decks (CLB), 2026-12-25. CMD ids start with cb_. Rules pack: rules/clb1.js. Test: tests/suites/clb1.js.
// Uses helpers from 15zz-ncc1.js (ncPre), 15zz-ltc1.js (ltPre, ltLive), 15zz-otc1.js (otcHuman, otcTokCard, otcMakeTok), 15zz-mkc1.js (mkUntilNext), 15zz-pip1.js (pipRoll), 15zt-drc1.js (mustBlockTurn).
const cbFoeCreatures = P => allPerms().filter(x => isCreature(x) && x.owner !== P.i && !has(x, 'shroud') && !has(x, 'hexproof'));
const cbAnyCreatures = P => allPerms().filter(x => isCreature(x) && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i));
const cbMy = P => P.bf.filter(isCreature);
const cbBest = (a, b) => creatureValue(b) - creatureValue(a);
const cbUntil = P => mkUntilNext(P);
const cbOn = (o, k) => !!(o && o[k] && G && G.turn < o[k]);
// a person picks up to n creatures one at a time; the computer takes its best
function cbPreMany(id, pool, n, prompt, rank) {
    PRE_CMD[id] = async (P, src) => { const got = []; for (let i = 0; i < n; i++) { const l = pool(P, src).filter(x => !got.includes(x)); if (!l.length) break; const c = await pickCard(P, l, `${prompt(src)} (${i + 1} of up to ${n})`, { optional: true }); if (!c) break; got.push(c); } return got; };
    AI_PRE[id] = (P, src) => pool(P, src).slice().sort(rank || cbBest).slice(0, n);
}
// a person picks a player; the computer takes the one that hurts or helps it most
function cbPrePlayer(id, pool, prompt, aiRank) {
    PRE_CMD[id] = async (P, src) => { const l = pool(P, src); if (l.length < 2) return l[0] || null; return await pickPlayer(P, l, `${prompt(src)}:`); };
    AI_PRE[id] = (P, src) => pool(P, src).slice().sort(aiRank || ((a, b) => b.life - a.life))[0] || null;
}
// take control of a creature until end of turn (it goes home at the cleanup, like Threaten)
function cbControl(x, to, o = {}) {
    if (!x || !onBf(x.uid) || x.owner === to.i) return false;
    pull(G.players[x.owner].bf, x); x.realOwner = x.realOwner ?? x.owner; x.owner = to.i; x.stolenTurn = G.turn;
    if (o.untap) x.tapped = false; if (o.haste && !x.tkw.includes('haste')) x.tkw.push('haste');
    to.bf.push(x); log(`${to.name} ${you(to) ? 'gain' : 'gains'} control of ${x.card.name} until end of turn.`); return true;
}
const cbDefenderOf = x => { try { return atkDef(x); } catch (e) { return null; } };
// ====================== Draconic Dissent ======================
const cbDragonDefs = (o, list) => { const out = []; (list || []).filter(x => x.owner === o.owner && hasType(x, 'Dragon')).forEach(x => { const d = cbDefenderOf(x); if (d && d.i !== o.owner && !out.includes(d.i)) out.push(d.i); }); return out; };
for (let k = 0; k < 3; k++) {
    TRIG_FN['cb_dragonsAttack' + k] = (o, ctx) => ctx.list && cbDragonDefs(o, ctx.list).length > k;
    ncPre('cb_firkraagGoad' + k, (P, src) => { const d = cbDragonDefs(src, G.attackers.map(onBf).filter(Boolean))[k]; return cbFoeCreatures(P).filter(x => x.owner === d); }, s => `${s.card.name}: goad target creature that player controls`);
    CMD['cb_firkraagGoad' + k] = function (P, e, t, src) { const x = ltLive(ltPre('cb_firkraagGoad' + k)); if (x && onBf(x.uid)) goad(x, P.i, cbUntil(P)); };
}
Object.assign(TRIG_FN, {
    cb_forcedHit: (o, ctx) => !!(ctx.src && ctx.hit && ctx.hit.some(p => p.i !== o.owner) && forcedAttack(ctx.src) && ctx.step !== 'cbDone'),
    cb_myTurn: o => G.active === o.owner,
    cb_iAmDamaged: (o, ctx) => ctx.P && ctx.P.i === o.owner && !!ctx.src && !!ctx.src.card && ctx.src.uid !== undefined && onBf(ctx.src.uid),
    cb_goadedDies: (o, ctx) => !!(ctx.o && isCreature(ctx.o) && ((G.attackers || []).includes(ctx.o) || Object.values(G.blocks || {}).flat().includes(ctx.o.uid)) && isGoaded(ctx.o)),
    cb_oppAttacksOpp: (o, ctx) => (ctx.list || []).some(x => x.owner !== o.owner && cbDefenderOf(x) && cbDefenderOf(x).i !== o.owner && cbDefenderOf(x).i !== x.owner),
    cb_selfMonstrous: (o, ctx) => ctx.o === o,
    cb_attackInitiative: (o, ctx) => G.initiative !== undefined && G.initiative !== null && G.initiative !== o.owner && (ctx.list || []).some(x => x.owner === o.owner && cbDefenderOf(x) && cbDefenderOf(x).i === G.initiative),
    cb_iCompleted: (o, ctx) => ctx.P && ctx.P.i === o.owner,
    cb_level2: (o, ctx) => ctx.o === o && ctx.lvl === 2,
    cb_selfAttacks: (o, ctx) => (ctx.list || []).includes(o),
});
CMD.cb_firkraagGrow = function (P, e, t, src) { if (onBf(src.uid)) putCounters(src, 1, P); drawCards(P, 1); };
// ---- Will Kenrith and Rowan Kenrith ----
cbPreMany('cb_willPlus', P => cbAnyCreatures(P), 2, s => `${s.card.name}: up to two target creatures become 0/3 and lose all abilities`, (a, b) => 0);
AI_PRE.cb_willPlus = P => cbFoeCreatures(P).sort(cbBest).slice(0, 2);
CMD.cb_willPlus = function (P, e, t, src) { const l = (ltPre('cb_willPlus') || []).map(ltLive).filter(Boolean); l.forEach(x => { x.cbWill = cbUntil(P); log(`${x.card.name} is a 0/3 with no abilities until ${P.name}'s next turn.`); }); };
{
    const bp = basePT;
    basePT = function (o, which) { if (o && G && cbOn(o, 'cbWill')) return which === 'p' ? 0 : 3; return bp.apply(this, arguments); };
    const la = lostAbilities;
    lostAbilities = function (o) { return !!(o && G && cbOn(o, 'cbWill')) || la.apply(this, arguments); };
}
cbPrePlayer('cb_willMinus', P => G.players.filter(x => !x.out), s => `${s.card.name}: target player draws two cards`, (a, b) => 0);
AI_PRE.cb_willMinus = P => P;
CMD.cb_willMinus = function (P, e, t, src) { const X = ltLive(ltPre('cb_willMinus')); if (!X || X.out) return; drawCards(X, 2); X.cbCut = cbUntil(P); log(`${X.name}'s instant, sorcery and planeswalker spells cost {2} less until ${P.name}'s next turn.`); };
cbPrePlayer('cb_willEmblem', P => G.players.filter(x => !x.out), s => `${s.card.name}: target player gets the emblem`, (a, b) => 0);
AI_PRE.cb_willEmblem = P => P;
CMD.cb_willEmblem = function (P, e, t, src) { const X = ltLive(ltPre('cb_willEmblem')); if (!X) return; X.emblems = X.emblems || []; X.emblems.push('cbWill'); log(`${X.name} gets an emblem: whenever they cast an instant or sorcery spell, copy it.`); };
cbPrePlayer('cb_rowanPlus', P => foes(P), s => `${s.card.name}: during target player's next turn, each creature that player controls attacks if able`, (a, b) => b.bf.filter(isCreature).length - a.bf.filter(isCreature).length);
CMD.cb_rowanPlus = function (P, e, t, src) { const X = ltLive(ltPre('cb_rowanPlus')); if (!X) return; X.cbMustAtk = cbUntil(X); log(`Each creature ${X.name} controls attacks during their next turn if able.`); };
cbPrePlayer('cb_rowanMinus', P => foes(P), s => `${s.card.name}: 3 damage to each tapped creature target player controls`, (a, b) => b.bf.filter(x => isCreature(x) && x.tapped).length - a.bf.filter(x => isCreature(x) && x.tapped).length);
CMD.cb_rowanMinus = function (P, e, t, src) { const X = ltLive(ltPre('cb_rowanMinus')); if (!X) return; X.bf.filter(x => isCreature(x) && x.tapped).slice().forEach(x => { damage(x, 3, src); log(`${src.card.name} deals 3 damage to ${x.card.name}.`); }); };
cbPrePlayer('cb_rowanEmblem', P => G.players.filter(x => !x.out), s => `${s.card.name}: target player gets the emblem`, (a, b) => 0);
AI_PRE.cb_rowanEmblem = P => P;
CMD.cb_rowanEmblem = function (P, e, t, src) { const X = ltLive(ltPre('cb_rowanEmblem')); if (!X) return; X.emblems = X.emblems || []; X.emblems.push('cbRowan'); log(`${X.name} gets an emblem: whenever they activate an ability that isn't a mana ability, copy it.`); };
// the two emblems and the spell cost cut
async function cbCopyAbility(P, item) {
    const te = (item.effects || []).find(needsTarget); let target = item.target;
    if (te) { const valid = validTargets(P, te, item.o); if (P.isAI || AUTOPLAY) { const pick = aiPickTarget(P, te, item.o, valid); if (pick) target = pick; } else if (valid.length > 1 && await askYes(P, `Copy of ${item.name}: choose a new target?`, { card: item.o.card, yes: 'New target', no: 'Same target' })) { const saved = G.mode; const pick = await chooseTarget(P, te, item.o, true); G.mode = saved; if (pick) target = pick; } }
    G.stack.push({ ...item, id: stackSeq++, name: `Copy of ${item.name}`, copy: true, target }); log(`${P.name} ${you(P) ? 'copy' : 'copies'} ${item.name}.`);
}
{
    const fr = fire;
    fire = function (ev, ctx) {
        const r = fr.apply(this, arguments);
        try {
            if (G && ev === 'cast' && ctx && ctx.P && (ctx.P.emblems || []).includes('cbWill') && ctx.o && /\b(Instant|Sorcery)\b/.test(ctx.o.card.type)) { const it = [...G.stack].reverse().find(i => i.o === ctx.o && i.kind !== 'trigger'); if (it) (G.cbQ = G.cbQ || []).push({ P: ctx.P, item: it, spell: true }); }
            if (G && ev === 'activated' && ctx && ctx.P && (ctx.P.emblems || []).includes('cbRowan') && ctx.o) { const it = [...G.stack].reverse().find(i => i.o === ctx.o && i.kind !== 'spell' && !i.copy); if (it && it.kind !== 'trigger') (G.cbQ = G.cbQ || []).push({ P: ctx.P, item: it }); }
        } catch (er) { }
        return r;
    };
    const rs = runStack;
    runStack = function () {
        if (!(G && G.cbQ && G.cbQ.length)) return rs.apply(this, arguments);
        const self = this, args = arguments;
        return (async () => { for (let n = 0; G && G.cbQ && G.cbQ.length && n < 20; n++) { const q = G.cbQ.shift(); if (G.stack.includes(q.item)) { if (q.spell) await copySpellItem(q.P, q.item, { retarget: true }); else await cbCopyAbility(q.P, q.item); } } return rs.apply(self, args); })();
    };
    const co = costOf;
    costOf = function (P, o) {
        const c = co.apply(this, arguments);
        if (!G || !o || !o.card || typeof c.generic !== 'number') return c;
        if (cbOn(P, 'cbCut') && /\b(Instant|Sorcery|Planeswalker)\b/.test(o.card.type)) c.generic = Math.max(0, c.generic - 2);
        if (o._tgt && o._tgt.o && Rx(o._tgt.o).cbTargetTax && o._tgt.o.owner !== P.i) c.generic += 3;
        return c;
    };
}
// ---- Pursued Whale ----
CMD.cb_whale = function (P, e, t, src) { foes(P).forEach(X => { const tok = otcMakeTok(X, otcTokCard('Pirate', 'Creature \u2014 Pirate', 1, 1, ['R'], '~ can\'t block.\nCreatures you control attack each combat if able.')); }); };
// ---- Sly Instigator ----
ncPre('cb_instigator', P => cbFoeCreatures(P), s => `${s.card.name}: target creature an opponent controls can't be blocked and is goaded`);
CMD.cb_instigator = function (P, e, t, src) { const x = ltLive(ltPre('cb_instigator')); if (!x) return; x.cbUnblock = cbUntil(P); goad(x, P.i, cbUntil(P)); log(`${x.card.name} can't be blocked until ${P.name}'s next turn.`); };
// ---- Chaos Dragon ----
CMD.cb_chaos = function (P, e, t, src) {
    const live = G.players.filter(x => !x.out); const r = live.map(X => ({ X, v: pipRoll(X, 1, 20).total })); const hi = Math.max(...r.map(a => a.v));
    const bar = r.filter(a => a.v === hi && a.X.i !== P.i).map(a => a.X.i);
    if (bar.length) { src.cbBar = { turn: G.turn, set: bar }; log(`${src.card.name} can't attack ${bar.map(i => G.players[i].name).join(', ')} this combat.`); }
};
{ const bar = cmdBarredFrom; cmdBarredFrom = function (o, i) { return bar.apply(this, arguments) || !!(G && o && o.cbBar && o.cbBar.turn === G.turn && o.cbBar.set.includes(i)); }; }
// ---- Domineering Will ----
{
    const dpool = (P, src) => allPerms().filter(x => isCreature(x) && !(G.attackers || []).includes(x.uid) && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i));
    PRE_CMD.cb_domineering = async (P, src) => { const X = G.players.filter(x => !x.out).length > 1 ? await pickPlayer(P, G.players.filter(x => !x.out), `${src.card.name}: target player gains control of up to three creatures:`) : P; const got = []; for (let i = 0; i < 3; i++) { const l = dpool(P, src).filter(x => !got.includes(x)); if (!l.length) break; const c = await pickCard(P, l, `${src.card.name}: up to three target nonattacking creatures (${i + 1} of 3)`, { optional: true }); if (!c) break; got.push(c); } return { X, got }; };
    AI_PRE.cb_domineering = (P, src) => ({ X: P, got: dpool(P, src).filter(x => x.owner !== P.i).sort(cbBest).slice(0, 3) });
    CMD.cb_domineering = function (P, e, t, src) { const pre = ltPre('cb_domineering'); if (!pre) return; const X = pre.X; (pre.got || []).map(ltLive).filter(Boolean).forEach(x => { if (cbControl(x, X, { untap: true })) { x.mustBlockTurn = G.turn; } else if (x.owner === X.i) { x.tapped = false; x.mustBlockTurn = G.turn; } }); };
}
// ---- Reins of Power ----
cbPrePlayer('cb_reins', P => foes(P), s => `${s.card.name}: target opponent`, (a, b) => b.bf.filter(isCreature).length - a.bf.filter(isCreature).length);
CMD.cb_reins = function (P, e, t, src) {
    const X = ltLive(ltPre('cb_reins')); if (!X) return;
    const mine = cbMy(P).slice(), theirs = cbMy(X).slice(); mine.concat(theirs).forEach(x => { x.tapped = false; });
    log(`${P.name} untaps all creatures ${P.name} and ${X.name} control.`);
    mine.forEach(x => cbControl(x, X, { haste: true })); theirs.forEach(x => cbControl(x, P, { haste: true }));
};
// ---- Dissipation Field ----
CMD.cb_dissipation = function (P, e, t, src) { const x = G.ctxRaw && G.ctxRaw.src; if (x && onBf(x.uid)) { const H = G.players[x.realOwner ?? x.owner]; pull(G.players[x.owner].bf, x); if (x.token) { log(`${x.card.name} ceases to exist.`); return; } resetObj(x); H.hand.push(x); log(`${x.card.name} returns to ${H.name}'s hand.`); } };
// ---- The Akroan War ----
ncPre('cb_akroan1', P => cbFoeCreatures(P), s => `${s.card.name}: gain control of target creature for as long as it remains`);
CMD.cb_akroan1 = function (P, e, t, src) { const x = ltLive(ltPre('cb_akroan1')); if (!x || !onBf(src.uid)) return; x.owner === P.i || (pull(G.players[x.owner].bf, x), x.realOwner = x.realOwner ?? x.owner, x.owner = P.i, x.sick = true, P.bf.push(x), x.cbAkroan = src.uid, log(`${P.name} gains control of ${x.card.name} for as long as ${src.card.name} remains on the battlefield.`)); };
CMD.cb_akroan2 = function (P, e, t, src) { foes(P).forEach(X => { X.cbAkroan = cbUntil(P); }); log(`Creatures ${P.name}'s opponents control attack each combat if able until ${P.name}'s next turn.`); };
CMD.cb_akroan3 = function (P, e, t, src) { allPerms().filter(x => isCreature(x) && x.tapped).slice().forEach(x => { const n = Math.max(0, pow(x)); if (n) { damage(x, n, x); log(`${x.card.name} deals ${n} damage to itself.`); } }); };
// ---- Wandering Fumarole ----
CMD.cb_fumarole = function (P, e, t, src) { if (!onBf(src.uid)) return; ttAnimate(src, 1, 4, ['Elemental'], [], ['U', 'R']); src.cbFumarole = G.turn; log(`${src.card.name} becomes a 1/4 Elemental creature until end of turn.`); };
// ---- Baeloth and goaded-by-power ----
{
    const ig = isGoaded;
    isGoaded = function (o) {
        if (ig.apply(this, arguments)) return true;
        if (!G || !o || !isCreature(o)) return false;
        return allPerms().some(b => Rx(b).cbBaeloth && !lostAbilities(b) && b.owner !== o.owner && pow(o) < pow(b)) || allPerms().some(b => Rx(b).cbSameNameGoad && !lostAbilities(b) && b !== o && b.owner !== o.owner && o.card.name === b.card.name);
    };
}
// ---- Clan Crafter, Haunted One, Passionate Archaeologist: abilities granted to Commander creatures you own ----
{
    const ac = actsOf;
    actsOf = function (o) {
        const base = ac.apply(this, arguments);
        if (!G || !o || !o.isCommander || lostAbilities(o) === true) return base;
        const mine = P => allPerms().some(b => b.owner === o.owner && Rx(b).cbCrafter && !lostAbilities(b));
        if (mine()) { const a = parseActivated('{2}, Sacrifice an artifact: Put a +1/+1 counter on ~ and draw a card.', Rx(o)); if (a) { a.effects = [cmd('cb_crafterDo')]; a.cost.sacPerm = 'Artifact'; a.text = '{2}, Sacrifice an artifact: Put a +1/+1 counter on ~ and draw a card.'; return base.concat([a]); } }
        return base;
    };
}
CMD.cb_crafterDo = function (P, e, t, src) { if (onBf(src.uid)) putCounters(src, 1, P); drawCards(P, 1); };
// ---- Bothersome Quasit ----
ncPre('cb_quasitGoad', P => cbFoeCreatures(P), s => `${s.card.name}: goad target creature an opponent controls`);
CMD.cb_quasitGoad = function (P, e, t, src) { const x = ltLive(ltPre('cb_quasitGoad')); if (x) goad(x, P.i, cbUntil(P)); };
{ const cb = canBlock; canBlock = function (b, atk) { if (!cb.apply(this, arguments)) return false; if (G && atk && atk.cbUnblock && G.turn < atk.cbUnblock) return false; if (G && isGoaded(b) && allPerms().some(q => Rx(q).cbQuasitBlock && !lostAbilities(q) && q.owner !== b.owner)) return false; return true; }; }
// ---- Death Kiss ----
CMD.cb_deathKissDouble = function (P, e, t, src) { (G.attackers || []).map(onBf).filter(x => x && x.owner !== P.i && cbDefenderOf(x) && cbDefenderOf(x).i !== P.i && cbDefenderOf(x).i !== x.owner).forEach(x => { x.tp += pow(x); log(`${x.card.name}'s power doubles until end of turn.`); }); };
ncPre('cb_deathKissGoad', P => cbFoeCreatures(P), s => `${s.card.name}: goad a target creature an opponent controls`);
CMD.cb_deathKissGoad = function (P, e, t, src) { const n = ltX(src) || src.monstrosityN || 0; const picks = ltPre('cb_deathKissGoad'); cbFoeCreatures(P).sort(cbBest).slice(0, n).forEach(x => goad(x, P.i, cbUntil(P))); };
// ---- Loot Dispute ----
CMD.cb_lootDispute = function (P, e, t, src) { slTakeInitiative(P, src); applyEffect(P, { t: 'artToken', n: 1, kind: 'treasure' }, null, src); };
CMD.cb_dragon = function (P, e, t, src) { otcMakeTok(P, otcTokCard('Dragon', 'Creature \u2014 Dragon', 5, 5, ['R'], 'Flying'), {}); };
// ---- Artificer Class ----
{ const co = costOf; costOf = function (P, o) { const c = co.apply(this, arguments); if (G && o && o.card && typeof c.generic === 'number' && /\bArtifact\b/.test(o.card.type) && (P.artCast || 0) === 0 && P.bf.some(b => Rx(b).cbArtClass && !lostAbilities(b))) c.generic = Math.max(0, c.generic - 1); return c; }; }
CMD.cb_artifactClass = function (P, e, t, src) { const rev = []; while (P.library.length) { const c = P.library.pop(); rev.push(c); if (/\bArtifact\b/.test(c.card.type)) { P.hand.push(c); log(`${P.name} reveals ${c.card.name} and puts it into their hand.`); break; } } const rest = rev.filter(c => !P.hand.includes(c)); shuffle(rest).forEach(c => P.library.unshift(c)); };
// ---- Astral Dragon ----
ncPre('cb_astral', P => allPerms().filter(x => !isCreature(x) && !/\bLand\b/.test(x.card.type) || (!isCreature(x) && x.owner !== undefined && /\bLand\b/.test(x.card.type) && false)).filter(x => !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i)), s => `${s.card.name}: target noncreature permanent to copy`, { rank: (a, b) => permValue(b) - permValue(a) });
CMD.cb_astral = function (P, e, t, src) { const x = ltLive(ltPre('cb_astral')); if (!x) return; for (let i = 0; i < 2; i++) { const tok = tokenCopyOf(P, ttMakeCard(x.card, { type: ttTypeLine(x.card.type, ['Creature'], ['Dragon']), power: '3', toughness: '3' }), {}); if (tok) tok.tkw.push('flying'); } };
// ====================== Exit from Exile ======================
const cbCascadeNow = o => !!o && (Rx(o).kw.has('cascade') || !!o.otcCascadeGrant);
function cbRemoveTime(P, o) {
    if (!o.suspended || !o.ctr || !(o.ctr.time > 0)) return false;
    o.ctr.time--; log(`${o.card.name}: a time counter is removed (${o.ctr.time} left).`);
    if (o.ctr.time > 0) return true;
    o.suspended = false; o.suspHaste = true; log(`${P.name} ${you(P) ? 'cast' : 'casts'} ${o.card.name} from suspend.`);
    (async () => { const ok = Rx(o).kind === 'land' ? false : await castFreeNow(P, o, P.exile); if (!ok) { o.suspHaste = false; log(`${o.card.name} has no target - it stays in exile.`); } })();
    return true;
}
// wrapped casting: where a spell came from, Wild-Magic Sorcerer's cascade, Tlincalli Hunter's {0}
{
    const cs = castSpell;
    castSpell = function (P, o, target) {
        const fromEx = !!o && P.exile.includes(o);
        let grant = false, tl = false;
        if (G && o && o.card) {
            o.cbFromExile = fromEx;
            if (fromEx && P.cbWildTurn !== G.turn && P.bf.some(b => Rx(b).cbWildMagic && !lostAbilities(b))) { grant = true; o.otcCascadeGrant = true; }
            if (fromEx && Rx(o).kind === 'creature' && P.cbTlinTurn !== G.turn && P.bf.some(b => Rx(b).cbTlincalli && !lostAbilities(b))) { tl = true; o.cbTlinFree = true; }
        }
        const pr = cs.apply(this, arguments);
        if (!grant && !tl) return pr;
        return Promise.resolve(pr).then(r => {
            const cast = r !== false && !P.exile.includes(o);
            if (grant) { if (cast) P.cbWildTurn = G.turn; else delete o.otcCascadeGrant; }
            if (tl) { if (cast) P.cbTlinTurn = G.turn; delete o.cbTlinFree; }
            return r;
        });
    };
    const co = costOf;
    costOf = function (P, o) {
        const c = co.apply(this, arguments);
        if (!G || !o || !o.card || typeof c.generic !== 'number') return c;
        if (o.cbUndaunted) c.generic = Math.max(0, c.generic - foes(P).length);
        if (o.cbTlinFree && P.exile.includes(o)) { ['W', 'U', 'B', 'R', 'G', 'C'].forEach(k => { if (c[k]) c[k] = 0; }); c.generic = 0; }
        return c;
    };
    const cn = canCastNow;
    canCastNow = function (P, o) {
        if (G && o && o.card && o.cbCreatureOnly && Rx(o).kind !== 'creature') return false;
        if (G && o && o.card && P.hand.includes(o) && Rx(o).kind === 'creature' && !Rx(o).flash && P.bf.some(b => Rx(b).cbVivienFlash && !lostAbilities(b))) { const R0 = Rx(o); R0.flash = true; try { return cn.apply(this, arguments); } finally { R0.flash = false; } }
        return cn.apply(this, arguments);
    };
    const sh = svHasOv;
    svHasOv = function (o, k) { if (o && G && (k === 'reach' || k === 'vigilance') && cbOn(o, 'cbRV')) return true; return sh.apply(this, arguments); };
    const caw = canAttackWith;
    canAttackWith = function (o) { if (!caw.apply(this, arguments)) return false; if (G && Rx(o).cbLovestruck && !lostAbilities(o) && !G.players[o.owner].bf.some(x => isCreature(x) && pow(x) === 1 && tou(x) === 1)) return false; return true; };
}
// cast triggers of cards that sit in a graveyard or deal damage from the commander
{
    const fr = fire;
    fire = function (ev, ctx) {
        const r = fr.apply(this, arguments);
        try {
            if (G && ev === 'cast' && ctx && ctx.P && ctx.o) {
                if (cbCascadeNow(ctx.o)) ctx.P.gy.filter(c => Rx(c).cbAuroraPhoenix).forEach(c => (G.trigQ = G.trigQ || []).push({ P: ctx.P, o: c, effects: [cmd('cb_phoenixBack')] }));
                if (ctx.o.cbFromExile && P_arch(ctx.P)) ctx.P.bf.filter(b => b.isCommander && isCreature(b)).forEach(c => (G.trigQ = G.trigQ || []).push({ P: ctx.P, o: c, effects: [cmd('cb_archDmg')], ctx: ctx.o, ctxCount: ctx.o.card.cmc || 0 }));
            }
            if (G && ev === 'gyEnter' && ctx && ctx.P) G.players.forEach(X => { if (X !== ctx.P) X.exile.filter(c => c.suspended && Rx(c).cbNihilith).forEach(c => (ctx.cards || []).forEach(() => (G.trigQ = G.trigQ || []).push({ P: X, o: c, effects: [cmd('cb_nihilithTick')] }))); });
        } catch (er) { }
        return r;
    };
}
const P_arch = P => P.bf.some(b => Rx(b).cbArchaeologist && !lostAbilities(b));
CMD.cb_phoenixBack = function (P, e, t, src) { if (P.gy.includes(src)) { pull(P.gy, src); resetObj(src); P.hand.push(src); log(`${src.card.name} returns to ${P.name}'s hand.`); } };
Object.assign(TRIG_FN, {
    cb_selfTargetedBySpell: (o, ctx) => ctx.o === o && ctx.spell === true && ctx.by !== undefined,
    cb_myPermTargeted: (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && ctx.by !== undefined && ctx.by !== o.owner,
});
CMD.cb_bonecrusher = function (P, e, t, src) { const by = G.ctxRaw && G.ctxRaw.by; const X = by !== undefined ? G.players[by] : null; if (X && !X.out) { damage(X, 2, src); log(`${src.card.name} deals 2 damage to ${X.name}.`); } };
// ---- Vivien, Champion of the Wilds ----
ncPre('cb_vivienPlus', P => cbMy(P).concat(cbFoeCreatures(P)).filter(x => !has(x, 'shroud')), s => `${s.card.name}: up to one target creature gains reach and vigilance`, { optional: true, rank: (a, b) => (a.owner === b.owner ? 0 : a.owner === 0 ? -1 : 1) });
AI_PRE.cb_vivienPlus = P => cbMy(P).sort(cbBest)[0] || null;
CMD.cb_vivienPlus = function (P, e, t, src) { const x = ltLive(ltPre('cb_vivienPlus')); if (x) { x.cbRV = cbUntil(P); log(`${x.card.name} gains reach and vigilance until ${P.name}'s next turn.`); } };
CMD.cb_vivienMinus = async function (P, e, t, src) {
    const top = []; for (let i = 0; i < 3 && P.library.length; i++) top.push(P.library.pop());
    if (!top.length) return; let keep = top[0];
    if (otcHuman(P) && top.length > 1) keep = await pickCard(P, top, `${src.card.name}: exile one face down (you may cast it for as long as it remains exiled if it's a creature spell)`, { required: true }) || top[0];
    else keep = top.slice().sort((a, b) => (Rx(b).kind === 'creature' ? 1 : 0) - (Rx(a).kind === 'creature' ? 1 : 0) || (b.card.cmc || 0) - (a.card.cmc || 0))[0];
    const rest = top.filter(c => c !== keep); keep.hiddenExile = true; keep.playUntil = 1e9; keep.cbCreatureOnly = true; keep.realOwner = undefined; P.exile.push(keep);
    log(`${P.name} exiles a card face down.`);
    let left = rest.slice(); const order = [];
    while (left.length > 1 && otcHuman(P)) { const c = await pickCard(P, left, `${src.card.name}: put on the bottom of your library (first = the bottom-most of these)`, { required: true }) || left[0]; order.push(c); left = left.filter(x => x !== c); }
    order.concat(left).forEach(c => P.library.unshift(c));
};
// ---- Xenagos, the Reveler ----
CMD.cb_xenagosPlus = async function (P, e, t, src) { const X = cbMy(P).length; if (!X) return; let r = Math.ceil(X / 2); if (otcHuman(P)) r = Math.max(0, Math.min(X, await askNumber(P, `${src.card.name}: how many of the ${X} mana are {R}? (the rest are {G})`, 0, X, Math.ceil(X / 2)) ?? r)); await applyEffect(P, { t: 'addMana', mana: Array(r).fill('R').concat(Array(X - r).fill('G')) }, null, src); };
CMD.cb_xenagosUlt = async function (P, e, t, src) {
    const ex = []; for (let i = 0; i < 7 && P.library.length; i++) { const c = P.library.pop(); P.exile.push(c); ex.push(c); }
    log(`${P.name} exiles the top ${ex.length} cards of their library.`);
    const cand = ex.filter(c => /\b(Creature|Land)\b/.test(c.card.type)); let pick = cand;
    if (otcHuman(P) && cand.length) { pick = []; for (;;) { const l = cand.filter(c => !pick.includes(c)); if (!l.length) break; const c = await pickCard(P, l, `${src.card.name}: put a creature or land card onto the battlefield (cancel when done)`, { optional: true }); if (!c) break; pick.push(c); } }
    pick.forEach(c => { pull(P.exile, c); resetObj(c); putOntoBattlefield(P, c, true); });
};
// ---- Izzet Chemister ----
ncPre('cb_chemisterExile', P => P.gy.filter(c => /\b(Instant|Sorcery)\b/.test(c.card.type)), s => `${s.card.name}: exile target instant or sorcery card from your graveyard`, { rank: (a, b) => (b.card.cmc || 0) - (a.card.cmc || 0) });
CMD.cb_chemisterExile = function (P, e, t, src) { const c = ltPre('cb_chemisterExile'); if (c && P.gy.includes(c)) { pull(P.gy, c); c.cbExWith = src.uid; P.exile.push(c); log(`${c.card.name} is exiled with ${src.card.name}.`); } };
CMD.cb_chemisterCast = async function (P, e, t, src) { for (const c of P.exile.filter(x => x.cbExWith === src.uid).slice()) { if (!P.exile.includes(c)) continue; if (otcHuman(P) && !(await askYes(P, `${src.card.name}: cast ${c.card.name} without paying its mana cost?`, { card: c.card, yes: 'Cast it', no: 'Skip' }))) continue; await castFreeFrom(P, c); } };
// ---- Sweet-Gum Recluse ----
cbPreMany('cb_recluse', P => allPerms().filter(x => isCreature(x) && x.enteredTurn === G.turn && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i)), 99, s => `${s.card.name}: target creatures that entered this turn`, (a, b) => (a.owner === b.owner ? 0 : a.owner === 0 ? -1 : 1));
AI_PRE.cb_recluse = P => allPerms().filter(x => isCreature(x) && x.enteredTurn === G.turn && x.owner === P.i);
CMD.cb_recluse = function (P, e, t, src) { (ltPre('cb_recluse') || []).map(ltLive).filter(Boolean).forEach(x => { putCounters(x, 3, P); }); };
// ---- Ignite the Future ----
CMD.cb_ignite = function (P, e, t, src) { const free = src.sx_castZone === 'gy'; const ex = []; for (let i = 0; i < 3 && P.library.length; i++) { const c = P.library.pop(); ex.push(c); c.playUntil = cbUntil(P); if (free) c.freeCast = true; P.exile.push(c); } log(`${P.name} exiles ${ex.length} cards; they may be played until the end of ${P.name}'s next turn${free ? ' without paying their mana costs' : ''}.`); };
// ---- Durnan of the Yawning Portal ----
CMD.cb_durnan = async function (P, e, t, src) {
    const top = []; for (let i = 0; i < 4 && P.library.length; i++) top.push(P.library.pop()); const cr = top.filter(c => Rx(c).kind === 'creature'); let pick = null;
    if (cr.length) { pick = otcHuman(P) ? await pickCard(P, cr, `${src.card.name}: you may exile a creature card (you may cast it, with undaunted)`, { optional: true }) : cr.slice().sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0]; }
    if (pick) { pick.playUntil = 1e9; pick.cbUndaunted = true; P.exile.push(pick); log(`${P.name} exiles ${pick.card.name}.`); }
    let left = top.filter(c => c !== pick); const order = [];
    while (left.length > 1 && otcHuman(P)) { const c = await pickCard(P, left, `${src.card.name}: bottom of your library, in any order`, { required: true }) || left[0]; order.push(c); left = left.filter(x => x !== c); }
    order.concat(left).forEach(c => P.library.unshift(c));
};
// ---- Passionate Archaeologist ----
cbPrePlayer('cb_archDmg', P => foes(P), s => `${s.card.name}: damage to target opponent`, (a, b) => a.life - b.life);
CMD.cb_archDmg = function (P, e, t, src) { const X = ltLive(ltPre('cb_archDmg')); const n = G.ctxCount || 0; if (X && n > 0) { damage(X, n, src); log(`${src.card.name} deals ${n} damage to ${X.name}.`); } };
// ---- Delayed Blast Fireball ----
CMD.cb_fireball = function (P, e, t, src) { const n = src.cbFromExile ? 5 : 2; foes(P).forEach(X => { damage(X, n, src); log(`${src.card.name} deals ${n} damage to ${X.name}.`); X.bf.filter(isCreature).slice().forEach(x => damage(x, n, src)); }); };
// ---- Green Slime ----
{ const sm = stackMatches; stackMatches = function (it, filter) { if (filter === 'cbArtEnch') return it.kind === 'trigger' && !!it.o && /\b(Artifact|Enchantment)\b/.test(it.o.card.type); return sm.apply(this, arguments); }; }
CMD.cb_greenSlime = function (P, e, t, src) { const it = G.lastCountered; if (it && it.kind === 'trigger' && it.o && onBf(it.o.uid) && /\b(Artifact|Enchantment)\b/.test(it.o.card.type)) { log(`${src.card.name}: ${it.o.card.name} is destroyed.`); dieOrLeave(it.o, 'gy'); } };
// ---- Journey to the Lost City ----
CMD.cb_journey = async function (P, e, t, src) {
    const ex = []; for (let i = 0; i < 4 && P.library.length; i++) { const c = P.library.pop(); c.cbExWith = src.uid; P.exile.push(c); ex.push(c); }
    const d = pipRoll(P, 1, 20).total;
    if (d <= 9) { const lands = ex.filter(c => /\bLand\b/.test(c.card.type)); const c = lands.length ? (otcHuman(P) ? await pickCard(P, lands, `${src.card.name}: you may put a land card onto the battlefield`, { optional: true }) : lands[0]) : null; if (c) { pull(P.exile, c); resetObj(c); putOntoBattlefield(P, c, true); } }
    else if (d <= 19) { const n = ex.filter(c => /\bCreature\b/.test(c.card.type)).length; const tok = otcMakeTok(P, otcTokCard('Wolf', 'Creature \u2014 Wolf', 2, 2, ['G'], '')); if (tok && n) putCounters(tok, n, P); }
    else { P.exile.filter(c => c.cbExWith === src.uid && !/\b(Instant|Sorcery)\b/.test(c.card.type)).slice().forEach(c => { pull(P.exile, c); resetObj(c); putOntoBattlefield(P, c, true); }); if (onBf(src.uid)) dieOrLeave(src, 'gy'); }
};
// ---- Venture Forth ----
CMD.cb_ventureForth = function (P, e, t, src) {
    const rest = []; let land = null; while (P.library.length) { const c = P.library.pop(); if (/\bLand\b/.test(c.card.type)) { land = c; break; } rest.push(c); P.exile.push(c); }
    rest.forEach(c => pull(P.exile, c)); if (land) { resetObj(land); putOntoBattlefield(P, land, true); } shuffle(rest).forEach(c => P.library.unshift(c)); src.chronoPending = true;
};
// ---- Greater Gargadon ----
{
    const ac = actsOf;
    actsOf = function (o) {
        const base = ac.apply(this, arguments);
        if (G && o && Rx(o).cbGargadon && o.suspended) { const a = parseActivated('{0}: Draw a card.', Rx(o)); a.effects = [cmd('cb_gargadonTick')]; a.exile = true; a.cost.sacPerm = 'artifact or creature or land'; a.text = 'Sacrifice an artifact, creature, or land: Remove a time counter from ~. Activate only if ~ is suspended.'; return base.concat([a]); }
        return base;
    };
}
CMD.cb_gargadonTick = function (P, e, t, src) { cbRemoveTime(P, src); };
// ---- Sarevok's Tome ----
{ const mo = manaOf; manaOf = function (o) { const r = mo.apply(this, arguments); if (G && o && r && Rx(o).cbTome && G.initiative === o.owner) return { ...r, n: 2 }; return r; }; }
CMD.cb_tomeCast = async function (P, e, t, src) { const ex = []; let hit = null; while (P.library.length) { const c = P.library.pop(); P.exile.push(c); if (!/\bLand\b/.test(c.card.type)) { hit = c; break; } ex.push(c); } if (hit) await castFreeFrom(P, hit); };

// ====================== Mind Flayarrrs ======================
{ const sm = stackMatches; stackMatches = function (it, filter) { if (filter === 'cbAnySA') return true; return sm.apply(this, arguments); }; }
COUNT_EXTRA.push([/^cbUchuulon$/, () => o => G.players[o.owner].bf.filter(x => isCreature(x) && (hasType(x, 'Crab') || hasType(x, 'Ooze') || hasType(x, 'Horror'))).length]);
COUNT_EXTRA.push([/^cbNemesis$/, () => o => { const X = G.players[o.cbChosen]; return X ? X.gy.length : 0; }]);
// ---- the party: up to one each of Cleric, Rogue, Warrior and Wizard (a creature fills one slot) ----
const CB_ROLES = ['Cleric', 'Rogue', 'Warrior', 'Wizard'];
function cbParty(P) {
    const cr = P.bf.filter(isCreature).map(x => CB_ROLES.map((r, i) => (hasType(x, r) ? i : -1)).filter(i => i >= 0)).filter(a => a.length);
    const slot = [-1, -1, -1, -1]; const tryFit = (ci, seen) => { for (const r of cr[ci]) { if (seen[r]) continue; seen[r] = true; if (slot[r] < 0 || tryFit(slot[r], seen)) { slot[r] = ci; return true; } } return false; };
    let n = 0; for (let ci = 0; ci < cr.length; ci++) if (tryFit(ci, [false, false, false, false])) n++;
    return n;
}
COUNT_EXTRA.push([/^cbParty$/, () => o => cbParty(G.players[o.owner])]);
{ const ht = hasType; hasType = function (o, k) { if (o && o.card && (k === 'Cleric' || k === 'Rogue' || k === 'Warrior' || k === 'Wizard') && Rx(o).cbAllParty && !lostAbilities(o)) return true; return ht.apply(this, arguments); }; }
// ---- as ~ enters: choose a player (Sewer Nemesis), choose a nonland card name (Phyrexian Revoker) ----
async function cbEnterChoose(P, o, r) {
    if (r.cbChoosePlayer) { const l = G.players.filter(x => !x.out); const c = otcHuman(P) && l.length > 1 ? await pickPlayer(P, l, `${o.card.name}: choose a player:`) : l.filter(x => x.i !== P.i).sort((a, b) => b.gy.length - a.gy.length)[0] || P; o.cbChosen = c.i; log(`${P.name} chooses ${c.name}.`); }
    if (r.cbRevokerName) { let nm = null; if (otcHuman(P)) nm = await askName(P, `${o.card.name}: choose a nonland card name`); if (!nm) { const t = allPerms().filter(x => x.owner !== P.i && !/\bLand\b/.test(x.card.type) && actsOf(x).length).sort((a, b) => permValue(b) - permValue(a))[0]; nm = t ? t.card.name : 'Sol Ring'; } o.cbName = nm; log(`${o.card.name}: ${nm} is chosen.`); }
}
function cbEnterChooseSync(P, o, r) {
    if (r.cbChoosePlayer) { const c = foes(P).sort((a, b) => b.gy.length - a.gy.length)[0] || P; o.cbChosen = c.i; log(`${P.name} chooses ${c.name}.`); }
    if (r.cbRevokerName) { const t = allPerms().filter(x => x.owner !== P.i && !/\bLand\b/.test(x.card.type) && actsOf(x).length).sort((a, b) => permValue(b) - permValue(a))[0]; o.cbName = t ? t.card.name : 'Sol Ring'; log(`${o.card.name}: ${o.cbName} is chosen.`); }
}
TRIG_FN.cb_chosenCasts = (o, ctx) => !!ctx.P && o.cbChosen === ctx.P.i;
CMD.cb_nemesisMill = function (P, e, t, src) { const X = G.players[src.cbChosen]; if (X && !X.out) doMill(X, 1); };
{
    const ca = canActivate;
    canActivate = function (P, o, a) {
        if (G && o && o.card && allPerms().some(b => Rx(b).cbRevoker && b.cbName === o.card.name && !lostAbilities(b))) return null;
        return ca.apply(this, arguments);
    };
    const mo = manaOf;
    manaOf = function (o) { let r = mo.apply(this, arguments); if (G && o && !r && o.cbGrant && o.cbGrant.turn === G.turn && o.cbGrant.mana) r = o.cbGrant.mana; if (G && o && o.card && r && allPerms().some(b => Rx(b).cbRevoker && b.cbName === o.card.name && !lostAbilities(b))) return null; return r; };
}
// ---- Overcharged Amalgam, Wharf Infiltrator, Guiltfeeder, Hunted Horror ----
TRIG_FN.cb_selfExploits = (o, ctx) => ctx.o === o;
TRIG_FN.cb_myCreatureDiscard = (o, ctx) => !!ctx.P && ctx.P.i === o.owner && !!ctx.o && Rx(ctx.o).kind === 'creature';
TRIG_FN.cb_selfUnblocked = (o, ctx) => ctx.o === o;
CMD.cb_wharf = async function (P, e, t, src) { if (await mayPay(P, '{2}', `${src.card.name}: pay {2} to create a 3/2 Eldrazi Horror token?`, src)) otcMakeTok(P, otcTokCard('Eldrazi Horror', 'Creature \u2014 Eldrazi Horror', 3, 2, [], '')); };
CMD.cb_guiltfeeder = function (P, e, t, src) { const X = cbDefenderOf(src); if (!X || X.out) return; const n = X.gy.length; if (n > 0) { X.life -= n; log(`${X.name} loses ${n} life.`); fire('loseLife', { P: X, n }); } };
cbPrePlayer('cb_hunted', P => foes(P), s => `${s.card.name}: target opponent creates two 3/3 Centaurs`, (a, b) => b.life - a.life);
CMD.cb_hunted = function (P, e, t, src) { const X = ltLive(ltPre('cb_hunted')); if (!X) return; for (let i = 0; i < 2; i++) otcMakeTok(X, otcTokCard('Centaur', 'Creature \u2014 Centaur', 3, 3, ['G'], 'Protection from black')); };
// ---- Sludge Monster ----
ncPre('cb_slime', P => cbAnyCreatures(P).filter(x => x.uid !== undefined), s => `${s.card.name}: up to one other target creature gets a slime counter`, { optional: true, rank: (a, b) => (b.owner === 0 ? 0 : 0) });
AI_PRE.cb_slime = (P, src) => cbFoeCreatures(P).filter(x => x !== src).sort(cbBest)[0] || null;
CMD.cb_slime = function (P, e, t, src) { const x = ltLive(ltPre('cb_slime')); if (x && x !== src) ecAddKind(x, 'slime', 1, P); };
const cbSlimed = o => !!(G && o && o.ctr && o.ctr.slime > 0 && !hasType(o, 'Horror') && allPerms().some(b => Rx(b).cbSlime && !lostAbilities(b)));
{ const bp = basePT; basePT = function (o, which) { if (cbSlimed(o)) return 2; if (o && o.cbBase11) return 1; return bp.apply(this, arguments); }; const la = lostAbilities; lostAbilities = function (o) { return (o && o.ctr && o.ctr.slime > 0 && cbSlimed(o)) || la.apply(this, arguments); }; }
// ---- Nihilith ----
CMD.cb_nihilithTick = async function (P, e, t, src) { if (!src.suspended || !P.exile.includes(src)) return; if (otcHuman(P) && !(await askYes(P, `${src.card.name}: remove a time counter?`, { card: src.card, yes: 'Remove one', no: 'No' }))) return; cbRemoveTime(P, src); };
// ---- Dusk Mangler: sacrifice a creature, discard a card, or pay 4 life ----
{
    const cn2 = canCastNow;
    canCastNow = function (P, o) {
        if (G && o && o.card && Rx(o).cbDuskCost && !(P.bf.some(isCreature) || P.hand.some(x => x !== o) || P.life > 4)) return false;
        return cn2.apply(this, arguments);
    };
    const pa = payAddCost;
    payAddCost = function (P, o) {
        if (!(G && o && o.card && Rx(o).cbDuskCost)) return pa.apply(this, arguments);
        const self = this, args = arguments;
        return (async () => {
        {
            const opts = []; if (P.bf.some(isCreature)) opts.push('sac'); if (P.hand.some(x => x !== o)) opts.push('disc'); if (P.life > 4) opts.push('life');
            let pick = opts[0];
            if (otcHuman(P) && opts.length > 1) { const labels = { sac: 'Sacrifice a creature', disc: 'Discard a card', life: 'Pay 4 life' }; const i = await askMode(P, `${o.card.name}: additional cost`, opts.map(k => labels[k])); pick = opts[i] || pick; }
            else if (opts.length > 1) { const worst = P.hand.filter(x => x !== o).sort((a, b) => aiKeepValue(P, a) - aiKeepValue(P, b))[0]; pick = P.bf.some(x => x.token && isCreature(x)) ? 'sac' : worst && aiKeepValue(P, worst) < 3 ? 'disc' : P.life > 14 ? 'life' : opts.includes('sac') ? 'sac' : opts[0]; }
            if (pick === 'sac') { const f = await chooseSac(P, o, 'creature', o.card.name); if (f) { fire('sacrificed', { o: f }); dieOrLeave(f, 'gy'); log(`${P.name} sacrifices ${f.card.name}.`); } }
            else if (pick === 'disc') { const d = await chooseDiscard(P, o.card.name); if (d) { pull(P.hand, d); P.gy.push(d); d.discardTurn = G.turn; log(`${P.name} discards ${d.card.name}.`); fire('discarded', { P, o: d }); } }
            else if (pick === 'life') { P.life -= 4; log(`${P.name} pays 4 life.`); fire('loseLife', { P, n: 4 }); }
        }
        return pa.apply(self, args);
        })();
    };
}
CMD.cb_dusk = async function (P, e, t, src) {
    for (const F of foes(P)) {
        await applyEffect(P, { t: 'edict', what: 'creature', _O: F }, null, src);
        await applyEffect(P, { t: 'discard', n: 1, _O: F }, null, src);
        F.life -= 4; log(`${F.name} loses 4 life.`); fire('loseLife', { P: F, n: 4 });
    }
};
// ---- Crippling Fear, Memory Plunder, Dimir Keyrune ----
CMD.cb_cripplingFear = async function (P, e, t, src) {
    const types = [...new Set(allPerms().filter(isCreature).flatMap(x => (x.card.type.split('\u2014')[1] || '').trim().split(/\s+/).filter(Boolean)))];
    if (!types.length) types.push('Human');
    let pick = types[0];
    if (otcHuman(P)) pick = await pickWord(P, `${src.card.name}: choose a creature type`, types);
    else { const score = ty => allPerms().filter(isCreature).reduce((a, x) => a + (hasType(x, ty) ? 0 : (x.owner === P.i ? -creatureValue(x) : creatureValue(x))), 0); pick = types.slice().sort((a, b) => score(b) - score(a))[0]; }
    log(`${P.name} chooses ${pick}.`);
    allPerms().filter(isCreature).forEach(x => { if (!hasType(x, pick)) { x.tp -= 3; x.tq -= 3; } });
};
ncPre('cb_memoryPlunder', P => foes(P).flatMap(F => F.gy).filter(c => /\b(Instant|Sorcery)\b/.test(c.card.type)), s => `${s.card.name}: target instant or sorcery card in an opponent's graveyard`, { rank: (a, b) => (b.card.cmc || 0) - (a.card.cmc || 0) });
CMD.cb_memoryPlunder = async function (P, e, t, src) { const c = ltPre('cb_memoryPlunder'); if (!c || !G.players.some(X => X.gy.includes(c))) return; if (otcHuman(P) && !(await askYes(P, `${src.card.name}: cast ${c.card.name} without paying its mana cost?`, { card: c.card, yes: 'Cast it', no: 'No' }))) return; await otcCastFree(P, c); };
CMD.cb_keyrune = function (P, e, t, src) { if (!onBf(src.uid)) return; ttAnimate(src, 2, 2, ['Horror'], [], ['U', 'B']); src.cbUnblock = G.turn + 1; log(`${src.card.name} becomes a 2/2 Horror artifact creature and can't be blocked this turn.`); };
// ---- Spellskite ----
CMD.cb_spellskite = function (P, e, t, src) {
    const it = t && t.item; if (!it || !G.stack.includes(it) || !it.target || !it.target.o) return;
    const te = (it.effects || (it.kind === 'spell' ? spellEffects(it.o) : [])).find(needsTarget); if (!te) return;
    if (validTargets(it.P, te, it.o).some(v => v.o === src)) { it.target = { o: src }; log(`${src.card.name} becomes the new target of ${it.name}.`); }
};
// ---- Endless Evil ----
CMD.cb_endless = function (P, e, t, src) { const h = allPerms().find(x => x.uid === src.attachedTo); if (!h || h.owner !== P.i) return; const tok = tokenCopyOf(P, h.card, {}); if (tok) { tok.cbBase11 = true; } };
// ---- Grell Philosopher ----
ncPre('cb_grell', P => foes(P).flatMap(F => F.bf).filter(x => /\bArtifact\b/.test(x.card.type) && !has(x, 'shroud') && !has(x, 'hexproof')), s => `${s.card.name}: target artifact an opponent controls`, { rank: (a, b) => permValue(b) - permValue(a) });
CMD.cb_grell = function (P, e, t, src) { const art = ltLive(ltPre('cb_grell')); if (!art) return; const acts = actsOf(art).filter(a => !a.loyalty).map(a => ({ ...a, cbGranted: true })); const mana = Rx(art).mana ? { ...Rx(art).mana } : null; P.bf.filter(x => isCreature(x) && hasType(x, 'Horror')).forEach(h => { h.cbGrant = { turn: G.turn, acts, mana }; log(`${h.card.name} gains the activated abilities of ${art.card.name} until end of turn.`); }); };
{
    const ac = actsOf;
    actsOf = function (o) { const base = ac.apply(this, arguments); if (G && o && o.cbGrant && o.cbGrant.turn === G.turn && !o.cbGrantBusy) return base.concat(o.cbGrant.acts); return base; };
    const pp = planPayment;
    planPayment = function (P, cost, extra, exclude, opts) {
        const r = pp.apply(this, arguments);
        if (r || !G || !G.cbBlueAny || !cost || !cost.U === undefined) return r;
        const cols = ['W', 'B', 'R', 'G'].filter(c => cost[c] > 0);
        for (const c of cols) for (let j = 1; j <= cost[c]; j++) { const alt = { ...cost, [c]: cost[c] - j, U: (cost.U || 0) + j }; const r2 = pp.call(this, P, alt, extra, exclude, opts); if (r2) return r2; }
        if (cols.length > 1) { const alt = { ...cost, U: (cost.U || 0) + cols.reduce((a, c) => a + cost[c], 0) }; cols.forEach(c => { alt[c] = 0; }); const r3 = pp.call(this, P, alt, extra, exclude, opts); if (r3) return r3; }
        return r;
    };
    const ap = actPlan;
    actPlan = function (P, o, a, xExtra) {
        if (a && a.cbQ && !a.cbQnow && !(o.tapped && !(isCreature(o) && o.sick && !has(o, 'haste')))) return null;
        if (a && a.cbGranted) { G.cbBlueAny = true; try { return ap.apply(this, arguments); } finally { G.cbBlueAny = false; } }
        return ap.apply(this, arguments);
    };
    const act = activate;
    activate = function (P, o, a) {
        if (!(a && (a.cbQ || a.cbGranted))) return act.apply(this, arguments);
        const self = this, args = arguments;
        return (async () => {
        if (a && a.cbQ) { if (!(o.tapped && !(isCreature(o) && o.sick && !has(o, 'haste')))) return false; o.tapped = false; a.cbQnow = true; }
        let r; if (a && a.cbGranted) { G.cbBlueAny = true; try { r = await act.apply(self, args); } finally { G.cbBlueAny = false; } } else r = await act.apply(self, args);
        if (a && a.cbQ) { a.cbQnow = false; if (r === false) o.tapped = true; }
        return r;
        })();
    };
}
// ---- Psionic Ritual ----
{
    const cs2 = castSpell;
    castSpell = function (P, o, target) {
        if (!(G && o && o.card && Rx(o).cbReplicateHorror && P.hand.includes(o))) return cs2.apply(this, arguments);
        const self = this, args = arguments;
        return (async () => {
        let n = 0, taps = [];
        {
            const hor = P.bf.filter(x => isCreature(x) && hasType(x, 'Horror') && !x.tapped);
            if (hor.length) { n = otcHuman(P) ? Math.max(0, Math.min(hor.length, (await askNumber(P, `${o.card.name}: how many times do you tap an untapped Horror you control to replicate? (One copy each.)`, 0, hor.length, 0, { card: o.card, ok: 'Continue' })) || 0)) : Math.min(hor.length, 2); taps = hor.slice(0, n); taps.forEach(x => { x.tapped = true; }); if (n) { o.repN = n; log(`${P.name} taps ${n} Horror${n === 1 ? '' : 's'} to replicate ${o.card.name}.`); } }
        }
        const r = await cs2.apply(self, args);
        if (n && P.hand.includes(o)) { taps.forEach(x => { x.tapped = false; }); o.repN = 0; }
        return r;
        })();
    };
}
ncPre('cb_psionic', P => G.players.flatMap(X => X.gy).filter(c => /\b(Instant|Sorcery)\b/.test(c.card.type)), s => `${s.card.name}: target instant or sorcery card in a graveyard`, { rank: (a, b) => (b.card.cmc || 0) - (a.card.cmc || 0) });
CMD.cb_psionic = async function (P, e, t, src) {
    const c = ltPre('cb_psionic'); src.exileAfter = true; if (!c) return; const X = G.players.find(Y => Y.gy.includes(c)); if (!X) return;
    pull(X.gy, c); X.exile.push(c); log(`${c.card.name} is exiled.`);
    if (otcHuman(P) && !(await askYes(P, `${src.card.name}: cast a copy of ${c.card.name} without paying its mana cost?`, { card: c.card, yes: 'Cast the copy', no: 'No' }))) return;
    await castCopyFree(P, c.card);
};
// ---- From the Catacombs ----
ncPre('cb_catacombs', P => G.players.flatMap(X => X.gy).filter(c => Rx(c).kind === 'creature'), s => `${s.card.name}: target creature card in a graveyard`, { rank: (a, b) => (b.card.cmc || 0) - (a.card.cmc || 0) });
CMD.cb_catacombs = function (P, e, t, src) { const c = ltPre('cb_catacombs'); const X = c && G.players.find(Y => Y.gy.includes(c)); if (X) { reanimateFrom(P, X, c); ecAddKind(c, 'corpse', 1, P); c.cbExileLeave = true; log(`${c.card.name} enters with a corpse counter; it is exiled if it would leave the battlefield.`); } slTakeInitiative(P, src); };
// ---- Uchuulon ----
ncPre('cb_uchuulon', P => foes(P).flatMap(F => F.gy).filter(c => Rx(c).kind === 'creature'), s => `${s.card.name}: exile up to one target creature card from an opponent's graveyard`, { optional: true, rank: (a, b) => (b.card.cmc || 0) - (a.card.cmc || 0) });
CMD.cb_uchuulon = function (P, e, t, src) { const c = ltPre('cb_uchuulon'); const X = c && foes(P).find(Y => Y.gy.includes(c)); if (!X || !onBf(src.uid)) return; pull(X.gy, c); X.exile.push(c); log(`${c.card.name} is exiled.`); tokenCopyOf(P, src.card, {}); };
// ---- Aboleth Spawn ----
{
    const fr = fire;
    fire = function (ev, ctx) {
        const before = G && G.trigQ ? G.trigQ.length : 0; if (G && !G.trigQ) G.trigQ = [];
        const r = fr.apply(this, arguments);
        try {
            if (G && ev === 'attacks' && ctx && ctx.list) allPerms().filter(b => Rx(b).cbLich && !lostAbilities(b)).forEach(b => ctx.list.forEach(x => { const d = cbDefenderOf(x); if (d && d.i !== b.owner && !d.out) (G.trigQ = G.trigQ || []).push({ P: G.players[b.owner], o: b, effects: [cmd('cb_lich')], ctx: x }); }));
        } catch (er) { }
        return r;
    };
}
{
    const pt = putTriggers;
    putTriggers = function (P, source, effects, ctxObj, ctxCount, raw) {
        const pr = pt.apply(this, arguments);
        let hit = false;
        try { hit = !!(G && source && source.card && effects && isCreature(source) && (effects === Rx(source).etb || (Rx(source).trig || []).some(tr => (tr.ev === 'selfEnters' || tr.ev === 'enters') && tr.effects === effects)) && source.enteredTurn === G.turn); } catch (er) { }
        if (!hit) return pr;
        return Promise.resolve(pr).then(r => { try { allPerms().filter(b => Rx(b).cbAboleth && !lostAbilities(b) && b.owner !== source.owner).forEach(b => (G.trigQ = G.trigQ || []).push({ P: G.players[b.owner], o: b, effects: [cmd('cb_abolethCopy')], raw: { cbEff: effects, cbSrc: source } })); } catch (er) { } return r; });
    };
}
CMD.cb_abolethCopy = async function (P, e, t, src) {
    const raw = G.ctxRaw || {}; const it = [...G.stack].reverse().find(i => i.kind === 'trigger' && i.o === raw.cbSrc && i.effects === raw.cbEff); if (!it) return;
    if (otcHuman(P) && !(await askYes(P, `${src.card.name}: copy ${it.name}?`, { card: src.card, yes: 'Copy it', no: 'No' }))) return;
    await cbCopyAbility(P, { ...it, P });
};
// ====================== Party Time ======================
TRIG_FN.cb_fullPartyMine = o => G.active === o.owner && cbParty(G.players[o.owner]) >= 4;
TRIG_FN.cb_myNoncreatureCast = (o, ctx) => !!ctx.P && ctx.P.i === o.owner && !!ctx.o && Rx(ctx.o).kind !== 'creature' && Rx(ctx.o).kind !== 'land';
TRIG_FN.cb_smallCreatureCast = (o, ctx) => !!ctx.P && ctx.P.i === o.owner && !!ctx.o && Rx(ctx.o).kind === 'creature' && (ctx.o.card.cmc || 0) <= 3;
TRIG_FN.cb_permLeftMine = o => G.active === o.owner && G.players[o.owner].cbLeftTurn === G.turn;
TRIG_FN.cb_myAttack = (o, ctx) => (ctx.list || []).some(x => x.owner === o.owner);
{ const lb = leaveBattlefield; leaveBattlefield = function (o, zone) { if (G && o && onBf(o.uid)) G.players[o.owner].cbLeftTurn = G.turn; if (G && o && o.cbExileLeave && zone !== 'exile' && onBf(o.uid)) { log(`${o.card.name} is exiled instead.`); zone = 'exile'; } return lb.call(this, o, zone); }; }
CMD.cb_naliaCombat = function (P, e, t, src) { P.bf.filter(isCreature).forEach(x => { putCounters(x, 1, P); x.tkw.push('deathtouch'); }); };
ncPre('cb_archpriest', P => cbAnyCreatures(P), s => `${s.card.name}: target creature gets +1/+1 and flying until end of turn`, { rank: (a, b) => (b.owner === a.owner ? creatureValue(b) - creatureValue(a) : 0) });
AI_PRE.cb_archpriest = P => cbMy(P).sort(cbBest)[0] || null;
CMD.cb_archpriest = function (P, e, t, src) { const x = ltLive(ltPre('cb_archpriest')); if (x) { x.tp += 1; x.tq += 1; x.tkw.push('flying'); } };
CMD.cb_whiten = function (P, e, t, src) {
    const x = t && (t.o || (t.item && t.item.o)); if (!x || !x.card) return;
    if (!x.ttOrig) x.ttOrig = x.card; x.ttTurn = G.turn; x.card = ttMakeCard(x.card, { colors: ['W'] }); log(`${x.card.name} becomes white until end of turn.`);
};
cbPreMany('cb_galepowder', P => allPerms().filter(x => isCreature(x) && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i)), 1, s => `${s.card.name}: exile another target creature`, cbBest);
PRE_CMD.cb_galepowder = async (P, src) => { const l = allPerms().filter(x => isCreature(x) && x !== src && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i)); return l.length ? [await pickCard(P, l, `${src.card.name}: exile another target creature`, { required: true })] : []; };
AI_PRE.cb_galepowder = (P, src) => { const l = allPerms().filter(x => isCreature(x) && x !== src && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i)); const f = l.filter(x => x.owner !== P.i).sort(cbBest)[0]; return f ? [f] : l.sort((a, b) => creatureValue(a) - creatureValue(b))[0] ? [] : []; };
CMD.cb_galepowder = function (P, e, t, src) {
    const x = ltLive((ltPre('cb_galepowder') || [])[0]); if (!x) return; const H = G.players[x.realOwner ?? x.owner];
    pull(G.players[x.owner].bf, x); if (x.token) { log(`${x.card.name} is exiled and ceases to exist.`); return; } resetObj(x); H.exile.push(x); log(`${x.card.name} is exiled.`);
    atEndStep(() => { if (H.exile.includes(x)) { pull(H.exile, x); resetObj(x); putOntoBattlefield(H, x, true); log(`${x.card.name} returns to the battlefield.`); } }, src.card.name);
};
CMD.cb_glorious = async function (P, e, t, src) {
    if (!onBf(src.uid)) return; const pool = P.bf.filter(x => isCreature(x) && !hasType(x, 'Angel')); let pick = pool;
    if (otcHuman(P) && pool.length) { pick = []; for (;;) { const l = pool.filter(x => !pick.includes(x)); if (!l.length) break; const c = await pickCard(P, l, `${src.card.name}: exile a non-Angel creature you control until it leaves (cancel when done)`, { optional: true }); if (!c) break; pick.push(c); } }
    else pick = [];
    pick.forEach(x => { if (x.token) { pull(P.bf, x); return; } pull(P.bf, x); resetObj(x); x.cbGloriousBy = src.uid; P.exile.push(x); log(`${x.card.name} is exiled until ${src.card.name} leaves the battlefield.`); });
};
{
    const sb = sba;
    sba = function () {
        const r = sb.apply(this, arguments);
        try { if (G) allPerms().filter(x => x.cbAkroan !== undefined && !onBf(x.cbAkroan)).forEach(x => { const H = G.players[x.realOwner ?? x.owner]; pull(G.players[x.owner].bf, x); x.owner = H.i; delete x.realOwner; delete x.cbAkroan; H.bf.push(x); x.sick = true; log(`${x.card.name} returns to ${H.name}'s control.`); }); } catch (er) { }
        try { if (G) G.players.forEach(P => P.exile.filter(x => x.cbGloriousBy !== undefined && !onBf(x.cbGloriousBy)).forEach(x => { pull(P.exile, x); delete x.cbGloriousBy; resetObj(x); putOntoBattlefield(P, x, true); log(`${x.card.name} returns to the battlefield.`); })); } catch (er) { }
        return r;
    };
}
CMD.cb_whiteclay = function (P, e, t, src) { const l = P.gy.filter(c => Rx(c).kind === 'creature' && (c.card.cmc || 0) <= 3); const c = ltPre('cb_whiteclay'); if (c && P.gy.includes(c)) reanimateFrom(P, P, c); };
ncPre('cb_whiteclay', P => P.gy.filter(c => Rx(c).kind === 'creature' && (c.card.cmc || 0) <= 3), s => `${s.card.name}: target creature card with mana value 3 or less from your graveyard`, { rank: (a, b) => (b.card.cmc || 0) - (a.card.cmc || 0) });
CMD.cb_solemnRecruit = function (P, e, t, src) { if (onBf(src.uid)) putCounters(src, 1, P); };
CMD.cb_squadEnter = function (P, e, t, src) { const n = cbParty(P); for (let i = 0; i < n; i++) otcMakeTok(P, otcTokCard('Kor Warrior', 'Creature \u2014 Kor Warrior', 1, 1, ['W'], '')); };
CMD.cb_squadCombat = function (P, e, t, src) { P.bf.filter(isCreature).forEach(x => { x.tp += 1; x.tkw.push('indestructible'); }); };
CMD.cb_lich = function (P, e, t, src) { const x = G.ctxObj; const X = x && cbDefenderOf(x); if (X && !X.out) { X.life -= 1; log(`${X.name} loses 1 life.`); fire('loseLife', { P: X, n: 1 }); } };
CMD.cb_malakir = function (P, e, t, src) { const n = cbParty(P); foes(P).forEach(X => { X.life -= n; fire('loseLife', { P: X, n }); }); P.life += n; log(`${P.name} gains ${n} life; each opponent loses ${n}.`); };
{ const co = costOf; costOf = function (P, o) { const c = co.apply(this, arguments); if (!G || !o || !o.card || typeof c.generic !== 'number') return c; const R0 = Rx(o); if (R0.cbThwartCost) c.generic = Math.max(0, c.generic - cbParty(P)); if (R0.cbChangelingCost) { const ty = new Set(); P.bf.filter(isCreature).forEach(x => { if (has(x, 'changeling') || hasType(x, 'Changeling')) { for (let i = 0; i < 5; i++) ty.add('ch' + i); } (x.card.type.split('\u2014')[1] || '').trim().split(/\s+/).filter(Boolean).forEach(t => ty.add(t)); }); c.generic = Math.max(0, c.generic - Math.min(5, ty.size)); } return c; }; }
cbPreMany('cb_thwart', P => P.gy.filter(c => Rx(c).kind === 'creature'), 2, s => `${s.card.name}: target creature card, then up to one Cleric, Rogue, Warrior or Wizard creature card`, cbBest);
PRE_CMD.cb_thwart = async (P, src) => { const l = P.gy.filter(c => Rx(c).kind === 'creature'); const a = l.length ? await pickCard(P, l, `${src.card.name}: target creature card from your graveyard`, { required: true }) : null; const l2 = P.gy.filter(c => c !== a && Rx(c).kind === 'creature' && CB_ROLES.some(r => hasType(c, r))); const b = l2.length ? await pickCard(P, l2, `${src.card.name}: up to one target Cleric, Rogue, Warrior, or Wizard creature card`, { optional: true }) : null; return [a, b].filter(Boolean); };
AI_PRE.cb_thwart = P => { const l = P.gy.filter(c => Rx(c).kind === 'creature').sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0)); const a = l[0]; const b = l.filter(c => c !== a && CB_ROLES.some(r => hasType(c, r)))[0]; return [a, b].filter(Boolean); };
CMD.cb_thwart = function (P, e, t, src) { (ltPre('cb_thwart') || []).filter(c => P.gy.includes(c)).forEach(c => reanimateFrom(P, P, c)); };
CMD.cb_firja2 = function (P, e, t, src) { P.bf.filter(x => isCreature(x) && hasType(x, 'Angel')).forEach(x => { const a = parseActivated('{0}: Draw a card.', Rx(x)); a.cost = { tap: true, mana: parseCost('') }; a.effects = [{ t: 'cmd', id: 'cb_firjaKill', target: 'creature', filter: 'cbPowLess' }]; a.text = `{T}: Destroy target creature with power less than ${x.card.name}'s power.`; x.cbGrant = { turn: G.turn, acts: [a] }; log(`${x.card.name} gains "{T}: Destroy target creature with power less than its power" until end of turn.`); }); };
CMD.cb_firjaKill = function (P, e, t, src) { const x = t && t.o; if (x && onBf(x.uid) && pow(x) < pow(src)) dieOrLeave(x, 'gy'); };
{ const vt = validTargets; validTargets = function (P, e, src) { const l = vt.apply(this, arguments); if (e && e.filter === 'cbPowLess') return l.filter(v => v.o && src && pow(v.o) < pow(src)); return l; }; }
CMD.cb_firja3 = function (P, e, t, src) { P.bf.filter(x => isCreature(x) && hasType(x, 'Angel')).forEach(x => { x.tkw.push('double strike'); }); };
// ---- Starlit Sanctum ----
{
    const act = activate;
    activate = function (P, o, a) { const hit = a && a.effects && a.effects.some(e => e && (e.id === 'cb_sanctumLife' || e.id === 'cb_sanctumDrain')); if (!hit) return act.apply(this, arguments); G.cbSanctum = { len0: G.stack.length, a }; const pr = act.apply(this, arguments); Promise.resolve(pr).finally(() => { G.cbSanctum = null; }); return pr; };
    const st = settle;
    settle = function () {
        const c = G && G.cbSanctum;
        if (c && !c.done && G.stack.length > c.len0) { const it = G.stack[G.stack.length - 1]; if (it && it.ability) { c.done = true; it.multi = { ...(it.multi || { pre: [], list: [] }), cmd: { ...((it.multi && it.multi.cmd) || {}), cb_sanctumTou: G.lastSacTou || 0, cb_sanctumPow: G.lastSacPow || 0 } }; } }
        return st.apply(this, arguments);
    };
}
CMD.cb_sanctumLife = function (P, e, t, src) { const s = slPre('cb_sanctumTou'); const n = s ? s.v : 0; if (n > 0) { P.life += n; log(`${P.name} gains ${n} life.`); } };
cbPrePlayer('cb_sanctumDrain', P => G.players.filter(x => !x.out), s => `${s.card.name}: target player loses life`, (a, b) => a.life - b.life);
AI_PRE.cb_sanctumDrain = P => foes(P).sort((a, b) => a.life - b.life)[0];
CMD.cb_sanctumDrain = function (P, e, t, src) { const X = ltLive(ltPre('cb_sanctumDrain')); const s = slPre('cb_sanctumPow'); const n = s ? s.v : 0; if (X && n > 0) { X.life -= n; log(`${X.name} loses ${n} life.`); fire('loseLife', { P: X, n }); } };
// ---- Burakos, Harper Recruiter, Seasoned Dungeoneer, Stick Together ----
CMD.cb_burakos = function (P, e, t, src) { const n = cbParty(P); const X = cbDefenderOf(src); if (X && !X.out) { X.life -= n; fire('loseLife', { P: X, n }); log(`${X.name} loses ${n} life.`); } for (let i = 0; i < n; i++) applyEffect(P, { t: 'artToken', n: 1, kind: 'treasure' }, null, src); };
CMD.cb_harper = async function (P, e, t, src) {
    const top = []; for (let i = 0; i < 4 && P.library.length; i++) top.push(P.library.pop()); const got = [];
    for (const r of CB_ROLES) { const l = top.filter(c => !got.includes(c) && hasType(c, r) && Rx(c).kind === 'creature'); if (!l.length) continue; const c = otcHuman(P) ? await pickCard(P, l, `${src.card.name}: you may reveal a ${r} card and put it into your hand`, { optional: true }) : l[0]; if (c) got.push(c); }
    got.forEach(c => { P.hand.push(c); log(`${P.name} reveals ${c.card.name} and puts it into their hand.`); });
    shuffle(top.filter(c => !got.includes(c))).forEach(c => P.library.unshift(c));
};
ncPre('cb_seasoned', P => P.bf.filter(x => isCreature(x) && (G.attackers || []).includes(x.uid) && CB_ROLES.some(r => hasType(x, r))), s => `${s.card.name}: target attacking Cleric, Rogue, Warrior, or Wizard`, { rank: cbBest });
CMD.cb_seasoned = async function (P, e, t, src) { const x = ltLive(ltPre('cb_seasoned')); if (!x) return; x.tkw.push('pro:creatures'); log(`${x.card.name} gains protection from creatures until end of turn.`); await applyEffect(P, { t: 'explore' }, { o: x }, src); };
CMD.cb_stickTogether = async function (P, e, t, src) {
    for (const X of G.players.filter(y => !y.out)) {
        const cr = X.bf.filter(isCreature); let keep = [];
        const slots = CB_ROLES.map(() => null);
        if (otcHuman(X)) { for (const r of CB_ROLES) { const l = cr.filter(c => !keep.includes(c) && hasType(c, r)); if (!l.length) continue; const c = await pickCard(X, l, `${src.card.name}: choose your ${r} for the party (cancel for none)`, { optional: true }); if (c) keep.push(c); } }
        else { for (const r of CB_ROLES) { const c = cr.filter(c2 => !keep.includes(c2) && hasType(c2, r)).sort(cbBest)[0]; if (c) keep.push(c); } }
        cr.filter(c => !keep.includes(c)).forEach(c => { fire('sacrificed', { o: c }); dieOrLeave(c, 'gy'); });
    }
};
// ---- Deep Gnome Terramancer, Aven Mindcensor, Solemn Doomguide ----
{
    const pl = playLand;
    playLand = function (P, o) { G.cbPlaying = o; const pr = pl.apply(this, arguments); Promise.resolve(pr).finally(() => { G.cbPlaying = null; }); return pr; };
    const fr = fire;
    fire = function (ev, ctx) {
        const r = fr.apply(this, arguments);
        try { if (G && ev === 'landfall' && ctx && ctx.o && G.cbPlaying !== ctx.o) allPerms().filter(b => Rx(b).cbMold && !lostAbilities(b) && b.owner !== ctx.o.owner && G.players[b.owner].cbMoldTurn !== G.turn).forEach(b => { G.players[b.owner].cbMoldTurn = G.turn; (G.trigQ = G.trigQ || []).push({ P: G.players[b.owner], o: b, effects: [cmd('cb_mold')] }); }); } catch (er) { }
        return r;
    };
}
CMD.cb_mold = async function (P, e, t, src) { if (otcHuman(P) && !(await askYes(P, `${src.card.name}: search your library for a Plains card?`, { card: src.card, yes: 'Search', no: 'No' }))) return; const c = await dcSearch(P, x => /\bPlains\b/.test(x.card.type), `${src.card.name}: choose a Plains card`, { optional: true }); if (c) { resetObj(c); c.tapped = true; putOntoBattlefield(P, c, true); c.tapped = true; } };
{
    const pk = pickCard;
    pickCard = function (P, list, title, opts) {
        try {
            if (G && Array.isArray(list) && list.length && list.every(c => P.library.includes(c)) && allPerms().some(b => Rx(b).cbMindcensor && !lostAbilities(b) && b.owner !== P.i)) {
                const lib = P.library; const top = lib.slice(-list.length); const contiguous = list.length < lib.length && list.every(c => top.includes(c)) ;
                if (!contiguous) { const t4 = lib.slice(-4); list = list.filter(c => t4.includes(c)); if (!list.length) return Promise.resolve(null); }
            }
        } catch (er) { }
        return pk.call(this, P, list, title, opts);
    };
}
// ---- creatures that must attack: Rowan's +2, the Pirate token, Angler Turtle, The Akroan War II ----
{
    const fa = forcedAttack;
    forcedAttack = function (o) {
        if (fa.apply(this, arguments)) return true;
        if (!G || !o || !isCreature(o)) return false;
        if (G.players[o.owner] && G.players[o.owner].cbMustAtk === G.turn) return true;
        if (G.players[o.owner] && G.players[o.owner].cbAkroan > G.turn) return true;
        return allPerms().some(b => !lostAbilities(b) && ((Rx(b).cbMyAttack && b.owner === o.owner) || (Rx(b).cbOppAttack && b.owner !== o.owner)));
    };
}

// ---- Nalia de'Arnise, Haunted One, Solemn Doomguide, Multiclass Baldric ----
{
    const tc = topCastOk;
    topCastOk = function (P, o) { if (tc.apply(this, arguments)) return true; return !!o && P.library[P.library.length - 1] === o && Rx(o).kind === 'creature' && CB_ROLES.some(r => hasType(o, r)) && P.bf.some(b => Rx(b).cbNaliaTop && !lostAbilities(b)); };
    const sb = sba;
    sba = function () {
        const r = sb.apply(this, arguments);
        try { if (G) G.players.forEach(P => { if (P.out || !P.bf.some(b => Rx(b).cbHauntedOne && !lostAbilities(b))) return; P.bf.filter(c => c.isCommander && isCreature(c)).forEach(c => { if (c.tapped && c.cbWasTapped === false) (G.trigQ = G.trigQ || []).push({ P, o: c, effects: [cmd('cb_hauntedPump')] }); c.cbWasTapped = !!c.tapped; }); }); } catch (er) { }
        return r;
    };
    const ac = actsOf;
    actsOf = function (o) {
        const base = ac.apply(this, arguments);
        if (G && o && o.card && Rx(o).kind === 'creature' && !o.isCommander && CB_ROLES.some(r => hasType(o, r))) {
            const P = G.players[o.owner];
            if (P && P.gy.includes(o) && P.bf.some(b => Rx(b).cbDoomguide && !lostAbilities(b)) && !(Rx(o).gyActs || []).some(a => /Unearth/.test(a.text || ''))) return base.concat([{ cost: { mana: parseCost('{1}{B}'), tap: false }, effects: [{ t: 'unearth' }], text: 'Unearth {1}{B}', sorcery: true, gy: true }]);
        }
        return base;
    };
    const sbf = staticBuffs;
    staticBuffs = function (o) {
        const b = sbf.apply(this, arguments);
        if (G && o && o.card && isCreature(o)) allPerms().filter(q => q.attachedTo === o.uid && Rx(q).cbBaldric1 && !lostAbilities(q)).forEach(q => { const P = G.players[q.owner]; [['Cleric', 'lifelink'], ['Rogue', 'deathtouch'], ['Warrior', 'haste'], ['Wizard', 'flying']].forEach(([ty, kw]) => { if (P.bf.some(x => isCreature(x) && hasType(x, ty)) && !b.kw.includes(kw)) b.kw.push(kw); }); });
        return b;
    };
    const dm = damage;
    damage = function (target, n, src) { if (G && target && target.card && isCreature(target) && n > 0 && allPerms().some(q => q.attachedTo === target.uid && Rx(q).cbBaldric2 && !lostAbilities(q) && cbParty(G.players[q.owner]) >= 4)) { log(`The damage to ${target.card.name} is prevented (Multiclass Baldric).`); return 0; } return dm.apply(this, arguments); };
}
CMD.cb_hauntedPump = function (P, e, t, src) { if (!onBf(src.uid)) return; P.bf.filter(x => isCreature(x) && (x === src || (src.card.type.split('\u2014')[1] || '').trim().split(/\s+/).filter(Boolean).some(ty => hasType(x, ty)))).forEach(x => { x.tp += 2; x.tkw.push('undying'); }); };
