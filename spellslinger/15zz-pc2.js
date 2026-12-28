// Spellslinger Duels - engine pieces for Commander precon plan Round 2 (2026-12-16). Wordings: rules/pc2.js. CMD ids start with p2_.
// Decks: Call the Spirits (C15), Primal Genesis (C19), Urza's Iron Alliance (BRC). Helpers come from 15zz-pc0.js and 15zz-pc1.js.

const p2IsArt = o => /\bArtifact\b/.test(o.card.type);
const p2Died = () => (G.p2Died && G.p2Died.turn === G.turn ? G.p2Died : (G.p2Died = { turn: G.turn, by: {} }));

// ---- Trigger filters ----
TRIG_FN.p2_nonblackEnters = (o, ctx) => !!ctx.o && ctx.o !== o && isCreature(ctx.o) && !(ctx.o.card.colors || []).includes('B');
TRIG_FN.p2_myPermByOpp = (o, ctx) => !!ctx.o && ctx.o.owner === o.owner;
TRIG_FN.p2_oppAttacksTapped = (o, ctx) => !!ctx.list && o.tapped && ctx.list.some(x => x.owner !== o.owner);
TRIG_FN.p2_myArtAny = (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && p2IsArt(ctx.o);
TRIG_FN.p2_selfTapped = (o, ctx) => ctx.o === o;
TRIG_FN.p2_myArtCreatureDies = (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && p2IsArt(ctx.o) && /\bCreature\b/.test(ctx.o.card.type);

// ---- Watchers: Thief of Blood (as it enters), Karmic Justice (destroyed by an opponent), Fresh Meat (creatures that died) ----
{
    const f = fire;
    fire = function (ev, ctx = {}) {
        try {
            if (G && !G.over && ev === 'enters' && ctx.o && ctx.o.card && Rx(ctx.o).p2Thief && !lostAbilities(ctx.o)) {
                // As it enters: remove all counters from all permanents; it enters with that many +1/+1 counters
                let total = 0;
                allPerms().filter(x => x !== ctx.o).forEach(x => { const n = Math.abs(x.counters || 0) + Object.values(x.ctr || {}).reduce((a, v) => a + Math.max(0, v), 0); if (n > 0) { total += n; x.counters = 0; x.ctr = {}; } });
                if (total > 0) { ctx.o.counters = (ctx.o.counters || 0) + total; log(`${ctx.o.card.name}: ${total} counter${total === 1 ? '' : 's'} removed from all permanents; it enters with ${total} +1/+1 counter${total === 1 ? '' : 's'}.`); }
            }
            if (G && ev === 'dies' && ctx.o) { const d = p2Died(); d.by[ctx.o.owner] = (d.by[ctx.o.owner] || 0) + 1; if (ctx.o.p2BelliBy !== undefined && ctx.o.p2BelliTurn === G.turn && ctx.o.p2BelliSrc) (G.trigQ = G.trigQ || []).push({ P: G.players[ctx.o.p2BelliBy], o: ctx.o.p2BelliSrc, effects: [{ t: 'populate' }] }); }
        } catch (err) { /* never let a watcher stop the game */ }
        return f.apply(this, arguments);
    };
    const de = destroy;
    destroy = function (o, why) {
        const was = !!(G && o && o.uid !== undefined && onBf(o.uid)), cr = was && isCreature(o);
        const r = de.apply(this, arguments);
        if (G && was && !cr && !onBf(o.uid) && why && typeof why === 'object' && why.owner !== undefined && why.owner !== o.owner) fire('p2destroyedByOpp', { o, by: why.owner, src: why });
        return r;
    };
}

// ---- Statics ----
{
    const cc = cmdCantAttack;
    cmdCantAttack = function (o) { if (G && o && o.owner !== undefined && hasType(o, 'Sculpture') && G.players[o.owner].bf.some(a => Rx(a).p2Artisan && !lostAbilities(a))) return true; return cc.apply(this, arguments); };
    const cb = canBlock;
    canBlock = function (b, atk) {
        if (G && b && hasType(b, 'Sculpture') && G.players[b.owner].bf.some(a => Rx(a).p2Artisan && !lostAbilities(a))) return false; // Doomed Artisan
        if (G && b && atk && atk.p2Prot === G.turn && b.owner !== atk.owner) return false; // Cliffside Rescuer: protection from your opponents
        return cb.apply(this, arguments);
    };
    const bp = basePT;
    basePT = function (o, which) {
        if (G && o) {
            if (o.p2Sculpt) return G.players[o.owner].bf.filter(x => hasType(x, 'Sculpture')).length;
            if (o.p2Exp) return G.players[o.owner].exp || 0;
        }
        return bp.apply(this, arguments);
    };
    const pf = protFrom;
    protFrom = function (o, src) { if (G && o && src && src.card && o.p2Prot === G.turn && src.owner !== undefined && src.owner !== o.owner) return true; return pf.apply(this, arguments); };
    const dm = damage;
    damage = function (target, n, src) {
        if (G && n > 0 && G.noPrevent !== G.turn && target && target.uid !== undefined && target.card && Rx(target).p2Sanwell && (G.attackers || []).some(u => { const a = onBf(u); return a && a.owner === target.owner && isCreature(a) && p2IsArt(a); })) { log(`${n} damage to ${target.card.name} is prevented.`); return; }
        return dm.apply(this, arguments);
    };
    // Indomitable Archangel: artifacts you control have shroud as long as you control three or more artifacts
    const hov = svHasOv;
    svHasOv = function (o, k) {
        if (k === 'shroud' && G && o && o.card && o.owner !== undefined && p2IsArt(o)) { const P = G.players[o.owner]; if (P && P.bf.some(a => Rx(a).p2Indomitable && !lostAbilities(a)) && P.bf.filter(p2IsArt).length >= 3) return true; }
        return hov.apply(this, arguments);
    };
    // Aura of Silence; River of Tears
    const co = costOf;
    costOf = function (P, o) {
        let c = co.apply(this, arguments);
        if (G && P && o && o.card && /\b(?:Artifact|Enchantment)\b/.test(o.card.type)) { const k = allPerms().filter(a => a.owner !== P.i && Rx(a).p2AuraTax && !lostAbilities(a)).length; if (k) c = { ...c, generic: (c.generic || 0) + 2 * k }; }
        return c;
    };
    const mo = manaOf;
    manaOf = function (o) { const m = mo.apply(this, arguments); if (m && m.p2River && G) { const P = G.players[o.owner]; return { ...m, colors: [P.landsPlayed > 0 ? 'B' : 'U'] }; } return m; };
    // Wire Surgeons: artifact creature cards in your graveyard have encore, its cost equal to their mana cost
    const ao = actsOf;
    actsOf = function (o) {
        const out = ao.apply(this, arguments);
        if (G && o && o.card && /\bArtifact\b/.test(o.card.type) && /\bCreature\b/.test(o.card.type)) {
            const P = G.players.find(X => X.gy.includes(o));
            if (P && P.bf.some(a => Rx(a).p2WireSurgeons && !lostAbilities(a)) && !out.some(a => a.gy && /^Encore/.test(a.text || ''))) return [...out, { cost: { mana: parseCost(o.card.cost || ''), tap: false, exileSelfGy: true }, effects: [{ t: 'encore' }], text: `Encore ${o.card.cost || ''}`, sorcery: true, gy: true }];
        }
        return out;
    };
}

// ---- Costs that need a choice: Hexavus' "remove a counter from another creature you control", Tawnos' two tokens and an exiled card ----
{
    const others = (P, o) => P.bf.filter(x => x !== o && isCreature(x) && (x.counters > 0 || Object.values(x.ctr || {}).some(v => v > 0) || x.counters < 0));
    const tokens2 = (P, o) => P.bf.filter(x => x.token && p2IsArt(x) && x !== o);
    const ca = canActivate;
    canActivate = function (P, o, a) {
        if (a && a.cost && !o.p2Paying) {
            if (a.cost.p2RemoveOther && !others(P, o).length) return false;
            if (a.cost.p2TawnosCost && (tokens2(P, o).length < 2 || !P.gy.some(c => /\b(?:Artifact|Creature)\b/.test(c.card.type)))) return false;
        }
        return ca.apply(this, arguments);
    };
    const ac = activate;
    activate = async function (P, o, a, ...rest) {
        if (!(a && a.cost && (a.cost.p2RemoveOther || a.cost.p2TawnosCost)) || o.p2Paying) return ac.apply(this, arguments);
        if (!canActivate(P, o, a)) return false;
        const undo = [];
        if (a.cost.p2RemoveOther) {
            const x = await pickOwn(P, others(P, o), `${o.card.name}: remove a counter from another creature you control`, { rank: (p, q) => (q.counters || 0) - (p.counters || 0) });
            if (!x) return false;
            let kind = null;
            if (x.counters > 0) { x.counters--; kind = 'plus'; } else if (x.counters < 0) { x.counters++; kind = 'minus'; } else { kind = Object.keys(x.ctr).find(k => x.ctr[k] > 0); x.ctr[kind]--; }
            log(`${P.name} ${you(P) ? 'remove' : 'removes'} a counter from ${x.card.name}.`);
            undo.push(() => { if (kind === 'plus') x.counters++; else if (kind === 'minus') x.counters--; else x.ctr[kind]++; });
        }
        if (a.cost.p2TawnosCost) {
            const ts = [];
            for (let k = 0; k < 2; k++) { const t = await pickOwn(P, tokens2(P, o).filter(x => !ts.includes(x)), `${o.card.name}: sacrifice an artifact token (${k + 1} of 2)`, { rank: (p, q) => permValue(p) - permValue(q) }); if (!t) { undo.forEach(u => u()); return false; } ts.push(t); }
            const card = await pickOwn(P, P.gy.filter(c => /\b(?:Artifact|Creature)\b/.test(c.card.type)), `${o.card.name}: exile an artifact or creature card from your graveyard`, { rank: (p, q) => (q.card.cmc || 0) - (p.card.cmc || 0) });
            if (!card) { undo.forEach(u => u()); return false; }
            ts.forEach(t => { fire('sacrificed', { o: t }); dieOrLeave(t, 'gy'); });
            pull(P.gy, card); P.exile.push(card); o.p2Reborn = card;
            log(`${P.name} ${you(P) ? 'sacrifice' : 'sacrifices'} ${ts.map(t => t.card.name).join(' and ')} and ${you(P) ? 'exile' : 'exiles'} ${card.card.name} from ${you(P) ? 'your' : 'their'} graveyard.`);
            undo.push(() => { if (P.exile.includes(card)) { pull(P.exile, card); P.gy.push(card); } });
        }
        o.p2Paying = true; let ok = false;
        try { ok = await ac.call(this, P, o, a, ...rest); } finally { o.p2Paying = false; }
        if (!ok) undo.forEach(u => u());
        return ok;
    };
}

// ---- Multi-target choices ----
FR_MULTI.p2mirage = {
    title: 'copy a creature you don\'t control (up to two)', max: () => 2,
    pool: P => allPerms().filter(c => c.owner !== P.i && frLegalCreature(P, c)),
    ai: (P, pool) => pool.slice().sort((a, b) => creatureValue(b) - creatureValue(a)).slice(0, 2)
};

// ---- The CMD effects ----
Object.assign(CMD, {
    // Treasury Thrull
    p2_thrull(P, e, t, src) { const pre = slPre('p2_thrull'); const c = pre ? pre.v : null; if (!c || !gsT(P.gy).includes(c)) return; pull(P.gy, c); P.hand.push(c); log(`${c.card.name} returns to ${you(P) ? 'your' : `${P.name}'s`} hand.`); },
    // Crystal Chimes
    p2_chimes(P, e, t, src) { const cs = P.gy.filter(c => /\bEnchantment\b/.test(c.card.type)); cs.forEach(c => { pull(P.gy, c); P.hand.push(c); }); log(`${P.name} ${you(P) ? 'return' : 'returns'} ${cs.length} enchantment card${cs.length === 1 ? '' : 's'} to ${you(P) ? 'your' : 'their'} hand.`); },
    // Grave Peril
    p2_gravePeril(P, e, t, src) {
        const c = G.ctxRaw && G.ctxRaw.o;
        if (!onBf(src.uid)) return;
        fire('sacrificed', { o: src }); dieOrLeave(src, 'gy'); log(`${src.card.name} is sacrificed.`);
        if (c && onBf(c.uid)) destroy(c, src);
    },
    // Karmic Justice: destroy target permanent that opponent controls (chosen as the trigger went on the stack)
    p2_karmic(P, e, t, src) { const pre = slPre('p2_karmic'); const x = pre ? pre.v : null; if (x && onBf(x.uid)) destroy(x, src); },
    // Necromancer's Covenant
    async p2_covenant(P, e, t, src) {
        const pre = slPre('p2_covenant'); const X = pre && pre.v ? pre.v : P;
        const cs = X.gy.filter(c => /\bCreature\b/.test(c.card.type)); cs.forEach(c => { pull(X.gy, c); X.exile.push(c); });
        log(`${cs.length} creature card${cs.length === 1 ? '' : 's'} exiled from ${X === P ? 'your' : `${X.name}'s`} graveyard.`);
        if (cs.length) await applyEffect(P, { t: 'token', n: cs.length, p: 2, q: 2, name: 'black Zombie', kw: [] }, null, src);
    },
    // Daxos the Returned
    p2_experience(P) { P.exp = (P.exp || 0) + 1; log(`${P.name} ${you(P) ? 'get' : 'gets'} an experience counter (${P.exp}).`); },
    async p2_daxosSpirit(P, e, t, src) { await applyEffect(P, { t: 'token', n: 1, p: 0, q: 0, name: 'white and black Spirit', enchantment: true, kw: [], text: '' }, null, src); const tk = G.lastMade; if (tk) tk.p2Exp = true; },
    // Doomed Artisan
    async p2_sculpture(P, e, t, src) { await applyEffect(P, { t: 'token', n: 1, p: 0, q: 0, name: 'colorless Sculpture', artifact: true, kw: [], text: '' }, null, src); const tk = G.lastMade; if (tk) tk.p2Sculpt = true; },
    // Tectonic Hellion: each player who controls the most lands sacrifices two lands of their choice
    async p2_hellion(P, e, t, src) {
        const lands = X => X.bf.filter(p0IsLand);
        const live = G.players.filter(X => !X.out); const max = Math.max(...live.map(X => lands(X).length));
        for (const X of live.filter(X => lands(X).length === max)) for (let k = 0; k < 2; k++) {
            const pool = lands(X); if (!pool.length) break;
            const f = await chooseFrom(X, pool, `${src.card.name}: choose a land to sacrifice (${k + 1} of 2)`, false); if (!f) break;
            log(`${X.name} ${you(X) ? 'sacrifice' : 'sacrifices'} ${f.card.name}.`); fire('sacrificed', { o: f }); dieOrLeave(f, 'gy');
        }
    },
    // Selesnya Eulogist
    async p2_eulogist(P, e, t, src) {
        const pre = slPre('p2_eulogist'); const c = pre ? pre.v : null;
        if (c) { const X = G.players.find(y => gsT(y.gy).includes(c)); if (X) { pull(X.gy, c); X.exile.push(c); log(`${c.card.name} is exiled from a graveyard.`); } }
        await applyChoiceEffect(P, { t: 'populate' }, src, null);
    },
    // Tahngarth, First Mate: the attacking opponent gains control of it until end of combat and it attacks a player you choose
    async p2_tahngarth(P, e, t, src) {
        const list = G.ctxRaw && G.ctxRaw.list; if (!list || !list.length || !onBf(src.uid) || !src.tapped) return;
        const A = G.players[list[0].owner]; if (!A || A === P || A.out) return;
        const targets = [...new Set(list.map(x => p1AtkTo(x)).filter(i => i !== undefined && i !== null))].map(i => G.players[i]).filter(X => X && !X.out);
        if (!targets.length) return;
        if (p0Human(P) && !(await askYes(P, `${src.card.name}: have ${A.name} gain control of it until end of combat, attacking a player you choose?`, { card: src.card }))) return;
        if (!p0Human(P) && !targets.some(X => X !== P)) return;
        const pick = targets.length > 1 && p0Human(P) ? (await frPickPlayer(P, `${src.card.name}: choose the player it attacks`, targets)) || targets[0] : (targets.find(X => X !== P) || targets[0]);
        if (!giveControl(src, A)) return;
        src.atkTo = pick.i; if (!G.attackers.includes(src.uid)) G.attackers.push(src.uid);
        log(`${src.card.name} is attacking ${pick.name}.`);
        (G.eocQ = G.eocQ || []).push(() => { if (onBf(src.uid) && src.owner !== P.i) giveControl(src, P); });
    },
    // Flamerush Rider: a token copy of another attacking creature, tapped and attacking; exiled at end of combat
    async p2_flamerush(P, e, t, src) {
        const x = t && t.o; if (!x || !onBf(x.uid) || x === src) return;
        const tok = tokenCopyOf(P, x.card, { tapped: true });
        tok.atkTo = p1AtkTo(x); if (!G.attackers.includes(tok.uid)) G.attackers.push(tok.uid);
        (G.eocQ = G.eocQ || []).push(() => { if (onBf(tok.uid)) { log(`${tok.card.name} is exiled (end of combat).`); leaveBattlefield(tok, 'exile'); } });
    },
    // Cliffside Rescuer: the permanent gains protection from each of your opponents until end of turn
    p2_rescuer(P, e, t, src) {
        const x = t && t.o; if (!x || !onBf(x.uid)) return;
        x.p2Prot = G.turn;
        attachmentsOf(x.uid).filter(a => a.owner !== x.owner).forEach(a => { a.attachedTo = null; log(`${a.card.name} is no longer attached to ${x.card.name}.`); });
        log(`${x.card.name} gains protection from each of ${you(P) ? 'your' : `${P.name}'s`} opponents until end of turn.`);
    },
    // Ghired's Belligerence: whenever a creature dealt damage this way dies this turn, populate
    p2_belligerence(P, e, t, src) {
        const spell = src;
        (G.lastTargets || []).forEach(tt => { const x = tt && tt.o; if (x && isCreature(x) && x.dmg > 0) { x.p2BelliBy = P.i; x.p2BelliTurn = G.turn; x.p2BelliSrc = spell; } });
    },
    // Full Flowering
    async p2_flowering(P, e, t, src) { const X = G.curX || 0; for (let k = 0; k < X && !G.over; k++) await applyChoiceEffect(P, { t: 'populate' }, src, null); },
    // Hate Mirage
    p2_mirage(P, e, t, src) {
        const m = G.curMulti || { list: [] };
        const made = (m.list || []).filter(x => onBf(x.uid) && isCreature(x) && slLegal(P, x)).map(x => { const tk = tokenCopyOf(P, x.card); tk.tkw.push('haste'); tk.sick = false; return tk; });
        if (made.length) atEndStep(async () => { made.forEach(tk => { if (onBf(tk.uid)) leaveBattlefield(tk, 'exile'); }); }, `${src.card.name}: the tokens are exiled.`);
    },
    // Fresh Meat
    async p2_freshMeat(P, e, t, src) { const n = (p2Died().by[P.i]) || 0; if (n > 0) await applyEffect(P, { t: 'token', n, p: 3, q: 3, name: 'green Beast', kw: [] }, null, src); },
    // Marionette Master
    p2_marionette(P, e, t, src) {
        const pre = slPre('p2_marionette'); const V = pre && pre.v ? pre.v : foes(P)[0]; if (!V || V.out) return;
        const n = Math.max(0, pow(src)); V.life -= n; V.lostTurn = G.turn; fire('loseLife', { P: V, n }); log(`${V.name} ${you(V) ? 'lose' : 'loses'} ${n} life (${src.card.name}).`);
    },
    // Chrome Courier
    async p2_courier(P, e, t, src) {
        const two = P.library.splice(Math.max(0, P.library.length - 2)).reverse(); if (!two.length) return;
        log(`${P.name} ${you(P) ? 'reveal' : 'reveals'} ${two.map(c => c.card.name).join(' and ')}.`);
        const pick = two.length === 1 ? two[0] : await pickOwn(P, two, `${src.card.name}: put one of them into your hand (the other goes to your graveyard)`, { rank: (a, b) => (p2IsArt(b) ? 1 : 0) - (p2IsArt(a) ? 1 : 0) || aiKeepValue(P, b) - aiKeepValue(P, a) });
        two.forEach(c => { if (c === pick) P.hand.push(c); else P.gy.push(c); });
        if (pick && p2IsArt(pick)) gainLifeFor(P, 3);
    },
    // Tawnos, Solemn Survivor
    async p2_tawnosCopy(P, e, t, src) {
        const pre = slPre('p2_tawnosCopy'); const x = pre ? pre.v : null;
        if (x && onBf(x.uid)) tokenCopyOf(P, x.card);
        const m = P.library.splice(Math.max(0, P.library.length - 2)).reverse(); P.gy.push(...m); log(`${P.name} ${you(P) ? 'mill' : 'mills'} ${m.length}.`);
    },
    p2_tawnosReborn(P, e, t, src) { const c = src.p2Reborn; if (!c) return; const card = { ...c.card, type: /\bArtifact\b/.test(c.card.type) ? c.card.type : `Artifact ${c.card.type}` }; tokenCopyOf(P, card); log(`${src.card.name}: a token copy of ${c.card.name}, an artifact in addition to its other types.`); },
    // Sanwell: exile the top six; you may cast a Vehicle or artifact creature spell from among them; the rest to the bottom in a random order
    async p2_sanwell(P, e, t, src) {
        const six = P.library.splice(Math.max(0, P.library.length - 6)).reverse(); if (!six.length) return;
        log(`${P.name} ${you(P) ? 'exile' : 'exiles'} ${six.map(c => c.card.name).join(', ')}.`);
        const pool = six.filter(c => (/\bVehicle\b/.test(c.card.type) || (p2IsArt(c) && /\bCreature\b/.test(c.card.type))) && !/\bLand\b/.test(c.card.type));
        six.forEach(c => P.exile.push(c)); six.forEach(c => { c.playUntil = G.turn; });
        const pick = pool.length ? await pickOwn(P, pool, `${src.card.name}: cast a Vehicle or artifact creature spell from among them`, { optional: true, rank: (a, b) => (b.card.cmc || 0) - (a.card.cmc || 0) }) : null;
        if (pick && canPay(P, pick)) { try { await castSpell(P, pick); } catch (er) { /* it stays exiled and goes to the bottom */ } }
        six.filter(c => P.exile.includes(c)).forEach(c => pull(P.exile, c));
        shuffle(six.filter(c => !P.bf.includes(c) && !G.stack.some(i => i.o === c) && !P.gy.includes(c) && !P.hand.includes(c))).forEach(c => { delete c.playUntil; P.library.unshift(c); });
    },
    // Hexavus
    p2_hexFly(P, e, t, src) { const x = t && t.o; if (!x || !onBf(x.uid)) return; x.ctr.flying = (x.ctr.flying || 0) + 1; log(`${x.card.name} gets a flying counter.`); },
    p2_hexGrow(P, e, t, src) { if (!onBf(src.uid)) return; putCounters(src, 1, src); log(`${src.card.name} gets a +1/+1 counter.`); },
    // Kayla's Music Box
    p2_boxExile(P, e, t, src) { const c = P.library.pop(); if (!c) return; c.p2Box = src.uid; c.faceDown = true; P.exile.push(c); log(`${P.name} ${you(P) ? 'look' : 'looks'} at the top card of ${you(P) ? 'your' : 'their'} library and ${you(P) ? 'exile' : 'exiles'} it face down.`); },
    p2_boxPlay(P, e, t, src) { const cs = P.exile.filter(c => c.p2Box === src.uid); cs.forEach(c => { c.playUntil = G.turn; }); log(`${P.name} may play the ${cs.length} card${cs.length === 1 ? '' : 's'} exiled with ${src.card.name} this turn.`); },
    // March of Progress, overloaded
    p2_marchAll(P, e, t, src) { P.bf.filter(c => isCreature(c) && p2IsArt(c)).forEach(c => tokenCopyOf(P, c.card)); }
});

// ---- Choices made as the ability goes on the stack ----
Object.assign(PRE_CMD, {
    async p2_thrull(P, src) {
        const pool = gsT(P.gy).filter(c => /\b(?:Artifact|Creature|Enchantment)\b/.test(c.card.type)); if (!pool.length) return false;
        const c = await pickCard(P, pool, `${src.card.name}: you may return a target artifact, creature, or enchantment card from your graveyard to your hand`, { optional: true });
        return c || false;
    },
    async p2_karmic(P, src) {
        const by = G.p1Raw && G.p1Raw.by; const V = by !== undefined ? G.players[by] : null; if (!V || V.out) return false;
        const pool = V.bf.filter(x => slLegal(P, x)); if (!pool.length) return false;
        const c = await pickCard(P, pool, `${src.card.name}: you may destroy target permanent ${V.name} controls`, { optional: true });
        return c || false;
    },
    async p2_covenant(P, src) { const ps = G.players.filter(X => !X.out); return ps.length <= 1 ? ps[0] : (await frPickPlayer(P, `${src.card.name}: choose target player (exile the creature cards from their graveyard)`, ps)) || P; },
    async p2_eulogist(P, src) { const pool = G.players.flatMap(X => gsT(X.gy).filter(c => /\bCreature\b/.test(c.card.type))); if (!pool.length) return false; return await pickCard(P, pool, `${src.card.name}: choose a target creature card in a graveyard`, { required: true }); },
    async p2_marionette(P, src) { const fs = foes(P); return fs.length <= 1 ? fs[0] : (await frPickPlayer(P, `${src.card.name}: choose target opponent`, fs)) || fs[0]; },
    async p2_tawnosCopy(P, src) { const pool = P.bf.filter(x => x.token && p2IsArt(x)); if (!pool.length) return null; return (await pickCard(P, pool, `${src.card.name}: choose up to one target artifact token you control`, { optional: true })) || null; }
});
Object.assign(AI_PRE, {
    p2_thrull: P => gsT(P.gy).filter(c => /\b(?:Artifact|Creature|Enchantment)\b/.test(c.card.type)).sort((a, b) => aiKeepValue(P, b) - aiKeepValue(P, a))[0] || null,
    p2_karmic: P => { const by = G.p1Raw && G.p1Raw.by; const V = by !== undefined ? G.players[by] : null; return V ? V.bf.filter(x => slLegal(P, x)).sort((a, b) => permValue(b) - permValue(a))[0] || null : null; },
    p2_covenant: P => { const ps = G.players.filter(X => !X.out); return ps.slice().sort((a, b) => b.gy.filter(c => /\bCreature\b/.test(c.card.type)).length - a.gy.filter(c => /\bCreature\b/.test(c.card.type)).length || (a === P ? 1 : 0) - (b === P ? 1 : 0))[0] || P; },
    p2_eulogist: P => G.players.flatMap(X => gsT(X.gy).filter(c => /\bCreature\b/.test(c.card.type))).sort((a, b) => (a.owner === P.i ? 1 : 0) - (b.owner === P.i ? 1 : 0) || (b.card.cmc || 0) - (a.card.cmc || 0))[0] || null,
    p2_marionette: P => foes(P).slice().sort((a, b) => a.life - b.life)[0] || null,
    p2_tawnosCopy: P => P.bf.filter(x => x.token && p2IsArt(x)).sort((a, b) => permValue(b) - permValue(a))[0] || null
});

// ---- Computer ----
Object.assign(CMD_SCORE, {
    p2_thrull: () => 2, p2_chimes: P => (P.gy.some(c => /\bEnchantment\b/.test(c.card.type)) ? 3 : 0), p2_gravePeril: () => 5, p2_karmic: () => 4, p2_covenant: () => 4,
    p2_experience: () => 1, p2_daxosSpirit: P => ((P.exp || 0) >= 2 ? 3 : 0), p2_sculpture: () => 3, p2_hellion: P => { const mine = P.bf.filter(p0IsLand).length; const max = Math.max(...G.players.filter(X => !X.out).map(X => X.bf.filter(p0IsLand).length)); return mine < max ? 3 : 0; },
    p2_eulogist: P => (G.players.some(X => gsT(X.gy).some(c => /\bCreature\b/.test(c.card.type))) && P.bf.some(x => x.token && isCreature(x)) ? 3 : 0),
    p2_tahngarth: () => 0, p2_flamerush: () => 4, p2_rescuer: () => 2,
    p2_belligerence: () => 0, p2_flowering: P => (P.bf.some(x => x.token && isCreature(x)) ? 6 : 0), p2_mirage: P => Math.min(9, foes(P).flatMap(F => F.bf.filter(isCreature)).length * 2),
    p2_freshMeat: P => 2 * ((G.p2Died && G.p2Died.turn === G.turn && G.p2Died.by[P.i]) || 0),
    p2_marionette: () => 3, p2_courier: () => 3, p2_tawnosCopy: P => (P.bf.some(x => x.token && p2IsArt(x)) ? 4 : 1), p2_tawnosReborn: () => 4, p2_sanwell: () => 5,
    p2_hexFly: P => (P.bf.some(isCreature) ? 2 : 0), p2_hexGrow: () => 0, p2_boxExile: P => (P.library.length > 6 ? 2 : 0), p2_boxPlay: P => (P.exile.some(c => c.p2Box) ? 3 : 0), p2_marchAll: P => Math.min(10, P.bf.filter(c => isCreature(c) && p2IsArt(c)).length * 3)
});
AI_ACT_GUARDS['Hexavus'] = (P, o, a) => !(a && a.effects && a.effects.some(e => e.id === 'p2_hexGrow')) || ((o.counters || 0) <= 3 && P.bf.some(x => x !== o && isCreature(x) && x.counters > 0));
AI_ACT_GUARDS['Kayla\'s Music Box'] = (P, o, a) => !(a && a.effects && a.effects.some(e => e.id === 'p2_boxExile')) || !P.exile.some(c => c.p2Box === o.uid);
AI_ACT_GUARDS['Cliffside Rescuer'] = (P, o, a) => P.life <= 12 || P.bf.some(x => x !== o && isCreature(x) && x.tapped === false && foes(P).some(F => F.bf.filter(isCreature).some(c => pow(c) >= tou(x))));
AI_ACT_GUARDS['Selesnya Eulogist'] = (P, o, a) => P.bf.some(x => x.token && isCreature(x));
