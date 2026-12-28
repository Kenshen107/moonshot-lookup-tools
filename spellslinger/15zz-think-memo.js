// Spellslinger Duels - faster thinking on big boards (2026-12-26, engine audit).
// Every power, toughness and keyword check adds up all the bonuses on the table (buffsOn), through some 40 layers of card packs. While the computer weighs attacks and
// blocks it asks thousands of times and nothing on the table changes, so each creature's bonuses are worked out once per decision. Only inside those decisions (they are
// synchronous and read only), and forgotten if a battlefield or an attachment changes. window.__MEMO_CHECK works every remembered answer out again and counts differences
// (tests/suites/thinkmemo.js). It loads last, after every file that wraps these functions.
let thinkMemo = null;
{
    const base = buffsOn;
    buffsOn = function (o) {
        const T = thinkMemo;
        if (!T || !o) return base.apply(this, arguments);
        const ck = G ? ((G.attackers || []).join(',') + '|' + (G.blocks && Object.keys(G.blocks).length ? JSON.stringify(G.blocks) : '') + '|' + G.defender) : '';
        if (T.pv !== permVer || T.av !== attVer || T.ck !== ck) { T.map.clear(); T.pv = permVer; T.av = attVer; T.ck = ck; } // who is attacking or blocking changes "while attacking" bonuses (Unchained Berserker)
        const hit = T.map.get(o);
        if (hit) {
            if (window.__MEMO_CHECK) { const s = window.__MEMO_CHECK; s.n++; thinkMemo = null; const f = base.call(this, o); thinkMemo = T; if (JSON.stringify(f) !== JSON.stringify(hit)) { s.bad++; if (s.ex.length < 5) s.ex.push([o.card.name, f, hit]); } }
            return hit;
        }
        const b = base.apply(this, arguments);
        if (T.pv === permVer && T.av === attVer && T.ck === ck) T.map.set(o, b);
        return b;
    };
    // What a permanent's mana ability makes right now, the same way (about 40 layers too). Magus Lucea Kane's Nexos mode is a second answer for the same land, so it is never remembered.
    const mana = manaOf;
    manaOf = function (o) {
        const T = thinkMemo;
        if (!T || !o || !o.uid || o.k4NexosMode) return mana.apply(this, arguments);
        if (T.mpv !== permVer || T.mav !== attVer) { T.mana.clear(); T.mpv = permVer; T.mav = attVer; }
        const hit = T.mana.get(o);
        if (hit !== undefined && hit.card === o.card && hit.tapped === o.tapped) {
            if (window.__MEMO_CHECK) { const s = window.__MEMO_CHECK; s.n++; s.mana = (s.mana || 0) + 1; thinkMemo = null; const f = mana.call(this, o); thinkMemo = T; if (JSON.stringify(f) !== JSON.stringify(hit.m)) { s.bad++; if (s.ex.length < 5) s.ex.push(['mana ' + o.card.name, f, hit.m]); } }
            return hit.m;
        }
        const m = mana.apply(this, arguments);
        if (T.mpv === permVer && T.mav === attVer) T.mana.set(o, { m, card: o.card, tapped: o.tapped });
        return m;
    };
    // Whether a land or enchantment is a creature right now (a dozen layers, and isCreature asks it every time), the same way.
    const landCr = leaLandCreature;
    leaLandCreature = function (o) {
        const T = thinkMemo;
        if (!T || !o || !o.uid) return landCr.apply(this, arguments);
        if (T.lpv !== permVer || T.lav !== attVer) { T.land.clear(); T.lpv = permVer; T.lav = attVer; }
        const hit = T.land.get(o);
        if (hit !== undefined && hit.card === o.card) {
            if (window.__MEMO_CHECK) { const s = window.__MEMO_CHECK; s.n++; s.land = (s.land || 0) + 1; thinkMemo = null; const f = !!landCr.call(this, o); thinkMemo = T; if (f !== hit.y) { s.bad++; if (s.ex.length < 5) s.ex.push(['creature ' + o.card.name, f, hit.y]); } }
            return hit.y;
        }
        const y = !!landCr.apply(this, arguments);
        if (T.lpv === permVer && T.lav === attVer) T.land.set(o, { y, card: o.card });
        return y;
    };
    const thinking = f => function () {
        if (thinkMemo) return f.apply(this, arguments);
        thinkMemo = { map: new Map(), pv: permVer, av: attVer, ck: null, mana: new Map(), mpv: permVer, mav: attVer, land: new Map(), lpv: permVer, lav: attVer };
        try { return f.apply(this, arguments); } finally { thinkMemo = null; }
    };
    aiChooseAttackers = thinking(aiChooseAttackers);
    aiChooseBlocks = thinking(aiChooseBlocks);
    aiAssignTargets = thinking(aiAssignTargets);
    podThreat = thinking(podThreat);
    dealTension = thinking(dealTension); // it measures every player's threat several times
    aiPickTarget = thinking(aiPickTarget); // it sorts creatures by value
    // 2026-12-27: the rest of the computer's read-only questions (which card to play, what can be paid for, who to attack, who is ahead). Only synchronous functions belong here.
    aiBestPlay = thinking(aiBestPlay);
    aiBestAbility = thinking(aiBestAbility);
    politicsTick = thinking(politicsTick);
    botPacts = thinking(botPacts);
    canPay = thinking(canPay);
    planPayment = thinking(planPayment);
    canActivate = thinking(canActivate);
    validTargets = thinking(validTargets);
    sacFodder = thinking(sacFodder);
    availableMana = thinking(availableMana);
    aiPickDefender = thinking(aiPickDefender);
    updateArchenemy = thinking(updateArchenemy);
    botMood = thinking(botMood);
    isDoomed = thinking(isDoomed);
    runawayPlayer = thinking(runawayPlayer);
}
