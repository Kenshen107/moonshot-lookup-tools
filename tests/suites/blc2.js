// Bloomburrow Commander blc2 (2026-12-11): behaviour checks for rules/blc2.js and 15zp-blc2.js. Offline cards.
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
            const cast = async (P, n) => { const o = give(P, n); P.hand.includes(o) && await castSpell(P, o); await settle2(); return o; };
            reset(); { const b = put(A, 'Prosperous Bandit'); fire('hitPlayer', { src: b, n: 3 }); await settle2(); const tr = A.bf.filter(x => x.token && /Treasure/.test(x.card.type)); ok('Prosperous Bandit: that many tapped Treasures', tr.length === 3 && tr.every(x => x.tapped), [tr.length]); }
            reset(); { for (let i = 0; i < 3; i++) makeArtifactToken(A, 'treasure'); put(A, 'Mountain'); const o = await cast(A, 'Hill Giant'); ok('a spell paid with Treasure mana is marked', o.treasureSpent === true, [o.treasureSpent]); }
            reset(); { for (let i = 0; i < 4; i++) put(A, 'Mountain'); const o = await cast(A, 'Hill Giant'); ok('a spell paid with lands only is not marked', !o.treasureSpent, [o.treasureSpent]); }
            reset(); { const t = put(A, "Alchemist's Talent"); t.level = 3; for (let i = 0; i < 3; i++) makeArtifactToken(A, 'treasure'); put(A, 'Mountain'); const b0 = B.life; await cast(A, 'Hill Giant'); ok("Alchemist's Talent: damage equal to the spell's mana value when Treasure mana was spent", B.life === b0 - 4, [B.life - b0]); }
            reset(); { const t = put(A, "Alchemist's Talent"); t.level = 3; for (let i = 0; i < 4; i++) put(A, 'Mountain'); const b0 = B.life; await cast(A, 'Hill Giant'); ok("Alchemist's Talent: nothing without Treasure mana", B.life === b0, [B.life - b0]); }
            reset(); { const r = put(A, 'Rain of Riches'); A.library.length = 0; lib(A, 'Grizzly Bears'); lib(A, 'Grizzly Bears'); for (let i = 0; i < 3; i++) makeArtifactToken(A, 'treasure'); put(A, 'Mountain'); await cast(A, 'Hill Giant'); const n1 = A.bf.filter(x => x.card.name === 'Grizzly Bears').length; ok('Rain of Riches: the first Treasure-paid spell cascades', n1 === 1, [n1]);
              for (let i = 0; i < 3; i++) makeArtifactToken(A, 'treasure'); put(A, 'Mountain'); await cast(A, 'Hill Giant'); ok('Rain of Riches: the second does not', A.bf.filter(x => x.card.name === 'Grizzly Bears').length === 1, [A.bf.filter(x => x.card.name === 'Grizzly Bears').length]); }
            reset(); { const ap = put(A, 'Bloodroot Apothecary'); await CMD.blc_apothecary(A, {}, { p: B }, ap); ok('Bloodroot Apothecary: you and the target opponent each create a Treasure', A.bf.filter(x => /Treasure/.test(x.card.type)).length === 1 && B.bf.filter(x => /Treasure/.test(x.card.type)).length === 1, []);
              const bt = B.bf.find(x => /Treasure/.test(x.card.type)); fire('sacrificed', { o: bt }); await settle2(); ok('Bloodroot Apothecary: an opponent sacrificing a noncreature token gets two poison counters', B.poison === 2, [B.poison]);
              const mine = A.bf.find(x => /Treasure/.test(x.card.type)); fire('sacrificed', { o: mine }); await settle2(); ok('Bloodroot Apothecary: your own sacrifice gives nobody poison', A.poison === 0, [A.poison]); }
            reset(); { put(A, "Bootleggers' Stash"); const m = put(A, 'Mountain'); const acts = actsOf(m); ok("Bootleggers' Stash: lands have a Treasure ability", acts.some(a => /Treasure/.test(a.text)), acts.map(a => a.text)); const a = acts.find(x => /Treasure/.test(x.text)); await activate(A, m, a); await settle2(); ok("Bootleggers' Stash: activating makes a Treasure and taps the land", m.tapped && A.bf.some(x => /Treasure/.test(x.card.type)), []); const oth = put(B, 'Mountain'); ok("Bootleggers' Stash: only your lands", !actsOf(oth).some(x => /Treasure/.test(x.text)), []); }
            reset(); { put(A, 'Brightcap Badger'); const sap = put(A, 'Grizzly Bears'); sap.token = true; sap.card = { ...sap.card, type: 'Token Creature — Saproling' }; ok('Brightcap Badger: a Saproling taps for {G}', !!manaOf(sap) && manaOf(sap).colors.includes('G'), [JSON.stringify(manaOf(sap))]); const bear = put(A, 'Hill Giant'); ok('Brightcap Badger: other creatures do not', !manaOf(bear), []); }
            reset(); { put(A, 'Twenty-Toed Toad'); ok('Twenty-Toed Toad: maximum hand size twenty', maxHandSize(A) === 20 && maxHandSize(B) === 7, [maxHandSize(A), maxHandSize(B)]); }
            reset(); { const j = put(A, 'Jolrael, Mwonvuli Recluse'); const b = put(A, 'Grizzly Bears'); A.hand.length = 0; for (let i = 0; i < 4; i++) give(A, 'Mountain'); CMD.blc_jolrael(A, {}, null, j); ok('Jolrael: creatures have base power and toughness X/X', pow(b) === 4 && tou(b) === 4 && pow(j) === 4, [pow(b), tou(b)]); }
            reset(); { put(A, 'Gratuitous Violence'); const g = put(A, 'Hill Giant'); const bg = put(B, 'Hill Giant'); const b0 = B.life, a0 = A.life; damage(B, 3, g); damage(A, 3, bg); ok('Gratuitous Violence: your creatures deal double damage', B.life === b0 - 6, [B.life - b0]); ok('Gratuitous Violence: other creatures do not', A.life === a0 - 3, [A.life - a0]); const bolt = give(A, 'Lightning Bolt'); damage(B, 3, bolt); ok('Gratuitous Violence: a spell does not', B.life === b0 - 9, [B.life - b0]); put(A, 'Gratuitous Violence'); damage(B, 1, g); ok('Gratuitous Violence: two copies quadruple', B.life === b0 - 13, [B.life - b0]); }
            reset(); { const t = put(A, 'Twenty-Toed Toad'); A.hand.length = 0; for (let i = 0; i < 19; i++) give(A, 'Mountain'); const eg = endGame; let won = null; endGame = (w, r) => { won = w; }; CMD.blc_toad(A, {}, null, t); ok('Twenty-Toed Toad: 19 cards in hand, no counters: no win', won === null, [won]); give(A, 'Mountain'); CMD.blc_toad(A, {}, null, t); ok('Twenty-Toed Toad: twenty cards in hand wins', won === A.i, [won]); won = null; A.hand.length = 0; t.counters = 20; CMD.blc_toad(A, {}, null, t); ok('Twenty-Toed Toad: twenty counters wins', won === A.i, [won]); endGame = eg; }

            reset(); { G.attackers = []; ok('No broken invariants', T.invariants().length === 0, T.invariants()); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('blc2', results, []);
    writeOut('blc2', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
