// Creator Studio thumbnail maker (2026-12-29): ten MTG templates, editing, dragging, the phone preview and the download. Offline: cards are drawn stand-ins.
'use strict';
const path = require('path'), fs = require('fs');
const { launch, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');
const OUT = n => path.join(ROOT, 'tests', '.out', n);
(async () => {
    const checks = [], ok = (l, c, d) => checks.push(...formatChecks([[l, !!c, d]]));
    const h = await launch(), errs = [];
    await h.ctx.route(/api\.scryfall\.com|json\.edhrec\.com|cloud\.spellslingerduels\.app/, r => r.abort());
    const page = await h.ctx.newPage(); page.on('pageerror', e => errs.push(String(e.stack || e))); page.on('dialog', d => d.dismiss());
    await page.setViewportSize({ width: 1500, height: 900 });
    await page.goto(new URL('Creator_Slides.html', h.server.url || h.server).href);
    await page.evaluate(() => {
        const pic = (c, w, ht) => { const v = document.createElement('canvas'); v.width = w; v.height = ht; const x = v.getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, w, ht); return v.toDataURL(); };
        const card = (name, c) => ({ name, img: pic(c, 63, 88), artCrop: pic(c, 62, 45), artist: 'Ada Painter', mana: '', cmc: 1, type: 'Creature', oracle: '', colors: [] });
        STATE.deckMeta = { commander: 'Test Boss, the First', cmdSc: card('Test Boss, the First', '#a33') };
        STATE.slides = [{ kind: 'card', sc: card('Red One', '#d44') }, { kind: 'card', sc: card('Blue Two', '#47d') }, { kind: 'card', sc: card('Green Three', '#4a5') },
            { kind: 'swap', cut: card('Old Card', '#777'), add: card('New Card', '#dd4') }];
        STATE.thumb = null; openThumbMaker();
    });
    await page.waitForTimeout(900);
    const T = fn => page.evaluate(fn);
    const sig = () => T(() => { const d = $('thCanvas').getContext('2d').getImageData(0, 0, 1280, 720).data; let s = 0; for (let i = 0; i < d.length; i += 997) s = (s * 31 + d[i]) % 1000003; return s; });
    ok('ten templates, each with its own live preview', await page.locator('#thTemplates .th-tpl').count() === 10 && await T(() => new Set([...document.querySelectorAll('#thTemplates canvas')].map(c => c.toDataURL())).size === 10));
    ok('the commander and title are filled in from the deck', await page.locator('#thHead').inputValue() === 'TEST BOSS\nDECK TECH', await page.locator('#thHead').inputValue());
    const seen = new Set(), bad = [];
    for (const id of await T(() => TH_TPL.map(x => x.id))) {
        await page.click(`.th-tpl[data-id="${id}"]`); await page.waitForTimeout(350);
        const r = await T(() => ({ t: TH_BOXES.text, c: TH_BOXES.cards, meta: TH_IMGS.meta.map(m => m && m.name) }));
        seen.add(await sig());
        if (!r.t || !r.c || r.t.x < 0 || r.t.y < 0 || r.t.x + r.t.w > 1281 || r.t.y + r.t.h > 721 || !r.meta[0]) bad.push([id, r]);
        await page.locator('.th-app').screenshot({ path: OUT(`thumb-ui-${id}.png`) });
    }
    ok('every template draws its words inside the picture and has cards', !bad.length, bad);
    ok('no two templates look the same', seen.size === 10, seen.size);
    await page.click('.th-tpl[data-id="upgrade"]'); await page.waitForTimeout(300);
    ok('the upgrade template starts with the swap from the slides', await T(() => TH_IMGS.meta.map(m => m.name).join() === 'Old Card,New Card'), await T(() => TH_IMGS.meta.map(m => m.name)));
    await page.click('.th-tpl[data-id="spotlight"]'); await page.waitForTimeout(300);
    let before = await sig();
    await page.fill('#thHead', 'MY OWN WORDS'); await page.waitForTimeout(300);
    ok('typing redraws the picture', await sig() !== before);
    ok('too many words get a warning', await (async () => { await page.fill('#thHead', 'ONE TWO THREE FOUR FIVE SIX'); await page.waitForTimeout(250); return /6 big words/.test(await page.textContent('#thCheck')); })());
    await page.fill('#thHead', 'SHORT WORDS');
    await page.click('.th-tpl[data-id="budget"]'); await page.waitForTimeout(300);
    ok('typed words follow you to another template', await page.locator('#thHead').inputValue() === 'SHORT WORDS' && await page.locator('#thBadge').inputValue() === '$50');
    await page.click('.th-tpl[data-id="spotlight"]'); await page.waitForTimeout(300);
    const box = await page.locator('#thCanvas').boundingBox(), c = await T(() => TH_BOXES.cards), k = box.width / 1280;
    await page.mouse.move(box.x + (c.x + c.w / 2) * k, box.y + (c.y + c.h / 2) * k); await page.mouse.down(); await page.mouse.move(box.x + (c.x + c.w / 2 - 200) * k, box.y + (c.y + c.h / 2) * k, { steps: 5 }); await page.mouse.up();
    const moved = await T(() => TH_BOXES.cards.x);
    ok('dragging moves the card', Math.abs(moved - (c.x - 200)) < 6, [c.x, moved]);
    await page.keyboard.press('ArrowRight'); ok('arrow keys nudge it, and the slide stays put', Math.abs(await T(() => TH_BOXES.cards.x) - moved - 8) < 1 && await T(() => (STATE.active || 0) === 0));
    await page.click('#thUndo'); await page.click('#thUndo'); await page.waitForTimeout(300);
    ok('Undo takes the moves back', Math.abs(await T(() => TH_BOXES.cards.x) - c.x) < 1, await T(() => TH_BOXES.cards.x));
    await page.click('#thTab-cards'); await page.click('.th-slot-head >> nth=0'); await page.click('.th-grid button[title="Blue Two"]'); await page.waitForTimeout(300);
    ok('a card is picked from the deck, and other templates use it too', await T(() => TH_IMGS.meta[0].name === 'Blue Two' && thSlot(TH, 'budget', 0).name === 'Blue Two'));
    await page.click('#thTab-look');
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWpkdwAAAABJRU5ErkJggg==', 'base64');
    before = await sig(); await page.setInputFiles('#thOwn', { name: 'mine.png', mimeType: 'image/png', buffer: png }); await page.waitForTimeout(700);
    ok('your own picture becomes the background', await T(() => TH.bg === 'own' && TH.own.startsWith('data:image/jpeg')) && await sig() !== before);
    for (const w of ['1280', '3840']) {
        await page.selectOption('#thSize', w);
        const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.click('.th-actions >> text=Download')]);
        const file = OUT(`thumb-${w}.jpg`); await dl.saveAs(file);
        const b = fs.readFileSync(file); let i = 2, dim = null; while (i < b.length) { const m = b[i + 1]; if (m >= 0xc0 && m <= 0xc2) { dim = [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; break; } i += 2 + b.readUInt16BE(i + 2); }
        ok(`${w} download is that size and under YouTube's 2 MB`, dim && dim[0] === +w && dim[1] === +w * 9 / 16 && b.length < 2e6, [dim, b.length]);
    }
    await page.reload(); await page.waitForTimeout(500); await T(() => openThumbMaker()); await page.waitForTimeout(500);
    ok('the thumbnail is remembered after a reload', await T(() => TH.tpl === 'spotlight' && TH.head === 'SHORT WORDS' && TH.out === '3840'));
    await T(() => { closeThumbMaker(); STATE.thumb = { head: 'OLD', sub: 'S', color: '#ffffff', side: 'left', bg: 'emberforge', card: null, own: '' }; openThumbMaker(); });
    ok('a thumbnail saved by the old maker carries over', await T(() => TH.v === 2 && TH.head === 'OLD' && TH.bg === 'emberforge' && TH.side === 'left'));
    for (const [w, hgt] of [[900, 800], [390, 780]]) {
        await page.setViewportSize({ width: w, height: hgt }); await page.waitForTimeout(300);
        ok(`${w}px: fits with no sideways scroll`, await T(() => { const a = document.querySelector('.th-app'); return a.scrollWidth <= innerWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1; }), await T(() => [document.querySelector('.th-app').scrollWidth, innerWidth]));
        await page.screenshot({ path: OUT(`thumb-ui-${w}.png`) });
    }
    await page.keyboard.press('Escape'); ok('Escape closes it', !await T(() => $('thumbModal').classList.contains('open')));
    ok('no page errors', errs.length === 0, errs.slice(0, 2));
    const good = printResults('studiothumb', checks); writeOut('studiothumb', checks); await h.close(); process.exit(good ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
