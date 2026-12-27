// Accessibility settings (2026-12-25, owner: colorblind settings and text size; spellslinger/04k-a11y.js).
// Checks: the panel opens from the ⚙️ Menu and the phone More sheet, each color-vision setting swaps the mana
// colors, turning one on turns on letters and shapes, every attacking / choosable permanent shows a badge,
// mana dots show letters, text size changes the root size (a phone's game table steps down to 17px),
// the choice survives a reload (set before the first paint), and nothing scrolls sideways.
'use strict';
const path = require('path');
const { launch, formatChecks, printResults } = require('../lib/harness');

(async () => {
    const h = await launch({ profileDir: path.join(__dirname, '..', '.cache', process.env.TEST_PROFILE || 'a11y') });
    const results = [], errors = [];
    const check = (label, ok, detail) => results.push(...formatChecks([[label, ok, detail]]));
    const open = async (w, hh, q) => {
        const page = await h.ctx.newPage();
        page.on('pageerror', e => errors.push(`${w}: ${e.message}`));
        await page.setViewportSize({ width: w, height: hh });
        await page.goto(`${h.server.url}/Spellslinger_Duels.html${q}`);
        await page.waitForFunction('window.__gameLoaded && typeof a11yPanel === "function"', null, { timeout: 60000 });
        return page;
    };
    // Desktop: menu, settings, board badges
    let page = await open(1280, 800, '?uilab=attack&panel=0');
    await page.waitForFunction('typeof G !== "undefined" && G && G.players && document.querySelector("#meSide .perm")', null, { timeout: 30000 });
    await page.waitForTimeout(1200);
    const r = await page.evaluate(() => {
        const out = []; const ok = (l, c, d) => out.push([l, !!c, d]);
        const css = k => getComputedStyle(document.documentElement).getPropertyValue(k).trim().toLowerCase();
        a11ySet('cvd', ''); a11ySet('shapes', false); a11ySet('text', '');
        desktopMenuSheet(); const btn = [...document.querySelectorAll('#sheetHost .btn')].find(x => /Accessibility/.test(x.textContent)); closeSheet();
        ok('the ⚙️ Menu has ♿ Accessibility', !!btn);
        moreSheet(); const b2 = [...document.querySelectorAll('#sheetHost .btn')].find(x => /Accessibility/.test(x.textContent)); closeSheet();
        ok('the phone More sheet has it too', !!b2);
        a11yPanel();
        ok('the panel has 3 color-vision and 3 text-size choices', document.querySelectorAll('#a11yBox input[name=cvd]').length === 3 && document.querySelectorAll('#a11yBox input[name=text]').length === 3);
        const r0 = css('--mana-R');
        const vis = el => getComputedStyle(el).display !== 'none';
        ok('no badges with letters and shapes off', ![...document.querySelectorAll('.stb')].some(vis));
        a11ySet('cvd', 'rg');
        ok('red-green swaps the red mana color', css('--mana-R') === '#ca3f1d' && css('--mana-R') !== r0, [r0, css('--mana-R')]);
        ok('turning on a color-vision setting turns on letters and shapes', document.documentElement.dataset.shapes === 'on');
        a11ySet('cvd', 'by');
        ok('blue-yellow swaps the blue mana color', css('--mana-U') === '#3f83cf', css('--mana-U'));
        const atk = [...document.querySelectorAll('#meSide .perm.attacking, #meSide .perm.selectable, #oppSide .perm.attacking, #oppSide .perm.selectable')];
        const badged = atk.filter(p => { const s = p.querySelector(':scope > .stb'); return s && vis(s) && getComputedStyle(s, '::after').content.length > 2; });
        ok('every attacking or choosable permanent shows a badge', atk.length > 0 && badged.length === atk.length, [atk.length, badged.length]);
        const pip = document.querySelector('#a11yBox .pip.R');
        ok('mana dots show their letter', pip && /R/.test(getComputedStyle(pip, '::after').content), pip && getComputedStyle(pip, '::after').content);
        const line = document.querySelector('.arw-line.attack');
        ok('attack arrows are solid lines', !line || getComputedStyle(line).strokeDasharray === 'none', line && getComputedStyle(line).strokeDasharray);
        a11ySet('shapes', false);
        ok('letters and shapes can be turned off on their own', !document.documentElement.dataset.shapes && document.documentElement.dataset.cvd === 'by');
        a11ySet('text', 'larger');
        ok('Larger text: root size 20px', getComputedStyle(document.documentElement).fontSize === '20px', getComputedStyle(document.documentElement).fontSize);
        a11ySet('text', 'large');
        ok('Large text: root size 18px', getComputedStyle(document.documentElement).fontSize === '18px');
        ok('saved for the <head> script', JSON.parse(localStorage.getItem('spA11y')).text === 'large');
        ok('no sideways scroll at 1280px', document.documentElement.scrollWidth <= innerWidth + 1);
        a11ySet('text', 'larger'); a11ySet('shapes', true);
        closeModal();
        return out;
    });
    results.push(...formatChecks(r));
    await page.close();
    // A reload keeps the settings, set before the first paint
    page = await h.ctx.newPage();
    page.on('pageerror', e => errors.push(`reload: ${e.message}`));
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`${h.server.url}/Spellslinger_Duels.html?panel=0`, { waitUntil: 'domcontentloaded' });
    const early = await page.evaluate(() => [document.documentElement.dataset.cvd, document.documentElement.dataset.textsize, document.documentElement.dataset.shapes]);
    check('after a reload the settings are on before the scripts run', early[0] === 'by' && early[1] === 'larger' && early[2] === 'on', early);
    await page.close();
    // Phone: Larger stays at Large while the table is open; no sideways scroll
    for (const [w, hh] of [[360, 740], [412, 915]]) {
        page = await open(w, hh, '?uilab=attack&panel=0');
        await page.waitForFunction('document.body.classList.contains("table-open") && document.querySelector("#meSide .perm")', null, { timeout: 30000 });
        await page.waitForTimeout(1200);
        const p = await page.evaluate(() => ({ fs: getComputedStyle(document.documentElement).fontSize, sw: document.documentElement.scrollWidth, w: innerWidth,
            lands: [...document.querySelectorAll('#meSide .perm.land')].filter(e => { const r = e.getBoundingClientRect(), s = document.getElementById('meSide').getBoundingClientRect(); return r.height > 2 && r.top + r.height / 2 <= s.bottom; }).length }));
        check(`${w}px: during a game the table text steps down to 17px`, p.fs === '17px', p.fs);
        check(`${w}px: no sideways scroll`, p.sw <= p.w + 1, p);
        check(`${w}px: your lands are still on screen`, p.lands > 0, p.lands);
        await page.evaluate(() => { a11yPanel(); });
        await page.waitForTimeout(200);
        const s = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
        check(`${w}px: the panel fits`, s);
        await page.close();
    }
    check('no page errors', errors.length === 0, errors.slice(0, 3));
    const good = printResults('a11y', results);
    await h.close(); process.exit(good ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
