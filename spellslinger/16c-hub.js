// Spellslinger Duels - the game hub client (2026-12-10, owner: "build out the hub for logs ... so I can really build out my bots play method").
// Finished games go to the room server's hub (Cloudflare Durable Object, spellslinger-club/spellslinger-data) so they can be studied. Two sources:
//   - live games between people: the ROOM saves them itself when they end (decks, seed, every decision), with names replaced by seat numbers;
//   - games against the computer: this file sends the finished record, only if the player switched sharing on (off by default), with names scrubbed.
// Nothing is sent without the switch, and the switch is in 📋 Game records (and the online lobby).
const HUB = { sent: 0 };
const hubOn = () => !!store.get('hubShare', false);
function hubSetShare(v) { store.set('hubShare', !!v); const el = document.getElementById('hubShareBox'); if (el) el.checked = !!v; }
function hubShareRowHTML() {
    const n = store.get('hubSent', 0) || 0;
    return `<label class="note" style="display:flex; gap:8px; align-items:flex-start; margin:8px 0; text-align:left;"><input type="checkbox" id="hubShareBox" ${hubOn() ? 'checked' : ''} onchange="hubSetShare(this.checked)" style="margin-top:3px;">
        <span><strong>Share my finished games to help improve the computer players.</strong> Off by default. When on, each game you finish against the computer is sent, with your name replaced by "Player", to the Spellslinger games hub: the play log, the choices made, each deck and who won. ${n ? `${n} sent so far.` : ''}</span></label>`;
}
// Replace the people's names (not the computer characters') with Player N in everything that will be sent
function hubScrub(rec) {
    let text = JSON.stringify(rec);
    const names = new Set();
    try { (rec.players || []).forEach((p, i) => { if (p && !p.ai && !p.isAI && p.name && String(p.name).length >= 3 && !/^(you|player \d)$/i.test(p.name)) names.add([String(p.name), i]); }); } catch (e) { /* odd record */ }
    try { ((accounts && accounts.list) || []).forEach(n => { if (n && String(n).length >= 3 && !/^(you)$/i.test(n)) names.add([String(n), 0]); }); } catch (e) { /* no accounts yet */ }
    [...names].forEach(([n, i]) => { const esc = n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); text = text.replace(new RegExp(esc.replace(/[\u0080-￿]/g, c => c), 'g'), `Player ${i + 1}`); });
    return text;
}
async function hubUpload(rec) {
    if (!hubOn() || !rec || rec.result === 'ai game') return false;
    const server = (typeof liveServer === 'function' ? liveServer() : '').replace(/^ws/, 'http');
    if (!server) return false;
    try {
        const body = hubScrub({ ...rec, source: 'bots', build: rec.build || (typeof SPV !== 'undefined' ? SPV : ''), rules: rec.rules || (typeof CARD_COVERAGE !== 'undefined' ? CARD_COVERAGE.measured : '') });
        if (body.length > 1500000) return false;
        const r = await fetch(server + '/api/games', { method: 'POST', body, headers: { 'content-type': 'application/json' }, keepalive: body.length < 60000 });
        if (r.ok) { HUB.sent++; store.set('hubSent', (store.get('hubSent', 0) || 0) + 1); return true; }
    } catch (e) { /* offline or the server is busy: the game stays in the player's own records */ }
    return false;
}
