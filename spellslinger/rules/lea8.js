// Spellslinger Duels - rules pack lea8 (2026-12-24): Limited Edition Alpha, batch 8. Engine: 15zz-lea8.js (CMD ids start with lea_).
clx('{2}, {T}: Put a mire counter on target non-Swamp land. That land is a Swamp for as long as it has a mire counter on it. Activate only during your upkeep.', (R, m, ctx) => {
    const a = act(R, ctx.line, '{2}, {T}', [cmd('lea_mire', { target: 'perm', filter: 'lea_nonswamp' })]); a.upkeepOnly = true;
});
clx('When ~ is put into a graveyard from the battlefield, at the beginning of each of your upkeeps for the rest of the game, remove all mire counters from a land that a mire counter was put onto with ~ but that a mire counter has not been removed from with ~.', R => { R.trig.push({ ev: 'toGy', effects: [cmd('lea_tombGone')] }); });
clx('{0}: The next 1 damage that would be dealt to ~ this turn is dealt to its owner instead. Only ~\'s owner may activate this ability.', (R, m, ctx) => {
    act(R, ctx.line, '{0}', [cmd('lea_incarnate')]).leaOwner = 'holds';
    const b = act(R, ctx.line, '{0}', [cmd('lea_incarnate')]); b.leaOwner = 'away'; b.oppOnly = true; // someone else controls it: its owner still may
});
clx('When ~ dies, its owner loses half their life, rounded up.', R => { R.trig.push({ ev: 'dies', effects: [cmd('lea_incarnateDies')] }); });
const LEA_VESUVAN = 'At the beginning of your upkeep, you may have this creature become a copy of target creature, except it doesn\'t copy that creature\'s color and it has this ability.';
clx('You may have ~ enter as a copy of any creature on the battlefield, except it doesn\'t copy that creature\'s color and it has "At the beginning of your upkeep, you may have ~ become a copy of target creature, except it doesn\'t copy that creature\'s color and it has this ability."', R => {
    R.clone = { what: 'creature', keepColor: true, may: true, addText: () => LEA_VESUVAN };
});
clx('At the beginning of your upkeep, you may have ~ become a copy of target creature, except it doesn\'t copy that creature\'s color and it has this ability.', R => { R.trig.push({ ev: 'upkeep', effects: [cmd('lea_vesuvan', { target: 'creature' })] }); });
registerRules({ name: 'lea8', effects: [], triggers: [], examples: [] });
