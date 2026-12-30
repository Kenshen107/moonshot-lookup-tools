// =====================================================================
// Playstyles (2026-10-14, owner's request: "develop playstyles and assign those to bot opponents that may be playing decks that mimic
// that play style"). A style is a small table of numbers the AI reads (how eagerly it attacks and blocks, which cards it likes to cast,
// who it attacks in a pod) and a deck recipe (`styleFit`, `STYLE_CAPS`) so a bot of that style plays a deck that looks the part.
// `deck.aiStyle` (key of PLAYSTYLES) is copied to `P.aiStyle` by makePlayer. A player with no style plays exactly as before.
// =====================================================================
const PLAYSTYLES = {
    aggro:       { name: 'Aggro', emoji: '🔥', desc: 'Cheap creatures, haste and burn; attacks early and often, rarely chump blocks.',
        atk: 1.25, blk: -0.3, hold: 0.9, target: 'weak',
        w: { creature: 2.2, haste: 3.5, cheap: 2, top: -1.5, burn: 2.5, removal: 0.8, draw: 0.8, ramp: 0.5, anthem: 1.5, evasive: 1.8, counter: -2, equip: 1.2 },
        caps: { creature: 32, instant: 8, sorcery: 8, artifact: 8, enchantment: 4 } },
    control:     { name: 'Control', emoji: '🛡️', desc: 'Removal, counterspells and card draw; holds mana up, trades, wins late.',
        atk: -0.25, blk: 0.8, hold: 0.65, target: 'threat',
        w: { creature: 0.2, finisher: 3, evasive: 1.5, removal: 2.5, counter: 2.5, draw: 2, ramp: 1, lifegain: 1, haste: -0.5, cheap: 0 },
        caps: { creature: 18, instant: 14, sorcery: 12, artifact: 10, enchantment: 8 } },
    midrange:    { name: 'Midrange', emoji: '⚖️', desc: 'Solid creatures and removal; attacks when it is ahead, blocks well.',
        atk: 0, blk: 0.5, hold: 0.75, target: 'threat',
        w: { creature: 1.5, removal: 1.5, draw: 1, ramp: 0.5, evasive: 0.5 },
        caps: { creature: 27, instant: 11, sorcery: 11, artifact: 12, enchantment: 8 } },
    ramp:        { name: 'Ramp', emoji: '🌳', desc: 'Mana creatures and rocks into big spells; slow start, huge finish.',
        atk: -0.5, blk: 0.5, hold: 0.7, target: 'threat',
        w: { ramp: 4, big: 2, creature: 0.5, draw: 1, cheap: -0.5, haste: -0.5 },
        caps: { creature: 22, instant: 6, sorcery: 14, artifact: 12, enchantment: 6 } },
    tokens:      { name: 'Tokens', emoji: '🐜', desc: 'Lots of small bodies and anthems; goes wide.',
        atk: 0.5, blk: 0, hold: 0.8, target: 'weak',
        w: { token: 4, anthem: 3, creature: 0.5, cheap: 0.5, evasive: 0.5 },
        caps: { creature: 26, instant: 6, sorcery: 8, artifact: 8, enchantment: 14 } },
    voltron:     { name: 'Voltron', emoji: '⚔️', desc: 'Equipment and auras on one big, protected creature.',
        atk: 0.5, blk: 0, hold: 0.7, target: 'revenge',
        w: { equip: 3, evasive: 1.5, haste: 1, protect: 2, pump: 1.5, creature: 0.5 },
        caps: { creature: 26, instant: 8, sorcery: 6, artifact: 12, enchantment: 10 } },
    spellslinger:{ name: 'Spellslinger', emoji: '🪄', desc: 'Instants and sorceries, cheap spells and card draw.',
        atk: 0, blk: 0, hold: 0.75, target: 'revenge',
        w: { spell: 2.8, draw: 1.6, cheap: 1, creature: 0.5, token: 2.5, finisher: 2, evasive: 1, counter: 1.2, burn: 2.2 },
        caps: { creature: 18, instant: 16, sorcery: 14, artifact: 10, enchantment: 6 } }
};
const PLAYSTYLE_KEYS = Object.keys(PLAYSTYLES);
const styleOf = P => (P && P.aiStyle && PLAYSTYLES[P.aiStyle]) || null;

// What a card does, read from its text (cached per card id)
const FEATURES = new Map();
function cardFeatures(c) {
    let f = FEATURES.get(c.id);
    if (f) return f;
    const t = String(c.text || '').toLowerCase(), r = rulesFor(c), ty = String(c.type || '');
    const power = Number(c.power) || 0;
    f = {
        creature: r.kind === 'creature' ? 1 : 0, spell: r.kind === 'instant' || r.kind === 'sorcery' ? 1 : 0,
        haste: /\bhaste\b/.test(t) ? 1 : 0, cheap: r.kind !== 'land' && (c.cmc || 0) <= 3 ? 1 : 0, top: (c.cmc || 0) >= 6 ? 1 : 0,
        big: (c.cmc || 0) >= 5 || power >= 5 ? 1 : 0, finisher: r.kind === 'creature' && ((c.cmc || 0) >= 5 || power >= 5) ? 1 : 0,
        burn: /deals? \d+ damage to (any target|target player|each opponent|target creature or player)/.test(t) ? 1 : 0,
        removal: /(destroy|exile) target|deals? \d+ damage to (any target|target creature)|gets? -\d+\/-\d+|return target [^.]* to its owner's hand/.test(t) ? 1 : 0,
        draw: /draw (a|two|three|four|\d+) cards?/.test(t) ? 1 : 0, counter: /counter target/.test(t) ? 1 : 0,
        ramp: (r.kind !== 'land' && r.mana) || /search your library for [^.]*\bland\b/.test(t) ? 1 : 0,
        token: /create [^.]*token/.test(t) ? 1 : 0, anthem: /creatures you control get \+|other [a-z ]*creatures you control get \+/.test(t) ? 1 : 0,
        equip: /\b(Equipment|Aura)\b/.test(ty) ? 1 : 0, evasive: /\bflying\b|\bmenace\b|can't be blocked|\btrample\b/.test(t) ? 1 : 0,
        protect: /hexproof|indestructible|protection from|can't be countered/.test(t) ? 1 : 0, pump: /gets? \+\d+\/\+\d+|\+1\/\+1 counter/.test(t) ? 1 : 0,
        lifegain: /gain \d+ life/.test(t) ? 1 : 0
    };
    FEATURES.set(c.id, f);
    return f;
}
// How well a card suits a style (higher = better)
function styleFit(style, c) {
    const st = PLAYSTYLES[style];
    if (!st) return 0;
    const f = cardFeatures(c);
    let s = 0;
    for (const k in st.w) s += st.w[k] * (f[k] || 0);
    return s;
}
// Cards, best fit first with some randomness so decks differ (noise 0 = strictly by fit)
function styleSort(style, cards, noise = 3, rnd = grand) {
    return cards.map(c => ({ c, k: styleFit(style, c) + rnd() * noise })).sort((a, b) => b.k - a.k).map(x => x.c);
}
// The style a finished deck looks most like (for decks that were not built for one)
function inferStyle(entries) {
    const cards = entries.filter(e => e.card && !isBasic(e.card) && rulesFor(e.card).kind !== 'land');
    if (!cards.length) return 'midrange';
    let best = 'midrange', bs = -1e9;
    for (const k of PLAYSTYLE_KEYS) {
        const avg = cards.reduce((a, e) => a + styleFit(k, e.card) * (e.n || 1), 0) / cards.reduce((a, e) => a + (e.n || 1), 0);
        if (avg > bs) { bs = avg; best = k; }
    }
    return best;
}

// ---- What the style changes in play ----
// A bonus (or penalty) on how much the AI wants to cast a card
function styleBonus(P, o) {
    const st = styleOf(P);
    if (!st) return 0;
    return 0.8 * styleFit(P.aiStyle, o.card) + (P.aiStyle === 'ramp' ? rampUrgency(P, o) : 0);
}
// The mana a player could spend this turn (every mana source in play; summoning-sick creatures can't tap)
function manaCapacity(P) {
    let cap = 0;
    for (const x of P.bf) { const mo = manaOf(x); if (!mo) continue; if (isCreature(x) && x.sick && !has(x, 'haste')) continue; cap += mo.n || 1; }
    return cap;
}
// Ramp style (2026-10-16, owner's Samut deck: "get to 7-8 mana by turn 4"): while the hand holds spells it can't pay for yet, a mana rock or mana creature
// is worth more than a creature of the same cost, so the bot ramps first instead of casting small things and sitting on its rocks.
function rampUrgency(P, o) {
    const r = Rx(o);
    if (r.kind === 'land' || !(r.mana || cardFeatures(o.card).ramp)) return 0;
    const cap = manaCapacity(P) + P.bf.filter(x => /\bLand\b/.test(x.card.type) && !x.tapped && !manaOf(x)).length;
    const big = P.hand.filter(c => c !== o && Rx(c).kind !== 'land' && (c.card.cmc || 0) > cap + 1).length;
    return Math.min(9, 2.5 * big);
}
// Attackers after the style has its say: aggro sends creatures that would trade, control keeps back anything that could die
function styleAttackers(P, base, cands, D) {
    const st = styleOf(P);
    if (!st || P.aiLevel === 'easy' || !st.atk) return base;
    const blockers = D.bf.filter(o => isCreature(o) && !o.tapped);
    const killers = a => blockers.filter(b => canBlock(b, a) && combatKills(b, a));
    if (st.atk > 0) {
        const extra = cands.filter(a => !base.includes(a) && (killers(a).length === 0 || killers(a).every(b => creatureValue(b) >= creatureValue(a) - 1.5 * st.atk) || cands.length > blockers.length + 1));
        return [...base, ...extra];
    }
    const total = base.reduce((s, a) => s + Math.max(0, adm(a)), 0);
    if (total >= D.life) return base; // lethal: everyone goes
    return base.filter(a => killers(a).length === 0 || !blockers.some(b => canBlock(b, a)));
}
// Threat on the table: what a player could do to the rest of us next turn, and how close they are to winning
// Poison (2026-10-20): infect and toxic creatures threaten a player's poison total, not their life. `dmgVs` counts a poison counter as the share of the
// target's life it takes away (1 poison = life / poison left), so every "is it lethal" check in the AI sees poison attackers as the threat they are.
const poisonOf = a => (has(a, 'infect') ? Math.max(0, adm(a)) * (has(a, 'double strike') ? 2 : 1) : 0) + (Rx(a).toxic || 0);
function dmgVs(a, D) {
    const life = has(a, 'infect') ? 0 : Math.max(0, adm(a)) * (has(a, 'double strike') ? 2 : 1), ps = poisonOf(a);
    return life + (ps ? ps * (D.life / Math.max(1, 10 - (D.poison || 0))) : 0);
}
function podThreat(F) {
    const creatures = F.bf.filter(isCreature);
    return creatures.reduce((a, o) => a + Math.max(0, adm(o)), 0) + creatures.length * 0.5 + F.bf.filter(o => !isCreature(o)).length * 0.25
        + (F.bf.some(o => o.isCommander) ? 2 : 0) + F.hand.length * 0.3 + Math.max(0, F.life - 40) * 0.1 + drainThreat(F) + creatures.reduce((a, o) => a + poisonOf(o), 0) * 0.5;
}
// Permanents that drain every opponent bypass the board and any peace deals, so the table should see them as a threat sooner
const DRAIN_RE = /each opponent loses|deals? \d+ damage to each opponent|each opponent (sacrifices|discards)|whenever an opponent (loses|draws|casts)/i;
function drainThreat(F) {
    const n = F.bf.filter(o => o.card && DRAIN_RE.test(String(o.card.text || ''))).length;
    return Math.min(n, 5) * 3;
}
// 1v1 and pod: remember who hurt me
function noteGrudge(target, src, n) {
    if (!src || src.owner === undefined || !target || target.life === undefined || src.owner === target.i || !(n > 0)) return;
    target.grudge = target.grudge || {};
    target.grudge[src.owner] = (target.grudge[src.owner] || 0) + n;
}
// Which opponent to attack in a pod. Lethal on someone first; then by the style's habit.
function podPickDefender(P) {
    P._whyNow = null; // why this player is chosen, kept for "why me?" in the chat (07-ai.js aiPickDefender copies it to P.lastWhy)
    let fs = foes(P);
    const st = styleOf(P);
    const attackers = P.bf.filter(canAttackWith);
    const power = attackers.reduce((a, o) => a + Math.max(0, adm(o)), 0);
    const open = F => !F.bf.some(o => isCreature(o) && !o.tapped);
    const dmgTo = F => attackers.reduce((a, o) => a + dmgVs(o, F), 0); // poison counts as the life it takes away
    // Commander damage kills too: 21 from one commander, whatever the life total
    const cmdPow = G.format === 'commander' ? attackers.filter(o => o.isCommander).reduce((a, o) => a + Math.max(0, adm(o)), 0) : 0;
    const cmdKill = F => cmdPow > 0 && ((F.cmdBy && F.cmdBy[P.i]) || 0) + cmdPow >= 21;
    // Lethal first - but a deal is a deal, unless this bot plays Aggro
    const lethal = fs.filter(F => (F.life <= dmgTo(F) || cmdKill(F)) && open(F) && (!hasPeace(P.i, F.i) || P.aiStyle === 'aggro' || (typeof charBreaksPeace === 'function' && charBreaksPeace(P, F, power, open(F))))).sort((a, b) => a.life - b.life)[0];
    if (lethal) { P._whyNow = 'lethal'; return lethal; }
    // At peace with every opponent and no kill to take: keep the word and don't attack (null; callers skip combat). Without this the bot attacked someone anyway and broke the deal it had just made.
    if (fs.length && fs.every(F => hasPeace(P.i, F.i))) return null;
    const grudge = F => (P.grudge && P.grudge[F.i]) || 0;
    // Politics: when one player is far ahead the whole table goes after them (a revenge-minded bot still hits whoever hurt it most; an aggro bot finishes a nearly dead player first)
    // Deals: a pact names who to hit; a peace keeps us off someone (an Aggro bot breaks it for lethal, handled above by the lethal pick only when it has no deal)
    const pt = pactTarget(P);
    if (pt && !hasPeace(P.i, pt.i)) { P._whyNow = 'pact'; return pt; }
    const free = fs.filter(F => !hasPeace(P.i, F.i));
    if (free.length && free.length < fs.length) fs = free;
    // Kingmaking (2026-10-20): a bot that can't win any more decides who to hit by how it feels about them, not by who is the biggest threat
    if (typeof isDoomed === 'function' && isDoomed(P) && fs.length) { P._whyNow = 'doomed'; return doomedTarget(P, fs); }
    // Poison: finish whoever already carries the most counters
    if (attackers.some(o => isCreature(o) && poisonOf(o) > 0)) { const t = fs.slice().sort((a, b) => (b.poison || 0) - (a.poison || 0) || a.life - b.life || a.i - b.i)[0]; if (t && (t.poison || 0) >= 2) { P._whyNow = 'poison'; return t; } }
    const arch = G.arch != null ? G.players[G.arch] : null;
    if (arch && !arch.out && arch !== P && fs.includes(arch) && !tn(P, 'ignoreArch')) {
        const wounded = fs.filter(F => F !== arch && F.life <= 10).sort((a, b) => a.life - b.life)[0];
        const angry = fs.filter(F => F !== arch && grudge(F) >= 8).sort((a, b) => grudge(b) - grudge(a))[0];
        if (st && st.target === 'weak' && wounded) { P._whyNow = 'weak'; return wounded; }
        if (st && st.target === 'revenge' && angry) { P._whyNow = 'revenge'; return angry; }
        P._whyNow = 'archenemy'; return arch;
    }
    const rel = F => (F.i - P.i + G.players.length) % G.players.length; // ties go to whoever sits next to us (not always seat 0)
    const by = {
        threat: (a, b) => podThreat(b) - podThreat(a) || a.life - b.life || rel(a) - rel(b),
        weak: (a, b) => a.life - b.life || podThreat(b) - podThreat(a) || rel(a) - rel(b),
        revenge: (a, b) => grudge(b) - grudge(a) || podThreat(b) - podThreat(a) || rel(a) - rel(b)
    };
    const tm = tn(P, 'targetMode');
    P._whyNow = tm ? ['threat', 'weak', 'revenge'][tm - 1] : (st && st.target) || 'threat';
    return fs.slice().sort(by[tm ? ['threat', 'weak', 'revenge'][tm - 1] : (st && st.target) || 'threat'])[0];
}
// Pods: keep creatures home when the other players could kill us next turn. Each creature held back absorbs the biggest attacker.
// Numbers the lab tunes (tests/lab.js --patch "AI_TUNE.holdShare=0.5", or --tune "holdShare=0.5" for seat A only; a player's own P.tune wins)
const AI_TUNE = { holdShare: 1, stallTurn: 14, stallRatio: 1.4, targetMode: 0, ignoreArch: 0, creatureBase: 10, rockScore: 9, thOff: 0, equipScore: 5 }; // targetMode 0 = the style's own habit, 1 threat, 2 weak, 3 revenge; ignoreArch 1 = don't pile on the archenemy
let tn = (P, k) => (P && P.tune && P.tune[k] !== undefined ? P.tune[k] : AI_TUNE[k]);
function aiHoldBack(P, chosen, D) {
    if (G.players.length <= 2 || !chosen.length || P.aiLevel === 'easy') return chosen;
    if (typeof isDoomed === 'function' && isDoomed(P)) return chosen; // nothing left to protect: all in
    if (chosen.reduce((s, a) => s + Math.max(0, adm(a)), 0) >= D.life && !D.bf.some(o => isCreature(o) && !o.tapped)) return chosen; // lethal
    const st = styleOf(P), factor = (st ? st.hold : 0.75) * (G.arch === P.i ? 0.8 : 1); // the archenemy keeps more at home
    const theirs = foes(P).flatMap(F => F.bf.filter(isCreature)).map(o => Math.max(0, adm(o))).sort((a, b) => b - a);
    let home = P.bf.filter(o => isCreature(o) && !o.tapped && !chosen.includes(o)).length;
    const through = () => theirs.slice(home).reduce((a, b) => a + b, 0) * tn(P, 'holdShare'); // holdShare: how much of the other players' combined power is expected to come at me
    const keep = chosen.slice().sort((a, b) => creatureValue(b) - creatureValue(a));
    while (keep.length > 1 && through() >= P.life * factor) { keep.pop(); home++; }
    return keep;
}
