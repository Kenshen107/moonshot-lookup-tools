// Bloomburrow Commander eoc1 (2026-12-11): behaviour checks for rules/eoc1.js and 15zp-eoc1.js. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = ['eoc-counter-intelligence'];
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
            const cast = async (P, n) => { const o = give(P, n); P.hand.includes(o) && await castSpell(P, o); await settle2(); return o; };
            const lands = (P, list) => list.map(n => { const o = put(P, n); o.tapped = false; return o; });
            reset(); { const i = put(A, 'Inspirit, Flagship Vessel'); const s = put(A, 'Sol Ring'); i.ctr.charge = 1; await CMD.ec_inspirit(A, {}, null, i); ok('Inspirit: two charge counters on another artifact', (s.ctr.charge || 0) === 2, [s.ctr]); s.ctr.charge = 0; i.ctr.charge = 7; ok('Inspirit: no hexproof for other artifacts below 8 counters', !has(s, 'hexproof') && !has(s, 'indestructible'), []); i.ctr.charge = 8; ok('Inspirit: other artifacts have hexproof and indestructible at 8+', has(s, 'hexproof') && has(s, 'indestructible'), []); }
            reset(); { const pp = put(A, 'Patrolling Peacemaker'); const s = put(A, 'Sol Ring'); s.ctr.charge = 2; fire('noop'); const x = put(A, 'Grizzly Bears'); const b = put(B, 'Hill Giant'); G.stack.push({ id: 9001, kind: 'trigger', o: b, P: B, target: { o: x }, effects: [], name: 'test' }); await settle2(); ok('Patrolling Peacemaker: an opponent targeting my permanent is a crime and I proliferate', (s.ctr.charge || 0) === 3, [s.ctr, pp.counters]); G.stack.length = 0; }
            reset(); { const pp = put(A, 'Patrolling Peacemaker'); const s = put(A, 'Sol Ring'); s.ctr.charge = 2; fire('noop'); const b = put(B, 'Hill Giant'); const c = put(B, 'Grizzly Bears'); G.stack.push({ id: 9002, kind: 'trigger', o: b, P: B, target: { o: c }, effects: [], name: 'test' }); await settle2(); ok('Patrolling Peacemaker: an opponent targeting their own permanent is no crime', (s.ctr.charge || 0) === 2, [s.ctr]); G.stack.length = 0; }
            reset(); { const u = put(A, 'Uthros Research Craft'); u.ctr.charge = 3; const s = give(A, 'Sol Ring'); const h0 = A.hand.length; fire('cast', { P: A, o: s }); await settle2(); ok('Uthros Research Craft: casting an artifact draws a card and adds a charge counter at 3+', A.hand.length === h0 + 1 && u.ctr.charge === 4, [A.hand.length - h0, u.ctr.charge]); }
            reset(); { const u = put(A, 'Uthros Research Craft'); u.ctr.charge = 2; const s = give(A, 'Sol Ring'); const h0 = A.hand.length; fire('cast', { P: A, o: s }); await settle2(); ok('Uthros Research Craft: nothing below 3 counters', A.hand.length === h0 && u.ctr.charge === 2, []); }
            reset(); { const ls = put(A, 'Long-Range Sensor'); const g = put(A, 'Hill Giant'); g.atkTo = 1; G.defender = 1; G.attackers = [g.uid]; fire('attacks', { list: [g] }); await settle2(); ok('Long-Range Sensor: a charge counter when I attack a player', ls.ctr.charge === 1, [ls.ctr]); ls.ctr.charge = 1; lands(A, ['Mountain', 'Mountain']); const a = Rx(ls).acts.find(z => z.cost.removeNamedN); ok('Long-Range Sensor: needs two charge counters', a && !canActivate(A, ls, a), []); ls.ctr.charge = 2; ok('Long-Range Sensor: can discover with two counters', a && !!canActivate(A, ls, a) && a.sorcery, []); }
            reset(); { const sa = put(A, 'Solar Array'); lands(A, ['Plains', 'Island', 'Swamp', 'Mountain']); const e = await cast(A, 'Etched Oracle'); ok('Etched Oracle: sunburst gives a +1/+1 counter for each color of mana spent', e.counters === 4 && A.bf.includes(e), [e.counters, e.colorsSpent]); }
            reset(); { const sa = put(A, 'Solar Array'); fire('tapped', { o: sa, mana: true }); lands(A, ['Plains', 'Island', 'Swamp', 'Mountain']); const e = await cast(A, 'Etched Oracle'); ok('Solar Array: the next artifact spell gains sunburst', e.counters === 8, [e.counters]); const e2 = await cast(A, 'Coretapper'); ok('Solar Array: only the next artifact spell', !(e2.sbN > 0), []); }
            reset(); { const la = put(A, 'Lux Artillery'); lands(A, ['Plains', 'Island', 'Swamp', 'Mountain']); const e = await cast(A, 'Etched Oracle'); ok('Lux Artillery: artifact creature spells gain sunburst', e.counters === 8, [e.counters]); const g = put(A, 'Hill Giant'); g.counters = 30; ok('Lux Artillery: thirty counters trigger the end-step blast', TRIG_FN.ec_thirtyCounters(la, {}), []); const l0 = B.life; CMD.ec_luxBlast(A, {}, null, la); ok('Lux Artillery: 10 damage to each opponent', B.life === l0 - 10, [B.life]); }
            reset(); { const gv = put(A, 'Gavel of the Righteous'); const h = put(A, 'Hill Giant'); gv.attachedTo = h.uid; gv.ctr.charge = 2; const p0 = pow(h); ok('Gavel: +1/+1 for each counter', pow(h) === 3 + 2, [pow(h), p0]); ok('Gavel: no double strike below four counters', !has(h, 'double strike'), []); gv.ctr.charge = 4; ok('Gavel: double strike at four counters', has(h, 'double strike') && pow(h) === 3 + 4, []); }
            reset(); { const gv = put(A, 'Gavel of the Righteous'); const h = put(A, 'Hill Giant'); gv.ctr.charge = 2; A.pool = []; A.bf.filter(x => /\bLand\b/.test(x.card.type)).forEach(x => { x.tapped = true; }); const okEq = await equip(A, gv, h); ok('Gavel: equip by removing a counter when no mana is available', okEq && gv.attachedTo === h.uid && gv.ctr.charge === 1, [gv.attachedTo, gv.ctr]); }
            reset(); { const gv = put(A, 'Gavel of the Righteous'); const h = put(A, 'Hill Giant'); gv.ctr.charge = 2; lands(A, ['Plains', 'Plains', 'Plains']); const okEq = await equip(A, gv, h); ok('Gavel: equip by paying {3} keeps the counters', okEq && gv.ctr.charge === 2, [gv.ctr]); }
            reset(); { const sk = put(A, 'Chrome Host Seedshark'); const sp = give(A, 'Opt'); G.ctxRaw = null; fire('cast', { P: A, o: sp }); await settle2(); const inc = A.bf.find(x => x.card.name === 'Incubator'); ok('Chrome Host Seedshark: incubates X for a noncreature spell', !!inc && inc.counters === 1, [inc && inc.counters]); }
            reset(); { const ds = put(A, 'Deepglow Skate'); const s = put(A, 'Sol Ring'); s.ctr.charge = 2; const g = put(A, 'Hill Giant'); g.counters = 3; const h = put(B, 'Hill Giant'); h.counters = -1; G.curMulti = { cmd: { ec_deepglow: [s, g, h] } }; await CMD.ec_deepglow(A, {}, null, ds); G.curMulti = null; ok('Deepglow Skate: doubles each kind of counter', s.ctr.charge === 4 && g.counters === 6 && h.counters === -2, [s.ctr.charge, g.counters, h.counters]); }
            reset(); { const s = put(A, 'Sol Ring'); s.ctr.charge = 2; const g = put(A, 'Hill Giant'); g.counters = 1; const rp = give(A, 'Ripples of Potential'); await CMD.ec_ripples(A, {}, null, rp); ok('Ripples of Potential: proliferates', s.ctr.charge === 3 && g.counters === 2, [s.ctr.charge, g.counters]); }
            reset(); { const tk = put(A, 'Tekuthal, Inquiry Dominus'); const s = put(A, 'Sol Ring'); s.ctr.charge = 2; await ecProliferate(A, tk); ok('Tekuthal: proliferate twice', s.ctr.charge === 4, [s.ctr.charge]); const tk2 = put(A, 'Tekuthal, Inquiry Dominus'); tk2.card = { ...tk2.card, name: 'Tekuthal, Inquiry Dominus' }; s.ctr.charge = 2; await ecProliferate(A, tk); ok('Tekuthal: two of them proliferate four times (each replaces the event once)', s.ctr.charge === 6, [s.ctr.charge]); }
            reset(); { const tk = put(A, 'Tekuthal, Inquiry Dominus'); const s = put(A, 'Sol Ring'); const a = Rx(tk).acts.find(z => z.cost.ecAmong); ok('Tekuthal: needs three counters to remove', a && !canActivate(A, tk, a), []); s.ctr.charge = 3; lands(A, ['Mountain']); A.life = 40; ok('Tekuthal: Phyrexian mana can be paid with life', a && !!canActivate(A, tk, a), []); await activate(A, tk, a); await settle2(); ok('Tekuthal: an indestructible counter, counters removed, 4 life paid', (tk.ctr.indestructible || 0) === 1 && (s.ctr.charge || 0) === 0 && A.life === 36, [tk.ctr, s.ctr, A.life]); }
            reset(); { const al = put(A, 'Alibou, Ancient Witness'); const pe = put(A, 'Patrolling Peacemaker'); const s = put(A, 'Sol Ring'); s.tapped = true; al.tapped = true; ok('Alibou: other artifact creatures have haste', has(pe, 'haste') && !has(al, 'haste'), []); const l0 = B.life; await CMD.ec_alibou(A, {}, { p: B }, al); ok('Alibou: deals damage equal to tapped artifacts', B.life === l0 - 2, [B.life]); }
            reset(); { const wp = give(A, 'Wake the Past'); const a1 = toGy(A, 'Sol Ring'), a2 = toGy(A, 'Coretapper'); const gb = toGy(A, 'Hill Giant'); CMD.ec_wake(A, {}, null, wp); ok('Wake the Past: artifact cards return with haste', A.bf.includes(a1) && A.bf.includes(a2) && A.gy.includes(gb) && has(a2, 'haste'), []); }
            reset(); { const cc = put(A, 'Crystalline Crawler'); cc.counters = 3; const pl = planPayment(A, parseCost('{1}{U}{B}')); ok('Crystalline Crawler: counters pay for mana of any color', !!pl && pl.filter(x => x.ecCrawler).length === 3, [pl && pl.length]); pl.forEach(x => tapSource(A, x)); ok('Crystalline Crawler: the counters are removed', cc.counters === 0, [cc.counters]); }
            reset(); { lands(A, ['Plains', 'Island', 'Swamp', 'Mountain', 'Forest']); const cc = await cast(A, 'Crystalline Crawler'); ok('Crystalline Crawler: converge counters for each color spent', A.bf.includes(cc) && cc.counters === 4, [cc.counters, cc.colorsSpent]); }
            reset(); { const dr = put(A, 'Darksteel Reactor'); dr.ctr.charge = 19; await settle2(); ok('Darksteel Reactor: nineteen counters are not enough', !G.over, []); dr.ctr.charge = 20; await settle2(); await settle2(); ok('Darksteel Reactor: twenty charge counters win the game', G.over, [G.over]); }
            reset(); { const lc = put(A, 'Lux Cannon'); const x = put(B, 'Hill Giant'); lc.ctr.charge = 3; lc.tapped = false; const a = Rx(lc).acts.find(z => z.cost.removeNamedN); ok('Lux Cannon: can destroy with three counters', a && !!canActivate(A, lc, a), []); await activate(A, lc, a, { o: x }); await settle2(); ok('Lux Cannon: destroys the target', !onBf(x.uid) && lc.ctr.charge === 0, [lc.ctr]); }
            reset(); { const tf = put(A, 'Titan Forge'); tf.ctr.charge = 3; tf.tapped = false; const a = Rx(tf).acts.find(z => z.cost.removeNamedN); await activate(A, tf, a); await settle2(); ok('Titan Forge: a 9/9 Golem', A.bf.some(x => x.token && pow(x) === 9 && tou(x) === 9), []); }
            reset(); { const gf = put(A, 'Golem Foundry'); gf.ctr.charge = 3; const a = Rx(gf).acts.find(z => z.cost.removeNamedN); await activate(A, gf, a); await settle2(); ok('Golem Foundry: a 3/3 Golem', A.bf.some(x => x.token && pow(x) === 3 && tou(x) === 3) && gf.ctr.charge === 0, []); }
            reset(); { const ct = put(A, 'Coretapper'); const s = put(A, 'Sol Ring'); const a = Rx(ct).acts.find(z => z.cost.sacSelf); await activate(A, ct, a, { o: s }); await settle2(); ok('Coretapper: sacrificed for two charge counters', !onBf(ct.uid) && s.ctr.charge === 2, [s.ctr]); }
            reset(); { const mg = put(A, 'The Mycosynth Gardens'); const s = put(A, 'Sol Ring'); G.curMulti = { cmd: { ec_gardens: s } }; CMD.ec_gardens(A, { x: 1 }, null, mg); G.curMulti = null; ok('The Mycosynth Gardens: becomes a copy of the artifact', mg.card.name === 'Sol Ring', [mg.card.name]); }
            reset(); { const eo = put(A, 'Etched Oracle'); eo.counters = 4; const h0 = A.hand.length; CMD.ec_oracle(A, {}, { p: A }, eo); ok('Etched Oracle: target player draws three cards', A.hand.length === h0 + 3, [A.hand.length - h0]); }

            reset(); { G.attackers = []; ok('No broken invariants', T.invariants().length === 0, T.invariants()); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('eoc1', results, []);
    writeOut('eoc1', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
