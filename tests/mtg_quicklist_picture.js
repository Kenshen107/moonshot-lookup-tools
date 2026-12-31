// Quicklist printouts with no text in them (letters drawn as shapes) are read as a picture. The fixtures are the two
// text printouts with their fonts turned to outlines (gs -dNoOutputFonts), so every value can be compared with them.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const URL = 'file://' + path.resolve(__dirname, '..', 'MTG_Lookup_Tool.html');
const DEPS = process.env.OCR_DEPS || '/tmp/claude-0/ocr';
const PKGS = { 'tesseract.js@5.1.1': 'tesseract.js-5.1.1', 'tesseract.js-core@5.1.1': 'tesseract.js-core-5.1.1', '@tesseract.js-data/eng@1.0.0': 'tesseract.js-data-eng-1.0.0', 'pdfjs-dist@3.11.174': 'pdfjs-dist-3.11.174' };
fs.mkdirSync(DEPS, { recursive: true });
for (const [pkg, dir] of Object.entries(PKGS)) if (!fs.existsSync(path.join(DEPS, dir, 'package'))) { // the same files the page loads, from npm
  fs.mkdirSync(path.join(DEPS, dir), { recursive: true });
  execSync(`npm pack ${pkg} --silent && tar xzf ${dir}.tgz -C ${dir}`, { cwd: DEPS, stdio: 'ignore' });
}
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext();
  const serve = (r, file) => r.fulfill({ status: 200, body: fs.readFileSync(file), headers: { 'access-control-allow-origin': '*' }, contentType: file.endsWith('.js') ? 'application/javascript' : file.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream' });
  await ctx.route(/pdf(\.worker)?\.min\.js$/, r => serve(r, path.join(DEPS, 'pdfjs-dist-3.11.174/package/build', r.request().url().split('/').pop())));
  await ctx.route(/(jsdelivr\.net\/npm|unpkg\.com)\/(tesseract|@tesseract)/, r => {
    const u = r.request().url(), key = Object.keys(PKGS).find(k => u.includes('/' + k + '/'));
    serve(r, path.join(DEPS, PKGS[key], 'package', u.split(key + '/')[1]));
  });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto(URL + '#buylist'); await p.waitForTimeout(1500);
  const load = async name => {
    await p.evaluate(() => { QLB.rows = []; qlbSave(); qlbRender(); });
    await p.setInputFiles('#qlbFile', path.join(__dirname, 'data', name));
    await p.waitForFunction(() => QLB.rows.length > 0 || /could not|No Quicklist/.test(document.getElementById('qlbStatus').textContent), null, { timeout: 120000 }).catch(() => {});
    return p.evaluate(() => ({ rows: QLB.rows.map(r => ({ num: r.num, name: r.name, set: r.set, cond: r.cond, printing: r.printing, qty: r.qty, market: r.market, low: r.low })), ocr: !!QLB.meta.ocr, note: (document.querySelector('.qlb-ocr-note') || {}).textContent || '', status: document.getElementById('qlbStatus').textContent }));
  };
  for (const n of ['sample', 'pokemon']) {
    const text = await load(`quicklist_${n}.pdf`), pic = await load(`quicklist_${n}_picture.pdf`);
    ok(!text.ocr && !text.note, `${n}: a PDF with text is read as before`);
    ok(pic.ocr && /Read from a picture/.test(pic.note) && pic.rows.length === text.rows.length, `${n}: the picture PDF gives the same number of lines (${pic.rows.length} of ${text.rows.length}) ${pic.status}`);
    const by = k => text.rows.filter((r, i) => !pic.rows[i] || pic.rows[i][k] !== r[k]).map(r => `#${r.num} ${k}: ${r[k]} -> ${(pic.rows.find(x => x.num === r.num) || {})[k]}`);
    const money = [...by('num'), ...by('qty'), ...by('market'), ...by('low'), ...by('cond')];
    ok(!money.length, `${n}: every row number, quantity, condition and price matches ${money.join('; ')}`);
    const words = [...by('name'), ...by('printing'), ...by('set')];
    console.log(`     names, sets and printings that differ: ${words.length}${words.length ? ' · ' + words.slice(0, 6).join(' | ') : ''}`);
    ok(words.length <= Math.ceil(text.rows.length * 0.2), `${n}: names, sets and printings are nearly all right`);
  }
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close(); console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
