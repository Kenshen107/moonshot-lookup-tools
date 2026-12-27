// Antiquities, batch 1 (2026-12-26): in-play checks for rules/atq1.js and 15zz-atq1.js.
'use strict';
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut } = require('../lib/harness');
const CARDS = ['Argivian Blacksmith', 'Argothian Pixies', 'Argothian Treefolk', 'Artifact Ward', 'Circle of Protection: Artifacts', 'Artifact Blast', 'Crumble', "Hurkyl's Recall",
    "Feldon's Cane", 'Mightstone', 'Weakstone', "Gaea's Avenger", "Tawnos's Weaponry", "Ashnod's Battle Gear", 'Obelisk of Undoing', 'Priest of Yawgmoth', 'Yawgmoth Demon', "Mishra's War Machine",
    'Tablet of Epityr', "Urza's Miter", 'Armageddon Clock', 'Rakalite', 'Rocket Launcher', 'Energy Flux', 'Cursed Rack', "Urza's Avenger", 'Damping Field'];
const EXTRA = ['Grizzly Bears', 'Serra Angel', 'Sol Ring', 'Forest', 'Ornithopter', 'Onulet', 'Juggernaut', 'Wrath of God'];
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
            reset();
            { const sm = put(A, 'Argivian Blacksmith'), j = put(A, 'Juggernaut'); put(A, 'Grizzly Bears'); ok('Blacksmith: only artifact creatures', targets(A, sm).every(t => t.o === j) && targets(A, sm).length === 1, targets(A, sm).map(t => t.o && t.o.card.name)); await use(A, sm, j); damage(j, 2, put(B, 'Serra Angel')); ok('Blacksmith: the next 2 damage is prevented', j.dmg === 0, j.dmg); }
            reset();
            { const px = put(A, 'Argothian Pixies'), tf = put(A, 'Argothian Treefolk'), j = put(B, 'Juggernaut'), ring = put(B, 'Sol Ring'), bear = put(B, 'Grizzly Bears');
              damage(px, 2, j); damage(px, 1, ring); ok('Pixies: artifact creatures only', px.dmg === 1, px.dmg); damage(tf, 2, j); damage(tf, 1, ring); damage(tf, 1, bear); ok('Treefolk: every artifact source', tf.dmg === 1, tf.dmg); }
            reset();
            { const bear = put(A, 'Grizzly Bears'), ward = put(A, 'Artifact Ward'); ward.attachedTo = bear.uid; const j = put(B, 'Juggernaut'), angel = put(B, 'Serra Angel'), sm = put(B, 'Argivian Blacksmith');
              ok('Ward: artifact creatures cannot block', !canBlock(j, bear) && canBlock(angel, bear)); damage(bear, 5, j); ok('Ward: artifact damage prevented', bear.dmg === 0);
              const t = validTargets(B, { t: 'tap', target: 'creature' }, j).map(x => x.o); const u = validTargets(B, { t: 'tap', target: 'creature' }, sm).map(x => x.o); ok('Ward: artifact sources cannot target it', !t.includes(bear) && u.includes(bear)); }
            reset();
            { const cop = put(A, 'Circle of Protection: Artifacts'), j = put(B, 'Juggernaut'); await use(A, cop); damage(A, 5, j); ok('CoP: the next damage from the chosen artifact is prevented', A.life === 20, A.life); damage(A, 5, j); ok('CoP: only once', A.life === 15); }
            reset();
            { const sp = n => ({ kind: 'spell', o: makeObj(C[n], 1), P: B }); ok('Artifact Blast: artifact spells, creatures included', stackMatches(sp('Sol Ring'), 'artifact') && stackMatches(sp('Juggernaut'), 'artifact') && !stackMatches(sp('Grizzly Bears'), 'artifact'));
              ok('artifact or enchantment includes artifact creatures', stackMatches(sp('Juggernaut'), 'artifact or enchantment') && !stackMatches(sp('Grizzly Bears'), 'artifact or enchantment'));
              G.stack.push(sp('Sol Ring')); const blast = makeObj(C['Artifact Blast'], 0), t = validTargets(A, Rx(blast).spell[0], blast); ok('Artifact Blast can target it', t.length === 1, t.length); G.stack.length = 0; }
            reset();
            { const j = put(B, 'Juggernaut'); B.life = 20; await cast(A, 'Crumble', j); ok('Crumble: destroyed and its controller gains 4', !onBf(j.uid) && B.life === 24, B.life); }
            reset();
            { const s = put(B, 'Sol Ring'), j = put(B, 'Juggernaut'), mine = put(A, 'Sol Ring'), bear = put(B, 'Grizzly Bears'); await cast(A, "Hurkyl's Recall", B); ok('Recall: that player\'s artifacts return', B.hand.length === 2 && onBf(mine.uid) && onBf(bear.uid), B.hand.map(o => o.card.name)); }
            reset();
            { const cane = put(A, "Feldon's Cane"); A.gy.push(makeObj(C['Serra Angel'], 0), makeObj(C['Sol Ring'], 0)); await activate(A, cane, Rx(cane).acts[0]); await flush(); ok('Cane: exiled, graveyard shuffled in', A.gy.length === 0 && A.library.length === 22 && A.exile.includes(cane), [A.gy.length, A.library.length]); }
            reset();
            { const bear = put(A, 'Grizzly Bears'); put(A, 'Mightstone'); put(B, 'Weakstone'); put(B, 'Weakstone'); ok('stones: nothing unless attacking', pow(bear) === 2); G.attackers = [bear.uid]; ok('stones: +1 and -1 -1', pow(bear) === 1, pow(bear)); G.attackers = []; }
            reset();
            { const av = put(A, "Gaea's Avenger"); ok('Avenger: 1/1 with no artifacts', pow(av) === 1 && tou(av) === 1, [pow(av), tou(av)]); put(B, 'Sol Ring'); put(B, 'Juggernaut'); put(A, 'Sol Ring'); ok('Avenger: counts opponents\' artifacts', pow(av) === 3 && tou(av) === 3, [pow(av), tou(av)]); }
            reset();
            { const w = put(A, "Tawnos's Weaponry"), g = put(A, "Ashnod's Battle Gear"), bear = put(A, 'Serra Angel'); w.tapped = true; await use(A, w, bear); g.tapped = true; await use(A, g, bear); ok('Weaponry and Gear add up', pow(bear) === 7 && tou(bear) === 3, [pow(bear), tou(bear)]);
              const held = await lea1UntapLocks(A); ok('computer keeps them tapped while the target lives', held.has(w) && held.has(g)); w.tapped = false; sba(); ok('Weaponry ends when it untaps', pow(bear) === 6 && tou(bear) === 2, [pow(bear), tou(bear)]); w.tapped = true; ok('and does not come back', pow(bear) === 6); }
            reset();
            { const ob = put(A, 'Obelisk of Undoing'), mine = put(A, 'Serra Angel'), theirs = put(B, 'Serra Angel'); const t = targets(A, ob).map(x => x.o); ok('Obelisk: only what you own and control', t.includes(mine) && !t.includes(theirs)); await use(A, ob, mine); ok('Obelisk returns it', A.hand.includes(mine)); }
            reset();
            { const p = put(A, 'Priest of Yawgmoth'), j = put(A, 'Juggernaut'); const done = await activate(A, p, Rx(p).acts[0]); ok('Priest: four black mana, at once', done && A.pool.filter(x => x === 'B').length === 4 && !G.stack.length && !onBf(j.uid), [done, A.pool]); }
            reset();
            { const d = put(A, 'Yawgmoth Demon'), s = put(A, 'Sol Ring'); G.phase = 'upkeep'; fire('upkeep'); await flush(); ok('Demon: an artifact is sacrificed', !onBf(s.uid) && !d.tapped && A.life === 20); fire('upkeep'); await flush(); ok('Demon: with none it taps and hurts you', d.tapped && A.life === 18, A.life); }
            reset();
            { const m = put(A, "Mishra's War Machine"); A.hand.push(makeObj(C['Forest'], 0), makeObj(C['Forest'], 0)); fire('upkeep'); await flush(); ok('War Machine: discard instead', A.hand.length === 1 && A.life === 20 && !m.tapped); fire('upkeep'); await flush(); ok('War Machine: keeps the last card and takes 3', A.life === 17 && m.tapped, [A.life, m.tapped]); }
            reset();
            { put(A, 'Tablet of Epityr'); put(A, "Urza's Miter"); lands(A, 8); const o1 = put(A, 'Ornithopter'); destroy(o1, 'x'); await flush(); ok('Tablet and Miter on destruction', A.life === 21 && A.hand.length === 1, [A.life, A.hand.length]);
              A.bf.forEach(o => { o.tapped = false; }); const o2 = put(A, 'Ornithopter'); fire('sacrificed', { o: o2 }); dieOrLeave(o2, 'gy'); await flush(); ok('Miter ignores a sacrifice', A.life === 22 && A.hand.length === 1, [A.life, A.hand.length]); }
            reset();
            { const tab = put(A, 'Tablet of Epityr'); lands(A, 8); put(A, 'Sol Ring'); put(A, 'Ornithopter'); await resolveEffects(A, [{ t: 'wipe', how: 'destroy', what: 'artifacts, creatures, and enchantments' }], null, makeObj(C['Wrath of God'], 1)); await flush(); ok('Tablet sees what leaves with it', !onBf(tab.uid) && A.life === 23, A.life); }
            reset();
            { const c = put(A, 'Armageddon Clock'); G.phase = 'upkeep'; fire('upkeep'); await flush(); fire('upkeep'); await flush(); ok('Clock: doom counters', c.ctr.doom === 2, c.ctr.doom); G.phase = 'beginning'; await slLibraryDrawStep(A); await flush(); ok('Clock: damages each player in the draw step', A.life === 18 && B.life === 18, [A.life, B.life]);
              G.phase = 'main1'; ok('Clock: only during an upkeep', !canActivate(B, c, Rx(c).acts[0])); lands(B, 4); G.phase = 'upkeep'; G.priority = B.i; ok('Clock: any player, in an upkeep', canActivate(B, c, Rx(c).acts[0]), [actTimingOk(B, Rx(c).acts[0]), !!actPlan(B, c, Rx(c).acts[0]), needled(c, Rx(c).acts[0]), gyTargetMissing(B, Rx(c).acts[0].effects, c), Rx(c).acts[0].anyPlayer]); await use(B, c); ok('Clock: a counter comes off', c.ctr.doom === 1); }
            reset();
            { const k = put(A, 'Rakalite'), bear = put(A, 'Grizzly Bears'); await use(A, k, bear); damage(bear, 1, put(B, 'Serra Angel')); ok('Rakalite prevents 1', bear.dmg === 0); fire('end'); await flush(); ok('Rakalite returns at the end step', A.hand.includes(k)); }
            reset();
            { const l = put(A, 'Rocket Launcher'); lands(A, 2); G.priority = A.i; l.sick = true; ok('Launcher: not the turn it arrives', !canActivate(A, l, Rx(l).acts[0])); l.sick = false; ok('Launcher: usable after', canActivate(A, l, Rx(l).acts[0]), [actTimingOk(A, Rx(l).acts[0]), !!actPlan(A, l, Rx(l).acts[0]), gyTargetMissing(A, Rx(l).acts[0].effects, l)]); await use(A, l, B); ok('Launcher: 1 damage', B.life === 19); fire('end'); await flush(); ok('Launcher: destroyed at the end step', A.gy.includes(l)); }
            reset();
            { put(B, 'Energy Flux'); const s = put(A, 'Sol Ring'); lands(A, 2); fire('upkeep'); await flush(); ok('Flux: paid for (Sol Ring may tap for itself)', !!onBf(s.uid) && A.bf.some(x => x.tapped)); const s2 = put(A, 'Ornithopter'); A.bf.forEach(x => { x.tapped = true; }); fire('upkeep'); await flush(); ok('Flux: unpaid ones go', !onBf(s.uid) && !onBf(s2.uid)); }
            reset();
            { const rk = put(B, 'Cursed Rack'); ok('Rack: seven until chosen', maxHandSize(A) === 7); rk.lea5Vise = 0; ok('Rack: the chosen player holds four', maxHandSize(A) === 4 && maxHandSize(B) === 7); }
            reset();
            { const av = put(A, "Urza's Avenger"); await use(A, av); ok('Avenger: -1/-1 and flying', pow(av) === 3 && tou(av) === 3 && has(av, 'flying'), [pow(av), tou(av)]); }
            reset();
            { put(B, 'Damping Field'); const a = put(A, 'Sol Ring'), b = put(A, 'Juggernaut'), l = put(A, 'Forest'); [a, b, l].forEach(o => { o.tapped = true; }); const held = await lea1UntapLocks(A); ok('Damping Field: one artifact untaps', [a, b].filter(o => held.has(o)).length === 1 && !held.has(l), held.size); }
        } catch (e) { out.push(['threw after ' + out.length + ' checks: ' + e.message, false, e.stack]); }
        return out;
    }, [CARDS, EXTRA]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('atq1', results, []);
    writeOut('atq1', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
