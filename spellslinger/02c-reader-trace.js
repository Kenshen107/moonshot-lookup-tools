// Spellslinger Duels - reader trace (2026-12-07). Answers "which rule read this card line, and why didn't any rule read that one?".
// It does nothing until readerTrace() is called (tests / the console): then it wraps every sentence rule (EFFECTS), trigger rule
// (TRIGGERS), whole-line reader (CL) and the token reader once, so each match is written to READER_TRACE.log. The wrappers return
// exactly what the originals return, so a traced card reads the same as an untraced one.
// Use:  readerTrace(card)  ->  { name, lines, events: [{ kind, pack, re, sentence }], unhandled: [{ line, near: [...] }], support }
//       node tests/card_status.js --trace "Card name"
const READER_TRACE = { on: false, installed: false, log: [], names: new Map() };

function readerTraceInstall() {
    if (READER_TRACE.installed) return;
    READER_TRACE.installed = true;
    // which pack does each rule belong to? The pack arrays hold the same [re, fn] pairs the tables were built from.
    for (const [pn, pack] of Object.entries(RULE_PACKS)) for (const kind of ['effects', 'triggers']) for (const e of (pack[kind] || [])) READER_TRACE.names.set(e, pn);
    const wrapPairs = (table, kind) => table.forEach(entry => {
        const orig = entry[1], pack = READER_TRACE.names.get(entry) || 'core';
        entry[1] = function (m) {
            const r = orig.apply(this, arguments);
            if (r && READER_TRACE.on) READER_TRACE.log.push({ kind, pack, re: entry[0].source, sentence: m && m.input });
            return r;
        };
    });
    wrapPairs(EFFECTS, 'effect');
    wrapPairs(TRIGGERS, 'trigger');
    CL.forEach(entry => {
        const orig = entry[1];
        entry[1] = function (R, m, ctx) {
            const r = orig.apply(this, arguments);
            if (r !== false && READER_TRACE.on) READER_TRACE.log.push({ kind: 'line', pack: 'cl', re: entry[0].source, sentence: m && m.input });
            return r;
        };
    });
    const tokenOrig = tokenReadSentence;
    tokenReadSentence = function (p) {
        const r = tokenOrig.apply(this, arguments);
        if (r && READER_TRACE.on) READER_TRACE.log.push({ kind: 'tokenReader', pack: '02b', re: '(built by pieces)', sentence: p });
        return r;
    };
}

// The rules whose own words overlap a sentence the most - a hint for where a missing wording belongs.
function readerNearest(sentence, k) {
    const words = s => new Set((s.toLowerCase().match(/[a-z]{3,}/g) || []).filter(w => !/^(the|and|you|your|target|that|this|with|from|each|may)$/.test(w)));
    const sw = words(sentence), out = [];
    const consider = (re, kind, pack) => {
        const rw = words(re.source.replace(/\\[a-zA-Z]/g, ' '));
        if (rw.size < 2) return;
        let inter = 0; rw.forEach(w => { if (sw.has(w)) inter++; });
        if (!inter) return;
        out.push({ score: inter / (rw.size + sw.size - inter), kind, pack, re: re.source.slice(0, 140) });
    };
    for (const e of EFFECTS) consider(e[0], 'effect', READER_TRACE.names.get(e) || 'core');
    for (const e of TRIGGERS) consider(e[0], 'trigger', READER_TRACE.names.get(e) || 'core');
    for (const e of CL) consider(e[0], 'line', 'cl');
    return out.sort((a, b) => b.score - a.score).slice(0, k || 3);
}

function readerTrace(card) {
    readerTraceInstall();
    delete card._r;
    READER_TRACE.log = []; READER_TRACE.on = true;
    let R;
    try { R = rulesFor(card); } finally { READER_TRACE.on = false; }
    const log = READER_TRACE.log;
    delete card._r; // leave no traced copy behind
    return {
        name: card.name, support: R.support, why: R.why || '',
        lines: (card.text || '').replace(/\([^)]*\)/g, '').split('\n').map(s => s.trim()).filter(Boolean),
        events: log,
        unhandled: (R.unhandled || []).map(line => ({ line, near: readerNearest(line, 3) }))
    };
}
