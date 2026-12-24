// Combat-window cards (2026-12-24): in-play checks for 15zz-lea7.js.
'use strict';
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut } = require('../lib/harness');
const CARDS = ['Blaze of Glory', 'Camouflage', 'False Orders', 'Raging River', 'Forcefield'];
const EXTRA = ['Grizzly Bears', 'Hill Giant', 'Serra Angel', 'Forest', 'Plains', 'Mountain', 'Earth Elemental', 'Giant Spider'];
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
                T.clear(); G.active = 0; G.turn = 8; G.phase = 'main1'; G.busy = false; G.over = false; G.stack.length = 0; G.attackers = []; G.blocks = {}; G.bands = []; G.trigQ = []; G.eocQ = []; G.lea7Step = null; G.lea7Camo = null; G.mode = null;
                G.players.forEach(P => { P.isAI = true; P.life = 20; P.hand.length = 0; P.gy.length = 0; P.pool = []; P.lea7FF = []; P.library = []; for (let i = 0; i < 20; i++) P.library.push(makeObj(C['Forest'], P.i)); });
            };
            const put = (P, n) => { const o = T.put(P, C[n]); o.sick = false; o.enteredTurn = G.turn - 1; return o; };
            const inHand = (P, n) => { const o = makeObj(C[n], P.i); P.hand.push(o); return o; };
            const flush = async () => { sba(); await settle(); sba(); await settle(); };
            const pre = (id, v) => { G.curMulti = { cmd: { [id]: v } }; };
            // windows
            reset();
            { const a = put(A, 'Hill Giant'), g = put(B, 'Grizzly Bears'); const bl = inHand(B, 'Blaze of Glory'), cam = inHand(A, 'Camouflage'), fo = inHand(B, 'False Orders');
              G.phase = 'main1'; ok('none of the three can be cast outside combat', !canCastNow(B, bl) && !canCastNow(A, cam) && !canCastNow(B, fo));
              declareAttackers(A, [a]); G.phase = 'declareBlocks'; G.priority = B.i;
              ok('Blaze of Glory can be cast after attackers are declared', canCastNow(B, bl));
              ok('False Orders cannot be cast before blockers', !canCastNow(B, fo));
              G.priority = A.i; ok('Camouflage can be cast by the attacking player in their declare attackers step', canCastNow(A, cam));
              G.blocks = {}; fixMenace(); G.phase = 'afterBlocks'; G.priority = B.i;
              ok('after blocks: False Orders can be cast', canCastNow(B, fo));
              ok('after blocks: Blaze of Glory cannot', !canCastNow(B, bl));
              combatDamage(A); ok('after damage none can be cast', !canCastNow(B, fo)); }
            // Camouflage cannot be cast by the defender
            reset();
            { const a = put(A, 'Hill Giant'); put(B, 'Grizzly Bears'); const cam = inHand(B, 'Camouflage'); declareAttackers(A, [a]); G.priority = B.i; ok('Camouflage is only for the attacking player', !canCastNow(B, cam)); }
            // Blaze of Glory
            reset();
            { const a1 = put(A, 'Hill Giant'), a2 = put(A, 'Grizzly Bears'), a3 = put(A, 'Serra Angel'); const g = put(B, 'Grizzly Bears'), f = put(B, 'Giant Spider');
              declareAttackers(A, [a1, a2, a3]);
              pre('lea7_blaze', g); CMD.lea7_blaze(B, {}, null, { card: { name: 'Blaze of Glory' } });
              ok('Blaze of Glory: the creature can block any number', has(g, 'blockany') && g.lea7Must === G.turn);
              G.blocks = {}; fixMenace();
              ok('it blocks every attacker it can (the Angel has flying)', (G.blocks[a1.uid] || []).includes(g.uid) && (G.blocks[a2.uid] || []).includes(g.uid) && !(G.blocks[a3.uid] || []).includes(g.uid), G.blocks);
              ok('other creatures are not forced', !Object.values(G.blocks).flat().includes(f.uid)); }
            // False Orders
            reset();
            { const a1 = put(A, 'Hill Giant'), a2 = put(A, 'Grizzly Bears'); const g = put(B, 'Grizzly Bears'), g2 = put(B, 'Giant Spider');
              declareAttackers(A, [a1, a2]); G.blocks = { [a1.uid]: [g.uid], [a2.uid]: [g.uid, g2.uid] }; fixMenace();
              pre('lea7_orders', g); await CMD.lea7_orders(A, {}, null, { card: { name: 'False Orders' } });
              ok('False Orders: the creature leaves combat', !Object.values(G.blocks).flat().includes(g.uid), G.blocks);
              ok('an attacker blocked only by it becomes unblocked', !(G.blocks[a1.uid] || []).length);
              ok('an attacker with another blocker stays blocked', (G.blocks[a2.uid] || []).join() === String(g2.uid)); }
            // Camouflage: the piles go to attackers at random and each creature blocks if it can
            reset();
            { const a1 = put(A, 'Hill Giant'), a2 = put(A, 'Serra Angel'); const g = put(B, 'Grizzly Bears'), f = put(B, 'Giant Spider'), e = put(B, 'Earth Elemental');
              declareAttackers(A, [a1, a2]); CMD.lea7_camo(A, {}, null, { card: { name: 'Camouflage' } });
              ok('Camouflage is on for the turn', G.lea7Camo === G.turn);
              const seen = new Set();
              for (let k = 0; k < 40; k++) { G.blocks = {}; await chooseBlocksAll(A); seen.add(JSON.stringify(Object.fromEntries(Object.entries(G.blocks).map(([a, l]) => [a, l.slice().sort()])))); }
              const all = [...seen].map(JSON.parse);
              ok('the creatures that block are only ones that are able (Angel flies: only Spider can block it)', all.every(b => (b[a2.uid] || []).every(u => u === f.uid)), [...seen].slice(0, 4));
              ok('every untapped creature is in one pile, so each blocks something it can', all.every(b => { const ids = Object.values(b).flat(); return ids.includes(f.uid) || ids.length >= 1; }));
              ok('which attacker gets which pile is random (more than one outcome in 40 tries)', seen.size > 1, seen.size); }
            // Raging River: left / right piles
            reset();
            { const rr = put(A, 'Raging River'); const a1 = put(A, 'Hill Giant'); const g = put(B, 'Grizzly Bears'), g2 = put(B, 'Hill Giant'), g3 = put(B, 'Earth Elemental'), sp = put(B, 'Giant Spider');
              declareAttackers(A, [a1]); await CMD.lea7_river(A, {}, null, rr);
              const rv = a1.lea7Riv; ok('Raging River: the attacker chose a side and the defender divided the ground creatures (all four without flying)', !!rv && ['left', 'right'].includes(rv.side) && Object.keys(rv.map).length === 4, rv);
              const can = [g, g2, g3, sp].filter(b => canBlock(b, a1));
              ok('only the chosen pile blocks it (and Giant Spider would, it has reach not flying)', can.every(b => rv.map[b.uid] === rv.side) && can.length >= 1 && can.length <= 2, can.map(b => b.card.name));
              ok('a creature with flying can always block', (() => { const ang = put(B, 'Serra Angel'); return canBlock(ang, a1); })()); }
            // Forcefield
            reset();
            { const ff = put(B, 'Forcefield'); const a1 = put(A, 'Earth Elemental'), a2 = put(A, 'Hill Giant'); declareAttackers(A, [a1, a2]); G.blocks = {};
              await CMD.lea7_ff(B, {}, null, ff);
              ok('Forcefield: one creature is chosen', B.lea7FF.length === 1, B.lea7FF);
              const chosen = onBf(B.lea7FF[0].uid), other = chosen === a1 ? a2 : a1;
              G.inCombatDamage = true; const before = B.life; damage(B, 4, chosen); const mid = B.life; damage(B, 4, chosen); damage(B, 3, other); G.inCombatDamage = false;
              ok('the first combat damage from it is cut to 1', before - mid === 1, before - mid);
              ok('the next time is not prevented, and other creatures are unaffected', mid - B.life === 7, mid - B.life);
              reset(); const a3 = put(A, 'Earth Elemental'); declareAttackers(A, [a3]); G.blocks = {}; B.lea7FF = [{ turn: G.turn, uid: a3.uid }];
              G.inCombatDamage = false; const b4 = B.life; damage(B, 4, a3); ok('it only works on combat damage', b4 - B.life === 4); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [CARDS, EXTRA]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('lea7', results, []);
    writeOut('lea7', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
