// Creative Energy (M3C, 2026-12-22): behaviour checks for rules/ce1.js and 15zz-ce1.js. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = [];
const NAMES = new Set(['Filigree Racer', 'Localized Destruction', 'Aether Refinery', 'Hourglass of the Lost', 'Blaster Hulk', 'Razorfield Ripper', 'Silverquill Lecturer', 'Overclocked Electromancer', 'Aurora Shifter', 'Aethergeode Miner', 'Aetherstorm Roc', 'Jolted Awake', 'Unstable Amulet', 'Amped Raptor', 'Scurry of Gremlins', 'Izzet Generatorium', 'Satya, Aetherflux Genius', 'Grizzly Bears', 'Hill Giant', 'Serra Angel', 'Lightning Bolt', 'Swamp', 'Plains', 'Mountain', 'Forest', 'Island', 'Llanowar Elves']);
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
            // ================= Energy as a counter =================
            reset(); G.active = 0;
            { A.energy = 0; A.energy += 2; ok('Energy: a plain gain adds exactly that much', A.energy === 2);
              const gen = put(A, 'Izzet Generatorium'); A.energy = 0; A.energy += 2; ok('Izzet Generatorium: you get that many plus one (3)', A.energy === 3, A.energy);
              const ref = put(A, 'Aether Refinery'); A.energy = 0; A.energy += 2; ok('With Generatorium and Refinery: (2 + 1) x 2 = 6', A.energy === 6, A.energy);
              leaveBattlefield(gen, 'gy'); A.energy = 0; A.energy += 2; ok('Aether Refinery alone: twice that many (4)', A.energy === 4, A.energy);
              leaveBattlefield(ref, 'gy'); B.energy = 0; B.energy += 2; ok('Another player\'s energy is not changed by your permanents', B.energy === 2);
              A.energy = 5; A.cePaid = null; A.energy -= 3; ok('Paying energy is counted as paid this turn', cePaidNow(A) === 3, cePaidNow(A)); A.energy = 0; ok('Losing it all counts too', cePaidNow(A) === 5, cePaidNow(A)); G.turn++; ok('The count is for this turn only', cePaidNow(A) === 0); G.turn--; }
            // ================= Filigree Racer =================
            reset(); G.active = 0;
            { const r = await putS(A, 'Filigree Racer'); const bolt = toGy(A, 'Lightning Bolt'); A.energy = 0; A.energy = 4;
              fire('attacks', { list: [r] }); await settle2(); ok('Filigree Racer: paying {E}{E} gives an instant in your graveyard jump-start this turn', A.energy === 2 && bolt.ceJump === G.turn && !!gyCastOf(bolt), [A.energy, bolt.ceJump]);
              G.turn++; ok('Filigree Racer: only until end of turn', !gyCastOf(bolt)); G.turn--; }
            // ================= Localized Destruction =================
            reset(); G.active = 0;
            { const ld = makeObj(C['Localized Destruction'], 0); const a1 = put(A, 'Grizzly Bears'), a2 = put(A, 'Hill Giant'); const b1 = put(B, 'Serra Angel'); A.energy = 4; A.hand.push(ld);
              await run(A, Rx(ld).spell, null, ld);
              ok('Localized Destruction: the computer pays for the creature worth most (power 3), which is saved; everything else is destroyed', !onBf(a1.uid) && onBf(a2.uid) && !onBf(b1.uid), [!!onBf(a1.uid), !!onBf(a2.uid), !!onBf(b1.uid)]);
              ok('Localized Destruction: the energy was spent (5 held, 3 paid)', A.energy === 2, A.energy); }
            // ================= Aether Refinery =================
            reset(); G.active = 0;
            { const ref = put(A, 'Aether Refinery'); A.energy = 0; const a = act1(ref, x => x.effects.some(e => e.id === 'ce_refinery'));
              await run(A, a.effects, null, ref);
              const tok = A.bf.find(x => x.token && /Aetherborn/.test(x.card.name + x.card.type));
              ok('Aether Refinery: gets energy (doubled to 2), pays it, makes a 2/2 Aetherborn', !!tok && pow(tok) === 2 && A.energy === 0, [tok && pow(tok), A.energy]); }
            // ================= Hourglass of the Lost =================
            reset(); G.active = 0; G.phase = 'main1';
            { const hg = put(A, 'Hourglass of the Lost'); hg.sick = false; ok('Hourglass of the Lost: it taps for {W}', !!manaOf(hg) && manaOf(hg).colors.join() === 'W');
              A.pool = []; tapForMana(hg.uid, 'W'); await settle2(); ok('Hourglass of the Lost: tapping it puts a time counter on it', hg.ctr.time === 1, hg.ctr);
              hg.tapped = false; hg.ctr.time = 3; const two = toGy(A, 'Hill Giant'); two.card = { ...two.card, cmc: 2 }; const one = toGy(A, 'Grizzly Bears'); const a = act1(hg, x => x.ceHourglass);
              const r = await activate(A, hg, a); await settle2(); await runStack();
              ok('Hourglass of the Lost: it removes X counters, exiles itself and returns each nonland permanent card with that mana value', r !== false && !onBf(hg.uid) && A.exile.includes(hg) && A.bf.some(x => x.card.name === 'Hill Giant' || x.card.name === 'Grizzly Bears'), [r, A.bf.map(x => x.card.name)]); }
            // ================= Blaster Hulk =================
            reset(); G.active = 0;
            { const hk = makeObj(C['Blaster Hulk'], 0); A.hand.push(hk); A.energy = 6; A.cePaid = null; const base = costOf(A, hk).generic; A.energy -= 3; ok('Blaster Hulk: costs {1} less for each energy paid or lost this turn', costOf(A, hk).generic === base - 3, [base, costOf(A, hk).generic]);
              const hulk = put(B, 'Blaster Hulk'); hulk.owner = 0; B.bf.splice(B.bf.indexOf(hulk), 1); A.bf.push(hulk); A.energy = 6; const foe = put(B, 'Serra Angel'); const foe2 = put(B, 'Hill Giant'); B.life = 20;
              fire('attacks', { list: [hulk] }); await settle2();
              ok('Blaster Hulk: gets 2 energy, pays 8 and deals 8 damage divided (kills the creatures, the rest at the player)', A.energy === 0 && !onBf(foe.uid) && !onBf(foe2.uid), [A.energy, onBf(foe.uid), onBf(foe2.uid), B.life]); }
            // ================= Razorfield Ripper =================
            reset(); G.active = 0;
            { const rip = put(A, 'Razorfield Ripper'); A.energy = 0; fire('attacks', { list: [rip] }); await settle2(); ok('Razorfield Ripper: attacking gets 1 energy and +1/+1', A.energy === 1 && pow(rip) === 4, [A.energy, pow(rip)]);
              const bear = put(A, 'Grizzly Bears'); rip.tp = 0; rip.tq = 0; A.energy = 0; const att = actsOf(rip).filter(x => x.ceReconf === 'attach'); const un = actsOf(rip).filter(x => x.ceReconf === 'unattach');
              ok('Razorfield Ripper: Reconfigure is {2} or {E}{E}{E}, attach and unattach', att.length === 2 && un.length === 2 && att.some(x => x.cost.energy === 3), [att.length, un.length]);
              ok('Razorfield Ripper: unattach is not offered while unattached', !canActivate(A, rip, un[0]) && true);
              await run(A, att[0].effects, { o: bear }, rip);
              ok('Razorfield Ripper: attached, it is not a creature and the bear carries it', rip.attachedTo === bear.uid && !isCreature(rip));
              ok('Razorfield Ripper: attach is not offered while attached', !canActivate(A, rip, att[0]));
              A.energy = 4; fire('attacks', { list: [bear] }); await settle2(); ok('Razorfield Ripper: the equipped creature attacking gives it +X/+X (5 energy)', pow(bear) === 7, pow(bear));
              await run(A, un[0].effects, null, rip); ok('Razorfield Ripper: unattached it is a creature again', isCreature(rip) && rip.attachedTo === null); }
            // ================= Silverquill Lecturer =================
            reset(); G.active = 0;
            { put(A, 'Silverquill Lecturer'); const bear = makeObj(C['Grizzly Bears'], 0), bolt = makeObj(C['Lightning Bolt'], 0);
              ok('Silverquill Lecturer: creature spells you cast have demonstrate', ceDemoGrant(A, bear) === true && ceDemoGrant(A, bolt) === false && ceDemoGrant(B, makeObj(C['Grizzly Bears'], 1)) === false); }
            // ================= Overclocked Electromancer =================
            reset(); G.active = 0;
            { const el = put(A, 'Overclocked Electromancer'); A.energy = 3; fire('combat', {}); await settle2(); ok('Overclocked Electromancer: paying {E}{E}{E} at the beginning of combat adds a +1/+1 counter', el.counters === 1 && A.energy === 0, [el.counters, A.energy]);
              const p0 = pow(el); fire('attacks', { list: [el] }); await settle2(); ok('Overclocked Electromancer: attacking doubles its power', pow(el) === p0 * 2, [p0, pow(el)]);
              const foe = put(B, 'Grizzly Bears'); A.energy = 0; G.inCombatDamage = true; damage(foe, 6, el); G.inCombatDamage = false; await settle2();
              ok('Overclocked Electromancer: combat damage to a creature that took excess damage gets that much energy (6 - 2 = 4)', A.energy === 4, A.energy); }
            // ================= Aurora Shifter =================
            reset(); G.active = 0;
            { const sh = put(A, 'Aurora Shifter'); A.energy = 0; G.ctxRaw = { n: 3 }; await run(A, Rx(sh).trig.find(t => t.ev === 'hitPlayer').effects, null, sh); G.ctxRaw = null; ok('Aurora Shifter: combat damage to a player gets that many energy', A.energy === 3, A.energy);
              const ang = put(A, 'Serra Angel'); A.energy = 2; await run(A, Rx(sh).trig.find(t => t.ev === 'combat').effects, null, sh);
              ok('Aurora Shifter: paying {E}{E} it becomes a copy of another creature you control (Serra Angel), keeping its own abilities', sh.card.name === 'Serra Angel' && /that many/.test(sh.card.text) && has(sh, 'flying') && A.energy === 0, [sh.card.name, A.energy]);
              ok('Aurora Shifter: the copy still gets energy from combat damage', Rx(sh).trig.some(t => t.ev === 'hitPlayer')); }
            // ================= Aethergeode Miner =================
            reset(); G.active = 0; G.phase = 'main1';
            { const mn = put(A, 'Aethergeode Miner'); A.energy = 2; mn.counters = 2; const a = act1(mn, x => x.cost && x.cost.energy === 2);
              ok('Aethergeode Miner: Pay {E}{E} is an activated ability', !!a);
              await activate(A, mn, a); await settle2(); await runStack(); ok('Aethergeode Miner: it pays the energy and returns as a new object (counters gone)', A.energy === 0 && onBf(mn.uid) && mn.counters === 0, [A.energy, mn.counters]);
              fire('attacks', { list: [mn] }); await settle2(); ok('Aethergeode Miner: attacking gets {E}{E}', A.energy === 2, A.energy); }
            // ================= Aetherstorm Roc =================
            reset(); G.active = 0;
            { const roc = await putS(A, 'Aetherstorm Roc'); A.energy = 0; const foe = put(B, 'Serra Angel'); const x = await putS(A, 'Grizzly Bears'); A.energy = 0; fire('enters', { o: x }); await settle2(); ok('Aetherstorm Roc: another creature entering gets {E}', A.energy === 1, [A.energy, JSON.stringify(Rx(roc).trig.map(t => [t.ev, t.fn, t.another, t.who]))]);
              A.energy = 2; G.defender = 1; G.curMulti = { cmd: { ce_roc: foe.uid } }; await run(A, Rx(roc).trig.find(t => t.ev === 'attacks').effects, null, roc); G.curMulti = null;
              ok('Aetherstorm Roc: paying {E}{E} gives it a counter and taps the target', roc.counters === 1 && foe.tapped === true && A.energy === 0, [roc.counters, foe.tapped, A.energy]); }
            // ================= Jolted Awake =================
            reset(); G.active = 0;
            { const ja = makeObj(C['Jolted Awake'], 0); const g = toGy(A, 'Grizzly Bears'); A.energy = 0;
              G.curMulti = { cmd: { ce_jolted: g } }; await run(A, Rx(ja).spell, null, ja); G.curMulti = null;
              ok('Jolted Awake: gets {E}{E}, pays the mana value (2) and returns the creature', A.energy === 0 && A.bf.includes(g), [A.energy, A.bf.map(x => x.card.name)]);
              const big = toGy(A, 'Serra Angel'); A.energy = 0; G.curMulti = { cmd: { ce_jolted: big } }; await run(A, Rx(ja).spell, null, ja); G.curMulti = null; ok('Jolted Awake: with too little energy the card stays', A.gy.includes(big) && A.energy === 2); }
            // ================= Unstable Amulet =================
            reset(); G.active = 0;
            { const am = await putS(A, 'Unstable Amulet'); B.life = 20; const sp = makeObj(C['Lightning Bolt'], 0); sp.castFromHand = 0; const hand = makeObj(C['Lightning Bolt'], 0); hand.castFromHand = G.turn;
              ok('Unstable Amulet: triggers for a spell cast from anywhere but your hand', TRIG_FN.ce_castNotHand(am, { o: sp, P: A }) === true && TRIG_FN.ce_castNotHand(am, { o: hand, P: A }) === false);
              A.energy = 4; lib(A, 'Plains'); lib(A, 'Swamp'); const a = act1(am, x => x.cost && x.cost.energy === 2);
              await run(A, a.effects, null, am); const first = A.exile.find(c => c.ceAmulet === am.uid); await run(A, a.effects, null, am); const second = A.exile.filter(c => c.ceAmulet === am.uid);
              ok('Unstable Amulet: exiles the top card; it can be played until another card is exiled with it', !!first && second.length === 1 && second[0] !== first && first.playUntil === 0 && second[0].playUntil === Infinity, [!!first, second.length]); }
            // ================= Amped Raptor =================
            reset(); G.active = 0; G.phase = 'main1';
            { const rp = await putS(A, 'Amped Raptor'); rp.castFromHand = G.turn; A.energy = 0; lib(A, 'Hill Giant'); lib(A, 'Plains'); lib(A, 'Grizzly Bears'); lib(A, 'Plains');
              await run(A, Rx(rp).etb, null, rp); await settle2(); await runStack();
              ok('Amped Raptor: gets {E}{E}, exiles until a nonland card (the Bears), pays 2 energy and casts it', A.energy === 0 && A.bf.some(x => x.card.name === 'Grizzly Bears'), [A.energy, A.bf.map(x => x.card.name), A.exile.map(x => x.card.name)]);
              const rp2 = await putS(A, 'Amped Raptor'); rp2.castFromHand = 0; A.energy = 0; const l0 = A.library.length; await run(A, Rx(rp2).etb, null, rp2); ok('Amped Raptor: not cast from your hand, it only gets the energy', A.energy === 2 && A.library.length === l0); }
            // ================= Scurry of Gremlins =================
            reset(); G.active = 0;
            { const sc = makeObj(C['Scurry of Gremlins'], 0); A.bf.push(sc); put(A, 'Grizzly Bears'); A.energy = 0;
              await run(A, Rx(sc).etb, null, sc); const gr = A.bf.filter(x => x.token); ok('Scurry of Gremlins: two 1/1 Gremlins, then energy equal to your creatures (3)', gr.length === 2 && A.energy === 3, [gr.length, A.energy]);
              A.energy = 4; const a = act1(sc, x => x.cost && x.cost.energy === 4); await run(A, a.effects, null, sc);
              ok('Scurry of Gremlins: Pay {E}{E}{E}{E}: creatures get +1/+0 and haste', A.bf.filter(isCreature).every(c => has(c, 'haste')) && pow(A.bf.find(x => x.token)) === 2); }
            // ================= Izzet Generatorium =================
            reset(); G.active = 0;
            { const gen = put(A, 'Izzet Generatorium'); gen.sick = false; const a = act1(gen, x => x.cePaidMin === 4); A.cePaid = null; A.energy = 0;
              ok('Izzet Generatorium: its draw is not available before four energy are paid or lost', !canActivate(A, gen, a));
              A.energy = 0; A.energy += 4; A.energy -= 5; ok('Izzet Generatorium: after paying or losing four it is', cePaidNow(A) >= 4 && canActivate(A, gen, a), cePaidNow(A)); }
            // ================= Satya =================
            reset(); G.active = 0;
            { const sy = put(A, 'Satya, Aetherflux Genius'); const ang = put(A, 'Serra Angel'); A.energy = 0; sy.atkTo = 1; G.attackers = [sy.uid]; G.defender = 1;
              fire('attacks', { list: [sy] }); await settle2();
              const tok = A.bf.find(x => x.token && x.card.name === 'Serra Angel');
              ok('Satya: a tapped and attacking token copy of another nontoken creature, and {E}{E}', !!tok && tok.tapped && G.attackers.includes(tok.uid) && A.energy === 2, [!!tok, A.energy]);
              fire('end', {}); await settle2(); ok('Satya: at the end step the token is sacrificed unless you pay its mana value (5): only 2 energy, so it goes', !!tok && !onBf(tok.uid), tok && onBf(tok.uid));
              G.turn++; const tok2 = tokenCopyOf(A, C['Grizzly Bears']); tok2.ceSatya = G.turn; A.energy = 3; fire('end', {}); await settle2(); ok('Satya: pay {E}{E} (mana value 2) and the token stays', onBf(tok2.uid) && A.energy === 1, [onBf(tok2.uid), A.energy]); }

            reset(); { G.attackers = []; ok('No broken invariants', T.invariants().length === 0, T.invariants()); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('ce1', results, []);
    writeOut('ce1', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
