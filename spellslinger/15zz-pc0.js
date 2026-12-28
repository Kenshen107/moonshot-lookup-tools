// Spellslinger Duels - engine pieces for Commander precon plan Round 0 (2026-12-16). Wordings: rules/pc0.js. CMD ids start with p0_.
// Cards: the Vow cycle, Soul Snare, Terastodon, Fell the Mighty, Oreskos Explorer, Heirloom Blade, Skullwinder, Tribute to the Wild,
// Orzhov Advokist, Scaretiller, Great Oak Guardian, Hex, Phyrexian Rebirth, Marshal's Anthem, Molten Slagheap, Cold-Eyed Selkie, Comet Storm,
// Bloodthirsty Blade, Naya / Bant / Sultai / Temur / Riveteers / Brokers / Maestros / Obscura Charm and Merciless Eviction.

const p0Human = P => !(P.isAI || (AUTOPLAY && !window.__PRE_FORCE));
const p0IsLand = o => /\bLand\b/.test(o.card.type);
const p0Alive = () => G.players.filter(X => !X.out);
const p0Mono = o => (o.card.colors || []).length === 1;

// ---- Filters: permanents ("p0:" strings) and cards ----
{
    const pm = permMatches;
    permMatches = function (o, f, P) {
        if (typeof f === 'string' && f.startsWith('p0:')) {
            const k = f.slice(3);
            if (k === 'monoCreature') return isCreature(o) && p0Mono(o);
            if (k === 'artCreature') return isCreature(o) && /\bArtifact\b/.test(o.card.type);
            if (k === 'attackingMe') { if (!(G.attackers || []).includes(o.uid) || o.owner === P.i) return false; const to = o.atkTo != null ? o.atkTo : G.defender; return G.players.length === 2 || to === P.i; }
            return false;
        }
        return pm.apply(this, arguments);
    };
    const cf = cardFits;
    cardFits = function (o, what) {
        if (what === 'p0:multiMv3') return !!o && !!o.card && (o.card.colors || []).length >= 2 && (o.card.cmc || 0) <= 3 && !/\b(?:Instant|Sorcery)\b/.test(o.card.type);
        return cf.apply(this, arguments);
    };
}

// ---- Vow cycle: the enchanted creature can't attack the aura's controller ----
{
    const bar = cmdBarredFrom;
    cmdBarredFrom = function (o, i) {
        if (G && i != null && o && o.uid !== undefined) {
            if (attachmentsOf(o.uid).some(a => Rx(a).p0Vow && a.owner === i && !lostAbilities(a))) return true;
            const X = G.players[o.owner];
            if (X && X.p0NoAtk && X.p0NoAtk.some(r => r.against === i && G.turn <= r.until)) return true; // Orzhov Advokist
        }
        return bar.apply(this, arguments);
    };
}

// ---- Temur Charm: creatures with power 3 or less can't block this turn ----
{
    const cb = canBlock;
    canBlock = function (b, atk) { if (G && G.p0NoBlk === G.turn && pow(b) <= 3) return false; return cb.apply(this, arguments); };
}

// ---- Hex: it can only be cast with six legal targets; Terastodon / Hex pick targets as they go on the stack ----
FR_MULTI.p0tera = {
    title: 'destroy a noncreature permanent', max: () => 3,
    pool: P => allPerms().filter(x => !isCreature(x) && slLegal(P, x)),
    ai: (P, pool) => {
        const own = pool.filter(x => x.owner === P.i && x.token && !x.isCommander && permValue(x) < 3);
        const theirs = pool.filter(x => x.owner !== P.i && !x.isCommander && permValue(x) >= 7).sort((a, b) => permValue(b) - permValue(a));
        return [...theirs, ...own];
    }
};
FR_MULTI.p0hex = {
    title: 'destroy a creature (exactly six)', max: () => 6, min: 6,
    pool: P => allPerms().filter(x => frLegalCreature(P, x)),
    ai: (P, pool) => {
        const foesC = pool.filter(x => x.owner !== P.i).sort((a, b) => creatureValue(b) - creatureValue(a));
        const mine = pool.filter(x => x.owner === P.i).sort((a, b) => creatureValue(a) - creatureValue(b));
        return [...foesC, ...mine].slice(0, 6);
    }
};
{
    const cc = canCastNow;
    canCastNow = function (P, o) {
        if (o && o.card && Rx(o).p0Hex && FR_MULTI.p0hex.pool(P).length < 6) return false; // six target creatures are needed to cast it (601.2c)
        return cc.apply(this, arguments);
    };
}
// A required pick for a list that must reach its minimum (Hex)
{
    const fc = frMultiChoose, fa = frMultiAI;
    frMultiChoose = async function (P, src, kind, x) {
        if (kind === 'p0hex' && p0Human(P)) {
            const pool = FR_MULTI.p0hex.pool(P).slice(), out = [], name = src && src.card ? src.card.name : 'Hex';
            if (pool.length < 6) return null;
            for (let k = 0; k < 6; k++) {
                const c = await pickCard(P, pool, `${name}: destroy a creature (${k + 1} of 6)`, { required: true });
                if (!c) return null; out.push(c); pool.splice(pool.indexOf(c), 1);
            }
            return { list: out };
        }
        if (kind === 'p0comet') return p0CometChoose(P, src, x);
        return fc.apply(this, arguments);
    };
    frMultiAI = function (P, src, kind, x) { if (kind === 'p0comet') return p0CometAI(P, src, x); return fa.apply(this, arguments); };
}

// Comet Storm: any target, then another for each kick; X damage to each
const p0CometTargets = P => {
    const out = [];
    G.players.filter(X => !X.out).forEach(X => out.push({ p: X, label: X === P ? 'You' : X.name, life: X.life }));
    allPerms().filter(c => (isCreature(c) || isPlaneswalker(c) || isBattle(c)) && slLegal(P, c)).forEach(c => out.push({ o: c, label: `${c.card.name} (${ctrl(c) === P ? 'yours' : ctrl(c).name}${isCreature(c) ? `, ${pow(c)}/${tou(c)}` : ''})` }));
    return out;
};
const p0CometSame = (a, b) => (a.p && b.p && a.p === b.p) || (a.o && b.o && a.o === b.o);
async function p0CometChoose(P, src, x) {
    const n = 1 + (src.kickN || 0), picked = [], name = src && src.card ? src.card.name : 'Comet Storm';
    for (let k = 0; k < n; k++) {
        const opts = p0CometTargets(P).filter(t => !picked.some(q => p0CometSame(q, t)));
        if (!opts.length) break;
        const i = await askMode(P, `${name}: choose ${k === 0 ? 'any target' : `another target (${k + 1} of ${n})`}`, opts.map(t => t.label));
        if (i === null || i === undefined || i < 0) { if (k === 0) return null; break; }
        picked.push(opts[i]);
    }
    return { list: picked.map(t => (t.p ? { p: t.p } : { o: t.o })) };
}
function p0CometAI(P, src, x) {
    const n = 1 + (src.kickN || 0), X = x || src.xVal || 0;
    const opts = p0CometTargets(P).filter(t => !(t.p && t.p === P) && !(t.o && ctrl(t.o) === P));
    const kills = opts.filter(t => t.o && tou(t.o) - t.o.dmg <= X).sort((a, b) => creatureValue(b.o) - creatureValue(a.o));
    const faces = opts.filter(t => t.p).sort((a, b) => a.life - b.life);
    const list = [...kills, ...faces].slice(0, n);
    return { list: list.map(t => (t.p ? { p: t.p } : { o: t.o })) };
}

// ---- The CMD effects ----
Object.assign(CMD, {
    // Terastodon: up to three noncreature permanents; each one put into a graveyard gives its controller a 3/3 Elephant
    async p0_terastodon(P, e, t, src) {
        const m = await frMulti(P, src, 'p0tera', 0);
        const list = (m.list || []).filter(x => onBf(x.uid) && !isCreature(x) && slLegal(P, x));
        const made = [];
        for (const x of list) { const c = ctrl(x); destroy(x, src); if (!onBf(x.uid) && (x.token || G.players[x.owner].gy.includes(x))) made.push(c); }
        for (const c of made) await applyEffect(c, { t: 'token', n: 1, p: 3, q: 3, name: 'green Elephant', kw: [] }, null, src);
    },
    // Fell the Mighty: destroy every creature with power greater than the target's
    p0_fell(P, e, t, src) {
        const x = t && t.o; if (!x || !onBf(x.uid)) return;
        const n = pow(x);
        log(`${src.card.name}: destroy all creatures with power greater than ${n}.`);
        allPerms().filter(c => isCreature(c) && pow(c) > n).forEach(c => destroy(c, src));
    },
    // Oreskos Explorer: up to X Plains cards, X = players who control more lands than you
    async p0_oreskos(P, e, t, src) {
        const mine = P.bf.filter(p0IsLand).length;
        const x = p0Alive().filter(X => X !== P && X.bf.filter(p0IsLand).length > mine).length;
        const got = [];
        for (let k = 0; k < x; k++) {
            const pool = P.library.filter(c => /\bPlains\b/.test(c.card.type) && !got.includes(c));
            if (!pool.length) break;
            const pick = await pickOwn(P, pool, `${src.card.name}: choose a Plains card (${k + 1} of up to ${x})`, { optional: true, rank: (a, b) => (/\bBasic\b/.test(b.card.type) ? 1 : 0) - (/\bBasic\b/.test(a.card.type) ? 1 : 0) });
            if (!pick) break; got.push(pick);
        }
        got.forEach(c => { pull(P.library, c); P.hand.push(c); });
        log(`${P.name} ${you(P) ? 'search' : 'searches'} ${you(P) ? 'your' : 'their'} library${got.length ? ` and ${you(P) ? 'reveal' : 'reveals'} ${got.map(c => c.card.name).join(', ')}, putting ${got.length === 1 ? 'it' : 'them'} into ${you(P) ? 'your' : 'their'} hand` : ' and finds nothing'}.`);
        libShuffle(P);
    },
    // Heirloom Blade: when the equipped creature dies, dig for a creature that shares a type
    async p0_heirloom(P, e, t, src) {
        const dead = G.ctxRaw && G.ctxRaw.o; if (!dead || !P.library.length) return;
        if (p0Human(P) && !(await askYes(P, `${src.card.name}: reveal cards until you reveal a creature that shares a creature type with ${dead.card.name}?`, { card: src.card }))) return;
        const rev = []; let hit = null;
        while (P.library.length) { const c = P.library.pop(); rev.push(c); if (/\bCreature\b/.test(c.card.type) && edShares(dead, c)) { hit = c; break; } }
        log(`${P.name} ${you(P) ? 'reveal' : 'reveals'} ${rev.map(c => c.card.name).join(', ') || 'nothing'}.`);
        if (hit) { P.hand.push(hit); rev.splice(rev.indexOf(hit), 1); log(`${hit.card.name} goes into ${you(P) ? 'your' : 'their'} hand.`); }
        shuffle(rev).forEach(c => P.library.unshift(c));
    },
    // Skullwinder: return a card, choose an opponent, that player returns a card from their graveyard
    async p0_skullwinder(P, e, t, src) {
        const pre = slPre('p0_skullwinder');
        let card = pre ? pre.v : null;
        if (!pre) card = await pickOwn(P, gsT(P.gy).slice(), `${src.card.name}: return a card from your graveyard to your hand`, { rank: (a, b) => aiKeepValue(P, b) - aiKeepValue(P, a) });
        if (!card || !gsT(P.gy).includes(card)) return;
        pull(P.gy, card); P.hand.push(card); log(`${card.card.name} returns to ${you(P) ? 'your' : `${P.name}'s`} hand.`);
        const fs = foes(P); if (!fs.length) return;
        let F = fs[0];
        if (fs.length > 1) F = p0Human(P) ? (await frPickPlayer(P, `${src.card.name}: choose an opponent`, fs)) || fs[0] : fs.slice().sort((a, b) => aiBestGy(a) - aiBestGy(b))[0];
        else if (p0Human(P)) log(`${P.name} chooses ${F.name}.`);
        if (!F.gy.length) return;
        const back = await pickOwn(F, F.gy.slice(), `${src.card.name}: return a card from your graveyard to your hand`, { rank: (a, b) => aiKeepValue(F, b) - aiKeepValue(F, a) });
        if (back) { pull(F.gy, back); F.hand.push(back); log(`${F.name} ${you(F) ? 'return' : 'returns'} ${back.card.name} to ${you(F) ? 'your' : 'their'} hand.`); }
    },
    // Tribute to the Wild: each opponent sacrifices an artifact or enchantment of their choice
    async p0_tribute(P, e, t, src) {
        for (const F of foes(P)) {
            const pool = F.bf.filter(x => /\b(?:Artifact|Enchantment)\b/.test(x.card.type));
            if (!pool.length) continue;
            const f = await chooseFrom(F, pool, `${src.card.name}: choose an artifact or enchantment to sacrifice`, false);
            if (!f) continue;
            log(`${F.name} ${you(F) ? 'sacrifice' : 'sacrifices'} ${f.card.name}.`); fire('sacrificed', { o: f }); dieOrLeave(f, 'gy');
        }
    },
    // Orzhov Advokist: every player may put two counters on a creature; those players' creatures can't attack the Advokist's controller until its next turn
    async p0_advokist(P, e, t, src) {
        const order = []; for (let k = 0; k < G.players.length; k++) { const X = G.players[(G.active + k) % G.players.length]; if (alive(X)) order.push(X); }
        for (const X of order) {
            const cs = X.bf.filter(isCreature); if (!cs.length) continue;
            let yes;
            if (!p0Human(X)) yes = X === P || cs.reduce((a, c) => a + Math.max(0, pow(c)), 0) <= P.bf.filter(isCreature).reduce((a, c) => a + Math.max(0, pow(c)), 0);
            else yes = await askYes(X, `${src.card.name}: put two +1/+1 counters on a creature you control? ${X === P ? '' : `If you do, your creatures can't attack ${P.name} until ${P.name}'s next turn.`}`, { card: src.card });
            if (!yes) continue;
            const c = await pickOwn(X, cs, `${src.card.name}: put two +1/+1 counters on a creature you control`, { rank: (a, b) => creatureValue(b) - creatureValue(a) });
            if (!c) continue;
            putCounters(c, 2, src); log(`${X.name} ${you(X) ? 'put' : 'puts'} two +1/+1 counters on ${c.card.name}.`);
            if (X !== P) { (X.p0NoAtk = (X.p0NoAtk || []).filter(r => r.until >= G.turn)).push({ against: P.i, until: nextTurnOf(P) - 1 }); log(`${X.name}'s creatures can't attack ${P.name} or their planeswalkers until ${P.name}'s next turn.`); }
        }
    },
    // Scaretiller: you may put a land card from your hand onto the battlefield tapped
    async p0_handLand(P, e, t, src) {
        const pool = P.hand.filter(p0IsLand); if (!pool.length) return;
        const pick = await pickOwn(P, pool, `${src.card.name}: put a land card from your hand onto the battlefield tapped`, { optional: true, rank: (a, b) => aiKeepValue(P, a) - aiKeepValue(P, b) });
        if (pick) putOntoBattlefield(P, pick, true);
    },
    // Great Oak Guardian: creatures target player controls get +2/+2 until end of turn; untap them
    p0_oak(P, e, t, src) {
        const pre = slPre('p0_oak');
        const X = pre && pre.v ? pre.v : P;
        if (!X || X.out) return;
        const cs = X.bf.filter(isCreature);
        cs.forEach(c => { c.tp += 2; c.tq += 2; c.tapped = false; });
        log(`Creatures ${you(X) ? 'you control' : `${X.name} controls`} get +2/+2 until end of turn and untap.`);
    },
    // Hex: destroy six target creatures
    p0_hex(P, e, t, src) {
        const m = G.curMulti || { list: [] };
        const list = (m.list || []).filter(x => onBf(x.uid) && isCreature(x) && slLegal(P, x));
        list.forEach(x => destroy(x, src));
    },
    // Phyrexian Rebirth: destroy all creatures, then an X/X Horror, X = creatures destroyed this way
    async p0_rebirth(P, e, t, src) {
        let n = 0;
        allPerms().filter(isCreature).forEach(c => { destroy(c, src); if (!onBf(c.uid)) n++; });
        await applyEffect(P, { t: 'token', n: 1, p: n, q: n, name: 'colorless Phyrexian Horror', artifact: true, kw: [] }, null, src);
    },
    // Marshal's Anthem: up to X creature cards from the graveyard return, X = times kicked
    async p0_anthem(P, e, t, src) {
        const pre = slPre('p0_anthem');
        let picks;
        if (pre) picks = pre.v || [];
        else { picks = []; const x = src.kickN || 0; for (let k = 0; k < x; k++) { const pool = gsT(P.gy).filter(c => /\bCreature\b/.test(c.card.type) && !picks.includes(c)); if (!pool.length) break; const c = await pickOwn(P, pool, `${src.card.name}: return a creature card (${k + 1} of up to ${x})`, { optional: true, rank: (a, b) => (b.card.cmc || 0) - (a.card.cmc || 0) }); if (!c) break; picks.push(c); } }
        for (const c of picks.filter(c => c && gsT(P.gy).includes(c))) reanimateFrom(P, P, c);
    },
    // Molten Slagheap: remove X storage counters, add X mana in any combination of {B} and/or {R}
    async p0_slagheap(P, e, t, src) {
        const have = (src.ctr && src.ctr.storage) || 0; if (!have) return;
        let n = have;
        if (p0Human(P)) { const v = await askNumber(P, `${src.card.name}: remove how many storage counters?`, 1, have, have, { card: src.card }); if (v === null) return; n = v; }
        let b = n;
        if (p0Human(P)) { const v = await askNumber(P, `${src.card.name}: how many of the ${n} mana is {B} (the rest is {R})?`, 0, n, Math.ceil(n / 2), { card: src.card }); if (v !== null) b = v; }
        else { const c = bestPoolColor(P, ['B', 'R']); b = c === 'B' ? n : 0; }
        src.ctr.storage -= n;
        sxPool(P, [...Array(b).fill('B'), ...Array(n - b).fill('R')]);
    },
    // Cold-Eyed Selkie: you may draw that many cards
    async p0_selkie(P, e, t, src) {
        const n = (G.ctxRaw && G.ctxRaw.n) || 0; if (n <= 0) return;
        if (p0Human(P) && !(await askYes(P, `${src.card.name}: draw ${n} card${n === 1 ? '' : 's'}?`, { card: src.card }))) return;
        if (!p0Human(P) && P.library.length <= n + 2) return;
        drawCards(P, n);
    },
    // Comet Storm: X damage to each chosen target
    async p0_comet(P, e, t, src) {
        const X = G.curX || 0; const m = G.curMulti || { list: [] };
        const list = (m.list || []).filter(x => (x.p && !x.p.out) || (x.o && onBf(x.o.uid) && slLegal(P, x.o)));
        list.forEach(x => { damage(x.p || x.o, X, src); log(`${src.card.name} deals ${X} damage to ${x.p ? x.p.name : x.o.card.name}.`); });
    },
    // ---- Charm modes ----
    // Naya Charm: return target card from a graveyard to its owner's hand
    async p0_gyAnyHand(P, e, t, src) {
        const pre = slPre('p0_gyAnyHand');
        let c = pre ? pre.v : null;
        if (!pre) { const pool = G.players.flatMap(X => X.gy); c = await pickOwn(P, pool, `${src.card.name}: return a card from a graveyard to its owner's hand`, { rank: (a, b) => (G.players[a.owner] === P ? 1 : 0) - (G.players[b.owner] === P ? 1 : 0) || aiKeepValue(P, b) - aiKeepValue(P, a) }); }
        if (!c) return;
        const X = G.players.find(y => y.gy.includes(c)); if (!X) return;
        pull(X.gy, c); G.players[c.owner].hand.push(c); log(`${c.card.name} returns to ${G.players[c.owner].name}'s hand.`);
    },
    // Naya Charm: tap all creatures target player controls
    p0_tapAllOf(P, e, t, src) {
        const X = t && t.p; if (!X) return;
        X.bf.filter(isCreature).forEach(c => { c.tapped = true; });
        log(`${X.name === 'You' ? 'Your' : `${X.name}'s`} creatures are tapped.`);
    },
    // Temur Charm: creatures with power 3 or less can't block this turn
    p0_smallNoBlock(P) { G.p0NoBlk = G.turn; log('Creatures with power 3 or less can\'t block this turn.'); },
    // Riveteers Charm: the opponent sacrifices a creature or planeswalker with the greatest mana value among those
    async p0_riveteers(P, e, t, src) {
        const V = t && t.p; if (!V || V.out) return;
        const all = V.bf.filter(x => isCreature(x) || isPlaneswalker(x)); if (!all.length) return;
        const top = Math.max(...all.map(x => x.card.cmc || 0));
        const pool = all.filter(x => (x.card.cmc || 0) === top);
        const f = pool.length === 1 ? pool[0] : await chooseFrom(V, pool, `${src.card.name}: choose which to sacrifice`, false);
        if (!f) return;
        log(`${V.name} ${you(V) ? 'sacrifice' : 'sacrifices'} ${f.card.name}.`); fire('sacrificed', { o: f }); dieOrLeave(f, 'gy');
    },
    // Riveteers Charm: exile the top three cards; you may play them until your next end step
    p0_riveteersExile(P, e, t, src) {
        const top = P.library.splice(-3).reverse();
        const until = G.active === P.i && G.phase !== 'end' ? G.turn : nextTurnOf(P);
        top.forEach(c => { c.playUntil = until; P.exile.push(c); });
        log(`${P.name} ${you(P) ? 'exile' : 'exiles'} ${top.map(c => c.card.name).join(', ') || 'nothing'} and may play ${top.length === 1 ? 'it' : 'them'} until ${you(P) ? 'your' : 'their'} next end step.`);
    },
    // Riveteers Charm: exile target player's graveyard
    p0_exileGyOf(P, e, t, src) {
        const X = t && t.p; if (!X) return;
        const n = X.gy.length; X.gy.splice(0).forEach(c => X.exile.push(c)); log(`${X.name === 'You' ? 'Your' : `${X.name}'s`} graveyard (${n} card${n === 1 ? '' : 's'}) is exiled.`);
    },
    // Brokers Charm second target comes from biteDmg; nothing extra here.
    // Maestros Charm: look at the top five; one to your hand, the rest to your graveyard
    async p0_dig5(P, e, t, src) {
        const seen = P.library.splice(-5).reverse(); if (!seen.length) return;
        log(`${P.name} ${you(P) ? 'look' : 'looks'} at the top ${seen.length} cards of ${you(P) ? 'your' : 'their'} library.`);
        const pick = await pickOwn(P, seen, `${src.card.name}: put one of these cards into your hand (the rest go to your graveyard)`, { rank: (a, b) => aiKeepValue(P, b) - aiKeepValue(P, a) });
        seen.forEach(c => { if (c === pick) P.hand.push(c); else { P.gy.push(c); } });
        log(`${P.name} ${you(P) ? 'put' : 'puts'} ${pick ? pick.card.name : 'nothing'} into ${you(P) ? 'your' : 'their'} hand and ${seen.length - (pick ? 1 : 0)} into ${you(P) ? 'your' : 'their'} graveyard.`);
    }
});
const aiBestGy = F => F.gy.reduce((a, c) => Math.max(a, aiKeepValue(F, c)), 0);

// ---- Computer: scores and targets ----
{
    // Fell the Mighty: the creature whose power cut-off kills the most net value
    const fellNet = (P, x) => allPerms().filter(c => isCreature(c) && pow(c) > pow(x)).reduce((a, c) => a + (c.owner === P.i ? -1 : 1) * creatureValue(c), 0);
    Object.assign(CMD_SCORE, {
        p0_terastodon: P => { const m = FR_MULTI.p0tera.ai(P, FR_MULTI.p0tera.pool(P)).slice(0, 3); return m.length ? 2 + m.length * 2 : 0; },
        p0_fell: P => { const best = Math.max(0, ...allPerms().filter(isCreature).map(x => fellNet(P, x))); return best >= 5 ? best : 0; },
        p0_oreskos: P => { const x = p0Alive().filter(X => X !== P && X.bf.filter(p0IsLand).length > P.bf.filter(p0IsLand).length).length; return x && P.library.some(c => /\bPlains\b/.test(c.card.type)) ? 2 + x * 2 : 1; },
        p0_skullwinder: P => (gsT(P.gy).length ? 4 : 0),
        p0_tribute: P => foes(P).reduce((a, F) => a + (F.bf.some(x => /\b(?:Artifact|Enchantment)\b/.test(x.card.type)) ? 4 : 0), 0),
        p0_oak: P => (P.bf.filter(isCreature).length >= 2 ? 4 : 1),
        p0_hex: P => { const pool = FR_MULTI.p0hex.pool(P); if (pool.length < 6) return 0; const six = FR_MULTI.p0hex.ai(P, pool); const net = six.reduce((a, c) => a + (c.owner === P.i ? -1 : 1) * creatureValue(c), 0); return net >= 8 ? net : 0; },
        p0_rebirth: P => { const cs = allPerms().filter(isCreature); const net = cs.reduce((a, c) => a + (c.owner === P.i ? -1 : 1) * creatureValue(c), 0) + cs.length; return net >= 6 ? net : 0; },
        p0_comet: P => 4,
        p0_dig5: () => 4,
        p0_gyAnyHand: P => (G.players.some(X => X.gy.length) ? 3 : 0),
        p0_tapAllOf: P => (foes(P).some(F => F.bf.some(c => isCreature(c) && !c.tapped)) ? 4 : 0),
        p0_smallNoBlock: P => (P.bf.filter(isCreature).length >= 2 ? 3 : 0),
        p0_riveteers: () => 6,
        p0_riveteersExile: () => 5,
        p0_exileGyOf: P => (foes(P).some(F => F.gy.length >= 3) ? 3 : 0),
        p0_handLand: P => (P.hand.some(p0IsLand) ? 3 : 0),
        p0_slagheap: () => 0
    });
    Object.assign(CMD_AITARGET, {
        p0_fell: (P, e, src, valid, c) => { const cand = valid.map(v => v.o).filter(Boolean); const best = cand.sort((a, b) => fellNet(P, b) - fellNet(P, a))[0]; return best ? { o: best } : null; },
        p0_tapAllOf: (P, e, src, valid, c) => ({ p: c.O }),
        p0_riveteers: (P, e, src, valid, c) => ({ p: c.O }),
        p0_exileGyOf: (P, e, src, valid, c) => ({ p: foes(P).slice().sort((a, b) => b.gy.length - a.gy.length)[0] || c.O })
    });
    // Slagheap: only when it has counters worth using
    AI_ACT_GUARDS['Molten Slagheap'] = (P, o, a) => !!a && !!a.effects && a.effects.some(e => e && e.id === 'p0_slagheap') ? ((o.ctr.storage || 0) >= 2 && P.hand.some(c => (c.card.cmc || 0) >= 4)) : true;
}

// ---- Choices made as the ability goes on the stack ----
Object.assign(PRE_CMD, {
    // Skullwinder: target card in your graveyard
    async p0_skullwinder(P, src) {
        if (!gsT(P.gy).length) return false; // no target: the ability is not put on the stack
        return await pickOwn(P, gsT(P.gy).slice(), `${src.card.name}: choose a target card in your graveyard`, { rank: (a, b) => aiKeepValue(P, b) - aiKeepValue(P, a) });
    },
    // Great Oak Guardian: target player
    async p0_oak(P, src) { const ps = p0Alive(); if (ps.length <= 1) return ps[0] || P; return (await frPickPlayer(P, `${src.card.name}: choose target player (their creatures get +2/+2 and untap)`, ps)) || P; },
    // Marshal's Anthem: up to X creature cards from your graveyard
    async p0_anthem(P, src) {
        const out = [], x = src.kickN || 0;
        for (let k = 0; k < x; k++) {
            const pool = gsT(P.gy).filter(c => /\bCreature\b/.test(c.card.type) && !out.includes(c)); if (!pool.length) break;
            const c = await pickCard(P, pool, `${src.card.name}: choose a target creature card (${k + 1} of up to ${x}; skip to stop)`, { optional: true });
            if (!c) break; out.push(c);
        }
        return out;
    },
    // Naya Charm: target card in a graveyard
    async p0_gyAnyHand(P, src) {
        const pool = G.players.flatMap(X => X.gy);
        if (!pool.length) return false;
        return await pickCard(P, pool, `${src.card.name}: choose a target card in a graveyard`, { required: true });
    }
});
Object.assign(AI_PRE, {
    p0_skullwinder: P => (gsT(P.gy).length ? gsT(P.gy).slice().sort((a, b) => aiKeepValue(P, b) - aiKeepValue(P, a))[0] : null),
    p0_oak: P => P,
    p0_anthem: (P, src) => gsT(P.gy).filter(c => /\bCreature\b/.test(c.card.type)).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0)).slice(0, src.kickN || 0)
});
