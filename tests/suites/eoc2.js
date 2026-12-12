// Bloomburrow Commander eoc2 (2026-12-11): behaviour checks for rules/eoc2.js and 15zp-eoc2.js. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = ['eoc-world-shaper'];
const NAMES = new Set(['Mountain', 'Forest', 'Island', 'Plains', 'Swamp', 'Grizzly Bears', 'Hill Giant', 'Serra Angel', 'Sol Ring', 'Goblin Spymaster', 'Entrapment Maneuver', 'Tyrox, Saurid Tyrant', 'Lightning Bolt', 'Opt', 'Thran Dynamo', 'Sol Ring']);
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
                G.players.forEach(P => { P.discardTurn = 0; P.discardN = 0; P.energy = 0; P.isAI = true; P.aiLevel = 'normal'; P.aiStyle = null; P.tune = {}; P.life = 40; P.hand.length = 0; P.command.length = 0; P.gy.length = 0; P.exile.length = 0; P.pool = []; P.library.length = 0; for (let i = 0; i < 30; i++) P.library.push(makeObj(C['Island'], P.i)); });
            };
            const put = (P, n) => { const o = T.put(P, C[n]); o.sick = false; return o; };
            const give = (P, n) => { const o = makeObj(C[n], P.i); P.hand.push(o); return o; };
            const toGy = (P, n) => { const o = makeObj(C[n], P.i); P.gy.push(o); return o; };
            const lib = (P, n) => { const o = makeObj(C[n], P.i); P.library.push(o); return o; };
            const settle2 = async () => { sba(); await settle(); sba(); await settle(); };
            
            const Cc = G.players[2];
            const cast = async (P, n) => { const o = give(P, n); P.hand.includes(o) && await castSpell(P, o); await settle2(); return o; };
            const lands = (P, list) => list.map(n => { const o = put(P, n); o.tapped = false; return o; });
            reset(); { const hh = put(A, 'Hearthhull, the Worldseed'); lands(A, ['Mountain', 'Forest']); const a = Rx(hh).acts.find(z => z.cost.sacPerm === 'land'); ok('Hearthhull: needs two charge counters', a && !canActivate(A, hh, a), []); hh.ctr.charge = 2; ok('Hearthhull: the ability works at 2+', a && !!canActivate(A, hh, a), []); const h0 = A.hand.length; await activate(A, hh, a); await settle2(); ok('Hearthhull: draws two cards and allows an additional land', A.hand.length === h0 + 2 && A.extraLandTurn === G.turn && A.extraLandN === 1, [A.hand.length - h0, A.extraLandN]); }
            reset(); { const hh = put(A, 'Hearthhull, the Worldseed'); hh.ctr.charge = 7; const m = put(A, 'Mountain'); const l0 = B.life; fire('sacrificed', { o: m }); await settle2(); ok('Hearthhull: no drain below 8 counters', B.life === l0, []); hh.ctr.charge = 8; fire('sacrificed', { o: m }); await settle2(); ok('Hearthhull: each opponent loses 2 life when I sacrifice a land at 8+', B.life === l0 - 2, [B.life]); }
            reset(); { const ww = put(A, 'Eumidian Wastewaker'); A.hand.length = 0; B.hand.length = 0; A.hand.push(makeObj(C['Mountain'], A.i)); B.hand.push(makeObj(C['Forest'], B.i)); A.library.push(makeObj(C['Forest'], A.i), makeObj(C['Forest'], A.i), makeObj(C['Forest'], A.i)); G.attackers = [ww.uid]; G.defender = 1; ww.atkTo = 1; await CMD.ec_wastewaker(A, {}, null, ww); ok('Eumidian Wastewaker: both discard a land and I draw a card for each', A.hand.length === 2 && B.hand.length === 0, [A.hand.length, B.hand.length]); }
            reset(); { const ev = put(A, 'Evendo Brushrazer'); const x = put(A, 'Grizzly Bears'); A.library.length = 0; const top = makeObj(C['Mountain'], A.i); const nl = makeObj(C['Hill Giant'], A.i); A.library.push(nl, top); fire('sacrificed', { o: x }); await settle2(); ok('Evendo Brushrazer: exiles the top card when I sacrifice a nontoken permanent', A.exile.includes(top) && top.ecBrushBy === ev.uid, [A.exile.length]); G.active = A.i; ok('Evendo Brushrazer: the exiled land can be played this turn', extraLandZones(A).includes(top), []); A.ecSacNT = 0; ok('Evendo Brushrazer: but not before sacrificing this turn', !extraLandZones(A).includes(top), []); }
            reset(); { const bp = put(A, 'Baloth Prime'); bp.tapped = true; bp.ctr.stun = 2; const m = put(A, 'Mountain'); fire('sacrificed', { o: m }); await settle2(); ok('Baloth Prime: a tapped 4/4 Beast when I sacrifice a land', A.bf.some(x => x.token && pow(x) === 4 && x.tapped), []); ok('Baloth Prime: a stun counter is removed instead of untapping it', bp.tapped && bp.ctr.stun === 1, [bp.ctr]); bp.ctr.stun = 0; fire('sacrificed', { o: m }); await settle2(); ok('Baloth Prime: untaps with no stun counter', !bp.tapped, []); }
            reset(); { const sw = put(A, 'Scouring Swarm'); const m = put(A, 'Mountain'); fire('sacrificed', { o: m }); await settle2(); ok('Scouring Swarm: a tapped 1/1 flying Insect with few lands in the graveyard', A.bf.some(x => x.token && x.tapped && pow(x) === 1 && x.card.name === 'Insect'), []); for (let i = 0; i < 7; i++) A.gy.push(makeObj(C['Mountain'], A.i)); fire('sacrificed', { o: m }); await settle2(); ok('Scouring Swarm: a copy of itself with seven land cards in the graveyard', A.bf.some(x => x.token && x.card.name === 'Scouring Swarm' && x.tapped), []); }
            reset(); { const hy = put(A, 'Eumidian Hatchery'); hy.tapped = false; const l0 = A.life; const plan = planPayment(A, parseCost('{B}')); ok('Eumidian Hatchery: pays {B} with 1 life', !!plan && plan.some(x => x === hy), []); plan.forEach(x => tapSource(A, x)); ok('Eumidian Hatchery: a hatchling counter when tapped for mana', hy.ctr.hatchling === 1 && A.life === l0 - 1, [hy.ctr, A.life]); hy.ctr.hatchling = 3; leaveBattlefield(hy, 'gy'); await settle2(); ok('Eumidian Hatchery: Insects for each hatchling counter when it dies', A.bf.filter(x => x.token && x.card.name === 'Insect').length === 3, [A.bf.length]); }
            reset(); { A.gy.push(makeObj(C['Mountain'], A.i), makeObj(C['Forest'], B.i)); B.gy.push(makeObj(C['Forest'], B.i)); lands(A, ['Forest', 'Forest', 'Forest', 'Forest']); const vc = await cast(A, 'Centaur Vinecrasher'); ok('Centaur Vinecrasher: enters with a counter for each land card in all graveyards', A.bf.includes(vc) && vc.counters === 3, [vc.counters]); }
            reset(); { const vc = toGy(A, 'Centaur Vinecrasher'); sba(); lands(A, ['Forest', 'Forest']); const lc = toGy(A, 'Mountain'); await settle2(); await settle2(); ok('Centaur Vinecrasher: a land card reaching a graveyard lets me pay {G}{G} to return it', A.hand.includes(vc), [A.hand.length, A.gy.length]); }
            reset(); { lands(A, ['Forest', 'Forest', 'Forest', 'Forest']); const lf = give(A, 'Loamcrafter Faun'); A.hand.length = 0; const l1 = makeObj(C['Mountain'], A.i), l2 = makeObj(C['Forest'], A.i); A.hand.push(l1, l2); const g1 = toGy(A, 'Hill Giant'), g2 = toGy(A, 'Grizzly Bears'); const f = put(A, 'Loamcrafter Faun'); await CMD.ec_faun(A, {}, null, f); ok('Loamcrafter Faun: discards lands and returns that many nonland permanent cards', A.hand.length === 2 && A.hand.filter(c => c === l1 || c === l2).length === 1 && (A.hand.includes(g1) || A.hand.includes(g2)), [A.hand.map(c => c.card.name)]); }
            reset(); { const kv = put(A, 'Korvold, Fae-Cursed King'); const x = put(A, 'Grizzly Bears'); const h0 = A.hand.length; await CMD.ec_korvoldSac(A, {}, null, kv); await settle2(); ok('Korvold: sacrifices another permanent, gets a counter and draws a card', !onBf(x.uid) && kv.counters === 1 && A.hand.length === h0 + 1, [kv.counters, A.hand.length - h0]); }
            reset(); { const sg = put(A, 'Soul of Windgrace'); const m = toGy(B, 'Forest'); await CMD.ec_soulLand(A, {}, null, sg); ok('Soul of Windgrace: puts a land card from a graveyard onto the battlefield tapped', A.bf.some(x => x.card.name === 'Forest' && x.tapped), []); A.hand.length = 0; A.hand.push(makeObj(C['Mountain'], A.i)); lands(A, ['Forest', 'Mountain', 'Swamp']); const a = Rx(sg).acts.find(z => /gain 3/.test(z.text)); const life0 = A.life; await activate(A, sg, a); await settle2(); ok('Soul of Windgrace: discards a land to gain 3 life', A.life === life0 + 3 && A.hand.length === 0, [A.life - life0]); const a3 = Rx(sg).acts.find(z => /indestructible/.test(z.text)); ok('Soul of Windgrace: no land to discard means no ability', !!a3 && !canActivate(A, sg, a3), [Rx(sg).acts.map(z => z.text)]); }
            reset(); { const wr = give(A, "Worldsoul's Rage"); const l1 = makeObj(C['Mountain'], A.i), l2 = makeObj(C['Forest'], A.i); A.hand.push(l1); A.gy.push(l2); const l0 = B.life; await CMD.ec_rage(A, { x: 2 }, { p: B }, wr); ok("Worldsoul's Rage: X damage and up to X lands from hand and graveyard", B.life === l0 - 2 && A.bf.includes(l1) && A.bf.includes(l2) && l1.tapped && l2.tapped, [B.life, A.bf.length]); }
            reset(); { const sk = put(A, 'Sprouting Goblin'); sk.kicked = true; A.library.length = 0; const isl = makeObj(C['Island'], A.i); A.library.push(makeObj(C['Hill Giant'], A.i), isl); await CMD.ec_sproutingGoblin(A, {}, null, sk); ok('Sprouting Goblin: kicked, it searches for a land with a basic land type', A.hand.includes(isl), []); }
            reset(); { const gk = put(A, 'Groundskeeper'); lands(A, ['Forest', 'Forest']); const bl = toGy(A, 'Forest'); const a = Rx(gk).acts[0]; await activate(A, gk, a); await settle2(); ok('Groundskeeper: returns a basic land card from the graveyard to my hand', A.hand.includes(bl), [A.hand.length, A.gy.length, !!canActivate(A, gk, a), (G.log || []).slice(-4)]); }

            reset(); { const ds = toGy(A, 'Dakmor Salvage'); A.library.length = 0; for (let i = 0; i < 20; i++) A.library.push(makeObj(C['Mountain'], A.i)); A.hand.length = 0; for (let i = 0; i < 4; i++) A.hand.push(makeObj(C['Forest'], A.i)); const g0 = A.gy.length; drawCards(A, 1); ok('Dakmor Salvage: the computer dredges 2 instead of drawing', A.hand.includes(ds) && A.hand.length === 5 && A.gy.length === g0 - 1 + 2 && A.library.length === 18, [A.hand.length, A.gy.length, A.library.length]); }
            reset(); { const ds = toGy(A, 'Dakmor Salvage'); A.library.length = 0; for (let i = 0; i < 20; i++) A.library.push(makeObj(C['Mountain'], A.i)); A.hand.length = 0; A.hand.push(makeObj(C['Forest'], A.i)); drawCards(A, 1); ok('Dakmor Salvage: the computer with a small hand draws normally', !A.hand.includes(ds) && A.hand.length === 2, [A.hand.length]); }
            reset(); { const ds = toGy(A, 'Dakmor Salvage'); A.library.length = 0; A.library.push(makeObj(C['Mountain'], A.i)); A.hand.length = 0; for (let i = 0; i < 4; i++) A.hand.push(makeObj(C['Forest'], A.i)); ok('Dredge: not possible with fewer cards in the library than the dredge number', ecDredgeCards(A).length === 0, []); }
            reset(); { const ds = toGy(A, 'Dakmor Salvage'); A.isAI = false; A.library.length = 0; for (let i = 0; i < 10; i++) A.library.push(makeObj(C['Mountain'], A.i)); const pc0 = pickCard; let asked = 0; pickCard = async (P, pool) => { asked++; return pool[0]; }; const left = await ecDredgePrompt(A, 2); pickCard = pc0; ok('Dredge: a person is asked and the dredged draw is replaced (one left to draw)', asked === 1 && left === 1 && A.hand.includes(ds) && A.library.length === 8, [asked, left, A.library.length]); A.isAI = true; }

            reset(); { G.attackers = []; ok('No broken invariants', T.invariants().length === 0, T.invariants()); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('eoc2', results, []);
    writeOut('eoc2', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
