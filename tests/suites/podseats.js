// Pod seats: in a 3 or 4 player Commander game the owner can choose the deck for each extra seat (default: random every game).
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const BODY = async function () {
    const out = [];
    const ok = (label, cond, detail) => out.push([label, !!cond, detail]);
    ensureProfile(); setMode('sandbox', { quiet: true });
    const mk = (name, format) => ({ name, format, cards: { 'x': 1 }, commander: null });
    profile.decks = [mk('Cmd A', 'commander'), mk('Cmd B', 'commander')];
    showView('play'); PLAYSEL.type = 'commander'; $('playDeck').value = '0';
    podSeatPick = [];
    podSize = 2; renderPlayView(); await new Promise(r => setTimeout(r, 400));
    const seats = () => [...document.querySelectorAll('.seat-btn strong')].map(e => e.textContent);
    ok('a duel has one opponent seat', seats().length === 1);
    setPodSize(3); await new Promise(r => setTimeout(r, 400));
    ok('3 players: seats 2 and 3, both random', seats().length === 2 && seats().every(x => /Random/.test(x)), seats());
    setPodSize(4); await new Promise(r => setTimeout(r, 400));
    ok('4 players: seats 2, 3 and 4', seats().length === 3, seats());
    document.querySelectorAll('.seat-btn')[1].click(); await new Promise(r => setTimeout(r, 500));
    ok('a seat 3 button opens the chooser with the verified decks and yours', DCH && DCH.items.some(x => x.value === 'v|' + VERIFIED_DECKS[0].key) && DCH.items.some(x => x.name === 'Cmd B'), DCH && DCH.items.length);
    dchPickValue(DCH.items.find(x => x.value === 'v|' + VERIFIED_DECKS[0].key)); await new Promise(r => setTimeout(r, 300));
    ok('choosing a deck is remembered and shown', podSeatPick[0] === 'v|' + VERIFIED_DECKS[0].key && store.get('podSeatPick', [])[0] === podSeatPick[0] && seats()[1] === VERIFIED_DECKS[0].name, [podSeatPick, seats()]);
    chooseSeatDeck(2); await new Promise(r => setTimeout(r, 400));
    dchPickValue(DCH.items.find(x => x.value === 'v|' + VERIFIED_DECKS[1].key)); await new Promise(r => setTimeout(r, 300));
    ok('choosing a deck for seat 2 sets the opponent', chosenOpponent && chosenOpponent.type === 'verified' && chosenOpponent.key === VERIFIED_DECKS[1].key && seats()[0] === VERIFIED_DECKS[1].name, seats());
    chooseSeatDeck(4); await new Promise(r => setTimeout(r, 400));
    dchPickValue({ value: 'c|atraxa-praetors-voice|Atraxa, Praetors\' Voice', name: 'Atraxa, Praetors\' Voice' }); await new Promise(r => setTimeout(r, 300));
    ok('a typed commander works for any seat', podSeatPick[1] === 'c|atraxa-praetors-voice|Atraxa, Praetors\' Voice' && /Atraxa/.test(seats()[2]), [podSeatPick, seats()]);
    const real = window.buildCommanderDeck; let asked = null; window.buildCommanderDeck = async slug => { asked = slug; return { format: 'commander', entries: [] }; };
    await podPickDeck(podSeatPick[1], 1); window.buildCommanderDeck = real;
    ok('the game builds that seat from the commander', asked === 'atraxa-praetors-voice', asked);
    podSeatPick = []; store.set('podSeatPick', []);
    ok('no sideways scroll at this width', document.documentElement.scrollWidth - document.documentElement.clientWidth <= 0);
    return out;
};

async function main() {
    const dir = path.join(ROOT, 'tests', '.cache', 'podseats');
    fs.rmSync(dir, { recursive: true, force: true });
    const h = await launch({ profileDir: dir });
    const { page, errors } = await openTestPage(h.ctx, h.server);
    await installHelpers(page);
    await page.setViewportSize({ width: 412, height: 915 });
    const raw = await page.evaluate(`(${BODY.toString()})()`);
    const results = formatChecks(raw);
    const shots = path.join(ROOT, 'tests', '.out'); fs.mkdirSync(shots, { recursive: true });
    await page.screenshot({ path: path.join(shots, 'podseats.png'), fullPage: true });
    const good = printResults('podseats', results, errors);
    writeOut('podseats', { results, errors });
    await h.close();
    process.exit(good ? 0 : 1);
}
main().catch(e => { console.error(e); process.exit(2); });
