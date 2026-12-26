// The attack planner (2026-12-25): whole attacks are compared before one is chosen. See docs/spellslinger-attack-planner.md and spellslinger/07n-attack-planner.js.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, printResults, ROOT } = require('../lib/harness');
const NAMES = ['Mountain', 'Forest', 'Grizzly Bears', 'Hill Giant', 'Serra Angel', 'Wall of Wood', 'Craw Wurm', 'Storm Crow', 'Pacifism', 'Tyrox, Saurid Tyrant', 'Darksteel Myr'];

(async () => {
    const h = await launch({ profileDir: undefined });
    await h.ctx.route('http://spellslinger.test/__cards.json', r => r.fulfill({ status: 200, contentType: 'application/json', body: fs.readFileSync(path.join(ROOT, 'tests', 'data', 'cards_all.json')) }));
    const { page, errors } = await openTestPage(h.ctx, h.server);
    await installHelpers(page);
    const out = await page.evaluate(async NAMES => {
        const out = [], ok = (l, c, d) => out.push([l, !!c, d === undefined ? null : d]);
        try {
            const C = {};
            (await (await fetch('/__cards.json')).json()).forEach(c => { if (NAMES.includes(c.name) && !C[c.name]) { const s = slimCard(c); CARDS.set(s.id, s); C[c.name] = s; } });
            const mk = () => ({ name: 'T', format: 'commander', commander: C['Tyrox, Saurid Tyrant'], entries: [{ card: C['Mountain'], n: 99 }], source: 'test' });
            await newGame(mk(), mk(), null, [mk(), mk()]);
            let [A, B, X, D] = G.players;
            const reset = () => { T.clear(); Object.assign(G, { active: 0, turn: 20, phase: 'main1', busy: false, firstTurn: false, attackers: [], blocks: {}, arch: null, deals: [], defender: 1, over: false, lastAtkTurn: 20 }); G.stack.length = 0; G.players.forEach(P => { P.isAI = true; P.aiLevel = 'normal'; P.aiStyle = null; P.tune = {}; P.life = 40; P.hand.length = 0; P.command.length = 0; P.grudge = {}; P.cmdBy = {}; P.char = null; P.theme = null; P.out = false; P.lastWhy = null; }); };
            const put = (P, n, k = 1) => { let o; for (let i = 0; i < k; i++) { o = T.put(P, C[n]); o.sick = false; } return o; };
            const attack = (P, d) => { G.defender = d; const l = aiChooseAttackers(P); return { l, d: G.defender, to: l.map(o => (o.apTo === undefined ? G.defender : o.apTo)) }; };
            const old = (P, d) => { P.tune = { attackSearch: 0 }; const r = attack(P, d); P.tune = {}; return r; };

            reset(); put(A, 'Hill Giant', 3); put(B, 'Craw Wurm', 1); [B, X, D].forEach(p => put(p, 'Forest', 2));
            G.turn = 10; let o = old(A, 1), r = attack(A, 1);
            ok('A walled-off target: the old rules stay home, the planner hits an open player', o.l.length === 0 && r.l.length > 0 && r.d !== 1, { old: o.l.length, now: r.l.length, at: r.d });
            ok('It remembers the real reason for "why me?"', A.lastWhy && A.lastWhy.reason === 'open' && A.lastWhy.defender === r.d, A.lastWhy);

            reset(); put(A, 'Craw Wurm', 2); put(X, 'Wall of Wood', 1); X.life = 6;
            r = attack(A, 1); ok('It finds a kill on a player it was not looking at', r.d === 2 && r.to.filter(x => x === 2).length === 2 && A.lastWhy.reason === 'lethal', { d: r.d, to: r.to });

            reset(); put(A, 'Hill Giant', 2); A.life = 5; put(B, 'Craw Wurm', 2);
            r = attack(A, 2); ok('At 5 life facing 12 power it keeps its blockers home', r.l.length === 0, r.l.length);

            reset(); put(A, 'Serra Angel', 1); A.life = 5; put(B, 'Craw Wurm', 1);
            r = attack(A, 2); ok('A creature with vigilance attacks and still guards', r.l.length === 1, r.l.length);

            reset(); put(A, 'Craw Wurm', 4); makeDeal(A, X, 'peace'); makeDeal(A, D, 'peace'); put(B, 'Darksteel Myr', 1);
            r = attack(A, 1); ok('It never swings at a player it made peace with', r.l.length > 0 && r.to.every(t => t === 1), r.to);

            reset(); put(A, 'Hill Giant', 3); put(B, 'Craw Wurm', 4); A.aiLevel = 'easy';
            ok('Easy bots do not plan', apOn(A) === false); A.aiLevel = 'normal';

            reset(); put(A, 'Craw Wurm', 3); A.aiStyle = 'control'; G.turn = 5; G.lastAtkTurn = 5; A.tune = { quiet: 1 };
            const q = quietState(A); r = attack(A, 1); ok('A quiet bot that is hiding still hides', q.hiding && r.l.length === 0, { q, n: r.l.length });

            reset(); put(A, 'Craw Wurm', 2); put(A, 'Storm Crow', 2); put(B, 'Hill Giant', 3); put(X, 'Craw Wurm', 2); put(D, 'Storm Crow', 1);
            const snap = () => JSON.stringify([G.defender, G.attackers, G.blocks, G.players.map(P => [P.aiLevel, P.aiRand, P.life, P.bf.map(o => [o.uid, o.tapped, o.atkTo])])]);
            G.defender = 1; const s1 = snap(), fns = [canBlock, pow, tou, has, creatureValue, protFrom, adm], base = [];
            const p1 = apRemember(() => apSearch(A, base)), p2 = apRemember(() => apSearch(A, base));
            ok('Planning changes nothing on the table', snap() === s1);
            ok('The remembered answers are dropped afterwards', fns.every((f, i) => f === [canBlock, pow, tou, has, creatureValue, protFrom, adm][i]));
            const key = p => p && JSON.stringify([...p.plan].map(([o, t]) => [o.uid, t])); ok('The same table gives the same plan', key(p1) === key(p2), key(p1));
            const keepRand = Math.random; let rolls = 0; Math.random = () => { rolls++; return keepRand(); }; const g0 = window.GAME_RNG; let gr = 0; try { window.GAME_RNG = () => { gr++; return 0.5; }; } catch (e) { }
            apRemember(() => apSearch(A, base)); Math.random = keepRand; try { window.GAME_RNG = g0; } catch (e) { }
            ok('It rolls no dice (online games and replays stay in step)', rolls === 0 && gr === 0, { rolls, gr });

            reset(); put(A, 'Hill Giant', 3); put(B, 'Craw Wurm', 1);
            r = attack(A, 1); const l0 = G.log.length; aiAssignTargets(A, r.l);
            ok('Each attacker is sent at the player in the plan', r.l.length > 0 && r.l.every((o, i) => o.atkTo === r.to[i]) && r.l.every(o => o.apTo === undefined), r.l.map(o => o.atkTo));

            reset(); G.players.forEach(P => { put(P, 'Grizzly Bears', 12); put(P, 'Hill Giant', 6); put(P, 'Serra Angel', 3); put(P, 'Forest', 12); });
            const t0 = performance.now(); attack(A, 1); const ms = Math.round(performance.now() - t0);
            ok('A crowded table (132 permanents) is planned in under 1.5 seconds', ms < 1500, ms + ' ms');

            reset(); X.out = true; D.out = true; put(A, 'Craw Wurm', 2); r = attack(A, 1); ok('With two players left it attacks the one who is there', r.l.length === 2 && r.to.every(t => t === 1), r.to);
        } catch (e) { out.push(['threw', false, String(e && e.stack || e).slice(0, 400)]); }
        return out;
    }, NAMES);
    const bad = out.filter(r => !r[1]);
    out.forEach(r => console.log(`${r[1] ? 'PASS' : 'FAIL'} ${r[0]} ${JSON.stringify(r[2])}`));
    if (errors.length) { console.log('FAIL page errors', errors.slice(0, 3)); }
    console.log(`attackplanner: ${out.length - bad.length}/${out.length} passed`);
    await h.close(); process.exit(bad.length || errors.length ? 1 : 0);
})();
