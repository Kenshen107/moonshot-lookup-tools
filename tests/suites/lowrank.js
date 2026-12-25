// Ten decks around rarely played commanders (2026-12-25, owner: "unique low ranking commanders ... various power levels but fun and interesting to play against").
// Checks that each deck is offered, and that the commanders do their thing in the computer's hands (Skeleton Ship and Vish Kal never used their abilities before this round).
'use strict';
const fs = require('fs'); const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');
(async () => {
    const h = await launch({ profileDir: undefined });
    await h.ctx.route('http://spellslinger.test/__cards.json', r => r.fulfill({ status: 200, contentType: 'application/json', body: fs.readFileSync(path.join(ROOT, 'tests', 'data', 'cards_all.json')) }));
    const { page, errors } = await openTestPage(h.ctx, h.server); await installHelpers(page);
    const r = await page.evaluate(async () => {
        const out = []; const ok = (l, c, d) => out.push([l, !!c, d]);
        try {
            const KEYS = { zeriam: 'Zeriam, Golden Wind', tuktuk: 'Tuktuk the Explorer', skeletonship: 'Skeleton Ship', chorus: 'Chorus of the Conclave', koloth: 'Koloth, Tribble Hunter', mbaku: "M'Baku, Jabari Chieftain", tibor: 'Tibor and Lumia', adun: 'Adun Oakenshield', vishkal: 'Vish Kal, Blood Arbiter', kyle: 'Chief Kyle, Transporter Tech' };
            const names = new Set(['Island', 'Mountain', 'Forest', 'Plains', 'Swamp', 'Tyrox, Saurid Tyrant', 'Grizzly Bears', 'Hill Giant', 'Serra Angel', 'Llanowar Elves', 'Colossal Dreadmaw', 'Lightning Bolt', 'Inscription of Abundance', 'Wall of Omens', 'Goblin Bombardment', 'Blowfly Infestation', ...Object.values(KEYS)]);
            const raw = await (await fetch('/__cards.json')).json(); const C = {};
            raw.forEach(c => { if (names.has(c.name) && !C[c.name] && c.type_line) { const sc = slimCard(c); CARDS.set(sc.id, sc); C[c.name] = sc; } });
            for (const [k, n] of Object.entries(KEYS)) {
                const v = VERIFIED_DECKS.find(x => x.key === k);
                ok(`${n}: the deck is offered, led by its commander, 100 cards, with a game plan`, v && v.text.trim().endsWith('1 ' + n) && v.text.split('\n').reduce((a, l) => a + (Number((/^(\d+) /.exec(l) || [])[1]) || 0), 0) === 100 && DECK_PLANS[n], v && v.text.slice(-60));
            }
            let A, B, D;
            const table = async (cmd, players = 2) => {
                const mk = c => ({ name: 'T', format: 'commander', commander: C[c], entries: [{ card: C['Island'], n: 99 }], source: 'test' });
                await newGame(mk(cmd), mk('Tyrox, Saurid Tyrant'), null, players > 2 ? [mk('Zeriam, Golden Wind')] : []); T.clear();
                G.turn = 9; G.firstTurn = false; G.busy = false; G.hotseat = null; G.view = 0; G.active = 0; G.phase = 'main1'; [A, B, D] = G.players; A.isAI = true; B.isAI = true; A.aiLevel = 'normal'; G.monarch = null;
                G.players.forEach(P => { P.life = 40; P.hand.length = 0; });
            };
            const put = async (P, n, x = {}) => { const o = makeObj(C[n], P.i); putOntoBattlefield(P, o); o.sick = false; Object.assign(o, x); await settle(); return o; };
            const step = async (label, fn) => { try { await fn(); } catch (er) { ok(label + ' (threw ' + er.message + ')', false, String(er.stack).slice(0, 300)); } };

            await step('Skeleton Ship', async () => {
                await table('Skeleton Ship'); await put(A, 'Island'); const s = await put(A, 'Skeleton Ship'), own = await put(A, 'Llanowar Elves'), elf = await put(B, 'Llanowar Elves'), big = await put(B, 'Hill Giant'); G.phase = 'main2';
                await aiUseAbilities(A); await settle();
                ok('Skeleton Ship: the computer uses it to kill an opposing X/1, never its own creature', !onBf(elf.uid) && onBf(own.uid) && onBf(big.uid) && s.tapped, [onBf(elf.uid) && 'elf lives', s.tapped]);
                s.tapped = false; await aiUseAbilities(A); await settle(); ok('Skeleton Ship: with nothing to kill it shrinks the best creature', big.counters === -1, big.counters);
            });
            await step('Vish Kal', async () => {
                await table('Vish Kal, Blood Arbiter'); const v = await put(A, 'Vish Kal, Blood Arbiter'); const t = []; for (let i = 0; i < 3; i++) t.push(await put(A, 'Grizzly Bears', { token: true }));
                const ang = await put(B, 'Serra Angel'); G.phase = 'main2'; await aiUseAbilities(A); await settle();
                ok('Vish Kal: the computer feeds him just enough to shoot the best creature (two 2/2 tokens for a 4/4)', !onBf(ang.uid) && A.bf.filter(x => x.token).length === 1 && v.counters === 0, [!!onBf(ang.uid), A.bf.filter(x => x.token).length, v.counters]);
                await table('Vish Kal, Blood Arbiter'); const w = await put(A, 'Vish Kal, Blood Arbiter'); for (let i = 0; i < 3; i++) await put(A, 'Grizzly Bears', { token: true }); B.life = 9; await put(B, 'Hill Giant');
                await aiUseAbilities(A); await settle(); ok('Vish Kal: fed for a lethal swing when nothing can block him', pow(w) >= 9, pow(w));
                await table('Vish Kal, Blood Arbiter'); await put(A, 'Vish Kal, Blood Arbiter'); await put(A, 'Grizzly Bears', { token: true }); await put(B, 'Llanowar Elves'); G.phase = 'main2';
                await aiUseAbilities(A); await settle(); ok('Vish Kal: no sacrifices when there is nothing worth it', A.bf.some(x => x.token));
            });
            await step('Chorus', async () => {
                await table('Chorus of the Conclave'); await put(A, 'Chorus of the Conclave'); for (let i = 0; i < 8; i++) await put(A, 'Forest');
                const g = makeObj(C['Grizzly Bears'], 0), e = makeObj(C['Llanowar Elves'], 0); A.hand.push(g, e); await castSpell(A, g); await settle();
                ok('Chorus of the Conclave: the computer keeps mana for its other spell and pays the rest (8 lands: Bears for 2, 1 kept, 5 counters)', g.counters === 5 && canPay(A, e), g.counters);
            });
            await step("M'Baku", async () => {
                await table("M'Baku, Jabari Chieftain", 3); if (!D) { ok("M'Baku: a three-player table", false, G.players.length); return; }
                await put(A, "M'Baku, Jabari Chieftain"); for (let i = 0; i < 4; i++) await put(D, 'Serra Angel');
                fire('end', {}); await settle(); ok("M'Baku: the computer crowns the opponent who is the biggest threat", G.monarch === D.i, G.monarch);
                const a1 = await put(A, 'Grizzly Bears'), a2 = await put(A, 'Hill Giant'); a1.atkTo = D.i; a2.atkTo = B.i; G.defender = D.i; G.attackers = [a1.uid, a2.uid];
                fire('attacks', { list: [a1, a2] }); await settle(); ok("M'Baku: only the creature attacking the monarch gets +1/+1 and trample", pow(a1) === 3 && has(a1, 'trample') && pow(a2) === 3 && !has(a2, 'trample'), [pow(a1), pow(a2)]);
                G.monarch = A.i; const a3 = await put(B, 'Grizzly Bears'); a3.atkTo = A.i; G.active = B.i; G.defender = A.i; G.attackers = [a3.uid]; fire('attacks', { list: [a3] }); await settle();
                ok("M'Baku: nothing when his own controller is the monarch", pow(a3) === 2, pow(a3));
                await table("M'Baku, Jabari Chieftain", 3); await put(A, "M'Baku, Jabari Chieftain"); A.isAI = false; const pw = window.pickWord, asked = []; let v = null;
                const real = pickWord; pickWord = async (P, title, list) => { asked.push(list.join('/')); return list[1]; }; const ap = AUTOPLAY; let set = true; try { AUTOPLAY = false; } catch (er) { set = false; }
                if (set) { const F = await PRE_CMD.mbakuMonarch(A); v = F && F.i; AUTOPLAY = ap; ok("M'Baku: a person chooses which opponent is crowned", v === 2 && asked.length === 1, [v, asked]); }
                pickWord = real;
            });
            await step('Tibor and Lumia', async () => {
                await table('Tibor and Lumia'); await put(A, 'Tibor and Lumia'); for (let i = 0; i < 3; i++) await put(A, 'Mountain');
                const mine = await put(A, 'Llanowar Elves'), theirs = await put(B, 'Llanowar Elves'), fly = await put(B, 'Serra Angel'); const b = makeObj(C['Lightning Bolt'], 0); A.hand.push(b);
                await castSpell(A, b, { p: B }); await settle(); ok('Tibor and Lumia: a red spell hits every creature without flying, mine too, and no fliers', !onBf(mine.uid) && !onBf(theirs.uid) && onBf(fly.uid) && fly.dmg === 0, [!!onBf(mine.uid), !!onBf(theirs.uid), fly.dmg]);
                ok('Tibor and Lumia: and the log says so', G.log.some(l => /deals 1 to each creature without flying/.test(l.text || l)));
            });
            await step('Tuktuk', async () => {
                await table('Tuktuk the Explorer'); const t = await put(A, 'Tuktuk the Explorer'); destroy(t, 'test'); await settle(); const g = A.bf.find(x => x.card.name === 'Tuktuk the Returned');
                ok('Tuktuk dies and leaves a legendary 5/5 artifact Golem', g && pow(g) === 5 && tou(g) === 5 && /Legendary/.test(g.card.type) && /Artifact/.test(g.card.type), g && g.card.type);
            });
            await step('Tuktuk plan', async () => {
                await table('Tuktuk the Explorer'); await put(A, 'Tuktuk the Explorer'); await put(A, 'Goblin Bombardment'); await put(A, 'Llanowar Elves'); G.phase = 'main2'; await aiUseAbilities(A); await settle();
                ok('Tuktuk: the computer sacrifices him for the Golem after combat', A.bf.some(x => x.card.name === 'Tuktuk the Returned') && !A.bf.some(x => x.card.name === 'Tuktuk the Explorer'), A.bf.map(x => x.card.name));
            });
            await step('Blowfly', async () => {
                await table('Skeleton Ship'); await put(A, 'Island'); const s = await put(A, 'Skeleton Ship'); await put(A, 'Blowfly Infestation'); const e = await put(B, 'Llanowar Elves'), g = await put(B, 'Hill Giant'); e.counters = -1; await settle(); destroy(e, 'test'); await settle();
                ok('Blowfly Infestation: the computer puts the counter on an opposing creature, not its own Ship', s.counters === 0 && (g.counters === -1), [s.counters, g.counters]);
            });
            await step('Koloth', async () => {
                await table('Koloth, Tribble Hunter', 3); await put(A, 'Koloth, Tribble Hunter'); fire('end', {}); await settle(); ok('Koloth: every player gets two Tribbles', G.players.every(P => P.bf.filter(x => hasType(x, 'Tribble')).length === 2), G.players.map(P => P.bf.length));
            });
            await step('Kyle', async () => {
                await table('Chief Kyle, Transporter Tech'); await put(A, 'Chief Kyle, Transporter Tech'); const w = await put(A, 'Wall of Omens'); const l = await put(A, 'Island'); if (onBf(w.uid)) { fire('landfall', { P: A, o: l }); await settle(); }
                ok('Kyle: a land beams a creature out until the next end step', !A.bf.some(x => x.card.name === 'Wall of Omens') && A.exile.some(x => x.card.name === 'Wall of Omens'), A.bf.map(x => x.card.name));
            });
            await step('fight scoring', async () => {
                await table('Tyrox, Saurid Tyrant'); await put(A, 'Grizzly Bears'); let threw = null; try { scoreEffects(A, [{ t: 'fight', target: 'creature' }], { p: B }, A.bf[0]); } catch (er) { threw = er.message; }
                ok('A fight mode aimed at a player no longer crashes the computer (Inscription of Abundance)', threw === null, threw);
            });
        } catch (e) { out.push(['threw: ' + e.message, false, String(e.stack).slice(0, 400)]); }
        return out;
    });
    const results = formatChecks(r); results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    const good = printResults('lowrank', results); writeOut('lowrank', results); await h.close(); process.exit(good ? 0 : 1);
})();
