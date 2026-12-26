// Spellslinger Duels - rules pack m12 (2026-12-26): the Magic 2012 cards the draft needed. Engine: 15zz-m12.js (CMD ids start with m12_).
{
const trg = (ev, effects, extra) => R => { R.trig.push({ ev, effects, ...(extra || {}) }); };
const abil = (cost, effects, patch) => (R, m, ctx) => { act(R, ctx.line, cost, effects, patch); };
const loy = (n, effects) => (R, m, ctx) => { R.acts.push({ loyalty: n, effects, text: ctx.line, sorcery: true }); };
clx('{2}{W}, {T}: ~ deals 3 damage to target attacking or blocking creature. ~ doesn\'t untap during your next untap step.', abil('{2}{W}, {T}', [cmd('m12_arbalest', { target: 'creature', filter: 'attacking or blocking creature', good: false })]));
clx('Whenever a source deals damage to ~, that source\'s controller mills that many cards.', R => { R.m12Belltower = true; });
clx('Whenever you cast a Vampire creature spell, it gains bloodthirst 3.', trg('cast', [cmd('m12_vampThirst')], { fn: 'm12_vampCast' }));
clx('Enchant creature or land', R => { R.aura = true; R.auraTarget = 'm12CreatureOrLand'; });
clx('When enchanted permanent becomes tapped, destroy it.', R => { R.m12Brink = true; });
clx('At the beginning of each player\'s upkeep, that player sacrifices a non-Zombie creature of their choice.', trg('upkeep', [cmd('m12_callSac')], { fn: 'm11_always' }));
clx('At the beginning of the end step, if no creatures are on the battlefield, sacrifice ~.', trg('end', [cmd('m12_callEnd')], { fn: 'm12_noCreatures' }));
clx('−2: When you next cast an instant or sorcery spell this turn, copy that spell. You may choose new targets for the copy.', loy(-2, [cmd('nextSpellCopy', { n: 1 })]));
clx('Whenever a creature without flying attacks you or a planeswalker you control, ~ deals 1 damage to that creature.', R => { R.m12Circle = true; });
clx('{3}, {T}: Tap target creature. Gain control of that creature instead if you control artifacts named Scepter of Empires and Throne of Empires.', abil('{3}, {T}', [cmd('m12_crown', { target: 'creature', good: false })]));
clx('When ~ attacks, sacrifice it at end of combat.', trg('attacks', [cmd('m12_crumble')], { fn: 'mk_selfAttacks' }));
clx('For each creature you control, you may search your library for a creature card with the same name as that creature. Put those cards onto the battlefield, then shuffle.', R => { R.spell = [cmd('m12_chant')]; });
clx('Whenever a creature an opponent controls becomes tapped, put a +1/+1 counter on ~.', R => { R.m12Avenger = true; });
clx('{T}: Flip a coin. If you win the flip, ~ deals 2 damage to any target. If you lose the flip, ~ deals 2 damage to itself.', abil('{T}', [cmd('m12_bang', { target: 'any', good: false })]));
clx('As an additional cost to cast ~, sacrifice a Goblin.', R => { R.addCost = { sac: 'Goblin' }; });
clx('White creatures you control get +2/+2 until end of turn.', R => { R.spell = [cmd('m12_pledge')]; });
clx('−7: Any number of target players each draw twenty cards.', loy(-7, [cmd('m12_jace7')]));
clx('When ~ enters, gain control of target artifact for as long as you control ~.', R => { R.etb.push(cmd('m12_thief', { target: 'perm', filter: 'artifact', good: false })); });
clx('At the beginning of your upkeep, put a lore counter on ~, then draw a card for each lore counter on ~.', trg('upkeep', [cmd('m12_mind')]));
clx('Target player chooses a card in their hand and discards the rest.', R => { R.spell = [cmd('m12_monomania', { target: 'player' })]; });
clx('During your turn, prevent all damage that would be dealt to you.', R => { R.m12Sanctuary = true; });
clx('Put target card from your graveyard on top of your library.', R => { R.spell = [{ t: 'regrow', what: 'card', top: true }]; });
clx('{T}: ~ deals 1 damage to target player or planeswalker. It deals 3 damage instead if you control artifacts named Crown of Empires and Throne of Empires.', abil('{T}', [cmd('m12_scepter', { target: 'player', good: false })]));
clx('For each nonland permanent, choose a player at random. Then each player gains control of each permanent for which they were chosen. Untap those permanents.', R => { R.spell = [cmd('m12_scramble')]; });
// Skinshifter: the three modes are one ability, once each turn, with the mode chosen as it is activated
{
    const skin = /^\{G\}: Choose one\. Activate only once each turn\.$/;
    registerRules({ name: 'm12-skin', effects: [], triggers: [], lines: [ctx => {
        const { R, lines, li } = ctx;
        if (!skin.test(lines[li])) return false;
        let k = li + 1;
        while (k < lines.length && /^• /.test(lines[k])) k++;
        act(R, lines[li], '{G}', [cmd('m12_skin')], a => { a.once = true; });
        ctx.li = k - 1;
        return true;
    }] });
}
clx('Each player loses 1 life, discards a card, sacrifices a creature of their choice, then sacrifices a land of their choice.', R => { R.spell = [cmd('m12_pox')]; });
clx('−3: Target opponent\'s life total becomes 10.', loy(-3, [cmd('m12_sorin', { target: 'player', theirs: true, good: false })]));
clx('When ~ enters, reveal the top five cards of your library. An opponent separates those cards into two piles. Put one pile into your hand and the other into your graveyard.', R => { R.etb.push(cmd('g_unesh', { n: 5 })); });
clx('Target creature gains protection from the color of your choice until end of turn.', R => { R.spell = [cmd('m12_staveOff', { target: 'creature', good: true })]; });
clx('When ~ enters, target opponent skips their next combat phase.', R => { R.etb.push(cmd('m12_stonehorn', { target: 'player', theirs: true, good: false })); });
clx('{1}, {T}: End the turn. Activate only during your turn.', abil('{1}, {T}', [cmd('fr_endTurn')], a => { a.onlyIf = 'it\'s your turn'; }));
clx('As ~ enters, exile any number of creature cards from your graveyard.', R => { R.m12Ghoul = true; R.ncEntersAll = []; });
clx('~\'s power is equal to the total power of the exiled cards and its toughness is equal to their total toughness.', R => { R.cdaSet = { p: 'm12GhoulP', q: 'm12GhoulQ' }; });
clx('{1}, {T}: Create a 1/1 white Soldier creature token. Create five of those tokens instead if you control artifacts named Crown of Empires and Scepter of Empires.', abil('{1}, {T}', [cmd('m12_throne')]));
clx('If you have less life than an opponent, you gain 6 life. If you control fewer creatures than an opponent, create three 1/1 white Soldier creature tokens.', R => { R.spell = [cmd('m12_timely')]; });
clx('Until end of turn, target creature loses all abilities and becomes a blue Frog with base power and toughness 1/1.', R => { R.spell = [cmd('m12_frog', { target: 'creature', good: false })]; });
clx('Whenever combat damage is dealt to you or a planeswalker you control, if ~ is in your graveyard, destroy target attacking creature, then put ~ on top of your library.', R => { R.m12Pharaoh = true; });
clx('Draw a card. If a graveyard has twenty or more cards in it, draw three cards instead.', R => { R.spell = [cmd('m12_visions')]; });
clx('Discard two cards: Create a 2/2 black Zombie creature token.', (R, m, ctx) => { act(R, ctx.line, '{0}', [cmd('m12_zombie')], a => { a.m12Disc2 = true; }); });
registerRules({ name: 'm12', effects: [], triggers: [], examples: [] });
}
