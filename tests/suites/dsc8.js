// Bloomburrow Commander dsc8 (2026-12-11): behaviour checks for rules/dsc8.js and 15zp-dsc8.js. Offline cards.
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
            reset(); { const dd = put(A, "Demon of Fate's Design"); const en = give(A, 'Life Insurance'); ok("Demon of Fate's Design: an enchantment can be cast by paying life", castAsOk(A, en, 'dsLife'), []); const l0 = A.life; en.castAs = 'dsLife'; const hc = en.card.cmc; await castSpell(A, en); await settle2(); ok("Demon of Fate's Design: life paid equals mana value, once a turn", A.life === l0 - hc && !castAsOk(A, give(A, 'Life Insurance'), 'dsLife') && A.bf.some(x => x.card.name === 'Life Insurance'), [l0 - A.life, hc]); }
            reset(); { const dd = put(A, "Demon of Fate's Design"); const en = put(A, 'Life Insurance'); G.lastSacMv = 3; const p0 = pow(dd); CMD.ds_demonPump(A, {}, null, dd); ok("Demon of Fate's Design: +X/+0 for the sacrificed enchantment's mana value", pow(dd) === p0 + 3, [pow(dd) - p0]); }
            reset(); { const av = put(A, 'Arvinox, the Mind Flail'); sba(); ok('Arvinox: not a creature with fewer than three permanents you don\'t own', !isCreature(av), []); for (let i = 0; i < 3; i++) { const x = put(A, 'Grizzly Bears'); x.owner = B.i; } sba(); ok('Arvinox: a creature with three', isCreature(av), []); }
            reset(); { const av = put(A, 'Arvinox, the Mind Flail'); B.library.length = 0; B.library.push(makeObj(C['Serra Angel'], B.i), makeObj(C['Hill Giant'], B.i)); CMD.ds_arvinoxExile(A, {}, null, av); const ex = A.exile.find(c => c.card.name === 'Hill Giant' || c.card.name === 'Serra Angel'); ok('Arvinox: the bottom card of the opponent\'s library is exiled and can be cast', !!ex && B.library.length === 1 && canCastNow(A, ex) !== undefined, [B.library.length]); }
            reset(); { const mv = put(A, 'One with the Multiverse'); A.library.length = 0; const top = makeObj(C['Lightning Bolt'], A.i); A.library.push(top); ok('One with the Multiverse: spells can be cast from the top of the library', svForgeOk(A, top), []); const fr = give(A, 'Grizzly Bears'); ok('One with the Multiverse: one free cast each turn from hand', castAsOk(A, fr, 'dsFree'), []); A.dsFreeTurn = G.turn; ok('One with the Multiverse: only once', !castAsOk(A, fr, 'dsFree'), []); }
            reset(); { const tw = give(A, 'Timely Ward'); const cmd = put(B, 'Grizzly Bears'); cmd.isCommander = true; G.active = B.i; G.phase = 'main1'; const vt = validTargets(A, { t: 'aura', target: 'creature', good: true }, tw); ok('Timely Ward: off-turn, only commanders are legal targets', vt.length === 1 && vt[0].o === cmd, [vt.length]); G.active = A.i; }
            reset(); { const sh = put(A, 'Shigeki, Jukai Visionary'); A.library.length = 0; A.library.push(makeObj(C['Hill Giant'], A.i), makeObj(C['Mountain'], A.i)); await CMD.ds_shigeki1(A, {}, null, sh); ok('Shigeki: a revealed land enters tapped, the rest go to the graveyard', A.bf.some(x => x.tapped && x.card.name === 'Mountain') && A.gy.some(c => c.card.name === 'Hill Giant'), []); const g1 = toGy(A, 'Grizzly Bears'), g2 = toGy(A, 'Hill Giant'); G.curMulti = { cmd: { ds_shigeki2: [g1, g2] } }; CMD.ds_shigeki2(A, { x: 2 }, null, sh); G.curMulti = null; ok('Shigeki: X cards from the graveyard to hand', A.hand.includes(g1) && A.hand.includes(g2), []); }
            reset(); { const au = give(A, "Aminatou's Augury"); A.library.length = 0; for (const n of ['Mountain', 'Grizzly Bears', 'Lightning Bolt', 'Hill Giant', 'Serra Angel', 'Mountain', 'Forest', 'Island']) A.library.push(makeObj(C[n], A.i)); A.isAI = false; await CMD.ds_augury(A, {}, null, au); const bolt = A.exile.find(c => c.card.name === 'Lightning Bolt'); ok("Aminatou's Augury: eight cards exiled, a land enters, free casts by type", A.exile.length >= 7 && A.bf.some(x => /Land/.test(x.card.type)), [A.exile.length]); ok("Aminatou's Augury: the instant can be cast free once", !!bolt && castAsOk(A, bolt, 'dsAug'), []); }

            reset(); { G.attackers = []; ok('No broken invariants', T.invariants().length === 0, T.invariants()); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('dsc8', results, []);
    writeOut('dsc8', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
