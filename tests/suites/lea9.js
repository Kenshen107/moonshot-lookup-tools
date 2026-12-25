// Ante cards (2026-12-24): in-play checks for 15zz-lea9.js.
'use strict';
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut } = require('../lib/harness');
const CARDS = ['Contract from Below', 'Darkpact', 'Demonic Attorney'];
const EXTRA = ['Grizzly Bears', 'Hill Giant', 'Serra Angel', 'Forest'];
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
            // not playing for ante: the cards can't be cast and decks with them have a problem
            window.__ANTE = false;
            await newGame(deck(), deck());
            let [A, B] = G.players;
            const setup = () => { T.clear(); G.active = 0; G.turn = 8; G.phase = 'main1'; G.busy = false; G.over = false; G.stack.length = 0;
                G.players.forEach(P => { P.isAI = true; P.hand.length = 0; P.gy.length = 0; P.library = []; for (let i = 0; i < 20; i++) { const o = makeObj(C[i % 2 ? 'Grizzly Bears' : 'Hill Giant'], P.i); P.library.push(o); } }); };
            setup();
            const mk = (P, n) => { const o = makeObj(C[n], P.i); P.hand.push(o); return o; };
            const co = mk(A, 'Contract from Below');
            ok('not playing for ante: Contract from Below can\'t be cast', !canCastNow(A, co));
            ok('not playing for ante: a deck with it has a problem', deckProblems({ format: 'casual', cards: { [C['Darkpact'].id]: 1 }, name: 'x' }).some(s => /ante/.test(s)));
            // playing for ante
            window.__ANTE = true;
            await newGame(deck(), deck());
            [A, B] = G.players;
            ok('ante game: each player put one card in the ante before drawing', G.playAnte && G.ante.length === 2 && A.hand.length + A.library.length === 59 && B.hand.length + B.library.length === 59, [G.ante.length, A.hand.length, A.library.length]);
            setup(); G.ante = []; G.anteLedger = {}; G.playAnte = true; G.over = false;
            const c2 = mk(A, 'Contract from Below'); const d2 = mk(A, 'Darkpact'); const a2 = mk(A, 'Demonic Attorney');
            ok('ante game: Contract and Attorney can be cast, Darkpact needs a card in the ante', canCastNow(A, c2) && canCastNow(A, a2) && !canCastNow(A, d2));
            const topA = anteTop(A);
            CMD.lea9_contract(A, {}, null, c2);
            ok('Contract from Below: hand discarded (3 cards), top card anted, seven drawn', G.ante.length === 1 && G.ante[0] === topA && A.hand.length === 7 && A.gy.length === 0 || A.gy.length === 3, [G.ante.length, A.hand.length, A.gy.length]);
            const tb = anteTop(B), ta = anteTop(A);
            CMD.lea9_attorney(A, {}, null, a2);
            ok('Demonic Attorney: each player antes the top card of their library', G.ante.length === 3 && G.ante.includes(tb) && G.ante.includes(ta));
            const d3 = mk(A, 'Darkpact'); ok('Darkpact can now be cast', canCastNow(A, d3));
            const target = G.ante.find(o => o.owner === B.i), top = anteTop(A);
            G.curMulti = { cmd: { lea9_darkpact: target } };
            CMD.lea9_darkpact(A, {}, null, d3);
            ok('Darkpact: the chosen card went to the top of your library and you own it', anteTop(A) === target && target.owner === A.i && G.anteLedger[target.uid].now === A.i);
            ok('Darkpact: your old top card is in the ante in its place', G.ante.includes(top) && !G.ante.includes(target) && G.ante.length === 3);
            // end of game: the winner owns what is in the ante
            const keepProfile = profile; profile = JSON.parse(JSON.stringify(profile)); profile.collection = {}; profile.copies = {};
            const mine = G.ante.find(o => o.owner === A.i);
            profile.collection[mine.card.id] = 1; profile.copies[mine.card.id] = [{ c: 'M' }];
            window.__ANTE_PROFILE = true;
            const lines = anteSettle(1); // the opponent wins: they get everything left in the ante
            ok('the winner owns every card left in the ante', G.ante.every(o => G.anteLedger[o.uid].now === 1), lines);
            const led = Object.values(G.anteLedger).filter(l => l.id === mine.card.id); const exp = Math.max(0, 1 - led.filter(l => l.orig === 0 && l.now !== 0).length) + led.filter(l => l.orig !== 0 && l.now === 0).length;
            ok('collections follow the ledger (a card you owned and lost leaves, a card you won arrives)', (profile.collection[mine.card.id] || 0) === exp, [JSON.stringify(profile.collection), exp]);
            profile = keepProfile;
            window.__ANTE = undefined;
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [CARDS, EXTRA]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('lea9', results, []);
    writeOut('lea9', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
