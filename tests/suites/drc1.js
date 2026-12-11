// Bloomburrow Commander drc1 (2026-12-11): behaviour checks for rules/drc1.js and 15zp-drc1.js. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = ['drc-eternal-might', 'drc-living-energy'];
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
            reset(); { A.energy = 0; const sa = put(A, 'Saheeli, Radiant Creator'); fire('cast', { P: A, o: give(A, 'Sol Ring') }); await settle2(); ok('Saheeli: casting an artifact spell gets {E}', (A.energy || 0) === 1, [A.energy]); }
            reset(); { A.energy = 6; const wv = put(A, 'Whirler Virtuoso'); const a = actsOf(wv).find(x => x.cost && x.cost.energy === 3); ok('Whirler Virtuoso: Pay {E}{E}{E} is an activated ability', !!a, []); }
            reset(); { A.energy = 0; const sv = put(A, 'Servant of the Conduit'); sv.sick = false; ok('Servant of the Conduit: no mana without energy', !manaOf(sv), []); A.energy = 2; ok('Servant of the Conduit: any color with energy', !!manaOf(sv) && manaOf(sv).colors.length === 5, []); tapSource(A, sv); ok('Servant of the Conduit: paying tap costs {E}', A.energy === 1, [A.energy]); }
            reset(); { A.energy = 0; const ah = put(A, 'Aether Hub'); ok('Aether Hub: colorless only without energy', manaOf(ah).colors.length === 1, []); A.energy = 1; ah._payColor = 'W'; tapSource(A, ah); ok('Aether Hub: a colored mana costs {E}', A.energy === 0, [A.energy]); }
            reset(); { A.energy = 0; const aw = put(A, 'Aethertide Whale'); await settle2(); ok('Aethertide Whale: six energy when it enters', A.energy === 6, [A.energy]); }
            reset(); { A.energy = 8; const ac = put(A, 'Aethersquall Ancient'); const b = put(B, 'Grizzly Bears'); const act = actsOf(ac).find(x => x.cost && x.cost.energy === 8); await CMD.dr_aethersquall(A, {}, null, ac); ok('Aethersquall Ancient: all other creatures return to hand', !onBf(b.uid) && B.hand.some(c => c.card.name === 'Grizzly Bears') && !!act, []); }
            reset(); { A.energy = 0; const cc = give(A, 'Confiscation Coup'); const x = put(B, 'Grizzly Bears'); await CMD.dr_coup(A, {}, { o: x }, cc); ok('Confiscation Coup: four energy, pay its mana value, gain control', A.bf.includes(x) && A.energy === 4 - (x.card.cmc || 0), [A.energy]); }
            reset(); { const w = put(A, 'Bespoke Battlewagon'); w.sick = false; await CMD.dr_wagonAnimate(A, {}, null, w); ok('Bespoke Battlewagon: becomes an artifact creature until end of turn', w.crewed === G.turn, []); }
            reset(); { A.energy = 0; const ar = put(A, 'Aetherworks Marvel'); const bear = put(A, 'Grizzly Bears'); leaveBattlefield(bear, 'gy'); ok('Aetherworks Marvel: energy when a permanent goes to the graveyard', A.energy === 1, [A.energy]); }
            reset(); { A.energy = 0; const pe = put(A, 'Peema Aether-Seer'); await settle2(); put(A, 'Hill Giant'); const e0 = A.energy; await CMD.dr_peema(A, {}, null, pe); ok('Peema Aether-Seer: energy equal to the greatest power', A.energy - e0 === Math.max(...A.bf.filter(isCreature).map(pow)), [A.energy - e0]); }
            reset(); { const x = put(B, 'Grizzly Bears'); await CMD.dr_mustBlock(A, {}, { o: x }, null); ok('Peema Aether-Seer: the creature is marked to block', x.mustBlockTurn === G.turn, []); }
            reset(); { A.energy = 0; const pn = put(A, 'Pia Nalaar, Chief Mechanic'); A.energy = 4; A.isAI = true; await CMD.dr_pia(A, {}, null, pn); const v = A.bf.find(x => x.card.name === 'Nalaar Aetherjet'); ok('Pia Nalaar: an X/X flying Vehicle with crew 2', !!v && pow(v) === 4 && Rx(v).kind !== 'creature', [!!v]); }

            reset(); { G.attackers = []; ok('No broken invariants', T.invariants().length === 0, T.invariants()); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('drc1', results, []);
    writeOut('drc1', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
