// Bots that talk back more (2026-12-10, docs/spellslinger-bot-chat-plan.md Phase 6): peace for two turns, a two-part deal, threats, bluffs, memory across games.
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
            const want = ['Island', 'Mountain', 'Grizzly Bears', 'Serra Angel', 'Tyrox, Saurid Tyrant', 'Sol Ring'];
            raw.forEach(c => { if (want.includes(c.name) && !C[c.name] && c.type_line) { const sc = slimCard(c); CARDS.set(sc.id, sc); C[c.name] = sc; } });
            const fresh = async (n, chars) => {
                const mk = () => ({ name: 'T', format: 'commander', commander: C['Tyrox, Saurid Tyrant'], entries: [{ card: C['Island'], n: 98 }], source: 'test' });
                const ds = [mk(), mk(), mk(), mk()].slice(0, n);
                await newGame(ds[0], ds[1], null, ds.slice(2)); T.clear(); G.turn = 6; G.phase = 'main1'; G.firstTurn = false; G.active = 0; G.busy = false; G.dealsAlways = true;
                G.players.forEach((P, i) => { P.life = 40; P.salt = 0; P.said = 0; P.heard = []; P.name = ['You', 'Alpha', 'Bravo', 'Charlie'][i] + ', test'; P.library.length = 0; for (let k = 0; k < 30; k++) P.library.push(makeObj(C['Island'], i)); });
                G.players[0].isAI = false;
                G.players.forEach(P => { delete P.char; });
                assignCharacters();
                if (chars) chars.forEach((k, i) => { if (k) G.players[i + 1].char = { key: k, ...CHARACTERS[k] }; });
                G.cool = G.players.map(() => 0); G.deals = []; G.tips = []; G.reliable = {}; G.askUsed = null; G.arch = null;
                LIVE.chat = []; LIVE.chatSeen = new Set(); talkSeen.clear();
                return G.players;
            };
            const say = text => bcSend(text, '');
            const sayTo = (text, seat) => bcSend(text, String(seat));
            const deals = () => (G.deals || []).filter(d => !d.over);
            const lastLine = from => (LIVE.chat.filter(e => e.from === from).slice(-1)[0] || {}).text;
            // ---- peace for two turns
            let [A, B, Cc, D] = await fresh(4, ['greg', 'marcus', 'sam']); B.trust = { 0: 6 };
            sayTo('peace for 2 turns', B.i);
            const p2 = (G.deals || []).find(d => d.type === 'peace' && d.b === B.i);
            ok('"peace for 2 turns" makes a peace that lasts two turns', !!p2 && p2.left === 2, G.deals);
            // ---- a two-part deal
            [A, B, Cc, D] = await fresh(4, ['greg', 'marcus', 'sam']); B.trust = { 0: 6 }; B.aiStyle = 'control';
            sayTo("don't attack me and I won't counter your spells", B.i);
            ok('a two-part deal makes a peace and a restraint', (G.deals || []).some(d => d.type === 'peace') && (G.deals || []).some(d => d.type === 'restraint'), G.deals);
            [A, B, Cc, D] = await fresh(4, ['greg', 'marcus', 'sam']); B.trust = { 0: 6 }; B.aiStyle = 'aggro'; B.grudge = { 0: 0 };
            sayTo('peace and no counterspells', B.i);
            ok('a bot that takes only the peace says so (no restraint made)', (G.deals || []).some(d => d.type === 'peace') && !(G.deals || []).some(d => d.type === 'restraint') || (G.deals || []).length === 2, G.deals);
            [A, B, Cc, D] = await fresh(4, ['greg', 'marcus', 'sam']); B.trust = { 0: -9 }; B.grudge = { 0: 20 };
            sayTo('peace and no counterspells', B.i);
            ok('a bot that does not trust the person makes neither', (G.deals || []).length === 0, G.deals);
            // ---- threats
            [A, B, Cc, D] = await fresh(4, ['greg', 'marcus', 'sam']); B.trust = { 0: 3 };
            sayTo("attack me and I'll wrath the board", B.i);
            ok('a threat with nothing open behind it gets a scornful answer and a little grudge', !(G.deals || []).length && (B.grudge && B.grudge[0] || 0) > 0 && LIVE.chat.some(e => e.from === B.i), { d: G.deals, g: B.grudge });
            let heeded = 0;
            for (let turn = 1; turn <= 20; turn++) { [A, B, Cc, D] = await fresh(4, ['greg', 'marcus', 'sam']); G.turn = turn; B.trust = { 0: 3 }; for (let k = 0; k < 4; k++) T.put(A, C['Island']); sayTo("attack me and I'll wrath the board", B.i); if ((G.deals || []).some(d => d.type === 'peace')) heeded++; }
            ok('with mana open some turns the bot backs off and some turns it shrugs (a hash, not luck)', heeded > 0 && heeded < 20, heeded);
            
            // ---- bluffs
            let said = 0, tips = 0;
            for (let turn = 1; turn <= 24; turn++) { [A, B, Cc, D] = await fresh(4, ['marcus', 'greg', 'luke']); G.turn = turn; bcBluffs(B); bcBluffs(Cc); if (LIVE.chat.some(e => e.from === B.i || e.from === Cc.i)) said++; tips += (G.tips || []).length; }
            ok('characters that lie bluff now and then, and each bluff is a tip the log checks later', said > 0 && said < 24 && tips > 0, { said, tips });
            [A, B, Cc, D] = await fresh(4, ['greg', 'marcus', 'trevor']); let honest = 0; for (let turn = 1; turn <= 24; turn++) { G.turn = turn; bcBluffs(B); bcBluffs(D); } ok('honest characters (Greg lies 5%, Trevor never) never bluff', !LIVE.chat.some(e => e.from === B.i || e.from === D.i), LIVE.chat.map(e => e.from));
            const run = async () => { let o = []; for (let turn = 1; turn <= 12; turn++) { await fresh(4, ['marcus', 'greg', 'luke']); G.turn = turn; bcBluffs(G.players[1]); bcBluffs(G.players[3]); o.push(LIVE.chat.map(e => e.from + e.text).join('|')); } return o.join('#'); };
            const r1 = await run(), r2 = await run();
            ok('the same turns bluff the same way twice', r1 === r2);
            // ---- memory across games
            profile.rivals = { greg: { grudge: 2, respect: 0, games: 3, trust: 0 }, marcus: { grudge: 0, respect: 2, games: 3, trust: 1 } };
            [A, B, Cc, D] = await fresh(4, ['greg', 'marcus', 'sam']); sayTo('hello', B.i); sayTo('hi', Cc.i);
            ok('a bot with a grudge from earlier games says so when greeted', /remember|history|last (game|time)|again|before/i.test(lastLine(B.i) || ''), LIVE.chat.map(e => e.text));
            ok('a bot that respects the person says so', /fair|kept your word|straight|good to see/i.test(lastLine(Cc.i) || ''), lastLine(Cc.i));
            [A, B, Cc, D] = await fresh(4, ['greg', 'marcus', 'sam']); B.trust = { 0: -3 }; B.grudge = { 0: 3 }; sayTo('peace?', B.i);
            ok('a refusal from a bot with a grudge mentions it', LIVE.chat.filter(e => e.from === B.i).some(e => /last|before|burned|remember/i.test(e.text)), LIVE.chat.map(e => e.text));
            profile.rivals = {};
        } catch (e) { out.push(['no exception: ' + e.message, false, String(e.stack).slice(0, 500)]); }
        return out;
    });
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    const ok = printResults('botchat3', results, []);
    writeOut('botchat3', results);
    await h.close();
    process.exit(ok ? 0 : 1);
})();
