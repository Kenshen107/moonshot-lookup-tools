// =====================================================================
// Start-up
// =====================================================================
async function init() {
    ensureProfile();
    renderAccounts();
    const v = (location.hash || '').slice(1);
    showView(VIEWS.includes(v) ? v : 'home');
    window.addEventListener('beforeunload', persistCards);
    loadBasics().catch(() => {});
    if (!AUTOPLAY && !window.__LAB && typeof ascProbeArt === 'function') {
        const deferProbe = () => { if (typeof ascProbeArt === 'function') ascProbeArt(); };
        if (typeof requestIdleCallback === 'function') requestIdleCallback(deferProbe, { timeout: 5000 });
        else setTimeout(deferProbe, 3500);
    }
    if (AUTOPLAY) autoTest();
    else if (typeof studioLinkCheck === 'function' && studioLinkCheck()) { /* a deck or test link from Creator Studio (#deck=, #test=) */ }
    else if (typeof drInviteCheck === 'function' && drInviteCheck()) { /* an invite to a shared deck (?deck=CODE) */ }
    if (typeof liveInviteCheck === 'function') liveInviteCheck(); // an invite link (?join=CODE) opens Play online and joins that room
    if (typeof liveAutoResume === 'function') liveAutoResume();
    if (window.spReveal) spReveal(); // the page was hidden while it filled in (Spellslinger_Duels.html)
}

// Testing hook (?autoplay&a=burn&b=stompy, or b=<commander slug> with
// format=commander): builds both decks and lets the AI play both sides.
async function autoTest() {
    const q = new URLSearchParams(location.search);
    const format = q.get('format') || 'modern';
    try {
        let A, B;
        if (format === 'commander') {
            A = await buildCommanderDeck(q.get('a'));
            B = await buildCommanderDeck(q.get('b'));
        } else if (format === 'list') {
            // Pasted decklists (saved in this browser as duels:testListA / duels:testListB); b can be a commander slug instead
            A = await listToOppDeck(store.get('testListA', ''), 'commander');
            B = q.get('b') ? await buildCommanderDeck(q.get('b')) : await listToOppDeck(store.get('testListB', '') || store.get('testListA', ''), 'commander');
        } else if (format === 'random') {
            // Two random playable decks: format=random&a=commander (or modern)
            const build = q.get('a') === 'modern' ? buildRandomModernDeck : buildRandomCommanderDeck;
            const th = q.get('theme') || undefined; // format=random&a=commander&theme=group-hug (or none)
            A = await build(null, undefined, th); B = await build(null, undefined, q.get('themeb') || th);
        } else if (format === 'precon') {
            // Real precons from MTGJSON by file name: format=precon&a=<file>&b=<file>
            const list = await loadPreconList();
            const find = f => list.find(p => p.file === f) || { file: f, name: f, type: 'Welcome Deck' };
            A = await loadPreconDeck(find(q.get('a')));
            B = await loadPreconDeck(find(q.get('b')));
        } else if (format === 'draft') {
            // A whole draft with 8 computer drafters, then two of their decks: format=draft&set=mrd&a=0&b=3
            const r = await autoDraftTest(q.get('set') || 'mrd');
            A = r.A; B = r.B;
        } else if (format === 'boss') {
            // Personality decks at set AI levels: format=boss&a=marcus&b=greg&la=hard&lb=easy
            const PA = PERSONALITIES[q.get('a')], PB = PERSONALITIES[q.get('b')];
            A = { ...(await buildBossDeck(PA)), aiLevel: q.get('la') || 'hard', aiStyle: PA.duel.style };
            B = { ...(await buildBossDeck(PB)), aiLevel: q.get('lb') || 'hard', aiStyle: PB.duel.style };
        } else {
            A = await buildThemeDeck(MODERN_THEMES.find(t => t.key === (q.get('a') || 'burn')));
            B = await buildThemeDeck(MODERN_THEMES.find(t => t.key === (q.get('b') || 'stompy')));
        }
        B.source = 'test';
        window.autoDecks = { A, B };
        newGame(A, B);
    } catch (e) {
        window.lastResult = { error: String(e && e.stack || e) };
    }
}

// A card picture that doesn't load tries the other files Scryfall keeps before anything else reacts to it
document.addEventListener('error', e => {
    const im = e.target; if (!im || im.tagName !== 'IMG') return;
    const m = PIC_RE.exec(im.getAttribute('src') || ''); if (!m || /^(art|art_crop|crop|border_crop)$/.test(m[1])) return;
    const tried = (im.dataset.tried || '').split(' ').concat(m[1]), next = ['grid', 'display', 'normal'].find(s => !tried.includes(s));
    im.dataset.tried = next ? tried.join(' ') : '';
    if (!next) return;
    e.stopImmediatePropagation();
    im.src = `https://cards.scryfall.io/${next}/${m[2]}.${next === 'normal' ? 'jpg' : 'webp'}${m[3] || ''}`;
}, true);

init();
