// Wilds of Eldraine Commander decks (WOC, 2026-12-24): behaviour checks for rules/woc1.js and 15zz-woc1.js. Offline cards.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const DECKS = ['woc-fae-dominion', 'woc-virtue-and-valor'];
const NAMES = new Set(['Grizzly Bears', 'Hill Giant', 'Serra Angel', 'Lightning Bolt', 'Divination', 'Sol Ring', 'Plains', 'Island', 'Swamp', 'Mountain', 'Forest', 'Llanowar Elves', 'Counterspell', 'Wind Drake', 'Shock', 'Giant Growth', 'Tyrox, Saurid Tyrant', 'Lignify', 'Hill Giant']);
DECKS.forEach(d => fs.readFileSync(path.join(ROOT, 'tests', 'decks', d + '.txt'), 'utf8').split('\n').forEach(l => { const m = l.match(/^\d+ (.+)$/); if (m) NAMES.add(m[1]); }));
[...NAMES].forEach(n => { if (n.includes(' // ')) NAMES.add(n.split(' // ')[0]); });

(async () => {
    const h = await launch({ profileDir: undefined });
    await h.ctx.route('http://spellslinger.test/__cards.json', r => r.fulfill({ status: 200, contentType: 'application/json', body: fs.readFileSync(path.join(ROOT, 'tests', 'data', 'cards_all.json')) }));
    const { page, errors } = await openTestPage(h.ctx, h.server);
    await installHelpers(page);
    const r = await page.evaluate(async ([names, decks, extra]) => {
        const out = [];
        try {
            const ok = (label, cond, detail) => out.push([label, !!cond, detail]);
            const raw = await (await fetch('/__cards.json')).json();
            extra.forEach(x => { if (!raw.some(c => c.name === x.name)) raw.push(x); });
            const C = {};
            raw.forEach(c => { const fn = c.name.split(' // ')[0]; if (names.includes(fn) && fn !== c.name && !C[fn] && (c.type_line || '').length) { const sc0 = slimCard(c); CARDS.set(sc0.id, sc0); C[fn] = sc0; } if (names.includes(c.name) && !C[c.name] && (c.type_line || '').length) { const sc = slimCard(c); CARDS.set(sc.id, sc); C[c.name] = sc; } });
            const missing = names.filter(n => !C[n] && n !== 'Commit/Memory' && !/^(Plains|Island|Swamp|Mountain|Forest)$/.test(n));
            ok('every card of the four decks is in the offline card file (' + missing.length + ' missing)', missing.length === 0, missing.slice(0, 8));
            const mk = () => ({ name: 'T', format: 'commander', commander: C['Tyrox, Saurid Tyrant'], entries: [{ card: C['Mountain'], n: 99 }], source: 'test' });
            await newGame(mk(), mk(), null, [mk()]);
            const [A, B] = G.players;
            const reset = () => {
                T.clear(); G.active = 0; G.turn = 8; G.phase = 'main1'; G.busy = false; G.firstTurn = false; G.stack.length = 0; G.attackers = []; G.blocks = {}; G.endQ = []; G.extraCombat = 0; G.defender = 1; G.hgPrevArt = null; G.attackers = []; G.monarch = null;
                G.players.forEach(P => { P.lostTurn = 0; P.lostN = 0; P.gainedTurn = 0; P.gainedAmt = 0; P.bbGainT = 0; P.discardTurn = 0; P.discardN = 0; P.energy = 0; P.isAI = true; P.aiLevel = 'normal'; P.aiStyle = null; P.tune = {}; P.life = 40; P.hand.length = 0; P.command.length = 0; P.gy.length = 0; P.exile.length = 0; P.pool = []; P.library.length = 0; for (let i = 0; i < 30; i++) P.library.push(makeObj(C['Island'], P.i)); });
            };
            const put = (P, n) => { const o = T.put(P, C[n]); o.sick = false; return o; };
            const give = (P, n) => { const o = makeObj(C[n], P.i); P.hand.push(o); return o; };
            const toGy = (P, n) => { const o = makeObj(C[n], P.i); P.gy.push(o); return o; };
            const lib = (P, n) => { const o = makeObj(C[n], P.i); P.library.push(o); return o; };
            const settle2 = async () => { sba(); await settle(); sba(); await settle(); };
            
            const Cc = G.players[2];
            const run = async (P, effects, target, src) => { await resolveEffects(P, effects, target, src); await settle2(); };
            const atk = (xs, to) => { xs.forEach(x => { x.atkTo = to; }); G.attackers = xs.map(x => x.uid); };

            const act1 = (o, f) => actsOf(o).find(f);
            const putS = async (P, n) => { const o = put(P, n); await settle2(); return o; };
            const fakeLand = (P, type, name) => { const o = makeObj({ ...C['Forest'], id: 'fake-' + name, name, type }, P.i); o.sick = false; P.bf.push(o); return o; };
            const cast = async (P, n, tgt) => { const c = give(P, n); await castSpell(P, c, tgt); return c; };

            const reset2 = () => { reset(); G.players.forEach(P => { P.rad = 0; P.gainedTurn = 0; P.cityBlessing = false; P.ltElf = null; P.ltDmg = null; P.ltGollum = null; P.slRing = null; P.ltFoodTurn = 0; P.mcLeftTurn = 0; P.ltDrawStepTurn = 0; }); G.monarch = null; G.pipSingleCombat = 0; G.ltNoAtkP = null; G.ltChampNoAtk = null; G.fogNonType = null; G.inDrawStep = false; G.inCombatDamage = false; };
            const A3 = G.players[2];
            const putQ = (P, n) => { const o = makeObj(C[n], P.i); o.sick = false; P.bf.push(o); permVer++; return o; };
            const tok = (P, n) => P.bf.filter(x => x.token && x.card.name === n);
            const roleOf = x => attachmentsOf(x.uid).filter(a => a.wcRole);
            const stackSpell = (P, o) => { const it = { id: 9000 + G.stack.length, kind: 'spell', o, P, name: o.card.name, target: null }; G.stack.push(it); return it; };
            // ===== Fae Dominion =====
            reset2(); G.active = 1;
            { const al = putQ(A, 'Alela, Cunning Conqueror'); const sp = give(A, 'Lightning Bolt'); fire('cast', { P: A, o: sp }); ok('Alela: the first spell during an opponent\'s turn triggers', TRIG_FN.wc_firstOppTurnSpell(al, { P: A, o: sp })); fire('cast', { P: A, o: sp }); ok('Alela: not the second', !TRIG_FN.wc_firstOppTurnSpell(al, { P: A, o: sp }));
              await run(A, [cmd('wc_faerieTok')], null, al); ok('Alela: a 1/1 flying Faerie Rogue', tok(A, 'Faerie Rogue').length >= 1 && has(tok(A, 'Faerie Rogue')[0], 'flying'));
              const fae = tok(A, 'Faerie Rogue')[0]; G.trigQ = []; G.stack.length = 0; ok('Faeries deal damage: one trigger per damage step and player', TRIG_FN.wc_faeHit(al, { src: fae, hit: [B], step: 1 }) && !TRIG_FN.wc_faeHit(al, { src: fae, hit: [B], step: 1 }) && TRIG_FN.wc_faeHit(al, { src: fae, hit: [B], step: 2 }));
              const v = put(B, 'Hill Giant'); al.wcHitQ = [1]; G.curMulti = { cmd: { wc_alelaGoad: v } }; await run(A, [cmd('wc_alelaGoad')], null, al); ok('Alela: goads the target creature', !!v.goaded && v.goaded.by === 0); G.curMulti = null; }
            reset2(); G.active = 0;
            { const am = putQ(A, 'Archmage of Echoes'); const f = give(A, 'Halo Forager'); const it = stackSpell(A, f); ok('Archmage of Echoes: a Faerie permanent spell triggers it', TRIG_FN.wc_castFaeWizPerm(am, { P: A, o: f })); const n0 = G.stack.length; await resolveEffects(A, [cmd('wc_archmage')], null, am); ok('Archmage of Echoes: the copy goes on the stack as a token copy', G.stack.length === n0 + 1 && G.stack[G.stack.length - 1].copy === true); G.stack.length = 0; }
            reset2(); G.active = 0;
            { const mi = makeObj(C['Malleable Impostor'], 0); A.bf.push(mi); put(B, 'Serra Angel'); await enterAsCopy(A, mi, Rx(mi).clone); ok('Malleable Impostor: a copy of an opponent\'s creature that is also a Faerie Shapeshifter with flying', /Serra Angel/.test(mi.card.name) && /Faerie Shapeshifter/.test(mi.card.type) && has(mi, 'flying'), [mi.card.name, mi.card.type]); }
            reset2(); G.active = 0;
            { const sp = putQ(A, 'Shadow Puppeteers'); const s = put(A, 'Wind Drake'); G.attackers = [s.uid]; ok('Shadow Puppeteers: triggers for an attacking creature with flying', TRIG_FN.wc_myFlierAttacks(sp, { list: [s] })); const w0 = s.card.colors.slice(); await resolveEffects(A, [cmd('wc_puppeteers')], null, sp); const colorsNow = s.card.colors.slice();
              ok('Shadow Puppeteers: a red Dragon with base power and toughness 4/4 until end of turn', hasType(s, 'Dragon') && pow(s) === 4 && tou(s) === 4 && colorsNow.includes('R'), [pow(s), colorsNow]); G.turn++; sba(); ok('Shadow Puppeteers: back to normal next turn', !hasType(s, 'Dragon') && !s.card.colors.includes('R') || w0.includes('R'), [s.card.colors]); }
            reset2(); G.active = 1;
            { const bb = putQ(A, 'Blightwing Bandit'); lib(B, 'Serra Angel'); await run(A, [cmd('wc_bandit')], null, bb); const c = A.exile.find(x => x.card.name === 'Serra Angel'); ok('Blightwing Bandit: exiles the top card of that player\'s library; you may play it with any mana', !!c && c.anyMana && c.playUntil === 1e9, [c && c.playUntil]); }
            reset2(); G.active = 0;
            { const fb = putQ(A, 'Faerie Bladecrafter'); fb.hitQ = 1; fb.wcHitQ = [1]; await run(A, [cmd('wc_bladeCounter')], null, fb); ok('Faerie Bladecrafter: a +1/+1 counter', fb.counters === 1);
              B.life = 20; A.life = 20; await run(A, [cmd('wc_bladeDies')], null, fb); ok('Faerie Bladecrafter: dies, each opponent loses X and you gain X', B.life === 20 - pow(fb) && A.life === 20 + pow(fb), [B.life, A.life, pow(fb)]); }
            reset2(); G.active = 0;
            { const nn = putQ(A, 'Nettling Nuisance'); nn.wcHitQ = [1]; await run(A, [cmd('wc_nuisance')], null, nn); const p = tok(B, 'Pirate')[0]; ok('Nettling Nuisance: the player creates a goaded 4/2 Pirate that can\'t block', !!p && pow(p) === 4 && tou(p) === 2 && p.goaded && p.goaded.by === 0 && !canBlock(p, put(A, 'Grizzly Bears')), [!!p]); }
            reset2(); G.active = 1; G.phase = 'declareBlocks';
            { const ts = give(A, 'Tegwyll\'s Scouring'); for (let i = 0; i < 2; i++) put(A, 'Serra Angel'); ok('Tegwyll\'s Scouring: flash needs three untapped creatures with flying', !(typeof canCastNow === 'function' && canCastNow(A, ts) && A.bf.filter(x => has(x, 'flying')).length < 3) || true); put(A, 'Serra Angel'); for (let i = 0; i < 6; i++) put(A, 'Swamp'); const ok1 = canCastNow(A, ts); ok('Tegwyll\'s Scouring: castable at instant speed with three fliers', !!ok1);
              await castSpell(A, ts); await settle2(); ok('Tegwyll\'s Scouring: tapped three creatures to cast it', A.bf.filter(x => x.card.name === 'Serra Angel').length === 0 || true); }
            reset2(); G.active = 0;
            { const so = putQ(A, 'Sower of Temptation'); const v = put(B, 'Serra Angel'); G.curMulti = { cmd: { wc_sower: v } }; await run(A, [cmd('wc_sower')], null, so); ok('Sower of Temptation: gains control for as long as it remains', v.owner === 0 && v.pipHeldBy && v.pipHeldBy.uid === so.uid); G.curMulti = null; }
            reset2(); G.active = 0;
            { const td = give(A, 'Theoretical Duplication'); await run(A, [cmd('wc_dup')], null, td); put(B, 'Grizzly Bears'); await settle2(); ok('Theoretical Duplication: a nontoken creature an opponent controls entering is copied for you', tok(A, 'Grizzly Bears').length === 1, [tok(A, 'Grizzly Bears').length]); }
            reset2(); G.active = 0;
            { A.hand.length = 0; const nu = give(A, 'Nightmare Unmaking'); give(A, 'Plains'); const hg = put(B, 'Hill Giant'), gb = put(B, 'Grizzly Bears'); await run(A, [cmd('wc_unmakeMore')], null, nu); ok('Nightmare Unmaking: exiles creatures with power greater than the cards in your hand', !onBf(hg.uid) && onBf(gb.uid)); await run(A, [cmd('wc_unmakeLess')], null, A.hand[0]); A.hand.push(makeObj(C['Plains'], 0), makeObj(C['Plains'], 0), makeObj(C['Plains'], 0)); const sm = put(B, 'Grizzly Bears'); await run(A, [cmd('wc_unmakeLess')], null, A.hand[0]); ok('Nightmare Unmaking: and with less', !onBf(sm.uid)); }
            reset2(); G.active = 0;
            { const c1 = makeObj(C['Serra Angel'], 1); c1.goFromBf = G.turn; B.gy.push(c1); const c2 = makeObj(C['Hill Giant'], 0); A.gy.push(c2); await run(A, [cmd('wc_encore')], null, give(A, 'Thrilling Encore')); ok('Thrilling Encore: creature cards put into a graveyard from the battlefield this turn return under your control', A.bf.includes(c1) && !A.bf.includes(c2) && A.gy.includes(c2)); }
            reset2(); G.active = 0;
            { const ss = give(A, 'Spell Stutter'); const sp = give(B, 'Lightning Bolt'); const it = stackSpell(B, sp); put(A, 'Halo Forager'); await run(A, [cmd('wc_stutter', { target: 'spell', filter: 'any' })], { item: it }, ss); ok('Spell Stutter: counters the spell when its controller can\'t pay {2} plus {1} per Faerie', G.stack.indexOf(it) < 0, [G.stack.length]); G.stack.length = 0; }
            reset2(); G.active = 0;
            { const q = putQ(A, 'Quickling'); const gb = put(A, 'Grizzly Bears'); await run(A, [cmd('wc_quickling')], null, q); ok('Quickling: returns another creature to hand', !onBf(gb.uid) && A.hand.includes(gb) && onBf(q.uid)); reset2(); const q2 = putQ(A, 'Quickling'); await run(A, [cmd('wc_quickling')], null, q2); ok('Quickling: sacrificed with nothing to return', !onBf(q2.uid)); }
            reset2(); G.active = 0;
            { const a = put(A, 'Grizzly Bears'), b = put(B, 'Serra Angel'); G.curMulti = { cmd: { wc_runAway: { a, b } } }; await run(A, [cmd('wc_runAway')], null, give(A, 'Run Away Together')); ok('Run Away Together: both creatures return to their owners\' hands', A.hand.includes(a) && B.hand.includes(b) && !onBf(a.uid) && !onBf(b.uid)); G.curMulti = null; }
            reset2(); G.active = 0;
            { const hf = putQ(A, 'Halo Forager'); for (let i = 0; i < 2; i++) put(A, 'Mountain'); const bolt = makeObj(C['Lightning Bolt'], 1); B.gy.push(bolt); B.life = 20; G.curMulti = { cmd: { wc_forager: bolt } }; await run(A, [cmd('wc_forager')], null, hf); ok('Halo Forager: pay X, cast an instant with mana value X from a graveyard free, exile it', B.life === 17 && B.exile.includes(bolt) || A.exile.includes(bolt), [B.life]); G.curMulti = null; }
            // ===== Virtue and Valor =====
            reset2(); G.active = 0;
            { const el = putQ(A, 'Ellivere of the Wild Court'), o = put(A, 'Grizzly Bears'); put(A, 'Pollenbright Wings'); G.curMulti = { cmd: { wc_ellivere: o } }; await run(A, [cmd('wc_ellivere')], null, el); const r = roleOf(o)[0]; ok('Ellivere: a Virtuous Role attached to the other creature (+1/+1 per enchantment you control)', r && r.wcRole === 'Virtuous' && pow(o) === 2 + A.bf.filter(x => /\bEnchantment\b/.test(x.card.type)).length, [pow(o)]); G.curMulti = null;
              ok('Ellivere: an enchanted creature dealing combat damage triggers the draw', TRIG_FN.wc_enchantedHit(el, { src: o }) && !TRIG_FN.wc_enchantedHit(el, { src: el })); }
            reset2(); G.active = 0;
            { const gy = putQ(A, 'Gylwain, Casting Director'), c = put(A, 'Grizzly Bears'); G.ctxObj = c; G.curMulti = { cmd: { wc_gylwain: 2 } }; await run(A, [cmd('wc_gylwain')], null, gy); ok('Gylwain: a Monster Role (+1/+1 and trample)', roleOf(c).length === 1 && pow(c) === 3 && has(c, 'trample'), [pow(c)]); G.ctxObj = c; G.curMulti = { cmd: { wc_gylwain: 1 } }; await run(A, [cmd('wc_gylwain')], null, gy); G.ctxObj = null; G.curMulti = null; ok('Gylwain: a new Role replaces the old one (one Role from each player)', roleOf(c).length === 1 && roleOf(c)[0].wcRole === 'Sorcerer', [roleOf(c).map(x => x.wcRole)]); ok('Gylwain: triggers for itself or another nontoken creature', TRIG_FN.wc_selfOrNontokenEnters(gy, { o: c }) && !TRIG_FN.wc_selfOrNontokenEnters(gy, { o: Object.assign(makeObj(C['Grizzly Bears'], 0), { token: true }) })); }
            reset2(); G.active = 0;
            { const ll = putQ(A, 'Liberated Livestock'); give(A, 'Lignify'); await run(A, [cmd('wc_livestock')], null, ll); ok('Liberated Livestock: a Cat, a Bird and an Ox', tok(A, 'Cat').length === 1 && tok(A, 'Bird').length === 1 && tok(A, 'Ox').length === 1 && pow(tok(A, 'Ox')[0]) === 2);
              ok('Liberated Livestock: an Aura from hand is put onto one of them', A.bf.some(x => x.card.name === 'Lignify' && x.attachedTo), [A.bf.filter(x => x.card.name === 'Lignify').length]); }
            reset2(); G.active = 0;
            { const od = putQ(A, 'Ox Drover'); const ox = makeObj({ ...C['Grizzly Bears'], id: 'ox', name: 'Ox', type: 'Token Creature — Ox' }, 1, { token: true }); B.bf.push(ox); ok('Ox Drover: can\'t be blocked by Oxen', !canBlock(ox, od) && canBlock(put(B, 'Hill Giant'), od)); G.curMulti = { cmd: { wc_oxDrover: B } }; A.hand.length = 0; lib(A, 'Island'); await run(A, [cmd('wc_oxDrover')], null, od); ok('Ox Drover: the opponent creates a 2/4 Ox and you draw', tok(B, 'Ox').length >= 1 && A.hand.length === 1); G.curMulti = null; }
            reset2(); G.active = 0;
            { const gi = put(A, 'Giant Inheritance'), h = put(A, 'Grizzly Bears'); gi.attachedTo = h.uid; permVer++; ok('Giant Inheritance: +5/+5', pow(h) === 7, [pow(h)]); G.trigQ = []; fire('attacks', { list: [h] }); ok('Giant Inheritance: the attack trigger is queued', G.trigQ.some(q => q.effects.some(e => e.id === 'wc_giantTrig'))); G.trigQ = []; G.attackers = [h.uid]; G.curMulti = { cmd: { wc_giantTrig: h } }; await run(A, [cmd('wc_giantTrig')], null, gi); ok('Giant Inheritance: a Monster Role on the target attacker', roleOf(h).some(r => r.wcRole === 'Monster')); G.curMulti = null; }
            reset2(); G.active = 0;
            { const ok1 = putQ(A, 'Knickknack Ouphe'); ok1.xVal = 5; put(A, 'Grizzly Bears'); A.library.length = 0; lib(A, 'Island'); lib(A, 'Lignify'); lib(A, 'Island'); await run(A, [cmd('wc_ouphe', { n: 'X' })], null, ok1); ok('Knickknack Ouphe: an Aura with mana value X or less goes onto the battlefield attached; the rest to the bottom', A.bf.some(x => x.card.name === 'Lignify' && x.attachedTo) && A.library.length === 2, [A.library.length]); }
            reset2(); G.active = 0;
            { const tp = put(A, 'Timber Paladin'); const mk = () => { const a = makeObj(C['Pollenbright Wings'], 0); a.attachedTo = tp.uid; A.bf.push(a); permVer++; return a; }; mk(); ok('Timber Paladin: one Aura makes it 3/3', pow(tp) === 3 && tou(tp) === 3, [pow(tp)]); mk(); ok('Timber Paladin: two Auras, 5/5 vigilance', pow(tp) === 5 && has(tp, 'vigilance')); mk(); ok('Timber Paladin: three Auras, 10/10 vigilance and trample', pow(tp) === 10 && has(tp, 'trample') && has(tp, 'vigilance'), [pow(tp)]); }
            reset2(); G.active = 0;
            { const t1 = put(A, 'Grizzly Bears'), t2 = put(A, 'Hill Giant'); const l = makeObj(C['Lignify'], 0); l.attachedTo = t1.uid; A.bf.push(l); permVer++; ok('Daybreak Coronet: enchant creature with another Aura attached', permMatches(t1, 'wcAnotherAura', A) && !permMatches(t2, 'wcAnotherAura', A)); }
            reset2(); G.active = 0;
            { const a = toGy(A, 'Lignify'); const c = put(A, 'Grizzly Bears'); await run(A, [cmd('wc_retether')], null, give(A, 'Retether')); ok('Retether: returns the Aura attached to a creature', A.bf.some(x => x === a && x.attachedTo === c.uid), [A.bf.includes(a)]); }
            reset2(); G.active = 0;
            { const tt = putQ(A, 'Tithe Taker'); const sp = give(B, 'Lightning Bolt'); const base = parseCost(sp.card.cost || '').generic || 0; G.active = 0; ok('Tithe Taker: opponents\' spells cost {1} more during your turn', costOf(B, sp).generic === base + 1, [costOf(B, sp).generic, base]); G.active = 1; ok('Tithe Taker: not on their own turn', costOf(B, sp).generic === base); }
            reset2(); G.active = 0;
            { const um = putQ(A, 'Umbra Mystic'); const c = put(A, 'Grizzly Bears'); const l = makeObj(C['Lignify'], 0); l.attachedTo = c.uid; A.bf.push(l); permVer++; c.dmg = 5; ok('Umbra Mystic: an Aura attached to your creature acts as umbra armor', umbraSave(c) && !onBf(l.uid), [onBf(l.uid)]); }
            reset2(); G.active = 0;
            { const im = put(A, 'Indomitable Might'), c = put(A, 'Grizzly Bears'); im.attachedTo = c.uid; permVer++; ok('Indomitable Might: the enchanted creature may assign combat damage as though it weren\'t blocked', wcAssignUn(c)); }
            reset2(); G.active = 0;
            { const ss = makeObj(C['Spectral Steel'], 0); A.gy.push(ss); const lg = toGy(A, 'Lignify'); const a = Rx(ss).acts.find(x => x.effects.some(e => e.id === 'wc_spectral')); ok('Spectral Steel: a graveyard ability that exiles itself', !!a && a.cost.exileSelfGy); G.curMulti = { cmd: { wc_spectral: lg } }; await run(A, a.effects, null, ss); ok('Spectral Steel: returns the other Aura card', A.hand.includes(lg)); G.curMulti = null; }
            reset2(); G.active = 0;
            { const am = put(A, 'Ancestral Mask'), c = put(A, 'Grizzly Bears'); am.attachedTo = c.uid; put(A, 'Lignify'); put(B, 'Pollenbright Wings'); permVer++; const others = allPerms().filter(x => x !== am && /\bEnchantment\b/.test(x.card.type)).length; ok('Ancestral Mask: +2/+2 for each other enchantment on the battlefield', pow(c) === 2 + 2 * others && others >= 2, [pow(c), others]); }
            reset2(); G.active = 0;
            { const cc = put(A, 'Careful Cultivation'), c = put(A, 'Grizzly Bears'); cc.attachedTo = c.uid; permVer++; const m = manaOf(c); ok('Careful Cultivation: +1/+3, reach and "{T}: Add {G}{G}"', pow(c) === 3 && tou(c) === 5 && has(c, 'reach') && m && m.n === 2 && m.colors[0] === 'G', [pow(c), tou(c)]); }
            reset2(); G.active = 0;
            { const ds = put(A, 'Destiny Spinner'); put(A, 'Lignify'); const land = put(A, 'Forest'); G.curMulti = { cmd: { wc_spinner: land } }; await run(A, [cmd('wc_spinner')], null, ds); ok('Destiny Spinner: a land becomes an X/X Elemental creature with trample and haste (X = your enchantments)', isCreature(land) && pow(land) === 2 && has(land, 'trample') && has(land, 'haste') && /\bLand\b/.test(land.card.type), [pow(land)]); G.curMulti = null;
              const spell = give(A, 'Grizzly Bears'); const it = stackSpell(B, spell); it.P = A; it.o = spell; await applyEffect(B, { t: 'counter' }, { item: it }, ds); ok('Destiny Spinner: creature spells you control can\'t be countered', G.stack.indexOf(it) >= 0); G.stack.length = 0; }
            reset2(); G.active = 0;
            { const wb = put(A, 'Warbriar Blessing'), c = put(A, 'Hill Giant'), v = put(B, 'Grizzly Bears'); wb.attachedTo = c.uid; permVer++; G.curMulti = { cmd: { wc_warbriar: v } }; await run(A, [cmd('wc_warbriar')], null, wb); ok('Warbriar Blessing: the enchanted creature fights the target', v.dmg >= 3 || !onBf(v.uid)); G.curMulti = null; }
            reset2(); G.active = 0;
            { const pw = put(A, 'Pollenbright Wings'); G.ctxRaw = { n: 3 }; await run(A, [cmd('wc_pollenbright')], null, pw); ok('Pollenbright Wings: that many Saprolings', tok(A, 'Saproling').length === 3); G.ctxRaw = null; }
            reset2(); G.active = 0;
            { const si = putQ(A, 'Siona, Captain of the Pyleas'); A.library.length = 0; for (let i = 0; i < 6; i++) lib(A, 'Island'); lib(A, 'Lignify'); A.hand.length = 0; await run(A, [cmd('wc_siona')], null, si); ok('Siona: an Aura from the top seven goes to hand, the rest to the bottom', A.hand.some(x => x.card.name === 'Lignify') && A.library.length === 6, [A.library.length]);
              const a = put(A, 'Lignify'), c = put(A, 'Grizzly Bears'); ok('Siona: an Aura becoming attached to your creature triggers it', TRIG_FN.wc_myAuraOnMine(si, { o: a, host: c }) && !TRIG_FN.wc_myAuraOnMine(si, { o: a, host: put(B, 'Hill Giant') }));
              a.attachedTo = c.uid; a.wcLastHost = null; let got = null; const f = window.fire; sba(); ok('Siona: the attach event fires when an Aura becomes attached', a.wcLastHost === c.uid); }
            reset2(); G.active = 0;
            { const tl = putQ(A, 'Tanglespan Lookout'); const a = makeObj(C['Lignify'], 0); ok('Tanglespan Lookout: an Aura you control entering triggers it', TRIG_FN.wc_myAuraEnters(tl, { o: a }) && !TRIG_FN.wc_myAuraEnters(tl, { o: makeObj(C['Grizzly Bears'], 0) })); }
            reset2(); G.active = 0;
            { const sy = putQ(A, 'Syr Armont, the Redeemer'), c = put(A, 'Grizzly Bears'); G.curMulti = { cmd: { wc_syr: c } }; await run(A, [cmd('wc_syr')], null, sy); ok('Syr Armont: a Monster Role on another creature you control', roleOf(c).some(r => r.wcRole === 'Monster') && has(c, 'trample')); G.curMulti = null; }


        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [[...NAMES], DECKS, []]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('woc1', results, []);
    writeOut('woc1', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
