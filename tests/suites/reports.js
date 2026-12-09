// Card problem reports (spellslinger/16f-reports.js, 2026-12-09). Starts a local copy of the cloud server (spellslinger-club/spellslinger-data, folder
// cloud/, found through LIVE_SERVER_REPO or ../spellslinger-data), opens the game, starts a test game and checks: the 🐞 button in the card sheet, the
// game menu, the ⋯ bar menu and Game records; the panel lists the game's cards with the one asked about first; a report carries the card's text and
// reading, the log, the board and the decks; the owner key reads it and marks it fixed; the player sees "Fixed"; a report made offline waits and is
// sent later; the panel fits a phone.
'use strict';
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn } = require('child_process');
const { launch, openTestPage, installHelpers, formatChecks, printResults } = require('../lib/harness');

const SERVER_REPO = process.env.LIVE_SERVER_REPO || path.resolve(__dirname, '..', '..', '..', 'spellslinger-data');
const DIR = path.join(SERVER_REPO, 'cloud');
const PORT = 8794, BASE = `http://127.0.0.1:${PORT}`, OWNER = 'test-owner-' + Date.now();
const sleep = ms => new Promise(r => setTimeout(r, ms));
const NO_PNA = ['--disable-features=LocalNetworkAccessChecks,PrivateNetworkAccessSendPreflights,PrivateNetworkAccessRespectPreflightResults,BlockInsecurePrivateNetworkRequests'];

(async () => {
    if (!fs.existsSync(path.join(DIR, 'wrangler.toml'))) { console.log('SKIP: cloud server not found at ' + DIR); process.exit(0); }
    const dev = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1', '--local', '--persist-to', fs.mkdtempSync(path.join(os.tmpdir(), 'rpt-state-')), '--var', 'ALLOWED_ORIGINS:http://spellslinger.test', '--var', 'OWNER_KEY:' + OWNER], { cwd: DIR, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
    const stopDev = () => { try { process.kill(-dev.pid, 'SIGTERM'); } catch (e) { try { dev.kill('SIGTERM'); } catch (e2) { /* gone */ } } };
    let devLog = '', ready = false;
    dev.stdout.on('data', d => { devLog += d; if (/Ready on/.test(devLog)) ready = true; });
    dev.stderr.on('data', d => { devLog += d; });
    for (let i = 0; i < 120 && !ready; i++) await sleep(500);
    if (!ready) { console.log('cloud server did not start\n' + devLog.slice(-1200)); stopDev(); process.exit(1); }
    const out = [], ok = (label, cond, detail) => out.push([label, !!cond, detail]);
    const owner = async (p, method = 'GET', body) => { const r = await fetch(BASE + p, { method, headers: { 'x-owner-key': OWNER, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined }); return r.json(); };
    let h, errors = [];
    try {
        h = await launch({ profileDir: fs.mkdtempSync(path.join(os.tmpdir(), 'rpt-')), args: NO_PNA });
        await h.ctx.addInitScript(base => { window.__CLOUD_BASE = base; }, BASE);
        const A = await openTestPage(h.ctx, h.server);
        errors = A.errors;
        await installHelpers(A.page);
        const ev = (fn, arg) => A.page.evaluate(fn, arg);
        ok('the report script is loaded and points at the test server', await ev(() => typeof reportPanel === 'function' && reportBase() === window.__CLOUD_BASE));

        // a small game: Sol Talisman in hand, Grizzly Bears and Lightning Bolt around, a few log lines
        await ev(async () => {
            const C = await T.cards(['Sol Talisman', 'Grizzly Bears', 'Lightning Bolt', 'Mountain']);
            const [P0, P1] = await T.newGame(); T.clear();
            window.__C = C;
            P0.hand.push(makeObj(C['Sol Talisman'], 0));
            T.put(P0, C['Grizzly Bears']); T.put(P1, C['Grizzly Bears'], { tapped: true });
            P1.gy.push(makeObj(C['Lightning Bolt'], 1)); P1.hand.push(makeObj(C['Mountain'], 1));
            log('Opponent casts Lightning Bolt.'); log('Lightning Bolt deals 3 damage to you.');
            renderGame();
        });

        // the card sheet has the button, and it opens the panel with that card first
        await ev(() => { const o = me().hand.find(x => x.card.name === 'Sol Talisman'); showGameCard(o.uid); });
        ok('the card sheet has "This card isn\'t working"', await ev(() => !!document.querySelector('#sheetHost .card-sheet .rpt-card button')));
        await ev(() => document.querySelector('#sheetHost .rpt-card button').click());
        const opts = await ev(() => [...document.querySelectorAll('#rptCard option')].map(o => o.value));
        ok('the panel lists the cards of this game, the one asked about first, then cards in the log', opts[0] === 'Sol Talisman' && opts.includes('Lightning Bolt') && opts.includes('Grizzly Bears') && opts.includes(''), opts);
        ok('cards in the other player\'s hand are not listed', !opts.includes('Mountain'), opts);
        ok('the player name is filled in', await ev(() => $('rptName').value === accounts.current));
        await ev(() => { reportKind('cast'); $('rptText').value = 'I can\'t suspend it.\nThe button is grey.'; reportCount(); });
        ok('the character count follows the text', await ev(() => $('rptCount').textContent === $('rptText').value.length + ' / 2000'));
        // at phone width it fits
        await A.page.setViewportSize({ width: 360, height: 740 });
        ok('the panel fits a phone (no sideways scroll)', await ev(() => document.documentElement.scrollWidth <= 361 && document.querySelector('#modalHost .report-panel').getBoundingClientRect().right <= 361));
        await A.page.setViewportSize({ width: 1280, height: 800 });
        await ev(() => reportSend());
        await sleep(800);
        const mine = await ev(() => store.get('myReports'));
        ok('sent, and remembered on this device', mine && mine.length === 1 && /^[0-9a-f]{20}$/.test(mine[0].id) && mine[0].card === 'Sol Talisman', mine);
        const id = mine && mine[0] && mine[0].id;

        // the owner reads it
        const list = await owner('/o/reports');
        ok('the owner sees it in the list', list.reports && list.reports.length === 1 && list.reports[0].card === 'Sol Talisman' && list.reports[0].kind === 'cast', list);
        const full = await owner('/o/reports/' + id);
        ok('it carries the card text and how the game reads it', /Suspend/.test(full.oracle || '') && !!full.support, { support: full.support, unread: full.unread });
        ok('it carries the log, the board and the turn', full.log && full.log.some(l => /Lightning Bolt deals 3/.test(l)) && /Grizzly Bears/.test(full.board) && full.turn === 5 && full.players === 2, { log: (full.log || []).slice(-3), board: full.board });
        const game = JSON.parse(full.game || '{}');
        ok('it carries the decks', game.decks && game.decks.length === 2 && game.decks[0].cards && Object.keys(game.decks[0].cards).length > 0, game.decks && game.decks.map(d => Object.keys(d.cards || {}).length));
        ok('the description keeps its line break', full.text === 'I can\'t suspend it.\nThe button is grey.', full.text);

        // marked fixed: the player sees it under "Your reports"
        await owner('/o/reports/' + id, 'POST', { status: 'fixed', fixedIn: 'Dec 10 update' });
        await ev(() => reportMine());
        await A.page.waitForFunction(() => !/Checking/.test(($('rptMine') || {}).textContent || 'Checking'), null, { timeout: 8000 }).catch(() => {});
        ok('"Your reports" shows it was fixed, and in which update', await ev(() => /Fixed/.test($('rptMine').textContent) && /Dec 10 update/.test($('rptMine').textContent)), await ev(() => $('rptMine').textContent));
        await ev(() => closeModal());

        // the menus
        await ev(() => gameMenu());
        ok('the game menu has "Report a problem" (above Concede)', await ev(() => { const b = document.querySelector('#sheetHost .menu-list .rpt-entry'); return !!b && b.nextElementSibling && b.nextElementSibling.classList.contains('danger'); }));
        await ev(() => { closeSheet(); barMenu(0); });
        ok('the ⋯ menu on your own bar has it', await ev(() => !!document.querySelector('#sheetHost .menu-list .rpt-entry')));
        await ev(() => { closeSheet(); barMenu(1); });
        ok('the opponent\'s bar menu does not', await ev(() => !document.querySelector('#sheetHost .menu-list .rpt-entry')));
        await ev(() => { closeSheet(); recordsPanel(); });
        ok('Game records has it', await ev(() => !!document.querySelector('#modalHost .rpt-entry')));
        await ev(() => closeModal());

        // offline: the report waits, then goes with the next one
        await h.ctx.setOffline(true);
        await ev(() => { reportPanel(); $('rptCard').value = 'Grizzly Bears'; reportKind('amount'); $('rptText').value = 'Offline test'; return reportSend(); });
        await A.page.waitForFunction(() => (store.get('reportQueue') || []).length === 1, null, { timeout: 10000 }).catch(() => {});
        ok('without a connection the report waits on this device', await ev(() => (store.get('reportQueue') || []).length === 1));
        await h.ctx.setOffline(false); await ev(() => reportFlush());
        const after = await owner('/o/reports');
        ok('it is sent once the server can be reached', await ev(() => (store.get('reportQueue') || []).length === 0) && after.reports.length === 2 && after.reports.some(r => r.card === 'Grizzly Bears' && r.kind === 'amount'), after.reports && after.reports.map(r => r.card));
        const bycard = await owner('/o/cards');
        ok('the owner sees reports grouped by card', bycard.cards && bycard.cards.length === 2, bycard);
        // the fix queue reads the open reports: Grizzly Bears is reported but reads as Automated, so it is listed as a bug to look at
        const fq = require('child_process').spawnSync('node', [path.join(__dirname, '..', '..', 'tools', 'fix_queue.js'), '--hub', path.join(os.tmpdir(), 'no-hub-' + Date.now() + '.jsonl'), '--reports', '--cloud', BASE, '--md', 'none'], { encoding: 'utf8', env: { ...process.env, OWNER_KEY: OWNER }, timeout: 300000 });
        let fqj = {}; try { fqj = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '.out', 'fix-queue.json'), 'utf8')); } catch (e) { /* no file */ }
        ok('tools/fix_queue.js lists a reported card the game already automates as a bug', fq.status === 0 && fqj.reports === 1 && (fqj.bugs || []).some(b => b.name === 'Grizzly Bears' && b.reports === 1 && b.reportList[0].text === 'Offline test'), fq.stdout + fq.stderr);
        // outside a game: a typed card name
        await ev(() => { G.players = []; reportPanel(); });
        ok('outside a game the card is typed in', await ev(() => document.querySelector('#rptCard').tagName === 'INPUT'));
        await ev(() => closeModal());
    } catch (e) { ok('test ran', false, String(e && e.stack || e).slice(0, 600)); }
    try { if (h) await h.close(); } catch (e) { /* closed */ }
    stopDev();
    process.exit(printResults('reports', formatChecks(out), errors) ? 0 : 1);
})();
