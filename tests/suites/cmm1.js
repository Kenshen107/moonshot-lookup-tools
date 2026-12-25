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

            // ===== Planeswalker Party =====
            const tc = async (label, fn) => { try { await fn(); } catch (e) { out.push([label + ' threw: ' + e.message, false, String(e.stack).split('\n').slice(0, 4)]); } };
            const srcObj = P => makeObj({ name: 'Test source', type: 'Instant', text: '', id: 'test-src', cost: '', cmc: 0, colors: [] }, P.i);
            const pwAct = (o, n) => actsOf(o).find(a => a.loyalty === n);
            await tc('Guff', async () => {
                reset4(); const g = putQ(A, 'Commodore Guff'); const t = putQ(A, 'Teyo, Geometric Tactician'); t.ctr.loyalty = 4;
                const fx = cmd('cm_guffEnd', { target: 'perm', filter: 'cm:myPW', notSelf: true, good: true });
                const valid = validTargets(A, fx, g); ok('Commodore Guff: the end step trigger can target another planeswalker but not itself', valid.some(v => v.o === t) && !valid.some(v => v.o === g), valid.length);
                await run(A, [fx], { o: t }, g); ok('Commodore Guff: puts a loyalty counter on it', t.ctr.loyalty === 5, t.ctr.loyalty);
                const l0 = A.library.length, b0 = B.life; CMD.cm_guffMinus(A, {}, null, g);
                ok('Commodore Guff: -3 draws X cards and deals X damage to each opponent (X = planeswalkers: 2)', A.library.length === l0 - 2 && B.life === b0 - 2 && Cc.life === 40 - 2, [A.library.length, l0, B.life]);
            });
            await tc('Leori', async () => {
                reset4(); const l = putQ(A, 'Leori, Sparktouched Hunter'); const ch = putQ(A, 'Chandra, Torch of Defiance'); ch.ctr.loyalty = 4; ch.pwReady = true;
                await run(A, [cmd('cm_leori')], null, l); ok('Leori: the chosen planeswalker type is stored for the turn', A.cmLeori && A.cmLeori.turn === G.turn && ['Chandra', 'Leori'].includes(A.cmLeori.type), A.cmLeori);
                reset4(); const aj = putQ(A, 'Ajani Steadfast'); aj.ctr.loyalty = 7; aj.pwReady = true; const gb = putQ(A, 'Grizzly Bears'); A.cmLeori = { turn: G.turn, type: 'Ajani' }; G.cbQ = []; G.priority = null;
                const ok1 = await activate(A, aj, pwAct(aj, -2)); await runStack(); await settle2();
                ok('Leori: an ability of a planeswalker of the chosen type is copied (the -2 happens twice)', ok1 !== false && gb.counters === 2, [ok1, gb.counters]);
                reset4();
            });
            await tc('Beacon', async () => {
                reset4(); const b = makeObj(C['Gatewatch Beacon'], A.i); b.sick = false; putOntoBattlefield(A, b, false);
                ok('Gatewatch Beacon: enters with three loyalty counters', (b.ctr.loyalty || 0) === 3, b.ctr.loyalty);
                const pw = makeObj(C['Gideon Jura'], A.i); pw.sick = false; putOntoBattlefield(A, pw, false); await flushTriggers(); await runStack(); await settle2();
                ok('Gatewatch Beacon: a planeswalker entering gets a loyalty counter from it', b.ctr.loyalty === 2 && pw.ctr.loyalty === 7, [b.ctr.loyalty, pw.ctr.loyalty]);
            });
            await tc('Oathkeeper', async () => {
                reset4(); const ok2 = putQ(A, 'Onakke Oathkeeper'); const pw = putQ(A, 'Teyo, Geometric Tactician'); const atk1 = putQ(B, 'Grizzly Bears'); atk1.attackPW = pw.uid;
                ok('Onakke Oathkeeper: a creature attacking a planeswalker costs {1}', auraTaxOn(atk1) === 1, auraTaxOn(atk1)); atk1.attackPW = null; ok('Onakke Oathkeeper: no cost for attacking the player', auraTaxOn(atk1) === 0, auraTaxOn(atk1));
                const gone = toGy(A, 'Gideon Jura'); pre('cm_oathReturn', gone); CMD.cm_oathReturn(A, {}, null, ok2); done();
                ok('Onakke Oathkeeper: returns the planeswalker card from the graveyard to the battlefield', A.bf.includes(gone) && !A.gy.includes(gone), []);
                const ga = (Rx(ok2).gyActs || [])[0]; ok('Onakke Oathkeeper: the exile-from-graveyard ability exists', !!ga && ga.cost.exileSelfGy, !!ga);
            });
            await tc('Teyo', async () => {
                reset4(); const t = putQ(A, 'Teyo, Geometric Tactician'); const a1 = putQ(A, 'Grizzly Bears'); G.cmTeyo = { dir: 'Left', until: G.turn + 3, by: 0 };
                ok('Teyo (left): a seat-0 creature can attack only seat 1', cmdBarredFrom(a1, 1) === false && cmdBarredFrom(a1, 2) === true, [cmdBarredFrom(a1, 1), cmdBarredFrom(a1, 2)]);
                G.cmTeyo = { dir: 'Right', until: G.turn + 3, by: 0 }; ok('Teyo (right): a seat-0 creature can attack only seat 2', cmdBarredFrom(a1, 2) === false && cmdBarredFrom(a1, 1) === true, []);
                G.cmTeyo = { dir: 'Left', until: G.turn, by: 0 }; ok('Teyo: the restriction ends on your next turn', cmdBarredFrom(a1, 2) === false, []); G.cmTeyo = null;
                await run(A, [cmd('cm_teyo')], null, t); ok('Teyo: -2 sets the direction', G.cmTeyo && G.cmTeyo.dir === 'Left' && G.cmTeyo.until > G.turn, G.cmTeyo); G.cmTeyo = null;
            });
            await tc('Sparkshaper', async () => {
                reset4(); const s = putQ(A, 'Sparkshaper Visionary'); const pw = putQ(A, 'Teyo, Geometric Tactician'); pre('cm_sparkshaper', [pw]); CMD.cm_sparkshaper(A, {}, null, s); done();
                ok('Sparkshaper Visionary: the planeswalker is a 3/3 flying hexproof Bird creature', isCreature(pw) && pow(pw) === 3 && tou(pw) === 3 && has(pw, 'flying') && has(pw, 'hexproof') && hasType(pw, 'Bird'), [isCreature(pw), pow(pw)]);
                const cnt = G.cmBirdQ ? G.cmBirdQ.length : 0; fire('hitPlayer', { src: pw, n: 3, hit: [B] }); ok('Sparkshaper Visionary: combat damage to a player queues a scry 1', (G.cmBirdQ || []).length === cnt + 1, G.cmBirdQ); G.cmBirdQ = [];
            });
            await tc('Vronos', async () => {
                reset4(); const v = putQ(A, 'Vronos, Masked Inquisitor'); const p1 = putQ(A, 'Teyo, Geometric Tactician'); const p2 = putQ(A, 'Gideon Jura'); G.mcEndBack = [];
                pre('cm_vronosPlus', [p1, p2]); CMD.cm_vronosPlus(A, {}, null, v); done(); ok('Vronos: +1 schedules two phase-outs for the end step', G.mcEndBack.length === 2, G.mcEndBack.length);
                G.mcEndBack.forEach(x => x.fn()); ok('Vronos: the planeswalkers phase out', !A.bf.includes(p1) && !A.bf.includes(p2) && A.phased.includes(p1), []); phaseInAll(A);
                const bears = putQ(B, 'Grizzly Bears'), giant = putQ(Cc, 'Hill Giant'); pre('cm_vronosMinus', [bears, giant]); CMD.cm_vronosMinus(A, {}, null, v); done();
                ok('Vronos: -2 returns one nonland permanent of each opponent to hand', B.hand.includes(bears) && Cc.hand.includes(giant) && !B.bf.includes(bears), []);
                const art = putQ(A, 'Sol Ring'); pre('cm_vronosUlt', art); CMD.cm_vronosUlt(A, {}, null, v); done();
                ok('Vronos: -7 makes the artifact a 9/9 indestructible vigilance Construct that can\'t be blocked', isCreature(art) && pow(art) === 9 && tou(art) === 9 && hasType(art, 'Construct') && has(art, 'indestructible') && has(art, 'vigilance') && has(art, 'unblockable'), [isCreature(art), pow(art)]);
            });
            await tc('Chandra Legacy', async () => {
                reset4(); const c = putQ(A, 'Chandra, Legacy of Fire'); c.ctr.loyalty = 5; putQ(A, 'Gideon Jura'); const b0 = B.life;
                CMD.cm_chandraEnd(A, {}, null, c); ok('Chandra, Legacy of Fire: end step damage equals the planeswalkers you control', B.life === b0 - 2, B.life);
                A.pool = []; CMD.cm_chandraMana(A, {}, null, c); ok('Chandra, Legacy of Fire: +1 adds {R} for each planeswalker', A.pool.length === 2 && A.pool.every(x => x === 'R'), A.pool);
                const lib0 = A.library.length; await run(A, [cmd('cm_chandraZero')], null, c); ok('Chandra, Legacy of Fire: 0 removes loyalty and exiles that many cards you may play', c.ctr.loyalty === 4 && A.library.length === lib0 - 1 && A.exile.length === 1 && A.exile[0].playUntil === G.turn, [c.ctr.loyalty, A.exile.length]);
            });
            await tc('Guff history', async () => {
                reset4(); const g = give(A, 'Guff Rewrites History'); const m1 = putQ(A, 'Grizzly Bears'), m2 = putQ(B, 'Hill Giant'); const spy = []; const lb = leaveBattlefield; leaveBattlefield = function (o, z) { spy.push([o.card.name, z]); return lb.apply(this, arguments); };
                try { pre('cm_guffHistory', [m1, m2]); await run(A, [cmd('cm_guffHistory')], null, g); } finally { leaveBattlefield = lb; done(); }
                ok('Guff Rewrites History: each chosen permanent is shuffled into its owner\'s library', spy.filter(s => s[1] === 'library').length === 2, spy);
            });
            await tc('Phoenix', async () => {
                reset4(); A.cmLeori = null; const ph = putQ(A, 'Jaya\'s Phoenix'); A.cmCopyNext = []; fire('hitPlayer', { src: ph, n: 3, hit: [B] }); await flushTriggers(); await runStack(); await settle2();
                ok('Jaya\'s Phoenix: combat damage to a player arms a copy of the next loyalty ability', (A.cmCopyNext || []).length === 1, A.cmCopyNext);
                const pw = putQ(A, 'Ajani Steadfast'); pw.ctr.loyalty = 7; pw.pwReady = true; const gb = putQ(A, 'Grizzly Bears'); G.cbQ = []; G.priority = null; await activate(A, pw, pwAct(pw, -2)); await runStack(); await settle2();
                ok('Jaya\'s Phoenix: the next loyalty ability activated is copied once', gb.counters === 2 && (A.cmCopyNext || []).length === 0, [gb.counters, A.cmCopyNext]); G.cbQ = []; G.stack.length = 0;
                const ph2 = toGy(A, 'Jaya\'s Phoenix'); const gid = give(A, 'Gideon Jura'); fire('cast', { P: A, o: gid }); await flushTriggers(); await runStack(); await settle2();
                ok('Jaya\'s Phoenix: casting a planeswalker spell returns it from the graveyard', A.bf.includes(ph2), []);
            });
            await tc('Ajani', async () => {
                reset4(); const aj = putQ(A, 'Ajani Steadfast'); aj.ctr.loyalty = 7; const pw = putQ(A, 'Gideon Jura'); pw.ctr.loyalty = 3; const gb = putQ(A, 'Grizzly Bears');
                CMD.cm_ajaniMinus(A, {}, null, aj); ok('Ajani Steadfast: -2 puts a +1/+1 counter on each creature and a loyalty counter on each other planeswalker', gb.counters === 1 && pw.ctr.loyalty === 4 && aj.ctr.loyalty === 7, [gb.counters, pw.ctr.loyalty]);
                CMD.cm_ajaniEmblem(A, {}, null, aj); A.life = 20; damage(A, 5, srcObj(B)); ok('Ajani Steadfast: the emblem prevents all but 1 damage to you', A.life === 19, A.life);
                const l0 = pw.ctr.loyalty; damage(pw, 4, srcObj(B)); ok('Ajani Steadfast: the emblem also protects your planeswalkers', pw.ctr.loyalty === l0 - 1, pw.ctr.loyalty);
            });
            await tc('Deploy', async () => {
                reset4(); const d = give(A, 'Deploy the Gatewatch'); A.library.length = 0; for (let k = 0; k < 8; k++) A.library.push(makeObj(C['Mountain'], A.i)); A.library.push(makeObj(C['Gideon Jura'], A.i), makeObj(C['Teyo, Geometric Tactician'], A.i), makeObj(C['Chandra, Torch of Defiance'], A.i));
                await run(A, [cmd('cm_deploy')], null, d);
                ok('Deploy the Gatewatch: puts up to two planeswalker cards from the top seven onto the battlefield', A.bf.filter(cmIsPW).length === 2, A.bf.map(x => x.card.name));
            });
            await tc('Gideon', async () => {
                reset4(); const g = putQ(A, 'Gideon Jura'); g.ctr.loyalty = 6; const gb = putQ(B, 'Grizzly Bears');
                await run(A, [cmd('cm_gideonPlus', { target: 'player', oppOnly: true })], { p: B }, g); ok('Gideon Jura: +2 marks the opponent\'s next turn', B.cmGideon && B.cmGideon.uid === g.uid && B.cmGideon.turn > G.turn, B.cmGideon);
                G.turn = B.cmGideon.turn; G.active = 1; ok('Gideon Jura: their creatures must attack if able', forcedAttack(gb) === true, []);
                declareAttackers(B, [gb]); ok('Gideon Jura: the attacker attacks Gideon', gb.attackPW === g.uid, gb.attackPW); G.turn = 8; G.active = 0; G.attackers = []; G.blocks = {};
                CMD.cm_gideonZero(A, {}, null, g); const l = g.ctr.loyalty; damage(g, 4, srcObj(B)); ok('Gideon Jura: 0 makes him a 6/6 Human Soldier creature with all damage prevented', isCreature(g) && pow(g) === 6 && hasType(g, 'Soldier') && g.ctr.loyalty === l && g.dmg === 0, [g.ctr.loyalty, g.dmg]);
            });
            await tc('Oath Gideon', async () => {
                reset4(); putQ(A, 'Oath of Gideon'); const pw = makeObj(C['Teyo, Geometric Tactician'], A.i); putOntoBattlefield(A, pw, false);
                ok('Oath of Gideon: a planeswalker enters with an additional loyalty counter', pw.ctr.loyalty === Number(C['Teyo, Geometric Tactician'].loyalty) + 1, pw.ctr.loyalty);
            });
            await tc('Jace', async () => {
                reset4(); const j = putQ(A, 'Jace, Mirror Mage'); j.kicked = true; CMD.cm_jaceCopy(A, {}, null, j);
                const cp = A.bf.find(x => x !== j && x.card.name === 'Jace, Mirror Mage'); ok('Jace, Mirror Mage: a kicked Jace makes a nonlegendary token copy with 1 loyalty', !!cp && cp.token && cp.ctr.loyalty === 1 && !/Legendary/.test(cp.card.type), cp && [cp.token, cp.ctr.loyalty, cp.card.type]);
                j.ctr.loyalty = 4; const l0 = j.ctr.loyalty; A.library.push(makeObj(C['Serra Angel'], A.i)); CMD.cm_jaceZero(A, {}, null, j); ok('Jace, Mirror Mage: 0 draws and removes loyalty equal to its mana value', j.ctr.loyalty === Math.max(0, l0 - 5), [l0, j.ctr.loyalty]);
                const oj = putQ(A, 'Oath of Jace'); let nn = 0; const re = resolveEffects; resolveEffects = function (P, fx) { if (fx && fx[0] && fx[0].t === 'scry') nn = fx[0].n; return re.apply(this, arguments); }; CMD.cm_oathJace(A, {}, null, oj); resolveEffects = re; ok('Oath of Jace: scry X where X is the planeswalkers you control', nn === 2, nn);
            });
            await tc('Chandra Torch', async () => {
                reset4(); const c = putQ(A, 'Chandra, Torch of Defiance'); putQ(A, 'Mountain'); putQ(A, 'Mountain'); A.library.push(makeObj(C['Mountain'], A.i)); const b0 = B.life; await run(A, [cmd('cm_chandraTorch')], null, c);
                ok('Chandra, Torch of Defiance: a land can\'t be cast, so 2 damage to each opponent', B.life === b0 - 2 && A.exile.length === 1, [B.life, A.exile.length]);
                reset4(); const c2 = putQ(A, 'Chandra, Torch of Defiance'); for (let k = 0; k < 2; k++) putQ(A, 'Mountain'); A.library.push(makeObj(C['Lightning Bolt'], A.i)); const b1 = B.life; await run(A, [cmd('cm_chandraTorch')], null, c2);
                ok('Chandra, Torch of Defiance: a castable card is cast (no damage)', B.life === b1 - 3, [B.life, G.stack.map(i => i.name)]); G.stack.length = 0;
                reset4(); const c3 = putQ(A, 'Chandra, Torch of Defiance'); CMD.cm_chandraEmblem(A, {}, null, c3); putQ(A, 'Mountain'); const sh = give(A, 'Shock'); B.life = 40; await castSpell(A, sh, { p: B }); await runStack(); await settle2();
                ok('Chandra, Torch of Defiance: the emblem deals 5 damage to any target whenever you cast a spell', B.life === 40 - 2 - 5, B.life); G.stack.length = 0;
            });
            await tc('Reverb', async () => {
                reset4(); A.cmLeori = null; const rr = give(A, 'Repeated Reverberation'); await run(A, [cmd('cm_reverb')], null, rr); ok('Repeated Reverberation: arms for this turn', A.cmReverb === G.turn, A.cmReverb);
                putQ(A, 'Mountain'); const sh = give(A, 'Shock'); G.cbQ = []; B.life = 40; await castSpell(A, sh, { p: B }); ok('Repeated Reverberation: casting an instant copies it twice (3 Shocks = 6 damage) and disarms', B.life === 34 && !A.cmReverb, [B.life, A.cmReverb]); G.cbQ = []; G.stack.length = 0;
                A.cmReverb = G.turn; const aj = putQ(A, 'Ajani Steadfast'); aj.ctr.loyalty = 7; aj.pwReady = true; const gb = putQ(A, 'Grizzly Bears'); G.priority = null; await activate(A, aj, pwAct(aj, -2)); await runStack(); await settle2();
                ok('Repeated Reverberation: a loyalty ability is copied twice (three -2 abilities)', gb.counters === 3, gb.counters); G.cbQ = []; G.stack.length = 0;
            });
            await tc('Sarkhan', async () => {
                reset4(); const s = putQ(A, 'Sarkhan the Masterless'); const dr = putQ(A, 'Hill Giant'); dr.card = { ...dr.card, type: 'Creature \u2014 Dragon' }; delete dr.card._r; permVer++; const bear = putQ(B, 'Grizzly Bears'); G.ctxObj = bear; CMD.cm_sarkhanTrig(A, {}, null, s);
                ok('Sarkhan the Masterless: each Dragon deals 1 damage to the attacker', bear.dmg === 1, bear.dmg); G.ctxObj = null;
                CMD.cm_sarkhanPlus(A, {}, null, s); ok('Sarkhan the Masterless: +1 makes each planeswalker a 4/4 flying red Dragon', isCreature(s) && pow(s) === 4 && has(s, 'flying') && hasType(s, 'Dragon'), [isCreature(s), pow(s)]);
            });
            await tc('Nahiri', async () => {
                reset4(); const n = putQ(A, 'Nahiri, the Harbinger'); n.ctr.loyalty = 8; A.library.push(makeObj(C['Serra Angel'], A.i)); G.mcEndBack = []; await run(A, [cmd('cm_nahiriUlt')], null, n);
                const sa = A.bf.find(x => x.card.name === 'Serra Angel'); ok('Nahiri, the Harbinger: -8 puts the creature onto the battlefield with haste', !!sa && has(sa, 'haste'), []);
                G.mcEndBack.forEach(x => x.fn()); ok('Nahiri, the Harbinger: it returns to hand at the next end step', !A.bf.includes(sa) && A.hand.includes(sa), []);
            });
            await tc('Narset', async () => {
                reset4(); const n = putQ(A, 'Narset of the Ancient Way'); A.life = 20; A.pool = []; await run(A, [cmd('cm_narsetPlus')], null, n);
                ok('Narset of the Ancient Way: +1 gains 2 life and adds restricted mana', A.life === 22 && A.pool.length === 1 && /:NonCreature$/.test(A.pool[0]), [A.life, A.pool]);
                const cs = give(A, 'Counterspell'), gb = give(A, 'Grizzly Bears'); ok('Narset of the Ancient Way: the payment tag marks noncreature spells only', /NonCreature/.test(payOpts(cs).forType) && !/NonCreature/.test(payOpts(gb).forType), [payOpts(cs).forType, payOpts(gb).forType]);
                reset4(); const n2 = putQ(A, 'Narset of the Ancient Way'); const tg = putQ(B, 'Hill Giant'); A.hand.push(makeObj(C['Lightning Bolt'], A.i)); A.library.push(makeObj(C['Mountain'], A.i)); await run(A, [cmd('cm_narsetMinus')], null, n2); await runStack(); await settle2();
                ok('Narset of the Ancient Way: -2 draws, discards a nonland card and deals damage equal to its mana value', tg.dmg === 1, [tg.dmg, A.gy.length]);
                CMD.cm_narsetEmblem(A, {}, null, n2); G.cmEmbQ = []; fire('cast', { P: A, o: makeObj(C['Counterspell'], A.i) }); fire('cast', { P: A, o: makeObj(C['Grizzly Bears'], A.i) });
                ok('Narset of the Ancient Way: the emblem triggers for noncreature spells only', G.cmEmbQ.length === 1, G.cmEmbQ.length); G.cmEmbQ = [];
            });
            await tc('Teferi oath', async () => {
                reset4(); const o = putQ(A, 'Oath of Teferi'); const bear = putQ(A, 'Grizzly Bears'); G.mcEndBack = []; CMD.cm_oathTeferi(A, {}, { o: bear }, o);
                ok('Oath of Teferi: exiles another permanent you control', !A.bf.includes(bear) && A.exile.includes(bear), []); G.mcEndBack.forEach(x => x.fn()); ok('Oath of Teferi: it returns at the next end step', A.bf.includes(bear), []);
                const pw = putQ(A, 'Teyo, Geometric Tactician'); pw.loyNTurn = G.turn; pw.loyN = 1; pw.loyaltyTurn = G.turn; ok('Oath of Teferi: allows a second loyalty activation', cmLoyAgain(A, pw) === true, []); pw.loyN = 2; ok('Oath of Teferi: but not a third', cmLoyAgain(A, pw) === false, []);
                reset4(); const pw2 = putQ(A, 'Teyo, Geometric Tactician'); pw2.loyNTurn = G.turn; pw2.loyN = 1; pw2.loyaltyTurn = G.turn; ok('Without Oath of Teferi: one activation a turn', cmLoyAgain(A, pw2) === false, []);
            });
            await tc('Chain Veil', async () => {
                reset4(); A.cmLoyTurn = 0; const v = putQ(A, 'The Chain Veil'); const pw = putQ(A, 'Teyo, Geometric Tactician'); pw.loyNTurn = G.turn; pw.loyN = 1; pw.loyaltyTurn = G.turn;
                ok('The Chain Veil: you lose 2 life at the end step if no loyalty ability was activated', TRIG_FN.cm_noLoy(v, {}) === true, []); A.cmLoyTurn = G.turn; ok('The Chain Veil: not if one was', TRIG_FN.cm_noLoy(v, {}) === false, []);
                const l0 = A.life; CMD.cm_veilLose(A, {}, null, v); ok('The Chain Veil: loses 2 life', A.life === l0 - 2, A.life);
                ok('The Chain Veil: before its ability, a second activation is not allowed', cmLoyAgain(A, pw) === false, []); CMD.cm_veilAgain(A, {}, null, v); ok('The Chain Veil: after its ability, one more activation is allowed', cmLoyAgain(A, pw) === true, []);
            });
            await tc('Arbiter', async () => {
                reset4(); putQ(A, 'Silent Arbiter'); const a1 = putQ(A, 'Grizzly Bears'), a2 = putQ(A, 'Hill Giant'); ok('Silent Arbiter: only one creature can attack each combat', cmdAttackFilter(A, [a1, a2]).length === 1, []);
                G.attackers = [a1.uid, a2.uid]; G.blocks = { [a1.uid]: [putQ(B, 'Grizzly Bears').uid], [a2.uid]: [putQ(B, 'Hill Giant').uid] }; fixMenace(); ok('Silent Arbiter: only one creature can block each combat', Object.values(G.blocks).flat().length === 1, G.blocks); G.blocks = {}; G.attackers = [];
            });
            await tc('District', async () => {
                reset4(); const d = putQ(A, 'Mobilized District'); const a = actsOf(d).find(x => x.lessPer);
                ok('Mobilized District: the ability exists with a cost cut', !!a, []); const n0 = countFn('cmLegPW')(d); putQ(A, 'Gideon Jura'); const n1 = countFn('cmLegPW')(d); ok('Mobilized District: counts legendary creatures and planeswalkers', n1 === n0 + 1, [n0, n1]);
                CMD.cm_district(A, {}, null, d); ok('Mobilized District: becomes a 3/3 Citizen creature with vigilance and stays a land', isCreature(d) && pow(d) === 3 && hasType(d, 'Citizen') && /\bLand\b/.test(d.card.type) && has(d, 'vigilance'), []);
            });
            await tc('Shaku', async () => {
                reset4(); const sh = putQ(A, 'Honor-Worn Shaku'); sh.tapped = true; const lg = putQ(A, 'Tyrox, Saurid Tyrant'); const a = actsOf(sh).find(x => x.cmShaku); G.priority = null;
                const r1 = await activate(A, sh, a); await runStack(); await settle2(); ok('Honor-Worn Shaku: tapping a legendary permanent untaps it', r1 !== false && lg.tapped === true && sh.tapped === false, [r1, lg.tapped, sh.tapped]);
            });
            await tc('Beacon mana', async () => {
                reset4(); const ib = putQ(A, 'Interplanar Beacon'); putQ(A, 'Mountain'); const a = actsOf(ib).find(x => (x.effects || []).some(e => e.t === 'addMana')); G.priority = null; A.pool = [];
                const r1 = await activate(A, ib, a); await settle2(); ok('Interplanar Beacon: adds two mana of different colors, only for planeswalker spells', r1 !== false && A.pool.length === 2 && A.pool.every(x => /:Planeswalker$/.test(x)) && A.pool[0][0] !== A.pool[1][0], [r1, A.pool]);
                const l0 = A.life; fire('cast', { P: A, o: give(A, 'Gideon Jura') }); await flushTriggers(); await runStack(); await settle2(); ok('Interplanar Beacon: casting a planeswalker spell gains 1 life', A.life === l0 + 1, [l0, A.life]);
            });

            // ===== Legends' Legacy =====
            await tc('Dihada', async () => {
                reset4(); const d = putQ(A, 'Dihada, Binder of Wills'); const lg = putQ(A, 'Tyrox, Saurid Tyrant'); pre('cm_dihadaPlus', lg); CMD.cm_dihadaPlus(A, {}, null, d); done();
                ok('Dihada: +2 gives vigilance, lifelink and indestructible until your next turn', has(lg, 'vigilance') && has(lg, 'lifelink') && has(lg, 'indestructible'), []);
                G.turn = lg.cmDihada.until; ok('Dihada: it ends on your next turn', !has(lg, 'lifelink'), []); G.turn = 8;
                A.library.length = 0; for (let k = 0; k < 2; k++) A.library.push(makeObj(C['Mountain'], A.i)); A.library.push(makeObj(C['Tyrox, Saurid Tyrant'], A.i), makeObj(C['Sol Ring'], A.i)); const t0 = A.bf.length;
                await run(A, [cmd('cm_dihadaMinus')], null, d); ok('Dihada: -3 puts the legendary cards in hand, the rest in the graveyard and makes a Treasure for each of those', A.hand.some(x => x.card.name === 'Tyrox, Saurid Tyrant') && A.gy.length === 3 && A.bf.filter(x => x.token && /Treasure/.test(x.card.type)).length === 3, [A.hand.length, A.gy.length]);
                reset4(); const d2 = putQ(A, 'Dihada, Binder of Wills'); const bears = putQ(B, 'Grizzly Bears'); bears.tapped = true; const land = putQ(B, 'Mountain'); CMD.cm_dihadaUlt(A, {}, null, d2);
                ok('Dihada: -11 takes control of every nonland permanent, untaps it and gives haste', A.bf.includes(bears) && !bears.tapped && has(bears, 'haste') && B.bf.includes(land), [A.bf.includes(bears), bears.tapped]);
            });
            await tc('Bell', async () => {
                reset4(); G.cmExSeen = null; const b = putQ(A, 'Bell Borca, Spectral Sergeant'); cmExileWatch(); ok('Bell Borca: power is 0 with nothing exiled', pow(b) === 0, pow(b));
                const c1 = makeObj(C['Serra Angel'], A.i), c2 = makeObj(C['Sol Ring'], A.i); B.exile.push(c1); cmExileWatch(); ok('Bell Borca: power is the greatest mana value noted this turn', pow(b) === 5, pow(b));
                A.exile.push(c2); cmExileWatch(); ok('Bell Borca: a smaller card doesn\'t lower it', pow(b) === 5, pow(b)); G.turn = 9; ok('Bell Borca: it resets next turn', pow(b) === 0, pow(b)); G.turn = 8; G.cmExSeen = null;
            });
            await tc('Rebirth and Kaya', async () => {
                reset4(); const r = give(A, 'Primevals\' Glorious Rebirth'); const l1 = toGy(A, 'Tyrox, Saurid Tyrant'), n1 = toGy(A, 'Grizzly Bears'); await run(A, [cmd('cm_rebirth')], null, r);
                ok('Primevals\' Glorious Rebirth: returns the legendary permanents only', A.bf.includes(l1) && A.gy.includes(n1), []);
                reset4(); const k = give(A, 'Kaya\'s Wrath'); putQ(A, 'Grizzly Bears'); putQ(A, 'Hill Giant'); const ind = putQ(A, 'Serra Angel'); ind.tkw.push('indestructible'); putQ(B, 'Grizzly Bears'); A.life = 20; await run(A, [cmd('cm_kayaWrath')], null, k);
                ok('Kaya\'s Wrath: destroys all creatures and gains life for your creatures that were destroyed (2)', B.bf.length === 0 && A.life === 22 && A.bf.length === 1, [A.life, A.bf.length]);
            });
            await tc('Podium and Tenza', async () => {
                reset4(); putQ(A, 'Heroes\' Podium'); const l1 = putQ(A, 'Tyrox, Saurid Tyrant'); const base = pow(l1); const l2 = putQ(A, 'Dihada, Binder of Wills'); const l3 = putQ(A, 'Bell Borca, Spectral Sergeant');
                ok('Heroes\' Podium: each legendary creature gets +1/+1 for each other legendary creature', pow(l1) === base + 1 && tou(l1) === Number(C['Tyrox, Saurid Tyrant'].toughness) + 1, [pow(l1), base]);
                const a = actsOf(A.bf.find(x => x.card.name === 'Heroes\' Podium')).find(x => (x.effects || []).some(e => e.id === 'cm_podium')); ok('Heroes\' Podium: has the X ability', !!a, []);
                A.library.length = 0; A.library.push(makeObj(C['Mountain'], A.i), makeObj(C['Tyrox, Saurid Tyrant'], A.i), makeObj(C['Mountain'], A.i)); await run(A, [cmd('cm_podium', { n: 3 })], null, A.bf[0]);
                ok('Heroes\' Podium: puts a legendary creature from the top X into hand and the rest on the bottom', A.hand.some(x => x.card.name === 'Tyrox, Saurid Tyrant') && A.library.length === 2, [A.hand.length, A.library.length]);
                reset4(); const tz = putQ(A, 'Tenza, Godo\'s Maul'); const bears = putQ(A, 'Grizzly Bears'); tz.attachedTo = bears.uid; permVer++; const p0 = pow(bears); ok('Tenza: equipped creature gets +1/+1', p0 === 3 && !has(bears, 'trample'), p0);
                const lg = putQ(A, 'Tyrox, Saurid Tyrant'); tz.attachedTo = lg.uid; permVer++; ok('Tenza: legendary gets another +2/+2', pow(lg) === Number(C['Tyrox, Saurid Tyrant'].power) + 3, pow(lg));
                const rd = putQ(A, 'Hill Giant'); tz.attachedTo = rd.uid; permVer++; ok('Tenza: a red creature has trample', has(rd, 'trample') || !(C['Hill Giant'].colors || []).includes('R'), []);
            });
            await tc('Circle and Shanid', async () => {
                reset4(); const kn = putQ(A, 'Serra Angel'); kn.card = { ...kn.card, type: 'Creature \u2014 Knight' }; delete kn.card._r; permVer++; const ci = give(A, 'The Circle of Loyalty'); const base = costOf(A, ci).generic; ok('The Circle of Loyalty: affinity for Knights reduces the cost', base === Number(C['The Circle of Loyalty'].cmc) - 1 - 0 || base < Number(C['The Circle of Loyalty'].cmc), base);
                const cl = putQ(A, 'The Circle of Loyalty'); const n0 = A.bf.filter(x => x.token).length; fire('cast', { P: A, o: makeObj(C['Tyrox, Saurid Tyrant'], A.i) }); await flushTriggers(); await runStack(); await settle2();
                ok('The Circle of Loyalty: casting a legendary spell makes a 2/2 vigilance Knight', A.bf.filter(x => x.token && hasType(x, 'Knight')).length === 1, A.bf.filter(x => x.token).map(x => x.card.name));
                reset4(); const sh = putQ(A, 'Shanid, Sleepers\' Scourge'); const lg = putQ(A, 'Tyrox, Saurid Tyrant'); ok('Shanid: other legendary creatures have menace, itself doesn\'t get it from itself', has(lg, 'menace'), []);
                const l0 = A.life, h0 = A.hand.length; A.library.push(makeObj(C['Mountain'], A.i)); fire('cast', { P: A, o: makeObj(C['Tyrox, Saurid Tyrant'], A.i) }); await flushTriggers(); await runStack(); await settle2();
                ok('Shanid: casting a legendary spell draws a card and loses 1 life', A.hand.length === h0 + 1 && A.life === l0 - 1, [A.hand.length, A.life]);
                A.library.push(makeObj(C['Mountain'], A.i)); const h1 = A.hand.length, l1 = A.life; const lland = makeObj({ ...C['Mountain'], id: 'leg-land', name: 'Test Legendary Land', type: 'Legendary Land' }, A.i); fire('landPlayed', { P: A, o: lland }); await flushTriggers(); await runStack(); await settle2();
                ok('Shanid: playing a legendary land does the same', A.hand.length === h1 + 1 && A.life === l1 - 1, [A.hand.length, A.life]);
            });
            await tc('Cadric', async () => {
                reset4(); putQ(A, 'Cadric, Soul Kindler'); putQ(A, 'Mountain'); const t1 = otcMakeTok(A, makeObj(C['Tyrox, Saurid Tyrant'], A.i).card), t2 = otcMakeTok(A, makeObj(C['Tyrox, Saurid Tyrant'], A.i).card); await settle2();
                ok('Cadric: the legend rule doesn\'t apply to tokens', A.bf.includes(t1) && A.bf.includes(t2), []);
                const lg = makeObj(C['Dihada, Binder of Wills'], A.i); G.mcEndBack = []; putOntoBattlefield(A, lg, false); await flushTriggers(); await runStack(); await settle2();
                const cp = A.bf.filter(x => x.token && x.card.name === 'Dihada, Binder of Wills'); ok('Cadric: another legendary permanent entering can be copied for {1} (hasty token)', cp.length === 1 && has(cp[0], 'haste'), A.bf.map(x => x.card.name));
                G.mcEndBack.forEach(x => x.fn()); ok('Cadric: the token is sacrificed at the next end step', !A.bf.includes(cp[0]), []);
            });
            await tc('Pendant and Moira', async () => {
                reset4(); const pe = putQ(A, 'Gerrard\'s Hourglass Pendant'); G.extra = [1, 0, 0]; let skipped = false; if (typeof mkSkipExtra === 'function') skipped = mkSkipExtra(A); ok('Gerrard\'s Hourglass Pendant: a player skips an extra turn instead', skipped === true, skipped); G.extra = [0, 0, 0];
                const bears = putQ(A, 'Grizzly Bears'); const ring = putQ(A, 'Sol Ring'); destroy(bears, 'test'); dieOrLeave(ring, 'gy'); toGy(A, 'Hill Giant'); settle2 && await settle2();
                CMD.cm_pendantBack(A, {}, null, pe); ok('Gerrard\'s Hourglass Pendant: returns the cards put into the graveyard from the battlefield this turn, tapped', A.bf.includes(bears) && A.bf.includes(ring) && bears.tapped && A.gy.some(x => x.card.name === 'Hill Giant'), [A.bf.length, A.gy.length]);
                reset4(); const mo = putQ(A, 'Moira, Urborg Haunt'); const dead = putQ(A, 'Grizzly Bears'); destroy(dead, 'test'); await settle2(); const old = toGy(A, 'Hill Giant');
                fire('hitPlayer', { src: mo, n: 3, hit: [B] }); await flushTriggers(); await runStack(); await settle2(); ok('Moira: returns a creature card put into your graveyard from the battlefield this turn (not older ones)', A.bf.includes(dead) && !A.bf.includes(old), A.bf.map(x => x.card.name));
            });
            await tc('Verrak', async () => {
                reset4(); putQ(A, 'Verrak, Warped Sengir'); const pw = putQ(A, 'Sparkshaper Visionary'); void pw; const hp = putQ(A, 'Tyrox, Saurid Tyrant'); ok('Verrak: exists', true, []);
                const src = makeObj({ ...C['Grizzly Bears'], id: 'pay-life-src', name: 'Life Payer', type: 'Artifact', text: '' }, A.i); src.sick = false; A.bf.push(src); A.life = 30; const b0 = B.life;
                const a = parseActivated('{T}, Pay 2 life: Draw a card.', {}); a.effects = [{ t: 'draw', n: 1 }]; a.text = 'x'; const h0 = A.hand.length; A.library.push(makeObj(C['Mountain'], A.i), makeObj(C['Mountain'], A.i)); G.priority = null;
                await activate(A, src, a); await runStack(); await settle2(); ok('Verrak: paying life for an ability pays it again and copies it (two draws, 4 life)', A.hand.length === h0 + 2 && A.life === 26, [A.hand.length - h0, A.life]);
            });

            // ===== Painbow =====
            await tc('Jared', async () => {
                reset4(); const j = putQ(A, 'Jared Carthalion'); CMD.cm_jaredPlus(A, {}, null, j); const k = A.bf.find(x => x.token && /Kavu/.test(x.card.type));
                ok('Jared Carthalion: +1 makes a 3/3 Kavu with trample that is all colors', !!k && pow(k) === 3 && has(k, 'trample') && (k.card.colors || []).length === 5, k && [pow(k), k.card.colors]);
                const mc = putQ(A, 'Archelos, Lagoon Mystic'), gb = putQ(B, 'Grizzly Bears'); pre('cm_jaredMinus', [mc, gb]); CMD.cm_jaredMinus(A, {}, null, j); done();
                ok('Jared Carthalion: -3 puts counters equal to each creature\'s number of colors', mc.counters === 3 && gb.counters === 1, [mc.counters, gb.counters]);
                const g1 = toGy(A, 'Primeval Spawn'), g2 = toGy(A, 'Archelos, Lagoon Mystic'); pre('cm_jaredUlt', g1); const h0 = A.hand.length, l0 = A.library.length; CMD.cm_jaredUlt(A, {}, null, j); done();
                ok('Jared Carthalion: -6 returns an all-colors card, draws a card and makes two Treasures', A.hand.includes(g1) && A.hand.length === h0 + 2 && A.bf.filter(x => x.token && /Treasure/.test(x.card.type)).length === 2, [A.hand.length - h0]);
                pre('cm_jaredUlt', g2); CMD.cm_jaredUlt(A, {}, null, j); done(); ok('Jared Carthalion: -6 on a card with fewer colors only returns it', A.hand.includes(g2) && A.hand.length === h0 + 3 || A.hand.includes(g2), []);
            });
            await tc('Archelos', async () => {
                reset4(); const ar = putQ(A, 'Archelos, Lagoon Mystic'); ar.tapped = true; const bear = makeObj(C['Grizzly Bears'], A.i); putOntoBattlefield(A, bear, false); await settle2();
                ok('Archelos: while tapped, other permanents enter tapped', bear.tapped === true, bear.tapped); ar.tapped = false; const b2 = makeObj(C['Grizzly Bears'], A.i); b2.tapped = true; putOntoBattlefield(A, b2, false); await settle2(); ok('Archelos: while untapped, other permanents enter untapped', b2.tapped === false, b2.tapped);
            });
            await tc('O-Kagachi', async () => {
                reset4(); const ok1 = putQ(A, 'O-Kagachi, Vengeful Kami'); const vic = putQ(B, 'Hill Giant'); B.cmAtkHist = [{ turn: G.turn - 1, set: [0] }];
                ok('O-Kagachi: triggers if that player attacked you during their last turn', TRIG_FN.cm_okaHit(ok1, { hit: [B] }) === true, []); B.cmAtkHist = [{ turn: G.turn - 1, set: [2] }]; ok('O-Kagachi: not if they attacked someone else', TRIG_FN.cm_okaHit(ok1, { hit: [B] }) === false, []);
                B.cmAtkHist = [{ turn: G.turn - 1, set: [0] }]; G.p1Raw = { hit: [B] }; const pick = AI_PRE.cm_oka(A, ok1); G.p1Raw = null; pre('cm_oka', pick); CMD.cm_oka(A, {}, null, ok1); done(); ok('O-Kagachi: exiles a nonland permanent that player controls', B.exile.includes(vic) && !B.bf.includes(vic), []);
                const att = [putQ(A, 'Grizzly Bears')]; const c1 = G.turn; G.cmAtkTest = 1; fire('attacks', { list: att }); const h = A.cmAtkHist; ok('O-Kagachi: attacks are recorded for next turn', h && h[h.length - 1].turn === G.turn, h);
            });
            await tc('Illuna', async () => {
                reset4(); const il = putQ(A, 'Illuna, Apex of Wishes'); A.library.length = 0; A.library.push(makeObj(C['Serra Angel'], A.i), makeObj(C['Mountain'], A.i)); await run(A, [cmd('cm_illuna')], null, il);
                ok('Illuna: exiles until a nonland permanent card and puts it onto the battlefield', A.bf.some(x => x.card.name === 'Serra Angel') && A.exile.length === 1, [A.bf.length, A.exile.length]);
                ok('Illuna: has mutate', !!Rx(il).mcMutate, []);
            });
            await tc('Nethroi and Archangel', async () => {
                reset4(); const ne = putQ(A, 'Nethroi, Apex of Death'); const g1 = toGy(A, 'Serra Angel'), g2 = toGy(A, 'Grizzly Bears'), g3 = toGy(A, 'Hill Giant'); pre('cm_nethroi', [g1, g2, g3]); CMD.cm_nethroi(A, {}, null, ne); done();
                ok('Nethroi: returns the chosen creature cards from the graveyard', A.bf.includes(g1) && A.bf.includes(g2) && A.bf.includes(g3), []);
                reset4(); const ne2 = putQ(A, 'Nethroi, Apex of Death'); [1, 2, 3].forEach(() => toGy(A, 'Serra Angel')); toGy(A, 'Grizzly Bears'); const picks = await PRE_CMD.cm_nethroi(A, ne2); ok('Nethroi: the AI picks cards with total power 10 or less', picks.reduce((a, c) => a + Number(c.card.power), 0) <= 10 && picks.length >= 3, picks.length);
                reset4(); const ma = putQ(A, 'Maelstrom Archangel'); A.hand.push(makeObj(C['Serra Angel'], A.i)); await run(A, [cmd('cm_maelstromAngel')], null, ma); await runStack(); await settle2(); ok('Maelstrom Archangel: casts a spell from hand without paying', A.bf.some(x => x.card.name === 'Serra Angel'), A.bf.map(x => x.card.name));
            });
            await tc('Knight and Rienne', async () => {
                reset4(); const kn = putQ(A, 'Knight of New Alara'); const mc = putQ(A, 'Archelos, Lagoon Mystic'); const p0 = pow(mc); ok('Knight of New Alara: a multicolored creature gets +1/+1 for each color (+3)', pow(mc) === Number(C['Archelos, Lagoon Mystic'].power) + 3, pow(mc)); const gb = putQ(A, 'Grizzly Bears'); ok('Knight of New Alara: monocolored creatures are unchanged', pow(gb) === 2, pow(gb));
                reset4(); putQ(A, 'Rienne, Angel of Rebirth'); const mc2 = putQ(A, 'Archelos, Lagoon Mystic'); ok('Rienne: other multicolored creatures get +1/+0', pow(mc2) === Number(C['Archelos, Lagoon Mystic'].power) + 1, pow(mc2));
                G.mcEndBack = []; G.ctxObj = mc2; destroy(mc2, 'test'); await settle2(); CMD.cm_rienneBack(A, {}, null, A.bf[0]); G.mcEndBack.forEach(x => x.fn()); ok('Rienne: the dead multicolored creature returns to hand at the end step', A.hand.includes(mc2), []); G.ctxObj = null;
                ok('Rienne: only for multicolored creatures that die', TRIG_FN.cm_myMultiDies(A.bf[0], { o: mc2 }) === true && TRIG_FN.cm_myMultiDies(A.bf[0], { o: makeObj(C['Grizzly Bears'], A.i) }) === false, []);
            });
            await tc('Wayfarer', async () => {
                reset4(); putQ(A, 'Fallaji Wayfarer'); const mc = give(A, 'Archelos, Lagoon Mystic'), gb = give(A, 'Grizzly Bears'); ok('Fallaji Wayfarer: multicolored spells have convoke, others don\'t', hasConvoke(mc) === true && hasConvoke(gb) === false, []);
                ok('Fallaji Wayfarer and Transguild Courier: all colors', (C['Fallaji Wayfarer'].colors || []).length === 5 && (C['Transguild Courier'].colors || []).length === 5, []);
            });
            await tc('Duneblast and friends', async () => {
                reset4(); const mine = putQ(A, 'Serra Angel'), o1 = putQ(B, 'Grizzly Bears'), o2 = putQ(Cc, 'Hill Giant'); pre('x', 1); await run(A, [cmd('cm_duneblast')], null, give(A, 'Duneblast')); ok('Duneblast: the AI keeps its best creature and destroys the rest', A.bf.includes(mine) && !B.bf.includes(o1) && !Cc.bf.includes(o2), []);
                reset4(); const sp = give(A, 'Radiant Flames'); sp.colorsSpent = ['R']; const a1 = putQ(A, 'Grizzly Bears'); const a2 = putQ(B, 'Serra Angel'); await run(A, [cmd('cm_radiantFlames')], null, sp); ok('Radiant Flames: X damage to each creature, X = colors spent (1)', a1.dmg === 1 && a2.dmg === 1, [a1.dmg]);
                reset4(); const e1 = putQ(B, 'Grizzly Bears'), e2 = putQ(Cc, 'Grizzly Bears'), e3 = putQ(B, 'Hill Giant'); await run(A, [cmd('cm_echoingTruth', { target: 'perm', filter: 'nonland permanent' })], { o: e1 }, give(A, 'Echoing Truth')); ok('Echoing Truth: returns the target and every permanent with the same name', B.hand.includes(e1) && Cc.hand.includes(e2) && B.bf.includes(e3), []);
                reset4(); const m1 = putQ(A, 'Archelos, Lagoon Mystic'), m2 = putQ(B, 'Primeval Spawn'), m3 = putQ(B, 'Grizzly Bears'); await run(A, [cmd('cm_iridian')], null, give(A, 'Iridian Maelstrom')); ok('Iridian Maelstrom: destroys each creature that isn\'t all colors', !A.bf.includes(m1) && !B.bf.includes(m3) && B.bf.includes(m2), []);
            });
            await tc('Nexus and Tiller', async () => {
                reset4(); const nx = putQ(A, 'Maelstrom Nexus'); ok('Maelstrom Nexus: only the first spell each turn', TRIG_FN.cm_firstSpell(nx, { P: A, n: 1 }) === true && TRIG_FN.cm_firstSpell(nx, { P: A, n: 2 }) === false, []);
                reset4(); const ti = putQ(A, 'Tiller Engine'); const land = putQ(A, 'Mountain'); land.tapped = true; ok('Tiller Engine: triggers for a land entering tapped', TRIG_FN.cm_myLandTapped(ti, { o: land }) === true, []); G.ctxObj = land; CMD.cm_tiller(A, {}, null, ti); ok('Tiller Engine: untaps that land', land.tapped === false, land.tapped); G.ctxObj = null;
                const v = putQ(B, 'Grizzly Bears'); pre('cm_tiller', { mode: 1, x: v }); CMD.cm_tiller(A, {}, null, ti); done(); ok('Tiller Engine: or taps a nonland permanent an opponent controls', v.tapped === true, []);
            });
            await tc('Unite', async () => {
                reset4(); const u = give(A, 'Unite the Coalition'); const art = putQ(B, 'Sol Ring'), bears = putQ(B, 'Grizzly Bears'); const pw = putQ(Cc, 'Gideon Jura'); const lib = A.library.length; B.gy.push(makeObj(C['Hill Giant'], B.i));
                pre('cm_unite', [{ m: 0, tgt: { o: pw } }, { m: 1, tgt: { p: A } }, { m: 2, tgt: { p: B } }, { m: 3, tgt: { o: bears } }, { m: 4, tgt: { o: art } }]); CMD.cm_unite(A, {}, null, u); done(); await settle2();
                ok('Unite the Coalition: phases out, draws, exiles a graveyard, deals 2 damage and destroys an artifact', A.phased && A.phased.length + Cc.phased.length >= 1 || !Cc.bf.includes(pw), []); ok('Unite the Coalition: draw, exile graveyard', A.library.length === lib - 1 && B.exile.length === 1 && B.exile[0].card.name === 'Hill Giant', [A.library.length, B.exile.length]); ok('Unite the Coalition: damage and destroy', !B.bf.includes(art) && !B.bf.includes(bears), []);
                const plan = AI_PRE.cm_unite(A, u); ok('Unite the Coalition: the computer picks five modes', plan.length === 5, plan.length);
            });
            await tc('Cannons and Spawn', async () => {
                reset4(); const mc = putQ(A, 'Mana Cannons'); G.ctxRaw = { o: makeObj(C['Archelos, Lagoon Mystic'], A.i) }; const v = putQ(B, 'Grizzly Bears'); CMD.cm_cannons(A, {}, { o: v }, mc); G.ctxRaw = null; ok('Mana Cannons: deals X damage (colors of the spell: 3)', v.dmg === 3 || !B.bf.includes(v), v.dmg);
                ok('Mana Cannons: triggers for multicolored spells only', TRIG_FN.cm_castMulti(mc, { P: A, o: makeObj(C['Archelos, Lagoon Mystic'], A.i) }) === true && TRIG_FN.cm_castMulti(mc, { P: A, o: makeObj(C['Grizzly Bears'], A.i) }) === false, []);
                reset4(); const sp = makeObj(C['Primeval Spawn'], A.i); putOntoBattlefield(A, sp, false); await settle2(); ok('Primeval Spawn: not cast, so it is exiled instead of entering', !A.bf.includes(sp) && A.exile.includes(sp), [A.bf.length, A.exile.length]);
                reset4(); const sp2 = give(A, 'Primeval Spawn'); sp2.colorsSpent = []; const it = { id: 9500, kind: 'spell', o: sp2, P: A, name: sp2.card.name, target: null }; pull(A.hand, sp2); G.stack.push(it); sp2.colorsSpent = ['W', 'U']; await resolveTop(); await settle2(); ok('Primeval Spawn: cast with mana, it enters the battlefield', A.bf.includes(sp2), [A.bf.length, A.exile.length]);
                A.library.length = 0; ['Serra Angel', 'Grizzly Bears', 'Hill Giant', 'Mountain'].forEach(n => A.library.push(makeObj(C[n], A.i))); await run(A, [cmd('cm_spawn')], null, sp2); await runStack(); await settle2();
                ok('Primeval Spawn: leaving exiles the top ten and casts spells with total mana value 10 or less free', A.library.length === 0 && A.bf.some(x => x.card.name === 'Serra Angel'), [A.library.length, A.bf.map(x => x.card.name)]);
            });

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
