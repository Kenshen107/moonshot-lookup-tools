// The twelve Confluences (2026-12-27): every card's own three modes, 15zz-confluence.js.
'use strict';
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut } = require('../lib/harness');
const CARDS = ["Rootcast Apprenticeship", "Brokers Confluence", "Cabaretti Confluence", "Cosmium Confluence", "Eldrazi Confluence", "Fiery Confluence", "Maestros Confluence", "Mystic Confluence", "Obscura Confluence", "Righteous Confluence", "Riveteers Confluence", "Verdant Confluence", "Wretched Confluence"];
const EXTRA = ["Grizzly Bears", "Hill Giant", "Serra Angel", "Sol Ring", "Island", "Forest", "Swamp", "Mountain", "Plains", "Lightning Bolt", "Divination", "Pacifism", "Ground Seal", "Captivating Cave", "Prodigal Sorcerer"];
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
                T.clear(); G.active = 0; G.turn = 8; G.phase = 'main1'; G.busy = false; G.over = false; G.stack.length = 0; G.attackers = []; G.blocks = {}; G.trigQ = []; G.endQ = []; G.m11Ask = []; G.players.forEach(P => { P.slaved = null; P.out = false; P.skip = null; P.lostTurn = 0; P.nextCastCopies = null; });
                G.players.forEach(P => { P.isAI = true; P.life = 20; P.hand.length = 0; P.gy.length = 0; P.exile.length = 0; P.pool = []; P.library = []; P.command.length = 0; for (let i = 0; i < 20; i++) P.library.push(makeObj(C['Forest'], P.i)); });
            };
            const put = (P, n) => { const o = T.put(P, C[n]); o.sick = false; o.enteredTurn = G.turn - 1; return o; };
            const flush = async () => { sba(); await settle(); sba(); await settle(); };
            const hand = (P, n) => { const o = makeObj(C[n], P.i); P.hand.push(o); return o; };
            const run = async (o, i, t) => { const a = Rx(o).acts[i || 0]; await resolveEffects(A, a.effects, t || null, o); await flush(); };
            const lib = (P, n) => { const o = makeObj(C[n], P.i); P.library.push(o); return o; };
            const gy = (P, n) => { const o = makeObj(C[n], P.i); P.gy.push(o); return o; };
            const cast = async (n, t, P) => { const o = hand(P || A, n); pull((P || A).hand, o); await resolveEffects(P || A, Rx(o).spell, t || null, o); await flush(); return o; };
            const CONF = cards;
            ok('each has modes of its own', CONF.every(n => CF[n] && CF[n].length === (n === 'Rootcast Apprenticeship' ? 4 : 3)), CONF.filter(n => !CF[n]));
            const go = async (n, plan, who) => { const P = who || A; const c = hand(P, n); pull(P.hand, c); G.curMulti = { cmd: { sv_confluence: plan } }; await CMD.sv_confluence(P, {}, null, c); G.curMulti = null; await flush(); return c; };
            const x3 = (m, c) => [{ m, c }, { m, c }, { m, c }];
            const spellItem = (n, P) => { const o = makeObj(C[n], P.i); const it = { id: stackSeq++, kind: 'spell', o, P, name: n }; G.stack.push(it); return it; };
            const run1 = async (label, fn) => { reset(); G.stack.length = 0; try { await fn(); } catch (e) { ok(label + ' threw', false, String(e.stack).split('\n').slice(0, 4)); } };
            await run1('Brokers', async () => { const b = put(A, 'Grizzly Bears'); putCounters(b, 1); const t = put(B, 'Hill Giant'); const ab = { id: stackSeq++, kind: 'trigger', o: t, P: B, name: 'ability', effects: [] }; G.stack.push(ab); await go('Brokers Confluence', [{ m: 0, c: null }, { m: 1, c: t }, { m: 2, c: ab }]); ok('Brokers: proliferate', b.counters === 2, b.counters); ok('Brokers: phases out', !onBf(t.uid) && B.phased.includes(t)); ok('Brokers: counters an ability', !G.stack.includes(ab)); });
            await run1('Cabaretti', async () => { const b = put(A, 'Grizzly Bears'), p = put(B, 'Pacifism'); await go('Cabaretti Confluence', [{ m: 0, c: b }, { m: 1, c: p }, { m: 2, c: A }]); const tok = A.bf.find(x => x.token); ok('Cabaretti: a hasty copy that will be sacrificed', tok && tok.card.name === 'Grizzly Bears' && has(tok, 'haste') && tok.sacAtEnd === G.turn); ok('Cabaretti: exiles an enchantment', !onBf(p.uid)); ok('Cabaretti: +1/+1 and first strike', pow(b) === 3 && has(b, 'first strike')); });
            await run1('Cosmium', async () => { lib(A, 'Captivating Cave'); const en = put(B, 'Pacifism'); await go('Cosmium Confluence', [{ m: 0, c: null }, { m: 1, c: null }, { m: 2, c: en }]); const c = A.bf.find(x => x.card.name === 'Captivating Cave'); ok('Cosmium: fetches a Cave tapped', c && c.tapped, A.bf.map(x => x.card.name)); ok('Cosmium: a 0/0 land creature with three counters', c && isCreature(c) && /Land/.test(c.card.type) && pow(c) === 3 && has(c, 'haste')); ok('Cosmium: destroys an enchantment', !onBf(en.uid)); });
            await run1('Eldrazi', async () => { const t = put(B, 'Hill Giant'); await go('Eldrazi Confluence', [{ m: 0, c: t }, { m: 2, c: null }, { m: 2, c: null }]); ok('Eldrazi: +3/-3 and two Scions', !onBf(t.uid) && A.bf.filter(x => x.token).length === 2); });
            await run1('Fiery', async () => { const b = put(A, 'Grizzly Bears'), g = put(B, 'Hill Giant'); await go('Fiery Confluence', x3(0, null)); ok('Fiery: 1 damage three times, checked after it resolves', !onBf(b.uid) && !onBf(g.uid), [b.dmg, g.dmg]); });
            await run1('Fiery face', async () => { const s = put(B, 'Sol Ring'); await go('Fiery Confluence', [{ m: 1, c: null }, { m: 1, c: null }, { m: 2, c: s }]); ok('Fiery: 4 to each opponent and an artifact gone', B.life === 16 && !onBf(s.uid), B.life); });
            await run1('Maestros', async () => { const d = gy(A, 'Divination'), g = put(B, 'Hill Giant'), s = put(B, 'Serra Angel'); await go('Maestros Confluence', [{ m: 0, c: d }, { m: 1, c: g }, { m: 2, c: B }]); ok('Maestros: returns, shrinks and goads', A.hand.includes(d) && !onBf(g.uid) && isGoaded(s)); });
            await run1('Mystic', async () => { const it = spellItem('Divination', B), g = put(B, 'Hill Giant'); const n = A.hand.length; await go('Mystic Confluence', [{ m: 0, c: it }, { m: 1, c: g }, { m: 2, c: null }]); ok('Mystic: counters (no mana to pay), bounces, draws', !G.stack.includes(it) && B.hand.includes(g) && A.hand.length === n + 1); });
            await run1('Obscura', async () => { const s = put(B, 'Serra Angel'), mine = put(A, 'Grizzly Bears'), dead = gy(A, 'Hill Giant'); lib(A, 'Lightning Bolt'); await go('Obscura Confluence', [{ m: 0, c: s }, { m: 1, c: mine }, { m: 2, c: A }]); ok('Obscura: 1/1 with no flying', pow(s) === 1 && tou(s) === 1 && !has(s, 'flying') && hasType(s, 'Angel'), [pow(s), tou(s)]); ok('Obscura: connives', mine.counters === 1, mine.counters); ok('Obscura: the player gets a creature back', A.hand.includes(dead)); });
            await run1('Righteous', async () => { const p = put(B, 'Pacifism'); await go('Righteous Confluence', [{ m: 0, c: null }, { m: 1, c: p }, { m: 2, c: null }]); ok('Righteous: Knight, exile, 5 life', A.bf.some(x => x.token && has(x, 'vigilance')) && !onBf(p.uid) && A.life === 25); });
            await run1('Riveteers', async () => { const land = gy(A, 'Mountain'), b = put(A, 'Grizzly Bears'), e = put(B, 'Prodigal Sorcerer'); const n = A.hand.length; await go('Riveteers Confluence', [{ m: 0, c: null }, { m: 1, c: null }, { m: 2, c: null }]); ok('Riveteers: draw and lose 1', A.life === 19 && A.hand.length === n + 1); ok('Riveteers: hits only the others', onBf(b.uid) && b.dmg === 0 && !onBf(e.uid)); ok('Riveteers: a land from the graveyard, tapped', land.tapped && onBf(land.uid)); });
            await run1('Verdant', async () => { const b = put(A, 'Grizzly Bears'), r = gy(A, 'Sol Ring'); lib(A, 'Forest'); await go('Verdant Confluence', [{ m: 0, c: b }, { m: 1, c: r }, { m: 2, c: null }]); ok('Verdant: counters, a card back, a basic', b.counters === 2 && A.hand.includes(r) && A.bf.some(x => x.card.name === 'Forest' && x.tapped)); });
            await run1('Wretched', async () => { const g = put(B, 'Grizzly Bears'), d = gy(A, 'Hill Giant'); await go('Wretched Confluence', [{ m: 0, c: B }, { m: 1, c: g }, { m: 2, c: d }]); ok('Wretched: all three', B.life === 19 && !onBf(g.uid) && A.hand.includes(d)); });
            await run1('Rootcast', async () => { const b = put(A, 'Grizzly Bears'), s = put(B, 'Sol Ring'); await go('Rootcast Apprenticeship', [{ m: 0, c: b }, { m: 2, c: A }, { m: 3, c: B }]); const sq = A.bf.find(x => x.token); ok('Rootcast: counters, a Squirrel, an artifact sacrificed', b.counters === 2 && !!sq && !onBf(s.uid)); await go('Rootcast Apprenticeship', x3(1, sq)); ok('Rootcast: copies a token three times', A.bf.filter(x => x.token).length === 4, A.bf.filter(x => x.token).length); ok('Rootcast: you are not an opponent', !cfLegal(A, hand(A, 'Rootcast Apprenticeship'), CF['Rootcast Apprenticeship'][3], A)); });
            // targets
            await run1('fizzle', async () => { const g = put(B, 'Hill Giant'); leaveBattlefield(g, 'gy'); const n = A.hand.length; await go('Mystic Confluence', [{ m: 1, c: g }, { m: 2, c: null }, { m: 2, c: null }]); ok('every target gone: the whole spell does nothing', A.hand.length === n, A.hand.length); });
            await run1('partial', async () => { const g = put(B, 'Hill Giant'), h = put(B, 'Grizzly Bears'); leaveBattlefield(g, 'gy'); const n = A.hand.length; await go('Mystic Confluence', [{ m: 1, c: g }, { m: 1, c: h }, { m: 2, c: null }]); ok('one target left: the rest still happens', B.hand.includes(h) && A.hand.length === n + 1); });
            await run1('seal', async () => { gy(A, 'Divination'); put(B, 'Ground Seal'); const c = hand(A, 'Maestros Confluence'); const plan = cfAI(A, c); ok('Ground Seal: no graveyard target is chosen', plan.length === 3 && plan.every(x => x.m !== 0), plan.map(x => x.m)); });
            await run1('cast', async () => { const g = put(B, 'Hill Giant'), a = put(B, 'Serra Angel'); const c = hand(A, 'Mystic Confluence'); pull(A.hand, c); A.exile.push(c); await castFreeFrom(A, c); await runStack(); await flush(); ok('cast: the computer chooses its modes as it casts, and they happen', A.gy.includes(c) && (!onBf(g.uid) || !onBf(a.uid)), [A.gy.includes(c), onBf(g.uid), onBf(a.uid), A.hand.length]); });
            await run1('counter ai', async () => { const c = hand(B, 'Mystic Confluence'); ['Island', 'Island', 'Island', 'Island', 'Island'].forEach(n => put(B, n)); const o = makeObj(C['Serra Angel'], A.i); const top = { id: stackSeq++, kind: 'spell', o, P: A, name: 'Serra Angel' }; G.stack.push(top); G.priority = B.i; B.life = 8; const r = aiRespond(B, top); G.priority = null; ok('the computer answers a big spell with its counter mode', r && r.o === c, r && r.o && r.o.card.name); });
            await run1('person', async () => { const g = put(B, 'Hill Giant'); const c = hand(A, 'Mystic Confluence'); A.isAI = false; window.__PRE_FORCE = true; const am = askMode, pc = pickCard; const seen = []; askMode = async (P, t, labels) => { seen.push(labels); return seen.length === 1 ? labels.findIndex(l => /Return target/.test(l)) : labels.findIndex(l => /Draw a card/.test(l)); }; pickCard = async (P, list) => list[0]; const plan = await cfChoose(A, c); askMode = am; pickCard = pc; window.__PRE_FORCE = false; A.isAI = true; ok('a person chooses each mode and its target', plan && plan.length === 3 && plan[0].c === g && plan.map(x => x.m).join() === '1,2,2', plan && plan.map(x => x.m)); ok('the counter mode is not offered with nothing to counter', !seen[0].some(l => /Counter/.test(l)), seen[0]); });
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [CARDS, EXTRA]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('confluence', results, []);
    writeOut('confluence', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
