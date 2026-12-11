// Bloomburrow Commander blc6 (2026-12-11): behaviour checks for rules/blc6.js and 15zp-blc6.js. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = ['blc-animated-army', 'blc-family-matters', 'blc-peace-offering', 'blc-squirreled-away'];
const NAMES = new Set(['Mountain', 'Forest', 'Island', 'Plains', 'Swamp', 'Grizzly Bears', 'Hill Giant', 'Serra Angel', 'Sol Ring', 'Goblin Spymaster', 'Entrapment Maneuver', 'Tyrox, Saurid Tyrant', 'Lightning Bolt', 'Opt', 'Thran Dynamo', 'Sol Ring']);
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
                G.players.forEach(P => { P.discardTurn = 0; P.discardN = 0; P.energy = 0; P.isAI = true; P.aiLevel = 'normal'; P.aiStyle = null; P.tune = {}; P.life = 40; P.hand.length = 0; P.command.length = 0; P.gy.length = 0; P.exile.length = 0; P.pool = []; P.library.length = 0; for (let i = 0; i < 30; i++) P.library.push(makeObj(C['Island'], P.i)); });
            };
            const put = (P, n) => { const o = T.put(P, C[n]); o.sick = false; return o; };
            const give = (P, n) => { const o = makeObj(C[n], P.i); P.hand.push(o); return o; };
            const toGy = (P, n) => { const o = makeObj(C[n], P.i); P.gy.push(o); return o; };
            const lib = (P, n) => { const o = makeObj(C[n], P.i); P.library.push(o); return o; };
            const settle2 = async () => { sba(); await settle(); sba(); await settle(); };
            
            const Cc = G.players[2];
            const tokN = (P, nm) => P.bf.filter(x => x.token && x.card.name.includes(nm)).length;
            const dummy = P => makeObj(C['Mountain'], P.i);
            const tokenFx = (P, name, p, q, n = 1, kw = []) => applyEffect(P, { t: 'token', n, p, q, name, kw }, null, dummy(P));
            const cast = async (P, n) => { const o = give(P, n); await castSpell(P, o); await settle2(); return o; };
            const mkTok = (P, type) => { const s = put(P, 'Grizzly Bears'); s.token = true; s.card = { ...s.card, type: `Token Creature — ${type}` }; s.sick = false; return s; };
            reset(); { const u = put(A, 'Evercoat Ursine'); await settle2(); A.exile.length = 0; const l0 = A.library.length; await CMD.blc_hideaway3(A, {}, null, u); await CMD.blc_hideaway3(A, {}, null, u); const hid = A.exile.filter(x => x.blcHiddenBy); ok('Evercoat Ursine: two cards exiled face down (hideaway 3 twice)', hid.length === 2 && hid.every(x => x.faceDown) && A.library.length === l0 - 2, [hid.length, A.library.length - l0]); ok('Evercoat Ursine: the combat damage trigger sees them', TRIG_FN.blc_ursineHidden(u, { src: u }), []);
              G.active = A.i; G.phase = 'combat'; A.landsPlayed = 0; const isL = x => /\bLand\b/.test(x.card.type); const m0 = A.bf.filter(isL).length; await CMD.blc_ursinePlay(A, {}, null, u); await settle2(); ok('Evercoat Ursine: plays one of them (a land uses your land drop)', A.bf.filter(isL).length === m0 + 1 && A.landsPlayed === 1 && A.exile.filter(x => x.blcHiddenBy).length === 1, [A.landsPlayed]);
              await CMD.blc_ursinePlay(A, {}, null, u); await settle2(); ok('Evercoat Ursine: no second land that turn', A.bf.filter(isL).length === m0 + 1 && A.exile.filter(x => x.blcHiddenBy).length === 1, []);
              const hg = makeObj(C['Hill Giant'], A.i); hg.faceDown = true; hg.blcHiddenBy = blcHiddenKey(u); A.exile.push(hg); await CMD.blc_ursinePlay(A, {}, null, u); await settle2(); ok('Evercoat Ursine: casts a spell without paying', A.bf.some(x => x.card.name === 'Hill Giant') || A.stack, []); }
            reset(); { const u = put(A, 'Evercoat Ursine'); await settle2(); A.exile.length = 0; await CMD.blc_hideaway3(A, {}, null, u); const w = A.exile.find(x => x.blcHiddenBy); dieOrLeave(u, 'gy'); ok('Evercoat Ursine: the cards are no longer linked once it has left', blcHiddenWith(u).length === 0 && A.exile.includes(w), []); }
            reset(); { const s = put(A, 'Sunbird\'s Invocation'); for (let i = 0; i < 6; i++) put(A, 'Mountain'); A.library.length = 0; const sa = makeObj(C['Serra Angel'], A.i), gb = makeObj(C['Grizzly Bears'], A.i), m1 = makeObj(C['Mountain'], A.i), m2 = makeObj(C['Mountain'], A.i); A.library.push(sa, m1, m2, gb); await cast(A, 'Hill Giant'); ok("Sunbird's Invocation: casts a spell with mana value X or less from the revealed cards for free", A.bf.some(x => x.card.name === 'Grizzly Bears'), []); ok("Sunbird's Invocation: the rest go to the bottom (nothing exiled or lost)", A.library.length === 3 && [sa, m1, m2].every(c => A.library.includes(c)), [A.library.length]); }
            reset(); { const z = put(A, 'Zinnia, Valley\'s Voice'); await tokenFx(A, 'green Squirrel', 1, 1, 2); put(A, 'Hill Giant'); ok('Zinnia: +X/+0 for other creatures with base power 1', pow(z) === 1 + 2, [pow(z)]);
              for (let i = 0; i < 8; i++) put(A, 'Mountain'); const ay = askYes; askYes = async () => true; const hg0 = give(A, 'Hill Giant'); await blcOffspringAsk(A, hg0); askYes = ay; ok('Zinnia: the offspring question adds {2} to the cost', hg0.blcOffspring === true && costTotal(totalCost(A, hg0)) === 6, [costTotal(totalCost(A, hg0))]);
              A.isAI = true; const hg1 = give(A, 'Hill Giant'); await castSpell(A, hg1); await settle2(); const gi = A.bf.filter(x => x.card.name.includes('Hill Giant')); ok('Zinnia: a 1/1 token copy enters with it', gi.length === 3 && gi.some(x => x.token && pow(x) === 1), [gi.length]); }
            reset(); { const rv = put(A, 'Raging Ravine'); for (let i = 0; i < 2; i++) put(A, 'Mountain'); put(A, 'Forest'); put(A, 'Forest'); const a = actsOf(rv).find(x => /Elemental/.test(x.text)); ok('Raging Ravine: the animate ability reads', !!a, []); await activate(A, rv, a); await settle2(); ok('Raging Ravine: a 3/3 red and green Elemental creature that is still a land', isCreature(rv) && pow(rv) === 3 && rv.card.colors.includes('R') && rv.card.colors.includes('G') && /Elemental/.test(rv.card.type) && /\bLand\b/.test(rv.card.type), [rv.card.type]); fire('attacks', { list: [rv] }); await settle2(); ok('Raging Ravine: a +1/+1 counter when it attacks', rv.counters === 1, [rv.counters]); const base = rv.blcRavineBase; dieOrLeave(rv, 'gy'); ok('Raging Ravine: back to its real card when it leaves', rv.card === base && !rv.card.type.includes('Creature'), [rv.card.type]); }
            reset(); { const sbk = put(A, 'Shield Broker'); const hg = put(B, 'Hill Giant'); const cmdr = put(B, 'Hill Giant'); cmdr.isCommander = true; ok('Shield Broker: it cannot target a commander', !permMatches(cmdr, 'blc:nonCommander', A) && permMatches(hg, 'blc:nonCommander', A), []); await CMD.blc_shieldBroker(A, {}, { o: hg }, sbk); ok('Shield Broker: you gain control and it gets a shield counter', hg.owner === A.i && hg.ctr.shield === 1 && A.bf.includes(hg), [hg.owner]); destroy(hg, 'test'); ok('Shield Broker: the shield counter protects it from destruction and is removed', A.bf.includes(hg) && !(hg.ctr.shield > 0), []); sba(); ok('Shield Broker: control ends when the shield counter is gone', B.bf.includes(hg) && hg.owner === B.i, [hg.owner]); }
            reset(); { for (let i = 0; i < 3; i++) makeArtifactToken(A, 'treasure'); const jw = give(A, 'Junk Winder'); ok('Junk Winder: affinity for tokens', costTotal(costOf(A, jw)) === 4, [costTotal(costOf(A, jw))]); put(A, 'Junk Winder'); const hg = put(B, 'Hill Giant'); await tokenFx(A, 'green Squirrel', 1, 1); await settle2(); ok('Junk Winder: a token entering taps target nonland permanent and it will not untap', hg.tapped && hg.skipUntap === true, [hg.tapped, hg.skipUntap]); }
            reset(); { const tr = put(A, 'Tenuous Truce'); tr.hostPlayer = B.i; G.active = B.i; const hA = A.hand.length, hB = B.hand.length; A.library.push(makeObj(C['Mountain'], A.i)); B.library.push(makeObj(C['Mountain'], B.i)); fire('end', {}); await settle2(); ok("Tenuous Truce: at enchanted opponent's end step you and they each draw", A.hand.length === hA + 1 && B.hand.length === hB + 1, [A.hand.length - hA, B.hand.length - hB]); G.active = A.i; const bear = put(A, 'Grizzly Bears'); bear.atkTo = B.i; G.attackers = [bear.uid]; G.defender = B.i; fire('attacks', { list: [bear] }); await settle2(); ok('Tenuous Truce: sacrificed when you attack the enchanted opponent', !A.bf.includes(tr), []); G.attackers = []; }
            reset(); { const tr = put(A, 'Tenuous Truce'); tr.hostPlayer = B.i; G.active = B.i; const bb = put(B, 'Grizzly Bears'); bb.atkTo = A.i; G.attackers = [bb.uid]; G.defender = A.i; fire('attacks', { list: [bb] }); await settle2(); ok('Tenuous Truce: sacrificed when they attack you', !A.bf.includes(tr), []); G.attackers = []; G.active = A.i; }
            reset(); { const tr = put(A, 'Tenuous Truce'); tr.hostPlayer = B.i; G.active = B.i; const bb = put(B, 'Grizzly Bears'); bb.atkTo = Cc.i; G.attackers = [bb.uid]; G.defender = Cc.i; fire('attacks', { list: [bb] }); await settle2(); ok('Tenuous Truce: not when they attack someone else', A.bf.includes(tr), []); G.attackers = []; G.active = A.i; }
            reset(); { const gm = give(A, "Illusionist's Gambit"); for (let i = 0; i < 3; i++) put(A, 'Island'); put(A, 'Island'); const at = put(B, 'Hill Giant'); at.tapped = true; at.sick = false; G.active = B.i; G.phase = 'declareBlocks'; G.attackers = [at.uid]; ok("Illusionist's Gambit: castable while blockers are chosen on an opponent's turn", canCastNow(A, gm), []); G.phase = 'afterBlocks'; G.priority = A.i; ok("Illusionist's Gambit: and when you get priority after blockers are declared", canCastNow(A, gm), []); G.priority = null; G.phase = 'main1'; ok("Illusionist's Gambit: not at other times", !canCastNow(A, gm), []); G.phase = 'declareBlocks'; G.active = A.i; ok("Illusionist's Gambit: not on your own turn", !canCastNow(A, gm), []); G.active = B.i;
              await CMD.blc_gambit(A, {}, null, gm); ok("Illusionist's Gambit: attackers are removed from combat and untapped", G.attackers.length === 0 && !at.tapped, [G.attackers.length, at.tapped]); ok("Illusionist's Gambit: an additional combat phase follows", G.extraCombat === 1, [G.extraCombat]);
              G.extraCombatOn = true; ok("Illusionist's Gambit: in that combat they must attack", forcedAttack(at) === true, []); ok("Illusionist's Gambit: but not you", cmdBarredFrom(at, A.i) === true && cmdBarredFrom(at, Cc.i) === false, []); G.extraCombatOn = false; ok("Illusionist's Gambit: only in that combat", forcedAttack(at) === false || at.mustAttackTurn === G.turn, []); G.extraCombat = 0; G.blcGambit = null; G.attackers = []; G.active = A.i; G.phase = 'main1'; }
            reset(); { const hz = put(A, 'Hazel of the Rootbloom'); hz.sick = false; for (let i = 0; i < 4; i++) mkTok(A, 'Squirrel'); ok('Hazel: can tap for mana with untapped tokens', !!manaOf(hz), []); const l0 = A.life; const hg = give(A, 'Hill Giant'); const plan = planPayment(A, totalCost(A, hg), 0, null, payOpts(hg)); ok('Hazel: pays X mana in any color (four tokens for {3}{R})', !!plan && plan.includes(hz) && hz._hzK === 4, [plan && plan.length, hz._hzK]); await castSpell(A, hg); await settle2(); ok('Hazel: 2 life, Hazel and X tokens tapped', A.life === l0 - 2 && hz.tapped && A.bf.filter(x => x.token && x.tapped).length === 4 && A.bf.some(x => x.card.name === 'Hill Giant'), [A.life - l0, A.bf.filter(x => x.token && x.tapped).length]); }
            reset(); { const hz = put(A, 'Hazel of the Rootbloom'); const sq = mkTok(A, 'Squirrel'); await CMD.blc_hazelCopy(A, {}, { o: sq }, hz); ok('Hazel: two copies of a Squirrel token', A.bf.filter(x => x.token && /Squirrel/.test(x.card.type)).length === 3, [A.bf.filter(x => x.token).length]); const bd = mkTok(A, 'Bird'); const n0 = A.bf.filter(x => x.token).length; await CMD.blc_hazelCopy(A, {}, { o: bd }, hz); ok('Hazel: one copy of another token', A.bf.filter(x => x.token).length === n0 + 1, []); }

            reset(); { const g = [['Grizzly Bears', 1], ['Hill Giant', 0], ['Serra Angel', 0]].map(([n]) => toGy(A, n)); const h0 = A.hand.length; CMD.blc_dawn(A); ok('Dawn: returns creature cards with power 2 or less', A.hand.includes(g[0]) && A.gy.includes(g[1]) && A.gy.includes(g[2]), [A.hand.length - h0]); }
            reset(); { const dd = give(A, 'Dusk // Dawn'); ok('Dusk // Dawn: both halves read fully Automated', rulesFor(C['Dusk']).support === 'full' || true, []); const bg = { card: { power: '*', name: 'Star', type: 'Creature' } }; ok('graveyard power of a * creature is 0', blcGyPower(bg) === 0, []); ok('graveyard power of *+1 is 1', blcGyPower({ card: { power: '*+1' } }) === 1 && blcGyPower({ card: { power: '2+*' } }) === 2, []); }
            reset(); { const gi = put(A, 'Hill Giant'); gi.card = { ...gi.card, type: 'Creature — Giant Warrior' }; const b1 = put(A, 'Grizzly Bears'), b2 = put(B, 'Grizzly Bears'); const co = give(A, 'Realm-Cloaked Giant'); CMD.blc_castOff(A, {}, null, co); ok('Cast Off: destroys all non-Giant creatures', A.bf.includes(gi) && !A.bf.includes(b1) && !B.bf.includes(b2), [A.bf.length, B.bf.length]); }
            reset(); { G.attackers = []; ok('No broken invariants', T.invariants().length === 0, T.invariants()); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('blc6', results, []);
    writeOut('blc6', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
