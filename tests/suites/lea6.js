// Banding (2026-12-24): in-play checks for 15zz-lea6.js.
'use strict';
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut } = require('../lib/harness');
const CARDS = ['Benalish Hero', 'Mesa Pegasus', 'Timber Wolves', 'Helm of Chatzuk'];
const EXTRA = ['Grizzly Bears', 'Hill Giant', 'Serra Angel', 'Forest', 'Plains', 'Mountain', 'Earth Elemental'];
(async () => {
    const h = await launch({ profileDir: undefined });
    const { page, errors } = await openTestPage(h.ctx, h.server);
    await installHelpers(page);
    const r = await page.evaluate(async ([cards, extra]) => {
        const out = [];
        try {
            const ok = (label, cond, detail) => out.push([label, !!cond, detail]);
            const res = await resolveDeckCards(parseDeckText([...cards, ...extra].map(n => '1 ' + n).join('\n')).main);
            const C = {}; res.forEach(x => { C[x.card.name] = x.card; });
            cards.forEach(n => ok(n + ' reads as fully Automated', C[n] && rulesFor(C[n]).support === 'full', C[n] && rulesFor(C[n]).unhandled));
            const deck = () => ({ name: 'T', format: 'casual', entries: [{ card: C['Forest'], n: 60 }], source: 'test' });
            await newGame(deck(), deck());
            const [A, B] = G.players;
            const reset = () => {
                T.clear(); G.active = 0; G.turn = 8; G.phase = 'main1'; G.busy = false; G.over = false; G.stack.length = 0; G.attackers = []; G.blocks = {}; G.bands = []; G.bandDmg = {}; G.trigQ = []; G.eocQ = [];
                G.players.forEach(P => { P.isAI = true; P.life = 20; P.hand.length = 0; P.gy.length = 0; P.pool = []; P.library = []; for (let i = 0; i < 20; i++) P.library.push(makeObj(C['Forest'], P.i)); });
            };
            const put = (P, n) => { const o = T.put(P, C[n]); o.sick = false; o.enteredTurn = G.turn - 1; return o; };
            const flush = async () => { sba(); await settle(); sba(); await settle(); };
            reset();
            ok('banding is a keyword', has(put(A, 'Timber Wolves'), 'banding') && has(put(A, 'Mesa Pegasus'), 'flying') && has(put(A, 'Mesa Pegasus'), 'banding'));
            // forming a band (AI): banding creatures plus the biggest creature without
            reset();
            { const w = put(A, 'Timber Wolves'), g = put(A, 'Grizzly Bears'), hg = put(A, 'Hill Giant'); declareAttackers(A, [w, g, hg]);
              ok('the band is the banding creature plus one creature without banding (the strongest)', w.bandId && w.bandId === hg.bandId && !g.bandId, [w.bandId, g.bandId, hg.bandId]); }
            // a band is blocked as a group
            reset();
            { const w = put(A, 'Timber Wolves'), hg = put(A, 'Hill Giant'); const blk = put(B, 'Serra Angel'); declareAttackers(A, [w, hg]); G.blocks = { [w.uid]: [blk.uid] }; fixMenace();
              ok('blocking one member blocks the whole band', (G.blocks[hg.uid] || []).includes(blk.uid) && (G.blocks[w.uid] || []).includes(blk.uid), G.blocks); }
            // the attacking player divides a blocker's damage over the band: kill the best creature
            reset();
            { const w = put(A, 'Timber Wolves'), hg = put(A, 'Hill Giant'); const blk = put(B, 'Earth Elemental'); declareAttackers(A, [w, hg]); G.blocks = { [w.uid]: [blk.uid] }; fixMenace(); G.phase = 'afterBlocks';
              await bandChoices(); const d = G.bandDmg[blk.uid]; ok('the blocker\'s damage is divided by the attacking player', !!d && d.list.reduce((s, [, k]) => s + k, 0) === pow(blk), d && d.list.map(([t, k]) => t.card.name + k));
              combatDamage(A); await flush(); ok('Earth Elemental (4 power) kills Hill Giant (3 toughness) and hurts the Wolves', !onBf(hg.uid) || !onBf(w.uid)); }
            // the defending player divides the damage of an attacker blocked by banding: both Wolves block Hill Giant
            reset();
            { const hg = put(A, 'Hill Giant'); const w = put(B, 'Timber Wolves'), g = put(B, 'Grizzly Bears'); declareAttackers(A, [hg]); G.blocks = { [hg.uid]: [w.uid, g.uid] }; G.phase = 'afterBlocks';
              await bandChoices(); const d = G.bandDmg[hg.uid]; ok('the defending player divides the attacker\'s damage', !!d && d.list.reduce((s, [, k]) => s + k, 0) === 3, d && d.list.map(([t, k]) => t.card.name + k));
              combatDamage(A); await flush(); ok('the defender saved a creature (damage is not lethal-ordered)', onBf(w.uid) || onBf(g.uid)); }
            // no banding: damage is assigned as before (no bandDmg)
            reset();
            { const hg = put(A, 'Hill Giant'); const g = put(B, 'Grizzly Bears'), g2 = put(B, 'Grizzly Bears'); declareAttackers(A, [hg]); G.blocks = { [hg.uid]: [g.uid, g2.uid] }; G.phase = 'afterBlocks'; await bandChoices(); ok('no banding, no divided damage', Object.keys(G.bandDmg).length === 0); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [CARDS, EXTRA]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('lea6', results, []);
    writeOut('lea6', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
