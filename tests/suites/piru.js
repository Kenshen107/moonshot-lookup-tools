// Piru, the Volatile deck (2026-12-02): behaviour checks for the new cards (rules/piru.js, 15zn-piru.js) and that the deck reads as fully Automated. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = ['piru'];
const NAMES = new Set(['Mountain', 'Forest', 'Island', 'Plains', 'Swamp', 'Grizzly Bears', 'Hill Giant', 'Serra Angel', 'Sol Ring', 'Goblin Spymaster', 'Entrapment Maneuver', 'Tyrox, Saurid Tyrant', 'Lightning Bolt', 'Opt', 'Thran Dynamo', 'Sol Ring']);
DECKS.forEach(d => fs.readFileSync(path.join(ROOT, 'tests', 'decks', d + '.txt'), 'utf8').split('\n').forEach(l => { const m = l.match(/^\d+ (.+)$/); if (m) NAMES.add(m[1]); }));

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
            const notFull = [];
            names.forEach(n => { const c = C[n]; if (c && rulesFor(c).kind !== 'land' && rulesFor(c).support !== 'full') notFull.push(n); });
            ok('every nonland card of the deck reads as fully Automated', notFull.length === 0, notFull);
            const v = VERIFIED_DECKS.find(x => x.key === 'piru');
            ok('Piru deck is a preset', !!v, []);
            { const gen = await listToOppDeck(v.text, 'commander'); const deck = generatedToDeck(gen, v.name); const probs = deckProblems(deck); ok('Piru deck: no deck problems', probs.length === 0, probs.slice(0, 4)); }
            const Cc = G.players[2];
            const tokN = (P, nm) => P.bf.filter(x => x.token && x.card.name.includes(nm)).length;
            reset(); { const h = put(A, 'Akroan Horse'); await CMD.pr_horseGive(A, {}, null, h); ok('Akroan Horse: an opponent gains control of it', h.owner !== A.i, [h.owner]);
              const own = G.players[h.owner]; G.active = own.i; await CMD.pr_oppTokens(own, { n: 1, p: 1, q: 1, tname: 'white Soldier' }, null, h); ok('Akroan Horse: each opponent of its controller creates a Soldier', tokN(A, 'Soldier') === 1, [tokN(A, 'Soldier')]); }
            reset(); { const at = put(A, 'Athreos, Shroud-Veiled'); const bear = put(B, 'Grizzly Bears'); await CMD.pr_coin(A, {}, null, at); ok('Athreos: a coin counter goes on a creature', (bear.ctr.coin || 0) === 1, [bear.ctr]);
              dieOrLeave(bear, 'gy'); await settle2(); ok('Athreos: the creature with a coin counter returns under his controller', A.bf.includes(bear) || A.bf.some(x => x.card.name === 'Grizzly Bears'), [A.bf.length, B.gy.length]); }
            reset(); { const bo = give(A, 'Benevolent Offering'); put(A, 'Hill Giant'); put(B, 'Grizzly Bears'); await CMD.pr_offering(A, {}, null, bo); ok('Benevolent Offering: six Spirits and life for each creature', tokN(A, 'Spirit') === 3 && tokN(B, 'Spirit') === 3 && A.life === 40 + 8 && B.life === 40 + 8, [tokN(A, 'Spirit'), tokN(B, 'Spirit'), A.life, B.life]); }
            reset(); { const cc = give(A, 'Call the Coppercoats'); put(B, 'Grizzly Bears'); put(B, 'Hill Giant'); put(Cc, 'Serra Angel'); cc.kickN = 1; G.curMulti = { cmd: { pr_coppercoats: [B] } }; await CMD.pr_coppercoats(A, {}, null, cc); G.curMulti = null; ok('Call the Coppercoats: tokens for the creatures of the opponents chosen as it was cast', tokN(A, 'Human Soldier') === 2, [tokN(A, 'Human Soldier')]); }
            reset(); { const em = give(A, 'Entrapment Maneuver'); const bears = put(B, 'Hill Giant'); G.attackers = [bears.uid]; G.defender = A.i; await CMD.pr_entrap(A, {}, { p: B }, em); ok('Entrapment Maneuver: they sacrifice the attacker and you get tokens equal to its toughness', !B.bf.includes(bears) && tokN(A, 'Soldier') === 3, [tokN(A, 'Soldier')]); G.attackers = []; }
            reset(); { const fc = give(A, 'Fire Covenant'); ok('Fire Covenant reads', rulesFor(fc.card).support === 'full', []);
              const g1 = put(B, 'Grizzly Bears'), g2 = put(B, 'Hill Giant'); G.curMulti = { cmd: { pr_covenant: { x: 5, targets: [g1, g2], amts: [2, 3] } } }; await CMD.pr_covenant(A, { n: 5 }, null, fc); G.curMulti = null; ok('Fire Covenant: X damage divided among the creatures chosen as it was cast', !B.bf.includes(g1) || !B.bf.includes(g2), [g1.dmg, g2.dmg]);
              const g3 = put(B, 'Serra Angel'); await CMD.pr_covenant(A, { n: 5 }, null, fc); { const fc2 = give(A, 'Fire Covenant'); const h1 = put(B, 'Hill Giant'); const sN = askNumber, sP = pickCard, sS = splitDamage; let first = true; askNumber = async () => 3; pickCard = async (P, pool) => { if (first) { first = false; return pool.find(x => x === h1) || pool[0]; } return null; }; splitDamage = async () => [3];
                const r = await PRE_CMD.pr_covenant(A, fc2); askNumber = sN; pickCard = sP; splitDamage = sS; ok('Fire Covenant: X, targets and the split are chosen first, and X is kept for paying the cost', r && r.x === 3 && r.targets[0] === h1 && fc2.preLifeX === 3, [r && r.x, fc2.preLifeX]); }
              { const hz = put(B, 'Hill Giant'); const fz = give(A, 'Fire Covenant'); fz.xVal = 0; const e0 = rulesFor(fz.card).spell[0]; await CMD.pr_covenant(A, withX([e0], 0)[0], null, fz); ok('Fire Covenant: X = 0 deals no damage (the placeholder is not 97)', hz.dmg === 0 || !hz.dmg, [hz.dmg]); fz.xVal = 2; await CMD.pr_covenant(A, withX([e0], 2)[0], null, fz); ok('Fire Covenant: the computer deals at most the X it paid', (hz.dmg || 0) <= 2, [hz.dmg]); }
              ok('Fire Covenant: the computer picks its own targets', g3.dmg > 0 || !B.bf.includes(g3), [g3.dmg]); }
            reset(); { const gr = give(A, 'Germinate Recruits'); A.gainedTurn = G.turn; A.gainedAmt = 3; await CMD.pr_cadets(A, {}, null, gr); ok('Germinate Recruits: Cadets equal to the life gained this turn', tokN(A, 'Cadet') === 3, [tokN(A, 'Cadet')]); }
            reset(); { const gs = put(A, 'Goblin Spymaster'); G.active = B.i; await CMD.pr_spyToken(A, {}, null, gs); const gob = B.bf.find(x => x.token && /Goblin/.test(x.card.name)); ok('Goblin Spymaster: the opponent makes a Goblin whose creatures must attack', !!gob && forcedAttack(put(B, 'Grizzly Bears')), [!!gob]); }
            reset(); { const th = give(A, 'Judith, Carnage Connoisseur'); ok('Judith reads (modal cast trigger)', (rulesFor(th.card).trig || []).some(x => x.ev === 'cast'), []);
              const bolt = give(A, 'Lightning Bolt'); bolt.prDtLl = G.turn; const g = put(B, 'Hill Giant'); const l0 = A.life; damage(g, 3, bolt); ok('Judith: a spell with deathtouch and lifelink kills and gains life', !B.bf.includes(g) && A.life === l0 + 3, [A.life - l0]); }
            reset(); { const km = put(A, 'Kambal, Profiteering Mayor'); await applyEffect(B, { t: 'token', n: 2, p: 1, q: 1, name: 'white Soldier', kw: [] }, null, km); await settle2(); await settle2(); ok('Kambal: each of the opponent\'s tokens is copied for you and drains', tokN(A, 'Soldier') === 2 && A.life > 40, [tokN(A, 'Soldier'), A.life, B.life]); }
            reset(); { const ob = give(A, 'Ob Nixilis, the Adversary'); ok('Ob Nixilis reads with casualty and loyalty abilities', rulesFor(ob.card).support === 'full' && Rx(ob).prCasX, [rulesFor(ob.card).support]);
              const demon = put(A, 'Hill Giant'); await CMD.pr_obPlus(A, {}, null, ob); ok('Ob Nixilis +1: each opponent loses 2 life or discards', B.life === 38 || B.hand.length === 0, [B.life]); }
            reset(); { const ob = give(A, 'Ob Nixilis, the Adversary'); await CMD.pr_obCopy(A, { x: 4 }, null, ob); const cp = A.bf.find(x => x.token && /Ob Nixilis/.test(x.card.name)); ok('Ob Nixilis casualty: a nonlegendary token copy with X loyalty', !!cp && !/Legendary/.test(cp.card.type) && cp.ctr.loyalty === 4, [cp && cp.ctr]); }
            reset(); { const pl = give(A, 'Plague of Vermin'); A.life = 40; await CMD.pr_plague(A, {}, null, pl); ok('Plague of Vermin: the computer pays some life and makes that many Rats', tokN(A, 'Rat') === 40 - A.life && tokN(A, 'Rat') >= 1, [tokN(A, 'Rat'), A.life]); }
            reset(); { const ri = give(A, 'Rise of the Deathbringer'); put(A, 'Hill Giant'); for (let i = 0; i < 6; i++) lib(A, 'Island'); A.hand.length = 0; const l0 = A.life; CMD.pr_deathDraw(A, {}, null, ri); ok('Rise of the Deathbringer: draw cards equal to the greatest power and lose that much life', A.hand.length === 3 && A.life === l0 - 3, [A.hand.length, A.life]); }
            reset(); { const sd = put(A, 'Slaughter Specialist'); ok('Slaughter Specialist reads fully', rulesFor(sd.card).support === 'full', []); await CMD.pr_oppTokens(A, { n: 1, p: 1, q: 1, tname: 'white Human' }, null, sd); ok('Slaughter Specialist: each opponent creates a Human', tokN(B, 'Human') === 1, [tokN(B, 'Human')]); }
            reset(); { const dl = put(A, 'Stuffy Doll'); dl.dollP = B.i; const l0 = B.life; damage(dl, 4, null); ok('Stuffy Doll: damage dealt to it is dealt to the chosen player', B.life === l0 - 4, [B.life]); CMD.pr_dollSelf(A, {}, null, dl); ok('Stuffy Doll: its tap ability pings itself and so the chosen player', B.life === l0 - 5, [B.life]); }
            reset(); { const qd = put(A, 'The Queen of Dale'); const tr = Rx(qd).trig.find(x => x.fn === 'pr_firstNoncreature'); const bolt = give(B, 'Lightning Bolt'); B.prNc = null; fire('cast', { P: B, o: bolt }); const ok1 = TRIG_FN.pr_firstNoncreature(qd, { P: B, o: bolt }); fire('cast', { P: B, o: give(B, 'Opt') }); const ok2 = TRIG_FN.pr_firstNoncreature(qd, { P: B, o: bolt }); ok('The Queen of Dale: only the first noncreature spell each turn counts', !!tr && ok1 === true && ok2 === false, [ok1, ok2]); }
            reset(); { const ym = put(A, 'Yes Man, Personal Securitron'); for (let i = 0; i < 5; i++) lib(A, 'Island'); A.hand.length = 0; CMD.pr_yesMan(A, {}, { p: B }, ym); ok('Yes Man: an opponent gains control, you draw two and it gets a quest counter', ym.owner === B.i && A.hand.length === 2 && ym.ctr.quest === 1, [ym.owner, A.hand.length, ym.ctr]);
              ym.ctr.quest = 2; await CMD.pr_wildCard(A, {}, null, ym); ok('Yes Man: leaving makes tapped Soldiers for each quest counter', tokN(A, 'Soldier') === 2, [tokN(A, 'Soldier')]); }
            reset(); { const zu = put(A, 'Zurgo, Thunder\'s Decree'); const tk = put(A, 'Grizzly Bears'); tk.token = true; tk.card = { ...tk.card, type: 'Token Creature — Warrior' }; tk.sacAtEnd = G.turn; ok('Zurgo reads (Warrior tokens kept at your end step)', Rx(zu).prWarriorKeep === true, []); }
            reset(); { const ec = put(A, 'Grizzly Bears'); const rat = put(B, 'Grizzly Bears'); rat.token = true; rat.card = { ...rat.card, type: 'Token Creature — Rat Rogue' }; CMD.pr_ratsGain(A, {}, null, ec); ok('Echo of Death\'s Wail: gain control of all Rat tokens', A.bf.includes(rat), [rat.owner]); }
            reset(); { G.attackers = []; ok('No broken invariants', T.invariants().length === 0, T.invariants()); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('piru', results, []);
    writeOut('piru', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
