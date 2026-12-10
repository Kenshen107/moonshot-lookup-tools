// Spellslinger Duels - talking with the bots (Phase 1 of docs/spellslinger-bot-chat-plan.md, 2026-12-10).
// Owner's goal: "improve my bots interactions ... a chat function is huge for this not just for human to human".
//
// This file starts with the PARSER: plain keyword and phrase rules, no AI, no random numbers. It is a pure function (no page, no game state), so
// `node tests/botchat_parse.js` can check it in a second, and every browser gets the same answer from the same words.
//
//   botChatParse(text, ctx) -> { intent, to, x, n, rude, confidence }
//     ctx.players: [{ seat, aliases: ['marcus', 'guan yu'], out }]  the other seats (aliases are lower case; the picker's recipient is `ctx.to`)
//     ctx.to:      the seat chosen in the recipient picker, or null for Everyone
//     ctx.cards:   lower-case names of cards on the table (for "what does Sol Ring do?")
//     to / x:      the seat the words were addressed to (a name inside the text wins over the picker) and the seat the words are about (a gang-up target)
//     n:           turns for a peace deal: 1 or 3
//
// Intents: peace spare pact alliance restraint askCounter askRemoval askThreat askAttack taunt compliment draw cardInfo hello gg help unknown

const BC_INTENTS = ['peace', 'spare', 'pact', 'alliance', 'restraint', 'askCounter', 'askRemoval', 'askThreat', 'askAttack', 'taunt', 'compliment', 'draw', 'cardInfo', 'hello', 'gg', 'help', 'unknown'];
// Which intents need a table of three or more (deals and the draw offer), as in the 🤝 Deals and 🗣️ Ask dialogs
const BC_POD_ONLY = new Set(['peace', 'spare', 'pact', 'alliance', 'restraint', 'askThreat', 'draw']);
const BC_RUDE = ['fuck', 'fucking', 'shit', 'bitch', 'asshole', 'bastard', 'cunt', 'dick', 'piss', 'damn', 'crap', 'wtf', 'stfu', 'dumbass', 'jackass'];

// Lower case, accents off, apostrophes dropped ("don't" -> "dont"), anything else that is not a letter or digit becomes a space
function bcNorm(text) {
    let s = String(text == null ? '' : text).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();
    s = s.replace(/[‘’'`]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
    return s;
}
// A word that is one letter off a keyword counts (a typo such as "peeace"), for words of 5 letters or more
function bcClose(a, b) {
    if (a === b) return true;
    if (b.length < 5 || Math.abs(a.length - b.length) > 1) return false;
    const x = a.length > b.length ? a : b, y = a.length > b.length ? b : a;
    if (x.length === y.length) { let d = 0; for (let i = 0; i < x.length; i++) if (x[i] !== y[i] && ++d > 1) return false; return d <= 1 || bcSwap(x, y); }
    for (let i = 0; i < x.length; i++) if (x.slice(0, i) + x.slice(i + 1) === y) return true;
    return false;
}
function bcSwap(a, b) { for (let i = 0; i < a.length - 1; i++) if (a[i] !== b[i]) return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2); return false; }
// Repairs typos word by word against the words the rules know, so the rules themselves can be written plainly
const BC_WORDS = ['peace', 'truce', 'ceasefire', 'attack', 'counter', 'counterspell', 'counterspells', 'removal', 'alliance', 'creatures', 'permanents', 'target', 'threat', 'winning', 'together', 'compliment', 'terrible', 'trash', 'garbage', 'hello', 'draw', 'please', 'deal', 'hands', 'leave', 'alone', 'gang', 'hold', 'holding', 'kill', 'attacking', 'biggest'];
function bcFix(norm) {
    return norm.split(' ').map(w => { if (w.length < 5) return w; const k = BC_WORDS.find(k => bcClose(w, k)); return k || w; }).join(' ');
}

function bcTurns(s) {
    const words = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, a: 1, single: 1 };
    const m = s.match(/\b(?:for|next|the next|over)\s+(\d+|one|two|three|four|five|six)\s+(?:turn|turns|round|rounds)\b/) || s.match(/\b(\d+|one|two|three|four|five|six)\s+(?:turn|turns|round|rounds)\b/);
    if (m) { const v = /^\d+$/.test(m[1]) ? Number(m[1]) : words[m[1]]; return v >= 2 ? 3 : 1; }
    if (/\b(a full round|whole round|few turns|couple of turns|couple turns|longer)\b/.test(s)) return 3;
    return 1;
}
// The seat a name in the text points at. Names are matched as whole words; the longest alias wins ("guan yu" before "guan").
function bcFindSeats(s, players) {
    const found = [];
    (players || []).forEach(p => {
        let best = -1;
        (p.aliases || []).forEach(a => { a = bcNorm(a); if (!a) return; const m = (' ' + s + ' ').indexOf(' ' + a + ' '); if (m >= 0 && a.length > best) best = a.length; });
        if (best >= 0) found.push({ seat: p.seat, len: best, at: (' ' + s + ' ').indexOf(' ' + bcNorm((p.aliases || []).find(a => bcNorm(a).length === best)) + ' ') });
    });
    return found.sort((a, b) => a.at - b.at);
}

function botChatParse(text, ctx) {
    ctx = ctx || {};
    const raw = String(text == null ? '' : text);
    const n0 = bcNorm(raw), s = bcFix(n0);
    const players = (ctx.players || []).filter(p => !p.out);
    const rude = n0.split(' ').some(w => BC_RUDE.includes(w));
    const out = (intent, extra, confidence) => ({ intent, to: ctx.to == null ? null : ctx.to, x: null, n: 1, rude, confidence: confidence === undefined ? 1 : confidence, ...extra });
    if (!n0) return out('unknown', {}, 0);

    // Who is named, and who is the one addressed: a name at the start ("Marcus, peace?") or "you" with a picked recipient is the addressee; the others are targets
    const seats = bcFindSeats(s, players);
    let to = ctx.to == null ? null : ctx.to, target = null;
    if (seats.length) {
        const first = seats[0], atStart = first.at <= 1; // the name opens the message
        const aboutOthers = /\b(kill|killing|take out|attack|attacking|hit|beat|destroy|stop|against|vs|on|at|hurt|go after|target)\b/.test(s);
        if (to == null) { if (atStart || seats.length === 1 && !/\b(with|against|vs|kill|take out|gang up on|go after|hit|beat|both|attack)\b/.test(s)) to = first.seat; }
        const others = seats.filter(x => x.seat !== to);
        if (others.length && aboutOthers) target = others[others.length - 1].seat;
        else if (to != null && ctx.to != null && seats.some(x => x.seat !== ctx.to)) target = (seats.find(x => x.seat !== ctx.to) || {}).seat;
        else if (to == null && seats.length === 1 && /\b(kill|take out|gang up on|go after|attack|against|vs|hit|beat|both)\b/.test(s)) target = first.seat;
        else if (to == null && seats.length >= 2) { to = seats[0].seat; target = seats[1].seat; }
    }
    const turns = bcTurns(s);
    const done = (intent, extra, c) => { const r = out(intent, { to, x: target, n: turns, ...extra }, c); return r; };
    const words = s.split(' ');
    const has = re => re.test(s);

    // 1. Help
    if (has(/^(help|help me|commands|what can i say|what can i do|what do you understand|what can you do|how does this work|how do i talk to you|options)$/) || has(/\bwhat (can|should) i (say|type|ask)\b/) || n0 === '' ) return done('help');
    // 2. Card text: "what does Sol Ring do?" (a name on the table)
    if (has(/\b(what does|what is|whats|what do|explain|how does|how do|tell me about|what about|what are)\b/) || /\b(card|text)\b/.test(s)) {
        const hit = (ctx.cards || []).map(c => bcNorm(c)).filter(c => c && (' ' + s + ' ').includes(' ' + c + ' ')).sort((a, b) => b.length - a.length)[0];
        if (hit) return done('cardInfo', { card: hit });
    }
    // 3. Alliance and gang-up (before peace, because "team up" would otherwise read as friendly)
    if (has(/\b(alliance|allies|ally with me|be my ally|join forces|team up|teamup|work together|partner up|pair up)\b/)) return done('alliance');
    if (has(/\b(gang up|gang up on|help me (kill|take out|attack|beat|hit|stop|go after)|attack .* with me|kill .* with me|take out .* with me|lets (both |all )?(hit|kill|attack|take out|go after|gang)|go after .* with me|dogpile|focus (on )?(him|her|them)|both attack|both hit)\b/)) return done('pact');
    // 4. Not countering my spells
    if (has(/\b(counter|counterspell|counterspells|counterspelling|countering)\b/) && has(/\b(dont|do not|no|not|never|stop|hold off|spare|without|wont|promise)\b/) && !has(/\b(do you|you have|you hold|you got|have you|any|holding)\b/)) return done('restraint');
    // 5. Hands off my permanents
    if (has(/\b(hands off|leave my \w+( \w+)? alone|dont target|do not target|dont touch|spare my|leave my (creatures|stuff|permanents|things|board|lands|commander|cards)|dont kill my|dont destroy my|dont remove my|keep your hands off|no targeting)\b/)) return done('spare');
    // 6. Peace
    if (has(/\b(peace|truce|ceasefire|cease fire|non aggression|nonaggression|armistice|dont attack me|do not attack me|dont hit me|dont hurt me|dont kill me|leave me alone|spare me|let me live|lets be friends|be friends|make a deal|a deal|deal\?|deal$|pact of peace|nap\b)\b/) || has(/^(deal|peace|truce|friends|pls|please)$/)) return done('peace');
    // 7. Questions about cards held, threats, who will attack
    if (has(/\b(counter|counterspell|counterspells|negate|cancel|mana leak)\b/) && has(/\b(do you|you have|you hold|you got|got a|have you|any|holding|hold a|hold any|are you holding|you packing|got any)\b/)) return done('askCounter');
    if (has(/\b(removal|kill spell|wrath|sweeper|board wipe|boardwipe|removal spell|destroy spell|doom blade|swords)\b/) && has(/\b(do you|you have|you hold|you got|got a|have you|any|holding|hold a|hold any|are you holding|you packing|got any)\b/)) return done('askRemoval');
    if (has(/\b(whos winning|who is winning|whos ahead|who is ahead|whos the biggest|who is the biggest|biggest threat|whos the threat|who is the threat|who should i (worry|watch|attack|kill|target)|who do i (worry|watch|attack|kill|target)|who to (attack|kill|watch|target)|most dangerous|scariest|who is scariest|whos strongest|who is strongest)\b/)) return done('askThreat');
    if (has(/\b(will you attack me|are you (going to |gonna )?attack(ing)? me|you (going to |gonna )?attack me|going to attack me|gonna attack me|coming for me|attacking me|attack me (next|this|soon)|are you (going to |gonna )?hit me|will you hit me|am i your target|am i the target|you targeting me|are you after me|going after me)\b/)) return done('askAttack');
    // 8. A draw (to the table)
    if (!has(/\b(draw (a|an|the|some|two|three|\d+) (card|cards)|draw step|draw phase|draws a card)\b/) && words.length <= 8 && has(/\b(draw|call it a draw|tie game|stalemate|agree to a draw|offer a draw|end in a draw|end this in a draw|go for a draw)\b/) && !has(/\b(you|your) draw\b/)) return done('draw');
    // 9. Greetings
    if (has(/^(gg|good game|ggs|gg ez|ggwp|gg wp)$/) && !/wp|well played|ez/.test(n0)) return done('gg');
    // 10. Compliments and taunts
    const comp = /\b(well played|wp|gg wp|ggwp|nice play|nice one|nice move|good play|good move|great play|great move|good one|good job|gj|nicely done|well done|well played|impressive|clever|smart play|smart move|big brain|respect|that was good|that was great|that was nice|love that|love this|loved that|awesome|amazing|beautiful|brilliant|well deserved|fair play|nice deck|great deck|cool deck|nice board|nice combo|good deck|you are good|youre good|youre great|youre the best|youre awesome|youre amazing|youre smart|youre clever|good luck with that|thank you|thanks|ty)\b/;
    const taunt = /\b(youre going down|going down|you suck|sucks|trash|garbage|scrub|loser|noob|newbie|bad|terrible|dumb|stupid|idiot|rekt|get rekt|ez|easy game|too easy|pathetic|weak|cry|crybaby|bozo|clown|worst|useless|hopeless|donkey|fool|moron|lame|boring|cheater|try harder|you will lose|youll lose|youre done|youre dead|youre finished|im coming for you|coming for you|ill crush you|ill destroy you|prepare to die|bow down|lol|lmao|haha|hahaha|heh|rofl)\b/;
    if (has(comp) && !has(taunt)) return done('compliment');
    if (has(taunt)) return done('taunt', {}, /\b(lol|lmao|haha|hahaha|heh|rofl)\b/.test(s) && !has(/\b(you|your|youre)\b/) ? 0.5 : 1);
    if (has(comp)) return done('compliment');
    if (has(/^(gg|good game|ggs)\b/) || has(/\b(good game)\b/)) return done('gg');
    // 11. Hello and good luck
    if (has(/\b(hi|hello|hey|yo|sup|howdy|greetings|hiya|heya|hola|good luck|gl|hf|have fun|glhf|gl hf|goodluck|good morning|good evening|good afternoon|whats up|how are you|how are things|how you doing|how is it going|nice to meet you|welcome|pleasure)\b/)) return done('hello');
    // 12. Weak signals: a deal word, a bare name, a question about attacking
    if (has(/\b(deal|bargain|trade|offer|agree|agreement|truce|friends|friendly)\b/)) return done('peace', {}, 0.6);
    return done('unknown', {}, 0);
}

// Phrases the quick buttons send (they go through the same parser, so a button and the typed words always agree)
const BC_QUICK = [
    ['🕊️ Peace?', 'Peace?'],
    ['✋ Hands off', 'Hands off my stuff'],
    ['⚔️ Gang up…', 'Gang up on'],
    ['❓ Will you attack me?', 'Will you attack me?'],
    ['👏 Nice play', 'Nice play']
];

if (typeof module !== 'undefined' && module.exports) module.exports = { botChatParse, bcNorm, bcFix, BC_INTENTS, BC_POD_ONLY, BC_QUICK };
