// Spellslinger Duels - faster thinking on big boards (2026-12-26, engine audit).
// Every power, toughness and keyword check adds up all the bonuses on the table (buffsOn), through some 40 layers of card packs. While the computer weighs attacks and
// blocks it asks thousands of times and nothing on the table changes, so each creature's bonuses are worked out once per decision. Only inside those decisions (they are
// synchronous and read only), and forgotten if a battlefield or an attachment changes. The attack planner (07n-attack-planner.js) tries out pretend attacks by swapping
// G.attackers and G.blocks, and some bonuses depend on them ("as long as it's attacking"), so each attack being considered has its own notes. window.__MEMO_CHECK works every remembered answer out again and counts differences
// (tests/suites/thinkmemo.js). It loads last, after every file that wraps these functions.
let thinkMemo = null;
{
    const base = buffsOn;
    buffsOn = function (o) {
        const T = thinkMemo;
        if (!T || !o) return base.apply(this, arguments);
        if (T.pv !== permVer || T.av !== attVer) { T.maps.clear(); T.pv = permVer; T.av = attVer; }
        let at = T.maps.get(G.attackers);
        if (!at || at.blocks !== G.blocks) T.maps.set(G.attackers, at = { blocks: G.blocks, map: new Map() });
        const hit = at.map.get(o);
        if (hit) {
            if (window.__MEMO_CHECK) { const s = window.__MEMO_CHECK; s.n++; thinkMemo = null; const f = base.call(this, o); thinkMemo = T; if (JSON.stringify(f) !== JSON.stringify(hit)) { s.bad++; if (s.ex.length < 5) s.ex.push([o.card.name, f, hit]); } }
            return hit;
        }
        const b = base.apply(this, arguments);
        if (T.pv === permVer && T.av === attVer) at.map.set(o, b);
        return b;
    };
    const thinking = f => function () {
        if (thinkMemo) return f.apply(this, arguments);
        thinkMemo = { maps: new Map(), pv: permVer, av: attVer };
        try { return f.apply(this, arguments); } finally { thinkMemo = null; }
    };
    aiChooseAttackers = thinking(aiChooseAttackers);
    aiChooseBlocks = thinking(aiChooseBlocks);
    aiAssignTargets = thinking(aiAssignTargets);
    podThreat = thinking(podThreat);
    dealTension = thinking(dealTension); // it measures every player's threat several times
    aiPickTarget = thinking(aiPickTarget); // it sorts creatures by value
}
