// =====================================================================
// 🗂️ Deck chooser (2026-12-28, owner: "build something stronger than a drop down box ... player created decks, pre-cons and the
// decks they may have added themselves"). One window for every place a deck is picked: your deck, every opponent seat, the online
// lobby, Campaign, the Weekly Challenge, Build together and the Deck Lab. It has sources (built, imported, precons, verified
// lists, the Precon Library, other players, themes), search (name, commander, set, cards), color / format / year / tag filters,
// favorites and recent decks, a preview before choosing, and "Random from these". Nothing here touches the rules engine.
// =====================================================================
const DCH_FULL = 60; // tiles drawn at a time; "Show more" adds another batch
const DCH_SOURCES = [['all', 'All'], ['fav', '⭐ Favorites'], ['recent', '🕘 Recent'], ['built', '🛠️ Built by you'], ['imported', '📥 Imported'], ['starter', '🎁 Starters'],
    ['official', '🏷️ Official precons'], ['verified', '✅ Verified lists'], ['library', '📚 Precon Library'], ['other', '👥 Other players'], ['theme', '🎨 Themed']];
const DCH_FMT = { commander: 'Commander', modern: 'Modern', casual: 'Casual', limited: 'Limited' };
let DCH = null; // the open chooser
let dchColorData = null; // data/precon-colors.json: { file: 'WU' }
const dchArtAsked = new Set(), dchArt = {}; // commander name -> picture

const dchFavs = () => store.get('deckFavs', []) || [];
const dchRecents = () => store.get('deckRecents', []) || [];
const dchTags = () => store.get('deckTags', {}) || {};
function dchFav(ref) { const f = dchFavs(), i = f.indexOf(ref); if (i >= 0) f.splice(i, 1); else f.unshift(ref); store.set('deckFavs', f); }
function dchRecent(ref) { if (!ref) return; store.set('deckRecents', [ref, ...dchRecents().filter(r => r !== ref)].slice(0, 12)); }
const dchRefSaved = (who, d) => `d:${who}:${d.id || d.name}`;

// ---------------- items ----------------
function dchSavedSource(d) {
    const kind = typeof dgDeckKind === 'function' ? dgDeckKind(d) : (d.starter ? 'starter' : 'yours');
    if (kind === 'yours') return d.origin === 'imported' ? 'imported' : 'built';
    return kind;
}
function dchSavedItem(who, d, i, value) {
    const mine = who === accounts.current, lead = d.commander || Object.keys(d.cards || {})[0];
    const cmd = d.commander && CARDS.get(d.commander);
    return {
        ref: dchRefSaved(who, d), value: value !== undefined ? value : `s|${who}|${i}`, name: d.name, format: d.format,
        source: mine ? dchSavedSource(d) : 'other', who: mine ? '' : who, cmdr: cmd ? cmd.name : '', cards: deckCount(d),
        colors: () => deckTileColors(d), art: () => { const c = lead && CARDS.get(lead); return c ? (c.imgS || c.img || '') : ''; }, lead,
        problems: () => (mine ? deckProblems(d) : []),
        text: () => Object.keys(d.cards || {}).map(id => (CARDS.get(id) || {}).name || '').join(' '),
        load: async () => {
            await cardsByIds([...Object.keys(d.cards || {}), d.commander, d.commander2].filter(Boolean));
            const rows = [d.commander, d.commander2].filter(Boolean).map(id => ({ card: CARDS.get(id), n: 1, cmd: true }));
            return rows.concat(Object.entries(d.cards || {}).map(([id, n]) => ({ card: CARDS.get(id), n }))).filter(e => e.card);
        }
    };
}
const dchVerifiedCmdr = v => v.text.trim().split(/\n\s*\n/).pop().split('\n')[0].replace(/^\d+x?\s+/, '').replace(/\s*[([].*$/, '').trim();
function dchVerifiedItem(v, value) {
    const cmd = dchVerifiedCmdr(v);
    return {
        ref: `v:${v.key}`, value: value !== undefined ? value : `v|${v.key}`, name: v.name, format: 'commander', source: dgVerifiedKind(v), cmdr: cmd, artName: cmd, cards: 100,
        desc: v.desc, colors: () => v.colors, problems: () => [], text: () => `${v.desc || ''}\n${v.text}`,
        load: async () => {
            const parsed = parseDeckText(v.text), all = [...parsed.commander, ...parsed.main];
            const rows = await resolveDeckCards(all);
            return rows.map(r => ({ card: r.card, n: r.n, cmd: r.card && r.card.name === cmd })).filter(e => e.card);
        }
    };
}
function dchLibraryItem(p, names, value) {
    const set = names[(p.code || '').toUpperCase()] || p.code || '';
    return {
        ref: `p:${p.file}`, value: value !== undefined ? value : `p|${p.file}`, name: p.name, format: 'casual', source: 'library', set, year: (p.date || '').slice(0, 4), kind: p.type,
        bad: preconBad(p), ready: preconIsReady(p), colors: () => (dchColorData && dchColorData[p.file] !== undefined ? dchColorData[p.file].split('') : null),
        problems: () => [], text: () => `${p.type} ${p.code}`,
        load: async () => (await loadPreconDeck(p)).entries.filter(e => e.card)
    };
}
function dchThemeItem(t) {
    return { ref: `t:${t.key}`, value: `theme|${t.key}`, name: t.name, format: 'modern', source: 'theme', desc: t.desc, colors: () => t.colors, problems: () => [], text: () => t.desc, load: null };
}
// Every deck on this device that can be listed: your saved decks, other players' decks
function dchSavedAll(format, opts) {
    const out = profile.decks.map((d, i) => dchSavedItem(accounts.current, d, i, opts.mineValue ? opts.mineValue(d, i) : undefined));
    if (opts.others) accounts.list.filter(n => n !== accounts.current).forEach(n => {
        const prof = store.get(`profile:${n}`, null);
        ((prof && prof.decks) || []).forEach((d, i) => out.push(dchSavedItem(n, d, i)));
    });
    return format ? out.filter(x => x.format === format) : out;
}
async function dchLibrary(filter) {
    try {
        const list = await loadPreconList(); await loadPreconReady();
        let names = {}; try { names = await setNames(); } catch (e) { /* codes will do */ }
        if (!dchColorData) { try { const r = await fetch('spellslinger/data/precon-colors.json'); dchColorData = r.ok ? await r.json() : {}; } catch (e) { dchColorData = {}; } }
        return list.filter(filter || (() => true)).map(p => dchLibraryItem(p, names));
    } catch (e) { console.warn('Precon library unavailable', e); return []; }
}

// ---------------- the window ----------------
// o: { title, items: [], later: () => Promise<items>, value (current), special: ['surprise','commander','paste'], format (locks the format), onPick(item|{value,name,...}) }
function openDeckChooser(o) {
    closeDeckChooser();
    DCH = { o, items: o.items || [], q: '', src: 'all', cols: [], fmt: 'all', year: '', tag: '', sort: 'recommended', working: true, shown: DCH_FULL, pick: null, panel: '', loading: !!o.later, opener: document.activeElement };
    const host = document.createElement('div'); host.id = 'chooserHost';
    host.innerHTML = `<div class="dch-bg"><div class="dch" role="dialog" aria-modal="true" aria-label="${esc(o.title || 'Choose a deck')}">
        <div class="dch-head"><h2>${esc(o.title || 'Choose a deck')}</h2><button type="button" class="btn" onclick="closeDeckChooser()" aria-label="Close">✕ Close</button></div>
        <div class="dch-tools"><input type="search" id="dchQ" placeholder="Search deck, commander, set or card" aria-label="Search decks" oninput="dchSet('q', this.value)"><div id="dchFilters"></div></div>
        <div class="dch-main"><div class="dch-list" id="dchList"></div><aside class="dch-prev" id="dchPrev" aria-live="polite"></aside></div>
    </div></div>`;
    document.body.appendChild(host);
    host.querySelector('.dch-bg').addEventListener('click', e => { if (e.target === e.currentTarget) closeDeckChooser(); });
    const cur = DCH.items.find(x => x.value === o.value); if (cur) DCH.pick = cur.ref;
    dchRender();
    if (cur) dchPreview(cur.ref);
    if (!isPhone()) $('dchQ').focus();
    if (o.later) o.later().then(more => {
        if (!DCH || DCH.o !== o) return;
        const have = new Set(DCH.items.map(x => x.ref));
        DCH.items = DCH.items.concat(more.filter(x => !have.has(x.ref))); DCH.loading = false;
        const c = !DCH.pick && DCH.items.find(x => x.value === o.value); if (c) { DCH.pick = c.ref; dchPreview(c.ref); }
        dchRender();
    }).catch(() => { if (DCH) { DCH.loading = false; dchRender(); } });
    // saved decks' cards power the card search and tile art
    const ids = []; (o.items || []).forEach(x => { if (x.lead && !CARDS.get(x.lead)) ids.push(x.lead); });
    if (ids.length) cardsByIds(ids.slice(0, 150)).then(() => { if (DCH && DCH.o === o) dchList(); }).catch(() => {});
}
function closeDeckChooser() {
    const h = document.getElementById('chooserHost'); if (h) h.remove();
    const back = DCH && DCH.opener; DCH = null;
    if (back && back.isConnected && back.focus) back.focus();
}
function dchSet(k, v) { if (!DCH) return; DCH[k] = v; DCH.shown = DCH_FULL; if (k === 'q') dchList(); else dchRender(); }
function dchCol(c) { const i = DCH.cols.indexOf(c); if (i >= 0) DCH.cols.splice(i, 1); else DCH.cols = c === 'C' ? ['C'] : DCH.cols.filter(x => x !== 'C').concat(c); DCH.shown = DCH_FULL; dchRender(); }
function dchInSource(x, src, favs, recents) {
    if (src === 'all') return true;
    if (src === 'fav') return favs.includes(x.ref);
    if (src === 'recent') return recents.includes(x.ref);
    return x.source === src;
}
function dchFiltered() {
    const favs = dchFavs(), recents = dchRecents(), tags = dchTags(), words = DCH.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const list = DCH.items.filter(x => {
        if (DCH.working && x.source === 'library' && !x.ready) return false;
        if (!dchInSource(x, DCH.src, favs, recents)) return false;
        if (DCH.fmt !== 'all' && x.format !== DCH.fmt) return false;
        if (DCH.year && x.year !== DCH.year) return false;
        if (DCH.tag && !(tags[x.ref] || []).includes(DCH.tag)) return false;
        if (DCH.cols.length) {
            const cols = x.colors(); if (!cols) return false;
            if (DCH.cols.includes('C') ? cols.length : !DCH.cols.every(c => cols.includes(c))) return false;
        }
        if (words.length) {
            if (x._hay === undefined) x._hay = `${x.name} ${x.cmdr || ''} ${x.set || ''} ${x.year || ''} ${x.who || ''} ${x.kind || ''} ${x.text()}`.toLowerCase();
            const hay = `${x._hay} ${(tags[x.ref] || []).join(' ').toLowerCase()}`;
            if (!words.every(w => hay.includes(w))) return false;
        }
        return true;
    });
    // favorites stay on top under every order
    const rank = x => (favs.includes(x.ref) ? 0 : 1);
    const recent = x => { const i = recents.indexOf(x.ref); return i < 0 ? 99 : i; };
    const order = DCH.src === 'recent' ? (a, b) => recent(a) - recent(b)
        : DCH.sort === 'name' ? (a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name)
            : DCH.sort === 'newest' ? (a, b) => rank(a) - rank(b) || String(b.year || '').localeCompare(String(a.year || ''))
                : (a, b) => rank(a) - rank(b) || recent(a) - recent(b);
    return list.map((x, i) => [x, i]).sort((a, b) => order(a[0], b[0]) || a[1] - b[1]).map(p => p[0]);
}
function dchRender() {
    if (!DCH) return;
    const favs = dchFavs(), recents = dchRecents(), tags = dchTags();
    const count = k => DCH.items.filter(x => dchInSource(x, k, favs, recents) && !(DCH.working && x.source === 'library' && !x.ready)).length;
    const chip = (on, click, label, extra = '') => `<button type="button" class="chip${on ? ' on' : ''}" aria-pressed="${on}" onclick="${click}"${extra}>${label}</button>`;
    const fmts = [...new Set(DCH.items.map(x => x.format))];
    const years = [...new Set(DCH.items.map(x => x.year).filter(Boolean))].sort().reverse();
    const tagList = [...new Set(DCH.items.flatMap(x => tags[x.ref] || []))].sort();
    const special = (DCH.o.special || []).map(s => s === 'surprise' ? `<button type="button" class="btn gold" onclick="dchPickValue({ value: 'random', name: 'Random playable deck' })" title="A new deck is built every game">🎲 Surprise me (new deck every game)</button>`
        : s === 'commander' ? `<button type="button" class="btn" onclick="dchPanel('commander')">👑 Pick a commander</button>`
            : `<button type="button" class="btn" onclick="dchPanel('paste')">📋 Paste a list</button>`).join('');
    $('dchFilters').innerHTML = `
        <div class="dch-row">${special}<button type="button" class="btn" onclick="dchRandom()" title="Pick one at random from the decks shown">🔀 Random from these</button></div>
        <div class="chips dch-srcs" role="group" aria-label="Where the deck comes from">${DCH_SOURCES.filter(([k]) => k === 'all' || k === DCH.src || count(k)).map(([k, label]) => chip(DCH.src === k, `dchSet('src','${k}')`, `${label} <small>${count(k)}</small>`)).join('')}</div>
        <div class="dch-row">
            <div class="chips" role="group" aria-label="Colors">${['W', 'U', 'B', 'R', 'G', 'C'].map(c => chip(DCH.cols.includes(c), `dchCol('${c}')`, `<span class="pip ${c}"></span>`, ` aria-label="${c === 'C' ? 'Colorless' : c}"`)).join('')}</div>
            ${fmts.length > 1 ? `<select aria-label="Format" onchange="dchSet('fmt', this.value)"><option value="all">Any format</option>${fmts.map(f => `<option value="${f}"${DCH.fmt === f ? ' selected' : ''}>${DCH_FMT[f] || f}</option>`).join('')}</select>` : ''}
            ${years.length > 1 ? `<select aria-label="Year" onchange="dchSet('year', this.value)"><option value="">Any year</option>${years.map(y => `<option${DCH.year === y ? ' selected' : ''}>${y}</option>`).join('')}</select>` : ''}
            ${tagList.length ? `<select aria-label="Tag" onchange="dchSet('tag', this.value)"><option value="">Any tag</option>${tagList.map(t => `<option${DCH.tag === t ? ' selected' : ''} value="${esc(t)}">🏷️ ${esc(t)}</option>`).join('')}</select>` : ''}
            <select aria-label="Sort" onchange="dchSet('sort', this.value)">${[['recommended', 'Favorites and recent first'], ['name', 'Name A to Z'], ['newest', 'Newest first']].map(([k, l]) => `<option value="${k}"${DCH.sort === k ? ' selected' : ''}>${l}</option>`).join('')}</select>
            ${DCH.items.some(x => x.source === 'library') ? `<label class="note dch-check"><input type="checkbox"${DCH.working ? ' checked' : ''} onchange="dchSet('working', this.checked)"> Library: fully working only</label>` : ''}
        </div>`;
    dchList();
}
function dchTile(x, favs) {
    const cols = x.colors() || [], art = x.art ? x.art() : (x.artName ? dchArt[x.artName] || '' : '');
    const bar = cols.length > 1 ? `linear-gradient(90deg, ${cols.map(c => `var(--mana-${c})`).join(', ')})` : `var(--mana-${cols[0] || 'C'})`;
    const probs = x.problems();
    const badge = { official: '🏷️ Precon', verified: '✅ Verified', starter: '🎁 Starter', built: '🛠️ Built', imported: '📥 Imported', library: '📚 Library', other: `👥 ${esc(x.who || '')}`, theme: '🎨 Theme' }[x.source] || '';
    const sub = x.cmdr && x.cmdr !== x.name ? x.cmdr : x.set ? `${x.set}${x.year ? ` · ${x.year}` : ''}` : x.desc || '';
    const fav = favs.includes(x.ref);
    return `<div class="dch-tile${DCH.pick === x.ref ? ' is-sel' : ''}" style="--dk:${bar}" data-ref="${esc(x.ref)}">
        <button type="button" class="dch-open" onclick="dchPreview(this.parentNode.dataset.ref)" ondblclick="dchUse()" aria-pressed="${DCH.pick === x.ref}">
            <span class="dch-art"${art ? ` style="background-image:url('${esc(art)}')"` : ''} aria-hidden="true"></span>
            <span class="dch-body"><strong>${esc(x.name)}</strong><small>${esc(sub)}</small>
            <span class="dch-meta"><span class="dk-pips" aria-label="Colors: ${cols.join('') || 'none'}">${cols.map(c => `<i style="background:var(--mana-${c})"></i>`).join('')}</span><small>${badge}${x.bad ? ` · ⚠ ${x.bad} not working` : ''}${probs.length ? ` · ⚠ ${probs.length} to fix` : ''}</small></span></span>
        </button>
        <button type="button" class="dch-star${fav ? ' on' : ''}" aria-pressed="${fav}" aria-label="${fav ? 'Remove from' : 'Add to'} favorites" onclick="dchStar(this.parentNode.dataset.ref)">${fav ? '★' : '☆'}</button>
    </div>`;
}
function dchList() {
    const el = document.getElementById('dchList'); if (!el || !DCH) return;
    if (DCH.panel) return;
    const list = dchFiltered(), favs = dchFavs(), shown = list.slice(0, DCH.shown);
    el.innerHTML = `<p class="note dch-count">${list.length} deck${list.length === 1 ? '' : 's'}${DCH.loading ? ' · loading precons…' : ''}</p>
        <div class="dch-grid">${shown.map(x => dchTile(x, favs)).join('')}</div>
        ${list.length ? '' : '<p class="note">No deck matches. Clear the search or a filter.</p>'}
        ${list.length > DCH.shown ? `<button type="button" class="btn dch-more" onclick="DCH.shown += ${DCH_FULL}; dchList()">Show more (${list.length - DCH.shown} left)</button>` : ''}`;
    dchLoadArt(shown);
}
// Commander pictures for the verified lists, a batch at a time (only the tiles on screen)
async function dchLoadArt(shown) {
    const want = shown.map(x => x.artName).filter(n => n && !dchArtAsked.has(n));
    if (!want.length) return;
    want.forEach(n => dchArtAsked.add(n));
    try {
        const rows = await resolveDeckCards(want.map(name => ({ name, n: 1 })));
        rows.forEach((r, i) => { if (r.card) dchArt[want[i]] = r.card.imgS || r.card.img || ''; });
        dchList();
    } catch (e) { want.forEach(n => dchArtAsked.delete(n)); }
}
function dchStar(ref) { dchFav(ref); dchRender(); if (DCH.pick === ref) dchPreview(ref); }
function dchRandom() {
    const list = dchFiltered(); if (!list.length) { toast('No deck matches those filters.'); return; }
    const x = list[Math.floor(Math.random() * list.length)];
    DCH.shown = Math.max(DCH.shown, list.indexOf(x) + 1);
    dchPreview(x.ref);
    const t = [...document.querySelectorAll('.dch-tile')].find(e => e.dataset.ref === x.ref); if (t) t.scrollIntoView({ block: 'nearest' });
}

// ---------------- preview ----------------
const DCH_TYPES = [['Creature', 'Creatures'], ['Planeswalker', 'Planeswalkers'], ['Instant', 'Instants'], ['Sorcery', 'Sorceries'], ['Artifact', 'Artifacts'], ['Enchantment', 'Enchantments'], ['Battle', 'Battles'], ['Land', 'Lands']];
const dchTypeOf = c => (/\bLand\b/.test(c.type) ? 'Land' : (DCH_TYPES.find(([t]) => new RegExp(`\\b${t}\\b`).test(c.type)) || ['Artifact'])[0]);
function dchListHTML(entries) {
    const curve = [0, 0, 0, 0, 0, 0, 0, 0];
    let missing = 0, total = 0;
    entries.forEach(e => {
        total += e.n;
        if (!/\bLand\b/.test(e.card.type)) curve[Math.min(7, Math.max(0, Math.round(e.card.cmc || 0)))] += e.n;
        if (!isBasic(e.card) && rulesFor(e.card).support !== 'full') missing += e.n;
    });
    const max = Math.max(1, ...curve);
    const groups = DCH_TYPES.map(([t, label]) => {
        const g = entries.filter(e => !e.cmd && dchTypeOf(e.card) === t).sort((a, b) => (a.card.cmc || 0) - (b.card.cmc || 0) || a.card.name.localeCompare(b.card.name));
        return g.length ? `<h4>${label} (${g.reduce((a, e) => a + e.n, 0)})</h4><ul>${g.map(e => `<li>${e.n > 1 ? `${e.n} ` : ''}${esc(e.card.name)}${!isBasic(e.card) && rulesFor(e.card).support !== 'full' ? ' <span class="warn" title="Not fully automated">⚠</span>' : ''}</li>`).join('')}</ul>` : '';
    }).join('');
    const cmds = entries.filter(e => e.cmd);
    return `<p class="note">${total} cards · ${missing ? `<span class="warn">⚠ ${missing} not fully automated</span>` : '<span class="ok">✓ every card is automated</span>'}</p>
        ${cmds.length ? `<p class="note">👑 ${cmds.map(e => esc(e.card.name)).join(' and ')}</p>` : ''}
        <div class="dch-curve" role="img" aria-label="Mana curve, costs 0 to 7 or more: ${curve.join(', ')}">${curve.map((n, i) => `<span><i style="height:${Math.round((n / max) * 100)}%"></i><b>${i === 7 ? '7+' : i}</b></span>`).join('')}</div>
        <div class="dch-cards">${groups}</div>`;
}
async function dchPreview(ref) {
    if (!DCH) return;
    if (DCH.panel) { DCH.panel = ''; }
    const x = DCH.items.find(y => y.ref === ref); if (!x) return;
    DCH.pick = ref; dchList();
    const el = $('dchPrev'), tags = dchTags()[ref] || [], fav = dchFavs().includes(ref), probs = x.problems();
    el.classList.add('open');
    el.innerHTML = `<div class="dch-prev-head"><h3>${esc(x.name)}</h3><button type="button" class="btn small dch-back" onclick="$('dchPrev').classList.remove('open')">✕</button></div>
        <div class="dch-row"><button type="button" class="btn primary" id="dchUseBtn" onclick="dchUse()">✔ Use this deck</button>
            <button type="button" class="btn small" onclick="dchStar(DCH.pick)">${fav ? '★ Favorite' : '☆ Favorite'}</button></div>
        ${x.desc ? `<p class="note">${esc(x.desc)}</p>` : ''}
        ${x.set ? `<p class="note">${esc(x.set)}${x.year ? ` · ${x.year}` : ''} · ${esc(x.kind || '')}</p>` : ''}
        ${probs.length ? `<p class="warn">⚠ ${probs.slice(0, 3).map(esc).join('<br>')}</p>` : ''}
        <div class="dch-tags">${tags.map(t => `<button type="button" class="chip on" onclick="dchUntag(this.dataset.t)" data-t="${esc(t)}" title="Remove this tag">🏷️ ${esc(t)} ✕</button>`).join('')}
            <input type="text" id="dchTagIn" maxlength="24" placeholder="Add a tag (folder)" aria-label="Add a tag" onkeydown="if (event.key === 'Enter') dchTag()"><button type="button" class="btn small" onclick="dchTag()">Add</button></div>
        <div id="dchCardsBox">${x.load ? '<p class="loading">Loading the cards…</p>' : '<p class="note">This deck is built fresh from live card data when the game starts.</p>'}</div>`;
    if (!x.load) return;
    try {
        const entries = x._entries || (x._entries = await x.load());
        if (DCH && DCH.pick === ref && !DCH.panel) $('dchCardsBox').innerHTML = entries.length ? dchListHTML(entries) : '<p class="note">No cards to show.</p>';
    } catch (e) { if (DCH && DCH.pick === ref && $('dchCardsBox')) $('dchCardsBox').innerHTML = `<p class="warn">Couldn't load the cards: ${esc(e.message)}</p>`; }
}
function dchTag() {
    const v = ($('dchTagIn').value || '').trim(); if (!v || !DCH.pick) return;
    const t = dchTags(); t[DCH.pick] = [...new Set([...(t[DCH.pick] || []), v])]; store.set('deckTags', t);
    const ref = DCH.pick; dchRender(); dchPreview(ref);
}
function dchUntag(v) {
    const t = dchTags(), ref = DCH.pick; t[ref] = (t[ref] || []).filter(x => x !== v); if (!t[ref].length) delete t[ref]; store.set('deckTags', t);
    if (DCH.tag === v) DCH.tag = '';
    dchRender(); dchPreview(ref);
}
function dchUse() { const x = DCH && DCH.items.find(y => y.ref === DCH.pick); if (x) dchPickValue(x); }
async function dchPickValue(x) {
    const o = DCH && DCH.o; if (!o) return;
    if (x.ref) dchRecent(x.ref);
    closeDeckChooser();
    try { await o.onPick(x); } catch (e) { console.error(e); toast(`Couldn't use that deck: ${e.message || e}`); }
}

// ---------------- commander and pasted list ----------------
function dchPanel(kind) {
    DCH.panel = kind;
    const el = $('dchList');
    el.innerHTML = kind === 'commander'
        ? `<button type="button" class="btn small" onclick="dchPanel('')">← Back to decks</button>
            <p class="note">Any commander EDHREC has decks for. "Face" plays its average deck; "Random build" draws a new one from the cards EDHREC players use with it.</p>
            <div class="dch-row"><input type="search" id="cmdFind" list="cmdSuggest" placeholder="Type a commander's name" aria-label="Commander to face" oninput="suggestCommanders(this.value)" onkeydown="if (event.key === 'Enter') dchCommander()"><datalist id="cmdSuggest"></datalist>
                <button type="button" class="btn" onclick="dchCommander()">👑 Face this commander</button><button type="button" class="btn" onclick="dchCommander(true)">🎲 Random build</button></div>
            <p class="note" id="cmdFindNote"></p><h3>Trending this week</h3><div class="dch-row" id="dchTrend"><span class="loading">Loading…</span></div>`
        : kind === 'paste'
            ? `<button type="button" class="btn small" onclick="dchPanel('')">← Back to decks</button>
                <p class="note">Paste any list (Moxfield <strong>Export → Copy</strong>, MTGA or plain text). The computer plays it, so it's free. Cards the game can't run yet become basic lands of its colors.</p>
                <textarea id="oppText" rows="12" spellcheck="false" aria-label="Opponent's decklist">${esc(DCH.o.pasteText || '')}</textarea>
                <div class="dch-row"><button type="button" class="btn primary" onclick="dchPaste()">Use this deck</button><span class="note" id="oppTextNote"></span></div>` : '';
    if (!kind) { dchList(); return; }
    if (kind === 'commander') loadTrendingCommanders().then(cmds => {
        if ($('dchTrend')) $('dchTrend').innerHTML = cmds.map(c => `<button type="button" class="chip" data-slug="${esc(c.slug)}" data-name="${esc(c.name)}" onclick="dchPickValue({ value: 'c|' + this.dataset.slug + '|' + this.dataset.name, name: this.dataset.name })">👑 ${esc(c.name)}</button>`).join('');
    }).catch(() => { if ($('dchTrend')) $('dchTrend').innerHTML = '<span class="note">EDHREC is unavailable right now.</span>'; });
}
async function dchCommander(random) {
    const name = $('cmdFind').value.trim(); if (!name) return;
    $('cmdFindNote').textContent = 'Looking for its EDHREC deck...';
    const slug = edhrecSlug(name);
    try {
        const res = await fetch(`${EDH}/average-decks/${slug}.json`);
        if (!res.ok) throw new Error();
        dchPickValue({ value: `${random ? 'cr' : 'c'}|${slug}|${name}`, name });
    } catch (e) { if ($('cmdFindNote')) $('cmdFindNote').textContent = `EDHREC has no deck for "${name}". Check the spelling (pick from the suggestions).`; }
}
async function dchPaste() {
    const text = $('oppText').value; $('oppTextNote').textContent = 'Reading the list...';
    try {
        const gen = await listToOppDeck(text, DCH.o.format === 'commander' ? 'commander' : null);
        dchPickValue({ value: 'list', name: gen.name, text, gen });
    } catch (e) { if ($('oppTextNote')) $('oppTextNote').textContent = e.message; }
}

// ---------------- every other deck drop-down ----------------
// The drop-down stays (the screen's own code reads it); it is hidden behind a button that opens the chooser with the same choices.
const DCH_SELECTS = /^(campDeck|wdMine|plMine|chalDeck|drFrom|liveDeck|liveBot\d|pcSel|labOpp)$/;
function dchSelectLabel(sel) { const o = sel.options[sel.selectedIndex]; return o ? o.textContent.trim() : 'Choose a deck'; }
function dchEnhance(sel) {
    let btn = sel.nextElementSibling;
    if (!btn || !btn.classList.contains('dch-trigger')) {
        btn = document.createElement('button'); btn.type = 'button'; btn.className = 'btn dch-trigger';
        btn.onclick = () => dchOpenSelect(sel.id);
        sel.addEventListener('change', () => dchEnhance(sel));
        sel.after(btn); sel.classList.add('dch-hidden'); sel.tabIndex = -1; sel.setAttribute('aria-hidden', 'true');
    }
    const label = `🗂️ ${dchSelectLabel(sel)} ▾`;
    if (btn.textContent !== label) btn.textContent = label;
    btn.setAttribute('aria-label', `${sel.getAttribute('aria-label') || 'Deck'}: ${dchSelectLabel(sel)}. Change`);
}
async function dchOpenSelect(id) {
    const sel = document.getElementById(id); if (!sel) return;
    const opts = [...sel.options].map(o => ({ value: o.value, label: o.textContent.trim() }));
    let pl = null, names = {};
    if (opts.some(o => /^(pc:|wd:|p\|)/.test(o.value) || /pcSel|wdMine/.test(id))) {
        try { pl = await loadPreconList(); await loadPreconReady(); names = await setNames(); if (!dchColorData) dchColorData = await (await fetch('spellslinger/data/precon-colors.json')).json(); } catch (e) { dchColorData = dchColorData || {}; }
    }
    const byFile = new Map((pl || []).map(p => [p.file, p]));
    const items = [], special = [];
    opts.forEach(o => {
        const v = o.value; let m, item = null;
        if (/^\d+$/.test(v) || (m = /^saved:(\d+)$/.exec(v))) { const i = Number(m ? m[1] : v), d = profile.decks[i]; if (d) item = dchSavedItem(accounts.current, d, i, v); }
        else if ((m = /^s\|[^|]*\|(\d+)$/.exec(v))) { const d = profile.decks[Number(m[1])]; if (d) item = dchSavedItem(accounts.current, d, Number(m[1]), v); }
        else if ((m = /^v[:|](.+)$/.exec(v))) { const x = VERIFIED_DECKS.find(y => y.key === m[1]); if (x) item = dchVerifiedItem(x, v); }
        else { const p = byFile.get(v.replace(/^(pc:|wd:|p\|)/, '')); if (p) item = dchLibraryItem(p, names, v); }
        if (!item) item = { ref: `o:${id}:${v}`, value: v, name: o.label, format: 'commander', source: 'choice', desc: '', colors: () => [], problems: () => [], text: () => '', load: null };
        items.push(item);
    });
    // the online lobby can borrow every ready-made deck, not just the ones listed in the drop-down
    if (id === 'liveDeck') VERIFIED_DECKS.forEach(v => { if (!items.some(x => x.value === `v:${v.key}`)) items.push(dchVerifiedItem(v, `v:${v.key}`)); });
    openDeckChooser({
        title: sel.getAttribute('aria-label') || (/liveBot/.test(id) ? 'Computer player’s deck' : 'Choose a deck'), items, value: sel.value, special,
        onPick: x => {
            const s = document.getElementById(id); if (!s) return;
            if (![...s.options].some(o => o.value === x.value)) s.add(new Option(x.name, x.value));
            s.value = x.value; s.dispatchEvent(new Event('change', { bubbles: true })); dchEnhance(s);
        }
    });
}
function dchScan() { document.querySelectorAll('select[id]').forEach(s => { if (DCH_SELECTS.test(s.id)) dchEnhance(s); }); }
if (typeof document !== 'undefined' && typeof MutationObserver !== 'undefined' && document.body) {
    new MutationObserver(muts => {
        if (muts.some(m => m.type === 'childList' && !(m.target.classList && m.target.classList.contains('dch-trigger')))) dchScan();
    }).observe(document.body, { childList: true, subtree: true });
    dchScan();
    // Escape closes the chooser only, not the window under it
    window.addEventListener('keydown', e => { if (e.key === 'Escape' && DCH) { e.stopImmediatePropagation(); e.preventDefault(); closeDeckChooser(); } }, true);
}
