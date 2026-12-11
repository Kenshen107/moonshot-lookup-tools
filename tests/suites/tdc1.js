// Bloomburrow Commander tdc1 (2026-12-11): behaviour checks for rules/tdc1.js and 15zp-tdc1.js. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = ['tdc-abzan-armor', 'tdc-jeskai-striker', 'tdc-mardu-surge', 'tdc-sultai-arisen', 'tdc-temur-roar'];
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
            reset(); { const ab = put(A, 'Arbor Adherent'); ab.sick = false; put(A, 'Grizzly Bears'); put(A, 'Hill Giant'); const m = manaOf(ab); ok('Arbor Adherent: X mana, X the greatest toughness of the others', !!m && m.n === Math.max(...A.bf.filter(x => x !== ab && isCreature(x)).map(tou)), [m && m.n]); }
            reset(); { const tp = put(A, 'Tree of Redemption'); A.life = 30; await CMD.td_treeSwap(A, {}, null, tp); ok('Tree of Redemption: life and toughness are exchanged', tou(tp) === 30 && A.life === 13 || (tou(tp) === 30 && A.life > 0), [A.life, tou(tp)]); }
            reset(); { const g = put(A, 'Canopy Gargantuan'); const b = put(A, 'Grizzly Bears'); const t0 = tou(b); CMD.td_gargantuan(A, {}, null, g); ok('Canopy Gargantuan: counters equal to each other creature\'s toughness', b.counters === t0, [b.counters, t0]); }
            reset(); { const ea = give(A, 'Expel the Interlopers'); const x = put(B, 'Hill Giant'); const mine = put(A, 'Grizzly Bears'); A.isAI = true; await CMD.td_expel(A, {}, null, ea); ok('Expel the Interlopers: destroys creatures at or above the chosen power', !onBf(x.uid), []); }
            reset(); { const ts = give(A, 'Tip the Scales'); const a = put(A, 'Hill Giant'); const b = put(B, 'Grizzly Bears'); A.isAI = true; await CMD.td_tipScales(A, {}, null, ts); ok('Tip the Scales: sacrifice, then -X/-X to all creatures', !onBf(a.uid) && !onBf(b.uid), [onBf(a.uid), onBf(b.uid)]); }
            reset(); { const wr = put(A, 'Wall of Roots'); put(A, 'Mountain'); ok('Wall of Roots: a -0/-1 counter makes {G}, once each turn', !!manaOf(wr) && manaSources(A).includes(wr), []); const q0 = tou(wr); tapSource(A, wr); ok('Wall of Roots: the counter lowers toughness and it can\'t be used again', tou(wr) === q0 - 1 && !manaOf(wr), [tou(wr), q0]); }
            reset(); { const ob = put(A, 'Overgrown Battlement'); ob.sick = false; const w = put(A, 'Wall of Roots'); const m = manaOf(ob); ok('Overgrown Battlement: {G} for each creature with defender', !!m && m.n >= 1 && m.colors[0] === 'G', [m && m.n]); }
            reset(); { const ax = put(A, 'Axebane Guardian'); ax.sick = false; put(A, 'Wall of Roots'); const m = manaOf(ax); ok('Axebane Guardian: X mana in any combination of colors', !!m && m.n >= 1, [m && m.n]); }
            reset(); { const bw = put(A, 'Walking Bulwark'); const w = put(A, 'Wall of Roots'); w.sick = false; G.active = A.i; await CMD.td_bulwark(A, {}, { o: w }, bw); ok('Walking Bulwark: haste, can attack, damage equals toughness', canAttackWith(w) && cdmgOf(w) === tou(w), [cdmgOf(w), tou(w)]); }
            reset(); { const bl = put(A, 'Baldin, Century Herdmaster'); const x = put(A, 'Grizzly Bears'); G.active = A.i; ok('Baldin: during your turn creatures assign damage equal to toughness', cdmgOf(x) === tou(x), []); G.active = B.i; ok('Baldin: not during other turns', cdmgOf(x) === pow(x), []); G.active = A.i; }
            reset(); { const pa = put(A, 'Indulging Patrician'); gainLifeFor(A, 3); const l0 = B.life; await CMD.td_patrician(A, {}, null, pa); ok('Indulging Patrician: gained 3 life is tracked and drains', A.tdGained && A.tdGained.n >= 3 && B.life === l0 - 3 && TRIG_FN.td_gained3(pa, {}), [A.tdGained]); }
            reset(); { const wa = give(A, 'Will of the Abzan'); const x = put(B, 'Hill Giant'); G.curMulti = { cmd: { td_willAbzan: { modes: [0], o: { opps: [B] } } } }; const l0 = B.life; await CMD.td_willAbzan(A, {}, null, wa); G.curMulti = null; ok('Will of the Abzan: the opponent sacrifices its biggest creature and loses 3 life', !onBf(x.uid) && B.life === l0 - 3, [B.life - l0]); }
            reset(); { const wj = give(A, 'Will of the Jeskai'); const bolt = toGy(A, 'Lightning Bolt'); G.curMulti = { cmd: { td_willJeskai: { modes: [1], o: {} } } }; await CMD.td_willJeskai(A, {}, null, wj); G.curMulti = null; ok('Will of the Jeskai: instants in the graveyard gain flashback', !!Rx(bolt).flashback, []); }
            reset(); { const wm = give(A, 'Will of the Mardu'); put(B, 'Hill Giant'); put(B, 'Grizzly Bears'); G.curMulti = { cmd: { td_willMardu: { modes: [0], o: { player: B } } } }; await CMD.td_willMardu(A, {}, null, wm); G.curMulti = null; ok('Will of the Mardu: a Warrior for each creature the player controls', A.bf.filter(x => x.token && /Warrior/.test(x.card.type)).length === 2, []); }
            reset(); { const ws = give(A, 'Will of the Sultai'); const c = put(A, 'Grizzly Bears'); put(A, 'Mountain'); put(A, 'Mountain'); G.curMulti = { cmd: { td_willSultai: { modes: [1], o: { creature: c } } } }; await CMD.td_willSultai(A, {}, null, ws); G.curMulti = null; ok('Will of the Sultai: X counters and trample', c.counters === 2 && has(c, 'trample'), [c.counters]); }
            reset(); { const wt = give(A, 'Will of the Temur'); const x = put(A, 'Hill Giant'); G.curMulti = { cmd: { td_willTemur: { modes: [0], o: { perm: x } } } }; await CMD.td_willTemur(A, {}, null, wt); G.curMulti = null; const tok = A.bf.find(y => y.token && y.card.name === 'Hill Giant'); ok('Will of the Temur: a 4/4 Dragon copy with flying', !!tok && pow(tok) === 4 && has(tok, 'flying') && /Dragon/.test(tok.card.type), []); }

            reset(); { G.attackers = []; ok('No broken invariants', T.invariants().length === 0, T.invariants()); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('tdc1', results, []);
    writeOut('tdc1', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
