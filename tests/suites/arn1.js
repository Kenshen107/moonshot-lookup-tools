// Arabian Nights, batch 1 (2026-12-24): in-play checks for rules/arn1.js and 15zz-arn1.js.
'use strict';
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut } = require('../lib/harness');
const CARDS = ['King Suleiman', 'Giant Tortoise', 'Ali Baba', 'Hurr Jackal', 'Sorceress Queen', 'Singing Tree', 'Island of Wak-Wak', 'Desert Nomads', 'Camel', 'War Elephant',
    'Library of Alexandria', 'Oasis', 'Elephant Graveyard', 'Diamond Valley', 'Khabál Ghoul', 'Unstable Mutation', 'Sindbad', 'Rukh Egg', "Abu Ja'far", 'Piety', 'Hasran Ogress', 'Mijae Djinn', 'Ghazbán Ogre'];
const EXTRA = ['Grizzly Bears', 'Serra Angel', 'Wall of Stone', 'Mahamoti Djinn', 'Desert', 'Forest'];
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
                T.clear(); G.active = 0; G.turn = 8; G.phase = 'main1'; G.busy = false; G.over = false; G.stack.length = 0; G.attackers = []; G.blocks = {}; G.trigQ = []; G.eocQ = []; G.leaEndQ = []; G.diedN = null;
                G.players.forEach(P => { P.isAI = true; P.life = 20; P.hand.length = 0; P.gy.length = 0; P.pool = []; P.library = []; for (let i = 0; i < 20; i++) P.library.push(makeObj(C['Forest'], P.i)); });
            };
            const put = (P, n) => { const o = T.put(P, C[n]); o.sick = false; o.enteredTurn = G.turn - 1; return o; };
            const flush = async () => { sba(); await settle(); sba(); await settle(); };
            const use = async (P, o, target, i) => { const a = Rx(o).acts[i || 0]; await resolveEffects(P, a.effects, target ? { o: target } : null, o); await flush(); };
            const targets = (P, o, i) => validTargets(P, Rx(o).acts[i || 0].effects[0], o).map(t => t.o);
            reset();
            { const k = put(A, 'King Suleiman'), d = put(B, 'Mahamoti Djinn'), b = put(B, 'Grizzly Bears'); ok('King Suleiman: only Djinns and Efreets', targets(A, k).includes(d) && !targets(A, k).includes(b)); await use(A, k, d); ok('King Suleiman destroys the Djinn', !onBf(d.uid)); }
            reset();
            { const t = put(A, 'Giant Tortoise'); ok('Tortoise 1/4 untapped', tou(t) === 4, tou(t)); t.tapped = true; ok('1/1 tapped', tou(t) === 1, tou(t)); }
            reset();
            { const a = put(A, 'Ali Baba'), w = put(B, 'Wall of Stone'), b = put(B, 'Grizzly Bears'); ok('Ali Baba: only Walls', targets(A, a).includes(w) && !targets(A, a).includes(b)); await use(A, a, w); ok('the Wall is tapped', w.tapped); }
            reset();
            { const j = put(A, 'Hurr Jackal'), b = put(B, 'Grizzly Bears'); b.regen = 1; await use(A, j, b); destroy(b, 'test'); ok('Hurr Jackal: no regeneration', !onBf(b.uid)); }
            reset();
            { const q = put(A, 'Sorceress Queen'), s = put(B, 'Serra Angel'); ok('Queen cannot target herself', !targets(A, q).includes(q)); await use(A, q, s); ok('the Angel is 0/2', pow(s) === 0 && tou(s) === 2, [pow(s), tou(s)]); G.turn++; ok('until end of turn', pow(s) === 4 && tou(s) === 4); }
            reset();
            { const tr = put(A, 'Singing Tree'), b = put(B, 'Serra Angel'); ok('Singing Tree needs an attacker', !targets(A, tr).includes(b)); G.attackers = [b.uid]; await use(A, tr, b); ok('base power 0, toughness unchanged', pow(b) === 0 && tou(b) === 4, [pow(b), tou(b)]); b.counters = 2; ok('counters still add', pow(b) === 2, pow(b)); }
            reset();
            { const w = put(A, 'Island of Wak-Wak'), s = put(B, 'Serra Angel'), b = put(B, 'Grizzly Bears'); ok('Wak-Wak: only fliers', targets(A, w).includes(s) && !targets(A, w).includes(b)); await use(A, w, s); ok('power 0', pow(s) === 0, pow(s)); }
            reset();
            { const d = put(A, 'Desert'), n = put(B, 'Desert Nomads'), c = put(B, 'Camel'), bear = put(B, 'Grizzly Bears'); damage(n, 1, d); ok('Nomads: Desert damage prevented', n.dmg === 0, n.dmg);
              damage(c, 1, d); ok('Camel is hurt while not attacking', c.dmg === 1, c.dmg); c.dmg = 0; G.attackers = [c.uid, bear.uid]; c.bandId = bear.bandId = 7; damage(c, 1, d); damage(bear, 1, d); ok('attacking Camel and its band are safe', c.dmg === 0 && bear.dmg === 0, [c.dmg, bear.dmg]); delete c.bandId; delete bear.bandId; damage(bear, 1, d); ok('not outside its band', bear.dmg === 1, bear.dmg); }
            reset();
            { const e = put(A, 'War Elephant'); ok('War Elephant has trample and banding', has(e, 'trample') && has(e, 'banding')); }
            reset();
            { const l = put(A, 'Library of Alexandria'), a = Rx(l).acts.find(x => x.arnSeven); for (let i = 0; i < 6; i++) A.hand.push(makeObj(C['Forest'], 0)); ok('Library: not with six cards', !canActivate(A, l, a)); A.hand.push(makeObj(C['Forest'], 0)); ok('with exactly seven', canActivate(A, l, a)); A.hand.push(makeObj(C['Forest'], 0)); ok('not with eight', !canActivate(A, l, a)); }
            reset();
            { const o = put(A, 'Oasis'), b = put(A, 'Grizzly Bears'), d = put(B, 'Grizzly Bears'); await use(A, o, b); damage(b, 2, d); ok('Oasis prevents 1', b.dmg === 1, b.dmg); }
            reset();
            { const g = put(A, 'Elephant Graveyard'), e = put(A, 'War Elephant'), i = Rx(g).acts.findIndex(x => x.effects[0].id === 'arn_regen'); ok('Graveyard: only Elephants', targets(A, g, i).length === 1 && targets(A, g, i)[0] === e); await use(A, g, e, i); destroy(e, 'test'); ok('the Elephant regenerates', !!onBf(e.uid)); }
            reset();
            { const v = put(A, 'Diamond Valley'), s = put(A, 'Serra Angel'), i = Rx(v).acts.findIndex(x => x.effects[0].id === 'arn_valley'); await activate(A, v, Rx(v).acts[i]); await flush(); ok('Diamond Valley: life equal to the toughness', !onBf(s.uid) && A.life === 24, A.life); }
            reset();
            { const k = put(A, 'Khabál Ghoul'), b = put(B, 'Grizzly Bears'), c = put(B, 'Grizzly Bears'); destroy(b); destroy(c); await flush(); G.phase = 'end'; fire('end'); await flush(); ok('Khabál Ghoul: a counter for each death', k.counters === 2, k.counters); }
            reset();
            { const b = put(B, 'Serra Angel'), m = put(A, 'Unstable Mutation'); m.attachedTo = b.uid; ok('Unstable Mutation +3/+3', pow(b) === 7, pow(b)); G.active = 1; fire('upkeep'); await flush(); ok('a -1/-1 counter on its controller\'s upkeep', pow(b) === 6 && tou(b) === 6, [pow(b), tou(b)]); G.active = 0; fire('upkeep'); await flush(); ok('not on the other upkeep', pow(b) === 6, pow(b)); }
            reset();
            { const s = put(A, 'Sindbad'); A.library.push(makeObj(C['Forest'], 0)); await use(A, s); ok('Sindbad keeps a land', A.hand.length === 1); A.library.push(makeObj(C['Grizzly Bears'], 0)); await use(A, s); ok('and discards a nonland', A.hand.length === 1 && A.gy.some(c => c.card.name === 'Grizzly Bears'), [A.hand.length, A.gy.length]); }
            reset();
            { const e = put(A, 'Rukh Egg'); destroy(e); await flush(); ok('no Bird at once', !A.bf.some(o => o.token)); G.phase = 'end'; fire('end'); await flush(); const bird = A.bf.find(o => o.token); ok('Rukh Egg: a 4/4 flying Bird at the end step', bird && pow(bird) === 4 && tou(bird) === 4 && has(bird, 'flying'), bird && [pow(bird), tou(bird)]); }
            reset();
            { const j = put(A, "Abu Ja'far"), b1 = put(B, 'Serra Angel'), b2 = put(B, 'Grizzly Bears'), other = put(B, 'Grizzly Bears'); G.attackers = [j.uid]; G.blocks = { [j.uid]: [b1.uid, b2.uid] }; b1.regen = 1; destroy(j); await flush(); ok("Abu Ja'far takes his blockers with him", !onBf(b1.uid) && !onBf(b2.uid) && !!onBf(other.uid)); }
            reset();
            { const a = put(B, 'Grizzly Bears'), b = put(A, 'Grizzly Bears'), idle = put(A, 'Serra Angel'); G.attackers = [a.uid]; G.blocks = { [a.uid]: [b.uid] }; const c = makeObj(C['Piety'], 0); await resolveEffects(A, rulesFor(c.card).spell, null, c); ok('Piety: blockers +0/+3', tou(b) === 5 && tou(a) === 2 && tou(idle) === 4, [tou(b), tou(a), tou(idle)]); }
            reset();
            { const o = put(A, 'Hasran Ogress'); declareAttackers(A, [o]); await flush(); ok('Ogress: 3 damage with no mana', A.life === 17, A.life); }
            reset();
            { put(A, 'Forest'); put(A, 'Forest'); const o = put(A, 'Hasran Ogress'); declareAttackers(A, [o]); await flush(); ok('Ogress: {2} paid instead', A.life === 20 && A.bf.filter(x => x.tapped && x.card.name === 'Forest').length === 2, A.life); }
            reset();
            { let lost = 0, won = 0; for (let i = 0; i < 40; i++) { T.clear(); const m = put(A, 'Mijae Djinn'); G.attackers = [m.uid]; await resolveEffects(A, [cmd('arn_mijae')], null, m); if (G.attackers.length) won++; else if (m.tapped) lost++; } ok('Mijae Djinn: both coin results happen', lost > 0 && won > 0 && lost + won === 40, [won, lost]); }
            reset();
            { const g = put(A, 'Ghazbán Ogre'); G.active = 0; fire('upkeep'); await flush(); ok('Ghazbán Ogre stays at equal life', g.owner === 0); B.life = 25; fire('upkeep'); await flush(); ok('the richest player takes it', g.owner === 1 && B.bf.includes(g), g.owner); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [CARDS, EXTRA]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('arn1', results, []);
    writeOut('arn1', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
