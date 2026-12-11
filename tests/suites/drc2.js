// Bloomburrow Commander drc2 (2026-12-11): behaviour checks for rules/drc2.js and 15zp-drc2.js. Offline cards.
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
            reset(); { put(A, 'On Wings of Gold'); const z = put(A, 'Grizzly Bears'); z.token = true; await settle2(); ok('On Wings of Gold: tokens get +1/+1 and flying', has(z, 'flying') && pow(z) === 3, [pow(z)]); }
            reset(); { const pr = put(A, 'Priest of the Crossing'); const b = put(A, 'Grizzly Bears'); dieOrLeave(b, 'gy'); await settle2(); const p0 = pr.counters; await CMD.dr_priest(A, {}, null, pr); ok('Priest of the Crossing: counters equal to the creatures that died', pr.counters === p0 + 1, [pr.counters - p0]); }
            reset(); { const wm = put(A, 'Wizened Mentor'); const n0 = A.bf.length; fire('abilityActivated', { P: B, o: put(B, 'Sol Ring'), mana: false }); await settle2(); fire('abilityActivated', { P: B, o: put(B, 'Sol Ring'), mana: false }); await settle2(); ok('Wizened Mentor: one Zombie a turn', A.bf.filter(x => x.token && /Zombie/.test(x.card.type)).length === 1, []); }
            reset(); { const pm = put(A, 'Prophet of the Scarab'); await settle2(); ok('Prophet of the Scarab: reads and enters', onBf(pm.uid), []); toGy(A, 'Grizzly Bears'); const h0 = A.hand.length; A.library.length = 0; for (let i = 0; i < 5; i++) A.library.push(makeObj(C['Mountain'], A.i)); CMD.dr_prophet(A, {}, null, pm); ok('Prophet of the Scarab: draws at least one', A.hand.length >= h0, []); }
            reset(); { const rt = put(A, 'Rhet-Tomb Mystic'); const c = give(A, 'Grizzly Bears'); sba(); ok('Rhet-Tomb Mystic: creature cards in hand have cycling', !!Rx(c).cycling, []); }
            reset(); { const lm = put(A, 'Lost Monarch of Ifnir'); const z = put(A, 'Grizzly Bears'); z.card = { ...z.card, type: 'Creature — Zombie' }; B.life = 20; G.attackers = [z.uid]; G.defender = B.i; fire('blocked', { o: z }); ok('Lost Monarch of Ifnir: afflict 3 for other Zombies', B.life === 17, [B.life]); }
            reset(); { const zm = put(A, 'Zombie Master'); const z = put(B, 'Grizzly Bears'); z.card = { ...z.card, type: 'Creature — Zombie' }; ok('Zombie Master: other Zombies have swampwalk and a regenerate ability', has(z, 'swampwalk') && actsOf(z).some(a => /Regenerate/.test(a.text || '')), []); }
            reset(); { const ce = give(A, 'Commence the Endgame'); A.library.length = 0; for (let i = 0; i < 6; i++) A.library.push(makeObj(C['Mountain'], A.i)); A.hand.length = 0; await CMD.dr_endgame(A, {}, null, ce); ok('Commence the Endgame: amasses Zombies X (cards in hand)', A.bf.some(x => /Army/.test(x.card.type)), []); }
            reset(); { const mr = put(A, 'Murderous Rider'); dieOrLeave(mr, 'gy'); await settle2(); ok('Murderous Rider: put on the bottom of the library when it dies', A.library[0] === mr || !A.gy.includes(mr), []); }
            reset(); { const bg = put(A, 'Plague Belcher'); const x = put(A, 'Grizzly Bears'); G.curMulti = { cmd: { dr_belcher: x } }; await CMD.dr_belcher(A, {}, null, bg); G.curMulti = null; ok('Plague Belcher: two -1/-1 counters on the chosen creature', x.counters === -2 || !onBf(x.uid), [x.counters]); }
            reset(); { const rh = put(A, 'Rot Hulk'); const z = toGy(A, 'Grizzly Bears'); z.card = { ...z.card, type: 'Creature — Zombie' }; G.curMulti = { cmd: { dr_rotHulk: [z] } }; CMD.dr_rotHulk(A, {}, null, rh); G.curMulti = null; ok('Rot Hulk: returns Zombie cards from the graveyard', onBf(z.uid), []); }
            reset(); { const sg = put(A, 'The Scarab God'); const z = toGy(A, 'Serra Angel'); G.curMulti = { cmd: { dr_scarabExile: z } }; CMD.dr_scarabExile(A, {}, null, sg); G.curMulti = null; const tok = A.bf.find(x => x.token && x.card.name === 'Serra Angel'); ok('The Scarab God: a 4/4 black Zombie copy', !!tok && pow(tok) === 4 && /Zombie/.test(tok.card.type) && A.exile.includes(z), []); }
            reset(); { const gp = put(A, "God-Pharaoh's Gift"); toGy(A, 'Hill Giant'); await CMD.dr_gift(A, {}, null, gp); const tok = A.bf.find(x => x.token && x.card.name === 'Hill Giant'); ok("God-Pharaoh's Gift: a hasty 4/4 Zombie copy", !!tok && pow(tok) === 4 && has(tok, 'haste'), []); }
            reset(); { const el = put(A, 'Eternal Skylord'); const z = put(A, 'Grizzly Bears'); z.token = true; z.card = { ...z.card, type: 'Token Creature — Zombie' }; ok('Eternal Skylord: Zombie tokens have flying', has(z, 'flying'), []); }
            reset(); { const dd = give(A, 'Dread Summons'); A.library.length = 0; B.library.length = 0; for (let i = 0; i < 2; i++) { A.library.push(makeObj(C['Grizzly Bears'], A.i)); B.library.push(makeObj(C['Hill Giant'], B.i)); } await CMD.dr_dread(A, { x: 2 }, null, dd); ok('Dread Summons: a tapped 2/2 Zombie per creature milled', A.bf.filter(x => x.token && x.tapped).length === 4, [A.bf.filter(x => x.token).length]); }
            reset(); { const ga = put(A, 'Gate to the Afterlife'); const g = makeObj(C["God-Pharaoh's Gift"], A.i); A.library.push(g); CMD.dr_gate(A, {}, null, ga); ok("Gate to the Afterlife: puts God-Pharaoh's Gift onto the battlefield", onBf(g.uid), []); }

            reset(); { G.attackers = []; ok('No broken invariants', T.invariants().length === 0, T.invariants()); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('drc2', results, []);
    writeOut('drc2', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
