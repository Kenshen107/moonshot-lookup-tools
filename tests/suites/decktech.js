// Creator Studio deck tech (04m-deck-tech.js, Creator_Slides.html, 2026-12-28). Offline: cards from the card file, a made-up EDHREC page, stand-in pictures.
'use strict';
const fs = require('fs'); const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');
const OUT = n => path.join(ROOT, 'tests', '.out', n);
const deckText = f => fs.readFileSync(path.join(ROOT, 'tests', 'decks', `${f}.txt`), 'utf8');
const card = (name, synergy, num_decks, potential_decks = 10000) => ({ name, synergy, num_decks, potential_decks });
const EDH_PAGE = { container: { json_dict: { card: { name: 'Isshin, Two Heavens as One', num_decks: 21234, rank: 17, salt: 0.6 }, cardlists: [
    { tag: 'highsynergycards', cardviews: [card('Adeline, Resplendent Cathar', 0.52, 6400), card('Goblin Rabblemaster', 0.41, 4700), card('Caesar, Legion\'s Emperor', 0.38, 4100), card('Anim Pakal, Thousandth Moon', 0.36, 3900), card('Adriana, Captain of the Guard', 0.44, 5000), card('Brutal Hordechief', 0.4, 4500), card('Aurelia, the Warleader', 0.35, 4400), card('Rare Thing', 0.9, 9, 10)] },
    { tag: 'topcards', cardviews: [card('Sol Ring', 0.01, 8500), card('Swords to Plowshares', -0.02, 6000)] },
    { tag: 'lands', cardviews: [card('Hanweir Battlements // Hanweir, the Writhing Township', 0.3, 4000)] }] } },
    panels: { taglinks: [{ count: 900, slug: 'combat', value: 'Combat' }, { count: 400, slug: 'tokens', value: 'Tokens' }], combocounts: [] } };
const COMBOS = { container: { json_dict: { cardlists: [
    { combo: { count: 50, results: ['Infinite combat phases'] }, cardviews: [{ name: 'Combat Celebrant' }, { name: 'Aurelia, the Warleader' }] },
    { combo: { count: 90 }, cardviews: [{ name: 'Kiki-Jiki, Mirror Breaker' }, { name: 'Combat Celebrant' }] }] } } };
(async () => {
    const h = await launch();
    let edhUp = true; const raw = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'data', 'cards_all.json'), 'utf8')), byId = new Map(raw.map(c => [c.id, c]));
    const pic = name => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="488" height="680"><rect width="488" height="680" fill="hsl(${[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % 360} 40% 32%)"/><rect x="30" y="80" width="428" height="300" fill="hsl(${name.length * 23} 45% 58%)"/><text x="30" y="58" font-size="30" fill="white" font-family="sans-serif">${name.replace(/&/g, '&amp;')}</text></svg>`);
    const json = (r, b, status = 200) => r.fulfill({ status, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify(b) });
    const full = c => ({ ...c, image_uris: { normal: pic(c.name), small: pic(c.name) }, artist: 'Test Artist', prices: { usd: c.prices && c.prices.usd || '1.50', usd_foil: null } });
    await h.ctx.route(/api\.scryfall\.com|json\.edhrec\.com|cloud\.spellslingerduels\.app/, r => {
        const u = new URL(r.request().url());
        if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
        if (u.pathname === '/cards/collection') { const ids = r.request().postDataJSON().identifiers; const f = ids.map(i => i.id ? byId.get(i.id) : raw.find(c => c.name === i.name)); return json(r, { data: f.filter(Boolean).map(full), not_found: ids.filter((i, k) => !f[k]) }); }
        if (u.pathname === '/cards/named') { const n = u.searchParams.get('fuzzy'), c = raw.find(x => x.name === n || x.name.split(' // ')[0] === n); return c ? json(r, full(c)) : json(r, { object: 'error', details: 'none' }, 404); }
        const m = u.pathname.match(/^\/cards\/([0-9a-f-]{36})$/); if (m) return byId.has(m[1]) ? json(r, full(byId.get(m[1]))) : json(r, { object: 'error', details: 'none' }, 404);
        if (edhUp && /commanders\/isshin-two-heavens-as-one\.json$/.test(u.pathname)) return json(r, EDH_PAGE);
        if (edhUp && /combos\/isshin-two-heavens-as-one\.json$/.test(u.pathname)) return json(r, COMBOS);
        if (edhUp && /pages\/cards\//.test(u.pathname)) return json(r, { container: { json_dict: { card: { num_decks: 123456, potential_decks: 1000000, salt: 1.1 }, cardlists: [] } } });
        return json(r, { object: 'error', details: 'not here' }, 404);
    });
    const { page, errors } = await openTestPage(h.ctx, h.server); await installHelpers(page);
    const checks = [], ok = (l, c, d) => checks.push(...formatChecks([[l, !!c, d]]));
    page.on('dialog', d => d.accept());
    await page.setViewportSize({ width: 1500, height: 1000 });
    // 1. Reading cards: what each package does and does not count
    const roles = await page.evaluate(async () => {
        const all = await (await fetch('/__cards.json')).json(), by = {}; all.forEach(c => { const s = slimCard(c); by[s.name] = by[s.name] || s; by[c.name] = by[c.name] || s; });
        window.BY = by; const want = {
            'Sol Ring': 'ramp', 'Cultivate': 'ramp', 'Llanowar Elves': 'ramp', 'Smothering Tithe': 'ramp', 'Rhystic Study': 'draw', 'Night\'s Whisper': 'draw', 'Phyrexian Arena': 'draw', 'Swords to Plowshares': 'removal', 'Counterspell': 'removal', 'Lightning Bolt': 'removal',
            'Beast Within': 'removal', 'Wrath of God': 'wipe', 'Blasphemous Act': 'wipe', 'Toxic Deluge': 'wipe', 'Cyclonic Rift': 'removal,wipe', 'Heroic Intervention': 'protect', 'Lightning Greaves': 'protect', 'Teferi\'s Protection': 'protect', 'Grizzly Bears': '', 'Ephemerate': '', 'Command Tower': '',
            'Consecrated Sphinx': 'draw', 'Orcish Bowmasters': 'removal', 'Notion Thief': 'draw', 'Demonic Tutor': '', 'Giant Growth': '', 'Fact or Fiction': 'draw', 'Darksteel Plate': 'protect', 'Dictate of Erebos': 'removal', 'Bojuka Bog': '' };
        return Object.entries(want).map(([n, w]) => [n, by[n] ? dtRoles(by[n]).sort().join() : 'missing', w.split(',').sort().join()]);
    });
    const wrong = roles.filter(r => r[1] !== r[2]);
    ok(`${roles.length} well-known cards land in the right packages`, wrong.length === 0, wrong);
    // 2. A saved deck, the Studio tab, the button
    const add = async (f, name) => page.evaluate(([t, name]) => {
        const blocks = t.trim().split(/\n\s*\n/), d = { name, format: 'commander', cards: {}, starter: true };
        blocks.forEach((b, i) => b.split('\n').forEach(l => { const m = l.match(/^(\d+)x? (.+?)\s*$/), c = m && (BY[m[2]] || BY[m[2].split(' // ')[0]]); if (!c) return; CARDS.set(c.id, c); if (i === blocks.length - 1) d[d.commander ? 'commander2' : 'commander'] = c.id; else d.cards[c.id] = (d.cards[c.id] || 0) + Number(m[1]); }));
        profile.decks.push(d); return profile.decks.length - 1;
    }, [deckText(f), name]);
    await page.evaluate(() => { profile.decks = []; localStorage.removeItem('spellslingerCreatorSlidesV3'); }); // no slides left from an earlier run
    await add('isshin-war-drums', 'War Drums'); await add('ltc-food-and-fellowship', 'Food & Fellowship <b>');
    await page.evaluate(() => { profile.decks.push({ name: 'No commander', format: 'modern', cards: {} }); showView('creator'); });
    ok('the Studio lists the saved decks', await page.evaluate(() => $('csDeckPick').options.length === 3 && $('csDeckPick').options[1].text === 'Food & Fellowship <b>'));
    await page.click('#csTechBtn'); // before the slides page has loaded: the deck waits for it
    const fr = await (await page.waitForSelector('#creatorStudioFrame')).contentFrame();
    await fr.waitForFunction(() => STATE.slides.length >= 9, null, { timeout: 30000 }).catch(() => {});
    const S = () => fr.evaluate(() => ({ status: $('statusMsg').textContent, title: STATE.title, slides: STATE.slides.map(s => s.tech ? { ...s.tech, imgs: 0, pics: Object.keys(s.tech.pics || {}) } : { card: s.sc.name, rank: s.rank, syn: s.cmdSyn, why: s.why, good: s.good, edh: s.edh && s.edh.numDecks }) }));
    let st = await S(), [cmd, plan, health] = st.slides, cards = st.slides.filter(s => s.card), up = st.slides[st.slides.length - 1];
    ok('nine slides: commander, plan, health, five cards, upgrades', st.slides.length === 9 && cmd.kind === 'cmd' && plan.kind === 'plan' && health.kind === 'health' && cards.length === 5 && up.upgrades, st.slides.map(s => s.kind || s.card));
    ok('the commander slide has EDHREC\'s decks and rank', cmd.stats[0].v === '21,234' && /#17/.test(cmd.stats[0].s), cmd.stats);
    ok('the deck price and average mana value are filled in', /^\$[\d,.]+$/.test(cmd.stats[1].v) && Number(cmd.stats[2].v) > 1, cmd.stats);
    ok('themes read from the 99: Attack Triggers, then Tokens', cmd.roles === 'Attack Triggers, Tokens', cmd.roles);
    ok('the pitch names the commander and the plan', /^Isshin, Two Heavens as One leads an Attack Triggers deck/.test(cmd.pitch), cmd.pitch);
    ok('a combo with both halves in the deck is shown, one with a missing half is not', /Combat Celebrant \+ Aurelia, the Warleader \| Infinite combat phases/.test(plan.listB) && !/Kiki-Jiki/.test(plan.listB), plan.listB);
    ok('health counts lands and the six packages', health.packs.length === 6 && health.packs[0].n === 36 && health.packs[1].n === 10, health.packs.map(p => [p.name, p.n]));
    ok('the curve adds up to the spells', health.curve.reduce((a, b) => a + b, 0) === 99 - 36, health.curve);
    ok('cards count down from #5 to #1', cards.map(c => c.rank).join() === '#5,#4,#3,#2,#1');
    ok('#1 is the highest-synergy card, and staples stay out', cards[4].card === 'Adeline, Resplendent Cathar' && Math.round(cards[4].syn * 100) === 52 && !cards.some(c => ['Sol Ring', 'Swords to Plowshares'].includes(c.card)), cards.map(c => [c.card, c.syn]));
    ok('a card slide says how often other decks play it', /64% of Isshin decks on EDHREC play it, 52 points more/.test(cards[4].why), cards[4].why);
    ok('upgrades: Adriana and Brutal Hordechief; no land, no thin sample, nothing already in the deck', /^Adriana, Captain of the Guard \| \+44% synergy/.test(up.listB) && /Brutal Hordechief/.test(up.listB) && !/Hanweir|Rare Thing|Adeline/.test(up.listB), up.listB);
    ok('budget gems are in the deck and under $2', up.listA.split('\n').every(l => Number((l.match(/\$([\d.]+)/) || [])[1]) < 2), up.listA);
    // 3. What is drawn
    await page.waitForTimeout(500);
    const shot = async (i, name) => { await fr.evaluate(i => selectSlide(i), i); await page.waitForTimeout(350); const el = await fr.$('#slideStage'); await el.screenshot({ path: OUT(`decktech-${name}.png`) }); };
    for (const [i, n] of [[0, 'cmd'], [1, 'plan'], [2, 'health'], [7, 'card'], [8, 'upgrades']]) await shot(i, n);
    await shot(0, 'cmd');
    ok('the slide is a 1920x1080 picture that is not blank and can be saved', await fr.evaluate(() => { const c = document.querySelector('#slideStage canvas'), d = c.getContext('2d').getImageData(0, 0, 1920, 1080).data, s = new Set(); for (let i = 0; i < d.length; i += 40004) s.add(d[i] + ',' + d[i + 1]); return c.width === 1920 && s.size > 20 && c.toDataURL('image/png').length > 50000; }));
    ok('it has a text version for screen readers', /Isshin.*Decks on EDHREC: 21,234/.test(await fr.getAttribute('#slideStage canvas', 'aria-label')));
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 8000 }).catch(() => null), fr.evaluate(() => exportSlidePNG())]);
    ok('Export saves a PNG', dl && /^1_Meet_the_commander\.png$/.test(dl.suggestedFilename()), dl && dl.suggestedFilename());
    await fr.fill('#tf-pitch', 'My own words.');
    ok('the pitch can be edited and is kept', await fr.evaluate(() => JSON.parse(localStorage.getItem(STORE_KEY)).slides[0].tech.pitch === 'My own words.'));
    await fr.evaluate(() => selectSlide(2)); await fr.fill('#tp-3', '9');
    ok('a package number can be corrected', await fr.evaluate(() => STATE.slides[2].tech.packs[3].n === 9));
    ok('and shows the cards it counted', /Swords to Plowshares/.test(await fr.textContent('.pack-ed')));
    await fr.click('#tabStyle'); await fr.evaluate(() => { document.getElementById('spVid').open = true; }); await fr.check('#chkCam'); for (const [i, n] of [[0, 'cmd-cam'], [1, 'plan-cam'], [2, 'health-cam']]) await shot(i, n); await fr.uncheck('#chkCam'); await fr.click('#tabContent');
    const desc = await fr.evaluate(async () => { let t = ''; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async x => { t = x; } } }); copyYouTubeDesc(); await new Promise(r => setTimeout(r, 50)); return t + '\n@@' + $('statusMsg').textContent; });
    ok('the YouTube text has the commander, the pitch, the upgrades and the slides, with no made-up chapter times', /Commander: Isshin/.test(desc) && /My own words\./.test(desc) && /• Adriana/.test(desc) && /• Meet the commander/.test(desc) && !/\d:00 /.test(desc), desc.slice(0, 900));
    ok('the 100-card board shows this deck', await fr.evaluate(() => STATE.fullDeck && STATE.fullDeck.cards.reduce((n, c) => n + c.qty, 0) === 100 && STATE.deckMeta.commander === 'Isshin, Two Heavens as One'));
    ok('the group and rank fields stay, the bullet boxes give way to this slide\'s own fields', await fr.evaluate(() => { selectSlide(0); return $('edTextFields').style.display === 'none' && $('techPanel').style.display === 'flex' && $('edTitle').value === 'Meet the commander'; }));
    ok('the teleprompter has words for a drawn slide', /Isshin/.test(await fr.evaluate(() => defaultScriptForSlide(STATE.slides[0]))));
    await fr.evaluate(() => setTheme('emberforge')); await shot(2, 'painted'); await fr.evaluate(() => setTheme('prismatic'));
    // 4. Messages from anywhere else are ignored
    await fr.evaluate(() => window.dispatchEvent(new MessageEvent('message', { origin: 'https://evil.example', data: { type: 'spellslinger:loadTech', title: 'x', slides: [] } }))); await page.waitForTimeout(100);
    ok('a message from another site changes nothing', await fr.evaluate(() => STATE.slides.length === 9));
    // 5. Partners, a deck name with HTML in it, EDHREC down
    edhUp = false;
    await page.selectOption('#csDeckPick', '1'); await page.click('#csTechBtn');
    await fr.waitForFunction(() => /Food/.test(STATE.title) && /slides ready/.test($('statusMsg').textContent), null, { timeout: 30000 }).catch(() => {});
    st = await S(); [cmd, plan] = st.slides; up = st.slides[st.slides.length - 1];
    ok('partners share the first slide', / & /.test(cmd.title) && /\band [^.]* lead a /.test(cmd.pitch), [cmd.title, cmd.pitch]);
    ok('without EDHREC it still builds, and says so', st.slides.length === 9 && /EDHREC could not be reached/.test(st.status) && !st.slides.some(s => s.syn != null) && /could not be reached/.test(up.listB), [st.status, up.listB]);
    await shot(0, 'partners'); await shot(1, 'partners-plan');
    // 6. The Studio's other two buttons still build their own slides
    await page.selectOption('#csDeckPick', '0'); await page.click('text=🎬 Deck Tech (Top 5)');
    await fr.waitForFunction(() => STATE.slides.length && STATE.slides[0].kind === 'commander', null, { timeout: 30000 }).catch(() => {});
    ok('Deck Tech (Top 5) still works', await fr.evaluate(() => STATE.slides.length === 9 && !STATE.slides.some(s => s.tech) && $('techPanel').style.display === 'none'), await fr.evaluate(() => STATE.slides.map(s => s.kind)));
    await page.click('text=📚 Full Deck'); await fr.waitForFunction(() => STATE.slides.length > 40, null, { timeout: 30000 }).catch(() => {});
    ok('Full Deck still works', await fr.evaluate(() => STATE.slides.length > 40));
    // 7. A failed EDHREC lookup: labelled as a rank, tried again on opening, on Refresh Notes and after a reload; typed notes stay
    const box = () => fr.evaluate(() => document.querySelector('.stat-card.ac-cyan').textContent), got = () => fr.waitForFunction(() => /123,456/.test(document.querySelector('.stat-card.ac-cyan').textContent), null, { timeout: 8000 }).then(() => true, () => false);
    const failAdd = async () => { edhUp = false; await fr.evaluate(async () => { STATE.slides = []; await addCardByName('Sol Ring'); await addCardByName('Cultivate'); STATE.slides.forEach(s => { s.sc.edhrecRank = 2599; }); renderAll(); }); };
    await failAdd(); const rank = await box();
    ok('without deck numbers the box says it is a rank', /EDHREC Rank/.test(rank) && /#2,599/.test(rank) && !/EDHREC Decks/.test(rank), rank);
    await fr.evaluate(() => { updateField('good', 'My own words'); return enrichSlideIfNeeded(STATE.slides[1]); });
    ok('a retry that fails changes nothing', (await box()) === rank && await fr.evaluate(() => STATE.slides[1].good === 'My own words'));
    edhUp = true; await fr.evaluate(() => { selectSlide(0); selectSlide(1); });
    ok('opening the slide gets the deck count and keeps typed notes', await got() && /EDHREC Decks/.test(await box()) && await fr.evaluate(() => STATE.slides[1].good === 'My own words'), await box());
    await failAdd(); edhUp = true; await fr.evaluate(() => refreshActiveCardNotes());
    ok('Refresh Notes gets it too', await got(), await box());
    await failAdd(); await fr.evaluate(() => { STATE.slides[1]._enriching = true; saveState(); }); edhUp = true; // the old saved mark
    await fr.evaluate(() => { location.reload(); }).catch(() => {}); await page.waitForTimeout(1200);
    ok('a saved slide gets it when the Studio opens again', await got(), await box());
    // 8. Card notes: what a card does for you and its downsides, never the card's text read back; EDHREC addresses drop apostrophes
    ok('EDHREC addresses drop punctuation', await fr.evaluate(() => ["Hunter's Prowess", 'Lifestream’s Blessing', "Jace, Vryn's Prodigy // Jace, Telepath Unbound", 'Kaboom!', 'Lim-Dûl the Necromancer'].map(edhSlug).join()) === 'hunters-prowess,lifestreams-blessing,jace-vryns-prodigy,kaboom,lim-dul-the-necromancer');
    const PROWESS = { name: "Hunter's Prowess", type: 'Sorcery', mana: '{4}{G}', cmc: 5, oracle: 'Until end of turn, target creature gets +3/+3 and gains trample and "Whenever this creature deals combat damage to a player, draw that many cards."', img: 'x', artist: 'y', usd: 0.35, colors: ['G'] };
    const notes = c => fr.evaluate(c => { const a = autoAnalyzeCard(c, null, '', null, { deckNames: new Set() }); return { good: a.good, why: a.why, headL: a.headL }; }, c);
    let nt = await notes(PROWESS);
    ok('a pump spell: damage through blockers, draw that grows with the hit', /trample push damage through blockers/.test(nt.good) && /5 damage is 5 cards/.test(nt.good) && !/Until end of turn/.test(nt.good), nt.good);
    ok('and its downside: sorcery speed, no combat tricks', /⚠️ Sorcery speed:.*No combat tricks/.test(nt.why), nt.why);
    nt = await notes({ name: 'Counterspell', type: 'Instant', mana: '{U}{U}', cmc: 2, oracle: 'Counter target spell.' });
    ok('an instant is never called sorcery speed', /Stops a spell/.test(nt.good) && !/orcery/.test(nt.good + nt.why), nt);
    nt = await notes({ name: 'Cloudshift', type: 'Instant', mana: '{W}', cmc: 1, oracle: 'Exile target creature you control, then return that card to the battlefield under your control.' });
    ok('exiling your own creature is not called removal', /Saves a creature/.test(nt.good) && !/Answers|Removal/.test(nt.good), nt.good);
    nt = await notes({ name: 'Horizon Stone', type: 'Artifact', mana: '{5}', cmc: 5, oracle: 'If you would lose unspent mana, that mana becomes colorless instead.' });
    ok('a card it can\'t read shows its text under "What It Does"', /unspent mana/.test(nt.good) && /What It Does/.test(nt.headL), nt);
    await fr.evaluate(c => { const base = { kind: 'card', sc: c, group: 'g', rank: '#1', title: '', _enriched: true, edh: { numDecks: 8421, potentialDecks: 900000, pct: 0.9 }, headL: "✨ Why It's Good", headR: '🎯 Why Play It In Your Deck', why: 'old', good: cardTextBullets(c.oracle).join('\n') }; STATE.slides = [{ ...base, id: 1 }, { ...base, id: 2, good: 'Mine', _userEdited: true }]; STATE.active = 0; STATE.slides.forEach(upgradeOldNotes); renderAll(); }, PROWESS);
    ok('saved slides that only repeated the card get the new notes, typed ones stay', await fr.evaluate(() => /5 damage is 5 cards/.test(STATE.slides[0].good) && STATE.slides[1].good === 'Mine' && STATE.slides[1].why === 'old'));
    ok('downsides stand out on the slide and in the script', await fr.evaluate(() => document.querySelectorAll('.point-box li.warn').length >= 2 && /The downside\? Sorcery speed/.test(defaultScriptForSlide(STATE.slides[0]))), await fr.evaluate(() => defaultScriptForSlide(STATE.slides[0])));
    await page.waitForTimeout(300); await (await fr.$('#slideStage')).screenshot({ path: OUT('decktech-notes.png') });
    // Second pass (2026-12-29): cards that used to show their own text
    const SPRY = { name: 'Spry and Mighty', type: 'Sorcery', mana: '{4}{G}', cmc: 5, oracle: "Choose exactly two creatures you control. You draw X cards and the chosen creatures get +X/+X and gain trample until end of turn, where X is the difference between the chosen creatures' powers.", img: 'x', artist: 'y', usd: 0.26, colors: ['G'] };
    nt = await notes(SPRY);
    ok('Spry and Mighty: the ceiling, the pair it wants and both ways it fails', /X is 7/.test(nt.good) && !/Choose exactly/.test(nt.good) && /tiny creature and one giant/.test(nt.why) && /Equal power gives you nothing/.test(nt.why) && /fewer than two creatures/.test(nt.why) && /doesn't target/.test(nt.why), nt);
    await fr.evaluate(c => { STATE.slides = [{ kind: 'card', id: 1, sc: c, group: 'g', rank: '#1', title: '', _enriched: true, edh: { numDecks: 18348, potentialDecks: 3131254, pct: 0.6 }, headL: '✨ What It Does', headR: HEAD_FIT, why: 'In 18,348 decks on EDHREC.', good: cardTextBullets(c.oracle).join('\n') }]; STATE.active = 0; STATE.slides.forEach(upgradeOldNotes); renderAll(); }, SPRY);
    ok('a saved slide still showing the card text is redone', await fr.evaluate(() => /X is 7/.test(STATE.slides[0].good) && /Why It's Good/.test(STATE.slides[0].headL)));
    await page.waitForTimeout(300); await (await fr.$('#slideStage')).screenshot({ path: OUT('decktech-notes-spry.png') });
    const FALL = { name: 'Momentous Fall', type: 'Instant', mana: '{2}{G}{G}', cmc: 4, oracle: "As an additional cost to cast this spell, sacrifice a creature.\nYou draw cards equal to the sacrificed creature's power, then you gain life equal to its toughness.", img: 'x', artist: 'y', usd: 3.41, colors: ['G'] };
    nt = await notes(FALL);
    ok('Momentous Fall: the sacrifice is a cost, death triggers, and the life gain counts', /Nobody can respond/.test(nt.good) && /in response to removal/.test(nt.good) && /8 toughness is 8 life/.test(nt.good) && /when this dies/.test(nt.why), nt);
    const LEGACY = { name: "Life's Legacy", type: 'Sorcery', mana: '{1}{G}', cmc: 2, oracle: "As an additional cost to cast this spell, sacrifice a creature.\nDraw cards equal to the sacrificed creature's power.", img: 'x', artist: 'y', usd: 5.49, colors: ['G'] };
    nt = await notes(LEGACY);
    ok("Life's Legacy: the low cost is the point, cards per mana, and what it really costs", /6 cards for 2 mana. That's 3 cards per mana/.test(nt.good) && /doesn't take your whole turn/.test(nt.good) && /Attack first/.test(nt.why) && /3 power or more to come out ahead/.test(nt.why) && !/Extra cost/.test(nt.why), nt);
    const eff = async (name, type, mana, cmc, oracle) => (await notes({ name, type, mana, cmc, oracle, img: 'x', artist: 'y', usd: 1, colors: [] })).good;
    const E = [await eff('Reanimate', 'Sorcery', '{B}', 1, 'Put target creature card from a graveyard onto the battlefield under your control. You lose life equal to that card\'s mana value.'), await eff('Swords', 'Instant', '{W}', 1, 'Exile target creature. Its controller gains life equal to its power.'), await eff('Flicker', 'Instant', '{1}{W}', 2, "Exile target creature or enchantment, then return it to the battlefield under its owner's control."), await eff('Murder', 'Instant', '{1}{B}{B}', 3, 'Destroy target creature.'), await eff('Village Rites', 'Instant', '{B}', 1, 'As an additional cost to cast this spell, sacrifice a creature.\nDraw two cards.')];
    ok('cheap spells say what the low cost buys, pricier ones and flicker do not', /7 mana ahead/.test(E[0]) && /Only 1 mana/.test(E[1]) && !/Only \d mana/.test(E[2] + E[3]) && /2 new cards for 1 mana/.test(E[4]) && !/come out 1 ahead/.test(E[4]), E);
    const sorted = await fr.evaluate(() => {
        const C = (name, type, text, cmc = 2) => ({ name, type, text, cmc, qty: 1 }), rock = n => C(n, 'Artifact', '{T}: Add {C}.');
        const cards = [...Array.from({ length: 14 }, (_, i) => rock('Rock ' + i)), C('Dark Ritual', 'Instant', 'Add {B}{B}{B}.', 1), C('Lotus Petal', 'Artifact', '{T}, Sacrifice this artifact: Add one mana of any color.', 0), C('Three Visits', 'Sorcery', 'Search your library for a Forest card, put it onto the battlefield, then shuffle.'),
            C('Beast Within', 'Instant', 'Destroy target permanent. Its controller creates a 3/3 green Beast creature token.', 3), C('Path to Exile', 'Instant', 'Exile target creature. Its controller may search their library for a basic land card, put that card onto the battlefield tapped, then shuffle.', 1),
            C('Pathway', 'Land // Land', '{T}: Add {W}.', 0), C('Mana Drain', 'Instant', 'Counter target spell. At the beginning of your next main phase, add an amount of {C} equal to that spell\'s mana value.')];
        const a = analyzeDeck99({ commander: C('Boss', 'Legendary Creature — Skrull', '{2}{W}: Create a 0/4 colorless Wall creature token with defender.'), cards }, null), in_ = n => (a.allNonlands.find(c => c.name === n) || {}).bucket || '';
        return { themes: a.themes.map(x => x.name), ramp: a.ramp, burst: a.burst, lands: a.lands, rock: in_('Rock 1'), ritual: in_('Dark Ritual'), petal: in_('Lotus Petal'), visits: in_('Three Visits'), beast: in_('Beast Within'), path: in_('Path to Exile'), drain: in_('Mana Drain'), tag: autoAnalyzeCard({ name: 'Dark Ritual', type: 'Instant', mana: '{B}', cmc: 1, oracle: 'Add {B}{B}{B}.' }, null, '', null) };
    });
    ok('Full deck: mana rocks are ramp and not an Artifacts theme, Dark Ritual and Lotus Petal are burst mana, removal is removal', !sorted.themes.includes('Artifacts') && !sorted.themes.includes('Tokens') && sorted.ramp === 17 && sorted.burst === 2 && sorted.lands === 1 && /Ramp/.test(sorted.rock) && /Ramp/.test(sorted.visits) && /Burst/.test(sorted.ritual) && /Burst/.test(sorted.petal) && [sorted.beast, sorted.path, sorted.drain].every(x => /Removal/.test(x)) && /Burst Mana/.test(sorted.tag.roles) && /pay 1, get 3/.test(sorted.tag.good) && /steady ramp/.test(sorted.tag.why), sorted);
    const jobs = await fr.evaluate(() => {
        const B = (type, text, mana = '{3}') => classifyCardBucket({ name: 'X', type, text, mana }, [{ emoji: '🛡️', name: 'Goblins', tribe: 'Goblin' }]), T = [], F = [], N = [];
        T.push(B('Instant', 'Search your library for a card, then shuffle and put that card on top. You lose 2 life.'), B('Artifact', '{1}, {T}, Sacrifice this artifact: Search your library for an artifact card with a mana ability or a basic land card, reveal it, put it into your hand, then shuffle.'),
            B('Creature — Human Rogue', "This creature can't be blocked.\nTransmute {1}{U}{B} ({1}{U}{B}, Discard this card: Search your library for a card with the same mana value as this card, reveal it, put it into your hand, then shuffle.)"), B('Creature — Goblin', 'When this creature enters, you may search your library for a Goblin card, reveal it, put it into your hand, then shuffle.'));
        F.push(B('Sorcery', 'Each opponent loses X life. You gain life equal to the life lost this way.', '{X}{B}{B}'), B('Sorcery', 'Each opponent loses two times X life. You gain life equal to the life lost this way.', '{X}{W}{W}{B}{B}'), B('Sorcery', 'Creatures you control get +3/+3 and gain trample until end of turn.'), B('Creature — Merfolk', 'When this creature enters, look at the top X cards of your library. If X is greater than or equal to the number of cards in your library, you win the game.'));
        N.push(B('Sorcery', 'Search your library for a basic land card, reveal it, put it into your hand, then shuffle.'), B('Creature — Bird', 'Flying\nWhen this creature enters, you may search your library for up to three cards named X, reveal them, put them into your hand, then shuffle.'), B('Creature — Vampire', 'Whenever this creature or another creature dies, target player loses 1 life and you gain 1 life.'), B('Sorcery', 'This spell deals 13 damage to each creature.'), B('Sorcery', 'Target player draws X cards and loses X life.', '{X}{X}{B}{B}'), B('Instant', 'Destroy target creature. Its controller may search their library for a basic land card, put it onto the battlefield tapped, then shuffle.'));
        return { T, F, N };
    });
    ok('Full deck: tutors and finishers have their own groups; land searches, small drains and wipes are not in them', jobs.T.every(x => /Tutors/.test(x)) && jobs.F.every(x => /Finishers/.test(x)) && jobs.N.every(x => !/Tutors|Finishers/.test(x)), jobs);
    const SEASON = { name: 'Season of Gathering', type: 'Sorcery', mana: '{4}{G}{G}', cmc: 6, oracle: "Choose up to five {P} worth of modes. You may choose the same mode more than once.\n{P} — Put a +1/+1 counter on a creature you control. It gains vigilance and trample until end of turn.\n{P}{P} — Choose artifact or enchantment. Destroy all permanents of the chosen type.\n{P}{P}{P} — Draw cards equal to the greatest power among creatures you control.", img: 'x', artist: 'y', usd: 7.06, colors: ['G'] };
    const sg = await fr.evaluate(c => autoAnalyzeCard(c, null, '', null), SEASON);
    ok('Season of Gathering: every mode, and the ways to spend five', /vigilance and trample/.test(sg.good) && /Every artifact or every enchantment/.test(sg.good) && /8 power, you draw 8/.test(sg.good) && /counters happen before the draw/.test(sg.good) && /put five \+1\/\+1 counters/.test(sg.why) && /destroy every artifact and every enchantment/.test(sg.why) && /Put two \+1\/\+1 counters.*then draw/.test(sg.why) && /Destroy all artifacts or all enchantments, then draw/.test(sg.why) && /whole turn/.test(sg.why) && /Each Mode/.test(sg.headL) && /Combine/.test(sg.headR) && await fr.evaluate(() => /Flexible/.test(autoAnalyzeCard({ name: 'C', type: 'Instant', mana: '{R}', cmc: 1, oracle: 'Choose one —\n• Destroy target artifact.\n• Draw a card.' }, null, '', null).headR)), sg);
    const modal = await fr.evaluate(() => { const go = (name, type, mana, oracle) => cardNotes({ name, type, mana, cmc: 3, oracle }), all = n => [...n.good, ...n.fit, ...n.con].join('\n'); return {
        spree: all(go('S', 'Instant', '{U}', 'Spree\n+ {1}{U} — Counter target spell.\n+ {2} — Draw two cards.')), charm: all(go('C', 'Instant', '{R}{W}', 'Choose one —\n• Destroy target artifact.\n• Create a 1/1 white Soldier creature token.')),
        both: all(go('B', 'Sorcery', '{2}{W}', 'Choose one. If you control a commander as you cast this spell, you may choose both instead.\n• Destroy target creature.\n• Draw a card.')), siege: all(go('G', 'Enchantment', '{2}{W}', 'As this enchantment enters, choose Khans or Dragons.\n• Khans — At the beginning of your upkeep, draw a card.\n• Dragons — Whenever you attack, you gain 1 life.')) }; });
    ok('Modal cards: Spree adds up the mana, a Charm names its jobs, commander gives both, a Siege locks in', /both and it's 5 mana: counter a spell, then draw two cards/.test(modal.spree) && /starts at 3 mana/.test(modal.spree) && /Two jobs in one card: artifact removal and an extra creature/.test(modal.charm) && /Nothing to answer\? Make a 1\/1 Soldier/.test(modal.charm) && /One mode per cast/.test(modal.charm) && /commander out you get both: destroy a creature, then draw a card/.test(modal.both) && /locked in/.test(modal.siege), modal);
    nt = await notes({ name: 'Swords to Plowshares', type: 'Instant', mana: '{W}', cmc: 1, oracle: 'Exile target creature. Its controller gains life equal to its power.' });
    ok('life for the other player is not called a bonus for you', !/resource|to spend/.test(nt.good), nt.good);
    await fr.evaluate(c => { const b = { kind: 'card', sc: c, group: 'g', rank: '#1', title: '', _enriched: true, edh: { numDecks: 5, potentialDecks: 9, pct: 1 }, headL: HEAD_GOOD, headR: HEAD_FIT, why: 'w', good: 'An older generated note' }; STATE.slides = [{ ...b, id: 1 }, { ...b, id: 2, _userEdited: true }]; STATE.slides.forEach(upgradeOldNotes); }, FALL);
    ok('older generated notes are renewed, edited ones are left alone', await fr.evaluate(() => /Nobody can respond/.test(STATE.slides[0].good) && STATE.slides[1].good === 'An older generated note'));
    nt = await notes({ name: 'Mox Opal', type: 'Legendary Artifact', mana: '{0}', cmc: 0, oracle: 'Metalcraft — {T}: Add one mana of any color. Activate only if you control three or more artifacts.' });
    ok('mana with a condition is not called free', !/pays for itself|Free mana/.test(nt.good), nt.good);
    nt = await notes({ name: 'Mondrak, Glory Dominus', type: 'Legendary Creature — Phyrexian Horror', mana: '{2}{W}{W}', cmc: 4, power: '4', toughness: '4', oracle: 'If one or more tokens would be created under your control, twice that many of those tokens are created instead.' });
    ok('a creature is never said to do nothing by itself', /tokens/.test(nt.good) && !/nothing by itself/.test(nt.why), nt);
    await page.selectOption('#csDeckPick', '2'); await page.click('#csTechBtn'); await page.waitForTimeout(150);
    ok('a deck without a commander is refused with a reason', /no commander/.test(await page.evaluate(() => document.body.textContent)));
    await page.setViewportSize({ width: 360, height: 780 }); await page.waitForTimeout(200);
    ok('no sideways scroll at 360px', await page.evaluate(() => document.documentElement.scrollWidth <= 361), await page.evaluate(() => document.documentElement.scrollWidth));
    ok('no page errors', errors.length === 0, errors.slice(0, 3));
    const good = printResults('decktech', checks); writeOut('decktech', checks); await h.close(); process.exit(good ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
