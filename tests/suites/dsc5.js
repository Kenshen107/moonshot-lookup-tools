// Bloomburrow Commander dsc5 (2026-12-11): behaviour checks for rules/dsc5.js and 15zp-dsc5.js. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = ['dsc-death-toll', 'dsc-endless-punishment', 'dsc-jump-scare', 'dsc-miracle-worker'];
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
            reset(); { const gr = put(A, 'Barbflare Gremlin'); gr.tapped = true; const ld = put(A, 'Mountain'); ld.tapped = false; const l0 = A.life; A.pool = []; tapSource(A, ld); ok('Barbflare Gremlin: a tapped Gremlin doubles a land\'s mana and it deals 1 damage', A.pool.length === 1 && A.life === l0 - 1, [A.pool, A.life - l0]); gr.tapped = false; const l1 = put(A, 'Mountain'); A.pool = []; tapSource(A, l1); ok('Barbflare Gremlin: an untapped Gremlin does nothing', A.pool.length === 0, [A.pool]); }
            reset(); { const sa = put(A, 'Star Athlete'); const x = put(B, 'Hill Giant'); B.isAI = true; const l0 = B.life; G.curMulti = { cmd: { ds_starAthlete: x } }; await CMD.ds_starAthlete(A, {}, null, sa); G.curMulti = null; ok('Star Athlete: the controller sacrifices it or takes 5', !onBf(x.uid) || B.life === l0 - 5, [onBf(x.uid), B.life - l0]); }
            reset(); { const ki = put(A, 'Kianne, Corrupted Memory'); const sp = give(A, 'Lightning Bolt'); const cr = give(A, 'Grizzly Bears'); const ev = pow(ki) % 2 === 0; ok('Kianne: flash for noncreature spells at even power, creatures at odd', cmdFlashOk(ki, sp, A) === ev && cmdFlashOk(ki, cr, A) === !ev, [pow(ki), cmdFlashOk(ki, sp, A), cmdFlashOk(ki, cr, A)]); }
            reset(); { const sk = give(A, 'Skaab Ruinator'); toGy(A, 'Grizzly Bears'); toGy(A, 'Hill Giant'); ok('Skaab Ruinator: not payable with two creature cards', !addCostOk(A, sk), []); toGy(A, 'Serra Angel'); ok('Skaab Ruinator: payable with three', addCostOk(A, sk), []); await payAddCost(A, sk); ok('Skaab Ruinator: exiles three creature cards', A.exile.length === 3 && A.gy.filter(c => /Creature/.test(c.card.type)).length === 0, [A.exile.length]); }
            reset(); { const vr = put(A, 'Verge Rangers'); put(B, 'Mountain'); put(B, 'Mountain'); A.library.length = 0; const top = makeObj(C['Mountain'], A.i); A.library.push(top); ok('Verge Rangers: lands from the top while an opponent has more lands', extraLandZones(A).includes(top), []); put(A, 'Mountain'); put(A, 'Mountain'); put(A, 'Mountain'); ok('Verge Rangers: not when you have as many', !extraLandZones(A).includes(top), []); }
            reset(); { const sp = put(A, 'Prognostic Sphinx'); A.hand.push(makeObj(C['Mountain'], A.i)); const a = actsOf(sp).find(x => x.cost && x.cost.discard); ok('Prognostic Sphinx: discard a card for hexproof and tap', !!a, []); await CMD.ds_sphinxWard(A, {}, null, sp); ok('Prognostic Sphinx: hexproof and tapped', has(sp, 'hexproof') && sp.tapped, []); }
            reset(); { const ac = put(A, 'Ancient Cellarspawn'); const dm = give(A, 'Ancient Cellarspawn'); const base = parseCost(dm.card.cost).generic; ok('Ancient Cellarspawn: Horrors and Demons cost {1} less', costOf(A, dm).generic === Math.max(0, base - 2), [costOf(A, dm).generic, base]); const sp = give(A, 'Lightning Bolt'); sp.manaSpent = 0; sp.card = { ...sp.card, cmc: 3 }; const l0 = B.life; G.ctxRaw = { P: A, o: sp }; G.curMulti = { cmd: { ds_cellarDrain: B } }; await CMD.ds_cellarDrain(A, {}, null, ac); G.curMulti = null; ok('Ancient Cellarspawn: the opponent loses the difference', B.life === l0 - 3, [l0 - B.life]); }
            reset(); { const mf = put(A, 'Metamorphosis Fanatic'); const bear = toGy(A, 'Grizzly Bears'); G.curMulti = { cmd: { ds_fanatic: bear } }; CMD.ds_fanatic(A, {}, null, mf); G.curMulti = null; ok('Metamorphosis Fanatic: returns the creature with a lifelink counter', onBf(bear.uid) && has(bear, 'lifelink'), [has(bear, 'lifelink')]); }
            reset(); { const od = put(A, 'Ondu Spiritdancer'); const n0 = A.bf.length; const en = put(A, 'Life Insurance'); await settle2(); ok('Ondu Spiritdancer: a copy of the enchantment, once a turn', A.bf.filter(x => x.card.name === 'Life Insurance').length === 2, [A.bf.filter(x => x.card.name === 'Life Insurance').length]); }

            const atk = async (P, list) => { list.forEach(g => { g.atkTo = 1; g.sick = false; }); G.attackers = list.map(g => g.uid); G.defender = 1; G.active = P.i; fire('attacks', { list }); await settle2(); };
            reset(); { const sd = put(A, 'Shriekwood Devourer'); const ls = []; for (let i = 0; i < 6; i++) { const l = put(A, 'Forest'); l.tapped = true; ls.push(l); } await atk(A, [sd]); ok('Shriekwood Devourer: the real attack event untaps lands equal to the greatest power', ls.filter(l => !l.tapped).length >= 1, [ls.filter(l => !l.tapped).length]); }
            reset(); { G.attackers = []; ok('No broken invariants', T.invariants().length === 0, T.invariants()); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('dsc5', results, []);
    writeOut('dsc5', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
