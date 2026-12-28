// Spellslinger Duels - Legends, batch 2 (2026-12-27). Rules pack: rules/leg2.js. Test: tests/suites/leg2.js. Uses helpers from 15zz-leg1.js.

const lgAura = o => /\bAura\b/.test(o.card.type);
const lgAurasOn = o => allPerms().filter(a => a.attachedTo === o.uid && lgAura(a));
const lgHostHas = (o, flag) => lgAurasOn(o).find(a => Rx(a)[flag] && !lostAbilities(a));
const lgEnchanted = o => lgAurasOn(o).length > 0;
const lgTurnRec = (o, k) => (o[k] && o[k].turn === G.turn ? o[k] : (o[k] = { turn: G.turn, list: [] }));
const lgOne = (P, list, title, best) => (lea1Human(P) && list.length > 1 ? pickCard(P, list, title, { required: true }).then(c => c || list[0]) : Promise.resolve(list.slice().sort(best || ((a, b) => permValue(b) - permValue(a)))[0]));
const lgPay = (P, n, question, card) => atqPay(P, `{${n}}`, question, card, `Pay {${n}}`, 'No');
const lgPush = (P, o, id, extra) => (G.trigQ = G.trigQ || []).push({ P, o, effects: [cmd(id, extra)] });
const lgSac = o => { fire('sacrificed', { o }); log(`${o.card.name} is sacrificed.`); dieOrLeave(o, 'gy'); };
// a lasting change to the card itself (colors), undone when it leaves the battlefield
function lgRecolor(o, colors) { if (!o.lgPerm) o.lgPerm = o.card; o.card = ttMakeCard(o.card, { colors }); }

// ---- Chains of Mephistopheles: each draw but the first of your own draw step is replaced ----
const lgChainsN = () => allPerms().filter(o => Rx(o).lgChains && !lostAbilities(o)).length;
async function lgFlushChains() {
    if (!G || G.lgFlushing || !(G.lgChainQ || []).length) return;
    G.lgFlushing = true;
    try {
        while (G.lgChainQ.length && !G.over) {
            const P = G.lgChainQ.shift();
            if (P.out) continue;
            if (P.hand.length) {
                const d = lea1Human(P) ? (await pickCard(P, P.hand, 'Chains of Mephistopheles: discard a card to draw one', { required: true })) || P.hand[0] : P.hand.slice().sort((a, b) => aiKeepValue(P, a) - aiKeepValue(P, b))[0];
                pull(P.hand, d); P.gy.push(d); d.discardTurn = G.turn; noteDiscard(P, 1); log(`${P.name} ${you(P) ? 'discard' : 'discards'} ${d.card.name} (Chains of Mephistopheles).`); fire('discarded', { P, o: d });
                G.lgChainFree = true; drawCards(P, 1, true); G.lgChainFree = false;
            } else { doMill(P, 1); log(`${P.name} ${you(P) ? 'mill' : 'mills'} a card instead of drawing (Chains of Mephistopheles).`); }
            renderGame();
        }
    } finally { G.lgFlushing = false; }
}

// ---- Land Equilibrium: the land is sacrificed as part of arriving ----
async function lgFlushEquil() {
    while (G && !G.over && (G.lgEquilQ || []).length) {
        const P = G.lgEquilQ.shift();
        const lands = P.bf.filter(x => /\bLand\b/.test(x.card.type));
        if (!lands.length) continue;
        const x = await lgOne(P, lands, 'Land Equilibrium: sacrifice a land', (a, b) => (b.tapped - a.tapped) || (permValue(a) - permValue(b)));
        log(`Land Equilibrium: ${P.name} ${you(P) ? 'sacrifice' : 'sacrifices'} ${x.card.name}.`); fire('sacrificed', { o: x }); dieOrLeave(x, 'gy'); sba();
    }
}

// ---- Equinox: would this spell destroy a land of P's? It is played out on a checkpoint and watched, then undone ----
async function lgWouldWreck(P, item) {
    const effects = item.effects || (item.o && (spellEffects(item.o) || [])) || [];
    const ck = slCheckpoint(); if (!ck) return false;
    const mine = P.bf.filter(x => /\bLand\b/.test(x.card.type));
    let hit = false;
    window.__DRY = { replay: [], picks: [] }; G.lgDryLands = { mine, hit: () => { hit = true; } };
    try { await resolveEffects(item.P, effects, item.target, item.o); } catch (er) { /* a person's prompt stops the trial: judged on what it did before */ }
    window.__DRY = null; slRestore(ck); delete G.lgDryLands;
    return hit;
}

{
    const pm = permMatches;
    permMatches = function (o, f, P) {
        if (f === 'lg_wall') return isCreature(o) && hasType(o, 'Wall');
        if (f === 'lg_auraOnCL') { const h = o.attachedTo && onBf(o.attachedTo); return lgAura(o) && !!h && (isCreature(h) || /\bLand\b/.test(h.card.type)); }
        if (f === 'lg_untapped') return isCreature(o) && !o.tapped;
        if (f === 'lg_unenchanted') return !lgEnchanted(o);
        if (f === 'lg_attacking') return isCreature(o) && (G.attackers || []).includes(o.uid);
        if (f === 'lg_fighting') return isCreature(o);
        return pm.apply(this, arguments);
    };
    const vt = validTargets;
    validTargets = function (P, e, src) {
        let out = vt.apply(this, arguments);
        const spell = src && src.uid !== undefined && !onBf(src.uid);
        out = out.filter(t => {
            const o = t.o; if (!o) return true;
            if (e && e.lgNoCreature && !isPlaneswalker(o)) return false;
            if (spell && lgHostHas(o, 'lgAntiMagic')) return false; // no spells (Aura spells included)
            if (Rx(o).lgShadows && !lostAbilities(o) && e && /wall/i.test(e.filter || '')) return false;
            return true;
        });
        if (e && e.id === 'lg_werewolf') out = out.filter(t => t.o && src && ((G.blocks[src.uid] || []).includes(t.o.uid) || (G.blocks[t.o.uid] || []).includes(src.uid)));
        if (src && src.card && Rx(src).lgEnchantOpp && src.uid !== undefined) out = out.filter(t => !t.o || t.o.owner !== P.i);
        return out;
    };
    const bo = buffsOn;
    buffsOn = function (o) { const b = bo.apply(this, arguments), one = o.ctr && o.ctr['-0/-1'], two = o.ctr && o.ctr['-0/-2']; return one || two ? { ...b, q: b.q - (one || 0) - 2 * (two || 0) } : b; };
    const has0 = has;
    has = function (o, k) {
        if (o && G) {
            if (k === 'nountap' && o.ctr && (o.ctr.glyph > 0 || (o.ctr.sleep > 0 && lgHostHas(o, 'lgSleep')) || o.ctr.lgFrozen > 0)) return true;
            if (k === 'shroud' && !o.tapped && lgHostHas(o, 'lgCloak')) return true;
        }
        return has0.apply(this, arguments);
    };
    const cb = canBlock;
    canBlock = function (b, atk) {
        if (atk && lgHostHas(atk, 'lgSeeker') && !/\bArtifact\b/.test(b.card.type) && !lgColor(b, 'W')) return false;
        return cb.apply(this, arguments);
    };
    const ca = canActivate;
    canActivate = function (P, o, a) {
        if (a.lgCarrion && !((o.ctr.carrion || 0) >= a.lgCarrion)) return false;
        if (a.lgBlocksStep && !['declareBlocks', 'afterBlocks'].includes(G.phase)) return false;
        return ca.apply(this, arguments);
    };
    const cn = canCastNow;
    canCastNow = function (P, o) {
        if (o && o.card && Rx(o).lgReset && !(G.active !== P.i && !['untap', 'upkeep'].includes(G.phase))) return false;
        return cn.apply(this, arguments);
    };
    const act0 = activate;
    activate = function (P, o, a) {
        // Imprison: a tap ability that isn't a mana ability can be countered for {1}
        const jail = a && a.cost && a.cost.tap && o && onBf(o.uid) && !a.effects.every(e => e.t === 'addMana' || e.manaAbility) ? lgHostHas(o, 'lgImprison') : null;
        const top = G.stack.length;
        return act0.apply(this, arguments).then(async ok => {
            if (ok !== false && a && a.lgCarrion) { o.ctr.carrion -= a.lgCarrion; renderGame(); }
            if (ok !== false && jail && onBf(jail.uid)) lgPush(G.players[jail.owner], jail, 'lg_jailAbility', { uid: o.uid, id: G.stack[top] && G.stack[top].id });
            if (ok !== false && jail) await settle();
            return ok;
        });
    };
    const dmg = damage;
    damage = function (target, n, src) {
        if (!(n > 0) || !G) return dmg.apply(this, arguments);
        const c = target.card && target.uid !== undefined ? target : null, s = src && src.uid !== undefined ? src : null;
        if (s && s.lgReverb === G.turn && G.players[s.owner] !== target) return damage(G.players[s.owner], n, s); // Reverberation
        const stopped = why => { log(`${n} damage to ${c ? c.card.name : target.name} is prevented (${why}).`); };
        if (G.noPrevent !== G.turn && c) {
            const R = Rx(c), combat = !!G.inCombatDamage;
            if (!lostAbilities(c)) {
                if (R.lgEnchantedBeing && combat && s && isCreature(s) && lgEnchanted(s)) return stopped(c.card.name);
                if (R.lgPutrid && s && isCreature(s) && lgEnchanted(s)) return stopped(c.card.name);
                if ((R.lgVapor || R.lgShadows) && s && (G.blocks[s.uid] || []).includes(c.uid)) return stopped(c.card.name);
            }
            if (c.lgSilhouette === G.turn && (G.lgAimed || []).includes(c.uid)) return stopped('Silhouette');
        }
        if (c && c.lgNoHarm === G.turn && G.noPrevent !== G.turn) return stopped('prevented this turn');
        if (!c && target.life !== undefined && s && G.noPrevent !== G.turn && target.lgStalk) {
            const w = target.lgStalk.find(x => x.turn === G.turn && x.from === s.uid), body = w && onBf(w.to);
            if (body) { log(`${n} damage from ${s.card.name} is dealt to ${body.card.name} instead.`); return damage(body, n, src); }
        }
        if (!c && target.lgShields && s && G.noPrevent !== G.turn) { const i = target.lgShields.findIndex(x => x.turn === G.turn && x.uid === s.uid); if (i >= 0) { target.lgShields.splice(i, 1); return stopped(`Greater Realm of Preservation: ${s.card.name}`); } }
        const was = c ? c.dmg : target.life;
        const r = dmg.apply(this, arguments);
        const dealt = c ? c.dmg - was : was - target.life;
        if (dealt > 0 && s) {
            if (c) {
                const rec = lgTurnRec(c, 'lgHurtBy'); if (!rec.list.includes(s.uid)) rec.list.push(s.uid);
                const gl = c.lgGlyphLife; if (gl && gl.turn === G.turn && (G.attackers || []).includes(s.uid)) lgPush(G.players[gl.by], c, 'lg_gain', { n: dealt });
            } else for (const a of lgAurasOn(s)) if (Rx(a).lgBackfire && !lostAbilities(a) && a.owner === target.i) lgPush(target, a, 'lg_backfire', { n: dealt, who: s.owner });
        }
        return r;
    };
    const ae = applyEffect;
    applyEffect = function (P, e, t) {
        // what the resolving spell or ability targets (Silhouette)
        const aimed = t && t.o ? [t.o.uid] : [];
        const purges = G && P ? G.players.filter(X => X !== P).flatMap(X => X.hand.filter(c => Rx(c).lgPurge).map(c => [X, c])) : [];
        const was = G && G.lgAimed; if (G) G.lgAimed = aimed;
        return ae.apply(this, arguments).then(async r => { if (G) { G.lgAimed = was; for (const [X, c] of purges) if (X.gy.includes(c)) lgPush(X, c, 'lg_purge', { who: P.i }); await lgFlushChains(); await lgFlushEquil(); } return r; });
    };
    const pl = playLand;
    playLand = function () { const r = pl.apply(this, arguments); return Promise.resolve(r).then(async v => { await lgFlushEquil(); return v; }); };
    const el = etbLate;
    etbLate = function (o) {
        if (o && o.etbDue && onBf(o.uid) && /\bLand\b/.test(o.card.type)) {
            const P = G.players[o.owner], mine = P.bf.filter(x => x !== o && /\bLand\b/.test(x.card.type)).length;
            for (const w of allPerms()) if (Rx(w).lgEquil && !lostAbilities(w) && w.owner !== o.owner && mine >= G.players[w.owner].bf.filter(x => /\bLand\b/.test(x.card.type)).length) (G.lgEquilQ = G.lgEquilQ || []).push(P);
        }
        return el.apply(this, arguments);
    };
    const dc = drawCards;
    drawCards = function (P, n, quiet) {
        if (!G || G.phase === 'setup' || G.lgChainFree || P.out || !(n > 0) || !lgChainsN()) return dc.apply(this, arguments);
        let free = 0;
        if (G.inDrawStep && G.active === P.i && P.lgDrewStep !== G.turn) { P.lgDrewStep = G.turn; free = 1; }
        for (let k = free; k < n; k++) (G.lgChainQ = G.lgChainQ || []).push(P);
        if (free) dc.call(this, P, 1, quiet);
        lgFlushChains();
    };
    const de = destroy;
    destroy = function (o, why) {
        if (G && G.lgDryLands && G.lgDryLands.mine.includes(o) && !has(o, 'indestructible')) G.lgDryLands.hit();
        // Clergy of the Holy Nimbus: destroyed means regenerated, unless an opponent has paid to stop it
        if (o && Rx(o).lgNimbus && !lostAbilities(o) && o.lgNoRegen !== G.turn && o.lgCantRegen !== G.turn && !o.regen) o.regen = 1;
        return de.call(this, o, why);
    };
    const s0 = sba;
    sba = function () {
        // lands tapped for mana don't all announce themselves
        if (G && !G.over) for (const m of allPerms()) if (hasType(m, 'Mountain')) { if (m.tapped) lgLifeblood(m); else delete m.lgBled; }
        if (G && !G.over) for (const o of allPerms()) {
            if (Rx(o).lgNimbus && !lostAbilities(o) && o.lgNoRegen !== G.turn && !o.regen && isCreature(o) && tou(o) > 0 && (o.dmg >= tou(o) || o.dt)) o.regen = 1;
            // Anti-Magic Aura: no other Aura stays on the creature
            if (lgAura(o) && !Rx(o).lgAntiMagic && o.attachedTo) { const h = onBf(o.attachedTo); if (h && lgHostHas(h, 'lgAntiMagic')) { log(`${o.card.name} falls off (${h.card.name} can't be enchanted).`); dieOrLeave(o, 'gy'); } }
        }
        return s0.apply(this, arguments);
    };
    const fr = fire;
    fire = function (ev, ctx) {
        const r = fr.apply(this, arguments);
        if (!G || G.over) return r;
        if (ev === 'upkeep') lgUpkeepHooks();
        if (!ctx) return r;
        if (ev === 'tapped' && ctx.o) lgLifeblood(ctx.o);
        if (ev === 'blocked' && ctx.o) for (const u of G.blocks[ctx.o.uid] || []) { const b = onBf(u); if (b) { const rec = lgTurnRec(b, 'lgBlockedList'); if (!rec.list.includes(ctx.o.uid)) rec.list.push(ctx.o.uid); } }
        if (ev === 'blocked' && ctx.o && ctx.o.lgRampage === G.turn) (G.trigQ = G.trigQ || []).push({ P: G.players[ctx.o.owner], o: ctx.o, effects: [{ t: 'rampage', n: 2 }] });
        return r;
    };
    const lb = leaveBattlefield;
    leaveBattlefield = function (o, zone) {
        if (!o || !G || !onBf(o.uid)) return lb.apply(this, arguments);
        const auras = zone === 'gy' ? lgAurasOn(o).filter(a => Rx(a).lgPuppet || Rx(a).lgMaggot).map(a => ({ a, by: a.owner, puppet: !!Rx(a).lgPuppet })) : [];
        const host = o.owner, r = lb.apply(this, arguments);
        for (const x of auras) lgPush(G.players[x.by], x.a, x.puppet ? 'lg_puppet' : 'lg_maggotBack', { dead: o, ctl: host });
        return r;
    };
    const ro = resetObj;
    resetObj = function (o) {
        if (o) {
            if (o.lgPerm) { o.card = o.lgPerm; delete o.lgPerm; }
            if (o.lgBase02) { delete o.baseForever; delete o.lgBase02; }
            for (const k of ['lgNoRegen', 'lgCantRegen', 'lgSilhouette', 'lgGlyphLife', 'lgRampage', 'lgNoHarm', 'lgStripped', 'lgLandwalk', 'lgWonder', 'lgWorm']) delete o[k];
        }
        return ro.apply(this, arguments);
    };
    const msc = moveSpellCard;
    moveSpellCard = function (o, zone) { if (o && o.lgToExile) { delete o.lgToExile; return msc.call(this, o, 'exile'); } return msc.apply(this, arguments); };
    const ca2 = canAttackWith;
    canAttackWith = function (o) {
        if (o.lgWonder === G.turn) { const d = o.lgNoDef; o.lgNoDef = true; const ok = ca2.apply(this, arguments); o.lgNoDef = d; return ok; }
        return ca2.apply(this, arguments);
    };
    const lua = lea1UntapLocks;
    lea1UntapLocks = async function (P) {
        const held = await lua.apply(this, arguments);
        for (const o of P.bf) if (o.ctr.lgFrozen > 0) { held.add(o); o.ctr.lgFrozen--; }
        return held;
    };
    // the table's reveal check is part of the screen code, which the room server leaves out
    if (typeof handRevealed === 'function') { const hr = handRevealed; handRevealed = function (P) { return !!G && (hr.apply(this, arguments) || allPerms().some(x => Rx(x).lgRevelation && !lostAbilities(x))); }; }
    const pc = preChoose;
    preChoose = function (P, src, effects) {
        const id = (effects || []).map(e => e && e.id).find(i => i === 'lg_partWater' || i === 'lg_delusion' || i === 'lg_abyss');
        return id === 'lg_delusion' ? lgDelusionTargets(P, src) : id === 'lg_partWater' ? lgPartTargets(P, src) : id === 'lg_abyss' ? lgAbyssTarget(P, src) : pc.apply(this, arguments);
    };
}
// Field of Dreams and Revelation: the table shows revealed cards to everyone
const lgDreamsOn = () => !!G && allPerms().some(x => Rx(x).lgDreams && !lostAbilities(x));
{ const ml = mayLookTop; mayLookTop = function (P) { return ml.apply(this, arguments) || (!!(P && P.library.length) && lgDreamsOn()); }; }

async function lgDelusionTargets(P, src) {
    const walls = allPerms().filter(w => isCreature(w) && hasType(w, 'Wall') && w.lgBlockedList && w.lgBlockedList.turn === G.turn && w.lgBlockedList.list.some(u => onBf(u)));
    if (!walls.length) return false;
    const wall = await lgOne(P, walls, `${src.card.name}: choose a target Wall`);
    const blocked = wall.lgBlockedList.list.map(onBf).filter(Boolean);
    const theirs = blocked.filter(x => x.owner !== P.i);
    const x = await lgOne(P, lea1Human(P) || !theirs.length ? blocked : theirs, `${src.card.name}: choose a creature it blocked`);
    for (const o of [wall, x]) fire('targeted', { o, by: P.i });
    return { pre: [], cmd: { lg_delusion: x }, list: [] };
}
async function lgPartTargets(P, src) {
    const n = src.xVal || 0, left = validTargets(P, { t: 'cmd', id: 'lg_partWater', target: 'creature' }, src).map(t => t.o), picks = [];
    while (picks.length < n && left.length) {
        const x = lea1Human(P) ? await pickCard(P, left, `${src.card.name}: target creature ${picks.length + 1} of ${n}`, { optional: true }) : left.find(o => o.owner === P.i);
        if (!x) break;
        picks.push(x); pull(left, x);
    }
    picks.forEach(o => fire('targeted', { o, by: P.i }));
    return { pre: [], cmd: { lg_partWater: picks }, list: [] };
}
// The Abyss: the player whose upkeep it is chooses the target as the ability goes on the stack
async function lgAbyssTarget(P, src) {
    const X = G.players[G.active];
    const pool = X.bf.filter(o => isCreature(o) && !/\bArtifact\b/.test(o.card.type) && !has(o, 'shroud') && !(has(o, 'hexproof') && o.owner !== P.i) && !protFrom(o, src));
    if (!pool.length) return false;
    if (X !== P && lea1Human(X)) await handTo(X);
    const x = await lgOne(X, pool, `${src.card.name}: choose your creature to be destroyed`, (a, b) => permValue(a) - permValue(b));
    if (X !== P && lea1Human(X)) await handTo(P);
    fire('targeted', { o: x, by: P.i });
    return { pre: [], cmd: { lg_abyss: x }, list: [] };
}
// Lifeblood answers once each time a Mountain becomes tapped
function lgLifeblood(m) {
    if (!hasType(m, 'Mountain') || m.lgBled) return;
    m.lgBled = true;
    for (const w of allPerms()) if (Rx(w).lgLifeblood && !lostAbilities(w) && w.owner !== m.owner) lgPush(G.players[w.owner], w, 'lg_gain', { n: 1 });
}
function lgUpkeepHooks() {
    const P = G.players[G.active];
    for (const o of P.bf) {
        if (o.ctr.glyph > 0) lgPush(P, o, 'lg_glyphTick');
        if (o.lgSlugDue) { o.lgSlugDue = false; lgPush(P, o, 'lg_slugChoose'); }
    }
    for (const o of allPerms()) if (o.lgWorm && o.lgWorm.victim === G.active) lgPush(G.players[o.owner], o, 'lg_maggotWorm');
    for (const c of P.exile) if (c.lgScream > 0) lgPush(P, c, 'lg_scream');
}

Object.assign(TRIG_FN, {
    lg_authority: (o, ctx, tr) => {
        const h = o.attachedTo && onBf(o.attachedTo); if (!h || lostAbilities(o)) return false;
        let others = [];
        if (tr.ev === 'blocked') { if (ctx.o === h) others = (G.blocks[h.uid] || []).map(onBf); }
        else if ((ctx.list || []).includes(h)) others = Object.entries(G.blocks).filter(([, bs]) => bs.includes(h.uid)).map(([a]) => onBf(Number(a)));
        others.filter(x => x && tou(x) <= 3).forEach(x => lgPush(G.players[o.owner], o, 'lg_authorityDoom', { uid: x.uid, host: h.uid }));
        return false;
    },
    lg_caltrops: (o, ctx) => {
        if (!(ctx.list || []).includes(o) || lostAbilities(o)) return false;
        for (const [a, bs] of Object.entries(G.blocks)) {
            if (!bs.includes(o.uid)) continue;
            const rest = bs.filter(u => u !== o.uid).map(onBf).filter(Boolean);
            if (rest.length && rest.every(x => hasType(x, 'Wall')) && !(o.tkw || []).includes('banding')) { (o.tkw = o.tkw || []).push('banding'); log(`${o.card.name} gains banding until end of turn.`); }
        }
        return false;
    },
    lg_chaosEye: (o, ctx) => { if (ctx.o && /\bInstant\b/.test(ctx.o.card.type) && !lostAbilities(o)) lgPush(G.players[o.owner], o, 'lg_taxSpell', { uid: ctx.o.uid, who: ctx.P.i, n: ctx.o.card.cmc || 0 }); return false; },
    lg_netherVoid: (o, ctx) => { if (ctx.o && !lostAbilities(o)) lgPush(G.players[o.owner], o, 'lg_taxSpell', { uid: ctx.o.uid, who: ctx.P.i, n: 3 }); return false; },
    lg_prejudice: (o, ctx) => {
        if (!ctx.o || ctx.P.i === o.owner || !/\bCreature\b/.test(ctx.o.card.type) || lostAbilities(o)) return false;
        const mine = G.players[o.owner].bf.filter(isCreature);
        if (mine.some(c => (c.card.colors || []).some(x => (ctx.o.card.colors || []).includes(x)))) return false;
        lgPush(G.players[o.owner], o, 'lg_taxSpell', { uid: ctx.o.uid, who: ctx.P.i, n: ctx.o.card.cmc || 0 }); return false;
    },
    lg_prison: (o, ctx, tr) => {
        const h = o.attachedTo && onBf(o.attachedTo); if (!h || lostAbilities(o) || !(ctx.list || []).includes(h)) return false;
        lgPush(G.players[o.owner], o, 'lg_jailCombat', { uid: h.uid }); return false;
    }
});

Object.assign(CMD, {
    lg_noop() {},
    lg_noRegen(P, e, t, src) { src.lgNoRegen = G.turn; src.regen = 0; log(`${src.card.name} can't be regenerated this turn.`); },
    async lg_equinox(P, e, t) { if (t && t.item && G.stack.includes(t.item) && await lgWouldWreck(P, t.item)) await applyEffect(P, { t: 'counter', target: 'spell', filter: 'any' }, t, t.item.o); else log('Equinox: that spell would not destroy a land of yours.'); },
    lg_glyphLife(P, e, t) { if (t && t.o && onBf(t.o.uid)) t.o.lgGlyphLife = { turn: G.turn, by: P.i }; },
    lg_gain(P, e) { P.life += e.n; fire('gainLife', { P, n: e.n }); log(`${P.name} ${you(P) ? 'gain' : 'gains'} ${e.n} life.`); },
    async lg_realm(P, e, t, src) {
        const list = [...new Set([...G.stack.map(it => it.o).filter(Boolean), ...allPerms()])].filter(o => lgColor(o, 'B') || lgColor(o, 'R'));
        if (!list.length) return;
        const theirs = list.filter(o => o.owner !== P.i);
        const s = lea1Human(P) ? await pickCard(P, list, `${src.card.name}: choose a black or red source`, { required: true }) : theirs.find(o => (G.attackers || []).includes(o.uid)) || theirs[0];
        if (!s) return;
        (P.lgShields = (P.lgShields || []).filter(x => x.turn === G.turn)).push({ turn: G.turn, uid: s.uid });
        log(`${P.name} ${you(P) ? 'choose' : 'chooses'} ${s.card.name} (${src.card.name}).`);
    },
    lg_authorityDoom(P, e, t, src) {
        (G.eocQ = G.eocQ || []).push(() => {
            const v = onBf(e.uid); if (!v) return;
            destroy(v, `is destroyed (${src.card.name})`);
            if (!onBf(e.uid)) (G.leaEndQ = G.leaEndQ || []).push({ P, o: src, id: 'lg_authorityGrow', extra: { host: e.host } });
        });
    },
    lg_authorityGrow(P, e) { const h = onBf(e.host); if (h) { putCounters(h, 1, P); sba(); } },
    lg_vulture(P, e, t, src) { if (onBf(src.uid) && G.players.some(X => X.diedTurnN && X.diedTurnN.turn === G.turn ? X.diedTurnN.n > 0 : X.diedTurn === G.turn)) addNamedCounter(src, 'carrion', 1); },
    lg_vultureFeed(P, e, t, src) { if (onBf(src.uid)) { src.tp += 1; src.tq += 1; } },
    async lg_sphinx(P, e, t, src) {
        const X = t && t.p; if (!X || !X.library.length) return;
        const names = [...new Set(X.library.map(c => c.card.name))];
        const count = n => X.library.filter(c => c.card.name === n).length;
        const name = lea1Human(X) ? await askName(X, `${src.card.name}: name a card`) : names.sort((a, b) => count(b) - count(a))[0];
        const top = X.library.pop();
        log(`${X.name} ${you(X) ? 'name' : 'names'} ${name || 'nothing'} and ${you(X) ? 'reveal' : 'reveals'} ${top.card.name}.`);
        const hit = !!name && top.card.name.toLowerCase() === String(name).trim().toLowerCase();
        (hit ? X.hand : X.gy).push(top);
    },
    lg_rapid(P, e, t) {
        const x = t && t.o; if (!x || !onBf(x.uid)) return;
        x.tkw.push('first strike');
        if (!Rx(x).trig.some(tr => (tr.effects || []).some(f => f.t === 'rampage'))) x.lgRampage = G.turn;
        log(`${x.card.name} gains first strike${x.lgRampage === G.turn ? ' and rampage 2' : ''} until end of turn.`);
    },
    lg_removeEnch(P) {
        const attacking = new Set(G.attackers || []);
        const inScope = a => { const h = a.attachedTo && onBf(a.attachedTo); return lgAura(a) && !!h && (h.owner === P.i || (attacking.has(h.uid) && h.owner !== P.i)); };
        const ench = allPerms().filter(o => /\bEnchantment\b/.test(o.card.type));
        const realOwner = o => o.realOwner ?? o.owner;
        const back = ench.filter(o => realOwner(o) === P.i && (o.owner === P.i || inScope(o)));
        const gone = ench.filter(o => !back.includes(o) && (o.owner === P.i || inScope(o)));
        back.forEach(o => { log(`${o.card.name} returns to hand.`); leaveBattlefield(o, 'hand'); });
        gone.forEach(o => destroy(o, 'Remove Enchantments'));
        sba();
    },
    async lg_visions(P, e, t, src) {
        const X = t && t.p; if (!X) return;
        const top = X.library.slice(-5).reverse();
        if (lea1Human(P)) {
            if (top.length) await pickCard(P, top, `${src.card.name}: the top cards of ${you(X) ? 'your' : `${X.name}'s`} library (top first)`, { optional: true });
            if (await askYes(P, `${src.card.name}: have that library shuffled?`, { card: src.card, yes: 'Shuffle', no: 'Leave it' })) { shuffle(X.library); log('The library is shuffled.'); }
        } else if (X !== P && top.length && top.filter(c => Rx(c).kind !== 'land').length >= 2) { shuffle(X.library); log(`${X.name}'s library is shuffled.`); }
    },
    lg_backfire(P, e, t, src) { const X = G.players[e.who]; if (X) { damage(X, e.n, src); sba(); } },
    lg_brine(P, e, t, src) {
        const rec = src.lgHurtBy; if (!rec || rec.turn !== G.turn) return;
        rec.list.map(onBf).filter(o => o && isCreature(o)).forEach(o => { o.baseForever = { p: 0, q: 2 }; o.lgBase02 = true; delete o.baseSet; log(`${o.card.name} is now 0/2.`); });
        sba();
    },
    async lg_dreamCoat(P, e, t, src) {
        const h = src.attachedTo && onBf(src.attachedTo); if (!h) return;
        const colors = [], names = [['White', 'W'], ['Blue', 'U'], ['Black', 'B'], ['Red', 'R'], ['Green', 'G']];
        if (lea1Human(P)) for (let left = names.slice(); left.length;) {
            const i = await askMode(P, `${src.card.name}: ${colors.length ? 'add another color?' : 'which color?'}`, [...left.map(n => n[0]), ...(colors.length ? ['Done'] : [])]);
            if (i < 0 || i >= left.length) break;
            colors.push(left[i][1]); left.splice(i, 1);
        } else colors.push('U');
        if (colors.length) { lgRecolor(h, colors); log(`${h.card.name} changes color (${src.card.name}).`); sba(); }
    },
    async lg_alter(P, e, t, src) {
        const a = t && t.o; const was = a && a.attachedTo && onBf(a.attachedTo); if (!was) return;
        const land = !isCreature(was);
        const pool = allPerms().filter(o => o !== was && (land ? /\bLand\b/.test(o.card.type) : isCreature(o)) && !protFrom(o, a) && !lgHostHas(o, 'lgAntiMagic'));
        if (!pool.length) return;
        const to = await lgOne(P, pool, `${src.card.name}: move ${a.card.name} to`, Rx(a).buffLose || (a.owner !== P.i) ? (x, y) => (x.owner === P.i ? 1 : 0) - (y.owner === P.i ? 1 : 0) : undefined);
        a.attachedTo = to.uid; permVer++; log(`${a.card.name} moves to ${to.card.name}.`); sba();
    },
    lg_energyTap(P, e, t) { const x = t && t.o; if (!x || !onBf(x.uid) || x.tapped) return; x.tapped = true; fire('tapped', { o: x }); const n = x.card.cmc || 0; P.pool = (P.pool || []).concat(Array(n).fill('C')); log(`${P.name} ${you(P) ? 'add' : 'adds'} ${n} {C}.`); },
    lg_delusion(P) { const x = G.curMulti && G.curMulti.cmd && G.curMulti.cmd.lg_delusion; if (x && onBf(x.uid)) { const n = Math.max(0, pow(x)); if (n) addNamedCounter(x, 'glyph', n); log(`${x.card.name} gets ${n} glyph counter${n === 1 ? '' : 's'}.`); } },
    lg_glyphTick(P, e, t, src) { if (onBf(src.uid) && src.ctr.glyph > 0) src.ctr.glyph--; },
    async lg_taxSpell(P, e, t, src) {
        const item = G.stack.find(i => i.o && i.o.uid === e.uid); if (!item) return;
        const X = G.players[e.who];
        if (e.n === 0 || await lgPay(X, e.n, `${src.card.name}: pay {${e.n}} or ${item.o.card.name} is countered`, item.o.card)) return;
        await applyEffect(P, { t: 'counter', target: 'spell', filter: 'any' }, { item }, src);
    },
    async lg_juxtapose(P, e, t, src) {
        const X = t && t.p; if (!X || X === P) return;
        for (const fits of [isCreature, o => /\bArtifact\b/.test(o.card.type)]) {
            const best = async Q => { const l = Q.bf.filter(fits); if (!l.length) return null; const m = Math.max(...l.map(o => o.card.cmc || 0)); const tied = l.filter(o => (o.card.cmc || 0) === m); return lgOne(Q, tied, `${src.card.name}: which one is exchanged?`, (a, b) => permValue(a) - permValue(b)); };
            const mine = await best(P), theirs = await best(X);
            if (mine && theirs) { giveControl(mine, X); giveControl(theirs, P); }
        }
        sba();
    },
    lg_partWater() {
        ((G.curMulti && G.curMulti.cmd && G.curMulti.cmd.lg_partWater) || []).filter(o => onBf(o.uid)).forEach(o => { o.tkw.push('islandwalk'); log(`${o.card.name} gains islandwalk until end of turn.`); });
    },
    lg_ping1(P, e, t, src) { if (t && (t.p || onBf(t.o.uid))) { damage(t.p || t.o, 1, src); sba(); } },
    async lg_recall(P, e, t, src) {
        const n = Math.min(e.n || 0, P.hand.length);
        let done = 0;
        for (let k = 0; k < n; k++) {
            const d = lea1Human(P) ? (await pickCard(P, P.hand, `${src.card.name}: discard ${k + 1} of ${n}`, { required: true })) || P.hand[0] : P.hand.slice().sort((a, b) => aiKeepValue(P, a) - aiKeepValue(P, b))[0];
            pull(P.hand, d); P.gy.push(d); d.discardTurn = G.turn; noteDiscard(P, 1); fire('discarded', { P, o: d }); done++;
        }
        for (let k = 0; k < done && P.gy.length; k++) {
            const c = lea1Human(P) ? (await pickCard(P, P.gy, `${src.card.name}: return a card (${k + 1} of ${done})`, { required: true })) || P.gy[0] : P.gy.slice().sort((a, b) => aiKeepValue(P, b) - aiKeepValue(P, a))[0];
            pull(P.gy, c); P.hand.push(c);
        }
        log(`${P.name} ${you(P) ? 'discard' : 'discards'} ${done} and ${you(P) ? 'take' : 'takes'} back ${done}.`);
        src.lgToExile = true;
    },
    lg_untapLands(P) { P.bf.filter(o => /\bLand\b/.test(o.card.type)).forEach(o => { o.tapped = false; }); log(`${P.name} ${you(P) ? 'untap' : 'untaps'} all ${you(P) ? 'your' : 'their'} lands.`); },
    lg_reverb(P, e, t) { if (t && t.item && t.item.o) { t.item.o.lgReverb = G.turn; log(`Damage from ${t.item.o.card.name} is turned back on ${t.item.P.name}.`); } },
    lg_silhouette(P, e, t) { if (t && t.o && onBf(t.o.uid)) t.o.lgSilhouette = G.turn; },
    lg_telekinesis(P, e, t) { const x = t && t.o; if (!x || !onBf(x.uid)) return; if (!x.tapped) { x.tapped = true; fire('tapped', { o: x }); } x.lgNoDmg = G.turn; x.ctr.lgFrozen = 2; log(`${x.card.name} is held by Telekinesis.`); },
    lg_teleport(P, e, t) { const x = t && t.o; if (x && onBf(x.uid)) { x.tkw.push('unblockable'); log(`${x.card.name} can't be blocked this turn.`); } },
    lg_elemental(P, e, t, src) {
        const life = src.lgLife || 0;
        (G.eocQ = G.eocQ || []).push(() => { const here = onBf(src.uid) && (src.lgLife || 0) === life; if (here) lgSac(src); damage(P, 5, src); sba(); });
    },
    lg_sleep(P, e, t, src) {
        const h = src.attachedTo && onBf(src.attachedTo); if (!h) return;
        if (!h.tapped) { h.tapped = true; fire('tapped', { o: h }); }
        const n = e.n || 0; if (n) addNamedCounter(h, 'sleep', n);
    },
    lg_wake(P, e, t, src) { const h = src.attachedTo && onBf(src.attachedTo); if (h && h.owner === G.active && h.ctr.sleep > 0) h.ctr.sleep--; },
    lg_wonder(P, e, t, src) { if (onBf(src.uid)) { src.tp += 4; src.tq -= 4; src.lgWonder = G.turn; sba(); } },
    lg_hallow(P, e, t, src) { src.lgToExile = true; src.lgScream = 2; log('All Hallow\'s Eve is exiled with two scream counters.'); },
    lg_scream(P, e, t, src) {
        if (!P.exile.includes(src) || !(src.lgScream > 0)) return;
        src.lgScream--;
        if (src.lgScream) { log(`All Hallow's Eve: ${src.lgScream} scream counter left.`); return; }
        pull(P.exile, src); P.gy.push(src); log('All Hallow\'s Eve: the dead return.');
        const back = G.players.filter(X => !X.out).flatMap(X => X.gy.filter(c => /\bCreature\b/.test(c.card.type)).map(c => [X, c]));
        back.forEach(([X, c]) => { pull(X.gy, c); putOntoBattlefield(X, c, false); });
        sba();
    },
    lg_slug(P, e, t, src) { src.lgSlugDue = true; },
    async lg_slugChoose(P, e, t, src) {
        if (!onBf(src.uid)) return;
        const lands = ['Plains', 'Island', 'Swamp', 'Mountain', 'Forest'];
        const has1 = l => foes(P).reduce((n, F) => n + F.bf.filter(x => hasType(x, l)).length, 0);
        let i = lea1Human(P) ? await askMode(P, `${src.card.name}: choose a basic land type`, lands) : lands.indexOf(lands.slice().sort((a, b) => has1(b) - has1(a))[0]);
        if (i < 0) i = 2;
        src.tkw.push(`${lands[i].toLowerCase()}walk`); log(`${src.card.name} gains ${lands[i].toLowerCase()}walk until end of turn.`);
    },
    lg_glyphDoom(P, e, t, src) {
        const w = t && t.o; if (!w) return;
        (G.eocQ = G.eocQ || []).push(() => { const rec = w.lgBlockedList; if (rec && rec.turn === G.turn) rec.list.map(onBf).filter(Boolean).forEach(o => destroy(o, `is destroyed (${src.card.name})`)); sba(); });
    },
    async lg_jailAbility(P, e, t, src) {
        if (!onBf(src.uid)) return;
        const item = e.id !== undefined && G.stack.find(i => i.id === e.id);
        if (await lgPay(P, 1, `${src.card.name}: pay {1} to counter that ability? (Otherwise the Aura is destroyed.)`, src.card)) { if (item) { G.stack.splice(G.stack.indexOf(item), 1); log(`${src.card.name} counters the ability.`); } }
        else destroy(src, `is destroyed (${src.card.name})`);
        renderGame();
    },
    async lg_jailCombat(P, e, t, src) {
        if (!onBf(src.uid)) return;
        const h = onBf(e.uid);
        if (!await lgPay(P, 1, `${src.card.name}: pay {1} to take ${h ? h.card.name : 'the creature'} out of combat? (Otherwise the Aura is destroyed.)`, src.card)) { destroy(src, `is destroyed (${src.card.name})`); return; }
        if (!h) return;
        if (!h.tapped) { h.tapped = true; fire('tapped', { o: h }); }
        G.attackers = G.attackers.filter(u => u !== h.uid); delete G.blocks[h.uid];
        for (const [a, bs] of Object.entries(G.blocks)) if (bs.includes(h.uid)) { G.blocks[a] = bs.filter(u => u !== h.uid); if (!G.blocks[a].length) { const x = onBf(Number(a)); if (x) fire('unblocked', { o: x }); } }
        log(`${h.card.name} is removed from combat.`);
    },
    lg_werewolf(P, e, t, src) {
        if (!onBf(src.uid) || pow(src) < 1) return;
        src.tp -= 1;
        const x = t && t.o; if (x && onBf(x.uid)) { addNamedCounter(x, '-0/-1', 1); sba(); }
    },
    lg_stalker(P, e, t, src) { if (t && t.o) (P.lgStalk = (P.lgStalk || []).filter(x => x.turn === G.turn)).push({ turn: G.turn, from: t.o.uid, to: src.uid }); },
    lg_shackle(P, e) { const h = onBf(e.uid); if (h) { addNamedCounter(h, '-0/-2', 1); sba(); } },
    lg_maggotBite(P, e, t, src) { const h = src.attachedTo && onBf(src.attachedTo); if (h && h.owner === G.active) { addNamedCounter(h, '-0/-1', 1); sba(); } },
    async lg_maggotBack(P, e, t, src) {
        const owner = G.players[src.realOwner ?? src.owner];
        const zone = G.players.find(X => X.gy.includes(src)); if (!zone) return;
        const C = G.players[e.ctl];
        const pool = allPerms().filter(o => isCreature(o) && !protFrom(o, src) && !lgHostHas(o, 'lgAntiMagic'));
        const to = pool.length ? await lgOne(C, pool, `${src.card.name}: choose the creature it enchants next`, (a, b) => (a.owner === C.i ? 1 : 0) - (b.owner === C.i ? 1 : 0)) : null;
        pull(zone.gy, src); resetObj(src); src.owner = P.i; if (owner !== P) src.realOwner = owner.i; src.enteredTurn = G.turn;
        if (to) { src.attachedTo = to.uid; P.bf.push(src); log(`${src.card.name} moves to ${to.card.name}.`); }
        else {
            src.lgPerm = src.card; src.card = ttMakeCard(src.card, { type: 'Enchantment' }); src.lgWorm = { victim: C.i }; P.bf.push(src);
            log(`${src.card.name} stays as an enchantment and gnaws at ${C.name}.`);
        }
        fire('enters', { o: src }); sba();
    },
    lg_maggotWorm(P, e, t, src) { if (onBf(src.uid) && src.lgWorm) { damage(G.players[src.lgWorm.victim], 1, src); sba(); } },
    async lg_puppet(P, e, t, src) {
        const c = e.dead, owner = c && G.players.find(X => X.gy.includes(c)); if (!owner) return;
        pull(owner.gy, c); owner.hand.push(c); log(`${c.card.name} returns to its owner's hand (${src.card.name}).`);
        const at = G.players.find(X => X.gy.includes(src));
        if (at && await atqPay(P, '{U}{U}{U}', `Pay {U}{U}{U} to return ${src.card.name}?`, src.card, 'Pay {U}{U}{U}', 'No')) { pull(at.gy, src); at.hand.push(src); log(`${src.card.name} returns to hand.`); }
    },
    lg_abyss(P, e, t, src) {
        const x = G.curMulti && G.curMulti.cmd && G.curMulti.cmd.lg_abyss;
        if (x && onBf(x.uid) && !/\bArtifact\b/.test(x.card.type) && isCreature(x) && !protFrom(x, src)) { x.regen = 0; x.lgCantRegen = G.turn; destroy(x, 'The Abyss'); sba(); }
    },
    lg_purge(P, e) { const X = G.players[e.who]; if (X && !X.out) { X.life -= 5; log(`Psychic Purge: ${X.name} ${you(X) ? 'lose' : 'loses'} 5 life.`); sba(); } },
    lg_tombs(P, e, t, src) { if (onBf(src.uid)) { const q = 1 + P.gy.filter(c => /\bCreature\b/.test(c.card.type)).length; src.baseForever = { p: Number(src.card.power) || 0, q }; src.lgBase02 = true; sba(); } },
});
// The Wretched takes the creatures blocking it at end of combat
{
    const lec = leaEndCombat;
    leaEndCombat = function () {
        for (const u of G.attackers || []) {
            const w = onBf(u); if (!w || !Rx(w).lgWretched || lostAbilities(w)) continue;
            const blockers = (G.blocks[u] || []).map(onBf).filter(b => b && b.owner !== w.owner);
            if (blockers.length) lgPush(G.players[w.owner], w, 'lg_wretched', { list: blockers });
        }
        return lec.apply(this, arguments);
    };
    CMD.lg_wretched = (P, e, t, src) => { if (onBf(src.uid) && src.owner === P.i) e.list.filter(o => onBf(o.uid)).forEach(o => CMD.arn_steal(P, { how: 'aladdin' }, { o }, src)); };
}
Object.assign(CMD_SCORE, { lg_noRegen: () => -100, lg_equinox: () => -100, lg_sphinx: P => (P.library.length > 15 ? 1 : -100), lg_vultureFeed: () => -100, lg_dreamCoat: () => -100, lg_wonder: () => -100, lg_werewolf: () => -100, lg_slug: () => -100, lg_stalker: () => -100, lg_realm: () => -100 });
