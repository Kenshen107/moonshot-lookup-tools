// Game modes (Phase 4): Sandbox / Campaign / Shop Simulator.
//   - coins are one balance in every mode (the Sandbox balance); shop cash and the record are per mode
//   - an old save takes its Sandbox coins once; a never-used Sandbox keeps the coins on screen
//   - each mode shows only its own tabs (desktop and phone) and a view from another mode is refused
//   - the collection and decks are shared by every mode
//   - Campaign deck-value limits per tier
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const BODY = async function () {
    const out = [];
    const ok = (label, cond, detail) => out.push([label, !!cond, detail]);
    ensureProfile();
    const shown = () => VIEWS.filter(k => !$(`tab-${k}`).classList.contains('hidden'));
    // The test buttons live in the ⚙️ Menu sheet (desktopMenuSheet, 2026-11-28) instead of the header
    const menuHasAddCoins = () => { desktopMenuSheet(); const b = [...document.querySelectorAll('#sheetHost .btn')].some(x => /Start over/.test(x.textContent)); closeSheet(); return b; };
    const money = () => ({ coins: profile.coins, usd: profile.usd, wins: profile.wins, losses: profile.losses, freePacks: profile.freePacks });

    // ---- an old save (no mode fields) keeps its money in the Shop's bucket; Sandbox starts fresh ----
    // (Campaign mode was wired out on 2026-12-11; its money is the 'main' bucket that Shop Simulator uses)
    const old = { coins: 1234, usd: 77.5, wins: 9, losses: 4, freePacks: 1, collection: { abc: 2 }, decks: [{ name: 'Old deck', format: 'casual', cards: { abc: 2 } }], packs: 3, created: '2026-10-01' };
    upgradeProfile(old);
    ok('an old save is in the main bucket', old.bucket === 'main', old.bucket);
    ok('its coins, cash, wins and losses are untouched', old.coins === 1234 && old.usd === 77.5 && old.wins === 9 && old.losses === 4);
    ok('Sandbox is parked fresh (starting cash, no record, no coins of its own)', old.stash.sandbox.coins === undefined && old.stash.sandbox.usd === SHOP_START_USD && old.stash.sandbox.wins === 0 && old.stash.sandbox.losses === 0, old.stash.sandbox);
    const used = { coins: 1134, usd: 57, wins: 1, losses: 0, freePacks: 0, bucket: 'main', stash: { sandbox: { coins: 4500, usd: 50, wins: 5, losses: 0, freePacks: 3 } } };
    upgradeProfile(used);
    ok('a save with a used Sandbox takes the Sandbox coins', used.coins === 4500 && used.coinsBeforeMerge === 1134, used);
    upgradeProfile(used); used.coins = 10; upgradeProfile(used);
    ok('and only once', used.coins === 10 && used.coinsBeforeMerge === 1134, used);
    const inSand = { coins: 800, usd: 50, wins: 0, losses: 0, freePacks: 3, bucket: 'sandbox', stash: { main: { coins: 9999, usd: 10, wins: 0, losses: 0, freePacks: 0 } } };
    upgradeProfile(inSand);
    ok('a save left in Sandbox keeps its coins', inSand.coins === 800 && inSand.coinsBeforeMerge === 9999, inSand);
    profile = old; saveProfile(); applyModeUI(true);

    // ---- switching ----
    ok('there are two modes, Sandbox and Shop Simulator', Object.keys(MODES).join() === 'sandbox,shop', Object.keys(MODES));
    setMode('sandbox', { quiet: true });
    ok('Sandbox has the same coins and no wins', profile.coins === 1234 && profile.wins === 0 && profile.losses === 0, money());
    ok('Sandbox shows Packs, Play, Precons, Draft, Welcome Decks, no Shop', JSON.stringify(shown()) === JSON.stringify(['home', 'packs', 'decks', 'play', 'precons', 'draft', 'welcome', 'rules', 'creator']), shown());
    ok('the collection and decks are shared', profile.collection.abc === 2 && profile.decks.length === 1);
    ok('the test buttons show only in Sandbox', menuHasAddCoins());
    desktopMenuSheet(); ok('there is no Add coins button', ![...document.querySelectorAll('#sheetHost .btn')].some(x => /Add coins/.test(x.textContent))); closeSheet();
    profile.coins += 4000; profile.wins = 5; profile.usd = 999; saveProfile();
    setMode('shop', { quiet: true });
    ok('Shop has the same coins, its own cash and record', profile.coins === 5234 && profile.usd === 77.5 && profile.wins === 9 && profile.losses === 4, money());
    ok('Shop shows Shop, Distributor, Decks', JSON.stringify(shown()) === JSON.stringify(['home', 'decks', 'shop', 'dist', 'rules', 'creator']), shown());
    ok('the test buttons are hidden outside Sandbox', !menuHasAddCoins());
    ok('Shop Simulator shows the cash pill', cashOn() && !$('cashPill').classList.contains('hidden'));
    profile.usd = round2(profile.usd - 20); profile.coins -= 100; saveProfile();
    setMode('sandbox', { quiet: true });
    ok('coins spent in the Shop are spent in Sandbox; the record stays', profile.coins === 5134 && profile.wins === 5 && profile.usd === 999, money());
    ok('Sandbox has no cash: the pill is hidden and cashOn() is false', !cashOn() && $('cashPill').classList.contains('hidden'));
    ok('the stash holds only the parked bucket', Object.keys(profile.stash).join() === 'main', Object.keys(profile.stash));
    setMode('shop', { quiet: true });
    ok('and the Shop\'s cash and record are unchanged by Sandbox', profile.coins === 5134 && profile.usd === 57.5 && profile.wins === 9 && profile.losses === 4, money());

    // ---- a save survives a reload in the right mode ----
    setMode('sandbox', { quiet: true }); saveProfile(); await STORAGE.flush();
    const raw = store.get(`profile:${accounts.current}`, null);
    ok('the saved profile remembers the mode and bucket', raw && raw.mode === 'sandbox' && raw.bucket === 'sandbox' && raw.coins === 5134 && raw.stash.main.coins === undefined, raw && { mode: raw.mode, bucket: raw.bucket });

    // ---- views from other modes are refused ----
    showView('home');
    showView('shop');
    ok('opening the Shop from Sandbox is refused and goes Home', $('view-shop').classList.contains('hidden') && !$('view-home').classList.contains('hidden'));
    setMode('shop', { quiet: true });
    ok('the Shop opens in Shop Simulator', modeAllows('shop'));
    ok('the phone bottom bar follows the mode', [...document.querySelectorAll('.bottom-nav [data-v]')].filter(b => !b.classList.contains('hidden')).map(b => b.dataset.v).join() === 'home,decks,shop,dist,more', [...document.querySelectorAll('.bottom-nav [data-v]')].filter(b => !b.classList.contains('hidden')).map(b => b.dataset.v));

    // ---- Campaign deck-value limits ----
    const [k, f, r] = CAMPAIGN_TIERS;
    ok('Kitchen Table: a $20 deck is fine, a $80 deck is over the limit', campaignDeckProblem(k, 20) === null && /up to \$50\.00/.test(campaignDeckProblem(k, 80) || ''), campaignDeckProblem(k, 80));
    ok('Friday Night Magic: needs $50 to $300', /\$50\.00 or more/.test(campaignDeckProblem(f, 20) || '') && campaignDeckProblem(f, 120) === null && /up to \$300\.00/.test(campaignDeckProblem(f, 500) || ''));
    ok('Regional Qualifier: $100 minimum, no maximum', /\$100\.00 or more/.test(campaignDeckProblem(r, 40) || '') && campaignDeckProblem(r, 99999) === null);
    return out;
};

async function main() {
    // Its own browser profile: this suite saves modes and money, which must not leak into the other suites' profile
    const dir = path.join(ROOT, 'tests', '.cache', 'modes');
    fs.rmSync(dir, { recursive: true, force: true });
    const h = await launch({ profileDir: dir });
    const { page, errors } = await openTestPage(h.ctx, h.server);
    await installHelpers(page);
    const raw = await page.evaluate(`(${BODY.toString()})()`);
    const results = formatChecks(raw);
    const good = printResults('modes', results, errors);
    writeOut('modes', { results, errors });
    await h.close();
    process.exit(good ? 0 : 1);
}
main().catch(e => { console.error(e); process.exit(2); });
