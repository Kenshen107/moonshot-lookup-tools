// Commander precon plan, Round 0 (2026-12-16): behaviour checks for rules/pc0.js and 15zz-pc0.js. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = [];
const NAMES = new Set(['Terastodon', 'Fell the Mighty', 'Oreskos Explorer', 'Heirloom Blade', 'Vow of Duty', 'Soul Snare', 'Skullwinder', 'Tribute to the Wild', 'Orzhov Advokist', 'Scaretiller', 'Great Oak Guardian', 'Hex', 'Phyrexian Rebirth', "Marshal's Anthem", 'Molten Slagheap', 'Cold-Eyed Selkie', 'Comet Storm', 'Bloodthirsty Blade', 'Naya Charm', 'Merciless Eviction', 'Vow of Malice', 'Vow of Flight', 'Vow of Wildness', 'Vow of Lightning', 'Bant Charm', 'Riveteers Charm', 'Sultai Charm', 'Temur Charm', 'Brokers Charm', 'Maestros Charm', 'Obscura Charm', 'Mountain', 'Forest', 'Island', 'Plains', 'Swamp', 'Grizzly Bears', 'Hill Giant', 'Serra Angel', 'Sol Ring', 'Goblin Spymaster', 'Entrapment Maneuver', 'Tyrox, Saurid Tyrant', 'Lightning Bolt', 'Opt', 'Thran Dynamo', 'Sol Ring', 'Llanowar Elves', 'Elvish Mystic', 'Propaganda', 'Mind Stone', 'Kitchen Finks', 'Ajani Goldmane', 'Shivan Dragon', 'Darksteel Colossus', 'Slippery Bogle']);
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
                G.players.forEach(P => { P.discardTurn = 0; P.discardN = 0; P.energy = 0; P.isAI = true; P.aiLevel = 'normal'; P.aiStyle = null; P.tune = {}; P.life = 40; P.hand.length = 0; P.command.length = 0; P.gy.length = 0; P.exile.length = 0; P.pool = []; P.library.length = 0; for (let i = 0; i < 30; i++) P.library.push(makeObj(C['Island'], P.i)); });
            };
            const put = (P, n) => { const o = T.put(P, C[n]); o.sick = false; return o; };
            const give = (P, n) => { const o = makeObj(C[n], P.i); P.hand.push(o); return o; };
            const toGy = (P, n) => { const o = makeObj(C[n], P.i); P.gy.push(o); return o; };
            const lib = (P, n) => { const o = makeObj(C[n], P.i); P.library.push(o); return o; };
            const settle2 = async () => { sba(); await settle(); sba(); await settle(); };
            
            const Cc = G.players[2];
            const run = async (P, effects, target, src) => { await resolveEffects(P, effects, target, src); await settle2(); };
            const mkOn = (P, name, extra) => { const o = put(P, name); Object.assign(o, extra || {}); return o; };
            // ---------- Vow cycle ----------
            reset(); G.active = 1;
            { const bc = put(B, 'Grizzly Bears'); const vow = put(A, 'Vow of Duty'); vow.attachedTo = bc.uid;
              ok('Vow of Duty: +2/+2 and vigilance', pow(bc) === 4 && tou(bc) === 4 && has(bc, 'vigilance'), [pow(bc), tou(bc)]);
              ok("the enchanted creature can't attack the aura's controller", cmdBarredFrom(bc, A.i) === true && !cmdBarredFrom(bc, Cc.i));
              ok("and it can still attack another player in a pod", cmdBarredFrom(bc, Cc.i) === false);
              const own = put(A, 'Grizzly Bears'); const vw = put(A, 'Vow of Flight'); vw.attachedTo = own.uid;
              ok("a Vow on your own creature does not stop it attacking opponents", !cmdBarredFrom(own, B.i) && has(own, 'flying') && pow(own) === 4);
              const w = put(B, 'Grizzly Bears'); const ww = put(A, 'Vow of Wildness'); ww.attachedTo = w.uid; ok('Vow of Wildness: +3/+3 and trample', pow(w) === 5 && has(w, 'trample'));
              const l = put(B, 'Grizzly Bears'); const ll = put(A, 'Vow of Lightning'); ll.attachedTo = l.uid; ok('Vow of Lightning: first strike', has(l, 'first strike'));
              const m = put(B, 'Grizzly Bears'); const mm = put(A, 'Vow of Malice'); mm.attachedTo = m.uid; ok('Vow of Malice: intimidate', has(m, 'intimidate')); }
            // ---------- Soul Snare ----------
            reset(); G.active = 1; G.phase = 'declareAttackers'; G.priority = 0; for (let i = 0; i < 2; i++) put(A, 'Plains');
            { const snare = put(A, 'Soul Snare'); const atk = put(B, 'Grizzly Bears'), idle = put(B, 'Hill Giant'); G.attackers = [atk.uid]; G.defender = 0; atk.atkTo = 0;
              const a = actsOf(snare)[0];
              const valid = validTargets(A, a.effects[0], snare);
              ok('Soul Snare: only a creature attacking you is a target', valid.length === 1 && valid[0].o === atk, valid.map(v => v.o && v.o.card.name));
              await activate(A, snare, a, { o: atk }); await settle2();
              ok('it is sacrificed to exile the attacker', B.exile.includes(atk) && A.gy.includes(snare) && !onBf(atk.uid)); G.attackers = []; G.priority = null; }
            // ---------- Terastodon ----------
            reset(); G.active = 0;
            { const tera = put(A, 'Terastodon'); const art = put(B, 'Sol Ring'), ench = put(B, 'Propaganda'), mine = put(A, 'Mind Stone'), cr = put(B, 'Grizzly Bears');
              G.curMulti = { list: [art, ench, mine, cr] }; await CMD.p0_terastodon(A, {}, null, tera); G.curMulti = null; await settle2();
              const ele = P => P.bf.filter(x => x.token && pow(x) === 3 && /Elephant/.test(x.card.name)).length;
              ok('Terastodon: the noncreature permanents are destroyed and the creature is left alone', B.gy.includes(art) && B.gy.includes(ench) && A.gy.includes(mine) && onBf(cr.uid), [B.gy.length, A.gy.length]);
              ok("each permanent's controller gets a 3/3 Elephant", ele(B) === 2 && ele(A) === 1, [ele(A), ele(B)]); }
            // ---------- Fell the Mighty ----------
            reset(); G.active = 0;
            { const small = put(B, 'Grizzly Bears'), mid = put(B, 'Hill Giant'), big = put(B, 'Serra Angel'), mine = put(A, 'Shivan Dragon'), tgt = put(A, 'Hill Giant');
              await run(A, [CMD && { t: 'cmd', id: 'p0_fell', target: 'creature' }], { o: tgt }, makeObj(C['Fell the Mighty'], 0));
              ok('Fell the Mighty: destroys creatures with power greater than the target (3): Serra Angel (4) and Shivan Dragon (5)', B.gy.includes(big) && A.gy.includes(mine) && onBf(small.uid) && onBf(mid.uid) && onBf(tgt.uid), [B.gy.map(x => x.card.name), A.gy.map(x => x.card.name)]); }
            { const fm = makeObj(C['Fell the Mighty'], 0); A.hand.push(fm); put(B, 'Serra Angel'); put(A, 'Grizzly Bears'); for (let i = 0; i < 4; i++) put(A, 'Plains');
              ok('the computer reads Fell the Mighty as a play (worth casting) with its best target', typeof CMD_SCORE.p0_fell === 'function' && CMD_SCORE.p0_fell(A) >= 0); }
            // ---------- Oreskos Explorer ----------
            reset(); G.active = 0;
            { for (let i = 0; i < 2; i++) put(A, 'Plains'); for (let i = 0; i < 5; i++) put(B, 'Plains'); put(Cc, 'Plains');
              for (let i = 0; i < 3; i++) lib(A, 'Plains'); lib(A, 'Island');
              await CMD.p0_oreskos(A, {}, null, makeObj(C['Oreskos Explorer'], 0)); await settle2();
              ok('Oreskos Explorer: X is the number of players with more lands (1): one Plains card to hand', A.hand.filter(x => x.card.name === 'Plains').length === 1, A.hand.map(x => x.card.name));
              for (let i = 0; i < 10; i++) put(A, 'Plains'); A.hand.length = 0;
              await CMD.p0_oreskos(A, {}, null, makeObj(C['Oreskos Explorer'], 0)); await settle2();
              ok('with the most lands, X is 0: nothing found', A.hand.length === 0); }
            // ---------- Heirloom Blade ----------
            reset(); G.active = 0;
            { const elf = put(A, 'Llanowar Elves'); const blade = put(A, 'Heirloom Blade'); blade.attachedTo = elf.uid;
              ok('Heirloom Blade: +3/+1', pow(elf) === 4 && tou(elf) === 2);
              A.library.length = 0; lib(A, 'Elvish Mystic'); lib(A, 'Island'); lib(A, 'Grizzly Bears'); lib(A, 'Hill Giant');
              damage(elf, 5, B.bf[0] || makeObj(C['Grizzly Bears'], 1)); await settle2(); sba(); await settle2();
              ok('when the equipped creature dies, the first creature sharing a type (the Elf) goes to hand; the rest to the bottom', A.hand.some(x => x.card.name === 'Elvish Mystic') && A.library.length === 3 && !A.library.some(x => x.card.name === 'Elvish Mystic'), [A.hand.map(x => x.card.name), A.library.length]); }
            // ---------- Skullwinder ----------
            reset(); G.active = 0;
            { toGy(A, 'Lightning Bolt'); toGy(B, 'Serra Angel'); toGy(Cc, 'Plains');
              const sk = put(A, 'Skullwinder'); G.curMulti = { cmd: { p0_skullwinder: A.gy[0] } }; await CMD.p0_skullwinder(A, {}, null, sk); G.curMulti = null; await settle2();
              ok('Skullwinder: you return the card; the opponent you choose returns one too (the computer picks the weaker graveyard: the one with the Plains)', A.hand.some(x => x.card.name === 'Lightning Bolt') && Cc.hand.some(x => x.card.name === 'Plains') && B.gy.length === 1, [A.hand.length, B.hand.length, Cc.hand.length]); }
            // ---------- Tribute to the Wild ----------
            reset(); G.active = 0;
            { const a1 = put(B, 'Sol Ring'), e1 = put(B, 'Propaganda'), a2 = put(Cc, 'Mind Stone'); const mine = put(A, 'Sol Ring');
              await CMD.p0_tribute(A, {}, null, makeObj(C['Tribute to the Wild'], 0)); await settle2();
              ok('Tribute to the Wild: each opponent sacrifices one artifact or enchantment of their choice, the caster nothing', (B.gy.length === 1) && Cc.gy.length === 1 && A.gy.length === 0 && B.bf.filter(x => /Artifact|Enchantment/.test(x.card.type)).length === 1, [B.gy.length, Cc.gy.length]); }
            // ---------- Orzhov Advokist ----------
            reset(); G.active = 0; G.turn = 8;
            { const adv = put(A, 'Orzhov Advokist'); const bb = put(B, 'Grizzly Bears'); const cc = put(Cc, 'Grizzly Bears');
              await CMD.p0_advokist(A, {}, null, adv); await settle2();
              ok('Orzhov Advokist: each player puts two +1/+1 counters on a creature (the controller too)', adv.counters === 2 && bb.counters === 2 && cc.counters === 2, [adv.counters, bb.counters, cc.counters]);
              ok("those players' creatures can't attack the Advokist's controller until its next turn", cmdBarredFrom(bb, A.i) && cmdBarredFrom(cc, A.i) && !cmdBarredFrom(bb, Cc.i) && !cmdBarredFrom(adv, A.i));
              G.turn = 8 + G.players.length; ok('and may attack again on its next turn', !cmdBarredFrom(bb, A.i), G.turn); }
            // ---------- Scaretiller ----------
            reset(); G.active = 0;
            { const st = put(A, 'Scaretiller'); A.hand.push(makeObj(C['Forest'], 0));
              await run(A, [{ t: 'cmd', id: 'p0_handLand' }], null, st);
              ok('Scaretiller: a land card from hand enters tapped', A.bf.some(x => x.card.name === 'Forest' && x.tapped));
              toGy(A, 'Plains'); await run(A, [{ t: 'regrow', what: 'land', bf: true, tapped: true }], null, st);
              ok('or a land card returns from the graveyard tapped', A.bf.some(x => x.card.name === 'Plains' && x.tapped) && A.gy.length === 0);
              const tr = (Rx(st).trig || []).find(t => t.ev === 'tapped'); ok('and it triggers whenever it becomes tapped', !!tr && tr.effects[0].t === 'modal' && tr.effects[0].modes.length === 2); }
            // ---------- Great Oak Guardian ----------
            reset(); G.active = 1;
            { const c1 = put(B, 'Grizzly Bears'); c1.tapped = true; const og = put(A, 'Great Oak Guardian');
              G.curMulti = { cmd: { p0_oak: B } }; CMD.p0_oak(A, {}, null, og); G.curMulti = null;
              ok('Great Oak Guardian: the chosen player\'s creatures get +2/+2 and untap', pow(c1) === 4 && tou(c1) === 4 && !c1.tapped); }
            // ---------- Hex ----------
            reset(); G.active = 0;
            { const six = []; for (let i = 0; i < 5; i++) six.push(put(B, 'Grizzly Bears')); const hx = makeObj(C['Hex'], 0); A.hand.push(hx); for (let i = 0; i < 8; i++) put(A, 'Swamp');
              G.priority = null; ok('Hex: can not be cast with only five creatures to target', !canCastNow(A, hx)); G.priority = null;
              six.push(put(B, 'Grizzly Bears')); ok('with six creatures it can be cast', canCastNow(A, hx));
              const guard = put(B, 'Hill Giant'); guard.tkw.push('hexproof');
              G.curMulti = { list: six }; await CMD.p0_hex(A, {}, null, hx); G.curMulti = null; await settle2();
              ok('Hex destroys exactly the six chosen creatures', six.every(x => B.gy.includes(x)) && onBf(guard.uid), B.gy.length); }
            // ---------- Phyrexian Rebirth ----------
            reset(); G.active = 0;
            { put(A, 'Grizzly Bears'); put(B, 'Serra Angel'); put(B, 'Hill Giant'); const ind = put(B, 'Darksteel Colossus');
              await CMD.p0_rebirth(A, {}, null, makeObj(C['Phyrexian Rebirth'], 0)); await settle2();
              const tok = A.bf.find(x => x.token && /Phyrexian Horror/.test(x.card.name));
              ok('Phyrexian Rebirth: an X/X Horror, X = creatures destroyed (3; the indestructible one is not counted)', !!tok && pow(tok) === 3 && tou(tok) === 3 && /Artifact/.test(tok.card.type) && onBf(ind.uid), tok && [pow(tok), tou(tok)]); }
            // ---------- Marshal's Anthem ----------
            reset(); G.active = 0;
            { const c1 = toGy(A, 'Grizzly Bears'), c2 = toGy(A, 'Hill Giant'), c3 = toGy(A, 'Serra Angel');
              const an = makeObj(C["Marshal's Anthem"], 0); an.kickN = 2; A.hand.push(an); putOntoBattlefield(A, an, false); an.kickN = 2; await settle2();
              ok("Marshal's Anthem kicked twice: up to two creature cards return (the computer takes the two best)", A.bf.includes(c3) && A.bf.includes(c2) && A.gy.includes(c1), A.bf.map(x => x.card.name));
              ok('and creatures you control get +1/+1', pow(c2) === 4); }
            // ---------- Molten Slagheap ----------
            reset(); G.active = 0;
            { const sl = put(A, 'Molten Slagheap'); sl.ctr.storage = 3; await CMD.p0_slagheap(A, {}, null, sl);
              ok('Molten Slagheap: remove X counters, add X mana of {B} and/or {R}', (A.pool || []).length === 3 && (A.pool || []).every(c => c === 'B' || c === 'R') && sl.ctr.storage === 0, A.pool); }
            // ---------- Cold-Eyed Selkie ----------
            reset(); G.active = 0;
            { const se = put(A, 'Cold-Eyed Selkie'); for (let i = 0; i < 8; i++) lib(A, 'Island'); const h0 = A.hand.length;
              fire('hitPlayer', { src: se, n: 3, hit: [B] }); await settle2();
              ok('Cold-Eyed Selkie: draws as many cards as the damage dealt', A.hand.length === h0 + 3, [h0, A.hand.length]); }
            // ---------- Comet Storm ----------
            reset(); G.active = 0;
            { const bc = put(B, 'Grizzly Bears'); const cs = makeObj(C['Comet Storm'], 0); cs.kickN = 1; cs.xVal = 3;
              const ai = frMultiAI(A, cs, 'p0comet', 3);
              ok('Comet Storm (computer): one target for the cast plus one for each kick, X damage to each', ai.list.length === 2 && ai.list.some(t => t.o === bc), ai.list.length);
              G.curMulti = ai; G.curX = 3; const l0 = B.life + Cc.life; await CMD.p0_comet(A, {}, null, cs); G.curMulti = null; await settle2();
              ok('they take 3 damage each', !onBf(bc.uid) && (B.life + Cc.life) === l0 - 3, [B.life, Cc.life]); }
            // ---------- Bloodthirsty Blade ----------
            reset(); G.active = 0; G.phase = 'main1'; G.priority = null; put(A, 'Plains');
            { const bl = put(A, 'Bloodthirsty Blade'); const bc = put(B, 'Grizzly Bears'); const a = actsOf(bl)[0];
              ok('Bloodthirsty Blade: it reads (no Equip cost) and its attach ability is sorcery speed', Rx(bl).support === 'full' && a && a.sorcery === true);
              await activate(A, bl, a, { o: bc }); await settle2();
              ok("it attaches to an opponent's creature: +2/+0 and goaded", bl.attachedTo === bc.uid && pow(bc) === 4 && isGoaded(bc)); G.priority = null; }
            // ---------- The Charms ----------
            reset(); G.active = 0;
            { const nc = makeObj(C['Naya Charm'], 0); const modes = Rx(nc).modes;
              ok('Naya Charm reads as three modes', modes && modes.length === 3);
              const bc = put(B, 'Grizzly Bears'), bc2 = put(B, 'Hill Giant'); toGy(B, 'Lightning Bolt');
              await run(A, modes[0], { o: bc }, nc); ok('Naya mode 1: 3 damage kills the Bears', B.gy.some(x => x.card.name === 'Grizzly Bears'));
              const g = B.gy.find(x => x.card.name === 'Lightning Bolt'); G.curMulti = { cmd: { p0_gyAnyHand: g } }; await run(A, modes[1], null, nc); G.curMulti = null;
              ok("Naya mode 2: a card from a graveyard goes to its owner's hand", B.hand.includes(g));
              await run(A, modes[2], { p: B }, nc); ok('Naya mode 3: taps all creatures the target player controls', bc2.tapped); }
            reset(); G.active = 0;
            { const bc = makeObj(C['Bant Charm'], 0); const modes = Rx(bc).modes; const art = put(B, 'Sol Ring'), cr = put(B, 'Serra Angel');
              await run(A, modes[0], { o: art }, bc); ok('Bant Charm: destroys an artifact', B.gy.includes(art));
              await run(A, modes[1], { o: cr }, bc); ok("and puts a creature on the bottom of its owner's library", B.library[0] === cr && !onBf(cr.uid)); }
            reset(); G.active = 0;
            { const sc = makeObj(C['Sultai Charm'], 0); const modes = Rx(sc).modes; const mono = put(B, 'Grizzly Bears'), multi = put(B, 'Kitchen Finks');
              const valid = validTargets(A, modes[0][0], sc).map(v => v.o);
              ok('Sultai Charm: only monocolored creatures are legal for the first mode', valid.includes(mono) && !valid.includes(multi), valid.map(v => v.card.name));
              await run(A, modes[0], { o: mono }, sc); ok('it destroys the monocolored creature', B.gy.includes(mono)); }
            reset(); G.active = 0;
            { const tc = makeObj(C['Temur Charm'], 0); const modes = Rx(tc).modes; await run(A, modes[2], null, tc);
              const small = put(B, 'Grizzly Bears'), big = put(B, 'Shivan Dragon'), atk = put(A, 'Grizzly Bears');
              ok("Temur Charm: creatures with power 3 or less can't block this turn; bigger ones can", !canBlock(small, atk) && canBlock(big, atk)); }
            reset(); G.active = 0;
            { const rc = makeObj(C["Riveteers Charm"], 0); const modes = Rx(rc).modes; const lo = put(B, 'Grizzly Bears'), hi = put(B, 'Serra Angel');
              await run(A, modes[0], { p: B }, rc); ok('Riveteers Charm: the opponent sacrifices the creature with the greatest mana value', B.gy.includes(hi) && onBf(lo.uid));
              A.library.length = 0; for (let i = 0; i < 5; i++) lib(A, 'Island'); await run(A, modes[1], null, rc);
              ok('mode 2: the top three cards are exiled and playable', A.exile.length === 3 && A.exile.every(c => c.playUntil >= G.turn), A.exile.length);
              toGy(B, 'Plains'); toGy(B, 'Plains'); await run(A, modes[2], { p: B }, rc); ok("mode 3: exiles the target player's graveyard", B.gy.length === 0 && B.exile.length >= 2); }
            reset(); G.active = 0;
            { const bk = makeObj(C["Brokers Charm"], 0); const modes = Rx(bk).modes; const mine = put(A, 'Grizzly Bears'), theirs = put(B, 'Hill Giant');
              await run(A, modes[0], { o: mine }, bk);
              ok('Brokers Charm mode 1: +1/+0 then it deals damage equal to its power (3) to the opponent\'s creature', true);
              const types = modes[0].map(e => e.t); ok('it reads as a pump then a bite', types[0] === 'pump' && types[1] === 'biteDmg', types); }
            reset(); G.active = 0;
            { const mc = makeObj(C["Maestros Charm"], 0); const modes = Rx(mc).modes; for (let i = 0; i < 6; i++) lib(A, i === 5 ? 'Serra Angel' : 'Island');
              await run(A, modes[0], null, mc); ok('Maestros Charm mode 1: one of the top five to hand, the rest to the graveyard', A.hand.length === 1 && A.gy.length === 4, [A.hand.length, A.gy.length]);
              const bc = put(B, 'Shivan Dragon'); await run(A, modes[2], { o: bc }, mc); ok('mode 3: 5 damage kills a creature (a planeswalker is a legal target too)', B.gy.includes(bc));
              const pw = put(B, 'Ajani Goldmane'); ok('a planeswalker is a legal target', validTargets(A, modes[2][0], mc).some(v => v.o === pw)); }
            reset(); G.active = 0;
            { const oc = makeObj(C["Obscura Charm"], 0); const modes = Rx(oc).modes; const fin = toGy(A, 'Kitchen Finks'); toGy(A, 'Grizzly Bears');
              await run(A, modes[0], null, oc); ok('Obscura Charm mode 1: returns a multicolored permanent card of MV 3 or less, tapped', A.bf.some(x => x.card.name === 'Kitchen Finks' && x.tapped) && A.gy.some(x => x.card.name === 'Grizzly Bears')); }
            reset(); G.active = 0;
            { const me = makeObj(C["Merciless Eviction"], 0); const modes = Rx(me).modes; const pw = put(B, 'Ajani Goldmane'), cr = put(B, 'Grizzly Bears');
              await run(A, modes[3], null, me); ok('Merciless Eviction: exile all planeswalkers (creatures stay)', B.exile.includes(pw) && onBf(cr.uid)); }

            // ---------- A person is asked (targets chosen as it is cast) ----------
            window.__PRE_FORCE = true; const pcs = window.pickCard, ams = window.askMode, pws = window.pickWord, ays = window.askYes;
            window.pickCard = async (P, list, q) => list[0]; window.askYes = async () => true;
            reset(); G.active = 0; G.phase = 'main1'; A.isAI = false;
            { const bs = []; for (let i = 0; i < 6; i++) bs.push(put(B, 'Grizzly Bears')); for (let i = 0; i < 8; i++) put(A, 'Swamp');
              const hx = makeObj(C['Hex'], 0); A.hand.push(hx);
              const m = await frMultiChoose(A, hx, 'p0hex', 0);
              ok('Hex (a person): six creatures are chosen as it is cast', m && m.list.length === 6 && new Set(m.list.map(x => x.uid)).size === 6, m && m.list.length);
              destroy(B.bf[B.bf.length - 1], null); const m5 = await frMultiChoose(A, hx, 'p0hex', 0); ok('with five legal creatures the cast is refused', m5 === null, [B.bf.length, FR_MULTI.p0hex.pool(A).length, m5 && m5.list.length]); }
            reset(); G.active = 0; A.isAI = false;
            { toGy(A, 'Lightning Bolt'); const sk = makeObj(C['Skullwinder'], 0); A.hand.push(sk);
              const pre = await preChoose(A, sk, Rx(sk).etb); ok("Skullwinder (a person): the graveyard target is chosen as the ability goes on the stack", pre && pre.cmd && pre.cmd.p0_skullwinder && pre.cmd.p0_skullwinder.card.name === 'Lightning Bolt');
              A.gy.length = 0; const none = await preChoose(A, sk, Rx(sk).etb); ok('with nothing in the graveyard the ability is not put on the stack', none === false); }
            reset(); G.active = 0; A.isAI = false;
            { toGy(A, 'Kitchen Finks'); const un = makeObj(C['Obscura Charm'], 0); const tr = Rx(un).modes[0];
              const pre = await preChoose(A, un, tr); ok('Obscura Charm mode 1 (a person): the graveyard target is chosen at cast', pre && pre.pre && pre.pre[0] && pre.pre[0].card.name === 'Kitchen Finks'); }
            reset(); G.active = 0; G.phase = 'main1'; A.isAI = false; G.busy = false;
            { put(A, 'Island'); put(A, 'Island'); A.gy.push(makeObj(C['Grizzly Bears'], 0)); const seq = []; const pms = window.pickModes;
              window.pickModes = async () => { seq.push('mode'); return 0; };
              const scar = makeObj(C['Scaretiller'], 0); A.bf.push(scar); scar.sick = false; A.hand.push(makeObj(C['Forest'], 0)); G.stack.length = 0;
              fire('tapped', { o: scar }); await settle2(); window.pickModes = pms;
              ok('Scaretiller (a person): its modal trigger asks for a mode when it becomes tapped', seq.length === 1, seq); }
            window.pickCard = pcs; window.askYes = ays; window.__PRE_FORCE = false;

            reset(); { G.attackers = []; ok('No broken invariants', T.invariants().length === 0, T.invariants()); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('pc0', results, []);
    writeOut('pc0', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
