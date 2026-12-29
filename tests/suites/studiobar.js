// Creator Studio top bar (2026-12-29): File, the views, Export and Present; every action is still there, at desktop, tablet and phone widths.
'use strict';
const path = require('path');
const { launch, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');
const OUT = n => path.join(ROOT, 'tests', '.out', n);
(async () => {
    const checks = [], ok = (l, c, d) => checks.push(...formatChecks([[l, !!c, d]]));
    const h = await launch(), errs = [];
    await h.ctx.route(/api\.scryfall\.com|json\.edhrec\.com|cloud\.spellslingerduels\.app/, r => r.abort());
    const page = await h.ctx.newPage(); page.on('pageerror', e => errs.push(String(e))); page.on('dialog', d => d.dismiss());
    await page.goto(new URL('Creator_Slides.html', h.server.url || h.server).href);
    // which actions the bar still reaches
    await page.evaluate(() => { window.__calls = []; ['saveProjectFile', 'resetStudio', 'openDeckModal', 'togglePresent', 'openCleanStageWindow', 'toggleRemote', 'exportSlidePNG', 'openThumbMaker', 'copyYouTubeDesc', 'togglePane', 'setWorkspaceMode'].forEach(n => { window[n] = a => window.__calls.push(a ? n + ':' + a : n); }); window.__file = 0; document.getElementById('projectFile').click = () => { window.__file++; }; });
    for (const [w, hgt] of [[1500, 900], [1000, 800], [360, 760]]) {
        await page.setViewportSize({ width: w, height: hgt });
        await page.evaluate(() => { window.__calls.length = 0; });
        const press = async (menu, text) => { if (menu) await page.click(menu); await page.click(`.studio-bar button:visible:has-text("${text}")`, { timeout: 3000 }); };
        for (const [menu, text] of [['#fileMenuBtn', 'Save project file'], ['#fileMenuBtn', 'Open project file'], ['#fileMenuBtn', 'Reset Studio'], [null, 'Load deck'], [null, 'Present'], ['#presentMenuBtn', 'Present full screen'], ['#presentMenuBtn', 'Pop-out stage'], ['#presentMenuBtn', 'Floating controls'],
            ['#exportMenuBtn', '1080p PNG'], ['#exportMenuBtn', 'Thumbnail'], ['#exportMenuBtn', 'YouTube'], [null, 'Teleprompter'], [null, '100-Card Board'], [null, 'Slides']]) await press(menu, text);
        const calls = await page.evaluate(() => window.__calls.join());
        ok(`${w}px: every action works from the bar`, calls === 'saveProjectFile,resetStudio,openDeckModal,togglePresent,togglePresent,openCleanStageWindow,toggleRemote,exportSlidePNG,openThumbMaker,copyYouTubeDesc,setWorkspaceMode:teleprompter,setWorkspaceMode:overview,setWorkspaceMode:slides', calls);
        for (const b of ['#fileMenuBtn', '#exportMenuBtn', '#presentMenuBtn']) {
            await page.click(b);
            const r = await page.evaluate(() => { const m = document.querySelector('.studio-bar .menu-pop.open'), x = m.getBoundingClientRect(); return { n: document.querySelectorAll('.menu-pop.open').length, l: Math.round(x.left), r: Math.round(x.right) }; });
            ok(`${w}px: ${b} opens one menu that fits the screen`, r.n === 1 && r.l >= 0 && r.r <= w, r);
            await page.keyboard.press('Escape');
        }
        ok(`${w}px: Escape closes menus, no sideways scroll`, await page.evaluate(() => !document.querySelector('.menu-pop.open') && document.documentElement.scrollWidth <= innerWidth + 1));
        await page.screenshot({ path: OUT(`studiobar-${w}.png`), clip: { x: 0, y: 0, width: w, height: w > 1100 ? 60 : 180 } });
    }
    await page.setViewportSize({ width: 1500, height: 900 });
    await page.click('#presentMenuBtn'); await page.screenshot({ path: OUT('studiobar-menu.png') });
    ok('no page errors', errs.length === 0, errs.slice(0, 3));
    const good = printResults('studiobar', checks); writeOut('studiobar', checks); await h.close(); process.exit(good ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
