// Spellslinger Duels - engine pieces for Star Trek batch a (2026-12-07): Academy Instructor to H.M.S. Bounty. CMD ids start with t2a_.
// Approximations (nothing is marked Partly):
//   - Brazen Bluff: the computer exiles the spell when the caster holds a noncreature spell worth at least as much; a person is asked.
//   - Dominion Infiltration: you may choose fewer than X creatures when fewer legal ones exist (the cast does not stop you).
//   - Genesis Device / Genesis Effect: the second choice (which lands) is made as the ability or spell resolves; the computer sacrifices
//     basic lands only to fetch non-basic ones.
//   - Gwyndala: "each Equipment token you control becomes a copy" uses the engine's "becomes a copy until end of turn".
//   - Dr. McCoy / Ertai Resurrected: the targets are chosen when the trigger goes on the stack (the engine's usual way for modes).
const t2Human = P => !P.isAI && (window.__DISCARD_UI || !AUTOPLAY);
const t2Named = P => (typeof tkNamedLands === 'function' ? tkNamedLands(P) : 0);

// ---- cost, power and type readers wrapped around the engine's own ----
(function () {
    const ec = extraCost;
    extraCost = function (P, o) {
        let c = ec.apply(this, arguments);
        if (o && o.card && Rx(o).t2aLessLands) c -= t2Named(P); // Cloak and Phaser
        return c;
    };
    const sb = staticBuffs;
    staticBuffs = function (o) {
        const b = sb.apply(this, arguments);
        if (!G || !isCreature(o) || lostAbilities(o)) return b;
        if (Rx(o).t2aOfficer) { const X = ctrl(o); if (X) b.p += X.bf.filter(x => x.token && isCreature(x) && hasType(x, 'Officer')).length; } // Academy Instructor
        return b;
    };
    const ht = hasType;
    hasType = function (o, type) { // De-evolve: the enchanted creature is only a Salamander
        if (G && o && o.uid && typeof sxCreatureTypeWord === 'function' && sxCreatureTypeWord(type) && isCreature(o) && allPerms().some(a => a.attachedTo === o.uid && Rx(a).t2aSalamander && !lostAbilities(a))) return type === 'Salamander';
        return ht.apply(this, arguments);
    };
    const cf = cardFits;
    cardFits = function (o, what) { // "non-Doctor permanent", "basic land or Planet"
        let m;
        if ((m = /^non-([A-Za-z]+) (permanent|creature|card)$/.exec(what || ''))) return !new RegExp(`\\b${m[1]}\\b`).test(o.card.type) && cardFits(o, m[2]);
        if (what === 'basic land or Planet') return /\bBasic\b/.test(o.card.type) && /\bLand\b/.test(o.card.type) || /\bPlanet\b/.test(o.card.type);
        return cf.apply(this, arguments);
    };
    const vt = validTargets;
    validTargets = function (P, e, src) {
        let r = vt.apply(this, arguments);
        if (e && e.filter === 't2OppNoncr' && e.target === 'spell') r = G.stack.filter(it => it.kind === 'spell' && it.P !== P && !/\bCreature\b/.test(it.o.card.type));
        if (e && e.t2other && src) r = r.filter(x => !(x.o && x.o === src));
        if (e && e.t2equip) r = r.filter(x => x.o && /\bEquipment\b/.test(x.o.card.type));
        return r;
    };
    // Dr. McCoy: a creature marked this turn comes back at the next end step with a +1/+1 counter when it dies
    const f = fire;
    fire = function (ev, ctx) {
        const r = f.apply(this, arguments);
        try {
            if (ev === 'dies' && ctx && ctx.o && ctx.o.t2aMcCoy === G.turn && !ctx.o.token) {
                const x = ctx.o; x.t2aMcCoy = 0;
                atEndStep(() => { const X = G.players.find(Z => Z.gy.includes(x)); if (!X) return; pull(X.gy, x); putOntoBattlefield(X, x, false); if (onBf(x.uid)) putCounters(x, 1, X); }, `${x.card.name} returns to the battlefield (Dr. McCoy).`);
            }
        } catch (e) { /* ignore */ }
        return r;
    };
    // Drivnod: {B/P}{B/P} and exile three creature cards from your graveyard
    const ca = canActivate;
    canActivate = function (P, o, a) {
        if (a && a.t2aDriv) {
            if (!ca.apply(this, arguments)) return false;
            if (P.gy.filter(c => /\bCreature\b/.test(c.card.type)).length < 3) return false;
            for (let k = 0; k <= 2; k++) if (P.life > 2 * (2 - k) && (k === 0 || planPayment(P, parseCost('{B}'.repeat(k))))) return true;
            return false;
        }
        return ca.apply(this, arguments);
    };
    const act = activate;
    activate = async function (P, o, a) {
        if (a && a.t2aDriv) {
            if (!canActivate(P, o, a)) return;
            const pool = P.gy.filter(c => /\bCreature\b/.test(c.card.type));
            let manaSyms = 0;
            for (let k = 0; k < 2; k++) {
                const canMana = !!planPayment(P, parseCost('{B}'.repeat(manaSyms + 1)));
                const canLife = P.life > 2 * (2 - k) + 0 && P.life - 2 > 0;
                let useMana = canMana;
                if (canMana && canLife && t2Human(P)) useMana = (await askMode(P, `${o.card.name}: pay {B/P} (${k + 1} of 2)`, ['Pay {B}', 'Pay 2 life'])) === 0;
                else if (canMana && canLife) useMana = true;
                else if (!canMana) useMana = false;
                if (useMana) manaSyms++; else { P.life -= 2; fire('loseLife', { P, n: 2 }); log(`${P.name} ${you(P) ? 'pay' : 'pays'} 2 life ({B/P}).`); }
            }
            if (manaSyms) planPayment(P, parseCost('{B}'.repeat(manaSyms))).forEach(s => tapSource(P, s));
            const picked = [];
            for (let k = 0; k < 3; k++) { const left = pool.filter(c => !picked.includes(c)); const c = t2Human(P) ? ((await pickCard(P, left, `${o.card.name}: exile a creature card from your graveyard (${k + 1} of 3)`, { required: true })) || left[0]) : left.sort((x, y) => (x.card.cmc || 0) - (y.card.cmc || 0))[0]; picked.push(c); }
            picked.forEach(c => { pull(P.gy, c); P.exile.push(c); });
            log(`${P.name} ${you(P) ? 'exile' : 'exiles'} ${picked.map(c => c.card.name).join(', ')} from ${you(P) ? 'your' : 'their'} graveyard.`);
            addNamedCounter(o, 'indestructible', 1);
            log(`${o.card.name} gets an indestructible counter.`);
            return;
        }
        return act.apply(this, arguments);
    };
})();

Object.assign(CMD, {
    // Andromedan Automatons: any number of cards with its name
    async t2a_namedSearch(P, e, t, src) {
        const same = P.library.filter(c => c.card.name === src.card.name);
        let take = same.length;
        if (same.length && t2Human(P)) { const r = await askNumber(P, `${src.card.name}: how many cards named ${src.card.name} to put into your hand?`, 0, same.length, same.length, { card: src.card }); take = r === null ? 0 : r; }
        const got = same.slice(0, take);
        got.forEach(c => { pull(P.library, c); P.hand.push(c); });
        if (got.length) log(`${P.name} ${you(P) ? 'reveal' : 'reveals'} ${got.length} card${got.length === 1 ? '' : 's'} named ${src.card.name} and ${you(P) ? 'put' : 'puts'} ${got.length === 1 ? 'it' : 'them'} into ${you(P) ? 'your' : 'their'} hand.`);
        P.library = shuffle(P.library);
    },
    // B'Elanna Torres, Scrapper
    async t2a_belanna(P, e, t, src) {
        await applyEffect(P, { t: 'surveil', n: 2 }, null, src);
        let drew = false;
        const top = P.library[P.library.length - 1]; // the top of a library is the end of the array
        if (top) {
            const reveal = t2Human(P) ? await askYes(P, `${src.card.name}: reveal the top card of your library?`, { card: src.card }) : true;
            if (reveal) {
                log(`${P.name} ${you(P) ? 'reveal' : 'reveals'} ${top.card.name}.`);
                if (/\bArtifact\b/.test(top.card.type)) { drawCards(P, 1); drew = true; }
            }
        }
        if (!drew && onBf(src.uid)) { const n = putCounters(src, 2, P); log(`${src.card.name} gets ${n} +1/+1 counters.`); }
    },
    // Brazen Bluff: the opponent may exile their spell; if they don't, you may cast a noncreature spell for free
    async t2a_bluff(P, e, t, src) {
        const it = t && t.item; if (!it || it.kind !== 'spell' || !G.stack.includes(it)) return;
        const Q = it.P;
        const pool = P.hand.filter(c => !/\bLand\b/.test(c.card.type) && !/\bCreature\b/.test(c.card.type) && Rx(c).support !== 'none');
        let exile;
        if (t2Human(Q)) exile = await askYes(Q, `${src.card.name}: exile ${it.name}? If you don't, ${P.name} may cast a noncreature spell from their hand for free.`, { card: it.o.card, yes: 'Exile it', no: 'Let them cast' });
        else exile = pool.some(c => (c.card.cmc || 0) >= (it.o.card.cmc || 0)) || !pool.length;
        if (exile) { G.stack.splice(G.stack.indexOf(it), 1); moveSpellCard(it.o, 'exile'); log(`${Q.name} ${you(Q) ? 'exile' : 'exiles'} ${it.name}.`); return; }
        if (!pool.length) return;
        const pick = await pickOwn(P, pool, `${src.card.name}: cast a noncreature spell from your hand without paying its mana cost`, { optional: true });
        if (pick) await castFreeAuto(P, pick);
    },
    // Chekov and McCoy: draw as many cards as counters put on it
    async t2a_drawThatMany(P, e, t, src) {
        const n = G.ctxRaw && G.ctxRaw.n; if (!(n > 0)) return;
        if (t2Human(P) && !(await askYes(P, `${src.card.name}: draw ${n} card${n === 1 ? '' : 's'}?`, { card: src.card }))) return;
        drawCards(P, n);
    },
    // Dathon: a Saga spell also deals 2 damage to each opponent
    t2a_sagaPing(P, e, t, src) {
        const c = G.ctxRaw && G.ctxRaw.o; if (!c || !/\bSaga\b/.test(c.card.type)) return;
        foes(P).forEach(F => { damage(F, 2, src); log(`${src.card.name} deals 2 damage to ${F.name}.`); });
    },
    // Dathon: put another counter of a chosen kind on an enchantment you control
    async t2a_dupCounter(P, e, t, src) {
        const x = t && t.o; if (!x || !onBf(x.uid)) return;
        const kinds = [...Object.keys(x.ctr || {}).filter(k => x.ctr[k] > 0), ...(x.counters > 0 ? ['+1/+1'] : [])];
        if (!kinds.length) { log(`${x.card.name} has no counters.`); return; }
        let k = kinds[0];
        if (kinds.length > 1) k = t2Human(P) ? kinds[await askMode(P, `${src.card.name}: choose a kind of counter on ${x.card.name}`, kinds)] : (kinds.includes('lore') ? 'lore' : kinds[0]);
        if (k === '+1/+1') putCounters(x, 1, P);
        else if (k === 'lore' && Rx(x).saga) sagaLore(P, x, 1);
        else addNamedCounter(x, k, 1);
        log(`${P.name} ${you(P) ? 'put' : 'puts'} another ${k} counter on ${x.card.name}.`);
    },
    // Dominion Infiltration: token copies of X opposing creatures with changeling and haste, exiled at the next end step
    async t2a_dominion(P, e, t, src) {
        const x = G.curX || 0; if (x <= 0) return;
        const m = await frMulti(P, src, 'dominion', x);
        const made = [];
        for (const y of (m.list || []).filter(y => onBf(y.uid))) {
            const tok = tokenCopyOf(P, y.card);
            tok.sx_allTypes = G.turn; (tok.tkw = tok.tkw || []).push('haste'); tok.sick = false; made.push(tok);
        }
        if (made.length) atEndStep(() => { made.forEach(tk => { if (onBf(tk.uid)) { leaveBattlefield(tk, 'exile'); } }); }, 'The Dominion Infiltration tokens are exiled.');
    },
    // Dr. McCoy: when the chosen creature dies this turn it returns at the next end step with a +1/+1 counter
    t2a_mccoyMark(P, e, t, src) {
        const x = t && t.o; if (!x || !onBf(x.uid)) return;
        x.t2aMcCoy = G.turn; log(`${x.card.name} will return if it dies this turn (${src.card.name}).`);
    },
    // Erica Ortegas: put a land from your hand onto the battlefield; a land returns to hand at the next end step
    async t2a_erica(P, e, t, src) {
        const lands = P.hand.filter(c => /\bLand\b/.test(c.card.type)); if (!lands.length) return;
        if (t2Human(P) && !(await askYes(P, `${src.card.name}: put a land card from your hand onto the battlefield?`, { card: src.card }))) return;
        const pick = await pickOwn(P, lands, `${src.card.name}: put a land card from your hand onto the battlefield`, { optional: false, rank: (a, b) => (b.card.ci || []).length - (a.card.ci || []).length });
        if (!pick) return;
        pull(P.hand, pick); putOntoBattlefield(P, pick, false); fire('landfall', { o: pick });
        atEndStep(async () => {
            const lands2 = P.bf.filter(x => /\bLand\b/.test(x.card.type) && !x.token); if (!lands2.length) return;
            const back = await pickOwn(P, lands2, `${src.card.name}: return a land you control to its owner's hand`, { rank: (a, b) => (b.tapped - a.tapped) });
            if (back) { leaveBattlefield(back, 'hand'); }
        }, `${src.card.name}: a land returns to hand.`);
    },
    // Ertai Resurrected: destroy another creature or planeswalker, its controller draws a card
    async t2a_destroyDraw(P, e, t, src) {
        const x = t && t.o; if (!x || !onBf(x.uid) || x === src) return;
        const X = G.players[x.realOwner ?? x.owner], Y = ctrl(x) || X;
        destroy(x, src.card.name);
        drawCards(Y, 1); log(`${Y.name} ${you(Y) ? 'draw' : 'draws'} a card.`);
    },
    // Final Frontier / Genesis Device: a basic land card or Planet card onto the battlefield tapped
    async t2a_planetFetch(P, e, t, src) {
        const pool = P.library.filter(c => cardFits(c, 'basic land or Planet'));
        let pick = null;
        if (pool.length) pick = t2Human(P) ? ((await pickCard(P, pool, `${src.card.name}: search for a basic land card or Planet card`, { optional: true })) || null) : pool.slice().sort((a, b) => ((/\bPlanet\b/.test(b.card.type) ? 1 : 0) - (/\bPlanet\b/.test(a.card.type) ? 1 : 0)))[0];
        if (pick) { pull(P.library, pick); putOntoBattlefield(P, pick, true); log(`${P.name} ${you(P) ? 'put' : 'puts'} ${pick.card.name} onto the battlefield tapped.`); fire('landfall', { o: pick }); }
        P.library = shuffle(P.library);
    },
    // Genesis Device: sacrifice any number of lands, then fetch that many land cards tapped
    async t2a_genesisDevice(P, e, t, src) {
        const lands = P.bf.filter(x => /\bLand\b/.test(x.card.type));
        let sac = [];
        if (t2Human(P)) {
            for (let k = 0; k < lands.length; k++) { const left = lands.filter(x => !sac.includes(x)); if (!left.length) break; const c = await pickCard(P, left, `${src.card.name}: sacrifice a land (${sac.length} chosen; choose none to stop)`, { optional: true }); if (!c) break; sac.push(c); }
        } else {
            const upgrades = P.library.filter(c => /\bLand\b/.test(c.card.type) && !/\bBasic\b/.test(c.card.type)).length;
            sac = lands.filter(x => /\bBasic\b/.test(x.card.type) && x.tapped).slice(0, Math.min(3, upgrades));
        }
        sac.forEach(l => { fire('sacrificed', { o: l }); dieOrLeave(l, 'gy'); });
        if (sac.length) log(`${P.name} ${you(P) ? 'sacrifice' : 'sacrifices'} ${sac.length} land${sac.length === 1 ? '' : 's'}.`);
        const got = [];
        for (let k = 0; k < sac.length; k++) {
            const pool = P.library.filter(c => /\bLand\b/.test(c.card.type) && !got.includes(c));
            if (!pool.length) break;
            const c = t2Human(P) ? ((await pickCard(P, pool, `${src.card.name}: search for a land card (${k + 1} of ${sac.length})`, { optional: true })) || null) : pool.slice().sort((a, b) => (/\bBasic\b/.test(a.card.type) ? 1 : 0) - (/\bBasic\b/.test(b.card.type) ? 1 : 0))[0];
            if (!c) break; got.push(c);
        }
        got.forEach(c => { pull(P.library, c); putOntoBattlefield(P, c, true); fire('landfall', { o: c }); });
        if (got.length) log(`${P.name} ${you(P) ? 'put' : 'puts'} ${got.map(c => c.card.name).join(', ')} onto the battlefield tapped.`);
        P.library = shuffle(P.library);
    },
    // Genesis Effect: 6 damage to a creature, destroy a land you control, create a New Planet token
    async t2a_genesisEffect(P, e, t, src) {
        if (t && t.o && onBf(t.o.uid)) { damage(t.o, 6, src); log(`${src.card.name} deals 6 damage to ${t.o.card.name}.`); sba(); }
        const lands = P.bf.filter(x => /\bLand\b/.test(x.card.type));
        if (lands.length) {
            const pick = t2Human(P) ? ((await pickCard(P, lands, `${src.card.name}: destroy a land you control`, { required: true })) || lands[0]) : lands.slice().sort((a, b) => permValue(a) - permValue(b))[0];
            destroy(pick, src.card.name);
        }
        CMD.gz_planet(P, e, t, src);
    },
    // Gul Dukat: each opponent loses the life they lost this turn, and you gain that much
    t2a_dukat(P, e, t, src) {
        let total = 0;
        for (const F of foes(P)) {
            const n = lostThisTurn(F); if (n <= 0) continue;
            F.life -= n; fire('loseLife', { P: F, n }); total += n;
            log(`${F.name} ${you(F) ? 'lose' : 'loses'} ${n} life (${src.card.name}).`);
        }
        if (total > 0) gainLifeFor(P, total);
    },
    // Gwyndala: the Neuroflux Heirloom Equipment token, attached to her
    t2a_heirloom(P, e, t, src) {
        const card = { id: `token-heirloom-${uidSeq}`, name: 'Neuroflux Heirloom', fullName: 'Neuroflux Heirloom token', cost: '', cmc: 0, type: 'Token Artifact — Equipment', text: 'Equipped creature gets +1/+1.\nEquip {2}', colors: [], ci: [], img: null, imgS: null, legal: {} };
        const o = makeObj(card, P.i, { token: true, sick: false });
        P.bf.push(o); if (onBf(src.uid)) o.attachedTo = src.uid;
        log(`${P.name} ${you(P) ? 'create' : 'creates'} a Neuroflux Heirloom Equipment token and ${you(P) ? 'attach' : 'attaches'} it to ${src.card.name}.`);
        fire('enters', { o }); if (typeof tokenMade === 'function') tokenMade(P);
    },
    // Gwyndala: each Equipment token becomes a copy of the target Equipment until end of turn
    t2a_equipCopy(P, e, t, src) {
        const x = t && t.o; if (!x || !onBf(x.uid)) return;
        P.bf.filter(y => y.token && y !== x && /\bEquipment\b/.test(y.card.type)).forEach(y => becomeCopyEOT(y, x, {}));
    },
    // H.M.S. Bounty: draw a card; with a Whale and no extra turn begun yet, take an extra turn
    t2a_bounty(P, e, t, src) {
        drawCards(P, 1);
        if (P.bf.some(x => isCreature(x) && hasType(x, 'Whale')) && !P.begunExtraTurn) { G.extra = G.extra || Z(); G.extra[P.i]++; log(`${P.name} will take an extra turn after this one.`); }
    }
});

// Dominion Infiltration's targets: any creature an opponent controls that can be targeted
FR_MULTI.dominion = { title: 'choose a creature an opponent controls', pool: P => allPerms().filter(c => isCreature(c) && c.owner !== P.i && !has(c, 'shroud') && !has(c, 'hexproof')), max: x => x, ai: (P, pool) => pool.slice().sort((a, b) => creatureValue(b) - creatureValue(a)) };
