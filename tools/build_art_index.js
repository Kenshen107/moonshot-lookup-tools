// Lists the optional art files that exist, so the game doesn't ask the server for hundreds of files that aren't there.
// Run after adding art:  node tools/build_art_index.js   (tests/suites/artindex.js fails when the list is out of date)
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const DIRS = ['ui', 'fx', 'characters', 'moods', 'poses'];
function build() {
    const files = [];
    for (const d of DIRS) {
        const dir = path.join(ROOT, 'spellslinger', 'art', d);
        if (!fs.existsSync(dir)) continue;
        for (const f of fs.readdirSync(dir)) if (/\.(png|webp)$/i.test(f)) files.push('spellslinger/art/' + d + '/' + f);
    }
    return files.sort();
}
if (require.main === module) {
    const out = path.join(ROOT, 'spellslinger', 'data', 'art-index.json');
    fs.writeFileSync(out, JSON.stringify({ files: build() }));
    console.log('wrote', out, build().length, 'files');
}
module.exports = { build };
