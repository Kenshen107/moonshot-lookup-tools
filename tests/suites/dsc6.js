// Bloomburrow Commander dsc6 (2026-12-11): behaviour checks for rules/dsc6.js and 15zp-dsc6.js. Offline cards.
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
            reset(); { const g = put(A, 'Grizzly Bears'); G.ctxRaw = null; await CMD.ds_gainGreatest(A, {}, { p: B }, null); const l0 = B.life; put(B, 'Hill Giant'); await CMD.ds_gainGreatest(A, {}, { p: B }, null); ok('Inscription of Abundance: gain life equal to the greatest power', B.life === l0 + 3, [B.life - l0]); const ins = give(A, 'Inscription of Abundance'); ins.kicked = true; ok('Inscription of Abundance: kicked allows any number of modes', modeRange(A, Rx(ins), ins).max === 3, [modeRange(A, Rx(ins), ins)]); ins.kicked = false; ok('Inscription of Abundance: unkicked chooses one', modeRange(A, Rx(ins), ins).max === 1, []); }
            reset(); { const po = give(A, 'Portent'); B.library.length = 0; const c1 = makeObj(C['Mountain'], B.i), c2 = makeObj(C['Hill Giant'], B.i), c3 = makeObj(C['Grizzly Bears'], B.i); B.library.push(c1, c2, c3); A.isAI = true; await CMD.ds_portent(A, {}, { p: B }, po); ok('Portent: the same three cards are back on top', B.library.length === 3 && new Set(B.library).size === 3, [B.library.length]); }
            reset(); { const dv = give(A, 'Diabolic Vision'); A.library.length = 0; for (const n of ['Mountain', 'Hill Giant', 'Grizzly Bears', 'Serra Angel', 'Mountain']) A.library.push(makeObj(C[n], A.i)); const h0 = A.hand.length; await CMD.ds_vision(A, {}, null, dv); ok('Diabolic Vision: one card to hand, four back on top', A.hand.length === h0 + 1 && A.library.length === 4, [A.hand.length - h0, A.library.length]); }
            reset(); { const th = give(A, 'Thirst for Meaning'); A.hand.length = 0; A.hand.push(makeObj(C['Mountain'], A.i), makeObj(C['Hill Giant'], A.i), makeObj(C['Grizzly Bears'], A.i)); await CMD.ds_thirst(A, {}, null, th); ok('Thirst for Meaning: two cards discarded without an enchantment', A.hand.length === 1 && A.gy.length === 2, [A.hand.length, A.gy.length]); }
            reset(); { A.hand.length = 0; A.hand.push(makeObj(C['Life Insurance'], A.i), makeObj(C['Hill Giant'], A.i), makeObj(C['Grizzly Bears'], A.i)); const th = give(A, 'Thirst for Meaning'); await CMD.ds_thirst(A, {}, null, th); ok('Thirst for Meaning: only the enchantment when you discard one', A.hand.length === 3 && A.gy.some(c => c.card.name === 'Life Insurance') && A.gy.length === 1, [A.hand.length]); }
            reset(); { const pi = put(A, 'Phenomenon Investigators'); await CMD.ds_investChoose(A, {}, null, pi); ok('Phenomenon Investigators: a choice is recorded', pi.dsInv === 'believe' || pi.dsInv === 'doubt', [pi.dsInv]); pi.dsInv = 'believe'; const b = put(A, 'Grizzly Bears'); dieOrLeave(b, 'gy'); await settle2(); ok('Phenomenon Investigators (Believe): a 2/2 enchantment Horror when a nontoken creature dies', A.bf.some(x => x.token && /Enchantment/.test(x.card.type) && /Horror/.test(x.card.type) && pow(x) === 2), []); }
            reset(); { put(A, 'Ashaya, Soul of the Wild'); const b = put(A, 'Grizzly Bears'); b.sick = false; ok('Ashaya: nontoken creatures are Forest lands that tap for {G}', hasType(b, 'Forest') && hasType(b, 'Land') && !!manaOf(b) && manaOf(b).colors[0] === 'G', [manaOf(b)]); }
            reset(); { const mm = give(A, 'Mirrormade'); ok('Mirrormade: reads as a clone of artifacts and enchantments', Rx(mm).clone && Rx(mm).clone.what === 'artifact or enchantment' && cloneMatches(put(B, 'Life Insurance'), 'artifact or enchantment', A), []); }
            reset(); { const dc = give(A, 'Disorienting Choice'); const en = put(B, 'Life Insurance'); B.isAI = true; A.library.length = 0; A.library.push(makeObj(C['Mountain'], A.i)); G.curMulti = { cmd: { ds_disorient: [en] } }; const n0 = A.bf.length; await CMD.ds_disorient(A, {}, null, dc); G.curMulti = null; ok('Disorienting Choice: a land when the permanent stays, or it is exiled', onBf(en.uid) ? A.bf.length === n0 + 1 : A.bf.length === n0, [onBf(en.uid), A.bf.length - n0]); }

            reset(); { G.attackers = []; ok('No broken invariants', T.invariants().length === 0, T.invariants()); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('dsc6', results, []);
    writeOut('dsc6', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
