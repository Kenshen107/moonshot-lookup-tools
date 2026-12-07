// Which card-reader rules overlap? (2026-12-07)  node tests/rule_conflicts.js [--json]
// Reads every card in tests/data/cards_all.json with the reader trace on, collects each sentence a sentence rule (EFFECTS) or
// trigger rule (TRIGGERS) read, then asks EVERY rule of that table about the same sentence. First match wins in the game, so:
//   shadowed-different : an earlier rule won, a later one also matches and would build something different (the later one may be dead)
//   shadowed-same      : an earlier rule won, a later one matches and builds the same thing (a harmless duplicate)
//   duplicate-regex    : the same regex source appears more than once in a table
//   never-won          : a rule that won no sentence on any card (not necessarily dead: some serve cards outside the file)
// Writes tests/.out/rule_conflicts.json and tests/rule_conflicts_known.json (the accepted shadowed-different pairs the gate suite compares against). Exit code is 0: this is a report, not a gate (tests/suites/ruleexamples.js is the gate).
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, ROOT } = require('./lib/harness');
const BODY = async function () {
    readerTraceInstall();
    const cards = await (await fetch('/tests/data/cards_all.json')).json();
    const seen = new Map(); // kind|sentence -> winner info
    READER_TRACE.on = true;
    for (const c of cards) {
        const card = slimCard(c);
        READER_TRACE.log = [];
        try { rulesFor(card); } catch (e) { /* a broken card shows up elsewhere */ }
        for (const ev of READER_TRACE.log) if ((ev.kind === 'effect' || ev.kind === 'trigger') && ev.sentence) {
            const k = ev.kind + '|' + ev.sentence;
            if (!seen.has(k)) seen.set(k, { kind: ev.kind, sentence: ev.sentence, re: ev.re, pack: ev.pack, n: 0, card: card.name });
            seen.get(k).n++;
        }
    }
    READER_TRACE.on = false;
    const tables = { effect: EFFECTS, trigger: TRIGGERS };
    const idx = (table, re) => table.findIndex(e => e[0].source === re);
    const won = { effect: new Map(), trigger: new Map() };
    const shadow = [];
    const safe = f => { try { return JSON.stringify(f()); } catch (e) { return 'ERR'; } };
    for (const s of seen.values()) {
        const table = tables[s.kind];
        won[s.kind].set(s.re, (won[s.kind].get(s.re) || 0) + s.n);
        const wi = idx(table, s.re);
        for (let i = wi + 1; i < table.length; i++) {
            const [re, make] = table[i];
            if (re.source === s.re) continue;
            const m = s.sentence.match(re) || s.sentence.toLowerCase().match(re);
            if (!m) continue;
            const mine = safe(() => make(m));
            if (mine === 'null' || mine === 'undefined' || mine === 'false') continue; // would have declined anyway
            const wm = s.sentence.match(table[wi][0]) || s.sentence.toLowerCase().match(table[wi][0]);
            const theirs = wm ? safe(() => table[wi][1](wm)) : '?';
            shadow.push({ kind: s.kind, sentence: s.sentence.slice(0, 160), card: s.card, winner: { re: s.re.slice(0, 120), pack: s.pack }, loser: { re: re.source.slice(0, 120), pack: READER_TRACE.names.get(table[i]) || 'core' }, same: mine === theirs });
        }
    }
    const dup = {};
    for (const [kind, table] of Object.entries(tables)) {
        const c = {};
        table.forEach(e => { c[e[0].source] = (c[e[0].source] || 0) + 1; });
        dup[kind] = Object.entries(c).filter(([, n]) => n > 1).map(([re, n]) => ({ re: re.slice(0, 120), n }));
    }
    const never = {};
    for (const [kind, table] of Object.entries(tables)) never[kind] = table.filter(e => !won[kind].has(e[0].source)).length;
    return { sentences: seen.size, rules: { effect: EFFECTS.length, trigger: TRIGGERS.length }, shadow, dup, never };
};
// How specific is a rule? Its literal characters (regex syntax, groups and wildcards removed). A rule that wins although a
// longer, more specific rule also matches is a likely ordering mistake (first match wins in the game).
const literalLen = src => src.replace(/\(\?:?[^()]*\)|\[[^\]]*\]|\\[a-zA-Z]|[\^$.*+?(){}|\\]/g, '').length;
const pairKey = x => x.winner.re + '  >>  ' + x.loser.re;
module.exports = { BODY, pairKey };
if (require.main === module) (async () => {
    const h = await launch();
    const { page } = await openTestPage(h.ctx, h.server);
    await installHelpers(page);
    const r = await page.evaluate(`(${BODY.toString()})()`);
    await h.close();
    const diff = r.shadow.filter(x => !x.same), same = r.shadow.filter(x => x.same);
    const group = list => { const m = new Map(); list.forEach(x => { const k = pairKey(x); (m.get(k) || m.set(k, { ...x, count: 0 }).get(k)).count++; }); return [...m.values()].sort((a, b) => b.count - a.count); };
    const gd = group(diff), gs = group(same);
    fs.mkdirSync(path.join(ROOT, 'tests/.out'), { recursive: true });
    fs.writeFileSync(path.join(ROOT, 'tests/rule_conflicts_known.json'), JSON.stringify(gd.map(pairKey).sort(), null, 1));
    fs.writeFileSync(path.join(ROOT, 'tests/.out/rule_conflicts.json'), JSON.stringify({ ...r, shadow: undefined, shadowedDifferent: gd, likelyOrderingMistakes: gd.filter(x => literalLen(x.loser.re) > literalLen(x.winner.re) + 8), shadowedSame: gs }, null, 1));
    console.log(`Sentences read: ${r.sentences}. Rules: ${r.rules.effect} sentence, ${r.rules.trigger} trigger.`);
    console.log(`Rules that won no sentence on any card: ${r.never.effect} sentence, ${r.never.trigger} trigger (not necessarily dead).`);
    console.log(`Duplicate regexes: ${r.dup.effect.length} sentence, ${r.dup.trigger.length} trigger.`);
    console.log(`Shadowed, builds something DIFFERENT: ${gd.length} rule pairs. Shadowed, same result: ${gs.length} rule pairs.`);
    gd.slice(0, 15).forEach(x => console.log(`  [${x.kind}] ${x.winner.pack} /${x.winner.re.slice(0, 70)}/  beats  ${x.loser.pack} /${x.loser.re.slice(0, 70)}/  (${x.count}x, e.g. "${x.sentence.slice(0, 70)}")`));
    const inv = gd.filter(x => literalLen(x.loser.re) > literalLen(x.winner.re) + 8);
    console.log(`Likely ordering mistakes (the winner is much less specific than the rule it shadows): ${inv.length} of ${gd.length}`);
    inv.slice(0, 10).forEach(x => console.log(`  [${x.kind}] /${x.winner.re.slice(0, 80)}/ (${x.winner.pack}) wins over the more specific /${x.loser.re.slice(0, 80)}/ (${x.loser.pack}), ${x.count}x`));
    console.log('Full list: tests/.out/rule_conflicts.json');
})();
