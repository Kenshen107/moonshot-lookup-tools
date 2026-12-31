// Creator Studio backgrounds (2026-12-29): the picture list, previews that load only when seen, a background per slide, and tools/add_backgrounds.py.
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), { execFileSync } = require('child_process');
const { launch, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');
const PNG = fs.readFileSync(path.join(ROOT, 'spellslinger/art/themes/emberforge/bg.jpg'));
const OUT = n => path.join(ROOT, 'tests', '.out', n);
(async () => {
    const checks = [], ok = (l, c, d) => checks.push(...formatChecks([[l, !!c, d]]));
    // 1. The tool, in a throwaway copy of the folders it uses
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'studiobg-')), at = (...p) => path.join(tmp, ...p);
    for (const d of ['tools', 'spellslinger/data', 'spellslinger/art/themes/emberforge', 'art-inbox/studio/Red']) fs.mkdirSync(at(d), { recursive: true });
    fs.copyFileSync(path.join(ROOT, 'tools/add_backgrounds.py'), at('tools/add_backgrounds.py')); fs.writeFileSync(at('spellslinger/art/themes/emberforge/bg.jpg'), PNG);
    execFileSync('python3', ['-c', `
from PIL import Image
u='_0a1b2c3d-1111-2222-3333-0a1b2c3d4e5f_'
Image.effect_noise((2912,1632),90).convert('RGB').save(r'${at('art-inbox/studio/Red')}/Lava Gate.png')
Image.new('RGB',(1456,816),(240,240,240)).save(r'${at('art-inbox/studio/Red')}/secretuser_molten_forge_at_dusk_with_embers'+u+'0.png')
Image.new('RGB',(1456,816),(10,10,10)).save(r'${at('art-inbox/studio/Red')}/secretuser_molten_forge_at_dusk_with_embers'+u+'1.png')
open(r'${at('art-inbox/studio')}/broken.jpg','w').write('no')`]);
    const run = (...a) => { try { return execFileSync('python3', [at('tools/add_backgrounds.py'), ...a], { encoding: 'utf8' }); } catch (e) { return e.stdout; } };
    const list = () => JSON.parse(fs.readFileSync(at('spellslinger/data/studio-backgrounds.json'), 'utf8')).items;
    const log = run(), L = list(), by = id => L.find(x => x.id === id);
    ok('the tool adds the pictures in their group, beside the game\'s own', L.length === 4 && by('lava-gate').group === 'Red' && by('emberforge').group === 'Game themes', L.map(x => x.id));
    ok('Midjourney names are cleaned up, both versions kept, the account name dropped', by('molten-forge-at-dusk') && by('molten-forge-at-dusk-2') && !/secretuser/i.test(JSON.stringify(L) + log), log);
    ok('a bright picture is darkened more than a dark one', by('molten-forge-at-dusk').dim[0] > by('molten-forge-at-dusk-2').dim[0] + 0.2, L.map(x => x.dim));
    ok('files are small, previews tiny', fs.statSync(at('spellslinger/art/studio/thumbs/lava-gate.webp')).size < 25e3 && fs.statSync(at('spellslinger/art/studio/lava-gate.webp')).size < 1.2e6, fs.statSync(at('spellslinger/art/studio/lava-gate.webp')).size);
    ok('a broken file is named and skipped', /SKIPPED broken\.jpg/.test(log), log);
    ok('running it again adds nothing', /^0 new, 4 in/m.test(run()));
    const edited = { items: list().map(x => x.id === 'lava-gate' ? { ...x, name: 'My Gate' } : x) }; fs.writeFileSync(at('spellslinger/data/studio-backgrounds.json'), JSON.stringify(edited)); run();
    ok('a name edited in the list is kept', list().find(x => x.id === 'lava-gate').name === 'My Gate');
    run('--remove', 'lava-gate', 'emberforge');
    ok('--remove takes a picture out, never a game theme', !list().some(x => x.id === 'lava-gate') && list().some(x => x.id === 'emberforge') && !fs.existsSync(at('spellslinger/art/studio/lava-gate.webp')));
    fs.rmSync(tmp, { recursive: true, force: true });
    // 2. The list in the repo
    const real = JSON.parse(fs.readFileSync(path.join(ROOT, 'spellslinger/data/studio-backgrounds.json'), 'utf8')).items, file = u => path.join(ROOT, u.split('?')[0]);
    ok('every listed picture and preview exists, ids are unique', real.length >= 7 && new Set(real.map(x => x.id)).size === real.length && real.every(x => fs.existsSync(file(x.src)) && fs.existsSync(file(x.thumb))), real.filter(x => !fs.existsSync(file(x.src))));
    ok('no preview is over 20 KB', real.every(x => fs.statSync(file(x.thumb)).size < 20480));
    // 3. The Studio with 300 pictures
    const h = await launch(), asked = [];
    const many = real.concat(Array.from({ length: 293 }, (_, i) => ({ id: `pic-${i}`, name: `Picture ${i}`, group: ['White', 'Blue', 'Black'][i % 3], src: `spellslinger/art/studio/pic-${i}.webp?v=1`, thumb: `spellslinger/art/studio/thumbs/pic-${i}.webp?v=1`, dim: [0.3, 0.5] })), [{ id: 'bad"onclick', name: 'x', src: 'https://evil.example/a.png', thumb: 'x' }, { id: 'evil', name: '<img src=x onerror=alert(1)>', group: '<b>', src: 'spellslinger/a.webp', thumb: 'spellslinger/a.webp' }]);
    let listUp = true;
    await h.ctx.route(/studio-backgrounds\.json/, r => listUp ? r.fulfill({ contentType: 'application/json', body: JSON.stringify({ items: many }) }) : r.abort());
    await h.ctx.route(/spellslinger\/.*\.(webp|jpg|png)/, r => { asked.push(new URL(r.request().url()).pathname); r.fulfill({ contentType: 'image/jpeg', body: PNG }); });
    const open = async (q = '') => { const p = await h.ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(String(e))); p.on('dialog', d => d.accept()); await p.setViewportSize({ width: 1500, height: 1000 }); await p.goto(new URL('Creator_Slides.html' + q, h.server.url || h.server).href); return p; };
    const page = await open(); await page.evaluate(() => localStorage.clear()); await page.reload(); asked.length = 0; await page.reload();
    await page.waitForFunction(() => BACKDROPS.size > 200);
    const thumbs = () => asked.filter(u => /thumbs\//.test(u)).length, bigs = () => asked.filter(u => /\/(bg\.jpg|pic-\d+\.webp)$/.test(u) && !/thumbs/.test(u));
    ok('opening the Studio downloads no big picture', bigs().length === 0, bigs());
    await page.click('#tabStyle'); await page.click('#bgBrowse'); await page.waitForTimeout(500);
    const seen = thumbs();
    ok('only the previews near the view load, out of 300', seen > 0 && seen < 80, seen);
    ok('and still no big picture', bigs().length === 0, bigs());
    ok('bad entries are refused, names can\'t become markup', await page.evaluate(() => !BACKDROPS.has('bad"onclick') && !document.querySelector('#bgGrid img[onerror]')));
    await page.fill('#bgFind', 'picture 29'); ok('search narrows the list', await page.locator('#bgGrid .swatch').count() === 4, await page.locator('#bgGrid .swatch').count());
    await page.fill('#bgFind', ''); await page.selectOption('#bgGroup', 'Blue'); ok('groups filter it', await page.locator('#bgGrid .swatch').count() === 98, await page.locator('#bgGrid .swatch').count());
    await page.click('#bgGrid .bg-star >> nth=0'); await page.selectOption('#bgGroup', '★'); ok('favorites', await page.locator('#bgGrid .swatch').count() === 1);
    await page.click('#bgClose'); ok('a favorite shows in the panel without browsing', await page.locator('#bgQuick .swatch').count() >= 1);
    // backgrounds for the deck and for one slide
    await page.evaluate(() => { const c = i => ({ id: i, kind: 'images', title: 'S' + i, cards: [], group: 'g', rank: '#' + i }); STATE.slides = [c(1), c(2), c(3)]; STATE.active = 0; renderAll(); setTheme('pic-1'); setBgScope('slide'); selectSlide(1); setTheme('pic-2'); });
    const bg = () => page.evaluate(() => $('slideStage').style.background);
    ok('one slide gets its own background', /studio\/pic-2\.webp/.test(await bg()));
    ok('with its preview underneath while the big one loads', /thumbs\/pic-2\.webp/.test(await bg()));
    await page.evaluate(() => selectSlide(0)); ok('the others keep the deck\'s', /studio\/pic-1\.webp/.test(await bg()) && await page.evaluate(() => STATE.theme === 'pic-1' && !STATE.slides[0].bg));
    await page.waitForTimeout(300); ok('the next slide\'s picture is fetched before you get there, and only those in use', bigs().some(u => /pic-2\.webp/.test(u)) && new Set(bigs()).size === 2, bigs());
    const stage = await open('?stage=1'); await stage.waitForTimeout(500); await page.evaluate(() => selectSlide(1)); await stage.waitForTimeout(400);
    ok('the pop-out shows the slide\'s own background', /studio\/pic-2\.webp/.test(await stage.evaluate(() => $('slideStage').style.background)));
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 8000 }).catch(() => null), page.evaluate(() => exportSlidePNG())]);
    ok('Export still saves a PNG', !!dl); await page.bringToFront();
    await (await page.$('#slideStage')).screenshot({ path: OUT('studiobg-slide.png') }); await page.click('#bgBrowse'); await page.selectOption('#bgGroup', ''); await page.waitForTimeout(300); await page.screenshot({ path: OUT('studiobg-page.png') });
    await page.click('#bgClose');
    await page.click('#bgNote button'); ok('"Use the deck\'s" takes it off again', /studio\/pic-1\.webp/.test(await bg()) && await page.evaluate(() => !STATE.slides[1].bg));
    // Two-sided cards: both sides on the slide, a click brings the other one forward, here and in the pop-out
    await page.evaluate(() => {
      const pic = (n, c) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="630" height="880"><rect width="630" height="880" rx="30" fill="#111"/><rect x="28" y="28" width="574" height="824" rx="14" fill="${c}"/><rect x="40" y="42" width="550" height="56" rx="20" fill="#eee"/><text x="60" y="82" font-size="36" font-family="serif">${n}</text></svg>`);
      const sc = { name: 'Disciple of Freyalise // Garden of Freyalise', type: 'Creature — Elf Druid', mana: '{3}{G}{G}{G}', cmc: 6, oracle: 'x', artist: 'A', set: 'S', colors: ['G'], backChecked: true };
      const one = { id: 11, kind: 'card', group: 'CARDS', rank: '', sc: { ...sc, img: pic('Disciple of Freyalise', '#264'), imgBack: pic('Garden of Freyalise', '#875') }, edh: { numDecks: 5, pct: 1, potentialDecks: 500 }, _enriched: true, _userEdited: true, good: 'a', why: 'b' };
      STATE.slides = [one, { ...one, id: 12, sc: { ...sc, name: 'Sol Ring', img: pic('Sol Ring', '#555'), imgBack: '' } }]; STATE.openSpot = false; selectSlide(0);
    });
    const face = pg => pg.evaluate(() => { const st = document.querySelector('#slideStage .slide-card-stack'); if (!st) return ''; const [f, b] = [...st.querySelectorAll('.slide-card-frame')].map(x => +getComputedStyle(x).zIndex); return f > b ? 'front' : 'back'; });
    await page.mouse.move(5, 5); await page.waitForTimeout(450);
    const boxes = await page.evaluate(() => { const q = s => document.querySelector(s).getBoundingClientRect(), b = q('.slide-card-frame.back'), f = q('.slide-card-frame:not(.back)'), r = q('.slide-right'), st = q('#slideStage'); return { up: (f.top - b.top) / f.height, out: (b.right - f.right) / f.width, clear: b.right <= r.left + 1, inside: b.top >= st.top && f.bottom <= st.bottom }; });
    ok('the back peeks out behind, name showing, clear of the notes', boxes.up > 0.1 && boxes.out > 0.08 && boxes.clear && boxes.inside && await face(page) === 'front', boxes);
    await (await page.$('#slideStage')).screenshot({ path: OUT('studio-mdfc.png') });
    const st0 = await page.locator('.slide-card-stack').boundingBox();
    await page.mouse.move(st0.x + st0.width / 2, st0.y + st0.height / 2, { steps: 3 }); await page.waitForTimeout(450);
    ok('hovering over the card changes nothing', await face(page) === 'front' && await face(stage) === 'front', [await face(page), await face(stage)]);
    await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(450);
    ok('a click brings the back forward, in the pop-out too', await face(page) === 'back' && await face(stage) === 'back', [await face(page), await face(stage)]);
    await (await page.$('#slideStage')).screenshot({ path: OUT('studio-mdfc-flipped.png') });
    await page.mouse.move(5, 5); await page.waitForTimeout(150); ok('and it stays when the mouse leaves', await face(page) === 'back');
    await page.mouse.click(st0.x + st0.width / 2, st0.y + st0.height / 2); await page.waitForTimeout(450); ok('a second click brings the front back', await face(page) === 'front' && await face(stage) === 'front');
    await page.mouse.move(5, 5);
    await page.evaluate(() => document.activeElement.blur()); await page.keyboard.press('f'); await page.waitForTimeout(100); ok('F keeps the back in front, in the pop-out too', await face(page) === 'back' && await face(stage) === 'back');
    await page.evaluate(() => { toggleSpotlight(); }); await page.waitForTimeout(450);
    ok('popped out it still fits on the slide', await page.evaluate(() => { const st = $('slideStage').getBoundingClientRect(); return [...document.querySelectorAll('.slide-card-frame')].every(x => { const r = x.getBoundingClientRect(); return r.top >= st.top && r.bottom <= st.bottom && r.left >= st.left; }); }));
    await (await page.$('#slideStage')).screenshot({ path: OUT('studio-mdfc-spot.png') });
    const [dl2] = await Promise.all([page.waitForEvent('download', { timeout: 8000 }).catch(() => null), page.evaluate(() => exportSlidePNG())]); if (dl2) await dl2.saveAs(OUT('studio-mdfc-export.png'));
    ok('it exports', !!dl2);
    await page.evaluate(() => { toggleSpotlight(); selectSlide(1); }); ok('a one-sided card looks as before', await face(page) === '' && await page.locator('#slideStage .slide-card-frame').count() === 1);
    await page.route('**/api.scryfall.com/**', q => q.fulfill({ json: { name: 'Bala Ged Recovery // Bala Ged Sanctuary', card_faces: [{ image_uris: { normal: 'https://x.test/a.jpg' }, artist: 'Z' }, { image_uris: { normal: 'https://x.test/b.jpg' } }] }, headers: { 'access-control-allow-origin': '*' } }));
    ok('a full-deck slide with only the front picture gets its back when opened', await page.evaluate(async () => { const s = STATE.slides[1]; s.sc = { ...s.sc, name: 'Bala Ged Recovery // Bala Ged Sanctuary', backChecked: false }; await enrichSlideIfNeeded(s); return s.sc.imgBack === 'https://x.test/b.jpg' && !!document.querySelector('.slide-card-stack') && s.edh.numDecks === 5; }));
    await page.evaluate(() => { STATE.openSpot = true; });
    // Mouse effects: tilt, notes that follow the mouse, laser, pen; all of them in the pop-out as well
    await page.evaluate(() => { STATE.openSpot = false; const one = STATE.slides[0]; STATE.slides = [{ ...one, id: 21, flipped: false, good: 'First note\nSecond note\nThird note', why: 'Fourth note\n⚠️ Fifth note' }, { id: 22, kind: 'images', title: 'Pics', group: 'g', rank: '', cards: [{ name: 'A', img: one.sc.img }, { name: 'B', img: one.sc.img }] }]; selectSlide(0); document.activeElement.blur(); });
    await page.waitForTimeout(400);
    const li = i => page.locator('#slideStage .point-box li').nth(i).boundingBox(), lit = pg => pg.evaluate(() => [...document.querySelectorAll('#slideStage .point-box li')].map(x => x.classList.contains('lit') ? 1 : 0).join('')), dim = () => page.evaluate(() => getComputedStyle(document.querySelectorAll('#slideStage .point-box li')[0]).opacity);
    let b1 = await li(1); await page.mouse.move(b1.x + 40, b1.y + b1.height / 2, { steps: 3 }); await page.waitForTimeout(350);
    ok('the note under the mouse lights up and the others dim, in the pop-out too', await lit(page) === '01000' && await lit(stage) === '01000' && +(await dim()) < 0.4, [await lit(page), await lit(stage), await dim()]);
    await (await page.$('#slideStage')).screenshot({ path: OUT('studio-fx-note.png') });
    await page.mouse.move(b1.x + 40, b1.y + b1.height + 1); ok('no flicker between two notes', /1/.test(await lit(page)));
    await page.mouse.move(b1.x + 40, 5); await page.mouse.move(5, 5); ok('off the notes they all come back', await lit(page) === '00000' && await lit(stage) === '00000');
    const tilt = pg => pg.evaluate(() => getComputedStyle(document.querySelector('.slide-card-frame')).rotate);
    const cb = await page.locator('.slide-card-stack').boundingBox(); await page.mouse.move(cb.x + cb.width * 0.85, cb.y + cb.height * 0.3, { steps: 4 });
    await page.waitForTimeout(700); await page.bringToFront();
    ok('the card leans toward the mouse, with a shine', /deg/.test(await tilt(page)) && await page.evaluate(() => +getComputedStyle(document.querySelector('.slide-card-frame'), '::after').opacity > 0.8), await tilt(page));
    await (await page.$('#slideStage')).screenshot({ path: OUT('studio-fx-tilt.png') });
    await stage.bringToFront(); await stage.waitForTimeout(500); ok('and in the pop-out', /deg/.test(await tilt(stage)), await tilt(stage)); await page.bringToFront();
    await page.mouse.move(5, 5); await page.waitForTimeout(900); ok('it settles flat again', await tilt(page) === 'none', await tilt(page));
    const inked = pg => pg.evaluate(() => { const c = document.querySelector('.ink-layer'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 60) n++; return n; });
    const sb = await page.locator('#slideStage').boundingBox(), P = (x, y) => [sb.x + sb.width * x, sb.y + sb.height * y];
    await page.keyboard.press('l'); await page.mouse.move(...P(0.5, 0.5)); await page.mouse.move(...P(0.6, 0.6), { steps: 12 });
    ok('L is a laser with a trail', await inked(page) > 100 && await page.evaluate(() => TRAIL.length > 5 && getComputedStyle($('slideStage')).cursor === 'none')); await (await page.$('#slideStage')).screenshot({ path: OUT('studio-fx-laser.png') });
    await page.waitForTimeout(900); ok('the trail fades, the dot stays', await page.evaluate(() => TRAIL.length === 0 && !!LASER) && await inked(page) > 20);
    await page.keyboard.press('l'); await page.waitForTimeout(100); ok('L again turns it off', await inked(page) === 0);
    await page.keyboard.press('d'); const before = [await tilt(page), await lit(page)];
    const draw = async pts => { await page.mouse.move(...P(...pts[0])); await page.mouse.down(); for (const p of pts.slice(1)) await page.mouse.move(...P(...p)); await page.mouse.up(); };
    await draw(Array.from({ length: 20 }, (_, i) => [0.42 + i * 0.01, 0.5 + (i % 3) * 0.002]));
    await draw(Array.from({ length: 37 }, (_, i) => [0.17 + 0.09 * Math.cos(i / 36 * 6.28) + (i % 2) * 0.003, 0.6 + 0.12 * Math.sin(i / 36 * 6.28)]));
    await draw([[0.7, 0.8], [0.74, 0.7], [0.78, 0.8], [0.82, 0.7], [0.86, 0.8]]);
    const ink = await page.evaluate(() => INK.map(k => k.pts)); await page.waitForTimeout(150);
    ok('an underline comes out straight, a loop becomes an oval, a zigzag stays', ink.length === 3 && ink[0].length === 2 && ink[0][0][1] === ink[0][1][1] && ink[1].length === 49 && ink[2].length >= 5 && ink[2].length < 49, ink.map(k => k.length));
    ok('drawing over the card and notes moves neither', before[0] === await tilt(page) && before[1] === await lit(page));
    ok('the marks are in the pop-out', await stage.evaluate(() => INK.length === 3) && await inked(stage) > 500);
    await (await page.$('#slideStage')).screenshot({ path: OUT('studio-fx-pen.png') });
    await page.keyboard.press('z'); ok('Z takes back one mark', await page.evaluate(() => INK.length === 2));
    await page.evaluate(() => updateField('good', 'First note\nSecond note')); await page.evaluate(() => renderSlide()); await page.waitForTimeout(100); ok('a redraw of the slide keeps them', await inked(page) > 200);
    await page.keyboard.press('ArrowRight'); await page.waitForTimeout(300); ok('the next slide starts clean, in the pop-out too', await inked(page) === 0 && await stage.evaluate(() => INK.length === 0));
    await draw([[0.3, 0.5], [0.4, 0.5]]); await page.keyboard.press('c'); ok('C clears', await page.evaluate(() => INK.length === 0) && await inked(page) === 0); await page.keyboard.press('d');
    const pic = await page.locator('#slideStage .ci-grid img').nth(1).boundingBox(); await page.mouse.move(pic.x + 20, pic.y + 20, { steps: 3 }); await page.waitForTimeout(400);
    ok('cards on an image slide lean too, only the one under the mouse', await page.evaluate(() => { const r = [...document.querySelectorAll('#slideStage .ci-grid img')].map(x => getComputedStyle(x).rotate); return r[0] === 'none' && /deg/.test(r[1]); }));
    await page.mouse.move(5, 5); await page.click('#tabStyle'); await page.evaluate(() => { document.getElementById('spFx').open = true; }); await page.uncheck('#chkTilt'); await page.uncheck('#chkFollow'); await page.evaluate(() => { document.getElementById('spVid').open = true; }); await page.click('#penColors button >> nth=1'); await page.evaluate(() => selectSlide(0)); await page.waitForTimeout(900);
    b1 = await li(1); await page.mouse.move(b1.x + 40, b1.y + b1.height / 2, { steps: 2 }); const noLit = await lit(page); await page.mouse.move(cb.x + 40, cb.y + 80, { steps: 2 }); await page.waitForTimeout(300);
    ok('the switches turn them off, and the pen color is kept', !/1/.test(noLit) && await tilt(page) === 'none' && await page.evaluate(() => penColor() === '#ff4d5e' && JSON.parse(localStorage.getItem(STORE_KEY)).fxTilt === false));
    await page.locator('#paneStyle, .ins-pane.on').first().screenshot({ path: OUT('studio-fx-switches.png') });
    await page.evaluate(() => { setFx('fxTilt', true); setFx('fxFollow', true); STATE.openSpot = true; });
    await page.evaluate(() => { setBgScope('all'); setTheme('gold'); }); ok('the plain color themes still work', (await bg()) === '' && await page.evaluate(() => $('slideStage').classList.contains('theme-gold')));
    await page.evaluate(() => setTheme('pic-5')); await page.reload(); await page.waitForFunction(() => BACKDROPS.size > 200); await page.waitForTimeout(200);
    ok('it is remembered after a reload', /studio\/pic-5\.webp/.test(await bg()), await bg());
    await page.evaluate(() => { STATE.slides[0].tech = null; STATE.thumb = null; openThumbMaker(); thTab('look'); }); ok('the thumbnail maker offers every picture and your own', await page.locator('#thBgGrid button[data-bg]').count() >= 301 && await page.locator('text=Upload my own picture').count() === 1 && await page.evaluate(() => STATE.thumb.bg === 'pic-5'), await page.evaluate(() => STATE.thumb.bg));
    listUp = false; await page.evaluate(() => setTheme('emberforge')); await page.reload(); await page.waitForTimeout(400);
    ok('without the list the seven game themes still work', /emberforge/.test(await bg()) && await page.evaluate(() => BACKDROPS.size === 7));
    ok('no page errors', !page.errs.length && !stage.errs.length, page.errs.concat(stage.errs));
    const good = printResults('studiobg', checks); writeOut('studiobg', checks); await h.close(); process.exit(good ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
