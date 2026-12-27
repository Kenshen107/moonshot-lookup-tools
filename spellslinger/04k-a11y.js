// Accessibility settings (2026-12-25, owner: "colorblind settings ... add text size too").
// Saved per device in the game data ('a11y') and mirrored in localStorage
// ('spA11y') so the small script in <head> sets them before the first paint.
//  - Color vision: default, red-green (protanopia / deuteranopia) or
//    blue-yellow (tritanopia). Each swaps the mana colors for a set checked with
//    a color-vision simulation (Machado 2009 matrices, OKLab distance): every
//    pair of mana colors at least 17.9 apart for the chosen kind, and at least
//    3:1 against the table. The colors sit in html[data-cvd] blocks in
//    styles.css, after the Looks, so every Look gets them.
//  - Letters and shapes: W/U/B/R/G letters in mana dots and cost symbols, a
//    badge on attacking, blocking, choosable and picked permanents, and a
//    different line pattern for each kind of arrow, so color is never the only
//    signal. On by default with either color-vision setting.
//  - Text size: normal, large (112.5%) or larger (125%), html[data-textsize]. On a phone
//    the game table steps down to 106.25% while a game is open (the land row ran off the board).
const A11Y_CVD = [
    ['', 'Default colors'],
    ['rg', 'Red-green (protanopia, deuteranopia)'],
    ['by', 'Blue-yellow (tritanopia)']
];
const A11Y_TEXT = [['', 'Normal'], ['large', 'Large'], ['larger', 'Larger']];
let a11y = { cvd: '', shapes: false, text: '' };
function a11yApply() {
    if (typeof document === 'undefined' || !document.documentElement) return; // the server's headless engine loads this file too
    const h = document.documentElement;
    const set = (k, v) => v ? h.setAttribute(k, v) : h.removeAttribute(k);
    set('data-cvd', a11y.cvd);
    set('data-shapes', a11y.shapes ? 'on' : '');
    set('data-textsize', a11y.text);
    try { localStorage.setItem('spA11y', JSON.stringify(a11y)); } catch (e) {}
}
function a11ySet(key, val) {
    if (key === 'cvd') {
        // Turning a color-vision setting on also turns on letters and shapes; the
        // player can turn them off again afterwards.
        if (val && !a11y.cvd) a11y.shapes = true;
    }
    a11y[key] = val;
    store.set('a11y', a11y);
    a11yApply();
    if (typeof G !== 'undefined' && G && !G.over && typeof renderGame === 'function' && $('game') && !$('game').classList.contains('hidden')) { try { renderGame(); } catch (e) {} }
    if ($('a11yBox')) $('a11yBox').innerHTML = a11yBoxHTML();
}
function a11yBoxHTML() {
    const radio = (name, list, cur) => list.map(([v, label]) => `<label class="a11y-opt"><input type="radio" name="${name}" value="${v}"${cur === v ? ' checked' : ''} onchange="a11ySet('${name}', this.value)"> ${esc(label)}</label>`).join('');
    const dots = ['W', 'U', 'B', 'R', 'G'].map(c => `<span class="pip ${c}" title="${esc(COLOR_NAMES[c])}"></span>`).join(' ');
    return `<h3>Color vision</h3><div class="a11y-group">${radio('cvd', A11Y_CVD, a11y.cvd)}</div>
        <p class="note">Mana colors: ${dots}</p>
        <label class="a11y-opt"><input type="checkbox"${a11y.shapes ? ' checked' : ''} onchange="a11ySet('shapes', this.checked)"> Show letters and shapes: letters in mana symbols, a ⚔ / 🛡 / 🎯 badge on attacking, blocking and choosable cards, and a different line for each kind of arrow</label>
        <h3>Text size</h3><div class="a11y-group">${radio('text', A11Y_TEXT, a11y.text)}</div>
        <p class="note">On a phone the game table only grows a little, so the board still fits. Saved on this device only.</p>`;
}
function a11yPanel() {
    showModal(`<div class="a11y-panel"><h2>♿ Accessibility</h2><div id="a11yBox">${a11yBoxHTML()}</div>
        <div class="row" style="justify-content:center; margin-top:12px;"><button class="btn primary" onclick="closeModal()">Done</button></div></div>`);
}
(function initA11y() {
    if (typeof document === 'undefined') return;
    const saved = store.get('a11y', null);
    if (saved && typeof saved === 'object') a11y = {
        cvd: A11Y_CVD.some(([v]) => v === saved.cvd) ? saved.cvd : '',
        shapes: !!saved.shapes,
        text: A11Y_TEXT.some(([v]) => v === saved.text) ? saved.text : ''
    };
    a11yApply();
})();
