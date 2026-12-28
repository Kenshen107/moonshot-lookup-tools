// Spellslinger Duels - Banding (CR 702.22), 2026-12-24. Cards: Benalish Hero, Mesa Pegasus, Timber Wolves, Helm of Chatzuk. Test: tests/suites/lea6.js.
// Bands form as attackers are declared (any number of banding creatures plus at most one without); a band is blocked as one; the defending player
// divides the damage of an attacker blocked by a banding creature; the attacking player divides the damage of a blocker blocking a band with banding.
if (!KEYWORDS.includes('banding')) KEYWORDS.push('banding');
const lea6Human = P => !(P.isAI || AUTOPLAY);
const lea6Atk = () => (G.attackers || []).map(onBf).filter(Boolean);
function lea6Band(list) { const id = (G.bands = G.bands || []).length + 1; G.bands.push(list.map(o => o.uid)); list.forEach(o => { o.bandId = id; }); log(`${list.map(o => o.card.name).join(', ')} attack as a band.`); }
{
    const d0 = declareAttackers;
    declareAttackers = function (P, list) {
        const r = d0.apply(this, arguments);
        G.bands = []; G.bandDmg = {};
        lea6Atk().forEach(o => { delete o.bandId; });
        const atk = lea6Atk();
        if (!lea6Human(P) && atk.length > 1) {
            const bs = atk.filter(o => has(o, 'banding')); if (!bs.length) return r;
            const plain = atk.filter(o => !has(o, 'banding')).sort((a, b) => pow(b) - pow(a))[0];
            const band = plain ? [...bs, plain] : bs;
            if (band.length > 1) lea6Band(band);
        }
        return r;
    };
    const e0 = exertChoices;
    exertChoices = async function (P, list) {
        const r = await e0.apply(this, arguments);
        if (lea6Human(P)) {
            let pool = lea6Atk();
            while (pool.length > 1) {
                const first = pool.find(o => has(o, 'banding')); if (!first) break;
                if (!(await askYes(P, `Attack with ${first.card.name} in a band?`, { card: first.card, yes: 'Form a band', no: 'Attack alone' }))) { pool = pool.filter(x => x !== first); continue; }
                const band = [first]; pool = pool.filter(x => x !== first);
                for (;;) {
                    const cand = pool.filter(x => has(x, 'banding') || !band.some(y => !has(y, 'banding')));
                    if (!cand.length) break;
                    const c = await pickCard(P, cand, `${first.card.name}'s band: add a creature (skip to finish; up to one without banding)`, {});
                    if (!c) break; band.push(c); pool = pool.filter(x => x !== c);
                }
                if (band.length > 1) lea6Band(band);
            }
        }
        return r;
    };
    const f0 = fixMenace;
    fixMenace = function () {
        const r = f0.apply(this, arguments);
        (G.bands || []).forEach(uids => {
            const mem = uids.map(onBf).filter(Boolean); if (mem.length < 2) return;
            const union = [...new Set(mem.flatMap(m => G.blocks[m.uid] || []))];
            if (!union.length) return;
            mem.forEach(m => { G.blocks[m.uid] = union.slice(); });
            log(`The band of ${mem.map(m => m.card.name).join(', ')} is blocked as a group.`);
        });
        return r;
    };
}
// ---- damage division ----
const lea6Blockers = atk => (G.blocks[atk.uid] || []).map(onBf).filter(Boolean);
const lea6BlockedBy = b => Object.entries(G.blocks).filter(([, bs]) => bs.includes(b.uid)).map(([a]) => onBf(Number(a))).filter(Boolean);
async function lea6Divide(P, src, targets, total, why) {
    const res = []; let left = total;
    if (lea6Human(P)) {
        for (let i = 0; i < targets.length && left > 0; i++) {
            if (i === targets.length - 1) { res.push([targets[i], left]); left = 0; break; }
            const k = await askNumber(P, `${src.card.name}: ${why} - how much of the ${left} damage goes to ${targets[i].card.name}? (the rest goes on)`, 0, left, 0, { card: src.card });
            const n = Math.max(0, Math.min(left, k || 0)); if (n) res.push([targets[i], n]); left -= n;
        }
    } else return null;
    return res;
}
// the computer divides: the defender protects its creatures, the attacker kills the most valuable ones it can
function lea6AiDivide(src, targets, total, defending) {
    const need = t => (has(src, 'deathtouch') ? 1 : Math.max(0, tou(t) - (t.dmg || 0)));
    const res = [];
    if (defending) { const t = targets.slice().sort((a, b) => need(b) - need(a) || creatureValue(a) - creatureValue(b))[0]; return [[t, total]]; }
    let left = total;
    targets.slice().sort((a, b) => creatureValue(b) - creatureValue(a)).forEach((t, i, arr) => { if (left <= 0) return; const k = i === arr.length - 1 ? left : Math.min(left, need(t)); if (k > 0) res.push([t, k]); left -= k; });
    if (left > 0 && res.length) res[res.length - 1][1] += left;
    return res;
}
async function bandChoices() {
    G.bandDmg = {};
    if (!G.attackers || !G.attackers.length) return;
    for (const atk of lea6Atk()) {
        const blks = lea6Blockers(atk);
        // an attacker blocked by a creature with banding: the defending player divides its damage
        if (blks.length > 1 && blks.some(b => has(b, 'banding')) && !has(atk, 'trample') && cdmgOf(atk) > 0) {
            const D = G.players[blks[0].owner]; const dmg = cdmgOf(atk);
            const r = lea6Human(D) ? await lea6Divide(D, atk, blks, dmg, 'the defending player divides it') : lea6AiDivide(atk, blks, dmg, true);
            if (r) G.bandDmg[atk.uid] = { total: dmg, list: r };
        }
    }
    const done = new Set();
    for (const atk of lea6Atk()) for (const b of lea6Blockers(atk)) {
        if (done.has(b.uid)) continue; done.add(b.uid);
        const as = lea6BlockedBy(b);
        if (as.length > 1 && as.some(a => has(a, 'banding')) && cdmgOf(b) > 0) {
            const A = G.players[as[0].owner]; const dmg = cdmgOf(b);
            const r = lea6Human(A) ? await lea6Divide(A, b, as, dmg, 'the attacking player divides it') : lea6AiDivide(b, as, dmg, false);
            if (r) G.bandDmg[b.uid] = { total: dmg, list: r };
        }
    }
}
function bandAssigned(src, dmg) { const d = G && G.bandDmg && G.bandDmg[src.uid]; return d && d.total === dmg ? d.list.filter(([t]) => onBf(t.uid)) : null; }
