// Spellslinger Duels - rules pack lea1 (2026-12-23): Limited Edition Alpha, batch 1. Engine: 15zz-lea1.js (CMD ids start with lea_).
const lea1Trig = (ev, id, extra, cx) => R => { R.trig.push({ ev, ...(extra || {}), effects: [cmd(id, cx)] }); };
clx('Destroy all Plains.', R => { R.spell = [{ t: 'wipe', how: 'destroy', what: 'Plains' }]; });
clx('Destroy all Islands.', R => { R.spell = [{ t: 'wipe', how: 'destroy', what: 'Islands' }]; });
clx('Enchant enchantment', R => { R.aura = true; R.auraTarget = 'enchantment'; });
// Cursed Land, Warp Artifact, Feedback
cl(/^At the beginning of the upkeep of enchanted (?:land|artifact|enchantment)'s controller, ~ deals 1 damage to that player\.$/, lea1Trig('upkeep', 'lea_hostDamage', { who: 'host' }));
clx('At the beginning of each player\'s upkeep, ~ deals damage to that player equal to the number of Swamps they control.', lea1Trig('upkeep', 'lea_karma', { who: 'each' }));
clx('Whenever enchanted land becomes tapped, ~ deals 2 damage to that land\'s controller.', lea1Trig('tapped', 'lea_venom', { fn: 'lea_venom' }));
clx('Whenever a Forest an opponent controls becomes tapped, you gain 1 life.', lea1Trig('tapped', 'lea_lifetap', { fn: 'lea_lifetap' }));
// Cockatrice, Thicket Basilisk: one trigger for each non-Wall creature it blocks or is blocked by
clx('Whenever ~ blocks or becomes blocked by a non-Wall creature, destroy that creature at end of combat.', R => {
    R.trig.push({ ev: 'blocked', fn: 'lea_gaze', effects: [] }, { ev: 'blocks', fn: 'lea_gaze', effects: [] });
});
clx('At the beginning of your upkeep, ~ deals 8 damage to you unless you pay {G}{G}{G}{G}.', lea1Trig('upkeep', 'lea_forceOfNature'));
clx('At the beginning of your upkeep, sacrifice a creature other than ~. If you can\'t, ~ deals 7 damage to you.', lea1Trig('upkeep', 'lea_lordOfThePit'));
clx('At the beginning of your upkeep, unless you pay {B}{B}{B}, tap ~ and sacrifice a land of an opponent\'s choice.', lea1Trig('upkeep', 'lea_hordes'));
clx('At the beginning of the end step, if no creatures are on the battlefield, sacrifice ~.', lea1Trig('end', 'lea_pestilence', { fn: 'lea_noCreatures' }));
// Untap restrictions (read by lea1UntapLocks in 15zz-lea1.js)
clx('Creatures with power 3 or greater don\'t untap during their controllers\' untap steps.', R => { R.leaMeekstone = true; });
clx('As long as ~ is untapped, players can\'t untap more than one land during their untap steps.', R => { R.leaWinterOrb = true; });
clx('Players can\'t untap more than one creature during their untap steps.', R => { R.leaSmoke = true; });
clx('Players skip their untap steps.', R => { R.leaStasis = true; });
registerRules({ name: 'lea1', effects: [], triggers: [], examples: [] });
