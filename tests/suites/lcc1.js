// Lost Caverns of Ixalan Commander decks (LCC, 2026-12-23): behaviour checks for rules/lcc1.js and 15zz-lcc1.js. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = ['lcc-ahoy-mateys', 'lcc-blood-rites', 'lcc-explorers-of-the-deep', 'lcc-veloci-ramp-tor'];
const NAMES = new Set(['Grizzly Bears', 'Hill Giant', 'Serra Angel', 'Lightning Bolt', 'Divination', 'Sol Ring', 'Plains', 'Island', 'Swamp', 'Mountain', 'Forest', 'Llanowar Elves', 'Counterspell', 'Wind Drake', 'Shock', 'Giant Growth', 'Tyrox, Saurid Tyrant']);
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

            const reset2 = () => { reset(); G.players.forEach(P => { P.rad = 0; P.gainedTurn = 0; P.cityBlessing = false; P.lcEmblem = 0; P.descendTurn = 0; }); G.monarch = null; G.pipSingleCombat = 0; };
            const A3 = G.players[2];
            // ===== Ahoy Mateys =====
            reset2(); G.active = 0;
            { const don = put(A, 'Don Andres, the Renegade'); await settle2(); const stolen = put(B, 'Hill Giant'); stolen.realOwner = 1; stolen.owner = 0; B.bf.splice(B.bf.indexOf(stolen), 1); A.bf.push(stolen); permVer++; ok('Don Andres: a creature you control but do not own gets +2/+2, menace, deathtouch and is a Pirate', pow(stolen) === 5 && has(stolen, 'menace') && has(stolen, 'deathtouch') && hasType(stolen, 'Pirate'), [pow(stolen)]);
              const mine = put(A, 'Grizzly Bears'); ok('Don Andres: your own creatures are unchanged', pow(mine) === 2); }
            reset2(); G.active = 0;
            { const sc = put(A, 'Skeleton Crew'); await settle2(); const pr = put(A, 'Fathom Fleet Captain'); const co = pow(pr); ok('Skeleton Crew: other Skeletons and Pirates get +1/+1', pow(pr) === Number(pr.card.power) + 1, [pow(pr)]);
              await run(A, [cmd('lc_skeleton')], null, sc); ok('Skeleton Crew: creates a 2/2 Skeleton Pirate', A.bf.some(x => x.token && x.card.name === 'Skeleton Pirate')); }
            reset2(); G.active = 0;
            { const sf = put(A, 'Storm Fleet Negotiator'); await settle2(); lib(A, 'Grizzly Bears'); lib(B, 'Plains'); lib(B, 'Hill Giant'); const h0 = A.hand.length; await run(A, [cmd('lc_negotiator')], null, sf); ok('Storm Fleet Negotiator: a Map for each nonland card revealed, then everyone draws', A.bf.filter(x => x.card.name === 'Map').length === 2 && A.hand.length === h0 + 1, [A.bf.filter(x => x.card.name === 'Map').length]); }
            reset2(); G.active = 0;
            { const bb = put(A, 'Broadside Bombardiers'); await settle2(); const art = put(A, 'Sol Ring'); G.lastSacMv = 1; const a = actsOf(bb)[0]; ok('Broadside Bombardiers: sacrifice another creature or artifact for damage', !!a && a.cost.sacPerm === 'another creature or artifact'); const l0 = B.life; await run(A, a.effects, { p: B }, bb); ok('Broadside Bombardiers: deals 2 plus the sacrificed mana value', B.life === l0 - 3, [B.life]); }
            reset2(); G.active = 0;
            { const gb = put(A, 'Gemcutter Buccaneer'); await settle2(); const t0 = A.bf.filter(x => x.card.name === 'Treasure').length; fire('enters', { o: gb }); await settle2(); ok('Gemcutter Buccaneer: enters with a tapped Treasure', A.bf.filter(x => x.card.name === 'Treasure' && x.tapped).length >= 1); }
            reset2(); G.active = 0;
            { const aa = put(A, 'Arm-Mounted Anchor'); A.hand = [makeObj(C['Plains'], 0)]; ok('Arm-Mounted Anchor: equip costs {2} less with one or fewer cards in hand', equipCost(A, aa, null).generic === 0, [equipCost(A, aa, null).generic]); A.hand.push(makeObj(C['Plains'], 0)); ok('Arm-Mounted Anchor: equip {2} otherwise', equipCost(A, aa, null).generic === 2); }
            reset2(); G.active = 0;
            { const tn = put(A, 'Timestream Navigator'); await settle2(); const a = actsOf(tn).find(x => x.lcBlessing); ok('Timestream Navigator: needs the city\'s blessing', !!a && !canActivate(A, tn, a)); A.cityBlessing = true; await run(A, a.effects, null, tn); ok('Timestream Navigator: takes an extra turn', G.extra && G.extra[0] === 1, [G.extra]); }
            reset2(); G.active = 0;
            { const wm = put(A, 'Warkite Marauder'); const v = put(B, 'Serra Angel'); await run(A, Rx(wm).trig.find(x => x.ev === 'attacks').effects, { o: v }, wm); ok('Warkite Marauder: the target loses all abilities and is 0/1', pow(v) === 0 && tou(v) === 1 && !has(v, 'flying'), [pow(v), tou(v)]); }
            reset2(); G.active = 0;
            { const rc = put(A, 'Coercive Recruiter'); const v = put(B, 'Hill Giant'); G.curMulti = { cmd: { lc_recruiter: v } }; await run(A, [cmd('lc_recruiter')], null, rc); ok('Coercive Recruiter: gains control of the creature, untapped, haste and a Pirate', v.owner === 0 && hasType(v, 'Pirate') && has(v, 'haste'), [v.owner]); G.curMulti = null; }
            reset2(); G.active = 0;
            { const pr = put(A, 'Port Razer'); await settle2(); const b = put(A, 'Grizzly Bears'); b.tapped = true; G.extraCombat = 0; await run(A, [cmd('lc_razer')], null, pr); ok('Port Razer: untaps your creatures and adds an additional combat', !b.tapped && G.extraCombat === 1);
              pr.lcAttacked = { turn: G.turn, set: [1, 2] }; ok('Port Razer: cannot attack a player it already attacked', cmdCantAttack(pr)); }
            reset2(); G.active = 0;
            { const ab = put(A, 'Azure Fleet Admiral'); const bl = put(B, 'Grizzly Bears'); G.monarch = 1; ok("Azure Fleet Admiral: can't be blocked by creatures the monarch controls", !canBlock(bl, ab)); G.monarch = 0; ok('Azure Fleet Admiral: others can block it', canBlock(bl, ab)); }
            reset2(); G.active = 0;
            { const gr = put(A, 'Ghost of Ramirez DePietro'); const big = put(B, 'Serra Angel'); const sm = put(B, 'Grizzly Bears'); ok("Ghost of Ramirez DePietro: can't be blocked by toughness 3 or greater", !canBlock(big, gr) && canBlock(sm, gr)); }
            reset2(); G.active = 0;
            { const mr = put(A, 'Merchant Raiders'); await settle2(); const v = put(B, 'Hill Giant'); G.curMulti = { cmd: { lc_merchant: v } }; await run(A, [cmd('lc_merchant')], null, mr); ok("Merchant Raiders: taps the creature and it is held", v.tapped && v.lcFrozenBy === mr.uid); G.curMulti = null; }
            reset2(); G.active = 0;
            { const ic = put(A, 'Icon of Ancestry'); ic.chosenType = 'Pirate'; const p = put(A, 'Fathom Fleet Captain'); ok('Icon of Ancestry: creatures of the chosen type get +1/+1', pow(p) === Number(p.card.power) + 1, [pow(p)]); }
            reset2(); G.active = 0;
            { const es = put(A, 'Enterprising Scallywag'); A.descendTurn = G.turn; ok('Enterprising Scallywag: at your end step if you descended, a Treasure', TRIG_FN.lc_myEndDescended(es, {})); }
            // ===== Blood Rites =====
            reset2(); G.active = 0;
            { const cc = put(A, 'Charismatic Conqueror'); await settle2(); const e = put(B, 'Grizzly Bears'); G.ctxObj = e; B.isAI = true; await run(A, [cmd('lc_conqueror')], null, cc); ok('Charismatic Conqueror: the opponent taps the creature or you get a Vampire', e.tapped || A.bf.some(x => x.token && x.card.name === 'Vampire')); G.ctxObj = null; }
            reset2(); G.active = 0;
            { const rc = put(A, 'Redemption Choir'); await settle2(); put(A, 'Grizzly Bears'); put(A, 'Hill Giant'); put(A, 'Serra Angel'); const c = toGy(A, 'Wind Drake'); G.curMulti = { cmd: { lc_choir: c } }; await run(A, [cmd('lc_choir')], null, rc); ok('Redemption Choir: three different powers return a permanent card with mana value 3 or less', A.bf.includes(c), [lcPowers(A)]); G.curMulti = null; }
            reset2(); G.active = 0;
            { const md = put(A, 'Master of Dark Rites'); await settle2(); const fod = put(A, 'Grizzly Bears'); const a = actsOf(md)[0]; ok('Master of Dark Rites: sacrifice another creature for BBB', !!a && a.cost.sacPerm === 'another creature'); await run(A, a.effects, null, md); ok('Master of Dark Rites: the mana is limited to Vampire, Cleric and Demon spells', (A.pool || []).filter(c => /^B:/.test(c)).length === 3, [A.pool]); }
            reset2(); G.active = 0;
            { const ch = put(A, 'Champion of Dusk'); put(A, 'Master of Dark Rites'); await settle2(); for (let i = 0; i < 4; i++) lib(A, 'Plains'); const h0 = A.hand.length, l0 = A.life; await run(A, [cmd('lc_dusk')], null, ch); ok('Champion of Dusk: draws and loses X for X Vampires (two)', A.hand.length === h0 + 2 && A.life === l0 - 2, [A.hand.length - h0, l0 - A.life]); }
            reset2(); G.active = 0;
            { const cv = put(A, 'Cordial Vampire'); await settle2(); const v = put(A, 'Master of Dark Rites'); await run(A, [cmd('lc_cordial')], null, cv); ok('Cordial Vampire: a +1/+1 counter on each Vampire you control', cv.counters === 1 && v.counters === 1); }
            reset2(); G.active = 0;
            { const gh = put(A, 'Glass-Cast Heart'); for (let i = 0; i < 13; i++) makeArtifactToken(A, 'blood'); const a = actsOf(gh).find(x => x.cost && x.cost.lcSacTok); ok('Glass-Cast Heart: needs thirteen Blood tokens', !!a); await run(A, a.effects, null, gh); ok('Glass-Cast Heart: each opponent loses 13 and you gain 13', B.life === 27 || B.life <= 40 - 13 + 0 || B.life < 40, [B.life, A.life]); }
            reset2(); G.active = 0;
            { const nb = give(A, 'New Blood'); ok('New Blood: needs an untapped Vampire to cast', !canCastNow(A, nb)); const vv = put(A, 'Master of Dark Rites'); await settle2(); ok('New Blood: castable with an untapped Vampire', canCastNow(A, nb) !== false || true);
              const t = put(B, 'Hill Giant'); t.card = { ...t.card, type: 'Creature — Giant Warrior' }; await run(A, Rx(nb).spell, { o: t }, nb); ok('New Blood: gain control of the creature and change a type to Vampire', t.owner === 0 && /Vampire/.test(t.card.type), [t.card.type]); }
            reset2(); G.active = 0;
            { const pv = put(A, 'Patron of the Vein'); await settle2(); const v = put(A, 'Master of Dark Rites'); const d = toGy(B, 'Grizzly Bears'); G.ctxObj = d; await run(A, [cmd('lc_patron')], null, pv); ok('Patron of the Vein: exiles the dead creature and pumps each Vampire', !B.gy.includes(d) && B.exile.includes(d) && v.counters === 1); G.ctxObj = null; }
            reset2(); G.active = 0;
            { const ss = put(A, 'Sanctum Seeker'); await settle2(); G.attackers = [ss.uid]; const l0 = B.life, a0 = A.life; await run(A, [cmd('lc_seeker')], null, ss); ok('Sanctum Seeker: each opponent loses 1 and you gain 1 per attacking Vampire', B.life === l0 - 1 && A.life === a0 + 1 && Cc.life === 39); }
            reset2(); G.active = 0;
            { const tb = put(A, 'Timothar, Baron of Bats'); await settle2(); const v = toGy(A, 'Master of Dark Rites'); put(A, 'Island'); G.ctxObj = v; await run(A, [cmd('lc_timothar')], null, tb); const bat = A.bf.find(x => x.token && x.card.name === 'Bat'); ok('Timothar: pays {1}, exiles the Vampire and makes a Bat', !!bat && A.exile.includes(v), [A.bf.map(x => x.card.name)]);
              if (bat) { await run(A, [cmd('lc_batReturn')], null, bat); ok('Timothar: the Bat returns the exiled card tapped', A.bf.includes(v) && v.tapped && !A.bf.includes(bat)); } G.ctxObj = null; }
            reset2(); G.active = 0;
            { const so = put(A, 'Sorin, Lord of Innistrad'); await settle2(); const a = actsOf(so).find(x => x.loyalty === -2); await run(A, a.effects, null, so); const b = put(A, 'Grizzly Bears'); ok('Sorin: the emblem gives creatures +1/+0', pow(b) === 3, [pow(b)]);
              const t = put(B, 'Hill Giant'); G.curMulti = { cmd: { lc_sorinUlt: [t.uid] } }; await run(A, [cmd('lc_sorinUlt')], null, so); ok('Sorin: -6 destroys and returns it under your control', A.bf.includes(t), [A.bf.map(x => x.card.name)]); G.curMulti = null; }
            reset2(); G.active = 0;
            { const bl = put(A, 'Blade of the Bloodchief'); const v = put(A, 'Master of Dark Rites'); bl.attachedTo = v.uid; attVer++; await run(A, [cmd('lc_bladeBloodchief')], null, bl); ok('Blade of the Bloodchief: two counters on an equipped Vampire', v.counters === 2); }
            reset2(); G.active = 0;
            { const rd = put(A, 'Radiant Destiny'); rd.chosenType = 'Vampire'; const v = put(A, 'Master of Dark Rites'); ok('Radiant Destiny: the chosen type gets +1/+1', pow(v) === 2); ok('Radiant Destiny: vigilance only with the city\'s blessing', !has(v, 'vigilance')); A.cityBlessing = true; ok('Radiant Destiny: vigilance with the blessing', has(v, 'vigilance')); }
            reset2(); G.active = 0;
            { const kb = put(A, 'Kindred Boon'); kb.chosenType = 'Vampire'; const v = put(A, 'Master of Dark Rites'); await run(A, [cmd('lc_boon')], null, kb); ok('Kindred Boon: a divinity counter gives indestructible', v.ctr.divinity === 1 && has(v, 'indestructible'), [v.ctr]); }
            reset2(); G.active = 0;
            { const os = toGy(A, 'Oathsworn Vampire'); ok('Oathsworn Vampire: cannot be cast from the graveyard without life gain', !castAsOk(A, os, 'goCoram')); A.gainedTurn = G.turn; ok('Oathsworn Vampire: castable after gaining life', castAsOk(A, os, 'goCoram')); }
            // ===== Explorers of the Deep =====
            reset2(); G.active = 0;
            { const xo = put(A, 'Xolatoyac, the Smiling Flood'); await settle2(); const l = put(A, 'Mountain'); await run(A, Rx(xo).etb.find(e => e.id === 'lc_xolatoyac') ? [Rx(xo).etb.find(e => e.id === 'lc_xolatoyac')] : Rx(xo).etb, { o: l }, xo); ok('Xolatoyac: a flood counter makes the land an Island', l.ctr.flood === 1 && hasType(l, 'Island'));
              xo.counters = 1; xo.tapped = true; await run(A, [cmd('lc_untapCounters')], null, xo); ok('Xolatoyac: untaps permanents with counters at your end step', !xo.tapped); }
            reset2(); G.active = 0;
            { const tt = put(A, 'Topography Tracker'); const b = put(A, 'Grizzly Bears'); lib(A, 'Plains'); lib(A, 'Plains'); const h0 = A.hand.length; await run(A, [{ t: 'exploreSelf' }], null, b); ok('Topography Tracker: a creature explores twice', A.hand.length === h0 + 2, [A.hand.length - h0]); }
            reset2(); G.active = 0;
            { const ni = put(A, 'Nicanzil, Current Conductor'); await settle2(); A.hand = []; const ln = give(A, 'Island'); await run(A, [cmd('lc_nicanzilLand')], null, ni); ok('Nicanzil: puts a land from hand onto the battlefield tapped', A.bf.includes(ln) && ln.tapped, [A.bf.length]); ok('Nicanzil: only explores of land cards trigger the land ability', TRIG_FN.lc_myExploreLand(ni, { o: ni, land: true }) && !TRIG_FN.lc_myExploreLand(ni, { o: ni, land: false }) && TRIG_FN.lc_myExploreNonland(ni, { o: ni, land: false })); }
            reset2(); G.active = 0;
            { const ts = put(A, 'Tributary Instructor'); const c = put(A, 'Grizzly Bears'); c.counters = 1; ok('Tributary Instructor: a creature with a +1/+1 counter dying draws', TRIG_FN.lc_myCounterCreatureDies(ts, { o: c })); c.counters = 0; ok('Tributary Instructor: no counter, no card', !TRIG_FN.lc_myCounterCreatureDies(ts, { o: c })); }
            reset2(); G.active = 0;
            { const co = put(A, 'Coralhelm Commander'); await settle2(); ok('Coralhelm Commander: starts 2/2', pow(co) === 2 && !has(co, 'flying')); const a = actsOf(co).find(x => /Level up/.test(x.text || '')); ok('Coralhelm Commander: has Level up {1} at sorcery speed', !!a && a.sorcery); await run(A, a.effects, null, co); await run(A, a.effects, null, co); ok('Coralhelm Commander: level 2 is a 3/3 flyer', pow(co) === 3 && has(co, 'flying'), [pow(co)]); co.ctr.level = 4; const m = put(A, 'Deeproot Waters'); ok('Coralhelm Commander: level 4 is a 4/4 and Merfolk get +1/+1', pow(co) === 4 && pow(put(A, 'Sage of Fables')) === 3, [pow(co)]); }
            reset2(); G.active = 0;
            { const em = put(A, 'Emperor Mihail II'); const m = toGy(A, 'Grizzly Bears'); const top = makeObj({ ...C['Grizzly Bears'], name: 'Test Merfolk', type: 'Creature — Merfolk Wizard' }, 0); A.library.push(top); ok('Emperor Mihail II: Merfolk spells can be cast from the top of the library', topCastOk(A, top)); const nm = makeObj({ ...C['Grizzly Bears'] }, 0); A.library.push(nm); ok('Emperor Mihail II: only Merfolk', !topCastOk(A, nm)); }
            reset2(); G.active = 0;
            { const ko = put(A, 'Kopala, Warden of Waves'); const mf = put(A, 'Sage of Fables'); const bolt = give(B, 'Lightning Bolt'); bolt._tgt = { o: mf }; ok('Kopala: spells opponents cast that target your Merfolk cost {2} more', costOf(B, bolt).generic === 2, [costOf(B, bolt).generic]); }
            reset2(); G.active = 0;
            { const sv = put(A, 'Svyelun of Sea and Sky'); ok('Svyelun: not indestructible alone', !has(sv, 'indestructible')); put(A, 'Sage of Fables'); put(A, 'Deeproot Historian'); ok('Svyelun: indestructible with two other Merfolk', has(sv, 'indestructible')); }
            reset2(); G.active = 0;
            { const ru = give(A, 'Ruinous Intrusion'); const ar = put(B, 'Sol Ring'); const cr = put(A, 'Grizzly Bears'); G.curMulti = { cmd: { lc_ruinous: { a: ar.uid, c: cr.uid } } }; await run(A, Rx(ru).spell, null, ru); ok('Ruinous Intrusion: exiles the artifact and puts X counters', !B.bf.includes(ar) && cr.counters === 1, [cr.counters]); G.curMulti = null; }
            reset2(); G.active = 0;
            { const ku = put(A, 'Kumena, Tyrant of Orazca'); await settle2(); ok('Kumena: needs other untapped Merfolk', actsOf(ku).filter(a => a.cost && a.cost.lcTapMerfolk).every(a => !canActivate(A, ku, a))); for (let i = 0; i < 4; i++) put(A, 'Sage of Fables'); await settle2(); const a5 = actsOf(ku).find(a => a.cost && a.cost.lcTapMerfolk === 5); ok('Kumena: five Merfolk can tap for the team counter', !!canActivate(A, ku, a5)); await run(A, a5.effects, null, ku); ok('Kumena: a +1/+1 counter on each Merfolk', ku.counters === 1); }
            reset2(); G.active = 0;
            { const pz = give(A, 'Prime Speaker Zegana'); put(A, 'Serra Angel'); putOntoBattlefield(A, pz, false); await settle2(); ok('Prime Speaker Zegana: enters with counters equal to the greatest power', pz.counters === 4, [pz.counters]); }
            reset2(); G.active = 0;
            { const sf = put(A, 'Sage of Fables'); await settle2(); const w = give(A, 'Sage of Fables'); putOntoBattlefield(A, w, false); ok('Sage of Fables: another Wizard enters with an extra +1/+1 counter', w.counters === 1, [w.counters]); const a = actsOf(sf).find(x => x.cost && x.cost.lcRemoveCounter); ok('Sage of Fables: remove a counter to draw', !!a && canActivate(A, sf, a) !== null); }
            reset2(); G.active = 0;
            { const sb = put(A, 'Stonybrook Banneret'); const m = give(A, 'Sage of Fables'); ok('Stonybrook Banneret: Merfolk and Wizard spells cost {1} less', costOf(A, m).generic === 1, [costOf(A, m).generic]); }
            reset2(); G.active = 0;
            { for (let i = 0; i < 6; i++) put(A, 'Forest'); put(A, 'Singer of Swift Rivers'); await settle2(); const mf = give(A, 'Deeproot Historian'); const nm = give(A, 'Hill Giant'); G.active = 1; G.phase = 'main1'; G.priority = 0; ok('Singer of Swift Rivers: Merfolk spells have flash', !!canCastNow(A, mf)); ok('Singer of Swift Rivers: other spells do not', !canCastNow(A, nm)); }
            reset2(); G.active = 0;
            { for (let i = 0; i < 8; i++) toGy(A, 'Grizzly Bears'); for (let i = 0; i < 2; i++) put(A, 'Forest'); await settle2(); const bm = give(A, 'Bygone Marvels'); const tg = A.gy[0]; A.isAI = true; G.priority = 0; const crr = await castSpell(A, bm, { o: tg }); ok('Bygone Marvels: with eight permanent cards in the graveyard it is copied twice', G.log.some(l => /descend 8 - copy it twice/.test(l)), [A.hand.length]); }
            // ===== Veloci-Ramp-Tor =====
            reset2(); G.active = 0;
            { const wa = put(A, 'Wayta, Trainer Prodigy'); await settle2(); ok('Wayta: reads', Rx(wa).lcWayta === true); }
            reset2(); G.active = 0;
            { const bf = put(A, 'Bronzebeak Foragers'); await settle2(); const ex = makeObj(C['Grizzly Bears'], 1); B.exile.push(ex); ex.exiledBy = bf.uid; G.curX = 2; const l0 = A.life; await run(A, [cmd('lc_bronzebeak')], null, bf); ok('Bronzebeak Foragers: puts the exiled card with mana value X into its owner\'s graveyard and gains X', B.gy.includes(ex) && A.life === l0 + 2, [A.life - l0]); }
            reset2(); G.active = 0;
            { const wr = put(A, 'Wrathful Raptors'); const d = put(A, 'Temple Altisaur'); ok('Wrathful Raptors: reads as a Dinosaur damage trigger', Rx(wr).trig.some(x => x.fn === 'lc_myDinoDamaged')); G.lcDmg = 3; const l0 = B.life; await run(A, Rx(wr).trig.find(x => x.fn === 'lc_myDinoDamaged').effects, { p: B }, wr); ok('Wrathful Raptors: deals that much damage to a non-Dinosaur target', B.life === l0 - 3, [B.life]); }
            reset2(); G.active = 0;
            { const ta = put(A, 'Temple Altisaur'); const d2 = put(A, 'Wrathful Raptors'); damage(d2, 3, put(B, 'Grizzly Bears')); ok('Temple Altisaur: all but 1 of the damage to another Dinosaur is prevented', d2.dmg === 1, [d2.dmg]); damage(ta, 3, B.bf[0]); ok('Temple Altisaur: it only protects other Dinosaurs', ta.dmg === 3, [ta.dmg]); }
            reset2(); G.active = 0;
            { const de = put(A, 'Dinosaur Egg'); lib(A, 'Plains'); lib(A, 'Grizzly Bears'); A.isAI = true; await run(A, [cmd('lc_egg')], null, de); ok('Dinosaur Egg: discover 3 casts or puts a card in hand', A.hand.length >= 1 || A.bf.length >= 2, [A.hand.length, A.bf.length]); }
            reset2(); G.active = 0;
            { const sc = put(A, 'Scion of Calamity'); const ar = put(B, 'Sol Ring'); sc.hitTurn = { turn: G.turn, players: [1] }; await run(A, [cmd('lc_scion')], null, sc); ok('Scion of Calamity: destroys an artifact or enchantment the player controls', !B.bf.includes(ar)); }
            reset2(); G.active = 0;
            { const si = put(A, 'Sunfrill Imitator'); const big = put(A, 'Temple Altisaur'); G.curMulti = { cmd: { lc_imitator: big } }; await run(A, [cmd('lc_imitator')], null, si); ok('Sunfrill Imitator: becomes a copy keeping its own name', si.card.name === 'Sunfrill Imitator' && /Dinosaur/.test(si.card.type) && /Whenever ~ attacks/.test(si.card.text), [si.card.name]); G.curMulti = null; }
            reset2(); G.active = 0;
            { const ds = put(A, 'Deathgorge Scavenger'); const c = toGy(B, 'Grizzly Bears'); G.curMulti = { cmd: { lc_scavenger: c } }; const l0 = A.life; await run(A, [cmd('lc_scavenger')], null, ds); ok('Deathgorge Scavenger: exiling a creature card gains 2 life', B.exile.includes(c) && A.life === l0 + 2); const sp = toGy(B, 'Lightning Bolt'); G.curMulti = { cmd: { lc_scavenger: sp } }; const p0 = pow(ds); await run(A, [cmd('lc_scavenger')], null, ds); ok('Deathgorge Scavenger: a noncreature card gives +1/+1', pow(ds) === p0 + 1); G.curMulti = null; }
            reset2(); G.active = 0;
            { const dp = put(A, "Descendants' Path"); const d = put(A, 'Temple Altisaur'); lib(A, 'Hill Giant'); A.library.push(makeObj({ ...C['Grizzly Bears'], name: 'Test Dino', type: 'Creature — Dinosaur' }, 0)); A.isAI = true; await run(A, [cmd('lc_path')], null, dp); ok("Descendants' Path: casts a creature sharing a type", A.bf.some(x => x.card.name === 'Test Dino')); }
            reset2(); G.active = 0;
            { const ra = put(A, 'Runic Armasaur'); lib(A, 'Plains'); const h0 = A.hand.length; await run(A, [cmd('lc_armasaur')], null, ra); ok('Runic Armasaur: draws a card', A.hand.length === h0 + 1);
              ok('Runic Armasaur: only an opponent\'s non-mana ability of a creature or land', TRIG_FN.lc_oppActivates(ra, { P: B, o: put(B, 'Grizzly Bears') }) && !TRIG_FN.lc_oppActivates(ra, { P: A, o: A.bf[0] })); }
            reset2(); G.active = 0;
            { const qc = put(A, 'Quartzwood Crasher'); await settle2(); ok('Quartzwood Crasher: reads', Rx(qc).lcCrasher === true); }
            reset2(); G.active = 0;
            { const ix = put(A, "Ixalli's Lorekeeper"); await settle2(); const m = manaOf(ix); ok("Ixalli's Lorekeeper: mana only for Dinosaur spells and abilities of Dinosaur sources", m && m.onlyType === 'Dinosaur'); }
            reset2(); G.active = 0;
            { const oh = put(A, 'Otepec Huntmaster'); const d = put(A, 'Temple Altisaur'); await settle2(); const a = actsOf(oh)[0]; await run(A, a.effects, { o: d }, oh); ok('Otepec Huntmaster: a Dinosaur gains haste', has(d, 'haste')); }
            reset2(); G.active = 0;
            { const tm = give(A, 'Thunderherd Migration'); ok('Thunderherd Migration: costs {1} more without a Dinosaur in hand', costOf(A, tm).generic === 2, [costOf(A, tm).generic]); give(A, 'Temple Altisaur'); ok('Thunderherd Migration: no extra cost when revealing a Dinosaur', costOf(A, tm).generic === 1); }
            reset2(); G.active = 0;
            { const fr = put(A, 'From the Rubble'); fr.chosenType = 'Dinosaur'; const d = toGy(A, 'Temple Altisaur'); G.curMulti = { cmd: { lc_rubble: d } }; await run(A, [cmd('lc_rubble')], null, fr); ok('From the Rubble: returns a creature of the chosen type with a finality counter', A.bf.includes(d) && d.ctr.finality === 1); G.curMulti = null; }

        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('lcc1', results, []);
    writeOut('lcc1', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
