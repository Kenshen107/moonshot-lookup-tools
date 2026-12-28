// The Bebop & Rocksteady deck (2026-12-29): behaviour checks for rules/bebop.js and 15zz-bebop.js. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = ['bebop-rocksteady'];
const NAMES = new Set(['Axebane Ferox', 'Cleopatra, Exiled Pharaoh', 'Dragon-Cursed Halls', 'Master Chef', 'Thunderous Velocipede', 'Roaring Earth', 'Starscream, Power Hungry', 'Bebop, Skull & Crossbones', 'Rocksteady, Mutant Marauder', 'Grizzly Bears', 'Hill Giant', 'Lightning Bolt', 'Serra Angel', 'Swamp', 'Mountain', 'Plains', 'Forest', 'Island']);
DECKS.forEach(d => fs.readFileSync(path.join(ROOT, 'tests', 'decks', d + '.txt'), 'utf8').split('\n').forEach(l => { const m = l.match(/^\d+ (.+)$/); if (m) NAMES.add(m[1]); }));
const LIST = fs.readFileSync(path.join(ROOT, 'tests', 'decks', 'bebop-rocksteady.txt'), 'utf8').split('\n').map(l => l.match(/^(\d+) (.+)$/)).filter(Boolean).map(m => [+m[1], m[2]]);
[...NAMES].forEach(n => { if (n.includes(' // ')) NAMES.add(n.split(' // ')[0]); });

(async () => {
    const h = await launch({ profileDir: undefined });
    await h.ctx.route('http://spellslinger.test/__cards.json', r => r.fulfill({ status: 200, contentType: 'application/json', body: fs.readFileSync(path.join(ROOT, 'tests', 'data', 'cards_all.json')) }));
    const { page, errors } = await openTestPage(h.ctx, h.server);
    await installHelpers(page);
    const r = await page.evaluate(async ([names, list, extra]) => {
        const out = [];
        try {
            const ok = (label, cond, detail) => out.push([label, !!cond, detail]);
            const raw = await (await fetch('/__cards.json')).json();
            extra.forEach(x => { if (!raw.some(c => c.name === x.name)) raw.push(x); });
            const C = {};
            raw.forEach(c => { const fn = c.name.split(' // ')[0]; if (names.includes(fn) && fn !== c.name && !C[fn] && (c.type_line || '').length) { const sc0 = slimCard(c); CARDS.set(sc0.id, sc0); C[fn] = sc0; } if (names.includes(c.name) && !C[c.name] && (c.type_line || '').length) { const sc = slimCard(c); CARDS.set(sc.id, sc); C[c.name] = sc; } });
            const missing = names.filter(n => !C[n] && n !== 'Commit/Memory' && !/^(Plains|Island|Swamp|Mountain|Forest)$/.test(n));
            ok('every card of the deck is in the offline card file (' + missing.length + ' missing)', missing.length === 0, missing.slice(0, 8));
            const mk = () => ({ name: 'T', format: 'commander', commander: C['Bebop, Skull & Crossbones'], entries: [{ card: C['Mountain'], n: 99 }], source: 'test' });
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

            const v = VERIFIED_DECKS.find(d => d.key === 'bebop');
            ok('the deck is listed with 100 cards', !!v && list.reduce((a, x) => a + x[0], 0) === 100);
            const bad = list.map(x => x[1]).filter(n => { const c = C[n] || C[n.split(' // ')[0]]; return !c || rulesFor(c).support !== 'full'; }).filter(n => !/^(Forest|Swamp)$/.test(n));
            ok('every card reads as Automated', bad.length === 0, bad);

            // Axebane Ferox
            reset();
            { const fx = put(B, 'Axebane Ferox'); const bolt = give(A, 'Lightning Bolt'); A.pool = [];
              ok('Ferox: countered when the opponent has nothing to collect', (await brEvidenceWard(A, [{ o: fx }], 'Lightning Bolt')) === false);
              toGy(A, 'Serra Angel');
              ok('Ferox: collecting evidence 4 lets it through and exiles the cards', (await brEvidenceWard(A, [{ o: fx }], 'Lightning Bolt')) === true && A.exile.length === 1 && A.gy.length === 0, [A.exile.length, A.gy.length]);
              ok('Ferox: its own controller pays nothing', (await brEvidenceWard(B, [{ o: fx }], 'x')) === true); }
            reset();
            { const fx = put(B, 'Axebane Ferox'); const bolt = give(A, 'Lightning Bolt'); put(A, 'Mountain'); G.priority = 0;
              await castSpell(A, bolt, { o: fx }); await settle2();
              ok('Ferox: a spell cast at it is countered by its ward', onBf(fx.uid) && fx.dmg === 0 && A.gy.includes(bolt), [onBf(fx.uid), fx.dmg]); }

            // Cleopatra
            reset();
            { const cleo = put(A, 'Cleopatra, Exiled Pharaoh'); const beb = put(A, 'Bebop, Skull & Crossbones'); const rock = put(B, 'Rocksteady, Mutant Marauder'); const bear = put(A, 'Grizzly Bears');
              fire('end', {}); await settle2();
              ok('Cleopatra: a +1/+1 counter on two other legendary creatures of yours (computer)', beb.counters === 1 && cleo.counters === 0 && bear.counters === 0, [beb.counters, cleo.counters, rock.counters, bear.counters]);
              beb.counters = 2; beb.ctr.shield = 0; beb.ctr.charge = 1; const h = A.hand.length, l = A.life;
              dieOrLeave(beb, 'gy'); await settle2();
              ok('Cleopatra: a legendary creature with 3 counters dies: draw 3, lose 2', A.hand.length === h + 3 && A.life === l - 2, [A.hand.length - h, l - A.life]);
              const h2 = A.hand.length; bear.counters = 2; dieOrLeave(bear, 'gy'); await settle2();
              ok('Cleopatra: a nonlegendary creature does nothing', A.hand.length === h2); }

            // Dragon-Cursed Halls
            reset();
            { const halls = put(A, 'Dragon-Cursed Halls'); const bear = put(A, 'Grizzly Bears');
              ok('Halls: it has the gain ability', Rx(halls).acts.length === 1 && Rx(halls).support === 'full');
              await run(A, Rx(halls).acts[0].effects, { o: bear }, halls); await run(A, Rx(halls).acts[0].effects, { o: bear }, halls);
              const before = A.bf.length;
              fire('hitPlayer', { src: bear, n: 2, hit: [B], step: 1 }); await settle2();
              ok('Halls: two activations make two Treasures on combat damage', A.bf.filter(x => x.card.name === 'Treasure').length === 2 && A.bf.length === before + 2, A.bf.map(x => x.card.name));
              G.turn++; fire('hitPlayer', { src: bear, n: 2, hit: [B], step: 2 }); await settle2();
              ok('Halls: it ends with the turn', A.bf.filter(x => x.card.name === 'Treasure').length === 2); }

            // Thunderous Velocipede and Master Chef
            reset();
            { const velo = put(A, 'Thunderous Velocipede'); const bear = T.put(A, C['Grizzly Bears']); await settle2();
              putOntoBattlefield(A, give(A, 'Grizzly Bears'), false); const small = A.bf[A.bf.length - 1];
              putOntoBattlefield(A, give(A, 'Serra Angel'), false); const big = A.bf[A.bf.length - 1];
              ok('Velocipede: a 2-mana creature enters with 1 extra counter, a 5-mana one with 3', small.counters === 1 && big.counters === 3, [small.counters, big.counters]);
              ok('Velocipede: it gets none itself', velo.counters === 0);
              putOntoBattlefield(B, give(B, 'Grizzly Bears'), false);
              ok('Velocipede: an opponent\'s creature gets none', B.bf[B.bf.length - 1].counters === 0); }
            reset();
            { put(A, 'Master Chef'); const cmd1 = makeObj(C['Bebop, Skull & Crossbones'], 0); cmd1.isCommander = true; A.command.push(cmd1);
              putOntoBattlefield(A, cmd1, false);
              ok('Master Chef: a commander enters with an extra counter', cmd1.counters === 1, cmd1.counters);
              putOntoBattlefield(A, give(A, 'Grizzly Bears'), false);
              ok('Master Chef: your other creatures enter with one too', A.bf[A.bf.length - 1].counters === 1, A.bf[A.bf.length - 1].counters);
              const cmd2 = makeObj(C['Rocksteady, Mutant Marauder'], 0); cmd2.isCommander = true; A.command.push(cmd2); putOntoBattlefield(A, cmd2, false);
              ok('Master Chef: the second commander gets its own and the first one\'s', cmd2.counters === 2, cmd2.counters);
              putOntoBattlefield(A, give(A, 'Grizzly Bears'), false);
              ok('Master Chef: two commanders give two counters', A.bf[A.bf.length - 1].counters === 2, A.bf[A.bf.length - 1].counters); }

            // Roaring Earth (channel)
            reset();
            { const re = give(A, 'Roaring Earth'); const land = put(A, 'Forest');
              const a = (Rx(re).handActs || [])[0];
              ok('Roaring Earth: channel is an ability from your hand', !!a && a.cost.discardSelf !== undefined || !!a, a && Object.keys(a.cost));
              await run(A, a.effects.map(e => ({ ...e, x: 3 })), { o: land }, re);
              ok('Roaring Earth: the land is a green Spirit creature with 3 counters and haste', isCreature(land) && land.counters === 3 && hasType(land, 'Spirit') && pow(land) === 3 && has(land, 'haste') && land.card.colors.includes('G'), [isCreature(land), land.counters, pow(land)]);
              leaveBattlefield(land, 'hand');
              ok('Roaring Earth: it is a plain land again after leaving', !land.addedTypes && !(land.card.colors || []).includes('G') && !isCreature(land)); }

            // Starscream
            reset();
            { const ss = put(A, 'Starscream, Power Hungry'); const bear = put(B, 'Grizzly Bears'); const giant = put(B, 'Hill Giant'); G.active = 1;
              fire('hitPlayer', { src: bear, n: 2, hit: [A], step: 5 }); fire('hitPlayer', { src: giant, n: 3, hit: [A], step: 5 }); await settle2();
              ok('Starscream: converts once when creatures deal combat damage to you', ss.card === ss.front.back, ss.card.name);
              ok('Starscream: the Vehicle is not a creature on an opponent\'s turn', !isCreature(ss));
              G.active = 0;
              ok('Starscream: living metal makes it a creature on your turn', isCreature(ss) && pow(ss) === 2 && has(ss, 'haste'), [isCreature(ss)]);
              G.monarch = null; fire('hitPlayer', { src: ss, n: 2, hit: [B], step: 6 }); await settle2();
              ok('Starscream: with no monarch the damaged player becomes the monarch', G.monarch === 1, G.monarch);
              G.monarch = 0; sba(); await settle2();
              ok('Starscream: becoming the monarch converts it back', ss.card === ss.front, ss.card.name); }
            reset();
            { const ss = give(A, 'Starscream, Power Hungry'); ss.castAs = 'mtmte';
              ok('Starscream: More Than Meets the Eye costs {2}{B}', castAsOk(A, ss, 'mtmte') && JSON.stringify(costOf(A, ss)) === JSON.stringify(parseCost('{2}{B}')), costOf(A, ss));
              ss.castAs = null; put(A, 'Swamp'); put(A, 'Swamp'); put(A, 'Swamp'); G.priority = 0; G.phase = 'main1';
              ss.castAs = 'mtmte'; await castSpell(A, ss, null); await settle2();
              ok('Starscream: cast converted, it enters as the Vehicle', onBf(ss.uid) && ss.card === ss.front.back, [onBf(ss.uid), ss.card.name]);
              leaveBattlefield(ss, 'gy');
              ok('Starscream: in the graveyard it shows its front face', ss.card === ss.front); }
        } catch (e) { out.push(['no exception', false, String(e && e.stack || e)]); }
        return out;
    }, [[...NAMES], LIST, []]);
    const results = formatChecks(r);
    printResults('bebop', results, errors);
    writeOut('bebop', results);
    await h.close();
    process.exit(results.every(x => x.ok !== false) && !errors.length ? 0 : 1);
})();
