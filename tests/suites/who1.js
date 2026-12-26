// Doctor Who deck Blast from the Past (WHO, 2026-12-26): behaviour checks for rules/who1.js and 15zz-who1.js. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = ['who-blast-from-the-past'];
const NAMES = new Set(['Grizzly Bears', 'Hill Giant', 'Serra Angel', 'Lightning Bolt', 'Divination', 'Sol Ring', 'Plains', 'Island', 'Swamp', 'Mountain', 'Forest', 'Llanowar Elves', 'Counterspell', 'Wind Drake', 'Shock', 'Giant Growth', 'Tyrox, Saurid Tyrant', 'Lignify', 'Hill Giant']);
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
            ok('every card of the six decks is in the offline card file (' + missing.length + ' missing)', missing.length === 0, missing.slice(0, 8));
            const mk = () => ({ name: 'T', format: 'commander', commander: C['Tyrox, Saurid Tyrant'], entries: [{ card: C['Mountain'], n: 99 }], source: 'test' });
            await newGame(mk(), mk(), null, [mk()]);
            const [A, B] = G.players;
            const reset = () => {
                T.clear(); G.active = 0; G.turn = 8; G.phase = 'main1'; G.busy = false; G.firstTurn = false; G.stack.length = 0; G.attackers = []; G.blocks = {}; G.endQ = []; G.extraCombat = 0; G.defender = 1; G.hgPrevArt = null; G.attackers = []; G.monarch = null;
                G.players.forEach(P => { P.lostTurn = 0; P.lostN = 0; P.gainedTurn = 0; P.gainedAmt = 0; P.bbGainT = 0; P.discardTurn = 0; P.discardN = 0; P.energy = 0; P.isAI = true; P.aiLevel = 'normal'; P.aiStyle = null; P.tune = {}; P.life = 40; P.hand.length = 0; P.command.length = 0; P.gy.length = 0; P.exile.length = 0; P.pool = []; P.library.length = 0; for (let i = 0; i < 30; i++) P.library.push(makeObj(C['Island'], P.i)); });
            };
            const put = (P, n) => { const o = T.put(P, C[n]); o.sick = false; return o; };
            const give = (P, n) => { const o = makeObj(C[n], P.i); P.hand.push(o); return o; };
            const toGy = (P, n) => { const o = makeObj(C[n], P.i); P.gy.push(o); return o; };
            const lib = (P, n) => { const o = makeObj(C[n], P.i); P.library.push(o); return o; };
            const settle2 = async () => { sba(); await settle(); sba(); await settle(); };
            
            const Cc = G.players[2];
            const run = async (P, effects, target, src) => { await resolveEffects(P, effects, target, src); await settle2(); };
            const atk = (xs, to) => { xs.forEach(x => { x.atkTo = to; }); G.attackers = xs.map(x => x.uid); };

            const act1 = (o, f) => actsOf(o).find(f);
            const putS = async (P, n) => { const o = put(P, n); await settle2(); return o; };
            const fakeLand = (P, type, name) => { const o = makeObj({ ...C['Forest'], id: 'fake-' + name, name, type }, P.i); o.sick = false; P.bf.push(o); return o; };
            const cast = async (P, n, tgt) => { const c = give(P, n); await castSpell(P, c, tgt); return c; };

            const reset2 = () => { reset(); G.players.forEach(P => { P.rad = 0; P.gainedTurn = 0; P.cityBlessing = false; P.ltElf = null; P.ltDmg = null; P.ltGollum = null; P.slRing = null; P.ltFoodTurn = 0; P.mcLeftTurn = 0; P.ltDrawStepTurn = 0; }); G.monarch = null; G.pipSingleCombat = 0; G.ltNoAtkP = null; G.ltChampNoAtk = null; G.fogNonType = null; G.inDrawStep = false; G.inCombatDamage = false; };
            const A3 = G.players[2];
            const reset3 = () => { reset2(); G.players.forEach(P => { P.ncIS = null; P.ncDrawN = null; P.ncKessTurn = 0; P.ncSoprano = null; P.ncIndulge = 0; P.ncStampede = null; P.mcDied = null; P.ncGyCreatureLeft = 0; }); G.ncHit = null; };
            const putQ = (P, n) => { const o = makeObj(C[n], P.i); o.sick = false; P.bf.push(o); permVer++; return o; };
            const tok = (P, n) => P.bf.filter(x => x.token && x.card.name === n);
            const roleOf = x => attachmentsOf(x.uid).filter(a => a.wcRole);
            const stackSpell = (P, o) => { const it = { id: 9000 + G.stack.length, kind: 'spell', o, P, name: o.card.name, target: null }; G.stack.push(it); return it; };
                        const runEndQueueSafe = async () => { const q = (G.endQ || []).splice(0); for (const it of q) await it.fn(); };
            const pre = (id, v) => { G.curMulti = { cmd: { [id]: v } }; };
            const done = () => { G.curMulti = null; };
            const ctr = (o, k) => k === '+1/+1' ? Math.max(0, o.counters) : ((o.ctr && o.ctr[k]) || 0);
            const reset4 = () => { reset3(); G.players.forEach(P => { P.nkJace = 0; P.nkAkki = 0; P.cbCut = 0; P.cbMustAtk = 0; P.cbAkroan = 0; P.cbLeftTurn = 0; P.emblems = []; P.gy.length = 0; P.exile.length = 0; P.hand.length = 0; P.library.length = 0; for (let k = 0; k < 30; k++) P.library.push(makeObj(C['Mountain'], P.i)); P.life = 40; P.pool = []; P.bf.length = 0; }); G.initiative = null; G.cbQ = []; G.trigQ = []; G.ctxRaw = null; G.ctxObj = null; G.curMulti = null; G.attackers = []; G.blocks = {}; G.extraCombat = 0; permVer++; };
            const mana = (P, n, nm) => { for (let k = 0; k < n; k++) putQ(P, nm || 'Mountain'); };

            const tc = async (label, fn) => { try { await fn(); } catch (e) { out.push([label + ' threw: ' + e.message, false, String(e.stack).split('\n').slice(0, 4)]); } };
            const srcObj = P => makeObj({ name: 'Test source', type: 'Instant', text: '', id: 'test-src', cost: '', cmc: 0, colors: [] }, P.i);

            const tokN = (P, n) => { for (let k = 0; k < n; k++) otcMakeTok(P, otcTokCard('Zombie', 'Creature \u2014 Zombie', 2, 2, ['B'], '')); };
            await tc('time', async () => {
                reset4(); const s = makeObj(C['Grizzly Bears'], A.i); whoSuspendExile(A, s, 2, null);
                await whoTimeTravel(A);
                ok('time travel (computer): removes a counter from a suspended card', s.ctr.time === 1, s.ctr.time);
                await whoTimeChange(A, s, -1); await settle2();
                ok('removing the last time counter casts the card', !A.exile.includes(s) && (A.bf.includes(s) || G.stack.some(it => it.o === s)));
                reset4(); const pm = putQ(A, 'Sol Ring'); await whoTimeChange(A, pm, 2); ok('a permanent gets time counters', pm.ctr.time === 2); await whoTimeChange(A, pm, -1); ok('and loses one', pm.ctr.time === 1);
            });
            await tc('fourth', async () => {
                reset4(); putQ(A, 'The Fourth Doctor'); mana(A, 3); const sr = lib(A, 'Sol Ring'); const sr2 = lib(A, 'Sol Ring');
                ok('Fourth Doctor: the historic top card can be cast', canCastNow(A, sr2));
                await castSpell(A, sr2); await settle2();
                ok('casting it creates a Food', A.bf.some(x => x.token && /Food/.test(x.card.name)), A.bf.map(x => x.card.name));
                ok('only once each turn', !canCastNow(A, sr));
                reset4(); putQ(A, 'The Fourth Doctor'); const ld = lib(A, 'Gallifrey Council Chamber'); await playLand(A, ld); await settle2();
                ok('a historic land can be played from the top', A.bf.includes(ld) && !A.library.includes(ld));
            });
            await tc('jo', async () => {
                reset4(); const jo = putQ(A, 'Jo Grant'); mana(A, 3, 'Plains'); const sr = give(A, 'Sol Ring'); A.library.push(makeObj(C['Plains'], A.i));
                ok('Jo Grant: a historic card in hand can be cycled', canCycle(A, sr));
                const n0 = jo.counters; await cycle(A, sr); await settle2();
                ok('cycling puts a +1/+1 counter on Jo Grant', jo.counters === n0 + 1, jo.counters);
                reset4(); const bears = give(A, 'Grizzly Bears'); ok('a nonhistoric card has no cycling', !canCycle(A, bears));
            });
            await tc('sagaStatics', async () => {
                reset4(); putQ(A, 'Barbara Wright'); ok('Barbara Wright: Sagas have read ahead', whoReadAheadOn(A));
                reset4(); putQ(A, 'Ian Chesterton'); const sg = give(A, 'The War Games'); ok('Ian Chesterton: a Saga spell has replicate equal to its mana cost; other spells do not', !!repCostOf(A, sg) && !repCostOf(A, give(A, 'Grizzly Bears')), repCostOf(A, sg));
                reset4(); A.whoCastTurn = 0; putQ(A, 'Peri Brown'); const sr = give(A, 'Sol Ring'); ok('Peri Brown: the first historic spell has convoke', hasConvoke(sr)); A.whoCastTurn = G.turn; A.whoHistN = 1; ok('the second one does not', !hasConvoke(sr));
            });
            await tc('leela', async () => {
                reset4(); const le = putQ(A, 'Leela, Sevateem Warrior'); G.inDrawStep = false; drawCards(B, 1); await settle2();
                ok('Leela: an opponent drawing outside their draw step adds a counter', le.counters === 1, le.counters);
                G.inDrawStep = true; B.whoDsTurn = 0; drawCards(B, 1); await settle2(); ok('the first draw of a draw step does not', le.counters === 1, le.counters);
                drawCards(B, 1); await settle2(); ok('a second draw in the draw step does', le.counters === 2, le.counters); G.inDrawStep = false;
            });
            await tc('nyssa', async () => {
                reset4(); const ny = putQ(A, 'Nyssa of Traken'); const bc = putQ(B, 'Grizzly Bears'); A.library.push(makeObj(C['Plains'], A.i), makeObj(C['Plains'], A.i));
                makeArtifactToken(A, 'treasure'); makeArtifactToken(A, 'food'); const t0 = A.bf.filter(x => x.token).length; const h0 = A.hand.length; atk([ny], 1); fire('attacks', { list: [ny] }); await settle2();
                ok('Nyssa: sacrifices artifacts, taps a creature and draws that many', bc.tapped && A.hand.length - h0 >= 1 && A.hand.length - h0 === t0 - A.bf.filter(x => x.token).length, [bc.tapped, A.hand.length - h0, t0, A.bf.filter(x => x.token).length]);
            });
            await tc('second', async () => {
                reset4(); const sd = putQ(A, 'The Second Doctor'); for (let k = 0; k < 10; k++) A.hand.push(makeObj(C['Plains'], A.i)); ok('Second Doctor: no maximum hand size', maxHandSize(A) === Infinity && maxHandSize(B) === Infinity);
                B.library.push(makeObj(C['Plains'], B.i)); A.library.push(makeObj(C['Plains'], A.i)); const bh = B.hand.length;
                await run(A, [cmd('who_second')], null, sd);
                ok('each player draws (the computer says yes) and the opponent who drew is marked', B.hand.length === bh + 1 && B.whoNoAtk && B.whoNoAtk[0] !== undefined, [B.hand.length, bh, B.whoNoAtk]);
                const bg = putQ(B, 'Grizzly Bears'); G.active = 1; G.turn += 1; ok('they can\'t attack the Doctor\'s controller during their next turn', cmdBarredFrom(bg, 0)); ok('...but can attack someone else', !cmdBarredFrom(bg, 2)); G.turn += 2; ok('...and can again two turns later', !cmdBarredFrom(bg, 0));
            });
            await tc('third', async () => {
                reset4(); const td = putQ(A, 'The Third Doctor'); await settle2(); const base = pow(td); makeArtifactToken(A, 'treasure'); makeArtifactToken(A, 'food'); permVer++;
                ok('Third Doctor: +1/+1 per noncreature token', pow(td) === base + 2, [base, pow(td)]);
            });
            await tc('modal', async () => {
                reset4(); putQ(A, 'Grizzly Bears'); otcMakeTok(B, otcTokCard('Zombie', 'Creature \u2014 Zombie', 2, 2, ['B'], '')); const cc = give(A, 'Crisis of Conscience');
                await run(A, Rx(cc).modes[0], null, cc); ok('Crisis of Conscience: destroy all tokens', !B.bf.some(x => x.token) && A.bf.some(x => x.card.name === 'Grizzly Bears'));
                await run(A, Rx(cc).modes[1], null, cc); ok('Crisis of Conscience: destroy all nonland, nontoken permanents', !A.bf.some(x => x.card.name === 'Grizzly Bears'));
                reset4(); const rp = give(A, 'Reverse the Polarity'); const wl = putQ(A, 'Serra Angel'); putQ(A, 'Grizzly Bears'); const w0 = [pow(wl), tou(wl)]; await run(A, Rx(rp).modes[1], null, rp);
                ok('Reverse the Polarity: switches power and toughness (Serra Angel 4/4 is symmetric, so check a 2/2 and a lopsided creature)', pow(wl) === w0[1] && tou(wl) === w0[0], [w0, pow(wl), tou(wl)]);
                const lopName = Object.keys(C).find(n => /Creature/.test(C[n].type) && /^\d$/.test(C[n].power) && /^\d$/.test(C[n].toughness) && C[n].power !== C[n].toughness); const lop = putQ(A, lopName); permVer++; const l0 = [pow(lop), tou(lop)]; await run(A, Rx(rp).modes[1], null, rp);
                ok('...and a lopsided creature swaps (toggles back with a second cast)', pow(lop) === l0[1] && tou(lop) === l0[0] && l0[0] !== l0[1], [l0, pow(lop), tou(lop)]);
                const bears = putQ(A, 'Grizzly Bears'); G.attackers = [bears.uid]; await run(A, Rx(rp).modes[2], null, rp); const bl = putQ(B, 'Hill Giant'); ok('Reverse the Polarity: creatures can\'t be blocked', !canBlock(bl, bears));
                G.whoNoBlock = 0; reset4(); const ct = give(B, 'Counterspell'); const it = stackSpell(B, ct); await run(A, Rx(rp).modes[0], null, rp); ok('Reverse the Polarity: counters all other spells', !G.stack.includes(it));
            });
            await tc('docs', async () => {
                reset4(); const d1 = toGy(A, 'The Fourth Doctor'), d2 = lib(A, 'The Third Doctor'); A.library.push(makeObj(C['Plains'], A.i));
                const fd = give(A, 'The Five Doctors'); await run(A, [cmd('who_fiveDoctors')], null, fd); ok('The Five Doctors: Doctors from library and graveyard to hand', A.hand.includes(d1) && A.hand.includes(d2), A.hand.map(x => x.card.name));
                reset4(); const d3 = toGy(A, 'The Fourth Doctor'); const fk = give(A, 'The Five Doctors'); fk.kicked = true; await run(A, [cmd('who_fiveDoctors')], null, fk); ok('kicked: they enter the battlefield', A.bf.includes(d3), A.bf.map(x => x.card.name));
                reset4(); putQ(A, 'The Third Doctor'); const tu = give(A, 'Twice Upon a Time'); mana(A, 7, 'Island'); ok('Twice Upon a Time: can\'t be cast with fewer than two Doctors', !canCastNow(A, tu));
                putQ(A, 'The Second Doctor'); ok('...with two it can', canCastNow(A, tu));
                reset4(); putQ(A, 'Sol Ring'); const tv = give(A, 'Traverse Eternity'); A.library.push(...Array.from({ length: 5 }, () => makeObj(C['Plains'], A.i))); const h0 = A.hand.length; await run(A, Rx(tv).spell, null, tv); ok('Traverse Eternity: draws cards equal to the greatest historic mana value (Sol Ring = 1)', A.hand.length - h0 === 1, A.hand.length - h0);
                reset4(); const ue = putQ(A, 'An Unearthly Child'); A.library.length = 0; ['Plains', 'The Fourth Doctor', 'Plains'].forEach(n => A.library.push(makeObj(C[n], A.i))); await run(A, [cmd('who_unearthly')], null, ue); ok('An Unearthly Child: reveals until a Doctor and puts it into hand', A.hand.some(x => x.card.name === 'The Fourth Doctor'), A.hand.map(x => x.card.name));
            });
            await tc('regen', async () => {
                reset4(); const tl = putQ(A, 'The Fourth Doctor'); const hit = makeObj(C['The Third Doctor'], A.i); A.library.length = 0; A.library.push(hit, makeObj(C['Plains'], A.i)); const tr = give(A, 'Time Lord Regeneration');
                await run(A, Rx(tr).spell, { o: tl }, tr); destroy(tl); await settle2(); ok('Time Lord Regeneration: the Time Lord is replaced when it dies', A.bf.includes(hit), A.bf.map(x => x.card.name));
            });
            await tc('sagas', async () => {
                reset4(); const wg = putQ(A, 'The War Games'); await run(A, [cmd('who_warGames1')], null, wg); ok('The War Games: each player makes three tapped goaded Warriors', A.bf.filter(x => x.card.name === 'Warrior').length === 3 && B.bf.filter(x => x.card.name === 'Warrior').length === 3 && isGoaded(B.bf.find(x => x.card.name === 'Warrior')));
                await run(A, [cmd('who_warGames2')], null, wg); ok('II: +1/+1 counter on each Warrior', B.bf.find(x => x.card.name === 'Warrior').counters === 1);
                leaveBattlefield(wg, 'gy'); await settle2(); ok('the tokens stop being goaded when the Saga leaves', !isGoaded(B.bf.find(x => x.card.name === 'Warrior')));
                reset4(); const cf = putQ(A, 'The Curse of Fenric'); const vic = putQ(B, 'Hill Giant'); pre('who_fenric1', [vic]); await run(A, [cmd('who_fenric1')], null, cf); done(); ok('Fenric I: destroys it and gives its controller a 3/3 deathtouch Mutant', B.bf.some(x => x.card.name === 'Mutant') && !B.bf.includes(vic));
                const mine = putQ(A, 'Grizzly Bears'); pre('who_fenric2', mine); await run(A, [cmd('who_fenric2')], null, cf); done(); ok('Fenric II: becomes a 6/6 legendary Horror named Fenric', mine.card.name === 'Fenric' && pow(mine) === 6 && /Legendary/.test(mine.card.type), [mine.card.name, pow(mine)]);
                const mut = B.bf.find(x => x.card.name === 'Mutant'); pre('who_fenric3', { a: mut, b: mine }); await run(A, [cmd('who_fenric3')], null, cf); done(); ok('Fenric III: the Mutant fights Fenric (both take damage or die)', (mut.damage > 0 || !B.bf.includes(mut)) && (mine.damage > 0 || !A.bf.includes(mine)), [mut.damage, mine.damage]);
                reset4(); const ac = putQ(A, 'The Caves of Androzani'); const tapd = putQ(B, 'Hill Giant'); tapd.tapped = true; pre('who_androzani1', [tapd]); await run(A, [cmd('who_androzani1')], null, ac); done(); ok('Caves of Androzani I: two stun counters', (tapd.ctr.stun || 0) === 2, tapd.ctr);
                const g = putQ(A, 'Grizzly Bears'); g.counters = 1; await run(A, [cmd('who_androzani2')], null, ac); ok('II: an additional counter of a kind on each permanent with counters', g.counters === 2, g.counters);
            });
            await tc('misc', async () => {
                reset4(); const gs = putQ(A, 'Gallifrey Stands'); const d = toGy(A, 'The Fourth Doctor'); await run(A, [cmd('who_gallifreyReturn')], null, gs); ok('Gallifrey Stands: returns Doctors from the graveyard', A.hand.includes(d));
                for (let k = 0; k < 13; k++) { const x = makeObj(C['The Third Doctor'], A.i); A.bf.push(x); } permVer++; await run(A, [cmd('who_gallifreyUp')], null, gs); ok('thirteen Doctors wins the game', G.over === true, G.over); G.over = false;
                reset4(); const rr = putQ(A, 'Romana II'); const tk = otcMakeTok(A, otcTokCard('Soldier', 'Creature \u2014 Soldier', 1, 1, ['W'], '')); await settle2(); const n0 = A.bf.filter(x => x.card.name === 'Soldier').length; await run(A, [cmd('who_romana', { target: 'perm', filter: 'whoTokenNew' })], { o: tk }, rr); ok('Romana II: a tapped token copy of a token that entered this turn', A.bf.filter(x => x.card.name === 'Soldier').length === n0 + 1 && A.bf.filter(x => x.card.name === 'Soldier').some(x => x.tapped));
                reset4(); const cl = putQ(A, 'Trenzalore Clocktower'); const t0 = (cl.ctr.time || 0); tapSource(A, cl); ok('Trenzalore Clocktower: tapping it for mana puts a time counter on it', (cl.ctr.time || 0) === t0 + 1, cl.ctr);
                reset4(); const eb = give(A, 'Banish to Another Universe'); const b0 = totalCost(A, eb).generic || 0; putQ(A, 'Sol Ring'); putQ(A, 'Sol Ring'); ok('Banish to Another Universe: affinity for historic permanents (two Sol Rings)', (totalCost(A, eb).generic || 0) === Math.max(0, b0 - 2), [b0, totalCost(A, eb)]);
                reset4(); const ad = putQ(A, 'Adric, Mathematical Genius'); ok('Adric has an activated copy ability', actsOf(ad).length >= 1);
            });

        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('who1', results, []);
    writeOut('who1', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
