// The first player card reports (🐞, 2026-12-10), one check each so they can't come back. Cards come live from Scryfall.
//   Ruby Medallion: "Red spells you cast cost {1} less" was read as a card type "Red" and reduced nothing (every Medallion).
//   Command Chair: "This artifact enters tapped" was only applied when put onto the battlefield, not when cast (any non-land "enters tapped").
//   Koloth, Tribble Hunter: a person could press End turn (or Through combat) and skip combat with goaded Tribbles (rule 508.1d).
//   Skyclave Relic: the kicked copies were tapped, but the log didn't say so.
//   Turbulent Crater: enters tapped unless the opponents control eight or more lands (it was right; checked both ways).
//   The Borg Queen / Queen's Diamond: in an online game the other player's targets were shown as a choice; fixed in 16b-live.js (live.js suite).
'use strict';
const { launch, openTestPage, installHelpers, formatChecks, printResults } = require('../lib/harness');
(async () => {
    const h = await launch();
    const { page, errors } = await openTestPage(h.ctx, h.server);
    await installHelpers(page);
    const rows = await page.evaluate(async () => {
        const out = [], ok = (l, c, d) => out.push([l, !!c, d]);
        const C = await T.cards(['Ruby Medallion', 'Sapphire Medallion', 'General Kreat, the Boltbringer', 'Opt', 'Lightning Bolt', 'Command Chair', 'Diregraf Ghoul', 'Grizzly Bears', 'Skyclave Relic', 'Turbulent Crater', 'Mountain', 'Swamp', 'Forest', 'Island', 'Plains', 'Doc Samson, Super Psychiatrist', 'Falcon, Winged Wonder', 'War Machine, Legacy of Iron', 'Throne of Eldraine', 'Snap', 'Cavern of Souls']);
        const fresh = async () => { const [A, B] = await T.newGame(); T.clear(); A.isAI = true; B.isAI = true; G.combatFired = false; G.extraCombat = 0; return [A, B]; };
        let [A, B] = await fresh();
        // Medallions
        T.put(A, C['Ruby Medallion']);
        const kreat = makeObj(C['General Kreat, the Boltbringer'], 0), opt = makeObj(C['Opt'], 0), theirBolt = makeObj(C['Lightning Bolt'], 1);
        ok('Ruby Medallion: a red spell costs {1} less', costOf(A, kreat).generic === 1 && costOf(A, kreat).R === 1, costOf(A, kreat));
        ok('a blue spell is not cheaper', costOf(A, opt).generic === 0 && costOf(A, opt).U === 1);
        ok("an opponent's red spell is not cheaper", costOf(B, theirBolt).R === 1 && costOf(B, theirBolt).generic === 0);
        T.put(A, C['Sapphire Medallion']);
        ok('Sapphire Medallion: no generic to take off Opt, so it stays {U}', costOf(A, opt).U === 1 && costOf(A, opt).generic === 0);
        // Enters tapped when cast
        [A, B] = await fresh(); T.lands(A, C, 8);
        const chair = makeObj(C['Command Chair'], 0); A.hand.push(chair);
        await castSpell(A, chair); for (let i = 0; i < 20 && G.stack.length; i++) await resolveTop();
        ok('Command Chair enters tapped when cast', A.bf.includes(chair) && chair.tapped && G.log.some(l => String(l).includes('Command Chair enters the battlefield tapped')), G.log.slice(-2));
        for (let i = 0; i < 3; i++) { T.put(A, C['Swamp']); T.put(A, C['Forest']); }
        const ghoul = makeObj(C['Diregraf Ghoul'], 0); A.hand.push(ghoul);
        await castSpell(A, ghoul); for (let i = 0; i < 20 && G.stack.length; i++) await resolveTop();
        ok('a creature that "enters tapped" (Diregraf Ghoul) does too', A.bf.includes(ghoul) && ghoul.tapped);
        const bear = makeObj(C['Grizzly Bears'], 0); A.hand.push(bear);
        await castSpell(A, bear); for (let i = 0; i < 20 && G.stack.length; i++) await resolveTop();
        ok('an ordinary creature still enters untapped', A.bf.includes(bear) && !bear.tapped);
        // Forced attack: End turn and Through combat can't skip it
        [A, B] = await fresh(); A.isAI = false; G.view = 0; G.active = 0; G.phase = 'main1'; G.busy = false;
        const goaded = T.put(A, C['Grizzly Bears']); goaded.goaded = { by: 1, until: Infinity };
        await endMyTurn();
        ok('End turn with a goaded creature goes to combat, with it picked to attack', G.mode && G.mode.type === 'attack' && G.mode.sel.has(goaded.uid) && G.turn === 5, { mode: G.mode && G.mode.type, phase: G.phase });
        await endMyTurn();
        ok('End turn again does not skip the attack', G.mode && G.mode.type === 'attack');
        await throughCombat();
        ok('Through combat does not skip it either', G.mode && G.mode.type === 'attack');
        [A, B] = await fresh(); A.isAI = false; G.view = 0; G.active = 0; G.phase = 'main1'; G.busy = false;
        await throughCombat();
        ok('with nothing forced, Through combat still skips combat', G.phase === 'main2' || G.phase === 'end' || !G.mode, G.phase);
        [A, B] = await fresh(); A.isAI = false; G.view = 0; G.active = 0; G.phase = 'main1'; G.busy = false;
        const sick = makeObj(C['Grizzly Bears'], 0); putOntoBattlefield(A, sick); sick.goaded = { by: 1, until: Infinity };
        ok('a goaded creature that can\'t attack yet (summoning sick) forces nothing', mustAttackers(A).length === 0);
        // Skyclave Relic
        [A, B] = await fresh(); T.lands(A, C, 8);
        const relic = makeObj(C['Skyclave Relic'], 0); A.hand.push(relic); relic.kicked = true;
        await castSpell(A, relic);
        for (let i = 0; i < 40 && (G.stack.length || (G.trigQ || []).length); i++) { if (typeof flushTriggers === 'function') await flushTriggers(); if (G.stack.length) await resolveTop(); }
        const toks = A.bf.filter(x => x.card.name === 'Skyclave Relic' && x.token);
        ok('kicked Skyclave Relic: two tapped copies, and the log says tapped', toks.length === 2 && toks.every(x => x.tapped) && G.log.filter(l => String(l).includes('tapped token copy of Skyclave Relic')).length === 2, G.log.slice(-5));
        // Turbulent Crater
        [A, B] = await fresh();
        const crater = makeObj(C['Turbulent Crater'], 0);
        ok('Turbulent Crater enters tapped while the opponents control fewer than eight lands', landTappedOnEntry(A, crater) === true);
        for (let i = 0; i < 8; i++) T.put(B, C['Swamp']);
        ok('and untapped once they control eight or more', landTappedOnEntry(A, crater) === false);
        const drain = async () => { for (let i = 0; i < 30 && (G.stack.length || (G.trigQ || []).length); i++) { if (typeof flushTriggers === 'function') await flushTriggers(); if (G.stack.length) await resolveTop(); } };
        // Doc Samson: leftover mana from multi-mana source stays in pool after casting a spell
        [A, B] = await fresh();
        const doc = T.put(A, C['Doc Samson, Super Psychiatrist']); doc.sick = false; doc.counters = 2; // 5 power
        const dBear = makeObj(C['Grizzly Bears'], 0); A.hand.push(dBear);
        await castSpell(A, dBear); await drain();
        ok('Doc Samson: tapping a 5-power Doc Samson for a 2-mana spell floats 3 {G} in the pool', doc.tapped && (A.pool || []).length === 3 && A.pool.every(c => c[0] === 'G'), { pool: A.pool, pow: pow(doc) });
        // Falcon, Winged Wonder: ETB creates Redwing (1/1 legendary blue Bird Scout with flying and attack surveil 1)
        [A, B] = await fresh(); for (let i = 0; i < 3; i++) { T.put(A, C['Plains']); T.put(A, C['Island']); }
        const falcon = makeObj(C['Falcon, Winged Wonder'], 0); A.hand.push(falcon);
        await castSpell(A, falcon); await drain();
        const rw = A.bf.find(x => x.card.name === 'Redwing' && x.token);
        ok('Falcon, Winged Wonder creates Redwing (legendary 1/1 blue Bird Scout with flying and attack surveil)', !!rw && /Legendary/.test(rw.card.type) && has(rw, 'flying') && pow(rw) === 1 && tou(rw) === 1 && rulesFor(rw.card).trig.some(t => t.ev === 'attacks'), rw && { type: rw.card.type, text: rw.card.text });
        // War Machine, Legacy of Iron: beginning of combat pumps another creature +X/+0
        [A, B] = await fresh();
        const wm = T.put(A, C['War Machine, Legacy of Iron']); wm.sick = false;
        const buddy = T.put(A, C['Grizzly Bears']); buddy.sick = false;
        const bp0 = pow(buddy);
        fire('combat'); await drain();
        ok('War Machine, Legacy of Iron: beginning of combat gives another creature +X/+0', pow(buddy) === bp0 + pow(wm), { before: bp0, after: pow(buddy), wmPow: pow(wm) });
        // Throne of Eldraine: chosen color, 4 mana for monocolored spells of that color, {3},{T} draw 2 with chosen color only
        [A, B] = await fresh();
        const throne = T.put(A, C['Throne of Eldraine']); throne.chosenColor = 'G';
        const mThrone = manaOf(throne);
        const gBear = makeObj(C['Grizzly Bears'], 0), rBolt = makeObj(C['Lightning Bolt'], 0);
        ok('Throne of Eldraine taps for 4 of the chosen color, only for monocolored spells of that color', mThrone && mThrone.n === 4 && mThrone.colors.join('') === 'G' && !!planPayment(A, costOf(A, gBear), 0, null, payOpts(gBear)) && !planPayment(A, costOf(A, rBolt), 0, null, payOpts(rBolt)), mThrone);
        const drawAct = Rx(throne).acts.find(a => a.chosenColorOnly);
        const dc = drawAct && actCost(throne, drawAct);
        ok('Throne of Eldraine draw ability costs 3 mana of the chosen color', !!dc && dc.G === 3 && dc.generic === 0, dc);
        // Snap: human player chooses which tapped lands to untap
        [A, B] = await fresh(); A.isAI = false;
        const f1 = T.put(A, C['Forest']), f2 = T.put(A, C['Island']), f3 = T.put(A, C['Swamp']);
        f1.tapped = true; f2.tapped = true; f3.tapped = true;
        const snap = makeObj(C['Snap'], 0);
        const origPick = pickCard; let picks = 0;
        window.__PICK_UI = true;
        pickCard = async (P, list) => { picks++; return picks === 1 ? f2 : picks === 2 ? f3 : null; };
        try { await applyEffect(A, { t: 'untapLandsN', n: 2 }, null, snap); } finally { pickCard = origPick; delete window.__PICK_UI; }
        ok('Snap lets a human player pick which 2 tapped lands to untap', f1.tapped === true && f2.tapped === false && f3.tapped === false && picks === 2, { f1: f1.tapped, f2: f2.tapped, f3: f3.tapped, picks });
        // Human choice prompts for previously automated effects: Cavern of Souls (chooseType), addMana (any color), handToBottom
        [A, B] = await fresh(); A.isAI = false;
        T.put(A, C['Grizzly Bears']); T.put(A, C['Diregraf Ghoul']); T.put(A, C['Diregraf Ghoul']); // Zombies (2) > Bears (1)
        const cav = makeObj(C['Cavern of Souls'], 0); A.hand.push(cav);
        const origMode = pickMode; let modeSeen = null;
        window.__PICK_UI = true;
        pickMode = async (P, modes, cardObj) => { modeSeen = cardObj && cardObj.card && cardObj.card.text; return 1; }; // pick 2nd option (Bear, not auto-picked Zombie!)
        try { await playLand(A, cav); } finally { pickMode = origMode; delete window.__PICK_UI; }
        ok('Cavern of Souls lets a human player choose the creature type on entry', cav.chosenType === 'Bear' && String(modeSeen).includes('Zombie') && String(modeSeen).includes('Bear'), { chosen: cav.chosenType, modeSeen });
        [A, B] = await fresh(); A.isAI = false;
        const origMode2 = pickMode;
        window.__PICK_UI = true;
        pickMode = async () => 1; // COLORS[1] === 'U'
        try { await applyEffect(A, { t: 'addMana', any: 3 }, null, makeObj(C['Throne of Eldraine'], 0)); } finally { pickMode = origMode2; delete window.__PICK_UI; }
        ok('addMana (any one color) lets a human player pick the color', (A.pool || []).join('') === 'UUU', { pool: A.pool });
        [A, B] = await fresh(); A.isAI = false;
        const h1 = makeObj(C['Forest'], 0), h2 = makeObj(C['Lightning Bolt'], 0);
        A.hand.push(h1, h2);
        const origPick2 = pickCard;
        window.__PICK_UI = true;
        pickCard = async (P, list) => h2;
        try { await applyEffect(A, { t: 'handToBottom' }, null, makeObj(C['Opt'], 0)); } finally { pickCard = origPick2; delete window.__PICK_UI; }
        ok('handToBottom lets a human player pick which card to put on bottom', A.hand.includes(h1) && !A.hand.includes(h2) && A.library[0] === h2, { hand: A.hand.map(x => x.card.name), bottom: A.library[0] && A.library[0].card.name });
        // Player reports of 2026-12 (second batch)
        const D = await T.cards(['Sink into Stupor', 'Aid the Fallen', 'Chandra, Torch of Defiance', 'Kang the Conqueror', 'Island', 'Turbulent Moor', 'Koloth, Tribble Hunter', 'Grizzly Bears', 'Broadside Bombardiers', 'Mai, Jaded Edge', 'Varragoth, Bloodsky Sire']);
        const drainAll = async () => { for (let i = 0; i < 40 && (G.stack.length || (G.trigQ || []).length); i++) { await settle(); if (G.stack.length) await resolveTop(); } };
        [A, B] = await fresh();
        let bears = T.put(B, D['Grizzly Bears']); for (let i = 0; i < 3; i++) T.put(A, D['Island']);
        const stupor = makeObj(D['Sink into Stupor'], 0); A.hand.push(stupor); await castSpell(A, stupor); await drainAll();
        ok('Sink into Stupor returns a permanent to hand', !B.bf.includes(bears) && B.hand.includes(bears));
        [A, B] = await fresh();
        A.gy.push(makeObj(D['Grizzly Bears'], 0), makeObj(D['Chandra, Torch of Defiance'], 0));
        for (let i = 0; i < 2; i++) T.put(A, C['Swamp']);
        const aid = makeObj(D['Aid the Fallen'], 0); A.hand.push(aid); aid.mode = [0, 1]; await castSpell(A, aid); await drainAll();
        ok('Aid the Fallen with both modes returns both cards', A.hand.length === 2, A.hand.map(x => x.card.name));
        [A, B] = await fresh();
        const kang = T.put(A, D['Kang the Conqueror']); kang.enteredTurn = G.turn;
        const pu = actsOf(kang).find(a => a.powerUp);
        ok('Kang: power-up is once only and costs less the turn he entered', pu && actCost(kang, pu).generic === 3 && actCost(kang, pu).U === 1, pu && actCost(kang, pu));
        for (const n of ['Broadside Bombardiers', 'Varragoth, Bloodsky Sire']) ok(`${n}: boast is once a turn after attacking`, rulesFor(D[n]).acts.some(a => a.once && a.onlyIf === '~ attacked this turn'));
        ok('Mai: exhaust is once only', rulesFor(D['Mai, Jaded Edge']).acts.some(a => a.onceEver));
        [A, B] = await fresh();
        bears = T.put(B, D['Grizzly Bears']);
        const item = { P: A, target: { o: bears } }; G.stack.push(item);
        leaveBattlefield(bears, 'exile'); pull(B.exile, bears); putOntoBattlefield(B, bears);
        ok('a blinked permanent is no longer the target (rule 400.7)', !targetStillOk(item.target, item));
        // Three players: goad and the Turbulent lands
        await newGame(T._decks[0], T._decks[1], null, [T._decks[1]]);
        T.clear(); G.active = 1; G.turn = 5; G.phase = 'combat'; G.busy = false;
        const [P0, P1, P2] = G.players;
        const moor = makeObj(D['Turbulent Moor'], 0);
        for (let i = 0; i < 4; i++) { T.put(P1, D['Island']); T.put(P2, D['Island']); }
        ok('Turbulent Moor counts all opponents together (4 + 4 = 8)', landTappedOnEntry(P0, moor) === false);
        T.put(P0, D['Koloth, Tribble Hunter']); G.stack.length = 0; G.trigQ = [];
        const t1 = T.put(P1, D['Grizzly Bears']); t1.card = { ...t1.card, type: 'Token Creature — Tribble' };
        G.defender = 0; t1.atkTo = 0; declareAttackers(P1, [t1]);
        ok('a goaded Tribble attacks somebody other than Koloth\'s controller', t1.atkTo === 2 && G.defender === 2, { atkTo: t1.atkTo, d: G.defender, goaded: isGoaded(t1) });
        // Bone Miser: one payoff per kind of card discarded
        const E2 = await T.cards(['Bone Miser', 'Swamp', 'Grizzly Bears', 'Divination']);
        T.clear(); G.active = 0; G.phase = 'main1'; G.players.forEach(X => { X.pool = []; });
        const M = G.players[0]; T.put(M, E2['Bone Miser']); M.library.push(makeObj(E2['Swamp'], 0));
        for (const n of ['Grizzly Bears', 'Swamp', 'Divination']) { const c = makeObj(E2[n], 0); M.gy.push(c); fire('discarded', { P: M, o: c }); }
        await drainAll();
        ok('Bone Miser: creature makes a Zombie, land adds {B}{B}, other card draws', M.bf.some(x => x.token && /Zombie/.test(x.card.name)) && (M.pool || []).join('') === 'BB' && M.hand.length === 1, { bf: M.bf.map(x => x.card.name), pool: M.pool, hand: M.hand.length });
        return out;
    });
    await h.close();
    process.exit(printResults('playerreports', formatChecks(rows), errors) ? 0 : 1);
})();
