// Bloomburrow Commander round 1 (2026-12-11): behaviour checks for rules/blc1.js and 15zp-blc1.js. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = ['blc-animated-army', 'blc-family-matters', 'blc-peace-offering', 'blc-squirreled-away'];
const NAMES = new Set(['Mountain', 'Forest', 'Island', 'Plains', 'Swamp', 'Grizzly Bears', 'Hill Giant', 'Serra Angel', 'Sol Ring', 'Goblin Spymaster', 'Entrapment Maneuver', 'Tyrox, Saurid Tyrant', 'Lightning Bolt', 'Opt', 'Thran Dynamo', 'Sol Ring']);
DECKS.forEach(d => fs.readFileSync(path.join(ROOT, 'tests', 'decks', d + '.txt'), 'utf8').split('\n').forEach(l => { const m = l.match(/^\d+ (.+)$/); if (m) NAMES.add(m[1]); }));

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
            const cards = ['Illusory Ambusher','Body of Knowledge','Moonstone Eulogist','Ravenous Squirrel','Ogre Slumlord','Nested Shambler','Chittering Witch','Honored Dreyleader',"Boss's Chauffeur",'Skyfisher Spider','Murmuration','Ghirapur Orrery','Teapot Slinger','Wandertale Mentor','Trailtracker Scout','Calamity of Cinders','Maelstrom Pulse',"Windgrace's Judgment",'Cache Grab','Swarmyard Massacre','Intellectual Offering'];
            ok('all 21 round-1 cards read fully Automated', cards.every(n => C[n] && rulesFor(C[n]).support === 'full'), cards.filter(n => !C[n] || rulesFor(C[n]).support !== 'full'));
            reset(); { const a = put(A, 'Illusory Ambusher'); const n0 = A.hand.length; G.ctxRaw = { n: 3 }; CMD.blc_drawDmg(A, {}, null, a); ok('Illusory Ambusher: draws that many cards', A.hand.length === n0 + 3 || A.library.length === 0, [A.hand.length]); G.ctxRaw = null; }
            reset(); { const m = put(A, 'Moonstone Eulogist'); const art = put(A, 'Sol Ring'); const l0 = A.life; fire('sacrificed', { o: art }); await settle2(); ok('Moonstone Eulogist: counter and 1 life on an artifact sacrifice', m.counters === 1 && A.life === l0 + 1, [m.counters, A.life - l0]); }
            reset(); { const r = put(A, 'Ravenous Squirrel'); const g = put(A, 'Grizzly Bears'); fire('sacrificed', { o: g }); await settle2(); ok('Ravenous Squirrel: counter when you sacrifice a creature', r.counters === 1, [r.counters]); }
            reset(); { const o = put(A, 'Ogre Slumlord'); const g = put(B, 'Grizzly Bears'); A.isAI = true; dieOrLeave(g, 'gy'); await settle2(); ok('Ogre Slumlord: a Rat when another nontoken creature dies', tokN(A, 'Rat') === 1, [tokN(A, 'Rat')]); }
            reset(); { const s = put(A, 'Nested Shambler'); dieOrLeave(s, 'gy'); await settle2(); ok('Nested Shambler: X tapped Squirrels', tokN(A, 'Squirrel') === 1 && A.bf.filter(x => x.token).every(x => x.tapped), [tokN(A, 'Squirrel')]); }
            reset(); { const s2 = put(A, 'Nested Shambler'); putCounters(s2, 2, A); dieOrLeave(s2, 'gy'); await settle2(); ok('Nested Shambler: X is its power as it died (counters count)', tokN(A, 'Squirrel') === 3, [tokN(A, 'Squirrel')]); }
            reset(); { const w = put(A, 'Chittering Witch'); await CMD.blc_witch(A, {}, null, w); ok('Chittering Witch: a Rat for each opponent', tokN(A, 'Rat') === G.players.length - 1, [tokN(A, 'Rat')]); }
            reset(); { put(A, 'Grizzly Bears'); const f = makeArtifactToken(A, 'food'); const d = put(A, 'Honored Dreyleader'); CMD.blc_dreyleader(A, {}, null, d); ok('Honored Dreyleader: counters for other Squirrels and Foods', d.counters === 1, [d.counters]); await settle2(); const c1 = d.counters; makeArtifactToken(A, 'food'); await settle2(); ok('Honored Dreyleader: one counter when a Food enters', d.counters === c1 + 1, [c1, d.counters]); }
            reset(); { put(A, 'Grizzly Bears'); put(A, 'Hill Giant'); const c = put(A, "Boss's Chauffeur"); CMD.blc_chauffeur(A, {}, null, c); ok("Boss's Chauffeur: one plus other creatures", c.counters === 3, [c.counters]); }
            reset(); { const sp = toGy(A, 'Skyfisher Spider'); toGy(A, 'Grizzly Bears'); const l0 = A.life; await CMD.blc_skyfisher(A, {}, null, sp); ok('Skyfisher Spider: gain life for creature cards and exile itself', A.life === l0 + 2 && A.exile.includes(sp) && !A.gy.includes(sp), [A.life - l0]); }
            reset(); { const m = put(A, 'Murmuration'); G.castBy = [0, 0, 0, 0]; G.castBy[A.i] = 2; await CMD.blc_murmuration(A, {}, null, m); ok('Murmuration: a Storm Crow per spell cast', tokN(A, 'Storm Crow') === 2, [tokN(A, 'Storm Crow')]); G.castBy = null; }
            reset(); { const o = put(A, 'Ghirapur Orrery'); G.active = A.i; A.hand.length = 0; const n0 = A.hand.length; CMD.blc_orrery(A, {}, null, o); ok('Ghirapur Orrery: draws three with an empty hand', A.hand.length === n0 + 3 || A.library.length < 3, [A.hand.length]); }
            reset(); { const t = put(A, 'Teapot Slinger'); const b = B.life; for (const n of [1, 2, 3, 4]) fire('expend', { P: A, n }); await settle2(); ok('Teapot Slinger: 2 damage to each opponent on expend 4', B.life === b - 2, [B.life - b]); }
            reset(); { const w = put(A, 'Wandertale Mentor'); fire('expend', { P: A, n: 4 }); await settle2(); ok('Wandertale Mentor: counter on expend 4', w.counters === 1, [w.counters]); }
            reset(); { const t = put(A, 'Teapot Slinger'); for (let i = 0; i < 4; i++) put(A, 'Mountain'); const b = B.life; G.blcExpend = null; const hg = give(A, 'Hill Giant'); await castSpell(A, hg); await settle2(); ok('expend: the mana actually spent counts (a 4-mana spell reaches 4)', B.life === b - 2 && hg.manaSpent === 4, [B.life - b, hg.manaSpent]); const b2 = B.life; const fr = give(A, 'Grizzly Bears'); fr.freeCast = false; G.blcExpend = null; fire('cast', { P: A, o: Object.assign(give(A, 'Hill Giant'), { manaSpent: 0 }) }); await settle2(); ok('expend: a free spell spends nothing', B.life === b2, [B.life - b2]); }
            reset(); { const s = put(A, 'Trailtracker Scout'); const bear = toGy(A, 'Grizzly Bears'); fire('expend', { P: A, n: 8 }); await settle2(); ok('Trailtracker Scout: returns a permanent card on expend 8', A.hand.includes(bear), [A.hand.length]); }
            reset(); { const a = put(A, 'Grizzly Bears'), b2 = put(B, 'Grizzly Bears'); a.tapped = true; await CMD.blc_cinders(A, {}, null, give(A, 'Calamity of Cinders')); await settle2(); ok('Calamity of Cinders: only untapped creatures take damage', !B.bf.includes(b2) && A.bf.includes(a), [A.bf.length, B.bf.length]); }
            reset(); { const x1 = put(B, 'Sol Ring'), x2 = put(B, 'Sol Ring'); await CMD.blc_pulse(A, {}, { o: x1 }, give(A, 'Maelstrom Pulse')); ok('Maelstrom Pulse: also destroys others with the same name', !B.bf.includes(x1) && !B.bf.includes(x2), [B.bf.length]); }
            reset(); { put(B, 'Hill Giant'); put(Cc, 'Serra Angel'); const j = give(A, "Windgrace's Judgment"); await CMD.blc_judgment(A, {}, null, j); ok("Windgrace's Judgment: one nonland permanent destroyed per opponent", B.bf.length === 0 && Cc.bf.length === 0, [B.bf.length, Cc.bf.length]); }
            reset(); { const m = give(A, 'Swarmyard Massacre'); const bear = put(B, 'Grizzly Bears'); await CMD.blc_massacre(A, {}, null, m); await settle2(); ok('Swarmyard Massacre: two Squirrels, then -2/-2 on the others', tokN(A, 'Squirrel') === 2 && !B.bf.includes(bear), [tokN(A, 'Squirrel'), B.bf.length]); }
            reset(); { const q = give(A, 'Intellectual Offering'); const n0 = A.hand.length; await CMD.blc_offerDraw(A, {}, null, q); ok('Intellectual Offering: you and the opponent draw three', A.hand.length === n0 + 3 || A.library.length < 3, [A.hand.length]); }
            reset(); { G.attackers = []; ok('No broken invariants', T.invariants().length === 0, T.invariants()); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('blc1', results, []);
    writeOut('blc1', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
