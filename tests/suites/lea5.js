// Limited Edition Alpha / Beta, batch 5 (2026-12-24): in-play checks for rules/lea5.js and 15zz-lea5.js.
'use strict';
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut } = require('../lib/harness');
const CARDS = ['Black Vise', 'Library of Leng', 'Volcanic Eruption', 'Drain Power', 'The Rack'];
const EXTRA = ['Grizzly Bears', 'Hill Giant', 'Swamp', 'Forest', 'Mountain', 'Plains', 'Island', 'Lightning Bolt'];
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
                T.clear(); G.active = 0; G.turn = 8; G.phase = 'main1'; G.busy = false; G.over = false; G.stack.length = 0; G.attackers = []; G.blocks = {}; G.trigQ = []; G.eocQ = []; G.curMulti = null;
                G.players.forEach(P => { P.isAI = true; P.life = 20; P.hand.length = 0; P.gy.length = 0; P.pool = []; P.library = []; for (let i = 0; i < 20; i++) P.library.push(makeObj(C['Forest'], P.i)); });
            };
            const put = (P, n) => { const o = T.put(P, C[n]); o.sick = false; return o; };
            const flush = async () => { sba(); await settle(); sba(); await settle(); };
            reset();
            { const v = put(A, 'Black Vise'); await resolveEffects(A, Rx(v).etb, null, v); ok('Black Vise: an opponent is chosen', v.lea5Vise === 1, v.lea5Vise);
              for (let i = 0; i < 7; i++) B.hand.push(makeObj(C['Forest'], 1)); B.life = 20; G.active = 1; ok('only the chosen player\'s upkeep triggers it', TRIG_FN.lea5_viseUp(v, {}) ); G.active = 0; ok('not on its controller\'s upkeep', !TRIG_FN.lea5_viseUp(v, {}));
              G.active = 1; await resolveEffects(A, [cmd('lea5_vise')], null, v); await flush(); ok('3 damage for 7 cards in hand', B.life === 17, B.life); B.hand.length = 3; await resolveEffects(A, [cmd('lea5_vise')], null, v); ok('none with 4 or fewer', B.life === 17, B.life); }
            reset();
            // The Rack goes through the real upkeep event, which names no player
            { const k = put(A, 'The Rack'); await resolveEffects(A, Rx(k).etb, null, k); G.active = 1; fire('upkeep'); await flush(); ok('The Rack: 3 damage on the chosen player\'s upkeep with an empty hand', k.lea5Vise === 1 && B.life === 17, [k.lea5Vise, B.life]);
              G.active = 0; fire('upkeep'); await flush(); ok('The Rack: nothing on its controller\'s upkeep', A.life === 20 && B.life === 17, [A.life, B.life]);
              for (let i = 0; i < 3; i++) B.hand.push(makeObj(C['Forest'], 1)); G.active = 1; fire('upkeep'); await flush(); ok('The Rack: nothing with 3 cards in hand', B.life === 17, B.life); }
            reset();
            { put(A, 'Library of Leng'); const bolt = makeObj(C['Lightning Bolt'], 0), land = makeObj(C['Forest'], 0), big = makeObj(C['Hill Giant'], 0); [bolt, land, big].forEach(c => A.hand.push(c));
              big.card = { ...big.card, cmc: 4 }; pull(A.hand, big); A.gy.push(big); big.discardTurn = G.turn; fire('discarded', { P: A, o: big }); await flush(); ok('Library of Leng: a discarded good card may go on top of the library', A.library[A.library.length - 1] === big && !A.gy.includes(big));
              const hs = makeObj(C['Hill Giant'], 0); hs.card = { ...hs.card, cmc: 5 }; A.gy.push(hs); hs.discardTurn = G.turn; hs.hsDiscard = G.turn; fire('discarded', { P: A, o: hs }); await flush(); ok('the hand-size discard stays in the graveyard', A.gy.includes(hs)); }
            reset();
            { const m1 = put(A, 'Mountain'), m2 = put(B, 'Mountain'), m3 = put(B, 'Mountain'), g = put(B, 'Grizzly Bears'); const c = makeObj(C['Volcanic Eruption'], 0); c.xVal = 2;
              ok('Volcanic Eruption: the AI picks the opponent\'s Mountains', AI_PRE.lea5_eruption(A, c).length === 2 && AI_PRE.lea5_eruption(A, c)[0].owner === 1);
              G.curMulti = { cmd: { lea5_eruption: [m2, m3] } }; await resolveEffects(A, rulesFor(c.card).spell, null, c); await flush();
              ok('both targets destroyed', !onBf(m2.uid) && !onBf(m3.uid) && onBf(m1.uid)); ok('2 damage to each player', A.life === 18 && B.life === 18, [A.life, B.life]); ok('2 damage kills the Bears', !onBf(g.uid)); G.curMulti = null; }
            reset();
            { put(B, 'Forest'); put(B, 'Island'); B.pool = ['R']; const s = makeObj(C['Drain Power'], 0); await resolveEffects(A, rulesFor(s.card).spell, { p: B }, s); await flush(); ok('Drain Power: the target\'s lands are tapped', B.bf.every(o => o.tapped)); ok('you add the lost mana (2 lands + 1 floating)', A.pool.length === 3 && B.pool.length === 0, [A.pool, B.pool]); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [CARDS, EXTRA]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('lea5', results, []);
    writeOut('lea5', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
