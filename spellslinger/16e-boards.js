// =====================================================================
// Spellslinger Duels - leaderboards and the weekly challenge (2026-12-09, owner's pick #4 of the Cloudflare ideas)
//
// Needs a cloud save (16d-cloud.js): a finished game with a person at the table is sent to the cloud server (`/b/game`) as one small
// line: win / loss / draw, format, your commander or deck name, the opponents, turns, table size, mode. Not sent: hot-seat games on one
// device, live online games (the room server handles those), autoplay and the lab. A game that can't be sent waits in a queue
// (`store` key `cloudQueue:<player>`, newest 50) and goes with the next one. "Show me on the leaderboards" (☁️ Cloud save) hides a player.
//
// Leaderboards (🏆, ⚙️ Menu): this week's players by wins, the weekly challenge, commanders by win rate (2+ games), all-time wins.
// Weeks are ISO weeks in UTC (Monday to Sunday), worked out the same way by the server (`isoWeek`).
//
// Weekly challenge: everyone faces the same fully working Commander deck (`VERIFIED_DECKS`, picked from the week) in a 1 v 1 Commander
// game started from the same seed (`GAME_RNG`, so the same shuffles and the same first player for everyone bringing a 100-card deck).
// Bring any of your Commander decks, play as often as you like; the board ranks a win first, then the fewest turns, then who got it first.
// =====================================================================
const CHAL = { pending: null };
const BOARDS = { tab: 'week', data: null, loading: false, err: '' };

function isoWeekKey(ms = Date.now()) {
    const d = new Date(ms); d.setUTCHours(0, 0, 0, 0);
    d.setUTCDate(d.getUTCDate() + 3 - ((d.getUTCDay() + 6) % 7));
    const y = d.getUTCFullYear(), jan4 = new Date(Date.UTC(y, 0, 4));
    const w = 1 + Math.round(((d - jan4) / 86400000 - 3 + ((jan4.getUTCDay() + 6) % 7)) / 7);
    return `${y}-W${String(w).padStart(2, '0')}`;
}
function weekEnds(ms = Date.now()) { // next Monday 00:00 UTC
    const d = new Date(ms); d.setUTCHours(0, 0, 0, 0);
    d.setUTCDate(d.getUTCDate() + ((8 - d.getUTCDay()) % 7 || 7));
    return d.getTime();
}
function chalHash(s) { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
// This week's challenge: a fully working deck and a seed, the same for everyone
function weeklyChallenge(week = isoWeekKey()) {
    const pool = (typeof VERIFIED_DECKS !== 'undefined' ? VERIFIED_DECKS : []).filter(v => v && v.key && v.text);
    if (!pool.length) return null;
    const h = chalHash('spellslinger-challenge:' + week);
    const v = pool[h % pool.length];
    return { week, seed: chalHash('seed:' + week) || 1, key: v.key, name: v.name || v.key, deck: v };
}

// ---- sending results
function boardsGameLine(winner) {
    const me = G.players[0], foes = G.players.slice(1);
    const meta = G.cloudMe || {};
    return {
        result: winner === null || winner === undefined ? 'draw' : winner === 0 ? 'win' : 'loss',
        format: ['commander', 'modern', 'casual', 'limited'].includes(G.format) ? G.format : 'other',
        commander: meta.commander || '', deck: meta.deck || (me && me.deckName) || '',
        opp: foes.map(P => P.name).join(' / ').slice(0, 80), turns: G.turn | 0, players: G.players.length,
        mode: (typeof modeKey === 'function' ? modeKey() : '') + (G.campaign ? '/campaign' : G.draftRound !== undefined ? '/draft' : ''),
        challenge: G.challenge || null
    };
}
async function boardsSend(who, line) {
    const link = cloudLink(who);
    if (!link) return;
    const q = store.get('cloudQueue:' + who, []);
    q.push(line);
    while (q.length > 50) q.shift();
    store.set('cloudQueue:' + who, q);
    await boardsFlush(who);
}
async function boardsFlush(who = accounts.current) {
    const link = cloudLink(who);
    if (!link || boardsFlush.busy) return;
    boardsFlush.busy = true;
    try {
        let q = store.get('cloudQueue:' + who, []);
        while (q.length) {
            try { await cloudApi('POST', '/b/game', q[0], link); }
            catch (e) { if (e.offline || e.status === 429 || e.status >= 500) break; } // keep it for later; anything else is dropped
            q.shift(); store.set('cloudQueue:' + who, q);
        }
    } finally { boardsFlush.busy = false; }
}
{
    const ng = newGame;
    newGame = function (myDeck, oppDeck, friend) {
        const live = typeof LIVE !== 'undefined' && LIVE.on;
        const c = CHAL.pending;
        const isChal = !!c && !friend && !live && Date.now() - c.at < 5 * 60000 && myDeck && myDeck.format === 'commander' && arguments.length >= 2 && (!arguments[3] || !arguments[3].length);
        if (isChal) GAME_RNG = liveRng(c.seed);
        const p = ng.apply(this, arguments);
        try {
            G.cloudMe = { commander: myDeck && myDeck.commander ? myDeck.commander.name : '', deck: myDeck ? myDeck.name : '' };
            if (isChal) { G.challenge = c.week; log(`🏆 Weekly challenge ${c.week}: same deck and shuffle for everyone. Win in as few turns as you can.`); }
        } catch (e) { /* the game still runs */ }
        if (c) { CHAL.pending = null; if (c.restore) c.restore(); }
        return p;
    };
}
{
    const eg = endGame;
    endGame = function (winner) {
        const was = G && !G.over;
        const r = eg.apply(this, arguments);
        try {
            if (G.challenge && !(typeof LIVE !== 'undefined' && LIVE.on)) GAME_RNG = null;
            const me = G.players && G.players[0];
            if (was && (!AUTOPLAY || window.__CLOUD_FORCE) && !window.__LAB && !G.hotseat && me && !me.isAI && !(typeof LIVE !== 'undefined' && LIVE.on) && cloudLink(accounts.current)) {
                const line = boardsGameLine(winner);
                boardsSend(accounts.current, line);
                if (G.challenge) setTimeout(() => {
                    const box = document.querySelector('#modalHost .end-summary');
                    if (box && !box.querySelector('.chal-note')) box.querySelector('.end-reason').insertAdjacentHTML('afterend', `<p class="ok chal-note">🏆 Weekly challenge ${line.result === 'win' ? `won in ${line.turns} turns` : 'tried'}: sent to the leaderboard. <button class="btn small" onclick="closeModal(); leaveGame(); boardsPanel('chal')">See the board</button></p>`);
                }, 50);
            } else if (was && G.challenge && !cloudLink(accounts.current)) setTimeout(() => {
                const box = document.querySelector('#modalHost .end-summary');
                if (box && !box.querySelector('.chal-note')) box.querySelector('.end-reason').insertAdjacentHTML('afterend', `<p class="note chal-note">Make a ☁️ cloud save to put your challenge result on the leaderboard.</p>`);
            }, 50);
        } catch (e) { /* the result screen still shows */ }
        return r;
    };
}
{
    const lg = leaveGame;
    leaveGame = function () { try { if (G && G.challenge && !(typeof LIVE !== 'undefined' && LIVE.on)) GAME_RNG = null; } catch (e) { /* fine */ } return lg.apply(this, arguments); };
}
window.addEventListener('load', () => setTimeout(() => { try { boardsFlush(); } catch (e) { /* later */ } }, 4000));

// ---- start the challenge
async function challengeStart() {
    const c = weeklyChallenge();
    if (!c) { toast('No challenge deck is available.'); return; }
    const sel = $('chalDeck'), idx = sel ? Number(sel.value) : NaN;
    const deck = profile.decks[idx];
    if (!deck || deck.format !== 'commander') { toast('Pick one of your Commander decks.'); return; }
    if (typeof gameRunning === 'function' && gameRunning()) { toast('Finish the game you are in first.'); return; }
    const prev = { opp: chosenOpponent, pod: podSize };
    chosenOpponent = { type: 'verified', key: c.key, name: c.name };
    podSize = 2;
    const pd = $('playDeck');
    if (pd) { if (![...pd.options].some(o => o.value === String(idx))) pd.insertAdjacentHTML('beforeend', `<option value="${idx}">${esc(deck.name)}</option>`); pd.value = String(idx); }
    CHAL.pending = { week: c.week, seed: c.seed, at: Date.now(), restore: () => { chosenOpponent = prev.opp; podSize = prev.pod; } };
    closeModal();
    await startMatch();
    // the deck had problems and the player went back (no game started): put the Play tab's choices back
    if (CHAL.pending && !$('modalHost').textContent.includes('things to fix')) { const r = CHAL.pending.restore; CHAL.pending = null; if (r) r(); }
}

// ---- the panel
async function boardsLoad() {
    BOARDS.loading = true; BOARDS.err = '';
    try {
        const link = cloudLink(accounts.current);
        const { j } = await cloudApi('GET', '/b/top?week=' + isoWeekKey(), undefined, link || null);
        BOARDS.data = j;
    } catch (e) { BOARDS.err = e.message; }
    BOARDS.loading = false;
    if ($('boardsBox')) boardsPanel(BOARDS.tab);
}
function boardsPanel(tab) {
    if (tab) BOARDS.tab = tab;
    const first = !$('boardsBox');
    const d = BOARDS.data, link = cloudLink(accounts.current), c = weeklyChallenge();
    const tabs = [['week', '📅 This week'], ['chal', '🏆 Weekly challenge'], ['cmd', '👑 Commanders'], ['all', '⭐ All time']];
    const nameCell = r => `${r.me ? '👉 ' : ''}${esc(r.name || 'Player')}`;
    const table = (rows, head, cells) => rows && rows.length ? `<table class="board-table"><thead><tr><th>#</th>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r, i) => `<tr class="${r.me ? 'me' : ''}"><td>${i + 1}</td>${cells(r).map(x => `<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table>` : '<p class="note">No games yet. Be the first!</p>';
    let body = '';
    if (BOARDS.loading && !d) body = '<p class="loading">Loading the boards...</p>';
    else if (BOARDS.err && !d) body = `<p class="note">⚠ ${esc(BOARDS.err)}</p>`;
    else if (BOARDS.tab === 'week') body = table(d && d.players, ['Player', 'Wins', 'Games'], r => [nameCell(r), r.wins | 0, r.games | 0]) + (d ? `<p class="note">${(d.total | 0).toLocaleString()} games this week (${esc(d.week)}, Monday to Sunday UTC).</p>` : '');
    else if (BOARDS.tab === 'cmd') body = table(d && d.commanders, ['Commander', 'Win rate', 'Games'], r => [esc(r.commander), `${Math.round(100 * (r.wins | 0) / Math.max(1, r.games | 0))}%`, r.games | 0]) + '<p class="note">Commanders with 2 or more games this week, by win rate.</p>';
    else if (BOARDS.tab === 'all') body = table(d && d.allTime, ['Player', 'Wins', 'Games'], r => [nameCell(r), r.wins | 0, r.games | 0]);
    else {
        const cmdDecks = (profile.decks || []).map((dk, i) => ({ dk, i })).filter(x => x.dk.format === 'commander');
        const ends = Math.max(0, weekEnds() - Date.now()), days = Math.floor(ends / 86400000), hours = Math.floor(ends / 3600000) % 24;
        body = c ? `<div class="chal-card">
                <div><strong>This week: beat ${esc(c.name)}</strong><span class="note">Commander 1 v 1 · 40 life · the same deck and shuffle for everyone · ends in ${days}d ${hours}h</span></div>
                ${cmdDecks.length ? `<div class="row" style="gap:8px; flex-wrap:wrap; margin-top:8px;"><select id="chalDeck" aria-label="Your deck">${cmdDecks.map(x => `<option value="${x.i}">${esc(x.dk.name)}</option>`).join('')}</select><button class="btn primary" onclick="challengeStart()">⚔️ Play the challenge</button></div>`
                : '<p class="note">You need a Commander deck: build one or take a starter deck from the Decks tab.</p>'}
                ${link ? '' : '<p class="note">Play without a cloud save if you like; make a ☁️ cloud save to put your result on the board.</p>'}
            </div>` + table(d && d.challenge, ['Player', 'Best', 'Tries'], r => [nameCell(r), r.won ? `🏆 ${r.best} turns` : 'not yet', r.tries | 0]) + '<p class="note">A win beats a loss, then the fewest turns, then whoever got there first. Play as often as you like: your best game counts.</p>' : '<p class="note">No challenge this week.</p>';
    }
    const mine = d && d.me ? `<p class="board-me">You this week: <strong>${d.me.week.wins | 0}</strong> wins in ${d.me.week.games | 0} games · all time ${d.me.all.wins | 0} / ${d.me.all.games | 0}${d.me.hidden ? ' · hidden from the boards' : ''}</p>` : '';
    showModal(`<div class="cloud-panel boards" id="boardsBox">
        <h2>🏆 Leaderboards</h2>
        <div class="board-tabs" role="tablist">${tabs.map(([k, t]) => `<button class="chip${BOARDS.tab === k ? ' on' : ''}" role="tab" aria-selected="${BOARDS.tab === k}" onclick="boardsPanel('${k}')">${t}</button>`).join('')}</div>
        ${mine}${body}
        ${link ? '' : '<p class="note">Your games count once you make a <a href="#" onclick="cloudPanel(); return false;">☁️ cloud save</a>.</p>'}
        <p class="note cloud-fine">Fan-made, free, not run by any store. Games against the computer on this device count; games on one device with a friend and live online games don't.</p>
        <div class="actions"><button class="btn" onclick="boardsLoad()">🔄 Refresh</button><button class="btn" onclick="closeModal()">Close</button></div>
    </div>`);
    if (first) boardsLoad();
}
document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.querySelector('#modalHost .boards')) closeModal(); });

// A Home tile right after the twin Play cards
function boardsHomeTile() {
    try {
        const anchor = document.querySelector('#view-home .home-tile.t-online') || document.querySelector('#view-home .home-tile.t-play');
        if (!anchor || document.querySelector('#view-home .t-chal')) return;
        anchor.insertAdjacentHTML('afterend', '<button class="home-tile t-chal" data-needs="play" onclick="boardsPanel(\'chal\')"><span class="ht-ico">🏆</span><span class="ht-name">Weekly challenge</span><span class="ht-sub">Same deck for everyone &amp; leaderboards</span></button>');
        if (typeof applyModeUI === 'function') { try { applyModeUI(); } catch (e) { /* modes not ready */ } }
    } catch (e) { /* Home still works */ }
}
boardsHomeTile();
