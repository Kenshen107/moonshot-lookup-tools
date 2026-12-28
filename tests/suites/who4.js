// Doctor Who deck Timey-Wimey (WHO, 2026-12-26): behaviour checks for rules/who4.js and 15zz-who4.js. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = ['who-timey-wimey'];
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
            const tokOf = (P, n) => P.bf.filter(x => x.token && x.card.name === n);
            const revive = () => { G.players.forEach(P => { P.out = false; P.drewEmpty = false; if (P.life <= 0) P.life = 40; }); G.over = false; G.whoNoLife = 0; G.whoNoWinLose = 0; };
            await tc('tenthRose', async () => {
                reset4(); const td = putQ(A, 'The Tenth Doctor'); const bolt = makeObj(C['Lightning Bolt'], A.i); A.library.length = 0; A.library.push(makeObj(C['Plains'], A.i), bolt, makeObj(C['Plains'], A.i)); const g = putQ(A, 'Grizzly Bears');
                fire('attacks', { list: [g] }); await settle2(); ok('The Tenth Doctor: exiles until a nonland, three time counters, gains suspend', A.exile.includes(bolt) && bolt.ctr.time === 3 && bolt.suspended === true && A.exile.some(x => x.card.name === 'Plains'), [bolt.ctr, A.exile.map(x => x.card.name)]);
                const b2 = makeObj(C['Lightning Bolt'], A.i); A.library.push(b2); fire('attacks', { list: [g] }); await settle2(); ok('...only once per combat', A.library.includes(b2) && !A.exile.includes(b2));
                const s0 = bolt.ctr.time; await run(A, [cmd('who_timeTravel3')], null, td); ok('{7}: time travel three times (computer removes a counter from the suspended card each time, or casts it)', bolt.ctr.time < s0 || !A.exile.includes(bolt), [bolt.ctr.time]);
                reset4(); const rose = putQ(A, 'Rose Tyler'); const p0 = pow(rose); rose.ctr.time = 3; permVer++; ok('Rose Tyler: +1/+1 for each time counter on her', pow(rose) === p0 + 3, [p0, pow(rose)]);
                const sc = makeObj(C['Grizzly Bears'], A.i); whoSuspendExile(A, sc, 2, null); const sol = putQ(A, 'Sol Ring'); sol.ctr.time = 1; rose.ctr.time = 0; await run(A, [cmd('who_roseAttack')], null, rose); ok('Rose Tyler attacks: a time counter for each suspended card and each other permanent with a time counter (2)', rose.ctr.time === 2, rose.ctr.time);
            });
            await tc('everybody', async () => {
                reset4(); const ev = give(A, 'Everybody Lives!'); const g = putQ(B, 'Hill Giant'); await run(A, [cmd('who_everybodyLives')], null, ev);
                ok('Everybody Lives!: creatures gain hexproof and indestructible', has(g, 'hexproof') && has(g, 'indestructible'));
                const l0 = B.life; B.life -= 7; ok('...players can\'t lose life', B.life === l0, B.life); ok('...players have hexproof', B.hexTurn === G.turn);
                endGame(0, 'test'); ok('...and nobody can win or lose the game this turn', !G.over); revive();
                G.turn += 1; const l1 = B.life; B.life -= 3; ok('next turn life can be lost again', B.life === l1 - 3); G.turn -= 1;
            });
            await tc('dust', async () => {
                reset4(); const ed = give(A, 'Everything Comes to Dust'); const keep = putQ(A, 'Hill Giant'); keep.card = { ...keep.card, type: 'Creature \u2014 Giant' }; const conv = putQ(A, 'Grizzly Bears'); conv.card = { ...conv.card, type: 'Creature \u2014 Giant' }; ed.whoConvoked = [conv];
                const other = putQ(B, 'Serra Angel'); const art = putQ(B, 'Sol Ring'); await run(A, [cmd('who_comesToDust')], null, ed);
                ok('Everything Comes to Dust: creatures sharing a type with a convoking creature stay; other creatures and all artifacts are exiled', A.bf.includes(keep) && A.bf.includes(conv) && !B.bf.includes(other) && !B.bf.includes(art), [A.bf.map(x => x.card.name), B.bf.map(x => x.card.name)]);
            });
            await tc('pandorica', async () => {
                reset4(); const pd = putQ(A, 'The Pandorica'); pd.tapped = true; const v = putQ(B, 'Serra Angel'); v.tapped = true; await run(A, [cmd('who_pandorica', { target: 'perm', filter: 'nonland', good: false })], { o: v }, pd);
                ok('The Pandorica: untaps the permanent and phases it out', (B.phased || []).includes(v) && !v.tapped, [(B.phased || []).length]);
                pd.tapped = true; phaseInAll(B); ok('...it can\'t phase in while the Pandorica remains tapped', (B.phased || []).includes(v));
                pd.tapped = false; sba(); await settle2(); ok('...when the Pandorica untaps, it phases in', B.bf.includes(v), [B.bf.includes(v)]);
            });
            await tc('wedding', async () => {
                reset4(); const wr = give(A, 'The Wedding of River Song'); A.library.push(...Array.from({ length: 4 }, () => makeObj(C['Plains'], A.i))); const c1 = makeObj(C['Grizzly Bears'], A.i); A.hand.push(c1); const c2 = makeObj(C['Hill Giant'], B.i); B.hand.push(c2);
                await run(A, [cmd('who_wedding')], null, wr); ok('The Wedding of River Song: you and an opponent exile a nonland card with time counters equal to its mana value', A.exile.some(x => x.suspended) && B.exile.some(x => x.suspended && x.ctr.time === (x.card.cmc || 0)), [A.exile.length, B.exile.length]);
                const sus = A.exile.find(x => x.suspended); ok('...cards that lack suspend gain it', !!sus && sus.suspended === true);
            });
            await tc('adipose', async () => {
                reset4(); const ao = putQ(A, 'Adipose Offspring'); await run(A, [cmd('who_adipose')], null, ao); ok('Adipose Offspring: one 2/2 white Alien token without emerge', tokOf(A, 'Alien').length === 1);
                reset4(); const ao2 = putQ(A, 'Adipose Offspring'); const sac = makeObj(C['Serra Angel'], A.i); sac.whoLkiTou = 4; ao2.altCast = true; ao2.p3Sac = sac; await run(A, [cmd('who_adipose')], null, ao2); ok('...with emerge: X tokens, X the sacrificed creature\'s toughness (4)', tokOf(A, 'Alien').length === 4, tokOf(A, 'Alien').length);
            });
            await tc('crackGirl', async () => {
                reset4(); const cr = putQ(A, 'Crack in Time'); const v = putQ(B, 'Serra Angel'); await run(A, Rx(cr).etb, null, cr); ok('Crack in Time: exiles a creature an opponent controls until it leaves', !B.bf.includes(v) && B.exile.includes(v) && v.exiledBy === cr.uid, [B.exile.length]);
                ok('...and again at the beginning of your first main phase', (Rx(cr).trig || []).some(t => t.ev === 'main1'));
                reset4(); const gf = putQ(A, 'The Girl in the Fireplace'); await run(A, [cmd('who_girl1')], null, gf); const hn = tokOf(A, 'Human Noble')[0]; ok('The Girl in the Fireplace I: a 1/1 Human Noble with vanishing 3', !!hn && (hn.ctr.time === 3 || /Vanishing/.test(hn.card.text)), hn && [hn.ctr, hn.card.text]);
                const rs = putQ(A, 'Rose Tyler'); await run(A, [cmd('who_girl3')], null, gf); rs.ctr.time = 0; const sc = makeObj(C['Grizzly Bears'], A.i); whoSuspendExile(A, sc, 2, null); const t0 = sc.ctr.time; fire('hitPlayer', { src: rs, n: 2, hit: [B] }); await settle2(); ok('III: whenever a creature you control deals combat damage to a player, time travel', sc.ctr.time === t0 - 1 || !A.exile.includes(sc), [sc.ctr.time]);
            });
            await tc('copiesTokens', async () => {
                reset4(); const nc = give(A, 'Nanogene Conversion'); const mine = putQ(A, 'Serra Angel'); const o1 = putQ(B, 'Hill Giant'); await run(A, Rx(nc).spell, { o: mine }, nc); ok('Nanogene Conversion: each other creature becomes a copy until end of turn', o1.card.name === 'Serra Angel' && pow(o1) === 4, [o1.card.name]);
                reset4(); const el = putQ(A, 'The Eleventh Hour'); await run(A, [cmd('who_eleventh2')], null, el); ok('The Eleventh Hour II: a Food and a Human token', A.bf.some(x => x.token && /Food/.test(x.card.name)) && tokOf(A, 'Human').length === 1);
                const tgt = putQ(B, 'Serra Angel'); await run(A, [cmd('who_eleventh3', { target: 'perm', filter: 'creature', good: true })], { o: tgt }, el); const pz = A.bf.find(x => x.card.name === 'Prisoner Zero'); ok('III: a copy that is a legendary Alien named Prisoner Zero', !!pz && /Legendary/.test(pz.card.type) && /Alien/.test(pz.card.type), pz && pz.card.type);
                const doc = give(A, 'The Fourth Doctor' in C ? 'The Fourth Doctor' : 'The Ninth Doctor'); const c0 = costOf(A, doc).generic + costOf(A, doc).U + costOf(A, doc).W + costOf(A, doc).B + costOf(A, doc).R + costOf(A, doc).G;
                const human = tokOf(A, 'Human')[0]; ok('the Human token reduces Doctor spells by {1}', !!human && Rx(human).reducer && Rx(human).reducer.what === 'Doctor');
            });
            await tc('donnaAmy', async () => {
                reset4(); const dn = putQ(A, 'Donna Noble'); const bud = putQ(A, 'Grizzly Bears'); await run(A, [cmd('who_soulbondPick', { who: dn.uid })], null, dn); ok('Donna Noble: soulbond pairs her with another creature', dn.whoPair === bud.uid && bud.whoPair === dn.uid, [dn.whoPair, bud.whoPair]);
                const l0 = B.life, cl0 = Cc.life; damage(bud, 2, putQ(B, 'Hill Giant')); await settle2(); ok('...damage to a paired creature is dealt to an opponent too', (l0 - B.life === 2) !== (cl0 - Cc.life === 2), [l0 - B.life, cl0 - Cc.life]);
                bud.card = { ...bud.card, type: 'Artifact' }; sba(); ok('...the pair ends when one stops being a creature', dn.whoPair === undefined);
                reset4(); const am = putQ(A, 'Amy Pond'); const sc = makeObj(C['Grizzly Bears'], A.i); whoSuspendExile(A, sc, 5, null); const t0 = sc.ctr.time; await run(A, [cmd('who_amy')], null, am); ok('Amy Pond: removes time counters equal to the damage (her power)', sc.ctr.time === t0 - pow(am) || !A.exile.includes(sc), [sc.ctr.time, pow(am)]);
            });
            await tc('ecstaticCoward', async () => {
                reset4(); A.library.length = 0; ['Plains', 'Lightning Bolt', 'Hill Giant'].forEach(n => A.library.push(makeObj(C[n], A.i))); await run(A, [cmd('who_ecstatic')], null, give(A, 'Ecstatic Beauty')); ok('Ecstatic Beauty: exiles the top three cards, playable this turn', A.exile.length >= 3 && A.exile.every(x => x.playUntil === G.turn), A.exile.map(x => x.playUntil));
                reset4(); const v = putQ(B, 'Hill Giant'); await run(A, [cmd('who_coward', { target: 'perm', filter: 'creature', good: false })], { o: v }, give(A, 'Coward')); const bl = putQ(A, 'Grizzly Bears'); G.attackers = [bl.uid]; ok('Coward: can\'t block this turn and becomes a Coward', !canBlock(v, bl) && hasType(v, 'Coward'), [canBlock(v, bl), hasType(v, 'Coward')]);
            });
            await tc('parting', async () => {
                reset4(); A.library.length = 0; ['Plains', 'Lightning Bolt', 'Serra Angel', 'Plains', 'Hill Giant'].forEach(n => A.library.push(makeObj(C[n], A.i))); await run(A, [cmd('who_parting1')], null, putQ(A, 'The Parting of the Ways'));
                const sus = A.exile.filter(x => x.suspended); ok('The Parting of the Ways I: nonland cards get time counters equal to their mana value and suspend', sus.length === 3 && sus.every(x => x.ctr.time === (x.card.cmc || 0)), sus.map(x => [x.card.name, x.ctr.time]));
                const art = putQ(B, 'Sol Ring'); await run(A, [cmd('who_parting3')], null, putQ(A, 'The Parting of the Ways')); ok('III: destroys up to one artifact of each opponent', !B.bf.includes(art), B.bf.map(x => x.card.name));
            });
            await tc('sally', async () => {
                reset4(); const sa = putQ(A, 'Sally Sparrow'); const g = putQ(A, 'Grizzly Bears'); fire('leaves', { o: g }); await settle2(); ok('Sally Sparrow: a creature leaving makes you investigate', A.bf.some(x => /Clue/.test(x.card.name)), A.bf.map(x => x.card.name));
                const n0 = A.bf.filter(x => /Clue/.test(x.card.name)).length; const g2 = putQ(A, 'Hill Giant'); fire('leaves', { o: g2 }); await settle2(); ok('...only once each turn', A.bf.filter(x => /Clue/.test(x.card.name)).length === n0, [n0, A.bf.filter(x => /Clue/.test(x.card.name)).length, G.log.slice(-6)]);
            });
            await tc('ninth', async () => {
                reset4(); const nd = putQ(A, 'The Ninth Doctor'); nd.tapped = true; let ups = 0; const f0 = fire; fire = function (ev) { if (ev === 'upkeep') ups++; return f0.apply(this, arguments); };
                A.library.push(...Array.from({ length: 3 }, () => makeObj(C['Plains'], A.i))); try { G.active = 0; await beginTurn(A); } catch (er) { ups = -1; } fire = f0; ok('The Ninth Doctor: untapping in the untap step gives an additional upkeep step (two upkeeps)', ups === 2, ups);
            });
            await tc('rory', async () => {
                reset4(); const ro = give(A, 'Rory Williams'); mana(A, 1, 'Plains'); mana(A, 1, 'Island'); await castSpell(A, ro); await settle2();
                ok('Rory Williams: cast from hand, he is exiled with three time counters, gains suspend, and you investigate', A.exile.includes(ro) && ro.ctr.time === 3 && ro.suspended && A.bf.some(x => /Clue/.test(x.card.name)), [A.exile.includes(ro), ro.ctr.time, A.bf.map(x => x.card.name)]);
            });
            await tc('warDoctor', async () => {
                reset4(); const wd = putQ(A, 'The War Doctor'); const v = putQ(B, 'Serra Angel'); phaseOut(v); await settle2(); ok('The War Doctor: another permanent phasing out puts a time counter on him', wd.ctr.time === 1, wd.ctr.time);
                const ex = putQ(B, 'Hill Giant'); leaveBattlefield(ex, 'exile'); sba(); await settle2(); ok('...and so does a card put into exile', wd.ctr.time === 2, wd.ctr.time);
                const tg = putQ(B, 'Grizzly Bears'); pre('who_warDocAttack', { o: tg }); await run(A, [cmd('who_warDocAttack')], null, wd); done(); sba(); await settle2(); ok('attacking: damage equal to the time counters; a creature that would die is exiled instead', B.exile.includes(tg) && !B.gy.includes(tg), [B.exile.map(x => x.card.name), B.gy.map(x => x.card.name)]);
            });
            await tc('regen', async () => {
                reset4(); const rr = putQ(A, 'Regenerations Restored'); rr.ctr.time = 1; A.library.push(makeObj(C['Plains'], A.i)); const l0 = A.life; const e0 = (G.extra && G.extra[A.i]) || 0; await whoTimeChange(A, rr, -1); await settle2();
                ok('Regenerations Restored: removing a counter scries and gains 1 life; at none it is exiled and you take an extra turn', A.life === l0 + 1 && A.exile.includes(rr) && ((G.extra && G.extra[A.i]) || 0) === e0 + 1, [A.life - l0, A.exile.includes(rr), G.extra]);
            });
            await tc('idris', async () => {
                reset4(); const ar = putQ(A, 'Sol Ring'); const id = putQ(A, 'Idris, Soul of the TARDIS'); pre('who_idrisEnter', ar); const p0 = pow(id); await run(A, [cmd('who_idrisEnter')], null, id); done(); permVer++;
                ok('Idris: exiles another artifact and gets +X/+X (Sol Ring = 1)', A.exile.includes(ar) && pow(id) === p0 + 1, [A.exile.includes(ar), pow(id) - p0]);
                ok('...and has its abilities (a mana ability)', !!Rx(id).mana, Rx(id).mana);
                leaveBattlefield(id, 'gy'); await settle2(); ok('...the exiled card returns when Idris leaves', A.bf.includes(ar) && !A.exile.includes(ar), [A.bf.map(x => x.card.name)]);
            });
            await tc('boe', async () => {
                reset4(); putQ(A, 'The Face of Boe'); const ds = give(A, 'Dinosaurs on a Spaceship'); mana(A, 3, 'Plains'); mana(A, 2, 'Mountain'); const fb = A.bf.find(x => x.card.name === 'The Face of Boe');
                await run(A, [cmd('who_faceOfBoe')], null, fb); const free = A.bf.filter(x => /Land/.test(x.card.type) && !x.tapped).length;
                ok('The Face of Boe: casts a suspend spell from hand paying its suspend cost ({3}{R}{W}) rather than its mana cost', (A.bf.includes(ds) || G.stack.some(it => it.o === ds)) && free === 0, [A.bf.includes(ds), free]);
            });
            await tc('runLife', async () => {
                reset4(); const ru = give(A, 'Run for Your Life'); const g = putQ(A, 'Grizzly Bears'); pre('who_runForYourLife', [g]); await run(A, [cmd('who_runForYourLife')], null, ru); done();
                const blocker = putQ(B, 'Hill Giant'); G.attackers = [g.uid]; ok('Run for Your Life: haste, and it can only be blocked by creatures with haste', has(g, 'haste') && !canBlock(blocker, g), [has(g, 'haste'), canBlock(blocker, g)]);
                const hb = putQ(B, 'Serra Angel'); hb.tkw.push('haste'); ok('...a creature with haste can block it', canBlock(hb, g));
                ok('escape is read', !!Rx(ru).escape && Rx(ru).escape.n === 4);
            });
            await tc('dayDoctor', async () => {
                reset4(); const dd = putQ(A, 'The Day of the Doctor'); const leg = makeObj(C['The Ninth Doctor'], A.i); A.library.length = 0; A.library.push(leg, makeObj(C['Plains'], A.i), makeObj(C['Plains'], A.i)); await run(A, [cmd('who_dayDoctor')], null, dd);
                ok('The Day of the Doctor I: exiles until a legendary card, which may be played while the Saga remains; the rest go to the bottom', A.exile.includes(leg) && leg.whoDayOf === dd.uid && A.library.length === 2, [A.exile.map(x => x.card.name), A.library.length]);
                mana(A, 5, 'Plains'); ok('...it stays playable while the Saga is on the battlefield', leg.playUntil === 1e9 && onBf(dd.uid)); leaveBattlefield(dd, 'gy'); ok('...but not after it leaves', !canCastNow(A, leg));
                reset4(); const d4 = putQ(A, 'The Day of the Doctor'); const keep = putQ(A, 'The Ninth Doctor'); const other = putQ(B, 'Serra Angel'); const l0 = A.life; pre('who_dayDoctor4', [keep]); await run(A, [cmd('who_dayDoctor4')], null, d4); done(); ok('IV: exile all other creatures, 13 damage to you (the computer does it when it is worth it)', (!B.bf.includes(other) && A.life === l0 - 13) || (B.bf.includes(other) && A.life === l0), [A.life - l0, B.bf.includes(other)]);
            });
            await tc('dinoKate', async () => {
                reset4(); const ds = makeObj(C['Dinosaurs on a Spaceship'], A.i); whoSuspendExile(A, ds, 3, null); await whoTimeChange(A, ds, -1); await settle2(); ok('Dinosaurs on a Spaceship: a time counter removed while exiled makes a 2/2 flying, haste Dinosaur', tokOf(A, 'Dinosaur').length === 1, tokOf(A, 'Dinosaur').length);
                reset4(); const ks = putQ(A, 'Kate Stewart'); const pm = putQ(A, 'Sol Ring'); await whoTimeChange(A, pm, 1); await settle2(); ok('Kate Stewart: putting a time counter on a permanent makes a Soldier', tokOf(A, 'Soldier').length === 1, tokOf(A, 'Soldier').length);
                pm.ctr.time = 2; ks.ctr.time = 1; mana(A, 8, 'Plains'); const g = putQ(A, 'Grizzly Bears'); atk([g, ks], 1); const gp = pow(g); await run(A, [cmd('who_kateAttack')], null, ks); ok('attacking: pay {8} for +X/+X (X = time counters among your permanents = 3)', pow(g) === gp + 3, [gp, pow(g)]);
            });
            await tc('fireplaceMoment', async () => {
                reset4(); const rf = putQ(A, 'Rotating Fireplace'); rf.ctr.time = 3; ok('Rotating Fireplace: {C} equal to its time counters', manaOf(rf).n === 3, manaOf(rf));
                reset4(); const mo = putQ(A, 'The Moment'); const g = putQ(A, 'Grizzly Bears'); g.tapped = true; await run(A, [cmd('who_momentPhase', { target: 'perm', filter: 'myCreature', good: true })], { o: g }, mo); ok('The Moment: untaps the creature and phases it out until The Moment leaves', (A.phased || []).includes(g) && !g.tapped);
                leaveBattlefield(mo, 'gy'); sba(); await settle2(); ok('...it phases back in when The Moment leaves', A.bf.includes(g));
                reset4(); const m2 = putQ(A, 'The Moment'); m2.ctr.time = 2; const cheap = putQ(B, 'Grizzly Bears'); const dear = putQ(B, 'Serra Angel'); cheap.card = { ...cheap.card, cmc: 2 }; dear.card = { ...dear.card, cmc: 5 }; await run(A, [cmd('who_momentDestroy')], null, m2); ok('{3},{T}: destroy each nonland permanent with mana value up to its time counters (2), then sacrifice it', !B.bf.includes(cheap) && B.bf.includes(dear) && !A.bf.includes(m2), [B.bf.map(x => x.card.name)]);
                reset4(); const ot = putQ(A, 'Out of Time'); const c1 = putQ(A, 'Grizzly Bears'), c2 = putQ(B, 'Hill Giant'); await run(A, [cmd('who_outOfTime')], null, ot); ok('Out of Time: untaps all creatures, phases them out until it leaves, and gets a time counter for each', (A.phased || []).includes(c1) && (B.phased || []).includes(c2) && ot.ctr.time === 2, [ot.ctr.time]);
                await run(A, [cmd('who_vanish')], null, ot); ok('Vanishing: a time counter is removed each upkeep (2 -> 1)', ot.ctr.time === 1, ot.ctr.time); await run(A, [cmd('who_vanish')], null, ot); ok('...and it is sacrificed when the last is removed', !A.bf.includes(ot), A.bf.map(x => x.card.name));
            });
            await tc('ringRefrain', async () => {
                reset4(); const wr = putQ(A, 'Wedding Ring'); wr.wasCast = true; await run(A, [cmd('who_weddingRing')], null, wr); ok('Wedding Ring: an opponent creates a copy token', G.players.slice(1).some(F => F.bf.some(x => x.token && x.card.name === 'Wedding Ring')));
                const ring = G.players.slice(1).flatMap(F => F.bf).find(x => x.token && x.card.name === 'Wedding Ring'); const F = G.players[ring.owner]; G.active = F.i; A.library.push(makeObj(C['Plains'], A.i)); const h0 = A.hand.length; fire('draw', { P: F }); await settle2(); ok('whenever that opponent draws on their turn, you draw', A.hand.length === h0 + 1, A.hand.length - h0);
                const l0 = A.life; fire('gainLife', { P: F, n: 4 }); await settle2(); ok('...and gains life: you gain that much', A.life === l0 + 4, A.life - l0); G.active = 0;
                reset4(); const rf = give(A, 'Inspiring Refrain'); A.library.push(...Array.from({ length: 3 }, () => makeObj(C['Plains'], A.i))); await run(A, Rx(rf).spell, null, rf); ok('Inspiring Refrain: draw two, then it is exiled with three time counters', rf.suspendAfter === 3 && A.hand.length >= 2, [rf.suspendAfter]);
            });
            await tc('foretoldBeetle', async () => {
                reset4(); const af = putQ(A, 'As Foretold'); af.ctr.time = 2; mana(A, 0); const sp = give(A, 'Hill Giant' in C ? 'Hill Giant' : 'Grizzly Bears'); sp.card = { ...sp.card, cmc: 2 }; const c0 = costOf(A, sp); await castSpell(A, sp); await settle2(); ok('As Foretold: a mana value 2 spell costs {0} with two time counters (once each turn)', A.bf.includes(sp) && A.whoAsForetoldTurn === G.turn, [A.bf.map(x => x.card.name), c0]);
                const sp2 = give(A, 'Grizzly Bears'); sp2.card = { ...sp2.card, cmc: 2 }; ok('...only once each turn (the second one has to be paid for, and there is no mana)', !planPayment(A, costOf(A, sp2)), [JSON.stringify(costOf(A, sp2)), A.bf.map(x => x.card.name), A.whoAsForetoldTurn]);
                reset4(); A.whoGirlTurn = 0; const tb = putQ(A, 'Time Beetle'); const s = makeObj(C['Grizzly Bears'], A.i); whoSuspendExile(A, s, 3, null); tb.whoHitQ = [1]; fire('hitPlayer', { src: tb, n: 1, hit: [B] }); await settle2(); ok('Time Beetle: time travel on combat damage to a player', s.ctr.time === 2 || !A.exile.includes(s), s.ctr.time);
                reset4(); const sw = putQ(A, 'Star Whale'); const g = putQ(A, 'Grizzly Bears'); permVer++; ok('Star Whale: other creatures you control have ward {2}, not itself', has(g, 'ward:2') && !has(sw, 'ward:2'), [has(g, 'ward:2'), has(sw, 'ward:2')]);
            });
            await tc('sibJudoonClock', async () => {
                reset4(); const sb = putQ(A, 'Sibylline Soothsayer'); const big = makeObj(C['Serra Angel'], A.i); A.library.length = 0; A.library.push(big, makeObj(C['Plains'], A.i), makeObj(C['Grizzly Bears'], A.i)); await run(A, [cmd('who_sibylline')], null, sb);
                ok('Sibylline Soothsayer: the first nonland card with mana value 3+ is exiled with three time counters; the rest go to the bottom', big.ctr && big.ctr.time === 3 && A.exile.includes(big) && A.library.length === 2, [A.library.length]);
                reset4(); const ju = putQ(B, 'Judoon Enforcers'); const a1 = putQ(A, 'Grizzly Bears'), a2 = putQ(A, 'Serra Angel'); a1.atkTo = 1; a2.atkTo = 1; G.attackers = [a1.uid, a2.uid]; G.defender = 1; G.blocks = {}; try { await declareAttackers(A); } catch (er) { } ok('Judoon Enforcers: no more than one creature can attack that player', G.attackers.length === 1, G.attackers.length);
                reset4(); const cs = give(A, 'Clockspinning'); const tgt = putQ(A, 'Grizzly Bears'); tgt.counters = 2; pre('who_clockspinning', tgt); await run(A, [cmd('who_clockspinning')], null, cs); done(); ok('Clockspinning: the computer puts another counter on its own creature', tgt.counters === 3, tgt.counters);
            });
            await tc('misc4', async () => {
                reset4(); const wt = give(A, 'Wibbly-wobbly, Timey-wimey'); ok('Wibbly-wobbly, Timey-wimey: time travel and draw a card', Rx(wt).spell.some(e => e.id === 'who_timeTravel') && Rx(wt).spell.some(e => e.t === 'draw'), Rx(wt).spell.map(e => e.id || e.t));
                reset4(); const ah = give(A, 'All of History, All at Once'); ok('All of History, All at Once: time travel', Rx(ah).spell.some(e => e.id === 'who_timeTravel'), Rx(ah).spell.map(e => e.id || e.t));
            });

        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('who4', results, []);
    writeOut('who4', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
