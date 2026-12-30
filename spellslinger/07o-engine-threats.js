// Spellslinger Duels - Engines, not just beaters (2026-12-30, owner: "tune Bot AI Threat Assessment"). Pods only, so 2-player play is unchanged.
// The bots used to rank players by creature power and card counts, and never spent removal on a cheap engine (a 3-mana enchantment was "not expensive enough").
//   - A mana engine or card-draw engine adds to its owner's threat and is worth removing whatever it costs.
//   - A few commanders that run away with a game if left alone count as threats on sight.
//   - A hand of 6 or more cards counts for more.
const ANSWER_ON_SIGHT = new Set(['Krenko, Mob Boss', 'Kaalia of the Vast', 'Magda, Brazen Outlaw', 'K\'rrik, Son of Yawgmoth', 'Winota, Joiner of Forces', 'Kinnan, Bonder Prodigy', 'Tergrid, God of Fright', 'Jodah, the Unifier']);
// 'draw', 'mana' or null: a permanent that keeps paying its controller. A one-time "when this enters, draw a card" is not an engine.
function engineKind(o) {
    const c = o && o.card;
    if (!c || /\bLand\b/.test(c.type || '')) return null;
    const t = String(c.text || '').replace(/\([^)]*\)/g, '');
    for (const line of t.split('\n')) {
        if (/^(?:whenever|at the beginning of)\b/i.test(line) && !/each player(?:'s)? [^.]*draws?|that player draws/i.test(line)) {
            if (/, (?:you may )?(?:draw (?:a|an additional|two|three|x|that many) cards?|you draw)/i.test(line)) return 'draw';
            if (/create [^.]*treasure token|add (?:an additional|\{)/i.test(line) && !/when (?:this|~)[^,]* enters/i.test(line)) return 'mana';
        }
        if (/untap all [^.]*you control during each other player's untap step|if you tap a [^.]* for mana, it produces|whenever you tap [^.]* for mana, add/i.test(line)) return 'mana';
    }
    return null;
}
const answerOnSight = o => !!(o && o.isCommander && ANSWER_ON_SIGHT.has(o.card.name));

const podThreatBase = podThreat;
podThreat = function (F) {
    if (!G || G.players.length < 3) return podThreatBase(F);
    const engines = Math.min(4, F.bf.filter(o => engineKind(o)).length);
    return podThreatBase(F) + engines * 2.5 + (F.bf.some(answerOnSight) ? 3 : 0) + (F.hand.length >= 6 ? 1.5 : 0);
};
const permValueBase = permValue;
permValue = function (o) {
    const v = permValueBase(o);
    return G && G.players.length > 2 && !isCreature(o) && engineKind(o) ? Math.max(8, v + 4) : v; // 8 is what removalWorthIt asks of a noncreature
};
const removalWorthItBase = removalWorthIt;
removalWorthIt = function (P, o) {
    if (G && G.players.length > 2 && answerOnSight(o)) return true;
    return removalWorthItBase(P, o);
};
