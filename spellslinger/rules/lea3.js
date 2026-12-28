// Spellslinger Duels - rules pack lea3 (2026-12-24): Limited Edition Alpha, batch 3. Engine: 15zz-lea3.js (CMD ids start with lea_).
clx('White spells cost {3} more to cast.', R => { R.leaGloom = true; });
clx('Activated abilities of white enchantments cost {3} more to activate.', R => { R.leaGloom = true; });
clx('{2}: ~ becomes a 3/6 Golem artifact creature until end of combat. Activate only during combat.', (R, m, ctx) => { const a = act(R, ctx.line, '{2}', [cmd('lea_statue')]); a.leaCombat = true; });
clx('All Forests are 1/1 creatures that are still lands.', R => { R.leaLivingLands = true; });
clx('All Swamps are 1/1 black creatures that are still lands.', R => { R.leaKormus = true; });
clx('At the beginning of your upkeep, if ~ is in your graveyard with three or more creature cards above it, you may put ~ onto the battlefield.', R => { (R.gyTrig = R.gyTrig || []).push({ ev: 'upkeep', fn: 'lea_shadow', effects: [cmd('lea_shadow')] }); });
clx('You gain life equal to the damage dealt to you this turn. ~ deals damage to target creature you control equal to the damage dealt to you this turn.', R => { R.spell = [cmd('lea_simulacrum', { target: 'creature', mine: true })]; });
clx('Whenever you\'re dealt damage, put that many vitality counters on ~.', R => { R.trig.push({ ev: 'playerDamaged', fn: 'lea_vitality', effects: [] }); });
clx('When enchanted land becomes tapped, destroy it. That land\'s controller may attach ~ to a land of their choice.', R => { R.trig.push({ ev: 'tapped', fn: 'lea_kudzu', effects: [cmd('lea_kudzu')] }); });
clx('Enchanted land has indestructible and can\'t be enchanted by other Auras.', R => { R.buff = { p: 0, q: 0, kw: ['indestructible'] }; R.leaConsecrate = true; });
clx('When ~ enters, if enchanted creature has flying, ~ deals 2 damage to that creature and ~ gains "Enchanted creature loses flying."', R => { R.buff = R.buff || { p: 0, q: 0, kw: [] }; R.buffBad = true; R.etb.push(cmd('lea_earthbind')); });
clx('Cast ~ only during an opponent\'s turn, before attackers are declared.', R => { R.leaBeforeAttack = true; });
clx('Creatures the active player controls attack this turn if able.', R => { R.spell = [cmd('lea_siren')].concat(R.spell || []); });
clx('At the beginning of the next end step, destroy all non-Wall creatures that player controls that didn\'t attack this turn. Ignore this effect for each creature the player didn\'t control continuously since the beginning of the turn.', R => { R.leaSirenEnd = true; });
clx('{T}: Choose target non-Wall creature the active player has controlled continuously since the beginning of the turn. That creature attacks this turn if able. Destroy it at the beginning of the next end step if it didn\'t attack this turn. Activate only during an opponent\'s turn, before attackers are declared.', (R, m, ctx) => {
    const a = act(R, ctx.line, '{T}', [cmd('lea_nettle', { target: 'perm', filter: 'lea_nettle', good: false })]); a.leaBeforeAttack = true;
});
clx('~ deals 97 damage to any target. You gain life equal to the damage dealt, but not more life than the player\'s life total before the damage was dealt, the planeswalker\'s loyalty before the damage was dealt, or the creature\'s toughness.', R => { R.spell = [cmd('lea_drain', { target: 'any', n: 97 })]; });
clx('Add an amount of {B} equal to the sacrificed creature\'s mana value.', R => { R.spell = [cmd('lea_sacrifice')]; });
registerRules({ name: 'lea3', effects: [], triggers: [], examples: [] });
