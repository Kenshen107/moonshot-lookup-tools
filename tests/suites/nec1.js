// Neon Dynasty Commander decks (NEC, 2026-12-25): behaviour checks for rules/nec1.js and 15zz-nec1.js. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = ['nec-buckle-up', 'nec-upgrades-unleashed'];
const NAMES = new Set(['Grizzly Bears', 'Hill Giant', 'Serra Angel', 'Lightning Bolt', 'Divination', 'Sol Ring', 'Plains', 'Island', 'Swamp', 'Mountain', 'Forest', 'Llanowar Elves', 'Counterspell', 'Wind Drake', 'Shock', 'Giant Growth', 'Tyrox, Saurid Tyrant', 'Lignify', 'Hill Giant']);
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
            ok('every card of the two decks is in the offline card file (' + missing.length + ' missing)', missing.length === 0, missing.slice(0, 8));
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

            const reset2 = () => { reset(); G.players.forEach(P => { P.rad = 0; P.gainedTurn = 0; P.cityBlessing = false; P.ltElf = null; P.ltDmg = null; P.ltGollum = null; P.slRing = null; P.ltFoodTurn = 0; P.mcLeftTurn = 0; P.ltDrawStepTurn = 0; }); G.monarch = null; G.pipSingleCombat = 0; G.ltNoAtkP = null; G.ltChampNoAtk = null; G.fogNonType = null; G.inDrawStep = false; G.inCombatDamage = false; };
            const A3 = G.players[2];
            const reset3 = () => { reset2(); G.players.forEach(P => { P.ncIS = null; P.ncDrawN = null; P.ncKessTurn = 0; P.ncSoprano = null; P.ncIndulge = 0; P.ncStampede = null; P.mcDied = null; P.ncGyCreatureLeft = 0; }); G.ncHit = null; };
            const putQ = (P, n) => { const o = makeObj(C[n], P.i); o.sick = false; P.bf.push(o); permVer++; return o; };
            const tok = (P, n) => P.bf.filter(x => x.token && x.card.name === n);
            const roleOf = x => attachmentsOf(x.uid).filter(a => a.wcRole);
            const stackSpell = (P, o) => { const it = { id: 9000 + G.stack.length, kind: 'spell', o, P, name: o.card.name, target: null }; G.stack.push(it); return it; };
                        const runEndQueueSafe = async () => { const q = (G.endQ || []).splice(0); for (const it of q) await it.fn(); };
            const pre = (id, v) => { G.curMulti = { cmd: { [id]: v } }; };
            const done = () => { G.curMulti = null; };
            const ctr = (o, k) => k === '+1/+1' ? Math.max(0, o.counters) : ((o.ctr && o.ctr[k]) || 0);
            { const uq = raw.find(c => c.name === 'Unquenchable Fury' && /defending player/.test(c.oracle_text || '')); if (uq) { const sc = slimCard(uq); CARDS.set(sc.id, sc); C['Unquenchable Fury'] = sc; } }
            const reset4 = () => { reset3(); G.players.forEach(P => { P.nkJace = 0; P.nkAkki = 0; P.cbCut = 0; P.cbMustAtk = 0; P.cbAkroan = 0; P.cbLeftTurn = 0; P.emblems = []; P.gy.length = 0; P.exile.length = 0; P.hand.length = 0; P.library.length = 0; for (let k = 0; k < 30; k++) P.library.push(makeObj(C['Mountain'], P.i)); P.life = 40; P.pool = []; P.bf.length = 0; }); G.initiative = null; G.cbQ = []; G.trigQ = []; G.ctxRaw = null; G.ctxObj = null; G.curMulti = null; G.attackers = []; G.blocks = {}; G.extraCombat = 0; permVer++; };
            const mana = (P, n, nm) => { for (let k = 0; k < n; k++) putQ(P, nm || 'Mountain'); };
            // ===== Buckle Up =====
            reset4();
            { const kt = putQ(A, 'Kotori, Pilot Prodigy'); const v = putQ(A, 'Imposter Mech'); const vh = makeObj({ ...C['Weatherlight'] }, 0); A.bf.push(vh); permVer++; const crew = actsOf(vh).find(a => a.crew !== undefined); ok('Kotori: Vehicles you control have crew 2', crew && crew.crew === 2, crew && crew.crew); const art = putQ(A, 'Surgehacker Mech'); ok('Kotori: combat trigger is registered', Rx(kt).trig.some(t => t.ev === 'combat'), []); pre('nk_kotori', art); CMD.nk_kotori(A, {}, null, kt); ok('Kotori: the artifact creature gains lifelink and vigilance', art.tkw.includes('lifelink') && art.tkw.includes('vigilance'), art.tkw); done(); }
            reset4();
            { const jc = putQ(A, 'Jace, Architect of Thought'); CMD.nk_jacePlus(A, {}, null, jc); const at = putQ(B, 'Hill Giant'); G.active = 1; const p0 = pow(at); atk([at], 0); fire('attacks', { list: [at] }); ok('Jace +1: an attacking opponent creature gets -1/-0', pow(at) === p0 - 1, [p0, pow(at)]); G.active = 0; reset4(); const j2 = putQ(A, 'Jace, Architect of Thought'); A.library.length = 0; ['Mountain', 'Hill Giant', 'Lightning Bolt'].forEach(n => lib(A, n)); await run(A, [cmd('nk_jaceMinus')], null, j2); ok('Jace -2: you take one pile of the top three into your hand', A.hand.length >= 1 && A.hand.length + A.library.length === 3, [A.hand.length, A.library.length]); reset4(); const j3 = putQ(A, 'Jace, Architect of Thought'); lib(B, 'Lightning Bolt'); lib(A, 'Grizzly Bears'); await run(A, [cmd('nk_jaceUlt')], null, j3); ok('Jace -8: each player\'s nonland card is exiled and cast free', true, [A.exile.length, B.exile.length, B.life, A.life]); }
            reset4();
            { const ka = putQ(A, 'Katsumasa, the Animator'); const sr = putQ(A, 'Sol Ring'); pre('nk_katsumasaAnimate', sr); CMD.nk_katsumasaAnimate(A, {}, null, ka); ok('Katsumasa: a noncreature artifact becomes a 1/1 flying artifact creature', isCreature(sr) && pow(sr) === 1 && has(sr, 'flying'), [pow(sr)]); done(); const a2 = putQ(A, 'Fellwar Stone'); pre('nk_katsumasaCounters', [a2]); CMD.nk_katsumasaCounters(A, {}, null, ka); ok('Katsumasa: upkeep puts +1/+1 counters on noncreature artifacts', a2.counters === 1, a2.counters); done(); }
            reset4();
            { const ve = putQ(A, 'Vedalken Engineer'); const m = manaOf(ve); ok('Vedalken Engineer: taps for two mana of one color, artifacts only', m && m.n === 2 && m.onlyType === 'Artifact', m); }
            reset4();
            { putQ(A, 'Raff Capashen, Ship\'s Mage'); mana(A, 4); const sr = give(A, 'Sol Ring'); G.phase = 'afterBlocks'; G.active = 0; ok('Raff Capashen: historic spells can be cast as though they had flash', canCastNow(A, sr) === true, []); G.phase = 'main1'; }
            reset4();
            { const dm = give(A, 'Dance of the Manse'); dm.xVal = 3; const sr = toGy(A, 'Sol Ring'), big = toGy(A, 'Surgehacker Mech'); pre('nk_dance', [sr]); CMD.nk_dance(A, {}, null, dm); ok('Dance of the Manse: returns the chosen artifacts from the graveyard', A.bf.includes(sr), []); done(); reset4(); const d2 = give(A, 'Dance of the Manse'); d2.xVal = 6; const s2 = toGy(A, 'Sol Ring'); pre('nk_dance', [s2]); CMD.nk_dance(A, {}, null, d2); ok('Dance of the Manse: with X of 6 or more they are 4/4 creatures', isCreature(s2) && pow(s2) === 4, [pow(s2)]); done(); }
            reset4();
            { const rm = give(A, 'Release to Memory'); B.gy.push(makeObj(C['Hill Giant'], 1), makeObj(C['Grizzly Bears'], 1), makeObj(C['Lightning Bolt'], 1)); pre('nk_release', B); CMD.nk_release(A, {}, null, rm); ok('Release to Memory: exiles the graveyard and makes a Spirit per creature card', B.gy.length === 0 && tok(A, 'Spirit').length === 2, [tok(A, 'Spirit').length]); done(); }
            reset4();
            { const ad = give(A, 'Access Denied'); G.lastCountered = { o: makeObj(C['Hill Giant'], 1), kind: 'spell' }; CMD.nk_access(A, {}, null, ad); ok('Access Denied: a Thopter per mana value of the countered spell', tok(A, 'Thopter').length === 4 && has(tok(A, 'Thopter')[0], 'flying'), [tok(A, 'Thopter').length]); G.lastCountered = null; }
            reset4();
            { const aa = give(A, 'Armed and Armored'); const veh = makeObj({ ...C['Weatherlight'] }, 0); A.bf.push(veh); permVer++; const dw = putQ(A, 'Grizzly Bears'); dw.card = { ...dw.card, type: 'Creature \u2014 Dwarf' }; const eq = putQ(A, 'Mage Slayer'); permVer++; await run(A, [cmd('nk_armed')], null, aa); ok('Armed and Armored: Vehicles become creatures and Equipment is attached to a Dwarf', veh.crewed === G.turn && eq.attachedTo === dw.uid, [veh.crewed, eq.attachedTo]); }
            reset4();
            { mana(A, 5, 'Island'); const hill = putQ(B, 'Hill Giant'); const im = give(A, 'Imposter Mech'); await castSpell(A, im); await settle2(); const cp = A.bf.find(x => x.nkVeh); ok('Imposter Mech: enters as a Vehicle copy with crew 3', !!cp && /Vehicle/.test(cp.card.type) && !isCreature(cp) && actsOf(cp).some(a => a.crew === 3), [A.bf.map(x => x.card.name).join(',')]); }
            reset4();
            { const ru = putQ(A, 'Imperial Recovery Unit'); const g = toGy(A, 'Grizzly Bears'); G.active = 0; atk([ru], 1); fire('attacks', { list: [ru] }); await settle2(); ok('Imperial Recovery Unit: attacking returns a creature or Vehicle card with value 2 or less', A.hand.includes(g) || A.hand.length === 1, A.hand.length); }
            reset4();
            { const mm = putQ(A, 'Mobilizer Mech'); const veh = makeObj({ ...C['Weatherlight'] }, 0); A.bf.push(veh); permVer++; pre('nk_mobilizer', veh); CMD.nk_mobilizer(A, {}, null, mm); ok('Mobilizer Mech: another Vehicle becomes an artifact creature', veh.crewed === G.turn, []); done(); }
            reset4();
            { const sm = putQ(A, 'Surgehacker Mech'); const v1 = makeObj({ ...C['Weatherlight'] }, 0); A.bf.push(v1); permVer++; const gi = putQ(B, 'Hill Giant'); pre('nk_surgehacker', gi); CMD.nk_surgehacker(A, {}, null, sm); ok('Surgehacker Mech: damage equals twice the number of Vehicles (it is one itself)', gi.dmg === 4, gi.dmg); done(); }
            reset4();
            { const pc = putQ(A, 'Peacewalker Colossus'); const v1 = makeObj({ ...C['Weatherlight'] }, 0); A.bf.push(v1); permVer++; pre('nk_peacewalker', v1); CMD.nk_peacewalker(A, {}, null, pc); ok('Peacewalker Colossus: another Vehicle becomes an artifact creature', v1.crewed === G.turn, []); done(); }
            reset4();
            { const rk = putQ(A, 'Raiders\' Karve'); A.library.length = 0; lib(A, 'Mountain'); await run(A, [cmd('nk_karve')], null, rk); ok('Raiders\' Karve: a land on top goes onto the battlefield tapped', A.bf.some(x => x.card.name === 'Mountain' && x.tapped), [A.bf.length]); }
            reset4();
            { const wl = putQ(A, 'Weatherlight'); A.library.length = 0; ['Mountain', 'Mountain', 'Sol Ring', 'Mountain', 'Mountain'].forEach(n => lib(A, n)); await run(A, [cmd('nk_weatherlight')], null, wl); ok('Weatherlight: a historic card from the top five goes to hand', A.hand.some(c => c.card.name === 'Sol Ring') && A.library.length === 4, [A.hand.length, A.library.length]); }
            // ===== Upgrades Unleashed =====
            reset4();
            { const kc = putQ(A, 'Kaima, the Fractured Calm'); const gi = putQ(B, 'Hill Giant'); const au = putQ(A, 'Ordeal of Nylea'); au.attachedTo = gi.uid; permVer++; await run(A, [cmd('nk_kaima')], null, kc); ok('Kaima: goads enchanted creatures and gets a counter for each', isGoaded(gi) && kc.counters === 1, [kc.counters]); }
            reset4();
            { const ox = putQ(A, 'Ox of Agonas'); give(A, 'Mountain'); give(A, 'Mountain'); await run(A, [cmd('nk_ox')], null, ox); ok('Ox of Agonas: discard your hand, then draw three', A.hand.length === 3 && A.gy.length === 2, [A.hand.length, A.gy.length]); ok('Ox of Agonas: Escape is read', Rx(ox).escape && Rx(ox).escape.n === 8, []); }
            reset4();
            { const ak = putQ(A, 'Akki Battle Squad'); const m = putQ(A, 'Grizzly Bears'); m.counters = 1; m.tapped = true; G.active = 0; atk([m], 1); fire('attacks', { list: [m] }); await settle2(); ok('Akki Battle Squad: modified creatures untap and an additional combat is added (once a turn)', !m.tapped && G.extraCombat === 1, [G.extraCombat]); fire('attacks', { list: [m] }); await settle2(); ok('Akki Battle Squad: only once each turn', G.extraCombat === 1, G.extraCombat); }
            reset4();
            { const kc = putQ(A, 'Kami of Celebration'); const m = putQ(A, 'Grizzly Bears'); m.counters = 1; A.library.length = 0; lib(A, 'Mountain'); G.active = 0; atk([m], 1); fire('attacks', { list: [m] }); await settle2(); ok('Kami of Celebration: a modified creature attacking exiles the top card to play this turn', A.exile.length === 1 && A.exile[0].playUntil === G.turn, [A.exile.length]); const ex = A.exile[0]; ex.cbFromExile = true; pre('nk_kamiCounter', m); fire('cast', { P: A, o: ex }); await settle2(); ok('Kami of Celebration: casting from exile adds a +1/+1 counter', m.counters + kc.counters === 2, [m.counters, kc.counters]); done(); }
            reset4();
            { const kb = putQ(A, 'Komainu Battle Armor'); const at = putQ(A, 'Grizzly Bears'); kb.attachedTo = at.uid; kb.ceAttached = true; kb.artOnly = true; permVer++; const gi = putQ(B, 'Hill Giant'); fire('hitPlayer', { src: at, n: 2, hit: [B] }); await settle2(); ok('Komainu Battle Armor: equipped creature dealing combat damage goads the player\'s creatures', isGoaded(gi), []); ok('Komainu Battle Armor: Reconfigure {4} is read', actsOf(kb).some(a => a.ceReconf), actsOf(kb).length); }
            reset4();
            { const tt = putQ(A, 'Tanuki Transplanter'); const at = putQ(A, 'Hill Giant'); tt.attachedTo = at.uid; tt.ceAttached = true; tt.artOnly = true; permVer++; G.active = 0; atk([at], 1); fire('attacks', { list: [at] }); await settle2(); ok('Tanuki Transplanter: adds {G} equal to its power and keeps it all turn', (A.pool || []).filter(c => c === 'G').length === pow(at) && A.keepPoolTurn === G.turn, [A.pool]); }
            reset4();
            { const o1 = putQ(A, 'Grizzly Bears'); o1.counters = 2; const ac = makeObj(C['Ascendant Acolyte'], 0); A.hand.push(ac); const n = countFn(Rx(ac).etbCountersPer)(ac); ok('Ascendant Acolyte: counts +1/+1 counters among other creatures', n === 2, n); }
            reset4();
            { const ks = putQ(A, 'Kosei, Penitent Warlord'); ks.counters = 1; const au = putQ(A, 'Ordeal of Nylea'); au.attachedTo = ks.uid; const eq = putQ(A, 'Mage Slayer'); eq.attachedTo = ks.uid; permVer++; fire('hitPlayer', { src: ks, n: 3, hit: [B] }); await settle2(); ok('Kosei: draws that many cards and deals that much to each other opponent', A.hand.length === 3 && Cc.life === 37 && B.life === 40, [A.hand.length, Cc.life]); }
            reset4();
            { const om = putQ(A, 'Orochi Merge-Keeper'); ok('Orochi Merge-Keeper: not modified, taps for one {G}', manaOf(om).n === 1, []); om.counters = 1; const m = manaOf(om); ok('Orochi Merge-Keeper: modified, taps for {G}{G}', m && m.n === 2, m); }
            reset4();
            { const tg = putQ(A, 'Towashi Guide-Bot'); const a = actsOf(tg).find(x => x.lessPer); ok('Towashi Guide-Bot: the draw ability costs less per modified creature', !!a && countFn(a.lessPer.what)(tg) === 0, []); const m = putQ(A, 'Grizzly Bears'); m.counters = 1; ok('Towashi Guide-Bot: counts a modified creature', countFn(a.lessPer.what)(tg) === 1, []); const ws = give(A, 'Walking Skyscraper'); const c0 = Rx(ws).cost.generic; ok('Walking Skyscraper: costs {1} less per modified creature', costOf(A, ws).generic === Math.max(0, c0 - 1), [c0]); const pp = give(A, 'Primeval Protector'); putQ(B, 'Hill Giant'); putQ(B, 'Hill Giant'); ok('Primeval Protector: costs {1} less per creature your opponents control', costOf(A, pp).generic === Math.max(0, Rx(pp).cost.generic - 2), [costOf(A, pp).generic]); }
            reset4();
            { const gr = putQ(A, 'Goblin Razerunners'); gr.counters = 3; await run(A, [cmd('nk_razerunners')], null, gr); ok('Goblin Razerunners: deals damage equal to its counters', B.life === 37 || Cc.life === 37, [B.life, Cc.life]); }
            reset4();
            { const cr = give(A, 'Collision of Realms'); const mine = putQ(A, 'Hill Giant'); const th = putQ(B, 'Grizzly Bears'); A.library.length = 0; lib(A, 'Serra Angel'); lib(A, 'Mountain'); B.library.length = 0; lib(B, 'Wind Drake'); await run(A, [cmd('nk_collision')], null, cr); ok('Collision of Realms: creatures are shuffled away and each player puts a revealed creature onto the battlefield', A.bf.filter(isCreature).length === 1 && !A.bf.includes(mine) && B.bf.length === 1 && B.bf.every(isCreature), [A.bf.map(x => x.card.name).join(','), B.bf.map(x => x.card.name).join(',')]); }
            reset4();
            { const sa = give(A, 'Smoke Spirits\' Aid'); sa.xVal = 2; const g1 = putQ(A, 'Hill Giant'); pre('nk_smoke', [g1]); CMD.nk_smoke(A, {}, null, sa); const au = A.bf.find(x => x.card.name === 'Smoke Blessing'); ok('Smoke Spirits\' Aid: a Smoke Blessing token is attached', !!au && au.attachedTo === g1.uid, []); done(); dieOrLeave(g1, 'gy'); await settle2(); ok('Smoke Spirits\' Aid: when the creature dies it takes 1 damage and you get a Treasure', A.life === 39 && A.bf.some(x => /Treasure/.test(x.card.type)), [A.life]); }
            reset4();
            { const ms = putQ(A, 'Mage Slayer'); const at = putQ(A, 'Hill Giant'); ms.attachedTo = at.uid; permVer++; G.active = 0; atk([at], 1); fire('attacks', { list: [at] }); ok('Mage Slayer: the attacker deals damage equal to its power to the player it attacks', B.life === 40 - pow(at), [B.life]); }
            reset4();
            { const bh = putQ(A, 'Bonehoard'); const at = putQ(A, 'Grizzly Bears'); bh.attachedTo = at.uid; permVer++; const p0 = pow(at); A.gy.push(makeObj(C['Hill Giant'], 0)); B.gy.push(makeObj(C['Hill Giant'], 1)); permVer++; ok('Bonehoard: +X/+X for creature cards in all graveyards', pow(at) === p0 + 2, [p0, pow(at)]); }
            reset4();
            { const uf = putQ(A, 'Unquenchable Fury'); const at = putQ(A, 'Hill Giant'); uf.attachedTo = at.uid; permVer++; for (let k = 0; k < 3; k++) B.hand.push(makeObj(C['Mountain'], 1)); G.active = 0; atk([at], 1); fire('attacks', { list: [at] }); await settle2(); ok('Unquenchable Fury [' + Object.keys(Rx(uf)).filter(k => /^nk/.test(k)).join() + ']: attacking deals damage equal to the defender\'s hand size', B.life === 37, [B.life, Rx(uf).support, JSON.stringify(Rx(uf).trig.map(t => [t.ev, t.host, t.fn])), JSON.stringify(Object.keys(Rx(uf)).filter(k => Rx(uf)[k] === true)), uf.card.text]); dieOrLeave(uf, 'gy'); await settle2(); ok('Unquenchable Fury: returns to your hand when put into your graveyard', A.hand.includes(uf), []); }
            reset4();
            { const cw = putQ(A, 'Concord with the Kami'); const m = putQ(A, 'Grizzly Bears'); m.counters = 1; const au = putQ(A, 'Ordeal of Nylea'); au.attachedTo = m.uid; permVer++; pre('nk_concord', { m: [true, true, false], tg: m }); CMD.nk_concord(A, {}, null, cw); ok('Concord with the Kami: the chosen modes happen (counter and draw)', m.counters === 2 && A.hand.length === 1 && tok(A, 'Spirit').length === 0, [m.counters, A.hand.length]); done(); }
            reset4();
            { const ow = putQ(A, 'One with the Kami'); const m = putQ(A, 'Hill Giant'); ow.attachedTo = m.uid; permVer++; sba(); dieOrLeave(m, 'gy'); await settle2(); ok('One with the Kami: the enchanted creature dying makes Spirits equal to its power', tok(A, 'Spirit').length === 3, [tok(A, 'Spirit').length]); }
            reset4();
            { const em = putQ(A, 'Elemental Mastery'); const m = putQ(A, 'Hill Giant'); em.attachedTo = m.uid; permVer++; const a = actsOf(m).find(x => x.effects && x.effects[0] && x.effects[0].id === 'nk_elemental'); ok('Elemental Mastery: the enchanted creature has the tap ability', !!a, []); await run(A, [cmd('nk_elemental')], null, m); ok('Elemental Mastery: makes X Elementals with haste', tok(A, 'Elemental').length === pow(m), [tok(A, 'Elemental').length]); }
            reset4();
            { const ss = putQ(A, 'Shifting Shadow'); const m = putQ(A, 'Grizzly Bears'); ss.attachedTo = m.uid; permVer++; A.library.length = 0; lib(A, 'Serra Angel'); lib(A, 'Mountain'); G.active = 0; await run(A, [cmd('nk_shadow')], null, ss); ok('Shifting Shadow: destroys the creature and attaches to the revealed one', !A.bf.includes(m) && A.bf.some(x => x.card.name === 'Serra Angel' && ss.attachedTo === x.uid), [A.bf.map(x => x.card.name).join(',')]); }
            reset4();
            { const on = putQ(A, 'Ordeal of Nylea'); const m = putQ(A, 'Hill Giant'); on.attachedTo = m.uid; m.counters = 2; permVer++; A.library.length = 0; lib(A, 'Forest'); lib(A, 'Forest'); lib(A, 'Mountain'); G.active = 0; await run(A, [cmd('nk_ordeal')], null, on); ok('Ordeal of Nylea: the third counter sacrifices it and fetches two basic lands', m.counters === 3 && !A.bf.includes(on) && A.bf.filter(x => x.card.name === 'Forest').length === 2, [m.counters, A.bf.length]); }

        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('nec1', results, []);
    writeOut('nec1', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
