// Bloomburrow Commander dsc7 (2026-12-11): behaviour checks for rules/dsc7.js and 15zp-dsc7.js. Offline cards.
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
            reset(); { const ob = put(A, 'Ob Nixilis Reignited'); CMD.ds_obEmblem(A, {}, { p: B }, ob); const l0 = B.life; fire('draw', { P: A }); ok('Ob Nixilis emblem: its owner loses 2 life when any player draws', B.life === l0 - 2 && (B.emblems || []).includes('dsObNix'), [l0 - B.life]); }
            reset(); { const po = put(A, 'Professor Onyx'); B.isAI = true; B.hand.length = 0; const l0 = B.life; await CMD.ds_onyx(A, {}, null, po); ok('Professor Onyx: with no cards to discard the opponent loses 3 life seven times', B.life === l0 - 21, [l0 - B.life]); }
            reset(); { const w = put(A, 'Whip of Erebos'); const g = toGy(A, 'Hill Giant'); G.curMulti = { cmd: { ds_whip: g } }; CMD.ds_whip(A, {}, null, w); G.curMulti = null; ok('Whip of Erebos: the creature returns with haste and is exiled at end of turn', onBf(g.uid) && has(g, 'haste') && g.exileAtEnd === G.turn && g.unearthed, []); }
            reset(); { put(A, 'Titania, Nature\'s Force'); const f = toGy(A, 'Forest'); ok('Titania: Forests can be played from the graveyard', extraLandZones(A).includes(f), []); }
            reset(); { const dc = put(A, 'Deadbridge Chant'); A.gy.length = 0; const g = toGy(A, 'Hill Giant'); CMD.ds_chant(A, {}, null, dc); ok('Deadbridge Chant: a random creature card in the graveyard enters', onBf(g.uid), []); }
            reset(); { const gr = put(A, 'Grist, the Hunger Tide'); const l0 = gr.loyalty; A.library.length = 0; for (let i = 0; i < 3; i++) A.library.push(makeObj(C['Mountain'], A.i)); await CMD.ds_gristPlus(A, {}, null, gr); ok('Grist +1: an Insect token and a milled card', A.bf.some(x => x.token && /Insect/.test(x.card.type)) && A.library.length === 2, [A.library.length]); const ins = makeObj(C['Grist, the Hunger Tide'], A.i); ok('Grist: counts as an Insect creature off the battlefield', hasType(ins, 'Insect'), []); }
            reset(); { const os = give(A, 'Old Stickfingers'); os.xVal = 2; A.library.length = 0; A.library.push(makeObj(C['Mountain'], A.i), makeObj(C['Grizzly Bears'], A.i), makeObj(C['Mountain'], A.i), makeObj(C['Hill Giant'], A.i), makeObj(C['Serra Angel'], A.i)); const g0 = A.gy.length; CMD.ds_stickfingers(A, {}, null, os); ok('Old Stickfingers: reveals until X creature cards and puts them in the graveyard', A.gy.length === g0 + 2 && A.library.length === 3, [A.gy.length - g0, A.library.length]); }
            reset(); { const sc = put(A, 'Spirit-Sister\'s Call'); const g = toGy(A, 'Hill Giant'); put(A, 'Grizzly Bears'); G.curMulti = { cmd: { ds_sisterCall: g } }; await CMD.ds_sisterCall(A, {}, null, sc); ok('Spirit-Sister\'s Call: sacrifice a creature, return the chosen card (exiled if it leaves)', onBf(g.uid) && g.unearthed, [onBf(g.uid)]); }
            reset(); { put(A, 'Aminatou, Veil Piercer'); const e = give(A, 'Life Insurance'); const m = frMiracle(e); ok('Aminatou: enchantment cards in hand have miracle', !!m && m.generic === Math.max(0, parseCost(e.card.cost).generic - 4), [m]); }
            reset(); { const mk = put(A, 'The Master of Keys'); mk.xVal = 2; A.library.length = 0; for (let i = 0; i < 6; i++) A.library.push(makeObj(C['Mountain'], A.i)); CMD.ds_masterKeys(A, {}, null, mk); const en = toGy(A, 'Life Insurance'); sba(); ok('The Master of Keys: X counters, mills 2X, enchantments get escape', mk.counters === 2 && A.library.length === 2 && !!Rx(en).escape, [mk.counters, A.library.length]); }
            reset(); { const wr = put(A, 'Wrenn and Seven'); A.hand.length = 0; A.hand.push(makeObj(C['Mountain'], A.i), makeObj(C['Forest'], A.i), makeObj(C['Hill Giant'], A.i)); await CMD.ds_wrennLands(A, {}, null, wr); ok('Wrenn and Seven 0: lands from hand enter tapped', A.bf.filter(x => x.tapped && /Land/.test(x.card.type)).length === 2 && A.hand.length === 1, []); toGy(A, 'Hill Giant'); CMD.ds_wrennUlt(A, {}, null, wr); ok('Wrenn and Seven -8: permanents back to hand and no maximum hand size', A.noMaxHand && A.hand.some(c => c.card.name === 'Hill Giant'), []); }

            reset(); { G.attackers = []; ok('No broken invariants', T.invariants().length === 0, T.invariants()); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('dsc7', results, []);
    writeOut('dsc7', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
