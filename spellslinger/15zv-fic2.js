// Spellslinger Duels - engine pieces for Final Fantasy Commander round 2 (2026-12-11): Limit Break, Revival Trance, Scions & Spellcraft. Wordings: rules/fic2.js. CMD ids start with ff_.

const ffModified = o => !!o && isCreature(o) && (ffHasCounter(o) || attachmentsOf(o.uid).some(a => /\bEquipment\b/.test(a.card.type) || (Rx(a).isAura && a.owner === o.owner)));
const ffHost = src => (src.attachedTo !== null && src.attachedTo !== undefined) ? onBf(src.attachedTo) : null;
TRIG_FN.ff_oppArtifactAbility = (o, ctx) => !!ctx.P && ctx.P.i !== o.owner && !ctx.mana && !!ctx.o && /\bArtifact\b/.test(ctx.o.card.type);
TRIG_FN.ff_haveBigCreature = (o, ctx) => G.players[o.owner].bf.some(x => isCreature(x) && pow(x) >= 4);
TRIG_FN.ff_otherFromGy = (o, ctx) => !!ctx.o && ctx.o !== o && TRIG_FN.td_creatureFromGy(o, ctx);
TRIG_FN.ff_myCoinWon = (o, ctx) => !!ctx.P && ctx.P.i === o.owner;
TRIG_FN.ff_vehicleHit = (o, ctx) => !!ctx.src && ctx.src.owner === o.owner && hasType(ctx.src, 'Vehicle');
TRIG_FN.ff_someoneLost4 = (o, ctx) => G.players.some(X => X.dsLost && X.dsLost.turn === G.turn && X.dsLost.n >= 4);
TRIG_FN.ff_myBigNoncreature = (o, ctx) => !!ctx.P && ctx.P.i === o.owner && !!ctx.o && !/\bCreature\b/.test(ctx.o.card.type) && (ctx.o.card.cmc || 0) >= 3;
const ffAtkCount = P => G.attackers.map(onBf).filter(a => a && a.owner === P.i).length;
TRIG_FN.ff_attackFour = (o, ctx) => { if (!ctx.o || ctx.o.owner !== o.owner || ffAtkCount(G.players[o.owner]) < 4) return false; const k = `${G.turn}:${G.extraCombatOn ? 1 : 0}`; if (o.ffAtk4 === k) return false; o.ffAtk4 = k; return true; };
TRIG_FN.ff_attackEight = (o, ctx) => { if (!ctx.o || ctx.o.owner !== o.owner || ffAtkCount(G.players[o.owner]) < 8) return false; const k = `${G.turn}:${G.extraCombatOn ? 1 : 0}`; if (o.ffAtk8 === k) return false; o.ffAtk8 = k; return true; };
TRIG_FN.ff_oppDrawsOffTurn = (o, ctx) => { if (!ctx.P || ctx.P.i === o.owner || G.active === ctx.P.i) return false; if (o.ffTataruTurn === G.turn) return false; o.ffTataruTurn = G.turn; return true; };

(function () {
    // costs: Cid, Emet-Selch, Into the Story
    const co = costOf;
    costOf = function (P, o) {
        const c = co.apply(this, arguments);
        if (!G || !c || o._free || !o.card) return c;
        let less = 0;
        if (/\b(Equipment|Vehicle)\b/.test(o.card.type)) less += P.bf.filter(a => Rx(a).ffCid && !lostAbilities(a)).length;
        if (P.gy.includes(o)) less += 2 * P.bf.filter(a => Rx(a).ffEmetCost && !lostAbilities(a)).length;
        if (Rx(o).ffIntoStory && foes(P).some(F => F.gy.length >= 7)) less += 3;
        return less && c.generic > 0 ? { ...c, generic: Math.max(0, c.generic - less) } : c;
    };
    // static abilities
    const sb = staticBuffs;
    staticBuffs = function (o) {
        const b = sb.apply(this, arguments);
        if (!G || !o || !o.card) return b;
        const X = G.players[o.owner];
        if (isCreature(o) && X) {
            if (X.bf.some(a => a !== o && Rx(a).ffRedXIII && !lostAbilities(a)) && ffModified(o)) b.kw.push('vigilance', 'trample');
            attachmentsOf(o.uid).forEach(a => { const R = Rx(a); if (lostAbilities(a)) return;
                if (R.ffChakrams) { b.p += 2; b.q += 2; b.kw.push('lifelink'); }
                if (R.ffBlueMage) b.q += 2;
                if (R.ffNidhogg) b.kw.push('flying', 'deathtouch');
                if (R.ffScythe) { const n = (a.ctr && a.ctr.soul) || 0; b.p += n; b.q += n; }
            });
            if (o.isCommander && X.bf.some(h => isCreature(h) && h !== o && attachmentsOf(h.uid).some(a => Rx(a).ffChakrams && !lostAbilities(a)))) { b.p += 2; b.q += 2; b.kw.push('lifelink'); }
        }
        return b;
    };
    const ht = hasType;
    hasType = function (o, type) {
        if (o && o.card && G && (type === 'Wizard' || type === 'Dragon') && onBf(o.uid)) { const at = attachmentsOf(o.uid); if (type === 'Wizard' && at.some(a => (Rx(a).ffBlueMage || Rx(a).ffPlanisphere) && !lostAbilities(a))) return true; if (type === 'Dragon' && at.some(a => Rx(a).ffNidhogg && !lostAbilities(a))) return true; }
        return ht.apply(this, arguments);
    };
    const bp = basePT;
    basePT = function (o, which) {
        if (o && o.card && G && onBf(o.uid)) {
            if (isCreature(o) && attachmentsOf(o.uid).some(a => Rx(a).ffNidhogg && !lostAbilities(a))) return which === 'p' ? 4 : 2;
            const X = G.players[o.owner]; if (X && X.ffBase75 === G.turn && ffModified(o)) return which === 'p' ? 7 : 5;
        }
        return bp.apply(this, arguments);
    };
    // colors: Eye of Nidhogg makes the creature black
    function colorSync() {
        if (!G || !G.players) return;
        allPerms().forEach(o => {
            const on = isCreature(o) && attachmentsOf(o.uid).some(a => Rx(a).ffNidhogg && !lostAbilities(a));
            if (on && !o.ffOrigCard) { o.ffOrigCard = o.card; o.card = { ...o.card, colors: ['B'], ci: ['B'] }; }
            else if (!on && o.ffOrigCard) { o.card = o.ffOrigCard; delete o.ffOrigCard; }
            const nid = isCreature(o) ? attachmentsOf(o.uid).find(a => Rx(a).ffNidhogg && !lostAbilities(a)) : null;
            if (nid && !(o.goaded && o.goaded.nid === nid.uid)) o.goaded = { by: nid.owner, until: Infinity, nid: nid.uid }; else if (!nid && o.goaded && o.goaded.nid !== undefined) delete o.goaded;
        });
        // Banon: cards put into your graveyard this turn from anywhere but the battlefield
        G.players.forEach(P => { const known = P.ffGyKnown || (P.ffGyKnown = new Set(P.gy)); P.gy.forEach(c => { if (!known.has(c)) { if (c.toGyTurn !== G.turn) c.ffNonBfTurn = G.turn; } }); P.ffGyKnown = new Set(P.gy); });
    }
    const sba0 = sba; sba = function () { const r = sba0.apply(this, arguments); colorSync(); return r; };
    // sacrificing a modified creature
    const sc = sacCandidates;
    sacCandidates = function (P, src, kind) { if (kind === 'modified creature') return P.bf.filter(x => ffModified(x)); return sc.apply(this, arguments); };
    // coin flips that are won
    const fc = flipCoin;
    flipCoin = function (P) { const w = fc.apply(this, arguments); if (w && G) fire('ffCoinWon', { P }); return w; };
    // alternative casts: Banon (a creature put into your graveyard this turn from anywhere but the battlefield), Edgar (an artifact from your graveyard)
    const cao = dsAltOk;
    dsAltOk = function (P, o, mode) {
        if (!G || !o || !o.card) return false;
        if (mode === 'ffBanon') return P.gy.includes(o) && Rx(o).kind === 'creature' && o.ffNonBfTurn === G.turn && P.ffBanonTurn !== G.turn && G.active === P.i && P.bf.some(a => Rx(a).ffBanon && !lostAbilities(a));
        if (mode === 'ffEdgar') return P.gy.includes(o) && /\bArtifact\b/.test(o.card.type) && Rx(o).kind !== 'land' && P.ffEdgarTurn !== G.turn && G.active === P.i && P.bf.some(a => Rx(a).ffEdgar && !lostAbilities(a));
        return cao.apply(this, arguments);
    };
    const f = fire;
    fire = function (ev, ctx = {}) {
        if (G && ev === 'enters' && ctx.o && ctx.o.ffEnterTapped) { ctx.o.tapped = true; ctx.o.ffEnterTapped = false; }
        if (G && ev === 'attacks' && ctx.o) {
            const P = G.players[ctx.o.owner];
            // Interceptor, Shadow's Hound: attacking with legendary creatures
            if (P && /\bLegendary\b/.test(ctx.o.card.type) && isCreature(ctx.o)) { const k = `${G.turn}:${G.extraCombatOn ? 1 : 0}`; if (P.ffInterceptorKey !== k) { P.ffInterceptorKey = k; P.gy.filter(c => Rx(c).ffInterceptor).forEach(c => (G.trigQ = G.trigQ || []).push({ P, o: c, effects: [cmd('ff_interceptor')] })); } }
            // the granted triggers of Planisphere (cast / third draw) live in the cast and draw hooks below
        }
        if (G && ev === 'cast' && ctx.P && ctx.o) { if (!/\bCreature\b/.test(ctx.o.card.type)) ctx.P.bf.filter(h => isCreature(h) && attachmentsOf(h.uid).some(a => Rx(a).ffPlanisphere && !lostAbilities(a))).forEach(h => putCounters(h, 1, ctx.P)); }
        if (G && ev === 'draw' && ctx.P && ctx.n === 3) ctx.P.bf.filter(h => isCreature(h) && attachmentsOf(h.uid).some(a => Rx(a).ffPlanisphere && !lostAbilities(a))).forEach(h => putCounters(h, 1, ctx.P));
        const r = f.apply(this, arguments);
        // Emet-Selch: whenever one or more opponents lose life
        if (G && (ev === 'loseLife' || ev === 'playerDamaged') && ctx.P && !ctx.P.out) allPerms().filter(a => Rx(a).ffEmetTrig && !lostAbilities(a) && a.owner !== ctx.P.i && a.ffEmetTurn !== G.turn).forEach(a => { a.ffEmetTurn = G.turn; (G.trigQ = G.trigQ || []).push({ P: G.players[a.owner], o: a, effects: [cmd('ff_emetCast')] }); });
        return r;
    };
    // Hildibrand Manderville: the Adventure half can be cast from the graveyard
    const gco = gyCastOk;
    gyCastOk = function (P, o) { if (o && o.ffAdvUntil >= G.turn && P.gy.includes(o) && o.front && o.card === o.front.back) return true; return gco.apply(this, arguments); };
    // Sabin's blitz needs another card to discard
    const caoMain = castAsOk;
    castAsOk = function (P, o, mode) { if (mode === 'blitz' && Rx(o).blitz && Rx(o).blitz.ffDiscard && P.hand.filter(x => x !== o).length < 1) return false; return caoMain.apply(this, arguments); };
    // Furious Rise: the exiled card may be played
    const cn = canCastNow;
    canCastNow = function (P, o) { if (G && P && o && o.card && o.ffRiseBy !== undefined && P.exile.includes(o)) { if (Rx(o).kind === 'land') return false; o.playUntil = 1e9; try { return cn.apply(this, arguments); } finally { o.playUntil = undefined; } } return cn.apply(this, arguments); };
    const el = extraLandZones;
    extraLandZones = function (P) { const out = el.apply(this, arguments); P.exile.filter(c => c.ffRiseBy !== undefined && Rx(c).kind === 'land').forEach(c => { if (!out.includes(c)) out.push(c); }); return out; };
})();
function ffAltPay(P, o, mode) { if (mode === 'ffBanon') P.ffBanonTurn = G.turn; if (mode === 'ffEdgar') { P.ffEdgarTurn = G.turn; o.ffEnterTapped = true; } }
async function ffBlitzDiscard(P, o) { const pool = P.hand.filter(x => x !== o); if (!pool.length) return; const c = P.isAI || AUTOPLAY ? pool.sort((a, b) => aiKeepValue(P, a) - aiKeepValue(P, b))[0] : await pickCard(P, pool, `${o.card.name}: discard a card (blitz)`, { required: true }); if (c) { pull(P.hand, c); P.gy.push(c); c.gyTurn = G.turn; c.discardTurn = G.turn; log(`${P.name} discards ${c.card.name}.`); fire('discarded', { P, o: c }); } }

Object.assign(AI_PRE, {
    ff_cidReturn(P) { return P.gy.filter(c => /\b(Equipment|Vehicle)\b/.test(c.card.type)).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] || null; },
    ff_heideggerPump(P) { return P.bf.filter(isCreature).sort((a, b) => pow(b) - pow(a))[0] || null; },
    ff_redReturn(P) { return P.gy.filter(c => /\b(Aura|Equipment)\b/.test(c.card.type)).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] || null; },
    ff_sephiroth(P) { return P.bf.filter(isCreature).sort((a, b) => creatureValue(a) - creatureValue(b))[0] || null; },
    ff_shuriken(P, src) { const h = ffHost(src); const D = h ? G.players[h.atkTo !== undefined ? h.atkTo : G.defender] : null; return D ? D.bf.filter(x => isCreature(x) && !has(x, 'shroud') && !has(x, 'hexproof')).sort((a, b) => pow(b) - pow(a))[0] || null : null; },
    ff_unfinished(P) { const cr = P.gy.filter(c => /\bCreature\b/.test(c.card.type)).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0]; return cr ? { cr, extras: P.gy.filter(c => /\b(Aura|Equipment)\b/.test(c.card.type)).slice(0, 2) } : null; },
    ff_zack(P) { return P.bf.filter(isCreature).sort((a, b) => creatureValue(b) - creatureValue(a))[0] || null; },
    ff_scope() { return null; },
    ff_umaro(P) { const mode = Math.floor(grand() * 3); const tgt = mode === 2 ? (foes(P).flatMap(F => F.bf).filter(x => isCreature(x) && !has(x, 'shroud') && !has(x, 'hexproof')).sort((a, b) => creatureValue(b) - creatureValue(a))[0] ? { o: foes(P).flatMap(F => F.bf).filter(x => isCreature(x) && !has(x, 'shroud') && !has(x, 'hexproof')).sort((a, b) => creatureValue(b) - creatureValue(a))[0] } : { p: weakestFoe(P) }) : null; return { mode, tgt }; },
    ff_primordial(P) { return foes(P).map(F => F.gy.filter(c => /\bCreature\b/.test(c.card.type)).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] || null); },
    ff_stitch(P) { return P.gy.filter(c => /\bCreature\b/.test(c.card.type)).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] || null; },
    ff_tataru(P) { return typeof weakestFoe === 'function' ? weakestFoe(P) : foes(P)[0]; },
    ff_cane(P, src) { const h = ffHost(src); const D = h ? G.players[h.atkTo !== undefined ? h.atkTo : G.defender] : null; return D ? D.gy.filter(c => ['instant', 'sorcery'].includes(Rx(c).kind)).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] || null : null; },
    ff_emetCast(P) { return P.gy.filter(c => (Rx(c).kind === 'instant' || Rx(c).kind === 'sorcery') && Rx(c).support !== 'none').sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] || null; }
});
Object.assign(PRE_CMD, {
    async ff_cidReturn(P, src) { const pool = P.gy.filter(c => /\b(Equipment|Vehicle)\b/.test(c.card.type)); return pool.length ? await pickCard(P, pool, `${src.card.name}: return target Equipment or Vehicle card from your graveyard`) : null; },
    async ff_heideggerPump(P, src) { const pool = P.bf.filter(isCreature); return pool.length ? await pickCard(P, pool, `${src.card.name}: target creature you control gets +X/+0`, { required: true }) : null; },
    async ff_redReturn(P, src) { const pool = P.gy.filter(c => /\b(Aura|Equipment)\b/.test(c.card.type)); return pool.length ? await pickCard(P, pool, `${src.card.name}: return target Aura or Equipment card from your graveyard`) : null; },
    async ff_sephiroth(P, src) { const pool = allPerms().filter(isCreature).filter(c => !has(c, 'shroud') && !(has(c, 'hexproof') && c.owner !== P.i)); return pool.length ? await pickCard(P, pool, `${src.card.name}: you may put a cell counter on target creature`, { optional: true }) : null; },
    async ff_shuriken(P, src) { const h = ffHost(src); const D = h ? G.players[h.atkTo !== undefined ? h.atkTo : G.defender] : null; const pool = D ? D.bf.filter(x => isCreature(x) && !has(x, 'shroud') && !has(x, 'hexproof')) : []; return pool.length ? await pickCard(P, pool, `${src.card.name}: tap target creature defending player controls`, { required: true }) : null; },
    async ff_unfinished(P, src) { const crs = P.gy.filter(c => /\bCreature\b/.test(c.card.type)); if (!crs.length) return null; const cr = await pickCard(P, crs, `${src.card.name}: return target creature card from your graveyard`, { required: true }); const extras = [], pool = P.gy.filter(c => /\b(Aura|Equipment)\b/.test(c.card.type)); for (let k = 0; k < 2; k++) { const left = pool.filter(c => !extras.includes(c)); if (!left.length) break; const c = await pickCard(P, left, `${src.card.name}: up to two target Aura and/or Equipment cards (${k + 1})`, { optional: true }); if (!c) break; extras.push(c); } return { cr, extras }; },
    async ff_zack(P, src) { const pool = P.bf.filter(x => x !== src && isCreature(x)); return pool.length ? await pickCard(P, pool, `${src.card.name}: target creature you control`, { required: true }) : null; },
    async ff_umaro(P, src) { const mode = Math.floor(grand() * 3); log(`${src.card.name} chooses mode ${mode + 1} at random.`); if (mode !== 2) return { mode, tgt: null }; const opts = [], labels = []; allPerms().filter(x => (isCreature(x) || isPlaneswalker(x)) && !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i)).forEach(x => { opts.push({ o: x }); labels.push(`${x.card.name} (${G.players[x.owner].name})`); }); G.players.filter(X => !X.out).forEach(X => { opts.push({ p: X }); labels.push(`Player: ${X.name}`); }); const w = await pickWord(P, `${src.card.name}: 5 damage to any target`, labels); return { mode, tgt: opts[Math.max(0, labels.indexOf(w))] }; },
    async ff_primordial(P, src) { const out = []; for (const F of foes(P)) { const pool = F.gy.filter(c => /\bCreature\b/.test(c.card.type)); out.push(pool.length ? await pickCard(P, pool, `${src.card.name}: you may put up to one target creature card from ${F.name}'s graveyard onto the battlefield`, { optional: true }) : null); } return out; },
    async ff_stitch(P, src) { const pool = P.gy.filter(c => /\bCreature\b/.test(c.card.type)); return pool.length ? await pickCard(P, pool, `${src.card.name}: return target creature card from your graveyard`, { required: true }) : null; },
    async ff_tataru(P, src) { return await chooseFoeTarget(P, `${src.card.name}: target opponent`); },
    async ff_cane(P, src) { const h = ffHost(src); const D = h ? G.players[h.atkTo !== undefined ? h.atkTo : G.defender] : null; const pool = D ? D.gy.filter(c => ['instant', 'sorcery'].includes(Rx(c).kind)) : []; return pool.length ? await pickCard(P, pool, `${src.card.name}: you may exile up to one target instant or sorcery card from defending player's graveyard`, { optional: true }) : null; },
    async ff_emetCast(P, src) { const pool = P.gy.filter(c => (Rx(c).kind === 'instant' || Rx(c).kind === 'sorcery')); return pool.length ? await pickCard(P, pool, `${src.card.name}: you may cast target instant or sorcery card from your graveyard`, { optional: true }) : null; }
});
Object.assign(CMD_SCORE, { ff_meteor: () => 12, ff_unfinished: () => 10, ff_legions: () => 12, ff_stitch: () => 8, ff_zack: () => 0, ff_cidReturn: () => 2, ff_scytheSouls: () => 0 });
const ffToken = (P, name, type, p, q, text, colors, extra) => { const card = { id: `token-${uidSeq}`, name, fullName: `${name} token`, cost: '', cmc: 0, type, text: text || '', power: String(p), toughness: String(q), colors: colors || [], ci: colors || [], img: null, imgS: null, legal: {} }; const o = makeObj(card, P.i, { token: true, ...(extra || {}) }); P.bf.push(o); G.lastMade = o; fire('enters', { o }); return o; };
Object.assign(CMD, {
    ff_cidReturn(P, e, t, src) { const pre = slPre('ff_cidReturn'); const c = pre ? pre.v : AI_PRE.ff_cidReturn(P); if (c && P.gy.includes(c)) { pull(P.gy, c); P.hand.push(c); log(`${c.card.name} returns to ${P.name}'s hand.`); } },
    ff_heideggerPump(P, e, t, src) { const pre = slPre('ff_heideggerPump'); const x = pre ? pre.v : AI_PRE.ff_heideggerPump(P); if (x && onBf(x.uid)) { const n = P.bf.filter(c => isCreature(c) && hasType(c, 'Soldier')).length; x.tp += n; log(`${x.card.name} gets +${n}/+0 until end of turn.`); } },
    async ff_heideggerSoldiers(P, e, t, src) { const mine = P.bf.filter(isCreature).length; const n = foes(P).filter(F => F.bf.filter(isCreature).length > mine).length; if (n > 0) await applyEffect(P, { t: 'token', n, p: 1, q: 1, name: 'white Soldier', kw: [] }, null, src); },
    ff_avalancheHit(P, e, t, src) { const F = G.ctxRaw && G.ctxRaw.P; if (F && !F.out) { damage(F, 1, src); sba(); } },
    async ff_meteor(P, e, t, src) {
        allPerms().filter(isCreature).forEach(c => damage(c, 7, src)); sba();
        if (src.castFromExile) for (const F of foes(P)) { const pool = F.bf.filter(x => /\b(Artifact|Land)\b/.test(x.card.type)); if (!pool.length) continue; const c = P.isAI || AUTOPLAY ? pool.sort((a, b) => permValue(b) - permValue(a))[0] : await pickCard(P, pool, `${src.card.name}: choose an artifact or land ${F.name} controls`, { required: true }); if (c && !has(c, 'indestructible')) destroy(c, src.card.name); }
        sba();
    },
    ff_redReturn(P, e, t, src) { const pre = slPre('ff_redReturn'); const c = pre ? pre.v : AI_PRE.ff_redReturn(P); if (c && P.gy.includes(c)) { pull(P.gy, c); P.hand.push(c); log(`${c.card.name} returns to ${P.name}'s hand.`); } },
    ff_sephiroth(P, e, t, src) { const pre = slPre('ff_sephiroth'); const x = pre ? pre.v : AI_PRE.ff_sephiroth(P); if (x && onBf(x.uid)) addNamedCounter(x, 'cell', 1); P.ffBase75 = G.turn; log('Each modified creature has base power and toughness 7/5 until end of turn.'); },
    ff_sephirothReturn(P, e, t, src) { if (!P.gy.includes(src)) return; reanimateFrom(P, P, src); if (onBf(src.uid)) src.tapped = true; },
    ff_shuriken(P, e, t, src) { const pre = slPre('ff_shuriken'); const x = pre ? pre.v : AI_PRE.ff_shuriken(P, src); const h = ffHost(src); if (!x || !onBf(x.uid) || !h) return; x.tapped = true; fire('tapped', { o: x }); log(`${x.card.name} becomes tapped.`); const d = pow(x) - pow(h); if (d > 0) putCounters(h, d, P); },
    ff_unfinished(P, e, t, src) {
        const pre = slPre('ff_unfinished'); const c = pre ? pre.v : AI_PRE.ff_unfinished(P); if (!c || !c.cr || !P.gy.includes(c.cr)) return;
        reanimateFrom(P, P, c.cr);
        (c.extras || []).filter(a => a && P.gy.includes(a)).forEach(a => { pull(P.gy, a); resetObj(a); a.enteredTurn = G.turn; P.bf.push(a); if (onBf(c.cr.uid)) a.attachedTo = c.cr.uid; log(`${a.card.name} returns to the battlefield attached to ${c.cr.card.name}.`); fire('enters', { o: a }); });
        sba();
    },
    ff_zack(P, e, t, src) {
        const pre = slPre('ff_zack'); const x = pre ? pre.v : AI_PRE.ff_zack(P); if (!x || !onBf(x.uid)) return;
        x.tkw.push('indestructible'); const sn = src.ffLastSnap || {};
        if (sn.plus) putCounters(x, sn.plus, P); Object.keys(sn.named || {}).forEach(k => addNamedCounter(x, k, sn.named[k]));
        (sn.equip || []).forEach(u => { const q = onBf(u); if (q && q.attachedTo === null || (q && q.attachedTo === undefined)) { q.attachedTo = x.uid; log(`${q.card.name} becomes attached to ${x.card.name}.`); } });
        log(`${x.card.name} gains indestructible until end of turn.`);
    },
    ff_furiousRise(P, e, t, src) {
        const c = P.library.pop(); if (!c) return;
        if (src.ffRiseCard) { delete src.ffRiseCard.ffRiseBy; }
        c.ffRiseBy = src.uid; src.ffRiseCard = c; P.exile.push(c); log(`${P.name} exiles ${c.card.name}; ${you(P) ? 'you' : 'they'} may play it.`);
    },
    async ff_scope(P, e, t, src) { const top = P.library[P.library.length - 1]; if (!top || !/\bLand\b/.test(top.card.type)) return; log(`${P.name} ${you(P) ? 'look' : 'looks'} at the top card: ${top.card.name}.`); const yes = P.isAI || AUTOPLAY ? true : await askYes(P, `${src.card.name}: put ${top.card.name} onto the battlefield tapped?`, { card: top.card }); if (!yes) return; P.library.pop(); resetObj(top); top.tapped = true; top.enteredTurn = G.turn; P.bf.push(top); fire('landfall', { o: top }); },
    ff_celes(P, e, t, src) { P.bf.filter(isCreature).forEach(c => putCounters(c, 1, P)); },
    async ff_interceptor(P, e, t, src) {
        if (!P.gy.includes(src)) return;
        if (!(await mayPay(P, '{2}{B}', `${src.card.name}: pay {2}{B} to return it tapped and attacking?`, src))) return;
        reanimateFrom(P, P, src); if (onBf(src.uid)) { src.tapped = true; src.atkTo = G.defender; G.attackers.push(src.uid); log(`${src.card.name} enters tapped and attacking.`); }
    },
    async ff_umaro(P, e, t, src) {
        const pre = slPre('ff_umaro'); const c = pre ? pre.v : AI_PRE.ff_umaro(P); if (!c) return;
        if (c.mode === 0) { P.bf.filter(x => x !== src && isCreature(x)).forEach(x => { x.tp += 3; x.tkw.push('trample'); }); log('Other creatures you control get +3/+0 and gain trample until end of turn.'); }
        else if (c.mode === 1) { const n = P.hand.length; P.hand.splice(0).forEach(x => { P.gy.push(x); x.gyTurn = G.turn; x.discardTurn = G.turn; fire('discarded', { P, o: x }); }); log(`${P.name} discards their hand (${n}).`); drawCards(P, 4); }
        else if (c.tgt) { if (c.tgt.o && onBf(c.tgt.o.uid)) damage(c.tgt.o, 5, src); else if (c.tgt.p && !c.tgt.p.out) damage(c.tgt.p, 5, src); sba(); }
    },
    async ff_banonLoot(P, e, t, src) { if (!P.hand.length) return; if (await mayPay(P, '{1}', `${src.card.name}: pay {1} and discard a card to draw a card?`, src)) { const c = P.isAI || AUTOPLAY ? P.hand.slice().sort((a, b) => aiKeepValue(P, a) - aiKeepValue(P, b))[0] : await pickCard(P, P.hand, `${src.card.name}: discard a card`, { required: true }); if (c) { pull(P.hand, c); P.gy.push(c); c.gyTurn = G.turn; c.discardTurn = G.turn; fire('discarded', { P, o: c }); drawCards(P, 1); } } },
    ff_blackjack(P, e, t, src) { const o = ffToken(P, 'The Blackjack', 'Token Legendary Artifact — Vehicle', 3, 3, 'Flying\nCrew 2', []); tokenMade(P); log(`${P.name} creates The Blackjack.`); },
    ff_setzerFlip(P, e, t, src) { flipCoin(P); },
    ff_setzerTreasure(P, e, t, src) { for (let k = 0; k < 2; k++) { const o = makeArtifactToken(P, 'treasure'); if (o) o.tapped = true; } log(`${P.name} creates two tapped Treasure tokens.`); },
    ff_primordial(P, e, t, src) { const pre = slPre('ff_primordial'); const list = (pre ? pre.v : AI_PRE.ff_primordial(P)) || []; list.filter(Boolean).forEach(c => { const X = G.players.find(z => z.gy.includes(c)); if (X) reanimateFrom(P, X, c); }); sba(); },
    ff_legions(P, e, t, src) { const x = t && t.o; if (!x || !onBf(x.uid)) return; const F = G.players[x.owner]; const name = x.card.name; leaveBattlefield(x, 'exile'); F.bf.filter(y => y.token && y.card.name === name).slice().forEach(y => leaveBattlefield(y, 'exile')); log(`${x.card.name} and tokens with the same name are exiled.`); },
    ff_stitch(P, e, t, src) { const pre = slPre('ff_stitch'); const c = pre ? pre.v : AI_PRE.ff_stitch(P); if (!c || !P.gy.includes(c)) return; if (P.gy.length >= 7) reanimateFrom(P, P, c); else { pull(P.gy, c); P.hand.push(c); log(`${c.card.name} returns to ${P.name}'s hand.`); } },
    ff_yshtola(P, e, t, src) { foes(P).forEach(F => damage(F, 2, src)); gainLifeFor(P, 2); sba(); },
    ff_champions(P, e, t, src) { G.attackers.map(onBf).filter(a => a && a.owner === P.i).forEach(a => { a.tp += 4; a.tq += 4; }); log('Attacking creatures get +4/+4 until end of turn.'); },
    async ff_tataru(P, e, t, src) { drawCards(P, 1); const pre = slPre('ff_tataru'); const F = pre ? pre.v : AI_PRE.ff_tataru(P); if (!F || F.out) return; const yes = F.isAI || AUTOPLAY ? true : await askYes(F, `${src.card.name}: draw a card?`, { card: src.card }); if (yes) drawCards(F, 1); },
    ff_tataruTreasure(P, e, t, src) { const o = makeArtifactToken(P, 'treasure'); if (o) o.tapped = true; log(`${P.name} creates a tapped Treasure token.`); },
    async ff_cane(P, e, t, src) {
        const pre = slPre('ff_cane'); const c = pre ? pre.v : AI_PRE.ff_cane(P, src); if (!c) return; const X = G.players.find(z => z.gy.includes(c)); if (!X) return;
        pull(X.gy, c); X.exile.push(c); log(`${c.card.name} is exiled.`);
        const copy = { ...c, uid: undefined }; const o = makeObj({ ...c.card, id: `${c.card.id}-copy${uidSeq}` }, P.i, { token: false }); o.ceases = true; o.ffCaneCopy = true; P.exile.push(o);
        if (await mayPay(P, '{3}', `${src.card.name}: cast a copy of ${c.card.name} by paying {3}?`, src, true)) { o.freeCast = true; o.playUntil = G.turn; try { await castSpell(P, o); } catch (er) { } }
        if (P.exile.includes(o)) pull(P.exile, o);
    },
    ff_scytheSouls(P, e, t, src) { const n = G.players.filter(X => X.dsLost && X.dsLost.turn === G.turn && X.dsLost.n > 0).length; if (n > 0 && onBf(src.uid)) addNamedCounter(src, 'soul', n); },
    async ff_emetCast(P, e, t, src) { const pre = slPre('ff_emetCast'); const c = pre ? pre.v : AI_PRE.ff_emetCast(P); if (!c || !P.gy.includes(c)) return; c.tdExileAfter = true; const ok = await castPaying(P, c); if (!ok) c.tdExileAfter = false; },
    ff_hildibrand(P, e, t, src) { const X = G.players[src.owner]; if (!X.gy.includes(src) || !src.front || src.front.layout !== 'adventure') return; src.ffAdvUntil = nextTurnOf(X); log(`${src.card.name} may be cast from the graveyard as an Adventure until the end of ${you(X) ? 'your' : 'their'} next turn.`); }
});
