// =====================================================================
// Spellslinger Duels - core: helpers, storage, card data
// =====================================================================
const SF = 'https://api.scryfall.com';
const MTGJSON = 'https://mtgjson.com/api/v5';
const EDH = 'https://json.edhrec.com/pages';
const COLORS = ['W', 'U', 'B', 'R', 'G'];
const COLOR_NAMES = { W: 'white', U: 'blue', B: 'black', R: 'red', G: 'green', C: 'colorless' };
const BASIC_FOR = { W: 'Plains', U: 'Island', B: 'Swamp', R: 'Mountain', G: 'Forest' };
// Sandbox packs are free (2026-12-28); coins are earned by playing and spent on cosmetics
const REWARDS = { win: 150, winCommander: 200, loss: 40 };
const START_COINS = 500;

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const sleep = ms => new Promise(r => {
    if (typeof window !== 'undefined' && window.__LIVE_FAST) { r(); return; } // a stored game being replayed (16f-replay.js): no waiting
    const sp = ms > 0 && typeof window !== 'undefined' && window._gameSpeed > 1 && !(typeof AUTOPLAY !== 'undefined' && AUTOPLAY) && !window.__TEST && !window.__LAB && typeof G !== 'undefined' && G ? window._gameSpeed : 1;
    setTimeout(r, sp > 1 ? Math.max(40, Math.round(ms / sp)) : ms);
});
// Game randomness (2026-12-09, live play): every random choice the rules make goes through grand(). A live game installs a seeded generator
// (GAME_RNG) so two browsers that get the same seed and the same decisions play out the same game. Pictures and effects keep Math.random.
let GAME_RNG = null;
const grand = () => (GAME_RNG ? GAME_RNG() : Math.random());
const rand = n => Math.floor(grand() * n);
// Takes x out of the list (an empty list back if it isn't there; splice(-1) would
// remove the last item instead - audit, 2026-10-06)
function pull(a, x) {
    const i = a.indexOf(x);
    if (i < 0) return [];
    const r = a.splice(i, 1);
    if (typeof G !== 'undefined' && G && G.players) { const P = G.players.find(p => p.gy === a); if (P) gyLeft(P, x); } // a card left a graveyard (Lorehold)
    return r;
}
function gyLeft(P, x) { P.gyLeftTurn = G.turn; (P.gyLeftNow = P.gyLeftNow || []).push(x); (G.gyLeaveP = G.gyLeaveP || new Set()).add(P.i); }
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function todayISO() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }

let toastTimer = null;
function toast(msg) {
    if (typeof window !== 'undefined' && window.__LIVE_FAST) return;
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}

// ---- Saved data: `store` lives in 00-storage.js (IndexedDB, loaded into memory before this file runs) ----
// Single local player profile (duels:profile:<name>); cloud saves handle multi-device play.
const DEFAULT_ACCOUNTS = ['Player'];
let accounts = store.get('accounts', null);
if (!accounts) {
    accounts = { list: DEFAULT_ACCOUNTS.slice(), current: 'Player' };
    const old = store.get('profile', null);
    if (old) { store.set('profile:Player', old); store.remove('profile'); }
    store.set('accounts', accounts);
} else {
    // Clean up legacy preset names ('Dustyn', 'Ovid') if they aren't the active profile
    const pruned = (accounts.list || []).filter(n => n === accounts.current || (n !== 'Dustyn' && n !== 'Ovid'));
    if (!pruned.length) pruned.push(accounts.current || 'Player');
    if (pruned.length !== (accounts.list || []).length) {
        accounts.list = pruned;
        store.set('accounts', accounts);
    }
}
let profile = store.get('profile:' + accounts.current, null);
// The card cache shares browser storage with every player's profile (with IndexedDB the limit is far larger than
// localStorage's 5MB, but the same handling stays for browsers that fall back to localStorage). If a
// save doesn't fit, the cache is cut to the cards this player uses and the
// save is tried again; if it still fails, the player is told (audit, 2026-10-06).
function saveProfile() {
    if (!store.set('profile:' + accounts.current, profile)) {
        trimCardCache();
        if (!store.set('profile:' + accounts.current, profile)) toast('⚠ Browser storage is full: your progress couldn\'t be saved.');
    }
    renderCoins();
}
function trimCardCache() {
    const keep = new Set(Object.keys(profile.collection));
    profile.decks.forEach(d => { Object.keys(d.cards).forEach(id => keep.add(id)); if (d.commander) keep.add(d.commander); if (d.commander2) keep.add(d.commander2); });
    try { Object.values(BASIC_IDS).forEach(id => keep.add(id)); } catch (e) { /* not loaded yet */ }
    store.remove('cards');
    store.set('cards', Object.fromEntries([...CARDS].filter(([id]) => keep.has(id) && !id.includes('~'))));
}
// Redraws that happen often (the game table, the shop floor): only touch the page when the HTML really changed.
// Keeps hover, scroll, a half-typed price and an open <details> as they were, and skips the layout work.
// Use it only for containers that nothing else writes to (it remembers the last HTML it set).
function setHTML(el, html) {
    if (!el || el._html === html) return false;
    el.innerHTML = html;
    el._html = html;
    return true;
}
const DISCORD_URL = 'https://discord.gg/cQdamztpV3';
const PATREON_URL = 'https://www.patreon.com/Spellslinger_Duels';
// Phones: one sheet for the rest of the tabs, one for the player and test buttons
const isPhone = () => window.matchMedia('(max-width: 600px)').matches;
function menuSheet(title, inner) { $('sheetHost').innerHTML = `<div class="sheet-bg" onclick="if (event.target === this) closeSheet()"><div class="sheet one" role="dialog" aria-label="${esc(title)}"><div><h3>${esc(title)}</h3>${inner}<div class="actions"><button class="btn" onclick="closeSheet()">Close</button></div></div></div></div>`; }
function moreSheet() { menuSheet('More', `<div class="menu-list"><button class="btn" onclick="closeSheet(); lookPanel()">🎨 Locker (looks, sleeves, companions)</button><button class="btn" onclick="if(typeof toggleSfx==='function') toggleSfx(); moreSheet()">${store.get('sfxOn','1') !== '0' ? '🔊 Sound effects: ON' : '🔇 Sound effects: OFF'}</button>${MORE_VIEWS.filter(([k]) => modeAllows(k)).map(([k, label]) => `<button class="btn${$(`view-${k}`).classList.contains('hidden') ? '' : ' primary'}" onclick="showView('${k}')">${label}</button>`).join('')}<button class="btn" onclick="closeSheet(); theaterPanel()">🎬 Bot Theater (watch bots play)</button><button class="btn" onclick="closeSheet(); tutorialPanel()">🎓 Learn to play</button><button class="btn" onclick="closeSheet(); a11yPanel()">♿ Accessibility (colors, text size)</button><button class="btn" onclick="closeSheet(); aboutPanel()">ℹ️ About</button><button class="btn" onclick="closeSheet(); recordsPanel()">📋 Game records</button><button class="btn" onclick="closeSheet(); window.open(DISCORD_URL, '_blank', 'noopener')">💬 Join our Discord</button><button class="btn" onclick="closeSheet(); window.open(PATREON_URL, '_blank', 'noopener')">❤️ Support on Patreon</button></div>`); }
function desktopMenuSheet() {
    const m = modeKey();
    menuSheet('Menu', `<div class="menu-list">
        <button class="btn" onclick="closeSheet(); lookPanel()">🎨 Locker (looks, sleeves, playmats &amp; pets)</button>
        ${modeAllows('rules') ? '<button class="btn" onclick="closeSheet(); showView(\'rules\')">📖 Comprehensive Rules</button>' : ''}
        <button class="btn" onclick="closeSheet(); tutorialPanel()">🎓 Learn to play</button>
        <button class="btn" onclick="closeSheet(); a11yPanel()">♿ Accessibility (colors, text size)</button>
        <button class="btn" onclick="closeSheet(); livePanel()">🌐 Play online</button>
        <button class="btn" onclick="closeSheet(); theaterPanel()">🎬 Bot Theater (watch bots play)</button>
        <button class="btn" onclick="closeSheet(); replayPanel()">🎞️ Replay a game</button>
        <button class="btn" onclick="closeSheet(); recordsPanel()">📋 Game records</button>
        <button class="btn" onclick="closeSheet(); aboutPanel()">ℹ️ About Spellslinger Duels</button>
        <button class="btn" onclick="closeSheet(); window.open(DISCORD_URL, '_blank', 'noopener')">💬 Join our Discord</button>
        <button class="btn" onclick="closeSheet(); window.open(PATREON_URL, '_blank', 'noopener')">❤️ Support on Patreon</button>
        <hr style="border:0; border-top:1px solid var(--border-subtle); margin:4px 0;">
        ${m !== 'sandbox' ? '<button class="btn" onclick="closeSheet(); addMoneyPanel()">＋ Add money (test build)</button>' : ''}
        ${m === 'sandbox' ? '<button class="btn danger" onclick="closeSheet(); restartPlayer()">↺ Start over (test build)</button>' : ''}
    </div>`);
}
function accountSheet() {
    menuSheet('Player', `<div class="menu-list"><button class="btn" onclick="closeSheet(); lookPanel()">🎨 Locker (looks, sleeves, companions)</button><button class="btn primary" onclick="closeSheet(); setMode('sandbox')">🧪 Sandbox</button><button class="btn primary" onclick="closeSheet(); setMode('shop')">🏪 Shop Simulator</button>${modeKey() !== 'sandbox' ? `<button class="btn" onclick="closeSheet(); addMoneyPanel()">＋ Add money (test build)</button>` : ''}${modeKey() === 'sandbox' ? `<button class="btn" onclick="closeSheet(); addTestCoins()">＋🪙 Add coins (test build)</button><button class="btn" onclick="closeSheet(); restartPlayer()">↺ Start over (test build)</button>` : ''}</div>`);
}
function renderAccounts() {
    const label = (typeof cloudLink === 'function' && cloudLink() && cloudLink().name) || accounts.current || 'Player';
    if ($('acctName')) $('acctName').textContent = label;
    if ($('acctDeskName')) $('acctDeskName').textContent = label;
    if ($('acctSel')) {
        $('acctSel').innerHTML = accounts.list.map(n => `<option value="${esc(n)}"${n === accounts.current ? ' selected' : ''}>${esc(n)}</option>`).join('');
    }
}
function pickAccount(name) {
    if (name === '__add') {
        const n = (prompt('New player name:') || '').trim().slice(0, 24);
        if (!n) { renderAccounts(); return; }
        if (!accounts.list.includes(n)) accounts.list.push(n);
        name = n;
    }
    if (editing && !confirm('Switch players? Unsaved changes to the deck you are building will be lost.')) { renderAccounts(); return; }
    editing = null;
    pauseShop(); SHOP.queue = []; SHOP.log = [];
    accounts.current = name;
    store.set('accounts', accounts);
    profile = store.get('profile:' + name, null);
    ensureProfile();
    renderAccounts();
    const v = VIEWS.find(k => !$(`view-${k}`).classList.contains('hidden')) || 'home';
    showView(v);
    toast(`Playing as ${name}.`);
    if (needsOnboarding()) preconPicker(true);
}
// Test build: wipe the current player back to a brand-new profile.
function restartPlayer() {
    if (!confirm(`Start ${accounts.current} over? This deletes their coins, cards, decks and win/loss record (other players aren't touched).`)) return;
    editing = null;
    pauseShop(); SHOP.queue = []; SHOP.log = [];
    profile = null;
    ensureProfile();
    const v = VIEWS.find(k => !$(`view-${k}`).classList.contains('hidden')) || 'home';
    showView(v);
    toast(`${accounts.current} starts fresh: 🪙 ${START_COINS} coins.`);
    preconPicker(true);
}
// Test build (2026-11-28, owner: "a way for me to add money to the campaign and shop"): add shop cash in Shop Simulator (coins were taken out 2026-12-28: they are only earned).
// Campaign and Shop share one bucket (04b-modes.js), so coins and cash added in either show in both; Aether is Ascent's.
const ADD_MONEY = [
    { k: 'usd', icon: '💵', name: 'Shop cash', note: 'Spent at the Distributor and on imported decks', quick: [100, 1000, 10000], money: true }
];
function addMoneyNow(k, raw) {
    const n = Math.round(Number(String(raw ?? '').replace(/[$, ]/g, '')) * 100) / 100;
    if (!(n > 0)) { toast('Type an amount above 0.'); return; }
    const amt = Math.min(n, 1e8), d = ADD_MONEY.find(x => x.k === k);
    if (!d) return;
    if (k === 'usd') profile.usd = Math.round(((profile.usd || 0) + amt) * 100) / 100;
    saveProfile(); renderCoins();
    const shown = k === 'usd' ? `$${amt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : Math.floor(amt).toLocaleString();
    toast(`${d.icon} +${shown} ${k === 'usd' ? 'shop cash' : d.name.toLowerCase()} for ${accounts.current}.`);
    try { const v = VIEWS.find(x => !$(`view-${x}`).classList.contains('hidden')); if (v && v !== 'home') showView(v); else if (v === 'home') renderHome(); } catch (e) { /* the view redraws on its own */ }
    addMoneyPanel();
}
function addMoneyPanel() {
    const have = { usd: `$${(profile.usd || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` };
    const html = `<div class="add-money"><h2>＋ Add money <small class="muted">(test build)</small></h2>
        <p class="note">Free in-game money for ${esc(accounts.current)}, for trying things out. Nothing here is real money.</p>
        ${ADD_MONEY.map(d => `<div class="am-row"><div class="am-head"><strong>${d.icon} ${d.name}</strong><span class="am-have">You have ${have[d.k]}</span></div>
            <small class="muted">${d.note}</small>
            <div class="am-ctl">${d.quick.map(q => `<button type="button" class="btn small" onclick="addMoneyNow('${d.k}', ${q})">+${d.money ? '$' : ''}${q.toLocaleString()}</button>`).join('')}
            <input type="text" inputmode="decimal" id="am-${d.k}" placeholder="Other amount" aria-label="Other amount of ${d.name}" onkeydown="if(event.key==='Enter')addMoneyNow('${d.k}', this.value)">
            <button type="button" class="btn small primary" onclick="addMoneyNow('${d.k}', document.getElementById('am-${d.k}').value)">Add</button></div></div>`).join('')}
        <div class="row" style="justify-content:center; margin-top:12px;"><button class="btn primary" onclick="closeModal()">Done</button></div></div>`;
    const open = document.querySelector('#modalHost .add-money');
    if (open) open.outerHTML = html; else showModal(html);
}
// Phones show big amounts short (12.5k, $1.2k) so the header stays one row
const shortNum = n => n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M` : n >= 1e4 ? `${(n / 1e3).toFixed(n >= 1e5 ? 0 : 1)}k` : Math.round(n).toLocaleString();
function renderCoins() {
    applyModeUI();
    const coins = profile ? profile.coins : 0, usdAmt = profile ? profile.usd || 0 : 0;
    const phone = isPhone();
    const c = phone ? shortNum(coins) : coins.toLocaleString();
    if ($('coinCount').textContent !== c) $('coinCount').textContent = c;
    // Shop cash next to the coins (2026-10-07, owner's request)
    const full = `$${usdAmt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const cash = phone && usdAmt >= 1000 ? `$${usdAmt >= 1e4 ? shortNum(usdAmt) : `${(usdAmt / 1e3).toFixed(1)}k`}` : phone ? `$${Math.round(usdAmt)}` : full;
    if ($('aetherCount') && profile && profile.ascent) { const a = profile.ascent.aether.toLocaleString(); if ($('aetherCount').textContent !== a) $('aetherCount').textContent = a; }
    if ($('cashCount') && $('cashCount').textContent !== cash) { $('cashCount').textContent = cash; $('cashPill').setAttribute('aria-label', `Shop cash ${full}. Open the Shop`); }
}
// Cash changes in many places (sales, rent, grading...): keep the pill current
setInterval(() => { try { if (profile) renderCoins(); } catch (e) { /* not ready yet */ } }, 1000);

// ---- Scryfall: requests spaced out, as Scryfall asks (50-100ms apart) ----
let sfQueue = Promise.resolve();
function sfFetch(url, opts) {
    const p = sfQueue.then(async () => {
        for (let attempt = 0; attempt < 4; attempt++) {
            let res;
            // A rate-limited reply can arrive without CORS headers, which the
            // browser reports as a network error: wait and try again either way.
            try { res = await fetch(url, opts); } catch (e) { if (attempt === 3) throw e; await sleep(1500 * (attempt + 1)); continue; }
            if (res.status === 429) { await sleep(1500 * (attempt + 1)); continue; }
            return res;
        }
        throw new Error('Scryfall is busy - try again in a minute');
    });
    sfQueue = p.then(() => sleep(110), () => sleep(110));
    return p;
}
async function sfJSON(url, opts) {
    const res = await sfFetch(url, opts);
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Scryfall error ${res.status}`);
    return res.json();
}

// ---- Card cache: only the fields the game needs, saved between visits ----
// Scryfall's older card pictures (small, large, art_crop, border_crop JPEGs) stop on 2027-01-01; "normal" lives on under another name
// (scryfall.com/blog/new-webp-images-jpeg-deprecations-237). Old addresses, saved ones too, are rewritten to the files that stay.
const PIC_RE = /^https:\/\/cards\.scryfall\.io\/([a-z_]+)\/((?:front|back)\/[^?.]+)\.(?:jpg|png|webp)(\?.*)?$/;
const PIC_NEW = { small: 'thumb', normal: 'grid', large: 'display', png: 'display', art_crop: 'art', border_crop: 'crop' };
function newPic(u) { const m = PIC_RE.exec(u || ''); return m && PIC_NEW[m[1]] ? `https://cards.scryfall.io/${PIC_NEW[m[1]]}/${m[2]}.webp${m[3] || ''}` : u || null; }
function picUri(uris, size) { return uris ? newPic(uris[PIC_NEW[size]] || uris[size] || uris.jpeg) : null; } // size by its old name
const CARDS = new Map(Object.entries(store.get('cards', {})));
CARDS.forEach(c => [c, c && c.back].forEach(f => { if (f) { f.img = newPic(f.img); f.imgS = newPic(f.imgS); } }));
let cardsDirty = false;
function persistCards() {
    if (!cardsDirty) return;
    cardsDirty = false;
    const obj = Object.fromEntries([...CARDS].filter(([id]) => !id.includes('~'))); // upgraded copies (Ascent) are rebuilt, never saved
    // Browser storage full: keep the cards the collection and decks use
    if (!store.set('cards', obj)) trimCardCache();
}

// The mana value of one face's cost ("{2}{R}" -> 3)
function manaValueOf(cost) { return (String(cost || '').match(/\{[^}]+\}/g) || []).reduce((a, t) => { const s = t.slice(1, -1); return a + (/^\d+$/.test(s) ? Number(s) : s === 'X' ? 0 : 1); }, 0); }
function slimCard(c) {
    const face = c.card_faces && !c.oracle_text ? c.card_faces[0] : c;
    const front = slimFace(c, face, 0);
    // Two-faced and two-part cards keep their other half: transform and
    // modal double-faced cards, adventures, split cards (712, 715, 709)
    if (c.card_faces && c.card_faces.length > 1 && !c.oracle_text) front.back = slimFace(c, c.card_faces[1], 1);
    return front;
}
function slimFace(c, face, n) {
    const img = (n && face.image_uris) || c.image_uris || (c.card_faces && c.card_faces[0].image_uris) || {};
    const L = c.legalities || {};
    return {
        id: n ? `${c.id}-b` : c.id, name: face.name || c.name, fullName: c.name, cost: face.mana_cost || (n ? '' : c.mana_cost) || '',
        cmc: ['split', 'adventure', 'modal_dfc'].includes(c.layout) ? manaValueOf(face.mana_cost) : (c.cmc || 0),
        type: face.type_line || c.type_line || '', text: face.oracle_text || '', power: face.power, toughness: face.toughness,
        colors: face.colors || c.colors || [], ci: c.color_identity || [], img: picUri(img, 'normal'), imgS: picUri(img, 'small'),
        rarity: c.rarity, set: c.set, num: c.collector_number, setName: c.set_name, layout: c.layout, loyalty: face.loyalty ?? c.loyalty,
        defense: face.defense ?? c.defense,
        legal: { modern: L.modern, commander: L.commander },
        usd: (c.prices && (c.prices.usd || c.prices.usd_foil)) || null,
        usdFoil: (c.prices && c.prices.usd_foil) || null,
        frame: c.frame_effects || [], released: c.released_at || null, v: 3
    };
}
function remember(c) { const s = slimCard(c); CARDS.set(s.id, s); cardsDirty = true; return s; }

// Scryfall's /cards/collection: up to 75 cards a request, by id or by name.
async function fetchCollection(identifiers) {
    const found = [];
    const missing = [];
    for (let i = 0; i < identifiers.length; i += 75) {
        const batch = identifiers.slice(i, i + 75);
        const res = await sfJSON(`${SF}/cards/collection`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identifiers: batch }) });
        if (!res) continue;
        (res.data || []).forEach(c => found.push(remember(c)));
        (res.not_found || []).forEach(n => missing.push(n));
    }
    persistCards();
    return { found, missing };
}
async function cardsByIds(ids) {
    // Two-part cards cached before back faces were kept are fetched again
    const need = [...new Set(ids)].filter(id => id && (!CARDS.has(id) || (/ \/\/ /.test(CARDS.get(id).fullName || '') && !CARDS.get(id).back) || (/\bBattle\b/.test(CARDS.get(id).type || '') && CARDS.get(id).defense === undefined)));
    if (need.length) await fetchCollection(need.map(id => ({ id })));
    return ids.map(id => CARDS.get(id)).filter(Boolean);
}
// Names -> cards (first printing Scryfall returns for each name)
async function cardsByNames(names) {
    const uniq = [...new Set(names)];
    const { found } = await fetchCollection(uniq.map(name => ({ name })));
    const byName = new Map();
    found.forEach(c => { byName.set(c.fullName.toLowerCase(), c); byName.set(c.name.toLowerCase(), c); });
    return byName;
}
async function searchCards(q, maxPages = 2, order = 'edhrec') {
    let url = `${SF}/cards/search?q=${encodeURIComponent(q)}&order=${order}&unique=cards`;
    const out = [];
    for (let page = 0; page < maxPages && url; page++) {
        const res = await sfJSON(url);
        if (!res) break;
        (res.data || []).forEach(c => out.push(remember(c)));
        url = res.has_more ? res.next_page : null;
    }
    persistCards();
    return out;
}

// Basic lands: one fixed printing each (Foundations), fetched once
const BASIC_IDS = {};
async function loadBasics() {
    if (Object.keys(BASIC_IDS).length === 5) return;
    const saved = store.get('basics', null);
    if (saved && Object.values(saved).every(id => CARDS.has(id))) { Object.assign(BASIC_IDS, saved); return; }
    const res = await sfJSON(`${SF}/cards/search?q=${encodeURIComponent('t:basic -t:snow (name:plains or name:island or name:swamp or name:mountain or name:forest) set:fdn')}&unique=cards`);
    (res ? res.data : []).forEach(c => {
        const s = remember(c);
        const color = Object.keys(BASIC_FOR).find(k => BASIC_FOR[k] === s.name);
        if (color) BASIC_IDS[color] = s.id;
    });
    persistCards();
    store.set('basics', BASIC_IDS);
}
function isBasic(card) { return /\bBasic\b/.test(card.type) && /\bLand\b/.test(card.type); }

// MTGJSON files come gzipped; browsers can unzip them directly.
const mtgjsonCache = {};
function mtgjsonSet(code) {
    if (!mtgjsonCache[code]) {
        mtgjsonCache[code] = fetch(`${MTGJSON}/${code.toUpperCase()}.json.gz`).then(async res => {
            if (!res.ok) throw new Error(`Couldn't load ${code.toUpperCase()} (${res.status})`);
            return JSON.parse(await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).text()).data;
        });
        mtgjsonCache[code].catch(() => { delete mtgjsonCache[code]; });
    }
    return mtgjsonCache[code];
}


// ---- Rule packs: the special-case wordings each round of card-reader work added (Phase 2a) ----
// A pack file in spellslinger/rules/ calls registerRules({ name, effects, triggers, ... }). The card reader joins the
// packs in RULE_PACK_ORDER, which is the order the entries had when they were all in one table: for sentence
// patterns the first match wins, so newer packs come first. Keep that order when adding a pack (newest first).
const RULE_PACKS = {};
// Extension points for the precon rounds (filled in by 15b-precon-effects.js): extra conditions, static-ability and block filters
const COND_EXTRA = [], STATIC_FN = {}, BLOCK_FN = {}, BLOCKER_FN = {}, COUNT_EXTRA = [];
const RULE_PACK_ORDER = ['nb1', 'fdn', 'rtr', 'm13', 'm12', 'who4', 'who3', 'who2', 'who1', 'm11', 'k401', 'scd1', 'cmm1', 'nec1', 'clb1', 'ncc1', 'arn1', 'arn2', 'arn3', 'atq1', 'atq2', 'leg1', 'leg2', 'leg3', 'lea9', 'lea8', 'lea7', 'lea6', 'lea5', 'onc1', 'woc1', 'ltc1', 'lea4', 'lea3', 'lea2', 'lea1', 'moc1', 'lcc1', 'pip4', 'pip3', 'pip2', 'pip1', 'mkc1', 'otc1', 'tt1', 'ce1', 'm3c1', 'tmc1', 'bob1', 'pc3', 'pc2', 'pc1', 'pc0', 'fic2', 'fic1', 'tdc4', 'tdc3', 'tdc2', 'tdc1', 'drc2', 'drc1', 'dsc8', 'dsc7', 'dsc6', 'dsc5', 'dsc4', 'dsc3', 'dsc2', 'dsc1', 'blc6', 'blc5', 'blc4', 'blc3', 'blc2', 'blc1', 'trek2c', 'trek2b', 'trek2a', 'piru', 'ag1', 'rk6', 'rk5', 'rk4', 'rk3', 'rk2', 'rk1', 'aerid', 'sevendecks', 'sixlists', 'sixdecks', 'grizzlegom', 'spiderman', 'hughfood', 'fivedecks', 'hugh', 'explore', 'trekdecks', 'samutdf', 'othelm', 'cmdr300d', 'cmdr300c', 'cmdr300b', 'cmdr300', 'trek', 'jenova', 'politics', 'votes', 'gishath', 'msc', 'soc', 'cmdr', 'uldaros', 'precons5', 'precons4', 'precons3', 'precons2', 'precons1', 'm10', 'mirrodin', 'gitrog', 'brudiclad', 'sandman', 'tyrox', 'top1000-r2', 'landfall', 'xspells', 'top1000', 'starter-kits', 'welcome'];
// A pack may carry `examples: [{ s: 'sentence', kind: 'effect' | 'trigger', expect: { ...fields of the first effect it should build } }]`.
// tests/suites/ruleexamples.js reads each example and fails if it reads differently, or if an earlier rule (another pack) steals it.
function registerRules(pack) { RULE_PACKS[pack.name] = pack; }
function rulePackEntries(kind) { return RULE_PACK_ORDER.flatMap(n => (RULE_PACKS[n] && RULE_PACKS[n][kind]) || []); }
// The lines of card text a pack reads (rulesFor's line loop): functions that take { R, card, lines, t, line, li } and return true
// when they handled the line (they may move ctx.li on to skip lines they used). Tried in the order the blocks had in the code.
const RULE_LINE_ORDER = ['m12-skin', 'ag1', 'politics', 'votes', 'cmdr', 'uldaros', 'precons5', 'precons4', 'precons3', 'precons2', 'precons1', 'welcome-mechanics', 'top1000-r2', 'top1000', 'starter-kits', 'welcome', 'brudiclad', 'sandman', 'm10', 'mirrodin', 'gitrog', 'tyrox', 'compose'];
function runLinePacks(ctx) {
    for (const n of RULE_LINE_ORDER) { const p = RULE_PACKS[n]; if (p && p.lines) for (const fn of p.lines) if (fn(ctx)) return true; }
    return false;
}
