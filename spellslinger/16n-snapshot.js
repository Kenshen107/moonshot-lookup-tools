// Spellslinger Duels - Server-authoritative snapshot redaction & client replica (Phase 1, 2026-12-12)
// Design: docs/spellslinger-hidden-info-redesign.md
//
// Loaded by both the browser client and the headless server engine host.
// Core rule: ALLOW-LIST ONLY. Any field not explicitly listed as public is never sent to another seat.
// Hidden cards (opponent hands, libraries, face-down exile, face-down permanents) become opaque
// placeholders carrying no card id, name, image, cost, text, or order-leaking uid.

const BACK_CARD = {
    id: 'hidden-back', name: 'Card', fullName: 'Card', cost: '', cmc: 0,
    type: 'Card', text: '', colors: [], ci: [], img: null, imgS: null, legal: {}
};

const FACE_DOWN_CARD = {
    id: 'face-down', name: 'Face-down creature', fullName: 'Face-down creature', cost: '', cmc: 0,
    type: 'Creature', power: '2', toughness: '2', text: '', colors: [], ci: [], img: null, imgS: null, legal: {}
};

// ---- Reveal API (Section 6 of redesign plan) ----
// Marks one or more card objects as visible to specific seats (or 'all') until 'zone' | 'turn' | 'permanent'.
function reveal(cards, toSeats, until = 'zone') {
    const list = Array.isArray(cards) ? cards : [cards];
    const seats = toSeats === 'all' ? 'all' : [...new Set([].concat(toSeats).map(Number).filter(Number.isInteger))];
    const turn = typeof G !== 'undefined' && G ? G.turn : 0;
    for (const o of list) {
        if (!o || typeof o !== 'object') continue;
        if (!o.revealedTo) o.revealedTo = { seats: seats === 'all' ? 'all' : seats.slice(), until, turn };
        else if (seats === 'all' || o.revealedTo.seats === 'all') o.revealedTo = { seats: 'all', until, turn };
        else o.revealedTo = { seats: [...new Set([...o.revealedTo.seats, ...seats])], until, turn };
    }
}

function isRevealedTo(o, seat, game) {
    if (!o) return false;
    if (o.owner === seat) return true;
    const rev = o.revealedTo;
    if (rev) {
        const gTurn = game ? game.turn : (typeof G !== 'undefined' && G ? G.turn : 0);
        if (rev.until === 'turn' && rev.turn !== gTurn) return false;
        if (rev.seats === 'all' || (Array.isArray(rev.seats) && rev.seats.includes(seat))) return true;
    }
    // Telepathy-style static: if any permanent on the battlefield reveals opponents' hands
    if (game && game.players && game.players[o.owner] && (game.players[o.owner].hand || []).includes(o)) {
        const allBf = game.players.flatMap(P => P.bf || []);
        if (allBf.some(p => p.owner !== o.owner && typeof Rx === 'function' && (Rx(p).telepathy || Rx(p).revealHands) && !(typeof lostAbilities === 'function' && lostAbilities(p)))) return true;
    }
    return false;
}

// ---- Per-seat log redaction (Section 6) ----
// logFor(P, ownerText, publicText): records a structured log entry where seat P.i sees ownerText
// and every other seat sees publicText (never naming hidden cards to opponents).
let _logSeq = 1;
function logFor(P, ownerText, publicText) {
    if (typeof G === 'undefined' || !G) return;
    const seat = P && typeof P.i === 'number' ? P.i : (typeof P === 'number' ? P : -1);
    const entry = { id: _logSeq++, public: String(publicText || ''), forSeat: seat >= 0 ? { [seat]: String(ownerText || publicText || '') } : {} };
    if (typeof log === 'function') log(entry);
    else { G.log = G.log || []; G.log.push(entry); }
}

function redactLogEntry(entry, seat) {
    if (typeof entry === 'string') return entry;
    if (!entry || typeof entry !== 'object') return '';
    if (entry.forSeat && Object.prototype.hasOwnProperty.call(entry.forSeat, seat)) return entry.forSeat[seat];
    if (typeof entry.public === 'string') return entry.public;
    if (typeof entry.text === 'string') return entry.text;
    return '';
}

// ---- Allow-lists for public card and object fields ----
const SNAP_CARD_FIELDS = ['id', 'name', 'fullName', 'cost', 'cmc', 'type', 'power', 'toughness', 'loyalty', 'defense', 'text', 'colors', 'ci', 'img', 'imgS', 'layout', 'back'];
const SNAP_PERM_FIELDS = [
    'uid', 'owner', 'tapped', 'sick', 'counters', 'dmg', 'tp', 'tq', 'attachedTo',
    'token', 'isCommander', 'cmdSlot', 'atkTo', 'attackPW', 'skipUntap', 'level',
    'prepared', 'crewed', 'bestowed', 'faceDown', 'aegisBy', 'chosenColor',
    'chosenType', 'chosenCardType', 'chosenNumber', 'namedCard', 'ringBearer',
    'suspected', 'saddled', 'monstrous', 'renowned', 'enteredTurn', 'attackedTurn',
    'evoked', 'kicked', 'kickN', 'xVal', 'suspended', 'disturbed', 'transformed',
    'plotTurn', 'foretoldTurn', 'miracleTurn', 'madnessTurn', 'gyCastTurn', 'freeCast', 'playUntil',
    'advReady', 'warpedTurn', 'castAs', 'animated', 'permAnimated', 'impending',
    'enchOnly', 'artOnly', 'dt', 'addedTypes', 'tempSub', 'noAbilBy', 'jailedBy'
];
const SNAP_PLAYER_FIELDS = [
    'i', 'name', 'life', 'startLife', 'poison', 'energy', 'exp', 'rad', 'speed',
    'tax', 'out', 'isAI', 'aiStyle', 'aiLevel', 'landsPlayed', 'extraLandTurn', 'extraLandN',
    'mulligans', 'monarch', 'initiative', 'ringLevel', 'cityBlessing', 'keepPoolTurn',
    'dayNight', 'commanderUid', 'commanderUid2', 'noMoreSpellsTurn', 'silenced', 'flashTurn', 'flashNext'
];

function snapCard(card) {
    if (!card || typeof card !== 'object') return { ...BACK_CARD };
    const out = {};
    for (const k of SNAP_CARD_FIELDS) {
        if (card[k] === undefined) continue;
        if (k === 'back' && card.back && typeof card.back === 'object') out.back = snapCard(card.back);
        else if (Array.isArray(card[k])) out[k] = card[k].slice();
        else out[k] = card[k];
    }
    return out;
}

function snapObjPublic(o) {
    const out = { card: snapCard(o.card) };
    for (const k of SNAP_PERM_FIELDS) {
        if (o[k] !== undefined) out[k] = o[k];
    }
    if (o.ctr && typeof o.ctr === 'object') out.ctr = { ...o.ctr };
    if (Array.isArray(o.tkw) && o.tkw.length) out.tkw = o.tkw.slice();
    if (o.goaded && typeof o.goaded === 'object') out.goaded = { ...o.goaded };
    if (o.cmdDmg && typeof o.cmdDmg === 'object') out.cmdDmg = { ...o.cmdDmg };
    // The printed front face, when the object shows another one (a played land back, a transformed card): the card sheet's back-face
    // buttons for modal double-faced cards, adventures and split cards all look at o.front
    if (o.front && o.front !== o.card) out.front = snapCard(o.front);
    return out;
}

// Face-down permanent (morph, disguise, manifest): public combat/board stats only, NEVER fdCard or real identity
function snapObjFaceDown(o, seat, game) {
    if (isRevealedTo(o, seat, game)) {
        const full = snapObjPublic(o);
        if (o.fdCard) full.fdCard = snapCard(o.fdCard);
        return full;
    }
    const out = { card: { ...FACE_DOWN_CARD }, faceDown: true };
    for (const k of SNAP_PERM_FIELDS) {
        if (k === 'namedCard' || k === 'chosenColor' || k === 'chosenType' || k === 'chosenCardType') continue;
        if (o[k] !== undefined) out[k] = o[k];
    }
    if (o.ctr && typeof o.ctr === 'object') out.ctr = { ...o.ctr };
    if (Array.isArray(o.tkw) && o.tkw.length) out.tkw = o.tkw.slice();
    if (o.goaded && typeof o.goaded === 'object') out.goaded = { ...o.goaded };
    return out;
}

// Opaque placeholder for a hidden card in hand, library, or face-down exile: carries NO real uid, NO card id, NO name
function snapHiddenPlaceholder(owner, zoneTag, idx) {
    return {
        uid: -(owner * 100000 + (zoneTag === 'hand' ? 10000 : zoneTag === 'exile' ? 20000 : 30000) + idx + 1),
        owner,
        hidden: true,
        faceDown: zoneTag === 'exile' ? true : undefined,
        card: { ...BACK_CARD }
    };
}

function snapStackItem(it, seat, game) {
    if (!it || typeof it !== 'object') return null;
    const out = {
        id: it.id,
        kind: it.kind,
        name: it.name || (it.o && it.o.card ? it.o.card.name : ''),
        seat: it.P ? it.P.i : (it.seat !== undefined ? it.seat : -1),
        ability: !!it.ability,
        copy: !!it.copy,
        x: it.x
    };
    if (it.o) {
        const isFd = !!(it.o.fdCard || it.o.faceDown);
        out.o = isFd ? snapObjFaceDown(it.o, seat, game) : snapObjPublic(it.o);
        if (isFd && !isRevealedTo(it.o, seat, game)) out.name = 'Face-down spell';
    }
    if (it.target) {
        if (it.target.p) out.target = { seat: it.target.p.i };
        else if (it.target.o) {
            const to = it.target.o, tFd = !!(to.fdCard || to.faceDown) && !isRevealedTo(to, seat, game);
            out.target = { uid: to.uid, name: tFd ? 'Face-down creature' : (to.card ? to.card.name : '') };
        }
        else if (it.target.item) {
            const ti = it.target.item, tiFd = !!(ti.o && (ti.o.fdCard || ti.o.faceDown) && !isRevealedTo(ti.o, seat, game));
            out.target = { stackId: ti.id, name: tiFd ? 'Face-down spell' : (ti.name || (ti.o && ti.o.card ? ti.o.card.name : 'spell')) };
        }
    }
    return out;
}

function snapModeFor(mode, seat) {
    if (!mode || typeof mode !== 'object') return null;
    const owner = mode.who !== undefined ? mode.who : (mode.type === 'attack' && typeof G !== 'undefined' && G ? G.active : undefined);
    if (owner !== undefined && owner !== seat) return null;
    const out = { type: mode.type, who: owner };
    if (mode.label) out.label = String(mode.label);
    if (mode.cancelable !== undefined) out.cancelable = !!mode.cancelable;
    if (mode.sel) out.sel = [...mode.sel];
    if (mode.cost) out.cost = { ...mode.cost };
    if (mode.extra !== undefined) out.extra = mode.extra;
    if (mode.opts && typeof mode.opts === 'object') out.opts = { ...mode.opts };
    if (mode.exclude && mode.exclude.uid !== undefined) out.exclude = { uid: mode.exclude.uid };
    if (mode.item && typeof mode.item === 'object') {
        out.item = { name: String(mode.item.name || ''), window: !!mode.item.window, kind: mode.item.kind || '' };
    }
    return out;
}

// ---- Main redaction entry point: snapshotFor(game, seat) ----
// Produces a plain, JSON-safe object containing ONLY what `seat` is legally allowed to see.
function snapshotFor(game, seat) {
    if (!game || !Array.isArray(game.players)) return null;
    const players = game.players.map(P => {
        const pOut = {};
        for (const k of SNAP_PLAYER_FIELDS) {
            if (P[k] !== undefined) pOut[k] = P[k];
        }
        if (P.i === seat && P.deckName !== undefined) pOut.deckName = P.deckName;
        pOut.pool = Array.isArray(P.pool) ? P.pool.slice() : [];
        pOut.cmdDmg = typeof P.cmdDmg === 'number' ? P.cmdDmg : 0;
        pOut.cmdBy = P.cmdBy && typeof P.cmdBy === 'object' ? { ...P.cmdBy } : {};
        pOut.cmdByC = P.cmdByC && typeof P.cmdByC === 'object' ? { ...P.cmdByC } : {};
        pOut.cmdCastN = P.cmdCastN && typeof P.cmdCastN === 'object' ? (Array.isArray(P.cmdCastN) ? P.cmdCastN.slice() : { ...P.cmdCastN }) : {};

        // Public zones: battlefield, graveyard, command
        pOut.bf = (P.bf || []).map(o => (o.fdCard || o.faceDown) ? snapObjFaceDown(o, seat, game) : snapObjPublic(o));
        pOut.gy = (P.gy || []).map(o => snapObjPublic(o));
        pOut.command = (P.command || []).map(o => snapObjPublic(o));

        // Exile: face-up is public; face-down (foretell, hidden exile) is visible only to owner or revealedTo
        let exHiddenIdx = 0;
        pOut.exile = (P.exile || []).map(o => {
            const isHidden = !!(o.faceDown || o.foretoldTurn || o.hiddenExile);
            if (!isHidden || isRevealedTo(o, seat, game)) return snapObjPublic(o);
            return snapHiddenPlaceholder(P.i, 'exile', exHiddenIdx++);
        });

        // Hand: full for owner (or revealed cards); opaque placeholders for opponents
        pOut.handCount = (P.hand || []).length;
        let handHiddenIdx = 0;
        pOut.hand = (P.hand || []).map(o => {
            if (P.i === seat || isRevealedTo(o, seat, game)) return snapObjPublic(o);
            return snapHiddenPlaceholder(P.i, 'hand', handHiddenIdx++);
        });

        // Library: count + opaque placeholders (only revealed cards, e.g. top card after scry/Future Sight, are populated)
        const lib = P.library || [];
        pOut.libraryCount = lib.length;
        pOut.library = lib.map((o, idx) => {
            if (isRevealedTo(o, seat, game) && o.revealedTo) return snapObjPublic(o);
            // The owner's own top card when they may look at it or play it (Fortune Teller's Talent, Future Sight-style cards)
            if (P.i === seat && idx === lib.length - 1 && libTopForOwner(P, o)) return snapObjPublic(o);
            return snapHiddenPlaceholder(P.i, 'library', idx);
        });

        return pOut;
    });

    // Public game-level allow-list
    const out = {
        v: 1,
        seat,
        turn: game.turn,
        phase: game.phase,
        active: game.active,
        priority: game.priority,
        defender: game.defender,
        format: game.format,
        over: !!game.over,
        winner: game.winner !== undefined ? game.winner : null,
        reason: game.reason || '',
        busy: !!game.busy,
        attackers: Array.isArray(game.attackers) ? game.attackers.slice() : [],
        blocks: game.blocks && typeof game.blocks === 'object' ? JSON.parse(JSON.stringify(game.blocks)) : {},
        deals: Array.isArray(game.deals) ? game.deals.map(d => ({ ...d })) : [],
        arch: game.arch !== undefined ? game.arch : null,
        monarch: game.monarch !== undefined ? game.monarch : null,
        castBy: game.castBy && typeof game.castBy === 'object' ? { ...game.castBy } : {},
        combatFired: !!game.combatFired,
        extraCombat: Number(game.extraCombat) || 0,
        mode: snapModeFor(game.mode, seat),
        stack: (game.stack || []).map(it => snapStackItem(it, seat, game)).filter(Boolean),
        log: (game.log || []).slice(-120).map(e => redactLogEntry(e, seat)),
        logN: game.logN || 0,
        players
    };
    if (game.revealed && isRevealedTo(game.revealed, seat, game)) out.revealed = snapObjPublic(game.revealed);
    return out;
}

// ---- Client replica builder: applySnapshot(targetG, snap, opts) ----
// Rebuilds G in-place (or returns a new G) preserving object identity per uid so UI hover/animations stay smooth.
function _deepFreeze(obj) {
    if (!obj || typeof obj !== 'object' || Object.isFrozen(obj)) return obj;
    if (obj.card && typeof rulesFor === 'function') { try { rulesFor(obj.card); } catch (e) { /* ok */ } }
    Object.freeze(obj);
    for (const k of Object.keys(obj)) _deepFreeze(obj[k]);
    return obj;
}

function applySnapshot(targetG, snap, opts = {}) {
    if (!snap || !Array.isArray(snap.players)) return targetG;
    const reuse = new Map();
    if (targetG && Array.isArray(targetG.players) && !opts.freeze) {
        for (const P of targetG.players) {
            for (const z of ['bf', 'hand', 'gy', 'exile', 'command', 'library']) {
                for (const o of (P[z] || [])) if (o && o.uid !== undefined) reuse.set(o.uid, o);
            }
        }
    }

    const hydrateObj = (src) => {
        if (!src) return null;
        const card = src.hidden ? BACK_CARD : (src.faceDown && src.card && src.card.id === 'face-down' ? FACE_DOWN_CARD : src.card);
        const existing = !opts.freeze && reuse.get(src.uid);
        const o = existing || {};
        // Clear stale keys when reusing
        if (existing) {
            for (const k of Object.keys(o)) if (!(k in src) && k !== 'card' && k !== 'ctr' && k !== 'tkw') delete o[k];
        }
        Object.assign(o, src);
        o.card = card;
        o.front = src.front && !src.hidden ? src.front : card; // identity matters: o.card === o.front means "showing its front face"
        o.ctr = src.ctr ? { ...src.ctr } : {};
        o.tkw = Array.isArray(src.tkw) ? src.tkw.slice() : [];
        if (o.counters === undefined) o.counters = 0;
        if (o.dmg === undefined) o.dmg = 0;
        if (o.tp === undefined) o.tp = 0;
        if (o.tq === undefined) o.tq = 0;
        return o;
    };

    const g = (targetG && !opts.freeze) ? targetG : {};
    g.turn = snap.turn;
    g.phase = snap.phase;
    g.active = snap.active;
    g.priority = snap.priority;
    g.defender = snap.defender;
    g.format = snap.format;
    g.over = !!snap.over;
    g.winner = snap.winner;
    g.reason = snap.reason || '';
    g.busy = !!snap.busy;
    g.view = snap.seat;
    g.attackers = (snap.attackers || []).slice();
    g.blocks = snap.blocks ? JSON.parse(JSON.stringify(snap.blocks)) : {};
    g.deals = Array.isArray(snap.deals) ? snap.deals.map(d => ({ ...d })) : [];
    g.arch = snap.arch !== undefined ? snap.arch : null;
    g.monarch = snap.monarch !== undefined ? snap.monarch : null;
    g.castBy = snap.castBy && typeof snap.castBy === 'object' ? { ...snap.castBy } : {};
    g.combatFired = !!snap.combatFired;
    g.extraCombat = Number(snap.extraCombat) || 0;
    g.mode = snap.mode ? { ...snap.mode, ...(snap.mode.sel ? { sel: new Set(snap.mode.sel) } : {}) } : null;
    g.log = (snap.log || []).slice();
    g.revealed = snap.revealed ? hydrateObj(snap.revealed) : null;
    g.hotseat = { live: true, auth: true };

    g.players = snap.players.map(sp => {
        const P = { ...sp };
        P.bf = (sp.bf || []).map(hydrateObj);
        P.hand = (sp.hand || []).map(hydrateObj);
        P.gy = (sp.gy || []).map(hydrateObj);
        P.exile = (sp.exile || []).map(hydrateObj);
        P.command = (sp.command || []).map(hydrateObj);
        P.library = (sp.library || []).map(hydrateObj);
        P.pool = (sp.pool || []).slice();
        P.cmdDmg = typeof sp.cmdDmg === 'number' ? sp.cmdDmg : 0;
        P.cmdBy = sp.cmdBy && typeof sp.cmdBy === 'object' ? { ...sp.cmdBy } : {};
        P.cmdByC = sp.cmdByC && typeof sp.cmdByC === 'object' ? { ...sp.cmdByC } : {};
        P.cmdCastN = sp.cmdCastN && typeof sp.cmdCastN === 'object' ? { ...sp.cmdCastN } : {};
        return P;
    });

    g.stack = (snap.stack || []).map(it => {
        const item = { ...it, P: g.players[it.seat] || null };
        if (it.o) item.o = hydrateObj(it.o);
        if (it.target) {
            if (it.target.seat !== undefined) item.target = { p: g.players[it.target.seat] };
            else if (it.target.uid !== undefined) {
                const found = g.players.flatMap(P => [...P.bf, ...P.gy, ...P.exile, ...P.command]).find(x => x.uid === it.target.uid);
                item.target = found ? { o: found } : (it.target.name ? { name: it.target.name } : null);
            } else if (it.target.stackId !== undefined) {
                item.target = { item: { id: it.target.stackId, name: it.target.name || 'spell' } };
            } else {
                item.target = null;
            }
        }
        return item;
    });

    if (typeof bumpCaches === 'function') bumpCaches();
    return opts.freeze ? _deepFreeze(g) : g;
}
