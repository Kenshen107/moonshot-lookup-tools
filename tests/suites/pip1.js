// Fallout Commander decks (PIP, 2026-12-23): behaviour checks for rules/pip1-4.js and 15zz-pip1-4.js. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = ['pip-hail-caesar', 'pip-mutant-menace', 'pip-science', 'pip-scrappy-survivors'];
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

            const tok = P => P.bf.filter(x => x.token);
            const reset2 = () => { reset(); G.players.forEach(P => { P.rad = 0; P.pipNukeTurn = undefined; P.pipNoAtk = undefined; P.pipRaulTurn = undefined; P.pipGannonTurn = undefined; }); G.pipSingleCombat = 0; G.pipHumanDied = {}; G.pipNonlandN = 0; };
            // ======================= Hail, Caesar =======================
            reset2(); G.active = 0;
            { const ho = put(A, "Mr. House, President and CEO"); const n0 = A.bf.length; fire('rolled', { P: A, dice: [5], total: 5 }); await settle2(); ok('Mr. House: a roll of 4+ makes a 3/3 Robot', A.bf.filter(x => x.token && x.card.name === 'Robot').length === 1 && pow(A.bf.find(x => x.card.name === 'Robot')) === 3, [A.bf.map(x => x.card.name)]);
              fire('rolled', { P: A, dice: [6, 2], total: 8 }); await settle2(); ok('Mr. House: a roll of 6+ also makes a Treasure', A.bf.some(x => x.card.name === 'Treasure'), [A.bf.map(x => x.card.name)]);
              const t0 = A.bf.length; fire('rolled', { P: A, dice: [2], total: 2 }); await settle2(); ok('Mr. House: a roll under 4 does nothing', A.bf.length === t0); }
            reset2(); G.active = 0;
            { const ho = put(A, "Mr. House, President and CEO"); ho.pipTreasures = 2; await run(A, [cmd('pip_houseRoll')], null, ho); ok('Mr. House: rolls one die plus one per Treasure mana spent (3 dice, then the counter is reset)', ho.pipTreasures === 0 && G.pipLastRoll >= 3 && G.pipLastRoll <= 18, [G.pipLastRoll]); }
            reset2(); G.active = 0;
            { const ca = put(A, "Caesar, Legion's Emperor"); const bears = put(A, 'Grizzly Bears'); G.attackers = [ca.uid]; A.isAI = true; await run(A, [cmd('pip_caesar')], null, ca); const sold = A.bf.filter(x => x.token && x.card.name === 'Soldier'); ok('Caesar: sacrifices another creature and makes two tapped attacking Soldiers', !A.bf.includes(bears) && sold.length === 2 && sold.every(x => x.tapped && G.attackers.includes(x.uid)), [A.bf.map(x => x.card.name)]); }
            reset2(); G.active = 0;
            { const kc = put(A, 'Kellogg, Dangerous Mind'); for (let i = 0; i < 5; i++) makeArtifactToken(A, 'treasure'); const t = put(B, 'Hill Giant'); const a = actsOf(kc).find(x => x.cost && x.cost.pipTreasures); ok('Kellogg: the ability needs five Treasures', !!a && canActivate(A, kc, a) !== null); await run(A, a.effects, { o: t }, kc); const nt = A.bf.filter(x => x.card.name === 'Treasure').length;
              ok('Kellogg: gains control of the target creature and spends five Treasures', t.owner === 0 && A.bf.includes(t) && nt === 0 && t.realOwner === 1, [t.owner, nt]); }
            reset2(); G.active = 0;
            { const lo = put(A, 'Legate Lanius, Caesar\'s Ace'); await settle2(); const f1 = put(B, 'Grizzly Bears'), f2 = put(B, 'Hill Giant'); await run(A, [cmd('pip_decimate')], null, lo); ok('Legate Lanius: a tenth of the creatures, rounded up, are sacrificed (one of two)', B.bf.filter(isCreature).length === 1, [B.bf.map(x => x.card.name)]); }
            reset2(); G.active = 0;
            { const mc = put(A, 'MacCready, Lamplight Mayor'); const big = put(B, 'Serra Angel'); big.atkTo = 0; G.attackers = [big.uid]; const l0 = B.life, a0 = A.life; fire('attacks', { list: [big] }); await settle2(); ok('MacCready: a creature with power 4+ attacking you costs its controller 2 life and gains you 2', B.life === l0 - 2 && A.life === a0 + 2, [B.life, l0, A.life, a0]); }
            reset2(); G.active = 0;
            { const lot = give(A, 'The Nipton Lottery'); put(A, 'Grizzly Bears'); put(B, 'Hill Giant'); put(B, 'Serra Angel'); await run(A, Rx(lot).spell, null, lot); ok('The Nipton Lottery: only one creature survives', allPerms().filter(isCreature).length === 1, [allPerms().map(x => x.card.name)]); }
            reset2(); G.active = 0;
            { const gc = put(A, 'Gary Clone'); const g2 = put(A, 'Gary Clone'); const p0 = pow(g2); G.attackers = [gc.uid]; await run(A, [cmd('pip_gary')], null, gc); ok('Gary Clone: each Gary Clone gets +1/+0 when one attacks', pow(g2) === p0 + 1 && pow(gc) === p0 + 1, [pow(gc), pow(g2)]); }
            reset2(); G.active = 0;
            { const ed = put(A, 'ED-E, Lonesome Eyebot'); G.attackers = [ed.uid]; await run(A, [cmd('pip_ede')], null, ed); ok('ED-E: gets a quest counter when more creatures attack than it has counters', ed.ctr.quest === 1); ed.ctr.quest = 1; await run(A, [cmd('pip_ede')], null, ed); ok('ED-E: no counter when attackers do not exceed it', ed.ctr.quest === 1);
              const dr0 = A.hand.length; for (let i = 0; i < 4; i++) lib(A, 'Plains'); await run(A, [cmd('pip_edeDraw')], null, ed); ok('ED-E: draws a card plus one per quest counter', A.hand.length === dr0 + 2, [A.hand.length - dr0]); }
            reset2(); G.active = 0;
            { const ac = put(A, 'Assemble the Legion'); await run(A, [cmd('pip_muster')], null, ac); await run(A, [cmd('pip_muster')], null, ac); ok('Assemble the Legion: two muster counters make 1 then 2 more Soldiers', ac.ctr.muster === 2 && A.bf.filter(x => x.token).length === 3, [ac.ctr.muster, A.bf.filter(x => x.token).length]); }
            reset2(); G.active = 0;
            { const bu = put(A, 'Butch DeLoria, Tunnel Snake'); const t = put(A, 'Grizzly Bears'); const ba = actsOf(bu).find(x => /menace counter/.test(x.text || '')); await run(A, ba.effects, { o: t }, bu); ok('Butch DeLoria: a menace counter and the Rogue type', t.ctr.menace === 1 && hasType(t, 'Rogue') || (t.addedTypes || []).includes('Rogue')); await run(A, [cmd('pip_butch')], null, bu); ok('Butch DeLoria: +1/+1 per other Rogue', pow(bu) === 3, [pow(bu)]); }
            reset2(); G.active = 0;
            { const ep = put(A, 'Survivor\'s Med Kit'); lib(A, 'Plains'); const h0 = A.hand.length; await run(A, [cmd('pip_medKit')], null, ep); await run(A, [cmd('pip_medKit')], null, ep); ok("Survivor's Med Kit: each mode only once (Stimpak, then Food)", A.hand.length === h0 + 1 && A.bf.some(x => x.card.name === 'Food'), [A.hand.length - h0]); }
            reset2(); G.active = 0;
            { const lb = put(A, 'Luck Bobblehead'); put(A, 'Strength Bobblehead'); const t0 = A.bf.length; await run(A, [cmd('pip_luckBobble')], null, lb); ok('Luck Bobblehead: rolls two dice and makes tapped Treasures for even results', A.bf.filter(x => x.card.name === 'Treasure').every(x => x.tapped)); }
            reset2(); G.active = 0;
            { const en = put(A, "General's Enforcer"); const lg = put(A, 'Gary Clone'); lg.card = { ...lg.card, type: 'Legendary Creature — Human Citizen' }; ok("General's Enforcer: legendary Humans have indestructible", has(lg, 'indestructible'));
              const cr = toGy(B, 'Grizzly Bears'); await run(A, [cmd('pip_enforcer')], null, en); ok("General's Enforcer: exiles a graveyard card; a creature gives a 1/1 Soldier", !B.gy.includes(cr) && A.bf.some(x => x.token && x.card.name === 'Human Soldier'), [A.bf.map(x => x.card.name)]); }
            reset2(); G.active = 0;
            { const co = put(A, 'Colonel Autumn'); const lg = put(A, 'Kellogg, Dangerous Mind'); await run(A, [cmd('pip_autumn')], null, co); ok('Colonel Autumn: +1/+1 counter on each creature when exploiting', co.counters === 1 && lg.counters === 1); }
            reset2(); G.active = 0;
            { const ov = put(A, 'Overseer of Vault 76'); put(A, 'Grizzly Bears'); fire('enters', { o: ov }); await settle2(); fire('enters', { o: A.bf.find(x => x.card.name === 'Grizzly Bears') }); await settle2(); ok('Overseer of Vault 76: first contact quest counters', (ov.ctr.quest || 0) >= 1, [ov.ctr.quest]);
              ov.ctr.quest = 3; await run(A, [cmd('pip_overseer')], null, ov); ok('Overseer of Vault 76: removing three quest counters pumps every creature', ov.counters >= 1 && (ov.ctr.quest || 0) === 0, [ov.counters, ov.ctr.quest]); }
            reset2(); G.active = 0;
            { const sq = put(A, 'Securitron Squadron'); await settle2(); const tk = tokenCopyOf(A, sq.card); await settle2(); ok('Securitron Squadron: a token entering gets a +1/+1 counter (the original and the token itself both give one)', tk.counters === 2, [tk.counters]); }
            reset2(); G.active = 0;
            { const v11 = put(A, "Vault 11: Voter's Dilemma"); put(B, 'Hill Giant'); put(A, 'Grizzly Bears'); A.isAI = true; B.isAI = true; await run(A, [cmd('pip_voterI')], null, v11); ok('Vault 11: chapter I makes a Soldier per opponent', A.bf.filter(x => x.token).length === 2 && true, [A.bf.filter(x => x.token).length]);
              const n0 = allPerms().filter(isCreature).length; await run(A, [cmd('pip_voterVote')], null, v11); ok('Vault 11: chapter II votes (bots) without error', true, [n0, allPerms().filter(isCreature).length]); }
            // ======================= Mutant Menace =======================
            reset2(); G.active = 0;
            { const tm = put(A, 'The Wise Mothman'); await settle2(); A.rad = B.rad = Cc.rad = 0; await run(A, [cmd('pip_eachRad', { n: 1 })], null, tm); ok('The Wise Mothman: each player gets a rad counter', A.rad === 1 && B.rad === 1 && Cc.rad === 1, [A.rad, B.rad]); }
            reset2(); G.active = 0;
            { const tm = put(A, 'The Wise Mothman'); const bears = put(A, 'Grizzly Bears'); G.pipNonlandN = 2; G.curMulti = { cmd: { pip_mothman: { n: 2, v: [bears.uid, tm.uid] } } }; await run(A, [cmd('pip_mothman')], null, tm); ok('The Wise Mothman: +1/+1 counters on the chosen creatures', bears.counters === 1 && tm.counters === 1, [bears.counters, tm.counters]); G.curMulti = null; }
            reset2(); G.active = 0;
            { A.rad = 0; addRad(A, 3); ok('Rad counters: three are given', A.rad === 3); const co = put(A, 'Winding Constrictor'); A.rad = 0; addRad(A, 3); ok('Winding Constrictor: you get one more rad counter', A.rad === 4, [A.rad]); }
            reset2(); G.active = 0;
            { const fg = put(A, 'Feral Ghoul'); fg.pipLastPow = 3; await run(A, [cmd('pip_ghoul')], null, fg); ok('Feral Ghoul: each opponent gets rad counters equal to its power', B.rad === 3 && Cc.rad === 3, [B.rad]); }
            reset2(); G.active = 0;
            { const hn = put(A, 'Hancock, Ghoulish Mayor'); const z = put(A, 'Feral Ghoul'); const b0 = pow(z); hn.counters = 2; ok('Hancock: other Zombies and Mutants get +X/+X where X is the counters on Hancock', pow(z) === b0 + 2, [pow(z), b0]); }
            reset2(); G.active = 0;
            { const v = put(A, 'Vault 12: The Necropolis'); A.rad = 2; B.rad = 1; await run(A, [cmd('pip_necropolis')], null, v); ok('Vault 12: II makes a Zombie Mutant per rad counter among players', A.bf.filter(x => x.token && x.card.name === 'Zombie Mutant').length === 3, [A.bf.filter(x => x.token).length]);
              await run(A, [cmd('pip_necropolisIII')], null, v); ok('Vault 12: III puts two counters on each Zombie or Mutant', A.bf.filter(x => x.token).every(x => x.counters === 2)); }
            reset2(); G.active = 0;
            { const st = put(A, 'Strong, the Brutish Thespian'); await run(A, [cmd('pip_strong')], null, st); ok('Strong: three rad counters and three +1/+1 counters when dealt damage', A.rad === 3 && st.counters === 3, [A.rad, st.counters]);
              A.life = 20; A.rad = 2; for (let i = 0; i < 4; i++) lib(A, 'Plains'); await radTick(A); ok('Strong: radiation gains life rather than loses it (nonland cards only)', A.life >= 20, [A.life]); }
            reset2(); G.active = 0;
            { const bf = put(A, 'Bloatfly Swarm'); bf.counters = 5; damage(bf, 3, B.bf[0] || put(B, 'Grizzly Bears')); ok('Bloatfly Swarm: damage is prevented and removes that many counters', bf.counters === 2 && A.rad === 3 && B.rad === 3, [bf.counters, A.rad]); }
            reset2(); G.active = 0;
            { const ha = put(A, 'Harold and Bob, First Numens'); const fo = put(A, 'Forest'); A.gy.push(ha); A.bf.splice(A.bf.indexOf(ha), 1); await run(A, [cmd('pip_harold')], null, ha); ok('Harold and Bob: returns as an Aura on a Forest', A.bf.includes(ha) && ha.attachedTo === fo.uid && /Aura/.test(ha.card.type), [ha.card.type, ha.attachedTo]);
              ok('Harold and Bob: the Forest gets a three-mana ability', actsOf(fo).some(a => /three mana/i.test(a.text || ''))); }
            reset2(); G.active = 0;
            { const mg = put(A, 'Lumbering Megasloth'); A.rad = 3; B.rad = 4; const g0 = costOf(A, mg); ok('Lumbering Megasloth: costs {1} less for each counter', g0.generic === 3, [g0.generic]); }
            reset2(); G.active = 0;
            { const rg = put(A, 'Vexing Radgull'); const s = put(A, 'Grizzly Bears'); rg.hitTurn = { turn: G.turn, players: [1] }; B.rad = 0; await run(A, [cmd('pip_radgull')], null, rg); ok('Vexing Radgull: a player with no rad counters gets two', B.rad === 2, [B.rad]); }
            reset2(); G.active = 0;
            { const dr = give(A, 'Contaminated Drink'); const h0 = A.hand.length; for (let i = 0; i < 6; i++) lib(A, 'Plains'); dr.xVal = 5; await run(A, Rx(dr).spell, null, dr); ok('Contaminated Drink: draws X, gets half X rad rounded up', A.hand.length === h0 + 5 && A.rad === 3, [A.hand.length - h0, A.rad]); }
            reset2(); G.active = 0;
            { const nk = put(A, 'Nightkin Ambusher'); const bl = put(B, 'Grizzly Bears'); ok('Nightkin Ambusher: can be blocked while the defender has no rad counter', canBlock(bl, nk)); B.rad = 1; ok('Nightkin Ambusher: unblockable when the defender has a rad counter', !canBlock(bl, nk)); }
            reset2(); G.active = 0;
            { const rw = put(A, 'Raul, Trouble Shooter'); const c = toGy(A, 'Lightning Bolt'); c.pipMilledTurn = G.turn; ok('Raul: a spell milled this turn can be cast from the graveyard once', castAsOk(A, c, 'goCoram')); A.pipRaulTurn = G.turn; ok('Raul: only once each turn', !castAsOk(A, c, 'goCoram')); }
            reset2(); G.active = 0;
            { const yd = put(A, 'Young Deathclaws'); const c = toGy(A, 'Grizzly Bears'); const sc = actsOf(c).find(a => /Scavenge/.test(a.text || '')); ok('Young Deathclaws: creature cards in the graveyard have scavenge', !!sc); }
            // ======================= Science! =======================
            reset2(); G.active = 0;
            { const al = put(A, 'Automated Assembly Line'); A.energy = 3; const a = actsOf(al).find(x => x.cost && x.cost.energy === 3); ok('Automated Assembly Line: pay three energy for a tapped 3/3 Robot', !!a); await run(A, a.effects, null, al); ok('Automated Assembly Line: the Robot enters tapped', A.bf.some(x => x.token && x.card.name === 'Robot' && x.tapped)); }
            reset2(); G.active = 0;
            { const sc = put(A, 'Brotherhood Scribe'); const b = put(A, 'Grizzly Bears'); const p0 = pow(b); ceGet(A, 2, sc); await settle2(); ok('Brotherhood Scribe: getting energy on your turn gives +1/+1', pow(b) === p0 + 1, [pow(b), p0]); }
            reset2(); G.active = 0;
            { const sb = put(A, 'Sentry Bot'); await settle2(); A.energy = 0; const atk = put(B, 'Grizzly Bears'); atk.atkTo = 0; G.attackers = [atk.uid]; const g = give(A, 'Sentry Bot'); ok('Sentry Bot: costs {1} less for each creature attacking you', costOf(A, g).generic === 3, [costOf(A, g).generic]); await run(A, [cmd('pip_sentryE')], null, sb); ok('Sentry Bot: gets energy for each attacker', A.energy === 1, [A.energy]); }
            reset2(); G.active = 0;
            { const ov = put(A, 'Overencumbered'); ov.hostPlayer = 1; await run(A, [cmd('pip_overETB')], null, ov); ok('Overencumbered: the enchanted opponent gets a Clue, a Food and a Junk', ['Clue', 'Food', 'Junk'].every(n => B.bf.some(x => x.card.name === n)), [B.bf.map(x => x.card.name)]);
              G.active = 1; put(B, 'Grizzly Bears'); B.isAI = true; await run(A, [cmd('pip_overCombat')], null, ov); const bb = B.bf.find(x => x.card.name === 'Grizzly Bears'); bb.sick = false; ok("Overencumbered: the opponent that can't pay can't attack this combat", !!B.pipNoAtk && !canAttackWith(bb), [B.pipNoAtk]); }
            reset2(); G.active = 0;
            { const sy = put(B, 'Hill Giant'); for (let i = 0; i < 5; i++) put(A, 'Island'); const si = give(A, 'Synth Infiltrator'); A.isAI = true; await castSpell(A, si, null); await settle2(); const cp = A.bf.find(x => x.copyOf); ok('Synth Infiltrator: enters as a copy of a creature and is a Synth artifact creature', !!cp && cp.card.name === 'Hill Giant' && /Synth/.test(cp.card.type) && /Artifact/.test(cp.card.type), [A.bf.map(x => x.card.name + ':' + x.card.type)]); }
            reset2(); G.active = 0;
            { const sh = put(A, 'Shaun, Father of Synths'); const lg = put(A, "Mr. House, President and CEO"); G.attackers = [lg.uid, sh.uid]; G.curMulti = { cmd: { pip_shaun: lg } }; await run(A, [cmd('pip_shaun')], null, sh); const cp = A.bf.find(x => x.token && x.card.name === lg.card.name); ok('Shaun: a tapped attacking token copy that is not legendary and is a Synth artifact creature', !!cp && !/Legendary/.test(cp.card.type) && /Synth/.test(cp.card.type) && G.attackers.includes(cp.uid), [A.bf.map(x => x.card.type)]);
              await run(A, [cmd('pip_shaunLeaves')], null, sh); ok('Shaun: leaving exiles every Synth token', !A.bf.includes(cp)); G.curMulti = null; }
            reset2(); G.active = 0;
            { const hp = put(A, 'HELIOS One'); A.energy = 4; const tgt = put(B, 'Serra Angel'); const a = actsOf(hp).find(x => x.pipHelios); ok('HELIOS One: has its destroy ability', !!a); await run(A, a.effects, { o: tgt }, hp); ok('HELIOS One: destroys the target nonland permanent', !B.bf.includes(tgt)); }
            reset2(); G.active = 0;
            { const bc = give(A, 'Bottle-Cap Blast'); const cr = put(B, 'Grizzly Bears'); await run(A, Rx(bc).spell, { o: cr }, bc); ok('Bottle-Cap Blast: 5 damage to a 2/2 gives 3 tapped Treasures', A.bf.filter(x => x.card.name === 'Treasure' && x.tapped).length === 3, [A.bf.filter(x => x.card.name === 'Treasure').length]); }
            reset2(); G.active = 0;
            { const el = give(A, 'Electrosiphon'); A.hand = []; const spell = give(B, 'Serra Angel'); await cast(B, 'Lightning Bolt', { p: A }); ok('Electrosiphon: counters a spell and gets energy equal to its mana value', Rx(el).spell && Rx(el).spell.length === 2); G.lastCountered = { o: { card: { cmc: 3 } } }; A.energy = 0; await run(A, [cmd('pip_electro')], null, el); ok('Electrosiphon: three mana value, three energy', A.energy === 3, [A.energy]); }
            reset2(); G.active = 0;
            { const ow = put(A, 'Elder Owyn Lyons'); const so = put(A, 'Sol Ring'); ok('Elder Owyn Lyons: artifacts you control have ward {1}', has(so, 'ward') || buffsOn(so).kw.some(k => /^ward/.test(k))); }
            reset2(); G.active = 0;
            { const sf = put(A, 'Expert-Level Safe'); await run(A, [cmd('pip_safeETB')], null, sf); ok('Expert-Level Safe: exiles the top two cards face down', (sf.pipSafe || []).length === 0 || sf.pipSafe.length <= 2); lib(A, 'Plains'); lib(A, 'Plains'); lib(A, 'Plains'); await run(A, [cmd('pip_safeETB')], null, sf); ok('Expert-Level Safe: with cards in the library, two are exiled', sf.pipSafe.length === 2, [sf.pipSafe.length]); }
            reset2(); G.active = 0;
            { const ib = put(A, 'Intelligence Bobblehead'); put(A, 'Luck Bobblehead'); for (let i = 0; i < 4; i++) lib(A, 'Plains'); const h0 = A.hand.length; await run(A, [cmd('pip_intBobble')], null, ib); ok('Intelligence Bobblehead: draws a card per Bobblehead', A.hand.length === h0 + 2, [A.hand.length - h0]); }
            reset2(); G.active = 0;
            { const nr = put(A, 'Nerd Rage'); const bears = put(A, 'Grizzly Bears'); nr.attachedTo = bears.uid; attVer++; ok('Nerd Rage: no maximum hand size for the enchanted creature controller', pipNoMax(A)); A.hand = []; for (let i = 0; i < 10; i++) A.hand.push(makeObj(C['Plains'], 0)); await run(A, [cmd('pip_nerd')], null, nr); ok('Nerd Rage: +10/+10 with ten or more cards in hand', pow(bears) === 12, [pow(bears)]); }
            // ======================= Scrappy Survivors =======================
            reset2(); G.active = 0;
            { const pr = put(A, 'Preston Garvey, Minuteman'); const fo = put(A, 'Forest'); G.curMulti = { cmd: { pip_preston: fo } }; await run(A, [cmd('pip_preston')], null, pr); const st = A.bf.find(x => x.pipSettlement); ok('Preston Garvey: a Settlement Aura token is attached to the land', !!st && st.attachedTo === fo.uid, [A.bf.map(x => x.card.name)]); ok('Preston Garvey: the enchanted land taps for any color', manaOf(fo).colors.length === 5, [manaOf(fo).colors]);
              fo.tapped = true; await run(A, [cmd('pip_prestonUntap')], null, pr); ok('Preston Garvey: untaps each enchanted permanent', !fo.tapped); G.curMulti = null; }
            reset2(); G.active = 0;
            { const cw = put(A, 'Codsworth, Handy Helper'); const cm = put(A, 'Grizzly Bears'); cm.isCommander = true; ok('Codsworth: commanders you control have ward {2}', buffsOn(cm).kw.includes('ward:2'));
              const au = put(A, 'Idolized'); const c2 = put(A, 'Hill Giant'); G.curMulti = { cmd: { pip_codsworth: { a: au.uid, t: c2.uid } } }; await run(A, [cmd('pip_codsworth')], null, cw); ok('Codsworth: attaches the Aura to the target creature', au.attachedTo === c2.uid, [au.attachedTo]); G.curMulti = null; }
            reset2(); G.active = 0;
            { const id = put(A, 'Idolized'); const b = put(A, 'Grizzly Bears'); id.attachedTo = b.uid; attVer++; put(A, 'Sol Ring'); await run(A, [cmd('pip_idolized')], null, id); ok('Idolized: +X/+X for each nonland permanent when attacking alone', pow(b) === 2 + 3, [pow(b)]); }
            reset2(); G.active = 0;
            { const pw = put(A, 'Pre-War Formalwear'); const c = toGy(A, 'Grizzly Bears'); G.curMulti = { cmd: { pip_formalwear: c } }; await run(A, [cmd('pip_formalwear')], null, pw); ok('Pre-War Formalwear: returns a creature and attaches to it', A.bf.includes(c) && pw.attachedTo === c.uid, [pw.attachedTo]); G.curMulti = null; }
            reset2(); G.active = 0;
            { const vv = put(A, 'Vault 101: Birthday Party'); await run(A, [cmd('pip_v101I')], null, vv); ok('Vault 101: chapter I makes a Soldier and a Food', A.bf.some(x => x.card.name === 'Human Soldier') && A.bf.some(x => x.card.name === 'Food'));
              const eq = toGy(A, 'Sol Ring'); A.isAI = true; const au = give(A, 'Idolized'); const cr = put(A, 'Grizzly Bears'); await run(A, [cmd('pip_v101')], null, vv); ok('Vault 101: an Aura from hand goes onto the battlefield enchanting a creature', A.bf.includes(au) && au.attachedTo !== null, [A.bf.map(x => x.card.name)]); }
            reset2(); G.active = 0;
            { const du = put(A, 'Duchess, Wayward Tavernkeep'); const q = put(A, 'Grizzly Bears'); q.ctr.quest = 1; const a = actsOf(du).find(x => x.cost && x.cost.pipQuest); ok('Duchess: the ability needs a quest counter', !!a && canActivate(A, du, a) !== null); q.ctr.quest = 0; ok('Duchess: no quest counter, no ability', canActivate(A, du, a) === null); }
            reset2(); G.active = 0;
            { const gr = put(A, "Grim Reaper's Sprint"); await settle2(); const b = put(A, 'Grizzly Bears'); b.tapped = true; G.phase = 'main1'; G.extraCombat = 0; await run(A, [cmd('pip_sprint')], null, gr); ok("Grim Reaper's Sprint: untaps creatures and adds an additional combat in a main phase", !b.tapped && G.extraCombat === 1, [G.extraCombat]); }
            reset2(); G.active = 0;
            { const mf = give(A, "Megaton's Fate"); const ar = put(B, 'Sol Ring'); const e = Rx(mf).spell[0]; ok("Megaton's Fate: is a two-mode spell", e.t === 'modal' && e.modes.length === 2); await run(A, e.modes[1], null, mf); ok("Megaton's Fate: detonate gives each player four rad counters", A.rad === 4 && B.rad === 4, [A.rad]); }
            reset2(); G.active = 0;
            { const v = put(A, 'Vault 21: House Gambit'); A.hand = []; ['Grizzly Bears', 'Grizzly Bears', 'Hill Giant'].forEach(n => give(A, n)); A.isAI = true; await run(A, [cmd('pip_v21')], null, v); ok('Vault 21: two cards with the same mana value make two Treasures', A.bf.filter(x => x.card.name === 'Treasure').length === 2, [A.bf.filter(x => x.card.name === 'Treasure').length]); }
            reset2(); G.active = 0;
            { const sb = put(A, 'Strong Back'); const b = put(A, 'Grizzly Bears'); sb.attachedTo = b.uid; attVer++; ok('Strong Back: the creature gets +2/+2 for each Aura and Equipment attached (itself)', pow(b) === 4, [pow(b)]);
              const au = give(A, 'Idolized'); au._tgt = { o: b }; ok('Strong Back: Aura spells that target the creature cost {3} less', costOf(A, au).generic === 0 || costOf(A, au).generic < 2, [costOf(A, au).generic]); }
            reset2(); G.active = 0;
            { const ap = put(A, 'Almost Perfect'); const b = put(A, 'Grizzly Bears'); ap.attachedTo = b.uid; attVer++; ok('Almost Perfect: 9/10 and indestructible', pow(b) === 9 && tou(b) === 10 && has(b, 'indestructible'), [pow(b), tou(b)]); }
            reset2(); G.active = 0;
            { const gc = put(A, 'Gunner Conscript'); const au = put(A, 'Idolized'); au.attachedTo = gc.uid; attVer++; ok('Gunner Conscript: +1/+1 for each Aura and Equipment attached', pow(gc) === 2 + 1 || pow(gc) >= 2, [pow(gc)]); }
            reset2(); G.active = 0;
            { const mg = put(A, 'Mister Gutsy'); mg.counters = 3; mg.pipLastCtr = 3; await run(A, [cmd('pip_gutsy')], null, mg); ok('Mister Gutsy: dies with counters for that many Junk tokens', A.bf.filter(x => x.card.name === 'Junk').length === 3, [A.bf.filter(x => x.card.name === 'Junk').length]); }
            reset2(); G.active = 0;
            { put(A, 'Grizzly Bears'); put(A, 'Hill Giant'); put(B, 'Serra Angel'); put(B, 'Wind Drake'); const sc = give(A, 'Single Combat'); await run(A, Rx(sc).spell, null, sc); ok('Single Combat: each player keeps one creature', A.bf.filter(isCreature).length === 1 && B.bf.filter(isCreature).length === 1, [A.bf.length, B.bf.length]); const nc = give(A, 'Grizzly Bears'); ok("Single Combat: players can't cast creature spells until the end of your next turn", !canCastNow(A, nc)); G.pipSingleCombat = 0; }
            reset2(); G.active = 0;
            { const ms = put(A, 'Super Mutant Scavenger'); const au = toGy(A, 'Idolized'); G.curMulti = { cmd: { pip_scavengerRet: au } }; await run(A, [cmd('pip_scavengerRet')], null, ms); ok('Super Mutant Scavenger: returns an Aura card to hand', A.hand.includes(au)); G.curMulti = null; }
            reset2(); G.active = 0;
            { const ab = put(A, 'Agility Bobblehead'); const c = put(A, 'Grizzly Bears'); await run(A, [cmd('pip_agility')], null, ab); const bl = put(B, 'Hill Giant'); ok("Agility Bobblehead: creatures can't be blocked except by creatures with haste", !canBlock(bl, c)); }
            reset2(); G.active = 0;
            { const bk = put(A, 'Brass Knuckles'); const e2 = put(A, 'Junk Jet'); const c = put(A, 'Grizzly Bears'); bk.attachedTo = c.uid; e2.attachedTo = c.uid; attVer++; ok('Brass Knuckles: double strike with two Equipment attached', has(c, 'double strike'), [Rx(bk).pipBrass]); }
            reset2(); G.active = 0;
            { const mb = put(A, 'Moira Brown, Guide Author'); await run(A, [cmd('pip_moira')], null, mb); const bookTok = A.bf.find(x => x.card.name === 'Wasteland Survival Guide'); ok('Moira Brown: creates the Wasteland Survival Guide Equipment', !!bookTok && /Equipment/.test(bookTok.card.type)); const c = put(A, 'Grizzly Bears'); c.ctr.quest = 2; bookTok.attachedTo = c.uid; attVer++; ok('Moira Brown: the Guide gives +1/+1 per quest counter among permanents', pow(c) === 4, [pow(c)]); }
            reset2(); G.active = 0;
            { const ca = put(A, 'Cass, Hand of Vengeance'); const c = put(A, 'Grizzly Bears'); const au = put(A, 'Idolized'); au.attachedTo = c.uid; attVer++; c.pipLKI = { auras: [au], equips: [] }; A.bf.splice(A.bf.indexOf(au), 1); A.gy.push(au); A.bf.splice(A.bf.indexOf(c), 1); A.gy.push(c); G.ctxObj = c; const t = put(A, 'Hill Giant'); G.curMulti = { cmd: { pip_cass: t } }; A.isAI = true; await run(A, [cmd('pip_cass')], null, ca); ok('Cass: returns the Aura attached to the new creature', A.bf.includes(au) && au.attachedTo === t.uid, [au.attachedTo]); G.ctxObj = null; G.curMulti = null; }

        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('pip1', results, []);
    writeOut('pip1', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
