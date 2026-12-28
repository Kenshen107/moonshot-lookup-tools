// Spellslinger Duels - Fallout Commander decks (PIP), 2026-12-23. CMD ids start with pip_. Rules pack: rules/pip1.js. Test: tests/suites/pip1.js.
// Uses helpers from 15zz-otc1.js (otcHuman, otcTokCard, otcMakeTok, otcPick, otcIsLand) and 15zz-mkc1.js (mk_ ids).
const pipIsCreatureCard = c => /\bCreature\b/.test(c.card.type);
const pipOtherOpps = P => foes(P);
const pipSoldierCard = () => otcTokCard('Soldier', 'Token Creature — Soldier', 1, 1, ['R', 'W'], 'Haste');
const pipHumanSoldierCard = () => otcTokCard('Human Soldier', 'Token Creature — Human Soldier', 1, 1, ['W'], '');
const pipRobotCard = () => otcTokCard('Robot', 'Token Artifact Creature — Robot', 3, 3, [], '');
const pipIsTreasure = s => !!(s && s.card && /\bTreasure\b/.test(s.card.type));
// Dice: a roll of one or more six-sided dice; the roll's result is the total (CR 706.2). Fires 'rolled' so Mr. House sees it.
function pipRoll(P, n, sides = 6) {
    const dice = []; for (let i = 0; i < n; i++) dice.push(rand(sides) + 1);
    const total = dice.reduce((a, b) => a + b, 0);
    log(`${P.name} ${you(P) ? 'roll' : 'rolls'} ${n === 1 ? 'a d' + sides : n + ' d' + sides}: ${dice.join(', ')}${n > 1 ? ` (total ${total})` : ''}.`);
    fire('rolled', { P, dice, total });
    return { dice, total };
}
Object.assign(TRIG_FN, {
    pip_myRoll4: (o, ctx) => !!ctx.P && ctx.P.i === o.owner && ctx.total >= 4 && ((G.pipRollTotal = ctx.total) > 0),
    pip_myEnlistAtk: (o, ctx) => (ctx.list || []).some(x => x.owner === o.owner && x.enlistedTurn === G.turn),
    pip_hooverNCR: (o, ctx) => G.active === o.owner && o.pipChoice === 'NCR',
    pip_hooverLegion: (o, ctx) => ctx.o && ctx.o.owner === o.owner && o.pipChoice === 'Legion' && isCreature(ctx.o),
    pip_myPow3Enters: (o, ctx) => ctx.o && (ctx.o === o || (ctx.o.owner === o.owner && isCreature(ctx.o) && pow(ctx.o) <= 3)),
    pip_myTokenEnters: (o, ctx) => ctx.o && ctx.o.owner === o.owner && ctx.o.token && isCreature(ctx.o),
    pip_myCombatEnd: (o, ctx) => G.active === o.owner,
    pip_myExploit: (o, ctx) => ctx.P && ctx.P.i === o.owner,
    pip_oppSacrifices: (o, ctx) => ctx.o && ctx.o.owner !== o.owner && isCreature(ctx.o),
    pip_bigAtkMe: (o, ctx) => (ctx.list || []).some(x => x.owner !== o.owner && pow(x) >= 4 && attackAimedAt(x, o.owner)),
    pip_tokenLeaves: (o, ctx) => ctx.o && ctx.o !== o && ctx.o.token && ctx.o.owner === o.owner
});
// "Combat ends": the second main phase begins right after, so hook fireMain2.
{ const fm = fireMain2; fireMain2 = function () { if (!G.pipCombatEnded || G.pipCombatEnded !== G.turn + ':' + (G.extraCombatOn || 0)) { G.pipCombatEnded = G.turn + ':' + (G.extraCombatOn || 0); fire('combatEnd', {}); } return fm.apply(this, arguments); }; }
// Squad with a non-mana cost (Thrill-Kill Disciple: discard a card; Ruthless Radrat: exile four cards from your graveyard)
{
    const mk = maxKick; maxKick = function (P, o) { let n = mk.apply(this, arguments); const x = Rx(o).pipSquadX; if (x === 'discard') n = Math.min(n, P.hand.filter(c => c !== o).length); else if (x === 'gy4') n = Math.min(n, Math.floor(P.gy.length / 4)); return n; };
    const pa = payAddCost; payAddCost = async function (P, o) {
        const x = Rx(o).pipSquadX;
        if (x && o.kickN) {
            for (let k = 0; k < o.kickN; k++) {
                if (x === 'discard') { const pool = P.hand.filter(c => c !== o); const c = otcHuman(P) ? await pickCard(P, pool, `${o.card.name}: squad - discard a card`, { required: true }) : pool.sort((a, b) => aiKeepValue(P, a) - aiKeepValue(P, b))[0]; if (c) otcDiscard(P, c); }
                else { const rem = P.gy.slice(); const gone = []; for (let j = 0; j < 4 && rem.length; j++) { const c = otcHuman(P) && rem.length > 4 - j ? await pickCard(P, rem, `${o.card.name}: squad - exile a card from your graveyard (${j + 1} of 4)`, { required: true }) : rem.sort((a, b) => aiKeepValue(P, a) - aiKeepValue(P, b))[0]; if (c) { gone.push(c); pull(rem, c); } } gone.forEach(c => { pull(P.gy, c); P.exile.push(c); }); log(`${P.name} exiles ${gone.length} cards from their graveyard for squad.`); }
            }
        }
        return pa.apply(this, arguments);
    };
}
// Treasures spent on Mr. House's ability
{
    const ts = tapSource; tapSource = function (P, s) { if (G && G.pipTSon && pipIsTreasure(s)) G.pipTS = (G.pipTS || 0) + 1; return ts.apply(this, arguments); };
    const ac = activate; activate = async function (P, o, a) {
        if (a && a.pipHouse) { G.pipTS = 0; G.pipTSon = true; try { const r = await ac.apply(this, arguments); o.pipTreasures = G.pipTS; return r; } finally { G.pipTSon = false; } }
        return ac.apply(this, arguments);
    };
}
// Rose: whenever you sacrifice a Junk, add {R}. Colonel Autumn grants exploit; fire('exploited') when a creature exploits.
{
    const f = fire; fire = function (ev, ctx) {
        const r = f.apply(this, arguments);
        if (ev === 'sacrificed' && ctx && ctx.o && /\bJunk\b/.test(ctx.o.card.type)) { const P = G.players[ctx.o.owner]; P.bf.filter(x => Rx(x).pipRoseMana && !lostAbilities(x)).forEach(() => { P.pool = (P.pool || []).concat(['R']); log(`${P.name} adds {R} (Rose).`); }); }
        if ((ev === 'dies' || ev === 'creatureDies') && ctx && ctx.o && hasType(ctx.o, 'Human')) { G.pipHumanDied = G.pipHumanDied || {}; G.pipHumanDied[ctx.o.owner] = G.turn; }
        return r;
    };
}
// Legendary Humans have indestructible (General's Enforcer); Other legendary creatures have exploit (Colonel Autumn)
{
    
}
function pipIndestrOld(o) { return isCreature(o) && /Legendary/.test(o.card.type) && hasType(o, 'Human') && permsBy('pipLegHumanIndestr', x => !!Rx(x).pipLegHumanIndestr && !lostAbilities(x)).some(x => x.owner === o.owner); }
Object.assign(CMD, {
    async pip_caesar(P, e, t, src) {
        if (!onBf(src.uid)) return;
        const pool = P.bf.filter(x => x !== src && isCreature(x)); if (!pool.length) return;
        if (otcHuman(P) && !(await askYes(P, `${src.card.name}: sacrifice another creature?`, { card: src.card, yes: 'Sacrifice', no: 'No' }))) return;
        const f = otcHuman(P) ? await chooseSac(P, src, 'creature') : sacFodder(P, src, 'creature');
        if (!f || f === src) return;
        if (!otcHuman(P) && creatureValue(f) > 6) return;
        fire('sacrificed', { o: f }); dieOrLeave(f, 'gy'); await settle();
        const labels = ['Create two 1/1 red and white Soldier tokens with haste, tapped and attacking', 'Draw a card and lose 1 life', 'Caesar deals damage equal to the number of creature tokens you control to target opponent'];
        let modes;
        if (otcHuman(P)) { const a = await askMode(P, `${src.card.name}: choose two (first)`, labels); const rest = labels.map((l, i) => i).filter(i => i !== a); const b = await askMode(P, `${src.card.name}: choose two (second)`, rest.map(i => labels[i])); modes = [a, rest[b]].sort(); }
        else { const toks = P.bf.filter(x => x.token && isCreature(x)).length; modes = foes(P).some(F => F.life <= toks + 2) ? [0, 2] : [0, 1]; }
        for (const m of modes) {
            if (m === 0) { for (let k = 0; k < 2; k++) { const tok = tokenCopyOf(P, pipSoldierCard(), { tapped: true }); G.attackers = G.attackers || []; G.attackers.push(tok.uid); if (src.atkTo !== undefined) tok.atkTo = src.atkTo; } }
            else if (m === 1) { drawCards(P, 1); otcNoLife(P, 1); }
            else { const F = foes(P).length > 1 && otcHuman(P) ? await chooseOpponent(src) : (foes(P).slice().sort((a, b) => a.life - b.life)[0]); const n = P.bf.filter(x => x.token && isCreature(x)).length; if (F) damage(F, n, src); }
        }
    },
    pip_houseRobot(P, e, t, src) {
        const big = (G.pipRollTotal || 0) >= 6; makeRobot();
        function makeRobot() { otcMakeTok(P, pipRobotCard()); if (big) makeArtifactToken(P, 'treasure'); }
    },
    pip_houseRoll(P, e, t, src) { const n = 1 + (src.pipTreasures || 0); src.pipTreasures = 0; const r = pipRoll(P, n); G.pipLastRoll = r.total; },
    async pip_aradesh(P, e, t, src) {
        const list = (G.attackers || []).map(u => P.bf.find(x => x.uid === u)).filter(x => x && x.owner === P.i && x.enlistedTurn === G.turn);
        for (const a of list) { a.tkw = a.tkw || []; a.tkw.push('double strike'); if (a.tkwTurn === undefined) a.tkwTurn = G.turn; log(`${a.card.name} gains double strike until end of turn.`); if (pow(a) >= 4) drawCards(P, 1); a.enlistedTurn = -1; }
    },
    async pip_hooverChoose(P, e, t, src) {
        let c = 'NCR';
        if (otcHuman(P)) c = (await askMode(P, `${src.card.name}: choose NCR or Legion`, ['NCR', 'Legion'])) === 0 ? 'NCR' : 'Legion';
        else c = gsT(P.gy).some(x => pipIsCreatureCard(x) && (x.card.cmc || 0) <= 3) ? 'NCR' : 'Legion';
        src.pipChoice = c; log(`${src.card.name}: ${c} chosen.`);
    },
    async pip_hooverReturn(P, e, t, src) {
        const pool = gsT(P.gy).filter(x => pipIsCreatureCard(x) && (x.card.cmc || 0) <= 3); if (!pool.length) return;
        const sel = slPre('pip_hooverReturn'); let c = sel && sel.v ? gsT(P.gy).find(x => x.uid === sel.v) : null;
        if (!c) c = await otcPick(P, pool, `${src.card.name}: return a creature card with mana value 3 or less`, { required: true });
        if (!c || !gsT(P.gy).includes(c)) return; pull(P.gy, c); putOntoBattlefield(P, c, false); c.ctr.finality = 1; log(`${c.card.name} returns to the battlefield with a finality counter.`);
    },
    async pip_hooverCtr(P, e, t, src) {
        const pool = P.bf.filter(isCreature); if (!pool.length) return;
        const sel = slPre('pip_hooverCtr'); let c = sel && sel.v ? P.bf.find(x => x.uid === sel.v) : null;
        if (!c) c = otcHuman(P) ? await otcPick(P, pool, `${src.card.name}: put two +1/+1 counters on a creature you control`, { required: true }) : pool.sort((a, b) => creatureValue(b) - creatureValue(a))[0];
        if (c) putCounters(c, 2, src);
    },
    pip_quest(P, e, t, src) { if (onBf(src.uid)) { src.ctr.quest = (src.ctr.quest || 0) + 1; log(`${src.card.name} gets a quest counter.`); } },
    async pip_overseer(P, e, t, src) {
        if (!onBf(src.uid)) return;
        const holders = P.bf.filter(x => (x.ctr.quest || 0) > 0); const have = holders.reduce((a, x) => a + (x.ctr.quest || 0), 0); if (have < 3) return;
        if (otcHuman(P) && !(await askYes(P, `${src.card.name}: remove three quest counters to put a +1/+1 counter on each creature you control?`, { card: src.card, yes: 'Remove 3', no: 'No' }))) return;
        let need = 3; for (const h of holders) { const r = Math.min(need, h.ctr.quest || 0); h.ctr.quest -= r; need -= r; if (!need) break; }
        P.bf.filter(isCreature).forEach(c => { putCounters(c, 1, src); c.tkw = c.tkw || []; c.tkw.push('vigilance'); });
        log(`${src.card.name}: +1/+1 counter on each creature, vigilance until end of turn.`);
    },
    pip_tokenCtr(P, e, t, src) { const x = G.ctxObj || (G.lastMade && G.lastMade.token ? G.lastMade : null); if (x && onBf(x.uid)) putCounters(x, 1, src); },
    async pip_vats(P, e, t, src) {
        const all = allPerms().filter(isCreature); if (!all.length) return;
        const groups = {}; all.forEach(c => { const k = String(tou(c)); (groups[k] = groups[k] || []).push(c); });
        const sel = slPre('pip_vats'); let chosen = null;
        if (sel && sel.v) chosen = all.filter(c => (sel.v || []).includes(c.uid));
        if (!chosen) {
            if (otcHuman(P)) { const k = await askMode(P, `${src.card.name}: choose creatures with equal toughness`, Object.keys(groups).map(k => `Toughness ${k}: ${groups[k].map(c => c.card.name).join(', ')}`)); chosen = groups[Object.keys(groups)[k]]; }
            else { const val = g => g.reduce((a, c) => a + (c.owner === P.i ? -1 : 1) * creatureValue(c), 0); chosen = Object.values(groups).sort((a, b) => val(b) - val(a))[0]; }
        }
        (chosen || []).slice().forEach(c => { if (onBf(c.uid)) destroy(c, src.card.name); });
    },
    async pip_stranger(P, e, t, src) {
        const picks = [];
        for (const X of G.players) { const pool = gsT(X.gy).filter(c => /\b(Instant|Sorcery)\b/.test(c.card.type)); if (!pool.length) continue; const c = otcHuman(P) && pool.length > 1 ? await pickCard(P, pool, `${src.card.name}: exile an instant or sorcery card from ${X.name}'s graveyard`, { required: true }) : pool.sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0))[0]; if (c) picks.push({ X, c }); }
        if (!picks.length) return;
        picks.forEach(({ X, c }) => { pull(X.gy, c); X.exile.push(c); log(`${src.card.name} exiles ${c.card.name}.`); });
        let ch = picks.length >= 2 ? picks[rand(picks.length)] : picks[0];
        if (picks.length >= 2) log(`${src.card.name}: ${ch.c.card.name} is chosen at random.`);
        await castCopyFree(P, ch.c.card);
    },
    pip_rose(P, e, t, src) {
        if (!onBf(src.uid)) return; const n = tdOppsAttacked(P); if (!n) return;
        for (let i = 0; i < n; i++) makeArtifactToken(P, 'junk');
    },
    pip_junk(P, e, t, src) { makeArtifactToken(P, 'junk'); },
    pip_boomer(P, e, t, src) { otcNoLife(P, 1); makeArtifactToken(P, 'junk'); },
    async pip_exploit(P, e, t, src) {
        if (!onBf(src.uid)) return;
        const pool = P.bf.filter(isCreature); if (!pool.length) return;
        const f = otcHuman(P) ? await (async () => { if (!(await askYes(P, `${src.card.name}: exploit - sacrifice a creature?`, { card: src.card, yes: 'Sacrifice', no: 'No' }))) return null; return chooseSac(P, src, 'creature'); })() : (pool.find(x => x.token && x !== src) || (src.pipExploitSelfOk ? src : null));
        if (!f) return; const was = f.uid; fire('sacrificed', { o: f }); dieOrLeave(f, 'gy'); await settle(); fire('exploited', { P, o: src, victim: f });
    },
    pip_autumn(P, e, t, src) { P.bf.filter(isCreature).forEach(c => putCounters(c, 1, src)); },
    async pip_desdemona(P, e, t, src) {
        const pool = gsT(P.gy).filter(c => pipIsCreatureCard(c) && (/\bArtifact\b/.test(c.card.type) || (c.card.cmc || 0) <= 3)); if (!pool.length) return;
        const sel = slPre('pip_desdemona'); let c = sel && sel.v ? gsT(P.gy).find(x => x.uid === sel.v) : null;
        if (!c) c = await otcPick(P, pool, `${src.card.name}: choose a creature card to gain escape`, { required: true });
        if (!c) return; const R = Rx(c); c.pipEscTurn = G.turn; R.escape = { n: 2, cost: { ...R.cost }, pipGranted: true }; log(`${c.card.name} gains escape until end of turn.`);
    },
    pip_tokenTraining(P, e, t, src) {
        const list = (G.attackers || []).map(u => P.bf.find(x => x.uid === u)).filter(x => x && x.owner === P.i);
        list.filter(x => x.token && isCreature(x)).forEach(tok => { if (list.some(y => y !== tok && pow(y) > pow(tok))) { putCounters(tok, 1, src); log(`${tok.card.name} trains.`); } });
    },
    async pip_kellogg(P, e, t, src) {
        const tr = P.bf.filter(pipIsTreasure); if (tr.length < 5) return;
        const sel = slPre('pip_kellogg'); const T = t && t.o ? t.o : null; if (!T || !onBf(T.uid)) return;
        const gone = tr.slice(0, 5); gone.forEach(x => { fire('sacrificed', { o: x }); dieOrLeave(x, 'gy'); });
        T.pipStolenBy = src.uid; pipSteal(P, T, src);
    },
    async pip_decimate(P, e, t, src) {
        for (const F of foes(P)) {
            const cs = F.bf.filter(isCreature); const n = Math.ceil(cs.length / 10); if (!n) continue;
            for (let k = 0; k < n; k++) { const left = F.bf.filter(isCreature); if (!left.length) break; const f = otcHuman(F) ? await chooseSac(F, src, 'creature') : sacFodder(F, src, 'creature'); if (f) { fire('sacrificed', { o: f }); dieOrLeave(f, 'gy'); } }
        }
    },
    pip_skulk(P, e, t, src) {
        (G.attackers || []).map(u => P.bf.find(x => x.uid === u)).filter(x => x && x.owner === P.i && pow(x) <= 2).forEach(x => { x.tkw = x.tkw || []; if (!x.tkw.includes('skulk')) x.tkw.push('skulk'); });
    },
    pip_macCready(P, e, t, src) {
        (G.attackers || []).map(u => allPerms().find(x => x.uid === u)).filter(x => x && x.owner !== P.i && pow(x) >= 4 && attackAimedAt(x, P.i)).forEach(x => { const C = G.players[x.owner]; otcNoLife(C, 2); gainLifeFor(P, 2); });
    },
    async pip_lottery(P, e, t, src) {
        const all = allPerms().filter(isCreature); if (!all.length) return;
        const c = all[rand(all.length)]; log(`${src.card.name}: ${c.card.name} is chosen at random.`);
        if (c.owner !== P.i) pipSteal(P, c, null); c.tapped = false; c.sick = false; c.tkw = c.tkw || []; c.tkw.push('haste');
        allPerms().filter(x => isCreature(x) && x !== c).forEach(x => { if (onBf(x.uid)) destroy(x, src.card.name); });
    },
    pip_voterI(P, e, t, src) { for (let i = 0; i < foes(P).length; i++) otcMakeTok(P, pipHumanSoldierCard()); },
    async pip_voterVote(P, e, t, src) {
        const all = allPerms().filter(isCreature); const votes = new Map(); let any = false;
        for (const X of G.players.filter(x => !x.out)) {
            if (!all.length) break;
            const v = otcHuman(X) ? await pickCard(X, all, `${src.card.name}: secretly vote for up to one creature`, { optional: true }) : (() => { const own = X.bf.filter(isCreature).length, opp = all.filter(c => c.owner !== X.i); return opp.length && opp.length > own ? opp.sort((a, b) => creatureValue(b) - creatureValue(a))[0] : null; })();
            if (v) { votes.set(v, (votes.get(v) || 0) + 1); any = true; }
        }
        if (!any) { G.players.filter(x => !x.out).forEach(X => drawCards(X, 1)); log(`${src.card.name}: no creature got votes; each player draws a card.`); return; }
        log(`${src.card.name}: ${[...votes.entries()].map(([c, n]) => `${c.card.name} ${n}`).join(', ')}.`);
        const top = Math.max(...votes.values()); [...votes.entries()].filter(([c, n]) => n === top).forEach(([c]) => { if (onBf(c.uid)) destroy(c, src.card.name); });
    },
    pip_ede(P, e, t, src) { if (!onBf(src.uid)) return; const n = (G.attackers || []).length; if (n > (src.ctr.quest || 0)) { src.ctr.quest = (src.ctr.quest || 0) + 1; log(`${src.card.name} gets a quest counter.`); } },
    pip_edeDraw(P, e, t, src) { const n = src.ctr ? (src.ctr.quest || 0) : 0; drawCards(P, 1 + n); },
    pip_diamond(P, e, t, src) {
        if (!src.ctr.shield) return; const T = t && t.o; if (!T || !onBf(T.uid) || !isCreature(T)) return;
        src.ctr.shield--; T.ctr.shield = (T.ctr.shield || 0) + 1; log(`${src.card.name} moves a shield counter onto ${T.card.name}.`);
    },
    pip_shieldEnter(P, e, t, src) { src.ctr.shield = (src.ctr.shield || 0) + 1; },
    pip_muster(P, e, t, src) { if (!onBf(src.uid)) return; src.ctr.muster = (src.ctr.muster || 0) + 1; const n = src.ctr.muster; log(`${src.card.name} gets a muster counter (${n}).`); for (let i = 0; i < n; i++) otcMakeTok(P, pipSoldierCard()); },
    pip_gary(P, e, t, src) { P.bf.filter(x => x.card.name === src.card.name && isCreature(x)).forEach(x => { x.tp = (x.tp || 0) + 1; }); },
    pip_butch(P, e, t, src) { const n = P.bf.filter(x => x !== src && (hasType(x, 'Rogue') || hasType(x, 'Snake'))).length; if (n) { src.tp = (src.tp || 0) + n; src.tq = (src.tq || 0) + n; } },
    pip_butchMenace(P, e, t, src) { const T = t && t.o; if (!T || !onBf(T.uid) || T === src) return; T.ctr.menace = (T.ctr.menace || 0) + 1; T.addedTypes = T.addedTypes || []; if (!T.addedTypes.includes('Rogue')) T.addedTypes.push('Rogue'); log(`${T.card.name} gets a menace counter and becomes a Rogue.`); },
    pip_gourmand(P, e, t, src) { if ((G.pipHumanDied || {})[P.i] === G.turn) makeArtifactToken(P, 'food'); },
    pip_luckBobble(P, e, t, src) {
        const x = P.bf.filter(o => hasType(o, 'Bobblehead')).length; if (!x) return;
        const r = pipRoll(P, x); let evens = r.dice.filter(d => d % 2 === 0).length; for (let i = 0; i < evens; i++) { const o = makeArtifactToken(P, 'treasure'); o.tapped = true; }
        if (r.dice.filter(d => d === 6).length === 7) { log(`${P.name} rolled exactly seven 6s and wins the game!`); G.players.filter(X => X !== P).forEach(X => { X.life = 0; }); }
    },
    async pip_enforcer(P, e, t, src) {
        const pool = G.players.flatMap(X => gsT(X.gy).map(c => ({ X, c }))); if (!pool.length) return;
        const sel = slPre('pip_enforcer'); let pick = sel && sel.v ? pool.find(x => x.c.uid === sel.v) : null;
        if (!pick) { const c = await otcPick(P, pool.map(p => p.c), `${src.card.name}: exile target card from a graveyard`, { required: true }); pick = pool.find(x => x.c === c); }
        if (!pick) return; pull(pick.X.gy, pick.c); pick.X.exile.push(pick.c); log(`${src.card.name} exiles ${pick.c.card.name}.`);
        if (pipIsCreatureCard(pick.c)) otcMakeTok(P, pipHumanSoldierCard());
    },
    async pip_medKit(P, e, t, src) {
        const used = src.pipKit = src.pipKit || [];
        const labels = ['Stimpak — Draw a card', 'Fancy Lads Snack Cakes — Create a Food token', 'RadAway — Target player loses all rad counters. Sacrifice this artifact'];
        const avail = [0, 1, 2].filter(i => !used.includes(i)); if (!avail.length) return;
        let i = avail[0];
        if (otcHuman(P) && avail.length > 1) i = avail[await askMode(P, `${src.card.name}: choose one that hasn't been chosen`, avail.map(k => labels[k]))];
        else if (!otcHuman(P)) i = avail.includes(2) && P.rad > 2 ? 2 : avail[0];
        used.push(i);
        if (i === 0) drawCards(P, 1); else if (i === 1) makeArtifactToken(P, 'food');
        else { const X = otcHuman(P) && G.players.filter(x => !x.out).length > 1 ? await chooseOpponentOrSelf(P, src) : P; X.rad = 0; log(`${X.name} loses all rad counters.`); if (onBf(src.uid)) { fire('sacrificed', { o: src }); dieOrLeave(src, 'gy'); } }
    }
});
async function chooseOpponentOrSelf(P, src) { const list = G.players.filter(x => !x.out); const i = await askMode(P, `${src.card.name}: target player`, list.map(x => x.name)); return list[i]; }

// Gain control: until end of turn (src null) or for as long as src stays under its controller's control (Kellogg)
function pipSteal(P, x, src) {
    if (x.owner === P.i || !onBf(x.uid)) return;
    pull(G.players[x.owner].bf, x); x.realOwner = x.realOwner ?? x.owner; x.owner = P.i; x.tapped = false; P.bf.push(x);
    if (src) { x.pipHeldBy = { uid: src.uid, who: P.i }; x.sick = true; } else { x.stolenTurn = G.turn; x.tkw.push('haste'); }
    log(`${P.name} ${you(P) ? 'gain' : 'gains'} control of ${x.card.name}${src ? ` for as long as ${you(P) ? 'you control' : 'they control'} ${src.card.name}` : ' until end of turn'}.`);
}
{
    const back = () => { if (!G || !G.players) return; allPerms().filter(x => x.pipHeldBy).forEach(x => { const h = x.pipHeldBy; const ok = G.players[h.who].bf.some(s => s.uid === h.uid); if (!ok && x.realOwner !== undefined) { pull(G.players[x.owner].bf, x); x.owner = x.realOwner; x.pipHeldBy = null; G.players[x.owner].bf.push(x); log(`${x.card.name} returns to ${G.players[x.owner].name}.`); } }); };
    const sb = sba; sba = function () { const r = sb.apply(this, arguments); back(); return r; };
}

{
    const sbf = staticBuffs;
    staticBuffs = function (o) {
        const b = sbf.apply(this, arguments);
        if (!G || !o || !o.card || !isCreature(o)) return b;
        if (/Legendary/.test(o.card.type) && hasType(o, 'Human') && permsBy('pipLegHumanIndestr', x => !!Rx(x).pipLegHumanIndestr && !lostAbilities(x)).some(x => x.owner === o.owner)) b.kw.push('indestructible');
        return b;
    };
    const f2 = fire;
    fire = function (ev, ctx) {
        const r = f2.apply(this, arguments);
        if (ev === 'enters' && ctx && ctx.o && isCreature(ctx.o) && /Legendary/.test(ctx.o.card.type) && !Rx(ctx.o).pipExploit && permsBy('pipExploitGrant', x => !!Rx(x).pipExploitGrant && !lostAbilities(x)).some(x => x.owner === ctx.o.owner && x !== ctx.o)) {
            const P = G.players[ctx.o.owner]; (G.trigQ = G.trigQ || []).push({ P, o: ctx.o, effects: [cmd('pip_exploit')] });
        }
        return r;
    };
}
