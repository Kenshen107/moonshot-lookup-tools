// Antiquities, batch 2 (2026-12-26): in-play checks for rules/atq2.js and 15zz-atq2.js.
'use strict';
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut } = require('../lib/harness');
const CARDS = ['Artifact Possession', 'Haunting Wind', 'Powerleech', "Ashnod's Transmogrant", 'Battering Ram', 'Bronze Tablet', 'Clockwork Avian', 'Coral Helm', "Drafna's Restoration",
    'Gate to Phyrexia', 'Goblin Artisans', 'Golgothian Sylex', 'Martyrs of Korlis', "Mishra's Factory", "Mishra's Workshop", 'Power Artifact', 'Reverse Polarity', 'Shapeshifter', "Tawnos's Coffin",
    'Tetravus', "Titania's Song", 'Transmute Artifact', 'Xenic Poltergeist'];
const EXTRA = ['Grizzly Bears', 'Serra Angel', 'Sol Ring', 'Forest', 'Ornithopter', 'Juggernaut', 'Wall of Stone', 'Holy Strength', "Ashnod's Altar", 'Mox Pearl', 'Thran Dynamo'];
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
                T.clear(); G.active = 0; G.turn = 8; G.phase = 'main1'; G.busy = false; G.over = false; G.stack.length = 0; G.attackers = []; G.blocks = {}; G.trigQ = []; G.leaEndQ = []; G.firstTurn = false; G.priority = null;
                G.players.forEach(P => { P.isAI = true; P.life = 20; P.hand.length = 0; P.gy.length = 0; P.exile.length = 0; P.pool = []; P.library = []; P.atqCop = []; for (let i = 0; i < 20; i++) P.library.push(makeObj(C['Forest'], P.i)); });
            };
            const put = (P, n) => { const o = T.put(P, C[n]); o.sick = false; o.enteredTurn = G.turn - 1; return o; };
            const lands = (P, n) => { for (let i = 0; i < n; i++) put(P, 'Forest'); };
            const flush = async () => { sba(); await settle(); sba(); await settle(); };
            const use = async (P, o, target, i) => { const a = Rx(o).acts[i || 0]; await resolveEffects(P, a.effects, target ? (target.life !== undefined ? { p: target } : { o: target }) : null, o); await flush(); };
            const cast = async (P, n, target) => { const s = makeObj(C[n], P.i); await resolveEffects(P, Rx(s).spell, target ? (target.life !== undefined ? { p: target } : { o: target }) : null, s); await flush(); };
            const targets = (P, o, i) => validTargets(P, Rx(o).acts[i || 0].effects[0], o);
            const dmgA = () => A.life;
            reset();
            { const p = put(A, 'Artifact Possession'), ring = put(B, 'Sol Ring'); p.attachedTo = ring.uid; await flush(); ring.tapped = true; fire('tapped', { o: ring }); await flush(); ok('Possession: 2 damage when it becomes tapped', B.life === 18, B.life); await flush(); ok('Possession: once per tap', B.life === 18); }
            reset();
            { put(A, 'Haunting Wind'); put(A, 'Powerleech'); const ring = put(B, 'Sol Ring'); await flush(); ring.tapped = true; await flush(); ok('Wind and Leech: a tap nobody announced is still seen', B.life === 19 && A.life === 21, [A.life, B.life]); ring.tapped = false; await flush(); const alt = put(B, "Ashnod's Altar"); put(B, 'Grizzly Bears'); await flush(); G.priority = B.i; await activate(B, alt, Rx(alt).acts[0]); await flush(); G.priority = null; ok('Wind and Leech: an ability without {T}', B.life === 18 && A.life === 22, [A.life, B.life]); }
            reset();
            { put(A, 'Haunting Wind'); const ring = put(B, 'Sol Ring'); await flush(); ring.tapped = true; dieOrLeave(ring, 'gy'); await flush(); ok('Wind: tapped and sacrificed in one step', B.life === 19, B.life); }
            reset();
            { const c = makeObj(C['Tetravus'], 0); A.gy.push(c); pull(A.gy, c); putOntoBattlefield(A, c, false); await flush(); ok('put onto the battlefield, it still enters with its counters', c.counters === 3, c.counters); sba(); ok('and only once', c.counters === 3, c.counters); leaveBattlefield(c, 'gy'); pull(A.gy, c); reanimateFrom(A, A, c); await flush(); ok('reanimated too', c.counters === 3, c.counters); tokenCopyOf(A, C['Tetravus']); await flush(); ok('and a token copy', G.lastMade.counters === 3, G.lastMade.counters); }
            reset();
            { lands(A, 6); const c = makeObj(C['Tetravus'], 0); A.hand.push(c); G.priority = A.i; G.phase = 'main1'; await castSpell(A, c); for (let k = 0; k < 5 && G.stack.length; k++) await resolveTop(); await flush(); ok('cast, it gets them once', c.counters === 3, [c.counters, !!onBf(c.uid)]); }
            reset();
            { const t = put(A, "Ashnod's Transmogrant"), bear = put(A, 'Grizzly Bears'); await activate(A, t, Rx(t).acts[0], { o: bear }); await flush(); ok('Transmogrant: counter and artifact type', pow(bear) === 3 && atqArtifact(bear) && A.gy.includes(t), [pow(bear), bear.card.type]); leaveBattlefield(bear, 'hand'); ok('Transmogrant: the card is itself again in hand', !/Artifact/.test(bear.card.type), bear.card.type); }
            reset();
            { const ram = put(A, 'Battering Ram'), wall = put(B, 'Wall of Stone'); fire('combat'); await flush(); ok('Ram: banding at combat', has(ram, 'banding')); G.attackers = [ram.uid]; G.blocks = { [ram.uid]: [wall.uid] }; fire('blocked', { o: ram }); await flush(); ok('Ram: the Wall waits for end of combat', !!onBf(wall.uid)); G.eocQ.splice(0).forEach(f => f()); await flush(); ok('Ram: then it goes, and so does banding', !onBf(wall.uid) && !has(ram, 'banding')); }
            reset();
            { const tab = put(A, 'Bronze Tablet'), angel = put(B, 'Serra Angel'); B.life = 8; await use(A, tab, angel); ok('Tablet: who cannot pay swaps ownership', B.exile.includes(tab) && A.exile.includes(angel) && angel.owner === 0 && tab.owner === 1, [tab.owner, angel.owner]); }
            reset();
            { const av = put(A, 'Grizzly Bears'); const c = makeObj(C['Clockwork Avian'], 0); putOntoBattlefield(A, c, false); await flush(); ok('Avian: enters with four', pow(c) === 4, pow(c)); c.ctr['+1/+0'] = 1; await resolveEffects(A, [{ ...Rx(c).acts[0].effects[0], n: 9 }], null, c); ok('Avian: never above four', c.ctr['+1/+0'] === 4, c.ctr['+1/+0']); G.phase = 'main1'; ok('Avian: only in your upkeep', !canActivate(A, c, Rx(c).acts[0])); }
            reset();
            { const h = put(A, 'Coral Helm'), bear = put(A, 'Grizzly Bears'); lands(A, 3); ok('Helm: needs a card to discard', !canActivate(A, h, Rx(h).acts[0])); A.hand.push(makeObj(C['Forest'], 0)); await activate(A, h, Rx(h).acts[0], { o: bear }); await flush(); ok('Helm: discards at random and pumps', A.hand.length === 0 && pow(bear) === 4, [A.hand.length, pow(bear)]); }
            reset();
            { const a = makeObj(C['Sol Ring'], 0), b = makeObj(C['Juggernaut'], 0), c = makeObj(C['Grizzly Bears'], 0); A.gy.push(a, b, c); const s = makeObj(C["Drafna's Restoration"], 0); const pre = await preChoose(A, s, Rx(s).spell); ok('Drafna: targets chosen as cast', pre.cmd.atq_drafna.cards.length === 2, pre); G.curMulti = pre; await resolveEffects(A, Rx(s).spell, null, s); G.curMulti = null; ok('Drafna: artifacts on top of the library', A.gy.length === 1 && A.library.length === 22 && A.library.slice(-2).includes(a) && A.library.slice(-2).includes(b), A.library.length); }
            reset();
            { const g = put(A, 'Gate to Phyrexia'), ring = put(B, 'Sol Ring'); put(A, 'Grizzly Bears'); put(A, 'Grizzly Bears'); G.phase = 'upkeep'; G.priority = A.i; ok('Gate: in your upkeep', canActivate(A, g, Rx(g).acts[0])); await activate(A, g, Rx(g).acts[0], { o: ring }); await flush(); ok('Gate destroys the artifact', !onBf(ring.uid)); put(B, 'Sol Ring'); ok('Gate: once a turn', !canActivate(A, g, Rx(g).acts[0])); G.priority = null; }
            reset();
            { const ar = put(A, 'Goblin Artisans'); const mine = { kind: 'spell', o: makeObj(C['Sol Ring'], 0), P: A }, theirs = { kind: 'spell', o: makeObj(C['Sol Ring'], 1), P: B }; G.stack.push(mine, theirs); const t = validTargets(A, Rx(ar).acts[0].effects[0], ar); ok('Artisans: only your artifact spell', t.length === 1 && t[0].item === mine, t.length); const flip = flipCoin; const mine2 = { kind: 'spell', o: makeObj(C['Sol Ring'], 0), P: A }; G.stack.push(mine2); flipCoin = () => false; await resolveEffects(A, Rx(ar).acts[0].effects, { item: mine }, ar); ok('Artisans: a lost flip counters it', !G.stack.includes(mine)); flipCoin = () => true; const n = A.hand.length; await resolveEffects(A, Rx(ar).acts[0].effects, { item: mine2 }, ar); ok('Artisans: a won flip draws', A.hand.length === n + 1); flipCoin = flip; G.stack.length = 0; }
            reset();
            { const sy = put(A, 'Golgothian Sylex'), o = put(B, 'Ornithopter'), ring = put(B, 'Sol Ring'); await use(A, sy); ok('Sylex: only Antiquities names', !onBf(sy.uid) && !onBf(o.uid) && !!onBf(ring.uid)); }
            reset();
            { const m = put(A, 'Martyrs of Korlis'), j = put(B, 'Juggernaut'); damage(A, 5, j); ok('Martyrs take artifact damage', A.life === 20 && m.dmg === 5, [A.life, m.dmg]); m.tapped = true; damage(A, 5, j); ok('not while tapped', A.life === 15); }
            reset();
            { const f = put(A, "Mishra's Factory"); lands(A, 1); ok('Factory: a land to start', !isCreature(f)); await activate(A, f, Rx(f).acts[0]); await flush(); ok('Factory: a 2/2 artifact Assembly-Worker land', isCreature(f) && pow(f) === 2 && atqArtifact(f) && hasType(f, 'Assembly-Worker') && /Land/.test(f.card.type), f.card.type); ok('Factory: keeps its abilities', Rx(f).acts.length === 2 && !!manaOf(f)); await use(A, f, f, 1); ok('Factory: pumps a Worker', pow(f) === 3); }
            reset();
            { const w = put(A, "Mishra's Workshop"); const ring = makeObj(C['Thran Dynamo'], 0), bear = makeObj(C['Grizzly Bears'], 0); const m = manaOf(w); ok('Workshop: three colorless, artifact spells only', m.n === 3 && m.onlyType === 'ArtifactSpell', m); ok('Workshop pays for an artifact spell', !!planPayment(A, parseCost('{3}'), 0, null, payOpts(ring))); ok('not for another spell', !planPayment(A, parseCost('{1}'), 0, null, payOpts(bear))); ok('nor for an artifact\'s ability', !planPayment(A, parseCost('{1}'), 0, null, { forType: 'Artifact NotHand AbilityPay' })); }
            reset();
            { const r = put(A, 'Thran Dynamo'), h = put(A, 'Coral Helm'), pa = put(A, 'Power Artifact'); pa.attachedTo = h.uid; const c = actCost(h, Rx(h).acts[0]); ok('Power Artifact: {3} becomes {1}', c.generic === 1, c.generic); const ob = actCost(h, { cost: { mana: parseCost('{1}') } }); ok('never below one', ob.generic === 1, ob.generic); }
            reset();
            { delete A.atqArtDmg; const j = put(B, 'Juggernaut'); damage(A, 5, j); damage(A, 2, put(B, 'Grizzly Bears')); await cast(A, 'Reverse Polarity'); ok('Reverse Polarity: twice the artifact damage', A.life === 23, A.life); }
            reset();
            { const sh = makeObj(C['Shapeshifter'], 0); A.hand.push(sh); await ncEnterWith(A, sh, Rx(sh)); pull(A.hand, sh); A.bf.push(sh); ok('Shapeshifter: 4/3 as chosen', pow(sh) === 4 && tou(sh) === 3, [pow(sh), tou(sh)]); sh.atqNum = 6; ok('Shapeshifter: follows the number', pow(sh) === 6 && tou(sh) === 1); }
            reset();
            { const cf = put(A, "Tawnos's Coffin"), bear = put(B, 'Serra Angel'), aura = put(B, 'Holy Strength'); aura.attachedTo = bear.uid; bear.counters = 2; cf.tapped = true; await use(A, cf, bear); ok('Coffin: creature and aura exiled', B.exile.includes(bear) && B.exile.includes(aura)); const held = await lea1UntapLocks(A); cf.tapped = false; await flush(); ok('Coffin: back tapped with counters and aura', !!onBf(bear.uid) && bear.tapped && bear.counters === 2 && !!onBf(aura.uid) && aura.attachedTo === bear.uid, [!!onBf(bear.uid), bear.tapped, bear.counters, !!onBf(aura.uid)]); }
            reset();
            { const tv = put(A, 'Tetravus'); await flush(); ok('Tetravus: three counters', tv.counters === 3, tv.counters); A.isAI = false; window.__PRE_FORCE = 1; const real = askNumber; askNumber = async (P, m, lo, hi) => hi; await resolveEffects(A, [cmd('atq_tetraOut')], null, tv); const toks = A.bf.filter(o => o.token); ok('Tetravus: splits into flying Tetravites', tv.counters === 0 && toks.length === 3 && toks.every(o => has(o, 'flying') && atqArtifact(o)), [tv.counters, toks.length]); const au = makeObj(C['Holy Strength'], 0); ok('Tetravites cannot be enchanted', !validTargets(A, { t: 'attach', target: 'creature' }, au).some(x => x.o && x.o.token)); await resolveEffects(A, [cmd('atq_tetraIn')], null, tv); ok('Tetravus takes them back', tv.counters === 3 && !A.bf.some(o => o.token), tv.counters); askNumber = real; delete window.__PRE_FORCE; A.isAI = true; }
            reset();
            { const ring = put(B, 'Sol Ring'), dyn = put(B, 'Thran Dynamo'), mox = put(B, 'Mox Pearl'); const song = put(A, "Titania's Song"); await flush(); ok('Song: artifacts are creatures', isCreature(dyn) && pow(dyn) === 4 && tou(dyn) === 4, [isCreature(dyn), pow(dyn)]); ok('Song: with no abilities', !manaOf(dyn) && !manaOf(ring)); ok('Song: a 0-cost artifact dies', !onBf(mox.uid)); destroy(song, 'x'); await flush(); ok('Song: lasts until end of turn', isCreature(dyn)); G.turn++; await flush(); ok('Song: then over', !isCreature(dyn) && !!manaOf(dyn)); }
            reset();
            { const ring = put(A, 'Sol Ring'); A.library.push(makeObj(C['Thran Dynamo'], 0)); lands(A, 3); await cast(A, 'Transmute Artifact'); ok('Transmute: sacrifice, pay the difference, fetch', !onBf(ring.uid) && A.bf.some(o => o.card.name === 'Thran Dynamo') && A.bf.filter(o => o.tapped).length === 3, A.bf.map(o => o.card.name)); }
            reset();
            { G.atqSongTurn = 0; G.atqSongActive = false; const x = put(A, 'Xenic Poltergeist'), dyn = put(B, 'Thran Dynamo'); await use(A, x, dyn); ok('Poltergeist: a 4/4 with its abilities', isCreature(dyn) && pow(dyn) === 4 && !!manaOf(dyn), [isCreature(dyn), pow(dyn)]); G.turn++; G.active = 1; fire('upkeep'); await flush(); ok('Poltergeist: still so on their upkeep', isCreature(dyn)); G.turn++; G.active = 0; fire('upkeep'); await flush(); ok('Poltergeist: ends at your upkeep', !isCreature(dyn), dyn.card.type); }
        } catch (e) { out.push(['threw after ' + out.length + ' checks: ' + e.message, false, e.stack]); }
        return out;
    }, [CARDS, EXTRA]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('atq2', results, []);
    writeOut('atq2', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
