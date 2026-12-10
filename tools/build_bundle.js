#!/usr/bin/env node
// Packs one release of Spellslinger Duels into a single file, so an online game can be rebuilt by the exact code it started on (Phase 2 of docs/spellslinger-bot-chat-plan.md).
//   node tools/build_bundle.js [outDir]        writes <outDir>/<id>/bundle.json (default: build-out) and prints the id
// The id is the same fingerprint the game computes in the browser (liveCodeHash in 16h-live-chat.js): FNV-1a over the name and text of every game script, sorted by name. A room already
// stores it as cfg.code, so that is the id a returning player asks for. The bundle holds the script list in load order, every script's text, the style sheet and the small data files the
// game fetches (spellslinger/data/*.json), so an old build does not read newer data.
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

function liveHash(str, h) { h = h === undefined ? 2166136261 : h >>> 0; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
const liveHex = n => (n >>> 0).toString(16).padStart(8, '0');
const readText = f => fs.readFileSync(f, 'utf8').replace(/^﻿/, ''); // a browser's text() drops a byte order mark too

// The script list in the order the page loads it (the loadGame([...]) call in Spellslinger_Duels.html)
function scriptList(html) {
    const m = html.match(/loadGame\(\s*(\[[\s\S]*?\])\s*\)/);
    if (!m) throw new Error('no loadGame([...]) call found in Spellslinger_Duels.html');
    return JSON.parse(m[1]);
}
// The same fingerprint as liveCodeHash: names sorted as the browser sorts the script addresses
function fingerprint(files) {
    const base = 'https://x/spellslinger/';
    const sorted = files.map(f => ({ ...f, url: base + f.name })).sort((a, b) => (a.url < b.url ? -1 : a.url > b.url ? 1 : 0));
    let h = 2166136261;
    sorted.forEach(f => { h = liveHash(f.name, h); h = liveHash(f.text, h); });
    return liveHex(h);
}
function build(root = ROOT) {
    const html = readText(path.join(root, 'Spellslinger_Duels.html'));
    const order = scriptList(html);
    const files = order.map(name => ({ name, text: readText(path.join(root, 'spellslinger', name)) }));
    const id = fingerprint(files);
    const data = {};
    const dd = path.join(root, 'spellslinger', 'data');
    if (fs.existsSync(dd)) fs.readdirSync(dd).filter(f => f.endsWith('.json')).sort().forEach(f => { data['data/' + f] = readText(path.join(dd, f)); });
    const css = fs.existsSync(path.join(root, 'spellslinger', 'styles.css')) ? readText(path.join(root, 'spellslinger', 'styles.css')) : '';
    return { id, bundle: { v: 1, id, order, scripts: files.map(f => f.text), css, data } };
}
module.exports = { build, fingerprint, scriptList, liveHash };
if (require.main === module) {
    const out = path.resolve(process.argv[2] || path.join(ROOT, 'build-out'));
    const { id, bundle } = build();
    fs.mkdirSync(path.join(out, id), { recursive: true });
    fs.writeFileSync(path.join(out, id, 'bundle.json'), JSON.stringify(bundle));
    console.log(id);
}
