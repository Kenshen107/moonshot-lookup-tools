// What a card's sentence says about its target has to survive the reader (2026-12-25, the pool-wide audit of every Automated card):
// "an opponent controls", "with flying", "another", "target player", a search's mana value, filters the engine must understand, and every target chosen as the spell is cast.
'use strict';
const path = require('path');
const fs = require('fs');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const NAMES = ['Mountain', 'Plains', 'Swamp', 'Forest', 'Island', 'Grizzly Bears', 'Hill Giant', 'Serra Angel', 'Tyrox, Saurid Tyrant', 'Sol Ring', 'Banisher Priest', 'Cavalier of Night', 'Shredded Sails', 'Roast',
    'Ascendant Dustspeaker', 'Ranger-Captain of Eos', 'Spellseeker', "Gaea's Bounty", 'Sudden Reclamation', 'Ancestral Recall', 'Sign in Blood', 'Blood Artist', 'Sanguine Bond', 'Glimpse the Unthinkable', 'Mind Rot', 'Mind Rake',
    'Decimate', 'Bite Down', 'Duress', "Archaeomancer's Map", 'Call the Gatewatch', 'Lightning Bolt', 'Birds of Paradise', "Commander's Sphere", 'Angelic Edict', 'Cone of Flame', "Annie Joins Up", 'Jace Beleren', 'Counterspell',
    'Chainer\'s Edict', 'Ozolith, the Shattered Spire', 'Time Warp', 'Adanto Vanguard', 'Propaganda'];

(async () => {
    const h = await launch({ profileDir: undefined });
    const { page, errors } = await openTestPage(h.ctx, h.server);
    await installHelpers(page);
    const results = [];
    const check = (label, ok, detail) => results.push(...formatChecks([[label, ok, detail]]));
    const missing = await page.evaluate(async NAMES => {
        const raw = await (await fetch('/tests/data/cards_all.json')).json();
        window.C = {}; window.RAW = raw;
        const want = new Set(NAMES);
        raw.forEach(c => { if (want.has(c.name) && !C[c.name] && (c.type_line || '').length) { const s = slimCard(c); CARDS.set(s.id, s); C[c.name] = s; } });
        const mk = () => ({ name: 'Test', format: 'commander', commander: C['Tyrox, Saurid Tyrant'], entries: [{ card: C.Mountain, n: 99 }], source: 'test' });
        window.fresh = async n => {
            await newGame(mk(), mk(), null, n > 2 ? Array.from({ length: n - 2 }, mk) : undefined);
            G.active = 0; G.turn = 8; G.phase = 'main1'; G.busy = false; G.firstTurn = false; T.clear();
            G.players.forEach((P, i) => { P.name = 'Seat' + (i + 1); P.isAI = true; });
            return G.players;
        };
        // targets a spell / the first enters ability / a mode's first effect can be aimed at, by name and seat
        window.aims = (P, o, e) => validTargets(P, e, o).map(v => v.o ? v.o.card.name + '@' + v.o.owner : v.p ? 'P' + v.p.i : 'item').sort().join(',');
        window.lands = (P, n = 3) => { ['Plains', 'Island', 'Swamp', 'Mountain', 'Forest'].forEach(k => { for (let i = 0; i < n; i++) T.put(P, C[k]); }); };
        window.hand = (P, name) => { const o = makeObj(C[name], P.i); P.hand.push(o); return o; };
        window.settleAll = async () => { for (let k = 0; k < 20 && (G.stack.length || G.trigQ.length); k++) { await settle(); if (G.stack.length) await resolveTop(); } };
        return NAMES.filter(n => !C[n]);
    }, NAMES);
    check('every card the suite needs is in the card file', missing.length === 0, missing);

    // ---- 1. the printed limit on a target ----
    let r = await page.evaluate(async () => {
        const [A, B] = await fresh(2), out = {};
        const bear = T.put(A, C['Grizzly Bears']), giant = T.put(B, C['Hill Giant']), angel = T.put(B, C['Serra Angel']), ring = T.put(B, C['Sol Ring']), jace = T.put(B, C['Jace Beleren']);
        jace.ctr.loyalty = 3;
        const e = (n, f) => { const o = makeObj(C[n], 0); return aims(A, o, f(Rx(o))); };
        const first = l => (l || []).find(needsTarget);
        out.priest = e('Banisher Priest', R => first(R.etb));
        out.sails = e('Shredded Sails', R => first(R.modes.find(m => m.some(x => x.t === 'dmg'))));
        out.roast = e('Roast', R => first(R.spell));
        out.annie = e('Annie Joins Up', R => first(R.etb));
        const dust = T.put(A, C['Ascendant Dustspeaker']); dust.sick = false;
        const de = [...Rx(dust).etb, ...Rx(dust).trig.flatMap(t => t.effects)].find(needsTarget);
        out.dust = aims(A, dust, de);
        const oz = T.put(A, C['Ozolith, the Shattered Spire']);
        out.oz = aims(A, oz, Rx(oz).acts.flatMap(a => a.effects).find(needsTarget));
        return out;
    });
    check("Banisher Priest: only creatures an opponent controls (it used to find none at all)", r.priest === 'Hill Giant@1,Serra Angel@1', r.priest);
    check('Shredded Sails: only a creature with flying', r.sails === 'Serra Angel@1', r.sails);
    check('Roast: only a creature without flying', !/Angel/.test(r.roast) && /Hill Giant@1/.test(r.roast), r.roast);
    check('Annie Joins Up: a creature or planeswalker an opponent controls', r.annie === 'Hill Giant@1,Jace Beleren@1,Serra Angel@1', r.annie);
    check('Ascendant Dustspeaker: another creature you control', r.dust === 'Grizzly Bears@0', r.dust);
    check('Ozolith: an artifact or creature you control', r.oz === 'Ascendant Dustspeaker@0,Grizzly Bears@0,Ozolith, the Shattered Spire@0', r.oz);

    // ---- 2. searches and returns ----
    r = await page.evaluate(async () => {
        const [A] = await fresh(2), out = {};
        const what = n => { const R = rulesFor(C[n]); return [R.etb, R.spell, ...R.trig.map(t => t.effects), ...R.acts.map(a => a.effects), ...(R.modes || [])].flat().filter(e => e && ['tutor', 'regrow', 'dig', 'coerce', 'discardPick'].includes(e.t)).map(e => e.what); };
        const fits = (w, n) => cardFits({ card: C[n], owner: 0, ctr: {} }, w);
        out.ranger = what('Ranger-Captain of Eos').map(w => [fits(w, 'Birds of Paradise'), fits(w, 'Hill Giant')]).flat();
        out.seeker = what('Spellseeker').map(w => [fits(w, 'Lightning Bolt'), fits(w, 'Counterspell'), fits(w, 'Mind Rot'), fits(w, 'Birds of Paradise')]).flat();
        out.bounty = what("Gaea's Bounty").map(w => [fits(w, 'Forest'), fits(w, 'Plains')]).flat();
        out.reclaim = what('Sudden Reclamation');
        out.map = ['basic plains', 'planeswalker', 'noncreature nonland', 'historic', 'multicolored'].map(w => ['Plains', 'Jace Beleren', 'Lightning Bolt', 'Sol Ring', 'Tyrox, Saurid Tyrant'].map(n => (fits(w, n) ? 1 : 0)).join(''));
        return out;
    });
    check('Ranger-Captain of Eos finds a one-drop, not a four-drop', r.ranger.join() === 'true,false', r.ranger);
    check('Spellseeker finds an instant or sorcery of mana value 2 or less', r.seeker.join() === 'true,true,false,false', r.seeker);
    check("Gaea's Bounty finds Forests", r.bounty.join() === 'true,false', r.bounty);
    check('Sudden Reclamation returns a creature card and a land card', r.reclaim.join() === 'creature,land', r.reclaim);
    check('basic plains / planeswalker / noncreature nonland / historic / multicolored are understood', r.map[0] === '10000' && r.map[1] === '01000' && r.map[2] === '01110' && /1.$/.test(r.map[3]) && r.map[4][0] === '0', r.map);

    // ---- 3. "target player" and "target opponent" in a pod ----
    r = await page.evaluate(async () => {
        const out = {}; let [A, B, D, E] = await fresh(4);
        const lib = () => G.players.map(P => P.hand.length), life = () => G.players.map(P => P.life);
        lands(A);
        const cast = async (n, seat) => { const o = hand(A, n); const te = firstTargetEffect(o); const h0 = lib(), l0 = life(), y0 = G.players.map(P => P.library.length); h0[0]--; await castSpell(A, o, { p: G.players[seat] }); await settleAll(); const h1 = lib(), l1 = life(), y1 = G.players.map(P => P.library.length); A.bf.forEach(x => { x.tapped = false; }); return { te: te && te.target, hand: h1.map((x, i) => x - h0[i]).join(), life: l1.map((x, i) => x - l0[i]).join(), lib: y1.map((x, i) => x - y0[i]).join() }; };
        out.recall = await cast('Ancestral Recall', 2);
        out.sign = await cast('Sign in Blood', 1);
        out.glimpse = await cast('Glimpse the Unthinkable', 3);
        B.hand.splice(0); D.hand.splice(0); for (let i = 0; i < 3; i++) { hand(B, 'Mountain'); hand(D, 'Mountain'); }
        out.rot = await cast('Mind Rot', 2);
        T.put(B, C['Hill Giant']); T.put(D, C['Hill Giant']); T.put(E, C['Hill Giant']);
        out.edict = await cast("Chainer's Edict", 2); out.edictBf = G.players.map(P => P.bf.filter(isCreature).length).join();
        const l0 = life(); T.put(A, C['Sanguine Bond']); A.life += 4; fire('gainLife', { P: A, n: 4 }); await settleAll();
        const l1 = life(); out.bond = l1.map((x, i) => x - l0[i]).slice(1).sort().join();
        out.ai = [aiPickTarget(A, rulesFor(C['Ancestral Recall']).spell[0], makeObj(C['Ancestral Recall'], 0)).p.i, aiPickTarget(A, rulesFor(C['Glimpse the Unthinkable']).spell[0], makeObj(C['Glimpse the Unthinkable'], 0)).p.i !== 0];
        out.opp = validTargets(A, rulesFor(C['Sanguine Bond']).trig[0].effects.find(needsTarget), A.bf[0]).map(v => v.p.i).join();
        return out;
    });
    check('Ancestral Recall can be aimed at any player: only that player draws', r.recall.te === 'player' && r.recall.hand === '0,0,3,0', r.recall);
    check('Sign in Blood: the same player draws two and loses 2 life', r.sign.hand === '0,2,0,0' && r.sign.life === '0,-2,0,0', r.sign);
    check('Glimpse the Unthinkable mills the chosen player', r.glimpse.lib === '0,0,0,-10', r.glimpse);
    check('Mind Rot: only the chosen player discards', r.rot.hand === '0,0,-2,0', r.rot);
    check("Chainer's Edict: only the chosen player sacrifices", r.edictBf === '0,1,0,1', r.edictBf);
    check('Sanguine Bond (target opponent) drains one opponent in a pod, not all three', r.bond === '-4,0,0', r.bond);
    check('"target opponent" never offers yourself; the computer draws for itself and mills an opponent', r.opp === '1,2,3' && r.ai[0] === 0 && r.ai[1], r);

    // ---- 4. every target is chosen as the spell is cast ----
    r = await page.evaluate(async () => {
        const out = {}; let [A, B] = await fresh(2);
        lands(A); const g = T.put(B, C['Hill Giant']), ring = T.put(B, C['Sol Ring']), prop = T.put(B, C.Propaganda), land = T.put(B, C.Mountain);
        const dec = hand(A, 'Decimate'), te = firstTargetEffect(dec), rs = runStack; let seen = null;
        runStack = async function () { const it = G.stack[G.stack.length - 1]; if (it && it.name === 'Decimate' && !seen) { seen = [it.target, ...extraTargets(it.multi && it.multi.tg, it.target)].map(t => t.o.card.name).sort().join(); leaveBattlefield(it.target.o, 'hand'); } return rs.apply(this, arguments); };
        await castSpell(A, dec, aiPickTarget(A, te, dec)); await settleAll(); runStack = rs;
        out.seen = seen; out.left = B.bf.map(o => o.card.name).join();
        [A, B] = await fresh(2); lands(A); T.put(B, C['Sol Ring']); T.put(B, C['Hill Giant']);
        out.noEnch = canCastNow(A, hand(A, 'Decimate')); T.put(B, C.Propaganda); out.all = canCastNow(A, A.hand[0]);
        // a person: both creatures of a fight are asked for before the spell goes on the stack
        [A, B] = await fresh(2); lands(A); const bear = T.put(A, C['Serra Angel']), foeG = T.put(B, C['Hill Giant']); A.isAI = false;
        const bite = hand(A, 'Bite Down'); const fx = withX(spellEffects(bite), 0); const asked = [];
        const ct = chooseTarget; chooseTarget = async (P, e, s, c, ex) => { const v = validTargets(P, e, s).filter(x => !(ex || []).some(y => sameTarget(x, y))); asked.push(v.map(x => x.o.card.name).join()); return v[0] || null; };
        const tg = await chooseAllTargets(A, bite, fx, { o: bear }); chooseTarget = ct;
        out.bite = Object.values(tg || {}).flat().map(t => t.o.card.name).join(); out.asked = asked.join('|');
        const one = hand(A, 'Lightning Bolt'); out.single = await chooseAllTargets(A, one, spellEffects(one), { o: foeG });
        return out;
    });
    check('Decimate: all four targets are on the stack with the spell', r.seen === 'Hill Giant,Mountain,Propaganda,Sol Ring', r.seen);
    check('...and when the first one is gone, the other three are still destroyed (rule 608.2b)', r.left === '', r.left);
    check('Decimate needs a legal target of every kind to be cast (rule 601.2c)', r.noEnch === false && r.all === true, r);
    check('Bite Down asks for the second target as it is cast', r.bite === 'Serra Angel,Hill Giant' && r.asked === 'Hill Giant', r);
    check('a spell with one target is unchanged', r.single === null, r.single);
    r = await page.evaluate(() => { const o = rulesFor(C['Mind Rake']); return o.overload && o.overload.spell.map(e => e.t).join(); });
    check('Mind Rake overloaded: each player discards', r === 'discardAll', r);

    // ---- 5. the whole pool ----
    r = await page.evaluate(() => {
        const bad = { side: [], fly: [], player: [], mv: [], dead: [] }, seen = new Set(); let n = 0;
        const base = refineEffect; const T1 = new Set(['any', 'creature', 'player', 'spell', 'perm', 'spellOrCreature']);
        let cur = '';
        const pe = window.__sem = (s, hit) => {
            const list = [].concat(hit).filter(e => e && e.t !== 'cmd'), tps = targetPhrases(s), tl = list.filter(e => T1.has(e.target));
            if (tps.length === 1 && tl.length === 1) {
                const e = tl[0], ph = tps[0].ph, f = String(e.filter || '') + String(e.only || '');
                if ((e.target === 'creature' || e.target === 'perm') && /an opponent controls|your opponents control/.test(ph) && !e.theirs && !/opponent|opp|don't/.test(f)) bad.side.push(cur + ': ' + s);
                if ((e.target === 'creature' || e.target === 'perm') && /\byou control\b/.test(ph) && !e.mine && !/you/.test(f)) bad.side.push(cur + ': ' + s);
                if (e.target === 'creature' && /^creature with(out)? flying$/.test(ph) && !f) bad.fly.push(cur + ': ' + s);
            }
            if (/^target (player|opponent) (draws|gains|loses|discards|mills|sacrifices)\b/i.test(s) && list.length && !tl.length && !list.some(e => e.target)) bad.player.push(cur + ': ' + s);
        };
        refineEffect = function (s, hit) { const h2 = base(s, hit); pe(s, h2); return h2; };
        // a filter that matches no card of the whole file is a filter the engine doesn't understand
        const filters = new Map(), objs = RAW.filter((c, i) => i % 9 === 0).map(c => ({ card: slimCard(c), owner: 0, ctr: {} })), all = [];
        for (const c of RAW) {
            if (seen.has(c.name)) continue; seen.add(c.name); cur = c.name; const s = slimCard(c), before = Object.values(bad).map(x => x.length), R = rulesFor(s); all.push(s);
            if (R.support !== 'full') { Object.values(bad).forEach((x, i) => { x.length = before[i]; }); continue; }
            n++;
            [R.etb, R.spell, ...R.trig.map(t => t.effects), ...R.acts.map(a => a.effects), ...(R.modes || [])].flat().forEach(e => { if (e && (e.t === 'tutor' || e.t === 'regrow') && typeof e.what === 'string' && !/[{:]/.test(e.what)) filters.set(e.what, c.name); });
        }
        refineEffect = base;
        for (const [w, name] of filters) if (!objs.some(o => cardFits(o, w)) && !all.some(card => cardFits({ card, owner: 0, ctr: {} }, w))) bad.dead.push(name + ': ' + w);
        return { n, filters: filters.size, bad };
    });
    const KNOWN = [/^Urza's Hot Tub/]; // silver-bordered: "shares a complete word in its name"
    Object.keys(r.bad).forEach(k => { r.bad[k] = r.bad[k].filter(x => !KNOWN.some(re => re.test(x))); });
    check(`pool (${r.n} Automated cards): no target lost "an opponent controls" / "you control"`, r.bad.side.length === 0, r.bad.side.slice(0, 8));
    check('pool: no target lost "with flying" / "without flying"', r.bad.fly.length === 0, r.bad.fly.slice(0, 8));
    check('pool: every "target player / opponent draws, loses, mills..." asks for the player', r.bad.player.length === 0, r.bad.player.slice(0, 12));
    check(`pool: every search and return filter (${r.filters}) finds at least one card`, r.bad.dead.length === 0, r.bad.dead.slice(0, 12));
    check('no page errors', errors.length === 0, errors.slice(0, 3));
    const ok = printResults('semantics', results, errors);
    writeOut('semantics.json', { results, pool: r });
    await h.close();
    process.exit(ok ? 0 : 1);
})();
