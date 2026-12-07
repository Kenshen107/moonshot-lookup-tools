// Spellslinger Duels - wording normalizer (2026-12-07, step 3 of the reader cleanup).
// Older printings word the same rule differently ("enters the battlefield tapped" / "enters tapped"). Rewriting each variant to its
// current Oracle wording once, before any rule looks at the text, means a rule is written once instead of once per wording.
// Only rules-equivalent rewrites go here (Oracle itself dropped "the battlefield" from "enters" in 2024). Add a row to NORMALIZE
// with a short note; tests/suites/normalize.js checks every row with its example.
const NORMALIZE = [
    // [pattern, replacement, example in, example out]
    [/\benters the battlefield\b/g, 'enters', '~ enters the battlefield tapped.', '~ enters tapped.'],
    [/\benter the battlefield\b/g, 'enter', 'Whenever a creature enter the battlefield', 'Whenever a creature enter']
];
function normalizeOracle(text) {
    for (const [re, to] of NORMALIZE) text = text.replace(re, to);
    return text;
}

// Cards whose rules text calls them by a name that is not the front of their card name (replaced by ~ before any rule looks at the text).
const CARD_NAME_ALIASES = {
    'Commander Raffi Musiker': ['Commander Musiker'],
    'Dr. Leonard "Bones" McCoy': ['Dr. McCoy']
};
