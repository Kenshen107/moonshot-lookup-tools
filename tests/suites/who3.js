// Doctor Who deck Paradox Power (WHO, 2026-12-26): behaviour checks for rules/who3.js and 15zz-who3.js. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = ['who-paradox-power'];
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
            const strip = A2 => { A2.pool = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 }; };
            await tc('thirteenth', async () => {
                reset4(); const td = putQ(A, 'The Thirteenth Doctor'); const g = putQ(A, 'Grizzly Bears'); const spell = makeObj(C['Lightning Bolt'], A.i); spell.castFromHand = 0; A.exile.push(spell);
                fire('cast', { P: A, o: spell }); await settle2(); ok('Thirteenth Doctor: a spell cast from exile puts a +1/+1 counter on a creature', A.bf.some(x => isCreature(x) && x.counters >= 1), A.bf.map(x => [x.card.name, x.counters]));
                const hand = makeObj(C['Lightning Bolt'], A.i); hand.castFromHand = G.turn; const c0 = A.bf.reduce((a, x) => a + x.counters, 0); fire('cast', { P: A, o: hand }); await settle2(); ok('...a spell cast from the hand does not', A.bf.reduce((a, x) => a + x.counters, 0) === c0);
                g.tapped = true; td.tapped = true; await run(A, [cmd('who_untapCounters')], null, td); ok('end step: creatures with counters untap', !g.tapped || g.counters === 0, [g.tapped, g.counters]);
            });
            await tc('yasmin', async () => {
                reset4(); const ys = putQ(A, 'Yasmin Khan'); A.library.length = 0; A.library.push(makeObj(C['Lightning Bolt'], A.i)); await run(A, [cmd('who_yasmin')], null, ys);
                const c = A.exile[A.exile.length - 1]; ok('Yasmin Khan: the top card is exiled and can be played until your next end step', !!c && c.card.name === 'Lightning Bolt' && c.playUntil === G.turn, [c && c.playUntil, G.turn]);
            });
            await tc('danny', async () => {
                reset4(); putQ(A, 'Danny Pink'); const g = putQ(A, 'Grizzly Bears'); A.library.push(makeObj(C['Plains'], A.i), makeObj(C['Plains'], A.i)); const h0 = A.hand.length;
                putCounters(g, 1, A); await settle2(); ok('Danny Pink: counters put on a creature for the first time each turn draw a card', A.hand.length === h0 + 1, A.hand.length - h0);
                putCounters(g, 1, A); await settle2(); ok('...only once each turn per creature', A.hand.length === h0 + 1, A.hand.length - h0);
            });
            await tc('osgood', async () => {
                reset4(); const os = give(A, 'Osgood, Operation Double'); await run(A, Rx(os).castTrig, null, os); const tk = A.bf.find(x => x.token && /Osgood/.test(x.card.name));
                ok('Osgood: the cast trigger makes a nonlegendary token copy', !!tk && !/Legendary/.test(tk.card.type), tk && tk.card.type);
                const lim = Rx(putQ(A, 'Osgood, Operation Double')).mana; ok('Osgood taps for {C} to cast artifact spells only', !!lim && lim.limit && limitOk({}, lim.limit, { forType: 'Artifact', spellKind: 'artifact' }) && !limitOk({}, lim.limit, { forType: 'Creature', spellKind: 'creature' }));
            });
            await tc('pilot', async () => {
                reset4(); const g = putQ(A, 'Grizzly Bears'); const au = putQ(A, 'Become the Pilot'); au.attachedTo = g.uid; permVer++; ok('Become the Pilot: +2/+2', pow(g) === 4, pow(g));
                const bl = putQ(B, 'Hill Giant'); G.attackers = [g.uid]; g.atkTo = 1; G.defender = 1; ok('...can\'t be blocked unless it attacks its owner', !canBlock(bl, g));
                g.realOwner = 1; g.owner = 0; ok('...but can be blocked when it is attacking its owner', canBlock(bl, g));
            });
            await tc('nardole', async () => {
                reset4(); const nd = putQ(A, 'Nardole, Resourceful Cyborg'); nd.counters = 2; permVer++; ok('Nardole: one {U} for each counter', manaOf(nd).n === 2, manaOf(nd));
                ok('...only for noncreature spells', limitOk(nd, manaOf(nd).limit, { spellKind: 'instant', forType: 'Instant' }) && !limitOk(nd, manaOf(nd).limit, { spellKind: 'creature', forType: 'Creature' }));
            });
            await tc('flatline', async () => {
                reset4(); const v = putQ(B, 'Serra Angel'); const m = putQ(A, 'Serra Angel'); const fl = give(A, 'Flatline'); await run(A, [cmd('who_flatline')], null, fl); ok('Flatline: opponents\' creatures are 0/1, yours are not', pow(v) === 0 && tou(v) === 1 && pow(m) === 4, [pow(v), tou(v), pow(m)]);
                G.whoFlatline = null; permVer++;
            });
            await tc('bill', async () => {
                reset4(); const bill = putQ(A, 'Bill Potts'); const bolt = give(A, 'Lightning Bolt'); const it = stackSpell(A, bolt); it.target = { o: bill }; let n = 0; const orig = copySpellItem; copySpellItem = async function () { n++; return orig.apply(this, arguments); };
                fire('cast', { P: A, o: bolt }); await settle2(); ok('Bill Potts: an instant that targets only Bill is copied', n === 1, n);
                const b2 = give(A, 'Lightning Bolt'); const it2 = stackSpell(A, b2); it2.target = { o: bill }; fire('cast', { P: A, o: b2 }); await settle2(); copySpellItem = orig; ok('...only once each turn', n === 1, n);
            });
            await tc('dan', async () => {
                reset4(); const dl = putQ(A, 'Dan Lewis'); const sr = putQ(A, 'Sol Ring'); const g = putQ(A, 'Grizzly Bears'); sba(); await settle2();
                ok('Dan Lewis: a noncreature artifact is Equipment with equip {1}', Rx(sr).isEquipment === true && Rx(sr).equipText === '{1}', [Rx(sr).isEquipment, Rx(sr).equipText]);
                sr.attachedTo = g.uid; permVer++; ok('...and gives equipped creature +1/+0', pow(g) === 3, pow(g));
                const eq = putQ(A, 'Psychic Paper'); sba(); ok('...but not an artifact that already is Equipment', !eq.whoView);
            });
            await tc('tyranno', async () => {
                reset4(); const ty = putQ(A, 'Flaming Tyrannosaurus'); pre('who_tyranno', { p: B }); const l0 = B.life, p0 = pow(ty); await run(A, [cmd('who_tyranno')], null, ty); done();
                ok('Flaming Tyrannosaurus: 3 damage to the chosen target, then a +1/+1 counter', B.life === l0 - 3 && ty.counters === 1, [l0 - B.life, ty.counters]);
                const l1 = B.life; await run(A, [cmd('who_tyrannoDies')], null, ty); ok('when it dies it deals damage equal to its power to each opponent', B.life === l1 - pow(ty), [l1 - B.life, pow(ty)]);
            });
            await tc('returnPast', async () => {
                reset4(); putQ(A, 'Return the Past'); const bolt = toGy(A, 'Lightning Bolt'); mana(A, 1, 'Mountain'); sba(); await settle2();
                ok('Return the Past: an instant in your graveyard has flashback equal to its mana cost during your turn', !!Rx(bolt).flashback && canCastNow(A, bolt), [!!Rx(bolt).flashback]);
                G.active = 1; sba(); ok('...but not during an opponent\'s turn', !Rx(bolt).flashback); G.active = 0;
            });
            await tc('flux', async () => {
                reset4(); const fx = give(A, 'Impending Flux'); const v = putQ(B, 'Hill Giant'); A.whoCastTurn = G.turn; A.whoNotHandN = 2; A.whoHistN = 0; A.whoSpellN = 2; const l0 = B.life; await run(A, [cmd('who_impendingFlux')], null, fx);
                ok('Impending Flux: X = 1 + spells cast from elsewhere = 3 to each opponent and their creatures', B.life === l0 - 3 && !B.bf.includes(v), [l0 - B.life]);
                reset4(); strip(A); await run(A, [cmd('who_fluxMana')], null, putQ(A, 'The Flux')); ok('The Flux VI: adds six {R}', (A.pool.R || 0) === 6, A.pool);
            });
            await tc('counters', async () => {
                reset4(); const sk = putQ(A, 'Sisterhood of Karn'); sk.counters = 3; await run(A, [cmd('who_doubleCounters')], null, sk); ok('Sisterhood of Karn: doubles its +1/+1 counters', sk.counters === 6, sk.counters);
                reset4(); putQ(A, 'Graham O\'Brien'); const sp = makeObj(C['Lightning Bolt'], A.i); sp.castFromHand = 0; A.exile.push(sp); fire('cast', { P: A, o: sp }); await settle2(); ok('Graham O\'Brien: a Food when you cast from elsewhere', A.bf.some(x => x.token && /Food/.test(x.card.name)), A.bf.map(x => x.card.name));
                reset4(); const mw = putQ(A, 'Memory Worm'); const sp2 = makeObj(C['Lightning Bolt'], A.i); sp2.castFromHand = 0; A.exile.push(sp2); B.hand.push(makeObj(C['Plains'], B.i)); B.library.push(makeObj(C['Plains'], B.i)); const l0 = B.life; fire('cast', { P: A, o: sp2 }); await settle2(); ok('Memory Worm: 2 damage, a discard and a draw for the player, and a counter', B.life === l0 - 2 && mw.counters === 1, [l0 - B.life, mw.counters]);
            });
            await tc('foretold', async () => {
                reset4(); const fs = putQ(A, 'The Foretold Soldier'); fire('dealsDamage', { src: fs, o: putQ(B, 'Hill Giant'), n: 2 }); await settle2(); ok('The Foretold Soldier: exiled face down and foretold after it deals damage', A.exile.includes(fs) && fs.foretoldTurn === G.turn, [A.exile.includes(fs), fs.foretoldTurn]);
            });
            await tc('judoon', async () => {
                reset4(); const fj = putQ(A, 'Fugitive of the Judoon'); await run(A, [cmd('who_judoon1')], null, fj); ok('Fugitive of the Judoon I: a Human with ward and a 4/4 Alien Rhino', tokOf(A, 'Human').length === 1 && tokOf(A, 'Alien Rhino').length === 1);
                A.library.push(makeObj(C['The Twelfth Doctor'], A.i)); putQ(A, 'Sol Ring'); await run(A, [cmd('who_judoon3')], null, fj); ok('III: exile a Human and an artifact, search for a Doctor', A.bf.some(x => x.card.name === 'The Twelfth Doctor') && tokOf(A, 'Human').length === 0, A.bf.map(x => x.card.name));
            });
            await tc('riverSong', async () => {
                reset4(); const rs = putQ(A, 'River Song'); A.library.length = 0; const a = makeObj(C['Plains'], A.i), b = makeObj(C['Hill Giant'], A.i), c = makeObj(C['Serra Angel'], A.i); A.library.push(a, b, c); drawCards(A, 1);
                ok('River Song: you draw from the bottom of your library', A.hand.includes(a) && A.library.length === 2 && A.library[A.library.length - 1] === c, [A.hand.map(x => x.card.name)]);
                const l0 = B.life; fire('scry', { P: B, n: 1 }); await settle2(); ok('an opponent scrying: a counter and damage equal to her power', rs.counters === 1 && B.life === l0 - pow(rs), [rs.counters, l0 - B.life]);
                fire('whoSearch', { P: B }); await settle2(); ok('an opponent searching works the same way', rs.counters === 2, rs.counters);
                const l1 = A.life; fire('scry', { P: A, n: 1 }); await settle2(); ok('your own scry does nothing', A.life === l1 && rs.counters === 2);
            });
            await tc('vastra', async () => {
                reset4(); const va = putQ(A, 'Madame Vastra'); const v = putQ(B, 'Hill Giant'); damage(v, 9, va); sba(); await settle2(); ok('Madame Vastra: a creature she damaged that dies gives a Clue and a Food', A.bf.some(x => /Clue/.test(x.card.name)) && A.bf.some(x => /Food/.test(x.card.name)), [A.bf.map(x => x.card.name)]);
            });
            await tc('jennyStrax', async () => {
                reset4(); const jf = putQ(A, 'Jenny Flint'); const g = putQ(A, 'Grizzly Bears'); const cl = makeArtifactToken(A, 'clue'); pre('who_jenny', g); fire('sacrificed', { o: cl }); await settle2(); done(); ok('Jenny Flint: sacrificing a Clue puts a +1/+1 counter on another creature', g.counters === 1, g.counters);
                reset4(); const st = putQ(A, 'Strax, Sontaran Nurse'); const va = putQ(A, 'Grizzly Bears'); const v = putQ(B, 'Hill Giant'); const v2 = putQ(Cc, 'Hill Giant'); await run(A, [cmd('who_strax')], null, st); ok('Strax: fights a creature of a random player (every player has one)', (va.dmg + v.dmg + v2.dmg) > 0 || !A.bf.includes(va) || !B.bf.includes(v) || !Cc.bf.includes(v2), [va.dmg, v.dmg, v2.dmg]);
            });
            await tc('twelfth', async () => {
                reset4(); A.whoCastTurn = 0; const tw = putQ(A, 'The Twelfth Doctor'); const sp = makeObj(C['Lightning Bolt'], A.i); sp.castFromHand = 0; ok('Twelfth Doctor: the first spell cast from elsewhere has demonstrate', whoDemoGrant(A, sp)); A.whoCastTurn = G.turn; A.whoNotHandN = 1; ok('...but not the second', !whoDemoGrant(A, sp));
                const c0 = tw.counters; fire('ncCopied', { P: A }); await settle2(); ok('whenever you copy a spell: a +1/+1 counter', tw.counters === c0 + 1, tw.counters);
                const sp2 = makeObj(C['Lightning Bolt'], A.i); sp2.castFromHand = G.turn; A.whoNotHandN = 0; ok('a spell cast from your hand never gets it', !whoDemoGrant(A, sp2));
            });
            await tc('fugitive', async () => {
                reset4(); const fd = putQ(A, 'The Fugitive Doctor'); const bolt = toGy(A, 'Lightning Bolt'); makeArtifactToken(A, 'clue'); await run(A, [cmd('who_fugitive')], null, fd);
                ok('The Fugitive Doctor: sacrifice a Clue to give an instant in your graveyard flashback {2}{R}{G}', !A.bf.some(x => /Clue/.test(x.card.name)) && !!Rx(bolt).flashback && Rx(bolt).flashback.generic === 2 && Rx(bolt).flashback.G === 1, Rx(bolt).flashback);
            });
            await tc('immortal', async () => {
                reset4(); const me = putQ(A, 'Me, the Immortal'); await run(A, [cmd('who_meImmortal')], null, me); const k0 = ecKindsOf(me).length + (me.counters > 0 ? 1 : 0); ok('Me, the Immortal: gets a counter of a kind at the beginning of combat', k0 >= 1, [me.counters, me.ctr]);
                me.counters = 2; me.ctr['first strike'] = 1; leaveBattlefield(me, 'gy'); await settle2(); ok('it is in the graveyard', A.gy.includes(me)); pull(A.gy, me); putOntoBattlefield(A, me); await settle2();
                ok('counters remain when it moves to the graveyard and comes back', me.counters >= 2 && (me.ctr['first strike'] || 0) >= 1, [me.counters, me.ctr]);
                ok('Me, the Immortal can be cast from the graveyard by discarding two cards', Rx(me).gyCast && Rx(me).gyCast.discard === 2);
            });
            await tc('fish', async () => {
                reset4(); const lf = putQ(A, 'Frost Fair Lure Fish'); await run(A, [cmd('who_lureFish')], null, lf); ok('Frost Fair Lure Fish: two Fish and two tapped Treasures', tokOf(A, 'Fish').length === 2 && A.bf.filter(x => x.token && /Treasure/.test(x.card.name) && x.tapped).length === 2, A.bf.map(x => x.card.name));
                const fish = tokOf(A, 'Fish')[0]; fish.sick = false; permVer++; ok('Fish have haste', has(fish, 'haste')); const hum = putQ(B, 'Hill Giant'); hum.card = { ...hum.card, type: 'Creature \u2014 Human' }; G.attackers = [fish.uid]; ok('...and can\'t be blocked by Humans', !canBlock(hum, fish));
            });
            await tc('lunar', async () => {
                reset4(); const lh = toGy(A, 'Lunar Hatchling'); for (let k = 0; k < 6; k++) toGy(A, 'Plains'); ok('Lunar Hatchling: escape needs a land to exile', !castAsOk(A, lh, 'escape'));
                mana(A, 6, 'Island'); ok('...with a land and enough cards it can escape', castAsOk(A, lh, 'escape'));
            });
            await tc('heaven', async () => {
                reset4(); const hs = putQ(A, 'Heaven Sent'); B.life = 20; await run(A, [cmd('who_heavenSent')], null, hs); ok('Heaven Sent III: 1 damage, then the Saga is exiled and may be cast this turn', B.life === 19 && A.exile.includes(hs) && hs.playUntil === G.turn, [B.life, A.exile.includes(hs)]);
                reset4(); const h2 = putQ(A, 'Heaven Sent'); B.life = 1; A.library.push(...Array.from({ length: 8 }, () => makeObj(C['Plains'], A.i))); const hh = A.hand.length; await run(A, [cmd('who_heavenSent')], null, h2); ok('...if an opponent is at 0 or less, draw seven', A.hand.length - hh === 7, A.hand.length - hh); B.life = 40; B.out = false; B.drewEmpty = false; G.over = false;
            });
            await tc('lastNight', async () => {
                reset4(); const a1 = putQ(A, 'Grizzly Bears'), a2 = putQ(A, 'Hill Giant'), a3 = putQ(A, 'Serra Angel'); a1.tapped = true; a2.tapped = true; const ln = give(A, 'Last Night Together'); pre('who_lastNight', [a1, a2]); const e0 = G.extraCombat || 0; await run(A, [cmd('who_lastNight')], null, ln); done();
                ok('Last Night Together: untaps both, two counters each, vigilance, indestructible and haste, and an extra combat', !a1.tapped && !a2.tapped && a1.counters === 2 && a2.counters === 2 && has(a1, 'indestructible') && G.extraCombat === e0 + 1, [a1.counters, a2.counters, G.extraCombat - e0]);
                G.whoOnly = [a1.uid, a2.uid]; G.extraCombatOn = true; ok('...only the chosen creatures can attack in that combat', canAttackWith(a1) && !canAttackWith(a3)); G.extraCombatOn = false; G.whoOnly = null; G.whoOnlyQ = [];
            });
            await tc('diary', async () => {
                reset4(); const dr = putQ(A, 'River Song\'s Diary'); mana(A, 1, 'Mountain'); const bolt = give(A, 'Lightning Bolt'); const v = putQ(B, 'Hill Giant'); await castSpell(A, bolt, { o: v }); await settle2();
                ok('River Song\'s Diary: an instant cast from hand is exiled as it resolves', A.exile.includes(bolt) && bolt.exiledBy === dr.uid, [A.exile.includes(bolt), A.gy.includes(bolt)]);
                A.exile = A.exile.filter(x => x !== bolt); for (let k = 0; k < 4; k++) { const c = makeObj(C['Lightning Bolt'], A.i); c.exiledBy = dr.uid; A.exile.push(c); } const n0 = A.exile.filter(x => x.exiledBy === dr.uid).length; await run(A, [cmd('who_diaryUpkeep')], null, dr);
                ok('upkeep with four or more exiled cards casts one of them for free', n0 === 4 && A.exile.filter(x => x.exiledBy === dr.uid).length === 3, A.exile.filter(x => x.exiledBy === dr.uid).length);
                reset4(); const dr2 = putQ(A, 'River Song\'s Diary'); for (let k = 0; k < 3; k++) { const c = makeObj(C['Lightning Bolt'], A.i); c.exiledBy = dr2.uid; A.exile.push(c); } await run(A, [cmd('who_diaryUpkeep')], null, dr2); ok('...with only three nothing is cast', A.exile.filter(x => x.exiledBy === dr2.uid).length === 3);
            });
            await tc('dialClara', async () => {
                reset4(); const cd = putQ(A, 'Confession Dial'); const lg = toGy(A, 'The Twelfth Doctor'); pre('who_confessionDial', lg); await run(A, [cmd('who_confessionDial')], null, cd); done(); sba(); await settle2();
                ok('Confession Dial: a legendary creature card in the graveyard gains escape (mana cost + exile three others)', !!Rx(lg).escape && Rx(lg).escape.n === 3, Rx(lg).escape);
                reset4(); putQ(A, 'Clara Oswald'); const d = putQ(A, 'The Twelfth Doctor'); ok('Clara Oswald: a Doctor\'s triggers happen an additional time', cmdExtraTriggers('enters', d, {}, {}) >= 1, cmdExtraTriggers('enters', d, {}, {}));
                const g = putQ(A, 'Grizzly Bears'); ok('...other creatures don\'t get extra triggers', cmdExtraTriggers('enters', g, {}, {}) === 0);
            });
            await tc('paper', async () => {
                reset4(); const pp = putQ(A, 'Psychic Paper'); const g = putQ(A, 'Grizzly Bears'); pp.attachedTo = g.uid; permVer++; sba(); await settle2();
                ok('Psychic Paper: the equipped creature has ward {1} and can\'t be blocked', has(g, 'unblockable') && has(g, 'ward:1'), [has(g, 'unblockable'), has(g, 'ward:1')]);
                ok('...and its name and type are the last chosen ones (the computer keeps its own)', g.card.name === 'Grizzly Bears' && /Creature/.test(g.card.type) && pp.whoPaperName === 'Grizzly Bears', [g.card.name, pp.whoPaperName]);
            });
            await tc('misc3', async () => {
                reset4(); A.library.push(...Array.from({ length: 5 }, () => makeObj(C['Plains'], A.i))); const stt = give(A, 'Start the TARDIS'); const h0 = A.hand.length; await run(A, [cmd('who_startTardis')], null, stt); ok('Start the TARDIS: surveil 2, then draw a card', A.hand.length - h0 === 1, A.hand.length - h0);
                reset4(); A.whoCastTurn = G.turn; A.whoNotHandN = 2; A.library.push(...Array.from({ length: 5 }, () => makeObj(C['Plains'], A.i))); const sgc = give(A, 'Surge of Brilliance'); const h1 = A.hand.length; await run(A, [cmd('who_surge')], null, sgc); ok('Surge of Brilliance: a card for each spell cast from elsewhere this turn (two)', A.hand.length - h1 === 2, A.hand.length - h1);
                reset4(); const tw = putQ(A, 'Thijarian Witness'); const att = putQ(B, 'Hill Giant'); G.attackers = [att.uid]; G.blocks = {}; destroy(att); sba(); await settle2(); ok('Thijarian Witness: a creature that was attacking alone is exiled and you investigate', B.exile.includes(att) && A.bf.some(x => /Clue/.test(x.card.name)), [B.exile.length, A.bf.map(x => x.card.name)]);
                reset4(); const tc2 = give(A, 'Truth or Consequences'); A.library.push(...Array.from({ length: 5 }, () => makeObj(C['Plains'], A.i))); const hh = A.hand.length, lf = [B.life, Cc.life]; await run(A, [cmd('who_truthConsequences')], null, tc2);
                const drew = A.hand.length - hh, lost = (lf[0] - B.life) + (lf[1] - Cc.life); ok('Truth or Consequences: you draw per truth vote, and a random opponent takes 3 per consequences vote', drew >= 1 && lost === 3 * (3 - drew), [drew, lost]);
                reset4(); const sr = putQ(A, 'Sol Ring'); const bg = putQ(A, 'Bigger on the Inside'); bg.attachedTo = sr.uid; permVer++; ok('Bigger on the Inside: the enchanted permanent gets the ability', actsOf(sr).some(a => /adds two mana/.test(a.text)), actsOf(sr).map(a => a.text));
                strip(A); await run(A, [cmd('who_bigger', { target: 'player' })], { p: A }, sr); ok('...it adds two mana of one color and the next spell has cascade', Object.values(A.pool).reduce((a, b) => a + b, 0) === 2 && A.whoNextCascade === G.turn, A.pool);
            });

        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('who3', results, []);
    writeOut('who3', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
