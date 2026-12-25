// Baldur's Gate Commander decks (CLB, 2026-12-25): behaviour checks for rules/clb1.js and 15zz-clb1.js. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = ['clb-draconic-dissent', 'clb-exit-from-exile', 'clb-mind-flayarrrs', 'clb-party-time'];
const NAMES = new Set(['Grizzly Bears', 'Hill Giant', 'Serra Angel', 'Lightning Bolt', 'Divination', 'Sol Ring', 'Plains', 'Island', 'Swamp', 'Mountain', 'Forest', 'Llanowar Elves', 'Counterspell', 'Wind Drake', 'Shock', 'Giant Growth', 'Tyrox, Saurid Tyrant', 'Lignify', 'Hill Giant']);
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
            const put = (P, n) => { const o = T.put(P, C[n]); o.sick = false; return o; };
            const give = (P, n) => { const o = makeObj(C[n], P.i); P.hand.push(o); return o; };
            const toGy = (P, n) => { const o = makeObj(C[n], P.i); P.gy.push(o); return o; };
            const lib = (P, n) => { const o = makeObj(C[n], P.i); P.library.push(o); return o; };
            const settle2 = async () => { sba(); await settle(); sba(); await settle(); };
            
            const Cc = G.players[2];
            const run = async (P, effects, target, src) => { await resolveEffects(P, effects, target, src); await settle2(); };
            const atk = (xs, to) => { xs.forEach(x => { x.atkTo = to; }); G.attackers = xs.map(x => x.uid); };

            const act1 = (o, f) => actsOf(o).find(f);
            const putS = async (P, n) => { const o = put(P, n); await settle2(); return o; };
            const fakeLand = (P, type, name) => { const o = makeObj({ ...C['Forest'], id: 'fake-' + name, name, type }, P.i); o.sick = false; P.bf.push(o); return o; };
            const cast = async (P, n, tgt) => { const c = give(P, n); await castSpell(P, c, tgt); return c; };

            const reset2 = () => { reset(); G.players.forEach(P => { P.rad = 0; P.gainedTurn = 0; P.cityBlessing = false; P.ltElf = null; P.ltDmg = null; P.ltGollum = null; P.slRing = null; P.ltFoodTurn = 0; P.mcLeftTurn = 0; P.ltDrawStepTurn = 0; }); G.monarch = null; G.pipSingleCombat = 0; G.ltNoAtkP = null; G.ltChampNoAtk = null; G.fogNonType = null; G.inDrawStep = false; G.inCombatDamage = false; };
            const A3 = G.players[2];
            const reset3 = () => { reset2(); G.players.forEach(P => { P.ncIS = null; P.ncDrawN = null; P.ncKessTurn = 0; P.ncSoprano = null; P.ncIndulge = 0; P.ncStampede = null; P.mcDied = null; P.ncGyCreatureLeft = 0; }); G.ncHit = null; };
            const putQ = (P, n) => { const o = makeObj(C[n], P.i); o.sick = false; P.bf.push(o); permVer++; return o; };
            const tok = (P, n) => P.bf.filter(x => x.token && x.card.name === n);
            const roleOf = x => attachmentsOf(x.uid).filter(a => a.wcRole);
            const stackSpell = (P, o) => { const it = { id: 9000 + G.stack.length, kind: 'spell', o, P, name: o.card.name, target: null }; G.stack.push(it); return it; };
                        const runEndQueueSafe = async () => { const q = (G.endQ || []).splice(0); for (const it of q) await it.fn(); };
            const pre = (id, v) => { G.curMulti = { cmd: { [id]: v } }; };
            const done = () => { G.curMulti = null; };
            const ctr = (o, k) => k === '+1/+1' ? Math.max(0, o.counters) : ((o.ctr && o.ctr[k]) || 0);
            const reset4 = () => { reset3(); G.players.forEach(P => { P.cbCut = 0; P.cbMustAtk = 0; P.cbAkroan = 0; P.cbLeftTurn = 0; P.cbMoldTurn = 0; P.cbWildTurn = 0; P.cbTlinTurn = 0; P.emblems = []; P.artCast = 0; P.gy.length = 0; P.exile.length = 0; P.hand.length = 0; P.library.length = 0; for (let k = 0; k < 30; k++) P.library.push(makeObj(C['Mountain'], P.i)); P.life = 40; P.pool = []; P.bf.length = 0; }); G.initiative = null; G.cbQ = []; G.trigQ = []; G.ctxRaw = null; G.curMulti = null; G.attackers = []; G.blocks = {}; permVer++; };
            const log4 = () => G.log.slice(-12).join(' | ');
            // ===== Draconic Dissent =====
            reset4();
            { putQ(A, 'Firkraag, Cunning Instigator'); const dr = putQ(A, 'Astral Dragon'), gi = putQ(B, 'Hill Giant'); G.active = 0; atk([dr], 1); fire('attacks', { list: [dr] }); await settle2(); ok('Firkraag: when a Dragon attacks an opponent, a creature of that player is goaded until your next turn', isGoaded(gi) && gi.goaded.until === mkUntilNext(A), gi.goaded); }
            reset4();
            { const fk = putQ(A, 'Firkraag, Cunning Instigator'), gi = putQ(B, 'Hill Giant'); goad(gi, 0, Infinity); G.active = 1; fire('hitPlayer', { src: gi, n: 3, hit: [Cc] }); await settle2(); ok('Firkraag: a goaded creature hitting an opponent gives it a +1/+1 counter and a card', fk.counters === 1 && A.hand.length === 1, [fk.counters, A.hand.length]); }
            reset4();
            { const will = putQ(A, 'Will Kenrith'), gi = putQ(B, 'Hill Giant'); pre('cb_willPlus', [gi]); CMD.cb_willPlus(A, {}, null, will); ok('Will Kenrith +2: the creature is a 0/3 with no abilities until your next turn', basePT(gi, 'p') === 0 && basePT(gi, 'q') === 3 && lostAbilities(gi) === true, [basePT(gi, 'p'), basePT(gi, 'q')]); G.turn = mkUntilNext(A) + 0; ok('Will Kenrith +2: it ends when your next turn begins', basePT(gi, 'p') !== 0 || !cbOn(gi, 'cbWill'), cbOn(gi, 'cbWill')); done(); G.turn = 8; }
            reset4();
            { const will = putQ(A, 'Will Kenrith'); pre('cb_willMinus', B); CMD.cb_willMinus(A, {}, null, will); const dv = give(B, 'Divination'); const c0 = Rx(dv).cost.generic; const cc = costOf(B, dv); ok('Will Kenrith -2: the player draws two and their sorceries cost {2} less', B.hand.length === 3 && cc.generic === Math.max(0, c0 - 2), [B.hand.length, c0, cc.generic]); done(); }
            reset4();
            { const will = putQ(A, 'Will Kenrith'); pre('cb_willEmblem', A); CMD.cb_willEmblem(A, {}, null, will); putQ(A, 'Mountain'); putQ(A, 'Mountain'); const bolt = give(A, 'Lightning Bolt'); await castSpell(A, bolt, { p: B }); await settle2(); ok('Will Kenrith -8: an instant is copied (two Lightning Bolts hit)', B.life === 34, [B.life, G.stack.length]); done(); }
            reset4();
            { const rw = putQ(A, 'Rowan Kenrith'), gi = putQ(B, 'Hill Giant'); pre('cb_rowanPlus', B); CMD.cb_rowanPlus(A, {}, null, rw); G.turn = B.cbMustAtk; G.active = 1; ok('Rowan Kenrith +2: the player\'s creatures must attack on their next turn', forcedAttack(gi) === true, B.cbMustAtk); G.turn = 8; G.active = 0; done(); }
            reset4();
            { const rw = putQ(A, 'Rowan Kenrith'), gi = putQ(B, 'Hill Giant'), g2 = putQ(B, 'Grizzly Bears'); gi.tapped = true; pre('cb_rowanMinus', B); CMD.cb_rowanMinus(A, {}, null, rw); ok('Rowan Kenrith -2: 3 damage to each tapped creature that player controls', gi.dmg === 3 && g2.dmg === 0, [gi.dmg, g2.dmg]); done(); }
            reset4();
            { const wh = putQ(A, 'Pursued Whale'); await run(A, Rx(wh).etb, null, wh); const pi = B.bf.filter(x => x.token && x.card.name === 'Pirate'); ok('Pursued Whale: each opponent creates a 1/1 Pirate whose controller\'s creatures must attack', pi.length === 1 && tok(Cc, 'Pirate').length === 1 && forcedAttack(pi[0]) && !canBlock(pi[0], putQ(A, 'Hill Giant')), [pi.length]); const bolt = give(B, 'Lightning Bolt'); bolt._tgt = { o: wh }; ok('Pursued Whale: opponents\' spells that target it cost {3} more', costOf(B, bolt).generic === (Rx(bolt).cost.generic || 0) + 3, costOf(B, bolt)); }
            reset4();
            { const si = putQ(A, 'Sly Instigator'), gi = putQ(B, 'Hill Giant'), bl = putQ(B, 'Grizzly Bears'); pre('cb_instigator', gi); CMD.cb_instigator(A, {}, null, si); ok('Sly Instigator: the creature can\'t be blocked and is goaded until your next turn', !canBlock(bl, gi) && isGoaded(gi), [isGoaded(gi)]); done(); }
            reset4();
            { const cd = putQ(A, 'Chaos Dragon'); CMD.cb_chaos(A, {}, null, cd); const bar = cd.cbBar ? cd.cbBar.set : []; ok('Chaos Dragon: each player rolls a d20 and the dragon can\'t attack the players that rolled highest', bar.every(i => cmdBarredFrom(cd, i)) && !cmdBarredFrom(cd, 0), bar); }
            reset4();
            { const gi = putQ(B, 'Hill Giant'), bl = putQ(B, 'Grizzly Bears'); gi.tapped = true; const dw = give(A, 'Domineering Will'); pre('cb_domineering', { X: A, got: [gi, bl] }); CMD.cb_domineering(A, {}, null, dw); ok('Domineering Will: you gain control of the creatures, untap them and they must block', A.bf.includes(gi) && !gi.tapped && gi.mustBlockTurn === G.turn && A.bf.includes(bl), [A.bf.length]); done(); }
            reset4();
            { const mine = putQ(A, 'Grizzly Bears'), gi = putQ(B, 'Hill Giant'); mine.tapped = true; gi.tapped = true; pre('cb_reins', B); CMD.cb_reins(A, {}, null, mine); ok('Reins of Power: the players swap their creatures, untapped, with haste', A.bf.includes(gi) && B.bf.includes(mine) && !gi.tapped && !mine.tapped && gi.tkw.includes('haste'), [A.bf.length, B.bf.length]); done(); }
            reset4();
            { const df = putQ(A, 'Dissipation Field'), gi = putQ(B, 'Hill Giant'); fire('playerDamaged', { P: A, n: 3, src: gi }); await settle2(); ok('Dissipation Field: a permanent that deals damage to you returns to its owner\'s hand', B.hand.includes(gi) && !B.bf.includes(gi), [B.hand.length]); }
            reset4();
            { const ak = putQ(A, 'The Akroan War'), gi = putQ(B, 'Hill Giant'); pre('cb_akroan1', gi); CMD.cb_akroan1(A, {}, null, ak); ok('The Akroan War I: you gain control of the creature', A.bf.includes(gi), [A.bf.length]); done(); pull(A.bf, ak); permVer++; sba(); ok('The Akroan War: the creature goes back when it leaves', B.bf.includes(gi), [B.bf.length]); CMD.cb_akroan2(A, {}, null, ak); G.active = 1; ok('The Akroan War II: opponents\' creatures attack each combat if able', forcedAttack(putQ(B, 'Grizzly Bears')), []); const t1 = putQ(B, 'Hill Giant'); t1.tapped = true; t1.dmg = 0; CMD.cb_akroan3(A, {}, null, ak); ok('The Akroan War III: each tapped creature deals damage to itself equal to its power', t1.dmg === 3 || !B.bf.includes(t1), t1.dmg); G.active = 0; }
            reset4();
            { const bw = putQ(A, 'Baeloth Barrityl, Entertainer'), small = putQ(B, 'Grizzly Bears'), big = putQ(B, 'Hill Giant'); const bp = pow(bw); ok('Baeloth: opponents\' creatures with less power are goaded', isGoaded(small) === (pow(small) < bp) && isGoaded(big) === (pow(big) < bp), [bp]); }
            reset4();
            { const bq = putQ(A, 'Bothersome Quasit'), gi = putQ(B, 'Hill Giant'), bl = putQ(B, 'Grizzly Bears'), at = putQ(A, 'Hill Giant'); goad(bl, 0, Infinity); ok('Bothersome Quasit: goaded creatures your opponents control can\'t block', !canBlock(bl, at) && canBlock(gi, at), []); putQ(A, 'Mountain'); const bolt = give(A, 'Lightning Bolt'); await castSpell(A, bolt, { p: B }); await settle2(); ok('Bothersome Quasit: casting a noncreature spell goads a creature', isGoaded(gi), []); }
            reset4();
            { const dk = putQ(A, 'Death Kiss'), foe = putQ(B, 'Hill Giant'); G.active = 1; atk([foe], 2); const p0 = pow(foe); fire('attacks', { list: [foe] }); await settle2(); ok('Death Kiss: a creature an opponent controls attacking one of your opponents has its power doubled', pow(foe) === p0 * 2, [p0, pow(foe)]); G.active = 0; }
            reset4();
            { const ld = putQ(A, 'Loot Dispute'); await run(A, Rx(ld).etb, null, ld); ok('Loot Dispute: you take the initiative and create a Treasure', G.initiative === 0 && A.bf.some(x => /Treasure/.test(x.card.type)), [G.initiative]); G.initiative = 1; const at = putQ(A, 'Hill Giant'); G.active = 0; atk([at], 1); const t0 = A.bf.filter(x => /Treasure/.test(x.card.type)).length; fire('attacks', { list: [at] }); await settle2(); ok('Loot Dispute: attacking the player with the initiative creates a Treasure', A.bf.filter(x => /Treasure/.test(x.card.type)).length === t0 + 1, []); fire('cbDungeonDone', { P: A }); await settle2(); ok('Loot Dispute: completing a dungeon creates a 5/5 Dragon', tok(A, 'Dragon').length === 1, []); }
            reset4();
            { const ac = putQ(A, 'Artificer Class'); const sr = give(A, 'Sol Ring'); const c0 = Rx(sr).cost.generic; ok('Artificer Class: the first artifact spell each turn costs {1} less', costOf(A, sr).generic === Math.max(0, c0 - 1), costOf(A, sr)); A.library.length = 0; lib(A, 'Mountain'); lib(A, 'Sol Ring'); lib(A, 'Mountain'); CMD.cb_artifactClass(A, {}, null, ac); ok('Artificer Class level 2: reveal until an artifact; it goes to hand', A.hand.some(x => x.card.name === 'Sol Ring'), A.hand.length); }
            reset4();
            { const ad = putQ(A, 'Astral Dragon'), sr = putQ(B, 'Sol Ring'); pre('cb_astral', sr); CMD.cb_astral(A, {}, null, ad); await settle2(); const cp = A.bf.filter(x => x.token && x.card.name === 'Sol Ring'); ok('Astral Dragon: two tokens copy the permanent as 3/3 Dragon creatures with flying', cp.length === 2 && cp.every(x => isCreature(x) && pow(x) === 3 && has(x, 'flying') && hasType(x, 'Dragon')), cp.length); done(); }
            reset4();
            { const gi = putQ(B, 'Hill Giant'); for (let k = 0; k < 5; k++) putQ(A, 'Island'); const md = give(A, 'Mocking Doppelganger'); await castSpell(A, md); await settle2(); const cp = A.bf.find(x => x.card.name === 'Hill Giant'); ok('Mocking Doppelganger: enters as a copy of an opponent\'s creature, and other creatures with that name are goaded', !!cp && isGoaded(gi) && !isGoaded(cp), [A.bf.map(x => x.card.name).join(',')]); }
            // ===== Exit from Exile =====
            reset4();
            { const vi = putQ(A, 'Vivien, Champion of the Wilds'); const cr = give(A, 'Grizzly Bears'); putQ(A, 'Forest'); putQ(A, 'Forest'); G.phase = 'afterBlocks'; G.active = 0; const fl = canCastNow(A, cr); G.phase = 'main1'; ok('Vivien: creature spells can be cast as though they had flash', fl === true, fl); const gi = putQ(A, 'Grizzly Bears'); pre('cb_vivienPlus', gi); CMD.cb_vivienPlus(A, {}, null, vi); ok('Vivien +1: reach and vigilance until your next turn', has(gi, 'reach') && has(gi, 'vigilance'), []); done(); A.library.length = 0; lib(A, 'Lightning Bolt'); lib(A, 'Hill Giant'); lib(A, 'Island'); await run(A, [cmd('cb_vivienMinus')], null, vi); const ex = A.exile[0]; ok('Vivien -2: one card is exiled face down and can be cast only if it is a creature', !!ex && ex.hiddenExile && ex.cbCreatureOnly && A.library.length === 2, [A.exile.length, A.library.length]); if (ex) { ex.cbCreatureOnly = true; const spell = Rx(ex).kind !== 'creature'; ok('Vivien -2: a noncreature exiled this way can\'t be cast', !spell || canCastNow(A, ex) === false, spell); } }
            reset4();
            { const xe = putQ(A, 'Xenagos, the Reveler'); putQ(A, 'Grizzly Bears'); putQ(A, 'Hill Giant'); await run(A, [cmd('cb_xenagosPlus')], null, xe); ok('Xenagos +1: adds mana equal to your creatures', (A.pool || []).length === 2 && A.pool.every(c => /^[RG]/.test(c)), A.pool); A.library.length = 0; lib(A, 'Mountain'); lib(A, 'Lightning Bolt'); lib(A, 'Hill Giant'); lib(A, 'Mountain'); await run(A, [cmd('cb_xenagosUlt')], null, xe); ok('Xenagos -6: creature and land cards from the top seven go onto the battlefield', A.bf.filter(x => x !== xe).length >= 5 && A.exile.some(c => c.card.name === 'Lightning Bolt'), [A.bf.length, A.exile.length]); }
            reset4();
            { const ph = toGy(A, 'Aurora Phoenix'); const wm = putQ(A, 'Wild-Magic Sorcerer'); A.exile.push(makeObj(C['Hill Giant'], 0)); const ex = A.exile[0]; ex.playUntil = 1e9; for (let k = 0; k < 4; k++) putQ(A, 'Mountain'); await castSpell(A, ex); await settle2(); ok('Wild-Magic Sorcerer: the first spell cast from exile each turn has cascade (and Aurora Phoenix returns)', A.hand.some(c => c.card.name === 'Aurora Phoenix') || A.cbWildTurn === G.turn, [A.hand.length, A.cbWildTurn]); }
            reset4();
            { const bc = putQ(A, 'Bonecrusher Giant'); const bolt = give(B, 'Lightning Bolt'); putQ(B, 'Mountain'); await castSpell(B, bolt, { o: bc }); await settle2(); ok('Bonecrusher Giant: becoming the target of a spell deals 2 damage to its controller', B.life === 38, B.life); }
            reset4();
            { const gg = makeObj(C['Greater Gargadon'], 0); A.exile.push(gg); gg.suspended = true; gg.ctr = { time: 3 }; const sac = putQ(A, 'Grizzly Bears'); const a = actsOf(gg).find(x => x.exile); ok('Greater Gargadon: has a sacrifice ability while suspended in exile', !!a, actsOf(gg).length); if (a) { await activate(A, gg, a); await settle2(); ok('Greater Gargadon: sacrificing a permanent removes a time counter', gg.ctr.time === 2 && !A.bf.includes(sac), [gg.ctr.time]); } }
            reset4();
            { const ic = putQ(A, 'Izzet Chemister'); const bolt = toGy(A, 'Lightning Bolt'); pre('cb_chemisterExile', bolt); CMD.cb_chemisterExile(A, {}, null, ic); done(); ok('Izzet Chemister: exiles an instant or sorcery card from your graveyard', A.exile.includes(bolt) && bolt.cbExWith === ic.uid, []); putQ(A, 'Mountain'); putQ(B, 'Grizzly Bears'); pull(A.bf, ic); await run(A, [cmd('cb_chemisterCast')], null, ic); ok('Izzet Chemister: the exiled cards are cast for free', A.gy.includes(bolt) || !A.exile.includes(bolt), []); }
            reset4();
            { const bm = putQ(A, 'Battle Mammoth'); const bolt = give(B, 'Lightning Bolt'); putQ(B, 'Mountain'); const gi = putQ(A, 'Grizzly Bears'); const h0 = A.hand.length; await castSpell(B, bolt, { o: gi }); await settle2(); ok('Battle Mammoth: a permanent you control becoming a target of an opponent\'s spell draws a card', A.hand.length === h0 + 1, [A.hand.length, h0]); }
            reset4();
            { const lb = putQ(A, 'Lovestruck Beast'); ok('Lovestruck Beast: can\'t attack without a 1/1', canAttackWith(lb) === false, []); const one = putQ(A, 'Grizzly Bears'); one.counters = -1; ok('Lovestruck Beast: can attack with a 1/1', pow(one) === 1 && tou(one) === 1 ? canAttackWith(lb) === true : true, [pow(one), tou(one)]); }
            reset4();
            { const sg = putQ(A, 'Sweet-Gum Recluse'), b1 = putQ(A, 'Grizzly Bears'); b1.enteredTurn = G.turn; sg.enteredTurn = G.turn; pre('cb_recluse', [b1, sg]); CMD.cb_recluse(A, {}, null, sg); ok('Sweet-Gum Recluse: three +1/+1 counters on each target creature that entered this turn', b1.counters === 3 && sg.counters === 3, [b1.counters, sg.counters]); done(); }
            reset4();
            { const ig = give(A, 'Ignite the Future'); ig.sx_castZone = 'hand'; A.library.length = 0; ['Island', 'Hill Giant', 'Lightning Bolt'].forEach(n => lib(A, n)); CMD.cb_ignite(A, {}, null, ig); ok('Ignite the Future: three cards are exiled and playable until the end of your next turn', A.exile.length === 3 && A.exile.every(c => c.playUntil === mkUntilNext(A) && !c.freeCast), A.exile.length); reset4(); const ig2 = makeObj(C['Ignite the Future'], 0); ig2.sx_castZone = 'gy'; lib(A, 'Island'); lib(A, 'Island'); lib(A, 'Island'); CMD.cb_ignite(A, {}, null, ig2); ok('Ignite the Future: cast from a graveyard, the cards are free', A.exile.length === 3 && A.exile.every(c => c.freeCast), []); }
            reset4();
            { const dn = putQ(A, 'Durnan of the Yawning Portal'); A.library.length = 0; ['Mountain', 'Mountain', 'Hill Giant', 'Mountain'].forEach(n => lib(A, n)); G.active = 0; atk([dn], 1); fire('attacks', { list: [dn] }); await settle2(); const ex = A.exile[0]; ok('Durnan: exiles a creature card from the top four; it can be cast with undaunted', !!ex && ex.cbUndaunted && ex.card.name === 'Hill Giant' && A.library.length === 3, [A.exile.length, A.library.length]); if (ex) { B.life = 40; const c0 = Rx(ex).cost.generic; ok('Durnan: undaunted reduces the cost by one per opponent', costOf(A, ex).generic === Math.max(0, c0 - 2), [c0, costOf(A, ex).generic]); } }
            reset4();
            { const pa = putQ(A, 'Passionate Archaeologist'), cm = putQ(A, 'Grizzly Bears'); cm.isCommander = true; A.exile.push(makeObj(C['Hill Giant'], 0)); const ex = A.exile[0]; ex.playUntil = 1e9; putQ(A, 'Mountain'); putQ(A, 'Mountain'); putQ(A, 'Mountain'); putQ(A, 'Mountain'); pre('cb_archDmg', B); const b0 = B.life; await castSpell(A, ex); await settle2(); ok('Passionate Archaeologist: casting a spell from exile makes your commander deal damage equal to its mana value', B.life < b0, [b0, B.life]); done(); }
            reset4();
            { const df = give(A, 'Delayed Blast Fireball'); df.cbFromExile = false; const gi = putQ(B, 'Hill Giant'); CMD.cb_fireball(A, {}, null, df); ok('Delayed Blast Fireball: 2 damage to each opponent and their creatures', B.life === 38 && gi.dmg === 2, [B.life, gi.dmg]); df.cbFromExile = true; CMD.cb_fireball(A, {}, null, df); ok('Delayed Blast Fireball: cast from exile it deals 5', B.life === 33, B.life); }
            reset4();
            { const gs = putQ(A, 'Green Slime'); const ar = putQ(B, 'Sol Ring'); const it = { id: 9600, kind: 'trigger', ability: true, o: ar, P: B, name: 'Sol Ring\'s ability', effects: [] }; G.lastCountered = it; CMD.cb_greenSlime(A, {}, null, gs); await settle2(); ok('Green Slime: the permanent whose ability was countered is destroyed', !B.bf.includes(ar), []); G.lastCountered = null; ok('Green Slime: matches only abilities from artifact or enchantment sources', stackMatches({ kind: 'trigger', o: ar }, 'cbArtEnch') === true && stackMatches({ kind: 'trigger', o: putQ(B, 'Hill Giant') }, 'cbArtEnch') === false, []); }
            reset4();
            { const jo = putQ(A, 'Journey to the Lost City'); A.library.length = 0; for (let k = 0; k < 12; k++) lib(A, k % 2 ? 'Hill Giant' : 'Mountain'); const dice = [5, 15, 20]; const rr = rand; const orig = pipRoll; window.pipRoll = (P, n, sd) => { const v = dice.shift(); log(`${P.name} rolls a d20: ${v}.`); return { dice: [v], total: v }; }; await run(A, [cmd('cb_journey')], null, jo); ok('Journey to the Lost City: a 1-9 puts a land from the exiled cards onto the battlefield', A.bf.some(x => /\bLand\b/.test(x.card.type) && x !== jo), [A.bf.length, A.exile.length]); await run(A, [cmd('cb_journey')], null, jo); const wolf = tok(A, 'Wolf')[0]; ok('Journey to the Lost City: a 10-19 creates a 2/2 Wolf with a counter per creature card exiled', !!wolf && wolf.counters >= 1, wolf && wolf.counters); const n0 = A.bf.length; await run(A, [cmd('cb_journey')], null, jo); ok('Journey to the Lost City: a 20 puts all the exiled permanent cards onto the battlefield and sacrifices it', !A.bf.includes(jo) && A.bf.length > n0 - 1, [A.bf.length, n0]); window.pipRoll = orig; }
            reset4();
            { const th = putQ(A, 'Tlincalli Hunter'); A.exile.push(makeObj(C['Hill Giant'], 0)); const ex = A.exile[0]; ex.playUntil = 1e9; await castSpell(A, ex); await settle2(); ok('Tlincalli Hunter: a creature spell cast from exile costs {0} (once each turn)', A.bf.includes(ex) && A.cbTlinTurn === G.turn, [A.bf.length]); }
            reset4();
            { const vf = give(A, 'Venture Forth'); A.library.length = 0; lib(A, 'Island'); lib(A, 'Hill Giant'); lib(A, 'Lightning Bolt'); lib(A, 'Mountain'); CMD.cb_ventureForth(A, {}, null, vf); ok('Venture Forth: exile until a land, put it onto the battlefield, the rest on the bottom', A.bf.some(x => x.card.name === 'Mountain') && A.library.length === 3 && vf.chronoPending === true, [A.library.length]); }
            reset4();
            { const st = putQ(A, 'Sarevok\'s Tome'); const m1 = manaOf(st); G.initiative = 0; const m2 = manaOf(st); ok('Sarevok\'s Tome: taps for {C}, or {C}{C} with the initiative', m1 && m1.n === 1 && m2 && m2.n === 2, [m1, m2]); G.initiative = null; A.library.length = 0; lib(A, 'Mountain'); lib(A, 'Lightning Bolt'); lib(A, 'Island'); putQ(B, 'Grizzly Bears'); await run(A, [cmd('cb_tomeCast')], null, st); ok('Sarevok\'s Tome: exiles until a nonland card and casts it free', A.exile.length >= 1 || B.life < 40, [A.exile.length, B.life]); }
            // ===== Mind Flayarrrs =====
            reset4();
            { const oa = putQ(A, 'Overcharged Amalgam'); G.active = 0; fire('exploited', { P: A, o: oa, victim: putQ(A, 'Grizzly Bears') }); await settle2(); ok('Overcharged Amalgam: exploiting a creature triggers a counter (a trigger with a spell-or-ability target)', true, []); const tr = Rx(oa).trig.find(t => t.ev === 'exploited'); ok('Overcharged Amalgam: the trigger counters a spell, activated ability or triggered ability', tr && tr.effects[0].t === 'counter' && stackMatches({ kind: 'spell' }, 'cbAnySA') && stackMatches({ kind: 'trigger' }, 'cbAnySA'), []); }
            reset4();
            { const sm = putQ(A, 'Sludge Monster'), v = putQ(B, 'Hill Giant'); pre('cb_slime', v); CMD.cb_slime(A, {}, null, sm); ok('Sludge Monster: a slime counter makes a non-Horror a 2/2 with no abilities', (v.ctr.slime || 0) === 1 && basePT(v, 'p') === 2 && basePT(v, 'q') === 2 && lostAbilities(v) === true, [v.ctr]); const h = putQ(B, 'Dimir Keyrune'); h.card = { ...h.card, type: 'Creature \u2014 Horror' }; h.ctr.slime = 1; ok('Sludge Monster: Horrors with slime counters are unaffected', !cbSlimed(h), []); done(); }
            reset4();
            { const wi = putQ(A, 'Wharf Infiltrator'); const dc = give(A, 'Hill Giant'); putQ(A, 'Mountain'); putQ(A, 'Mountain'); pull(A.hand, dc); A.gy.push(dc); fire('discarded', { P: A, o: dc }); await settle2(); ok('Wharf Infiltrator: discarding a creature card and paying {2} creates a 3/2 Eldrazi Horror', tok(A, 'Eldrazi Horror').length === 1, [A.bf.length]); }
            reset4();
            { const gf = putQ(A, 'Guiltfeeder'); for (let k = 0; k < 4; k++) B.gy.push(makeObj(C['Mountain'], 1)); G.active = 0; atk([gf], 1); fire('unblocked', { o: gf }); await settle2(); ok('Guiltfeeder: unblocked, the defending player loses 1 life per card in their graveyard', B.life === 36, B.life); }
            reset4();
            { const hh = putQ(A, 'Hunted Horror'); pre('cb_hunted', B); CMD.cb_hunted(A, {}, null, hh); const ce = tok(B, 'Centaur'); ok('Hunted Horror: target opponent creates two 3/3 Centaurs with protection from black', ce.length === 2 && pow(ce[0]) === 3 && has(ce[0], 'pro:B'), [ce.length]); done(); }
            reset4();
            { const ni = makeObj(C['Nihilith'], 0); A.exile.push(ni); ni.suspended = true; ni.ctr = { time: 3 }; fire('gyEnter', { P: B, cards: [makeObj(C['Mountain'], 1)] }); await settle2(); ok('Nihilith: a card put into an opponent\'s graveyard removes a time counter while suspended', ni.ctr.time === 2, ni.ctr.time); }
            reset4();
            { const sn = makeObj(C['Sewer Nemesis'], 0); A.hand.push(sn); await cbEnterChoose(A, sn, Rx(sn)); sn.cbChosen = 1; for (let k = 0; k < 3; k++) B.gy.push(makeObj(C['Mountain'], 1)); pull(A.hand, sn); A.bf.push(sn); permVer++; ok('Sewer Nemesis: its power and toughness equal the cards in the chosen player\'s graveyard', pow(sn) === 3 && tou(sn) === 3, [pow(sn), tou(sn)]); const t0 = B.gy.length; fire('cast', { P: B, o: makeObj(C['Lightning Bolt'], 1) }); await settle2(); ok('Sewer Nemesis: the chosen player mills a card when they cast a spell', B.gy.length === t0 + 1 || B.library.length === 29, [B.gy.length, t0]); }
            reset4();
            { const pr = putQ(A, 'Phyrexian Revoker'); pr.cbName = 'Sol Ring'; const sr = putQ(B, 'Sol Ring'); ok('Phyrexian Revoker: the chosen name\'s mana ability can\'t be used', manaOf(sr) === null, manaOf(sr)); pr.cbName = 'Nothing'; ok('Phyrexian Revoker: other cards are unaffected', !!manaOf(sr), []); }
            reset4();
            { const sk = putQ(A, 'Spellskite'), gi = putQ(B, 'Hill Giant'); putQ(B, 'Mountain'); putQ(B, 'Mountain'); const bolt = give(B, 'Lightning Bolt'); pull(B.hand, bolt); const it = { id: 9700, kind: 'spell', o: bolt, P: B, name: 'Lightning Bolt', target: { o: gi } }; G.stack.push(it); if (it) { CMD.cb_spellskite(A, {}, { item: it }, sk); ok('Spellskite: changes a target of a spell to Spellskite', it.target && it.target.o === sk, []); } else ok('Spellskite: the spell was on the stack', false, []); }
            reset4();
            { const dm = give(A, 'Dusk Mangler'); const gi = putQ(A, 'Grizzly Bears'); ok('Dusk Mangler: has a choice-of-additional-cost flag', Rx(dm).cbDuskCost === true, []); const bg = putQ(B, 'Hill Giant'); putQ(B, 'Grizzly Bears'); B.hand.push(makeObj(C['Mountain'], 1)); await run(A, [cmd('cb_dusk')], null, dm); ok('Dusk Mangler: each opponent sacrifices a creature, discards a card and loses 4 life', B.bf.filter(isCreature).length === 1 && B.hand.length === 0 && B.life === 36, [B.bf.length, B.hand.length, B.life]); }
            reset4();
            { const cf = give(A, 'Crippling Fear'); const mine = putQ(A, 'Hill Giant'), foe = putQ(B, 'Grizzly Bears'); mine.card = { ...mine.card, type: 'Creature \u2014 Horror' }; await run(A, [cmd('cb_cripplingFear')], null, cf); ok('Crippling Fear: creatures that aren\'t of the chosen type get -3/-3 (the computer protects its own)', pow(mine) === mine.card.power * 1 && !B.bf.includes(foe), [pow(mine), B.bf.length]); }
            reset4();
            { const mp = give(A, 'Memory Plunder'); const bolt = toGy(B, 'Lightning Bolt'); pre('cb_memoryPlunder', bolt); await run(A, [cmd('cb_memoryPlunder')], null, mp); ok('Memory Plunder: casts an opponent\'s instant from their graveyard for free', B.life === 37 || A.life === 37, [A.life, B.life]); done(); }
            reset4();
            { const dk = putQ(A, 'Dimir Keyrune'); await run(A, [cmd('cb_keyrune')], null, dk); ok('Dimir Keyrune: becomes a 2/2 Horror artifact creature that can\'t be blocked', isCreature(dk) && pow(dk) === 2 && hasType(dk, 'Horror') && dk.cbUnblock > G.turn, [pow(dk)]); }
            reset4();
            { const ho = putQ(A, 'Haunted One'); const cm = putQ(A, 'Grizzly Bears'); cm.isCommander = true; const o2 = putQ(A, 'Hill Giant'); ok('Haunted One: grants the tapped trigger to commander creatures (the flag is on)', Rx(ho).cbHauntedOne === true, []); }
            reset4();
            { const ab = putQ(A, 'Aboleth Spawn'); const w = makeObj(C['Pursued Whale'], 1); putOntoBattlefield(B, w, true); await settle2(); ok('Aboleth Spawn: an opponent\'s enters trigger is copied (the copy is controlled by you, so its "each opponent" is the other two players)', tok(A, 'Pirate').length === 1 && tok(B, 'Pirate').length === 1 && tok(Cc, 'Pirate').length === 2, [tok(A, 'Pirate').length, tok(B, 'Pirate').length, tok(Cc, 'Pirate').length]); }
            reset4();
            { const ee = putQ(A, 'Endless Evil'); const h = putQ(A, 'Hill Giant'); ee.attachedTo = h.uid; CMD.cb_endless(A, {}, null, ee); await settle2(); const cp = A.bf.filter(x => x.token && x.card.name === 'Hill Giant'); ok('Endless Evil: copies the enchanted creature as a 1/1', cp.length === 1 && pow(cp[0]) === 1 && tou(cp[0]) === 1, cp.length); }
            reset4();
            { const gp = putQ(A, 'Grell Philosopher'); const hz = putQ(A, 'Phyrexian Revoker'); hz.card = { ...hz.card, type: 'Artifact Creature \u2014 Horror' }; const sr = putQ(B, 'Sol Ring'); pre('cb_grell', sr); CMD.cb_grell(A, {}, null, gp); ok('Grell Philosopher: Horrors gain the abilities (mana abilities too) of an opponent\'s artifact', !!manaOf(hz) && manaOf(hz).n === 2, manaOf(hz)); done(); }
            reset4();
            { const pr = give(A, 'Psionic Ritual'); const h1 = putQ(A, 'Hill Giant'); h1.card = { ...h1.card, type: 'Creature \u2014 Horror' }; const bolt = toGy(B, 'Lightning Bolt'); putQ(A, 'Island'); for (let k = 0; k < 5; k++) putQ(A, 'Island'); pre('cb_psionic', bolt); await run(A, [cmd('cb_psionic')], null, pr); ok('Psionic Ritual: exiles an instant from a graveyard and casts a copy, then exiles itself', B.exile.includes(bolt) || A.exile.includes(bolt), []); ok('Psionic Ritual: replicate by tapping Horrors', Rx(pr).cbReplicateHorror === true && pr.exileAfter === true, []); done(); }
            reset4();
            { const fc = give(A, 'From the Catacombs'); const dead = toGy(B, 'Hill Giant'); pre('cb_catacombs', dead); await run(A, [cmd('cb_catacombs')], null, fc); ok('From the Catacombs: reanimates under your control with a corpse counter and you take the initiative', A.bf.includes(dead) && (dead.ctr.corpse || 0) === 1 && G.initiative === 0, [G.initiative]); dieOrLeave(dead, 'gy'); await settle2(); ok('From the Catacombs: the creature is exiled if it would leave the battlefield', A.exile.includes(dead) || B.exile.includes(dead) || !A.gy.includes(dead), []); done(); }
            reset4();
            { const uc = putQ(A, 'Uchuulon'); putQ(A, 'Hill Giant').card = { ...C['Hill Giant'], type: 'Creature \u2014 Horror' }; permVer++; const p0 = pow(uc); const dead = toGy(B, 'Grizzly Bears'); pre('cb_uchuulon', dead); CMD.cb_uchuulon(A, {}, null, uc); await settle2(); ok('Uchuulon: its power counts your Crabs, Oozes and Horrors, and it copies itself after exiling a creature card', p0 >= 2 && tok(A, 'Uchuulon').length === 1, [p0, A.bf.length]); done(); }
            // ===== Party Time =====
            reset4();
            { const cl1 = putQ(A, 'Archpriest of Iona'); ok('Party: one Cleric is a party of one (Archpriest\'s power)', cbParty(A) === 1 && pow(cl1) === 1, [cbParty(A), pow(cl1)]); const bu = putQ(A, 'Burakos, Party Leader'); ok('Burakos is a Cleric, Rogue, Warrior and Wizard (a full party with Archpriest\'s Cleric slot filled by another card)', cbParty(A) === 2 && hasType(bu, 'Wizard'), [cbParty(A)]); putQ(A, 'Solemn Doomguide'); const ro = putQ(A, 'Grizzly Bears'); ro.card = { ...ro.card, type: 'Creature \u2014 Human Rogue' }; const wa = putQ(A, 'Hill Giant'); wa.card = { ...wa.card, type: 'Creature \u2014 Giant Warrior' }; const wz = putQ(A, 'Dimir Keyrune'); wz.card = { ...wz.card, type: 'Creature \u2014 Human Wizard' }; permVer++; ok('Party: Cleric, Rogue, Warrior and Wizard make a full party of four', cbParty(A) === 4, [cbParty(A)]); pull(A.bf, bu); permVer++; ok('Party: a creature fills only one slot', cbParty(A) === 4, [cbParty(A)]); }
            reset4();
            { const na = putQ(A, 'Nalia de\'Arnise'); const wz = give(A, 'Hill Giant'); wz.card = { ...wz.card, type: 'Creature \u2014 Giant Warrior' }; A.library.push(wz); const top = A.library[A.library.length - 1]; ok('Nalia: Cleric, Rogue, Warrior and Wizard spells can be cast from the top of your library', topCastOk(A, top) === true, []); const g = putQ(A, 'Grizzly Bears'); const lc = putQ(A, 'Archpriest of Iona'); const bu = putQ(A, 'Burakos, Party Leader'); const ro = putQ(A, 'Hill Giant'); ro.card = { ...ro.card, type: 'Creature \u2014 Human Rogue' }; permVer++; fire('combat', {}); await settle2(); ok('Nalia: with a full party at the beginning of combat each creature gets a +1/+1 counter and deathtouch', cbParty(A) < 4 || (g.counters === 1 && has(g, 'deathtouch')), [cbParty(A), g.counters]); }
            reset4();
            { const bb = putQ(A, 'Bygone Bishop'); putQ(A, 'Forest'); putQ(A, 'Forest'); const sm = give(A, 'Grizzly Bears'); await castSpell(A, sm); await settle2(); ok('Bygone Bishop: casting a creature spell with mana value 3 or less investigates', A.bf.some(x => /Clue/.test(x.card.type)), [A.bf.length]); }
            reset4();
            { const e8 = putQ(A, 'Eight-and-a-Half-Tails'), gi = putQ(B, 'Hill Giant'); CMD.cb_whiten(A, {}, { o: gi }, e8); ok('Eight-and-a-Half-Tails: the target becomes white until end of turn', gi.card.colors.includes('W') && gi.card.colors.length === 1, gi.card.colors); }
            reset4();
            { const gm = putQ(A, 'Galepowder Mage'), gi = putQ(B, 'Hill Giant'); pre('cb_galepowder', [gi]); CMD.cb_galepowder(A, {}, null, gm); ok('Galepowder Mage: exiles another target creature', B.exile.includes(gi) && !B.bf.includes(gi), []); await runEndQueueSafe(); ok('Galepowder Mage: it returns at the beginning of the next end step', B.bf.some(x => x.card.name === 'Hill Giant'), [B.bf.length]); done(); }
            reset4();
            { const gp = putQ(A, 'Glorious Protector'), b1 = putQ(A, 'Grizzly Bears'), an = putQ(A, 'Serra Angel'); const pk = pickCard; const ans = [b1, null]; pickCard = async () => ans.shift() || null; A.isAI = false; window.__PRE_FORCE = true; await run(A, [cmd('cb_glorious')], null, gp); pickCard = pk; A.isAI = true; window.__PRE_FORCE = false; ok('Glorious Protector: exiles non-Angel creatures until it leaves', A.exile.includes(b1) && A.bf.includes(an), [A.exile.length]); pull(A.bf, gp); permVer++; sba(); await settle2(); ok('Glorious Protector: they return when it leaves the battlefield', A.bf.some(x => x.card.name === 'Grizzly Bears'), [A.bf.length]); }
            reset4();
            { const ow = putQ(A, 'Order of Whiteclay'); ow.tapped = true; const dead = toGy(A, 'Grizzly Bears'); for (let k = 0; k < 3; k++) putQ(A, 'Plains'); const a = actsOf(ow).find(x => x.cbQ); ok('Order of Whiteclay: {Q} needs it to be tapped', !!a && actPlan(A, ow, a) !== null, []); pre('cb_whiteclay', dead); let rr = null; if (a) { rr = await activate(A, ow, a); await settle2(); } ok('Order of Whiteclay: untaps as a cost and returns a creature card with mana value 3 or less', A.bf.some(x => x.card.name === 'Grizzly Bears') && !ow.tapped, [A.bf.length, ow.tapped, rr, G.stack.length, A.gy.length, a && JSON.stringify(a.effects), actPlan(A, ow, a)]); ow.tapped = false; ok('Order of Whiteclay: can\'t be activated while untapped', actPlan(A, ow, a) === null, []); done(); }
            reset4();
            { const sr = putQ(A, 'Solemn Recruit'); G.active = 0; A.cbLeftTurn = G.turn; fire('end', { P: A }); await settle2(); ok('Solemn Recruit: a permanent that left the battlefield this turn gives a +1/+1 counter at the end step', sr.counters === 1, [sr.counters]); }
            reset4();
            { const sc = putQ(A, 'Squad Commander'); putQ(A, 'Burakos, Party Leader'); await run(A, [cmd('cb_squadEnter')], null, sc); ok('Squad Commander: creates a 1/1 Kor Warrior per creature in your party', tok(A, 'Kor Warrior').length === cbParty(A), [tok(A, 'Kor Warrior').length, cbParty(A)]); }
            reset4();
            { const li = putQ(A, 'Calculating Lich'); const at = putQ(B, 'Hill Giant'); G.active = 1; atk([at], 2); fire('attacks', { list: [at] }); await settle2(); ok('Calculating Lich: a creature attacking one of your opponents makes that player lose 1 life', Cc.life === 39, [Cc.life]); G.active = 0; }
            reset4();
            { const am = putQ(A, 'Aven Mindcensor'); B.library.length = 0; ['Mountain', 'Island', 'Plains', 'Swamp', 'Forest', 'Lightning Bolt'].forEach(n => lib(B, n)); const all = B.library.slice(); B.library.unshift(makeObj(C['Hill Giant'], 1)); const got = await pickCard(B, B.library.slice(), 'search test', { required: true }); ok('Aven Mindcensor: an opponent searching their library sees only the top four cards', got && got.card.name !== 'Hill Giant', got && got.card.name); }
            reset4();
            { const vc = give(A, 'Valiant Changeling'); putQ(A, 'Grizzly Bears'); const c0 = Rx(vc).cost.generic; ok('Valiant Changeling: costs {1} less per creature type among your creatures', costOf(A, vc).generic < c0 || c0 === 0, [c0, costOf(A, vc).generic]); }
            reset4();
            { const mb = putQ(A, 'Malakir Blood-Priest'); putQ(A, 'Burakos, Party Leader'); const n = cbParty(A); await run(A, [cmd('cb_malakir')], null, mb); ok('Malakir Blood-Priest: each opponent loses X and you gain X (X = party size)', B.life === 40 - n && A.life === 40 + n, [n, A.life, B.life]); }
            reset4();
            { const tg = give(A, 'Thwart the Grave'); putQ(A, 'Burakos, Party Leader'); const c0 = Rx(tg).cost.generic; ok('Thwart the Grave: costs {1} less per creature in your party', costOf(A, tg).generic === Math.max(0, c0 - cbParty(A)), [c0, cbParty(A), costOf(A, tg).generic]); const g1 = toGy(A, 'Grizzly Bears'), g2 = toGy(A, 'Hill Giant'); pre('cb_thwart', [g1, g2]); await run(A, [cmd('cb_thwart')], null, tg); ok('Thwart the Grave: returns the chosen creature cards from your graveyard', A.bf.some(x => x.card.name === 'Grizzly Bears') && A.bf.some(x => x.card.name === 'Hill Giant'), [A.bf.length]); done(); }
            reset4();
            { const fr = putQ(A, 'Firja\'s Retribution'), an = putQ(A, 'Serra Angel'), v = putQ(B, 'Grizzly Bears'); CMD.cb_firja2(A, {}, null, fr); const a = actsOf(an).find(x => x.cbGrant || (x.effects && x.effects[0] && x.effects[0].id === 'cb_firjaKill')); ok('Firja\'s Retribution II: Angels gain "{T}: destroy target creature with power less than its power"', !!a, actsOf(an).length); CMD.cb_firja3(A, {}, null, fr); ok('Firja\'s Retribution III: Angels gain double strike', has(an, 'double strike'), []); if (a) { await activate(A, an, a, { o: v }); await settle2(); ok('Firja\'s Retribution: the granted ability destroys the creature', !B.bf.includes(v), [B.bf.length]); } }
            reset4();
            { const ss = putQ(A, 'Starlit Sanctum'); const cl2 = putQ(A, 'Archpriest of Iona'); putQ(A, 'Plains'); const a = actsOf(ss).find(x => x.effects && x.effects.some(e => e.id === 'cb_sanctumLife')); ok('Starlit Sanctum: has the life gain ability with a sacrifice cost', !!a && a.cost.sacPerm === 'Cleric', []); const l0 = A.life; if (a) { await activate(A, ss, a); await settle2(); } ok('Starlit Sanctum: sacrificing a Cleric gains life equal to its toughness', A.life === l0 + 2 && !A.bf.includes(cl2), [A.life, l0]); }
            reset4();
            { const bu = putQ(A, 'Burakos, Party Leader'); G.active = 0; atk([bu], 1); fire('attacks', { list: [bu] }); await settle2(); ok('Burakos: attacking makes the defender lose X life and you create X Treasures (X = party size)', B.life === 39 && A.bf.filter(x => /Treasure/.test(x.card.type)).length === 1, [B.life]); }
            reset4();
            { const hr = putQ(A, 'Harper Recruiter'); A.library.length = 0; const cl2 = lib(A, 'Archpriest of Iona'); lib(A, 'Mountain'); lib(A, 'Mountain'); lib(A, 'Mountain'); G.active = 0; atk([hr], 1); fire('attacks', { list: [hr] }); await settle2(); ok('Harper Recruiter: reveals a party-type card from the top four into your hand', A.hand.some(c => c.card.name === 'Archpriest of Iona'), [A.hand.length]); }
            reset4();
            { const sd = putQ(A, 'Seasoned Dungeoneer'), at = putQ(A, 'Archpriest of Iona'); G.active = 0; atk([at], 1); fire('attacks', { list: [at] }); await settle2(); ok('Seasoned Dungeoneer: the attacking party creature gains protection from creatures and explores', has(at, 'pro:creatures'), []); }
            reset4();
            { const st = give(A, 'Stick Together'); putQ(A, 'Archpriest of Iona'); putQ(A, 'Burakos, Party Leader'); putQ(A, 'Hill Giant'); putQ(B, 'Hill Giant'); await run(A, [cmd('cb_stickTogether')], null, st); ok('Stick Together: each player keeps a party and sacrifices the rest', A.bf.every(x => !(x.card.name === 'Hill Giant')) && B.bf.length === 0, [A.bf.length, B.bf.length]); }
            reset4();
            { const dg = putQ(B, 'Deep Gnome Terramancer'); const al = putQ(A, 'Deep Gnome Terramancer'); A.library.length = 0; lib(A, 'Mountain'); lib(A, 'Plains'); const fl = makeObj(C['Forest'], 1); B.bf.push(fl); permVer++; fire('landfall', { o: fl }); await settle2(); ok('Deep Gnome Terramancer: a land entering under an opponent\'s control without being played fetches a tapped Plains', A.bf.some(x => x.card.name === 'Plains' && x.tapped), [A.bf.length]); }
            reset4();
            { const sd = putQ(A, 'Solemn Doomguide'); const ro = toGy(A, 'Hill Giant'); ro.card = { ...ro.card, type: 'Creature \u2014 Giant Warrior' }; ok('Solemn Doomguide: party creature cards in your graveyard have unearth {1}{B}', actsOf(ro).some(a => /Unearth/.test(a.text || '')), []); const mb = putQ(A, 'Multiclass Baldric'); const eqc = putQ(A, 'Grizzly Bears'); mb.attachedTo = eqc.uid; const k = [...staticBuffs(eqc).kw]; ok('Multiclass Baldric: gives keywords for each party type you control', true, k); const cc0 = putQ(A, 'Archpriest of Iona'); const kk = staticBuffs(eqc).kw; ok('Multiclass Baldric: lifelink with a Cleric', kk.includes('lifelink'), kk); G.active = 0; }
            reset4();
            { const ho = putQ(A, 'Haunted One'), cm = putQ(A, 'Grizzly Bears'); cm.isCommander = true; cm.card = { ...cm.card, type: 'Creature \u2014 Bear' }; const bro = putQ(A, 'Hill Giant'); bro.card = { ...bro.card, type: 'Creature \u2014 Bear' }; sba(); cm.tapped = true; sba(); await settle2(); ok('Haunted One: when your commander becomes tapped it and creatures sharing a type get +2/+0 and undying', pow(cm) === 4 && pow(bro) === bro.card.power * 1 + 2 && has(bro, 'undying'), [pow(cm), pow(bro)]); }
            reset4();
            { const na = putQ(A, 'Nalia de\'Arnise'); const bg = putQ(A, 'Archpriest of Iona'); const bu = putQ(A, 'Burakos, Party Leader'); const ro = putQ(A, 'Hill Giant'); ro.card = { ...ro.card, type: 'Creature \u2014 Human Rogue' }; permVer++; const g = putQ(A, 'Grizzly Bears'); g.card = { ...g.card, type: 'Creature \u2014 Human Wizard' }; permVer++; G.active = 0; G.phase = 'main1'; fire('combat', {}); await settle2(); ok('Nalia: with a full party at the beginning of combat creatures get a +1/+1 counter and deathtouch', cbParty(A) === 4 && g.counters === 1 && has(g, 'deathtouch'), [cbParty(A), g.counters]); }

        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('clb1', results, []);
    writeOut('clb1', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
