// 🎬 Bot Theater, the recording screen and the card spotlight (16s-theater.js, 2026-12-28). Offline: decks are built from the card file.
'use strict';
const fs = require('fs'); const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');
(async () => {
    const h = await launch({ profileDir: undefined });
    await h.ctx.route('http://spellslinger.test/__cards.json', r => r.fulfill({ status: 200, contentType: 'application/json', body: fs.readFileSync(path.join(ROOT, 'tests', 'data', 'cards_all.json')) }));
    const { page, errors } = await openTestPage(h.ctx, h.server); await installHelpers(page);
    const checks = [], add = (l, c, d) => { checks.push(...formatChecks([[l, !!c, d]])); };
    const shot = n => page.screenshot({ path: path.join(ROOT, 'tests', '.out', `theater-${n}.png`) });
    const till = (fn, ms = 20000, arg) => page.waitForFunction(fn, arg, { timeout: ms, polling: 50 }).then(() => true, () => false);
    await page.setViewportSize({ width: 1440, height: 900 });
    const found = await page.evaluate(async () => {
        const raw = await (await fetch('/__cards.json')).json(), by = {};
        raw.forEach(c => { const k = c.name.toLowerCase(); if (!by[k]) by[k] = c; const f = c.card_faces && c.card_faces[0] && c.card_faces[0].name; if (f && !by[f.toLowerCase()]) by[f.toLowerCase()] = c; });
        const pic = (n, i) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="252" height="352"><rect width="252" height="352" rx="14" fill="hsl(${(i * 53) % 360} 35% 28%)"/><rect x="14" y="44" width="224" height="150" fill="hsl(${(i * 53) % 360} 45% 52%)"/><text x="14" y="32" font-size="17" fill="white" font-family="sans-serif">${n.replace(/[&<]/g, '')}</text></svg>`);
        let i = 0; const seen = {};
        const get = n => { const k = n.toLowerCase(); if (seen[k]) return seen[k]; const c = by[k] || by[k.split(' // ')[0]]; if (!c) return null; const s = remember(c); s.img = s.imgS = pic(s.name, ++i); return (seen[k] = s); };
        window.thDeck = key => {
            const v = VERIFIED_DECKS.find(x => x.key === key), p = parseDeckText(v.text), rows = [...p.main, ...p.commander].map(e => ({ card: get(e.name), n: e.n, name: e.name }));
            const cname = dchVerifiedCmdr(v), commander = get(cname);
            const entries = rows.filter(r => r.card && r.card.id !== commander.id).map(({ card, n }) => ({ card, n }));
            return { name: v.name, format: 'commander', commander, entries, aiStyle: v.style || inferStyle(entries) };
        };
        // real pacing and pop-ups, as on the live page
        AUTOPLAY = false; window.__TEST = false; window.__coins = profile.coins;
        window.D = ['isshin', 'zeriam', 'tuktuk', 'mbaku'].map(thDeck);
        window.thState = () => ({ turn: G.turn, active: G.active, life: G.players.map(P => P.life), hands: G.players.map(P => P.hand.map(o => o.card.name).join('|')), bf: G.players.map(P => P.bf.map(o => o.card.name).sort().join('|')), lib: G.players.map(P => P.library.length) });
        return D.map(d => d.entries.reduce((a, e) => a + e.n, 0));
    });
    add('four 99-card decks', found.every(n => n === 99), found);
    // ---- setup panel ----
    await page.evaluate(() => theaterPanel()); await page.waitForTimeout(100);
    add('the setup shows four seats', await page.locator('#modalHost .seat-btn').count() === 4);
    await shot('setup');
    await page.click('#modalHost .seat-btn'); await page.waitForTimeout(400);
    add('a seat opens the deck chooser', await page.evaluate(() => !!document.querySelector('#chooserHost') && /seat 1/.test(document.querySelector('#chooserHost h2').textContent)));
    await page.evaluate(() => { const x = DCH.items.find(y => y.value === 'v|isshin'); const cb = DCH.o.onPick; closeDeckChooser(); cb(x); });
    add('the pick shows on the seat', /Isshin/.test(await page.textContent('#modalHost .pod-seats')));
    await page.evaluate(() => { theaterSet('seats', ['random', 'random', 'random', 'random']); closeModal(); });
    // ---- a show ----
    await page.evaluate(() => { theaterStart(D, 4242); });
    add('the game starts with four computer players and nobody is "you"', await till(() => G && G.players.length === 4 && G.players.every(P => P.isAI) && !you(G.players[0]) && G.phase !== 'setup'));
    add('no question is asked and no cover screen shows', await page.evaluate(() => $('hsCover').classList.contains('hidden') && !$('modalHost').innerHTML));
    add('characters are at the table', await till(() => G.players.every(P => P.char), 5000));
    add('the play-by-play runs', await till(() => !!actCur));
    add('a card reaches the spotlight', await till(() => document.querySelector('#recSpotBox img') && document.querySelector('#recSpotBox .rec-cap strong').textContent.length > 2, 30000));
    const layout = await page.evaluate(() => { const g = $('game').getBoundingClientRect(), r = $('recRail').getBoundingClientRect(), c = $('recCam').getBoundingClientRect(); return { g: [g.left, g.right], r: [r.left, r.right], cam: c.width / c.height, camIn: c.bottom <= innerHeight, over: g.right > r.left + 1 }; });
    add('the rail sits beside the table, not over it', !layout.over && Math.abs(layout.cam - 16 / 9) < 0.05 && layout.camIn, layout);
    add('the rail shows the other three hands', await page.evaluate(() => document.querySelectorAll('#recHands .rec-hand').length === 3 && [...document.querySelectorAll('#recHands .rec-hand')].every((e, i) => e.querySelectorAll('.rec-hc button').length === G.players.filter(P => P !== me())[i].hand.length)));
    add('the bottom of the table follows the turn', await page.evaluate(() => { renderGame(); return me() === G.players[G.active]; }));
    const spot = await page.evaluate(() => { const cs = [D[0].commander, D[0].entries[0].card], n = cs.map(c => c.name), out = []; for (const [msg, turn] of [[`${n[0]} casts ${n[1]}.`], [`${n[0]} takes 3 damage.`], [`— Turn 5: ${n[0]}'s turn —`, true]]) { SPOT.card = null; spotlightLine(msg, cs, turn); out.push(SPOT.card && SPOT.card.name); } return { out, n }; });
    add('the spotlight shows the card played, not the bot named after its commander', spot.out[0] === spot.n[1] && spot.out[1] === null && spot.out[2] === spot.n[0], spot);
    // pause freezes everything
    await page.keyboard.press('Space'); await page.waitForTimeout(3500);
    const s1 = await page.evaluate(() => JSON.stringify(thState())); await page.waitForTimeout(4000);
    const s2 = await page.evaluate(() => JSON.stringify(thState()));
    add('Space pauses the show', s1 === s2 && await page.evaluate(() => TH.paused));
    const n0 = await page.evaluate(() => G.logN || G.log.length);
    await page.keyboard.press('ArrowRight');
    add('→ plays one step and pauses again', await till(() => TH.paused && !TH.step, 15000));
    await shot('pod');
    await page.evaluate(() => { theaterCam('2'); });
    add('the camera can stay on a seat', await page.evaluate(() => me().i === 2 && document.querySelectorAll('#hand .hc').length >= 1));
    await page.waitForTimeout(1500); // the step just shown may still be finishing
    const before = await page.evaluate(() => JSON.stringify(thState()));
    await page.evaluate(() => document.querySelector('#hand .hc').click());
    await page.evaluate(() => { endMyTurn(); goToCombat(); tapAllLands(); concede(); });
    await page.waitForTimeout(300);
    add('a tap only spotlights the card; nothing can be played', before === await page.evaluate(() => JSON.stringify(thState())) && await page.evaluate(() => !$('sheetHost').innerHTML && !G.over && SPOT.pin));
    await page.keyboard.press('c'); await page.waitForTimeout(2900);
    add('C clears the screen and the controls fade', await page.evaluate(() => document.body.classList.contains('rec-clean') && document.body.classList.contains('rec-idle') && getComputedStyle($('theaterBar')).pointerEvents === 'none'));
    await shot('clean');
    await page.mouse.move(300, 300); await page.waitForTimeout(100);
    add('moving the mouse brings them back', await page.evaluate(() => !document.body.classList.contains('rec-idle')));
    await page.keyboard.press('c');
    // recording options
    await page.evaluate(() => recPanel()); await page.waitForTimeout(100); await shot('panel');
    await page.evaluate(() => { recSet('cam', 'green'); recSet('rail', 'left'); closeSheet(); });
    add('the rail moves left with a green box', await page.evaluate(() => $('recRail').getBoundingClientRect().left === 0 && $('game').getBoundingClientRect().left > 200 && getComputedStyle($('recCam')).backgroundColor === 'rgb(0, 177, 64)'));
    await page.evaluate(() => { recSet('rail', 'off'); });
    add('without the rail the spotlight floats', await page.evaluate(() => { spotlightCard(G.players[0].hand[0] ? G.players[0].hand[0].card : D[0].commander, 'Test', true); return !$('recRail') && !!$('recSpotFloat'); }));
    await shot('float');
    await page.evaluate(() => { recSet('rail', 'right'); recSet('cam', 'frame'); });
    // leaving mid-show, then the same seed plays the same game (fast)
    await page.evaluate(() => { theaterLeave(); });
    add('leaving stops the show and closes the table', await page.evaluate(() => $('game').classList.contains('hidden') && G.over && GAME_RNG === null && !document.body.classList.contains('rec-theater') && !$('theaterBar')));
    const run = async () => {
        await page.evaluate(() => { window.__marks = []; TH.leftAt = 0; window.__TEST = false; window.__LIVE_FAST = true; if (!window.__hooked) { window.__hooked = true; const b = beginTurn; beginTurn = function () { if (theaterOn()) __marks.push(JSON.stringify(thState())); return b.apply(this, arguments); }; const sc = actScale; actScale = ms => (window.__fast ? 1 : sc(ms)); const bt = botThink; botThink = function () { return window.__fast ? Promise.resolve() : bt.apply(this, arguments); }; } window.__fast = true; theaterStart(D.slice(0, 2), 99); });
        const done = await till(() => G.over && !!document.querySelector('#modalHost .end-summary'), 90000);
        return { done, marks: await page.evaluate(() => __marks) };
    };
    const a = await run();
    add('a 1 vs 1 show plays to the end and names the winner', a.done && /wins!|Draw/.test(await page.textContent('#modalHost h2').catch(() => '')), a.marks.length);
    await shot('end');
    await page.evaluate(() => theaterLeave());
    const b = await run();
    add('the same seed plays the same game again', b.done && a.marks.length === b.marks.length && a.marks.every((m, i) => m === b.marks[i]), [a.marks.length, b.marks.length]);
    add('a show pays nothing', await page.evaluate(() => profile.coins === __coins));
    await page.evaluate(() => { theaterLeave(); window.__fast = false; window.__LIVE_FAST = false; });
    // the recording screen in an ordinary game: your own plays reach the spotlight, and the opponent's hand never does
    const own = await page.evaluate(async () => {
        window.__TEST = true; REC.rail = 'right'; REC.spot = true;
        newGame({ ...D[0] }, D[1], null); for (let i = 0; i < 40 && !$('keepBtn'); i++) await new Promise(r => setTimeout(r, 50));
        $('keepBtn').click(); await new Promise(r => setTimeout(r, 400)); G.phase = 'main1'; G.active = 0; G.busy = false;
        const o = G.players[0].hand.find(x => Rx(x).kind === 'land') || G.players[0].hand[0]; SPOT.card = null;
        if (Rx(o).kind === 'land') await playLand(G.players[0], o); else { pull(G.players[0].hand, o); G.players[0].bf.push(o); log(`You cast ${o.card.name}.`); }
        await new Promise(r => setTimeout(r, 200)); renderGame();
        const res = { spot: SPOT.card && SPOT.card.name, want: o.card.name, hands: $('recHands').innerHTML, rail: !!$('recRail'), bar: !!$('theaterBar'), you: you(G.players[0]), tools: getComputedStyle(document.querySelector('.hand-tools')).display !== 'none' };
        G.over = true; leaveGame(); REC.rail = 'off'; REC.spot = false; window.__TEST = false; return { ...res, gone: !$('recRail') };
    });
    add('in your own game the spotlight shows your plays and no hidden hand', own.spot === own.want && own.hands === '' && own.rail && !own.bar && own.you && own.tools && own.gone, own);
    // phone
    await page.setViewportSize({ width: 390, height: 800 });
    await page.evaluate(() => { window.__TEST = false; TH.leftAt = 0; theaterStart(D, 7); });
    await till(() => theaterOn() && G.phase !== 'setup' && !!actCur); await page.waitForTimeout(2500);
    add('phones get the controls and no rail', await page.evaluate(() => { const r = $('theaterBar').getBoundingClientRect(); return !$('recRail') && r.left >= 0 && r.right <= 391 && r.bottom <= innerHeight + 1 && document.documentElement.scrollWidth <= 391; }));
    await shot('phone');
    await page.evaluate(() => theaterLeave());
    add('no page errors', errors.length === 0, errors.slice(0, 3));
    const good = printResults('theater', checks); writeOut('theater', checks); await h.close(); process.exit(good ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
