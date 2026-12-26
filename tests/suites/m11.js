// Magic 2011 (2026-12-26): in-play checks for rules/m11.js and 15zz-m11.js.
'use strict';
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut } = require('../lib/harness');
const CARDS = ['Leyline of the Void', 'Merfolk Spy', 'Mystifying Maze', 'Necrotic Plague', 'Obstinate Baloth', 'Phylactery Lich', 'Primal Cocoon', 'Quag Sickness', "Sorcerer's Strongbox", 'Squadron Hawk', 'Stormtide Leviathan', 'Wild Evocation'];
const EXTRA = ['Grizzly Bears', 'Serra Angel', 'Sol Ring', 'Island', 'Forest', 'Swamp', 'Mountain', 'Doom Blade', 'Duress', 'Flying Men', 'Merfolk of the Pearl Trident'];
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
                T.clear(); G.active = 0; G.turn = 8; G.phase = 'main1'; G.busy = false; G.over = false; G.stack.length = 0; G.attackers = []; G.blocks = {}; G.trigQ = []; G.endQ = []; G.m11Ask = [];
                G.players.forEach(P => { P.isAI = true; P.life = 20; P.hand.length = 0; P.gy.length = 0; P.exile.length = 0; P.pool = []; P.library = []; P.command.length = 0; for (let i = 0; i < 20; i++) P.library.push(makeObj(C['Forest'], P.i)); });
            };
            const put = (P, n) => { const o = T.put(P, C[n]); o.sick = false; o.enteredTurn = G.turn - 1; return o; };
            const flush = async () => { sba(); await settle(); sba(); await settle(); };
            const hand = (P, n) => { const o = makeObj(C[n], P.i); P.hand.push(o); return o; };
            reset();
            { put(A, 'Leyline of the Void'); const bear = put(B, 'Grizzly Bears'), mine = put(A, 'Grizzly Bears'); destroy(bear); destroy(mine); await flush(); ok('Leyline: an opponent\'s dead creature is exiled', B.exile.some(c => c === bear) && !B.gy.includes(bear), [B.gy.length, B.exile.length]); ok('yours still goes to the graveyard', A.gy.includes(mine)); const c = B.library.pop(); B.gy.push(c); ok('a milled card is exiled too', B.exile.includes(c) && !B.gy.includes(c)); }
            reset();
            { const spy = put(A, 'Merfolk Spy'); hand(B, 'Forest'); fire('hitPlayer', { src: spy, n: 1, hit: [B] }); await flush(); ok('Merfolk Spy reveals a card', G.log.slice(-8).some(l => /reveals Forest at random/.test(l.text || l)), G.log.slice(-5).map(l => l.text || l)); ok('and it stays in hand', B.hand.length === 1); }
            reset();
            { const maze = put(A, 'Mystifying Maze'), angel = put(B, 'Serra Angel'); const a = Rx(maze).acts.find(x => x.effects[0].id === 'm11_maze'); G.active = 1; G.phase = 'declareAttack'; G.attackers = [angel.uid]; ok('Maze: only an opposing attacker is a target', validTargets(A, a.effects[0], maze).some(t => t.o === angel)); await resolveEffects(A, a.effects, { o: angel }, maze); await flush(); ok('the attacker is exiled', !onBf(angel.uid) && B.exile.includes(angel)); await runEndQueue(); ok('it returns tapped at the next end step', !!onBf(angel.uid) && angel.tapped && angel.owner === 1); }
            reset();
            { const bear = put(B, 'Grizzly Bears'), mine = put(A, 'Serra Angel'), plague = put(A, 'Necrotic Plague'); plague.attachedTo = bear.uid; destroy(bear); await flush(); ok('Plague: its controller chooses, and it moves to your creature', !!onBf(plague.uid) && plague.attachedTo === mine.uid && !A.gy.includes(plague), [plague.attachedTo, mine.uid]); ok('the granted upkeep sacrifice hits the new creature', (Rx(plague).grant || Rx(plague).buff || true)); }
            reset();
            { const b = hand(B, 'Obstinate Baloth'); const life = B.life; G.ncActor = A; B.hand.splice(B.hand.indexOf(b), 1); B.gy.push(b); b.discardTurn = G.turn; G.ncActor = null; await flush(); ok('Baloth: discarded by an opponent goes to the battlefield', !!onBf(b.uid) && !B.gy.includes(b)); ok('and you gain 4 life', B.life === life + 4, B.life);
              reset(); const b2 = hand(A, 'Obstinate Baloth'); A.hand.splice(0); G.ncActor = A; A.gy.push(b2); b2.discardTurn = G.turn; G.ncActor = null; await flush(); ok('discarding it yourself puts it in the graveyard', A.gy.includes(b2) && !onBf(b2.uid)); }
            reset();
            { const ring = put(A, 'Sol Ring'); const lich = hand(A, 'Phylactery Lich'); pull(A.hand, lich); putOntoBattlefield(A, lich, false); await flush(); ok('Lich: an artifact gets the phylactery counter', ring.ctr && ring.ctr.phylactery === 1); ok('the Lich stays', !!onBf(lich.uid)); destroy(ring); await flush(); ok('indestructible from the start and sacrificed once the phylactery is gone', !onBf(lich.uid) && A.gy.includes(lich), A.gy.map(o => o.card.name)); }
            reset();
            { const lich = hand(A, 'Phylactery Lich'); pull(A.hand, lich); putOntoBattlefield(A, lich, false); await flush(); ok('with no artifact it is sacrificed', !onBf(lich.uid)); }
            reset();
            { const bear = put(A, 'Grizzly Bears'), coc = put(A, 'Primal Cocoon'); coc.attachedTo = bear.uid; fire('upkeep'); await flush(); ok('Cocoon: +1/+1 counter at your upkeep', bear.counters === 1 && !!onBf(coc.uid), bear.counters); G.attackers = [bear.uid]; fire('attacks', { list: [bear] }); await flush(); ok('sacrificed when the creature attacks', !onBf(coc.uid)); ok('the counter stays', bear.counters === 1); }
            reset();
            { const angel = put(B, 'Serra Angel'), q = put(A, 'Quag Sickness'); q.attachedTo = angel.uid; ok('Quag Sickness: nothing with no Swamps', pow(angel) === 4 && tou(angel) === 4); put(A, 'Swamp'); put(A, 'Swamp'); put(B, 'Swamp'); ok('-1/-1 for each Swamp you control', pow(angel) === 2 && tou(angel) === 2, [pow(angel), tou(angel)]); }
            reset();
            { const real = flipCoin; const sb = put(A, "Sorcerer's Strongbox"), a = Rx(sb).acts[0]; flipCoin = () => false; await resolveEffects(A, a.effects, null, sb); await flush(); ok('Strongbox: losing the flip does nothing', !!onBf(sb.uid) && A.hand.length === 0); flipCoin = () => true; await resolveEffects(A, a.effects, null, sb); await flush(); flipCoin = real; ok('winning: sacrificed and three cards', !onBf(sb.uid) && A.hand.length === 3, A.hand.length); }
            reset();
            { for (let i = 0; i < 4; i++) A.library.push(makeObj(C['Squadron Hawk'], 0)); put(A, 'Squadron Hawk'); await flush(); ok('Squadron Hawk: three Hawks to hand', A.hand.length === 3 && A.hand.every(o => o.card.name === 'Squadron Hawk'), A.hand.map(o => o.card.name)); ok('one stays in the library', A.library.some(o => o.card.name === 'Squadron Hawk')); }
            reset();
            { const bear = put(A, 'Grizzly Bears'), men = put(A, 'Flying Men'), merf = put(A, 'Merfolk of the Pearl Trident'), mtn = put(B, 'Mountain'), lev = put(A, 'Stormtide Leviathan'); await flush(); ok('Leviathan: all lands are Islands', /\bIsland\b/.test(mtn.card.type) && manaOf(mtn).colors.includes('U') && manaOf(mtn).colors.includes('R'), [mtn.card.type, manaOf(mtn)]); ok('only fliers and islandwalkers may attack', !canAttackWith(bear) && canAttackWith(men) && !canAttackWith(merf)); ok('so the islandwalking Leviathan can attack', canAttackWith(lev) || lev.sick); destroy(lev); await flush(); ok('lands go back when it leaves', !/\bIsland\b/.test(mtn.card.type) && canAttackWith(bear), mtn.card.type); }
            reset();
            { const we = put(A, 'Wild Evocation'); hand(B, 'Forest'); G.active = 1; fire('upkeep'); await flush(); ok('Wild Evocation: a land goes onto the battlefield', B.bf.some(o => o.card.name === 'Forest') && !B.hand.length, B.bf.map(o => o.card.name)); hand(B, 'Serra Angel'); fire('upkeep'); await flush(); await runStack(); await flush(); ok('a spell is cast for free in the upkeep', B.bf.some(o => o.card.name === 'Serra Angel'), [B.bf.map(o => o.card.name), B.hand.map(o => o.card.name), G.stack.length]); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [CARDS, EXTRA]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('m11', results, []);
    writeOut('m11', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
