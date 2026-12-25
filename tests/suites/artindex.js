// The art index must list exactly the optional art files that exist (run: node tools/build_art_index.js)
const fs = require('fs'), path = require('path');
const { build } = require('../../tools/build_art_index.js');
const idx = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'spellslinger', 'data', 'art-index.json'), 'utf8')).files;
const real = build();
const missing = real.filter(f => !idx.includes(f)), extra = idx.filter(f => !real.includes(f));
let pass = 0, fail = 0;
function check(n, ok, d) { if (ok) pass++; else { fail++; console.log('  FAIL ' + n + (d ? ' ' + d : '')); } }
check('every art file is in the index', !missing.length, missing.slice(0, 5).join(', '));
check('the index lists no missing file', !extra.length, extra.slice(0, 5).join(', '));
console.log(`artindex: ${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
