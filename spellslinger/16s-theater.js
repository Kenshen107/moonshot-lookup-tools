// Spellslinger Duels - 🎬 Bot Theater, the clean recording screen and the card spotlight (2026-12-28, owner: tools for making videos)
//   Bot Theater: 2 to 4 computer players play Commander at a speed you can follow while you watch. It is an ordinary game with no person in it
//   (G.hotseat = { theater: true }, so nobody is "you"), so nothing pays coins, counts as a win or is uploaded. Every game has a seed, so
//   "Watch it again" plays the same game move for move. Pause, one step at a time, four speeds, and a camera that follows the turn or stays on a seat.
//   Recording screen (any game): a side rail with the card spotlight, a place for your webcam and (in the theater only) every hand, and a clean
//   screen that hides tools and notes. The rail narrows the table instead of covering it, so nothing on the board is ever hidden.
const REC = Object.assign({ spot: false, rail: 'off', cam: 'frame', clean: false }, store.get('recPrefs', {}));
const TH = { paused: false, step: false, held: false, speed: 1, cam: 'turn', wait: [], last: null, leftAt: 0, building: false };
const theaterOn = () => !!(G && G.hotseat && G.hotseat.theater && !$('game').classList.contains('hidden'));
const recInGame = () => !!G && !$('game').classList.contains('hidden');
const recWide = () => innerWidth >= 1000;
// The theater turns the rail and spotlight on unless you switched them off for it
const recRail = () => (!recInGame() || !recWide() ? 'off' : REC.rail !== 'off' ? REC.rail : theaterOn() && !REC.thRailOff ? 'right' : 'off');
const recSpot = () => recInGame() && (REC.spot || (theaterOn() && !REC.thSpotOff));

// ---- The recording screen ----
function recSet(k, v) {
    if (k === 'rail' && theaterOn()) REC.thRailOff = v === 'off';
    if (k === 'spot' && theaterOn()) { REC.thSpotOff = !v; if (!v) REC.spot = false; }
    else REC[k] = v;
    if (k === 'rail' && v === 'off') REC.rail = 'off';
    store.set('recPrefs', REC);
    recApply();
    if (recInGame()) { renderGame.fitKey = ''; renderGame(); }
    if ($('recPanel')) recPanel();
}
function recApply() {
    const b = document.body, rail = recRail(), on = recInGame();
    b.classList.toggle('rec-clean', on && REC.clean);
    b.classList.toggle('rec-theater', theaterOn());
    b.classList.toggle('rec-spot', recSpot());
    b.dataset.rail = rail;
    let el = $('recRail');
    if (rail === 'off') { if (el) el.remove(); }
    else {
        if (!el) {
            el = document.createElement('aside'); el.id = 'recRail'; el.setAttribute('aria-label', 'Recording rail');
            el.innerHTML = '<div id="recSpotBox"></div><div id="recHands"></div><div id="recCam"></div>';
            document.body.appendChild(el); // not inside the table: big hits shake the table, and the webcam space must stay still
        }
        el.dataset.cam = REC.cam;
        $('recCam').innerHTML = REC.cam === 'off' ? '' : '<span>Webcam</span>';
        recSpotDraw();
    }
    if (rail !== 'off' && $('recSpotFloat')) $('recSpotFloat').remove();
    recHands();
    theaterBar();
    recWake();
}
function recPanel() {
    const seg = (k, cur, opts) => `<div class="seg" role="group">${opts.map(([v, l]) => `<button type="button" aria-pressed="${cur === v}" onclick="recSet('${k}', ${typeof v === 'boolean' ? v : `'${v}'`})">${l}</button>`).join('')}</div>`;
    const rail = REC.rail !== 'off' ? REC.rail : theaterOn() && !REC.thRailOff ? 'right' : 'off';
    menuSheet('Recording screen', `<div id="recPanel" class="rec-panel">
        <div><strong>Card spotlight</strong><p class="note">Shows each card big as it's played.</p>${seg('spot', REC.spot || (theaterOn() && !REC.thSpotOff), [[true, 'On'], [false, 'Off']])}</div>
        <div><strong>Side rail</strong><p class="note">Holds the spotlight and your webcam beside the table${recWide() ? '' : '. It needs a screen at least 1000 pixels wide, so it is hidden here'}.</p>${seg('rail', rail, [['off', 'Off'], ['left', 'Left'], ['right', 'Right']])}</div>
        <div><strong>Webcam space</strong><p class="note">In OBS, put your camera on top of the box.</p>${seg('cam', REC.cam, [['frame', 'Frame'], ['green', 'Green'], ['off', 'None']])}</div>
        <div><strong>Clean screen</strong><p class="note">Hides tools, notes and the log. Press <kbd>C</kbd> to switch it any time.</p>${seg('clean', REC.clean, [[true, 'On'], [false, 'Off']])}</div>
    </div>`);
}

// ---- The spotlight ----
const SPOT = { card: null, cap: '', pin: false, timer: null };
function spotlightCard(card, cap, pin) {
    if (!card || !recSpot()) return;
    if (SPOT.card === card && SPOT.cap === cap) return;
    SPOT.card = card; SPOT.cap = cap || ''; SPOT.pin = !!pin;
    recSpotDraw(true);
}
// The card a play-by-play line is about. A bot is called by its commander's name ("Isshin casts Sol Ring"), so only a card named after the verb counts.
const SPOT_VERB = /\b(?:casts?|plays?|activates?|equips?|cycles?|foretells?|crews?|saddles?|counters?|attacks? with)\b/;
function spotlightLine(msg, cards, turn) {
    if (turn) { if (cards[0]) spotlightCard(cards[0], (msg.match(/Turn \d+/) || [''])[0]); return; }
    const m = SPOT_VERB.exec(msg); if (!m) return;
    // the longest name at the first place a card is named after the verb
    const rest = msg.slice(m.index + m[0].length), at = c => rest.indexOf(c.name);
    const all = cards.length ? cards : [], c = all.filter(x => at(x) >= 0).sort((a, b) => at(a) - at(b) || b.name.length - a.name.length)[0];
    if (!c) return;
    const by = msg.slice(0, m.index + m[0].length).replace(/^— /, '').trim();
    spotlightCard(c, by.length <= 60 ? by : '');
}
function recSpotHTML() {
    const c = SPOT.card;
    if (!c) return '<p class="note">Cards show here as they are played.</p>';
    return `${c.img || c.imgS ? `<img src="${esc(c.img || c.imgS)}" alt="${esc(c.name)}">` : `<div class="noimg">${esc(c.name)}</div>`}
        <div class="rec-cap">${SPOT.cap ? `<span>${esc(SPOT.cap)}</span>` : ''}<strong>${esc(c.name)}</strong>${c.text ? `<p>${inlineManaHTML(c.text)}</p>` : ''}</div>`;
}
function recSpotDraw(fresh) {
    const box = $('recSpotBox'), show = recSpot();
    clearTimeout(SPOT.timer);
    if (box) {
        const html = show ? recSpotHTML() : '';
        if (box.innerHTML !== html) box.innerHTML = html;
        if (fresh) { box.classList.remove('pop'); void box.offsetWidth; box.classList.add('pop'); }
        return;
    }
    let f = $('recSpotFloat');
    if (!show || !SPOT.card || !fresh) { if (!show && f) f.remove(); return; }
    if (!f) { f = document.createElement('div'); f.id = 'recSpotFloat'; f.setAttribute('aria-hidden', 'true'); $('game').appendChild(f); }
    f.innerHTML = recSpotHTML();
    f.classList.remove('pop'); void f.offsetWidth; f.classList.add('pop');
    const hide = () => { if (TH.paused && theaterOn()) { SPOT.timer = setTimeout(hide, 500); return; } const x = $('recSpotFloat'); if (x) x.remove(); };
    SPOT.timer = setTimeout(hide, SPOT.pin ? 7000 : 3600);
}
// Every hand but the one at the bottom of the table (theater only: a hand is never shown in a game with a person in it)
function recHands() {
    const el = $('recHands'); if (!el) return;
    if (!theaterOn()) { setHTML(el, ''); return; }
    setHTML(el, G.players.filter(P => P !== me()).map(P => `<div class="rec-hand${P.out ? ' out' : ''}"><div class="rec-hn">${esc(theaterName(P))} <span>${P.out ? 'out' : `✋ ${P.hand.length}`}</span></div>
        <div class="rec-hc" style="--n:${Math.max(1, P.hand.length)}">${P.out ? '' : P.hand.map(o => `<button type="button" onclick="showGameCard(${o.uid})" title="${esc(o.card.name)}">${o.card.img || o.card.imgS ? `<img src="${esc(o.card.imgS || o.card.img)}" alt="${esc(o.card.name)}">` : `<span class="noimg">${esc(o.card.name)}</span>`}</button>`).join('')}</div></div>`).join(''));
}

// ---- The theater ----
const theaterName = P => (P.char ? `${who(P)} · ${P.name.split(',')[0]}` : P.name.split(',')[0]);
const thSetup = () => Object.assign({ n: 4, seats: ['random', 'random', 'random', 'random'], lists: [] }, store.get('theaterSetup', {}));
function theaterPanel() {
    if (typeof LIVE !== 'undefined' && LIVE.on) { toast('Leave your online game first.'); return; }
    const s = thSetup();
    showModal(`<h2>🎬 Bot Theater</h2>
        <p class="note">Computer players battle while you watch. You see every hand, and you can pause at any time. Games here don't change your coins or your record.</p>
        <div class="chips" role="group" aria-label="Players" style="margin:10px 0;">${[2, 3, 4].map(n => `<button type="button" class="chip${s.n === n ? ' on' : ''}" onclick="theaterSet('n', ${n})">${n === 2 ? '⚔️ 1 vs 1' : `👥 ${n} players`}</button>`).join('')}</div>
        <div class="pod-seats">${Array.from({ length: s.n }, (_, k) => seatButton(k + 1, `Seat ${k + 1}`, theaterPickName(s.seats[k])).replace(/chooseSeatDeck\(\d+\)/, `theaterChoose(${k})`)).join('')}</div>
        <div class="row" style="margin-top:14px; gap:8px; flex-wrap:wrap;">
            <button class="btn primary" onclick="theaterGo()">▶ Start the show</button>
            <button class="btn" onclick="theaterSet('seats', ['random', 'random', 'random', 'random'])">🎲 All random</button>
            ${TH.last ? '<button class="btn" onclick="closeModal(); theaterReplay()">🔁 Watch the last game again</button>' : ''}
            <button class="btn" onclick="closeModal()">Close</button>
        </div>`);
}
const theaterPickName = p => (String(p || 'random').split('|')[0] === 'random' ? 'Random deck' : seatPickLabel(p));
function theaterSet(k, v) { const s = thSetup(); s[k] = v; store.set('theaterSetup', s); theaterPanel(); }
function theaterChoose(k) {
    const s = thSetup();
    openDeckChooser({
        title: `Deck for seat ${k + 1}`, format: 'commander', value: s.seats[k] || 'random',
        items: dchSavedAll('commander', { others: true }).concat(VERIFIED_DECKS.map(v => dchVerifiedItem(v))),
        special: ['surprise', 'commander', 'paste'], pasteText: s.lists[k] || '',
        onPick: x => { const t = thSetup(); if (x.value === 'list') { t.lists[k] = x.text; t.seats[k] = 'l|' + x.name; } else t.seats[k] = x.value; store.set('theaterSetup', t); theaterPanel(); }
    });
}
async function theaterGo() {
    if (TH.building) return;
    const s = thSetup(); TH.building = true;
    showModal('<h2>Setting the stage...</h2><p class="loading">Building the decks...</p>');
    try {
        const taken = new Set(), decks = Array(s.n).fill(null);
        const add = d => { if (d && d.commander) taken.add(d.commander.name.toLowerCase()); };
        // Chosen decks first, so a random seat never repeats one of their commanders
        for (let k = 0; k < s.n; k++) {
            const p = String(s.seats[k] || 'random');
            if (p === 'random') continue;
            decks[k] = p.startsWith('l|') ? await listToOppDeck(s.lists[k] || '', 'commander') : await podPickDeck(p, k);
            if (!decks[k]) throw new Error(`The deck for seat ${k + 1} could not be loaded. Pick another one.`);
            add(decks[k]);
        }
        for (let k = 0; k < s.n; k++) if (!decks[k]) { decks[k] = await buildAiCommanderDeck({ avoid: taken }); add(decks[k]); }
        decks.forEach(d => { if (!PLAYSTYLES[d.aiStyle]) d.aiStyle = inferStyle(d.entries); });
        closeModal();
        await theaterStart(decks, Math.floor(Math.random() * 2147483646) + 1); // picks which game to play, not a rule inside it
    } catch (e) {
        console.error(e);
        showModal(`<h2>Couldn't start the show</h2><p class="warn">${esc(e.message)}</p><div class="row" style="margin-top:12px;"><button class="btn primary" onclick="theaterPanel()">Back</button></div>`);
    } finally { TH.building = false; }
}
async function theaterStart(decks, seed) {
    // A show that was left halfway may still be finishing its last step: let it stop before a new game takes the table
    const since = Date.now() - TH.leftAt;
    if (since < 2500) await new Promise(r => setTimeout(r, 2500 - since));
    TH.last = { decks, seed }; TH.paused = false; TH.step = false; TH.held = false; TH.cam = decks.length > 2 ? 'turn' : 0;
    SPOT.card = null;
    GAME_RNG = liveRng(seed);
    const names = {}; decks.forEach(d => { const n = d.commander ? d.commander.name : d.name; names[n] = (names[n] || 0) + 1; d.seatName = names[n] > 1 ? `${n} ${names[n]}` : ''; });
    newGame(decks[0], decks[1], { theater: true, accounts: [], decks: [], bots: decks });
    recApply();
}
function theaterReplay() { if (TH.last) theaterStart(TH.last.decks, TH.last.seed); }
async function theaterAgain(same) { theaterLeave(); if (same) theaterReplay(); else if (TH.last) await theaterStart(TH.last.decks, Math.floor(Math.random() * 2147483646) + 1); }
function theaterCleanup() {
    if (!G || !G.hotseat || !G.hotseat.theater) return;
    if (!G.over) { G.over = true; TH.leftAt = Date.now(); }
    TH.paused = false; TH.step = false; TH.held = false; GAME_RNG = null;
    actReset(); TH.wait.splice(0).forEach(r => r());
    if ($('talkLayer')) $('talkLayer').innerHTML = '';
}
function theaterLeave() { theaterCleanup(); closeModal(); leaveGame(); }
function theaterEnd(winner, reason) {
    log(`Game over: ${reason}`);
    window.lastResult = { winner, reason, turns: G.turn };
    GAME_RNG = null;
    renderGame();
    const W = winner === null || winner === undefined ? null : G.players[winner], c = W && playerCmdr(W);
    showModal(`<div class="end-summary ${W ? 'win' : 'draw'}"><h2>${W ? `🏆 ${esc(theaterName(W))} wins!` : '🤝 Draw'}</h2>${c && c.card && c.card.img ? `<img class="th-win" src="${esc(c.card.img)}" alt="${esc(c.card.name)}">` : ''}
        <p class="end-reason">${esc(reason)}</p><p class="note">${G.turn} turns</p>
        <div class="row" style="justify-content:center; gap:8px; flex-wrap:wrap; margin-top:12px;"><button class="btn primary" onclick="theaterAgain(true)">🔁 Watch it again</button><button class="btn" onclick="theaterAgain(false)">🔀 Same decks, new game</button><button class="btn" onclick="theaterLeave(); theaterPanel()">🎬 Change decks</button><button class="btn" onclick="closeModal()">👁 Look at the table</button><button class="btn" onclick="theaterLeave()">✕ Leave</button></div></div>`);
}

// ---- Pause, step, speed, camera ----
function theaterPause(v) {
    TH.paused = v === undefined ? !TH.paused : v;
    if (!TH.paused) theaterRelease();
    theaterBar();
}
function theaterRelease() { TH.wait.splice(0).forEach(r => r()); if (TH.held) { TH.held = false; actNext(); } }
function theaterStep() { TH.step = true; TH.paused = false; theaterRelease(); theaterBar(); }
function theaterSpeed(v) { TH.speed = v; setGameSpeed(v < 1 ? 1 : v); theaterBar(); }
function theaterCam(v) { TH.cam = v === 'turn' ? 'turn' : Number(v); G.focusPick = undefined; renderGame(); }
async function theaterGate() { while (TH.paused && theaterOn() && !G.over) await new Promise(r => TH.wait.push(r)); }
function theaterBar() {
    let el = $('theaterBar');
    if (!theaterOn()) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'theaterBar'; el.setAttribute('role', 'toolbar'); el.setAttribute('aria-label', 'Bot Theater controls'); $('game').appendChild(el); }
    setHTML(el, `<button type="button" class="btn small primary" onclick="theaterPause()" title="Pause or play (Space)">${TH.paused ? '▶ Play' : '⏸ Pause'}</button>
        <button type="button" class="btn small" onclick="theaterStep()" title="Show one step, then pause (right arrow)" aria-label="One step">⏭</button>
        <select aria-label="Speed" title="Speed" class="th-speed" onchange="theaterSpeed(Number(this.value))">${[[0.5, '½×'], [1, '1×'], [2, '2×'], [4, '4×']].map(([v, l]) => `<option value="${v}"${TH.speed === v ? ' selected' : ''}>${l}</option>`).join('')}</select>
        <select title="Whose side of the table to watch from" aria-label="Whose side of the table to watch from" onchange="theaterCam(this.value)"><option value="turn"${TH.cam === 'turn' ? ' selected' : ''}>Follow the turn</option>${G.players.map(P => `<option value="${P.i}"${TH.cam === P.i ? ' selected' : ''}>${esc(theaterName(P))}</option>`).join('')}</select>
        <button type="button" class="btn small" onclick="recPanel()" title="Recording screen: webcam space, spotlight, clean screen" aria-label="Recording screen">🎥</button>
        <button type="button" class="btn small" onclick="logSheet()" aria-label="Game log" title="Game log">📜</button>
        <button type="button" class="btn small danger" onclick="theaterLeave()" aria-label="Leave the theater" title="Leave">✕</button>`);
    // It sits at the right of the bottom player's bar, clear of the hand (phones: along the bottom edge)
    el.style.bottom = recWide() ? `${Math.max(8, Math.round($('game').getBoundingClientRect().bottom - $('meBar').getBoundingClientRect().bottom) + 6)}px` : '';
}

// ---- Hooks into the table ----
{
    const ad = actDrain; actDrain = function () { const p = ad.apply(this, arguments); return theaterOn() ? p.then(theaterGate) : p; };
    const bt = botThink; botThink = function () { const p = bt.apply(this, arguments); return theaterOn() ? p.then(theaterGate) : p; };
    const as = actScale; actScale = function (ms) { return as(theaterOn() && TH.speed < 1 ? ms / TH.speed : ms); };
    const an = actNext;
    actNext = function () {
        if (theaterOn() && TH.paused && !G.over) { TH.held = true; clearTimeout(actTimer); return; }
        an.apply(this, arguments);
        if (theaterOn() && TH.step && actCur) { TH.step = false; TH.paused = true; theaterBar(); }
    };
    const ra = renderAct;
    renderAct = function () {
        ra.apply(this, arguments);
        if (recSpot() && actCur) spotlightLine(actCur.msg, actCur.cards, actCur.turn);
    };
    // Your own plays aren't in the play-by-play panel, so they come from the log line
    const sb = showActBanner;
    showActBanner = function (msg) {
        const n = actQ.length, cur = actCur;
        const r = sb.apply(this, arguments);
        if (recSpot() && actOn() && actQ.length === n && actCur === cur ) spotlightLine(msg, actCards(msg));
        return r;
    };
    const rg = renderGame;
    renderGame = function () {
        if (theaterOn()) { $('game').scrollTop = 0; const A = G.players[G.active], S = G.players[TH.cam]; G.view = TH.cam === 'turn' || !S || S.out ? (A && !A.out ? A.i : G.view) : TH.cam; }
        const r = rg.apply(this, arguments);
        if (recInGame() && (document.body.dataset.rail !== recRail() || document.body.classList.contains('rec-theater') !== theaterOn())) recApply();
        else if (theaterOn()) { recHands(); theaterBar(); }
        return r;
    };
    // Watching only: a tap on a card puts it in the spotlight, and nothing at the table can be played or changed
    const sg = showGameCard;
    showGameCard = function (uid) {
        if (!theaterOn()) return sg.apply(this, arguments);
        const o = findObj(uid); if (!o) return;
        if (recSpot()) { spotlightCard(o.card, theaterName(G.players[o.owner]), true); return; }
        const id = o.card.id; if (!CARDS.has(id)) { toast(o.card.name); return; } showCardSheet(id);
    };
    const pc = permClick; permClick = function (uid) { if (theaterOn()) { showGameCard(uid); return; } return pc.apply(this, arguments); };
    for (const [name, fn] of [['pickTarget', pickTarget], ['playerSheet', playerSheet], ['adjPlayer', adjPlayer], ['endMyTurn', endMyTurn], ['concede', concede], ['tapAllLands', tapAllLands], ['goToCombat', goToCombat]])
        window[name] = function () { if (theaterOn()) return; return fn.apply(this, arguments); };
    const bm = barMenu; barMenu = function () { if (theaterOn()) { recPanel(); return; } return bm.apply(this, arguments); };
    const gm = gameMenu; gameMenu = function () { if (theaterOn()) { recPanel(); return; } return gm.apply(this, arguments); };
    const ef = endFriendGame; endFriendGame = function (winner, reason) { if (G.hotseat && G.hotseat.theater) { theaterEnd(winner, reason); return; } return ef.apply(this, arguments); };
    const lg = leaveGame; leaveGame = function () { theaterCleanup(); const r = lg.apply(this, arguments); recApply(); return r; };
    const fx = forceExitGame; forceExitGame = function () { try { theaterCleanup(); } catch (e) { /* a broken table still has to close */ } const r = fx.apply(this, arguments); recApply(); return r; };
}
window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || !recInGame() || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    const k = (e.key || '').toLowerCase(), modal = !!($('modalHost').innerHTML.trim() || $('sheetHost').innerHTML.trim());
    if (modal) return;
    const act = k === 'c' && !e.shiftKey ? () => recSet('clean', !REC.clean) : !theaterOn() ? null
        : k === ' ' ? (/^BUTTON$/.test(e.target.tagName) && !e.target.closest('#game') ? null : () => theaterPause()) : k === 'arrowright' ? theaterStep : null;
    if (!act) return;
    e.preventDefault(); e.stopImmediatePropagation(); act();
}, true);
window.addEventListener('resize', () => { if (recInGame() && document.body.dataset.rail !== recRail()) { recApply(); renderGame(); } });
// On a clean screen the theater's controls and the pointer fade away while the mouse is still
{
    let idle = null;
    var recWake = () => { document.body.classList.remove('rec-idle'); clearTimeout(idle); idle = setTimeout(() => { if (theaterOn() && REC.clean && !$('sheetHost').innerHTML && !$('modalHost').innerHTML) document.body.classList.add('rec-idle'); }, 2500); };
    ['pointermove', 'pointerdown', 'keydown'].forEach(ev => window.addEventListener(ev, recWake, { passive: true }));
}
