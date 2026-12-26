// Magic 2012 (2026-12-26): in-play checks for rules/m12.js and 15zz-m12.js.
'use strict';
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut } = require('../lib/harness');
const CARDS = ["Arbalest Elite", "Belltower Sphinx", "Bloodlord of Vaasgoth", "Brink of Disaster", "Call to the Grave", "Chandra, the Firebrand", "Circle of Flame", "Crown of Empires", "Crumbling Colossus", "Doubling Chant", "Gideon's Avenger", "Goblin Bangchuckers", "Goblin Grenade", "Guardians' Pledge", "Jace, Memory Adept", "Master Thief", "Mind Unbound", "Monomania", "Personal Sanctuary", "Reclaim", "Scepter of Empires", "Scrambleverse", "Skinshifter", "Smallpox", "Sorin Markov", "Sphinx of Uthuun", "Stave Off", "Stonehorn Dignitary", "Sundial of the Infinite", "Sutured Ghoul", "Throne of Empires", "Timely Reinforcements", "Turn to Frog", "Vengeful Pharaoh", "Visions of Beyond", "Zombie Infestation"];
const EXTRA = ["Grizzly Bears", "Serra Angel", "Sol Ring", "Island", "Forest", "Swamp", "Mountain", "Plains", "Goblin Guide", "Walking Corpse", "Lightning Bolt", "Shock", "Vampire Outcasts", "Scepter of Empires", "Crown of Empires", "Throne of Empires", "Flying Men", "Savannah Lions"];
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
            { const el = put(A, 'Arbalest Elite'), angel = put(B, 'Serra Angel'); G.attackers = [angel.uid]; await run(el, 0, { o: angel }); ok('Arbalest Elite: 3 damage, and it stays tapped down', angel.dmg === 3 && el.skipUntap, [angel.dmg, el.skipUntap]); }
            reset();
            { const sph = put(A, 'Belltower Sphinx'), angel = put(B, 'Serra Angel'); const n = B.library.length; damage(sph, 2, angel); await flush(); ok('Belltower Sphinx mills the damage source\'s controller', B.library.length === n - 2, [n, B.library.length]); }
            reset();
            { put(A, 'Bloodlord of Vaasgoth'); B.lostTurn = G.turn; const v = hand(A, 'Vampire Outcasts'); pull(A.hand, v); const bl = A.bf[0]; bl.m12Vamp = v; await resolveEffects(A, [{ t: 'cmd', id: 'm12_vampThirst' }], null, bl); ok('Bloodlord gives the Vampire spell bloodthirst 3', v.m12Bt === 3, v.m12Bt); ok('its trigger sees Vampire creature spells only', TRIG_FN.m12_vampCast(bl, { o: v }) && !TRIG_FN.m12_vampCast(bl, { o: makeObj(C['Grizzly Bears'], 0) })); }
            reset();
            { const bear = put(B, 'Grizzly Bears'), br = put(A, 'Brink of Disaster'); br.attachedTo = bear.uid; await flush(); ok('Brink: stays while untapped', !!onBf(bear.uid)); bear.tapped = true; await flush(); ok('Brink of Disaster destroys it when it becomes tapped', !onBf(bear.uid)); }
            reset();
            { put(A, 'Call to the Grave'); const bear = put(B, 'Grizzly Bears'), z = put(B, 'Walking Corpse'); G.active = 1; fire('upkeep'); await flush(); ok('Call to the Grave: the non-Zombie is sacrificed, the Zombie stays', !onBf(bear.uid) && !!onBf(z.uid)); ok('the Grave stays with creatures out', A.bf.length === 1); destroy(z); await flush(); fire('end'); await flush(); ok('it is sacrificed at an end step with no creatures', !A.bf.length, A.bf.map(o => o.card.name)); }
            reset();
            { const ch = put(A, 'Chandra, the Firebrand'); const acts = Rx(ch).acts; ok('Chandra has three abilities', acts.length === 3, acts.length); const i = acts.findIndex(a => a.loyalty === -2); await run(ch, i); ok('−2 arms the copy of the next instant or sorcery', A.nextCastCopies && A.nextCastCopies.turn === G.turn); }
            reset();
            { put(A, 'Circle of Flame'); const bear = put(B, 'Grizzly Bears'), angel = put(B, 'Serra Angel'); G.active = 1; G.attackers = [bear.uid, angel.uid]; fire('attacks', { list: [bear, angel] }); await flush(); ok('Circle of Flame: 1 damage to the nonflyer only', bear.dmg === 1 && angel.dmg === 0, [bear.dmg, angel.dmg]); }
            reset();
            { const cr = put(A, 'Crown of Empires'), bear = put(B, 'Grizzly Bears'); await run(cr, 0, { o: bear }); ok('Crown taps the creature', bear.tapped && bear.owner === 1); bear.tapped = false; put(A, 'Scepter of Empires'); put(A, 'Throne of Empires'); await run(cr, 0, { o: bear }); ok('with the set it steals instead', bear.owner === 0); }
            reset();
            { const sc = put(A, 'Scepter of Empires'); await run(sc, 0, { p: B }); ok('Scepter deals 1', B.life === 19); put(A, 'Crown of Empires'); put(A, 'Throne of Empires'); await run(sc, 0, { p: B }); ok('3 with the set', B.life === 16, B.life); const th = A.bf.find(o => o.card.name === 'Throne of Empires'); await run(th, 0); ok('Throne makes five Soldiers with the set', A.bf.filter(o => o.token).length === 5, A.bf.length); }
            reset();
            { const th = put(A, 'Throne of Empires'); await run(th, 0); ok('Throne makes one without it', A.bf.filter(o => o.token).length === 1); }
            reset();
            { const col = put(A, 'Crumbling Colossus'); G.attackers = [col.uid]; fire('attacks', { list: [col] }); await flush(); ok('Colossus is marked to be sacrificed at end of combat', col.sacEndCombat); }
            reset();
            { put(A, 'Grizzly Bears'); put(A, 'Grizzly Bears'); lib(A, 'Grizzly Bears'); lib(A, 'Grizzly Bears'); lib(A, 'Grizzly Bears'); await cast('Doubling Chant'); ok('Doubling Chant fetches one Bears for each', A.bf.filter(o => o.card.name === 'Grizzly Bears').length === 4, A.bf.length); }
            reset();
            { const av = put(A, "Gideon's Avenger"), bear = put(B, 'Grizzly Bears'), mine = put(A, 'Grizzly Bears'); await flush(); bear.tapped = true; await flush(); ok('Avenger: +1/+1 counter when an opponent\'s creature is tapped', av.counters === 1, av.counters); mine.tapped = true; await flush(); ok('but not yours', av.counters === 1); }
            reset();
            { const real = flipCoin; const g = put(A, 'Goblin Bangchuckers'), a = Rx(g).acts[0]; flipCoin = () => true; await run(g, 0, { p: B }); ok('Bangchuckers: winning deals 2 to the target', B.life === 18); flipCoin = () => false; await run(g, 0, { p: B }); flipCoin = real; ok('losing deals 2 to itself', !onBf(g.uid) && B.life === 18); }
            reset();
            { const gr = hand(A, 'Goblin Grenade'); ok('Grenade needs a Goblin to sacrifice', sacCandidates(A, gr, 'Goblin').length === 0); put(A, 'Goblin Guide'); ok('a Goblin can pay', sacCandidates(A, gr, 'Goblin').length === 1); }
            reset();
            { const w = put(A, 'Savannah Lions'), bear = put(A, 'Grizzly Bears'); await cast("Guardians' Pledge"); ok('Pledge pumps white creatures only', pow(w) === 4 && pow(bear) === 2, [pow(w), pow(bear)]); }
            reset();
            { for (let i = 0; i < 30; i++) lib(A, 'Forest'); const j = put(A, 'Jace, Memory Adept'); const i = Rx(j).acts.findIndex(a => a.loyalty === -7); B.library = []; for (let i = 0; i < 25; i++) lib(B, 'Forest'); G.curMulti = { cmd: { m12_jace7: [1] } }; await run(j, i); G.curMulti = null; ok('Jace −7 makes the chosen player draw twenty', B.hand.length === 20, B.hand.length); }
            reset();
            { const sol = put(B, 'Sol Ring'); const m = put(A, 'Master Thief'); await resolveEffects(A, Rx(m).etb, { o: sol }, m); await flush(); ok('Master Thief takes the artifact', sol.owner === 0); destroy(m); await flush(); ok('and gives it back when it leaves', sol.owner === 1, sol.owner); }
            reset();
            { const mu = put(A, 'Mind Unbound'); fire('upkeep'); await flush(); ok('Mind Unbound: first upkeep draws one', A.hand.length === 1); fire('upkeep'); await flush(); ok('then two', A.hand.length === 3, A.hand.length); }
            reset();
            { hand(B, 'Forest'); hand(B, 'Serra Angel'); hand(B, 'Grizzly Bears'); await cast('Monomania', { p: B }); ok('Monomania leaves one card', B.hand.length === 1 && B.gy.length === 2, B.hand.map(o => o.card.name)); }
            reset();
            { put(A, 'Personal Sanctuary'); G.active = 0; damage(A, 3, B.bf[0] || put(B, 'Grizzly Bears')); ok('Sanctuary prevents damage on your turn', A.life === 20); G.active = 1; damage(A, 3, B.bf[0]); ok('not on theirs', A.life === 17, A.life); }
            reset();
            { const bear = gy(A, 'Grizzly Bears'); await cast('Reclaim'); ok('Reclaim puts it on top of your library', A.library[A.library.length - 1] === bear); }
            reset();
            { for (let i = 0; i < 4; i++) { put(A, 'Grizzly Bears'); put(B, 'Serra Angel'); } const n = allPerms().length; await cast('Scrambleverse'); ok('Scrambleverse keeps every permanent on someone\'s side', allPerms().length === n); }
            reset();
            { const s = put(A, 'Skinshifter'); ok('one ability, once a turn', Rx(s).acts.length === 1 && Rx(s).acts[0].once); G.curMulti = { cmd: { m12_skin: 1 } }; await run(s, 0); G.curMulti = null; ok('Skinshifter becomes a 2/2 flying Bird', pow(s) === 2 && has(s, 'flying') && /Bird/.test(s.card.type) && !/Shaman/.test(s.card.type), [pow(s), s.card.type]); G.turn++; m12Unshape(s); ok('and goes back', pow(s) === 1 && /Shaman/.test(s.card.type)); }
            reset();
            { hand(A, 'Forest'); hand(B, 'Forest'); put(A, 'Grizzly Bears'); put(B, 'Grizzly Bears'); put(A, 'Forest'); put(B, 'Forest'); await cast('Smallpox'); ok('Smallpox: each loses a life, card, creature and land', [A, B].every(P => P.life === 19 && !P.hand.length && !P.bf.length), [A.bf.length, B.bf.length, A.life, B.life]); }
            reset();
            { const so = put(A, 'Sorin Markov'); const i = Rx(so).acts.findIndex(a => a.loyalty === -3); await run(so, i, { p: B }); ok('Sorin −3 sets life to 10', B.life === 10); }
            reset();
            { for (let i = 0; i < 5; i++) lib(A, 'Serra Angel'); const sp = put(A, 'Sphinx of Uthuun'); await flush(); ok('Sphinx: five revealed, one pile to hand, one to the graveyard', A.hand.length + A.gy.length === 5 && A.hand.length > 0 && A.gy.length > 0, [A.hand.length, A.gy.length]); }
            reset();
            { const bear = put(A, 'Grizzly Bears'); await cast('Stave Off', { o: bear }); ok('Stave Off grants protection from a color', bear.tkw.some(k => /^pro:[WUBRG]$/.test(k)), bear.tkw); }
            reset();
            { put(B, 'Grizzly Bears'); const st = put(A, 'Stonehorn Dignitary'); await flush(); ok('Stonehorn: the opponent skips their next combat', B.skip && B.skip.what === 'combat', B.skip); }
            reset();
            { const sun = put(A, 'Sundial of the Infinite'); ok('Sundial ends the turn only on your turn', Rx(sun).acts[0].onlyIf && canActivate(A, sun, Rx(sun).acts[0]) !== undefined); G.active = 1; A.pool = []; ok('not on the opponent\'s turn', !actTimingOk(A, Rx(sun).acts[0])); G.active = 0; }
            reset();
            { gy(A, 'Serra Angel'); gy(A, 'Grizzly Bears'); const sg = hand(A, 'Sutured Ghoul'); pull(A.hand, sg); putOntoBattlefield(A, sg, false); await flush(); ok('Sutured Ghoul adds up the exiled creatures', pow(sg) === 6 && tou(sg) === 6 && !A.gy.length, [pow(sg), tou(sg)]); }
            reset();
            { A.life = 10; put(B, 'Grizzly Bears'); await cast('Timely Reinforcements'); ok('Timely Reinforcements: 6 life and three Soldiers', A.life === 16 && A.bf.filter(o => o.token).length === 3, [A.life, A.bf.length]); }
            reset();
            { const angel = put(B, 'Serra Angel'); await cast('Turn to Frog', { o: angel }); ok('Turn to Frog: 1/1 Frog, no abilities', pow(angel) === 1 && tou(angel) === 1 && lostAbilities(angel) && !has(angel, 'flying') && /Frog/.test(angel.card.type), [pow(angel), angel.card.type]); }
            reset();
            { const bear = put(B, 'Grizzly Bears'), ph = gy(A, 'Vengeful Pharaoh'); G.active = 1; G.attackers = [bear.uid]; G.inCombatDamage = true; damage(A, 2, bear); G.inCombatDamage = false; await flush(); ok('Pharaoh destroys the attacker', !onBf(bear.uid)); ok('and goes on top of its owner\'s library', A.library[A.library.length - 1] === ph); }
            reset();
            { await cast('Visions of Beyond'); ok('Visions draws one', A.hand.length === 1); for (let i = 0; i < 20; i++) gy(B, 'Forest'); await cast('Visions of Beyond'); ok('three with a graveyard of twenty', A.hand.length === 4, A.hand.length); }
            reset();
            { const zi = put(A, 'Zombie Infestation'), a = Rx(zi).acts[0]; hand(A, 'Forest'); ok('Infestation needs two cards', !canActivate(A, zi, a)); hand(A, 'Forest'); await activate(A, zi, a); await runStack(); await flush(); ok('discards two for a Zombie', !A.hand.length && A.bf.some(o => o.token), [A.hand.length, A.bf.map(o => o.card.name)]); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [CARDS, EXTRA]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('m12', results, []);
    writeOut('m12', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
