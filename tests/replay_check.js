// Replay check (2026-12-09): can a game be rebuilt from its seed? Resuming a paused game, rejoining a live one, replay links and bug-report replays
// all depend on it. Every game is played TWICE in the offline lab with the same game seed (GAME_RNG, used by every rule through grand/rand/shuffle)
// but a different Math.random. The two must match at the start of every turn. If they don't, a rule still draws from Math.random (or from the clock),
// and the report lists the first turn that differs and the game files that called Math.random during play.
// Usage: node tests/replay_check.js [--n 40] [--seed 1] [--kind mix|modern|commander|ascent] [--players 2|4] [--themes tagged] [--conc 3] [--timeout 20000]
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, ROOT } = require('./lib/harness');
const { openLab } = require('./lab');

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true); };
const N = Number(arg('n', 40)), SEED = Number(arg('seed', 1)), KIND = arg('kind', 'mix'), PLAYERS = Number(arg('players', 2)), CONC = Number(arg('conc', 3)), TMO = Number(arg('timeout', 20000)), THEMES = arg('themes', null);

async function main() {
    const h = await launch({ profileDir: path.join(ROOT, 'tests', '.cache', 'replay' + (process.env.TEST_PROFILE || '')) });
    const pages = await Promise.all(Array.from({ length: CONC }, () => openLab(h)));
    const seeds = Array.from({ length: N }, (_, i) => SEED + i), results = [];
    const play = (page, seed, split) => page.evaluate(([s, k, pl, tmo, sp, th]) => LAB.play({ seed: s, kind: k, players: pl, timeout: tmo, split: sp, themes: th, stats: false, maxTurns: 150 }), [seed, KIND, PLAYERS, TMO, split, THEMES]);
    let next = 0;
    await Promise.all(pages.map(async ({ page }) => {
        while (next < seeds.length) {
            const seed = seeds[next++];
            const a = await play(page, seed, 1), b = await play(page, seed, 2);
            const at = (a.trace || []).findIndex((x, i) => x !== (b.trace || [])[i]);
            const same = at === -1 && (a.trace || []).length === (b.trace || []).length && a.winner === b.winner;
            results.push({ seed, same, at, a: at >= 0 ? a.trace[at] : null, b: at >= 0 ? (b.trace || [])[at] : null, turns: [a.turns, b.turns], winner: [a.winner, b.winner], hang: a.hang || b.hang, error: a.error || b.error, leaks: [...(a.leaks || []), ...(b.leaks || [])], calls: (a.mathCalls || 0) + (b.mathCalls || 0), who: [a.a, a.b] });
            process.stdout.write(same ? '.' : 'x');
        }
    }));
    process.stdout.write('\n');
    results.sort((x, y) => x.seed - y.seed);
    const diff = results.filter(r => !r.same), broken = results.filter(r => r.hang || r.error);
    const sites = {};
    results.forEach(r => r.leaks.forEach(([s, n]) => { sites[s] = (sites[s] || 0) + n; }));
    const leakFiles = {};
    Object.entries(sites).forEach(([s, n]) => { const f = (s.split(' < ')[0].match(/([\w.-]+\.js):\d+/) || [])[1] || '?'; leakFiles[f] = (leakFiles[f] || 0) + n; });
    console.log(`Replay check: ${N} games (${KIND}, ${PLAYERS} players), each played twice with the same game seed and a different Math.random.`);
    console.log(`  Matched turn by turn: ${N - diff.length} of ${N}${broken.length ? `   (hung or errored: ${broken.length})` : ''}`);
    diff.slice(0, 8).forEach(r => console.log(`  seed ${r.seed}: first differs at ${r.at === -1 ? 'the end' : 'turn entry ' + r.at}  (${r.who.join(' vs ')})\n     A ${String(r.a).slice(0, 220)}\n     B ${String(r.b).slice(0, 220)}`));
    const top = Object.entries(sites).sort((x, y) => y[1] - x[1]).slice(0, 20);
    if (top.length) { console.log('  Math.random called during play (first 3,000 calls a game), by call site:'); top.forEach(([s, n]) => console.log(`    ${String(n).padStart(6)}  ${s}`)); console.log('  By file:', Object.entries(leakFiles).sort((x, y) => y[1] - x[1]).map(([f, n]) => `${f} ${n}`).join(', ')); }
    else console.log('  Math.random was not called during play.');
    fs.mkdirSync(path.join(ROOT, 'tests', '.out'), { recursive: true });
    fs.writeFileSync(path.join(ROOT, 'tests', '.out', 'replay_check.json'), JSON.stringify({ results, sites }, null, 1));
    await h.close();
    process.exitCode = diff.length || broken.length ? 1 : 0;
}
main().catch(e => { console.error(e); process.exit(2); });
