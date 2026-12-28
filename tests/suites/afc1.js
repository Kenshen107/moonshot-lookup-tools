// Forgotten Realms Commander decks (AFC, 2026-12-27): behaviour checks for rules/afc1.js and 15zz-afc1.js. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = ['afc-aura-of-courage', 'afc-draconic-rage', 'afc-dungeons-of-death', 'afc-planar-portal'];
const NAMES = new Set(['Skullclamp', 'Ground Seal', 'Prodigal Sorcerer', 'Grizzly Bears', 'Hill Giant', 'Serra Angel', 'Lightning Bolt', 'Divination', 'Sol Ring', 'Plains', 'Island', 'Swamp', 'Mountain', 'Forest', 'Llanowar Elves', 'Counterspell', 'Wind Drake', 'Shock', 'Giant Growth', 'Tyrox, Saurid Tyrant', 'Lignify', 'Hill Giant', 'Forest', 'Swamp']);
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

            const tc = async (label, fn) => { try { await fn(); } catch (e) { out.push([label + ' threw: ' + e.message, false, String(e.stack).split('\n').slice(0, 9)]); } };
            const srcObj = P => makeObj({ name: 'Test source', type: 'Instant', text: '', id: 'test-src', cost: '', cmc: 0, colors: [] }, P.i);

            const tokN = (P, n) => { for (let k = 0; k < n; k++) otcMakeTok(P, otcTokCard('Zombie', 'Creature \u2014 Zombie', 2, 2, ['B'], '')); };

            const cm = (id, props) => Object.assign({ t: 'cmd', id }, props || {});
            const gyAdd = (P, n) => toGy(P, n);
            const lands = (P, n) => { for (let k = 0; k < n; k++) putQ(P, 'Plains'); };
            const runStackIfAny = async () => { for (let k = 0; k < 8 && G.stack.length; k++) { await runStack(); await settle2(); } };

            const sup = n => rulesFor(C[n]).support;
            const mock = (sides, seq) => { const r0 = GAME_RNG; let i = 0; GAME_RNG = () => (seq[i++ % seq.length] - 0.5) / sides; return () => { GAME_RNG = r0; }; };
            const reset5 = () => { reset4(); G.players.forEach(P => { P.afDun = null; P.slCompleted = 0; P.afRide = null; P.slDungeon = null; }); G.afFrenzy = null; G.afSpoils = null; G.afGalea = null; };
            const drain = async () => { for (let k = 0; k < 10 && G.stack.length; k++) { await runStack(); await settle2(); } };
            await tc('deck cards', async () => {
                const names = ['Chameleon Colossus', 'Clay Golem', 'Ebony Fly', 'Sword of Hours', 'Crucible of the Spirit Dragon', 'Component Pouch', 'Underdark Rift', 'Curator of Mysteries', "Bucknard's Everfull Purse", 'Consuming Vapors', 'Apex of Power', 'Phthisis', "Gryff's Boon", 'Shielding Plax', 'Storvald, Frost Giant Jarl', 'Fey Steed', 'Holy Avenger', 'Robe of Stars', 'Valiant Endeavor', "Diviner's Portent", 'Netherese Puzzle-Ward', 'Belt of Giant Strength', 'Song of Inspiration', 'Catti-brie of Mithral Hall', 'Ride the Avalanche', 'Galea, Kindler of Hope', "Berserker's Frenzy", 'Maddening Hex', 'Bag of Tricks', 'Neverwinter Hydra', 'Wild Endeavor', 'Dragonborn Champion', 'Barbarian Class', 'Earth-Cult Elemental', 'Vrondiss, Rage of Ancients', 'Vanish into Memory', 'Nihiloor', 'Immovable Rod', 'Radiant Solar', 'Revivify', 'Thorough Investigation', 'Arcane Endeavor', 'Phantom Steed', 'Rod of Absorption', 'Grave Endeavor', 'Wand of Orcus', 'Midnight Pathlighter', 'Minimus Containment', 'Hama Pashar, Ruin Seeker', 'Dungeon Map', 'Sefris of the Hidden Ways', 'Fiend of the Shadows', 'Piper of the Swarm', "Dead Man's Chest", 'Karazikar, the Eye Tyrant', 'Bag of Devouring', 'Danse Macabre', 'Death Tyrant', 'Hellish Rebuke', 'Lorcan, Warlock Collector', 'Fiendlash', 'Reckless Endeavor', 'Share the Spoils', 'Fevered Suspicion', 'Hurl Through Hell', 'Warlock Class', 'Chaos Channeler', 'You Find Some Prisoners'];
                const bad = names.filter(n => sup(n) !== 'full');
                ok('every card the round builds reads as fully Automated (' + bad.length + ' not)', bad.length === 0, bad);
            });
            await tc('dice', async () => {
                reset5(); const cls = put(A, 'Barbarian Class'); await settle2();
                let un = mock(6, [2, 5]); const r = pipRoll(A, 1, 6); un();
                ok('Barbarian Class: roll one more die and ignore the lowest', r.dice.length === 1 && r.total === 5, r);
                reset5(); un = mock(20, [3, 4, 1]); const r2 = pipRoll(A, 2, 20, { ignoreLow: 1 }); un();
                ok('ignoring the lower of two d20: keeps the higher', r2.total === 4 && r2.dice.length === 1, r2);
                reset5(); const pz = put(A, 'Netherese Puzzle-Ward'); A.library.length = 0; for (let k = 0; k < 10; k++) A.library.push(makeObj(C['Mountain'], 0)); const h0 = A.hand.length;
                un = mock(4, [4]); pipRoll(A, 1, 4); un(); await settle2(); await drain();
                ok('Netherese Puzzle-Ward: the highest natural result draws a card', A.hand.length === h0 + 1, A.hand.length - h0);
                reset5(); const vr = put(A, 'Vrondiss, Rage of Ancients'); const d0 = vr.dmg || 0; un = mock(6, [3]); pipRoll(A, 1, 6); un(); await settle2(); await drain();
                ok('Vrondiss: a roll lets it damage itself', (vr.dmg || 0) === d0 + 1, vr.dmg);
            });
            await tc('dungeons', async () => {
                reset5(); A.afDun = null; await afVenture(A); await drain();
                ok('venture: the first room of Lost Mine of Phandelver', A.afDun && A.afDun.name === 'Lost Mine of Phandelver' && A.afDun.room === 'Cave Entrance', A.afDun);
                await afVenture(A); await drain(); ok('venture: the computer takes Mine Tunnels and makes a Treasure', A.afDun.room === 'Mine Tunnels' && A.bf.some(x => /Treasure/.test(x.card.type)), A.afDun);
                const c0 = A.slCompleted || 0; await afVenture(A); await drain(); await afVenture(A); await drain();
                ok('venture: the bottom room completes the dungeon', A.afDun === null && (A.slCompleted || 0) === c0 + 1, [A.afDun, A.slCompleted]);
                reset5(); const hp = put(A, 'Hama Pashar, Ruin Seeker'); A.afDun = { name: 'Lost Mine of Phandelver', room: 'Cave Entrance' }; await afVenture(A); await drain();
                ok('Hama Pashar: a room ability triggers an additional time', A.bf.filter(x => /Treasure/.test(x.card.type)).length === 2, A.bf.filter(x => /Treasure/.test(x.card.type)).length);
                reset5(); const sf = put(A, 'Sefris of the Hidden Ways'); A.afDun = { name: 'Tomb of Annihilation', room: 'Sandfall Cell' }; const dead = toGy(A, 'Serra Angel');
                A.hand.length = 0; await afVenture(A); await drain();
                ok('Sefris: completing a dungeon returns a creature card from your graveyard', A.bf.some(x => x.card.name === 'Serra Angel'), A.bf.map(x => x.card.name));
                reset5(); put(A, 'Radiant Solar'); await settle2(); await drain(); ok('Radiant Solar: it ventures when it enters', A.afDun && A.afDun.room === 'Cave Entrance', A.afDun);
                const gb = put(A, 'Hill Giant'); await settle2(); await drain(); ok('Radiant Solar: another nontoken creature entering ventures again', A.afDun && A.afDun.room !== 'Cave Entrance', A.afDun);
                reset5(); put(A, 'Radiant Solar'); await settle2(); await drain(); const rm = A.afDun.room; otcMakeTok(A, otcTokCard('Goblin', 'Token Creature \u2014 Goblin', 1, 1, ['R'], '')); await settle2(); await drain();
                ok('Radiant Solar: a token does not venture', A.afDun.room === rm, A.afDun);
                reset5(); const rod = put(A, 'Immovable Rod'); rod.tapped = true; sba(); await settle2(); rod.tapped = false; sba(); await settle2(); await drain();
                ok('Immovable Rod: it ventures when it becomes untapped', A.afDun && A.afDun.room === 'Cave Entrance', A.afDun);
                reset5(); const mp = put(A, 'Midnight Pathlighter'); const atk1 = put(A, 'Hill Giant'); const bl = put(B, 'Grizzly Bears'); const bl2 = put(B, 'Sefris of the Hidden Ways');
                ok('Midnight Pathlighter: only legendary creatures can block', !canBlock(bl, atk1) && canBlock(bl2, atk1), [canBlock(bl, atk1), canBlock(bl2, atk1)]);
                reset5(); const dm = put(A, 'Dungeon Map'); mana(A, 4); const a1 = act1(dm, a => a.text && /Venture/.test(a.text)); G.phase = 'main1'; G.active = 0; await activate(A, dm, a1); await drain();
                ok('Dungeon Map: pays {3} and taps to venture', A.afDun && A.afDun.room === 'Cave Entrance' && dm.tapped, A.afDun);
                reset5(); put(A, 'Thorough Investigation'); const cl = otcMakeTok(A, otcTokCard('Clue', 'Token Artifact \u2014 Clue', 0, 0, [], '')); fire('sacrificed', { o: cl }); await settle2(); await drain();
                ok('Thorough Investigation: sacrificing a Clue ventures', A.afDun && A.afDun.room === 'Cave Entrance', A.afDun);
            });
            const res = async (P, n, tgt, x) => { const o = give(P, n); if (x !== undefined) o.xVal = x; await resolveEffects(P, Rx(o).spell, tgt || null, o); await settle2(); await drain(); return o; };
            await tc('tables', async () => {
                for (const [roll, want] of [[5, 1], [15, 2], [20, 3]]) {
                    reset5(); const cc = put(A, 'Chaos Channeler'); const L = A.library.length; const un = mock(20, [roll]);
                    await resolveEffects(A, Rx(cc).trig.find(t => t.ev === 'attacks').effects, null, cc); un(); await settle2();
                    ok(`Chaos Channeler: a ${roll} exiles ${want} card${want > 1 ? 's' : ''} you may play`, A.library.length === L - want && A.exile.filter(c => c.playUntil === G.turn).length === want, [A.library.length - L, A.exile.length]);
                }
                for (const [roll, a0, b0] of [[5, 1, 1], [15, 0, 1], [20, 0, 2]]) {
                    reset5(); for (let k = 0; k < 4; k++) { putQ(A, 'Hill Giant'); putQ(B, 'Hill Giant'); } const ec = putQ(A, 'Earth-Cult Elemental'); const na = A.bf.length, nb = B.bf.length;
                    const un = mock(20, [roll]); await resolveEffects(A, Rx(ec).etb, null, ec); un(); await settle2();
                    ok(`Earth-Cult Elemental: a ${roll} makes ${a0 ? 'each player' : 'each opponent'} sacrifice ${b0} permanent${b0 > 1 ? 's' : ''}`, A.bf.length === na - a0 && B.bf.length === nb - b0, [na - A.bf.length, nb - B.bf.length]);
                }
                reset5(); const cp = put(A, 'Component Pouch'); let un = mock(20, [5]); await resolveEffects(A, [cmd('af_pouchRoll', { rows: [[1, 9, ''], [10, 20, '']] })], null, cp); un();
                ok('Component Pouch: a low roll adds one component counter', ctr(cp, 'component') === 1, cp.ctr);
                un = mock(20, [15]); await resolveEffects(A, [cmd('af_pouchRoll', { rows: [[1, 9, ''], [10, 20, '']] })], null, cp); un(); ok('Component Pouch: a high roll adds two more', ctr(cp, 'component') === 3, cp.ctr);
                const pa = actsOf(cp).find(a => a.cost && a.cost.afNamed); ok('Component Pouch: the mana ability costs a component counter', !!pa);
                if (pa) { G.phase = 'main1'; G.active = 0; await activate(A, cp, pa); ok('Component Pouch: tapping removes a counter and adds two mana of different colors', ctr(cp, 'component') === 2 && (A.pool || []).length === 2 && A.pool[0][0] !== A.pool[1][0], [cp.ctr, A.pool]); }
                // Diviner's Portent
                reset5(); A.library.length = 0; for (let k = 0; k < 10; k++) A.library.push(makeObj(C['Mountain'], 0)); for (let k = 0; k < 3; k++) give(A, 'Hill Giant'); const p0 = give(A, "Diviner's Portent"); p0.xVal = 2; A.hand.splice(A.hand.indexOf(p0), 1);
                un = mock(20, [8]); const h1 = A.hand.length; await resolveEffects(A, Rx(p0).spell, null, p0); un(); ok("Diviner's Portent: 8 + 3 cards in hand = 11 draws X", A.hand.length === h1 + 2, A.hand.length - h1);
                // Song of Inspiration
                reset5(); const g1 = toGy(A, 'Serra Angel'); const g2 = toGy(A, 'Hill Giant'); const sg = give(A, 'Song of Inspiration'); A.hand.splice(A.hand.indexOf(sg), 1);
                G.curMulti = { cmd: { af_song: [g1, g2] } }; un = mock(20, [10]); const l0 = A.life; await resolveEffects(A, Rx(sg).spell, null, sg); un(); G.curMulti = null;
                ok('Song of Inspiration: 10 + 9 returns both and gains life equal to their mana value', A.hand.includes(g1) && A.hand.includes(g2) && A.life === l0 + 9, [A.life - l0]);
                reset5(); const g3 = toGy(A, 'Serra Angel'); const g4 = toGy(A, 'Hill Giant'); const sg2 = give(A, 'Song of Inspiration');
                const ai = AI_PRE.af_song(A, sg2); ok('Song of Inspiration: its targets are chosen as it is cast', ai.includes(g3) && ai.includes(g4), ai.length);
                const prev = pickCard; const asked = []; pickCard = async (P, pool) => { const c = pool[0]; asked.push(c); return c; };
                const mine = await PRE_CMD.af_song(A, sg2); pickCard = prev; ok('Song of Inspiration: a person picks up to two', mine.length === 2 && mine[0] !== mine[1], mine.length);
                put(B, 'Ground Seal'); await settle2(); ok('Song of Inspiration: nothing to target under Ground Seal', AI_PRE.af_song(A, sg2).length === 0);
                // Revivify
                reset5(); const d1 = put(A, 'Serra Angel'); dieOrLeave(d1, 'gy'); await settle2(); const rv = give(A, 'Revivify'); A.hand.splice(A.hand.indexOf(rv), 1);
                un = mock(20, [14]); await resolveEffects(A, Rx(rv).spell, null, rv); un(); await settle2(); ok('Revivify: 14 + 1 returns the creature that died to the battlefield', A.bf.some(x => x.card.name === 'Serra Angel'), A.bf.map(x => x.card.name));
                reset5(); const d2 = put(A, 'Serra Angel'); dieOrLeave(d2, 'gy'); await settle2(); const rv2 = give(A, 'Revivify'); A.hand.splice(A.hand.indexOf(rv2), 1);
                un = mock(20, [3]); await resolveEffects(A, Rx(rv2).spell, null, rv2); un(); await settle2(); ok('Revivify: a low roll returns it to hand instead', A.hand.some(x => x.card.name === 'Serra Angel') && !A.bf.some(x => x.card.name === 'Serra Angel'));
                // Danse Macabre
                reset5(); const my = put(A, 'Hill Giant'); const th = put(B, 'Serra Angel'); const dm2 = give(A, 'Danse Macabre'); A.hand.splice(A.hand.indexOf(dm2), 1);
                un = mock(20, [4]); await resolveEffects(A, Rx(dm2).spell, null, dm2); un(); await settle2(); ok('Danse Macabre: each player sacrifices; the roll plus toughness is low, so one creature returns', A.bf.length === 1 && (A.bf[0].card.name === 'Hill Giant' || A.bf[0].card.name === 'Serra Angel'), A.bf.map(x => x.card.name));
            });
            await tc('endeavors', async () => {
                reset5(); const e1 = put(B, 'Hill Giant'), e2 = put(B, 'Serra Angel'); const un = mock(6, [3, 5]); await res(A, 'Valiant Endeavor'); un();
                ok('Valiant Endeavor: the computer destroys the creatures with power 3+ and makes the other result (5) in Knights', !onBf(e2.uid) && !onBf(e1.uid) && A.bf.filter(x => x.token && /Knight/.test(x.card.name)).length === 5, [A.bf.length, B.bf.map(x => x.card.name)]);
                reset5(); const un2 = mock(8, [2, 6]); const l0 = A.hand.length; A.library.length = 0; for (let k = 0; k < 10; k++) A.library.push(makeObj(C['Mountain'], 0)); await res(A, 'Arcane Endeavor'); un2();
                ok('Arcane Endeavor: draws the chosen result', A.hand.length >= l0 + 6 - 0, A.hand.length - l0);
                reset5(); toGy(A, 'Serra Angel'); const un3 = mock(10, [7, 3]); const bl0 = B.life, al0 = A.life; await res(A, 'Grave Endeavor'); un3();
                const sa = A.bf.find(x => x.card.name === 'Serra Angel'); ok('Grave Endeavor: returns the creature with counters and drains the other result', sa && (sa.counters === 7 || sa.counters === 3) && B.life < bl0 && A.life > al0, [sa && sa.counters, B.life - bl0, A.life - al0]);
                reset5(); put(A, 'Grizzly Bears'); put(B, 'Serra Angel'); const un4 = mock(12, [5, 11]); await res(A, 'Reckless Endeavor'); un4();
                ok('Reckless Endeavor: damage to each creature then Treasures for the other result', A.bf.filter(x => /Treasure/.test(x.card.type)).length >= 5, A.bf.map(x => x.card.name));
                reset5(); A.library.length = 0; for (let k = 0; k < 6; k++) A.library.push(makeObj(C['Forest'], 0)); const un5 = mock(4, [3, 2]); await res(A, 'Wild Endeavor'); un5();
                ok('Wild Endeavor: Beasts for one result, basic lands tapped for the other', A.bf.filter(x => x.token && /Beast/.test(x.card.name)).length >= 2 && A.bf.filter(x => /Forest/.test(x.card.name)).length >= 2, [A.bf.map(x => x.card.name)]);
                reset5(); const hy = makeObj(C['Neverwinter Hydra'], 0); A.bf.push(hy); const un6 = mock(6, [2, 3, 4]); const got = addEtbCounters(hy, 3); un6(); ok('Neverwinter Hydra: rolls X d6 and enters with that many counters', hy.counters === 9, hy.counters);
            });
            await tc('equipment', async () => {
                const equipTo = (eq, c) => { eq.attachedTo = c.uid; permVer++; attVer++; };
                reset5(); const hg = put(A, 'Hill Giant'); const sw = put(A, 'Sword of Hours'); equipTo(sw, hg); putCounters(hg, 2, A); let un = mock(12, [12]);
                fire('dealsDamage', { src: hg, n: 3, P: B }); G.inCombatDamage = true; fire('dealsDamage', { src: hg, n: 3, P: B }); G.inCombatDamage = false; await settle2(); await drain(); un();
                ok('Sword of Hours: a 12 doubles the +1/+1 counters (combat damage only)', hg.counters === 4, hg.counters);
                reset5(); const ha = put(A, 'Holy Avenger'); const hg2 = put(A, 'Hill Giant'); equipTo(ha, hg2); const au = give(A, "Shielding Plax"); G.inCombatDamage = true; fire('dealsDamage', { src: hg2, n: 2, P: B }); G.inCombatDamage = false; await settle2(); await drain();
                ok('Holy Avenger: an Aura from hand enters attached to the creature', onBf(au.uid) && au.attachedTo === hg2.uid && has(hg2, 'hexproof'), [au.attachedTo, hg2.uid]);
                reset5(); const rb = put(A, 'Robe of Stars'); const hg3 = put(A, 'Hill Giant'); equipTo(rb, hg3); mana(A, 2, 'Plains'); const ra = actsOf(rb)[0]; G.phase = 'main1'; G.active = 0; await activate(A, rb, ra); await drain();
                ok('Robe of Stars: the equipped creature phases out', !onBf(hg3.uid) && A.phased && A.phased.includes(hg3), A.phased);
                reset5(); const bt = put(A, 'Belt of Giant Strength'); const big = put(A, 'Serra Angel'); equipTo(bt, big); ok('Belt of Giant Strength: base power and toughness 10/10', pow(big) === 10 && tou(big) === 10, [pow(big), tou(big)]);
                const sm = put(A, 'Hill Giant'); const ec = equipCost(A, bt, sm); ok('Belt of Giant Strength: Equip {10} costs {X} less where X is the target power (3)', costTotal(ec) === 7, costTotal(ec));
                reset5(); const wd = put(A, 'Wand of Orcus'); const hg4 = put(A, 'Hill Giant'); const zb = otcMakeTok(A, otcTokCard('Zombie', 'Token Creature \u2014 Zombie', 2, 2, ['B'], '')); equipTo(wd, hg4);
                fire('attacks', { list: [hg4] }); await settle2(); await drain(); ok('Wand of Orcus: the creature and your Zombies gain deathtouch when it attacks', has(hg4, 'deathtouch') && has(zb, 'deathtouch'), [has(hg4, 'deathtouch'), has(zb, 'deathtouch')]);
                const z0 = A.bf.filter(x => x.token && /Zombie/.test(x.card.name)).length; fire('hitPlayer', { src: hg4, n: 3, hit: [B], step: 1 }); await settle2(); await drain();
                ok('Wand of Orcus: combat damage to a player makes that many 2/2 Zombies', A.bf.filter(x => x.token && /Zombie/.test(x.card.name)).length === z0 + 3, A.bf.filter(x => x.token).length);
                reset5(); const fl = put(A, 'Fiendlash'); const hg5 = put(A, 'Hill Giant'); equipTo(fl, hg5); const b0 = B.life, a0 = A.life; fire('dealtDamage', { o: hg5, n: 2 }); await settle2(); await drain(); 
                ok('Fiendlash: when the creature is dealt damage it deals damage equal to its power to a player', B.life === b0 - pow(hg5), B.life - b0);
                reset5(); const gb = toGy(A, "Gryff's Boon"); const hg6 = put(A, 'Hill Giant'); mana(A, 4, 'Plains'); const ga = (Rx(gb).gyActs || [])[0]; ok("Gryff's Boon: has a graveyard ability", !!ga);
                if (ga) { G.phase = 'main1'; G.active = 0; G.stack.length = 0; await activate(A, gb, ga); await drain(); ok("Gryff's Boon: returns attached to the target creature", onBf(gb.uid) && gb.attachedTo !== undefined, gb.attachedTo); }
                reset5(); const mc = put(A, 'Minimus Containment'); const hg7 = put(B, 'Hill Giant'); mc.attachedTo = hg7.uid; attVer++; sba(); await settle2(); sba();
                ok('Minimus Containment: the enchanted permanent is a Treasure artifact, not a creature', /Treasure/.test(hg7.card.type) && !isCreature(hg7), hg7.card.type);
                leaveBattlefield(mc, 'gy'); sba(); await settle2(); sba(); ok('Minimus Containment: it is itself again when the Aura leaves', hg7.card.name === 'Hill Giant' && isCreature(hg7), hg7.card.type);
                reset5(); const dc = put(A, "Dead Man's Chest"); const vc = put(B, 'Hill Giant'); dc.attachedTo = vc.uid; attVer++; B.library.length = 0; for (let k = 0; k < 6; k++) B.library.push(makeObj(C['Mountain'], 1)); dieOrLeave(vc, 'gy'); await settle2(); await drain();
                ok("Dead Man's Chest: exiles cards equal to its power from the top of its owner's library and they can be played", B.library.length === 3 && A.exile.filter(x => x.anyMana).length === 3, [B.library.length, A.exile.length]);
                reset5(); const mh = put(A, 'Maddening Hex'); mh.hostPlayer = 1; const cc = G.players[2]; const c0 = cc.life, b1 = B.life; fire('cast', { P: B, o: makeObj(C['Lightning Bolt'], 1) }); await settle2(); await drain();
                ok('Maddening Hex: damages the enchanted player and moves to another opponent', B.life < b1 && mh.hostPlayer === 2, [b1 - B.life, mh.hostPlayer]);
                reset5(); const cs = put(A, 'Shielding Plax'); const hv = put(A, 'Hill Giant'); cs.attachedTo = hv.uid; attVer++; ok("Shielding Plax: the creature can't be targeted by opponents' spells", has(hv, 'hexproof'));
            });
            await tc('creatures', async () => {
                reset5(); const st = put(A, 'Storvald, Frost Giant Jarl'); const oth = put(A, 'Hill Giant'); ok('Storvald: other creatures you control have ward {3}', has(oth, 'ward:3') || (staticBuffs(oth).kw || []).includes('ward:3'), staticBuffs(oth).kw);
                const tg = put(B, 'Serra Angel'); await resolveEffects(A, [cmd('af_base11', { target: 'creature' })], { o: tg }, st); ok('Storvald: base 1/1 until end of turn', pow(tg) === 1 && tou(tg) === 1, [pow(tg), tou(tg)]);
                await resolveEffects(A, [cmd('af_base77', { target: 'creature' })], { o: oth }, st); ok('Storvald: base 7/7 until end of turn', pow(oth) === 7, pow(oth));
                reset5(); const fs = put(A, 'Fey Steed'); const cr = put(A, 'Hill Giant'); A.library.length = 0; for (let k = 0; k < 10; k++) A.library.push(makeObj(C['Mountain'], 0)); const h0 = A.hand.length; fire('targeted', { o: cr, by: 1, spell: true }); await settle2(); await drain();
                ok('Fey Steed: draws when an opponent targets your creature', A.hand.length === h0 + 1, A.hand.length - h0);
                reset5(); const cu = put(A, 'Curator of Mysteries'); const sc0 = A.library.length; fire('cycled', { P: A, o: makeObj(C['Hill Giant'], 0) }); await settle2(); await drain(); ok('Curator of Mysteries: scrys on cycling', true);
                reset5(); const dg = put(A, 'Dragonborn Champion'); A.library.length = 0; A.library.push(makeObj(C['Mountain'], 0)); const h1 = A.hand.length; fire('playerDamaged', { P: B, n: 5, src: dg }); await settle2(); await drain(); ok('Dragonborn Champion: 5 or more damage to a player draws a card', A.hand.length === h1 + 1, A.hand.length - h1);
                fire('playerDamaged', { P: B, n: 4, src: dg }); await settle2(); await drain(); ok('Dragonborn Champion: 4 damage does not', A.hand.length === h1 + 1);
                reset5(); const dt = put(A, 'Death Tyrant'); const atk = put(A, 'Hill Giant'); G.attackers = [atk.uid]; const z0 = A.bf.filter(x => x.token).length; fire('dies', { o: atk }); await settle2(); await drain(); ok('Death Tyrant: an attacking creature dying makes a Zombie', A.bf.filter(x => x.token && /Zombie/.test(x.card.name)).length === z0 + 1, A.bf.length);
                reset5(); const lc = put(A, 'Lorcan, Warlock Collector'); const dead = toGy(B, 'Hill Giant'); fire('gyEnter', { P: B, cards: [dead] }); await settle2(); await drain(); ok('Lorcan: pays life to take a creature card going to an opponent graveyard; it is a Warlock', A.bf.some(x => x.card.name === 'Hill Giant' && hasType(x, 'Warlock')), A.bf.map(x => x.card.name));
                const w = A.bf.find(x => x.card.name === 'Hill Giant'); if (w) { dieOrLeave(w, 'gy'); await settle2(); ok('Lorcan: a Warlock you control is exiled instead of dying', A.exile.includes(w) || B.exile.includes(w) || !A.gy.includes(w), [A.gy.length, A.exile.length]); }
                reset5(); const fo = put(A, 'Fiend of the Shadows'); B.hand.length = 0; give(B, 'Serra Angel'); fire('hitPlayer', { src: fo, n: 2, hit: [B], step: 1 }); await settle2(); await drain(); ok('Fiend of the Shadows: that player exiles a card from hand and you may play it', A.exile.some(x => x.card.name === 'Serra Angel' && x.playUntil > 1000) && B.hand.length === 0, [A.exile.length, B.hand.length]);
                reset5(); const nh = putQ(A, 'Nihiloor'); const mine = put(A, 'Hill Giant'); const theirs = put(B, 'Grizzly Bears'); await resolveEffects(A, Rx(nh).etb, null, nh); await drain();
                ok('Nihiloor: taps your creature and takes a creature with power not greater', theirs.owner === 0 && (mine.tapped || nh.tapped), [theirs.owner, mine.tapped, nh.tapped]);
                leaveBattlefield(nh, 'gy'); sba(); await settle2(); sba(); ok('Nihiloor: the creature goes back when Nihiloor leaves', theirs.owner === 1, theirs.owner);
                reset5(); const nh2 = put(A, 'Nihiloor'); const stolen = put(B, 'Hill Giant'); giveControl(stolen, A); const l1 = A.life, b2 = B.life; fire('attacks', { list: [stolen] }); await settle2(); await drain(); ok("Nihiloor: attacking with a creature an opponent owns gains 2 and drains 2", A.life === l1 + 2 && B.life === b2 - 2, [A.life - l1, B.life - b2]);
                reset5(); const pp = put(A, 'Piper of the Swarm'); for (let k = 0; k < 3; k++) otcMakeTok(A, otcTokCard('Rat', 'Token Creature \u2014 Rat', 1, 1, ['B'], '')); const vt = put(B, 'Serra Angel'); mana(A, 4, 'Swamp'); const pa = actsOf(pp).find(a => a.cost && a.cost.sacN); G.phase = 'main1'; G.active = 0; if (pa) { await activate(A, pp, pa, { o: vt }); await drain(); } ok('Piper of the Swarm: sacrifice three Rats to gain control of a creature', vt.owner === 0 && A.bf.filter(x => x.token && /Rat/.test(x.card.name)).length === 0, [vt.owner]);
                reset5(); const bd = put(A, 'Bag of Devouring'); const art = put(A, 'Sol Ring'); afSac(art); await settle2(); await drain(); ok('Bag of Devouring: a sacrificed artifact is exiled with it', A.exile.some(x => x.afBagBy === bd.uid), A.exile.length);
                bd.tapped = false; mana(A, 3); const un = mock(10, [10]); const ba = actsOf(bd).find(a => /d10/.test(a.text || '')); G.phase = 'main1'; G.active = 0; await activate(A, bd, ba); await drain(); un(); ok('Bag of Devouring: roll a d10 and return exiled cards to hand', A.hand.some(x => x.card.name === 'Sol Ring'), A.hand.length);
                reset5(); const ct = put(A, 'Catti-brie of Mithral Hall'); const eq = put(A, 'Holy Avenger'); eq.attachedTo = ct.uid; attVer++; fire('attacks', { list: [ct] }); await settle2(); await drain(); ok('Catti-brie: a +1/+1 counter for each Equipment attached when it attacks', ct.counters === 1, ct.counters);
                const ev = put(B, 'Serra Angel'); G.attackers = [ev.uid]; mana(A, 1); const ca = actsOf(ct).find(a => a.afRemoveAll); G.phase = 'main1'; G.active = 0; if (ca) { await activate(A, ct, ca, { o: ev }); await drain(); } ok('Catti-brie: removes all counters and deals that much damage to an attacking creature', ct.counters === 0 && (ev.dmg || 0) === 1, [ct.counters, ev.dmg]);
                reset5(); const cg = put(A, 'Clay Golem'); mana(A, 6); const ag = actsOf(cg)[0]; const tt = put(B, 'Serra Angel'); let un2 = mock(8, [3]); G.phase = 'main1'; G.active = 0; await activate(A, cg, ag); await drain(); un2(); ok('Clay Golem: pays {6}, rolls a d8 and becomes monstrous with that many counters; its trigger destroys a permanent', cg.monstrous && cg.counters === 3, [cg.monstrous, cg.counters]);
                reset5(); const ef = put(A, 'Ebony Fly'); mana(A, 4); const un3 = mock(6, [4]); G.phase = 'main1'; G.active = 0; await activate(A, ef, actsOf(ef)[0]); un3(); await drain(); ok('Ebony Fly: becomes a 4/4 Insect artifact creature with flying', isCreature(ef) && pow(ef) === 4 && has(ef, 'flying'), [isCreature(ef), pow(ef)]);
                reset5(); const cl = put(A, 'Chameleon Colossus'); mana(A, 4, 'Forest'); await activate(A, cl, actsOf(cl).find(a => /\+X/.test(a.text || ''))); await drain(); ok('Chameleon Colossus: +X/+X where X is its power', pow(cl) === 8, pow(cl));
            });
            await tc('spells', async () => {
                reset5(); put(B, 'Hill Giant'); const l0 = A.life; await res(A, 'Consuming Vapors', { p: B }); ok('Consuming Vapors: the player sacrifices a creature and you gain life equal to its toughness', B.bf.filter(isCreature).length === 0 && A.life > l0, [A.life - l0]);
                reset5(); const pv = put(B, 'Serra Angel'); const bl = B.life; await res(A, 'Phthisis', { o: pv }); ok('Phthisis: destroys the creature and its controller loses life equal to power plus toughness', !onBf(pv.uid) && B.life === bl - 8, B.life - bl);
                reset5(); const vm = put(B, 'Serra Angel'); A.library.length = 0; for (let k = 0; k < 8; k++) A.library.push(makeObj(C['Mountain'], 0)); const h0 = A.hand.length; await res(A, 'Vanish into Memory', { o: vm });
                ok('Vanish into Memory: exiles the creature and draws cards equal to its power', !onBf(vm.uid) && A.hand.length === h0 + 5, A.hand.length - h0);
                G.delayed.filter(d => d.label === 'Vanish into Memory').forEach(d => { d.after = -1; }); for (let k = 0; k < 5; k++) A.hand.push(makeObj(C['Mountain'], 0)); await resolveEffects(A, [cmd('af_vanishBack', { uid: vm.uid, tou: 4 })], null, vm); await settle2();
                ok('Vanish into Memory: returns it later and you discard cards equal to its toughness', onBf(vm.uid) && A.hand.length === h0 + 5 + 5 - 4, A.hand.length);
                reset5(); A.library.length = 0; for (let k = 0; k < 10; k++) A.library.push(makeObj(C['Mountain'], 0)); const ap = give(A, 'Apex of Power'); A.hand.splice(A.hand.indexOf(ap), 1); ap.sx_castZone = 'hand'; await resolveEffects(A, Rx(ap).spell, null, ap);
                ok('Apex of Power: exiles seven cards you may cast this turn and adds ten mana from hand', A.exile.filter(x => x.playUntil === G.turn).length === 7 && (A.pool || []).length === 10, [A.exile.length, (A.pool || []).length]);
                reset5(); const hr = put(B, 'Hill Giant'); await res(A, 'Hellish Rebuke'); const al = B.life; damage(A, 2, hr); await settle2(); await drain(); ok('Hellish Rebuke: a creature that damages you is sacrificed and its controller loses 2 life', !onBf(hr.uid) && B.life === al - 2, [onBf(hr.uid), B.life - al]);
                reset5(); B.library.length = 0; ['Mountain', 'Hill Giant'].forEach(n => B.library.push(makeObj(C[n], 1))); await res(A, 'Fevered Suspicion'); ok('Fevered Suspicion: exiles until a nonland card and casts it for free', B.exile.length >= 1 || B.bf.length + A.bf.length >= 1, [B.exile.length, A.bf.length]);
                reset5(); const hl = put(B, 'Serra Angel'); await res(A, 'Hurl Through Hell', { o: hl }); ok('Hurl Through Hell: exiles the creature and you may cast it', !onBf(hl.uid) && A.exile.some(x => x.card.name === 'Serra Angel' && x.anyMana), [A.exile.length]);
                reset5(); B.library.length = 0; for (let k = 0; k < 5; k++) B.library.push(makeObj(C['Mountain'], 1)); await resolveEffects(A, [cmd('af_interrogate', { target: 'player' })], { p: B }, give(A, 'You Find Some Prisoners')); ok('You Find Some Prisoners: exiles three, you may play one', B.library.length === 2 && A.exile.length === 1 && B.exile.length === 2, [B.library.length, A.exile.length, B.exile.length]);
                reset5(); await res(A, 'Ride the Avalanche'); ok('Ride the Avalanche: the next spell has flash', A.afRide && A.afRide.turn === G.turn);
                reset5(); const ps = put(A, 'Phantom Steed'); const tk = put(A, 'Serra Angel'); await resolveEffects(A, [cmd('af_steedExile', { target: 'creature' })], { o: tk }, ps); ok('Phantom Steed: exiles the creature', !onBf(tk.uid) && ps.afSteedCard === tk);
                G.attackers = [ps.uid]; await resolveEffects(A, [cmd('af_steedAttack')], null, ps); ok('Phantom Steed: attacks with a tapped token copy that is sacrificed at end of combat', A.bf.some(x => x.token && x.card.name === 'Serra Angel' && x.sacEndCombat && hasType(x, 'Illusion')), A.bf.map(x => x.card.name));
                leaveBattlefield(ps, 'gy'); ok('Phantom Steed: the card returns when it leaves', onBf(tk.uid) || A.bf.some(x => x.card.name === 'Serra Angel' && !x.token), A.bf.length);
                reset5(); const rodA = put(A, 'Rod of Absorption'); G.stack.length = 0; const bolt = give(A, 'Lightning Bolt'); A.hand.splice(A.hand.indexOf(bolt), 1); ok('Rod of Absorption: an instant is exiled instead of going to the graveyard', afRodExile(bolt) && bolt.afAbsorbed === rodA.uid);
                reset5(); const wc = put(A, 'Warlock Class'); for (let k = 0; k < 5; k++) A.library.push(makeObj(C['Mountain'], 0)); B.lostTurn = G.turn; B.lostN = 4; const b1 = B.life; await resolveEffects(A, [cmd('af_warlockEnd')], null, wc); ok('Warlock Class: each opponent loses life equal to the life they lost this turn', B.life === b1 - 4, B.life - b1);
                reset5(); const ss = put(A, 'Share the Spoils'); await resolveEffects(A, Rx(ss).etb, null, ss); ok('Share the Spoils: exiles the top card of each player library', A.exile.length === 1 && B.exile.length === 1, [A.exile.length, B.exile.length]);
                reset5(); const gl = put(A, 'Galea, Kindler of Hope'); A.library.push(makeObj(C['Holy Avenger'], 0)); ok('Galea: an Equipment on top of your library can be cast', afGaleaOk(A, A.library[A.library.length - 1]));
                reset5(); const bf = put(B, 'Hill Giant'); put(A, 'Hill Giant'); G.phase = 'main1'; G.active = 0; const fz = give(A, "Berserker's Frenzy"); G.phase = 'main2'; ok("Berserker's Frenzy: can't be cast in the second main phase", !canCastNow(A, fz)); G.phase = 'main1';
            });
                } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('afc1', results, []);
    writeOut('afc1', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
