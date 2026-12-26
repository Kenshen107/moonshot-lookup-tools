// Arabian Nights, batch 2 (2026-12-24): in-play checks for rules/arn2.js and 15zz-arn2.js.
'use strict';
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut } = require('../lib/harness');
const CARDS = ['Serendib Djinn', 'Erhnam Djinn', 'Aladdin', 'Old Man of the Sea', 'Ali from Cairo', 'Magnetic Mountain', 'Ydwen Efreet', 'Cyclone', 'Drop of Honey', 'Bottle of Suleiman',
    'Ebony Horse', "Jandor's Ring", 'Sandals of Abdallah', 'Jeweled Bird', 'Jihad'];
const EXTRA = ['Grizzly Bears', 'Serra Angel', 'Wall of Stone', 'Air Elemental', 'Sol Ring', 'Island', 'Forest'];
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
                T.clear(); G.active = 0; G.turn = 8; G.phase = 'main1'; G.busy = false; G.over = false; G.stack.length = 0; G.attackers = []; G.blocks = {}; G.trigQ = []; G.eocQ = []; G.leaEndQ = []; G.diedN = null; G.playAnte = false; G.ante = []; G.anteLedger = {};
                G.players.forEach(P => { P.isAI = true; P.life = 20; P.hand.length = 0; P.gy.length = 0; P.pool = []; P.library = []; for (let i = 0; i < 20; i++) P.library.push(makeObj(C['Forest'], P.i)); });
            };
            const put = (P, n) => { const o = T.put(P, C[n]); o.sick = false; o.enteredTurn = G.turn - 1; return o; };
            const flush = async () => { sba(); await settle(); sba(); await settle(); };
            const use = async (P, o, target, i) => { const a = Rx(o).acts[i || 0]; await resolveEffects(P, a.effects, target ? { o: target } : null, o); await flush(); };
            const targets = (P, o, i) => validTargets(P, Rx(o).acts[i || 0].effects[0], o).map(t => t.o);
            reset();
            { const s = put(A, 'Serendib Djinn'), i = put(A, 'Island'), f = put(A, 'Forest'); G.active = 0; fire('upkeep'); await flush(); ok('Serendib: a non-Island is given up first', !onBf(f.uid) && onBf(i.uid) && A.life === 20, A.life); fire('upkeep'); await flush(); ok('an Island costs 3 damage', !onBf(i.uid) && A.life === 17, A.life); ok('with no lands the Djinn is sacrificed', !onBf(s.uid)); }
            reset();
            { put(A, 'Erhnam Djinn'); const b = put(B, 'Grizzly Bears'), w = put(B, 'Wall of Stone'); G.active = 0; fire('upkeep'); await flush(); ok('Erhnam: an opposing non-Wall gains forestwalk', has(b, 'forestwalk') && !has(w, 'forestwalk'));
              G.turn++; G.active = 1; fire('upkeep'); await flush(); ok('it lasts through the opponent\'s turn', has(b, 'forestwalk')); G.turn++; G.active = 0; onBf(b.uid).arnWalk.turn = G.turn - 2; T.clear(); const b2 = put(B, 'Grizzly Bears'); b2.arnWalk = { by: 0, turn: G.turn - 2 }; fire('upkeep'); await flush(); ok('and ends at your next upkeep', !has(b2, 'forestwalk')); }
            reset();
            { const al = put(A, 'Aladdin'), r = put(B, 'Sol Ring'); await use(A, al, r); ok('Aladdin takes the artifact', r.owner === 0 && A.bf.includes(r)); destroy(al); await flush(); ok('it goes back when Aladdin leaves', r.owner === 1 && B.bf.includes(r)); }
            reset();
            { const om = put(A, 'Old Man of the Sea'), s = put(B, 'Serra Angel'), b = put(B, 'Grizzly Bears'); ok('Old Man: only power 2 or less', targets(A, om).includes(b) && !targets(A, om).includes(s)); om.tapped = true; await use(A, om, b); ok('takes the Bears', b.owner === 0); b.counters = 1; sba(); ok('returns them when the power grows', b.owner === 1, b.owner); b.counters = 0; await use(A, om, b); om.tapped = false; sba(); ok('and when the Old Man untaps', b.owner === 1); }
            reset();
            { put(A, 'Ali from Cairo'); const src = put(B, 'Serra Angel'); A.life = 3; damage(A, 10, src); ok('Ali: damage stops at 1 life', A.life === 1, A.life); damage(A, 5, src); ok('stays at 1', A.life === 1, A.life); B.life = 3; damage(B, 10, src); ok('only for his controller', B.life === -7, B.life); }
            reset();
            { put(A, 'Magnetic Mountain'); const e = put(B, 'Air Elemental'), bear = put(B, 'Grizzly Bears'); e.tapped = bear.tapped = true; ok('Magnetic Mountain: blue creatures do not untap', has(e, 'nountap') && !has(bear, 'nountap'));
              G.active = 1; fire('upkeep'); await flush(); ok('no mana, stays tapped', e.tapped); for (let i = 0; i < 4; i++) put(B, 'Forest'); fire('upkeep'); await flush(); ok('pays {4} to untap it', !e.tapped && B.bf.filter(x => x.card.name === 'Forest' && x.tapped).length === 4); }
            reset();
            { let won = 0, lost = 0; for (let i = 0; i < 40; i++) { T.clear(); const y = put(B, 'Ydwen Efreet'), a = put(A, 'Grizzly Bears'); G.attackers = [a.uid]; G.blocks = { [a.uid]: [y.uid] }; await resolveEffects(B, [cmd('arn_ydwen')], null, y); if (G.blocks[a.uid]) won++; else if (has(y, 'cantblock')) lost++; } ok('Ydwen Efreet: blocks or leaves combat', won > 0 && lost > 0 && won + lost === 40, [won, lost]); }
            reset();
            { const c = put(A, 'Cyclone'), bear = put(B, 'Grizzly Bears'); put(A, 'Forest'); G.active = 0; fire('upkeep'); await flush(); ok('Cyclone: pay {G}, 1 damage to each', onBf(c.uid) && c.ctr.wind === 1 && A.life === 19 && B.life === 19 && bear.dmg === 1, [c.ctr.wind, A.life, B.life, bear.dmg]); fire('upkeep'); await flush(); ok('cannot pay {G}{G}: sacrificed', !onBf(c.uid) && A.life === 19); }
            reset();
            { const d = put(A, 'Drop of Honey'), b = put(B, 'Grizzly Bears'), s = put(B, 'Serra Angel'); b.regen = 1; G.active = 0; fire('upkeep'); await flush(); ok('Drop of Honey takes the weakest, no regeneration', !onBf(b.uid) && !!onBf(s.uid)); destroy(s); await flush(); ok('with no creatures it is sacrificed', !onBf(d.uid)); }
            reset();
            { let token = 0, hurt = 0; for (let i = 0; i < 40; i++) { T.clear(); A.life = 20; const b = put(A, 'Bottle of Suleiman'); await resolveEffects(A, [cmd('arn_bottle')], null, b); const d = A.bf.find(o => o.token); if (d && pow(d) === 5 && has(d, 'flying')) token++; else if (A.life === 15) hurt++; } ok('Bottle of Suleiman: a 5/5 Djinn or 5 damage', token > 0 && hurt > 0 && token + hurt === 40, [token, hurt]); }
            reset();
            { const hr = put(A, 'Ebony Horse'), a = put(A, 'Serra Angel'), other = put(A, 'Grizzly Bears'), blk = put(B, 'Air Elemental'); G.attackers = [a.uid]; a.tapped = true; ok('Ebony Horse: only your attackers', targets(A, hr).includes(a) && !targets(A, hr).includes(other)); await use(A, hr, a); ok('untaps it', !a.tapped); G.inCombatDamage = true; damage(a, 4, blk); damage(blk, 4, a); damage(other, 1, blk); G.inCombatDamage = false; ok('no combat damage to or from it', a.dmg === 0 && blk.dmg === 0 && other.dmg === 1, [a.dmg, blk.dmg, other.dmg]); }
            reset();
            { const ring = put(A, "Jandor's Ring"); for (let i = 0; i < 2; i++) put(A, 'Forest'); const a = Rx(ring).acts.find(x => x.arnRing); ok('Ring: needs a card drawn this turn', !canActivate(A, ring, a)); A.library.push(makeObj(C['Grizzly Bears'], 0)); drawCards(A, 1); ok('can use it after drawing', canActivate(A, ring, a)); await activate(A, ring, a); await flush(); ok('the drawn card is discarded and a new one drawn', A.gy.some(c => c.card.name === 'Grizzly Bears') && A.hand.length === 1, [A.gy.length, A.hand.length]); }
            reset();
            { const sd = put(A, 'Sandals of Abdallah'), b = put(A, 'Grizzly Bears'); await use(A, sd, b); ok('Sandals give islandwalk', has(b, 'islandwalk')); destroy(b); await flush(); ok('and are destroyed when that creature dies', !onBf(sd.uid)); }
            reset();
            { G.playAnte = true; const bird = put(A, 'Jeweled Bird'), mine = makeObj(C['Serra Angel'], 0), theirs = makeObj(C['Air Elemental'], 1); A.hand.push(mine); B.hand.push(theirs); anteAdd(A, mine); anteAdd(B, theirs); await use(A, bird);
              ok('Jeweled Bird takes its place in the ante', G.ante.includes(bird) && !onBf(bird.uid)); ok('your other ante cards go to the graveyard, not the opponent\'s', A.gy.includes(mine) && G.ante.includes(theirs) && !G.ante.includes(mine)); ok('and you draw', A.hand.length === 1, A.hand.length); G.playAnte = false; }
            reset();
            { const s = put(B, 'Serra Angel'), mine = put(A, 'Serra Angel'), j = put(A, 'Jihad'); await resolveEffects(A, Rx(j).etb, null, j); await flush(); ok('Jihad: chooses the opponent and their color', j.arnFoe === 1 && j.arnColor === 'W', [j.arnFoe, j.arnColor]); ok('white creatures get +2/+1', pow(mine) === 6 && tou(mine) === 5 && pow(s) === 6, [pow(mine), tou(mine)]); destroy(s); await flush(); ok('sacrificed when they have no white permanent', !onBf(j.uid) && pow(mine) === 4); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [CARDS, EXTRA]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('arn2', results, []);
    writeOut('arn2', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
