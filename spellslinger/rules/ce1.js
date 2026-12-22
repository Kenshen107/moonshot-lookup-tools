// Spellslinger Duels - rules pack ce1 (2026-12-22): Modern Horizons 3 Commander, Creative Energy (M3C). Engine: 15zz-ce1.js (CMD ids start with ce_).
// Line text uses the reader's "~" form; the printed text has odd spaces after {E} in places, so these lines are matched loosely.
const ceRe = s => new RegExp('^' + s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\{E\\\}/g, '\\{E\\}\\s*').replace(/ /g, '\\s*') + '$');
const ceCl = (s, fn) => cl(ceRe(s), fn);

// Filigree Racer
ceCl('Whenever ~ attacks, you may pay {E}{E}. When you do, target instant or sorcery card in your graveyard gains jump-start until end of turn.', R => { R.trig.push({ ev: 'attacks', fn: 'selfAttacks', effects: [cmd('ce_racer')] }); });
// Localized Destruction (the sorcery's second line, "Destroy all creatures.", is read already)
ceCl('You get {E}, then you may pay one or more {E}. If you do, each creature you control with power equal to the amount of {E} paid this way gains indestructible until end of turn.', R => { R.spell = [cmd('ce_localized')].concat(R.spell || []); });
// Aether Refinery
ceCl('If you would get one or more {E}, you get twice that many {E} instead.', R => { R.ceRefinery = true; });
ceCl('{T}: You get {E}, then you may pay one or more {E}. If you do, create an X/X black Aetherborn creature token, where X is the amount of {E} paid this way.', (R, m, ctx) => { act(R, ctx.line, '{T}', [cmd('ce_refinery')]); });
// Izzet Generatorium
ceCl('If you would get one or more {E}, you get that many plus one {E} instead.', R => { R.ceGenerator = true; });
ceCl('{T}: Draw a card. Activate only if you\'ve paid or lost four or more {E} this turn.', (R, m, ctx) => { act(R, ctx.line, '{T}', [{ t: 'draw', n: 1 }], a => { a.cePaidMin = 4; }); });
// Hourglass of the Lost
clx('{T}: Add {W}. Put a time counter on this artifact.', R => { R.mana = { colors: ['W'], n: 1, ceTime: true }; });
cl(/^\{T\}, Remove X time counters from ~ and exile it: Return each nonland permanent card with mana value X from your graveyard to the battlefield\. Activate only as a sorcery\.$/, (R, m, ctx) => {
    const a = parseActivated('{T}: Draw a card. Activate only as a sorcery.', R); a.effects = [cmd('ce_hourglass')]; a.text = ctx.line; a.ceHourglass = true; R.acts.push(a);
});
// Blaster Hulk
ceCl('~ costs {1} less to cast for each {E} you\'ve paid or lost this turn.', R => { R.ceHulkCost = true; });
ceCl('Whenever ~ attacks, you get {E}{E}, then you may pay eight {E}. When you do, ~ deals 8 damage divided as you choose among up to eight targets.', R => { R.trig.push({ ev: 'attacks', fn: 'selfAttacks', effects: [cmd('ce_hulk')] }); });
// Razorfield Ripper (Reconfigure)
ceCl('Whenever ~ or equipped creature attacks, you get {E}, then it gets +X/+X until end of turn, where X is the amount of {E} you have.', R => { R.ceRipper = true; R.trig.push({ ev: 'attacks', fn: 'selfAttacks', effects: [cmd('ce_ripper')] }); });
cl(/^Reconfigure—Pay \{2\} or \{E\}\{E\}\{E\}\.$/, (R, m, ctx) => {
    R.ceReconf = true; R.p0NoEquip = true;
    const mk = (cost, en, what, effect) => { const a = parseActivated(`${cost}: Draw a card. Activate only as a sorcery.`, R); a.effects = [effect]; a.text = `Reconfigure—${en ? 'Pay {E}{E}{E}' : 'Pay {2}'}: ${what}`; if (en) { a.cost.energy = 3; } a.ceReconf = what.startsWith('Attach') ? 'attach' : 'unattach'; R.acts.push(a); };
    const att = cmd('ce_reattach', { target: 'creature', filter: 'ce:mine', good: true }), un = cmd('ce_unattach');
    mk('{2}', false, 'Attach to target creature you control.', att); mk('{0}', true, 'Attach to target creature you control.', att);
    mk('{2}', false, 'Unattach from a creature.', un); mk('{0}', true, 'Unattach from a creature.', un);
});
// Silverquill Lecturer
clx('Creature spells you cast have demonstrate.', R => { R.ceDemoGrant = true; });
// Overclocked Electromancer
ceCl('At the beginning of combat on your turn, you may pay {E}{E}{E}. If you do, put a +1/+1 counter on ~.', R => { R.trig.push({ ev: 'combat', effects: [cmd('ce_electroCounter')] }); });
ceCl('Whenever ~ attacks, double its power until end of turn.', R => { R.trig.push({ ev: 'attacks', fn: 'selfAttacks', effects: [cmd('ce_electroDouble')] }); });
ceCl('Whenever ~ deals combat damage to a creature, if that creature was dealt excess damage this turn, you get X {E}, where X is that excess damage.', R => { R.ceElectro = true; });
// Aurora Shifter
ceCl('Whenever ~ deals combat damage to a player, you get that many {E}.', R => { R.trig.push({ ev: 'hitPlayer', effects: [cmd('ce_shifterGain')] }); });
ceCl('At the beginning of combat on your turn, you may pay {E}{E}. When you do, ~ becomes a copy of another target creature you control, except it has this ability and "Whenever ~ deals combat damage to a player, you get that many {E}."', R => { R.trig.push({ ev: 'combat', effects: [cmd('ce_shifterCopy')] }); });
// Aethergeode Miner
ceCl('Pay {E}{E}: Exile ~, then return it to the battlefield under its owner\'s control.', (R, m, ctx) => { act(R, ctx.line, '{0}', [cmd('ce_blink')], a => { a.cost.energy = 2; }); });
// Aetherstorm Roc
ceCl('Whenever ~ attacks, you may pay {E}{E}. If you do, put a +1/+1 counter on it and tap up to one target creature defending player controls.', R => { R.trig.push({ ev: 'attacks', fn: 'selfAttacks', effects: [cmd('ce_roc')] }); });
// Jolted Awake
ceCl('Choose up to one target artifact or creature card in your graveyard. You get {E}{E}. Then you may pay an amount of {E} equal to that card\'s mana value. If you do, return it from your graveyard to the battlefield.', R => { R.spell = [cmd('ce_jolted')]; });
// Unstable Amulet
clx('Whenever you cast a spell from anywhere other than your hand, ~ deals 1 damage to each opponent.', R => { R.trig.push({ ev: 'cast', fn: 'ce_castNotHand', filter: 'any', effects: [{ t: 'dmgOpp', n: 1 }] }); });
ceCl('{T}, Pay {E}{E}: Exile the top card of your library. You may play it until you exile another card with ~.', (R, m, ctx) => { act(R, ctx.line, '{T}', [cmd('ce_amulet')], a => { a.cost.energy = 2; }); });
// Amped Raptor
ceCl('When ~ enters, you get {E}{E}. Then if you cast it from your hand, exile cards from the top of your library until you exile a nonland card. You may cast that card by paying an amount of {E} equal to its mana value rather than paying its mana cost.', R => { R.etb.push(cmd('ce_raptor')); });
// Scurry of Gremlins
ceCl('When ~ enters, create two 1/1 red Gremlin creature tokens. Then you get an amount of {E} equal to the number of creatures you control.', R => { R.etb.push(cmd('ce_scurry')); });
ceCl('Pay {E}{E}{E}{E}: Creatures you control get +1/+0 and gain haste until end of turn.', (R, m, ctx) => { act(R, ctx.line, '{0}', [cmd('ce_scurryPump')], a => { a.cost.energy = 4; }); });
// Satya
ceCl('Whenever ~ attacks, create a tapped and attacking token that\'s a copy of up to one other target nontoken creature you control. You get {E}{E}. At the beginning of the next end step, sacrifice that token unless you pay an amount of {E} equal to its mana value.', R => { R.trig.push({ ev: 'attacks', fn: 'selfAttacks', effects: [cmd('ce_satya')] }); });
