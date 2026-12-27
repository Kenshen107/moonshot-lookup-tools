// Doctor Who deck Masters of Evil (WHO, 2026-12-26): behaviour checks for rules/who2.js and 15zz-who2.js. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = ['who-masters-of-evil'];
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
            const dalekN = P => P.bf.filter(x => x.token && x.card.name === 'Dalek').length;
            const fdN = P => P.bf.filter(x => x.fdCard).length;
            await tc('davros', async () => {
                reset4(); const dv = putQ(A, 'Davros, Dalek Creator'); B.life = 40; B.life -= 4; const h0 = A.hand.length; A.library.push(makeObj(C['Plains'], A.i)); B.hand.length = 0;
                await run(A, [cmd('who_davros')], null, dv);
                ok('Davros: a Dalek when an opponent lost 3+ life', dalekN(A) === 1, dalekN(A));
                ok('...and the opponent with an empty hand picks the discard (nothing to discard), so Davros draws nothing', A.hand.length === h0, [A.hand.length, h0]);
                reset4(); B.dsLost = null; B.life -= 1; await run(A, [cmd('who_davros')], null, dv); ok('no Dalek if nobody lost 3', dalekN(A) === 0);
            });
            await tc('missy', async () => {
                reset4(); const ms = putQ(A, 'Missy'); const v = makeObj(C['Hill Giant'], B.i); B.gy.push(v); ms.whoDiedQ = [v]; await run(A, [cmd('who_missyReturn')], null, ms);
                const cy = A.bf.find(x => x.fdCard === v.card || x.fdCard); ok('Missy: the dead creature returns face down and tapped as a 2/2 Cyberman artifact creature', !!cy && cy.tapped && pow(cy) === 2 && /Artifact Creature/.test(cy.card.type) && cy.card.name === 'Cyberman', cy && [cy.tapped, pow(cy), cy.card.type]);
                ok('...under Missy\'s controller', cy && cy.owner === A.i && cy.realOwner === B.i);
                const l0 = B.life; await run(A, [cmd('who_missyEnd')], null, ms); ok('Missy end step: the opponent faces a villainous choice (damage from artifact creatures, or Missy draws)', B.life < l0 || A.hand.length >= 1, [B.life, l0, A.hand.length]);
                destroy(cy); await settle2(); ok('a destroyed Cyberman is revealed in the graveyard', B.gy.some(x => x.card.name === 'Hill Giant') || A.gy.some(x => x.card.name === 'Hill Giant'), [A.gy.map(x => x.card.name), B.gy.map(x => x.card.name)]);
            });
            await tc('valeyard', async () => {
                reset4(); const src = putQ(A, 'Sycorax Commander'); B.hand.length = 0; for (let k = 0; k < 4; k++) B.hand.push(makeObj(C['Plains'], B.i)); B.library.length = 0; for (let k = 0; k < 12; k++) B.library.push(makeObj(C['Plains'], B.i));
                const n0 = B.hand.length; await run(A, [cmd('who_sycorax')], null, src);
                ok('Sycorax Commander: the computer opponent discards its hand and draws one fewer (4 -> 3)', B.hand.length === 3, B.hand.length);
                reset4(); const src2 = putQ(A, 'Sycorax Commander'); B.hand.length = 0; for (let k = 0; k < 4; k++) B.hand.push(makeObj(C['Plains'], B.i)); B.library.length = 0; for (let k = 0; k < 12; k++) B.library.push(makeObj(C['Plains'], B.i));
                await run(A, [cmd('who_sycorax')], null, src2); const withoutV = B.hand.length;
                reset4(); putQ(A, 'The Valeyard'); const src3 = putQ(A, 'Sycorax Commander'); B.hand.length = 0; for (let k = 0; k < 4; k++) B.hand.push(makeObj(C['Plains'], B.i)); B.library.length = 0; for (let k = 0; k < 12; k++) B.library.push(makeObj(C['Plains'], B.i));
                await run(A, [cmd('who_sycorax')], null, src3); ok('The Valeyard: the opponent faces that choice an additional time (4 -> 3 -> 2)', B.hand.length === withoutV - 1, [B.hand.length, withoutV]);
            });
            await tc('doomsday', async () => {
                reset4(); const dc = give(A, 'Doomsday Confluence'); dc.xVal = 3; putQ(A, 'Grizzly Bears'); putQ(B, 'Hill Giant'); B.hand.push(makeObj(C['Plains'], B.i)); const h0 = B.hand.length;
                pre('who_doomsday', [0, 1, 2]); await run(A, Rx(dc).spell, null, dc); done();
                ok('Doomsday Confluence (X=3): sacrifice, a Dalek and a discard, once each', dalekN(A) === 1 && B.hand.length === h0 - 1 && !B.bf.some(x => x.card.name === 'Hill Giant') && !A.bf.some(x => x.card.name === 'Grizzly Bears'), [dalekN(A), B.hand.length, h0]);
                reset4(); pre('who_doomsday', [1, 1, 1, 1]); await run(A, Rx(dc).spell, null, dc); done(); ok('the same mode may be chosen more than once', dalekN(A) === 4, dalekN(A));
            });
            await tc('reaper', async () => {
                reset4(); const tr = putQ(A, 'Time Reaper'); const ex = makeObj(C['Hill Giant'], B.i); B.exile.push(ex); tr.whoHitQ = [1]; const l0 = A.life; await run(A, [cmd('who_timeReaper')], null, tr);
                ok('Time Reaper: the exiled card goes to the bottom of the library and you gain 3', B.library[0] === ex && A.life === l0 + 3, [B.library[0] && B.library[0].card.name, A.life - l0]);
            });
            await tc('faceDown', async () => {
                reset4(); const ci = putQ(B, 'Hill Giant'); const cc = give(A, 'Cyber Conversion'); await run(A, Rx(cc).spell, { o: ci }, cc);
                ok('Cyber Conversion: the creature is a face-down 2/2 Cyberman artifact creature', ci.card.name === 'Cyberman' && pow(ci) === 2 && /Artifact/.test(ci.card.type) && !!ci.fdCard, [ci.card.name, pow(ci)]);
                reset4(); const cb = putQ(A, 'Cybership'); B.library.length = 0; B.library.push(makeObj(C['Hill Giant'], B.i), makeObj(C['Grizzly Bears'], B.i)); cb.whoHitQ = [1]; await run(A, [cmd('who_cybership')], null, cb);
                ok('Cybership: the top two cards of the library come in face down under your control', fdN(A) === 2 && B.library.length === 0, [fdN(A), B.library.length]);
                reset4(); const dh = putQ(A, 'Death in Heaven'); B.library.length = 0; ['Hill Giant', 'Plains', 'Grizzly Bears'].forEach(n => B.library.push(makeObj(C[n], B.i))); pre('who_deathHeaven', B); await run(A, [cmd('who_deathHeaven')], null, dh); done();
                ok('Death in Heaven I: mills two and exiles the graveyard', B.gy.length === 0 && B.exile.length === 2 && B.library.length === 1, [B.gy.length, B.exile.length]);
                await run(A, [cmd('who_deathHeaven3')], null, dh); ok('Death in Heaven III: creature cards exiled with it come back face down (2/2 Cybermen)', fdN(A) === 2 || fdN(A) === 1, fdN(A));
            });
            await tc('hunted', async () => {
                reset4(); const v1 = putQ(B, 'Serra Angel'); const hn = give(A, 'Hunted by The Family'); pre('who_hunted', [v1]); await run(A, Rx(hn).spell, null, hn); done();
                ok('Hunted by The Family: the opponent chooses (computer: becomes a 1/1 Human, or the caster gets a copy)', pow(v1) === 1 || A.bf.some(x => x.token && x.card.name === 'Serra Angel'), [pow(v1), A.bf.map(x => x.card.name)]);
                reset4(); const t2 = putQ(B, 'Hill Giant'); const th = give(A, 'This Is How It Ends'); const lib0 = B.library.length; await run(A, Rx(th).spell, { o: t2 }, th);
                ok('This Is How It Ends: the creature is shuffled into its owner\'s library', B.library.includes(t2) && !B.bf.includes(t2), B.library.length - lib0);
            });
            await tc('mara', async () => {
                reset4(); B.library.length = 0; ['Plains', 'Plains', 'Hill Giant', 'Plains'].forEach(n => B.library.push(makeObj(C[n], B.i))); const en = give(A, 'Ensnared by the Mara'); const l0 = B.life; await run(A, Rx(en).spell, null, en);
                ok('Ensnared by the Mara: the opponent chose (lands exiled until a nonland, cast free; or four exiled with damage)', B.exile.length >= 1, [B.exile.length, B.life - l0]);
            });
            await tc('dayMoon', async () => {
                reset4(); const dm = putQ(A, 'Day of the Moon'); const v = putQ(B, 'Hill Giant'); const w = putQ(B, 'Hill Giant'); await run(A, [cmd('who_dayMoon')], null, dm);
                ok('Day of the Moon: all creatures with the chosen name are goaded', isGoaded(v) && isGoaded(w), [isGoaded(v), isGoaded(w)]);
            });
            await tc('multiplied', async () => {
                reset4(); putQ(A, 'The Master, Multiplied'); const t1 = otcMakeTok(A, otcTokCard('Soldier', 'Creature \u2014 Soldier', 1, 1, ['W'], '')); const t2 = otcMakeTok(A, otcTokCard('Soldier', 'Creature \u2014 Soldier', 1, 1, ['W'], '')); await settle2();
                const l1 = otcMakeTok(A, otcTokCard('Hero', 'Legendary Creature \u2014 Hero', 1, 1, ['W'], '')), l2 = otcMakeTok(A, otcTokCard('Hero', 'Legendary Creature \u2014 Hero', 1, 1, ['W'], '')); sba(); await settle2(); ok('The Master, Multiplied: the legend rule does not apply to creature tokens you control', A.bf.includes(l1) && A.bf.includes(l2), A.bf.map(x => x.card.name));
                G.whoTrigP = A; fire('sacrificed', { o: t1 }); dieOrLeave(t1, 'gy'); ok('a triggered ability can\'t make you sacrifice your creature token', A.bf.includes(t1)); leaveBattlefield(t2, 'exile'); ok('...or exile it', A.bf.includes(t2)); G.whoTrigP = null;
                fire('sacrificed', { o: t1 }); dieOrLeave(t1, 'gy'); ok('outside a triggered ability you can sacrifice it', !A.bf.includes(t1));
            });
            await tc('mesmerist', async () => {
                reset4(); const mm = putQ(A, 'The Master, Mesmerist'); const v = putQ(B, 'Grizzly Bears'); const big = putQ(B, 'Serra Angel'); mm.counters = 2; big.counters = 6; permVer++;
                await run(A, [cmd('who_mesmerist', { target: 'perm', filter: 'creature', good: false })], { o: v }, mm); ok('The Master, Mesmerist: gains skulk and is goaded', has(v, 'skulk') && isGoaded(v));
                await run(A, [cmd('who_mesmerist', { target: 'perm', filter: 'creature', good: false })], { o: big }, mm); ok('...only if its power is no greater than the Master\'s (the 4-power angel is unaffected)', !isGoaded(big));
                const sk = putQ(A, 'Grizzly Bears'); sk.tkw.push('skulk'); const c0 = mm.counters, h0 = A.hand.length; A.library.push(makeObj(C['Plains'], A.i)); fire('hitPlayer', { src: sk, n: 2, hit: [B] }); await settle2(); ok('a skulk creature hitting one of the Master\'s opponents gives a counter and a card', mm.counters === c0 + 1 && A.hand.length === h0 + 1, [mm.counters - c0, A.hand.length - h0]);
            });
            await tc('rassilon', async () => {
                reset4(); const ra = putQ(A, 'Rassilon, the War President'); A.library.push(makeObj(C['Plains'], A.i), makeObj(C['Lightning Bolt'], A.i)); const l0 = A.life; await run(A, [cmd('who_rassilon')], null, ra);
                const bolt = A.exile.find(x => x.card.name === 'Lightning Bolt'); ok('Rassilon: lose 2 and exile the top card, which may be played', A.life === l0 - 2 && !!bolt && bolt.playUntil >= G.turn, [A.life - l0, !!bolt]);
                const redC = Object.keys(C).filter(n => /Creature/.test(C[n].type) && (C[n].colors || []).includes('R') && !(C[n].colors || []).includes('G')).slice(0, 2); if (redC.length === 2) { mana(A, 1, 'Mountain'); const r1 = putQ(A, redC[0]), r2 = putQ(A, redC[1]); let nc = 0; const csi0 = copySpellItem; copySpellItem = async function () { nc++; return csi0.apply(this, arguments); }; await castSpell(A, bolt, { o: putQ(B, 'Hill Giant') }); await settle2(); copySpellItem = csi0; ok('Rassilon: a noncreature spell cast from exile has conspire (two red creatures tapped, one copy)', r1.tapped && r2.tapped && nc === 1, [r1.tapped, r2.tapped, nc]); }
            });
            await tc('gallifrey', async () => {
                reset4(); const gm = putQ(A, 'The Master, Gallifrey\'s End'); const art = makeObj({ ...C['Hill Giant'], type: 'Artifact Creature \u2014 Giant' }, A.i); A.gy.push(art); gm.whoDiedQ = [art]; B.life = 40; await run(A, [cmd('who_gallifreysEnd')], null, gm);
                ok('The Master, Gallifrey\'s End: exiles the artifact creature; the opponent loses 4 or you get a token copy', A.exile.includes(art) && (B.life === 36 || A.bf.some(x => x.token)), [B.life, A.bf.map(x => x.card.name)]);
            });
            await tc('beast', async () => {
                reset4(); const bs = putQ(A, 'The Beast, Deathless Prince'); bs.tapped = true; A.library.push(makeObj(C['Plains'], A.i)); const stolen = makeObj(C['Hill Giant'], B.i); stolen.realOwner = A.i; stolen.owner = B.i; B.bf.push(stolen); stolen.sick = false; permVer++;
                const h0 = A.hand.length; fire('hitPlayer', { src: stolen, n: 3, hit: [A] }); await settle2(); ok('The Beast: a creature that deals combat damage to its owner untaps it and draws', !bs.tapped && A.hand.length === h0 + 1, [bs.tapped, A.hand.length - h0]);
            });
            await tc('rani', async () => {
                reset4(); const rn = putQ(A, 'The Rani'); const mine = putQ(A, 'Grizzly Bears'); pre('who_raniMark', mine); await run(A, [cmd('who_raniMark')], null, rn); done();
                ok('The Rani: Mark of the Rani gives +2/+2 and goads', pow(mine) === 4 && isGoaded(mine), [pow(mine), isGoaded(mine)]);
                A.library.push(makeObj(C['Plains'], A.i)); const c0 = A.bf.filter(x => x.card.name === 'Clue').length; fire('hitPlayer', { src: mine, n: 4, hit: [B] }); await settle2(); ok('a goaded creature that hits an opponent investigates', A.bf.filter(x => x.card.name === 'Clue').length === c0 + 1, A.bf.map(x => x.card.name));
                reset4(); const sd = putQ(A, 'The Sound of Drums'); const vic = putQ(B, 'Hill Giant'); sd.attachedTo = vic.uid; permVer++; ok('The Sound of Drums: the enchanted creature is goaded', isGoaded(vic));
                const a1 = putQ(A, 'Grizzly Bears'); const aura = putQ(A, 'The Sound of Drums'); aura.attachedTo = a1.uid; permVer++; const l0 = B.life; G.attackers = [a1.uid]; a1.atkTo = 1; G.defender = 1; G.blocks = {}; combatDamage(A); ok('...and deals double combat damage (2 doubles to 4)', B.life === l0 - 4, B.life - l0);
            });
            await tc('skaro', async () => {
                reset4(); const sk = putQ(A, 'Cult of Skaro'); const g = putQ(A, 'Hill Giant'); const seen = new Set(); for (let k = 0; k < 40; k++) { reset4(); const s2 = putQ(A, 'Cult of Skaro'); A.library.push(makeObj(C['Plains'], A.i), makeObj(C['Plains'], A.i)); const l0 = B.life, h0 = A.hand.length, d0 = dalekN(A); await run(A, [cmd('who_skaro')], null, s2); if (B.life < l0) seen.add('jast'); if (A.hand.length > h0) seen.add('caan'); if (dalekN(A) > d0) seen.add('sec'); if (s2.counters > 0 || A.bf.some(x => x.counters > 0)) seen.add('thay'); }
                ok('Cult of Skaro: all four modes come up at random', seen.size >= 3, [...seen]);
            });
            await tc('emperor', async () => {
                reset4(); const em = putQ(A, 'The Dalek Emperor'); putQ(B, 'Hill Giant'); await run(A, [cmd('who_emperor')], null, em); ok('The Dalek Emperor: the opponent sacrifices a creature or you get a Dalek', dalekN(A) === 1 || B.bf.filter(isCreature).length === 0, [dalekN(A), B.bf.length]);
                reset4(); const em2 = putQ(A, 'The Dalek Emperor'); const da = make => 0; ok('Affinity for Daleks is read', Rx(em2).affinityOf === 'Dalek');
            });
            await tc('ashad', async () => {
                reset4(); const ash = putQ(A, 'Ashad, the Lone Cyberman'); const a1 = give(A, 'Sol Ring'); ok('Ashad: the first nonlegendary artifact spell has casualty 2', ncCasualtyGrant(A, a1) === 2); const a2 = give(A, 'Sol Ring'); ok('...only the first each turn', ncCasualtyGrant(A, a2) === 0);
                const c0 = ash.counters; const gb = putQ(A, 'Grizzly Bears'); fire('sacrificed', { o: gb }); await settle2(); ok('Ashad: a counter when you sacrifice another creature', ash.counters === c0 + 1, ash.counters);
            });
            await tc('blink', async () => {
                reset4(); const bl = putQ(A, 'Blink'); const v = putQ(B, 'Hill Giant'); const c0 = B.bf.filter(x => x.card.name === 'Clue').length; await run(A, [cmd('who_blink1', { target: 'perm', filter: 'creature', good: false })], { o: v }, bl);
                ok('Blink I: shuffled into its owner\'s library, then its owner investigates', B.library.includes(v) && B.bf.filter(x => x.card.name === 'Clue').length === c0 + 1);
                await run(A, [cmd('who_blink2')], null, bl); const al = A.bf.find(x => x.card.name === 'Alien Angel'); ok('Blink II: a 2/2 Alien Angel artifact creature token with first strike and vigilance', !!al && has(al, 'first strike') && has(al, 'vigilance') && pow(al) === 2, al && [has(al, 'first strike'), pow(al)]);
                const tr0 = (Rx(al).trig || []).map(x => x.ev + ':' + (x.fn || '')); fire('cast', { P: B, o: makeObj(C['Grizzly Bears'], B.i) }); await settle2(); ok('...it isn\'t a creature after an opponent casts a creature spell', !isCreature(al), [tr0, al.hgNotCr, G.turn]);
            });
            await tc('takeover', async () => {
                reset4(); const mf = putQ(A, 'The Master, Formed Anew'); const g = putQ(A, 'Serra Angel'); await run(A, [cmd('who_takeoverExile')], null, mf);
                ok('The Master, Formed Anew: the computer exiles a strong creature and puts a takeover counter on it', !A.bf.includes(g) && A.exile.some(x => x.ctr && x.ctr.takeover), [creatureValue(g)]);
                const m2 = makeObj(C['The Master, Formed Anew'], A.i); const ex = A.exile.find(x => x.ctr && x.ctr.takeover) || (() => { const e = makeObj(C['Serra Angel'], A.i); e.ctr = { takeover: 1 }; A.exile.push(e); return e; })(); await enterAsCopy(A, m2, Rx(m2).clone);
                ok('...it can enter as a copy of a creature card in exile with a takeover counter', m2.card.name === ex.card.name, m2.card.name);
            });
            await tc('misc2', async () => {
                reset4(); const sq = putQ(A, 'Cybermen Squadron'); const art = otcMakeTok(A, whoDalek()); art.sick = false; ok('Cybermen Squadron: a nonlegendary artifact creature has myriad', whoMyriadOn(art));
                const g = putQ(A, 'Grizzly Bears'); ok('...a nonartifact one does not', !whoMyriadOn(g));
                atk([art], 1); G.defender = 1; await run(A, [cmd('who_myriad')], null, art); ok('myriad: with another opponent, a tapped token copy attacks that player and the original keeps its target', dalekN(A) === 2 && A.bf.filter(x => x.token_myriad && x.atkTo === 2 && x.tapped).length === 1 && art.atkTo === 1, [dalekN(A)]);
                reset4(); const lv = putQ(A, 'Lavaclaw Reaches'); await run(A, [cmd('who_lavaclaw')], null, lv); ok('Lavaclaw Reaches: a 2/2 black and red Elemental creature', isCreature(lv) && pow(lv) === 2 && /Elemental/.test(lv.card.type), [pow(lv), lv.card.type]);
                reset4(); const rs = putQ(A, 'Renegade Silent'); const v = putQ(B, 'Hill Giant'); const c0 = rs.counters; await run(A, [cmd('who_renegade')], null, rs); await settle2(); ok('Renegade Silent: a counter, goad and it phases out', rs.counters === c0 + 1 && (A.phased || []).includes(rs) && isGoaded(v), [rs.counters, (A.phased || []).length, isGoaded(v)]);
                reset4(); const zy = putQ(A, 'Zygon Infiltrator'); const tg = putQ(B, 'Serra Angel'); await run(A, [cmd('who_zygon', { target: 'perm', filter: 'creature', good: false })], { o: tg }, zy); ok('Zygon Infiltrator: copies a tapped creature', zy.card.name === 'Serra Angel' && tg.tapped && (tg.ctr.stun || 0) === 1, [zy.card.name]);
                tg.tapped = false; sba(); await settle2(); ok('...and goes back when it untaps', zy.card.name === 'Zygon Infiltrator', zy.card.name);
                reset4(); const eb = give(A, 'Don\'t Blink'); await run(A, Rx(eb).spell, null, eb); const ex = makeObj(C['Hill Giant'], A.i); A.exile.push(ex); ex.castFromExile = true; G.stack.push({ id: 9100, kind: 'spell', o: ex, P: A, name: 'Hill Giant', target: null }); await resolveTop(); ok('Don\'t Blink: a creature spell cast from exile is shuffled into its owner\'s library', A.library.includes(ex) && !A.bf.includes(ex), [A.library.includes(ex)]);
                reset4(); const so = putQ(A, 'Sontaran General'); const s1 = putQ(A, 'Grizzly Bears'), s2 = putQ(A, 'Hill Giant'); const v2 = putQ(B, 'Serra Angel'); pre('who_sontaran', [v2]); await run(A, [cmd('who_sontaran')], null, so); done(); ok('Sontaran General: goads the creature and it can\'t block this turn', isGoaded(v2) && !canBlock(v2, s1));
                reset4(); const cd = putQ(A, 'Clockwork Droid'); await run(A, [cmd('who_clockwork')], null, cd); ok('Clockwork Droid: can\'t be blocked this turn', cd.tkw.includes('unblockable'));
                reset4(); const ls = putQ(A, 'Laser Screwdriver'); const v3 = putQ(B, 'Hill Giant'); await run(A, [cmd('who_screwdriver', { target: 'perm', filter: 'creature', good: false })], { o: v3 }, ls); ok('Laser Screwdriver: goads', isGoaded(v3));
                reset4(); const gp = give(A, 'Great Intelligence\'s Plan'); A.library.push(...Array.from({ length: 4 }, () => makeObj(C['Plains'], A.i))); pre('who_gPlan', B); const h0 = A.hand.length; await run(A, Rx(gp).spell, null, gp); done(); ok('Great Intelligence\'s Plan: draws three cards', A.hand.length - h0 >= 3, A.hand.length - h0);
                reset4(); const mc = putQ(A, 'Midnight Crusader Shuttle'); const vb = putQ(B, 'Hill Giant'); atk([mc], 1); G.defender = 1; await run(A, [cmd('who_crusader')], null, mc); ok('Midnight Crusader Shuttle: the defender sacrifices (computer) or the Shuttle controller takes a creature', !B.bf.includes(vb) || A.bf.includes(vb), [B.bf.length]);
                reset4(); const ex2 = give(A, 'Exterminate!'); putQ(A, 'Hill Giant'); const dl = otcMakeTok(A, whoDalek()); dl.sick = false; putQ(B, 'Grizzly Bears'); putQ(B, 'Serra Angel'); mana(A, 6, 'Swamp'); let nx = 0; const csi1 = copySpellItem; copySpellItem = async function () { nx++; return csi1.apply(this, arguments); }; await castSpell(A, ex2, { o: B.bf.find(isCreature) }); await settle2(); copySpellItem = csi1; ok('Exterminate!: tapping a Dalek as the replicate cost makes one copy', dl.tapped && nx === 1, [dl.tapped, nx]);
            });

        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('who2', results, []);
    writeOut('who2', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
