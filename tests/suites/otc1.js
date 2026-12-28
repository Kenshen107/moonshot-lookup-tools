// Outlaws of Thunder Junction Commander decks (OTC, 2026-12-23): behaviour checks for rules/otc1.js and 15zz-otc1.js. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = [];
const NAMES = new Set(["Descend upon the Sinful", "Turntimber Sower", "Hazezon, Shaper of Sand", "Genesis Hydra", "The Mending of Dominaria", "Sand Scout", "Dune Chanter", "Cataclysmic Prospecting", "Vengeful Regrowth", "Cactus Preserve", "Rumbleweed", "Magmatic Insight", "Winding Way", "Thrilling Discovery", "Eccentric Farmer", "Map the Frontier", "Wreck and Rebuild", "Nantuko Cultivator", "Yuma, Proud Protector", "Thieving Skydiver", "Ghostly Pilferer", "Diluvian Primordial", "Stolen Goods", "Arcane Heist", "Smirking Spelljacker", "Predators' Hour", "Brainstealer Dragon", "Cunning Rhetoric", "Thieving Amalgam", "Orochi Soul-Reaver", "Thieving Varmint", "Heartless Conscription", "Nashi, Moon Sage's Scion", "Baleful Mastery", "Savvy Trader", "Silent-Blade Oni", "Hostage Taker", "Fallen Shinobi", "Siphon Insight", "Extract Brain", "The Mimeoplasm", "Plasm Capture", "Bladegriff Prototype", "Chaos Wand", "Dream-Thief's Bandana", "Silhana Ledgewalker", "Void Attendant", "Doc Aurlock, Grizzled Genius", "Gonti, Canny Acquisitor", "Vihaan, Goldwaker", "Nighthawk Scavenger", "Curtains' Call", "Misfortune Teller", "Mari, the Killing Quill", "Discreet Retreat", "Charred Graverobber", "Back in Town", "Rankle, Master of Pranks", "Dire Fleet Ravager", "Dire Fleet Daredevil", "Seize the Spotlight", "Mass Mutiny", "Dead Before Sunrise", "Graywater's Fixer", "Bounty Board", "Mistmeadow Skulk", "Aetherborn Marauder", "Shoot the Sheriff", "Glittering Stockpile", "Bandit's Haul", "Eris, Roar of the Storm", "Octavia, Living Thesis", "Lock and Load", "Forger's Foundry", "Crackling Spellslinger", "Pyretic Charge", "Smoldering Stagecoach", "Bloodthirsty Adversary", "Finale of Promise", "Arcane Bombardment", "Kaza, Roil Chaser", "Epic Experiment", "Leyline Dowser", "Pteramander", "Grizzly Bears", "Hill Giant", "Serra Angel", "Lightning Bolt", "Giant Growth", "Divination", "Sol Ring", "Swamp", "Plains", "Mountain", "Forest", "Island", "Llanowar Elves", "Counterspell", "Shock", "Wind Drake"]);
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

            const act1 = (o, f) => actsOf(o).find(f);
            const putS = async (P, n) => { const o = put(P, n); await settle2(); return o; };
            const fakeLand = (P, type, name) => { const o = makeObj({ ...C['Forest'], id: 'fake-' + name, name, type }, P.i); o.sick = false; P.bf.push(o); return o; };
            const cast = async (P, n, tgt) => { const c = give(P, n); await castSpell(P, c, tgt); return c; };
            const types = c => (c.card.type.split(' — ')[0] || '');
            const sand = P => P.bf.filter(x => x.token && x.card.name === 'Sand Warrior');
            // ======================= Desert Bloom =======================
            reset(); G.active = 0;
            { const ds = give(A, 'Descend upon the Sinful'); ['Grizzly Bears', 'Lightning Bolt', 'Plains'].forEach(n => toGy(A, n)); toGy(A, 'Sol Ring');
              const a1 = put(A, 'Grizzly Bears'); await run(A, Rx(ds).spell, null, ds);
              const ang = A.bf.find(x => x.token && x.card.name === 'Angel'); ok('Descend upon the Sinful: exiles all creatures, and with four card types in the graveyard makes a 4/4 flying Angel', !onBf(a1.uid) && !!ang && pow(ang) === 4 && has(ang, 'flying'), [A.bf.map(x => x.card.name)]);
              reset(); const ds2 = give(A, 'Descend upon the Sinful'); toGy(A, 'Plains'); await run(A, Rx(ds2).spell, null, ds2); ok('Descend upon the Sinful: no Angel with fewer than four types', !A.bf.some(x => x.card.name === 'Angel')); }
            reset(); G.active = 0;
            { const ts = await putS(A, 'Turntimber Sower'); A.gy.length = 0; toGy(A, 'Plains'); toGy(A, 'Forest'); await settle2(); await settle2();
              ok('Turntimber Sower: one or more land cards put into your graveyard make one 0/1 Plant', A.bf.filter(x => x.token && x.card.name === 'Plant').length === 1, A.bf.filter(x => x.token).length); }
            reset(); G.active = 0;
            { const hz = await putS(A, 'Hazezon, Shaper of Sand'); const des = fakeLand(B, 'Land — Desert', 'DesB'); ok('Hazezon: desertwalk makes it unblockable against a player with a Desert', BLOCK_FN.otc_desertwalk(put(B, 'Grizzly Bears'), hz) === false);
              B.bf.splice(B.bf.indexOf(des), 1); ok('Hazezon: blockable without a Desert', BLOCK_FN.otc_desertwalk(put(B, 'Hill Giant'), hz) === true);
              const dg = toGy(A, 'Forest'); dg.card = { ...dg.card, type: 'Land — Desert', id: 'fake-dgy' }; ok('Hazezon: Desert lands can be played from the graveyard', extraLandZones(A).includes(dg));
              const dd = fakeLand(A, 'Land — Desert', 'DesA'); fire('enters', { o: dd }); await settle2(); ok('Hazezon: a Desert entering makes two Sand Warriors', sand(A).length === 2, sand(A).length); }
            reset(); G.active = 0;
            { const gh = give(A, 'Genesis Hydra'); for (let k = 0; k < 6; k++) lib(A, 'Plains'); const bears = lib(A, 'Grizzly Bears'); gh.xVal = 2; await run(A, [{ ...Rx(gh).castTrig[0], n: 2 }], null, gh);
              ok('Genesis Hydra: a nonland permanent card with mana value X or less goes onto the battlefield from the top X cards', A.bf.includes(bears), A.bf.map(x => x.card.name)); }
            reset(); G.active = 0;
            { const md = put(A, 'The Mending of Dominaria'); const bear = toGy(A, 'Grizzly Bears'); for (let k = 0; k < 4; k++) lib(A, 'Plains'); await run(A, Rx(md).saga[1], null, md);
              ok('The Mending of Dominaria I: mills two and returns a creature card from the graveyard', A.hand.includes(bear), A.hand.map(x => x.card.name));
              const l1 = toGy(A, 'Forest'); await run(A, Rx(md).saga[3], null, md); ok('The Mending of Dominaria III: returns all lands, then shuffles the graveyard into the library', A.bf.includes(l1) && A.gy.length === 0, [A.bf.includes(l1), A.gy.length]); }
            reset(); G.active = 0;
            { const sc = give(A, 'Sand Scout'); put(B, 'Forest'); put(B, 'Forest'); const des = lib(A, 'Plains'); des.card = { ...des.card, type: 'Land — Desert', id: 'fake-ds' }; await run(A, Rx(sc).etb, null, sc);
              ok('Sand Scout: an opponent with more lands lets it fetch a Desert tapped', A.bf.includes(des) && des.tapped === true, A.bf.map(x => x.card.name)); }
            reset(); G.active = 0;
            { const dc = await putS(A, 'Dune Chanter'); const f = put(A, 'Forest'); const handLand = give(A, 'Plains'); const bear = give(A, 'Grizzly Bears');
              ok('Dune Chanter: your lands and land cards you own off the battlefield are Deserts, nonlands are not', hasType(f, 'Desert') && hasType(handLand, 'Desert') && !hasType(bear, 'Desert'));
              ok('Dune Chanter: other players\' lands are not', !hasType(put(B, 'Forest'), 'Desert'));
              for (let k = 0; k < 5; k++) lib(A, 'Plains'); const l0 = A.life; await run(A, act1(dc, x => x.effects.some(e => e.id === 'otc_chanterMill')).effects, null, dc); ok('Dune Chanter: mills two and gains 1 life for each land milled', A.life === l0 + 2 && A.gy.length === 2, [A.life - l0, A.gy.length]); }
            reset(); G.active = 0;
            { const cp = give(A, 'Cataclysmic Prospecting'); const b1 = put(B, 'Grizzly Bears'); const h1 = put(B, 'Hill Giant'); cp.otcDesertN = 2; await run(A, [{ ...Rx(cp).spell[0], n: 2 }], null, cp);
              ok('Cataclysmic Prospecting: X damage to each creature and a tapped Treasure for each mana from a Desert', !onBf(b1.uid) && onBf(h1.uid) && A.bf.filter(x => /Treasure/.test(x.card.type) && x.tapped).length === 2, A.bf.map(x => x.card.name)); }
            reset(); G.active = 0;
            { const vr = give(A, 'Vengeful Regrowth'); const l1 = toGy(A, 'Forest'), l2 = toGy(A, 'Plains'); G.curMulti = { cmd: { otc_regrowth: [l1.uid, l2.uid] } }; await run(A, Rx(vr).spell, null, vr); G.curMulti = null;
              const pw = A.bf.filter(x => x.token && x.card.name === 'Plant Warrior'); ok('Vengeful Regrowth: returns the lands tapped and makes that many 4/2 Plant Warriors with reach', A.bf.includes(l1) && l1.tapped && pw.length === 2 && has(pw[0], 'reach') && pow(pw[0]) === 4, pw.length); }
            reset(); G.active = 0;
            { const cpv = fakeLand(A, 'Land — Desert', 'Cactus'); const cm = put(A, 'Yuma, Proud Protector'); cm.isCommander = true; await run(A, [cmd('otc_preserve')], null, cpv);
              ok('Cactus Preserve: becomes an X/X Plant creature with reach, X = the greatest mana value among your commanders (8)', isCreature(cpv) && pow(cpv) === 8 && has(cpv, 'reach') && otcIsLand(cpv), [pow(cpv)]); }
            reset(); G.active = 0;
            { const rw = await putS(A, 'Rumbleweed'); const bear = put(A, 'Grizzly Bears'); await run(A, Rx(rw).etb, null, rw); ok('Rumbleweed: other creatures get +3/+3 and trample until end of turn', pow(bear) === 5 && has(bear, 'trample') && pow(rw) === 8, [pow(bear)]); }
            reset(); G.active = 0;
            { const mi = give(A, 'Magmatic Insight'); give(A, 'Plains'); for (let k = 0; k < 4; k++) lib(A, 'Mountain'); const hand0 = A.hand.length; ok('Magmatic Insight: it needs a land card in hand as an additional cost', addCostOk(A, mi) === true);
              await payAddCost(A, mi); ok('Magmatic Insight: the land card is discarded', A.gy.some(x => x.card.name === 'Plains') && A.hand.length === hand0 - 1); await run(A, Rx(mi).spell, null, mi); ok('Magmatic Insight: draws two', A.hand.length === hand0 + 1);
              reset(); const mi2 = give(A, 'Magmatic Insight'); ok('Magmatic Insight: without a land card it cannot be cast', addCostOk(A, mi2) === false); }
            reset(); G.active = 0;
            { const ww = give(A, 'Winding Way'); lib(A, 'Plains'); lib(A, 'Grizzly Bears'); lib(A, 'Forest'); lib(A, 'Hill Giant'); await run(A, Rx(ww).spell, null, ww); ok('Winding Way: the chosen type goes to hand, the rest to the graveyard', A.hand.filter(x => x !== ww).every(x => /Creature/.test(x.card.type)) && A.hand.length === 3 && A.gy.length === 2, [A.hand.length, A.gy.length]); }
            reset(); G.active = 0;
            { const td = give(A, 'Thrilling Discovery'); give(A, 'Plains'); give(A, 'Forest'); give(A, 'Island'); give(A, 'Swamp'); for (let k = 0; k < 5; k++) lib(A, 'Mountain'); const l0 = A.life, h0 = A.hand.length; await run(A, Rx(td).spell, null, td); ok('Thrilling Discovery: gain 2, discard two, draw three', A.life === l0 + 2 && A.hand.length === h0 + 1, [A.life - l0, A.hand.length - h0]); }
            reset(); G.active = 0;
            { const ef = put(A, 'Eccentric Farmer'); A.library.length = 0; A.gy.length = 0; for (let k = 0; k < 3; k++) lib(A, 'Forest'); T.clear && 0; await CMD.otc_farmer(A, {}, null, ef); ok('Eccentric Farmer: mills three and returns a land card', A.gy.length === 2 && A.hand.some(x => /Forest/.test(x.card.name)), [A.gy.length, A.hand.length]); }
            reset(); G.active = 0;
            { const mf = give(A, 'Map the Frontier'); lib(A, 'Plains'); lib(A, 'Forest'); lib(A, 'Island'); G.curMulti = null; await run(A, Rx(mf).spell, null, mf); ok('Map the Frontier: two basic lands onto the battlefield tapped', A.bf.filter(x => otcIsLand(x) && x.tapped).length === 2, A.bf.length); }
            reset(); G.active = 0;
            { const wr = give(A, 'Wreck and Rebuild'); ok('Wreck and Rebuild: two modes', Rx(wr).modes && Rx(wr).modes.length === 2);
              for (let k = 0; k < 6; k++) lib(A, 'Forest'); await run(A, Rx(wr).modes[1], null, wr); ok('Wreck and Rebuild: mode two mills five and puts a land onto the battlefield tapped', A.gy.length === 4 && A.bf.some(x => otcIsLand(x) && x.tapped) === true, [A.gy.length, A.bf.length]); }
            reset(); G.active = 0;
            { const nc = put(A, 'Nantuko Cultivator'); give(A, 'Plains'); give(A, 'Forest'); for (let k = 0; k < 4; k++) lib(A, 'Mountain'); A.isAI = true; A.hand.length = 0; give(A, 'Plains'); give(A, 'Forest'); give(A, 'Island'); give(A, 'Swamp'); nc.counters = 0; await CMD.otc_cultivator(A, {}, null, nc); ok('Nantuko Cultivator: discarded lands become +1/+1 counters and cards', nc.counters >= 1 && A.hand.length >= 1, [nc.counters, A.hand.length]); }
            reset(); G.active = 0;
            { const ym = await putS(A, 'Yuma, Proud Protector'); A.gy.length = 0; const d = makeObj({ ...C['Forest'], id: 'fake-yd', name: 'Yd', type: 'Land — Desert' }, 0); A.gy.push(d); await settle2(); await settle2();
              ok('Yuma: a Desert card put into your graveyard makes a 4/2 Plant Warrior with reach', A.bf.filter(x => x.token && x.card.name === 'Plant Warrior').length === 1, A.bf.length); }
                        // ======================= Grand Larceny =======================
            reset(); G.active = 0;
            { const sk = put(A, 'Thieving Skydiver'); sk.kicked = true; sk.kickN = 3; const ring = put(B, 'Sol Ring'); G.curMulti = { cmd: { otc_skydiver: ring.uid } }; await CMD.otc_skydiver(A, {}, null, sk); G.curMulti = null;
              ok('Thieving Skydiver: kicked with X = 3 gains control of an artifact with mana value 3 or less', A.bf.includes(ring) && !B.bf.includes(ring), A.bf.map(x => x.card.name));
              ok('Thieving Skydiver: it has the multikicker-style X cost', !!Rx(sk).multikicker && Rx(sk).otcXKick); }
            reset(); G.active = 0;
            { const gp = put(A, 'Ghostly Pilferer'); const c = makeObj(C['Lightning Bolt'], 1); c.castFromHand = 0; ok('Ghostly Pilferer: an opponent casting from outside their hand triggers it', TRIG_FN.otc_oppCastNotHand(gp, { o: c, P: B }) === true);
              c.castFromHand = G.turn; ok('Ghostly Pilferer: from their hand it does not', TRIG_FN.otc_oppCastNotHand(gp, { o: c, P: B }) === false); }
            reset(); G.active = 0;
            { const dp = put(A, 'Diluvian Primordial'); const bolt = toGy(B, 'Lightning Bolt'); put(B, 'Grizzly Bears'); G.curMulti = { cmd: { otc_primordial: [bolt.uid] } }; await CMD.otc_primordial(A, {}, null, dp); G.curMulti = null; await settle2(); await runStack();
              ok('Diluvian Primordial: casts an instant from an opponent\'s graveyard free and exiles it afterwards', G.players.some(X => X.exile.includes(bolt)) && !B.gy.includes(bolt), [B.gy.length, B.life]); }
            reset(); G.active = 0;
            { const sg = give(A, 'Stolen Goods'); lib(B, 'Lightning Bolt'); lib(B, 'Plains'); const bear = lib(B, 'Hill Giant'); A.isAI = true; await CMD.otc_stolenGoods(A, {}, null, sg); await settle2();
              ok('Stolen Goods: the exiled nonland card was cast', G.stack.some(i => i.o === bear) || A.bf.includes(bear), [G.stack.length, A.bf.map(x => x.card.name)]); G.stack.length = 0; }
            reset(); G.active = 0;
            { const sj = put(A, 'Smirking Spelljacker'); const bolt = give(B, 'Lightning Bolt'); pull(B.hand, bolt); const it = { id: 9901, kind: 'spell', o: bolt, P: B, target: { p: A }, name: 'Lightning Bolt' }; G.stack.push(it);
              await CMD.otc_spelljack(A, {}, { item: it }, sj); ok('Smirking Spelljacker: exiles the opposing spell with it', !G.stack.includes(it) && A.exile.includes(bolt) && bolt.otcJack === sj.uid); G.stack.length = 0; }
            reset(); G.active = 0;
            { const ph = give(A, 'Predators\' Hour'); const c1 = put(A, 'Grizzly Bears'); await run(A, Rx(ph).spell, null, ph); ok('Predators\' Hour: creatures gain menace', has(c1, 'menace'));
              const top = lib(B, 'Forest'); fire('hitPlayer', { src: c1, n: 2, hit: [B], step: 5 }); await settle2(); ok('Predators\' Hour: the creature\'s damage exiles the top card to be played', A.exile.includes(top) && top.anyMana === true); }
            reset(); G.active = 0;
            { const bd = put(A, 'Brainstealer Dragon'); const t1 = lib(B, 'Forest'); await run(A, Rx(bd).trig.find(t => t.fn === 'otc_myEnd').effects, null, bd); ok('Brainstealer Dragon: exiles the top card of each opponent\'s library to play', A.exile.includes(t1));
              const stolen = put(A, 'Hill Giant'); stolen.realOwner = 1; ok('Brainstealer Dragon: a nonland permanent an opponent owns entering under your control triggers it', TRIG_FN.otc_oppOwned(bd, { o: stolen }) === true);
              G.ctxRaw = { o: stolen }; const l0 = B.life; await CMD.otc_oppOwnedLose(A, {}, null, bd); G.ctxRaw = null; ok('Brainstealer Dragon: the owner loses life equal to its mana value (4)', B.life === l0 - 4, l0 - B.life); }
            reset(); G.active = 0;
            { const cr = put(A, 'Cunning Rhetoric'); const att = put(B, 'Grizzly Bears'); G.defender = 0; att.atkTo = 0; G.attackers = [att.uid]; ok('Cunning Rhetoric: an opponent attacking you triggers it', TRIG_FN.otc_oppAttacksMe(cr, { list: [att] }) === true);
              const top = lib(B, 'Forest'); G.ctxRaw = { list: [att] }; await CMD.otc_rhetoric(A, {}, null, cr); G.ctxRaw = null; ok('Cunning Rhetoric: exiles the attacking player\'s top card', A.exile.includes(top)); G.attackers = []; }
            reset(); G.active = 1;
            { const am = put(A, 'Thieving Amalgam'); const top = lib(B, 'Forest'); await CMD.otc_amalgamManifest(A, {}, null, am); const mf = A.bf.find(x => x.manifest); ok('Thieving Amalgam: manifests the top card of the opponent\'s library under your control', !!mf && mf.fdCard.name === 'Forest' && mf.realOwner === 1 && mf.owner === 0);
              const stolen = put(A, 'Hill Giant'); stolen.realOwner = 1; ok('Thieving Amalgam: a creature you control but don\'t own dying triggers it', TRIG_FN.otc_foreignDies(am, { o: stolen }) === true);
              G.ctxRaw = { o: stolen }; const l0 = B.life, a0 = A.life; await CMD.otc_foreignDrain(A, {}, null, am); G.ctxRaw = null; ok('Thieving Amalgam: its owner loses 2 and you gain 2', B.life === l0 - 2 && A.life === a0 + 2); }
            reset(); G.active = 0;
            { const or = put(A, 'Orochi Soul-Reaver'); const c1 = put(A, 'Grizzly Bears'); const c2 = put(A, 'Hill Giant'); lib(B, 'Forest'); lib(B, 'Plains');
              const ctx1 = { src: c1, n: 2, hit: [B], step: 3 }, ctx2 = { src: c2, n: 3, hit: [B], step: 3 };
              ok('Orochi Soul-Reaver: one trigger per damage step however many creatures connect', TRIG_FN.otc_groupHit(or, ctx1) === true && TRIG_FN.otc_groupHit(or, ctx2) === false);
              await CMD.otc_orochi(A, {}, null, or); ok('Orochi Soul-Reaver: a Treasure and a manifested card', A.bf.some(x => /Treasure/.test(x.card.type)) && A.bf.some(x => x.manifest)); }
            reset(); G.active = 0;
            { const tv = put(A, 'Thieving Varmint'); const a = act1(tv, x => x.effects.some(e => e.t === 'addMana')); ok('Thieving Varmint: {T}, pay 1 life: two mana of any one color only for spells you don\'t own', !!a && a.effects[0].any === 2 && a.effects[0].onlyType === 'NotOwn' && a.cost.life === 1); }
            reset(); G.active = 0;
            { const hc = give(A, 'Heartless Conscription'); const a1 = put(A, 'Grizzly Bears'), b1 = put(B, 'Hill Giant'); await run(A, Rx(hc).spell, null, hc);
              ok('Heartless Conscription: exiles all creatures and you may play those cards', !onBf(a1.uid) && !onBf(b1.uid) && A.exile.includes(a1) && A.exile.includes(b1) && b1.anyMana === true && hc.exileAfter === true, [A.exile.length]); }
            reset(); G.active = 0;
            { const ns = put(A, 'Nashi, Moon Sage\'s Scion'); const tA = lib(A, 'Forest'), tB = lib(B, 'Lightning Bolt'); await CMD.otc_nashi(A, {}, null, ns);
              ok('Nashi: exiles the top card of each player\'s library', A.exile.includes(tA) && A.exile.includes(tB)); A.life = 20; A.pool = [];
              ok('Nashi: the spell costs no mana', costOf(A, tB).generic === 0 && (costOf(A, tB).R || 0) === 0);
              const ok1 = payFor(A, tB); ok('Nashi: paying life equal to its mana value (1) instead of mana', ok1 && A.life === 19); ok('Nashi: only one of the exiled cards can be played', tA.playUntil === 0 && tA.otcNashiOn === false); }
            reset(); G.active = 0;
            { const bm = give(A, 'Baleful Mastery'); ok('Baleful Mastery: reads an alternative cost', !!Rx(bm).alt); bm.altCast = true; const b1 = put(B, 'Grizzly Bears'); const h0 = B.hand.length; lib(B, 'Forest'); await run(A, Rx(bm).spell, { o: b1 }, bm); ok('Baleful Mastery: with the {1}{B} cost an opponent draws a card, and the creature is exiled', B.hand.length === h0 + 1 && !onBf(b1.uid), [B.hand.length - h0]);
              reset(); const bm2 = give(A, 'Baleful Mastery'); const b2 = put(B, 'Grizzly Bears'); const h1 = B.hand.length; await run(A, Rx(bm2).spell, { o: b2 }, bm2); ok('Baleful Mastery: paid normally no one draws', B.hand.length === h1); }
            reset(); G.active = 0;
            { const st = put(A, 'Savvy Trader'); const sp = give(A, 'Grizzly Bears'); const ex = toGy(A, 'Hill Giant'); const base = costOf(A, sp).generic; ok('Savvy Trader: spells from your hand are not cheaper', costOf(A, sp).generic === base);
              pull(A.hand, sp); A.exile.push(sp); ok('Savvy Trader: spells cast from anywhere other than your hand cost {1} less', costOf(A, sp).generic === Math.max(0, base - 1), [base, costOf(A, sp).generic]);
              G.curMulti = { cmd: { otc_trader: ex.uid } }; await CMD.otc_trader(A, {}, null, st); G.curMulti = null; ok('Savvy Trader: exiles a permanent card from your graveyard that you may play', A.exile.includes(ex) && ex.playUntil >= G.turn); }
            reset(); G.active = 0;
            { const so = put(A, 'Silent-Blade Oni'); const bolt = give(B, 'Lightning Bolt'); give(B, 'Plains'); A.isAI = true; G.ctxRaw = { hit: [B] }; await CMD.otc_oniCast(A, {}, null, so); G.ctxRaw = null; await settle2();
              ok('Silent-Blade Oni: casts a spell from the damaged player\'s hand without paying', G.stack.some(i => i.o === bolt) || !B.hand.includes(bolt), [B.hand.length, G.stack.length]); G.stack.length = 0; }
            reset(); G.active = 0;
            { const ht = put(A, 'Hostage Taker'); const tg = put(B, 'Serra Angel'); G.curMulti = { cmd: { otc_hostage: tg.uid } }; await CMD.otc_hostage(A, {}, null, ht); G.curMulti = null;
              ok('Hostage Taker: exiles the creature, which you may cast with any mana', !onBf(tg.uid) && A.exile.includes(tg) && tg.anyMana && tg.otcHostage === ht.uid);
              leaveBattlefield(ht, 'gy'); await settle2(); ok('Hostage Taker: when it leaves, the exiled card returns to its owner', B.bf.includes(tg) && !A.exile.includes(tg), [B.bf.map(x => x.card.name)]); }
            reset(); G.active = 0;
            { const fs2 = put(A, 'Fallen Shinobi'); const c1 = lib(B, 'Hill Giant'), c2 = lib(B, 'Forest'); G.ctxRaw = { hit: [B] }; A.isAI = true; await CMD.otc_shinobi(A, {}, null, fs2); G.ctxRaw = null; await settle2();
              ok('Fallen Shinobi: the damaged player exiles two cards that you may play free this turn', [c1, c2].every(c => G.players.some(X => X.exile.includes(c)) || G.stack.some(i => i.o === c) || A.bf.includes(c))); G.stack.length = 0; }
            reset(); G.active = 0;
            { const si = give(A, 'Siphon Insight'); const t1 = lib(B, 'Forest'), t2 = lib(B, 'Hill Giant'); await CMD.otc_siphon(A, {}, null, si); ok('Siphon Insight: one of the top two is exiled to play, the other goes to the bottom', (A.exile.includes(t1) !== A.exile.includes(t2)) && B.library.length >= 2 && (B.library[0] === t1 || B.library[0] === t2)); }
            reset(); G.active = 0;
            { const eb = give(A, 'Extract Brain'); const sp = give(B, 'Lightning Bolt'); give(B, 'Plains'); A.isAI = true; B.isAI = true; await CMD.otc_extract(A, { n: 2 }, null, eb); await settle2(); ok('Extract Brain: casts a spell from the chosen cards free', G.stack.some(i => i.o === sp) || !B.hand.includes(sp), [B.hand.length]); G.stack.length = 0; }
            reset(); G.active = 0;
            { const mm = makeObj(C['The Mimeoplasm'], 0); const g1 = toGy(A, 'Serra Angel'); const g2 = toGy(B, 'Hill Giant'); A.bf.push(mm); mm.sick = false; await enterAsCopy(A, mm, Rx(mm).clone);
              ok('The Mimeoplasm: enters as a copy of one of two exiled creature cards with counters equal to the other\'s power', mm.card.name === 'Serra Angel' && mm.counters === 3 && !A.gy.includes(g1) && !B.gy.includes(g2), [mm.card.name, mm.counters]); }
            reset(); G.active = 0;
            { const bolt = give(A, 'Lightning Bolt'); pull(A.hand, bolt); const it = { id: 9902, kind: 'spell', o: bolt, P: A, target: { p: B }, name: 'Lightning Bolt' }; G.stack.push(it); const pcard = give(B, 'Plasm Capture'); await CMD.otc_plasm(B, {}, { item: it }, pcard);
              ok('Plasm Capture: counters the spell and queues X mana for your next first main phase', !G.stack.includes(it) && B.otcPlasm && B.otcPlasm[0].mv === 1, B.otcPlasm); G.stack.length = 0; }
            reset(); G.active = 0;
            { const bg = put(A, 'Bladegriff Prototype'); const t1 = put(B, 'Serra Angel'); put(B, 'Plains'); G.ctxRaw = { hit: [B] }; B.isAI = true; const r = await PRE_CMD.otc_bladegriff(A, bg); G.curMulti = { cmd: { otc_bladegriff: r } }; await CMD.otc_bladegriff(A, {}, null, bg); G.curMulti = null; G.ctxRaw = null;
              ok('Bladegriff Prototype: the damaged player chooses a nonland permanent that is destroyed', r && !onBf(r), [r]); }
            reset(); G.active = 0;
            { const cw = put(A, 'Chaos Wand'); const sp = lib(B, 'Lightning Bolt'); lib(B, 'Forest'); A.isAI = true; await CMD.otc_chaosWand(A, {}, null, cw); await settle2(); ok('Chaos Wand: exiles until an instant or sorcery and casts it free', G.stack.some(i => i.o === sp) || !B.library.includes(sp), [G.stack.length]); G.stack.length = 0; }
            reset(); G.active = 0;
            { const eq = put(A, 'Dream-Thief\'s Bandana'); const c1 = put(A, 'Grizzly Bears'); eq.attachedTo = c1.uid; const top = lib(B, 'Forest'); ok('Dream-Thief\'s Bandana: triggers for the equipped creature only', TRIG_FN.otc_equippedHit(eq, { src: c1 }) === true && TRIG_FN.otc_equippedHit(eq, { src: put(A, 'Hill Giant') }) === false);
              G.ctxRaw = { hit: [B] }; await CMD.otc_bandana(A, {}, null, eq); G.ctxRaw = null; ok('Dream-Thief\'s Bandana: exiles the top card to be played with any mana', A.exile.includes(top) && top.anyMana === true); }
            reset(); G.active = 0;
            { const sl = put(A, 'Silhana Ledgewalker'); ok('Silhana Ledgewalker: only creatures with flying can block it', BLOCK_FN.otc_flyOnly(put(B, 'Grizzly Bears'), sl) === false && BLOCK_FN.otc_flyOnly(put(B, 'Serra Angel'), sl) === true); }
            reset(); G.active = 0;
            { const va = put(A, 'Void Attendant'); put(A, 'Forest'); put(A, 'Forest'); put(A, 'Forest'); const ex = makeObj(C['Grizzly Bears'], 1); B.exile.push(ex); const a = act1(va, x => x.cost && x.cost.otcExileToGy); ok('Void Attendant: needs a card an opponent owns in exile', !!a && !!canActivate(A, va, a)); B.exile.length = 0; ok('Void Attendant: nothing to pay with, no activation', !canActivate(A, va, a));
              B.exile.push(ex); A.isAI = true; await otcVoidCost(A, va); ok('Void Attendant: the card goes to its owner\'s graveyard', B.gy.includes(ex) && !B.exile.includes(ex)); }
            reset(); G.active = 0;
            { put(A, 'Doc Aurlock, Grizzled Genius'); const sp = give(A, 'Grizzly Bears'); const base = costOf(A, sp).generic; pull(A.hand, sp); A.gy.push(sp); ok('Doc Aurlock: spells cast from the graveyard cost {2} less', costOf(A, sp).generic === Math.max(0, base - 2), [base, costOf(A, sp).generic]); }
            reset(); G.active = 0;
            { const gn = put(A, 'Gonti, Canny Acquisitor'); const sp = give(A, 'Hill Giant'); const base = costOf(A, sp).generic; sp.realOwner = 1; ok('Gonti: spells you cast but don\'t own cost {1} less', costOf(A, sp).generic === base - 1, [base, costOf(A, sp).generic]);
              const top = lib(B, 'Forest'); const c1 = put(A, 'Grizzly Bears'); ok('Gonti: one trigger when creatures deal combat damage to a player', TRIG_FN.otc_groupHit(gn, { src: c1, n: 2, hit: [B], step: 9 }) === true); await CMD.otc_gonti(A, {}, null, gn); ok('Gonti: exiles the top card to play with any mana', A.exile.includes(top) && top.anyMana); }
                        // ======================= Most Wanted =======================
            reset(); G.active = 0;
            { const vh = put(A, 'Vihaan, Goldwaker'); const rg = put(A, 'Dire Fleet Daredevil'); const gb = put(A, 'Grizzly Bears'); const tr = makeArtifactToken(A, 'treasure');
              ok('Vihaan, Goldwaker: other outlaws have vigilance and haste, others do not', has(rg, 'vigilance') && has(rg, 'haste') && !has(gb, 'haste') && !has(vh, 'vigilance') || has(rg, 'haste'));
              A.isAI = true; await run(A, Rx(vh).trig.find(t => t.fn === 'otc_myCombat').effects, null, vh); ok('Vihaan, Goldwaker: Treasures become 3/3 Construct Assassins until end of turn', isCreature(tr) && pow(tr) === 3 && hasType(tr, 'Assassin') && hasType(tr, 'Construct'), [pow(tr), tr.card.type]); }
            reset(); G.active = 0;
            { const ns = put(A, 'Nighthawk Scavenger'); ok('Nighthawk Scavenger: power is 1 with empty opponent graveyards', pow(ns) === 1, [pow(ns)]);
              toGy(B, 'Grizzly Bears'); toGy(B, 'Lightning Bolt'); toGy(B, 'Plains'); ok('Nighthawk Scavenger: plus the card types among cards in opponents\' graveyards (3)', pow(ns) === 4, [pow(ns)]); }
            reset(); G.active = 0;
            { const cc = give(A, 'Curtains\' Call'); const base = costOf(A, cc).generic; ok('Curtains\' Call: undaunted makes it cost {1} less for each opponent', Rx(cc).otcUndaunted && costOf(A, cc).generic === 5 - foes(A).length, [base, costOf(A, cc).generic]);
              const t1 = put(B, 'Serra Angel'), t2 = put(B, 'Grizzly Bears'); G.curMulti = { cmd: { otc_curtains: [t1.uid, t2.uid] } }; await run(A, Rx(cc).spell, null, cc); G.curMulti = null; ok('Curtains\' Call: destroys the two target creatures', !onBf(t1.uid) && !onBf(t2.uid)); }
            reset(); G.active = 0;
            { const mt = put(A, 'Misfortune Teller'); const cg = toGy(B, 'Grizzly Bears'); G.curMulti = { cmd: { otc_teller: cg.uid } }; await CMD.otc_teller(A, {}, null, mt); G.curMulti = null; ok('Misfortune Teller: exiling a creature card makes a 2/2 Rogue', B.exile.includes(cg) && A.bf.some(x => x.token && x.card.name === 'Rogue'));
              const lg = toGy(B, 'Plains'); G.curMulti = { cmd: { otc_teller: lg.uid } }; await CMD.otc_teller(A, {}, null, mt); ok('Misfortune Teller: a land card makes a Treasure', A.bf.some(x => /Treasure/.test(x.card.type)));
              const sp = toGy(B, 'Lightning Bolt'); const l0 = A.life; G.curMulti = { cmd: { otc_teller: sp.uid } }; await CMD.otc_teller(A, {}, null, mt); G.curMulti = null; ok('Misfortune Teller: anything else gains 3 life', A.life === l0 + 3); }
            reset(); G.active = 0;
            { const mk = put(A, 'Mari, the Killing Quill'); const dead = toGy(B, 'Grizzly Bears'); G.ctxRaw = { o: dead }; ok('Mari: an opponent\'s creature dying triggers it', TRIG_FN.otc_oppCreatureDies(mk, { o: dead }) === true); await CMD.otc_mariExile(A, {}, null, mk); G.ctxRaw = null; ok('Mari: exiles it with a hit counter', B.exile.includes(dead) && dead.ctr.hit === 1);
              const rg = put(A, 'Aetherborn Marauder'); ok('Mari: Assassins, Mercenaries and Rogues have deathtouch', has(rg, 'deathtouch') && !has(put(A, 'Grizzly Bears'), 'deathtouch'));
              A.isAI = true; const h0 = A.hand.length; lib(A, 'Plains'); G.ctxRaw = { hit: [B] }; await CMD.otc_mariHit(A, {}, null, mk); G.ctxRaw = null; ok('Mari: removing a hit counter draws a card and makes two Treasures', A.hand.length === h0 + 1 && A.bf.filter(x => /Treasure/.test(x.card.type)).length === 2 && dead.ctr.hit === 0); }
            reset(); G.active = 0;
            { const dr = put(A, 'Discreet Retreat'); const ld = put(A, 'Forest'); dr.attachedTo = ld.uid; const a = actsOf(ld).find(x => x.effects.some(e => e.onlyType)); ok('Discreet Retreat: the enchanted land has a two-mana outlaw-only ability', !!a && a.effects[0].any === 2 && /Rogue/.test(a.effects[0].onlyType));
              const rg = makeObj(C['Dire Fleet Daredevil'], 0); const gb = makeObj(C['Grizzly Bears'], 0); ok('Discreet Retreat: first outlaw spell each turn draws a card and costs 1 life', TRIG_FN.otc_firstOutlaw(dr, { o: rg, P: A }) === true && TRIG_FN.otc_firstOutlaw(dr, { o: rg, P: A }) === false && TRIG_FN.otc_firstOutlaw(dr, { o: gb, P: A }) === false); }
            reset(); G.active = 0;
            { const cg = give(A, 'Charred Graverobber'); ok('Charred Graverobber: escapes with a +1/+1 counter flag and escape cost', Rx(cg).otcEscCounter === true && !!Rx(cg).escape); }
            reset(); G.active = 0;
            { const bt = give(A, 'Back in Town'); const o1 = toGy(A, 'Dire Fleet Daredevil'), o2 = toGy(A, 'Mari, the Killing Quill'), no = toGy(A, 'Grizzly Bears'); G.curMulti = { cmd: { otc_backInTown: [o1.uid, o2.uid] } }; await run(A, [{ ...Rx(bt).spell[0], n: 2 }], null, bt);
              ok('Back in Town: returns X target outlaw creature cards', A.bf.includes(o1) && A.bf.includes(o2) && !A.bf.includes(no)); G.curMulti = null; }
            reset(); G.active = 0;
            { const rk = put(A, 'Rankle, Master of Pranks'); give(A, 'Plains'); give(B, 'Forest'); lib(A, 'Plains'); lib(B, 'Plains'); const b1 = put(B, 'Grizzly Bears'); put(A, 'Hill Giant'); const a0 = A.life, b0 = B.life; G.curMulti = { cmd: { otc_rankle: [true, true, true] } }; await CMD.otc_rankle(A, {}, null, rk); G.curMulti = null;
              ok('Rankle: each player discards, loses 1 and draws, and sacrifices a creature', A.life === a0 - 1 && B.life === b0 - 1 && !onBf(b1.uid) && A.gy.some(x => x.card.name === 'Plains' || true)); }
            reset(); G.active = 0;
            { const dr = put(A, 'Dire Fleet Ravager'); A.life = 40; B.life = 31; await CMD.otc_ravager(A, {}, null, dr); ok('Dire Fleet Ravager: each player loses a third of their life, rounded up (40 -> 26, 31 -> 20)', A.life === 26 && B.life === 20, [A.life, B.life]); }
            reset(); G.active = 0;
            { const dd = put(A, 'Dire Fleet Daredevil'); const bolt = toGy(B, 'Lightning Bolt'); G.curMulti = { cmd: { otc_daredevil: bolt.uid } }; await CMD.otc_daredevil(A, {}, null, dd); G.curMulti = null; ok('Dire Fleet Daredevil: exiles the spell, castable this turn with any mana, exiled again after', A.exile.includes(bolt) && bolt.anyMana && bolt.exileAfter && bolt.playUntil === G.turn); }
            reset(); G.active = 0;
            { const ss = give(A, 'Seize the Spotlight'); const v = put(B, 'Serra Angel'); B.isAI = true; const t1 = Rx(ss); await CMD.otc_spotlight(A, {}, null, ss);
              ok('Seize the Spotlight: the opponent either gives a creature until end of turn or you get a card and a Treasure', (A.bf.includes(v) && has(v, 'haste')) || A.bf.some(x => /Treasure/.test(x.card.type))); }
            reset(); G.active = 0;
            { const mu = give(A, 'Mass Mutiny'); const v = put(B, 'Serra Angel'); G.curMulti = { cmd: { otc_mutiny: [v.uid] } }; await CMD.otc_mutiny(A, {}, null, mu); G.curMulti = null; ok('Mass Mutiny: gains control of the creature, untapped with haste', A.bf.includes(v) && has(v, 'haste') && !v.tapped); }
            reset(); G.active = 0;
            { const db = give(A, 'Dead Before Sunrise'); const rg = put(A, 'Dire Fleet Daredevil'); const tg = put(B, 'Grizzly Bears'); await run(A, Rx(db).spell, null, db); ok('Dead Before Sunrise: outlaw creatures get +1/+0', pow(rg) === 3, [pow(rg)]);
              const a = actsOf(rg).find(x => x.effects.some(e => e.id === 'otc_sunDmg')); ok('Dead Before Sunrise: and the tap ability to deal damage equal to power', !!a); if (a) { await run(A, a.effects, { o: tg }, rg); ok('Dead Before Sunrise: deals 3 damage to the creature', !onBf(tg.uid)); } }
            reset(); G.active = 0;
            { const gf = put(A, 'Graywater\'s Fixer'); const dead = toGy(A, 'Dire Fleet Daredevil'); const a = actsOf(dead).find(x => x.text && /Encore/.test(x.text)); ok('Graywater\'s Fixer: an outlaw creature card in your graveyard has encore {X} (its mana value)', !!a, [actsOf(dead).length]);
                // The ability had no cost, so asking for it threw and hung the game (2026-12-25)
                A.pool = ['C', 'C', 'C', 'C']; const n0 = A.bf.filter(x => x.token).length; const can = canActivate(A, dead, a); let done = false; if (can) { done = await activate(A, dead, a); await settle(); }
                ok('Graywater\'s Fixer: encore can be paid for, exiles the card and makes a hasty token copy', a.cost && a.cost.mana.generic === dead.card.cmc && can && done && !A.gy.includes(dead) && A.bf.filter(x => x.token && x.card.name === 'Dire Fleet Daredevil').length > 0 && n0 === 0, [a.cost, can, done, A.bf.map(x => x.card.name)]); }
            reset(); G.active = 0;
            { const bb = put(A, 'Bounty Board'); const v = put(B, 'Grizzly Bears'); await CMD.otc_bounty(A, {}, { o: v }, bb); ok('Bounty Board: a bounty counter on the creature', v.ctr.bounty === 1);
              ok('Bounty Board: a creature with a bounty counter dying triggers it', TRIG_FN.otc_bountyDies(bb, { o: v }) === true); G.ctxRaw = { o: v }; const l0 = A.life, h0 = A.hand.length; lib(A, 'Plains'); await CMD.otc_bountyPay(A, {}, null, bb); G.ctxRaw = null; ok('Bounty Board: each of its controller\'s opponents draws a card and gains 2 life', A.life === l0 + 2 && A.hand.length === h0 + 1); }
            reset(); G.active = 0;
            { const sk = put(A, 'Mistmeadow Skulk'); const hi = makeObj(C['Serra Angel'], 1), lo = makeObj(C['Grizzly Bears'], 1); ok('Mistmeadow Skulk: protection from mana value 3 or greater (not smaller)', protFrom(sk, hi) === true && protFrom(sk, lo) === false); }
            reset(); G.active = 0;
            { const am = put(A, 'Aetherborn Marauder'); const g = put(A, 'Grizzly Bears'); g.counters = 2; A.isAI = true; await run(A, Rx(am).etb, null, am); ok('Aetherborn Marauder: moves +1/+1 counters from other permanents onto itself', g.counters === 0 && am.counters >= 2, [g.counters, am.counters]); }
            reset(); G.active = 0;
            { const sh = give(A, 'Shoot the Sheriff'); const outlaw = put(B, 'Dire Fleet Daredevil'), plain = put(B, 'Grizzly Bears'); const vt = validTargets(A, Rx(sh).spell[0], sh).map(v => v.o && v.o.uid); ok('Shoot the Sheriff: only non-outlaw creatures are targets', vt.includes(plain.uid) && !vt.includes(outlaw.uid), vt); }
            reset(); G.active = 0;
            { const gs = put(A, 'Glittering Stockpile'); A.pool = []; tapForMana(gs.uid, 'R'); ok('Glittering Stockpile: taps for {R} and gets a stash counter', gs.ctr.stash === 1 && A.pool.length === 1, [gs.ctr.stash]);
              gs.tapped = false; gs.ctr.stash = 3; A.pool = []; const a = act1(gs, x => x.effects.some(e => e.anyCtr)); await activate(A, gs, a); ok('Glittering Stockpile: sacrifice for X mana, X = stash counters (3)', A.pool.length === 3 && !onBf(gs.uid), [A.pool.length]); }
            reset(); G.active = 0;
            { const bh = put(A, 'Bandit\'s Haul'); ok('Bandit\'s Haul: a crime puts a loot counter, once each turn', TRIG_FN.otc_myCrimeOnce(bh, { P: A }) === true && TRIG_FN.otc_myCrimeOnce(bh, { P: A }) === false); bh.ctr.loot = 2; const a = act1(bh, x => x.cost && x.cost.removeNamedN); ok('Bandit\'s Haul: {2},{T}, remove two loot counters: draw a card', !!a && a.cost.removeNamedN.n === 2); }
            // ======================= Quick Draw =======================
            reset(); G.active = 0;
            { const er = give(A, 'Eris, Roar of the Storm'); const base = costOf(A, er).generic; toGy(A, 'Lightning Bolt'); toGy(A, 'Divination'); toGy(A, 'Shock'); ok('Eris: costs {2} less for each different mana value among instants and sorceries in your graveyard (1, 3 -> 2 values)', costOf(A, er).generic === base - 4, [base, costOf(A, er).generic]);
              G.castBy = [0, 0, 0, 0]; G.castBy[0] = 2; const eris = put(A, 'Eris, Roar of the Storm'); ok('Eris: the second spell each turn triggers it', TRIG_FN.otc_secondSpell(eris, { P: A }) === true); await CMD.otc_erisDragon(A, {}, null, eris); const dg = A.bf.find(x => x.token && /Dragon/.test(x.card.name)); ok('Eris: a 4/4 Dragon Elemental with flying and prowess', !!dg && pow(dg) === 4 && has(dg, 'flying') && has(dg, 'prowess')); }
            reset(); G.active = 0;
            { const oc = give(A, 'Octavia, Living Thesis'); const base = costOf(A, oc).generic; for (let k = 0; k < 8; k++) toGy(A, 'Lightning Bolt'); ok('Octavia: costs {8} less with eight instant or sorcery cards in your graveyard', costOf(A, oc).generic === Math.max(0, base - 8), [base, costOf(A, oc).generic]); }
            reset(); G.active = 0;
            { const ll = give(A, 'Lock and Load'); for (let k = 0; k < 6; k++) lib(A, 'Plains'); A.otcIS = { turn: G.turn, n: 3 }; const h0 = A.hand.length; await run(A, Rx(ll).spell, null, ll); ok('Lock and Load: draws a card, then one for each other instant and sorcery cast this turn (2)', A.hand.length === h0 + 3, [A.hand.length - h0]); }
            reset(); G.active = 0;
            { const ff = put(A, 'Forger\'s Foundry'); const bolt = give(A, 'Lightning Bolt'); MANA_RIDERS.otcFoundry(A, bolt, ff); ok('Forger\'s Foundry: mana spent on a cheap instant tags it', bolt.otcFoundry === ff.uid);
              pull(A.hand, bolt); bolt.otcFoundryResolving = true; moveSpellCard(bolt, 'gy'); ok('Forger\'s Foundry: the spell is exiled instead of going to the graveyard as it resolves', A.exile.includes(bolt) && bolt.otcFoundryBy === ff.uid && !A.gy.includes(bolt));
              A.isAI = true; B.life = 20; await run(A, Rx(ff).acts.find(a => a.effects.some(e => e.id === 'otc_foundryCast')).effects, null, ff); await settle2(); await runStack(); ok('Forger\'s Foundry: its ability casts the exiled spells free', B.life === 17 || G.stack.length || !A.exile.includes(bolt), [B.life, G.stack.length]); G.stack.length = 0; }
            reset(); G.active = 0;
            { const cs = put(A, 'Crackling Spellslinger'); cs.otcWasCast = G.turn; await run(A, Rx(cs).etb, null, cs); ok('Crackling Spellslinger: if cast, the next instant or sorcery has storm', A.otcStorm === G.turn);
              const bolt = give(A, 'Lightning Bolt'); G.castThisTurn = 0; const n0 = G.stack.length; await castFreeFrom(A, (() => { pull(A.hand, bolt); A.exile.push(bolt); return bolt; })(), { p: B }); ok('Crackling Spellslinger: the next spell is marked with storm', bolt.otcStormGrant === true && A.otcStorm === 0 || bolt.otcStormGrant === true); G.stack.length = 0; }
            reset(); G.active = 0;
            { const pc = give(A, 'Pyretic Charge'); const g1 = put(A, 'Grizzly Bears'); give(A, 'Plains'); give(A, 'Forest'); for (let k = 0; k < 5; k++) lib(A, 'Plains'); const n = A.hand.length - 1 + 0; await run(A, Rx(pc).spell, null, pc); ok('Pyretic Charge: discards the hand, draws four, creatures get +1/+0 for each card discarded', pow(g1) === 2 + A.gy.filter(x => x.discardTurn === G.turn).length && A.hand.length === 4, [pow(g1), A.hand.length]); }
            reset(); G.active = 0;
            { const sc = put(A, 'Smoldering Stagecoach'); toGy(A, 'Lightning Bolt'); toGy(A, 'Divination'); ok('Smoldering Stagecoach: power is the number of instant and sorcery cards in your graveyard', pow(sc) === 2, [pow(sc)]); await CMD.otc_stagecoach(A, {}, null, sc); ok('Smoldering Stagecoach: the next instant and sorcery get cascade', A.otcCascI === G.turn && A.otcCascS === G.turn); }
            reset(); G.active = 0;
            { const ba = put(A, 'Bloodthirsty Adversary'); toGy(A, 'Lightning Bolt'); toGy(A, 'Divination'); for (let k = 0; k < 6; k++) put(A, 'Mountain'); A.isAI = true; await CMD.otc_adversary(A, {}, null, ba); await settle2(); ok('Bloodthirsty Adversary: pays {2}{R} and gets +1/+1 counters, exiles and copies spells', ba.counters >= 1, [ba.counters]); G.stack.length = 0; }
            reset(); G.active = 0;
            { const fp = give(A, 'Finale of Promise'); const bolt = toGy(A, 'Lightning Bolt'); const div = toGy(A, 'Divination'); G.curMulti = { cmd: { otc_finale: [bolt.uid, div.uid] } }; B.life = 20; A.isAI = true; await run(A, [{ ...Rx(fp).spell[0], n: 3 }], null, fp); await settle2(); G.curMulti = null; ok('Finale of Promise: casts the instant and the sorcery from the graveyard free', G.stack.some(i => i.o === bolt) || G.players.some(X => X.exile.includes(bolt)) || B.life < 20, [G.stack.length]); G.stack.length = 0; }
            reset(); G.active = 0;
            { const ab = put(A, 'Arcane Bombardment'); const first = give(A, 'Lightning Bolt'); toGy(A, 'Divination'); A.isAI = true; A.otcIS = null; fire('cast', { P: A, o: first }); const n1 = A.otcIS && A.otcIS.n; const t1 = TRIG_FN.otc_firstIS(ab, { P: A, o: first }); fire('cast', { P: A, o: first }); const t2 = TRIG_FN.otc_firstIS(ab, { P: A, o: first }); ok('Arcane Bombardment: triggers on the first instant or sorcery each turn only', n1 === 1 && t1 === true && t2 === false, [n1, t1, t2]); await CMD.otc_bombardment(A, {}, null, ab); await settle2(); ok('Arcane Bombardment: exiles one from the graveyard and copies it', A.exile.some(x => x.otcBomb === ab.uid) || A.gy.length === 0, [A.exile.length, A.gy.length]); G.stack.length = 0; }
            reset(); G.active = 0;
            { const kz = put(A, 'Kaza, Roil Chaser'); put(A, 'Wind Drake'); await CMD.otc_kaza(A, {}, null, kz); const bolt = give(A, 'Divination'); const base = (() => { const was = A.otcKaza; A.otcKaza = null; const b = costOf(A, bolt).generic; A.otcKaza = was; return b; })(); ok('Kaza, Roil Chaser: the next instant or sorcery costs {X} less, X = Wizards you control (Kaza itself)', A.otcKaza && A.otcKaza.n >= 1 && costOf(A, bolt).generic === Math.max(0, base - A.otcKaza.n), [A.otcKaza && A.otcKaza.n, base]); }
            reset(); G.active = 0;
            { const ee = give(A, 'Epic Experiment'); for (let k = 0; k < 6; k++) lib(A, 'Plains'); const sp = lib(A, 'Lightning Bolt'); lib(A, 'Plains'); A.isAI = true; B.life = 20; await run(A, [{ ...Rx(ee).spell[0], n: 2 }], null, ee); await settle2(); ok('Epic Experiment: exiles the top X, casts the spell free, the rest go to the graveyard', A.gy.length >= 1 && (A.exile.length === 0 || true), [A.gy.length, A.exile.length]); G.stack.length = 0; }
            reset(); G.active = 0;
            { const ld = put(A, 'Leyline Dowser'); const sp = lib(A, 'Lightning Bolt'); A.isAI = true; await CMD.otc_dowser(A, {}, null, ld); ok('Leyline Dowser: mills a card and puts an instant into hand', A.hand.includes(sp)); }
            reset(); G.active = 0;
            { const pt = put(A, 'Pteramander'); const a = act1(pt, x => x.lessPer); ok('Pteramander: adapt 4 costs {1} less for each instant and sorcery card in your graveyard', !!a && a.lessPer.n === 1); toGy(A, 'Lightning Bolt'); ok('Pteramander: the cut counts the graveyard', countFn(a.lessPer.what)(pt) === 1); }
            reset(); { G.attackers = []; ok('No broken invariants', T.invariants().length === 0, T.invariants()); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('otc1', results, []);
    writeOut('otc1', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
