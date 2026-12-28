// Writes spellslinger/data/precon-colors.json ({ deck file: 'WU' }) for the deck chooser's color filter.
// Run after MTGJSON adds precons:  NODE_USE_ENV_PROXY=1 node tools/build_precon_colors.js
'use strict';
const fs = require('fs');
const path = require('path');
const OUT = path.join(__dirname, '..', 'spellslinger', 'data', 'precon-colors.json');
const BASE = 'https://mtgjson.com/api/v5';
const TYPES = ['Welcome Deck', 'Starter Kit', 'Arena Starter Kit', 'Planeswalker Deck', 'Challenger Deck', 'Pioneer Challenger Deck', 'Theme Deck', 'Intro Pack', 'Starter Deck'];

(async () => {
    const have = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};
    const list = (await (await fetch(`${BASE}/DeckList.json`)).json()).data.filter(d => TYPES.includes(d.type));
    const todo = list.filter(d => have[d.fileName] === undefined);
    console.log(`${list.length} precons, ${todo.length} to read`);
    let done = 0;
    const worker = async () => {
        for (let d = todo.pop(); d; d = todo.pop()) {
            try {
                const deck = (await (await fetch(`${BASE}/decks/${encodeURIComponent(d.fileName)}.json`)).json()).data;
                const set = new Set([...(deck.commander || []), ...(deck.mainBoard || [])].flatMap(c => c.colorIdentity || []));
                have[d.fileName] = ['W', 'U', 'B', 'R', 'G'].filter(c => set.has(c)).join('');
            } catch (e) { console.warn(d.fileName, e.message); }
            if (++done % 100 === 0) console.log(done);
        }
    };
    await Promise.all(Array.from({ length: 6 }, worker));
    fs.writeFileSync(OUT, JSON.stringify(Object.fromEntries(Object.entries(have).sort())) + '\n');
    console.log(`wrote ${Object.keys(have).length} to ${OUT}`);
})();
