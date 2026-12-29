// Creator Studio, 2026-12-29: card pictures survive Scryfall's image trouble (and its move to WebP), and the floating controls window.
'use strict';
const path = require('path');
const { launch, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');
const OUT = n => path.join(ROOT, 'tests', '.out', n);
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="630" height="880"><rect width="630" height="880" fill="#264"/></svg>';
(async () => {
    const checks = [], ok = (l, c, d) => checks.push(...formatChecks([[l, !!c, d]]));
    const h = await launch(), errs = [], asked = [];
    let up = /./; // which picture addresses answer
    await h.ctx.route(/cards\.scryfall\.io.*\.(jpg|png|webp)/, r => { const u = r.request().url(); asked.push(u); return up.test(u) ? r.fulfill({ contentType: 'image/svg+xml', body: SVG, headers: { 'access-control-allow-origin': '*', 'cache-control': 'no-store' } }) : r.fulfill({ status: 403, body: '' }); });
    await h.ctx.route(/api\.scryfall\.com|json\.edhrec\.com|cloud\.spellslingerduels\.app/, r => r.abort());
    const page = await h.ctx.newPage(); page.on('pageerror', e => errs.push(String(e))); page.on('dialog', d => d.accept());
    await page.setViewportSize({ width: 1500, height: 900 });
    const url = new URL('Creator_Slides.html', h.server.url || h.server).href;
    await page.goto(url);
    let run = 0; // new addresses every time, or the browser shows the picture it already has
    const seed = () => page.evaluate(run => {
        const at = (z, n) => `https://cards.scryfall.io/${z}/front/${n}/5/${run}${n}2b7374-e991-443f-b6ca-914415635c4a.jpg?178`;
        const card = (n, name) => ({ id: n, kind: 'card', group: 'CARDS', rank: '', title: '', sc: { name, type: 'Sorcery', mana: '{G}', cmc: 1, oracle: 'x', artist: 'A', set: 'S', colors: ['G'], img: at('normal', n), artCrop: at('art_crop', n), imgBack: '', backChecked: true }, edh: { numDecks: 5, pct: 1, potentialDecks: 500 }, _enriched: true, _userEdited: true, good: 'a\nb', why: 'c' });
        STATE.slides = [card(1, 'Spry and Mighty'), card(2, 'Momentous Fall'), { id: 9, kind: 'images', title: 'Pics', cards: [{ name: 'Harmonize', img: at('small', 3) }], reveal: true, shown: 0, group: 'g', rank: '' }];
        STATE.openSpot = true; selectSlide(0); PIC_GOOD.clear();
    }, ++run);
    const shown = () => page.evaluate(() => { const i = document.querySelector('#slideStage .slide-card-frame img'); return { src: i.getAttribute('src').slice(0, 60), ok: i.complete && i.naturalWidth > 0 }; });
    // 1. The new addresses
    ok('old picture addresses are rewritten to the files Scryfall is keeping', await page.evaluate(() => {
        const b = 'https://cards.scryfall.io/', t = '/front/1/5/abc-1';
        return newPic(b + 'small' + t + '.jpg?9') === b + 'thumb' + t + '.webp?9' && newPic(b + 'large' + t + '.jpg') === b + 'display' + t + '.webp' && newPic(b + 'art_crop' + t + '.jpg') === b + 'art' + t + '.webp'
            && newPic(b + 'display' + t + '.webp?9') === b + 'display' + t + '.webp?9' && newPic('https://x.test/a.jpg') === 'https://x.test/a.jpg'; }));
    await seed(); await page.waitForTimeout(400);
    let s = await shown(); ok('saved slides with old addresses show the new files', s.ok && /\/display\//.test(s.src) && !asked.some(u => /\/(small|large|art_crop|normal)\//.test(u)), [s, asked.slice(0, 4)]);
    // 2. One kind of file is missing
    up = /\/normal\//; await seed(); await page.waitForTimeout(700); s = await shown();
    ok('when the new file is missing it falls back to another', s.ok && /\/normal\//.test(s.src), s);
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 8000 }).catch(() => null), page.evaluate(() => exportSlidePNG())]);
    ok('and the PNG export does the same', !!dl && await page.evaluate(async () => (await loadPic(STATE.slides[0].sc.img)).naturalWidth > 0));
    // 3. Everything is down, then comes back
    up = /nothing/; await page.evaluate(() => { PIC_WAIT.splice(0, 4, 1.5, 1.5, 1.5, 1.5); }); await seed(); await page.waitForTimeout(700); s = await shown();
    ok('with the picture host down the card\'s name is shown, never a broken picture', s.ok && /^data:image\/svg/.test(s.src) && await page.evaluate(() => [...document.querySelectorAll('#slideStage img, #slideList img')].every(i => i.naturalWidth > 0)), s);
    ok('and it says why', /pictures aren't loading/.test(await page.textContent('#statusMsg')));
    await page.evaluate(() => stepSlide(1)); await page.waitForTimeout(500); await page.screenshot({ path: OUT('studio-pics-down.png') });
    up = /./; await page.waitForTimeout(2600); s = await shown(); ok('the pictures come back by themselves', s.ok && /cards\.scryfall/.test(s.src), s);
    // 4. The controls window
    const has = await page.evaluate(() => !!window.documentPictureInPicture); console.log('floating window supported here:', has);
    await seed(); const [pop] = await Promise.all([h.ctx.waitForEvent('page', { timeout: 6000 }).catch(() => null), page.click('#presentMenuBtn').then(() => page.click('#presentMenu >> text=Floating controls'))]);
    await page.waitForTimeout(500);
    const R = f => page.evaluate(f);
    ok('it opens as a window of its own', await R(() => !!REMOTE && !REMOTE.closed && REMOTE !== window && REMOTE.document.querySelectorAll('button').length === 12));
    ok('it says where you are and what Next does', await R(() => { syncRemote(); return /^1 \/ 3 {2}Spry and Mighty/.test(REMOTE.document.getElementById('pos').textContent) && /brings in the notes/.test(REMOTE.document.getElementById('next').textContent); }), await R(() => REMOTE.document.body.textContent));
    const press = i => R(`REMOTE.document.querySelector('[data-i="${i}"]').click()`);
    await press(1); ok('Next steps the slide and names the one after', await R(() => { syncRemote(); return !STATE.slides[0].spot && /Momentous Fall/.test(REMOTE.document.getElementById('next').textContent); }));
    await press(4); ok('Laser turns on and lights its button', await R(() => { syncRemote(); return TOOL === 'laser' && REMOTE.document.querySelector('[data-i="4"]').classList.contains('on'); }));
    ok('the keys work while the controls window has the focus', await R(() => { REMOTE.document.body.dispatchEvent(new REMOTE.KeyboardEvent('keydown', { key: 'l', bubbles: true, view: REMOTE })); const off = TOOL === ''; REMOTE.document.body.dispatchEvent(new REMOTE.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, view: REMOTE })); return off && STATE.active === 1; }));
    await page.evaluate(() => { STATE.active = 2; renderAll(); syncRemote(); }); ok('it names the next card of a reveal', /shows Harmonize/.test(await R(() => REMOTE.document.getElementById('next').textContent)));
    await R(() => document.body.classList.add('presenting')); ok('nothing of the controls is left on the slide while presenting', await R(() => getComputedStyle(document.querySelector('.present-hud')).display === 'none'));
    if (pop) { await pop.setViewportSize({ width: 300, height: 540 }).catch(() => {}); await pop.screenshot({ path: OUT('studio-controls.png') }).catch(() => {}); ok('everything fits in the small window', await pop.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight + 1), await pop.evaluate(() => [document.documentElement.scrollHeight, innerHeight])); }
    await R(() => toggleRemote()); await page.waitForTimeout(500); ok('closing it brings the on-screen bar back', await R(() => REMOTE === null && getComputedStyle(document.querySelector('.present-hud')).display === 'flex'));
    // 5. Inside the game page the Studio is in a frame; the floating window has to be asked for from the page around it
    await page.goto(new URL('Creator_Slides.html?blank', url).href);
    ok('from inside a frame it asks the page around it', await page.evaluate(async src => {
        let asked = 0; try { Object.defineProperty(window, 'documentPictureInPicture', { configurable: true, value: { requestWindow: async o => { asked = o.width; const f = document.createElement('iframe'); document.body.appendChild(f); return f.contentWindow; } } }); } catch (e) { return String(e); }
        const f = document.createElement('iframe'); f.src = src; document.body.appendChild(f); await new Promise(r => { f.onload = r; });
        Object.defineProperty(f.contentWindow, 'documentPictureInPicture', { configurable: true, value: { requestWindow: async () => { throw new Error('not top'); } } });
        await f.contentWindow.toggleRemote(); return asked === 300 && f.contentWindow.eval('REMOTE.document.querySelectorAll("button").length') === 12;
    }, url));
    ok('no page errors', !errs.length, errs);
    const good = printResults('studiorec', checks); writeOut('studiorec', checks); await h.close(); process.exit(good ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
