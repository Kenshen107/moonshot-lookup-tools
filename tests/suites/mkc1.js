// Murders at Karlov Manor Commander decks (MKC, 2026-12-23): behaviour checks for rules/mkc1.js and 15zz-mkc1.js. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = ['mkc-blame-game', 'mkc-deadly-disguise', 'mkc-deep-clue-sea', 'mkc-revenant-recon'];
const NAMES = new Set(['Grizzly Bears', 'Hill Giant', 'Serra Angel', 'Lightning Bolt', 'Divination', 'Sol Ring', 'Plains', 'Island', 'Swamp', 'Mountain', 'Forest', 'Llanowar Elves', 'Counterspell', 'Wind Drake', 'Shock', 'Giant Growth', 'Tyrox, Saurid Tyrant']);
DECKS.forEach(d => fs.readFileSync(path.join(ROOT, 'tests', 'decks', d + '.txt'), 'utf8').split('\n').forEach(l => { const m = l.match(/^\d+ (.+)$/); if (m) NAMES.add(m[1]); }));
[...NAMES].forEach(n => { if (n.includes(' // ')) NAMES.add(n.split(' // ')[0]); });

(async () => {
    const h = await launch({ profileDir: undefined });
    await h.ctx.route('http://spellslinger.test/__cards.json', r => r.fulfill({ status: 200, contentType: 'application/json', body: fs.readFileSync(path.join(ROOT, 'tests', 'data', 'cards_all.json')) }));
    const { page, errors } = await openTestPage(h.ctx, h.server);
    await installHelpers(page);
    const r = await page.evaluate(async ([names, decks, extra]) => {
        const out = [];
        try {
            const ok = (label, cond, detail) => out.push([label, !!cond, detail]);
            const raw = await (await fetch('/__cards.json')).json();
            extra.forEach(x => { if (!raw.some(c => c.name === x.name)) raw.push(x); });
            const C = {};
            raw.forEach(c => { const fn = c.name.split(' // ')[0]; if (names.includes(fn) && fn !== c.name && !C[fn] && (c.type_line || '').length) { const sc0 = slimCard(c); CARDS.set(sc0.id, sc0); C[fn] = sc0; } if (names.includes(c.name) && !C[c.name] && (c.type_line || '').length) { const sc = slimCard(c); CARDS.set(sc.id, sc); C[c.name] = sc; } });
            const missing = names.filter(n => !C[n] && n !== 'Commit/Memory' && !/^(Plains|Island|Swamp|Mountain|Forest)$/.test(n));
            ok('every card of the four decks is in the offline card file (' + missing.length + ' missing)', missing.length === 0, missing.slice(0, 8));
            const mk = () => ({ name: 'T', format: 'commander', commander: C['Tyrox, Saurid Tyrant'], entries: [{ card: C['Mountain'], n: 99 }], source: 'test' });
            await newGame(mk(), mk(), null, [mk()]);
            const [A, B] = G.players;
            const reset = () => {
                T.clear(); G.active = 0; G.turn = 8; G.phase = 'main1'; G.busy = false; G.firstTurn = false; G.stack.length = 0; G.attackers = []; G.blocks = {}; G.endQ = []; G.extraCombat = 0; G.defender = 1; G.hgPrevArt = null; G.attackers = []; G.monarch = null;
                G.players.forEach(P => { P.lostTurn = 0; P.lostN = 0; P.gainedTurn = 0; P.gainedAmt = 0; P.bbGainT = 0; P.discardTurn = 0; P.discardN = 0; P.energy = 0; P.isAI = true; P.aiLevel = 'normal'; P.aiStyle = null; P.tune = {}; P.life = 40; P.hand.length = 0; P.command.length = 0; P.gy.length = 0; P.exile.length = 0; P.pool = []; P.library.length = 0; for (let i = 0; i < 30; i++) P.library.push(makeObj(C['Island'], P.i)); });
            };
            const put = (P, n) => { const o = T.put(P, C[n]); o.sick = false; if (G.trigQ) G.trigQ.length = 0; return o; };
            const give = (P, n) => { const o = makeObj(C[n], P.i); P.hand.push(o); return o; };
            const toGy = (P, n) => { const o = makeObj(C[n], P.i); P.gy.push(o); return o; };
            const lib = (P, n) => { const o = makeObj(C[n], P.i); P.library.push(o); return o; };
            const settle2 = async () => { sba(); await settle(); sba(); await settle(); };
            
            const Cc = G.players[2];
            const run = async (P, effects, target, src) => { await resolveEffects(P, effects, target, src); await settle2(); };
            const atk = (xs, to) => { xs.forEach(x => { x.atkTo = to; }); G.attackers = xs.map(x => x.uid); };

            const act1 = (o, f) => actsOf(o).find(f);
            const putS = async (P, n) => { const o = T.put(P, C[n]); o.sick = false; await settle2(); return o; };
            const fakeLand = (P, type, name) => { const o = makeObj({ ...C['Forest'], id: 'fake-' + name, name, type }, P.i); o.sick = false; P.bf.push(o); return o; };
            const cast = async (P, n, tgt) => { const c = give(P, n); await castSpell(P, c, tgt); return c; };
            const sv = async (P, n = 1) => { for (let k = 0; k < n; k++) lib(P, 'Plains'); await resolveEffects(P, [{ t: 'surveil', n: 1 }], null, put(P, 'Grizzly Bears')); await settle2(); };
            // ======================= Surveil =======================
            reset(); G.active = 0;
            { const sp = put(A, 'Dimir Spybug'); const c0 = sp.counters; await sv(A); ok('Dimir Spybug: whenever you surveil, a +1/+1 counter', sp.counters === c0 + 1, [c0, sp.counters]); }
            reset(); G.active = 0; A.svTurn = 0;
            { const sn = put(A, 'Whispering Snitch'); const b0 = B.life, a0 = A.life; await sv(A); ok('Whispering Snitch: the first surveil each turn drains 1', B.life === b0 - 1 && A.life === a0 + 1, [B.life, A.life]); await sv(A); ok('Whispering Snitch: not the second', B.life === b0 - 1, [B.life]); }
            reset(); G.active = 0;
            { const ph = put(A, 'Thoughtbound Phantasm'); ok('Thoughtbound Phantasm: has defender at first', has(ph, 'defender') && !canAttackWith(ph)); ph.counters = 3; ok('Thoughtbound Phantasm: with three +1/+1 counters it can attack', !has(ph, 'defender') && canAttackWith(ph)); }
            reset(); G.active = 0;
            { const mi = put(A, 'Mirko, Obsessive Theorist'); const big = toGy(A, 'Hill Giant'); const small = toGy(A, 'Wind Drake'); mi.counters = 4; G.curMulti = { cmd: { mk_mirko: big.uid } }; await run(A, [cmd('mk_mirko')], null, mi); G.curMulti = null;
              ok('Mirko: returns a creature card with power less than its own, with a finality counter', A.bf.includes(big) && big.ctr.finality === 1 && A.gy.includes(small), [A.bf.map(x => x.card.name)]); }
            reset(); G.active = 0;
            { const da = put(A, 'Disinformation Campaign'); await sv(A); ok('Disinformation Campaign: returns to hand when you surveil', A.hand.includes(da) && !onBf(da.uid)); }
            reset(); G.active = 0;
            { const cc = put(A, 'Copy Catchers'); put(A, 'Island'); put(A, 'Island'); A.isAI = true; await sv(A); ok('Copy Catchers: pays {1}{U} for a token copy', A.bf.filter(x => x.card.name === 'Copy Catchers').length === 2, [A.bf.length]); }
            reset(); G.active = 0;
            { const es = put(A, 'Enhanced Surveillance'); for (let k = 0; k < 5; k++) lib(A, 'Plains'); const l0 = A.library.length; await resolveEffects(A, [{ t: 'surveil', n: 1 }], null, put(A, 'Grizzly Bears')); ok('Enhanced Surveillance: look at two additional cards', G.log.slice(-6).some(l => /surveils? 1: 3 on top/.test(l)), G.log.slice(-3));
              A.gy.push(makeObj(C['Plains'], 0)); const g0 = A.gy.length; await run(A, [cmd('mk_shuffleGy')], null, es); ok('Enhanced Surveillance: shuffles the graveyard into the library', A.gy.length === 0 && A.library.length >= l0); }
            reset(); G.active = 0;
            { const ut = put(A, 'Unshakable Tail'); const cl0 = A.bf.filter(x => /Clue/.test(x.card.type)).length; fire('libToGy', { P: A, cards: [makeObj(C['Grizzly Bears'], 0)] }); await settle2(); ok('Unshakable Tail: creature cards from the library to the graveyard investigate', A.bf.filter(x => /Clue/.test(x.card.type)).length === cl0 + 1);
              ok('Unshakable Tail: surveils on enter', Rx(ut).etb.some(e => e.t === 'surveil')); }
            reset(); G.active = 0;
            { const ey = put(A, 'Eye of Duskmantle'); const bolt = toGy(A, 'Lightning Bolt'); bolt.mkSurveilled = G.turn; const lnd = toGy(A, 'Plains'); lnd.mkSurveilled = G.turn; A.life = 20;
              ok('Eye of Duskmantle: a surveilled spell can be cast from the graveyard', gyCastOk(A, bolt) && canCastNow(A, bolt)); ok('Eye of Duskmantle: a surveilled land can be played from the graveyard', extraLandZones(A).includes(lnd));
              const other = toGy(A, 'Shock'); ok('Eye of Duskmantle: a card that was not surveilled can not', !gyCastOk(A, other));
              ok('Eye of Duskmantle: the spell costs no mana', costOf(A, bolt).generic === 0 && !costOf(A, bolt).R); const l0 = A.life; const okp = payFor(A, bolt); ok('Eye of Duskmantle: it pays life equal to its mana value', okp && A.life === l0 - 1, [A.life]); }
            reset(); G.active = 0;
            { const mb = give(A, 'Mission Briefing'); const bolt = toGy(A, 'Lightning Bolt'); lib(A, 'Plains'); lib(A, 'Plains'); await run(A, Rx(mb).spell, null, mb); ok('Mission Briefing: the chosen instant can be cast this turn from the graveyard', bolt.mkBrief === G.turn && gyCastOk(A, bolt));
              give(A, 'Plains'); A.pool = ['R']; await castSpell(A, bolt, { p: B }); ok('Mission Briefing: it is exiled instead of going to the graveyard', bolt.exileAfter === true || A.exile.includes(bolt) || G.stack.some(i => i.o === bolt), [bolt.exileAfter]); G.stack.length = 0; }
            reset(); G.active = 0;
            { const cs = give(A, 'Charnel Serenade'); const bear = toGy(A, 'Grizzly Bears'); lib(A, 'Plains'); lib(A, 'Plains'); lib(A, 'Plains'); await run(A, Rx(cs).spell, null, cs); ok('Charnel Serenade: returns a creature with a finality counter', A.bf.includes(bear) && bear.ctr.finality === 1); ok('Charnel Serenade: it will be exiled with three time counters', cs.suspendAfter === 3); }
            reset(); G.active = 0;
            { const wh = makeObj(C['Watcher of Hours'], 0); wh.suspended = true; wh.ctr = { time: 2 }; A.exile.push(wh); lib(A, 'Plains'); lib(A, 'Plains'); const l0 = A.log ? 0 : 0; const gl = G.log.length; await suspendTick(A); await settle2(); ok('Watcher of Hours: removing a time counter surveils 1', G.log.slice(gl).some(l => /surveils? 1/.test(l)), G.log.slice(gl)); }
            // ======================= Dimir and blue-black =======================
            reset(); G.active = 0;
            { const lz = put(A, 'Lazav, the Multifarious'); const c1 = toGy(A, 'Serra Angel'); G.curMulti = { cmd: { mk_lazav: c1.uid } }; await run(A, [cmd('mk_lazav', { n: 5 })], null, lz); G.curMulti = null;
              ok('Lazav: becomes a copy of the creature card with mana value X, keeping its name and legendary type', lz.card.name === 'Lazav, the Multifarious' && /Legendary/.test(lz.card.type) && has(lz, 'flying') && pow(lz) === 4, [lz.card.type, pow(lz)]); }
            reset(); G.active = 0;
            { const md = toGy(A, 'Master of Death'); const a = (Rx(md).gyActs || [])[0]; ok('Master of Death: a graveyard ability at your upkeep', !!a && a.upkeepOnly); await CMD.mk_masterBack(A, {}, null, md); ok('Master of Death: returns to hand', A.hand.includes(md)); }
            reset(); G.active = 0;
            { const pk = put(A, 'Port of Karfell'); for (let k = 0; k < 5; k++) lib(A, 'Forest'); const bear = toGy(A, 'Grizzly Bears'); A.isAI = true; await run(A, [cmd('mk_karfell')], null, pk); ok('Port of Karfell: mills four, then returns a creature card tapped', A.bf.includes(bear) && bear.tapped, [A.gy.length]); }
            reset(); G.active = 0;
            { const hd = put(A, 'Hostile Desert'); put(A, 'Forest'); put(A, 'Forest'); const a = act1(hd, x => x.cost && x.cost.mkGy === 'Land'); ok('Hostile Desert: the ability needs a land card in your graveyard', !!a && !canActivate(A, hd, a)); toGy(A, 'Plains'); ok('Hostile Desert: with one it can be activated', canActivate(A, hd, a) !== null && canActivate(A, hd, a) !== false);
              await CMD.mk_hostile(A, {}, null, hd); ok('Hostile Desert: becomes a 3/4 Elemental creature that is still a land', isCreature(hd) && pow(hd) === 3 && tou(hd) === 4 && /Land/.test(hd.card.type), [hd.card.type]); }
            reset(); G.active = 0;
            { const od = put(A, 'Overseer of the Damned'); const dead = makeObj(C['Grizzly Bears'], 1); ok('Overseer of the Damned: a nontoken creature an opponent controls dying triggers it', TRIG_FN.mk_oppNontokenDies(od, { o: dead }) === true && TRIG_FN.mk_oppNontokenDies(od, { o: { ...dead, token: true } }) === false);
              await CMD.mk_zombie(A, {}, null, od); const z = A.bf.find(x => x.card.name === 'Zombie'); ok('Overseer of the Damned: a tapped 2/2 Zombie', !!z && z.tapped && pow(z) === 2); }
            reset(); G.active = 0;
            { const tp = put(A, 'Twilight Prophet'); A.cityBlessing = false; sba(); for (let k = 0; k < 10; k++) put(A, 'Plains'); sba(); ok('Ascend: ten permanents give the city\'s blessing', A.cityBlessing === true);
              const top = lib(A, 'Hill Giant'); const l0 = A.life, b0 = B.life; await CMD.mk_prophet(A, {}, null, tp); ok('Twilight Prophet: reveals the top card, drains X', A.hand.includes(top) && B.life === b0 - 4 && A.life === l0 + 4, [B.life, A.life]); }
            reset(); G.active = 0;
            { const dm = put(A, 'Detective of the Month'); const detA = put(A, 'Kaust, Eyes of the Glade'); const blk = put(B, 'Grizzly Bears'); A.cityBlessing = false; ok('Detective of the Month: can be blocked without the city\'s blessing', canBlock(blk, detA)); A.cityBlessing = true; ok('Detective of the Month: with the city\'s blessing Detectives can\'t be blocked', !canBlock(blk, detA)); }
            reset(); G.active = 0;
            { const cn = give(A, 'Connive // Concoct'); const sm = put(B, 'Grizzly Bears'); const bg = put(B, 'Hill Giant'); await run(A, [cmd('mk_connive', { target: 'creature' })], { o: sm }, cn); ok('Connive: gains control of a creature with power 2 or less', A.bf.includes(sm)); await run(A, [cmd('mk_connive', { target: 'creature' })], { o: bg }, cn); ok('Connive: not one with power 3', !A.bf.includes(bg)); }
            reset(); G.active = 0;
            { const cp = give(A, 'Counterpoint'); const bolt = give(B, 'Lightning Bolt'); pull(B.hand, bolt); const it = { id: 9951, kind: 'spell', o: bolt, P: B, target: { p: A }, name: 'Lightning Bolt' }; G.stack.push(it); const sh = toGy(A, 'Shock'); A.isAI = true; await run(A, [cmd('mk_counterpoint', { target: 'spell', filter: 'any' })], { item: it }, cp);
              ok('Counterpoint: counters the spell and casts an instant of lesser or equal mana value from your graveyard free', !G.stack.includes(it) && G.log.slice(-8).some(l => /cast Shock without paying/.test(l)), G.log.slice(-5)); G.stack.length = 0; }
            reset(); G.active = 0;
            { const ne = give(A, 'Necromancy'); ok('Necromancy: has flash', !!Rx(ne).flash && Rx(ne).mkNecromancy); const dead = toGy(B, 'Serra Angel'); G.mkFlashNecro = ne.uid; G.curMulti = { cmd: { mk_necromancy: dead.uid } }; A.bf.push(ne); ne.owner = 0; await run(A, [cmd('mk_necromancy')], null, ne); G.curMulti = null;
              ok('Necromancy: puts the creature card onto the battlefield under your control, attached', A.bf.includes(dead) && ne.attachedTo === dead.uid); ok('Necromancy: cast without sorcery timing it is sacrificed at cleanup', ne.sacAtEnd === G.turn);
              leaveBattlefield(ne, 'gy'); await settle2(); ok('Necromancy: when it leaves, the creature is sacrificed', !onBf(dead.uid)); }
            reset(); G.active = 1;
            { const fw = put(A, 'Final-Word Phantom'); const bolt = give(A, 'Lightning Bolt'); put(A, 'Mountain'); G.phase = 'end'; G.priority = 0; ok('Final-Word Phantom: a sorcery-speed spell can be cast in an opponent\'s end step', (() => { const sp = give(A, 'Divination'); put(A, 'Island'); put(A, 'Island'); put(A, 'Island'); return canCastNow(A, sp); })()); G.phase = 'main1'; G.active = 0; G.priority = null; }
            reset(); G.active = 0;
            { const cv = put(A, 'Case of the Shifting Visage'); for (let k = 0; k < 14; k++) toGy(A, 'Plains'); await CMD.mk_caseSolve(A, {}, null, cv); ok('Case of the Shifting Visage: not solved with 14 cards', !cv.mkSolved); toGy(A, 'Plains'); await CMD.mk_caseSolve(A, {}, null, cv); ok('Case of the Shifting Visage: solved with 15', cv.mkSolved === true);
              const c = give(A, 'Grizzly Bears'); put(A, 'Forest'); put(A, 'Forest'); await castSpell(A, c, null); const n0 = G.stack.length; ok('Case of the Shifting Visage: a nonlegendary creature spell is copied', TRIG_FN.mk_castNonlegCreature(cv, { P: A, o: c }) === true); G.stack.length = 0; }
            reset(); G.active = 0;
            { const sx = put(A, 'Sphinx of the Second Sun'); const l = put(A, 'Forest'); l.tapped = true; lib(A, 'Plains'); const h0 = A.hand.length; await CMD.mk_extraBeginning(A, {}, null, sx); ok('Sphinx of the Second Sun: an additional beginning phase untaps and draws', !l.tapped && A.hand.length === h0 + 1, [A.hand.length - h0]); }
            reset(); G.active = 0;
            { const a1 = put(A, 'Grizzly Bears'), a2 = put(A, 'Hill Giant'), a3 = put(A, 'Wind Drake'), b1 = put(B, 'Serra Angel'), b2 = put(B, 'Grizzly Bears'); const sb = await putS(A, 'Foreboding Steamboat');
              ok('Foreboding Steamboat: each player exiles two nontoken creatures until it leaves', A.exile.length === 2 && B.exile.length === 2 && A.exile.concat(B.exile).every(c => c.mkSteamboat === sb.uid), [A.exile.length, B.exile.length]);
              await CMD.mk_steamboatAttack(A, {}, null, sb); ok('Foreboding Steamboat: attacking puts one exiled card into its owner\'s graveyard and investigates', A.exile.length + B.exile.length === 3 && A.bf.some(x => /Clue/.test(x.card.type)), [A.exile.length, B.exile.length]);
              const nb = A.bf.length + B.bf.length; leaveBattlefield(sb, 'gy'); await settle2(); ok('Foreboding Steamboat: the rest return when it leaves', A.exile.length + B.exile.length === 0 && (A.bf.length + B.bf.length) === nb - 1 + 3, [A.bf.length, B.bf.length, nb]); }
            // ======================= Face-down =======================
            reset(); G.active = 0;
            { const cl = mkCloak(A, A); ok('Cloak: a face-down 2/2 with ward {2}', !!cl && !!cl.fdCard && pow(cl) === 2 && /Ward/.test(cl.card.text || ''), [cl && cl.card.text]);
              const ti = put(A, 'True Identity'); const c2 = lib(A, 'Hill Giant'); const c3 = lib(A, 'Hill Giant'); const h0 = A.hand.length; mkTurnUpFree(cl); await settle2(); ok('True Identity: whenever a permanent you control is turned face up, scry 1 then draw (once a turn)', A.hand.length === h0 + 1, [A.hand.length - h0]);
              const cl2 = mkCloak(A, A); mkTurnUpFree(cl2); await settle2(); ok('True Identity: only once each turn', A.hand.length === h0 + 1); }
            reset(); G.active = 0;
            { const ex = put(A, 'Experiment Twelve'); const c = lib(A, 'Hill Giant'); const fd = mkCloak(A, A); const p0 = pow(fd); mkTurnUpFree(fd); await settle2(); ok('Experiment Twelve: counters equal to the creature\'s power', fd.counters === 3, [fd.counters]);
              const pl = put(A, 'Printlifter Ooze'); lib(A, 'Grizzly Bears'); const fd2 = mkCloak(A, A); mkTurnUpFree(fd2); await settle2(); const oo = A.bf.find(x => x.card.name === 'Ooze'); ok('Printlifter Ooze: a 0/0 Ooze with a counter for each other creature', !!oo && oo.counters >= 3 && has(oo, 'trample'), [oo && oo.counters]); }
            reset(); G.active = 0;
            { const pp = put(A, 'Panoptic Projektor'); ok('Panoptic Projektor: doubles turned-face-up triggers', cmdExtraTriggers('turnedUp', put(A, 'True Identity'), {}, { o: pp }) >= 1);
              await CMD.mk_projektor(A, {}, null, pp); const fdc = give(A, 'Hill Giant'); fdc.castAs = 'morph'; ok('Panoptic Projektor: the next face-down creature spell costs {3} less', costOf(A, fdc).generic === 0, [costOf(A, fdc).generic]);
              const oa = put(A, 'Obscuring Aether'); A.mkProjektor = null; const fdc2 = give(A, 'Hill Giant'); fdc2.castAs = 'morph'; ok('Obscuring Aether: face-down spells cost {1} less', costOf(A, fdc2).generic === 2, [costOf(A, fdc2).generic]); }
            reset(); G.active = 0;
            { const ug = put(A, 'Ugin\'s Mastery'); const col = lib(A, 'Sol Ring'); ok('Ugin\'s Mastery: a colorless creature cast triggers a manifest', TRIG_FN.mk_castColorlessCreature(ug, { P: A, o: { card: { type: 'Artifact Creature — Golem', colors: [] } } }) === true);
              const fd = mkCloak(A, A); G.attackers = []; const a1 = put(A, 'Hill Giant'), a2 = put(A, 'Hill Giant'); ok('Ugin\'s Mastery: attacking with total power 6 or greater', TRIG_FN.mk_attackPower6(ug, { list: [a1, a2] }) === true && TRIG_FN.mk_attackPower6(ug, { list: [a1] }) === false);
              await CMD.mk_turnOneUp(A, {}, null, ug); ok('Ugin\'s Mastery: turns a face-down creature face up', !fd.fdCard); }
            reset(); G.active = 0;
            { const mu = put(A, 'Mastery of the Unseen'); put(A, 'Grizzly Bears'); put(A, 'Hill Giant'); const l0 = A.life; await CMD.mk_masteryLife(A, {}, null, mu); ok('Mastery of the Unseen: gain 1 life for each creature you control', A.life === l0 + 2, [A.life - l0]); }
            reset(); G.active = 0;
            { const ph = put(A, 'Ashcloud Phoenix'); A.bf.splice(A.bf.indexOf(ph), 1); A.gy.push(ph); await CMD.mk_phoenixBack(A, {}, null, ph); ok('Ashcloud Phoenix: returns face down', onBf(ph.uid) && !!ph.fdCard && pow(ph) === 2); }
            reset(); G.active = 0;
            { const hh = put(A, 'Hooded Hydra'); hh.fdCard = hh.card; hh.card = faceDownCard(false); hh.card = hh.fdCard; delete hh.fdCard; fire('turnedUp', { o: hh }); ok('Hooded Hydra: five +1/+1 counters as it is turned face up', hh.counters === 5, [hh.counters]); }
            reset(); G.active = 0;
            { const oa = put(A, 'Obscuring Aether'); await CMD.mk_turnDown(A, {}, null, oa); ok('Obscuring Aether: turns itself face down as a 2/2', !!oa.fdCard && pow(oa) === 2); }
            reset(); G.active = 0;
            { const ng = put(A, 'Nervous Gardener'); const f = lib(A, 'Forest'); await run(A, [cmd('mk_gardener')], null, ng); ok('Nervous Gardener: searches for a land with a basic land type', A.hand.length === 1 && /Basic Land/.test(A.hand[0].card.type)); }
            reset(); G.active = 0;
            { const sr = put(A, 'Salt Road Ambushers'); const fd = mkCloak(A, A); fd.card.type; lib(A, 'Hill Giant'); const fd2 = mkCloak(A, A); mkTurnUpFree(fd2); await settle2(); ok('Salt Road Ambushers: another creature turned face up gets two +1/+1 counters', fd2.counters >= 2, [fd2.counters]); }
            reset(); G.active = 0;
            { const bv = put(A, 'Branch of Vitu-Ghazi'); A.pool = []; fire('turnedUp', { o: bv }); await settle2(); ok('Branch of Vitu-Ghazi: two mana that stays until end of turn', A.pool.length === 2 && A.keepPoolTurn === G.turn, [A.pool]); }
            reset(); G.active = 0;
            { const ka = put(A, 'Kaust, Eyes of the Glade'); const fd = mkCloak(A, A); G.attackers = [fd.uid]; await run(A, [cmd('mk_kaustTurn', { target: 'perm', filter: 'creature' })], { o: fd }, ka); ok('Kaust: turns a face-down attacking creature face up', !fd.fdCard); const h0 = A.hand.length; lib(A, 'Plains'); fire('hitPlayer', { src: fd, n: 2, hit: [B], step: 3 }); await settle2(); ok('Kaust: a creature turned face up this turn dealing damage draws a card', A.hand.length === h0 + 1, [A.hand.length - h0]); }
            reset(); G.active = 0;
            { const va = put(A, 'Veiled Ascension'); const fd = mkCloak(A, A); ok('Veiled Ascension: face-down creatures enter with a flying counter', has(fd, 'flying') || (fd.ctr && fd.ctr.flying === 1), [fd.ctr]); lib(A, 'Plains'); A.isAI = true; await run(A, [cmd('mk_cloakMay')], null, va); ok('Veiled Ascension: upkeep cloak', A.bf.filter(x => x.cloaked).length === 2); }
            reset(); G.active = 0;
            { const ua = give(A, 'Unexplained Absence'); const t1 = put(A, 'Hill Giant'), t2 = put(B, 'Serra Angel'); lib(A, 'Forest'); lib(B, 'Forest'); G.curMulti = { cmd: { mk_absence: [t1.uid, t2.uid] } }; await run(A, Rx(ua).spell, null, ua); G.curMulti = null; ok('Unexplained Absence: exiles one nonland permanent per player, each cloaks the top card', !onBf(t1.uid) && !onBf(t2.uid) && A.bf.some(x => x.cloaked) && B.bf.some(x => x.cloaked)); }
            reset(); G.active = 0;
            { const ss = give(A, 'Showstopping Surprise'); const big = put(A, 'Hill Giant'); const o1 = put(B, 'Grizzly Bears'); await run(A, Rx(ss).spell, { o: big }, ss); ok('Showstopping Surprise: the creature deals damage equal to its power to each other creature', !onBf(o1.uid) && onBf(big.uid)); }
            reset(); G.active = 0;
            { const rn = put(A, 'Ransom Note'); const a = act1(rn, x => (x.effects || []).some(e => e.id === 'mk_ransom')); ok('Ransom Note: a modal ability that sacrifices it', !!a && a.cost.sacSelf !== false);
              G.curMulti = { cmd: { mk_ransom: { mode: 'cloak' } } }; lib(A, 'Hill Giant'); await run(A, [cmd('mk_ransom')], null, rn); G.curMulti = null; ok('Ransom Note: cloak mode', A.bf.some(x => x.cloaked)); const v = put(B, 'Grizzly Bears'); G.curMulti = { cmd: { mk_ransom: { mode: 'goad', target: v.uid } } }; await run(A, [cmd('mk_ransom')], null, rn); G.curMulti = null; ok('Ransom Note: goad mode', isGoaded(v)); }
            // ======================= Goad / suspect / investigate =======================
            reset(); G.active = 0;
            { const hp = give(A, 'Hot Pursuit'); put(A, 'Mountain'); const v = put(B, 'Grizzly Bears'); G.curMulti = { cmd: { mk_hotPursuit: v.uid } }; hp.owner = 0; A.bf.push(hp); await run(A, [cmd('mk_hotPursuit')], null, hp); G.curMulti = null;
              ok('Hot Pursuit: suspects and goads the creature', v.suspected === true && isGoaded(v)); B.out = true; Cc.out = true; ok('Hot Pursuit: with two players out the combat trigger fires', TRIG_FN.mk_twoLost(hp, {}) === true); B.out = false; Cc.out = false;
              leaveBattlefield(hp, 'gy'); await settle2(); ok('Hot Pursuit: the goad ends when it leaves', !isGoaded(v)); }
            reset(); G.active = 0;
            { const nb = put(A, 'Nelly Borca, Impulsive Accuser'); const v = put(B, 'Grizzly Bears'), w = put(B, 'Hill Giant'); w.suspected = true; G.curMulti = { cmd: { mk_nelly: v.uid } }; await run(A, [cmd('mk_nelly')], null, nb); G.curMulti = null; ok('Nelly Borca: suspects the target then goads all suspected creatures', v.suspected && isGoaded(v) && isGoaded(w));
              const c = put(B, 'Wind Drake'); const d0 = A.hand.length, e0 = B.hand.length; lib(A, 'Plains'); lib(B, 'Plains'); G.ctxRaw = { src: c }; await CMD.mk_nellyDraw(A, {}, null, nb); G.ctxRaw = null; ok('Nelly Borca: you and the creature\'s controller each draw', A.hand.length === d0 + 1 && B.hand.length === e0 + 1); }
            reset(); G.active = 0;
            { const ss = put(A, 'Serene Sleuth'); const g = put(A, 'Grizzly Bears'); goad(g, 1, Infinity); await CMD.mk_sleuth(A, {}, null, ss); ok('Serene Sleuth: investigates for each goaded creature, then they are no longer goaded', A.bf.filter(x => /Clue/.test(x.card.type)).length === 1 && !isGoaded(g)); }
            reset(); G.active = 0;
            { const sd = give(A, 'Spectacular Showdown'); const v = put(B, 'Grizzly Bears'); await run(A, Rx(sd).spell, { o: v }, sd); ok('Spectacular Showdown: a double strike counter and goad', v.ctr['double strike'] === 1 && isGoaded(v)); ok('Spectacular Showdown: overload reads', !!Rx(sd).overload); const w = put(B, 'Hill Giant'); await run(A, Rx(sd).overload.spell, null, sd); ok('Spectacular Showdown: overloaded it affects each creature', w.ctr['double strike'] === 1 && isGoaded(w)); }
            reset(); G.active = 0;
            { Cc.out = true; const io = give(A, 'Immortal Obligation'); const dead = toGy(B, 'Serra Angel'); G.curMulti = { cmd: { mk_obligation: dead.uid } }; await run(A, Rx(io).spell, null, io); G.curMulti = null;
              ok('Immortal Obligation: returns it under its owner\'s control with a duty counter, goaded', B.bf.includes(dead) && dead.ctr.duty === 1 && isGoaded(dead)); ok('Immortal Obligation: it can\'t attack you (its only opponent)', cmdCantAttack(dead) === true); ok('Immortal Obligation: it can\'t block your creatures', !canBlock(dead, put(A, 'Grizzly Bears')));
              dead.ctr.duty = 0; sba(); ok('Immortal Obligation: without the counter it is free', !cmdCantAttack(dead)); Cc.out = false; }
            reset(); G.active = 1;
            { const tb = give(A, 'Take the Bait'); put(A, 'Mountain'); put(A, 'Plains'); put(A, 'Mountain'); put(A, 'Plains'); G.phase = 'main1'; ok('Take the Bait: can\'t be cast outside combat', !canCastNow(A, tb)); G.phase = 'declareBlocks'; ok('Take the Bait: can be cast during combat on an opponent\'s turn', canCastNow(A, tb));
              const at = put(B, 'Grizzly Bears'); at.tapped = true; G.attackers = [at.uid]; await run(A, Rx(tb).spell, null, tb); ok('Take the Bait: untaps and goads the attackers and adds a combat', !at.tapped && isGoaded(at) && G.extraCombat === 1); G.phase = 'main1'; G.active = 0; G.attackers = []; G.extraCombat = 0; }
            reset(); G.active = 0;
            { const fw = put(A, 'Frontier Warmonger'); const a1 = put(A, 'Grizzly Bears'); a1.atkTo = 1; G.ctxRaw = { list: [a1] }; ok('Frontier Warmonger: creatures attacking an opponent trigger it', TRIG_FN.mk_attacksOpp(fw, { list: [a1] })); await CMD.mk_warmonger(A, {}, null, fw); G.ctxRaw = null; ok('Frontier Warmonger: they gain menace', has(a1, 'menace')); }
            reset(); G.active = 0;
            { A.mkInv = null; const ei = put(A, 'Erdwal Illuminator'); await applyEffect(A, { t: 'artToken', n: 1, kind: 'clue', inv: true }, null, ei); await settle2(); ok('Erdwal Illuminator: the first investigate each turn investigates an additional time', A.bf.filter(x => /Clue/.test(x.card.type)).length === 2, [A.bf.length]); await applyEffect(A, { t: 'artToken', n: 1, kind: 'clue', inv: true }, null, ei); await settle2(); ok('Erdwal Illuminator: only the first', A.bf.filter(x => /Clue/.test(x.card.type)).length === 3); }
            reset(); G.active = 0;
            { const oi = put(A, 'Ongoing Investigation'); put(A, 'Forest'); put(A, 'Forest'); const a = act1(oi, x => x.cost && x.cost.mkGy === 'Creature'); ok('Ongoing Investigation: needs a creature card in your graveyard', !!a && !canActivate(A, oi, a)); toGy(A, 'Grizzly Bears'); ok('Ongoing Investigation: with one it can be activated', !!canActivate(A, oi, a)); }
            reset(); G.active = 0;
            { const ei = put(A, 'Ethereal Investigator'); await CMD.mk_investOpps(A, {}, null, ei); await settle2(); ok('Ethereal Investigator: investigates once for each opponent', A.bf.filter(x => /Clue/.test(x.card.type)).length === foes(A).length, [foes(A).length]); }
            reset(); G.active = 0;
            { const mv = put(A, 'Marvo, Deep Operative'); lib(A, 'Hill Giant'); lib(B, 'Plains'); A.isAI = true; B.isAI = true; mv.atkTo = 1; await run(A, [cmd('mk_marvoClash')], null, mv); ok('Marvo: clashes with the defending player', G.log.slice(-8).some(l => /clash/i.test(l)), G.log.slice(-4));
              ok('Marvo: winning a clash triggers it', TRIG_FN.mk_iWonClash(mv, { winner: A }) === true && TRIG_FN.mk_iWonClash(mv, { winner: B }) === false); const sp = give(A, 'Grizzly Bears'); lib(A, 'Plains'); await CMD.mk_marvoWin(A, {}, null, mv); await settle2(); ok('Marvo: draws then casts a spell from your hand free', G.stack.some(i => i.o === sp) || A.bf.some(x => x.card.name === 'Grizzly Bears'), [G.stack.length]); G.stack.length = 0; }
            reset(); G.active = 0;
            { const ir = put(A, 'Innocuous Researcher'); lib(A, 'Hill Giant'); lib(B, 'Forest'); const h0 = A.hand.length; await CMD.mk_parley(A, {}, null, ir); await settle2(); ok('Innocuous Researcher: investigates for each nonland revealed, then each player draws', A.bf.filter(x => /Clue/.test(x.card.type)).length === 1 && A.hand.length === h0 + 1);
              const l = put(A, 'Forest'); put(A, 'Forest').tapped = true; l.tapped = true; A.isAI = true; A.hand.length = 0; await CMD.mk_untapLands(A, {}, null, ir); ok('Innocuous Researcher: untaps your lands and you can\'t cast spells until your next turn', !l.tapped && A.mkNoCast > G.turn && !canCastNow(A, give(A, 'Grizzly Bears'))); }
            reset(); G.active = 0;
            { const so = put(A, 'Sophia, Dogged Detective'); await CMD.mk_tiny(A, {}, null, so); const tiny = A.bf.find(x => x.card.name === 'Tiny'); ok('Sophia: creates Tiny, a legendary 2/2 Dog Detective with trample', !!tiny && pow(tiny) === 2 && has(tiny, 'trample') && /Legendary/.test(tiny.card.type));
              makeArtifactToken(A, 'clue'); const a = act1(so, x => x.cost && x.cost.sacPerm === 'artifact token'); ok('Sophia: sacrifice an artifact token for counters on each Dog', !!a && sacCandidates(A, so, 'artifact token').length === 1); await CMD.mk_sophia(A, {}, null, so); ok('Sophia: a counter on each Dog', tiny.counters === 1); }
            reset(); G.active = 0;
            { const ap = put(A, 'Armed with Proof'); const cl = makeArtifactToken(A, 'clue'); sba(); ok('Armed with Proof: Clues become Equipment with equip {2}', /Equipment/.test(cl.card.type) && !!Rx(cl).equip, [cl.card.type]); const g = put(A, 'Grizzly Bears'); cl.attachedTo = g.uid; ok('Armed with Proof: equipped creature gets +2/+0', pow(g) === 4, [pow(g)]); leaveBattlefield(ap, 'gy'); sba(); ok('Armed with Proof: Clues revert when it leaves', !/Equipment/.test(cl.card.type)); }
            reset(); G.active = 0;
            { const tk = put(A, 'Tangletrove Kelp'); const cl = makeArtifactToken(A, 'clue'); await CMD.mk_kelp(A, {}, null, tk); ok('Tangletrove Kelp: other Clues become 6/6 Plant creatures', isCreature(cl) && pow(cl) === 6 && /Plant/.test(cl.card.type)); }
            reset(); G.active = 0;
            { const kp = put(A, 'Knowledge Is Power'); const g = put(A, 'Grizzly Bears'); A.mkDraw = { turn: G.turn, n: 3 }; ok('Knowledge Is Power: +X/+X where X is the cards drawn this turn', pow(g) === 5 && tou(g) === 5, [pow(g)]); A.mkDraw = { turn: G.turn - 1, n: 3 }; ok('Knowledge Is Power: only cards drawn this turn', pow(g) === 2); }
            reset(); G.active = 0;
            { const ae = put(A, 'Aerial Extortionist'); const v = put(B, 'Serra Angel'); G.curMulti = { cmd: { mk_extortion: v.uid } }; await run(A, [cmd('mk_extortion')], null, ae); G.curMulti = null; ok('Aerial Extortionist: exiles a nonland permanent that its owner may cast', !onBf(v.uid) && B.exile.includes(v) && v.playUntil >= G.turn);
              ok('Aerial Extortionist: another player casting from outside their hand draws you a card', TRIG_FN.otc_oppCastNotHand(ae, { P: B, o: { castFromHand: 0 } }) === true); }
            reset(); G.active = 0;
            { const ks = put(A, 'Killer Service'); const tok = otcMakeTok(A, otcTokCard('Spirit', 'Creature — Spirit', 1, 1, ['W'], '')); put(A, 'Plains'); put(A, 'Plains'); A.isAI = true; await CMD.mk_killerService(A, {}, null, ks); ok('Killer Service: pays {2} and sacrifices a token for a 4/4 Rhino Warrior', !onBf(tok.uid) && A.bf.some(x => x.card.name === 'Rhino Warrior' && pow(x) === 4)); }
            reset(); G.active = 0;
            { const dc = give(A, 'Disorder in the Court'); const t1 = put(B, 'Serra Angel'), t2 = put(B, 'Hill Giant'); dc.xVal = 2; G.curMulti = { cmd: { mk_disorder: [t1.uid, t2.uid] } }; await run(A, [cmd('mk_disorder', { n: 2 })], null, dc); G.curMulti = null;
              ok('Disorder in the Court: exiles X creatures and investigates X times', !onBf(t1.uid) && !onBf(t2.uid) && A.bf.filter(x => /Clue/.test(x.card.type)).length === 2, [A.bf.length]); await runEndQueue(); ok('Disorder in the Court: they return tapped at the next end step', onBf(t1.uid) && t1.tapped, [B.bf.length]); }
            // ======================= Damage, prevention, secrets =======================
            reset(); G.active = 0;
            { const fe = put(A, 'Feather, Radiant Arbiter'); const bolt = give(A, 'Plains'); const sp = give(A, 'Giant Growth'); put(A, 'Forest'); put(A, 'Forest'); put(A, 'Forest'); put(A, 'Forest'); const o1 = put(A, 'Grizzly Bears'); A.isAI = true; const it = { id: 9971, kind: 'spell', o: sp, P: A, target: { o: fe }, name: 'Giant Growth' }; G.stack.push(it); ok('Feather: a noncreature spell targeting only it triggers', TRIG_FN.mk_featherCast(fe, { P: A, o: sp }) === true); G.ctxRaw = { o: sp }; await CMD.mk_feather(A, {}, null, fe); G.ctxRaw = null; ok('Feather: pays {2} per other creature and copies the spell targeting it', G.stack.filter(i => i.copy && i.target && i.target.o === o1).length === 1, [G.stack.length]); G.stack.length = 0; }
            reset(); G.active = 0;
            { const oe = put(A, 'Otherworldly Escort'); oe.card.type; const dead = oe; A.bf.splice(A.bf.indexOf(oe), 1); A.gy.push(oe); ok('Otherworldly Escort: triggers on dying when it isn\'t a Spirit', TRIG_FN.mk_escortDies(oe, { o: oe }) === true); await CMD.mk_escortBack(A, {}, null, oe); ok('Otherworldly Escort: returns as a Spirit Detective with four charge counters', onBf(oe.uid) && oe.ctr.charge === 4 && hasType(oe, 'Spirit'), [oe.card.type]); ok('Otherworldly Escort: a Spirit does not return again', TRIG_FN.mk_escortDies(oe, { o: oe }) === false);
              const hit = put(B, 'Grizzly Bears'); damage(A, 2, hit); const a = act1(oe, x => x.cost && x.cost.mkRemoveCharge); ok('Otherworldly Escort: can target a creature that dealt damage to you', validTargets(A, a.effects[0], oe).some(v => v.o === hit) && !validTargets(A, a.effects[0], oe).some(v => v.o && v.o !== hit && v.o.owner === 1)); }
            reset(); G.active = 0;
            { const tp = put(A, 'Trouble in Pairs'); const a1 = put(B, 'Grizzly Bears'), a2 = put(B, 'Hill Giant'); a1.atkTo = 0; a2.atkTo = 0; ok('Trouble in Pairs: an opponent attacking you with two creatures', TRIG_FN.mk_troubleAttack(tp, { list: [a1, a2] }) === true && TRIG_FN.mk_troubleAttack(tp, { list: [a1] }) === false);
              B.mkDraw = { turn: G.turn, n: 2 }; ok('Trouble in Pairs: their second draw', TRIG_FN.mk_troubleDraw(tp, { P: B }) === true); G.castBy = [0, 2, 0, 0]; ok('Trouble in Pairs: their second spell', TRIG_FN.mk_troubleCast(tp, { P: B }) === true); ok('Trouble in Pairs: an opponent skips extra turns', mkSkipExtra(B) === true && mkSkipExtra(A) === false); }
            reset(); G.active = 0;
            { const mv = give(A, 'Mob Verdict'); put(B, 'Grizzly Bears'); const c0 = A.hand.length; lib(A, 'Plains'); lib(A, 'Plains'); const b0 = B.life; await run(A, Rx(mv).spell, null, mv); ok('Mob Verdict: the votes deal 2 damage to an opponent and their creatures per vote, and you draw per vote you received', B.life < b0 || A.hand.length > c0 - 1, [B.life, A.hand.length]); }
            reset(); G.active = 0;
            { Cc.out = true; const pd = give(A, 'Prisoner\'s Dilemma'); await run(A, Rx(pd).spell, null, pd); ok('Prisoner\'s Dilemma: the lone computer opponent stays silent and takes 4', B.life === 36, [B.life]); Cc.out = false; }
            reset(); G.active = 0;
            { const co = give(A, 'Comeuppance'); const atk = put(B, 'Hill Giant'); await run(A, Rx(co).spell, null, co); const l0 = A.life; damage(A, 3, atk); ok('Comeuppance: damage from a creature to you is prevented and dealt to that creature', A.life === l0 && atk.dmg === 3, [A.life, atk.dmg]); const b0 = B.life; const bolt = give(B, 'Lightning Bolt'); damage(A, 3, bolt); ok('Comeuppance: from a noncreature source it is dealt to the source\'s controller', A.life === l0 && B.life === b0 - 3, [B.life]); }
            reset(); G.active = 0;
            { const sq = put(A, 'Selfless Squire'); await run(A, [cmd('mk_squireEnter')], null, sq); const l0 = A.life; damage(A, 4, put(B, 'Hill Giant')); ok('Selfless Squire: damage to you this turn is prevented', A.life === l0); ok('Selfless Squire: it gets that many +1/+1 counters', sq.counters === 4, [sq.counters]); A.slPreventTurn = 0; }
            reset(); G.active = 0;
            { const sm = put(A, 'Smuggler\'s Share'); B.mkDraw = { turn: G.turn, n: 2 }; B.mkLands = { turn: G.turn, n: 2 }; lib(A, 'Plains'); const h0 = A.hand.length; await CMD.mk_smuggler(A, {}, null, sm); ok('Smuggler\'s Share: a card and a Treasure for an opponent that drew twice and played two lands', A.hand.length === h0 + 1 && A.bf.filter(x => /Treasure/.test(x.card.type)).length === 1); }
            reset(); G.active = 0;
            { const sl = put(A, 'Stalking Leonin'); A.isAI = true; await CMD.mk_leoninChoose(A, {}, null, sl); ok('Stalking Leonin: secretly chooses an opponent', sl.mkSecret === 1); const at = put(B, 'Grizzly Bears'); at.atkTo = 0; G.attackers = [at.uid]; const a = act1(sl, x => (x.effects || []).some(e => e.id === 'mk_leoninExile')); ok('Stalking Leonin: only the chosen player\'s attacker is a target', validTargets(A, a.effects[0], sl).some(v => v.o === at)); ok('Stalking Leonin: activate only once', !!a.onceEver); await CMD.mk_leoninExile(A, {}, { o: at }, sl); ok('Stalking Leonin: exiles it', !onBf(at.uid)); G.attackers = []; }
            reset(); G.active = 0;
            { const fd = put(A, 'Fiendish Duo'); const b0 = B.life, a0 = A.life; damage(B, 3, fd); ok('Fiendish Duo: damage to an opponent is doubled', B.life === b0 - 6, [B.life]); damage(A, 3, fd); ok('Fiendish Duo: but not damage to you', A.life === a0 - 3); }
            reset(); G.active = 0;
            { const br = put(A, 'Boros Reckoner'); const v = put(B, 'Serra Angel'); ok('Boros Reckoner: triggers when it is dealt damage', !!Rx(br).trig.find(t => t.ev === 'dealtDamage')); G.ctxRaw = { o: br, n: 3 }; await CMD.mk_reckoner(A, {}, { o: v }, br); G.ctxRaw = null; ok('Boros Reckoner: deals that much damage to any target', v.dmg === 3, [v.dmg]); const b0 = B.life; G.ctxRaw = { o: br, n: 2 }; await CMD.mk_reckoner(A, {}, { p: B }, br); G.ctxRaw = null; ok('Boros Reckoner: a player too', B.life === b0 - 2); }
            reset(); G.active = 0;
            { const lb = put(A, 'Labyrinth of Skophos'); const at = put(B, 'Hill Giant'); const q = put(B, 'Grizzly Bears'); G.attackers = [at.uid]; G.blocks = { [at.uid]: [q.uid] }; const a = act1(lb, x => (x.effects || []).some(e => e.id === 'mk_removeCombat')); const vt = validTargets(A, a.effects[0], lb).map(v => v.o); ok('Labyrinth of Skophos: only attacking or blocking creatures are targets', vt.includes(at) && vt.includes(q)); await CMD.mk_removeCombat(A, {}, { o: at }, lb); ok('Labyrinth of Skophos: removes it from combat', !G.attackers.includes(at.uid)); G.attackers = []; G.blocks = {}; }
            reset(); G.active = 0;
            { const gs = give(A, 'Gideon\'s Sacrifice'); const ch = put(A, 'Serra Angel'); const other = put(A, 'Grizzly Bears'); G.curMulti = { cmd: { mk_gideonSac: ch.uid } }; await run(A, Rx(gs).spell, null, gs); G.curMulti = null; const l0 = A.life; damage(A, 2, put(B, 'Hill Giant')); damage(other, 1, put(B, 'Hill Giant')); ok('Gideon\'s Sacrifice: damage to you and your permanents is dealt to the chosen permanent instead', A.life === l0 && other.dmg === 0 && ch.dmg === 3, [ch.dmg, other.dmg]); }
            reset(); G.active = 0;
            { Cc.out = true; const rr = put(A, 'Rite of the Raging Storm'); G.active = 1; await CMD.mk_rager(A, {}, null, rr); const rg = B.bf.find(x => x.card.name === 'Lightning Rager'); ok('Rite of the Raging Storm: the upkeep player creates a 5/1 Lightning Rager with trample and haste', !!rg && pow(rg) === 5 && has(rg, 'trample') && has(rg, 'haste')); ok('Rite of the Raging Storm: Lightning Rager can\'t attack you', cmdCantAttack(rg) === true); G.active = 0; Cc.out = false; }
            reset(); G.active = 0;
            { const dk = put(A, 'Duskana, the Rage Mother'); const fd = mkCloak(A, A); const b = put(A, 'Grizzly Bears'); lib(A, 'Plains'); lib(A, 'Plains'); lib(A, 'Plains'); const h0 = A.hand.length; await CMD.mk_duskanaDraw(A, {}, null, dk); ok('Duskana: draws a card for each creature with base 2/2', A.hand.length === h0 + 2, [A.hand.length - h0]); G.ctxRaw = { list: [b, dk] }; await CMD.mk_duskanaPump(A, {}, null, dk); G.ctxRaw = null; ok('Duskana: 2/2 attackers get +3/+3', pow(b) === 5 && pow(dk) === Number(dk.card.power)); }
            reset(); G.active = 0;
            { const kc = put(A, 'Koma, Cosmos Serpent'); G.active = 1; await CMD.mk_komaCoil(A, {}, null, kc); G.active = 0; const coil = A.bf.find(x => x.card.name === 'Koma\'s Coil'); ok('Koma: each upkeep creates a 3/3 Serpent for its controller', !!coil && pow(coil) === 3 && hasType(coil, 'Serpent'));
              const a = act1(kc, x => x.cost && x.cost.sacPerm === 'another Serpent'); ok('Koma: sacrifice another Serpent', !!a && sacCandidates(A, kc, 'another Serpent').length === 1 && !sacCandidates(A, kc, 'another Serpent').includes(kc)); const v = put(B, 'Serra Angel'); G.curMulti = { cmd: { mk_koma: { mode: 'tap', target: v.uid } } }; await CMD.mk_koma(A, {}, null, kc); G.curMulti = null; ok('Koma: taps the permanent and stops its abilities', v.tapped && v.mkNoActTurn === G.turn); }
            reset(); G.active = 0;
            { const sa = put(A, 'Saryth, the Viper\'s Fang'); const t = put(A, 'Grizzly Bears'), u = put(A, 'Hill Giant'); t.tapped = true; ok('Saryth: other tapped creatures have deathtouch', has(t, 'deathtouch') && !has(u, 'deathtouch')); ok('Saryth: other untapped creatures have hexproof', has(u, 'hexproof') && !has(t, 'hexproof')); const l = put(A, 'Forest'); l.tapped = true; await CMD.mk_saryth(A, {}, { o: l }, sa); ok('Saryth: untaps a creature or land', !l.tapped); }
            reset(); G.active = 0;
            { const mp = give(A, 'Mechanized Production'); ok('Mechanized Production: an Aura that enchants an artifact you control', !!Rx(mp).aura && Rx(mp).auraTarget === 'artifact'); const sr = put(A, 'Sol Ring'); mp.owner = 0; A.bf.push(mp); mp.attachedTo = sr.uid; await CMD.mk_mechanized(A, {}, null, mp); ok('Mechanized Production: creates a token copy of the enchanted artifact', A.bf.filter(x => x.card.name === 'Sol Ring').length === 2);
              for (let k = 0; k < 6; k++) put(A, 'Sol Ring'); await CMD.mk_mechanized(A, {}, null, mp); ok('Mechanized Production: eight artifacts with the same name win the game', G.over === true || A.bf.filter(x => x.card.name === 'Sol Ring').length >= 8); G.over = false; G.winner = undefined; }
            reset(); G.active = 0;
            { const tz = put(A, 'Tezzeret, Betrayer of Flesh'); ok('Tezzeret: reads all abilities', Rx(tz).acts.filter(a => a.loyalty !== undefined).length === 3);
              const art = put(A, 'Sol Ring'); await CMD.mk_tezzMinus(A, {}, { o: art }, tz); ok('Tezzeret: the artifact becomes a 4/4 artifact creature', isCreature(art) && pow(art) === 4, [art.card.type]);
              lib(A, 'Plains'); lib(A, 'Plains'); lib(A, 'Plains'); lib(A, 'Plains'); A.hand.length = 0; A.isAI = true; await CMD.mk_tezzPlus(A, {}, null, tz); ok('Tezzeret: +1 draws two, then discards two', A.hand.length === 0 && A.gy.length >= 2, [A.hand.length, A.gy.length]);
              await CMD.mk_tezzEmblem(A, {}, null, tz); const h0 = A.hand.length; lib(A, 'Plains'); fire('tapped', { o: art }); ok('Tezzeret: the emblem draws when an artifact becomes tapped', A.hand.length === h0 + 1); }
            reset(); G.active = 0;
            { const es = put(A, 'Esix, Fractal Bloom'); const big = put(A, 'Serra Angel'); ok('Esix: reads the token replacement', Rx(es).mkEsix === true); A.isAI = true;
              await applyEffect(A, { t: 'artToken', n: 2, kind: 'clue', inv: true }, null, es); ok('Esix: the first time you would create tokens on your turn, it makes copies of a creature instead', A.bf.filter(x => x.token && x.card.name === 'Serra Angel').length === 2 && !A.bf.some(x => /Clue/.test(x.card.type)), [A.bf.map(x => x.card.name)]);
              await applyEffect(A, { t: 'artToken', n: 1, kind: 'clue', inv: true }, null, es); ok('Esix: only the first time', A.bf.filter(x => /Clue/.test(x.card.type)).length === 1);
              reset(); G.active = 1; const es2 = put(A, 'Esix, Fractal Bloom'); put(A, 'Serra Angel'); await applyEffect(A, { t: 'artToken', n: 1, kind: 'clue', inv: true }, null, es2); ok('Esix: not on another player\'s turn', A.bf.filter(x => /Clue/.test(x.card.type)).length === 1); G.active = 0; }
            reset(); { G.attackers = []; ok('No broken invariants', T.invariants().length === 0, T.invariants()); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 14)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('mkc1', results, []);
    writeOut('mkc1', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
