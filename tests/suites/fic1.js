// Bloomburrow Commander fic1 (2026-12-11): behaviour checks for rules/fic1.js and 15zp-fic1.js. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = ['fic-counter-blitz', 'fic-limit-break', 'fic-revival-trance', 'fic-scions-spellcraft'];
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
            reset(); { const td = put(A, 'Tidus, Yuna\'s Guardian'); const a = put(A, 'Grizzly Bears'), b = put(A, 'Hill Giant'); a.counters = 2; G.curMulti = { cmd: { ff_tidusMove: { from: a, to: b } } }; await CMD.ff_tidusMove(A, {}, null, td); G.curMulti = null; ok('Tidus: moves a counter between two creatures', a.counters === 1 && b.counters === 1, [a.counters, b.counters]); }
            reset(); { const ck = put(A, 'Chocobo Knights'); const c = put(A, 'Grizzly Bears'); c.counters = 1; const d = put(A, 'Hill Giant'); CMD.ff_chocobo(A, {}, null, ck); ok('Chocobo Knights: double strike for creatures with counters', has(c, 'double strike') && !has(d, 'double strike'), []); }
            reset(); { const gl = put(A, 'Gatta and Luzzu'); const c = put(A, 'Hill Giant'); G.curMulti = { cmd: { ff_gatta: c } }; CMD.ff_gatta(A, {}, null, gl); G.curMulti = null; damage(c, 3, put(B, 'Grizzly Bears')); ok('Gatta and Luzzu: damage is prevented and becomes counters', c.counters === 3 && c.dmg === 0, [c.counters, c.dmg]); }
            reset(); { const pm = give(A, 'Protection Magic'); const x = put(A, 'Grizzly Bears'); G.curMulti = { cmd: { ff_protection: [x] } }; CMD.ff_protection(A, {}, null, pm); G.curMulti = null; ok('Protection Magic: a shield counter', x.ctr.shield === 1, []); }
            reset(); { const tr = put(A, 'Tromell, Seymour\'s Butler'); const x = put(A, 'Grizzly Bears'); await settle2(); ok('Tromell: other nontoken creatures enter with an extra +1/+1 counter', x.counters === 1, [x.counters]); }
            reset(); { const sm = put(A, 'Maester Seymour'); const x = put(A, 'Grizzly Bears'); G.curMulti = { cmd: { ff_seymour: x } }; CMD.ff_seymour(A, {}, null, sm); G.curMulti = null; ok('Maester Seymour: counters equal to its power', x.counters === pow(sm), [x.counters, pow(sm)]); }
            reset(); { const bp = put(A, 'Bane of Progress'); put(B, 'Forge of Heroes'); const fr = put(B, 'Fight Rigging'); CMD.ff_bane(A, {}, null, bp); ok('Bane of Progress: destroys artifacts and enchantments, counters per permanent', bp.counters >= 1 && !onBf(fr.uid), [bp.counters]); }
            reset(); { const fm = put(A, 'Fathom Mage'); ok('Fathom Mage: draws when a +1/+1 counter is put on it', TRIG_FN.ff_selfPlusCounter(fm, { o: fm, n: 1 }), []); }
            reset(); { const sn = put(A, 'Sin, Unending Cataclysm'); const x = put(B, 'Grizzly Bears'); x.counters = 3; G.curMulti = { cmd: { ff_sin: [x] } }; await CMD.ff_sin(A, {}, null, sn); G.curMulti = null; ok('Sin: removes the counters and gets twice as many', x.counters === 0 && sn.counters === 6, [sn.counters]); }
            reset(); { const dd = give(A, 'Endless Detour'); const x = put(B, 'Hill Giant'); B.isAI = true; G.curMulti = { cmd: { ff_detour: { kind: 'perm', o: x } } }; await CMD.ff_detour(A, {}, null, dd); G.curMulti = null; ok('Endless Detour: the owner puts it into their library', !onBf(x.uid) && B.library.includes(x), []); }
            reset(); { const dd = give(A, 'Endless Detour'); const x = put(B, 'Hill Giant'); x.isCommander = true; B.isAI = true; G.curMulti = { cmd: { ff_detour: { kind: 'perm', o: x } } }; await CMD.ff_detour(A, {}, null, dd); G.curMulti = null; ok('Endless Detour on a commander: it is in the command zone only, not in the library too', B.command.includes(x) && !B.library.includes(x), [B.command.length]); }
            reset(); { const yw = give(A, 'Yuna\'s Whistle'); A.library.length = 0; A.library.push(makeObj(C['Hill Giant'], A.i), makeObj(C['Mountain'], A.i)); const x = put(A, 'Grizzly Bears'); G.curMulti = { cmd: { ff_whistle: x } }; await CMD.ff_whistle(A, {}, null, yw); G.curMulti = null; ok("Yuna's Whistle: the creature goes to hand and counters equal its mana value", A.hand.some(c => c.card.name === 'Hill Giant') && x.counters === 4, [x.counters]); }
            reset(); { const yd = give(A, "Yuna's Decision"); const g = toGy(A, 'Hill Giant'); G.curMulti = { cmd: { ff_decision: { mode: 1, picks: [g] } } }; await CMD.ff_decision(A, {}, null, yd); G.curMulti = null; ok("Yuna's Decision: return permanent cards to hand", A.hand.includes(g), []); }
            reset(); { const tf = put(A, 'Together Forever'); const x = put(A, 'Grizzly Bears'); x.counters = 1; G.curMulti = null; CMD.ff_together(A, {}, { o: x }, tf); dieOrLeave(x, 'gy'); await settle2(); ok('Together Forever: the creature returns to hand when it dies', A.hand.includes(x), []); }

            const atk = async (P, list) => { list.forEach(g => { g.atkTo = 1; g.sick = false; }); G.attackers = list.map(g => g.uid); G.defender = 1; G.active = P.i; fire('attacks', { list }); await settle2(); };
            reset(); { const ck = put(A, 'Chocobo Knights'); const x = put(A, 'Grizzly Bears'); x.counters = 1; await atk(A, [x]); ok('Chocobo Knights: the real attack event gives creatures with counters double strike', has(x, 'double strike'), []); }
            reset(); { G.attackers = []; ok('No broken invariants', T.invariants().length === 0, T.invariants()); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('fic1', results, []);
    writeOut('fic1', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
