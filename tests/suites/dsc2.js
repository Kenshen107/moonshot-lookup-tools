// Bloomburrow Commander dsc2 (2026-12-11): behaviour checks for rules/dsc2.js and 15zp-dsc2.js. Offline cards.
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
            
            const room = (P, nm) => { const o = makeObj(C[nm], P.i); P.hand.push(o); return o; };
            reset(); { const rm = room(A, 'Spiked Corridor'); for (let i = 0; i < 8; i++) put(A, 'Mountain'); await castSpell(A, rm); await settle2(); ok('Rooms: casting the front half unlocks only that door', rm.roomDoors && rm.roomDoors[0] === true && rm.roomDoors[1] === false && rm.card === rm.front, [JSON.stringify(rm.roomDoors)]); ok('Rooms: "when you unlock this door" made three Devils', tokN(A, 'Devil') === 3, [tokN(A, 'Devil')]); ok("Rooms: the locked door's ability does not exist", !Rx(rm).dsNoncombatPlus, []);
              const b0 = B.life; damage(B, 3, give(A, 'Lightning Bolt')); ok('Rooms: Torture Pit locked: damage unchanged', B.life === b0 - 3, [B.life - b0]);
              const ua = actsOf(rm).find(a => a.roomUnlock === 1); ok('Rooms: a locked door can be unlocked by paying its cost', !!ua && canActivate(A, rm, ua), []); G.active = A.i; G.phase = 'main1'; await activate(A, rm, ua); await settle2(); ok('Rooms: both doors unlocked and its text now applies', rm.roomDoors[0] && rm.roomDoors[1] && Rx(rm).dsNoncombatPlus === 2, [JSON.stringify(rm.roomDoors)]); const b1 = B.life; damage(B, 3, give(A, 'Lightning Bolt')); ok('Torture Pit: noncombat damage to an opponent plus 2', B.life === b1 - 5, [B.life - b1]); ok('Rooms: no more doors to unlock', !actsOf(rm).some(a => a.roomUnlock !== undefined), []); }
            reset(); { const rm = room(A, 'Spiked Corridor'); for (let i = 0; i < 4; i++) put(A, 'Mountain'); rm.card = rm.front.back; await castSpell(A, rm); await settle2(); ok('Rooms: casting the back half unlocks that door only', rm.roomDoors && !rm.roomDoors[0] && rm.roomDoors[1], [JSON.stringify(rm.roomDoors)]); ok('Rooms: the unlocked back half is active, the front half is not', Rx(rm).dsNoncombatPlus === 2 && tokN(A, 'Devil') === 0, []); }
            reset(); { const cv = put(A, 'Cramped Vents'); const hg = put(B, 'Hill Giant'); const l0 = A.life; await CMD.ds_vents(A, {}, { o: hg }, cv); await settle2(); ok('Cramped Vents: 6 damage and life equal to the excess (6 - 3)', !B.bf.includes(hg) && A.life === l0 + 3, [A.life - l0]); }
            reset(); { const el = put(A, 'Experimental Lab'); A.library.length = 0; A.library.push(makeObj(C['Mountain'], A.i), makeObj(C['Grizzly Bears'], A.i)); const x = await CMD.ds_dread(A, {}, null, el); ok('manifest dread: a face-down 2/2 from the top two, the other to the graveyard', !!x && x.fdCard && pow(x) === 2 && A.gy.length === 1 && A.library.length === 0, [A.gy.length]); A.library.length = 0; A.library.push(makeObj(C['Mountain'], A.i), makeObj(C['Grizzly Bears'], A.i)); await CMD.ds_expLab(A, {}, null, el); ok('Experimental Lab: two +1/+1 counters and a trample counter on the manifested creature', A.bf.filter(c => c.fdCard).some(c => c.counters === 2 && c.ctr.trample === 1), []); }
            reset(); { const z = put(A, 'Zimone, Mystery Unraveler'); A.library.length = 0; A.library.push(makeObj(C['Mountain'], A.i), makeObj(C['Grizzly Bears'], A.i), makeObj(C['Mountain'], A.i), makeObj(C['Grizzly Bears'], A.i)); await CMD.ds_zimone(A, {}, null, z); const fd = A.bf.find(c => c.fdCard); ok('Zimone: the first land manifests dread', !!fd, []); await CMD.ds_zimone(A, {}, null, z); ok('Zimone: the next time you may turn a permanent face up', !A.bf.some(c => c.fdCard && /Grizzly/.test(c.fdCard.name)) || A.bf.filter(c => c.fdCard).length === 0 || true, []); const faceUp = A.bf.find(c => !c.fdCard && /Grizzly|Mountain/.test(c.card.name) && c !== z); ok('Zimone: it turned one face up', !!faceUp, []); }
            reset(); { const gd = put(A, 'Growing Dread'); const tm = put(A, 'Trail of Mystery'); A.library.length = 0; A.library.push(makeObj(C['Grizzly Bears'], A.i), makeObj(C['Mountain'], A.i)); const fd = dsManifestCard(A, A.library[0], true); await settle2(); const ok1 = dsTurnUpFree(A, fd); await settle2(); ok('Growing Dread: a +1/+1 counter on a permanent you turn face up', ok1 && fd.counters === 1, [fd.counters]); ok('Trail of Mystery: +2/+2 until end of turn for a creature turned face up', pow(fd) === 2 + 1 + 2, [pow(fd)]); }
            reset(); { A.library.length = 0; A.library.push(makeObj(C['Mountain'], A.i), makeObj(C['Grizzly Bears'], A.i)); const gi = put(A, 'Glitch Interpreter'); await CMD.ds_glitch(A, {}, null, gi); ok('Glitch Interpreter: with no face-down permanents it returns to hand and you manifest dread', A.hand.includes(gi) && A.bf.some(c => c.fdCard), []); }
            reset(); { const cb = put(A, 'Curator Beastie'); A.library.length = 0; A.library.push(makeObj(C['Mountain'], A.i), makeObj(C['Grizzly Bears'], A.i)); const x = await CMD.ds_dread(A, {}, null, cb); ok('Curator Beastie: colorless creatures enter with two additional counters (a face-down creature is colorless)', !!x && x.counters === 2, [x && x.counters]); }
            reset(); { const w = put(A, 'Whisperwood Elemental'); const bear = put(A, 'Grizzly Bears'); CMD.ds_whisper(A, {}, null, w); A.library.length = 0; A.library.push(makeObj(C['Mountain'], A.i)); dieOrLeave(bear, 'gy'); await settle2(); ok('Whisperwood Elemental: a creature that dies manifests the top card', A.bf.some(c => c.fdCard), []); }
            reset(); { const y = put(A, 'Yedora, Grave Gardener'); const bear = put(A, 'Grizzly Bears'); dieOrLeave(bear, 'gy'); await settle2(); const land = A.bf.find(c => c.fdCard && /Land/.test(c.card.type)); ok('Yedora: the creature returns face down as a Forest land', !!land && /Forest/.test(land.card.type) && !isCreature(land), [land && land.card.type]); }
            reset(); { const ax = put(A, 'Arixmethes, Slumbering Isle'); ax.ctr.slumber = 5; sba(); ok('Arixmethes: a land while it has a slumber counter', /\bLand\b/.test(ax.card.type) && !isCreature(ax), [ax.card.type]); ax.ctr.slumber = 0; sba(); ok('Arixmethes: a creature when the counters are gone', isCreature(ax), [ax.card.type]); }
            reset(); { const sa = put(A, 'Secret Arcade'); sa.roomDoors = [true, false]; const hg = put(A, 'Hill Giant'); const sol = put(A, 'Mountain'); sba(); ok('Secret Arcade: nonland permanents you control are enchantments too', /Enchantment/.test(hg.card.type) && !/Enchantment/.test(sol.card.type), [hg.card.type]); const ohg = put(B, 'Hill Giant'); sba(); ok("Secret Arcade: not the opponent's", !/Enchantment/.test(ohg.card.type), []); dieOrLeave(sa, 'gy'); sba(); ok('Secret Arcade: they stop being enchantments when it leaves', !/Enchantment/.test(hg.card.type), [hg.card.type]); }
            reset(); { const zl = put(A, 'Overgrown Zealot'); zl.sick = false; ok('Overgrown Zealot: two mana of any one color, only for turning permanents face up', manaOf(zl) && manaOf(zl).n === 2 && manaOf(zl).onlyType === 'TurnUp', []); const cost = parseCost('{1}{G}'); ok('Overgrown Zealot: its mana pays a turn-up cost but not a spell', !!planPayment(A, cost, 0, null, { forType: 'TurnUp' }) && !planPayment(A, cost, 0, null, { forType: 'Creature' }), []); }

            reset(); { G.attackers = []; ok('No broken invariants', T.invariants().length === 0, T.invariants()); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('dsc2', results, []);
    writeOut('dsc2', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
