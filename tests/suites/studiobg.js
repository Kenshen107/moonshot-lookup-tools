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
    await page.click('#tabStyle'); await page.waitForTimeout(500);
    const seen = thumbs();
    ok('only the previews near the view load, out of 300', seen > 0 && seen < 80, seen);
    ok('and still no big picture', bigs().length === 0, bigs());
    ok('bad entries are refused, names can\'t become markup', await page.evaluate(() => !BACKDROPS.has('bad"onclick') && !document.querySelector('#bgGrid img[onerror]')));
    await page.fill('#bgFind', 'picture 29'); ok('search narrows the list', await page.locator('#bgGrid .swatch').count() === 4, await page.locator('#bgGrid .swatch').count());
    await page.fill('#bgFind', ''); await page.selectOption('#bgGroup', 'Blue'); ok('groups filter it', await page.locator('#bgGrid .swatch').count() === 98, await page.locator('#bgGrid .swatch').count());
    await page.click('#bgGrid .bg-star >> nth=0'); await page.selectOption('#bgGroup', '★'); ok('favorites', await page.locator('#bgGrid .swatch').count() === 1);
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
    await (await page.$('#slideStage')).screenshot({ path: OUT('studiobg-slide.png') }); await page.selectOption('#bgGroup', ''); await page.waitForTimeout(300); await page.screenshot({ path: OUT('studiobg-page.png') });
    await page.click('#bgNote button'); ok('"Use the deck\'s" takes it off again', /studio\/pic-1\.webp/.test(await bg()) && await page.evaluate(() => !STATE.slides[1].bg));
    // Two-sided cards: both sides on the slide, hovering brings the other one forward, here and in the pop-out
    await page.evaluate(() => {
      const pic = (n, c) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="630" height="880"><rect width="630" height="880" rx="30" fill="#111"/><rect x="28" y="28" width="574" height="824" rx="14" fill="${c}"/><rect x="40" y="42" width="550" height="56" rx="20" fill="#eee"/><text x="60" y="82" font-size="36" font-family="serif">${n}</text></svg>`);
      const sc = { name: 'Disciple of Freyalise // Garden of Freyalise', type: 'Creature — Elf Druid', mana: '{3}{G}{G}{G}', cmc: 6, oracle: 'x', artist: 'A', set: 'S', colors: ['G'], backChecked: true };
      const one = { id: 11, kind: 'card', group: 'CARDS', rank: '', sc: { ...sc, img: pic('Disciple of Freyalise', '#264'), imgBack: pic('Garden of Freyalise', '#875') }, edh: { numDecks: 5, pct: 1, potentialDecks: 500 }, _enriched: true, _userEdited: true, good: 'a', why: 'b' };
      STATE.slides = [one, { ...one, id: 12, sc: { ...sc, name: 'Sol Ring', img: pic('Sol Ring', '#555'), imgBack: '' } }]; STATE.openSpot = false; selectSlide(0);
    });
    const face = pg => pg.evaluate(() => { const st = document.querySelector('.slide-card-stack'); if (!st) return ''; const [f, b] = [...st.querySelectorAll('.slide-card-frame')].map(x => +getComputedStyle(x).zIndex); return f > b ? 'front' : 'back'; });
    await page.mouse.move(5, 5); await page.waitForTimeout(450);
    const boxes = await page.evaluate(() => { const q = s => document.querySelector(s).getBoundingClientRect(), b = q('.slide-card-frame.back'), f = q('.slide-card-frame:not(.back)'), r = q('.slide-right'), st = q('#slideStage'); return { up: (f.top - b.top) / f.height, out: (b.right - f.right) / f.width, clear: b.right <= r.left + 1, inside: b.top >= st.top && f.bottom <= st.bottom }; });
    ok('the back peeks out behind, name showing, clear of the notes', boxes.up > 0.1 && boxes.out > 0.08 && boxes.clear && boxes.inside && await face(page) === 'front', boxes);
    await (await page.$('#slideStage')).screenshot({ path: OUT('studio-mdfc.png') });
    const st0 = await page.locator('.slide-card-stack').boundingBox();
    await page.mouse.move(st0.x + st0.width / 2, st0.y + st0.height / 2, { steps: 3 }); await page.waitForTimeout(450);
    ok('hovering brings the back forward, in the pop-out too', await face(page) === 'back' && await face(stage) === 'back', [await face(page), await face(stage)]);
    await (await page.$('#slideStage')).screenshot({ path: OUT('studio-mdfc-hover.png') });
    await page.mouse.move(st0.x + 4, st0.y + st0.height - 4, { steps: 4 }); ok('the whole card area counts, no flicker at the edges', await face(page) === 'back');
    await page.mouse.move(5, 5); await page.waitForTimeout(100); ok('moving away puts it back', await face(page) === 'front' && await face(stage) === 'front');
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
    await page.evaluate(() => { setBgScope('all'); setTheme('gold'); }); ok('the plain color themes still work', (await bg()) === '' && await page.evaluate(() => $('slideStage').classList.contains('theme-gold')));
    await page.evaluate(() => setTheme('pic-5')); await page.reload(); await page.waitForFunction(() => BACKDROPS.size > 200); await page.waitForTimeout(200);
    ok('it is remembered after a reload', /studio\/pic-5\.webp/.test(await bg()), await bg());
    await page.evaluate(() => { STATE.slides[0].tech = null; openThumbMaker(); }); ok('the thumbnail maker offers every picture and your own', await page.locator('#thBg option').count() >= 301 && await page.evaluate(() => $('thBg').value === 'pic-5'), await page.evaluate(() => $('thBg').value));
    listUp = false; await page.evaluate(() => setTheme('emberforge')); await page.reload(); await page.waitForTimeout(400);
    ok('without the list the seven game themes still work', /emberforge/.test(await bg()) && await page.evaluate(() => BACKDROPS.size === 7));
    ok('no page errors', !page.errs.length && !stage.errs.length, page.errs.concat(stage.errs));
    const good = printResults('studiobg', checks); writeOut('studiobg', checks); await h.close(); process.exit(good ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
