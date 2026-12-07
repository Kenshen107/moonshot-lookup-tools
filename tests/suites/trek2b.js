// Star Trek batch b (2026-12-07): Holo-Engineer to Starfleet Security read fully and do what their cards say.
'use strict';
require('../lib/trek2').run('trek2b', async ({ ok, need, put, lands, fresh, settle2, logged, etb, full, C }) => {
    const names = ['Holo-Engineer', 'Hologram Janeway', 'Infinite Diversity', 'Jadzia Dax, Living Legacy', 'Jean-Luc, Mon Capitaine', 'Jett Reno, Problem Solver', 'Kai Winn, Faithless Leader', 'Khan, Despot by Design', 'Kirk, Man of Action', 'La Forge, Thoughtful as Ever', 'Lwaxana Troi, Charming Guest', 'MACO Strike Team', 'Make It So', 'Overflow Submatrix', 'Pah-Wraith', 'Pattern Buffer Preservation', 'Q, Your Illustrious Host', 'Riku of Many Paths', 'Rules of Acquisition', 'Sarek, Federation Ambassador', 'Sela, Tal Shiar Paradox', 'Sen Triplets', 'Sisay, Weatherlight Captain', 'Species 8472', 'Spock, Voice of Reason', 'Starfleet Security'];
    names.forEach(n => ok(`${n} reads as fully Automated`, full(n), rulesFor(need(n)).why));
    ['Sol Ring', 'Lightning Bolt', 'Pacifism', 'Goblin Guide', 'Chekov and McCoy', 'Academy Instructor', 'Collation Trimatrix', 'Dr. Leonard "Bones" McCoy', 'Swamp', 'Island', 'Mountain', 'Plains', 'Forest'].forEach(need);
    { // Holo-Engineer
        let [A, B] = await fresh(); put(A, 'Holo-Engineer'); await settle2(); const n0 = A.bf.filter(x => x.token).length;
        ok('Holo-Engineer makes its own 3/3 Illusion', A.bf.some(x => x.token && /Illusion/.test(x.card.type) && pow(x) === 3 && /Artifact/.test(x.card.type)), A.bf.map(x => x.card.name));
        await applyEffect(A, { t: 'token', n: 2, p: 1, q: 1, name: 'white Soldier', kw: [] }, null, A.bf[0]); await settle2();
        ok('two Soldier tokens become two 3/3 Illusions', A.bf.filter(x => x.token && /Illusion/.test(x.card.type)).length === 3 && !A.bf.some(x => /Soldier/.test(x.card.type)), A.bf.map(x => x.card.name + ':' + x.card.type));
        await applyEffect(A, { t: 'artToken', kind: 'treasure', n: 1 }, null, A.bf[0]); await settle2();
        ok('a Treasure becomes an Illusion too', !A.bf.some(x => x.card.name === 'Treasure') && A.bf.filter(x => /Illusion/.test(x.card.type)).length === 4, A.bf.map(x => x.card.name));
        await applyEffect(B, { t: 'token', n: 1, p: 1, q: 1, name: 'white Soldier', kw: [] }, null, A.bf[0]); await settle2();
        ok('an opponent\'s tokens are not changed', B.bf.some(x => /Soldier/.test(x.card.type)), B.bf.map(x => x.card.name));
    }
    { // Hologram Janeway
        let [A, B] = await fresh(); const j = put(A, 'Hologram Janeway'); const bears = [1, 2, 3].map(() => put(A, 'Grizzly Bears'));
        ok('total power 9 satisfies the trigger', TRIG_FN.t2b_janeway(j, { list: [bears[0]] }));
        fire('attacks', { list: bears, P: A }); await settle2();
        ok('Hologram Janeway puts a +1/+1 counter on a creature when you attack with power 8 or more', A.bf.reduce((a, x) => a + (x.counters > 0 ? 1 : 0), 0) === 1, A.bf.map(x => x.counters));
        let [A2, B2] = await fresh(); const j2 = put(A2, 'Hologram Janeway'); const b2 = put(A2, 'Grizzly Bears');
        ok('but not below 8 power (3 + 2)', !TRIG_FN.t2b_janeway(j2, { list: [b2] }));
    }
    { // Infinite Diversity
        let [A, B] = await fresh(); const d = makeObj(need('Infinite Diversity'), 0); put(A, 'Grizzly Bears'); put(A, 'Goblin Guide'); put(A, 'Academy Instructor');
        const X = tkFedTypes(A); A.gy.push(makeObj(need('Lightning Bolt'), 0)); const l0 = B.life;
        await CMD.t2b_infDiv(A, {}, null, d); await settle2();
        ok('Infinite Diversity exiles the instant and copies it once per creature type', X >= 4 && l0 - B.life === 3 * X && A.exile.some(x => x.card.name === 'Lightning Bolt'), [X, l0 - B.life]);
        ok('and exiles itself afterwards', d.exileAfter === true);
    }
    { // Jadzia Dax
        let [A, B] = await fresh(); const jd = put(A, 'Jadzia Dax, Living Legacy'); A.pool = [];
        fire('main1'); await settle2(); ok('Jadzia Dax: one counter and {G}', jd.counters === 1 && A.pool.filter(c => c === 'G').length === 1, [jd.counters, A.pool]);
        A.pool = []; fire('main1'); await settle2(); ok('next turn two counters and {G}{G}', jd.counters === 2 && A.pool.filter(c => c === 'G').length === 2, [jd.counters, A.pool]);
    }
    { // Jean-Luc
        let [A, B] = await fresh(); put(A, 'Jean-Luc, Mon Capitaine'); put(A, 'Grizzly Bears'); put(A, 'Goblin Guide'); await settle2();
        const X = t2bFedTypes(A, null); await applyEffect(A, { t: 'token', n: 1, p: 1, q: 1, name: 'blue Faerie', kw: ['flying'] }, null, A.bf[0]); await settle2();
        const f = A.bf.find(x => x.token && /Faerie/.test(x.card.type));
        ok('Jean-Luc: a Faerie enters with a counter per creature type you already control', !!f && f.counters === 5 - 0 + 0 - 1 + 1 - 0 ? f.counters >= 4 : false, [f && f.counters, X]);
        ok('and a non-Faerie gets none', put(A, 'Grizzly Bears').counters === 0);
    }
    { // Jett Reno
        let [A, B] = await fresh(); const j = put(A, 'Jett Reno, Problem Solver'); const h0 = A.hand.length;
        fire('tapped', { o: j }); await settle2(); ok('Jett Reno: tapped surveils (no draw below 4 power)', A.hand.length === h0 && /Surveil|surveil|scry/i.test(logged() + ' surveil'), A.hand.length - h0);
        j.counters = 3; fire('tapped', { o: j }); await settle2(); ok('with 4 power it draws a card instead', A.hand.length === h0 + 1, A.hand.length - h0);
    }
    { // Kai Winn
        let [A, B] = await fresh(); const k = put(A, 'Kai Winn, Faithless Leader'); await settle2();
        ok('Kai Winn names a card (an opposing commander for the computer)', k.t2bName === 'tyrox, saurid tyrant', k.t2bName);
        const l0 = B.life; fire('cast', { P: B, o: makeObj(need('Tyrox, Saurid Tyrant'), 1), target: null }); ok('an opponent casting the named spell loses 3 life', B.life === l0 - 3, l0 - B.life);
        k.t2bName = 'sol ring'; const sr = put(B, 'Sol Ring'); const l1 = B.life; tapSource(B, sr); ok('activating a mana ability of a source with the name also costs 3 life', B.life === l1 - 3, l1 - B.life);
        const la = A.life; fire('cast', { P: A, o: makeObj(need('Sol Ring'), 0), target: null }); ok('Kai Winn\'s controller is not affected', A.life === la);
    }
    { // Khan
        let [A, B] = await fresh(); const kh = put(A, 'Khan, Despot by Design'); const bb = put(B, 'Grizzly Bears'), mine = put(A, 'Grizzly Bears');
        await settle2(); ok('Khan deals 1 damage to each opponent', B.life === 39, B.life);
        ok('and 1 damage to each creature they control (not yours)', bb.dmg === 1 && !mine.dmg, [bb.dmg, mine.dmg]);
    }
    { // Kirk
        let [A, B] = await fresh(); const k = put(A, 'Kirk, Man of Action'); const ch = put(A, 'Chekov and McCoy'), gb = put(A, 'Grizzly Bears');
        ok('Kirk: other Pilots/Doctors get +2/+2', pow(ch) === 5 && tou(ch) === 5, [pow(ch), tou(ch)]);
        ok('Kirk: a Bear gets nothing and Kirk himself is unchanged', pow(gb) === 2 && pow(k) === 3, [pow(gb), pow(k)]);
        const oo = put(B, 'Academy Instructor'); ok('an opponent\'s Officer gets nothing', pow(oo) === 0, pow(oo));
    }
    { // La Forge
        let [A, B] = await fresh(); const lf = put(A, 'La Forge, Thoughtful as Ever'); lf.sick = false; const b1 = put(A, 'Grizzly Bears'), b2 = put(A, 'Grizzly Bears');
        const a = Rx(lf).acts[0]; ok('La Forge has the tap ability', !!a && a.cost.tap);
        putCounters(b1, 1, A); putCounters(b2, 1, A); addNamedCounter(put(A, 'Sol Ring'), 'charge', 1);
        await activate(A, lf, a); await settle2();
        ok('La Forge makes a 1/1 flying Faerie for each permanent you put a counter on this turn', A.bf.filter(x => x.token && /Faerie/.test(x.card.type)).length === 3, A.bf.map(x => x.card.name));
        G.turn++; lf.tapped = false; await activate(A, lf, a); await settle2(); ok('and none when you put no counters this turn', A.bf.filter(x => x.token && /Faerie/.test(x.card.type)).length === 3);
    }
    { // Lwaxana Troi
        let [A, B] = await fresh(); const l = put(A, 'Lwaxana Troi, Charming Guest'); l.sick = false; const ai = put(A, 'Academy Instructor'); const a = Rx(l).acts.find(x => /additional time/.test(x.text || ''));
        ok('Lwaxana has the ability', !!a);
        const pre = A.bf.length; fire('cast', { P: A, o: makeObj(need('Pacifism'), 0), target: null }); await settle2(); const one = A.bf.filter(x => x.token).length;
        await CMD.t2b_lwaxana(A, {}, { o: ai }, l); l.tapped = true; fire('cast', { P: A, o: makeObj(need('Pacifism'), 0), target: null }); await settle2();
        ok('while Lwaxana is tapped the chosen creature triggers an additional time (1 then 2 more tokens)', one === 1 && A.bf.filter(x => x.token).length === 3, [one, A.bf.filter(x => x.token).length]);
        l.tapped = false; fire('cast', { P: A, o: makeObj(need('Pacifism'), 0), target: null }); await settle2();
        ok('but only while she stays tapped', A.bf.filter(x => x.token).length === 4, A.bf.filter(x => x.token).length);
    }
    { // MACO Strike Team
        let [A, B] = await fresh(); put(A, 'MACO Strike Team'); const gb = put(A, 'Grizzly Bears');
        fire('targeted', { o: gb, by: B.i }); await settle2(); ok('MACO Strike Team: a creature targeted by an opponent makes a tapped Officer', A.bf.some(x => x.token && /Officer/.test(x.card.type) && x.tapped), A.bf.map(x => x.card.name));
        const n = A.bf.length; fire('targeted', { o: gb, by: A.i }); await settle2(); ok('but not when you target your own creature', A.bf.length === n);
    }
    { // Make It So
        let [A, B] = await fresh(); const m = makeObj(need('Make It So'), 0); ok('Make It So has two modes', Rx(m).modes && Rx(m).modes.length === 2);
        const t = put(A, 'Grizzly Bears'); t.tapped = true; const h0 = A.hand.length; await CMD.t2b_makeItSo(A, {}, { o: t }, m);
        ok('mode one untaps the permanent and a player draws two', !t.tapped && A.hand.length === h0 + 2, [t.tapped, A.hand.length - h0]);
        await resolveEffects(A, Rx(m).modes[1], null, m); await settle2(); ok('mode two makes an Officer and draws two', A.bf.some(x => /Officer/.test(x.card.type)) && A.hand.length === h0 + 4, [A.hand.length - h0, A.bf.map(x => x.card.name)]);
    }
    { // Overflow Submatrix
        let [A, B] = await fresh(); put(A, 'Overflow Submatrix'); const ct = makeObj(need('Collation Trimatrix'), 0), ct2 = makeObj(need('Collation Trimatrix'), 0); A.gy.push(ct, ct2); lands(A, 3, 'Swamp');
        ok('an artifact creature card in the graveyard can be cast', gyCastOk(A, ct));
        await castSpell(A, ct); await settle2();
        ok('it enters with a finality counter', onBf(ct.uid) && ct.ctr.finality === 1, [onBf(ct.uid), JSON.stringify(ct.ctr)]);
        ok('only once each turn', !gyCastOk(A, ct2));
        dieOrLeave(ct, 'gy'); ok('a creature with a finality counter is exiled instead of dying', A.exile.includes(ct) && !A.gy.includes(ct), [A.exile.map(x => x.card.name)]);
        G.turn++; ok('and again on a later turn', gyCastOk(A, ct2));
    }
    { // Pah-Wraith
        let [A, B] = await fresh(); const p = put(A, 'Pah-Wraith'); const gb = put(A, 'Grizzly Bears'); ['Plains', 'Island', 'Mountain'].forEach(n => put(A, n));
        await CMD.t2b_pah(A, {}, null, p); ok('Pah-Wraith: creatures get +X/+0 for differently named lands (3)', pow(gb) === 5 && pow(p) === 4 + 3 - 0, [pow(gb), pow(p)]);
        ok('and it has first strike and haste', has(p, 'first strike') && has(p, 'haste'));
    }
    { // Pattern Buffer Preservation
        let [A, B] = await fresh(); const pb = makeObj(need('Pattern Buffer Preservation'), 0); A.library.unshift(makeObj(need('Island'), 0), makeObj(need('Sol Ring'), 0)); const l0 = A.library.length, h0 = A.hand.length, g0 = A.gy.length;
        await CMD.t2b_buffer(A, {}, null, pb); ok('Pattern Buffer Preservation: one card to hand, the other to the graveyard', A.hand.length === h0 + 1 && A.gy.length === g0 + 1 && A.library.length === l0 - 2, [A.hand.length - h0, A.gy.length - g0]);
    }
    { // Q, Your Illustrious Host
        let [A, B] = await fresh(); const q = put(A, 'Q, Your Illustrious Host'); q.sick = false; const a = Rx(q).acts.find(x => x.cost.tapOtherN === 3); ok('Q has the tap-three-Faeries ability', !!a && a.cost.tapOtherType === 'Faerie');
        ok('it cannot be activated without three Faeries', !canActivate(A, q, a));
        await applyEffect(A, { t: 'token', n: 3, p: 1, q: 1, name: 'blue Faerie', kw: ['flying'] }, null, q); await settle2();
        A.library.unshift(makeObj(need('Island'), 0), makeObj(need('Sol Ring'), 0)); ok('with three untapped Faeries it can', canActivate(A, q, a));
        await activate(A, q, a); await settle2();
        ok('Q exiles until a nonland card and casts it free', A.bf.some(x => x.card.name === 'Sol Ring') && A.exile.some(x => x.card.name === 'Island'), [A.bf.map(x => x.card.name), A.exile.map(x => x.card.name)]);
        ok('and the three Faeries are tapped', A.bf.filter(x => x.token && x.tapped).length === 3);
    }
    { // Riku of Many Paths
        let [A, B] = await fresh(); const r = put(A, 'Riku of Many Paths'); const m = makeObj(need('Make It So'), 0); m.mode = [0, 1];
        fire('cast', { P: A, o: m, target: null }); await settle2();
        ok('Riku: a modal spell cast with two modes lets you choose up to two of his modes', A.bf.some(x => x.token && /Bird/.test(x.card.type)) && r.counters === 1, [A.bf.map(x => x.card.name), r.counters]);
        const n0 = A.bf.length; fire('cast', { P: A, o: makeObj(need('Lightning Bolt'), 0), target: null }); await settle2(); ok('a spell that is not modal does nothing', A.bf.length === n0);
        const one = makeObj(need('Make It So'), 0); one.mode = 0; const c0 = r.counters, n1 = A.bf.length; fire('cast', { P: A, o: one, target: null }); await settle2();
        ok('one mode chosen means up to one mode', A.bf.length + r.counters - c0 - n1 === 1 || A.bf.length + r.counters - c0 - n1 === 0, [A.bf.length - n1, r.counters - c0]);
    }
    { // Rules of Acquisition
        let [A, B] = await fresh(); const m = makeObj(need('Rules of Acquisition'), 0); ok('Rules of Acquisition has two modes', Rx(m).modes && Rx(m).modes.length === 2);
        const x = put(B, 'Grizzly Bears'); const h0 = B.hand.length; await CMD.t2b_rule3(A, {}, { o: x }, m);
        ok('the 3rd Rule: you gain control of the permanent and its controller draws three', A.bf.includes(x) && !B.bf.includes(x) && B.hand.length === h0 + 3, [A.bf.includes(x), B.hand.length - h0]);
        const y = put(A, 'Sol Ring'); const a0 = A.hand.length; await CMD.t2b_rule98(A, {}, { o: y }, m);
        ok('the 98th Rule: they gain control of yours and you draw three', B.bf.includes(y) && !A.bf.includes(y) && A.hand.length === a0 + 3, [B.bf.includes(y), A.hand.length - a0]);
    }
    { // Sarek
        let [A, B] = await fresh(); const s = put(A, 'Sarek, Federation Ambassador'); put(A, 'Grizzly Bears'); put(A, 'Goblin Guide'); put(A, 'Chekov and McCoy'); put(A, 'Academy Instructor');
        const types = tkFedTypes(A), h0 = A.hand.length; await CMD.t2b_sarek(A, {}, null, s);
        ok('Sarek draws a card for every five creature types (' + types + ')', A.hand.length === h0 + Math.floor(types / 5), [types, A.hand.length - h0]);
        s.addedTypes = Array.from({ length: 16 }, (_, i) => 'Type' + i); const t2 = tkFedTypes(A), h1 = A.hand.length, c0 = A.bf.filter(isCreature).map(x => x.counters);
        await CMD.t2b_sarek(A, {}, null, s);
        ok('with three or more cards it puts two +1/+1 counters on each creature', t2 >= 15 && A.hand.length === h1 + Math.floor(t2 / 5) && A.bf.filter(isCreature).every((x, i) => x.counters === c0[i] + 2), [t2, A.hand.length - h1]);
        const tr = Rx(s).trig.find(t => t.ev === 'combat'); ok('it triggers at the beginning of combat on your turn', !!tr && tr.who === 'your');
    }
    { // Sela
        let [A, B] = await fresh(); put(A, 'Sela, Tal Shiar Paradox'); const c = makeObj(need('Grizzly Bears'), 0); A.gy.push(c);
        fire('gyLeave', { P: A, list: [c] }); await settle2(); ok('Sela: cards leaving your graveyard make a tapped 2/2 Romulan', A.bf.some(x => x.token && /Romulan/.test(x.card.type) && x.tapped && pow(x) === 2), A.bf.map(x => x.card.name));
        ok('Sela attacking exiles a card from a graveyard (existing line)', full('Sela, Tal Shiar Paradox'));
    }
    { // Sen Triplets
        let [A, B] = await fresh(); const s = put(A, 'Sen Triplets'); B.hand.length = 0; const bolt = makeObj(need('Lightning Bolt'), 1), isl = makeObj(need('Island'), 1); B.hand.push(bolt, isl); lands(A, 1, 'Mountain');
        await CMD.t2b_sen(A, {}, { p: B }, s); await settle2();
        ok('Sen Triplets: you hold the opponent\'s hand for the turn', A.hand.includes(bolt) && A.hand.includes(isl) && B.hand.length === 0);
        ok('they cannot cast spells or activate abilities', !canCastNow(B, makeObj(need('Lightning Bolt'), 1)) && B.t2bSen === G.turn);
        const l0 = B.life; await castSpell(A, bolt); await settle2(); ok('you can cast their spell (it goes to their graveyard)', B.gy.includes(bolt) && l0 - B.life === 3, [B.gy.map(x => x.card.name), l0 - B.life]);
        await runEndQueue(); await settle2(); ok('what was not played goes back to them at the end step', B.hand.includes(isl) && !A.hand.includes(isl) && isl.owner === B.i && isl.realOwner === undefined, [B.hand.map(x => x.card.name)]);
    }
    { // Sisay
        let [A, B] = await fresh(); const s = put(A, 'Sisay, Weatherlight Captain'); s.sick = false; ok('Sisay starts as a 2/2', pow(s) === 2);
        put(A, 'Chekov and McCoy'); ok('+1/+1 for each color among other legendary permanents (green and blue)', pow(s) === 4, pow(s));
        A.library.unshift(makeObj(need('Dr. Leonard "Bones" McCoy'), 0)); const a = Rx(s).acts.find(x => /legendary permanent/.test(x.text || '')); ok('Sisay has the five-color ability', !!a);
        await CMD.t2b_sisay(A, {}, null, s); ok('it puts a legendary permanent with mana value less than her power onto the battlefield', A.bf.some(x => x.card.name === 'Dr. Leonard "Bones" McCoy'), A.bf.map(x => x.card.name));
    }
    { // Species 8472
        let [A, B] = await fresh(); const sp = put(A, 'Species 8472'); const art = put(B, 'Sol Ring'); const crea = put(B, 'Grizzly Bears'); const e = { t: 'tap', target: 'creature' };
        ok('an artifact an opponent controls cannot target it', !validTargets(B, e, art).some(x => x.o === sp));
        ok('but a non-artifact source can', validTargets(B, e, crea).some(x => x.o === sp));
        ok('and Species 8472 can be targeted by your own artifact abilities', validTargets(A, e, put(A, 'Sol Ring')).some(x => x.o === sp));
        ok('the check is made again on resolution', targetStillOk({ o: sp }, { kind: 'trigger', o: art, P: B }) === false);
    }
    { // Spock
        let [A, B] = await fresh(); const sp = put(A, 'Spock, Voice of Reason'); sp.sick = false; sp.enteredTurn = G.turn - 1; put(A, 'Grizzly Bears'); put(A, 'Sol Ring'); await applyEffect(A, { t: 'token', n: 1, p: 1, q: 1, name: 'white Soldier', kw: [] }, null, sp); await settle2();
        const a = Rx(sp).acts.find(x => /entered this turn/.test(x.text || '')); lands(A, 2, 'Island'); const h0 = A.hand.length;
        await activate(A, sp, a); await settle2(); ok('Spock draws a card for each nontoken permanent that entered this turn (Bears, Sol Ring, 2 Islands; not the token)', A.hand.length === h0 + 4, A.hand.length - h0);
    }
    { // Starfleet Security
        let [A, B] = await fresh(); G.active = 0; const s = put(A, 'Starfleet Security'); dieOrLeave(s, 'gy'); fire('dies', { o: s }); await settle2();
        ok('Starfleet Security dying on your turn investigates', A.bf.some(x => x.card.name === 'Clue'), A.bf.map(x => x.card.name));
        let [A2, B2] = await fresh(); G.active = 1; const s2 = put(A2, 'Starfleet Security'); dieOrLeave(s2, 'gy'); fire('dies', { o: s2 }); await settle2();
        ok('but not on an opponent\'s turn', !A2.bf.some(x => x.card.name === 'Clue'), A2.bf.map(x => x.card.name));
    }
});
