// Spellslinger Duels - Limited Edition Alpha / Beta, batch 8: ante (2026-12-24, rule 407). Rules pack: rules/lea9.js. Test: tests/suites/lea9.js.
// Playing for ante is an option (the checkbox on the Play tab, saved as `playAnte`). When it is on, each player puts one random card of their deck into the ante zone
// before drawing (407.2); at the end of the game the winner becomes the owner of every card in the ante zone, which moves the cards between players' collections here.
// The three ante cards can only be in a deck or cast when playing for ante (407.3). The computer never casts them.
const lea9Setting = () => { try { return window.__ANTE !== undefined ? !!window.__ANTE : !!store.get('playAnte', false); } catch (e) { return false; } };
function setPlayAnte(v) { store.set('playAnte', !!v); }
const lea9Live = () => typeof liveIsLive === 'function' && liveIsLive();
// ---- the ante zone: G.ante holds the card objects, G.anteLedger[uid] = { id, orig, now } (the player who owned it when it came in, and who owns it now) ----
function anteAdd(P, o) {
    if (!o) return;
    pull(P.library, o); pull(P.hand, o); pull(P.gy, o);
    (G.ante = G.ante || []).push(o);
    (G.anteLedger = G.anteLedger || {})[o.uid] = G.anteLedger[o.uid] || { id: o.card.id, name: o.card.name, orig: o.owner, now: o.owner };
    log(`${P.name} antes ${o.card.name}.`);
}
const anteTop = P => P.library[P.library.length - 1];
function anteStart() {
    G.ante = []; G.anteLedger = {};
    G.playAnte = (!AUTOPLAY || window.__ANTE !== undefined) && !lea9Live() && !G.noAnte && lea9Setting();
    if (!G.playAnte) return;
    G.players.forEach(P => { if (P.library.length) anteAdd(P, P.library[rand(P.library.length)]); }); // 407.2: one random card from each deck, before anyone draws
}
// the cards of a seat that belong to a profile (the person on this device, or each account of a game on one device)
function anteProfileOf(seat) {
    if (G.hotseat && G.hotseat.accounts) { const name = G.hotseat.accounts[seat]; if (!name) return null; return { name, prof: name === accounts.current ? profile : store.get(`profile:${name}`, null) }; }
    if (seat === 0 && (!AUTOPLAY || window.__ANTE_PROFILE)) return { name: accounts.current, prof: profile };
    return null;
}
function anteSettle(winner) {
    if (!G.playAnte || G.anteDone) return [];
    G.anteDone = true;
    const lines = [];
    if (winner !== null && winner !== undefined) (G.ante || []).forEach(o => { const l = G.anteLedger[o.uid]; if (l) l.now = winner; }); // 407.2: the winner owns everything left in the ante
    Object.values(G.anteLedger || {}).forEach(l => {
        if (l.orig === l.now) return;
        const to = G.players[l.now], from = G.players[l.orig];
        lines.push(`${l.name}: ${from ? from.name : '?'} → ${to ? to.name : '?'}`);
        const keep = profile;
        try {
            const a = anteProfileOf(l.orig);
            if (a && a.prof) { profile = a.prof; const own = ownedCopies(l.id); if (own.length) takeCopy(l.id, own[0]); if (a.prof === keep) saveProfile(); else store.set(`profile:${a.name}`, a.prof); }
            const b = anteProfileOf(l.now);
            if (b && b.prof && !isBasic(CARDS.get(l.id) || { type: '' })) { profile = b.prof; addCopy(l.id, { c: 'M' }); if (b.prof === keep) saveProfile(); else store.set(`profile:${b.name}`, b.prof); }
        } finally { profile = keep; }
    });
    if (lines.length) log(`Ante: ${lines.join('; ')}.`);
    return lines;
}
{
    const e0 = endGame;
    endGame = function (winner, reason) { if (G && !G.over && G.playAnte) { try { anteSettle(winner); } catch (e) { console.warn('ante', e); } } return e0.apply(this, arguments); };
    const c0 = canCastNow;
    canCastNow = function (P, o) {
        const r = c0.apply(this, arguments);
        if (!r || !o || !o.card) return r;
        const R = Rx(o);
        if (R.lea9Ante && !(G && G.playAnte)) return false; // 407.3: only when playing for ante
        if (R.lea9Tgt === 'ante' && !(G && G.ante && G.ante.length)) return false;
        return r;
    };
    const d0 = deckProblems;
    deckProblems = function (deck) {
        const out = d0.apply(this, arguments);
        if (!lea9Setting()) Object.keys(deck.cards || {}).forEach(id => { const c = CARDS.get(id); if (c && rulesFor(c).lea9Ante) out.push(`${c.name} can only be in a deck when playing for ante (turn on "Play for ante" on the Play tab).`); });
        return out;
    };
}
function showAnte() {
    const list = G.ante || [];
    if (!list.length) { toast('The ante zone is empty.'); return; }
    window.__anteCard = k => { const o = list[k]; if (o) { closeModal(); showGameCard(o.uid); } };
    showModal(`<h2>🎲 The ante (${list.length})</h2><p class="note">Playing for ante: the winner of the game owns every card here when it ends (rule 407.2).</p>
        <div class="pick-grid">${list.map((o, k) => `<button type="button" class="pick-card" title="${esc(o.card.name)}" onclick="__anteCard(${k})">${o.card.imgS || o.card.img ? `<img src="${o.card.imgS || o.card.img}" alt="${esc(o.card.name)}">` : `<span class="noimg">${esc(o.card.name)}</span>`}<small>${esc(G.players[(G.anteLedger[o.uid] || {}).now]?.name || '')}</small></button>`).join('')}</div>
        <div class="row" style="justify-content:center; margin-top:10px;"><button class="btn" onclick="closeModal()">Close</button></div>`);
}
Object.assign(PRE_CMD, {
    async lea9_darkpact(P, src) { const l = (G.ante || []).slice(); return l.length === 1 ? l[0] : pickCard(P, l, `${src.card.name}: choose a card in the ante`, { required: true }); }
});
Object.assign(AI_PRE, { lea9_darkpact: () => (G.ante || [])[0] || null });
Object.assign(CMD, {
    lea9_contract(P, e, t, src) {
        const hand = P.hand.slice();
        hand.forEach(o => { pull(P.hand, o); P.gy.push(o); discardMark([o]); fire('discarded', { o, P }); });
        if (hand.length) log(`${P.name} discards ${hand.length} card${hand.length === 1 ? '' : 's'} (${src.card.name}).`);
        const top = anteTop(P); if (top) anteAdd(P, top);
        drawCards(P, 7);
    },
    lea9_attorney(P, e, t, src) { G.players.filter(X => !X.out).forEach(X => { const top = anteTop(X); if (top) anteAdd(X, top); }); },
    lea9_darkpact(P, e, t, src) {
        const s = slPre('lea9_darkpact'), c = s && s.v;
        if (!c || !(G.ante || []).includes(c)) { log(`${src.card.name} has no legal target and does nothing.`); return; }
        const l = G.anteLedger[c.uid]; // you own the target card; the top card of your library goes into the ante in its place, and you own that one too
        log(`${P.name} now owns ${c.card.name} (${src.card.name}).`);
        if (l) l.now = P.i;
        const top = anteTop(P);
        if (!top) return;
        pull(P.library, top); G.ante[G.ante.indexOf(c)] = top;
        G.anteLedger[top.uid] = { id: top.card.id, name: top.card.name, orig: top.owner, now: top.owner };
        c.inAnte = false; c.owner = P.i; P.library.push(c); // the old ante card goes on top of your library
        log(`${top.card.name} goes into the ante in place of ${c.card.name}, which goes on top of ${P.name}'s library.`);
    }
});
{
    const r0 = renderPlayView;
    renderPlayView = function () { const r = r0.apply(this, arguments); const b = document.getElementById('playAnteBox'); if (b) b.checked = lea9Setting(); return r; };
}
