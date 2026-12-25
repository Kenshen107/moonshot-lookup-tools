// Limited Edition Alpha, batch 2 (2026-12-24): in-play checks for rules/lea2.js and 15zz-lea2.js.
'use strict';
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut } = require('../lib/harness');

const CARDS20 = ['Chaoslace', 'Deathlace', 'Lifelace', 'Purelace', 'Thoughtlace', 'Dingus Egg', 'Creature Bond', 'Power Surge', 'Power Leak', 'The Hive', 'Steal Artifact',
    'Gauntlet of Might', 'Invisibility', 'Instill Energy', 'Animate Wall', 'Mana Short', 'Scavenging Ghoul', 'Paralyze', 'Fastbond', 'Aspect of Wolf'];
const EXTRA = ['Grizzly Bears', 'Hill Giant', 'Wall of Stone', 'Plains', 'Mountain', 'Forest', 'Sol Ring', 'Stone Rain', 'Karma'];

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
            const put = (P, n) => { const o = T.put(P, C[n]); o.sick = false; return o; };
            const flush = async () => { sba(); await settle(); sba(); await settle(); };
            const spell = async (P, n) => { const c = makeObj(C[n], P.i); await resolveEffects(P, rulesFor(c.card).spell, null, c); await flush(); };
            const upkeep = async P => { G.active = P.i; G.phase = 'upkeep'; fire('upkeep'); await flush(); };

            const attach = (P, n, host) => { const a = put(P, n); a.attachedTo = host.uid; attVer++; bumpCaches(); return a; };
            const act = async (P, o, i) => { const a = actsOf(o)[i || 0]; await resolveEffects(P, a.effects, null, o); await flush(); };

            for (const [n, c] of [['Chaoslace', 'R'], ['Deathlace', 'B'], ['Lifelace', 'G'], ['Purelace', 'W'], ['Thoughtlace', 'U']]) {
                reset();
                const g = put(B, 'Grizzly Bears'), lace = makeObj(C[n], 0);
                const e = firstTargetEffect(lace), valid = validTargets(A, e, lace);
                ok(n + ' can target a permanent', valid.some(v => v.o === g));
                await resolveEffects(A, rulesFor(lace.card).spell, { o: g }, lace); await flush();
                ok(n + ' changes its color', g.card.colors.join('') === c, g.card.colors);
                leaveBattlefield(g, 'hand'); sba();
                ok(n + ': the card is its own color again in hand', g.card.colors.join('') === 'G', g.card.colors);
            }
            reset();
            { const spellObj = makeObj(C['Grizzly Bears'], 1); const item = { kind: 'spell', o: spellObj, P: B, id: 999 }; G.stack.push(item); const lace = makeObj(C['Chaoslace'], 0);
              ok('a Lace can target a spell on the stack', validTargets(A, firstTargetEffect(lace), lace).some(v => v.item === item)); await resolveEffects(A, rulesFor(lace.card).spell, { item }, lace); ok('the spell turns red', spellObj.card.colors.join('') === 'R', spellObj.card.colors); G.stack.length = 0; }
            reset();
            { put(A, 'Dingus Egg'); const l = put(B, 'Forest'); destroy(l); await flush(); ok('Dingus Egg: 2 damage to the land\'s controller', B.life === 18 && A.life === 20, [A.life, B.life]); const g = put(B, 'Grizzly Bears'); destroy(g); await flush(); ok('Dingus Egg ignores creatures', B.life === 18); }
            reset();
            { const h2 = put(B, 'Hill Giant'); attach(A, 'Creature Bond', h2); destroy(h2); await flush(); ok('Creature Bond: damage equal to toughness', B.life === 17 && A.life === 20, [A.life, B.life]); }
            const turn = async P => { G.active = P.i; G.over = false; const was = fire; let life; fire = function (ev) { const r = was.apply(this, arguments); if (ev === 'main1' && life === undefined) life = P.life; return r; }; await beginTurn(); fire = was; return life; };
            reset();
            { const h2 = put(B, 'Karma'); attach(A, 'Power Leak', h2); await upkeep(B); ok('Power Leak: 2 damage with no mana to pay', B.life === 18, B.life); put(B, 'Forest'); put(B, 'Forest'); B.life = 20; await upkeep(B); ok('Power Leak: paying 2 prevents it all', B.life === 20, B.life); }
            reset();
            { const hv = put(A, 'The Hive'); await act(A, hv); const w = A.bf.find(x => x.card.name === 'Wasp'); ok('The Hive makes a 1/1 flying artifact Insect Wasp', !!w && pow(w) === 1 && tou(w) === 1 && has(w, 'flying') && /Artifact/.test(w.card.type) && hasType(w, 'Insect'), w && w.card.type); }
            reset();
            { const sr = put(B, 'Sol Ring'); const a = makeObj(C['Steal Artifact'], 0); A.hand.push(a); for (let i = 0; i < 6; i++) put(A, 'Forest'); A.pool = ['U', 'U', 'U', 'U']; await castSpell(A, a, { o: sr }); await flush(); let k = 0; while (G.stack.length && k++ < 5) { await resolveTop(); await flush(); } ok('Steal Artifact takes control', A.bf.includes(sr), [sr.owner]); }
            reset();
            { const m = put(A, 'Mountain'); ok('a Mountain makes 1', manaOf(m).n === 1); put(B, 'Gauntlet of Might'); ok('Gauntlet of Might: it makes 2', manaOf(m).n === 2, manaOf(m)); ok('the extra mana is red', (manaOf(m).extra || []).join('') === 'R'); ok('a Forest is unchanged', manaOf(put(A, 'Forest')).n === 1); }
            reset();
            { const g = put(A, 'Grizzly Bears'), giant = put(B, 'Hill Giant'), w = put(B, 'Wall of Stone'); attach(A, 'Invisibility', g); ok('Invisibility: only Walls can block', !canBlock(giant, g) && canBlock(w, g)); }
            reset();
            { const g = put(A, 'Grizzly Bears'); g.sick = true; ok('a new creature cannot attack', !canAttackWith(g)); attach(A, 'Instill Energy', g); ok('Instill Energy lets it attack', canAttackWith(g)); ok('but it does not have haste', !has(g, 'haste')); }
            reset();
            { const w = put(A, 'Wall of Stone'), g = put(A, 'Grizzly Bears'), aw = makeObj(C['Animate Wall'], 0); ok('a Wall cannot attack', !canAttackWith(w)); const v = validTargets(A, firstTargetEffect(aw), aw); ok('Animate Wall targets Walls only', v.some(x => x.o === w) && !v.some(x => x.o === g)); attach(A, 'Animate Wall', w); ok('Animate Wall lets it attack', canAttackWith(w)); }
            reset();
            { const ls = [put(B, 'Forest'), put(B, 'Mountain')], mine = put(A, 'Forest'); B.pool = ['G']; const s = makeObj(C['Mana Short'], 0); await resolveEffects(A, rulesFor(s.card).spell, { p: B }, s); await flush(); ok('Mana Short taps their lands and empties their mana', ls.every(x => x.tapped) && !B.pool.length && !mine.tapped); }
            reset();
            { const gh = put(A, 'Scavenging Ghoul'), a1 = put(B, 'Grizzly Bears'), a2 = put(B, 'Grizzly Bears'); G.diedN = null; destroy(a1); destroy(a2); await flush(); G.phase = 'end'; fire('end'); await flush(); ok('Scavenging Ghoul: a corpse counter per creature that died', gh.ctr.corpse === 2, gh.ctr);
              const ab = actsOf(gh).find(a => a.cost.removeNamed === 'corpse'); ok('it has the regenerate ability', !!ab); G.phase = 'main1'; G.priority = null; await activate(A, gh, ab); let k = 0; while (G.stack.length && k++ < 5) { await resolveTop(); } await flush(); ok('a counter is spent for a regeneration shield', gh.ctr.corpse === 1 && gh.regen === 1, [gh.ctr, gh.regen, canActivate(A, gh, ab)]); }
            reset();
            { const g = put(B, 'Hill Giant'); attach(A, 'Paralyze', g); g.tapped = true; await upkeep(B); ok('Paralyze: stays tapped when they cannot pay', g.tapped); [1, 2, 3, 4].forEach(() => put(B, 'Forest')); await upkeep(B); ok('Paralyze: paying 4 untaps it', !g.tapped); }
            reset();
            { put(A, 'Fastbond'); G.active = 0; A.landsPlayed = 0; for (let i = 0; i < 3; i++) { const l = makeObj(C['Forest'], 0); A.hand.push(l); ok('Fastbond: land ' + (i + 1) + ' can be played', canPlayLand(A, l)); await playLand(A, l); await flush(); } ok('Fastbond: 1 damage for each land after the first', A.life === 18, A.life); }
            reset();
            { const g = put(B, 'Grizzly Bears'); attach(A, 'Aspect of Wolf', g); [1, 2, 3].forEach(() => put(A, 'Forest')); put(B, 'Forest'); bumpCaches(); ok('Aspect of Wolf: +1/+2 with three of your Forests', pow(g) === 3 && tou(g) === 4, [pow(g), tou(g)]); }
            reset();
            { put(A, 'Power Surge'); const ls = [1, 2, 3].map(() => put(B, 'Forest')); ls[0].tapped = true; const life = await turn(B); ok('Power Surge counts lands untapped before the untap step', life === 18, life); }
        } catch (e) { out.push(['no crash', false, String(e && e.stack || e)]); }
        return out;
    }, [CARDS20, EXTRA]);
    const checks = formatChecks(r);
    writeOut('lea2', checks);
    const good = printResults('lea2', checks, errors);
    await h.close();
    process.exit(good ? 0 : 1);
})();
