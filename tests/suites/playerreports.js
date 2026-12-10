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
        const C = await T.cards(['Ruby Medallion', 'Sapphire Medallion', 'General Kreat, the Boltbringer', 'Opt', 'Lightning Bolt', 'Command Chair', 'Diregraf Ghoul', 'Grizzly Bears', 'Skyclave Relic', 'Turbulent Crater', 'Mountain', 'Swamp', 'Forest']);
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
        return out;
    });
    await h.close();
    process.exit(printResults('playerreports', formatChecks(rows), errors) ? 0 : 1);
})();
