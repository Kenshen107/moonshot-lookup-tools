// Cards named in players' "Deck Support" reports (2026-12-29): behaviour checks for rules/nb1.js and 15zz-nb1.js.
// Card data: tests/data/nb1_cards.json (saved from Scryfall), so this runs offline.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

(async () => {
    const h = await launch({ profileDir: undefined });
    await h.ctx.route('http://spellslinger.test/__nb1cards.json', r => r.fulfill({ status: 200, contentType: 'application/json', body: fs.readFileSync(path.join(ROOT, 'tests', 'data', 'nb1_cards.json')) }));
    const { page, errors } = await openTestPage(h.ctx, h.server);
    await installHelpers(page);
    const r = await page.evaluate(async () => {
        const out = [];
        const ok = (label, cond, detail) => out.push([label, !!cond, detail]);
        try {
            const raw = await (await fetch('/__nb1cards.json')).json();
            const C = {};
            raw.forEach(c => { const sc = slimCard(c); CARDS.set(sc.id, sc); C[c.name] = sc; C[c.name.split(' // ')[0]] = sc; });
            const notFull = raw.map(c => C[c.name]).filter(c => !/^(Forest|Mountain|Island|Plains|Swamp)$/.test(c.name) && rulesFor(c).support !== 'full').map(c => c.name);
            ok('every card used here reads as Automated', !notFull.length, notFull);
            const mk = () => ({ name: 'T', format: 'commander', commander: C['Fire Lord Zuko'], entries: [{ card: C['Mountain'], n: 99 }], source: 'test' });
            await newGame(mk(), mk(), null, [mk()]);
            const [A, B, D] = G.players;
            const reset = () => {
                T.clear(); G.active = 0; G.turn = 8; G.phase = 'main1'; G.busy = false; G.firstTurn = false; G.stack.length = 0; G.attackers = []; G.blocks = {}; G.endQ = []; G.extraCombat = 0; G.defender = 1; G.monarch = null; G.fog = null; G.priority = 0; G.lifeSeen = null; G.nbSeen = null; G.nbMirri = null; G.nbCombatN = 1;
                G.players.forEach(P => { P.lostTurn = 0; P.lostN = 0; P.nbNcTurn = 0; P.freerunTurn = 0; P.j_drawT = 0; P.isAI = true; P.aiLevel = 'normal'; P.aiStyle = null; P.tune = {}; P.life = 40; P.poison = 0; P.out = false; P.hand.length = 0; P.command.length = 0; P.gy.length = 0; P.exile.length = 0; P.pool = []; P.keepPoolTurn = 0; P.library.length = 0; for (let i = 0; i < 30; i++) P.library.push(makeObj(C['Island'], P.i)); });
            };
            const put = (P, n) => { const o = T.put(P, C[n]); o.sick = false; return o; };
            const give = (P, n) => { const o = makeObj(C[n], P.i); P.hand.push(o); return o; };
            const toGy = (P, n) => { const o = makeObj(C[n], P.i); P.gy.push(o); return o; };
            const lib = (P, n) => { const o = makeObj(C[n], P.i); P.library.push(o); return o; };
            const flush = async () => { sba(); await settle(); sba(); await settle(); };
            const run = async (P, effects, target, src) => { await resolveEffects(P, effects, target, src); await flush(); };
            const spell = async (P, n, target) => { const o = makeObj(C[n], P.i); await run(P, Rx(o).spell, target, o); return o; };
            const attack = async (P, list) => { list.forEach(x => { x.atkTo = 1 - P.i; }); G.attackers = list.map(x => x.uid); fire('attacks', { list }); await flush(); };
            const hit = async (src, victim, n) => { fire('hitPlayer', { src, n: n || 2, hit: [victim], step: 1 }); await flush(); };
            const named = (P, n) => P.bf.filter(x => x.card.name === n);

            // ---- Megatron ----
            reset();
            { const m = put(A, 'Megatron, Tyrant'); lifeWatch(); B.life -= 5; lifeWatch(); G.nbMainKey = null; G.main2Turn = 0; fireMain2(); await flush();
              ok('Megatron: converts after combat and adds {C} for life lost', m.card === m.front.back && A.pool.filter(c => c === 'C').length >= 5, [m.card.name, A.pool]);
              const sol = put(A, 'Sunforger'); const bear = put(B, 'Grizzly Bears'); A.pool = [];
              await run(A, [{ t: 'cmd', id: 'nb_megaBlast', n: 5, target: 'creature' }], { o: bear }, m);
              ok('Megatron: excess damage goes to the controller and it converts back', !onBf(bear.uid) && B.life === 40 - 5 - 3 && m.card === m.front, [B.life, m.card.name]);
              m.card = m.front.back; await attack(A, [m]);
              ok('Megatron: attacking sacrifices an artifact', !onBf(sol.uid)); }

            // ---- Ezio ----
            reset();
            { const ez = put(A, 'Ezio Auditore da Firenze'); const card = give(A, 'Royal Assassin');
              A.freerunTurn = G.turn;
              ok('Ezio: Assassin spells have freerunning {B}{B}', JSON.stringify(costOf(A, card)) === JSON.stringify(parseCost('{B}{B}')), costOf(A, card));
              ['Plains', 'Island', 'Swamp', 'Mountain', 'Forest'].forEach(n => put(A, n)); B.life = 11; await hit(ez, B);
              ok('Ezio: a player above 10 life stays', !B.out);
              B.life = 10; await hit(ez, B);
              ok('Ezio: paying WUBRG makes a player at 10 lose', B.out, [B.out, B.life]); }

            // ---- Fire Lord Zuko ----
            reset();
            { const z = put(A, 'Fire Lord Zuko'); await attack(A, [z]);
              ok('Zuko: firebending X adds red mana equal to power', A.pool.filter(c => c === 'R').length === 2, A.pool);
              G.main2Turn = 0; fireMain2(); await flush();
              ok('Zuko: the mana ends with combat', !A.pool.includes('R'), A.pool);
              const bear = give(A, 'Grizzly Bears'); pull(A.hand, bear); A.exile.push(bear); pull(A.exile, bear); putOntoBattlefield(A, bear, false); await flush();
              ok('Zuko: a permanent entering from exile gives every creature a counter', z.counters === 1 && bear.counters === 1, [z.counters, bear.counters]);
              const n = z.counters; const s = makeObj(C['Lightning Bolt'], 0); s.sx_castZone = 'exile'; fire('cast', { P: A, o: s }); await flush();
              ok('Zuko: casting from exile gives counters', z.counters === n + 1, z.counters);
              s.sx_castZone = 'hand'; fire('cast', { P: A, o: s }); await flush();
              ok('Zuko: casting from hand does not', z.counters === n + 1); }

            // ---- Iroh ----
            reset();
            { const iroh = put(A, 'Iroh, Dragon of the West'); const bear = put(A, 'Grizzly Bears'); const giant = put(A, 'Hill Giant'); bear.counters = 1;
              fire('combat', {}); await flush(); A.pool = []; await attack(A, [bear, giant]);
              ok('Iroh: only creatures with a counter gain firebending 2', A.pool.filter(c => c === 'R').length === 2, A.pool); }

            // ---- Fury of the Horde ----
            reset();
            { const fury = give(A, 'Fury of the Horde'); const b1 = give(A, 'Lightning Bolt');
              fury.altCast = true;
              ok('Fury: one red card is not enough', !altOk(A, fury));
              const b2 = give(A, 'Shivan Dragon'); ok('Fury: two red cards are', altOk(A, fury));
              await payAddCost(A, fury);
              ok('Fury: both are exiled', A.exile.includes(b1) && A.exile.includes(b2)); }

            // ---- Moonveil Dragon, Sarkhan, Valakut ----
            reset();
            { const d = put(A, 'Moonveil Dragon'); const bear = put(A, 'Grizzly Bears'); const foe = put(B, 'Grizzly Bears');
              await run(A, Rx(d).acts[0].effects, null, d);
              ok('Moonveil: your creatures get +1/+0', pow(bear) === 3 && tou(bear) === 2 && pow(d) === 6 && pow(foe) === 2, [pow(bear), pow(d), pow(foe)]);
              const s = put(A, 'Sarkhan, Fireblood'); A.pool = [];
              const two = Rx(s).acts.find(a => a.effects.some(e => e.id === 'nb_dragonMana'));
              ok('Sarkhan: the +1 mana ability is offered', !!two && two.loyalty === 1);
              await run(A, two.effects, null, s);
              ok('Sarkhan: two Dragon-only mana', A.pool.length === 2 && A.pool.every(c => /:Dragon$/.test(c)), A.pool); }
            reset();
            { put(A, 'Valakut, the Molten Pinnacle'); for (let i = 0; i < 5; i++) put(A, 'Mountain'); const m = put(A, 'Mountain'); B.life = 3; D.life = 40; fire('landfall', { o: m }); await flush();
              ok('Valakut: the sixth Mountain deals 3 damage', B.out || B.life === 0, B.life); }

            // ---- Mirri ----
            reset();
            { const mirri = put(A, 'Mirri, Weatherlight Duelist'); const b1 = put(B, 'Grizzly Bears'); const b2 = put(B, 'Hill Giant'); const bear = put(A, 'Grizzly Bears');
              await attack(A, [mirri, bear]); G.nbCombatN = G.nbCombatN || 0;
              G.blocks = { [mirri.uid]: [b1.uid], [bear.uid]: [b2.uid] }; fixMenace();
              ok('Mirri: each opponent blocks with only one creature', Object.values(G.blocks).flat().length === 1, G.blocks);
              G.active = 1; mirri.tapped = true; const x = put(B, 'Grizzly Bears'); const y = put(B, 'Grizzly Bears'); x.atkTo = 0; y.atkTo = 0; G.defender = 0; G.blocks = {};
              declareAttackers(B, [x, y]); await flush();
              ok('Mirri: tapped, only one creature can attack you', G.attackers.length === 1, G.attackers.length); }

            // ---- Sunforger and the Swords ----
            reset();
            { const sf = put(A, 'Sunforger'); const bear = put(A, 'Grizzly Bears'); put(A, 'Mountain'); put(A, 'Plains'); lib(A, 'Lightning Helix');
              ok('Sunforger: needs to be attached', !canActivate(A, sf, actsOf(sf)[0]));
              sf.attachedTo = bear.uid; attVer++;
              ok('Sunforger: +4/+0 and it can activate', pow(bear) === 6 && canActivate(A, sf, actsOf(sf)[0]), pow(bear));
              await activate(A, sf, actsOf(sf)[0]); await flush();
              ok('Sunforger: unattaches and casts the instant for free', !sf.attachedTo && A.gy.some(c => c.card.name === 'Lightning Helix'), [sf.attachedTo, A.gy.map(c => c.card.name)]); }
            reset();
            { const sw = put(A, 'Sword of Body and Mind'); const bear = put(A, 'Grizzly Bears'); sw.attachedTo = bear.uid; attVer++; const lb = B.library.length; await hit(bear, B);
              ok('Body and Mind: a Wolf and ten cards milled', A.bf.some(x => x.token && x.card.name.includes('Wolf')) && B.gy.length === Math.min(10, lb), [B.gy.length]); }
            reset();
            { const sw = put(A, 'Sword of Truth and Justice'); const bear = put(A, 'Grizzly Bears'); sw.attachedTo = bear.uid; attVer++; await hit(bear, B);
              ok('Truth and Justice: a counter, then proliferate', bear.counters === 2, bear.counters); }
            reset();
            { const sw = put(A, 'Sword of War and Peace'); const bear = put(A, 'Grizzly Bears'); sw.attachedTo = bear.uid; attVer++; give(B, 'Island'); give(B, 'Island'); give(B, 'Island'); give(A, 'Island'); give(A, 'Island'); await hit(bear, B);
              ok('War and Peace: damage by their hand, life by yours', B.life === 37 && A.life === 42, [B.life, A.life]); }

            // ---- Rats ----
            reset();
            { const ash = put(A, 'Ashcoat of the Shadow Swarm'); const rat = put(A, 'Typhoid Rats'); await attack(A, [ash]);
              ok('Ashcoat: other Rats get +2/+2', pow(rat) === 3 && tou(rat) === 3 && pow(ash) === 3, [pow(rat), pow(ash)]);
              toGy(A, 'Typhoid Rats'); fire('end', {}); await flush();
              ok('Ashcoat: end step mills and returns a Rat creature card', A.hand.some(c => c.card.name === 'Typhoid Rats') && A.gy.length >= 3, [A.hand.length, A.gy.length]); }
            reset();
            { const sk = put(A, 'Chittering Skitterling'); put(A, 'Grizzly Bears');
              ok('Skitterling: needs a corrupted opponent', !canActivate(A, sk, actsOf(sk)[0]));
              B.poison = 3; const hand = A.hand.length;
              ok('Skitterling: then it can', canActivate(A, sk, actsOf(sk)[0]));
              await activate(A, sk, actsOf(sk)[0]); await flush();
              ok('Skitterling: draws once a turn', A.hand.length === hand + 1 && !canActivate(A, sk, actsOf(sk)[0]), [A.hand.length]); }
            reset();
            { const cover = put(A, 'Cover of Darkness'); cover.chosenType = 'Rat'; const rat = put(B, 'Typhoid Rats'); const bear = put(A, 'Grizzly Bears');
              ok('Cover: the chosen type has fear, on either side', has(rat, 'fear') && !has(bear, 'fear')); }
            reset();
            { put(A, 'Gnat Miser'); ok('Gnat Miser: opponents hold six', maxHandSize(B) === 6 && maxHandSize(A) === 7, [maxHandSize(B), maxHandSize(A)]); }
            reset();
            { const k = put(A, 'Karumonix, the Rat King'); const rat = put(A, 'Typhoid Rats');
              ok('Karumonix: other Rats have toxic 1', nbToxic(rat) === 1 && nbToxic(k) === 0);
              A.library.length = 0; lib(A, 'Island'); lib(A, 'Typhoid Rats'); lib(A, 'Ashcoat of the Shadow Swarm'); lib(A, 'Island'); lib(A, 'Island'); A.hand.length = 0;
              await run(A, Rx(k).etb, null, k);
              ok('Karumonix: the Rats from the top five go to your hand', A.hand.length === 2 && A.library.length === 3, [A.hand.map(c => c.card.name)]); }
            reset();
            { const v = put(A, 'Mudflat Village'); const rat = toGy(A, 'Typhoid Rats'); put(A, 'Swamp'); put(A, 'Swamp');
              const i = actsOf(v).findIndex(a => a.effects.some(e => e.id === 'nb_village'));
              await activate(A, v, actsOf(v)[i]); await flush();
              ok('Village: sacrifices itself and returns the Rat', A.hand.includes(rat) && !onBf(v.uid), [A.hand.length, onBf(v.uid)]); }

            // ---- lands ----
            reset();
            { put(A, 'Forest'); put(A, 'Forest'); lib(A, 'Forest'); lib(A, 'Mountain'); lib(A, 'Plains'); lib(A, 'Swamp');
              await spell(A, 'Planar Engineering', null);
              ok('Planar Engineering: two lands go, four basics arrive tapped', A.bf.filter(x => /Land/.test(x.card.type)).length === 4 && A.bf.every(x => x.tapped), A.bf.map(x => x.card.name)); }
            reset();
            { const w = put(A, 'All Will Be One'); const bear = put(A, 'Grizzly Bears'); const foe = put(B, 'Serra Angel'); sba(); await flush(); B.life = 40; D.life = 40;
              await run(A, [{ t: 'counters', n: 2, target: 'creature' }], { o: bear }, bear);
              const lost = (80 - B.life - D.life) + (onBf(foe.uid) ? foe.dmg : 4);
              ok('All Will Be One: two counters deal 2 damage to an opponent or their creature', lost === 2, [B.life, D.life, foe.dmg]);
              B.life = 40; D.life = 40; foe.dmg = 0; await run(A, [{ t: 'cmd', id: 'on_rats' }], null, w);
              ok('All Will Be One: poison counters given to players count too', (80 - B.life - D.life) + (onBf(foe.uid) ? foe.dmg : 4) >= 2, [B.life, D.life, foe.dmg]); }
            reset();
            { const mists = give(A, 'Constant Mists'); put(A, 'Forest');
              ok('Constant Mists: buyback needs a land', canBuyback(A, mists));
              mists.buyback = true; await payAddCost(A, mists);
              ok('Constant Mists: buyback sacrifices a land', !A.bf.some(x => x.card.name === 'Forest')); }
            reset();
            { const r = put(A, 'Elvish Reclaimer'); toGy(A, 'Forest'); toGy(A, 'Forest');
              ok('Reclaimer: two lands in the graveyard is not enough', pow(r) === 1); toGy(A, 'Forest');
              ok('Reclaimer: three gives +2/+2', pow(r) === 3 && tou(r) === 4, [pow(r), tou(r)]); }
            reset();
            { const gate = put(A, 'Gond Gate'); put(A, 'Azorius Guildgate');
              ok('Gond Gate: taps for colors your other Gates make', ['W', 'U', 'C'].every(c => manaOf(gate).colors.includes(c)) && !manaOf(gate).colors.includes('R'), manaOf(gate).colors);
              const g2 = give(A, 'Boros Guildgate'); pull(A.hand, g2); putOntoBattlefield(A, g2, true); fire('landfall', { o: g2 }); await flush();
              ok('Gond Gate: Gates enter untapped', !g2.tapped); }
            reset();
            { const hx = put(A, 'Hexhaven Invigorator'); lib(A, 'Forest'); lib(A, 'Forest'); lib(A, 'Forest'); const n = A.bf.length;
              damage(hx, 2, makeObj(C['Lightning Bolt'], 1)); await flush();
              ok('Hexhaven: 2 damage fetches up to 2 lands tapped', A.bf.length === n + 2 && A.bf.slice(n).every(x => x.tapped), A.bf.map(x => x.card.name)); }
            reset();
            { put(A, 'Loading Zone'); const bear = put(A, 'Grizzly Bears'); const foe = put(B, 'Grizzly Bears'); putCounters(bear, 1, A); putCounters(foe, 1, B);
              ok('Loading Zone: your creature gets twice the counters', bear.counters === 2 && foe.counters === 1, [bear.counters, foe.counters]);
              const g = put(A, 'Hill Giant'); const h2 = put(B, 'Hill Giant'); putMinus(g, 1, B); putMinus(h2, 1, A);
              ok('Loading Zone: -1/-1 counters too', g.counters === -2 && h2.counters === -1, [g.counters, h2.counters]); }
            reset();
            { const maze = put(A, "Maze's End"); ['Azorius', 'Boros', 'Dimir', 'Golgari', 'Gruul', 'Izzet', 'Orzhov', 'Rakdos', 'Selesnya'].forEach(n => put(A, n + ' Guildgate')); lib(A, 'Simic Guildgate'); for (let i = 0; i < 3; i++) put(A, 'Forest');
              const i = actsOf(maze).findIndex(a => a.effects.some(e => e.id === 'nb_mazesEnd'));
              await activate(A, maze, actsOf(maze)[i]); await flush();
              ok("Maze's End: ten different Gates wins", !!G.over && A.hand.includes(maze), [!!G.over]);
              G.over = null; }
        } catch (e) { out.push(['no exception (part 1)', false, String(e && e.stack || e)]); }
        return out;
    });
    const second = await page.evaluate(async () => {
        const out = [];
        const ok = (label, cond, detail) => out.push([label, !!cond, detail]);
        try {
            const C = {};
            (await (await fetch('/__nb1cards.json')).json()).forEach(c => { const sc = slimCard(c); CARDS.set(sc.id, sc); C[c.name] = sc; C[c.name.split(' // ')[0]] = sc; });
            const mk = () => ({ name: 'T', format: 'commander', commander: C['Fire Lord Zuko'], entries: [{ card: C['Mountain'], n: 99 }], source: 'test' });
            await newGame(mk(), mk(), null, [mk()]);
            const [A, B, D] = G.players;
            const reset = () => {
                T.clear(); G.over = null; G.active = 0; G.turn = 8; G.phase = 'main1'; G.busy = false; G.firstTurn = false; G.stack.length = 0; G.attackers = []; G.blocks = {}; G.defender = 1; G.priority = 0; G.lifeSeen = null; G.nbSeen = null;
                G.players.forEach(P => { P.lostTurn = 0; P.nbNcTurn = 0; P.j_drawT = 0; P.isAI = true; P.life = 40; P.poison = 0; P.hand.length = 0; P.gy.length = 0; P.exile.length = 0; P.pool = []; P.keepPoolTurn = 0; P.library.length = 0; for (let i = 0; i < 30; i++) P.library.push(makeObj(C['Island'], P.i)); });
            };
            const put = (P, n) => { const o = T.put(P, C[n]); o.sick = false; return o; };
            const give = (P, n) => { const o = makeObj(C[n], P.i); P.hand.push(o); return o; };
            const flush = async () => { sba(); await settle(); sba(); await settle(); };
            const run = async (P, effects, target, src) => { await resolveEffects(P, effects, target, src); await flush(); };
            const spell = async (P, n, target) => { const o = makeObj(C[n], P.i); await run(P, Rx(o).spell, target, o); return o; };

            reset();
            { const bear = put(A, 'Grizzly Bears'); A.hand.length = 0; drawCards(A, 1); await spell(A, 'Fists of Flame', { o: bear });
              ok('Fists of Flame: +1/+0 for each card drawn this turn, and trample', pow(bear) === 4 && has(bear, 'trample'), pow(bear)); }
            reset();
            { const bear = put(A, 'Grizzly Bears'); const top = makeObj(C['Lightning Bolt'], 0); A.library.push(top); await spell(A, 'Haste Magic', { o: bear });
              ok('Haste Magic: +3/+1, haste, and the top card is exiled to play', pow(bear) === 5 && tou(bear) === 3 && has(bear, 'haste') && A.exile.includes(top) && top.playUntil === G.turn && canCastNow(A, top), [pow(bear), top.playUntil]);
              G.phase = 'end'; ok('Haste Magic: not after your end step begins', !canCastNow(A, top)); }
            reset();
            { const bear = put(A, 'Grizzly Bears'); await spell(A, 'Sheltering Word', { o: bear });
              ok('Sheltering Word: hexproof and life equal to toughness', has(bear, 'hexproof') && A.life === 42, A.life); }
            reset();
            { const bear = put(A, 'Grizzly Bears'); A.hand.length = 0; await spell(A, 'Might of the Meek', { o: bear });
              ok('Might of the Meek: trample, no bonus without a Mouse, draws', has(bear, 'trample') && pow(bear) === 2 && A.hand.length === 1, [pow(bear), A.hand.length]); }
            reset();
            { const bear = put(A, 'Grizzly Bears'); const o = makeObj(C['Psychotic Fury'], 0);
              ok('Psychotic Fury: only multicolored targets', !validTargets(A, Rx(o).spell[0], o).some(t => t.o === bear));
              const z = put(A, 'Fire Lord Zuko'); ok('Psychotic Fury: a three-color creature is one', validTargets(A, Rx(o).spell[0], o).some(t => t.o === z));
              A.hand.length = 0; await run(A, Rx(o).spell, { o: z }, o);
              ok('Psychotic Fury: double strike and a card', has(z, 'double strike') && A.hand.length === 1); }
            reset();
            { const s = put(B, 'Dauthi Slayer'); ok('Dauthi Slayer has shadow', has(s, 'shadow')); await spell(A, 'Reality Anchor', { o: s }); ok('Reality Anchor: it loses shadow', !has(s, 'shadow')); }
            reset();
            { const inv = give(A, 'Invigorate'); inv.altCast = true;
              ok('Invigorate: the free cost needs a Forest', !altOk(A, inv)); put(A, 'Forest'); ok('Invigorate: with a Forest it is offered', altOk(A, inv));
              await payAddCost(A, inv);
              ok('Invigorate: an opponent gains 3', B.life + D.life === 83, [B.life, D.life]); }
            reset();
            { const inc = give(A, "Chandra's Incinerator"); const before = costOf(A, inc).generic;
              damage(B, 3, makeObj(C['Lightning Bolt'], 0)); await flush();
              ok("Incinerator: costs less by the noncombat damage dealt", before === 5 && costOf(A, inc).generic === 2, [before, costOf(A, inc).generic]);
              pull(A.hand, inc); putOntoBattlefield(A, inc, false); const foe = put(B, 'Serra Angel'); await flush();
              damage(B, 3, makeObj(C['Lightning Bolt'], 0)); await flush();
              ok("Incinerator: noncombat damage to an opponent hits their creature too", foe.dmg === 3 || !onBf(foe.uid), [foe.dmg]); }
            reset();
            { const d = put(A, 'Diary of Dreams'); const s = makeObj(C['Lightning Bolt'], 0); fire('cast', { P: A, o: s }); await flush(); fire('cast', { P: A, o: s }); await flush();
              ok('Diary: a page counter for each instant or sorcery', d.ctr.page === 2, d.ctr);
              for (let i = 0; i < 3; i++) put(A, 'Forest');
              ok('Diary: the draw costs {1} less for each page', canActivate(A, d, actsOf(d)[0])); }
            reset();
            { const t = put(A, "Doc Ock's Tentacles"); const big = give(A, 'Serra Angel'); pull(A.hand, big); putOntoBattlefield(A, big, false); await flush();
              ok('Tentacles: attach to a creature with mana value 5 or more, +4/+4', t.attachedTo === big.uid && pow(big) === 8, [t.attachedTo, pow(big)]);
              t.attachedTo = null; attVer++; const small = give(A, 'Grizzly Bears'); pull(A.hand, small); putOntoBattlefield(A, small, false); await flush();
              ok('Tentacles: not to a small one', !t.attachedTo); }
            reset();
            { const m = put(A, 'Molten-Core Maestro'); const s = makeObj(C['Lightning Bolt'], 0); s.manaSpent = 1; A.pool = []; fire('cast', { P: A, o: s }); await flush();
              ok('Maestro: a counter for an instant', m.counters === 1 && !A.pool.length, [m.counters, A.pool]);
              s.manaSpent = 5; fire('cast', { P: A, o: s }); await flush();
              ok('Maestro: five mana spent also adds red equal to its power', m.counters === 2 && A.pool.filter(c => c === 'R').length === pow(m), [pow(m), A.pool]); }
            reset();
            { const r = put(A, 'Rubble Rouser'); const card = makeObj(C['Island'], 0); A.gy.push(card); A.pool = [];
              const i = actsOf(r).findIndex(a => a.effects.some(e => e.id === 'nb_rouser'));
              await activate(A, r, actsOf(r)[i]); await flush();
              ok('Rubble Rouser: exiles a card, adds {R}, pings each opponent', A.exile.includes(card) && A.pool.includes('R') && B.life === 39 && D.life === 39, [A.pool, B.life, D.life]); }
        } catch (e) { out.push(['no exception (part 2)', false, String(e && e.stack || e)]); }
        return out;
    });
    const results = formatChecks(r.concat(second));
    printResults('nb1', results, errors);
    writeOut('nb1', results);
    await h.close();
    process.exit(results.every(x => x.ok !== false) && !errors.length ? 0 : 1);
})();
