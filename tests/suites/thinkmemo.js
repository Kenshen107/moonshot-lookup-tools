// The computer remembers each creature's bonuses while it weighs attacks and blocks (spellslinger/15zz-think-memo.js). Here every remembered answer is worked out again
// during real lab games (24 two-player games and 6 four-player pods) and has to be the same.
'use strict';
const { spawnSync } = require('child_process');
const path = require('path');
const PATCH = 'window.__MEMO_CHECK={n:0,bad:0,ex:[]};{const eg=endGame;let k=0;window.endGame=function(){k++;const m=window.__MEMO_CHECK;if(m.bad||(k>=2&&!m.n))setTimeout(()=>{throw new Error("MEMO "+JSON.stringify(m).slice(0,500))},0);return eg.apply(this,arguments)}}';
let ok = 0;
for (const [label, args] of [['24 two-player games', ['--n', '24', '--kind', 'mix', '--seed', '100']], ['6 four-player pods', ['--n', '6', '--kind', 'commander', '--players', '4', '--seed', '100', '--timeout', '100000']]]) {
    const r = spawnSync('node', [path.join(__dirname, '..', 'lab.js'), ...args, '--conc', '2', ...(args.includes('--timeout') ? [] : ['--timeout', '30000']), '--patch', PATCH], { encoding: 'utf8', timeout: 800000 });
    // (the pods get longer: a long pod with every bonus worked out twice takes about five minutes, 2026-12-26)
    const out = (r.stdout || '') + (r.stderr || ''), good = /Hung \(no result in time\): 0 +Threw: 0/.test(out) && /Page errors total: 0/.test(out);
    if (good) ok++;
    console.log(`${good ? 'PASS' : 'FAIL'} ${label}: every remembered bonus is what a fresh look gives${good ? '' : '\n' + out.split('\n').filter(l => /MEMO|error|HUNG/.test(l)).join('\n').slice(0, 1500)}`);
}
console.log(`thinkmemo: ${ok}/2 passed`);
process.exit(ok === 2 ? 0 : 1);
