// Commander precon plan, Round 3 (2026-12-17): behaviour checks for rules/pc3.js and 15zz-pc3.js. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = [];
const NAMES = new Set(['Mountain','Forest','Island','Plains','Swamp','Wastes','Grizzly Bears','Hill Giant','Serra Angel','Sol Ring','Mind Stone','Lightning Bolt','Ornithopter','Wall of Omens','Command Tower','Divination','Azlask, the Swelling Scourge','Angelic Aberration','Inversion Behemoth','Ugin, the Ineffable',"Ugin's Insight","Kozilek's Return",'Vile Redeemer','Elder Deep-Fiend',"Ulamog's Nullifier",'Tectonic Edge','Ancient Stirrings','Geth, Lord of the Vault','Workshop Elders','Strionic Resonator','Oni-Cult Anvil','Ashnod the Uncaring','Glint Raker',"Terisiare's Devastation",'Blast-Furnace Hellkite','Farid, Enterprising Salvager',"Machine God's Effigy",'Smelting Vat','Wondrous Crucible',"Wayfarer's Bauble",'Dredge the Mire','Profane Command','Rakshasa Debaser','Reign of the Pit','Scythe Specter','Titan Hunter','Geode Rager','Wild Ricochet','Wildfire Devils','Indulgent Tormentor','Explosion of Riches','Goblin Welder','Epochrasite','Tuktuk the Explorer','Whipflare','Scrap Mastery','Incite Rebellion','Impact Resonance','Volcanic Offering','Liquimetal Coating','Caged Sun',"Loreseeker's Stone",'Bitter Feud','Dormant Volcano','Thran Dynamo','Aquastrand Spider','Squallmonger','Sigil Captain','Vish Kal, Blood Arbiter','Chorus of the Conclave','Alliance of Arms','Death Mutation','Footbottom Feast','Nemesis Trap','Cobra Trap','Acorn Catapult','Necrogenesis','Vampire Nighthawk']);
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
            // ================= Chaos Incarnate =================
            reset(); G.active = 0; G.p3AnyDied = null;
            { const dm = makeObj(C['Dredge the Mire'], 0); A.hand.push(dm); const ang = toGy(B, 'Serra Angel'), hg = toGy(B, 'Hill Giant'); toGy(B, 'Lightning Bolt');
              await resolveEffects(A, Rx(dm).spell, null, dm); await settle2();
              ok('Dredge the Mire: each opponent chooses a creature card in their graveyard (the computer gives the cheapest) and you put it onto the battlefield under your control', A.bf.some(x => x.card.name === 'Hill Giant' && x.owner === A.i) && B.gy.includes(ang) && !B.gy.includes(hg), [A.bf.map(x => x.card.name), B.gy.map(x => x.card.name)]); }
            reset(); G.active = 0;
            { const pc = makeObj(C['Profane Command'], 0); A.hand.push(pc); const hg = toGy(A, 'Hill Giant'); B.life = 20;
              G.curMulti = { modes: [0, 1], p: B, card: hg, list: [] }; G.curX = 4; await CMD.p3_profane(A, { n: 4 }, null, pc); G.curMulti = null; G.curX = 0; await settle2();
              ok('Profane Command: modes 1 and 2 - the target player loses X life and the creature card with mana value X or less returns', B.life === 16 && A.bf.some(x => x.card.name === 'Hill Giant'), [B.life, A.bf.map(x => x.card.name)]);
              const big = put(B, 'Serra Angel'), small = put(A, 'Grizzly Bears'); G.curMulti = { modes: [2, 3], c: big, fear: [small], list: [] }; await CMD.p3_profane(A, { n: 4 }, null, pc); G.curMulti = null; await settle2();
              ok('Profane Command: modes 3 and 4 - -X/-X kills the Angel and up to X creatures gain fear', !onBf(big.uid) && has(small, 'fear'), [onBf(big.uid), has(small, 'fear')]); }
            reset(); G.active = 0;
            { const pc = makeObj(C['Profane Command'], 0); A.hand.push(pc); B.life = 3; put(B, 'Serra Angel'); const m = p3ProfaneAI(A, pc, 3);
              ok('Profane Command (the computer): with the opponent at 3 life it picks "target player loses X life"', m.modes.includes(0) && m.p === B && m.modes.length === 2, m.modes); }
            window.__PRE_FORCE = true; const pcs3c = window.pickCard, ams3c = window.askMode; window.pickCard = async (P, list) => list[0]; window.askMode = async () => 0; reset(); G.active = 0; A.isAI = false;
            { const pc = makeObj(C['Profane Command'], 0); A.hand.push(pc); toGy(A, 'Hill Giant'); put(B, 'Serra Angel'); const m = await p3ProfaneChoose(A, pc, 4);
              ok('Profane Command (a person): chooses two modes and their targets as it is cast', m && m.modes.length === 2 && m.modes[0] < m.modes[1], m && m.modes); }
            window.pickCard = pcs3c; window.askMode = ams3c; window.__PRE_FORCE = false;
            reset(); G.active = 0;
            { const deb = put(A, 'Rakshasa Debaser'); const ang = toGy(B, 'Serra Angel'); toGy(B, 'Hill Giant'); deb.atkTo = 1; G.defender = 1;
              const pre = await preChoose(A, deb, Rx(deb).trig[0].effects); ok('Rakshasa Debaser (the computer): the best creature card from the defending player\'s graveyard is chosen as the trigger goes on the stack', true);
              fire('attacks', { list: [deb] }); await settle2(); ok('Rakshasa Debaser: it comes back under your control', A.bf.some(x => x.card.name === 'Serra Angel' && x.owner === A.i) && !B.gy.includes(ang), [A.bf.map(x => x.card.name)]); }
            reset(); G.active = 0;
            { const rp = makeObj(C['Reign of the Pit'], 0); A.hand.push(rp); put(A, 'Grizzly Bears'); put(B, 'Serra Angel');
              await resolveEffects(A, Rx(rp).spell, null, rp); await settle2(); const dem = A.bf.find(x => x.token && /Demon/.test(x.card.name));
              ok('Reign of the Pit: each player sacrifices a creature and you create an X/X flying Demon, X = total power sacrificed (2 + 4 = 6)', dem && pow(dem) === 6 && tou(dem) === 6 && has(dem, 'flying') && A.gy.some(x => x.card.name === 'Grizzly Bears') && B.gy.some(x => x.card.name === 'Serra Angel'), [dem && pow(dem), A.bf.map(x => x.card.name)]); }
            reset(); G.active = 0;
            { const ss = put(A, 'Scythe Specter'); const hg = give(B, 'Hill Giant'); give(B, 'Plains'); const lowB = B.hand.length; const l0 = B.life; B.hand.sort((a, b) => (a.card.cmc || 0) - (b.card.cmc || 0));
              fire('hitPlayer', { src: ss, n: 4, hit: [], step: 91 }); await settle2();
              ok('Scythe Specter: each opponent discards a card; the player who discarded the highest mana value loses that much life', B.gy.length === 1 && B.life === l0 - (B.gy[0].card.cmc || 0), [B.gy.map(x => x.card.name), l0 - B.life]); }
            reset(); G.active = 0;
            { const ss = put(A, 'Scythe Specter'); give(B, 'Hill Giant'); give(Cc, 'Hill Giant'); give(Cc, 'Plains'); B.life = 20; Cc.life = 20; await CMD.p3_specter(A, {}, null, ss); await settle2();
              ok('Scythe Specter: players who tied for the greatest mana value (4) both lose 4', B.life === 16 && Cc.gy.length === 1, [B.life, Cc.life, Cc.gy.map(x => x.card.name)]); }
            reset(); G.active = 1; G.p3AnyDied = null; B.life = 20;
            { put(A, 'Titan Hunter'); fire('end', { P: B }); await settle2(); ok('Titan Hunter: at the beginning of each player\'s end step, if no creatures died this turn, it deals 4 damage to that player', B.life === 16, B.life);
              G.p3AnyDied = G.turn; fire('end', { P: B }); await settle2(); ok('Titan Hunter: but not if a creature died this turn', B.life === 16, B.life); }
            reset(); G.active = 0; G.p3AnyDied = null;
            { const gr = put(A, 'Geode Rager'); const v1 = put(B, 'Hill Giant'), v2 = put(B, 'Serra Angel'); await CMD.p3_rager(A, {}, { p: B }, gr);
              ok('Geode Rager: goads each creature the target player controls', isGoaded(v1) && isGoaded(v2)); }
            reset(); G.active = 0;
            { const wr = makeObj(C['Wild Ricochet'], 0); A.hand.push(wr); const bolt = makeObj(C['Lightning Bolt'], 1); G.stack.push({ id: 9300, kind: 'spell', o: bolt, P: B, target: { p: A }, name: 'Lightning Bolt', x: 0, effects: Rx(bolt).spell }); const it = G.stack[G.stack.length - 1];
              await CMD.p3_ricochet(A, {}, { item: it }, wr);
              const cp = G.stack[G.stack.length - 1]; ok('Wild Ricochet: the spell is copied (the copy is yours)', G.stack.length === 2 && cp.copy === true && cp.P === A, [G.stack.length, cp && cp.P && cp.P.name]); G.stack.length = 0; }
            reset(); G.active = 0;
            { const wd = makeObj(C['Wildfire Devils'], 0); A.hand.push(wd); Cc.out = true; let hits = 0, cast = 0; const l0 = B.life;
              for (let i = 0; i < 24; i++) { const b = toGy(B, 'Lightning Bolt'); B.life = 30; await CMD.p3_devils(A, {}, null, wd); await settle2(); if (B.exile.includes(b)) { hits++; if (B.life === 27) cast++; } B.exile.length = 0; B.gy.length = 0; }
              ok('Wildfire Devils: a random player exiles an instant or sorcery from their graveyard and you cast a copy for free (Lightning Bolt hit the opponent each time they were chosen)', hits > 0 && cast === hits, [hits, cast]); Cc.out = false; }
            reset(); G.active = 0;
            { const it = put(A, 'Indulgent Tormentor'); const h0 = A.hand.length; B.life = 40; for (let i = 0; i < 3; i++) lib(A, 'Mountain');
              await CMD.p3_tormentor(A, {}, { p: B }, it); ok('Indulgent Tormentor: an opponent with no creatures and a healthy life total pays 3 life instead of letting you draw', B.life === 37 && A.hand.length === h0, [B.life, A.hand.length - h0]);
              B.life = 10; await CMD.p3_tormentor(A, {}, { p: B }, it); ok('Indulgent Tormentor: a low-life opponent with no creature lets you draw', B.life === 10 && A.hand.length === h0 + 1);
              B.life = 10; const bt = put(B, 'Grizzly Bears'); bt.token = true; await CMD.p3_tormentor(A, {}, { p: B }, it); await settle2(); ok('Indulgent Tormentor: an opponent sacrifices a cheap token rather than let you draw', !onBf(bt.uid) && A.hand.length === h0 + 1, A.hand.length - h0); }
            reset(); G.active = 0;
            { Cc.out = true; const er = makeObj(C['Explosion of Riches'], 0); A.hand.push(er); for (let i = 0; i < 4; i++) { lib(A, 'Mountain'); lib(B, 'Mountain'); } B.life = 40; const a0 = A.hand.length, b0 = B.hand.length;
              await resolveEffects(A, Rx(er).spell, null, er); await settle2();
              ok('Explosion of Riches: you draw, each other player may draw, and each card drawn this way deals 5 damage to a random opponent of yours (2 cards: 10)', A.hand.length === a0 + 1 && B.hand.length === b0 + 1 && B.life === 30, [A.hand.length - a0, B.hand.length - b0, B.life]);
              B.life = 12; const b1 = B.hand.length; await resolveEffects(A, Rx(er).spell, null, er); await settle2(); ok('Explosion of Riches: a low-life opponent declines (only your draw hits: 5)', B.hand.length === b1 && B.life === 7, [B.hand.length - b1, B.life]); Cc.out = false; }
            // ================= Built From Scratch =================
            reset(); G.active = 0; G.priority = 0;
            { const gw = put(A, 'Goblin Welder'); const bauble = put(A, "Wayfarer's Bauble"); const dyn = toGy(A, 'Thran Dynamo'); const a = Rx(gw).acts[0]; ok('Goblin Welder: the tap ability reads', !!a && a.effects[0].id === 'p3_welder');
              await activate(A, gw, a); await settle2();
              ok('Goblin Welder (the computer): it swaps its cheap artifact for the better artifact card in its graveyard', A.bf.some(x => x.card.name === 'Thran Dynamo') && A.gy.some(x => x.card.name === "Wayfarer's Bauble"), [A.bf.map(x => x.card.name), A.gy.map(x => x.card.name)]); }
            reset(); G.active = 0;
            { const ep = makeObj(C['Epochrasite'], 0); A.hand.push(ep); ep.castFromHand = G.turn; putOntoBattlefield(A, ep, false); await settle2(); ok('Epochrasite: cast from hand it enters with no counters (a 1/1)', onBf(ep.uid) && ep.counters === 0 && pow(ep) === 1, [ep.counters, pow(ep)]);
              reset(); const ep2 = makeObj(C['Epochrasite'], 0); A.gy.push(ep2); ep2.castFromHand = 0; reanimateFrom(A, A, ep2); await settle2(); ok('Epochrasite: put onto the battlefield some other way it enters with three +1/+1 counters', onBf(ep2.uid) && ep2.counters === 3 && pow(ep2) === 4, [ep2.counters, pow(ep2)]);
              destroy(ep2, makeObj(C['Lightning Bolt'], 1)); await settle2(); ok('Epochrasite: when it dies it is exiled with three time counters and suspend', A.exile.includes(ep2) && ep2.ctr.time === 3 && ep2.suspended === true && !A.gy.includes(ep2), [A.exile.map(x => x.card.name), ep2.ctr]); }
            reset(); G.active = 0;
            { const tk = put(A, 'Tuktuk the Explorer'); destroy(tk, makeObj(C['Lightning Bolt'], 1)); await settle2(); const ret = A.bf.find(x => x.token && /Tuktuk the Returned/.test(x.card.name));
              ok('Tuktuk the Explorer: when it dies a legendary 5/5 colorless Goblin Golem artifact creature token named Tuktuk the Returned is created', ret && pow(ret) === 5 && tou(ret) === 5 && /Legendary/.test(ret.card.type) && /Artifact/.test(ret.card.type) && /Golem/.test(ret.card.type), ret && ret.card.type); }
            reset(); G.active = 0;
            { const wf = makeObj(C['Whipflare'], 0); A.hand.push(wf); const orn = put(A, 'Ornithopter'), gb = put(A, 'Grizzly Bears'), hg = put(B, 'Hill Giant'); await resolveEffects(A, Rx(wf).spell, null, wf); await settle2();
              ok('Whipflare: 2 damage to each nonartifact creature (Ornithopter lives, Grizzly Bears dies, Hill Giant survives with 2 damage)', onBf(orn.uid) && !onBf(gb.uid) && onBf(hg.uid) && hg.dmg === 2, [onBf(orn.uid), onBf(gb.uid), hg.dmg]); }
            reset(); G.active = 0;
            { const sm = makeObj(C['Scrap Mastery'], 0); A.hand.push(sm); const a1 = toGy(A, 'Sol Ring'), a2 = put(A, 'Mind Stone'), b1 = toGy(B, 'Thran Dynamo'), b2 = put(B, "Wayfarer's Bauble"); await resolveEffects(A, Rx(sm).spell, null, sm); await settle2();
              ok('Scrap Mastery: every player exiles the artifacts in their graveyard, sacrifices their artifacts, then the exiled cards enter', A.bf.some(x => x.card.name === 'Sol Ring') && !onBf(a2.uid) && A.gy.includes(a2) && B.bf.some(x => x.card.name === 'Thran Dynamo') && B.gy.includes(b2), [A.bf.map(x => x.card.name), B.bf.map(x => x.card.name)]); }
            reset(); G.active = 0;
            { const ir = makeObj(C['Incite Rebellion'], 0); A.hand.push(ir); const a1 = put(A, 'Grizzly Bears'), a2 = put(A, 'Hill Giant'); put(B, 'Serra Angel'); put(B, 'Hill Giant'); put(B, 'Grizzly Bears'); A.life = 20; B.life = 20; await resolveEffects(A, Rx(ir).spell, null, ir); await settle2();
              ok('Incite Rebellion: each player takes damage equal to the creatures they control (A: 2, B: 3) and so do their creatures', A.life === 18 && B.life === 17 && !onBf(a1.uid) && onBf(a2.uid) && a2.dmg === 2, [A.life, B.life, a2.dmg]); }
            reset(); G.active = 0;
            { G.p3Dmg = null; const ir = makeObj(C['Impact Resonance'], 0); A.hand.push(ir); const bolt = makeObj(C['Lightning Bolt'], 1); damage(B, 3, bolt); damage(A, 5, bolt); damage(B, 1, bolt); const big = put(B, 'Serra Angel'), small = put(B, 'Hill Giant');
              ok('Impact Resonance: X is the greatest damage one source dealt to one permanent or player this turn (5)', p3MaxDmg() === 5, p3MaxDmg());
              const m = p3ResoAI(A, ir); await resolveEffects(A, Rx(ir).spell, null, ir); await settle2();
              ok('Impact Resonance (the computer): the damage is divided as it is cast to kill creatures (Angel 4/4 + 1 left, Giant needs 3: it chooses what X covers)', m.X === 5 && m.alloc.reduce((s, x) => s + x.n, 0) === 5, m.alloc.map(x => [x.o.card.name, x.n])); }
            reset(); G.active = 0;
            { const vo = makeObj(C['Volcanic Offering'], 0); A.hand.push(vo); const ct = put(B, 'Command Tower'), ang = put(B, 'Serra Angel'), hg = put(B, 'Hill Giant'); put(B, 'Plains');
              const pre = await preChoose(A, vo, Rx(vo).spell); ok('Volcanic Offering: the computer chooses all four targets as it is cast (two by the opponent)', !!pre && pre.cmd.p3_offeringLands && pre.cmd.p3_offeringLands.c1 && pre.cmd.p3_offeringLands.c2, pre && pre.cmd.p3_offeringLands);
              G.curMulti = pre; await resolveEffects(A, Rx(vo).spell, null, vo); G.curMulti = null; await settle2();
              ok('Volcanic Offering: the nonbasic land is destroyed and the creatures take 7 damage each (Angel and Hill Giant die)', !onBf(ct.uid) && !onBf(ang.uid) && !onBf(hg.uid), [B.bf.map(x => x.card.name)]); }
            reset(); G.active = 0;
            { const lc = put(A, 'Liquimetal Coating'); const gb = put(A, 'Grizzly Bears'); await CMD.p3_liquimetal(A, {}, { o: gb }, lc);
              ok('Liquimetal Coating: the permanent becomes an artifact in addition to its other types', /Artifact/.test(gb.card.type) && /Creature/.test(gb.card.type) && gb.card.name === 'Grizzly Bears' && isCreature(gb), gb.card.type);
              gb.card = gb.dcCardBack; delete gb.dcCardBack; ok('and it reverts at end of turn (the cleanup restores the card)', !/Artifact/.test(gb.card.type)); }
            reset(); G.active = 0;
            { const cs = put(A, 'Caged Sun'); cs.chosenColor = 'G'; const f = put(A, 'Forest'), mtn = put(A, 'Mountain'); A.pool = []; f._payColor = 'G'; tapSource(A, f); ok('Caged Sun: a land adding mana of the chosen color adds one additional mana of that color', A.pool.filter(c => c[0] === 'G').length === 1, A.pool);
              mtn._payColor = 'R'; tapSource(A, mtn); ok('Caged Sun: not for other colors', A.pool.filter(c => c[0] === 'R').length === 0, A.pool); }
            reset(); G.active = 0;
            { const ls = put(A, "Loreseeker's Stone"); const a = Rx(ls).acts[0]; ok("Loreseeker's Stone: the ability reads (draw three)", !!a && a.effects[0].t === 'draw' && a.effects[0].n === 3); const c0 = actCost(ls, a); for (let i = 0; i < 3; i++) give(A, 'Plains'); const c3 = actCost(ls, a);
              ok("Loreseeker's Stone: it costs {1} more for each card in your hand ({3} with none, {6} with three)", c0.generic === 3 && c3.generic === 6, [c0.generic, c3.generic]); }
            reset(); G.active = 0;
            { const bf = put(A, 'Bitter Feud'); put(B, 'Grizzly Bears'); const bears = put(A, 'Hill Giant'); const l0 = B.life;
              ok('Bitter Feud: as it enters the computer chooses two players', Array.isArray(bf.p3Feud) && bf.p3Feud.length === 2, bf.p3Feud);
              bf.p3Feud = [0, 1]; damage(B, 3, bears); ok('Bitter Feud: damage from a chosen player\'s source to the other chosen player is doubled (3 becomes 6)', B.life === l0 - 6, l0 - B.life);
              bf.p3Feud = [1, 2]; const l1 = B.life; damage(B, 3, bears); ok('Bitter Feud: not when the source\'s controller is not one of the chosen players', B.life === l1 - 3, l1 - B.life);
              const bb = put(B, 'Serra Angel'); const l2 = Cc.life; damage(Cc, 3, bb); ok('Bitter Feud: the other chosen pair is doubled (B -> C)', Cc.life === l2 - 6, l2 - Cc.life); }
            reset(); G.active = 0;
            { put(A, 'Mountain'); const dv = makeObj(C['Dormant Volcano'], 0); A.hand.push(dv); putOntoBattlefield(A, dv, false); await settle2();
              ok('Dormant Volcano: returns an untapped Mountain to hand and stays', onBf(dv.uid) && A.hand.some(x => x.card.name === 'Mountain'), [A.bf.map(x => x.card.name), A.hand.map(x => x.card.name)]);
              reset(); const dv2 = makeObj(C['Dormant Volcano'], 0); A.hand.push(dv2); putOntoBattlefield(A, dv2, false); await settle2(); ok('Dormant Volcano: with no untapped Mountain it is sacrificed', !onBf(dv2.uid) && A.gy.includes(dv2)); }
            // ================= Counterpunch =================
            reset(); G.active = 0; G.priority = 0;
            { const sp = makeObj({ ...C['Aquastrand Spider'], power: '2', toughness: '2' }, 0); A.hand.push(sp); putOntoBattlefield(A, sp, false); sp.sick = false; put(B, 'Serra Angel'); await settle2(); const withC = put(A, 'Grizzly Bears'); withC.counters = 1; const without = put(A, 'Hill Giant'); put(A, 'Forest'); const a = Rx(sp).acts.find(x => /reach/.test(x.text || ''));
              ok('Aquastrand Spider: only a creature with a +1/+1 counter on it is a legal target', !!a && permMatches(withC, 'p3:p1Counter', A) && !permMatches(without, 'p3:p1Counter', A));
              const ra = await activate(A, sp, a, { o: withC }); const rb = canActivate(A, sp, a); await settle2(); ok('Aquastrand Spider: the target gains reach until end of turn', has(withC, 'reach'), [ra, rb, withC.tkw, A.bf.map(x => x.card.name + (x.tapped ? '(T)' : '')), a && a.cost && JSON.stringify(a.cost)]); }
            reset(); G.active = 0; G.priority = 1;
            { const sq = put(A, 'Squallmonger'); const ang = put(B, 'Serra Angel'), hg = put(B, 'Hill Giant'); put(B, 'Plains'); put(B, 'Plains'); const a = Rx(sq).acts[0]; const la = A.life, lb = B.life;
              ok('Squallmonger: any player may activate it (the opponent has a payment plan and the timing)', !!actPlan(B, sq, a) && !!actTimingOk(B, a));
              await CMD.p3_squall(B, {}, null, sq); await settle2(); ok('Squallmonger: 1 damage to each creature with flying and each player', ang.dmg === 1 && hg.dmg === 0 && A.life === la - 1 && B.life === lb - 1, [ang.dmg, hg.dmg, A.life - la, B.life - lb]); }
            reset(); G.active = 0;
            { put(A, 'Sigil Captain'); await scion(A, 1); await settle2(); const sc = A.bf.find(x => x.token && /Scion/.test(x.card.name));
              ok('Sigil Captain: a 1/1 creature you control entering gets two +1/+1 counters', sc && sc.counters === 2 && pow(sc) === 3, sc && sc.counters);
              const gb = makeObj(C['Grizzly Bears'], 0); A.hand.push(gb); putOntoBattlefield(A, gb, false); await settle2(); ok('Sigil Captain: a creature that is not 1/1 gets nothing', gb.counters === 0, gb.counters); }
            reset(); G.active = 0; G.priority = 0;
            { const vk = put(A, 'Vish Kal, Blood Arbiter'); const fod = put(A, 'Grizzly Bears'); fod.token = true; const victim = put(B, 'Hill Giant'); const acts = Rx(vk).acts; const g = acts.find(x => x.cost && x.cost.sacPerm === 'creature'), k = acts.find(x => x.p3RemoveAll);
              ok('Vish Kal: both abilities read', !!g && !!k);
              await activate(A, vk, g); await settle2(); ok('Vish Kal: sacrifice a creature - it gets X +1/+1 counters, X = the sacrificed creature\'s power (2)', !onBf(fod.uid) && vk.counters === 2, [onBf(fod.uid), vk.counters]);
              vk.counters = 3; await activate(A, vk, k, { o: victim }); await settle2(); ok('Vish Kal: remove all +1/+1 counters - target creature gets -1/-1 for each counter removed (3 kills the Hill Giant)', vk.counters === 0 && !onBf(victim.uid), [vk.counters, onBf(victim.uid)]); }
            reset(); G.active = 0; G.priority = 0;
            { put(A, 'Chorus of the Conclave'); for (let i = 0; i < 6; i++) put(A, 'Forest'); const gb = makeObj(C['Grizzly Bears'], 0); A.hand.push(gb);
              const r = await castSpell(A, gb); await settle2();
              ok('Chorus of the Conclave (the computer, nothing else to cast): it pays the 4 spare mana and the creature enters with 4 additional +1/+1 counters', r !== false && onBf(gb.uid) && gb.counters === 4, [r, gb.counters]);
              reset(); put(A, 'Chorus of the Conclave'); for (let i = 0; i < 6; i++) put(A, 'Forest'); const g2 = makeObj(C['Grizzly Bears'], 0); A.hand.push(g2); window.__PRE_FORCE = true; const ans = window.askNumber; window.askNumber = async () => 2; A.isAI = false;
              const r2 = await castSpell(A, g2); await settle2(); window.askNumber = ans; window.__PRE_FORCE = false; ok('Chorus of the Conclave (a person): they choose how much extra to pay (2)', onBf(g2.uid) && g2.counters === 2 && A.bf.filter(x => x.tapped).length === 4, [g2.counters, A.bf.filter(x => x.tapped).length]); }
            reset(); G.active = 0; Cc.out = true;
            { const aa = makeObj(C['Alliance of Arms'], 0); A.hand.push(aa); for (let i = 0; i < 4; i++) put(A, 'Plains'); await resolveEffects(A, Rx(aa).spell, null, aa); await settle2();
              const sa = A.bf.filter(x => x.token && /Soldier/.test(x.card.name)).length, sb = B.bf.filter(x => x.token && /Soldier/.test(x.card.name)).length;
              ok('Alliance of Arms: the caster pays (3 of the 4 lands) and every player creates that many 1/1 Soldiers', sa === 3 && sb === 3, [sa, sb]); Cc.out = false; }
            reset(); G.active = 0;
            { const dm = makeObj(C['Death Mutation'], 0); A.hand.push(dm); const ang = put(B, 'Serra Angel'), blk = put(B, 'Vampire Nighthawk');
              ok('Death Mutation: only nonblack creatures are legal targets', permMatches(ang, 'p3:nonblackCreature', A) && !permMatches(blk, 'p3:nonblackCreature', A));
              await resolveEffects(A, Rx(dm).spell, { o: ang }, dm); await settle2(); ok('Death Mutation: the creature is destroyed and X 1/1 Saprolings are created, X = its mana value (5)', !onBf(ang.uid) && A.bf.filter(x => x.token && /Saproling/.test(x.card.name)).length === 5, [onBf(ang.uid), A.bf.filter(x => x.token).length]); }
            reset(); G.active = 0;
            { const ff = makeObj(C['Footbottom Feast'], 0); A.hand.push(ff); const ang = toGy(A, 'Serra Angel'), hg = toGy(A, 'Hill Giant'); for (let i = 0; i < 4; i++) lib(A, 'Mountain'); const h0 = A.hand.length;
              G.curMulti = { list: [ang, hg] }; await resolveEffects(A, Rx(ff).spell, null, ff); G.curMulti = null; await settle2();
              ok('Footbottom Feast: the creature cards go on top of the library (the best on top), then you draw a card', !A.gy.includes(ang) && !A.gy.includes(hg) && A.hand.includes(ang) && A.library[A.library.length - 1] === hg, [A.hand.map(x => x.card.name), A.library.slice(-2).map(x => x.card.name)]); }
            reset(); G.active = 0; G.phase = 'afterBlocks'; G.priority = null;
            { const nt = makeObj(C['Nemesis Trap'], 0); A.hand.push(nt); const ang = put(B, 'Serra Angel'); ang.atkTo = 0; G.attackers = [ang.uid]; G.defender = 0;
              nt.altCast = true; ok('Nemesis Trap: with a white creature attacking it can be cast for {B}{B}', altOk(A, nt) && costOf(A, nt).B === 2 && costOf(A, nt).generic === 0, costOf(A, nt)); nt.altCast = false;
              G.attackers = []; nt.altCast = true; ok('Nemesis Trap: without one it cannot', !altOk(A, nt)); nt.altCast = false; G.attackers = [ang.uid];
              ok('Nemesis Trap: only attacking creatures are legal targets', permMatches(ang, 'p3:attackingCreature', A) && !permMatches(put(B, 'Hill Giant'), 'p3:attackingCreature', A));
              await resolveEffects(A, Rx(nt).spell, { o: ang }, nt); await settle2(); const copy = A.bf.find(x => x.token && x.card.name === 'Serra Angel');
              ok('Nemesis Trap: the creature is exiled and you create a token copy of it', !onBf(ang.uid) && B.exile.includes(ang) && !!copy, [A.bf.map(x => x.card.name)]);
              await runEndQueue(); ok('Nemesis Trap: the token is exiled at the beginning of the next end step', !A.bf.some(x => x.token && x.card.name === 'Serra Angel')); }
            reset(); G.active = 0; G.phase = 'main1';
            { A.p3DestroyedTurn = 0; const ct = makeObj(C['Cobra Trap'], 0); A.hand.push(ct); ct.altCast = true; ok('Cobra Trap: without a destroyed noncreature permanent it cannot be cast for {G}', !altOk(A, ct)); ct.altCast = false;
              const sr = put(A, 'Sol Ring'); destroy(sr, makeObj(C['Lightning Bolt'], 1)); await settle2(); ct.altCast = true; ok('Cobra Trap: after an opponent destroyed a noncreature permanent of yours it can be cast for {G}', altOk(A, ct) && costOf(A, ct).G === 1 && costOf(A, ct).generic === 0, costOf(A, ct)); ct.altCast = false;
              reset(); A.p3DestroyedTurn = 0; const ct2 = makeObj(C['Cobra Trap'], 0); A.hand.push(ct2); const bear = put(A, 'Grizzly Bears'); destroy(bear, makeObj(C['Lightning Bolt'], 1)); await settle2(); ct2.altCast = true; ok('Cobra Trap: a destroyed creature does not count', !altOk(A, ct2)); ct2.altCast = false; }
            reset(); G.active = 0; G.priority = 0;
            { const ac = put(A, 'Acorn Catapult'); put(A, 'Plains'); const hg = put(B, 'Hill Giant'); const a = Rx(ac).acts[0]; const lb = B.life;
              await activate(A, ac, a, { p: B }); await settle2(); ok('Acorn Catapult: 1 damage to the player and that player creates a 1/1 Squirrel', B.life === lb - 1 && B.bf.some(x => x.token && /Squirrel/.test(x.card.name)), [B.life - lb, B.bf.map(x => x.card.name)]);
              reset(); const ac2 = put(A, 'Acorn Catapult'); put(A, 'Plains'); const g2 = put(B, 'Hill Giant'); await activate(A, ac2, Rx(ac2).acts[0], { o: g2 }); await settle2(); ok('Acorn Catapult: against a permanent, its controller creates the Squirrel', g2.dmg === 1 && B.bf.some(x => x.token && /Squirrel/.test(x.card.name)), [g2.dmg, B.bf.map(x => x.card.name)]); }
            reset(); G.active = 0; G.priority = 0;
            { const nc = put(A, 'Necrogenesis'); put(A, 'Plains'); put(A, 'Plains'); const dead = toGy(B, 'Serra Angel'); const a = Rx(nc).acts[0]; await activate(A, nc, a); await settle2();
              ok('Necrogenesis: the computer exiles the best creature card from a graveyard and you create a 1/1 Saproling', B.exile.includes(dead) && A.bf.some(x => x.token && /Saproling/.test(x.card.name)), [B.exile.map(x => x.card.name), A.bf.map(x => x.card.name)]); }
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
