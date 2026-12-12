// Spellslinger Duels - engine pieces for Aetherdrift Commander round 1 (2026-12-11): energy as a cost, the Living Energy deck. Wordings: rules/drc1.js. CMD ids start with dr_.

TRIG_FN.dr_artificerCast = (o, ctx) => !!ctx.P && ctx.P.i === o.owner && !!ctx.o && (hasType(ctx.o, 'Artificer') || /\bArtifact\b/.test(ctx.o.card.type));
TRIG_FN.dr_artifactOrArtificer = (o, ctx) => !!ctx.o && ctx.o.owner === o.owner && (/\bArtifact\b/.test(ctx.o.card.type) || hasType(ctx.o, 'Artificer'));

function dsVehicleToken(P, name, p, q, text, colors) {
    const card = { id: `token-veh-${uidSeq}`, name, fullName: `${name} token`, cost: '', cmc: 0, type: 'Token Artifact — Vehicle', text, power: String(p), toughness: String(q), colors: colors || [], ci: colors || [], img: null, imgS: null, legal: {} };
    const o = makeObj(card, P.i, { token: true, sick: false });
    P.bf.push(o); G.lastMade = o;
    log(`${P.name} ${you(P) ? 'create' : 'creates'} a ${p}/${q} ${name} Vehicle token.`);
    fire('enters', { o }); tokenMade(P);
    return o;
}
const drEnergy = (P, n) => { if (n > 0) { P.energy = (P.energy || 0) + n; log(`${P.name} ${you(P) ? 'get' : 'gets'} ${n} energy (${P.energy}).`); } };
async function drPayEnergy(P, src, min, max, why) { // "you may pay one or more {E}" -> the amount paid (0 = none)
    const have = P.energy || 0; if (have < min) return 0;
    if (P.isAI || AUTOPLAY) return 0;
    const n = await askNumber(P, `${src.card.name}: ${why} (you have ${have} energy)`, 0, Math.min(have, max), Math.min(have, max), { card: src.card });
    if (!n || n < min) return 0;
    P.energy -= n; log(`${P.name} ${you(P) ? 'pay' : 'pays'} ${n} energy.`); return n;
}

(function () {
    // energy as part of mana abilities: Servant of the Conduit, Solar Transformer (any color for {E}), Aether Hub (colors for {E})
    const mo = manaOf;
    manaOf = function (o) {
        const m = mo.apply(this, arguments);
        if (!m || !G || !o || !o.card || o.pool || !(m.dsEnergy || m.dsEnergyAny)) return m;
        const P = G.players[o.owner];
        if (m.dsEnergy) return (P && (P.energy || 0) >= m.dsEnergy) ? m : null;
        return (P && (P.energy || 0) >= m.dsEnergyAny) ? m : { colors: ['C'], n: 1 };
    };
    const ts = tapSource;
    tapSource = function (P, s) {
        if (G && s && s.card && !s.pool) {
            const m = Rx(s) && Rx(s).mana;
            if (m && m.dsEnergy) { P.energy = Math.max(0, (P.energy || 0) - m.dsEnergy); log(`${P.name} ${you(P) ? 'pay' : 'pays'} ${m.dsEnergy} energy.`); }
            else if (m && m.dsEnergyAny && s._payColor && s._payColor !== 'C') { P.energy = Math.max(0, (P.energy || 0) - m.dsEnergyAny); log(`${P.name} ${you(P) ? 'pay' : 'pays'} ${m.dsEnergyAny} energy.`); }
        }
        return ts.apply(this, arguments);
    };
    // Aetherworks Marvel: whenever a permanent you control is put into a graveyard, you get {E}
    const lb = leaveBattlefield;
    leaveBattlefield = function (o, zone) {
        let holder = null;
        if (G && zone === 'gy' && o && onBf(o.uid)) holder = G.players.find(X => X.bf.includes(o));
        const r = lb.apply(this, arguments);
        if (holder && !holder.out && holder.bf.some(a => Rx(a).dsMarvelEnergy && !lostAbilities(a))) drEnergy(holder, holder.bf.filter(a => Rx(a).dsMarvelEnergy && !lostAbilities(a)).length);
        return r;
    };
    // "Target creature blocks this turn if able" (Peema Aether-Seer)
    const fm = fixMenace;
    fixMenace = function () {
        const r = fm.apply(this, arguments);
        try {
            if (G && G.attackers && G.attackers.length) {
                const blockingNow = new Set(Object.values(G.blocks).flat());
                allPerms().filter(b => b.mustBlockTurn === G.turn && !b.tapped && !blockingNow.has(b.uid)).forEach(b => {
                    const atk = G.attackers.map(onBf).filter(a => a && canBlock(b, a)).sort((x, y) => pow(y) - pow(x))[0];
                    if (atk) { (G.blocks[atk.uid] = G.blocks[atk.uid] || []).push(b.uid); blockingNow.add(b.uid); log(`${b.card.name} must block ${atk.card.name}.`); }
                });
            }
        } catch (e) { }
        return r;
    };
})();

Object.assign(AI_PRE, {
    dr_saheeliCopy(P) { const pool = P.bf.filter(x => !x.token || isCreature(x)); return pool.sort((a, b) => permValue(b) - permValue(a))[0] || null; },
    dr_coup(P) { const pool = foes(P).flatMap(F => F.bf).filter(x => (isCreature(x) || /\bArtifact\b/.test(x.card.type)) && !has(x, 'shroud') && !has(x, 'hexproof') && (x.card.cmc || 0) <= (P.energy || 0) + 4); return pool.sort((a, b) => permValue(b) - permValue(a))[0] || null; },
    dr_saheeliSub(P) {
        const mine = P.bf.filter(x => /\bArtifact\b/.test(x.card.type)), from = P.bf.filter(x => isCreature(x) || /\bArtifact\b/.test(x.card.type));
        const a = mine.sort((x, y) => permValue(x) - permValue(y))[0]; const b = from.filter(x => x !== a).sort((x, y) => permValue(y) - permValue(x))[0];
        return a && b ? { a, b } : null;
    }
});
Object.assign(PRE_CMD, {
    async dr_saheeliCopy(P, src) { const pool = P.bf.filter(x => true); return pool.length ? await pickCard(P, pool, `${src.card.name}: choose target permanent you control to copy as a 5/5 artifact creature`) : null; },
    async dr_saheeliSub(P, src) {
        const mine = P.bf.filter(x => /\bArtifact\b/.test(x.card.type)); if (!mine.length) return null;
        const a = await pickCard(P, mine, `${src.card.name}: choose target artifact you control`, { required: true });
        const from = P.bf.filter(x => x !== a && (isCreature(x) || /\bArtifact\b/.test(x.card.type))); if (!from.length) return null;
        const b = await pickCard(P, from, `${src.card.name}: choose another target artifact or creature you control to copy`, { required: true });
        return a && b ? { a, b } : null;
    }
});
Object.assign(CMD_SCORE, { dr_saheeliCopy: () => 0, dr_pia: () => 0, dr_aetherkite: () => 0, dr_aetherhood: () => 0, dr_aethersquall: () => 6, dr_coup: () => 12, dr_machine: () => 6, dr_runner: () => 0, dr_basker: () => 0, dr_marvel: () => 8, dr_wagonAnimate: () => 0, dr_era: () => 0, dr_peema: () => 0, dr_mustBlock: () => 2, dr_saheeliSub: () => 4 });
Object.assign(CMD, {
    async dr_saheeliCopy(P, e, t, src) {
        if ((P.energy || 0) < 3) return;
        const pre = slPre('dr_saheeliCopy');
        const x = pre ? pre.v : AI_PRE.dr_saheeliCopy(P);
        if (!x || !onBf(x.uid)) return;
        const yes = P.isAI || AUTOPLAY ? (isCreature(x) && creatureValue(x) >= 3 && (P.energy || 0) >= 3) : await askYes(P, `${src.card.name}: pay {E}{E}{E} to copy ${x.card.name} as a 5/5 artifact creature with haste?`, { card: src.card });
        if (!yes) return;
        P.energy -= 3; log(`${P.name} ${you(P) ? 'pay' : 'pays'} 3 energy.`);
        let type = x.card.type; if (!/\bArtifact\b/.test(type)) type = type.replace(/^((?:Legendary |Basic |Snow )*)/, '$1Artifact '); if (!/\bCreature\b/.test(type)) type = type.replace(/^((?:Legendary |Basic |Snow )*(?:Artifact )?)/, '$1Creature ');
        const tok = tokenCopyOf(P, { ...x.card, type }, { p: 5, q: 5 });
        tok.tkw.push('haste'); tok.sacAtEnd = G.turn;
    },
    async dr_pia(P, e, t, src) {
        const have = P.energy || 0; if (have < 1) return;
        let n = 0;
        if (P.isAI || AUTOPLAY) n = have >= 2 ? Math.min(have, 6) : 0;
        else n = await drPayEnergy(P, src, 1, have, 'pay one or more {E} for the Vehicle');
        if (P.isAI || AUTOPLAY) { if (n > 0) { P.energy -= n; log(`${P.name} pays ${n} energy.`); } }
        if (n > 0) dsVehicleToken(P, 'Nalaar Aetherjet', n, n, 'Flying\nCrew 2', []);
    },
    async dr_aetherkite(P, e, t, src) {
        drEnergy(P, 2);
        let n = 0;
        if (P.isAI || AUTOPLAY) { const mine = P.bf.filter(x => x !== src && isCreature(x)).length, theirs = foes(P).flatMap(F => F.bf).filter(x => isCreature(x)).length; if (theirs > mine + 1 && P.energy >= 2) { n = Math.min(P.energy, 3); P.energy -= n; log(`${P.name} pays ${n} energy.`); } }
        else n = await drPayEnergy(P, src, 1, P.energy || 0, 'pay one or more {E}: that much damage to each other creature');
        if (n > 0) { allPerms().filter(c => c !== src && isCreature(c)).forEach(c => damage(c, n, src)); sba(); }
    },
    async dr_aetherhood(P, e, t, src) {
        drEnergy(P, Math.max(0, pow(src)));
        if (!onBf(src.uid)) return;
        let n = 0;
        if (P.isAI || AUTOPLAY) { n = P.energy || 0; if (n > 0) { P.energy -= n; log(`${P.name} pays ${n} energy.`); } }
        else n = await drPayEnergy(P, src, 1, P.energy || 0, 'pay one or more {E} for +1/+1 counters');
        if (n > 0 && onBf(src.uid)) putCounters(src, n, P);
    },
    dr_aethersquall(P, e, t, src) { allPerms().filter(c => c !== src && isCreature(c)).forEach(c => leaveBattlefield(c, 'hand')); sba(); },
    async dr_coup(P, e, t, src) {
        drEnergy(P, 4);
        const x = t && t.o; if (!x || !onBf(x.uid)) return;
        const mv = x.card.cmc || 0;
        if ((P.energy || 0) < mv) return;
        const yes = P.isAI || AUTOPLAY ? true : await askYes(P, `${src.card.name}: pay ${mv} energy to gain control of ${x.card.name}?`, { card: x.card });
        if (!yes) return;
        P.energy -= mv; log(`${P.name} ${you(P) ? 'pay' : 'pays'} ${mv} energy.`);
        giveControl(x, P);
    },
    dr_machine(P, e, t, src) { const n = Math.max(0, ...P.bf.filter(x => /\bArtifact\b/.test(x.card.type)).map(x => x.card.cmc || 0)); if (n > 0) drawCards(P, n); },
    async dr_runner(P, e, t, src) {
        drEnergy(P, 2);
        if ((P.energy || 0) < 8) return;
        const yes = P.isAI || AUTOPLAY ? true : await askYes(P, `${src.card.name}: pay {E}x8 to untap your creatures and get an additional combat phase?`, { card: src.card });
        if (!yes) return;
        P.energy -= 8; P.bf.filter(isCreature).forEach(c => { c.tapped = false; }); G.extraCombat = (G.extraCombat || 0) + 1; log(`${P.name} untaps all creatures; an additional combat phase follows.`);
    },
    dr_basker(P, e, t, src) { drEnergy(P, P.bf.filter(isCreature).length); },
    async dr_marvel(P, e, t, src) {
        const top = P.library.splice(-Math.min(6, P.library.length)).reverse();
        { const pub = `${P.name} looks at the top ${top.length} cards.`, own = `${P.name} looks at the top ${top.length} cards: ${top.map(c => c.card.name).join(', ')}.`; if (typeof logFor === 'function') logFor(P, own, pub); else log(you(P) ? own : pub); }
        const opts = top.filter(c => Rx(c).kind !== 'land' && Rx(c).support !== 'none');
        let pick = null;
        if (opts.length) pick = P.isAI || AUTOPLAY ? opts.slice().sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0] : await pickCard(P, opts, `${src.card.name}: you may cast a spell from among them without paying its mana cost`, { optional: true });
        const rest = top.filter(c => c !== pick);
        if (pick) { top.splice(top.indexOf(pick), 1); P.exile.push(pick); const ok = await castFreeAuto(P, pick); if (!ok && P.exile.includes(pick)) { pull(P.exile, pick); rest.push(pick); } }
        shuffle(rest).forEach(c => P.library.unshift(c));
    },
    dr_wagonAnimate(P, e, t, src) { if (onBf(src.uid)) { src.crewed = G.turn; log(`${src.card.name} becomes an artifact creature until end of turn.`); } },
    async dr_era(P, e, t, src) { if (await mayPay(P, '{1}', `${src.card.name}: pay {1} to get {E}{E}?`, src)) drEnergy(P, 2); },
    dr_peema(P, e, t, src) { drEnergy(P, Math.max(0, ...P.bf.filter(isCreature).map(pow))); },
    dr_mustBlock(P, e, t, src) { const x = t && t.o; if (x && onBf(x.uid)) { x.mustBlockTurn = G.turn; log(`${x.card.name} blocks this turn if able.`); } },
    dr_saheeliSub(P, e, t, src) {
        const pre = slPre('dr_saheeliSub');
        const pr = pre ? pre.v : AI_PRE.dr_saheeliSub(P);
        if (!pr || !pr.a || !pr.b || !onBf(pr.a.uid) || !onBf(pr.b.uid)) return;
        const was = pr.a.card, from = pr.b.card;
        const type = /\bArtifact\b/.test(from.type) ? from.type : from.type.replace(/^((?:Legendary |Basic |Snow )*)/, '$1Artifact ');
        pr.a.card = { ...from, id: `${from.id}-sub${uidSeq}`, type };
        log(`${was.name} becomes a copy of ${from.name} until end of turn.`);
        atEndStep(() => { if (onBf(pr.a.uid)) { pr.a.card = was; } }, `${was.name} reverts`);
    }
});
