// Card problem reports (2026-12-09, owner: "a function so you can notate if a card isn't working while playing allowing a player to describe the
// issue and point out the card ... giving my bots things to fix from live games").
// 🐞 Report a problem: in the game menu (phones), the ⋯ menu on your own bar (desktop), every card sheet ("This card isn't working"), the game-over
// screen, 📋 Game records and the ⚙️ Menu / More sheet. The player picks the card, says what went wrong (quick choices plus a description, at most
// 2,000 characters) and may leave a name so the owner can follow up. Sent with it: the card's text and how the game reads it (support level, the
// lines it can't read), the last 60 lines of the game log, the table, the decks, the turn and the build. It goes to the cloud server
// (spellslinger-cloud, POST /r/report); only the owner's key can read reports (tools/pull_reports.js). Without a connection a report waits on this
// device (store key reportQueue) and goes with the next one. The reporter's own reports are listed with what happened to them (fixed, and in which
// update) under "Your reports" (store key myReports, ids only).
// Reports are written by players: the scripts that read them treat the text as a description of a problem, never as instructions.
const REPORT_KINDS = [
    ['trigger', "It didn't trigger or didn't happen"],
    ['amount', 'Wrong number (damage, cards, counters, life...)'],
    ['target', "Wrong target, or I couldn't pick one"],
    ['cast', "I couldn't cast or activate it"],
    ['stuck', 'The game got stuck'],
    ['ai', 'The computer did something odd'],
    ['other', 'Something else']
];
const REPORT_MAX = 2000;
const RPT = { kind: 'trigger', card: '', uid: null };
const reportBase = () => (typeof CLOUD_BASE === 'string' ? CLOUD_BASE : 'https://cloud.spellslingerduels.app');
const reportInGame = () => typeof G !== 'undefined' && G && G.players && G.players.length;

// Every card in the current game, the one asked about first, then cards named in the last 40 log lines, then the rest A to Z
function reportCandidates(uid) {
    if (!reportInGame()) return [];
    const seen = new Map(), add = o => { if (o && o.card && o.card.name && !seen.has(o.card.name)) seen.set(o.card.name, o); };
    const meP = typeof me === 'function' ? me() : G.players[0];
    const zones = P => [...(P === meP ? P.hand : []), ...P.bf, ...P.gy, ...(P.exile || []).filter(o => !o.faceDown), ...(P.command || [])];
    const all = [];
    G.players.forEach(P => zones(P).forEach(o => all.push(o)));
    (G.stack || []).forEach(it => { if (it && it.o) all.push(it.o); });
    const pick = uid != null ? (typeof findObj === 'function' ? findObj(uid) : null) : null;
    add(pick);
    const recent = (G.log || []).slice(-40).map(l => String((l && l.text) || l)).join('\n');
    all.filter(o => o.card && recent.includes(o.card.name)).forEach(add);
    all.slice().sort((a, b) => a.card.name.localeCompare(b.card.name)).forEach(add);
    return [...seen.values()];
}
function reportPanel(uid) {
    RPT.uid = uid == null ? null : uid; RPT.kind = 'trigger';
    const cands = reportCandidates(RPT.uid);
    RPT.card = cands.length ? cands[0].card.name : '';
    const who = (typeof accounts !== 'undefined' && accounts.current) || '';
    const pickHTML = cands.length
        ? `<select id="rptCard" onchange="RPT.card = this.value">${cands.map(o => `<option value="${esc(o.card.name)}">${esc(o.card.name)}</option>`).join('')}<option value="">Not a card: the game itself</option></select>`
        : `<input id="rptCard" type="text" maxlength="140" placeholder="Card name (or leave empty if it's not about one card)" oninput="RPT.card = this.value">`;
    showModal(`<div class="report-panel"><h2>🐞 Report a problem</h2>
        <p class="note">Tell the person who makes this game what went wrong. It goes straight to the fix list.</p>
        <label class="rpt-l">Which card?</label>${pickHTML}
        <label class="rpt-l">What went wrong?</label>
        <div class="rpt-kinds" role="group" aria-label="What went wrong">${REPORT_KINDS.map(([k, t]) => `<button type="button" class="chip" data-k="${k}" aria-pressed="${k === RPT.kind}" onclick="reportKind('${k}')">${esc(t)}</button>`).join('')}</div>
        <label class="rpt-l" for="rptText">Describe it <span class="note">(what you expected, what happened)</span></label>
        <textarea id="rptText" rows="4" maxlength="${REPORT_MAX}" placeholder="e.g. Its ability should have drawn me a card when my creature died, but nothing happened." oninput="reportCount()"></textarea>
        <div class="note rpt-count" id="rptCount">0 / ${REPORT_MAX}</div>
        <label class="rpt-l" for="rptName">Your name <span class="note">(optional, so you can be asked about it)</span></label>
        <input id="rptName" type="text" maxlength="40" value="${esc(who)}">
        <p class="note">${reportInGame() ? 'Sent with it: the card\'s text, the last 60 lines of the game log, the table, the decks and the turn.' : 'Sent with it: the card name, your description and the game version.'} Nothing else from your device.</p>
        <div class="actions"><button class="btn" onclick="reportMine()">Your reports</button><button class="btn" onclick="closeModal()">Cancel</button><button class="btn primary" id="rptSend" onclick="reportSend()">Send report</button></div>
    </div>`);
}
function reportKind(k) { RPT.kind = k; document.querySelectorAll('.rpt-kinds .chip').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.k === k))); }
function reportCount() { const t = $('rptText'), c = $('rptCount'); if (t && c) c.textContent = `${t.value.length} / ${REPORT_MAX}`; }
function reportLogLine(l) { return String((l && l.text) || l || '').slice(0, 300); }
function reportBoard() {
    return G.players.map((P, i) => {
        const bf = P.bf.map(o => o.card.name + (o.tapped ? ' (tapped)' : '') + (o.counters ? ` [${o.counters > 0 ? '+' : ''}${o.counters}]` : '')).join(', ');
        return `Seat ${i + 1} ${P.name}${P.out ? ' (out)' : ''}: life ${P.life}, hand ${P.hand.length}, library ${P.library.length}, graveyard ${P.gy.length}\n  ${bf || '(nothing on the battlefield)'}`;
    }).join('\n');
}
function reportGameInfo() {
    const live = !!(G.hotseat && G.hotseat.live);
    const deck = P => { const c = {}; [...P.hand, ...P.bf, ...P.gy, ...(P.exile || []), ...P.library, ...(P.command || [])].forEach(o => { if (o && o.card && !o.token) c[o.card.name] = (c[o.card.name] || 0) + 1; }); return c; };
    return {
        live, challenge: G.challenge || null, seed: live && typeof LIVE !== 'undefined' && LIVE.cfg ? LIVE.cfg.seed : null,
        decks: G.players.map(P => ({ seat: P.i, name: P.deckName || '', commander: (P.command || []).concat(P.bf).filter(o => o.isCommander).map(o => o.card.name), ai: !!P.isAI, style: P.aiStyle || null, cards: deck(P) }))
    };
}
function reportPayload() {
    const name = (($('rptCard') || {}).value || RPT.card || '').trim();
    const text = (($('rptText') || {}).value || '').trim();
    const body = { card: name, kind: RPT.kind, text, name: (($('rptName') || {}).value || '').trim(), build: (typeof SPV === 'string' && SPV) ? SPV.replace('?v=', '') : 'no-version', rules: typeof CARD_COVERAGE !== 'undefined' ? CARD_COVERAGE.measured : '', where: reportInGame() ? 'game' : 'menu' };
    if (reportInGame()) {
        const o = reportCandidates(RPT.uid).find(x => x.card.name === name);
        if (o) {
            body.cardId = o.card.id || '';
            body.oracle = o.card.text || '';
            try { const r = rulesFor(o.card); body.support = r.support || ''; body.unread = (r.unhandled || []).map(String); if (r.why) body.unread.push('why: ' + r.why); } catch (e) { /* still send the rest */ }
        }
        Object.assign(body, { format: G.format || '', players: G.players.length, turn: G.turn | 0, phase: G.phase || '', log: (G.log || []).slice(-60).map(reportLogLine), board: reportBoard(), game: reportGameInfo() });
    }
    return body;
}
async function reportPost(body) {
    const r = await fetch(reportBase() + '/r/report', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.error || 'the report server said no (' + r.status + ')'); e.final = r.status >= 400 && r.status < 500; throw e; }
    return j.id;
}
function reportRemember(id, body) {
    const mine = store.get('myReports', []) || [];
    mine.unshift({ id, card: body.card || '(the game)', kind: body.kind, at: Date.now() });
    store.set('myReports', mine.slice(0, 50));
}
async function reportSend() {
    const body = reportPayload();
    if (!body.card && !body.text) { toast('Pick the card or describe what went wrong.'); return; }
    const btn = $('rptSend'); if (btn) { btn.disabled = true; btn.textContent = 'Sending...'; }
    try {
        await reportFlush();
        const id = await reportPost(body);
        reportRemember(id, body);
        closeModal(); toast('🐞 Thanks! The report was sent.');
    } catch (e) {
        if (e.final) { toast(e.message); if (btn) { btn.disabled = false; btn.textContent = 'Send report'; } return; }
        const q = store.get('reportQueue', []) || []; q.push(body); store.set('reportQueue', q.slice(-20));
        closeModal(); toast('🐞 Saved on this device: it will be sent the next time you are online.');
    }
}

// ---- Submit a deck's Partly / Not-yet automated cards to the dev queue (2026-12-17) ----
function deckSupportSummary(d) {
    if (!d) return { total: 0, full: 0, partial: [], none: [], pct: 100 };
    const seen = new Set(), partial = [], none = [];
    let total = 0, full = 0;
    const check = (id, qty = 1) => {
        if (!id) return;
        const c = typeof CARDS !== 'undefined' && CARDS.get(id);
        if (!c) return;
        total += qty;
        let sup = 'full';
        try { sup = (typeof rulesFor === 'function' ? rulesFor(c).support : 'full') || 'full'; } catch (e) { sup = 'full'; }
        if (sup === 'full') full += qty;
        else if (!seen.has(c.name)) {
            seen.add(c.name);
            if (sup === 'none') none.push(c.name);
            else partial.push(c.name);
        }
    };
    if (d.commander) check(d.commander, 1);
    if (d.commander2) check(d.commander2, 1);
    Object.entries(d.cards || {}).forEach(([id, n]) => check(id, Number(n) || 1));
    partial.sort(); none.sort();
    const pct = total ? Math.round((full / total) * 100) : 100;
    return { total, full, partial, none, pct };
}
let _rptDeckRef = null;
function reportDeckSupportPanel(d) {
    if (!d) return;
    _rptDeckRef = d;
    const s = deckSupportSummary(d);
    const missingN = s.none.length + s.partial.length;
    const who = (typeof accounts !== 'undefined' && accounts.current) || '';
    const cmdName = d.commander && CARDS.get(d.commander) ? CARDS.get(d.commander).name : '';
    const noneList = s.none.length ? `<div style="margin:8px 0;"><strong class="badge sup-none">Not yet (${s.none.length})</strong><p class="note" style="margin:4px 0 0;">${esc(s.none.join(', '))}</p></div>` : '';
    const partList = s.partial.length ? `<div style="margin:8px 0;"><strong class="badge sup-partial">Partly (${s.partial.length})</strong><p class="note" style="margin:4px 0 0;">${esc(s.partial.join(', '))}</p></div>` : '';
    showModal(`<div class="report-panel">
        <h2>🛠️ Request Card Automation</h2>
        <p class="note">Send <strong>${esc(d.name)}</strong>${cmdName ? ` (${esc(cmdName)})` : ''} so the dev can prioritize programming its ${missingN ? `${missingN} missing/partial card${missingN === 1 ? '' : 's'}` : 'cards'}.</p>
        <p class="note" style="margin:6px 0;">Current automation: <strong>${s.pct}%</strong> (${s.full}/${s.total} cards fully automated)</p>
        ${noneList}${partList}
        ${!missingN ? '<p class="note" style="color:var(--color-success);">✓ Every card in this deck is already 100% automated! You can still send a note if a specific interaction feels off.</p>' : ''}
        <label class="rpt-l" for="rptDeckNote">Optional note <span class="note">(favorite combo or priority cards)</span></label>
        <textarea id="rptDeckNote" rows="3" maxlength="800" placeholder="e.g. Please prioritize my commander's attack trigger first!"></textarea>
        <label class="rpt-l" for="rptDeckWho">Your name <span class="note">(optional)</span></label>
        <input id="rptDeckWho" type="text" maxlength="40" value="${esc(who)}">
        <div class="actions">
            <button type="button" class="btn" onclick="closeModal()">Cancel</button>
            <button type="button" class="btn primary" id="rptDeckSend" onclick="reportDeckSupportSend()">🛠️ Send Deck Request</button>
        </div>
    </div>`);
}
async function reportDeckSupportSend() {
    const d = _rptDeckRef;
    if (!d) return;
    const s = deckSupportSummary(d);
    const cmd = d.commander && CARDS.get(d.commander) ? CARDS.get(d.commander).name : '';
    const cmd2 = d.commander2 && CARDS.get(d.commander2) ? CARDS.get(d.commander2).name : '';
    const note = (($('rptDeckNote') || {}).value || '').trim();
    const who = (($('rptDeckWho') || {}).value || '').trim();
    const lines = [
        `Deck: ${d.name} (${d.format || 'casual'}, ${s.pct}% automated)`,
        cmd ? `Commander: ${cmd}${cmd2 ? ' + ' + cmd2 : ''}` : '',
        s.none.length ? `Not yet (${s.none.length}): ${s.none.join(', ')}` : '',
        s.partial.length ? `Partly (${s.partial.length}): ${s.partial.join(', ')}` : '',
        note ? `Player note: ${note}` : ''
    ].filter(Boolean);
    const deckCards = {};
    Object.entries(d.cards || {}).forEach(([id, n]) => { const c = CARDS.get(id); if (c) deckCards[c.name] = n; });
    const body = {
        card: `[Deck Support] ${d.name}`.slice(0, 140),
        kind: 'other',
        text: lines.join('\n').slice(0, REPORT_MAX),
        name: who,
        build: (typeof SPV === 'string' && SPV) ? SPV.replace('?v=', '') : 'no-version',
        rules: typeof CARD_COVERAGE !== 'undefined' ? CARD_COVERAGE.measured : '',
        where: 'deck-support',
        format: d.format || '',
        game: { deckSupport: { name: d.name, format: d.format || '', commander: [cmd, cmd2].filter(Boolean), pct: s.pct, notYet: s.none, partly: s.partial, cards: deckCards } }
    };
    const btn = $('rptDeckSend'); if (btn) { btn.disabled = true; btn.textContent = 'Sending...'; }
    try {
        await reportFlush();
        const id = await reportPost(body);
        reportRemember(id, body);
        closeModal(); toast('🛠️ Deck automation request sent — thanks for helping grow the roster!');
    } catch (e) {
        if (e.final) { toast(e.message); if (btn) { btn.disabled = false; btn.textContent = '🛠️ Send Deck Request'; } return; }
        const q = store.get('reportQueue', []) || []; q.push(body); store.set('reportQueue', q.slice(-20));
        closeModal(); toast('🛠️ Saved on this device: it will send the next time you are online.');
    }
}
// Reports that couldn't be sent wait here and go with the next one (and when the page opens)
async function reportFlush() {
    const q = store.get('reportQueue', []) || [];
    if (!q.length) return;
    const left = [];
    for (const body of q) {
        try { reportRemember(await reportPost(body), body); } catch (e) { if (!e.final) left.push(body); }
    }
    store.set('reportQueue', left);
}
const REPORT_STATUS_WORDS = { new: '📨 Waiting to be looked at', confirmed: '🔧 Confirmed: on the fix list', fixed: '✅ Fixed', wontfix: '➖ Closed: works as the rules say, or can\'t be fixed' };
async function reportMine() {
    const mine = store.get('myReports', []) || [], q = store.get('reportQueue', []) || [];
    showModal(`<div class="report-panel"><h2>🐞 Your reports</h2><div id="rptMine"><p class="loading">Checking...</p></div>
        <div class="actions"><button class="btn" onclick="reportPanel(RPT.uid)">New report</button><button class="btn primary" onclick="closeModal()">Close</button></div></div>`);
    let st = {};
    if (mine.length) { try { const r = await fetch(reportBase() + '/r/status?ids=' + mine.map(m => m.id).join(',')); const j = await r.json(); (j.reports || []).forEach(x => { st[x.id] = x; }); } catch (e) { st = null; } }
    const box = $('rptMine'); if (!box) return;
    if (st) {
        const seen = store.get('myReportsSeen', {}) || {};
        Object.values(st).forEach(x => { if (x && x.id) seen[x.id] = x.updated || Date.now(); });
        store.set('myReportsSeen', seen);
    }
    box.innerHTML = (q.length ? `<p class="note">${q.length} report${q.length > 1 ? 's' : ''} waiting to be sent from this device.</p>` : '')
        + (mine.length ? `<ul class="rpt-list">${mine.map(m => { const s = st && st[m.id]; const word = !st ? 'Couldn\'t check right now' : !s ? 'No longer kept (old or tidied up)' : REPORT_STATUS_WORDS[s.status] || s.status; return `<li><strong>${esc(m.card)}</strong> <span class="note">${new Date(m.at).toLocaleDateString()}</span><br>${esc(word)}${s && s.fixedIn ? ` <span class="note">in the ${esc(s.fixedIn)}</span>` : ''}${s && s.note ? `<div class="rpt-reply" style="margin-top:6px;padding:7px 10px;border-radius:8px;background:rgba(74,222,128,0.1);border:1px solid rgba(74,222,128,0.32);font-size:0.84rem;"><strong>💬 Dev reply:</strong> ${esc(s.note)}</div>` : ''}</li>`; }).join('')}</ul>` : '<p class="note">You haven\'t sent any reports from this device yet.</p>');
}
async function reportCheckUpdates() {
    const mine = store.get('myReports', []) || [];
    if (!mine.length) return;
    try {
        const r = await fetch(reportBase() + '/r/status?ids=' + mine.map(m => m.id).join(','));
        if (!r.ok) return;
        const j = await r.json();
        const seen = store.get('myReportsSeen', {}) || {};
        const updates = (j.reports || []).filter(s => s && (s.status !== 'new' || s.note) && (s.updated || 1) > (seen[s.id] || 0));
        if (!updates.length) return;
        const first = updates[0];
        const meta = mine.find(m => m.id === first.id);
        const cardName = (meta && meta.card) || 'your report';
        const label = first.status === 'fixed' ? '✅ Fixed' : first.status === 'confirmed' ? '🔧 Confirmed' : '💬 Update';
        const extra = updates.length > 1 ? ` (+${updates.length - 1} more)` : '';
        if (typeof toast === 'function') {
            toast(`${label}: ${cardName}${extra}${first.note ? ` — "${first.note.slice(0, 90)}"` : ''} (Open Menu → Your reports)`);
        }
        // Mark notified after showing so it doesn't spam on every refresh; opening Your reports also marks seen
        updates.forEach(s => { seen[s.id] = s.updated || Date.now(); });
        store.set('myReportsSeen', seen);
    } catch (e) { /* offline: try next time */ }
}
document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.querySelector('#modalHost .report-panel')) closeModal(); });

// ---- Where the button shows up
const RPT_BTN = '<button class="btn rpt-entry" onclick="closeSheet(); reportPanel()">🐞 Report a problem</button>';
function reportAddToMenu(before) {
    const list = document.querySelector('#sheetHost .menu-list');
    if (!list || list.querySelector('.rpt-entry')) return;
    const danger = before && list.querySelector('.btn.danger');
    if (danger) danger.insertAdjacentHTML('beforebegin', RPT_BTN); else list.insertAdjacentHTML('beforeend', RPT_BTN);
}
['gameMenu', 'desktopMenuSheet', 'moreSheet'].forEach(fn => {
    if (typeof window[fn] !== 'function') return;
    const orig = window[fn];
    window[fn] = function () { const r = orig.apply(this, arguments); try { reportAddToMenu(fn === 'gameMenu'); } catch (e) { /* the menu still works */ } return r; };
});
if (typeof window.barMenu === 'function') {
    const origBar = window.barMenu;
    window.barMenu = function (i) { const r = origBar.apply(this, arguments); try { if (reportInGame() && G.players[i] && G.players[i] === me()) reportAddToMenu(true); } catch (e) { /* fine */ } return r; };
}
if (typeof window.showGameCard === 'function') {
    const origCard = window.showGameCard;
    window.showGameCard = function (uid) {
        const r = origCard.apply(this, arguments);
        try {
            const sh = document.querySelector('#sheetHost .card-sheet');
            if (sh && !sh.querySelector('.rpt-card')) sh.insertAdjacentHTML('beforeend', `<div class="rpt-card"><button type="button" class="btn small" onclick="closeSheet(); reportPanel(${Number(uid)})">🐞 This card isn't working</button></div>`);
        } catch (e) { /* the card sheet still works */ }
        return r;
    };
}
if (typeof window.endGame === 'function') {
    const origEnd = window.endGame;
    window.endGame = function () {
        const r = origEnd.apply(this, arguments);
        try {
            if (typeof AUTOPLAY === 'undefined' || !AUTOPLAY) {
                const box = document.querySelector('#modalHost .end-summary') || document.querySelector('#modalHost .box');
                if (box && !box.querySelector('.rpt-entry')) box.insertAdjacentHTML('beforeend', '<p class="rpt-end"><button class="btn small rpt-entry" onclick="reportPanel()">🐞 Something didn\'t work? Report it</button></p>');
            }
        } catch (e) { /* the result screen still works */ }
        return r;
    };
}
if (typeof window.recordsPanel === 'function') {
    const origRec = window.recordsPanel;
    window.recordsPanel = function () {
        const r = origRec.apply(this, arguments);
        try { const h = document.querySelector('#modalHost .about h2'); if (h && !document.querySelector('#modalHost .rpt-entry')) h.insertAdjacentHTML('afterend', '<p class="rpt-rec"><button class="btn small rpt-entry" onclick="reportPanel()">🐞 Report a card problem</button> <button class="btn small" onclick="reportMine()">Your reports</button></p>'); } catch (e) { /* fine */ }
        return r;
    };
}
setTimeout(() => { if (typeof AUTOPLAY === 'undefined' || !AUTOPLAY) { reportFlush().catch(() => {}); reportCheckUpdates().catch(() => {}); } }, 4000);
