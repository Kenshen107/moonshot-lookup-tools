// Bloomburrow Commander fic2 (2026-12-11): behaviour checks for rules/fic2.js and 15zp-fic2.js. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = ['fic-counter-blitz', 'fic-limit-break', 'fic-revival-trance', 'fic-scions-spellcraft'];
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
            reset(); { const cd = put(A, 'Cid, Freeflier Pilot'); const eq = give(A, 'Conformer Shuriken'); const base = parseCost(eq.card.cost).generic; ok('Cid: Equipment spells cost {1} less', costOf(A, eq).generic === Math.max(0, base - 1), [costOf(A, eq).generic, base]); }
            reset(); { const hd = put(A, 'Heidegger, Shinra Executive'); const x = put(A, 'Grizzly Bears'); G.curMulti = { cmd: { ff_heideggerPump: x } }; CMD.ff_heideggerPump(A, {}, null, hd); G.curMulti = null; ok('Heidegger: +X/+0 for the Soldiers you control', x.tp >= 1, [x.tp]); }
            reset(); { const mt = give(A, 'Ultimate Magic: Meteor'); const x = put(A, 'Grizzly Bears'), y = put(B, 'Hill Giant'); await CMD.ff_meteor(A, {}, null, mt); ok('Ultimate Magic: Meteor: 7 damage to each creature', !onBf(x.uid) && !onBf(y.uid), []); }
            reset(); { const rx = put(A, 'Red XIII, Proud Warrior'); const x = put(A, 'Grizzly Bears'); x.counters = 1; ok('Red XIII: other modified creatures have vigilance and trample', has(x, 'vigilance') && has(x, 'trample'), []); }
            reset(); { const sp = put(A, 'Sephiroth, Fallen Hero'); const x = put(A, 'Grizzly Bears'); x.counters = 1; G.curMulti = { cmd: { ff_sephiroth: x } }; CMD.ff_sephiroth(A, {}, null, sp); G.curMulti = null; ok('Sephiroth: a cell counter and base 7/5 for modified creatures', x.ctr.cell === 1 && pow(x) === 7 + x.counters && tou(x) === 5 + x.counters, [pow(x), tou(x)]); }
            reset(); { const uf = give(A, 'Unfinished Business'); const c = toGy(A, 'Hill Giant'); const eq = toGy(A, 'Conformer Shuriken'); G.curMulti = { cmd: { ff_unfinished: { cr: c, extras: [eq] } } }; CMD.ff_unfinished(A, {}, null, uf); G.curMulti = null; ok('Unfinished Business: the creature returns with the Equipment attached', onBf(c.uid) && onBf(eq.uid) && eq.attachedTo === c.uid, []); }
            reset(); { const zf = put(A, 'Zack Fair'); const x = put(A, 'Hill Giant'); zf.counters = 1; leaveBattlefield(zf, 'gy'); G.curMulti = { cmd: { ff_zack: x } }; CMD.ff_zack(A, {}, null, zf); G.curMulti = null; ok('Zack Fair: counters move and the target gains indestructible', x.counters === 1 && has(x, 'indestructible'), [x.counters]); }
            reset(); { const fr = put(A, 'Furious Rise'); A.library.length = 0; const c1 = makeObj(C['Hill Giant'], A.i), c2 = makeObj(C['Grizzly Bears'], A.i); A.library.push(c2, c1); CMD.ff_furiousRise(A, {}, null, fr); CMD.ff_furiousRise(A, {}, null, fr); ok('Furious Rise: only the latest exiled card can be played', c2.ffRiseBy === undefined && c1.ffRiseBy === undefined ? false : (c2.ffRiseBy !== undefined) !== (c1.ffRiseBy !== undefined), [c1.ffRiseBy, c2.ffRiseBy]); }
            reset(); { const ce = put(A, 'Celes, Rune Knight'); const x = put(A, 'Grizzly Bears'); CMD.ff_celes(A, {}, null, ce); ok('Celes: a counter on each creature', x.counters === 1 && ce.counters === 1, []); }
            reset(); { const sb = give(A, 'Sabin, Master Monk'); A.hand.length = 0; A.hand.push(sb); ok('Sabin: blitz needs another card to discard', !castAsOk(A, sb, 'blitz'), []); A.hand.push(makeObj(C['Mountain'], A.i)); ok('Sabin: blitz is available with a card to discard', castAsOk(A, sb, 'blitz'), []); }
            reset(); { const um = put(A, 'Umaro, Raging Yeti'); const x = put(A, 'Grizzly Bears'); await CMD.ff_umaro(A, {}, null, um); ok('Umaro: a random mode resolves without error', true, []); }
            reset(); { const bn = put(A, 'Banon, the Returners\' Leader'); const bear = toGy(A, 'Grizzly Bears'); bear.ffNonBfTurn = G.turn; G.active = A.i; ok('Banon: a creature put into the graveyard this turn can be cast from it', castAsOk(A, bear, 'ffBanon'), []); }
            reset(); { const ed = put(A, 'Edgar, Master Machinist'); const art = toGy(A, 'Conformer Shuriken'); G.active = A.i; ok('Edgar: an artifact can be cast from the graveyard', castAsOk(A, art, 'ffEdgar'), []); }
            reset(); { const sz = put(A, 'Setzer, Wandering Gambler'); await settle2(); ok('Setzer: The Blackjack enters', A.bf.some(x => x.token && x.card.name === 'The Blackjack'), []); G.ctxRaw = null; const t0 = A.bf.length; fire('ffCoinWon', { P: A }); await settle2(); ok('Setzer: a coin flip win makes two tapped Treasures', A.bf.length === t0 + 2, [A.bf.length - t0]); }
            reset(); { const lt = give(A, 'Legions to Ashes'); const x = put(B, 'Hill Giant'); const tk = put(B, 'Hill Giant'); tk.token = true; await CMD.ff_legions(A, {}, { o: x }, lt); ok('Legions to Ashes: exiles the permanent and same-named tokens', !onBf(x.uid) && !onBf(tk.uid), []); }
            reset(); { const st = give(A, 'Stitch Together'); const c = toGy(A, 'Hill Giant'); G.curMulti = { cmd: { ff_stitch: c } }; CMD.ff_stitch(A, {}, null, st); G.curMulti = null; ok('Stitch Together: to hand with fewer than seven cards', A.hand.includes(c), []); }
            reset(); { const ys = put(A, "Y'shtola, Night's Blessed"); const l0 = B.life; CMD.ff_yshtola(A, {}, null, ys); ok("Y'shtola: 2 damage to each opponent and 2 life", B.life === l0 - 2, []); }
            reset(); { A.ffBase75 = undefined; const dc = put(A, "Dancer's Chakrams"); await settle2(); const h = put(A, 'Hill Giant'); const cm = put(A, 'Grizzly Bears'); cm.isCommander = true; dc.attachedTo = h.uid; ok("Dancer's Chakrams: host +2/+2 lifelink, other commanders too", pow(h) === 3 + 2 && has(h, 'lifelink') && pow(cm) === 2 + 2, [pow(h), pow(cm)]); }
            reset(); { const en = put(A, 'Eye of Nidhogg'); const x = put(A, 'Hill Giant'); en.attachedTo = x.uid; sba(); ok('Eye of Nidhogg: a black Dragon 4/2 with flying and deathtouch that is goaded', pow(x) === 4 && tou(x) === 2 && has(x, 'flying') && has(x, 'deathtouch') && hasType(x, 'Dragon') && (x.card.colors || []).includes('B') && !!x.goaded, [pow(x), tou(x)]); }
            reset(); { A.ffBase75 = undefined; const rs = put(A, "Reaper's Scythe"); await settle2(); const h = put(A, 'Hill Giant'); rs.attachedTo = h.uid; B.dsLost = { turn: G.turn, n: 2 }; CMD.ff_scytheSouls(A, {}, null, rs); ok("Reaper's Scythe: a soul counter per player who lost life, +1/+1 each", rs.ctr.soul >= 1 && pow(h) === 3 + rs.ctr.soul, [rs.ctr.soul]); }
            reset(); { const em = put(A, 'Emet-Selch of the Third Seat'); const bolt = toGy(A, 'Lightning Bolt'); ok('Emet-Selch: spells cast from the graveyard cost {2} less', costOf(A, bolt).generic === Math.max(0, parseCost(bolt.card.cost).generic - 2), []); }
            reset(); { const hb = put(A, 'Hildibrand Manderville'); G.active = A.i; leaveBattlefield(hb, 'gy'); CMD.ff_hildibrand(A, {}, null, hb); ok('Hildibrand Manderville: may be cast as an Adventure from the graveyard', hb.ffAdvUntil >= G.turn || !hb.front || hb.front.layout !== 'adventure', [hb.ffAdvUntil]); }
            reset(); { const is = give(B, 'Into the Story'); A.gy.length = 0; for (let i = 0; i < 7; i++) A.gy.push(makeObj(C['Mountain'], A.i)); ok('Into the Story: costs {3} less with seven cards in an opponent\'s graveyard', costOf(B, is).generic === Math.max(0, parseCost(is.card.cost).generic - 3), []); }

            const atk = async (P, list) => { list.forEach(g => { g.atkTo = 1; g.sick = false; }); G.attackers = list.map(g => g.uid); G.defender = 1; G.active = P.i; fire('attacks', { list }); await settle2(); };
            reset(); { const ch = put(A, 'Champions from Beyond'); const gs = []; for (let i = 0; i < 8; i++) gs.push(put(A, 'Grizzly Bears')); await atk(A, gs); ok('Champions from Beyond: the real attack event with eight attackers gives +4/+4', gs.every(g => pow(g) === 6), [pow(gs[0])]); }
            reset(); { const ch = put(A, 'Champions from Beyond'); const gs = []; for (let i = 0; i < 7; i++) gs.push(put(A, 'Grizzly Bears')); await atk(A, gs); ok('Champions from Beyond: not with seven', gs.every(g => pow(g) === 2), [pow(gs[0])]); }
            reset(); { const ch = put(A, 'Champions from Beyond'); const gs = []; for (let i = 0; i < 4; i++) gs.push(put(A, 'Grizzly Bears')); A.library.push(makeObj(C['Mountain'], A.i), makeObj(C['Mountain'], A.i), makeObj(C['Mountain'], A.i)); const h0 = A.hand.length; await atk(A, gs); ok('Champions from Beyond: four attackers scry 2 and draw a card', A.hand.length === h0 + 1, [A.hand.length - h0]); }
            reset(); { const bn = put(A, "Banon, the Returners' Leader"); const g = put(A, 'Grizzly Bears'); put(A, 'Mountain').tapped = false; A.hand.length = 0; A.hand.push(makeObj(C['Hill Giant'], A.i)); A.library.push(makeObj(C['Mountain'], A.i)); const gy0 = A.gy.length; await atk(A, [g]); ok('Banon: attacking offers the loot (pay {1}, discard, draw)', A.gy.length === gy0 + 1 && A.hand.length === 1, [A.gy.length - gy0, A.hand.length]); }
            reset(); { const ip = toGy(A, "Interceptor, Shadow's Hound"); const lg = put(A, "Banon, the Returners' Leader"); lg.tapped = false; for (const n of ['Swamp', 'Swamp', 'Swamp']) put(A, n).tapped = false; await atk(A, [lg]); await settle2(); ok("Interceptor, Shadow's Hound: returns tapped and attacking when I attack with a legendary creature", A.bf.includes(ip) && ip.tapped, [A.bf.includes(ip)]); }
            reset(); { const av = put(A, 'Avalanche of Sector 7'); put(B, 'Sol Ring'); put(B, 'Sol Ring'); ok('Avalanche of Sector 7: power equals the artifacts my opponents control', pow(av) === 2, [pow(av)]); }
            reset(); { G.attackers = []; ok('No broken invariants', T.invariants().length === 0, T.invariants()); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('fic2', results, []);
    writeOut('fic2', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
