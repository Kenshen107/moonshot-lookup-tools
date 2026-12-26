// =====================================================================
// Quiet the page under the table (2026-12-20, owner: "figure out what is causing lag for the desktop version after the graphic update").
// Measured with the real game: a match started from the lobby left the Home page's 1382 x 794 hero video playing, its mote canvas
// redrawing 40 times a second and its pips bobbing, all under a table that covers them. While #game is showing:
//   - body gets the class `table-open` (CSS in styles.css hides the lobby stage and pauses animations in the tabs underneath);
//   - every video in the page is paused, and put back to playing (if it autoplays) when the table closes;
//   - the lobby mote canvas stops drawing (08e-arena-flair.js checks the class).
// Nothing about how the table looks or plays changes.
// =====================================================================
'use strict';

(function initTablePerf() {
    const OPEN = 'table-open';
    const isOpen = () => document.body.classList.contains(OPEN);
    function videos() { return document.querySelectorAll('video'); }
    function sync() {
        const g = document.getElementById('game');
        const open = !!g && !g.classList.contains('hidden');
        if (open === isOpen()) return;
        document.body.classList.toggle(OPEN, open);
        if (!open && typeof window.__wakeLobbyMotes === 'function') window.__wakeLobbyMotes(); // the lobby's drifting motes stop while the table is up
        videos().forEach(v => {
            try {
                if (open) v.pause();
                else if (v.autoplay) { const p = v.play(); if (p && p.catch) p.catch(() => {}); }
            } catch (e) { /* a video that can't be paused is left alone */ }
        });
    }
    // a video that starts itself while the table is open (a new lobby scene loading, for example) is stopped again
    document.addEventListener('play', e => {
        if (isOpen() && e.target && e.target.tagName === 'VIDEO') { try { e.target.pause(); } catch (err) { /* ignore */ } }
    }, true);
    const g = document.getElementById('game');
    if (g && typeof MutationObserver === 'function') new MutationObserver(sync).observe(g, { attributes: true, attributeFilter: ['class'] });
    sync();
})();
