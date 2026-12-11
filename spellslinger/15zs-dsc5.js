// Spellslinger Duels - engine pieces for Duskmourn Commander round 5 (2026-12-11). Wordings: rules/dsc5.js. CMD ids start with ds_.

TRIG_FN.ds_firstAttacker = (o, ctx) => { if (!ctx.o || ctx.o.owner !== o.owner) return false; const k = `${G.turn}:${G.extraCombatOn ? 1 : 0}:${o.uid}`; if (o.dsDevKey === k) return false; o.dsDevKey = k; return true; };
TRIG_FN.ds_cellarCast = (o, ctx) => !!ctx.P && ctx.P.i === o.owner && !!ctx.o && ctx.o.manaSpent !== undefined && ctx.o.manaSpent < (ctx.o.card.cmc || 0);
TRIG_FN.ds_myEnchantEnters = (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && /\bEnchantment\b/.test(ctx.o.card.type) && !ctx.o.dsOnduCopy && o.dsOnduTurn !== G.turn && (o.dsOnduTurn = G.turn, true);

(function () {
    // Barbflare Gremlin: a tapped Gremlin doubles the mana of every land tapped for mana, at 1 damage per land
    const ts = tapSource;
    tapSource = function (P, s) {
        const r = ts.apply(this, arguments);
        try {
            if (G && s && s.card && !s.pool && /\bLand\b/.test(s.card.type) && !G.dsGremBusy) {
                const g = allPerms().find(a => a.tapped && Rx(a).dsGremlin && !lostAbilities(a));
                if (g) {
                    G.dsGremBusy = true;
                    try {
                        const col = s._payColor || (typeof landColorsOf === 'function' ? landColorsOf(s)[0] : 'C') || 'C';
                        P.pool = (P.pool || []).concat([col]);
                        log(`${g.card.name} adds {${col}} for ${P.name}; ${s.card.name} deals 1 damage to ${P.name}.`);
                        damage(P, 1, s);
                    } finally { G.dsGremBusy = false; }
                }
            }
        } catch (e) { G.dsGremBusy = false; }
        return r;
    };
    // Kianne, Corrupted Memory: even power = noncreature spells have flash, odd power = creature spells have flash
    const fo = cmdFlashOk;
    cmdFlashOk = function (src, spell, P) {
        const f = Rx(src).flashSpec;
        if (f && f.dsKianne) {
            if (src.owner !== P.i || !isCreature(src)) return false;
            const even = pow(src) % 2 === 0, k = Rx(spell).kind;
            return even ? (k !== 'creature' && k !== 'land') : k === 'creature';
        }
        return fo.apply(this, arguments);
    };
    // Skaab Ruinator: exile three creature cards from your graveyard as an additional cost
    const ao = addCostOk;
    addCostOk = function (P, o) {
        const a = Rx(o).addCost;
        if (a && a.dsExileGyCreatures) return P.gy.filter(x => x !== o && /\bCreature\b/.test(x.card.type)).length >= a.dsExileGyCreatures;
        return ao.apply(this, arguments);
    };
    const pa = payAddCost;
    payAddCost = async function (P, o) {
        const a = Rx(o).addCost;
        if (a && a.dsExileGyCreatures) {
            const n = a.dsExileGyCreatures;
            const pool = P.gy.filter(x => x !== o && /\bCreature\b/.test(x.card.type));
            const picked = P.isAI || AUTOPLAY || pool.length <= n ? pool.slice().sort((x, y) => (x.card.cmc || 0) - (y.card.cmc || 0)).slice(0, n) : await chooseSacN(P, pool, n, `${o.card.name}: exile three creature cards from your graveyard`);
            picked.forEach(x => { pull(P.gy, x); P.exile.push(x); });
            log(`${P.name} ${you(P) ? 'exile' : 'exiles'} ${picked.map(x => x.card.name).join(', ')} from the graveyard (${o.card.name}).`);
            return;
        }
        return pa.apply(this, arguments);
    };
    // Verge Rangers: play lands from the top of your library while an opponent controls more lands
    const el = extraLandZones;
    extraLandZones = function (P) {
        const out = el.apply(this, arguments);
        if (P.bf.some(a => Rx(a).dsVerge && !lostAbilities(a))) {
            const mine = P.bf.filter(x => /\bLand\b/.test(x.card.type)).length;
            if (foes(P).some(F => F.bf.filter(x => /\bLand\b/.test(x.card.type)).length > mine)) { const top = P.library[P.library.length - 1]; if (top && Rx(top).kind === 'land' && !out.includes(top)) out.push(top); }
        }
        return out;
    };
    // Ancient Cellarspawn: Demon, Horror and Nightmare spells cost {1} less
    const co = costOf;
    costOf = function (P, o) {
        const c = co.apply(this, arguments);
        if (!G || !c || o._free || !(c.generic > 0) || !o.card) return c;
        if (!/\b(Demon|Horror|Nightmare)\b/.test(o.card.type)) return c;
        const k = P.bf.filter(a => Rx(a).dsCellarCost && !lostAbilities(a)).length;
        return k ? { ...c, generic: Math.max(0, c.generic - k) } : c;
    };
})();

Object.assign(AI_PRE, {
    ds_starAthlete(P) {
        const pool = foes(P).flatMap(F => F.bf).filter(x => !/\bLand\b/.test(x.card.type) && !has(x, 'shroud') && !has(x, 'hexproof'));
        return pool.sort((a, b) => permValue(b) - permValue(a))[0] || null;
    },
    ds_cellarDrain(P) { return typeof weakestFoe === 'function' ? weakestFoe(P) : foes(P)[0]; },
    ds_fanatic(P) { const pool = P.gy.filter(c => /\bCreature\b/.test(c.card.type)); return pool.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] || null; }
});
Object.assign(PRE_CMD, {
    async ds_starAthlete(P, src) {
        const pool = allPerms().filter(x => !/\bLand\b/.test(x.card.type) && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i));
        if (!pool.length) return null;
        return await pickCard(P, pool, `${src.card.name}: choose up to one target nonland permanent`);
    },
    async ds_cellarDrain(P, src) { return await chooseFoeTarget(P, `${src.card.name}: target opponent`); },
    async ds_fanatic(P, src) {
        const pool = P.gy.filter(c => /\bCreature\b/.test(c.card.type));
        if (!pool.length) return null;
        return await pickCard(P, pool, `${src.card.name}: return up to one target creature card from your graveyard`);
    }
});
Object.assign(CMD_SCORE, { ds_sphinxWard: () => 0, ds_starAthlete: () => 0 });
Object.assign(CMD, {
    async ds_starAthlete(P, e, t, src) {
        const pre = slPre('ds_starAthlete');
        const x = pre ? pre.v : AI_PRE.ds_starAthlete(P);
        if (!x || !onBf(x.uid) || /\bLand\b/.test(x.card.type)) return;
        const F = G.players[x.owner];
        let sac;
        if (F.isAI || AUTOPLAY) sac = permValue(x) <= 5 || F.life <= 8;
        else sac = await askYes(F, `${src.card.name}: sacrifice ${x.card.name}? (If not, it deals 5 damage to you.)`, { card: x.card, yes: 'Sacrifice it', no: 'Take 5' });
        if (sac) { fire('sacrificed', { o: x }); dieOrLeave(x, 'gy'); log(`${F.name} ${you(F) ? 'sacrifice' : 'sacrifices'} ${x.card.name}.`); }
        else damage(F, 5, src);
        sba();
    },
    async ds_shriekwood(P, e, t, src) {
        const atk = (G.attackers || []).map(u => onBf(typeof u === 'object' ? u.uid : u)).filter(Boolean).filter(a => a.owner === P.i);
        const X = Math.max(0, ...(atk.length ? atk : P.bf.filter(a => a.attacking)).map(a => pow(a)));
        let k = 0;
        while (k < X) {
            const pool = P.bf.filter(a => a.tapped && /\bLand\b/.test(a.card.type));
            if (!pool.length) break;
            const c = P.isAI || AUTOPLAY ? pool[0] : await pickCard(P, pool, `${src.card.name}: untap up to ${X - k} more land${X - k === 1 ? '' : 's'}`);
            if (!c) break;
            c.tapped = false; k++;
        }
        if (k) log(`${P.name} untaps ${k} land${k === 1 ? '' : 's'} (${src.card.name}).`);
    },
    ds_sphinxWard(P, e, t, src) { if (!onBf(src.uid)) return; src.tkw.push('hexproof'); src.tapped = true; fire('tapped', { o: src }); log(`${src.card.name} gains hexproof until end of turn and becomes tapped.`); },
    async ds_cellarDrain(P, e, t, src) {
        const raw = G.ctxRaw || {}; const sp = raw.o; if (!sp) return;
        const d = (sp.card.cmc || 0) - (sp.manaSpent || 0); if (d <= 0) return;
        const pre = slPre('ds_cellarDrain');
        const F = pre ? pre.v : AI_PRE.ds_cellarDrain(P);
        if (!F || F.out) return;
        F.life -= d; log(`${F.name} ${you(F) ? 'lose' : 'loses'} ${d} life (${src.card.name}).`); fire('loseLife', { P: F, n: d });
        sba();
    },
    ds_fanatic(P, e, t, src) {
        const pre = slPre('ds_fanatic');
        const x = pre ? pre.v : AI_PRE.ds_fanatic(P);
        if (!x || !P.gy.includes(x)) return;
        reanimateFrom(P, P, x);
        if (onBf(x.uid)) { addNamedCounter(x, 'lifelink', 1); }
    },
    async ds_dreamEater(P, e, t, src) {
        const pool = foes(P).flatMap(F => F.bf).filter(x => !/\bLand\b/.test(x.card.type) && !has(x, 'shroud') && !has(x, 'hexproof'));
        if (!pool.length) return;
        const c = P.isAI || AUTOPLAY ? pool.sort((a, b) => permValue(b) - permValue(a))[0] : await pickCard(P, pool, `${src.card.name}: you may return target nonland permanent an opponent controls to its owner's hand`);
        if (c && onBf(c.uid)) { log(`${c.card.name} returns to its owner's hand (${src.card.name}).`); leaveBattlefield(c, 'hand'); }
    },
    ds_ondu(P, e, t, src) {
        const x = G.ctxRaw && G.ctxRaw.o; if (!x || !onBf(x.uid)) return;
        const tok = tokenCopyOf(P, { ...x.card });
        if (tok) tok.dsOnduCopy = true;
    }
});
