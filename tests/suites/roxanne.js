// Roxanne, Starfall Savant deck (2026-12-07, owner pasted the list): the seven cards that were not read now work.
'use strict';
const fs = require('fs'); const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');
(async () => {
    const h = await launch({ profileDir: undefined });
    await h.ctx.route('http://spellslinger.test/__cards.json', r => r.fulfill({ status: 200, contentType: 'application/json', body: fs.readFileSync(path.join(ROOT, 'tests', 'data', 'cards_all.json')) }));
    const { page, errors } = await openTestPage(h.ctx, h.server); await installHelpers(page);
    const r = await page.evaluate(async () => {
        const out = []; const ok = (l, c, d) => out.push([l, !!c, d]);
        try {
            const raw = await (await fetch('/__cards.json')).json(); const C = {};
            const names = ['Island', 'Forest', 'Mountain', 'Tyrox, Saurid Tyrant', 'Rok-Tahk, Budding Scientist', 'Autumn Willow, Harmony', 'Fyndhorn Elves', 'David and Carol Marcus, Creators', 'Overlord of the Hauntwoods', 'Spatial Anomaly', "Storm King's Thunder", 'Lightning Bolt', 'Grizzly Bears', 'Regrowth'];
            raw.forEach(c => { if (names.includes(c.name) && !C[c.name] && c.type_line) { const sc = slimCard(c); CARDS.set(sc.id, sc); C[c.name] = sc; } });
            ['Rok-Tahk, Budding Scientist', 'Autumn Willow, Harmony', 'David and Carol Marcus, Creators', 'Overlord of the Hauntwoods', 'Spatial Anomaly', "Storm King's Thunder", 'Regrowth'].forEach(n => ok(`${n} reads as fully Automated`, rulesFor(C[n]).support === 'full', rulesFor(C[n]).why));
            const mk = () => ({ name: 'T', format: 'commander', commander: C['Tyrox, Saurid Tyrant'], entries: [{ card: C['Island'], n: 98 }], source: 'test' });
            await newGame(mk(), mk()); T.clear(); G.turn = 9; G.firstTurn = false; G.busy = false; G.hotseat = null; G.view = 0; G.active = 0; G.phase = 'main1';
            const [A, B] = G.players; A.isAI = false;
            const put = (P, n) => { const o = makeObj(C[n], P.i); putOntoBattlefield(P, o); o.sick = false; return o; };
            // Rok-Tahk: every creature taps for {G}{G}; Murf
            const elf = put(A, 'Grizzly Bears');
            ok('a plain creature has no mana ability to start with', !manaOf(elf));
            put(A, 'Rok-Tahk, Budding Scientist'); await settle();
            const mm = manaOf(elf);
            ok('with Rok-Tahk out every creature taps for {G}{G}', mm && mm.n === 2 && mm.colors.includes('G'), JSON.stringify(mm));
            const murf = A.bf.find(x => x.card.name === 'Murf');
            ok('Rok-Tahk makes Murf, a legendary 0/1 indestructible Ooze Slug', murf && /Legendary/.test(murf.card.type) && pow(murf) === 0 && (murf.card.type + murf.card.text).includes('Ooze'), murf && murf.card.type);
            // Autumn Willow: the Dryad land creature adds an extra {G}
            put(B, 'Autumn Willow, Harmony'); const bw = B.bf.find(x => x.card.name === 'Autumn Willow, Harmony'); putOntoBattlefield(A, makeObj(C['Autumn Willow, Harmony'], A.i)); await settle();
            const dry = A.bf.find(x => /Dryad/.test(x.card.type) && /Land/.test(x.card.type));
            ok('Autumn Willow makes a Forest Dryad land creature token', !!dry, A.bf.map(x => x.card.name));
            const dm = dry && manaOf(dry);
            ok('a land creature tapped for mana adds an additional {G}', dm && dm.n >= 2 && dm.colors.includes('G'), JSON.stringify(dm));
            // David and Carol Marcus / Spatial Anomaly: New Planet
            const planets = () => A.bf.filter(x => x.card.name === 'New Planet').length;
            const p0 = planets(); put(A, 'David and Carol Marcus, Creators'); await settle();
            ok('David and Carol Marcus make a tapped New Planet land token', planets() === p0 + 1 && A.bf.find(x => x.card.name === 'New Planet').tapped === true, planets());
            const sa = put(A, 'Spatial Anomaly'); const tgt = put(B, 'Fyndhorn Elves'); const p1 = planets();
            const act = Rx(sa).acts.find(x => /New Planet/.test(x.text || ''));
            ok('Spatial Anomaly has its sacrifice ability', !!act);
            CMD.rx_spatial(A, {}, { o: tgt }, sa); await settle();
            ok('it deals 2 damage to the creature and makes a New Planet', planets() === p1 + 1 && (tgt.damage >= 2 || !B.bf.includes(tgt)), [planets(), tgt.damage]);
            // Overlord of the Hauntwoods: Everywhere
            put(A, 'Overlord of the Hauntwoods'); await settle();
            const ev = A.bf.find(x => x.card.name === 'Everywhere');
            ok('Overlord makes a tapped Everywhere land of every basic land type', ev && ev.tapped && ['Plains', 'Island', 'Swamp', 'Mountain', 'Forest'].every(t => ev.card.type.includes(t)), ev && ev.card.type);
            ok('and it taps for any color', ev && manaOf(ev) && manaOf(ev).colors.length === 5, ev && JSON.stringify(manaOf(ev)));
            // Storm King's Thunder: the next instant or sorcery is copied X times
            A.isAI = true;
            CMD.rx_storm(A, { n: 2 }, null, put(A, 'Grizzly Bears'));
            const bolt = makeObj(C['Lightning Bolt'], A.i); A.hand.push(bolt);
            for (let i = 0; i < 3; i++) putOntoBattlefield(A, makeObj(C['Mountain'], A.i));
            const l0 = B.life; await castSpell(A, bolt); await settle(); await settle();
            ok('the next instant is copied twice (three bolts in all)', l0 - B.life === 9 || JSON.stringify(G.log).split('copies Lightning Bolt').length - 1 + JSON.stringify(G.log).split('copy Lightning Bolt').length - 1 >= 2, [l0, B.life]);
            ok('and only the next spell is copied', !A.rxStorm);
        } catch (e) { out.push(['threw: ' + e.message, false, String(e.stack).slice(0, 400)]); }
        return out;
    });
    const results = formatChecks(r); results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    const good = printResults('roxanne', results); writeOut('roxanne', results); await h.close(); process.exit(good ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
