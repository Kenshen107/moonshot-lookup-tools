// Spellslinger Duels - rules pack: Aetherdrift Commander round 1 (2026-12-11): energy costs and the Living Energy deck. Engine: 15zt-drc1.js (CMD ids start with dr_).
const DR_E = '\\s*';
// "Pay {E}{E}: <effect>" / "{T}, Pay {E}: <effect>" activated abilities (energy as a cost)
cl(/^((?:\{T\}, )?)Pay ((?:\{E\})+|[a-z]+ \{E\}): (.+)$/, (R, m, ctx) => {
    const n = m[2].startsWith('{') ? (m[2].match(/\{E\}/g) || []).length : nw(m[2].split(' ')[0]);
    const body = m[3], sorcery = /\s*Activate only as a sorcery\.?$/.test(body);
    const eff = body.replace(/\s*Activate only as a sorcery\.?$/, '');
    if (/^Add one mana of any color\.$/.test(eff)) {
        if (R.mana && R.mana.colors && R.mana.colors.includes('C')) R.mana = { colors: ['C', 'W', 'U', 'B', 'R', 'G'], n: 1, dsEnergyAny: n };
        else R.mana = { colors: ['W', 'U', 'B', 'R', 'G'], n: 1, dsEnergy: n };
        return;
    }
    const fx = parseEffects(eff.replace(/\.$/, ''));
    if (!fx || !fx.length) return false;
    const exhaust = /^Exhaust \u2014 /.test(ctx.lines[ctx.li] || '');
    act(R, ctx.line, m[1] ? '{T}' : '{0}', fx, a => { a.cost.energy = n; if (sorcery) a.sorcery = true; if (exhaust) a.onceEver = true; });
});
cl(/^Whenever you cast an Artificer or artifact spell, you get \{E\}\s*\.$/, R => { R.trig.push({ ev: 'cast', fn: 'dr_artificerCast', filter: 'any', effects: [{ t: 'energy', n: 1 }] }); });
cl(/^At the beginning of combat on your turn, you may pay \{E\}\{E\}\{E\}\. When you do, create a token that's a copy of target permanent you control, except it's a 5\/5 artifact creature in addition to its other types and has haste\. Sacrifice it at the beginning of the next end step\.$/, R => { R.trig.push({ ev: 'combat', effects: [cmd('dr_saheeliCopy')] }); });
cl(/^At the beginning of your end step, you may pay one or more \{E\}\. If you do, create an X\/X colorless Vehicle artifact token named Nalaar Aetherjet with flying and crew 2, where X is the amount of \{E\} paid this way\.$/, R => { R.trig.push({ ev: 'end', who: 'your', effects: [cmd('dr_pia')] }); });
cl(/^When ~ enters, you get \{E\}\{E\}\s*\. Then you may pay one or more \{E\}\. When you do, ~ deals that much damage to each other creature\.$/, R => { R.etb.push(cmd('dr_aetherkite')); });
cl(/^At the beginning of your upkeep, you get an amount of \{E\}\s* equal to ~'s power\. Then you may pay one or more \{E\}\. If you do, put that many \+1\/\+1 counters on ~\.$/, R => { R.trig.push({ ev: 'upkeep', who: 'your', effects: [cmd('dr_aetherhood')] }); });
cl(/^When ~ enters, you get six \{E\}\s*\.$/, R => { R.etb.push({ t: 'energy', n: 6 }); });
cl(/^Pay eight \{E\}: Return all other creatures to their owners' hands\. Activate only as a sorcery\.$/, (R, m, ctx) => { act(R, ctx.line, '{0}', [cmd('dr_aethersquall')], a => { a.cost.energy = 8; a.sorcery = true; }); });
cl(/^Choose target artifact or creature\. You get \{E\}\{E\}\{E\}\{E\}\s*, then you may pay an amount of \{E\} equal to that permanent's mana value\. If you do, gain control of it\.$/, R => { R.spell = [cmd('dr_coup', { target: 'perm', filter: 'artifact or creature', good: false })]; });
cl(/^Draw cards equal to the greatest mana value among artifacts you control\.$/, R => { R.spell = [cmd('dr_machine')]; });
cl(/^Whenever ~ attacks, you get \{E\}\{E\}\s*, then you may pay eight \{E\}\. If you pay, untap all creatures you control, and after this phase, there is an additional combat phase\.$/, R => { R.trig.push({ ev: 'attacks', fn: 'blc_selfAttacks', effects: [cmd('dr_runner')] }); });
cl(/^Whenever ~ enters or attacks, you get \{E\}\s* for each creature you control\.$/, R => { R.etb.push(cmd('dr_basker')); R.trig.push({ ev: 'attacks', fn: 'blc_selfAttacks', effects: [cmd('dr_basker')] }); });
cl(/^Whenever a permanent you control is put into a graveyard, you get \{E\}\s*\.$/, R => { R.dsMarvelEnergy = true; });
cl(/^\{T\}, Pay six \{E\}: Look at the top six cards of your library\. You may cast a spell from among them without paying its mana cost\. Put the rest on the bottom of your library in a random order\.$/, (R, m, ctx) => { act(R, ctx.line, '{T}', [cmd('dr_marvel')], a => { a.cost.energy = 6; }); });
cl(/^Pay \{E\}\{E\}\{E\}\{E\}: ~ becomes an artifact creature until end of turn\.$/, (R, m, ctx) => { act(R, ctx.line, '{0}', [cmd('dr_wagonAnimate')], a => { a.cost.energy = 4; }); });
cl(/^Whenever an artifact or Artificer you control enters, you may pay \{1\}\. If you do, you get \{E\}\{E\}\s*\.$/, R => { R.trig.push({ ev: 'enters', fn: 'dr_artifactOrArtificer', effects: [cmd('dr_era')] }); });
cl(/^When ~ enters, you get an amount of \{E\}\s* equal to the greatest power among creatures you control\.$/, R => { R.etb.push(cmd('dr_peema')); });
cl(/^Pay \{E\}\{E\}\{E\}: Target creature blocks this turn if able\.$/, (R, m, ctx) => { act(R, ctx.line, '{0}', [cmd('dr_mustBlock', { target: 'creature', good: false })], a => { a.cost.energy = 3; }); });
cl(/^−2: Target artifact you control becomes a copy of another target artifact or creature you control until end of turn, except it's an artifact in addition to its other types\.$/, R => { R.acts.push({ loyalty: -2, effects: [cmd('dr_saheeliSub')], text: '−2: Target artifact you control becomes a copy of another target artifact or creature you control until end of turn, except it\'s an artifact in addition to its other types.', sorcery: true }); });
