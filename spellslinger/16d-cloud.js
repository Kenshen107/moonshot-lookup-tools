// =====================================================================
// Spellslinger Duels - the cloud (2026-12-09, owner: "1, 2, 4, 8" of the Cloudflare ideas)
//
// One small server, `spellslinger-cloud` (repo spellslinger-club/spellslinger-data, folder cloud/; a separate Worker from the room server
// that live play uses). This file holds two of its three parts; leaderboards and the weekly challenge are in 16e-boards.js.
//
// 1. Shared cache (#8). Requests to Scryfall, EDHREC and MTGJSON go through the server, which keeps each answer for a few hours
//    (Scryfall 3 hours, set lists 24; EDHREC 6; MTGJSON 12), so a room full of players asking for the same cards costs one request.
//    `window.fetch` is wrapped: only GETs to those three hosts (and Scryfall's /cards/collection POST) are rerouted, and if the
//    server can't be reached or answers 403/5xx the request goes straight to the source as before. It is on only on the real site
//    (or with ?cloudcache=1); tests, the lab and autoplay never use it. `store` key `cloudCache` = false turns it off on a device.
//
// 2. Cloud saves (#2). A player on this device can link to a cloud account: no password or e-mail, the device keeps a secret key
//    (`store` key `cloud:<player>`). The player's whole profile (coins, cards, decks, campaign, Ascent, cosmetics) is gzipped and
//    sent a few seconds after each save; on start-up and when switching player the cloud copy is fetched. Each save has a revision
//    number. When both this device and the cloud changed since they last agreed, the player is asked which to keep (nothing is
//    merged or lost silently). Another device joins the same account with a 6-character code made on a linked device.
//    Settings, the card cache and game records stay on each device.
// =====================================================================
const CLOUD_BASE = (typeof window !== 'undefined' && window.__CLOUD_BASE) || 'https://cloud.spellslingerduels.app'; // tests point it at a local copy
const CLOUD = { busy: false, timer: null, applying: false, pending: null, status: {}, paused: {} };

// ---------------------------------------------------------------- 1. shared cache
const CLOUD_CACHE_HOSTS = { 'api.scryfall.com': 'sf', 'json.edhrec.com': 'edh', 'mtgjson.com': 'mj' };
function cloudCacheOn() {
    try {
        const q = new URLSearchParams(location.search);
        if (q.has('nocache') || store.get('cloudCache', true) === false) return false;
        if (q.get('cloudcache') === '1') return true;
        if (window.__TEST || window.__LAB || (typeof AUTOPLAY !== 'undefined' && AUTOPLAY)) return false;
        return location.origin === 'https://spellslingerduels.app' || location.origin === 'https://www.spellslingerduels.app' || location.origin === 'https://kenshen107.github.io';
    } catch (e) { return false; }
}
(function wrapFetch() {
    const orig = window.fetch.bind(window);
    let down = 0; // after a failure the cache is skipped for a minute
    window.fetch = function (input, init) {
        try {
            if (!cloudCacheOn() || Date.now() < down) return orig(input, init);
            const isReq = typeof Request !== 'undefined' && input instanceof Request;
            const url = new URL(isReq ? input.url : String(input), location.href);
            const tag = CLOUD_CACHE_HOSTS[url.hostname];
            const method = String((init && init.method) || (isReq ? input.method : 'GET')).toUpperCase();
            if (!tag || url.protocol !== 'https:') return orig(input, init);
            const okPost = method === 'POST' && tag === 'sf' && url.pathname === '/cards/collection' && init && typeof init.body === 'string';
            if (method !== 'GET' && !okPost) return orig(input, init);
            const via = `${CLOUD_BASE}/c/${tag}${url.pathname}${url.search}`;
            const opts = okPost ? { method: 'POST', body: init.body, headers: { 'content-type': 'application/json' } } : { method: 'GET' };
            if (init && init.signal) opts.signal = init.signal;
            return orig(via, opts).then(res => {
                if (res.status === 403 || res.status >= 500) { down = Date.now() + 60000; return orig(input, init); }
                return res;
            }, err => {
                if (err && err.name === 'AbortError') throw err;
                down = Date.now() + 60000;
                return orig(input, init);
            });
        } catch (e) { return orig(input, init); }
    };
})();

// ---------------------------------------------------------------- 2. cloud saves
const cloudKey = (who = accounts.current) => 'cloud:' + who;
const cloudLink = (who) => store.get(cloudKey(who), null);
function cloudSetLink(who, v) { if (v) store.set(cloudKey(who), v); else store.remove(cloudKey(who)); }
const cloudEnabled = () => !(window.__TEST && !window.__CLOUD_FORCE) && !window.__LAB && !(typeof AUTOPLAY !== 'undefined' && AUTOPLAY && !window.__CLOUD_FORCE);

async function cloudApi(method, path, body, link) {
    const h = {};
    if (body !== undefined) h['content-type'] = 'application/json';
    if (link) h.authorization = `Bearer ${link.id}.${link.key}`;
    let res;
    try { res = await fetch(CLOUD_BASE + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) }); }
    catch (e) { const err = new Error('The cloud can\'t be reached right now (offline?).'); err.offline = true; throw err; }
    let j = null; try { j = await res.json(); } catch (e) { /* no body */ }
    if (!res.ok && res.status !== 409) { const err = new Error((j && j.error) || `The cloud said no (${res.status}).`); err.status = res.status; throw err; }
    return { status: res.status, j: j || {} };
}

// The device's label on the account ("Windows PC", "iPhone"...)
function cloudDeviceLabel() {
    const ua = navigator.userAgent || '';
    const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows PC' : /Mac/.test(ua) ? 'Mac' : /CrOS/.test(ua) ? 'Chromebook' : /Linux/.test(ua) ? 'Linux' : 'Device';
    const br = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : '';
    return br ? `${os} · ${br}` : os;
}

// A quick fingerprint of a profile, to tell whether this device changed it since the last sync
function cloudHash(s) { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36) + ':' + s.length; }
function cloudSummary(p, who) {
    const cards = Object.values((p && p.collection) || {}).reduce((a, b) => a + (b | 0), 0);
    return { player: who, decks: ((p && p.decks) || []).length, cards, coins: (p && p.coins) | 0, wins: (p && p.wins) | 0, losses: (p && p.losses) | 0, device: cloudDeviceLabel() };
}
function cloudSummaryText(s) {
    if (!s) return 'nothing saved';
    return `${s.decks | 0} decks · ${(s.cards | 0).toLocaleString()} cards · 🪙 ${(s.coins | 0).toLocaleString()} · ${s.wins | 0} wins`;
}
const cloudWhen = ms => {
    if (!ms) return 'never';
    const d = (Date.now() - ms) / 60000;
    if (d < 1) return 'just now';
    if (d < 60) return `${Math.round(d)} min ago`;
    if (d < 60 * 24) return `${Math.round(d / 60)} h ago`;
    return new Date(ms).toLocaleDateString();
};

async function cloudPack(text) {
    if (typeof CompressionStream === 'undefined') return { enc: 'json', data: btoa(unescape(encodeURIComponent(text))) };
    const buf = await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
    const b = new Uint8Array(buf); let s = '';
    for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
    return { enc: 'gzip', data: btoa(s) };
}
async function cloudUnpack(enc, data) {
    const bin = atob(data), b = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
    if (enc !== 'gzip') return decodeURIComponent(escape(bin));
    return await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
}

// The profile text as it is saved on this device (another player's profile is read from storage, never from `profile`)
function cloudLocalText(who) {
    if (who === accounts.current && profile) return JSON.stringify(profile);
    const p = store.get('profile:' + who, null);
    return p ? JSON.stringify(p) : null;
}
const gameRunning = () => typeof G !== 'undefined' && G && G.players && G.players.length && !G.over && !$('game').classList.contains('hidden');

// Put a profile from the cloud on this device
function cloudApply(who, text, rev) {
    const p = JSON.parse(text);
    CLOUD.applying = true;
    try {
        store.set('profile:' + who, p);
        if (who === accounts.current) {
            profile = p;
            if (typeof upgradeProfile === 'function') { try { upgradeProfile(profile); } catch (e) { /* older game */ } }
            if (typeof ensureProfile === 'function') ensureProfile();
            saveProfile();
            try { const v = VIEWS.find(k => $(`view-${k}`) && !$(`view-${k}`).classList.contains('hidden')) || 'home'; showView(v); } catch (e) { /* not ready */ }
        }
    } finally { CLOUD.applying = false; }
    const link = cloudLink(who);
    if (link) cloudSetLink(who, { ...link, rev, hash: cloudHash(cloudLocalText(who) || ''), at: Date.now() });
}

// Bring this player's save in line with the cloud. auto: called by itself (quiet unless something needs a choice)
async function cloudSync(who = accounts.current, opts = {}) {
    const link = cloudLink(who);
    if (!link || !cloudEnabled()) return null;
    if (CLOUD.busy) { CLOUD.again = true; return null; }
    if (CLOUD.paused[who] && opts.auto) return null;
    CLOUD.busy = true;
    CLOUD.status[who] = { state: 'syncing' };
    try {
        const localText = cloudLocalText(who);
        const changedHere = !!localText && cloudHash(localText) !== link.hash;
        const { j: cloud } = await cloudApi('GET', '/a/me', undefined, link);
        if ((cloud.rev | 0) === (link.rev | 0)) {
            if (changedHere) await cloudPush(who, link, localText, false);
        } else if (!cloud.rev) {
            if (localText) await cloudPush(who, link, localText, false);
        } else if (!changedHere || !localText) {
            // the cloud has news and this device has nothing new: take it (a running game finishes first)
            if (who === accounts.current && gameRunning()) { CLOUD.pending = who; CLOUD.status[who] = { state: 'waiting', note: 'newer save waiting until this game ends' }; return 'wait'; }
            const { j: s } = await cloudApi('GET', '/a/save', undefined, link);
            cloudApply(who, await cloudUnpack(s.enc, s.data), s.rev);
            if (!opts.quiet) toast(`☁️ Loaded ${who}'s newer cloud save (${cloudSummaryText(s.summary)}).`);
        } else {
            // both changed since they last agreed: the player decides
            CLOUD.status[who] = { state: 'conflict' };
            if (who === accounts.current && gameRunning()) { CLOUD.pending = who; return 'wait'; }
            cloudConflict(who, cloud);
            return 'conflict';
        }
        CLOUD.status[who] = { state: 'ok', at: Date.now() };
        return 'ok';
    } catch (e) {
        CLOUD.status[who] = { state: e.offline ? 'offline' : 'error', note: e.message };
        if (e.status === 401) { cloudSetLink(who, null); toast(`☁️ This device was signed out of ${who}'s cloud save.`); }
        else if (!opts.auto) toast('☁️ ' + e.message);
        return 'error';
    } finally {
        CLOUD.busy = false;
        if (CLOUD.again) { CLOUD.again = false; setTimeout(() => cloudSync(who, { auto: true, quiet: true }), 500); }
        cloudRefreshPanel();
    }
}

async function cloudPush(who, link, text, force) {
    const packed = await cloudPack(text);
    const p = JSON.parse(text);
    const { status, j } = await cloudApi('PUT', '/a/save', { base: link.rev | 0, enc: packed.enc, data: packed.data, summary: cloudSummary(p, who), force: !!force }, link);
    if (status === 409) { CLOUD.status[who] = { state: 'conflict' }; cloudConflict(who, j); return false; }
    cloudSetLink(who, { ...cloudLink(who), rev: j.rev, hash: cloudHash(text), at: Date.now() });
    return true;
}

// Both copies changed: show them side by side and let the player pick (nothing happens until they do)
function cloudConflict(who, cloud) {
    const mine = cloudSummary(JSON.parse(cloudLocalText(who) || '{}'), who);
    const c = cloud.summary || {};
    showModal(`<div class="cloud-panel">
        <h2>☁️ Two different saves</h2>
        <p class="note">${esc(who)}'s progress changed on this device <strong>and</strong> in the cloud (from another device) since they last matched. Pick the one to keep; the other is replaced.</p>
        <div class="cloud-pick">
            <div class="cloud-copy"><h3>📱 This device</h3><p>${esc(cloudSummaryText(mine))}</p><button class="btn primary" onclick="cloudKeep('${esc(who)}', 'here')">Keep this device's</button></div>
            <div class="cloud-copy"><h3>☁️ Cloud</h3><p>${esc(cloudSummaryText(c))}</p><p class="note">saved ${esc(cloudWhen(cloud.updated))}${c.device ? ` from ${esc(c.device)}` : ''}</p><button class="btn primary" onclick="cloudKeep('${esc(who)}', 'cloud')">Use the cloud's</button></div>
        </div>
        <div class="actions"><button class="btn" onclick="cloudKeep('${esc(who)}', 'later')">Decide later</button></div>
    </div>`);
}
async function cloudKeep(who, pick) {
    closeModal();
    const link = cloudLink(who); if (!link) return;
    if (pick === 'later') { CLOUD.paused[who] = true; toast('☁️ Cloud sync paused until you choose (☁️ Cloud save in the menu).'); cloudRefreshPanel(); return; }
    CLOUD.paused[who] = false;
    try {
        if (pick === 'here') {
            await cloudPush(who, link, cloudLocalText(who), true);
            toast('☁️ This device\'s save is now the cloud save.');
        } else {
            const { j: s } = await cloudApi('GET', '/a/save', undefined, link);
            cloudApply(who, await cloudUnpack(s.enc, s.data), s.rev);
            toast('☁️ Loaded the cloud save.');
        }
        CLOUD.status[who] = { state: 'ok', at: Date.now() };
    } catch (e) { toast('☁️ ' + e.message); }
    cloudRefreshPanel();
}

// Saves on this device are sent a few seconds later (several saves in a row become one upload)
function cloudSoon(who = accounts.current, ms = 6000) {
    if (!cloudLink(who) || !cloudEnabled() || CLOUD.applying) return;
    clearTimeout(CLOUD.timer);
    CLOUD.timer = setTimeout(() => cloudSync(who, { auto: true, quiet: true }), ms);
}
{
    const sp = saveProfile;
    saveProfile = function () { const r = sp.apply(this, arguments); try { cloudSoon(); } catch (e) { /* never block a save */ } return r; };
}
{
    const pa = pickAccount;
    pickAccount = function () {
        const before = accounts.current;
        if (cloudLink(before) && CLOUD.timer) { clearTimeout(CLOUD.timer); cloudSync(before, { auto: true, quiet: true }); }
        const r = pa.apply(this, arguments);
        if (accounts.current !== before) setTimeout(() => cloudSync(accounts.current, { auto: true }), 300);
        return r;
    };
}
{
    const eg = endGame;
    endGame = function () {
        const r = eg.apply(this, arguments);
        if (CLOUD.pending) { const who = CLOUD.pending; CLOUD.pending = null; setTimeout(() => cloudSync(who, { auto: true }), 1500); }
        return r;
    };
}
// Leaving the page: send what's waiting right away
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && CLOUD.timer && cloudLink(accounts.current)) { clearTimeout(CLOUD.timer); CLOUD.timer = null; cloudSync(accounts.current, { auto: true, quiet: true }); }
    if (document.visibilityState === 'visible' && cloudLink(accounts.current)) cloudSync(accounts.current, { auto: true, quiet: true });
});
// Start-up: fetch the cloud copy once the game has loaded
window.addEventListener('load', () => setTimeout(() => { try { if (profile && cloudLink(accounts.current)) cloudSync(accounts.current, { auto: true }); } catch (e) { /* not ready */ } }, 1500));

// ---- account actions
async function cloudCreate() {
    const name = (($('cloudName') || {}).value || accounts.current || '').trim();
    if (!name) { toast('Type a name for the leaderboards first.'); return; }
    try {
        const { j } = await cloudApi('POST', '/a/new', { name, label: cloudDeviceLabel() });
        cloudSetLink(accounts.current, { id: j.id, key: j.key, name: j.name, rev: 0, hash: '', at: 0 });
        toast(`☁️ Cloud save made for ${accounts.current}. Saving now...`);
        await cloudSync(accounts.current, { auto: false });
    } catch (e) { toast('☁️ ' + e.message); }
    cloudPanel();
}
async function cloudClaim() {
    const code = (($('cloudCode') || {}).value || '').trim();
    if (!code) { toast('Type the 6-character code from your other device.'); return; }
    try {
        const { j } = await cloudApi('POST', '/a/claim', { code, label: cloudDeviceLabel() });
        // '' as the last-synced fingerprint: if this player already has progress here, the player is asked which to keep
        const fresh = !store.get('profile:' + accounts.current, null) || ((profile.decks || []).length === 0 && Object.keys(profile.collection || {}).length === 0);
        cloudSetLink(accounts.current, { id: j.id, key: j.key, name: j.name, rev: 0, hash: fresh ? cloudHash(cloudLocalText(accounts.current) || '') : '', at: 0 });
        toast(`☁️ This device is linked to ${j.name}'s cloud save.`);
        await cloudSync(accounts.current, { auto: false });
    } catch (e) { toast('☁️ ' + e.message); }
    cloudPanel();
}
async function cloudMakeCode() {
    const link = cloudLink(); if (!link) return;
    try {
        const { j } = await cloudApi('POST', '/a/link', undefined, link);
        const box = $('cloudCodeOut');
        if (box) box.innerHTML = `<div class="cloud-code">${esc(j.code)}</div><p class="note">On the other device: ☁️ Cloud save → "Link with a code". The code works once, for 10 minutes.</p>`;
    } catch (e) { toast('☁️ ' + e.message); }
}
async function cloudSignOut() {
    const link = cloudLink(); if (!link) return;
    if (!confirm(`Sign this device out of ${link.name}'s cloud save? Your progress stays on this device and in the cloud.`)) return;
    try { await cloudApi('POST', '/a/signout', undefined, link); } catch (e) { /* the key is dropped here either way */ }
    cloudSetLink(accounts.current, null);
    cloudPanel();
}
async function cloudDelete() {
    const link = cloudLink(); if (!link) return;
    const typed = prompt(`Delete ${link.name}'s cloud save and leaderboard games for good? Progress on this device stays.\nType DELETE to confirm.`);
    if (String(typed || '').trim().toUpperCase() !== 'DELETE') return;
    try { await cloudApi('DELETE', '/a', undefined, link); toast('☁️ Cloud save deleted.'); }
    catch (e) { toast('☁️ ' + e.message); return; }
    cloudSetLink(accounts.current, null);
    cloudPanel();
}
async function cloudRename() {
    const link = cloudLink(); if (!link) return;
    const n = (prompt('Name on the leaderboards:', link.name) || '').trim();
    if (!n) return;
    try { const { j } = await cloudApi('POST', '/a/rename', { name: n }, link); cloudSetLink(accounts.current, { ...cloudLink(), name: j.name }); }
    catch (e) { toast('☁️ ' + e.message); }
    cloudPanel();
}
async function cloudSetBoard(show) {
    const link = cloudLink(); if (!link) return;
    try { await cloudApi('POST', '/a/board', { hidden: !show }, link); cloudSetLink(accounts.current, { ...cloudLink(), hidden: !show }); toast(show ? '🏆 You show on the leaderboards.' : '🏆 You are hidden from the leaderboards.'); }
    catch (e) { toast('☁️ ' + e.message); }
}
function cloudCacheToggle(on) { store.set('cloudCache', !!on); toast(on ? 'Shared card cache on.' : 'Shared card cache off: this device asks Scryfall, EDHREC and MTGJSON directly.'); }

// ---- the panel
function cloudPanel() {
    const who = accounts.current, link = cloudLink(who), st = CLOUD.status[who] || {};
    const stateLine = !link ? '' : st.state === 'syncing' ? '⏳ Syncing...' : st.state === 'offline' ? '📴 Offline: it will sync when the cloud can be reached.'
        : st.state === 'error' ? `⚠ ${esc(st.note || 'Sync failed')}` : st.state === 'conflict' || CLOUD.paused[who] ? '⚠ Two different saves: <button class="btn small" onclick="cloudSync(accounts.current)">Choose which to keep</button>'
        : st.state === 'waiting' ? '⏳ A newer save waits until this game ends.' : `✅ In sync (${esc(cloudWhen(link.at))})`;
    showModal(`<div class="cloud-panel" id="cloudPanelBox">
        <h2>☁️ Cloud save · ${esc(who)}</h2>
        ${link ? `
            <p class="cloud-state">${stateLine}</p>
            <p class="note">Linked as <strong>${esc(link.name)}</strong>. ${esc(who)}'s coins, cards, decks, campaign and cosmetics are saved to the cloud a few seconds after every change and loaded on your other devices.</p>
            <div class="row" style="gap:8px; flex-wrap:wrap;">
                <button class="btn primary" onclick="cloudSync(accounts.current).then(() => cloudPanel())">🔄 Sync now</button>
                <button class="btn" onclick="cloudMakeCode()">📲 Link another device</button>
                <button class="btn" onclick="cloudRename()">✏️ Leaderboard name</button>
            </div>
            <div id="cloudCodeOut"></div>
            <label class="cloud-check"><input type="checkbox" ${link.hidden ? '' : 'checked'} onchange="cloudSetBoard(this.checked)"> Show me on the leaderboards</label>
            <details class="cloud-more"><summary>Devices and more</summary>
                <div id="cloudDevices" class="note">Loading devices...</div>
                <div class="row" style="gap:8px; flex-wrap:wrap; margin-top:8px;">
                    <button class="btn" onclick="cloudSignOut()">Sign this device out</button>
                    <button class="btn danger" onclick="cloudDelete()">Delete cloud save</button>
                </div>
            </details>`
        : `
            <p class="note">Keep ${esc(who)}'s progress (coins, cards, decks, campaign, cosmetics) in the cloud so it follows you to your phone or another computer, and take part in the leaderboards. No password or e-mail: this device gets its own key.</p>
            <h3>New cloud save</h3>
            <div class="row" style="gap:8px; flex-wrap:wrap;"><input id="cloudName" maxlength="24" value="${esc(who)}" aria-label="Name on the leaderboards" placeholder="Name on the leaderboards"><button class="btn primary" onclick="cloudCreate()">☁️ Make a cloud save</button></div>
            <h3>Already have one on another device?</h3>
            <p class="note">On that device: ☁️ Cloud save → "Link another device", then type the code here.</p>
            <div class="row" style="gap:8px; flex-wrap:wrap;"><input id="cloudCode" maxlength="8" placeholder="ABC123" aria-label="Link code" style="text-transform:uppercase; width:9em;"><button class="btn primary" onclick="cloudClaim()">🔗 Link with a code</button></div>`}
        <label class="cloud-check"><input type="checkbox" ${store.get('cloudCache', true) !== false ? 'checked' : ''} onchange="cloudCacheToggle(this.checked)"> Use the shared card cache (faster loading)</label>
        <p class="note cloud-fine">Fan-made, free, not run by any store. Each player on this device has their own cloud save; settings, the card cache and game records stay on each device.</p>
        <div class="actions"><button class="btn" onclick="closeModal()">Close</button></div>
    </div>`);
    if (link) cloudLoadDevices(link);
}
async function cloudLoadDevices(link) {
    try {
        const { j } = await cloudApi('GET', '/a/me', undefined, link);
        const box = $('cloudDevices'); if (!box) return;
        box.innerHTML = `<ul class="cloud-devices">${(j.devices || []).map(d => `<li>${d.current ? '👉 ' : ''}${esc(d.label || 'Device')} <span class="note">· used ${esc(cloudWhen(d.seen))}</span></li>`).join('')}</ul>
            <p class="note">Cloud copy: ${esc(cloudSummaryText(j.summary))} · saved ${esc(cloudWhen(j.updated))}</p>`;
    } catch (e) { const box = $('cloudDevices'); if (box) box.textContent = e.message; }
}
function cloudRefreshPanel() { if ($('cloudPanelBox') && !document.querySelector('#modalHost .cloud-pick')) cloudPanel(); }
document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.querySelector('#modalHost .cloud-panel')) closeModal(); });

// Menu entries (the desktop ⚙️ Menu, the phone More sheet and the player sheet), added after each one is drawn
['desktopMenuSheet', 'moreSheet', 'accountSheet'].forEach(fn => {
    if (typeof window[fn] !== 'function') return;
    const orig = window[fn];
    window[fn] = function () {
        const r = orig.apply(this, arguments);
        try {
            const list = document.querySelector('#sheetHost .menu-list');
            if (list && !list.querySelector('.cloud-entry')) {
                const link = cloudLink();
                list.insertAdjacentHTML('afterbegin', `<button class="btn cloud-entry" onclick="closeSheet(); cloudPanel()">☁️ Cloud save${link ? ' · on' : ''}</button><button class="btn cloud-entry" onclick="closeSheet(); boardsPanel()">🏆 Leaderboards &amp; weekly challenge</button>`);
            }
        } catch (e) { /* the menu still works */ }
        return r;
    };
});
