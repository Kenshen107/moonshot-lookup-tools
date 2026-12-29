// Card pictures after Scryfall drops its older files (2027-01-01): the game, the MTG tool and the two simulators use the ones that stay.
'use strict';
const { launch, openTestPage, formatChecks, printResults, writeOut } = require('../lib/harness');
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="488" height="680"><rect width="488" height="680" fill="#264"/></svg>';
(async () => {
    const checks = [], ok = (l, c, d) => checks.push(...formatChecks([[l, !!c, d]]));
    const h = await launch(), base = h.server.url, asked = [];
    let up = /\/(thumb|grid|display|art|crop|normal)\//;
    await h.ctx.route(/cards\.scryfall\.io.*\.(jpg|png|webp)/, r => { const u = r.request().url(); asked.push(u); return up.test(u) ? r.fulfill({ contentType: 'image/svg+xml', body: SVG, headers: { 'cache-control': 'no-store' } }) : r.fulfill({ status: 404, body: '' }); });
    // What the page does with a card from Scryfall as it is today (both sets of names) and as it will be (only the new ones), and with a saved address
    const probe = () => {
        const id = 'a1b2c3d4-0000', at = (z, x, f = 'front') => `https://cards.scryfall.io/${z}/${f}/a/1/${id}.${x}?9`;
        const old = f => ({ small: at('small', 'jpg', f), normal: at('normal', 'jpg', f), large: at('large', 'jpg', f), art_crop: at('art_crop', 'jpg', f) });
        const fresh = f => ({ thumb: at('thumb', 'webp', f), grid: at('grid', 'webp', f), display: at('display', 'webp', f), art: at('art', 'webp', f), jpeg: at('normal', 'jpg', f) });
        const kinds = { old, both: f => ({ ...old(f), ...fresh(f) }), fresh }, bad = [];
        const card = u => ({ id, name: 'Test', type_line: 'Creature', cmc: 1, colors: [], color_identity: [], prices: {}, legalities: {}, layout: 'normal', oracle_text: 'x', image_uris: u('front') });
        const two = u => ({ ...card(u), image_uris: undefined, oracle_text: undefined, name: 'A // B', layout: 'transform', card_faces: [{ name: 'A', type_line: 'Creature', oracle_text: 'x', image_uris: u('front') }, { name: 'B', type_line: 'Creature', oracle_text: 'y', image_uris: u('back') }] });
        const want = (what, got, z, f = 'front') => { if (got !== at(z, 'webp', f)) bad.push([what, got]); };
        for (const [k, u] of Object.entries(kinds)) for (const c of [card(u), two(u)]) {
            if (typeof slimCard === 'function') { const s = slimCard(c); want(k + ' game', s.img, 'grid'); want(k + ' game small', s.imgS, 'thumb'); if (s.back) { want(k + ' back', s.back.img, 'grid', 'back'); want(k + ' back small', s.back.imgS, 'thumb', 'back'); } }
            if (typeof getCardImageSmall === 'function') { want(k + ' tool small', getCardImageSmall(c), 'thumb'); want(k + ' tool', getCardImageUrl(c), 'grid'); want(k + ' quiz art', quizArtCrop(c), 'art'); want(k + ' quiz', quizCardImage(c), 'grid'); if (c.card_faces && !holoCardHTML(c).includes('/grid/back/')) bad.push([k + ' back of the big card']); }
            if (typeof imageUrl === 'function') want(k + ' simulator', imageUrl(c), 'grid');
            if (typeof thumbUrl === 'function') want(k + ' simulator small', thumbUrl(c), 'thumb');
        }
        if (typeof scryfallImageById === 'function') want('by id', scryfallImageById(id, 'small') + '?9', 'thumb');
        if (newPic(null) !== null || newPic('https://x.test/a.jpg') !== 'https://x.test/a.jpg') bad.push('other addresses');
        return bad;
    };
    const net = async (page, name) => {
        const run = async (z, only) => { up = only; return page.evaluate(async ([z, name]) => { const i = document.createElement('img'); let told = 0; i.onerror = () => { told++; }; document.body.appendChild(i); i.src = `https://cards.scryfall.io/${z}/front/b/2/${name}${Math.random().toString(36).slice(2)}.webp`; await new Promise(r => { i.onload = r; setTimeout(r, 1500); }); return [i.naturalWidth > 0, told, i.getAttribute('src').split('/')[3]]; }, [z, name]); };
        const a = await run('grid', /\/normal\//); ok(name + ': a picture that is missing is swapped for another file, unnoticed', a[0] && a[1] === 0 && a[2] === 'normal', a);
        const b = await run('thumb', /none/); ok(name + ': with none of them there it gives up once', !b[0] && b[1] === 1, b); up = /./;
    };
    // the game
    const { page: game, errors } = await openTestPage(h.ctx, h.server);
    let bad = await game.evaluate(probe); ok('the game uses the files that stay, from old and new card data', !bad.length, bad);
    await net(game, 'game');
    await game.evaluate(async () => { store.set('cards', { oldone: { id: 'oldone', name: 'Old', type: 'Creature', text: '', img: 'https://cards.scryfall.io/normal/front/a/1/x.jpg?1', imgS: 'https://cards.scryfall.io/small/front/a/1/x.jpg?1', back: { id: 'oldone-b', name: 'O', img: 'https://cards.scryfall.io/normal/back/a/1/x.jpg?1', imgS: null } } }); await STORAGE.flush(); });
    await game.reload(); await game.waitForFunction(() => window.__gameLoaded === true, null, { timeout: 60000 });
    const saved = await game.evaluate(() => { const c = CARDS.get('oldone'); return [c.img, c.imgS, c.back.img, c.back.imgS]; });
    ok('cards saved in the browser are rewritten when it starts', saved.join() === 'https://cards.scryfall.io/grid/front/a/1/x.webp?1,https://cards.scryfall.io/thumb/front/a/1/x.webp?1,https://cards.scryfall.io/grid/back/a/1/x.webp?1,', saved);
    ok('no page errors in the game', !errors.length, errors); await game.close();
    // the tools
    await h.ctx.route(/api\.scryfall\.com|mtgjson\.com|api\.weather\.gov|raw\.githubusercontent|json\.edhrec/, r => r.abort());
    for (const f of ['MTG_Lookup_Tool', 'Archenemy_Simulator', 'Planechase_Simulator']) {
        const p = await h.ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(String(e))); await p.goto(`${base}/${f}.html`); await p.waitForTimeout(700);
        bad = await p.evaluate(probe); ok(f + ' uses the files that stay', !bad.length, bad); await net(p, f);
        ok(f + ': no page errors', !errs.length, errs); await p.close();
    }
    ok('nothing asked for a file that is going away', !asked.some(u => /\/(small|large|art_crop|border_crop|png)\//.test(u)), asked.filter(u => /\/(small|large|art_crop|png)\//.test(u)).slice(0, 5));
    const good = printResults('cardpics', checks); writeOut('cardpics', checks); await h.close(); process.exit(good ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
