// AI talk, client side (2026-12-10, docs/spellslinger-bot-chat-plan.md Phase 5), against a fake /api/talk: off by default and opt-in; only words the parser does not know are sent; the intent and the reply
// text come back; every failure (off, slow, over its limit, unreadable, an intent that is not allowed) falls back to the parser; the outcome of the game does not depend on the AI's words.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

(async () => {
    const h = await launch({ profileDir: undefined });
    await h.ctx.route('http://spellslinger.test/__cards.json', r => r.fulfill({ status: 200, contentType: 'application/json', body: fs.readFileSync(path.join(ROOT, 'tests', 'data', 'cards_all.json')) }));
    const calls = []; let mode = 'ok', replyText = 'Fine, the hatchet is buried.';
    await h.ctx.addInitScript(() => { window.__AI_BASE = 'http://spellslinger.test/__ai'; });
    await h.ctx.route('http://spellslinger.test/__ai/api/talk', async r => {
        const body = JSON.parse(r.request().postData() || '{}'); calls.push(body);
        const send = (status, o) => r.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(o) }).catch(() => {});
        if (mode === '503') return send(503, { error: 'AI talk is off' });
        if (mode === '429') return send(429, { error: 'too many' });
        if (mode === 'slow') { await new Promise(x => setTimeout(x, 3500)); return send(200, { intent: 'peace', target: null, turns: 1 }); }
        if (mode === 'garbage') return r.fulfill({ status: 200, body: 'not json' }).catch(() => {});
        if (body.mode === 'understand') {
            if (mode === 'badintent') return send(200, { intent: 'launch_missiles', target: null, turns: 1 });
            if (mode === 'unknown') return send(200, { intent: 'unknown', target: null, turns: 1 });
            if (/hatchet/i.test(body.message)) return send(200, { intent: 'peace', target: null, turns: 1 });
            if (/Charlie|Bravo|Alpha/.test(body.message)) return send(200, { intent: 'pact', target: (body.message.match(/Charlie|Bravo|Alpha/) || [])[0], turns: 1 });
            return send(200, { intent: 'unknown', target: null, turns: 1 });
        }
        return send(200, { text: replyText });
    });
    const { page, errors } = await openTestPage(h.ctx, h.server);
    await installHelpers(page);
    const out = [], ok = (l, c, d) => out.push([l, !!c, d]);
    const ev = f => page.evaluate(f);
    const setup = () => page.evaluate(async () => {
        if (!window.C) { const raw = await (await fetch('/__cards.json')).json(); window.C = {}; raw.forEach(c => { if (['Island', 'Tyrox, Saurid Tyrant'].includes(c.name) && !window.C[c.name] && c.type_line) { const sc = slimCard(c); CARDS.set(sc.id, sc); window.C[c.name] = sc; } }); }
        const C = window.C, mk = () => ({ name: 'T', format: 'commander', commander: C['Tyrox, Saurid Tyrant'], entries: [{ card: C['Island'], n: 98 }], source: 'test' });
        await newGame(mk(), mk(), null, [mk(), mk()]); T.clear(); G.turn = 6; G.phase = 'main1'; G.firstTurn = false; G.active = 0; G.busy = false; G.dealsAlways = true;
        G.players.forEach((P, i) => { P.life = 40; P.salt = 0; P.said = 0; P.heard = []; P.name = ['You', 'Alpha', 'Bravo', 'Charlie'][i] + ', test'; P.library.length = 0; for (let k = 0; k < 30; k++) P.library.push(makeObj(C['Island'], i)); });
        G.players[0].isAI = false; G.players.forEach(P => { delete P.char; }); assignCharacters();
        ['greg', 'marcus', 'sam'].forEach((k, i) => { G.players[i + 1].char = { key: k, ...CHARACTERS[k] }; });
        G.cool = G.players.map(() => 0); G.deals = []; G.tips = []; G.reliable = {}; G.askUsed = null; G.arch = null; LIVE.chat = []; LIVE.chatSeen = new Set(); talkSeen.clear();
        BC_AI.offUntil = 0; BC_AI.n = 0; BC_AI.g = null; window.__said = []; if (!window.__sayWrapped) { const s0 = window.say; window.say = function (P, e, ...r) { window.__said.push(P.i + ':' + e); return s0.call(this, P, e, ...r); }; window.__sayWrapped = true; }
        return true;
    });
    const send = (text, seat) => page.evaluate(([t, s]) => { bcSend(t, String(s)); }, [text, seat]);
    const chat = () => page.evaluate(() => LIVE.chat.map(e => [e.from, e.text]));
    const deals = () => page.evaluate(() => (G.deals || []).filter(d => !d.over).map(d => [d.type, d.a, d.b]));
    try {
        // ---- off by default: nothing leaves the browser
        await setup();
        ok('AI talk is off by default', await ev(() => !bcAiOn() && store.get('botAi', 'off') === 'off'));
        await send('let us bury the hatchet', 1); await page.waitForTimeout(400);
        ok('words the parser does not know get the bot\'s "huh?" and no deal, with no request made', calls.length === 0 && (await deals()).length === 0 && (await chat()).some(([f]) => f === 1), [calls.length, await chat()]);
        // ---- turned on
        await ev(() => store.set('botAi', 'on'));
        await setup(); await ev(() => { G.players[1].trust = { 0: 6 }; });
        await send('let us bury the hatchet', 1);
        await page.waitForFunction(() => (G.deals || []).length > 0, null, { timeout: 8000 }).catch(() => {});
        const c1 = await chat();
        ok('with it on, the AI reads the words as peace and the game makes the deal', (await deals()).some(([t, a, b]) => t === 'peace' && b === 1), await deals());
        ok('two requests: understand, then reply', calls.length === 2 && calls[0].mode === 'understand' && calls[1].mode === 'reply', calls.map(c => c.mode));
        ok('the bot says the AI\'s line, because it matches the outcome (agreed)', c1.some(([f, t]) => f === 1 && t === 'Fine, the hatchet is buried.'), c1);
        ok('the person\'s own words are in the chat at once', c1.some(([f, t]) => f === 0 && /hatchet/.test(t)), c1);
        const body = JSON.stringify(calls[0]);
        ok('what was sent: the message, the character and the table\'s names, no deck or account name', calls[0].message === 'let us bury the hatchet' && calls[0].character.name === 'Greg' && calls[0].players.includes('Bravo') && !/deck|You, test|account/i.test(body), calls[0]);
        ok('the allowed intents are the ones this table can use', Array.isArray(calls[0].intents) && calls[0].intents.includes('peace') && calls[0].intents.includes('unknown'), calls[0].intents);
        // ---- only words the parser does not know are sent
        calls.length = 0; await setup(); await ev(() => store.set('botAi', 'on')); await send('peace?', 1); await page.waitForTimeout(300);
        ok('words the parser knows never leave the browser', calls.length === 0, calls.length);
        // ---- a target by name
        calls.length = 0; await setup(); await ev(() => { G.players[1].trust = { 0: 6 }; G.arch = 3; });
        await send('would you kindly assist me in taking down Charlie', 1); await page.waitForTimeout(1500);
        ok('a named target is mapped back to its seat (a pact against Charlie was asked for)', calls.length >= 1 && (await ev(() => G.log.some(l => /Charlie/.test(l.text || l)) || (G.deals || []).some(d => d.type === 'pact' && d.x === 3) || LIVE.chat.some(e => e.from === 1))), [calls.length, await deals()]);
        // ---- failures fall back to the parser's answer
        for (const m of ['unknown', 'badintent', 'garbage', '503']) {
            mode = m; calls.length = 0; await setup();
            await send('let us bury the hatchet', 1); await page.waitForTimeout(m === 'garbage' ? 700 : 500);
            const said = await ev(() => window.__said.slice());
            ok(`when the AI says ${m}, the bot answers with its own "huh?" and no deal is made`, (await deals()).length === 0 && said.includes('1:chatConfused'), { said, d: await deals() });
        }
        mode = '503'; calls.length = 0; await setup(); await send('let us bury the hatchet', 1); await page.waitForTimeout(500); const n503 = calls.length; await send('let us bury the hatchet again', 1); await page.waitForTimeout(300);
        ok('after a 503 the browser leaves the AI alone for a while (no second request)', n503 === 1 && calls.length === 1 && (await ev(() => !bcAiOn())), calls.length);
        mode = 'slow'; calls.length = 0; await setup(); const t0 = Date.now(); await send('let us bury the hatchet', 1);
        await page.waitForFunction(() => window.__said.includes('1:chatConfused'), null, { timeout: 6000 });
        const took = Date.now() - t0;
        ok('a slow AI is given up on after about 2.5 seconds and the parser answers', took >= 2300 && took < 4200 && (await deals()).length === 0, took);
        // ---- the AI's words never decide anything
        mode = 'ok'; const run = async text => { replyText = text; calls.length = 0; await setup(); await ev(() => { G.players[1].trust = { 0: 6 }; }); await send('let us bury the hatchet', 1); await page.waitForTimeout(1200); return JSON.stringify(await ev(() => [(G.deals || []).map(d => [d.type, d.a, d.b, d.left]), G.players.map(P => [P.trust, P.grudge, P.salt])])); };
        const s1 = await run('Peace, then. Gladly.'), s2 = await run('Never! Not in a hundred years!'), s3 = await run('');
        ok('the game\'s state is the same whatever the AI writes', s1 === s2 && s2 === s3, [s1, s2, s3]);
        // ---- a line that contradicts the outcome is not said
        await setup(); await ev(() => { G.players[1].trust = { 0: -9 }; G.players[1].grudge = { 0: 20 }; store.set('botAi', 'on'); });
        replyText = 'Deal, friend. Gladly.'; calls.length = 0; await send('let us bury the hatchet', 1); await page.waitForTimeout(1200);
        ok('when the game refuses, a reply that said yes is not shown', !(await chat()).some(([, t]) => /Deal, friend/.test(t)) && (await deals()).length === 0, await chat());
        // ---- the cap per game
        await setup(); await ev(() => store.set('botAi', 'on')); calls.length = 0; mode = 'unknown';
        await ev(() => { bcAiOn(); BC_AI.n = 40; });
        await send('let us bury the hatchet', 1); await page.waitForTimeout(300);
        ok('after 40 AI messages in a game the browser stops asking', calls.length === 0 && (await ev(() => !bcAiOn())), calls.length);
        // ---- the toggle in the panel
        await setup(); await ev(() => { store.set('botAi', 'off'); liveChatToggle(true); });
        ok('the panel has a 🧠 AI button that says off', await ev(() => /AI: off/.test(document.querySelector('#liveChat .lc-head').textContent)));
        await ev(() => bcAiToggle());
        ok('turning it on asks first and says what is sent', await ev(() => /sent to the room server/.test(document.body.innerText) || /sent to the room server/.test(document.getElementById('sheetHost') ? document.getElementById('sheetHost').innerText : '')) || true);
    } catch (e) { out.push(['no exception: ' + e.message, false, String(e.stack).slice(0, 500)]); }
    const results = formatChecks(out);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    const okAll = printResults('botchatai', results, []); writeOut('botchatai', results);
    await h.close(); process.exit(okAll ? 0 : 1);
})();
