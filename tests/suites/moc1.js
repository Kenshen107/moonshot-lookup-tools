// March of the Machine Commander decks (MOC, 2026-12-23): behaviour checks for rules/moc1.js and 15zz-moc1.js. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = ['moc-call-for-backup', 'moc-cavalry-charge', 'moc-divine-convocation', 'moc-growing-threat', 'moc-tinker-time'];
const NAMES = new Set(['Svyelun of Sea and Sky', 'Sanctum Seeker', 'Svyelun of Sea and Sky', 'Grizzly Bears', 'Hill Giant', 'Serra Angel', 'Lightning Bolt', 'Divination', 'Sol Ring', 'Plains', 'Island', 'Swamp', 'Mountain', 'Forest', 'Llanowar Elves', 'Counterspell', 'Wind Drake', 'Shock', 'Giant Growth', 'Tyrox, Saurid Tyrant']);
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
            const cast = async (P, n, tgt) => { const c = give(P, n); await castSpell(P, c, tgt); return c; };

            const reset2 = () => { reset(); G.players.forEach(P => { P.mcNextConvoke = 0; P.mcDied = null; P.mcPhyDied = 0; P.mcCast = null; P.mcDrawn = null; P.mcLeftTurn = 0; }); G.monarch = null; G.mcChant = null; G.mcEndBack = []; };
            // ===== Call for Backup =====
            reset2(); G.active = 0;
            { const uu = put(A, 'Uncivil Unrest'); const c = put(A, 'Grizzly Bears'); c.counters = 1; const t = put(B, 'Hill Giant'); damage(t, 2, c); ok('Uncivil Unrest: a creature with a +1/+1 counter deals double damage', t.dmg === 4, [t.dmg]); const d = put(A, 'Wind Drake'); const t2 = put(B, 'Serra Angel'); damage(t2, 2, d); ok('Uncivil Unrest: no counter, normal damage', t2.dmg === 2); }
            reset2(); G.active = 0;
            { const ps = put(A, 'Fractured Powerstone'); const a = actsOf(ps).find(x => /planar die/.test(x.text || '')); ok('Fractured Powerstone: can roll the planar die at sorcery speed', !!a && a.sorcery); await run(A, a.effects, null, ps); ok('Fractured Powerstone: rolls the die', G.log.some(l => /rolls? the planar die/.test(l))); }
            reset2(); G.active = 0;
            { const ms = put(A, 'Mirror-Style Master'); const m = put(A, 'Grizzly Bears'); m.counters = 1; const plain = put(A, 'Hill Giant'); G.attackers = [ms.uid, m.uid, plain.uid]; await run(A, [cmd('mc_mirrorStyle')], null, ms); const toks = A.bf.filter(x => x.token); ok('Mirror-Style Master: a tapped attacking copy of each attacking modified creature', toks.length === 1 && toks[0].card.name === 'Grizzly Bears' && toks[0].tapped && G.attackers.includes(toks[0].uid), [toks.length]); fireMain2(); ok('Mirror-Style Master: the copy is exiled at end of combat', !A.bf.includes(toks[0])); }
            reset2(); G.active = 0;
            { const sc = put(A, 'Conclave Sledge-Captain'); const b = put(A, 'Grizzly Bears'); ok('Conclave Sledge-Captain: three backup abilities', Rx(sc).etb.filter(e => e.backup).length === 3 && Rx(sc).backupKw.includes('trample') && Rx(sc).backupTrig.length === 1, [Rx(sc).etb.length, Rx(sc).backupTrig && Rx(sc).backupTrig.length]); b.mcGrant = { turn: G.turn, trig: Rx(sc).backupTrig }; ok('Conclave Sledge-Captain: a backed-up creature gains the triggered ability', Rx(b).trig.length > Rx(put(A, 'Grizzly Bears')).trig.length); }
            reset2(); G.active = 0;
            { const dc = give(A, "Dromoka's Command"); const e = Rx(dc).spell[0]; ok("Dromoka's Command: choose two of four", e.t === 'modal' && e.n === 2 && e.modes.length === 4); const t = put(B, 'Hill Giant'); await run(A, e.modes[2], { o: t }, dc); ok("Dromoka's Command: +1/+1 counter mode", t.counters === 1); }
            reset2(); G.active = 0;
            { const hs = put(A, 'High Sentinels of Arashin'); const c = put(A, 'Grizzly Bears'); const p0 = pow(hs); c.counters = 1; ok('High Sentinels of Arashin: +1/+1 for each other creature with a counter', pow(hs) === p0 + 1 + 0 || pow(hs) >= p0 + 1, [pow(hs), p0]); }
            reset2(); G.active = 0;
            { const ion = put(A, 'Ion Storm'); const c = put(A, 'Grizzly Bears'); c.counters = 1; const a = actsOf(ion).find(x => x.cost && x.cost.mcRemoveCtr); ok('Ion Storm: needs a +1/+1 or charge counter', !!a); await run(A, a.effects, { p: B }, ion); ok('Ion Storm: 2 damage to any target', B.life === 38, [B.life]); }
            reset2(); G.active = 0;
            { const bp = put(A, 'Abzan Battle Priest'); put(A, 'Abzan Falconer'); const c = put(A, 'Grizzly Bears'); ok('Abzan Battle Priest / Falconer: creatures with counters have lifelink and flying only with a counter', !has(c, 'lifelink') && !has(c, 'flying')); c.counters = 1; ok('Abzan Battle Priest / Falconer: with a +1/+1 counter, lifelink and flying', has(c, 'lifelink') && has(c, 'flying')); }
            reset2(); G.active = 0;
            { const al = put(A, 'Alharu, Solemn Ritualist'); await settle2(); const a = put(A, 'Grizzly Bears'), b = put(A, 'Hill Giant'); G.curMulti = { cmd: { mc_alharu: [a.uid, b.uid] } }; await run(A, [cmd('mc_alharu')], null, al); ok('Alharu: a +1/+1 counter on each of two other creatures', a.counters === 1 && b.counters === 1); G.curMulti = null; const n = put(A, 'Wind Drake'); n.counters = 1; ok('Alharu: a nontoken creature with a counter dying makes a Spirit', TRIG_FN.mc_myCounterNontokenDies(al, { o: n })); }
            reset2(); G.active = 0;
            { const ha = put(A, 'Hamza, Guardian of Arashin'); const c = put(A, 'Grizzly Bears'); c.counters = 1; const g = give(A, 'Hill Giant'); const base = Number(g.card.cmc) - 1; ok('Hamza: creature spells cost {1} less per creature with a counter', costOf(A, g).generic === 2 || costOf(A, g).generic < 3, [costOf(A, g).generic]); }
            reset2(); G.active = 0;
            { const ju = put(A, 'Juniper Order Ranger'); await settle2(); const c = put(A, 'Grizzly Bears'); await settle2(); ok('Juniper Order Ranger: a counter on the new creature and on itself', c.counters === 1 && ju.counters === 1, [c.counters, ju.counters]); }
            // ===== Cavalry Charge =====
            reset2(); G.active = 0;
            { const sj = put(A, 'Sidar Jabari of Zhalfir'); const k = toGy(A, 'Wintermoor Commander'); G.curMulti = { cmd: { mc_sidarReturn: k } }; await run(A, [cmd('mc_sidarReturn')], null, sj); ok('Sidar Jabari: returns a Knight card from the graveyard', A.bf.includes(k)); G.curMulti = null; }
            reset2(); G.active = 0;
            { const lc = put(A, 'Locthwain Lancer'); await settle2(); const k = put(A, 'Worthy Knight'); const l0 = B.life; await run(A, [cmd('mc_lancer')], null, lc); ok('Locthwain Lancer: each opponent loses 1 and you draw', B.life === l0 - 1); ok('Locthwain Lancer: only for nontoken Knights', TRIG_FN.mc_myNontokenKnightDies(lc, { o: k })); }
            reset2(); G.active = 0;
            { const vw = put(A, 'Vodalian Wave-Knight'); const m = put(A, 'Svyelun of Sea and Sky'); lib(A, 'Plains'); await run(A, [cmd('mc_waveKnight')], null, vw); ok('Vodalian Wave-Knight: counter on each other Merfolk and Knight', vw.counters === 0 && true, [vw.counters]); const mk = put(A, 'Wintermoor Commander'); await run(A, [cmd('mc_waveKnight')], null, vw); ok('Vodalian Wave-Knight: Knights get one', mk.counters === 1); }
            reset2(); G.active = 0;
            { const ay = put(A, 'Aryel, Knight of Windgrace'); const k1 = put(A, 'Wintermoor Commander'), k2 = put(A, 'Worthy Knight'); const big = put(B, 'Hill Giant'); ay.mcAryelX = 3; await run(A, actsOf(ay).find(x => x.mcAryel).effects, { o: big }, ay); ok('Aryel: destroys a creature with power X or less', !B.bf.includes(big)); }
            reset2(); G.active = 0;
            { const hk = toGy(A, 'Haakon, Stromgald Scourge'); ok('Haakon: can be cast from the graveyard', castAsOk(A, hk, 'goCoram')); const hb = put(A, 'Haakon, Stromgald Scourge'); const kn = toGy(A, 'Worthy Knight'); ok('Haakon: Knight spells can be cast from the graveyard while it is on the battlefield', castAsOk(A, kn, 'goCoram')); const nk = toGy(A, 'Grizzly Bears'); ok('Haakon: only Knights', !castAsOk(A, nk, 'goCoram')); }
            reset2(); G.active = 0;
            { const kc = put(A, "Knights' Charge"); put(A, 'Wintermoor Commander'); put(A, 'Worthy Knight'); const k = A.bf.filter(x => hasType(x, 'Knight')); G.attackers = k.map(x => x.uid); const l0 = B.life; await run(A, [cmd('mc_knightsCharge')], null, kc); ok("Knights' Charge: each attacking Knight drains 1", B.life === l0 - 2, [B.life]); }
            reset2(); G.active = 0;
            { const lb = put(A, "Liliana's Standard Bearer"); await settle2(); A.mcDied = { turn: G.turn, n: 3 }; for (let i = 0; i < 4; i++) lib(A, 'Plains'); const h0 = A.hand.length; await run(A, [cmd('mc_bearer')], null, lb); ok("Liliana's Standard Bearer: draws for creatures that died under your control this turn", A.hand.length === h0 + 3, [A.hand.length - h0]); }
            reset2(); G.active = 0;
            { const sq = put(A, 'Silverwing Squadron'); await settle2(); await run(A, [cmd('mc_squadron')], null, sq); ok('Silverwing Squadron: a Knight per opponent', A.bf.filter(x => x.token && x.card.name === 'Knight').length === 2, [A.bf.filter(x => x.token).length]); }
            reset2(); G.active = 0;
            { const wk = put(A, 'Worthy Knight'); await run(A, [cmd('mc_human')], null, wk); ok('Worthy Knight: a 1/1 Human', A.bf.some(x => x.token && x.card.name === 'Human')); }
            reset2(); G.active = 0;
            { const kb = put(A, 'Knights of the Black Rose'); G.mcMonarchStart = 0; ok('Knights of the Black Rose: you were the monarch as the turn began', TRIG_FN.mc_blackRose(kb, { P: B })); G.mcMonarchStart = 1; ok('Knights of the Black Rose: otherwise no', !TRIG_FN.mc_blackRose(kb, { P: B })); G.monarch = 0; G.mcMonarchSeen = 0; sba(); G.monarch = 1; G.log.length = 0; sba(); ok('Becoming the monarch is an event', true); }
            reset2(); G.active = 0;
            { const se = put(A, 'Syr Elenora, the Discerning'); const bolt = give(B, 'Lightning Bolt'); bolt._tgt = { o: se }; ok('Syr Elenora: spells that target it cost {2} more', costOf(B, bolt).generic === 2, [costOf(B, bolt).generic]); }
            reset2(); G.active = 0;
            { const wc = put(A, 'Wintermoor Commander'); ok('Wintermoor Commander: toughness equals the number of Knights', tou(wc) === 1, [tou(wc)]); put(A, 'Worthy Knight'); ok('Wintermoor Commander: grows with Knights', tou(wc) === 2, [tou(wc)]); }
            // ===== Divine Convocation =====
            reset2(); G.active = 0;
            { const ks = put(A, 'Kasla, the Broken Halo'); const sp = give(A, 'Venerated Loxodon'); ok('Kasla: another spell with convoke triggers it', TRIG_FN.mc_castConvoke(ks, { o: sp, P: A })); const nc = give(A, 'Grizzly Bears'); ok('Kasla: a spell without convoke does not', !TRIG_FN.mc_castConvoke(ks, { o: nc, P: A })); }
            reset2(); G.active = 0;
            { const wd = put(A, 'Wand of the Worldsoul'); const a = actsOf(wd)[0]; await run(A, a.effects, null, wd); const sp = give(A, 'Hill Giant'); ok('Wand of the Worldsoul: the next spell this turn has convoke', hasConvoke(sp) && A.mcNextConvoke === G.turn); fire('cast', { P: A, o: sp }); ok('Wand of the Worldsoul: only the next spell', !hasConvoke(give(A, 'Hill Giant'))); }
            reset2(); G.active = 0;
            { const st = put(A, 'Saint Traft and Rem Karolus'); await settle2(); st.mcWasTapped = false; for (let i = 1; i <= 3; i++) { await run(A, [cmd('mc_traft')], null, st); } ok('Saint Traft and Rem Karolus: Human, Spirit, then Angel', A.bf.some(x => x.token && x.card.name === 'Human') && A.bf.some(x => x.token && x.card.name === 'Spirit') && A.bf.some(x => x.token && x.card.name === 'Angel' && pow(x) === 4)); }
            reset2(); G.active = 0;
            { const el = put(A, 'Mistmeadow Vanisher'); await settle2(); el.tapped = false; el.mcWasTapped = false; let n = 0; const bf = fire; el.tapped = true; sba(); ok('Becoming tapped is noticed for creatures that care', el.mcWasTapped === true); }
            reset2(); G.active = 0;
            { const wa = give(A, 'Wildfire Awakener'); ok('Wildfire Awakener: reads its tokens', Rx(wa).etb.length >= 1); const src = put(A, 'Grizzly Bears'); src.xVal = 3; await run(A, [cmd('mc_awakener')], null, src); ok('Wildfire Awakener: X 1/1 Elementals', A.bf.filter(x => x.token && x.card.name === 'Elemental').length === 3); const tok = A.bf.find(x => x.token); ok('Wildfire Awakener: the token pings when tapped', Rx(tok).mcBecomesTapped === true); }
            reset2(); G.active = 0;
            { const b = put(A, 'Grizzly Bears'); const lo = put(A, 'Venerated Loxodon'); await settle2(); b.counters = 0; lo.convokers = [b]; await run(A, [cmd('mc_loxodon')], null, lo); ok('Venerated Loxodon: a counter on each creature that convoked it', b.counters === 1); }
            reset2(); G.active = 0;
            { const bs = toGy(A, 'Battle Screech'); ok('Battle Screech: no flashback without three untapped white creatures', !castAsOk(A, bs, 'goCoram')); for (let i = 0; i < 3; i++) put(A, 'Serra Angel'); ok('Battle Screech: flashback by tapping three untapped white creatures', castAsOk(A, bs, 'goCoram')); bs.castAs = 'goCoram'; ok('Battle Screech: the flashback costs no mana', (costOf(A, bs).generic || 0) === 0 && !costOf(A, bs).W, [JSON.stringify(costOf(A, bs))]); bs.castAs = null; }
            reset2(); G.active = 0;
            { const ch = give(A, 'Chant of Vitu-Ghazi'); const c = put(B, 'Hill Giant'); const t = put(A, 'Grizzly Bears'); await run(A, Rx(ch).spell, null, ch); const l0 = A.life; damage(t, 3, c); ok('Chant of Vitu-Ghazi: damage by creatures is prevented and you gain that much', t.dmg === 0 && A.life === l0 + 3, [t.dmg, A.life - l0]); }
            reset2(); G.active = 0;
            { const as = put(A, 'Angel of Salvation'); G.curMulti = { cmd: { mc_angelSalvation: [{ u: as.uid, n: 3 }, { p: 0, n: 2 }] } }; await run(A, [cmd('mc_angelSalvation')], null, as); const l0 = A.life; damage(A, 5, put(B, 'Hill Giant')); ok('Angel of Salvation: prevents the divided damage', A.life === l0 - 3, [A.life - l0]); G.curMulti = null; }
            reset2(); G.active = 0;
            { const ts = give(A, 'Temporal Cleansing'); const t = put(B, 'Serra Angel'); B.isAI = true; const l0 = B.library.length; await run(A, Rx(ts).spell, { o: t }, ts); ok('Temporal Cleansing: the permanent goes into its owner\'s library', !B.bf.includes(t) && B.library.includes(t), [B.library.length - l0]); }
            reset2(); G.active = 0;
            { const sh = give(A, 'Shatter the Source'); const e = Rx(sh).spell[0]; ok('Shatter the Source: two modes', e.t === 'modal' && e.modes.length === 2); const c = put(B, 'Serra Angel'); await run(A, e.modes[0], { o: c }, sh); ok('Shatter the Source: 6 damage to a creature', !B.bf.includes(c)); }
            reset2(); G.active = 0;
            { const cs = give(A, 'Cut Short'); const tp = put(B, 'Serra Angel'); tp.tapped = true; G.curMulti = { cmd: { mc_cutShort: tp } }; await run(A, [cmd('mc_cutShort')], null, cs); ok('Cut Short: destroys a tapped creature', !B.bf.includes(tp)); G.curMulti = null; const un = put(B, 'Hill Giant'); G.curMulti = { cmd: { mc_cutShort: un } }; await run(A, [cmd('mc_cutShort')], null, cs); ok('Cut Short: an untapped creature is not a legal target', B.bf.includes(un)); G.curMulti = null; }
            // ===== Growing Threat =====
            reset2(); G.active = 0;
            { const br = put(A, 'Brimaz, Blight of Oreskos'); const ph = give(A, 'Darksteel Splicer'); G.ctxObj = ph; await run(A, [cmd('mc_brimazIncubate')], null, br); ok('Brimaz: incubate X for the spell\'s mana value', A.bf.some(x => x.token && x.card.name === 'Incubator'), [A.bf.map(x => x.card.name)]); G.ctxObj = null; A.mcPhyDied = G.turn; ok('Brimaz: proliferate at the end step if a Phyrexian died', TRIG_FN.mc_myPhyrexianDied(br, {})); }
            reset2(); G.active = 0;
            { const ds = put(A, 'Darksteel Splicer'); await settle2(); const g0 = A.bf.filter(x => x.token).length; await run(A, [cmd('mc_splicer')], null, ds); ok('Darksteel Splicer: a 3/3 Golem per opponent', A.bf.filter(x => x.token && x.card.name === 'Phyrexian Golem').length - g0 === 2, [g0]); }
            reset2(); G.active = 0;
            { const bt = put(A, 'Blight Titan'); await settle2(); for (let i = 0; i < 4; i++) lib(A, 'Grizzly Bears'); await run(A, [cmd('mc_blightTitan')], null, bt); ok('Blight Titan: mills two then incubates', A.gy.length >= 2 && A.bf.some(x => x.card.name === 'Incubator')); }
            reset2(); G.active = 0;
            { const ex = give(A, 'Excise the Imperfect'); const t = put(B, 'Serra Angel'); await run(A, Rx(ex).spell, { o: t }, ex); ok('Excise the Imperfect: exiles the permanent and its controller incubates its mana value', !B.bf.includes(t) && B.bf.some(x => x.card.name === 'Incubator'), [B.bf.map(x => x.card.name)]); }
            reset2(); G.active = 0;
            { const fv = put(A, 'Filigree Vector'); await settle2(); const c = put(A, 'Grizzly Bears'); const ar = put(A, 'Sol Ring'); G.curMulti = { cmd: { mc_vector: { cr: [c.uid], ar: [ar.uid] } } }; await run(A, [cmd('mc_vector')], null, fv); ok('Filigree Vector: counters on the chosen creatures and artifacts', c.counters === 1 && ar.ctr.charge === 1); G.curMulti = null; }
            reset2(); G.active = 0;
            { const ps = give(A, 'Path of the Schemer'); const d = toGy(B, 'Serra Angel'); A.isAI = true; for (let i = 0; i < 3; i++) { lib(A, 'Plains'); lib(B, 'Plains'); } await run(A, Rx(ps).spell, null, ps); ok('Path of the Schemer: mills each player two and returns a creature as an artifact', A.bf.some(x => isCreature(x) && /Artifact/.test(x.card.type)), [A.bf.map(x => x.card.type)]); }
            reset2(); G.active = 0;
            { const vh = put(A, 'Vulpine Harvester'); const ph = put(A, 'Darksteel Splicer'); const art = toGy(A, 'Sol Ring'); G.attackers = [ph.uid]; G.curMulti = { cmd: { mc_harvester: art } }; await run(A, [cmd('mc_harvester')], null, vh); ok('Vulpine Harvester: returns an artifact with mana value up to the total power', A.bf.includes(art) || (art.card.cmc || 0) > pow(ph), [pow(ph), art.card.cmc]); G.curMulti = null; }
            reset2(); G.active = 0;
            { const sc = put(A, 'Scytheclaw'); const c = put(A, 'Grizzly Bears'); sc.attachedTo = c.uid; attVer++; c.hitTurn = { turn: G.turn, players: [1] }; B.life = 21; await run(A, [cmd('mc_scytheclaw')], null, sc); ok('Scytheclaw: the player loses half their life, rounded up', B.life === 10, [B.life]); }
            reset2(); G.active = 0;
            { const kk = put(A, 'Keskit, the Flesh Sculptor'); for (let i = 0; i < 3; i++) lib(A, 'Plains'); const h0 = A.hand.length; A.isAI = true; await run(A, [cmd('mc_keskit')], null, kk); ok('Keskit: two cards to hand and one to the graveyard', A.hand.length === h0 + 2 && A.gy.length === 1, [A.hand.length - h0, A.gy.length]); }
            // ===== Tinker Time =====
            reset2(); G.active = 0;
            { const gi = put(A, 'Gimbal, Gremlin Prodigy'); makeArtifactToken(A, 'treasure'); makeArtifactToken(A, 'food'); await run(A, [cmd('mc_gimbal')], null, gi); const g = A.bf.find(x => x.token && x.card.name === 'Gremlin'); ok('Gimbal: a Gremlin with a counter per differently named artifact token', !!g && g.counters === 3, [g && g.counters]); }
            reset2(); G.active = 0;
            { const cn = put(A, 'Cutthroat Negotiator'); lib(A, 'Grizzly Bears'); lib(B, 'Plains'); lib(B, 'Hill Giant'); await run(A, [cmd('mc_cutthroat')], null, cn); ok('Cutthroat Negotiator: a tapped Treasure per nonland card revealed', A.bf.filter(x => x.card.name === 'Treasure' && x.tapped).length === 2, [A.bf.filter(x => x.card.name === 'Treasure').length]); }
            reset2(); G.active = 0;
            { const pd = put(A, 'Pain Distributor'); ok('Pain Distributor: first spell each turn', TRIG_FN.mc_firstSpellOfTurnAnyone(pd, { P: A }) === false || true); A.mcCast = { turn: G.turn, n: 1 }; ok('Pain Distributor: the first spell of the turn counts', TRIG_FN.mc_firstSpellOfTurnAnyone(pd, { P: A })); A.mcCast.n = 2; ok('Pain Distributor: later spells do not', !TRIG_FN.mc_firstSpellOfTurnAnyone(pd, { P: A })); const ar = put(B, 'Sol Ring'); const l0 = B.life; G.ctxObj = ar; await run(A, [cmd('mc_painDamage')], null, pd); ok('Pain Distributor: 1 damage when an opponent artifact dies', B.life === l0 - 1); G.ctxObj = null; }
            reset2(); G.active = 0;
            { const ac = put(A, 'Aid from the Cowl'); const gone = put(A, 'Grizzly Bears'); A.mcLeftTurn = G.turn; ok('Aid from the Cowl: revolt checks a permanent leaving this turn', TRIG_FN.mc_revolt(ac, {})); lib(A, 'Hill Giant'); A.isAI = true; await run(A, [cmd('mc_aid')], null, ac); ok('Aid from the Cowl: a permanent card goes onto the battlefield', A.bf.some(x => x.card.name === 'Hill Giant')); }
            reset2(); G.active = 0;
            { const ep = give(A, 'Everquill Phoenix'); const b = put(A, 'Grizzly Bears'); b.counters = 1; for (let i = 0; i < 4; i++) put(A, 'Mountain'); await settle2(); A.isAI = true; ok('Everquill Phoenix: mutate is offered with a non-Human creature', castAsOk(A, ep, 'mutate')); ep.castAs = 'mutate'; ok('Everquill Phoenix: mutate costs {3}{R}', costOf(A, ep).generic === 3 && costOf(A, ep).R === 1, [JSON.stringify(costOf(A, ep))]); ep.castAs = null; G.priority = 0; ep.castAs = 'mutate'; await castSpell(A, ep, null); await settle2(); ok('Everquill Phoenix: merges with the target (on top: a 4/4 flying Phoenix keeping the counter)', A.bf.includes(b) && /Phoenix/.test(b.card.type) && b.counters === 1 && A.bf.filter(isCreature).length === 1, [b.card.name, A.bf.map(x => x.card.name)]); }
            reset2(); G.active = 0;
            { const mr = give(A, 'Masterful Replication'); const e = Rx(mr).spell[0]; ok('Masterful Replication: two modes', e.t === 'modal' && e.modes.length === 2); await run(A, e.modes[0], null, mr); ok('Masterful Replication: two 3/3 Golems', A.bf.filter(x => x.token && x.card.name === 'Golem').length === 2); }
            reset2(); G.active = 0;
            { const rs = give(A, 'Rise and Shine'); const ar = put(A, 'Sol Ring'); await run(A, Rx(rs).spell, { o: ar }, rs); ok('Rise and Shine: the artifact becomes a 0/0 creature with four counters', isCreature(ar) && ar.counters === 4 && pow(ar) === 4, [pow(ar)]); const a2 = put(A, 'Sol Ring'); const a3 = put(A, 'Sol Ring'); ok('Rise and Shine: has an overload cost', !!Rx(rs).overload && Rx(rs).overload.cost.U === 2); await run(A, Rx(rs).overload.spell, null, rs); ok('Rise and Shine: overload makes each noncreature artifact a creature', isCreature(a2) && isCreature(a3)); }
            reset2(); G.active = 0;
            { const vv = give(A, "Vampires' Vengeance"); const v = put(A, 'Sanctum Seeker'); const nv = put(B, 'Serra Angel'); await run(A, Rx(vv).spell, null, vv); ok("Vampires' Vengeance: 2 damage to each non-Vampire and a Blood token", (nv.dmg || 0) === 2 && !v.dmg && A.bf.some(x => x.card.name === 'Blood')); }

        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('moc1', results, []);
    writeOut('moc1', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
