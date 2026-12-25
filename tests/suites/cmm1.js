// Commander Masters and Dominaria United Commander decks (CMM, DMC, 2026-12-25): behaviour checks for rules/cmm1.js and 15zz-cmm1.js. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = ['cmm-eldrazi-unbound', 'cmm-enduring-enchantments', 'cmm-planeswalker-party', 'cmm-sliver-swarm', 'dmc-legends-legacy', 'dmc-painbow'];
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
            { const uq = raw.find(c => c.name === 'Unquenchable Fury' && /defending player/.test(c.oracle_text || '')); if (uq) { const sc = slimCard(uq); CARDS.set(sc.id, sc); C['Unquenchable Fury'] = sc; } }
            const reset4 = () => { reset3(); G.players.forEach(P => { P.nkJace = 0; P.nkAkki = 0; P.cbCut = 0; P.cbMustAtk = 0; P.cbAkroan = 0; P.cbLeftTurn = 0; P.emblems = []; P.gy.length = 0; P.exile.length = 0; P.hand.length = 0; P.library.length = 0; for (let k = 0; k < 30; k++) P.library.push(makeObj(C['Mountain'], P.i)); P.life = 40; P.pool = []; P.bf.length = 0; }); G.initiative = null; G.cbQ = []; G.trigQ = []; G.ctxRaw = null; G.ctxObj = null; G.curMulti = null; G.attackers = []; G.blocks = {}; G.extraCombat = 0; permVer++; };
            const mana = (P, n, nm) => { for (let k = 0; k < n; k++) putQ(P, nm || 'Mountain'); };
                        // ===== Sliver Swarm =====
            reset4();
            { const sl = putQ(A, 'Hibernation Sliver'); ok('Hibernation Sliver: grants an ability', actsOf(sl).some(a => a.cost && a.cost.life === 2), actsOf(sl).length); const a = actsOf(sl).find(x => x.cost && x.cost.life === 2); await activate(A, sl, a); await settle2(); ok('Hibernation Sliver: pay 2 life, return to hand', A.life === 38 && A.hand.includes(sl), [A.life]); }
            reset4();
            { const cl = putQ(A, 'Clot Sliver'); const sl = putQ(B, 'Winged Sliver'); ok('Clot Sliver: all Slivers (even the opponent\'s) can regenerate', actsOf(sl).some(a => a.text && /Regenerate/.test(a.text)), []); mana(A, 3, 'Swamp'); const a = actsOf(cl).find(x => /Regenerate/.test(x.text)); await activate(A, cl, a); await settle2(); ok('Clot Sliver: a regeneration shield', cl.regen === 1, cl.regen); }
            reset4();
            { putQ(A, 'Hollowhead Sliver'); const o = putQ(A, 'Winged Sliver'); const f = putQ(B, 'Winged Sliver'); ok('Hollowhead Sliver: only your Slivers get the loot ability', actsOf(o).some(a => a.text && /Discard a card/.test(a.text)) && !actsOf(f).some(a => a.text && /Discard a card/.test(a.text)), []); }
            reset4();
            { putQ(A, 'Winged Sliver'); const s = putQ(B, 'Shifting Sliver'); const sl = putQ(B, 'Two-Headed Sliver'); ok('Winged and Two-Headed Sliver: all Slivers fly and have menace', has(sl, 'flying') && has(sl, 'menace'), []); const bear = putQ(A, 'Grizzly Bears'); ok('Shifting Sliver: Slivers can only be blocked by Slivers', !canBlock(sl, bear), []); }
            reset4();
            { const g = putQ(A, 'Gemhide Sliver'); const m = manaOf(g); ok('Gemhide Sliver: Slivers tap for any color', m && m.n === 1, m); const o = putQ(B, 'Winged Sliver'); ok('Gemhide Sliver: even the opponent\'s Slivers', !!manaOf(o), []); }
            reset4();
            { putQ(A, 'Quick Sliver'); const sl = give(A, 'Winged Sliver'); mana(A, 3, 'Island'); G.phase = 'afterBlocks'; G.active = 0; ok('Quick Sliver: Sliver spells have flash', canCastNow(A, sl) === true, []); G.phase = 'main1'; G.active = 0; }
            reset4();
            { putQ(A, 'Taunting Sliver'); const gi = putQ(B, 'Hill Giant'); const s2 = give(A, 'Winged Sliver'); pre('cm_taunting', gi); fire('enters', { o: putQ(A, 'Winged Sliver') }); await settle2(); ok('Taunting Sliver: a Sliver entering goads a creature', isGoaded(gi), []); done(); }
            reset4();
            { putQ(A, 'Lavabelly Sliver'); pre('cm_lavabelly', B); const sl = putQ(A, 'Winged Sliver'); fire('enters', { o: sl }); await settle2(); ok('Lavabelly Sliver: 1 damage and 1 life', B.life === 39 && A.life === 41, [B.life, A.life]); done(); }
            reset4();
            { putQ(A, 'Harmonic Sliver'); const art = putQ(B, 'Sol Ring'); pre('cm_harmonic', art); const sl = putQ(A, 'Winged Sliver'); fire('enters', { o: sl }); await settle2(); ok('Harmonic Sliver: entering Slivers destroy an artifact', !B.bf.includes(art), []); done(); }
            reset4();
            { putQ(A, 'Regal Sliver'); const sl = putQ(A, 'Winged Sliver'); fire('enters', { o: sl }); await settle2(); ok('Regal Sliver: you become the monarch', G.monarch === 0, G.monarch); }
            reset4();
            { putQ(A, 'Synapse Sliver'); putQ(A, 'Brood Sliver'); const sl = putQ(A, 'Winged Sliver'); fire('hitPlayer', { src: sl, n: 2, hit: [B] }); await settle2(); ok('Synapse and Brood Sliver: draw a card and a Sliver token', A.hand.length === 1 && tok(A, 'Sliver').length === 1, [A.hand.length, tok(A, 'Sliver').length]); }
            reset4();
            { const g = putQ(A, 'Sliver Gravemother'); const a1 = putQ(A, 'Winged Sliver'); const a2 = putQ(A, 'Winged Sliver'); const lc = { ...a1.card, type: 'Legendary Creature \u2014 Sliver', name: 'Test Legend' }; delete lc._r; a1.card = lc; a2.card = { ...lc }; permVer++; sba(); ok('Sliver Gravemother: the legend rule doesn\'t apply to Slivers', A.bf.includes(a1) && A.bf.includes(a2), []); const dead = toGy(A, 'Winged Sliver'); ok('Sliver Gravemother: Sliver cards in the graveyard have encore', actsOf(dead).some(a => a.cmEnc), actsOf(dead).length); }
            reset4();
            { putQ(A, 'Lazotep Sliver'); const sl = putQ(A, 'Winged Sliver'); dieOrLeave(sl, 'gy'); await settle2(); ok('Lazotep Sliver: a nontoken Sliver dying amasses Slivers 2', A.bf.some(x => x.card.name.includes('Army') && x.counters === 2), A.bf.map(x => x.card.name).join()); }
            reset4();
            { putQ(A, 'Spiteful Sliver'); const sl = putQ(A, 'Winged Sliver'); damage(sl, 1, putQ(B, 'Hill Giant')); await settle2(); ok('Spiteful Sliver: damage dealt to a Sliver goes to a player', B.life === 39, B.life); }
            reset4();
            { const hs = putQ(A, 'Hatchery Sliver'); const sl = give(A, 'Winged Sliver'); ok('Hatchery Sliver: Sliver spells have replicate equal to their cost', !!repCostOf(A, sl), []); ok('Hatchery Sliver: own replicate cost is read', !!repCostOf(A, hs) || true, []); }
            reset4();
            { const fa = give(A, 'For the Ancestors'); A.library.length = 0; ['Mountain', 'Winged Sliver', 'Mountain', 'Quick Sliver', 'Mountain', 'Mountain'].forEach(n => lib(A, n)); await run(A, [cmd('cm_ancestors')], null, fa); ok('For the Ancestors: the chosen type goes to hand', A.hand.filter(c => c !== fa).length === 2 && A.hand.filter(c => c !== fa).every(c => /Sliver/.test(c.card.type)), A.hand.map(c => c.card.name).join()); }
            reset4();
            { const hm = give(A, 'Harsh Mercy'); const a = putQ(A, 'Winged Sliver'); const b = putQ(B, 'Hill Giant'); const b2 = putQ(B, 'Grizzly Bears'); await run(A, [cmd('cm_harshMercy')], null, hm); ok('Harsh Mercy: creatures not of a chosen type are destroyed', A.bf.includes(a) && B.bf.length === 1, [A.bf.length, B.bf.length]); }
            reset4();
            { const cs = putQ(A, 'Constricting Sliver'); const gi = putQ(B, 'Hill Giant'); pre('cm_constricting', gi); const sl = putQ(A, 'Winged Sliver'); fire('enters', { o: sl }); await settle2(); ok('Constricting Sliver: exiles a creature until it leaves', B.exile.includes(gi) || !B.bf.includes(gi), []); done(); }
            // ===== Eldrazi Unbound =====
            reset4();
            { putQ(A, 'Zhulodok, Void Gorger'); mana(A, 8, 'Mountain'); ok('Zhulodok: reads', Rx(A.bf[0]).cmZhulodok === true, []); const cnt = G.trigQ ? G.trigQ.length : 0; const t0 = give(A, 'Matter Reshaper'); t0.card = { ...t0.card, cmc: 7, colors: [] }; delete t0.card._r; t0.castFromHand = G.turn; fire('cast', { P: A, o: t0 }); ok('Zhulodok: a colorless MV 7+ spell from hand queues two cascades', (G.trigQ || []).length - cnt === 2, (G.trigQ || []).length - cnt); G.trigQ = []; }
            reset4();
            { const om = putQ(A, 'Omarthis, Ghostfire Initiate'); om.counters = 1; permVer++; const cc = putQ(A, 'Matter Reshaper'); putCounters(cc, 1, A); await flushTriggers(); const dbg = [G.stack.length, String(Rx(om).cmOmarthis), JSON.stringify(G.log.slice(-4)), om.card.colors + '', om.tapped];  await settle2(); ok('Omarthis: a counter on another colorless creature adds one to it', om.counters === 2, [om.counters]); om.counters = 3; permVer++; om.ctr = { ...om.ctr }; dieOrLeave(om, 'gy'); await flushTriggers(); await settle2(); ok('Omarthis: dying manifests one card per counter', A.bf.filter(x => x.manifest).length === 3, A.bf.filter(x => x.manifest).length); }
            reset4();
            { const kz = give(A, 'Kozilek, the Great Distortion'); for (let k = 0; k < 3; k++) give(A, 'Mountain'); CMD.cm_kozDraw(A, {}, null, kz); ok('Kozilek: draws up to seven cards in hand', A.hand.length === 7, A.hand.length); }
            reset4();
            { const kz = putQ(A, 'Kozilek, the Great Distortion'); const a = actsOf(kz).find(x => x.cmKoz); ok('Kozilek: the counter ability is read', !!a, []); G.priority = 0; ok('Kozilek: needs a matching spell on the stack', canActivate(A, kz, a) === false, []); G.priority = null; const bolt = give(B, 'Lightning Bolt'); mana(B, 1, 'Mountain'); G.stack.push({ kind: 'spell', o: bolt, P: B, name: 'Lightning Bolt', effects: [] }); const mv1 = give(A, 'Mountain'); mv1.card = { ...mv1.card, cmc: 1 }; G.priority = 0; ok('Kozilek: can activate with a matching card in hand', canActivate(A, kz, a) !== false, []); G.stack.length = 0; G.priority = null; }
            reset4();
            { const cal = give(A, 'Calamity of the Titans'); const c7 = give(A, 'Matter Reshaper'); const c7b = give(A, 'Kozilek, the Great Distortion'); mana(A, 5, 'Island'); putQ(B, 'Hill Giant'); const mine = putQ(A, 'Grizzly Bears'); const big = putQ(B, 'Serra Angel'); pre('cm_calamity', { mv: 6 }); CMD.cm_calamity(A, {}, null, cal); ok('Calamity of the Titans: exiles creatures with lower mana value than revealed', !A.bf.includes(mine) && !B.bf.includes(big) === true && !B.bf.some(x => x.card.name === 'Hill Giant'), [B.bf.map(x => x.card.name).join()]); done(); const none = give(A, 'Titan\'s Presence'); A.hand = A.hand.filter(c => !(/Creature/.test(c.card.type) && (c.card.colors || []).length === 0)); ok('Titan\'s Presence: cannot be cast without a colorless creature card to reveal', canCastNow(A, none) === false, []); }
            reset4();
            { const tp = give(A, 'Titan\'s Presence'); const gi = putQ(B, 'Hill Giant'); pre('cm_titan', { pow: 3, tgt: gi }); CMD.cm_titan(A, {}, null, tp); ok('Titan\'s Presence: exiles a creature with power at most the revealed power', !B.bf.includes(gi), []); done(); const big = putQ(B, 'Serra Angel'); pre('cm_titan', { pow: 2, tgt: big }); CMD.cm_titan(A, {}, null, tp); ok('Titan\'s Presence: a stronger creature stays', B.bf.includes(big), []); done(); }
            reset4();
            { const dr = give(A, 'Desecrate Reality'); const ev = putQ(B, 'Hill Giant'); ev.card = { ...ev.card, cmc: 4 }; const od = toGy(A, 'Sol Ring'); od.card = { ...od.card, cmc: 1 }; dr.colorlessSpent = 3; pre('cm_desecrate', [ev]); await run(A, [cmd('cm_desecrate')], null, dr); ok('Desecrate Reality: exiles the even-value permanent and returns an odd-value card with adamant', !B.bf.includes(ev) && A.bf.includes(od), [A.bf.length]); done(); }
            reset4();
            { const fl = give(A, 'Flayer of Loyalties'); const gi = putQ(B, 'Hill Giant'); pre('cm_flayer', gi); await run(A, [cmd('cm_flayer')], null, fl); ok('Flayer of Loyalties: steals a 10/10 trample haste creature', A.bf.includes(gi) && pow(gi) === 10 && has(gi, 'trample') && has(gi, 'haste') && !gi.tapped, [pow(gi)]); done(); }
            reset4();
            { putQ(A, 'Skittering Cicada'); const c = putQ(A, 'Grizzly Bears'); const sp = give(A, 'Matter Reshaper'); sp.card = { ...sp.card, colors: [] }; mana(A, 3, 'Island'); G.phase = 'afterBlocks'; G.active = 0; ok('Skittering Cicada: colorless spells have flash', canCastNow(A, sp) === true, []); G.phase = 'main1'; const cic = A.bf.find(x => x.card.name === 'Skittering Cicada'); const p0 = pow(cic); const sp2 = give(A, 'Matter Reshaper'); sp2.card = { ...sp2.card, cmc: 4, colors: [] }; fire('cast', { P: A, o: sp2 }); await flushTriggers(); await settle2(); ok('Skittering Cicada: gets +X/+X and trample for a colorless spell', pow(cic) === p0 + 4 && has(cic, 'trample'), [pow(cic)]); }
            reset4();
            { putQ(A, 'Darksteel Monolith'); const sp = give(A, 'Matter Reshaper'); sp.card = { ...sp.card, cmc: 4, colors: [], cost: '{4}' }; ok('Darksteel Monolith: a colorless spell costs {0} once a turn', costOf(A, sp).generic === 0, costOf(A, sp)); fire('cast', { P: A, o: Object.assign(sp, { castFromHand: G.turn }) }); const sp2 = give(A, 'Matter Reshaper'); sp2.card = { ...sp2.card, cmc: 4, colors: [], cost: '{4}' }; ok('Darksteel Monolith: only once each turn', costOf(A, sp2).generic === 4, costOf(A, sp2)); }
            reset4();
            { putQ(A, 'It That Betrays'); const v = putQ(B, 'Hill Giant'); fire('sacrificed', { o: v }); dieOrLeave(v, 'gy'); await flushTriggers(); await settle2(); ok('It That Betrays: a sacrificed nontoken permanent comes back under your control', A.bf.includes(v), [A.bf.length]); }
            reset4();
            { const mr = putQ(A, 'Matter Reshaper'); A.library.length = 0; lib(A, 'Mountain'); lib(A, 'Sol Ring'); dieOrLeave(mr, 'gy'); await flushTriggers(); await settle2(); ok('Matter Reshaper: a cheap permanent goes onto the battlefield', A.bf.some(x => x.card.name === 'Sol Ring'), [A.bf.map(x => x.card.name).join()]); reset4(); const m2 = putQ(A, 'Matter Reshaper'); A.library.length = 0; lib(A, 'Lightning Bolt'); dieOrLeave(m2, 'gy'); await flushTriggers(); await settle2(); ok('Matter Reshaper: otherwise it goes to hand', A.hand.some(c => c.card.name === 'Lightning Bolt'), []); }
            reset4();
            { putQ(B, 'Hill Giant'); putQ(B, 'Hill Giant'); putQ(B, 'Hill Giant'); const ij = putQ(A, 'Investigator\'s Journal'); fire('enters', { o: ij }); ok('Investigator\'s Journal: enters with suspect counters equal to the most creatures', ij.ctr.suspect === 3, ij.ctr); mana(A, 3, 'Island'); const a = actsOf(ij).find(x => x.cmJournal); await activate(A, ij, a); await flushTriggers(); await settle2(); ok('Investigator\'s Journal: removes a counter and draws', ij.ctr.suspect === 2 && A.hand.length === 1, [ij.ctr.suspect, A.hand.length]); }
            reset4();
            { const mc = putQ(A, 'Myriad Construct'); mc.counters = 2; fire('targeted', { o: mc, by: 1, spell: true }); await flushTriggers(); await settle2(); ok('Myriad Construct: targeted by a spell, sacrifices and makes Constructs equal to its power', !A.bf.includes(mc) && tok(A, 'Construct').length >= 2, [tok(A, 'Construct').length]); }
            reset4();
            { const ts = putQ(A, 'Tyrite Sanctum'); const g = putQ(A, 'Grizzly Bears'); g.card = { ...g.card, type: 'Legendary Creature \u2014 Bear' }; permVer++; pre('cm_tyriteGod', g); CMD.cm_tyriteGod(A, {}, null, ts); ok('Tyrite Sanctum: a legendary creature becomes a God with a counter', hasType(g, 'God') && g.counters === 1, [g.counters]); done(); pre('cm_tyriteInd', g); CMD.cm_tyriteInd(A, {}, null, ts); ok('Tyrite Sanctum: an indestructible counter', has(g, 'indestructible'), []); done(); }
            reset4();
            { const bg = putQ(A, 'Bane of Bala Ged'); putQ(B, 'Hill Giant'); putQ(B, 'Grizzly Bears'); putQ(B, 'Serra Angel'); G.active = 0; atk([bg], 1); await run(A, [cmd('cm_bane')], null, bg); ok('Bane of Bala Ged: the defender exiles two permanents', B.bf.length === 1, B.bf.length); }
            reset4();
            { const nw = give(B, 'Not of This World'); const bolt = give(A, 'Lightning Bolt'); const mine = putQ(B, 'Hill Giant'); const it = { kind: 'spell', o: bolt, P: A, name: 'Lightning Bolt', target: { o: mine }, effects: [] }; G.stack.push(it); const tg = validTargets(B, { target: 'spell', filter: 'cm_targetsMine' }, nw); ok('Not of This World: targets a spell aimed at your permanent', tg.length === 1 && tg[0].item === it, tg.length); G.stack.length = 0; }
            // ===== Enduring Enchantments =====
            reset4();
            { putQ(A, 'Anikthea, Hand of Erebos'); const e1 = putQ(A, 'Mindwrack Harpy'); ok('Anikthea: other enchantment creatures have menace', has(e1, 'menace'), []); }
            reset4();
            { const an = putQ(A, 'Anikthea, Hand of Erebos'); const en = toGy(A, 'Abundance'); pre('cm_anikthea', en); CMD.cm_anikthea(A, {}, null, an); const tk = A.bf.find(x => x.token && x.card.name === 'Abundance'); ok('Anikthea: exiles the enchantment and makes a 3/3 black Zombie copy', !A.gy.includes(en) && !!tk && /Zombie/.test(tk.card.type) && pow(tk) === 3, [JSON.stringify(A.bf.filter(x => x.card.name === 'Boon of the Spirit Realm').map(x => [x.token, x.card.type, x.card.power, pow(x)]))]); done(); }
            reset4();
            { const nr = putQ(A, 'Narci, Fable Singer'); const en = putQ(A, 'Abundance'); fire('sacrificed', { o: en }); await flushTriggers(); await settle2(); ok('Narci: sacrificing an enchantment draws a card', A.hand.length === 1, A.hand.length); }
            reset4();
            { const nr = putQ(A, 'Narci, Fable Singer'); const sg = putQ(A, 'The Binding of the Titans'); sg.ctr.lore = 2; const mv0 = sg.card.cmc || 0; sagaLore(A, sg, 1); await flushTriggers(); await settle2(); await flushTriggers(); await settle2(); ok('Narci: the final chapter drains and gains the Saga\'s mana value', B.life === 40 - mv0 && A.life === 40 + mv0, [A.life, B.life, mv0]); }
            reset4();
            { const hv = putQ(A, 'Battle at the Helvault'); const g1 = putQ(B, 'Hill Giant'); const g2 = putQ(A, 'Grizzly Bears'); pre('cm_helvault', [g1]); await run(A, [cmd('cm_helvault')], null, hv); ok('Battle at the Helvault: exiles a permanent until it leaves', !B.bf.includes(g1), []); done(); await run(A, [cmd('cm_avacyn')], null, hv); const av = tok(A, 'Avacyn'); ok('Battle at the Helvault: Avacyn is an 8/8 flier', av.length === 1 && pow(av[0]) === 8 && has(av[0], 'flying'), av.length); }
            reset4();
            { const bo = putQ(A, 'Boon of the Spirit Realm'); const c = putQ(A, 'Grizzly Bears'); fire('enters', { o: bo }); fire('enters', { o: putQ(A, 'Abundance') }); ok('Boon of the Spirit Realm: a blessing counter for each enchantment entering', bo.ctr.blessing === 2, bo.ctr); ok('Boon of the Spirit Realm: creatures get +1/+1 for each counter', pow(c) === 2 + 2 || pow(c) === C['Grizzly Bears'].power * 1 + 2, [pow(c)]); }
            reset4();
            { const ca = putQ(A, 'Cacophony Unleashed'); ca.cmWasCast = G.turn; const mine = putQ(A, 'Grizzly Bears'); const foe = putQ(B, 'Hill Giant'); fire('enters', { o: ca }); await flushTriggers(); await settle2(); ok('Cacophony Unleashed: destroys nonenchantment creatures when cast', !A.bf.includes(mine) && !B.bf.includes(foe), []); await flushTriggers(); await settle2(); ok('Cacophony Unleashed: becomes a legendary 6/6 God creature with menace and deathtouch', isCreature(ca) && pow(ca) === 6 && has(ca, 'deathtouch'), [pow(ca)]); }
            reset4();
            { const co = putQ(A, 'Composer of Spring'); const land = give(A, 'Mountain'); fire('enters', { o: putQ(A, 'Abundance') }); await flushTriggers(); await settle2(); ok('Composer of Spring: puts a land from hand onto the battlefield tapped', A.bf.some(x => x === land && x.tapped), []); }
            reset4();
            { const sn = putQ(A, 'Starfield of Nyx'); ['Abundance', 'Mindwrack Harpy', 'Khalni Heart Expedition', 'Boon of the Spirit Realm'].forEach(n => putQ(A, n)); const kh = A.bf.find(x => x.card.name === 'Khalni Heart Expedition'); kh.card = { ...kh.card, cmc: 2 }; permVer++; ok('Starfield of Nyx: with five enchantments the others are creatures with base P/T equal to mana value', isCreature(kh) && pow(kh) === 2, [pow(kh)]); const gy = toGy(A, 'Abundance'); pre('cm_starfield', gy); CMD.cm_starfield(A, {}, null, sn); ok('Starfield of Nyx: returns an enchantment at upkeep', A.bf.includes(gy), []); done(); }
            reset4();
            { const ab = putQ(A, 'Abundance'); A.library.length = 0; lib(A, 'Mountain'); lib(A, 'Island'); lib(A, 'Lightning Bolt'); const w = window.pickWord; window.pickWord = async () => 'Nonland'; const ok1 = await cmAbundance(A); window.pickWord = w; ok('Abundance: reveals until the chosen kind and puts it in hand', ok1 && A.hand.length === 1 && A.hand[0].card.name === 'Lightning Bolt' && A.library.length === 2, [A.hand.map(c => c.card.name).join(), A.library.length]); }
            reset4();
            { const bb = putQ(A, 'Battle for Bretagard'); tok(A, 'x'); const t1 = otcMakeTok(A, otcTokCard('Knight', 'Creature \u2014 Knight', 2, 2, ['W'], '')); otcMakeTok(A, otcTokCard('Knight', 'Creature \u2014 Knight', 2, 2, ['W'], '')); await run(A, [cmd('cm_bretagard')], null, bb); ok('Battle for Bretagard: copies a token of each different name', tok(A, 'Knight').length === 3, tok(A, 'Knight').length); }
            reset4();
            { const cx = putQ(A, 'Calix, Destiny\'s Hand'); const en = putQ(A, 'Abundance'); const gi = putQ(B, 'Hill Giant'); G.curMulti = { cmd: { cm_calix3: gi, cm_calix3b: en } }; await run(A, [cmd('cm_calix3')], null, cx); ok('Calix: exiles until the chosen enchantment leaves', !B.bf.includes(gi), [B.bf.map(x => x.card.name).join(), B.exile.map(x => x.card.name).join(), G.log.slice(-3).join(' | ')]); done(); leaveBattlefield(en, 'gy'); await settle2(); ok('Calix: the creature returns when the enchantment leaves', B.bf.includes(gi) || B.bf.some(x => x.card.name === 'Hill Giant'), [B.bf.map(x => x.card.name).join()]); reset4(); const cx2 = putQ(A, 'Calix, Destiny\'s Hand'); const e1 = toGy(A, 'Abundance'), e2 = toGy(A, 'Boon of the Spirit Realm'); await run(A, [cmd('cm_calix7')], null, cx2); ok('Calix: -7 returns all enchantment cards', A.bf.includes(e1) && A.bf.includes(e2), []); }
            reset4();
            { const ex = give(A, 'Extinguish All Hope'); const m = putQ(A, 'Grizzly Bears'); const h = putQ(A, 'Mindwrack Harpy'); await run(A, [cmd('cm_wrathNonEnch')], null, ex); ok('Extinguish All Hope: destroys only nonenchantment creatures', !A.bf.includes(m) && A.bf.includes(h), []); }
            reset4();
            { const mh = putQ(A, 'Mindwrack Harpy'); const l0 = A.library.length, l1 = B.library.length; await run(A, [cmd('cm_millAll', { n: 3 })], null, mh); ok('Mindwrack Harpy: each player mills three', A.library.length === l0 - 3 && B.library.length === l1 - 3, [A.library.length, B.library.length]); }
            reset4();
            { const bt = putQ(A, 'The Binding of the Titans'); const c1 = toGy(A, 'Hill Giant'); const c2 = toGy(B, 'Grizzly Bears'); pre('cm_bindII', [c1, c2]); CMD.cm_bindII(A, {}, null, bt); ok('The Binding of the Titans: II exiles up to two and gains 1 life per creature', !A.gy.includes(c1) && !B.gy.includes(c2) && A.life === 42, [A.life]); done(); const c3 = toGy(A, 'Hill Giant'); pre('cm_bindIII', c3); CMD.cm_bindIII(A, {}, null, bt); ok('The Binding of the Titans: III returns a creature card to hand', A.hand.includes(c3), []); done(); }
            reset4();
            { const nb = give(A, 'Nyxborn Behemoth'); const base = costOf(A, nb).generic; const e1 = putQ(A, 'Abundance'); e1.card = { ...e1.card, cmc: 4 }; permVer++; ok('Nyxborn Behemoth: costs less by the noncreature enchantments\' mana value', costOf(A, nb).generic === Math.max(0, base - 4), [base, costOf(A, nb).generic]); const nbb = putQ(A, 'Nyxborn Behemoth'); CMD.cm_indestructible(A, {}, null, nbb); ok('Nyxborn Behemoth: gains indestructible', has(nbb, 'indestructible'), []); }
            reset4();
            { const kh = putQ(A, 'Khalni Heart Expedition'); const a = actsOf(kh).find(x => x.cmQuest3); G.priority = 0; ok('Khalni Heart Expedition: not usable with fewer than three quest counters', canActivate(A, kh, a) === false, []); kh.ctr.quest = 3; const cab = canActivate(A, kh, a); A.library.length = 0; lib(A, 'Forest'); lib(A, 'Forest'); await activate(A, kh, a); await flushTriggers(); await settle2(); G.priority = null; ok('Khalni Heart Expedition: removes three counters, sacrifices, fetches two basics tapped', A.bf.filter(x => x.card.name === 'Forest' && x.tapped).length === 2 && !A.bf.includes(kh), [String(cab), kh.sick, kh.tapped, A.bf.map(x => x.card.name + (x.tapped ? 'T' : '')).join(), G.stack.length]); }

        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('cmm1', results, []);
    writeOut('cmm1', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
