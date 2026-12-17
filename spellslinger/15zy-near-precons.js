// Spellslinger Duels - engine handlers for high-leverage near-ready precon blockers (2026-12-12).
// Wordings: rules/near-precons.js. CMD ids start with np_.

TRIG_FN.np_rackUpkeep = (o, ctx) => !!ctx.P && o.npRackTarget !== undefined && ctx.P.i === o.npRackTarget;
TRIG_FN.np_myNoncreature = (o, ctx) => !!ctx.P && ctx.P.i === o.owner && !!ctx.o && Rx(ctx.o).kind !== 'creature';

(function () {
    const wc = wardCheck;
    wardCheck = function (P, target, name) {
        const ok = wc.apply(this, arguments);
        if (!ok || !target || !target.o || target.o.owner === P.i || lostAbilities(target.o)) return ok;
        const life = Rx(target.o).npWardLife;
        if (!life) return ok;
        if (P.life <= life) { log(`${name} is countered by ward - ${P.name} can't pay ${life} life.`); return false; }
        P.life -= life;
        fire('loseLife', { P, n: life });
        log(`${P.name} ${you(P) ? 'pay' : 'pays'} ${life} life for ward on ${target.o.card.name}.`);
        sba();
        return true;
    };
})();

Object.assign(CMD, {
    // Symbiosis: Two target creatures each get +2/+2 until end of turn.
    async np_symbiosis(P, e, t, src) {
        const all = allPerms().filter(x => isCreature(x) && canTarget(P, x));
        if (all.length < 2) return;
        const mine = all.filter(x => x.owner === P.i).sort((a, b) => pow(b) - pow(a));
        let picks = [];
        if (P.isAI || AUTOPLAY) {
            picks = [...mine, ...all.filter(x => x.owner !== P.i)].slice(0, 2);
        } else {
            const c1 = await pickCard(P, all, `${src.card.name}: choose first creature (+2/+2)`, { required: true }) || all[0];
            const rest = all.filter(x => x !== c1);
            const c2 = await pickCard(P, rest, `${src.card.name}: choose second creature (+2/+2)`, { required: true }) || rest[0];
            picks = [c1, c2].filter(Boolean);
        }
        picks.forEach(c => { c.tp += 2; c.tq += 2; });
        log(`${picks.map(c => c.card.name).join(' and ')} each get +2/+2 until end of turn.`);
    },

    // Flameblast Dragon: Whenever ~ attacks, you may pay {X}{R}. If you do, it deals X damage to any target.
    async np_flameblast(P, e, t, src) {
        const avail = typeof availableManaCount === 'function' ? availableManaCount(P) : P.bf.filter(x => !x.tapped && Rx(x).mana).length;
        if (avail < 2) return;
        const maxX = Math.max(0, avail - 1);
        let x = 0;
        if (P.isAI || AUTOPLAY) {
            x = maxX;
        } else {
            const ans = await askNumber(P, `${src.card.name}: pay {X}{R} to deal X damage to any target? (0 to skip)`, 0, maxX, maxX);
            if (!ans || ans <= 0) return;
            x = Math.min(maxX, ans);
        }
        if (x <= 0) return;
        const cost = parseCost(`{${x}}{R}`);
        const plan = planPayment(P, cost); // (canPay and payMana take a spell, not a cost: this called them with a bare cost and threw)
        if (!plan) return;
        plan.forEach(s2 => tapSource(P, s2));
        log(`${P.name} ${you(P) ? 'pay' : 'pays'} {${x}}{R} for ${src.card.name}.`);
        const tgt = await chooseTarget(P, { t: 'dmg', n: x, target: 'any' }, src, false);
        if (!tgt) return;
        if (tgt.p) { damage(tgt.p, x, src); log(`${src.card.name} deals ${x} damage to ${tgt.p.name}.`); }
        else if (tgt.o && onBf(tgt.o.uid)) { damage(tgt.o, x, src); log(`${src.card.name} deals ${x} damage to ${tgt.o.card.name}.`); }
    },

    // Bolrac-Clan Crusher: {T}, Remove a +1/+1 counter from a creature you control: ~ deals 2 damage to any target.
    async np_bolrac(P, e, t, src) {
        const pool = P.bf.filter(x => isCreature(x) && (x.counters || 0) > 0);
        if (!pool.length) { log(`${src.card.name}: no +1/+1 counter to remove.`); return; }
        const from = (P.isAI || AUTOPLAY)
            ? pool.slice().sort((a, b) => b.counters - a.counters)[0]
            : (await pickCard(P, pool, `${src.card.name}: remove a +1/+1 counter from a creature you control`, { required: true })) || pool[0];
        if (!from || !(from.counters > 0)) return;
        from.counters--;
        const tgt = t || await chooseTarget(P, { t: 'dmg', n: 2, target: 'any' }, src, false);
        if (!tgt) return;
        if (tgt.p) { damage(tgt.p, 2, src); log(`${src.card.name} deals 2 damage to ${tgt.p.name}.`); }
        else if (tgt.o && onBf(tgt.o.uid)) { damage(tgt.o, 2, src); log(`${src.card.name} deals 2 damage to ${tgt.o.card.name}.`); }
    },

    // Concussive Bolt: 4 damage to target player/planeswalker + Metalcraft: creatures they control can't block this turn.
    async np_concussive(P, e, t, src) {
        const foesList = foes(P);
        if (!foesList.length) return;
        let F = foesList[0];
        if (foesList.length > 1) {
            F = (P.isAI || AUTOPLAY)
                ? foesList.slice().sort((a, b) => a.life - b.life)[0]
                : foesList[await askMode(P, `${src.card.name}: choose target player`, foesList.map(x => x.name))] || foesList[0];
        }
        damage(F, 4, src);
        log(`${src.card.name} deals 4 damage to ${F.name}.`);
        const arts = P.bf.filter(x => hasType(x, 'Artifact')).length;
        if (arts >= 3) {
            F.bf.filter(isCreature).forEach(c => c.tkw.push('cantblock'));
            log(`Metalcraft: ${F.name}'s creatures can't block this turn.`);
        }
    },

    // The Rack: choose an opponent on entry; on their upkeep, deal max(0, 3 - hand.length) damage.
    async np_rackChoose(P, e, t, src) {
        const foesList = foes(P);
        if (!foesList.length) return;
        let F = foesList[0];
        if (foesList.length > 1) {
            F = (P.isAI || AUTOPLAY)
                ? foesList.slice().sort((a, b) => a.hand.length - b.hand.length)[0]
                : foesList[await askMode(P, `${src.card.name}: choose an opponent`, foesList.map(x => x.name))] || foesList[0];
        }
        src.npRackTarget = F.i;
        log(`${src.card.name} chooses ${F.name}.`);
    },
    np_rackDmg(P, e, t, src) {
        const F = G.players[src.npRackTarget];
        if (!F || F.out) return;
        const dmg = Math.max(0, 3 - F.hand.length);
        if (dmg > 0) {
            damage(F, dmg, src);
            log(`${src.card.name} deals ${dmg} damage to ${F.name} (${F.hand.length} card${F.hand.length === 1 ? '' : 's'} in hand).`);
        }
    },

    // Into the Wilds: upkeep, look at top card; if land, may put onto battlefield.
    async np_wilds(P, e, t, src) {
        const top = P.library[P.library.length - 1];
        if (!top) return;
        if (/\bLand\b/.test(top.card.type || '')) {
            const yes = (P.isAI || AUTOPLAY) ? true : await askYes(P, `${src.card.name}: put ${top.card.name} onto the battlefield?`, { card: top.card });
            if (yes) {
                P.library.pop(); resetObj(top); P.bf.push(top);
                fire('landfall', { o: top });
                log(`${P.name} puts ${top.card.name} onto the battlefield (${src.card.name}).`);
                return;
            }
        }
        const pub = `${P.name} looks at the top card of their library (${src.card.name}).`;
        const own = `${P.name} looks at ${top.card.name} on top of the library (${src.card.name}).`;
        if (typeof logFor === 'function') logFor(P, own, pub); else log(you(P) ? own : pub);
    },

    // Ray of Command: untap target opponent creature, gain control + haste until EOT; tap when control ends.
    np_rayOfCommand(P, e, t, src) {
        const c = t && t.o;
        if (!c || !onBf(c.uid) || c.owner === P.i) return;
        const origOwner = c.owner;
        c.tapped = false;
        giveControl(c, P);
        c.tkw.push('haste');
        log(`${P.name} gains control of ${c.card.name} until end of turn (haste).`);
        (G.endQ = G.endQ || []).push({
            fn: () => {
                if (onBf(c.uid) && c.owner === P.i) {
                    const backTo = G.players[origOwner];
                    if (backTo && !backTo.out) giveControl(c, backTo);
                    c.tapped = true;
                    log(`${c.card.name} returns to ${backTo ? backTo.name : 'its owner'} tapped.`);
                }
            }
        });
    },

    // Renewing Touch: shuffle any number of target creature cards from your graveyard into your library.
    async np_renewingTouch(P, e, t, src) {
        const pool = P.gy.filter(x => /\bCreature\b/.test(x.card.type || ''));
        if (!pool.length) { shuffle(P.library); return; }
        let chosen = [];
        if (P.isAI || AUTOPLAY) {
            chosen = pool.slice();
        } else {
            const left = pool.slice();
            while (left.length) {
                const pick = await pickCard(P, left, `${src.card.name}: choose a creature card to shuffle in (Cancel when done)`, { optional: true });
                if (!pick) break;
                chosen.push(pick); pull(left, pick);
            }
        }
        chosen.forEach(c => { pull(P.gy, c); resetObj(c); P.library.push(c); });
        shuffle(P.library);
        if (chosen.length) log(`${P.name} shuffles ${chosen.length} creature card${chosen.length === 1 ? '' : 's'} from graveyard into library.`);
    },

    // Ovika, Enigma Goliath: create X 1/1 red Phyrexian Goblin tokens with haste until EOT (X = spell's mana value)
    np_ovika(P, e, t, src) {
        const castObj = G.ctxRaw && G.ctxRaw.o;
        const mv = castObj && castObj.card ? (Number(castObj.card.cmc) || 0) + (Number(castObj.xVal) || 0) : 0;
        if (mv <= 0) return;
        const n = mv * (typeof tokenMult === 'function' ? tokenMult(P) : 1);
        const created = [];
        for (let i = 0; i < n; i++) {
            const tok = ffToken(P, 'Phyrexian Goblin', 'Token Creature — Phyrexian Goblin', 1, 1, '', ['R']);
            if (tok) { tok.tkw.push('haste'); created.push(tok); }
        }
        if (created.length) {
            if (typeof tokenMade === 'function') tokenMade(P);
            log(`${src.card.name} creates ${created.length} 1/1 red Phyrexian Goblin creature token${created.length === 1 ? '' : 's'} with haste.`);
        }
    }
});
