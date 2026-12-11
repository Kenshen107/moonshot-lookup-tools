// Bloomburrow Commander tdc4 (2026-12-11): behaviour checks for rules/tdc4.js and 15zp-tdc4.js. Offline cards.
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
            reset(); { const hh = put(A, 'Hammerhead Tyrant'); const x = put(B, 'Hill Giant'); G.lastCast = { card: { cmc: 5 } }; G.curMulti = { cmd: { td_hammerhead: x } }; CMD.td_hammerhead(A, {}, null, hh); G.curMulti = null; ok('Hammerhead Tyrant: bounces a nonland permanent with mana value up to the spell\'s', !onBf(x.uid) && B.hand.includes(x), []); }
            reset(); { const bs = put(A, 'Broodcaller Scourge'); const dr = put(A, 'Grizzly Bears'); dr.card = { ...dr.card, type: 'Creature — Dragon' }; const perm = give(A, 'Hill Giant'); bs.tdBrood = { k: `${G.turn}:${G.tdStep || 0}`, n: 5 }; await CMD.td_broodcaller(A, {}, null, bs); ok('Broodcaller Scourge: a permanent card with mana value up to the damage enters', onBf(perm.uid), []); }
            reset(); { const gd = put(A, 'Gadrak, the Crown-Scourge'); G.tdDiedNT = { turn: G.turn, n: 2 }; const n0 = A.bf.length; CMD.td_gadrak(A, {}, null, gd); ok('Gadrak: a Treasure for each nontoken creature that died', A.bf.length === n0 + 2, [A.bf.length - n0]); }
            reset(); { const nd = put(A, 'Nesting Dragon'); const l = put(A, 'Mountain'); await settle2(); const egg = A.bf.find(x => x.token && /Egg/.test(x.card.name)); ok('Nesting Dragon: a 0/2 Dragon Egg with defender', !!egg && pow(egg) === 0 && tou(egg) === 2 && has(egg, 'defender'), [!!egg]); if (egg) { dieOrLeave(egg, 'gy'); await settle2(); ok('Nesting Dragon: the egg leaves a 2/2 flying Dragon', A.bf.some(x => x.token && /Dragon/.test(x.card.name) && has(x, 'flying')), []); } }
            reset(); { const od = put(A, 'Opportunistic Dragon'); const x = put(B, 'Sol Ring'); G.curMulti = { cmd: { td_opportunist: x } }; CMD.td_opportunist(A, {}, null, od); G.curMulti = null; ok('Opportunistic Dragon: gains control, it loses abilities, and control returns when the Dragon leaves', A.bf.includes(x) && lostAbilities(x), []); leaveBattlefield(od, 'gy'); sba(); ok('Opportunistic Dragon: control returns', B.bf.includes(x), []); }
            reset(); { const sh = put(A, 'Skarrgan Hellkite'); sh.counters = 1; const a = actsOf(sh).find(z => z.onlyIf); ok('Skarrgan Hellkite: only with a +1/+1 counter', !!a && condOk(a.onlyIf, A, sh), []); const x = put(B, 'Grizzly Bears'); G.curMulti = { cmd: { td_skarrgan: [{ o: x, n: 2 }] } }; CMD.td_skarrgan(A, {}, null, sh); G.curMulti = null; ok('Skarrgan Hellkite: 2 damage dealt', !onBf(x.uid) || x.dmg === 2, []); }
            reset(); { const sd = put(A, 'Stormbreath Dragon'); B.hand.length = 0; for (let i = 0; i < 3; i++) B.hand.push(makeObj(C['Mountain'], B.i)); const l0 = B.life; CMD.td_stormbreath(A, {}, null, sd); ok('Stormbreath Dragon: damage equal to each opponent\'s hand', B.life === l0 - 3, [l0 - B.life]); }
            reset(); { const th = put(A, 'Territorial Hellkite'); th.sick = false; CMD.td_territorial(A, {}, null, th); ok('Territorial Hellkite: must attack the chosen opponent, or taps', (th.forceAtk === G.turn && th.tdForceTo !== undefined) || th.tapped, []); }
            reset(); { const fs = put(A, 'Frontier Siege'); fs.word = 'Khans'; A.pool = []; CMD.td_siegeMana(A, {}, null, fs); ok('Frontier Siege (Khans): adds {G}{G}', A.pool.length === 2, []); }
            reset(); { const hb = put(A, 'Harbinger of the Hunt'); const fl = put(B, 'Serra Angel'); CMD.td_harbinger(A, {}, null, hb); ok('Harbinger of the Hunt: 1 damage to each other creature with flying', fl.dmg === 1, [fl.dmg]); }
            reset(); { const ws = put(A, 'Whirlwing Stormbrood'); const sorc = give(A, 'Time Walk'); const dr = give(A, 'Serra Angel'); ok('Whirlwing Stormbrood: sorceries have flash', Rx(ws).flashTypes && Rx(ws).flashTypes.includes('Sorcery'), []); }

            reset(); { G.attackers = []; ok('No broken invariants', T.invariants().length === 0, T.invariants()); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('tdc4', results, []);
    writeOut('tdc4', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
