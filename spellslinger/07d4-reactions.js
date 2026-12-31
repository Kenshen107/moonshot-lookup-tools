// =====================================================================
// Reactions (2026-11-18, owner: more dialogue that invokes emotion): the bots comment on their own game too - going first, low life, a nearly empty library,
// the commander arriving, a huge spell, a big swing, a sweeper, an infinite-mana loop - and every few turns something small in whatever mood they are in.
// The lines are in 07d3e-voices-reactions.js. Like the rest of the talk there are no random numbers, and nothing is said in autoplay, the lab or games on one device.
// =====================================================================
const reactFirst = n => String(n || '').split(',')[0];
function reactTurn(P) {
    if (!G || !P || !P.isAI || P.out || G.players.length < 3) return;
    if (G.turn === 1 && G.active === P.i && !P.rFirst) { P.rFirst = true; say(P, 'goFirst', 'cheerful', {}, 'goFirst'); }
    if (P.life <= 15 && !P.rLow1) { P.rLow1 = true; say(P, 'lowLife', 'worried', { life: P.life }, 'lowLife'); }
    if (P.life <= 6 && !P.rLow2) { P.rLow2 = true; say(P, 'nearDeath', 'nervous', { life: P.life }, 'nearDeath'); }
    if (P.library.length <= 10 && !P.rDeck) { P.rDeck = true; say(P, 'deckLow', 'worried', { n: P.library.length }, 'deckLow'); }
    // a small remark every eighth turn or so, in the mood the bot is in
    if (G.turn > 4 && (G.turn + P.i * 3) % 8 === 0) {
        const m = typeof saltyMood === 'function' && saltyMood(P) ? 'salty' : (typeof botMood === 'function' ? botMood(P).mood : 'calm');
        const mood = ['cheerful', 'worried', 'smug', 'salty'].includes(m) ? m : (m === 'nervous' || m === 'angry' ? 'worried' : 'calm');
        say(P, 'idle', mood, { n: G.players.filter(X => !X.out).length }, 'idle');
    }
}
{
    const bts = banterTurnStart;
    banterTurnStart = function (P) {
        const r = bts.apply(this, arguments);
        try { reactTurn(P); } catch (err) { /* talk never breaks a game */ }
        return r;
    };
    const f = fire;
    fire = function (ev, ctx) {
        try {
            if (G && !G.over && G.players.length > 2 && ctx) {
                if (ev === 'cast' && ctx.P && ctx.P.isAI && ctx.o) {
                    const P = ctx.P, c = ctx.o.card;
                    if (ctx.o.isCommander && !P.rCmd) { P.rCmd = true; say(P, 'cmdCast', 'cheerful', { card: reactFirst(c.name) }, 'cmdCast'); }
                    else if (((c.cmc || 0) >= 7 || (ctx.o.xVal || 0) >= 6) && !/\bLand\b/.test(c.type || '')) say(P, 'selfBig', 'smug', { card: reactFirst(c.name), n: c.cmc || ctx.o.xVal }, 'selfBig');
                }
                if (ev === 'attacks' && ctx.list && ctx.list.length >= 4) {
                    const P = G.players[ctx.list[0].owner];
                    if (P && P.isAI) say(P, 'swing', 'determined', { n: ctx.list.length }, 'swing');
                }
            }
        } catch (err) { /* talk never breaks a game */ }
        return f.apply(this, arguments);
    };
    const ae = applyEffect;
    applyEffect = async function (P, e) {
        const r = await ae.apply(this, arguments);
        try { if (G && !G.over && G.players.length > 2 && e && e.t === 'wipe' && P && P.isAI && /creature/.test(e.what || 'creature')) say(P, 'wrathCast', 'smug', {}, 'wrathCast'); } catch (err) { /* talk never breaks a game */ }
        return r;
    };
}

// =====================================================================
// Table talk, second round (docs/bot-table-talk-and-politics-spec.md, from 127 real Commander games). Pods only, no random numbers,
// nothing in autoplay, the lab, a dry run or a game on one device. botSay's own cooldowns keep any one line rare.
// =====================================================================
const tableTalk = () => !!G && !G.over && G.players.length > 2 && !AUTOPLAY && !(typeof window !== 'undefined' && (window.__LAB || window.__DRY)) && !(G.hotseat && !G.hotseat.live && !G.hotseat.theater);
const reactState = () => (G.react = G.react || {});
// The bot that speaks: the first one in turn order after `from` that isn't one of `not`
const reactBot = (from, ...not) => G.players.map((_, k) => G.players[(from + k) % G.players.length]).find(P => P.isAI && !P.out && !not.includes(P));
const sayNm = X => (you(X) ? 'you' : who(X));
// Hit or targeted while somebody else is clearly the bigger board
function reactLookThere(att, def) {
    if (!def || !def.isAI || def.out || att === def || G.arch === def.i || def._betrayedTurn === G.turn || ((def.grudge && def.grudge[att.i]) || 0) >= 6) return;
    const big = G.players.filter(X => X !== att && X !== def && !X.out).sort((a, b) => podThreat(b) - podThreat(a) || a.i - b.i)[0];
    if (big && podThreat(big) >= podThreat(def) + 3) say(def, 'lookThere', 'annoyed', { foe: sayNm(big) }, 'lookThere');
}
// Called by 07i-table-sense.js when open mana holds an attacker back
function reactOpenMana(P, D) { if (tableTalk() && P && P.isAI && D) say(P, 'openMana', 'scheming', { foe: sayNm(D) }, 'openMana'); }
// Things that change without a hook of their own: the crown, and an attacker lost to the person's trick
function reactSweep() {
    const R = reactState();
    if (G.monarch != null && G.monarch !== R.monarch) { R.monarch = G.monarch; const M = G.players[G.monarch]; if (M && M.isAI) say(M, 'monarchTake', 'smug', {}, 'monarchTake'); }
    const T = R.trick;
    if (T && (T.turn !== G.turn || T.atk.some(u => !onBf(u)))) {
        R.trick = null;
        if (T.turn === G.turn) say(G.players[T.owner], 'respectPlay', 'impressed', { foe: sayNm(G.players[T.by]) }, 'respectPlay');
    }
}
function reactEvent(ev, ctx) {
    if (ev === 'cast' && ctx.P && ctx.o) {
        const P = ctx.P, o = ctx.o, c = o.card, name = reactFirst(c.name);
        if (/\bLand\b/.test(c.type || '')) return;
        if (P.isAI && G.active === P.i && P.rEmpty === G.turn && !P.hand.length) say(P, 'topDeck', 'cheerful', { card: name }, 'topDeck');
        const scary = (c.cmc || 0) >= 6 || engineKind(o) || answerOnSight(o) || (Rx(o).spell || []).some(e => e.t === 'wipe');
        if (scary) {
            const none = X => !X.hand.some(h => (Rx(h).kind === 'instant' || Rx(h).flash) && canPay(X, h));
            const caller = G.players.find(X => X.isAI && !X.out && X !== P && none(X));
            if (caller) say(caller, 'stackCall', 'worried', { card: name }, 'stackCall');
        }
        // the person's instant aimed into a bot's attack: remember which attackers it could cost
        const t = ctx.target && ctx.target.o, A = G.players[G.active];
        if (!P.isAI && Rx(o).kind === 'instant' && t && A && A.isAI && A !== P && (G.attackers || []).length) {
            const atk = G.attackers.includes(t.uid) ? [t.uid] : G.attackers.filter(u => ((G.blocks || {})[u] || []).includes(t.uid));
            if (atk.length) reactState().trick = { turn: G.turn, by: P.i, owner: A.i, atk };
        }
    }
    if (ev === 'attacks' && ctx.list && ctx.list.length) {
        const o = ctx.list.find(x => G.players[x.owner].isAI && isGoaded(x) && goadersOf(x).size);
        if (o) say(G.players[o.owner], 'goaded', 'annoyed', { foe: sayNm(G.players[[...goadersOf(o)][0]]) }, 'goaded');
    }
}
function reactNewTurn(P) {
    const R = reactState(), last = R.last == null ? null : G.players[R.last];
    R.last = P.i;
    if (!P.hand.length) P.rEmpty = G.turn; // before the draw: whatever it casts now came off the top
    // the player everybody is worried about passed with nothing untapped (this runs before the next untap step)
    if (last && last !== P && !last.out && G.arch === last.i && last.bf.filter(o => Rx(o).mana).length >= 3 && tsOpenMana(last) === 0) {
        const X = reactBot(P.i, last);
        if (X) say(X, 'tappedOut', 'scheming', { foe: sayNm(last) }, 'tappedOut');
    }
    reactSweep();
}
{
    const quietly = fn => { try { if (tableTalk()) fn(); } catch (err) { /* talk never breaks a game */ } };
    const bts = banterTurnStart;
    banterTurnStart = function (P) { const r = bts.apply(this, arguments); quietly(() => reactNewTurn(P)); return r; };
    const f = fire;
    fire = function (ev, ctx) {
        quietly(() => { if (ctx) reactEvent(ev, ctx); });
        const r = f.apply(this, arguments);
        quietly(reactSweep);
        return r;
    };
    const pa = politicsAttacked;
    politicsAttacked = function (att, def, n, list) {
        quietly(() => {
            if (!att || !def) return;
            const power = (list || []).reduce((a, o) => a + Math.max(0, pow(o)), 0);
            if (att.isAI && list && G.turn <= 5 && power <= 3 && topLife(def) && ((att.grudge && att.grudge[def.i]) || 0) < 6) say(att, 'atkPolite', 'calm', { foe: sayNm(def), n: def.life }, 'atkPolite');
            reactLookThere(att, def);
        });
        return pa.apply(this, arguments); // said first, so this takes the place of the plain "ow" when it applies
    };
    const pt = politicsTargeted;
    politicsTargeted = function (P, victim) { quietly(() => { if (P && victim) reactLookThere(P, victim); }); return pt.apply(this, arguments); };
    const dmg = damage;
    damage = function (target) {
        const r = dmg.apply(this, arguments);
        quietly(() => {
            if (!target || target.life === undefined || target.out || target.rCmdWarn || !((target.cmdDmg || 0) >= 14)) return;
            const X = reactBot(target.i + 1, target);
            if (X) { target.rCmdWarn = true; say(X, 'cmdDmgWarn', 'worried', { foe: sayNm(target), n: target.cmdDmg }, 'cmdDmgWarn'); }
        });
        return r;
    };
    const re = resolveEffects;
    resolveEffects = async function (P, effects, presetTarget, source) {
        quietly(() => {
            const e = (effects || []).find(x => x && x.unless);
            if (!e || !P || !P.isAI || !source || source.uid === undefined || !onBf(source.uid)) return; // a tax trigger on the battlefield
            const n = e.unless === 'pow' ? Math.max(0, pow(source)) : e.unless, Q = opp(P);
            if (n && Q && Q !== P) say(P, 'taxAsk', 'smug', { foe: sayNm(Q), n }, 'taxAsk');
        });
        return re.apply(this, arguments);
    };
    const cs = castSpell;
    castSpell = async function (P, o) {
        const top = G && G.stack && G.stack[G.stack.length - 1];
        const r = await cs.apply(this, arguments);
        quietly(() => {
            if (!r || !P || !P.isAI || !o) return;
            const spell = Rx(o).spell || [], counter = spell.some(e => e.t === 'counter'), fog = spell.some(e => e.t === 'fog'), trick = Rx(o).kind === 'instant' && (G.attackers || []).length > 0 && spell.some(e => e.t === 'pump');
            if (!counter && !fog && !trick) return;
            if (top && top.P && top.P !== P && top.o && top.o.card) say(P, 'inResponse', 'determined', { card: reactFirst(top.o.card.name) }, 'inResponse');
            else if (fog || trick) say(P, 'gotcha', 'determined', {}, 'inResponse');
        });
        return r;
    };
    const be = banterEnd;
    banterEnd = function (winner) {
        const r = be.apply(this, arguments);
        try {
            const X = r && !(typeof window !== 'undefined' && window.__LAB) && G.players.filter(P => P.isAI && P.char && P.i !== winner).slice(-1)[0];
            const line = X && pickLine(X, 'gg', {});
            if (line) r.html = r.html.replace('<div class="talk-report">', `<div class="talk-report"><p class="note">${esc(who(X))}: "${esc(line)}"</p>`);
        } catch (err) { /* talk never breaks a game */ }
        return r;
    };
}
