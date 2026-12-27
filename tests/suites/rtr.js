// Return to Ravnica (2026-12-26): in-play checks for rules/rtr.js and 15zz-rtr.js.
'use strict';
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut } = require('../lib/harness');
const CARDS = ["Angel of Serenity", "Ash Zealot", "Assassin's Strike", "Avenging Arrow", "Azor's Elocutors", "Chemister's Trick", "Civic Saber", "Conjured Currency", "Counterflux", "Cryptborn Horror", "Dark Revenant", "Deathrite Shaman", "Desecration Demon", "Detention Sphere", "Doorkeeper", "Dryad Militant", "Firemind's Foresight", "Guild Feud", "Hellhole Flailer", "Horncaller's Chant", "Izzet Staticaster", "Jarad's Orders", "Lotleth Troll", "Mercurial Chemister", "Nivmagus Elemental", "Oak Street Innkeeper", "Ogre Jailbreaker", "Palisade Giant", "Psychic Spiral", "Rix Maadi Guildmage", "Search the City", "Shrieking Affliction", "Skull Rend", "Skymark Roc", "Slaughter Games", "Soul Tithe", "Sphinx of the Chimes", "Street Spasm", "Street Sweeper", "Tavern Swindler", "Volatile Rig", "Vraska the Unseen"];
const EXTRA = ["Grizzly Bears", "Serra Angel", "Sol Ring", "Island", "Forest", "Swamp", "Mountain", "Plains", "Lightning Bolt", "Divination", "White Knight", "Savannah Lions", "Llanowar Elves", "Negate", "Simic Guildgate", "Pacifism"];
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
            const fx = (o, ev) => Rx(o).trig.find(x => x.ev === ev).effects;
            const trig = async (o, ev, t, P) => { await resolveEffects(P || G.players[o.owner], fx(o, ev), t || null, o); await flush(); };
            const actId = (o, id) => actsOf(o).find(a => a.effects.some(e => e.id === id));
            { const an = put(A, 'Angel of Serenity'); await flush(); const bear = put(B, 'Grizzly Bears'), dead = gy(A, 'Serra Angel'); G.curMulti = { cmd: { rtr_serenity: [bear, dead] } }; await resolveEffects(A, Rx(an).etb, null, an); G.curMulti = null; await flush(); ok('Serenity exiles from battlefield and graveyard', B.exile.includes(bear) && A.exile.includes(dead), [B.exile.length, A.exile.length]); destroy(an); await flush(); await runStack(); await flush(); ok('and returns them to hand when it leaves', B.hand.includes(bear) && A.hand.includes(dead), [B.hand.length, A.hand.length]); }
            reset();
            { const z = put(A, 'Ash Zealot'); const s = makeObj(C['Divination'], 1); s.sx_castZone = 'gy'; ok('Zealot counts graveyard casts only', TRIG_FN.rtr_fromGy(z, { o: s }) && !TRIG_FN.rtr_fromGy(z, { o: makeObj(C['Divination'], 1) })); G.ctxRaw = { P: B }; await CMD.rtr_zealot(A, {}, null, z); G.ctxRaw = null; ok('3 damage', B.life === 17, B.life); }
            reset();
            { const bear = put(B, 'Grizzly Bears'); hand(B, 'Forest'); await cast("Assassin's Strike", { o: bear }); ok("Strike destroys and makes them discard", !onBf(bear.uid) && !B.hand.length, [B.hand.length]); }
            reset();
            { const a1 = put(B, 'Serra Angel'), a2 = put(B, 'Grizzly Bears'); damage(A, 2, a2); const e = Rx(hand(A, 'Avenging Arrow')).spell[0]; const v = validTargets(A, e, A.hand[0]); ok('Arrow only hits a creature that dealt damage', v.length === 1 && v[0].o === a2, v.map(x => x.o.card.name)); }
            reset();
            { const az = put(A, "Azor's Elocutors"); await trig(az, 'upkeep'); ok('a filibuster counter', az.ctr.filibuster === 1); damage(A, 1, put(B, 'Grizzly Bears')); await flush(); await runStack(); await flush(); ok('damage removes one', az.ctr.filibuster === 0, az.ctr.filibuster); az.ctr.filibuster = 4; await trig(az, 'upkeep'); ok('five wins', G.over || B.out, [G.over, B.out]); }
            G.over = false; reset();
            { const b1 = put(B, 'Serra Angel'), b2 = put(B, 'Grizzly Bears'), mine = put(A, 'Grizzly Bears'); await cast("Chemister's Trick", { o: b1 }); ok('Trick shrinks one and makes it attack', pow(b1) === 2 && b1.mustAttackTurn === G.turn && pow(b2) === 2, [pow(b1)]); const r = Rx(hand(A, "Chemister's Trick")); ok('overload is read', !!r.overload); await resolveEffects(A, r.overload.spell, null, A.hand[0]); ok('overload hits each of theirs', pow(b1) === 0 && pow(b2) === 0 && pow(mine) === 2, [pow(b1), pow(b2)]); }
            reset();
            { const c = put(A, 'Grizzly Bears'), s = put(A, 'Civic Saber'), an = put(A, 'Serra Angel'); s.attachedTo = an.uid; attVer++; ok('Saber: +1/+0 per color', pow(an) === 5, pow(an)); }
            reset();
            { const cc = put(A, 'Conjured Currency'); await flush(); const angel = put(B, 'Serra Angel'); G.curMulti = { cmd: { rtr_currency: angel } }; await trig(cc, 'upkeep'); G.curMulti = null; ok('Currency is exchanged', angel.owner === 0 && cc.owner === 1, [angel.owner, cc.owner]); }
            reset();
            { const s1 = makeObj(C['Divination'], 1); G.stack.push({ id: stackSeq++, kind: 'spell', o: s1, P: B, name: 'Divination' }); await cast('Counterflux', { item: G.stack[0] }); ok('Counterflux counters', !G.stack.length && B.gy.includes(s1)); const s2 = makeObj(C['Divination'], 1), s3 = makeObj(C['Negate'], 1); [s2, s3].forEach(x => G.stack.push({ id: stackSeq++, kind: 'spell', o: x, P: B, name: x.card.name })); const cf = hand(A, 'Counterflux'); await resolveEffects(A, Rx(cf).overload.spell, null, cf); ok('overload counters each of theirs', !G.stack.length); ok('and it cannot be countered', Rx(cf).uncounterable); }
            reset();
            { damage(B, 3, put(A, 'Grizzly Bears')); const c = hand(A, 'Cryptborn Horror'); pull(A.hand, c); ok('Horror counts life lost', countFn('rtrLost')(c) === 3, countFn('rtrLost')(c)); }
            reset();
            { const d = put(A, 'Dark Revenant'); destroy(d); await flush(); await runStack(); await flush(); ok('Revenant goes on top', A.library[A.library.length - 1] === d); }
            reset();
            { const sh = put(A, 'Deathrite Shaman'), l = gy(B, 'Forest'), s = gy(B, 'Divination'), c = gy(A, 'Serra Angel'); const run1 = async (id, card) => { G.curMulti = { cmd: { [id]: card } }; await resolveEffects(A, actId(sh, id).effects, null, sh); G.curMulti = null; await flush(); }; await run1('rtr_shamanLand', l); ok('exiles a land for mana', B.exile.includes(l) && A.pool.length === 1, A.pool); await run1('rtr_shamanSpell', s); ok('spell: each opponent loses 2', B.life === 18 && B.exile.includes(s), B.life); await run1('rtr_shamanCreature', c); ok('creature: gain 2', A.life === 22, A.life); await run1('rtr_shamanCreature', c); ok('nothing if the target is gone', A.life === 22, A.life); }
            reset();
            { const d = put(A, 'Desecration Demon'); put(B, 'Llanowar Elves'); A.life = 20; B.life = 20; await trig(d, 'combat'); ok('Demon: an opponent sacrifices to tap it', d.tapped && d.counters === 1 && !B.bf.length, [d.tapped, d.counters, B.bf.length]); }
            reset();
            { const sp = put(A, 'Detention Sphere'); await flush(); const b1 = put(B, 'Grizzly Bears'), b2 = put(B, 'Grizzly Bears'), an = put(B, 'Serra Angel'); G.curMulti = { cmd: { rtr_sphere: b1 } }; await resolveEffects(A, Rx(sp).etb, null, sp); G.curMulti = null; await flush(); ok('Sphere takes every copy', !onBf(b1.uid) && !onBf(b2.uid) && onBf(an.uid)); destroy(sp); await flush(); await runStack(); await flush(); ok('and gives them back', !!onBf(b1.uid) && !!onBf(b2.uid)); }
            reset();
            { const dk = put(A, 'Doorkeeper'); await run(dk, 0, { p: B }); ok('Doorkeeper mills per defender', B.gy.length === 1, B.gy.length); }
            reset();
            { put(A, 'Dryad Militant'); await flush(); const d = hand(B, 'Divination'); pull(B.hand, d); B.gy.push(d); ok('Militant exiles instants and sorceries', B.exile.includes(d) && !B.gy.includes(d)); const f = hand(B, 'Forest'); pull(B.hand, f); B.gy.push(f); ok('but not lands', B.gy.includes(f)); }
            reset();
            { A.library.push(makeObj(C['Negate'], 0), makeObj(C['Lightning Bolt'], 0)); await cast("Firemind's Foresight"); ok('Foresight finds MV 2 and 1', A.hand.length === 2, A.hand.map(o => o.card.name)); }
            reset();
            { const gf = put(A, 'Guild Feud'); lib(A, 'Serra Angel'); lib(B, 'Grizzly Bears'); await trig(gf, 'upkeep', { p: B }); ok('Feud puts both and they fight', A.bf.some(o => o.card.name === 'Serra Angel') && !B.bf.some(o => o.card.name === 'Grizzly Bears'), [A.bf.map(o => o.card.name), B.bf.length]); }
            reset();
            { const h1 = put(A, 'Hellhole Flailer'); const a = actId(h1, 'rtr_flail'); dieOrLeave(h1, 'gy'); await resolveEffects(A, a.effects, { p: B }, h1); ok('Flailer deals its power', B.life === 17, B.life); }
            reset();
            { await cast("Horncaller's Chant"); ok('Rhino then populate', A.bf.filter(o => o.token && pow(o) === 4).length === 2, A.bf.length); }
            reset();
            { const st = put(A, 'Izzet Staticaster'), b1 = put(B, 'Llanowar Elves'), b2 = put(B, 'Llanowar Elves'), an = put(B, 'Serra Angel'); await run(st, 0, { o: b1 }); ok('Staticaster hits every copy', !onBf(b1.uid) && !onBf(b2.uid) && an.dmg === 0); }
            reset();
            { lib(A, 'Serra Angel'); lib(A, 'Grizzly Bears'); await cast("Jarad's Orders"); ok("Jarad's: one to hand, one to graveyard", A.hand.length === 1 && A.gy.filter(c => /Creature/.test(c.card.type)).length === 1, [A.hand.length, A.gy.length]); }
            reset();
            { const lt = put(A, 'Lotleth Troll'), a = actsOf(lt).find(x => x.rtrDiscardCreature); ok('needs a creature card', !canActivate(A, lt, a)); hand(A, 'Grizzly Bears'); G.priority = 0; await activate(A, lt, a); await runStack(); await flush(); ok('discard for a counter', lt.counters === 1 && !A.hand.length, [lt.counters]); }
            reset();
            { const mc = put(A, 'Mercurial Chemister'), a = actsOf(mc).find(x => x.rtrDiscardMv), an = put(B, 'Serra Angel'); hand(A, 'Serra Angel'); for (let i = 0; i < 2; i++) put(A, 'Mountain'); G.priority = 0; await activate(A, mc, a, { o: an }); await runStack(); await flush(); ok('Chemister deals the mana value', !onBf(an.uid), [an.dmg, A.hand.length]); }
            reset();
            { const nv = put(A, 'Nivmagus Elemental'), a = actsOf(nv).find(x => x.rtrExileSpell); ok('needs a spell of yours', !canActivate(A, nv, a)); const s = makeObj(C['Divination'], 0); G.stack.push({ id: stackSeq++, kind: 'spell', o: s, P: A, name: 'Divination', effects: [] }); G.priority = 0; await activate(A, nv, a); await runStack(); await flush(); ok('exiles it for two counters', nv.counters === 2 && A.exile.includes(s), [nv.counters, A.exile.length]); }
            reset();
            { put(A, 'Oak Street Innkeeper'); const bear = put(A, 'Grizzly Bears'); bear.tapped = true; G.active = 1; ok('hexproof when tapped on their turn', has(bear, 'hexproof')); G.active = 0; ok('not on yours', !has(bear, 'hexproof')); }
            reset();
            { const og = put(A, 'Ogre Jailbreaker'); ok('cannot attack without a Gate', !canAttackWith(og)); put(A, 'Simic Guildgate'); ok('can with a Gate', canAttackWith(og)); ok('still has defender', has(og, 'defender')); }
            reset();
            { const pg = put(A, 'Palisade Giant'), bear = put(A, 'Grizzly Bears'); damage(A, 3, put(B, 'Serra Angel')); damage(bear, 2, B.bf[0]); ok('Giant takes it all', A.life === 20 && bear.dmg === 0 && pg.dmg === 5, [A.life, bear.dmg, pg.dmg]); }
            reset();
            { gy(A, 'Forest'); gy(A, 'Forest'); gy(A, 'Forest'); await cast('Psychic Spiral', { p: B }); ok('Spiral mills as many as shuffled', !A.gy.length && B.gy.length === 3, [A.gy.length, B.gy.length]); }
            reset();
            { const rx = put(A, 'Rix Maadi Guildmage'), a = actId(rx, 'rtr_guildmage'); ok('no target until life is lost', !validTargets(A, a.effects[0], rx).length); damage(B, 1, rx); const v = validTargets(A, a.effects[0], rx); ok('then the player who lost life', v.length === 1 && v[0].p === B, v.length); await resolveEffects(A, a.effects, v[0], rx); ok('loses 1 more', B.life === 18, B.life); }
            reset();
            { const sc = put(A, 'Search the City'); lib(A, 'Serra Angel'); await flush(); ok('Search the City exiles five', A.exile.length === 5, A.exile.length); ok('and remembers them', rtrCityCards(sc).length === 5, rtrCityCards(sc).length); }
            reset();
            { const sa = put(A, 'Shrieking Affliction'); G.active = 1; await trig(sa, 'upkeep', null, A); ok('Affliction: 3 life', B.life === 17, B.life); G.active = 0; }
            reset();
            { hand(B, 'Forest'); hand(B, 'Forest'); hand(B, 'Forest'); await cast('Skull Rend'); ok('Skull Rend: 2 damage and two discards', B.life === 18 && B.hand.length === 1, [B.life, B.hand.length]); }
            reset();
            { const roc = put(A, 'Skymark Roc'), elf = put(B, 'Llanowar Elves'); G.defender = 1; G.attackers = [roc.uid]; G.curMulti = { cmd: { rtr_roc: elf } }; await trig(roc, 'attacks'); G.curMulti = null; ok('Roc bounces a small defender', B.hand.includes(elf)); G.attackers = []; }
            reset();
            { gy(B, 'Serra Angel'); hand(B, 'Serra Angel'); lib(B, 'Serra Angel'); await cast('Slaughter Games', { p: B }); ok('Slaughter Games takes every copy', B.exile.filter(c => c.card.name === 'Serra Angel').length === 3, B.exile.length); }
            reset();
            { const bear = put(B, 'Grizzly Bears'), st = put(A, 'Soul Tithe'); st.attachedTo = bear.uid; attVer++; G.active = 1; await trig(st, 'upkeep', null, A); ok('Soul Tithe: unpaid is sacrificed', !onBf(bear.uid)); G.active = 0; }
            reset();
            { const sx = put(A, 'Sphinx of the Chimes'), a = actsOf(sx).find(x => x.rtrDiscardPair); hand(A, 'Serra Angel'); ok('needs a pair', !canActivate(A, sx, a)); hand(A, 'Serra Angel'); G.priority = 0; await activate(A, sx, a); await runStack(); await flush(); ok('discard a pair, draw four', A.hand.length === 4, A.hand.length); }
            reset();
            { const x = hand(A, 'Street Spasm'), bear = put(B, 'Grizzly Bears'), an = put(B, 'Serra Angel'); x.xVal = 3; const r = Rx(x); ok('overload read with XX', r.overload && r.overload.cost.xn === 2, r.overload && r.overload.cost); await resolveEffects(A, r.overload.spell, null, x); await flush(); ok('hits each non-flier of theirs', !onBf(bear.uid) && !!onBf(an.uid) && an.dmg === 0); }
            reset();
            { const sw = put(A, 'Street Sweeper'), land = put(B, 'Forest'), aura = put(B, 'Pacifism'); aura.attachedTo = land.uid; attVer++; G.curMulti = { cmd: { rtr_sweeper: land } }; await trig(sw, 'attacks'); G.curMulti = null; ok('Sweeper destroys the Auras', !onBf(aura.uid) && !!onBf(land.uid)); }
            reset();
            { const tv = put(A, 'Tavern Swindler'), a = actId(tv, 'rtr_swindle'); ok('costs 3 life', a.cost.life === 3); for (let i = 0; i < 12; i++) await resolveEffects(A, a.effects, null, tv); ok('wins are 6 life each', A.life > 20 && (A.life - 20) % 6 === 0, A.life); }
            reset();
            { const bear = put(B, 'Grizzly Bears'); let boom = false; for (let i = 0; i < 20 && !boom; i++) { const v2 = put(A, 'Volatile Rig'); destroy(v2); await flush(); await runStack(); await flush(); boom = A.life < 20; } ok('Rig explodes on a lost flip: 4 to everything', boom && A.life === 16 && B.life === 16 && !onBf(bear.uid), [A.life, B.life]); }
            reset();
            { const vk = put(A, 'Vraska the Unseen'); vk.ctr.loyalty = 5; const i = Rx(vk).acts.findIndex(a => a.loyalty === 1); ok('three loyalty abilities', Rx(vk).acts.length === 3); await run(vk, i); const an = put(B, 'Serra Angel'); G.inCombatDamage = true; damage(vk, 2, an); G.inCombatDamage = false; await flush(); await runStack(); await flush(); ok('+1: the attacker is destroyed', !onBf(an.uid)); const j = Rx(vk).acts.findIndex(a => a.loyalty === -7); await run(vk, j); const tok = A.bf.filter(o => o.token); ok('three Assassins', tok.length === 3, tok.length); G.inCombatDamage = true; damage(B, 1, tok[0]); G.inCombatDamage = false; fire('hitPlayer', { src: tok[0], P: B, n: 1 }); await flush(); await runStack(); await flush(); ok('an Assassin hit wins', B.out || G.over, [B.out, G.over]); }
            G.over = false; reset();
            { const rm = [['Rix Maadi Guildmage', 2], ['Lotleth Troll', 2]]; rm.forEach(([n, k]) => { const o = put(A, n); ok(n + ' has its abilities', actsOf(o).length >= k, actsOf(o).length); }); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [CARDS, EXTRA]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('rtr', results, []);
    writeOut('m13', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
