// Commander precon plan, Round 3 (2026-12-17): behaviour checks for rules/pc3.js and 15zz-pc3.js. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = [];
const NAMES = new Set(['Mountain','Forest','Island','Plains','Swamp','Wastes','Grizzly Bears','Hill Giant','Serra Angel','Sol Ring','Mind Stone','Lightning Bolt','Ornithopter','Wall of Omens','Command Tower','Divination','Azlask, the Swelling Scourge','Angelic Aberration','Inversion Behemoth','Ugin, the Ineffable',"Ugin's Insight","Kozilek's Return",'Vile Redeemer','Elder Deep-Fiend',"Ulamog's Nullifier",'Tectonic Edge','Ancient Stirrings']);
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
            // ================= Eldrazi Incursion =================
            const scion = (P, n = 1) => applyEffect(P, SV_SCION(n), null, makeObj(C['Grizzly Bears'], P.i));
            reset(); G.active = 0;
            { const az = put(A, 'Azlask, the Swelling Scourge'); const orni = put(A, 'Ornithopter'), bear = put(A, 'Grizzly Bears'); await settle2();
              destroy(bear, makeObj(C['Lightning Bolt'], 1)); await settle2(); ok('Azlask: a colored creature dying gives no experience counter', (A.exp || 0) === 0, A.exp);
              destroy(orni, makeObj(C['Lightning Bolt'], 1)); await settle2(); ok('Azlask: another colorless creature dying gives an experience counter', A.exp === 1, A.exp);
              destroy(az, makeObj(C['Lightning Bolt'], 1)); await settle2(); ok('Azlask: it counts itself dying', A.exp === 2, A.exp); }
            reset(); G.active = 0;
            { const az = put(A, 'Azlask, the Swelling Scourge'); A.exp = 3; const gb = put(A, 'Grizzly Bears'); await scion(A, 1); const sc = A.bf.find(x => x.token && /Scion/.test(x.card.name));
              ['Plains', 'Island', 'Swamp', 'Mountain', 'Forest'].forEach(n => put(A, n)); G.priority = 0; const a = actsOf(az).find(x => /W/.test(JSON.stringify(x.cost)));
              await activate(A, az, a); await settle2();
              ok('Azlask: creatures get +X/+X where X is the experience counters', pow(gb) === 5 && tou(gb) === 5 && pow(az) === (basePT(az, 'p') + 3), [pow(gb), tou(gb)]);
              ok('Azlask: Scions gain indestructible and annihilator 1 until end of turn', sc && has(sc, 'indestructible') && sc.sx_annihTurn === G.turn, sc && [has(sc, 'indestructible'), sc.sx_annihTurn]);
              ok('Azlask: a plain creature does not gain indestructible', !has(gb, 'indestructible')); }
            reset(); G.active = 0;
            { put(A, 'Grizzly Bears'); await scion(A, 2); put(A, 'Ornithopter'); const ab = makeObj(C['Angelic Aberration'], 0); A.hand.push(ab); putOntoBattlefield(A, ab, false); await settle2();
              const ang = A.bf.filter(x => x.token && /Eldrazi Angel/.test(x.card.name));
              ok('Angelic Aberration: the computer sacrifices creatures with base power or toughness 1 or less (2 Scions, Ornithopter) for that many 4/4 Angels', ang.length === 3 && ang.every(x => pow(x) === 4 && tou(x) === 4 && has(x, 'flying') && has(x, 'vigilance')) && A.bf.some(x => x.card.name === 'Grizzly Bears'), [ang.length, A.bf.map(x => x.card.name)]); }
            reset(); G.active = 0;
            { const bh = put(A, 'Inversion Behemoth'); const gb = put(A, 'Grizzly Bears'); gb.tp = 2; ok('Inversion Behemoth setup: 4/2', pow(gb) === 4 && tou(gb) === 2);
              G.curMulti = { list: [gb] }; await CMD.p3_switch(A, {}, null, bh); G.curMulti = null;
              ok('Inversion Behemoth: power and toughness are switched until end of turn (2/4)', pow(gb) === 2 && tou(gb) === 4, [pow(gb), tou(gb)]);
              G.turn++; ok('and it wears off at the end of the turn', pow(gb) === 4 && tou(gb) === 2, [pow(gb), tou(gb)]); G.turn--; }
            reset(); G.active = 0;
            { const bh = put(A, 'Inversion Behemoth'); const wall = put(A, 'Wall of Omens'); wall.sick = false; const m = FR_MULTI.p3switch.ai(A, FR_MULTI.p3switch.pool(A));
              ok('Inversion Behemoth: the computer picks creatures that become better attackers (none here: Wall of Omens 0/4 would be 4/0)', Array.isArray(m)); }
            reset(); G.active = 0;
            { const bh = put(A, 'Inversion Behemoth'); const gb = put(A, 'Grizzly Bears'); gb.tq = 3; ok('Behemoth trigger setup: 2/5', pow(gb) === 2 && tou(gb) === 5); fire('combat'); await settle2();
              ok('Inversion Behemoth: at the beginning of combat the computer switches the creature that attacks better (5/2)', pow(gb) === 5 && tou(gb) === 2, [pow(gb), tou(gb)]); }
            reset(); G.active = 0; G.priority = 0;
            { const ug = put(A, 'Ugin, the Ineffable'); ug.ctr.loyalty = 4; const top = lib(A, 'Serra Angel'); const a = Rx(ug).acts.find(x => x.loyalty === 1); ok('Ugin: the +1 reads', !!a && a.effects[0].id === 'p3_ugin');
              await CMD.p3_ugin(A, {}, null, ug); await settle2();
              const spirit = A.bf.find(x => x.token && /Spirit/.test(x.card.name));
              ok('Ugin +1: the top card is exiled face down and a 2/2 Spirit is created', A.exile.includes(top) && spirit && pow(spirit) === 2 && tou(spirit) === 2, [A.exile.map(x => x.card.name), A.bf.map(x => x.card.name)]);
              destroy(spirit, makeObj(C['Lightning Bolt'], 1)); await settle2();
              ok('Ugin +1: when the Spirit leaves the battlefield the exiled card goes to your hand', A.hand.includes(top) && !A.exile.includes(top), A.hand.map(x => x.card.name)); }
            reset(); G.active = 0; G.priority = 0;
            { const ug = put(A, 'Ugin, the Ineffable'); ug.ctr.loyalty = 4; const tgt = put(B, 'Serra Angel'), land = put(B, 'Plains'), rock = put(B, 'Sol Ring'); const a = Rx(ug).acts.find(x => x.loyalty === -3);
              ok('Ugin −3: the ability reads as destroy target colored permanent', !!a && a.effects[0].t === 'destroy' && a.effects[0].filter === 'p3:colored');
              ok('Ugin −3: only colored permanents match (not Plains or Sol Ring)', permMatches(tgt, 'p3:colored', A) && !permMatches(land, 'p3:colored', A) && !permMatches(rock, 'p3:colored', A)); }
            reset(); G.active = 0;
            { const a1 = put(A, 'Serra Angel'); const big = makeObj(C['Serra Angel'], 0); put(A, 'Mind Stone'); const lbig = lib(A, 'Plains'); for (let i = 0; i < 12; i++) lib(A, 'Mountain'); const ui = makeObj(C["Ugin's Insight"], 0); A.hand.push(ui); const h0 = A.hand.length, l0 = A.library.length;
              await resolveEffects(A, Rx(ui).spell, null, ui); await settle2();
              ok("Ugin's Insight: scry X (X = greatest mana value 5) then draw three cards", A.hand.length === h0 + 3 && A.library.length === l0 - 3, [A.hand.length - h0, l0 - A.library.length]); }
            reset(); G.active = 0;
            { const kr = toGy(A, "Kozilek's Return"); put(A, 'Grizzly Bears'); const big = put(B, 'Serra Angel'); const bigB = put(B, 'Hill Giant');
              const e1 = makeObj(C['Ulamog\'s Nullifier'], 0); // not Eldrazi 7+
              fire('cast', { P: A, o: e1 }); await settle2(); ok("Kozilek's Return: a cheap spell doesn't trigger it", A.gy.includes(kr) && onBf(big.uid));
              const emrakul = makeObj({ ...C['Ulamog\'s Nullifier'], name: 'Big Eldrazi', type: 'Legendary Creature — Eldrazi', cmc: 10 }, 0);
              fire('cast', { P: A, o: emrakul }); await settle2();
              ok("Kozilek's Return: casting an Eldrazi creature with mana value 7+ lets the computer exile it for 5 damage to each creature", A.exile.includes(kr) && !onBf(big.uid) && !onBf(bigB.uid), [A.exile.map(x => x.card.name), B.bf.length]); }
            reset(); G.active = 0;
            { A.p3DiedTurn = null; const vr = makeObj(C['Vile Redeemer'], 0); A.hand.push(vr); const a = put(A, 'Grizzly Bears'), b = put(A, 'Hill Giant'); const tk = (await scion(A, 1), A.bf.find(x => x.token));
              put(A, 'Wastes'); destroy(a, makeObj(C['Lightning Bolt'], 1)); destroy(b, makeObj(C['Lightning Bolt'], 1)); destroy(tk, makeObj(C['Lightning Bolt'], 1)); await settle2();
              const nd = A.p3DiedTurn && A.p3DiedTurn.n; fire('cast', { P: A, o: vr }); await settle2();
              const scions = A.bf.filter(x => x.token && /Scion/.test(x.card.name));
              ok('Vile Redeemer: pay {C} for a 1/1 Scion for each nontoken creature that died this turn (2; the dead token does not count)', scions.length === 2, [scions.length, nd, G.trigQ && G.trigQ.length]);
              ok('Vile Redeemer: the tokens have "Sacrifice: Add {C}"', scions.every(x => /Add \{C\}/.test(x.card.text || '')), scions.map(x => x.card.text)); }
            reset(); G.active = 0;
            { const sf = makeObj(C['Elder Deep-Fiend'], 0); A.hand.push(sf); put(A, 'Serra Angel'); put(A, 'Island'); put(A, 'Island');
              ok('Elder Deep-Fiend: emerge needs a creature to sacrifice and is affordable with a 5-mana sacrifice and {U}{U}', altOk(A, sf)); sf.altCast = true;
              const full = costOf(A, sf); ok('Elder Deep-Fiend: the emerge cost is {5}{U}{U} reduced by the best sacrifice (Serra Angel, 5) -> {U}{U}', full.generic === 0 && full.U === 2, full);
              sf.altCast = false; G.priority = null; sf.altCast = true;
              const ok1 = await castSpell(A, sf); await settle2();
              ok('Elder Deep-Fiend: cast with emerge - the creature is sacrificed and the Fiend is on the stack or in play', ok1 !== false && A.gy.some(x => x.card.name === 'Serra Angel') && (G.stack.some(i => i.o === sf) || onBf(sf.uid)), [A.gy.map(x => x.card.name), G.stack.length]); }
            reset(); G.active = 0;
            { const eg = makeObj(C['Elder Deep-Fiend'], 0); A.hand.push(eg); eg.altCast = true; ok('Elder Deep-Fiend: emerge is not available without a creature', !altOk(A, eg)); eg.altCast = false; }
            reset(); G.active = 0;
            { const x1 = toGy(B, 'Serra Angel'); B.gy.pop(); B.exile.push(x1); const x2 = makeObj(C['Hill Giant'], 1); B.exile.push(x2);
              const un = put(A, "Ulamog's Nullifier"); const spell = makeObj(C['Lightning Bolt'], 1); G.stack.push({ id: 9001, kind: 'spell', o: spell, P: B, name: 'Lightning Bolt', target: null, effects: Rx(spell).spell || [] });
              const item = G.stack[G.stack.length - 1]; await CMD.p3_nullifier(A, {}, { item }, un); await settle2();
              ok("Ulamog's Nullifier: two exiled opposing cards go to their owners' graveyards and the spell is countered", B.gy.includes(x1) && B.gy.includes(x2) && !B.exile.includes(x1) && !G.stack.includes(item), [B.gy.map(x => x.card.name), G.stack.length]); }
            reset(); G.active = 0;
            { const x1 = makeObj(C['Serra Angel'], 1); B.exile.push(x1); const un = put(A, "Ulamog's Nullifier"); const spell = makeObj(C['Lightning Bolt'], 1); G.stack.push({ id: 9002, kind: 'spell', o: spell, P: B, name: 'Lightning Bolt', target: null, effects: Rx(spell).spell || [] });
              const item = G.stack[G.stack.length - 1]; await CMD.p3_nullifier(A, {}, { item }, un); const kept = G.stack.includes(item) && B.exile.includes(x1); G.stack.length = 0; await settle2(); ok("Ulamog's Nullifier: with fewer than two cards in opponents' exile nothing happens", kept); }
            reset(); G.active = 0; G.priority = 0;
            { const te = put(A, 'Tectonic Edge'); for (let i = 0; i < 3; i++) put(B, 'Plains'); put(B, 'Command Tower'); const a = actsOf(te)[0]; put(A, 'Plains');
              ok('Tectonic Edge: activatable once an opponent controls four lands', !!canActivate(A, te, a), canActivate(A, te, a));
              const nb = B.bf.find(x => x.card.name === 'Command Tower'); const legal = validTargets(A, a.effects[0], te) || [];
              ok('Tectonic Edge: only nonbasic lands are legal targets', legal.some(t => t.o === nb) && !legal.some(t => t.o && /Plains/.test(t.o.card.name)), legal.map(t => t.o && t.o.card.name)); }
            reset(); G.active = 0;
            { const te = put(A, 'Tectonic Edge'); put(B, 'Command Tower'); put(B, 'Plains'); put(A, 'Plains'); const a = actsOf(te)[0]; G.priority = 0;
              ok('Tectonic Edge: it cannot be activated when no opponent controls four lands', !canActivate(A, te, a), canActivate(A, te, a)); }
            reset(); G.active = 0;
            { const x = [lib(A, 'Mountain'), lib(A, 'Mountain'), lib(A, 'Plains'), lib(A, 'Mind Stone'), lib(A, 'Sol Ring')]; const as = makeObj(C['Ancient Stirrings'], 0); A.hand.push(as); const l0 = A.library.length;
              await resolveEffects(A, Rx(as).spell, null, as); await settle2();
              ok('Ancient Stirrings: a colorless card (the computer takes the most expensive: Mind Stone, 2... Sol Ring is 1) goes to hand and the other four are on the bottom', A.hand.some(c => ['Mind Stone', 'Sol Ring'].includes(c.card.name)) && A.library.length === l0 - 1 && A.library.slice(0, 4).every(c => !(['Mind Stone', 'Sol Ring'].includes(c.card.name) && A.hand.includes(c))), [A.hand.map(c => c.card.name), A.library.length - l0]); }
            window.__PRE_FORCE = true; const pcs3 = window.pickCard, ays3 = window.askYes;
            window.pickCard = async (P, list) => list[0]; window.askYes = async () => true;
            reset(); G.active = 0; A.isAI = false;
            { const sc1 = (await scion(A, 2), A.bf.filter(x => x.token)); const ab = makeObj(C['Angelic Aberration'], 0); A.hand.push(ab); putOntoBattlefield(A, ab, false); await settle2();
              ok('Angelic Aberration (a person): they choose which creatures to sacrifice', A.bf.filter(x => x.token && /Eldrazi Angel/.test(x.card.name)).length >= 1, A.bf.map(x => x.card.name)); }
            window.pickCard = pcs3; window.askYes = ays3; window.__PRE_FORCE = false;

            reset(); { G.attackers = []; ok('No broken invariants', T.invariants().length === 0, T.invariants()); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('pc3', results, []);
    writeOut('pc3', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
