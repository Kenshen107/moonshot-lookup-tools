// Lists the pictures the Creator Studio's tier list builder can use -> spellslinger/data/studio-art.json
//   node tools/build_studio_art.js
// Your own pictures: drop them in spellslinger/art/tier/<Group name>/ and run this again.
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), ART = path.join(ROOT, 'spellslinger', 'art'), OUT = path.join(ROOT, 'spellslinger', 'data', 'studio-art.json');
const PIC = /\.(png|webp|jpe?g)$/i;
const SETS = [['Token art', 'tokens', 'cover'], ['Wizards and rogues', 'avatars', 'contain'], ['Computer players', 'bots', 'contain'], ['Emotes', 'emotes', 'contain'], ['Card sleeves', 'sleeves', 'cover'], ['Shop customers', 'shop', 'contain']];
const title = f => f.replace(PIC, '').replace(/^cust-/, '').replace(/[-_]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
function list(dir, fit) {
    const full = path.join(ART, dir);
    if (!fs.existsSync(full)) return [];
    return fs.readdirSync(full).filter(f => PIC.test(f)).sort().map(f => ({ name: title(f), img: `spellslinger/art/${dir}/${f}`, fit }));
}
function build() {
    const groups = SETS.map(([name, dir, fit]) => ({ name, items: list(dir, fit) }));
    const own = path.join(ART, 'tier');
    if (fs.existsSync(own)) {
        for (const d of fs.readdirSync(own, { withFileTypes: true }).filter(d => d.isDirectory() && d.name !== '_old').sort((a, b) => a.name.localeCompare(b.name)))
            groups.unshift({ name: d.name, items: list('tier/' + d.name, 'cover') });
        if (list('tier', 'cover').length) groups.unshift({ name: 'My tier art', items: list('tier', 'cover') });
    }
    return JSON.stringify({ groups: groups.filter(g => g.items.length) }, null, 1) + '\n';
}
if (require.main === module) { fs.writeFileSync(OUT, build()); console.log('Wrote ' + path.relative(ROOT, OUT)); }
module.exports = { build, OUT };
