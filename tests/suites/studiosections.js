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
    // Double-click a name to change it
    const rename = async (sel, value) => { await page.waitForTimeout(900); await page.locator(sel).first().dblclick(); await page.fill('.name-edit', value); await page.press('.name-edit', 'Enter'); };
    await page.evaluate(() => selectSlide(0));
    await rename('#slideStage .ss-sec-title', 'Big Draw Night');
    await rename('#slideStage .ss-sec-kicker', 'PART ONE');
    let got = await page.evaluate(() => [STATE.slides[0].title, STATE.slides[0].kicker, document.getElementById('ssTitle').value]);
    ok('double-clicking the title and badge on an intro slide renames them', got.join('|') === 'Big Draw Night|PART ONE|Big Draw Night', got);
    await page.fill('#ssRank', 'START');
    ok('the badge in the slide list can be changed', await page.evaluate(() => document.querySelector('#slideList .slide-item-info strong').textContent.startsWith('START')));
    await rename('#slideList .slide-item-info strong', 'From the list');
    ok('a slide can be renamed in the list', await page.evaluate(() => STATE.slides[0].title === 'From the list' && slideStage.textContent.includes('From the list')));
    await page.evaluate(() => selectSlide(1));
    await rename('#slideStage .ci-title', 'See you next week');
    ok('the ending slide title too', await page.evaluate(() => STATE.slides[1].title === 'See you next week'), await page.evaluate(() => STATE.slides[1].title));
    await page.waitForTimeout(900); await page.locator('#slideStage .ci-title').first().dblclick(); await page.fill('.name-edit', 'nope'); await page.press('.name-edit', 'Escape');
    ok('Escape leaves the name alone', await page.evaluate(() => STATE.slides[1].title === 'See you next week' && !document.querySelector('.name-edit')));
    page.on('dialog', d => d.accept(d.defaultValue()));
    await page.evaluate(() => { addCustomSlide(); selectSlide(STATE.slides.length - 1); });
    await rename('#slideStage .slide-title', 'My own card');
    await rename('#slideStage .point-box h3', 'Strengths');
    got = await page.evaluate(() => [STATE.slides[STATE.active].title, STATE.slides[STATE.active].headL]);
    ok('a card slide title and column heading too', got.join('|') === 'My own card|Strengths', got);
    // Downsides have their own box; nobody types the warning sign
    await page.fill('#edWhy', 'Draws cards\nPairs well');
    await page.fill('#edDown', 'Needs a creature\nSorcery speed');
    let d = await page.evaluate(() => ({ why: STATE.slides[STATE.active].why, warns: [...document.querySelectorAll('#slideStage li.warn')].map(x => x.textContent) }));
    ok('downsides are saved with the list and shown without the emoji', d.why.split('\n').length === 4 && d.warns.join('|') === 'Needs a creature|Sorcery speed', d);
    await page.evaluate(() => { const s = STATE.slides[STATE.active]; s.why = '\u26A0\uFE0F Old catch\nA strength'; renderEditor(); renderSlide(); });
    d = await page.evaluate(() => ({ why: edWhy.value, down: edDown.value, order: [...document.querySelectorAll('#slideStage .point-box')].pop().textContent.indexOf('A strength') < [...document.querySelectorAll('#slideStage .point-box')].pop().textContent.indexOf('Old catch') }));
    ok('an older slide opens with its warnings in the downsides box, shown last', d.why === 'A strength' && d.down === 'Old catch' && d.order, d);
    await page.screenshot({ path: path.join(ROOT, 'tests/.out/rename.png') });
    await page.reload(); await page.waitForSelector('#btnAddSectionSlide');
    await page.evaluate(() => selectSlide(0)); // the intro slide
    await page.waitForTimeout(900);
    ok('the same after reloading', await shown() === '0001', await shown());
    await page.screenshot({ path: path.join(ROOT, 'tests/.out/sections.png') });
    const good = printResults('studiosections', results, errors);
    writeOut('studiosections', { results, errors });
    await b.close();
    process.exit(good ? 0 : 1);
}
main().catch(e => { console.error(e); process.exit(1); });
