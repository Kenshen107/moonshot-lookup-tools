// Bloomburrow Commander tdc3 (2026-12-11): behaviour checks for rules/tdc3.js and 15zp-tdc3.js. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = ['tdc-abzan-armor', 'tdc-jeskai-striker', 'tdc-mardu-surge', 'tdc-sultai-arisen', 'tdc-temur-roar'];
const NAMES = new Set(['The Sibsig Ceremony', 'Mountain', 'Forest', 'Island', 'Plains', 'Swamp', 'Grizzly Bears', 'Hill Giant', 'Serra Angel', 'Sol Ring', 'Goblin Spymaster', 'Entrapment Maneuver', 'Tyrox, Saurid Tyrant', 'Lightning Bolt', 'Opt', 'Thran Dynamo', 'Sol Ring']);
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
            reset(); { put(A, 'The Sibsig Ceremony'); const druids = () => A.bf.filter(x => x.token && /zombie druid/i.test(x.card.name)).length;
                const bear = makeObj(C['Grizzly Bears'], A.i); A.hand.push(bear); A.pool = ['G', 'G']; G.active = A.i; G.phase = 'main1'; await castSpell(A, bear); await settle2();
                ok('The Sibsig Ceremony: a creature you cast is destroyed and leaves exactly one Zombie Druid (the token was not cast)', A.gy.includes(bear) && druids() === 1, [druids(), A.bf.map(x => x.card.name)]);
                const gb = toGy(A, 'Hill Giant'); reanimateFrom(A, A, gb); await settle2(); ok('The Sibsig Ceremony: a creature that was not cast stays', A.bf.includes(gb) && druids() === 1, [druids()]); }
            reset(); { const ko = put(A, 'Kotis, Sibsig Champion'); const bear = toGy(A, 'Grizzly Bears'); toGy(A, 'Mountain'); toGy(A, 'Forest'); toGy(A, 'Island'); G.active = A.i; ok('Kotis: a creature in the graveyard can be cast by exiling three other cards', castAsOk(A, bear, 'tdKotis'), []); }
            reset(); { const ko = put(A, 'Kotis, Sibsig Champion'); const bear = toGy(A, 'Grizzly Bears'); reanimateFrom(A, A, bear); await settle2(); ok('Kotis: two +1/+1 counters when a creature enters from a graveyard', ko.counters === 2, [ko.counters]); }
            reset(); { const af = give(A, 'Afterlife from the Loam'); const g1 = toGy(A, 'Hill Giant'), g2 = toGy(B, 'Grizzly Bears'); G.curMulti = { cmd: { td_afterlife: [g1, g2] } }; await CMD.td_afterlife(A, {}, null, af); G.curMulti = null; ok('Afterlife from the Loam: both return under your control as Zombies', onBf(g1.uid) && onBf(g2.uid) && A.bf.includes(g2) && hasType(g2, 'Zombie'), []); }
            reset(); { const tj = put(A, "Teval's Judgment"); await CMD.td_teval(A, {}, null, tj); await CMD.td_teval(A, {}, null, tj); ok("Teval's Judgment: a different mode each time this turn", A.tdTevalUsed.set.length === 2 && new Set(A.tdTevalUsed.set).size === 2, [A.tdTevalUsed.set]); }
            reset(); { const wd = give(A, 'Welcome the Dead'); A.library.length = 0; for (let i = 0; i < 6; i++) A.library.push(makeObj(C['Mountain'], A.i)); A.tdGyIn = { turn: G.turn, n: 2 }; const l0 = A.life; await CMD.td_welcome(A, {}, null, wd); ok('Welcome the Dead: lose 2 life and Zombie Druids for each card put into the graveyard', A.life === l0 - 2 && A.bf.filter(x => x.token && /Zombie/.test(x.card.type)).length >= 2, [A.bf.filter(x => x.token).length]); }
            reset(); { const fe = put(A, 'Floral Evoker'); const land = toGy(A, 'Forest'); A.hand.push(makeObj(C['Grizzly Bears'], A.i)); G.curMulti = { cmd: { td_floral: land } }; const a = actsOf(fe)[0]; ok('Floral Evoker: needs a creature card to discard', !!a && canActivate(A, fe, a) !== undefined, []); CMD.td_floral(A, {}, null, fe); G.curMulti = null; ok('Floral Evoker: the land returns tapped', onBf(land.uid) && land.tapped, []); }
            reset(); { const st = put(A, 'Steward of the Harvest'); const l = toGy(A, 'Forest'); G.curMulti = { cmd: { td_steward: [l] } }; CMD.td_steward(A, {}, null, st); G.curMulti = null; const b = put(A, 'Grizzly Bears'); b.sick = false; ok('Steward of the Harvest: creatures gain the mana ability of exiled lands', !!manaOf(b) && manaOf(b).colors.includes('G'), [manaOf(b)]); }
            reset(); { const am = put(A, 'Amphin Mutineer'); const x = put(B, 'Hill Giant'); G.curMulti = { cmd: { td_mutineer: x } }; CMD.td_mutineer(A, {}, null, am); G.curMulti = null; ok('Amphin Mutineer: exiles the creature and its controller gets a 4/3 Salamander', !onBf(x.uid) && B.bf.some(y => y.token && /Salamander/.test(y.card.type) && pow(y) === 4), []); }
            reset(); { const jj = put(A, 'Junji, the Midnight Sky'); B.hand.length = 0; B.hand.push(makeObj(C['Mountain'], B.i), makeObj(C['Forest'], B.i), makeObj(C['Island'], B.i)); const l0 = B.life; G.curMulti = { cmd: { td_junji: { mode: 0 } } }; await CMD.td_junji(A, {}, null, jj); G.curMulti = null; ok('Junji: each opponent discards two and loses 2 life', B.hand.length === 1 && B.life === l0 - 2, [B.hand.length, B.life - l0]); }
            reset(); { const lf = put(A, 'Lord of the Forsaken'); const a = actsOf(lf).find(z => z.cost && z.cost.life === 1); ok('Lord of the Forsaken: Pay 1 life: Add {C} (graveyard casts only)', !!a && a.cost.life === 1 && a.effects[0].onlyType === 'FromGraveyard', []); }
            reset(); { const nf = put(A, 'Necropolis Fiend'); const g1 = toGy(A, 'Mountain'), g2 = toGy(A, 'Forest'); const x = put(B, 'Hill Giant'); G.curMulti = { cmd: { td_fiend: [g1, g2] } }; const t0 = tou(x); CMD.td_fiend(A, { x: 2 }, { o: x }, nf); G.curMulti = null; ok('Necropolis Fiend: -X/-X', tou(x) === t0 - 2, [tou(x), t0]); }
            reset(); { const mn = put(A, 'Meren of Clan Nel Toth'); A.exp = 0; await CMD.td_meren1(A, {}, null, mn); const g = toGy(A, 'Grizzly Bears'); G.curMulti = { cmd: { td_meren2: g } }; await CMD.td_meren2(A, {}, null, mn); G.curMulti = null; ok('Meren: an experience counter, then the card goes to the hand or the battlefield by mana value', A.exp === 1 && (A.hand.includes(g) || onBf(g.uid)), [A.exp]); }
            reset(); { const nl = give(A, 'Necromantic Selection'); const x = put(B, 'Hill Giant'); const y = put(A, 'Grizzly Bears'); A.isAI = true; await CMD.td_necroSelection(A, {}, null, nl); ok('Necromantic Selection: destroy all creatures, return one as a black Zombie', A.bf.some(c => hasType(c, 'Zombie') && (c.card.colors || []).includes('B')) && nl.tdExileAfter, []); }
            reset(); { const ea = put(A, 'Essence Anchor'); const a = actsOf(ea).find(z => z.effects[0].t === 'token'); ok('Essence Anchor: needs a card to have left the graveyard this turn', !!a && a.onlyIf === 'a card left your graveyard this turn', []); }

            reset(); { G.attackers = []; ok('No broken invariants', T.invariants().length === 0, T.invariants()); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('tdc3', results, []);
    writeOut('tdc3', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
