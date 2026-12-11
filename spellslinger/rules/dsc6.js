// Spellslinger Duels - rules pack: Duskmourn Commander round 6 (2026-12-11). Engine: 15zs-dsc6.js (CMD ids start with ds_).
registerRules({ name: 'dsc6', effects: [
    [/^Target player gains X life, where X is the greatest power among creatures they control$/i, () => cmd('ds_gainGreatest', { target: 'player', good: true })]
] });
clx('Look at the top three cards of target player\'s library, then put them back in any order. You may have that player shuffle.', R => { R.spell = [cmd('ds_portent', { target: 'player' })].concat(R.spell || []); });
clx('Look at the top five cards of your library. Put one of them into your hand and the rest on top of your library in any order.', R => { R.spell = [cmd('ds_vision')].concat(R.spell || []); });
clx('Draw three cards. Then discard two cards unless you discard an enchantment card.', R => { R.spell = [{ t: 'draw', n: 3 }, cmd('ds_thirst')].concat(R.spell || []); });
clx('As ~ enters, choose Believe or Doubt.', (R, m, ctx) => {
    let j = ctx.li + 1; while (j < ctx.lines.length && ctx.lines[j].startsWith('•')) j++; ctx.li = j - 1;
    R.etb.push(cmd('ds_investChoose'));
    R.trig.push({ ev: 'creatureDies', fn: 'ds_believe', effects: [{ t: 'token', n: 1, p: 2, q: 2, name: 'black Horror', enchantment: true, kw: [] }] });
    R.trig.push({ ev: 'end', who: 'your', fn: 'ds_doubt', effects: [cmd('ds_doubtBounce')] });
});
clx('Nontoken creatures you control are Forest lands in addition to their other types.', R => { R.dsAshaya = true; });
clx('You may have ~ enter as a copy of any artifact or enchantment on the battlefield.', R => { R.clone = { what: 'artifact or enchantment' }; });
clx('For each opponent, choose up to one target artifact or enchantment that player controls. For each permanent chosen this way, its controller may exile it. Then if one or more of the chosen permanents are still on the battlefield, you search your library for up to that many land cards, put them onto the battlefield tapped, then shuffle.', R => { R.spell = [cmd('ds_disorient')]; });
