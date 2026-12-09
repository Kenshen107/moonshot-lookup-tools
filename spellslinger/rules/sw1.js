// Spellslinger Duels - rules pack sw1 (2026-12-10, first sweep round after `node tests/sweep.js`: wordings that block several cards by themselves).
// Engine pieces: spellslinger/15zr-sw1.js. Whole-line readers (cl / clx from rules/cmdr.js).
//   - Baldur's Gate lands: "As ~ enters, choose a color other than <color>." (the existing chosen-color mana does the rest; Black Dragon Gate, Citadel Gate...)
//   - "{T}: Add {B} or {R}. Activate only if ~ entered this turn or if you control a basic land." (Dark Fortress, Gathering Place...): R.mana.cond
//   - Leeches: "White spells you cast cost {W} more to cast." (Alabaster Leech, Derelor...): R.selfColorTax, added to your own spells of that color
//   - Surge {cost}: an alternative cost when you have cast another spell this turn (Boulder Salvo...). Surge costs with X are left unread.
const SW1_COL = { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' };
cl(/^As ~ enters, choose a color other than (white|blue|black|red|green)\.$/, (R, m) => { R.chooseColor = true; R.chooseColorNot = SW1_COL[m[1]]; });
cl(/^\{T\}: Add (\{[WUBRG]\} or \{[WUBRG]\})\. Activate only if ~ entered this turn or if you control a basic land\.$/, (R, m) => {
    const p = parseManaProduce(m[1]); if (p) { p.cond = 'sw1BasicOrNew'; R.mana = p; }
});
cl(/^(White|Blue|Black|Red|Green) spells you cast cost \{([WUBRG])\} more to cast\.$/, (R, m) => { R.selfColorTax = { color: SW1_COL[m[1].toLowerCase()], pip: m[2] }; });
cl(/^Surge ((?:\{[0-9WUBRGC]\})+)$/, (R, m) => {
    const c = parseCost(m[1]);
    if (!c.odd && !c.x) R.alt = { mana: c, life: 0, exile: null, cond: 'sw1 you cast another spell this turn', text: `pay ${m[1]} (surge: you've cast another spell this turn)` };
});
