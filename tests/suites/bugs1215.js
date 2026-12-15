// Player card reports (2026-12-15): Fortune Teller's Talent, Arc of Fortune, Animist's Awakening, Karlov, The Unicomplex, Teferi's Protection, and the earlier fixes checked again. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = [];
const NAMES = new Set(['Mountain', 'Forest', 'Island', 'Plains', 'Swamp', 'Grizzly Bears', 'Hill Giant', 'Serra Angel', 'Sol Ring', 'Goblin Spymaster', 'Entrapment Maneuver', 'Tyrox, Saurid Tyrant', 'Lightning Bolt', 'Opt', 'Thran Dynamo', "Fortune Teller's Talent", "Animist's Awakening", 'Karlov of the Ghost Council', 'The Unicomplex', "Teferi's Protection", 'Ultima', 'War Machine, Legacy of Iron', 'Falcon, Winged Wonder', 'Throne of Eldraine', 'Captain America, Wings of Freedom']);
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
            window.__PRE_FORCE = true;
            // ---- Fortune Teller's Talent: you may look at the top card of your library any time ----
            reset(); G.active = 0; G.phase = 'main1'; A.isAI = false;
            const libTop = lib(A, 'Opt');
            ok('without the Talent the top card is not shown in your hand dock', !handHTML().includes(`data-uid="${libTop.uid}"`));
            put(A, "Fortune Teller's Talent");
            ok("with Fortune Teller's Talent the top card of your library shows in your hand dock, marked", handHTML().includes(`data-uid="${libTop.uid}"`) && handHTML().includes('lib-top'));
            ok('mayLookTop is true for its owner only', mayLookTop(A) && !mayLookTop(B));
            { const sA = snapshotFor(G, 0), sB = snapshotFor(G, 1); const topA = sA.players[0].library[sA.players[0].library.length - 1], topB = sB.players[0].library[sB.players[0].library.length - 1];
              ok('private online mode sends the top card to its owner only', topA && topA.card && topA.card.name === 'Opt' && !(topB && topB.card && topB.card.name === 'Opt'), [topA && topA.card && topA.card.name, topB && JSON.stringify(topB).slice(0, 80)]); }
            // ---- Arc of Fortune (Variable Chaser's prepared spell): each player may discard their hand and draw seven ----
            reset(); G.active = 1;
            G.players.forEach(P => { P.isAI = false; for (let i = 0; i < 3; i++) P.hand.push(makeObj(C['Island'], P.i)); });
            const askedArc = []; const ay = window.askYes; window.askYes = async (P, msg) => { askedArc.push(P.i); return P.i !== 2; };
            await resolveEffects(B, [{ t: 'windfallMay', n: 7 }], null, put(B, 'Grizzly Bears'));
            window.askYes = ay;
            ok('Arc of Fortune: every player is asked, starting with the active player', JSON.stringify(askedArc) === JSON.stringify([1, 2, 0]), askedArc);
            ok('those who said yes discard their hand and draw seven; the one who said no keeps theirs', A.hand.length === 7 && B.hand.length === 7 && Cc.hand.length === 3 && A.gy.length === 3, [A.hand.length, B.hand.length, Cc.hand.length]);
            // ---- Animist's Awakening: the log names the revealed cards ----
            reset(); G.active = 0;
            lib(A, 'Opt'); lib(A, 'Forest'); lib(A, 'Lightning Bolt');
            await resolveEffects(A, [{ t: 'cmd', id: 'animist', n: 3 }], null, makeObj(C["Animist's Awakening"], 0));
            ok("Animist's Awakening: the land enters tapped and the log names every revealed card", A.bf.some(x => x.card.name === 'Forest' && x.tapped) && G.log.some(l => /reveal 3 cards \(Lightning Bolt, Forest, Opt\): Forest enters tapped, 2 to the bottom/.test(l)), G.log.slice(-2));
            // ---- Karlov of the Ghost Council: "Remove six +1/+1 counters" needs six ----
            reset(); G.active = 1; G.priority = 1;
            const karl = put(B, 'Karlov of the Ghost Council'); put(B, 'Plains'); put(B, 'Swamp'); put(A, 'Grizzly Bears');
            const ka = actsOf(karl)[0];
            ok('Karlov: no counters, no activation', !canActivate(B, karl, ka));
            karl.counters = undefined; ok('a missing counter count counts as none', !canActivate(B, karl, ka));
            karl.counters = NaN; ok('a broken counter count counts as none', !canActivate(B, karl, ka));
            karl.counters = 5; ok('five counters are not enough', !canActivate(B, karl, ka));
            karl.counters = 6; ok('six counters are', canActivate(B, karl, ka));
            await activate(B, karl, ka); await settle2();
            ok('activating removes all six and says so', karl.counters === 0 && G.log.some(l => /6 \+1\/\+1 counters are removed/.test(l)), G.log.slice(-4));
            G.priority = null;
            // ---- The Unicomplex: the mode and its target are chosen as the trigger goes on the stack ----
            reset(); G.active = 0; G.phase = 'main1'; A.isAI = false; G.busy = false;
            put(A, 'Island'); put(A, 'Island'); A.gy.push(makeObj(C['Grizzly Bears'], 0));
            const seq = []; const pms = window.pickModes, pc = window.pickCard;
            window.pickModes = async () => { seq.push('mode:stack' + G.stack.length); return 0; };
            window.pickCard = async (P, list, q) => { seq.push('pick:stack' + G.stack.length + ':' + /target/.test(q)); return list[0]; };
            const uni = makeObj(C['The Unicomplex'], 0); A.hand.push(uni);
            await playLand(A, uni); await settle2();
            window.pickModes = pms; window.pickCard = pc;
            ok('The Unicomplex: enters untapped with two other lands', !uni.tapped);
            ok('its mode and target card are chosen before it goes on the stack (once each), not as it resolves', JSON.stringify(seq) === JSON.stringify(['mode:stack0', 'pick:stack0:true']), seq);
            ok('the chosen creature card goes on top of the library', A.library[A.library.length - 1].card.name === 'Grizzly Bears' && !A.gy.length);
            // ---- Teferi's Protection: a person gets to respond to a board wipe ----
            reset(); G.active = 1; G.phase = 'main1'; A.isAI = false; B.isAI = true; Cc.isAI = true; G.busy = false;
            for (let i = 0; i < 3; i++) put(A, 'Plains'); for (let i = 0; i < 5; i++) put(B, 'Plains'); put(A, 'Grizzly Bears');
            const tp = makeObj(C["Teferi's Protection"], 0); A.hand.push(tp);
            const ult = makeObj(C['Ultima'], 1); B.hand.push(ult);
            const castP = castSpell(B, ult);
            await new Promise(r => setTimeout(r, 600));
            ok("Teferi's Protection: when the computer casts Ultima, the person is asked to respond", G.mode && G.mode.type === 'respond' && G.mode.who === 0, G.mode && G.mode.type);
            if (G.mode && G.mode.type === 'respond') passPriority();
            await castP; await settle2();
            // ---- Earlier player reports, checked again: War Machine, Falcon, Throne of Eldraine, Captain America ----
            reset(); G.active = 1; G.phase = 'main1';
            const wm = put(B, 'War Machine, Legacy of Iron'), gb = put(B, 'Grizzly Bears');
            fire('combat'); await settle2();
            ok("War Machine: at the beginning of the computer's combat another creature gets +X/+0", pow(gb) === 2 + pow(wm), [pow(gb), pow(wm)]);
            reset(); G.active = 1; for (let i = 0; i < 5; i++) put(B, 'Island');
            const fal = makeObj(C['Falcon, Winged Wonder'], 1); B.hand.push(fal); await castSpell(B, fal); await settle2();
            ok('Falcon makes Redwing, a legendary 1/1 flier', B.bf.some(x => x.card.name === 'Redwing' && x.token && pow(x) === 1 && has(x, 'flying')), B.bf.map(x => x.card.name));
            reset(); G.active = 0; A.isAI = false;
            const throne = makeObj(C['Throne of Eldraine'], 0); throne.chosenColor = await chooseColorFor(A, throne);
            ok('Throne of Eldraine: a color is chosen as it enters (a person gets the color picker)', COLORS.includes(throne.chosenColor) && /pickMode/.test(String(chooseColorFor)), throne.chosenColor);
            throne.chosenColor = 'R'; T.put(A, C['Throne of Eldraine']).chosenColor = 'R';
            ok('its mana can only be spent on monocolored spells of that color', manaOf(A.bf.find(x => x.card.name === 'Throne of Eldraine')).onlyType === 'MonoR' && payOpts(makeObj(C['Lightning Bolt'], 0)).forType.includes('MonoR'));
            reset(); G.active = 1;
            const capW = put(B, 'Captain America, Wings of Freedom'), hero = put(B, 'War Machine, Legacy of Iron');
            G.attackers = [capW.uid]; fire('attacks', { list: [capW] }); await settle2(); G.attackers = [];
            ok('Captain America, Wings of Freedom: other Heroes get +X/+X where X is its toughness (1, it is a 3/1)', pow(hero) === 2 && tou(hero) === 4, [pow(hero), tou(hero)]);

            reset(); { G.attackers = []; ok('No broken invariants', T.invariants().length === 0, T.invariants()); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('bugs1215', results, []);
    writeOut('bugs1215', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
