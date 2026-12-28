// Spellslinger Duels - rules pack m13 (2026-12-26): Magic 2013 cards. Engine: 15zz-m13.js (CMD ids start with m13_).
// Ground Seal: every graveyard target goes through gsT (15zz-m13.js).
{
const trg = (ev, effects, extra) => R => { R.trig.push({ ev, effects, ...(extra || {}) }); };
const abil = (cost, effects, patch) => (R, m, ctx) => { act(R, ctx.line, cost, effects, patch); };
const loy = (n, effects) => (R, m, ctx) => { R.acts.push({ loyalty: n, effects, text: ctx.line, sorcery: true }); };
const spell = (id, extra) => R => { R.spell = [cmd(id, extra)]; };
clx('At the beginning of your upkeep, if you have 200 or more cards in your library, you win the game.', trg('upkeep', [cmd('m13_wits')], { fn: 'm13_wits' }));
clx('Search your library for up to X basic land cards, where X is the number of lands you control, put them onto the battlefield tapped, then shuffle.', spell('m13_realms'));
clx('{T}: Target creature attacks this turn if able.', abil('{T}', [{ t: 'mustAttackT', target: 'creature', good: false }]));
clx('{T}: Target creature blocks this turn if able.', abil('{T}', [cmd('m13_mustBlock', { target: 'creature', good: false })]));
clx('Search your library for up to 97 cards, put those cards into your hand, then shuffle.', spell('m13_revelation', { x: 97 }));
clx('{W}{W}{U}{U}{B}{B}{R}{R}{G}{G}, {T}, Sacrifice ~: Target player loses the game.', abil('{W}{W}{U}{U}{B}{B}{R}{R}{G}{G}, {T}, Sacrifice ~', [cmd('m13_door', { target: 'player', theirs: true, good: false })]));
clx('When ~ enters, if your life total is less than 7, your life total becomes 7.', R => { R.etb.push(cmd('m13_wurm')); });
clx('As long as you have 7 or more life, damage that would reduce your life total to less than 7 reduces it to 7 instead.', R => { R.m13Wurm = true; });
clx('Return to the battlefield all permanent cards in your graveyard that were put there from the battlefield this turn.', spell('m13_faith'));
clx('Create X 1/1 green Saproling creature tokens, where X is the greatest power among creatures you control.', spell('m13_sprout'));
clx('{3}, {T}, Sacrifice ~: Search your library for an Island card, a Swamp card, and a Mountain card. Reveal those cards, put them into your hand, then shuffle.', abil('{3}, {T}, Sacrifice ~', [cmd('m13_gem')]));
clx('{1}{R}, {T}: Put a pressure counter on ~.', abil('{1}{R}, {T}', [cmd('m13_pressure')]));
clx('{1}{R}, {T}, Remove two pressure counters from ~ and sacrifice it: Create a 4/4 red Hellion creature token with haste.', abil('{1}{R}, {T}, Sacrifice ~', [cmd('m13_hellion')], a => { a.m13Pressure = 2; }));
clx('−3: Target creature gets +X/+X or -X/-X until end of turn, where X is the number of Swamps you control.', loy(-3, [cmd('m13_lili3', { target: 'creature' })]));
clx('−6: You get an emblem with "Swamps you control have \'{T}: Add {B}{B}{B}{B}.\'"', loy(-6, [cmd('m13_liliEmblem')]));
clx('Gain control of target creature until end of turn. Put a +1/+1 counter on it and untap it. That creature gains haste until end of turn.', spell('m13_mutiny', { target: 'creature', good: false }));
clx('When ~ enters, target opponent reveals their hand. You may cast an instant or sorcery spell from among those cards without paying its mana cost.', R => { R.etb.push(cmd('m13_mindclaw', { target: 'player', theirs: true, good: false })); });
clx('When ~ enters, search your library for a creature card with deathtouch, hexproof, reach, or trample and reveal it. Shuffle and put that card on top.', R => { R.etb.push(cmd('m13_tracker')); });
clx('−2: Gain control of target creature.', loy(-2, [cmd('m13_bolas2', { target: 'creature', good: false })]));
clx('−9: ~ deals 7 damage to target player or planeswalker. That player or that planeswalker\'s controller discards seven cards, then sacrifices seven permanents of their choice.', loy(-9, [cmd('m13_bolas9', { target: 'player', theirs: true, good: false })]));
clx('Creatures you control get +3/+3 until end of turn. Each creature your opponents control blocks this turn if able.', spell('m13_rampage'));
clx('As ~ enters, it becomes your choice of a 3/3 artifact creature, a 2/2 artifact creature with flying, or a 1/6 Wall artifact creature with defender in addition to its other types.', R => { R.m13Clay = true; R.ncEntersAll = []; R.cdaSet = { p: 'm13ClayP', q: 'm13ClayQ' }; });
clx('Destroy target creature an opponent controls. Each other creature that player controls gets -2/-0 until end of turn.', spell('m13_execution', { target: 'creature', theirs: true, good: false }));
clx('Whenever you cast a spell that\'s white, blue, black, or red, put a +1/+1 counter on ~.', trg('cast', [cmd('m13_dryad')], { fn: 'm13_dryad' }));
clx('{2}: Equipped creature gains hexproof until end of turn.', abil('{2}', [cmd('m13_evos')]));
clx('At the beginning of your upkeep, put a +1/+1 counter on equipped creature if it\'s blue.', trg('upkeep', [cmd('m13_ringCounter', { color: 'U' })]));
clx('At the beginning of your upkeep, put a +1/+1 counter on equipped creature if it\'s green.', trg('upkeep', [cmd('m13_ringCounter', { color: 'G' })]));
clx('~\'s power and toughness are each equal to your life total.', R => { R.cdaSet = { p: 'm13Life', q: 'm13Life' }; });
clx('When ~ is put into a graveyard from anywhere, shuffle it into its owner\'s library.', R => { R.m13Avatar = true; });
clx('Whenever ~ deals combat damage to a player, that player reveals their hand. You choose a nonland card from it. Search that player\'s graveyard, hand, and library for all cards with the same name as that card and exile them. Then that player shuffles.', R => { R.trig.push({ ev: 'hitPlayer', fn: 'm13_specterHit', effects: [cmd('m13_specter')] }); });
clx('~ can\'t attack or block unless it has five or more +1/+1 counters on it.', R => { R.m13Slumber = true; });
clx('Exile target instant or sorcery card from your graveyard and target instant or sorcery card from an opponent\'s graveyard. Copy those cards. Cast the copies if able without paying their mana costs. Exile ~.', spell('m13_spelltwine'));
clx('Exchange control of two target creatures.', spell('m13_switch'));
clx('{2}{U}, {T}: Put ~ and target creature on top of their owners\' libraries, then those players shuffle their libraries.', abil('{2}{U}, {T}', [cmd('m13_stalker', { target: 'creature', good: false })]));
clx('~ gets +1/+1 for each other creature you control named ~.', R => { R.m13Pack = true; });
clx('~ can\'t attack unless you control a Knight or a Soldier.', R => { R.m13Falcon = true; });
clx('At the beginning of your upkeep, count the number of permanents you control. Your life total becomes that number.', trg('upkeep', [cmd('m13_touch')]));
clx('Target player discards their hand.', spell('m13_witsEnd', { target: 'player', theirs: true, good: false }));
clx('Exile all permanents. Exile all cards from all hands and graveyards. Each player\'s life total becomes 1.', spell('m13_worldfire'));
clx("Cards in graveyards can't be the targets of spells or abilities.", R => { R.gsSeal = true; });
registerRules({ name: 'm13', effects: [], triggers: [], examples: [] });
}
