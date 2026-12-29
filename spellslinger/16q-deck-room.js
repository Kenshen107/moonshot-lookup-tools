// =====================================================================
// Build together: a shared deckbuilding room (2026-12-26, owner's go-ahead on the first version).
//
// Up to 8 people open one invite link and edit one deck. The room server (spellslinger-data, src/deckroom.js) owns the list: this file sends edits and draws what comes back, so two
// people changing the deck at once can't end up with different lists. The deck is any real card (nobody has to own it); "Save to my decks" goes through the normal decklist import.
// DR is this browser's place in the room; DR.deck = { rev, name, format, cards: { id: { n, name, by } }, maybe: { id: { name, by, votes } }, cmd1, cmd2 }.
// Only this file's drSend() talks to the room. Everything other people typed goes through esc(), and card ids are checked (DR_ID) before they reach the page.
// Browser only: tools/build_engine.mjs leaves it out of the server's engine.
// =====================================================================
const DR = { ws: null, code: '', token: '', you: -1, joined: false, shown: false, link: '', deck: null, people: [], log: [], chat: [], hand: null, side: 'maybe', tab: 'deck', unread: 0, hits: [], q: '', fit: true, tries: 0, timer: null, beat: null, seen: 0 };
const DR_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DR_COLS = ['--brand-light', '--gold', '--color-success', '--color-error', '--color-link', '--chart-bar-2', '--color-warning', '--text-soft'];
const drCol = seat => `var(${DR_COLS[((seat % 8) + 8) % 8]})`;
const drWho = seat => { const p = DR.people.find(x => x.seat === seat); return p ? p.name : 'Someone'; };
const drDot = seat => `<span class="dkr-dot" style="--sc:${drCol(seat)}" title="${esc(drWho(seat))}">${esc((drWho(seat)[0] || '?').toUpperCase())}</span>`;
const drRooms = () => store.get('deckRooms', []) || [];
function drRemember() { store.set('deckRooms', [{ code: DR.code, token: DR.token, name: DR.deck.name, at: Date.now() }].concat(drRooms().filter(r => r.code !== DR.code)).slice(0, 8)); }
const drMyName = () => (typeof accounts === 'object' && accounts && accounts.current) || 'Player';

// ---- The connection
async function drCreate(deck) {
    let r; try { r = await fetch(liveHttp() + '/api/decks', { method: 'POST' }); } catch (e) { throw new Error('Could not reach the server. Check your connection.'); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.code) throw new Error(r.status === 404 ? 'Shared deckbuilding is not switched on for this server yet.' : j.error || 'Could not make a room. Try again.');
    if (deck) DR.load = deck;
    return j.code;
}
function drJoin(code, name) {
    code = String(code || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{4,8}$/.test(code)) return Promise.reject(new Error('Type the 6-letter room code.'));
    if (DR.joined && DR.code === code) { drShow(); return Promise.resolve(); }
    drClose();
    const old = drRooms().find(r => r.code === code);
    Object.assign(DR, { code, token: old ? old.token : '', name: name || drMyName(), tries: 0 });
    return drConnect().then(() => { drRemember(); drShow(); if (DR.load) { if (!drCount() && !Object.keys(DR.deck.maybe).length) drSend({ t: 'load', deck: DR.load }); DR.load = null; } });
}
function drConnect() {
    return new Promise((res, rej) => {
        const code = DR.code; let done = false;
        const fail = async () => { if (done) return; done = true; let j = null; try { j = await (await fetch(`${liveHttp()}/api/decks/${encodeURIComponent(code)}`)).json(); } catch (e) { /* offline */ } const gone = !!(j && j.exists === false); const e = new Error(!j ? 'Could not reach the server.' : gone ? 'There is no room with that code. Rooms close after 30 days without a visit.' : 'That room is full.'); e.gone = gone; rej(e); };
        let ws; try { ws = new WebSocket(`${liveWs()}/wsd/${encodeURIComponent(code)}?name=${encodeURIComponent(DR.name || drMyName())}${DR.token ? '&token=' + encodeURIComponent(DR.token) : ''}`); } catch (e) { fail(); return; }
        DR.ws = ws;
        ws.onmessage = ev => { if (DR.ws !== ws) return; DR.seen = Date.now(); let m; try { m = JSON.parse(ev.data); } catch (e) { return; } drOnMsg(m); if (m.t === 'hello' && !done) { done = true; res(); } };
        ws.onclose = ev => { if (DR.ws !== ws) return; DR.ws = null; if (!done) { fail(); return; }
            if (ev.code === 4000) { drClose(); toast('This room is open in another tab of yours.'); return; }
            drSetLink('wait'); drRetry(); };
    });
}
function drRetry() {
    clearTimeout(DR.timer); if (!DR.joined) return;
    DR.timer = setTimeout(() => { if (!DR.joined || DR.ws) return; DR.tries++; drConnect().catch(e => { if (!DR.joined) return; if (e.gone) { drClose(); toast(e.message); } else drRetry(); }); }, Math.min(15000, 500 * 2 ** Math.min(DR.tries, 5)));
}
function drBeat() { // a phone that slept or a dropped network leaves a socket that looks open: no answer for 25 seconds means it is dead
    if (!DR.joined || !DR.ws || DR.ws.readyState !== 1) return;
    if (Date.now() - DR.seen > 25000) { const ws = DR.ws; DR.ws = null; try { ws.close(); } catch (e) { /* gone */ } drSetLink('wait'); drRetry(); return; }
    DR.ws.send('{"t":"ping"}');
}
function drSetLink(s) { DR.link = s; drRender(); }
function drSend(o) { if (!DR.ws || DR.ws.readyState !== 1) { toast('Reconnecting to the room. Try again in a moment.'); return false; } DR.ws.send(JSON.stringify(o)); return true; }
function drClose() { // leave the page's connection; the place in the room is kept
    if (typeof VOICE === 'object' && VOICE.room && VOICE.room.kind === 'deck') voiceLeave('');
    const ws = DR.ws; DR.ws = null; DR.joined = false; clearTimeout(DR.timer); clearInterval(DR.beat); if (ws) try { ws.close(); } catch (e) { /* gone */ }
    drHide(); Object.assign(DR, { deck: null, people: [], log: [], chat: [], hand: null, unread: 0, hits: [], q: '', link: '' });
    const el = $('deckRoom'); if (el) el.remove();
}
function drLeave() {
    showModal(`<h2>Leave this room?</h2><p class="note">The deck stays there for everyone else. You can come back with the code <strong>${esc(DR.code)}</strong>, but save a copy first if you want it in your decks.</p>
        <div class="row" style="justify-content:center;"><button class="btn primary" onclick="closeModal(); drSaveCopy()">💾 Save a copy first</button><button class="btn danger" onclick="drLeaveNow()">Leave</button><button class="btn" onclick="closeModal()">Stay</button></div>`);
}
function drLeaveNow() { closeModal(); const code = DR.code; if (DR.ws && DR.ws.readyState === 1) DR.ws.send('{"t":"leave"}'); drClose(); store.set('deckRooms', drRooms().filter(r => r.code !== code)); drRefreshDecksTab(); }

function drClean(pile) { const out = {}; Object.keys(pile || {}).forEach(id => { if (DR_ID.test(id) && pile[id]) out[id] = pile[id]; }); return out; }
const drCmdOk = c => (c && DR_ID.test(c.id) ? c : null);
function drOnMsg(m) {
    if (m.t === 'hello' || m.t === 'state') {
        if (m.t === 'hello') { DR.you = m.you; DR.token = m.token; DR.joined = true; DR.link = 'ok'; DR.tries = 0; clearInterval(DR.beat); DR.beat = setInterval(drBeat, 8000); }
        DR.deck = { ...m.deck, cards: drClean(m.deck.cards), maybe: drClean(m.deck.maybe), cmd1: drCmdOk(m.deck.cmd1), cmd2: drCmdOk(m.deck.cmd2) };
        DR.log = m.log || []; DR.chat = m.chat || []; DR.people = m.people || []; DR.hand = m.hand || null;
        drFetchCards(); drRender(); return;
    }
    if (!DR.deck) return;
    if (m.t === 'patch') {
        if (m.rev !== DR.deck.rev + 1) { DR.ws.send('{"t":"resync"}'); return; } // missed one: ask for everything
        DR.deck.rev = m.rev;
        for (const pile of ['cards', 'maybe']) Object.entries(m[pile] || {}).forEach(([id, v]) => { if (!DR_ID.test(id)) return; if (v) DR.deck[pile][id] = v; else delete DR.deck[pile][id]; });
        if (m.head) { const h = { ...m.head }; ['cmd1', 'cmd2'].forEach(k => { if (k in h) h[k] = drCmdOk(h[k]); }); Object.assign(DR.deck, h); if (h.name) drRemember(); }
        if (m.log) { DR.log.push(m.log); DR.log = DR.log.slice(-200); if (m.log.seat !== DR.you) DR.flash = m.log.id; if (!DR.shown && m.log.seat !== DR.you) { /* working elsewhere: no pop-ups for every edit */ } }
        drFetchCards(); drRender(); return;
    }
    if (m.t === 'say') { DR.chat.push(m.e); DR.chat = DR.chat.slice(-300); const looking = DR.shown && (isPhoneRoom() ? DR.tab === 'chat' : DR.side === 'chat'); if (m.e.seat !== DR.you && !looking) { DR.unread++; toast(`💬 ${drWho(m.e.seat)}: ${m.e.text || m.e.card.name}`); } drFetchCards(); drRender(); return; }
    if (m.t === 'people') { DR.people = m.people; drRender(); return; }
    if (m.t === 'hand') { DR.hand = m.hand; drRender(); if (DR.shown && !$('modalHost').innerHTML && !$('sheetHost').innerHTML) drShowHands(); else toast(`🃏 ${drWho(m.hand.by)} dealt a test hand.`); return; }
    if (m.t === 'error') toast(m.error);
}
let drFetching = null;
function drFetchCards() { // card details come from Scryfall; until they arrive the room's own names are shown
    const d = DR.deck, ids = [...Object.keys(d.cards), ...Object.keys(d.maybe), ...[d.cmd1, d.cmd2].filter(Boolean).map(c => c.id), ...DR.chat.slice(-60).filter(e => e.card && DR_ID.test(e.card.id)).map(e => e.card.id)].filter(id => !CARDS.has(id));
    if (!ids.length || drFetching) return;
    drFetching = cardsByIds(ids).then(got => got.length > 0, () => false).then(more => { drFetching = null; if (DR.joined) { drRender(); if (more) drFetchCards(); } });
}

// ---- Questions about the shared deck
const drAsDeck = () => ({ name: DR.deck.name, format: DR.deck.format, starter: true, cards: Object.fromEntries(Object.entries(DR.deck.cards).map(([id, c]) => [id, c.n])), commander: DR.deck.cmd1 && DR.deck.cmd1.id, commander2: DR.deck.cmd2 && DR.deck.cmd2.id });
const drCount = () => deckCount(drAsDeck());
const drMax = c => (!c ? 4 : isBasic(c) || /A deck can have any number of cards named/i.test(c.text || '') ? 99 : FORMATS[DR.deck.format].copies);
const drScore = c => Object.values(c.votes || {}).reduce((a, v) => a + v, 0);
const drName = (id, c) => (CARDS.get(id) || {}).fullName || c.name;

// ---- What you can do
function drAdd(id, n = 1) { const c = CARDS.get(id); if (c) drSend({ t: 'add', id, name: c.fullName, n, max: drMax(c) }); }
function drPlus(id) { const c = DR.deck.cards[id]; if (c) drSend({ t: 'add', id, name: c.name, n: 1, max: drMax(CARDS.get(id)) }); }
function drCut(id, n = 1) { drSend({ t: 'cut', id, n }); }
function drPitch(id) { const c = CARDS.get(id); if (c && drSend({ t: 'maybe', id, name: c.fullName })) DR.side = 'maybe'; }
function drVote(id, v) { const c = DR.deck.maybe[id]; if (c) drSend({ t: 'vote', id, v: c.votes[DR.you] === v ? 0 : v }); }
function drPromote(id) { drSend({ t: 'promote', id, max: drMax(CARDS.get(id)) }); }
function drCommander(id, slot) { const c = CARDS.get(id); if (c) drSend({ t: 'cmd', slot, id, name: c.fullName }); }
function drPostCard(id) { const c = CARDS.get(id); if (!c) return; if (drSend({ t: 'say', text: '', card: { id, name: c.fullName } })) drTab('chat'); }
function drSay() { const el = $('drSayBox'), text = el.value.trim(); if (text && drSend({ t: 'say', text })) el.value = ''; }
function drRename(v) { v = v.trim(); if (v && v !== DR.deck.name) drSend({ t: 'head', name: v }); }
async function drBasic(color) { try { await loadBasics(); drAdd(BASIC_IDS[color]); } catch (e) { toast('Could not load the basic lands. Try again.'); } }
function drCardMenu(id) {
    const c = CARDS.get(id); if (!c) return;
    const d = DR.deck, inDeck = d.cards[id], pitched = d.maybe[id], slot = d.cmd1 && d.cmd1.id === id ? 1 : d.cmd2 && d.cmd2.id === id ? 2 : 0, go = (js, label, cls = '') => `<button class="btn ${cls}" onclick="closeSheet(); ${js}">${label}</button>`;
    const lead = d.format === 'commander' && !slot;
    showCardSheet(id, (slot ? go(`drSend({ t: 'cmd', slot: ${slot}, id: null })`, '↩ Move to the main deck') : '')
        + (!slot && !(inDeck && inDeck.n >= drMax(c)) ? go(pitched ? `drPromote('${id}')` : `drAdd('${id}')`, inDeck ? '＋ Add another' : '＋ Add to the deck', 'primary') : '')
        + (inDeck ? go(`drCut('${id}')`, inDeck.n > 1 ? '− Cut one' : '− Cut it') + go(`drSend({ t: 'demote', id: '${id}' })`, '🤔 Move to Maybe') : '')
        + (!inDeck && !pitched && !slot ? go(`drPitch('${id}')`, '🤔 Pitch it') : '') + (pitched ? go(`drSend({ t: 'drop', id: '${id}' })`, '✕ Take off the Maybe pile') : '')
        + (lead && canBeCommander(c) ? go(`drCommander('${id}', 1)`, '👑 Make commander', 'gold') : '') + (lead && d.cmd1 && pairKind(CARDS.get(d.cmd1.id), c) ? go(`drCommander('${id}', 2)`, '👑 Make second commander', 'gold') : '')
        + go(`drPostCard('${id}')`, '💬 Post in chat'));
}

// ---- Finding cards: any card on Scryfall. Plain words search names; Scryfall's own search language works too (t:dragon mv<=3)
let drFindTimer = null, drFindN = 0;
function drFind(now) {
    clearTimeout(drFindTimer); const el = $('drFind'); if (!el) return; DR.q = el.value.trim();
    if (DR.q.length < 2) { DR.hits = []; DR.hitNote = ''; drRender(); return; }
    drFindTimer = setTimeout(async () => {
        const n = ++drFindN, ci = DR.fit && DR.deck.format === 'commander' && DR.deck.cmd1 && CARDS.has(DR.deck.cmd1.id) ? ` id<=${deckCi(drAsDeck()).join('').toLowerCase() || 'c'}` : '';
        const raw = /[:<>=]/.test(DR.q), q = `(${raw ? DR.q : DR.q.replace(/["()]/g, ' ')}) game:paper${ci}`;
        DR.hitNote = 'Searching…'; drRender();
        let hits = [], note = '';
        try { hits = (await searchCards(q, 1)).slice(0, 40); note = hits.length ? '' : `No card matches${ci ? " in this deck's colors" : ''}.`; } catch (e) { note = 'Scryfall did not understand that search, or is busy.'; }
        if (n !== drFindN || !DR.joined) return;
        const lc = DR.q.toLowerCase(); hits.sort((a, b) => (b.name.toLowerCase() === lc) - (a.name.toLowerCase() === lc));
        DR.hits = hits.map(c => c.id); DR.hitNote = note; drRender();
    }, now ? 0 : 350);
}
function drFitToggle(on) { DR.fit = on; drFind(true); }

// ---- The test hand: everybody deals from the same seed, so all screens show the same hands
function drHandFor(h, seat) {
    let a = (h.seed ^ Math.imul(seat + 1, 2654435761)) >>> 0; // not a game rule: this shuffle never touches a match
    const rnd = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const lib = h.list.flatMap(([id, n]) => Array(n).fill(id)); for (let i = lib.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [lib[i], lib[j]] = [lib[j], lib[i]]; }
    return lib.slice(0, 7);
}
function drDeal() { closeModal(); drSend({ t: 'deal' }); }
async function drShowHands() {
    const h = DR.hand; if (!h) return;
    const seats = [...new Set([DR.you, ...h.seats])], hands = seats.map(s => [s, drHandFor(h, s).filter(id => DR_ID.test(id))]);
    await cardsByIds([...new Set(hands.flatMap(x => x[1]))]).catch(() => {}); if (!DR.joined || DR.hand !== h) return;
    showModal(`<div class="dkr-hands"><h2>🃏 Test hands</h2><p class="note">${esc(drWho(h.by))} dealt everyone seven cards from the current list. Would you keep yours?</p>
        ${hands.map(([s, ids]) => { const lands = ids.filter(id => { const c = CARDS.get(id); return !!c && cfPlaysAsLand(c); }).length; return `<div class="dkr-hand"><div>${drDot(s)} <strong>${s === DR.you ? 'You' : esc(drWho(s))}</strong> <span class="note">${lands} land${lands === 1 ? '' : 's'}</span></div><div class="dkr-hand-cards">${ids.map(id => { const c = CARDS.get(id); return c && c.imgS ? `<img src="${esc(c.imgS)}" alt="${esc(c.name)}" title="${esc(c.name)}">` : `<span class="noimg">${esc(c ? c.name : 'Card')}</span>`; }).join('')}</div></div>`; }).join('')}
        <div class="row" style="justify-content:center;"><button class="btn primary" onclick="drDeal()">Deal everyone again</button><button class="btn" onclick="closeModal()">Close</button></div></div>`);
}

// ---- Saving a copy: the usual import screen, already filled in
function drSaveCopy() {
    if (editing) { toast('You have a deck open in the builder. Go back and save or close it first.'); return; }
    const d = DR.deck, all = [[d.cmd1, 1], [d.cmd2, 1], ...Object.entries(d.cards).map(([id, c]) => [{ id, name: c.name }, c.n])].filter(x => x[0]);
    if (!all.length) { toast('The deck is empty.'); return; }
    const rows = all.map(([c, n]) => ({ n, name: c.name, card: CARDS.get(c.id) || null }));
    if (rows.some(r => !r.card)) { toast('Still loading the cards. Try again in a moment.'); drFetchCards(); return; }
    drHide(); showView('decks');
    IMP = { text: rows.map(r => `${r.n} ${r.name}`).join('\n'), name: d.name, fmt: d.format, rows, cmdRow: d.cmd1 ? rows[0] : null, cmd2Row: d.cmd2 ? rows[1] : null, partners: 0 };
    importDialog(); renderImport();
}

// ---- Drawing
const isPhoneRoom = () => window.matchMedia('(max-width: 900px)').matches;
function drShow() {
    if (!DR.joined) return; closeModal(); closeSheet(); DR.shown = true; document.body.classList.add('deckroom-open');
    if (!$('deckRoom')) {
        const el = document.createElement('div'); el.id = 'deckRoom'; el.setAttribute('role', 'region'); el.setAttribute('aria-label', 'Shared deckbuilding room');
        el.innerHTML = `<header id="drHead"></header>
            <section class="dkr-col dkr-find" data-tab="find"><label class="note" for="drFind">Find any card</label><input type="search" id="drFind" placeholder="Name, or t:dragon mv<=3" autocomplete="off" oninput="drFind()" onkeydown="if (event.key === 'Enter') drFind(true)"><div id="drFitBox"></div><div id="drHits" class="dkr-scroll"></div></section>
            <section class="dkr-col dkr-deck" data-tab="deck"><div id="drSum"></div><div id="drList" class="dkr-scroll"></div></section>
            <section class="dkr-col dkr-side" data-tab="side"><div class="dkr-tabs" id="drTabs" role="tablist"></div><div id="drSide" class="dkr-scroll"></div><form id="drSayRow" onsubmit="event.preventDefault(); drSay()"><input type="text" id="drSayBox" maxlength="300" placeholder="Say something…" autocomplete="off" aria-label="Chat message"><button class="btn primary">Send</button></form></section>
            <nav id="drNav" aria-label="Room sections"></nav>`;
        document.body.appendChild(el);
    }
    drRender(true);
}
function drHide() { if (!DR.shown) return; DR.shown = false; document.body.classList.remove('deckroom-open'); drRefreshDecksTab(); }
function drRefreshDecksTab() { const p = $('deckPicker'); if (p && !p.classList.contains('hidden') && $('dkBody')) renderDeckPicker(); }
function drTab(t) { if (t === 'find' || t === 'deck') DR.tab = t; else { DR.tab = t; DR.side = t; } if (t === 'chat') DR.unread = 0; drRender(true); if (t === 'find') $('drFind').focus(); }
function drRowHTML(id, c, extra) {
    const k = CARDS.get(id), sup = k && !isBasic(k) ? rulesFor(k).support : 'full';
    return `<div class="dkr-row${DR.flash === id ? ' fresh' : ''}">${drDot(c.by)}<span class="n">${c.n || ''}</span><button type="button" class="nm" onclick="drCardMenu('${id}')" onmouseenter="drPeek('${id}', this)" onmouseleave="drPeek()">${esc(drName(id, c))}</button>${sup !== 'full' ? `<span class="badge sup-${sup}" title="${sup === 'none' ? 'The game cannot cast this card yet' : 'The game plays part of this card'}">${sup === 'none' ? '!' : '~'}</span>` : ''}${k ? costHTML(k.cost) : ''}${extra}</div>`;
}
function drPeek(id, el) { // desktop: the picture beside the row
    let p = $('drPeek'); const c = id && CARDS.get(id);
    if (!c || !c.img || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) { if (p) p.remove(); return; }
    if (!p) { p = document.createElement('img'); p.id = 'drPeek'; p.alt = ''; $('deckRoom').appendChild(p); }
    p.src = c.img; const r = el.getBoundingClientRect(), w = 240, h = 336; p.style.left = `${r.right + w + 20 < innerWidth ? r.right + 12 : Math.max(8, r.left - w - 12)}px`; p.style.top = `${Math.max(8, Math.min(innerHeight - h - 8, r.top - 120))}px`;
}
const DR_LOG = { add: e => `added ${e.n > 1 ? e.n + ' ' : ''}{c}`, cut: e => `cut ${e.n > 1 ? e.n + ' ' : ''}{c}`, maybe: () => 'pitched {c}', drop: () => 'took {c} off the Maybe pile', promote: () => 'moved {c} into the deck', demote: () => 'moved {c} to Maybe', cmd: () => 'made {c} the commander', uncmd: () => 'moved {c} out of the command zone', name: () => 'renamed the deck to {c}', format: () => 'changed the format to {c}', load: e => `brought in {c} (${e.n} cards)` };
const drAgo = t => { const s = Math.max(0, (Date.now() - t) / 1000); return s < 60 ? 'now' : s < 3600 ? `${Math.floor(s / 60)}m` : s < 86400 ? `${Math.floor(s / 3600)}h` : `${Math.floor(s / 86400)}d`; };
const drChip = (id, name) => (DR_ID.test(id) ? `<button type="button" class="dkr-chip" onclick="drOpenCard('${id}')">${esc(name)}</button>` : `<strong>${esc(name)}</strong>`);
async function drOpenCard(id) { if (!CARDS.has(id)) await cardsByIds([id]).catch(() => {}); if (CARDS.has(id)) drCardMenu(id); }
function drRender(all) {
    if (!DR.shown || !DR.deck || !$('deckRoom')) return;
    const d = DR.deck, deck = drAsDeck(), root = $('deckRoom'), total = deckCount(deck), waiting = DR.link !== 'ok'; root.dataset.tab = DR.tab === 'find' || DR.tab === 'deck' ? DR.tab : 'side';
    const talking = typeof VOICE === 'object' && VOICE.st === 'on' && VOICE.room && VOICE.room.kind === 'deck';
    if (!(document.activeElement && document.activeElement.id === 'drName') || all) setHTML($('drHead'), `<div class="dkr-title"><input type="text" id="drName" value="${esc(d.name)}" maxlength="60" aria-label="Deck name" onchange="drRename(this.value)" onkeydown="if (event.key === 'Enter') this.blur()"><select aria-label="Format" onchange="drSend({ t: 'head', format: this.value })">${['commander', 'modern', 'casual'].map(f => `<option value="${f}"${d.format === f ? ' selected' : ''}>${FORMATS[f].name}</option>`).join('')}</select></div>
        <div class="dkr-people" aria-label="People here">${DR.people.filter(p => !p.left).map(p => `<span class="dkr-person${p.on ? '' : ' off'}">${drDot(p.seat)}${esc(p.name)}${p.seat === DR.you ? ' (you)' : ''}</span>`).join('')}${waiting ? '<span class="warn" role="status">Reconnecting…</span>' : ''}</div>
        <div class="dkr-acts"><button class="btn primary" onclick="drInvite()">🔗 <span class="lbl">Invite · </span>${esc(DR.code)}</button>${talking && VOICE.ptt ? '<button class="btn" onpointerdown="voiceTalkDown()" onpointerup="voiceTalkUp()" onpointerleave="voiceTalkUp()" onpointercancel="voiceTalkUp()">Hold to talk</button>' : ''}<button class="btn" id="drVoiceBtn" aria-label="Voice chat" onclick="voicePanel()">🎙️<span class="lbl"> ${talking ? 'In voice' : 'Voice'}</span></button><button class="btn" aria-label="Save to my decks" onclick="drSaveCopy()">💾 <span class="lbl">Save to my decks</span><span class="dkr-phone">Save</span></button><button class="btn" onclick="drHide(); showView('decks')">← Back</button><button class="btn" onclick="drLeave()" aria-label="Leave the room"><span class="lbl">Leave</span><span class="dkr-phone">✕</span></button></div>`);
    // find
    const ciOn = d.format === 'commander' && d.cmd1;
    setHTML($('drFitBox'), ciOn ? `<label class="note"><input type="checkbox" ${DR.fit ? 'checked' : ''} onchange="drFitToggle(this.checked)"> Only the commander's colors</label>` : '');
    setHTML($('drHits'), DR.hits.map(id => { const c = CARDS.get(id); if (!c) return ''; const has = d.cards[id] || Object.values(d.cards).find(x => x.name === c.fullName), up = d.maybe[id];
        return `<div class="dkr-hit">${c.imgS ? `<img src="${esc(c.imgS)}" alt="" loading="lazy" onclick="drCardMenu('${id}')">` : ''}<div><button type="button" class="nm" onclick="drCardMenu('${id}')" onmouseenter="drPeek('${id}', this)" onmouseleave="drPeek()">${esc(c.fullName)}</button> ${costHTML(c.cost)}<div class="note">${esc(c.type)}</div><div class="row"><button class="btn small primary" onclick="drAdd('${id}')" ${has && has.n >= drMax(c) ? 'disabled' : ''}>${has ? `In deck (${has.n})` : '＋ Add'}</button><button class="btn small" onclick="drPitch('${id}')" ${up || has ? 'disabled' : ''}>${up ? 'Pitched' : '🤔 Pitch'}</button></div></div></div>`; }).join('')
        + (DR.hitNote ? `<p class="note">${esc(DR.hitNote)}</p>` : !DR.hits.length ? '<p class="note">Search any card in Magic. Add it straight to the deck, or pitch it so the group can vote.</p>' : ''));
    // the deck
    const need = d.format === 'commander' ? 100 : d.format === 'modern' ? 60 : 30, probs = total ? deckProblems(deck).filter(p => !/^\d+\/\d+ cards/.test(p)) : [];
    setHTML($('drSum'), `<div class="dkr-sum"><strong>${total}/${need}</strong><span class="dkr-bar"><i style="width:${Math.min(100, total / need * 100)}%"></i></span><span class="dkr-basics" aria-label="Add a basic land">${['W', 'U', 'B', 'R', 'G'].map(c => `<button type="button" onclick="drBasic('${c}')" aria-label="Add a ${BASIC_FOR[c]}" title="Add a ${BASIC_FOR[c]}"><span class="pip ${c}"></span></button>`).join('')}</span><button class="btn small gold" onclick="drDeal()">🃏 Test it</button>${DR.hand ? '<button class="btn small" onclick="drShowHands()">Last hands</button>' : ''}</div>${probs.length ? `<details class="note dkr-probs"><summary>${probs.length} thing${probs.length === 1 ? '' : 's'} to fix</summary><ul>${probs.slice(0, 20).map(p => `<li>${esc(p)}</li>`).join('')}</ul></details>` : ''}`);
    const cmds = [d.cmd1, d.cmd2].filter(Boolean), groups = TYPE_GROUPS.map(([k, label]) => [k, label, []]), other = [];
    Object.entries(d.cards).forEach(([id, c]) => { const k = CARDS.get(id), g = k && groups.find(x => x[0] === rulesFor(k).kind); (g ? g[2] : other).push([id, c]); });
    const list = (label, arr) => (arr.length ? `<div class="dkr-group"><h4>${label} <span class="note">${arr.reduce((a, x) => a + x[1].n, 0)}</span></h4>${arr.sort((a, b) => ((CARDS.get(a[0]) || {}).cmc || 0) - ((CARDS.get(b[0]) || {}).cmc || 0) || a[1].name.localeCompare(b[1].name)).map(([id, c]) => drRowHTML(id, c, `<span class="dkr-q"><button type="button" onclick="drCut('${id}')" aria-label="Cut one ${esc(c.name)}">−</button><button type="button" onclick="drPlus('${id}')" ${CARDS.has(id) && c.n >= drMax(CARDS.get(id)) ? 'disabled' : ''} aria-label="Add one ${esc(c.name)}">+</button></span>`)).join('')}</div>` : '');
    setHTML($('drList'), `<div class="dkr-columns">${(cmds.length ? `<div class="dkr-group"><h4>👑 Commander</h4>${cmds.map(c => drRowHTML(c.id, c, '')).join('')}</div>` : d.format === 'commander' && total ? '<p class="note">No commander yet. Open a legendary creature and choose 👑 Make commander.</p>' : '')
        + groups.map(([, label, arr]) => list(label, arr)).join('') + list('Loading', other)
        + (!total ? `<div class="dkr-empty"><h3>A blank page</h3><p class="note">Pick a commander, throw out ideas, argue about lands.</p><button class="btn primary dkr-phone" onclick="drTab('find')">Find the first card</button></div>` : '')}</div>`);
    // the side
    const maybe = Object.entries(d.maybe).sort((a, b) => drScore(b[1]) - drScore(a[1]) || a[1].at - b[1].at), nChat = DR.unread ? ` <span class="dkr-n">${DR.unread}</span>` : '';
    setHTML($('drTabs'), [['maybe', `🤔 Maybe ${maybe.length || ''}`], ['chat', `💬 Chat${nChat}`], ['log', '🕘 Activity']].map(([k, l]) => `<button type="button" role="tab" aria-selected="${DR.side === k}" onclick="drTab('${k}')">${l}</button>`).join(''));
    const side = $('drSide'), atEnd = side.scrollHeight - side.scrollTop - side.clientHeight < 60, was = side.dataset.k; side.dataset.k = DR.side;
    if (DR.side === 'maybe') setHTML(side, maybe.map(([id, c]) => { const k = CARDS.get(id), v = c.votes[DR.you] || 0, s = drScore(c), who = Object.entries(c.votes).map(([seat, x]) => `${drWho(+seat)} ${x > 0 ? '👍' : '👎'}`).join(', ');
        return `<div class="dkr-pitch">${k && k.imgS ? `<img src="${esc(k.imgS)}" alt="" loading="lazy" onclick="drCardMenu('${id}')">` : ''}<div><button type="button" class="nm" onclick="drOpenCard('${id}')">${esc(drName(id, c))}</button><div class="note">${drDot(c.by)} ${esc(drWho(c.by))} pitched it</div><div class="row"><button class="btn small" aria-pressed="${v === 1}" aria-label="Vote for ${esc(c.name)}" onclick="drVote('${id}', 1)">👍</button><strong title="${esc(who)}">${s > 0 ? '+' : ''}${s}</strong><button class="btn small" aria-pressed="${v === -1}" aria-label="Vote against ${esc(c.name)}" onclick="drVote('${id}', -1)">👎</button><button class="btn small primary" onclick="drPromote('${id}')">Into the deck</button></div></div></div>`; }).join('') || '<p class="note">Nothing pitched yet. Use 🤔 Pitch on a card you are not sure about and let everyone vote.</p>');
    else if (DR.side === 'chat') setHTML(side, DR.chat.map(e => `<div class="dkr-say">${drDot(e.seat)}<div><strong>${esc(drWho(e.seat))}</strong> <span class="note">${drAgo(e.at)}</span><div>${esc(e.text)}</div>${e.card ? `${CARDS.get(e.card.id) && CARDS.get(e.card.id).img ? `<img src="${esc(CARDS.get(e.card.id).imgS || CARDS.get(e.card.id).img)}" alt="${esc(e.card.name)}" onclick="drOpenCard('${DR_ID.test(e.card.id) ? e.card.id : ''}')">` : ''}${drChip(e.card.id, e.card.name)}` : ''}</div></div>`).join('') || '<p class="note">Say hello. You can post a card from its menu with 💬 Post in chat.</p>');
    else setHTML(side, [...DR.log].reverse().map(e => `<div class="dkr-say">${drDot(e.seat)}<div>${esc(drWho(e.seat))} ${(DR_LOG[e.k] ? DR_LOG[e.k](e) : 'changed {c}').replace('{c}', () => (e.id ? drChip(e.id, e.name) : `<strong>${esc(FORMATS[e.name] && e.k === 'format' ? FORMATS[e.name].name : e.name)}</strong>`))} <span class="note">${drAgo(e.at)}</span>${e.k === 'cut' && e.id && !d.cards[e.id] ? ` <button type="button" class="linkish" onclick="drPutBack('${DR_ID.test(e.id) ? e.id : ''}')">put back</button>` : ''}</div></div>`).join('') || '<p class="note">Every change shows here, with who made it.</p>');
    if (DR.side === 'chat' && (atEnd || was !== 'chat')) side.scrollTop = side.scrollHeight;
    $('drSayRow').classList.toggle('hidden', DR.side !== 'chat');
    setHTML($('drNav'), [['deck', '🗂️', 'Deck'], ['find', '🔍', 'Find'], ['maybe', '🤔', 'Maybe'], ['chat', '💬', `Chat${nChat}`], ['log', '🕘', 'Activity']].map(([k, i, l]) => `<button type="button" aria-current="${DR.tab === k}" onclick="drTab('${k}')"><span aria-hidden="true">${i}</span>${l}</button>`).join(''));
    if (DR.flash) { const f = DR.flash; setTimeout(() => { if (DR.flash === f) DR.flash = null; }, 1500); }
}
async function drPutBack(id) { if (!CARDS.has(id)) await cardsByIds([id]).catch(() => {}); drAdd(id); }

// ---- Getting in
const drLink = () => `${location.href.split('#')[0].split('?')[0]}?v=${Date.now().toString(36)}&deck=${encodeURIComponent(DR.code)}`;
function drInvite() {
    const link = drLink();
    showModal(`<h2>🔗 Invite friends</h2><p class="note">Anyone with this link can join and edit the deck, up to 8 people. Room code: <strong>${esc(DR.code)}</strong></p>
        <input type="text" id="drLinkBox" readonly value="${esc(link)}" style="width:100%;" onfocus="this.select()" aria-label="Invite link"><div class="row" style="justify-content:center; margin-top:10px;"><button class="btn primary" onclick="drCopy()">Copy link</button><button class="btn" onclick="closeModal()">Close</button></div>`);
}
async function drCopy() { const b = $('drLinkBox'); try { await navigator.clipboard.writeText(b.value); } catch (e) { b.focus(); b.select(); try { document.execCommand('copy'); } catch (e2) { return; } } toast('Link copied.'); closeModal(); }
function drPanel(code) {
    const mine = drRooms();
    showModal(`<div class="dkr-start"><h2>👥 Build together</h2><p class="note">Open a room, send the link, and build one deck with up to 7 friends. You all see every change as it happens, with a Maybe pile to vote on, chat and voice.</p>
        <label class="note" for="drMe">Your name</label><input type="text" id="drMe" maxlength="24" value="${esc(drMyName())}">
        ${code ? '' : `<label class="note" for="drFrom">Start from</label><select id="drFrom"><option value="">An empty deck</option>${profile.decks.map((d, i) => (['commander', 'modern', 'casual'].includes(d.format) ? `<option value="${i}">${esc(d.name)}</option>` : '')).join('')}</select><button class="btn primary" onclick="drStart()">Open a room</button><hr>`}
        <label class="note" for="drCode">Room code</label><div class="row"><input type="text" id="drCode" maxlength="8" value="${esc(code || '')}" placeholder="ABC234" onkeydown="if (event.key === 'Enter') drEnter()"><button class="btn${code ? ' primary' : ''}" onclick="drEnter()">Join</button></div>
        ${!code && mine.length ? `<h3>Your rooms</h3>${mine.map(r => `<button class="btn dkr-room" onclick="drEnter('${esc(r.code)}')"><strong>${esc(r.name)}</strong> <span class="note">${esc(r.code)} · ${drAgo(r.at)}</span></button>`).join('')}` : ''}
        <p class="warn" id="drNote" role="status"></p><p class="note">Rooms stay open until nobody has visited for 30 days. Everyone in a room can change the deck, and its chat is kept with it.</p><button class="btn" onclick="closeModal()">Close</button></div>`);
}
// From the builder: the room starts from the deck as it is on the screen, saved or not
function drFromBuilder() { const d = JSON.parse(JSON.stringify(editing)); drPanel(); const s = $('drFrom'); s.insertAdjacentHTML('afterbegin', `<option value="now" selected>${esc(d.name)} (as it is now)</option>`); DR.now = d; }
const drNote = t => { if ($('drNote')) $('drNote').textContent = t; };
async function drStart(idx) {
    const pick = idx === undefined ? ($('drFrom') ? $('drFrom').value : '') : String(idx), name = $('drMe') ? $('drMe').value.trim() : '';
    drNote('Opening a room…');
    try {
        let deck = null; const s = pick === '' ? null : pick === 'now' ? DR.now : profile.decks[Number(pick)];
        if (s) {
            const mate = s.commander2 || (typeof legacyPartnerId === 'function' && s.format === 'commander' ? legacyPartnerId(s) : null), one = id => (id && CARDS.has(id) ? { id, name: CARDS.get(id).fullName } : null);
            await cardsByIds([...Object.keys(s.cards), s.commander, mate].filter(Boolean));
            deck = { name: s.name, format: s.format, cmd1: one(s.commander), cmd2: one(mate), cards: Object.entries(s.cards).filter(([id]) => CARDS.has(id)).map(([id, n]) => ({ id, name: CARDS.get(id).fullName, n: n - (!s.commander2 && id === mate ? 1 : 0) })).filter(c => c.n > 0) };
        }
        await drJoin(await drCreate(deck), name); drInvite();
    } catch (e) { DR.load = null; drNote(e.message || String(e)); }
}
async function drEnter(code) { const c = code || $('drCode').value, name = $('drMe') ? $('drMe').value.trim() : ''; drNote('Joining…'); try { await drJoin(c, name); } catch (e) { drNote(e.message || String(e)); if (e.gone) store.set('deckRooms', drRooms().filter(r => r.code !== String(c).toUpperCase())); } }
// ?deck=CODE: an invite. Returns true when the page was opened by one, so the first-visit deck picker stays out of the way
function drInviteCheck() {
    if (window.__TEST || AUTOPLAY) return false;
    const m = location.search.match(/[?&]deck=([A-Za-z0-9]{4,8})(?:&|$)/); if (!m) return false;
    const code = m[1].toUpperCase();
    try { history.replaceState(null, '', location.href.replace(/([?&])deck=[^&#]*&?/, '$1').replace(/[?&]$/, '')); } catch (e) { /* the address stays */ }
    showView('decks'); drPanel(code);
    if (drRooms().some(r => r.code === code)) drEnter(code); else $('drMe').select(); // new here: type a name first
    return true;
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && DR.joined) drBeat(); });
