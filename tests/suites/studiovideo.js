// Creator Studio video additions (2026-12-29): tier list builder, Top 10 countdown, rating stamp, progress bar, text zoom, name banner, end screen and vertical 9:16.
'use strict';
const path = require('path'), fs = require('fs');
const { launch, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');
const OUT = n => path.join(ROOT, 'tests', '.out', n);
const art = (label, hue, w = 488, h = 680) => 'data:image/svg+xml;base64,' + Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" rx="24" fill="hsl(${hue},45%,30%)"/><rect x="24" y="90" width="${w - 48}" height="${h * 0.4}" fill="hsl(${hue},60%,55%)"/><rect x="24" y="${h * 0.62}" width="${w - 48}" height="${h * 0.28}" fill="#eee4cf"/><text x="32" y="58" font-size="34" fill="#fff" font-family="sans-serif">${label}</text><text x="40" y="${h * 0.7}" font-size="26" fill="#111" font-family="sans-serif">Rules text of ${label}</text></svg>`).toString('base64');
(async () => {
    const checks = [], ok = (l, c, d) => checks.push(...formatChecks([[l, !!c, d]]));
    ok('the art list is up to date (node tools/build_studio_art.js)', fs.readFileSync(require('../../tools/build_studio_art').OUT, 'utf8') === require('../../tools/build_studio_art').build());
    const h = await launch(), errs = [];
    await h.ctx.route(/json\.edhrec\.com|cloud\.spellslingerduels\.app/, r => r.abort());
    const names = ['Sol Ring', 'Cultivate', 'Rhystic Study', 'Swords to Plowshares', 'Counterspell', 'Lightning Bolt'];
    await h.ctx.route(/api\.scryfall\.com/, r => {
        const u = new URL(r.request().url()), want = (u.searchParams.get('fuzzy') || 'Card').trim();
        if (/nope/i.test(want)) return r.fulfill({ status: 404, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"object":"error","details":"not found"}' });
        const name = names.find(n => n.toLowerCase() === want.toLowerCase()) || want, hue = (names.indexOf(name) + 1) * 55;
        r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ name, type_line: 'Artifact', oracle_text: '{T}: Add {C}{C}.', cmc: 1, color_identity: [], image_uris: { normal: art(name, hue), art_crop: art(name, hue, 488, 366) }, prices: { usd: '1.50' } }) });
    });
    const page = await h.ctx.newPage(); page.on('pageerror', e => errs.push(String(e))); page.on('dialog', d => d.accept());
    await page.setViewportSize({ width: 1500, height: 900 });
    await page.goto(new URL('Creator_Slides.html', h.server.url || h.server).href);
    await page.evaluate(() => localStorage.clear());
    await page.reload(); await page.waitForTimeout(500);
    const shot = n => page.locator('#slideStage').screenshot({ path: OUT(`video-${n}.png`) });
    const wait = ms => page.waitForTimeout(ms);

    // ---- tier list builder ----
    await page.click('.vx-add button:has-text("Tier list")');
    ok('the builder opens with S to F rows', await page.evaluate(() => $('tierModal').classList.contains('open') && [...document.querySelectorAll('.tb-label input[type=text]')].map(i => i.value).join() === 'S,A,B,C,D,F'));
    await page.fill('#tbNames', names.slice(0, 5).join('\n') + '\nNope Card');
    await page.click('button:has-text("Add as cards")');
    await page.waitForFunction(() => /Couldn't find/.test($('tbMsg').textContent), null, { timeout: 15000 });
    ok('cards are added to the tray and a bad name is reported', await page.evaluate(() => document.querySelectorAll('#tbTray .tb-item').length === 5 && $('tbNames').value === 'Nope Card'));
    // drag one with the mouse
    const a = await page.locator('#tbTray .tb-item').first().boundingBox(), row = await page.locator('.tb-row .tb-drop').first().boundingBox();
    await page.mouse.move(a.x + 20, a.y + 20); await page.mouse.down(); await page.mouse.move(row.x + 100, row.y + 40, { steps: 8 }); await page.mouse.up();
    ok('dragging puts a card in the S row', await page.evaluate(() => TB.items[0].row === TB.rows[0].id && document.querySelectorAll('.tb-drop')[0].querySelectorAll('.tb-item').length === 1));
    await wait(300);
    // tap then tap a row, then number keys
    await page.locator('#tbTray .tb-item').first().click(); await page.locator('.tb-row .tb-drop').nth(1).click({ position: { x: 300, y: 30 } });
    ok('tapping a card and then a row places it', await page.evaluate(() => TB.items[1].row === TB.rows[1].id));
    await page.locator('#tbTray .tb-item').first().click(); await page.keyboard.press('3');
    ok('a number key sends it to that row and picks up the next', await page.evaluate(() => TB.items[2].row === TB.rows[2].id && TB_SEL === TB.items[3].id));
    await page.keyboard.press('6');
    await page.keyboard.press('Control+z');
    ok('undo takes back the last move', await page.evaluate(() => !TB.items[3].row));
    await page.keyboard.press('Escape');
    await page.locator('.tb-row .tb-drop .tb-item').first().click(); await page.fill('#tbSelNote', 'Still the best rock'); await page.locator('#tbSelNote').blur();
    await page.click('.tb-row:first-child button[title^="Use the selected"]');
    ok('a note and a row banner can be set', await page.evaluate(() => TB.items[0].note === 'Still the best rock' && /^data:image/.test(TB.rows[0].img)));
    await page.selectOption('#tbArtGroup', { label: 'Emotes' });
    await page.click('#tbArt button[data-art="0"]');
    ok('our art can be added', await page.evaluate(() => TB.items.length === 6 && /spellslinger\/art\/emotes/.test(TB.items[5].img)));
    await page.fill('#tbNames', 'My playgroup'); await page.click('button:has-text("Add as text")');
    ok('plain text tiles can be added', await page.evaluate(() => TB.items[6].name === 'My playgroup' && !TB.items[6].img));
    const up = OUT('video-own.png'); fs.writeFileSync(up, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAADklEQVR4nGP4z8AAQkAAAB34Av6HxwXLAAAAAElFTkSuQmCC', 'base64'));
    await page.setInputFiles('#tbFile', up);
    await page.waitForFunction(() => TB.items.length === 8);
    ok('your own picture is shrunk and added', await page.evaluate(() => /^data:image\/(webp|png)/.test(TB.items[7].img)));
    await page.selectOption('#tbPreset', 'market');
    ok('a row preset keeps placed cards', await page.evaluate(() => TB.rows.length === 3 && TB.items.filter(i => i.row).length === 3));
    await page.selectOption('#tbPreset', 'letters');
    await page.screenshot({ path: OUT('video-builder.png') });
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('button:has-text("Wide PNG")')]);
    await dl.saveAs(OUT('video-tier-wide.png'));
    ok('the tier list downloads as a picture', fs.statSync(OUT('video-tier-wide.png')).size > 20000);
    await page.click('button:has-text("✓ Done")');

    // ---- on the slide, one at a time ----
    ok('the slide shows the rows, with cards waiting', await page.evaluate(() => document.querySelectorAll('#slideStage .tl-row').length === 6 && document.querySelectorAll('#slideStage .tl-item.wait').length === 3));
    await page.evaluate(() => { togglePresent(); }); await wait(300);
    await page.keyboard.press('ArrowRight'); await wait(500);
    ok('first press holds a card up', await page.evaluate(() => !!document.querySelector('#slideStage .tl-deck') && document.querySelectorAll('#slideStage .tl-item:not(.wait)').length === 0));
    await shot('tier-held');
    await page.keyboard.press('ArrowRight'); await wait(900);
    ok('second press drops it into its row, worst first', await page.evaluate(() => !document.querySelector('.tl-deck') && document.querySelectorAll('#slideStage .tl-item:not(.wait)').length === 1 && !document.querySelector('#slideStage .tl-row:first-child .tl-item:not(.wait)')));
    for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
    await wait(1600); await shot('tier-full');
    ok('the whole list is revealed', await page.evaluate(() => document.querySelectorAll('#slideStage .tl-item.wait').length === 0));
    ok('every card is inside the slide', await page.evaluate(() => { const s = $('slideStage').getBoundingClientRect(); return [...document.querySelectorAll('#slideStage .tl-item')].every(e => { const r = e.getBoundingClientRect(); return r.width > 10 && r.bottom <= s.bottom + 1 && r.right <= s.right + 1; }); }));
    await page.keyboard.press('Escape');

    // ---- countdown ----
    await page.evaluate(() => resetStudio());
    await page.click('.vx-add button:has-text("Top 10")');
    await page.fill('#topTitle', 'Top 3 artifacts'); await page.fill('#topList', '1. Sol Ring\n2. Cultivate\n3. Rhystic Study'); await page.fill('#topMentions', 'Counterspell');
    await page.click('#topBuild');
    await page.waitForFunction(() => !$('topModal').classList.contains('open'), null, { timeout: 20000 });
    const built = await page.evaluate(() => STATE.slides.map(s => `${s.kind}:${s.rank || ''}${s.sc ? s.sc.name : ''}`));
    ok('title, #3, #2, mentions, #1, recap, end', built.join('|') === 'title:|card:#3Rhystic Study|card:#2Cultivate|images:|card:#1Sol Ring|images:|end:', built);
    await page.evaluate(() => { selectSlide(1); }); await wait(700);
    ok('a card opens on its big number', await page.evaluate(() => document.querySelector('.vx-count b').textContent === '#3'));
    await shot('count');
    await page.keyboard.press('ArrowRight'); await wait(200);
    ok('next shows the card', await page.evaluate(() => !document.querySelector('.vx-count') && STATE.active === 1));
    await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight');
    ok('then the notes, then the next card', await page.evaluate(() => STATE.active === 2 && !!document.querySelector('.vx-count')));

    // ---- rating, progress, banner, zoom ----
    await page.evaluate(() => { selectSlide(4); STATE.slides[4].counted = true; STATE.slides[4].spot = false; applyStep(STATE.slides[4]); });
    await page.selectOption('#edRate', '4.5');
    await page.evaluate(() => { setVideoOpt('progress', true); STATE.banner = 'Deck Doctor'; STATE.bannerSub = 'spellslingerduels.app'; toggleBanner(true); });
    await wait(700);
    ok('rating stamp, progress bar and banner show', await page.evaluate(() => document.querySelector('.vx-rate b').textContent === '4.5' && /Deck Doctor/.test(document.querySelector('.vx-banner').textContent)));
    await shot('card-extras');
    await page.keyboard.press('t'); await wait(400);
    ok('T zooms to the rules text', await page.evaluate(() => !!document.querySelector('.vx-zoom-box')));
    await shot('zoom');
    await page.keyboard.press('t'); await page.keyboard.press('b');
    ok('T and B put them away', await page.evaluate(() => !document.querySelector('.vx-zoom') && !document.querySelector('.vx-banner')));
    await page.evaluate(() => tierFromRatings());
    ok('ratings make a tier list', await page.evaluate(() => STATE.slides[STATE.active].kind === 'tier' && STATE.slides[STATE.active].tier.items[0].name === 'Sol Ring'));

    // ---- progress needs two groups ----
    await page.evaluate(() => { selectSlide(1); }); await wait(100);
    ok('the progress bar names each section', await page.evaluate(() => { const n = [...document.querySelectorAll('.vx-progress span')].map(e => e.textContent); return n.length >= 2 && !!document.querySelector('.vx-progress .now'); }));

    // ---- vertical ----
    await page.click('#btnVertical');
    await page.evaluate(() => { selectSlide(4); STATE.slides[4].counted = true; STATE.slides[4].spot = false; applyStep(STATE.slides[4]); });
    await wait(700);
    const box = () => page.evaluate(() => { const r = $('slideStage').getBoundingClientRect(); return { w: r.width, h: r.height }; });
    const b = await box();
    ok('9:16 stage', Math.abs(b.w / b.h - 9 / 16) < 0.01, b);
    const inside = () => page.evaluate(() => { const s = $('slideStage').getBoundingClientRect(); return [...document.querySelectorAll('#slideStage .slide-card-frame, #slideStage .slide-title, #slideStage .point-box, #slideStage .ci-grid img, #slideStage .tl-row, #slideStage .vx-slot')].filter(e => { const r = e.getBoundingClientRect(); return r.width < 1 || r.left < s.left - 1 || r.right > s.right + 1 || r.bottom > s.bottom + 1; }).map(e => e.className); });
    for (const [i, n] of [[4, 'card'], [5, 'images'], [6, 'end'], [-1, 'tier']]) {
        await page.evaluate(([i]) => { const k = i < 0 ? STATE.slides.findIndex(s => s.kind === 'tier') : i; selectSlide(k); const s = STATE.slides[k]; s.counted = true; s.spot = false; if (s.kind === 'tier') s.shown = tierSteps(s); applyStep(s); }, [i]);
        await wait(700); await shot('vertical-' + n);
        const out = await inside();
        ok(`vertical ${n}: everything is inside the frame`, out.length === 0, out.slice(0, 4));
        const [d] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => exportSlidePNG())]);
        const f = OUT(`video-export-${n}.png`); await d.saveAs(f);
        const png = fs.readFileSync(f);
        ok(`vertical ${n}: exports 1080 x 1920`, png.readUInt32BE(16) === 1080 && png.readUInt32BE(20) === 1920);
    }
    // the pop-out follows
    const pop = await h.ctx.newPage(); pop.on('pageerror', e => errs.push(String(e)));
    await pop.setViewportSize({ width: 540, height: 960 });
    await pop.goto(new URL('Creator_Slides.html?stage=1', h.server.url || h.server).href);
    await page.evaluate(() => { selectSlide(4); STATE.slides[4].counted = true; STATE.slides[4].spot = false; applyStep(STATE.slides[4]); broadcastStage(); });
    await pop.waitForFunction(() => $('slideStage').classList.contains('vertical') && !!document.querySelector('.vx-rate'), null, { timeout: 8000 }).catch(() => {});
    await page.evaluate(() => toggleZoom(true));
    await wait(500);
    ok('the pop-out window is vertical and follows the zoom', await pop.evaluate(() => $('slideStage').classList.contains('vertical') && !!document.querySelector('.vx-zoom-box')));
    await pop.close();
    await page.reload(); await wait(800);
    ok('vertical and the tier list are remembered', await page.evaluate(() => STATE.vertical && $('chkVertical').checked && STATE.slides.some(s => s.kind === 'tier' && s.tier.items.length)));

    // ---- phone ----
    await page.setViewportSize({ width: 390, height: 780 });
    await page.evaluate(() => { selectSlide(STATE.slides.findIndex(s => s.kind === 'tier')); openTierBuilder(); });
    await wait(400);
    ok('phone: the builder has no sideways scroll', await page.evaluate(() => document.querySelector('.tb-app').scrollWidth <= innerWidth + 1));
    await page.screenshot({ path: OUT('video-builder-phone.png') });
    // a project file from a stranger can't inject markup through a tier list
    ok('tier data from a file is cleaned', await page.evaluate(() => { const c = cleanProject({ tier: { rows: [{ color: 'red;background:url(x)', img: 'javascript:alert(1)', name: '<img src=x>' }], items: [{ img: 'https://a.b/c.jpg" onerror="x' }] } }, ''); return c.tier.rows[0].img === '' && !/</.test(c.tier.rows[0].name) && c.tier.items[0].img === '' && tierColor(c.tier.rows[0].color) === '#8893ad'; }));
    ok('no page errors', errs.length === 0, errs.slice(0, 3));
    const good = printResults('studiovideo', checks); writeOut('studiovideo', checks); await h.close(); process.exit(good ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
