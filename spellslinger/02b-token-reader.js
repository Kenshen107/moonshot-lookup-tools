// =====================================================================
// Token-based reader (Phase 2b of docs/spellslinger-overhaul-plan.md, 2026-10-08)
//
// Reads "target <filter>" phrases by pieces instead of one regex per wording, so one rule covers
// "destroy target nonartifact, nonblack creature", "exile target tapped red creature an opponent controls" and so on.
//   parseTargetPhrase("nonblack creature with flying an opponent controls") -> { types, notTypes, colors, ... }
// The result is carried on an effect as a filter string "sf:<json>", which permMatches hands to structMatch.
// It is a FALLBACK: parseEffects tries it only when no regex in EFFECTS matched, so no card that was read before reads differently.
// =====================================================================
const TR_TYPES = { creature: 'Creature', artifact: 'Artifact', enchantment: 'Enchantment', land: 'Land', planeswalker: 'Planeswalker', permanent: '*', battle: 'Battle' };
const TR_COLORS = { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' };
const TR_STATES = ['attacking', 'blocking', 'tapped', 'untapped'];

// Returns a filter object, or null when any word of the phrase isn't understood
function parseTargetPhrase(phrase) {
    let s = ' ' + phrase.trim().toLowerCase().replace(/\.$/, '') + ' ';
    const F = { types: [], notTypes: [], colors: [], notColors: [], states: [], notStates: [], kw: [], notKw: [], ctl: null };
    let m;
    if ((m = s.match(/ (you control|an opponent controls|you don't control|you own) $/))) { F.ctl = m[1] === 'you control' || m[1] === 'you own' ? 'you' : 'opp'; s = s.slice(0, m.index) + ' '; }
    while ((m = s.match(/ with power (\d+) or (greater|less) /))) { F[m[2] === 'greater' ? 'powMin' : 'powMax'] = +m[1]; s = s.replace(m[0], ' '); }
    while ((m = s.match(/ with toughness (\d+) or (greater|less) /))) { F[m[2] === 'greater' ? 'touMin' : 'touMax'] = +m[1]; s = s.replace(m[0], ' '); }
    while ((m = s.match(/ with mana value (\d+) or (greater|less) /))) { F[m[2] === 'greater' ? 'mvMin' : 'mvMax'] = +m[1]; s = s.replace(m[0], ' '); }
    while ((m = s.match(/ with mana value (\d+) /))) { F.mvMin = F.mvMax = +m[1]; s = s.replace(m[0], ' '); }
    while ((m = s.match(/ (with|without) (flying|reach|trample|haste|first strike|deathtouch|lifelink|vigilance|menace|defender|horsemanship) /))) { (m[1] === 'with' ? F.kw : F.notKw).push(m[2]); s = s.replace(m[0], ' '); }
    // modifiers before the noun: "attacking or blocking", "nonartifact, nonblack", "tapped red"
    const words = s.replace(/,/g, ' ').replace(/\band\/or\b/g, 'or').trim().split(/\s+/);
    const nouns = [];
    for (const w of words) {
        let x;
        if (w === 'or' || w === 'and') continue;
        if (TR_STATES.includes(w)) { (F.states).push(w); continue; }
        if (TR_COLORS[w]) { F.colors.push(TR_COLORS[w]); continue; }
        if ((x = w.match(/^non-?(\w+)$/))) {
            if (TR_COLORS[x[1]]) F.notColors.push(TR_COLORS[x[1]]);
            else if (TR_TYPES[x[1]] && TR_TYPES[x[1]] !== '*') F.notTypes.push(TR_TYPES[x[1]]);
            else if (x[1] === 'token') F.nonToken = true;
            else if (x[1] === 'legendary') F.nonLegendary = true;
            else if (x[1] === 'basic') F.nonBasic = true;
            else return null;
            continue;
        }
        if (w === 'legendary') { F.legendary = true; continue; }
        if (w === 'token') { F.token = true; continue; }
        if (TR_TYPES[w]) { nouns.push(TR_TYPES[w]); continue; }
        return null;
    }
    if (!nouns.length) return null;
    F.types = nouns.includes('*') ? [] : [...new Set(nouns)];
    // A colour or state list means "or" between them ("white or blue creature", "attacking or blocking")
    return F;
}

function structMatch(o, F, P) {
    const t = o.card.type, theirs = o.owner !== P.i, cols = o.card.colors || [];
    if (F.types.length && !F.types.some(ty => ty === 'Creature' ? isCreature(o) : new RegExp('\\b' + ty + '\\b').test(t))) return false;
    if (F.notTypes.some(ty => ty === 'Creature' ? isCreature(o) : new RegExp('\\b' + ty + '\\b').test(t))) return false;
    if (F.colors.length && !F.colors.some(c => cols.includes(c))) return false;
    if (F.notColors.some(c => cols.includes(c))) return false;
    if (F.ctl === 'you' && theirs) return false;
    if (F.ctl === 'opp' && !theirs) return false;
    const inCombat = { attacking: () => G.attackers.includes(o.uid), blocking: () => Object.values(G.blocks).some(bs => bs.includes(o.uid)), tapped: () => !!o.tapped, untapped: () => !o.tapped };
    const pos = F.states.filter(x => x === 'attacking' || x === 'blocking'), tp = F.states.filter(x => x === 'tapped' || x === 'untapped');
    if (pos.length && !pos.some(x => inCombat[x]())) return false;
    if (tp.length && !tp.every(x => inCombat[x]())) return false;
    if (F.nonToken && o.token) return false;
    if (F.token && !o.token) return false;
    if (F.legendary && !/Legendary/.test(t)) return false;
    if (F.nonLegendary && /Legendary/.test(t)) return false;
    if (F.nonBasic && /\bBasic\b/.test(t)) return false;
    const cmc = o.card.cmc || 0;
    if (F.mvMin !== undefined && cmc < F.mvMin) return false;
    if (F.mvMax !== undefined && cmc > F.mvMax) return false;
    if (F.powMin !== undefined || F.powMax !== undefined || F.touMin !== undefined || F.touMax !== undefined) {
        if (!isCreature(o)) return false;
        const p = pow(o), q = typeof tou === 'function' ? tou(o) : Number(o.card.toughness);
        if ((F.powMin !== undefined && p < F.powMin) || (F.powMax !== undefined && p > F.powMax) || (F.touMin !== undefined && q < F.touMin) || (F.touMax !== undefined && q > F.touMax)) return false;
    }
    if (F.kw.some(k => !has(o, k))) return false;
    if (F.notKw.some(k => has(o, k))) return false;
    return true;
}
const TR_CACHE = new Map();
function structFilter(f) {
    let F = TR_CACHE.get(f);
    if (!F) {
        const body = f.slice(3);
        // Some callers add words after the filter ("sf:{...} you control"): keep the JSON part and ignore the rest
        try { F = JSON.parse(body); } catch (e) { try { F = JSON.parse(body.slice(0, body.lastIndexOf('}') + 1)); } catch (e2) { F = false; } }
        if (!F || !Array.isArray(F.types) || !Array.isArray(F.notTypes)) F = false;
        TR_CACHE.set(f, F);
    }
    return F || null; // null: the filter text was damaged (a card name with a quote in it, say); it matches nothing
}

// One sentence -> an effect, or null. Used only after every EFFECTS pattern failed.
function tokenReadSentence(p) {
    let m, F;
    const filt = ph => { F = parseTargetPhrase(ph); return F ? 'sf:' + JSON.stringify(F) : null; };
    const creatureOnly = () => F.types.length === 1 && F.types[0] === 'Creature';
    if ((m = p.match(/^(destroy|exile) target (.+)$/i)) && filt(m[2])) {
        const t = m[1].toLowerCase();
        return { t, target: 'perm', filter: filt(m[2]) };
    }
    if ((m = p.match(/^return target (.+?) to its owner's hand$/i)) && filt(m[1])) return { t: 'bounce', target: 'perm', filter: filt(m[1]) };
    if ((m = p.match(/^~ deals (\w+) damage to target (.+)$/i)) && num(m[1]) !== undefined && filt(m[2]) && creatureOnly()) return { t: 'dmg', n: num(m[1]), target: 'creature', only: filt(m[2]) };
    // Phase 2b, second batch: pump, tap and +1/+1 counters on a described creature
    if ((m = p.match(/^target (.+?) gets ([+-]\d+)\/([+-]\d+)(?: and gains ([a-z ,]+?))? until end of turn$/i)) && filt(m[1]) && creatureOnly()) {
        const kw = m[4] ? splitKw(m[4]) : [];
        return { t: 'pump', p: +m[2], q: +m[3], kw, target: 'creature', only: filt(m[1]), good: +m[2] + +m[3] >= 0 };
    }
    if ((m = p.match(/^tap target (.+)$/i)) && filt(m[1])) return creatureOnly() ? { t: 'tap', target: 'creature', only: filt(m[1]), good: false } : { t: 'tap', target: 'perm', filter: filt(m[1]), good: false };
    if ((m = p.match(/^put (\w+) \+1\/\+1 counters? on target (.+)$/i)) && num(m[1]) !== undefined && filt(m[2]) && creatureOnly()) return { t: 'counters', n: num(m[1]), target: 'creature', only: filt(m[2]), good: true };
    return null;
}

// =====================================================================
// Semantic pass (2026-12-25, pool-wide audit of every Automated card)
//
// The sentence patterns in EFFECTS were written over many rounds and some of them read a sentence but dropped part of its target:
// "target creature an opponent controls" became any creature, "target creature with flying" any creature, "target player draws" always you.
// refineEffect compares the effect with the sentence it came from and puts the lost part back. It only adds limits the card prints;
// anything it doesn't understand is left as it was read.
// =====================================================================
const TARGET_PHRASE_END = /,? (?:gets?|gains?|has|have|loses?|can't|becomes?|to its|to their|into|onto|on top|fights|deals|doesn't|don't untap|until|unless|and|from|equal|if|for|this turn|where|instead|you may|unattach|attacks?|blocks?)\b|, (?!(?:non|or |artifact|creature|enchantment|land|planeswalker|attacking|blocking|tapped))/i;
// Every "target ..." phrase of a sentence: { another, ph } in printed order (players, spells and cards in graveyards included)
function targetPhrases(s) {
    const out = [], re = /\b(another |other )?target /gi;
    let m;
    while ((m = re.exec(s))) {
        let rest = s.slice(m.index + m[0].length).replace(/\.$/, '');
        // "you don't control" holds an "n't" the end pattern must not cut at
        rest = rest.replace(/\byou don't control\b/i, 'an opponent controls').replace(/\bcreature or planeswalker\b/i, 'creature or planeswalker');
        const cut = rest.search(TARGET_PHRASE_END);
        out.push({ another: !!m[1], ph: (cut >= 0 ? rest.slice(0, cut) : rest).trim() });
    }
    return out;
}
// Effects whose subject is the acting player: with a target player they happen to that player instead
const TP_SELF = new Set(['draw', 'gain', 'loseSelf', 'extraTurn', 'millSelf', 'tutorNamed']);
// Effects that already act on "the other player" and read the chosen player from the target
const TP_OPP = new Set(['mill', 'discard', 'drain', 'edict', 'oppDraws', 'oppPump', 'revealHand', 'dmgPlayerAndCreatures', 'edictDestroy', 'punisherSac', 'tapAll']);
const TP_GOOD = new Set(['draw', 'gain', 'extraTurn', 'tutorNamed', 'oppDraws']);
function refineOne(s, e, tp, isFirst) {
    if (!e || !tp || e.t === 'cmd') return;
    const ph = tp.ph, low = ph.toLowerCase();
    // ---- players ----
    if (/^(player|opponent)('s)?\b/i.test(ph)) {
        if (e.target || !(TP_SELF.has(e.t) || TP_OPP.has(e.t)) || (e.t === 'edict' && e.who === 'each player')) return;
        e.target = 'player'; e.tp = TP_SELF.has(e.t) ? 'self' : 'opp';
        if (/^opponent/i.test(ph)) e.oppOnly = true;
        if (TP_GOOD.has(e.t) || (e.t === 'oppPump' && e.p + e.q > 0)) e.good = true;
        return;
    }
    if (e.target !== 'creature' && e.target !== 'perm') return;
    // ---- permanents ----
    const theirs = /\b(?:an opponent controls|your opponents control|defending player controls)\b/i.test(ph), mine = /\byou control\b/i.test(ph);
    if (theirs && !e.mine) e.theirs = true;
    if (mine && !e.theirs) e.mine = true;
    if (tp.another && isFirst && !e.notPrev) e.notSelf = true;
    if (e.target !== 'creature' || e.only || e.filter) return;
    const body = low.replace(/ (?:an opponent controls|your opponents control|defending player controls|you control)$/, '').trim();
    if (body === 'creature' || body === 'creatures') return;
    const F = parseTargetPhrase(body);
    if (!F) return;
    if (F.types.length === 1 && F.types[0] === 'Creature') { e.only = body === 'creature with flying' || body === 'creature without flying' ? body : 'sf:' + JSON.stringify(F); return; }
    if (F.types.includes('Creature') && ['dmg', 'destroy', 'exile', 'bounce', 'biteDmg', 'powDmg', 'tap', 'untap', 'counters'].includes(e.t)) { e.target = 'perm'; e.filter = body === 'creature or planeswalker' ? body : 'sf:' + JSON.stringify(F); }
}
// A search or return that lost part of what it looks for
function refineCardFilter(s, e) {
    if (!e || !['tutor', 'regrow'].includes(e.t) || typeof e.what !== 'string') return;
    let m;
    e.what = e.what.replace(/ cards?, reveal (?:those|them|it)$/i, '');
    if ((m = s.match(/\bcards?(?: [a-z ]*?)? with mana value (\d+) or (less|greater)\b/i)) && !/\bmv|\bpow|:|\{/.test(e.what)) e.what += m[2] === 'less' ? ` mv${m[1]}` : ` mvge${m[1]}`;
}
function refineEffect(s, hit) {
    const list = [].concat(hit).filter(Boolean);
    for (const e of list) refineCardFilter(s, e);
    // "a creature card and a land card": one of each, not one card that is both
    for (const e of list) { const m = ['tutor', 'regrow'].includes(e.t) && typeof e.what === 'string' && e.what.match(/^([a-z ]+?) cards? and an? ([a-z ]+)$/i); if (m) { const two = { ...e, what: m[2] }; e.what = m[1]; return Array.isArray(hit) ? hit.flatMap(x => x === e ? [e, two] : [x]) : [e, two]; } }
    const tps = targetPhrases(s);
    if (!tps.length) return hit;
    const chain = list.flatMap(e => e.then ? [e, e.then] : [e]);
    if (tps.length === 1 && /^(player|opponent)\b/i.test(tps[0].ph) && !chain.some(e => e.target)) {
        // One player does everything in the sentence ("target player draws two cards and loses 2 life"): the later parts follow the same player
        const subject = new RegExp('^(?:(?:you may )?have )?(?:tap all creatures |creatures )?target (?:player|opponent)\\b', 'i').test(s) || /\btarget (?:player|opponent) (?:or planeswalker )?(?:and each creature|unless)/i.test(s);
        if (!subject) return hit;
        if (!chain.every(e => TP_SELF.has(e.t) || TP_OPP.has(e.t))) return hit;
        chain.forEach((e, i) => { refineOne(s, e, tps[0], true); if (i && e.target === 'player') e.target = 'last'; });
        return hit;
    }
    const targeted = list.filter(e => e.target && e.target !== 'last' && ['any', 'creature', 'player', 'spell', 'perm', 'spellOrCreature'].includes(e.target));
    if (targeted.length === tps.length) targeted.forEach((e, i) => refineOne(s, e, tps[i], i === 0));
    return hit;
}

// ---- Filters by words ----
// permMatches and cardFits are long lists of phrases; a phrase nobody listed used to match nothing, so the card quietly did nothing
// ("creature an opponent controls", "basic plains", "planeswalker"). These read any phrase made of card words.
const WORD_TYPES = ['artifact', 'creature', 'enchantment', 'land', 'planeswalker', 'battle', 'instant', 'sorcery', 'kindred', 'tribal'];
const WORD_OUTLAWS = /\b(Assassin|Mercenary|Pirate|Rogue|Warlock)\b/;
function wordFits(o, phrase, onBattlefield, P) {
    let s = phrase.trim().replace(/^an? /i, ''), m;
    if ((m = s.match(/ (you control|an opponent controls|you don't control|your opponents control)$/i))) {
        if (!P || (o.owner === P.i) !== (m[1].toLowerCase() === 'you control')) return false;
        s = s.slice(0, m.index);
    }
    if (onBattlefield && /\bwith(?:out)?\b/.test(s) && !/[{}]/.test(s)) { const F = parseTargetPhrase(s); return !!F && structMatch(o, F, P || { i: o.owner }); }
    if (/\bwith\b|\bthat\b|\bnamed\b|[{}:<>=|\d]/i.test(s)) return false;
    if (/, | or /i.test(s)) return s.split(/,\s*(?:or\s+|and\s+)?|\s+(?:and\/)?or\s+/i).filter(Boolean).some(w => wordFits(o, w, onBattlefield, P));
    const type = o.card.type, cols = o.card.colors || [], sub = type.split(' — ')[1] || '';
    const isType = w => w === 'creature' && onBattlefield ? isCreature(o) : new RegExp('\\b' + w + '\\b', 'i').test(type.split(' — ')[0]);
    const one = w => {
        if (w === 'card' || w === 'cards') return true;
        if (w === 'permanent') return onBattlefield || !/\b(Instant|Sorcery)\b/.test(type);
        if (w === 'spell') return !/\bLand\b/.test(type);
        if (WORD_TYPES.includes(w) || ['legendary', 'basic', 'snow'].includes(w)) return isType(w);
        if (TR_COLORS[w]) return cols.includes(TR_COLORS[w]);
        if (w === 'colored') return cols.length > 0;
        if (w === 'colorless') return !cols.length;
        if (w === 'multicolored') return cols.length > 1;
        if (w === 'monocolored') return cols.length === 1;
        if (w === 'historic') return /\b(Legendary|Artifact|Saga)\b/.test(type);
        if (w === 'outlaw') return WORD_OUTLAWS.test(sub);
        if (w === 'commander') return !!o.isCommander;
        if (w === 'token') return !!o.token;
        if (onBattlefield && w === 'attacking') return G.attackers.includes(o.uid);
        if (onBattlefield && w === 'blocking') return Object.values(G.blocks).some(bs => bs.includes(o.uid));
        if (onBattlefield && w === 'tapped') return !!o.tapped;
        if (onBattlefield && w === 'untapped') return !o.tapped;
        return onBattlefield ? hasType(o, w[0].toUpperCase() + w.slice(1)) : new RegExp('\\b' + w + '\\b', 'i').test(sub);
    };
    const words = s.toLowerCase().split(/[\s,]+/).filter(Boolean);
    if (!words.length || !words.every(w => /^[a-z'-]+$/.test(w))) return false;
    return words.every(w => { const n = w.match(/^non-?([a-z]+)$/); return n ? !one(n[1]) : one(w); });
}
