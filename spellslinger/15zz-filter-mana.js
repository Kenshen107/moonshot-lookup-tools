// Spellslinger Duels - mana abilities that cost something pay for spells too (2026-12-25, pool-wide audit).
// A card reads as one plain mana source (R.mana), and 15zc-mana-abilities.js added abilities that cost only {T}. Everything else with a cost was left out of the payment
// planner: Cabal Coffers ({2}, {T}), the filter lands ({R/W}, {T}: Add {R}{R}, {R}{W} or {W}{W}), "{1}, {T}: Add one mana of any color" (about 30 cards), and the second
// ability of a land that also taps for {C} (Spire of Industry, Survivors' Encampment, Vivid Creek). So "castable" didn't light up, Auto-pay never used them, and the
// computer had no use for them at all. You could only activate them first and float the mana.
// Here they are used when the ordinary sources can't pay: the ability's cost joins the bill and its mana comes off it. An ability that sacrifices or discards something is
// never used by itself (activate it yourself).
const FM_CACHE = new WeakMap();
const FM_COST_OK = new Set(['mana', 'tap', 'life', 'tapOther', 'energy', 'removeNamed', 'mill']);
const FM_CMD = { // mana from a named effect: the colors it makes right now, as a list of choices
    rk1_nykthos: P => COLORS.map(c => Array(devotion(P, [c])).fill(c)).filter(l => l.length),
    rk1_manaPer: (P, o, e) => [Array(e.what === 'creature' ? P.bf.filter(isCreature).length : e.what === 'artifact' ? P.bf.filter(x => /\bArtifact\b/.test(x.card.type)).length : e.what === 'blackCreatureGy' ? P.gy.filter(c => /\bCreature\b/.test(c.card.type) && (c.card.colors || []).includes('B')).length : 0).fill(e.color)]
};
function fmActs(o) {
    const R = Rx(o), acts = R.acts;
    if (!acts || !acts.length) return [];
    let l = FM_CACHE.get(acts);
    if (!l) {
        l = acts.filter(a => {
            const c = a.cost || {}, eff = a.effects || [];
            if (!c.tap || (c.mana && (c.mana.x || c.mana.odd)) || Object.keys(c).some(k => c[k] && !FM_COST_OK.has(k))) return false;
            if (a.sorcery || a.loyalty !== undefined || a.upkeepOnly || a.yourTurn || a.once || a.onceEver || a.maxTurn || a.hand || a.gy || a.exile || a.oppOnly || a.lvl || a.levelUp || a.powerUp) return false;
            const adds = eff.filter(e => e.t === 'addMana' || (e.t === 'cmd' && FM_CMD[e.id]));
            return adds.length === 1 && !adds[0].limit && !adds[0].cond && !adds[0].may && eff.every(e => e === adds[0] || (MA_SIDE.includes(e.t) && !e.target));
        });
        FM_CACHE.set(acts, l);
    }
    return l;
}
const fmAdd = a => a.effects.find(e => e.t === 'addMana' || (e.t === 'cmd' && FM_CMD[e.id]));
const fmFee = a => { const m = (a.cost && a.cost.mana) || {}; return (m.generic || 0) + COLORS.reduce((s, c) => s + (m[c] || 0), 0) + (m.C || 0); };
// What an ability can make now: { lists: [[symbols]...] } to choose from, or { flex: n } for "in any combination of colors"
function fmOutput(P, o, a, need) {
    const e = fmAdd(a), wants = need.length ? need : ['C'];
    const id = e.identity ? cmdrIdentity(P).filter(c => COLORS.includes(c)) : COLORS;
    if (e.t === 'cmd') return { lists: FM_CMD[e.id](P, o, e).filter(l => l.length) };
    if (e.fromN) return { lists: [Array(Math.max(0, e.n || 0)).fill(e.color)] };
    if (e.opts) return { lists: e.opts };
    if (e.mana) return { lists: [e.mana.map(x => x[0])] };
    if (e.count && e.color) return { lists: [Array(Math.max(0, countFn(e.count)(o))).fill(e.color)] };
    if (e.choice) return { lists: e.choice.map(c => Array(e.each ? Math.max(0, e.n || 0) : 1).fill(c)) };
    const n = e.anyPow ? Math.max(0, pow(o)) : e.nCount ? countFn(e.nCount)(o) : e.anyN ? Math.max(0, e.n || 0) : Number(e.any) || 0;
    if (!(n > 0)) return { lists: [] };
    if (n > 1 && /in any combination/i.test(a.text || '')) return { flex: n, colors: id };
    const cols = [...new Set(wants)].filter(c => id.includes(c));
    return { lists: (cols.length ? cols : id.slice(0, 1)).map(c => Array(n).fill(c)) };
}
// The abilities that could be used right now
function fmModes(P, exclude, opts) {
    const out = [];
    for (const o of P.bf) {
        if (o === exclude || o.tapped || !Rx(o).acts || !Rx(o).acts.length) continue;
        const l = fmActs(o); if (!l.length || !sourceCanTap(o) || lostAbilities(o) || o.detainedUntil > G.turn) continue;
        for (const a of l) {
            const c = a.cost, e = fmAdd(a);
            if (!fmFee(a) && !Rx(o).mana) continue; // a plain source already (15zc-mana-abilities.js)
            if (a.onlyIf && !condOk(a.onlyIf, P, o)) continue;
            if (a.stationMin && !((o.ctr.charge || 0) >= a.stationMin)) continue;
            if ((c.life && P.life <= c.life) || (c.energy && (P.energy || 0) < c.energy) || (c.removeNamed && !((o.ctr[c.removeNamed] || 0) > 0)) || (c.mill && P.library.length < c.mill)) continue;
            if (e.only && !(opts.spellKind && String(e.only).toLowerCase().split(' or ').includes(opts.spellKind))) continue;
            if (e.onlyType && !(opts.forType && new RegExp(`\\b(?:${e.onlyType})\\b`).test(opts.forType))) continue;
            const other = c.tapOther ? tapFodder(P, o, c.tapOther) : null;
            if (c.tapOther && !other) continue;
            out.push({ o, a, other, fee: fmFee(a), life: c.life || 0 });
        }
    }
    return out.sort((x, y) => (x.life - y.life) || (!!x.other - !!y.other) || (x.fee - y.fee)).slice(0, 7);
}
// Take an ability's mana off a cost: [the cost that is left, the symbols made, the symbols not needed] for each choice it offers
function fmCover(P, m, cost) {
    const need = COLORS.concat('C').flatMap(c => Array(cost[c] || 0).fill(c)), res = fmOutput(P, m.o, m.a, need);
    let lists = res.lists;
    if (res.flex) { // the colors your other sources have the most trouble with first
        const src = manaSources(P).filter(x => x !== m.o), have = c => src.filter(x => srcColors(x, {}).includes(c)).length;
        const l = need.filter(c => res.colors.includes(c)).sort((a, b) => have(a) - have(b)).slice(0, res.flex);
        lists = [l.concat(Array(res.flex - l.length).fill(l[0] || res.colors[0] || 'W'))];
    }
    return (lists || []).filter(l => l.length).map(l => {
        const c = { ...cost }, left = [];
        l.forEach(s => { if (c[s] > 0) c[s]--; else left.push(s); });
        while (left.length && c.generic > 0) { c.generic--; left.pop(); }
        return [c, l, left];
    });
}
function fmAddFee(c, a) { const f = a.cost.mana, n = { ...c }; if (f) { ['generic', 'W', 'U', 'B', 'R', 'G', 'C'].forEach(k => { n[k] = (n[k] || 0) + (f[k] || 0); }); joinHybrid(n, f); } return n; }
{
    const base = planPayment;
    planPayment = function (P, cost, extra = 0, exclude = null, opts = {}) {
        const r = base.apply(this, arguments);
        if (r || !G || !P || !P.bf || !cost || !opts || opts.poolOnly || opts.noModes || opts.virt) return r;
        const modes = fmModes(P, exclude, opts);
        if (!modes.length) return r;
        const o2 = { ...opts, noModes: true };
        const attempt = (picks, c) => { // picks: abilities used together
            const go = (k, cost2, outs, left) => {
                if (k === picks.length) {
                    let bill = cost2; picks.forEach(m => { bill = fmAddFee(bill, m.a); });
                    const held = picks.flatMap(m => [m.o, m.other]).filter(Boolean), was = held.map(x => x.tapped);
                    held.forEach(x => { x.tapped = true; }); let p = null;
                    try { p = base.call(this, P, bill, 0, exclude, o2); } finally { held.forEach((x, i) => { x.tapped = was[i]; }); }
                    if (!p || (picks.some(m => m.fee) && !p.length)) return null; // its cost has to come from somewhere else
                    const res = p.concat(picks.map((m, i) => ({ pool: true, manaMode: true, src: m.o, act: m.a, other: m.other, out: outs[i], color: outs[i][0] + (fmAdd(m.a).rider ? '!' + fmAdd(m.a).rider : '') })));
                    const ex = (p._excess || []).concat(left); if (ex.length) res._excess = ex;
                    if (p._two || c._two) res._two = (p._two || 0) + (c._two || 0);
                    return res;
                }
                for (const [c3, l, rest] of fmCover(P, picks[k], cost2)) { const x = go(k + 1, c3, outs.concat([l]), left.concat(rest)); if (x) return x; }
                return null;
            };
            return go(0, c, [], []);
        };
        for (const c0 of costOptions(cost).slice(0, 12)) {
            const c = { ...c0, generic: (c0.generic || 0) + (extra || 0) };
            for (const m of modes) { const x = attempt([m], c); if (x) return x; }
            for (let i = 0; i < modes.length; i++) for (let j = i + 1; j < modes.length; j++) {
                if (modes[i].o === modes[j].o || (modes[i].other && modes[i].other === modes[j].other) || modes[i].other === modes[j].o || modes[j].other === modes[i].o) continue;
                const x = attempt([modes[i], modes[j]], c); if (x) return x;
            }
        }
        return null;
    };
    const tap = tapSource;
    tapSource = function (P, s) {
        if (!s || !s.manaMode) return tap.apply(this, arguments);
        const o = s.src, c = s.act.cost;
        o.tapped = true; fire('tapped', { o });
        if (c.life) { P.life -= c.life; log(`${P.name} ${you(P) ? 'pay' : 'pays'} ${c.life} life (${o.card.name}).`); }
        if (c.energy) P.energy -= c.energy;
        if (c.mill) doMill(P, c.mill);
        if (c.removeNamed) { o.ctr[c.removeNamed]--; log(`A ${c.removeNamed} counter is removed from ${o.card.name}.`); }
        if (s.other) { s.other.tapped = true; fire('tapped', { o: s.other }); log(`${P.name} ${you(P) ? 'tap' : 'taps'} ${s.other.card.name} for ${o.card.name}.`); }
        log(`${P.name} ${you(P) ? 'use' : 'uses'} ${o.card.name} for ${s.out.map(x => `{${x}}`).join('')}.`);
        const rest = s.act.effects.filter(e => e !== fmAdd(s.act));
        if (rest.length) Promise.resolve(resolveEffects(P, rest, null, o)).catch(() => {});
    };
    // How much mana a player could make: an ability that makes more than the card's plain tap counts for the difference (Cabal Coffers with six Swamps: 4 more)
    const avail = availableMana;
    availableMana = function (P) {
        let n = avail.apply(this, arguments);
        for (const o of P.bf) {
            if (o.tapped || !Rx(o).acts || !Rx(o).acts.length || !fmActs(o).length) continue;
            const plain = manaOf(o) ? manaOf(o).n - (manaOf(o).fee || 0) : 0;
            const best = Math.max(0, ...fmModes(Object.create(P, { bf: { value: [o] } }), null, {}).map(m => { const r = fmOutput(P, o, m.a, []); return (r.flex || Math.max(0, ...(r.lists || []).map(l => l.length))) - m.fee; }));
            if (best > plain && n >= Math.min(...fmActs(o).map(fmFee))) n += best - plain;
        }
        return n;
    };
}
