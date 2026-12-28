// Coins are for cosmetics only (owner, 2026-12-28): free packs and drafts, any card in a Sandbox deck. Cards come live from Scryfall.
'use strict';
const { launch, openTestPage, installHelpers, formatChecks, printResults } = require('../lib/harness');
(async () => {
    const h = await launch();
    const { page, errors } = await openTestPage(h.ctx, h.server);
    await installHelpers(page);
    const rows = await page.evaluate(async () => {
        const out = [], ok = (l, c, d) => out.push([l, !!c, d]);
        await loadBasics();
        setMode('sandbox');
        profile.collection = {}; profile.coins = 0; profile.draft = null;
        profile.decks.push({ name: 'Any card', format: 'modern', cards: {}, commander: null }); await editDeck(profile.decks.length - 1);
        const inp = document.getElementById('mxFind'); inp.value = 'lightning bolt'; mxFindRender();
        for (let i = 0; i < 60 && !mxFindHits.length; i++) await new Promise(r => setTimeout(r, 200));
        ok('the find box offers a card you do not own', mxFindHits.some(id => CARDS.get(id).name === 'Lightning Bolt'), mxFindHits.map(id => CARDS.get(id).name));
        const bolt = mxFindHits.find(id => CARDS.get(id).name === 'Lightning Bolt');
        for (let i = 0; i < 4; i++) addToDeck(bolt, true);
        ok('it goes in, up to the format limit', editing.cards[bolt] === 4 && !addToDeck(bolt, true), editing.cards[bolt]);
        ok('the deck does not complain about ownership', !deckProblems(editing).some(p => /You own/.test(p)), deckProblems(editing));
        window.confirm = () => true; const work = editing; setMode('shop');
        ok('Shop Simulator still asks you to own the cards', deckProblems(work).some(p => /You own 0/.test(p)), [deckProblems(work), modeKey()]);
        setMode('sandbox');
        showView('packs'); await renderPacksView(); const sel = document.getElementById('packSet');
        for (let i = 0; i < 60 && !(sel.value && packMetaFor(sel.value, 'play')); i++) await new Promise(r => setTimeout(r, 200));
        sel.value = 'dsk'; updatePackButtons();
        const buy = document.getElementById('buyPlay');
        ok('a pack costs nothing and can be opened with no coins', !/🪙/.test(buy.textContent) && !buy.disabled, buy.textContent);
        const packs0 = profile.packs; await buyPack('play');
        ok('opening it takes no coins', profile.packs === packs0 + 1 && profile.coins === 0, [profile.packs, profile.coins, sel.value, document.getElementById('packArea').textContent.slice(0, 200)]);
        showView('draft'); await renderDraft();
        const area = document.getElementById('draftArea');
        ok('drafting is free', !/🪙 \d[\d,]*<\/button>/.test(area.innerHTML) && ![...area.querySelectorAll('button')].some(b => b.disabled), area.innerHTML.slice(0, 200));
        return out;
    });
    await h.close();
    process.exit(printResults('freeplay', formatChecks(rows), errors) ? 0 : 1);
})();
