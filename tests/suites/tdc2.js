// Bloomburrow Commander tdc2 (2026-12-11): behaviour checks for rules/tdc2.js and 15zp-tdc2.js. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = ['tdc-abzan-armor', 'tdc-jeskai-striker', 'tdc-mardu-surge', 'tdc-sultai-arisen', 'tdc-temur-roar'];
const NAMES = new Set(['Mountain', 'Forest', 'Island', 'Plains', 'Swamp', 'Grizzly Bears', 'Hill Giant', 'Serra Angel', 'Sol Ring', 'Goblin Spymaster', 'Entrapment Maneuver', 'Tyrox, Saurid Tyrant', 'Lightning Bolt', 'Opt', 'Thran Dynamo', 'Sol Ring']);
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
            reset(); { const ah = put(A, 'Aligned Heart'); const c1 = give(A, 'Lightning Bolt'); G.castBy = [0, 0, 0, 0]; G.castBy[A.i] = 2; ok('Aligned Heart: triggers on the second spell', TRIG_FN.td_mySecondSpell(ah, { P: A }), []); await CMD.td_alignedHeart(A, {}, null, ah); ok('Aligned Heart: a rally counter and a Monk', ah.ctr.rally === 1 && A.bf.filter(x => x.token && /Monk/.test(x.card.type)).length === 1, [ah.ctr.rally]); }
            reset(); { const pt = put(A, 'Adaptive Training Post'); const a = actsOf(pt).find(x => x.cost && x.cost.removeNamedN); ok('Adaptive Training Post: remove three charge counters is an ability', !!a, []); pt.ctr.charge = 3; ok('Adaptive Training Post: it can be activated at three counters', !!canActivate(A, pt, a), []); }
            reset(); { const lc = put(A, 'Lier, Disciple of the Drowned'); const bolt = toGy(A, 'Lightning Bolt'); sba(); ok('Lier: instants in the graveyard have flashback, spells can\'t be countered', !!Rx(bolt).flashback && Rx(lc).spellsUncounterable === 'all', []); }
            reset(); { const bb = put(A, 'Voracious Bibliophile'); const h0 = A.hand.length; A.library.length = 0; for (let i = 0; i < 3; i++) A.library.push(makeObj(C['Mountain'], A.i)); G.ctxRaw = { P: A, o: give(A, 'Lightning Bolt'), target: { o: put(B, 'Grizzly Bears') } }; CMD.td_bibliophile(A, {}, null, bb); ok('Voracious Bibliophile: draws a card per target', A.hand.length >= h0 + 1, [A.hand.length - h0]); }
            reset(); { const bk = put(A, 'Baral and Kari Zev'); const bolt = give(A, 'Lightning Bolt'); bolt.card = { ...bolt.card, cmc: 3 }; G.ctxRaw = { P: A, o: bolt }; await CMD.td_baral(A, {}, null, bk); ok('Baral and Kari Zev: with nothing to cast, First Mate Ragavan', A.bf.some(x => x.token && x.card.name === 'First Mate Ragavan' && has(x, 'haste')), []); }
            reset(); { const cr = give(A, 'Compulsive Research'); A.library.length = 0; for (let i = 0; i < 4; i++) A.library.push(makeObj(C['Mountain'], A.i)); A.hand.length = 0; await CMD.td_research(A, {}, { p: A }, cr); ok('Compulsive Research: draws three and discards a land', A.hand.length === 2 && A.gy.length === 1, [A.hand.length, A.gy.length]); }
            reset(); { const nv = put(A, 'Neriv, Crackling Vanguard'); const t1 = put(A, 'Grizzly Bears'); t1.token = true; A.library.length = 0; for (let i = 0; i < 3; i++) A.library.push(makeObj(C['Hill Giant'], A.i)); CMD.td_neriv(A, {}, null, nv); ok('Neriv: exiles one card per differently named token', A.exile.length === 1 && A.exile[0].tdNerivBy === A.i, [A.exile.length]); }
            reset(); { const as = put(A, 'Ainok Strike Leader'); G.attackers = []; CMD.td_ainok(A, {}, null, as); ok('Ainok Strike Leader: a tapped attacking Goblin for each opponent', G.attackers.length === foes(A).length && A.bf.filter(x => x.token && /Goblin/.test(x.card.type)).length === foes(A).length, [G.attackers.length]); }
            reset(); { const bd = give(A, 'Bone Devourer'); G.tdDiedN = { turn: G.turn, n: 2 }; const o = put(A, 'Bone Devourer'); CMD.td_devourerEnter(A, {}, null, o); ok('Bone Devourer: counters equal to the creatures that died this turn', o.counters === 2, [o.counters]); }
            reset(); { const wr = put(A, 'Within Range'); const a1 = put(A, 'Grizzly Bears'); G.attackers = [a1.uid]; G.defender = B.i; const l0 = B.life; CMD.td_withinRange(A, {}, null, wr); ok('Within Range: each opponent loses life per creature attacking it', B.life === l0 - 1, [l0 - B.life]); }
            reset(); { const ci = put(A, "Commander's Insignia"); const b = put(A, 'Grizzly Bears'); A.tax = 2; ok("Commander's Insignia: +1/+1 per commander cast", pow(b) === 2 + 2, [pow(b)]); }
            reset(); { const dr = put(A, 'Twilight Drover'); const tk = put(A, 'Grizzly Bears'); tk.token = true; tk.card = { ...tk.card, type: 'Token Creature — Bear' }; leaveBattlefield(tk, 'gy'); await settle2(); ok('Twilight Drover: a counter when a creature token leaves', dr.counters === 1, [dr.counters]); }
            reset(); { const ec = give(A, 'Eliminate the Competition'); ec.xVal = 2; const a = put(B, 'Hill Giant'), b = put(B, 'Grizzly Bears'); G.curMulti = { cmd: { td_eliminate: [a, b] } }; await CMD.td_eliminate(A, {}, null, ec); G.curMulti = null; ok('Eliminate the Competition: destroys X target creatures', !onBf(a.uid) && !onBf(b.uid), []); }
            reset(); { const lw = put(A, 'Legion Warboss'); await CMD.td_warboss(A, {}, null, lw); const g = A.bf.find(x => x.token && /Goblin/.test(x.card.type)); ok('Legion Warboss: a hasty Goblin that must attack', !!g && has(g, 'haste') && g.forceAtk === G.turn, []); }
            reset(); { const ky = put(A, 'Kaya, Geist Hunter'); await CMD.td_kayaDouble(A, {}, null, ky); ok('Kaya: tokens are doubled this turn', tokenMult(A) === 2, [tokenMult(A)]); }
            reset(); { const ss = give(A, 'Shadow Summoning'); const sp = Rx(ss).spell[0]; ok('Shadow Summoning: two tapped Spirit tokens', sp.n === 2 && sp.tapped && sp.kw.includes('flying'), []); }
            reset(); { const ex = give(A, 'Expansion'); ok('Expansion: reads as a copy spell', Rx(ex).support === 'full', [Rx(ex).support]); }

            const atk = async (P, list) => { list.forEach(g => { g.atkTo = 1; g.sick = false; }); G.attackers = list.map(g => g.uid); G.defender = 1; G.active = P.i; fire('attacks', { list }); await settle2(); };
            reset(); { const wr = put(A, 'Within Range'); const gs = [put(A, 'Grizzly Bears'), put(A, 'Grizzly Bears'), put(A, 'Grizzly Bears')]; const l0 = B.life; await atk(A, gs); ok('Within Range: each opponent loses life equal to the creatures attacking them', B.life === l0 - 3, [B.life]); }
            reset(); { G.attackers = []; ok('No broken invariants', T.invariants().length === 0, T.invariants()); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('tdc2', results, []);
    writeOut('tdc2', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
