// Pull List: KKD case lines, "Flavor - Card" names, the right artwork, foil and hotlist marks. Live Scryfall. node tests/mtg_pulllist.js
const path = require('path'), fs = require('fs'), { execFileSync } = require('child_process');
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const URL = 'file://' + path.resolve(__dirname, '..', 'MTG_Lookup_Tool.html');
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };

const line = (title, cond, sku, price, qty = 1) => [title, cond, 'SKU', sku, 'Unit price$' + price, '×', String(qty), '$' + price, 'fulfillment: ship'].filter(x => x !== '').join('\n');
const ORDER = [
  line('FCA: Warrior of Light - Jodah, the Unifier (Showcase)', 'NM', 'M-A1', '4.99'),
  line('FCA: Memories of Nibelheim - Stroke of Midnight (Showcase) (Foil)', 'NM', 'M-A2', '1.99'),
  line('FCA: Newfound Adventure - Farseek (Showcase)', 'NM', 'M-A3', '1.99'),
  line('FCA: Shantotto\'s Coercion - Diabolic Intent (Showcase)', 'NM', 'M-A4', '9.99'),
  line('KKDP - a346', '', 'KKDP - a346', '6.99'),
  line('KKDP - a342', '', 'KKDP - a342', '7.99'),
  line('FRA: Aerid Konstrari (Showcase) (0347)', 'NM', 'M-A5', '0.99'),
  line('KHM: Tyvar Kell (Borderless)', 'LP', 'M-A6', '2.99', 2),
  line('MH2: Unmarked Grave (Extended Art)', 'NM', 'M-A7', '0.99'),
  line('MH2: Scalding Tarn (Borderless)', 'NM', 'M-A8', '1.00'),
  line('ZNR: Clearwater Pathway // Murkwater Pathway', 'NM', 'M-A9', '3.00'),
  line('RVR: Blood Crypt', 'NM', 'M-B1', '9.00'),
  line('CMM: Boon of the Spirit Realm', 'NM', 'M-B2', '0.25'),
].join('\n');
const TICKET = ['FCA: Thrum of the Vestige - Lightning Bolt (Showcase)· NM', 'P1×1#446640', 'PICK', 'FOIL', 'MTG-59007650372000/1',
  'KKDP - a301· NM', 'P2×1#446641', 'PICK', 'KKDP - a301'].join('\n');

(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const p = await (await b.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  // Scryfall's API is fetched with curl (the sandbox browser has no direct route); pictures are skipped.
  await p.route(/^https?:\/\//, async route => {
    const u = route.request().url();
    if (!u.startsWith('https://api.scryfall.com/')) return route.abort();
    const out = execFileSync('curl', ['-sS', '-A', 'generic-client', '-H', 'Accept: application/json', '-w', '\n%{http_code}', u], { maxBuffer: 1 << 26 }).toString();
    const i = out.lastIndexOf('\n');
    await route.fulfill({ status: Number(out.slice(i + 1)), contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: out.slice(0, i) });
  });
  await p.goto(URL + '#pulllist'); await p.waitForTimeout(1500);
  const run = async text => {
    await p.evaluate(t => { document.getElementById('pullListInput').value = t; return parsePullList(); }, text);
    return p.evaluate(() => ({
      items: pullListItems.map(i => ({ name: i.rawName, kkd: !!i.kkd, qty: i.quantity, price: i.unitPrice, num: i.card && i.card.collector_number, border: i.card && i.card.border_color, fx: (i.card && i.card.frame_effects) || [], note: i.artNote || '', foil: plIsFoil(i), hot: plHotSpots(i).length, row: document.getElementById('pulllistItem-' + pullListItems.indexOf(i)).textContent.replace(/\s+/g, ' ') })),
      missing: pullListNotFound.map(i => i.rawName), titles: [...document.querySelectorAll('.pulllist-group-title')].map(e => e.textContent)
    }));
  };
  let r = await run(ORDER);
  const get = s => r.items.find(i => i.name.includes(s)) || {};
  ok(r.missing.length === 0, 'nothing is missing ' + r.missing.join(' | '));
  ok(r.items.length === 13, `13 lines (${r.items.length})`);
  ok(get('a346').kkd && get('a342').kkd && get('a346').price === 6.99 && get('a342').price === 7.99 && get('a346').qty === 1, 'both KKDP lines are read once, with their prices');
  ok(/KKD case/.test(r.titles[0]) && /Look in system \/ case/.test(get('a346').row), 'KKD case group is first and says where to look');
  ok(get('Jodah').num === '17' && get('Midnight').num === '26' && get('Farseek').num === '45' && get('Diabolic').num === '34', 'the four FCA cards are found');
  ok(get('Midnight').foil && /FOIL/.test(get('Midnight').row) && !get('Farseek').foil, 'FOIL is marked only on the foil line');
  ok(get('Konstrari').num === '347', `a zero-padded number picks that printing (#${get('Konstrari').num})`);
  ok(get('Tyvar').border === 'borderless' && get('Tyvar').qty === 2, `Borderless art (#${get('Tyvar').num})`);
  ok(get('Unmarked').fx.includes('extendedart'), `Extended art (#${get('Unmarked').num})`);
  ok(/Couldn't match the Borderless art/.test(get('Scalding').note), 'a treatment the set does not have is flagged, not guessed');
  ok(!get('Boon').fx.includes('extendedart') && get('Boon').border !== 'borderless', `a plain listing gets the plain art (#${get('Boon').num})`);
  ok(get('Blood Crypt').hot && get('Scalding').hot && get('Pathway').hot && !get('Farseek').hot, 'hotlist cards are marked');
  ok(/HOTLIST: Shelf 1, \w+ side, spot \d+/.test(get('Blood Crypt').row), 'the hotlist mark says where: ' + get('Blood Crypt').row.match(/HOTLIST:[^#]*/));
  const sheet = await p.evaluate(() => plBuildSheetHTML());
  ok(/KKD case: look in the system or look in the case/.test(sheet) && /a346/.test(sheet) && /HOTLIST: Shelf/.test(sheet) && /✨ FOIL/.test(sheet) && />Borderless</.test(sheet), 'the printout has KKD, hotlist, foil and art');
  fs.mkdirSync(path.join(__dirname, '.out'), { recursive: true });
  await p.screenshot({ path: path.join(__dirname, '.out', 'pulllist.png'), fullPage: true });
  await p.evaluate(() => { window.print = () => {}; printPullList(); }); await p.waitForTimeout(500);
  await p.pdf({ path: path.join(__dirname, '.out', 'pulllist.pdf'), printBackground: true, preferCSSPageSize: true });
  await p.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await p.reload(); await p.waitForTimeout(1500);
  ok(await p.evaluate(() => document.querySelectorAll('.pl-tag-hot').length >= 3 && document.querySelectorAll('.pl-tag-kkd').length === 2), 'marks survive a reload');
  await p.setViewportSize({ width: 360, height: 800 }); await p.waitForTimeout(300);
  ok(await p.evaluate(() => [...document.querySelectorAll('.pulllist-item')].every(e => e.scrollWidth <= e.clientWidth + 1)), 'rows fit a 360px phone');
  r = await run(TICKET);
  ok(r.items.length === 2 && get('Bolt').foil && get('a301').kkd && get('a301').qty === 1 && r.missing.length === 0, 'pick ticket: foil and KKD lines');
  ok(errs.length === 0, 'no page errors ' + errs.join('|'));
  await b.close(); console.log(`pull list: ${pass}/${pass + fail} passed`); process.exit(fail ? 1 : 0);
})();
