// Starter Commander Decks First Flight and Grave Danger (SCD, 2026-12-26): behaviour checks for rules/scd1.js and 15zz-scd1.js. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = ['scd-first-flight', 'scd-grave-danger'];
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
            const tokZ = (P, n) => { for (let k = 0; k < n; k++) otcMakeTok(P, otcTokCard('Zombie', 'Creature \u2014 Zombie', 2, 2, ['B'], '')); };
            const flyer = (P, n) => { const o = putQ(P, n || 'Serra Angel'); return o; };
            await tc('flyers', async () => {
                reset4(); const ar = putQ(A, 'Archon of Redemption'); const ang = putQ(A, 'Serra Angel');
                ok('Archon of Redemption: triggers for itself or another flyer entering', TRIG_FN.sc_myFlyerEnters(ar, { o: ang }) === true && TRIG_FN.sc_myFlyerEnters(ar, { o: putQ(A, 'Grizzly Bears') }) === false, []);
                A.life = 20; G.ctxObj = ang; await run(A, [cmd('sc_archon')], null, ar); G.ctxObj = null; ok('Archon of Redemption: gains life equal to its power', A.life === 20 + pow(ang), A.life);
                reset4(); const m = putQ(A, 'Steel-Plume Marshal'); const f2 = putQ(A, 'Serra Angel'), g = putQ(A, 'Grizzly Bears'); G.attackers = [m.uid, f2.uid, g.uid]; const p0 = pow(f2); CMD.sc_pumpFlyers(A, { p: 2, q: 2, other: true }, null, m);
                ok('Steel-Plume Marshal: other attacking flyers get +2/+2, not the ground creature or itself', pow(f2) === p0 + 2 && pow(g) === 2 && pow(m) === Number(C['Steel-Plume Marshal'].power), [pow(f2), pow(g)]); G.attackers = [];
                reset4(); const kl = putQ(A, 'Kangee\'s Lieutenant'); const f3 = putQ(A, 'Serra Angel'), g3 = putQ(A, 'Grizzly Bears'); G.attackers = [kl.uid, f3.uid, g3.uid]; const q0 = pow(f3); CMD.sc_pumpFlyers(A, { p: 1, q: 1 }, null, kl); ok('Kangee\'s Lieutenant: attacking flyers get +1/+1', pow(f3) === q0 + 1 && pow(g3) === 2, pow(f3));
                reset4(); const ks = putQ(A, 'Kangee, Sky Warden'); const f4 = putQ(A, 'Serra Angel'); G.attackers = [ks.uid, f4.uid]; const r0 = pow(f4); CMD.sc_pumpFlyers(A, { p: 2, q: 0 }, null, ks); ok('Kangee, Sky Warden: attacking flyers get +2/+0', pow(f4) === r0 + 2, pow(f4)); G.attackers = [];
                G.blocks = { 1: [f4.uid] }; const t0 = tou(f4); CMD.sc_pumpBlockers(A, {}, null, ks); ok('Kangee, Sky Warden: blocking flyers get +0/+2', tou(f4) === t0 + 2, tou(f4)); G.blocks = {};
                reset4(); const th = putQ(A, 'Ever-Watching Threshold'); const at = putQ(B, 'Grizzly Bears'); at.atkTo = 0; G.defender = 0; ok('Ever-Watching Threshold: an opponent attacking you triggers it', TRIG_FN.sc_oppAttackedMe(th, { list: [at] }) === true, []); at.atkTo = 2; G.defender = 2; ok('Ever-Watching Threshold: not when they attack someone else', TRIG_FN.sc_oppAttackedMe(th, { list: [at] }) === false, []); G.defender = 1;
                reset4(); putQ(A, 'Gravitational Shift'); const f5 = putQ(A, 'Serra Angel'), g5 = putQ(B, 'Grizzly Bears'); ok('Gravitational Shift: flyers +2/+0, others -2/-0', pow(f5) === Number(C['Serra Angel'].power) + 2 && pow(g5) === 0, [pow(f5), pow(g5)]);
                reset4(); const sp = putQ(A, 'Inspired Sphinx'); const l0 = A.library.length; CMD.sc_sphinx(A, {}, null, sp); ok('Inspired Sphinx: draws a card for each opponent (2)', A.library.length === l0 - 2, A.library.length);
                reset4(); const wr = putQ(A, 'Windreader Sphinx'); const fa = putQ(B, 'Serra Angel'), fb = putQ(B, 'Serra Angel'); const l1 = A.library.length; fire('attacks', { list: [fa, fb] }); await flushTriggers(); await runStack(); await settle2(); ok('Windreader Sphinx: a draw for each attacking flyer, any player', A.library.length === l1 - 2, A.library.length);
                reset4(); const sk = putQ(A, 'Skycat Sovereign'); const b0 = pow(sk); putQ(A, 'Serra Angel'); putQ(A, 'Serra Angel'); ok('Skycat Sovereign: +1/+1 for each other flyer you control', pow(sk) === b0 + 2, pow(sk));
                reset4(); const mh = putQ(A, 'Moorland Haunt'); toGy(A, 'Grizzly Bears'); putQ(A, 'Plains'); putQ(A, 'Island'); G.priority = null; const a = actsOf(mh).find(x => x.scExileCreature); const rr = await activate(A, mh, a); await runStack(); await settle2();
                ok('Moorland Haunt: exiles a creature card from your graveyard and makes a 1/1 flying Spirit', rr !== false && A.exile.length === 1 && A.bf.some(x => x.token && /Spirit/.test(x.card.type) && has(x, 'flying')), [rr, A.exile.length]);
                reset4(); const gg = putQ(A, 'Aven Gagglemaster'); putQ(A, 'Serra Angel'); A.life = 10; CMD.sc_gagglemaster(A, {}, null, gg); ok('Aven Gagglemaster: 2 life for each creature with flying you control', A.life >= 14, A.life);
                reset4(); const rl = give(A, 'Rally of Wings'); const f6 = putQ(A, 'Serra Angel'), g6 = putQ(A, 'Grizzly Bears'); f6.tapped = true; g6.tapped = true; await run(A, [cmd('sc_rally')], null, rl); ok('Rally of Wings: untaps your creatures, flyers get +2/+2', !f6.tapped && !g6.tapped && pow(f6) === Number(C['Serra Angel'].power) + 2 && pow(g6) === 2, []);
                reset4(); const ts = putQ(A, 'Tide Skimmer'); const f7 = putQ(A, 'Serra Angel'), f8 = putQ(A, 'Serra Angel'); ok('Tide Skimmer: two or more attacking flyers', TRIG_FN.sc_attackTwoFlyers(ts, { list: [f7, f8] }) === true && TRIG_FN.sc_attackTwoFlyers(ts, { list: [f7] }) === false, []);
                reset4(); putQ(A, 'Warden of Evos Isle'); const sa = give(A, 'Serra Angel'), gb = give(A, 'Grizzly Bears'); ok('Warden of Evos Isle: flying creature spells cost {1} less', costOf(A, sa).generic === Number(parseCost(C['Serra Angel'].cost).generic || 0) - 1 && costOf(A, gb).generic === 1, [costOf(A, sa).generic]);
                reset4(); putQ(A, 'Jubilant Skybonder'); const fl = putQ(A, 'Serra Angel'); const bolt = give(B, 'Lightning Bolt'); bolt._tgt = { o: fl }; const cc = costOf(B, bolt).generic; bolt._tgt = null; ok('Jubilant Skybonder: spells opponents cast that target a flyer cost {2} more', cc === 2, cc);
                reset4(); const si = putQ(A, 'Staggering Insight'); const cr = putQ(A, 'Grizzly Bears'); si.attachedTo = cr.uid; permVer++; ok('Staggering Insight: +1/+1 and lifelink', pow(cr) === 3 && has(cr, 'lifelink'), pow(cr)); const l2 = A.library.length; CMD.sc_hostDraw(A, {}, null, si); ok('Staggering Insight: the creature draws a card when it hits a player', A.library.length === l2 - 1, []);
            });
            await tc('zombies', async () => {
                reset4(); const ld = putQ(A, 'Laboratory Drudge'); A.scGyTurn = 0; ok('Laboratory Drudge: nothing at the end step if no graveyard use', TRIG_FN.sc_gyUsed(ld, {}) === false, []); const sh = toGy(A, 'Lightning Bolt'); putQ(A, 'Mountain'); await castSpell(A, sh, { p: B }); ok('Laboratory Drudge: a spell cast from a graveyard counts', A.scGyTurn === G.turn && TRIG_FN.sc_gyUsed(ld, {}) === true, A.scGyTurn); G.stack.length = 0;
                reset4(); const gs = putQ(A, 'Gravespawn Sovereign'); tokZ(A, 5); const tgt = toGy(B, 'Serra Angel'); pre('sc_gravespawn', tgt); G.priority = null; const a = actsOf(gs).find(x => x.scTapZombies); const rr = await activate(A, gs, a); done(); await runStack(); await settle2();
                ok('Gravespawn Sovereign: tapping five Zombies puts a creature card from a graveyard onto the battlefield under your control', rr !== false && A.bf.includes(tgt) && A.bf.filter(x => x.tapped && x.token).length === 5, [rr, A.bf.length]);
                reset4(); const li = putQ(A, 'Liliana, Untouched by Death'); li.ctr.loyalty = 4; A.library.length = 0; ['Mountain', 'Mountain'].forEach(n => A.library.push(makeObj(C[n], A.i))); A.library.push(makeObj(C['Unbreathing Horde'], A.i)); B.life = 20; A.life = 20; CMD.sc_lilianaPlus(A, {}, null, li);
                ok('Liliana, Untouched by Death: +1 with a Zombie milled drains 2', B.life === 18 && A.life === 22, [B.life, A.life]);
                tokZ(A, 2); const vic = putQ(B, 'Hill Giant'); CMD.sc_lilianaMinus(A, {}, { o: vic }, li); ok('Liliana, Untouched by Death: -2 gives -X/-X (X = Zombies)', tou(vic) === Number(C['Hill Giant'].toughness) - 2, tou(vic));
                CMD.sc_lilianaUlt(A, {}, null, li); const zc = toGy(A, 'Unbreathing Horde'); ok('Liliana, Untouched by Death: -3 lets you cast Zombie spells from your graveyard', gyCastOk(A, zc) === true, []);
                reset4(); const sc = toGy(A, 'Scourge of Nel Toth'); putQ(A, 'Grizzly Bears'); ok('Scourge of Nel Toth: needs two creatures to sacrifice', castAsOk(A, sc, 'scScourge') === false, []); putQ(A, 'Hill Giant'); ok('Scourge of Nel Toth: castable from the graveyard with two creatures', castAsOk(A, sc, 'scScourge') === true, []);
                sc.castAs = 'scScourge'; const cst = costOf(A, sc); sc.castAs = null; ok('Scourge of Nel Toth: costs {B}{B}', cst.B === 2 && !cst.generic, JSON.stringify(cst));
                for (let k = 0; k < 2; k++) putQ(A, 'Swamp'); const bearsN = A.bf.filter(isCreature).length; sc.castAs = 'scScourge'; await castSpell(A, sc); await runStack(); await settle2(); ok('Scourge of Nel Toth: cast from the graveyard sacrificing two creatures', A.bf.includes(sc) && A.bf.filter(isCreature).length === bearsN - 2 + 1, [A.bf.map(x => x.card.name)]);
                reset4(); tokZ(A, 3); toGy(A, 'Unbreathing Horde'); const h = makeObj(C['Unbreathing Horde'], A.i); ok('Unbreathing Horde: counts other Zombies and Zombie cards in the graveyard', countFn('scZombies')(h) === 4, countFn('scZombies')(h));
                const hb = putQ(A, 'Unbreathing Horde'); hb.counters = 2; damage(hb, 5, srcObj(B)); ok('Unbreathing Horde: damage is prevented and a +1/+1 counter removed', hb.dmg === 0 && hb.counters === 1, [hb.dmg, hb.counters]);
                reset4(); const za = give(A, 'Zombie Apocalypse'); const z1 = toGy(A, 'Scourge of Nel Toth'), nz = toGy(A, 'Grizzly Bears'); const hu = putQ(B, 'Serra Angel'); hu.card = { ...hu.card, type: 'Creature \u2014 Human' }; delete hu.card._r; permVer++; await run(A, [cmd('sc_apocalypse')], null, za);
                ok('Zombie Apocalypse: Zombies return tapped, then all Humans are destroyed', A.bf.includes(z1) && z1.tapped && A.gy.includes(nz) && !B.bf.includes(hu), []);
                reset4(); const hl = putQ(A, 'Havengul Lich'); const dead = toGy(B, 'Serra Angel'); pre('sc_lich', dead); CMD.sc_lich(A, {}, null, hl); done(); ok('Havengul Lich: you may cast the creature card from any graveyard this turn', gyCastOk(A, dead) === true, []);
                reset4(); const gr = putQ(A, 'Grimoire of the Dead'); A.hand.push(makeObj(C['Mountain'], A.i)); putQ(A, 'Swamp'); gr.sick = false; G.priority = null; const a1 = actsOf(gr).find(x => (x.effects || []).some(e => e.t === 'namedCounter')); const r1 = await activate(A, gr, a1); await runStack(); await settle2(); ok('Grimoire of the Dead: discard a card for a study counter', r1 !== false && gr.ctr.study === 1, [r1, gr.ctr.study]);
                gr.ctr.study = 3; gr.tapped = false; const dd = toGy(A, 'Serra Angel'), de = toGy(B, 'Grizzly Bears'); const a2 = actsOf(gr).find(x => x.scStudy3); const r2 = await activate(A, gr, a2); await runStack(); await settle2();
                ok('Grimoire of the Dead: three study counters and a sacrifice put every graveyard creature onto the battlefield as black Zombies', r2 !== false && A.bf.includes(dd) && A.bf.includes(de) && hasType(dd, 'Zombie') && (dd.card.colors || []).includes('B') && !A.bf.includes(gr), [r2, A.bf.length]);
                reset4(); const lp = give(A, 'Lazotep Plating'); const bb = putQ(A, 'Grizzly Bears'); await run(A, [cmd('sc_plating')], null, lp); ok('Lazotep Plating: you and your permanents gain hexproof', has(bb, 'hexproof') && A.hexTurn === G.turn, []);
                reset4(); const cr = give(A, 'Cruel Revival'); const tz = toGy(A, 'Unbreathing Horde'); const v1 = putQ(B, 'Hill Giant'); pre('sc_cruelRevival', tz); await run(A, [cmd('sc_cruelRevival', { target: 'perm', filter: 'sc:nonZombie' })], { o: v1 }, cr); done(); ok('Cruel Revival: destroys the non-Zombie and returns a Zombie card to hand', !B.bf.includes(v1) && A.hand.includes(tz), []);
                const zv = putQ(B, 'Unbreathing Horde'); ok('Cruel Revival: Zombies are not legal targets', !validTargets(A, cmd('sc_cruelRevival', { target: 'perm', filter: 'sc:nonZombie' }), cr).some(v => v.o === zv), []);
                reset4(); const cd = putQ(A, 'Curse of Disturbance'); cd.hostPlayer = 1; const atk = putQ(Cc, 'Grizzly Bears'); atk.atkTo = 1; G.defender = 1; const z0 = A.bf.filter(x => x.token).length; fire('attacks', { list: [atk] }); await flushTriggers(); await runStack(); await settle2();
                ok('Curse of Disturbance: a Zombie for you and for each opponent attacking that player', A.bf.filter(x => x.token).length === z0 + 1 && Cc.bf.filter(x => x.token).length === 1, [A.bf.length, Cc.bf.length]);
                reset4(); const lg = putQ(A, 'Lotleth Giant'); toGy(A, 'Grizzly Bears'); toGy(A, 'Hill Giant'); const b0 = B.life; CMD.sc_lotleth(A, {}, { p: B }, lg); ok('Lotleth Giant: 1 damage per creature card in your graveyard', B.life === b0 - 2, B.life);
                reset4(); const sr = putQ(A, 'Spark Reaper'); putQ(A, 'Grizzly Bears'); for (let k = 0; k < 3; k++) putQ(A, 'Swamp'); A.life = 10; G.priority = null; const l3 = A.library.length; const a3 = actsOf(sr).find(x => x.cost && x.cost.sacPerm); const r3 = await activate(A, sr, a3); await runStack(); await settle2(); ok('Spark Reaper: sacrifice a creature, gain 1 life and draw a card', r3 !== false && A.life >= 11 && A.library.length === l3 - 1, [r3, A.life]);
                reset4(); putQ(A, 'Vizier of the Scorpion'); tokZ(A, 1); const zt = A.bf.find(x => x.token); const nt = putQ(A, 'Unbreathing Horde'); ok('Vizier of the Scorpion: Zombie tokens have deathtouch, other Zombies do not', has(zt, 'deathtouch') && !has(nt, 'deathtouch'), []);
            });

        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('scd1', results, []);
    writeOut('scd1', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();

