// Spellslinger Duels - engine pieces for Duskmourn Commander round 1 (2026-12-11): card types in the graveyard. Wordings: rules/dsc1.js. CMD ids start with ds_.

const DS_TYPES = ['Artifact', 'Battle', 'Creature', 'Enchantment', 'Instant', 'Kindred', 'Land', 'Planeswalker', 'Sorcery'];
// the card types of a card (a split or adventure card has every half's types while it is a card in a graveyard)
const dsTypesOf = c => { const t = String((c.card || c).type || '').replace(/\bTribal\b/g, 'Kindred'); const set = new Set(); t.split('//').forEach(half => { const front = half.split('—')[0]; DS_TYPES.forEach(ty => { if (new RegExp(`\\b${ty}\\b`).test(front)) set.add(ty); }); }); return set; };
const dsTypeCount = cards => { const all = new Set(); cards.forEach(c => dsTypesOf(c).forEach(t => all.add(t))); return all.size; };
TRIG_FN.ds_castTwoTypes = (o, ctx) => !!ctx.o && ctx.P.i === o.owner && dsTypesOf(ctx.o).size >= 2;
TRIG_FN.ds_landTwoTypes = (o, ctx) => !!ctx.o && ctx.P.i === o.owner && dsTypesOf(ctx.o).size >= 2;
TRIG_FN.ds_myLibToGy = (o, ctx) => !!ctx.P && ctx.P.i === o.owner && (ctx.cards || []).length > 0;
TRIG_FN.ds_spawnAttacks = (o, ctx) => (ctx.list || []).includes(o) && dsTypeCount(G.players[o.owner].gy) >= 4;
TRIG_FN.ds_myTurn = (o, ctx) => G.active === o.owner;

(function () {
    const f = fire;
    fire = function (ev, ctx = {}) {
        if (G && ev === 'attacks' && ctx.list) ctx.list.forEach(x => { if (x.blcAtkPlayer && x.blcAtkPlayer.turn === G.turn && G.players.length > 2 && G.players[x.blcAtkPlayer.i] && !G.players[x.blcAtkPlayer.i].out) x.atkTo = x.blcAtkPlayer.i; }); // "attacks that player this combat if able"
        const r = f.apply(this, arguments);
        if (G && ev === 'milled' && ctx.cards && ctx.cards.length) f.call(this, 'libToGy', { P: ctx.P, cards: ctx.cards }); // a mill puts cards into the graveyard from the library
        return r;
    };
    const pl = playLand;
    playLand = async function (P, o) { const r = await pl.apply(this, arguments); try { if (o && onBf(o.uid) && o.owner === P.i) fire('dsLandPlayed', { P, o }); } catch (e) { /* ignore */ } return r; };
    const fa = forcedAttack;
    forcedAttack = function (o) { return fa.apply(this, arguments) || !!(G && o.blcAtkPlayer && o.blcAtkPlayer.turn === G.turn); };
})();

Object.assign(AI_PRE, {
    ds_slime(P, src) {
        const legal = x => !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i) && !protFrom(x, src);
        const best = f => allPerms().filter(x => f(x) && x.owner !== P.i && legal(x)).sort((a, b) => permValue(b) - permValue(a))[0] || null;
        return { art: best(x => /\bArtifact\b/.test(x.card.type) && !isCreature(x)), cre: best(x => isCreature(x)), ench: best(x => /\bEnchantment\b/.test(x.card.type) && !isCreature(x)) };
    }
});
Object.assign(PRE_CMD, {
    // Convert to Slime: up to one artifact, up to one creature and up to one enchantment
    async ds_slime(P, src) {
        const legal = x => !has(x, 'shroud') && !(has(x, 'hexproof') && x.owner !== P.i) && !protFrom(x, src);
        const ask = async (label, f) => { const pool = allPerms().filter(x => f(x) && legal(x)); return pool.length ? await pickCard(P, pool, `${src.card.name}: choose up to one target ${label} (skip for none)`, { optional: true }) : null; };
        return { art: await ask('artifact', x => /\bArtifact\b/.test(x.card.type)), cre: await ask('creature', x => isCreature(x)), ench: await ask('enchantment', x => /\bEnchantment\b/.test(x.card.type)) };
    }
});
Object.assign(CMD_SCORE, { ds_winter: () => 0, ds_deluge: P => { const x = dsTypeCount(P.gy); const mine = P.bf.filter(c => isCreature(c) && tou(c) <= x).length, theirs = foes(P).reduce((a, F) => a + F.bf.filter(c => isCreature(c) && tou(c) <= x).length, 0); return theirs >= mine + 2 ? 9 : 0; }, ds_slime: () => 8, ds_rendmaw: () => 0, ds_covenant: () => 0, ds_cistern: () => 0, ds_spawnPump: () => 0, ds_ursine: () => 0, ds_moldgraf: () => 0, ds_cemetery: () => 0 });
Object.assign(CMD, {
    async ds_winter(P, e, t, src) {
        const gy = P.gy.slice();
        if (dsTypeCount(gy) < 4) return;
        let chosen = [];
        if (P.isAI || AUTOPLAY) {
            const perm = gy.filter(c => !/\b(Instant|Sorcery)\b/.test(c.card.type)).sort((a, b) => (isCreatureCard(b.card) ? 1 : 0) - (isCreatureCard(a.card) ? 1 : 0) || (b.card.cmc || 0) - (a.card.cmc || 0))[0];
            if (!perm) return;
            chosen = [perm];
            const have = new Set(dsTypesOf(perm));
            for (const c of gy) { if (have.size >= 4) break; if (c === perm) continue; if ([...dsTypesOf(c)].some(ty => !have.has(ty))) { chosen.push(c); dsTypesOf(c).forEach(ty => have.add(ty)); } }
            if (have.size < 4) return;
        } else {
            for (let guard = 0; guard < 60; guard++) {
                const left = gy.filter(c => !chosen.includes(c));
                if (!left.length) break;
                const c = await pickCard(P, left, `${src.card.name}: exile cards from your graveyard (four or more card types among them; ${dsTypeCount(chosen)} so far; skip to finish)`, { optional: true });
                if (!c) break;
                chosen.push(c);
            }
            if (dsTypeCount(chosen) < 4) { if (chosen.length) log(`${src.card.name}: the cards chosen don't have four card types among them, so nothing is exiled.`); return; }
        }
        chosen.forEach(c => { pull(P.gy, c); P.exile.push(c); });
        log(`${P.name} ${you(P) ? 'exile' : 'exiles'} ${chosen.map(c => c.card.name).join(', ')} from the graveyard.`);
        const perms = chosen.filter(c => !/\b(Instant|Sorcery)\b/.test(c.card.type));
        if (!perms.length) return;
        const pick = P.isAI || AUTOPLAY ? perms.sort((a, b) => permValue(b) - permValue(a))[0] : perms.length === 1 ? perms[0] : await pickCard(P, perms, `${src.card.name}: put a permanent card onto the battlefield with a finality counter`, { required: true });
        if (!pick) return;
        putOntoBattlefield(P, pick, false);
        pick.ctr.finality = 1;
    },
    async ds_rendmaw(P, e, t, src) {
        const order = G.players.filter(X => !X.out); const start = order.findIndex(X => X === P);
        for (let k = 0; k < order.length; k++) {
            const X = order[(start + k) % order.length];
            const before = new Set(X.bf);
            await applyEffect(X, { t: 'token', n: 1, p: 2, q: 2, name: 'black Bird', kw: ['flying'], tapped: true }, null, src);
            X.bf.filter(x => !before.has(x) && x.token).forEach(tok => goad(tok, P.i, Infinity));
        }
    },
    ds_deluge(P, e, t, src) {
        const x = dsTypeCount(P.gy);
        allPerms().filter(isCreature).forEach(c => { c.tp -= x; c.tq -= x; });
        log(`All creatures get -${x}/-${x} until end of turn.`);
        sba();
    },
    async ds_covenant(P, e, t, src) {
        await applyEffect(P, { t: 'token', n: 1, p: 5, q: 5, name: 'black Demon', kw: ['flying'] }, null, src);
        const milled = doMill(P, 2);
        if (milled.length === 2) {
            const a = [...dsTypesOf(milled[0])].sort().join(), b = [...dsTypesOf(milled[1])].sort().join();
            if (a === b && onBf(src.uid)) { log(`${src.card.name}: the two milled cards share all their card types, so it is sacrificed.`); fire('sacrificed', { o: src }); dieOrLeave(src, 'gy'); }
        }
    },
    ds_cistern(P, e, t, src) {
        const cards = (G.ctxRaw && G.ctxRaw.cards) || [];
        const n = dsTypeCount(cards);
        if (n > 0) foes(P).forEach(F => { F.life -= n; log(`${F.name} ${you(F) ? 'lose' : 'loses'} ${n} life (${src.card.name}).`); fire('loseLife', { P: F, n }); });
        sba();
    },
    ds_spawnPump(P, e, t, src) {
        if (dsTypeCount(P.gy) < 4) return;
        G.attackers.map(onBf).filter(x => x && x !== src && x.owner === P.i).forEach(x => { x.tp += 4; x.tq += 4; });
        log(`Other attacking creatures get +4/+4 until end of turn (${src.card.name}).`);
    },
    ds_ursine(P, e, t, src) {
        if (!onBf(src.uid)) return;
        doMill(P, 1);
        const fs = foes(P);
        if (fs.length) { const F = fs[Math.floor(grand() * fs.length)]; src.blcAtkPlayer = { turn: G.turn, i: F.i }; log(`${src.card.name} attacks ${F.name} this combat if able.`); }
        const n = dsTypeCount(P.gy);
        src.tkw.push('indestructible'); src.tp += n; src.tq += n;
        log(`${src.card.name} gains indestructible and gets +${n}/+${n} until end of turn.`);
    },
    async ds_slime(P, e, t, src) {
        const pre = slPre('ds_slime');
        const sel = pre && pre.v ? pre.v : AI_PRE.ds_slime(P, src);
        const picks = [sel.art, sel.cre, sel.ench].filter(Boolean);
        const legal = picks.filter(x => onBf(x.uid));
        const destroyed = [];
        for (const x of legal) { const mv = x.card.cmc || 0; destroy(x, src.card.name); if (!onBf(x.uid)) destroyed.push(mv); }
        sba();
        if (dsTypeCount(P.gy) >= 4) {
            const total = destroyed.reduce((a, b) => a + b, 0);
            await applyEffect(P, { t: 'token', n: 1, p: total, q: total, name: 'green Ooze', kw: [] }, null, src);
        }
    },
    async ds_moldgraf(P, e, t, src) {
        const own = G.players[src.realOwner ?? src.owner];
        if (own.gy.includes(src)) { pull(own.gy, src); own.exile.push(src); log(`${src.card.name} is exiled.`); }
        const cs = shuffle(own.gy.filter(c => /\bCreature\b/.test(c.card.type))).slice(0, 2);
        cs.forEach(c => putOntoBattlefield(own, c, false));
    },
    async ds_hideawayN(P, e, t, src) {
        const top = P.library.splice(-Math.min(e.n, P.library.length)).reverse(); if (!top.length) return;
        log(`${P.name} ${you(P) ? 'look' : 'looks'} at the top ${top.length} cards${you(P) ? `: ${top.map(x => x.card.name).join(', ')}` : ''}.`);
        const pick = P.isAI || AUTOPLAY ? top.slice().sort((a, b) => aiKeepValue(P, b) - aiKeepValue(P, a))[0] : (await pickCard(P, top, `${src.card.name}: exile a card face down (hideaway ${e.n})`, { required: true })) || top[0];
        pull(top, pick); pick.faceDown = true; pick.blcHiddenBy = blcHiddenKey(src); P.exile.push(pick);
        log(`${src.card.name} exiles a card face down.`);
        shuffle(top).forEach(c => P.library.unshift(c));
    },
    async ds_cemetery(P, e, t, src) {
        const yes = P.isAI || AUTOPLAY ? P.library.length > 6 : await askYes(P, `${src.card.name}: mill three cards?`, { card: src.card });
        if (yes) doMill(P, 3);
        if (P.gy.length >= 20) await CMD.blc_ursinePlay(P, e, t, src);
    }
});
