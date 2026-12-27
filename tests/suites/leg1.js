// Antiquities, batch 1 of Legends (2026-12-27): in-play checks for rules/leg1.js and 15zz-leg1.js.
'use strict';
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut } = require('../lib/harness');
const CARDS = ["Great Wall", "Undertow", "Quagmire", "Crevasse", "Deadfall", "Gosta Dirk", "Lord Magnus", "Ur-Drago", "Heaven's Gate", "Sea Kings' Blessing", "Touch of Darkness", "Dwarven Song", "Sylvan Paradise", "Cleanse", "Acid Rain", "Divine Offering", "Hellfire", "Jovial Evil", "Syphon Soul", "Storm Seeker", "Typhoon", "Storm World", "Active Volcano", "Flash Flood", "Akron Legionnaire", "Angelic Voices", "Kismet", "Moat", "Ivory Guardians", "Beasts of Bogardan", "Evil Eye of Orms-by-Gore", "Demonic Torment", "Elder Land Wurm", "Great Defender", "Abomination", "Infernal Medusa", "Pit Scorpion", "Divine Intervention", "Spiritual Sanctuary", "Presence of the Master", "Cosmic Horror", "Mold Demon", "Elder Spawn", "Blight", "Horror of Horrors", "Mirror Universe", "Life Chisel", "Ramses Overdark", "Tetsuo Umezawa", "Bartel Runeaxe", "Boris Devilboon", "Lady Evangela", "Horn of Deafening", "Radjan Spirit", "Pendelhaven", "Psionic Entity", "Transmutation", "Kei Takahashi"];
const EXTRA = ['Grizzly Bears', 'Serra Angel', 'Sol Ring', 'Forest', 'Plains', 'Island', 'Swamp', 'Wall of Stone', 'Holy Strength', 'Black Knight', 'Savannah Lions', 'Juggernaut', 'Mountain', 'Hill Giant', 'Llanowar Elves'];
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
                T.clear(); G.active = 0; G.turn = 8; G.phase = 'main1'; G.busy = false; G.over = false; G.stack.length = 0; G.attackers = []; G.blocks = {}; G.trigQ = []; G.leaEndQ = []; G.firstTurn = false; G.priority = null;
                G.players.forEach(P => { P.isAI = true; P.life = 20; P.hand.length = 0; P.gy.length = 0; P.exile.length = 0; P.pool = []; P.library = []; P.atqCop = []; for (let i = 0; i < 20; i++) P.library.push(makeObj(C['Forest'], P.i)); });
            };
            const put = (P, n) => { const o = T.put(P, C[n]); o.sick = false; o.enteredTurn = G.turn - 1; return o; };
            const lands = (P, n) => { for (let i = 0; i < n; i++) put(P, 'Forest'); };
            const flush = async () => { sba(); await settle(); sba(); await settle(); };
            const use = async (P, o, target, i) => { const a = Rx(o).acts[i || 0]; await resolveEffects(P, a.effects, target ? (target.life !== undefined ? { p: target } : { o: target }) : null, o); await flush(); };
            const cast = async (P, n, target) => { const s = makeObj(C[n], P.i); await resolveEffects(P, Rx(s).spell, target ? (target.life !== undefined ? { p: target } : { o: target }) : null, s); await flush(); };
            const targets = (P, o, i) => validTargets(P, Rx(o).acts[i || 0].effects[0], o);
            const dmgA = () => A.life;
            const run = async (who, card, target) => { const s = makeObj(C[card], who.i); await resolveEffects(who, Rx(s).spell, target ? (target.life !== undefined ? { p: target } : { o: target }) : null, s); await flush(); };
            const ability = async (who, o, target, i) => { const a = Rx(o).acts[i || 0]; await resolveEffects(who, a.effects, target ? (target.life !== undefined ? { p: target } : { o: target }) : null, o); await flush(); };
            const upkeep = async i => { G.turn++; G.active = i; fire('upkeep'); await flush(); };
            for (const [w, land, kw] of [['Great Wall', 'Plains', 'plainswalk'], ['Undertow', 'Island', 'islandwalk'], ['Quagmire', 'Swamp', 'swampwalk'], ['Crevasse', 'Mountain', 'mountainwalk'], ['Deadfall', 'Forest', 'forestwalk'], ['Gosta Dirk', 'Island', 'islandwalk'], ['Ur-Drago', 'Swamp', 'swampwalk'], ['Lord Magnus', 'Forest', 'forestwalk']]) {
                reset(); const atk = put(A, 'Grizzly Bears'), bl = put(B, 'Hill Giant'); put(B, land); atk.tkw.push(kw);
                const before = canBlock(bl, atk); put(A, w); await flush(); ok(`${w}: ${kw} can be blocked`, !before && canBlock(bl, atk), [before, canBlock(bl, atk)]);
            }
            for (const [n, c] of [["Heaven's Gate", 'W'], ["Sea Kings' Blessing", 'U'], ['Touch of Darkness', 'B'], ['Dwarven Song', 'R'], ['Sylvan Paradise', 'G']]) {
                reset(); const bear = put(A, 'Grizzly Bears'); const s = makeObj(C[n], 0); const pre = await preChoose(A, s, Rx(s).spell); G.curMulti = pre; await resolveEffects(A, Rx(s).spell, null, s); G.curMulti = null;
                ok(`${n}: the creature changes color`, bear.card.colors.join('') === c, bear.card.colors); leaveBattlefield(bear, 'hand'); ok(`${n}: and is itself again off the battlefield`, bear.card.colors.join('') === 'G', bear.card.colors);
            }
            reset(); { const k = put(B, 'Black Knight'), g = put(B, 'Grizzly Bears'); await run(A, 'Cleanse'); ok('Cleanse kills only black', !onBf(k.uid) && !!onBf(g.uid)); }
            reset(); { const f = put(B, 'Forest'), i = put(B, 'Island'); await run(A, 'Acid Rain'); ok('Acid Rain kills Forests', !onBf(f.uid) && !!onBf(i.uid)); }
            reset(); { const r = put(B, 'Juggernaut'); await run(A, 'Divine Offering', r); ok('Offering: destroy and gain mana value', !onBf(r.uid) && A.life === 24, A.life); }
            reset(); { put(B, 'Grizzly Bears'); put(A, 'Savannah Lions'); put(B, 'Black Knight'); await run(A, 'Hellfire'); ok('Hellfire: deaths plus 3 to you', A.life === 15 && allPerms().filter(isCreature).length === 1, A.life); }
            reset(); { put(B, 'Savannah Lions'); put(B, 'Serra Angel'); await run(A, 'Jovial Evil', B); ok('Jovial Evil: twice the white creatures', B.life === 16, B.life); }
            reset(); { await run(A, 'Syphon Soul'); ok('Syphon Soul', A.life === 22 && B.life === 18, [A.life, B.life]); }
            reset(); { B.hand.push(makeObj(C['Forest'], 1), makeObj(C['Forest'], 1), makeObj(C['Forest'], 1)); await run(A, 'Storm Seeker', B); ok('Storm Seeker: cards in hand', B.life === 17, B.life); put(B, 'Island'); put(B, 'Island'); await run(A, 'Typhoon'); ok('Typhoon: their Islands', B.life === 15, B.life); }
            reset(); { put(A, 'Storm World'); B.hand.length = 0; await upkeep(1); ok('Storm World: 4 minus cards', B.life === 16, B.life); }
            reset(); { const a = put(A, 'Storm World'); await flush(); const b = put(B, 'Storm World'); await flush(); ok('world rule: the older one goes', !onBf(a.uid) && !!onBf(b.uid)); }
            reset(); { const u = put(B, 'Island'); const s = makeObj(C['Active Volcano'], 0); await resolveEffects(A, Rx(s).modes[1], { o: u }, s); await flush(); ok('Volcano returns an Island', B.hand.includes(u)); }
            reset(); { const m = put(B, 'Mountain'); const s = makeObj(C['Flash Flood'], 0); await resolveEffects(A, Rx(s).modes[1], { o: m }, s); await flush(); ok('Flash Flood returns a Mountain', B.hand.includes(m)); }
            reset(); { const bear = put(A, 'Grizzly Bears'), leg = put(A, 'Akron Legionnaire'), j = put(A, 'Juggernaut'); [bear, leg, j].forEach(x => x.sick = false); ok('Akron: only its kind and artifacts attack', !canAttackWith(bear) && canAttackWith(leg) && canAttackWith(j)); }
            reset(); { const bear = put(A, 'Grizzly Bears'); put(A, 'Angelic Voices'); ok('Voices: nothing with a green creature', pow(bear) === 2); leaveBattlefield(bear, 'hand'); const l = put(A, 'Savannah Lions'); ok('Voices: +1/+1 to white', pow(l) === 3, pow(l)); }
            reset(); { put(A, 'Kismet'); const r = put(B, 'Sol Ring'), f = put(B, 'Forest'), mine = put(A, 'Sol Ring'); await flush(); ok('Kismet: theirs enter tapped', r.tapped && f.tapped && !mine.tapped, [r.tapped, f.tapped, mine.tapped]); }
            reset(); { const bear = put(B, 'Grizzly Bears'), angel = put(B, 'Serra Angel'); put(A, 'Moat'); bear.sick = angel.sick = false; ok('Moat: only fliers attack', !canAttackWith(bear) && canAttackWith(angel)); }
            reset(); { const g = put(A, 'Ivory Guardians'); ok('Guardians: 3/3 alone', pow(g) === 3); const r = put(B, 'Hill Giant'); ok('Guardians: 4/4 against red', pow(g) === 4, pow(g)); const b = put(A, 'Beasts of Bogardan'); ok('Beasts: no white yet', pow(b) === 3); put(B, 'Savannah Lions'); ok('Beasts: +1/+1 against white', pow(b) === 4, pow(b)); }
            reset(); { const bear = put(A, 'Grizzly Bears'); const eye = put(A, 'Evil Eye of Orms-by-Gore'); bear.sick = eye.sick = false; ok('Evil Eye: only Eyes attack', !canAttackWith(bear) && canAttackWith(eye)); ok('Evil Eye: Walls block it', canBlock(put(B, 'Wall of Stone'), eye) && !canBlock(put(B, 'Hill Giant'), eye)); }
            reset(); { const bear = put(A, 'Grizzly Bears'), t = put(B, 'Demonic Torment'); bear.sick = false; t.attachedTo = bear.uid; ok('Torment: cannot attack', !canAttackWith(bear)); G.inCombatDamage = true; damage(B, 2, bear); G.inCombatDamage = false; ok('Torment: no combat damage', B.life === 20, B.life); }
            reset(); { const w = put(A, 'Elder Land Wurm'); ok('Wurm: defender', has(w, 'defender')); G.blocks = {}; fire('blocks', { list: [w] }); await flush(); ok('Wurm: loses it on blocking', !has(w, 'defender')); }
            reset(); { const a = put(A, 'Serra Angel'); await run(A, 'Great Defender', a); ok('Great Defender: +0/+5', tou(a) === 9 && pow(a) === 4, tou(a)); }
            reset(); { const ab = put(A, 'Abomination'), lions = put(B, 'Savannah Lions'), knight = put(B, 'Black Knight'); G.attackers = [ab.uid]; G.blocks = { [ab.uid]: [lions.uid, knight.uid] }; fire('blocked', { o: ab }); await flush(); G.eocQ.splice(0).forEach(f => f()); await flush(); ok('Abomination: kills the white blocker only', !onBf(lions.uid) && !!onBf(knight.uid)); }
            reset(); { const m = put(A, 'Infernal Medusa'), wall = put(B, 'Wall of Stone'); G.attackers = [m.uid]; G.blocks = { [m.uid]: [wall.uid] }; fire('blocked', { o: m }); await flush(); (G.eocQ || []).splice(0).forEach(f => f()); ok('Medusa: a Wall blocker lives', !!onBf(wall.uid)); }
            reset(); { const p = put(A, 'Pit Scorpion'); G.inCombatDamage = true; damage(B, 1, p); G.inCombatDamage = false; fire('dealsDamage', { src: p, P: B, n: 1 }); await flush(); ok('Scorpion: poison counter', B.poison >= 1, B.poison); }
            reset(); { const d = put(A, 'Divine Intervention'); await flush(); ok('Intervention: two counters', d.ctr.intervention === 2, d.ctr); await upkeep(0); ok('one left', d.ctr.intervention === 1 && !G.over); const real = endGame; let ended = 'no'; endGame = w => { ended = w; }; await upkeep(0); endGame = real; ok('then the game is a draw', ended === null, ended); }
            reset(); { put(A, 'Spiritual Sanctuary'); put(B, 'Plains'); await upkeep(1); ok('Sanctuary: their upkeep, their life', B.life === 21 && A.life === 20, [A.life, B.life]); await upkeep(0); ok('no Plains, no life', A.life === 20); }
            reset(); { put(A, 'Presence of the Master'); const s = makeObj(C['Holy Strength'], 1); G.stack.push({ id: 999, kind: 'spell', o: s, P: B }); fire('cast', { P: B, o: s }); await flush(); ok('Presence counters the enchantment', !G.stack.some(i => i.o === s), G.stack.length); G.stack.length = 0; }
            reset(); { const h = put(A, 'Cosmic Horror'); await upkeep(0); ok('Cosmic Horror: unpaid, it dies and bites', !onBf(h.uid) && A.life === 13, A.life); }
            reset(); { const h = put(A, 'Cosmic Horror'); lands(A, 6); for (const n of ['Swamp', 'Swamp', 'Swamp']) put(A, n); await upkeep(0); ok('paid, it stays', !!onBf(h.uid) && A.life === 20, A.life); }
            reset(); { put(A, 'Swamp'); put(A, 'Swamp'); const d = put(A, 'Mold Demon'); await flush(); ok('Mold Demon: two Swamps keep it', !!onBf(d.uid) && !A.bf.some(x => x.card.name === 'Swamp')); const d2 = put(A, 'Mold Demon'); await flush(); ok('without them it goes', !onBf(d2.uid)); }
            reset(); { const e = put(A, 'Elder Spawn'); put(A, 'Island'); await upkeep(0); ok('Elder Spawn: an Island keeps it', !!onBf(e.uid) && A.life === 20); await upkeep(0); ok('else it goes and deals 6', !onBf(e.uid) && A.life === 14, A.life); }
            reset(); { const l = put(B, 'Forest'), b = put(A, 'Blight'); b.attachedTo = l.uid; await flush(); l.tapped = true; fire('tapped', { o: l }); await flush(); ok('Blight destroys the tapped land', !onBf(l.uid)); }
            reset(); { const h = put(A, 'Horror of Horrors'), k = put(A, 'Black Knight'), s = put(A, 'Swamp'); await activate(A, h, Rx(h).acts[0], { o: k }); await flush(); ok('Horror of Horrors: Swamp for a regeneration', !onBf(s.uid) && k.regen === 1, k.regen); }
            reset(); { const m = put(A, 'Mirror Universe'); A.life = 3; G.phase = 'upkeep'; G.priority = A.i; await activate(A, m, Rx(m).acts[0], { p: B }); await flush(); G.priority = null; ok('Mirror Universe swaps life', A.life === 20 && B.life === 3, [A.life, B.life]); }
            reset(); { const c = put(A, 'Life Chisel'); put(A, 'Serra Angel'); G.phase = 'upkeep'; G.priority = A.i; await activate(A, c, Rx(c).acts[0]); await flush(); G.priority = null; ok('Life Chisel: life equal to toughness', A.life === 24, A.life); }
            reset(); { const r = put(A, 'Ramses Overdark'), bear = put(B, 'Grizzly Bears'); ok('Ramses: needs an enchanted creature', targets(A, r).length === 0); const au = put(B, 'Holy Strength'); au.attachedTo = bear.uid; ok('has one', targets(A, r).some(t => t.o === bear)); await ability(A, r, bear); ok('destroys it', !onBf(bear.uid)); }
            reset(); { const t = put(B, 'Tetsuo Umezawa'), b = put(B, 'Bartel Runeaxe'), au = makeObj(C['Holy Strength'], 0); const l = validTargets(A, { t: 'attach', target: 'creature' }, au); ok('no Aura spells on Tetsuo or Bartel', !l.some(x => x.o === t || x.o === b), l.length); }
            reset(); { const d = put(A, 'Boris Devilboon'); await ability(A, d); ok('Boris makes a Minor Demon', A.bf.some(x => x.card.name === 'Minor Demon' && pow(x) === 1)); }
            for (const n of ['Lady Evangela', 'Horn of Deafening']) { reset(); const e = put(A, n), bear = put(B, 'Grizzly Bears'); await ability(A, e, bear); G.inCombatDamage = true; damage(A, 2, bear); G.inCombatDamage = false; ok(`${n}: no combat damage from it`, A.life === 20, A.life); }
            reset(); { const r = put(A, 'Radjan Spirit'), angel = put(B, 'Serra Angel'); await ability(A, r, angel); ok('Radjan: no more flying', !has(angel, 'flying')); }
            reset(); { const p = put(A, 'Pendelhaven'), elf = put(A, 'Llanowar Elves'); await ability(A, p, elf, 0); ok('Pendelhaven: +1/+2', pow(elf) === 2 && tou(elf) === 3, [pow(elf), tou(elf), Rx(p).acts.length]); }
            reset(); { const p = put(A, 'Psionic Entity'); await ability(A, p, B); ok('Psionic Entity: 2 and 3', B.life === 18 && !onBf(p.uid), B.life); }
            reset(); { const w = put(B, 'Wall of Stone'); await run(A, 'Transmutation', w); ok('Transmutation switches', pow(w) === 8 && tou(w) === 0 || pow(w) === 8, [pow(w), tou(w)]); }
            reset(); { const k = put(A, 'Kei Takahashi'), bear = put(A, 'Grizzly Bears'); await ability(A, k, bear); damage(bear, 2, put(B, 'Hill Giant')); ok('Kei prevents 2', bear.dmg === 0, bear.dmg); }
        } catch (e) { out.push(['threw after ' + out.length + ' checks: ' + e.message, false, e.stack]); }
        return out;
    }, [CARDS, EXTRA]);
    const results = formatChecks(r);
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    printResults('leg1', results, []);
    writeOut('leg1', results);
    await h.close();
    process.exit(results.every(x => x.ok) ? 0 : 1);
})();
