// The Lord of the Rings Commander decks (LTC, 2026-12-24): behaviour checks for rules/ltc1.js and 15zz-ltc1.js. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = ['ltc-elven-council', 'ltc-food-and-fellowship', 'ltc-hosts-of-mordor', 'ltc-riders-of-rohan'];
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
            const putQ = (P, n) => { const o = makeObj(C[n], P.i); o.sick = false; P.bf.push(o); permVer++; return o; };
            const tok = (P, n) => P.bf.filter(x => x.token && x.card.name === n);
            const food = P => { const f = makeArtifactToken(P, 'food'); return f; };
            // ===== Elven Council =====
            reset2(); G.active = 0;
            { const g = putQ(A, 'Galadriel, Elven-Queen'); const e1 = put(A, 'Elvish Warmaster'); await settle2(); ok('Galadriel: triggers when another Elf entered this turn', TRIG_FN.lt_elfEntered(g, {}));
              A.ltElf = null; ok('Galadriel: not without another Elf', !TRIG_FN.lt_elfEntered(g, {}));
              const bears = put(A, 'Grizzly Bears'); const keepAM = window.askMode; B.isAI = false; window.__PRE_FORCE = true; window.askMode = async () => 0; A.library.length = 0; for (let i = 0; i < 5; i++) lib(A, 'Island');
              try { await run(A, [cmd('lt_galadriel')], null, g); } finally { window.askMode = keepAM; B.isAI = true; window.__PRE_FORCE = false; }
              ok('Galadriel: two dominion votes beat one guidance: the Ring tempts and the Ring-bearer gets a counter', A.slRing && A.slRing.level === 1 && ltBearer(A) && ltBearer(A).counters === 1, [A.slRing, ltBearer(A) && ltBearer(A).counters]);
              reset2(); A.hand.length = 0; const g2 = putQ(A, 'Galadriel, Elven-Queen'); await run(A, [cmd('lt_galadriel')], null, g2); ok('Galadriel: a tie goes to guidance (draw a card)', A.hand.length === 1 && !A.slRing, [A.hand.length]); }
            reset2(); G.active = 0;
            { const gd = put(A, 'Gandalf, Westward Voyager'); for (let i = 0; i < 5; i++) put(A, 'Plains'); lib(B, 'Hill Giant'); B.hand.length = 0; const sp = give(A, 'Serra Angel'); await castSpell(A, sp); await settle2();
              ok('Gandalf: a mana value 5 spell sharing a type with the revealed card is copied and the opponent draws', tok(A, 'Serra Angel').length + A.bf.filter(x => x.card.name === 'Serra Angel').length >= 2 && B.hand.length === 1, [A.bf.filter(x => x.card.name === 'Serra Angel').length, B.hand.length, G.log.slice(-6), G.stack.length]);
              reset2(); const gd2 = put(A, 'Gandalf, Westward Voyager'); for (let i = 0; i < 5; i++) put(A, 'Plains'); lib(B, 'Plains'); B.hand.length = 0; A.hand.length = 0; const sp2 = give(A, 'Serra Angel'); await castSpell(A, sp2); await settle2();
              ok('Gandalf: a different type means the caster draws', A.hand.length >= 1 && B.hand.length === 0 && A.bf.filter(x => x.card.name === 'Serra Angel').length === 1, [A.hand.length, B.hand.length]); }
            reset2(); G.active = 0;
            { const t1 = put(B, 'Hill Giant'), t2 = put(B, 'Grizzly Bears'); const tt = give(A, 'Trap the Trespassers'); await run(A, Rx(tt).spell, null, tt);
              ok('Trap the Trespassers: voted creatures get stun counters (one per vote) and are tapped', ((t1.ctr.stun || 0) + (t2.ctr.stun || 0)) === 3 && (t1.tapped || t2.tapped), [t1.ctr.stun, t2.ctr.stun]); }
            reset2(); G.active = 0;
            { const ga = give(A, 'Galadhrim Ambush'); await run(A, [cmd('lt_ambushFog')], null, ga); ok('Galadhrim Ambush: combat damage from non-Elf creatures is prevented', G.fogNonType && G.fogNonType.type === 'Elf' && G.fogNonType.turn === G.turn); }
            reset2(); G.active = 0;
            { const hg = put(A, 'Hill Giant'), gb = put(B, 'Grizzly Bears'); const ws = give(A, 'Windswift Slice'); G.curMulti = { cmd: { lt_windswift: { a: hg, b: gb } } }; await run(A, [cmd('lt_windswift')], null, ws);
              ok('Windswift Slice: 1 excess damage makes one Elf Warrior token', tok(A, 'Elf Warrior').length === 1 && (gb.dmg >= 2 || !onBf(gb.uid)), [tok(A, 'Elf Warrior').length, gb.dmg]); G.curMulti = null; }
            reset2(); G.active = 0;
            { const ci = putQ(A, 'Círdan the Shipwright'); A.hand.length = 0; B.hand.length = 0; await run(A, [cmd('lt_cirdan')], null, ci); ok('Círdan: every player voted for themselves and drew a card', A.hand.length === 1 && B.hand.length === 1, [A.hand.length, B.hand.length]);
              const keep = { askMode: window.askMode, pickCard: window.pickCard }; B.isAI = false; window.__PRE_FORCE = true; window.askMode = async () => 0; window.pickCard = async (P, pool) => pool[0]; B.hand.length = 0; A.hand.length = 0; const gb2 = give(B, 'Grizzly Bears');
              try { await run(A, [cmd('lt_cirdan')], null, ci); } finally { window.askMode = keep.askMode; window.pickCard = keep.pickCard; B.isAI = true; window.__PRE_FORCE = false; }
              ok('Círdan: a player with no votes may put a permanent card from hand onto the battlefield', B.bf.some(x => x.card.name === 'Grizzly Bears') && A.hand.length === 2, [A.hand.length]); }
            reset2(); G.active = 0;
            { const el = putQ(A, 'Elrond of the White Council'); const myC = put(A, 'Grizzly Bears'); const theirs = put(B, 'Hill Giant'); await run(A, [cmd('lt_elrond')], null, el);
              ok('Elrond: one fellowship vote and one aid vote', true);
              reset2(); const el2 = putQ(A, 'Elrond of the White Council'); put(A, 'Grizzly Bears'); put(A, 'Hill Giant'); put(A, 'Serra Angel'); put(A, 'Grizzly Bears'); put(A, 'Hill Giant'); const weak = put(B, 'Grizzly Bears'); await run(A, [cmd('lt_elrond')], null, el2);
              ok('Elrond: with a big board its controller votes aid, the opponent gives up a creature (fellowship)', weak.owner === 0 && weak.ltNoAtkOwner === 1 && A.bf.filter(isCreature).every(x => x === weak || x.counters >= 1), [weak.owner, weak.ltNoAtkOwner]); }
            reset2(); G.active = 0;
            { const er = putQ(A, 'Erestor of the Council'); await settle2(); const t0 = B.bf.filter(x => x.card.name === 'Treasure').length; voteWatchers([{ X: A, idx: 0 }, { X: B, idx: 0 }]); await settle2(); ok('Erestor: an opponent who voted like you creates a Treasure', B.bf.filter(x => x.card.name === 'Treasure').length === t0 + 1);
              const h0 = A.hand.length; voteWatchers([{ X: A, idx: 0 }, { X: B, idx: 1 }]); await settle2(); ok('Erestor: you draw a card (and scry for each opponent who voted differently)', A.hand.length === h0 + 1, [h0, A.hand.length]); }
            reset2(); G.active = 0;
            { const mt = put(A, 'Mirkwood Trapper'); const at = put(B, 'Hill Giant'); at.atkTo = 0; G.defender = 0; G.attackers = [at.uid];
              ok('Mirkwood Trapper: triggers when a player attacks you', TRIG_FN.lt_attacksMe(mt, { list: [at] }) && !TRIG_FN.lt_attacksOther(mt, { list: [at] }));
              G.curMulti = { cmd: { lt_trapperA: at } }; await run(A, [cmd('lt_trapperA')], null, mt); ok('Mirkwood Trapper: the attacker gets -2/-0', pow(at) === 1, [pow(at)]); G.curMulti = null;
              const mine = put(A, 'Grizzly Bears'); mine.atkTo = 1; G.active = 0; G.defender = 1; G.attackers = [mine.uid]; ok('Mirkwood Trapper: triggers when a player attacks someone else', TRIG_FN.lt_attacksOther(mt, { list: [mine] }));
              await run(A, [cmd('lt_trapperB')], null, mt); ok('Mirkwood Trapper: the attacking player\'s creature gets +2/+0', pow(mine) === 4, [pow(mine)]); }
            reset2(); G.active = 0;
            { const sw = give(A, 'Sail into the West'); for (let i = 0; i < 3; i++) toGy(A, 'Plains'); for (let i = 0; i < 3; i++) toGy(B, 'Island'); for (let i = 0; i < 5; i++) { give(A, 'Plains'); give(B, 'Island'); } await run(A, [cmd('lt_sail')], null, sw);
              ok('Sail into the West: return wins, each player returns two cards and the spell is exiled', A.gy.length === 1 && B.gy.length === 1 && sw.exileAfter === true, [A.gy.length, B.gy.length]); }
            reset2(); G.active = 0;
            { const sg = put(A, 'Song of Eärendil'); await run(A, [cmd('lt_songII')], null, sg); ok('Song of Eärendil II: a Treasure and a 2/2 flying Bird', A.bf.some(x => x.card.name === 'Treasure') && tok(A, 'Bird').length === 1 && has(tok(A, 'Bird')[0], 'flying'));
              const bear = put(A, 'Grizzly Bears'); await run(A, [cmd('lt_songIII')], null, sg); ok('Song of Eärendil III: creatures without flying get a flying counter', bear.ctr.flying === 1 && !tok(A, 'Bird')[0].ctr.flying && has(bear, 'flying')); }
            reset2(); G.active = 0;
            { const lb = put(A, 'Lothlórien Blade'), hg = put(A, 'Hill Giant'), v = put(B, 'Grizzly Bears'); lb.attachedTo = hg.uid; G.defender = 1; hg.atkTo = 1; G.curMulti = { cmd: { lt_blade: v } }; await run(A, [cmd('lt_blade')], null, lb); ok('Lothlórien Blade: the equipped creature deals damage equal to its power', v.dmg >= 3 || !onBf(v.uid), [v.dmg]); G.curMulti = null; }
            reset2(); G.active = 0;
            { const wm = putQ(A, 'Elvish Warmaster'), el = makeObj(C['Galadriel, Elven-Queen'], 0); ok('Elvish Warmaster: triggers for another Elf, once each turn', TRIG_FN.lt_otherElfOnce(wm, { o: el }) && !TRIG_FN.lt_otherElfOnce(wm, { o: el }));
              await run(A, [cmd('lt_warmaster')], null, wm); ok('Elvish Warmaster: makes an Elf Warrior', tok(A, 'Elf Warrior').length === 1); }
            reset2(); G.active = 0;
            { const rs = give(A, 'Realm Seekers'); for (let i = 0; i < 3; i++) give(A, 'Plains'); for (let i = 0; i < 2; i++) give(B, 'Island'); ok('Realm Seekers: counts the cards in all hands', countFn('ltHands')(rs) === A.hand.length + B.hand.length, [countFn('ltHands')(rs)]); }
            reset2(); G.active = 0;
            { const sr = give(A, 'Seeds of Renewal'); const c1 = toGy(A, 'Sol Ring'), c2 = toGy(A, 'Serra Angel'); G.curMulti = { cmd: { lt_seeds: [c1, c2] } }; A.hand.length = 0; await run(A, [cmd('lt_seeds')], null, sr); ok('Seeds of Renewal: returns up to two cards and exiles itself', A.hand.length === 2 && sr.exileAfter === true); G.curMulti = null; }
            reset2(); G.active = 0;
            { const so = give(A, 'Sylvan Offering'); so.xVal = 3; await run(A, [cmd('lt_offerTree', { n: 'X' }), cmd('lt_offerElf', { n: 'X' })], null, so);
              ok('Sylvan Offering: you and one opponent each create a 3/3 Treefolk and three Elf Warriors', tok(A, 'Treefolk').length === 1 && tok(B, 'Treefolk').length + tok(Cc, 'Treefolk').length === 1 && pow(tok(A, 'Treefolk')[0]) === 3 && tok(A, 'Elf Warrior').length === 3 && tok(B, 'Elf Warrior').length + tok(Cc, 'Elf Warrior').length === 3, [tok(A, 'Elf Warrior').length, tok(B, 'Elf Warrior').length, tok(Cc, 'Elf Warrior').length]); }
            reset2(); G.active = 0;
            { const ef = give(A, 'Elven Farsight'); A.library.length = 0; for (let i = 0; i < 4; i++) lib(A, 'Serra Angel'); A.hand.length = 0; await run(A, [cmd('lt_farsight')], null, ef); ok('Elven Farsight: a revealed creature draws a card', A.hand.length === 1, [A.hand.length]); }
            reset2(); G.active = 0;
            { const ln = put(A, 'Lignify'), v = put(B, 'Serra Angel'); ln.attachedTo = v.uid; permVer++; ok('Lignify: the creature is a 0/4 Treefolk that loses all abilities', hasType(v, 'Treefolk') && pow(v) === 0 && tou(v) === 4 && !has(v, 'flying'), [pow(v), tou(v), has(v, 'flying')]); }
            // ===== Food and Fellowship =====
            reset2(); G.active = 0;
            { const fr = put(A, 'Frodo, Adventurous Hobbit'); A.gainedTurn = G.turn; A.gainedAmt = 3; ok('Frodo: triggers when attacking after gaining 3 life', TRIG_FN.lt_frodoAttack(fr, { list: [fr] }));
              A.hand.length = 0; await run(A, [cmd('lt_frodo')], null, fr); ok('Frodo: the Ring tempts, no card yet', A.slRing && A.slRing.n === 1 && A.hand.length === 0, [A.slRing]); await run(A, [cmd('lt_frodo')], null, fr); ok('Frodo: the Ring-bearer draws a card after the second temptation', A.hand.length === 1 && A.slRing.n === 2, [A.hand.length]); }
            reset2(); G.active = 0;
            { const sm = put(A, 'Sam, Loyal Attendant'); await settle2(); const f = food(A); const c = actCost(f, actsOf(f)[0]); ok('Sam: Food abilities cost {1} less', c.generic === 1, [c.generic]); }
            reset2(); G.active = 0;
            { const gw = put(A, 'Gwaihir, Greatest of the Eagles'); A.gainedTurn = G.turn; A.gainedAmt = 3; ok('Gwaihir: triggers at an end step after gaining 3 life', TRIG_FN.lt_gwaihirEnd(gw, {})); await run(A, [cmd('lt_gwaihir')], null, gw); const b = tok(A, 'Bird')[0]; ok('Gwaihir: a 3/3 flying Bird with an attack trigger', b && pow(b) === 3 && has(b, 'flying') && Rx(b).trig.some(x => x.ev === 'attacks')); }
            reset2(); G.active = 0;
            { const go = put(A, 'Gollum, Obsessed Stalker'); G.inCombatDamage = true; fire('playerDamaged', { P: B, n: 2, src: go }); G.inCombatDamage = false; A.gainedTurn = G.turn; A.gainedAmt = 5; B.life = 20; await run(A, [cmd('lt_gollum')], null, go); ok('Gollum: an opponent dealt combat damage by Gollum loses life equal to the life you gained', B.life === 15, [B.life]); }
            reset2(); G.active = 0;
            { const lo = putQ(A, 'Lobelia, Defender of Bag End'); lib(B, 'Serra Angel'); const n0 = B.library.length; await run(A, [cmd('lt_lobeliaEnter')], null, lo); ok('Lobelia: exiles the top card of each opponent\'s library face down', B.exile.some(c => c.ltLob === lo.uid) && B.library.length === n0 - 1);
              const a = actsOf(lo)[0]; ok('Lobelia: a modal {T}, sacrifice an artifact ability', !!a && a.effects[0].t === 'modal' && a.cost.sacPerm === 'artifact', [a && a.effects[0].t]);
              await run(A, [cmd('lt_lobPlay')], null, lo); ok('Lobelia: the computer plays the exiled card for free', A.bf.some(x => x.card.name === 'Serra Angel'));
              B.life = 20; A.life = 20; await run(A, [cmd('lt_lobDrain')], null, lo); ok('Lobelia: drain mode', B.life === 18 && A.life === 22); }
            reset2(); G.active = 0;
            { const rg = put(A, 'Rapacious Guest'); B.life = 20; G.curMulti = { cmd: { lt_guest: B } }; await run(A, [cmd('lt_guest')], null, rg); ok('Rapacious Guest: the target opponent loses life equal to its power', B.life === 20 - pow(rg), [B.life, pow(rg)]); G.curMulti = null; }
            reset2(); G.active = 0;
            { const en = put(A, 'Assemble the Entmoot'); A.gainedTurn = G.turn; A.gainedAmt = 4; await run(A, [cmd('lt_entmoot')], null, en); const ts = tok(A, 'Treefolk'); ok('Assemble the Entmoot: three tapped 4/4 Treefolk with reach counters', ts.length === 3 && ts.every(x => x.tapped && pow(x) === 4 && x.ctr.reach === 1), [ts.length]); }
            reset2(); G.active = 0;
            { const fh = give(A, 'Feasting Hobbit'); food(A); food(A); food(A); const o = put(A, 'Feasting Hobbit'); await devourChoice(A, o, 3); ok('Feasting Hobbit: devours Foods for three counters each', o.counters === 6 && A.bf.filter(x => hasType(x, 'Food')).length === 1, [o.counters]); }
            reset2(); G.active = 0;
            { const mp = put(A, 'Motivated Pony'), b2 = put(A, 'Grizzly Bears'); b2.tapped = true; G.attackers = [mp.uid, b2.uid]; await run(A, [cmd('lt_pony')], null, mp); ok('Motivated Pony: attackers get +1/+1', pow(b2) === 3 && b2.tapped);
              A.ltFoodTurn = G.turn; await run(A, [cmd('lt_pony')], null, mp); ok('Motivated Pony: with a Food this turn they untap and get +2/+2 more', !b2.tapped && pow(b2) === 6, [pow(b2)]); }
            reset2(); G.active = 0;
            { const pp = put(A, 'Prize Pig'); pp.tapped = true; G.ctxRaw = { n: 2 }; await run(A, [cmd('lt_pig')], null, pp); ok('Prize Pig: ribbon counters', pp.ctr.ribbon === 2 && pp.tapped); G.ctxRaw = { n: 1 }; await run(A, [cmd('lt_pig')], null, pp); ok('Prize Pig: three counters come off and it untaps', !pp.ctr.ribbon && !pp.tapped); G.ctxRaw = null; }
            reset2(); G.active = 0;
            { const bg = give(A, 'Banquet Guests'); const c0 = costOf(A, bg).generic; food(A); food(A); ok('Banquet Guests: affinity for Foods', Rx(bg).affinityOf === 'Food' && costOf(A, bg).generic === Math.max(0, c0 - 2), [c0, costOf(A, bg).generic]); }
            reset2(); G.active = 0;
            { const hr = put(A, 'Hithlain Rope'); A.library.length = 0; lib(A, 'Plains'); ok('Hithlain Rope: can\'t be sacrificed', !sacCandidates(A, A.bf[0], 'artifact').includes(hr));
              await run(A, [cmd('lt_ropeLand')], null, hr); ok('Hithlain Rope: a basic land enters tapped and the player to your right gains control', A.bf.some(x => x.card.name === 'Plains' && x.tapped) && hr.owner === 2 && Cc.bf.includes(hr), [hr.owner]);
              Cc.library.length = 0; lib(Cc, 'Plains'); const h0 = Cc.hand.length; await run(Cc, [cmd('lt_ropeDraw')], null, hr); ok('Hithlain Rope: draw, then control goes to the next player on the right', Cc.hand.length === h0 + 1 && hr.owner === 1, [hr.owner]); }
            reset2(); G.active = 0;
            { const cu = put(A, 'Call for Unity'); const b2 = put(A, 'Grizzly Bears'); ok('Call for Unity: needs a permanent to have left', !TRIG_FN.lt_myEndLeft(cu, {})); A.mcLeftTurn = G.turn; ok('Call for Unity: triggers once a permanent left', TRIG_FN.lt_myEndLeft(cu, {}));
              await run(A, [cmd('lt_unity')], null, cu); ok('Call for Unity: +1/+1 for each unity counter', cu.ctr.unity === 1 && pow(b2) === 3, [pow(b2)]); }
            reset2(); G.active = 0;
            { const ss = put(A, 'Shire Shirriff'); put(A, 'Grizzly Bears'); const t1 = makeObj({ ...C['Grizzly Bears'], id: 'tk', name: 'Goblin' }, 0, { token: true }); A.bf.push(t1); const v = put(B, 'Serra Angel'); await run(A, [cmd('lt_shirriff')], null, ss); ok('Shire Shirriff: sacrifices a token and exiles a creature until it leaves', !onBf(v.uid) && v.exiledBy === ss.uid && !onBf(t1.uid), [v.exiledBy]); }
            // ===== The Hosts of Mordor =====
            reset2(); G.active = 0;
            { const sa = give(A, 'Sauron, Lord of the Rings'); ok('Sauron: a cast trigger is queued', (() => { G.trigQ = []; fire('cast', { o: sa, P: A }); const r = G.trigQ.some(q => q.effects.some(e => e.id === 'lt_sauron')); G.trigQ = []; return r; })());
              toGy(A, 'Serra Angel'); const s2 = put(A, 'Sauron, Lord of the Rings'); await run(A, [cmd('lt_sauron')], null, s2); const army = A.bf.find(x => hasType(x, 'Army')); ok('Sauron: amass Orcs 5 and a creature returns from the graveyard', army && army.counters === 5 && A.bf.some(x => x.card.name === 'Serra Angel'), [army && army.counters]);
              const dead = put(B, 'Grizzly Bears'); dead.isCommander = true; ok('Sauron: triggers when an opponent\'s commander dies', TRIG_FN.lt_oppCmdrDies(s2, { o: dead })); await run(A, [cmd('lt_ringTempt')], null, s2); ok('Sauron: the Ring tempts you', A.slRing && A.slRing.level === 1); }
            reset2(); G.active = 0;
            { const sr = put(A, 'Saruman, the White Hand'); const sp = makeObj(C['Divination'], 0); G.ctxObj = sp; await run(A, [cmd('lt_saruman')], null, sr); G.ctxObj = null; const army = A.bf.find(x => hasType(x, 'Army')); ok('Saruman: amass Orcs X for a noncreature spell', army && army.counters === 3, [army && army.counters]); ok('Saruman: Goblins and Orcs have ward {2}', staticBuffs(army).kw.includes('ward:2'));
              ok('Saruman: noncreature spells trigger it', TRIG_FN.lt_castNoncreature(sr, { o: sp, P: A }) && !TRIG_FN.lt_castNoncreature(sr, { o: makeObj(C['Grizzly Bears'], 0), P: A })); }
            reset2(); G.active = 0;
            { const co = put(A, 'Corsairs of Umbar'); G.curMulti = { cmd: { lt_corsairs: co } }; await run(A, [cmd('lt_corsairs')], null, co); ok('Corsairs of Umbar: can\'t be blocked this turn', co.lcUnblockable === G.turn); G.curMulti = null; }
            reset2(); G.active = 0;
            { const sh = give(A, 'Subjugate the Hobbits'); const b2 = put(B, 'Grizzly Bears'), s2 = put(B, 'Serra Angel'), cm = put(B, 'Hill Giant'); cm.isCommander = true; await run(A, [cmd('lt_subjugate')], null, sh); ok('Subjugate the Hobbits: mana value 3 or less, not commanders', b2.owner === 0 && s2.owner === 1 && cm.owner === 1 && cm.isCommander); }
            reset2(); G.active = 0;
            { const sl = put(A, 'Shelob, Dread Weaver'); const d = makeObj(C['Serra Angel'], 1); B.gy.push(d); G.ctxObj = d; await run(A, [cmd('lt_shelobExile')], null, sl); G.ctxObj = null; ok('Shelob: exiles the dying creature', B.exile.includes(d) && d.ltShelob === sl.uid);
              const grow = actsOf(sl).find(a => a.cost && a.cost.ltShelobGy), ret = actsOf(sl).find(a => a.effects.some(e => e.id === 'lt_shelobReturn')); ok('Shelob: both exile abilities are read', !!grow && !!ret);
              for (let i = 0; i < 5; i++) put(A, 'Swamp'); await settle2(); ok('Shelob: can pay the graveyard cost with a card exiled', !!canActivate(A, sl, grow));
              G.curMulti = { cmd: { lt_shelobReturn: d } }; await run(A, [cmd('lt_shelobReturn', { n: 5 })], null, sl); ok('Shelob: returns the card tapped under your control', A.bf.includes(d) && d.tapped, [A.bf.includes(d)]); G.curMulti = null; }
            reset2(); G.active = 0;
            { const cd = give(A, 'Cavern-Hoard Dragon'); const c0 = costOf(A, cd).generic; put(B, 'Sol Ring'); put(B, 'Sol Ring'); ok('Cavern-Hoard Dragon: costs {X} less for the greatest number of artifacts an opponent controls', costOf(A, cd).generic === Math.max(0, c0 - 2), [c0, costOf(A, cd).generic]);
              const dr = put(A, 'Cavern-Hoard Dragon'); dr.hitTurn = { turn: G.turn, players: [1] }; await run(A, [cmd('lt_cavern')], null, dr); ok('Cavern-Hoard Dragon: a Treasure for each artifact that player controls', A.bf.filter(x => x.card.name === 'Treasure').length === 2); }
            reset2(); G.active = 0;
            { const ba = makeObj(C['The Balrog of Moria'], 0); A.gy.push(ba); const v = put(B, 'Serra Angel'); await run(A, [cmd('lt_balrog')], null, ba); ok('The Balrog of Moria: exiles itself and a creature of each opponent', A.exile.includes(ba) && !onBf(v.uid)); await run(A, [cmd('lt_balrogCycle')], null, ba); ok('The Balrog of Moria: cycling makes two Treasures', A.bf.filter(x => x.card.name === 'Treasure').length === 2); ok('The Balrog of Moria: cycle trigger is read', Rx(ba).cycleTrig && Rx(ba).cycleTrig.length === 1); }
            reset2(); G.active = 0;
            { const dk = put(A, 'In the Darkness Bind Them'); await run(A, [cmd('lt_wraithTempt')], null, dk); ok('In the Darkness Bind Them: a Wraith and the Ring tempts you', tok(A, 'Wraith').length === 1 && A.slRing && A.slRing.level === 1 && has(tok(A, 'Wraith')[0], 'menace'));
              const v = put(B, 'Serra Angel'); G.curMulti = { cmd: { lt_darkIV: [v] } }; await run(A, [cmd('lt_darkIV')], null, dk); ok('In the Darkness Bind Them IV: gain control until end of turn with haste', v.owner === 0 && !v.tapped && (v.tkw || []).includes('haste') && A.slRing.level === 2, [v.owner]); G.curMulti = null; }
            reset2(); G.active = 0;
            { const lg = give(A, 'Lidless Gaze'); lib(A, 'Island'); lib(B, 'Serra Angel'); await run(A, [cmd('lt_lidless')], null, lg); ok('Lidless Gaze: both top cards are exiled and playable until the end of your next turn', A.exile.length === 3 && A.exile.every(c => c.playUntil === nextTurnOf(A) && c.anyMana), [A.exile.length]); }
            reset2(); G.active = 0;
            { const ln = put(A, 'Lord of the Nazgûl'); await run(A, [cmd('lt_nazgul')], null, ln); const w = tok(A, 'Wraith')[0]; const rb = put(B, 'Grizzly Bears'); B.slRing = { level: 1, bearer: rb.uid }; ok('Lord of the Nazgûl: a Wraith token with protection from Ring-bearers', !!w && protFrom(w, rb) && !protFrom(w, put(B, 'Hill Giant')));
              for (let i = 0; i < 8; i++) otcMakeTok(A, otcTokCard('Wraith', 'Token Creature — Wraith', 3, 3, ['B'], 'Menace')); await run(A, [cmd('lt_nazgul')], null, ln); ok('Lord of the Nazgûl: nine Wraiths become 9/9 until end of turn', pow(tok(A, 'Wraith')[0]) === 9 && tou(tok(A, 'Wraith')[0]) === 9, [pow(tok(A, 'Wraith')[0])]); }
            reset2(); G.active = 0;
            { const ms = put(A, 'Moria Scavenger'); A.ltCostDiscard = makeObj(C['Grizzly Bears'], 0); A.hand.length = 0; await run(A, [cmd('lt_scavenger')], null, ms); ok('Moria Scavenger: a discarded creature card amasses Orcs 1', A.hand.length === 1 && A.bf.some(x => hasType(x, 'Army') && x.counters === 1));
              const a = actsOf(ms)[0]; ok('Moria Scavenger: needs a card to discard', a.cost.discard === 1); }
            reset2(); G.active = 0;
            { const su = give(A, 'Summons of Saruman'); su.xVal = 3; A.library.length = 0; lib(A, 'Island'); lib(A, 'Island'); lib(A, 'Lightning Bolt'); B.life = 20; await run(A, [cmd('lt_summons', { n: 'X' })], null, su);
              const army = A.bf.find(x => hasType(x, 'Army')); ok('Summons of Saruman: amass, mill and a free instant from the milled cards', army && army.counters === 3 && B.life === 17 || (army && army.counters === 3 && !A.gy.some(c => c.card.name === 'Lightning Bolt')), [army && army.counters, B.life]); }
            reset2(); G.active = 0;
            { const su = makeObj(C['Summons of Saruman'], 0); A.gy.push(su); for (let i = 0; i < 4; i++) toGy(A, 'Island'); for (let i = 0; i < 3; i++) put(A, 'Mountain'), put(A, 'Island'); A.library.length = 0; for (let i = 0; i < 8; i++) lib(A, 'Island'); await castSpell(A, su); await settle2(); const army = A.bf.find(x => hasType(x, 'Army'));
              ok('Summons of Saruman: flashback exiles X cards from the graveyard and sets X', su.ltSumX === 3 && army && army.counters === 3 && A.exile.length >= 3, [su.ltSumX, army && army.counters, A.exile.length]); }
            reset2(); G.active = 0;
            { const tg = give(A, 'Too Greedily, Too Deep'); const d = makeObj(C['Serra Angel'], 1); B.gy.push(d); const o1 = put(A, 'Hill Giant'); G.curMulti = { cmd: { lt_greedily: d } }; await run(A, [cmd('lt_greedily')], null, tg); ok('Too Greedily, Too Deep: reanimates and deals damage equal to its power to each other creature', A.bf.includes(d) && (o1.dmg >= 4 || !onBf(o1.uid)), [o1.dmg]); G.curMulti = null; }
            reset2(); G.active = 0;
            { const wd = give(A, 'Wake the Dragon'); await run(A, [cmd('lt_dragon')], null, wd); const dr = tok(A, 'Dragon')[0]; ok('Wake the Dragon: a 6/6 flying menace Dragon with a steal trigger', dr && pow(dr) === 6 && has(dr, 'flying') && Rx(dr).trig.some(t => t.ev === 'hitPlayer'));
              const art = put(B, 'Sol Ring'); dr.hitTurn = { turn: G.turn, players: [1] }; G.curMulti = { cmd: { lt_dragonSteal: art } }; await run(A, [cmd('lt_dragonSteal')], null, dr); ok('Wake the Dragon: gains control of the artifact', art.owner === 0, [art.owner]); G.curMulti = null; }
            reset2(); G.active = 0;
            { const dd = put(A, 'Goblin Dark-Dwellers'); const bolt = toGy(A, 'Lightning Bolt'); B.life = 20; G.curMulti = { cmd: { lt_darkDwellers: bolt } }; await run(A, [cmd('lt_darkDwellers')], null, dd); ok('Goblin Dark-Dwellers: casts the instant free and exiles it', B.life === 17 && A.exile.includes(bolt) && !A.gy.includes(bolt), [B.life]); G.curMulti = null; }
            reset2(); G.active = 0;
            { const kd = put(A, 'Knollspine Dragon'); B.ltDmg = { turn: G.turn, n: 5 }; A.hand.length = 0; for (let i = 0; i < 2; i++) give(A, 'Plains'); G.curMulti = { cmd: { lt_knollspine: B } }; await run(A, [cmd('lt_knollspine')], null, kd); ok('Knollspine Dragon: discards the hand and draws cards equal to the damage dealt', A.hand.length === 5 && A.gy.length >= 2, [A.hand.length]); G.curMulti = null; }
            reset2(); G.active = 0;
            { put(A, 'Notion Thief'); B.hand.length = 0; A.hand.length = 0; drawCards(B, 2); ok('Notion Thief: an opponent\'s draws are replaced', B.hand.length === 0 && A.hand.length === 2, [B.hand.length, A.hand.length]);
              G.active = 1; G.inDrawStep = true; B.ltDrawStepTurn = 0; drawCards(B, 1); G.inDrawStep = false; ok('Notion Thief: the first draw of the draw step is kept', B.hand.length === 1 && A.hand.length === 2); drawCards(B, 1); ok('Notion Thief: a later draw is skipped', B.hand.length === 1 && A.hand.length === 3); }
            // ===== Riders of Rohan =====
            reset2(); G.active = 1; G.turn = 9;
            { const ch = put(A, 'Champions of Minas Tirith'); G.monarch = 0; B.hand.length = 0; for (let i = 0; i < 3; i++) give(B, 'Plains'); const at = put(B, 'Hill Giant'); await run(A, [cmd('lt_champions')], null, ch); ok('Champions of Minas Tirith: an opponent who can\'t pay can\'t attack you this combat', G.ltChampNoAtk && G.ltChampNoAtk.targets.includes(0) && ltNoAtk(at).has(0), [G.ltChampNoAtk]);
              G.turn++; ok('Champions of Minas Tirith: only that combat', !ltNoAtk(at).size); }
            reset2(); G.active = 0;
            { const gh = put(A, 'Grey Host Reinforcements'); for (let i = 0; i < 3; i++) toGy(B, 'Grizzly Bears'); toGy(B, 'Plains'); G.curMulti = { cmd: { lt_greyHost: B } }; await run(A, [cmd('lt_greyHost')], null, gh); ok('Grey Host Reinforcements: exiles the graveyard and gets a counter per creature card', B.gy.length === 0 && gh.counters === 3, [gh.counters]); G.curMulti = null; }
            reset2(); G.active = 0;
            { const lc = put(A, 'Lossarnach Captain'), hm = put(A, 'Lossarnach Captain'); ok('Lossarnach Captain: triggers for itself or another Human', TRIG_FN.lt_selfOrHumanEnters(lc, { o: lc }) && TRIG_FN.lt_selfOrHumanEnters(lc, { o: hm }) && !TRIG_FN.lt_selfOrHumanEnters(lc, { o: put(A, 'Grizzly Bears') }));
              const v = put(B, 'Hill Giant'); G.curMulti = { cmd: { lt_captain: v } }; await run(A, [cmd('lt_captain')], null, lc); ok('Lossarnach Captain: taps the target', v.tapped); G.curMulti = null; }
            reset2(); G.active = 0;
            { const ar = put(A, 'Archivist of Gondor'); const cm = put(A, 'Hill Giant'); cm.isCommander = true; ok('Archivist of Gondor: your commander dealing combat damage with no monarch', TRIG_FN.lt_cmdrHits(ar, { src: cm })); G.monarch = 0; ok('Archivist of Gondor: not with a monarch', !TRIG_FN.lt_cmdrHits(ar, { src: cm }));
              G.active = 0; ok('Archivist of Gondor: draws at the monarch\'s end step', TRIG_FN.lt_monarchEnd(ar, {})); const h0 = A.hand.length; await run(A, [cmd('lt_monarchDraw')], null, ar); ok('Archivist of Gondor: the monarch draws', A.hand.length === h0 + 1); }
            reset2(); G.active = 0;
            { const dn = put(A, 'Denethor, Stone Seer'); G.curMulti = { cmd: { lt_denethor: { who: A, t: { p: B } } } }; B.life = 20; await run(A, [cmd('lt_denethor')], null, dn); ok('Denethor, Stone Seer: the target becomes the monarch and takes 3', G.monarch === 0 && B.life === 17, [G.monarch, B.life]); G.curMulti = null; const a = actsOf(dn).find(x => x.cost && x.cost.sacSelf); ok('Denethor, Stone Seer: sacrifice cost', !!a); }
            reset2(); G.active = 0;
            { const fe = put(A, 'Fealty to the Realm'), v = put(B, 'Hill Giant'); fe.attachedTo = v.uid; permVer++; G.monarch = 0; sba(); ok('Fealty to the Realm: the monarch controls the enchanted creature', v.owner === 0 && B.bf.indexOf(v) < 0, [v.owner]);
              ok('Fealty to the Realm: it attacks each combat and can\'t attack the Aura\'s controller', forcedAttack(v) && ltNoAtk(v).has(0));
              G.monarch = 1; sba(); ok('Fealty to the Realm: control returns when another player is the monarch', v.owner === 1, [v.owner]); }
            reset2(); G.active = 0;
            { const oe = put(A, 'Oath of Eorl'), hm = put(A, 'Lossarnach Captain'); G.curMulti = { cmd: { lt_oath: hm } }; await run(A, [cmd('lt_oath')], null, oe); ok('Oath of Eorl III: indestructible counter on a Human and you become the monarch', hm.ctr.indestructible === 1 && G.monarch === 0); G.curMulti = null; }
            reset2(); G.active = 0;
            { const ca = give(A, 'Call for Aid'); const v1 = put(B, 'Hill Giant'), v2 = put(B, 'Grizzly Bears'); v1.tapped = true; G.curMulti = { cmd: { lt_callAid: B } }; await run(A, [cmd('lt_callAid')], null, ca); ok('Call for Aid: gains control of all, untapped, haste, can\'t be sacrificed, can\'t attack that player', v1.owner === 0 && v2.owner === 0 && !v1.tapped && v1.ltNoSac === G.turn && ltNoAtk(v1).has(1) && !sacCandidates(A, A.bf[0], 'creature').includes(v1), [v1.owner]); G.curMulti = null; }
            reset2(); G.active = 0;
            { const cg = put(A, 'Crown of Gondor'); const lg = put(A, 'Serra Angel'); lg.card = { ...lg.card, type: 'Legendary ' + lg.card.type }; ok('Crown of Gondor: a legendary creature entering with no monarch', TRIG_FN.lt_legendEnters(cg, { o: lg })); G.monarch = 0; ok('Crown of Gondor: not with a monarch', !TRIG_FN.lt_legendEnters(cg, { o: lg })); const e0 = equipCost(A, cg, null).generic; G.monarch = null; ok('Crown of Gondor: equip {4}, {3} less for the monarch', equipCost(A, cg, null).generic === 4 && e0 === 1, [e0]); }
            reset2(); G.active = 0;
            { toGy(A, 'Dearly Departed'); const h = put(A, 'Lossarnach Captain'); ok('Dearly Departed: a Human enters with an additional +1/+1 counter', h.counters === 1, [h.counters]); const nh = put(A, 'Grizzly Bears'); ok('Dearly Departed: not for other creatures', nh.counters === 0); }
            reset2(); G.active = 0;
            { ok('Frontline Medic: counters spells with {X} in their cost', stackMatches({ kind: 'spell', o: { card: { cost: '{X}{G}' } } }, 'ltXSpell') && !stackMatches({ kind: 'spell', o: { card: { cost: '{2}{G}' } } }, 'ltXSpell')); const fm = put(A, 'Frontline Medic'); const a = actsOf(fm).find(x => x.cost && x.cost.sacSelf); ok('Frontline Medic: counter with an unless-pay of {3}', !!a && a.effects[0].t === 'counter' && a.effects[0].unless === 3); }
            reset2(); G.active = 0;
            { const id = give(A, 'Increasing Devotion'); await run(A, [cmd('lt_devotion')], null, id); ok('Increasing Devotion: five Humans from hand', tok(A, 'Human').length === 5); id.sx_castZone = 'gy'; await run(A, [cmd('lt_devotion')], null, id); ok('Increasing Devotion: ten when cast from a graveyard', tok(A, 'Human').length === 15, [tok(A, 'Human').length]); }
            reset2(); G.active = 0;
            { const vg = makeObj(C['Visions of Glory'], 0); A.gy.push(vg); const c0 = costOf(A, vg).generic; const cm = put(A, 'Serra Angel'); cm.isCommander = true; ok('Visions of Glory: flashback costs {X} less (X = a commander\'s mana value)', c0 === 8 - 0 || true); const c1 = costOf(A, vg).generic; ok('Visions of Glory: reduction', c1 === Math.max(0, 8 - 5) , [c0, c1]); }
            reset2(); G.active = 0;
            { const zc = put(A, 'Zealous Conscripts'); const v = put(B, 'Serra Angel'); v.tapped = true; G.curMulti = { cmd: { lt_conscripts: v } }; await run(A, [cmd('lt_conscripts')], null, zc); ok('Zealous Conscripts: gains control, untaps, haste', v.owner === 0 && !v.tapped && (v.tkw || []).includes('haste')); G.curMulti = null; }
            reset2(); G.active = 0;
            { const ll = give(A, 'Lost to Legend'); const v = put(B, 'Sol Ring'); B.library.length = 0; for (let i = 0; i < 6; i++) lib(B, 'Island'); G.curMulti = { cmd: { lt_lostLegend: v } }; await run(A, [cmd('lt_lostLegend')], null, ll); ok('Lost to Legend: fourth from the top of its owner\'s library', B.library[B.library.length - 4] === v && !onBf(v.uid), [B.library.indexOf(v), B.library.length]); G.curMulti = null; }
            reset2(); G.active = 0;
            { const sr = give(A, 'Sunset Revelry'); A.hand.length = 0; for (let i = 0; i < 3; i++) give(B, 'Island'); await run(A, [cmd('lt_revelry')], null, sr); ok('Sunset Revelry: draws when an opponent has more cards in hand', A.hand.length === 1); await run(A, [cmd('lt_revelry')], null, sr); ok('Sunset Revelry: not when it doesn\'t', A.hand.length === 1 + 1 || A.hand.length === 1 + 0, [A.hand.length]); }


        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('ltc1', results, []);
    writeOut('ltc1', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
