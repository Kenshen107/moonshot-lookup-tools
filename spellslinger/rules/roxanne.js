// Spellslinger Duels - rules pack: Roxanne, Starfall Savant Gruul deck (2026-12-07, owner pasted the list).
// Wordings only; engine pieces are in 15zo-roxanne.js (CMD ids start with rx_). Uses cl / clx / cmd / act from rules/cmdr.js.
// Line text must use the reader's "~" form.
// Autumn Willow, Harmony: land creatures make an extra {G}
clx('Whenever you tap a land creature for mana, add an additional {G}.', R => { R.rxLandCreatureG = true; });
// David and Carol Marcus, Creators / Spatial Anomaly: the New Planet token from the Grizzlegom deck
clx('When ~ enter, create a tapped Planet land token named New Planet with "{T}: Add one mana of any color."', R => { R.etb.push(cmd('gz_planet')); });
clx('{4}{R}, {T}, Sacrifice ~: It deals 2 damage to target creature. Create a tapped Planet land token named New Planet with "{T}: Add one mana of any color."', (R, m, ctx) => { act(R, ctx.line, '{4}{R}, {T}, Sacrifice ~', [cmd('rx_spatial', { target: 'creature' })]); });
// Overlord of the Hauntwoods
clx('Whenever ~ enters or attacks, create a tapped colorless land token named Everywhere that is every basic land type.', R => { R.etb.push(cmd('rx_everywhere')); R.trig.push({ ev: 'attacks', fn: 'selfAttacks', effects: [cmd('rx_everywhere')] }); });
// Rok-Tahk, Budding Scientist
clx('Creatures you control have "{T}: Add {G}{G}."', R => { R.rxCreatureGG = true; });
clx('When ~ enters, create Murf, a legendary 0/1 green Ooze Slug creature token with indestructible.', R => { R.etb.push({ t: 'token', n: 1, p: 0, q: 1, name: 'green Ooze Slug', named: 'Murf', legendary: true, kw: ['indestructible'] }); });
// Storm King's Thunder (X)
clx('When you next cast an instant or sorcery spell this turn, copy that spell 97 times. You may choose new targets for the copies.', R => { R.spell = [cmd('rx_storm', { n: 'X' })]; });
