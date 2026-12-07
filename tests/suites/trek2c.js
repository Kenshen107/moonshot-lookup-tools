// Star Trek batch c (2026-12-07): Starfleet Spanner Jockey to Zefram Cochrane read fully and do what their cards say.
'use strict';
require('../lib/trek2').run('trek2c', async ({ ok, need, put, lands, fresh, settle2, logged, etb, full, C }) => {
    const names = ['Starfleet Spanner Jockey', 'Stray from History', 'Subspace Anomaly', 'Sulu, Heroic Helmsman', 'Sulu, Space Swashbuckler', 'Suus Mahna Practitioner', 'Sylvia Tilly, Joy of Discovery', 'Targ Wrangler', 'Tasha Yar, Out of Time', 'Tell Me What You See', 'Test of Identity', 'Test of Priorities', 'The Caretaker', 'The Destruction of Praxis', 'The Measure of a Man', 'The Naked Time', 'The Needs of the Many', 'Troi, Winging It', 'Uhura, Xenolinguist', 'Vulcan Mind-Meld', 'Warp Speed', 'Will Riker, First in the Field', 'Worf, Still Not Merry', 'Zefram Cochrane, Warp Pioneer'];
    names.forEach(n => ok(`${n} reads as fully Automated`, full(n), rulesFor(need(n)).why));
    ['Sol Ring', 'Lightning Bolt', 'Pacifism', 'Goblin Guide', 'H.M.S. Bounty, Unlikely Timeship', 'Swamp', 'Island', 'Mountain', 'Plains', 'Forest', 'Andoria', 'Bajor', 'Bonesplitter', 'Chekov and McCoy', 'Spock, Voice of Reason'].forEach(need);
    { // Starfleet Spanner Jockey
        let [A, B] = await fresh(); const s = put(A, 'Starfleet Spanner Jockey'); s.sick = false;
        ok('the Spanner Jockey has defender and cannot attack at first', has(s, 'defender') && !canAttackWith(s));
        fire('cast', { P: A, o: makeObj(need('Pacifism'), 0), target: null }); ok('after a noncreature spell this turn it can attack', canAttackWith(s));
        G.turn++; ok('but not on a later turn', !canAttackWith(s));
        fire('cast', { P: A, o: makeObj(need('Goblin Guide'), 0), target: null }); ok('a creature spell does not count', !canAttackWith(s));
    }
    { // Stray from History
        let [A, B] = await fresh(); const m = makeObj(need('Stray from History'), 0); ok('Stray from History has two modes', Rx(m).modes && Rx(m).modes.length === 2);
        A.gy.push(makeObj(need('Grizzly Bears'), 0), makeObj(need('H.M.S. Bounty, Unlikely Timeship'), 0), makeObj(need('Sol Ring'), 0));
        await resolveEffects(A, Rx(m).modes[0], null, m); await settle2();
        ok('mode one returns creature and/or Spacecraft cards (up to two), not Sol Ring', A.hand.filter(x => ['Grizzly Bears', 'H.M.S. Bounty, Unlikely Timeship'].includes(x.card.name)).length === 2 && A.gy.some(x => x.card.name === 'Sol Ring'), [A.hand.map(x => x.card.name), A.gy.map(x => x.card.name)]);
        B.hand.length = 0; B.hand.push(makeObj(need('Island'), 1), makeObj(need('Lightning Bolt'), 1));
        await CMD.t2c_peekExile(A, {}, { p: B }, m); ok('mode two exiles a nonland card from their hand', B.exile.some(x => x.card.name === 'Lightning Bolt') && B.hand.length === 1 && B.hand[0].card.name === 'Island', [B.hand.map(x => x.card.name), B.exile.map(x => x.card.name)]);
    }
    { // Subspace Anomaly
        let [A, B] = await fresh(); const sa = put(A, 'Subspace Anomaly'); sa.sick = false; lands(A, 5, 'Plains'); const a = Rx(sa).acts.find(x => x.cost.sacSelf);
        ok('Subspace Anomaly has its sacrifice ability', !!a); await activate(A, sa, a); await settle2();
        ok('two 1/1 Officer tokens and a tapped New Planet', A.bf.filter(x => x.token && /Officer/.test(x.card.type)).length === 2 && A.bf.some(x => x.card.name === 'New Planet' && x.tapped) && !onBf(sa.uid), A.bf.map(x => x.card.name));
    }
    { // Sulu, Heroic Helmsman
        let [A, B] = await fresh(); const su = put(A, 'Sulu, Heroic Helmsman'); const gb = put(A, 'Grizzly Bears');
        ok('Sulu counts as tripled power for crew and station', crewPow(su) === 6 && crewPow(gb) === 2, [crewPow(su), crewPow(gb)]);
        ok('crewPick counts the tripled power (Sulu alone crews a 6)', (() => { const v = put(A, 'Collation Trimatrix'); const p = crewPick(A, v, 6); return !!p && p.includes(su); })());
        const ship = put(A, 'H.M.S. Bounty, Unlikely Timeship'); const c0 = ship.ctr.charge || 0; gb.tapped = true;
        await CMD.tkStation(A, {}, null, ship); ok('stationing with Sulu adds 6 charge counters', (ship.ctr.charge || 0) - c0 === 6 && su.tapped, [(ship.ctr.charge || 0) - c0, su.tapped]);
    }
    { // Sulu, Space Swashbuckler
        let [A, B] = await fresh(); const su = put(A, 'Sulu, Space Swashbuckler'); const h0 = A.hand.length;
        fire('tapped', { o: su }); await settle2(); ok('no Equipment or Spacecraft entered yet: no card', A.hand.length === h0);
        put(A, 'Bonesplitter'); await settle2(); fire('tapped', { o: su }); await settle2(); ok('after an Equipment entered this turn, tapping Sulu draws a card', A.hand.length === h0 + 1, A.hand.length - h0);
    }
    { // Suus Mahna and Warp Speed
        let [A, B] = await fresh(); const s = put(A, 'Suus Mahna Practitioner'); ['Plains', 'Island', 'Swamp'].forEach(n => put(A, n)); const a = Rx(s).acts[0];
        ok('Suus Mahna Practitioner: the ability costs {1} less per differently named land', a && actCost(s, a).generic + actCost(s, a).U === 2, JSON.stringify(a && actCost(s, a)));
    }
    { // Sylvia Tilly
        let [A, B] = await fresh(); const t = put(A, 'Sylvia Tilly, Joy of Discovery'); const gb = put(A, 'Grizzly Bears'); const l = put(A, 'Plains'); A.gy.push(makeObj(need('Island'), 0));
        await CMD.t2c_tilly(A, {}, null, t); ok('Sylvia Tilly: pay {1}, exile a graveyard card, a +1/+1 counter on a creature', l.tapped && A.exile.length === 1 && A.bf.filter(isCreature).reduce((a, x) => a + x.counters, 0) === 1, [l.tapped, A.exile.length]);
        const n0 = A.bf.filter(isCreature).reduce((a, x) => a + x.counters, 0); A.gy.push(makeObj(need('Island'), 0)); l.tapped = true;
        await CMD.t2c_tilly(A, {}, null, t); ok('with no mana she does nothing', A.bf.filter(isCreature).reduce((a, x) => a + x.counters, 0) === n0 && A.gy.length === 1);
    }
    { // Targ Wrangler
        let [A, B] = await fresh(); const tw = put(A, 'Targ Wrangler'); const gb = put(A, 'Grizzly Bears'); const ld = put(A, 'Plains');
        await CMD.t2c_targ(A, {}, null, tw); ok('Targ Wrangler: nothing if it did not attack', onBf(tw.uid) && onBf(gb.uid));
        tw.t2cAtk = G.turn; await CMD.t2c_targ(A, {}, null, tw); ok('if it attacked, you sacrifice a nonland permanent (never a land)', A.bf.filter(x => !/Land/.test(x.card.type)).length === 1 && onBf(ld.uid), A.bf.map(x => x.card.name));
        fire('attacks', { list: [gb] }); ok('attacking is recorded', gb.t2cAtk === G.turn);
    }
    { // Tasha Yar
        let [A, B] = await fresh(); const ty = makeObj(need('Tasha Yar, Out of Time'), 0); A.gy.push(ty); lands(A, 3, 'Mountain');
        const a = actsOf(ty).find(x => /Create a token that's a copy/.test(x.text || '')); ok('Tasha Yar has a graveyard ability', !!a && a.sorcery, actsOf(ty).map(x => x.text));
        await activate(A, ty, a); await settle2();
        ok('exiling her from the graveyard makes a token copy', A.exile.includes(ty) && A.bf.some(x => x.token && x.card.name === 'Tasha Yar, Out of Time'), [A.exile.map(x => x.card.name), A.bf.map(x => x.card.name)]);
        await runEndQueue(); await settle2(); ok('which is sacrificed at the next end step', !A.bf.some(x => x.card.name === 'Tasha Yar, Out of Time'));
    }
    { // Tell Me What You See
        let [A, B] = await fresh(); const e = put(A, 'Tell Me What You See'); const h0 = A.hand.length;
        await CMD.t2c_tellMe(A, {}, { p: B }, e); ok('Tell Me What You See: a healthy opponent takes 4 life loss', B.life === 36 && A.hand.length === h0, [B.life, A.hand.length - h0]);
        B.life = 5; await CMD.t2c_tellMe(A, {}, { p: B }, e); ok('a low-life opponent lets you draw instead', B.life === 5 && A.hand.length === h0 + 1, [B.life, A.hand.length - h0]);
    }
    { // Test of Identity
        let [A, B] = await fresh(); const m = makeObj(need('Test of Identity'), 0); ok('Test of Identity has two modes', Rx(m).modes && Rx(m).modes.length === 2);
        const bears = put(A, 'Grizzly Bears'), targ = put(A, 'Targ Wrangler'); const eff = Rx(m).modes[0][0];
        const v = validTargets(A, eff, m); ok('only a Klingon is a legal target', v.length === 1 && v[0].o === targ, v.map(x => x.o && x.o.card.name));
        const p0 = pow(targ); await CMD.t2c_klingonPump(A, {}, { o: targ }, m); ok('I Am Klingon: +1/+1 and double strike', pow(targ) === p0 + 1 && has(targ, 'double strike'));
        A.hand.length = 0; A.hand.push(makeObj(need('Island'), 0), makeObj(need('Plains'), 0)); const g0 = A.gy.length; await CMD.t2c_rummage2(A, {}, null, m); await settle2();
        ok('I Am Starfleet: discard a card, draw two', A.gy.length === g0 + 1 && A.hand.length === 3, [A.gy.length - g0, A.hand.length]);
    }
    { // Test of Priorities
        let [A, B] = await fresh(); const m = makeObj(need('Test of Priorities'), 0); ok('Test of Priorities has two modes', Rx(m).modes && Rx(m).modes.length === 2);
        const h0 = A.hand.length; await CMD.t2c_surveilDraw(A, {}, null, m); await settle2(); ok('Power to Engines: surveil 2, then draw', A.hand.length === h0 + 1, A.hand.length - h0);
        const x = put(A, 'Grizzly Bears'); await resolveEffects(A, Rx(m).modes[1], { o: x }, m); await settle2(); ok('Power to Life Support: exile the creature', !onBf(x.uid) && A.exile.includes(x));
        await runEndQueue(); await settle2(); ok('and it returns at the next end step', A.bf.some(y => y.card.name === 'Grizzly Bears'));
    }
    { // The Caretaker
        let [A, B] = await fresh(); const c = put(A, 'The Caretaker'); B.library.push(makeObj(need('Sol Ring'), 1), makeObj(need('Island'), 1)); const l0 = B.library.length;
        await CMD.t2c_caretaker(A, {}, { p: B }, c); ok('no dilemma this turn: nothing happens', B.library.length === l0);
        fire('dilemma', { P: A, o: null }); ok('facing a dilemma is recorded', A.t2cDilemma === G.turn);
        await CMD.t2c_caretaker(A, {}, { p: B }, c); await settle2();
        ok('The Caretaker: they exile until a nonland card, you cast it free', B.library.length === l0 - 2 && A.bf.some(x => x.card.name === 'Sol Ring') && B.exile.some(x => x.card.name === 'Island'), [B.library.length - l0, A.bf.map(x => x.card.name), B.exile.map(x => x.card.name)]);
        const tr = Rx(c).trig.find(t => t.ev === 'end' && t.who === 'each'); ok('it triggers at each end step', !!tr);
    }
    { // The Destruction of Praxis
        let [A, B] = await fresh(); const m = makeObj(need('The Destruction of Praxis'), 0); const gb = put(A, 'Grizzly Bears'), big = put(B, 'Species 8472'); ['Plains', 'Island', 'Swamp'].forEach(n => put(A, n));
        await CMD.t2c_praxis(A, {}, null, m); await settle2();
        ok('Destruction of Praxis: all creatures get -3/-3 (a 2/2 dies, a 7/5 becomes 4/2)', !onBf(gb.uid) && pow(big) === 4 && tou(big) === 2 && onBf(big.uid), [onBf(gb.uid), pow(big), tou(big)]);
        ok('and under six differently named lands there are no Klingon tokens', !A.bf.some(x => x.token));
        ['Mountain', 'Forest', 'Andoria', 'Bajor'].forEach(n => put(A, n)); await CMD.t2c_praxis(A, {}, null, m); await settle2();
        ok('with seven named lands two 2/1 Klingon Warriors with haste appear (after the shrink)', A.bf.filter(x => x.token && /Klingon/.test(x.card.type) && has(x, 'haste')).length === 2, A.bf.map(x => x.card.name));
    }
    { // The Measure of a Man
        let [A, B] = await fresh(); const sg = put(A, 'The Measure of a Man'); const x = put(B, 'Grizzly Bears');
        await resolveEffects(A, Rx(sg).saga[1], { o: x }, sg); await settle2(); ok('chapter I exiles the creature', !onBf(x.uid) && B.exile.includes(x));
        await resolveEffects(A, Rx(sg).saga[2], null, sg); await settle2(); ok('chapter II investigates', A.bf.some(y => y.card.name === 'Clue'));
        const l0 = A.life; await resolveEffects(A, Rx(sg).saga[3], null, sg); await settle2(); ok('chapter III returns it under its owner\'s control and you gain 2 life', B.bf.includes(x) && A.life === l0 + 2, [B.bf.includes(x), A.life - l0]);
    }
    { // The Naked Time
        let [A, B] = await fresh(); const sg = put(A, 'The Naked Time'); await resolveEffects(A, Rx(sg).saga[2], null, sg);
        const gb = put(A, 'Grizzly Bears'); ok('The Naked Time: a creature entering this turn gets a +1/+1 counter and haste', gb.counters === 1 && has(gb, 'haste'), [gb.counters]);
        G.turn++; const g2 = put(A, 'Grizzly Bears'); ok('but not on a later turn', g2.counters === 0);
        ok('chapter III (sacrifice a land) is read', !!Rx(sg).saga[3] && !!Rx(sg).saga[1], Object.keys(Rx(sg).saga));
    }
    { // The Needs of the Many
        let [A, B] = await fresh(); const m = makeObj(need('The Needs of the Many'), 0); const gb = put(A, 'Grizzly Bears'); const l0 = A.life;
        CMD.t2c_needs(A, {}, null, m); ok('creatures gain hexproof and indestructible', has(gb, 'hexproof') && has(gb, 'indestructible'));
        ok('you cannot be targeted by an opponent and damage to you is prevented', !validTargets(B, { t: 'dmg', target: 'any' }, put(B, 'Grizzly Bears')).some(x => x.p === A), 'targets');
        damage(A, 5, put(B, 'Goblin Guide')); ok('damage that would be dealt to you is prevented', A.life === l0, A.life - l0);
        ok('and the spell exiles itself', m.exileAfter === true);
    }
    { // Troi, Winging It
        let [A, B] = await fresh(); put(A, 'Troi, Winging It'); G.active = 0; drawCards(B, 1); await settle2();
        ok('Troi: an opponent drawing during your turn makes a Faerie', A.bf.some(x => x.token && /Faerie/.test(x.card.type)), A.bf.map(x => x.card.name));
        const n = A.bf.length; G.active = 1; drawCards(B, 1); await settle2(); ok('but not during their turn', A.bf.length === n);
        G.active = 0; drawCards(A, 1); await settle2(); ok('or when you draw', A.bf.length === n);
    }
    { // Uhura
        let [A, B] = await fresh(); put(A, 'Uhura, Xenolinguist'); const l = put(A, 'Plains'); const h0 = A.hand.length; put(A, 'Grizzly Bears'); await settle2();
        ok('Uhura: a non-Human creature entering lets you pay {1} to draw', A.hand.length === h0 + 1 && l.tapped, [A.hand.length - h0, l.tapped]);
        l.tapped = false; put(A, 'Chekov and McCoy'); await settle2(); ok('a Human creature does nothing', A.hand.length === h0 + 1 && !l.tapped);
        put(B, 'Goblin Guide'); await settle2(); ok('an opponent\'s non-Human creature also triggers it', A.hand.length === h0 + 2, A.hand.length - h0);
    }
    { // Vulcan Mind-Meld
        let [A, B] = await fresh(); const m = makeObj(need('Vulcan Mind-Meld'), 0); B.library.push(makeObj(need('Sol Ring'), 1), makeObj(need('Goblin Guide'), 1), makeObj(need('Pacifism'), 1)); A.library.push(makeObj(need('Lightning Bolt'), 0));
        const al = A.library.length, bl = B.library.length; CMD.t2c_meld(A, {}, { p: B }, m);
        ok('they exile the top card of your library, you exile the top two of theirs', A.library.length === al - 1 && B.library.length === bl - 2 && B.exile.length === 1 && A.exile.length === 2, [A.library.length - al, B.library.length - bl]);
        ok('and each may play what they exiled (any mana)', A.exile.every(x => x.playUntil > G.turn && x.anyMana) && B.exile.every(x => x.playUntil > G.turn && x.anyMana));
        const gg = A.exile.find(x => x.card.name === 'Goblin Guide'); lands(A, 1, 'Plains'); await castSpell(A, gg); await settle2();
        ok('Goblin Guide (red) is cast with white mana', A.bf.some(x => x.card.name === 'Goblin Guide'), [A.bf.map(x => x.card.name), A.exile.map(x => x.card.name)]);
    }
    { // Will Riker
        let [A, B] = await fresh(); const r = put(A, 'Will Riker, First in the Field'); A.library.length = 0;
        A.library.push(makeObj(need('Sol Ring'), 0), makeObj(need('Mountain'), 0), makeObj(need('Goblin Guide'), 0), makeObj(need('Island'), 0), makeObj(need('Grizzly Bears'), 0)); // top is the last: Bears, Island, Goblin Guide, Mountain, Sol Ring
        CMD.t2c_riker(A, {}, null, r); await settle2();
        ok('Will Riker reveals until two lands and puts them onto the battlefield', A.bf.some(x => x.card.name === 'Island') && A.bf.some(x => x.card.name === 'Mountain'), A.bf.map(x => x.card.name));
        ok('the rest go to the bottom', A.library.length === 3 && A.library.some(x => x.card.name === 'Grizzly Bears') && A.library.some(x => x.card.name === 'Goblin Guide') && A.library.some(x => x.card.name === 'Sol Ring'), A.library.map(x => x.card.name));
        await runEndQueue(); await settle2(); ok('and the lands are sacrificed at the end step', !A.bf.some(x => x.card.name === 'Island') && !A.bf.some(x => x.card.name === 'Mountain'), A.bf.map(x => x.card.name));
    }
    { // Worf
        let [A, B] = await fresh(); const w = put(A, 'Worf, Still Not Merry'); const b1 = put(A, 'Grizzly Bears'), b2 = put(A, 'Goblin Guide'); G.attackers = [w.uid, b1.uid, b2.uid];
        await CMD.t2c_worf(A, {}, null, w); await settle2();
        const fs = A.bf.filter(x => x.token && /Faerie/.test(x.card.type)); ok('Worf makes a tapped and attacking Faerie for each attacking non-Faerie creature (3)', fs.length === 3 && fs.every(x => x.tapped && G.attackers.includes(x.uid)), [fs.length]);
        await CMD.t2c_worf(A, {}, null, w); ok('and the Faeries themselves do not count', A.bf.filter(x => x.token && /Faerie/.test(x.card.type)).length === 6, A.bf.filter(x => x.token).length);
    }
    { // Zefram Cochrane
        let [A, B] = await fresh(); const z = put(A, 'Zefram Cochrane, Warp Pioneer'); lands(A, 3, 'Plains'); const sr = makeObj(need('Sol Ring'), 0), sr2 = makeObj(need('Sol Ring'), 0), gb = makeObj(need('Grizzly Bears'), 0);
        A.library.push(sr2, sr);
        ok('an artifact spell on top of the library can be cast', t2cZefOk(A, sr) && topCastOk(A, sr));
        A.library[A.library.length - 1] = gb; ok('a creature spell on top is not allowed by Zefram', !t2cZefOk(A, gb)); A.library[A.library.length - 1] = sr;
        await castSpell(A, sr); await settle2(); ok('Zefram: casting it from the top puts it onto the battlefield', A.bf.some(x => x.card.name === 'Sol Ring'));
        ok('only once each turn', !t2cZefOk(A, sr2) );
        G.turn++; ok('and again next turn', t2cZefOk(A, sr2));
        const ship = put(A, 'H.M.S. Bounty, Unlikely Timeship'); ok('Spacecraft enter with two additional charge counters', (ship.ctr.charge || 0) >= 2, ship.ctr);
    }
});
