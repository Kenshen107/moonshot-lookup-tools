// Names the game's scripts use but nobody defines (2026-12-25). The scripts share one global scope, so a misspelled or missing function only fails when that line runs:
// seven card effects called a picker that never existed, on the path only a person takes, and every computer-played test passed.
//   node tests/undefcheck.js      (about 15 s; installs ESLint into tests/.cache/lint the first time, which needs the npm registry)
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync, spawnSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..'), DIR = path.join(ROOT, 'tests', '.cache', 'lint');
fs.mkdirSync(DIR, { recursive: true });
const bin = path.join(DIR, 'node_modules', '.bin', 'eslint');
if (!fs.existsSync(bin)) { fs.writeFileSync(path.join(DIR, 'package.json'), '{"private":true}'); execFileSync('npm', ['i', '--silent', '--no-audit', '--no-fund', 'eslint@8'], { cwd: DIR, stdio: 'inherit' }); }
const html = fs.readFileSync(path.join(ROOT, 'Spellslinger_Duels.html'), 'utf8'), call = html.slice(html.lastIndexOf('loadGame(['));
const files = ['00-storage.js', ...[...call.slice(0, call.indexOf(']')).matchAll(/"([^"]+\.js)"/g)].map(m => m[1])];
const at = []; let src = '', n = 1;
files.forEach(f => { const t = fs.readFileSync(path.join(ROOT, 'spellslinger', f), 'utf8') + '\n'; at.push([n, f]); n += t.split('\n').length - 1; src += t; });
fs.writeFileSync(path.join(DIR, 'all.js'), src);
fs.writeFileSync(path.join(DIR, 'cfg.json'), JSON.stringify({ root: true, env: { browser: true, es2022: true }, parserOptions: { ecmaVersion: 2022 }, rules: { 'no-undef': 'error', 'no-const-assign': 'error' } }));
const r = spawnSync(bin, ['--no-eslintrc', '-c', 'cfg.json', '-f', 'json', 'all.js'], { cwd: DIR, encoding: 'utf8', maxBuffer: 1 << 28 });
const lines = src.split('\n'), msgs = JSON.parse(r.stdout)[0].messages, bad = [];
// set on `window` somewhere, or used only behind a typeof / window. check on the same line
const onWindow = new Set([...(src + html).matchAll(/\bwindow\.([A-Za-z_$][\w$]*)\s*=[^=]/g)].map(m => m[1])), pageVars = new Set([...html.matchAll(/\b(?:var|let|const|function)\s+([A-Za-z_$][\w$]*)/g)].map(m => m[1]));
for (const m of msgs) {
    const name = (m.message.match(/'([^']+)' is/) || [])[1], line = lines[m.line - 1] || '';
    if (name && (onWindow.has(name) || pageVars.has(name) || line.includes(`typeof ${name}`) || line.includes(`window.${name}`))) continue;
    const f = at.filter(x => x[0] <= m.line).pop();
    bad.push(`${f[1]}:${m.line - f[0] + 1}  ${m.message}  ${line.trim().slice(0, 110)}`);
}
bad.forEach(x => console.log('FAIL', x));
console.log(`undefcheck: ${bad.length ? bad.length + ' undefined name(s)' : 'every name the scripts use exists'} (${files.length} files)`);
process.exit(bad.length ? 1 : 0);
