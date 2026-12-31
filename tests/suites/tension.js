// Deal tension (2026-10-21): bots only deal when salt, power imbalance or an about-to-win threat gives a reason.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

(async () => {
    const h = await launch({ profileDir: undefined });
    await h.ctx.route('http://spellslinger.test/__cards.json', r => r.fulfill({ status: 200, contentType: 'application/json', body: fs.readFileSync(path.join(ROOT, 'tests', 'data', 'cards_all.json')) }));
    const { page, errors } = await openTestPage(h.ctx, h.server);
    await installHelpers(page);
    const r = await page.evaluate(async () => {
        const out = [];
        try {
            const ok = (label, cond, detail) => out.push([label, !!cond, detail]);
            const raw = await (await fetch('/__cards.json')).json(); const C = {};
            const want = ['Island', 'Mountain', 'Grizzly Bears', 'Serra Angel', 'Tyrox, Saurid Tyrant', 'Counterspell', 'Lightning Bolt', 'Terror', 'Divination'];
            raw.forEach(c => { if (want.includes(c.name) && !C[c.name] && c.type_line) { const sc = slimCard(c); CARDS.set(sc.id, sc); C[c.name] = sc; } });
            const fresh = async (chars) => {
                const mk = () => ({ name: 'T', format: 'commander', commander: C['Tyrox, Saurid Tyrant'], entries: [{ card: C['Island'], n: 98 }], source: 'test' });
                const ds = [mk(), mk(), mk(), mk()]; ds[1].aiStyle = 'control'; ds[2].aiStyle = 'aggro'; ds[3].aiStyle = 'ramp';
                await newGame(ds[0], ds[1], null, ds.slice(2)); T.clear(); G.turn = 6; G.phase = 'main1'; G.firstTurn = false; G.active = 0; G.busy = false;
                G.players.forEach((P, i) => { P.life = 40; P.salt = 0; P.said = 0; P.name = ['You', 'Alpha', 'Bravo', 'Charlie'][i] + ', test'; P.library.length = 0; for (let k = 0; k < 30; k++) P.library.push(makeObj(C['Island'], i)); });
                G.players[0].isAI = false;
                G.players.forEach(P => { delete P.char; });
                assignCharacters();
                if (chars) chars.forEach((k, i) => { if (k) G.players[i + 1].char = { key: k, ...CHARACTERS[k] }; });
                G.cool = G.players.map(() => 0); G.deals = []; G.tips = []; G.reliable = {}; G.askUsed = null; G.arch = null;
                return G.players;
            };
            const lines = () => G.log.map(l => l.text || l);
            const lands = (P, n, name) => { for (let i = 0; i < n; i++) T.put(P, C[name]); };

            let [A, B, Cc, D] = await fresh(['greg', null, null]);
            const sc = (bot, from, type, x) => dealScore(bot, from, type, x);
            ok('calm table: no tension, so a deal is turned down', !dealTension(B, A).relevant && /nothing to deal over/.test(sc(B, A, 'peace').reason || ''), dealTension(B, A));
            ok('and a calm bot makes no offers', !dealsRelevant(B));
            B.salt = 5; ok('a salty bot has a reason to deal', dealTension(B, A).relevant);
            B.salt = 0; G.arch = B.i; ok('the archenemy has a reason', dealTension(B, A).relevant); G.arch = null;
            // a runaway: one player with far more board than the others together
            for (let i = 0; i < 6; i++) { const o = T.put(D, C['Serra Angel']); o.summoningSick = false; }
            ok('a runaway player is found', runawayPlayer() === D, podThreat(D));
            ok('everyone else now has tension', dealTension(B, A).relevant && dealTension(B, A).parts.runaway);
            const base = G.dealsAlways; G.dealsAlways = true; const p0 = sc(B, A, 'pact', D.i).score, q0 = sc(B, A, 'pact', Cc.i).score; G.dealsAlways = base;
            const p1 = sc(B, A, 'pact', D.i), q1 = sc(B, A, 'pact', Cc.i);
            ok('a gang-up on the runaway is tantalizing', p1.parts.tantalizing === 3 && !q1.parts.tantalizing, [p1.parts, q1.parts]);
            ok('so it scores above a pact on someone else', p1.score > q1.score);
            // about to win: D can kill A
            D.bf.length = 0; for (let i = 0; i < 6; i++) { const o = T.put(D, C['Serra Angel']); o.summoningSick = false; }
            A.life = 8; ok('a player about to be killed is spotted', !!winThreat(D) && winThreat(D).target === A);
            ok('the target feels it most', dealTension(A, B).parts.aboutToWin === 5);
            G.dealsAlways = true; ok('dealsAlways turns the gate off', dealsRelevant(Cc) && dealTension(Cc).relevant);

            // ---- Table talk and early-game manners (docs/bot-table-talk-and-politics-spec.md) ----
            C['Phyrexian Arena'] = { id: 'x-arena', name: 'Phyrexian Arena', type: 'Enchantment', cost: '{1}{B}{B}', cmc: 3, text: 'At the beginning of your upkeep, you draw a card and you lose 1 life.', colors: ['B'] }; CARDS.set('x-arena', C['Phyrexian Arena']);
            [A, B, Cc, D] = await fresh(['greg', 'marcus', 'sam']); G.dealsAlways = false;
            T.put(D, C['Phyrexian Arena']); ok('one engine adds no tension', !dealTension(B, A).parts.engines);
            T.put(D, C['Phyrexian Arena']); ok('two engines add 1.5', dealTension(B, A).parts.engines === 1.5, dealTension(B, A).parts);
            const hit = (turn, n) => { G.turn = turn; G.chip = {}; B.grudge = {}; const o = T.put(A, C['Grizzly Bears']); G.inCombatDamage = true; damage(B, n, o); G.inCombatDamage = false; B.life = 40; return B.grudge[A.i]; };
            ok('an early 2-damage poke at the highest life counts half', hit(4, 2) === 1, B.grudge);
            ok('a bigger early hit counts in full', hit(4, 5) === 5, B.grudge);
            ok('and so does a poke later on', hit(9, 2) === 2, B.grudge);
            G.turn = 4; G.chip = {}; B.grudge = {}; const x = T.put(A, C['Grizzly Bears']); G.inCombatDamage = true; damage(B, 2, x); damage(B, 2, x); G.inCombatDamage = false;
            ok('pokes that add up past 3 are not chip damage', B.grudge[A.i] === 4, B.grudge);
            B.life = 12; ok('and hitting somebody who is behind counts in full', hit(4, 2) === 2 || (B.life = 12, G.chip = {}, B.grudge = {}, G.turn = 4, G.inCombatDamage = true, damage(B, 2, x), G.inCombatDamage = false, B.grudge[A.i] === 2), B.grudge);

            const talk = () => G.log.map(l => l.text || l).join(' | ');
            const auto = AUTOPLAY; // a new game is started in autoplay (no mulligan question), then the talk is switched on
            const calm = async () => { AUTOPLAY = auto; [A, B, Cc, D] = await fresh(['greg', 'marcus', 'sam']); AUTOPLAY = false; G.log.length = 0; talkSeen.clear(); };
            await calm(); for (let i = 0; i < 4; i++) T.put(D, C['Serra Angel']); politicsAttacked(A, B, 1, []);
            ok('hit while somebody else is bigger: the bot points at them', talk().includes(who(D)) && !/undefined|\{/.test(talk()), talk());
            await calm(); B.cmdDmg = 0; const big = T.put(A, C['Serra Angel']); B.cmdDmg = 15; damage(B, 1, big);
            ok('commander damage is called out once, at 14 or more', /15 commander damage|15\b.*commander damage/.test(talk()) && B.rCmdWarn, talk());
            await calm(); G.monarch = B.i; fire('endStep', { P: A });
            ok('a bot says it took the crown', /crown|monarch/i.test(talk()), talk());
            await calm(); const g = T.put(B, C['Grizzly Bears']); goad(g, D.i, 99); G.log.length = 0; fire('attacks', { list: [g] });
            ok('a goaded attacker says whose idea it was', talk().includes(who(D)), talk());
            await calm(); const atk = T.put(B, C['Grizzly Bears']); G.active = B.i; G.attackers = [atk.uid]; fire('cast', { P: A, o: makeObj(C['Lightning Bolt'], A.i), target: { o: atk } });
            G.log.length = 0; B.bf.splice(B.bf.indexOf(atk), 1); reactSweep();
            ok('losing an attacker to your instant earns respect', /Nice play|respect/i.test(talk()), talk());
            await calm(); A.isAI = false; G.log.length = 0; window.__LAB = true; G.monarch = null; reactState().monarch = null; G.monarch = B.i; fire('endStep', { P: A }); delete window.__LAB;
            ok('nothing new is said in the lab', !/crown|monarch/i.test(talk()), talk());
            await calm(); reactState().last = null; G.monarch = null;
            const over = banterEnd(A.i); ok('somebody says good game', over && /GG|[Gg]ood game/.test(over.html), over && over.html);
            AUTOPLAY = auto;
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 4)]); }
        return out;
    });
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('tension', results, []);
    writeOut('tension', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
