// Creator Studio slide transitions (2026-12-29): the slide you leave stays on screen while the next one arrives.
'use strict';
const path = require('path');
const { launch, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');
const OUT = n => path.join(ROOT, 'tests', '.out', n);
const art = (label, fill) => 'data:image/svg+xml;base64,' + Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="488" height="680"><rect width="488" height="680" rx="24" fill="#111"/><rect x="22" y="22" width="444" height="636" rx="14" fill="${fill}"/><rect x="40" y="100" width="408" height="270" fill="#ffffff" opacity="0.25"/><rect x="40" y="410" width="408" height="200" fill="#eee4cf"/><text x="44" y="70" font-size="34" font-family="serif" fill="#fff">${label}</text></svg>`).toString('base64');
(async () => {
    const checks = [], ok = (l, c, d) => checks.push(...formatChecks([[l, !!c, d]]));
    const h = await launch(), errs = [];
    await h.ctx.route(/json\.edhrec\.com|cloud\.spellslingerduels\.app|api\.scryfall\.com/, r => r.abort());
    const open = async (q = '') => { const p = await h.ctx.newPage(); p.on('pageerror', e => errs.push(String(e))); await p.setViewportSize({ width: 1500, height: 900 }); await p.goto(new URL('Creator_Slides.html' + q, h.server.url || h.server).href); return p; };
    const page = await open(); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForTimeout(500);
    const wait = ms => page.waitForTimeout(ms), n = sel => page.evaluate(s => document.querySelectorAll(s).length, sel);
    const shot = f => page.screenshot({ path: OUT(`fx-${f}.png`), clip: stageBox });
    await page.evaluate(([a, b]) => {
        const mk = (id, name, img, color) => ({ id, kind: 'card', group: 'CARDS', rank: '#' + id, sc: { name, img, type: 'Creature — Dragon', mana: '{4}{R}', cmc: 5, oracle: 'x', artist: 'A', set: 'S', colors: [color], backChecked: true }, edh: { numDecks: 5000, pct: 12, potentialDecks: 40000 }, _enriched: true, _userEdited: true, good: 'Draws you cards\nHits hard in the air', why: 'Fits the deck plan', flipped: false });
        STATE.slides = [mk(1, 'Ember Drake', a, 'R'), mk(2, 'Tide Sphinx', b, 'U')]; STATE.openSpot = false; selectSlide(0); document.activeElement.blur();
    }, [art('Ember Drake', '#8a3320'), art('Tide Sphinx', '#1d5585')]);
    await wait(900);
    // Per-slide transition and effect color
    const own = await page.evaluate(() => {
        const was = STATE.active;
        setTransition('push'); setFxColor('card'); setBgScope('slide'); setTransition('burn'); setTheme('crimson'); setFxColor('theme');
        const s = STATE.slides[STATE.active], here = [trOf(s), fxCardColors(s).join(), document.getElementById('spTrNow').textContent, document.getElementById('bgNote').textContent];
        const other = STATE.slides.find(x => x !== s), there = other ? [trOf(other), fxModeOf(other)] : [STATE.transition, STATE.fxColor];
        clearSlideBg(); setBgScope('all');
        return { was, here, there, after: [trOf(s), fxModeOf(s), !!s.bg] };
    });
    ok('one slide can have its own transition and theme-colored effects', own.here[0] === 'burn' && own.here[1] === '#fb7185' && /Burn/.test(own.here[2]) && /background, transition, effect color/.test(own.here[3]), own);
    ok('the others keep the deck\'s, and "Use the deck\'s" clears all three', own.there[0] === 'push' && own.there[1] === 'card' && own.after.join() === 'push,card,false', own);
    await page.evaluate(() => setTransition('fade'));
    // By hand, with the panel scrolled to the bottom: the switch stays in view and the section says what is being changed
    await page.click('#tabStyle'); await page.evaluate(() => document.querySelectorAll('#paneStyle details').forEach(d => d.open = true));
    await page.evaluate(() => { const b = document.querySelector('.ins-body'); b.scrollTop = b.scrollHeight; });
    const top = await page.evaluate(() => document.querySelector('.sp-top').getBoundingClientRect().top - document.querySelector('.ins-body').getBoundingClientRect().top);
    ok('the All slides / This slide switch stays at the top of the panel', Math.abs(top) < 2, top);
    await page.click('#bgScope [data-sc=slide]'); await page.click('#trPills [data-tr=vortex]'); await wait(1600);
    const said = await page.evaluate(() => ({ for: spTrFor.textContent, own: STATE.slides[STATE.active].tr, deck: STATE.transition }));
    ok('picking for one slide says so and leaves the rest', /slide 1\b/.test(said.for) && said.own === 'vortex' && said.deck === 'fade', said);
    await page.evaluate(() => { clearSlideBg(); setBgScope('all'); document.activeElement.blur(); });
    // Speed and the Card storm sleeve
    ok('the sleeve picker only shows for Card storm', await page.evaluate(() => { setTransition('push'); const hid = stormBox.hidden; setTransition('storm'); return hid && !stormBox.hidden; }));
    const missing = await page.evaluate(() => STORM_SLEEVES.map(([id]) => sleeveArt(id))).then(list => list.filter(f => !require('fs').existsSync(require('path').join(__dirname, '../..', f))));
    ok('every sleeve has its art', missing.length === 0, missing);
    await wait(1700); await page.click('#sleeveGrid [data-slv=koi-pair]'); await wait(80);
    ok('the storm uses the sleeve you chose', await page.evaluate(() => { const b = [...document.querySelectorAll('.fx-back')]; return b.length > 0 && b.every(x => /koi-pair/.test(x.style.backgroundImage)); }));
    const rates = async v => { await wait(2600); await page.evaluate(v => setTrSpeed(v), v); await wait(60); return page.evaluate(() => ({ rate: [...new Set([...document.querySelectorAll('.fx-back')].flatMap(x => x.getAnimations().map(a => a.playbackRate)))].join(), saved: STATE.trSpeed, say: spTrNow.textContent })); };
    const slow = await rates(0.5), fast = await rates(2);
    ok('the speed slider slows it down and speeds it up', slow.rate === '0.5' && fast.rate === '2' && fast.saved === 2 && /2×/.test(fast.say), { slow, fast });
    await wait(1200); await page.evaluate(() => { setBgScope('slide'); setTrSpeed(0.75); setSleeve('night-owl'); });
    ok('one slide can keep its own speed and sleeve', await page.evaluate(() => { const s = STATE.slides[STATE.active], had = speedOf(s) === 0.75 && sleeveOf(s) === 'night-owl' && STATE.sleeve === 'koi-pair'; clearSlideBg(); return had && speedOf(s) === 2 && sleeveOf(s) === 'koi-pair'; }));
    await wait(2000); await page.evaluate(() => { setBgScope('all'); setTrSpeed(1); setTransition('fade'); document.activeElement.blur(); }); await wait(900);
    await page.click('#tabContent');
    ok('every transition has a button', await page.evaluate(() => [...document.querySelectorAll('#trPills .tr-pill')].map(b => b.dataset.tr).join() === 'fade,push,zoom,deal,portal,wipe,shatter,burn,vortex,storm,tap,none'));
    const stageBox = await page.locator('#slideStage').boundingBox();
    const lay = await page.evaluate(() => { const a = $('slideStage').getBoundingClientRect(), b = document.querySelector('.fx-host').getBoundingClientRect(); return [a.left - b.left, a.top - b.top, a.width - b.width, a.height - b.height].map(Math.abs); });
    ok('the effects layer sits exactly over the stage', Math.max(...lay) <= 1.5, lay);
    for (const tr of ['fade', 'push', 'zoom', 'deal', 'portal', 'wipe', 'shatter', 'burn', 'vortex', 'storm', 'tap']) {
        await page.evaluate(t => { setTransition(t); }, tr); await wait(1700);
        await page.evaluate(() => stepSlide(1)); await wait(300);
        const mid = await n('.fx-host .fx-ghost'); await shot('tr-' + tr);
        ok(`${tr}: the old slide is still there part way through`, mid >= 1, mid);
        await wait(1500);
        ok(`${tr}: and nothing is left over afterwards`, await n('.fx-host .fx-ghost, .fx-host .fx-band, .fx-host .fx-ring, .fx-host .fx-back') === 0);
    }
    await page.evaluate(() => setTransition('none')); await page.evaluate(() => stepSlide(1)); await wait(60);
    ok('Instant keeps no copy', await n('.fx-host .fx-ghost') === 0);
    await page.evaluate(() => setTransition('fade')); await wait(900);
    await page.evaluate(() => { STATE.slides[STATE.active].good = 'Typing does not replay the transition'; renderAll(); }); await wait(60);
    ok('redrawing the same slide plays no transition', await n('.fx-host .fx-ghost') === 0);
    for (let i = 0; i < 6; i++) await page.evaluate(() => stepSlide(1));
    await wait(100); ok('stepping fast never piles up copies', await n('.fx-host .fx-ghost') <= 1); await wait(900);
    ok('the slide is clickable through the layer', await page.evaluate(() => { const r = document.querySelector('#slideStage .slide-card-frame').getBoundingClientRect(); return $('slideStage').contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); }));

    await page.evaluate(() => selectSlide(0)); await wait(1200);
    const stage = await open('?stage=1'); await stage.waitForTimeout(700);
    await page.bringToFront(); // a window behind another doesn't advance its animations
    for (const tr of ['burn', 'storm']) {
        await page.evaluate(t => { setTransition(t); }, tr); await wait(1700); await page.evaluate(() => stepSlide(1)); await wait(350);
        ok(`${tr} plays in the pop-out too`, await stage.evaluate(() => document.querySelectorAll('.fx-host .fx-ghost').length) >= 1); await wait(1600);
    }
    await page.bringToFront(); await wait(900);
    const left = await page.evaluate(() => $('slideStage').getAnimations({ subtree: true }).filter(a => !a.animationName && !a.transitionProperty).map(a => [a.playState, a.effect.getTiming().duration, a.effect.getTiming().fill, a.effect.target.className]));
    ok('no animation is left running on the slide', !left.length, left);
    await page.evaluate(() => setVideoOpt('vertical', true)); await wait(700); await page.evaluate(() => { setTransition('tap'); }); await wait(1500); await page.evaluate(() => stepSlide(1)); await wait(380);
    await page.locator('#slideStage').boundingBox().then(b => page.screenshot({ path: OUT('fx-vertical.png'), clip: b }));
    ok('the layer follows the vertical stage', await page.evaluate(() => { const a = $('slideStage').getBoundingClientRect(), b = document.querySelector('.fx-host').getBoundingClientRect(); return Math.abs(a.width - b.width) < 1.5 && Math.abs(a.left - b.left) < 1.5 && a.height > a.width; }));
    await page.evaluate(() => setVideoOpt('vertical', false));
    ok('no page errors', !errs.length, errs);
    const good = printResults('studiofx', checks); writeOut('studiofx', checks); await h.close(); process.exit(good ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
