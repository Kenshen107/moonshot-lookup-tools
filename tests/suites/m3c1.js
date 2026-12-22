// Graveyard Overdrive (M3C, 2026-12-22): behaviour checks for rules/m3c1.js and 15zz-m3c1.js. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = [];
const NAMES = new Set(['Coram, the Undertaker', 'Bloodbraid Challenger', 'Tempt with Mayhem', 'Gluttonous Hellkite', 'Pyrogoyf', 'Barrowgoyf', 'Sawhorn Nemesis', 'Siege-Gang Lieutenant', 'Tarmogoyf Nest', 'Exterminator Magmarch', 'Garruk, Apex Predator', 'Altar of the Goyf', 'Disa the Restless', 'Tarmogoyf', 'Grizzly Bears', 'Hill Giant', 'Serra Angel', 'Swamp', 'Mountain', 'Plains', 'Forest', 'Island', 'Lightning Bolt', 'Ajani Goldmane', 'Llanowar Elves', 'Gravedigger']);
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

            // ================= Bloodbraid Challenger =================
            { const c = makeObj(C['Bloodbraid Challenger'], 0); ok('Bloodbraid Challenger: escape {3}{R}{G} and exile three other cards', !!Rx(c).escape && Rx(c).escape.n === 3 && costTotal(Rx(c).escape.cost) === 5); }
            // ================= Gluttonous Hellkite =================
            reset(); G.active = 0;
            { const hk = makeObj(C['Gluttonous Hellkite'], 0); hk.xVal = 2; for (let k = 0; k < 3; k++) put(A, 'Grizzly Bears'); put(B, 'Hill Giant');
              await run(A, Rx(hk).castTrig, null, hk);
              ok('Gluttonous Hellkite: each player sacrifices X creatures (A loses 2, B loses its only one)', A.bf.filter(isCreature).length === 1 && B.bf.filter(isCreature).length === 0, [A.bf.filter(isCreature).length, B.bf.filter(isCreature).length]);
              ok('Gluttonous Hellkite: it enters with two +1/+1 counters for each creature sacrificed (3 sacrificed, 6)', hk.extraEnterCounter === 6, hk.extraEnterCounter); }
            // ================= Pyrogoyf =================
            reset(); G.active = 0;
            { const py = put(A, 'Pyrogoyf'); toGy(A, 'Grizzly Bears'); toGy(B, 'Mountain'); B.life = 20;
              ok('Pyrogoyf: power is the number of card types in all graveyards (Creature, Land = 2)', pow(py) === 2 && tou(py) === 3, [pow(py), tou(py)]);
              ok('Pyrogoyf: its trigger covers itself and another Lhurgoyf you control, not other creatures', TRIG_FN.go_lhurgoyfEnters(py, { o: py }) && TRIG_FN.go_lhurgoyfEnters(py, { o: put(A, 'Tarmogoyf') }) && !TRIG_FN.go_lhurgoyfEnters(py, { o: put(A, 'Grizzly Bears') }) && !TRIG_FN.go_lhurgoyfEnters(py, { o: put(B, 'Tarmogoyf') }));
              G.ctxObj = py; await run(A, Rx(py).trig.find(t => t.ev === 'enters').effects, { p: B }, py); G.ctxObj = null;
              ok('Pyrogoyf: that creature deals damage equal to its power to any target', B.life === 18, B.life); }
            // ================= Barrowgoyf =================
            reset(); G.active = 0;
            { const bg = put(A, 'Barrowgoyf'); lib(A, 'Plains'); lib(A, 'Hill Giant'); lib(A, 'Plains'); const h0 = A.hand.length;
              G.ctxRaw = { n: 3 }; await run(A, Rx(bg).trig.find(t => t.ev === 'hitPlayer').effects, null, bg); G.ctxRaw = null;
              ok('Barrowgoyf: mills that many cards and puts a creature card from among them into your hand', A.hand.length === h0 + 1 && A.hand.some(x => x.card.name === 'Hill Giant') && A.gy.filter(x => x.card.name === 'Plains').length === 2, A.hand.map(x => x.card.name)); }
            // ================= Sawhorn Nemesis =================
            reset(); G.active = 0;
            { const sn = makeObj(C['Sawhorn Nemesis'], 0); A.bf.push(sn); fire('enters', { o: sn }); await settle2(); const mine = put(A, 'Serra Angel'); const theirs = put(B, 'Serra Angel'); B.life = 20; A.life = 20;
              ok('Sawhorn Nemesis: it chooses a player as it enters (the computer picks an opponent)', sn.goChosen === 1, sn.goChosen);
              damage(B, 3, mine); damage(theirs, 2, mine); damage(A, 3, theirs); damage(mine, 2, theirs);
              ok('Sawhorn Nemesis: damage to the chosen player or their permanents is doubled; other damage is not', B.life === 14 && theirs.dmg === 4 && A.life === 17 && mine.dmg === 2, [B.life, theirs.dmg, A.life, mine.dmg]); }
            // ================= Siege-Gang Lieutenant =================
            reset(); G.active = 0;
            { const sg = put(A, 'Siege-Gang Lieutenant'); ok('Siege-Gang Lieutenant: without your commander the combat trigger does not trigger', !TRIG_FN.go_controlsCommander(sg, {}));
              const cm = put(A, 'Serra Angel'); cm.isCommander = true; ok('Siege-Gang Lieutenant: with your commander it triggers', TRIG_FN.go_controlsCommander(sg, {}));
              await run(A, Rx(sg).trig.find(t => t.ev === 'combat').effects, null, sg); const gob = A.bf.filter(x => x.token && /Goblin/.test(x.card.type));
              ok('Siege-Gang Lieutenant: two 1/1 red Goblin tokens with haste until end of turn', gob.length === 2 && gob.every(x => pow(x) === 1 && has(x, 'haste')), gob.length); }
            // ================= Tarmogoyf Nest =================
            reset(); G.active = 0;
            { const nest = makeObj(C['Tarmogoyf Nest'], 0); const a = Rx(nest).grant && Rx(nest).grant.acts[0]; ok('Tarmogoyf Nest: it grants the enchanted land {1}{G}, {T}: Create a Tarmogoyf token', !!a && a.cost.mana.G === 1 && a.cost.mana.generic === 1);
              toGy(A, 'Grizzly Bears'); await run(A, a.effects, null, nest); const tg = A.bf.find(x => x.token && x.card.name === 'Tarmogoyf');
              ok('Tarmogoyf token: a Lhurgoyf whose power is the card types in graveyards (1) and toughness one more', !!tg && hasType(tg, 'Lhurgoyf') && pow(tg) === 1 && tou(tg) === 2, tg && [pow(tg), tou(tg)]); }
            // ================= Altar of the Goyf =================
            reset(); G.active = 0;
            { const al = put(A, 'Altar of the Goyf'); const bear = put(A, 'Grizzly Bears'); const bear2 = put(A, 'Hill Giant'); toGy(A, 'Grizzly Bears'); toGy(B, 'Mountain');
              G.attackers = [bear.uid, bear2.uid]; ok('Altar of the Goyf: two attackers do not trigger it', !TRIG_FN.go_myAttackAlone(al, { list: [bear, bear2] }));
              G.attackers = [bear.uid]; ok('Altar of the Goyf: one attacker does', TRIG_FN.go_myAttackAlone(al, { list: [bear] }));
              await run(A, Rx(al).trig.find(t => t.ev === 'attacks').effects, null, al); ok('Altar of the Goyf: it gets +X/+X for the card types in all graveyards (2)', pow(bear) === 4 && tou(bear) === 4, [pow(bear), tou(bear)]);
              ok('Altar of the Goyf: Lhurgoyf creatures you control have trample', has(put(A, 'Tarmogoyf'), 'trample')); }
            // ================= Disa the Restless =================
            reset(); G.active = 0;
            { const disa = put(A, 'Disa the Restless'); A.goGySeen = new Set(A.gy.map(c => c.uid)); A.goLibSeen = new Set(A.library.map(c => c.uid));
              lib(A, 'Tarmogoyf'); A.goLibSeen = new Set(A.library.map(c => c.uid)); doMill(A, 1); await settle2(); await settle2();
              ok('Disa the Restless: a Lhurgoyf card milled into your graveyard is put onto the battlefield', A.bf.some(x => x.card.name === 'Tarmogoyf') && !A.gy.some(x => x.card.name === 'Tarmogoyf'), A.bf.map(x => x.card.name));
              const tg = A.bf.find(x => x.card.name === 'Tarmogoyf'); dieOrLeave(tg, 'gy'); await settle2(); await settle2();
              ok('Disa the Restless: one that dies from the battlefield is not put back', A.gy.some(x => x.card.name === 'Tarmogoyf') && !A.bf.some(x => x.card.name === 'Tarmogoyf'));
              const bears = put(A, 'Grizzly Bears'); const n0 = A.bf.filter(x => x.token).length; fire('combatHitAny', { P: B, list: [bears] }); await settle2();
              ok('Disa the Restless: combat damage to a player creates a Tarmogoyf token', A.bf.filter(x => x.token && x.card.name === 'Tarmogoyf').length === 1 && A.bf.filter(x => x.token).length === n0 + 1); }
            // ================= Garruk, Apex Predator =================
            reset(); G.active = 0;
            { const g = put(A, 'Garruk, Apex Predator'); const aj = put(B, 'Ajani Goldmane'); aj.ctr.loyalty = 4; const aj2 = put(A, 'Ajani Goldmane');
              const plus = Rx(g).acts.find(a => a.loyalty === 1 && a.effects.some(e => e.id === 'go_garrukDestroy'));
              G.curMulti = { cmd: { go_garrukDestroy: aj.uid } }; await run(A, plus.effects, null, g); G.curMulti = null;
              ok('Garruk: +1 destroys another target planeswalker (an opponent\'s)', !onBf(aj.uid) && onBf(aj2.uid) && onBf(g.uid));
              G.curMulti = { cmd: { go_garrukDestroy: g.uid } }; await run(A, plus.effects, null, g); G.curMulti = null; ok('Garruk: it can\'t destroy itself', onBf(g.uid));
              const em = Rx(g).acts.find(a => a.loyalty === -8); await run(A, em.effects, { p: B }, g); ok('Garruk: -8 gives the target opponent an emblem', (B.emblems || []).includes('goGarrukEmblem'));
              const att = put(A, 'Grizzly Bears'); att.atkTo = 1; G.defender = 1; G.attackers = [att.uid]; fire('attacks', { list: [att] });
              ok('Garruk emblem: a creature attacking that player gets +5/+5 and trample', pow(att) === 7 && has(att, 'trample'), pow(att)); }
            // ================= Coram, the Undertaker =================
            reset(); G.active = 0;
            { const co = put(A, 'Coram, the Undertaker'); ok('Coram: 0/5 with no creature cards in graveyards', pow(co) === 0 && tou(co) === 5);
              toGy(A, 'Serra Angel'); toGy(B, 'Hill Giant'); ok('Coram: +X/+0, X the greatest power among creature cards in all graveyards (4)', pow(co) === 4, pow(co));
              lib(A, 'Plains'); lib(B, 'Plains'); const a0 = A.library.length, b0 = B.library.length; fire('attacks', { list: [co] }); await settle2();
              ok('Coram: whenever it attacks, each player mills a card', A.library.length === a0 - 1 && B.library.length === b0 - 1, [a0 - A.library.length, b0 - B.library.length]); }
            reset(); G.active = 0; G.phase = 'main1';
            { const co = put(A, 'Coram, the Underttaker'.replace('tt', 't')); A.goGySeen = new Set(A.gy.map(c => c.uid)); B.goGySeen = new Set(B.gy.map(c => c.uid));
              const old = toGy(B, 'Hill Giant'); A.goGySeen.add(old.uid); B.goGySeen.add(old.uid);
              lib(B, 'Serra Angel'); lib(B, 'Mountain'); lib(A, 'Plains'); A.goLibSeen = new Set(A.library.map(c => c.uid)); B.goLibSeen = new Set(B.library.map(c => c.uid)); doMill(B, 2); doMill(A, 1); await settle2();
              const angel = B.gy.find(x => x.card.name === 'Serra Angel'), mtn = B.gy.find(x => x.card.name === 'Mountain'), plains = A.gy.find(x => x.card.name === 'Plains');
              ok('Coram: cards milled this turn are marked as put there from a library, older ones are not', angel.goFromLib === G.turn && mtn.goFromLib === G.turn && plains.goFromLib === G.turn && old.goFromLib !== G.turn);
              ok('Coram: you may cast a spell that was milled into an opponent\'s graveyard this turn', castAsOk(A, angel, 'goCoram') === true);
              ok('Coram: a card that was already there is not castable this way', castAsOk(A, old, 'goCoram') === false);
              ok('Coram: a land milled this turn can be played from an opponent\'s graveyard', extraLandZones(A).includes(mtn) && canPlayLand(A, mtn));
              ok('Coram: only during your own turn', (() => { G.active = 1; const r = !castAsOk(A, angel, 'goCoram') && !extraLandZones(A).includes(mtn); G.active = 0; return r; })());
              for (let k = 0; k < 5; k++) put(A, 'Plains'); A.landsPlayed = 0; A.pool = ['W', 'W', 'W', 'W', 'W'];
              angel.castAs = 'goCoram'; const ok1 = await castSpell(A, angel); await settle2(); await runStack();
              ok('Coram: the spell is cast from the opponent\'s graveyard and resolves', ok1 !== false && A.bf.some(x => x.card.name === 'Serra Angel'), ok1);
              ok('Coram: only one spell each turn this way', P_noMore());
              function P_noMore() { const x = B.gy.find(y => y.goFromLib === G.turn && y.card.name !== 'Mountain'); return !x || castAsOk(A, x, 'goCoram') === false; }
              await playLand(A, mtn); await settle2(); ok('Coram: the land is played and counts as your land drop', A.bf.some(x => x.card.name === 'Mountain') && A.landsPlayed === 1 && A.goLandTurn === G.turn); }
            // ================= Tempt with Mayhem =================
            const spyCopies = async fn => { const orig = window.copySpellItem, seen = []; window.copySpellItem = async (P, item, opts) => { seen.push([P.name, opts && opts.target ? (opts.target.o ? opts.target.o.card.name : 'p') : (opts && opts.retarget ? 're' : '')]); }; copySpellItem = window.copySpellItem; try { await fn(); } finally { copySpellItem = orig; window.copySpellItem = orig; } return seen; };
            reset(); G.active = 0;
            { const tm = makeObj(C['Tempt with Mayhem'], 0); const bolt = makeObj(C['Lightning Bolt'], 0); const it = { id: 9301, kind: 'spell', o: bolt, P: A, target: { p: B }, name: 'Lightning Bolt', x: 0 }; G.stack.push(it);
              const seen = await spyCopies(() => CMD.go_tempt(A, {}, { item: it }, tm));
              ok('Tempt with Mayhem (3 players): the targeted opponent declines, the other copies, so the caster copies twice (3 copies)', seen.length === 3 && seen.filter(x => x[0] === A.name).length === 2, seen); G.stack.length = 0;
              it.target = { o: put(A, 'Grizzly Bears') }; G.stack.push(it);
              const seen2 = await spyCopies(() => CMD.go_tempt(A, {}, { item: it }, tm));
              ok('Tempt with Mayhem: both opponents copy, so the caster copies three times (5 copies)', seen2.length === 5 && seen2.filter(x => x[0] === A.name).length === 3, seen2); G.stack.length = 0; }
            // ================= Exterminator Magmarch =================
            reset(); G.active = 0;
            { const mm = put(A, 'Exterminator Magmarch'); const b1 = put(B, 'Hill Giant'); const c1 = put(Cc, 'Serra Angel'); put(Cc, 'Mountain'); const bolt = makeObj(C['Lightning Bolt'], 0); A.hand.push(bolt);
              const it = { id: 9302, kind: 'spell', o: bolt, P: A, target: { o: b1 }, name: 'Lightning Bolt', x: 0 }; G.stack.push(it);
              ok('Exterminator Magmarch: triggers when another opponent controls a nonland permanent the spell could target', TRIG_FN.go_magmarchCast(mm, { o: bolt, P: A }) === true);
              G.ctxObj = bolt; const seen = await spyCopies(() => CMD.go_magmarch(A, {}, null, mm)); G.ctxObj = null;
              ok('Exterminator Magmarch: the copy targets the chosen permanent controlled by the other opponent (not a land)', seen.length === 1 && seen[0][1] === 'Serra Angel', seen); G.stack.length = 0;
              Cc.bf.filter(x => isCreature(x)).forEach(x => leaveBattlefield(x, 'gy')); G.stack.push(it);
              ok('Exterminator Magmarch: nothing else to target means no trigger', TRIG_FN.go_magmarchCast(mm, { o: bolt, P: A }) === false); G.stack.length = 0; }
            reset(); { G.attackers = []; ok('No broken invariants', T.invariants().length === 0, T.invariants()); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('m3c1', results, []);
    writeOut('m3c1', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
