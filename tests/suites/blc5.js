// Bloomburrow Commander blc5 (2026-12-11): behaviour checks for rules/blc5.js and 15zp-blc5.js. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = ['blc-animated-army', 'blc-family-matters', 'blc-peace-offering', 'blc-squirreled-away'];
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
            const tokN = (P, nm) => P.bf.filter(x => x.token && x.card.name.includes(nm)).length;
            const dummy = P => makeObj(C['Mountain'], P.i);
            const tokenFx = (P, name, p, q, n = 1, kw = []) => applyEffect(P, { t: 'token', n, p, q, name, kw }, null, dummy(P));
            const cast = async (P, n) => { const o = give(P, n); await castSpell(P, o); await settle2(); return o; };
            reset(); { const d = put(A, 'Domri, Anarch of Bolas'); const a = actsOf(d).find(x => x.loyalty === 1); ok('Domri: the +1 reads', !!a && a.effects.some(e => e.id === 'blc_domri'), []); A.pool = []; await CMD.blc_domri(A, {}, null, d); ok('Domri: adds {R} or {G}', A.pool.length === 1 && /[RG]/.test(A.pool[0]), [A.pool.join('')]); A.pool = []; for (let i = 0; i < 4; i++) put(A, 'Mountain'); const hg = await cast(A, 'Hill Giant'); ok("Domri: creature spells cast this turn can't be countered", hg.noCounter === true, [hg.noCounter]); G.turn++; const hg2 = await cast(A, 'Hill Giant'); ok("Domri: only this turn", !hg2.noCounter, [hg2.noCounter]); A.blcUncounter = 0; }
            reset(); { const g = put(A, 'Garruk, Cursed Huntsman'); const a = actsOf(g).find(x => x.loyalty === -6); ok('Garruk: the -6 reads', !!a, []); const bear = put(A, 'Grizzly Bears'); const ob = put(B, 'Grizzly Bears'); A.emblems = []; CMD.blc_emblem(A, { id: 'garrukHuntsman' }); ok("Garruk's emblem: your creatures get +3/+3 and trample", pow(bear) === 5 && tou(bear) === 5 && has(bear, 'trample'), [pow(bear)]); ok("Garruk's emblem: not the opponent's", pow(ob) === 2 && !has(ob, 'trample'), []); A.emblems = []; }
            reset(); { const tm = put(A, 'Tamiyo, Field Researcher'); const a1 = actsOf(tm).find(x => x.loyalty === 1), a7 = actsOf(tm).find(x => x.loyalty === -7); ok('Tamiyo: the +1 and -7 read', !!a1 && !!a7, []); const bear = put(A, 'Grizzly Bears'), b2 = put(A, 'Grizzly Bears'); const h0 = A.hand.length; G.curMulti = { cmd: { blc_tamiyoMark: [bear, b2] } }; await CMD.blc_tamiyoMark(A, {}, null, tm); G.curMulti = null; G.inCombatDamage = true; damage(B, 2, bear); damage(B, 2, b2); G.inCombatDamage = false; await settle2(); ok('Tamiyo +1: a card for each marked creature that deals combat damage', A.hand.length === h0 + 2, [A.hand.length - h0]); const h1 = A.hand.length; damage(B, 2, bear); await settle2(); ok('Tamiyo +1: not for noncombat damage', A.hand.length === h1, []); G.turn += 5; G.inCombatDamage = true; damage(B, 2, bear); G.inCombatDamage = false; await settle2(); ok('Tamiyo +1: it ends at your next turn', A.hand.length === h1, [A.hand.length - h1]);
              A.emblems = []; await applyEffect(A, a7.effects[0], null, tm); await CMD.blc_emblem(A, { id: 'freeSpells' }); const hg = give(A, 'Hill Giant'); ok("Tamiyo's emblem: a spell from your hand costs nothing", costTotal(costOf(A, hg)) === 0 && canPay(A, hg), [costTotal(costOf(A, hg))]); await castSpell(A, hg); await settle2(); ok("Tamiyo's emblem: it can be cast with no mana", A.bf.some(x => x.card.name === 'Hill Giant'), []); A.emblems = []; }
            reset(); { const au = put(A, 'Rapid Augmenter'); au.sick = false; await tokenFx(A, 'green Squirrel', 1, 1); await settle2(); const sq = A.bf.find(x => x.token); ok('Rapid Augmenter: a creature with base power 1 gains haste', has(sq, 'haste'), []); ok("Rapid Augmenter: an entering creature that wasn't cast gives it a counter and it can't be blocked", au.counters === 1 && has(au, 'unblockable'), [au.counters]);
              for (let i = 0; i < 2; i++) put(A, 'Mountain'), put(A, 'Mountain'); const c0 = au.counters; await cast(A, 'Grizzly Bears'); ok('Rapid Augmenter: a creature that was cast does not', au.counters === c0, [au.counters - c0]); }
            reset(); { const rt = put(A, 'Rose Room Treasurer'); for (let i = 0; i < 4; i++) put(A, 'Mountain'); await tokenFx(A, 'green Squirrel', 1, 1); await settle2(); await tokenFx(A, 'green Squirrel', 1, 1); await settle2(); ok('Rose Room Treasurer: Treasures the first two times', A.bf.filter(x => /Treasure/.test(x.card.type)).length === 2, [A.bf.filter(x => /Treasure/.test(x.card.type)).length]); const l0 = B.life + Cc.life; await tokenFx(A, 'green Squirrel', 1, 1); await settle2(); ok('Rose Room Treasurer: the third time you may pay X to deal X damage', A.bf.filter(x => x.card.name === 'Mountain' && x.tapped).length >= 3 && A.bf.filter(x => /Treasure/.test(x.card.type)).length <= 2, [A.bf.filter(x => x.card.name === 'Mountain' && x.tapped).length]); }
            reset(); { const ea = put(A, 'Echoing Assault'); const bear = put(A, 'Grizzly Bears'); bear.sick = false; bear.atkTo = B.i; G.active = A.i; G.attackers = [bear.uid]; G.defender = B.i; fire('attacks', { list: [bear] }); await settle2(); const cp = A.bf.filter(x => x.token && x.card.name.includes('Grizzly')); ok('Echoing Assault: a 1/1 tapped copy that is attacking', cp.length === 1 && pow(cp[0]) === 1 && tou(cp[0]) === 1 && cp[0].tapped && G.attackers.includes(cp[0].uid), [cp.length]); ok('Echoing Assault: it is attacking that player', cp[0].atkTo === B.i, [cp[0].atkTo]); await runEndQueue(); ok('Echoing Assault: the copy is sacrificed at the end step', !A.bf.includes(cp[0]), []); G.attackers = []; }
            reset(); { const ch = put(A, "Esika's Chariot"); await tokenFx(A, 'blue Bird', 2, 2, 1, ['flying']); await settle2(); const bird = A.bf.find(x => x.token && /Bird/.test(x.card.name)); await CMD.blc_copyToken(A, {}, { o: bird }, ch); ok("Esika's Chariot: a copy of the token", tokN(A, 'Bird') === 2 && A.bf.filter(x => x.token && /Bird/.test(x.card.name)).every(b => has(b, 'flying') && pow(b) === 2), [tokN(A, 'Bird')]); ok("Esika's Chariot: its attack trigger takes a token you control", permMatches(bird, 'blc:myToken', A) && !permMatches(put(B, 'Grizzly Bears'), 'blc:myToken', A), []); }
            reset(); { const g = put(A, 'Grothama, All-Devouring'); const bolt = give(A, 'Lightning Bolt'); damage(g, 3, bolt); const big = put(B, 'Grizzly Bears'); big.tp = 9; big.sick = false; const hA = A.hand.length, hB = B.hand.length; G.active = B.i; await CMD.blc_grothFight(B, { gUid: g.uid }, null, big); await settle2(); ok('Grothama: the attacker fights it and it dies', !A.bf.includes(g) && A.gy.includes(g), [A.bf.length]); ok('Grothama: each player draws for the damage their sources dealt to it this turn', A.hand.length === hA + 3 && B.hand.length === hB + 11, [A.hand.length - hA, B.hand.length - hB]); G.active = A.i; }
            reset(); { const g = put(A, 'Grothama, All-Devouring'); const hg = put(B, 'Hill Giant'); hg.sick = false; G.active = B.i; G.attackers = [hg.uid]; fire('attacks', { list: [hg] }); ok('Grothama: every other attacking creature gets a trigger (the opponent decides for theirs)', (G.trigQ || []).some(q => q.o === hg && q.effects.some(e => e.id === 'blc_grothFight')), [(G.trigQ || []).length]); G.trigQ = []; G.attackers = []; G.active = A.i; }
            reset(); { const hk = put(A, 'Pyreswipe Hawk'); hk.sick = false; put(A, 'Sol Ring'); const ba = pow(hk); await CMD.blc_hawkAttack(A, {}, null, hk); ok('Pyreswipe Hawk: +X/+0 for the greatest mana value among your artifacts', pow(hk) === ba + 1, [pow(hk) - ba]);
              const theirs = put(B, 'Sol Ring'); G.curMulti = null; await CMD.blc_hawkSteal(A, {}, null, hk); ok('Pyreswipe Hawk: gains control of an artifact', A.bf.includes(theirs) && theirs.owner === A.i, [theirs.owner]); dieOrLeave(hk, 'gy'); await settle2(); sba(); ok('Pyreswipe Hawk: control ends when the Hawk is gone', B.bf.includes(theirs) && theirs.owner === B.i, [theirs.owner]); }

            reset(); { G.attackers = []; ok('No broken invariants', T.invariants().length === 0, T.invariants()); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('blc5', results, []);
    writeOut('blc5', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
