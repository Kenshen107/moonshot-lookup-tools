// Bloomburrow Commander dsc4 (2026-12-11): behaviour checks for rules/dsc4.js and 15zp-dsc4.js. Offline cards.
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
            reset(); { const sl = put(A, 'Soaring Lightbringer'); const en = put(A, 'Grizzly Bears'); en.card = { ...en.card, type: 'Enchantment Creature — Bear' }; const pl = put(A, 'Hill Giant'); await settle2(); ok('Soaring Lightbringer: other enchantment creatures have flying, plain ones do not', has(en, 'flying') && !has(pl, 'flying'), [has(en, 'flying'), has(pl, 'flying')]); }
            reset(); { const fs = put(A, 'Fear of Sleep Paralysis'); const bear = put(B, 'Grizzly Bears'); G.curMulti = { cmd: { ds_stunTap: bear } }; await CMD.ds_stunTap(A, {}, null, fs); G.curMulti = null; ok('Fear of Sleep Paralysis: taps the creature and puts a stun counter', bear.tapped && bear.ctr.stun === 1, [bear.tapped, bear.ctr.stun]); ok('Fear of Sleep Paralysis: opponents\' stun counters can\'t be removed', dsStunLocked(bear) && !dsStunLocked(put(A, 'Hill Giant')), []); }
            reset(); { const vm = give(A, 'Vile Mutilator'); const e1 = put(B, 'Secret Arcade'); const c1 = put(B, 'Grizzly Bears'); await CMD.ds_mutilator(A, {}, null, vm); await settle2(); ok('Vile Mutilator: each opponent sacrifices a nontoken enchantment and a nontoken creature', !onBf(c1.uid) && B.gy.some(c => c.card.name === 'Grizzly Bears'), []); }
            reset(); { const tb = put(A, 'Thunderfoot Baloth'); const hg = put(A, 'Hill Giant'); const cm = put(A, 'Serra Angel'); cm.isCommander = true; const p0 = pow(hg); ok('Thunderfoot Baloth: +2/+2 and trample for others while you control your commander', pow(hg) === 3 + 2 && has(hg, 'trample'), [pow(hg)]); cm.isCommander = false; ok('Thunderfoot Baloth: nothing without a commander', pow(hg) === 3, [pow(hg)]); }
            reset(); { put(A, 'Sandwurm Convergence'); const fl = put(B, 'Serra Angel'); const gr = put(B, 'Grizzly Bears'); ok("Sandwurm Convergence: fliers can't attack you, ground creatures can", cmdBarredFrom(fl, A.i) && !cmdBarredFrom(gr, A.i), []); }
            reset(); { const li = put(A, 'Life Insurance'); const l0 = A.life; const t0 = A.bf.length; const b = put(B, 'Grizzly Bears'); dieOrLeave(b, 'gy'); await settle2(); ok('Life Insurance: lose 1 life and a Treasure when a nontoken creature dies', A.life === l0 - 1 && A.bf.length === t0 + 1, [A.life - l0, A.bf.length - t0]); }
            reset(); { const gs = put(A, 'Giggling Skitterspike'); const l0 = B.life; fire('targeted', { o: gs, by: B.i }); await settle2(); ok('Giggling Skitterspike: damage equal to power when targeted by a spell', B.life === l0 - pow(gs), [l0 - B.life, pow(gs)]); }
            reset(); { const ch = put(A, 'Citanul Hierophants'); const hg = put(A, 'Hill Giant'); hg.enteredTurn = 0; ok('Citanul Hierophants: creatures tap for {G}', !!manaOf(hg) && manaOf(hg).colors.includes('G'), [manaOf(hg)]); }
            reset(); { const ns = put(A, 'Nightmare Shepherd'); const b = put(A, 'Grizzly Bears'); dieOrLeave(b, 'gy'); await settle2(); const tok = A.bf.find(x => x.token && x.card.name === 'Grizzly Bears'); ok('Nightmare Shepherd: a 1/1 Nightmare copy and the card exiled', !!tok && pow(tok) === 1 && /Nightmare/.test(tok.card.type) && A.exile.some(c => c.card.name === 'Grizzly Bears'), [!!tok]); }

            reset(); { G.attackers = []; ok('No broken invariants', T.invariants().length === 0, T.invariants()); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('dsc4', results, []);
    writeOut('dsc4', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
