// Innistrad: Midnight Hunt Commander decks (MIC, 2026-12-27): behaviour checks for rules/mic1.js and 15zz-mic1.js. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = ['mic-coven-counters', 'mic-undead-unleashed'];
const NAMES = new Set(['Skullclamp', 'Prodigal Sorcerer', 'Grizzly Bears', 'Hill Giant', 'Serra Angel', 'Lightning Bolt', 'Divination', 'Sol Ring', 'Plains', 'Island', 'Swamp', 'Mountain', 'Forest', 'Llanowar Elves', 'Counterspell', 'Wind Drake', 'Shock', 'Giant Growth', 'Tyrox, Saurid Tyrant', 'Lignify', 'Hill Giant', 'Forest', 'Swamp']);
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
            const reset4 = () => { reset3(); G.players.forEach(P => { P.nkJace = 0; P.nkAkki = 0; P.cbCut = 0; P.cbMustAtk = 0; P.cbAkroan = 0; P.cbLeftTurn = 0; P.emblems = []; P.gy.length = 0; P.exile.length = 0; P.hand.length = 0; P.library.length = 0; for (let k = 0; k < 30; k++) P.library.push(makeObj(C['Mountain'], P.i)); P.life = 40; P.pool = []; P.bf.length = 0; }); G.initiative = null; G.cbQ = []; G.trigQ = []; G.ctxRaw = null; G.ctxObj = null; G.curMulti = null; G.attackers = []; G.blocks = {}; G.extraCombat = 0; permVer++; };
            const mana = (P, n, nm) => { for (let k = 0; k < n; k++) putQ(P, nm || 'Mountain'); };

            const tc = async (label, fn) => { try { await fn(); } catch (e) { out.push([label + ' threw: ' + e.message, false, String(e.stack).split('\n').slice(0, 4)]); } };
            const srcObj = P => makeObj({ name: 'Test source', type: 'Instant', text: '', id: 'test-src', cost: '', cmc: 0, colors: [] }, P.i);

            const tokN = (P, n) => { for (let k = 0; k < n; k++) otcMakeTok(P, otcTokCard('Zombie', 'Creature \u2014 Zombie', 2, 2, ['B'], '')); };

            const cm = (id, props) => Object.assign({ t: 'cmd', id }, props || {});
            const gyAdd = (P, n) => toGy(P, n);
            const lands = (P, n) => { for (let k = 0; k < n; k++) putQ(P, 'Plains'); };
            const runStackIfAny = async () => { for (let k = 0; k < 8 && G.stack.length; k++) { await runStack(); await settle2(); } };

            const sup = n => rulesFor(C[n]).support;
            const deckNames = decks.flatMap(d => []);
            await tc('decks', async () => {
                const bad = [...names].filter(n => C[n] && !/^(Plains|Island|Swamp|Mountain|Forest)$/.test(n) && sup(n) !== 'full');
                ok('every card of both decks reads as Automated (' + bad.length + ' not)', bad.length === 0, bad.slice(0, 8));
                ok('both decks are verified presets', ['mic_coven', 'mic_undead'].every(k => VERIFIED_DECKS.some(d => d.key === k)));
            });
            const kyler = n => Math.max(0, n);
            await tc('citadel and wolves', async () => {
                reset4(); const s = put(A, 'Citadel Siege'); s.word = 'Khans'; const bear = put(A, 'Grizzly Bears'); G.active = 0; fire('combat'); await settle2();
                ok('Citadel Siege (Khans): two +1/+1 counters on a creature at the beginning of your combat', bear.counters === 2, bear.counters);
                reset4(); const s2 = put(A, 'Citadel Siege'); s2.word = 'Dragons'; const hg = put(B, 'Hill Giant'); const bear2 = put(A, 'Grizzly Bears'); G.active = 1; fire('combat'); await settle2();
                ok('Citadel Siege (Dragons): taps a creature of the player whose turn it is', hg.tapped === true && bear2.tapped === false, [hg.tapped, bear2.tapped]);
                G.active = 0; hg.tapped = false; fire('combat'); await settle2(); ok('Citadel Siege (Dragons): nothing on your own turn', hg.tapped === false);
                reset4(); const s3 = put(A, 'Citadel Siege'); await run(A, Rx(s3).etb, null, s3); ok('Citadel Siege: a mode word is chosen when it enters', s3.word === 'Khans' || s3.word === 'Dragons', s3.word);
                reset4(); const kc = put(A, 'Kessig Cagebreakers'); toGy(A, 'Hill Giant'); toGy(A, 'Grizzly Bears'); toGy(A, 'Serra Angel'); toGy(A, 'Plains'); G.attackers = [kc.uid]; fire('attacks', { list: [kc] }); await settle2();
                const wolves = tok(A, 'Wolf'); ok('Kessig Cagebreakers: a tapped and attacking Wolf per creature card in the graveyard (3)', wolves.length === 3 && wolves.every(w => w.tapped && G.attackers.includes(w.uid)), [wolves.length]);
                ok('Kessig Cagebreakers: the Wolves are 2/2 green', wolves.every(w => pow(w) === 2 && tou(w) === 2 && (w.card.colors || []).includes('G')));
            });
            await tc('eater riders angel', async () => {
                reset4(); const e = put(A, 'Eater of Hope'); const act = actsOf(e).find(a => a.cost && a.cost.sacOthers === 2); ok('Eater of Hope: has the sacrifice-two ability', !!act);
                mana(A, 3, 'Swamp'); ok('Eater of Hope: cannot activate with fewer than two other creatures', !canActivate(A, e, act)); put(A, 'Grizzly Bears'); ok('Eater of Hope: one other creature is not enough', !canActivate(A, e, act));
                const b2 = put(A, 'Grizzly Bears'); const gt = put(B, 'Serra Angel'); ok('Eater of Hope: two other creatures is enough', !!canActivate(A, e, act));
                await run(A, act.effects, { o: gt }, e); ok('Eater of Hope: destroys the target creature', !onBf(gt.uid));
                reset4(); const rd = put(A, 'Riders of Gavony'); rd.chosenType = 'Zombie'; const hum = put(A, "Heron's Grace Champion"); const zom = put(B, 'Tomb Tyrant'); const gnt = put(B, 'Hill Giant');
                ok('Riders of Gavony: Humans have protection from creatures of the chosen type', protFrom(hum, zom) && !protFrom(hum, gnt));
                damage(hum, 3, zom); ok('Riders of Gavony: damage from a creature of the chosen type is prevented', hum.dmg === 0, hum.dmg); damage(hum, 2, gnt); ok('Riders of Gavony: other damage still hits', hum.dmg === 2, hum.dmg);
                const bear = put(A, 'Grizzly Bears'); ok('Riders of Gavony: non-Humans get no protection', !protFrom(bear, zom));
                reset4(); const z1 = put(A, 'Cleaver Skaab'), z2 = put(B, 'Tomb Tyrant'); toGy(A, 'Moorland Rescuer'); toGy(A, 'Hill Giant'); const an = put(A, "Angel of Glory's Rise"); await run(A, [cm('mi_angel')], null, an);
                ok("Angel of Glory's Rise: exiles every Zombie", !onBf(z1.uid) && !onBf(z2.uid) && A.exile.includes(z1) && B.exile.includes(z2));
                ok("Angel of Glory's Rise: returns each Human creature card from your graveyard, and only those", A.bf.some(x => x.card.name === 'Moorland Rescuer') && A.gy.some(x => x.card.name === 'Hill Giant'));
            });
            await tc('humans', async () => {
                reset4(); const ss = put(A, 'Somberwald Sage'); const m = Rx(ss).mana; ok('Somberwald Sage: taps for three mana of one color, creature spells only', !!m && m.n === 3 && m.onlyType === 'Creature', m);
                reset4(); put(A, 'Somberwald Sage'); put(A, 'Plains'); put(A, 'Plains'); const sa = give(A, 'Serra Angel'); ok('Somberwald Sage: with two Plains it pays for a five-mana creature', !!canCastNow(A, sa) && !!canPay(A, sa));
                reset4(); put(A, 'Somberwald Sage'); const dv = give(A, 'Divination'); ok('Somberwald Sage: its mana cannot cast a noncreature spell', !(canCastNow(A, dv) && canPay(A, dv)));
                reset4(); const hc = put(A, 'Moorland Rescuer'); const bear = put(A, 'Grizzly Bears'); const p0 = pow(hc); const src0 = put(A, "Heron's Grace Champion"); await settle2(); ok("Heron's Grace Champion: other Humans get +1/+1 and lifelink until end of turn", pow(hc) === p0 + 1 && has(hc, 'lifelink') && !has(bear, 'lifelink') && pow(src0) === 3 && !has(src0, 'lifelink') === false, [pow(hc), p0]);
                reset4(); const ky = put(A, 'Kyler, Sigardian Emissary'); const h2 = put(A, 'Moorland Rescuer'); const bear2 = put(A, 'Grizzly Bears'); await settle2(); ky.counters = 2; ok('Kyler: other Humans get +1/+1 for each counter on him', pow(h2) === 6 && pow(bear2) === 2 && pow(ky) === 4, [pow(h2), pow(bear2), pow(ky)]);
                await settle2(); const kc0 = ky.counters; const h3 = makeObj(C['Moorland Rescuer'], 0); A.hand.push(h3); putOntoBattlefield(A, h3, false); await settle2(); ok('Kyler: another Human entering gives him a +1/+1 counter', ky.counters === kc0 + 1, [kc0, ky.counters]);
                reset4(); const ab = put(A, 'Ainok Bond-Kin'); const gb = put(A, 'Grizzly Bears'); ok('Ainok Bond-Kin: a creature without a +1/+1 counter has no first strike', !has(gb, 'first strike')); gb.counters = 1; ok('Ainok Bond-Kin: a creature with a +1/+1 counter has first strike', has(gb, 'first strike'));
                const oa = actsOf(ab).find(a => a.sorcery); ok('Ainok Bond-Kin: outlast is a sorcery-speed tap ability', !!oa && oa.cost.tap !== false); await run(A, oa.effects, null, ab); ok('Ainok Bond-Kin: outlast puts a +1/+1 counter on it', ab.counters === 1, ab.counters);
                reset4(); const wp = put(A, 'Wall of Mourning'); put(B, 'Grizzly Bears'); await run(A, [cm('mi_wallEnter')], null, wp); ok('Wall of Mourning: exiles a card face down for each opponent', wp.miWall.length === 2 && wp.miWall.every(c => A.exile.includes(c)), wp.miWall.length);
                put(A, 'Grizzly Bears'); const h0 = A.hand.length; await run(A, [cm('mi_wallEnd')], null, wp); ok('Wall of Mourning: no card to hand without three different powers (0 and 2)', A.hand.length === h0);
                put(A, 'Serra Angel'); G.active = 0; fire('end'); await settle2(); ok('Wall of Mourning: coven at your end step puts an exiled card into your hand', A.hand.length === h0 + 1, [h0, A.hand.length]);
            });
            await tc('spells', async () => {
                reset4(); const b1 = put(A, 'Grizzly Bears'), b2 = put(A, 'Hill Giant'); const bu = give(A, 'Biogenic Upgrade'); pre('mi_biogenic', [{ o: b1, n: 2 }, { o: b2, n: 1 }]); await run(A, [cm('mi_biogenic')], null, bu); done();
                ok('Biogenic Upgrade: distributes three counters then doubles each target (2 and 1 become 4 and 2)', b1.counters === 4 && b2.counters === 2, [b1.counters, b2.counters]);
                reset4(); const b3 = put(A, 'Grizzly Bears'); b3.counters = 1; await run(A, [cm('mi_biogenic')], null, give(A, 'Biogenic Upgrade')); ok('Biogenic Upgrade: the existing counters are doubled too ((1+3) x 2)', b3.counters === 8, b3.counters);
                reset4(); const a1 = put(A, 'Grizzly Bears'), a2 = put(A, 'Hill Giant'), x1 = put(B, 'Grizzly Bears'), x2 = put(B, 'Hill Giant'), x3 = put(B, 'Serra Angel'); await run(A, [cm('mi_judgment')], null, give(A, 'Celestial Judgment'));
                ok('Celestial Judgment: one creature of each power survives (3 of 5), the computer keeps its own', allPerms().filter(isCreature).length === 3 && onBf(a1.uid) && onBf(a2.uid) && onBf(x3.uid), allPerms().filter(isCreature).map(x => x.card.name));
                reset4(); put(A, 'Grizzly Bears'); put(A, 'Hill Giant'); for (let k = 0; k < 5; k++) A.library.push(makeObj(C['Forest'], 0)); const ch = give(A, 'Celebrate the Harvest'); await run(A, [cm('mi_harvest')], null, ch);
                ok('Celebrate the Harvest: X basic lands onto the battlefield tapped (X = different powers = 2)', A.bf.filter(x => /\bLand\b/.test(x.card.type)).length === 2 && A.bf.filter(x => /\bLand\b/.test(x.card.type)).every(x => x.tapped), A.bf.map(x => x.card.name));
            });
            await tc('coven combat', async () => {
                reset4(); const pl = put(A, 'Stalwart Pathlighter'); const c1 = put(A, 'Grizzly Bears'), c2 = put(A, 'Grizzly Bears'); G.active = 0; fire('combat'); await settle2(); ok('Stalwart Pathlighter: no coven (powers 3 and 2), no indestructible', !has(c1, 'indestructible'));
                put(A, 'Serra Angel'); fire('combat'); await settle2(); ok('Stalwart Pathlighter: coven gives your creatures indestructible', has(c1, 'indestructible') && has(c2, 'indestructible') && has(pl, 'indestructible'));
                reset4(); const dw = put(A, 'Dawnhart Wardens'); const d1 = put(A, 'Grizzly Bears'), d2 = put(A, 'Hill Giant'); const p0 = pow(d1); G.active = 0; fire('combat'); await settle2(); ok('Dawnhart Wardens: below coven nothing happens', pow(d1) === p0);
                put(A, 'Serra Angel'); fire('combat'); await settle2(); ok('Dawnhart Wardens: coven gives your creatures +1/+0', pow(d1) === p0 + 1, [pow(d1), p0]);
                reset4(); const sv = put(A, "Sigarda's Vanguard"); const e1 = put(A, 'Grizzly Bears'), e2 = put(A, 'Grizzly Bears'), e3 = put(A, 'Hill Giant'); await run(A, [cm('mi_doubleStrike')], null, sv);
                const ds = [sv, e1, e2, e3].filter(x => has(x, 'double strike')); ok("Sigarda's Vanguard: one creature of each different power gains double strike", ds.length === new Set([sv, e1, e2, e3].map(pow)).size && new Set(ds.map(pow)).size === ds.length, ds.map(x => x.card.name));
                reset4(); const sz = put(A, 'Sigardian Zealot'); const z1 = put(A, 'Grizzly Bears'), z2 = put(A, 'Serra Angel'); const zp = pow(z1), sp = pow(sz); await run(A, [cm('mi_zealot')], null, sz); ok("Sigardian Zealot: chosen creatures get +X/+X (X = its power) and vigilance", pow(z1) === zp + sp && has(z1, 'vigilance') && pow(z2) === 4 + sp, [pow(z1), zp, sp]);
            });
            await tc('graveyard humans and curses', async () => {
                reset4(); const mr = put(A, 'Moorland Rescuer'); mr.tp = 0; leaveBattlefield; const g1 = toGy(A, 'Grizzly Bears'), g2 = toGy(A, 'Hill Giant'), g3 = toGy(A, 'Llanowar Elves'); A.gy.push(mr); pull(A.bf, mr); G.ctxRaw = { lki: { pow: 3 } };
                await run(A, [cm('mi_rescuer')], null, mr); const back = [g1, g2, g3].filter(x => A.bf.includes(x)); ok('Moorland Rescuer: returns creature cards with total power 3 or less', back.length >= 1 && back.reduce((a, x) => a + Number(x.card.power), 0) <= 3, back.map(x => x.card.name));
                ok('Moorland Rescuer: exiles itself', A.exile.includes(mr) && !A.gy.includes(mr)); G.ctxRaw = null;
                reset4(); const cf = put(A, 'Curse of Conformity'); cf.hostPlayer = 1; const an = put(B, 'Serra Angel'); const own = put(A, 'Serra Angel'); const ky = put(B, 'Kyler, Sigardian Emissary');
                ok('Curse of Conformity: nonlegendary creatures of the enchanted player are 3/3', pow(an) === 3 && tou(an) === 3, [pow(an), tou(an)]); ok('Curse of Conformity: they lose their creature types but stay creatures', !hasType(an, 'Angel') && hasType(an, 'Creature'));
                ok('Curse of Conformity: legendary creatures and your own creatures are unchanged', pow(ky) === 2 && pow(own) === 4 && hasType(own, 'Angel'), [pow(ky), pow(own)]);
                reset4(); const cw = put(A, 'Curse of Clinging Webs'); cw.hostPlayer = 1; const bc = put(B, 'Hill Giant'); dieOrLeave(bc, 'gy'); await settle2(); ok('Curse of Clinging Webs: the dying nontoken creature is exiled and you get a 1/2 Spider with reach', B.exile.includes(bc) && !B.gy.includes(bc) && tok(A, 'Spider').length === 1 && has(tok(A, 'Spider')[0], 'reach') && tou(tok(A, 'Spider')[0]) === 2, [B.exile.length, tok(A, 'Spider').length]);
                otcMakeTok(B, otcTokCard('Soldier', 'Token Creature \u2014 Soldier', 1, 1, ['W'], '')); const st = tok(B, 'Soldier')[0]; dieOrLeave(st, 'gy'); await settle2(); ok('Curse of Clinging Webs: a token dying does nothing', tok(A, 'Spider').length === 1);
                reset4(); const ku = put(A, 'Kurbis, Harvest Celebrant'); ku.counters = 3; const tg = put(A, 'Grizzly Bears'); tg.counters = 1; const plain = put(B, 'Hill Giant'); const ka = actsOf(ku).find(a => a.cost && a.cost.removeP1);
                const vt = validTargets(A, ka.effects[0], ku); ok('Kurbis: targets another creature with a +1/+1 counter only', vt.length === 1 && vt[0].o === tg, vt.map(x => x.o && x.o.card.name)); ok('Kurbis: counts mana spent for its counters', Rx(ku).etbCounters === 'spent');
                await run(A, ka.effects, { o: tg }, ku); damage(tg, 5, srcObj(B)); ok('Kurbis: all damage to the target this turn is prevented', tg.dmg === 0, tg.dmg);
            });
            await tc('zombie engine', async () => {
                reset4(); const rb = put(A, 'Havengul Runebinder'); const z0 = miZombie(A, false); await run(A, [cm('mi_runebinder')], null, rb); const zs = A.bf.filter(x => x.card.name === 'Zombie');
                ok('Havengul Runebinder: a 2/2 black Zombie, then a +1/+1 counter on each Zombie you control', zs.length === 2 && zs.every(z => z.counters === 1) && zs.every(z => pow(z) === 3), zs.map(z => z.counters));
                const ra = actsOf(rb).find(a => a.scExileCreature); ok('Havengul Runebinder: exiling a creature card from your graveyard is a cost', !!ra && ra.cost.tap !== false);
                reset4(); A.library.length = 0; B.library.length = 0; ['Plains', 'Plains', 'Hill Giant'].forEach(n => A.library.push(makeObj(C[n], 0))); ['Plains', 'Plains', 'Serra Angel'].forEach(n => B.library.push(makeObj(C[n], 1))); const sg = put(A, 'Stitcher Geralf'); await run(A, [cm('mi_geralf')], null, sg);
                const zt = A.bf.find(x => x.token && x.card.name === 'Zombie'); ok('Stitcher Geralf: each player mills three, exiles up to two creature cards, X/X blue Zombie where X is their total power', !!zt && pow(zt) === 7 && tou(zt) === 7 && (zt.card.colors || []).includes('U') && A.exile.length === 1 && B.exile.length === 1 && A.library.length === 0, [zt && pow(zt), A.exile.length, B.exile.length]);
                reset4(); const al = put(A, 'Undead Alchemist'); const zb = put(A, 'Cleaver Skaab'); const fb = put(A, 'Grizzly Bears'); const ev = [[zb, B, 3], [fb, B, 2]]; const lib0 = B.library.length; miZombieMill(ev);
                ok('Undead Alchemist: a Zombie\'s combat damage to a player becomes milling (other creatures still hit)', ev.length === 1 && ev[0][0] === fb && B.library.length === lib0 - 3 && B.gy.length === 3, [ev.length, B.library.length, B.gy.length]);
                reset4(); const al2 = put(A, 'Undead Alchemist'); const zk = put(A, 'Cleaver Skaab'); zk.sick = false; B.library.length = 0; for (let k = 0; k < 6; k++) B.library.push(makeObj(C['Plains'], 1)); B.life = 20; G.active = 0; G.attackers = []; G.blocks = {}; G.defender = 1; zk.atkTo = 1; await declareAttackers(A, [zk]); await settle2(); fixMenace(); combatDamage(A); await settle2(); sba();
                ok('Undead Alchemist: in a real combat the defending player mills instead of losing life', B.life === 20 && B.gy.length === 2, [B.life, B.gy.length]);
                reset4(); const al3 = put(A, 'Undead Alchemist'); B.library.length = 0; B.library.push(makeObj(C['Plains'], 1)); B.library.push(makeObj(C['Hill Giant'], 1)); doMill(B, 2); await settle2(); ok('Undead Alchemist: a creature card milled from an opponent\'s library is exiled and makes a 2/2 Zombie', B.exile.some(x => x.card.name === 'Hill Giant') && tok(A, 'Zombie').length === 1 && B.gy.some(x => x.card.name === 'Plains'), [B.exile.length, tok(A, 'Zombie').length]);
                reset4(); const rf = put(A, 'Ruthless Deathfang'); const sf = put(A, 'Grizzly Bears'); const fo = put(B, 'Hill Giant'); fire('sacrificed', { o: sf }); dieOrLeave(sf, 'gy'); await settle2(); ok('Ruthless Deathfang: when you sacrifice a creature the opponent sacrifices one', !onBf(fo.uid), B.bf.length);
                reset4(); const rr = put(A, 'Ruthless Deathfang'); const sf2 = put(B, 'Grizzly Bears'); const fo2 = put(A, 'Hill Giant'); fire('sacrificed', { o: sf2 }); await settle2(); ok('Ruthless Deathfang: an opponent\'s sacrifice does not trigger it', onBf(fo2.uid));
            });
            await tc('x spells', async () => {
                reset4(); const c1 = toGy(A, 'Hill Giant'), c2 = toGy(A, 'Serra Angel'); toGy(A, 'Plains'); const hr = give(A, 'Hour of Eternity'); hr.xVal = 2; pre('mi_hour', [c1, c2]); await run(A, [cm('mi_hour', { n: 97 })], null, hr); done();
                const cp = A.bf.filter(x => x.token); ok('Hour of Eternity: two 4/4 black Zombie token copies, the cards exiled', cp.length === 2 && cp.every(x => pow(x) === 4 && tou(x) === 4 && (x.card.colors || []).join('') === 'B' && hasType(x, 'Zombie') && !hasType(x, 'Angel')) && A.exile.includes(c1) && A.exile.includes(c2), cp.map(x => x.card.name));
                ok('Hour of Eternity: copies keep the original names', cp.some(x => x.card.name === 'Hill Giant') && cp.some(x => x.card.name === 'Serra Angel'));
                reset4(); toGy(A, 'Hill Giant'); const hr2 = give(A, 'Hour of Eternity'); ok('Hour of Eternity: X cannot exceed the creature cards in your graveyard', maxX(A, hr2) <= 1, maxX(A, hr2));
                reset4(); A.isAI = true; const ds = give(A, 'Dark Salvation'); ds.xVal = 3; const tg = put(B, 'Hill Giant'); pre('mi_salvation', { p: 0, c: tg }); await run(A, [cm('mi_salvation', { n: 97 })], null, ds); done(); sba(); await settle2();
                ok('Dark Salvation: the player makes X Zombies, then the creature gets -1/-1 for each Zombie they control (3)', tok(A, 'Zombie').length === 3 && !onBf(tg.uid), [tok(A, 'Zombie').length, onBf(tg.uid)]);
                reset4(); tokN(A, 2); const lb = give(A, 'Empty the Laboratory'); lb.xVal = 2; A.library.length = 0; ['Plains', 'Cleaver Skaab', 'Plains', 'Tomb Tyrant', 'Island'].forEach(n => A.library.push(makeObj(C[n], 0))); A.library.reverse(); await run(A, [cm('mi_laboratory', { n: 97 })], null, lb);
                ok('Empty the Laboratory: sacrifices X Zombies then puts that many Zombie cards from the library onto the battlefield, the rest on the bottom', A.bf.filter(x => !x.token).map(x => x.card.name).sort().join() === 'Cleaver Skaab,Tomb Tyrant' && A.bf.filter(x => x.token).length === 0 && A.library.length === 3, [A.bf.map(x => x.card.name), A.library.length]);
            });
            await tc('costs', async () => {
                reset4(); const cs = give(A, 'Cleaver Skaab'); ok('Rooftop Storm: without it a Zombie costs mana', !(canCastNow(A, cs) && canPay(A, cs))); put(A, 'Rooftop Storm'); ok('Rooftop Storm: Zombie creature spells can be cast for {0}', !!canCastNow(A, cs) && !!canPay(A, cs)); const nz = give(A, 'Serra Angel'); ok('Rooftop Storm: other creature spells still cost mana', !(canCastNow(A, nz) && canPay(A, nz)));
                await castSpell(A, cs); await settle2(); ok('Rooftop Storm: the Zombie is cast with no mana', A.bf.some(x => x.card.name === 'Cleaver Skaab'), A.bf.map(x => x.card.name));
                reset4(); const gx = give(A, 'Gorex, the Tombshell'); toGy(A, 'Hill Giant'); toGy(A, 'Serra Angel'); toGy(A, 'Grizzly Bears'); mana(A, 3, 'Swamp'); ok('Gorex: with three creature cards in the graveyard it can be cast with three lands', !!canCastNow(A, gx) && !!canPay(A, gx)); toGy(A, 'Hill Giant'); A.gy.length = 0; ok('Gorex: with nothing in the graveyard three lands are not enough', !canPay(A, gx)); toGy(A, 'Hill Giant'); toGy(A, 'Serra Angel'); toGy(A, 'Grizzly Bears'); const full = totalCost(A, gx).generic; gx.miGorexN = 3; ok('Gorex: costs {2} less for each card exiled', totalCost(A, gx).generic === full - 6, [full, totalCost(A, gx).generic]); gx.miGorexN = undefined;
                reset4(); const g2 = put(A, 'Gorex, the Tombshell'); const c1 = makeObj(C['Hill Giant'], 0), c2 = makeObj(C['Serra Angel'], 0); A.exile.push(c1, c2); g2.miExiledList = [c1, c2]; G.attackers = [g2.uid]; fire('attacks', { list: [g2] }); await settle2(); ok('Gorex: attacking puts a random card exiled with it into your hand', A.hand.length === 1 && A.exile.length === 1 && g2.miExiledList.length === 1, [A.hand.length, A.exile.length]);
                const g3 = g2; dieOrLeave(g3, 'gy'); await settle2(); ok('Gorex: dying returns another one', A.hand.length === 2 && A.exile.length === 0, [A.hand.length, A.exile.length]);
            });
            await tc('sacrifice and recursion', async () => {
                reset4(); const cl = put(A, 'Cleaver Skaab'); const tz = put(A, 'Tomb Tyrant'); mana(A, 3, 'Swamp'); const ca = actsOf(cl).find(a => a.miCopySac); ok('Cleaver Skaab: has its sacrifice-a-Zombie copy ability', !!ca && ca.cost.sacPerm === 'another Zombie');
                await activate(A, cl, ca); await settle2(); await runStackIfAny(); ok('Cleaver Skaab: sacrifices another Zombie and makes two token copies of it', !onBf(tz.uid) && tok(A, 'Tomb Tyrant').length === 2, [tok(A, 'Tomb Tyrant').length]);
                reset4(); const cu = put(A, 'Curse of Unbinding'); cu.hostPlayer = 1; B.library.length = 0; ['Hill Giant', 'Island', 'Plains'].forEach(n => B.library.push(makeObj(C[n], 1))); await run(A, [cm('mi_unbinding')], null, cu);
                ok('Curse of Unbinding: you get the first creature revealed, the rest go to their graveyard', A.bf.some(x => x.card.name === 'Hill Giant') && B.gy.length === 2 && B.library.length === 0, [A.bf.length, B.gy.length]);
                reset4(); const cr = put(A, 'Curse of the Restless Dead'); cr.hostPlayer = 1; const land = makeObj(C['Plains'], 1); B.hand.push(land); putOntoBattlefield(B, land, false); await settle2(); const zt = tok(A, 'Zombie')[0];
                ok('Curse of the Restless Dead: a land the enchanted player controls entering gives you a 2/2 Zombie with decayed', !!zt && has(zt, 'decayed') && tok(A, 'Zombie').length === 1, tok(A, 'Zombie').length);
                reset4(); const gh = give(A, "Ghouls' Night Out"); const x1 = toGy(A, 'Hill Giant'), x2 = toGy(B, 'Serra Angel'), x3 = toGy(A3, 'Grizzly Bears'); await run(A, [cm('mi_ghouls')], null, gh);
                ok("Ghouls' Night Out: a creature card from each graveyard enters under your control as black Zombies with decayed", [x1, x2, x3].every(x => A.bf.includes(x) && hasType(x, 'Zombie') && has(x, 'decayed') && (x.card.colors || []).includes('B')), [x1, x2, x3].map(x => A.bf.includes(x)));
                ok("Ghouls' Night Out: they keep their other colors and types", hasType(x2, 'Angel') && (x2.card.colors || []).includes('W'));
                leaveBattlefield(x2, 'gy'); ok("Ghouls' Night Out: the changes end when it leaves the battlefield", !(x2.card.colors || []).includes('B') && !hasType(x2, 'Zombie') && !x2.miDecayed, [x2.card.colors]);
                reset4(); const gc = put(A, 'Prowling Geistcatcher'); fire('enters', { o: gc }); const ob = put(A, 'Grizzly Bears'); fire('sacrificed', { o: ob }); dieOrLeave(ob, 'gy'); await settle2(); ok('Prowling Geistcatcher: a sacrificed creature is exiled with it', A.exile.includes(ob) && gc.miGeist.includes(ob), [A.exile.length]);
                otcMakeTok(A, otcTokCard('Zombie', 'Token Creature \u2014 Zombie', 2, 2, ['B'], '')); const tk = tok(A, 'Zombie')[0]; fire('sacrificed', { o: tk }); dieOrLeave(tk, 'gy'); await settle2(); ok('Prowling Geistcatcher: a sacrificed token gives it a +1/+1 counter', gc.counters === 1, gc.counters);
                dieOrLeave(gc, 'gy'); await settle2(); ok('Prowling Geistcatcher: leaving the battlefield returns the exiled cards under your control', A.bf.some(x => x.card.name === 'Grizzly Bears'), A.bf.map(x => x.card.name));
                reset4(); const rot = put(A, 'Ravenous Rotbelly'); tokN(A, 2); put(B, 'Hill Giant'); put(B, 'Serra Angel'); put(B, 'Grizzly Bears'); await run(A, [cm('mi_rotbelly')], null, rot);
                ok('Ravenous Rotbelly: sacrificing Zombies makes each opponent sacrifice that many creatures', tok(A, 'Zombie').length === 0 && B.bf.filter(isCreature).length === 1, [tok(A, 'Zombie').length, B.bf.filter(isCreature).length]);
            });
            await tc('tyrant wilhelt hordewing shadow', async () => {
                reset4(); const tt = put(A, 'Tomb Tyrant'); const ta = actsOf(tt).find(a => a.miTyrant); mana(A, 3, 'Swamp'); ok('Tomb Tyrant: has the sacrifice ability', !!ta && ta.cost.sacCreature);
                toGy(A, 'Cleaver Skaab'); toGy(A, 'Hordewing Skaab'); ok('Tomb Tyrant: not with fewer than three Zombie creature cards in the graveyard', !canActivate(A, tt, ta)); toGy(A, 'Undead Alchemist'); G.active = 1; ok('Tomb Tyrant: only during your turn', !canActivate(A, tt, ta)); G.active = 0; ok('Tomb Tyrant: with three Zombie cards on your turn', !!canActivate(A, tt, ta));
                const fod = put(A, 'Grizzly Bears'); await activate(A, tt, ta); await settle2(); await runStackIfAny(); ok('Tomb Tyrant: sacrifices a creature and returns a random Zombie card', A.gy.some(x => x.card.name === 'Grizzly Bears') && A.bf.filter(x => ['Cleaver Skaab', 'Hordewing Skaab', 'Undead Alchemist'].includes(x.card.name)).length === 1, A.bf.map(x => x.card.name));
                ok('Tomb Tyrant: other Zombies get +1/+1', pow(A.bf.find(x => ['Cleaver Skaab', 'Hordewing Skaab', 'Undead Alchemist'].includes(x.card.name))) >= 3);
                reset4(); const wh = put(A, 'Wilhelt, the Rotcleaver'); const zd = put(A, 'Cleaver Skaab'); dieOrLeave(zd, 'gy'); await settle2(); const nt = tok(A, 'Zombie'); ok('Wilhelt: another Zombie dying makes a 2/2 Zombie with decayed', nt.length === 1 && has(nt[0], 'decayed'), nt.length);
                dieOrLeave(nt[0], 'gy'); await settle2(); ok('Wilhelt: a decayed Zombie dying makes nothing', tok(A, 'Zombie').length === 0, tok(A, 'Zombie').length);
                reset4(); const wh2 = put(A, 'Wilhelt, the Rotcleaver'); otcMakeTok(A, otcTokCard('Zombie', 'Token Creature \u2014 Zombie', 2, 2, ['B'], '')); A.library.push(makeObj(C['Plains'], 0)); const h0 = A.hand.length; G.active = 0; fire('end'); await settle2(); ok('Wilhelt: at your end step you may sacrifice a Zombie to draw a card (its own trigger then makes a decayed one)', A.hand.length === h0 + 1 && tok(A, 'Zombie').every(x => has(x, 'decayed')) && tok(A, 'Zombie').length === 1, [tok(A, 'Zombie').length, A.hand.length - h0]);
                reset4(); const hw = put(A, 'Hordewing Skaab'); const zk = put(A, 'Cleaver Skaab'); A.library.push(makeObj(C['Plains'], 0)); give(A, 'Hill Giant'); const h1 = A.hand.length, gy1 = A.gy.length; G.inCombatDamage = true; G.combatDmgStep = 5; damage(B, 2, zk); G.inCombatDamage = false; fire('hitPlayer', { src: zk, n: 2, hit: [B], step: 5 }); await settle2();
                ok('Hordewing Skaab: Zombies hitting an opponent draw a card then discard a card', A.hand.length === h1 && A.gy.length === gy1 + 1, [A.hand.length - h1, A.gy.length - gy1]);
                ok('Hordewing Skaab: other Zombies have flying', has(zk, 'flying'));
                reset4(); const sk = put(A, 'Shadow Kin'); A.library.length = 0; B.library.length = 0; ['Plains', 'Plains', 'Serra Angel'].forEach(n => A.library.push(makeObj(C[n], 0))); ['Plains', 'Plains', 'Plains'].forEach(n => B.library.push(makeObj(C[n], 1))); await run(A, [cm('mi_shadowKin')], null, sk);
                ok('Shadow Kin: becomes a copy of the exiled creature card and keeps its ability', sk.card.name === 'Serra Angel' && A.exile.some(x => x.card.name === 'Serra Angel') && (Rx(sk).trig || []).some(t => t.ev === 'upkeep'), [sk.card.name]);
                leaveBattlefield(sk, 'gy'); ok('Shadow Kin: goes back to being Shadow Kin when it leaves', sk.card.name === 'Shadow Kin', sk.card.name);
            });

                } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('mic1', results, []);
    writeOut('mic1', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
