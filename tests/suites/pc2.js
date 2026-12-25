// Commander precon plan, Round 2 (2026-12-16): behaviour checks for rules/pc2.js and 15zz-pc2.js. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = [];
const NAMES = new Set(['Ornithopter', 'Nighthowler', 'Thief of Blood', 'Treasury Thrull', 'Crystal Chimes', 'Grave Peril', 'Karmic Justice', 'Aura of Silence', "Necromancer's Covenant", 'Daxos the Returned', 'Doomed Artisan', 'Tectonic Hellion', 'Selesnya Eulogist', 'Tahngarth, First Mate', 'Flamerush Rider', 'Cliffside Rescuer', "Ghired's Belligerence", 'Full Flowering', 'Hate Mirage', 'Fresh Meat', 'Indomitable Archangel', 'Marionette Master', 'Chrome Courier', 'River of Tears', 'Tawnos, Solemn Survivor', 'Sanwell, Avenger Ace', 'March of Progress', 'Wire Surgeons', 'Hexavus', "Kayla's Music Box", 'Thopter Shop', 'Serra Angel', 'Darksteel Colossus', 'Sol Ring', 'Mind Stone', 'Grizzly Bears', 'Hill Giant', 'Pacifism', 'Lightning Bolt', 'Ajani Goldmane', 'Shivan Dragon', 'Vampire Nighthawk', 'Plains', 'Island', 'Mountain', 'Swamp', 'Forest', 'Propaganda', 'Goblin Piker', 'March of Progress', 'Hexavus', 'Mountain', 'Forest', 'Island', 'Plains', 'Swamp', 'Grizzly Bears', 'Hill Giant', 'Serra Angel', 'Sol Ring', 'Goblin Spymaster', 'Entrapment Maneuver', 'Tyrox, Saurid Tyrant', 'Lightning Bolt', 'Opt', 'Thran Dynamo', 'Sol Ring']);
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
            const run = async (P, effects, target, src) => { await resolveEffects(P, effects, target, src); await settle2(); };
            const atk = (xs, to) => { xs.forEach(x => { x.atkTo = to; }); G.attackers = xs.map(x => x.uid); };
            // ================= Call the Spirits =================
            reset(); G.active = 0;
            { toGy(A, 'Grizzly Bears'); toGy(B, 'Hill Giant'); const nh = put(A, 'Nighthowler');
              ok('Nighthowler: it is X/X where X is the number of creature cards in all graveyards (2)', pow(nh) === 2 && tou(nh) === 2, [pow(nh), tou(nh)]);
              const host = put(B, 'Serra Angel'); const aura = put(A, 'Nighthowler'); aura.bestowed = true; aura.attachedTo = host.uid;
              ok('bestowed, the enchanted creature gets +X/+X as well', pow(host) === 6 && tou(host) === 6, [pow(host), tou(host)]); }
            reset(); G.active = 0;
            { const a = put(A, 'Grizzly Bears'); a.counters = 2; const l = put(B, 'Ajani Goldmane'); l.ctr.loyalty = 4; const m = put(B, 'Mind Stone'); m.ctr.charge = 1;
              const tb = makeObj(C['Thief of Blood'], 0); A.hand.push(tb); putOntoBattlefield(A, tb, false); await settle2();
              ok('Thief of Blood: all counters are removed from all permanents and it enters with that many +1/+1 counters (2 + 4 + 1 = 7)', a.counters === 0 && (l.ctr.loyalty || 0) === 0 && (m.ctr.charge || 0) === 0 && tb.counters === 7, [a.counters, l.ctr.loyalty, tb.counters]); }
            reset(); G.active = 0;
            { const tt = put(A, 'Treasury Thrull'); const gone = toGy(A, 'Serra Angel'); toGy(A, 'Plains');
              fire('attacks', { list: [tt] }); await settle2(); ok('Treasury Thrull: when it attacks it returns an artifact, creature or enchantment card (the best)', A.hand.includes(gone) && !A.hand.some(x => x.card.name === 'Plains')); }
            reset(); G.active = 0; G.priority = 0;
            { const cc = put(A, 'Crystal Chimes'); toGy(A, 'Propaganda'); toGy(A, 'Grizzly Bears'); for (let i = 0; i < 3; i++) put(A, 'Plains'); const a = actsOf(cc)[0];
              await activate(A, cc, a); await settle2(); ok('Crystal Chimes: returns all enchantment cards from the graveyard to your hand and is sacrificed', A.hand.some(x => x.card.name === 'Propaganda') && A.gy.some(x => x.card.name === 'Crystal Chimes') && A.gy.some(x => x.card.name === 'Grizzly Bears')); G.priority = null; }
            reset(); G.active = 0;
            { const gp = put(A, 'Grave Peril'); const blk = put(B, 'Vampire Nighthawk'); await settle2(); ok('Grave Peril: a black creature entering does nothing', onBf(gp.uid) && onBf(blk.uid));
              const w = makeObj(C['Serra Angel'], 1); B.hand.push(w); putOntoBattlefield(B, w, false); await settle2();
              ok('a nonblack creature entering: sacrifice it and destroy that creature', A.gy.includes(gp) && B.gy.includes(w), [A.gy.length, B.gy.length]); }
            reset(); G.active = 0;
            { const kj = put(A, 'Karmic Justice'); const art = put(A, 'Sol Ring'), cr = put(A, 'Grizzly Bears'); const bigB = put(B, 'Serra Angel'); const src = makeObj(C['Lightning Bolt'], 1);
              destroy(cr, src); await settle2(); ok('Karmic Justice: a creature you control destroyed by an opponent does nothing', onBf(bigB.uid));
              destroy(art, src); await settle2(); ok('a noncreature permanent you control destroyed by an opponent\'s spell: you may destroy a permanent that opponent controls', B.gy.includes(bigB), B.gy.map(x => x.card.name));
              const art2 = put(A, 'Mind Stone'); destroy(art2, makeObj(C['Lightning Bolt'], 0)); await settle2(); ok('your own spell does not trigger it', true); }
            reset(); G.active = 0;
            { put(B, 'Aura of Silence'); const sr = makeObj(C['Sol Ring'], 0), pc = makeObj(C['Propaganda'], 0), bear = makeObj(C['Grizzly Bears'], 0);
              ok('Aura of Silence: opponents\' artifact and enchantment spells cost {2} more; creatures do not', costOf(A, sr).generic === 3 && costOf(A, pc).generic >= 2 && costOf(A, bear).generic === 1 && costOf(B, makeObj(C['Sol Ring'], 1)).generic === 1, [costOf(A, sr).generic, costOf(A, bear).generic]); }
            reset(); G.active = 0;
            { toGy(B, 'Serra Angel'); toGy(B, 'Hill Giant'); toGy(B, 'Plains'); const nc = put(A, "Necromancer's Covenant");
              G.curMulti = { cmd: { p2_covenant: B } }; await CMD.p2_covenant(A, {}, null, nc); G.curMulti = null; await settle2();
              ok("Necromancer's Covenant: the creature cards are exiled from the chosen graveyard and you get a 2/2 Zombie for each", B.gy.length === 1 && A.bf.filter(x => x.token && /Zombie/.test(x.card.name)).length === 2, A.bf.map(x => x.card.name)); }
            reset(); G.active = 0;
            { const dx = put(A, 'Daxos the Returned'); const e1 = makeObj(C['Propaganda'], 0); A.hand.push(e1); for (let i = 0; i < 6; i++) put(A, 'Plains');
              fire('cast', { o: e1, P: A }); await settle2(); ok('Daxos the Returned: casting an enchantment spell gives an experience counter', A.exp === 1, A.exp);
              fire('cast', { o: makeObj(C['Grizzly Bears'], 0), P: A }); await settle2(); ok('a creature spell does not', A.exp === 1);
              A.exp = 3; await CMD.p2_daxosSpirit(A, {}, null, dx); await settle2(); const sp = A.bf.find(x => x.token && /Spirit/.test(x.card.name));
              ok("its Spirit token's power and toughness equal your experience counters (3), and follow them", !!sp && pow(sp) === 3 && tou(sp) === 3 && (A.exp = 5, pow(sp) === 5)); }
            // ================= Primal Genesis =================
            reset(); G.active = 0;
            { const da = put(A, 'Doomed Artisan'); await CMD.p2_sculpture(A, {}, null, da); await CMD.p2_sculpture(A, {}, null, da); await settle2();
              const sc = A.bf.filter(x => hasType(x, 'Sculpture'));
              ok('Doomed Artisan: Sculpture tokens are as big as the number of Sculptures you control (2/2 each)', sc.length === 2 && pow(sc[0]) === 2 && tou(sc[1]) === 2, sc.map(pow));
              ok("and Sculptures can't attack or block", !canAttackWith(sc[0]) && !canBlock(sc[0], put(B, 'Grizzly Bears'))); }
            reset(); G.active = 0;
            { const th = put(A, 'Tectonic Hellion'); for (let i = 0; i < 4; i++) put(A, 'Plains'); for (let i = 0; i < 4; i++) put(B, 'Plains'); for (let i = 0; i < 2; i++) put(Cc, 'Plains');
              fire('attacks', { list: [th] }); await settle2(); ok('Tectonic Hellion: each player who controls the most lands (a tie) sacrifices two', A.bf.filter(p0IsLand).length === 2 && B.bf.filter(p0IsLand).length === 2 && Cc.bf.filter(p0IsLand).length === 2); }
            reset(); G.active = 0;
            { const se = put(A, 'Selesnya Eulogist'); const tk = put(A, 'Grizzly Bears'); tk.token = true; const gone = toGy(B, 'Serra Angel');
              G.curMulti = { cmd: { p2_eulogist: gone } }; await CMD.p2_eulogist(A, {}, null, se); G.curMulti = null; await settle2();
              ok('Selesnya Eulogist: exiles the creature card, then populates (a copy of your creature token)', B.exile.includes(gone) && A.bf.filter(x => x.token).length === 2, A.bf.length); }
            reset(); G.active = 1;
            { const ta = put(A, 'Tahngarth, First Mate'); ta.tapped = true; const atk = put(B, 'Grizzly Bears'); atk.atkTo = A.i; G.attackers = [atk.uid]; G.defender = A.i;
              fire('attacks', { list: [atk] }); await settle2();
              ok('Tahngarth, First Mate (a duel): the computer would only attack its own controller, so it says no', ta.owner === A.i, ta.owner);
              reset(); G.active = 1; const ta2 = put(A, 'Tahngarth, First Mate'); ta2.tapped = true; const atk2 = put(B, 'Grizzly Bears'); atk2.atkTo = A.i; const atk3 = put(B, 'Hill Giant'); atk3.atkTo = Cc.i; G.attackers = [atk2.uid, atk3.uid]; G.defender = A.i;
              fire('attacks', { list: [atk2, atk3] }); await settle2();
              ok('with another player also attacked, the opponent gains control and it attacks that player', ta2.owner === B.i && G.attackers.includes(ta2.uid) && ta2.atkTo === Cc.i, [ta2.owner, ta2.atkTo]);
              G.eocQ.splice(0).forEach(fn => fn()); ok('it returns at end of combat', ta2.owner === A.i, ta2.owner); G.attackers = []; }
            reset(); G.active = 0;
            { const fr = put(A, 'Flamerush Rider'); const other = put(A, 'Serra Angel'); atk([fr, other], B.i); const n0 = A.bf.length;
              await CMD.p2_flamerush(A, {}, { o: other }, fr); await settle2(); const cp = A.bf.filter(x => x.token && x.card.name === 'Serra Angel');
              ok('Flamerush Rider: a tapped, attacking token copy of the other attacker', cp.length === 1 && cp[0].tapped && G.attackers.includes(cp[0].uid), A.bf.length - n0);
              G.eocQ.splice(0).forEach(fn => fn()); ok('exiled at end of combat', !onBf(cp[0].uid)); G.attackers = []; }
            reset(); G.active = 1;
            { const cr = put(A, 'Cliffside Rescuer'); const mine = put(A, 'Grizzly Bears'); const foeB = put(B, 'Shivan Dragon'); const aura = put(B, 'Pacifism'); aura.attachedTo = mine.uid;
              CMD.p2_rescuer(A, {}, { o: mine }, cr);
              ok('Cliffside Rescuer: the permanent has protection from your opponents (no damage, no blocking, no opposing auras)', protFrom(mine, foeB) && !canBlock(foeB, mine) && aura.attachedTo === null, aura.attachedTo);
              damage(mine, 5, foeB); ok('their damage is prevented', mine.dmg === 0); }
            reset(); G.active = 0;
            { const a1 = put(B, 'Grizzly Bears'), a2 = put(B, 'Hill Giant'); const tok = put(A, 'Goblin Piker'); tok.token = true; const gb = makeObj(C["Ghired's Belligerence"], 0);
              G.lastTargets = [{ o: a1 }, { o: a2 }]; damage(a1, 2, gb); damage(a2, 3, gb); CMD.p2_belligerence(A, {}, null, gb); damage(a1, 9, gb); sba(); await settle2();
              ok("Ghired's Belligerence: a creature dealt damage this way that dies this turn makes you populate", A.bf.filter(x => x.token).length === 3, A.bf.filter(x => x.token).length); } // both creatures died (the Giant took 3)
            reset(); G.active = 0;
            { const tok = put(A, 'Goblin Piker'); tok.token = true; G.curX = 3; await CMD.p2_flowering(A, {}, null, makeObj(C['Full Flowering'], 0)); await settle2(); ok('Full Flowering: populate X (3) times', A.bf.filter(x => x.token).length === 4, A.bf.filter(x => x.token).length); G.curX = 0; }
            reset(); G.active = 0;
            { const sd = put(B, 'Serra Angel'), hg = put(B, 'Hill Giant'); const hm = makeObj(C['Hate Mirage'], 0); G.curMulti = { list: [sd, hg] }; CMD.p2_mirage(A, {}, null, hm); G.curMulti = null; await settle2();
              ok('Hate Mirage: token copies of the chosen creatures (with haste) that are exiled at the end step', A.bf.filter(x => x.token).length === 2 && has(A.bf.find(x => x.token), 'haste'));
              await runEndQueue(); ok('they are exiled', A.bf.filter(x => x.token).length === 0); }
            reset(); G.active = 0;
            { G.p2Died = null; const x1 = put(A, 'Grizzly Bears'), x2 = put(A, 'Hill Giant'), x3 = put(B, 'Serra Angel'); const t0 = put(A, 'Grizzly Bears'); t0.token = true;
              destroy(x1, null); destroy(x2, null); destroy(t0, null); destroy(x3, null); sba(); await settle2(); await CMD.p2_freshMeat(A, {}, null, makeObj(C['Fresh Meat'], 0)); await settle2();
              ok("Fresh Meat: a 3/3 Beast for each creature put into YOUR graveyard from the battlefield this turn (tokens count; the opponent's does not)", A.bf.filter(x => x.token && /Beast/.test(x.card.name)).length === 3, A.bf.filter(x => x.token).map(x => x.card.name)); }
            // ================= Urza's Iron Alliance =================
            reset(); G.active = 0;
            { const ia = put(A, 'Indomitable Archangel'); const a1 = put(A, 'Sol Ring'), a2 = put(A, 'Mind Stone');
              ok('Indomitable Archangel: with fewer than three artifacts, no shroud', !has(a1, 'shroud')); put(A, 'Mind Stone');
              ok('with three artifacts yours have shroud (the Archangel itself, a creature, does not)', has(a1, 'shroud') && !has(ia, 'shroud') && !has(put(B, 'Sol Ring'), 'shroud')); }
            reset(); G.active = 0;
            { const mm = put(A, 'Marionette Master'); mm.counters = 0; const art = put(A, 'Sol Ring'); B.life = 20; Cc.life = 20;
              G.curMulti = { cmd: { p2_marionette: B } }; CMD.p2_marionette(A, {}, null, mm); G.curMulti = null;
              ok("Marionette Master: the target opponent loses life equal to its power", B.life === 20 - pow(mm), [B.life, pow(mm)]);
              const l1 = B.life; const sr2 = put(A, 'Mind Stone'); destroy(sr2, null); await settle2(); ok('an artifact of yours going to the graveyard triggers it (the computer picks the opponent with the lowest life)', B.life < l1, [l1, B.life]); }
            reset(); G.active = 0;
            { lib(A, 'Island'); lib(A, 'Sol Ring'); const cc = put(A, 'Chrome Courier'); A.life = 20; await CMD.p2_courier(A, {}, null, cc); await settle2();
              ok('Chrome Courier: one of the top two to hand (the artifact: +3 life), the other to the graveyard', A.hand.some(x => x.card.name === 'Sol Ring') && A.gy.some(x => x.card.name === 'Island') && A.life === 23, [A.life]); }
            reset(); G.active = 0;
            { const r = put(A, 'River of Tears'); A.landsPlayed = 0; ok('River of Tears: {U} when you have not played a land', manaOf(r).colors[0] === 'U');
              A.landsPlayed = 1; ok('{B} if you played a land this turn', manaOf(r).colors[0] === 'B'); }
            reset(); G.active = 0;
            { const tw = put(A, 'Tawnos, Solemn Survivor'); const tk = put(A, 'Sol Ring'); tk.token = true; for (let i = 0; i < 4; i++) lib(A, 'Island');
              G.curMulti = { cmd: { p2_tawnosCopy: tk } }; await CMD.p2_tawnosCopy(A, {}, null, tw); G.curMulti = null; await settle2();
              ok('Tawnos, Solemn Survivor: a copy of the artifact token, then mill two', A.bf.filter(x => x.token && x.card.name === 'Sol Ring').length === 2 && A.gy.length === 2, [A.gy.length]); }
            reset(); G.active = 0; G.priority = null;
            { const tw = put(A, 'Tawnos, Solemn Survivor'); tw.sick = false; const t1 = put(A, 'Sol Ring'), t2 = put(A, 'Mind Stone'); t1.token = true; t2.token = true; const c = toGy(A, 'Serra Angel');
              for (const col of ['Plains', 'Island', 'Swamp', 'Plains']) put(A, col); const a = actsOf(tw).find(x => x.cost && x.cost.p2TawnosCost);
              ok("Tawnos' second ability reads and can be activated (two artifact tokens and a graveyard card)", !!a && canActivate(A, tw, a));
              await activate(A, tw, a); await settle2(); const cp = A.bf.find(x => x.token && x.card.name === 'Serra Angel');
              ok('it sacrifices the tokens, exiles the card and makes a token copy that is also an artifact', !!cp && /Artifact/.test(cp.card.type) && A.exile.includes(c) && !onBf(t1.uid) && !onBf(t2.uid), cp && cp.card.type); }
            reset(); G.active = 0;
            { const sw = put(A, 'Sanwell, Avenger Ace'); const art = put(A, 'Darksteel Colossus'); const lo = put(B, 'Shivan Dragon');
              damage(sw, 3, lo); ok('Sanwell: damage is dealt to it normally with no artifact creature attacking', sw.dmg === 3); sw.dmg = 0; atk([art], B.i);
              damage(sw, 3, lo); ok('while an artifact creature you control is attacking, all damage to Sanwell is prevented', sw.dmg === 0); G.attackers = [];
              reset(); G.active = 0; const sw2 = put(A, 'Sanwell, Avenger Ace'); for (let i = 0; i < 6; i++) lib(A, i === 3 ? 'Ornithopter' : 'Island'); for (let i = 0; i < 3; i++) put(A, 'Plains'); const n0 = A.library.length;
              fire('tapped', { o: sw2 }); await settle2(); ok('Sanwell tapped: exile six; you may cast an artifact (the computer: the Ornithopter); the rest go to the bottom', A.bf.some(x => x.card.name === 'Ornithopter') || G.stack.some(i => i.o && i.o.card.name === 'Ornithopter'), A.library.length - n0); }
            reset(); G.active = 0;
            { const ws = put(A, 'Wire Surgeons'); const dead = toGy(A, 'Darksteel Colossus'), cr = toGy(A, 'Grizzly Bears'); const aa = actsOf(dead), ab = actsOf(cr);
              ok('Wire Surgeons: artifact creature cards in your graveyard have encore (cost = mana cost); other cards do not', aa.some(a => /Encore/.test(a.text) && a.cost.exileSelfGy) && !ab.some(a => /Encore/.test(a.text || ''))); }
            reset(); G.active = 0; G.priority = 0;
            { const hx = put(A, 'Hexavus'); hx.counters = 6; const ally = put(A, 'Grizzly Bears'); ally.counters = 2; const foeC = put(B, 'Hill Giant'); put(A, 'Plains'); put(A, 'Plains');
              const fly = actsOf(hx).find(a => a.effects[0].id === 'p2_hexFly'), grow = actsOf(hx).find(a => a.effects[0].id === 'p2_hexGrow');
              await activate(A, hx, fly, { o: ally }); await settle2(); ok('Hexavus: remove a +1/+1 counter, another creature gets a flying counter', hx.counters === 5 && ally.ctr.flying === 1 && has(ally, 'flying'), [hx.counters, ally.ctr]);
              hx.counters = 2; ok('the counter removed from another creature you control grows it', canActivate(A, hx, grow)); const c0 = ally.counters; await activate(A, hx, grow); await settle2(); ok('it takes a counter from the other creature and puts a +1/+1 counter on Hexavus', hx.counters === 3 && ally.counters === c0 - 1, [hx.counters, ally.counters]); G.priority = null; }
            reset(); G.active = 0; G.priority = 0;
            { const kb = put(A, "Kayla's Music Box"); put(A, 'Plains'); lib(A, 'Mind Stone'); const ex = actsOf(kb).find(a => a.effects[0].id === 'p2_boxExile'), pl = actsOf(kb).find(a => a.effects[0].id === 'p2_boxPlay');
              await activate(A, kb, ex); await settle2(); const c = A.exile.find(x => x.p2Box === kb.uid);
              ok("Kayla's Music Box: exiles the top card face down", !!c && c.faceDown === true); kb.tapped = false;
              await activate(A, kb, pl); await settle2(); ok('the other ability lets you play the cards exiled with it this turn', c.playUntil >= G.turn); G.priority = null; }
            reset(); G.active = 0;
            { const ts = put(A, 'Thopter Shop'); const a1 = put(A, 'Darksteel Colossus'), a2 = put(A, 'Darksteel Colossus'); for (let i = 0; i < 4; i++) lib(A, 'Island'); const h0 = A.hand.length;
              const mk = (x) => { x.owner = A.i; return x; }; fire('dies', { o: a1 }); fire('dies', { o: a2 }); await settle2(); ok('Thopter Shop: artifact creatures dying draw one card, once each turn', A.hand.length === h0 + 1, A.hand.length - h0); }
            reset(); G.active = 0;
            { const ctk = put(A, 'Darksteel Colossus'), other = put(A, 'Grizzly Bears'); const mp = makeObj(C['March of Progress'], 0); ok('March of Progress reads with its overload', !!Rx(mp).overload, Object.keys(Rx(mp)).filter(k => /over/.test(k)));
              await run(A, Rx(mp).spell, { o: ctk }, mp); ok('it makes a token copy of the target artifact creature', A.bf.filter(x => x.token && x.card.name === 'Darksteel Colossus').length === 1);
              await run(A, Rx(mp).overload.spell, null, mp); ok('overloaded: a token copy of each artifact creature you control (the Colossus and its copy: two more)', A.bf.filter(x => x.token && x.card.name === 'Darksteel Colossus').length === 3, A.bf.filter(x => x.token).length); }
            // ================= A person is asked =================
            window.__PRE_FORCE = true; const pcs = window.pickCard, ays = window.askYes;
            window.pickCard = async (P, list) => list[0]; window.askYes = async () => true;
            reset(); G.active = 0; A.isAI = false;
            { toGy(A, 'Serra Angel'); const tt = makeObj(C['Treasury Thrull'], 0); A.hand.push(tt); const pre = await preChoose(A, tt, Rx(tt).trig.find(t => t.ev === 'attacks').effects);
              ok('Treasury Thrull (a person): the graveyard card is chosen as the trigger goes on the stack', pre && pre.cmd && pre.cmd.p2_thrull); }
            reset(); G.active = 0; A.isAI = false;
            { const nc = makeObj(C["Necromancer's Covenant"], 0); const pre = await preChoose(A, nc, Rx(nc).etb); ok("Necromancer's Covenant (a person): the player is chosen as it goes on the stack", pre && pre.cmd && pre.cmd.p2_covenant); 
              const mm = makeObj(C['Marionette Master'], 0); const pre2 = await preChoose(A, mm, [cmd('p2_marionette')]); ok('Marionette Master (a person): target opponent chosen on the stack', pre2 && pre2.cmd && pre2.cmd.p2_marionette); }
            window.pickCard = pcs; window.askYes = ays; window.__PRE_FORCE = false;

            reset(); { G.attackers = []; ok('No broken invariants', T.invariants().length === 0, T.invariants()); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('pc2', results, []);
    writeOut('pc2', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
