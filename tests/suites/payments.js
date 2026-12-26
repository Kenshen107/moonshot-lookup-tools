// Paying for things (2026-12-25, pool-wide audit): hybrid mana is paid with either color, {2/W} with one white, and mana abilities that cost something
// (Cabal Coffers, the filter lands, "{1}, {T}: Add one mana of any color", Spire of Industry, Springleaf Drum) help to pay for spells.
'use strict';
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut } = require('../lib/harness');
const NAMES = ['Plains', 'Island', 'Swamp', 'Mountain', 'Forest', 'Wastes', 'Grizzly Bears', 'Hill Giant', 'Kitchen Finks', 'Boros Reckoner', 'Figure of Destiny', 'Spectral Procession', 'Reaper King', 'Rugged Prairie', 'Fetid Heath', 'Cabal Coffers', 'Cabal Stronghold',
    'Prismatic Lens', 'Spire of Industry', 'Sol Ring', "Survivors' Encampment", 'Springleaf Drum', 'Vivid Creek', 'Nykthos, Shrine to Nyx', 'Cascading Cataracts', 'Crystal Quarry', 'Fusion Elemental', 'Phyrexian Obliterator', 'Lightning Helix', 'Counterspell', 'Serra Angel',
    'Dimir Signet', 'Lightning Bolt', 'Exsanguinate', 'Castle Garenbrig', 'Tyrox, Saurid Tyrant', 'Gray Merchant of Asphodel', 'Fanatic of Rhonas', 'Colossal Dreadmaw', 'Manamorphose', 'Nightveil Specter', 'Phyrexian Tower', 'Havenwood Battleground', 'Overgrown Battlement', 'Murder', 'Starting Town', 'Voldaren Estate', 'Haven of the Spirit Dragon', 'Abundant Countryside', 'Cinder Marsh', 'Dark Fortress', 'Vampire of the Dire Moon', 'Daxos\'s Torment'];
(async () => {
    const h = await launch({ profileDir: undefined });
    const { page, errors } = await openTestPage(h.ctx, h.server);
    await installHelpers(page);
    const results = [], check = (l, ok, d) => results.push(...formatChecks([[l, ok, d]]));
    const missing = await page.evaluate(async NAMES => {
        const raw = await (await fetch('/tests/data/cards_all.json')).json(); window.C = {};
        raw.forEach(c => { if (NAMES.includes(c.name) && !C[c.name] && c.type_line) { const s = slimCard(c); CARDS.set(s.id, s); C[c.name] = s; } });
        const mk = () => ({ name: 'T', format: 'commander', commander: C['Tyrox, Saurid Tyrant'], entries: [{ card: C.Mountain, n: 99 }], source: 'test' });
        await newGame(mk(), mk());
        window.board = (...l) => { T.clear(); G.turn += 2; G.active = 0; G.phase = 'main1'; G.busy = false; G.firstTurn = false; const A = G.players[0]; A.isAI = true; A.life = 40; A.pool = []; l.flatMap(x => (Array.isArray(x) ? Array(x[1]).fill(x[0]) : [x])).forEach(n => T.put(A, C[n])); return A; };
        window.can = (A, n, x) => { const o = makeObj(C[n], 0); A.hand.push(o); if (x) o.xVal = x; const p = planPayment(A, totalCost(A, o), extraCost(A, o) + (x || 0) * (Rx(o).cost.xn || 1), null, payOpts(o)); return p ? p.map(e => (e.manaMode ? '*' + e.src.card.name : e.card ? e.card.name : e.color)) : null; };
        window.pay = (A, n) => { const o = makeObj(C[n], 0); A.hand.push(o); const ok = payFor(A, o); return { ok, untapped: A.bf.filter(x => !x.tapped).map(x => x.card.name).join(), pool: A.pool.join(), life: A.life, colors: (o.colorsSpent || []).sort().join(''), spent: o.manaSpent }; };
        return NAMES.filter(n => !C[n]);
    }, NAMES);
    check('every card is in the card file', !missing.length, missing);
    let r = await page.evaluate(() => {
        const o = {};
        o.finksW = !!can(board(['Plains', 3]), 'Kitchen Finks'); o.finksG = !!can(board(['Forest', 3]), 'Kitchen Finks'); o.finksMix = !!can(board('Plains', 'Forest', 'Island'), 'Kitchen Finks'); o.finksNo = !!can(board('Plains', ['Island', 2]), 'Kitchen Finks');
        o.reckW = pay(board(['Plains', 3]), 'Boros Reckoner'); o.reckMix = pay(board('Plains', 'Mountain', 'Plains'), 'Boros Reckoner');
        o.procW = pay(board(['Plains', 3]), 'Spectral Procession'); o.proc6 = !!can(board(['Island', 6]), 'Spectral Procession'); o.proc5 = !!can(board(['Island', 5]), 'Spectral Procession'); o.procMix = !!can(board('Plains', ['Island', 4]), 'Spectral Procession');
        o.reaper = !!can(board('Plains', 'Island', 'Swamp', 'Mountain', 'Forest'), 'Reaper King'); o.reaperOff = !!can(board(['Plains', 5]), 'Reaper King'); o.reaper9 = !!can(board(['Plains', 9]), 'Reaper King');
        // paying by hand: a land of either color helps, and "still needed" is shown settled
        const A = board(['Plains', 3]); A.isAI = false; const f = makeObj(C['Kitchen Finks'], 0); const c = totalCost(A, f);
        G.mode = { type: 'pay', cost: c, extra: 0, opts: payOpts(f), taps: [], done() { } }; G.view = 0; o.helps = helpsPay(A, A.bf[0]); o.need = costSymbols(stillNeeded(A, c, 0, payOpts(f))); G.mode = null;
        return o;
    });
    check('Kitchen Finks: three Plains, three Forests or a mix pay for {1}{G/W}{G/W}; two Islands and a Plains do not', r.finksW && r.finksG && r.finksMix && !r.finksNo, r);
    check('Boros Reckoner is paid by three Plains, and the colors spent are the ones really used', r.reckW.ok && r.reckW.colors === 'W' && r.reckMix.colors === 'RW', [r.reckW, r.reckMix]);
    check('Spectral Procession: three Plains pay {2/W}{2/W}{2/W} (3 mana spent), six Islands too, five do not, a Plains and four Islands do not', r.procW.ok && r.procW.spent === 3 && r.proc6 && !r.proc5 && r.procMix, r);
    check('Reaper King: one land of each type, or enough mana for the symbols that lack their color', r.reaper && !r.reaperOff && r.reaper9, r);
    check('paying by hand: a Plains helps with {G/W}, and the need is shown as {1}{W}{W}', r.helps && r.need === '{1}{W}{W}', [r.helps, r.need]);
    r = await page.evaluate(() => {
        const o = {};
        o.prairie = pay(board('Rugged Prairie', 'Plains'), 'Lightning Helix'); o.prairieNo = !!can(board('Rugged Prairie', 'Island'), 'Lightning Helix');
        o.heath = !!can(board('Fetid Heath', ['Plains', 2], 'Mountain'), 'Phyrexian Obliterator'); // needs {B}{B}{B}{B}: a Heath gives two
        o.coffers = pay(board('Cabal Coffers', ['Swamp', 4]), 'Gray Merchant of Asphodel'); o.coffersAvail = availableMana(board('Cabal Coffers', ['Swamp', 6])); o.coffersX = !!can(board('Cabal Coffers', ['Swamp', 6]), 'Exsanguinate', 8); o.coffersX9 = !!can(board('Cabal Coffers', ['Swamp', 6]), 'Exsanguinate', 9);
        o.lens = pay(board('Prismatic Lens', ['Island', 2]), 'Lightning Bolt'); o.lensC = pay(board('Prismatic Lens', 'Forest'), 'Grizzly Bears');
        o.spire = pay(board('Spire of Industry', 'Sol Ring'), 'Lightning Bolt'); o.spireNo = !!can(board('Spire of Industry', 'Island'), 'Lightning Bolt');
        o.camp = pay(board("Survivors' Encampment", 'Hill Giant'), 'Lightning Bolt'); o.campNo = !!can(board("Survivors' Encampment"), 'Lightning Bolt');
        o.nyk = !!can(board('Nykthos, Shrine to Nyx', 'Phyrexian Obliterator', ['Swamp', 2]), 'Gray Merchant of Asphodel'); // devotion 4: 2 in, 4 out... needs 5
        o.nyk5 = !!can(board('Nykthos, Shrine to Nyx', 'Phyrexian Obliterator', ['Swamp', 3]), 'Gray Merchant of Asphodel');
        o.cat = pay(board('Cascading Cataracts', ['Wastes', 5]), 'Fusion Elemental'); o.quarry = !!can(board('Crystal Quarry', ['Wastes', 5]), 'Fusion Elemental');
        o.gar = !!can(board('Castle Garenbrig', ['Forest', 4]), 'Colossal Dreadmaw'); o.garSpell = !!can(board('Castle Garenbrig', ['Forest', 4]), 'Exsanguinate', 1);
        o.sacNo = !!can(board('Phyrexian Tower', 'Hill Giant'), 'Murder'); o.fan = !!can(board('Fanatic of Rhonas', 'Serra Angel', ['Forest', 2]), 'Colossal Dreadmaw'); o.fanNo = !!can(board('Fanatic of Rhonas', ['Forest', 2]), 'Colossal Dreadmaw');
        const v = board('Vivid Creek', 'Plains'); v.bf[0].ctr.charge = 1; o.viv = pay(v, 'Lightning Helix'); o.vivCtr = v.bf[0].ctr.charge;
        const v2 = board('Vivid Creek'); v2.bf[0].ctr.charge = 0; o.vivNo = !!can(v2, 'Lightning Bolt');
        o.sig = pay(board('Dimir Signet', ['Island', 1], 'Island'), 'Counterspell'); o.two = !!can(board('Prismatic Lens', 'Rugged Prairie', 'Plains', 'Island'), 'Boros Reckoner');
        o.plain = can(board('Rugged Prairie', 'Mountain', 'Plains'), 'Lightning Helix'); return o;
    });
    check('Rugged Prairie and a Plains cast Lightning Helix ({R/W} in, {R}{W} out); with an Island they do not', r.prairie.ok && r.prairie.untapped === '' && !r.prairieNo, r.prairie);
    check('a filter land gives only two of its colors ({B}{B}{B}{B} is not payable with one)', !r.heath, r.heath);
    check('Cabal Coffers with four Swamps casts a five-drop: 2 in, 4 out, the rest from the Swamps', r.coffers.ok && r.coffers.untapped === 'Swamp' && r.coffers.spent === 5, r.coffers);
    check('Coffers and six Swamps make 10: Exsanguinate for X = 8, not 9; the computer counts 10 mana', r.coffersX && !r.coffersX9 && r.coffersAvail === 10, [r.coffersX, r.coffersX9, r.coffersAvail]);
    check('Prismatic Lens turns an Island into red; for a plain cost it just taps for {C}', r.lens.ok && r.lens.untapped === 'Island' && r.lensC.ok, [r.lens, r.lensC]);
    check('Spire of Industry makes red with an artifact (1 life), not without one', r.spire.ok && r.spire.life === 39 && !r.spireNo, r.spire);
    check("Survivors' Encampment taps a creature for a color, and needs one", r.camp.ok && r.camp.untapped === '' && !r.campNo, r.camp);
    check('Nykthos adds devotion: with three Swamps and devotion 4 a five-drop is payable', r.nyk5, [r.nyk, r.nyk5]);
    check('Cascading Cataracts and Crystal Quarry pay for {W}{U}{B}{R}{G}', r.cat.ok && r.cat.colors === 'BGRUW' && r.quarry, r.cat);
    check('Castle Garenbrig makes {G}x6 for a creature spell only', r.gar && !r.garSpell, [r.gar, r.garSpell]);
    check('nothing is sacrificed for mana by itself (Phyrexian Tower)', !r.sacNo, r.sacNo);
    check('Fanatic of Rhonas makes {G}x4 with a 4-power creature, one without', r.fan && !r.fanNo, [r.fan, r.fanNo]);
    check('Vivid Creek spends a charge counter for another color, and not without one', r.viv.ok && r.vivCtr === 0 && !r.vivNo, [r.viv, r.vivCtr]);
    check('Signets still work, and two such sources work together', r.sig.ok && r.two, [r.sig, r.two]);
    check('ordinary lands are used first when they are enough', r.plain && r.plain.every(x => x[0] !== '*'), r.plain);
    r = await page.evaluate(() => {
        const o = {};
        o.town = pay(board('Starting Town', 'Forest'), 'Grizzly Bears'); o.townR = pay(board('Starting Town'), 'Lightning Bolt');
        o.estate = pay(board('Voldaren Estate', 'Forest'), 'Grizzly Bears'); o.estateNo = !!can(board('Voldaren Estate'), 'Lightning Bolt'); o.estateV = pay(board('Voldaren Estate'), 'Vampire of the Dire Moon');
        o.haven = !!can(board('Haven of the Spirit Dragon', 'Forest'), 'Grizzly Bears'); o.havenNo = !!can(board('Haven of the Spirit Dragon'), 'Lightning Bolt');
        o.country = !!can(board('Abundant Countryside', 'Island'), 'Grizzly Bears'); o.countryNo = !!can(board('Abundant Countryside'), 'Lightning Bolt');
        let A = board('Cinder Marsh', 'Forest'); pay(A, 'Grizzly Bears'); o.marshC = !!A.bf[0].skipUntap; A = board('Cinder Marsh'); pay(A, 'Lightning Bolt'); o.marshR = !!A.bf[0].skipUntap;
        A = board('Dark Fortress', 'Forest', 'Forest'); A = board('Dark Fortress', 'Rugged Prairie'); A.bf.forEach(x => { x.enteredTurn = G.turn - 1; }); o.fort = manaOf(A.bf[0]).colors.join('');
        o.daxos = rulesFor(C["Daxos's Torment"]).trig[0].effects[0].kw.join(); return o;
    });
    check('Starting Town pays {C} for no life, a color for 1 life', r.town.ok && r.town.life === 40 && r.townR.ok && r.townR.life === 39, [r.town, r.townR]);
    check('Voldaren Estate taps for {C} for any spell and for a color only for a Vampire (1 life)', r.estate.ok && r.estate.life === 40 && !r.estateNo && r.estateV.ok && r.estateV.life === 39, r);
    check('Haven of the Spirit Dragon and Abundant Countryside keep their {C} and their limits', r.haven && !r.havenNo && r.country && !r.countryNo, r);
    check("Cinder Marsh stays tapped only when it made a color; Dark Fortress falls back to {C}", !r.marshC && r.marshR && r.fort === 'C', [r.marshC, r.marshR, r.fort]);
    check("Daxos's Torment becomes a creature with flying and haste", r.daxos === 'flying,haste', r.daxos);
    r = await page.evaluate(() => { // by hand
        const A = board('Cabal Coffers', ['Swamp', 5]); A.isAI = false; G.view = 0; const o = makeObj(C['Gray Merchant of Asphodel'], 0), c = totalCost(A, o), out = {}; let done = null;
        const start = () => { G.mode = { type: 'pay', who: 0, cost: c, extra: 0, opts: payOpts(o), taps: [], done: ok => { done = ok; G.mode = null; } }; };
        start(); const cof = A.bf[0].uid; out.glow = helpsPay(A, A.bf[0]); permClick(cof); const b = [...document.querySelectorAll('#modalHost button')].map(x => x.getAttribute('onclick')); out.btn = b.find(x => /fm:/.test(x)); closeModal();
        tapForMana(cof, 'fm:0:BBBBB'); out.first = A.bf[0].tapped; // no {2} floating yet
        tapForMana(A.bf[1].uid); tapForMana(A.bf[2].uid); out.pool2 = A.pool.join(); tapForMana(cof, 'fm:0:BBBBB'); out.done = done; out.pool = A.pool.join();
        A.pool = []; A.bf.forEach(x => { x.tapped = false; }); done = null; start(); G.mode.cost = parseCost('{9}'); G.mode.taps = []; tapForMana(A.bf[1].uid); tapForMana(A.bf[2].uid); tapForMana(cof, 'fm:0:BBBBB'); cancelPay(); out.cancel = [done, A.pool.join(), A.bf.some(x => x.tapped)]; A.isAI = true; return out;
    });
    check('by hand: Coffers glows, offers {B}x5, wants its {2} first, then pays the five-drop', r.glow && /fm:0:BBBBB/.test(r.btn || '') && !r.first && r.pool2 === 'B,B' && r.done === true && r.pool === 'B,B,B,B,B', r);
    check('cancelling the payment gives everything back', r.cancel[0] === false && r.cancel[1] === '' && !r.cancel[2], r.cancel);
    check('no page errors', !errors.length, errors.slice(0, 3));
    const ok = printResults('payments', results, errors); writeOut('payments.json', results); await h.close(); process.exit(ok ? 0 : 1);
})();
