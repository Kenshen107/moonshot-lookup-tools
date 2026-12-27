// Play every Automated card once on a full board and look for trouble (2026-12-25).
//   node tests/play_pool.js [--shards 4] [--only instant,sorcery] [--limit N] [--grep "text"] [--person]
// With --person seat 0 is a person whose prompts are answered at once (the pickers and questions only people see).
// Every card is cast by the computer from its hand on a prepared four-type board (creatures, an artifact, an enchantment, a planeswalker and lands on both sides, cards in every
// graveyard), everything it puts on the stack is resolved, and each of its activated abilities is used once. The report lists
//   errors   - a rule that threw
//   broken   - a card in two zones, a number that isn't one
//   nothing  - an instant or sorcery that resolved and changed nothing at all (the best sign of a card that "works" only on paper; some are fine: a Fog, a counterspell with no spell)
// Writes tests/.out/play_pool.json. About a minute with 4 shards.
'use strict';
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { launch, openTestPage, installHelpers, ROOT } = require('./lib/harness');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const OUT = path.join(ROOT, 'tests', '.out');

async function shard(i, n) {
    const h = await launch({ profileDir: undefined });
    const { page } = await openTestPage(h.ctx, h.server);
    await installHelpers(page);
    page.setDefaultTimeout(0);
    const res = await page.evaluate(async ({ i, n, only, limit, grep, person, seal }) => {
        const raw = await (await fetch('/tests/data/cards_all.json')).json(), by = new Map();
        raw.forEach(c => { if (!by.has(c.name)) by.set(c.name, c); });
        const pick = x => { const s = slimCard(by.get(x)); CARDS.set(s.id, s); return s; };
        const cmd = pick('Tyrox, Saurid Tyrant'), basics = ['Plains', 'Island', 'Swamp', 'Mountain', 'Forest'].map(pick);
        const board = ['Hill Giant', 'Serra Angel', 'Grizzly Bears', 'Llanowar Elves', 'Ornithopter', 'Sol Ring', 'Propaganda', 'Jace Beleren', 'Bonesplitter'].map(pick);
        const grave = ['Grizzly Bears', 'Lightning Bolt', 'Divination', 'Sol Ring', 'Pacifism', 'Forest'].map(pick), extra = ['Shock', 'Hill Giant', 'Island', 'Divination', 'Darksteel Ingot'].map(pick);
        const mk = () => ({ name: 'Test', format: 'commander', commander: cmd, entries: [{ card: basics[3], n: 99 }], source: 'test' });
        await newGame(mk(), mk()); renderGame = () => {}; const sl = window.setTimeout, P0 = G.players.map(P => new Set(Object.keys(P))), G0 = new Set(Object.keys(G));
        log = t => { LOG.push(t); }; const LOG = [];
        // --person: seat 0 is a person. Every prompt is answered at once, so the code only a person reaches (pickers, questions, targets) runs too; a prompt nobody answers shows up as a timeout.
        if (person) {
            AUTOPLAY = false; manaMode = 'auto'; let q = 0;
            window.setTimeout = (f, ms, ...a) => sl(f, ms > 5 ? 0 : ms, ...a); actDrain = async () => {}; toast = () => {}; botThink = async () => {}; if (typeof handTo === 'function') handTo = async () => {};
            pickCard = async (P, list) => { const l = (list || []).filter(Boolean); return l.length ? l[q++ % 2 ? l.length - 1 : 0] : null; };
            askYes = async () => true; askNumber = async (P, m, lo, hi, d) => Math.max(lo || 0, Math.min(Number.isFinite(hi) ? hi : 3, 3)); askMode = async () => 0; pickWord = async (P, m, opts) => opts[0]; askName = async () => 'Hill Giant';
            pickPlayers = async (P, m, list) => (list || []).slice(-1); pickScry = async (P, cards) => (cards || []).map((x, k) => k % 2 === 0);
            pickDiscardMany = async (P, k) => P.hand.slice(0, k); if (typeof chooseAttackTargets === 'function') chooseAttackTargets = async () => null;
            const pm = pickModes; pickModes = async (P, R, modes, src) => { if (P.isAI) return pm(P, R, modes, src); const rg = typeof modeRange === 'function' ? modeRange(P, R, src) : { min: 1, max: 1 }, ok = modes.map((m, k) => k).filter(k => (modes[k] || []).every(e => !needsTarget(e) || validTargets(P, e, src).length)); const take = ok.slice(0, Math.max(1, Math.min(rg.max || 1, 2))); return take.length ? (rg.max > 1 ? take : take[0]) : null; };
            const ct = chooseTarget; chooseTarget = (P, e, src, c, ex = []) => { if (P.isAI) return ct(P, e, src, c, ex); const v = validTargets(P, e, src).filter(x => !ex.some(y => sameTarget(x, y))); return Promise.resolve(v.length ? aiPickTarget(P, e, src, v) || v[q++ % v.length] : null); };
            setInterval(() => { const m = G && G.mode; if (m && m.resolve && ['respond', 'target'].includes(m.type)) { G.mode = null; m.resolve(false); }
                const host = document.querySelector('#modalHost'); if (!host || !host.firstElementChild) return; // any other panel: press its first real button
                const bs = [...host.querySelectorAll('button')].filter(b => !b.disabled && !/^(cancel|✕|×|−|\+|min|max)$/i.test(b.innerText.trim())); const b = bs.find(x => x.classList.contains('primary')) || bs[0]; if (b) b.click(); }, 2);
        }
        // --seal: Ground Seal is on the table. Cards whose text targets a card in a graveyard are played, and any graveyard card they
        // offer in a picker or move out of a graveyard is listed (a "leak"; some are fine: a cost, or a part that isn't targeted).
        const sealCard = seal ? pick('Ground Seal') : null, moreGy = seal ? ['Raging Goblin', 'Walking Corpse', 'Bonesplitter', 'Pacifism', 'Jace Beleren', 'Shivan Dragon', 'Lightning Bolt', 'Divination', 'Mountain', 'Sol Ring'].map(pick) : [];
        const SEAL_RX = /[Tt]argets?\b[^.\n]{0,80}?\bcards?\b[^.\n]{0,60}?\b(from|in)\b[^.\n]{0,30}?graveyards?/;
        const leak = []; let cur = null, self = null;
        if (seal) {
            const inGy = c => !!c && G.players.some(P => P.gy.includes(c));
            const pc = pickCard; pickCard = async (P, list, ...a) => { const l = (list || []).filter(x => x !== self && inGy(x)); if (cur && l.length) leak.push([cur, 'offers ' + l[0].card.name + ': ' + String(a[0]).slice(0, 80)]); return pc(P, list, ...a); };
            const pl = pull; pull = (list, x) => { if (cur && x && x !== self && G.players.some(P => P.gy === list) && list.includes(x)) leak.push([cur, 'moves ' + x.card.name + ' | ' + String(new Error().stack).split('\n').slice(2, 6).join(' ').replace(/http:\/\/spellslinger\.test\/spellslinger\/|\?v=\w+/g, '')]); return pl(list, x); };
        }
        const setup = () => {
            T.clear(); G.turn = (G.turn || 1) + 8; G.active = 0; G.phase = 'main1'; G.busy = false; G.firstTurn = false; G.priority = null; G.over = false; G.delayed = []; G.monarch = undefined; G.trigCount = 0; G.extra = null; LOG.length = 0;
            Object.keys(G).forEach(k => { if (!G0.has(k)) delete G[k]; }); G.castsBy = undefined;
            G.players.forEach((P, pi) => { Object.keys(P).forEach(k => { if (!P0[pi].has(k)) delete P[k]; }); });
            G.players.forEach(P => {
                P.life = 30; P.isAI = !(person && P.i === 0); P.poison = 0; P.energy = 0; P.landPlayed = false; P.library.length = 0; P.command.length = 0; P.out = false; P.emblems = [];
                P.pool = [];
                for (let k = 0; k < 6; k++) [...extra, basics[k % 5]].forEach(c => P.library.push(makeObj(c, P.i)));
                board.forEach(c => { const o = makeObj(c, P.i); o.sick = false; P.bf.push(o); if (c.name === 'Jace Beleren') o.ctr.loyalty = 5; });
                basics.forEach(c => { for (let k = 0; k < 3; k++) { const o = makeObj(c, P.i); P.bf.push(o); } });
                if (seal) { moreGy.forEach(c => P.gy.push(makeObj(c, P.i))); if (P.i === 1) P.bf.push(makeObj(sealCard, 1)); }
                grave.forEach(c => P.gy.push(makeObj(c, P.i))); extra.slice(0, 3).forEach(c => P.hand.push(makeObj(c, P.i)));
            });
            G.trigQ = []; sba();
        };
        const sig = skip => JSON.stringify(G.players.map(P => [P.life, P.poison, P.energy, P.speed, P.landN, P.extraLandN, P.hand.map(o => o.uid), P.library.length, P.library.slice(-4).map(o => o.uid), P.gy.filter(o => o !== skip).map(o => o.uid), P.exile.filter(o => o !== skip).map(o => o.uid),
            P.bf.map(o => [o.uid, o.owner, o.tapped, o.counters, o.dmg, o.ctr, o.tp, o.tq, o.tkw, o.attachedTo, o.card.name, o.skipUntap, isCreature(o) ? [pow(o), tou(o)] : 0]), P.pool])) + JSON.stringify([G.monarch, G.extra, G.extraCombat, (G.delayed || []).length, G.stack.length, G.noCombatDmg, G.fog]);
        const flags = () => JSON.stringify(G.players.map(P => Object.keys(P).filter(k => typeof P[k] === 'number' || typeof P[k] === 'boolean').map(k => k + P[k]))) + Object.keys(G).filter(k => /number|boolean/.test(typeof G[k])).map(k => k + G[k]).join();
        const settleAll = async () => { for (let k = 0; k < 40 && (G.stack.length || (G.trigQ || []).length) && !G.over; k++) { await settle(); if (G.stack.length) await resolveTop(); } sba(); };
        const timed = p => Promise.race([p, new Promise((_, r) => sl(() => r(new Error('timed out (4 s)')), 4000))]);
        const bad = () => { const seen = new Map(); let msg = ''; G.players.forEach(P => { ['bf', 'hand', 'gy', 'exile', 'library', 'command'].forEach(z => P[z].forEach(o => { if (!o) { msg = msg || 'an empty slot in ' + z; return; } if (seen.has(o.uid)) msg = msg || o.card.name + ' in two zones (' + seen.get(o.uid) + ', ' + z + ')'; seen.set(o.uid, z); })); if (!Number.isFinite(P.life)) msg = msg || 'life is ' + P.life; P.bf.forEach(o => { if (isCreature(o) && !(Number.isFinite(pow(o)) && Number.isFinite(tou(o)))) msg = msg || o.card.name + ' has power/toughness ' + pow(o) + '/' + tou(o); if (!Number.isFinite(o.counters)) msg = msg || o.card.name + ' has ' + o.counters + ' counters'; }); }); return msg; };
        const out = { played: 0, acts: 0, errors: [], broken: [], nothing: [], leak };
        const names = [...by.keys()].filter((x, k) => k % n === i); let done = 0;
        for (const nm of names) {
            const c = by.get(nm); if (grep && !(nm + ' ' + (c.oracle_text || '')).toLowerCase().includes(grep.toLowerCase())) continue;
            if (seal && !SEAL_RX.test(c.oracle_text || '')) continue;
            const s = slimCard(c); let R; try { R = rulesFor(s); } catch (e) { out.errors.push([nm, 'reading', String(e && e.stack || e).slice(0, 300)]); continue; }
            if (R.support !== 'full' || (only && !only.includes(R.kind)) || /\b(Plane|Phenomenon|Scheme|Vanguard|Conspiracy|Dungeon|Emblem|Card)\b/.test(s.type)) continue;
            if (limit && done >= limit) break; done++;
            const rk = c.edhrec_rank || 1e6;
            try {
                CARDS.set(s.id, s); cur = null; setup(); const P = G.players[0], o = makeObj(s, 0); cur = nm; self = o;
                if (R.kind === 'instant' || R.kind === 'sorcery') {
                    P.hand.push(o); if (R.modes) { let bi = 0, bs = -1e9; for (let k = 0; k < R.modes.length; k++) { o.mode = k; const te = firstTargetEffect(o), t = te ? aiPickTarget(P, te, o) : null; if (te && !t) continue; const v = aiScore(P, o, t); if (v > bs) { bs = v; bi = k; } } o.mode = bi; }
                    o.xVal = 3; o._free = true; const te = firstTargetEffect(o); let t = null;
                    if (te) { const v = validTargets(P, te, o); t = aiPickTarget(P, te, o, v) || v[0] || null; }
                    if (!te || t) {
                        const a0 = sig(o), f0 = flags(); G.players.forEach(X => { X.hand = X.hand; });
                        await timed((async () => { if (person) { o._free = false; delete o.xVal; } if (person && canCastNow(P, o)) await humanCast(o.uid); else { o.xVal = 3; await castSpell(P, o, t); } await settleAll(); })()); out.played++;
                        const a1 = sig(o); if (a0 === a1 && f0.replace(/lastCast\w*\d*/g, '') !== undefined) out.nothing.push([rk, nm, LOG.slice(-3).join(' / ').slice(0, 220), (c.oracle_text || '').replace(/\n/g, ' / ').slice(0, 260)]);
                    } else out.nothing.push([rk, nm, 'no target on the board', (c.oracle_text || '').replace(/\n/g, ' / ').slice(0, 260)]);
                } else {
                    await timed((async () => { if (person && R.kind !== 'land') { P.hand.push(o); if (canCastNow(P, o)) await humanCast(o.uid); if (!onBf(o.uid) && P.hand.includes(o)) { pull(P.hand, o); o.xVal = 3; putOntoBattlefield(P, o); } } else { o.xVal = 3; putOntoBattlefield(P, o); } o.sick = false; await settleAll(); })()); out.played++;
                    if (onBf(o.uid)) for (const a of actsOf(o).slice(0, 6)) { if (G.over || !onBf(o.uid)) break; o.tapped = false; P.bf.forEach(x => { if (/\bLand\b/.test(x.card.type)) x.tapped = false; }); if (!canActivate(P, o, a)) continue; await timed((async () => { await activate(P, o, a); await settleAll(); })()); out.acts++; }
                }
                const m = bad(); if (m) out.broken.push([rk, nm, m]);
            } catch (e) { out.errors.push([nm, rk, (person && /timed out/.test(e) ? 'waiting: ' + (document.querySelector('#modalHost') || { innerText: '' }).innerText.replace(/\s+/g, ' ').slice(0, 90) + ' ' + ((G.mode && G.mode.type) || '') + ' | ' : '') + String(e && e.stack || e).split('\n').slice(0, 3).join(' | ').slice(0, 320)]); G.stack.length = 0; G.over = false; G.stackRunning = false; G.mode = null; try { closeModal(); } catch (e2) { /* no panel */ } }
        }
        return out;
    }, { i, n, only: arg('only', '') ? arg('only', '').split(',') : null, limit: +arg('limit', 0), grep: arg('grep', ''), person: process.argv.includes('--person'), seal: process.argv.includes('--seal') });
    fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, `play_pool.${i}.json`), JSON.stringify(res));
    await h.close();
}
(async () => {
    const one = arg('shard', null), n = +arg('shards', 4);
    if (one !== null) { await shard(+one, n); process.exit(0); }
    const codes = await Promise.all(Array.from({ length: n }, (_, i) => new Promise(r => { const p = spawn(process.execPath, [__filename, ...process.argv.slice(2), '--shard', String(i), '--shards', String(n)], { stdio: 'inherit', env: { ...process.env, TEST_PROFILE: `pool${i}` } }); p.on('exit', r); })));
    const all = { played: 0, acts: 0, errors: [], broken: [], nothing: [], leak: [] };
    for (let i = 0; i < n; i++) { const f = path.join(OUT, `play_pool.${i}.json`); if (codes[i] || !fs.existsSync(f)) { console.log(`shard ${i} did not finish (exit ${codes[i]})`); continue; } const r = JSON.parse(fs.readFileSync(f)); fs.unlinkSync(f); all.played += r.played; all.acts += r.acts; ['errors', 'broken', 'nothing', 'leak'].forEach(k => all[k].push(...r[k])); }
    all.nothing.sort((a, b) => a[0] - b[0]);
    fs.writeFileSync(path.join(OUT, 'play_pool.json'), JSON.stringify(all, null, 1));
    console.log(`played ${all.played} cards, used ${all.acts} abilities: ${all.errors.length} errors, ${all.broken.length} broken states, ${all.nothing.length} spells that changed nothing`);
    // the same error from many cards is one line
    const group = (l, key) => { const g = new Map(); l.forEach(x => { const k = key(x); if (!g.has(k)) g.set(k, []); g.get(k).push(x); }); return [...g.entries()].sort((a, b) => b[1].length - a[1].length); };
    const short = s => String(s).replace(/http:\/\/spellslinger\.test\/spellslinger\//g, '').replace(/\?v=\w+/g, '');
    group(all.errors, x => short(x[2])).slice(0, 40).forEach(([k, l]) => console.log(`  error  x${l.length}  ${l.slice(0, 4).map(x => x[0]).join('; ')}  ${k}`));
    group(all.broken, x => x[2].replace(/^.*?(in two zones|has|is|an empty)/, '$1')).slice(0, 30).forEach(([k, l]) => console.log(`  broken x${l.length}  ${l.slice(0, 4).map(x => x[1]).join('; ')}  ${l[0][2]}`));
    if (all.leak.length) { const g = group(all.leak, x => x[0]); console.log(`with Ground Seal out, ${g.length} cards still offered or moved a graveyard card (tests/.out/play_pool.json)`); g.slice(0, 80).forEach(([k, l]) => console.log(`  leak  ${k}: ${l[0][1].slice(0, 200)}`)); }
    process.exit(codes.some(Boolean) ? 1 : 0);
})();
