// Intro and section slides (spellslinger/studio-sections.js): their editor replaces the matching plain fields.
'use strict';
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');
const { printResults, writeOut, ROOT } = require('../lib/harness');

async function main() {
    const results = [], errors = [], ok = (label, good, detail) => results.push({ label, ok: !!good, detail: JSON.stringify(detail) });
    const b = await chromium.launch();
    const page = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
    page.on('pageerror', e => errors.push(e.message));
    await page.goto('file://' + path.join(ROOT, 'Creator_Slides.html'));
    await page.waitForSelector('#btnAddSectionSlide');
    const shown = () => page.evaluate(() => ['edGroupRow', 'edTitleField', 'edPageField', 'ssSecEditor'].map(id => { const e = document.getElementById(id); return e && e.offsetParent ? 1 : 0; }).join(''));
    await page.evaluate(() => { addEndSlide(); StudioSections.addSectionSlide(); });
    ok('a section slide shows its own box and none of the matching plain fields', await shown() === '0001', await shown());
    await page.fill('#ssTitle', 'Draw by Greatest Power');
    const t = await page.evaluate(() => ({ stage: slideStage.textContent.includes('Draw by Greatest Power'), saved: STATE.slides[STATE.active].title, under: document.querySelector('#editPanel > .sec-title').nextElementSibling.id }));
    ok('typing there changes the slide, and the box sits under Active Slide', t.stage && t.saved === 'Draw by Greatest Power' && t.under === 'ssSecEditor', t);
    await page.evaluate(() => StudioSections.addIntroSlide());
    ok('the intro slide does the same', await shown() === '0001', await shown());
    await page.evaluate(() => { addEndSlide(); });
    ok('a plain page slide has the plain fields back', await shown() === '1110', await shown());
    await page.reload(); await page.waitForSelector('#btnAddSectionSlide');
    await page.evaluate(() => selectSlide(0)); // the intro slide
    ok('the same after reloading', await shown() === '0001', await shown());
    await page.screenshot({ path: path.join(ROOT, 'tests/.out/sections.png') });
    const good = printResults('studiosections', results, errors);
    writeOut('studiosections', { results, errors });
    await b.close();
    process.exit(good ? 0 : 1);
}
main().catch(e => { console.error(e); process.exit(1); });
