// Bloomburrow Commander dsc3 (2026-12-11): behaviour checks for rules/dsc3.js and 15zp-dsc3.js. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = ['dsc-death-toll', 'dsc-endless-punishment', 'dsc-jump-scare', 'dsc-miracle-worker'];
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
            reset(); { const g = give(A, 'Grapple with the Past'); A.library.length = 0; for (let i = 0; i < 3; i++) A.library.push(makeObj(C['Mountain'], A.i)); const bear = toGy(A, 'Grizzly Bears'); await CMD.ds_grapple(A, {}, null, g); ok('Grapple with the Past: mills three, then returns a creature or land card', A.hand.includes(bear) && A.gy.length >= 3, [A.hand.length, A.gy.length]); }
            reset(); { const m = give(A, 'Mulch'); A.library.length = 0; A.library.push(makeObj(C['Grizzly Bears'], A.i), makeObj(C['Mountain'], A.i), makeObj(C['Lightning Bolt'], A.i), makeObj(C['Mountain'], A.i)); CMD.ds_mulch(A, {}, null, m); ok('Mulch: lands to hand, the rest to the graveyard', A.hand.filter(c => /Land/.test(c.card.type)).length === 2 && A.gy.length === 2, [A.hand.length, A.gy.length]); }
            reset(); { const mp = put(A, 'Moldgraf Millipede'); A.library.length = 0; A.library.push(makeObj(C['Grizzly Bears'], A.i), makeObj(C['Mountain'], A.i), makeObj(C['Hill Giant'], A.i)); CMD.ds_millipede(A, {}, null, mp); ok('Moldgraf Millipede: mill three, a counter for each creature card in the graveyard', mp.counters === 2, [mp.counters]); }
            reset(); { const cg = put(A, 'Carrion Grub'); const base = pow(cg); toGy(A, 'Hill Giant'); ok('Carrion Grub: +X/+0 for the greatest power among creature cards in your graveyard', pow(cg) === base + 3, [pow(cg) - base]); }
            reset(); { const cs = put(A, 'Crawling Sensation'), sk = put(A, 'Skola Grovedancer'); await settle2(); const l0 = A.life; toGy(A, 'Mountain'); sba(); await settle2(); ok('Crawling Sensation: an Insect for the first land card put into your graveyard each turn', tokN(A, 'Insect') === 1, [tokN(A, 'Insect')]); ok('Skola Grovedancer: gain 1 life', A.life === l0 + 1, [A.life - l0]); toGy(A, 'Mountain'); sba(); await settle2(); ok('Crawling Sensation: not the second time', tokN(A, 'Insect') === 1 && A.life === l0 + 2, [tokN(A, 'Insect'), A.life - l0]); }
            reset(); { const pc = put(A, 'Persistent Constrictor'); const bear = put(B, 'Grizzly Bears'); G.active = B.i; const l0 = B.life; G.curMulti = { cmd: { ds_constrictor: bear } }; await CMD.ds_constrictor(A, {}, null, pc); G.curMulti = null; ok('Persistent Constrictor: the opponent loses 1 life and a creature gets a -1/-1 counter', B.life === l0 - 1 && bear.counters === -1, [B.life - l0, bear.counters]); G.active = A.i; }
            reset(); { const sg = give(A, 'Sadistic Shell Game'); const b1 = put(B, 'Grizzly Bears'), c1 = put(Cc, 'Hill Giant'), a1 = put(A, 'Serra Angel'); await CMD.ds_shellGame(A, {}, null, sg); await settle2(); ok("Sadistic Shell Game: each player chooses a creature you don't control; yours survives", A.bf.includes(a1) && (!B.bf.includes(b1) || !Cc.bf.includes(c1)), [B.bf.length, Cc.bf.length]); }
            reset(); { const ss = give(A, 'Suspended Sentence'); const hg = put(B, 'Hill Giant'); const l0 = B.life; await CMD.ds_sentence(A, {}, { o: hg }, ss); ok('Suspended Sentence: destroys the creature, its controller loses 3 life, and it is exiled with time counters', !B.bf.includes(hg) && B.life === l0 - 3 && ss.chronoPending === true, [B.life - l0]); }
            reset(); { const gp = give(A, 'Grab the Prize'); gp.costDiscarded = makeObj(C['Lightning Bolt'], A.i); const l0 = B.life; CMD.ds_prize(A, {}, null, gp); ok("Grab the Prize: 2 damage to each opponent if the discarded card wasn't a land", B.life === l0 - 2 && Cc.life === 40 - 2, [B.life - l0]); const gp2 = give(A, 'Grab the Prize'); gp2.costDiscarded = makeObj(C['Mountain'], A.i); CMD.ds_prize(A, {}, null, gp2); ok('Grab the Prize: nothing if it was a land', B.life === l0 - 2, []); }
            reset(); { const sb2 = put(A, 'Séance Board'); G.dsDied = 0; ok("Séance Board: no soul counter unless a creature died", !TRIG_FN.ds_creatureDied(sb2, {}), []); G.dsDied = G.turn; CMD.ds_soul(A, {}, null, sb2); CMD.ds_soul(A, {}, null, sb2); sb2.sick = false; ok('Séance Board: X mana only for instants, sorceries, Demons and Spirits', manaOf(sb2).n === 2 && /Demon/.test(manaOf(sb2).onlyType), [manaOf(sb2) && manaOf(sb2).n]); G.dsDied = 0; }
            reset(); { const kp = put(A, 'Kederekt Parasite'); put(A, 'Mountain'); const r = put(A, 'Grizzly Bears'); r.card = { ...r.card, colors: ['R'] }; const l0 = B.life; fire('draw', { P: B }); await settle2(); ok('Kederekt Parasite: 1 damage when an opponent draws if you control a red permanent', B.life === l0 - 1, [B.life - l0]); r.card = { ...r.card, colors: [] }; const l1 = B.life; fire('draw', { P: B }); await settle2(); ok('Kederekt Parasite: not without a red permanent', B.life === l1, []); }
            reset(); { const nh = put(A, 'Nightshade Harvester'); const l0 = B.life; const land = put(B, 'Mountain'); await settle2(); ok('Nightshade Harvester: the opponent loses 1 life and it grows', B.life === l0 - 1 && nh.counters === 1, [B.life - l0, nh.counters]); }
            reset(); { const eb = put(A, "Enchanter's Bane"); const en = put(B, 'Secret Arcade'); en.roomDoors = [true, false]; const l0 = B.life; B.isAI = true; await CMD.ds_bane(A, {}, { o: en }, eb); ok("Enchanter's Bane: the enchantment's controller sacrifices it or takes damage equal to its mana value", !B.bf.includes(en) || B.life < l0, [B.life - l0, B.bf.includes(en)]); }
            reset(); { const hm = put(A, 'Harsh Mentor'); const l0 = B.life; fire('abilityActivated', { P: B, o: put(B, 'Sol Ring'), mana: false }); await settle2(); ok('Harsh Mentor: 2 damage when an opponent activates a nonmana ability', B.life === l0 - 2, [B.life - l0]); const l1 = B.life; fire('abilityActivated', { P: A, o: put(A, 'Sol Ring'), mana: false }); await settle2(); ok('Harsh Mentor: not your own', B.life === l1, []); }
            reset(); { const tg = put(A, 'Tectonic Giant'); G.curMulti = { cmd: { ds_tectonic: 0 } }; await CMD.ds_tectonic(A, {}, null, tg); G.curMulti = null; ok('Tectonic Giant: 3 damage to each opponent', B.life === 37 && Cc.life === 37, [B.life]); A.library.length = 0; A.library.push(makeObj(C['Mountain'], A.i), makeObj(C['Hill Giant'], A.i)); G.curMulti = { cmd: { ds_tectonic: 1 } }; await CMD.ds_tectonic(A, {}, null, tg); G.curMulti = null; ok('Tectonic Giant: exile two and play one until the end of your next turn', A.exile.length === 2 && A.exile.some(c => c.playUntil > G.turn), [A.exile.length]); ok('Tectonic Giant: triggers when an opponent targets it with a spell', TRIG_FN.ds_targetedByOppSpell(tg, { o: tg, by: B.i }) && !TRIG_FN.ds_targetedByOppSpell(tg, { o: tg, by: A.i }), []); }
            reset(); { G.players.forEach(P => { P.dsLost = null; }); const rk = give(A, 'Rakdos, Lord of Riots'); for (let i = 0; i < 2; i++) put(A, 'Swamp'), put(A, 'Mountain'); const rkb = put(A, 'Rakdos, Lord of Riots'); ok("Rakdos: can't be cast unless an opponent lost life this turn", !canCastNow(A, rk), []); B.life -= 3; ok('Rakdos: castable once an opponent has lost life', canCastNow(A, rk), []); const bear = give(A, 'Grizzly Bears'); ok('Rakdos: creature spells cost {1} less for each life lost (3)', costTotal(costOf(A, bear)) === 1, [costTotal(costOf(A, bear))]); const hg = give(A, 'Hill Giant'); ok('Rakdos: Hill Giant costs {R} then', costTotal(costOf(A, hg)) === 1, [costTotal(costOf(A, hg))]); }
            reset(); { G.players.forEach(P => { P.dsLost = null; }); const th = put(A, 'Theater of Horrors'); A.library.length = 0; A.library.push(makeObj(C['Mountain'], A.i), makeObj(C['Hill Giant'], A.i)); CMD.ds_theaterExile(A, {}, null, th); CMD.ds_theaterExile(A, {}, null, th); G.active = A.i; G.phase = 'main1'; A.landsPlayed = 0; const land = A.exile.find(c => /Land/.test(c.card.type)), hg = A.exile.find(c => /Creature/.test(c.card.type)); for (let i = 0; i < 4; i++) put(A, 'Mountain'); ok("Theater of Horrors: nothing unless an opponent lost life this turn", !canPlayLand(A, land) && !canCastNow(A, hg), []); B.life -= 1; ok('Theater of Horrors: then you may play lands and cast spells from among the exiled cards', canPlayLand(A, land) && canCastNow(A, hg), []); }

            reset(); { G.attackers = []; ok('No broken invariants', T.invariants().length === 0, T.invariants()); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('dsc3', results, []);
    writeOut('dsc3', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
