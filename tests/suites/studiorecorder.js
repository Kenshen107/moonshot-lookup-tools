// Built-in recording studio (spellslinger/studio-recorder.js), with Chromium's fake camera and microphone.
'use strict';
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');
const { printResults, writeOut, ROOT } = require('../lib/harness');

async function main() {
    const results = [], errors = [], ok = (label, good, detail) => results.push({ label, ok: !!good, detail: JSON.stringify(detail) });
    const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--auto-accept-this-tab-capture', '--autoplay-policy=no-user-gesture-required'] });
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
    const file = 'file://' + path.join(ROOT, 'Creator_Slides.html'); // a file page may use the camera and mic
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(e.message));
    page.on('dialog', d => d.dismiss());
    await page.goto(file);
    await page.waitForSelector('#srTopBtn');
    await page.evaluate(() => { addEndSlide(); addEndSlide(); addCustomSlide(); selectSlide(0); });
    await page.click('#srTopBtn');
    await page.check('#srCamOn');
    await page.waitForSelector('#slideStage .sr-cam-pip');
    const box = await page.locator('.sr-cam-pip').boundingBox();
    await page.mouse.move(box.x + 20, box.y + 20); await page.mouse.down(); await page.mouse.move(box.x - 280, box.y - 180, { steps: 4 }); await page.mouse.up();
    const where = () => page.evaluate(() => { const e = document.querySelectorAll('#slideStage > .sr-cam-pip'); return e.length === 1 ? e[0].style.left + ' ' + e[0].style.top : e.length + ' boxes'; });
    const dragged = await where();
    await page.evaluate(() => selectSlide(1)); await page.waitForTimeout(300);
    ok('the webcam box stays where it was dragged after a slide change', /%/.test(dragged) && await where() === dragged, [dragged, await where()]);
    await page.evaluate(() => setVideoOpt('vertical', true)); await page.waitForTimeout(400);
    const tall = await page.evaluate(() => { const p = document.querySelector('.sr-cam-pip').getBoundingClientRect(), s = slideStage.getBoundingClientRect(); return { tall: s.height > s.width, inside: p.left >= s.left - 1 && p.top >= s.top - 1 && p.right <= s.right + 1 && p.bottom <= s.bottom + 1 }; });
    ok('in 9:16 the webcam box is still inside the slide', tall.tall && tall.inside, tall);
    await page.evaluate(() => { setVideoOpt('vertical', false); const O = MediaRecorder; window.MediaRecorder = class extends O { constructor(s, o) { super(s, o); window.__tracks = s.getTracks(); } }; window.MediaRecorder.isTypeSupported = O.isTypeSupported.bind(O); });
    await page.click('#srMainRecBtn');
    await page.waitForFunction(() => StudioRecorder.state().recording);
    ok('recording closes the panel and leaves Stop in the top bar', !(await page.locator('#srDrawer').isVisible()) && await page.locator('#srTopStop').isVisible());
    const loud = () => page.evaluate(async () => { // the loudest sample the recorder's audio track carries over 1.5 s (the fake mic beeps)
        const t = __tracks.find(x => x.kind === 'audio'), ac = new AudioContext(); await ac.resume();
        const an = ac.createAnalyser(); ac.createMediaStreamSource(new MediaStream([t])).connect(an);
        const buf = new Float32Array(an.fftSize); let peak = 0;
        for (let i = 0; i < 30; i++) { await new Promise(r => setTimeout(r, 50)); an.getFloatTimeDomainData(buf); for (const v of buf) peak = Math.max(peak, Math.abs(v)); }
        ac.close(); return peak;
    });
    const before = await loud();
    await page.click('#srTopBtn'); await page.uncheck('#srDspOn'); await page.waitForTimeout(500);
    const after = await loud();
    ok('changing an audio setting mid-recording does not silence the video', before > 0.02 && after > 0.02, { before, after });
    await page.click('#srTopPause'); await page.click('#srTopPause'); await page.click('#srTopRetake');
    await page.click('#srTopStop');
    await page.waitForSelector('#srExportModal');
    const end = await page.evaluate(() => ({ tracks: __tracks.map(t => t.readyState).join(), chapters: srChapOut.value }));
    ok('stopping releases the capture and keeps chapters and the retake mark', !/live/.test(end.tracks) && /^CHAPTERS:\n00:00 /.test(end.chapters) && /RETAKE @/.test(end.chapters), end);
    await page.click('#srExportModal [data-close]');
    ok('closing without downloading asks first', await page.locator('#srExportModal').count() === 1);
    await page.click('#srTopBtn').catch(() => {});
    const hidden = await page.evaluate(() => { document.body.classList.add('presenting'); const d = getComputedStyle(srDrawer).display; document.body.classList.remove('presenting'); return d; });
    ok('the panel is hidden while presenting', hidden === 'none', hidden);
    const pop = await ctx.newPage();
    await pop.goto(file + '?stage=1'); await pop.waitForTimeout(800);
    ok('the pop-out stage window has no recorder controls', await pop.locator('#srTopBtn').count() === 0);
    const frame = fs.readFileSync(path.join(ROOT, 'spellslinger', '04l-creator-studio.js'), 'utf8').match(/allow="([^"]*)"/);
    ok('the Studio tab in the game may use camera, mic and screen capture', frame && ['camera', 'microphone', 'display-capture'].every(x => frame[1].includes(x)), frame && frame[1]);
    const good = printResults('studiorecorder', results, errors);
    writeOut('studiorecorder', { results, errors });
    await b.close();
    process.exit(good ? 0 : 1);
}
main().catch(e => { console.error(e); process.exit(1); });
