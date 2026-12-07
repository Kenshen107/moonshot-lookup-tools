// Spellslinger Duels - composed readers (2026-12-07, step 4 of the reader cleanup).
// One reader built from pieces replaces a rule per wording. They sit LAST in RULE_LINE_ORDER, so a line some older, more specific
// reader already understands is never taken from it; these only catch lines nothing else read.
//   "~ enters [tapped] with <count> <kind> counter(s) on it."   <count> = a / an / one..ten / a digit, <kind> = any named counter
//   (+1/+1 and -1/-1 counters, X, "for each" and "if" wordings have their own readers and are not touched here)
const COMPOSE_NO_KIND = /^(?:\+1\/\+1|-1\/-1|loyalty|defense)$/i;
registerRules({
    name: 'compose',
    effects: [], triggers: [],
    examples: [],
    lines: [ctx => {
        const m = ctx.line.match(/^~ enters(?: (tapped))? with (an?|\w+) ([a-z][a-z-]*) counters? on it\.$/i);
        if (!m || COMPOSE_NO_KIND.test(m[3]) || /^x$/i.test(m[2])) return false;
        const n = /^an?$/i.test(m[2]) ? 1 : num(m[2]);
        if (!n) return false;
        if (m[1]) ctx.R.entersTapped = true;
        ctx.R.etbNamedN = { kind: m[3].toLowerCase(), n };
        return true;
    }]
});
