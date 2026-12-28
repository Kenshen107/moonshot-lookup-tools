// =====================================================================
// Creator Studio Section (#view-creator) inside Spellslinger Duels
// Embeds Creator_Slides.html under its own top-bar tab ("🎬 Studio")
// and lets creators push cards from their saved decks directly into slides.
// Lazy-loads the iframe only when opened (zero startup/match overhead).
// =====================================================================
'use strict';

(function initCreatorStudioSection() {
    if (typeof document === 'undefined' || !document.body) return;

    function mountUI() {
        if (document.getElementById('view-creator')) return;
        // 1. Add tab button to top navigation bar
        const tabs = document.querySelector('.app-chrome .tabs');
        if (tabs && !document.getElementById('tab-creator')) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'tab';
            btn.id = 'tab-creator';
            btn.setAttribute('role', 'tab');
            btn.setAttribute('aria-selected', 'false');
            btn.textContent = '🎬 Studio';
            btn.onclick = () => { if (typeof showView === 'function') showView('creator'); };
            tabs.appendChild(btn);
        }
        // 2. Inject dedicated #view-creator section
        const anchor = document.getElementById('view-rules') || document.querySelector('main');
        if (!anchor) return;
        const sec = document.createElement('section');
        sec.id = 'view-creator';
        sec.className = 'hidden';
        sec.setAttribute('aria-label', 'Creator Studio');
        sec.innerHTML = `
            <div class="cs-host-bar" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding:10px 14px;margin-bottom:10px;border-radius:12px;background:var(--bg-panel,#101422);border:1px solid rgba(230,190,108,0.28);">
                <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
                    <strong style="font-family:var(--font-display,'Cinzel',serif);color:var(--gold,#e6be6c);letter-spacing:0.05em;">🎬 CREATOR STUDIO</strong>
                    <select id="csDeckPick" style="padding:5px 10px;border-radius:8px;background:#0a0d17;border:1px solid rgba(255,255,255,0.15);color:var(--text,#f3f1ea);font-size:0.8rem;"></select>
                    <button type="button" class="btn small gold" id="csTechBtn" onclick="creatorDeckTech()">👑 Build Commander Deck Tech</button>
                    <button type="button" class="btn small" onclick="creatorPushDeck()">🔥 Top 5 Signature Cards</button>
                </div>
                <a class="btn small" href="Creator_Slides.html" target="_blank" rel="noopener" style="text-decoration:none;">↗ Open Full Tab</a>
            </div>
            <iframe id="creatorStudioFrame" title="Spellslinger Creator Studio" allow="fullscreen; clipboard-write" style="width:100%;height:calc(100vh - 145px);min-height:640px;border:1px solid rgba(230,190,108,0.24);border-radius:14px;background:#070910;display:block;"></iframe>`;
        if (anchor.id === 'view-rules') anchor.insertAdjacentElement('afterend', sec);
        else anchor.appendChild(sec);
    }

    function populateDeckSelect() {
        const sel = document.getElementById('csDeckPick');
        if (!sel || typeof profile === 'undefined' || !profile) return;
        const decks = (profile.decks || []).slice();
        if (!decks.length) {
            sel.innerHTML = '<option value="">No saved decks yet</option>';
            return;
        }
        sel.innerHTML = decks.map((d, i) => `<option value="${i}">${(d.name || 'Deck ' + (i + 1)).replace(/</g, '&lt;')}</option>`).join('');
    }

    // The slides page says when it is listening; a message sent before that waits here
    let ready = false, waiting = null;
    const send = msg => {
        const fr = document.getElementById('creatorStudioFrame');
        if (!ready || !fr || !fr.contentWindow) { waiting = msg; return; }
        fr.contentWindow.postMessage(msg, location.origin === 'null' ? '*' : location.origin);
    };
    window.addEventListener('message', ev => {
        const fr = document.getElementById('creatorStudioFrame');
        if (!fr || ev.source !== fr.contentWindow || !ev.data || ev.data.type !== 'spellslinger:studioReady') return;
        ready = true;
        if (waiting) { const m = waiting; waiting = null; send(m); }
    });
    const pickedDeck = () => {
        const sel = document.getElementById('csDeckPick');
        return (sel && sel.value !== '' && typeof profile !== 'undefined' && profile && (profile.decks || [])[Number(sel.value)]) || null;
    };
    let building = false;
    // The whole deck tech (04m-deck-tech.js), or only its signature cards
    async function sendDeck(cardsOnly) {
        const d = pickedDeck();
        if (!d) { toast('Pick a deck first.'); return; }
        if (!d.commander) { toast('Pick a Commander deck: this deck has no commander.'); return; }
        if (building) return;
        building = true;
        const b = document.getElementById('csTechBtn'), was = b && b.textContent;
        if (b) { b.disabled = true; b.textContent = 'Reading the deck…'; }
        try {
            const r = await deckTechBuild(d);
            if (cardsOnly) { r.slides = r.slides.filter(s => s.kind === 'card'); r.title = `${d.name}: Top ${r.slides.length} Signature Cards`; }
            send({ type: 'spellslinger:loadTech', ...r });
            if (!r.edh) toast('EDHREC could not be reached: the cards are ranked by the deck\'s own themes.');
        } catch (e) { toast(`Could not read that deck: ${e.message}`); }
        finally { building = false; if (b) { b.disabled = false; b.textContent = was; } }
    }
    window.creatorDeckTech = () => sendDeck(false);
    window.creatorPushDeck = () => sendDeck(true);

    // Register 'creator' in VIEWS and hook showView cleanly
    if (typeof VIEWS !== 'undefined' && Array.isArray(VIEWS) && !VIEWS.includes('creator')) {
        VIEWS.push('creator');
    }
    if (typeof window.modeAllows === 'function') {
        const _ma = window.modeAllows;
        window.modeAllows = function (v) { if (v === 'creator') return true; return _ma.apply(this, arguments); };
    }
    if (typeof window.showView === 'function') {
        const _sv = window.showView;
        window.showView = function (v) {
            mountUI();
            const r = _sv.apply(this, arguments);
            if (v === 'creator') {
                populateDeckSelect();
                const fr = document.getElementById('creatorStudioFrame');
                if (fr && !fr.getAttribute('src')) {
                    fr.setAttribute('src', 'Creator_Slides.html' + (typeof SPV === 'string' ? SPV : ''));
                }
            }
            return r;
        };
    }
    // Add Creator Studio link to mobile More menu too
    if (typeof window.moreSheet === 'function') {
        const _ms = window.moreSheet;
        window.moreSheet = function () {
            const r = _ms.apply(this, arguments);
            try {
                const list = document.querySelector('#sheetHost .menu-list');
                if (list && !list.querySelector('.cs-menu-entry')) {
                    list.insertAdjacentHTML('beforeend', '<button class="btn cs-menu-entry" onclick="closeSheet(); showView(\'creator\')">🎬 Creator Studio</button>');
                }
            } catch (e) {}
            return r;
        };
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountUI);
    else mountUI();
})();
