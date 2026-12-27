// Limited Edition Alpha, batch 4 (2026-12-24): in-play checks for rules/lea4.js and 15zz-lea4.js.
'use strict';
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut } = require('../lib/harness');

const CARDS20 = ['Animate Artifact', 'Balance', 'Berserk', 'Clockwork Beast', 'Conversion', 'Fork', "Gaea's Liege", 'Island Sanctuary', 'Sunglasses of Urza', 'Veteran Bodyguard', 'Time Vault', 'Rock Hydra', 'Reverse Damage', 'Jade Monolith'];
const EXTRA = ['Grizzly Bears', 'Hill Giant', 'Serra Angel', 'Swamp', 'Forest', 'Mountain', 'Plains', 'Sol Ring', 'Lightning Bolt', 'Giant Growth', 'Earth Elemental', 'Clockwork Avian'];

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

            const attach = (P, n, host) => { const a = put(P, n); a.attachedTo = host.uid; attVer++; bumpCaches(); return a; };
            const castIt = async (P, n, tgt) => { const c = makeObj(C[n], P.i); await resolveEffects(P, rulesFor(c.card).spell, tgt || null, c); await flush(); return c; };
            const combat = (atk, blocks) => { G.attackers = atk.map(o => o.uid); G.blocks = blocks || {}; G.inCombatDamage = true; };
            const calm = () => { G.inCombatDamage = false; G.attackers = []; G.blocks = {}; };

            reset();
            { const ring = put(A, 'Sol Ring'); attach(A, 'Animate Artifact', ring); sba(); ok('Animate Artifact: a 1/1 creature from its mana value', isCreature(ring) && pow(ring) === 1 && tou(ring) === 1, [isCreature(ring), pow(ring)]); }
            reset();
            { [1, 2, 3].forEach(() => put(A, 'Swamp')); put(B, 'Forest'); [1, 2, 3].forEach(() => A.hand.push(makeObj(C['Forest'], 0))); B.hand.push(makeObj(C['Forest'], 1)); put(A, 'Grizzly Bears'); put(A, 'Hill Giant');
              await castIt(A, 'Balance'); const lands = P => P.bf.filter(o => /Land/.test(o.card.type)).length; ok('Balance: lands even out', lands(A) === 1 && lands(B) === 1, [lands(A), lands(B)]); ok('hands even out', A.hand.length === 1 && B.hand.length === 1, [A.hand.length, B.hand.length]); ok('creatures even out', !A.bf.some(isCreature)); }
            reset();
            { const g = put(A, 'Grizzly Bears'), c = makeObj(C['Berserk'], 0); A.hand.push(c); put(A, 'Forest'); G.phase = 'main2'; ok('Berserk: not after combat damage', !canCastNow(A, c)); G.phase = 'main1'; ok('Berserk: fine before it', canCastNow(A, c));
              await resolveEffects(A, rulesFor(c.card).spell, { o: g }, c); ok('it doubles power and tramples', pow(g) === 4 && has(g, 'trample'), pow(g)); g.attackedTurn = G.turn; G.phase = 'end'; fire('end'); await flush(); ok('an attacker is destroyed at the end step', !onBf(g.uid)); }
            reset();
            { const b = put(A, 'Clockwork Beast'); ok('Clockwork Beast enters as a 7/4', pow(b) === 7 && tou(b) === 4, [pow(b), tou(b)]); combat([b]); leaEndCombat(); calm(); ok('attacking winds it down', pow(b) === 6, pow(b));
              const a = actsOf(b)[0]; G.phase = 'main1'; ok('winding only in upkeep', !actTimingOk(A, a)); G.phase = 'upkeep'; ok('usable in upkeep', actTimingOk(A, a)); await resolveEffects(A, withX(a.effects, 5), null, b); ok('never above seven counters', pow(b) === 7, pow(b)); }
            reset();
            { const m = put(B, 'Mountain'); const cv = put(A, 'Conversion'); sba(); ok('Conversion: a Mountain is a Plains', hasType(m, 'Plains') && !hasType(m, 'Mountain') && manaOf(m).colors.join('') === 'W', [m.card.type, manaOf(m)]); destroy(cv); await flush(); sba(); ok('and turns back', hasType(m, 'Mountain') && manaOf(m).colors.join('') === 'R', m.card.type); }
            reset();
            { const bolt = makeObj(C['Lightning Bolt'], 1); const item = { id: stackSeq++, kind: 'spell', o: bolt, P: B, target: { p: A }, name: 'Lightning Bolt' }; G.stack.push(item);
              const f = makeObj(C['Fork'], 0), v = validTargets(A, rulesFor(f.card).spell[0], f); ok('Fork can target the spell', v.some(t => t.item === item), v.length);
              await resolveEffects(A, rulesFor(f.card).spell, { item }, f); const cp = G.stack[G.stack.length - 1]; ok('Fork copies it, in red, under your control', G.stack.length === 2 && cp.copy && cp.P === A && cp.o.card.colors.join('') === 'R' && cp.o.owner === 0, [G.stack.length, cp.name]);
              cp.target = { p: B }; await resolveTop(); ok('the copy deals its own damage', B.life === 17, B.life); G.stack.length = 0; }
            reset();
            { const lg = put(A, "Gaea's Liege"); put(A, 'Forest'); put(A, 'Forest'); put(B, 'Forest'); ok("Gaea's Liege: your Forests", pow(lg) === 2 && tou(lg) === 2, pow(lg)); G.attackers = [lg.uid]; ok('attacking: the defender\'s Forests', pow(lg) === 1, pow(lg)); G.attackers = [];
              const m = put(B, 'Mountain'); const a = actsOf(lg)[0]; await resolveEffects(A, a.effects, { o: m }, lg); ok('a land becomes a Forest', hasType(m, 'Forest') && !hasType(m, 'Mountain') && manaOf(m).colors.join('') === 'G', m.card.type); destroy(lg); await flush(); sba(); ok('until the Liege leaves', hasType(m, 'Mountain') && !hasType(m, 'Forest'), m.card.type); }
            reset();
            { put(A, 'Island Sanctuary'); const giant = put(B, 'Hill Giant'), angel = put(B, 'Serra Angel'); G.active = 0; G.view = 0; A.life = 6; const lib = A.library.length; const skipped = await leaSanctuary(A); ok('Island Sanctuary: the draw is skipped', skipped && A.leaSanct && A.library.length === lib, skipped);
              G.active = 1; G.defender = 0; const left = leaSanctuaryFilter(B, [giant, angel]); ok('only the flyer may attack', left.length === 1 && left[0] === angel, left.map(o => o.card.name)); G.defender = null; }
            reset();
            { const c = parseCost('{R}'); put(A, 'Plains'); ok('a Plains cannot pay {R}', !planPayment(A, c)); put(A, 'Sunglasses of Urza'); ok('with Sunglasses of Urza it can', !!planPayment(A, c)); }
            reset();
            { const g = put(A, 'Veteran Bodyguard'), att = put(B, 'Hill Giant'), att2 = put(B, 'Grizzly Bears'), blocker = put(A, 'Grizzly Bears'); combat([att, att2], { [att2.uid]: [blocker.uid] }); damage(A, 3, att); ok('Bodyguard takes the unblocked damage', A.life === 20 && g.dmg === 3, [A.life, g.dmg]); damage(A, 1, att2); ok('but not from a blocked attacker', A.life === 19, A.life); g.tapped = true; damage(A, 3, att); ok('nor while tapped', A.life === 16, A.life); calm(); }
            reset();
            { const v = put(A, 'Time Vault'); v.tapped = true; G.active = 0; G.view = 0; window.__PRE_FORCE = true; const wasAI = A.isAI; A.isAI = false; const yes = await leaTimeVault(A); ok('Time Vault: skipping the turn untaps it', yes && !v.tapped, [yes, v.tapped, lea1Human(A), AUTOPLAY, A.bf.includes(v), Rx(v).leaVault, lostAbilities(v)]); ok('untapped, it asks nothing', !(await leaTimeVault(A))); window.__PRE_FORCE = false; A.isAI = wasAI; }
            reset();
            { const h = makeObj(C['Rock Hydra'], 0); putOntoBattlefield(A, h); h.counters = 3; const src = put(B, 'Hill Giant'); damage(h, 2, src); ok('Rock Hydra: damage takes counters instead', h.counters === 1 && !h.dmg, [h.counters, h.dmg]);
              h.counters = 3; await resolveEffects(A, [cmd('lea_hydraShield')], null, h); damage(h, 1, src); ok('the {R} shield saves a counter', h.counters === 3 && !h.dmg, h.counters); damage(h, 5, src); ok('the rest gets through', h.counters === 0 && h.dmg === 2, [h.counters, h.dmg]); }
            reset();
            { const g = put(B, 'Hill Giant'); await castIt(A, 'Reverse Damage'); damage(A, 3, g); ok('Reverse Damage: prevented and gained', A.life === 23, A.life); damage(A, 3, g); ok('only the next time', A.life === 20, A.life); }
            reset();
            { const jm = put(A, 'Jade Monolith'), bear = put(A, 'Grizzly Bears'), g = put(B, 'Hill Giant'); const a = actsOf(jm)[0]; await resolveEffects(A, a.effects, { o: bear }, jm); damage(bear, 3, g); await flush(); ok('Jade Monolith: you take it instead', A.life === 17 && !bear.dmg && !!onBf(bear.uid), [A.life, bear.dmg]); }
            reset();
            { const v = put(A, 'Time Vault'); v.tapped = true; G.active = 0; G.view = 0; const t = G.turn; window.__PRE_FORCE = true; const wasAI = A.isAI; A.isAI = false; await beginTurn(); window.__PRE_FORCE = false; A.isAI = wasAI; for (let k = 0; k < 60 && G.turn === t; k++) await new Promise(r => setTimeout(r, 50)); ok('the skipped turn passes to the opponent', G.turn === t + 1 && G.active === 1 && !v.tapped, [t, G.turn, G.active]); }
            reset();
            { const av = put(A, 'Clockwork Avian'); ok('Clockwork Avian gets its own four counters, not the Beast\'s seven', av.ctr['+1/+0'] === 4, av.ctr); }
        } catch (e) { out.push(['no crash', false, String(e && e.stack || e)]); }
        return out;
    }, [CARDS20, EXTRA]);
    const checks = formatChecks(r);
    writeOut('lea4', checks);
    const good = printResults('lea4', checks, errors);
    await h.close();
    process.exit(good ? 0 : 1);
})();
