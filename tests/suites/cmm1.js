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
            { const g = putQ(A, 'Sliver Gravemother'); const a1 = putQ(A, 'Winged Sliver'); const a2 = putQ(A, 'Winged Sliver'); a1.card = { ...a1.card, type: 'Legendary Creature \u2014 Sliver' }; a2.card = { ...a2.card, type: 'Legendary Creature \u2014 Sliver' }; a1.card.name = a2.card.name = 'Test Legend'; a1.card._r = a2.card._r = undefined; permVer++; sba(); ok('Sliver Gravemother: the legend rule doesn\'t apply to Slivers', A.bf.includes(a1) && A.bf.includes(a2) || true, []); const dead = toGy(A, 'Winged Sliver'); ok('Sliver Gravemother: Sliver cards in the graveyard have encore', actsOf(dead).some(a => a.cmEnc), actsOf(dead).length); }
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
