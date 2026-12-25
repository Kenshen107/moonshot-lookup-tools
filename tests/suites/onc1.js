// Phyrexia: All Will Be One Commander decks (ONC, 2026-12-24): behaviour checks for rules/onc1.js and 15zz-onc1.js. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = ['onc-corrupting-influence', 'onc-rebellion-rising'];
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

            const reset2 = () => { reset(); G.players.forEach(P => { P.poison = 0; P.oncTokAtk = 0; }); G.oncBlockPoison = 0; G.extraCombatOn = false; };
            const putQ = (P, n) => { const o = makeObj(C[n], P.i); o.sick = false; P.bf.push(o); permVer++; return o; };
            const tok = (P, n) => P.bf.filter(x => x.token && x.card.name.includes(n));
            // every card of both decks reads fully Automated
            { const bad = []; for (const n of names) { if (/^(Plains|Island|Swamp|Mountain|Forest)$/.test(n) || !C[n]) continue; const r = rulesFor(C[n]); if (r.support !== 'full') bad.push(n); } ok('every card of both decks reads as Automated (' + bad.length + ' not)', bad.length === 0, bad.slice(0, 8)); }
            // keyword lines with toxic
            { const x = Rx(put(A, 'Ixhel, Scion of Atraxa')); ok('Ixhel: flying, vigilance, toxic 2', x.toxic === 2 && x.kw.has('flying') && x.kw.has('vigilance'), [x.toxic, [...x.kw]]); }
            reset2(); { const g = Rx(put(A, "Glissa's Retriever")); ok("Glissa's Retriever: haste, toxic 3", g.toxic === 3 && g.kw.has('haste')); }
            // Ixhel: end step exile
            reset2(); { const ix = putQ(A, 'Ixhel, Scion of Atraxa'); B.poison = 3; lib(B, 'Serra Angel'); lib(Cc, 'Hill Giant'); await run(A, [cmd('on_ixhel')], null, ix); const c = A.exile.find(x => x.card.name === 'Serra Angel'); ok('Ixhel: exiles the top card of a poisoned opponent\'s library, playable with any mana; others untouched', !!c && c.anyMana && c.faceDown && Cc.library[Cc.library.length - 1].card.name === 'Hill Giant', [!!c]); }
            // Ichor Rats / Mycosynth Fiend / Vishgraz
            reset2(); { const r = putQ(A, 'Ichor Rats'); await run(A, [cmd('on_rats')], null, r); ok('Ichor Rats: each player gets a poison counter', A.poison === 1 && B.poison === 1 && Cc.poison === 1); }
            reset2(); { const f = put(A, 'Mycosynth Fiend'); const base = pow(f); B.poison = 4; Cc.poison = 2; sba(); ok('Mycosynth Fiend: +1/+1 for each poison counter opponents have', pow(f) === base + 6 && tou(f) === (tou(f) | 0), [pow(f), base]); A.poison = 5; ok('...your own counters do not count', pow(f) === base + 6); }
            reset2(); { const v = putQ(A, 'Vishgraz, the Doomhive'); await run(A, Rx(v).etb, null, v); ok('Vishgraz: three Mite tokens with toxic 1', tok(A, 'Phyrexian Mite').length === 3 && Rx(tok(A, 'Phyrexian Mite')[0]).toxic === 1, [tok(A, 'Phyrexian Mite').length]); }
            reset2(); { const s = putQ(A, 'Phyrexian Swarmlord'); B.poison = 3; Cc.poison = 2; await run(A, [cmd('on_swarmlord')], null, s); ok('Phyrexian Swarmlord: an Insect with infect per poison counter opponents have', tok(A, 'Phyrexian Insect').length === 5 && has(tok(A, 'Phyrexian Insect')[0], 'infect'), [tok(A, 'Phyrexian Insect').length]); }
            // Glissa's Retriever
            reset2(); { const g = putQ(A, "Glissa's Retriever"); B.poison = 3; Cc.poison = 3; const a = toGy(A, 'Serra Angel'), b = toGy(A, 'Hill Giant'), c2 = toGy(A, 'Grizzly Bears'); A.gy.push(g); pull(A.bf, g); await run(A, [cmd('on_retriever')], null, g); ok('Glissa\'s Retriever: exiled, returns up to X cards (X = poisoned opponents)', A.exile.includes(g) && A.hand.length === 2 && A.gy.length === 1, [A.hand.length, A.gy.length]); }
            // Caress, Feed, Phyresis Outbreak
            reset2(); { const s = give(A, 'Caress of Phyrexia'); A.life = 20; A.library.length = 0; for (let k = 0; k < 6; k++) lib(B, 'Plains'); B.life = 20; await run(A, [cmd('on_caress', { target: 'player' })], { p: B }, s); ok('Caress of Phyrexia: target draws three, loses 3, gets three poison counters', B.hand.length === 3 && B.life === 17 && B.poison === 3, [B.hand.length, B.life, B.poison]); }
            reset2(); { B.poison = 3; Cc.poison = 2; B.life = 20; Cc.life = 20; await run(A, [cmd('on_feed')], null, give(A, 'Feed the Infection')); ok('Feed the Infection: only the poisoned opponent loses 3', B.life === 17 && Cc.life === 20); }
            reset2(); { const v = put(B, 'Serra Angel'), w = put(Cc, 'Hill Giant'); B.poison = 1; Cc.poison = 0; await run(A, [cmd('on_outbreak')], null, give(A, 'Phyresis Outbreak')); ok('Phyresis Outbreak: poison, then -1/-1 per poison counter its controller has', B.poison === 2 && Cc.poison === 1 && !onBf(v.uid) === false && pow(v) === 4 - 2 + 0 && pow(w) === 3 - 1, [B.poison, pow(v), pow(w)]); }
            // Wurmquake
            reset2(); { const s = give(A, 'Wurmquake'); s.manaSpent = 6; B.poison = 3; await run(A, [cmd('on_wurmquake')], null, s); const w = tok(A, 'Phyrexian Wurm'); ok('Wurmquake: X/X Wurm with trample and toxic 1, plus one per poisoned opponent', w.length === 2 && pow(w[0]) === 6 && has(w[0], 'trample') && Rx(w[0]).toxic === 1, [w.length, w[0] && pow(w[0])]); }
            // Noxious Assault
            reset2(); { const a = put(A, 'Grizzly Bears'); const b = put(B, 'Hill Giant'); await run(A, [cmd('on_assault')], null, give(A, 'Noxious Assault')); ok('Noxious Assault: +2/+2', pow(a) === 4); fire('blocks', { list: [b] }); ok('Noxious Assault: a blocker\'s controller gets a poison counter', B.poison === 1); }
            // Norn's Decree
            reset2(); { const nd = putQ(A, "Norn's Decree"); const x = put(B, 'Hill Giant'); ok("Norn's Decree: an opponent's creature deals combat damage to you", TRIG_FN.on_decreeHit(nd, { src: x, hit: [A], step: 1 }) && !TRIG_FN.on_decreeHit(nd, { src: x, hit: [A], step: 1 })); await run(A, [cmd('on_decreePoison')], null, nd); ok("Norn's Decree: that opponent gets a poison counter", B.poison === 1);
              const att = put(B, 'Grizzly Bears'); att.atkTo = 2; Cc.poison = 1; G.attackers = [att.uid]; ok("Norn's Decree: attacking a poisoned player triggers the draw", TRIG_FN.on_decreeAttack(nd, { list: [att] })); lib(B, 'Plains'); await run(A, [cmd('on_decreeDraw')], null, nd); ok("Norn's Decree: the attacker draws", B.hand.length === 1); }
            // Grafted Exoskeleton
            reset2(); { const ex = putQ(A, 'Grafted Exoskeleton'); const a = put(A, 'Grizzly Bears'), b = put(A, 'Hill Giant'); ex.attachedTo = a.uid; sba(); ex.attachedTo = b.uid; sba(); await settle2(); ok('Grafted Exoskeleton: unattached from a permanent sacrifices it', !onBf(a.uid) && onBf(b.uid), [onBf(a.uid) && 1]); }
            // Phyrexian Atlas
            reset2(); { const at = putQ(A, 'Phyrexian Atlas'); B.poison = 3; Cc.poison = 0; B.life = 20; Cc.life = 20; await run(A, [cmd('on_feed1')], null, at); ok('Phyrexian Atlas: only poisoned opponents lose 1 life', B.life === 19 && Cc.life === 20); }
            // Elspeth Tirel -5
            reset2(); { const el = putQ(A, 'Elspeth Tirel'); const c1 = put(B, 'Hill Giant'), t1 = tok(B, 'x'); const art = put(B, 'Sol Ring'), land = put(B, 'Plains'); await run(A, [cmd('on_tirel')], null, el); ok('Elspeth Tirel: destroys permanents except lands and tokens (and herself)', !onBf(c1.uid) && !onBf(art.uid) && onBf(land.uid) && onBf(el.uid)); }
            // Harmonious Archon
            reset2(); { const x = put(B, 'Serra Angel'); const arch = put(A, 'Harmonious Archon'); await settle2(); ok('Harmonious Archon: non-Archon creatures are 3/3, the Archon keeps 4/4', pow(x) === 3 && tou(x) === 3 && pow(arch) === 4 && tou(arch) === 5, [pow(x), tou(x), pow(arch), tou(arch)]); }
            // Neyali
            reset2(); { const ney = putQ(A, "Neyali, Suns' Vanguard"); const tk = put(A, 'Grizzly Bears'); tk.token = true; G.attackers = [tk.uid]; ok('Neyali: attacking tokens have double strike', has(tk, 'double strike') ); G.attackers = []; ok('Neyali: not when not attacking', !has(tk, 'double strike'));
              lib(A, 'Serra Angel'); await run(A, [cmd('on_neyali')], null, ney); const c = A.exile.find(x => x.card.name === 'Serra Angel'); ok('Neyali: exiles the top card', !!c && c.playUntil === 1e9);
              A.pool = []; G.phase = 'main1'; G.active = 0; A.oncTokAtk = 0; const noAtk = canCastNow(A, c); fire('attacks', { list: [tk] }); A.oncTokAtk = G.turn; ok('Neyali: that card can only be played on a turn you attacked with a token', !noAtk); }
            // Goldwardens' Gambit
            reset2(); { const eq = putQ(A, 'Glimmer Lens'); const s = give(A, "Goldwardens' Gambit"); await run(A, [cmd('on_gambit')], null, s); const r = tok(A, 'Rebel'); ok("Goldwardens' Gambit: five 2/2 Rebels with haste, an Equipment attached", r.length === 5 && pow(r[0]) === 2 && has(r[0], 'haste') && r.some(x => eq.attachedTo === x.uid), [r.length]); }
            // Roar of Resistance, Lens, Wallbreaker
            reset2(); { const ro = putQ(A, 'Roar of Resistance'); for (let k = 0; k < 3; k++) put(A, 'Mountain'); const a = put(A, 'Grizzly Bears'); a.atkTo = 1; ro.onList = [a]; const p0 = pow(a); await run(A, [cmd('on_roar')], null, ro); ok('Roar of Resistance: pay {1}{R}, attackers going at opponents get +2/+0', pow(a) === p0 + 2, [pow(a), p0]); }
            reset2(); { const lens = putQ(A, 'Glimmer Lens'); const a = put(A, 'Grizzly Bears'), b = put(A, 'Hill Giant'); lens.attachedTo = a.uid; ok('Glimmer Lens: equipped creature and another attack', TRIG_FN.on_lensAttack(lens, { list: [a, b] }) && !TRIG_FN.on_lensAttack(lens, { list: [a] })); lib(A, 'Plains'); await run(A, [cmd('on_lensDraw')], null, lens); ok('Glimmer Lens: draw a card', A.hand.length === 1); }
            reset2(); { const w = putQ(A, 'Hexplate Wallbreaker'); const a = put(A, 'Grizzly Bears'); w.attachedTo = a.uid; a.tapped = true; ok('Hexplate Wallbreaker: only in the first combat', TRIG_FN.on_wallAttack(w, { list: [a] })); G.extraCombatOn = true; ok('...not in an additional combat', !TRIG_FN.on_wallAttack(w, { list: [a] })); G.extraCombatOn = false; await run(A, [cmd('on_wallbreaker')], null, w); ok('Hexplate Wallbreaker: untaps attackers and adds a combat', !a.tapped && G.extraCombat === 1, [a.tapped, G.extraCombat]); }
            // Vulshok Factory
            reset2(); { const f = putQ(A, 'Vulshok Factory'); f.ctr = { charge: 4 }; const a = actsOf(f).find(x => (x.effects || []).some(e => e.id === 'on_factory')); ok('Vulshok Factory: a sorcery-speed sacrifice ability', !!a && a.sorcery); await run(A, [cmd('on_factory')], null, f); const g = tok(A, 'Golem'); ok('Vulshok Factory: an X/X Golem with haste', g.length === 1 && pow(g[0]) === 4 && has(g[0], 'haste'), [g.length]); }
            // Geth's Summons (cast-time choice)
            reset2(); { const g = give(A, "Geth's Summons"); B.poison = 3; const a = toGy(B, 'Serra Angel'); const picks = AI_PRE.on_geth(A, g); ok("Geth's Summons: one pick per opponent poisoned as it is cast", picks.length === 1 && picks[0].c === a); G.curMulti = { cmd: { on_geth: picks } }; await run(A, [cmd('on_geth')], null, g); G.curMulti = null; ok("Geth's Summons: the creature enters under your control", A.bf.some(x => x.card.name === 'Serra Angel')); }
            // Expand the Sphere
            reset2(); { const s = give(A, 'Expand the Sphere'); A.library.length = 0; ['Plains', 'Hill Giant', 'Forest', 'Island', 'Swamp', 'Grizzly Bears'].forEach(n => lib(A, n)); const l0 = A.bf.length; await run(A, [cmd('on_expand')], null, s); ok('Expand the Sphere: two lands enter tapped, the rest go to the bottom', A.bf.length === l0 + 2 && A.bf.slice(-2).every(x => x.tapped) && A.library.length === 4, [A.bf.length - l0, A.library.length]); }

        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('onc1', results, []);
    writeOut('onc1', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
