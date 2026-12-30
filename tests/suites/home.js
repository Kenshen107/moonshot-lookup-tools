// Home screen (Arena Lobby): title, Play buttons, shortcuts, quests, deck card, the About coverage; fits phones and desktop with no sideways scroll.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, printResults, writeOut, ROOT } = require('../lib/harness');

async function main() {
    const results = [];
    const shots = path.join(ROOT, 'tests', '.out');
    fs.mkdirSync(shots, { recursive: true });
    const h = await launch();
    const { page, errors } = await openTestPage(h.ctx, h.server);
    await installHelpers(page);
    for (const [w, ht] of [[360, 740], [412, 915], [768, 1000], [1280, 800]]) {
        await page.setViewportSize({ width: w, height: ht });
        const m = await page.evaluate(async () => {
            ensureProfile(); setMode('sandbox'); showView('home'); renderHome();
            await new Promise(r => setTimeout(r, 200));
            const v = $('view-home'), tiles = [...v.querySelectorAll('.al-play-cta, .al-online-cta, .al-qlink')].filter(t => t.offsetParent);
            return { scrollX: document.documentElement.scrollWidth - document.documentElement.clientWidth, tiles: tiles.length,
                small: tiles.filter(t => t.getBoundingClientRect().height < 24).length, offX: tiles.filter(t => t.getBoundingClientRect().right > innerWidth + 1).length,
                play: Math.round($('homePlayBtn').getBoundingClientRect().height), quests: v.querySelectorAll('.al-q-item').length,
                deck: $('homeDeckShowcase').textContent.trim().length > 0, title: v.querySelector('.al-title').textContent };
        });
        await page.screenshot({ path: path.join(shots, `home-${w}.png`), fullPage: true });
        const tag = `${w}px`;
        results.push({ label: `${tag}: no sideways scroll`, ok: m.scrollX <= 0, detail: JSON.stringify(m) });
        results.push({ label: `${tag}: Play and the shortcuts are on screen and can be tapped`, ok: m.tiles >= 4 && m.small === 0 && m.offX === 0 && m.play >= 44, detail: JSON.stringify(m) });
        results.push({ label: `${tag}: title, daily quests and the deck card are there`, ok: m.quests === 3 && m.deck && /Spellslinger/.test(m.title), detail: JSON.stringify(m) });
    }
    const about = await page.evaluate(() => { homeAboutModal(); const t = document.querySelector('#modalHost .al-about-modal'); const r = { steps: t.querySelectorAll('.home-steps li').length, cov: t.textContent.includes('playable') }; closeModal(); return r; });
    results.push({ label: 'About: the steps and the card coverage', ok: about.steps >= 3 && about.cov, detail: JSON.stringify(about) });
    // Play tab: the VS strip and Start button
    await page.setViewportSize({ width: 360, height: 740 });
    const pv = await page.evaluate(async () => {
        ensureProfile(); setMode('sandbox'); showView('play'); renderPlayView();
        await new Promise(r => setTimeout(r, 300));
        const vs = $('vsStrip'), b = $('startBtn');
        return { vs: !!vs && /VS/.test(vs.textContent), you: !!vs && vs.textContent.includes('You'), h: Math.round(b.getBoundingClientRect().height), steps: document.querySelectorAll('#view-play h2 .step-n').length, scrollX: document.documentElement.scrollWidth - document.documentElement.clientWidth };
    });
    results.push({ label: 'Play tab: VS strip, numbered steps, a tall Start button, no sideways scroll', ok: pv.vs && pv.you && pv.steps === 2 && pv.h >= 44 && pv.scrollX <= 0, detail: JSON.stringify(pv) });
    const extra = await page.evaluate(async () => {
        closeModal(); showView('home'); renderHome();
        [...document.querySelectorAll('#view-home .al-qlink')].find(b => /Invite Friend/.test(b.textContent)).click();
        const invite = !!$('modalHost').querySelector('button[onclick="liveHostClick()"]');
        closeModal();
        let href = '';
        const real = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { href = this.href; };
        downloadMatchCard({ winner: 0, reason: 'Test', turns: 7 });
        HTMLAnchorElement.prototype.click = real;
        return { invite, png: href.startsWith('data:image/png') && href.length > 10000 };
    });
    results.push({ label: 'Invite Friend opens Play online', ok: extra.invite, detail: JSON.stringify(extra) });
    results.push({ label: 'a match card saves as a PNG', ok: extra.png, detail: JSON.stringify(extra) });
    const good = printResults('home', results, errors);
    writeOut('home', { results, errors });
    await h.close();
    process.exit(good ? 0 : 1);
}
main().catch(e => { console.error(e); process.exit(1); });
