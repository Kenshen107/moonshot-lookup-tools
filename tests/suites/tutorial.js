// Learn to play (16o-tutorial.js): each lesson sets up its fixed hand, and playing the steps by hand-driven calls finishes it.
'use strict';
const path = require('path');
const { launch, formatChecks, printResults, writeOut } = require('../lib/harness');
(async () => {
    const h = await launch({ profileDir: path.join(__dirname, '..', '.cache', process.env.TEST_PROFILE || 'tutorial') });
    const results = [], errors = [];
    const check = (l, c, d) => results.push(...formatChecks([[l, c, d]]));
    for (const [w, hh] of [[1280, 800], [390, 844]]) {
        const page = await h.ctx.newPage();
        page.on('pageerror', e => errors.push(`${w}: ${e.message}`));
        await page.setViewportSize({ width: w, height: hh });
        await page.goto(`${h.server.url}/Spellslinger_Duels.html`);
        await page.waitForFunction('window.__gameLoaded && typeof tutStart === "function" && typeof profile !== "undefined" && profile', null, { timeout: 60000 });
        await page.evaluate(() => { document.querySelectorAll('#modalHost *').length && closeModal(); tutorialPanel(); });
        check(`${w}px: the panel lists 4 lessons`, await page.evaluate(() => document.querySelectorAll('.tut-lesson').length === 4));
        await page.evaluate(() => closeModal());
        const bad = [];
        for (const id of ['turn', 'combat', 'stack', 'commander']) {
            await page.evaluate(x => tutStart(x), id);
            // the lesson's cards come from Scryfall, so wait for the lesson, not for a fixed time
            await page.waitForFunction(() => typeof TUT !== 'undefined' && TUT && TUT.started && G && document.getElementById('tutBubble'), null, { timeout: 40000 }).catch(() => {});
            await page.waitForTimeout(600);
            const s = await page.evaluate(() => ({ on: !!TUT, started: TUT && TUT.started, active: G.active, hand: G.players[0].hand.map(o => o.card.name), board: G.players[0].bf.map(o => o.card.name), bubble: !!document.getElementById('tutBubble'), sw: document.documentElement.scrollWidth <= innerWidth + 1, cmd: G.players[0].command.map(o => o.card.name) }));
            check(`${w}px ${id}: the lesson starts with the coach bubble`, s.on && s.started && s.bubble && s.sw, s);
            if (id === 'turn') check(`${w}px: the lesson hand is fixed`, ['Forest', 'Llanowar Elves', 'Grizzly Bears'].every(n => s.hand.includes(n)), s.hand);
            if (id === 'commander') check(`${w}px: the commander waits in the command zone`, s.cmd.includes('Isamaru, Hound of Konda'), s.cmd);
            // play the first steps for real: a land, then a creature
            if (id === 'turn') {
                await page.evaluate(async () => { const P = G.players[0]; const l = P.hand.find(o => o.card.name === 'Forest'); await playLand(P, l); });
                await page.waitForTimeout(800);
                check(`${w}px: playing a land moves to step 2`, await page.evaluate(() => TUT.step >= 1), await page.evaluate(() => TUT.step));
            }
            await page.evaluate(() => { TUT && tutFinish(false); });
            check(`${w}px ${id}: finishing marks it done`, await page.evaluate(x => profile.tutorial.done.includes(x), id));
            await page.evaluate(() => { closeModal(); leaveGame(); });
        }
        // coach tips: the first games explain a choice once
        const tip = await page.evaluate(async () => {
            const t = tutProfile(); t.coachGames = 1; t.seen = []; t.coachOff = false;
            await tutStart('turn'); await new Promise(r => setTimeout(r, 2500)); tutStop();
            G.mode = { type: 'attack', sel: new Set() }; coachTick();
            const shown = !!document.getElementById('tutBubble');
            tutCoachOk('attack'); coachTick();
            const again = !!document.getElementById('tutBubble');
            G.mode = null; leaveGame(); return { shown, again };
        });
        check(`${w}px: a coach tip shows once`, tip.shown && !tip.again, tip);
        await page.close();
    }
    check('no page errors', errors.length === 0, errors.slice(0, 3));
    const ok = printResults('tutorial', results); writeOut('tutorial', results);
    await h.close(); process.exit(ok ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
