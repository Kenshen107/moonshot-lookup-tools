// Spellslinger Duels - the twelve Magic 2011 cards (2026-12-26). Rules pack: rules/m11.js. Test: tests/suites/m11.js.
// Leyline of the Void, Merfolk Spy, Mystifying Maze, Necrotic Plague, Obstinate Baloth, Phylactery Lich, Primal Cocoon,
// Quag Sickness, Sorcerer's Strongbox, Squadron Hawk, Stormtide Leviathan, Wild Evocation.
const m11Has = f => allPerms().some(a => Rx(a)[f] && !lostAbilities(a));
const m11Human = P => !P.isAI && !AUTOPLAY;

// ---- Leyline of the Void: a card headed for an opponent's graveyard goes to exile instead ----
const m11Voided = i => G && allPerms().some(a => a.owner !== i && Rx(a).m11Void && !lostAbilities(a));
// every way a card reaches a graveyard ends in gy.push / gy.unshift, so both are watched (discard, mill, countered or resolved spells, deaths)
function m11Watch() {
    if (!G || !G.players) return;
    G.players.forEach(X => {
        if (X.gy.m11Watched) return;
        Object.defineProperty(X.gy, 'm11Watched', { value: true, enumerable: false, writable: true });
        ['push', 'unshift'].forEach(fn => { const was = X.gy[fn]; Object.defineProperty(X.gy, fn, { // keep what was there: trackGraveyard counts the cards for Fraying Sanity
            enumerable: false, writable: true, configurable: true,
            value: function (...cards) {
                const keep = [];
                for (const c of cards) {
                    if (c && typeof c === 'object') { c.m11GyBy = G && G.ncActor ? G.ncActor.i : null; c.gyTurn = G && G.turn; } // who caused it (Obstinate Baloth); when (Abyssal Harvester)
                    if (c && c.card && !c.token && m11Voided(X.i)) { X.exile.push(c); log(`${c.card.name} is exiled instead (Leyline of the Void).`); }
                    else if (c && c.card && !c.token && /\b(Instant|Sorcery)\b/.test(c.card.type) && allPerms().some(a => Rx(a).rtrMilitant && !lostAbilities(a))) { X.exile.push(c); log(`${c.card.name} is exiled instead (Dryad Militant).`); }
                    else keep.push(c);
                }
                return keep.length ? was.apply(this, keep) : this.length;
            }
        }); });
    });
}
{
    const dl = dieOrLeave;
    dieOrLeave = function (o, zone) { if (zone === 'gy' && o && !o.token && m11Voided(o.owner)) { log(`${o.card.name} is exiled instead (Leyline of the Void).`); zone = 'exile'; return leaveBattlefield(o, zone); } return dl.apply(this, arguments); };
}

// ---- Obstinate Baloth: discarded because of an opponent's spell or ability ----
function m11BalothSync() {
    if (!G) return;
    G.players.forEach(X => X.gy.filter(c => c.discardTurn === G.turn && c.m11GyBy != null && c.m11GyBy !== X.i && Rx(c).m11Baloth).forEach(c => {
        pull(X.gy, c); c.discardSeen = G.turn; fire('discarded', { P: X, o: c });
        log(`${c.card.name} goes onto the battlefield instead of the graveyard (discarded because of an opponent).`);
        putOntoBattlefield(X, c, false);
    }));
}

// ---- Stormtide Leviathan: every land is an Island, and only fliers or islandwalkers may attack ----
function m11IslandSync() {
    if (!G) return;
    const on = m11Has('m11Islands');
    allPerms().forEach(o => {
        if (on && /\bLand\b/.test(o.card.type) && !/\bIsland\b/.test(o.card.type)) {
            o.m11Orig = o.card;
            o.card = { ...o.card, type: / — /.test(o.card.type) ? `${o.card.type} Island` : `${o.card.type} — Island`, m11Isl: true };
        } else if (!on && o.m11Orig && o.card.m11Isl) { o.card = o.m11Orig; delete o.m11Orig; }
    });
}
{
    const ca = canAttackWith;
    canAttackWith = function (o) { if (G && o && m11Has('m11NoWalk') && !has(o, 'flying') && !has(o, 'islandwalk')) return false; return ca.apply(this, arguments); };
}

// ---- Phylactery Lich ----
function m11PhylChoose(P, o, a) { if (!a) return; addNamedCounter(a, 'phylactery', 1); log(`${a.card.name} gets a phylactery counter (${o.card.name}).`); }
const m11Artifacts = P => P.bf.filter(x => /\bArtifact\b/.test(x.card.type));
const m11BestArt = P => m11Artifacts(P).sort((a, b) => (has(b, 'indestructible') ? 1 : 0) - (has(a, 'indestructible') ? 1 : 0) || permValue(b) - permValue(a))[0];
async function m11PhylAsk(P, o) {
    const list = m11Artifacts(P).filter(x => x !== o);
    if (!list.length) return null;
    if (list.length === 1 || !m11Human(P)) return m11Human(P) ? list[0] : m11BestArt(P);
    return (await pickCard(P, list, `${o.card.name}: put a phylactery counter on an artifact you control`, { required: true })) || list[0];
}
{
    const ew = ncEnterWith;
    ncEnterWith = async function (P, o, r) { if (r.m11Lich) { m11PhylChoose(P, o, await m11PhylAsk(P, o)); return; } return ew.apply(this, arguments); };
    const es = ncEnterSync;
    ncEnterSync = function (P, o) {
        if (!Rx(o).m11Lich) return es.apply(this, arguments);
        const list = m11Artifacts(P).filter(x => x !== o);
        if (list.length > 1 && m11Human(P)) { o.m11Pending = true; (G.m11Ask = G.m11Ask || []).push({ P, o }); return; } // asked before anything else happens (the settle wrapper)
        m11PhylChoose(P, o, m11Human(P) ? list[0] : m11BestArt(P));
    };
}
function m11LichState() {
    if (!G) return;
    allPerms().forEach(o => {
        if (!Rx(o).m11LichState || lostAbilities(o) || o.m11Pending || o.m11Queued) return;
        if (G.players[o.owner].bf.some(x => x.ctr && x.ctr.phylactery > 0)) return;
        o.m11Queued = true;
        (G.trigQ = G.trigQ || []).push({ P: G.players[o.owner], o, effects: [cmd('m11_lichSac')] });
    });
}
{
    const st = settle;
    // not async unless something is waiting: an extra await in every settle upset the extra-combat flow
    settle = function () {
        if (!(G && G.m11Ask && G.m11Ask.length)) return st.apply(this, arguments);
        const self = this, args = arguments;
        return (async () => {
            while (G.m11Ask.length) { const q = G.m11Ask.shift(); m11PhylChoose(q.P, q.o, await m11PhylAsk(q.P, q.o)); q.o.m11Pending = false; }
            return st.apply(self, args);
        })();
    };
}
SV_SYNCS.push(m11Watch); SV_SYNCS.push(m11BalothSync); SV_SYNCS.push(m11IslandSync); SV_SYNCS.push(m11LichState);

// ---- targets ----
{
    const pm = permMatches;
    permMatches = function (o, f, P) { if (f === 'm11_attackingFoe') return isCreature(o) && (G.attackers || []).includes(o.uid) && (!P || o.owner !== P.i); return pm.apply(this, arguments); };
}
Object.assign(TRIG_FN, {
    m11_always: () => true,
    m11_spyHit: (o, ctx) => { if (ctx.src !== o) return false; o.m11Hit = (ctx.hit || []).map(t => t.i); return true; },
    m11_plagueDies: (o, ctx) => { if (!ctx.o || ctx.o.uid !== o.attachedTo) return false; o.m11Chooser = ctx.o.owner; return true; }
});
const m11PlagueTargets = (C, src) => validTargets(C, { t: 'destroy', target: 'creature', good: false }, src).map(t => t.o).filter(x => x && x.owner !== C.i);
const m11PlaguePick = async (P, src) => {
    const C = G.players[src.m11Chooser != null ? src.m11Chooser : P.i];
    const list = m11PlagueTargets(C, src);
    if (!list.length) return null;
    if (!m11Human(C)) return list.sort((a, b) => creatureValue(b) - creatureValue(a))[0];
    return (await pickCard(C, list, `${src.card.name}: choose a creature an opponent controls to move it to`, { required: true })) || list[0];
};
PRE_CMD.m11_plague = m11PlaguePick;
AI_PRE.m11_plague = m11PlaguePick;

Object.assign(CMD, {
    async m11_spy(P, e, t, src) {
        for (const i of src.m11Hit || []) {
            const X = G.players[i];
            if (!X || !X.hand.length) continue;
            const c = X.hand[rand(X.hand.length)];
            log(`${X.name} ${you(X) ? 'reveal' : 'reveals'} ${c.card.name} at random (${src.card.name}).`);
        }
    },
    async m11_maze(P, e, t) {
        const x = t && t.o;
        if (!x || !onBf(x.uid)) return;
        const X = G.players[x.realOwner !== undefined ? x.realOwner : x.owner];
        leaveBattlefield(x, 'exile');
        log(`${x.card.name} is exiled.`);
        if (!X.exile.includes(x)) return; // a token stays gone
        atEndStep(() => { if (!X.exile.includes(x)) return; pull(X.exile, x); putOntoBattlefield(X, x, true); }, `${x.card.name} returns to the battlefield tapped.`);
    },
    async m11_plague(P, e, t, src) {
        const got = slPre('m11_plague'), x = got ? got.v : await m11PlaguePick(P, src);
        const Own = G.players.find(X => X.gy.includes(src));
        if (!Own) return; // the Aura is no longer in its owner's graveyard
        const C = G.players[src.m11Chooser != null ? src.m11Chooser : P.i];
        if (!x || !onBf(x.uid) || !m11PlagueTargets(C, src).includes(x)) return;
        pull(Own.gy, src); resetObj(src); Own.bf.push(src); src.attachedTo = x.uid; fire('enters', { o: src });
        log(`${src.card.name} returns attached to ${x.card.name}.`);
    },
    async m11_lichSac(P, e, t, src) {
        src.m11Queued = false;
        if (!onBf(src.uid) || G.players[src.owner].bf.some(x => x.ctr && x.ctr.phylactery > 0)) return;
        log(`${src.card.name} is sacrificed: no permanent has a phylactery counter.`);
        fire('sacrificed', { o: src }); dieOrLeave(src, 'gy');
    },
    async m11_cocoon(P, e, t, src) { const h = src.attachedTo && onBf(src.attachedTo); if (h) { putCounters(h, 1, P); log(`${h.card.name} gets a +1/+1 counter (${src.card.name}).`); } },
    async m11_cocoonSac(P, e, t, src) { if (!onBf(src.uid)) return; log(`${src.card.name} is sacrificed.`); fire('sacrificed', { o: src }); dieOrLeave(src, 'gy'); },
    async m11_strongbox(P, e, t, src) {
        const won = flipCoin(P);
        log(`${P.name} ${you(P) ? 'flip' : 'flips'} a coin for ${src.card.name} and ${won ? 'win' : 'lose'}${you(P) ? '' : 's'} the flip.`);
        if (!won) return;
        if (onBf(src.uid)) { fire('sacrificed', { o: src }); dieOrLeave(src, 'gy'); }
        drawCards(P, 3);
    },
    async m11_hawk(P, e, t, src) {
        const name = src.card.name;
        const found = P.library.filter(c => c.card.name === name);
        const yes = m11Human(P) ? await askYes(P, `${name}: search your library for up to three cards named ${name}?`, { card: src.card }) : true;
        if (!yes) return;
        const picks = [];
        for (let k = 0; k < 3; k++) {
            const left = P.library.filter(c => c.card.name === name && !picks.includes(c));
            if (!left.length) break;
            const c = m11Human(P) ? await pickCard(P, left, `${name}: take one to your hand (${k + 1} of 3; skip to stop)`) : left[0];
            if (!c) break;
            picks.push(c);
        }
        picks.forEach(c => { pull(P.library, c); P.hand.push(c); });
        shuffle(P.library);
        log(`${P.name} ${you(P) ? 'search' : 'searches'} for ${picks.length} ${name}${picks.length === 1 ? '' : 's'} (of ${found.length} left) and shuffles.`);
    },
    async m11_evocation(P, e, t, src) {
        const X = G.players[G.active];
        if (!X.hand.length) return;
        const c = X.hand[rand(X.hand.length)];
        log(`${X.name} ${you(X) ? 'reveal' : 'reveals'} ${c.card.name} at random (${src.card.name}).`);
        if (Rx(c).kind === 'land') { pull(X.hand, c); putOntoBattlefield(X, c, false); log(`${X.name} ${you(X) ? 'put' : 'puts'} ${c.card.name} onto the battlefield.`); return; }
        const cast = await castFreeFrom(X, c);
        if (!cast) log(`${c.card.name} can't be cast, so it stays in ${X.name === 'You' ? 'your' : X.name + '\'s'} hand.`);
    }
});
Object.assign(CMD_SCORE, { m11_strongbox: () => 4, m11_hawk: P => (P.library.some(c => c.card.name === 'Squadron Hawk') ? 3 : 0), m11_maze: () => 6 });
Object.assign(CMD_AITARGET, { m11_maze: (P, e, src, valid) => valid.filter(v => v.o && v.o.owner !== P.i).sort((a, b) => creatureValue(b.o) - creatureValue(a.o))[0] || null });
