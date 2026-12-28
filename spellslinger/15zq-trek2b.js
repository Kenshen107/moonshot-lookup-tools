// Spellslinger Duels - engine pieces for Star Trek batch b (2026-12-07): Holo-Engineer to Starfleet Security. CMD ids start with t2b_.
// Approximations (nothing is marked Partly):
//   - Holo-Engineer replaces token creation made through the token effect, Treasure/Clue/Food-style artifact tokens and token copies
//     (the engine's three token makers); tokens a card makes by hand-written code (a few of the deck-specific ones) are not replaced.
//   - Kai Winn: the name is chosen as the ETB ability resolves (not as a replacement effect); the computer names an opposing commander,
//     else the most expensive nonland card it can see in a graveyard, exile or battlefield of an opponent.
//   - La Forge: counters put on a permanent by a "put counters" effect are credited to the player who put them; named counters
//     (lore, charge ...) are credited to the permanent's controller.
//   - Make It So / Rules of Acquisition: the second target (the player, or the opponent) is chosen as the spell resolves.
//   - Sen Triplets: the opponent's hand is moved into yours for the turn (marked as theirs: spells go to their graveyard, lands and
//     permanents come under your control) and whatever is left returns to them at the beginning of the end step.
//   - Species 8472: an ability is "from an artifact source" when its source is an artifact permanent an opponent controls.
// (t2Human and t2Named are defined in 15zq-trek2a.js)
// "creature types among non-Borg creatures you control", leaving one creature out (it has only just entered)
function t2bFedTypes(P, except) {
    const s = new Set();
    P.bf.filter(x => x !== except && isCreature(x) && !hasType(x, 'Borg')).forEach(x => {
        const m = (x.card.type || '').match(/—\s*(.+)$/);
        (m ? m[1].split(/\s+/) : []).concat(x.addedTypes || []).filter(Boolean).forEach(w => s.add(w));
        if (Rx(x).kw && Rx(x).kw.has && Rx(x).kw.has('changeling')) s.add('*');
    });
    return s.size;
}
TRIG_FN.t2b_janeway = (o, ctx) => (ctx.list || []).some(x => x.owner === o.owner) && G.players[o.owner].bf.filter(isCreature).reduce((a, c) => a + Math.max(0, pow(c)), 0) >= 8;
TRIG_FN.t2b_macoTarget = (o, ctx) => !!ctx.o && isCreature(ctx.o) && ctx.o.owner === o.owner && ctx.by !== undefined && ctx.by !== o.owner;
TRIG_FN.t2b_rikuCast = (o, ctx) => !!ctx.P && ctx.P.i === o.owner && !!ctx.o && !!Rx(ctx.o).modes && Rx(ctx.o).modes.length > 1;

// ---- wrappers around the engine's own functions ----
(function () {
    // Holo-Engineer: tokens come out as 3/3 Illusions
    const holo = P => !!P && P.bf.some(x => Rx(x).t2bHolo && !lostAbilities(x));
    const holoSrc = P => P.bf.find(x => Rx(x).t2bHolo && !lostAbilities(x));
    const ae = applyEffect;
    applyEffect = async function (P, e, t, src) {
        if (e && e.t === 'token' && !e.t2bHoloDone && e.n > 0 && holo(P)) return ae.call(this, P, { ...e, p: 3, q: 3, name: 'colorless Illusion', named: undefined, artifact: true, kw: [], text: '', legendary: false, tapped: false, attacking: false, t2bHoloDone: true }, t, src);
        return ae.apply(this, arguments);
    };
    const mat = makeArtifactToken;
    makeArtifactToken = function (P, kind) {
        if (holo(P) && !P.t2bHoloBusy) { P.t2bHoloBusy = true; try { ae(P, { t: 'token', n: 1, p: 3, q: 3, name: 'colorless Illusion', artifact: true, kw: [], t2bHoloDone: true }, null, holoSrc(P)); } finally { P.t2bHoloBusy = false; } return G.lastMade; }
        return mat.apply(this, arguments);
    };
    const tco = tokenCopyOf;
    tokenCopyOf = function (P, card, opts) {
        if (holo(P) && !P.t2bHoloBusy) { P.t2bHoloBusy = true; try { ae(P, { t: 'token', n: 1, p: 3, q: 3, name: 'colorless Illusion', artifact: true, kw: [], t2bHoloDone: true }, null, holoSrc(P)); } finally { P.t2bHoloBusy = false; } return G.lastMade; }
        return tco.apply(this, arguments);
    };
    // Sisay: +1/+1 for each color among other legendary permanents you control
    const sb = staticBuffs;
    staticBuffs = function (o) {
        const b = sb.apply(this, arguments);
        if (!G || !isCreature(o) || lostAbilities(o) || !Rx(o).t2bSisay) return b;
        const X = ctrl(o); if (!X) return b;
        const cols = new Set(); X.bf.filter(x => x !== o && /\bLegendary\b/.test(x.card.type)).forEach(x => (x.card.colors || []).forEach(c => cols.add(c)));
        b.p += cols.size; b.q += cols.size;
        return b;
    };
    // La Forge: remember who put counters on what this turn
    const pc = putCounters;
    putCounters = function (o, n, by) {
        const r = pc.apply(this, arguments);
        if (r > 0 && o) { const X = by || G.players[o.owner]; (o.t2bCtr = o.t2bCtr || {})[X.i] = G.turn; }
        return r;
    };
    const anc = addNamedCounter;
    addNamedCounter = function (o, kind, n) {
        const r = anc.apply(this, arguments);
        if (r > 0 && o && G && G.players[o.owner]) (o.t2bCtr = o.t2bCtr || {})[o.owner] = G.turn;
        return r;
    };
    // Lwaxana Troi: while she stays tapped, the chosen creature's triggered abilities trigger an additional time
    const cet = cmdExtraTriggers;
    cmdExtraTriggers = function (ev, o, tr, ctx) {
        let k = cet.apply(this, arguments);
        if (o && o.t2bLwax) { const l = onBf(o.t2bLwax); if (l && l.tapped && !lostAbilities(l) && l.owner === o.owner) k++; }
        return k;
    };
    // Overflow Submatrix: once each turn, cast an artifact creature spell from your graveyard; it enters with a finality counter
    const subOk = (P, o) => P.t2bSubTurn !== G.turn && P.bf.some(x => Rx(x).t2bSubmatrix && !lostAbilities(x)) && P.gy.includes(o) && /\bArtifact\b/.test(o.card.type) && /\bCreature\b/.test(o.card.type) && Rx(o).support !== 'none';
    const gco = gyCastOk;
    gyCastOk = function (P, o) { return gco.apply(this, arguments) || subOk(P, o); };
    const cs = castSpell;
    castSpell = async function (P, o, target) {
        const via = P && o && !Rx(o).flashback && subOk(P, o) && !(typeof serraOk === 'function' && serraOk(P, o));
        if (via) { P.t2bSubTurn = G.turn; o.t2bFinalityCast = true; }
        const r = await cs.apply(this, arguments);
        if (via && P.gy.includes(o)) { P.t2bSubTurn = 0; o.t2bFinalityCast = false; } // the cast did not happen
        return r;
    };
    const pob = putOntoBattlefield;
    putOntoBattlefield = function (P, o, tapped) {
        const r = pob.apply(this, arguments);
        if (o && o.t2bFinalityCast) { o.t2bFinalityCast = false; o.ctr = o.ctr || {}; o.ctr.finality = 1; log(`${o.card.name} enters with a finality counter (Overflow Submatrix).`); }
        return r;
    };
    // Sen Triplets: the chosen player can't cast spells or activate abilities this turn
    const ccn = canCastNow;
    canCastNow = function (P, o) { if (P && P.t2bSen === G.turn) return false; return ccn.apply(this, arguments); };
    const ca = canActivate;
    canActivate = function (P, o, a) { if (P && P.t2bSen === G.turn) return false; return ca.apply(this, arguments); };
    // Species 8472: not the target of abilities from artifact sources an opponent controls
    const fromArtifactOpp = (o, src) => !!src && !!src.card && onBf(src.uid) && /\bArtifact\b/.test(src.card.type) && ctrl(src) !== ctrl(o);
    const vt = validTargets;
    validTargets = function (P, e, src) {
        let r = vt.apply(this, arguments);
        if (src && onBf(src.uid) && /\bArtifact\b/.test(src.card.type)) r = r.filter(x => !(x.o && Rx(x.o).t2bNoArtifactAbilities && !lostAbilities(x.o) && fromArtifactOpp(x.o, src)));
        return r;
    };
    const tso = targetStillOk;
    targetStillOk = function (t, item) {
        if (t && t.o && item && item.kind === 'trigger' && item.o && Rx(t.o).t2bNoArtifactAbilities && !lostAbilities(t.o) && fromArtifactOpp(t.o, item.o)) return false;
        return tso.apply(this, arguments);
    };
    // Kai Winn: an opponent casts a spell or activates an ability of a source with the chosen name
    const kai = (P, name) => {
        allPerms().filter(k => Rx(k).t2bKai && k.t2bName && !lostAbilities(k) && k.owner !== P.i && k.t2bName === name.toLowerCase()).forEach(k => {
            const K = G.players[k.owner]; P.life -= 3; fire('loseLife', { P, n: 3 }); log(`${P.name} ${you(P) ? 'lose' : 'loses'} 3 life (${k.card.name}).`);
        });
    };
    const f = fire;
    fire = function (ev, ctx) {
        const r = f.apply(this, arguments);
        try { if (ev === 'cast' && ctx && ctx.P && ctx.o && ctx.o.card) kai(ctx.P, ctx.o.card.name); } catch (e) { /* ignore */ }
        try { if (ev === 'enters' && ctx && ctx.o && ctx.o.t2bFinalityCast) { const o = ctx.o; o.t2bFinalityCast = false; o.ctr = o.ctr || {}; o.ctr.finality = 1; log(`${o.card.name} enters with a finality counter (Overflow Submatrix).`); } } catch (e) { /* ignore */ }
        return r;
    };
    const ts = tapSource;
    tapSource = function (P, s) {
        const r = ts.apply(this, arguments);
        try { if (s && s.card && !s.pool && s.uid && onBf(s.uid) && manaOf(s)) kai(P, s.card.name); } catch (e) { /* ignore */ }
        return r;
    };
    const act = activate;
    activate = async function (P, o, a) {
        const r = await act.apply(this, arguments);
        try { if (o && o.card && P && !(a && a.t2aDriv)) kai(P, o.card.name); } catch (e) { /* ignore */ }
        return r;
    };
})();

Object.assign(CMD, {
    // Infinite Diversity: copy an instant or sorcery card from your graveyard X times and cast the copies for free; exile this spell
    async t2b_infDiv(P, e, t, src) {
        const isIS = x => ['instant', 'sorcery'].includes(Rx(x).kind);
        src.exileAfter = true;
        const pool = gsT(P.gy).filter(isIS); if (!pool.length) return;
        const pick = await pickOwn(P, pool, `${src.card.name}: exile an instant or sorcery card from your graveyard`, { optional: true, rank: (a, b) => ((b.card.cmc || 0) + (Rx(b).support === 'full' ? 5 : 0)) - ((a.card.cmc || 0) + (Rx(a).support === 'full' ? 5 : 0)) });
        if (!pick) return;
        pull(P.gy, pick); P.exile.push(pick);
        const X = tkFedTypes(P);
        log(`${P.name} ${you(P) ? 'exile' : 'exiles'} ${pick.card.name} and copies it ${X} time${X === 1 ? '' : 's'}.`);
        for (let k = 0; k < X; k++) {
            const yes = (P.isAI || AUTOPLAY) ? true : await askYes(P, `Cast a copy of ${pick.card.name} without paying its mana cost? (${k + 1} of ${X})`, { card: pick.card, yes: 'Cast the copy', no: 'No' });
            if (yes) await castCopyFree(P, pick.card);
        }
    },
    // Jadzia Dax: a +1/+1 counter, then {G} for each counter on her
    t2b_jadzia(P, e, t, src) {
        if (!onBf(src.uid)) return;
        putCounters(src, 1, P);
        const n = Math.max(0, src.counters) + Object.values(src.ctr || {}).reduce((a, v) => a + Math.max(0, v), 0);
        P.pool = P.pool || []; for (let i = 0; i < n; i++) P.pool.push('G');
        log(`${P.name} ${you(P) ? 'add' : 'adds'} ${n} {G} (${src.card.name}).`);
    },
    // Jett Reno: surveil 1, or draw a card instead when her power is 4 or more
    async t2b_jett(P, e, t, src) {
        if (pow(src) >= 4) drawCards(P, 1); else await applyEffect(P, { t: 'surveil', n: 1 }, null, src);
    },
    // Kai Winn: choose a nonland card name
    async t2b_kaiName(P, e, t, src) {
        let name = null;
        if (t2Human(P)) {
            for (let k = 0; k < 3 && !name; k++) {
                const n = await askName(P, `${src.card.name}: choose a nonland card name`, { card: src.card });
                if (!n) break;
                const c = [...CARDS.values()].find(x => x.name.toLowerCase() === n.toLowerCase());
                if (c && /\bLand\b/.test(c.type)) { toast(`${n} is a land card.`); continue; }
                name = n;
            }
        } else {
            const opp = foes(P);
            const cmdr = opp.flatMap(F => [...F.command, ...F.bf].filter(x => x.isCommander && !/\bLand\b/.test(x.card.type)))[0];
            if (cmdr) name = cmdr.card.name;
            else {
                const seen = opp.flatMap(F => [...F.gy, ...F.exile, ...F.bf]).filter(x => !/\bLand\b/.test(x.card.type) && !x.token).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
                name = seen ? seen.card.name : 'Sol Ring';
            }
        }
        if (!name) return;
        src.t2bName = name.toLowerCase(); src.t2bNameShown = name;
        log(`${P.name} ${you(P) ? 'choose' : 'chooses'} the name ${name} (${src.card.name}).`);
    },
    // Khan: 1 damage to each opponent and each creature your opponents control
    t2b_khan(P, e, t, src) {
        foes(P).forEach(F => { damage(F, 1, src); log(`${src.card.name} deals 1 damage to ${F.name}.`); });
        allPerms().filter(c => isCreature(c) && foes(P).some(F => F.i === c.owner)).slice().forEach(c => damage(c, 1, src));
        sba();
    },
    // La Forge: a Faerie for each permanent you put a counter on this turn
    async t2b_laforge(P, e, t, src) {
        const n = P.bf.filter(x => x.t2bCtr && x.t2bCtr[P.i] === G.turn).length; if (n <= 0) return;
        await applyEffect(P, { t: 'token', n, p: 1, q: 1, name: 'blue Faerie', kw: ['flying'] }, null, src);
    },
    // Lwaxana Troi: the chosen creature's triggers happen an additional time while she stays tapped
    t2b_lwaxana(P, e, t, src) {
        const x = t && t.o; if (!x || !onBf(x.uid) || x === src) return;
        x.t2bLwax = src.uid; log(`${x.card.name}'s triggered abilities trigger an additional time while ${src.card.name} stays tapped.`);
    },
    // Make It So (first mode): untap a permanent you control, a target player draws two cards
    async t2b_makeItSo(P, e, t, src) {
        const x = t && t.o; if (x && onBf(x.uid)) { x.tapped = false; log(`${x.card.name} untaps.`); }
        let Q = P;
        if (t2Human(P) && G.players.filter(z => !z.out).length > 1) { const live = G.players.filter(z => !z.out); Q = live[await askMode(P, `${src.card.name}: which player draws two cards?`, live.map(z => z.name))] || P; }
        drawCards(Q, 2); log(`${Q.name} ${you(Q) ? 'draw' : 'draws'} two cards.`);
    },
    // Pah-Wraith: creatures you control get +X/+0 until end of turn
    t2b_pah(P, e, t, src) {
        const x = t2Named(P); if (x <= 0) return;
        P.bf.filter(isCreature).forEach(c => { c.tp = (c.tp || 0) + x; });
        log(`Creatures ${you(P) ? 'you control' : `${P.name} controls`} get +${x}/+0 until end of turn (${src.card.name}).`);
    },
    // Pattern Buffer Preservation: look at two, one to hand and the other to the graveyard
    async t2b_buffer(P, e, t, src) {
        const two = P.library.slice(-2); if (!two.length) return; // the top of a library is the end of the array
        let keep = two[0];
        if (two.length > 1) keep = t2Human(P) ? ((await pickCard(P, two, `${src.card.name}: put one into your hand (the other goes to your graveyard)`, { required: true })) || two[0]) : two.slice().sort((a, b) => ((b.card.cmc || 0) + (/\bLand\b/.test(b.card.type) ? (P.bf.filter(x => /\bLand\b/.test(x.card.type)).length >= 5 ? -3 : 2) : 0)) - ((a.card.cmc || 0) + (/\bLand\b/.test(a.card.type) ? (P.bf.filter(x => /\bLand\b/.test(x.card.type)).length >= 5 ? -3 : 2) : 0)))[0];
        two.forEach(c => pull(P.library, c));
        P.hand.push(keep); two.filter(c => c !== keep).forEach(c => { P.gy.push(c); });
        log(`${P.name} ${you(P) ? 'put' : 'puts'} one card into ${you(P) ? 'your' : 'their'} hand${two.length > 1 ? ' and the other into the graveyard' : ''}.`);
    },
    // Q, Your Illustrious Host: exile from the top until a nonland card, you may cast it for free
    async t2b_q(P, e, t, src) {
        let hit = null; const seen = [];
        while (P.library.length) { const c = P.library.pop(); P.exile.push(c); seen.push(c); if (!/\bLand\b/.test(c.card.type)) { hit = c; break; } }
        log(`${P.name} ${you(P) ? 'exile' : 'exiles'} ${seen.map(c => c.card.name).join(', ') || 'nothing'}.`);
        if (!hit) return;
        const yes = (P.isAI || AUTOPLAY) ? Rx(hit).support !== 'none' : await askYes(P, `${src.card.name}: cast ${hit.card.name} without paying its mana cost?`, { card: hit.card, yes: 'Cast it', no: 'No' });
        if (yes) await castFreeAuto(P, hit);
    },
    // Riku of Many Paths: choose up to X of three modes, X = the modes chosen for the modal spell just cast
    async t2b_riku(P, e, t, src) {
        const c = G.ctxRaw && G.ctxRaw.o; if (!c) return;
        const X = Array.isArray(c.mode) ? c.mode.length : 1; if (X <= 0) return;
        const modes = [parseEffects('Exile the top card of your library. Until the end of your next turn, you may play it.'), parseEffects('Put a +1/+1 counter on ~. It gains trample until end of turn.'), parseEffects('Create a 1/1 blue Bird creature token with flying.')];
        const labels = ['Exile the top card of your library; you may play it until the end of your next turn', 'Put a +1/+1 counter on Riku; it gains trample until end of turn', 'Create a 1/1 blue Bird creature token with flying'];
        let picked;
        if (t2Human(P)) {
            picked = [];
            for (let k = 0; k < Math.min(X, 3); k++) { const left = [0, 1, 2].filter(i => !picked.includes(i)); const opts = [...left.map(i => labels[i]), 'Done']; const j = await askMode(P, `${src.card.name}: choose a mode (${k + 1} of up to ${X})`, opts); if (j >= left.length) break; picked.push(left[j]); }
        } else picked = [2, 1, 0].slice(0, Math.min(X, 3));
        for (const i of picked.sort((a, b) => a - b)) await resolveEffects(P, modes[i], null, src);
    },
    // Rules of Acquisition: follow the 3rd Rule - gain control of a nonland permanent an opponent controls, they draw three
    async t2b_rule3(P, e, t, src) {
        const x = t && t.o; if (!x || !onBf(x.uid)) return;
        const Q = ctrl(x); giveControl(x, P); drawCards(Q, 3); log(`${Q.name} ${you(Q) ? 'draw' : 'draws'} three cards.`);
    },
    // Rules of Acquisition: follow the 98th Rule - an opponent gains control of your nonland permanent, you draw three if they do
    async t2b_rule98(P, e, t, src) {
        const x = t && t.o; if (!x || !onBf(x.uid)) return;
        const opps = foes(P); if (!opps.length) return;
        const Q = (t2Human(P) && opps.length > 1) ? opps[await askMode(P, `${src.card.name}: which opponent gains control of ${x.card.name}?`, opps.map(z => z.name))] : opps.slice().sort((a, b) => a.life - b.life)[0];
        if (giveControl(x, Q)) { drawCards(P, 3); log(`${P.name} ${you(P) ? 'draw' : 'draws'} three cards.`); }
    },
    // Sarek: draw a card for every five creature types, and two counters on each creature if that is three or more cards
    async t2b_sarek(P, e, t, src) {
        const n = Math.floor(tkFedTypes(P) / 5); if (n <= 0) return;
        drawCards(P, n);
        if (n >= 3) P.bf.filter(isCreature).forEach(c => putCounters(c, 2, P));
    },
    // Sen Triplets: take the opponent's hand for the turn (they can't cast spells or activate abilities)
    async t2b_sen(P, e, t, src) {
        let F = t && t.p; if (!F || F.out || F === P) F = foes(P).slice().sort((a, b) => b.hand.length - a.hand.length)[0]; if (!F) return;
        F.t2bSen = G.turn;
        const cards = F.hand.splice(0);
        cards.forEach(c => { c.t2bBorrowed = F.i; c.realOwner = F.i; c.owner = P.i; P.hand.push(c); });
        log(`${F.name}'s hand is revealed: ${cards.map(c => c.card.name).join(', ') || 'no cards'}. ${P.name} may play lands and cast spells from it this turn (${src.card.name}).`);
        atEndStep(() => {
            const back = P.hand.filter(c => c.t2bBorrowed === F.i);
            back.forEach(c => { pull(P.hand, c); delete c.t2bBorrowed; c.owner = F.i; delete c.realOwner; F.hand.push(c); });
            if (back.length) log(`${back.length} card${back.length === 1 ? '' : 's'} return${back.length === 1 ? 's' : ''} to ${F.name}'s hand.`);
        }, `${src.card.name}: the cards that were not played return.`);
    },
    // Sisay: search for a legendary permanent card with mana value less than her power
    async t2b_sisay(P, e, t, src) {
        const lim = pow(src);
        const pool = P.library.filter(c => /\bLegendary\b/.test(c.card.type) && !/\b(Instant|Sorcery)\b/.test(c.card.type) && (c.card.cmc || 0) < lim);
        let pick = null;
        if (pool.length) pick = t2Human(P) ? ((await pickCard(P, pool, `${src.card.name}: search for a legendary permanent card with mana value less than ${lim}`, { optional: true })) || null) : pool.slice().sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
        if (pick) { pull(P.library, pick); putOntoBattlefield(P, pick, false); log(`${P.name} ${you(P) ? 'put' : 'puts'} ${pick.card.name} onto the battlefield.`); }
        P.library = shuffle(P.library);
    },
    // Spock, Voice of Reason: draw a card for each nontoken permanent that entered this turn
    t2b_spock(P, e, t, src) {
        const n = P.bf.filter(x => !x.token && x.enteredTurn === G.turn).length; if (n <= 0) return;
        drawCards(P, n);
    }
});
