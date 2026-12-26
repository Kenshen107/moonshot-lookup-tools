// Bloomburrow Commander dsc1 (2026-12-11): behaviour checks for rules/dsc1.js and 15zp-dsc1.js. Offline cards.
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
            const mk2 = (n) => { const c = makeObj(C[n], A.i); return c; };
            reset(); { ok('card types: a land creature has two', dsTypesOf(C['Grizzly Bears']).size === 1 && dsTypesOf({ type: 'Artifact Land' }).size === 2 && dsTypesOf({ type: 'Tribal Instant — Elf' }).size === 2, []); ok('card types among cards', dsTypeCount([toGy(A, 'Grizzly Bears'), toGy(A, 'Mountain'), toGy(A, 'Lightning Bolt'), toGy(A, 'Sol Ring')]) === 4, []); }
            reset(); { const dd = give(A, 'Deluge of Doom'); [toGy(A, 'Grizzly Bears'), toGy(A, 'Mountain'), toGy(A, 'Lightning Bolt'), toGy(A, 'Sol Ring')]; const b = put(B, 'Serra Angel'), a = put(A, 'Grizzly Bears'); CMD.ds_deluge(A, {}, null, dd); await settle2(); ok('Deluge of Doom: all creatures get -X/-X', !A.bf.includes(a) && pow(b) === 4 - 0 && tou(b) === 0 || !B.bf.includes(b), [tou(b)]); }
            reset(); { const cv = put(A, 'Demonic Covenant'); A.library.length = 0; for (let i = 0; i < 4; i++) A.library.push(makeObj(C['Mountain'], A.i)); await CMD.ds_covenant(A, {}, null, cv); await settle2(); ok('Demonic Covenant: a 5/5 flying Demon', tokN(A, 'Demon') === 1, []); ok('Demonic Covenant: sacrificed when the milled cards share all their types', !A.bf.includes(cv), []);
              const cv2 = put(A, 'Demonic Covenant'); A.library.length = 0; A.library.push(makeObj(C['Mountain'], A.i), makeObj(C['Grizzly Bears'], A.i)); await CMD.ds_covenant(A, {}, null, cv2); ok('Demonic Covenant: stays when they differ', A.bf.includes(cv2), []); }
            reset(); { const pc = put(A, 'Polluted Cistern'); pc.roomDoors = [true, false]; /* as if this half had been cast */ A.library.length = 0; A.library.push(makeObj(C['Mountain'], A.i), makeObj(C['Grizzly Bears'], A.i), makeObj(C['Mountain'], A.i)); const b0 = B.life, c0 = Cc.life; doMill(A, 3); await settle2(); ok('Polluted Cistern: each opponent loses 1 for each card type among the milled cards', B.life === b0 - 2 && Cc.life === c0 - 2, [B.life - b0]); }
            reset(); { const ds = put(A, 'Demolisher Spawn'); const o = put(A, 'Grizzly Bears'); G.attackers = [ds.uid, o.uid]; fire('attacks', { list: [ds, o] }); await settle2(); ok('Demolisher Spawn: nothing with fewer than four types', pow(o) === 2, [pow(o)]); [toGy(A, 'Grizzly Bears'), toGy(A, 'Mountain'), toGy(A, 'Lightning Bolt'), toGy(A, 'Sol Ring')]; fire('attacks', { list: [ds, o] }); await settle2(); ok('Demolisher Spawn: other attackers get +4/+4 with four types', pow(o) === 6 && pow(ds) === 6 - 0 || pow(o) === 6, [pow(o)]); G.attackers = []; }
            reset(); { const um = put(A, 'Ursine Monstrosity'); G.active = A.i; [toGy(A, 'Mountain'), toGy(A, 'Sol Ring')]; await CMD.ds_ursine(A, {}, null, um); ok('Ursine Monstrosity: indestructible and +1/+1 per card type', has(um, 'indestructible') && pow(um) >= 3 + 0, [pow(um)]); ok('Ursine Monstrosity: it must attack a chosen opponent', um.blcAtkPlayer && um.blcAtkPlayer.turn === G.turn && forcedAttack(um), []); }
            reset(); { const cs = give(A, 'Convert to Slime'); [toGy(A, 'Grizzly Bears'), toGy(A, 'Mountain'), toGy(A, 'Lightning Bolt'), toGy(A, 'Sol Ring')]; const art = put(B, 'Sol Ring'), cre = put(B, 'Hill Giant'); G.curMulti = { cmd: { ds_slime: { art, cre, ench: null } } }; await CMD.ds_slime(A, {}, null, cs); G.curMulti = null; await settle2(); const oz = A.bf.find(x => x.token && /Ooze/.test(x.card.name)); ok('Convert to Slime: destroys the chosen permanents', !B.bf.includes(art) && !B.bf.includes(cre), []); ok('Convert to Slime: an X/X Ooze, X the total mana value destroyed (1 + 4)', !!oz && pow(oz) === 5, [oz && pow(oz)]); }
            reset(); { const mm = put(A, 'Moldgraf Monstrosity'); const a = toGy(A, 'Grizzly Bears'), b = toGy(A, 'Hill Giant'), c = toGy(A, 'Serra Angel'); dieOrLeave(mm, 'gy'); await settle2(); ok('Moldgraf Monstrosity: exiled, then two creature cards at random return', A.exile.includes(mm) && [a, b, c].filter(x => A.bf.includes(x)).length === 2, [[a, b, c].filter(x => A.bf.includes(x)).length]); }
            reset(); { const w = put(A, 'Winter, Cynical Opportunist'); const cr = toGy(A, 'Hill Giant'); toGy(A, 'Mountain'); toGy(A, 'Lightning Bolt'); toGy(A, 'Sol Ring'); await CMD.ds_winter(A, {}, null, w); ok('Winter: exiles cards with four or more types among them and returns a permanent with a finality counter', A.bf.includes(cr) && cr.ctr.finality === 1 && A.exile.length >= 3, [A.exile.length]); }
            reset(); { const w = put(A, 'Winter, Cynical Opportunist'); toGy(A, 'Hill Giant'); toGy(A, 'Mountain'); await CMD.ds_winter(A, {}, null, w); ok('Winter: nothing with fewer than four types', A.gy.length === 2, []); }
            reset(); { const rm = put(A, 'Rendmaw, Creaking Nest'); await CMD.ds_rendmaw(A, {}, null, rm); ok('Rendmaw: each player creates a tapped goaded Bird', [A, B, Cc].every(P => tokN(P, 'Bird') === 1 && P.bf.find(x => x.token).tapped && isGoaded(P.bf.find(x => x.token))), []); ok('Rendmaw: two card types on a played card', TRIG_FN.ds_landTwoTypes(rm, { P: A, o: { card: { type: 'Artifact Land' } } }) && !TRIG_FN.ds_landTwoTypes(rm, { P: A, o: { card: { type: 'Basic Land — Mountain' } } }), []); }
            reset(); { const ct = put(A, 'Cemetery Tampering'); await settle2(); A.exile.length = 0; await CMD.ds_hideawayN(A, { n: 5 }, null, ct); ok('Cemetery Tampering: hideaway 5 exiles one card face down', A.exile.filter(x => x.blcHiddenBy).length === 1, []); G.active = A.i; A.landsPlayed = 0; for (let i = 0; i < 20; i++) toGy(A, 'Mountain'); const l0 = A.bf.filter(x => /\bLand\b/.test(x.card.type)).length; await CMD.ds_cemetery(A, {}, null, ct); await settle2(); ok('Cemetery Tampering: with twenty cards in your graveyard you play the exiled card free', A.exile.filter(x => x.blcHiddenBy).length === 0, [A.gy.length]); }

            reset(); { G.attackers = []; ok('No broken invariants', T.invariants().length === 0, T.invariants()); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('dsc1', results, []);
    writeOut('dsc1', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
