// Limited Edition Alpha, batch 1 (2026-12-23): in-play checks for rules/lea1.js and 15zz-lea1.js.
'use strict';
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut } = require('../lib/harness');

const CARDS20 = ['Flashfires', 'Tsunami', 'Plague Rats', 'Keldon Warlord', 'Cursed Land', 'Warp Artifact', 'Feedback', 'Karma', 'Psychic Venom', 'Lifetap', 'Cockatrice',
    'Thicket Basilisk', 'Force of Nature', 'Lord of the Pit', 'Demonic Hordes', 'Meekstone', 'Winter Orb', 'Smoke', 'Stasis', 'Pestilence'];
const EXTRA = ['Grizzly Bears', 'Hill Giant', 'Wall of Stone', 'Plains', 'Island', 'Swamp', 'Mountain', 'Forest', 'Sol Ring'];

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
                T.clear(); G.active = 0; G.turn = 8; G.phase = 'main1'; G.busy = false; G.over = false; G.stack.length = 0; G.attackers = []; G.blocks = {}; G.trigQ = []; G.eocQ = [];
                G.players.forEach(P => { P.isAI = true; P.life = 20; P.hand.length = 0; P.pool = []; P.library = []; for (let i = 0; i < 20; i++) P.library.push(makeObj(C['Forest'], P.i)); });
            };
            const put = (P, n) => { const o = T.put(P, C[n]); o.sick = false; return o; };
            const flush = async () => { sba(); await settle(); sba(); await settle(); };
            const spell = async (P, n) => { const c = makeObj(C[n], P.i); await resolveEffects(P, rulesFor(c.card).spell, null, c); await flush(); };
            const upkeep = async P => { G.active = P.i; G.phase = 'upkeep'; fire('upkeep'); await flush(); };

            reset();
            { const p = put(A, 'Plains'), p2 = put(B, 'Plains'), f = put(B, 'Forest'); await spell(A, 'Flashfires'); ok('Flashfires destroys every Plains and nothing else', !onBf(p.uid) && !onBf(p2.uid) && !!onBf(f.uid)); }
            reset();
            { const i = put(B, 'Island'), s = put(B, 'Swamp'); await spell(A, 'Tsunami'); ok('Tsunami destroys Islands only', !onBf(i.uid) && !!onBf(s.uid)); }
            reset();
            { const r1 = put(A, 'Plague Rats'); ok('one Plague Rats is 1/1', pow(r1) === 1 && tou(r1) === 1, [pow(r1), tou(r1)]); put(B, 'Plague Rats'); bumpCaches(); ok('Rats count both players\' Rats', pow(r1) === 2 && tou(r1) === 2, [pow(r1), tou(r1)]); }
            reset();
            { const k = put(A, 'Keldon Warlord'); put(A, 'Grizzly Bears'); put(A, 'Wall of Stone'); put(B, 'Hill Giant'); bumpCaches(); ok('Keldon Warlord counts your non-Wall creatures (itself and Bears)', pow(k) === 2 && tou(k) === 2, [pow(k), tou(k)]); }
            for (const [aura, host] of [['Cursed Land', 'Forest'], ['Warp Artifact', 'Sol Ring'], ['Feedback', 'Karma']]) {
                reset();
                const h2 = put(B, host), a = put(A, aura); a.attachedTo = h2.uid; attVer++; bumpCaches();
                await upkeep(A); ok(aura + ': nothing in your own upkeep', B.life === 20 && A.life === 20, [A.life, B.life]);
                if (host === 'Karma') B.bf.splice(B.bf.indexOf(h2), 0);
                await upkeep(B); ok(aura + ': 1 damage to the host\'s controller in their upkeep', B.life === 19 && A.life === 20, [A.life, B.life]);
            }
            reset();
            { put(A, 'Karma'); put(B, 'Swamp'); put(B, 'Swamp'); put(B, 'Forest'); await upkeep(B); ok('Karma deals damage equal to the Swamps', B.life === 18, B.life); await upkeep(A); ok('Karma does nothing without Swamps', A.life === 20, A.life); }
            reset();
            { const l = put(B, 'Forest'), v = put(A, 'Psychic Venom'); v.attachedTo = l.uid; attVer++; tapSource(B, l); await flush(); ok('Psychic Venom: 2 damage when the land is tapped', B.life === 18 && A.life === 20, [A.life, B.life]); }
            reset();
            { put(A, 'Lifetap'); const mine = put(A, 'Forest'), theirs = put(B, 'Forest'), isl = put(B, 'Island'); tapSource(A, mine); tapSource(B, isl); await flush(); ok('Lifetap ignores your Forest and their Island', A.life === 20, A.life); tapSource(B, theirs); await flush(); ok('Lifetap gains 1 for their Forest', A.life === 21, A.life); }
            for (const n of ['Cockatrice', 'Thicket Basilisk']) {
                for (const attacking of [true, false]) {
                    reset();
                    const gz = put(attacking ? A : B, n), giant = put(attacking ? B : A, 'Hill Giant'), wall = put(attacking ? B : A, 'Wall of Stone');
                    if (attacking) { G.attackers = [gz.uid]; G.blocks = { [gz.uid]: [giant.uid, wall.uid] }; fireBlocked(); fire('blocks', { list: [giant, wall] }); }
                    else { G.attackers = [giant.uid, wall.uid]; G.blocks = { [giant.uid]: [gz.uid] }; fireBlocked(); fire('blocks', { list: [gz] }); }
                    await flush();
                    ok(`${n} ${attacking ? 'blocked' : 'blocking'}: nothing dies before end of combat`, !!onBf(giant.uid));
                    G.eocQ.splice(0).forEach(f => f()); await flush();
                    ok(`${n} ${attacking ? 'blocked' : 'blocking'}: the non-Wall creature dies, the Wall lives`, !onBf(giant.uid) && !!onBf(wall.uid));
                }
            }
            reset();
            { put(A, 'Force of Nature'); await upkeep(A); ok('Force of Nature deals 8 when unpaid', A.life === 12, A.life); }
            reset();
            { put(A, 'Force of Nature'); const fs2 = [1, 2, 3, 4].map(() => put(A, 'Forest')); await upkeep(A); ok('Force of Nature: GGGG paid, no damage', A.life === 20 && fs2.every(x => x.tapped), A.life); }
            reset();
            { const lp = put(A, 'Lord of the Pit'); await upkeep(A); ok('Lord of the Pit deals 7 with nothing to sacrifice', A.life === 13, A.life); const g = put(A, 'Grizzly Bears'); await upkeep(A); ok('Lord of the Pit takes another creature', A.life === 13 && !onBf(g.uid) && !!onBf(lp.uid), A.life); }
            reset();
            { const d = put(A, 'Demonic Hordes'), m = put(A, 'Mountain'); await upkeep(A); ok('Demonic Hordes unpaid: tapped and a land sacrificed', d.tapped && !onBf(m.uid), [d.tapped]); }
            reset();
            { const d = put(A, 'Demonic Hordes'); const ls = [1, 2, 3].map(() => put(A, 'Swamp')); await upkeep(A); ok('Demonic Hordes paid: stays untapped, lands kept', !d.tapped && ls.every(x => onBf(x.uid))); }
            reset();
            { put(B, 'Pestilence'); G.phase = 'end'; put(A, 'Grizzly Bears'); fire('end'); await flush(); ok('Pestilence stays while a creature is around', B.bf.some(x => x.card.name === 'Pestilence')); T.clear(); put(B, 'Pestilence'); fire('end'); await flush(); ok('Pestilence is sacrificed with no creatures', !B.bf.some(x => x.card.name === 'Pestilence')); }

            // read the board as it stands at upkeep, before the computer goes on to play the turn
            const turn = async P => { G.active = P.i; G.over = false; const was = fire; let seen; fire = function (ev) { if (ev === 'upkeep' && !seen) seen = new Map(allPerms().map(o => [o.uid, o.tapped])); return was.apply(this, arguments); }; await beginTurn(); fire = was; allPerms().forEach(o => { if (seen && seen.has(o.uid)) o.tapped = seen.get(o.uid); }); };
            reset();
            { put(B, 'Meekstone'); const big = put(A, 'Hill Giant'), small = put(A, 'Grizzly Bears'); big.tapped = small.tapped = true; await turn(A); ok('Meekstone holds power 3, not power 2', big.tapped && !small.tapped, [big.tapped, small.tapped]); }
            reset();
            { put(B, 'Winter Orb'); const ls = [1, 2, 3].map(() => put(A, 'Forest')); ls.forEach(x => x.tapped = true); const bear = put(A, 'Grizzly Bears'); bear.tapped = true; await turn(A); ok('Winter Orb: exactly one land untaps, creatures untap', ls.filter(x => !x.tapped).length === 1 && !bear.tapped, ls.map(x => x.tapped)); }
            reset();
            { const orb = put(B, 'Winter Orb'); orb.tapped = true; const ls = [1, 2, 3].map(() => put(A, 'Forest')); ls.forEach(x => x.tapped = true); await turn(A); ok('a tapped Winter Orb does nothing', ls.every(x => !x.tapped)); }
            reset();
            { put(B, 'Smoke'); const cs = [put(A, 'Grizzly Bears'), put(A, 'Hill Giant')]; const l = put(A, 'Forest'); cs.forEach(x => x.tapped = true); l.tapped = true; await turn(A); ok('Smoke: one creature untaps, lands untap', cs.filter(x => !x.tapped).length === 1 && !l.tapped, cs.map(x => x.tapped)); }
            reset();
            { put(B, 'Stasis'); put(B, 'Island'); const l = put(A, 'Forest'), g = put(A, 'Grizzly Bears'); l.tapped = g.tapped = true; g.sick = true; await turn(A); ok('Stasis: nothing untaps', l.tapped && g.tapped); ok('Stasis: summoning sickness still wears off', !g.sick); }
        } catch (e) { out.push(['no crash', false, String(e && e.stack || e)]); }
        return out;
    }, [CARDS20, EXTRA]);
    const checks = formatChecks(r);
    writeOut('lea1', checks);
    const good = printResults('lea1', checks, errors);
    await h.close();
    process.exit(good ? 0 : 1);
})();
