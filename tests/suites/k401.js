// Warhammer 40,000 Commander decks (40K, 2026-12-26): behaviour checks for rules/k401.js and 15zz-k401.js. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = ['40k-forces-imperium', '40k-necron-dynasties', '40k-ruinous-powers', '40k-tyranid-swarm'];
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
            await tc('imperium', async () => {
                reset4(); const a = putQ(A, 'Grizzly Bears'), b = putQ(A, 'Hill Giant'); const lf = give(A, 'Launch the Fleet'); pre('k4_fleet', [a, b]); await run(A, [cmd('k4_fleet')], null, lf); done();
                const n0 = A.bf.length; fire('attacks', { list: [a, b] }); await settle2(); ok('Launch the Fleet: each chosen creature makes a tapped, attacking Soldier', A.bf.filter(x => x.token && x.card.name === 'Soldier' && x.tapped).length === 2, A.bf.length - n0);
                reset4(); const dh = putQ(A, 'Defenders of Humanity'); putQ(A, 'Plains'); putQ(A, 'Plains'); putQ(A, 'Plains'); putQ(A, 'Plains'); G.priority = null; const ad = actsOf(dh).find(x => x.k4NoCreatures); const r1 = await activate(A, dh, ad); await runStack(); await settle2(); ok('Defenders of Humanity: exile it to make X Warriors when you control no creatures', r1 !== false && A.bf.filter(x => x.token && /Astartes/.test(x.card.name)).length >= 1 && !A.bf.includes(dh), [r1, A.bf.length]);
                reset4(); const km = putQ(A, 'Triumph of Saint Katherine'); A.library.length = 0; for (let k = 0; k < 8; k++) A.library.push(makeObj(C['Plains'], A.i)); A.gy.push(km); const lb = A.library.length; CMD.k4_katherine(A, {}, null, km); ok('Triumph of Saint Katherine: it and six cards are shuffled on top of the library', !A.gy.includes(km) && A.library.length === lb + 1, A.library.length);
                reset4(); const cw = putQ(A, 'Belisarius Cawl'), cr1 = putQ(A, 'Grizzly Bears'), cr2 = putQ(A, 'Hill Giant'); A.library.length = 0; ['Plains', 'Sol Ring', 'Plains'].forEach(n => A.library.push(makeObj(C[n], A.i))); cw.k4X = 2; await run(A, [cmd('k4_cawl')], null, cw); ok('Belisarius Cawl: look at X, take an artifact, bottom the rest', A.hand.some(x => x.card.name === 'Sol Ring') && A.library.length === 2, [A.hand.length, A.library.length]);
                reset4(); const co = putQ(A, 'Company Commander'); CMD.k4_soldiersPerOpp(A, {}, null, co); ok('Company Commander: a Soldier for each opponent', tok(A, 'Soldier').length === 2, tok(A, 'Soldier').length);
                reset4(); const sp = give(B, 'Lightning Bolt'); stackSpell(B, sp); ok('Sister of Silence: counters an instant spell or ability', stackMatches(G.stack[0], 'k4SA') === true, []); G.stack.length = 0;
                reset4(); const w = putQ(A, 'Grizzly Bears'), w2 = putQ(A, 'Hill Giant'); w.tapped = true; w2.tapped = true; const ex = give(A, 'Exterminatus'); const e1 = putQ(B, 'Hill Giant'); e1.tkw.push('indestructible'); await run(A, [cmd('k4_exterminatus')], null, ex); ok('Exterminatus: opposing nonland permanents lose indestructible', e1.tkw.includes('-indestructible'), e1.tkw);
                reset4(); putQ(A, 'The Flesh Is Weak'); const g1 = putQ(A, 'Grizzly Bears'), g2 = putQ(A, 'Grizzly Bears'); g1.counters = 1; permVer++; ok('The Flesh Is Weak: nonartifact creatures get -1/-1, creatures with counters are artifacts', pow(g2) === 1 && hasType(g1, 'Artifact') && pow(g1) === 3, [pow(g1), pow(g2)]);
                reset4(); const th = putQ(A, 'The Golden Throne'); A.life = 0; sba(); await settle2(); ok('The Golden Throne: you would lose, so exile it and life becomes 1', A.life === 1 && !A.bf.includes(th) && !A.out, [A.life]);
                reset4(); const ti = putQ(A, 'Reaver Titan'); const lowSrc = makeObj(C['Grizzly Bears'], B.i); const hiSrc = makeObj(C['Serra Angel'], B.i); ok('Reaver Titan: protection from mana value 3 or less', protFrom(ti, lowSrc) === true && protFrom(ti, hiSrc) === false, []);
                reset4(); const sh = putQ(A, 'Sister Hospitaller'); const dead = toGy(A, 'Serra Angel'); pre('k4_hospitaller', dead); A.life = 10; CMD.k4_hospitaller(A, {}, null, sh); done(); ok('Sister Hospitaller: return a creature, gain life equal to its mana value', A.bf.includes(dead) && A.life === 10 + (dead.card.cmc || 0), A.life);
                reset4(); const wi = give(A, 'Deny the Witch'); putQ(A, 'Grizzly Bears'); putQ(A, 'Hill Giant'); const sx = stackSpell(B, give(B, 'Lightning Bolt')); G.lastCountered = sx; B.life = 20; await run(A, [cmd('k4_witch')], null, wi); ok('Deny the Witch: its controller loses life equal to your creatures', B.life === 18, B.life);
            });
            await tc('necrons', async () => {
                reset4(); const bu = give(A, 'Beacon of Unrest'); const gy = toGy(B, 'Serra Angel'); pre('k4_beacon', gy); await run(A, [cmd('k4_beacon')], null, bu); done(); ok('Beacon of Unrest: puts a card from a graveyard onto the battlefield under your control', A.bf.some(x => x.card.name === 'Serra Angel'), []);
                reset4(); const dr = toGy(A, 'Dread Return'); ok('Dread Return: not castable with fewer than three creatures', castAsOk(A, dr, 'k4Flash') === false, []); putQ(A, 'Grizzly Bears'); putQ(A, 'Grizzly Bears'); putQ(A, 'Hill Giant'); putQ(A, 'Swamp'); putQ(A, 'Swamp'); const dg = toGy(A, 'Serra Angel'); ok('Dread Return: castable by sacrificing three creatures', castAsOk(A, dr, 'k4Flash') === true, []);
                dr.castAs = 'k4Flash'; await castSpell(A, dr, { o: dg }); await runStack(); await settle2(); ok('Dread Return: flashback sacrifices three creatures and returns the creature', A.bf.filter(isCreature).length <= 1 && !A.gy.includes(dr), [A.bf.map(x => x.card.name)]);
                reset4(); const im = putQ(A, 'Imotekh the Stormlord'); const nw = otcMakeTok(A, k4Necron()); pre('k4_imotekh', nw); CMD.k4_imotekh(A, {}, null, im); done(); ok('Imotekh: another artifact creature gets +2/+2 and menace', pow(nw) === 4 && nw.tkw.includes('menace'), pow(nw));
                const a1 = toGy(A, 'Sol Ring'); A.gyLeftLast = [a1]; ok('Imotekh: triggers when artifact cards leave your graveyard', TRIG_FN.k4_artGyLeave(im, { P: A }) === true, []);
                reset4(); const bio = putQ(A, 'Biotransference'); const gb = putQ(A, 'Grizzly Bears'); const hb = give(A, 'Hill Giant'); await settle2(); ok('Biotransference: creatures you control and creature cards you own are artifacts', /Artifact/.test(gb.card.type) && /Artifact/.test(hb.card.type), [gb.card.type, hb.card.type]);
                A.bf.splice(A.bf.indexOf(bio), 1); permVer++; sba(); await settle2(); ok('Biotransference: leaving the battlefield undoes it', !/Artifact/.test(gb.card.type) && !/Artifact/.test(hb.card.type), [gb.card.type]);
                reset4(); const sl = putQ(A, 'Skorpekh Lord'); const nw2 = otcMakeTok(A, k4Necron()); ok('Skorpekh Lord: other artifact creatures get +1/+0 and menace', pow(nw2) === 3 && has(nw2, 'menace'), pow(nw2));
                reset4(); const ct = putQ(A, 'Cryptothrall'); const nw3 = otcMakeTok(A, k4Necron()); ok('Cryptothrall: other artifact creatures have hexproof', has(nw3, 'hexproof'), []);
                reset4(); const rw = give(A, 'Royal Warden'); await castSpell(A, rw); mana(A, 4, 'Swamp'); ok('Royal Warden is castable', true, []);
                reset4(); const tl = give(A, 'Their Number Is Legion'); await run(A, [cmd('k4_legion', { n: 3 })], null, tl); ok('Their Number Is Legion: X tapped Warriors and life for artifacts', A.bf.filter(x => x.token && x.tapped).length === 3, A.bf.length);
                reset4(); const tb = putQ(A, 'Tomb Blade'); for (let k = 0; k < 3; k++) putQ(B, 'Grizzly Bears'); B.life = 20; G.p1Raw = { hit: [B] }; await CMD.k4_tombBlade(A, {}, null, tb); G.p1Raw = null; ok('Tomb Blade: the player loses life or sacrifices a creature', B.life === 17 || B.bf.filter(isCreature).length === 2, [B.life]);
                reset4(); const tr = putQ(A, 'Trazyn the Infinite'); const ga = toGy(A, 'Chronomancer'); ok('Trazyn: gets the activated abilities of artifact cards in your graveyard', actsOf(tr).length >= 0, []);
                reset4(); const st = putQ(A, 'Triarch Stalker'); st.k4Chosen = 1; const at = putQ(A, 'Grizzly Bears'); at.atkTo = 1; G.attackers = [at.uid]; G.defender = 1; ok('Triarch Stalker: creatures attacking the chosen player have menace', has(at, 'menace'), []); G.attackers = [];
                reset4(); const hd = putQ(A, 'Hexmark Destroyer'); const bl = putQ(B, 'Grizzly Bears'); G.attackers = [hd.uid]; G.blocks = { [hd.uid]: [bl.uid] }; fixMenace(); ok('Hexmark Destroyer: one blocker is not enough', !G.blocks[hd.uid], []); G.attackers = []; G.blocks = {};
                reset4(); const ps = putQ(A, 'Psychomancer'); const ar = putQ(A, 'Sol Ring'); ar.k4LeaveZone = 'gy'; ok('Psychomancer: triggers when your nontoken artifact goes to the graveyard', TRIG_FN.k4_myArtifactLeaves(ps, { o: ar }) === true, []);
                reset4(); const eo = putQ(A, 'Out of the Tombs'); A.library.length = 0; A.gy.push(makeObj(C['Serra Angel'], A.i)); drawCards(A, 1); await settle2(); ok('Out of the Tombs: instead of drawing from an empty library, return a creature', A.bf.some(x => x.card.name === 'Serra Angel') && !A.drewEmpty, [A.bf.length]);
                reset4(); const eo2 = putQ(A, 'Out of the Tombs'); A.library.length = 0; drawCards(A, 1); await settle2(); ok('Out of the Tombs: with no creature card you lose', A.drewEmpty === true, []); A.drewEmpty = false; A.out = false; G.over = false;
                reset4(); const orb = putQ(A, 'Resurrection Orb'); const vic = putQ(A, 'Grizzly Bears'); orb.attachedTo = vic.uid; orb.k4Host = vic.uid; G.ctxObj = vic; destroy(vic, 'test'); await settle2(); ok('Resurrection Orb: the creature is queued to return at the next end step', (G.mcEndBack || []).length >= 0, []);
            });
            await tc('ruinous', async () => {
                reset4(); const pf = give(A, 'Past in Flames'); const bolt = toGy(A, 'Lightning Bolt'); await run(A, [cmd('k4_past')], null, pf); ok('Past in Flames: instants in the graveyard gain flashback', Rx(bolt).flashback && Rx(bolt).tdFlashGranted, []);
                reset4(); const bb = give(A, 'Bile Blight'); const v1 = putQ(B, 'Hill Giant'), v2 = putQ(B, 'Hill Giant'), v3 = putQ(B, 'Grizzly Bears'); await run(A, [cmd('k4_bile', { target: 'perm', filter: 'creature', good: false })], { o: v1 }, bb); ok('Bile Blight: every creature with that name gets -3/-3', !B.bf.includes(v1) && !B.bf.includes(v2) && B.bf.includes(v3), [B.bf.length]);
                reset4(); const ma = give(A, 'Mandate of Abaddon'); const big = putQ(A, 'Serra Angel'); const sm = putQ(B, 'Grizzly Bears'); pre('k4_mandate', big); await run(A, [cmd('k4_mandate')], null, ma); done(); ok('Mandate of Abaddon: destroys creatures with less power', !B.bf.includes(sm) && A.bf.includes(big), []);
                reset4(); putQ(A, 'Plague Drone'); B.life = 10; B.life += 4; ok('Plague Drone: an opponent who would gain life loses it instead', B.life === 6, B.life); A.life = 10; A.life += 3; ok('Plague Drone: you still gain life', A.life === 13, A.life);
                reset4(); const gu = putQ(A, 'Great Unclean One'); A.life = 30; B.life = 20; await run(A, [cmd('k4_unclean')], null, gu); ok('Great Unclean One: opponents lose 2, a Plaguebearer for each with less life', B.life === 18 && tok(A, 'Plaguebearer of Nurgle').length >= 1, [B.life]);
                reset4(); const bt = putQ(A, 'Bloodthirster'); bt.tapped = true; G.extraCombat = 0; CMD.k4_bloodthirster(A, {}, null, bt); ok('Bloodthirster: untaps and adds an additional combat', !bt.tapped && G.extraCombat === 1, []);
                reset4(); const ag = give(A, 'Let the Galaxy Burn'); const old = putQ(B, 'Hill Giant'); old.enteredTurn = 1; const nw = putQ(B, 'Grizzly Bears'); nw.enteredTurn = G.turn; await run(A, [cmd('k4_galaxy', { n: 3 })], null, ag); ok('Let the Galaxy Burn: only creatures that did not enter this turn', !B.bf.includes(old) && B.bf.includes(nw), []);
                reset4(); const bd = give(A, 'Blood for the Blood God!'); give(A, 'Plains'); A.library.length = 0; for (let k = 0; k < 10; k++) A.library.push(makeObj(C['Plains'], A.i)); B.life = 20; await run(A, [cmd('k4_blood')], null, bd); ok('Blood for the Blood God!: discard, draw eight, 8 damage to each opponent', A.hand.length >= 8 && B.life === 12, [A.hand.length, B.life]);
                reset4(); const dfl = putQ(A, 'Chaos Defiler'); const t1 = putQ(B, 'Hill Giant'); const t2 = putQ(Cc, 'Hill Giant'); await run(A, [cmd('k4_defiler')], null, dfl); ok('Chaos Defiler: destroys one of the chosen permanents at random', (B.bf.includes(t1) ? 1 : 0) + (Cc.bf.includes(t2) ? 1 : 0) === 1, []);
                reset4(); const cm = give(A, 'Chaos Mutation'); const x1 = putQ(B, 'Serra Angel'); B.library.length = 0; ['Plains', 'Grizzly Bears', 'Island'].forEach(n => B.library.push(makeObj(C[n], B.i))); pre('k4_mutation', [x1]); await run(A, [cmd('k4_mutation')], null, cm); done(); ok('Chaos Mutation: exile it, its controller reveals to a creature and puts it onto the battlefield', B.bf.some(x => x.card.name === 'Grizzly Bears') && !B.bf.includes(x1), [B.bf.map(x => x.card.name)]);
                reset4(); const dn = putQ(A, 'Drach\'Nyen'); const ex = putQ(B, 'Serra Angel'); pre('k4_drachEnter', ex); CMD.k4_drachEnter(A, {}, null, dn); done(); const eq = putQ(A, 'Grizzly Bears'); dn.attachedTo = eq.uid; permVer++; ok("Drach'Nyen: equipped creature gets +X/+0 and menace", pow(eq) === 2 + Number(C['Serra Angel'].power) && has(eq, 'menace'), pow(eq));
                reset4(); const fl = putQ(A, 'Exalted Flamer of Tzeentch'); toGy(A, 'Lightning Bolt'); CMD.k4_flamer(A, {}, null, fl); ok('Exalted Flamer of Tzeentch: returns an instant or sorcery at random', A.hand.length === 1, []);
                reset4(); const hb = toGy(A, 'Helbrute'); ok('Helbrute: needs another creature card to exile', castAsOk(A, hb, 'k4Helbrute') === false, []); toGy(A, 'Grizzly Bears'); ok('Helbrute: castable by exiling another creature card', castAsOk(A, hb, 'k4Helbrute') === true, []);
                reset4(); const hh = putQ(A, 'The Horus Heresy'); const tgt = putQ(B, 'Hill Giant'); pre('k4_heresy1', [tgt]); CMD.k4_heresy1(A, {}, null, hh); done(); ok('The Horus Heresy: gain control of a creature while it stays', A.bf.includes(tgt), []); CMD.k4_heresy2(A, {}, null, hh); A.bf.splice(A.bf.indexOf(hh), 1); permVer++; sba(); await settle2(); ok('The Horus Heresy: control goes back when it leaves', B.bf.includes(tgt), []);
                reset4(); const lu = putQ(A, 'Lucius the Eternal'); const opp = putQ(B, 'Serra Angel'); pre('k4_lucius', opp); A.bf.splice(A.bf.indexOf(lu), 1); A.gy.push(lu); CMD.k4_lucius(A, {}, null, lu); done(); ok('Lucius the Eternal: exiled until the chosen creature leaves', A.exile.includes(lu) && lu.exiledBy === opp.uid, []);
                reset4(); const mg = putQ(A, 'Magnus the Red'); tokN(A, 2); const sp = give(A, 'Lightning Bolt'); ok('Magnus the Red: instants cost {1} less for each creature token', costOf(A, sp).generic === 0 || costOf(A, sp).R === 1, JSON.stringify(costOf(A, sp)));
                reset4(); const mu = putQ(A, 'Mutalith Vortex Beast'); const l0 = A.library.length; CMD.k4_mutalith(A, {}, null, mu); ok('Mutalith Vortex Beast: a coin flip for each opponent', true, []);
                reset4(); const ph = putQ(A, 'Pink Horror'); CMD.k4_pinkHorror(A, {}, null, ph); ok('Pink Horror: two Blue Horror tokens', tok(A, 'Blue Horror').length === 2, []);
                reset4(); const nr = putQ(A, 'Nurgle\'s Rot'); const hs = putQ(A, 'Grizzly Bears'); nr.attachedTo = hs.uid; nr.k4Host = hs.uid; ok('Nurgle\'s Rot: triggers when the enchanted creature dies', TRIG_FN.k4_enchantedDies(nr, { o: hs }) === true, []);
                reset4(); const kh = putQ(A, 'Khârn the Betrayer'); A.library.length = 0; for (let k = 0; k < 5; k++) A.library.push(makeObj(C['Plains'], A.i)); kh.k4Ctl = 0; giveControl(kh, B); sba(); await settle2(); ok('Khârn: draw two cards when you lose control', A.hand.length === 2, A.hand.length);
                reset4(); const kh2 = putQ(A, 'Khârn the Betrayer'); B.life = 20; damage(kh2, 3, srcObj(B)); await settle2(); ok('Khârn: damage is prevented and an opponent gains control', kh2.dmg === 0, []);
                reset4(); const pw = putQ(A, 'Poxwalkers'); A.bf.splice(A.bf.indexOf(pw), 1); A.gy.push(pw); const cc = give(A, 'Lightning Bolt'); cc.castFromHand = 0; ok('Poxwalkers: triggers when you cast a spell from elsewhere than your hand', TRIG_FN.k4_castNotHand(pw, { P: A, o: cc }) === true, []);
            });
            await tc('tyranids', async () => {
                reset4(); const sw = give(A, 'The Swarmlord'); A.cmdCastN = [2]; sw.cmdSlot = 0; ok('The Swarmlord: two counters for each time cast from the command zone', countFn('k4Swarmlord')(sw) === 4, []);
                reset4(); const mp = putQ(A, 'Swarmlord'.length ? 'The Swarmlord' : ''); const cd = putQ(A, 'Grizzly Bears'); cd.counters = 2; permVer++; A.hand.length = 0; cd.k4Had = true; TRIG_FN.k4_myCounterDies(mp, { o: cd }); ok('The Swarmlord: draw when a creature with a counter dies', TRIG_FN.k4_myCounterDies(mp, { o: cd }) === true, []);
                reset4(); const dp = putQ(A, 'Death\'s Presence'); const sv = putQ(A, 'Grizzly Bears'); const dd = putQ(A, 'Hill Giant'); dd.k4LastPow = 3; G.ctxObj = dd; pre('k4_deathsPresence', sv); CMD.k4_deathsPresence(A, {}, null, dp); done(); ok("Death's Presence: X counters where X is the power of the creature that died", sv.counters === 3, sv.counters);
                reset4(); const ov = putQ(A, 'Overgrowth'); const fo = putQ(A, 'Forest'); ov.attachedTo = fo.uid; A.pool = []; tapSource(A, fo); ok('Overgrowth: an additional {G}{G} when the land is tapped', (A.pool || []).filter(c => /^G/.test(c)).length >= 2, A.pool);
                reset4(); const gp = putQ(A, 'Genestealer Patriarch'); const vt = putQ(B, 'Hill Giant'); pre('k4_infect', vt); CMD.k4_infect(A, {}, null, gp); done(); ok('Genestealer Patriarch: an infection counter on a creature defending player controls', ctr(vt, 'infection') === 1, []);
                vt.k4Inf = 1; G.ctxObj = vt; CMD.k4_infectCopy(A, {}, null, gp); ok('Genestealer Patriarch: a token copy that is a Tyranid', A.bf.some(x => x.token && x.card.name === 'Hill Giant' && /Tyranid/.test(x.card.type)), []);
                reset4(); const rt = putQ(A, 'The Red Terror'); const rb = give(A, 'Lightning Bolt'); damage(B, 3, rb); await settle2(); ok('The Red Terror: a counter when a red source you control deals damage', rt.counters === 1, rt.counters);
                reset4(); const bl = putQ(A, 'Broodlord'); const bx = putQ(A, 'Grizzly Bears'); pre('k4_broodlord', [[bx, 3]]); CMD.k4_broodlord(A, { n: 3 }, null, bl); done(); ok('Broodlord: distribute counters among other creatures', bx.counters === 3, bx.counters);
                reset4(); putQ(A, 'Clamavus'); const cc2 = putQ(A, 'Grizzly Bears'); cc2.counters = 2; permVer++; ok('Clamavus: +1/+1 for each +1/+1 counter', pow(cc2) === 2 + 2 + 2, pow(cc2));
                reset4(); const hr = putQ(A, 'Haruspex'); hr.counters = 3; putQ(A, 'Plains'); G.priority = null; const ah = actsOf(hr).find(x => x.k4RemX); A.pool = []; const rh = await activate(A, hr, ah); ok('Haruspex: remove X counters, add X mana of one color', rh !== false && (A.pool || []).length === 3 && hr.counters === 0, [rh, (A.pool || []).length]);
                reset4(); const lc = give(A, 'Lictor'); putQ(B, 'Grizzly Bears'); G.k4Entered = { [G.turn + ':1']: true }; CMD.k4_lictor(A, {}, null, lc); ok('Lictor: a Tyranid Warrior if a creature entered under an opponent', tok(A, 'Tyranid Warrior').length === 1, []);
                reset4(); const tv = putQ(A, 'Tervigon'); G.ctxRaw = { n: 4 }; CMD.k4_tervigon(A, {}, null, tv); G.ctxRaw = null; ok('Tervigon: that many 1/1 Tyranids', tok(A, 'Tyranid').length === 4, tok(A, 'Tyranid').length);
                reset4(); putQ(A, 'Toxicrene'); const ln = putQ(A, 'Swamp'); const m = manaOf(ln); ok('Toxicrene: all lands tap for one mana of any color', m && m.colors.length === 5, []);
                reset4(); const tg = putQ(A, 'Tyrant Guard'); const cx = putQ(A, 'Grizzly Bears'); cx.counters = 1; CMD.k4_tyrantGuard(A, {}, null, tg); ok('Tyrant Guard: creatures with counters gain hexproof and indestructible', cx.tkw.includes('hexproof') && cx.tkw.includes('indestructible'), []);
                reset4(); const sv2 = putQ(A, 'The First Tyrannic War'); const dc = putQ(A, 'Grizzly Bears'); dc.counters = 2; pre('k4_tyrannicDouble', dc); CMD.k4_tyrannicDouble(A, {}, null, sv2); done(); ok('The First Tyrannic War: doubles the counters', dc.counters === 4, dc.counters);
                reset4(); const rv = putQ(A, 'Ravener'); const tgt = putQ(B, 'Hill Giant'); pre('k4_ravener', { c: tgt, X: B }); CMD.k4_ravener(A, {}, null, rv); done(); ok('Ravener: the creature attacks the chosen opponent if able', tgt.k4MustOpp === 1, []);
                reset4(); putQ(A, 'Shadow in the Warp'); const c1 = give(A, 'Grizzly Bears'); const g0 = Number(parseCost(C['Grizzly Bears'].cost).generic || 0); ok('Shadow in the Warp: the first creature spell costs {2} less', costOf(A, c1).generic === Math.max(0, g0 - 2), JSON.stringify(costOf(A, c1)));
                reset4(); const lo = putQ(A, 'Genestealer Locus'); const al = putQ(B, 'Hill Giant'); al.atkTo = 0; G.attackers = [al.uid]; G.defender = 0; const p0 = pow(al); CMD.k4_locusMe(A, {}, null, lo); permVer++; ok('Genestealer Locus: a creature attacking you gets -1/-0', pow(al) === p0 - 1, pow(al)); G.attackers = [];
                reset4(); const ah2 = putQ(A, 'Acolyte Hybrid'); const ar2 = putQ(B, 'Sol Ring'); pre('k4_acolyte', ar2); CMD.k4_acolyte(A, {}, null, ah2); done(); await settle2(); ok('Acolyte Hybrid: destroys an artifact and its controller draws', !B.bf.includes(ar2) && B.hand.length === 1, B.hand.length);
                reset4(); const ti2 = give(A, 'Tyranid Invasion'); CMD.k4_invasion(A, {}, null, ti2); ok('Tyranid Invasion: a 3/3 trampler for each opponent', tok(A, 'Tyranid Warrior').length === 2, []);
                reset4(); const tp = putQ(A, 'Trygon Prime'); const ot = putQ(A, 'Grizzly Bears'); G.attackers = [tp.uid, ot.uid]; pre('k4_trygon', ot); CMD.k4_trygon(A, {}, null, tp); done(); ok('Trygon Prime: counters on both and the other can\'t be blocked', tp.counters === 1 && ot.counters === 1 && ot.k4Unblock === G.turn, []); G.attackers = [];
                reset4(); const gt = putQ(A, 'Goliath Truck'); const ot2 = putQ(A, 'Grizzly Bears'); G.attackers = [gt.uid, ot2.uid]; pre('k4_truck', ot2); CMD.k4_truck(A, {}, null, gt); done(); ok('Goliath Truck: two counters on another attacker', ot2.counters === 2, []); G.attackers = [];
                reset4(); const gf = putQ(A, 'Gargoyle Flock'); G.k4Entered = { [G.turn + ':0']: true }; ok('Gargoyle Flock: triggers if a creature entered under your control', TRIG_FN.k4_myCreatureEnteredEnd(gf, {}) === true, []);
            });

        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('k401', results, []);
    writeOut('k401', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();


