// Arabian Nights, batch 3 (2026-12-25): in-play checks for rules/arn3.js and 15zz-arn3.js.
'use strict';
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut } = require('../lib/harness');
const CARDS = ['Eye for an Eye', 'Cuombajj Witches', 'Guardian Beast', 'Oubliette', 'Ifh-Bíff Efreet', 'Metamorphosis', 'Nafs Asp', "Aladdin's Lamp", 'City in a Bottle', 'Pyramids', 'Desert', "Ring of Ma'rûf", 'Shahrazad'];
const EXTRA = ['Grizzly Bears', 'Serra Angel', 'Sol Ring', 'Island', 'Forest', 'Holy Strength', 'Animate Artifact', 'Control Magic', 'Squallmonger', 'Flying Men', 'Kird Ape'];
(async () => {
    const h = await launch({ profileDir: undefined });
    const { page, errors } = await openTestPage(h.ctx, h.server);
    await installHelpers(page);
    const r = await page.evaluate(async ([cards, extra]) => {
        const out = [];
        try {
            const ok = (label, cond, detail) => out.push([label, !!cond, detail]);
            const res = await resolveDeckCards(parseDeckText([...cards, ...extra].map(n => '1 ' + n).join('\n')).main);
            const C = {}; res.forEach(x => { C[x.card.name] = x.card; });
            cards.forEach(n => ok(n + ' reads as fully Automated', C[n] && rulesFor(C[n]).support === 'full', C[n] && rulesFor(C[n]).unhandled));
            const deck = () => ({ name: 'T', format: 'casual', entries: [{ card: C['Forest'], n: 60 }], source: 'test' });
            await newGame(deck(), deck());
            const [A, B] = G.players;
            const reset = () => {
                T.clear(); G.active = 0; G.turn = 8; G.phase = 'main1'; G.busy = false; G.over = false; G.stack.length = 0; G.attackers = []; G.blocks = {}; G.trigQ = []; G.eocQ = []; G.arnAsp = []; G.arnEoc = null; G.arnDraws = []; G.leaEndQ = []; G.diedN = null; G.playAnte = false; G.ante = []; G.anteLedger = {};
                G.players.forEach(P => { P.isAI = true; P.life = 20; P.hand.length = 0; P.gy.length = 0; P.pool = []; P.library = []; P.phased = []; P.arnLamp = []; P.arnEye = []; for (let i = 0; i < 20; i++) P.library.push(makeObj(C['Forest'], P.i)); });
            };
            const put = (P, n) => { const o = T.put(P, C[n]); o.sick = false; o.enteredTurn = G.turn - 1; return o; };
            const flush = async () => { sba(); await settle(); sba(); await settle(); };
            const use = async (P, o, target, i) => { const a = Rx(o).acts[i || 0]; await resolveEffects(P, a.effects, target ? { o: target } : null, o); await flush(); };
            const targets = (P, o, i) => validTargets(P, Rx(o).acts[i || 0].effects[0], o).map(t => t.o);
            reset();
            { const bear = put(B, 'Serra Angel'), eye = makeObj(C['Eye for an Eye'], 0); await resolveEffects(A, Rx(eye).spell, null, eye); await flush(); damage(A, 4, bear); ok('Eye for an Eye: you still take it, and so does its controller', A.life === 16 && B.life === 16, [A.life, B.life]); damage(A, 4, bear); ok('only the next time', A.life === 12 && B.life === 16, [A.life, B.life]); }
            reset();
            { const w = put(A, 'Cuombajj Witches'), f = put(B, 'Flying Men'); await activate(A, w, Rx(w).acts[0]); await flush(); ok('Witches: your 1 damage hits your target', !onBf(f.uid), [A.life, B.life]); ok('and the opponent chooses where the other goes', A.life === 19, [A.life, B.life]); }
            reset();
            { const gb = put(A, 'Guardian Beast'), r = put(A, 'Sol Ring'); sba(); ok('Guardian Beast: your noncreature artifacts are indestructible', has(r, 'indestructible') && !has(gb, 'indestructible')); destroy(r); ok('not destroyed', !!onBf(r.uid)); ok('control cannot be gained', !giveControl(r, B) && r.owner === 0);
              B.bf.push(A.bf.splice(A.bf.indexOf(r), 1)[0]); r.owner = 1; sba(); ok('a control change by another route is undone', r.owner === 0 && A.bf.includes(r), r.owner);
              const aura = makeObj(C['Animate Artifact'], 1); ok('cannot be enchanted', !validTargets(B, firstTargetEffect(aura), aura).some(t => t.o === r)); gb.tapped = true; sba(); ok('not while the Beast is tapped', !has(r, 'indestructible') && validTargets(B, firstTargetEffect(aura), aura).some(t => t.o === r)); ok('and can then be taken', giveControl(r, B) && r.owner === 1); }
            reset();
            { const b = put(B, 'Grizzly Bears'), hs = put(B, 'Holy Strength'); hs.attachedTo = b.uid; const ou = put(A, 'Oubliette'); await resolveEffects(A, Rx(ou).etb, { o: b }, ou); await flush(); ok('Oubliette: the creature and its Aura phase out', !onBf(b.uid) && !onBf(hs.uid) && B.phased.length === 2, B.phased.length); phaseInAll(B); ok('they stay out through the untap step', !onBf(b.uid)); destroy(ou); await flush(); ok('they return when Oubliette leaves, the creature tapped and still enchanted', !!onBf(b.uid) && b.tapped && hs.attachedTo === b.uid && !!onBf(hs.uid)); }
            reset();
            { const e = put(A, 'Ifh-Bíff Efreet'), men = put(B, 'Flying Men'), bear = put(B, 'Grizzly Bears'); put(B, 'Forest'); put(A, 'Forest'); const a = Rx(e).acts[0]; G.priority = B.i; ok('Ifh-Bíff: an opponent may activate it', canActivate(B, e, a)); G.priority = null; ok('so may you', canActivate(A, e, a)); G.priority = B.i; await activate(B, e, a); await flush(); G.priority = null; ok('1 damage to each flyer and each player', !onBf(men.uid) && !!onBf(bear.uid) && e.dmg === 1 && A.life === 19 && B.life === 19, [e.dmg, A.life, B.life]); }
            reset();
            { const sq = put(A, 'Squallmonger'); for (let i = 0; i < 2; i++) put(A, 'Forest'); G.priority = null; A.isAI = false; ok('Squallmonger: its own controller may activate it too', canActivate(A, sq, Rx(sq).acts[0])); A.isAI = true; }
            reset();
            { const m = makeObj(C['Metamorphosis'], 0); m.sacMv = 5; await resolveEffects(A, Rx(m).spell, null, m); ok('Metamorphosis: 1 plus the mana value', A.pool.length === 6, A.pool); const creature = C['Serra Angel'], other = C['Sol Ring'];
              ok('spends on creature spells only', !!planPayment(A, parseCost('{3}'), 0, null, { forType: creature.type }) && !planPayment(A, parseCost('{1}'), 0, null, { forType: other.type }) && !planPayment(A, parseCost('{1}'), 0, null, { forType: creature.type + ' NotHand AbilityPay' })); }
            reset();
            { const s = put(A, 'Nafs Asp'); G.active = 0; damage(B, 1, s); await flush(); ok('Nafs Asp: a bite is owed', G.arnAsp.length === 1 && B.life === 19, B.life); await arnAspDrawStep(B); ok('unpaid: lose 1 life at the draw step', B.life === 18 && !G.arnAsp.length, B.life);
              const fo = put(B, 'Forest'); damage(B, 1, s); await flush(); ok('the computer pays at once when it has mana to lose', !G.arnAsp.length && fo.tapped, G.arnAsp.length); await arnAspDrawStep(B); ok('paid: no life lost', B.life === 17, B.life);
              fo.tapped = true; damage(B, 1, s); await flush(); fo.tapped = false; const act1 = Rx(s).acts[0]; G.priority = B.i; ok('the victim can pay it off later', canActivate(B, s, act1) && !canActivate(A, s, act1)); await activate(B, s, act1); ok('as a special action', !G.arnAsp.length && !G.stack.length); G.priority = null; }
            reset();
            { const lamp = put(A, "Aladdin's Lamp"); for (let i = 0; i < 3; i++) put(A, 'Forest'); A.library.push(makeObj(C['Serra Angel'], 0), makeObj(C['Forest'], 0), makeObj(C['Forest'], 0)); const a = Rx(lamp).acts[0]; const n = A.library.length; await activate(A, lamp, a, null, 3); await flush(); ok('Lamp: armed', A.arnLamp.length === 1, A.arnLamp); drawCards(A, 1); ok('looks at three and draws the best', A.hand.length === 1 && A.hand[0].card.name === 'Serra Angel' && A.library.length === n - 1, A.hand.map(o => o.card.name)); ok('once', !A.arnLamp.length); }
            reset();
            { window.__PRE_FORCE = 1; A.isAI = false; const real = pickCard; let asked = 0; pickCard = async (P, list) => { asked++; return list.find(o => o.card.name === 'Sol Ring') || list[0]; };
              A.library.push(makeObj(C['Sol Ring'], 0), makeObj(C['Serra Angel'], 0)); A.arnLamp = [{ turn: G.turn, x: 2 }]; await resolveEffects(A, [{ t: 'draw', n: 2 }], null, put(A, "Aladdin's Lamp"));
              ok('Lamp: a person chooses, then draws the rest', asked === 1 && A.hand.length === 2 && A.hand[0].card.name === 'Sol Ring', [asked, A.hand.map(o => o.card.name)]); pickCard = real; delete window.__PRE_FORCE; A.isAI = true; }
            reset();
            { const bear = put(B, 'Grizzly Bears'), ape = put(B, 'Kird Ape'), men = put(A, 'Flying Men'), city = put(A, 'City in a Bottle'); await flush(); ok('City in a Bottle: other Arabian Nights permanents are sacrificed', !onBf(ape.uid) && !onBf(men.uid) && !!onBf(bear.uid) && !!onBf(city.uid));
              const c = makeObj(C['Flying Men'], 0); A.hand.push(c); put(A, 'Island'); ok('and cannot be cast', !canCastNow(A, c) && !(await castSpell(A, c))); }
            reset();
            { const py = put(A, 'Pyramids'), l = put(A, 'Forest'), ou = put(B, 'Animate Artifact'); ou.attachedTo = l.uid; const acts = Rx(py).acts; ok('Pyramids: two modes', acts.length === 2); ok('the first takes an Aura on a land', validTargets(A, acts[0].effects[0], py).some(t => t.o === ou)); destroy(ou); await flush(); await use(A, py, l, 1); const mark = [l.arnPyr, G.turn, !!onBf(l.uid)]; destroy(l); ok('the second saves a land once', !!onBf(l.uid), mark); destroy(l); ok('only once', !onBf(l.uid)); }
            reset();
            { const d = put(A, 'Desert'), a = put(B, 'Grizzly Bears'), men = put(B, 'Flying Men'); const act2 = Rx(d).acts.find(x => x.arnEndCombat); G.active = 1; G.phase = 'declareBlocks'; G.attackers = [men.uid]; ok('Desert: not before the end of combat step', !canActivate(A, d, act2)); combatDamage(B); ok('the step is held open with the attacker still attacking', !!G.arnEoc && G.attackers.includes(men.uid)); await settle(); ok('the Desert shoots it', !onBf(men.uid) && d.tapped && !G.attackers.length && !G.arnEoc); }
            reset();
            { window.__PRE_FORCE = 1; A.isAI = false; const ring = put(A, "Ring of Ma'rûf"); for (let i = 0; i < 5; i++) put(A, 'Forest'); const a = Rx(ring).acts[0]; await activate(A, ring, a); await flush(); ok('Ring: exiles itself as a cost and arms', !onBf(ring.uid) && A.exile.includes(ring) && A.arnLamp.length === 1, A.arnLamp.length);
              const had = profile.collection; profile.collection = { [C['Serra Angel'].id]: 1, [C['Sol Ring'].id]: 1 }; const spare = makeObj(C['Sol Ring'], 0); A.gy.push(spare);
              const names = arnOwnedNames(profile, arnInGame(A)); ok('outside the game: owned cards not already in it', names.includes('Serra Angel') && !names.includes('Sol Ring') && names.includes('Island'), names);
              const real = askName; let offered = null; askName = async (P, m, o) => { offered = o.names; return 'Serra Angel'; }; const lib = A.library.length;
              await resolveEffects(A, [{ t: 'draw', n: 2 }], null, ring); ok('the first draw becomes the outside card, the second is drawn', A.hand.map(o => o.card.name).sort().join() === 'Forest,Serra Angel' && A.library.length === lib - 1 && offered.includes('Serra Angel'), A.hand.map(o => o.card.name)); askName = real; profile.collection = had; delete window.__PRE_FORCE; A.isAI = true; }
            reset();
            { const bear = put(A, 'Grizzly Bears'); A.library = []; B.library = []; for (let i = 0; i < 9; i++) A.library.push(makeObj(C['Forest'], 0)); for (let i = 0; i < 3; i++) B.library.push(makeObj(C['Forest'], 1)); A.hand.push(makeObj(C['Sol Ring'], 0)); A.life = 20; B.life = 15;
              const main = G, lib = [...A.library, ...B.library]; const sh = makeObj(C['Shahrazad'], 0); const end = endGame; await resolveEffects(A, Rx(sh).spell, null, sh); await flush();
              ok('Shahrazad: the main game comes back as it was', G === main && !G.over && !!onBf(bear.uid) && A.hand.length === 1 && endGame === end);
              ok('every card returns to its owner\'s library', A.library.length === 9 && B.library.length === 3 && lib.every(o => A.library.includes(o) || B.library.includes(o)), [A.library.length, B.library.length]);
              ok('who didn\'t win loses half their life, rounded up', A.life === 20 && B.life === 7, [A.life, B.life]); }
            reset();
            { A.isAI = true; B.isAI = true; A.hand.length = 0; B.hand.length = 0; A.library = []; B.library = []; for (const P of [A, B]) for (let i = 0; i < 14; i++) P.library.push(makeObj(C[i % 2 ? 'Forest' : 'Grizzly Bears'], P.i)); A.life = 20; B.life = 20; const main = G, turn = G.turn; let subTurns = 0, subLife = [];
              const sh = makeObj(C['Shahrazad'], 0); window.__LAB = true; const testing = window.__TEST; window.__TEST = false; /* test pages don't start the next turn by themselves */ const auto = AUTOPLAY; AUTOPLAY = true; const spy = setInterval(() => { if (G !== main) { subTurns = Math.max(subTurns, G.turn); subLife = G.players.map(P => P.life); } }, 5);
              await resolveEffects(A, Rx(sh).spell, null, sh); clearInterval(spy); window.__LAB = false; window.__TEST = testing; AUTOPLAY = auto; await flush();
              ok('a whole subgame is played', subTurns > 3, [subTurns, subLife]); ok('then the main game goes on, same turn', G === main && G.turn === turn && !G.over, [G.turn, turn]);
              ok('every card is back', A.library.length === 14 && B.library.length === 14, [A.library.length, B.library.length]);
              ok('the loser, or both, lost half their life', [A.life, B.life].includes(10) && [A.life, B.life].every(l => l === 10 || l === 20), [A.life, B.life]);
              await new Promise(r => setTimeout(r, 500)); ok('nothing from the subgame runs on', G === main && G.turn === turn && A.hand.length === 0 && !A.bf.length, [G.turn, A.hand.length, A.bf.length]); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [CARDS, EXTRA]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('arn3', results, []);
    writeOut('arn3', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
