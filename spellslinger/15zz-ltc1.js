// Spellslinger Duels - The Lord of the Rings: Tales of Middle-earth Commander decks (LTC), 2026-12-24. CMD ids start with lt_. Rules pack: rules/ltc1.js. Test: tests/suites/ltc1.js.
// Uses helpers from 15zz-otc1.js (otcHuman, otcTokCard, otcMakeTok), 15zz-mkc1.js (mkPlayerPick), 15g-votes.js (voteOrder, voteCount, voteWatchers, likesCaster) and 15w-sixlists.js (slRingTempts).
const ltElfTok = () => otcTokCard('Elf Warrior', 'Token Creature — Elf Warrior', 1, 1, ['G'], '');
const ltHumanTok = () => otcTokCard('Human', 'Token Creature — Human', 1, 1, ['W'], '');
const ltWraithTok = () => otcTokCard('Wraith', 'Token Creature — Wraith', 3, 3, ['B'], 'Menace');
const ltBearer = P => (P.slRing && P.slRing.bearer ? onBf(P.slRing.bearer) : null);
const ltRight = P => { const live = G.players.filter(X => !X.out); const i = live.indexOf(P); return live.length < 2 ? null : live[(i - 1 + live.length) % live.length]; };
const ltTypes = c => (c.card.type.split(' — ')[0] || '').split(' ').filter(w => w && !/^(Legendary|Basic|Snow|World|Token)$/.test(w));
const ltFoeCreature = P => allPerms().filter(x => isCreature(x) && x.owner !== P.i && !has(x, 'shroud') && !has(x, 'hexproof') && !protFrom(x, null)).sort((a, b) => creatureValue(b) - creatureValue(a));
const ltExiledWith = src => G.players.flatMap(X => X.exile.filter(c => c.ltShelob === src.uid));
const ltFromHand = async (X, pool, title) => { if (!pool.length) return null; if (!otcHuman(X)) return pool.slice().sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0]; return (await pickCard(X, pool, title, { optional: true })) || null; };
// -------- the Ring: count the times it has tempted a player --------
{
    const rt = slRingTempts;
    slRingTempts = async function (P) { await rt.apply(this, arguments); if (P.slRing) P.slRing.n = (P.slRing.n || 0) + 1; };
}
// -------- votes: every player in turn order (secretly, if asked); the vote is shown once everyone has chosen --------
async function ltVote(P, src, title, labels, aiChoice, secret) {
    const counts = labels.map(() => 0), cast = [];
    for (const X of voteOrder(P)) {
        for (let k = 0, n = voteCount(X); k < n; k++) {
            const idx = (!otcHuman(X)) ? aiChoice(X) : await askMode(X, `${title}: ${secret ? 'secretly ' : ''}vote`, labels);
            counts[idx]++; cast.push({ X, idx });
            if (!secret) log(`\u{1F5F3}️ ${X.name} ${you(X) ? 'vote' : 'votes'} for ${labels[idx]}.`);
        }
    }
    if (secret) { log(`\u{1F5F3}️ The votes are revealed:`); cast.forEach(c => log(`\u{1F5F3}️ ${c.X.name} ${you(c.X) ? 'voted' : 'voted'} for ${labels[c.idx]}.`)); }
    log(`\u{1F5F3}️ ${title}: ${labels.map((l, i) => `${l} ${counts[i]}`).join(', ')}.`);
    voteWatchers(cast.map(c => ({ X: c.X, idx: c.idx })));
    return { counts, cast };
}
Object.assign(VOTE_DEFS, {
    galadriel: { name: 'Galadriel, Elven-Queen', options: [{ key: 'dominion', label: 'Dominion', desc: 'the Ring tempts the caster, then a +1/+1 counter on their Ring-bearer' }, { key: 'guidance', label: 'Guidance', desc: 'the caster draws a card' }], value: (k, X, caster) => forCaster(k === 'dominion' ? 5 : 3, X, caster) }
});
{
    const vw = voteWatchers;
    voteWatchers = function (cast) {
        vw.apply(this, arguments);
        permsBy('ltErestor', x => !!Rx(x).ltErestor && !lostAbilities(x)).forEach(E => {
            const K = ctrl(E); if (!K || K.out) return;
            const mine = new Set(cast.filter(c => c.X === K).map(c => c.idx));
            let dis = 0;
            foes(K).forEach(F => {
                const theirs = cast.filter(c => c.X === F);
                if (theirs.some(c => mine.has(c.idx))) { makeArtifactToken(F, 'treasure'); log(`${E.card.name}: ${F.name} creates a Treasure token.`); }
                if (theirs.some(c => !mine.has(c.idx))) dis++;
            });
            log(`${E.card.name}: ${dis} opponent${dis === 1 ? '' : 's'} voted for a choice ${K.name} didn't.`);
            (async () => { if (dis > 0) await resolveEffects(K, [{ t: 'scry', n: dis }], null, E); drawCards(K, 1); })();
        });
    };
}
// -------- trackers --------
{
    const f0 = fire;
    fire = function (ev, ctx) {
        if (G && ctx) {
            if (ev === 'enters' && ctx.o && ctx.o.card && G.players[ctx.o.owner]) {
                const P = G.players[ctx.o.owner];
                if (isCreature(ctx.o) && hasType(ctx.o, 'Elf')) { P.ltElf = P.ltElf && P.ltElf.turn === G.turn ? P.ltElf : { turn: G.turn, uids: [] }; P.ltElf.uids.push(ctx.o.uid); }
                if (hasType(ctx.o, 'Food')) P.ltFoodTurn = G.turn;
                if (isCreature(ctx.o) && hasType(ctx.o, 'Human') && !ctx.o.ltDearlyDone) { ctx.o.ltDearlyDone = true; const k = P.gy.filter(x => Rx(x).ltDearly).length; if (k) { addEtbCounters(ctx.o, k); log(`${ctx.o.card.name} enters with ${k} additional +1/+1 counter${k === 1 ? '' : 's'} (Dearly Departed).`); } }
            }
            if (ev === 'playerDamaged' && ctx.P && ctx.n > 0) {
                ctx.P.ltDmg = ctx.P.ltDmg && ctx.P.ltDmg.turn === G.turn ? ctx.P.ltDmg : { turn: G.turn, n: 0 }; ctx.P.ltDmg.n += ctx.n;
                if (G.inCombatDamage && ctx.src && ctx.src.card && ctx.src.card.name === 'Gollum, Obsessed Stalker') { ctx.P.ltGollum = ctx.P.ltGollum || {}; ctx.P.ltGollum[ctx.src.owner] = true; }
            }
            if (ev === 'cast' && ctx.o && ctx.P && Rx(ctx.o).ltSauron && ctx.P.i === ctx.o.owner) (G.trigQ = G.trigQ || []).push({ P: ctx.P, o: ctx.o, effects: [cmd('lt_sauron')] });
            if (ev === 'attacks' && ctx.list) ctx.list.forEach(a => {
                const s = ltNoAtk(a); if (!s.size) return; const X = ctrl(a); if (!X) return;
                const at = a.atkTo !== undefined ? a.atkTo : G.defender; if (!s.has(at)) return;
                const other = foes(X).filter(F => !s.has(F.i)).sort((p, q) => p.life - q.life)[0];
                if (other) { a.atkTo = other.i; log(`${a.card.name} can't attack ${G.players[at].name}: it attacks ${other.name} instead.`); }
            });
        }
        return f0.apply(this, arguments);
    };
}
// -------- creatures that can't attack certain players (Fealty to the Realm, Call for Aid, Champions of Minas Tirith, Elrond's captured creatures) --------
function ltNoAtk(o) {
    const s = new Set(); if (!G || !o || !o.card) return s;
    attachmentsOf(o.uid).forEach(a => { if (Rx(a).ltFealtyAtk && !lostAbilities(a)) s.add(a.owner); });
    if (o.ltNoAtkOwner !== undefined) s.add(o.ltNoAtkOwner);
    if (G.ltNoAtkP && G.ltNoAtkP.turn === G.turn && G.ltNoAtkP.by === o.owner) s.add(G.ltNoAtkP.target);
    if (G.ltChampNoAtk && G.ltChampNoAtk.turn === G.turn && G.ltChampNoAtk.attacker === o.owner) G.ltChampNoAtk.targets.forEach(i => s.add(i));
    return s;
}
{
    const bA = cmdCantAttack;
    cmdCantAttack = function (o) {
        if (bA.apply(this, arguments)) return true;
        const s = ltNoAtk(o); if (!s.size) return false; const X = ctrl(o); return !!X && foes(X).every(F => s.has(F.i));
    };
    const fa = forcedAttack;
    forcedAttack = function (o) { if (G && o && o.card && isCreature(o) && attachmentsOf(o.uid).some(a => Rx(a).ltFealtyAtk && !lostAbilities(a))) return true; return fa.apply(this, arguments); };
    // The monarch controls the enchanted creature (Fealty to the Realm)
    const sb = sba;
    sba = function () {
        const r = sb.apply(this, arguments);
        if (G && !G.over && G.players) {
            allPerms().filter(o => isCreature(o)).forEach(o => {
                const aur = attachmentsOf(o.uid).find(a => Rx(a).ltFealty && !lostAbilities(a));
                const M = G.monarch != null ? G.players[G.monarch] : null;
                if (aur && M && !M.out && o.owner !== M.i) { if (giveControl(o, M)) o.ltFealtyHeld = true; }
                else if (o.ltFealtyHeld && !(aur && M && !M.out)) {
                    o.ltFealtyHeld = false;
                    if (o.realOwner !== undefined) { pull(G.players[o.owner].bf, o); o.owner = o.realOwner; delete o.realOwner; G.players[o.owner].bf.push(o); permVer++; log(`${G.players[o.owner].name} regains control of ${o.card.name}.`); }
                }
            });
        }
        return r;
    };
}
// -------- statics, costs, protection, base power --------
{
    const ht = hasType;
    hasType = function (o, type) {
        if (G && o && o.card && type === 'Treefolk' && attachmentsOf(o.uid).some(a => Rx(a).ltLignify && !lostAbilities(a))) return true;
        return ht.apply(this, arguments);
    };
    const sbf = staticBuffs;
    staticBuffs = function (o) {
        const b = sbf.apply(this, arguments);
        if (!G || !o || !o.card || !isCreature(o)) return b;
        permsBy('ltUnity', x => !!Rx(x).ltUnity && !lostAbilities(x)).filter(x => x.owner === o.owner).forEach(x => { const n = x.ctr.unity || 0; b.p += n; b.q += n; });
        if ((hasType(o, 'Goblin') || hasType(o, 'Orc')) && permsBy('ltWardOrcs', x => !!Rx(x).ltWardOrcs && !lostAbilities(x)).some(x => x.owner === o.owner) && !b.kw.some(k => /^ward:/.test(k))) b.kw.push('ward:2');
        return b;
    };
    const bp = basePT;
    basePT = function (o, which) { if (G && o && o.ltBase9 === G.turn) return 9; return bp.apply(this, arguments); };
    const pf = protFrom;
    protFrom = function (o, src) {
        if (G && o && o.card && src && src.card && hasType(o, 'Wraith') && permsBy('ltWraithProt', x => !!Rx(x).ltWraithProt && !lostAbilities(x)).some(x => x.owner === o.owner)) { const S = G.players[src.owner]; if (S && S.slRing && S.slRing.bearer === src.uid) return true; }
        return pf.apply(this, arguments);
    };
    const co = costOf;
    costOf = function (P, o) {
        const c = co.apply(this, arguments);
        if (c && o && o.card && typeof c.generic === 'number') {
            const R = Rx(o);
            if (R.ltCavern) { const X = Math.max(0, ...foes(P).map(F => F.bf.filter(a => /\bArtifact\b/.test(a.card.type)).length)); if (X) return { ...c, generic: Math.max(0, c.generic - X) }; }
            if (R.ltVisions && P.gy.includes(o)) { const X = Math.max(0, ...[...P.bf, ...(P.command || [])].filter(x => x.isCommander && (x.realOwner ?? x.owner) === P.i).map(x => x.card.cmc || 0)); if (X) return { ...c, generic: Math.max(0, c.generic - X) }; }
        }
        return c;
    };
    const ac = actCost;
    actCost = function (o, a) {
        const m = ac.apply(this, arguments);
        if (!G || !o || !o.card || !hasType(o, 'Food') || typeof m.generic !== 'number') return m;
        const k = permsBy('ltFoodLess', x => !!Rx(x).ltFoodLess && !lostAbilities(x)).filter(x => x.owner === o.owner).length;
        return k ? { ...m, generic: Math.max(0, m.generic - k) } : m;
    };
    const ec = equipCost;
    equipCost = function (P, eq, c) {
        const r = ec.apply(this, arguments);
        if (G && Rx(eq).ltCrown && G.monarch === P.i && typeof r.generic === 'number') return { ...r, generic: Math.max(0, r.generic - 3) };
        return r;
    };
    const sm = stackMatches;
    stackMatches = function (it, filter) { if (filter === 'ltXSpell') return it.kind === 'spell' && /\{X\}/.test(it.o.card.cost || ''); return sm.apply(this, arguments); };
    // Notion Thief: an opponent's draw (except the first of their draw step) is skipped and its controller draws instead
    const dc = drawCards;
    drawCards = function (P, n, quiet) {
        if (G && P && !P.out && n > 0 && G.phase !== 'setup') {
            const th = permsBy('ltThief', x => !!Rx(x).ltNotionThief && !lostAbilities(x)).filter(x => x.owner !== P.i)[0];
            if (th) {
                let keep = 0;
                if (G.inDrawStep && G.active === P.i && P.ltDrawStepTurn !== G.turn) { keep = Math.min(1, n); P.ltDrawStepTurn = G.turn; }
                const skip = n - keep;
                if (skip > 0) {
                    log(`${th.card.name}: ${P.name} skips ${skip} draw${skip === 1 ? '' : 's'}; ${G.players[th.owner].name} draws instead.`);
                    const T = G.players[th.owner]; dc.call(this, T, skip, quiet);
                    return keep > 0 ? dc.call(this, P, keep, quiet) : undefined;
                }
            }
        }
        return dc.apply(this, arguments);
    };
    // Feasting Hobbit: devour Food 3
    const dv = devourChoice;
    devourChoice = async function (P, o, n) {
        if (!Rx(o).ltDevourFood) return dv.apply(this, arguments);
        let eaten = 0;
        for (let guard = 0; guard < 30; guard++) {
            const left = P.bf.filter(x => hasType(x, 'Food'));
            if (!left.length) break;
            if (!otcHuman(P)) { if (eaten >= 2 || left.length < 2) break; const x = left[0]; fire('sacrificed', { o: x }); dieOrLeave(x, 'gy'); eaten++; continue; }
            const pick = await pickCard(P, left, `${o.card.name}: sacrifice a Food to devour it (${n} counters each) - or skip`);
            if (!pick) break;
            fire('sacrificed', { o: pick }); dieOrLeave(pick, 'gy'); eaten++;
        }
        if (eaten) { const got = putCounters(o, n * eaten, P); log(`${o.card.name} devours ${eaten} Food${eaten === 1 ? '' : 's'} and gets ${got} +1/+1 counters.`); }
    };
}
COUNT_EXTRA.push([/^ltHands$/, () => o => G.players.reduce((a, X) => a + X.hand.length, 0)]);
// Summons of Saruman: its flashback exiles X cards from the graveyard, and X is that number
{
    const cs = castSpell;
    castSpell = async function (P, o) {
        if (o && o.card && Rx(o).ltSummonsFB && P.gy.includes(o) && o.ltSumX === undefined) {
            const pool = P.gy.filter(c => c !== o);
            let X = 0;
            if (pool.length) X = !otcHuman(P) ? Math.min(pool.length, 3) : await askNumber(P, `${o.card.name}: exile how many cards from your graveyard (this is X)?`, 0, pool.length, Math.min(pool.length, 3), { card: o.card });
            if (X === null || X === undefined) return false;
            const gone = (!otcHuman(P) || X >= pool.length) ? pool.slice(0, X) : (await ltPickN(P, pool, X, `${o.card.name}: exile ${X} cards from your graveyard`));
            gone.forEach(c => { pull(P.gy, c); P.exile.push(c); });
            if (gone.length) log(`${P.name} exile${you(P) ? '' : 's'} ${gone.length} card${gone.length === 1 ? '' : 's'} from ${you(P) ? 'your' : 'their'} graveyard.`);
            o.xVal = gone.length; o.ltSumX = gone.length;
        }
        return cs.apply(this, arguments);
    };
}
async function ltPickN(P, pool, n, title) { const out = []; let rest = pool.slice(); for (let k = 0; k < n && rest.length; k++) { const c = await pickCard(P, rest, `${title} (${k + 1} of ${n})`, { required: true }) || rest[0]; out.push(c); rest = rest.filter(x => x !== c); } return out; }
// -------- triggers --------
Object.assign(TRIG_FN, {
    lt_elfEntered: (o, ctx) => { const P = G.players[o.owner]; return G.active === o.owner && !!P.ltElf && P.ltElf.turn === G.turn && P.ltElf.uids.some(u => u !== o.uid); },
    lt_cast5: (o, ctx) => !!ctx.o && !!ctx.P && ctx.P.i === o.owner && (ctx.o.card.cmc || 0) >= 5,
    lt_attacksMe: (o, ctx) => (ctx.list || []).some(x => x.owner !== o.owner && attackAimedAt(x, o.owner)),
    lt_attacksOther: (o, ctx) => (ctx.list || []).length > 0 && !(ctx.list || []).some(x => attackAimedAt(x, o.owner)),
    lt_otherElfOnce: (o, ctx) => { if (!ctx.o || ctx.o === o || ctx.o.owner !== o.owner || !isCreature(ctx.o) || !hasType(ctx.o, 'Elf') || o.ltWarTurn === G.turn) return false; o.ltWarTurn = G.turn; return true; },
    lt_frodoAttack: (o, ctx) => (ctx.list || []).includes(o) && G.players[o.owner].gainedTurn === G.turn && (G.players[o.owner].gainedAmt || 0) >= 3,
    lt_gwaihirEnd: (o, ctx) => G.players[o.owner].gainedTurn === G.turn && (G.players[o.owner].gainedAmt || 0) >= 3,
    lt_selfLeaves: (o, ctx) => ctx.o === o,
    lt_myEndLeft: (o, ctx) => G.active === o.owner && G.players[o.owner].mcLeftTurn === G.turn,
    lt_castNoncreature: (o, ctx) => !!ctx.o && !!ctx.P && ctx.P.i === o.owner && !/\bCreature\b/.test(ctx.o.card.type),
    lt_castInstSorc: (o, ctx) => !!ctx.o && !!ctx.P && ctx.P.i === o.owner && /\b(Instant|Sorcery)\b/.test(ctx.o.card.type),
    lt_oppCmdrDies: (o, ctx) => !!ctx.o && !!ctx.o.isCommander && ctx.o.owner !== o.owner,
    lt_oppNontokenDies: (o, ctx) => !!ctx.o && ctx.o.owner !== o.owner && !ctx.o.token && isCreature(ctx.o),
    lt_selfOrHumanEnters: (o, ctx) => !!ctx.o && (ctx.o === o || (ctx.o.owner === o.owner && isCreature(ctx.o) && hasType(ctx.o, 'Human'))),
    lt_cmdrHits: (o, ctx) => !!ctx.src && !!ctx.src.isCommander && ctx.src.owner === o.owner && G.monarch == null,
    lt_monarchEnd: (o, ctx) => G.monarch != null && G.monarch === G.active,
    lt_legendEnters: (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && isCreature(ctx.o) && /Legendary/.test(ctx.o.card.type) && G.monarch == null
});
// -------- picks made as a spell is cast, an ability is activated or a trigger goes on the stack --------
Object.assign(PRE_CMD, {
    async lt_windswift(P, src) {
        const mine = P.bf.filter(x => isCreature(x) && !has(x, 'shroud')), theirs = allPerms().filter(x => isCreature(x) && x.owner !== P.i && !has(x, 'shroud') && !has(x, 'hexproof') && !protFrom(x, src));
        if (!mine.length || !theirs.length) return false;
        const a = await pickCard(P, mine, `${src.card.name}: choose a creature you control`, { required: true }); if (!a) return false;
        const b = await pickCard(P, theirs, `${src.card.name}: choose a creature you don't control`, { required: true }); if (!b) return false;
        return { a, b };
    },
    async lt_trapperA(P, src) { const ls = ltAttackers(); return ls.length ? (await pickCard(P, ls, `${src.card.name}: target attacking creature gets -2/-0`, { required: true })) || null : null; },
    async lt_blade(P, src) { const h = onBf(src.attachedTo); if (!h) return null; const D = G.players[(h.atkTo !== undefined ? h.atkTo : G.defender)]; const pool = D ? D.bf.filter(x => isCreature(x) && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i) && !protFrom(x, h)) : []; return pool.length ? (await pickCard(P, pool, `${src.card.name}: target creature defending player controls`, { required: true })) || null : null; },
    async lt_seeds(P, src) { const out = []; let pool = gsT(P.gy).filter(c => c !== src); for (let k = 0; k < 2 && pool.length; k++) { const c = await pickCard(P, pool, `${src.card.name}: return up to two target cards from your graveyard (${k + 1} of 2)`, { optional: true }); if (!c) break; out.push(c); pool = pool.filter(x => x !== c); } return out; },
    async lt_corsairs(P, src) { const pool = allPerms().filter(x => isCreature(x) && (hasType(x, 'Goblin') || hasType(x, 'Orc') || hasType(x, 'Pirate')) && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i)); return pool.length ? (await pickCard(P, pool, `${src.card.name}: target Goblin, Orc, or Pirate can't be blocked`, { required: true })) || null : null; },
    async lt_shelobReturn(P, src, e) { const X = e.n || 0; const pool = ltExiledWith(src).filter(c => (c.card.cmc || 0) === X); return pool.length ? (await pickCard(P, pool, `${src.card.name}: put a creature card with mana value ${X} onto the battlefield`, { required: true })) || null : null; },
    async lt_greedily(P, src) { const pool = G.players.flatMap(X => gsT(X.gy).filter(c => /\bCreature\b/.test(c.card.type))); return pool.length ? (await pickCard(P, pool, `${src.card.name}: target creature card from a graveyard`, { required: true })) || false : false; },
    async lt_darkDwellers(P, src) { const pool = gsT(P.gy).filter(c => /\b(Instant|Sorcery)\b/.test(c.card.type) && (c.card.cmc || 0) <= 3); return pool.length ? (await pickCard(P, pool, `${src.card.name}: you may cast target instant or sorcery card with mana value 3 or less`, { optional: true })) || null : null; },
    async lt_dragonSteal(P, src) { const V = G.players[src.hitTurn && src.hitTurn.players ? src.hitTurn.players[src.hitTurn.players.length - 1] : -1]; const pool = V ? V.bf.filter(x => /\bArtifact\b/.test(x.card.type) && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i)) : []; return pool.length ? (await pickCard(P, pool, `${src.card.name}: gain control of target artifact that player controls`, { required: true })) || null : null; },
    async lt_captain(P, src) { const pool = ltFoeCreature(P); return pool.length ? (await pickCard(P, pool, `${src.card.name}: tap target creature an opponent controls`, { required: true })) || null : null; },
    async lt_greyHost(P, src) { const list = G.players.filter(X => !X.out); return await mkPlayerPick(P, list, `${src.card.name}: exile target player's graveyard`); },
    async lt_guest(P, src) { const list = foes(P); return list.length ? await mkPlayerPick(P, list, `${src.card.name}: target opponent loses life`) : null; },
    async lt_knollspine(P, src) { const list = foes(P); return list.length ? await mkPlayerPick(P, list, `${src.card.name}: target opponent (cards equal to the damage dealt to them this turn)`) : null; },
    async lt_denethor(P, src) {
        const list = G.players.filter(X => !X.out); const who = await mkPlayerPick(P, list, `${src.card.name}: target player becomes the monarch`);
        const t = await chooseTarget(P, { target: 'any', good: false }, src, false);
        return { who, t };
    },
    async lt_oath(P, src) { const pool = allPerms().filter(x => isCreature(x) && hasType(x, 'Human') && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i)); return pool.length ? (await pickCard(P, pool, `${src.card.name}: up to one target Human gets an indestructible counter`, { optional: true })) || null : null; },
    async lt_callAid(P, src) { const list = foes(P).filter(F => F.bf.some(isCreature)); return list.length ? await mkPlayerPick(P, list, `${src.card.name}: gain control of all creatures target opponent controls`) : null; },
    async lt_conscripts(P, src) { const pool = allPerms().filter(x => x !== src && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i) && !protFrom(x, src)); return pool.length ? (await pickCard(P, pool, `${src.card.name}: gain control of target permanent until end of turn`, { required: true })) || null : null; },
    async lt_lostLegend(P, src) { const pool = allPerms().filter(x => !/\bLand\b/.test(x.card.type) && (/Legendary/.test(x.card.type) || /\bArtifact\b/.test(x.card.type) || /\bSaga\b/.test(x.card.type)) && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i)); return pool.length ? (await pickCard(P, pool, `${src.card.name}: target nonland historic permanent`, { required: true })) || false : false; },
    async lt_darkIV(P, src) { const out = []; for (const F of foes(P)) { const pool = F.bf.filter(x => isCreature(x) && !has(x, 'shroud') && !has(x, 'hexproof')); if (!pool.length) continue; const c = await pickCard(P, pool, `${src.card.name}: gain control of up to one target creature ${F.name} controls`, { optional: true }); if (c) out.push(c); } return out; }
});
Object.assign(AI_PRE, {
    lt_windswift: (P, src) => { const mine = P.bf.filter(isCreature).sort((a, b) => pow(b) - pow(a))[0]; const theirs = ltFoeCreature(P).filter(x => mine && pow(mine) >= tou(x) - (x.dmg || 0))[0] || ltFoeCreature(P)[0]; return mine && theirs ? { a: mine, b: theirs } : false; },
    lt_trapperA: (P, src) => ltAttackers().filter(x => x.owner !== P.i).sort((a, b) => pow(b) - pow(a))[0] || null,
    lt_blade: (P, src) => { const h = onBf(src.attachedTo); if (!h) return null; const D = G.players[(h.atkTo !== undefined ? h.atkTo : G.defender)]; return D ? D.bf.filter(x => isCreature(x) && !has(x, 'hexproof') && !has(x, 'shroud')).sort((a, b) => (pow(h) >= tou(b) ? 1 : 0) - (pow(h) >= tou(a) ? 1 : 0) || creatureValue(b) - creatureValue(a))[0] || null : null; },
    lt_seeds: (P, src) => gsT(P.gy).filter(c => c !== src).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0)).slice(0, 2),
    lt_corsairs: (P, src) => P.bf.filter(x => isCreature(x) && (hasType(x, 'Goblin') || hasType(x, 'Orc') || hasType(x, 'Pirate'))).sort((a, b) => pow(b) - pow(a))[0] || null,
    lt_shelobReturn: (P, src, e) => ltExiledWith(src).filter(c => (c.card.cmc || 0) === (e.n || 0))[0] || null,
    lt_greedily: P => G.players.flatMap(X => gsT(X.gy).filter(c => /\bCreature\b/.test(c.card.type))).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] || false,
    lt_darkDwellers: P => gsT(P.gy).filter(c => /\b(Instant|Sorcery)\b/.test(c.card.type) && (c.card.cmc || 0) <= 3).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] || null,
    lt_dragonSteal: (P, src) => { const V = G.players[src.hitTurn && src.hitTurn.players ? src.hitTurn.players[src.hitTurn.players.length - 1] : -1]; return V ? V.bf.filter(x => /\bArtifact\b/.test(x.card.type) && !has(x, 'hexproof')).sort((a, b) => permValue(b) - permValue(a))[0] || null : null; },
    lt_captain: P => ltFoeCreature(P)[0] || null,
    lt_greyHost: P => foes(P).sort((a, b) => b.gy.length - a.gy.length)[0] || P,
    lt_guest: P => foes(P).sort((a, b) => a.life - b.life)[0] || null,
    lt_knollspine: P => foes(P).sort((a, b) => ((b.ltDmg && b.ltDmg.turn === G.turn ? b.ltDmg.n : 0) - (a.ltDmg && a.ltDmg.turn === G.turn ? a.ltDmg.n : 0)))[0] || null,
    lt_denethor: P => { const F = foes(P).sort((a, b) => a.life - b.life)[0]; const me = P.life <= 8 ? P : P; const dmgT = ltFoeCreature(P)[0]; return { who: P.bf.length ? P : me, t: dmgT && creatureValue(dmgT) >= 5 ? { o: dmgT } : F ? { p: F } : null }; },
    lt_oath: P => P.bf.filter(x => isCreature(x) && hasType(x, 'Human')).sort((a, b) => pow(b) - pow(a))[0] || null,
    lt_callAid: P => foes(P).filter(F => F.bf.some(isCreature)).sort((a, b) => b.bf.filter(isCreature).reduce((s, x) => s + creatureValue(x), 0) - a.bf.filter(isCreature).reduce((s, x) => s + creatureValue(x), 0))[0] || null,
    lt_conscripts: P => allPerms().filter(x => x.owner !== P.i && !has(x, 'hexproof') && !has(x, 'shroud') && (isCreature(x) || /\bArtifact\b/.test(x.card.type))).sort((a, b) => permValue(b) - permValue(a))[0] || null,
    lt_lostLegend: P => allPerms().filter(x => x.owner !== P.i && !/\bLand\b/.test(x.card.type) && (/Legendary/.test(x.card.type) || /\bArtifact\b/.test(x.card.type) || /\bSaga\b/.test(x.card.type)) && !has(x, 'hexproof')).sort((a, b) => permValue(b) - permValue(a))[0] || false,
    lt_darkIV: P => foes(P).map(F => F.bf.filter(x => isCreature(x) && !has(x, 'hexproof')).sort((a, b) => creatureValue(b) - creatureValue(a))[0]).filter(Boolean)
});
const ltCastSpell = P => { const c = G.ctxObj; if (c && c.card && G.stack.some(it => it.kind === 'spell' && it.o === c)) return c; const it = G.stack.slice().reverse().find(x => x.kind === 'spell' && x.P === P); return it ? it.o : (c && c.card ? c : null); };
const ltAttackers = () => (G.attackers || []).map(u => onBf(u && u.uid !== undefined ? u.uid : u)).filter(Boolean);
const ltX = src => (src.xVal !== undefined ? src.xVal : (G.curX || 0)) || 0;
const ltPre = id => { const s = slPre(id); return s ? s.v : undefined; };
const ltLive = c => (c && c.uid !== undefined ? onBf(c.uid) : c);
// Lobelia's modal ability: read here because MODAL_ACT_HOOKS (rules/trekdecks.js) is declared after the rule packs run
MODAL_ACT_HOOKS.push([/^\{T\}, Sacrifice an artifact: Choose one —$/, (R, line) => { const a = parseActivated('{T}, Sacrifice an artifact: Draw a card.', R); a.cost = { ...a.cost, sacPerm: 'artifact' }; a.effects = [{ t: 'modal', modes: [[cmd('lt_lobPlay')], [cmd('lt_lobDrain')]], n: 1 }]; a.text = line; R.acts.push(a); }]);
// -------- the cards --------
Object.assign(CMD, {
    // ===== Elven Council =====
    async lt_galadriel(P, e, t, src) {
        const r = await ltVote(P, src, 'Galadriel, Elven-Queen', ['Dominion', 'Guidance'], X => (X === P || likesCaster(X, P)) ? 0 : 1, false);
        if (r.counts[0] > r.counts[1]) { await slRingTempts(P); const b = ltBearer(P); if (b) { putCounters(b, 1, P); log(`${b.card.name} (the Ring-bearer) gets a +1/+1 counter.`); } }
        else drawCards(P, 1);
    },
    async lt_gandalf(P, e, t, src) {
        const sp = ltCastSpell(P), item = sp && G.stack.find(it => it.kind === 'spell' && it.o === sp);
        let shares = false;
        for (const F of foes(P)) { const top = F.library[F.library.length - 1]; if (!top) continue; log(`${F.name} reveals ${top.card.name}.`); if (sp && ltTypes(top).some(w => ltTypes(sp).includes(w))) shares = true; }
        if (shares) { if (item) { if (['instant', 'sorcery'].includes(Rx(item.o).kind)) await copySpellItem(P, item, { retarget: true }); else { G.stack.push({ id: stackSeq++, kind: 'trigger', o: item.o, P, target: null, effects: [{ t: 'cmd', id: 'repToken' }], name: `${item.o.card.name} (copy)`, copy: true }); log(`${P.name} ${you(P) ? 'copy' : 'copies'} ${item.name}.`); } } foes(P).forEach(F => drawCards(F, 1)); } else drawCards(P, 1);
    },
    async lt_trap(P, e, t, src) {
        const pool = allPerms().filter(x => isCreature(x) && x.owner !== P.i);
        if (!pool.length) { log(`${src.card.name}: there is no creature to vote for.`); return; }
        const votes = new Map(), cast = [];
        for (const X of voteOrder(P)) for (let k = 0, n = voteCount(X); k < n; k++) {
            let pick;
            if (!otcHuman(X)) pick = pool.filter(c => c.owner !== X.i).sort((a, b) => creatureValue(b) - creatureValue(a))[0] || pool[0];
            else pick = (await pickCard(X, pool, `${src.card.name}: secretly vote for a creature ${X === P ? 'you' : P.name} doesn't control`, { required: true })) || pool[0];
            votes.set(pick, (votes.get(pick) || 0) + 1); cast.push({ X, idx: pick.uid });
        }
        log('\u{1F5F3}️ The votes are revealed:');
        cast.forEach(c => log(`\u{1F5F3}️ ${c.X.name} voted for ${[...votes.keys()].find(k => k.uid === c.idx).card.name}.`));
        votes.forEach((n, c) => { if (!onBf(c.uid)) return; c.ctr.stun = (c.ctr.stun || 0) + n; c.tapped = true; log(`${c.card.name} gets ${n} stun counter${n === 1 ? '' : 's'} and is tapped.`); });
        voteWatchers(cast);
    },
    lt_ambushFog(P, e, t, src) { G.fogNonType = { turn: G.turn, type: 'Elf' }; log('Combat damage from non-Elf creatures is prevented this turn.'); },
    async lt_windswift(P, e, t, src) {
        const v = ltPre('lt_windswift'); if (!v || !v.a || !v.b) return;
        const a = ltLive(v.a), b = ltLive(v.b); if (!a || !b) return;
        const lethal = has(a, 'deathtouch') ? 1 : Math.max(0, tou(b) - (b.dmg || 0)), before = b.dmg || 0;
        damage(b, pow(a), a);
        const dealt = Math.max(0, (b.dmg || 0) - before), excess = Math.max(0, dealt - lethal);
        for (let i = 0; i < excess; i++) otcMakeTok(P, ltElfTok());
        if (excess) log(`${excess} excess damage: ${P.name} create${you(P) ? '' : 's'} ${excess} Elf Warrior token${excess === 1 ? '' : 's'}.`);
    },
    async lt_cirdan(P, e, t, src) {
        const live = G.players.filter(X => !X.out), labels = live.map(X => X.name);
        const r = await ltVote(P, src, 'Círdan the Shipwright', labels, X => live.indexOf(X), true);
        const got = live.map(() => 0); r.cast.forEach(c => { got[c.idx]++; });
        live.forEach((X, i) => { if (got[i] > 0) drawCards(X, got[i]); });
        for (let i = 0; i < live.length; i++) {
            if (got[i] > 0) continue;
            const X = live[i], pool = X.hand.filter(c => !/\b(Instant|Sorcery)\b/.test(c.card.type));
            const c = await ltFromHand(X, pool, `${src.card.name}: you may put a permanent card from your hand onto the battlefield`);
            if (c) { putOntoBattlefield(X, c, false); if (Rx(c).etb.length) (G.trigQ = G.trigQ || []).push({ P: X, o: c, effects: Rx(c).etb }); }
        }
    },
    async lt_elrond(P, e, t, src) {
        const r = await ltVote(P, src, 'Elrond of the White Council', ['Fellowship', 'Aid'], X => {
            if (X === P || likesCaster(X, P)) return P.bf.filter(isCreature).length >= 3 ? 1 : 0;
            const mine = X.bf.filter(isCreature); const costF = mine.length ? Math.min(...mine.map(creatureValue)) : 0; const costA = P.bf.filter(isCreature).length * 1.2;
            return costF <= costA ? 0 : 1;
        }, true);
        const chosen = [];
        for (const c of r.cast.filter(c => c.idx === 0)) {
            const X = c.X, pool = X.bf.filter(isCreature).filter(x => !chosen.includes(x)); if (!pool.length) continue;
            const pick = (!otcHuman(X)) ? pool.slice().sort((a, b) => creatureValue(a) - creatureValue(b))[0] : (pool.length === 1 ? pool[0] : (await pickCard(X, pool, `${src.card.name}: choose a creature you control (${P.name} gains control of it)`, { required: true })) || pool[0]);
            chosen.push(pick);
        }
        chosen.forEach(x => { if (x.owner !== P.i && giveControl(x, P)) x.ltNoAtkOwner = x.realOwner; });
        const aid = r.cast.filter(c => c.idx === 1).length;
        if (aid) { P.bf.filter(isCreature).forEach(x => putCounters(x, aid, P)); log(`${P.name} put${you(P) ? '' : 's'} ${aid} +1/+1 counter${aid === 1 ? '' : 's'} on each creature ${you(P) ? 'you control' : 'they control'}.`); }
    },
    lt_trapperA(P, e, t, src) { const x = ltLive(ltPre('lt_trapperA')); if (!x) return; x.tp -= 2; log(`${x.card.name} gets -2/-0 until end of turn.`); },
    async lt_trapperB(P, e, t, src) {
        const A = G.players[G.active]; const list = ltAttackers().filter(x => x.owner === A.i); if (!list.length) return;
        const x = (!otcHuman(A)) ? list.sort((a, b) => pow(b) - pow(a))[0] : (list.length === 1 ? list[0] : (await pickCard(A, list, `${src.card.name}: choose an attacking creature (it gets +2/+0)`, { required: true })) || list[0]);
        x.tp += 2; log(`${x.card.name} gets +2/+0 until end of turn.`);
    },
    async lt_sail(P, e, t, src) {
        const r = await ltVote(P, src, 'Sail into the West', ['Return', 'Embark'], X => { const g = Math.min(2, X.gy.length) * 2, em = X.hand.length <= 2 ? 7 - X.hand.length : 0; return g > em ? 0 : 1; }, false);
        if (r.counts[0] > r.counts[1]) {
            for (const X of voteOrder(P)) for (let k = 0; k < 2; k++) {
                const pool = X.gy.filter(c => c !== src); if (!pool.length) break;
                const c = (!otcHuman(X)) ? pool.slice().sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] : await pickCard(X, pool, `${src.card.name}: return up to two cards from your graveyard to your hand (${k + 1} of 2)`, { optional: true });
                if (!c) break; pull(X.gy, c); X.hand.push(c); log(`${X.name} return${you(X) ? '' : 's'} ${c.card.name} to ${you(X) ? 'your' : 'their'} hand.`);
            }
            src.exileAfter = true; log(`${src.card.name} is exiled.`);
        } else {
            for (const X of voteOrder(P)) {
                const yes = (!otcHuman(X)) ? X.hand.length <= 3 : await askYes(X, `${src.card.name}: discard your hand and draw seven cards?`, { card: src.card, yes: 'Discard and draw seven', no: 'Keep my hand' });
                if (!yes) continue;
                const gone = X.hand.splice(0); X.gy.push(...gone); gone.forEach(c => { c.discardTurn = G.turn; }); if (typeof discardMark === 'function') discardMark(gone);
                drawCards(X, 7);
            }
        }
    },
    lt_songII(P, e, t, src) { makeArtifactToken(P, 'treasure'); otcMakeTok(P, otcTokCard('Bird', 'Token Creature — Bird', 2, 2, ['U'], 'Flying')); },
    lt_songIII(P, e, t, src) { P.bf.filter(x => isCreature(x) && !has(x, 'flying')).forEach(x => { x.ctr.flying = (x.ctr.flying || 0) + 1; log(`${x.card.name} gets a flying counter.`); }); },
    lt_blade(P, e, t, src) { const h = onBf(src.attachedTo), x = ltLive(ltPre('lt_blade')); if (!h || !x) return; damage(x, pow(h), h); },
    lt_warmaster(P, e, t, src) { otcMakeTok(P, ltElfTok()); },
    lt_seeds(P, e, t, src) { (ltPre('lt_seeds') || []).forEach(c => { if (gsT(P.gy).includes(c)) { pull(P.gy, c); P.hand.push(c); log(`${P.name} return${you(P) ? '' : 's'} ${c.card.name} to ${you(P) ? 'your' : 'their'} hand.`); } }); src.exileAfter = true; },
    async lt_offerTree(P, e, t, src) {
        const X = ltX(src), fs = foes(P); const F = !fs.length ? null : fs.length === 1 ? fs[0] : (!otcHuman(P)) ? fs.slice().sort((a, b) => a.bf.length - b.bf.length)[0] : await mkPlayerPick(P, fs, `${src.card.name}: choose an opponent (you and that player each create a ${X}/${X} Treefolk)`);
        [P, F].filter(Boolean).forEach(Y => otcMakeTok(Y, otcTokCard('Treefolk', 'Token Creature — Treefolk', X, X, ['G'], '')));
    },
    async lt_offerElf(P, e, t, src) {
        const X = ltX(src), fs = foes(P); const F = !fs.length ? null : fs.length === 1 ? fs[0] : (!otcHuman(P)) ? fs.slice().sort((a, b) => a.bf.length - b.bf.length)[0] : await mkPlayerPick(P, fs, `${src.card.name}: choose an opponent (you and that player each create ${X} Elf Warriors)`);
        [P, F].filter(Boolean).forEach(Y => { for (let i = 0; i < X; i++) otcMakeTok(Y, ltElfTok()); });
    },
    async lt_farsight(P, e, t, src) {
        await resolveEffects(P, [{ t: 'scry', n: 3 }], null, src);
        const top = P.library[P.library.length - 1]; if (!top || !/\bCreature\b/.test(top.card.type)) return;
        log(`${P.name} reveals ${top.card.name}.`); drawCards(P, 1);
    },
    // ===== Food and Fellowship =====
    async lt_frodo(P, e, t, src) { await slRingTempts(P); if (ltBearer(P) === src && ((P.slRing && P.slRing.n) || 0) >= 2) drawCards(P, 1); },
    lt_gwaihir(P, e, t, src) { otcMakeTok(P, otcTokCard('Bird', 'Token Creature — Bird', 3, 3, ['W'], 'Flying\nWhenever ~ attacks, target attacking creature gains flying until end of turn.')); },
    lt_gollum(P, e, t, src) { const n = lifeGainedNow(P); if (n <= 0) return; foes(P).filter(F => F.ltGollum && F.ltGollum[P.i]).forEach(F => { F.life -= n; F.lostTurn = G.turn; log(`${F.name} loses ${n} life (${src.card.name}).`); fire('loseLife', { P: F, n }); }); },
    lt_lobeliaEnter(P, e, t, src) { foes(P).forEach(F => { const c = F.library.pop(); if (!c) return; F.exile.push(c); c.ltLob = src.uid; c.faceDown = true; log(`${P.name} look${you(P) ? '' : 's'} at the top card of ${F.name}'s library and exile${you(P) ? '' : 's'} it face down.`); }); },
    async lt_lobPlay(P, e, t, src) {
        const pool = G.players.flatMap(X => X.exile.filter(c => c.ltLob === src.uid)); if (!pool.length) return;
        const c = (!otcHuman(P)) ? pool.slice().sort((a, b) => (Rx(a).kind === 'land' ? 1 : 0) - (Rx(b).kind === 'land' ? 1 : 0) || (b.card.cmc || 0) - (a.card.cmc || 0))[0] : await pickCard(P, pool, `${src.card.name}: choose a card exiled with it to play without paying its mana cost`, { required: true });
        if (!c) return; c.faceDown = false; otcGrant(P, c, { until: G.turn, free: true });
        log(`${P.name} may play ${c.card.name} without paying its mana cost this turn.`);
        if ((!otcHuman(P)) && Rx(c).kind !== 'land') await otcCastFree(P, c);
    },
    lt_lobDrain(P, e, t, src) { foes(P).forEach(F => { F.life -= 2; F.lostTurn = G.turn; fire('loseLife', { P: F, n: 2 }); }); log(`Each opponent loses 2 life.`); gainLifeFor(P, 2); },
    lt_guest(P, e, t, src) { const F = ltPre('lt_guest'); if (!F || F.out) return; const n = Math.max(0, pow(src)); F.life -= n; F.lostTurn = G.turn; log(`${F.name} loses ${n} life (${src.card.name}).`); fire('loseLife', { P: F, n }); },
    lt_entmoot(P, e, t, src) { const X = lifeGainedNow(P); for (let i = 0; i < 3; i++) { const tok = otcMakeTok(P, otcTokCard('Treefolk', 'Token Creature — Treefolk', X, X, ['G'], '')); if (tok) { tok.tapped = true; tok.ctr.reach = 1; } } log(`${P.name} create${you(P) ? '' : 's'} three tapped ${X}/${X} Treefolk tokens with reach counters.`); },
    lt_pony(P, e, t, src) {
        const at = ltAttackers(); at.forEach(x => { x.tp += 1; x.tq += 1; });
        if (P.ltFoodTurn === G.turn) at.forEach(x => { x.tapped = false; x.tp += 2; x.tq += 2; });
        log(`Attacking creatures get +${P.ltFoodTurn === G.turn ? 3 : 1}/+${P.ltFoodTurn === G.turn ? 3 : 1} until end of turn${P.ltFoodTurn === G.turn ? ' and untap' : ''}.`);
    },
    lt_pig(P, e, t, src) { const n = (G.ctxRaw && G.ctxRaw.n) || 0; if (n <= 0 || !onBf(src.uid)) return; src.ctr.ribbon = (src.ctr.ribbon || 0) + n; log(`${src.card.name} gets ${n} ribbon counter${n === 1 ? '' : 's'}.`); if (src.ctr.ribbon >= 3) { src.ctr.ribbon = 0; src.tapped = false; log(`${src.card.name} loses its ribbon counters and untaps.`); } },
    async lt_ropeLand(P, e, t, src) {
        const pool = P.library.filter(c => /\bBasic\b/.test(c.card.type) && /\bLand\b/.test(c.card.type));
        const c = pool.length ? ((!otcHuman(P)) ? pool[0] : await pickCard(P, pool, `${src.card.name}: search for a basic land card`, { required: true })) : null;
        if (c) { putOntoBattlefield(P, c, true); } libShuffle(P);
        CMD.lt_ropeGive(P, e, t, src);
    },
    lt_ropeDraw(P, e, t, src) { drawCards(P, 1); CMD.lt_ropeGive(P, e, t, src); },
    lt_ropeGive(P, e, t, src) { const R = ltRight(P); if (R && onBf(src.uid)) giveControl(src, R); },
    lt_unity(P, e, t, src) { src.ctr.unity = (src.ctr.unity || 0) + 1; log(`${src.card.name} gets a unity counter.`); },
    async lt_shirriff(P, e, t, src) {
        const toks = P.bf.filter(x => x.token); if (!toks.length) return;
        const foeC = ltFoeCreature(P);
        let sac = null;
        if (!otcHuman(P)) { if (foeC.length && creatureValue(foeC[0]) >= 4) sac = toks.slice().sort((a, b) => permValue(a) - permValue(b))[0]; }
        else if (await askYes(P, `${src.card.name}: sacrifice a token?`, { card: src.card, yes: 'Sacrifice a token', no: 'No' })) sac = toks.length === 1 ? toks[0] : (await pickCard(P, toks, `${src.card.name}: sacrifice a token`, { required: true })) || toks[0];
        if (!sac) return;
        fire('sacrificed', { o: sac }); dieOrLeave(sac, 'gy');
        const pool = ltFoeCreature(P); if (!pool.length || !onBf(src.uid)) return;
        const x = (!otcHuman(P)) ? pool[0] : (await pickCard(P, pool, `${src.card.name}: exile target creature an opponent controls until ${src.card.name} leaves the battlefield`, { required: true })) || pool[0];
        leaveBattlefield(x, 'exile'); const X = G.players[x.owner]; if (X && X.exile.includes(x)) x.exiledBy = src.uid;
        log(`${src.card.name} exiles ${x.card.name} until ${src.card.name} leaves the battlefield.`);
    },
    // ===== The Hosts of Mordor =====
    async lt_sauron(P, e, t, src) {
        await applyEffect(P, { t: 'amass', n: 5, type: 'Orc' }, null, src); doMill(P, 5);
        const pool = P.gy.filter(c => /\bCreature\b/.test(c.card.type)); if (!pool.length) return;
        const c = (!otcHuman(P)) ? pool.slice().sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] : await pickCard(P, pool, `${src.card.name}: return a creature card from your graveyard to the battlefield`, { required: true });
        if (c) reanimateFrom(P, P, c);
    },
    async lt_ringTempt(P) { await slRingTempts(P); },
    async lt_saruman(P, e, t, src) { const sp = ltCastSpell(P); await applyEffect(P, { t: 'amass', n: sp ? sp.card.cmc || 0 : 0, type: 'Orc' }, null, src); },
    lt_corsairs(P, e, t, src) { const x = ltLive(ltPre('lt_corsairs')); if (!x) return; x.lcUnblockable = G.turn; log(`${x.card.name} can't be blocked this turn.`); },
    lt_subjugate(P, e, t, src) { allPerms().filter(x => isCreature(x) && x.owner !== P.i && !x.isCommander && (x.card.cmc || 0) <= 3).forEach(x => giveControl(x, P)); },
    lt_shelobExile(P, e, t, src) { const d = G.ctxObj; if (!d) return; const H = G.players.find(X => X.gy.includes(d)); if (!H) return; pull(H.gy, d); H.exile.push(d); d.ltShelob = src.uid; log(`${src.card.name} exiles ${d.card.name}.`); },
    lt_shelobGrow(P, e, t, src) { putCounters(src, 2, P); drawCards(P, 1); },
    lt_shelobReturn(P, e, t, src) {
        const c = ltPre('lt_shelobReturn'); if (!c) return; const H = G.players.find(X => X.exile.includes(c)); if (!H) return;
        delete c.ltShelob; if (c.owner !== P.i) { c.realOwner = c.realOwner ?? c.owner; c.owner = P.i; } putOntoBattlefield(P, c, true);
    },
    lt_cavern(P, e, t, src) { const V = G.players[src.hitTurn && src.hitTurn.players ? src.hitTurn.players[src.hitTurn.players.length - 1] : -1]; if (!V) return; const n = V.bf.filter(x => /\bArtifact\b/.test(x.card.type)).length; for (let i = 0; i < n; i++) makeArtifactToken(P, 'treasure'); if (n) log(`${P.name} create${you(P) ? '' : 's'} ${n} Treasure token${n === 1 ? '' : 's'}.`); },
    async lt_balrog(P, e, t, src) {
        if (!P.gy.includes(src)) return;
        const yes = (!otcHuman(P)) ? foes(P).some(F => F.bf.some(isCreature)) : await askYes(P, `${src.card.name}: exile it? When you do, exile up to one target creature each opponent controls.`, { card: src.card, yes: 'Exile it', no: 'No' });
        if (!yes) return; pull(P.gy, src); P.exile.push(src); log(`${src.card.name} is exiled.`);
        for (const F of foes(P)) {
            const pool = F.bf.filter(x => isCreature(x) && !has(x, 'shroud') && !has(x, 'hexproof') && !protFrom(x, src)); if (!pool.length) continue;
            const x = (!otcHuman(P)) ? pool.slice().sort((a, b) => creatureValue(b) - creatureValue(a))[0] : await pickCard(P, pool, `${src.card.name}: exile up to one target creature ${F.name} controls`, { optional: true });
            if (x) leaveBattlefield(x, 'exile');
        }
    },
    lt_balrogCycle(P) { makeArtifactToken(P, 'treasure'); makeArtifactToken(P, 'treasure'); },
    async lt_wraithTempt(P) { otcMakeTok(P, ltWraithTok()); await slRingTempts(P); },
    async lt_darkIV(P, e, t, src) { (ltPre('lt_darkIV') || []).forEach(c => { const x = ltLive(c); if (x && x.owner !== P.i) pipSteal(P, x, null); }); await slRingTempts(P); },
    lt_lidless(P, e, t, src) { G.players.filter(X => !X.out).forEach(X => { const c = X.library.pop(); if (!c) return; otcGrant(P, c, { until: nextTurnOf(P) }); log(`${c.card.name} is exiled; ${P.name} may play it until the end of ${you(P) ? 'your' : 'their'} next turn.`); }); },
    lt_nazgul(P, e, t, src) { otcMakeTok(P, ltWraithTok()); const w = P.bf.filter(x => isCreature(x) && hasType(x, 'Wraith')); if (w.length >= 9) { w.forEach(x => { x.ltBase9 = G.turn; }); log('Wraiths you control have base power and toughness 9/9 until end of turn.'); } },
    async lt_scavenger(P, e, t, src) { const d = P.ltCostDiscard; P.ltCostDiscard = null; drawCards(P, 1); if (d && /\bCreature\b/.test(d.card.type)) await applyEffect(P, { t: 'amass', n: 1, type: 'Orc' }, null, src); },
    async lt_summons(P, e, t, src) {
        const X = ltX(src); await applyEffect(P, { t: 'amass', n: X, type: 'Orc' }, null, src);
        const before = new Set(P.gy); doMill(P, X); const milled = P.gy.filter(c => !before.has(c) && /\b(Instant|Sorcery)\b/.test(c.card.type) && (c.card.cmc || 0) <= X);
        if (!milled.length) return;
        const c = (!otcHuman(P)) ? milled.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] : await pickCard(P, milled, `${src.card.name}: you may cast an instant or sorcery with mana value ${X} or less from among the milled cards without paying its mana cost`, { optional: true });
        if (c) await otcCastFree(P, c);
    },
    lt_greedily(P, e, t, src) {
        const c = ltPre('lt_greedily'); if (!c) return; const H = G.players.find(X => gsT(X.gy).includes(c)); if (!H) return;
        reanimateFrom(P, H, c); const n = pow(c);
        allPerms().filter(x => isCreature(x) && x !== c).forEach(x => damage(x, n, c));
    },
    lt_dragon(P, e, t, src) { otcMakeTok(P, otcTokCard('Dragon', 'Token Creature — Dragon', 6, 6, ['B', 'R'], 'Flying\nMenace\nWhenever ~ deals combat damage to a player, gain control of target artifact that player controls.')); },
    lt_dragonSteal(P, e, t, src) { const x = ltLive(ltPre('lt_dragonSteal')); if (x && x.owner !== P.i) giveControl(x, P); },
    async lt_darkDwellers(P, e, t, src) { const c = ltPre('lt_darkDwellers'); if (!c || !gsT(P.gy).includes(c)) return; const yes = (!otcHuman(P)) ? true : await askYes(P, `${src.card.name}: cast ${c.card.name} without paying its mana cost?`, { card: c.card, yes: 'Cast it', no: 'No' }); if (yes) await otcCastFree(P, c, { exile: true }); },
    async lt_knollspine(P, e, t, src) {
        const F = ltPre('lt_knollspine'); if (!F) return; const n = F.ltDmg && F.ltDmg.turn === G.turn ? F.ltDmg.n : 0;
        const yes = (!otcHuman(P)) ? n > P.hand.length : await askYes(P, `${src.card.name}: discard your hand and draw ${n} card${n === 1 ? '' : 's'}?`, { card: src.card, yes: 'Discard and draw', no: 'No' });
        if (!yes) return; const gone = P.hand.splice(0); P.gy.push(...gone); gone.forEach(c => { c.discardTurn = G.turn; }); if (typeof discardMark === 'function') discardMark(gone);
        log(`${P.name} discard${you(P) ? '' : 's'} ${P.name === 'You' ? 'your' : 'their'} hand and draw${you(P) ? '' : 's'} ${n}.`); drawCards(P, n);
    },
    // ===== Riders of Rohan =====
    async lt_champions(P, e, t, src) {
        const A = G.players[G.active]; if (A === P || A.out || G.monarch !== P.i) return;
        const X = A.hand.length; let pay = X === 0;
        if (!pay) { const plan = planPayment(A, { ...parseCost(''), generic: X }); if (plan) { const yes = (!otcHuman(A)) ? A.bf.some(canAttackWith) : await askYes(A, `${src.card.name}: pay {${X}} so your creatures can attack ${P.name === 'You' ? 'you' : P.name} this combat?`, { card: src.card }); if (yes) { plan.forEach(s => tapSource(A, s)); log(`${A.name} ${you(A) ? 'pay' : 'pays'} {${X}}.`); pay = true; } } }
        if (pay) return;
        const cur = G.ltChampNoAtk && G.ltChampNoAtk.turn === G.turn && G.ltChampNoAtk.attacker === A.i ? G.ltChampNoAtk : { turn: G.turn, attacker: A.i, targets: [] };
        if (!cur.targets.includes(P.i)) cur.targets.push(P.i); G.ltChampNoAtk = cur;
        log(`${A.name}'s creatures can't attack ${P.name === 'You' ? 'you' : P.name} this combat.`);
    },
    lt_greyHost(P, e, t, src) { const F = ltPre('lt_greyHost'); if (!F) return; const all = F.gy.splice(0); const n = all.filter(c => /\bCreature\b/.test(c.card.type)).length; F.exile.push(...all); log(`${F.name}'s graveyard is exiled (${n} creature card${n === 1 ? '' : 's'}).`); if (n) putCounters(src, n, P); },
    lt_captain(P, e, t, src) { const x = ltLive(ltPre('lt_captain')); if (x) { x.tapped = true; log(`${x.card.name} is tapped.`); } },
    lt_monarch(P) { G.monarch = P.i; log(`${P.name} ${you(P) ? 'become' : 'becomes'} the monarch.`); },
    lt_monarchDraw(P) { const M = G.players[G.monarch]; if (M && !M.out) drawCards(M, 1); },
    lt_denethor(P, e, t, src) {
        const v = ltPre('lt_denethor'); if (!v) return;
        if (v.who) { G.monarch = v.who.i; log(`${v.who.name} ${you(v.who) ? 'become' : 'becomes'} the monarch.`); }
        const T = v.t && (v.t.o || v.t.p); if (T) damage(T, 3, src);
    },
    lt_oath(P, e, t, src) { const x = ltLive(ltPre('lt_oath')); if (x) { x.ctr.indestructible = (x.ctr.indestructible || 0) + 1; log(`${x.card.name} gets an indestructible counter.`); } CMD.lt_monarch(P); },
    lt_callAid(P, e, t, src) { const F = ltPre('lt_callAid'); if (!F) return; F.bf.filter(isCreature).forEach(x => { pipSteal(P, x, null); x.tapped = false; x.ltNoSac = G.turn; }); G.ltNoAtkP = { turn: G.turn, by: P.i, target: F.i }; log(`${P.name} can't attack ${F.name} this turn.`); },
    lt_conscripts(P, e, t, src) { const x = ltLive(ltPre('lt_conscripts')); if (!x) return; if (x.owner !== P.i) pipSteal(P, x, null); x.tapped = false; x.tkw.push('haste'); },
    lt_lostLegend(P, e, t, src) {
        const x = ltLive(ltPre('lt_lostLegend')); if (!x) return; const X = G.players[x.realOwner ?? x.owner];
        leaveBattlefield(x, 'exile'); if (x.token) return; const H = G.players.find(Y => Y.exile.includes(x)); if (H) pull(H.exile, x);
        X.library.splice(Math.max(0, X.library.length - 3), 0, x); log(`${x.card.name} is put into its owner's library fourth from the top.`);
    },
    lt_devotion(P, e, t, src) { const n = src.sx_castZone === 'gy' ? 10 : 5; for (let i = 0; i < n; i++) otcMakeTok(P, ltHumanTok()); },
    lt_revelry(P) { if (foes(P).some(F => F.hand.length > P.hand.length)) drawCards(P, 1); }
});
Object.assign(CMD_SCORE, { lt_trap: () => 5, lt_windswift: () => 6, lt_ambushFog: () => 0, lt_sail: () => 3, lt_seeds: () => 4, lt_offerTree: () => 6, lt_offerElf: () => 6, lt_farsight: () => 3, lt_subjugate: () => 8, lt_lidless: () => 5, lt_summons: () => 6, lt_greedily: () => 7, lt_dragon: () => 9, lt_callAid: () => 8, lt_devotion: () => 7, lt_lostLegend: () => 6, lt_revelry: () => 4 });
