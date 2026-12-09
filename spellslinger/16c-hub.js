// Spellslinger Duels - the game hub client (2026-12-10, owner: "build out the hub for logs ... so I can really build out my bots play method").
// Finished games go to the room server's hub (Cloudflare Durable Object, spellslinger-club/spellslinger-data) so they can be studied. Two sources:
//   - live games between people: the ROOM saves them itself when they end (decks, seed, every decision), with names replaced by seat numbers;
//   - games against the computer: this file sends the finished record, always (no switch), with names scrubbed.
const HUB = { sent: 0 };
// Owner, 2026-12-10: "I want the games to be uploaded period." Uploading is always on (no switch); names are still scrubbed.
const hubOn = () => true;
function hubSetShare() { /* kept so old calls do nothing: there is no switch any more */ }
function hubShareRowHTML() {
    const n = store.get('hubSent', 0) || 0;
    return `<p class="note" style="margin:8px 0; text-align:left;"><strong>Finished games are sent to the Spellslinger games hub</strong> to help improve the computer players: the play log, the choices made, each deck and who won, with your name replaced by "Player". ${n ? `${n} sent so far.` : ''}</p>`;
}
// Replace the people's names (not the computer characters') with Player N in everything that will be sent. Game records mark the computer's seats with human: false.
function hubScrub(rec) {
    let text = JSON.stringify(rec);
    const names = new Set();
    try { (rec.players || []).forEach((p, i) => { if (p && p.human !== false && !p.ai && !p.isAI && p.name && String(p.name).length >= 3 && !/^(you|player \d)$/i.test(p.name)) names.add([String(p.name), i]); }); } catch (e) { /* odd record */ }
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
