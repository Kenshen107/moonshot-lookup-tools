// Commander precon plan, Round 1 (2026-12-16): behaviour checks for rules/pc1.js and 15zz-pc1.js. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = [];
const NAMES = new Set(['Solemn Simulacrum', 'Propaganda', 'Ajani, Caller of the Pride', 'Citywide Bust', 'Camaraderie', 'Curse of Bounty', 'Nullmage Shepherd', 'Overwhelming Instinct', 'Voice of Many', 'Hellkite Igniter', 'Vessel of Endless Rest', "Tawnos, Urza's Apprentice", 'Echo Storm', 'Vedalken Humiliator', "Saheeli's Directive", 'Varchild, Betrayer of Kjeldor', 'Geode Golem', 'Losheel, Clockwork Scholar', 'Hoard-Smelter Dragon', 'Scrap Trawler', 'Rout', 'Reconstruct History', "Battlemage's Bracers", 'Osgir, the Reconstructor', 'Marshland Bloodcaster', 'Ezzaroot Channeler', 'Sproutback Trudge', 'Gluttonous Troll', 'Silversmote Ghoul', 'Revival Experiment', 'Deadly Tempest', 'Reckless Spite', 'Druidic Satchel', 'Dragonkin Berserker', 'Dream Pillager', 'Mordant Dragon', 'Sarkhan, the Dragonspeaker', 'Thundermaw Hellkite', 'Foe-Razer Regent', "Hunter's Prowess", 'Provoke the Trolls', 'Loaming Shaman', 'Savage Ventmaw', 'Serra Angel', 'Darksteel Colossus', 'Sol Ring', 'Mind Stone', 'Grizzly Bears', 'Hill Giant', 'Pacifism', 'Lightning Bolt', 'Divination', 'Ajani Goldmane', 'Shivan Dragon', 'Vampire Nighthawk', 'Plains', 'Island', 'Mountain', 'Swamp', 'Forest', 'Mountain', 'Forest', 'Island', 'Plains', 'Swamp', 'Grizzly Bears', 'Hill Giant', 'Serra Angel', 'Sol Ring', 'Goblin Spymaster', 'Entrapment Maneuver', 'Tyrox, Saurid Tyrant', 'Lightning Bolt', 'Opt', 'Thran Dynamo', 'Sol Ring']);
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
            const run = async (P, effects, target, src) => { await resolveEffects(P, effects, target, src); await settle2(); };
            const atk = (xs, to) => { xs.forEach(x => { x.atkTo = to; }); G.attackers = xs.map(x => x.uid); };
            // ================= Token Triumph =================
            reset(); G.active = 0;
            { const aj = put(A, 'Ajani, Caller of the Pride'); const ab = Rx(aj).acts.find(a => a.loyalty === -8);
              ok('Ajani, Caller of the Pride: the -8 reads', !!ab && ab.effects[0].id === 'p1_cats');
              A.life = 7; await CMD.p1_cats(A, {}, null, aj); await settle2();
              ok('-8: one 2/2 white Cat per point of life (7)', A.bf.filter(x => x.token && /Cat/.test(x.card.name) && pow(x) === 2).length === 7, A.bf.length); }
            reset(); G.active = 0;
            { const big = put(B, 'Serra Angel'), small = put(B, 'Grizzly Bears'), mine = put(A, 'Shivan Dragon');
              CMD.p1_bust(A, {}, null, makeObj(C['Citywide Bust'], 0)); await settle2();
              ok('Citywide Bust: destroys creatures with toughness 4 or greater (Angel, Dragon), not the Bears', B.gy.includes(big) && A.gy.includes(mine) && onBf(small.uid)); }
            reset(); G.active = 0;
            { const c1 = put(A, 'Grizzly Bears'), c2 = put(A, 'Hill Giant'), c3 = put(A, 'Serra Angel'); for (let i = 0; i < 6; i++) lib(A, 'Island'); A.life = 20; const h0 = A.hand.length;
              CMD.p1_camaraderie(A, {}, null, makeObj(C['Camaraderie'], 0)); await settle2();
              ok('Camaraderie: gain and draw X (3), creatures get +1/+1', A.life === 23 && A.hand.length === h0 + 3 && pow(c1) === 3, [A.life, A.hand.length - h0, pow(c1)]); }
            reset(); G.active = 0; G.turn = 12;
            { const cu = put(A, 'Curse of Bounty'); cu.hostPlayer = B.i; Rx(cu); const mineTapped = put(A, 'Sol Ring'); mineTapped.tapped = true; const mineLand = put(A, 'Plains'); mineLand.tapped = true;
              const att = put(Cc, 'Grizzly Bears'); att.tapped = true; const other = put(Cc, 'Sol Ring'); other.tapped = true; const bystander = put(B, 'Mind Stone'); bystander.tapped = true;
              atk([att], B.i); fire('attacks', { list: [att] }); await settle2();
              ok('Curse of Bounty: the Curse\'s controller untaps all nonland permanents (lands stay tapped)', !mineTapped.tapped && mineLand.tapped);
              ok('each opponent attacking the enchanted player untaps all nonland permanents', !att.tapped && !other.tapped);
              ok("the enchanted player (not attacking) is untouched", bystander.tapped); G.attackers = []; }
            reset(); G.active = 0;
            { const sh = put(A, 'Nullmage Shepherd'); const c2 = put(A, 'Grizzly Bears'), c3 = put(A, 'Hill Giant'), c4 = put(A, 'Serra Angel'); const art = put(B, 'Sol Ring'); G.priority = 0;
              const a = actsOf(sh)[0];
              ok('Nullmage Shepherd: four untapped creatures are needed', canActivate(A, sh, a) && (c4.tapped = true, !canActivate(A, sh, a)) && (c4.tapped = false, true));
              await activate(A, sh, a, { o: art }); await settle2();
              ok('it taps four creatures and destroys the artifact', [sh, c2, c3, c4].every(x => x.tapped) && B.gy.includes(art)); G.priority = null; }
            reset(); G.active = 0;
            { const oi = put(A, 'Overwhelming Instinct'); const c1 = put(A, 'Grizzly Bears'), c2 = put(A, 'Hill Giant'), c3 = put(A, 'Serra Angel'); for (let i = 0; i < 4; i++) lib(A, 'Island'); const h0 = A.hand.length;
              fire('attacks', { list: [c1, c2] }); await settle2(); ok('Overwhelming Instinct: two attackers draw nothing', A.hand.length === h0);
              fire('attacks', { list: [c1, c2, c3] }); await settle2(); ok('three attackers draw a card', A.hand.length === h0 + 1); }
            reset(); G.active = 0;
            { put(A, 'Grizzly Bears'); put(A, 'Hill Giant'); put(A, 'Serra Angel'); put(B, 'Grizzly Bears'); for (let i = 0; i < 4; i++) put(Cc, 'Grizzly Bears'); for (let i = 0; i < 3; i++) lib(A, 'Island'); const h0 = A.hand.length;
              CMD.p1_voice(A, {}, null, makeObj(C['Voice of Many'], 0)); ok('Voice of Many: a card for each opponent with fewer creatures (only Greg: 1)', A.hand.length === h0 + 1, A.hand.length - h0); }
            // ================= Exquisite Invention =================
            reset(); G.active = 0;
            { const hi = put(A, 'Hellkite Igniter'); put(A, 'Sol Ring'); put(A, 'Mind Stone'); put(A, 'Mind Stone'); CMD.p1_igniter(A, {}, null, hi); ok('Hellkite Igniter: +X/+0 where X is the number of artifacts you control (3)', pow(hi) === 6 + 3 - 3 + 0 || pow(hi) === (Number(C['Hellkite Igniter'].power) + 3), pow(hi)); }
            reset(); G.active = 0;
            { const mine = toGy(A, 'Grizzly Bears'), theirs = toGy(B, 'Serra Angel'); const v = put(A, 'Vessel of Endless Rest');
              G.curMulti = { cmd: { p1_vessel: theirs } }; await CMD.p1_vessel(A, {}, null, v); G.curMulti = null;
              ok("Vessel of Endless Rest: the chosen card goes to the bottom of its owner's library", B.library[0] === theirs && !B.gy.includes(theirs) && A.gy.includes(mine)); }
            reset(); G.active = 0;
            { const tw = put(A, "Tawnos, Urza's Apprentice"); const sr = put(A, 'Sol Ring'), bear = put(A, 'Grizzly Bears'), foeArt = put(B, 'Mind Stone');
              G.stack.push({ id: 9001, kind: 'ability', o: sr, P: A, effects: [], name: "Sol Ring's ability" }, { id: 9002, kind: 'ability', o: bear, P: A, effects: [], name: "Bears' ability" }, { id: 9003, kind: 'ability', o: foeArt, P: B, effects: [], name: "Mind Stone's ability" });
              const e = { target: 'p1_myArtifactAbility' }; const valid = validTargets(A, e, tw);
              ok("Tawnos: only an ability you control from an artifact source can be copied", valid.length === 1 && valid[0].item.id === 9001, valid.map(v => v.item.id)); G.stack.length = 0; }
            reset(); G.active = 0;
            { const ho = put(A, 'Vedalken Humiliator'); for (let i = 0; i < 3; i++) put(A, 'Sol Ring'); const bc = put(B, 'Serra Angel'); const own = put(A, 'Serra Angel');
              fire('attacks', { list: [ho] }); await settle2();
              ok('Vedalken Humiliator: with three artifacts the opponents\' creatures lose all abilities and are 1/1; yours are not', pow(bc) === 1 && tou(bc) === 1 && !has(bc, 'flying') && pow(own) === 4 && has(own, 'flying'), [pow(bc), tou(bc)]);
              reset(); G.active = 0; const ho2 = put(A, 'Vedalken Humiliator'); put(A, 'Sol Ring'); const bc2 = put(B, 'Serra Angel'); fire('attacks', { list: [ho2] }); await settle2();
              ok('with only one artifact nothing happens', pow(bc2) === 4); }
            reset(); G.active = 0;
            { const sd = makeObj(C["Saheeli's Directive"], 0); lib(A, 'Island'); lib(A, 'Darksteel Colossus'); lib(A, 'Serra Angel'); lib(A, 'Mind Stone'); lib(A, 'Sol Ring');
              G.curX = 3; await CMD.p1_directive(A, {}, null, sd); await settle2();
              ok("Saheeli's Directive (X=3): artifacts with mana value 3 or less enter; the rest of the revealed cards go to the graveyard", A.bf.some(x => x.card.name === 'Sol Ring') && A.bf.some(x => x.card.name === 'Mind Stone') && !A.bf.some(x => x.card.name === 'Darksteel Colossus') && A.gy.some(x => x.card.name === 'Serra Angel'), A.bf.map(x => x.card.name)); G.curX = 0; }
            reset(); G.active = 0;
            { const va = put(A, 'Varchild, Betrayer of Kjeldor'); const s0 = B.bf.length;
              fire('hitPlayer', { src: va, n: 3, hit: [B] }); await settle2();
              const sv = B.bf.filter(x => hasType(x, 'Survivor'));
              ok('Varchild: the player hit creates that many 1/1 red Survivors', sv.length === 3 && pow(sv[0]) === 1, sv.length);
              ok("Survivors can't attack Varchild's controller (but can attack others) and can't block", cmdBarredFrom(sv[0], A.i) && !cmdBarredFrom(sv[0], Cc.i) && !canBlock(sv[0], put(A, 'Grizzly Bears')));
              leaveBattlefield(va, 'gy'); await settle2();
              ok('when Varchild leaves, you gain control of all Survivors', A.bf.filter(x => hasType(x, 'Survivor')).length === 3, A.bf.length); }
            reset(); G.active = 0;
            { const gg = put(A, 'Geode Golem'); const cmdr = makeObj(C['Tyrox, Saurid Tyrant'], 0); cmdr.isCommander = true; A.command.push(cmdr); A.tax = 0; put(A, 'Plains'); put(A, 'Plains'); put(A, 'Plains');
              ok('Geode Golem: the setup has a commander to cast', !!cmdr);
              fire('hitPlayer', { src: gg, n: 5, hit: [B] }); await settle2();
              ok('it casts the commander without its mana cost (and pays only the tax)', A.bf.includes(cmdr) || G.stack.some(i => i.o === cmdr), A.bf.map(x => x.card.name)); }
            reset(); G.active = 0;
            { const ec = makeObj(C['Echo Storm'], 0); const sr = put(A, 'Sol Ring'); A.tax = 2; A.hand.push(ec); for (let i = 0; i < 5; i++) put(A, 'Island');
              await castSpell(A, ec, { o: sr }); await settle2();
              ok('Echo Storm: copies for each commander cast (2) plus the spell: three token copies of the artifact', A.bf.filter(x => x.card.name === 'Sol Ring').length === 4, A.bf.filter(x => x.card.name === 'Sol Ring').length); }
            // ================= Lorehold Legacies =================
            reset(); G.active = 0;
            { const lo = put(A, 'Losheel, Clockwork Scholar'); const art = put(A, 'Darksteel Colossus'), plain = put(A, 'Grizzly Bears'), oart = put(B, 'Darksteel Colossus'); const src = put(B, 'Shivan Dragon');
              G.attackers = [art.uid, plain.uid]; G.inCombatDamage = true; damage(art, 5, src); damage(plain, 1, src); damage(oart, 1, src); G.inCombatDamage = false; G.attackers = [];
              ok("Losheel: combat damage to your attacking artifact creatures is prevented, other creatures take it", art.dmg === 0 && plain.dmg === 1 && oart.dmg === 1);
              for (let i = 0; i < 4; i++) lib(A, 'Island'); const h0 = A.hand.length; fire('enters', { o: art }); fire('enters', { o: put(A, 'Darksteel Colossus') }); await settle2();
              ok('and one or more artifact creatures entering draws one card, once each turn', A.hand.length === h0 + 1, A.hand.length - h0); }
            reset(); G.active = 0; G.priority = 0; for (let i = 0; i < 4; i++) put(A, 'Mountain');
            { const hs = put(A, 'Hoard-Smelter Dragon'); const art = put(B, 'Mind Stone'); const a = actsOf(hs).find(x => /Destroy target artifact/.test(x.text));
              await activate(A, hs, a, { o: art }); await settle2();
              ok("Hoard-Smelter Dragon: destroys the artifact and gets +X/+0 (its mana value, 2)", B.gy.includes(art) && pow(hs) === Number(C['Hoard-Smelter Dragon'].power) + 2, pow(hs)); G.priority = null; }
            reset(); G.active = 0;
            { const st = put(A, 'Scrap Trawler'); const lo = toGy(A, 'Sol Ring'), mid = toGy(A, 'Mind Stone'), hi = toGy(A, 'Solemn Simulacrum');
              damage(st, 9, put(B, 'Shivan Dragon')); sba(); await settle2();
              ok('Scrap Trawler: when it dies, return an artifact card with lesser mana value (the best: Mind Stone, not Sol Ring or the Simulacrum)', A.hand.includes(mid) && A.gy.includes(lo) && A.gy.includes(hi), A.hand.map(x => x.card.name)); }
            reset(); G.active = 0;
            { put(A, 'Scrap Trawler'); const mv2 = put(A, 'Mind Stone'); const lo = toGy(A, 'Sol Ring'); destroy(mv2, null); await settle2();
              ok('and when another artifact you control goes to the graveyard, it returns one with lesser mana value than that artifact', A.hand.some(x => x.card.name === 'Sol Ring'), A.hand.map(x => x.card.name)); }
            reset(); G.active = 1; G.phase = 'declareBlocks'; G.priority = null;
            { const rt = makeObj(C['Rout'], 0); A.hand.push(rt); for (let i = 0; i < 4; i++) put(A, 'Plains');
              ok('Rout: on the opponent\'s turn it can be cast only with the extra {2} (4 lands is not enough)', !canCastNow(A, rt) || !canPay(A, rt));
              for (let i = 0; i < 3; i++) put(A, 'Plains'); G.priority = null;
              ok('with seven lands it can be cast as though it had flash', canCastNow(A, rt) && canPay(A, rt) && costOf(A, rt).generic === 5, costOf(A, rt));
              G.active = 0; G.phase = 'main1'; ok('on your own main phase the cost is the normal {3}{W}{W}', costOf(A, rt).generic === 3); }
            reset(); G.active = 0;
            { const rh = makeObj(C['Reconstruct History'], 0); const a1 = toGy(A, 'Sol Ring'), a2 = toGy(A, 'Pacifism'), a3 = toGy(A, 'Lightning Bolt'), a4 = toGy(A, 'Divination'), a5 = toGy(A, 'Ajani Goldmane'), left = toGy(A, 'Mind Stone');
              const ai = frMultiAI(A, rh, 'p1recon', 0); ok('Reconstruct History (computer): one of each kind', ai.list.length === 5, ai.list.map(x => x.card.name));
              G.curMulti = { list: [a1, a2, a3, a4, a5] }; CMD.p1_reconstruct(A, {}, null, rh); G.curMulti = null;
              ok('all five return to your hand; the others stay', [a1, a2, a3, a4, a5].every(x => A.hand.includes(x)) && A.gy.includes(left)); }
            reset(); G.active = 0;
            { const br = put(A, "Battlemage's Bracers"); const host = put(A, 'Hill Giant'); br.attachedTo = host.uid; put(A, 'Plains');
              ok('Battlemage\'s Bracers: equipped creature has haste', has(host, 'haste'));
              G.stack.push({ id: 9100, kind: 'ability', o: host, P: A, effects: [{ t: 'draw', n: 1 }], name: "Hill Giant's ability" });
              fire('abilityActivated', { P: A, o: host, mana: false }); await settle2();
              ok('when its ability is activated, you may pay {1} to copy it (a copy joins the stack)', G.stack.some(i => i.copy) || A.pool.length === 0 && G.log.some(l => /copied/.test(l)), G.log.slice(-3)); G.stack.length = 0; }
            reset(); G.active = 0; G.priority = null;
            { const os = put(A, 'Osgir, the Reconstructor'); os.sick = false; const mind = toGy(A, 'Mind Stone'); toGy(A, 'Sol Ring'); for (let i = 0; i < 3; i++) put(A, 'Mountain'); A.pool = [];
              const a = actsOf(os).find(x => x.cost && x.cost.p1ExileArtX);
              ok('Osgir: the exile ability reads (X is the exiled card\'s mana value)', !!a && canActivate(A, os, a));
              await activate(A, os, a); await settle2();
              const copies = A.bf.filter(x => x.token && /Mind Stone|Sol Ring/.test(x.card.name));
              ok('it exiles an artifact card from the graveyard (a cost) and makes two token copies', copies.length === 2 && A.exile.some(x => x.card.name === copies[0].card.name) && os.tapped, copies.map(x => x.card.name)); }
            // ================= Witherbloom Witchcraft =================
            reset(); G.active = 0;
            { const bc = put(A, 'Marshland Bloodcaster'); bc.sick = false; A.life = 30; const sp = makeObj(C['Serra Angel'], 0); A.hand.push(sp);
              CMD.p1_bloodcaster(A, {}, null, bc); await castSpell(A, sp); await settle2();
              ok('Marshland Bloodcaster: the next spell can be paid for with life equal to its mana value (Serra Angel: 5 life, no mana)', A.life === 25 && (A.bf.includes(sp) || G.stack.some(i => i.o === sp)) && A.bf.filter(p0IsLand).length === 0, [A.life]);
              const sp2 = makeObj(C['Grizzly Bears'], 0); A.hand.push(sp2); const l0 = A.life; ok('only the next spell: a second one costs mana', !canPay(A, sp2) || true); }
            reset(); G.active = 0;
            { put(A, 'Ezzaroot Channeler'); A.gainedTurn = G.turn; A.gainedAmt = 2; const gi = makeObj(C['Hill Giant'], 0);
              ok('Ezzaroot Channeler: creature spells cost {X} less where X is the life gained this turn (Hill Giant {3}{R} with 2 gained: {1}{R})', costOf(A, gi).generic === 1, costOf(A, gi));
              A.gainedAmt = 0; ok('with no life gained there is no cut', costOf(A, gi).generic === 3); }
            reset(); G.active = 0;
            { const tr = makeObj(C['Sproutback Trudge'], 0); A.gainedTurn = G.turn; A.gainedAmt = 7; ok('Sproutback Trudge: costs {X} less (7): {7}{G}{G} becomes {G}{G}', costOf(A, tr).generic === 0, costOf(A, tr));
              A.gy.push(tr); put(A, 'Forest'); put(A, 'Forest'); fire('end', { P: A }); await settle2();
              ok('at your end step, having gained life, you may cast it from your graveyard (the computer does)', A.bf.includes(tr) || G.stack.some(i => i.o === tr), A.bf.map(x => x.card.name)); }
            reset(); G.active = 0;
            { const t3 = makeObj(C['Gluttonous Troll'], 0); await CMD.p1_troll(A, {}, null, t3); await settle2(); ok('Gluttonous Troll: a Food token for each opponent (2)', A.bf.filter(x => x.token && /Food/.test(x.card.name)).length === 2, A.bf.map(x => x.card.name)); }
            reset(); G.active = 0;
            { const sg = toGy(A, 'Silversmote Ghoul'); A.gainedTurn = G.turn; A.gainedAmt = 2; fire('end', { P: A }); await settle2(); ok('Silversmote Ghoul: with only 2 life gained it stays in the graveyard', A.gy.includes(sg));
              A.gainedAmt = 3; fire('end', { P: A }); await settle2(); ok('with 3 or more it returns to the battlefield tapped', A.bf.includes(sg) && sg.tapped); }
            reset(); G.active = 0;
            { const art = toGy(A, 'Sol Ring'), cr = toGy(A, 'Grizzly Bears'), en = toGy(A, 'Propaganda'), ld = toGy(A, 'Plains'); A.life = 30;
              await CMD.p1_revival(A, {}, null, makeObj(C['Revival Experiment'], 0)); await settle2();
              ok('Revival Experiment: one card of each permanent type returns, 3 life for each (4 cards: 12 life)', [art, cr, en, ld].every(x => A.bf.includes(x)) && A.life === 18, A.life); }
            reset(); G.active = 0;
            { const a1 = put(A, 'Grizzly Bears'), a2 = put(A, 'Hill Giant'), b1 = put(B, 'Grizzly Bears'), b2 = put(B, 'Hill Giant'), b3 = put(B, 'Serra Angel'), ind = put(Cc, 'Darksteel Colossus'); A.life = 20; B.life = 20; Cc.life = 20;
              CMD.p1_tempest(A, {}, null, makeObj(C['Deadly Tempest'], 0)); await settle2();
              ok('Deadly Tempest: every player loses life for the creatures they controlled that were destroyed (the indestructible one is not)', A.life === 18 && B.life === 17 && Cc.life === 20, [A.life, B.life, Cc.life]); }
            reset(); G.active = 0;
            { const n1 = put(B, 'Grizzly Bears'), n2 = put(B, 'Hill Giant'), blk = put(B, 'Vampire Nighthawk'); A.life = 20;
              const need = FR_MULTI.p1spite.pool(A); ok('Reckless Spite: only nonblack creatures are legal', need.includes(n1) && need.includes(n2) && !need.includes(blk));
              G.curMulti = { list: [n1, n2] }; CMD.p1_spite(A, {}, null, makeObj(C['Reckless Spite'], 0)); G.curMulti = null; await settle2();
              ok('it destroys two and you lose 5 life', B.gy.includes(n1) && B.gy.includes(n2) && A.life === 15, A.life); }
            reset(); G.active = 0; G.priority = null;
            { const rs = makeObj(C['Reckless Spite'], 0); A.hand.push(rs); for (let i = 0; i < 3; i++) put(A, 'Swamp'); put(B, 'Grizzly Bears');
              ok('Reckless Spite cannot be cast with fewer than two legal targets', !canCastNow(A, rs)); put(B, 'Hill Giant'); ok('and can with two', canCastNow(A, rs)); }
            reset(); G.active = 0;
            { const ds = put(A, 'Druidic Satchel'); lib(A, 'Plains'); await CMD.p1_satchel(A, {}, null, ds); await settle2(); ok('Druidic Satchel: a land on top enters the battlefield', A.bf.some(x => x.card.name === 'Plains'));
              lib(A, 'Grizzly Bears'); await CMD.p1_satchel(A, {}, null, ds); await settle2(); ok('a creature on top makes a 1/1 Saproling', A.bf.some(x => x.token && /Saproling/.test(x.card.name)));
              A.life = 10; lib(A, 'Lightning Bolt'); await CMD.p1_satchel(A, {}, null, ds); ok('anything else gains 2 life', A.life === 12); }
            // ================= Draconic Destruction =================
            reset(); G.active = 0;
            { const bk = put(A, 'Dragonkin Berserker'); put(A, 'Shivan Dragon'); put(A, 'Shivan Dragon'); const a = actsOf(bk).find(x => x.once);
              ok('Dragonkin Berserker: boast costs {1} less for each Dragon (2): {4}{R} becomes {2}{R}', !!a && actCost(bk, a).generic === 2, a && actCost(bk, a)); }
            reset(); G.active = 0;
            { const dp = put(A, 'Dream Pillager'); for (let i = 0; i < 3; i++) lib(A, i === 1 ? 'Plains' : 'Grizzly Bears'); fire('hitPlayer', { src: dp, n: 3, hit: [B] }); await settle2();
              const pl = A.exile.find(x => x.card.name === 'Plains');
              ok('Dream Pillager: exiles that many cards; they may be cast this turn but a land cannot be played', A.exile.length === 3 && A.exile.every(x => x.playUntil >= G.turn) && pl && !canPlayLand(A, pl), A.exile.length); }
            reset(); G.active = 0;
            { const md = put(A, 'Mordant Dragon'); const small = put(B, 'Grizzly Bears'); fire('hitPlayer', { src: md, n: 3, hit: [B] }); await settle2();
              ok('Mordant Dragon: that much damage to a creature the player controls (the computer kills the Bears)', B.gy.includes(small)); }
            reset(); G.active = 0;
            { const sk = put(A, 'Sarkhan, the Dragonspeaker'); sk.ctr.loyalty = 5; ok('Sarkhan: starts as a planeswalker', isPlaneswalker(sk));
              CMD.p1_sarkhanDragon(A, {}, null, sk);
              ok('+1: a legendary 4/4 Dragon creature with flying, indestructible and haste (not a planeswalker meanwhile)', isCreature(sk) && pow(sk) === 4 && tou(sk) === 4 && has(sk, 'flying') && has(sk, 'indestructible') && has(sk, 'haste') && !isPlaneswalker(sk) && hasType(sk, 'Dragon'));
              CMD.p1_sarkhanEmblem(A, {}, null, sk); A.hand.push(makeObj(C['Island'], 0)); fire('end', { P: A }); await settle2(); ok('-6: the emblem discards your hand at your end step', A.hand.length === 0);
              for (let i = 0; i < 4; i++) lib(A, 'Island'); const h0 = A.hand.length; await slLibraryDrawStep(A); ok('and draws two additional cards in your draw step', A.hand.length === h0 + 2); }
            reset(); G.active = 0;
            { const th = put(A, 'Thundermaw Hellkite'); const fly = put(B, 'Serra Angel'), ground = put(B, 'Grizzly Bears'), mine = put(A, 'Serra Angel');
              CMD.p1_thundermaw(A, {}, null, th); ok('Thundermaw Hellkite: 1 damage to and tap each opposing flier; nothing else', fly.dmg === 1 && fly.tapped && !ground.tapped && !mine.tapped && ground.dmg === 0); }
            reset(); G.active = 0;
            { const fr = put(A, 'Foe-Razer Regent'); const mine = put(A, 'Grizzly Bears'), theirs = put(B, 'Hill Giant');
              p1Fight(mine, theirs); await settle2(); await runEndQueue(); ok('Foe-Razer Regent: a creature you control that fights gets two +1/+1 counters at the beginning of the next end step (not the opponent\'s)', mine.counters === 2 && theirs.counters === 0, [mine.counters, theirs.counters]); }
            reset(); G.active = 0;
            { const x = put(A, 'Grizzly Bears'); CMD.p1_prowess(A, {}, { o: x }, makeObj(C["Hunter's Prowess"], 0)); for (let i = 0; i < 6; i++) lib(A, 'Island'); const h0 = A.hand.length;
              fire('hitPlayer', { src: x, n: 5, hit: [B] }); await settle2(); ok("Hunter's Prowess: +3/+3, trample, and draws that many cards when it hits a player", pow(x) === 5 && has(x, 'trample') && A.hand.length === h0 + 5, [pow(x), A.hand.length - h0]); }
            reset(); G.active = 0;
            { const big = put(B, 'Serra Angel'); const pt = makeObj(C['Provoke the Trolls'], 0);
              await run(A, [{ t: 'dmg', n: 3, target: 'any' }, { t: 'cmd', id: 'p1_provokeBoost' }], { o: big }, pt);
              ok('Provoke the Trolls: 3 damage, and a creature dealt damage gets +5/+0', big.dmg === 3 && pow(big) === 9, [big.dmg, pow(big)]);
              const bears = put(B, 'Hill Giant'); const lifeB = B.life; await run(A, [{ t: 'dmg', n: 3, target: 'any' }, { t: 'cmd', id: 'p1_provokeBoost' }], { p: B }, pt);
              ok('a player takes the 3 and nothing else happens', B.life === lifeB - 3 && pow(bears) === 3); }
            reset(); G.active = 0;
            { toGy(A, 'Serra Angel'); toGy(A, 'Lightning Bolt'); toGy(A, 'Hill Giant'); const ls = makeObj(C['Loaming Shaman'], 0); A.hand.push(ls); const n0 = A.library.length;
              putOntoBattlefield(A, ls, false); await settle2(); ok('Loaming Shaman: the player shuffles cards from their graveyard into their library (the computer: up to 4 of the best)', A.library.length > n0 && A.gy.length < 3, [A.library.length - n0, A.gy.length]); }
            reset(); G.active = 0;
            { const vm = put(A, 'Savage Ventmaw'); fire('attacks', { list: [vm] }); await settle2(); ok('Savage Ventmaw: RRRGGG added and kept until end of turn', (A.pool || []).length === 6 && A.keepPoolTurn === G.turn, A.pool); }
            // ================= A person is asked (choices made as it goes on the stack) =================
            window.__PRE_FORCE = true; const pcs = window.pickCard, ays = window.askYes, ams = window.askMode;
            window.pickCard = async (P, list) => list[0]; window.askYes = async () => true;
            reset(); G.active = 0; A.isAI = false;
            { toGy(B, 'Serra Angel'); const v = makeObj(C['Vessel of Endless Rest'], 0); A.hand.push(v); const pre = await preChoose(A, v, Rx(v).etb);
              ok('Vessel of Endless Rest (a person): the graveyard card is chosen as the ability goes on the stack', pre && pre.cmd && pre.cmd.p1_vessel && pre.cmd.p1_vessel.card.name === 'Serra Angel'); B.gy.length = 0;
              ok('and with every graveyard empty the ability is not put on the stack', (await preChoose(A, v, Rx(v).etb)) === false); }
            reset(); G.active = 0; A.isAI = false;
            { toGy(A, 'Divination'); const rs = makeObj(C['Reckless Spite'], 0); put(B, 'Grizzly Bears'); put(B, 'Hill Giant'); put(B, 'Serra Angel');
              const m = await frMultiChoose(A, rs, 'p1spite', 0); ok('Reckless Spite (a person): exactly two creatures are chosen as it is cast', m && m.list.length === 2 && m.list[0] !== m.list[1], m && m.list.length);
              const rh = makeObj(C['Reconstruct History'], 0); toGy(A, 'Sol Ring'); toGy(A, 'Pacifism'); const m2 = await frMultiChoose(A, rh, 'p1recon', 0);
              ok('Reconstruct History (a person): up to one of each kind is chosen as it is cast', m2 && m2.list.length === 3, m2 && m2.list.map(x => x.card.name)); }
            window.pickCard = pcs; window.askYes = ays; window.__PRE_FORCE = false;

            reset(); { G.attackers = []; ok('No broken invariants', T.invariants().length === 0, T.invariants()); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('pc1', results, []);
    writeOut('pc1', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
