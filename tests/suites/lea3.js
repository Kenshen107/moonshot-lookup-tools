// Limited Edition Alpha, batch 3 (2026-12-24): in-play checks for rules/lea3.js and 15zz-lea3.js.
'use strict';
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut } = require('../lib/harness');

const CARDS20 = ['Gloom', 'Jade Statue', 'Living Lands', 'Kormus Bell', 'Nether Shadow', 'Simulacrum', 'Living Artifact', 'Kudzu', 'Consecrate Land', 'Earthbind', "Siren's Call", 'Nettling Imp', 'Drain Life', 'Sacrifice'];
const EXTRA = ['Grizzly Bears', 'Hill Giant', 'Serra Angel', 'Wall of Stone', 'Swamp', 'Forest', 'Sol Ring', 'Savannah Lions', 'Crusade', 'Circle of Protection: Red', 'Wild Growth'];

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
                T.clear(); G.active = 0; G.turn = 8; G.phase = 'main1'; G.busy = false; G.over = false; G.stack.length = 0; G.attackers = []; G.blocks = {}; G.trigQ = []; G.eocQ = [];
                G.players.forEach(P => { P.isAI = true; P.life = 20; P.hand.length = 0; P.pool = []; P.library = []; for (let i = 0; i < 20; i++) P.library.push(makeObj(C['Forest'], P.i)); });
            };
            const put = (P, n) => { const o = T.put(P, C[n]); o.sick = false; o.enteredTurn = G.turn - 1; return o; };
            const flush = async () => { sba(); await settle(); sba(); await settle(); };
            const spell = async (P, n) => { const c = makeObj(C[n], P.i); await resolveEffects(P, rulesFor(c.card).spell, null, c); await flush(); };
            const upkeep = async P => { G.active = P.i; G.phase = 'upkeep'; fire('upkeep'); await flush(); };

            const attach = (P, n, host) => { const a = put(P, n); a.attachedTo = host.uid; attVer++; bumpCaches(); return a; };
            const run = async (P, n, tgt, extra) => { const c = makeObj(C[n], P.i); Object.assign(c, extra || {}); await resolveEffects(P, rulesFor(c.card).spell, tgt || null, c); await flush(); return c; };

            reset();
            { const lion = makeObj(C['Savannah Lions'], 0), bear = makeObj(C['Grizzly Bears'], 0); const w0 = costOf(A, lion).generic, g0 = costOf(A, bear).generic; put(B, 'Gloom'); ok('Gloom: white spells cost 3 more', costOf(A, lion).generic === w0 + 3, costOf(A, lion)); ok('Gloom: other spells do not', costOf(A, bear).generic === g0);
              const cop = put(A, 'Circle of Protection: Red'); const a = actsOf(cop)[0]; ok('Gloom: white enchantment abilities cost 3 more', actCost(cop, a).generic === 4, actCost(cop, a)); }
            reset();
            { const st = put(A, 'Jade Statue'); G.phase = 'main1'; const a = actsOf(st)[0]; ok('Jade Statue: not outside combat', !actTimingOk(A, a)); G.phase = 'declareAttackers'; G.priority = null; ok('Jade Statue: usable in combat', actTimingOk(A, a)); await resolveEffects(A, a.effects, null, st); ok('it becomes a 3/6 Golem', isCreature(st) && pow(st) === 3 && tou(st) === 6 && hasType(st, 'Golem'), [pow(st), tou(st), st.card.type]); G.eocQ.splice(0).forEach(f => f()); ok('and stops at end of combat', !isCreature(st) && !/Golem/.test(st.card.type)); }
            reset();
            { const f = put(B, 'Forest'), s = put(A, 'Swamp'); ok('a Forest is not a creature', !isCreature(f)); put(A, 'Living Lands'); sba(); ok('Living Lands: Forests are 1/1 creatures', isCreature(f) && pow(f) === 1 && tou(f) === 1 && /Land/.test(f.card.type)); ok('Swamps are not', !isCreature(s));
              const bell = put(A, 'Kormus Bell'); sba(); ok('Kormus Bell: Swamps are 1/1 black creatures', isCreature(s) && pow(s) === 1 && s.card.colors.join('') === 'B', s.card.colors); destroy(bell); await flush(); ok('the Swamp goes back', !isCreature(s) && s.card.colors.length === 0, s.card.colors); }
            reset();
            { const sh = makeObj(C['Nether Shadow'], 0); A.gy.push(sh); [1, 2].forEach(() => A.gy.push(makeObj(C['Grizzly Bears'], 0))); await upkeep(A); ok('Nether Shadow stays with two creatures above', A.gy.includes(sh)); A.gy.push(makeObj(C['Grizzly Bears'], 0)); await upkeep(A); ok('Nether Shadow returns with three above', A.bf.includes(sh)); }
            reset();
            { damage(A, 3, put(B, 'Hill Giant')); const s = put(A, 'Serra Angel'); await run(A, 'Simulacrum', { o: s }); ok('Simulacrum: gain 3 back and deal 3 to your creature', A.life === 20 && s.dmg === 3, [A.life, s.dmg]); }
            reset();
            { const ring = put(A, 'Sol Ring'), la = attach(A, 'Living Artifact', ring); damage(A, 3, put(B, 'Hill Giant')); await flush(); ok('Living Artifact counts damage dealt to you', la.ctr.vitality === 3, la.ctr); await upkeep(A); ok('upkeep: remove one counter, gain 1', la.ctr.vitality === 2 && A.life === 18, [la.ctr.vitality, A.life]); }
            reset();
            { const l = put(B, 'Forest'), other = put(A, 'Swamp'), k = attach(A, 'Kudzu', l); tapSource(B, l); await flush(); ok('Kudzu destroys the tapped land', !onBf(l.uid)); ok('Kudzu moves to another land', !!onBf(k.uid) && k.attachedTo === other.uid, [k.attachedTo, other.uid]); }
            reset();
            { const l = put(A, 'Forest'), wg = attach(A, 'Wild Growth', l); attach(A, 'Consecrate Land', l); sba(); ok('Consecrate Land: indestructible', has(l, 'indestructible')); ok('Consecrate Land: the other Aura goes to the graveyard', !onBf(wg.uid)); destroy(l); ok('the land survives destruction', !!onBf(l.uid));
              const w2 = makeObj(C['Wild Growth'], 0); ok('it cannot be targeted by another Aura', !validTargets(A, firstTargetEffect(w2), w2).some(v => v.o === l)); }
            reset();
            { const angel = put(B, 'Serra Angel'), eb = attach(A, 'Earthbind', angel); await resolveEffects(A, rulesFor(eb.card).etb, null, eb); await flush(); ok('Earthbind: 2 damage and flying is lost', angel.dmg === 2 && !has(angel, 'flying'), [angel.dmg, has(angel, 'flying')]); destroy(eb); await flush(); ok('flying comes back without Earthbind', has(angel, 'flying')); }
            reset();
            { const sc = makeObj(C["Siren's Call"], 0); A.hand.push(sc); for (let i = 0; i < 2; i++) put(A, 'Swamp'); G.active = 0; ok("Siren's Call: not on your own turn", !canCastNow(A, sc));
              G.active = 1; const idle = put(B, 'Grizzly Bears'), went = put(B, 'Hill Giant'), wall = put(B, 'Wall of Stone'), fresh = put(B, 'Grizzly Bears'); fresh.enteredTurn = G.turn; await resolveEffects(A, rulesFor(sc.card).spell, null, sc); ok('their creatures must attack', idle.mustAttackTurn === G.turn);
              went.attackedTurn = G.turn; G.phase = 'end'; fire('end'); await flush(); ok('the one that stayed home dies', !onBf(idle.uid)); ok('attacker, Wall and newcomer live', !!onBf(went.uid) && !!onBf(wall.uid) && !!onBf(fresh.uid)); }
            reset();
            { const imp = put(A, 'Nettling Imp'), g = put(B, 'Grizzly Bears'), w = put(B, 'Wall of Stone'); G.active = 1; G.phase = 'upkeep'; G.priority = null; const a = actsOf(imp)[0]; ok('Nettling Imp: usable before attacks', actTimingOk(A, a)); const v = validTargets(A, a.effects[0], imp); ok('it targets non-Walls of the active player', v.some(x => x.o === g) && !v.some(x => x.o === w || x.o === imp));
              await resolveEffects(A, a.effects, { o: g }, imp); ok('the target must attack', g.mustAttackTurn === G.turn); G.phase = 'end'; fire('end'); await flush(); ok('it dies if it did not', !onBf(g.uid)); }
            reset();
            { const g = put(B, 'Grizzly Bears'), c = makeObj(C['Drain Life'], 0); await resolveEffects(A, withX(rulesFor(c.card).spell, 5), { o: g }, c); await flush(); ok('Drain Life: gain is capped by toughness', A.life === 22 && !onBf(g.uid), A.life); B.life = 3; A.life = 20; await resolveEffects(A, withX(rulesFor(c.card).spell, 5), { p: B }, c); ok('Drain Life: gain is capped by the life they had', A.life === 23 && B.life === -2, [A.life, B.life]); B.life = 20; G.over = false; }
            reset();
            { put(A, 'Hill Giant'); const s = makeObj(C['Sacrifice'], 0); A.hand.push(s); put(A, 'Swamp'); G.priority = null; await castSpell(A, s); let k = 0; while (G.stack.length && k++ < 5) await resolveTop(); ok('Sacrifice: {B} equal to the mana value', A.pool.filter(x => x === 'B').length === 4, A.pool); }
            reset();
            { const st = put(A, 'Jade Statue'); put(A, 'Swamp'); put(A, 'Swamp'); G.active = 0; G.view = 0; G.phase = 'main1'; G.priority = null; G.busy = false; G.mode = null; G.combatFired = false;
              ok('Jade Statue alone: combat is offered', leaStatueReady(A));
              await goToCombat(); ok('the attack step opens', G.phase === 'declareAttackers' && G.mode && G.mode.type === 'attack', [G.phase, G.mode && G.mode.type]);
              permClick(st.uid); for (let k = 0; k < 100 && !isCreature(st); k++) await new Promise(r => setTimeout(r, 50));
              for (let k = 0; k < 100 && !(G.mode && G.mode.type === 'attack'); k++) await new Promise(r => setTimeout(r, 50));
              ok('clicking it activates it and keeps the attack step', isCreature(st) && G.mode && G.mode.type === 'attack', [isCreature(st), G.mode && G.mode.type, G.phase]);
              permClick(st.uid); ok('then it can be chosen as an attacker', G.mode && G.mode.sel.has(st.uid)); G.mode = null; }
            reset();
            { put(A, 'Living Lands'); const f = makeObj(C['Forest'], 0); putOntoBattlefield(A, f); sba(); ok('a land creature that just arrived cannot tap for mana', !manaSources(A).includes(f)); }
        } catch (e) { out.push(['no crash', false, String(e && e.stack || e)]); }
        return out;
    }, [CARDS20, EXTRA]);
    const checks = formatChecks(r);
    writeOut('lea3', checks);
    const good = printResults('lea3', checks, errors);
    await h.close();
    process.exit(good ? 0 : 1);
})();
