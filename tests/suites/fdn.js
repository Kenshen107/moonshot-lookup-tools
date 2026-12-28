// Foundations (2026-12-27): in-play checks for rules/fdn.js and 15zz-fdn.js.
'use strict';
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut } = require('../lib/harness');
const CARDS = ["Abyssal Harvester", "Arbiter of Woe", "Armasaur Guide", "Ashroot Animist", "Banner of Kinship", "Brineborn Cutthroat", "Cat Collector", "Cephalid Inkmage", "Chandra, Flameshaper", "Claws Out", "Curator of Destinies", "Divine Resilience", "Drake Hatcher", "Electroduplicate", "Felidar Savior", "Felling Blow", "Fiendish Panda", "Fiery Annihilation", "Fishing Pole", "Fleeting Flight", "Goblin Negotiation", "Grow from the Ashes", "Hare Apparent", "Heartfire Immolator", "Hidetsugu's Second Rite", "High-Society Hunter", "Infernal Vessel", "Inspiring Paladin", "Kaito, Cunning Infiltrator", "Kellan, Planar Trailblazer", "Kykar, Zephyr Awakener", "Lathril, Blade of the Elves", "Liliana, Dreadhorde General", "Lunar Insight", "Micromancer", "Midnight Snack", "Mischievous Pup", "Nine-Lives Familiar", "Perforating Artist", "Quick-Draw Katana", "Quilled Greatwurm", "Ravenous Amulet", "Revenge of the Rats", "Soul-Shackled Zombie", "Sphinx of Forgotten Lore", "Spinner of Souls", "Strongbox Raider", "Sun-Blessed Healer", "Thousand-Year Storm", "Tinybones, Bauble Burglar", "Valkyrie's Call", "Wardens of the Cycle", "Wildwood Scourge", "Witness Protection"];
const EXTRA = ["Grizzly Bears", "Serra Angel", "Sol Ring", "Island", "Forest", "Swamp", "Mountain", "Plains", "Lightning Bolt", "Divination", "Llanowar Elves", "Elvish Mystic", "Short Sword", "Savannah Lions", "Vampire Nighthawk"];
(async () => {
    const h = await launch({ profileDir: undefined });
    const { page, errors } = await openTestPage(h.ctx, h.server);
    await installHelpers(page);
    const r = await page.evaluate(async ([cards, extra]) => {
        const out = [];
        try {
            const ok = (label, cond, detail) => out.push([label, !!cond, detail]);
            const res = await resolveDeckCards(parseDeckText([...cards, ...extra].map(n => '1 ' + n).join('\n')).main);
            const C = {}; res.forEach(x => { C[x.card.name] = x.card; });
            cards.forEach(n => ok(n + ' reads as fully Automated', C[n] && rulesFor(C[n]).support === 'full', C[n] && rulesFor(C[n]).unhandled));
            const deck = () => ({ name: 'T', format: 'casual', entries: [{ card: C['Forest'], n: 60 }], source: 'test' });
            await newGame(deck(), deck());
            const [A, B] = G.players;
            const reset = () => {
                T.clear(); G.active = 0; G.turn = 8; G.phase = 'main1'; G.busy = false; G.over = false; G.stack.length = 0; G.attackers = []; G.blocks = {}; G.trigQ = []; G.endQ = []; G.m11Ask = []; G.players.forEach(P => { P.slaved = null; P.out = false; P.skip = null; P.lostTurn = 0; P.nextCastCopies = null; P.fdGain = null; P.gainedTurn = 0; P.gainedAmt = 0; P.attackedTurn = 0; P.emblems = []; });
                G.players.forEach(P => { P.isAI = true; P.life = 20; P.hand.length = 0; P.gy.length = 0; P.exile.length = 0; P.pool = []; P.library = []; P.command.length = 0; for (let i = 0; i < 20; i++) P.library.push(makeObj(C['Forest'], P.i)); });
            };
            const put = (P, n) => { const o = T.put(P, C[n]); o.sick = false; o.enteredTurn = G.turn - 1; return o; };
            const flush = async () => { sba(); await settle(); sba(); await settle(); };
            const hand = (P, n) => { const o = makeObj(C[n], P.i); P.hand.push(o); return o; };
            const run = async (o, i, t) => { const a = Rx(o).acts[i || 0]; await resolveEffects(A, a.effects, t || null, o); await flush(); };
            const lib = (P, n) => { const o = makeObj(C[n], P.i); P.library.push(o); return o; };
            const gy = (P, n) => { const o = makeObj(C[n], P.i); P.gy.push(o); return o; };
            const cast = async (n, t, P) => { const o = hand(P || A, n); pull((P || A).hand, o); await resolveEffects(P || A, Rx(o).spell, t || null, o); await flush(); return o; };
            reset();
            const fx = (o, ev) => Rx(o).trig.find(x => x.ev === ev).effects;
            const trig = async (o, ev, t, P) => { await resolveEffects(P || G.players[o.owner], fx(o, ev), t || null, o); await flush(); };
            const actId = (o, id) => actsOf(o).find(a => a.effects.some(e => e.id === id));

            const act = (o, id) => actsOf(o).find(a => a.effects.some(e => e.id === id));
            const use = async (o, id, t, multi) => { const a = act(o, id); G.curMulti = multi || null; await resolveEffects(G.players[o.owner], a.effects, t || null, o); G.curMulti = null; await flush(); };
            const etbRun = async (o, multi) => { G.curMulti = multi || null; await resolveEffects(G.players[o.owner], Rx(o).etb, null, o); G.curMulti = null; await flush(); };
            const spellRun = async (n, t, multi, more) => { const o = hand(A, n); pull(A.hand, o); Object.assign(o, more || {}); G.curMulti = multi || null; await resolveEffects(A, Rx(o).spell, t || null, o); G.curMulti = null; await flush(); return o; };
            const drain = async () => { await flush(); await runStack(); await flush(); };
            const named = (P, n) => P.bf.filter(o => o.card.name.toLowerCase() === n.toLowerCase());

            reset();
            { const h = put(A, 'Abyssal Harvester'), dead = gy(B, 'Serra Angel'), old = gy(B, 'Grizzly Bears'); dead.gyTurn = G.turn; old.gyTurn = G.turn - 1; await use(h, 'fd_harvest', null, { cmd: { fd_harvest: dead } }); const tok = A.bf.find(o => o.token); ok('Harvester copies it as a Nightmare', tok && hasType(tok, 'Nightmare') && pow(tok) === 4 && B.exile.includes(dead), A.bf.map(o => o.card.type)); const d2 = gy(B, 'Grizzly Bears'); d2.gyTurn = G.turn; await use(h, 'fd_harvest', null, { cmd: { fd_harvest: d2 } }); ok('and exiles the other Nightmare tokens', A.bf.filter(o => o.token).length === 1 && pow(A.bf.find(o => o.token)) === 2); ok('only cards that went there this turn', fdHarvestPool().indexOf(old) < 0); }
            reset();
            { hand(B, 'Forest'); put(A, 'Arbiter of Woe'); await drain(); ok('Arbiter: discard, drain, draw', !B.hand.length && B.life === 18 && A.life === 22 && A.hand.length === 1, [B.hand.length, B.life, A.life, A.hand.length]); }
            reset();
            { const g = put(A, 'Armasaur Guide'), b = put(A, 'Grizzly Bears'), c = put(A, 'Grizzly Bears'); ok('Guide needs three attackers', !TRIG_FN.fd_threeAttack(g, { list: [g, b] }) && TRIG_FN.fd_threeAttack(g, { list: [g, b, c] })); }
            reset();
            { const an = put(A, 'Ashroot Animist'), b = put(A, 'Grizzly Bears'); G.curMulti = { cmd: { fd_ashroot: b } }; await trig(an, 'attacks'); G.curMulti = null; ok('Animist gives +power and trample', pow(b) === 6 && has(b, 'trample'), [pow(b)]); }
            reset();
            { put(A, 'Grizzly Bears'); put(A, 'Grizzly Bears'); put(A, 'Serra Angel'); const bn = put(A, 'Banner of Kinship'); const was = chooseTypeFor; bn.chosenType = await chooseTypeFor(A, bn); await flush(); const t = bn.chosenType; ok('Banner counts the chosen type', bn.ctr.fellowship === A.bf.filter(o => isCreature(o) && hasType(o, t)).length && bn.ctr.fellowship >= 1, [t, bn.ctr.fellowship]); const c = A.bf.find(o => isCreature(o) && hasType(o, t)); ok('and pumps them', pow(c) === (Number(c.card.power) + bn.ctr.fellowship), pow(c)); }
            reset();
            { const bc = put(A, 'Brineborn Cutthroat'); ok('only on an opponent\'s turn', !TRIG_FN.fd_castOnOppTurn(bc, { P: A })); G.active = 1; ok('yes on theirs', TRIG_FN.fd_castOnOppTurn(bc, { P: A })); }
            reset();
            { put(A, 'Cat Collector'); gainLifeFor(A, 1); await drain(); gainLifeFor(A, 1); await drain(); ok('Cat on the first life gain only', A.bf.filter(o => o.token && /Cat/.test(o.card.name)).length === 1, A.bf.map(o => o.card.name)); }
            reset();
            { const ci = put(A, 'Cephalid Inkmage'), bl = put(B, 'Grizzly Bears'); ok('Inkmage blockable', canBlock(bl, ci)); for (let i = 0; i < 7; i++) gy(A, 'Forest'); ok('not with threshold', !canBlock(bl, ci)); }
            reset();
            { const ch = put(A, 'Chandra, Flameshaper'); A.library.push(makeObj(C['Divination'], 0), makeObj(C['Lightning Bolt'], 0), makeObj(C['Forest'], 0)); await use(ch, 'fd_chandraPlus'); ok('Chandra +2: three mana, three exiled, one playable', A.pool.length === 3 && A.exile.length === 3 && A.exile.filter(o => o.playUntil >= G.turn).length === 1, [A.pool.length, A.exile.length]); const b = put(A, 'Grizzly Bears'); await use(ch, 'fd_copyHaste', { o: b }); const tok = A.bf.find(o => o.token); ok('+1 copies with haste, sacrificed at end', tok && has(tok, 'haste') && tok.sacAtEnd === G.turn); const ult = Rx(ch).acts.find(a => a.loyalty === -4).effects[0]; const pw = put(B, 'Chandra, Flameshaper'); const v = validTargets(A, ult, ch); ok('-4 takes creatures and planeswalkers, not players', v.some(t => t.o === pw) && !v.some(t => t.p), v.length); }
            reset();
            { put(A, 'Felidar Savior'); await drain(); const c = hand(A, 'Claws Out'); ok('affinity for Cats', totalCost(A, c).generic === 2, totalCost(A, c)); }
            reset();
            { ['Forest', 'Serra Angel', 'Grizzly Bears', 'Sol Ring', 'Divination'].forEach(n => lib(A, n)); const cur = put(A, 'Curator of Destinies'); await drain(); ok('five cards split: hand plus graveyard', A.hand.length + A.gy.length === 5 && A.hand.length > 0 && A.gy.length > 0, [A.hand.length, A.gy.length]); ok('cannot be countered', Rx(cur).uncounterable); }
            reset();
            { const b = put(A, 'Grizzly Bears'), c = put(A, 'Serra Angel'); await spellRun('Divine Resilience', null, { cmd: { fd_resilience: [b.uid] } }); ok('one gains indestructible', has(b, 'indestructible') && !has(c, 'indestructible')); const k = await spellRun('Divine Resilience', null, null, { kicked: true }); ok('kicked: any number', has(b, 'indestructible') && has(c, 'indestructible')); }
            reset();
            { const dh = put(A, 'Drake Hatcher'); G.ctxRaw = { n: 3 }; await trig(dh, 'hitPlayer'); G.ctxRaw = null; ok('incubation counters', dh.ctr.incubation === 3, dh.ctr); const a = Rx(dh).acts[0]; ok('can hatch', canActivate(A, dh, a)); await activate(A, dh, a); await drain(); ok('a Drake for three counters', !dh.ctr.incubation && A.bf.some(o => o.token && has(o, 'flying')), [dh.ctr.incubation, A.bf.length]); }
            reset();
            { const b = put(A, 'Serra Angel'); await spellRun('Electroduplicate', { o: b }); const tok = A.bf.find(o => o.token); ok('a hasty copy that will be sacrificed', tok && pow(tok) === 4 && has(tok, 'haste') && tok.sacAtEnd === G.turn); ok('flashback read', !!Rx(hand(A, 'Electroduplicate')).flashback); }
            reset();
            { const b = put(A, 'Grizzly Bears'), c = put(A, 'Serra Angel'), f = put(A, 'Felidar Savior'); await drain(); ok('a counter on each of two others', b.counters === 1 && c.counters === 1 && !f.counters); }
            reset();
            { const mine = put(A, 'Grizzly Bears'), theirs = put(B, 'Grizzly Bears'); await spellRun('Felling Blow', null, { cmd: { fd_felling: { a: mine.uid, b: theirs.uid } } }); ok('counter then bite', mine.counters === 1 && !onBf(theirs.uid) && mine.dmg === 0, [mine.counters, mine.dmg]); }
            reset();
            { const p = put(A, 'Fiendish Panda'), back = gy(A, 'Llanowar Elves'), big = gy(A, 'Serra Angel'); gainLifeFor(A, 1); await drain(); ok('counter on life gain', p.counters === 1); G.curMulti = null; destroy(p); ok('power remembered', p.lastPow === 4, p.lastPow); ok('pool is cards up to that value, no Bears', fdPandaPool(A, p).includes(back) && !fdPandaPool(A, p).includes(p), fdPandaPool(A, p).map(o => o.card.name)); await drain(); ok('returns one to the battlefield', !!onBf(back.uid) || !!onBf(big.uid)); }
            reset();
            { const b = put(B, 'Serra Angel'), sw = put(B, 'Short Sword'); sw.attachedTo = b.uid; attVer++; await spellRun('Fiery Annihilation', null, { cmd: { fd_fiery: { c: b.uid, eq: sw.uid } } }); ok('creature exiled rather than dying, sword exiled', B.exile.includes(b) && B.exile.includes(sw) && !B.gy.length, [B.exile.map(o => o.card.name), B.gy.length]); }
            reset();
            { const pole = put(A, 'Fishing Pole'), b = put(A, 'Grizzly Bears'); pole.attachedTo = b.uid; attVer++; await flush(); const a = actsOf(b).find(x => x.fdPole); ok('the creature gets the ability', !!a); A.pool = ['C']; await activate(A, b, a); await drain(); ok('taps both, adds a bait counter', b.tapped && pole.tapped && pole.ctr.bait === 1, [b.tapped, pole.tapped, pole.ctr.bait]); b.tapped = false; await drain(); ok('untapping makes a Fish', pole.ctr.bait === 0 && A.bf.some(o => o.token && /Fish/.test(o.card.name)), [pole.ctr.bait, A.bf.map(o => o.card.name)]); }
            reset();
            { const b = put(A, 'Grizzly Bears'); await spellRun('Fleeting Flight', { o: b }); ok('counter and flying', b.counters === 1 && has(b, 'flying')); G.inCombatDamage = true; damage(b, 5, put(B, 'Serra Angel')); G.inCombatDamage = false; ok('no combat damage to it', b.dmg === 0); damage(b, 1, null); ok('other damage still lands', b.dmg === 1); }
            reset();
            { const b = put(B, 'Grizzly Bears'); b.dmg = 1; await spellRun('Goblin Negotiation', { o: b }, null, { xVal: 4 }); ok('excess damage makes Goblins', A.bf.filter(o => o.token).length === 3, A.bf.length); }
            reset();
            { await spellRun('Grow from the Ashes'); ok('one basic', A.bf.length === 1); await spellRun('Grow from the Ashes', null, null, { kicked: true }); ok('kicked: two more', A.bf.length === 3, A.bf.length); }
            reset();
            { put(A, 'Hare Apparent'); put(A, 'Hare Apparent'); await drain(); const n0 = A.bf.filter(o => o.token).length; put(A, 'Hare Apparent'); await drain(); ok('one Rabbit for each other Hare', A.bf.filter(o => o.token).length - n0 === 2, [n0, A.bf.length]); { const pr = deckProblems({ format: 'casual', cards: { [C['Hare Apparent'].id]: 20, [C['Forest'].id]: 20 }, name: 'x' }); ok('a deck may hold many', anyCopies(C['Hare Apparent']) && !pr.some(m => /copies/.test(m)), [C['Hare Apparent'].text, pr]); } }
            reset();
            { const hi = put(A, 'Heartfire Immolator'), b = put(B, 'Grizzly Bears'); A.pool = ['R']; hi.tp = 1; hi.tq = 1; await activate(A, hi, Rx(hi).acts[0], { o: b }); await drain(); ok('Immolator deals its power', !onBf(b.uid) && !onBf(hi.uid), [b.dmg]); }
            reset();
            { B.life = 9; await spellRun("Hidetsugu's Second Rite", { p: B }); ok('nothing unless exactly 10', B.life === 9); B.life = 10; await spellRun("Hidetsugu's Second Rite", { p: B }); ok('exactly 10 is lethal', B.life === 0); }
            G.over = false; reset();
            { put(A, 'High-Society Hunter'); const b = put(B, 'Grizzly Bears'); destroy(b); await drain(); ok('draws when another nontoken dies', A.hand.length === 1, A.hand.length); }
            reset();
            { const v = put(A, 'Infernal Vessel'); destroy(v); await drain(); const back = onBf(v.uid); ok('returns with two counters as a Demon', back && back.counters === 2 && hasType(back, 'Demon'), [back && back.counters]); destroy(v); await drain(); ok('but not a second time', !onBf(v.uid) && A.gy.includes(v)); ok('and is no Demon in the graveyard', !hasType(v, 'Demon')); }
            reset();
            { const p = put(A, 'Inspiring Paladin'), b = put(A, 'Grizzly Bears'); ok('no counter, no first strike', has(p, 'first strike') && !has(b, 'first strike')); b.counters = 1; ok('with a counter on your turn', has(b, 'first strike')); G.active = 1; ok('not on their turn', !has(b, 'first strike') && !has(p, 'first strike')); }
            reset();
            { const k = put(A, 'Kaito, Cunning Infiltrator'); const n = k.ctr.loyalty || 0; await trig(k, 'hitPlayer'); ok('loyalty on combat damage', k.ctr.loyalty === n + 1, [n, k.ctr.loyalty]); await use(k, 'fd_kaitoEmblem'); fire('cast', { P: B, o: makeObj(C['Divination'], 1) }); await drain(); ok('emblem: a Ninja for each spell anyone casts', A.bf.some(o => o.token && /Ninja/.test(o.card.name)), A.bf.map(o => o.card.name)); A.emblems.length = 0; }
            reset();
            { const k = put(A, 'Kellan, Planar Trailblazer'); await use(k, 'fd_rogue'); ok('Rogue needs a Detective', pow(k) === 2 && !has(k, 'double strike')); await use(k, 'fd_detective'); ok('becomes a Detective', hasType(k, 'Detective') && !hasType(k, 'Scout') && pow(k) === 2); lib(A, 'Serra Angel'); ok('and its hits exile a card', TRIG_FN.fd_det(k, { src: k })); await resolveEffects(A, [cmd('fd_kellanExile')], null, k); ok('playable this turn', A.exile.length === 1 && A.exile[0].playUntil === G.turn); await use(k, 'fd_rogue'); ok('Rogue 3/2 with double strike', pow(k) === 3 && tou(k) === 2 && has(k, 'double strike') && hasType(k, 'Rogue') && k.fdDet); destroy(k); await flush(); ok('the card is itself again', k.card.name === 'Kellan, Planar Trailblazer' && /Scout/.test(k.card.type) && !k.fdOrig); }
            reset();
            { const k = put(A, 'Kykar, Zephyr Awakener'), tr = Rx(k).trig.find(x => x.ev === 'cast'); ok('two modes', tr && tr.effects[0].modes.length === 2); const b = put(A, 'Grizzly Bears'); b.counters = 2; await resolveEffects(A, tr.effects[0].modes[0], null, k); ok('blink exiles', !onBf(b.uid) && A.exile.includes(b)); await runEndQueue(); await flush(); ok('and returns at the end step', !!onBf(b.uid) && b.counters === 0); }
            reset();
            { const l = put(A, 'Lathril, Blade of the Elves'); G.ctxRaw = { n: 2 }; await trig(l, 'hitPlayer'); G.ctxRaw = null; ok('that many Elves', A.bf.filter(o => o.token).length === 2); const a = act(l, 'fd_lathrilDrain'); ok('needs ten other Elves', !canActivate(A, l, a)); for (let i = 0; i < 8; i++) put(A, 'Llanowar Elves'); ok('ten is enough', canActivate(A, l, a)); await activate(A, l, a); await drain(); ok('drains ten', B.life === 10 && A.life === 30 && A.bf.filter(o => o !== l && o.tapped).length === 10, [B.life, A.life]); }
            reset();
            { const li = put(A, 'Liliana, Dreadhorde General'); put(B, 'Grizzly Bears'); put(B, 'Serra Angel'); put(B, 'Sol Ring'); put(B, 'Forest'); put(B, 'Forest'); await use(li, 'fd_lilianaUlt'); ok('keeps one of each type', B.bf.length === 3 && B.bf.filter(isCreature).length === 1, B.bf.map(o => o.card.name)); }
            reset();
            { put(A, 'Grizzly Bears'); put(A, 'Serra Angel'); put(A, 'Sol Ring'); put(A, 'Forest'); put(A, 'Grizzly Bears'); await spellRun('Lunar Insight'); ok('a card for each mana value', A.hand.length === 3, A.hand.length); }
            reset();
            { const m = put(A, 'Micromancer'); lib(A, 'Lightning Bolt'); await etbRun(m); ok('finds the one-drop instant', A.hand.some(o => o.card.name === 'Lightning Bolt')); }
            reset();
            { const s = put(A, 'Midnight Snack'); gainLifeFor(A, 4); await drain(); await use(s, 'fd_snack', { p: B }); ok('loses the life you gained', B.life === 16, B.life); }
            reset();
            { const b = put(A, 'Grizzly Bears'), pup = put(A, 'Mischievous Pup'); await etbRun(pup, { cmd: { fd_pup: b.uid } }); ok('returns another of yours', A.hand.includes(b) && !!onBf(pup.uid)); }
            reset();
            { const f = makeObj(C['Nine-Lives Familiar'], 0); f.wasCast = true; A.bf.push(f); fire('enters', { o: f }); ok('eight revival counters when cast', f.ctr.revival === 8, f.ctr); destroy(f); await drain(); ok('queued for the end step', (G.endQ || []).length === 1 || !!onBf(f.uid), [(G.endQ || []).length, A.gy.map(o => o.card.name), G.stack.length]); await runEndQueue(); await flush(); ok('back with seven', !!onBf(f.uid) && f.ctr.revival === 7, f.ctr); const g2 = put(A, 'Nine-Lives Familiar'); destroy(g2); await drain(); await runEndQueue(); ok('none if it was not cast', !onBf(g2.uid)); }
            reset();
            { const p = put(A, 'Perforating Artist'); put(B, 'Sol Ring'); A.attackedTurn = G.turn; await trig(p, 'end'); ok('loses 3 or gives something up', B.life === 17 || !B.bf.length, [B.life, B.bf.length]); await trig(p, 'end'); await trig(p, 'end'); ok('with nothing left, loses life', B.life < 20); }
            reset();
            { const k = put(A, 'Quick-Draw Katana'), b = put(A, 'Grizzly Bears'); k.attachedTo = b.uid; attVer++; ok('on your turn: +2 and first strike', pow(b) === 4 && has(b, 'first strike')); G.active = 1; ok('not on theirs', pow(b) === 2 && !has(b, 'first strike')); }
            reset();
            { const w = put(A, 'Quilled Greatwurm'), b = put(A, 'Grizzly Bears'); G.attackers = [b.uid]; G.blocks = {}; G.defender = 1; b.atkTo = 1; G.phase = 'combat'; await combatDamage(A); await drain(); ok('combat damage grows it', b.counters === 2, b.counters); G.attackers = []; G.phase = 'main1'; b.counters = 6; const c = gy(A, 'Quilled Greatwurm'); ok('castable from the graveyard with six counters', castAsOk(A, c, 'fdWurm')); b.counters = 5; ok('not with five', !castAsOk(A, c, 'fdWurm')); b.counters = 6; c.castAs = 'fdWurm'; c.fdWurmPay = true; await payAddCost(A, c); ok('removes six', b.counters === 0, b.counters); }
            reset();
            { const r = put(A, 'Ravenous Amulet'), b = put(A, 'Grizzly Bears'); A.pool = ['C']; await activate(A, r, Rx(r).acts[0]); await drain(); ok('draws and gets a soul counter', !onBf(b.uid) && A.hand.length === 1 && r.ctr.soul === 1, [A.hand.length, r.ctr.soul]); r.tapped = false; A.pool = ['C', 'C', 'C', 'C']; await activate(A, r, Rx(r).acts[1]); await drain(); ok('cashing in drains by the counters', B.life === 19, B.life); }
            reset();
            { gy(A, 'Grizzly Bears'); gy(A, 'Serra Angel'); await spellRun('Revenge of the Rats'); const rats = A.bf.filter(o => o.token); ok('a tapped Rat per creature card', rats.length === 2 && rats.every(o => o.tapped), rats.length); ok('flashback read', !!Rx(hand(A, 'Revenge of the Rats')).flashback); }
            reset();
            { const z = put(A, 'Soul-Shackled Zombie'), c = gy(B, 'Serra Angel'), d = gy(B, 'Forest'); await etbRun(z, { cmd: { fd_shackled: [c, d] } }); ok('exiles two and drains for the creature', B.exile.length === 2 && B.life === 18 && A.life === 22, [B.exile.length, B.life]); }
            reset();
            { const s = put(A, 'Sphinx of Forgotten Lore'), c = gy(A, 'Divination'); G.curMulti = { cmd: { fd_sphinx: c } }; await trig(s, 'attacks'); G.curMulti = null; ok('flashback for its mana cost', c.tdFlashTurn === G.turn && !!Rx(c).flashback, Rx(c).flashback); }
            reset();
            { put(A, 'Spinner of Souls'); lib(A, 'Serra Angel'); lib(A, 'Forest'); const b = put(A, 'Grizzly Bears'); destroy(b); await drain(); ok('reveals until a creature', A.hand.some(o => o.card.name === 'Serra Angel'), A.hand.map(o => o.card.name)); }
            reset();
            { const s = put(A, 'Strongbox Raider'); await etbRun(s); ok('nothing without an attack', !A.exile.length); A.attackedTurn = G.turn; await etbRun(s); ok('exiles two, one playable until your next turn', A.exile.length === 2 && A.exile.filter(o => o.playUntil > G.turn).length === 1, A.exile.map(o => o.playUntil)); }
            reset();
            { const h = put(A, 'Sun-Blessed Healer'), c = gy(A, 'Sol Ring'); await etbRun(h); ok('nothing unless kicked', A.gy.includes(c)); h.kicked = true; await etbRun(h, { cmd: { fd_healer: c } }); ok('kicked returns it', !!onBf(c.uid)); }
            reset();
            { const st = put(A, 'Thousand-Year Storm'); const first = makeObj(C['Lightning Bolt'], 0); G.castKinds = { 0: { turn: G.turn, instant: 2, sorcery: 0, otter: 0 } }; const item = { id: stackSeq++, kind: 'spell', o: first, P: A, target: { p: B }, name: 'Lightning Bolt' }; G.stack.push(item); const ctx = { P: A, o: first }; ok('counts the earlier spells', TRIG_FN.fd_stormCast(st, ctx) && first.fdStorm.prior === 1, first.fdStorm.prior); G.ctxRaw = ctx; await trig(st, 'cast'); G.ctxRaw = null; ok('one copy for one earlier spell (both hit)', B.life === 14, B.life); }
            reset();
            { put(A, 'Tinybones, Bauble Burglar'); await flush(); const d = hand(B, 'Serra Angel'); await discardChosen(B, 'test'); await drain(); await drain(); ok('stashed and yours to play on your turn', A.exile.includes(d) && d.fdStash && d.playUntil === G.turn && d.anyMana, [A.exile.length, B.gy.length]); G.active = 1; sba(); ok('not on their turn', d.playUntil < G.turn); }
            reset();
            { put(A, "Valkyrie's Call"); const b = put(A, 'Grizzly Bears'); destroy(b); await drain(); const back = onBf(b.uid); ok('returns as a flying Angel with a counter', back && back.counters === 1 && hasType(back, 'Angel') && has(back, 'flying')); destroy(b); await drain(); ok('an Angel stays dead', !onBf(b.uid)); }
            reset();
            { const w = put(A, 'Wardens of the Cycle'), tr = Rx(w).trig.find(x => x.ev === 'end'); ok('morbid with two modes', tr && tr.cond && tr.effects[0].modes.length === 2); await resolveEffects(A, tr.effects[0].modes[1], null, w); ok('draw and lose 1', A.hand.length === 1 && A.life === 19); }
            reset();
            { const w = put(A, 'Wildwood Scourge'), b = put(A, 'Grizzly Bears'); w.counters = 1; putCounters(b, 1, A); await drain(); ok('grows when another gets counters', w.counters === 2, w.counters); }
            reset();
            { const angel = put(B, 'Serra Angel'), wp = put(A, 'Witness Protection'); wp.attachedTo = angel.uid; attVer++; await flush(); ok('a 1/1 Citizen with no abilities', pow(angel) === 1 && tou(angel) === 1 && !has(angel, 'flying') && angel.card.name === 'Legitimate Businessperson' && hasType(angel, 'Citizen') && !hasType(angel, 'Angel'), [pow(angel), angel.card.name]); destroy(wp); await flush(); ok('back to itself when it leaves', angel.card.name === 'Serra Angel' && has(angel, 'flying')); }
        } catch (e) { out.push([`threw after ${out.length} checks: ${e.message}`, false, String(e.stack).split('\n').slice(0, 5)]); }
        return out;
    }, [CARDS, EXTRA]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('fdn', results, []);
    writeOut('m13', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
