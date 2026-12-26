// Spellslinger Duels - faster thinking on big boards (2026-12-26, engine audit).
// Every power, toughness and keyword check adds up all the bonuses on the table (buffsOn), through some 40 layers of card packs. While the computer weighs attacks and
// blocks it asks thousands of times and nothing on the table changes, so each creature's bonuses are worked out once per decision. Only inside those decisions (they are
// synchronous and read only), and forgotten if a battlefield, an attachment or the combat being tried out changes. window.__MEMO_CHECK works every remembered answer out again and counts differences
// (tests/suites/thinkmemo.js). It loads last, after every file that wraps these functions.
let thinkMemo = null;
{
    const base = buffsOn;
    buffsOn = function (o) {
        const T = thinkMemo;
        if (!T || !o) return base.apply(this, arguments);
        // the attack planner (07n) tries attacks out by swapping who is attacking and whom: some bonuses depend on that (Blight Mound's "attacking Pests")
        if (T.pv !== permVer || T.av !== attVer || T.a !== G.attackers || T.n !== G.attackers.length || T.b !== G.blocks || T.d !== G.defender) { T.map.clear(); T.pv = permVer; T.av = attVer; T.a = G.attackers; T.n = G.attackers.length; T.b = G.blocks; T.d = G.defender; }
        const hit = T.map.get(o);
        if (hit) {
            if (window.__MEMO_CHECK) { const s = window.__MEMO_CHECK; s.n++; thinkMemo = null; const f = base.call(this, o); thinkMemo = T; if (JSON.stringify(f) !== JSON.stringify(hit)) { s.bad++; if (s.ex.length < 5) s.ex.push([o.card.name, f, hit]); } }
            return hit;
        }
        const b = base.apply(this, arguments);
        if (T.pv === permVer && T.av === attVer) T.map.set(o, b);
        return b;
    };
    const thinking = f => function () {
        if (thinkMemo) return f.apply(this, arguments);
        thinkMemo = { map: new Map(), pv: permVer, av: attVer };
        try { return f.apply(this, arguments); } finally { thinkMemo = null; }
    };
    aiChooseAttackers = thinking(aiChooseAttackers);
    aiChooseBlocks = thinking(aiChooseBlocks);
    aiAssignTargets = thinking(aiAssignTargets);
    podThreat = thinking(podThreat);
    dealTension = thinking(dealTension); // it measures every player's threat several times
    aiPickTarget = thinking(aiPickTarget); // it sorts creatures by value
}
