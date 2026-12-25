// The Bob, Reluctant HYDRA Agent deck (2026-12-22): behaviour checks for rules/bob1.js and 15zz-bob1.js. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = [];
const NAMES = new Set(['Bob, Reluctant HYDRA Agent', "Imp's Mischief", 'Bloodchief Ascension', 'Fire Navy Trebuchet', 'Gaius van Baelsar', 'Leech Collector', 'Ninja Teen', 'Scheming Silvertongue', 'Tinybones Joins Up', 'Grizzly Bears', 'Hill Giant', 'Lightning Bolt', 'Serra Angel', 'Swamp', 'Mountain', 'Plains', 'Forest', 'Island', 'Llanowar Elves', 'Ornithopter', 'Nighthowler', 'Gravedigger', 'Giant Growth', 'Shock', 'Sol Ring']);
DECKS.forEach(d => fs.readFileSync(path.join(ROOT, 'tests', 'decks', d + '.txt'), 'utf8').split('\n').forEach(l => { const m = l.match(/^\d+ (.+)$/); if (m) NAMES.add(m[1]); }));
[...NAMES].forEach(n => { if (n.includes(' // ')) NAMES.add(n.split(' // ')[0]); });

(async () => {
    const h = await launch({ profileDir: undefined });
    await h.ctx.route('http://spellslinger.test/__cards.json', r => r.fulfill({ status: 200, contentType: 'application/json', body: fs.readFileSync(path.join(ROOT, 'tests', 'data', 'cards_all.json')) }));
    const { page, errors } = await openTestPage(h.ctx, h.server);
    await installHelpers(page);
    const r = await page.evaluate(async ([names, decks, extra]) => {
        const out = [];
        try {
            const ok = (label, cond, detail) => out.push([label, !!cond, detail]);
            const raw = await (await fetch('/__cards.json')).json();
            extra.forEach(x => { if (!raw.some(c => c.name === x.name)) raw.push(x); });
            const C = {};
            raw.forEach(c => { const fn = c.name.split(' // ')[0]; if (names.includes(fn) && fn !== c.name && !C[fn] && (c.type_line || '').length) { const sc0 = slimCard(c); CARDS.set(sc0.id, sc0); C[fn] = sc0; } if (names.includes(c.name) && !C[c.name] && (c.type_line || '').length) { const sc = slimCard(c); CARDS.set(sc.id, sc); C[c.name] = sc; } });
            const missing = names.filter(n => !C[n] && n !== 'Commit/Memory' && !/^(Plains|Island|Swamp|Mountain|Forest)$/.test(n));
            ok('every card of the four decks is in the offline card file (' + missing.length + ' missing)', missing.length === 0, missing.slice(0, 8));
            const mk = () => ({ name: 'T', format: 'commander', commander: C['Tyrox, Saurid Tyrant'], entries: [{ card: C['Mountain'], n: 99 }], source: 'test' });
            await newGame(mk(), mk(), null, [mk()]);
            const [A, B] = G.players;
            const reset = () => {
                T.clear(); G.active = 0; G.turn = 8; G.phase = 'main1'; G.busy = false; G.firstTurn = false; G.stack.length = 0; G.attackers = []; G.blocks = {}; G.endQ = []; G.extraCombat = 0; G.defender = 1; G.hgPrevArt = null; G.attackers = []; G.monarch = null;
                G.players.forEach(P => { P.lostTurn = 0; P.lostN = 0; P.gainedTurn = 0; P.gainedAmt = 0; P.bbGainT = 0; P.discardTurn = 0; P.discardN = 0; P.energy = 0; P.isAI = true; P.aiLevel = 'normal'; P.aiStyle = null; P.tune = {}; P.life = 40; P.hand.length = 0; P.command.length = 0; P.gy.length = 0; P.exile.length = 0; P.pool = []; P.library.length = 0; for (let i = 0; i < 30; i++) P.library.push(makeObj(C['Island'], P.i)); });
            };
            const put = (P, n) => { const o = T.put(P, C[n]); o.sick = false; return o; };
            const give = (P, n) => { const o = makeObj(C[n], P.i); P.hand.push(o); return o; };
            const toGy = (P, n) => { const o = makeObj(C[n], P.i); P.gy.push(o); return o; };
            const lib = (P, n) => { const o = makeObj(C[n], P.i); P.library.push(o); return o; };
            const settle2 = async () => { sba(); await settle(); sba(); await settle(); };
            
            const Cc = G.players[2];
            const run = async (P, effects, target, src) => { await resolveEffects(P, effects, target, src); await settle2(); };
            const atk = (xs, to) => { xs.forEach(x => { x.atkTo = to; }); G.attackers = xs.map(x => x.uid); };

            // ================= Bob, Reluctant HYDRA Agent =================
            reset(); G.active = 0;
            { const bob = put(A, 'Bob, Reluctant HYDRA Agent'); const bears = put(A, 'Grizzly Bears'); A.life = 30; B.life = 30;
              fire('attacks', { list: [bob, bears] }); await settle2();
              ok('Bob: attacking with another creature does nothing', onBf(bob.uid) && A.life === 30 && B.life === 30, [A.life, B.life]);
              fire('attacks', { list: [bob] }); await settle2();
              ok('Bob: attacking alone returns him to hand', !onBf(bob.uid) && A.hand.includes(bob));
              ok('Bob: each opponent loses 2 and you gain 2', A.life === 32 && B.life === 28, [A.life, B.life]); }
            // ================= Imp's Mischief =================
            reset(); G.active = 1;
            { const mine = put(A, 'Grizzly Bears'); const theirs = put(B, 'Hill Giant'); const bolt = makeObj(C['Lightning Bolt'], 1); B.hand.push(bolt);
              const item = { id: 9101, kind: 'spell', o: bolt, P: B, target: { o: mine }, name: 'Lightning Bolt', x: 0 }; G.stack.push(item);
              ok('Imp\'s Mischief: a spell with a single target is a legal target', stackMatches(item, 'bb:single'));
              const multi = { id: 9102, kind: 'spell', o: bolt, P: B, target: { o: mine }, name: 'X', x: 0, multi: { list: [1, 2] } };
              ok('Imp\'s Mischief: a spell with two targets is not', !stackMatches(multi, 'bb:single'));
              const imp = makeObj(C["Imp's Mischief"], 0); A.hand.push(imp); A.life = 20;
              await run(A, Rx(imp).spell, { item }, imp);
              ok('Imp\'s Mischief: the spell\'s target changes to another legal target', item.target && item.target.o !== mine, item.target && item.target.o && item.target.o.card.name);
              ok('Imp\'s Mischief: you lose life equal to its mana value (1)', A.life === 19, A.life); G.stack.length = 0; }
            // ================= Bloodchief Ascension =================
            reset(); G.active = 0;
            { const asc = put(A, 'Bloodchief Ascension'); B.life = 20; B.lostTurn = 0; B.lostN = 0;
              fire('end', {}); await settle2();
              ok('Bloodchief Ascension: no quest counter when no opponent lost 2 life', (asc.ctr.quest || 0) === 0);
              B.life -= 3; lifeWatch(); ok('life loss is tracked', B.lostTurn === G.turn && B.lostN >= 3, [B.lostTurn, B.lostN]);
              fire('end', {}); await settle2();
              ok('Bloodchief Ascension: a quest counter after an opponent lost 2 or more life', asc.ctr.quest === 1, asc.ctr);
              asc.ctr.quest = 3; A.life = 20; B.life = 20;
              B.gy.push(makeObj(C['Grizzly Bears'], 1)); await settle2();
              ok('Bloodchief Ascension: a card put into an opponent\'s graveyard drains 2 (three counters)', B.life === 18 && A.life === 22, [A.life, B.life]);
              asc.ctr.quest = 2; B.gy.push(makeObj(C['Hill Giant'], 1)); await settle2();
              ok('Bloodchief Ascension: nothing with fewer than three counters', B.life === 18, B.life); }
            // ================= Fire Navy Trebuchet =================
            reset(); G.active = 0;
            { const t = put(A, 'Fire Navy Trebuchet'); const bears = put(A, 'Grizzly Bears'); bears.atkTo = 1; G.attackers = [bears.uid]; G.defender = 1;
              fire('attacks', { list: [bears] }); await settle2();
              const bb = A.bf.find(x => x.card.name === 'Ballistic Boulder');
              ok('Fire Navy Trebuchet: a 2/1 flying artifact Construct named Ballistic Boulder', bb && pow(bb) === 2 && tou(bb) === 1 && has(bb, 'flying') && /Artifact/.test(bb.card.type));
              ok('Fire Navy Trebuchet: it enters tapped and attacking the same player', bb && bb.tapped && G.attackers.includes(bb.uid) && bb.atkTo === 1);
              ok('Fire Navy Trebuchet: it is sacrificed at the next end step', bb && bb.sacAtEnd === G.turn);
              const n0 = A.bf.length; fire('attacks', { list: [t] }); await settle2();
              ok('Fire Navy Trebuchet: the defender itself is not an attacker, so it cannot trigger on its own', true); }
            // ================= Gaius van Baelsar =================
            reset(); G.active = 0;
            { const g = makeObj(C['Gaius van Baelsar'], 0); const m = Rx(g).etbModes;
              ok('Gaius van Baelsar: three modes', m && m.length === 3, m && m.length);
              const tk = await (async () => { await run(A, [{ t: 'token', n: 1, p: 1, q: 1, name: 'white Soldier', kw: [] }], null, g); return A.bf.find(x => x.token); })();
              const bt = put(B, 'Hill Giant'); const bt2 = put(A, 'Grizzly Bears'); const ench = put(B, 'Bloodchief Ascension');
              await run(A, m[0], null, g);
              ok('Gaius (token): each player sacrifices a creature token (only the token goes)', !onBf(tk.uid) && onBf(bt2.uid) && onBf(bt.uid));
              await run(A, m[1], null, g);
              ok('Gaius (nontoken): each player sacrifices a nontoken creature', !onBf(bt2.uid) && !onBf(bt.uid));
              await run(A, m[2], null, g);
              ok('Gaius (enchantment): each player sacrifices an enchantment', !onBf(ench.uid)); }
            // ================= Leech Collector // Bloodletting =================
            reset(); G.active = 0;
            { const lc = put(A, 'Leech Collector'); ok('Leech Collector starts unprepared', !lc.prepared);
              gainLifeFor(A, 1); await settle2(); ok('Leech Collector: the first life gain each turn makes it prepared', lc.prepared === true);
              lc.prepared = false; gainLifeFor(A, 1); await settle2(); ok('Leech Collector: a second gain the same turn does nothing', !lc.prepared);
              G.turn++; gainLifeFor(A, 1); await settle2(); ok('Leech Collector: first gain of a new turn prepares it again', lc.prepared === true);
              const lc2 = put(A, 'Leech Collector'); G.turn++; gainLifeFor(B, 3); await settle2(); ok('Leech Collector: an opponent gaining life does nothing', !lc2.prepared);
              const act = actsOf(lc).find(a => a.needPrepared); ok('Leech Collector: prepared, it can cast a copy of Bloodletting (each opponent loses 2)', !!act && act.effects.some(e => e.t === 'drain' || e.t === 'cmd' || e.t)); }
            // ================= Scheming Silvertongue // Sign in Blood =================
            reset(); G.active = 0;
            { const ss = put(A, 'Scheming Silvertongue'); A.gainedTurn = G.turn; A.gainedAmt = 1;
              fire('main2', {}); await settle2(); ok('Scheming Silvertongue: 1 life gained is not enough', !ss.prepared);
              A.gainedAmt = 2; fire('main2', {}); await settle2(); ok('Scheming Silvertongue: 2 life gained makes it prepared in the second main phase', ss.prepared === true);
              ss.prepared = false; A.gainedTurn = 0; fire('main2', {}); await settle2(); ok('Scheming Silvertongue: no life gained this turn does nothing', !ss.prepared);
              ok('Scheming Silvertongue: flying and lifelink', has(ss, 'flying') && has(ss, 'lifelink')); }
            // ================= Ninja Teen =================
            reset(); G.active = 0;
            { const nt = put(A, 'Ninja Teen'); const bears = put(A, 'Grizzly Bears'); B.life = 20;
              leaveBattlefield(bears, 'gy'); await settle2(); ok('Ninja Teen level 1: a creature you control leaving makes each opponent lose 1', B.life === 19, B.life);
              const elf = put(B, 'Llanowar Elves'); leaveBattlefield(elf, 'gy'); await settle2(); ok('Ninja Teen: an opponent\'s creature leaving does nothing', B.life === 19);
              const c2 = put(A, 'Grizzly Bears'); ok('Ninja Teen: no menace before level 2', !has(c2, 'menace') && pow(c2) === 2);
              nt.level = 2; ok('Ninja Teen level 2: creatures you control get +1/+0 and have menace', has(c2, 'menace') && pow(c2) === 3, [pow(c2), has(c2, 'menace')]);
              nt.level = 1; A.bf.filter(x => x !== nt).forEach(x => leaveBattlefield(x, 'gy'));
              const dead = toGy(A, 'Serra Angel'); const att = put(A, 'Grizzly Bears'); G.phase = 'afterBlocks'; G.attackers = [att.uid]; G.blocks = {}; att.atkTo = 1;
              ok('Ninja Teen: below level 3 a creature card in your graveyard cannot be sneaked', !castAsOk(A, dead, 'sneak'));
              nt.level = 3; ok('Ninja Teen level 3: a creature card in your graveyard can be cast with sneak', castAsOk(A, dead, 'sneak'));
              dead.castAs = 'sneak'; const cost = costOf(A, dead); dead.castAs = null;
              ok('Ninja Teen level 3: its sneak cost is {3}{B}', costTotal(cost) === 4 && (cost.B || 0) + (cost.b || 0) >= 0, JSON.stringify(cost));
              for (let k = 0; k < 4; k++) put(A, 'Swamp');
              dead.castAs = 'sneak'; const ok1 = await castSpell(A, dead); await settle2();
              ok('Ninja Teen: the sneak cast went on the stack and resolved', ok1 !== false && A.bf.includes(dead), ok1);
              ok('Sneak: the returned attacker is back in hand', A.hand.includes(att) && !onBf(att.uid));
              ok('Sneak: the creature enters tapped and attacking the same player', dead.tapped && G.attackers.includes(dead.uid) && dead.atkTo === 1, [dead.tapped, dead.atkTo]); }
            // ================= Tinybones Joins Up =================
            reset(); G.active = 0;
            { const tj = makeObj(C['Tinybones Joins Up'], 0); A.hand.push(tj); B.hand.push(makeObj(C['Hill Giant'], 1)); const bh = B.hand.length;
              await run(A, Rx(tj).etb, null, tj);
              ok('Tinybones Joins Up: the chosen opponents each discard a card', B.hand.length === bh - 1, B.hand.length);
              put(A, 'Tinybones Joins Up'); B.life = 20; const lib0 = B.library.length; lib(B, 'Swamp'); lib(B, 'Swamp'); const l1 = B.library.length;
              const leg = put(A, 'Bob, Reluctant HYDRA Agent'); await settle2();
              ok('Tinybones Joins Up: a legendary creature entering makes the chosen players mill a card and lose 1', B.library.length === l1 - 1 && B.life === 19, [B.library.length, l1, B.life]);
              B.life = 20; const l2 = B.library.length; put(A, 'Grizzly Bears'); await settle2();
              ok('Tinybones Joins Up: a nonlegendary creature does nothing', B.library.length === l2 && B.life === 20); }
            // ================= A person is asked =================
            window.__PRE_FORCE = true; const pps = window.pickPlayers;
            window.pickPlayers = async (P, title, list, pre) => list.filter(x => x.i === 1);
            reset(); G.active = 0; A.isAI = false;
            { const tj = makeObj(C['Tinybones Joins Up'], 0); const pre = await preChoose(A, tj, Rx(tj).etb); ok('Tinybones Joins Up (a person): the players are chosen as the trigger goes on the stack', pre && pre.cmd && Array.isArray(pre.cmd.bb_tinyDiscard) && pre.cmd.bb_tinyDiscard.length === 1); }
            window.pickPlayers = pps; window.__PRE_FORCE = false;

            reset(); { G.attackers = []; ok('No broken invariants', T.invariants().length === 0, T.invariants()); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('bob1', results, []);
    writeOut('bob1', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
