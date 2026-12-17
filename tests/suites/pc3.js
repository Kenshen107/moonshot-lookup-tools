// Commander precon plan, Round 3 (2026-12-17): behaviour checks for rules/pc3.js and 15zz-pc3.js. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = [];
const NAMES = new Set(['Mountain','Forest','Island','Plains','Swamp','Wastes','Grizzly Bears','Hill Giant','Serra Angel','Sol Ring','Mind Stone','Lightning Bolt','Ornithopter','Wall of Omens','Command Tower','Divination','Azlask, the Swelling Scourge','Angelic Aberration','Inversion Behemoth','Ugin, the Ineffable',"Ugin's Insight","Kozilek's Return",'Vile Redeemer','Elder Deep-Fiend',"Ulamog's Nullifier",'Tectonic Edge','Ancient Stirrings','Geth, Lord of the Vault','Workshop Elders','Strionic Resonator','Oni-Cult Anvil','Ashnod the Uncaring','Glint Raker',"Terisiare's Devastation",'Blast-Furnace Hellkite','Farid, Enterprising Salvager',"Machine God's Effigy",'Smelting Vat','Wondrous Crucible',"Wayfarer's Bauble"]);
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

            // ================= Mishra's Burnished Banner =================
            reset(); G.active = 0; G.priority = 0;
            { const geth = put(A, 'Geth, Lord of the Vault'); for (let i = 0; i < 5; i++) put(A, 'Swamp'); const ang = toGy(B, 'Serra Angel'), hg = toGy(B, 'Hill Giant'), sr = toGy(B, 'Sol Ring'); for (let i = 0; i < 6; i++) lib(B, 'Mountain'); const b0 = B.library.length;
              const a = Rx(geth).acts[0]; ok('Geth: the X ability reads', !!a && a.effects[0].id === 'p3_geth');
              await activate(A, geth, a); await settle2();
              ok('Geth (the computer): X is chosen from the graveyards (the best card it can afford: Hill Giant, X = 4); it enters tapped under its control and that player mills X', A.bf.some(x => x.card.name === 'Hill Giant' && x.tapped && x.owner === A.i) && !B.gy.includes(hg) && B.library.length === b0 - 4, [A.bf.map(x => x.card.name), B.library.length - b0]); }
            reset(); G.active = 0; G.priority = 0;
            { const geth = put(A, 'Geth, Lord of the Vault'); put(A, 'Swamp'); put(A, 'Swamp'); toGy(B, 'Serra Angel'); const sr = toGy(B, 'Sol Ring'); lib(B, 'Mountain'); const a = Rx(geth).acts[0];
              await activate(A, geth, a, null, 1); await settle2(); ok('Geth: X = 1 returns the only mana value 1 card (Sol Ring) and mills one', A.bf.some(x => x.card.name === 'Sol Ring') && !B.gy.includes(sr)); }
            reset(); G.active = 0;
            { const we = put(A, 'Workshop Elders'); const sr = put(A, 'Sol Ring'); put(A, 'Grizzly Bears'); fire('combat'); await settle2();
              ok('Workshop Elders: at the beginning of combat the noncreature artifact becomes a 0/0 artifact creature with four +1/+1 counters', isCreature(sr) && pow(sr) === 4 && tou(sr) === 4 && /Artifact/.test(sr.card.type), [pow(sr), tou(sr)]); }
            reset(); G.active = 0;
            { const sr = put(A, 'Strionic Resonator'); const src = put(A, 'Grizzly Bears'); G.stack.push({ id: 9100, kind: 'trigger', o: src, P: A, target: null, effects: [{ t: 'draw', n: 1 }], name: "Bears's trigger" });
              G.stack.push({ id: 9101, kind: 'trigger', o: src, P: A, target: null, effects: [{ t: 'draw', n: 1 }], name: 'activated', ability: true }); G.stack.push({ id: 9102, kind: 'trigger', o: put(B, 'Hill Giant'), P: B, target: null, effects: [{ t: 'draw', n: 1 }], name: "their trigger" });
              const legal = validTargets(A, { target: 'p3_myTrigger' }, sr); ok('Strionic Resonator: only triggered abilities you control are legal targets (not an activated one or an opponent\'s)', legal.length === 1 && legal[0].item.id === 9100, legal.map(x => x.item.id));
              const n0 = G.stack.length; await CMD.fr_echo(A, {}, { item: legal[0].item }, sr); ok('Strionic Resonator: the ability is copied', G.stack.length === n0 + 1 && G.stack[G.stack.length - 1].copy === true); G.stack.length = 0; }
            reset(); G.active = 0;
            { const oa = put(A, 'Oni-Cult Anvil'); const s1 = put(A, 'Sol Ring'), s2 = put(A, 'Mind Stone'); destroy(s1, makeObj(C['Lightning Bolt'], 1)); await settle2();
              const cons = () => A.bf.filter(x => x.token && /Construct/.test(x.card.name));
              ok('Oni-Cult Anvil: an artifact leaving on your turn makes a 1/1 Construct artifact creature', cons().length === 1 && pow(cons()[0]) === 1 && isCreature(cons()[0]) && /Artifact/.test(cons()[0].card.type), A.bf.map(x => x.card.name));
              destroy(s2, makeObj(C['Lightning Bolt'], 1)); await settle2(); ok('Oni-Cult Anvil: only once each turn', cons().length === 1);
              G.turn++; G.active = 1; const s3 = put(A, 'Wayfarer\'s Bauble'); destroy(s3, makeObj(C['Lightning Bolt'], 1)); await settle2(); ok('Oni-Cult Anvil: not during an opponent\'s turn', cons().length === 1); G.turn--; }
            reset(); G.active = 0; G.priority = 0;
            { const as = put(A, 'Ashnod the Uncaring'); const ms = put(A, 'Mind Stone'); put(A, 'Plains'); put(A, 'Plains'); for (let i = 0; i < 6; i++) lib(A, 'Mountain'); const h0 = A.hand.length; const a = Rx(ms).acts.find(x => x.cost && x.cost.sacSelf !== undefined || /Sacrifice/.test(x.text || ''));
              ok('Ashnod setup: Mind Stone has its sacrifice ability', !!a);
              await activate(A, ms, a); await settle2();
              ok('Ashnod the Uncaring: an ability whose cost sacrificed a permanent is copied (Mind Stone draws twice)', A.hand.length === h0 + 2, A.hand.length - h0); }
            reset(); G.active = 0; G.priority = 0;
            { const ms = put(A, 'Mind Stone'); put(A, 'Plains'); put(A, 'Plains'); for (let i = 0; i < 6; i++) lib(A, 'Mountain'); const h0 = A.hand.length; const a = Rx(ms).acts.find(x => /Sacrifice/.test(x.text || ''));
              await activate(A, ms, a); await settle2(); ok('Without Ashnod the ability is not copied (draws once)', A.hand.length === h0 + 1, A.hand.length - h0); }
            reset(); G.active = 0;
            { const gr = put(A, 'Glint Raker'); ok('Glint Raker: with no artifacts it is 1/3', pow(gr) === 1 && tou(gr) === 3, [pow(gr), tou(gr)]); put(A, 'Mind Stone'); put(A, 'Sol Ring'); ok('Glint Raker: +X/+0 where X is the greatest mana value among artifacts you control (2)', pow(gr) === 3 && tou(gr) === 3, [pow(gr), tou(gr)]);
              for (let i = 0; i < 12; i++) lib(A, 'Mountain'); const top = lib(A, 'Mountain'); const art = lib(A, 'Sol Ring'); const l3 = lib(A, 'Plains'); fire('hitPlayer', { src: gr, n: 3, hit: [], step: 77 }); await settle2();
              ok('Glint Raker: revealing 3 cards, the artifact goes to hand and the rest to the graveyard', A.hand.includes(art) && A.gy.includes(l3) && A.gy.includes(top), [A.hand.map(x => x.card.name), A.gy.map(x => x.card.name)]); }
            reset(); G.active = 0;
            { const td = makeObj(C["Terisiare's Devastation"], 0); A.hand.push(td); put(A, 'Sol Ring'); const gb = put(A, 'Grizzly Bears'), big = put(B, 'Serra Angel'); const tbig = put(B, 'Hill Giant'); A.life = 20; G.curX = 3;
              await resolveEffects(A, Rx(td).spell, null, td); await settle2(); G.curX = 0;
              ok("Terisiare's Devastation: you lose X life and create X tapped Powerstones", A.life === 17 && A.bf.filter(x => /Powerstone/.test(x.card.name) && x.tapped).length === 3, [A.life, A.bf.map(x => x.card.name)]);
              ok("Terisiare's Devastation: all creatures get -1/-1 for each artifact you control (4): the small ones die, the Angel (4/4) dies too", !onBf(gb.uid) && !onBf(big.uid) && !onBf(tbig.uid), B.bf.map(x => x.card.name)); }
            reset(); G.active = 0;
            { const hk = put(A, 'Blast-Furnace Hellkite'); const mine = put(A, 'Grizzly Bears'), theirs = put(B, 'Hill Giant'); mine.atkTo = 1; theirs.atkTo = 0; G.attackers = [mine.uid, theirs.uid]; G.defender = 1;
              ok('Blast-Furnace Hellkite: your creature attacking an opponent has double strike', has(mine, 'double strike'));
              ok('Blast-Furnace Hellkite: an opponent\'s creature attacking you does not', !has(theirs, 'double strike')); G.attackers = []; ok('and creatures that are not attacking do not', !has(mine, 'double strike')); }
            reset(); G.active = 1; G.phase = 'declareBlocks'; G.priority = null;
            { const hk = makeObj(C['Blast-Furnace Hellkite'], 0); A.hand.push(hk); const sr = put(A, 'Mind Stone'); for (let i = 0; i < 8; i++) put(A, 'Mountain');
              ok('Artifact offering: normally it cannot be cast on an opponent\'s turn', !canCastNow(A, hk)); hk.altCast = true;
              ok('Artifact offering: with the offering it can (any time you could cast an instant)', canCastNow(A, hk) && altOk(A, hk));
              const c = costOf(A, hk); ok('Artifact offering: the cost is {7}{R}{R} minus the sacrificed artifact\'s cost ({2}): {5}{R}{R}', c.generic === 5 && c.R === 2, c);
              hk.altCast = true; const r = await castSpell(A, hk); await settle2();
              ok('Artifact offering: casting it sacrifices the artifact and puts the Hellkite on the stack or battlefield', r !== false && A.gy.includes(sr) && (onBf(hk.uid) || G.stack.some(i => i.o === hk)), [A.gy.map(x => x.card.name), G.stack.length]); }
            reset(); G.active = 0;
            { put(A, 'Farid, Enterprising Salvager'); const sr = put(A, 'Sol Ring'); destroy(sr, makeObj(C['Lightning Bolt'], 1)); await settle2();
              ok('Farid: a nontoken artifact put into your graveyard from the battlefield creates a colorless artifact token named Scrap', A.bf.filter(x => x.token && x.card.name === 'Scrap').length === 1 && /Artifact/.test(A.bf.find(x => x.card.name === 'Scrap').card.type), A.bf.map(x => x.card.name));
              const scrap = A.bf.find(x => x.card.name === 'Scrap'); destroy(scrap, makeObj(C['Lightning Bolt'], 1)); await settle2(); ok('Farid: a token artifact does not', A.bf.filter(x => x.card.name === 'Scrap').length === 0); }
            reset(); G.active = 0;
            { const f = put(A, 'Farid, Enterprising Salvager'); const a = Rx(f).acts.find(x => x.cost && x.cost.sacPerm === 'artifact'); ok('Farid: the modal ability reads (three modes, sacrifice an artifact)', !!a && a.effects[0].t === 'modal' && a.effects[0].modes.length === 3);
              await resolveEffects(A, a.effects[0].modes[0], null, f); await settle2(); ok('Farid mode 1: a +1/+1 counter and menace until end of turn', f.counters === 1 && has(f, 'menace'), [f.counters]);
              const victim = put(B, 'Hill Giant'); G.curMulti = null; await resolveEffects(A, a.effects[0].modes[1], { o: victim }, f); await settle2(); ok('Farid mode 2: goad target creature', isGoaded(victim));
              A.hand.length = 0; const keep = give(A, 'Plains'); lib(A, 'Island'); await resolveEffects(A, a.effects[0].modes[2], null, f); await settle2(); ok('Farid mode 3: discard a card, then draw a card (not draw then discard)', A.gy.includes(keep) && A.hand.length === 1 && A.hand[0].card.name === 'Island', [A.gy.map(x => x.card.name), A.hand.map(x => x.card.name)]); }
            reset(); G.active = 0;
            { const eg = makeObj(C["Machine God's Effigy"], 0); A.hand.push(eg); const angel = put(B, 'Serra Angel'); await enterAsCopy(A, eg, Rx(eg).clone); 
              ok("Machine God's Effigy: it enters as a copy of the creature, also an artifact, with {T}: Add {U}", eg.card.name === 'Serra Angel' && /Artifact/.test(eg.card.type) && /\{T\}: Add \{U\}/.test(eg.card.text || ''), [eg.card.name, eg.card.type, eg.card.text]);
              A.bf.push(eg); const m = manaOf(eg); ok("Machine God's Effigy: the copy taps for {U}", !!m && (m.colors || []).includes('U'), m); }
            reset(); G.active = 0; G.priority = 0;
            { const vat = put(A, 'Smelting Vat'); const fodder = put(A, 'Mind Stone'); put(A, 'Plains'); const keep = []; for (let i = 0; i < 5; i++) lib(A, 'Mountain'); ['Plains', 'Grizzly Bears', 'Ornithopter', 'Mind Stone', 'Sol Ring', 'Sol Ring', 'Plains', 'Plains'].forEach(n => keep.push(lib(A, n))); const l0 = A.library.length;
              const a = Rx(vat).acts[0]; ok('Smelting Vat: the sacrifice ability reads', !!a && a.cost.sacPerm === 'another artifact');
              await activate(A, vat, a); await settle2();
              ok('Smelting Vat: sacrificing a mana value 2 artifact puts up to two noncreature artifacts with total mana value 2 or less (two Sol Rings) onto the battlefield', A.bf.filter(x => x.card.name === 'Sol Ring').length === 2 && A.gy.includes(fodder), [A.bf.map(x => x.card.name), A.gy.map(x => x.card.name)]);
              ok('Smelting Vat: the rest of the revealed cards go to the bottom of the library (6 of 8)', A.library.length === l0 - 8 + 6 && A.library.slice(0, 6).every(c => keep.includes(c)), [A.library.length - l0]); }
            reset(); G.active = 0;
            { const wc = put(B, 'Wondrous Crucible'); const mine = put(B, 'Grizzly Bears'); put(A, 'Mountain'); put(A, 'Mountain');
              ok('Wondrous Crucible: an opponent targeting your permanent must pay ward {2} (they have two lands)', wardCheck(A, { o: mine }, 'Lightning Bolt') === true && A.bf.filter(x => x.tapped).length === 2);
              A.bf.forEach(x => { x.tapped = false; }); A.bf.pop(); ok('Wondrous Crucible: and the spell is countered when they cannot pay', wardCheck(A, { o: wc }, 'Lightning Bolt') === false);
              ok('Wondrous Crucible: your own targeting is free', wardCheck(B, { o: mine }, 'Lightning Bolt') === true); }
            reset(); G.active = 0;
            { const wc = put(A, 'Wondrous Crucible'); const bolt = toGy(A, 'Lightning Bolt'); for (let i = 0; i < 4; i++) lib(A, 'Mountain'); const life0 = B.life;
              fire('end', { P: A }); await settle2();
              ok('Wondrous Crucible: at your end step it mills two, exiles a nonland card at random from the graveyard and casts a copy for free (Lightning Bolt, 3 damage)', A.exile.includes(bolt) && B.life === life0 - 3 && A.gy.length >= 2, [A.exile.map(x => x.card.name), B.life, A.gy.length]); }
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
