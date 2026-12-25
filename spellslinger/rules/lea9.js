// Spellslinger Duels - rules pack lea9 (2026-12-24): Limited Edition Alpha / Beta, batch 8: the ante cards. Engine: 15zz-lea9.js (CMD ids start with lea9_).
// Contract from Below, Darkpact, Demonic Attorney (rule 407).
clx("Remove ~ from your deck before playing if you're not playing for ante.", R => { R.lea9Ante = true; });
clx('Discard your hand, ante the top card of your library, then draw seven cards.', R => { R.spell = [cmd('lea9_contract')]; });
clx('You own target card in the ante. Exchange that card with the top card of your library.', R => { R.spell = [cmd('lea9_darkpact')]; R.lea9Tgt = 'ante'; });
clx('Each player antes the top card of their library.', R => { R.spell = [cmd('lea9_attorney')]; });
registerRules({ name: 'lea9', effects: [], triggers: [], examples: [] });
