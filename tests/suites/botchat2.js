// Bots that talk back more (2026-12-10, docs/spellslinger-bot-chat-plan.md Phase 4): "why me?", offers and counter-offers answered in the chat, deals said in the open, leaks, reminders, overhearing.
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
            // ---- why me?
            let [A, B, Cc, D] = await fresh(4, ['greg', 'marcus', 'sam']);
            B.lastWhy = { turn: G.turn, defender: 0, reason: 'archenemy' };
            sayTo('why did you attack me?', B.i);
            ok('"why did you attack me?" is answered from the stored reason (archenemy)', LIVE.chat.some(e => e.from === B.i && /running away|archenemy|far ahead|biggest problem/i.test(e.text)), LIVE.chat.map(e => e.text));
            [A, B, Cc, D] = await fresh(4, ['greg', 'marcus', 'sam']);
            B.lastWhy = { turn: G.turn, defender: Cc.i, reason: 'lethal' }; sayTo('why me?', B.i);
            ok('a bot that hit somebody else says so, by name', LIVE.chat.some(e => e.from === B.i && /Charlie|Bravo|Alpha/.test(e.text) && /not you|weren't my target|problem|picked/i.test(e.text)), LIVE.chat.map(e => e.text));
            [A, B, Cc, D] = await fresh(4, ['greg', 'marcus', 'sam']); sayTo('why did you attack me?', B.i);
            ok('a bot that has not attacked anyone says so', LIVE.chat.some(e => e.from === B.i && /haven't|not that i recall|don't know/i.test(e.text)), LIVE.chat.map(e => e.text));
            // the reason is really stored by the attack choice
            [A, B, Cc, D] = await fresh(4, ['greg', 'marcus', 'sam']); G.arch = A.i; T.put(B, C['Grizzly Bears']); B.bf.forEach(o => { o.sick = false; });
            const picked = aiPickDefender(B);
            ok('aiPickDefender stores why (P.lastWhy)', B.lastWhy && B.lastWhy.defender === (picked ? picked.i : -1) && typeof B.lastWhy.reason === 'string', B.lastWhy);
            // ---- an offer from a bot is answered in the chat, not in a modal
            [A, B, Cc, D] = await fresh(4, ['greg', 'marcus', 'sam']);
            window.__ASK_UI = true;
            const pr = askYes(A, 'Bravo offers peace. Accept?', { yes: 'Accept', no: 'No deal', chat: B.i });
            await new Promise(r => setTimeout(r, 50));
            const offer = LIVE.chat.find(e => e.offer);
            ok('the offer is in the chat list with buttons, and no modal opened', !!offer && !document.querySelector('#modalHost .ask') && !!document.getElementById('liveChat') && /Accept/.test(document.getElementById('liveChatList').innerHTML), offer);
            liveChatToggle(false);
            ok('the chat cannot be closed while an offer waits', !!document.getElementById('liveChat') && bcOfferOpen());
            bcAnswer(offer.offer, true);
            ok('answering in the chat resolves the question', (await pr) === true && !bcOfferOpen());
            ok('the answered offer shows what was chosen', /accepted/.test(document.getElementById('liveChatList').innerHTML));
            const pr2 = askYes(A, 'Another offer?', { yes: 'Accept', no: 'No', chat: B.i }); await new Promise(r => setTimeout(r, 20)); bcAnswer(BC_OFFER.id, false);
            ok('declining works too', (await pr2) === false);
            const pr3 = askYes(A, 'A plain question', { yes: 'Yes', no: 'No' }); await new Promise(r => setTimeout(r, 20));
            ok('a question that is not a bot offer still opens the modal', !!document.querySelector('#modalHost .ask')); window.__ask(true); await pr3; window.__ASK_UI = false;
            // ---- a counter-offer is a button
            [A, B, Cc, D] = await fresh(4, ['greg', 'marcus', 'sam']); B.trust = { 0: 6 };
            bcCounterOffer(B, A, { type: 'peace', x: null }); liveChatToggle(true);
            ok('a counter-offer shows a button for the person it is for', /Take it/.test(document.getElementById('liveChatList').innerHTML));
            const ce = LIVE.chat.find(e => e.counter); bcCounterTake(ce.at);
            ok('taking it sends the deal (a peace with that bot exists)', (G.deals || []).some(d => !d.over && d.type === 'peace' && d.b === B.i), G.deals);
            ok('the button is gone after taking it', !/Take it/.test(document.getElementById('liveChatList').innerHTML));
            // ---- deals said in the open and leaked
            [A, B, Cc, D] = await fresh(4, ['greg', 'marcus', 'sam']); LIVE.chat = []; LIVE.chatSeen = new Set();
            makeDeal(B, Cc, 'peace');
            ok('a bot-to-bot peace is said to the table', LIVE.chat.some(e => e.from === B.i && /understanding|made peace|bothering|at peace/i.test(e.text)), LIVE.chat.map(e => e.text));
            let leaks = 0; for (let t = 1; t <= 12; t++) { [A, B, Cc, D] = await fresh(4, ['greg', 'marcus', 'sam']); G.turn = t; makeDeal(B, Cc, 'peace'); if (LIVE.chat.some(e => e.from === D.i && /hear|friendly|going on|stopped fighting/i.test(e.text))) leaks++; }
            ok('some bot-to-bot deals leak, but not all (by a hash of turn and seats)', leaks > 0 && leaks < 12, leaks);
            const lk = []; for (let r = 0; r < 2; r++) { let n = 0; for (let t = 1; t <= 12; t++) { await fresh(4, ['greg', 'marcus', 'sam']); G.turn = t; makeDeal(G.players[1], G.players[2], 'peace'); if (LIVE.chat.some(e => e.from === 3 && /hear|friendly|going on|stopped fighting/i.test(e.text))) n++; } lk.push(n); }
            ok('the same turns leak the same way twice (no random numbers)', lk[0] === lk[1], lk);
            // ---- reminders
            [A, B, Cc, D] = await fresh(4, ['greg', 'marcus', 'sam']); makeDeal(A, B, 'peace'); LIVE.chat = []; LIVE.chatSeen = new Set();
            bcReminders(A);
            ok('a bot with a deal reminds the person at the start of their turn', LIVE.chat.some(e => e.from === B.i && /deal|arrangement|word/i.test(e.text)), LIVE.chat.map(e => e.text));
            const before = LIVE.chat.length; bcReminders(A);
            ok('and only once per deal', LIVE.chat.length === before);
            // ---- being named in a gang-up
            [A, B, Cc, D] = await fresh(4, ['greg', 'marcus', 'sam']); LIVE.chat = []; LIVE.chatSeen = new Set(); sayTo('gang up on Charlie', B.i);
            ok('a bot named as the target hears it and answers', LIVE.chat.some(e => e.from === D.i && /heard|hear|Talking about me|Plotting/.test(e.text)), LIVE.chat.map(e => e.from + ':' + e.text));
        } catch (e) { out.push(['no exception: ' + e.message, false, String(e.stack).slice(0, 500)]); }
        return out;
    });
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    const ok = printResults('botchat2', results, []);
    writeOut('botchat2', results);
    await h.close();
    process.exit(ok ? 0 : 1);
})();
