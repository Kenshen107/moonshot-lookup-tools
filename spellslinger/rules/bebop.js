// Spellslinger Duels - rules pack: the Bebop & Rocksteady counters deck (2026-12-29, owner's list). Wordings only; engine pieces in 15zz-bebop.js (ids start with br_).
// Uses the cl / clx / cmd / act helpers from rules/cmdr.js. Lines are matched whole, exactly as the reader prints them.

// Axebane Ferox
cl(/^Ward—Collect evidence (\d+)\.(?: \(.*\))?$/, (R, m) => { R.evidenceWard = +m[1]; });
// Cleopatra, Exiled Pharaoh
clx("At the beginning of your end step, put a +1/+1 counter on each of up to two other target legendary creatures.", R => { R.trig.push({ ev: 'end', who: 'your', effects: [cmd('br_allies')] }); });
clx("Whenever a legendary creature with counters on it dies, draw a card for each counter on it. You lose 2 life.", R => { R.trig.push({ ev: 'creatureDies', fn: 'br_legendDied', anyOpp: true, effects: [cmd('br_betrayal')] }); });
// Dragon-Cursed Halls
clx('{1}, {T}: Until end of turn, target creature gains "Whenever ~ deals combat damage to a player, create a Treasure token."', (R, m, ctx) => { act(R, ctx.line, '{1}, {T}', [cmd('br_halls', { target: 'creature', good: true })]); });
// Master Chef (a Background)
clx('Commander creatures you own have "~ enters with an additional +1/+1 counter on it" and "Other creatures you control enter with an additional +1/+1 counter on them."', R => { R.masterChef = true; });
// Thunderous Velocipede
clx("Each other Vehicle and creature you control enters with an additional +1/+1 counter on it if its mana value is 4 or less. Otherwise, it enters with three additional +1/+1 counters on it.", R => { R.velocipede = true; });
// Roaring Earth: channel, from your hand
clx("{X}{G}{G}, Discard ~: Put X +1/+1 counters on target land you control. It becomes a 0/0 green Spirit creature with haste. It's still a land.", (R, m, ctx) => {
    const a = c_actX(R, ctx.line, '{X}{G}{G}, Discard ~', cmd('br_channel', { x: '{X}', target: 'perm', filter: 'land', mine: true, good: true }));
    if (a.hand) { R.acts.pop(); (R.handActs = R.handActs || []).push(a); }
});
// Starscream, Power Hungry (both faces)
cl(/^Living metal(?: \(.*\))?$/, R => { R.livingMetal = true; });
clx("Whenever ~ deals combat damage to a player, if there is no monarch, that player becomes the monarch.", R => { R.trig.push({ ev: 'hitPlayer', fn: 'br_noMonarch', effects: [cmd('br_crown')] }); });
clx("Whenever you become the monarch, convert ~.", R => { R.trig.push({ ev: 'becameMonarch', fn: 'br_iAmMonarch', effects: [cmd('br_convert')] }); });
cl(/^More Than Meets the Eye \{2\}\{B\}(?: \(.*\))?$/, R => { R.mtmte = parseCost('{2}{B}'); });
clx("Whenever one or more creatures deal combat damage to you, convert ~.", R => { R.trig.push({ ev: 'hitPlayer', fn: 'br_hitMe', anyOpp: true, effects: [cmd('br_convert')] }); });
