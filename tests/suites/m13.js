// Magic 2013 (2026-12-26): in-play checks for rules/m13.js and 15zz-m13.js.
'use strict';
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut } = require('../lib/harness');
const CARDS = ["Battle of Wits", "Boundless Realms", "Courtly Provocateur", "Diabolic Revelation", "Door to Nothingness", "Elderscale Wurm", "Faith's Reward", "Fungal Sprouting", "Gem of Becoming", "Hellion Crucible", "Jace's Phantasm", "Liliana of the Dark Realms", "Mark of Mutiny", "Mindclaw Shaman", "Mwonvuli Beast Tracker", "Nicol Bolas, Planeswalker", "Predatory Rampage", "Primal Clay", "Public Execution", "Quirion Dryad", "Ring of Evos Isle", "Ring of Kalonia", "Serra Avatar", "Shimian Specter", "Slumbering Dragon", "Spelltwine", "Switcheroo", "Timberpack Wolf", "Touch of the Eternal", "Void Stalker", "War Falcon", "Wit's End", "Worldfire"];
const EXTRA = ["Grizzly Bears", "Serra Angel", "Sol Ring", "Island", "Forest", "Swamp", "Mountain", "Plains", "Lightning Bolt", "Divination", "White Knight", "Savannah Lions", "Llanowar Elves"];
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
            reset();
            { for (let i = 0; i < 200; i++) lib(A, 'Forest'); put(A, 'Battle of Wits'); fire('upkeep'); await flush(); ok('Battle of Wits wins with 200 cards', G.over || B.out, [G.over, B.out]); }
            G.over = false; reset();
            { put(A, 'Forest'); put(A, 'Forest'); put(A, 'Forest'); await cast('Boundless Realms'); ok('Boundless Realms: up to as many basics as lands', A.bf.length === 6 && A.bf.slice(3).every(o => o.tapped), [A.bf.length]); }
            reset();
            { const cp = put(A, 'Courtly Provocateur'), bear = put(B, 'Grizzly Bears'); ok('two abilities', Rx(cp).acts.length === 2); await run(cp, 0, { o: bear }); ok('attacks this turn if able', bear.mustAttackTurn === G.turn); await run(cp, 1, { o: bear }); ok('blocks this turn if able', bear.m13MustBlock === G.turn); const mine = put(A, 'Grizzly Bears'); G.attackers = [mine.uid]; G.blocks = {}; G.defender = 1; fixMenace(); ok('and it is made to block', (G.blocks[mine.uid] || []).includes(bear.uid), G.blocks); }
            reset();
            { const r = hand(A, 'Diabolic Revelation'); pull(A.hand, r); r.xVal = 3; await resolveEffects(A, Rx(r).spell, null, r); ok('Diabolic Revelation fetches X cards', A.hand.length === 3, A.hand.length); }
            reset();
            { const d = put(A, 'Door to Nothingness'); ok('Door enters tapped', d.tapped, d.tapped); d.tapped = false; await run(d, 0, { p: B }); ok('the player loses the game', B.out || G.over, [B.out, G.over]); }
            G.over = false; reset();
            { A.life = 3; put(A, 'Elderscale Wurm'); await flush(); ok('Wurm sets life to 7', A.life === 7, A.life); damage(A, 5, B.bf[0] || put(B, 'Grizzly Bears')); ok('damage can\'t take you below 7', A.life === 7, A.life); }
            reset();
            { const bear = put(A, 'Grizzly Bears'); destroy(bear); await flush(); await cast("Faith's Reward"); ok('Faith\'s Reward brings back this turn\'s dead', !!onBf(bear.uid)); }
            reset();
            { put(A, 'Serra Angel'); await cast('Fungal Sprouting'); ok('Fungal Sprouting: one Saproling per greatest power', A.bf.filter(o => o.token).length === 4, A.bf.length); }
            reset();
            { lib(A, 'Island'); lib(A, 'Swamp'); lib(A, 'Mountain'); const g = put(A, 'Gem of Becoming'); await run(g, 0); ok('Gem of Becoming fetches the three', A.hand.length === 3, A.hand.map(o => o.card.name)); }
            reset();
            { const h = put(A, 'Hellion Crucible'), a = Rx(h).acts.find(x => x.m13Pressure); ok('not without two counters', !canActivate(A, h, a)); await resolveEffects(A, Rx(h).acts.find(x => x.effects[0].id === 'm13_pressure').effects, null, h); ok('a pressure counter', h.ctr.pressure === 1); await resolveEffects(A, Rx(h).acts.find(x => x.effects[0].id === 'm13_pressure').effects, null, h); await resolveEffects(A, a.effects, null, h); await flush(); ok('the Hellion', A.bf.some(o => o.token && pow(o) === 4 && has(o, 'haste'))); }
            reset();
            { const ph = put(A, "Jace's Phantasm"); ok('1/1 at first', pow(ph) === 1); for (let i = 0; i < 10; i++) gy(B, 'Forest'); ok('5/5 with ten cards in an opposing graveyard', pow(ph) === 5 && tou(ph) === 5, [pow(ph), tou(ph)]); }
            reset();
            { const l = put(A, 'Liliana of the Dark Realms'); put(A, 'Swamp'); put(A, 'Swamp'); const angel = put(B, 'Serra Angel'); const i = Rx(l).acts.findIndex(a => a.loyalty === -3); G.curMulti = { cmd: { m13_lili3: -1 } }; await run(l, i, { o: angel }); G.curMulti = null; ok('Liliana −3 shrinks by the Swamps', pow(angel) === 2 && tou(angel) === 2, [pow(angel), tou(angel)]); const j = Rx(l).acts.findIndex(a => a.loyalty === -6); await run(l, j); const sw = A.bf.find(o => /Swamp/.test(o.card.type)); ok('−6 makes Swamps tap for four black', manaOf(sw).n === 4, manaOf(sw)); }
            reset();
            { const angel = put(B, 'Serra Angel'); angel.tapped = true; await cast('Mark of Mutiny', { o: angel }); ok('Mark of Mutiny steals, untaps and grows it', angel.owner === 0 && !angel.tapped && angel.counters === 1 && has(angel, 'haste'), [angel.owner, angel.counters]); }
            reset();
            { hand(B, 'Divination'); const m = put(A, 'Mindclaw Shaman'); await resolveEffects(A, Rx(m).etb, { p: B }, m); await flush(); await runStack(); await flush(); ok('Mindclaw casts the opponent\'s sorcery', A.hand.length === 2 || B.gy.some(o => o.card.name === 'Divination'), [A.hand.length, B.gy.map(o => o.card.name)]); }
            reset();
            { lib(A, 'Forest'); lib(A, 'Serra Angel'); lib(A, 'Llanowar Elves'); const t = put(A, 'Mwonvuli Beast Tracker'); await flush(); ok('nothing qualifying: the library is only shuffled', A.library.length === 23 || A.library.length === 22); }
            reset();
            { const nb = put(A, 'Nicol Bolas, Planeswalker'), angel = put(B, 'Serra Angel'); const i = Rx(nb).acts.findIndex(a => a.loyalty === -2); await run(nb, i, { o: angel }); ok('Bolas −2 takes the creature for good', angel.owner === 0); hand(B, 'Forest'); hand(B, 'Forest'); put(B, 'Forest'); const j = Rx(nb).acts.findIndex(a => a.loyalty === -9); await run(nb, j, { p: B }); ok('−9: 7 damage, discards and sacrifices', B.life === 13 && !B.hand.length && !B.bf.length, [B.life, B.hand.length, B.bf.length]); }
            reset();
            { const bear = put(A, 'Grizzly Bears'), foe = put(B, 'Grizzly Bears'); await cast('Predatory Rampage'); ok('Rampage pumps yours and forces their blocks', pow(bear) === 5 && foe.m13MustBlock === G.turn, [pow(bear), foe.m13MustBlock]); }
            reset();
            { const clay = hand(A, 'Primal Clay'); pull(A.hand, clay); putOntoBattlefield(A, clay, false); await flush(); ok('Primal Clay has the shape it chose', (pow(clay) === 3 && tou(clay) === 3) || (pow(clay) === 1 && tou(clay) === 6 && has(clay, 'defender')), [pow(clay), tou(clay)]); }
            reset();
            { const a1 = put(B, 'Serra Angel'), a2 = put(B, 'Grizzly Bears'); await cast('Public Execution', { o: a1 }); ok('Public Execution destroys and shrinks the rest', !onBf(a1.uid) && pow(a2) === 0, pow(a2)); }
            reset();
            { const q = put(A, 'Quirion Dryad'); ok('counts white, blue, black and red spells', TRIG_FN.m13_dryad(q, { o: makeObj(C['Lightning Bolt'], 0) }) && !TRIG_FN.m13_dryad(q, { o: makeObj(C['Grizzly Bears'], 0) })); }
            reset();
            { const bear = put(A, 'Grizzly Bears'), r1 = put(A, 'Ring of Evos Isle'); r1.attachedTo = bear.uid; await run(r1, 0); ok('Ring of Evos Isle gives hexproof', has(bear, 'hexproof')); const r2 = put(A, 'Ring of Kalonia'); r2.attachedTo = bear.uid; fire('upkeep'); await flush(); ok('Ring of Kalonia: a counter on a green creature, none from the blue ring', bear.counters === 1, bear.counters); }
            reset();
            { A.life = 11; const s = put(A, 'Serra Avatar'); ok('Serra Avatar is as big as your life', pow(s) === 11 && tou(s) === 11, pow(s)); destroy(s); await flush(); ok('and shuffles back from the graveyard', A.library.includes(s) && !A.gy.includes(s)); }
            reset();
            { hand(B, 'Serra Angel'); gy(B, 'Serra Angel'); lib(B, 'Serra Angel'); const sp = put(A, 'Shimian Specter'); fire('hitPlayer', { src: sp, n: 2, hit: [B] }); await flush(); ok('Shimian Specter exiles all copies', !B.hand.length && !B.gy.length && !B.library.some(o => o.card.name === 'Serra Angel') && B.exile.length === 3, B.exile.length); }
            reset();
            { const d = put(A, 'Slumbering Dragon'); ok('Dragon sleeps', !canAttackWith(d)); putCounters(d, 5, A); ok('awake with five counters', canAttackWith(d)); }
            reset();
            { gy(A, 'Divination'); gy(B, 'Divination'); const s = hand(A, 'Spelltwine'); pull(A.hand, s); G.curMulti = { cmd: { m13_spelltwine: [A.gy[0], B.gy[0]] } }; await resolveEffects(A, Rx(s).spell, null, s); G.curMulti = null; await runStack(); await flush(); ok('Spelltwine copies and casts both', A.hand.length === 4 && s.exileAfter, [A.hand.length, s.exileAfter]); }
            reset();
            { const mine = put(A, 'Grizzly Bears'), theirs = put(B, 'Serra Angel'); G.curMulti = { cmd: { m13_switch: [theirs, mine] } }; await cast('Switcheroo'); G.curMulti = null; ok('Switcheroo swaps control', theirs.owner === 0 && mine.owner === 1, [theirs.owner, mine.owner]); }
            reset();
            { const w = put(A, 'Timberpack Wolf'), w2 = put(A, 'Timberpack Wolf'); ok('each Wolf counts the other', pow(w) === 3 && pow(w2) === 3, pow(w)); put(B, 'Timberpack Wolf'); ok('not the opponent\'s', pow(w) === 3); }
            reset();
            { A.life = 3; put(A, 'Grizzly Bears'); put(A, 'Forest'); put(A, 'Touch of the Eternal'); fire('upkeep'); await flush(); ok('Touch of the Eternal sets life to permanents', A.life === 3, A.life); put(A, 'Forest'); fire('upkeep'); await flush(); ok('and follows the board', A.life === 4, A.life); }
            reset();
            { const v = put(A, 'Void Stalker'), angel = put(B, 'Serra Angel'); await run(v, 0, { o: angel }); await flush(); ok('Void Stalker puts both into libraries', !onBf(v.uid) && !onBf(angel.uid) && A.library.includes(v) && B.library.includes(angel)); }
            reset();
            { const f = put(A, 'War Falcon'); ok('War Falcon needs a Knight or Soldier', !canAttackWith(f)); put(A, 'White Knight'); ok('with a Knight it attacks', canAttackWith(f)); }
            reset();
            { hand(B, 'Forest'); hand(B, 'Serra Angel'); await cast("Wit's End", { p: B }); ok("Wit's End empties the hand", !B.hand.length && B.gy.length === 2); }
            reset();
            { put(A, 'Grizzly Bears'); put(B, 'Serra Angel'); hand(A, 'Forest'); gy(B, 'Forest'); await cast('Worldfire'); ok('Worldfire: all exiled, life 1', !allPerms().length && !A.hand.length && !B.gy.length && A.life === 1 && B.life === 1, [allPerms().length, A.hand.length, B.gy.length, A.life, B.life]); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [CARDS, EXTRA]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('m13', results, []);
    writeOut('m13', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
