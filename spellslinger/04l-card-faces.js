// Spellslinger Duels - cards with two halves in the deck builder (2026-12-28, owner: "we aren't adding mdfcs to land counts ... adventure and omen spells ...
// two spells in one ... you can't flip cards like you can in moxfield"). Two jobs:
//   1. Counting. A modal double-faced card with a land on the back is a spell AND a land drop (rule 712.11), so it counts in both places. Adventures, Omens, split
//      cards, prepared creatures and spell//spell double-faced cards hold a second spell, shown beside the card count and never added to it (still one card).
//   2. Flipping. ↻ on the preview, the pictures, the browse grid and the card sheet turns a card over (F flips the card under the pointer). Cards whose other half is
//      on the same picture turn it instead: split cards sideways, Kamigawa flip cards upside down.
const cfIsLand = f => !!f && /\bLand\b/.test(f.type || '');
// A land you may play from the back of a card whose front is a spell (Malakir Rebirth). Transforming lands (Growing Rites) can't be played as one, so they don't count.
const cfLandBack = c => !!c && !!c.back && c.layout === 'modal_dfc' && !cfIsLand(c) && cfIsLand(c.back);
const CF_SECOND = { adventure: 'Adventure', split: 'Split', prepare: 'Prepared', modal_dfc: 'Back face' };
// The second spell on a card, or null: { face, label, cmc, kind }
function cfSecondSpell(c) {
    if (!c || !c.back || !CF_SECOND[c.layout] || cfIsLand(c.back) || !c.back.cost) return null;
    const t = c.back.type || '';
    const label = c.layout === 'adventure' && /\bOmen\b/.test(t) ? 'Omen' : c.layout === 'split' && /\bRoom\b/.test(t) ? 'Room' : CF_SECOND[c.layout];
    const kind = ['creature', 'instant', 'sorcery', 'artifact', 'enchantment', 'planeswalker', 'battle'].find(k => new RegExp(`\\b${k}\\b`, 'i').test(t)) || 'other';
    return { face: c.back, label, cmc: manaValueOf(c.back.cost), kind };
}
// Lands in a list of { c, n }: real lands, spells with a land on the back, and both together
function cfLandCount(all) {
    let lands = 0, mdfc = 0;
    all.forEach(({ c, n }) => { if (rulesFor(c).kind === 'land') lands += n; else if (cfLandBack(c)) mdfc += n; });
    return { lands, mdfc, total: lands + mdfc };
}
const cfPlaysAsLand = c => rulesFor(c).kind === 'land' || cfLandBack(c);
// Colors the back of a land card makes (Pathways make a different color on each side)
function cfBackLandColors(c) {
    if (!c || !c.back || c.layout !== 'modal_dfc' || !cfIsLand(c.back)) return [];
    const m = rulesFor(c.back).mana;
    return (m && m.colors) || [];
}
// "+3 MDFC" / "+2 Adventure" beside a type's card count
function cfTypeExtra(all, kind) {
    if (kind === 'land') { const { mdfc } = cfLandCount(all); return mdfc ? { n: mdfc, text: `+${mdfc} MDFC`, title: `${mdfc} spell${mdfc === 1 ? '' : 's'} with a land on the back, listed with the spells and counted as lands too` } : null; }
    const by = {};
    let n = 0;
    all.forEach(e => { const s = cfSecondSpell(e.c); if (s && s.kind === kind) { by[s.label] = (by[s.label] || 0) + e.n; n += e.n; } });
    return n ? { n, text: `+${n}`, title: `${n} more on the second half of another card: ${Object.entries(by).map(([k, v]) => `${v} ${k}`).join(', ')}` } : null;
}

// ---- Flipping ----
const CF_FLIPPED = new Set();
const cfBase = id => String(id || '').replace(/-b$/, '');
// 'turn' = a second picture; 'side' = read sideways; 'down' = read upside down; '' = nothing to flip
function cfFlipKind(c) {
    if (!c || !c.back) return '';
    if (c.back.img && c.img && c.back.img !== c.img) return 'turn';
    return c.layout === 'flip' ? 'down' : c.layout === 'split' ? 'side' : '';
}
const cfOn = c => !!c && CF_FLIPPED.has(cfBase(c.id)) && !!cfFlipKind(c);
const cfImg = c => (cfOn(c) && cfFlipKind(c) === 'turn' ? c.back.img : c.img || c.imgS);
// Attributes for an <img> that follows the card's flip: src, data-cf and the turn class
function cfImgAttrs(c, cls = '') {
    const k = cfFlipKind(c), on = cfOn(c);
    const names = [cls, on && k !== 'turn' ? `cf-${k}` : ''].filter(Boolean).join(' ');
    return `src="${esc(cfImg(c) || '')}"${k ? ` data-cf="${esc(cfBase(c.id))}"` : ''}${names ? ` class="${names}"` : ''}`;
}
function cfFlipBtn(c, cls = '') {
    if (!cfFlipKind(c)) return '';
    return `<button type="button" class="cf-btn ${cls}" data-cf-btn="${esc(cfBase(c.id))}" aria-pressed="${cfOn(c)}" aria-label="Flip ${esc(c.fullName)}" title="Flip this card (F)" onclick="event.stopPropagation(); cfFlip('${esc(cfBase(c.id))}')">↻</button>`;
}
function cfFlip(id) {
    id = cfBase(id);
    const c = CARDS.get(id), k = cfFlipKind(c);
    if (!k) return false;
    if (CF_FLIPPED.has(id)) CF_FLIPPED.delete(id); else CF_FLIPPED.add(id);
    const on = cfOn(c), still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.querySelectorAll('[data-cf-btn]').forEach(b => { if (b.dataset.cfBtn === id) b.setAttribute('aria-pressed', String(on)); });
    document.querySelectorAll('img[data-cf]').forEach(im => {
        if (im.dataset.cf !== id) return;
        if (k !== 'turn') { im.classList.toggle(`cf-${k}`, on); return; }
        if (still || !im.animate) { im.src = cfImg(c); return; }
        // Turn edge-on, change the picture (whichever side is wanted by then), turn back
        im.animate([{ transform: 'perspective(900px) rotateY(0deg)' }, { transform: 'perspective(900px) rotateY(90deg)' }], { duration: 130, easing: 'ease-in' }).onfinish = () => {
            im.src = cfImg(c);
            im.animate([{ transform: 'perspective(900px) rotateY(-90deg)' }, { transform: 'perspective(900px) rotateY(0deg)' }], { duration: 170, easing: 'ease-out' });
        };
    });
    document.querySelectorAll('[data-cf-name]').forEach(el => { if (el.dataset.cfName === id) el.textContent = on && k === 'turn' ? c.back.name : c.fullName; });
    return true;
}
// ---- Click the picture to flip (2026-12-29, owner: "if we click on the card it shows the card behind ... switch back and forth") ----
// Only cards with a second picture. Clicking used to zoom, so these get their own zoom button.
const cfZoomBtn = () => '<button type="button" class="cf-btn cf-zoom" aria-label="Zoom the card" title="Zoom the card" onclick="event.stopPropagation(); this.parentNode.querySelector(\'img\').classList.toggle(\'zoomed\')">🔍</button>';
const cfStill = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
// Turn an <img> edge-on, change what it shows, turn it back
function cfSwing(im, change) {
    if (cfStill() || !im.animate) { change(); return; }
    // (a zoomed picture is scaled or moved by its class, so it changes without the swing)
    if (im.classList.contains('zoomed')) { change(); return; }
    im.animate([{ transform: 'perspective(900px) rotateY(0deg)' }, { transform: 'perspective(900px) rotateY(90deg)' }], { duration: 130, easing: 'ease-in' }).onfinish = () => {
        change();
        im.animate([{ transform: 'perspective(900px) rotateY(-90deg)' }, { transform: 'perspective(900px) rotateY(0deg)' }], { duration: 170, easing: 'ease-out' });
    };
}
// The in-game popup: the face showing now and the other one, kept on the picture itself so it never changes the card in play
function cfSheetArt(src, other, name) {
    return `<button type="button" class="cf-btn" aria-label="Flip card" title="Flip this card (F)" onclick="event.stopPropagation(); cfTurn(this.parentNode.querySelector('img'))">↻</button>${cfZoomBtn()}<img src="${esc(src)}" data-other="${esc(other)}" alt="${esc(name)}" onclick="cfTurn(this)" title="Click to see the other side">`;
}
function cfTurn(im) {
    if (!im || !im.dataset.other) return false;
    const next = im.dataset.other;
    im.dataset.other = im.getAttribute('src');
    cfSwing(im, () => { im.src = next; });
    return true;
}
// The other face of a card in a game, or null. A face-down card shows neither of the real faces, so it gives nothing away.
function cfOtherFace(o) {
    const f = o && o.front, b = f && f.back;
    if (!b || !o.card || !o.card.img) return null;
    const other = o.card.id === f.id ? b : o.card.id === b.id ? f : null;
    return other && other.img && other.img !== o.card.img ? other : null;
}

// Both halves of a two-part card as text (the card sheet and the builder's preview)
function cfOtherHalfHTML(c) {
    if (!c || !c.back) return '';
    const s = cfSecondSpell(c), label = cfLandBack(c) ? 'Land on the back' : s ? s.label : 'Other side';
    return `<div class="cf-half"><div class="cs-head"><h4>${esc(c.back.name)} <span class="note">${esc(label)}</span></h4>${c.back.cost ? `<span class="cs-cost">${costHTML(c.back.cost)}</span>` : ''}</div>${cardTextHTML(c.back)}</div>`;
}
if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('keydown', e => {
    if (!e.key || e.key.toLowerCase() !== 'f' || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable) return;
    const turned = document.querySelector('#sheetHost img[data-other]');
    if (turned) { e.preventDefault(); cfTurn(turned); return; }
    const sheet = document.querySelector('#sheetHost img[data-cf]');
    if (sheet) { e.preventDefault(); cfFlip(sheet.dataset.cf); return; }
    const b = $('builder');
    if (typeof editing === 'undefined' || !editing || !b || !b.offsetParent || !$('playtest').classList.contains('hidden')) return;
    const shown = document.querySelector('#mxPreview img[data-cf]'), id = BXS.hover || (shown && shown.dataset.cf);
    if (id && cfFlip(id)) e.preventDefault();
});
