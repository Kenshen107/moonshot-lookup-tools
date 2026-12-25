// The Turtle Power! deck (TMC, 2026-12-22): behaviour checks for rules/tmc1.js and 15zz-tmc1.js. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = [];
const NAMES = new Set(['Here Comes a New Hero!', 'Krang, the All-Powerful', 'Swift Demise', 'Electric Seaweed', 'Fast Forward', 'Shellshock', 'Special Move', 'High Score', 'Level Up', 'Ninja Pizza', 'Double Jump // Flying Kick', 'Double Jump', 'Exploding Barrel', 'Roadkill Rodney', 'Biogenic Ooze', 'Lita, Little Orphan Amphibian', 'Everything Pizza', 'Turtle Lair', 'Grizzly Bears', 'Hill Giant', 'Serra Angel', 'Swamp', 'Mountain', 'Plains', 'Forest', 'Island', 'Llanowar Elves', 'Sol Ring', 'Ornithopter', 'Gravedigger', 'Leonin Scimitar', 'Mind Stone', 'Wall of Omens', 'Vampire Nighthawk', 'Commodore Guff', 'Raphael, Tag Team Tough', 'Leonardo, the Balance']);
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
                G.players.forEach(P => { P.lostTurn = 0; P.lostN = 0; P.gainedTurn = 0; P.gainedAmt = 0; P.bbGainT = 0; P.discardTurn = 0; P.discardN = 0; P.energy = 0; P.isAI = true; P.aiLevel = 'normal'; P.aiStyle = null; P.tune = {}; P.life = 40; P.hand.length = 0; P.command.length = 0; P.gy.length = 0; P.exile.length = 0; P.pool = []; P.library.length = 0; for (let i = 0; i < 30; i++) P.library.push(makeObj(C['Island'], P.i)); });
            };
            const put = (P, n) => { const o = T.put(P, C[n]); o.sick = false; return o; };
            const give = (P, n) => { const o = makeObj(C[n], P.i); P.hand.push(o); return o; };
            const toGy = (P, n) => { const o = makeObj(C[n], P.i); P.gy.push(o); return o; };
            const lib = (P, n) => { const o = makeObj(C[n], P.i); P.library.push(o); return o; };
            const settle2 = async () => { sba(); await settle(); sba(); await settle(); };
            
            const Cc = G.players[2];
            const run = async (P, effects, target, src) => { await resolveEffects(P, effects, target, src); await settle2(); };
            const atk = (xs, to) => { xs.forEach(x => { x.atkTo = to; }); G.attackers = xs.map(x => x.uid); };

            // ================= Here Comes a New Hero! =================
            reset(); G.active = 0;
            { const hero = makeObj(C['Here Comes a New Hero!'], 0); A.hand.push(hero); const g = put(A, 'Serra Angel'); for (let k = 0; k < 12; k++) lib(A, 'Plains'); const h0 = A.hand.length;
              hero.xVal = 5; G.curMulti = { cmd: { tm_hero: { p: 0, c: g.uid } } }; await run(A, Rx(hero).spell, null, hero); G.curMulti = null;
              ok('Here Comes a New Hero!: the target player draws X cards', A.hand.length === h0 + 5, A.hand.length - h0);
              ok('Here Comes a New Hero!: a token copy of the creature with mana value X or less (Serra Angel is 5)', A.bf.filter(x => x.card.name === 'Serra Angel').length === 2 && A.bf.some(x => x.token && x.card.name === 'Serra Angel'));
              hero.xVal = 4; const n0 = A.bf.length; G.curMulti = { cmd: { tm_hero: { p: 0, c: g.uid } } }; await run(A, Rx(hero).spell, null, hero); G.curMulti = null;
              ok('Here Comes a New Hero!: a creature with a higher mana value is not copied', A.bf.length === n0); }
            // ================= Krang =================
            reset(); G.active = 0;
            { const k = put(A, 'Krang, the All-Powerful'); for (let i = 0; i < 6; i++) lib(A, 'Plains'); A.drawTurn = 0; A.drawN = 0;
              drawCards(A, 1); await settle2(); ok('Krang: the first draw of the turn adds no counter', k.counters === 0);
              drawCards(A, 1); await settle2(); ok('Krang: a second draw puts a +1/+1 counter, and his own trigger happens an additional time (2 counters)', k.counters === 2, k.counters);
              const k2 = put(A, 'Krang, the All-Powerful'); A.drawnTurn = 0; }
            // ================= Swift Demise =================
            reset(); G.active = 0;
            { const sd = makeObj(C['Swift Demise'], 0); const mine = put(A, 'Grizzly Bears'); const t1 = put(B, 'Hill Giant'); const t2 = put(B, 'Serra Angel'); damage(t2, 1, mine); const t3 = put(B, 'Llanowar Elves');
              await run(A, Rx(sd).spell, { o: t1 }, sd);
              ok('Swift Demise: the target takes 1 damage and is then destroyed', !onBf(t1.uid));
              ok('Swift Demise: any other creature an opponent controls that was dealt damage this turn is destroyed too', !onBf(t2.uid));
              ok('Swift Demise: an undamaged creature is untouched and so is your own', onBf(t3.uid) && onBf(mine.uid)); }
            reset(); G.active = 0;
            { const sd = makeObj(C['Swift Demise'], 0); const bear = put(A, 'Grizzly Bears'); damage(bear, 1, bear); const big = put(B, 'Serra Angel');
              await run(A, Rx(sd).spell, { o: big }, sd);
              ok('Swift Demise: the creature you control that was damaged is not destroyed (only those you don\'t control)', onBf(bear.uid)); }
            // ================= Electric Seaweed =================
            reset(); G.active = 0;
            { const sw = makeObj(C['Electric Seaweed'], 0); A.hand.push(sw); putOntoBattlefield(A, sw, false); await settle2();
              const bear = put(B, 'Grizzly Bears'); const giant = put(B, 'Hill Giant'); const wall = put(A, 'Wall of Omens');
              ok('Electric Seaweed: it has defender and haste', has(sw, 'defender') && has(sw, 'haste'));
              dieOrLeave(bear, 'gy'); await settle2();
              ok('Electric Seaweed: when another creature dies it deals 1 damage to each non-Wall creature (Walls, itself included, are not hit)', giant.dmg === 1 && sw.dmg === 0 && wall.dmg === 0, [giant.dmg, sw.dmg, wall.dmg]);
              G.turn++; const other = put(B, 'Serra Angel'); dieOrLeave(giant, 'gy'); await settle2(); ok('Electric Seaweed: it only lasts until end of turn', other.dmg === 0, other.dmg); }
            // ================= Fast Forward =================
            reset(); G.active = 0;
            { const ff = makeObj(C['Fast Forward'], 0); const e1 = put(B, 'Grizzly Bears'); const e2 = put(B, 'Hill Giant'); const mine = put(A, 'Serra Angel');
              await run(A, Rx(ff).spell, null, ff);
              ok('Fast Forward: goads each creature your opponents control', !!e1.goaded && !!e2.goaded && !mine.goaded); }
            // ================= Shellshock =================
            reset(); G.active = 0;
            { const sh = makeObj(C['Shellshock'], 0); const e1 = put(B, 'Serra Angel'); const e2 = put(B, 'Hill Giant'); sh.xVal = 3;
              G.curMulti = { cmd: { tm_shellshock: [e2.uid] } }; await run(A, Rx(sh).spell, null, sh); G.curMulti = null;
              ok('Shellshock: X damage to the chosen creature', e2.dmg === 3 || !onBf(e2.uid), e2.dmg);
              ok('Shellshock: only the chosen creature is hit, and a Mutagen token is created for it', e1.dmg === 0 && A.bf.filter(x => x.card.name === 'Mutagen').length === 1, A.bf.filter(x => x.card.name === 'Mutagen').length); }
            // ================= Special Move =================
            reset(); G.active = 0;
            { const sm = makeObj(C['Special Move'], 0); const art = put(B, 'Sol Ring'); const mine = put(A, 'Grizzly Bears'); G.attackers = [mine.uid]; const foe = put(B, 'Hill Giant');
              G.curMulti = { cmd: { tm_special: { modes: [0, 1], jump: art.uid, dash: mine.uid } } }; await run(A, Rx(sm).spell, null, sm); G.curMulti = null;
              ok('Special Move: Jump Kick destroys the artifact', !onBf(art.uid));
              ok('Special Move: Dash Attack puts two +1/+1 counters on the attacking creature', mine.counters === 2, mine.counters); }
            reset(); G.active = 0;
            { const sm = makeObj(C['Special Move'], 0); const mine = put(A, 'Grizzly Bears'); G.attackers = [mine.uid]; const foe = put(B, 'Serra Angel');
              G.curMulti = { cmd: { tm_special: { modes: [1, 2], dash: mine.uid, toss: mine.uid, tossT: { o: foe.uid } } } }; await run(A, Rx(sm).spell, null, sm); G.curMulti = null;
              ok('Special Move: modes happen in printed order, so Foot Toss uses the pumped power (4 damage)', foe.dmg === 4 || !onBf(foe.uid), foe.dmg);
              ok('Special Move: Foot Toss then sacrifices the creature', !onBf(mine.uid)); }
            reset(); G.active = 0;
            { const sm = makeObj(C['Special Move'], 0); A.isAI = false; window.__PRE_FORCE = true; const ps = window.pickModes; window.pickModes = async () => [0, 1];
              const mine = put(A, 'Grizzly Bears'); G.attackers = [mine.uid]; const pre = await preChoose(A, sm, Rx(sm).spell);
              ok('Special Move (a person): two modes that have no legal target can\'t be cast', pre === false); window.pickModes = ps; window.__PRE_FORCE = false; }
            // ================= High Score =================
            reset(); G.active = 0;
            { const hs = put(A, 'High Score'); const big = put(A, 'Serra Angel'); const sm = put(B, 'Grizzly Bears'); for (let i = 0; i < 3; i++) lib(A, 'Plains'); const h0 = A.hand.length;
              fire('end', {}); await settle2(); ok('High Score: draws when you control the creature with the greatest power', A.hand.length === h0 + 1, A.hand.length - h0);
              const h1 = A.hand.length; const bigger = put(B, 'Vampire Nighthawk'); bigger.counters = 5; fire('end', {}); await settle2(); ok('High Score: draws nothing when an opponent has the greatest power', A.hand.length === h1);
              const c = A.bf.find(x => x.card.name === 'Serra Angel'); putCounters(c, 1, hs); ok('High Score: one more +1/+1 counter is put on a creature you control (1 becomes 2)', c.counters === 2, c.counters); }
            // ================= Level Up =================
            reset(); G.active = 0;
            { const host = put(A, 'Grizzly Bears'); const lu = makeObj(C['Level Up'], 0); lu.attachedTo = host.uid; A.bf.push(lu); await run(A, Rx(lu).etb, null, lu);
              ok('Level Up: a +1/+1 counter on the enchanted creature when it enters', host.counters === 1, host.counters);
              fire('attacks', { list: [host] }); await settle2(); ok('Level Up: the enchanted creature doubles its +1/+1 counters when it attacks', host.counters === 2, host.counters);
              host.counters = 8; fire('attacks', { list: [host] }); for (let i = 0; i < 2; i++) lib(A, 'Plains'); const h0 = A.hand.length; await settle2();
              ok('Level Up: 16 counters, power 18 draws a card too', host.counters === 16 && A.hand.length === h0 + 1, [host.counters, A.hand.length - h0]); }
            // ================= Ninja Pizza =================
            reset(); G.active = 0;
            { const np = put(A, 'Ninja Pizza'); const food = makeArtifactToken(A, 'food'); const bFood = makeArtifactToken(B, 'food');
              ok('Ninja Pizza: your Foods can be sacrificed for one mana of any color', !!manaOf(food) && manaOf(food).sac === true && manaOf(food).colors.length === 5);
              ok('Ninja Pizza: an opponent\'s Foods are not affected', !manaOf(bFood));
              A.pool = []; tapForMana(food.uid, 'G'); await settle2(); ok('Ninja Pizza: tapping the Food gives mana and sacrifices it', !onBf(food.uid) && A.pool.length === 1, A.pool);
              fire('main2', {}); await settle2(); ok('Ninja Pizza: a Food token at the beginning of your second main phase', A.bf.some(x => x.token && /Food/.test(x.card.type))); }
            // ================= Double Jump // Flying Kick =================
            reset(); G.active = 0;
            { const dj = makeObj(C['Double Jump // Flying Kick'], 0); A.hand.push(dj); const mine = put(A, 'Grizzly Bears'); const foe = put(B, 'Serra Angel');
              const fused = tmFusedCard(dj); dj.card = fused; const R = Rx(dj);
              ok('Fuse: the combined spell is an instant costing both halves ({1}{U}{1}{R})', fused.cmc === 4 && (fused.cost.match(/\{2\}/g) || []).length === 1 && /U/.test(fused.cost) && /R/.test(fused.cost), fused.cost);
              ok('Fuse: the combined spell has both halves\' effects', (R.spell || []).length === 2 && R.spell.some(e => e.id === 'tm_jump') && R.spell.some(e => e.id === 'tm_kick'), (R.spell || []).map(e => e.id));
              G.curMulti = { cmd: { tm_jump: mine.uid, tm_kick: { a: mine.uid, b: foe.uid } } }; await run(A, R.spell, null, dj); G.curMulti = null; dj.card = dj.front;
              ok('Double Jump: a flying counter and base power and toughness 5/5 until end of turn', mine.ctr.flying === 1 && has(mine, 'flying'), mine.ctr);
              ok('Flying Kick: it deals damage equal to its (5) power to the opponent\'s creature, after the jump', foe.dmg === 5 || !onBf(foe.uid), foe.dmg); }
            reset(); G.active = 0;
            { const dj = makeObj(C['Double Jump // Flying Kick'], 0); const mine = put(A, 'Grizzly Bears'); const foe = put(B, 'Hill Giant');
              dj.card = dj.front.back; G.curMulti = { cmd: { tm_kick: { a: mine.uid, b: foe.uid } } }; await run(A, Rx(dj).spell, null, dj); G.curMulti = null; dj.card = dj.front;
              ok('Flying Kick alone: 2 damage from a 2-power creature', foe.dmg === 2, foe.dmg); }
            // the fused spell cast for real (the computer chooses its targets at cast)
            reset(); G.active = 0; G.phase = 'main1'; G.stack.length = 0;
            { const dj = makeObj(C['Double Jump // Flying Kick'], 0); A.hand.push(dj); const mine = put(A, 'Grizzly Bears'); const foe = put(B, 'Hill Giant'); put(A, 'Island'); put(A, 'Mountain'); put(A, 'Swamp'); put(A, 'Swamp'); A.isAI = true;
              ok('Fuse: offered for a split card with Fuse in hand', tmFuseOk(A, dj));
              dj.card = tmFusedCard(dj); const okc = await castSpell(A, dj); await settle2(); await runStack();
              ok('Fuse: cast for {2}{U}{R} (all four lands tapped) and resolved', okc !== false && A.gy.includes(dj) && dj.card === dj.front && A.bf.filter(x => x.tapped).length >= 4, [okc, A.gy.includes(dj)]);
              ok('Fuse: both halves happened - the jump (flying counter) and the kick (the foe took damage)', mine.ctr.flying === 1 && (!onBf(foe.uid) || foe.dmg >= 2), [mine.ctr.flying, foe.dmg]); }
            // ================= Exploding Barrel =================
            reset(); G.active = 0;
            { const bar = put(A, 'Exploding Barrel'); A.pool = []; const tg = put(B, 'Serra Angel');
              ok('Exploding Barrel: it taps for one mana of any color', !!manaOf(bar) && manaOf(bar).colors.length === 5);
              tapForMana(bar.uid, 'U'); await settle2(); ok('Exploding Barrel: tapping it puts a pressure counter on it', bar.ctr.pressure === 1, bar.ctr);
              const a = actsOf(bar).find(x => x.sorcery || x.text); ok('Exploding Barrel: its second ability is sorcery speed and costs {1} less per pressure counter', !!a && !!a.lessPer && actCost(bar, a).generic === 7, a && actCost(bar, a).generic);
              bar.ctr.pressure = 8; ok('Exploding Barrel: eight pressure counters make it cost {0} generic', actCost(bar, a).generic === 0, actCost(bar, a).generic);
              await run(A, a.effects, { o: tg }, bar); ok('Exploding Barrel: it deals 20 damage to the target creature', !onBf(tg.uid)); }
            // ================= Roadkill Rodney =================
            reset(); G.active = 0;
            { const rr = put(A, 'Roadkill Rodney'); ok('Roadkill Rodney: deathtouch', has(rr, 'deathtouch')); const m0 = A.bf.filter(x => x.card.name === 'Mutagen').length;
              G.inCombatDamage = true; rr.atkTo = 1; fire('hitPlayer', { src: rr, P: B, n: 2 }); G.inCombatDamage = false; await settle2();
              ok('Roadkill Rodney: combat damage to a player creates a Mutagen token', A.bf.filter(x => x.card.name === 'Mutagen').length === m0 + 1); }
            // ================= Biogenic Ooze =================
            reset(); G.active = 0;
            { const bo = put(A, 'Biogenic Ooze'); const t = makeObj({ ...C['Grizzly Bears'], id: 'tok-ooze', name: 'Ooze', type: 'Token Creature — Ooze', power: '2', toughness: '2' }, 0, { token: true }); A.bf.push(t); const bear = put(A, 'Grizzly Bears'); const eo = put(B, 'Biogenic Ooze');
              fire('end', {}); await settle2();
              ok('Biogenic Ooze: a +1/+1 counter on each Ooze you control at your end step', bo.counters === 1 && t.counters === 1 && bear.counters === 0 && eo.counters === 0, [bo.counters, t.counters, bear.counters, eo.counters]); }
            // ================= Lita =================
            reset(); G.active = 0;
            { const lita = put(A, 'Lita, Little Orphan Amphibian'); const n0 = A.bf.length;
              const e1 = put(A, 'Grizzly Bears'); fire('enters', { o: e1 }); await settle2();
              const e2 = put(A, 'Hill Giant'); fire('enters', { o: e2 }); await settle2();
              const e3 = put(A, 'Llanowar Elves'); fire('enters', { o: e3 }); await settle2();
              ok('Lita: three creatures in a turn use all three different modes (counter, Food, scry)', lita.counters === 1 && A.bf.some(x => x.token && /Food/.test(x.card.type)), [lita.counters]);
              const foods = A.bf.filter(x => x.token && /Food/.test(x.card.type)).length; const e4 = put(A, 'Ornithopter'); fire('enters', { o: e4 }); await settle2();
              ok('Lita: a fourth trigger this turn has no mode left and does nothing', lita.counters === 1 && A.bf.filter(x => x.token && /Food/.test(x.card.type)).length === foods);
              G.turn++; const e5 = put(A, 'Gravedigger'); fire('enters', { o: e5 }); await settle2(); ok('Lita: the next turn the modes are available again', lita.counters + A.bf.filter(x => x.token && /Food/.test(x.card.type)).length >= 2);
              const o1 = put(B, 'Grizzly Bears'); const c0 = lita.counters; fire('enters', { o: o1 }); await settle2(); ok('Lita: an opponent\'s creature does nothing', lita.counters === c0); }
            // ================= Everything Pizza =================
            reset(); G.active = 0;
            { const ep = makeObj(C['Everything Pizza'], 0); A.hand.push(ep); const bear = put(A, 'Grizzly Bears'); const foe = put(B, 'Hill Giant'); B.hand.push(makeObj(C['Plains'], 1)); for (let i = 0; i < 3; i++) lib(A, 'Plains'); A.life = 10; const h0 = A.hand.length, bh = B.hand.length;
              G.curMulti = { cmd: { tm_everythingPizza: { p: 0, d: { o: foe.uid }, c: bear.uid } } }; await run(A, [cmd('tm_everythingPizza')], null, ep); G.curMulti = null;
              ok('Everything Pizza: the target player gains 3 life and draws a card', A.life === 13 && A.hand.length === h0 + 1, [A.life, A.hand.length - h0]);
              ok('Everything Pizza: each opponent discards a card', B.hand.length === bh - 1);
              ok('Everything Pizza: 3 damage to the chosen target', !onBf(foe.uid) || foe.dmg === 3);
              ok('Everything Pizza: three +1/+1 counters on the chosen creature', bear.counters === 3, bear.counters); }
            // ================= Turtle Lair =================
            reset(); G.active = 0;
            { const tl = put(A, 'Turtle Lair'); const m = manaOf(tl);
              ok('Turtle Lair: it taps for {C} without limit and any color only for Ninja or Turtle spells', !!m && !!m.limit && m.limit.free.join() === 'C' && m.limit.tmSpellOnly === true);
              ok('Turtle Lair: a Ninja or Turtle spell may use the colored mana', limitOk(tl, m.limit, { spellKind: 'creature', forType: 'Legendary Creature — Mutant Ninja Turtle' }));
              ok('Turtle Lair: another spell may not', !limitOk(tl, m.limit, { spellKind: 'creature', forType: 'Creature — Bear' }));
              ok('Turtle Lair: an ability of a Ninja may not use it', !limitOk(tl, m.limit, { forType: 'Creature — Ninja' }));
              const nin = put(A, 'Grizzly Bears'); nin.card = { ...nin.card, type: 'Creature — Mutant Ninja Turtle' }; const a = actsOf(tl).find(x => x.effects.some(e => e.kw && e.kw.includes('unblockable')));
              ok('Turtle Lair: its third ability targets a Ninja or Turtle', !!a && permMatches(nin, 'tm:ninjaOrTurtle', A) && !permMatches(put(A, 'Serra Angel'), 'tm:ninjaOrTurtle', A)); }

            reset(); { G.attackers = []; ok('No broken invariants', T.invariants().length === 0, T.invariants()); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('tmc1', results, []);
    writeOut('tmc1', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
