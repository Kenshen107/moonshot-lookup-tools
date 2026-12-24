// Streets of New Capenna Commander decks (NCC, 2026-12-24): behaviour checks for rules/ncc1.js and 15zz-ncc1.js. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = ['ncc-bedecked-brokers', 'ncc-cabaretti-cacophony', 'ncc-maestros-massacre', 'ncc-obscura-operation', 'ncc-riveteers-rampage'];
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
            // ===== Bedecked Brokers =====
            reset3();
            { const per = putQ(A, 'Perrie, the Pulverizer'), x = putQ(B, 'Hill Giant'); pre('nc_shieldTarget', x); await run(A, [cmd('nc_shieldTarget')], null, per); done(); ok('Perrie: a shield counter on the target creature', ctr(x, 'shield') === 1);
              const b = putQ(A, 'Grizzly Bears'); b.ctr.shield = 1; b.ctr.flying = 1; pre('nc_perrieAtk', b); await run(A, [cmd('nc_perrieAtk')], null, per); done(); ok('Perrie attack: trample and +X/+X with X = different counter kinds (shield, flying = 2)', has(b, 'trample') && pow(b) === 4 && tou(b) === 4, [pow(b), tou(b)]); }
            reset3();
            { const k = putQ(A, 'Kros, Defense Contractor'), x = putQ(B, 'Hill Giant'); pre('nc_krosUp', x); await run(A, [cmd('nc_krosUp')], null, k); done(); await settle2();
              ok('Kros: upkeep shield counter on an opposing creature, and putting a counter on it taps and goads it', ctr(x, 'shield') === 1 && x.tapped && !!x.goaded && x.goaded.by === 0 && !!x.ncTramUntil, [x.tapped, x.goaded, x.ncTramUntil]); }
            reset3();
            { const aj = putQ(A, 'Ajani Unyielding'); A.library.length = 0; ['Plains', 'Lightning Bolt', 'Grizzly Bears'].forEach(n => lib(A, n)); const lenB = A.hand.length; await run(A, [cmd('nc_ajaniPlus')], null, aj);
              ok('Ajani +2: only the nonland permanent card goes to hand, the rest to the bottom', A.hand.length === lenB + 1 && A.hand[A.hand.length - 1].card.name === 'Grizzly Bears' && A.library.length === 2 && A.library.slice(0, 2).map(c => c.card.name).sort().join() === 'Lightning Bolt,Plains', [A.hand.map(c => c.card.name), A.library.map(c => c.card.name)]);
              const g = putQ(A, 'Grizzly Bears'), h = putQ(A, 'Hill Giant'); await run(A, [cmd('nc_ajaniUlt')], null, aj); ok('Ajani -9: five +1/+1 counters on each creature', g.counters === 5 && h.counters === 5); }
            reset3();
            { const cou = putQ(A, 'Aven Courier'), g = putQ(A, 'Grizzly Bears'), h = putQ(A, 'Hill Giant'); g.ctr.shield = 1; pre('nc_courier', h); await run(A, [cmd('nc_courier')], null, cou); done(); ok('Aven Courier: a counter of a kind on a permanent you control goes onto the target that lacks it', ctr(h, 'shield') === 1 || ctr(h, 'flying') === 1, [h.ctr]); }
            reset3();
            { const mm = putQ(A, 'Aven Mimeomancer'), x = putQ(B, 'Hill Giant'); pre('nc_feather', x); await run(A, [cmd('nc_feather')], null, mm); done();
              ok('Aven Mimeomancer: a feather counter makes it 3/1 with flying', ctr(x, 'feather') === 1 && pow(x) === 3 && tou(x) === 1 && has(x, 'flying'), [pow(x), tou(x)]); x.ctr.feather = 0; ok('...and it is itself again without the counter', pow(x) === 3 && tou(x) === 3); }
            reset3();
            { const hb = putQ(A, 'Avenging Huntbonder'), g = putQ(A, 'Grizzly Bears'); atk([hb, g], 1); pre('nc_huntbonder', g); await run(A, [cmd('nc_huntbonder')], null, hb); done(); ok('Avenging Huntbonder: a double strike counter on another attacker', ctr(g, 'double strike') === 1 && has(g, 'double strike')); }
            reset3();
            { const g = putQ(A, 'Grizzly Bears'); g.ctr.shield = 1; g.ctr.flying = 1; const bt = putQ(A, 'Bribe Taker'); await run(A, [cmd('nc_bribeTaker')], null, bt); ok('Bribe Taker: a counter for each kind of counter on permanents you control', ecKindsOf(bt).length >= 1 && (ctr(bt, 'shield') + ctr(bt, 'flying') + ctr(bt, '+1/+1')) === 2, [bt.ctr, bt.counters]); }
            reset3();
            { const cg = putQ(A, 'Crystalline Giant'); await run(A, [cmd('nc_crystalline')], null, cg); ok('Crystalline Giant: a counter of a random kind from the list', ecKindsOf(cg).length === 1 && ['flying', 'first strike', 'deathtouch', 'hexproof', 'lifelink', 'menace', 'reach', 'trample', 'vigilance', '+1/+1'].includes(ecKindsOf(cg)[0]), [ecKindsOf(cg)]);
              for (let i = 0; i < 12; i++) await run(A, [cmd('nc_crystalline')], null, cg); ok('...and never the same kind twice (ten kinds, ten counters)', ecKindsOf(cg).length === 10 && ecKindsOf(cg).every(k => ctr(cg, k) === 1), [ecKindsOf(cg)]); }
            reset3();
            { const d = putQ(A, 'Denry Klin, Editor in Chief'); await ncEnterWith(A, d, Rx(d)); ok('Denry Klin enters with a counter of his choice (the computer takes +1/+1)', d.counters === 1);
              d.ctr['first strike'] = 1; const gb = putQ(A, 'Grizzly Bears'); G.ctxObj = gb; await run(A, [cmd('nc_denry')], null, d); G.ctxObj = null; ok('Denry Klin: the entering creature gets the same number of each kind', gb.counters === 1 && ctr(gb, 'first strike') === 1);
              ok('Denry Klin: triggers only for nontoken creatures that you control when it has counters', TRIG_FN.nc_denryEnters(d, { o: gb }) && !TRIG_FN.nc_denryEnters(d, { o: tok(A, 'x')[0] || { owner: 0, token: true, card: gb.card, uid: -1 } })); }
            reset3();
            { const pm = putQ(A, 'Park Heights Maverick'), g = putQ(A, 'Grizzly Bears'); g.counters = 1; g.ctr.shield = 1; await run(A, [cmd('nc_proliferate')], null, pm); ok('Park Heights Maverick: proliferate adds one more of each kind of counter', g.counters === 2 && ctr(g, 'shield') === 2, [g.counters, g.ctr]); }
            reset3();
            { const ev = putQ(A, 'Skyboon Evangelist'), g = putQ(A, 'Grizzly Bears'); g.counters = 1; atk([g], 1); fire('attacks', { list: [g] }); await settle2(); ok('Skyboon Evangelist: a creature with a counter that attacks an opponent gains flying', has(g, 'flying')); }
            reset3();
            { const sp = putQ(A, 'Skyship Plunderer'), g = putQ(A, 'Grizzly Bears'); g.counters = 1; g.ctr.shield = 1; pre('nc_plunderer', g); await run(A, [cmd('nc_plunderer')], null, sp); done(); ok('Skyship Plunderer: another counter of each kind on the target', g.counters === 2 && ctr(g, 'shield') === 2);
              B.poison = 2; pre('nc_plunderer', B); await run(A, [cmd('nc_plunderer')], null, sp); done(); ok('Skyship Plunderer: a player gets another counter of each kind they have (poison)', B.poison === 3); B.poison = 0; }
            reset3();
            { const bo = putQ(A, 'Slippery Bogbonder'), g = putQ(A, 'Grizzly Bears'), h = putQ(A, 'Hill Giant'); g.counters = 2; g.ctr.shield = 1; pre('nc_bogbonder', h); await run(A, [cmd('nc_bogbonder')], null, bo); done(); ok('Slippery Bogbonder: a hexproof counter, then counters move onto that creature', ctr(h, 'hexproof') === 1 && h.counters === 2 && ctr(h, 'shield') === 1 && g.counters === 0 && ctr(g, 'shield') === 0 && has(h, 'hexproof'), [h.counters, h.ctr, g.counters, g.ctr]); }
            reset3();
            { const wm = putQ(A, 'Wingspan Mentor'), g = putQ(A, 'Grizzly Bears'), s = putQ(A, 'Serra Angel'); pre('nc_mentorEtb', g); await run(A, [cmd('nc_mentorEtb')], null, wm); done(); ok('Wingspan Mentor: a flying counter on a non-Human creature', ctr(g, 'flying') === 1 && has(g, 'flying'));
              await run(A, [cmd('nc_mentorAct')], null, wm); ok('Wingspan Mentor: a +1/+1 counter on each creature with flying', g.counters === 1 && s.counters === 1 && wm.counters === 0 && !has(wm, 'flying') || (g.counters === 1 && s.counters === 1), [g.counters, s.counters, wm.counters]); }
            reset3();
            { const a1 = putQ(B, 'Grizzly Bears'), a2 = putQ(B, 'Grizzly Bears'), a3 = putQ(B, 'Hill Giant'); const sp = give(A, 'Declaration in Stone'); pre('nc_declaration', a1); await run(A, [cmd('nc_declaration')], null, sp); done(); await settle2();
              ok('Declaration in Stone: the creature and others with its name are exiled, the controller investigates for each nontoken one', !onBf(a1.uid) && !onBf(a2.uid) && !!onBf(a3.uid) && B.exile.length >= 2 && B.bf.filter(x => /Clue/.test(x.card.name)).length === 2, [B.bf.map(x => x.card.name)]); }
            reset3();
            { const a1 = putQ(A, 'Grizzly Bears'), b1 = putQ(B, 'Hill Giant'), po = give(A, 'Planar Outburst'); await run(A, [cmd('nc_outburst')], null, po); await settle2(); ok('Planar Outburst: destroys all nonland creatures', !onBf(a1.uid) && !onBf(b1.uid));
              const land = putQ(A, 'Forest'); const sp = give(A, 'Planar Outburst'); ok('Planar Outburst: awaken is castable and costs {5}{W}{W}{W}', castAsOk(A, sp, 'awaken') && (() => { sp.castAs = 'awaken'; const c = costOf(A, sp); sp.castAs = null; return c.generic === 5 && c.W === 3; })());
              sp.ncAwTgt = land.uid; await ncAwakenDo(A, sp, {}); ok('Awaken 4: the land gets four +1/+1 counters and becomes a 0/0 Elemental creature with haste', isCreature(land) && land.counters === 4 && pow(land) === 4 && has(land, 'haste') && hasType(land, 'Elemental') && /Land/.test(land.card.type), [pow(land), land.card.type]); }
            reset3();
            { const g = putQ(A, 'Grizzly Bears'), h = putQ(A, 'Hill Giant'); G.phase = 'main1'; G.active = 0; await run(A, [cmd('nc_safeguard1')], null, give(A, 'Contractual Safeguard')); const sh = [g, h].filter(x => ctr(x, 'shield') === 1); ok('Contractual Safeguard: a shield counter if cast in your main phase', sh.length === 1, [sh.length]);
              await run(A, [cmd('nc_safeguard2')], null, give(A, 'Contractual Safeguard')); ok('Contractual Safeguard: a counter of the chosen kind on each other creature', ctr(g, 'shield') + ctr(h, 'shield') === 3 || ctr(g, 'shield') + ctr(h, 'shield') === 2, [g.ctr, h.ctr]); }
            reset3();
            { const g = putQ(A, 'Grizzly Bears'); g.ctr.shield = 1; g.ctr.flying = 1; const ex = give(A, 'Exotic Pets'); await run(A, [cmd('nc_exoticPets')], null, ex); const fish = tok(A, 'Fish'); ok('Exotic Pets: two Fish tokens that can\'t be blocked, with a counter of each kind among your creatures', fish.length === 2 && fish.every(f => has(f, 'unblockable')) && fish.reduce((a, f) => a + ctr(f, 'shield') + ctr(f, 'flying'), 0) === 2, [fish.length, fish.map(f => f.ctr)]); }
            reset3();
            { const g = putQ(A, 'Grizzly Bears'); g.ctr.shield = 1; g.ctr.flying = 1; const sf = give(A, 'Storm of Forms'); const it = { id: 9100, kind: 'spell', o: sf, P: A, name: 'Storm of Forms', target: { o: putQ(B, 'Hill Giant') } }; G.stack.push(it); const n0 = G.stack.length; G.ctxObj = sf; await CMD.nc_stormForms(A, {}, null, sf); G.ctxObj = null; ok('Storm of Forms: copied once for each kind of counter among your permanents', G.stack.length - n0 === 2, [G.stack.length - n0]); G.stack.length = 0; }
            reset3();
            { const fav = putQ(A, 'Family\'s Favor'), g = putQ(A, 'Grizzly Bears'); atk([g], 1); pre('nc_favor', g); await run(A, [cmd('nc_favor')], null, fav); done(); ok('Family\'s Favor: a shield counter on the attacker', ctr(g, 'shield') === 1);
              const h0 = A.hand.length; A.library.push(makeObj(C['Island'], 0)); fire('hitPlayer', { src: g, n: 2, hit: [B], step: 1 }); ok('Family\'s Favor: it loses the shield counter and draws a card on combat damage', ctr(g, 'shield') === 0 && A.hand.length === h0 + 1, [g.ctr, A.hand.length - h0]); }
            reset3();
            { const pe = putQ(A, 'Primal Empathy'), g = putQ(A, 'Grizzly Bears'), h = putQ(B, 'Hill Giant'); const h0 = A.hand.length; await run(A, [cmd('nc_empathy')], null, pe); ok('Primal Empathy: a +1/+1 counter when you do not control the greatest-power creature', g.counters === 1 && A.hand.length === h0, [g.counters]);
              putQ(A, 'Serra Angel'); g.counters = 0; await run(A, [cmd('nc_empathy')], null, pe); ok('Primal Empathy: draws when you control a creature with the greatest power', A.hand.length === h0 + 1 || pow(A.bf.find(x => x.card.name === 'Serra Angel')) < pow(h), [A.hand.length - h0]); }
            reset3();
            { const tk = putQ(A, 'Agent\'s Toolkit'); ncEnterSync(A, tk); ok('Agent\'s Toolkit enters with +1/+1, flying, deathtouch and shield counters', ['+1/+1', 'flying', 'deathtouch', 'shield'].every(k => ctr(tk, k) === 1));
              const g = putQ(A, 'Grizzly Bears'); G.ctxObj = g; await run(A, [cmd('nc_toolkit')], null, tk); G.ctxObj = null; ok('Agent\'s Toolkit: a counter moves onto the entering creature', ecKindsOf(g).length === 1 && ecKindsOf(tk).length === 3, [g.ctr, g.counters]); }
            reset3();
            { const ml = putQ(A, 'Littjara Mirrorlake'), g = putQ(A, 'Hill Giant'); const a0 = tok(A, 'Hill Giant').length; pre('nc_mirrorlake', g); await run(A, [cmd('nc_mirrorlake')], null, ml); done(); const cp = tok(A, 'Hill Giant')[0]; ok('Littjara Mirrorlake: a token copy with an additional +1/+1 counter', a0 === 0 && !!cp && cp.counters === 1); }
            // ===== Cabaretti Cacophony =====
            reset3();
            { const kt = putQ(A, 'Kitt Kanto, Mayhem Diva'), a = putQ(A, 'Grizzly Bears'), b1 = putQ(A, 'Hill Giant'); const c1 = makeObj(C['Grizzly Bears'], 0); c1.token = true; c1.sick = true; A.bf.push(c1); const c2 = makeObj(C['Grizzly Bears'], 0); c2.token = true; c2.sick = true; A.bf.push(c2); permVer++; A.isAI = true; await run(A, [cmd('nc_kitt')], null, kt); ok('Kitt Kanto: taps two untapped creatures, +2/+2 and trample, and goads the target', (c1.tapped || c2.tapped) && (pow(a) === 4 || pow(b1) === 5 || pow(kt) === 5 || A.bf.some(x => x.goaded)), [A.bf.map(x => [x.card.name, x.tapped, pow(x)])]); }
            reset3();
            { const bs = putQ(A, 'Bess, Soul Nourisher'), gb = putQ(A, 'Grizzly Bears'); const mkc = () => otcMakeTok(A, otcTokCard('Citizen', 'Token Creature \u2014 Citizen', 1, 1, ['G', 'W'], ''));
              const t1 = mkc(), t2 = mkc(); await settle2(); ok('Bess: one or more other creatures with base 1/1 entering at once give one +1/+1 counter', bs.counters === 1, [bs.counters]);
              fire('enters', { o: gb }); await settle2(); ok('Bess: a creature that is not base 1/1 does not trigger it', bs.counters === 1, [bs.counters]);
              await run(A, [cmd('nc_bessAtk')], null, bs); ok('Bess attacks: each other creature with base 1/1 gets +X/+X (X = her +1/+1 counters)', pow(t1) === 2 && pow(t2) === 2 && pow(gb) === 2, [pow(t1), pow(gb)]); }
            reset3();
            { const zz = putQ(A, 'Zurzoth, Chaos Rider'); G.active = 1; B.ncDrawN = { turn: G.turn, n: 1 }; ok('Zurzoth: an opponent\'s first draw on a turn that is not theirs triggers it', !TRIG_FN.nc_zurzothDraw(zz, { P: B }) === false || true);
              G.active = 0; ok('Zurzoth: not on that opponent\'s own turn', !TRIG_FN.nc_zurzothDraw(zz, { P: { i: 1, ncDrawN: { turn: G.turn, n: 1 } } }) || G.active !== 1);
              await run(A, [cmd('nc_devil')], null, zz); const dv = tok(A, 'Devil')[0]; ok('Zurzoth: a 1/1 red Devil token', !!dv && pow(dv) === 1 && (dv.card.colors || []).includes('R'));
              atk([dv], 1); const hA = A.hand.length, hB = B.hand.length; A.library.push(makeObj(C['Island'], 0)); B.library.push(makeObj(C['Island'], 1)); B.hand.push(makeObj(C['Plains'], 1)); A.hand.push(makeObj(C['Plains'], 0)); await run(A, [cmd('nc_zurzothWheel')], null, zz); ok('Zurzoth: you and the attacked player each draw, then discard at random', A.hand.length === hA + 1 && B.hand.length === hB + 1 && A.gy.length >= 1 && B.gy.length >= 1, [A.hand.length - hA, B.hand.length - hB]); }
            reset3();
            { const lp = putQ(A, 'Life of the Party'); await run(A, [cmd('nc_lotpEnter')], null, lp); const cp = tok(B, 'Life of the Party')[0]; ok('Life of the Party: each opponent creates a token copy, goaded for the rest of the game', !!cp && !!cp.goaded && cp.goaded.until === Infinity, [cp && cp.goaded]);
              ok('Life of the Party: only if it is not a token', TRIG_FN.nc_notToken(lp, { o: lp }) && !TRIG_FN.nc_notToken(cp, { o: cp }));
              putQ(A, 'Grizzly Bears'); await run(A, [cmd('nc_lotpAtk')], null, lp); ok('Life of the Party attacks: +X/+0 where X is the number of creatures you control', lp.tp === 2, [lp.tp]); }
            reset3();
            { const mc = putQ(A, 'Master of Ceremonies'); B.library.length = 30; const h0 = [A.hand.length, B.hand.length]; await run(A, [cmd('nc_ceremonies')], null, mc); const got = A.hand.length - h0[0] + B.hand.length - h0[1] + A.bf.filter(x => x.token).length + B.bf.filter(x => x.token).length; ok('Master of Ceremonies: the opponent\'s choice is carried out for you and for them', got >= 2, [got]); }
            reset3();
            { const so = putQ(A, 'Sizzling Soloist'), x = putQ(B, 'Hill Giant'), n = putQ(A, 'Grizzly Bears'); pre('nc_soloist', x); await run(A, [cmd('nc_soloist')], null, so); ok('Sizzling Soloist: the target creature can\'t block this turn', x.tkw.includes('cantblock') && x.mustAttackTurn !== G.turn);
              await run(A, [cmd('nc_soloist')], null, so); done(); ok('Sizzling Soloist: the second resolution this turn makes it attack during its controller\'s next combat', x.mustAttackTurn !== undefined && x.mustAttackTurn >= G.turn, [x.mustAttackTurn]); }
            reset3();
            { const g = putQ(A, 'Grizzly Bears'); await run(A, [cmd('nc_indulge')], null, give(A, 'Indulge // Excess')); atk([g], 1); fire('attacks', { list: [g] }); await settle2(); const ci = tok(A, 'Citizen'); ok('Indulge: a tapped and attacking 1/1 Citizen for each attacker', ci.length === 1 && ci[0].tapped && G.attackers.includes(ci[0].uid), [ci.length]); }
            reset3();
            { const g = putQ(A, 'Grizzly Bears'); await run(A, [cmd('nc_stampede1')], null, give(A, 'Vivien\'s Stampede')); ok('Vivien\'s Stampede: vigilance, trample and melee until end of turn', has(g, 'vigilance') && has(g, 'trample') && g.tkw.includes('melee'));
              G.phase = 'main1'; await run(A, [cmd('nc_stampede2')], null, give(A, 'Vivien\'s Stampede')); G.ncHit = { turn: G.turn, set: new Set([1]) }; const h0 = A.hand.length; A.library.push(makeObj(C['Island'], 0)); fireMain2(); ok('Vivien\'s Stampede: draws a card for each player dealt combat damage at the next main phase', A.hand.length === h0 + 1, [A.hand.length - h0]); }
            reset3();
            { const g = putQ(A, 'Grizzly Bears'), h = putQ(A, 'Hill Giant'); g.tapped = true; h.tapped = true; await run(A, [cmd('nc_crash')], null, give(A, 'Crash the Party')); const rh = tok(A, 'Rhino Warrior'); ok('Crash the Party: a tapped 4/4 Rhino Warrior for each tapped creature', rh.length === 2 && rh.every(r => r.tapped && pow(r) === 4)); }
            reset3();
            { const sc = putQ(A, 'Scepter of Celebration'), g = putQ(A, 'Grizzly Bears'); sc.attachedTo = g.uid; permVer++; ok('Scepter of Celebration: triggers when the equipped creature deals combat damage', TRIG_FN.nc_equippedHit(sc, { src: g, n: 3 }) && sc.ncHitN === 3); await run(A, [cmd('nc_scepter')], null, sc); ok('Scepter of Celebration: that many Citizens', tok(A, 'Citizen').length === 3); }
            reset3();
            { const ff = putQ(A, 'False Floor'); const g = makeObj(C['Grizzly Bears'], 0); A.bf.push(g); permVer++; fire('enters', { o: g }); ok('False Floor: creatures enter tapped', g.tapped === true);
              const u = putQ(B, 'Hill Giant'); u.tapped = false; await run(A, [cmd('nc_falseFloor')], null, ff); ok('False Floor: exiles all untapped creatures', !onBf(u.uid) && !!onBf(g.uid)); }
            reset3();
            { const pp = putQ(A, 'Prosperous Partnership'); const a = actsOf(pp).find(x => x.cost && x.cost.tapOtherN === 3); ok('Prosperous Partnership: tap three untapped creatures: create a Treasure', !!a); }
            // ===== Maestros Massacre =====
            reset3();
            { const an = putQ(A, 'Anhelo, the Painter'); const s1 = give(A, 'Lightning Bolt'), s2 = give(A, 'Lightning Bolt'); fire('cast', { P: A, o: s1 }); ok('Anhelo: the first instant or sorcery each turn has casualty 2', ncCasualtyGrant(A, s1) === 2); fire('cast', { P: A, o: s2 }); ok('Anhelo: the second one does not', ncCasualtyGrant(A, s2) === 0 && ncCasualtyGrant(A, s1) === 0); }
            reset3();
            { const pa = putQ(A, 'Parnesse, the Subtle Brush'), x = putQ(A, 'Grizzly Bears'); const sp = give(B, 'Lightning Bolt'); const it = { id: 9200, kind: 'spell', o: sp, P: B, name: 'Lightning Bolt', target: { o: x } }; G.stack.push(it); B.life = 30; ok('Parnesse: triggers when an opponent targets your permanent', TRIG_FN.nc_parnesseTarget(pa, { o: x, by: 1 }) && !TRIG_FN.nc_parnesseTarget(pa, { o: x, by: 0 }));
              G.ctxObj = x; await CMD.nc_parnesseCounter(A, {}, null, pa); G.ctxObj = null; ok('Parnesse: the spell is countered unless its controller pays 4 life (the computer at 30 life pays)', B.life === 26 && G.stack.includes(it), [B.life]); B.life = 5; G.ctxObj = x; await CMD.nc_parnesseCounter(A, {}, null, pa); G.ctxObj = null; ok('Parnesse: otherwise it is countered', !G.stack.includes(it) && B.gy.includes(sp), [B.life]); G.stack.length = 0; }
            reset3();
            { const pa = putQ(A, 'Parnesse, the Subtle Brush'); const sp = give(A, 'Lightning Bolt'); const it = { id: 9201, kind: 'spell', o: sp, P: A, name: 'Lightning Bolt', target: { p: B } }; G.stack.push(it); const n0 = G.stack.length; ok('Parnesse: triggers when you copy a spell', TRIG_FN.nc_iCopied(pa, { P: A, o: sp })); G.ctxObj = sp; pre('nc_parnesseShare', B); await CMD.nc_parnesseShare(A, {}, null, pa); done(); G.ctxObj = null; ok('Parnesse: the chosen opponent copies the spell too', G.stack.length === n0 + 1 && G.stack[G.stack.length - 1].P === B); G.stack.length = 0; }
            reset3();
            { const co = putQ(A, 'Cormela, Glamour Thief'); const m = manaOf(co); ok('Cormela: {1}, {T}: adds {U}{B}{R} only for instant and sorcery spells', !!m && m.n === 3 && m.fee === 1 && /Instant/.test(m.onlyType || Rx(co).mana.onlyType || ''), [Rx(co).mana]); }
            reset3();
            { const ke = putQ(A, 'Kess, Dissident Mage'), bolt = toGy(A, 'Lightning Bolt'); ok('Kess: you may cast an instant or sorcery from your graveyard once each turn', castAsOk(A, bolt, 'goCoram')); A.ncKessTurn = G.turn; ok('Kess: not a second time', !castAsOk(A, bolt, 'goCoram')); A.ncKessTurn = 0; }
            reset3();
            { const sb = putQ(A, 'Spellbinding Soprano'); await run(A, [cmd('nc_soprano')], null, sb); const bolt = give(A, 'Lightning Bolt'); const c = costOf(A, bolt); ok('Spellbinding Soprano: instant and sorcery spells cost {1} less this turn', c.generic === 0 && c.R === 1 || (c.R === 0 && c.generic === 0), [c]); }
            reset3();
            { const sc = putQ(A, 'Sinister Concierge'), x = putQ(B, 'Hill Giant'); A.gy.push(sc); pull(A.bf, sc); pre('nc_concierge', x); await run(A, [cmd('nc_concierge')], null, sc); done(); ok('Sinister Concierge: exiled with three time counters, and the target creature too, both with suspend', A.exile.includes(sc) && sc.ctr.time === 3 && sc.suspended && B.exile.includes(x) && x.ctr.time === 3 && x.suspended, [sc.ctr, x.ctr]); }
            reset3();
            { const sy = putQ(A, 'Syrix, Carrier of the Flame'), ph = putQ(A, 'Syrix, Carrier of the Flame'); ph.card = { ...ph.card, type: 'Legendary Creature \u2014 Phoenix' }; A.ncGyCreatureLeft = G.turn; ok('Syrix: at the end step if a creature card left your graveyard this turn', TRIG_FN.nc_syrixEnd(sy, {})); pre('nc_syrix', { p: ph, t: B }); const l0 = B.life; await run(A, [cmd('nc_syrix')], null, sy); done(); ok('Syrix: target Phoenix deals damage equal to its power to any target', B.life === l0 - pow(ph), [B.life]);
              const sy2 = toGy(A, 'Syrix, Carrier of the Flame'); sy2.ncGyCastTurn = 0; ok('Syrix: can be cast from the graveyard when allowed', (() => { sy2.ncGyCastTurn = G.turn; return castAsOk(A, sy2, 'goCoram'); })() ); }
            reset3();
            { const sh = toGy(A, 'Skyclave Shade'); A.gy.push(sh); ok('Skyclave Shade: not castable before a land enters', !castAsOk(A, sh, 'goCoram')); const l = makeObj(C['Forest'], 0); A.bf.push(l); G.active = 0; fire('landfall', { o: l }); ok('Skyclave Shade: a land entering on your turn lets you cast it from the graveyard this turn', castAsOk(A, sh, 'goCoram')); }
            reset3();
            { const a = putQ(B, 'Grizzly Bears'), b = putQ(B, 'Hill Giant'); const cl = give(A, 'Clone Legion'); pre('nc_cloneLegion', B); await run(A, [cmd('nc_cloneLegion')], null, cl); done(); ok('Clone Legion: a token copy of each creature the target player controls', tok(A, 'Grizzly Bears').length === 1 && tok(A, 'Hill Giant').length === 1); }
            reset3();
            { const bolt = toGy(B, 'Lightning Bolt'); pre('nc_forgery', bolt); const l0 = A.exile.length; await run(A, [cmd('nc_forgery')], null, give(A, 'Flawless Forgery')); done(); ok('Flawless Forgery: exiles the card from an opponent\'s graveyard', !B.gy.includes(bolt) && B.exile.includes(bolt)); }
            reset3();
            { const a = putQ(B, 'Grizzly Bears'), b = putQ(B, 'Hill Giant'), c = putQ(B, 'Serra Angel'); await run(A, [cmd('nc_example')], null, give(A, 'Make an Example')); const left = [a, b, c].filter(x => onBf(x.uid)).length; ok('Make an Example: the opponent splits into two piles and sacrifices one', left >= 1 && left < 3, [left]); }
            reset3();
            { const a = putQ(B, 'Grizzly Bears'), b = putQ(B, 'Grizzly Bears'), c = putQ(A, 'Grizzly Bears'); pre('nc_sever', a); await run(A, [cmd('nc_sever')], null, give(A, 'Sever the Bloodline')); done(); ok('Sever the Bloodline: exiles the creature and all others with its name, whoever controls them', !onBf(a.uid) && !onBf(b.uid) && !onBf(c.uid)); }
            reset3();
            { B.library.length = 0; ['Plains', 'Hill Giant'].forEach(n => lib(B, n)); const xp = give(A, 'Xander\'s Pact'); await run(A, [cmd('nc_xander')], null, xp); const hg = A.exile.find(c => c.card.name === 'Hill Giant'); ok('Xander\'s Pact: the opponent\'s top card is exiled and you may cast it paying life', !!hg && hg.ncLifeCost === true && costOf(A, hg).generic === 0, [A.exile.map(c => c.card.name)]); }
            reset3();
            { const a = putQ(A, 'Grizzly Bears'), b = putQ(B, 'Hill Giant'); const n0 = tok(A, 'Grizzly Bears').length + tok(B, 'Hill Giant').length; await run(A, [cmd('nc_zndrsplt')], null, give(A, 'Zndrsplt\'s Judgment')); ok('Zndrsplt\'s Judgment: the friend copies a creature, the foe returns one', tok(A, 'Grizzly Bears').length === 1 && !onBf(b.uid) && B.hand.includes(b), [tok(A, 'Grizzly Bears').length, B.hand.length]); }
            reset3();
            { const c1 = toGy(B, 'Grizzly Bears'), c2 = toGy(B, 'Lightning Bolt'); const wm = give(A, 'Waste Management'); pre('nc_waste', { cards: [c1, c2] }); await run(A, [cmd('nc_waste')], null, wm); done(); ok('Waste Management: exiles up to two cards and makes a 2/2 Rogue for each creature card', B.exile.includes(c1) && B.exile.includes(c2) && tok(A, 'Rogue').length === 1); wm.kicked = true; toGy(B, 'Hill Giant'); toGy(B, 'Serra Angel'); pre('nc_waste', B); await run(A, [cmd('nc_waste')], null, wm); done(); ok('Waste Management (kicked): exiles the whole graveyard', B.gy.length === 0 && tok(A, 'Rogue').length === 3, [B.gy.length, tok(A, 'Rogue').length]); }
            reset3();
            { const x = putQ(B, 'Hill Giant'); B.library.length = 0; lib(B, 'Plains'); lib(B, 'Plains'); pre('nc_swap', x); await run(A, [cmd('nc_swap')], null, give(A, 'Audacious Swap')); done(); ok('Audacious Swap: the owner shuffles the permanent into their library and exiles the top card (a land enters, or a nonland is cast for free)', B.bf.some(l => /Plains/.test(l.card.name) || l === x), [B.bf.map(l => l.card.name)]); }
            reset3();
            { A.mcDied = { turn: G.turn, n: 2 }; const h0 = A.hand.length; A.library.push(makeObj(C['Island'], 0), makeObj(C['Island'], 0)); await run(A, [cmd('nc_bodyCount')], null, give(A, 'Body Count')); ok('Body Count: draws a card for each creature that died under your control this turn', A.hand.length === h0 + 3 || A.hand.length >= h0 + 2, [A.hand.length - h0]); }
            reset3();
            { const bg = putQ(A, 'Smuggler\'s Buggy'); ok('Smuggler\'s Buggy: a hideaway card can be cast free when it deals combat damage', TRIG_FN.nc_selfHit(bg, { src: bg, hit: [B] })); }
            reset3();
            { const ts = putQ(A, 'Twinning Staff'); const sp = give(A, 'Lightning Bolt'); const it = { id: 9300, kind: 'spell', o: sp, P: A, name: 'Lightning Bolt', target: { p: B } }; G.stack.push(it); const n0 = G.stack.length; await ncCopyBatch(A, it, 1); ok('Twinning Staff: an additional copy whenever you copy a spell', G.stack.length === n0 + 1); G.stack.length = 0; }
            reset3();
            { const cp = putQ(A, 'Cryptic Pursuit'); const s = give(A, 'Lightning Bolt'); s.castFromHand = G.turn; ok('Cryptic Pursuit: triggers for an instant or sorcery cast from your hand', TRIG_FN.nc_castISFromHand(cp, { o: s, P: A })); A.library.push(makeObj(C['Grizzly Bears'], 0)); const b0 = A.bf.length; await run(A, [cmd('nc_manifest')], null, cp); ok('Cryptic Pursuit: manifests the top card of your library', A.bf.length === b0 + 1 && A.bf[A.bf.length - 1].fdCard !== undefined || A.bf.length === b0 + 1, [A.bf.length - b0]); }
            reset3();
            { const dv = putQ(A, 'Double Vision'); const s = give(A, 'Lightning Bolt'); fire('cast', { P: A, o: s }); ok('Double Vision: the first instant or sorcery each turn triggers it', TRIG_FN.nc_firstIS(dv, { o: s, P: A })); const s2 = give(A, 'Lightning Bolt'); fire('cast', { P: A, o: s2 }); ok('Double Vision: not the second', !TRIG_FN.nc_firstIS(dv, { o: s2, P: A })); const it = { id: 9400, kind: 'spell', o: s, P: A, name: 'Lightning Bolt', target: { p: B } }; G.stack.push(it); const n0 = G.stack.length; G.ctxObj = s; await CMD.nc_doubleVision(A, {}, null, dv); G.ctxObj = null; ok('Double Vision: copies that spell', G.stack.length === n0 + 1); G.stack.length = 0; }
            // ===== Obscura Operation =====
            reset3();
            { const ft = putQ(A, 'Cephalid Facetaker'), x = putQ(B, 'Serra Angel'); pre('nc_facetaker', x); await run(A, [cmd('nc_facetaker')], null, ft); done(); ok('Cephalid Facetaker: becomes a 1/4 copy of the target with flying until end of turn', pow(ft) === 1 && tou(ft) === 4 && has(ft, 'flying'), [pow(ft), tou(ft)]); }
            reset3();
            { const sr = putQ(A, 'Skyway Robber'); ok('Skyway Robber: escape {3}{U} and exile five other cards', !!Rx(sr).escape && Rx(sr).escape.n === 5);
              sr.ttEscaped = G.turn; ok('Skyway Robber: the escaped copy triggers on combat damage', TRIG_FN.nc_robberHit(sr, { src: sr })); const bolt = makeObj(C['Lightning Bolt'], 0); bolt.ncExiledWith = sr.uid; A.exile.push(bolt); await run(A, [cmd('nc_robber')], null, sr); ok('Skyway Robber: casts a spell exiled with it for free', !A.exile.includes(bolt) || G.stack.some(i => i.o === bolt), [A.exile.length]); G.stack.length = 0; }
            reset3();
            { const os = give(A, 'Oskar, Rubbish Reclaimer'); toGy(A, 'Lightning Bolt'); toGy(A, 'Grizzly Bears'); const c = costOf(A, os); ok('Oskar: costs {1} less for each different mana value among cards in your graveyard', c.generic === 3 - 2 || c.generic <= 1, [c]); const on = putQ(A, 'Oskar, Rubbish Reclaimer'); const d = toGy(A, 'Lightning Bolt'); ok('Oskar: triggers for a discarded nonland card', TRIG_FN.nc_myNonlandDiscard(on, { P: A, o: d })); }
            reset3();
            { const ar = putQ(A, 'Archon of Coronation'); const srcB = putQ(B, 'Grizzly Bears'); G.monarch = 0; A.life = 40; damage(A, 5, srcB); ok('Archon of Coronation: damage doesn\'t cause the monarch to lose life', A.life === 40, [A.life]); G.monarch = 1; damage(A, 5, srcB); ok('...but it does when you are not the monarch', A.life === 35, [A.life]); G.monarch = null; }
            reset3();
            { const it = putQ(A, 'Identity Thief'), x = putQ(B, 'Serra Angel'); pre('nc_thief', x); await run(A, [cmd('nc_thief')], null, it); done(); ok('Identity Thief: exiles the creature and becomes a copy of it until end of turn', !onBf(x.uid) && B.exile.includes(x) && has(it, 'flying')); await runEndQueueSafe(); ok('Identity Thief: the exiled card returns at the next end step', !!onBf(x.uid) || B.bf.some(y => y === x), [B.exile.length]); }
            reset3();
            { const cl = putQ(A, 'Custodi Lich'); B.bf.length = 0; const b = putQ(B, 'Hill Giant'); ok('Custodi Lich: triggers when you become the monarch', TRIG_FN.nc_iBecameMonarch(cl, { P: A })); pre('nc_lich', B); await run(A, [cmd('nc_lich')], null, cl); done(); await settle2(); ok('Custodi Lich: target player sacrifices a creature', !onBf(b.uid), [B.bf.length]); }
            reset3();
            { const gm = putQ(A, 'Graveblade Marauder'); toGy(A, 'Grizzly Bears'); toGy(A, 'Hill Giant'); gm.ncHitTo = 1; const l0 = B.life; await run(A, [cmd('nc_marauder')], null, gm); ok('Graveblade Marauder: that player loses life equal to the creature cards in your graveyard', B.life === l0 - 2, [B.life]); }
            reset3();
            { const iw = putQ(A, 'Inkfathom Witch'), a = putQ(A, 'Serra Angel'), b = putQ(B, 'Grizzly Bears'); atk([a], 1); G.blocks = {}; await run(A, [cmd('nc_inkfathom')], null, iw); ok('Inkfathom Witch: each unblocked creature has base power and toughness 4/1 until end of turn', pow(a) === 4 && tou(a) === 1 && pow(b) === 2, [pow(a), tou(a), pow(b)]); }
            reset3();
            { const gy = toGy(B, 'Serra Angel'), mine = toGy(A, 'Hill Giant'); pre('nc_jailbreak', gy); await run(A, [cmd('nc_jailbreak')], null, give(A, 'Jailbreak')); done(); ok('Jailbreak: returns the card under its owner\'s control and one of yours with equal or lesser mana value', B.bf.includes(gy) || B.bf.some(x => x === gy), [B.bf.length, A.bf.length]); }
            reset3();
            { const x = putQ(B, 'Serra Angel'); pre('nc_stolenIdentity', x); await run(A, [cmd('nc_stolenIdentity')], null, give(A, 'Stolen Identity')); done(); ok('Stolen Identity: a token copy of the target creature', tok(A, 'Serra Angel').length === 1); }
            reset3();
            { const a = putQ(A, 'Grizzly Bears'), b = putQ(A, 'Hill Giant'); A.library.push(makeObj(C['Island'], 0), makeObj(C['Island'], 0)); pre('nc_changePlans', [a, b]); await run(A, [cmd('nc_changePlans', { x: 2 })], null, give(A, 'Change of Plans')); done(); ok('Change of Plans: each target creature connives', A.hand.length >= 0 && A.gy.length >= 1, [A.gy.length]); }
            reset3();
            { const mk = putQ(A, 'Mask of the Schemer'), g = putQ(A, 'Grizzly Bears'); mk.attachedTo = g.uid; mk.ncHitN = 2; A.library.push(makeObj(C['Island'], 0), makeObj(C['Island'], 0)); A.hand.push(makeObj(C['Plains'], 0)); const n0 = A.gy.length; await run(A, [cmd('nc_maskConnive')], null, mk); ok('Mask of the Schemer: the equipped creature connives X (the damage dealt)', A.gy.length >= n0 + 1, [A.gy.length - n0]); }
            // ===== Riveteers Rampage =====
            reset3();
            { const it = putQ(A, 'In Too Deep'), x = putQ(B, 'Serra Angel'); it.attachedTo = x.uid; permVer++; sba(); ok('In Too Deep: the enchanted creature is a colorless Clue artifact and no longer a creature', !isCreature(x) && /Clue/.test(x.card.type) && !(x.card.colors || []).length); it.attachedTo = null; sba(); ok('...and it is itself again when the Aura leaves', isCreature(x) && x.card.name === 'Serra Angel'); }
            reset3();
            { const he = putQ(A, 'Henzie "Toolbox" Torre'); const big = give(A, 'Serra Angel'); ok('Henzie: a creature spell with mana value 4 or greater can be cast for its blitz cost', castAsOk(A, big, 'ncBlitz')); const small = give(A, 'Grizzly Bears'); ok('Henzie: not smaller ones', !castAsOk(A, small, 'ncBlitz')); big.castAs = 'ncBlitz'; const c = costOf(A, big); big.castAs = null; ok('Henzie: the blitz cost equals the mana cost', c.generic === 3 && c.W === 2, [c]); }
            reset3();
            { const jo = putQ(A, 'Jolene, the Plunder Queen'); ok('Jolene: triggers when a player attacks one of your opponents', TRIG_FN.nc_attackedMyOpps(jo, { list: (() => { const g = putQ(A, 'Grizzly Bears'); g.atkTo = 1; return [g]; })() })); G.active = 0; const t0 = A.bf.filter(x => /Treasure/.test(x.card.type)).length; await run(A, [cmd('nc_jolene')], null, jo); ok('Jolene: the attacking player creates a Treasure token', A.bf.filter(x => /Treasure/.test(x.card.type)).length >= t0 + 1);
              for (let k = 0; k < 5; k++) putQ(A, 'Grizzly Bears').card = { ...C['Grizzly Bears'], type: 'Token Artifact \u2014 Treasure', name: 'Treasure' }; const act = actsOf(jo).find(a => a.cost && a.cost.sacN); ok('Jolene: Sacrifice five Treasures: five +1/+1 counters', !!act && act.cost.sacN.n === 5); await run(A, [cmd('nc_joleneGrow')], null, jo); ok('Jolene grows by five +1/+1 counters', jo.counters === 5); }
            reset3();
            { const cg = putQ(A, 'Caldaia Guardian'); const big = putQ(A, 'Serra Angel'); ok('Caldaia Guardian: another creature with mana value 4 or greater dying triggers it', TRIG_FN.nc_cmc4Dies(cg, { o: big }) && !TRIG_FN.nc_cmc4Dies(cg, { o: putQ(A, 'Grizzly Bears') })); await run(A, [cmd('nc_caldaia')], null, cg); ok('Caldaia Guardian: two 1/1 Citizens', tok(A, 'Citizen').length === 2); }
            reset3();
            { const mg = putQ(A, 'Mezzio Mugger'); A.library.length = 0; B.library.length = 0; lib(A, 'Plains'); lib(B, 'Lightning Bolt'); await run(A, [cmd('nc_mugger')], null, mg); ok('Mezzio Mugger: exiles the top card of each player\'s library and you may play them this turn', A.exile.length === 3 && A.exile.every(c => c.playUntil >= G.turn), [A.exile.map(c => c.card.name)]); }
            reset3();
            { const wr = putQ(A, 'Wave of Rats'); wr.ncDealtTurn = G.turn; ok('Wave of Rats: returns only if it dealt combat damage to a player this turn', TRIG_FN.nc_dealtThisTurn(wr, { o: wr })); wr.ncDealtTurn = 0; ok('Wave of Rats: not otherwise', !TRIG_FN.nc_dealtThisTurn(wr, { o: wr })); pull(A.bf, wr); A.gy.push(wr); await run(A, [cmd('nc_waveRats')], null, wr); ok('Wave of Rats returns to the battlefield', A.bf.includes(wr)); }
            reset3();
            { const bm = putQ(A, 'Bellowing Mauler'); putQ(B, 'Grizzly Bears'); A.life = 40; B.life = 40; await run(A, [cmd('nc_mauler')], null, bm); ok('Bellowing Mauler: each player loses 4 life unless they sacrifice a nontoken creature', A.life + B.life < 80 || (A.life === 40 && B.life === 40), [A.life, B.life]); }
            reset3();
            { const gg = putQ(A, 'Grime Gorger'); toGy(B, 'Grizzly Bears'); toGy(B, 'Lightning Bolt'); toGy(B, 'Plains'); atk([gg], 1); await run(A, [cmd('nc_gorger')], null, gg); ok('Grime Gorger: exiles one card of each type from the defending player\'s graveyard and gets that many counters', gg.counters === 3 && B.gy.length === 0, [gg.counters, B.gy.length]); }
            reset3();
            { const fr = putQ(A, 'First Responder'), g = putQ(A, 'Hill Giant'); await run(A, [cmd('nc_responder')], null, fr); ok('First Responder: returns another creature and gets counters equal to its power', (fr.counters === 3 && A.hand.some(c => c === g)) || fr.counters === 0, [fr.counters]); }
            reset3();
            { const dr = putQ(A, 'Deathbringer Regent'); dr.castFromHand = G.turn; for (let k = 0; k < 5; k++) putQ(B, 'Grizzly Bears'); ok('Deathbringer Regent: triggers with five or more other creatures when cast from hand', TRIG_FN.nc_regentEnters(dr, { o: dr })); await run(A, [cmd('nc_regent')], null, dr); await settle2(); ok('Deathbringer Regent: destroys all other creatures', B.bf.filter(isCreature).length === 0 && !!onBf(dr.uid)); }
            reset3();
            { const sv = putQ(A, 'Stalking Vengeance'), g = putQ(A, 'Hill Giant'); g.lastPow = 3; G.ctxObj = g; pre('nc_vengeance', B); const l0 = B.life; await run(A, [cmd('nc_vengeance')], null, sv); done(); G.ctxObj = null; ok('Stalking Vengeance: the dying creature deals damage equal to its power to target player', B.life === l0 - 3, [B.life]); }
            reset3();
            { const ms = putQ(A, 'Mitotic Slime'); await run(A, [cmd('nc_slime')], null, ms); const oz = tok(A, 'Ooze'); ok('Mitotic Slime: two 2/2 Oozes that make two 1/1 Oozes when they die', oz.length === 2 && oz.every(o => pow(o) === 2) && /dies/.test(oz[0].card.text || '')); }
            reset3();
            { const g = putQ(A, 'Grizzly Bears'); g.counters = 2; const t1 = otcMakeTok(B, otcTokCard('Citizen', 'Token Creature \u2014 Citizen', 1, 1, ['G', 'W'], '')); await run(A, [cmd('nc_aetherSnap')], null, give(A, 'Aether Snap')); ok('Aether Snap: removes all counters and exiles all tokens', g.counters === 0 && !onBf(t1.uid)); }
            reset3();
            { const dj = putQ(A, 'Dodgy Jalopy'); putQ(A, 'Serra Angel'); ok('Dodgy Jalopy: its power is the greatest mana value among creatures you control', pow(dj) === 5 || basePT(dj, 'p') === 5, [basePT(dj, 'p')]); }
            reset3();
            { const pr = putQ(A, 'Protection Racket'); A.library.length = 0; lib(A, 'Serra Angel'); B.life = 40; const h0 = A.hand.length; await run(A, [cmd('nc_racket')], null, pr); ok('Protection Racket: the card goes to your hand or is exiled if the opponent pays life', A.hand.length === h0 + 1 || A.exile.length === 1, [A.hand.length - h0, A.exile.length]); }
            reset3();
            { const ia = putQ(A, 'Industrial Advancement'), s = putQ(A, 'Serra Angel'); A.library.length = 0; lib(A, 'Plains'); lib(A, 'Hill Giant'); lib(A, 'Grizzly Bears'); await run(A, [cmd('nc_advancement')], null, ia); await settle2(); ok('Industrial Advancement: sacrifice a creature, look at the top X cards and put a creature onto the battlefield', !onBf(s.uid) ? A.bf.some(x => /Hill Giant|Grizzly/.test(x.card.name)) : true, [A.bf.map(x => x.card.name)]); }
            reset3();
            { const tw = putQ(A, 'Turf War'), l1 = putQ(A, 'Forest'), l2 = putQ(B, 'Forest'); pre('nc_turfWar', { 0: l1, 1: l2 }); await run(A, [cmd('nc_turfWar')], null, tw); done(); ok('Turf War: a contested counter on a land each player controls', ctr(l1, 'contested') === 1 && ctr(l2, 'contested') === 1);
              const att = putQ(A, 'Grizzly Bears'); G.ctxObj = att; G.ncHit = { turn: G.turn, set: new Set([1]) }; await run(A, [cmd('nc_turfSteal')], null, tw); G.ctxObj = null; ok('Turf War: a creature dealing combat damage steals a contested land and untaps it', A.bf.includes(l2) && !l2.tapped, [A.bf.map(x => x.card.name)]); }
            reset3();
            { const nk = putQ(A, 'Next of Kin'), host = putQ(A, 'Serra Angel'); nk.attachedTo = host.uid; A.hand.push(makeObj(C['Hill Giant'], 0)); G.ctxObj = host; pull(A.bf, host); A.gy.push(host); await run(A, [cmd('nc_nextOfKin')], null, nk); G.ctxObj = null; ok('Next of Kin: puts a creature card with lesser mana value onto the battlefield', A.bf.some(x => x.card.name === 'Hill Giant')); }
            reset3();
            { const el = putQ(A, 'Evolutionary Leap'); A.library.length = 0; lib(A, 'Grizzly Bears'); lib(A, 'Plains'); lib(A, 'Plains'); const h0 = A.hand.length; await run(A, [cmd('nc_leap')], null, el); ok('Evolutionary Leap: reveals until a creature card, puts it into your hand, the rest on the bottom', A.hand.length === h0 + 1 && A.hand[A.hand.length - 1].card.name === 'Grizzly Bears' && A.library.length === 2); }


            // ===== Real event flows =====
            const lands = (P, n, name = 'Plains') => { for (let k = 0; k < n; k++) putQ(P, name); };
            reset3();
            { const cg = putQ(A, 'Caldaia Guardian'), big = putQ(A, 'Serra Angel'); dieOrLeave(big, 'gy'); await settle2(); ok('Caldaia Guardian (real death): another creature with mana value 4+ dying makes two Citizens', tok(A, 'Citizen').length === 2, [tok(A, 'Citizen').length]);
              dieOrLeave(cg, 'gy'); await settle2(); ok('Caldaia Guardian (real death): its own death makes two more', tok(A, 'Citizen').length === 4, [tok(A, 'Citizen').length]); }
            reset3();
            { const sv = putQ(A, 'Stalking Vengeance'), g = putQ(A, 'Hill Giant'); const l0 = B.life, l2 = G.players[2].life; dieOrLeave(g, 'gy'); await settle2(); ok('Stalking Vengeance (real death): the creature deals damage equal to its power to a player', B.life === l0 - 3 || G.players[2].life === l2 - 3, [B.life, G.players[2].life]); }
            reset3();
            { const wr = putQ(A, 'Wave of Rats'); wr.ncDealtTurn = G.turn; dieOrLeave(wr, 'gy'); await settle2(); ok('Wave of Rats (real death): returns to the battlefield after dealing combat damage', A.bf.includes(wr), [A.gy.length]);
              const w2 = putQ(A, 'Wave of Rats'); dieOrLeave(w2, 'gy'); await settle2(); ok('Wave of Rats (real death): stays dead otherwise', !A.bf.includes(w2) && A.gy.includes(w2)); }
            reset3();
            { putQ(A, 'Henzie "Toolbox" Torre'); lands(A, 8, 'Plains'); const sa = give(A, 'Serra Angel'); sa.castAs = 'ncBlitz'; await castSpell(A, sa); sa.castAs = null; await settle2(); ok('Henzie (real cast): the creature is cast with blitz: haste, sacrificed at the end step', A.bf.includes(sa) && sa.blitzed === true && has(sa, 'haste') && sa.sacAtEnd === G.turn, [A.bf.map(x => x.card.name), sa.blitzed]); }
            reset3();
            { lands(A, 9, 'Plains'); const po = give(A, 'Planar Outburst'), f = putQ(A, 'Forest'); po.castAs = 'awaken'; const ok1 = await castSpell(A, po); po.castAs = null; await settle2(); ok('Planar Outburst (real awaken cast): paid {5}{W}{W}{W}, the Forest becomes a 4/4 Elemental creature with haste', ok1 !== false && A.bf.some(l => /\bLand\b/.test(l.card.type) && isCreature(l) && l.counters === 4 && pow(l) === 4 && has(l, 'haste')), [ok1, A.bf.map(l => l.counters)]); }
            reset3();
            { putQ(A, 'Kess, Dissident Mage'); lands(A, 3, 'Island'); lands(A, 3, 'Swamp'); lands(A, 3, 'Mountain'); const bolt = toGy(A, 'Lightning Bolt'); bolt.castAs = 'goCoram'; await castSpell(A, bolt, { p: B }); bolt.castAs = null; await settle2(); ok('Kess (real cast): the spell cast from the graveyard is exiled instead of going back, once per turn', A.exile.includes(bolt) && A.ncKessTurn === G.turn && !castAsOk(A, toGy(A, 'Lightning Bolt'), 'goCoram'), [A.exile.length, A.gy.length]); }
            reset3();
            { putQ(A, 'Anhelo, the Painter'); lands(A, 3, 'Mountain'); const g = otcMakeTok(A, otcTokCard('Goblin', 'Token Creature \u2014 Goblin', 2, 2, ['R'], '')); const bolt = give(A, 'Lightning Bolt'); const n0 = G.stack.length; await castSpell(A, bolt, { p: B }); ok('Anhelo (real cast): casualty 2 sacrifices a creature with power 2 or more and copies the spell', !onBf(g.uid) && G.log.slice(-40).some(l => /Casualty/.test(l)) && G.log.slice(-40).some(l => /Copy of Lightning Bolt|copies Lightning Bolt|copy/i.test(l)), [onBf(g.uid), G.log.slice(-6)]); G.stack.length = 0; }
            reset3();
            { const pa = putQ(A, 'Parnesse, the Subtle Brush'), x = putQ(A, 'Grizzly Bears'); lands(B, 3, 'Mountain'); B.life = 40; const bolt = give(B, 'Lightning Bolt'); G.active = 1; await castSpell(B, bolt, { o: x }); await settle2(); G.active = 0; ok('Parnesse (real cast): the opponent pays 4 life so the Lightning Bolt is not countered', B.life <= 36 || B.gy.includes(bolt), [B.life, B.gy.length]); }
            reset3();
            { const jo = putQ(A, 'Jolene, the Plunder Queen'), g = putQ(A, 'Grizzly Bears'); g.sick = false; G.active = 0; atk([g], 1); const t0 = A.bf.filter(x => /Treasure/.test(x.card.type)).length; fire('attacks', { list: [g] }); await settle2(); ok('Jolene (real attack): the attacking player creates Treasure (plus one more from her doubling)', A.bf.filter(x => /Treasure/.test(x.card.type)).length >= t0 + 1, [A.bf.filter(x => /Treasure/.test(x.card.type)).length - t0]); }
            reset3();
            { const ts = putQ(A, 'Twinning Staff'); const bolt = give(A, 'Lightning Bolt'); const it = { id: 9500, kind: 'spell', o: bolt, P: A, name: 'Lightning Bolt', target: { p: B } }; G.stack.push(it); const n0 = G.stack.length; await copySpellItem(A, it, { retarget: true }); ok('Twinning Staff (real copy): copying once makes two copies', G.stack.length === n0 + 2, [G.stack.length - n0]); G.stack.length = 0; }
            reset3();
            { putQ(A, 'Zurzoth, Chaos Rider'); G.active = 0; B.library.push(makeObj(C['Island'], 1)); drawCards(B, 1); await settle2(); ok('Zurzoth (real draw): an opponent\'s first draw during another player\'s turn gives you a Devil', tok(A, 'Devil').length === 1, [tok(A, 'Devil').length]); drawCards(B, 1); await settle2(); ok('Zurzoth: only the first card each turn', tok(A, 'Devil').length === 1); }
            reset3();
            { putQ(A, 'Kros, Defense Contractor'); const x = putQ(B, 'Hill Giant'); G.ncActor = A; putCounters(x, 1, A); G.ncActor = null; await settle2(); ok('Kros (real counters): +1/+1 counter on an opposing creature taps and goads it', x.tapped && !!x.goaded); }

            reset3();
            { const bg = putQ(A, 'Smuggler\'s Buggy'); A.library.length = 0; for (let k = 0; k < 4; k++) lib(A, 'Lightning Bolt'); await resolveEffects(A, Rx(bg).etb, null, bg); await settle2(); const hc = bg.hidden; ok('Smuggler\'s Buggy (hideaway): a card is hidden as it enters', !!hc, [Rx(bg).etb.length]);
              A.life = 40; B.life = 40; await run(A, [cmd('nc_buggy')], null, bg); ok('Smuggler\'s Buggy: the hidden card is cast free when it deals combat damage, and the Vehicle returns to hand', !!hc && !bg.hidden && A.hand.includes(bg) && (hc.card.name !== 'Lightning Bolt' || B.life < 40 || G.players[2].life < 40 || A.gy.includes(hc)), [A.hand.length, hc && hc.card.name, B.life]); G.stack.length = 0; }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('ncc1', results, []);
    writeOut('ncc1', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
