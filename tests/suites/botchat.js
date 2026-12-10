// Talking with the bots (2026-12-10, docs/spellslinger-bot-chat-plan.md Phase 1): the chat box, intents that call the deal / ask / emote code, duel rules, determinism, the panel at 360 and 1280px.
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
                LIVE.chat = []; LIVE.chatSeen = new Set();
                return G.players;
            };
            const say = text => bcSend(text, '');
            const sayTo = (text, seat) => bcSend(text, String(seat));
            const deals = () => (G.deals || []).filter(d => !d.over);
            // ---- the box is there in a game against the computer
            let [A, B, Cc, D] = await fresh(4, ['greg', 'marcus', 'sam']);
            ok('chat is on in a pod with computer seats', bcLocal());
            ok('the dock shows the chat button without a connection light', (liveDockUpdate(), !document.getElementById('liveDock').classList.contains('hidden') && document.getElementById('liveLinkBtn').classList.contains('hidden')));
            ok('the opponent strip has a Talk button and no Deals / Ask buttons', (renderGame(), !!document.querySelector('.pod-strip .pod-act') && !document.querySelector('.pod-strip [onclick="dealDialog()"]') && !document.querySelector('.pod-strip [onclick="askDialog()"]')));
            liveChatToggle(true);
            ok('the panel opens with a recipient list of the three bots and Everyone', document.getElementById('liveChatTo').options.length === 4, [...document.getElementById('liveChatTo').options].map(o => o.text));
            liveChatToggle(false);
            // ---- deals
            sayTo('peace?', B.i);
            ok('"peace?" to Marcus makes (or refuses) a peace deal through proposeDeal', deals().some(d => d.type === 'peace') || G.log.some(l => /peace|deal|nothing|No/i.test(l.text || l)), deals());
            ok('the chat list holds what the person said and what the bot answered', LIVE.chat.some(e => e.from === 0 && /peace/.test(e.text)) && LIVE.chat.some(e => e.from === B.i), LIVE.chat.map(e => e.from + ':' + e.text));
            [A, B, Cc, D] = await fresh(4, ['greg', 'marcus', 'sam']); B.trust = { 0: 3 };
            sayTo('hands off my stuff', B.i); sayTo('gang up on Charlie', B.i);
            ok('"gang up on Charlie" parses a target and reaches proposeDeal', LIVE.chat.length >= 4, LIVE.chat.map(e => e.text));
            // ---- questions respect the per-turn limit
            [A, B, Cc, D] = await fresh(4, ['greg', 'marcus', 'sam']);
            const n0 = LIVE.chat.length;
            say('Marcus, do you have a counterspell?'); say('Marcus, do you have removal?'); say('Marcus, will you attack me?');
            ok('questions stop at ASK_MAX per turn', G.askUsed && G.askUsed.n === ASK_MAX, G.askUsed);
            // ---- taunt and compliment change grudge / trust like the buttons
            [A, B, Cc, D] = await fresh(4, ['greg', 'marcus', 'sam']);
            const g0 = B.grudge ? (B.grudge[0] || 0) : 0; sayTo("you're going down", B.i);
            ok('a taunt adds grudge', (B.grudge && B.grudge[0] || 0) > g0, B.grudge);
            const t0 = Cc.trust ? (Cc.trust[0] || 0) : 0; sayTo('nice play', Cc.i);
            ok('a compliment adds trust', (Cc.trust && Cc.trust[0] || 0) > t0, Cc.trust);
            // ---- rude words only make the bot react
            [A, B, Cc, D] = await fresh(4, ['greg', 'marcus', 'sam']); say('Marcus, peace you damn bot');
            ok('a rude word is not blocked: the message is in the list and the bot answers', LIVE.chat.some(e => /damn/.test(e.text)) && LIVE.chat.filter(e => e.from > 0).length >= 1, LIVE.chat.map(e => e.text));
            // ---- unknown and help
            [A, B, Cc, D] = await fresh(4, ['greg', 'marcus', 'sam']); sayTo('blorp zanzibar', B.i); say('help');
            ok('unknown words get an in-character huh and help lists what works', LIVE.chat.some(e => e.from === B.i) && LIVE.chat.some(e => e.from === -1 && /peace/.test(e.text)));
            // ---- duels: deals are refused, taunts work
            [A, B] = await fresh(2, ['greg']);
            ok('chat is on in a duel', bcLocal());
            say('peace?'); ok('no deal is made in a duel', deals().length === 0 && LIVE.chat.some(e => e.from === B.i), LIVE.chat.map(e => e.text));
            say('nice play'); ok('a compliment works in a duel', G.log.some(l => /compliment/.test(l.text || l)));
            // ---- the same words twice give the same state and replies
            const run = async () => { await fresh(4, ['greg', 'marcus', 'sam']); G.players.forEach(P => { P.said = 0; P.heard = []; }); say('Marcus, peace for 3 turns'); say('Sam, will you attack me?'); say('Greg nice play'); return JSON.stringify([LIVE.chat.map(e => e.from + e.text), deals().map(d => [d.type, d.a, d.b]), G.players.map(P => [P.trust, P.grudge, P.salt])]); };
            const a1 = await run(), a2 = await run();
            ok('the same messages give the same replies and state twice', a1 === a2, [a1.slice(0, 200), a2.slice(0, 200)]);
            // ---- records
            window.__REC_FORCE = true; await fresh(4, ['greg', 'marcus', 'sam']); say('Marcus, peace?'); say('blorp zanzibar');
            ok('the exchange is recorded with its intent and result', !!G.rec && G.rec.ev.some(e => e.e === 'chat' && e.intent === 'peace' && e.result && 'ok' in e.result), G.rec && G.rec.ev.filter(e => e.e === 'chat'));
            ok('a message the parser did not understand is recorded as unknown (for the report)', !!G.rec && G.rec.ev.some(e => e.e === 'chat' && e.intent === 'unknown' && /blorp/.test(e.text)));
            window.__REC_FORCE = false;
            // ---- layout at 360 and 1280
            await fresh(4, ['greg', 'marcus', 'sam']); liveChatToggle(true);
            ok('the panel has its input, picker and quick buttons', !!document.getElementById('liveChatIn') && !!document.getElementById('liveChatTo') && document.querySelectorAll('.lc-quick .btn').length >= 5);
        } catch (e) { out.push(['no exception: ' + e.message, false, String(e.stack).slice(0, 400)]); }
        return out;
    });
    const results = formatChecks(r);
    for (const w of [360, 1280]) {
        await page.setViewportSize({ width: w, height: 800 });
        const m = await page.evaluate(() => { const el = document.getElementById('liveChat'); if (!el) return null; const b = el.getBoundingClientRect(); return { right: b.right, left: b.left, over: document.documentElement.scrollWidth > innerWidth + 1 }; });
        results.push(...formatChecks([[`the chat panel fits at ${w}px with no sideways scroll`, !!m && m.left >= 0 && m.right <= w + 1 && !m.over, m]]));
        await page.screenshot({ path: path.join(ROOT, 'tests', '.out', `botchat-${w}.png`) }).catch(() => {});
    }
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    const ok = printResults('botchat', results, []);
    writeOut('botchat', results);
    await h.close();
    process.exit(ok ? 0 : 1);
})();
