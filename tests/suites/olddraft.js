// The 1993-1994 sets in Booster draft (2026-12-28): practice drafts, warnings for unprogrammed cards. Packs are stand-ins (no MTGJSON).
'use strict';
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut } = require('../lib/harness');
(async () => {
    const h = await launch({ profileDir: undefined });
    const { page, errors } = await openTestPage(h.ctx, h.server);
    await installHelpers(page);
    const r = await page.evaluate(async () => {
        const out = [];
        try {
            const ok = (label, cond, detail) => out.push([label, !!cond, detail]);
            const names = ['Grizzly Bears', 'Hill Giant', 'Lightning Bolt', 'Serra Angel', 'Magical Hack', 'Chaos Orb', 'Lich', 'Contract from Below', 'Forest', 'Plains', 'Island', 'Swamp', 'Mountain'];
            const res = await resolveDeckCards(parseDeckText(names.map(n => '1 ' + n).join('\n')).main);
            const C = {}; res.forEach(x => { C[x.card.name] = x.card; });
            Object.entries(BASIC_FOR).forEach(([c, n]) => { BASIC_IDS[c] = C[n].id; });
            let size = 15;
            drawPacks = async (code, kind, n) => Array.from({ length: n }, () => ({ cards: Array.from({ length: size }, (_, i) => ({ id: C[names[i % 8]].id })) }));
            const old = DRAFT_SETS.filter(s => s.phantom);
            ok('seven old sets', old.map(s => s.code).join() === 'lea,leb,2ed,arn,atq,3ed,leg', old.map(s => s.code).join());
            ok('standard entry, not vintage prices', old.every(s => draftEntry(s) === 300));
            profile.draft = null; // a saved draft from an earlier run would hide the set tiles
            await renderDraft();
            const html = $('draftArea').textContent;
            ok('tiles name the flip cards', html.includes('Chaos Orb') && html.includes('Falling Star'));
            ok('tiles name the unbuilt cards', html.includes('Not fully programmed yet: Guardian Angel'));
            ok('card notes', /can't be cast/.test(draftCardNote(C['Magical Hack'])) && /Partly/.test(draftCardNote(C['Lich'])) && /Ante/.test(draftCardNote(C['Contract from Below'])) && !draftCardNote(C['Serra Angel']));
            for (const code of ['lea', 'arn']) {
                size = code === 'arn' ? 8 : 15;
                const owned = JSON.stringify(profile.collection || profile.cards || {});
                profile.draft = null; profile.coins = 1000;
                await startDraft(code);
                const D = profile.draft;
                ok(code + ': charged 300', D && profile.coins === 700, profile.coins);
                await renderDraft();
                ok(code + ': pick screen warns', $('draftArea').textContent.includes('Not programmed'));
                let n = 0; while (profile.draft.stage === 'pick' && n < 60) { draftPick(0); n++; }
                const want = code === 'arn' ? 40 : 45;
                ok(code + ': all picks made', D.stage === 'build' && D.pools.every(p => p.length === want), D.pools.map(p => p.length).join());
                ok(code + ': collection unchanged', owned === JSON.stringify(profile.collection || profile.cards || {}));
                ok(code + ': built decks skip unprogrammed cards', D.main.every(i => !draftCardNote(draftCard(D.pools[0][i]))));
                const deck = botDeck(D, 1);
                ok(code + ': computer deck is 40 and clean', deck.noAnte && deck.entries.reduce((a, e) => a + e.n, 0) === 40 && deck.entries.every(e => !draftCardNote(e.card)));
                window.__ANTE = true;
                await newGame(draftMyDeck(D), deck);
                ok(code + ': no ante in the game', G.noAnte && !G.playAnte);
                delete window.__ANTE; G.over = true;
                D.stage = 'done'; D.results = []; await renderDraft();
                ok(code + ': no save button', !$('draftArea').innerHTML.includes('saveDraftDeck'));
            }
        } catch (e) { out.push(['suite ran', false, String(e && e.stack || e)]); }
        return out;
    });
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('olddraft', results, []);
    writeOut('olddraft', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
