// Antigravity trial rules round ag1 (2026-11-28): behaviour checks for all 8 engine pieces
// and full-Automated verification for representative cards from each shape.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const SAMPLE_CARDS = [
    // 1. Learn
    'Cram Session', 'Field Trip', 'Pop Quiz', 'Eyetwitch', 'Guiding Voice', 'Study Break',
    // 2. Phantom damage prevention
    'Phantom Centaur', 'Phantom Nantuko', 'Phantom Nishoba', 'Phantom Nomad', 'Phantom Flock', 'Phantom Tiger', 'Phantom Wurm',
    // 3. Incubate N
    'Converter Beast', 'Eyes of Gitaxias', 'Phyrexian Awakening', 'Blighted Burgeoning', 'Infected Defector',
    // 4. {M}: Put target card from your graveyard on the bottom of your library.
    'Epitaph Golem', 'Barkform Harvester', 'Tomb Trawler',
    // 5. Exile target artifact or creature an opponent controls until ~ leaves the battlefield.
    'Detention Chariot', 'Dusk Rose Reliquary', 'Thopter Arrest', 'Static Snare', 'Vault Guardsman',
    // 6. False Demise / Fool's Demise / Minion's Return aura reanimation
    'False Demise', "Fool's Demise", "Minion's Return", 'Unhallowed Pact', "Shade's Form",
    // 7. Kaladesh Energy attacker -> +1/+1 counter
    'Thriving Grubs', 'Thriving Ibex', 'Thriving Rats', 'Thriving Rhino', 'Thriving Skyclaw', 'Thriving Turtle',
    // 8. Kaladesh Energy attacker -> 1/1 Servo token
    'Aether Chaser', 'Aether Herder', 'Aether Inspector', 'Aether Poisoner', 'Aether Swooper'
];

(async () => {
    const h = await launch({ profileDir: undefined });
    await h.ctx.route('http://spellslinger.test/__cards.json', r => r.fulfill({
        status: 200,
        contentType: 'application/json',
        body: fs.readFileSync(path.join(ROOT, 'tests', 'data', 'cards_all.json'))
    }));
    const { page, errors } = await openTestPage(h.ctx, h.server);
    await installHelpers(page);
    const r = await page.evaluate(async NAMES => {
        const out = [];
        const ok = (l, c, d) => out.push([l, !!c, d]);
        try {
            const raw = await (await fetch('/__cards.json')).json();
            const C = {};
            const want = new Set([...NAMES, 'Island', 'Mountain', 'Forest', 'Plains', 'Swamp', 'Sol Ring', 'Grizzly Bears', 'Hill Giant', 'Serra Angel', 'Shivan Dragon', 'Lightning Bolt']);
            raw.forEach(c => {
                if (want.has(c.name) && !C[c.name] && c.type_line) {
                    const sc = slimCard(c);
                    CARDS.set(sc.id, sc);
                    C[c.name] = sc;
                }
            });
            const mk = () => ({ name: 'T', format: 'commander', commander: C['Grizzly Bears'], entries: [{ card: C['Island'], n: 98 }], source: 'test' });
            await newGame(mk(), mk());
            T.clear();
            G.turn = 9; G.firstTurn = false; G.busy = false; G.hotseat = null; G.view = 0; G.active = 0; G.phase = 'main1';
            const [A, B] = G.players;
            A.isAI = true; B.isAI = true;
            const clear = () => {
                [A, B].forEach(P => { P.bf.length = 0; P.hand.length = 0; P.gy.length = 0; P.exile.length = 0; P.pool = []; P.energy = 0; });
                G.trigQ = []; G.stack = []; G.noPrevent = -1;
            };
            const put = async (P, n, o) => {
                const x = makeObj(C[n], P.i);
                putOntoBattlefield(P, x);
                x.sick = false;
                if (o) Object.assign(x, o);
                await settle();
                return x;
            };
            const lib = (P, names) => {
                P.library.length = 0;
                names.slice().reverse().forEach(n => P.library.push(makeObj(C[n], P.i)));
            };
            const run = async (P, cmdId, e, t, src) => {
                await CMD[cmdId](P, e || {}, t || null, src || makeObj(C['Sol Ring'], P.i));
                sba();
                await settle();
            };
            const human = async (P, ans, fn) => {
                const sv = { pc: window.pickCard, ay: window.askYes };
                window.__AG1H = true; P.isAI = false;
                window.pickCard = async (Q, pool, prompt) => (ans.pick ? ans.pick(pool, prompt) : pool[0]);
                window.askYes = async () => (ans.yes ?? true);
                try { await fn(); } finally {
                    window.__AG1H = false; P.isAI = true;
                    window.pickCard = sv.pc; window.askYes = sv.ay;
                }
            };
            const step = async (label, fn) => {
                try {
                    await Promise.race([fn(), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 6000))]);
                } catch (er) {
                    ok(label + ' (threw ' + er.message + ')', false, String(er.stack).slice(0, 300));
                }
            };

            // 0. Every sample card reads as fully Automated
            for (const n of NAMES) {
                if (C[n]) {
                    const R = rulesFor(C[n]);
                    ok(`${n} reads as fully Automated`, R.support === 'full', R.support === 'full' ? 'full' : R.support + ':' + (R.unhandled || []).join('|'));
                } else {
                    ok(`${n} found in card data`, false);
                }
            }

            // 1. Learn (human rummage + human decline + AI deterministic rummage)
            await step('Learn (human + AI)', async () => {
                clear();
                lib(A, ['Serra Angel', 'Hill Giant']);
                A.hand.push(makeObj(C['Island'], A.i), makeObj(C['Mountain'], A.i));
                await human(A, { yes: true, pick: pool => pool.find(x => x.card.name === 'Island') }, () => run(A, 'ag1_learn', {}, null, makeObj(C['Pop Quiz'], A.i)));
                ok('Learn human yes: discarded Island and drew Serra Angel',
                    A.gy.some(x => x.card.name === 'Island') && A.hand.some(x => x.card.name === 'Serra Angel') && A.hand.length === 2,
                    [A.gy.map(x => x.card.name), A.hand.map(x => x.card.name)]);

                await human(A, { yes: false }, () => run(A, 'ag1_learn', {}, null, makeObj(C['Pop Quiz'], A.i)));
                ok('Learn human no: hand and graveyard unchanged', A.gy.length === 1 && A.hand.length === 2, [A.gy.length, A.hand.length]);

                // AI with 5 lands on board rummages spare land deterministically
                for (let i = 0; i < 5; i++) await put(A, 'Forest');
                A.hand.length = 0; A.gy.length = 0;
                A.hand.push(makeObj(C['Plains'], A.i));
                lib(A, ['Shivan Dragon']);
                await run(A, 'ag1_learn', {}, null, makeObj(C['Pop Quiz'], A.i));
                ok('Learn AI: rummages spare land with 5+ lands on board',
                    A.gy.some(x => x.card.name === 'Plains') && A.hand.some(x => x.card.name === 'Shivan Dragon'),
                    [A.gy.map(x => x.card.name), A.hand.map(x => x.card.name)]);
            });

            // 2. Phantom damage prevention + counter removal
            await step('Phantom damage prevention', async () => {
                clear();
                const pc = await put(A, 'Phantom Centaur', { counters: 3 });
                const dmgBefore = pc.dmg || 0;
                damage(pc, 4, makeObj(C['Lightning Bolt'], B.i));
                ok('Phantom prevents damage and removes 1 +1/+1 counter',
                    (pc.dmg || 0) === dmgBefore && pc.counters === 2 && A.bf.includes(pc),
                    [pc.dmg, pc.counters, A.bf.includes(pc)]);
                G.noPrevent = G.turn;
                damage(pc, 1, makeObj(C['Lightning Bolt'], B.i));
                ok('Phantom respects damage-cant-be-prevented', (pc.dmg || 0) === 1 && pc.counters === 2, [pc.dmg, pc.counters]);
            });

            // 3. Incubate N + Transform Incubator token
            await step('Incubate + Transform', async () => {
                clear();
                await run(A, 'ag1_incubate', { n: 3 }, null, makeObj(C['Converter Beast'], A.i));
                const inc = A.bf.find(x => x.card.name === 'Incubator');
                ok('Incubate 3 creates Incubator artifact token with 3 +1/+1 counters',
                    !!inc && inc.token && /\bArtifact\b/.test(inc.card.type) && !/\bCreature\b/.test(inc.card.type) && inc.counters === 3,
                    inc && [inc.card.type, inc.counters]);
                const incR = Rx(inc);
                ok('Incubator token has {2}: Transform ~ activated ability',
                    incR.acts && incR.acts.some(a => a.effects.some(e => e.id === 'ag1_transformIncubator')),
                    incR.acts && incR.acts.length);
                await run(A, 'ag1_transformIncubator', {}, null, inc);
                ok('Transforming Incubator makes a 3/3 Phyrexian artifact creature keeping counters',
                    /\bCreature\b/.test(inc.card.type) && inc.card.name === 'Phyrexian' && pow(inc) === 3 && tou(inc) === 3,
                    [inc.card.name, inc.card.type, pow(inc), tou(inc)]);
            });

            // 4. {M}: Put target card from your graveyard on the bottom of your library.
            await step('Graveyard to bottom of library', async () => {
                clear();
                const golem = await put(A, 'Epitaph Golem');
                for (let i = 0; i < 3; i++) await put(A, 'Island');
                const act = Rx(golem).acts.find(a => a.effects.some(e => e.id === 'ag1_gyBottom'));
                ok('Epitaph Golem cannot activate with empty graveyard', !!act && !canActivate(A, golem, act), [!!act]);
                const bolt = makeObj(C['Lightning Bolt'], A.i);
                A.gy.push(bolt);
                lib(A, ['Island', 'Mountain']);
                ok('Epitaph Golem can activate once graveyard has a card', canActivate(A, golem, act));
                await human(A, { pick: pool => pool[0] }, () => run(A, 'ag1_gyBottom', {}, null, golem));
                ok('ag1_gyBottom moves target graveyard card to bottom of library (index 0)',
                    !A.gy.includes(bolt) && A.library[0] === bolt,
                    [A.gy.length, A.library[0] && A.library[0].card.name]);
            });

            // 5. Exile target artifact or creature an opponent controls until ~ leaves the battlefield.
            await step('Exile opponent artifact or creature until LTB', async () => {
                clear();
                const ring = await put(B, 'Sol Ring');
                const snare = await put(A, 'Thopter Arrest');
                await run(A, 'ag1_exileArtCreat', {}, { o: ring }, snare);
                ok('Thopter Arrest exiles opponent artifact and links exiledBy',
                    !B.bf.includes(ring) && B.exile.includes(ring) && ring.exiledBy === snare.uid,
                    [B.bf.includes(ring), B.exile.includes(ring), ring.exiledBy === snare.uid]);
                leaveBattlefield(snare, 'gy');
                await settle();
                ok('When Thopter Arrest leaves, exiled artifact returns to opponent battlefield',
                    B.bf.includes(ring) && !B.exile.includes(ring),
                    [B.bf.includes(ring), B.exile.includes(ring)]);
            });

            // 6. False Demise aura reanimation under aura controller's control
            await step('False Demise aura reanimation', async () => {
                clear();
                const angel = await put(B, 'Serra Angel');
                const aura = await put(A, 'False Demise', { attachedTo: angel.uid });
                destroy(angel, 'test');
                await settle();
                ok('False Demise returns dead opponent creature under aura controller control',
                    A.bf.includes(angel) && !B.gy.includes(angel) && angel.owner === A.i,
                    [A.bf.includes(angel), B.gy.includes(angel), angel.owner]);
            });

            // 7. Kaladesh Energy attacker -> +1/+1 counter
            await step('Energy attacker +1/+1 counter', async () => {
                clear();
                const grubs = await put(A, 'Thriving Grubs');
                A.energy = 3;
                await human(A, { yes: true }, () => run(A, 'ag1_atkEnergyPlus', { n: 2 }, null, grubs));
                ok('Thriving Grubs spends {E}{E} and puts a +1/+1 counter on itself',
                    A.energy === 1 && grubs.counters === 1,
                    [A.energy, grubs.counters]);
                // Not enough energy does nothing
                await human(A, { yes: true }, () => run(A, 'ag1_atkEnergyPlus', { n: 2 }, null, grubs));
                ok('With < 2 energy, trigger does not spend energy or add counter',
                    A.energy === 1 && grubs.counters === 1,
                    [A.energy, grubs.counters]);
            });

            // 8. Kaladesh Energy attacker -> 1/1 colorless Servo artifact creature token
            await step('Energy attacker Servo token', async () => {
                clear();
                const chaser = await put(A, 'Aether Chaser');
                A.energy = 2;
                await human(A, { yes: true }, () => run(A, 'ag1_atkEnergyServo', { n: 2 }, null, chaser));
                const servo = A.bf.find(x => x.token && /Servo/i.test(x.card.name));
                ok('Aether Chaser spends {E}{E} and creates a 1/1 Servo artifact creature token',
                    A.energy === 0 && !!servo && pow(servo) === 1 && tou(servo) === 1 && /\bArtifact\b/.test(servo.card.type),
                    [A.energy, servo && servo.card.name, servo && servo.card.type]);
            });
        } catch (e) {
            out.push(['threw: ' + e.message, false, String(e.stack).slice(0, 400)]);
        }
        return out;
    }, SAMPLE_CARDS);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    const good = printResults('ag1', results);
    writeOut('ag1', results);
    await h.close();
    process.exit(good ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
