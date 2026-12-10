// The bot-chat parser (spellslinger/16i-bot-chat.js): 80+ phrases -> intent, addressee, target and turns. No browser needed: `node tests/botchat_parse.js`.
'use strict';
const { botChatParse } = require('../spellslinger/16i-bot-chat.js');
const players = [
    { seat: 1, aliases: ['marcus', 'guan yu', 'guan'] },
    { seat: 2, aliases: ['sarah', 'sarah the sharp', 'atraxa'] },
    { seat: 3, aliases: ['leo', 'leonin'] }
];
const cards = ['sol ring', 'lightning bolt', 'serra angel'];
// [text, intent, to, x, n]  (to / x / n omitted = not checked; picker recipient given as the 6th item)
const T = [
    ['peace', 'peace'], ['Peace?', 'peace'], ['peeace?', 'peace'], ['PEACE PLEASE', 'peace'], ['truce', 'peace'], ['truce?', 'peace'], ['ceasefire', 'peace'],
    ["don't attack me", 'peace'], ['dont attack me please', 'peace'], ['do not attack me', 'peace'], ['leave me alone', 'peace'], ['can we make a deal?', 'peace'], ['deal?', 'peace'],
    ['peace for 3 turns', 'peace', null, null, 3], ['peace for one turn', 'peace', null, null, 1], ['truce for three turns?', 'peace', null, null, 3], ['peace for a full round', 'peace', null, null, 3],
    ['Marcus, peace?', 'peace', 1], ['marcus peace for 3 turns', 'peace', 1, null, 3], ['Guan Yu, truce?', 'peace', 1], ['Sarah: dont attack me', 'peace', 2],
    ['hands off', 'spare'], ['hands off my stuff', 'spare'], ['leave my creatures alone', 'spare'], ["don't target my permanents", 'spare'], ['dont touch my commander', 'spare'], ['spare my lands', 'spare'],
    ['Leo, hands off my creatures', 'spare', 3],
    ['gang up on Marcus', 'pact', null, 1], ['help me kill Marcus', 'pact', null, 1], ['attack Sarah with me', 'pact', null, 2], ["let's both hit Leo", 'pact', null, 3], ['take out Marcus with me', 'pact', null, 1],
    ['Sarah, help me kill Marcus', 'pact', 2, 1], ['Leo gang up on Sarah', 'pact', 3, 2],
    ['alliance against Marcus', 'alliance', null, 1], ['team up vs Leo', 'alliance', null, 3], ['be my ally', 'alliance'], ['Sarah, alliance against Leo?', 'alliance', 2, 3], ['lets work together', 'alliance'],
    ["don't counter my spells", 'restraint'], ['no counterspells please', 'restraint'], ['dont counterspell my commander', 'restraint'], ['Marcus, no counterspells', 'restraint', 1],
    ['do you have a counterspell?', 'askCounter'], ['got any counters?', 'askCounter'], ['are you holding a counterspell', 'askCounter'], ['Leo, do you hold a counter?', 'askCounter', 3],
    ['do you have removal?', 'askRemoval'], ['got any removal', 'askRemoval'], ['are you holding a wrath?', 'askRemoval'], ['Sarah do you have removal', 'askRemoval', 2],
    ["who's winning?", 'askThreat'], ['whos the biggest threat', 'askThreat'], ['who should I attack?', 'askThreat'], ['who is ahead', 'askThreat'], ['biggest threat?', 'askThreat'],
    ['will you attack me?', 'askAttack'], ['are you going to attack me', 'askAttack'], ['are you coming for me', 'askAttack'], ['Marcus, will you attack me next turn?', 'askAttack', 1], ['am I your target?', 'askAttack'],
    ["you're going down", 'taunt'], ['trash', 'taunt'], ['you suck', 'taunt'], ['get rekt', 'taunt'], ['noob', 'taunt'], ['ez', 'taunt'], ['Marcus you are terrible', 'taunt', 1], ['lol you are so bad', 'taunt'], ['LOL', 'taunt'],
    ['nice play', 'compliment'], ['well played', 'compliment'], ['gg wp', 'compliment'], ['wp', 'compliment'], ['good move', 'compliment'], ['Nice deck, Sarah!', 'compliment', 2], ['that was awesome', 'compliment'], ['thanks', 'compliment'],
    ['draw?', 'draw'], ['call it a draw', 'draw'], ["let's agree to a draw", 'draw'], ['how about a draw', 'draw'],
    ['what does Sol Ring do?', 'cardInfo'], ['explain Lightning Bolt', 'cardInfo'], ["what's Serra Angel?", 'cardInfo'],
    ['hi', 'hello'], ['hello everyone', 'hello'], ['good luck', 'hello'], ['glhf', 'hello'], ['hey Marcus', 'hello', 1], ['have fun', 'hello'], ['gg', 'gg'], ['good game', 'gg'], ['ggs', 'gg'],
    ['help', 'help'], ['what can I say?', 'help'], ['what can i type', 'help'],
    ['asdkjh', 'unknown'], ['the weather is nice', 'unknown'], ['', 'unknown'], ['???', 'unknown'], ['🙂', 'unknown'], ['I tapped three lands', 'unknown'],
    ['peace 🕊️', 'peace'], ['PeAcE', 'peace'], ['Marcus!!! peace!!!', 'peace', 1],
    ['why did you attack me?', 'askWhy'], ['why me?', 'askWhy'], ['Marcus, why are you attacking me', 'askWhy', 1], ['what did I do to you?', 'askWhy'], ['why did you target me', 'askWhy'],
    ['peace for 2 turns', 'peace', null, null, 2], ['truce for two turns', 'peace', null, null, 2],
    ["don't attack me and I won't counter your spells", 'combo'], ['peace and no counterspells', 'combo'], ['Marcus, truce and no counterspells between us', 'combo', 1],
    ["attack me and I'll wrath the board", 'threat'], ["if you attack me you'll regret it", 'threat'], ["Sarah, touch me and I will destroy your commander", 'threat', 2],
    // the picker's recipient is the addressee when no name is typed
    ['peace?', 'peace', 2, null, 1, 2], ['gang up on Marcus', 'pact', 2, 1, 1, 2], ['nice play', 'compliment', 3, null, 1, 3]
];
let fail = 0, n = 0;
for (const [text, intent, to, x, turns, picker] of T) {
    n++;
    const r = botChatParse(text, { players, cards, to: picker === undefined ? null : picker });
    const bad = [];
    if (r.intent !== intent) bad.push(`intent ${r.intent} (want ${intent})`);
    if (to !== undefined && to !== null && r.to !== to) bad.push(`to ${r.to} (want ${to})`);
    if (x !== undefined && x !== null && r.x !== x) bad.push(`x ${r.x} (want ${x})`);
    if (turns !== undefined && turns !== null && r.n !== turns) bad.push(`n ${r.n} (want ${turns})`);
    if (bad.length) { fail++; console.log(`FAIL  ${JSON.stringify(text)}: ${bad.join(', ')}`); }
}
// determinism: the same words, the same answer
const a = JSON.stringify(botChatParse('Marcus, peace for 3 turns', { players })), b = JSON.stringify(botChatParse('Marcus, peace for 3 turns', { players }));
n++; if (a !== b) { fail++; console.log('FAIL  the parser is not deterministic'); }
// rude words are flagged but still parsed
const rd = botChatParse('peace you damn bot', { players }); n++; if (!rd.rude || rd.intent !== 'peace') { fail++; console.log('FAIL  rude flag', rd); }
console.log(`${n - fail}/${n} parser checks passed`);
process.exit(fail ? 1 : 0);
