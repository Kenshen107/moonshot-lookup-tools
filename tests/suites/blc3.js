// Bloomburrow Commander blc3 (2026-12-11): behaviour checks for rules/blc3.js and 15zp-blc3.js. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = ['blc-animated-army', 'blc-family-matters', 'blc-peace-offering', 'blc-squirreled-away'];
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
            const tokN = (P, nm) => P.bf.filter(x => x.token && x.card.name.includes(nm)).length;
            const gifted = (src, to, kind) => { src.giftPromised = true; src.giftTo = to.i; };
            reset(); { const d = give(A, 'Wear Down'); d.giftPromised = true; d.giftTo = B.i; const h0 = B.hand.length; B.library.push(makeObj(C['Mountain'], B.i)); ok('Wear Down: reads as a gift spell', Rx(d).gift === 'card', [Rx(d).gift]);
              await giftGive(A, d); ok('a promised gift of a card: the chosen opponent draws', B.hand.length === h0 + 1, [B.hand.length - h0]); }
            reset(); { const o = give(A, 'Octomancer'); gifted(o, B); ok('Octomancer: reads as a gift of an Octopus', Rx(o).gift === 'octopus', [Rx(o).gift]); await giftGive(A, o); const oc = B.bf.find(x => x.token && /Octopus/.test(x.card.name)); ok('gift of an Octopus: an 8/8 for the opponent', !!oc && pow(oc) === 8 && tou(oc) === 8, [oc && pow(oc)]); }
            reset(); { const o = give(A, 'Octomancer'); o.giftPromised = true; o.giftTo = Cc.i; const e0 = (G.extraQ || []).length; Rx(o).gift && (o.card = o.card); G.extraQ = []; const z = give(A, 'Perch Protection'); z.giftPromised = true; z.giftTo = Cc.i; await giftGive(A, z); ok('gift of an extra turn: queued for the chosen opponent', G.extraQ.length === 1 && G.extraQ[0] === Cc.i, [JSON.stringify(G.extraQ)]); G.extraQ = []; }
            reset(); { for (const k of ['treasure', 'food']) { const o = give(A, 'Wear Down'); o.giftPromised = true; o.giftTo = B.i; const r = Rx(o); const was = r.gift; r.gift = k; await giftGive(A, o); r.gift = was; } ok('gifts of a Treasure and a Food', B.bf.some(x => /Treasure/.test(x.card.type)) && B.bf.some(x => /Food/.test(x.card.type)), []); const o2 = give(A, 'Wear Down'); o2.giftPromised = true; o2.giftTo = B.i; const r2 = Rx(o2), was2 = r2.gift; r2.gift = 'fish'; await giftGive(A, o2); r2.gift = was2; const fish = B.bf.find(x => x.token && /Fish/.test(x.card.name)); ok('gift of a tapped Fish', !!fish && fish.tapped, []); }
            reset(); { const g = put(A, 'Jolly Gerbils'); const d = give(A, 'Wear Down'); d.giftPromised = true; d.giftTo = B.i; const h0 = A.hand.length; await giftGive(A, d); await settle2(); ok('Jolly Gerbils: draw a card when you give a gift', A.hand.length === h0 + 1, [A.hand.length - h0]); }
            reset(); { const wd = give(A, 'Wear Down'); const x1 = put(B, 'Sol Ring'), x2 = put(B, 'Sol Ring'); await settle2(); wd.giftPromised = false; G.curMulti = { cmd: { blc_wearDown: [x1] } }; await CMD.blc_wearDown(A, {}, null, wd); G.curMulti = null; ok('Wear Down: destroys one target without the gift', !B.bf.includes(x1) && B.bf.includes(x2), [B.bf.length]);
              const wd2 = give(A, 'Wear Down'); wd2.giftPromised = true; wd2.giftTo = B.i; const x3 = put(B, 'Sol Ring'); const h0 = B.hand.length; B.library.push(makeObj(C['Mountain'], B.i)); G.curMulti = { cmd: { blc_wearDown: [x2, x3] } }; await CMD.blc_wearDown(A, {}, null, wd2); G.curMulti = null; ok('Wear Down: destroys two targets with the gift, and the opponent draws', !B.bf.includes(x2) && !B.bf.includes(x3) && B.hand.length === h0 + 1, [B.bf.length, B.hand.length - h0]);
              const wd3 = give(A, 'Wear Down'); const gone = put(B, 'Sol Ring'); G.curMulti = { cmd: { blc_wearDown: [gone] } }; leaveBattlefield(gone, 'gy'); wd3.giftPromised = true; wd3.giftTo = B.i; const h1 = B.hand.length; await CMD.blc_wearDown(A, {}, null, wd3); G.curMulti = null; ok('Wear Down: no legal target means no gift is given', B.hand.length === h1, [B.hand.length - h1]); }
            reset(); { const pr = give(A, 'Peerless Recycling'); const c1 = toGy(A, 'Grizzly Bears'), c2 = toGy(A, 'Hill Giant'); pr.giftPromised = true; pr.giftTo = B.i; B.library.push(makeObj(C['Mountain'], B.i)); const h0 = B.hand.length; G.curMulti = { cmd: { blc_recycle: [c1, c2] } }; await CMD.blc_recycle(A, {}, null, pr); G.curMulti = null; ok('Peerless Recycling: two permanent cards back with the gift', A.hand.includes(c1) && A.hand.includes(c2) && B.hand.length === h0 + 1, [A.hand.length]); }
            reset(); { const lp = give(A, "Long River's Pull"); ok("Long River's Pull: counters a creature spell without the gift", spellEffects(lp).some(e => e.t === 'counter' && e.filter === 'creature'), []); lp.giftPromised = true; ok("Long River's Pull: counters any spell with the gift", spellEffects(lp).some(e => e.t === 'counter' && e.filter === 'any'), []); }
            reset(); { const pp = give(A, 'Perch Protection'); pp.giftPromised = true; pp.giftTo = B.i; put(A, 'Mountain'); const bear = put(A, 'Grizzly Bears'); G.extraQ = []; await CMD.blc_perch(A, {}, null, pp); ok('Perch Protection: four Birds and then everything phases out', tokN(A, 'Bird') === 0 && (A.phased || []).filter(x => x.token).length === 4 && (A.phased || []).length >= 6 && A.bf.length === 0, [A.bf.length, (A.phased || []).length]); ok('Perch Protection: protection from everything and a locked life total until your next turn', A.protAll > G.turn && A.lifeLock === A.protAll, [A.protAll, G.turn]); ok('Perch Protection: the opponent gets the extra turn', G.extraQ[0] === B.i, [JSON.stringify(G.extraQ)]);
              G.extraQ = []; A.protAll = 0; A.lifeLock = 0; A.phased = []; }
            reset(); { const pp = give(A, 'Perch Protection'); pp.giftPromised = false; await CMD.blc_perch(A, {}, null, pp); ok('Perch Protection: without the gift just four Birds', tokN(A, 'Bird') === 4 && !A.protAll && A.bf.length === 4 && !(A.phased || []).length, [A.bf.length]); ok('Perch Protection: it exiles itself', Rx(pp).spell.some(e => e.t === 'exileSelf'), []); }
            reset(); { const om = put(A, 'Octomancer'); await applyEffect(A, { t: 'token', n: 1, p: 2, q: 2, name: 'blue Bird', kw: ['flying'] }, null, om); await settle2(); const bird = A.bf.find(x => x.token && /Bird/.test(x.card.name)); ok('Octomancer: the new token is a legal target', permMatches(bird, 'blc:tokenEntered', A), []); await CMD.blc_octoCopy(A, {}, { o: bird }, om); const birds = A.bf.filter(x => x.token && /Bird/.test(x.card.name)); ok('Octomancer: a copy with the same name, size and flying', birds.length === 2 && birds.every(b => pow(b) === 2 && tou(b) === 2 && has(b, 'flying')), [birds.length, birds.map(b => pow(b) + '/' + tou(b))]); }
            reset(); { const j = give(A, "Windgrace's Judgment"); const bp = put(B, 'Hill Giant'), cp = put(Cc, 'Serra Angel'); put(B, 'Mountain'); const pre = AI_PRE.blc_judgment(A, j); ok("Windgrace's Judgment: the computer picks one nonland permanent per opponent as it casts", pre.length === 2 && pre.includes(bp) && pre.includes(cp), [pre.length]); G.curMulti = { cmd: { blc_judgment: pre } }; await CMD.blc_judgment(A, {}, null, j); G.curMulti = null; ok("Windgrace's Judgment: both are destroyed", !B.bf.includes(bp) && !Cc.bf.includes(cp), []); }
            reset(); { const k = put(A, 'Kodama of the East Tree'); give(A, 'Serra Angel'); const b1 = give(A, 'Grizzly Bears'), b2 = give(A, 'Grizzly Bears'); const hg = put(A, 'Hill Giant'); await settle2(); ok('Kodama: puts a permanent card of equal or lesser mana value onto the battlefield', A.bf.filter(x => x.card.name === 'Grizzly Bears').length === 1, [A.bf.filter(x => x.card.name === 'Grizzly Bears').length]); ok('Kodama: not the card that is too expensive', !A.bf.some(x => x.card.name === 'Serra Angel'), []); ok('Kodama: no chain from the permanent it put in', A.hand.filter(x => x.card.name === 'Grizzly Bears').length === 1, [A.hand.filter(x => x.card.name === 'Grizzly Bears').length]); }
            reset(); { const bt = beginTurn; beginTurn = () => {}; G.active = A.i; G.extraQ = [Cc.i]; G.baseActive = null; await endTurn(A); ok('an extra turn for another player: they take the next turn', G.active === Cc.i, [G.active]); await endTurn(Cc); ok('then the turn order goes on from the player whose turn it was', G.active === B.i && (G.baseActive === null || G.baseActive === undefined), [G.active, G.baseActive]); beginTurn = bt; G.active = 0; }

            reset(); { G.attackers = []; ok('No broken invariants', T.invariants().length === 0, T.invariants()); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('blc3', results, []);
    writeOut('blc3', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
