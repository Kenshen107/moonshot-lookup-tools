// Spellslinger Duels - Innistrad: Crimson Vow Commander decks (VOC), 2026-12-26. CMD ids start with vc_. Rules pack: rules/voc1.js. Test: tests/suites/voc1.js.
// Uses helpers from 15zz-otc1.js (otcHuman, otcTokCard, otcMakeTok), 15zz-ltc1.js (ltPre), 15x-casting.js (PRE_CMD, slPre, slLegal), 15g-votes.js (voteOrder, voteCount).
const vcSpiritTok = (P, colors = ['W'], text = 'Flying') => otcMakeTok(P, otcTokCard('Spirit', 'Token Creature \u2014 Spirit', 1, 1, colors, text));
const vcLands = X => X.bf.filter(x => /\bLand\b/.test(x.card.type)).length;
const vcIsCreatureCard = c => /\bCreature\b/.test(c.card.type);
const vcHasMana = o => !!Rx(o).mana || (Rx(o).acts || []).some(a => (a.effects || []).some(e => e.t === 'addMana')) || /\bAdd (\{|one |an |that |X )/.test(o.card.text || '') || (o.token && /\bTreasure\b/.test(o.card.type));
COUNT_EXTRA.push([/^vc_otherCreatures$/, () => o => allPerms().filter(x => isCreature(x) && x !== o).length]);
Object.assign(TRIG_FN, {
    vc_nontokSpiritDies: (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && !ctx.o.token && hasType(ctx.o, 'Spirit'),
    vc_nontokSpiritHit: (o, ctx) => !!ctx.src && ctx.src.owner === o.owner && !ctx.src.token && hasType(ctx.src, 'Spirit'),
    vc_oppTapped: (o, ctx) => !!ctx.o && ctx.o.owner !== o.owner && isCreature(ctx.o),
    vc_otherSpiritAttacks: (o, ctx) => (ctx.list || []).some(x => x !== o && x.owner === o.owner && hasType(x, 'Spirit')),
    vc_selfLeaves: (o, ctx) => ctx.o === o,
    vc_creatureSpellOppTurn: (o, ctx) => !!ctx.P && ctx.P.i === o.owner && G.active !== o.owner && !!ctx.o && /\bCreature\b/.test(ctx.o.card.type),
    vc_selfOrSpiritEnters: (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && (ctx.o === o || (isCreature(ctx.o) && hasType(ctx.o, 'Spirit'))),
    vc_selfOrVampireEnters: (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && (ctx.o === o || (isCreature(ctx.o) && hasType(ctx.o, 'Vampire'))),
    vc_spiritArcaneCast: (o, ctx) => !!ctx.P && ctx.P.i === o.owner && !!ctx.o && /\b(Spirit|Arcane)\b/.test(ctx.o.card.type),
    vc_myCreatureDies: (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && isCreature(ctx.o),
    vc_myNontokenDies: (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && !ctx.o.token && isCreature(ctx.o),
    vc_nontokVampireDies: (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && !ctx.o.token && hasType(ctx.o, 'Vampire'),
    vc_selfAttacks: (o, ctx) => (ctx.list || []).includes(o),
    vc_echoEnters: (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && !ctx.o.token && isCreature(ctx.o) && !!o.chosenType && hasType(ctx.o, o.chosenType)
});
// ---------- madness granted by Falkenrath Gorger, and a life payment on the madness cost (Shadowgrange Archfiend) ----------
const vcGorgerOn = X => !!X && X.bf.some(x => Rx(x).vcGorger && !lostAbilities(x));
function vcMad(c) { const X = G && G.players[c.owner]; if (X && vcGorgerOn(X) && /\bVampire\b/.test(c.card.type) && /\bCreature\b/.test(c.card.type)) return parseCost(c.card.cost || ''); return null; }
{
    const cp = canPay;
    canPay = function (P, o) { if (o && o.castAs === 'madness' && Rx(o).vcMadLife && P.life < Rx(o).vcMadLife) return false; return cp.apply(this, arguments); };
    const pa = payAddCost;
    payAddCost = async function (P, o) { const r = await pa.apply(this, arguments); if (r !== false && o && o.castAs === 'madness' && Rx(o).vcMadLife) { P.life -= Rx(o).vcMadLife; log(`${P.name} ${you(P) ? 'pay' : 'pays'} ${Rx(o).vcMadLife} life (madness).`); } return r; };
}
// ---------- trackers: from the battlefield to a graveyard this turn, Dovin's loyalty, creatures tapped but not to attack ----------
{
    const lb = leaveBattlefield;
    leaveBattlefield = function (o, zone) { const r = lb.apply(this, arguments); if (G && o && !o.token && zone === 'gy') o.vcBfTurn = G.turn; return r; };
    const f0 = fire;
    fire = function (ev, ctx) {
        if (G && ev === 'hitPlayer' && ctx && ctx.src && G.vcDovinTurn === G.turn) G.players.forEach(X => X.bf.filter(d => d.owner === ctx.src.owner && d.vcDovin === G.turn).forEach(d => { d.ctr.loyalty = (d.ctr.loyalty || 0) + 1; log(`${d.card.name} gets a loyalty counter (${ctx.src.card.name} dealt combat damage to a player).`); }));
        return f0.apply(this, arguments);
    };
    const sb = sba;
    sba = function () {
        const r = sb.apply(this, arguments);
        if (G && G.players && permsBy('vcTW', x => !!Rx(x).vcTapWatch && !lostAbilities(x)).length) {
            allPerms().filter(isCreature).forEach(c => {
                if (c.vcWas === undefined) { c.vcWas = !!c.tapped; return; }
                if (c.tapped && !c.vcWas && !G.vcDeclaring) fire('vcTapped', { o: c });
                c.vcWas = !!c.tapped;
            });
        }
        return r;
    };
    const da = declareAttackers;
    declareAttackers = function (P, list) {
        G.vcDeclaring = true;
        const done = () => { G.vcDeclaring = false; allPerms().filter(isCreature).forEach(c => { c.vcWas = !!c.tapped; }); };
        let r; try { r = da.apply(this, arguments); } catch (er) { done(); throw er; }
        if (r && typeof r.then === 'function') return r.then(v => { done(); return v; }, er => { done(); throw er; });
        done(); return r;
    };
    // Drogskol Reinforcements: noncombat damage to your Spirits is prevented
    const dm = damage;
    damage = function (target, n, src) {
        if (G && target && target.card && !G.inCombatDamage && isCreature(target) && hasType(target, 'Spirit') && permsBy('vcSS', x => !!Rx(x).vcSpiritShield && !lostAbilities(x)).some(x => x.owner === target.owner)) { log(`Damage to ${target.card.name} is prevented (Drogskol Reinforcements).`); return; }
        return dm.apply(this, arguments);
    };
    // Spells that choose three creature cards in your graveyard need three
    const cc = canCastNow;
    canCastNow = function (P, o) { if (o && Rx(o).vcNeed3 && P.gy.filter(vcIsCreatureCard).length < 3) return false; return cc.apply(this, arguments); };
    // Arterial Alchemy: your Blood tokens are Equipment with equip {2} and "equipped creature gets +2/+0"
    const bloodMine = o => !!o && o.token && /\bBlood\b/.test(o.card.type) && !!G && permsBy('vcBE', x => !!Rx(x).vcBloodEquip && !lostAbilities(x)).some(x => x.owner === o.owner);
    const ht = hasType;
    hasType = function (o, t) { if (t === 'Equipment' && o && o.token && bloodMine(o)) return true; return ht.apply(this, arguments); };
    let bloodAct = null;
    const ao = actsOf;
    actsOf = function (o) {
        const out = ao.apply(this, arguments);
        if (G && o && o.token && /\bBlood\b/.test(o.card.type) && onBf(o.uid) && bloodMine(o)) {
            if (!bloodAct) { bloodAct = parseActivated('{2}: Draw a card.', { acts: [] }); bloodAct.effects = [cmd('vc_bloodEquip', { target: 'perm', filter: 'creature', mine: true, good: true })]; bloodAct.text = 'Equip {2}'; bloodAct.sorcery = true; }
            return [...out, bloodAct];
        }
        if (G && o && Rx(o).vcImpostor && onBf(o.uid) && o.vcExiledWith && o.vcExiledWith.length) {
            const extra = o.vcExiledWith.filter(c => c && c.card && G.players.some(X => X.exile.includes(c))).flatMap(c => Rx(c).acts || []);
            return [...out, ...extra];
        }
        return out;
    };
    const mo = manaOf;
    manaOf = function (o) {
        const base = mo.apply(this, arguments);
        if (!base && G && o && o.vcExiledWith && Rx(o).vcImpostor && !lostAbilities(o)) { const c = o.vcExiledWith.find(x => G.players.some(X => X.exile.includes(x)) && Rx(x).mana); if (c) return Rx(c).mana; }
        return base;
    };
    const sbf = staticBuffs;
    staticBuffs = function (o) {
        const b = sbf.apply(this, arguments);
        if (G && o && o.card && isCreature(o)) { const att = attachmentsOf(o.uid).filter(a => a.token && /\bBlood\b/.test(a.card.type) && bloodMine(a)); if (att.length) b.p += 2 * att.length; }
        return b;
    };
}
// ---------- the commands ----------
const vcAsk = async (P, msg, card) => (otcHuman(P) ? await askYes(P, msg, { card: card && card.card ? card.card : card }) : true);
Object.assign(PRE_CMD, {
    // Sinister Waltz: three creature cards in your graveyard are chosen as it is cast
    async vc_waltz(P, src) {
        const pool = gsT(P.gy).filter(vcIsCreatureCard); if (pool.length < 3) return false;
        const out = [];
        for (let k = 0; k < 3; k++) { const c = await pickCard(P, pool.filter(x => !out.includes(x)), `${src.card.name}: choose creature card ${k + 1} of 3 in your graveyard`, { required: true }); if (!c) return false; out.push(c); }
        return out;
    },
    // Sudden Salvation: up to three permanent cards put into a graveyard from the battlefield this turn
    async vc_salvation(P, src) {
        const out = [];
        for (let k = 0; k < 3; k++) {
            const pool = G.players.flatMap(X => gsT(X.gy)).filter(c => c.vcBfTurn === G.turn && !/\b(Instant|Sorcery)\b/.test(c.card.type) && !out.includes(c));
            if (!pool.length) break;
            const c = await pickCard(P, pool, `${src.card.name}: choose permanent card ${k + 1} of up to 3 (none to stop)`, {}); if (!c) break; out.push(c);
        }
        return out;
    },
    // Midnight Arsonist: up to X artifacts without mana abilities, chosen as the trigger goes on the stack
    async vc_arsonist(P, src) {
        const X = P.bf.filter(x => isCreature(x) && hasType(x, 'Vampire')).length, out = [];
        for (let k = 0; k < X; k++) {
            const pool = allPerms().filter(c => /\bArtifact\b/.test(c.card.type) && !vcHasMana(c) && slLegal(P, c) && !out.includes(c));
            if (!pool.length) break;
            const c = await pickCard(P, pool, `${src.card.name}: choose artifact ${k + 1} of up to ${X} (none to stop)`, {}); if (!c) break; out.push(c);
        }
        return out;
    },
    // Avacyn's Judgment: the targets and how the damage is divided are chosen as it is cast
    async vc_judgment(P, src) {
        const total = src.castAs === 'madness' ? Math.max(0, src.xVal | 0) : 2; if (total <= 0) return { total: 0, targets: [], amts: [] };
        const out = [];
        for (let k = 0; k < total; k++) {
            const opts = [...allPerms().filter(c => (isCreature(c) || Rx(c).kind === 'planeswalker') && slLegal(P, c) && !out.includes(c)).map(c => ({ o: c, label: `${c.card.name} (${G.players[c.owner].name})` })), ...G.players.filter(X => !X.out && !out.some(r => r.p === X)).map(X => ({ p: X, label: `${X.name}` }))];
            if (!opts.length) break;
            const i = await askMode(P, `${src.card.name}: choose target ${k + 1} of up to ${total}`, [...opts.map(r => r.label), 'Done choosing']);
            if (i < 0 || i >= opts.length) { if (!out.length) { k--; if (opts.length === 0) break; continue; } break; }
            out.push(opts[i].o ? { o: opts[i].o } : { p: opts[i].p });
        }
        if (!out.length) return false;
        const amts = await splitDamage(P, total, out, 'Damage');
        return { total, targets: out, amts };
    }
});
Object.assign(AI_PRE, {
    vc_waltz: (P, src) => { const pool = gsT(P.gy).filter(vcIsCreatureCard).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0)); return pool.length >= 3 ? pool.slice(0, 3) : false; },
    vc_salvation: (P, src) => G.players.flatMap(X => gsT(X.gy)).filter(c => c.vcBfTurn === G.turn && !/\b(Instant|Sorcery)\b/.test(c.card.type)).sort((a, b) => ((b.owner === P.i ? 1 : -1) * (b.card.cmc || 0)) - ((a.owner === P.i ? 1 : -1) * (a.card.cmc || 0))).filter(c => c.owner === P.i || true).slice(0, 3).filter(c => c.owner === P.i),
    vc_arsonist: (P, src) => { const X = P.bf.filter(x => isCreature(x) && hasType(x, 'Vampire')).length; return allPerms().filter(c => /\bArtifact\b/.test(c.card.type) && !vcHasMana(c) && c.owner !== P.i && slLegal(P, c)).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0)).slice(0, X); },
    vc_judgment: (P, src) => {
        const total = src.castAs === 'madness' ? Math.max(0, src.xVal | 0) : 2; if (total <= 0) return { total: 0, targets: [], amts: [] };
        const kill = allPerms().filter(c => isCreature(c) && c.owner !== P.i && slLegal(P, c) && tou(c) - c.dmg <= total).sort((a, b) => creatureValue(b) - creatureValue(a))[0];
        if (kill && tou(kill) - kill.dmg <= total) return { total, targets: [{ o: kill }], amts: [total] };
        const F = foes(P).sort((a, b) => a.life - b.life)[0]; return F ? { total, targets: [{ p: F }], amts: [total] } : false;
    }
});
Object.assign(CMD, {
    vc_spirit(P) { vcSpiritTok(P); },
    vc_dovin(P, e, t, src) { src.vcDovin = G.turn; G.vcDovinTurn = G.turn; log(`${src.card.name}: until end of turn, creatures you control that deal combat damage to a player put a loyalty counter on it.`); },
    vc_counter(P, e, t, src) { if (onBf(src.uid)) putCounters(src, 1, src); },
    async vc_circleDraw(P, e, t, src) { if (!(await vcAsk(P, `${src.card.name}: draw a card?`, src))) return; drawCards(P, 1); },
    vc_melee(P, e, t, src) {
        const list = ((G.ctxRaw && G.ctxRaw.list) || G.attackers.map(onBf).filter(Boolean)).filter(x => x.owner === P.i);
        const n = new Set(list.map(x => (x.atkTo !== undefined ? x.atkTo : (G.defender !== undefined && G.defender !== null ? G.defender : opp(P).i)))).size;
        const spirits = list.filter(x => x !== src && hasType(x, 'Spirit')); if (n <= 0 || !spirits.length) return;
        spirits.forEach(x => { x.tp += n; x.tq += n; });
        log(`Other Spirits you control get +${n}/+${n} (melee, ${src.card.name}).`);
    },
    vc_priest(P) { const n = foes(P).filter(F => vcLands(F) > vcLands(P)).length; for (let k = 0; k < n; k++) vcSpiritTok(P); },
    async vc_arcanist(P, e, t, src) {
        const sp = P.bf.filter(x => isCreature(x) && hasType(x, 'Spirit')).length;
        const pool = G.players.flatMap(X => X.gy).filter(c => /\b(Instant|Sorcery)\b/.test(c.card.type) && (c.card.cmc || 0) <= sp && Rx(c).support !== 'none');
        if (!pool.length) return;
        let c;
        if (otcHuman(P)) { c = await pickCard(P, pool, `${src.card.name}: cast an instant or sorcery with mana value ${sp} or less from a graveyard for free? (none to skip)`, {}); }
        else c = pool.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
        if (!c) return;
        c.exileAfter = true;
        const ok = await castFreeFrom(P, c);
        if (!ok) c.exileAfter = false;
    },
    async vc_boreas(P, e, t, src) {
        const cand = foes(P).filter(F => vcLands(F) > vcLands(P)); if (!cand.length) return;
        let F = cand.sort((a, b) => vcLands(b) - vcLands(a))[0];
        if (cand.length > 1 && otcHuman(P)) { const i = await askMode(P, `${src.card.name}: choose an opponent who controls more lands`, cand.map(x => `${x.name} (${vcLands(x)} lands)`)); if (i >= 0 && cand[i]) F = cand[i]; }
        const diff = vcLands(F) - vcLands(P);
        const found = []; for (let k = 0; k < diff; k++) { const c = P.library.find(x => /\bPlains\b/.test(x.card.type) && !found.includes(x)); if (!c) break; found.push(c); }
        found.forEach(c => pull(P.library, c));
        if (found.length) log(`${P.name} ${you(P) ? 'reveal' : 'reveals'} ${found.map(c => c.card.name).join(', ')}.`);
        let first = found[0];
        if (found.length > 1 && otcHuman(P)) { const c = await pickCard(P, found, `${src.card.name}: choose the Plains that enters the battlefield tapped`, { required: true }); if (c) first = c; }
        found.forEach(c => { if (c === first) putOntoBattlefield(P, c, true); else { P.hand.push(c); } });
        P.library = shuffle(P.library); log(`${P.name} ${you(P) ? 'shuffle' : 'shuffles'} their library.`);
    },
    vc_hexSpirit(P, e, t) { if (t && t.o && onBf(t.o.uid)) { t.o.tkw.push('hexproof'); log(`${t.o.card.name} gains hexproof until end of turn.`); } },
    vc_tapOne(P, e, t) { if (t && t.o && onBf(t.o.uid)) { t.o.tapped = true; log(`${t.o.card.name} is tapped.`); } },
    vc_bounceSpirit(P, e, t) { if (t && t.o && onBf(t.o.uid)) leaveBattlefield(t.o, 'hand'); },
    async vc_squire(P, e, t, src) {
        const pool = P.gy.filter(c => /\b(Artifact|Creature|Enchantment)\b/.test(c.card.type)); if (!pool.length) return;
        const votes = new Map(pool.map(c => [c, 0]));
        for (const X of voteOrder(P)) {
            for (let k = 0; k < voteCount(X); k++) {
                let pick;
                if (otcHuman(X)) { const i = await askMode(X, `${src.card.name}: vote for a card in ${P.name}'s graveyard`, pool.map(c => c.card.name)); pick = pool[i >= 0 ? i : 0]; }
                else if (X === P || (X.trust && X.trust[P.i] >= 1)) pick = pool.slice().sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
                else pick = pool.slice().sort((a, b) => (a.card.cmc || 0) - (b.card.cmc || 0))[0];
                votes.set(pick, votes.get(pick) + 1); log(`${X.name} votes for ${pick.card.name}.`);
            }
        }
        const best = Math.max(...votes.values());
        [...votes].filter(([, n]) => n === best).forEach(([c]) => { if (P.gy.includes(c)) { pull(P.gy, c); P.hand.push(c); log(`${c.card.name} returns to ${P.name}'s hand.`); } });
    },
    vc_imitation(P, e, t, src) {
        let any = false;
        voteOrder(P).forEach(X => {
            const top = X.library[X.library.length - 1]; if (!top) return;
            log(`${X.name} reveals ${top.card.name}.`);
            if (!vcIsCreatureCard(top)) return;
            any = true;
            const ty = top.card.type || '';
            const card = { ...top.card, type: ty.includes('\u2014') ? `${ty} Spirit` : `${ty} \u2014 Spirit`, text: `${top.card.text || ''}${top.card.text ? '\n' : ''}Flying` };
            tokenCopyOf(P, card, { p: 1, q: 1 });
        });
        if (!any) { src.frToHand = true; log(`${src.card.name} returns to its owner's hand.`); }
    },
    async vc_kirtar(P, e, t, src) {
        const thr = P.gy.length >= 7;
        await resolveEffects(P, [{ t: 'wipe', how: 'destroy', what: 'creatures' }], null, src);
        if (thr) { vcSpiritTok(P); vcSpiritTok(P); }
    },
    async vc_flood(P, e, t, src) {
        const all = allPerms().filter(o => !/\bLand\b/.test(o.card.type));
        const mineN = all.filter(o => o.owner === P.i && !o.token).length;
        all.forEach(o => { if (onBf(o.uid)) leaveBattlefield(o, 'hand'); });
        log('All nonland permanents are returned to their owners\' hands.');
        if (mineN >= 4) {
            const pool = P.hand.filter(c => !/\b(Instant|Sorcery)\b/.test(c.card.type));
            if (!pool.length) return;
            let c;
            if (otcHuman(P)) c = await pickCard(P, pool, `${src.card.name}: put a permanent card from your hand onto the battlefield? (none to skip)`, {});
            else c = pool.slice().sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
            if (c) { pull(P.hand, c); putOntoBattlefield(P, c, false); }
        }
    },
    vc_salvation(P, e, t, src) {
        const pre = ltPre('vc_salvation'); const chosen = (Array.isArray(pre) ? pre : []).filter(c => G.players.some(X => gsT(X.gy).includes(c)));
        const owners = new Set();
        chosen.forEach(c => { const X = G.players[c.owner]; pull(X.gy, c); putOntoBattlefield(X, c, true); if (X !== P) owners.add(X.i); });
        if (owners.size) drawCards(P, owners.size);
    },
    vc_bunrei(P, e, t, src) {
        if (!onBf(src.uid)) return;
        log(`${src.card.name} is sacrificed.`); fire('sacrificed', { o: src }); dieOrLeave(src, 'gy');
        for (let k = 0; k < 4; k++) otcMakeTok(P, otcTokCard('Spirit', 'Token Creature \u2014 Spirit', 1, 1, [], ''));
    },
    // ----- Vampires -----
    vc_strefanEnd(P, e, t, src) { const n = G.players.filter(X => !X.out && X.dsLost && X.dsLost.turn === G.turn && X.dsLost.n > 0).length; for (let k = 0; k < n; k++) makeArtifactToken(P, 'blood'); },
    async vc_strefanAtk(P, e, t, src) {
        const blood = P.bf.filter(x => x.token && /\bBlood\b/.test(x.card.type)); if (blood.length < 2) return;
        const vamps = P.hand.filter(c => /\bVampire\b/.test(c.card.type)); if (!vamps.length) return;
        if (!(await vcAsk(P, `${src.card.name}: sacrifice two Blood tokens to put a Vampire card from your hand onto the battlefield tapped and attacking?`, src))) return;
        const c = otcHuman(P) ? await pickCard(P, vamps, `${src.card.name}: choose a Vampire card from your hand`, { required: true }) : vamps.slice().sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0];
        if (!c) return;
        blood.slice(0, 2).forEach(b => { fire('sacrificed', { o: b }); dieOrLeave(b, 'gy'); });
        pull(P.hand, c); putOntoBattlefield(P, c, true); c.tapped = true; putAttacking(c, src); c.tkw.push('indestructible');
        log(`${c.card.name} enters tapped and attacking and gains indestructible until end of turn.`);
    },
    async vc_archfiend(P, e, t, src) {
        let best = 0;
        for (const F of foes(P)) {
            const cs = F.bf.filter(isCreature); if (!cs.length) continue;
            const mx = Math.max(...cs.map(pow)), pool = cs.filter(c => pow(c) === mx);
            const pwr = mx;
            const c = pool.length > 1 && otcHuman(F) ? await pickCard(F, pool, `${src.card.name}: sacrifice a creature with the greatest power`, { required: true }) : pool.sort((a, b) => creatureValue(a) - creatureValue(b))[0];
            if (!c) continue;
            best = Math.max(best, pwr); log(`${F.name} sacrifices ${c.card.name}.`); fire('sacrificed', { o: c }); dieOrLeave(c, 'gy');
        }
        if (best > 0) gainLifeFor(P, best);
    },
    async vc_arsonist(P, e, t, src) {
        const pre = ltPre('vc_arsonist'); const list = (Array.isArray(pre) ? pre : []).filter(c => onBf(c.uid) && /\bArtifact\b/.test(c.card.type) && !vcHasMana(c));
        list.forEach(c => { if (onBf(c.uid)) destroy(c, src.card.name); });
    },
    async vc_impostor(P, e, t, src) {
        if (!t || !t.o || !onBf(t.o.uid)) return;
        const x = t.o; const wasTok = x.token;
        leaveBattlefield(x, 'exile');
        if (!wasTok && !x.token && G.players.some(X => X.exile.includes(x)) && /\bCreature\b/.test(x.card.type)) (src.vcExiledWith = src.vcExiledWith || []).push(x);
        if (onBf(src.uid)) putCounters(src, 1, src);
    },
    async vc_ravager(P, e, t, src) { hsDiscardHand(P); drawCards(P, 3); },
    vc_honorGuard(P, e, t, src) { const A = G.players[G.active]; if (!A || A.out) return; if ([...A.bf, ...A.command].some(c => c.isCommander && A.bf.includes(c))) return; log(`${src.card.name} deals 4 damage to ${A.name}.`); damage(A, 4, src); },
    vc_harvester(P, e, t, src) { if (!t || !t.o || !onBf(t.o.uid)) return; const n = 2 * P.bf.filter(x => x.token && /\bBlood\b/.test(x.card.type)).length; t.o.tp -= n; t.o.tq -= n; log(`${t.o.card.name} gets -${n}/-${n} until end of turn.`); },
    async vc_grandeur(P, e, t, src) {
        for (const X of voteOrder(P)) {
            const n = Math.max(0, ...[...X.command, ...X.bf].filter(c => c.isCommander && c.owner === X.i).map(c => c.card.cmc || 0));
            const go = otcHuman(X) ? await askYes(X, `${src.card.name}: discard your hand and draw ${n} cards?`, { card: src.card }) : (X.hand.length < n);
            if (go) { hsDiscardHand(X); drawCards(X, n); }
        }
    },
    vc_waltz(P, e, t, src) {
        const pre = ltPre('vc_waltz'); const ch = (Array.isArray(pre) ? pre : []).filter(c => gsT(P.gy).includes(c)); if (!ch.length) return;
        const order = shuffle(ch.slice());
        const back = order.pop();
        order.forEach(c => { pull(P.gy, c); putOntoBattlefield(P, c, false); });
        if (back) { pull(P.gy, back); P.library.unshift(back); log(`${back.card.name} is put on the bottom of ${P.name}'s library.`); }
    },
    vc_judgment(P, e, t, src) {
        const pre = ltPre('vc_judgment'); if (!pre || !pre.targets) return;
        pre.targets.forEach((r, i) => { const a = pre.amts[i] || 0; if (a <= 0) return; if (r.o) { if (onBf(r.o.uid)) { damage(r.o, a, src); log(`${src.card.name} deals ${a} damage to ${r.o.card.name}.`); } } else if (r.p && !r.p.out) { damage(r.p, a, src); log(`${src.card.name} deals ${a} damage to ${r.p.name}.`); } });
        sba();
    },
    vc_mobBig(P, e, t, src) { vcMob(P, o => pow(o) >= 4, 'power 4 or greater'); },
    vc_mobSmall(P, e, t, src) { vcMob(P, o => pow(o) <= 3, 'power 3 or less'); },
    async vc_urge(P, e, t, src) {
        if (t && t.o && onBf(t.o.uid)) { t.o.tp -= 3; t.o.tq -= 3; log(`${t.o.card.name} gets -3/-3 until end of turn.`); }
        const pool = P.bf.filter(x => isCreature(x) && !x.tapped && hasType(x, 'Vampire')); if (!pool.length) return;
        let tap;
        if (otcHuman(P)) { tap = []; for (;;) { const rest = pool.filter(x => !tap.includes(x) && !x.tapped); if (!rest.length) break; const c = await pickCard(P, rest, `${src.card.name}: tap an untapped Vampire for a +1/+1 counter (none to stop)`, {}); if (!c) break; tap.push(c); } }
        else tap = G.phase === 'main2' || G.phase === 'end' ? pool : pool.filter(x => x.sick);
        tap.forEach(c => { c.tapped = true; putCounters(c, 1, src); });
        if (tap.length) log(`${tap.length} Vampire${tap.length === 1 ? '' : 's'} tapped; each gets a +1/+1 counter.`);
    },
    vc_bloodPerOpp(P) { const n = foes(P).length; for (let k = 0; k < n; k++) makeArtifactToken(P, 'blood'); },
    vc_bloodEquip(P, e, t, src) { if (!t || !t.o || !onBf(t.o.uid)) return; src.attachedTo = t.o.uid; permVer++; log(`${src.card.name} is attached to ${t.o.card.name}.`); },
    vc_echo(P, e, t, src) {
        const c = G.ctxObj; if (!c || !onBf(c.uid)) return;
        const tok = tokenCopyOf(P, c.card); tok.tkw.push('haste'); tok.sick = false; tok.exileAtEnd = G.turn;
        log(`${tok.card.name}'s copy gains haste and is exiled at the beginning of the next end step.`);
    }
});
function vcMob(P, pred, label) {
    const list = allPerms().filter(o => isCreature(o) && o.owner !== P.i && pred(o) && !has(o, 'shroud') && !(has(o, 'hexproof') && o.owner !== P.i));
    const mine = allPerms().filter(o => isCreature(o) && o.owner === P.i && pred(o));
    list.forEach(o => cbControl(o, P, { untap: true, haste: true }));
    mine.forEach(o => { o.tapped = false; if (!o.tkw.includes('haste')) o.tkw.push('haste'); });
    log(`${P.name} gains control of all creatures with ${label} until end of turn; they untap and gain haste.`);
}
Object.assign(CMD_SCORE, { vc_spirit: () => 3, vc_imitation: () => 5, vc_kirtar: P => (P.gy.length >= 7 ? 8 : 4), vc_flood: () => 0, vc_urge: () => 5, vc_judgment: () => 5, vc_waltz: P => (gsT(P.gy).filter(vcIsCreatureCard).length >= 3 ? 7 : 0), vc_salvation: () => 3, vc_mobBig: () => 6, vc_mobSmall: () => 4, vc_grandeur: P => (P.hand.length <= 2 ? 4 : 0) });
