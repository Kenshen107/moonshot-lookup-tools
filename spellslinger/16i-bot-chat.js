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

const BC_INTENTS = ['peace', 'spare', 'pact', 'alliance', 'restraint', 'askCounter', 'askRemoval', 'askThreat', 'askAttack', 'askWhy', 'combo', 'threat', 'taunt', 'compliment', 'draw', 'cardInfo', 'hello', 'gg', 'help', 'unknown'];
// Which intents need a table of three or more (deals and the draw offer), as in the 🤝 Deals and 🗣️ Ask dialogs
const BC_POD_ONLY = new Set(['peace', 'spare', 'pact', 'alliance', 'restraint', 'askThreat', 'draw', 'askWhy', 'combo', 'threat']);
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
    if (m) { const v = /^\d+$/.test(m[1]) ? Number(m[1]) : words[m[1]]; return v >= 3 ? 3 : v === 2 ? 2 : 1; }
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
    // 3b. A threat from the person ("attack me and I'll wrath the board") and a two-part deal ("don't attack me and I won't counter your spells")
    if (!has(/\b(dont|do not|never) (attack|hit|touch|hurt) me\b/) && has(/\b(attack me and|if you attack me|touch me and|hit me and|come at me and|try me and|attack me ill|attack me and ill|attack me youll|dare you to attack me)\b/) && has(/\b(ill|i will|youll|you will|wrath|destroy|sweep|counter|kill|punish|regret|pay)\b/)) return done('threat');
    if (has(/\b(counter|counterspell|counterspells|countering)\b/) && has(/\b(peace|truce|dont attack me|do not attack me|leave me alone|dont hit me|spare me)\b/) && has(/\b(and|plus|also|then|in exchange|if|while|we both)\b/)) return done('combo');
    // 4. Not countering my spells
    if (has(/\b(counter|counterspell|counterspells|counterspelling|countering)\b/) && has(/\b(dont|do not|no|not|never|stop|hold off|spare|without|wont|promise)\b/) && !has(/\b(do you|you have|you hold|you got|have you|any|holding)\b/)) return done('restraint');
    // 5. Hands off my permanents
    if (has(/\b(hands off|leave my \w+( \w+)? alone|dont target|do not target|dont touch|spare my|leave my (creatures|stuff|permanents|things|board|lands|commander|cards)|dont kill my|dont destroy my|dont remove my|keep your hands off|no targeting)\b/)) return done('spare');
    // 6. Peace
    if (has(/\b(peace|truce|ceasefire|cease fire|non aggression|nonaggression|armistice|dont attack me|do not attack me|dont hit me|dont hurt me|dont kill me|leave me alone|spare me|let me live|lets be friends|be friends|make a deal|a deal|deal\?|deal$|pact of peace|nap\b)\b/) || has(/^(deal|peace|truce|friends|pls|please)$/)) return done('peace');
    if (has(/\b(why did you (attack|hit|target|go after|pick|choose)|why me|why are you (attacking|hitting|targeting|after) me|why do you (keep )?(attack|hit|target)|why (attack|hit|target) me|why did you do that to me|what did i do to you|whats your problem with me|why my)\b/)) return done('askWhy');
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


// ======================================================================================================================================
// Everything below needs the page and the game (it is skipped when the file is loaded by node for the parser test).
// ======================================================================================================================================
const BC_NEED = typeof document !== 'undefined' && typeof G !== 'undefined';

// ---- Who can talk, and to whom
// Chat with the bots is on in any game with a computer seat, in the lab never, in autoplay never; one device with two people (hotseat without a room) stays quiet, as table talk always was.
function bcLocal() { return BC_NEED && !!G && !G.over && (!AUTOPLAY || !!window.__TEST) && !(window.__LAB) && !G.hotseat && G.players.some(P => P.isAI); }
function bcMySeat() { return G && G.hotseat && G.hotseat.live ? LIVE.seat : 0; }
function bcBots(from) { return (G ? G.players : []).filter(P => P.isAI && !P.out && P.i !== from); }
function bcPlayersCtx(from) {
    return (G ? G.players : []).filter(P => P.i !== from).map(P => {
        const nameFull = (P.name || '').toLowerCase(), first = nameFull.split(',')[0].trim(), aliases = [first, P.char ? P.char.name : ''].filter(Boolean);
        const cm = typeof playerCmdr === 'function' ? playerCmdr(P) : null; // the commander's name and its first word ("Atraxa")
        if (cm && cm.name) { aliases.push(cm.name); aliases.push(String(cm.name).split(/[ ,]/)[0]); }
        if (P.command && P.command[0] && P.command[0].card) { const n = P.command[0].card.name || ''; aliases.push(n); aliases.push(n.split(/[ ,]/)[0]); }
        aliases.push('player ' + (P.i + 1), 'seat ' + (P.i + 1));
        return { seat: P.i, aliases: [...new Set(aliases.map(a => String(a).toLowerCase().trim()).filter(a => a.length >= 3))], out: !!P.out };
    });
}
function bcCardsCtx() { const s = new Set(); (G ? G.players : []).forEach(P => { (P.bf || []).forEach(o => o.card && s.add(o.card.name.toLowerCase())); (P.command || []).forEach(o => o.card && s.add(o.card.name.toLowerCase())); }); return [...s]; }
function bcParse(text, from, to) { return botChatParse(text, { players: bcPlayersCtx(from), cards: bcCardsCtx(), to: to === '' || to === undefined || to === null ? null : Number(to) }); }

// ---- The chat list: everything said, by people and bots, in one place
function bcLog(from, to, text) {
    if (!text) return;
    if (typeof liveChatAdd === 'function') liveChatAdd({ from, to: to === undefined ? undefined : to, text, at: Date.now() }, true);
}
// Called by botSay: what a bot says also goes in the chat list, from that seat
function bcBotLine(P, text) { if (typeof LIVE !== 'undefined' && LIVE.fast) return; if (bcLocal() || (G && G.hotseat && G.hotseat.live && !G.over)) bcLog(P.i, undefined, text); }
function bcSystem(text) { bcLog(-1, undefined, text); }

// ---- What each intent does. Every one calls what the 🤝 Deals dialog, the 🗣️ Ask dialog and the emote buttons already call, so the game changes the same way.
const BC_ASK_OK = intent => intent !== 'unknown' && intent !== 'help';
const BC_ASK = { askCounter: 'counter', askRemoval: 'removal', askThreat: 'threat', askAttack: 'attack' };
const BC_DEAL_NAME = { peace: 'peace', spare: 'hands off', pact: 'gang up', alliance: 'alliance', restraint: 'restraint' };
function bcUsed() { return G.askUsed && G.askUsed.turn === G.turn ? G.askUsed.n : 0; }
// Applies one parsed message from seat `from`. Runs on every browser at the same point of the game (online) or at once (solo), so it uses no random numbers and no page state.
// Returns the record of what happened: { ok, reason, deal }.
function botChatApply(d, from) {
    const V = G && G.players[from];
    if (!V || G.over) return { ok: false, reason: 'no game' };
    const intent = d.intent, small = G.players.length < 3;
    const res = { ok: false, reason: '', deal: null };
    const bots = bcBots(from);
    if (intent === 'overhear') { const X = G.players[d.x]; if (X && X.isAI && !X.out && X !== V) say(X, 'overheard', 'angry', { foe: nm(V) }, `heard${from}`); return { ...res, ok: true }; }
    if (intent === 'help') { bcSystem(bcHelpText()); return { ...res, ok: true }; }
    // the bots that were spoken to: the named or picked one; with nobody named, every bot for table-wide things, the only bot in a duel, otherwise ask who
    const wide = ['peace', 'spare', 'draw', 'hello', 'gg'].includes(intent);
    let targets = d.to != null ? bots.filter(B => B.i === d.to) : wide || bots.length === 1 ? bots : [];
    if (!targets.length) {
        if (d.to != null && !G.players[d.to]) { res.reason = 'nobody'; return res; }
        if (d.to != null) { res.reason = 'human'; return res; } // spoken to a person: only the chat shows it
        bcSystem('Who are you talking to? Pick a name above the box, or start with it ("Marcus, peace?").'); res.reason = 'who'; return res;
    }
    if (intent === 'draw') {
        if (G.players.some(P => !P.isAI && !P.out && P.i !== from)) { bcSystem('Draws between people are settled in the chat. The computer players cannot answer for them.'); res.reason = 'people'; return res; }
        const before = G.over; if (typeof offerDraw === 'function') offerDraw(V); res.ok = !before && !!G.over; res.reason = 'draw'; return res;
    }
    for (const B of targets) {
        if (BC_POD_ONLY.has(intent) && small) { say(B, 'chatDuel', 'calm', { foe: nm(V) }, null); res.reason = 'duel'; continue; }
        if (['pact', 'alliance'].includes(intent)) {
            const X = G.players[d.x];
            if (X && X.isAI && !X.out && X !== B && X !== V) say(X, 'overheard', 'angry', { foe: nm(V) }, `heard${from}`); // the one being named hears it
            if (!X || X.out || X === V || X === B) { say(B, 'chatConfused', 'calm', { foe: nm(V) }, null); bcSystem(`Against whom? Try: "${intent === 'pact' ? 'gang up on' : 'alliance against'} ${(G.players.find(P => P !== V && P !== B && !P.out) || V).name.split(',')[0]}".`); res.reason = 'target'; continue; }
        }
        if (typeof dealsRelevant === 'function' && ['peace', 'spare', 'pact', 'alliance', 'restraint'].includes(intent) && !dealsRelevant(B, V)) { // deals only matter when something is at stake (07h-deal-tension.js): say so in the bot's voice
            say(B, 'noTension', 'calm', { foe: nm(V) }, null); res.reason = 'tension'; res.deal = intent; continue;
        }
        if (intent === 'peace' && d.n === 2) { const r = bcPeaceFor(B, V, 2); res.ok = r.ok; res.reason = r.reason; res.deal = 'peace2'; }
        else if (intent === 'combo') { const r = bcCombo(B, V); res.ok = r.ok; res.reason = r.reason; res.deal = 'combo'; }
        else if (intent === 'threat') { const r = bcThreat(B, V); res.ok = r.ok; res.reason = r.reason; res.deal = 'threat'; }
        else if (intent === 'peace') { const r = d.n >= 3 && typeof proposeDeal2 === 'function' ? proposeDeal2(V, B, 'peace3') : proposeDeal(V, B, 'peace'); if (r.counter && !V.isAI) bcCounterOffer(B, V, r.counter); res.ok = !!r.ok; res.reason = r.reason || ''; res.deal = d.n >= 3 ? 'peace3' : 'peace'; }
        else if (intent === 'spare') { const r = proposeDeal(V, B, 'spare'); res.ok = !!r.ok; res.reason = r.reason || ''; res.deal = 'spare'; }
        else if (intent === 'pact') { const r = proposeDeal(V, B, 'pact', d.x); res.ok = !!r.ok; res.reason = r.reason || ''; res.deal = 'pact'; }
        else if (intent === 'alliance') { const r = proposeDeal2(V, B, 'alliance', d.x); if (r.counter && !V.isAI) bcCounterOffer(B, V, r.counter); res.ok = !!r.ok; res.reason = r.reason || ''; res.deal = 'alliance'; }
        else if (intent === 'restraint') { const r = proposeDeal2(V, B, 'restraint'); if (r.counter && !V.isAI) bcCounterOffer(B, V, r.counter); res.ok = !!r.ok; res.reason = r.reason || ''; res.deal = 'restraint'; }
        else if (BC_ASK[intent]) {
            if (intent === 'askThreat' && small) { say(B, 'chatDuel', 'calm', { foe: nm(V) }, null); res.reason = 'duel'; continue; }
            const used = bcUsed();
            if (used >= ASK_MAX) { say(B, 'tooSoon', 'annoyed', { foe: nm(V) }, null); res.reason = 'limit'; continue; }
            G.askUsed = { turn: G.turn, n: used + 1 };
            const a = botAnswer(B, V, BC_ASK[intent]);
            log(`🗣️ ${you(V) ? 'You ask' : `${nm(V)} asks`} ${who(B)}: ${QUESTIONS.find(x => x[0] === BC_ASK[intent])[1]}`);
            botSay(B, a.mood, a.text, null); res.ok = true;
        }
        else if (intent === 'askWhy') { res.ok = bcWhy(B, V); }
        else if (intent === 'taunt' || intent === 'compliment') { const r = emote(B.i, intent, from); res.ok = r !== false; if (!res.ok) res.reason = 'limit'; }
        else if (intent === 'gg' || intent === 'hello') { if (!bcMemory(B, V)) say(B, intent === 'gg' ? 'ggReply' : 'intro', 'cheerful', { foe: nm(V) }, intent === 'hello' ? `chat${from}` : null); res.ok = true; }
        else if (intent === 'cardInfo') { const c = bcCardText(d.card); if (c) { botSay(B, 'calm', c, null); res.ok = true; } else say(B, 'chatConfused', 'calm', { foe: nm(V) }, null); }
        else { say(B, 'chatConfused', 'calm', { foe: nm(V) }, null); bcSystem('The bots understand things like: ' + BC_SUGGEST.join(' · ')); res.reason = 'unknown'; }
        if (d.say && (res.ok ? 1 : 0) === d.pre && BC_ASK_OK(intent) && !bcAiContradicts(bcAiClean(d.say), res.ok)) {
            if (typeof LIVE !== 'undefined' && LIVE.chat && LIVE.chat.length && LIVE.chat[LIVE.chat.length - 1].from === B.i && !LIVE.chat[LIVE.chat.length - 1].offer && !LIVE.chat[LIVE.chat.length - 1].counter) LIVE.chat.pop();
            botSay(B, res.ok ? 'calm' : 'annoyed', bcAiClean(d.say), null); // replace the canned line with the AI's line when it matches the outcome
        }
        if (!res.ok && ['peace', 'spare', 'pact', 'alliance', 'restraint', 'combo'].includes(intent) && res.reason !== 'tension' && res.reason !== 'target' && res.reason !== 'duel') bcMemory(B, V, true); // a bot with a grudge says why
        if (d.rude && intent !== 'unknown') say(B, 'chatRude', 'annoyed', { foe: nm(V) }, `rude${from}`);
    }
    renderGame();
    return res;
}
const BC_SUGGEST = ['peace?', 'hands off my stuff', 'gang up on <name>', 'will you attack me?', 'do you have a counterspell?', "who's the biggest threat?", 'nice play'];
// "Why did you attack me?" answers from what the bot's attack choice stored (07-ai.js aiPickDefender, P.lastWhy). The reason is the real one, never a guess.
const BC_WHY = { lethal: 'whyLethal', pact: 'whyPact', doomed: 'whyDoomed', poison: 'whyPoison', archenemy: 'whyArchenemy', weak: 'whyWeak', revenge: 'whyRevenge', threat: 'whyThreat', open: 'whyOpen' };
function bcWhy(B, V) {
    const w = B.lastWhy;
    if (!w || G.turn - w.turn > G.players.length * 2) { say(B, 'whyNone', 'calm', { foe: nm(V) }, null); return false; }
    const T = G.players[w.defender];
    if (!T || T === V) { say(B, BC_WHY[w.reason] || 'whyThreat', w.reason === 'revenge' ? 'angry' : 'calm', { foe: nm(V), card: nm(V) }, null); return true; }
    say(B, 'whyOther', 'calm', { foe: nm(V), card: nm(T) }, null);
    return true;
}
// ---- Phase 6: deeper personalities
// A peace that lasts two of the person's turns ("peace for 2 turns"): scored like the three-turn one, made with its own length
function bcPeaceFor(B, V, len) {
    if (dealBetween(V.i, B.i, 'peace')) { say(B, 'peaceNo', 'annoyed', { foe: nm(V) }, null); return { ok: false, reason: 'already' }; }
    const r = dealScore2(B, V, 'peace3');
    if (r.score >= 1) { makeDeal(V, B, 'peace', null, { len }); say(B, 'peaceYes', 'calm', { foe: nm(V) }, null); return { ok: true, reason: '' }; }
    dealStats().declined++; botSay(B, 'annoyed', r.reason, null);
    return { ok: false, reason: r.reason };
}
// "Don't attack me and I won't counter your spells": a peace and a restraint in one. Both are scored first; the bot takes both, or only the peace, or neither.
function bcCombo(B, V) {
    if (dealBetween(V.i, B.i, 'peace') || dealBetween(V.i, B.i, 'restraint')) { say(B, 'peaceNo', 'annoyed', { foe: nm(V) }, null); return { ok: false, reason: 'already' }; }
    const a = dealScore(B, V, 'peace'), b = dealScore2(B, V, 'restraint');
    if (a.score >= 1 && b.score >= 1) { makeDeal(V, B, 'peace'); makeDealKind(V, B, 'restraint'); say(B, 'comboYes', 'calm', { foe: nm(V) }, null); return { ok: true, reason: '' }; }
    if (a.score >= 1) { makeDeal(V, B, 'peace'); say(B, 'comboPartial', 'calm', { foe: nm(V) }, null); return { ok: true, reason: b.reason, partial: true }; }
    dealStats().declined++; botSay(B, 'annoyed', a.reason, null);
    return { ok: false, reason: a.reason };
}
// A threat from the person ("attack me and I'll wrath the board"). A bot only takes it seriously when it can see something behind it (three or more open mana, a trusted player), judged by a hash of the turn
// and seats, never by looking at a hand. If it does, it leaves them alone until their next turn, a peace the bot keeps and the person can still break.
function bcThreat(B, V) {
    const real = openMana(V) >= 3, believes = real && (bcHash(G.turn, B.i, V.i) % 100) < 60 + 10 * Math.max(-3, Math.min(3, trustOf(B, V)));
    if (believes && !dealBetween(V.i, B.i, 'peace')) { makeDeal(V, B, 'peace'); say(B, 'threatHeeded', 'worried', { foe: nm(V) }, null); return { ok: true, reason: '' }; }
    say(B, real ? 'threatShrug' : 'threatEmpty', real ? 'smug' : 'scheming', { foe: nm(V) }, null);
    B.grudge = B.grudge || {}; B.grudge[V.i] = (B.grudge[V.i] || 0) + 0.5;
    return { ok: false, reason: real ? 'unmoved' : 'no mana' };
}
// Memory across games: a bot that remembers the person (profile.rivals, saved with the profile on this device) says so. Only in a game on one screen: online every browser holds
// its own profile, and what a bot says must not depend on it.
function bcMemory(B, V, refusal) {
    if (!B.char || (G.hotseat) || typeof profile !== 'object' || !profile || !profile.rivals || V.i !== 0) return false;
    const r = profile.rivals[B.char.key]; if (!r) return false;
    if (r.grudge >= 1) { say(B, refusal ? 'memoryRefuse' : 'memoryGrudge', 'angry', { foe: 'you' }, `mem${V.i}`); return true; }
    if (r.respect >= 1 && !refusal) { say(B, 'memoryFriend', 'cheerful', { foe: 'you' }, `mem${V.i}`); return true; }
    return false;
}
// A bluff now and then, from the characters who lie (07d-lines.js CHARACTERS.lie): "I'm not holding anything" or "I've got a counterspell", whichever is false. The log tells the person afterwards
// whether it was true (pendingTip/checkTips, as with Ask). Called at the start of a computer player's turn.
function bcBluffs(P) {
    if (!G || !P.isAI || P.out || G.over || !P.char || (P.char.lie || 0) < 0.2 || G.players.length < 3) return;
    if (bcHash(G.turn, P.i, 5) % 4 !== 0) return;
    const human = G.players.find(X => !X.isAI && !X.out); if (!human) return;
    const holds = holdsAnswer(P, 'counter') && openMana(P) >= 1, lie = wouldLie(P, human), claim = lie ? !holds : holds;
    say(P, claim ? 'bluffHolding' : 'bluffEmpty', 'scheming', { foe: nm(human) }, `bluff${P.i}`);
    pendingTip({ from: P.i, to: human.i, kind: 'ask', about: P.i, claim, truth: claim === holds });
}
function bcHelpText() {
    return 'Talk to the bots in your own words. Start with a name ("Marcus, ...") or pick one. Try: ' + BC_SUGGEST.join(' · ') + '. Also: alliance against <name>, no counterspells, draw?, what does <card> do?, hi, gg. Deals and the draw offer need a table of three or more.';
}
function bcCardText(name) {
    for (const P of G.players) for (const o of [...(P.bf || []), ...(P.command || [])]) if (o.card && o.card.name.toLowerCase() === name) { const c = o.card; return `${c.name}: ${c.type || ''}. ${String(c.text || 'No rules text.').replace(/\n+/g, ' ')}`.slice(0, 260); }
    return '';
}

// ---- Sending: the same box for people and bots
// Online, anything addressed to a bot also travels as an ordered decision ({k:'talk'}), so every browser runs it at the same point of the game (16b-live.js liveStep); the words themselves go
// through the room's chat as before, so the room saves them. The parsed intent travels with it, so browsers never have to agree on parsing.
function bcSend(text, toPick) {
    text = String(text || '').trim().slice(0, 300); if (!text || !G) return false;
    const from = bcMySeat();
    const d = bcParse(text, from, toPick);
    const payload = { k: 'talk', s: from, to: d.to == null ? null : d.to, intent: d.intent, x: d.x == null ? null : d.x, n: d.n, card: d.card || null, rude: !!d.rude, text: text.slice(0, 120) };
    // Words the parser cannot place go to the AI when the person has switched it on (Phase 5). The message shows at once; the AI's reading follows within a couple of seconds, or the parser's "huh?" does.
    const B0 = payload.to != null ? G.players[payload.to] : bcBots(from).length === 1 ? bcBots(from)[0] : null;
    if (d.intent === 'unknown' && B0 && B0.isAI && !B0.out && bcAiOn()) {
        const live = !!(G.hotseat && G.hotseat.live);
        if (live) { if (!LIVE.ws || LIVE.ws.readyState !== 1) { toast('Not connected right now. Your message was not sent.'); return false; } liveSend({ t: 'say', text, ...(toPick !== '' && toPick != null ? { to: Number(toPick) } : {}) }); }
        else bcLog(from, payload.to == null ? undefined : payload.to, text);
        bcAiSend(payload, B0, from, text);
        return true;
    }
    return bcDispatch(payload, text, toPick);
}
// ---- Phase 5: free-form talk (docs/spellslinger-bot-chat-plan.md section 6). The AI (the room server's POST /api/talk, Cloudflare Workers AI through AI Gateway) only turns words into one of the
// intents above and writes the bot's reply text; the game's own code decides everything, and falls back to the parser and the lines whenever the AI is off, slow (2.5 s), over its limits or wrong.
// Online, the person's browser asks once and the answer travels inside the ordered decision (intent and reply text), so every browser does and says the same.
const BC_AI = { offUntil: 0, n: 0, g: null };
function bcAiOn() {
    if (!BC_NEED || (typeof window !== 'undefined' && window.__LAB)) return false;
    let on = false; try { on = store.get('botAi', 'off') === 'on'; } catch (e) { /* no storage */ }
    if (!on || Date.now() < BC_AI.offUntil) return false;
    if (BC_AI.g !== G) { BC_AI.g = G; BC_AI.n = 0; }
    return BC_AI.n < 40; // a cap per game on this browser (the room server has its own)
}
function bcAiToggle() {
    const on = store.get('botAi', 'off') === 'on';
    if (on) { store.set('botAi', 'off'); toast('AI talk is off. The bots use their own word list.'); liveChatToggle(false); liveChatToggle(true); return; }
    menuSheet('🧠 Understand free-form talk', `<p class="note">When a computer player does not understand what you typed, the sentence is sent to the room server, which asks Cloudflare's AI what you meant and, afterwards, for one line in the bot's voice. Nothing else about you or your game goes with it (no deck, no account name), and the server does not keep it. If the AI is off, slow or unsure, the bots use their own word list as before. It can only pick one of the things the bots already understand; it never plays for them.</p>
        <div class="menu-list"><button class="btn primary" onclick="store.set('botAi', 'on'); closeSheet(); toast('AI talk is on.'); liveChatToggle(false); liveChatToggle(true)">Turn it on</button><button class="btn" onclick="closeSheet()">Not now</button></div>`);
}
const bcAiBase = () => (window.__AI_BASE ? String(window.__AI_BASE).replace(/\/+$/, '') : typeof buildBase === 'function' ? buildBase() : '');
async function bcAiCall(body, ms) {
    const ctl = typeof AbortController === 'function' ? new AbortController() : null, timer = setTimeout(() => { if (ctl) ctl.abort(); }, ms);
    try {
        const r = await fetch(bcAiBase() + '/api/talk', { method: 'POST', body: JSON.stringify(body), signal: ctl ? ctl.signal : undefined, headers: { 'content-type': 'text/plain' } });
        if (r.status === 503 || r.status === 429) BC_AI.offUntil = Date.now() + 5 * 60000; // switched off or over its limits: leave it alone for a while
        else if (!r.ok) BC_AI.offUntil = Date.now() + 15000;
        return r.ok ? await r.json() : null;
    } catch (e) { BC_AI.offUntil = Date.now() + 60000; return null; } finally { clearTimeout(timer); }
}
// A cheap check that the line does not say the opposite of what the game did (the model was told the outcome, but may not obey): an agreeing opening after a refusal, a refusing one after a yes
const bcAiContradicts = (text, ok) => (ok ? /^\W*(no\b|nope|never|not a chance|absolutely not|forget it|i refuse|i won't|i will not)/i : /^\W*(deal\b|you have a deal|it's a deal|agreed|yes\b|yeah|sure thing|sure\b|gladly|accepted|done\b|fine, peace|peace it is)/i).test(String(text));
const bcAiClean = s => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f<>]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140);
// What the game itself will most likely answer, worked out without changing anything, so the reply text matches the outcome
function bcPreview(p, B, V) {
    try {
        if (['peace', 'spare', 'pact'].includes(p.intent) && !(G.players.length < 3)) { const r = dealScore(B, V, p.intent, p.x == null ? undefined : p.x); return { ok: r.score >= 1 && !dealBetween(V.i, B.i, p.intent), reason: r.score >= 1 ? '' : r.reason }; }
        if (['taunt', 'compliment'].includes(p.intent)) return { ok: emoteReady(B), reason: '' };
        if (BC_POD_ONLY.has(p.intent) && G.players.length < 3) return { ok: false, reason: 'there are only two players, so no deals' };
    } catch (e) { /* the preview is a hint only */ }
    return { ok: true, reason: '' };
}
// Compact, privacy-safe snapshot of the current board for AI reply context (turn, life totals, biggest creatures, active deals)
function bcAiBoard(B) {
    try {
        if (!G || !G.players) return '';
        const alive = G.players.filter(P => !P.out);
        const label = P => (P.isAI ? who(P) : (P.name || 'Player').split(',')[0].slice(0, 16));
        const life = alive.map(P => `${label(P)} ${P.life}`).join(', ');
        const big = [];
        for (const P of alive) {
            const top = (P.bf || []).filter(o => o.card && /\bCreature\b/.test(o.card.type || '')).sort((a, b) => (powOf(b) + tghOf(b)) - (powOf(a) + tghOf(a)))[0];
            if (top) big.push(`${label(P)}: ${top.card.name.split(',')[0]} (${powOf(top)}/${tghOf(top)})`);
        }
        const arch = G.arch != null && G.players[G.arch] && !G.players[G.arch].out ? ` Ahead: ${label(G.players[G.arch])}.` : '';
        const deals = (G.deals || []).filter(d => !d.over && (d.a === B.i || d.b === B.i)).slice(0, 2).map(d => `${d.type} w/${label(G.players[d.a === B.i ? d.b : d.a])}`).join(', ');
        return `Turn ${G.turn || 1}. Life: ${life}.${big.length ? ' Key creatures: ' + big.slice(0, 3).join('; ') + '.' : ''}${arch}${deals ? ' Deals: ' + deals + '.' : ''}`.slice(0, 260);
    } catch (e) { return ''; }
}
async function bcAiSend(payload, B, from, text) {
    const V = G.players[from], g = G;
    BC_AI.n++;
    const ctxPlayers = bcPlayersCtx(from), names = ctxPlayers.map(p => (p.aliases[0] || '').replace(/^./, c => c.toUpperCase())).filter(Boolean);
    const room = typeof LIVE !== 'undefined' && LIVE.code ? LIVE.code : '';
    const ch = { name: who(B), voice: B.char ? B.char.voice : '', blurb: B.char ? B.char.blurb : '', mood: (typeof botMood === 'function' ? botMood(B).mood : 'calm') };
    const intents = BC_INTENTS.filter(i => i !== 'cardInfo' || bcCardsCtx().length).filter(i => !BC_POD_ONLY.has(i) || G.players.length >= 3);
    let out = payload, usedAi = false;
    const u = await bcAiCall({ mode: 'understand', room, message: text, character: ch, intents, players: names, recent: (B.heard || []).slice(-3) }, 2500);
    if (G === g && u && typeof u.intent === 'string' && u.intent !== 'unknown' && BC_INTENTS.includes(u.intent) && intents.includes(u.intent)) {
        const target = u.target ? ctxPlayers.find(p => p.aliases.some(a => a === String(u.target).toLowerCase())) : null;
        out = { ...payload, intent: u.intent, x: target ? target.seat : null, n: [1, 2, 3].includes(u.turns) ? u.turns : 1, ai: 1 };
        usedAi = true;
        // one line in the bot's voice, written about the outcome the game will most likely reach
        const pre = bcPreview(out, B, V);
        const rp = await bcAiCall({ mode: 'reply', room, message: text, character: ch, intents, players: names, recent: (B.heard || []).slice(-3), decision: { intent: out.intent, ok: pre.ok, reason: pre.reason }, board: bcAiBoard(B) }, 2000);
        const say = rp && bcAiClean(rp.text);
        if (say && say.length >= 3) { out.say = say; out.pre = pre.ok ? 1 : 0; }
    }
    if (G !== g || G.over) return;
    bcDispatch(out, null, '');
    if (!usedAi && typeof BC_AI !== 'undefined') BC_AI.lastFallback = Date.now();
}
// Online, anything addressed to a bot also travels as an ordered decision; solo it is applied at once. `chatText` (the words as typed) goes through the room's chat so the room saves it.
function bcDispatch(payload, chatText, toPick) {
    const from = payload.s, live = !!(G.hotseat && G.hotseat.live);
    if (live && !(payload.to != null && G.players[payload.to] && G.players[payload.to].isAI) && ['pact', 'alliance'].includes(payload.intent) && payload.x != null && G.players[payload.x] && G.players[payload.x].isAI && LIVE.cfg && LIVE.cfg.pv >= 4 && LIVE.ws && LIVE.ws.readyState === 1) { // a message to a person that names a bot: that bot may answer
        if (chatText) liveSend({ t: 'say', text: chatText, ...(toPick !== '' && toPick != null ? { to: Number(toPick) } : {}) });
        liveSendDec({ ...payload, intent: 'overhear' }); return true;
    }
    const toBot = payload.to != null ? !!(G.players[payload.to] && G.players[payload.to].isAI) : (bcBots(from).length > 0 && payload.intent !== 'unknown') || bcBots(from).length === 1;
    if (live) {
        if (!LIVE.ws || LIVE.ws.readyState !== 1) { toast('Not connected right now. Your message was not sent.'); return false; }
        if (chatText) liveSend({ t: 'say', text: chatText, ...(toPick !== '' && toPick != null ? { to: Number(toPick) } : {}) });
        if (toBot && LIVE.cfg && LIVE.cfg.pv >= 4) liveSendDec(payload);
        return true;
    }
    if (chatText) bcLog(from, payload.to == null ? undefined : payload.to, chatText);
    const r = botChatApply(payload, from);
    bcRecord(payload, from, r);
    return true;
}
function bcRecord(p, from, r) {
    try { recEv({ e: 'chat', from, to: p.to, text: p.text, intent: p.intent, ...(p.ai ? { ai: 1 } : {}), x: p.x, n: p.n, ch: p.to != null && G.players[p.to] && G.players[p.to].char ? G.players[p.to].char.key : undefined, result: { ok: !!r.ok, reason: r.reason || '', deal: r.deal || null } }, G.players[from]); } catch (e) { /* records are best effort */ }
}
// Online: the decision arrived (liveStep). Same call on every browser.
function bcApplyLive(d, from) {
    const r = botChatApply(d, d.s !== undefined ? d.s : from);
    bcRecord(d, d.s !== undefined ? d.s : from, r);
}

// ---- Politics in the open (Phase 4). No random numbers: what leaks and when comes from a hash of the turn and the seats, so every browser agrees.
const bcHash = (...n) => { let h = 2166136261; n.forEach(x => { h = Math.imul(h ^ (Number(x) | 0), 16777619) >>> 0; }); return h >>> 0; };
function bcBotDeal(a, b, d) { // two computer players made a deal: one says so to the table, and a third may let it slip
    if (!G || G.over) return;
    if (d.type === 'peace' || d.type === 'spare' || d.type === 'restraint') say(a, 'openPeace', 'calm', { foe: who(b), card: who(b) }, `open${b.i}`);
    else if (d.type === 'pact' && d.x != null && G.players[d.x]) say(b, 'openPact', 'scheming', { foe: who(a), card: nm(G.players[d.x]) }, `openp${a.i}`);
    const T = G.players.filter(P => P.isAI && !P.out && P !== a && P !== b);
    if (T.length && bcHash(G.turn, a.i, b.i, d.x == null ? 9 : d.x) % 3 === 0) { const t = T[bcHash(G.turn, a.i, b.i) % T.length]; say(t, 'leakDeal', 'scheming', { foe: who(a), card: who(b) }, `leak${a.i}${b.i}`); }
}
// At the start of a person's turn, a bot they have a deal with reminds them of it (once per deal)
function bcReminders(P) {
    (G.deals || []).filter(d => !d.over && (d.a === P.i || d.b === P.i) && d.type !== 'pact').forEach(d => {
        const o = G.players[d.a === P.i ? d.b : d.a];
        if (!o || !o.isAI || o.out) return;
        d._reminded = d._reminded || {};
        if (d._reminded[P.i]) return; d._reminded[P.i] = 1;
        say(o, 'dealReminder', 'calm', { foe: nm(P) }, `remind${P.i}${d.type}`);
    });
}

// ---- Offers from the bots, answered in the chat (Phase 4). askYes (06-engine.js) hands the question here when a bot is the one asking; the buttons call the same answer function the
// modal does, so the question is carried online exactly as before (the deciding browser answers, the others wait).
const BC_OFFER = { id: 0, open: 0 };
const bcOfferOpen = () => !!(BC_OFFER.open && window.__ask);
function bcOffer(P, q, yes, no, opts) {
    if (!BC_NEED || !G || !(bcLocal() || (G.hotseat && G.hotseat.live)) || typeof liveChatHere !== 'function' || !liveChatHere() || (G.hotseat && !G.hotseat.live)) return false;
    const id = ++BC_OFFER.id; BC_OFFER.open = id;
    if (typeof liveChatAdd === 'function') liveChatAdd({ from: opts.chat, text: q, offer: id, at: Date.now() }, true);
    BC_OFFER.labels = BC_OFFER.labels || {}; BC_OFFER.labels[id] = [yes, no];
    if (!LIVE.chatOpen) liveChatToggle(true); else { liveChatDraw(); }
    if (typeof toast === 'function') toast('A bot has an offer for you. Answer it in the chat.');
    return true;
}
function bcAnswer(id, v) {
    if (BC_OFFER.open !== id || !window.__ask) return;
    BC_OFFER.open = 0; (BC_OFFER.done = BC_OFFER.done || {})[id] = v ? 'accepted' : 'declined';
    const f = window.__ask; liveChatDraw(); f(v);
}
function bcEntryButtons(e) {
    if (e.offer) {
        const d = (BC_OFFER.done || {})[e.offer], l = (BC_OFFER.labels || {})[e.offer] || ['Accept', 'No'];
        if (d) return ` <em class="lc-done">(${d})</em>`;
        if (BC_OFFER.open !== e.offer) return ' <em class="lc-done">(expired)</em>';
        return ` <span class="lc-btns"><button type="button" class="btn small primary" onclick="bcAnswer(${e.offer}, true)">✔ ${esc(l[0])}</button> <button type="button" class="btn small" onclick="bcAnswer(${e.offer}, false)">✖ ${esc(l[1])}</button></span>`;
    }
    if (e.counter && e.forSeat === bcMySeat() && !(BC_OFFER.countered || {})[e.n || e.at]) return ` <span class="lc-btns"><button type="button" class="btn small primary" onclick="bcCounterTake(${e.at})">✔ Take it</button></span>`;
    return '';
}
// A bot's smaller deal (counterFor) is offered as a button; taking it sends the same message as typing it
const BC_COUNTER_INTENT = { peace: 'peace', spare: 'spare', pact: 'pact' };
function bcCounterOffer(B, V, c) {
    const label = { peace: 'peace until your next turn', spare: "hands off each other's permanents", pact: `a gang-up on ${c.x != null ? nm(G.players[c.x]) : 'someone'}` }[c.type];
    if (!label || !BC_COUNTER_INTENT[c.type]) return;
    if (typeof liveChatAdd === 'function') liveChatAdd({ from: B.i, text: `Instead I'd take ${label}.`, counter: { intent: BC_COUNTER_INTENT[c.type], to: B.i, x: c.x == null ? null : c.x }, forSeat: V.i, at: Date.now() + (bcCounterOffer.n = (bcCounterOffer.n || 0) + 1) }, true);
}
function bcCounterTake(at) {
    const e = LIVE.chat.find(x => x.at === at && x.counter); if (!e) return;
    (BC_OFFER.countered = BC_OFFER.countered || {})[at] = true; liveChatDraw();
    bcDispatch({ k: 'talk', s: bcMySeat(), to: e.counter.to, intent: e.counter.intent, x: e.counter.x, n: 1, card: null, rude: false, text: `(took ${nm(G.players[e.counter.to])}'s counter-offer)` }, null);
}

// ---- The panel's pieces (16h-live-chat.js draws the panel; these fill it in)
function bcQuickHTML() {
    return BC_QUICK.map(([label, text]) => `<button type="button" class="btn small" onclick="bcQuick(${JSON.stringify(text).replace(/"/g, '&quot;')})">${label}</button>`).join('') + '<button type="button" class="btn small" onclick="bcDeals()">📋 My deals</button>';
}
function bcQuick(text) {
    const inp = document.getElementById('liveChatIn'); if (!inp) return;
    if (/^gang up on$/i.test(text)) { inp.value = 'Gang up on '; inp.focus(); return; } // needs a name: leave it for the person to finish
    inp.value = text; liveChatSend();
}
function bcDeals() {
    if (!G) return;
    const v = G.players[bcMySeat()], ds = typeof dealsOf === 'function' ? dealsOf(v.i) : [];
    bcSystem(ds.length ? 'Your deals: ' + ds.map(d => { const o = G.players[d.a === v.i ? d.b : d.a]; return `${DEAL_TYPES[d.type].name} with ${nm(o)}${d.type === 'pact' ? ` against ${nm(G.players[d.x])}` : ''}`; }).join('; ') + '.' : 'You have no deals right now.');
}
// The button that replaces 🤝 Deals and 🗣️ Ask in the opponent strip (owner, 2026-12-10)
function bcTalkButtonHTML(mine) {
    return `<button type="button" class="pod-chip pod-act" onclick="liveChatToggle(true)" title="Talk to the bots: make deals, ask questions, taunt, compliment. Type in your own words."><b>💬<span class="lbl"> Talk</span></b>${mine ? `<span class="pod-badge">${mine}</span>` : ''}</button>`;
}

// ---- New lines for the chat (shared by every character for now; per-character voices come next, see docs/spellslinger-bot-chat-plan.md section 2.3)
if (BC_NEED && typeof TALK !== 'undefined') {
    const add = (ev, arr) => { const t = TALK[ev] = TALK[ev] || {}; t._ = (t._ || []).concat(arr); };
    add('chatConfused', ["Sorry, I didn't catch that. Try asking for peace, or whether I'm holding a counterspell.", "I'm not sure what you mean. Type help and I'll list what I understand.", "Say that again, a bit plainer? I know deals, questions, taunts and compliments.", "That one went over my head. Try something like peace, or who's winning.", "Hm? I only follow table talk: deals, questions, a taunt or a kind word.", "I lost the thread. Ask me for a deal, or ask what I'm holding.", "Not sure what you're after. Try a name and a deal, like peace for three turns.", "Could you put that another way? Type help for ideas.", "I don't follow. Deals and questions I can do. Riddles, not so much.", "Come again? Peace, hands off, gang up, or a question. Pick one.", "That didn't parse for me. Type help and I'll show you what works.", "I'm listening, but I don't understand. Try a short deal or a question."]);
    add('ggReply', ["Good game. We're not done yet, though.", "Thanks. Let's see how it ends.", "Good game to you too. Keep playing.", "Likewise. Good luck at the end of it.", "Good game so far. I'm enjoying this table.", "Ha, thanks. Save the gg for the final turn.", "Appreciated. May the best deck win.", "Good game. I'll remember the manners.", "Thanks. Back to the board.", "Same to you. The game isn't over yet."]);
    add('noTension', ["There's nothing to deal over right now.", "Nothing is going on that needs a deal. Ask me again when something is.", "We're both fine for now. No deal needed.", "I see no reason to deal at the moment. Ask when the table heats up.", "Nobody is threatening anybody yet. A deal would be pointless.", "Come back when somebody's about to win. Then we'll talk.", "There's no pressure on me, so there's nothing to bargain with.", "Not yet. Deals are for when the table gets tense.", "Right now a deal means nothing. Ask me again later.", "Nothing to deal over. Play your game and ask again if that changes."]);
    add('tooSoon', ["Give me a minute. I just answered you.", "Not so fast. Ask me again in a few turns.", "I've said enough for now. Ask again later.", "One thing at a time. Try again in a few turns.", "You've asked plenty this turn. Let me think.", "I'm not in the mood to talk again yet.", "Too many questions. I'll answer next turn.", "Easy. Give it a few turns before you ask me again.", "Hold on. I'm busy with the game.", "Let me play first. Ask me again later."]);
    add('chatDuel', ["It's only the two of us, so there's nobody to deal about. Just play.", "A deal needs a third player. In a duel we just fight.", "No deals in a duel. One of us wins, and that's that.", "There's nobody else at this table to bargain over. Let's just play.", "With two players there's nothing to trade. Fight on.", "Peace in a duel means a draw, and I don't do those. Play on.", "No deals here. It's a duel. Cards decide it.", "There's only you and me, so there's nobody to ask about. Play on."]);
    add('whyNone', ["I haven't gone after you lately.", "Not that I recall. You're not my target.", "I haven't attacked you. Yet.", "I don't know what you mean. I haven't touched you."]);
    add('whyOther', ["I went after {card}, not you.", "You weren't my target. {card} was.", "That was {card}'s problem, not yours.", "I picked {card} this time."]);
    add('whyLethal', ["You were in lethal range. I took the kill.", "I could finish you, so I tried.", "You were low enough to take out. Nothing personal.", "It was a kill. I had to."]);
    add('whyPact', ["We had a deal against you. I kept my word to them.", "I promised to go after you. A deal's a deal.", "I'm in a gang-up on you. That's why.", "I made a pact. You were the target."]);
    add('whyDoomed', ["I can't win this one, so I chose who I like least. That's you.", "I'm out of this, so I picked a side. Not yours.", "I'm done winning. I'm picking favorites now.", "I can't win, so I decided who does."]);
    add('whyPoison', ["You carry the most poison counters. I'm finishing it.", "You're already poisoned. Easy to finish.", "Those counters make you the closest to dead.", "Poison made you the target."]);
    add('whyArchenemy', ["You're the one running away with the game.", "You're the archenemy. Everyone's after you.", "You're far ahead. Somebody has to stop you.", "You're the biggest problem at this table."]);
    add('whyWeak', ["You were the weakest. Easy pickings.", "You were low on life. That's all.", "I go after whoever's closest to dead. That was you.", "You looked the easiest to knock out."]);
    add('whyRevenge', ["You hurt me first. I remember.", "This is for what you did to me.", "You went after me. Now we're even.", "I keep score. You owed me."]);
    add('whyThreat', ["You had the biggest board. Nothing personal.", "You were the biggest threat on the table.", "You looked the most dangerous. So I hit you.", "It's just the numbers. You were the threat."]);
    add('whyOpen', ["You were open. My creatures could get through.", "I looked at the whole table, and you had the fewest blockers in my way.", "The other attacks were worse. Yours was the door left unlocked.", "I'd have lost creatures anywhere else. You were the clean swing."]);
    add('openPeace', ["{card} and I have an understanding.", "I've made peace with {card}. Just so you all know.", "{card} and I won't be bothering each other.", "Consider {card} and me at peace."]);
    add('openPact', ["{foe} and I are going after {card}.", "I'm with {foe}. {card} is our problem.", "{foe} and I have agreed on {card}. Fair warning.", "We're teaming up on {card}, {foe} and I."]);
    add('leakDeal', ["I hear {foe} and {card} have made a deal.", "{foe} and {card} look awfully friendly all of a sudden.", "Something's going on between {foe} and {card}.", "Funny how {foe} and {card} stopped fighting."]);
    add('dealReminder', ["Remember our deal, {foe}.", "A deal's a deal, {foe}. I'm holding up my end.", "We have an arrangement, {foe}. Don't forget it.", "I'm keeping my word, {foe}. You keep yours."]);
    add('overheard', ["I heard that.", "I can hear you, you know.", "Talking about me, {foe}? Careful.", "Plotting right in front of me. Bold."]);
    add('chatRude', ["Language! There's no need for that.", "Watch your mouth. I can hear you.", "Charming. Keep it clean, please.", "I'll pretend I didn't hear that. Mind your language.", "Language, please. We're all friends here. Mostly.", "Rude. I'll remember that.", "That was uncalled for. Say it nicely."]);
}


// ---- Each character's own words for the chat (the shared lines above stay as the fallback). Voice rules: Marcus and Trevor never use "!", Sam shouts, Leo stays in the story,
// Trevor counts, Brenda and Arthur think about money and status (tests/suites/dialogue.js checks all of it).
if (BC_NEED && typeof addVoice === 'function') {
    addVoice('greg', {
        chatConfused: ["Sorry, buddy, I lost you there. Try asking for peace.", "Huh? Say it plain for me. I'm a simple guy.", "Not sure what you mean. Type help and I'll show you what I get.", "You lost me. Deals and questions, I can do those."],
        ggReply: ["Good game, buddy. Still got a few turns to go.", "Thanks! Same to you. Let's keep it fun.", "Ha, gg. Save some for the end.", "Appreciate it. Good luck out there."],
        noTension: ["Nothing's going on that needs a deal, friend. Ask me later.", "We're all friendly right now. No deal needed.", "Not yet, buddy. Ask when it gets tense.", "I don't see why we'd need one right now."],
        tooSoon: ["Hold on, buddy, I just talked to you.", "Give me a turn or two and ask again.", "Easy there. One thing at a time.", "Let me play a bit first, okay?"],
        chatDuel: ["Just you and me, pal. No deals, we just play.", "There's nobody to deal about in a duel. Let's fight.", "No deals with two of us, buddy. Cards decide it.", "Only two seats here. Just play, friend."],
        chatRude: ["Hey, easy on the language, buddy.", "That's not nice, pal. Let's keep it friendly.", "Whoa, watch it. We're all having fun here.", "Come on, buddy. No need for that."]
    });
    addVoice('marcus', {
        chatConfused: ["I don't follow.", "Say that plainly.", "Unclear. Try again.", "That means nothing to me."],
        ggReply: ["Noted. It isn't over.", "Premature.", "Save it for the end.", "Good game. Not finished."],
        noTension: ["Nothing to deal over.", "No pressure. No deal.", "Not yet. Ask later.", "There is nothing at stake."],
        tooSoon: ["Not again so soon.", "Later.", "You have asked enough.", "Wait a turn."],
        chatDuel: ["Two players. No deals.", "There is nobody to deal about.", "A duel has no politics.", "Just play."],
        chatRude: ["Noted. I remember.", "Language. I'll remember it.", "Unnecessary.", "That was crude."]
    });
    addVoice('sarah', {
        chatConfused: ["Ooh, I have no idea what that means! Try a deal?", "Wait, what? Say it another way, I want to understand!", "Huh! You lost me, but I'm intrigued. Type help!", "I love it, but I don't get it. Peace? A question?"],
        ggReply: ["Aw, gg! The best part is still coming!", "Thank you! Wasn't that fun?", "Ha, gg! Let's see what happens next!", "Good game! I can't wait for the weird stuff."],
        noTension: ["Nothing's happening yet, so no deal! Ask me when it gets spicy!", "It's too calm for a deal right now!", "Not yet! Wait for something dramatic.", "No reason for a deal yet. Let's see what happens!"],
        tooSoon: ["Whoa, one at a time! Ask me in a bit.", "Give me a turn, I'm thinking about my combo!", "Slow down, I'm all talked out for now!", "Later! I'm busy being clever."],
        chatDuel: ["It's just us two, so no deals! Fight!", "No deal in a duel, silly! Just the two of us!", "Only two seats! Nobody to bargain over!", "A duel has no deals! Let's just play!"],
        chatRude: ["Whoa, language! That was harsh!", "Hey! That's not very nice!", "Ooh, rude! Let's keep it clean!", "Yikes, watch your mouth!"]
    });
    addVoice('leo', {
        chatConfused: ["The page makes no sense to me. Say it another way.", "That line isn't in my story. Try a deal, or a question.", "A strange chapter. What are you asking?", "The tale loses me here. Type help for the plot."],
        ggReply: ["Good game, but the story isn't over. The next chapter awaits.", "Thank you. The final page isn't written yet.", "Save the applause for the last act.", "Well met, friend. The curtain hasn't fallen."],
        noTension: ["There's no plot to bargain over yet. Ask when the story turns.", "The villain hasn't shown himself. No deal yet.", "No conflict yet, so no deal. Ask in a later chapter.", "The story hasn't turned. A deal would be hollow."],
        tooSoon: ["Not yet. Let this chapter breathe.", "The scene needs a moment. Ask again later.", "Patience. A tale can't be rushed.", "Let me turn the page first."],
        chatDuel: ["It's a duel, hero against hero. No deals in this tale.", "Only two in this story. No bargain to be struck.", "A duel is a one-chapter tale. Fight on.", "There's no third character to scheme about. Just play."],
        chatRude: ["Even a villain keeps his manners. Mind your language.", "That doesn't belong in any story I'd tell.", "Crude words ruin the chapter.", "Watch your tongue. This tale has standards."]
    });
    addVoice('trevor', {
        chatConfused: ["I count zero matches for that sentence. Try again.", "That is 1 message I cannot parse. Try a deal or a question.", "Not recognized. Type help for the list of 15 things I understand.", "I need a clearer request. Technically that was not one."],
        ggReply: ["Good game. For the record, it is turn 1 of many.", "Noted. 0 of the required turns are left to say that.", "Thank you. Statistically it is too early for gg.", "Acknowledged. The count isn't final."],
        noTension: ["I count 0 reasons for a deal right now.", "By the numbers, nothing is at stake. No deal.", "The math doesn't support a deal yet.", "No risk, no reward. Ask again later."],
        tooSoon: ["I answered you 1 moment ago. Wait a few turns.", "You have used your allowance. Try again later.", "Rule of thumb: one request per round. Wait.", "I count too many requests. Later."],
        chatDuel: ["A duel is 2 players. A deal needs 3. No deal.", "Two seats, 0 third parties. Nothing to deal about.", "Technically a deal needs a third player. We have none.", "The count is 2. I need at least 3."],
        chatRude: ["For the record, that language is noted.", "I counted that as 1 rude word. Please stop.", "Technically that was uncalled for.", "Unnecessary. Item noted."]
    });
    addVoice('sam', {
        chatConfused: ["WHAT? Say that again, faster!", "I don't get it! Ask for a deal or something!", "Huh?! Type help, I'm too busy to guess!", "Come on, say it plain! I've got a game to win!"],
        ggReply: ["GG! We're not done though, keep going!", "Yeah, good game! Now hurry up and play!", "GG, but it's NOT over!", "Thanks! Now let's smash some stuff!"],
        noTension: ["No deal! Nothing's even happening!", "Why would I deal now?! Nothing's going on!", "Ask me when it matters!", "There's no reason for a deal yet!"],
        tooSoon: ["Not again! I JUST answered you!", "Stop asking, I'm busy playing!", "Wait your turn!", "Later! Let me play!"],
        chatDuel: ["It's a duel! No deals, just fight!", "Only two of us! Nothing to deal about!", "No deals in a duel! Play already!", "Just us two! Smash it out!"],
        chatRude: ["Hey! Watch your mouth!", "Oh, I'll remember THAT!", "Language! Rude!", "Seriously?! Say it nicely!"]
    });
    addVoice('arthur', {
        chatConfused: ["I'm afraid I don't follow. Do be clearer.", "Pardon? Speak plainly, there's a good fellow.", "That is quite beyond me. Type help, if you must.", "An odd request. Try a deal, or a proper question."],
        ggReply: ["Good game. Though the finest cards are still in my hand.", "Thank you. It remains a very expensive game.", "Kind of you, but premature.", "Well said. The good part is ahead."],
        noTension: ["There's nothing worth dealing over just yet.", "A deal now would be beneath us both. Ask later.", "Nothing of value is at stake. No deal.", "I don't bargain over trifles."],
        tooSoon: ["Do give me a moment. You've had my time.", "Patience. A gentleman is not rushed.", "Later, please. I've said my piece.", "One audience at a time. Ask me later."],
        chatDuel: ["Two players. A deal would be rather pointless.", "There's no third party worth a bargain. We simply play.", "A duel, I'm afraid. No deals at this table.", "We're only two. Nothing to arrange."],
        chatRude: ["How terribly crude. Mind your language.", "That is beneath the table's dignity.", "Rubbish language. Please refrain.", "I paid good money for better company."]
    });
    addVoice('brenda', {
        chatConfused: ["I'm not paying attention to that. Try a deal or a question.", "That cost me a minute and I got nothing. Say it clearly.", "Not sure what you want. Type help, it's free.", "Don't waste my words. Ask for peace or a tip."],
        ggReply: ["Good game. Don't spend it all yet.", "Thanks. Save the compliments, they're free but I count them.", "gg. Let's not waste what's left.", "Appreciate it. It's not over, and I want my money's worth."],
        noTension: ["There's nothing worth paying for yet. No deal.", "A deal now is a waste. Ask later.", "Why trade anything when nothing's happening? Not yet.", "No deal. It would be spare change for both of us."],
        tooSoon: ["I just answered you. Words aren't free.", "Ask again in a bit. I'm saving my breath.", "Not so fast. You already got your answer for the price.", "Later. I'm budgeting my words."],
        chatDuel: ["Two players, nothing to trade. Just play.", "A deal costs a third player. We don't have one.", "No bargain in a duel. Save your breath.", "Nobody else to spend on. Play."],
        chatRude: ["That language isn't worth the breath you spent on it.", "Rude. It cost you nothing, and it shows.", "Keep it clean. It's free to be polite.", "I won't forget that. I keep receipts."]
    });
    addVoice('luke', {
        chatConfused: ["Heh, no idea what that was. Try again?", "You got me. What do you actually want?", "Ha, I'm lost. Type help, it'll be fun.", "That was a good one. I understood none of it."],
        ggReply: ["Gg! Or is it? Heh.", "Thanks! Don't relax yet.", "Aww, nice of you. Watch your back.", "Good game! Keep smiling."],
        noTension: ["Nothing's happening, so nothing to deal over. Heh.", "Why deal now? It's all smiles.", "No deal yet. Ask me when it's spicy.", "Not yet, friend. Where's the fun in it?"],
        tooSoon: ["Slow down, I'm still grinning at the last one.", "Later, friend. I need a minute.", "You're asking a lot. Maybe I'll answer next turn.", "Ha, not right now."],
        chatDuel: ["Just the two of us, friend. No deals, just a grin.", "A duel? Nobody to scheme with. Shame.", "Heh, no deals in a duel. Play on.", "Two seats. Nothing to bargain over."],
        chatRude: ["Ooh, spicy. I'll remember that, with a smile.", "Heh. Language, friend.", "Careful. Smiling is free, but so is revenge.", "That's rude. I like it, but still."]
    });
}


// ---- Phase 6 lines: shared first, then each character's own (voice rules as above)
if (BC_NEED && typeof TALK !== 'undefined') {
    const add = (ev, arr) => { const t = TALK[ev] = TALK[ev] || {}; t._ = (t._ || []).concat(arr); };
    add('comboYes', ["Fair trade. I won't attack you, and neither of us counters the other.", "Deal, both halves. Peace and no counterspells.", "I can live with that. Peace, and I keep my counters to myself.", "Both parts, yes. We leave each other alone."]);
    add('comboPartial', ["I'll take the peace, but I'm keeping my counterspells.", "Peace, yes. The counterspell part, no.", "I won't attack you. I won't promise about my spells.", "Half a deal: peace, but my spells are my own business."]);
    add('threatHeeded', ["Okay, okay. I'll leave you alone this turn.", "You've got the mana for it. I'll back off.", "Fine. I won't test you right now.", "That sounded real. I'll hold back."]);
    add('threatShrug', ["You've got the mana, but I'm not scared.", "Big talk. I'll take my chances.", "Go ahead and try it.", "I've heard threats before. Still not moved."]);
    add('threatEmpty', ["With nothing open? Cute.", "You can't back that up. I can see your mana.", "That's a bluff. I can count your lands.", "No mana, no threat."]);
    add('memoryGrudge', ["I remember you from last time. I haven't forgotten.", "You again. I remember what you did.", "We have history, you and I. It isn't pleasant.", "Last game still stings. Remember that."]);
    add('memoryRefuse', ["After last time? No.", "You burned me before. The answer is no.", "I remember how this went last game. No deal.", "Not after what you did. Ask someone else."]);
    add('memoryFriend', ["Good to see you again. You played fair last time.", "I remember you. You kept your word.", "Back again? You were fair to me before. Good.", "You dealt straight with me last game. I haven't forgotten."]);
    add('bluffEmpty', ["I'm not holding anything, you know.", "Hands empty here. Nothing to fear from me.", "I've got nothing. Honestly.", "Don't worry about my hand. There's nothing in it."]);
    add('bluffHolding', ["I might be holding a counterspell. Just saying.", "I've got something up my sleeve.", "Careful what you cast. I'm holding something.", "I wouldn't bet on that resolving."]);
}
if (BC_NEED && typeof addVoice === 'function') {
    addVoice('greg', {
        whyArchenemy: ["Buddy, you're way ahead. Somebody's gotta stop you.", "Nothing personal, pal. You're just running the table."], whyRevenge: ["You hit me first, buddy. I'm just returning it.", "It's payback, friend. I forgive fast, but not that fast."], whyLethal: ["You were low, buddy. I had to take the shot.", "Sorry, pal. It was lethal."],
        dealReminder: ["We've got a deal, buddy. I'm sticking to it.", "Remember our deal, friend. I'm keeping mine."], overheard: ["Hey, I can hear you, buddy.", "I'm right here, pal."], leakDeal: ["Looks like {foe} and {card} are getting cozy.", "{foe} and {card} are suddenly pals, huh?"],
        memoryGrudge: ["I remember last game, buddy. That wasn't fun for me.", "We've got some history, friend. I'm still a little sore."], threatHeeded: ["Okay, buddy, you've got me. I'll stay home.", "Fine, pal. I'll let this one go."], comboYes: ["Sure thing, buddy. No attacks, no counters.", "Deal, friend. Both halves."], openPeace: ["Hey everybody, {card} and I are good. No fighting.", "{card} and I shook on it, folks."]
    });
    addVoice('marcus', {
        whyArchenemy: ["You are ahead. That is why.", "Largest threat. Simple."], whyRevenge: ["You owed me.", "I keep a ledger."], whyLethal: ["It was lethal.", "You were low. I took it."],
        dealReminder: ["Our deal stands.", "I keep my word. Do you."], overheard: ["I heard that.", "Noted, {foe}."], leakDeal: ["{foe} and {card}. Interesting.", "{foe} and {card} stopped fighting. Curious."],
        memoryGrudge: ["I remember last game.", "We have history. I keep records."], threatHeeded: ["Understood. I will wait.", "Very well. Not this turn."], comboYes: ["Both. Agreed.", "Peace and restraint. Accepted."], openPeace: ["{card} and I are at peace.", "An understanding with {card}."]
    });
    addVoice('sarah', {
        whyArchenemy: ["You're doing the coolest thing and it's scary! Somebody had to stop you!", "You're so far ahead, it's wild! I had to!"], whyRevenge: ["You totally got me before! So now this!", "Revenge is weirdly fun, honestly!"], whyLethal: ["You were so low! I couldn't resist!", "A kill! I'm so sorry, it was too good!"],
        dealReminder: ["Remember our deal! I'm being so good about it!", "We made a deal! I'm keeping mine, are you?"], overheard: ["Ooh, I heard that!", "Wait, are you talking about me?!"], leakDeal: ["Ooh, {foe} and {card} are up to something!", "Did {foe} and {card} just make a secret deal?!"],
        memoryGrudge: ["I remember last game, and I'm still kind of mad!", "We have history! Not the fun kind!"], threatHeeded: ["Ooh, okay! You sound serious! I'll wait!", "Fine, fine! I'll behave this turn!"], comboYes: ["Both! That's so neat! Deal!", "Peace and no counterspells! I love it!"], openPeace: ["{card} and I are friends now! Yay!", "Me and {card}? Totally at peace!"]
    });
    addVoice('leo', {
        whyArchenemy: ["Every tale needs someone to stop the villain. Today, that's you.", "You grew too mighty. The story demands a reckoning."], whyRevenge: ["You wrote this chapter yourself, when you struck me.", "A wrong must be answered. That is the plot."], whyLethal: ["The final blow was open. A hero takes it.", "You were at the last page. I turned it."],
        dealReminder: ["Our pact is written, {foe}. I'll honor it.", "A promise is a promise in any story."], overheard: ["The walls have ears, {foe}. So do I.", "I heard that. The plot thickens."], leakDeal: ["A secret pact, {foe} and {card}. The plot thickens.", "{foe} and {card} share a secret chapter, it seems."],
        memoryGrudge: ["I remember our last tale, and how it ended. Badly.", "We have a past, you and I. A bitter chapter."], threatHeeded: ["A bold line, hero. I'll let this scene pass.", "Very well. The curtain stays down this turn."], comboYes: ["A fair bargain, both clauses. So it is written.", "Peace and restraint. The pact is sealed."], openPeace: ["{card} and I have signed a truce. A quiet chapter.", "A truce with {card}, for this act."]
    });
    addVoice('trevor', {
        whyArchenemy: ["You lead by a margin of more than 1 player. Correction was required.", "The numbers say you lead by a wide gap. It had to be you."], whyRevenge: ["I have you at 4 grudge points. Logged.", "You owed me 1 favor. I collected."], whyLethal: ["You were in lethal range. It was a 1 attack kill.", "The math was 1 swing from the end of you."],
        dealReminder: ["Our deal has 1 more turn on the clock, {foe}.", "For the record, we have a deal. I am counting."], overheard: ["I heard that. For the record, 100 percent of it.", "I counted every word, {foe}."], leakDeal: ["{foe} and {card} have made 1 deal. I counted.", "By my count, {foe} and {card} stopped fighting."],
        memoryGrudge: ["I have 1 record of you from last game. It is not flattering.", "My notes from last time are not kind."], threatHeeded: ["By my count you have the mana. I will hold off.", "Statistically that threat was credible. I will wait."], comboYes: ["Two items, both accepted: peace and restraint.", "Item 1, peace. Item 2, restraint. Agreed."], openPeace: ["For the record, {card} and I are at peace for 1 turn.", "I count 1 truce: {card} and me."]
    });
    addVoice('sam', {
        whyArchenemy: ["You're WAY ahead! Somebody's gotta smash you!", "You're winning too hard! Not on my watch!"], whyRevenge: ["You hit me first! So here we are!", "Payback! You started it!"], whyLethal: ["You were almost dead! I had to finish it!", "A kill was open! Of course I took it!"],
        dealReminder: ["We have a DEAL, {foe}! Don't forget it!", "Remember our deal! I'm sticking to it!"], overheard: ["I HEARD that!", "Hey! I'm right here!"], leakDeal: ["{foe} and {card} are teaming up! I knew it!", "Why are {foe} and {card} suddenly so friendly?!"],
        memoryGrudge: ["I REMEMBER you from last game! Not happy!", "We've got history! And it's not good!"], threatHeeded: ["Okay, okay! I'll wait! This turn only!", "Fine! You've got the mana! I'll chill!"], comboYes: ["Both! Peace and no counters! Deal!", "Yep, both parts! Let's go!"], openPeace: ["{card} and I are cool! No fighting!", "Me and {card}? Peace! Now play!"]
    });
    addVoice('arthur', {
        whyArchenemy: ["You have rather overreached, I'm afraid. Someone had to bring you down.", "You are far too ahead for a gentleman's game."], whyRevenge: ["You insulted my collection. I do not forget.", "A slight must be repaid, at fair market value."], whyLethal: ["You were within reach. One does not waste a finishing blow.", "A kill, at last. Quite a bargain."],
        dealReminder: ["Our arrangement stands, {foe}. A gentleman keeps his word.", "A deal is a deal, {foe}. I honor mine."], overheard: ["I do hear everything said at this table.", "Quite audible, {foe}. Do continue."], leakDeal: ["{foe} and {card} appear to have an arrangement.", "Something is brewing between {foe} and {card}, I'd wager."],
        memoryGrudge: ["I remember our last game. It cost me dearly.", "We have a history, you and I. An expensive one."], threatHeeded: ["Hmph. Very well, I shall hold off this turn.", "I shall withdraw, for now. Do not push your luck."], comboYes: ["Peace and restraint, both. A civilized arrangement.", "Agreed on both counts. How refreshingly civil."], openPeace: ["{card} and I have reached an understanding, naturally.", "A civilized truce with {card}, I assure you."]
    });
    addVoice('brenda', {
        whyArchenemy: ["You've got more stuff than the rest of us combined. Somebody has to even it out.", "You're swimming in cards. Time to share the cost."], whyRevenge: ["You cost me a fortune last turn. I'm collecting.", "I keep receipts. You owed me."], whyLethal: ["It was lethal, and a kill is free value.", "You were low. Cheapest win I'll ever get."],
        dealReminder: ["We shook on it, {foe}. A deal costs nothing to keep.", "Our deal's still on. I'm not wasting it."], overheard: ["I heard that. Eavesdropping is free.", "Talk is cheap, {foe}, but I listen."], leakDeal: ["{foe} and {card} struck a bargain. I can smell it.", "{foe} and {card} suddenly split the cost of peace, looks like."],
        memoryGrudge: ["I remember what you cost me last game.", "Last time you wasted my money. I haven't forgotten."], threatHeeded: ["Okay, that costs me too much. I'll hold off.", "Not worth the risk this turn. I'll wait."], comboYes: ["Two for the price of one, fine: peace and no counters.", "Both halves, and it costs nobody anything. Deal."], openPeace: ["{card} and I split the peace. No cost to either of us.", "A cheap truce with {card}, and a good one."]
    });
    addVoice('luke', {
        whyArchenemy: ["You're winning, friend! It's no fun for the rest of us.", "Heh, you're ahead. Somebody's gotta spoil it."], whyRevenge: ["You tickled me earlier, friend. Now I tickle back.", "Heh, payback. It's only fair."], whyLethal: ["You were so close to dead. How could I not?", "A kill! Heh, I couldn't help myself."],
        dealReminder: ["Remember our deal, friend. Smile and keep it.", "We have a deal, heh. Don't forget your end."], overheard: ["Heh, I heard that, friend.", "Whispering about me? Cute."], leakDeal: ["Heh, {foe} and {card}. What are you two cooking?", "{foe} and {card} suddenly friends. How suspicious."],
        memoryGrudge: ["Heh, I remember you from last time. We have unfinished business.", "We've met. I haven't forgotten, friend."], threatHeeded: ["Ooh, scary. Fine, I'll wait, heh.", "Okay, okay. I'll behave this turn."], comboYes: ["Heh, both? Fine. Peace and no counters, friend.", "Both halves, sure. I'm feeling generous."], openPeace: ["{card} and I are best friends now, heh.", "Peace with {card}, folks. Totally sincere."]
    });
}

if (typeof module !== 'undefined' && module.exports) module.exports = { botChatParse, bcNorm, bcFix, BC_INTENTS, BC_POD_ONLY, BC_QUICK };
