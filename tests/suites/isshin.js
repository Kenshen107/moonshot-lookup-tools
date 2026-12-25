// The "Isshin War Drums" verified deck: attack triggers really happen twice with Isshin out.
'use strict';
const fs = require('fs'); const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');
(async () => {
    const h = await launch({ profileDir: undefined });
    await h.ctx.route('http://spellslinger.test/__cards.json', r => r.fulfill({ status: 200, contentType: 'application/json', body: fs.readFileSync(path.join(ROOT, 'tests', 'data', 'cards_all.json')) }));
    const { page, errors } = await openTestPage(h.ctx, h.server); await installHelpers(page);
    const list = fs.readFileSync(path.join(ROOT, 'tests', 'decks', 'isshin-war-drums.txt'), 'utf8');
    const r = await page.evaluate(async (list) => {
        const out = []; const ok = (l, c, d) => out.push([l, !!c, d]);
        try {
            const raw = await (await fetch('/__cards.json')).json(); const C = {};
            const names = list.split('\n').map(l => l.replace(/^\d+\s+/, '').trim()).filter(n => n && !n.startsWith('#')).concat(['Island']);
            raw.forEach(c => { if (names.includes(c.name) && !C[c.name] && c.type_line) { const sc = slimCard(c); CARDS.set(sc.id, sc); C[c.name] = sc; } });
            const v = VERIFIED_DECKS.find(d => d.key === 'isshin');
            const norm = s => s.split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#')).sort().join('|');
            ok('the starter deck matches tests/decks/isshin-war-drums.txt', v && norm(v.text) === norm(list));
            const mk = () => ({ name: 'T', format: 'commander', commander: C['Isshin, Two Heavens as One'], entries: [{ card: C['Island'], n: 98 }], source: 'test' });
            const reset = async () => {
                await newGame(mk(), mk()); T.clear(); G.turn = 9; G.firstTurn = false; G.busy = false; G.hotseat = null; G.view = 0; G.active = 0; G.phase = 'main1';
                G.players[0].isAI = true;
            };
            const put = async n => { const P = G.players[0]; const o = makeObj(C[n], P.i); putOntoBattlefield(P, o); o.sick = false; await settle(); return o; };
            const attack = async list => { fire('attacks', { list }); list.forEach(o => { o.attacking = true; }); G.attackers = list; await settle(); };
            const tokens = () => G.players[0].bf.filter(o => o.token).length;
            // Each case: how many tokens one attack makes, without and with Isshin
            const cases = [['Hero of Bladehold', 2], ['Grave Titan', 2], ['Hanweir Garrison', 2], ['Adeline, Resplendent Cathar', 1]];
            // (Kari Zev's Ragavan is legendary, so the legend rule keeps one even when the trigger happens twice)
            for (const [name, base] of cases) {
                const made = [];
                for (const isshin of [false, true]) {
                    await reset(); if (isshin) await put('Isshin, Two Heavens as One');
                    const a = await put(name); const t0 = tokens(); await attack([a]); made.push(tokens() - t0);
                }
                ok(`${name}: ${base} token(s) without Isshin, ${base * 2} with`, made[0] === base && made[1] === base * 2, made);
            }
            for (const isshin of [false, true]) {
                await reset(); if (isshin) await put('Isshin, Two Heavens as One');
                const a = await put('Aurelia, the Warleader'); G.extraCombat = 0; await attack([a]);
                ok(`Aurelia's extra combats ${isshin ? 'with' : 'without'} Isshin`, G.extraCombat === (isshin ? 2 : 1), G.extraCombat);
            }
            // Arabella drains for the creatures with power 2 or less; Karlach gives an extra combat: both twice with Isshin
            for (const isshin of [false, true]) {
                await reset(); if (isshin) await put('Isshin, Two Heavens as One');
                const a = await put('Arabella, Abandoned Doll'); const B = G.players[1]; const l0 = B.life; await attack([a]);
                const small = G.players[0].bf.filter(o => isCreature(o) && pow(o) <= 2).length;
                ok(`Arabella drains ${isshin ? 'twice' : 'once'}`, l0 - B.life === small * (isshin ? 2 : 1), [l0 - B.life, small]);
                await reset(); if (isshin) await put('Isshin, Two Heavens as One');
                const k = await put('Karlach, Fury of Avernus'); G.extraCombat = 0; await attack([k]);
                ok(`Karlach's extra combats ${isshin ? 'with' : 'without'} Isshin`, G.extraCombat === (isshin ? 2 : 1), G.extraCombat);
            }
        } catch (e) { out.push(['threw: ' + e.message, false, String(e.stack).slice(0, 400)]); }
        return out;
    }, list);
    const results = formatChecks(r); results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    const good = printResults('isshin', results); writeOut('isshin', results); await h.close(); process.exit(good ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
