// Spellslinger Duels - engine pieces for Antigravity trial rules round ag1 (2026-11-28).
// Wordings live in spellslinger/rules/ag1.js. All CMD ids start with ag1_.
// No random numbers in AI or talk code; human choices always prompt via askYes / pickCard.
'use strict';

const ag1Human = P => (window.__AG1H ? !P.isAI : !(P.isAI || AUTOPLAY));

// ---- Chained engine hooks ----
{
    // Phantom damage prevention: prevent damage to ~ and remove a +1/+1 counter from ~
    const baseDamage = damage;
    damage = function (target, n, src) {
        if (n > 0 && target && target.uid !== undefined && onBf(target.uid) && G && G.noPrevent !== G.turn) {
            const r = Rx(target);
            if (r && r.ag1Phantom && !lostAbilities(target)) {
                log(`${n} damage to ${target.card.name} is prevented.`);
                if (target.counters > 0) {
                    target.counters--;
                    log(`A +1/+1 counter is removed from ${target.card.name} (${target.counters} left).`);
                    sba();
                }
                return;
            }
        }
        return baseDamage.apply(this, arguments);
    };

    // Activated ability precondition: ag1_gyBottom requires at least 1 card in your graveyard
    const baseCanActivate = canActivate;
    canActivate = function (P, o, a) {
        if (a && a.effects && a.effects.some(e => e.id === 'ag1_gyBottom') && (!P || !P.gy || !P.gy.length)) return false;
        return baseCanActivate.apply(this, arguments);
    };
}

Object.assign(CMD, {
    // 1. Learn (CR 701.45 — no sideboard: optional rummage, discard a card to draw a card)
    async ag1_learn(P, e, t, src) {
        if (!P.hand.length) { log(`${P.name} learns (hand is empty).`); return; }
        let discard = null;
        if (ag1Human(P)) {
            const yes = await askYes(P, `${src ? src.card.name : 'Learn'}: discard a card to draw a card?`, { card: src && src.card });
            if (yes) discard = await pickCard(P, P.hand, 'Learn: choose a card to discard', { required: false });
        } else {
            // Deterministic AI rule: rummage if hand has a spare land with 5+ lands on board, or a card with cmc > available mana + 3
            const lands = P.bf.filter(x => /\bLand\b/.test(x.card.type)).length;
            const avail = availableMana(P);
            const cands = P.hand.slice().sort((a, b) => aiKeepValue(P, a) - aiKeepValue(P, b));
            const worst = cands[0];
            if (worst && ((lands >= 5 && /\bLand\b/.test(worst.card.type)) || (!/\bLand\b/.test(worst.card.type) && (worst.card.cmc || 0) > avail + 3))) {
                discard = worst;
            }
        }
        if (!discard) { log(`${P.name} declines to discard (Learn).`); return; }
        pull(P.hand, discard);
        P.gy.push(discard);
        discard.discardTurn = G.turn;
        noteDiscard(P, 1);
        log(`${P.name} ${you(P) ? 'discard' : 'discards'} ${discard.card.name} and ${you(P) ? 'draw' : 'draws'} a card (Learn).`);
        drawCards(P, 1);
    },

    // 3. Incubate N (CR 701.51): create an Incubator artifact token with N +1/+1 counters and "{2}: Transform ~."
    ag1_incubate(P, e, t, src) {
        const n = Math.max(0, Number.isFinite(Number(e.n)) ? Number(e.n) : 1);
        const copies = typeof tokenMult === 'function' ? tokenMult(P) : 1;
        for (let k = 0; k < copies; k++) {
            const card = {
                id: `tok:incubator:${Date.now()}:${k}`,
                name: 'Incubator',
                fullName: 'Incubator',
                cost: '',
                cmc: 0,
                type: 'Token Artifact — Incubator',
                text: '{2}: Transform ~.',
                colors: [],
                ci: [],
                img: '',
                imgS: ''
            };
            const tok = makeObj(card, P.i);
            tok.token = true;
            putOntoBattlefield(P, tok);
            tok.counters = n;
            log(`${P.name} ${you(P) ? 'incubate' : 'incubates'} ${n} (Incubator token with ${n} +1/+1 counter${n === 1 ? '' : 's'}).`);
        }
    },

    // Transform an Incubator token into a 0/0 Phyrexian artifact creature keeping its +1/+1 counters
    ag1_transformIncubator(P, e, t, src) {
        if (!src || !onBf(src.uid)) return;
        if (/\bCreature\b/.test(src.card.type)) return;
        if (src.incubatorN) return CMD.incubatorTransform(P, e, t, src); // Sunfall's token keeps its number apart: without this it became a 0/0 and died
        src.card = Object.assign({}, src.card, {
            name: 'Phyrexian',
            fullName: 'Phyrexian',
            type: 'Token Artifact Creature — Phyrexian',
            text: '',
            power: '0',
            toughness: '0'
        });
        log(`${P.name}'s Incubator transforms into a 0/0 Phyrexian artifact creature (${pow(src)}/${tou(src)}).`);
        sba();
    },

    // 4. {M}: Put target card from your graveyard on the bottom of your library.
    async ag1_gyBottom(P, e, t, src) {
        if (!gsT(P.gy).length) return;
        let pick = null;
        if (ag1Human(P)) {
            pick = (await pickCard(P, gsT(P.gy), `${src ? src.card.name : 'Graveyard'}: put a card on the bottom of your library`, { required: true })) || gsT(P.gy)[0];
        } else {
            // Deterministic AI rule: save the highest-value nonland card (or first card)
            pick = gsT(P.gy).slice().sort((a, b) => (/\bLand\b/.test(a.card.type) - /\bLand\b/.test(b.card.type)) || ((b.card.cmc || 0) - (a.card.cmc || 0)))[0];
        }
        if (!pick) return;
        pull(P.gy, pick);
        P.library.unshift(pick);
        log(`${P.name} ${you(P) ? 'put' : 'puts'} ${pick.card.name} from graveyard onto the bottom of ${you(P) ? 'your' : 'their'} library.`);
    },

    // 5. Exile target artifact or creature an opponent controls until ~ leaves the battlefield.
    ag1_exileArtCreat(P, e, t, src) {
        const x = t && t.o;
        if (!x || !onBf(x.uid) || !src || !onBf(src.uid)) return;
        leaveBattlefield(x, 'exile');
        const X = G.players[x.owner];
        if (X && X.exile.includes(x)) x.exiledBy = src.uid;
        log(`${src.card.name} exiles ${x.card.name} until ${src.card.name} leaves the battlefield.`);
    },

    // 6. False Demise / Fool's Demise / Minion's Return: when enchanted creature dies, return it under your control
    ag1_falseDemise(P, e, t, src) {
        const dead = G.ctxObj;
        if (!dead || dead.token) return;
        const ownerP = G.players[dead.realOwner ?? dead.owner];
        if (!ownerP || !ownerP.gy.includes(dead)) return;
        pull(ownerP.gy, dead);
        dead.realOwner = dead.realOwner ?? dead.owner;
        dead.owner = P.i;
        putOntoBattlefield(P, dead);
        log(`${dead.card.name} returns to the battlefield under ${P.name}'s control (${src ? src.card.name : 'aura'}).`);
    },

    // 7. Kaladesh Energy attacker: you may pay {E}{E} -> put a +1/+1 counter on ~
    async ag1_atkEnergyPlus(P, e, t, src) {
        const cost = e.n || 2;
        if (!src || !onBf(src.uid) || (P.energy || 0) < cost) return;
        const pay = ag1Human(P)
            ? await askYes(P, `${src.card.name}: pay ${cost} energy for a +1/+1 counter?`, { card: src.card })
            : true;
        if (!pay) return;
        P.energy -= cost;
        src.counters = (src.counters || 0) + 1;
        log(`${P.name} ${you(P) ? 'pay' : 'pays'} ${cost} energy: ${src.card.name} gets a +1/+1 counter.`);
    },

    // 8. Kaladesh Energy attacker: you may pay {E}{E} -> create a 1/1 colorless Servo artifact creature token
    async ag1_atkEnergyServo(P, e, t, src) {
        const cost = e.n || 2;
        if ((P.energy || 0) < cost) return;
        const pay = ag1Human(P)
            ? await askYes(P, `${src ? src.card.name : 'Trigger'}: pay ${cost} energy to create a 1/1 Servo token?`, { card: src && src.card })
            : true;
        if (!pay) return;
        P.energy -= cost;
        await applyEffect(P, { t: 'token', n: 1, p: 1, q: 1, name: 'colorless Servo', artifact: true, kw: [] }, null, src);
        log(`${P.name} ${you(P) ? 'pay' : 'pays'} ${cost} energy to create a 1/1 Servo token.`);
    }
});
