// Limited Edition Alpha, batch 8 (2026-12-24): in-play checks for rules/lea8.js and 15zz-lea8.js.
'use strict';
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut } = require('../lib/harness');

const CARDS20 = ['Cyclopean Tomb', 'Personal Incarnation', 'Vesuvan Doppelganger'];
const EXTRA = ['Grizzly Bears', 'Hill Giant', 'Serra Angel', 'Swamp', 'Forest', 'Mountain', 'Plains', 'Island'];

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
            const put = (P, n) => { const o = T.put(P, C[n]); o.sick = false; o.enteredTurn = G.turn - 1; return o; };
            const flush = async () => { sba(); await settle(); sba(); await settle(); };
            const spell = async (P, n) => { const c = makeObj(C[n], P.i); await resolveEffects(P, rulesFor(c.card).spell, null, c); await flush(); };
            const upkeep = async P => { G.active = P.i; G.phase = 'upkeep'; fire('upkeep'); await flush(); };

            const run = async (P, n, tgt) => { const c = makeObj(C[n], P.i); await resolveEffects(P, rulesFor(c.card).spell, tgt || null, c); await flush(); return c; };
            const hand = (P, n) => { for (let i = 0; i < n; i++) P.hand.push(makeObj(C['Forest'], P.i)); };

            reset();
            { const tomb = put(A, 'Cyclopean Tomb'), l = put(B, 'Forest'), l2 = put(B, 'Mountain'), a = actsOf(tomb)[0]; G.active = 0; G.phase = 'main1'; ok('Cyclopean Tomb: only in upkeep', !actTimingOk(A, a));
              await resolveEffects(A, a.effects, { o: l }, tomb); await resolveEffects(A, a.effects, { o: l2 }, tomb); ok('mired lands are Swamps', hasType(l, 'Swamp') && !hasType(l, 'Forest') && manaOf(l).colors.join('') === 'B', l.card.type);
              destroy(tomb); await flush(); await upkeep(A); ok('one land is cleaned at your upkeep', [l, l2].filter(x => hasType(x, 'Swamp')).length === 1, [l.card.type, l2.card.type]); await upkeep(A); ok('then the other', hasType(l, 'Forest') && hasType(l2, 'Mountain'), [l.card.type, l2.card.type]); }
            reset();
            { const pi = put(A, 'Personal Incarnation'), g = put(B, 'Hill Giant'); const mine = actsOf(pi).filter(a => canActivate(A, pi, a)); ok('Personal Incarnation: one ability for its owner', mine.length === 1, mine.length);
              await resolveEffects(A, mine[0].effects, null, pi); damage(pi, 3, g); ok('1 goes to the owner, the rest stays', A.life === 19 && pi.dmg === 2, [A.life, pi.dmg]);
              pull(A.bf, pi); pi.realOwner = 0; pi.owner = 1; B.bf.push(pi); G.priority = 0; ok('stolen: the owner may still activate it', actsOf(pi).filter(a => canActivate(A, pi, a)).length === 1); ok('the new controller may not', actsOf(pi).filter(a => canActivate(B, pi, a)).length === 0); G.priority = null;
              A.life = 19; destroy(pi); await flush(); ok('dying costs the owner half, rounded up', A.life === 9 && B.life === 20, [A.life, B.life]); }
            reset();
            { const angel = put(B, 'Serra Angel'), bear = put(B, 'Grizzly Bears'), d = makeObj(C['Vesuvan Doppelganger'], 0); A.hand.push(d); for (let i = 0; i < 5; i++) put(A, 'Island'); G.priority = null; await castSpell(A, d); for (let k = 0; G.stack.length && k < 5; k++) await resolveTop(); await flush();
              ok('Doppelganger enters as a copy, still blue', onBf(d.uid) && pow(d) === 4 && has(d, 'flying') && d.card.colors.join('') === 'U', [d.card.name, d.card.colors]);
              G.active = 0; await resolveEffects(A, rulesFor(d.card).trig.find(x => x.effects.some(e => e.id === 'lea_vesuvan')).effects, { o: bear }, d); ok('it can become another copy later', pow(d) === 2 && !has(d, 'flying') && d.card.colors.join('') === 'U', [d.card.name, pow(d)]); ok('and keeps the ability', rulesFor(d.card).trig.some(x => x.effects.some(e => e.id === 'lea_vesuvan')));
              destroy(d); await flush(); ok('it goes back to being the Doppelganger', A.gy.some(x => x.card.name === 'Vesuvan Doppelganger'), A.gy.map(x => x.card.name)); }
        } catch (e) { out.push(['no crash', false, String(e && e.stack || e)]); }
        return out;
    }, [CARDS20, EXTRA]);
    const checks = formatChecks(r);
    writeOut('lea8', checks);
    const good = printResults('lea8', checks, errors);
    await h.close();
    process.exit(good ? 0 : 1);
})();
