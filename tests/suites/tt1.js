// Tricky Terrain (M3C, 2026-12-22): behaviour checks for rules/tt1.js and 15zz-tt1.js. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = [];
const NAMES = new Set(['Jyoti, Moag Ancient', 'March from Velis Vel', 'Desert Warfare', 'Trenchpost', 'Sage of the Maze', 'Aggressive Biomancy', 'Lair of the Hydra', 'Nissa, Steward of Elements', 'Magus of the Candelabra', 'Summary Dismissal', 'Vivien Reid', 'Finale of Revelation', 'Mana Reflection', "Uro, Titan of Nature's Wrath", 'Dark Depths', 'Basilisk Gate', 'Omo, Queen of Vesuva', 'Sunken Palace', 'Grizzly Bears', 'Hill Giant', 'Serra Angel', 'Lightning Bolt', 'Swamp', 'Plains', 'Mountain', 'Forest', 'Island', 'Llanowar Elves', 'Sol Ring', 'Tomb of Urami', 'Karakas', 'Sandstone Needle', 'Mirage Mesa', 'Cinder Barrens', 'Bojuka Bog']);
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
            // ================= Jyoti =================
            reset(); G.active = 0;
            { const jy = await putS(A, 'Jyoti, Moag Ancient'); A.tax = 2; A.cmdCastN = { 0: 2 }; await run(A, Rx(jy).etb, null, jy);
              const d = A.bf.filter(x => x.token && /Dryad/.test(x.card.type)); ok('Jyoti: a 1/1 Forest Dryad land creature token for each time you cast your commander (2)', d.length === 2 && d.every(x => isCreature(x) && pow(x) === 1 && ttIsLand(x)), d.length);
              const pump = Rx(jy).trig.find(t => t.fn === 'tt_anyCombat'); await run(A, pump.effects, null, jy); ok('Jyoti: land creatures you control get +X/+X, X = her power (2)', pow(d[0]) === 3 && tou(d[0]) === 3, pow(d[0])); }
            // ================= Desert Warfare =================
            reset(); G.active = 0;
            { const dw = await putS(A, 'Desert Warfare'); for (let k = 0; k < 5; k++) { const x = fakeLand(A, 'Land — Desert', 'Desert' + k); }
              ok('Desert Warfare: five Deserts trigger the combat ability', TRIG_FN.tt_fiveDeserts(dw, {}) === true);
              await run(A, Rx(dw).trig.find(t => t.fn === 'tt_fiveDeserts').effects, null, dw); const sw = A.bf.filter(x => x.token && x.card.name === 'Sand Warrior');
              ok('Desert Warfare: that many 1/1 red, green and white Sand Warriors with haste', sw.length === 5 && sw.every(x => has(x, 'haste') && x.card.colors.length === 3), sw.length);
              A.gy.length = 0; const des = makeObj({ ...C['Forest'], id: 'fake-desert-gy', name: 'Tomb Desert', type: 'Land — Desert' }, 0); A.gy.push(des); des.discardTurn = G.turn; await settle2(); await settle2();
              fire('end', {}); await settle2(); await settle2(); ok('Desert Warfare: a Desert discarded to your graveyard returns at the beginning of your next end step', A.bf.includes(des) && !A.gy.includes(des), [A.bf.includes(des)]);
              const sac = A.bf.find(x => hasType(x, 'Desert')); fire('sacrificed', { o: sac }); dieOrLeave(sac, 'gy'); await settle2(); fire('end', {}); await settle2(); await settle2(); ok('Desert Warfare: a sacrificed Desert returns too', A.bf.includes(sac), A.bf.includes(sac)); }
            // ================= Trenchpost / Basilisk Gate / Sage of the Maze =================
            reset(); G.active = 0;
            { const tp = await putS(A, 'Trenchpost'); const a = act1(tp, x => x.effects.some(e => e.id === 'tt_trenchpost')); for (let k = 0; k < 6; k++) lib(B, 'Plains'); const b0 = B.library.length; fakeLand(A, 'Land — Locus', 'Locus2');
              await run(A, a.effects, { p: B }, tp); ok('Trenchpost: the target player mills a card for each Locus you control (2)', b0 - B.library.length === 2, b0 - B.library.length);
              const g1 = await putS(A, 'Basilisk Gate'), g2 = fakeLand(A, 'Land — Gate', 'Gate2'); const bear = put(A, 'Grizzly Bears'); const ga = act1(g1, x => x.effects.some(e => e.id === 'tt_gatePump'));
              await run(A, ga.effects, { o: bear }, g1); ok('Basilisk Gate: +X/+X, X = the Gates you control (2)', pow(bear) === 4, pow(bear));
              const sg = await putS(A, 'Sage of the Maze'); const sa = actsOf(sg).find(x => x.effects.some(e => e.id === 'tt_sage')); const land = fakeLand(A, 'Land', 'Plainsish');
              await run(A, sa.effects, { o: land }, sg); ok('Sage of the Maze: the land becomes a 4/4 Citizen creature with haste (two Gates)', isCreature(land) && pow(land) === 4 && has(land, 'haste') && hasType(land, 'Citizen'), [pow(land)]);
              G.turn++; await beginTurn(A); ok('Sage of the Maze: it is a plain land again next turn', !isCreature(land) && !/Citizen/.test(land.card.type)); G.turn--; }
            // ================= Lair of the Hydra =================
            reset(); G.active = 0;
            { const lair = makeObj(C['Mirage Mesa'] ? { ...C['Mirage Mesa'], id: 'x-lair', name: 'Lair of the Hydra' } : C['Forest'], 0); const real = (CARDS.size, null);
              const lc = [...CARDS.values()].find(c => c.name === 'Lair of the Hydra'); const L = makeObj(lc || C['Forest'], 0);
              if (lc) { put(A, 'Swamp'); ok('Lair of the Hydra: enters untapped with fewer than two other lands', landTappedOnEntry(A, L) === false); put(A, 'Swamp'); put(A, 'Swamp'); ok('Lair of the Hydra: tapped with two or more other lands', landTappedOnEntry(A, L) === true); A.bf.push(L); L.sick = false; await settle2();
                const a = act1(L, x => x.effects.some(e => e.id === 'tt_lair')); await run(A, [{ ...a.effects[0], n: 3 }], null, L); ok('Lair of the Hydra: becomes a 3/3 green Hydra creature, still a land', isCreature(L) && pow(L) === 3 && ttIsLand(L) && L.card.colors.includes('G') && hasType(L, 'Hydra'), [pow(L), isCreature(L), ttIsLand(L), L.card.colors, JSON.stringify(L.animated), L.card.type]); } else ok('Lair of the Hydra: card is in the offline file', false); }
            // ================= Nissa =================
            reset(); G.active = 0;
            { const nx = makeObj(C['Nissa, Steward of Elements'], 0); nx.xVal = 3; A.hand.push(nx); for (let k = 0; k < 6; k++) put(A, 'Forest'); put(A, 'Island'); await settle2();
              const it = { id: 9500, kind: 'spell', o: nx, P: A, target: null, name: nx.card.name, x: 3, xVal: 3 }; G.stack.push(it); await resolveTop(); await settle2();
              ok('Nissa, Steward of Elements: enters with X loyalty (3)', onBf(nx.uid) && nx.ctr.loyalty === 3, nx.ctr.loyalty);
              lib(A, 'Forest'); const l0 = A.bf.length; const zero = nx.ctr.loyalty; await run(A, Rx(nx).acts.find(a => a.loyalty === 0).effects, null, nx); ok('Nissa 0: a land on top goes onto the battlefield', A.bf.length === l0 + 1);
              lib(A, 'Serra Angel'); const l1 = A.bf.length; await run(A, Rx(nx).acts.find(a => a.loyalty === 0).effects, null, nx); ok('Nissa 0: a creature with mana value above her loyalty stays', A.bf.length === l1);
              lib(A, 'Grizzly Bears'); const l2 = A.bf.length; await run(A, Rx(nx).acts.find(a => a.loyalty === 0).effects, null, nx); ok('Nissa 0: a creature with mana value up to her loyalty (2 <= 3) enters', A.bf.length === l2 + 1);
              const lands = A.bf.filter(ttIsLand); lands.forEach(x => { x.tapped = true; }); await run(A, Rx(nx).acts.find(a => a.loyalty === -6).effects, null, nx);
              const an = A.bf.filter(x => ttIsLand(x) && isCreature(x) && pow(x) === 5); ok('Nissa -6: up to two lands untap and become 5/5 flying haste Elementals', an.length === 2 && an.every(x => !x.tapped && has(x, 'flying') && has(x, 'haste')), an.length); }
            // ================= Magus / Summary Dismissal / Vivien / Finale =================
            reset(); G.active = 0;
            { const mg = await putS(A, 'Magus of the Candelabra'); const ls = [put(A, 'Forest'), put(A, 'Forest'), put(A, 'Forest')]; ls.forEach(x => { x.tapped = true; }); const a = act1(mg, x => x.effects.some(e => e.id === 'tt_magus'));
              await run(A, [{ ...a.effects[0], n: 2 }], null, mg); ok('Magus of the Candelabra: untaps X (2) target lands', ls.filter(x => !x.tapped).length === 2);
              const sd = makeObj(C['Summary Dismissal'], 0); const bolt = makeObj(C['Lightning Bolt'], 1); B.hand.push(bolt); const own = { id: 9601, kind: 'spell', o: sd, P: A, target: null, name: 'Summary Dismissal' }; const b1 = { id: 9602, kind: 'spell', o: bolt, P: B, target: { p: A }, name: 'Lightning Bolt' }; const ab = { id: 9603, kind: 'trigger', o: mg, P: B, name: 'an ability', effects: [] };
              G.stack.push(b1, ab, own); await run(A, Rx(sd).spell, null, sd); ok('Summary Dismissal: exiles every other spell and counters every ability', !G.stack.includes(b1) && !G.stack.includes(ab) && B.exile.includes(bolt), [B.exile.length, G.stack.length, G.stack.map(x => x.name)]); G.stack.length = 0;
              const vv = put(A, 'Vivien Reid'); await run(A, Rx(vv).acts.find(a => a.loyalty === -8).effects, null, vv); const bears = put(A, 'Grizzly Bears'); ok('Vivien Reid -8: an emblem gives creatures +2/+2, vigilance, trample and indestructible', pow(bears) === 4 && has(bears, 'vigilance') && has(bears, 'trample') && has(bears, 'indestructible'), pow(bears)); A.emblems = [];
              const fin = makeObj(C['Finale of Revelation'], 0); for (let k = 0; k < 12; k++) lib(A, 'Plains'); const h0 = A.hand.length; await run(A, [{ ...Rx(fin).spell[0], n: 3 }], null, fin); ok('Finale of Revelation: X below 10 just draws X', A.hand.length === h0 + 3);
              A.gy.push(makeObj(C['Hill Giant'], 0)); for (let k = 0; k < 12; k++) lib(A, 'Plains'); const g0 = A.gy.length; A.noMaxHand = false; const lib0 = A.library.length; await run(A, [{ ...Rx(fin).spell[0], n: 10 }], null, fin);
              ok('Finale of Revelation: X of 10 shuffles the graveyard into the library, draws 10 and removes the hand limit', A.gy.length === 0 && A.noMaxHand === true && fin.exileAfter === true, [A.gy.length, A.noMaxHand]); }
            // ================= Mana Reflection =================
            reset(); G.active = 0;
            { const f = put(A, 'Forest'); const base = manaOf(f).n; put(A, 'Mana Reflection'); ok('Mana Reflection: a permanent tapped for mana produces twice as much', manaOf(f).n === base * 2, [base, manaOf(f).n]); const f2 = put(B, 'Forest'); ok('Mana Reflection: only for its controller', manaOf(f2).n === base); }
            // ================= Uro =================
            reset(); G.active = 0;
            { const u = await putS(A, 'Uro, Titan of Nature\'s Wrath'); u.ttEscaped = 0; await run(A, Rx(u).etb.filter(e => e.id === 'tt_uroSac'), null, u); ok('Uro: not escaped, it is sacrificed', !onBf(u.uid));
              const u2 = put(A, 'Uro, Titan of Nature\'s Wrath'); u2.ttEscaped = G.turn; await run(A, Rx(u2).etb.filter(e => e.id === 'tt_uroSac'), null, u2); ok('Uro: escaped, it stays', onBf(u2.uid)); ok('Uro: escape {G}{G}{U}{U} and exile five other cards', !!Rx(u2).escape && Rx(u2).escape.n === 5); }
            // ================= Dark Depths =================
            reset(); G.active = 0;
            { const dd = await putS(A, 'Dark Depths'); ok('Dark Depths: enters with ten ice counters', !!Rx(dd).etbNamedN && Rx(dd).etbNamedN.kind === 'ice' && Rx(dd).etbNamedN.n === 10); dd.ctr.ice = 10; dd.ctr.ice = 0; sba(); await settle2(); await settle2();
              const ml = A.bf.find(x => x.token && /Marit Lage/.test(x.card.name + (x.card.type || ''))); ok('Dark Depths: with no ice counters it is sacrificed for a 20/20 flying indestructible Marit Lage', !onBf(dd.uid) && !!ml && pow(ml) === 20 && has(ml, 'flying') && has(ml, 'indestructible'), [onBf(dd.uid), !!ml]); }
            // ================= Omo =================
            reset(); G.active = 0;
            { const omo = await putS(A, 'Omo, Queen of Vesuva'); const land = put(A, 'Forest'); const bear = put(A, 'Grizzly Bears'); G.curMulti = { cmd: { tt_omoCounters: { land: land.uid, cr: bear.uid } } }; await run(A, Rx(omo).etb, null, omo); G.curMulti = null;
              ok('Omo: an everything counter on the land and the creature', land.ctr.everything === 1 && bear.ctr.everything === 1);
              ok('Omo: the land is every land type (Desert, Gate) and the creature every creature type (Elf)', hasType(land, 'Desert') && hasType(land, 'Gate') && hasType(bear, 'Elf') && hasType(bear, 'Dragon') && !hasType(bear, 'Land'));
              ok('Omo: the land taps for any color', landColorsOf(land).length === 5, landColorsOf(land).length); }
            // ================= Sunken Palace =================
            reset(); G.active = 0; G.phase = 'main1';
            { const sp = put(A, 'Sunken Palace'); sp.sick = false; sp.tapped = false; for (let k = 0; k < 8; k++) toGy(A, 'Plains'); put(A, 'Island'); put(A, 'Island'); const a = act1(sp, x => x.effects.some(e => e.id === 'tt_palaceMana'));
              ok('Sunken Palace: exile seven cards from your graveyard is part of the cost', !!a && a.cost.exileGy === 7);
              A.pool = []; await run(A, a.effects, null, sp); ok('Sunken Palace: it adds {U} tagged to copy', A.pool.length === 1 && /^U!ttPalace/.test(String(A.pool[0])), A.pool);
              const bolt = makeObj(C['Lightning Bolt'], 0); A.hand.push(bolt); put(A, 'Mountain'); A.pool = ['R!ttPalace']; const foe = B; B.life = 20;
              MANA_RIDERS.ttPalace(A); ok('Sunken Palace: the rider records that the mana was spent', A.ttPalace === G.turn + 1); A.ttPalace = 0; }
            // ================= Aggressive Biomancy / March from Velis Vel =================
            reset(); G.active = 0;
            { const ab = makeObj(C['Aggressive Biomancy'], 0); const ang = put(A, 'Serra Angel'); const foe = put(B, 'Grizzly Bears'); await run(A, [{ ...Rx(ab).spell[0], n: 2 }], { o: ang }, ab);
              const toks = A.bf.filter(x => x.token && x.card.name === 'Serra Angel'); ok('Aggressive Biomancy: X (2) token copies of the creature', toks.length === 2, toks.length); ok('Aggressive Biomancy: each copy fought up to one creature you don\'t control (the Bears died)', !onBf(foe.uid), onBf(foe.uid));
              reset(); G.active = 0; const mv = makeObj(C['March from Velis Vel'], 0); const l1 = fakeLand(A, 'Land — Gate', 'GateA'), l2 = fakeLand(A, 'Land — Gate', 'GateB'), l3 = fakeLand(A, 'Land — Desert', 'DesertA'); const dr = put(A, 'Serra Angel');
              G.curMulti = { cmd: { tt_march: { type: 'Gate', c: dr.uid } } }; await run(A, Rx(mv).spell, null, mv); G.curMulti = null;
              ok('March from Velis Vel: each land of the chosen type becomes a copy of the creature with haste', l1.card.name === 'Serra Angel' && l2.card.name === 'Serra Angel' && l3.card.name === 'DesertA' && has(l1, 'haste') && isCreature(l1), [l1.card.name, l3.card.name]);
              G.turn++; await beginTurn(A); ok('March from Velis Vel: they are lands again next turn', l1.card.name === 'GateA'); G.turn--; }

            reset(); { G.attackers = []; ok('No broken invariants', T.invariants().length === 0, T.invariants()); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('tt1', results, []);
    writeOut('tt1', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
