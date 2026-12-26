// Rules pack sw1 (2026-12-10, sweep round): Baldur's Gate lands, Dark Fortress-style lands, Leeches and Surge. Cards come live from Scryfall.
'use strict';
const { launch, openTestPage, installHelpers, formatChecks, printResults } = require('../lib/harness');
(async () => {
    const h = await launch();
    const { page, errors } = await openTestPage(h.ctx, h.server);
    await installHelpers(page);
    const rows = await page.evaluate(async () => {
        const out = [], ok = (l, c, d) => out.push([l, !!c, d]);
        const C = await T.cards(['Black Dragon Gate', 'Dark Fortress', 'Alabaster Leech', 'Boulder Salvo', 'Swamp', 'Plains', 'Mountain', 'Savannah Lions', 'Grizzly Bears', 'Fall of the Titans']);
        const fresh = async () => { const [A, B] = await T.newGame(); T.clear(); A.isAI = true; B.isAI = true; return [A, B]; };
        let [A, B] = await fresh();
        // 1. Gate: a chosen color other than black, and it taps for black or that color
        const gate = makeObj(C['Black Dragon Gate'], 0); A.hand.push(gate); await playLand(A, gate);
        ok('Black Dragon Gate: a color other than black is chosen as it enters', gate.chosenColor && gate.chosenColor !== 'B', gate.chosenColor);
        const gm = manaOf(gate); ok('it taps for black or the chosen color', gm && gm.colors.includes('B') && gm.colors.includes(gate.chosenColor), gm && gm.colors);
        ok('every Gate reads as Automated', ['Black Dragon Gate', 'Dark Fortress', 'Alabaster Leech', 'Boulder Salvo'].every(n => rulesFor(C[n]).support === 'full'));
        // 2. Dark Fortress: mana the turn it entered, or with a basic land
        [A, B] = await fresh();
        const df = T.put(A, C['Dark Fortress']); df.enteredTurn = G.turn;
        ok('Dark Fortress taps for {B} or {R} the turn it enters', !!manaOf(df) && manaOf(df).colors.join('') === 'BR', manaOf(df));
        df.enteredTurn = G.turn - 2;
        ok('later, without a basic land, it makes only {C}', !!manaOf(df) && manaOf(df).colors.join('') === 'C', manaOf(df));
        T.put(A, C['Swamp']);
        ok('with a basic land it taps again', !!manaOf(df));
        // 3. Leech: your white spells cost {W} more, nobody else's and no other color
        [A, B] = await fresh();
        T.put(A, C['Alabaster Leech']);
        const lion = makeObj(C['Savannah Lions'], 0), bear = makeObj(C['Grizzly Bears'], 0), theirLion = makeObj(C['Savannah Lions'], 1);
        ok('your white spell costs {W} more', costOf(A, lion).W === 2, costOf(A, lion));
        ok('your green spell does not', costOf(A, bear).W === 0 && costOf(A, bear).G === 1);
        ok('an opponent\'s white spell does not', costOf(B, theirLion).W === 1);
        // 4. Surge: only after another spell this turn
        [A, B] = await fresh();
        const salvo = makeObj(C['Boulder Salvo'], 0); A.hand.push(salvo);
        G.castBy = Z();
        ok('Surge is not offered before you cast a spell this turn', !altOk(A, salvo));
        G.castBy[0] = 1;
        ok('after another spell it is', altOk(A, salvo));
        salvo.altCast = true; const sc = costOf(A, salvo); salvo.altCast = false;
        ok('and costs the surge cost {1}{R}', sc.generic === 1 && sc.R === 1, sc);
        G.castBy[0] = 0; G.castBy[1] = 3;
        ok('an opponent\'s spells do not count', !altOk(A, salvo));
        ok('a surge cost with X is left unread', rulesFor(C['Fall of the Titans']).support !== 'full');
        return out;
    });
    await h.close();
    process.exit(printResults('sw1', formatChecks(rows), errors) ? 0 : 1);
})();
