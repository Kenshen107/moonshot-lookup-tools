// =====================================================================
// Playtester 2.0: high-interaction goldfish table inspired by Moxfield &
// Archidekt, enhanced with Spellslinger's card rules reader:
//   - Hover-targeted hotkeys (T tap, B/H/G/E/L move, +/- counters, C copy, F freeze)
//   - Click to tap on battlefield, right-click / ⋮ for context menu with keycaps
//   - Undo / Redo (Ctrl+Z / Ctrl+Y), 1-9 to play from hand, ? keybinds overlay
//   - Floating WUBRGC + Storm mana pool with optional Auto-Float Mana on tap
//   - Non-blocking slide-over Library/GY/Exile tutor drawer + Close & Shuffle
//   - Scry X, Surveil X, Mill X, Smart Token Picker, Dice/Coin roller
//   - Automation Audit: tracks non-fully-automated cards in deck & played
// =====================================================================
let PT = null;
let ptUid = 1;
let ptHoverUid = null;
const PT_ZONES = { hand: 'Hand', bf: 'Battlefield', gy: 'Graveyard', exile: 'Exile', library: 'Library', command: 'Command zone' };
const PT_MANA_KEYS = ['W', 'U', 'B', 'R', 'G', 'C'];
const PT_COMMON_TOKENS = [
    { name: 'Treasure', pt: '', type: 'Token Artifact — Treasure' },
    { name: 'Clue', pt: '', type: 'Token Artifact — Clue' },
    { name: 'Food', pt: '', type: 'Token Artifact — Food' },
    { name: 'Blood', pt: '', type: 'Token Artifact — Blood' },
    { name: 'Soldier', pt: '1/1', type: 'Token Creature — Soldier' },
    { name: 'Spirit', pt: '1/1', type: 'Token Creature — Spirit (Flying)' },
    { name: 'Zombie', pt: '2/2', type: 'Token Creature — Zombie' },
    { name: 'Saproling', pt: '1/1', type: 'Token Creature — Saproling' },
    { name: 'Goblin', pt: '1/1', type: 'Token Creature — Goblin' },
    { name: 'Beast', pt: '3/3', type: 'Token Creature — Beast' },
    { name: 'Angel', pt: '4/4', type: 'Token Creature — Angel (Flying)' },
    { name: 'Dragon', pt: '5/5', type: 'Token Creature — Dragon (Flying)' }
];

// ---- Automation Audit: track cards needing full automation ----
function ptCardSupport(c) {
    if (!c || c.token || (typeof isBasic === 'function' && isBasic(c))) return { support: 'full', why: '' };
    try {
        const r = typeof rulesFor === 'function' ? rulesFor(c) : null;
        return { support: (r && r.support) || 'full', why: (r && r.why) || '' };
    } catch (e) { return { support: 'full', why: '' }; }
}
function ptRecordUnautomated(c, deckName) {
    if (!c || c.token) return;
    const { support, why } = ptCardSupport(c);
    if (support === 'full') return;
    const key = c.name || c.fullName;
    if (!key) return;
    if (PT) {
        if (!PT.sessionNeeds) PT.sessionNeeds = {};
        const cur = PT.sessionNeeds[key] || { id: c.id, name: key, support, why, plays: 0 };
        cur.plays++;
        PT.sessionNeeds[key] = cur;
    }
    try {
        const all = store.get('playtestNeedsAuto', {});
        const entry = all[key] || { id: c.id, name: key, support, why, plays: 0, decks: [] };
        entry.plays++;
        entry.support = support;
        entry.why = why;
        if (deckName && !entry.decks.includes(deckName)) entry.decks.push(deckName);
        entry.lastSeen = new Date().toISOString().slice(0, 10);
        all[key] = entry;
        store.set('playtestNeedsAuto', all);
    } catch (e) { /* storage full */ }
}
function ptDeckUnautomated(deckCards) {
    const seen = new Map();
    (deckCards || []).forEach(c => {
        if (!c || seen.has(c.name)) return;
        const { support, why } = ptCardSupport(c);
        if (support !== 'full') seen.set(c.name, { id: c.id, name: c.name, support, why });
    });
    return [...seen.values()].sort((a, b) => (a.support === 'none' ? 0 : 1) - (b.support === 'none' ? 0 : 1) || a.name.localeCompare(b.name));
}
window.getPlaytestUnautomated = function () {
    const all = Object.values(store.get('playtestNeedsAuto', {})).sort((a, b) => b.plays - a.plays || a.name.localeCompare(b.name));
    const inDeck = PT ? ptDeckUnautomated([...PT.cards, PT.commander, PT.commander2].filter(Boolean)) : [];
    const playedThisSession = PT && PT.sessionNeeds ? Object.values(PT.sessionNeeds).sort((a, b) => b.plays - a.plays) : [];
    return { deckName: PT ? PT.name : null, inDeck, playedThisSession, allTime: all };
};

// ---- Snapshot Undo / Redo ----
function ptSnap() {
    const cloneList = arr => arr.map(o => Object.assign({}, o, { cCounters: Object.assign({}, o.cCounters || {}), tags: (o.tags || []).slice() }));
    return {
        library: cloneList(PT.library), hand: cloneList(PT.hand), bf: cloneList(PT.bf),
        gy: cloneList(PT.gy), exile: cloneList(PT.exile), command: cloneList(PT.command),
        life: PT.life, turn: PT.turn, mulligans: PT.mulligans, bottoming: PT.bottoming,
        storm: PT.storm, cmdTax: PT.cmdTax, mana: Object.assign({}, PT.mana),
        pCounters: Object.assign({}, PT.pCounters), revealTop: !!PT.revealTop, log: PT.log.slice()
    };
}
function ptPushUndo() {
    if (!PT) return;
    PT.undo.push(ptSnap());
    if (PT.undo.length > 40) PT.undo.shift();
    PT.redo = [];
}
function ptRestore(s) {
    Object.assign(PT, {
        library: s.library, hand: s.hand, bf: s.bf, gy: s.gy, exile: s.exile, command: s.command,
        life: s.life, turn: s.turn, mulligans: s.mulligans, bottoming: s.bottoming,
        storm: s.storm, cmdTax: s.cmdTax, mana: s.mana,
        pCounters: s.pCounters || { poison: 0, energy: 0, exp: 0, rad: 0, monarch: false, initiative: false, dayNight: '' },
        revealTop: !!s.revealTop, log: s.log
    });
    closePtMenu();
    ptRender();
}
function ptUndo() {
    if (!PT || !PT.undo.length) { toast('Nothing to undo.'); return; }
    PT.redo.push(ptSnap());
    ptRestore(PT.undo.pop());
}
function ptRedo() {
    if (!PT || !PT.redo.length) { toast('Nothing to redo.'); return; }
    PT.undo.push(ptSnap());
    ptRestore(PT.redo.pop());
}

// ---- Lifecycle ----
function playtestDeck(deck) {
    const d = deck || editing;
    if (!d) return;
    const cards = [];
    Object.entries(d.cards).forEach(([id, n]) => { const c = CARDS.get(id); if (c) for (let k = 0; k < n; k++) cards.push(c); });
    if (!cards.length) { toast('Add some cards first.'); return; }
    PT = {
        name: d.name, format: d.format, cards,
        commander: d.commander ? CARDS.get(d.commander) : null,
        commander2: d.commander2 ? CARDS.get(d.commander2) : null,
        autoMana: store.get('ptAutoMana', '1') !== '0',
        drawer: null, drawerQ: '', sessionNeeds: {}
    };
    ptHoverUid = null;
    $('playtest').classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    ptRestart();
}
function playtestSaved(i) { playtestDeck(profile.decks[i]); }
function ptObj(card, extra) { return Object.assign({ uid: ptUid++, card, tapped: false, counters: 0, noUntap: false, flipped: false, faceDown: false, phased: false, customPT: '', cCounters: {}, tags: [] }, extra || {}); }
function ptFace(o) { return (o && o.flipped && o.card && o.card.back) ? o.card.back : (o && o.card); }

function ptRestart() {
    Object.assign(PT, {
        library: shuffle(PT.cards.map(c => ptObj(c))),
        hand: [], bf: [], gy: [], exile: [],
        command: PT.commander ? [ptObj(PT.commander), ...(PT.commander2 ? [ptObj(PT.commander2)] : [])] : [],
        life: FORMATS[PT.format].life, turn: 1, mulligans: 0, bottoming: 0,
        storm: 0, cmdTax: 0, mana: { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 },
        pCounters: { poison: 0, energy: 0, exp: 0, rad: 0, monarch: false, initiative: false, dayNight: '' },
        revealTop: false,
        log: [], undo: [], redo: [], drawer: null, drawerQ: ''
    });
    ptDraw(7, true, true);
    ptLog('New game: drew 7.');
    ptRender();
}
function ptLog(msg) { PT.log.push(msg); if (PT.log.length > 40) PT.log.shift(); }

// ---- Core Table Actions ----
function ptDraw(n = 1, quiet, skipUndo) {
    if (!skipUndo) ptPushUndo();
    for (let k = 0; k < n; k++) { const o = PT.library.shift(); if (!o) { toast('Your library is empty.'); break; } PT.hand.push(o); }
    if (!quiet) ptLog(`Drew ${n === 1 ? 'a card' : `${n} cards`}.`);
    ptRender();
}
function ptUntap(skipUndo) {
    if (!skipUndo) ptPushUndo();
    PT.bf.forEach(o => { if (!o.noUntap && !o.phased) o.tapped = false; });
    ptLog('Untapped permanents.');
    ptRender();
}
function ptNextTurn() {
    ptPushUndo();
    PT.turn++;
    PT.bf.forEach(o => {
        if (o.phased) { o.phased = false; return; }
        if (o.tapped && o.cCounters && o.cCounters.Stun > 0) {
            o.cCounters.Stun--;
            if (!o.cCounters.Stun) delete o.cCounters.Stun;
            return;
        }
        if (!o.noUntap) o.tapped = false;
    });
    PT.storm = 0;
    PT.mana = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 };
    ptDraw(1, true, true);
    ptLog(`Turn ${PT.turn}: phase in, untap, clear pool, draw.`);
    ptRender();
}
function ptShuffle(skipUndo) {
    if (!skipUndo) ptPushUndo();
    shuffle(PT.library);
    ptLog('Shuffled the library.');
    ptRender();
    toast('Library shuffled.');
}
function ptMulligan() {
    ptPushUndo();
    PT.library.push(...PT.hand.splice(0));
    shuffle(PT.library);
    PT.mulligans++;
    PT.hand = [];
    ptDraw(7, true, true);
    const freeFirst = PT.format === 'commander';
    PT.bottoming = freeFirst ? Math.max(0, PT.mulligans - 1) : PT.mulligans;
    PT.mullBanner = true;
    ptLog(PT.bottoming
        ? `Mulligan ${PT.mulligans}: drew 7 — click ↓ on ${PT.bottoming} card${PT.bottoming === 1 ? '' : 's'} to put on bottom.`
        : `Mulligan 1 (free in Commander): drew 7, keep all 7!`);
    ptRender();
}
function ptKeepHand() {
    if (!PT) return;
    PT.mullBanner = false;
    PT.bottoming = 0;
    ptLog(`Kept opening hand (${PT.hand.length} cards).`);
    ptRender();
}
function ptAdjustLife(d) { ptPushUndo(); PT.life += d; ptRender(); }
function ptAdjustMana(col, d) {
    if (!PT || PT.mana[col] === undefined) return;
    PT.mana[col] = Math.max(0, PT.mana[col] + d);
    ptRender();
}
function ptClearMana() { PT.mana = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 }; PT.storm = 0; ptRender(); }
function ptToggleAutoMana() {
    PT.autoMana = !PT.autoMana;
    store.set('ptAutoMana', PT.autoMana ? '1' : '0');
    toast(PT.autoMana ? '⚡ Auto-float mana on tap: ON' : 'Auto-float mana on tap: OFF');
    ptRender();
}
function ptAutoFloatFor(card) {
    if (!PT || !PT.autoMana || !card) return;
    try {
        const r = typeof rulesFor === 'function' ? rulesFor(card) : null;
        if (!r || !r.mana) return;
        const amt = Math.max(1, r.mana.amount || 1);
        const cols = r.mana.colors || [];
        if (cols.length === 1 && PT.mana[cols[0]] !== undefined) PT.mana[cols[0]] += amt;
        else if (cols.length > 1) PT.mana[cols[0]] = (PT.mana[cols[0]] || 0) + amt;
        else PT.mana.C += amt;
    } catch (e) { /* ignore */ }
}

function ptFind(uid) {
    for (const z of Object.keys(PT_ZONES)) { const i = PT[z].findIndex(o => o.uid === uid); if (i >= 0) return { z, i, o: PT[z][i] }; }
    return null;
}
function ptMove(uid, to, where) {
    const f = ptFind(uid);
    if (!f) return;
    ptPushUndo();
    PT[f.z].splice(f.i, 1);
    const o = f.o;
    const face = ptFace(o);
    const isLand = /\bLand\b/.test(face.type || '') && !/\bCreature\b/.test(face.type || '');
    const isSpell = /\b(Instant|Sorcery)\b/.test(face.type || '') && !/\b(Creature|Artifact|Enchantment|Planeswalker|Land)\b/.test(face.type || '');
    // Smart auto-laning: playing an Instant/Sorcery from hand resolves to Graveyard automatically
    if (to === 'bf' && (f.z === 'hand' || f.z === 'exile') && isSpell && !where) {
        to = 'gy';
        toast(`Cast ${face.name} → Graveyard (Ctrl+Z to undo)`);
    }
    if (f.z === 'hand' || f.z === 'command') PT.mullBanner = false;
    if (f.z === 'command' && to === 'bf') PT.cmdTax += 2;
    if ((f.z === 'hand' || f.z === 'command' || f.z === 'exile') && (to === 'bf' || to === 'gy') && !isLand) PT.storm++;
    if (to === 'bf' || to === 'gy') ptRecordUnautomated(o.card, PT.name);
    if (to !== 'bf') { o.tapped = false; o.counters = 0; o.noUntap = false; o.flipped = false; o.faceDown = false; o.phased = false; o.customPT = ''; o.cCounters = {}; o.tags = []; }
    if (to === 'bf' && f.z !== 'bf') {
        if (face && face.loyalty && !Number.isNaN(Number(face.loyalty))) o.cCounters.Loyalty = Number(face.loyalty);
        if (face && /\bSaga\b/.test(face.type || '')) o.cCounters.Lore = 1;
    }
    if (o.token && to !== 'bf') { ptLog(`${o.card.name} (token) vanished.`); closePtMenu(); ptRender(); return; }
    if (to === 'library') { if (where === 'bottom') PT.library.push(o); else PT.library.unshift(o); }
    else PT[to].push(o);
    ptLog(`${face.name}: ${PT_ZONES[f.z]} → ${to === 'library' ? `${where === 'bottom' ? 'bottom' : 'top'} of library` : PT_ZONES[to]}.`);
    closePtMenu();
    ptRender();
}
function ptTap(uid) {
    const f = ptFind(uid);
    if (!f || f.z !== 'bf') return;
    ptPushUndo();
    f.o.tapped = !f.o.tapped;
    if (f.o.tapped) ptAutoFloatFor(f.o.card);
    closePtMenu();
    ptRender();
}
function ptFreeze(uid) {
    const f = ptFind(uid);
    if (!f || f.z !== 'bf') return;
    ptPushUndo();
    f.o.noUntap = !f.o.noUntap;
    ptLog(`${ptFace(f.o).name}: ${f.o.noUntap ? "won't untap" : 'untaps normally'}.`);
    closePtMenu();
    ptRender();
}
function ptHasBack(c) { return !!(c && (c.back || / \/\/ /.test(c.fullName || c.name || ''))); }
async function ptFlip(uid, forceFaceDown) {
    const f = ptFind(uid);
    if (!f) return;
    if (!forceFaceDown && f.o.card && !f.o.card.back && / \/\/ /.test(f.o.card.fullName || f.o.card.name || '') && typeof cardsByIds === 'function') {
        try { await cardsByIds([f.o.card.id]); const fresh = CARDS.get(f.o.card.id); if (fresh) f.o.card = fresh; } catch (e) {}
    }
    ptPushUndo();
    if (!forceFaceDown && f.o.card && f.o.card.back) {
        f.o.faceDown = false;
        f.o.flipped = !f.o.flipped;
        ptLog(`Transformed ${f.o.card.name} → ${ptFace(f.o).name}.`);
    } else {
        f.o.faceDown = !f.o.faceDown;
        ptLog(`${f.o.card.name}: turned ${f.o.faceDown ? 'face-down (2/2)' : 'face-up'}.`);
    }
    closePtMenu();
    ptRender();
}
function ptCounter(uid, d) {
    const f = ptFind(uid);
    if (!f) return;
    ptPushUndo();
    f.o.counters = Math.max(-20, f.o.counters + d);
    closePtMenu();
    ptRender();
}
function ptClone(uid) {
    const f = ptFind(uid);
    if (!f) return;
    ptPushUndo();
    PT.bf.push(ptObj(f.o.card, { token: true }));
    ptLog(`Created token copy of ${f.o.card.name}.`);
    closePtMenu();
    ptRender();
}
function ptPhase(uid) {
    const f = ptFind(uid);
    if (!f || f.z !== 'bf') return;
    ptPushUndo();
    f.o.phased = !f.o.phased;
    ptLog(`${ptFace(f.o).name}: phased ${f.o.phased ? 'out' : 'in'}.`);
    closePtMenu();
    ptRender();
}
function ptSetPT(uid) {
    const f = ptFind(uid);
    if (!f) return;
    closePtMenu();
    const cur = f.o.customPT || (ptFace(f.o).power !== undefined ? `${ptFace(f.o).power}/${ptFace(f.o).toughness}` : '1/1');
    const val = prompt(`Set custom Power/Toughness for ${ptFace(f.o).name} (leave blank to reset):`, cur);
    if (val === null) return;
    ptPushUndo();
    f.o.customPT = val.trim().slice(0, 12);
    ptLog(f.o.customPT ? `${ptFace(f.o).name} P/T set to ${f.o.customPT}.` : `${ptFace(f.o).name} P/T reset.`);
    ptRender();
}
function ptCardCountersModal(uid) {
    const f = ptFind(uid);
    if (!f) return;
    closePtMenu();
    const o = f.o;
    const presets = ['Loyalty', 'Lore', 'Charge', 'Stun', 'Shield', 'Oil', 'Finality', '-1/-1'];
    const kws = ['Flying', 'Indestructible', 'Hexproof', 'Deathtouch', 'Lifelink', 'Trample', 'Vigilance', 'Goaded', 'Suspected'];
    showModal(`<div class="about">
        <h2>🏷️ Counters &amp; Tags — ${esc(ptFace(o).name)}</h2>
        <div class="lane-label">Named counters</div>
        <div class="pt-ctr-grid">${presets.map(name => {
            const v = (o.cCounters && o.cCounters[name]) || 0;
            return `<div class="pt-ctr-row"><span>${name}</span><span class="row" style="gap:4px;"><button type="button" class="btn small" onclick="ptSetCardCounter(${uid},'${name}',-1)">−</button><strong>${v}</strong><button type="button" class="btn small" onclick="ptSetCardCounter(${uid},'${name}',1)">+</button></span></div>`;
        }).join('')}</div>
        <div class="lane-label" style="margin-top:10px;">Keyword / status tags</div>
        <div class="row" style="gap:6px; flex-wrap:wrap; margin-top:6px;">${kws.map(kw => {
            const on = (o.tags || []).includes(kw);
            return `<button type="button" class="chip${on ? ' on' : ''}" onclick="ptToggleCardTag(${uid},'${kw}')">${kw}</button>`;
        }).join('')}</div>
        <div class="actions"><button type="button" class="btn primary" onclick="closeModal()">Done</button></div>
    </div>`);
}
function ptSetCardCounter(uid, name, delta) {
    const f = ptFind(uid);
    if (!f) return;
    ptPushUndo();
    if (!f.o.cCounters) f.o.cCounters = {};
    const next = Math.max(0, (f.o.cCounters[name] || 0) + delta);
    if (next) f.o.cCounters[name] = next; else delete f.o.cCounters[name];
    ptRender();
    ptCardCountersModal(uid);
}
function ptToggleCardTag(uid, kw) {
    const f = ptFind(uid);
    if (!f) return;
    ptPushUndo();
    if (!f.o.tags) f.o.tags = [];
    const i = f.o.tags.indexOf(kw);
    if (i >= 0) f.o.tags.splice(i, 1); else f.o.tags.push(kw);
    ptRender();
    ptCardCountersModal(uid);
}
function ptPlayerCountersModal() {
    const pc = PT.pCounters || (PT.pCounters = { poison: 0, energy: 0, exp: 0, rad: 0, monarch: false, initiative: false, dayNight: '' });
    const numRow = (k, lbl) => `<div class="pt-ctr-row"><span>${lbl}</span><span class="row" style="gap:4px;"><button type="button" class="btn small" onclick="ptSetPC('${k}',-1)">−</button><strong>${pc[k] || 0}</strong><button type="button" class="btn small" onclick="ptSetPC('${k}',1)">+</button></span></div>`;
    showModal(`<div class="about">
        <h2>📊 Player Counters &amp; Designations</h2>
        <div class="pt-ctr-grid">
            ${numRow('poison', '☠️ Poison')}
            ${numRow('energy', '⚡ Energy')}
            ${numRow('exp', '✨ Experience')}
            ${numRow('rad', '☢️ Rad')}
        </div>
        <div class="row" style="justify-content:center; gap:8px; margin-top:12px; flex-wrap:wrap;">
            <button type="button" class="chip${pc.monarch ? ' on' : ''}" onclick="ptTogglePC('monarch')">👑 Monarch</button>
            <button type="button" class="chip${pc.initiative ? ' on' : ''}" onclick="ptTogglePC('initiative')">🗺️ Initiative</button>
            <button type="button" class="chip${pc.dayNight === 'day' ? ' on' : ''}" onclick="ptCycleDayNight()">${pc.dayNight === 'day' ? '☀️ Day' : pc.dayNight === 'night' ? '🌙 Night' : '☀️/🌙 Day/Night'}</button>
        </div>
        <div class="actions"><button type="button" class="btn primary" onclick="closeModal()">Done</button></div>
    </div>`);
}
function ptSetPC(k, d) { ptPushUndo(); PT.pCounters[k] = Math.max(0, (PT.pCounters[k] || 0) + d); ptRender(); ptPlayerCountersModal(); }
function ptTogglePC(k) { ptPushUndo(); PT.pCounters[k] = !PT.pCounters[k]; ptRender(); ptPlayerCountersModal(); }
function ptCycleDayNight() { ptPushUndo(); const cur = PT.pCounters.dayNight; PT.pCounters.dayNight = cur === '' ? 'day' : cur === 'day' ? 'night' : ''; ptRender(); ptPlayerCountersModal(); }

// ---- Impulse Exile, Tap All Lands, Board Wipe, Dice Tray ----
function ptExileTop(n = 1) {
    if (!PT.library.length) { toast('Library is empty.'); return; }
    ptPushUndo();
    const names = [];
    for (let k = 0; k < n && PT.library.length; k++) {
        const o = PT.library.shift();
        PT.exile.push(o);
        names.push(o.card.name);
    }
    ptLog(`Exiled top ${names.length}: ${names.join(', ')}.`);
    PT.drawer = 'exile';
    ptRender();
}
function ptTapAllLands() {
    const untapped = PT.bf.filter(o => !o.tapped && !o.phased && !o.faceDown && /\bLand\b/.test(ptFace(o).type || '') && !/\bCreature\b/.test(ptFace(o).type || ''));
    if (!untapped.length) { toast('No untapped lands.'); return; }
    ptPushUndo();
    untapped.forEach(o => { o.tapped = true; ptAutoFloatFor(ptFace(o)); });
    ptLog(`Tapped ${untapped.length} land${untapped.length === 1 ? '' : 's'}.`);
    ptRender();
}
function ptBoardWipe() {
    const creatures = PT.bf.filter(o => !o.phased && (o.faceDown || /\bCreature\b/.test(ptFace(o).type || '')));
    if (!creatures.length) { toast('No creatures on the battlefield.'); return; }
    ptPushUndo();
    creatures.forEach(o => {
        const idx = PT.bf.indexOf(o);
        if (idx >= 0) PT.bf.splice(idx, 1);
        if (!o.token) { o.tapped = false; o.counters = 0; o.noUntap = false; o.flipped = false; o.faceDown = false; o.customPT = ''; o.cCounters = {}; o.tags = []; PT.gy.push(o); }
    });
    ptLog(`Board wipe: destroyed ${creatures.length} creature${creatures.length === 1 ? '' : 's'}.`);
    ptRender();
}
function ptDiceModal() {
    showModal(`<div class="about">
        <h2>🎲 Dice &amp; Coins</h2>
        <div class="row" style="justify-content:center; gap:8px; flex-wrap:wrap; margin:12px 0;">
            <button type="button" class="btn primary" onclick="ptRoll('coin')">🪙 Coin</button>
            ${[4, 6, 8, 10, 12, 20].map(d => `<button type="button" class="btn" onclick="ptRoll(${d})">🎲 d${d}</button>`).join('')}
            <button type="button" class="btn gold" onclick="ptRoll('planar')">🌀 Planar Die</button>
        </div>
        <div class="actions"><button type="button" class="btn" onclick="closeModal()">Close</button></div>
    </div>`);
}

// ---- Scry, Surveil, Mill, Dice ----
function ptMill(n = 1) {
    if (!PT.library.length) { toast('Library is empty.'); return; }
    ptPushUndo();
    const names = [];
    for (let k = 0; k < n && PT.library.length; k++) {
        const o = PT.library.shift();
        PT.gy.push(o);
        names.push(o.card.name);
    }
    ptLog(`Milled ${names.length}: ${names.join(', ')}.`);
    ptRender();
}
function ptPeekModal(mode, count) {
    const n = Math.min(PT.library.length, Math.max(1, count || 2));
    if (!n) { toast('Library is empty.'); return; }
    const top = PT.library.slice(0, n);
    const title = mode === 'surveil' ? `👁️ Surveil ${n}` : mode === 'peek' ? `🔎 Top ${n} of Library` : `🔮 Scry ${n}`;
    showModal(`<div class="pt-peek-box">
        <div class="pt-peek-head">
            <h2 style="margin:0;">${title}</h2>
            <button type="button" class="btn small pt-board-peek" onmouseenter="document.querySelector('#modalHost .modal').classList.add('pt-peek-clear')" onmouseleave="document.querySelector('#modalHost .modal').classList.remove('pt-peek-clear')" title="Hover to see the battlefield behind this dialog">👁️ Hover for board</button>
        </div>
        <p class="note">Choose where each card goes — remaining cards stay on top of your library in order. Shortcut: <kbd>Alt+1</kbd>–<kbd>Alt+9</kbd>.</p>
        <div class="pt-scry-grid">${top.map(o => `<div class="pt-scry-card" id="scry-${o.uid}">
            ${o.card.imgS || o.card.img ? `<img src="${o.card.img || o.card.imgS}" alt="${esc(o.card.name)}">` : `<div class="noimg">${esc(o.card.name)}</div>`}
            <div class="row" style="justify-content:center; gap:4px; margin-top:6px;">
                <button type="button" class="btn small primary" onclick="ptScryPick(${o.uid}, 'top')">⬆ Top</button>
                <button type="button" class="btn small" onclick="ptScryPick(${o.uid}, 'bottom')">⬇ Bottom</button>
                <button type="button" class="btn small" onclick="ptScryPick(${o.uid}, 'hand')" title="Put into Hand">✋ Hand</button>
                <button type="button" class="btn small" onclick="ptScryPick(${o.uid}, 'gy')" title="Put into Graveyard">🪦 GY</button>
                <button type="button" class="btn small" onclick="ptScryPick(${o.uid}, 'exile')" title="Exile">🚫</button>
            </div></div>`).join('')}</div>
        <div class="row" style="justify-content:center; margin-top:12px; gap:8px; flex-wrap:wrap;">
            <button type="button" class="btn small" onclick="ptPeekModal('${mode}', ${n + 1})">Look at +1</button>
            <button type="button" class="btn small" onclick="ptBottomRestShuffled(${n})">🔀 Bottom remaining (shuffled)</button>
            <button type="button" class="btn primary" onclick="closeModal()">Done</button>
        </div>
    </div>`);
}
function ptBottomRestShuffled(n) {
    const remaining = [...document.querySelectorAll('.pt-scry-card')].map(el => Number(el.id.replace('scry-', '')));
    if (!remaining.length) { closeModal(); return; }
    ptPushUndo();
    const moved = [];
    remaining.forEach(uid => {
        const f = ptFind(uid);
        if (f && f.z === 'library') { PT.library.splice(f.i, 1); moved.push(f.o); }
    });
    shuffle(moved);
    PT.library.push(...moved);
    ptLog(`Put ${moved.length} card${moved.length === 1 ? '' : 's'} on bottom in random order.`);
    closeModal();
    ptRender();
}
function ptScryPick(uid, where) {
    const f = ptFind(uid);
    if (!f || f.z !== 'library') return;
    ptPushUndo();
    PT.library.splice(f.i, 1);
    if (where === 'gy') PT.gy.push(f.o);
    else if (where === 'hand') PT.hand.push(f.o);
    else if (where === 'exile') PT.exile.push(f.o);
    else if (where === 'bottom') PT.library.push(f.o);
    else PT.library.unshift(f.o);
    ptLog(`${f.o.card.name} → ${where === 'gy' ? 'graveyard' : where === 'hand' ? 'hand' : where === 'exile' ? 'exile' : where === 'bottom' ? 'bottom of library' : 'top of library'}.`);
    const cardEl = document.getElementById(`scry-${uid}`);
    if (cardEl) cardEl.remove();
    ptRender();
    if (!document.querySelector('.pt-scry-card')) closeModal();
}
function ptRoll(kind) {
    let label = '';
    if (kind === 'coin') label = `🪙 Coin flip: ${Math.random() < 0.5 ? 'Heads' : 'Tails'}`;
    else if (kind === 'planar') {
        const r = Math.floor(Math.random() * 6);
        label = r === 0 ? '🌀 Planar Die: Planeswalk!' : r === 1 ? '🌀 Planar Die: Chaos!' : '🌀 Planar Die: Blank';
    } else label = `🎲 d${kind}: ${1 + Math.floor(Math.random() * kind)}`;
    ptLog(label);
    ptRender();
    toast(label);
}

// ---- Smart Deck-Aware Token Picker ----
function ptDeckTokens() {
    const found = [];
    const seen = new Set();
    const text = (PT ? [...PT.cards, PT.commander, PT.commander2].filter(Boolean) : []).map(c => c.oracle || c.text || '').join('\n');
    const rx = /(\d+\/\d+)\s+(?:[a-z]+(?:\s+and\s+[a-z]+)?\s+)?([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\s+creature\s+token/g;
    let m;
    while ((m = rx.exec(text)) !== null) {
        const key = `${m[2]} ${m[1]}`;
        if (!seen.has(key)) { seen.add(key); found.push({ name: m[2], pt: m[1], type: `Token Creature — ${m[2]}` }); }
        if (found.length >= 8) break;
    }
    return found;
}
function ptToken() {
    const deckToks = ptDeckTokens();
    const chip = t => `<button type="button" class="btn small" onclick="ptQuickToken('${esc(t.name)}','${esc(t.pt)}','${esc(t.type)}')">${esc(t.name)}${t.pt ? ` ${esc(t.pt)}` : ''}</button>`;
    showModal(`<h2>＋ Create a token</h2>
        ${deckToks.length ? `<div class="lane-label" style="margin-top:8px;">From this deck</div><div class="row" style="justify-content:center; gap:6px; margin:6px 0 10px;">${deckToks.map(chip).join('')}</div>` : ''}
        <div class="lane-label">Common tokens</div>
        <div class="row" style="justify-content:center; gap:6px; margin:6px 0 12px;">${PT_COMMON_TOKENS.map(chip).join('')}</div>
        <div class="lane-label">Custom token</div>
        <div class="row" style="justify-content:center; margin:8px 0;">
            <input type="text" id="ptTokName" value="Soldier" aria-label="Token name" style="width:140px;">
            <input type="text" id="ptTokPT" value="1/1" aria-label="Power/toughness" style="width:66px;">
            <input type="number" id="ptTokN" value="1" min="1" max="20" aria-label="How many" style="width:60px;">
        </div>
        <div class="row" style="justify-content:center; gap:8px;"><button class="btn primary" onclick="ptMakeToken()">Create</button><button class="btn" onclick="closeModal()">Cancel</button></div>`);
}
function ptQuickToken(name, pt, type) {
    ptPushUndo();
    const [p, t] = pt ? pt.split('/') : [undefined, undefined];
    PT.bf.push(ptObj({ id: `tok-${ptUid}`, name: `${name} token`, type: type || `Token — ${name}`, text: '', power: p, toughness: t, img: null, imgS: null, cost: '', cmc: 0 }, { token: true }));
    ptLog(`Created ${pt ? `${pt} ` : ''}${name} token.`);
    closeModal();
    ptRender();
}
function ptMakeToken() {
    const name = $('ptTokName').value.trim() || 'Token';
    const [p, t] = ($('ptTokPT').value.match(/\d+/g) || ['1', '1']);
    const n = Math.min(20, Math.max(1, parseInt($('ptTokN').value, 10) || 1));
    ptPushUndo();
    for (let k = 0; k < n; k++) PT.bf.push(ptObj({ id: `tok-${ptUid}`, name: `${name} token`, type: `Token Creature — ${name}`, text: '', power: p, toughness: t || p, img: null, imgS: null, cost: '', cmc: 0 }, { token: true }));
    ptLog(`Created ${n} ${p}/${t || p} ${name} token${n === 1 ? '' : 's'}.`);
    closeModal();
    ptRender();
}

// ---- Automation Audit Modal ----
function ptAuditModal() {
    const data = window.getPlaytestUnautomated();
    const row = (c, showPlays) => `<tr>
        <td><strong>${esc(c.name)}</strong></td>
        <td><span class="badge sup-${c.support}">${c.support === 'partial' ? 'Partly' : 'Not yet'}</span></td>
        ${showPlays ? `<td class="dk-tcnt"><strong>${c.plays}</strong></td>` : ''}
        <td class="note">${esc(c.why || 'Needs custom rules handler')}</td>
    </tr>`;
    showModal(`<div class="about">
        <h2>🔬 Playtest Automation Audit</h2>
        <p class="note">Cards that aren't fully automated yet. Playtesting automatically logs every non-automated card you play so you know which ones to automate next.</p>
        <h3>In this deck (${data.inDeck.length})</h3>
        ${data.inDeck.length ? `<div class="dk-table-wrap"><table class="dk-table"><thead><tr><th>Card</th><th>Status</th><th>Reason</th></tr></thead><tbody>${data.inDeck.map(c => row(c, false)).join('')}</tbody></table></div>` : '<p class="ok">✓ Every card in this deck is fully automated!</p>'}
        <h3>Played across all playtests (${data.allTime.length})</h3>
        ${data.allTime.length ? `<div class="dk-table-wrap"><table class="dk-table"><thead><tr><th>Card</th><th>Status</th><th>Plays</th><th>Reason</th></tr></thead><tbody>${data.allTime.slice(0, 40).map(c => row(c, true)).join('')}</tbody></table></div>` : '<p class="note">No non-automated cards played yet.</p>'}
        <div class="row" style="justify-content:center; margin-top:14px; gap:8px; flex-wrap:wrap;">
            <button type="button" class="btn primary" onclick="ptCopyAudit('md')">📋 Copy Markdown</button>
            <button type="button" class="btn" onclick="ptCopyAudit('json')">📋 Copy JSON</button>
            ${data.allTime.length ? `<button type="button" class="btn danger" onclick="store.remove('playtestNeedsAuto'); if(PT) PT.sessionNeeds={}; ptAuditModal(); toast('Cleared playtest audit history.');">🗑️ Clear history</button>` : ''}
            <button type="button" class="btn" onclick="closeModal()">Close</button>
        </div>
    </div>`);
}
function ptCopyAudit(fmt) {
    const data = window.getPlaytestUnautomated();
    let text = '';
    if (fmt === 'json') {
        text = JSON.stringify(data, null, 2);
    } else {
        const lines = [`# Playtest Automation Audit (${data.deckName || 'All Decks'})`, ''];
        if (data.inDeck.length) {
            lines.push(`## In Current Deck (${data.inDeck.length})`);
            data.inDeck.forEach(c => lines.push(`- [ ] **${c.name}** (\`${c.support}\`) — ${c.why || 'needs automation'}`));
            lines.push('');
        }
        if (data.allTime.length) {
            lines.push(`## Most Played Unautomated Cards (${data.allTime.length})`);
            data.allTime.forEach(c => lines.push(`- [ ] **${c.name}** — ${c.plays} play${c.plays === 1 ? '' : 's'} (\`${c.support}\`) — ${c.why || 'needs automation'}`));
        }
        text = lines.join('\n');
    }
    navigator.clipboard.writeText(text).then(() => toast(`Copied ${fmt.toUpperCase()} audit report.`)).catch(() => toast('Could not copy to clipboard.'));
}

// ---- Keybinds Overlay (?) ----
function ptKeysModal() {
    showModal(`<div class="about">
        <h2>⌨️ Playtest Keybinds</h2>
        <div class="pt-keys-grid">
            <div><h3>Table</h3>
                <p><kbd>D</kbd> Draw a card</p>
                <p><kbd>N</kbd> Next turn (untap, clear mana, draw)</p>
                <p><kbd>U</kbd> Untap all</p>
                <p><kbd>S</kbd> Shuffle library</p>
                <p><kbd>M</kbd> London mulligan</p>
                <p><kbd>1</kbd>–<kbd>9</kbd> Play card N from hand</p>
                <p><kbd>Ctrl+F</kbd> Search / tutor library</p>
                <p><kbd>Ctrl+Z</kbd> / <kbd>Ctrl+Y</kbd> Undo / Redo</p>
            </div>
            <div><h3>Hover any card + press</h3>
                <p><kbd>T</kbd> Tap / untap</p>
                <p><kbd>B</kbd> Move to Battlefield</p>
                <p><kbd>H</kbd> Move to Hand</p>
                <p><kbd>G</kbd> Move to Graveyard</p>
                <p><kbd>E</kbd> Move to Exile</p>
                <p><kbd>L</kbd> / <kbd>Shift+L</kbd> Top / bottom of library</p>
                <p><kbd>+</kbd> / <kbd>-</kbd> Add / remove +1/+1 counter</p>
                <p><kbd>C</kbd> Create token copy</p>
                <p><kbd>F</kbd> Flip / transform card</p>
                <p><kbd>Shift+F</kbd> Turn face-down / face-up</p>
                <p><kbd>P</kbd> Phase out / in</p>
                <p><kbd>Z</kbd> Toggle "Doesn't untap"</p>
            </div>
        </div>
        <div class="actions"><button type="button" class="btn primary" onclick="closeModal()">Got it</button></div>
    </div>`);
}

// ---- Hover Preview ----
function ptSetHover(uid) {
    ptHoverUid = uid;
    const pv = document.getElementById('ptPreview');
    if (!pv) return;
    if (!uid) { pv.classList.add('hidden'); return; }
    const f = ptFind(uid);
    if (!f || !f.o || !f.o.card) { pv.classList.add('hidden'); return; }
    const face = ptFace(f.o);
    if (!(face.img || face.imgS)) { pv.classList.add('hidden'); return; }
    const sup = ptCardSupport(f.o.card);
    pv.innerHTML = `<img src="${face.img || face.imgS}" alt="${esc(face.name)}">${f.o.faceDown ? '<div class="pt-pv-sup note">Face-down (2/2) · only you see this</div>' : ''}${sup.support !== 'full' ? `<div class="pt-pv-sup">${supportBadge(f.o.card)}</div>` : ''}`;
    pv.classList.remove('hidden');
}

// ---- Card Rendering ----
function ptCardHTML(o, zone) {
    const face = ptFace(o);
    const land = !o.faceDown && /\bLand\b/.test(face.type || '') && !/\bCreature\b/.test(face.type || '');
    const img = face.imgS || face.img;
    const sup = ptCardSupport(o.card);
    const hasBack = ptHasBack(o.card);
    const ptText = o.customPT
        ? o.customPT
        : o.faceDown
            ? `${2 + (o.counters || 0)}/${2 + (o.counters || 0)}`
            : (face.power !== undefined && face.toughness !== undefined && !Number.isNaN(Number(face.power))
                ? `${Number(face.power) + (o.counters || 0)}/${Number(face.toughness) + (o.counters || 0)}` : '');
    const extraBadges = [
        ...Object.entries(o.cCounters || {}).map(([k, v]) => `<span class="pt-tag">${esc(k)}: ${v}</span>`),
        ...(o.tags || []).map(t => `<span class="pt-tag kw">${esc(t)}</span>`)
    ].join('');
    return `<div class="pt-card${land && zone === 'bf' ? ' land' : ''}${o.tapped ? ' tapped' : ''}${o.noUntap ? ' frozen' : ''}${o.faceDown ? ' facedown' : ''}${o.phased ? ' phased' : ''}" draggable="true" data-uid="${o.uid}"
        onclick="ptCardClick(event, ${o.uid})" oncontextmenu="ptCardMenu(event, ${o.uid})" ondblclick="ptCardDouble(${o.uid})"
        onmouseenter="ptSetHover(${o.uid})" onmouseleave="if(ptHoverUid===${o.uid}) ptSetHover(null)"
        ondragstart="ptDragStart(event, ${o.uid})" title="${esc(o.faceDown ? `${face.name} (face-down)` : face.name)}" role="button" tabindex="0">
        ${o.faceDown
            ? `<span class="pt-back"><span>🃏</span><small>Face-down</small></span>`
            : (img ? `<img src="${zone === 'hand' ? (face.img || img) : img}" alt="${esc(face.name)}" draggable="false">` : `<span class="noimg">${esc(face.name)}${face.power !== undefined ? `<br>${esc(face.power)}/${esc(face.toughness)}` : ''}</span>`)}
        ${o.counters ? `<span class="ctr">${o.counters > 0 ? `+${o.counters}` : o.counters}</span>` : ''}
        ${o.noUntap ? `<span class="pt-frz" title="Doesn't untap">❄️</span>` : ''}
        ${o.phased ? `<span class="pt-phased-lbl">👻 Phased</span>` : ''}
        ${zone === 'bf' && extraBadges ? `<span class="pt-tags">${extraBadges}</span>` : ''}
        ${sup.support !== 'full' ? `<span class="pt-sup-dot sup-${sup.support}" title="Not fully automated: ${esc(sup.why || sup.support)}"></span>` : ''}
        ${zone === 'bf' && ptText ? `<span class="pt-pt">${esc(ptText)}</span>` : ''}
        ${zone === 'hand' && face.cost && typeof costHTML === 'function' ? `<span class="pt-hcost">${costHTML(face.cost)}</span>` : ''}
        ${zone === 'hand' && PT && PT.bottoming ? `<button type="button" class="pt-bot-btn" onclick="event.stopPropagation(); ptBottomFromHand(${o.uid})" title="Put on bottom of library">↓ Bottom</button>` : ''}
        ${hasBack ? `<button type="button" class="pt-flip-btn" onclick="event.stopPropagation(); ptFlip(${o.uid})" aria-label="Flip card" title="Transform / Flip (F)">🔄</button>` : ''}
        <button type="button" class="pt-dots" onclick="ptCardMenu(event, ${o.uid})" aria-label="Card actions" title="Card menu">⋮</button>
    </div>`;
}
function ptBottomFromHand(uid) {
    if (!PT || !PT.bottoming) return;
    ptMove(uid, 'library', 'bottom');
    PT.bottoming = Math.max(0, PT.bottoming - 1);
    if (!PT.bottoming) PT.mullBanner = false;
    ptRender();
}

// ---- Non-blocking Slide-over Zone / Tutor Drawer ----
function ptOpenZone(z) {
    PT.drawer = PT.drawer === z ? null : z;
    PT.drawerQ = '';
    ptRenderDrawer();
}
function ptCloseDrawer(andShuffle) {
    const wasLib = PT && PT.drawer === 'library';
    if (PT) { PT.drawer = null; PT.drawerQ = ''; }
    if (andShuffle && wasLib) ptShuffle();
    else ptRenderDrawer();
}
function ptRenderDrawer() {
    const el = document.getElementById('ptDrawer');
    if (!el || !PT) return;
    const z = PT.drawer;
    if (!z) { el.classList.add('hidden'); el.innerHTML = ''; return; }
    el.classList.remove('hidden');
    const q = (PT.drawerQ || '').trim().toLowerCase();
    const raw = z === 'library' ? PT.library : PT[z].slice().reverse();
    const list = q ? raw.filter(o => (o.card.name || '').toLowerCase().includes(q) || (o.card.type || '').toLowerCase().includes(q)) : raw;
    el.innerHTML = `
        <div class="pt-dr-head">
            <strong>${PT_ZONES[z]} (${PT[z].length})</strong>
            <div class="row" style="gap:4px;">
                ${z === 'library' ? `<button type="button" class="btn small primary" onclick="ptCloseDrawer(true)">🔀 Close &amp; Shuffle</button>` : ''}
                <button type="button" class="btn small" onclick="ptCloseDrawer(false)">✕</button>
            </div>
        </div>
        <div class="pt-dr-filter">
            <input type="search" id="ptDrSearch" value="${esc(PT.drawerQ)}" placeholder="🔍 Filter ${PT_ZONES[z].toLowerCase()}…" oninput="PT.drawerQ=this.value; ptRenderDrawerList()">
        </div>
        <div class="pt-dr-list" id="ptDrList"></div>`;
    ptRenderDrawerList(list);
}
function ptRenderDrawerList(precomputed) {
    const box = document.getElementById('ptDrList');
    if (!box || !PT || !PT.drawer) return;
    const z = PT.drawer;
    const q = (PT.drawerQ || '').trim().toLowerCase();
    const raw = z === 'library' ? PT.library : PT[z].slice().reverse();
    const list = precomputed || (q ? raw.filter(o => (o.card.name || '').toLowerCase().includes(q) || (o.card.type || '').toLowerCase().includes(q)) : raw);
    box.innerHTML = list.length ? list.map(o => `<div class="pt-dr-row" onmouseenter="ptSetHover(${o.uid})" onmouseleave="if(ptHoverUid===${o.uid}) ptSetHover(null)">
        <span class="pt-dr-nm">${esc(o.card.name)}</span>
        <span class="pt-dr-btns">
            ${z !== 'hand' ? `<button type="button" class="btn small" onclick="ptMove(${o.uid},'hand')">Hand</button>` : ''}
            ${z !== 'bf' ? `<button type="button" class="btn small primary" onclick="ptMove(${o.uid},'bf')">Play</button>` : ''}
            ${z !== 'gy' ? `<button type="button" class="btn small" onclick="ptMove(${o.uid},'gy')" title="Graveyard">🪦</button>` : ''}
        </span>
    </div>`).join('') : '<p class="note" style="padding:10px;">Empty.</p>';
}

// ---- Main Render ----
function ptRender() {
    if (!PT || $('playtest').classList.contains('hidden')) return;
    const lands = PT.bf.filter(o => !o.faceDown && /\bLand\b/.test(ptFace(o).type || '') && !/\bCreature\b/.test(ptFace(o).type || ''));
    const creatures = PT.bf.filter(o => o.faceDown || /\bCreature\b/.test(ptFace(o).type || ''));
    const other = PT.bf.filter(o => !lands.includes(o) && !creatures.includes(o));
    const untappedLands = lands.filter(o => !o.tapped).length;
    const unautoCount = ptDeckUnautomated([...PT.cards, PT.commander, PT.commander2].filter(Boolean)).length;
    const hasStarted = PT.turn > 1 || PT.bf.length > 0 || PT.gy.length > 0;

    $('ptTop').innerHTML = `
        <span class="title">🧪 ${esc(PT.name)}</span>
        <span class="badge">Turn ${PT.turn}</span>
        <span class="pt-life"><button class="btn small" onclick="ptAdjustLife(-1)" aria-label="Lose 1 life">−</button><b aria-label="Life">♥ ${PT.life}</b><button class="btn small" onclick="ptAdjustLife(1)" aria-label="Gain 1 life">+</button></span>
        ${PT.commander ? `<span class="badge" title="Commander tax (+2 per cast from command zone)">👑 +${PT.cmdTax}</span>` : ''}
        <button class="btn small primary" onclick="ptNextTurn()" title="Phase in, untap, clear pool & draw (N)">⏭ Next turn</button>
        <button class="btn small" onclick="ptDraw()" title="Draw a card (D)">${typeof uiIco === 'function' ? uiIco('phase-draw', '', 15) : ''}Draw</button>
        <button class="btn small" onclick="ptTapAllLands()" title="Tap all untapped lands (auto-floats mana)">💧 Tap lands</button>
        <button class="btn small" onclick="ptUntap()" title="Untap all (U)">↺ Untap</button>
        <button class="btn small" onclick="ptPeekModal('scry', 2)" title="Scry top cards">🔮 Scry</button>
        <button class="btn small" onclick="ptPeekModal('surveil', 2)" title="Surveil top cards">👁 Surveil</button>
        <button class="btn small" onclick="ptExileTop(1)" title="Impulse draw: exile top card of library">🔥 Exile top</button>
        <button class="btn small" onclick="ptMill(1)" title="Mill 1 card">🪦 Mill</button>
        <button class="btn small" onclick="ptBoardWipe()" title="Destroy all creatures (test board wipe recovery)">💥 Wipe</button>
        <button class="btn small" onclick="ptShuffle()" title="Shuffle library (S)">🔀 Shuffle</button>
        <button class="btn small" onclick="ptToken()" title="Create a token">＋ Token</button>
        <button class="btn small" onclick="ptPlayerCountersModal()" title="Poison, Energy, Experience, Rad, Monarch, Initiative, Day/Night">📊 Counters</button>
        <button class="btn small" onclick="ptDiceModal()" title="Coin, d4–d20 & Planar Die">🎲 Dice</button>
        <button class="btn small" onclick="ptUndo()"${PT.undo.length ? '' : ' disabled'} title="Undo (Ctrl+Z)">↶</button>
        <button class="btn small" onclick="ptRedo()"${PT.redo.length ? '' : ' disabled'} title="Redo (Ctrl+Y)">↷</button>
        <button class="btn small${unautoCount ? ' gold' : ''}" onclick="ptAuditModal()" title="View cards needing full automation">🔬 Audit${unautoCount ? ` (${unautoCount})` : ''}</button>
        ${hasStarted ? `<button class="btn small" onclick="ptRestart()" title="Restart playtest">↺ Restart</button>` : `<button class="btn small" onclick="ptMulligan()" title="London mulligan (M)">🔄 Mulligan${PT.mulligans ? ` (${PT.mulligans})` : ''}</button>`}
        <button class="btn small" onclick="ptKeysModal()" title="Keyboard shortcuts (?)">?</button>
        <button class="btn small danger" onclick="closePlaytest()" style="margin-left:auto;">✕ Close</button>`;

    const lane = (list, cls) => `<div class="pt-lane ${cls || ''}">${list.map(o => ptCardHTML(o, 'bf')).join('')}</div>`;
    // Group identical lands neatly into tidy stacks at the bottom of the battlefield
    const landStacksHTML = () => {
        const groups = new Map();
        lands.forEach(o => {
            const key = o.card.name || o.card.id;
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key).push(o);
        });
        return `<div class="pt-lands-dock">
            <div class="lane-label">🗺️ Lands · ${untappedLands}/${lands.length} untapped</div>
            <div class="pt-land-groups">${[...groups.entries()].map(([, arr]) =>
                `<div class="pt-land-stack">${arr.map(o => ptCardHTML(o, 'bf')).join('')}</div>`
            ).join('')}</div>
        </div>`;
    };
    const upperHTML = `${creatures.length ? `<div class="pt-zone-sec"><div class="lane-label">⚔️ Creatures (${creatures.length})</div>${lane(creatures)}</div>` : ''}${other.length ? `<div class="pt-zone-sec"><div class="lane-label">✨ Artifacts, Enchantments &amp; Planeswalkers (${other.length})</div>${lane(other)}</div>` : ''}`;
    const mullBannerHTML = PT.mullBanner
        ? `<div class="pt-mull-banner">${PT.bottoming
            ? `<span>🔄 <strong>Mulligan ${PT.mulligans}:</strong> Put <strong>${PT.bottoming}</strong> card${PT.bottoming === 1 ? '' : 's'} on the bottom of your library (click <strong>↓ Bottom</strong> on any card in hand).</span><span class="row" style="gap:6px;"><button type="button" class="btn small" onclick="ptMulligan()">Mulligan again</button></span>`
            : `<span>🔄 <strong>Mulligan 1 (Free in Commander):</strong> You keep all 7 cards!</span><span class="row" style="gap:6px;"><button type="button" class="btn small" onclick="ptMulligan()">Mulligan again</button><button type="button" class="btn small primary" onclick="ptKeepHand()">Keep hand</button></span>`
        }</div>` : '';
    $('ptField').innerHTML = mullBannerHTML + (PT.bf.length
        ? `<div class="pt-upper">${upperHTML || '<p class="note pt-upper-hint">Creatures, artifacts &amp; enchantments appear here.</p>'}</div>${lands.length ? landStacksHTML() : ''}`
        : '<div class="pt-empty-mat"><p class="note"><strong>Drag</strong> or <strong>double-click</strong> cards from your hand (or press <kbd>1</kbd>–<kbd>9</kbd>) to play them.</p><p class="note"><strong>Click</strong> permanents to tap · <strong>Right-click</strong> or hover + hotkey (<kbd>T</kbd> <kbd>G</kbd> <kbd>E</kbd> <kbd>+</kbd> <kbd>C</kbd>) · Press <kbd>?</kbd> for all shortcuts.</p></div>')
        + '<div id="ptPreview" class="pt-preview hidden" aria-hidden="true"></div>'
        + '<aside id="ptDrawer" class="pt-drawer hidden" aria-label="Zone browser"></aside>';

    const pile = (z, label) => {
        const top = z === 'library' ? PT.library[0] : PT[z][PT[z].length - 1];
        const showTop = z === 'library' && PT.revealTop && top;
        const face = z === 'library'
            ? (showTop ? `<img src="${top.card.imgS || top.card.img || ''}" alt="${esc(top.card.name)}" onmouseenter="ptSetHover(${top.uid})" onmouseleave="if(ptHoverUid===${top.uid}) ptSetHover(null)">` : (PT.library.length ? '<div class="back"></div>' : ''))
            : (top ? `<img src="${top.card.imgS || top.card.img || ''}" alt="">` : '');
        const extra = z === 'library'
            ? `<div class="pt-pile-acts" onclick="event.stopPropagation()"><button type="button" class="linkish" onclick="PT.revealTop=!PT.revealTop; ptRender()">${PT.revealTop ? '🙈 Hide top' : '👁 Reveal top'}</button>${showTop ? ` · <button type="button" class="linkish" onclick="ptMove(${top.uid},'bf')">Play</button>` : ''}</div>`
            : '';
        return `<div class="pt-pile${PT.drawer === z ? ' on' : ''}" data-zone="${z}" onclick="ptOpenZone('${z}')" ondragover="ptDragOver(event)" ondragleave="ptDragLeave(event)" ondrop="ptDrop(event, '${z}')"><span>${label} (${PT[z].length})</span>${face}${extra}</div>`;
    };
    $('ptSide').innerHTML = (PT.command.length || PT.commander ? pile('command', '👑 Command') : '') + pile('library', '📚 Library') + pile('gy', '🪦 Graveyard') + pile('exile', '🚫 Exile');
    $('ptHand').innerHTML = PT.hand.map(o => ptCardHTML(o, 'hand')).join('') || '<span class="note">No cards in hand. Press D to draw.</span>';

    const manaTotal = PT_MANA_KEYS.reduce((a, k) => a + (PT.mana[k] || 0), 0);
    const manaHTML = `<span class="pt-mana-pool" title="Floating mana (click +1, right-click -1)">
        ${PT_MANA_KEYS.map(k => `<button type="button" class="pt-mpip m-${k}${PT.mana[k] ? ' on' : ''}" onclick="ptAdjustMana('${k}', 1)" oncontextmenu="event.preventDefault(); ptAdjustMana('${k}', -1)"><span class="pip ${k}"></span><b>${PT.mana[k]}</b></button>`).join('')}
        <button type="button" class="pt-mpip pt-storm${PT.storm ? ' on' : ''}" onclick="PT.storm++; ptRender()" oncontextmenu="event.preventDefault(); PT.storm=Math.max(0,PT.storm-1); ptRender()" title="Storm count">⚡<b>${PT.storm}</b></button>
        ${manaTotal || PT.storm ? `<button type="button" class="linkish" onclick="ptClearMana()">Clear</button>` : ''}
        <button type="button" class="linkish" onclick="ptToggleAutoMana()" title="Auto-add mana when tapping lands/rocks">${PT.autoMana ? '⚡Auto' : 'Manual'}</button>
    </span>`;
    const pc = PT.pCounters || {};
    const pcBadges = [
        pc.poison ? `<span class="badge" onclick="ptPlayerCountersModal()" style="cursor:pointer;">☠️ ${pc.poison}</span>` : '',
        pc.energy ? `<span class="badge" onclick="ptPlayerCountersModal()" style="cursor:pointer;">⚡ ${pc.energy}</span>` : '',
        pc.exp ? `<span class="badge" onclick="ptPlayerCountersModal()" style="cursor:pointer;">✨ ${pc.exp}</span>` : '',
        pc.rad ? `<span class="badge" onclick="ptPlayerCountersModal()" style="cursor:pointer;">☢️ ${pc.rad}</span>` : '',
        pc.monarch ? `<span class="badge" onclick="ptPlayerCountersModal()" style="cursor:pointer;">👑 Monarch</span>` : '',
        pc.initiative ? `<span class="badge" onclick="ptPlayerCountersModal()" style="cursor:pointer;">🗺️ Initiative</span>` : '',
        pc.dayNight ? `<span class="badge" onclick="ptPlayerCountersModal()" style="cursor:pointer;">${pc.dayNight === 'day' ? '☀️ Day' : '🌙 Night'}</span>` : ''
    ].filter(Boolean).join(' ');
    const handLands = PT.hand.filter(o => /\bLand\b/.test(o.card.type || '')).length;
    $('ptFoot').innerHTML = `${manaHTML}${pcBadges ? `<span>${pcBadges}</span>` : ''}<span>✋ ${PT.hand.length} (${handLands} land${handLands === 1 ? '' : 's'})</span>${PT.bottoming ? `<span class="warn">Click ${PT.bottoming} card${PT.bottoming === 1 ? '' : 's'} in hand to bottom</span>` : ''}<span class="muted" style="margin-left:auto;">${esc(PT.log[PT.log.length - 1] || '')}</span>`;

    ['ptField', 'ptHand'].forEach(id => {
        const el = $(id);
        el.ondragover = ptDragOver; el.ondragleave = ptDragLeave;
        el.ondrop = e => ptDrop(e, el.dataset.zone);
    });
    if (PT.drawer) ptRenderDrawer();
}

// ---- Clicks & Context Menu ----
function ptCardClick(e, uid) {
    e.stopPropagation();
    const f = ptFind(uid);
    if (!f) return;
    if (f.z === 'hand' && PT.bottoming) {
        ptMove(uid, 'library', 'bottom');
        PT.bottoming--;
        ptRender();
        return;
    }
    if (f.z === 'bf') { ptTap(uid); return; }
    ptCardMenu(e, uid);
}
function ptPlayFaceDown(uid) {
    const f = ptFind(uid);
    if (!f) return;
    ptPushUndo();
    PT[f.z].splice(f.i, 1);
    const o = f.o;
    o.faceDown = true;
    o.tapped = false;
    if (f.z === 'hand' || f.z === 'command') { PT.mullBanner = false; PT.storm++; }
    PT.bf.push(o);
    ptLog(`Played ${o.card.name} face-down (2/2).`);
    closePtMenu();
    ptRender();
}
function ptCardMenu(e, uid) {
    e.preventDefault();
    e.stopPropagation();
    const f = ptFind(uid);
    if (!f) return;
    const hasBack = ptHasBack(f.o.card);
    const items = [];
    if (hasBack) items.push(['🔄 Flip / transform face', 'F', `ptFlip(${uid})`]);
    if (f.z === 'hand') {
        items.push(['🃏 Play face-down (2/2)', '⇧F', `ptPlayFaceDown(${uid})`]);
    }
    if (f.z === 'bf') {
        items.push(['↻ Tap / untap', 'T', `ptTap(${uid})`]);
        items.push([f.o.faceDown ? '🃏 Turn face-up' : '🃏 Turn face-down', hasBack ? '⇧F' : 'F', `ptFlip(${uid}, true)`]);
        items.push([f.o.phased ? '👻 Phase in' : '👻 Phase out', 'P', `ptPhase(${uid})`]);
        items.push(['＋1/＋1 counter', '+', `ptCounter(${uid}, 1)`]);
        items.push(['−1 counter', '-', `ptCounter(${uid}, -1)`]);
        items.push(['🏷️ Counters & keywords…', '', `ptCardCountersModal(${uid})`]);
        items.push(['⚔️ Set custom P/T…', '', `ptSetPT(${uid})`]);
        items.push([f.o.noUntap ? '☀️ Allow untap' : "❄️ Doesn't untap", 'Z', `ptFreeze(${uid})`]);
        items.push(['🐑 Token copy', 'C', `ptClone(${uid})`]);
    }
    Object.entries(PT_ZONES).forEach(([z, label]) => {
        if (z === f.z) return;
        const keyMap = { bf: 'B', hand: 'H', gy: 'G', exile: 'E', command: '' };
        if (z === 'library') {
            items.push(['⬆ Top of library', 'L', `ptMove(${uid}, 'library', 'top')`]);
            items.push(['⬇ Bottom of library', '⇧L', `ptMove(${uid}, 'library', 'bottom')`]);
            return;
        }
        if (z === 'command' && !([PT.commander, PT.commander2].some(c => c && f.o.card.id === c.id))) return;
        items.push([`→ ${label}`, keyMap[z] || '', `ptMove(${uid}, '${z}')`]);
    });
    items.push(['🔍 View card', '', `closePtMenu(); showCardSheet('${f.o.card.id}')`]);
    const menu = document.createElement('div');
    menu.className = 'pt-menu';
    menu.id = 'ptMenu';
    menu.innerHTML = `<div class="mh">${esc(f.o.card.name)}</div>${items.map(([label, key, fn]) => `<button type="button" onclick="${fn}"><span>${label}</span>${key ? `<kbd>${key}</kbd>` : ''}</button>`).join('')}`;
    closePtMenu();
    document.body.appendChild(menu);
    const r = menu.getBoundingClientRect();
    menu.style.left = `${Math.min(e.clientX, innerWidth - r.width - 8)}px`;
    menu.style.top = `${Math.min(e.clientY, innerHeight - r.height - 8)}px`;
}
function closePtMenu() { const m = $('ptMenu'); if (m) m.remove(); }
document.addEventListener('click', e => { if (!e.target.closest('#ptMenu')) closePtMenu(); });
function ptCardDouble(uid) {
    const f = ptFind(uid);
    if (!f) return;
    if (f.z === 'hand' || f.z === 'command') ptMove(uid, 'bf');
}

// ---- Drag & Drop ----
function ptDragStart(e, uid) { e.dataTransfer.setData('text/plain', String(uid)); e.dataTransfer.effectAllowed = 'move'; closePtMenu(); ptSetHover(null); }
function ptDragOver(e) { e.preventDefault(); e.currentTarget.classList.add('drop'); }
function ptDragLeave(e) { e.currentTarget.classList.remove('drop'); }
function ptDrop(e, zone) {
    e.preventDefault();
    e.currentTarget.classList.remove('drop');
    const uid = Number(e.dataTransfer.getData('text/plain'));
    if (uid) ptMove(uid, zone, 'top');
}

function closePlaytest() {
    $('playtest').classList.add('hidden');
    document.body.style.overflow = '';
    closePtMenu();
    ptHoverUid = null;
    PT = null;
}

// ---- Keyboard Shortcuts (Hover-Targeted + Global) ----
document.addEventListener('keydown', e => {
    if (!PT || $('playtest').classList.contains('hidden')) return;
    if (/input|textarea|select/i.test((e.target && e.target.tagName) || '')) {
        if (e.key === 'Escape') { e.target.blur(); ptCloseDrawer(false); }
        return;
    }
    if ($('modalHost').innerHTML) return;
    const k = (e.key || '').toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); if (e.shiftKey) ptRedo(); else ptUndo(); return; }
    if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); ptRedo(); return; }
    if ((e.ctrlKey || e.metaKey) && k === 'f') { e.preventDefault(); PT.drawer = 'library'; PT.drawerQ = ''; ptRenderDrawer(); setTimeout(() => { const i = $('ptDrSearch'); if (i) i.focus(); }, 20); return; }
    if (e.altKey && !e.ctrlKey && !e.metaKey && /^[1-9]$/.test(e.key)) { e.preventDefault(); ptPeekModal('peek', Number(e.key)); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    if (e.key === '?') { e.preventDefault(); ptKeysModal(); return; }
    if (k === 'escape') { closePtMenu(); ptCloseDrawer(false); return; }

    // Hover-targeted card actions
    if (ptHoverUid) {
        const f = ptFind(ptHoverUid);
        if (f) {
            if (k === 't' && f.z === 'bf') { e.preventDefault(); ptTap(ptHoverUid); return; }
            if (k === 'b' && f.z !== 'bf') { e.preventDefault(); ptMove(ptHoverUid, 'bf'); return; }
            if (k === 'h' && f.z !== 'hand') { e.preventDefault(); ptMove(ptHoverUid, 'hand'); return; }
            if (k === 'g' && f.z !== 'gy') { e.preventDefault(); ptMove(ptHoverUid, 'gy'); return; }
            if (k === 'e' && f.z !== 'exile') { e.preventDefault(); ptMove(ptHoverUid, 'exile'); return; }
            if (k === 'l') { e.preventDefault(); ptMove(ptHoverUid, 'library', e.shiftKey ? 'bottom' : 'top'); return; }
            if (k === 'c' && f.z === 'bf') { e.preventDefault(); ptClone(ptHoverUid); return; }
            if (k === 'f') { e.preventDefault(); if (f.z === 'hand' && e.shiftKey) ptPlayFaceDown(ptHoverUid); else ptFlip(ptHoverUid, e.shiftKey); return; }
            if (k === 'p' && f.z === 'bf') { e.preventDefault(); ptPhase(ptHoverUid); return; }
            if (k === 'z' && f.z === 'bf') { e.preventDefault(); ptFreeze(ptHoverUid); return; }
            if ((e.key === '+' || e.key === '=') && f.z === 'bf') { e.preventDefault(); ptCounter(ptHoverUid, 1); return; }
            if (e.key === '-' && f.z === 'bf') { e.preventDefault(); ptCounter(ptHoverUid, -1); return; }
        }
    }

    // 1-9 plays card N from hand directly to battlefield
    if (/^[1-9]$/.test(k)) {
        const idx = Number(k) - 1;
        if (PT.hand[idx]) { e.preventDefault(); ptMove(PT.hand[idx].uid, 'bf'); return; }
    }
    if (k === 'd') ptDraw();
    else if (k === 'n') ptNextTurn();
    else if (k === 'u') ptUntap();
    else if (k === 's') ptShuffle();
    else if (k === 'm') ptMulligan();
});
