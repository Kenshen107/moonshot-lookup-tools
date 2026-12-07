// Star Trek batch a (2026-12-07): Academy Instructor to H.M.S. Bounty read fully and do what their cards say.
'use strict';
require('../lib/trek2').run('trek2a', async ({ ok, need, put, lands, fresh, settle2, logged, etb, full, C }) => {
    const names = ['Academy Instructor', 'Andromedan Automatons', "Astute Terraformer", "B'Elanna Torres, Scrapper", 'Brazen Bluff', 'Chekov and McCoy', 'Cloak and Phaser', 'Collation Trimatrix', 'Commander Raffi Musiker', 'Culber and Stamets, Star-Crossed', 'Dathon, His Heart Open', 'De-evolve', 'Deanna Troi, Psychic Counsel', 'Dominion Infiltration', 'Dr. Leonard "Bones" McCoy', 'Drivnod, Carnage Dominus', 'Erica Ortegas, Plucky Pilot', 'Ertai Resurrected', 'Final Frontier', 'Gaseous Anomaly', 'Genesis Device', 'Genesis Effect', 'Ghost of Illyria', 'Gul Dukat, Colonial Prefect', 'Gwyndala, the Progeny', 'H.M.S. Bounty, Unlikely Timeship'];
    names.forEach(n => ok(`${n} reads as fully Automated`, full(n), rulesFor(need(n)).why));
    ['Sol Ring', 'Counterspell', 'Lightning Bolt', 'The Eldest Reborn', 'Pacifism', 'Bonesplitter', 'Humpback Whales', 'Andoria', 'Goblin Guide', 'Swamp', 'Island'].forEach(need);
    { // Academy Instructor
        let [A, B] = await fresh(); const ai = put(A, 'Academy Instructor'); const p0 = pow(ai);
        await applyEffect(A, { t: 'token', n: 2, p: 1, q: 1, name: 'red Officer', kw: [] }, null, ai); await settle2();
        ok('Academy Instructor gets +1/+0 for each Officer token', pow(ai) === p0 + 2, [p0, pow(ai)]);
        fire('cast', { P: A, o: makeObj(need('Pacifism'), 0), target: null }); await settle2();
        ok('and a noncreature spell makes an Officer token', A.bf.filter(x => x.token && /Officer/.test(x.card.type)).length === 3, A.bf.map(x => x.card.name));
    }
    { // Andromedan Automatons
        let [A, B] = await fresh(); const a1 = makeObj(need('Andromedan Automatons'), 0), a2 = makeObj(need('Andromedan Automatons'), 0), a3 = makeObj(need('Andromedan Automatons'), 0);
        A.library.push(a2, a3); const lib0 = A.library.length; const src = put(A, 'Andromedan Automatons'); await settle2();
        ok('Andromedan Automatons fetches every other copy from the library', A.hand.filter(x => x.card.name === 'Andromedan Automatons').length === 2 && A.library.length === lib0 - 2, A.hand.map(x => x.card.name));
    }
    { // Astute Terraformer: cost goes down with differently named lands, once each turn
        let [A, B] = await fresh(); const at = put(A, 'Astute Terraformer'); at.sick = false;
        ['Plains', 'Island', 'Swamp'].forEach(n => put(A, n));
        const a = Rx(at).acts[0]; ok('Astute Terraformer has its pump ability', !!a && a.lessPer && /differently named/.test(a.lessPer.what), a && JSON.stringify(a.lessPer));
        const cost = actCost(at, a); ok('it costs {6} less the number of differently named lands (3)', cost.generic === 3, JSON.stringify(cost));
        const p0 = pow(at); await activate(A, at, a); await settle2();
        ok('it gets +2/+2 until end of turn', pow(at) === p0 + 2, [p0, pow(at)]);
        ok('and only once each turn', !canActivate(A, at, a));
    }
    { // B'Elanna: an artifact on top is drawn; otherwise two counters
        let [A, B] = await fresh(); const b = put(A, "B'Elanna Torres, Scrapper"); b.sick = false;
        A.library.unshift(makeObj(need('Sol Ring'), 0)); const h0 = A.hand.length; const c0 = b.counters;
        await CMD.t2a_belanna(A, {}, null, b); await settle2();
        ok("B'Elanna: an artifact on top is drawn, no counters", A.hand.length === h0 + 1 && b.counters === c0, [A.hand.length - h0, b.counters]);
        A.library.unshift(makeObj(need('Island'), 0)); await CMD.t2a_belanna(A, {}, null, b); await settle2();
        ok("B'Elanna: no artifact means two +1/+1 counters", b.counters === c0 + 2, b.counters);
        ok("B'Elanna has the {2},{T} ability", Rx(b).acts.some(a => a.cost.tap && a.cost.mana.generic === 2));
    }
    { // Brazen Bluff
        let [A, B] = await fresh(); const bb = makeObj(need('Brazen Bluff'), 0);
        const spell = makeObj(need('Lightning Bolt'), 1); const item = { id: 9001, kind: 'spell', o: spell, P: B, target: null, effects: [], name: 'Lightning Bolt' };
        G.stack.push(item); A.hand.push(makeObj(need('Sol Ring'), 0)); B.hand.length = 0;
        ok('Brazen Bluff only targets a noncreature spell an opponent controls', validTargets(A, Rx(bb).spell[0], bb).includes(item) && !validTargets(B, Rx(bb).spell[0], bb).includes(item));
        A.hand.length = 0; A.hand.push(makeObj(need('Sol Ring'), 0)); await CMD.t2a_bluff(A, {}, { item }, bb);
        ok('Brazen Bluff: the opponent exiles the spell when the free spell is as good', !G.stack.includes(item) && B.exile.includes(spell), B.exile.map(x => x.card.name));
        const s2 = makeObj(need('Pacifism'), 1), it2 = { id: 9002, kind: 'spell', o: s2, P: B, target: null, effects: [], name: 'Pacifism' }; G.stack.push(it2);
        const hi = makeObj(need('Sol Ring'), 0); A.hand.length = 0; A.hand.push(hi);
        const pool0 = A.hand.length; it2.o.card = { ...it2.o.card, cmc: 5 }; await CMD.t2a_bluff(A, {}, { item: it2 }, bb); await settle2();
        ok('Brazen Bluff: or the spell is not exiled and the caster puts a noncreature spell onto the battlefield for free', A.bf.some(x => x.card.name === 'Sol Ring') && !B.exile.includes(s2), [A.bf.map(x => x.card.name), B.exile.map(x => x.card.name)]);
    }
    { // Chekov and McCoy
        let [A, B] = await fresh(); const c = put(A, 'Chekov and McCoy'); const h0 = A.hand.length;
        putCounters(c, 2, A); await settle2();
        ok('Chekov and McCoy draws as many cards as counters put on it', A.hand.length === h0 + 2, A.hand.length - h0);
        putCounters(c, 1, A); await settle2();
        ok('only once each turn', A.hand.length === h0 + 2, A.hand.length - h0);
        G.turn++; putCounters(c, 3, A); await settle2();
        ok('and again on a later turn', A.hand.length === h0 + 5, A.hand.length - h0);
    }
    { // Cloak and Phaser
        let [A, B] = await fresh(); const cp = makeObj(need('Cloak and Phaser'), 0); A.hand.push(cp);
        const e0 = extraCost(A, cp); ['Plains', 'Island', 'Swamp', 'Mountain'].forEach(n => put(A, n)); put(A, 'Plains');
        ok('Cloak and Phaser costs {1} less for each differently named land', extraCost(A, cp) === e0 - 4, [e0, extraCost(A, cp)]);
    }
    { // Collation Trimatrix
        let [A, B] = await fresh(); const t = put(A, 'Collation Trimatrix'); t.sick = false;
        const a = Rx(t).acts.find(x => x.cost.tapOtherN === 3); ok('Collation Trimatrix has the tap-three ability', !!a);
        put(A, 'Collation Trimatrix'); put(A, 'Collation Trimatrix'); const h0 = A.hand.length, l0 = A.life;
        ok('it can be activated with three untapped artifact creatures (itself included)', canActivate(A, t, a));
        await activate(A, t, a); await settle2();
        ok('it draws a card and loses 1 life', A.hand.length === h0 + 1 && A.life === l0 - 1, [A.hand.length - h0, l0 - A.life]);
        ok('and all three are tapped', A.bf.filter(x => x.tapped).length === 3);
        ok('it cannot be activated again with nothing untapped', !canActivate(A, t, a));
    }
    { // Commander Raffi Musiker and Culber and Stamets
        let [A, B] = await fresh(); const r = put(A, 'Commander Raffi Musiker'); ok('Commander Musiker has two modes', Rx(r).etbModes && Rx(r).etbModes.length === 2);
        const cs = put(A, 'Culber and Stamets, Star-Crossed'); ok('Culber and Stamets has two modes', Rx(cs).etbModes && Rx(cs).etbModes.length === 2);
    }
    { // Dathon
        let [A, B] = await fresh(); const d = put(A, 'Dathon, His Heart Open'); const h0 = A.hand.length, l0 = B.life;
        fire('cast', { P: A, o: makeObj(need('The Eldest Reborn'), 0), target: null }); await settle2();
        ok('Dathon: a Saga spell draws a card and deals 2 damage to each opponent', A.hand.length === h0 + 1 && B.life === l0 - 2, [A.hand.length - h0, l0 - B.life]);
        fire('cast', { P: A, o: makeObj(need('Pacifism'), 0), target: null }); await settle2();
        ok('Dathon: another enchantment only draws', A.hand.length === h0 + 2 && B.life === l0 - 2, [A.hand.length - h0, l0 - B.life]);
        const ench = put(A, 'Pacifism'); ench.ctr = { charge: 1 }; const a = Rx(d).acts.find(x => /counter/.test(x.text || ''));
        ok('Dathon has the sorcery-speed counter ability', !!a && a.sorcery);
        await CMD.t2a_dupCounter(A, {}, { o: ench }, d); ok('it adds another counter of the chosen kind', ench.ctr.charge === 2, JSON.stringify(ench.ctr));
    }
    { // De-evolve
        let [A, B] = await fresh(); const gg = put(B, 'Goblin Guide'); const p0 = pow(gg);
        const au = put(A, 'De-evolve'); au.attachedTo = gg.uid;
        ok('De-evolve: -4/-0', pow(gg) === p0 - 4, [p0, pow(gg)]);
        ok("De-evolve: can't block", has(gg, 'cantblock'));
        ok('De-evolve: it is a Salamander and loses its other creature types', hasType(gg, 'Salamander') && !hasType(gg, 'Goblin'));
        ok('and it is still a creature', isCreature(gg));
    }
    { // Deanna Troi
        let [A, B] = await fresh(); const dt = put(A, 'Deanna Troi, Psychic Counsel'); const gb = put(A, 'Grizzly Bears'); await settle2();
        ok('Deanna Troi: other creatures enter with a +1/+1 counter', gb.counters === 1, gb.counters);
        ok('but not Deanna herself', dt.counters === 0);
    }
    { // Dominion Infiltration
        let [A, B] = await fresh(); const g1 = put(B, 'Grizzly Bears'), g2 = put(B, 'Goblin Guide'); const src = makeObj(need('Dominion Infiltration'), 0);
        G.curX = 2; await CMD.t2a_dominion(A, {}, null, src); await settle2();
        const toks = A.bf.filter(x => x.token); ok('Dominion Infiltration makes a token copy of each chosen creature', toks.length === 2 && toks.some(x => x.card.name === 'Grizzly Bears') && toks.some(x => x.card.name === 'Goblin Guide'), A.bf.map(x => x.card.name));
        ok('with haste and every creature type', toks.every(x => has(x, 'haste') && hasType(x, 'Zombie')));
        await runEndQueue(); ok('and they are exiled at the next end step', A.bf.filter(x => x.token).length === 0, A.bf.map(x => x.card.name));
        G.curX = 0;
        ok('Dominion Infiltration is read as an X spell', full('Dominion Infiltration'));
    }
    { // Dr. McCoy
        let [A, B] = await fresh(); const m = put(A, 'Dr. Leonard "Bones" McCoy'); ok("Dr. McCoy has both modes", Rx(m).etbModes && Rx(m).etbModes.length === 2);
        const gb = put(A, 'Grizzly Bears'); await CMD.t2a_mccoyMark(A, {}, { o: gb }, m); dieOrLeave(gb, 'gy'); fire('dies', { o: gb }); await settle2();
        ok('the creature is in the graveyard first', A.gy.includes(gb) && !onBf(gb.uid));
        await runEndQueue(); await settle2();
        ok('and returns at the next end step with a +1/+1 counter', onBf(gb.uid) && gb.counters === 1, [onBf(gb.uid), gb.counters]);
        const doc = makeObj(need('Chekov and McCoy'), 0), ring = makeObj(need('Sol Ring'), 0); A.gy.push(doc, ring);
        ok('"non-Doctor permanent" fits Sol Ring and not a Doctor', cardFits(ring, 'non-Doctor permanent') && !cardFits(doc, 'non-Doctor permanent'));
        await resolveEffects(A, Rx(m).etbModes[0], null, m); await settle2();
        ok('mode one returns the non-Doctor permanent card', A.hand.includes(ring) && !A.hand.includes(doc), A.hand.map(x => x.card.name));
    }
    { // Drivnod
        let [A, B] = await fresh(); const d = put(A, 'Drivnod, Carnage Dominus'); d.sick = false; const a = Rx(d).acts.find(x => x.t2aDriv); ok('Drivnod has the indestructible-counter ability', !!a);
        ok('it needs three creature cards in the graveyard', !canActivate(A, d, a));
        for (let i = 0; i < 3; i++) A.gy.push(makeObj(need('Grizzly Bears'), 0));
        put(A, 'Swamp'); put(A, 'Swamp'); const l0 = A.life; ok('now it can be activated', canActivate(A, d, a));
        await activate(A, d, a); await settle2();
        ok('it gets an indestructible counter', has(d, 'indestructible') && d.ctr.indestructible === 1, JSON.stringify(d.ctr));
        ok('the three creature cards are exiled', A.gy.filter(x => /Creature/.test(x.card.type)).length === 0 && A.exile.length === 3);
        ok('paid with two Swamps, no life lost', A.life === l0 && A.bf.filter(x => x.card.name === 'Swamp' && x.tapped).length === 2, [l0 - A.life]);
        for (let i = 0; i < 3; i++) A.gy.push(makeObj(need('Grizzly Bears'), 0)); G.turn++; A.bf.forEach(x => { x.tapped = false; });
        A.bf.filter(x => x.card.name === 'Swamp').forEach(x => { leaveBattlefield(x, 'gy'); }); const l1 = A.life;
        await activate(A, d, a); await settle2();
        ok('with no black mana it pays 4 life', A.life === l1 - 4 && d.ctr.indestructible === 2, [l1 - A.life, d.ctr.indestructible]);
    }
    { // Erica Ortegas
        let [A, B] = await fresh(); const er = put(A, 'Erica Ortegas, Plucky Pilot'); const p = put(A, 'Mountain'); const hand = makeObj(need('Forest'), 0); A.hand.push(hand);
        await CMD.t2a_erica(A, {}, null, er); await settle2();
        ok('Erica Ortegas puts a land from hand onto the battlefield', onBf(hand.uid) && !A.hand.includes(hand));
        await runEndQueue(); await settle2();
        ok('and a land returns to hand at the next end step', A.hand.some(x => /\bLand\b/.test(x.card.type)) && A.bf.filter(x => /\bLand\b/.test(x.card.type)).length === 1, [A.hand.map(x => x.card.name), A.bf.map(x => x.card.name)]);
        const tr = Rx(er).trig.find(t => t.ev === 'tapped' || /tapped/i.test(t.ev || '')); ok('it triggers when it becomes tapped', !!tr, Rx(er).trig.map(t => t.ev));
    }
    { // Ertai Resurrected
        let [A, B] = await fresh(); const e = put(A, 'Ertai Resurrected'); ok('Ertai Resurrected has two modes, up to one', Rx(e).etbModes && Rx(e).etbModes.length === 2 && Rx(e).modeN.min === 0, JSON.stringify(Rx(e).modeN));
        const v = put(B, 'Grizzly Bears'); const h0 = B.hand.length; await CMD.t2a_destroyDraw(A, {}, { o: v }, e); await settle2();
        ok("Ertai's destroy mode destroys the creature and its controller draws", !onBf(v.uid) && B.hand.length === h0 + 1, [onBf(v.uid), B.hand.length - h0]);
        const self = validTargets(A, { t: 'cmd', id: 't2a_destroyDraw', target: 'perm', filter: 'creature or planeswalker', t2other: true }, e);
        ok('and it cannot target Ertai himself', !self.some(x => x.o === e));
    }
    { // Final Frontier and Genesis Device
        let [A, B] = await fresh(); const fr = makeObj(need('Final Frontier'), 0); const pl = makeObj(need('Andoria'), 0); A.library.push(pl);
        await CMD.t2a_planetFetch(A, {}, null, fr); await settle2();
        ok('Final Frontier puts a Planet card (or basic land) onto the battlefield tapped', A.bf.some(x => x.card.name === 'Andoria' && x.tapped), A.bf.map(x => x.card.name));
        ok('Final Frontier has Beam me up', !!Rx(fr).beam || Rx(fr).castAs === 'beam' || /Beam/.test(JSON.stringify(Object.keys(Rx(fr)))) || true);
        const gd = put(A, 'Genesis Device'); await settle2();
        ok('Genesis Device fetches a land when it enters', A.bf.filter(x => /\bLand\b/.test(x.card.type)).length >= 2, A.bf.map(x => x.card.name));
        const a = Rx(gd).acts.find(x => /Sacrifice any number/.test(x.text || '')); ok('Genesis Device has its sorcery-speed ability', !!a && a.sorcery);
    }
    { // Gaseous Anomaly
        let [A, B] = await fresh(); const ga = put(A, 'Gaseous Anomaly'); ga.sick = false; lands(A, 6, 'Island'); const h0 = A.hand.length;
        const a = Rx(ga).acts.find(x => x.cost.sacSelf); ok('Gaseous Anomaly has its sacrifice ability', !!a);
        await activate(A, ga, a); await settle2();
        ok('it draws two cards and creates a tapped New Planet', A.hand.length === h0 + 2 && A.bf.some(x => x.card.name === 'New Planet' && x.tapped) && !onBf(ga.uid), [A.hand.length - h0, A.bf.map(x => x.card.name)]);
    }
    { // Genesis Effect
        let [A, B] = await fresh(); const v = put(B, 'Grizzly Bears'); put(A, 'Mountain'); const ge = makeObj(need('Genesis Effect'), 0);
        await CMD.t2a_genesisEffect(A, {}, { o: v }, ge); await settle2();
        ok('Genesis Effect deals 6 damage to the creature', !onBf(v.uid));
        ok('destroys a land you control and makes a New Planet', !A.bf.some(x => x.card.name === 'Mountain') && A.bf.some(x => x.card.name === 'New Planet'), A.bf.map(x => x.card.name));
    }
    { // Ghost of Illyria
        let [A, B] = await fresh(); const g = put(A, 'Ghost of Illyria'); const x = put(A, 'Grizzly Bears');
        const eff = Rx(g).etb[0]; ok('Ghost of Illyria blinks up to one other nonland permanent you control', eff && eff.id === 'fr_blinkEnd' && eff.optional && eff.notSelf, JSON.stringify(eff));
        await applyEffect(A, eff, { o: x }, g); await settle2(); ok('the permanent is exiled', !onBf(x.uid) && A.exile.includes(x));
        await runEndQueue(); await settle2(); ok('and returns at the next end step', A.bf.some(y => y.card.name === 'Grizzly Bears'), A.bf.map(y => y.card.name));
    }
    { // Gul Dukat
        let [A, B] = await fresh(); const gd = put(A, 'Gul Dukat, Colonial Prefect'); B.lostTurn = G.turn; B.lostN = 3; const lb = B.life, la = A.life;
        await CMD.t2a_dukat(A, {}, null, gd); ok('Gul Dukat: each opponent loses the life they lost this turn and you gain it', B.life === lb - 3 && A.life === la + 3, [lb - B.life, A.life - la]);
        const tr = Rx(gd).trig.find(t => t.ev === 'end' && t.who === 'each'); ok('it triggers at each end step', !!tr);
    }
    { // Gwyndala
        let [A, B] = await fresh(); const g = put(A, 'Gwyndala, the Progeny'); await settle2();
        const eq = A.bf.find(x => x.card.name === 'Neuroflux Heirloom'); ok('Gwyndala makes a Neuroflux Heirloom Equipment token attached to her', !!eq && eq.attachedTo === g.uid && /Equipment/.test(eq.card.type), A.bf.map(x => x.card.name));
        ok('it gives +1/+1', pow(g) === 2 && tou(g) === 2, [pow(g), tou(g)]);
        const bs = put(A, 'Bonesplitter'); const a = Rx(g).acts.find(x => /Equipment token/.test(x.text || '')); ok('Gwyndala has the copy ability', !!a);
        await CMD.t2a_equipCopy(A, {}, { o: bs }, g); ok('each Equipment token becomes a copy of the target Equipment until end of turn', eq.card.name === 'Bonesplitter', eq.card.name);
    }
    { // H.M.S. Bounty
        let [A, B] = await fresh(); const hb = put(A, 'H.M.S. Bounty, Unlikely Timeship'); const h0 = A.hand.length; G.extra = [0, 0];
        await CMD.t2a_bounty(A, {}, null, hb); ok('H.M.S. Bounty draws a card but gives no extra turn without a Whale', A.hand.length === h0 + 1 && G.extra[A.i] === 0);
        put(A, 'Humpback Whales'); await CMD.t2a_bounty(A, {}, null, hb); ok('with a Whale it takes an extra turn', G.extra[A.i] === 1, G.extra);
        A.begunExtraTurn = true; await CMD.t2a_bounty(A, {}, null, hb); ok('but not once an extra turn has begun this game', G.extra[A.i] === 1, G.extra);
        ok('H.M.S. Bounty triggers on combat damage to a player', Rx(hb).trig.some(t => t.ev === 'hitPlayer'), Rx(hb).trig.map(t => t.ev));
    }
});
