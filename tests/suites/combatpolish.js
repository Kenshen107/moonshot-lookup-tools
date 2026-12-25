// Combat and spell-casting polish (2026-12-19, owner: "start with the combat and spell-casting polish pass"):
// attackers lunge, blockers brace, damaged creatures flash and show a number, and a resolving targeted spell lands with rings.
// spellslinger/08m-combat-polish.js and the end of styles.css. Visual only; it must never change the game.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

(async () => {
    const h = await launch({ profileDir: undefined });
    await h.ctx.route('http://spellslinger.test/__cards.json', r => r.fulfill({ status: 200, contentType: 'application/json', body: fs.readFileSync(path.join(ROOT, 'tests', 'data', 'cards_all.json')) }));
    const { page, errors } = await openTestPage(h.ctx, h.server);
    await installHelpers(page);
    const results = [];
    for (const [w, ht] of [[1280, 800], [360, 740]]) {
        await page.setViewportSize({ width: w, height: ht });
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        const r = await page.evaluate(async () => {
            const out = [];
            const ok = (label, cond, detail) => out.push([label, !!cond, detail]);
            try {
                const raw = await (await fetch('/__cards.json')).json(); const C = {};
                const names = ['Forest', 'Island', 'Tyrox, Saurid Tyrant', 'Grizzly Bears', 'Hill Giant', 'Lightning Bolt'];
                raw.forEach(c => { if (names.includes(c.name) && !C[c.name] && c.type_line) { const sc = slimCard(c); CARDS.set(sc.id, sc); C[c.name] = sc; } });
                const mk = () => ({ name: 'T', format: 'commander', commander: C['Tyrox, Saurid Tyrant'], entries: [{ card: C['Island'], n: 98 }], source: 'test' });
                await newGame(mk(), mk()); T.clear(); G.turn = 7; G.firstTurn = false; G.busy = false; G.hotseat = null; G.view = 0; G.active = 0; G.phase = 'main1';
                const [A, B] = G.players; A.isAI = false; B.isAI = true;
                const put = (P, n) => { const o = makeObj(C[n], P.i); putOntoBattlefield(P, o); o.sick = false; return o; };
                const mine = put(A, 'Grizzly Bears'), theirs = put(B, 'Hill Giant');
                $('game').classList.remove('hidden');
                const el = uid => document.querySelector(`#game .perm[data-uid="${uid}"]`);
                const rings = () => document.querySelectorAll('.cp-ring').length;
                const pops = () => [...document.querySelectorAll('.cp-dmg')].map(e => e.textContent);
                document.querySelectorAll('.cp-dmg, .cp-ring').forEach(e => e.remove());
                const lifeBefore = [A.life, B.life, A.hand.length, B.hand.length, G.turn];

                // 0. nothing plays when the tests (and autoplay, and the lab) run: the polish is off unless forced
                window.__CP_FORCE = false; renderGame(); G.attackers = [mine.uid]; renderGame();
                ok('off in tests unless forced: no lunge class', !el(mine.uid).classList.contains('cp-charge'));
                G.attackers = [];
                window.__CP_FORCE = true; renderGame(); // seeds the tracker

                // 1. attackers
                G.attackers = [mine.uid]; renderGame();
                const a = el(mine.uid);
                ok('my attacker lunges (class and direction up)', a.classList.contains('cp-charge') && a.style.getPropertyValue('--cp-dir') === '-1', [a.className, a.style.getPropertyValue('--cp-dir')]);
                ok('the lunge is an animation that exists', /cp-charge-kf/.test(getComputedStyle(a).animationName), getComputedStyle(a).animationName);
                G.attackers = [mine.uid, theirs.uid]; renderGame();
                const t = el(theirs.uid);
                ok('their attacker lunges toward the bottom', t.classList.contains('cp-charge') && t.style.getPropertyValue('--cp-dir') === '1', [t.className, t.style.getPropertyValue('--cp-dir')]);

                // 2. blockers
                G.attackers = [theirs.uid]; G.blocks = {}; renderGame();
                G.blocks = { [theirs.uid]: [mine.uid] }; renderGame();
                ok('a new blocker braces', el(mine.uid).classList.contains('cp-brace'), el(mine.uid).className);
                G.blocks = {}; G.attackers = [];

                // 3. damage
                renderGame();
                theirs.dmg = 3; renderGame();
                ok('a damaged creature flashes', el(theirs.uid).classList.contains('cp-flash'), el(theirs.uid).className);
                ok('and shows the damage as a number', pops().includes('-3'), pops());
                renderGame();
                ok('a redraw with no new damage adds no number', pops().filter(x => x === '-3').length === 1, pops());
                theirs.dmg = 5; renderGame();
                ok('more damage shows only the new amount', pops().includes('-2'), pops());
                theirs.dmg = 0; renderGame();

                // 4. a targeted spell that resolves lands with rings; a countered one does not
                const bolt = makeObj(C['Lightning Bolt'], 0);
                const item = { id: 901, kind: 'spell', o: bolt, P: A, target: { o: theirs }, effects: [], name: 'Lightning Bolt' };
                G.stack.push(item); renderGame();
                ok('no rings while the spell waits on the stack', rings() === 0, rings());
                G.stack.length = 0; renderGame();
                ok('two rings land on the target when it resolves', rings() === 2, rings());
                const col = document.querySelector('.cp-ring').style.getPropertyValue('--cp-c');
                ok('in the spell color (red uses the red token)', col === 'var(--mana-R)', col);
                ok('the ring animation is valid and running', /cp-ring-kf/.test(getComputedStyle(document.querySelector('.cp-ring')).animationName), getComputedStyle(document.querySelector('.cp-ring')).animationName);
                document.querySelectorAll('.cp-ring').forEach(e => e.remove());
                const item2 = { id: 902, kind: 'spell', o: bolt, P: A, target: { o: theirs }, effects: [], name: 'Lightning Bolt' };
                G.stack.push(item2); renderGame();
                G.lastCountered = item2; G.stack.length = 0; renderGame();
                ok('a countered spell lands no rings', rings() === 0, rings());
                G.lastCountered = null;
                const item3 = { id: 903, kind: 'spell', o: bolt, P: A, target: { p: B }, effects: [], name: 'Lightning Bolt' };
                G.stack.push(item3); renderGame(); G.stack.length = 0; renderGame();
                ok('a spell aimed at a player lands on that player', rings() === 2, rings());
                document.querySelectorAll('.cp-ring').forEach(e => e.remove());
                const item4 = { id: 904, kind: 'spell', o: bolt, P: A, effects: [], name: 'Lightning Bolt' };
                G.stack.push(item4); renderGame(); G.stack.length = 0; renderGame();
                ok('a spell with no target makes no rings', rings() === 0, rings());

                // 5. reduced motion and the game's own state
                window.__reduce = true;
                ok('the game state is untouched by all of it', JSON.stringify(lifeBefore) === JSON.stringify([A.life, B.life, A.hand.length, B.hand.length, G.turn]), [A.life, B.life]);
                const sx = document.documentElement.scrollWidth - document.documentElement.clientWidth;
                ok('no sideways scroll', sx <= 0, sx);
            } catch (e) { out.push(['threw: ' + e.message, false, String(e.stack).slice(0, 400)]); }
            return out;
        });
        results.push(...formatChecks(r.map(([l, o, d]) => [`${w}px: ${l}`, o, d])));
        // reduced motion: nothing plays at all
        await page.emulateMedia({ reducedMotion: 'reduce' });
        const rr = await page.evaluate(() => {
            const [A, B] = G.players;
            document.querySelectorAll('.cp-dmg, .cp-ring, .cp-charge, .cp-flash, .cp-brace').forEach(e => { e.classList.remove('cp-charge', 'cp-flash', 'cp-brace'); if (/cp-dmg|cp-ring/.test(e.className)) e.remove(); });
            window.__CP_FORCE = true;
            const target = B.bf[0];
            G.attackers = [target.uid]; renderGame(); G.attackers = [target.uid, ...A.bf.map(x => x.uid)]; renderGame();
            target.dmg = 2; renderGame(); target.dmg = 0; renderGame();
            return [document.querySelectorAll('.cp-charge, .cp-flash, .cp-brace').length, document.querySelectorAll('.cp-dmg, .cp-ring').length];
        });
        results.push(...formatChecks([[`${w}px: reduced motion plays nothing`, rr[0] === 0 && rr[1] === 0, rr]]));
    }
    results.push(...formatChecks([['no page errors', errors.length === 0, errors.slice(0, 3)]]));
    const good = printResults('combatpolish', results);
    writeOut('combatpolish', results);
    await h.close();
    process.exit(good ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
