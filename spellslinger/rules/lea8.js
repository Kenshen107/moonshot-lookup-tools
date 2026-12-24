// Spellslinger Duels - rules pack lea8 (2026-12-24): Limited Edition Alpha / Beta, batch 8: the ante cards. Engine: 15zz-lea8.js (CMD ids start with lea8_).
// Contract from Below, Darkpact, Demonic Attorney (rule 407).
clx("Remove ~ from your deck before playing if you're not playing for ante.", R => { R.lea8Ante = true; });
clx('Discard your hand, ante the top card of your library, then draw seven cards.', R => { R.spell = [cmd('lea8_contract')]; });
clx('You own target card in the ante. Exchange that card with the top card of your library.', R => { R.spell = [cmd('lea8_darkpact')]; R.lea8Tgt = 'ante'; });
clx('Each player antes the top card of their library.', R => { R.spell = [cmd('lea8_attorney')]; });
registerRules({ name: 'lea8', effects: [], triggers: [], examples: [] });
