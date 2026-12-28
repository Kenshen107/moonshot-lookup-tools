// =====================================================================
// Views, packs, collection and decks
// =====================================================================
const VIEWS = ['home', 'packs', 'decks', 'play', 'precons', 'draft', 'welcome', 'shop', 'dist', 'rules'];
const PLAY_SUBVIEWS = ['play', 'precons', 'draft', 'welcome'];
const MORE_VIEWS = [['shop', '🏪 Shop'], ['dist', '📦 Distributor'], ['rules', '📖 Rules']];
function showView(v) {
    closeSheet();
    if (profile && !modeAllows(v)) { toast(`${$(`tab-${v}`) ? $(`tab-${v}`).textContent.trim() : v} isn't in ${MODES[modeKey()].name} mode. Use the mode buttons at the top.`); v = 'home'; }
    VIEWS.forEach(k => {
        $(`view-${k}`).classList.toggle('hidden', k !== v);
        const tab = $(`tab-${k}`);
        if (tab) tab.setAttribute('aria-selected', String(k === v || (k === 'play' && PLAY_SUBVIEWS.includes(v))));
    });
    const homeVid = document.querySelector('#view-home .al-hero-video');
    if (homeVid) { try { if (v === 'home') homeVid.play().catch(() => {}); else homeVid.pause(); } catch (e) {} }
    if (v === 'home' && typeof window.__wakeLobbyMotes === 'function') window.__wakeLobbyMotes();
    document.querySelectorAll('.bottom-nav [data-v]').forEach(b => { const on = b.dataset.v === v || (b.dataset.v === 'play' && PLAY_SUBVIEWS.includes(v)) || (b.dataset.v === 'more' && MORE_VIEWS.some(([k]) => k === v)); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    if (v === 'welcome') renderWelcomeView();
    if (v === 'precons') renderPreconLibrary();
    if (v === 'home') renderHome();
    if (v === 'packs') renderPacksView();
    if (v === 'decks') { if (!editing) renderDeckPicker(); }
    if (v === 'play') renderPlayView();
    if (v === 'rules') renderRulesView();
    if (v === 'shop') renderShop();
    if (v === 'dist') renderDist();
    if (v === 'campaign') renderAscent();
    if (v === 'draft') renderDraft();
    try { history.replaceState(null, '', `#${v}`); } catch (e) { /* fine */ }
}

function ensureProfile() {
    if (!profile) {
        profile = { coins: START_COINS, freePacks: 3, collection: {}, decks: [], wins: 0, losses: 0, packs: 0, created: todayISO(), mode: 'campaign', bucket: 'main', stash: { sandbox: sandboxStart() } };
    }
    upgradeProfile(profile);
    saveProfile();
    renderCoins();
}

// How much of Magic the game can run: every paper card (one per name, from Scryfall) through rulesFor.
// Measured after each rules round with the coverage test; update these numbers when it's rerun.
const CARD_COVERAGE = { measured: '2026-12-28', total: 34577, full: 20033, partial: 11329, none: 3215, top1000: { full: 977, partial: 17, none: 6 } };
function coverageHTML() {
    const c = CARD_COVERAGE, pct = n => Math.round(100 * n / c.total), play = c.full + c.partial;
    const seg = (n, cls, label) => `<span class="cov-seg ${cls}" style="width:${(100 * n / c.total).toFixed(2)}%" title="${label}: ${n.toLocaleString()} cards (${pct(n)}%)"></span>`;
    return `<div class="cov-head"><strong>🃏 ${play.toLocaleString()} of ${c.total.toLocaleString()} Magic cards are playable</strong> <span class="note">(${pct(play)}%)</span></div>
        <div class="cov-bar" role="img" aria-label="${c.full.toLocaleString()} cards fully automated, ${c.partial.toLocaleString()} partly, ${c.none.toLocaleString()} not yet">${seg(c.full, 'cov-full', 'Automated')}${seg(c.partial, 'cov-part', 'Partly')}${seg(c.none, 'cov-none', 'Not yet')}</div>
        <div class="cov-legend note"><span><span class="cov-dot cov-full"></span>Automated <strong>${c.full.toLocaleString()}</strong> (${pct(c.full)}%)</span><span><span class="cov-dot cov-part"></span>Partly <strong>${c.partial.toLocaleString()}</strong> (${pct(c.partial)}%)</span><span><span class="cov-dot cov-none"></span>Not yet <strong>${c.none.toLocaleString()}</strong> (${pct(c.none)}%)</span></div>
        <div class="note">Of the 1,000 most-played Commander cards, <strong>${c.top1000.full}</strong> are fully automated and <strong>${c.top1000.full + c.top1000.partial}</strong> are playable. Counted over every paper card on ${c.measured}.</div>`;
}
// ---- Daily Quests & Mastery Road (#4) + Home Featured Deck Showcase (#1) ----
const DAILY_QUEST_DEFS = [
    { id: 'play1', icon: '⚔️', title: 'Play a match', kind: 'games', goal: 1, coins: 100, xp: 40 },
    { id: 'win1', icon: '🏆', title: 'Win a duel or pod', kind: 'wins', goal: 1, coins: 150, xp: 60 },
    { id: 'pack1', icon: '🎴', title: 'Crack a booster pack', kind: 'packs', goal: 1, coins: 80, xp: 30 },
    { id: 'deck1', icon: '🗂️', title: 'Tune or build a deck', kind: 'decks', goal: 1, coins: 100, xp: 35 }
];
function ensureDailyQuests() {
    const day = typeof todayISO === 'function' ? todayISO() : new Date().toISOString().slice(0, 10);
    if (!profile.daily || profile.daily.day !== day) {
        profile.daily = { day, prog: { games: 0, wins: 0, packs: 0, decks: 0 }, claimed: {} };
    }
    if (typeof profile.masteryXp !== 'number') profile.masteryXp = (profile.wins || 0) * 35 + Object.keys(profile.collection || {}).length;
    return profile.daily;
}
function questProgress(kind, delta = 1) {
    if (typeof profile === 'undefined' || !profile) return;
    const d = ensureDailyQuests();
    d.prog[kind] = (d.prog[kind] || 0) + delta;
    profile.masteryXp = (profile.masteryXp || 0) + (kind === 'wins' ? 25 : kind === 'games' ? 10 : 5) * delta;
    if (typeof saveProfile === 'function') saveProfile();
    if ($('homeQuests') && !$('view-home').classList.contains('hidden')) renderHomeQuests();
}
function claimDailyQuest(id) {
    const d = ensureDailyQuests();
    const q = DAILY_QUEST_DEFS.find(x => x.id === id);
    if (!q || d.claimed[id] || (d.prog[q.kind] || 0) < q.goal) return;
    d.claimed[id] = true;
    profile.coins = (profile.coins || 0) + q.coins;
    profile.masteryXp = (profile.masteryXp || 0) + q.xp;
    if (typeof saveProfile === 'function') saveProfile();
    if (typeof updateCoins === 'function') updateCoins();
    if (typeof sfx === 'function') sfx('coin');
    toast(`Quest complete! +${q.coins} coins · +${q.xp} Mastery XP`);
    renderHome();
}
function homeJumpIn(idx) {
    const d = profile.decks[idx];
    if (!d) { showView('play'); return; }
    showView('play');
    const sel = $('playDeck');
    if (sel) { sel.value = String(idx); renderPlayView(); }
    if (d.format === 'commander' || d.format === 'modern') {
        playQuickMatch();
    }
}
const HOME_SCENES = [
    { id: 'sanctum', label: '🌌 Sanctum', poster: 'art/site/aether-hero.webp', video: 'art/site/aether-hero-loop.mp4' },
    { id: 'winter', label: '❄️ Frost-Core', poster: 'art/site/hero-winter.webp', video: 'art/site/hero-winter-loop.mp4' },
    { id: 'spring', label: '🌿 Verdant', poster: 'art/site/hero-spring.webp', video: 'art/site/hero-spring-loop.mp4' },
    { id: 'autumn', label: '🍂 Ember', poster: 'art/site/hero-autumn.webp', video: 'art/site/hero-autumn-loop.mp4' },
    { id: 'championship', label: '🏆 Arena', poster: 'art/site/hero-championship.webp', video: 'art/site/hero-championship-loop.mp4' }
];
function applyHomeScene(id) {
    const sc = HOME_SCENES.find(s => s.id === id) || HOME_SCENES[0];
    const vid = document.querySelector('#view-home .al-hero-video');
    if (vid && vid.dataset.scene !== sc.id) {
        vid.dataset.scene = sc.id;
        vid.poster = sc.poster;
        const src = vid.querySelector('source');
        if (src) src.src = sc.video; else vid.src = sc.video;
        vid.load();
        vid.play().catch(() => {});
    }
    const btn = $('homeSceneBtn');
    if (btn) btn.textContent = sc.label;
}
function homeCycleScene() {
    const cur = store.get('homeScene', 'sanctum');
    const idx = HOME_SCENES.findIndex(s => s.id === cur);
    const next = HOME_SCENES[(idx + 1) % HOME_SCENES.length];
    store.set('homeScene', next.id);
    applyHomeScene(next.id);
    toast(`Lobby Sanctum: ${next.label}`);
}
function homePrimaryPlay() {
    const m = modeKey();
    if (m === 'campaign') { showView('campaign'); return; }
    if (m === 'shop') { showView('shop'); return; }
    if (!profile.decks.length) { preconPicker(); return; }
    showView('play');
}
function homeCycleDeck() {
    if (!profile.decks.length) { preconPicker(); return; }
    if (profile.decks.length === 1) { showView('decks'); return; }
    const cur = Math.max(0, Math.min(profile.decks.length - 1, Number(store.get('lastDeckIdx', 0)) || 0));
    const next = (cur + 1) % profile.decks.length;
    store.set('lastDeckIdx', next);
    renderHomeShowcase();
}
function homeAboutModal() {
    const cov = typeof coverageHTML === 'function' ? coverageHTML() : '';
    showModal(`<div class="al-about-modal">
        <h2>✨ About Spellslinger Duels</h2>
        <p class="note" style="margin-bottom:10px;">100% free browser TCG with no paywalls. Plays real turns: untap, draw, mana, summoning sickness, combat with attackers &amp; blockers, stack responses, Commander damage &amp; tax, and automated card-text parsing.</p>
        <ol class="home-steps" style="margin:10px 0;">
            <li><span class="hs-n">1</span><div><strong>Packs</strong><span>Spend free coins on packs from any set with real MTGJSON odds.</span></div></li>
            <li><span class="hs-n">2</span><div><strong>Decks &amp; Lab</strong><span>Build Modern (60) or Commander (100), import Moxfield/Archidekt lists, or grab a free Starter Precon.</span></div></li>
            <li><span class="hs-n">3</span><div><strong>Play</strong><span>Duel themed AI bots, 4-player Commander pods, or friends online on our Private Server with hidden hands.</span></div></li>
            <li><span class="hs-n">4</span><div><strong>Shop Simulator</strong><span>Switch modes anytime to run a card shop, haggle with customers, and chase serialized pulls.</span></div></li>
        </ol>
        ${cov ? `<div style="margin:12px 0;"><strong style="font-size:0.86rem;">📚 Card library coverage</strong><div class="coverage" style="margin-top:6px;">${cov}</div></div>` : ''}
        <div class="row" style="gap:8px; margin-top:12px; flex-wrap:wrap;">
            <a class="btn small" href="https://discord.gg/cQdamztpV3" target="_blank" rel="noopener">💬 Join Discord</a>
            <a class="btn small" href="https://www.patreon.com/Spellslinger_Duels" target="_blank" rel="noopener">❤️ Support on Patreon</a>
            <button type="button" class="btn small" onclick="closeModal(); showView('rules');">📖 Rules</button>
            <button type="button" class="btn primary small" style="margin-left:auto;" onclick="closeModal()">Close</button>
        </div>
    </div>`);
}
function renderHomeShowcase() {
    const el = $('homeDeckShowcase'); if (!el) return;
    const m = modeKey();
    const fanHTML = (centerArt) => `<div class="al-fan">
        <img src="spellslinger/art/sleeves/storm-coil.webp" alt="">
        <img src="${centerArt || 'spellslinger/art/sleeves/aether-core.webp'}" alt="">
        <img src="spellslinger/art/sleeves/celestial-astrolabe.webp" alt="">
    </div>`;
    if (m === 'shop') {
        const cash = typeof usd === 'function' ? usd(profile.usd || 0) : `$${(profile.usd || 0).toFixed(2)}`;
        el.innerHTML = `<div class="al-deck-head">
                <span class="al-deck-lbl">SHOP SIMULATOR · DAY ${profile.shopDay || 1}</span>
                <button type="button" class="al-swap-btn" onclick="showView('dist')">Distributor ›</button>
            </div>
            <div class="al-deck-body">
                ${fanHTML('spellslinger/art/ui/pack-collector.png')}
                <div class="al-deck-meta">
                    <h3>Your Card Shop</h3>
                    <p>Stock display cases, grade hits &amp; haggle with buyers</p>
                    <div class="al-deck-tags">
                        <span class="al-badge al-badge-gold">💵 ${esc(cash)}</span>
                        <span class="al-badge al-badge-green">🪙 ${(profile.coins || 0).toLocaleString()}</span>
                    </div>
                </div>
            </div>`;
        return;
    }
    if (!profile.decks.length) {
        const freeN = profile.freePacks || 0;
        el.innerHTML = `<div class="al-deck-head">
                <span class="al-deck-lbl">BEGIN YOUR JOURNEY · FREE STARTER</span>
                <button type="button" class="al-swap-btn" onclick="preconPicker()">Choose Deck ▾</button>
            </div>
            <div class="al-deck-body">
                ${fanHTML('')}
                <div class="al-deck-meta">
                    <h3>Claim Your Starter</h3>
                    <p>Free 60-card or Commander precon in 1 click${freeN ? `, or crack ${freeN} free packs` : ''}</p>
                    <div class="al-deck-tags">
                        <span class="al-badge al-badge-green">✓ 100% Automated Starters</span>
                        ${freeN ? `<span class="al-badge al-badge-gold" style="cursor:pointer;" onclick="showView('packs')">🎁 ${freeN} Free Packs</span>` : ''}
                    </div>
                </div>
            </div>`;
        return;
    }
    const lastIdx = Math.max(0, Math.min(profile.decks.length - 1, Number(store.get('lastDeckIdx', 0)) || 0));
    const d = profile.decks[lastIdx] || profile.decks[0];
    const art = typeof playDeckArt === 'function' ? playDeckArt(d) : '';
    const sup = typeof deckSupportSummary === 'function' ? deckSupportSummary(d) : null;
    const isPrecon = !!(d.starter || d.precon);
    const swapLabel = profile.decks.length > 1 ? `Swap (${lastIdx + 1}/${profile.decks.length}) ▾` : 'Decks ›';
    const ci = typeof deckTileColors === 'function' ? deckTileColors(d) : [];
    const GLOW_MAP = { W: '#f5e7b8', U: '#58a6ff', B: '#a855f7', R: '#f97316', G: '#4ade80' };
    const glow1 = GLOW_MAP[ci[0]] || '#e6be6c';
    const glow2 = GLOW_MAP[ci[1] || ci[0]] || '#58a6ff';
    el.style.setProperty('--deck-glow-1', glow1);
    el.style.setProperty('--deck-glow-2', glow2);
    el.classList.add('has-glow');
    el.innerHTML = `<div class="al-deck-head">
            <span class="al-deck-lbl">ACTIVE DECK · READY TO PLAY</span>
            <button type="button" class="al-swap-btn" onclick="homeCycleDeck()">${swapLabel}</button>
        </div>
        <div class="al-deck-body">
            ${fanHTML(art)}
            <div class="al-deck-meta">
                <h3>${esc(d.name)}</h3>
                <p>${esc(FORMATS[d.format].name)} · ${deckCount(d)} cards · ${profile.wins}W–${profile.losses}L</p>
                <div class="al-deck-tags">
                    ${sup ? `<span class="al-badge ${sup.pct >= 95 ? 'al-badge-green' : 'al-badge-gold'}">${sup.pct >= 95 ? '✓ ' : ''}${sup.pct}% Auto</span>` : ''}
                    <span class="al-badge al-badge-gold">${isPrecon ? '📚 Precon' : '🛠️ Custom'}</span>
                </div>
            </div>
        </div>`;
}
function renderHomeQuests() {
    const el = $('homeQuests'); if (!el) return;
    const d = ensureDailyQuests();
    const xp = profile.masteryXp || 0;
    const lvl = Math.floor(xp / 100) + 1;
    const list = DAILY_QUEST_DEFS.slice(0, 3);
    el.innerHTML = `<div class="al-lv-ring" title="Mastery Level ${lvl} (${xp % 100}/100 XP)"><span>LV</span><strong>${lvl}</strong></div>
        <div class="al-q-cards">${list.map(q => {
            const cur = Math.min(q.goal, d.prog[q.kind] || 0);
            const done = cur >= q.goal, claimed = !!d.claimed[q.id];
            const pct = Math.round((cur / q.goal) * 100);
            return `<div class="al-q-item${done && !claimed ? ' ready' : ''}${claimed ? ' claimed' : ''}" ${done && !claimed ? `onclick="claimDailyQuest('${q.id}')" style="cursor:pointer;"` : ''}>
                <div class="al-q-top"><span>${esc(q.title)}</span><b>${claimed ? '✓ Done' : done ? `Claim +${q.coins} 🪙` : `${cur}/${q.goal}`}</b></div>
                <div class="al-q-bar"><i style="width:${pct}%"></i></div>
            </div>`;
        }).join('')}</div>`;
}
function renderHome() {
    const cov = $('homeCoverage');
    if (cov && typeof coverageHTML === 'function') cov.innerHTML = coverageHTML();
    const hp = $('homePrecon');
    if (hp) hp.classList.toggle('hidden', !!profile.starterDeck);
    const pt = $('homePlayTitle'), ps = $('homePlaySub');
    if (pt && ps) {
        const m = modeKey();
        if (m === 'campaign') {
            pt.textContent = '🗺️ ASCENT';
            ps.textContent = 'Continue your Ascent campaign run';
        } else if (m === 'shop') {
            pt.textContent = '🏪 OPEN SHOP';
            ps.textContent = 'Stock cases · Haggle with buyers · Distributor';
        } else if (!profile.decks.length) {
            pt.textContent = '✨ PLAY FIRST DUEL';
            ps.textContent = 'Pick a free Starter Deck & jump into battle';
        } else {
            pt.textContent = '⚔️ PLAY';
            ps.textContent = 'Solo vs. AI · 4P Commander Pod · Draft · Weekly';
        }
    }
    applyHomeScene(store.get('homeScene', 'sanctum'));
    renderHomeShowcase();
    renderHomeQuests();
}

// ---------------------------------------------------------------------
// Packs: pick one of
// the pack's layouts by its weight, then cards from each sheet by their
// weights (no repeats within a sheet).
// ---------------------------------------------------------------------
let packSets = [];
const PACK_SET_TYPES = ['expansion', 'core', 'masters', 'draft_innovation', 'funny'];
const PACK_TYPE_LABEL = { expansion: 'Expansions', core: 'Core sets', masters: 'Masters sets', draft_innovation: 'Draft sets', funny: 'Un-sets and other fun sets' };
async function loadPackSets() {
    if (packSets.length) return packSets;
    const res = await sfJSON(`${SF}/sets`);
    // Every paper set that came in booster packs, back to Alpha (1993).
    // MTGJSON has the pack odds for nearly all of them; a set without them
    // says so when you try to open one.
    packSets = (res ? res.data : []).filter(s => PACK_SET_TYPES.includes(s.set_type) && !s.digital && s.released_at && s.released_at <= todayISO())
        .sort((a, b) => b.released_at.localeCompare(a.released_at));
    return packSets;
}

async function renderPacksView() {
    const sel = $('packSet');
    // No buying until the set list is in (a click before then had no set and failed)
    if (sel.dataset.ready !== '1') $('buyPlay').disabled = $('buyCollector').disabled = true;
    try {
        await loadPackSets();
        if (!packSets.length) throw new Error('no sets');
        if (sel.dataset.ready !== '1') {
            // Grouped by decade, newest first
            const groups = {};
            packSets.forEach(s => { const dec = `${s.released_at.slice(0, 3)}0s`; (groups[dec] = groups[dec] || []).push(s); });
            sel.innerHTML = Object.entries(groups).map(([dec, list]) => `<optgroup label="${dec}">${list.map(s => `<option value="${s.code}">${esc(s.name)} (${s.released_at.slice(0, 4)})</option>`).join('')}</optgroup>`).join('');
            sel.dataset.ready = '1';
        }
    } catch (e) {
        sel.innerHTML = '<option value="">Couldn\'t load sets - open this tab again to retry</option>';
        return;
    }
    updatePackButtons();
    loadBoxCatalog().then(updatePackButtons).catch(() => {}); // real box sizes, when MTGJSON answers
}
// The selected set as a priced product: { code, kind, type, released, name }
function packMetaFor(code, kind) {
    const s = packSets.find(x => x.code === code);
    return s ? { code, kind, type: s.set_type, released: s.released_at, name: s.name } : null;
}
function packCoins(meta) { return packTier(meta).coins; }
function coinBoxSize(meta) {
    const b = boxCatalog && boxCatalog.list && boxCatalog.list.find(x => x.code === meta.code && x.kind === meta.kind);
    return b ? b.packs : (meta.kind === 'collector' ? 12 : 36);
}
function boxCoins(meta) { return Math.round(coinBoxSize(meta) * packCoins(meta) * (1 - COIN_BOX_DISCOUNT) / 10) * 10; }
const coins = n => `🪙 ${n.toLocaleString()}`;
function updatePackButtons() {
    const play = packMetaFor($('packSet').value, 'play'), col = packMetaFor($('packSet').value, 'collector');
    if (!play) return;
    const free = profile.freePacks > 0;
    $('buyPlay').textContent = free ? `Play booster · 🎁 free (${profile.freePacks} left)` : `Play booster · ${coins(packCoins(play))}`;
    $('buyPlay').disabled = !free && profile.coins < packCoins(play);
    const noCol = col.released < COLLECTOR_FROM; // collector boosters began with Throne of Eldraine (2019)
    $('buyCollector').textContent = noCol ? 'Collector booster · none for this set' : `Collector booster · ${coins(packCoins(col))}`;
    $('buyCollector').disabled = noCol || profile.coins < packCoins(col);
    $('buyPlayBox').textContent = `📦 Box of ${coinBoxSize(play)} · ${coins(boxCoins(play))}`;
    $('buyPlayBox').disabled = profile.coins < boxCoins(play);
    $('buyCollectorBox').textContent = noCol ? '📦 Collector box · none for this set' : `📦 Collector box of ${coinBoxSize(col)} · ${coins(boxCoins(col))}`;
    $('buyCollectorBox').disabled = noCol || profile.coins < boxCoins(col);
    const t = packTier(play);
    $('packTierNote').textContent = `${t.label} pricing. Boxes are ${Math.round(COIN_BOX_DISCOUNT * 100)}% off their packs and go to your stockroom (📦 Distributor tab), or open them all right away. Not every set had collector boosters.`;
}

// Buy a box with coins: its packs go to the stockroom (shared with the shop), and you can open them all now
async function buyCoinBox(kind) {
    const meta = packMetaFor($('packSet').value, kind);
    if (!meta) return;
    const price = boxCoins(meta), n = coinBoxSize(meta);
    if (profile.coins < price) { toast('Not enough coins - win games to earn more.'); return; }
    const area = $('packArea');
    area.innerHTML = '<div class="loading">Checking the box...</div>';
    try { await packSource(meta.code, kind); } // make sure the set has this kind of pack before charging
    catch (e) { area.innerHTML = `<p class="warn">${esc(e.message)}</p>`; return; }
    profile.coins -= price;
    addSealed(meta, n);
    saveProfile();
    renderCoins();
    updatePackButtons();
    area.innerHTML = `<div class="box-bought"><p><strong>📦 ${esc(meta.name)} ${kind === 'collector' ? 'collector ' : ''}box</strong>: ${n} packs for ${coins(price)}. They're in your stockroom (📦 Distributor tab).</p>
        <div class="row"><button class="btn gold" onclick="openWholeBox('${sealedKey(meta)}', 'packArea')">🎉 Open the whole box</button><button class="btn" onclick="showView('dist')">Keep it sealed (go to the stockroom)</button></div></div>`;
}
// Open every pack in a box (up to one box's worth from the stockroom) and show the best hits
async function openWholeBox(k, areaId = 'crackArea') {
    const s = profile.sealed[k];
    if (!s || !s.n) return;
    const n = Math.min(s.n, coinBoxSize(s));
    const area = $(areaId);
    area.innerHTML = `<div class="loading">Opening ${n} packs of ${esc(s.name)}...</div>`;
    area.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    let packs;
    try { packs = await drawPacks(s.code, s.kind, n); }
    catch (e) { area.innerHTML = `<p class="warn">Couldn't open them: ${esc(e.message)} The packs are still sealed.</p>`; return; }
    s.n -= n;
    if (!s.n) delete profile.sealed[k];
    const cards = packs.flatMap(p => p.cards);
    cards.forEach(p => { p.copy = rollCopy(p.foil, packs[0].set.releaseDate); addCopy(p.id, p.copy); });
    profile.packs += n;
    saveProfile();
    if ($('stockroom')) renderStockroom();
    if (areaId === 'packArea') updatePackButtons();
    renderBoxResult(packs, cards, s, areaId);
}
function renderBoxResult(packs, cards, s, areaId) {
    const total = cards.reduce((a, p) => a + pullValue(p), 0);
    const byVal = cards.slice().sort((a, b) => pullValue(b) - pullValue(a));
    // The hits: everything worth $2+ (or serialized), at least the best 5, at most 24
    let hits = byVal.filter(p => pullTier(p));
    if (hits.length < 5) hits = byVal.slice(0, 5);
    hits = hits.slice(0, 24);
    const count = f => cards.filter(f).length;
    const packVals = packs.map(p => p.cards.reduce((a, c) => a + pullValue(c), 0));
    const best = packVals.indexOf(Math.max(...packVals));
    const id = `${areaId}-hits`;
    $(areaId).innerHTML = `<div class="box-result">
        <h3>🎉 ${packs.length} packs of ${esc(s.name)} opened</h3>
        <div class="pos-stats box-stats">
            <div><span class="pos-k">Cards</span><strong>${cards.length}</strong></div>
            <div><span class="pos-k">Box value</span><strong class="money">${usd(total)}</strong></div>
            <div><span class="pos-k">Mythics · rares</span><strong>${count(p => p.card.rarity === 'mythic')} · ${count(p => p.card.rarity === 'rare')}</strong></div>
            <div><span class="pos-k">Foils</span><strong>${count(p => p.foil)}</strong></div>
            <div><span class="pos-k">Hits ($2+)</span><strong>${count(p => pullTier(p))}</strong></div>
            <div><span class="pos-k">Best pack</span><strong>#${best + 1} · ${usd(packVals[best])}</strong></div>
        </div>
        <p class="note">Prices: Scryfall's TCGplayer price × condition × today's market. Every card is in your collection. Below: the ${hits.length} best hits, cheapest first, as a stack - tap to send each one flying.</p>
        <div id="${id}"></div>
        <details class="note" style="margin-top:10px;"><summary>All ${cards.length} cards, most valuable first</summary>
            <ul class="box-all">${byVal.map(p => `<li><button class="linkish" onclick="showCardSheet('${p.card.id}')">${esc(p.card.name)}</button> ${p.copy ? condBadge(p.copy) : ''} <span class="note">${typeof rarityIco === 'function' ? rarityIco(p.card.rarity) : ''}${p.card.rarity}${p.foil ? ' · foil' : ''}</span> <strong>${usd(pullValue(p))}</strong></li>`).join('')}</ul>
        </details>
    </div>`;
    renderPackReveal({ isHits: true, name: `The ${hits.length} best hits`, set: { code: packs[0].set.code, name: `${s.name}: best of ${packs.length} packs` }, cards: hits }, id);
}
function pickWeighted(entries) {
    const total = entries.reduce((a, [, w]) => a + w, 0);
    let x = Math.random() * total;
    const i = entries.findIndex(([, w]) => (x -= w) < 0);
    return i < 0 ? entries.length - 1 : i;
}

// One pack's card picks (Scryfall ids + foil) from a set's MTGJSON booster data
async function packSource(code, kind) {
    const setData = await mtgjsonSet(code);
    const boosters = setData.booster || {};
    const key = kind === 'collector' ? (boosters.collector ? 'collector' : null)
        : ['play', 'draft', 'default', 'set'].find(k => boosters[k]);
    if (!key) throw new Error(kind === 'collector' ? 'This set has no collector booster data.' : 'This set has no booster data.');
    const booster = boosters[key];
    const sources = [setData, ...await Promise.all((booster.sourceSetCodes || []).filter(c => c !== setData.code).map(c => mtgjsonSet(c).catch(() => null)))];
    const byUuid = new Map();
    sources.filter(Boolean).forEach(src => [...(src.cards || []), ...(src.tokens || [])].forEach(c => byUuid.set(c.uuid, c)));
    return { setData, booster, byUuid };
}
function rollPicks(src) {
    const { booster, byUuid } = src;
    const cfg = booster.boosters[pickWeighted(booster.boosters.map(b => [b, b.weight]))];
    const picks = [];
    Object.entries(cfg.contents).forEach(([sheetName, count]) => {
        const sheet = booster.sheets[sheetName];
        if (!sheet) return;
        const pool = Object.entries(sheet.cards);
        for (let i = 0; i < count && pool.length; i++) {
            const [uuid] = pool.splice(pickWeighted(pool), 1)[0];
            const c = byUuid.get(uuid);
            const id = c && c.identifiers && c.identifiers.scryfallId;
            if (id && !(c.types || []).includes('Token') && c.layout !== 'token' && c.layout !== 'art_series') picks.push({ id, foil: !!sheet.foil });
        }
    });
    return picks;
}
const RARITY_ORDER = { common: 0, uncommon: 1, rare: 2, mythic: 3, special: 2, bonus: 3 };
function buildPack(src, picks, byId) {
    return { name: src.booster.name || `${src.setData.name} booster`, set: src.setData,
        cards: picks.map(p => ({ ...p, card: byId.get(p.id) })).filter(p => p.card)
            .sort((a, b) => (a.foil - b.foil) || ((isBasic(a.card) ? -1 : RARITY_ORDER[a.card.rarity] ?? 1) - (isBasic(b.card) ? -1 : RARITY_ORDER[b.card.rarity] ?? 1))) };
}
async function drawPack(code, kind) { return (await drawPacks(code, kind, 1))[0]; }
// Several packs at once: the cards are fetched in one go (75 per Scryfall request)
async function drawPacks(code, kind, n) {
    const src = await packSource(code, kind);
    const all = Array.from({ length: n }, () => rollPicks(src));
    const cards = await cardsByIds([...new Set(all.flat().map(p => p.id))]);
    const byId = new Map(cards.map(c => [c.id, c]));
    return all.map(picks => buildPack(src, picks, byId));
}

async function buyPack(kind) {
    const code = $('packSet').value;
    const free = kind === 'play' && profile.freePacks > 0;
    const meta = packMetaFor(code, kind);
    if (!meta) return;
    const price = free ? 0 : packCoins(meta);
    if (profile.coins < price) { toast('Not enough coins - win a game to earn more.'); return; }
    const area = $('packArea');
    area.innerHTML = '<div class="loading">Shuffling the sheets...</div>';
    $('buyPlay').disabled = $('buyCollector').disabled = true;
    try {
        if (free && packTier(meta).coins > 100) throw new Error('Free packs are for sets at standard prices - pick a newer set.');
        const pack = await drawPack(code, kind);
        if (free) profile.freePacks--; else profile.coins -= price;
        profile.packs++;
        pack.cards.forEach(p => { p.copy = rollCopy(p.foil, pack.set.releaseDate); addCopy(p.id, p.copy); });
        if (typeof questProgress === 'function') questProgress('packs', 1);
        saveProfile();
        renderPackReveal(pack);
    } catch (e) {
        console.error(e);
        area.innerHTML = `<p class="warn">Couldn't open a pack: ${esc(e.message)}</p>`;
    }
    renderPacksView();
}


// ---------------------------------------------------------------------
// Card details popup, used everywhere outside the game
// ---------------------------------------------------------------------
function inlineManaHTML(text) {
    if (!text) return '';
    return esc(text).replace(/\{([^}]+)\}/g, (m, sym) => {
        if (typeof costHTML === 'function') return costHTML(`{${sym}}`);
        return m;
    });
}
function cardTextHTML(card) {
    const typeLine = card.type ? `<div class="cs-type">${esc(card.type)}${card.power !== undefined ? `<span class="cs-pt">${esc(card.power)}/${esc(card.toughness)}</span>` : ''}</div>` : '';
    const body = card.text ? `<div class="otext">${inlineManaHTML(card.text)}</div>` : '';
    return typeLine + body;
}
function showCardSheet(id, actionsHTML = '') {
    const card = CARDS.get(id);
    if (!card) return;
    const R = rulesFor(card);
    const cost = card.cost && typeof costHTML === 'function' ? `<span class="cs-cost">${costHTML(card.cost)}</span>` : '';
    const meta = [
        card.setName ? esc(card.setName) : '',
        card.rarity ? `${typeof rarityIco === 'function' ? rarityIco(card.rarity) : ''}${esc(card.rarity)}` : '',
        profile.collection[id] ? `Owned ×${profile.collection[id]}` : '',
        +card.usd ? usd(+card.usd) : ''
    ].filter(Boolean).join(' · ');
    const sup = R.support === 'full' ? '' : `<div class="cs-sup">${supportBadge(card)} <span class="note">${esc(R.why || '')}</span></div>`;
    $('sheetHost').innerHTML = `
        <div class="sheet-bg" onclick="if (event.target === this) closeSheet()">
            <div class="sheet card-sheet" role="dialog" aria-label="${esc(card.name)}">
                <span class="sheet-handle phone-only" aria-hidden="true"></span>
                <button type="button" class="sheet-x" onclick="closeSheet()" aria-label="Close">✕</button>
                <div class="cs-art">${(card.img || (typeof aetherTokenImg === 'function' && aetherTokenImg(card))) ? `<img src="${card.img || aetherTokenImg(card)}" alt="${esc(card.name)}" onclick="this.classList.toggle('zoomed')" title="Tap to zoom card art">` : `<div class="noimg">${esc(card.name)}</div>`}</div>
                <div class="cs-body">
                    <div class="cs-head"><h3>${esc(card.fullName)}</h3>${cost}</div>
                    ${meta ? `<div class="cs-meta">${meta}</div>` : ''}
                    ${cardTextHTML(card)}
                    ${sup}
                    <div id="kwHelp"></div>
                </div>
                <div class="actions cs-actions">${actionsHTML}<button class="btn" onclick="closeSheet()">Close</button></div>
            </div>
        </div>`;
    fillKeywordHelp(card);
}
function closeSheet() { $('sheetHost').innerHTML = ''; }
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });

// ---------------------------------------------------------------------
// Deck rules
// ---------------------------------------------------------------------
const FORMATS = {
    modern: { name: 'Modern', size: 60, copies: 4, life: 20 },
    commander: { name: 'Commander', size: 100, copies: 1, life: 40 },
    // Kitchen-table rules for precons and the campaign: 30+ cards, 4 copies, any card
    casual: { name: 'Casual', size: 30, copies: 4, life: 20 },
    // Booster draft decks: 40+ cards from your draft pool, basic lands free
    limited: { name: 'Limited', size: 40, copies: 99, life: 20 }
};

// A deck saved before second commanders existed keeps its partner in the 99: the one card there that pairs with the commander (null if none or several)
function legacyPartnerId(deck) {
    if (deck.format !== 'commander' || deck.commander2 || !deck.commander) return null;
    const cmd = CARDS.get(deck.commander); if (!cmd) return null;
    const ids = Object.keys(deck.cards || {}).filter(id => CARDS.get(id) && deck.cards[id] > 0 && pairKind(cmd, CARDS.get(id)));
    return ids.length === 1 ? ids[0] : null;
}
function moveToCommandZone(id) {
    if (!editing || editing.commander2) return;
    takeFromMain(id); editing.commander2 = id; builderChanged();
}
function deckCount(deck) { return Object.values(deck.cards).reduce((a, b) => a + b, 0) + (deck.commander ? 1 : 0) + (deck.commander2 ? 1 : 0); }

// Who can lead a Commander deck: a legendary creature, or a card that says "can be your commander" (a few planeswalkers, 903.3)
function canBeCommander(card) {
    if (!card) return false;
    const R = rulesFor(card);
    return (R.legendary && R.kind === 'creature') || (/\bLegendary\b/.test(card.type || '') && /can be your commander/i.test(card.text || '')) || (/\bLegendary\b/.test(card.type || '') && /\b(?:Vehicle|Spacecraft)\b/.test(card.type || '') && Number.isFinite(parseFloat(card.power)) && Number.isFinite(parseFloat(card.toughness))); // a legendary Vehicle or Spacecraft with power and toughness can be your commander (Inspirit, Hearthhull)
}
// Partners (2026-10-27): the game has one commander, so a partner plays from the 99. The deck's color identity is both commanders' together
// "A deck can have any number of cards named Hare Apparent" (also Rat Colony, Persistent Petitioners...)
const anyCopies = c => !!c && /A deck can have any number of cards named/.test(c.text || '');
function partnerKind(c) { const m = c && (c.text || '').match(/^Partner(?:—([^\n(]+?))?\s*(?:\(|$)/m); return m ? (m[1] || '').trim() : null; }
// Second commanders (2026-10-27): Partner, Partner with, Friends forever and the other "Partner—" kinds, Choose a Background, Doctor's companion.
// A deck may have a second commander (deck.commander2); both start in the command zone, with their own tax and their own 21 commander damage.
const partnerWithName = c => { const m = c && (c.text || '').match(/^Partner with ([^\n(]+?)\s*(?:\(|$)/m); return m ? m[1].trim() : null; };
const isBackground = c => !!c && /\bLegendary\b/.test(c.type || '') && /\bBackground\b/.test(String(c.type).split('—')[1] || '');
const wantsBackground = c => !!c && /^Choose a Background/m.test(c.text || '');
const isDoctor = c => !!c && /\bTime Lord Doctor\b/.test(c.type || '');
const doctorsCompanion = c => !!c && /^Doctor's companion/m.test(c.text || '');
// What links two commanders, or null when they can't lead a deck together
function pairKind(a, b) {
    if (!a || !b || a.id === b.id) return null;
    const pa = partnerWithName(a), pb = partnerWithName(b);
    if (pa || pb) return pa === b.name && pb === a.name ? 'Partner with' : null;
    const ka = partnerKind(a), kb = partnerKind(b);
    if (ka !== null && kb !== null && ka === kb) return ka ? `Partner—${ka}` : 'Partner';
    if ((wantsBackground(a) && isBackground(b)) || (wantsBackground(b) && isBackground(a))) return 'Choose a Background';
    if ((isDoctor(a) && doctorsCompanion(b)) || (isDoctor(b) && doctorsCompanion(a))) return "Doctor's companion";
    return null;
}
function pairProblem(a, b) { return !a || !b || pairKind(a, b) ? null : `${a.name} and ${b.name} can't lead a deck together (they need Partner, Partner with each other, Friends forever, Choose a Background or Doctor's companion).`; }
// Of the two commanders, the one that goes first (a Background is always second)
function orderCommanders(a, b) { return isBackground(a) && !isBackground(b) ? [b, a] : [a, b]; }
function deckCi(deck) {
    const cmd = deck.commander && CARDS.get(deck.commander); if (!cmd) return [];
    const c2 = deck.commander2 && CARDS.get(deck.commander2);
    if (c2) return [...new Set([...cmd.ci, ...c2.ci])];
    // older decks keep a partner in the 99
    const kind = partnerKind(cmd); if (kind === null) return cmd.ci;
    const mate = Object.keys(deck.cards || {}).map(id => CARDS.get(id)).find(c => c && c !== cmd && /\bLegendary\b/.test(c.type || '') && partnerKind(c) === kind);
    return mate ? [...new Set([...cmd.ci, ...mate.ci])] : cmd.ci;
}
// Scryfall marks a card "not legal" until its set is released. A card from a set that isn't out yet (the Star Trek Commander decks before 2026-11-13) counts as legal
// here, so a deck of previewed cards isn't flagged as needing fixes; banned and restricted cards are still refused.
function legalNow(c, format) {
    const l = c.legal && c.legal[format];
    if (!l || l === 'legal') return true;
    return l === 'not_legal' && !!c.released && c.released > new Date().toISOString().slice(0, 10);
}
// Rulebreaker (Grizzlegom, Hurloon Hero): "A deck with this commander can have any land cards", so lands ignore the color identity
const landsAnyCommander = d => !!d && [d.commander, d.commander2].some(id => { const c = id && CARDS.get(id); return !!c && /can have any land cards/i.test(c.text || ''); });
const landIgnoresIdentity = (c, d) => /\bLand\b/.test(c.type || '') && landsAnyCommander(d);
function deckProblems(deck) {
    const F = FORMATS[deck.format];
    const out = [];
    const total = deckCount(deck);
    if (deck.format === 'modern' && total < 60) out.push(`${total}/60 cards - a Modern deck needs at least 60.`);
    if (deck.format === 'casual' && total < 30) out.push(`${total}/30 cards - a Casual deck needs at least 30.`);
    if (deck.format === 'limited' && total < 40) out.push(`${total}/40 cards - a Limited deck needs at least 40.`);
    if (deck.format === 'commander') {
        if (total !== 100) out.push(`${total}/100 cards - a Commander deck has exactly 100, commander included.`);
        const cmd = deck.commander && CARDS.get(deck.commander);
        if (!cmd) out.push('Pick a commander: a legendary creature, or a planeswalker that says it can be your commander.');
        else if (!canBeCommander(cmd)) out.push(`${cmd.name} can't be a commander (it needs to be a legendary creature, or say it can be your commander).`);
        const c2 = deck.commander2 && CARDS.get(deck.commander2);
        if (c2) { const pp = pairProblem(cmd, c2); if (pp) out.push(pp); }
    }
    const cmd = deck.commander && CARDS.get(deck.commander);
    for (const [id, n] of Object.entries(deck.cards)) {
        const c = CARDS.get(id);
        if (!c) continue;
        if (!isBasic(c) && !anyCopies(c) && n > F.copies) out.push(`${c.name}: ${n} copies (${F.copies} max).`);
        if (!legalNow(c, deck.format)) out.push(`${c.name} isn't legal in ${F.name} (${c.legal[deck.format].replace('_', ' ')}).`);
        if (cmd && c.ci.some(col => !deckCi(deck).includes(col)) && !landIgnoresIdentity(c, deck)) out.push(`${c.name} is outside ${cmd.name}'s colors.`);
        if (!deck.starter && !isBasic(c) && n + (deck.commander === id ? 1 : 0) + (deck.commander2 === id ? 1 : 0) > (profile.collection[id] || 0)) out.push(`You own ${profile.collection[id] || 0} ${c.name} but the deck uses ${n}.`);
    }
    return out;
}
function deckUncastable(deck) {
    return Object.entries(deck.cards).filter(([id]) => CARDS.get(id) && rulesFor(CARDS.get(id)).support === 'none').reduce((a, [, n]) => a + n, 0);
}

// ---------------------------------------------------------------------
// Deck list and builder
// ---------------------------------------------------------------------
let editing = null; // the deck open in the builder (a copy until saved)
let DKS = Object.assign(
    { tab: 'decks', view: 'grid', q: '', fmt: 'all', colors: [], status: 'all', sort: 'default', colView: 'grid', colQ: '', colColors: [], colType: '', colSup: 'full', colSort: 'cmc' },
    store.get('deckStudioPrefs', {})
);
function dkSavePrefs() { store.set('deckStudioPrefs', { view: DKS.view, colView: DKS.colView }); }
function dkSetView(v) { DKS.view = v; dkSavePrefs(); renderDeckPickerBody(); }
function dkSetColView(v) { DKS.colView = v; dkSavePrefs(); renderDeckPickerBody(); }
function dkTogglePin(i) {
    const d = profile.decks[i];
    if (!d) return;
    d.pinned = !d.pinned;
    saveProfile();
    renderDeckGridOnly();
}
function dkToggleColColor(c) {
    const i = DKS.colColors.indexOf(c);
    if (i >= 0) DKS.colColors.splice(i, 1); else DKS.colColors.push(c);
    renderDeckPickerBody();
}
function dkColorBarHTML(cols) {
    const segs = cols.length ? cols : ['C'];
    return `<div class="dk-cbar" aria-hidden="true">${segs.map(c => `<span class="dk-cseg m-${c}"><span class="pip ${c}"></span></span>`).join('')}</div>`;
}

function dkSetTab(t) { DKS.tab = t; renderDeckPicker(); }
function dkToggleColor(c) {
    const i = DKS.colors.indexOf(c);
    if (i >= 0) DKS.colors.splice(i, 1); else DKS.colors.push(c);
    renderDeckPickerBody();
}
function dkClearFilters() {
    DKS.q = ''; DKS.fmt = 'all'; DKS.colors = []; DKS.status = 'all'; DKS.sort = 'default';
    renderDeckPicker();
}
function dkNewMenu() {
    menuSheet('Create a new deck', `<p class="note">Choose a format to start building, or import an existing list.</p>
        <div class="menu-list">
            <button class="btn primary" onclick="closeSheet(); newDeck('commander')">👑 New Commander deck (100 cards)</button>
            <button class="btn primary" onclick="closeSheet(); newDeck('modern')">⚔️ New Modern deck (60 cards)</button>
            <button class="btn primary" onclick="closeSheet(); newDeck('casual')">🎲 New Casual deck (40+ cards)</button>
            <hr style="border:0; border-top:1px solid var(--border-subtle); margin:4px 0;">
            <button class="btn" onclick="closeSheet(); importDialog()">📥 Import a decklist (Moxfield / text)</button>
            <button class="btn gold" onclick="closeSheet(); starterPicker()">🎁 Pick a ready-to-play starter deck</button>
        </div>`);
}
function cloneDeck(i) {
    const src = profile.decks[i];
    if (!src) return;
    const copy = JSON.parse(JSON.stringify(src));
    copy.id = `d${Date.now()}`;
    copy.name = `${src.name} (copy)`.slice(0, 48);
    copy.starter = false;
    profile.decks.unshift(copy);
    saveProfile();
    renderDeckPicker();
    toast(`Cloned "${src.name}".`);
}
function dkCoverImg(d) {
    const c = (d.commander && CARDS.get(d.commander))
        || Object.keys(d.cards).map(id => CARDS.get(id)).find(x => x && !isBasic(x) && (x.art || x.img || x.imgS))
        || Object.keys(d.cards).map(id => CARDS.get(id)).find(x => x && (x.art || x.img || x.imgS));
    return c ? (c.art || c.img || c.imgS || '') : '';
}
function dkColorsOf(d) {
    try {
        const cols = typeof deckTileColors === 'function' ? deckTileColors(d) : [];
        if (cols && cols.length) return cols;
    } catch (e) {}
    const set = new Set();
    const add = c => { if (c && c.ci) c.ci.forEach(x => set.add(x)); };
    if (d.commander) add(CARDS.get(d.commander));
    if (d.commander2) add(CARDS.get(d.commander2));
    if (!set.size) Object.keys(d.cards).forEach(id => add(CARDS.get(id)));
    return COLORS.filter(c => set.has(c));
}
function dkCollectionClick(id) {
    const c = CARDS.get(id);
    if (!c) return;
    const owned = profile.collection[id] || 0;
    const decksOpts = profile.decks.map((d, i) => `<button class="btn small" onclick="dkQuickAddToDeck(${i}, '${id}')">➕ ${esc(d.name)}</button>`).join('');
    showCardSheet(id, `<div class="note" style="width:100%;">Owned: <strong>${owned}</strong>${c.usd ? ` · ${usd(+c.usd)} each` : ''}</div>
        ${profile.decks.length ? `<div class="note" style="width:100%; margin-top:4px;">Quick add to a deck:</div><div class="row" style="gap:6px; flex-wrap:wrap; width:100%;">${decksOpts}</div>` : ''}`);
}
function dkQuickAddToDeck(deckIdx, cardId) {
    const d = profile.decks[deckIdx], c = CARDS.get(cardId);
    if (!d || !c) return;
    const F = FORMATS[d.format];
    const n = d.cards[cardId] || 0;
    if (!isBasic(c)) {
        if (n >= F.copies && !anyCopies(c)) { toast(`${F.name} allows ${F.copies === 1 ? 'one copy' : `${F.copies} copies`} of ${c.name}.`); return; }
        const owned = profile.collection[cardId] || 0;
        if (!d.starter && n + (d.commander === cardId ? 1 : 0) + (d.commander2 === cardId ? 1 : 0) >= owned) { toast(`You only own ${owned} ${c.name}.`); return; }
    }
    d.cards[cardId] = n + 1;
    saveProfile();
    closeSheet();
    toast(`Added ${c.name} to "${d.name}".`);
}

async function renderDeckPicker() {
    $('builder').classList.add('hidden');
    const el = $('deckPicker');
    el.classList.remove('hidden');
    const need = new Set();
    profile.decks.forEach(d => { Object.keys(d.cards).forEach(id => need.add(id)); if (d.commander) need.add(d.commander); if (d.commander2) need.add(d.commander2); });
    Object.keys(profile.collection).forEach(id => need.add(id));
    if ([...need].some(id => !CARDS.has(id))) {
        el.innerHTML = '<div class="panel"><div class="loading">Loading your decks and collection…</div></div>';
        await cardsByIds([...need]);
    }
    const totalOwned = Object.values(profile.collection).reduce((a, b) => a + b, 0);
    el.innerHTML = `
        <div class="panel dk-head">
            <div class="dk-head-top">
                <div class="dk-tabs" role="tablist" aria-label="Decks and Collection">
                    <button type="button" class="dk-tab${DKS.tab === 'decks' ? ' on' : ''}" role="tab" aria-selected="${DKS.tab === 'decks'}" onclick="dkSetTab('decks')">🗂️ My Decks <span class="dk-pill">${profile.decks.length}</span></button>
                    <button type="button" class="dk-tab${DKS.tab === 'collection' ? ' on' : ''}" role="tab" aria-selected="${DKS.tab === 'collection'}" onclick="dkSetTab('collection')">📚 Collection <span class="dk-pill">${totalOwned.toLocaleString()}</span></button>
                </div>
                <div class="dk-add-bar">
                    <button type="button" class="btn primary" onclick="dkNewMenu()">➕ New Deck</button>
                    <button type="button" class="btn" onclick="importDialog()">📥 Import</button>
                    <button type="button" class="btn gold" onclick="starterPicker()">🎁 Starters</button>
                    ${typeof drPanel === 'function' ? `<button type="button" class="btn" id="dkTogether" onclick="${DR.joined ? 'drShow()' : 'drPanel()'}">👥 ${DR.joined ? `Back to ${esc(DR.deck.name)}` : 'Build together'}</button>` : ''}
                </div>
            </div>
        </div>
        <div id="dkBody"></div>`;
    renderDeckPickerBody();
}

function renderDeckPickerBody() {
    const body = $('dkBody');
    if (!body) return;
    if (DKS.tab === 'collection') {
        renderStandaloneCollection(body);
        return;
    }
    const fmtCounts = { all: profile.decks.length, commander: 0, modern: 0, casual: 0 };
    profile.decks.forEach(d => { if (fmtCounts[d.format] !== undefined) fmtCounts[d.format]++; });

    const q = DKS.q.trim().toLowerCase();
    let list = profile.decks.map((d, i) => {
        const probs = deckProblems(d);
        const cols = dkColorsOf(d);
        const cmd = d.commander && CARDS.get(d.commander);
        const cmd2 = d.commander2 && CARDS.get(d.commander2);
        return { d, i, probs, cols, cmd, cmd2, count: deckCount(d) };
    });
    if (q) {
        list = list.filter(({ d, cmd, cmd2 }) =>
            d.name.toLowerCase().includes(q)
            || (cmd && cmd.fullName.toLowerCase().includes(q))
            || (cmd2 && cmd2.fullName.toLowerCase().includes(q))
        );
    }
    if (DKS.fmt !== 'all') list = list.filter(({ d }) => d.format === DKS.fmt);
    if (DKS.colors.length) {
        list = list.filter(({ cols }) => {
            if (DKS.colors.includes('C') && !cols.length) return true;
            return DKS.colors.filter(c => c !== 'C').every(c => cols.includes(c));
        });
    }
    if (DKS.status === 'ready') list = list.filter(({ probs }) => !probs.length);
    if (DKS.status === 'fix') list = list.filter(({ probs }) => probs.length > 0);
    if (DKS.sort === 'name') list.sort((a, b) => a.d.name.localeCompare(b.d.name));
    else if (DKS.sort === 'cards') list.sort((a, b) => b.count - a.count || a.d.name.localeCompare(b.d.name));
    else if (DKS.sort === 'format') list.sort((a, b) => a.d.format.localeCompare(b.d.format) || a.d.name.localeCompare(b.d.name));

    const hasFilters = !!(q || DKS.fmt !== 'all' || DKS.colors.length || DKS.status !== 'all');
    const toolbar = `
        <div class="panel dk-toolbar">
            <div class="dk-search-row">
                <div class="dk-search-box">
                    <input type="search" id="dkSearch" value="${esc(DKS.q)}" placeholder="🔍 Search decks or commanders…" aria-label="Search decks" oninput="DKS.q = this.value; renderDeckGridOnly()">
                    <kbd class="dk-kbd" title="Press / to search">/</kbd>
                </div>
                <select aria-label="Status filter" onchange="DKS.status = this.value; renderDeckPickerBody()">
                    <option value="all"${DKS.status === 'all' ? ' selected' : ''}>All statuses</option>
                    <option value="ready"${DKS.status === 'ready' ? ' selected' : ''}>✓ Ready to play</option>
                    <option value="fix"${DKS.status === 'fix' ? ' selected' : ''}>⚠ Needs fixes</option>
                </select>
                <select aria-label="Sort decks" onchange="DKS.sort = this.value; renderDeckGridOnly()">
                    <option value="default"${DKS.sort === 'default' ? ' selected' : ''}>Sort: Recent</option>
                    <option value="name"${DKS.sort === 'name' ? ' selected' : ''}>Sort: Name (A–Z)</option>
                    <option value="cards"${DKS.sort === 'cards' ? ' selected' : ''}>Sort: Card count</option>
                    <option value="format"${DKS.sort === 'format' ? ' selected' : ''}>Sort: Format</option>
                </select>
                <div class="seg dk-view-seg" role="group" aria-label="Deck view mode">
                    <button type="button" aria-pressed="${DKS.view !== 'table'}" onclick="dkSetView('grid')" title="Visual cards">▦ Cards</button>
                    <button type="button" aria-pressed="${DKS.view === 'table'}" onclick="dkSetView('table')" title="Compact table">☰ Table</button>
                </div>
            </div>
            <div class="dk-filter-row">
                <div class="dk-chips" role="group" aria-label="Filter by format">
                    ${[['all', 'All'], ['commander', '👑 Commander'], ['modern', '⚔️ Modern'], ['casual', '🎲 Casual']].map(([k, lbl]) =>
                        `<button type="button" class="chip${DKS.fmt === k ? ' on' : ''}" onclick="DKS.fmt='${k}'; renderDeckPickerBody()">${lbl} <small>(${fmtCounts[k] || 0})</small></button>`
                    ).join('')}
                </div>
                <div class="dk-color-filters" role="group" aria-label="Filter by color identity">
                    ${['W', 'U', 'B', 'R', 'G', 'C'].map(c =>
                        `<button type="button" class="dk-cf${DKS.colors.includes(c) ? ' on' : ''}" onclick="dkToggleColor('${c}')" title="Filter ${c}" aria-pressed="${DKS.colors.includes(c)}"><span class="pip ${c}"></span></button>`
                    ).join('')}
                </div>
            </div>
            <div class="dk-active-bar" id="dkActiveBar"></div>
        </div>
        <div id="dkGridWrap"></div>`;
    body.innerHTML = toolbar;
    renderDeckGridOnly(list);
}

function renderDeckGridOnly(precomputed) {
    const wrap = $('dkGridWrap');
    if (!wrap) return;
    let list = precomputed;
    if (!list) {
        const q = DKS.q.trim().toLowerCase();
        list = profile.decks.map((d, i) => {
            const probs = deckProblems(d), cols = dkColorsOf(d);
            const cmd = d.commander && CARDS.get(d.commander), cmd2 = d.commander2 && CARDS.get(d.commander2);
            return { d, i, probs, cols, cmd, cmd2, count: deckCount(d) };
        });
        if (q) list = list.filter(({ d, cmd, cmd2 }) => d.name.toLowerCase().includes(q) || (cmd && cmd.fullName.toLowerCase().includes(q)) || (cmd2 && cmd2.fullName.toLowerCase().includes(q)));
        if (DKS.fmt !== 'all') list = list.filter(({ d }) => d.format === DKS.fmt);
        if (DKS.colors.length) list = list.filter(({ cols }) => (DKS.colors.includes('C') && !cols.length) || DKS.colors.filter(c => c !== 'C').every(c => cols.includes(c)));
        if (DKS.status === 'ready') list = list.filter(({ probs }) => !probs.length);
        if (DKS.status === 'fix') list = list.filter(({ probs }) => probs.length > 0);
        if (DKS.sort === 'name') list.sort((a, b) => a.d.name.localeCompare(b.d.name));
        else if (DKS.sort === 'cards') list.sort((a, b) => b.count - a.count || a.d.name.localeCompare(b.d.name));
        else if (DKS.sort === 'format') list.sort((a, b) => a.d.format.localeCompare(b.d.format) || a.d.name.localeCompare(b.d.name));
    }
    // Always keep pinned favorites at the top
    list = list.slice().sort((a, b) => (b.d.pinned ? 1 : 0) - (a.d.pinned ? 1 : 0));

    // Result count + removable active filter chips (Archidekt / Moxfield pattern)
    const activeBar = $('dkActiveBar');
    if (activeBar) {
        const pills = [];
        if (DKS.q.trim()) pills.push(`<button type="button" class="dk-fpill" onclick="DKS.q=''; renderDeckPickerBody()">× Search: "${esc(DKS.q.trim())}"</button>`);
        if (DKS.fmt !== 'all') pills.push(`<button type="button" class="dk-fpill" onclick="DKS.fmt='all'; renderDeckPickerBody()">× Format: ${esc(FORMATS[DKS.fmt].name)}</button>`);
        if (DKS.status !== 'all') pills.push(`<button type="button" class="dk-fpill" onclick="DKS.status='all'; renderDeckPickerBody()">× Status: ${DKS.status === 'ready' ? 'Ready' : 'Needs fixes'}</button>`);
        DKS.colors.forEach(c => pills.push(`<button type="button" class="dk-fpill" onclick="dkToggleColor('${c}')">× Color: ${c}</button>`));
        activeBar.innerHTML = `<span class="note">Showing <strong>${list.length}</strong> of <strong>${profile.decks.length}</strong> deck${profile.decks.length === 1 ? '' : 's'}</span>`
            + (pills.length ? `<span class="dk-fpills">${pills.join('')}<button type="button" class="linkish" onclick="dkClearFilters()">Clear all</button></span>` : '');
    }

    if (!profile.decks.length) {
        wrap.innerHTML = `<div class="panel dk-empty">
            <h3>No decks yet</h3>
            <p class="note">Start a fresh Commander, Modern, or Casual deck above, import a Moxfield list, or grab a ready-to-play starter deck.</p>
            <div class="row" style="justify-content:center; margin-top:12px; gap:8px;">
                <button type="button" class="btn primary" onclick="newDeck('commander')">👑 New Commander</button>
                <button type="button" class="btn primary" onclick="newDeck('modern')">⚔️ New Modern</button>
                <button type="button" class="btn gold" onclick="starterPicker()">🎁 Starter Deck</button>
            </div>
        </div>`;
        return;
    }
    if (!list.length) {
        wrap.innerHTML = `<div class="panel dk-empty"><p class="note">No decks match your search or filters. <button type="button" class="linkish" onclick="dkClearFilters()">Reset filters</button></p></div>`;
        return;
    }

    if (DKS.view === 'table') {
        const rows = list.map(({ d, i, probs, cols, cmd, cmd2, count }) => {
            const pips = cols.length ? cols.map(c => `<span class="pip ${c}"></span>`).join('') : `<span class="pip C"></span>`;
            const target = d.format === 'commander' ? 100 : FORMATS[d.format].size;
            const sub = cmd ? `${esc(cmd.name)}${cmd2 ? ` &amp; ${esc(cmd2.name)}` : ''}` : '';
            return `<tr class="dk-trow${d.pinned ? ' pinned' : ''}">
                <td class="dk-tpin"><button type="button" class="dk-pin${d.pinned ? ' on' : ''}" onclick="dkTogglePin(${i})" title="${d.pinned ? 'Unpin' : 'Pin to top'}" aria-label="Pin deck">${d.pinned ? '★' : '☆'}</button></td>
                <td class="dk-tname"><button type="button" class="dk-tlink" onclick="editDeck(${i})"><strong>${esc(d.name)}</strong>${sub ? `<small>${sub}</small>` : ''}</button></td>
                <td class="dk-tcols"><span class="dk-pips-row">${pips}</span></td>
                <td class="dk-tfmt"><span class="badge">${d.format === 'commander' ? '👑 ' : ''}${FORMATS[d.format].name}</span></td>
                <td class="dk-tcnt"><strong>${count}</strong>${d.format === 'commander' ? `/${target}` : ''}</td>
                <td class="dk-tstat"><span class="dk-status ${probs.length ? 'warn' : 'ok'}" title="${esc(probs.join('\n'))}">${probs.length ? `⚠ ${probs.length}` : '✓ Ready'}</span></td>
                <td class="dk-tacts">
                    <button type="button" class="btn small primary" onclick="editDeck(${i})">Edit</button>
                    <button type="button" class="btn small" onclick="playtestSaved(${i})" title="Playtest">🧪</button>
                    <button type="button" class="btn small" onclick="cloneDeck(${i})" title="Clone">📋</button>
                    <button type="button" class="btn small danger" onclick="deleteDeck(${i})" title="Delete">🗑️</button>
                </td>
            </tr>`;
        }).join('');
        wrap.innerHTML = `<div class="panel dk-table-wrap"><table class="dk-table"><thead><tr><th></th><th>Deck</th><th>Colors</th><th>Format</th><th>Cards</th><th>Status</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`;
        return;
    }

    const cardsHTML = list.map(({ d, i, probs, cols, cmd, cmd2, count }) => {
        const cover = dkCoverImg(d);
        const target = d.format === 'commander' ? 100 : FORMATS[d.format].size;
        const sub = cmd ? `${esc(cmd.name)}${cmd2 ? ` &amp; ${esc(cmd2.name)}` : ''}` : (d.starter ? 'Starter deck' : FORMATS[d.format].name);
        return `<article class="dk-card${d.pinned ? ' pinned' : ''}">
            <div class="dk-card-art"${cover ? ` style="background-image:url('${esc(cover)}')"` : ''} onclick="editDeck(${i})" role="button" tabindex="0" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();editDeck(${i});}">
                <div class="dk-card-scrim">
                    <div class="dk-card-badges">
                        <button type="button" class="dk-pin${d.pinned ? ' on' : ''}" onclick="event.stopPropagation(); dkTogglePin(${i})" title="${d.pinned ? 'Unpin' : 'Pin to top'}" aria-label="Pin deck">${d.pinned ? '★' : '☆'}</button>
                        <span class="badge">${d.format === 'commander' ? '👑 ' : ''}${FORMATS[d.format].name}</span>
                        ${typeof dgBadge === 'function' ? dgBadge(dgDeckKind(d)) : ''}
                        <span class="dk-status ${probs.length ? 'warn' : 'ok'}" title="${esc(probs.join('\n'))}">${probs.length ? `⚠ ${probs.length} to fix` : '✓ Ready'}</span>
                    </div>
                    <div class="dk-card-title">
                        <h3>${esc(d.name)}</h3>
                        <p>${sub}</p>
                    </div>
                </div>
            </div>
            ${dkColorBarHTML(cols)}
            <div class="dk-card-foot">
                <div class="dk-card-meta">
                    <span class="note"><strong>${count}</strong>${d.format === 'commander' ? `/${target}` : ' cards'}</span>
                </div>
                <div class="dk-card-acts">
                    <button type="button" class="btn small primary" onclick="editDeck(${i})">✏️ Edit</button>
                    <button type="button" class="btn small" onclick="playtestSaved(${i})" title="Goldfish / Playtest">🧪 Playtest</button>
                    <button type="button" class="btn small" onclick="cloneDeck(${i})" title="Duplicate deck">📋</button>
                    <button type="button" class="btn small danger" onclick="deleteDeck(${i})" title="Delete deck">🗑️</button>
                </div>
            </div>
        </article>`;
    }).join('');
    wrap.innerHTML = `<div class="dk-grid">${cardsHTML}</div>`;
}

function renderStandaloneCollection(body) {
    const all = Object.entries(profile.collection).map(([id, n]) => ({ c: CARDS.get(id), n })).filter(e => e.c && e.n > 0);
    const totalCards = all.reduce((a, e) => a + e.n, 0);
    const totalVal = all.reduce((a, e) => a + (+e.c.usd || 0) * e.n, 0);
    const rarities = { common: 0, uncommon: 0, rare: 0, mythic: 0 };
    all.forEach(({ c, n }) => { const r = (c.rarity || '').toLowerCase(); if (rarities[r] !== undefined) rarities[r] += n; });
    body.innerHTML = `
        <div class="panel dk-toolbar">
            <div class="dk-search-row">
                <div class="dk-search-box">
                    <input type="search" id="colSearch" value="${esc(DKS.colQ)}" placeholder="🔍 Search collection by name, type, or text…" aria-label="Search your collection" oninput="DKS.colQ=this.value; renderStandaloneCollectionGrid()">
                    <kbd class="dk-kbd" title="Press / to search">/</kbd>
                </div>
                <select aria-label="Type" onchange="DKS.colType=this.value; renderStandaloneCollectionGrid()">
                    <option value=""${DKS.colType === '' ? ' selected' : ''}>Any type</option>
                    ${['Creature', 'Instant', 'Sorcery', 'Artifact', 'Enchantment', 'Planeswalker', 'Land'].map(t => `<option${DKS.colType === t ? ' selected' : ''}>${t}</option>`).join('')}
                </select>
                <select aria-label="Sort collection" onchange="DKS.colSort=this.value; renderStandaloneCollectionGrid()">
                    <option value="cmc"${DKS.colSort === 'cmc' ? ' selected' : ''}>Sort: Mana value</option>
                    <option value="name"${DKS.colSort === 'name' ? ' selected' : ''}>Sort: Name</option>
                    <option value="price"${DKS.colSort === 'price' ? ' selected' : ''}>Sort: Price</option>
                    <option value="owned"${DKS.colSort === 'owned' ? ' selected' : ''}>Sort: Copies owned</option>
                </select>
                <div class="seg dk-view-seg" role="group" aria-label="Collection view mode">
                    <button type="button" aria-pressed="${DKS.colView !== 'table'}" onclick="dkSetColView('grid')" title="Image grid">▦ Images</button>
                    <button type="button" aria-pressed="${DKS.colView === 'table'}" onclick="dkSetColView('table')" title="Compact table">☰ Table</button>
                </div>
            </div>
            <div class="dk-filter-row">
                <div class="dk-color-filters" role="group" aria-label="Filter collection by color">
                    ${['W', 'U', 'B', 'R', 'G', 'C'].map(c =>
                        `<button type="button" class="dk-cf${(DKS.colColors || []).includes(c) ? ' on' : ''}" onclick="dkToggleColColor('${c}')" title="Filter ${c}" aria-pressed="${(DKS.colColors || []).includes(c)}"><span class="pip ${c}"></span></button>`
                    ).join('')}
                    ${(DKS.colColors || []).length ? `<button type="button" class="linkish" onclick="DKS.colColors=[]; renderDeckPickerBody()">Clear colors</button>` : ''}
                </div>
                <div class="row" style="gap:8px; align-items:center;">
                    <select aria-label="Automation" onchange="DKS.colSup=this.value; renderStandaloneCollectionGrid()">
                        <option value="full"${DKS.colSup === 'full' ? ' selected' : ''}>Automated only</option>
                        <option value=""${DKS.colSup === '' ? ' selected' : ''}>Any automation</option>
                        <option value="partial"${DKS.colSup === 'partial' ? ' selected' : ''}>Partly</option>
                        <option value="none"${DKS.colSup === 'none' ? ' selected' : ''}>Not yet</option>
                    </select>
                    <span class="note" id="dkColCount"></span>
                </div>
            </div>
            <div id="dkColGrid" style="margin-top:6px;"></div>
        </div>
        <div class="mx-bar dk-col-bar">
            <span><strong>${totalCards.toLocaleString()}</strong> cards (${all.length.toLocaleString()} unique)</span>
            <span class="mx-price">${usd(totalVal)}</span>
            <span class="mx-kinds note">${rarities.mythic} mythic · ${rarities.rare} rare · ${rarities.uncommon} uncommon · ${rarities.common} common</span>
            <span class="mx-bar-end note">Basic lands are always free in deckbuilding.</span>
        </div>`;
    renderStandaloneCollectionGrid();
}

function renderStandaloneCollectionGrid() {
    const grid = $('dkColGrid');
    if (!grid) return;
    const q = DKS.colQ.trim().toLowerCase();
    const cols = DKS.colColors || [];
    const all = Object.entries(profile.collection).map(([id, n]) => ({ c: CARDS.get(id), n })).filter(e => e.c && e.n > 0);
    let list = all
        .filter(({ c }) => !q || c.fullName.toLowerCase().includes(q) || (c.type && c.type.toLowerCase().includes(q)) || (c.oracle && c.oracle.toLowerCase().includes(q)))
        .filter(({ c }) => !cols.length || ((cols.includes('C') && !(c.colors || []).length) || cols.filter(x => x !== 'C').some(x => (c.colors || []).includes(x))))
        .filter(({ c }) => !DKS.colType || c.type.includes(DKS.colType));
    const filtered = list.filter(({ c }) => !DKS.colSup || isBasic(c) || rulesFor(c).support === DKS.colSup);
    const hidden = list.length - filtered.length;
    if (DKS.colSort === 'name') filtered.sort((a, b) => a.c.name.localeCompare(b.c.name));
    else if (DKS.colSort === 'price') filtered.sort((a, b) => (+b.c.usd || 0) - (+a.c.usd || 0) || a.c.name.localeCompare(b.c.name));
    else if (DKS.colSort === 'owned') filtered.sort((a, b) => b.n - a.n || a.c.name.localeCompare(b.c.name));
    else filtered.sort((a, b) => a.c.cmc - b.c.cmc || a.c.name.localeCompare(b.c.name));

    if ($('dkColCount')) $('dkColCount').textContent = `Showing ${Math.min(filtered.length, 240)} of ${filtered.length.toLocaleString()}`;

    if (!filtered.length) {
        grid.innerHTML = `<p class="note">${all.length ? 'No cards match these filters.' : 'Your collection is empty — open some packs on the Packs tab!'}</p>`
            + (hidden ? `<p class="note">${hidden} more card${hidden === 1 ? '' : 's'} not fully automated yet. <button type="button" class="linkish" onclick="DKS.colSup=''; renderDeckPickerBody()">Show all</button></p>` : '');
        return;
    }

    if (DKS.colView === 'table') {
        const rows = filtered.slice(0, 240).map(({ c, n }) => `<tr class="dk-trow" onclick="dkCollectionClick('${c.id}')" style="cursor:pointer;">
            <td class="dk-tcnt"><strong>×${n}</strong></td>
            <td class="dk-tname"><strong>${esc(c.name)}</strong><small>${esc(c.type || '')}</small></td>
            <td>${costHTML(c.cost)}</td>
            <td class="note">${esc(c.setName || '')}</td>
            <td>${supportBadge(c)}</td>
            <td class="dk-tcnt">${c.usd ? usd(+c.usd) : '<span class="note">—</span>'}</td>
        </tr>`).join('');
        grid.innerHTML = `<div class="dk-table-wrap"><table class="dk-table"><thead><tr><th>Qty</th><th>Card</th><th>Cost</th><th>Set</th><th>Rules</th><th>Price</th></tr></thead><tbody>${rows}</tbody></table></div>`
            + (filtered.length > 240 ? `<p class="note" style="margin-top:8px;">Showing first 240 of ${filtered.length} matching cards — narrow your search to see more.</p>` : '')
            + (hidden ? `<p class="note" style="margin-top:4px;">${hidden} more card${hidden === 1 ? '' : 's'} not fully automated yet. <button type="button" class="linkish" onclick="DKS.colSup=''; renderDeckPickerBody()">Show all</button></p>` : '');
        return;
    }

    grid.innerHTML = `<div class="cards">${filtered.slice(0, 240).map(({ c, n }) => `
        <button type="button" class="ctile" onclick="dkCollectionClick('${c.id}')" title="${esc(c.name)}">
            ${c.imgS || c.img ? `<img src="${c.img || c.imgS}" alt="${esc(c.name)}" loading="lazy">` : `<div class="noimg">${esc(c.name)}</div>`}
            <span class="cnt">×${n}</span>
            <span class="meta">${esc(c.name)}<br>${supportBadge(c)}${c.usd ? ` · ${usd(+c.usd)}` : ''}</span>
        </button>`).join('')}</div>`
        + (filtered.length > 240 ? `<p class="note" style="margin-top:8px;">Showing first 240 of ${filtered.length} matching cards — narrow your search to see more.</p>` : '')
        + (hidden ? `<p class="note" style="margin-top:4px;">${hidden} more card${hidden === 1 ? '' : 's'} not fully automated yet. <button type="button" class="linkish" onclick="DKS.colSup=''; renderDeckPickerBody()">Show all</button></p>` : '');
}

// Press "/" on the Decks or Collection view to jump straight to search (Moxfield pattern)
document.addEventListener('keydown', e => {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable)) return;
    const vd = document.getElementById('view-decks');
    if (!vd || vd.classList.contains('hidden')) return;
    const target = editing ? $('mxFind') : (DKS.tab === 'collection' ? $('colSearch') : $('dkSearch'));
    if (target) { e.preventDefault(); target.focus(); target.select(); }
});

function bxMobTab(t) {
    const b = $('builder');
    if (!b) return;
    b.dataset.mobTab = t;
    document.querySelectorAll('#mxMobTabs .mx-mtab').forEach(btn => {
        const on = btn.dataset.mt === t;
        btn.classList.toggle('on', on);
        btn.setAttribute('aria-selected', on ? 'true' : 'false');
    });
}

function newDeck(format) {
    editing = { id: `d${Date.now()}`, name: `My ${FORMATS[format].name} deck`, format, cards: {}, commander: null, starter: false, isNew: true };
    openBuilder();
}
function editDeck(i) {
    editing = JSON.parse(JSON.stringify(profile.decks[i]));
    editing.index = i;
    openBuilder();
}
function deleteDeck(i) {
    const d = profile.decks[i];
    if (!d) return;
    if ($('deckPicker').dataset.confirm !== String(i)) {
        $('deckPicker').dataset.confirm = String(i);
        toast(`Click Delete again to delete "${d.name}".`);
        return;
    }
    delete $('deckPicker').dataset.confirm;
    profile.decks.splice(i, 1);
    saveProfile();
    renderDeckPicker();
}

// ---- The builder, laid out like Moxfield (2026-10-06, owner's request) ----
// A head with Playtest / Bulk edit / Save and a "Find and add cards" box, a
// sticky preview of the card under the pointer, the deck in type groups
// (or by mana value, color or automation) in columns or as picture stacks,
// then the mana curve, color stats, hypergeometric math & test hands, and a summary bar.
const BX_GROUPS = { type: 'Type', mv: 'Mana value', color: 'Color', support: 'Automation' };
const BX_SORTS = { name: 'Name', mv: 'Mana value', price: 'Price' };
let BX = Object.assign({ view: 'text', group: 'type', sort: 'name' }, store.get('builderPrefs', {}));
let BXS = { hover: null, curveSel: null, hand: [], lib: [], mull: 0, hgPreset: 'lands', hgK: 36, hgTurn: 1, hgPlay: true, hgWant: 3 };
function bxPref(k, v) { BX[k] = v; store.set('builderPrefs', { view: BX.view, group: BX.group, sort: BX.sort }); renderDeckPanel(); }

async function openBuilder() {
    $('deckPicker').classList.add('hidden');
    $('builder').classList.remove('hidden');
    bxMobTab('deck');
    $('collectionGrid').innerHTML = '<div class="loading">Loading cards...</div>';
    $('fSupport').value = 'full'; // only Automated cards by default (owner, 2026-10-06)
    BXS = { hover: null, curveSel: null, hand: [], lib: [], mull: 0, hgPreset: 'lands', hgK: null, hgTurn: 3, hgPlay: true, hgWant: 3 };
    renderBuilderHead();
    await loadBasics().catch(() => {});
    await cardsByIds([...Object.keys(profile.collection), ...Object.keys(editing.cards), editing.commander, editing.commander2].filter(Boolean));
    renderBuilderHead();
    renderCollection();
    renderDeckPanel();
    if (bxPool().length >= 7) bxDeal();
}

function cardColorsKey(c) { return c.colors.length > 1 ? 'M' : (c.colors[0] || 'C'); }

function usableIn(deck, c) {
    if (!legalNow(c, deck.format)) return false;
    const cmd = deck.commander && CARDS.get(deck.commander);
    if (cmd && c.ci.some(col => !cmd.ci.includes(col))) return false;
    return true;
}
// The cards you can add: your collection (a starter deck: its own cards), plus the free basics
function builderPool() {
    const ids = editing.starter ? Object.keys(editing.cards) : Object.keys(profile.collection);
    const out = new Map();
    [...ids, ...Object.values(BASIC_IDS)].forEach(id => { const c = CARDS.get(id); if (c) out.set(id, c); });
    return [...out.values()];
}
function autoOk(c) { const sup = $('fSupport').value; return !sup || isBasic(c) || rulesFor(c).support === sup; }
function setAutoFilter(v) { $('fSupport').value = v; renderCollection(); mxFindRender(true); }
function autoNoteHTML() {
    return $('fSupport').value === 'full'
        ? 'Showing only cards the game fully automates. <button type="button" class="linkish" onclick="setAutoFilter(\'\')">Show all cards</button>'
        : `Showing ${$('fSupport').value === '' ? 'all cards' : $('fSupport').selectedOptions[0].textContent.toLowerCase() + ' cards'}. <button type="button" class="linkish" onclick="setAutoFilter('full')">Automated only</button>`;
}
function inDeckCount(id) { return (editing.cards[id] || 0) + (editing.commander === id ? 1 : 0) + (editing.commander2 === id ? 1 : 0); }

let dbCmcFilter = '';
function dbSetColor(c) {
    const sel = $('fColor');
    if (sel) sel.value = sel.value === c && c !== '' ? '' : c;
    dbSyncColorPips();
    renderCollection();
}
function dbSyncColorPips() {
    const val = $('fColor') ? $('fColor').value : '';
    document.querySelectorAll('#dbColorPips .db-pip').forEach(b => b.classList.toggle('on', b.dataset.c === val));
}
function dbSetCmc(mv) {
    dbCmcFilter = dbCmcFilter === mv && mv !== '' ? '' : mv;
    document.querySelectorAll('#dbCmcPips .db-cmc').forEach(b => b.classList.toggle('on', b.dataset.mv === dbCmcFilter));
    renderCollection();
}
function renderDeckCurveMini() {
    const el = $('mxCurveMini'); if (!el || !editing) return;
    const bins = [0, 0, 0, 0, 0, 0, 0];
    Object.entries(editing.cards || {}).forEach(([id, n]) => {
        const c = CARDS.get(id);
        if (!c || /\bLand\b/.test(c.type || '')) return;
        const mv = Math.max(0, Math.min(6, Math.floor(Number(c.cmc) || 0)));
        bins[mv] += n;
    });
    const max = Math.max(1, ...bins);
    el.innerHTML = bins.map((n, i) => {
        const h = n ? Math.max(18, Math.round((n / max) * 100)) : 6;
        return `<span class="dcm-bar${n ? ' has' : ''}" title="${i === 6 ? '6+' : i} mana: ${n} card${n === 1 ? '' : 's'}"><i style="height:${h}%"></i><small>${i === 6 ? '6+' : i}</small></span>`;
    }).join('');
}

function renderCollection() {
    if (!editing) return;
    dbSyncColorPips();
    renderDeckCurveMini();
    const q = $('fName').value.trim().toLowerCase();
    const col = $('fColor').value, type = $('fType').value, legal = $('fLegal').checked;
    const all = editing.starter ? Object.keys(editing.cards).map(id => CARDS.get(id)).filter(Boolean) : Object.keys(profile.collection).map(id => CARDS.get(id)).filter(Boolean);
    const base = all
        .filter(c => !q || c.fullName.toLowerCase().includes(q) || (c.type && c.type.toLowerCase().includes(q)) || (c.oracle && c.oracle.toLowerCase().includes(q)))
        .filter(c => !col || cardColorsKey(c) === col)
        .filter(c => !dbCmcFilter || (dbCmcFilter === '6+' ? (Number(c.cmc) || 0) >= 6 : Math.floor(Number(c.cmc) || 0) === Number(dbCmcFilter)))
        .filter(c => !type || c.type.includes(type))
        .filter(c => !legal || usableIn(editing, c));
    const list = base.filter(autoOk).sort((a, b) => a.cmc - b.cmc || a.name.localeCompare(b.name));
    const hidden = base.length - list.length;
    if ($('mxBrowseCount')) $('mxBrowseCount').textContent = `${list.length.toLocaleString()} matching card${list.length === 1 ? '' : 's'}`;
    if ($('mxAutoNote')) $('mxAutoNote').innerHTML = autoNoteHTML();
    $('collectionGrid').innerHTML = (list.length ? list.map(c => {
        const owned = editing.starter ? '' : profile.collection[c.id] || 0;
        const used = inDeckCount(c.id);
        return `<button type="button" class="ctile${owned !== '' && used >= owned ? ' dim' : ''}" onclick="collectionClick('${c.id}')" onmouseenter="mxHover('${c.id}')" title="${esc(c.name)}">
            ${c.imgS || c.img ? `<img src="${c.img || c.imgS}" alt="${esc(c.name)}" loading="lazy">` : `<div class="noimg">${esc(c.name)}</div>`}
            ${owned !== '' ? `<span class="cnt">${used}/${owned}</span>` : ''}
            <span class="meta">${esc(c.name)}<br>${supportBadge(c)}</span>
        </button>`;
    }).join('') : `<p class="note">${all.length ? 'No cards match these filters.' : 'No cards yet - open packs to fill your collection.'}</p>`)
        + (hidden ? `<p class="note" style="grid-column:1/-1;">${hidden} more card${hidden === 1 ? '' : 's'} the game doesn't fully automate yet. <button type="button" class="linkish" onclick="setAutoFilter('')">Show them</button></p>` : '');
}

function collectionClick(id) {
    const c = CARDS.get(id);
    const R = rulesFor(c);
    const canCmd = editing.format === 'commander' && canBeCommander(c);
    showCardSheet(id, `
        <button class="btn primary" onclick="addToDeck('${id}'); closeSheet();">➕ Add to deck</button>
        ${editing.cards[id] ? `<button class="btn" onclick="removeFromDeck('${id}'); closeSheet();">➖ Remove one</button>` : ''}
        ${canCmd ? `<button class="btn gold" onclick="setCommander('${id}'); closeSheet();">👑 Make commander</button>` : ''}
        ${secondCommanderButton(c)}`);
}
// "Make second commander" when this card can lead the deck together with the current commander
function secondCommanderButton(c) {
    if (editing.format !== 'commander' || !editing.commander || editing.commander === c.id || editing.commander2 === c.id) return '';
    const kind = pairKind(CARDS.get(editing.commander), c);
    return kind ? `<button class="btn gold" onclick="setSecondCommander('${c.id}'); closeSheet();">👑 Make second commander (${esc(kind)})</button>` : '';
}

// Adds one copy; false (with a toast) when the format or your collection says no
function addToDeck(id, quiet) {
    const c = CARDS.get(id);
    const F = FORMATS[editing.format];
    const n = editing.cards[id] || 0;
    if (!isBasic(c)) {
        if (n >= F.copies && !anyCopies(c)) { if (!quiet) toast(`${F.name} allows ${F.copies === 1 ? 'one copy' : `${F.copies} copies`} of ${c.name}.`); return false; }
        const owned = profile.collection[id] || 0;
        if (!editing.starter && n + (editing.commander === id ? 1 : 0) + (editing.commander2 === id ? 1 : 0) >= owned) { if (!quiet) toast(`You only own ${owned} ${c.name}.`); return false; }
        if (editing.format === 'commander' && (editing.commander === id || editing.commander2 === id)) { if (!quiet) toast(`${c.name} is already your commander.`); return false; }
    }
    if (editing.commander && c.ci.some(col => !deckCi(editing).includes(col)) && !landIgnoresIdentity(c, editing)) { if (!quiet) toast(`${c.name} is outside your commander's colors.`); return false; }
    editing.cards[id] = n + 1;
    if (!quiet) builderChanged();
    return true;
}
function removeFromDeck(id, all) {
    if (!editing.cards[id]) return;
    editing.cards[id] = all ? 0 : editing.cards[id] - 1;
    if (!editing.cards[id]) delete editing.cards[id];
    builderChanged();
}
function takeFromMain(id) { if (editing.cards[id]) { editing.cards[id]--; if (!editing.cards[id]) delete editing.cards[id]; } }
function setCommander(id) {
    const c = CARDS.get(id);
    if (isBackground(c)) { setSecondCommander(id); return; }
    takeFromMain(id);
    if (editing.commander && editing.commander !== id) editing.cards[editing.commander] = (editing.cards[editing.commander] || 0) + 1;
    editing.commander = id;
    if (editing.commander2 === id) editing.commander2 = null;
    // a second commander that doesn't go with the new one goes back to the main deck
    const c2 = editing.commander2 && CARDS.get(editing.commander2);
    if (c2 && pairProblem(c, c2)) { editing.cards[c2.id] = (editing.cards[c2.id] || 0) + 1; editing.commander2 = null; toast(`${c2.name} went back to the main deck: it doesn't pair with ${c.name}.`); }
    renderBuilderHead();
    builderChanged();
}
function setSecondCommander(id) {
    const c = CARDS.get(id), first = editing.commander && CARDS.get(editing.commander);
    if (!first) { toast('Pick your first commander before the second one.'); return; }
    const pp = pairProblem(first, c);
    if (pp) { toast(pp); return; }
    takeFromMain(id);
    if (editing.commander2 && editing.commander2 !== id) editing.cards[editing.commander2] = (editing.cards[editing.commander2] || 0) + 1;
    editing.commander2 = id;
    renderBuilderHead();
    builderChanged();
}
function unsetCommander(which) {
    const id = which || editing.commander;
    if (!id) return;
    if (id === editing.commander2) { editing.commander2 = null; }
    else if (id === editing.commander) { const c2 = editing.commander2 && CARDS.get(editing.commander2); editing.commander = c2 && canBeCommander(c2) ? c2.id : null; if (c2 && editing.commander === c2.id) editing.commander2 = null; else if (c2) { editing.cards[c2.id] = (editing.cards[c2.id] || 0) + 1; editing.commander2 = null; } }
    else return;
    editing.cards[id] = (editing.cards[id] || 0) + 1;
    renderBuilderHead();
    builderChanged();
}
async function addBasic(color, n = 1) {
    if (!editing) return;
    await loadBasics();
    const id = BASIC_IDS[color];
    if (!id) { toast('Couldn\'t load basic lands.'); return; }
    if (editing.commander && !deckCi(editing).includes(color)) { toast(`${BASIC_FOR[color]} is outside your commander's colors.`); return; }
    editing.cards[id] = (editing.cards[id] || 0) + n;
    builderChanged();
}
function builderChanged() { renderDeckPanel(); renderCollection(); mxFindRender(true); }

// ---- Head: atmospheric Moxfield-style commander hero banner, actions, find and add ----
function renderBuilderHead() {
    const d = editing;
    const cover = dkCoverImg(d);
    const cols = dkColorsOf(d);
    const cmd = d.commander && CARDS.get(d.commander);
    const cmd2 = d.commander2 && CARDS.get(d.commander2);
    const pips = cols.length ? cols.map(c => `<span class="pip ${c}"></span>`).join('') : `<span class="pip C"></span>`;
    const head = $('mxHead');
    head.classList.add('mx-hero-panel');
    head.innerHTML = `
        <div class="mx-hero"${cover ? ` style="background-image:url('${esc(cover)}')"` : ''}>
            <div class="mx-hero-scrim">
                <div class="mx-hero-top">
                    <div class="mx-hero-id">
                        <div class="mx-hero-badges">
                            <span class="badge">${d.format === 'commander' ? '👑 ' : ''}${FORMATS[d.format].name}</span>
                            <span class="dk-pips-row">${pips}</span>
                            ${d.starter ? '<span class="badge">Starter</span>' : ''}
                        </div>
                        <input type="text" id="deckName" class="mx-hero-name" value="${esc(d.name)}" aria-label="Deck name" oninput="editing.name = this.value">
                        ${cmd ? `<div class="mx-hero-sub">${esc(cmd.name)}${cmd2 ? ` &amp; ${esc(cmd2.name)}` : ''}</div>` : ''}
                    </div>
                    <div class="mx-actions">
                        <button class="btn gold" onclick="playtestDeck()">🧪 Playtest</button>
                        <button class="btn" onclick="if (typeof deckLabJump === 'function') deckLabJump()" title="Run Turn-4 stress test, AI Gauntlet &amp; A/B card swap tests">🔬 Deck Lab</button>
                        <button class="btn" onclick="bulkEdit()">✏️ Bulk edit</button>
                        ${typeof drFromBuilder === 'function' ? '<button class="btn" onclick="drFromBuilder()" title="Open this deck in a room your friends can edit with you">👥 Build together</button>' : ''}
                        <button class="btn primary" onclick="saveDeck()">💾 Save</button>
                        <button class="btn" onclick="closeBuilder()">← Back</button>
                    </div>
                </div>
            </div>
        </div>
        ${dkColorBarHTML(cols)}
        <div class="mx-hero-find">
            <div class="mx-find">
                <input type="search" id="mxFind" placeholder="🔍 Find and add cards to your deck… (press /)" autocomplete="off" aria-label="Find and add cards"
                    oninput="mxFindRender()" onfocus="mxFindRender()" onkeydown="mxFindKey(event)" onblur="setTimeout(() => $('mxFindList') && $('mxFindList').classList.add('hidden'), 150)">
                <div class="mx-find-list hidden" id="mxFindList" role="listbox" aria-label="Matching cards"></div>
            </div>
            <div class="note" id="mxAutoNote">${autoNoteHTML()}</div>
        </div>`;
}
let mxFindHits = [];
function mxFindRender(keepClosed) {
    const inp = $('mxFind'), el = $('mxFindList');
    if (!inp || !el || !editing) return;
    const q = inp.value.trim().toLowerCase();
    if (!q) { el.classList.add('hidden'); el.innerHTML = ''; mxFindHits = []; return; }
    const base = builderPool().filter(c => c.fullName.toLowerCase().includes(q) && usableIn(editing, c));
    const list = base.filter(autoOk).sort((a, b) => b.fullName.toLowerCase().startsWith(q) - a.fullName.toLowerCase().startsWith(q) || a.name.localeCompare(b.name)).slice(0, 12);
    const hidden = base.length - base.filter(autoOk).length;
    mxFindHits = list.map(c => c.id);
    el.innerHTML = (list.length ? list.map((c, i) => {
        const owned = editing.starter || isBasic(c) ? '' : `${inDeckCount(c.id)}/${profile.collection[c.id] || 0}`;
        return `<button type="button" class="mx-find-row${i === 0 ? ' first' : ''}" role="option" onmousedown="event.preventDefault()" onclick="mxFindAdd('${c.id}')" onmouseenter="mxHover('${c.id}')">
            <span class="nm">${esc(c.fullName)}</span>${costHTML(c.cost)}${rulesFor(c).support !== 'full' && !isBasic(c) ? supportBadge(c) : ''}<span class="note">${owned}</span><span class="mx-add">＋</span></button>`;
    }).join('') : `<div class="note mx-find-none">No match in ${editing.starter ? 'this deck' : 'your collection'}.</div>`)
        + (hidden ? `<div class="note mx-find-none">${hidden} more not fully automated - <button type="button" class="linkish" onmousedown="event.preventDefault()" onclick="setAutoFilter('')">show all</button></div>` : '');
    if (!keepClosed || document.activeElement === inp) el.classList.remove('hidden');
}
function mxFindKey(e) {
    if (e.key === 'Enter' && mxFindHits[0]) { e.preventDefault(); mxFindAdd(mxFindHits[0]); }
    if (e.key === 'Escape') { e.target.value = ''; mxFindRender(); }
}
function mxFindAdd(id) { if (addToDeck(id)) toast(`Added ${CARDS.get(id).name}.`); }

// ---- Mana symbols and the preview ----
function costHTML(cost) {
    if (!cost) return '';
    return `<span class="mx-cost" aria-label="${esc(cost)}" title="${esc(cost)}">${(cost.match(/\{[^}]+\}/g) || []).map(t => {
        const s = t.slice(1, -1), col = (s.match(/[WUBRGC]/) || [''])[0];
        return `<i class="ms${col ? ` ${col}` : ''}">${/^[WUBRGC]$/.test(s) ? '' : esc(s.replace('/', '').replace(/[WUBRG]/g, ''))}</i>`;
    }).join('')}</span>`;
}
function mxHover(id) { if (BXS.hover === id) return; BXS.hover = id; renderPreview(); }
function renderPreview() {
    const el = $('mxPreview');
    if (!el || !editing) return;
    const first = Object.keys(editing.cards).map(id => CARDS.get(id)).find(c => c && !isBasic(c));
    const c = CARDS.get(BXS.hover) || CARDS.get(editing.commander) || first;
    if (!c) { el.innerHTML = '<div class="note">Point at a card to see it here.</div>'; return; }
    const R = rulesFor(c);
    el.innerHTML = `${c.img ? `<img src="${c.img}" alt="${esc(c.fullName)}">` : `<div class="noimg">${esc(c.fullName)}</div>`}
        <div class="mx-pv-meta"><strong>${esc(c.fullName)}</strong>
            <div class="note">${esc(c.setName || '')}${c.rarity ? ` · ${esc(c.rarity)}` : ''}</div>
            <div class="mx-pv-price">${c.usd ? usd(+c.usd) : '<span class="note">No price</span>'} ${isBasic(c) ? '' : supportBadge(c)}</div>
            ${R.why && !isBasic(c) ? `<div class="note">${esc(R.why)}</div>` : ''}</div>`;
}

// ---- The deck ----
const BX_COLOR_NAMES = { W: 'White', U: 'Blue', B: 'Black', R: 'Red', G: 'Green', M: 'Multicolor', C: 'Colorless' };
function bxGroupOf(c) {
    const R = rulesFor(c);
    if (BX.group === 'support') return isBasic(c) ? 'full' : R.support;
    if (R.kind === 'land' && BX.group !== 'type') return 'land';
    if (BX.group === 'mv') return `mv${Math.min(7, Math.round(c.cmc))}`;
    if (BX.group === 'color') return cardColorsKey(c);
    return TYPE_GROUPS.some(([k]) => k === R.kind) ? R.kind : 'other';
}
function bxGroups() {
    if (BX.group === 'mv') return [...[0, 1, 2, 3, 4, 5, 6].map(i => [`mv${i}`, `${i} mana`]), ['mv7', '7+ mana'], ['land', 'Lands']];
    if (BX.group === 'color') return [...['W', 'U', 'B', 'R', 'G', 'M', 'C'].map(k => [k, BX_COLOR_NAMES[k]]), ['land', 'Lands']];
    if (BX.group === 'support') return [['full', 'Automated'], ['partial', 'Partly automated'], ['none', 'Not yet castable']];
    return TYPE_GROUPS;
}
function bxSort(a, b) {
    if (BX.sort === 'mv') return a.c.cmc - b.c.cmc || a.c.name.localeCompare(b.c.name);
    if (BX.sort === 'price') return (+b.c.usd || 0) - (+a.c.usd || 0) || a.c.name.localeCompare(b.c.name);
    return a.c.name.localeCompare(b.c.name);
}
function bxRowHTML(c, n, isCmd) {
    const sup = isBasic(c) ? 'full' : rulesFor(c).support;
    if (BX.view === 'visual') return `<button type="button" class="mx-vc" onmouseenter="mxHover('${c.id}')" onclick="mxRowMenu('${c.id}')" aria-label="${n} ${esc(c.fullName)}">
        ${c.img || c.imgS ? `<img src="${c.img || c.imgS}" alt="" loading="lazy">` : `<span class="noimg">${esc(c.fullName)}</span>`}${n > 1 ? `<span class="mx-vq">×${n}</span>` : ''}${sup !== 'full' ? `<span class="badge sup-${sup} mx-vs">${sup === 'none' ? '!' : '~'}</span>` : ''}</button>`;
    return `<div class="mx-row" onmouseenter="mxHover('${c.id}')">
        <span class="n">${n}</span>
        <button type="button" class="nm" onclick="mxRowMenu('${c.id}')">${esc(c.fullName)}</button>
        ${typeof deckLabCardBadge === 'function' ? deckLabCardBadge(editing, c) : ''}
        ${sup !== 'full' ? `<span class="badge sup-${sup}" title="${sup === 'none' ? 'Not yet castable' : 'Partly automated'}">${sup === 'none' ? '!' : '~'}</span>` : ''}
        ${typeof synBadge === 'function' ? synBadge(c, isCmd) : ''}
        ${costHTML(c.cost)}
        ${isCmd ? '' : `<span class="mx-q"><button type="button" onclick="removeFromDeck('${c.id}')" aria-label="Remove one ${esc(c.name)}">−</button><button type="button" onclick="addToDeck('${c.id}')" aria-label="Add one ${esc(c.name)}">+</button></span>`}
        <button type="button" class="mx-menu" onclick="mxRowMenu('${c.id}')" aria-label="More for ${esc(c.name)}">▾</button>
    </div>`;
}
function mxRowMenu(id) {
    const c = CARDS.get(id);
    if (!c) return;
    const R = rulesFor(c);
    const isCmd = editing.commander === id || editing.commander2 === id;
    const canCmd = editing.format === 'commander' && canBeCommander(c) && !isCmd;
    showCardSheet(id, isCmd
        ? `<button class="btn" onclick="unsetCommander('${id}'); closeSheet();">↩ Move to the main deck</button>`
        : `<button class="btn primary" onclick="addToDeck('${id}'); closeSheet();">＋ Add one</button>
           ${editing.cards[id] ? `<button class="btn" onclick="removeFromDeck('${id}'); closeSheet();">− Remove one</button>` : ''}
           ${editing.cards[id] && typeof deckLabTestCut === 'function' ? `<button class="btn" onclick="closeSheet(); deckLabTestCut('${id}');">⚖️ Test cutting in Deck Lab</button>` : ''}
           ${editing.cards[id] > 1 ? `<button class="btn danger" onclick="removeFromDeck('${id}', true); closeSheet();">✖ Remove all ${editing.cards[id]}</button>` : ''}
           ${canCmd ? `<button class="btn gold" onclick="setCommander('${id}'); closeSheet();">👑 Make commander</button>` : ''}
           ${secondCommanderButton(c)}`);
}
// Tokens the deck's cards make, read from their text
function deckTokens(entries) {
    const map = new Map();
    entries.forEach(({ c }) => {
        const t = [c.text, c.back && c.back.text].filter(Boolean).join(' ');
        const found = new Set();
        for (const m of t.matchAll(/\b(\d+\/\d+|X\/X) ((?:(?:white|blue|black|red|green|colorless|and) )*)((?:[A-Z][a-z]+ )*[A-Z][a-z]+) (?:artifact )?(?:enchantment )?creature tokens?/g)) found.add(`${m[1]} ${m[2]}${m[3]}`.replace(/\s+/g, ' '));
        for (const m of t.matchAll(/\b(Treasure|Food|Clue|Blood|Map|Powerstone|Gold|Junk|Incubator|Shard|Lander|Mutagen) tokens?\b/g)) found.add(m[1]);
        found.forEach(k => { if (!map.has(k)) map.set(k, []); map.get(k).push(c.name); });
    });
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
}

function renderDeckPanel() {
    const d = editing;
    if (!d) return;
    const entries = Object.entries(d.cards).map(([id, n]) => ({ c: CARDS.get(id), n })).filter(e => e.c);
    const probs = deckProblems(d);
    const cmd = d.commander && CARDS.get(d.commander), cmd2 = d.commander2 && CARDS.get(d.commander2);
    const groups = bxGroups().map(([k, label]) => {
        const rows = entries.filter(e => bxGroupOf(e.c) === k).sort(bxSort);
        if (!rows.length) return '';
        const n = rows.reduce((a, r) => a + r.n, 0);
        const value = rows.reduce((a, r) => a + (+r.c.usd || 0) * r.n, 0);
        return `<section class="mx-group"><h3>${label} <span class="mx-gn">(${n})</span><span class="mx-gv">${value ? usd(value) : ''}</span></h3><div class="${BX.view === 'visual' ? 'mx-stack' : 'mx-rows'}">${rows.map(({ c, n }) => bxRowHTML(c, n)).join('')}</div></section>`;
    }).join('');
    const tokens = deckTokens([...entries, ...(cmd ? [{ c: cmd, n: 1 }] : []), ...(cmd2 ? [{ c: cmd2, n: 1 }] : [])]);
    const sup = typeof deckSupportSummary === 'function' ? deckSupportSummary(d) : null;
    const supMiss = sup ? (sup.none.length + sup.partial.length) : 0;
    const reqSupBtn = sup && supMiss > 0
        ? `<button type="button" class="btn small gold" onclick="reportDeckSupportPanel(editing)" title="Send this deck's ${supMiss} unautomated/partial cards to the dev queue">🛠️ Request Support (${supMiss})</button>`
        : '';
    $('deckPanel').innerHTML = `
        <div class="mx-tools">
            <div class="seg" role="group" aria-label="View">
                <button type="button" aria-pressed="${BX.view === 'text'}" onclick="bxPref('view', 'text')">☰ Text</button>
                <button type="button" aria-pressed="${BX.view === 'visual'}" onclick="bxPref('view', 'visual')">🂠 Visual</button>
            </div>
            <label class="note">Group by <select onchange="bxPref('group', this.value)">${Object.entries(BX_GROUPS).map(([k, v]) => `<option value="${k}"${BX.group === k ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
            <label class="note">Sort by <select onchange="bxPref('sort', this.value)">${Object.entries(BX_SORTS).map(([k, v]) => `<option value="${k}"${BX.sort === k ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
            ${reqSupBtn}
        </div>
        ${probs.length ? `<details class="mx-probs"><summary class="warn">⚠ ${probs.length} thing${probs.length === 1 ? '' : 's'} to fix before this deck can play</summary><ul>${probs.map(p => `<li>${esc(p)}</li>`).join('')}</ul></details>` : ''}
        ${typeof deckLabInlineStrip === 'function' ? deckLabInlineStrip(d) : ''}
        <div class="mx-cols${BX.view === 'visual' ? ' visual' : ''}">
            ${d.format === 'commander' ? `<section class="mx-group mx-cmd"><h3>Commander${cmd2 ? 's' : ''} <span class="mx-gn">(${(cmd ? 1 : 0) + (cmd2 ? 1 : 0)})</span></h3>${cmd ? `<div class="${BX.view === 'visual' ? 'mx-stack' : 'mx-rows'}">${bxRowHTML(cmd, 1, true)}${cmd2 ? bxRowHTML(cmd2, 1, true) : ''}</div>${cmd2 ? `<p class="note">Together: ${esc(pairKind(cmd, cmd2) || 'not a legal pair')}.</p>` : `<p class="note">A partner, Friends forever, Background or Doctor\'s companion goes in the second slot: open it and choose 👑 Make second commander.</p>${legacyPartnerId(d) ? `<p class="note"><strong>${esc(CARDS.get(legacyPartnerId(d)).name)}</strong> is in the main deck but pairs with your commander. <button type="button" class="btn small gold" onclick="moveToCommandZone('${legacyPartnerId(d)}')">👑 Move it to the command zone</button></p>` : ''}`}` : '<p class="note">None yet. Open a legendary creature and choose 👑 Make commander.</p>'}</section>` : ''}
            ${groups || (d.format === 'commander' ? '' : '<p class="note">No cards yet. Use "Find and add cards" above, or browse your collection below.</p>')}
            ${tokens.length ? `<section class="mx-group"><h3>Tokens <span class="mx-gn">(${tokens.length})</span></h3><div class="mx-rows">${tokens.map(([t, from]) => `<div class="mx-row mx-token" title="Made by ${esc(from.join(', '))}"><span class="n"></span><span class="nm">${esc(t)}</span><span class="note">${esc(from.length === 1 ? from[0] : `${from.length} cards`)}</span></div>`).join('')}</div></section>` : ''}
        </div>`;
    renderPreview();
    renderBuilderStats(entries, cmd, cmd2);
    renderBuilderBar(entries, cmd, probs);
}

// ---- Stats: mana curve, colors, test hands & hypergeometric calculator ----
function renderBuilderStats(entries, cmd, cmd2) {
    const all = [...entries, ...(cmd ? [{ c: cmd, n: 1 }] : []), ...(cmd2 ? [{ c: cmd2, n: 1 }] : [])];
    $('mxStats').innerHTML = `
        <div class="panel mx-stat mx-stat-wide deck-lab-panel" id="mxDeckLab">${typeof deckLabHTML === 'function' ? deckLabHTML(editing) : ''}</div>
        <div class="panel mx-stat"><h3>Mana curve</h3>${mxCurveHTML(all)}</div>
        <div class="panel mx-stat"><h3>Colors &amp; Mana</h3>${mxColorsHTML(all)}</div>
        <div class="panel mx-stat mx-stat-wide"><h3>🃏 Test hands</h3><div id="mxHand">${mxHandHTML()}</div></div>
        <div class="panel mx-stat mx-stat-wide"><h3>📐 Hypergeometric calculator</h3><div id="mxHyper">${mxHyperHTML()}</div></div>`;
}
function mxCurveHTML(all) {
    const perm = Array(8).fill(0), spl = Array(8).fill(0);
    let n = 0, mv = 0;
    all.forEach(({ c, n: q }) => {
        const k = rulesFor(c).kind;
        if (k === 'land') return;
        const i = Math.min(7, Math.round(c.cmc));
        (['instant', 'sorcery'].includes(k) ? spl : perm)[i] += q;
        n += q; mv += c.cmc * q;
    });
    const W = 300, H = 150, padB = 18, padT = 16, slot = W / 8, bw = Math.min(26, slot - 8);
    const max = Math.max(1, ...perm.map((v, i) => v + spl[i]));
    const sy = v => (v / max) * (H - padB - padT);
    const seg = (x, yBase, h, round, cls) => {
        if (h <= 0) return '';
        const top = yBase - h, r = round ? Math.min(4, h / 2) : 0;
        return `<path class="${cls}" d="M${x},${yBase} V${top + r} ${r ? `Q${x},${top} ${x + r},${top}` : ''} H${x + bw - r} ${r ? `Q${x + bw},${top} ${x + bw},${top + r}` : ''} V${yBase} Z"></path>`;
    };
    const cols = perm.map((p, i) => {
        const s = spl[i], x = i * slot + (slot - bw) / 2, base = H - padB;
        const hp = sy(p), hs = sy(s), gap = p && s ? 2 : 0;
        const label = i === 7 ? '7+' : String(i);
        const sel = BXS.curveSel === i;
        return `<g class="cv-col${sel ? ' sel' : ''}" onclick="bxCurvePick(${i})" role="button" tabindex="0" onkeydown="if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); bxCurvePick(${i}); }" aria-label="Mana value ${label}: ${p} permanent${p === 1 ? '' : 's'}, ${s} spell${s === 1 ? '' : 's'}">
            <title>Mana value ${label}: ${p} permanent${p === 1 ? '' : 's'}, ${s} instant${s === 1 ? '' : 's'}/sorcer${s === 1 ? 'y' : 'ies'}</title>
            <rect x="${i * slot}" y="0" width="${slot}" height="${H}" class="cv-hit"></rect>
            ${seg(x, base, hp, !s, 'cv-bar')}${seg(x, base - hp - gap, hs - (gap && hs > gap ? 0 : 0), true, 'cv-bar2')}
            ${p + s ? `<text x="${x + bw / 2}" y="${base - hp - hs - gap - 4}" class="cv-val">${p + s}</text>` : ''}
            <text x="${x + bw / 2}" y="${H - 4}" class="cv-axis">${label}</text></g>`;
    }).join('');
    const pick = BXS.curveSel;
    const picked = pick === null ? [] : all.filter(({ c }) => rulesFor(c).kind !== 'land' && Math.min(7, Math.round(c.cmc)) === pick).sort((a, b) => a.c.name.localeCompare(b.c.name));
    return `<div class="mx-curve">
        <svg viewBox="0 0 ${W} ${H}" class="curve-svg" role="img" aria-label="Mana curve">
            <line x1="0" x2="${W}" y1="${H - padB}" y2="${H - padB}" class="cv-base"></line>${cols}</svg>
        <div class="mx-legend note"><span><i class="lg cv1"></i>Permanents</span><span><i class="lg cv2"></i>Instants &amp; sorceries</span></div>
        <div class="note">Average mana value <strong>${n ? (mv / n).toFixed(2) : '0'}</strong> (nonland cards). ${pick === null ? 'Tap a bar to list its cards.' : ''}</div>
        ${pick !== null ? `<div class="mx-curve-pick"><div class="lane-label">Mana value ${pick === 7 ? '7+' : pick} (${picked.reduce((a, e) => a + e.n, 0)}) <button type="button" class="linkish" onclick="bxCurvePick(null)">close</button></div>
            ${picked.length ? picked.map(({ c, n }) => `<div class="mx-row" onmouseenter="mxHover('${c.id}')"><span class="n">${n}</span><button type="button" class="nm" onclick="mxRowMenu('${c.id}')">${esc(c.fullName)}</button>${costHTML(c.cost)}</div>`).join('') : '<p class="note">No cards.</p>'}</div>` : ''}
        <details class="note"><summary>Curve as a table</summary><table class="pos-table"><tr><th></th>${perm.map((_, i) => `<th>${i === 7 ? '7+' : i}</th>`).join('')}</tr><tr><th>Permanents</th>${perm.map(v => `<td>${v}</td>`).join('')}</tr><tr><th>Spells</th>${spl.map(v => `<td>${v}</td>`).join('')}</tr></table></details>
    </div>`;
}
function bxCurvePick(i) { BXS.curveSel = BXS.curveSel === i ? null : i; renderDeckPanel(); }

// Cost symbols per color (nonland cards) against the colors the lands and mana sources make
function deckColorStats(all) {
    const sym = { W: 0, U: 0, B: 0, R: 0, G: 0 }, prod = { W: 0, U: 0, B: 0, R: 0, G: 0 };
    all.forEach(({ c, n }) => {
        const R = rulesFor(c);
        if (R.kind !== 'land') (c.cost.match(/\{[^}]+\}/g) || []).forEach(t => COLORS.forEach(col => { if (t.includes(col)) sym[col] += n; }));
        if (R.mana) COLORS.forEach(col => { if (R.mana.colors.includes(col)) prod[col] += n; });
    });
    return { sym, prod };
}
function mxColorsHTML(all) {
    const { sym, prod } = deckColorStats(all);
    const cmd = editing.commander && CARDS.get(editing.commander), cmdCi = cmd ? deckCi(editing) : [];
    // The deck's colors: the commanders', else the colors in its costs (else what its lands make)
    const cols = cmd ? COLORS.filter(c => cmdCi.includes(c)) : COLORS.some(c => sym[c]) ? COLORS.filter(c => sym[c]) : COLORS.filter(c => prod[c]);
    const ts = cols.reduce((a, c) => a + sym[c], 0), tp = cols.reduce((a, c) => a + prod[c], 0);
    const pct = (v, t) => t ? Math.round(100 * v / t) : 0;
    const target = editing.format === 'casual' ? 40 : FORMATS[editing.format].size;
    const fill = Math.max(0, target - deckCount(editing));
    const allowed = cmd ? COLORS.filter(c => cmdCi.includes(c)) : COLORS;
    // Live Land Count Recommendation (scaled by format + average nonland mana value)
    const curLands = all.filter(({ c }) => rulesFor(c).kind === 'land').reduce((a, e) => a + e.n, 0);
    const nonLands = all.filter(({ c }) => rulesFor(c).kind !== 'land');
    const nlCount = nonLands.reduce((a, e) => a + e.n, 0);
    const avgMv = nlCount ? nonLands.reduce((a, e) => a + (e.c.cmc || 0) * e.n, 0) / nlCount : 2.8;
    const baseRec = editing.format === 'commander' ? 37 : editing.format === 'limited' ? 17 : editing.format === 'casual' ? 17 : 24;
    const recLands = Math.max(12, Math.min(44, Math.round(baseRec + (avgMv - 2.8) * (editing.format === 'commander' ? 2.2 : 1.5))));
    const landDiff = recLands - curLands;
    const landTip = `<div class="land-rec ${Math.abs(landDiff) <= 2 ? 'ok' : 'warn'}">🗺️ Lands: <strong>${curLands}</strong> / ~${recLands} recommended${landDiff > 2 ? ` · add ~${landDiff} more` : landDiff < -2 ? ` · could cut ~${-landDiff}` : ' · looking balanced ✓'}</div>`;
    return `${cols.length ? cols.map(c => {
        const ps = pct(sym[c], ts), pp = pct(prod[c], tp), short = ts && pp + 10 < ps;
        return `<div class="mx-color">
            <div class="mx-cl"><span class="pip ${c}"></span> ${BX_COLOR_NAMES[c]}${short ? ' <span class="warn" title="Fewer sources than this color\'s share of your costs">⚠ low on sources</span>' : ''}</div>
            <div class="mx-cbar" title="${sym[c]} ${BX_COLOR_NAMES[c].toLowerCase()} symbol${sym[c] === 1 ? '' : 's'} in mana costs"><span class="lbl">Symbols</span><span class="track"><i class="m-${c}" style="width:${ps}%"></i></span><span class="v">${ps}%</span></div>
            <div class="mx-cbar" title="${prod[c]} land${prod[c] === 1 ? '' : 's'} and mana source${prod[c] === 1 ? '' : 's'} that make ${BX_COLOR_NAMES[c].toLowerCase()}"><span class="lbl">Mana</span><span class="track"><i class="m-${c}" style="width:${pp}%"></i></span><span class="v">${pp}%</span></div>
        </div>`;
    }).join('') : '<p class="note">Add some colored cards to see how your mana lines up.</p>'}
        ${landTip}
        <div class="lane-label" style="margin-top:10px;">Quick add basics</div>
        <div class="row">${allowed.map(c => `<button type="button" class="btn small" onclick="addBasic('${c}')"><span class="pip ${c}"></span> ${BASIC_FOR[c]}</button>`).join('')}</div>
        <div class="row" style="margin-top:6px;"><button type="button" class="btn small" onclick="fillBasics()"${fill && ts ? '' : ' disabled'}>Fill to ${target} with basics${fill ? ` (+${fill})` : ''}</button><span class="note">split by your cost symbols</span></div>`;
}
async function fillBasics() {
    const target = editing.format === 'casual' ? 40 : FORMATS[editing.format].size;
    const need = target - deckCount(editing);
    if (need <= 0) return;
    await loadBasics();
    const all = Object.entries(editing.cards).map(([id, n]) => ({ c: CARDS.get(id), n })).filter(e => e.c);
    if (editing.commander) all.push({ c: CARDS.get(editing.commander), n: 1 });
    if (editing.commander2) all.push({ c: CARDS.get(editing.commander2), n: 1 });
    const { sym } = deckColorStats(all);
    const cmd = editing.commander && CARDS.get(editing.commander), cmdCi = cmd ? deckCi(editing) : [];
    const cols = COLORS.filter(c => sym[c] && (!cmd || cmdCi.includes(c)));
    if (!cols.length) { toast('Add colored cards first, so the split has something to follow.'); return; }
    const split = landSplit(cols.map(c => ({ card: { cost: `{${c}}`.repeat(sym[c]) }, n: 1 })), cols, need);
    Object.entries(split).forEach(([c, k]) => { if (k > 0 && BASIC_IDS[c]) editing.cards[BASIC_IDS[c]] = (editing.cards[BASIC_IDS[c]] || 0) + k; });
    toast(`Added ${need} basic land${need === 1 ? '' : 's'}: ${Object.entries(split).filter(([, k]) => k > 0).map(([c, k]) => `${k} ${BASIC_FOR[c]}`).join(', ')}.`);
    builderChanged();
}

// Sample hand: 7 from the shuffled deck, London Mulligan, Draw, Deal another hand
function bxPool() {
    const pool = [];
    Object.entries(editing.cards).forEach(([id, n]) => { const c = CARDS.get(id); if (c) for (let i = 0; i < n; i++) pool.push(c); });
    return pool;
}
function bxDeal(resetMull = true) {
    const lib = shuffle(bxPool());
    BXS.hand = lib.splice(0, 7);
    BXS.lib = lib;
    if (resetMull) BXS.mull = 0;
    if ($('mxHand')) $('mxHand').innerHTML = mxHandHTML();
}
function bxMulligan() {
    const pool = bxPool();
    if (pool.length < 7) return;
    BXS.mull = Math.min(6, (BXS.mull || 0) + 1);
    bxDeal(false);
}
function bxDraw() {
    if (!BXS.lib.length) { toast('No cards left to draw.'); return; }
    BXS.hand.push(BXS.lib.shift());
    if ($('mxHand')) $('mxHand').innerHTML = mxHandHTML();
}
function hyperC(n, k) { if (k < 0 || k > n) return 0; k = Math.min(k, n - k); let r = 1; for (let i = 1; i <= k; i++) r = r * (n - k + i) / i; return r; }
function hyperPMF(N, K, n, k) {
    if (N <= 0 || n < 0 || n > N || K < 0 || K > N || k < 0 || k > K || k > n) return 0;
    const denom = hyperC(N, n);
    return denom ? (hyperC(K, k) * hyperC(N - K, n - k)) / denom : 0;
}
function hyperAtLeast(N, K, n, want) {
    if (want <= 0) return 1;
    if (N <= 0 || n <= 0 || K < want) return 0;
    let sum = 0;
    const hi = Math.min(K, n);
    for (let k = want; k <= hi; k++) sum += hyperPMF(N, K, n, k);
    return Math.min(1, Math.max(0, sum));
}
function bxHgCounts(pool) {
    let lands = 0, creatures = 0, spells = 0, artifacts = 0;
    pool.forEach(c => {
        const k = rulesFor(c).kind;
        if (k === 'land') lands++;
        else if (k === 'creature') creatures++;
        else if (k === 'instant' || k === 'sorcery') spells++;
        else if (k === 'artifact') artifacts++;
    });
    return { lands, creatures, spells, artifacts };
}
function bxHgSet(patch) {
    Object.assign(BXS, patch);
    if ($('mxHyper')) $('mxHyper').innerHTML = mxHyperHTML();
}
function mxHyperHTML() {
    const pool = bxPool();
    const N = pool.length;
    if (N < 7) return '<p class="note">Add at least 7 cards to run hypergeometric odds.</p>';
    const counts = bxHgCounts(pool);
    const preset = BXS.hgPreset || 'lands';
    let K = preset === 'custom'
        ? Math.max(0, Math.min(N, Number(BXS.hgK ?? 8)))
        : (counts[preset] ?? counts.lands);
    if (preset === 'custom' && BXS.hgK == null) { BXS.hgK = Math.min(N, 8); K = BXS.hgK; }
    const turn = Math.max(0, Math.min(12, Number(BXS.hgTurn ?? 3)));
    const onPlay = BXS.hgPlay !== false;
    const want = Math.max(1, Math.min(7, Number(BXS.hgWant ?? 3)));
    const seen = Math.min(N, turn === 0 ? 7 : (onPlay ? 6 + turn : 7 + turn));
    const pAtLeast = hyperAtLeast(N, K, seen, want);
    const pExact = hyperPMF(N, K, seen, want);
    const pZero = hyperPMF(N, K, seen, 0);
    const avg = (seen * K) / N;
    const pct = Math.round(pAtLeast * 1000) / 10;
    const tone = pct >= 80 ? 'ok' : pct >= 55 ? 'gold' : 'warn';
    const presets = [
        ['lands', `🗺️ Lands (${counts.lands})`],
        ['creatures', `⚔️ Creatures (${counts.creatures})`],
        ['spells', `⚡ Spells (${counts.spells})`],
        ['artifacts', `💎 Artifacts (${counts.artifacts})`],
        ['custom', '🎯 Custom']
    ];
    const curveTurns = [0, 2, 3, 4, 5].map(t => {
        const s = Math.min(N, t === 0 ? 7 : (onPlay ? 6 + t : 7 + t));
        const p = Math.round(hyperAtLeast(N, K, s, want) * 100);
        return `<div class="hg-tcell${t === turn ? ' on' : ''}" onclick="bxHgSet({hgTurn:${t}})" role="button" tabindex="0"><span>${t === 0 ? 'Open 7' : `Turn ${t}`}</span><strong>${p}%</strong></div>`;
    }).join('');
    return `<div class="hg-calc">
        <div class="hg-presets" role="group" aria-label="Card group preset">
            ${presets.map(([k, lbl]) => `<button type="button" class="chip${preset === k ? ' on' : ''}" onclick="bxHgSet({hgPreset:'${k}'${k === 'custom' ? `,hgK:${K}` : ''}})">${lbl}</button>`).join('')}
        </div>
        <div class="hg-controls">
            <label class="hg-ctl"><span>Copies in deck (K)</span>
                <div class="hg-stepper">
                    <button type="button" class="btn small" onclick="bxHgSet({hgPreset:'custom',hgK:${Math.max(0, K - 1)}})" aria-label="Decrease copies">−</button>
                    <input type="number" min="0" max="${N}" value="${K}" aria-label="Copies in deck" onchange="bxHgSet({hgPreset:'custom',hgK:Math.max(0,Math.min(${N},Number(this.value)||0))})">
                    <button type="button" class="btn small" onclick="bxHgSet({hgPreset:'custom',hgK:${Math.min(N, K + 1)}})" aria-label="Increase copies">＋</button>
                </div>
            </label>
            <label class="hg-ctl"><span>Want at least (k)</span>
                <div class="seg" role="group" aria-label="Minimum copies wanted">
                    ${[1, 2, 3, 4].map(w => `<button type="button" aria-pressed="${want === w}" onclick="bxHgSet({hgWant:${w}})">≥${w}</button>`).join('')}
                </div>
            </label>
            <label class="hg-ctl"><span>By turn</span>
                <select aria-label="By turn" onchange="bxHgSet({hgTurn:Number(this.value)})">
                    <option value="0"${turn === 0 ? ' selected' : ''}>Opening 7</option>
                    ${[1, 2, 3, 4, 5, 6, 7, 8].map(t => `<option value="${t}"${turn === t ? ' selected' : ''}>Turn ${t}</option>`).join('')}
                </select>
            </label>
            <label class="hg-ctl"><span>Seat</span>
                <div class="seg" role="group" aria-label="On the play or draw">
                    <button type="button" aria-pressed="${onPlay}" onclick="bxHgSet({hgPlay:true})">Play</button>
                    <button type="button" aria-pressed="${!onPlay}" onclick="bxHgSet({hgPlay:false})">Draw</button>
                </div>
            </label>
        </div>
        <div class="hg-result">
            <div class="hg-hero">
                <div class="hg-pct ${tone}">${pct.toFixed(1)}%</div>
                <div class="hg-desc">
                    <strong>Chance of ≥ ${want} cop${want === 1 ? 'y' : 'ies'}</strong>
                    <span class="note">${K} of ${N} cards · ${seen} cards seen (${turn === 0 ? 'opening 7' : `Turn ${turn}, on the ${onPlay ? 'play' : 'draw'}`})</span>
                </div>
            </div>
            <div class="hg-meter" aria-hidden="true"><i class="${tone}" style="width:${pct}%"></i></div>
            <div class="hg-metrics">
                <div><span>Exact (= ${want})</span><strong>${(pExact * 100).toFixed(1)}%</strong></div>
                <div><span>Miss (= 0)</span><strong>${(pZero * 100).toFixed(1)}%</strong></div>
                <div><span>Expected avg</span><strong>${avg.toFixed(2)}</strong></div>
            </div>
        </div>
        <div class="hg-turns" aria-label="Turn-by-turn odds">${curveTurns}</div>
    </div>`;
}
function mxHandHTML() {
    const pool = bxPool();
    const N = pool.length, L = pool.filter(c => rulesFor(c).kind === 'land').length;
    if (N < 7) return '<p class="note">Add at least 7 cards to deal a sample hand.</p>';
    const hand = BXS.hand;
    const lands = hand.filter(c => rulesFor(c).kind === 'land').length;
    const early = hand.filter(c => rulesFor(c).kind !== 'land' && (c.cmc || 0) <= 2).length;
    const draws = Math.max(0, hand.length - 7);
    const p24 = [2, 3, 4].reduce((a, k) => a + hyperPMF(N, L, 7, k), 0);
    return `<div class="mx-hand">${hand.map((c, i) => `<button type="button" class="th-card" style="--i:${i}" onclick="showCardSheet('${c.id}')" onmouseenter="mxHover('${c.id}')" title="${esc(c.name)}">${c.imgS || c.img ? `<img src="${c.img || c.imgS}" alt="${esc(c.name)}">` : `<span class="noimg">${esc(c.name)}</span>`}</button>`).join('')}</div>
        <div class="row" style="margin-top:10px; gap:6px; flex-wrap:wrap;">
            <button type="button" class="btn small primary" onclick="bxDeal(true)">🃏 New 7</button>
            <button type="button" class="btn small" onclick="bxMulligan()">🔄 Mulligan${BXS.mull ? ` (${BXS.mull})` : ''}</button>
            <button type="button" class="btn small" onclick="bxDraw()"${BXS.lib.length ? '' : ' disabled'}>${typeof uiIco === 'function' ? uiIco('phase-draw', '', 16) : '➕ '}Draw${draws ? ` (T${draws + 1})` : ''}</button>
            <button type="button" class="btn small gold" onclick="playtestDeck()">🧪 Playtest</button>
        </div>
        <div class="hg-hand-stats">
            <span>🗺️ <strong>${lands}</strong> land${lands === 1 ? '' : 's'}</span>
            <span>⚡ <strong>${early}</strong> turn 1–2 play${early === 1 ? '' : 's'}</span>
            ${BXS.mull ? `<span class="warn">Mulligan #${BXS.mull} (bottom ${BXS.mull})</span>` : ''}
            <span class="note">Avg opening lands: <strong>${(7 * L / N).toFixed(1)}</strong> · <strong>${Math.round(p24 * 100)}%</strong> hands have 2–4 lands</span>
        </div>`;
}

// ---- The bar along the bottom ----
function renderBuilderBar(entries, cmd, probs) {
    const d = editing;
    const main = entries.reduce((a, e) => a + e.n, 0);
    const value = [...entries, ...(cmd ? [{ c: cmd, n: 1 }] : [])].reduce((a, e) => a + (+e.c.usd || 0) * e.n, 0);
    const kinds = {};
    entries.forEach(({ c, n }) => { const k = rulesFor(c).kind; kinds[k] = (kinds[k] || 0) + n; });
    const F = FORMATS[d.format];
    $('mxBar').innerHTML = `
        <span><strong>${deckCount(d)}</strong>${d.format === 'commander' ? '/100' : ''} ${d.format === 'commander' ? 'cards' : 'main deck'}</span>
        ${d.format === 'commander' ? `<span class="${cmd ? 'ok' : 'warn'}">Commander ${cmd ? '✓' : '✗'}</span>` : `<span class="note">${F.name} · ${F.size}+</span>`}
        <span class="mx-price" title="TCGplayer market prices from Scryfall">${usd(value)}</span>
        <span class="mx-kinds note">${TYPE_GROUPS.filter(([k]) => kinds[k]).map(([k, l]) => `${l} ${kinds[k]}`).join(' · ')}</span>
        <span class="mx-bar-end">${(() => { const m = d.starter ? { need: [] } : deckMissing(d); const k = m.need.reduce((a, x) => a + x.n, 0); return k ? `<button type="button" class="btn small gold" onclick="buyMissing()" title="${cashOn() ? `Buy the ${k} cards this deck uses that you don't own, with shop cash (you have ${usd(profile.usd || 0)})` : `Add the ${k} cards this deck uses that you don't own (free in Sandbox)`}">${cashOn() ? `🛒 Buy missing (${k} · ${usd(m.cost)})` : `➕ Add missing (${k})`}</button>` : ''; })()}${probs.length ? `<span class="warn" title="${esc(probs.join('\n'))}">⚠ ${probs.length} to fix</span>` : '<span class="ok">✓ Ready</span>'}
        <button type="button" class="btn small primary" onclick="saveDeck()">💾 Save</button></span>`;
}

// ---- Bulk edit: the whole list as text ----
function bulkEdit() {
    const d = editing;
    const lines = [];
    if (d.commander && CARDS.get(d.commander)) lines.push(`1 ${CARDS.get(d.commander).fullName} *CMDR*`);
    if (d.commander2 && CARDS.get(d.commander2)) lines.push(`1 ${CARDS.get(d.commander2).fullName} *CMDR*`);
    Object.entries(d.cards).map(([id, n]) => ({ c: CARDS.get(id), n })).filter(e => e.c).sort((a, b) => a.c.name.localeCompare(b.c.name)).forEach(({ c, n }) => lines.push(`${n} ${c.fullName}`));
    menuSheet('Bulk edit', `<p class="note">One card per line, like "4 Lightning Bolt".${d.format === 'commander' ? ' Put *CMDR* after your commander (and after a second commander, such as a partner or a Background).' : ''} ${d.starter ? '' : 'Only cards you own (and basic lands) can go in.'}</p>
        <textarea id="bulkText" rows="16" spellcheck="false" aria-label="Deck list">${esc(lines.join('\n'))}</textarea>
        <div class="row" style="margin-top:8px;"><button class="btn primary" onclick="applyBulkEdit()">Apply</button></div>
        <div id="bulkNote" class="note" style="margin-top:6px;"></div>`);
}
async function applyBulkEdit() {
    const d = editing;
    const lines = $('bulkText').value.split('\n').map(l => l.trim()).filter(l => l && !/^(\/\/|#)/.test(l) && !/^(deck|sideboard|commander|maybeboard)$/i.test(l));
    const parsed = lines.map(l => {
        const m = l.match(/^(\d+)\s*x?\s+(.+?)$/i) || [null, '1', l];
        let name = m[2], cmdr = false;
        if (/\*CMDR\*/i.test(name)) { cmdr = true; name = name.replace(/\*CMDR\*/ig, ''); }
        name = name.replace(/\s*\([A-Z0-9]+\)\s*[\w-]*\s*$/, '').replace(/\s*\*F\*\s*$/i, '').trim();
        return { n: Math.max(1, parseInt(m[1], 10) || 1), name, cmdr };
    });
    const byName = new Map();
    const index = c => { [c.fullName, c.name].forEach(nm => { const k = nm.toLowerCase(); const prev = byName.get(k); if (!prev || (!profile.collection[prev.id] && profile.collection[c.id])) byName.set(k, c); }); };
    builderPool().forEach(index);
    Object.keys(d.cards).forEach(id => CARDS.get(id) && index(CARDS.get(id)));
    if (d.commander && CARDS.get(d.commander)) index(CARDS.get(d.commander));
    if (d.commander2 && CARDS.get(d.commander2)) index(CARDS.get(d.commander2));
    if (d.starter) {
        const missing = parsed.filter(p => !byName.has(p.name.toLowerCase())).map(p => p.name);
        if (missing.length) { $('bulkNote').textContent = 'Looking up cards...'; (await cardsByNames(missing)).forEach(index); }
    }
    const F = FORMATS[d.format];
    const cards = {}, notes = [];
    let commander = null, commander2 = null;
    for (const p of parsed) {
        const c = byName.get(p.name.toLowerCase());
        if (!c) { notes.push(`"${p.name}": ${d.starter ? 'not found' : 'not in your collection'}.`); continue; }
        if (p.cmdr && d.format === 'commander') { if (commander && !commander2) commander2 = c.id; else commander = c.id; continue; }
        let n = p.n;
        if (!isBasic(c)) {
            const owned = d.starter ? Infinity : profile.collection[c.id] || 0;
            const cap = Math.min(anyCopies(c) ? owned : F.copies, owned) - (cards[c.id] || 0);
            if (n > cap) { notes.push(`${c.name}: ${Math.max(0, cap)} instead of ${n} (${owned < F.copies ? `you own ${owned}` : `${F.copies} max`}).`); n = Math.max(0, cap); }
        }
        if (n) cards[c.id] = (cards[c.id] || 0) + n;
    }
    if (commander2) { const [x, y] = orderCommanders(CARDS.get(commander), CARDS.get(commander2)); commander = x.id; commander2 = y.id; if (pairProblem(x, y)) { notes.push(pairProblem(x, y)); commander2 = null; } }
    [commander, commander2].forEach(id => { if (id && cards[id]) { cards[id]--; if (!cards[id]) delete cards[id]; } });
    d.cards = cards;
    if (d.format === 'commander') { d.commander = commander || (d.commander && parsed.some(p => p.cmdr) ? null : d.commander); d.commander2 = commander ? commander2 : (parsed.some(p => p.cmdr) ? null : d.commander2) || null; }
    builderChanged();
    if (notes.length) $('bulkNote').innerHTML = `Applied, with changes:<br>${notes.map(esc).join('<br>')}`;
    else { closeSheet(); toast('Deck list updated.'); }
}

const TYPE_GROUPS = [['creature', 'Creatures'], ['instant', 'Instants'], ['sorcery', 'Sorceries'], ['artifact', 'Artifacts'], ['enchantment', 'Enchantments'], ['planeswalker', 'Planeswalkers'], ['battle', 'Battles'], ['land', 'Lands'], ['other', 'Other']];

function saveDeck() {
    const d = { ...editing };
    delete d.index; delete d.isNew;
    if (editing.index !== undefined) profile.decks[editing.index] = d;
    else { profile.decks.push(d); editing.index = profile.decks.length - 1; }
    saveProfile();
    toast(`Saved "${d.name}".`);
}
function closeBuilder() { editing = null; renderDeckPicker(); }

// ---------------------------------------------------------------------
// Decklists from Moxfield (2026-10-07, owner's request): paste a list,
// buy the cards you don't own with in-game shop cash, or face it.
// Moxfield's API doesn't let other sites read it, so lists are pasted
// (Moxfield: Export -> Copy for Moxfield / MTGA / plain text).
// ---------------------------------------------------------------------
const IMPORT_NO_PRICE = 0.25; // a card Scryfall has no price for costs this much
// "1 Sol Ring (CMR) 263 *F*", "4x Lightning Bolt", section headers, *CMDR*
function parseDeckText(text) {
    const out = { commander: [], main: [], side: [], unread: [] };
    let section = 'main', blocks = [[]];
    const HEAD = { commander: 'commander', commanders: 'commander', deck: 'main', main: 'main', mainboard: 'main', maindeck: 'main', sideboard: 'side', maybeboard: 'side', considering: 'side', companion: 'side', tokens: 'side', attractions: 'side', stickers: 'side' };
    for (let raw of String(text || '').split(/\r?\n/)) {
        const line = raw.trim();
        if (!line) { if (blocks[blocks.length - 1].length) blocks.push([]); continue; }
        const head = line.replace(/^\/\/\s*|^#\s*/, '').replace(/[:\s]*(\(\d+\))?$/, '').toLowerCase();
        if (HEAD[head] && !/^\d/.test(line)) { section = HEAD[head]; blocks.push([]); continue; }
        if (/^(\/\/|#)/.test(line)) continue;
        const m = line.match(/^(?:SB:\s*)?(\d+)\s*x?\s+(.+?)$/i) || [null, '1', line];
        let name = m[2], set = null, num = null, cmdr = false, foil = false;
        if (/\*CMDR\*/i.test(name)) { cmdr = true; name = name.replace(/\*CMDR\*/ig, ''); }
        if (/\*[FE]\*/.test(name)) { foil = true; name = name.replace(/\*[FE]\*/g, ''); }
        name = name.replace(/\s+#\S.*$/, '').replace(/\s+\^[^^]*\^/g, '').trim();
        const sm = name.match(/^(.+?)\s+\(([A-Za-z0-9]{2,6})\)(?:\s+([A-Za-z0-9★\-]+))?$/) || name.match(/^(.+?)\s+\[([A-Za-z0-9]{2,6})(?::([A-Za-z0-9★\-]+))?\]$/);
        if (sm) { name = sm[1].trim(); set = sm[2].toLowerCase(); num = sm[3] || null; }
        const rawName = name; // a few real names have a single slash ("Summon: Choco/Mog"): kept to look up when the " // " spelling finds nothing
        name = name.replace(/\s*\/\/?\s*/g, ' // '); // "Life / Death", "Life/Death"
        if (!name) { out.unread.push(line); continue; }
        const e = { n: Math.max(1, parseInt(m[1], 10) || 1), name, set, num, foil, line, raw: rawName };
        const where = cmdr ? 'commander' : /^SB:/i.test(line) ? 'side' : section;
        out[where].push(e);
        blocks[blocks.length - 1].push({ e, where });
    }
    // MTGO / Moxfield plain exports put the commander in a last short block after a blank line
    blocks = blocks.filter(b => b.length);
    if (!out.commander.length && blocks.length > 1) {
        const last = blocks[blocks.length - 1];
        const mainCount = out.main.reduce((a, e) => a + e.n, 0);
        if (last.length <= 2 && last.every(x => x.e.n === 1 && x.where !== 'commander') && mainCount - last.length >= 97 && mainCount <= 101) {
            last.forEach(x => { const arr = out[x.where]; arr.splice(arr.indexOf(x.e), 1); out.commander.push(x.e); });
        }
    }
    return out;
}
// The cards for a parsed list: the printing named in the list when Scryfall has it, else any printing
async function resolveDeckCards(entries) {
    const want = entries.filter(e => e.set && e.num);
    const bySetNum = new Map();
    if (want.length) {
        const { found } = await fetchCollection(want.map(e => ({ set: e.set, collector_number: e.num })));
        // Only when the printing is the card named (a wrong number falls back to the name)
        const named = new Set(want.map(e => `${e.set}:${e.num}:${e.name.toLowerCase()}`));
        found.forEach(c => { if (named.has(`${c.set}:${c.num}:${c.fullName.toLowerCase()}`) || named.has(`${c.set}:${c.num}:${c.name.toLowerCase()}`)) bySetNum.set(`${c.set}:${c.num}`, c); });
    }
    const byName = await cardsByNames(entries.filter(e => !bySetNum.has(`${e.set}:${e.num}`)).map(e => e.name).concat(entries.filter(e => e.raw && e.raw !== e.name && /\S\/\S/.test(e.raw)).map(e => e.raw)));
    // Archidekt writes double-faced cards as "Storm the Vault // Vault of Catlacan": look those up by the front face
    const faces = entries.filter(e => / \/\/ /.test(e.name) && !bySetNum.has(`${e.set}:${e.num}`) && !byName.get(e.name.toLowerCase())).map(e => e.name.split(' // ')[0]);
    if (faces.length) (await cardsByNames(faces)).forEach((v, k) => { if (!byName.has(k)) byName.set(k, v); });
    const out = entries.map(e => ({ ...e, card: bySetNum.get(`${e.set}:${e.num}`) || byName.get(e.name.toLowerCase()) || (e.raw && byName.get(e.raw.toLowerCase())) || byName.get(e.name.split(' // ')[0].toLowerCase()) || null }));
    // A bulk name lookup can answer a card name that is only the BACK face of a two-faced card with that two-faced card (Regrowth gives
    // "Emeritus of Abundance // Regrowth"), which matches nothing above: ask for the exact name instead (2026-12-07, owner's Roxanne deck).
    const lost = [...new Set(out.filter(x => !x.card).map(x => x.name))];
    const exact = new Map();
    for (const name of lost.slice(0, 20)) { const c = await sfJSON(`${SF}/cards/named?exact=${encodeURIComponent(name)}`); if (c && c.object === 'card') exact.set(name.toLowerCase(), remember(c)); }
    if (exact.size) { persistCards(); out.forEach(x => { if (!x.card) x.card = exact.get(x.name.toLowerCase()) || null; }); }
    return out;
}
const importPrice = card => parseFloat(card.usd || card.usdFoil) || IMPORT_NO_PRICE;
// Your owned printings of a card, by name
function ownedByName() {
    const map = new Map();
    Object.keys(profile.collection).forEach(id => { const c = CARDS.get(id); if (c && profile.collection[id] > 0) { const k = c.fullName.toLowerCase(); if (!map.has(k)) map.set(k, []); map.get(k).push(id); } });
    return map;
}

let IMP = null; // the list being imported
function importDialog() {
    menuSheet('📥 Import a decklist', `
        <p class="note">Paste a list from Moxfield (<strong>Export → Copy</strong>; the Moxfield, MTGA and plain text formats all work), Archidekt or MTG Arena. Cards you own are used first; ${cashOn() ? `the rest are bought at Scryfall's TCGplayer price with your shop cash (<strong>${usd(profile.usd || 0)}</strong>). Basic lands are free. Earn more cash in the 🏪 Shop.` : 'the rest are added to your collection for free (Sandbox has no shop cash).'}</p>
        <textarea id="impText" rows="12" spellcheck="false" placeholder="1 Atraxa, Praetors' Voice (2X2) 190&#10;1 Sol Ring&#10;..." aria-label="Decklist">${esc(IMP ? IMP.text : '')}</textarea>
        <div class="row" style="margin-top:8px;">
            <input type="text" id="impName" placeholder="Deck name" value="${esc(IMP ? IMP.name : '')}" aria-label="Deck name" style="flex:1 1 180px;">
            <select id="impFormat" aria-label="Format"><option value="auto">Format: work it out</option><option value="commander">Commander</option><option value="modern">Modern</option><option value="casual">Casual</option></select>
            <button class="btn primary" onclick="checkImport()">Check prices</button>
        </div>
        <div id="impOut" style="margin-top:10px;"></div>`);
    $('sheetHost').querySelector('.sheet').classList.add('wide');
}
// The second commander of an imported list: a marked one that pairs with the first, else the only card in the list that does
function impSecondFor(rows, cmd, marked) {
    if (!cmd) return null;
    const pairs = r => r.card && r !== cmd && pairKind(cmd.card, r.card);
    return (marked || []).find(pairs) || (rows.filter(pairs).length === 1 ? rows.find(pairs) : null) || null;
}
function impPickCmd(i) { IMP.cmdRow = IMP.rows[i]; IMP.cmd2Row = impSecondFor(IMP.rows, IMP.cmdRow, []); renderImport(); }
function impPickCmd2(i) { IMP.cmd2Row = i === '' ? null : IMP.rows[i]; renderImport(); }
async function checkImport() {
    const text = $('impText').value;
    const parsed = parseDeckText(text);
    const all = [...parsed.commander, ...parsed.main];
    if (!all.length) { $('impOut').innerHTML = '<p class="warn">No cards found in that text.</p>'; return; }
    $('impOut').innerHTML = '<div class="loading">Looking up the cards and prices on Scryfall...</div>';
    await loadBasics().catch(() => {});
    await cardsByIds(Object.keys(profile.collection));
    const rows = await resolveDeckCards(all);
    const total = all.reduce((a, e) => a + e.n, 0);
    let fmt = $('impFormat').value;
    if (fmt === 'auto') fmt = parsed.commander.length || (total >= 98 && total <= 101) ? 'commander' : total >= 60 ? 'modern' : 'casual';
    // The commander: the list's, else a legendary creature the player picks
    let cmd = null, cmd2 = null;
    if (fmt === 'commander') {
        const marked = rows.filter(r => parsed.commander.includes(all[rows.indexOf(r)]) && r.card);
        cmd = (marked.find(r => canBeCommander(r.card)) || rows.find(r => r.card && canBeCommander(r.card))) || null;
        cmd2 = impSecondFor(rows, cmd, marked);
    }
    IMP = { text, name: $('impName').value.trim(), fmt, rows, cmdRow: cmd, cmd2Row: cmd2, partners: fmt === 'commander' ? rows.filter(r => parsed.commander.includes(all[rows.indexOf(r)]) && r !== cmd).length : 0 };
    renderImport();
}
// Which copies come from your collection, and what's left to buy
function importPlan(rows, cmdRow, cmd2Row) {
    const owned = ownedByName();
    const use = new Map(); // id -> copies used so far
    const plan = rows.filter(r => r.card).map(r => {
        const free = isBasic(r.card);
        let need = r.n;
        const from = [];
        if (!free) for (const id of owned.get(r.card.fullName.toLowerCase()) || []) {
            const left = (profile.collection[id] || 0) - (use.get(id) || 0);
            const k = Math.min(left, need);
            if (k > 0) { from.push([id, k]); use.set(id, (use.get(id) || 0) + k); need -= k; }
            if (!need) break;
        }
        return { r, free, from, buy: free ? 0 : need, price: importPrice(r.card), isCmd: r === cmdRow, isCmd2: !!cmd2Row && r === cmd2Row };
    });
    const cost = cashOn() ? plan.reduce((a, p) => a + p.buy * p.price, 0) : 0;
    return { plan, cost: Math.round(cost * 100) / 100 };
}
function renderImport() {
    const { rows, fmt, cmdRow, cmd2Row } = IMP;
    const { plan, cost } = importPlan(rows, cmdRow, cmd2Row);
    const missing = rows.filter(r => !r.card);
    const cash = profile.usd || 0;
    const count = rows.filter(r => r.card).reduce((a, r) => a + r.n, 0);
    const toBuy = plan.reduce((a, p) => a + p.buy, 0);
    const notYet = plan.filter(p => !p.free && rulesFor(p.r.card).support === 'none');
    const partly = plan.filter(p => !p.free && rulesFor(p.r.card).support === 'partial');
    const notYetCopies = notYet.reduce((a, p) => a + p.r.n, 0);
    const partlyCopies = partly.reduce((a, p) => a + p.r.n, 0);
    const fullCopies = Math.max(0, count - notYetCopies - partlyCopies);
    const autoPct = count ? Math.round((fullCopies / count) * 100) : 100;
    const legends = rows.filter(r => r.card && canBeCommander(r.card));
    const short = Math.max(0, cost - cash);
    $('impOut').innerHTML = `
        <div class="imp-sum">
            <div><span class="pos-k">Cards</span><strong>${count}</strong></div>
            <div><span class="pos-k">Format</span><strong>${FORMATS[fmt].name}</strong></div>
            <div><span class="pos-k">Automated</span><strong class="${autoPct >= 95 ? 'ok' : autoPct >= 80 ? '' : 'warn'}">${autoPct}%</strong></div>
            <div><span class="pos-k">You own</span><strong>${count - toBuy - plan.filter(p => p.free).reduce((a, p) => a + p.r.n, 0)}</strong></div>
            <div><span class="pos-k">To buy</span><strong>${toBuy}</strong></div>
            ${cashOn() ? `<div><span class="pos-k">Cost</span><strong class="money">${usd(cost)}</strong></div>
            <div><span class="pos-k">Your cash</span><strong class="${short ? 'warn' : 'ok'}">${usd(cash)}</strong></div>` : '<div><span class="pos-k">Cost</span><strong class="ok">Free</strong></div>'}
        </div>
        ${fmt === 'commander' ? `<div class="row" style="margin:8px 0;"><label class="note" for="impCmd">👑 Commander</label><select id="impCmd" onchange="impPickCmd(this.value)">${legends.length ? legends.map(r => `<option value="${rows.indexOf(r)}"${r === cmdRow ? ' selected' : ''}>${esc(r.card.fullName)}</option>`).join('') : '<option>No legendary creature in the list</option>'}</select>${cmdRow ? (() => { const opts = rows.filter(r => r.card && r !== cmdRow && pairKind(cmdRow.card, r.card)); return opts.length || cmd2Row ? `<label class="note" for="impCmd2">👑 Second commander</label><select id="impCmd2" onchange="impPickCmd2(this.value)"><option value="">None</option>${opts.map(r => `<option value="${rows.indexOf(r)}"${r === cmd2Row ? ' selected' : ''}>${esc(r.card.fullName)} (${esc(pairKind(cmdRow.card, r.card))})</option>`).join('')}</select>` : ''; })() : ''}</div>` : ''}
        ${missing.length ? `<p class="warn">Not found on Scryfall (left out): ${missing.map(r => esc(r.name)).join(', ')}</p>` : ''}
        ${!notYet.length && !partly.length ? `<p class="note" style="color:var(--color-success);">✓ <strong>100% Automated</strong> — every card in this list runs natively in the rules engine.</p>` : ''}
        ${partly.length ? `<p class="note">⚡ ${partly.length} card${partly.length === 1 ? '' : 's'} partly automated: ${partly.slice(0, 6).map(p => esc(p.r.card.name)).join(', ')}${partly.length > 6 ? '…' : ''}.</p>` : ''}
        ${notYet.length ? `<p class="note">⚠ ${notYet.length} card${notYet.length === 1 ? '' : 's'} can't be cast in the game yet (marked "Not yet"): ${notYet.slice(0, 8).map(p => esc(p.r.card.name)).join(', ')}${notYet.length > 8 ? '…' : ''}. You can request automation in 1 click after saving.</p>` : ''}
        <details class="note" ${toBuy && toBuy <= 30 ? 'open' : ''}><summary>What you'd buy (${toBuy} card${toBuy === 1 ? '' : 's'}, most expensive first)</summary>
            <table class="pos-table imp-table"><tr><th>Card</th><th>Own</th><th>Buy</th><th>Each</th><th>Total</th></tr>
            ${plan.filter(p => p.buy).sort((a, b) => b.buy * b.price - a.buy * a.price).map(p => `<tr><td>${esc(p.r.card.fullName)}${p.isCmd ? ' 👑' : ''} ${supportBadge(p.r.card)}</td><td>${p.from.reduce((a, [, k]) => a + k, 0)}</td><td>${p.buy}</td><td>${p.r.card.usd || p.r.card.usdFoil ? usd(p.price) : `<span title="No price on Scryfall">~${usd(p.price)}</span>`}</td><td>${usd(p.buy * p.price)}</td></tr>`).join('')}</table></details>
        <div class="row" style="margin-top:10px;">
            <button class="btn gold" onclick="finishImport(true)" ${short || !toBuy ? 'disabled' : ''}>${cashOn() ? `🛒 Buy ${toBuy} for ${usd(cost)} and save` : `➕ Add the ${toBuy} cards you don't own and save`}</button>
            <button class="btn${toBuy ? '' : ' primary'}" onclick="finishImport(false)">${toBuy ? (cashOn() ? 'Save without buying' : 'Save without adding them') : '💾 Save the deck'}</button>
        </div>
        <p class="note">${short ? `You need <strong>${usd(short)}</strong> more. Earn it in the 🏪 Shop, then buy the missing cards from the deck builder (🛒 Buy missing). ` : ''}${cashOn() ? `Prices are Scryfall's TCGplayer market price for that printing (cards with no price cost ${usd(IMPORT_NO_PRICE)}). Bought cards arrive Mint.` : 'Cards you add arrive Mint, at no cost.'}</p>`;
}
function impJumpPlay(idx) {
    const d = profile.decks[idx];
    closeModal();
    showView('play');
    if (d && typeof PLAYSEL === 'object') { PLAYSEL.type = d.format; PLAYSEL.lane = 'all'; PLAYSEL.q = ''; }
    if (typeof playPickDeck === 'function') playPickDeck(idx);
}
function impJumpLab(idx) {
    closeModal();
    showView('decks');
    if (typeof editDeck === 'function') editDeck(idx);
    if (typeof bxMobTab === 'function') bxMobTab('stats');
    setTimeout(() => { const el = $('mxDeckLab') || $('mxStats'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 160);
}
function impJumpOnline(idx) {
    closeModal();
    if (typeof LIVE === 'object') LIVE.deckIdx = String(idx);
    if (typeof livePanel === 'function') livePanel();
}
function finishImport(buy) {
    const { rows, fmt, cmdRow, cmd2Row } = IMP;
    const { plan, cost } = importPlan(rows, cmdRow, cmd2Row);
    if (buy && cost > (profile.usd || 0)) { toast('Not enough shop cash.'); return; }
    const cards = {};
    let commander = null, commander2 = null;
    plan.forEach(p => {
        // Owned printings first, then the list's printing (bought or missing)
        p.from.forEach(([id, k]) => { cards[id] = (cards[id] || 0) + k; });
        if (p.free) cards[p.r.card.id] = (cards[p.r.card.id] || 0) + p.r.n;
        if (p.buy) {
            if (buy) for (let k = 0; k < p.buy; k++) addCopy(p.r.card.id, { c: 'M' });
            cards[p.r.card.id] = (cards[p.r.card.id] || 0) + p.buy;
        }
        if (p.isCmd) { const id = p.from.length ? p.from[0][0] : p.r.card.id; commander = id; cards[id]--; if (!cards[id]) delete cards[id]; }
        else if (p.isCmd2) { const id = p.from.length ? p.from[0][0] : p.r.card.id; commander2 = id; cards[id]--; if (!cards[id]) delete cards[id]; }
    });
    if (buy && cashOn()) {
        profile.usd = Math.round(((profile.usd || 0) - cost) * 100) / 100;
        (profile.shopLedger = profile.shopLedger || []).push({ day: profile.shopDay || 1, note: `Bought ${plan.reduce((a, p) => a + p.buy, 0)} cards for an imported deck`, usd: -cost });
    }
    const deck = { id: `d${Date.now()}`, name: IMP.name || (commander ? CARDS.get(commander).name + (commander2 ? ' & ' + CARDS.get(commander2).name.split(',')[0] : '') : 'Imported deck'), format: fmt, cards, commander, commander2, starter: false, imported: true };
    profile.decks.push(deck);
    const newIdx = profile.decks.length - 1;
    saveProfile();
    renderCoins();
    closeSheet();
    IMP = null;
    toast(buy ? (cashOn() ? `Bought the cards for ${usd(cost)} and saved "${deck.name}".` : `Added the cards and saved "${deck.name}".`) : `Saved "${deck.name}".`);
    renderDeckPicker();
    const sup = typeof deckSupportSummary === 'function' ? deckSupportSummary(deck) : null;
    const missingN = sup ? (sup.none.length + sup.partial.length) : 0;
    const pctColor = !sup || sup.pct >= 95 ? 'var(--color-success)' : sup.pct >= 80 ? 'var(--gold)' : 'var(--danger)';
    showModal(`<div class="imp-done">
        <h2>✅ Deck Imported!</h2>
        <p style="margin:4px 0 8px;"><strong>${esc(deck.name)}</strong> <span class="note">· ${esc(FORMATS[deck.format].name)}</span></p>
        ${sup ? `<p class="note" style="margin:0 0 12px;"><strong style="color:${pctColor};">${sup.pct}% Automated</strong> (${sup.full}/${sup.total} cards run natively)${missingN ? ` · ${sup.partial.length} partly, ${sup.none.length} not yet` : ' — ready for battle!'}</p>` : ''}
        <div class="row" style="flex-wrap:wrap; gap:8px; margin-top:10px;">
            <button type="button" class="btn primary" onclick="impJumpPlay(${newIdx})">⚔️ Play Now</button>
            <button type="button" class="btn" onclick="impJumpLab(${newIdx})">🧪 Open in Deck Lab</button>
            <button type="button" class="btn" onclick="impJumpOnline(${newIdx})">🌐 Play Online</button>
            ${missingN && typeof reportDeckSupportPanel === 'function' ? `<button type="button" class="btn" onclick="reportDeckSupportPanel(profile.decks[${newIdx}])">🛠️ Request Automation (${missingN})</button>` : ''}
            <button type="button" class="btn" onclick="closeModal()">Done</button>
        </div>
    </div>`);
}
// Cards a deck uses that you don't own, and what they'd cost
function deckMissing(deck) {
    const need = [];
    const use = { ...deck.cards };
    if (deck.commander) use[deck.commander] = (use[deck.commander] || 0) + 1;
    if (deck.commander2) use[deck.commander2] = (use[deck.commander2] || 0) + 1;
    Object.entries(use).forEach(([id, n]) => {
        const c = CARDS.get(id);
        if (!c || isBasic(c)) return;
        const k = n - (profile.collection[id] || 0);
        if (k > 0) need.push({ id, card: c, n: k, price: importPrice(c) });
    });
    return { need, cost: Math.round(need.reduce((a, x) => a + x.n * x.price, 0) * 100) / 100 };
}
function buyMissing() {
    const d = editing;
    if (!d) return;
    const { need, cost } = deckMissing(d);
    if (!need.length) return;
    if (cashOn() && cost > (profile.usd || 0)) { toast(`You need ${usd(cost - (profile.usd || 0))} more shop cash. Earn it in the 🏪 Shop.`); return; }
    need.forEach(x => { for (let k = 0; k < x.n; k++) addCopy(x.id, { c: 'M' }); });
    if (cashOn()) {
        profile.usd = Math.round(((profile.usd || 0) - cost) * 100) / 100;
        (profile.shopLedger = profile.shopLedger || []).push({ day: profile.shopDay || 1, note: `Bought ${need.reduce((a, x) => a + x.n, 0)} missing cards for "${d.name}"`, usd: -cost });
    }
    saveProfile();
    renderCoins();
    toast(cashOn() ? `Bought ${need.reduce((a, x) => a + x.n, 0)} cards for ${usd(cost)}.` : `Added ${need.reduce((a, x) => a + x.n, 0)} cards.`);
    builderChanged();
}

// ---- Opponents from a pasted list (free: it's the other side of the table) ----
async function listToOppDeck(text, wantFormat) {
    await loadBasics();
    const parsed = parseDeckText(text);
    const all = [...parsed.commander, ...parsed.main];
    if (!all.length) throw new Error('No cards found in that list.');
    const rows = await resolveDeckCards(all);
    const total = all.reduce((a, e) => a + e.n, 0);
    const format = wantFormat === 'commander' || parsed.commander.length || (total >= 98 && total <= 101) ? 'commander' : 'casual';
    let commander = null, commander2 = null;
    if (format === 'commander') {
        const marked = rows.filter(r => parsed.commander.includes(all[rows.indexOf(r)]) && r.card);
        const c = marked.find(r => canBeCommander(r.card)) || rows.find(r => r.card && canBeCommander(r.card));
        if (!c) throw new Error('That list has no commander (a legendary creature, or a planeswalker that can be your commander).');
        commander = c.card;
        const second = impSecondFor(rows, c, marked);
        commander2 = second ? second.card : null;
    }
    const ci = (commander ? [...new Set([...commander.ci, ...(commander2 ? commander2.ci : [])])] : [...new Set(rows.filter(r => r.card).flatMap(r => r.card.ci))]).filter(c => BASIC_IDS[c]);
    const entries = [];
    let swapped = 0, used = false, used2 = false;
    rows.forEach(r => {
        if (!r.card) { swapped += r.n; return; }
        let n = r.n;
        if (commander && r.card.id === commander.id && !used) { used = true; n--; }
        else if (commander2 && r.card.id === commander2.id && !used2) { used2 = true; n--; }
        if (!n) return;
        if (rulesFor(r.card).support === 'none' && !isBasic(r.card)) { swapped += n; return; }
        entries.push({ card: r.card, n });
    });
    // Swapped and missing cards become basic lands of its colors (so it keeps its size)
    for (let i = 0; i < swapped; i++) {
        const id = BASIC_IDS[ci.length ? ci[i % ci.length] : 'W'];
        const e = entries.find(x => x.card.id === id);
        if (e) e.n++; else entries.push({ card: CARDS.get(id), n: 1 });
    }
    return { name: commander ? commander.name : 'Pasted deck', format, commander, commander2, entries, swapped, source: `pasted decklist${swapped ? `, ${swapped} cards swapped for lands` : ''}` };
}
function pasteOpponentDialog() {
    menuSheet('📋 Face a pasted decklist', `
        <p class="note">Paste any list (Moxfield <strong>Export → Copy</strong>, MTGA or plain text). It's the opponent's deck, so it's free. Cards the game can't run yet become basic lands of its colors.</p>
        <textarea id="oppText" rows="12" spellcheck="false" aria-label="Opponent's decklist">${esc(chosenOpponent && chosenOpponent.type === 'list' ? chosenOpponent.text : '')}</textarea>
        <div class="row" style="margin-top:8px;"><button class="btn primary" onclick="useOppList()">Use this deck</button><span class="note" id="oppTextNote"></span></div>`);
    $('sheetHost').querySelector('.sheet').classList.add('wide');
}
async function useOppList() {
    const text = $('oppText').value;
    $('oppTextNote').textContent = 'Reading the list...';
    try {
        const deck = profile.decks[$('playDeck').value];
        const gen = await listToOppDeck(text, deck && deck.format === 'commander' ? 'commander' : null);
        chosenOpponent = { type: 'list', key: 'list', text, gen, name: gen.name };
        closeSheet();
        renderOpponents();
        toast(`Opponent: ${gen.name}${gen.swapped ? ` (${gen.swapped} cards swapped for lands)` : ''}.`);
    } catch (e) { $('oppTextNote').textContent = e.message; }
}

// ---- Face any commander: EDHREC's average deck for it ----
// EDHREC's page name: "Atraxa, Praetors' Voice" -> atraxa-praetors-voice
function edhrecSlug(name) {
    return String(name).split(' // ')[0].normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
        .replace(/['’",.!?:]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}
let cmdSuggestTimer = null;
function suggestCommanders(q) {
    clearTimeout(cmdSuggestTimer);
    if (q.trim().length < 2) return;
    cmdSuggestTimer = setTimeout(async () => {
        try {
            const res = await sfJSON(`${SF}/cards/search?q=${encodeURIComponent(`is:commander game:paper ${q}`)}&order=edhrec&unique=cards`);
            const names = ((res && res.data) || []).slice(0, 12).map(c => c.name);
            if ($('cmdSuggest')) $('cmdSuggest').innerHTML = names.map(n => `<option value="${esc(n)}">`).join('');
        } catch (e) { /* suggestions are optional */ }
    }, 250);
}
async function faceCommander(random) {
    const name = $('cmdFind').value.trim();
    if (!name) return;
    $('cmdFindNote').textContent = 'Looking for its EDHREC deck...';
    const slug = edhrecSlug(name);
    try {
        const res = await fetch(`${EDH}/average-decks/${slug}.json`);
        if (!res.ok) throw new Error();
        chosenOpponent = { type: 'commander', key: slug, name, random: !!random };
        $('cmdFindNote').textContent = '';
        renderOpponents();
    } catch (e) { $('cmdFindNote').textContent = `EDHREC has no deck for "${name}". Check the spelling (pick from the suggestions).`; }
}

// ---------------------------------------------------------------------
// Theme decks (Modern) and Commander decks, for opponents and starters
// ---------------------------------------------------------------------
// Each theme is two Scryfall searches (creatures, spells), most-played
// first. Only cards the game can run go in: fully automated first, then
// "partly" creatures if there aren't enough. Checked live on 2026-10-05.
const MODERN_THEMES = [
    { key: 'burn', name: 'Red Burn', desc: 'Fast red creatures and burn spells', colors: ['R'], creatures: 'c=r t:creature cmc<=3 pow>=2', spells: 'c=r (t:instant or t:sorcery) (o:"damage to any target" or o:"damage to target creature")', spellCount: 4 },
    { key: 'stompy', name: 'Green Stompy', desc: 'Big green creatures and pump spells', colors: ['G'], creatures: 'c=g t:creature cmc<=4 pow>=3', spells: 'c=g (t:instant or t:sorcery) o:"target creature" o:"gets +"' },
    { key: 'weenie', name: 'White Weenie', desc: 'A wide army of small white creatures', colors: ['W'], creatures: 'c=w t:creature cmc<=3', spells: 'c=w (t:instant or t:sorcery) (o:"exile target creature" or o:"destroy target creature" or o:"gets +")' },
    { key: 'skies', name: 'Azorius Skies', desc: 'White and blue flyers with bounce and card draw', colors: ['W', 'U'], creatures: '(c=w or c=u or c=wu) t:creature kw:flying cmc<=4', spells: '(c=u or c=w or c=wu) (t:instant or t:sorcery) (o:"to its owner\'s hand" or o:"draw two cards" or o:"exile target creature")' },
    { key: 'black', name: 'Mono-Black Removal', desc: 'Black creatures backed by removal and drain', colors: ['B'], creatures: 'c=b t:creature cmc<=4', spells: 'c=b (t:instant or t:sorcery) (o:"destroy target creature" or o:"loses")', spellCount: 4 },
    { key: 'goblins', name: 'Goblins', desc: 'A goblin horde', colors: ['R'], creatures: 't:goblin t:creature c<=r', spells: 'c=r (t:instant or t:sorcery) o:"damage to any target"', creatureCount: 7 },
    { key: 'elves', name: 'Elves', desc: 'Elves and green pump', colors: ['G'], creatures: 't:elf t:creature c<=g', spells: 'c=g (t:instant or t:sorcery) o:"target creature" o:"gets +"', creatureCount: 7 },
    { key: 'zombies', name: 'Zombies', desc: 'Black zombies and removal', colors: ['B'], creatures: 't:zombie t:creature c<=b', spells: 'c=b (t:instant or t:sorcery) o:"destroy target creature"', creatureCount: 7 },
    { key: 'lifelink', name: 'Orzhov Lifelink', desc: 'White and black lifelinkers', colors: ['W', 'B'], creatures: 'id<=wb -c:c t:creature kw:lifelink', spells: '(c=w or c=b or c=wb) (t:instant or t:sorcery) (o:"gain" or o:"destroy target creature")' },
    { key: 'tempo', name: 'Mono-Blue Tempo', desc: 'Blue flyers backed by counterspells and bounce', colors: ['U'], creatures: 'c=u t:creature kw:flying cmc<=4', spells: 'c=u t:instant (o:"counter target spell" or o:"counter target noncreature spell" or o:"counter target creature spell" or o:"to its owner\'s hand")', spellCount: 5 },
    { key: 'gruul', name: 'Gruul Trample', desc: 'Red and green tramplers', colors: ['R', 'G'], creatures: 'id<=rg -c:c t:creature kw:trample cmc<=5', spells: '(c=r or c=g or c=rg) (t:instant or t:sorcery) (o:"damage to any target" or o:"gets +")' }
];

function landSplit(cards, colors, landCount) {
    const pips = Object.fromEntries(colors.map(c => [c, 0]));
    cards.forEach(({ card, n }) => colors.forEach(col => { pips[col] += (card.cost.split(`{${col}}`).length - 1) * n; }));
    const total = Object.values(pips).reduce((a, b) => a + b, 0) || colors.length;
    const out = {};
    let given = 0;
    colors.forEach((col, i) => {
        const share = i === colors.length - 1 ? landCount - given : Math.round(landCount * ((pips[col] || 1) / total));
        out[col] = share;
        given += share;
    });
    return out;
}

async function buildThemeDeck(theme) {
    await loadBasics();
    const base = theme.base || ' f:modern game:paper -t:land';
    const fixed = theme.fixed ? [...(await cardsByNames(theme.fixed)).values()].filter(c => rulesFor(c).support !== 'none') : [];
    const [creaturePool, spellPool] = await Promise.all([
        searchCards(theme.creatures + base, 3),
        theme.spells ? searchCards(theme.spells + base, 2) : Promise.resolve([])
    ]);
    const ok = (c, kind) => rulesFor(c).kind === kind && rulesFor(c).support !== 'none';
    const creatures = [
        ...creaturePool.filter(c => ok(c, 'creature') && rulesFor(c).support === 'full'),
        ...creaturePool.filter(c => ok(c, 'creature') && rulesFor(c).support === 'partial')
    ];
    const spells = spellPool.filter(c => ['instant', 'sorcery'].includes(rulesFor(c).kind) && rulesFor(c).support === 'full');
    const spellN = Math.min(spells.length, theme.spellCount || 3);
    const creatureN = Math.min(creatures.length, (theme.creatureCount || 6) + (3 - Math.min(spellN, 3)));
    // A sensible curve: mostly cheap creatures, a couple of top-end ones
    const picked = creatures.slice(0, creatureN * 2);
    const chosen = [];
    const cheap = picked.filter(c => c.cmc <= 3), top = picked.filter(c => c.cmc > 3);
    chosen.push(...cheap.slice(0, Math.max(creatureN - 2, creatureN - top.length)));
    chosen.push(...top.slice(0, creatureN - chosen.length));
    if (chosen.length < creatureN) chosen.push(...picked.filter(c => !chosen.includes(c)).slice(0, creatureN - chosen.length));
    const nonland = [...fixed.map(card => ({ card, n: 1 })), ...[...chosen, ...spells.slice(0, spellN)].map(card => ({ card, n: 4 }))];
    const nonlandCount = nonland.reduce((a, e) => a + e.n, 0);
    const landCount = Math.max(20, 60 - nonlandCount);
    const split = landSplit(nonland, theme.colors, landCount);
    const lands = Object.entries(split).filter(([, n]) => n > 0).map(([col, n]) => ({ card: CARDS.get(BASIC_IDS[col]), n }));
    return { name: theme.name, format: 'modern', commander: null, entries: [...nonland, ...lands].filter(e => e.card) };
}

let trendingCommanders = null;
async function loadTrendingCommanders() {
    if (trendingCommanders) return trendingCommanders;
    const res = await fetch(`${EDH}/commanders/week.json`);
    if (!res.ok) throw new Error('EDHREC unavailable');
    const json = await res.json();
    const views = ((json.container && json.container.json_dict && json.container.json_dict.cardlists) || [])[0];
    trendingCommanders = ((views && views.cardviews) || []).slice(0, 16).map(v => ({ name: v.name, slug: v.sanitized || v.slug, decks: v.num_decks }));
    return trendingCommanders;
}

// EDHREC's average deck for a commander: the cards most of its decks run.
// Cards the game can't cast yet are swapped for basic lands of its colors.
async function buildCommanderDeck(slug) {
    await loadBasics();
    const res = await fetch(`${EDH}/average-decks/${slug}.json`);
    if (!res.ok) throw new Error('EDHREC has no average deck for that commander');
    const avg = await res.json();
    const cmdName = avg.deck.commander[0];
    const list = Object.values(avg.deck.cards).flat();
    const byName = await cardsByNames([cmdName, ...list.map(e => e[0])]);
    const commander = byName.get(cmdName.toLowerCase());
    if (!commander) throw new Error(`Couldn't find ${cmdName}`);
    const ci = commander.ci.filter(c => BASIC_IDS[c]);
    const entries = [];
    let swapped = 0;
    list.forEach(([name, q]) => {
        const card = byName.get(String(name).toLowerCase());
        if (!card || card.id === commander.id) return;
        if (rulesFor(card).support === 'none' && !isBasic(card)) { swapped += q; return; }
        entries.push({ card, n: q });
    });
    let total = entries.reduce((a, e) => a + e.n, 0);
    for (let i = 0; total < 99; i++, total++) {
        const id = BASIC_IDS[ci.length ? ci[i % ci.length] : 'W'];
        const e = entries.find(x => x.card.id === id);
        if (e) e.n++; else entries.push({ card: CARDS.get(id), n: 1 });
    }
    return { name: `${commander.name}`, format: 'commander', commander, entries, swapped, source: 'EDHREC average deck' };
}

function generatedToDeck(gen, name) {
    const cards = {};
    gen.entries.forEach(e => { cards[e.card.id] = (cards[e.card.id] || 0) + e.n; });
    return { id: `d${Date.now()}`, name, format: gen.format, cards, commander: gen.commander ? gen.commander.id : null, commander2: gen.commander2 ? gen.commander2.id : null, starter: true };
}

// Decks checked card by card (every card Automated, rule checks and AI games; owner's decks, 2026-10-07 and 2026-10-08).
// Offered as starter decks and as Commander opponents. Plain-text lists; the last block is the commander.
const VERIFIED_DECKS = [
    { key: 'sandman', name: 'Sandman, Shifting Scoundrel', colors: ['G'], desc: 'Mono-green lands: ramp, landfall and big creatures that grow with your lands', checked: '2026-10-07', text: "1 Altar of Dementia\n1 Ash Barrens\n1 Bala Ged Recovery\n1 Beast Within\n1 Biosynthic Burst\n1 Blighted Woodland\n1 Braulios of Pheres Band\n1 Bridgeworks Battle\n1 Bugenhagen, Wise Elder\n1 Bushwhack\n1 Collector's Vault\n1 Conduit of Worlds\n1 Contest of Claws\n1 Cultivator Colossus\n1 Damage Control Crew\n1 Demolition Field\n1 Disciple of Freyalise\n1 Druid of Purification\n1 Dryad's Revival\n1 Eternal Witness\n1 Evolution Charm\n1 Evolving Wilds\n1 Feed the Pack\n25 Forest\n1 Gaea's Gift\n1 Gaea's Touch\n1 Garruk's Uprising\n1 Genesis Wave\n1 Ghalta, Primal Hunger\n1 Ghost Quarter\n1 Greensleeves, Maro-Sorcerer\n1 Groundchuck & Dirtbag\n1 Harmonious Grovestrider\n1 Healing Technique\n1 Horizon Explorer\n1 Jubilation\n1 Khalni Ambush\n1 Lazotep Quarry\n1 Life's Legacy\n1 Lifestream's Blessing\n1 Lumbering Worldwagon\n1 Matzalantli, the Great Door\n1 Michelangelo, On the Scene\n1 Molimo, Maro-Sorcerer\n1 Momentous Fall\n1 Multani, Yavimaya's Avatar\n1 Myriad Landscape\n1 Nature's Lore\n1 Naya Panorama\n1 Old One Eye\n1 Overprotect\n1 Pair o' Dice Lost\n1 Primeval Herald\n1 Pulse of Murasa\n1 Rampant Frogantua\n1 Return of the Wildspeaker\n1 Rishkar's Expertise\n1 Rude Awakening\n1 Soul's Majesty\n1 Spelunking\n1 Splendid Reclamation\n1 Spry and Mighty\n1 Summon: Fenrir\n1 Summon: Titan\n1 Swampbenders\n1 Tamiyo's Safekeeping\n1 Terramorphic Expanse\n1 Three Visits\n1 Timeless Witness\n1 Travel Through Caradhras\n1 Traverse the Outlands\n1 Ulvenwald Hydra\n1 Vibrant Cityscape\n1 Wilderness Reclamation\n1 Zanarkand, Ancient Metropolis\n\n1 Sandman, Shifting Scoundrel" },
    { key: 'brudiclad', name: 'Brudiclad, Telchor Engineer', colors: ['U', 'R'], desc: 'Izzet artifacts and tokens: Treasures, copies and Myr', checked: '2026-10-07', text: "1 Academy Manufactor\n1 Academy Ruins\n1 Audacious Reshapers\n1 Buried Ruin\n1 Burn Down the House\n1 Cascade Bluffs\n1 Chaos Warp\n1 Chief of the Foundry\n1 Combustible Gearhulk\n1 Command Tower\n1 Confirm Suspicions\n1 Curiosity Crafter\n1 Cyclonic Rift\n1 Daretti, Scrap Savant\n1 Darksteel Citadel\n1 Darksteel Forge\n1 Darksteel Juggernaut\n1 Dockside Extortionist\n1 Emry, Lurker of the Loch\n1 Fact or Fiction\n1 Fathom Fleet Swordjack\n1 Flameshadow Conjuring\n1 Frostboil Snarl\n1 Goldspan Dragon\n1 Great Furnace\n1 Hellkite Tyrant\n1 Impulsive Pilferer\n11 Island\n1 Izzet Boilerworks\n1 Izzet Signet\n1 Jeska's Will\n1 Jhoira, Weatherlight Captain\n1 Leadership Vacuum\n1 Loyal Apprentice\n1 Magmaquake\n1 Master of Etherium\n1 Master Transmuter\n1 Mimic Vat\n1 Mirrorworks\n9 Mountain\n1 Mox Opal\n1 Myr Battlesphere\n1 Myriad Landscape\n1 Mystic Reflection\n1 Phyrexian Triniform\n1 Pongify\n1 Prototype Portal\n1 Pull from Tomorrow\n1 Quasiduplicate\n1 Reef Worm\n1 Replication Technique\n1 Retrofitter Foundry\n1 River's Rebuke\n1 Ruin Grinder\n1 Saheeli, the Gifted\n1 Saheeli's Artistry\n1 Seat of the Synod\n1 Sharding Sphinx\n1 Sol Ring\n1 Solemn Simulacrum\n1 Soul of New Phyrexia\n1 Spell Swindle\n1 Steam Vents\n1 Steel Hellkite\n1 Storm the Vault // Vault of Catlacan\n1 Stormcarved Coast\n1 Swiftfoot Boots\n1 Talisman of Creativity\n1 Tamiyo's Journal\n1 Temple of Epiphany\n1 Tempt with Reflections\n1 Thopter Assembly\n1 Thopter Spy Network\n1 Thought Vessel\n1 Trading Post\n1 Training Center\n1 Treasure Map // Treasure Cove\n1 Treasure Nabber\n1 Treasure Vault\n1 Triplicate Titan\n1 Unwinding Clock\n\n1 Brudiclad, Telchor Engineer" },
    { key: 'gitrog', name: 'The Gitrog, Ravenous Ride', colors: ['B', 'G'], desc: 'Golgari graveyard and lands: sacrifice, reanimation and big trampling creatures', checked: '2026-10-08', text: "1 Arcane Signet\n1 Beanstalk Giant\n1 Biosynthic Burst\n1 Braulios of Pheres Band\n1 Bridgeworks Battle\n1 Broodguard Elite\n1 Bygone Colossus\n1 Command Tower\n1 Daemogoth Titan\n1 Damage Control Crew\n1 Day of Black Sun\n1 Dryad's Revival\n1 Emissary Green\n1 Espers to Magicite\n1 Eternal Witness\n1 Evolution Charm\n1 Exotic Orchard\n1 Exponential Growth\n1 Festering Gulch\n1 Final Act\n1 Flopsie, Bumi's Buddy\n22 Forest\n1 Goreclaw, Terror of Qal Sisma\n1 Hagra Mauling\n1 Harmonious Grovestrider\n1 Infested Thrinax\n1 Into the Pit\n1 Invasion of Fiora\n1 Invasion of Zendikar\n1 Khalni Ambush\n1 Life/Death\n1 Lifestream's Blessing\n1 Lounge\n1 Lumbering Worldwagon\n1 Malboro\n1 Monstrous Vortex\n1 Morlun, Devourer of Spiders\n1 Nightshade Dryad\n1 Nissa, Worldsoul Speaker\n1 Nullpriest of Oblivion\n1 Nurgle's Conscription\n1 Nyxborn Hydra\n1 Old Man Willow\n1 Once and Future\n1 Pelakka Predation\n1 Polygoyf\n1 Primeval Herald\n1 Rampant Frogantua\n1 Rampant Growth\n1 Regrowth\n1 Rejoin the Fight\n1 Return of the Wildspeaker\n1 Revitalizing Repast\n1 Sandman, Shifting Scoundrel\n1 Shadow, Mysterious Assassin\n1 Sol Ring\n1 Stormkeld Vanguard\n8 Swamp\n1 Tenacious Underdog\n1 Tend the Pests\n1 The Earth King\n1 The Falcon, Airship Restored\n1 The Grim Captain's Locker\n1 Thought Vessel\n1 Timeless Witness\n1 Titania's Command\n1 Trickster's Elk\n1 Ulvenwald Hydra\n1 Undercity Upheaval\n1 Victimize\n1 Yargle, Glutton of Urborg\n\n1 The Gitrog, Ravenous Ride" },
    { key: 'tyrox', name: 'Tyrox, Saurid Tyrant', colors: ['R'], desc: 'Mono-red aggro: cheap haste creatures, equipment and burn, with a 2-mana commander to recast', checked: '2026-10-07', text: "1 Abrade\n1 Ancient Tomb\n1 Anger of the Gods\n1 Arcane Signet\n1 Big Score\n1 Blasphemous Act\n1 Bonesplitter\n1 Castle Embereth\n1 Chain Reaction\n1 Chaos Warp\n1 Colossus Hammer\n1 Combat Celebrant\n1 Commander's Plate\n1 Dragon Fodder\n1 Embercleave\n1 Embereth Shieldbreaker\n1 Etali, Primal Storm\n1 Faithless Looting\n1 Fire Diamond\n1 Flamewake Phoenix\n1 Forgotten Cave\n1 Furnace Whelp\n1 Glorybringer\n1 Goblin Bombardment\n1 Goblin Chieftain\n1 Goblin Guide\n1 Goblin Rabblemaster\n1 Goblin Warchief\n1 Goldspan Dragon\n1 Hanweir Garrison\n1 Hazoret the Fervent\n1 Hellkite Tyrant\n1 Hellrider\n1 Hordeling Outburst\n1 Inferno Titan\n1 Jeska's Will\n1 Krenko, Mob Boss\n1 Light Up the Stage\n1 Lightning Bolt\n1 Lightning Greaves\n1 Lightning Strike\n1 Magma Jet\n1 Mind Stone\n1 Mizzium Mortars\n1 Monastery Swiftspear\n28 Mountain\n1 Mutavault\n1 Professional Face-Breaker\n1 Purphoros, God of the Forge\n1 Rograkh, Son of Rohgahh\n1 Samut, Hazoret's Champion\n1 Searing Spear\n1 Shinka, the Bloodsoaked Keep\n1 Siege-Gang Commander\n1 Skullclamp\n1 Slagstorm\n1 Sol Ring\n1 Storm-Kiln Artist\n1 Swiftfoot Boots\n1 Sword of Fire and Ice\n1 Temur Battle Rage\n1 Terror of the Peaks\n1 Thought Vessel\n1 Thrill of Possibility\n1 Torbran, Thane of Red Fell\n1 Tormenting Voice\n1 Unexpected Windfall\n1 Vandalblast\n1 Walking Ballista\n1 Wayfarer's Bauble\n1 Wheel of Fortune\n1 Wild Slash\n\n1 Tyrox, Saurid Tyrant" },
    { key: 'terrian', name: "Terrian, World Tyrant", colors: ['G'], desc: "Mono-green ramp and big creatures: a 5-mana 9/7 commander, mana creatures and fat bodies (EDHREC average deck, cards the game fully reads; not playtested yet)", checked: '2026-10-08', text: "1 Alpine Grizzly\n1 Ancient Brontodon\n1 Arcane Signet\n1 Axebane Beast\n1 Beast Whisperer\n1 Beast Within\n1 Biowaste Blob\n1 Bite Down\n1 Blanchwood Armor\n1 Bonders' Enclave\n1 Colossal Majesty\n1 Cultivate\n1 Cylian Elf\n1 Disciple of Freyalise\n1 Elvish Mystic\n1 Emerald Medallion\n1 Eternal Witness\n1 Explore\n1 Fanatic of Rhonas\n1 Fog\n1 Fyndhorn Elves\n1 Garruk's Gorehorn\n1 Garruk's Uprising\n1 Garruk, Primal Hunter\n1 Ghalta, Primal Hunger\n1 Gigantosaurus\n1 Goreclaw, Terror of Qal Sisma\n1 Harmonize\n1 Heroic Intervention\n1 Hulking Raptor\n1 Jibbirik Omnivore\n1 Kalonian Tusker\n1 Kindercatch\n1 Kodama's Reach\n1 Leatherback Baloth\n1 Llanowar Elves\n1 Nature's Lore\n1 Nettle Swine\n1 Ordinary Bear\n1 Overwhelming Stampede\n1 Pheres-Band Centaurs\n1 Primordial Wurm\n1 Quakestrider Ceratops\n1 Quilled Slagwurm\n1 Ram Through\n1 Rampant Growth\n1 Rancor\n1 Reliquary Tower\n1 Return of the Wildspeaker\n1 Rhonas's Monument\n1 Rishkar's Expertise\n1 Rogue's Passage\n1 Sakura-Tribe Elder\n1 Simulacrum Shaper\n1 Snakeskin Veil\n1 Sol Ring\n1 Soul's Majesty\n1 Spined Karok\n1 Swiftfoot Boots\n1 The Great Henge\n1 Three Visits\n1 Trained Jackal\n1 Traverse the Outlands\n1 Unnatural Growth\n1 Vorstclaw\n1 Wild Growth\n1 Willow Elf\n32 Forest\n\n1 Terrian, World Tyrant\n" },
    { key: 'kalakscion', name: "Kalakscion, Hunger Tyrant", colors: ['B'], desc: "Mono-black Crocodiles and sacrifice: a 7/2 for three, creature recursion and removal (EDHREC average deck, cards the game fully reads; not playtested yet)", checked: '2026-10-08', text: "1 Accursed Marauder\n1 Adorned Crocodile\n1 Arcane Signet\n1 Armor of Shadows\n1 Basilisk Collar\n1 Blackblade Reforged\n1 Blood Pet\n1 Boggart Trawler\n1 Bojuka Bog\n1 Brotherhood Regalia\n1 Burnished Hart\n1 Cabal Coffers\n1 Cabal Stronghold\n1 Cat-Gator\n1 Catacomb Crocodile\n1 Charcoal Diamond\n1 Commander's Plate\n1 Crashing Drawbridge\n1 Crypt Ghast\n1 Dark Ritual\n1 Defile\n1 Demonic Embrace\n1 Disciple of Bolas\n1 Dread Presence\n1 Dross Crocodile\n1 Falthis, Shadowcat Familiar\n1 Feed the Swarm\n1 Fireshrieker\n1 Fleshbag Marauder\n1 Foundry Inspector\n1 Go for the Throat\n1 Gray Merchant of Asphodel\n1 Guul Draz Mucklord\n1 Hagra Crocodile\n1 Haunted Cloak\n1 Infernal Grasp\n1 Jet Medallion\n1 Leaden Myr\n1 Lightning Greaves\n1 Loxodon Warhammer\n1 Malakir Rebirth\n1 Massacre Wurm\n1 Mind Stone\n1 Morbid Opportunist\n1 Myriad Landscape\n1 Night's Whisper\n1 Nightmare Lash\n1 Old Thrush\n1 Ornithopter of Paradise\n1 Phyresis\n1 Phyrexian Arena\n1 Plaguecrafter\n1 Ravenous Chupacabra\n1 Read the Bones\n1 Reanimate\n1 Rogue's Passage\n1 Sign in Blood\n1 Skeletal Crocodile\n1 Skeletal Grimace\n1 Sol Ring\n1 Solemn Simulacrum\n1 Suspicious Bookcase\n1 Swiftfoot Boots\n1 Sword of Vengeance\n1 Tainted Strike\n1 Unearth\n1 Urborg, Tomb of Yawgmoth\n1 Wayfarer's Bauble\n1 Withering Torment\n1 Yargle, Glutton of Urborg\n29 Swamp\n\n1 Kalakscion, Hunger Tyrant\n" },
    { key: 'sundial', name: "Sundial, Dawn Tyrant", colors: ['W'], desc: "Mono-white artifacts: cheap artifact creatures, Myr and equipment around a 2-mana 3/3 commander (EDHREC average deck, cards the game fully reads; not playtested yet)", checked: '2026-10-08', text: "1 All That Glitters\n1 Ancient Den\n1 Angel of the Ruins\n1 Arcane Signet\n1 Austere Command\n1 Buried Ruin\n1 Burnished Hart\n1 Chief of the Foundry\n1 Cloud Key\n1 Cut a Deal\n1 Darksteel Citadel\n1 Darksteel Mutation\n1 Digsite Engineer\n1 Disenchant\n1 Dispatch\n1 Your Temple Is Under Attack\n1 Emeria, the Sky Ruin\n1 Enlightened Tutor\n1 Esper Sentinel\n1 Expedition Envoy\n1 Foundry Inspector\n1 Generous Gift\n1 Ghostly Prison\n1 Glory Seeker\n1 Gold Myr\n1 Guidelight Synergist\n1 Hangarback Walker\n1 Hedron Crawler\n1 Jhoira's Familiar\n1 Junk Diver\n1 Knight of the White Orchid\n1 Land Tax\n1 Loran of the Third Path\n1 Mana Tithe\n1 Manakin\n1 Marble Diamond\n1 Marketback Walker\n1 Memnite\n1 Mind Stone\n1 Myr Retriever\n1 Myriad Landscape\n1 Ornithopter of Paradise\n1 Palladium Myr\n1 Patchwork Automaton\n1 Path to Exile\n1 Pearl Medallion\n1 Platoon Dispenser\n1 Reprieve\n1 Rogue's Passage\n1 Salvation Engine\n1 Scrawling Crawler\n1 Sculpting Steel\n1 Secret Rendezvous\n1 Shambling Suit\n1 Smothering Tithe\n1 Sol Ring\n1 Solemn Simulacrum\n1 Sram, Senior Edificer\n1 Steel Overseer\n1 Stroke of Midnight\n1 Sun Titan\n1 Swiftfoot Boots\n1 Swords to Plowshares\n1 Tempered Steel\n1 Teshar, Ancestor's Apostle\n1 Thought Vessel\n1 Voyager Quickwelder\n1 Walking Ballista\n1 Witch Enchanter\n1 Workshop Assistant\n29 Plains\n\n1 Sundial, Dawn Tyrant\n" },
    { key: 'caelorna', name: "Caelorna, Coral Tyrant", colors: ['U'], desc: "Mono-blue sea creatures and card draw: a 0/8 for two with Octopus, Kraken and Merfolk beef (EDHREC average deck, cards the game fully reads; not playtested yet)", checked: '2026-10-08', text: "1 Academy Ruins\n1 Aegis Turtle\n1 Aetherize\n1 An Offer You Can't Refuse\n1 Ancient Carp\n1 Ancient Crab\n1 Aqueous Form\n1 Arcane Denial\n1 Arcane Signet\n1 Arcanis the Omnipotent\n1 Archaeomancer\n1 Bilbo Baggins, Burglar\n1 Blackblade Reforged\n1 Brainstorm\n1 Burnished Hart\n1 Castle Vantress\n1 Chasm Skulker\n1 Confusticate and Bebother\n1 Coral Eel\n1 Counterspell\n1 Etherium Sculptor\n1 Fabricate\n1 Fellwar Stone\n1 Foundry Inspector\n1 Frantic Search\n1 Giant Octopus\n1 Grappling Kraken\n1 Hero's Heirloom\n1 Hullbreaker Horror\n1 Inkwell Leviathan\n1 Kraken Hatchling\n1 Laboratory Maniac\n1 L\u00f3rien Revealed\n1 Mana Drain\n1 Merfolk of the Pearl Trident\n1 Mesmerizing Benthid\n1 Mind Stone\n1 Mulldrifter\n1 Myriad Landscape\n1 Mystic Remora\n1 Mystic Sanctuary\n1 Nadir Kraken\n1 Negate\n1 Opt\n1 Phyrexian Metamorph\n1 Ponder\n1 Pongify\n1 Preordain\n1 Propaganda\n1 Rapid Hybridization\n1 Ravenhill Flock\n1 Reef Worm\n1 Reliquary Tower\n1 Rogue's Passage\n1 Sapphire Medallion\n1 Shorecomber Crab\n1 Silver Myr\n1 Sky Diamond\n1 Sol Ring\n1 Solemn Simulacrum\n1 Swiftfoot Boots\n1 Sword of the Animist\n1 Thassa, God of the Sea\n1 Thought Vessel\n1 Thranduil's Decree\n1 Wayfarer's Bauble\n1 Windfall\n1 Wonder\n31 Island\n\n1 Caelorna, Coral Tyrant\n" },
    { key: 'uldaros', name: 'Uldaros Theorix', colors: ['U', 'B'], desc: 'Dimir mill and clones: mill your opponents out, copy their best creatures, and cast free copies from your graveyard with a 6-mana flying commander (the owner\'s list; three names that don\'t exist were swapped for the closest real cards)', checked: '2026-10-15', text: "1 Aetherize\n1 Arcane Signet\n1 Baleful Strix\n1 Breach the Multiverse\n1 Clever Impersonator\n1 Command Tower\n1 Consuming Aberration\n1 Copycrook\n1 Counterspell\n1 Cut Your Losses\n1 Damnation\n1 Darkwater Catacombs\n1 Deceptive Frostkite\n1 Didn't Say Please\n1 Doomsday Excruciator\n1 Dream Harvest\n1 Drown in Dreams\n1 Drowned Catacomb\n1 Extract from Darkness\n1 Fell the Profane\n1 Fellwar Stone\n1 Flesh Duplicate\n1 Fractured Sanity\n1 Fraying Sanity\n1 Gilded Lotus\n1 Glasspool Mimic\n1 Glimpse the Unthinkable\n1 Go for the Throat\n1 Golbez, Crystal Collector\n14 Island\n1 Jidoor, Aristocratic Capital\n1 Joo Dee, One of Many\n1 Maddening Cacophony\n1 Memory Erosion\n1 Mesmeric Orb\n1 Mind Funeral\n1 Mind Grind\n1 Mindcrank\n1 Mirror Image\n1 Morphic Pool\n1 Nemesis of Reason\n1 Nuclear Fallout\n1 Overlord of the Balemurk\n1 Peer into the Abyss\n1 Perplex\n1 Phantasmal Image\n1 Phyrexian Metamorph\n1 Psychic Corrosion\n1 Reality Shift\n1 Ripples of Undeath\n1 Rise of the Dark Realms\n1 Shipwreck Marsh\n1 Singularity Rupture\n1 Sol Ring\n1 Spark Double\n1 Stunt Double\n1 Sunken Hollow\n13 Swamp\n1 Syphon Mind\n1 Tainted Isle\n1 Tasha's Hideous Laughter\n1 Terisian Mindbreaker\n1 The Mindskinner\n1 The Water Crystal\n1 Thief of Sanity\n1 Thought Collapse\n1 Thought Scour\n1 Thran Dynamo\n1 Traumatize\n1 Trepanation Blade\n1 Underground River\n1 Watery Grave\n1 Whispering Madness\n1 Windfall\n\n1 Uldaros Theorix\n" },
    { key: 'odric', name: "Odric, Lunarch Marshal", colors: ["W"], desc: "Mono-white soldiers and angels: wide boards, Odric's keyword sharing, wraths-with-legendary-protection and a commander that picks the blocks (the owner's list)", checked: '2026-10-19', text: "1 Adamant Will\n1 Aerial Responder\n1 Akroma, Vision of Ixidor\n1 Always Watching\n1 Archaeomancer's Map\n1 Argivian Find\n1 Battlefield Promotion\n1 Bond of Discipline\n1 Brave the Sands\n1 Celestial Crusader\n1 Cliffhaven Kitesail\n1 Cloak of the Bat\n1 Commander's Sphere\n1 Cut a Deal\n1 Danitha Capashen, Paragon\n1 Daybreak Chaplain\n1 Disenchant\n1 Eerie Interference\n1 Elspeth Resplendent\n1 Elspeth, Knight-Errant\n1 Generous Gift\n1 Grand Abolisher\n1 Guardian of the Gateless\n1 Guided Strike\n1 Haunted Cloak\n1 Healer's Hawk\n1 Herald of the Host\n1 Jawbone Duelist\n1 Kaldra Compleat\n1 Knight of Dawn's Light\n1 Knightly Valor\n1 Kwende, Pride of Femeref\n1 Legion Loyalty\n1 Lifelink\n1 Loran's Escape\n1 Mind Stone\n1 Mithril Coat\n1 Nyx Lotus\n1 Odric, Master Tactician\n1 Oketra's Monument\n1 Ornithopter of Paradise\n1 Path to Exile\n1 Pearl Medallion\n1 Plunge into Winter\n1 Rebuff the Wicked\n1 Sephara, Sky's Blade\n1 Seraph of the Suns\n1 Skrelv's Hive\n1 Skyspear Cavalry\n34 Snow-Covered Plains\n1 Sol Ring\n1 Spirited Companion\n1 Spontaneous Flight\n1 Sun Titan\n1 Sunblast Angel\n1 Sunfall\n1 Sunscorch Regent\n1 Surge of Salvation\n1 Swooping Lookout\n1 Swords to Plowshares\n1 The Eternal Wanderer\n1 Thraben Watcher\n1 Unbreakable Formation\n1 Urza's Ruinous Blast\n1 White Sun's Twilight\n1 Zetalpa, Primal Dawn\n\n1 Odric, Lunarch Marshal\n" },
    { key: 'jenova', name: "Jenova, Ancient Calamity", colors: ["B", "G"], desc: "Golgari graveyard reanimator: sacrifice and edict effects, Mutant counters from Jenova every combat, and a pile of ways to bring creatures back (the owner's list)", checked: '2026-10-21', text: "1 Accursed Marauder\n1 Agadeem's Awakening\n1 Aid the Fallen\n1 Archenemy's Charm\n1 Archfiend of Ifnir\n1 Badlands Revival\n1 Bala Ged Recovery\n1 Behold the Sinister Six!\n1 Black Market Connections\n1 Call Damage Control\n1 Campfire\n1 Command Tower\n1 Deadly Brew\n1 Deathcap Glade\n1 Desperate Plea\n1 Dina, Essence Brewer\n1 Dina's Guidance\n1 Doc Samson, Super Psychiatrist\n1 Dose of Dawnglow\n1 Dryad's Revival\n1 Dutiful Attendant\n1 Eldritch Evolution\n1 Elixir of Immortality\n1 Emeritus of Abundance\n1 Emeritus of Woe\n1 Evil Reawakened\n1 Evolution Witness\n1 Fell the Profane\n1 Find // Finality\n1 Flare of Malice\n1 Fleshbag Marauder\n9 Forest\n1 Galuf's Final Act\n1 Garruk, Veiled Butcher\n1 Golgari Rot Farm\n1 Groundchuck & Dirtbag\n1 Heroic Intervention\n1 High Market\n1 Kami of Whispered Hopes\n1 Leatherhead, Iron Gator\n1 Llanowar Wastes\n1 Malakir Rebirth\n1 Michelangelo, the Heart\n1 Mona Lisa, Ever Adaptable\n1 Mona Lisa, Science Geek\n1 Necroblossom Snarl\n1 Origin of Metalbending\n1 Overgrown Tomb\n1 Overkill\n1 Reanimate\n1 Regrowth\n1 Revitalizing Repast\n1 Rise of the Dark Realms\n1 Rise of the Witch-king\n1 Ruthless Technomancer\n1 Sephiroth, Fabled SOLDIER\n1 Sphere Grid\n1 Splinter, the Mentor\n1 Squirrelanoids\n1 Strength of Will\n1 Summon: Fenrir\n1 Super Shredder\n9 Swamp\n1 The Warring Triad\n1 Tom, Bert, and William\n1 Topiary Lecturer\n1 Travel Through Caradhras\n1 Troop of Ponies\n1 Turbulent Fen\n1 Twilight Mire\n1 Undergrowth Stadium\n1 Vastwood Fortification\n1 Victimize\n1 Viridescent Bog\n1 Warden of the Grove\n1 Winter, Tormented Loner\n1 Witherbloom, the Balancer\n1 Wolverine, Claws Out\n1 Woodland Cemetery\n1 X-23, Deadly Weapon\n1 Yavimaya, Cradle of Growth\n1 Zero Point Ballad\n1 Zodiark, Umbral God\n\n1 Jenova, Ancient Calamity\n" },
    { key: "blc_army", name: "Bloomburrow Commander: Animated Army (Commander precon)", colors: ["R", "G"], desc: "Gruul Bello, Bard of the Brambles: artifacts and enchantments that come to life, Treasure and expend payoffs (Wizards' official Bloomburrow Commander deck, BLC)", checked: '2026-12-11', text: "1 Wildsear, Scouring Maw\n1 Domri, Anarch of Bolas\n1 Etali, Primal Storm\n1 Prosperous Bandit\n1 Pyreswipe Hawk\n1 Alchemist's Talent\n1 Berserkers' Onslaught\n1 Outpost Siege\n1 Rain of Riches\n1 Chaos Warp\n1 Sunbird's Invocation\n1 Gratuitous Violence\n1 Warstorm Surge\n1 Starstorm\n1 Lotus Cobra\n1 Evercoat Ursine\n1 Brightcap Badger // Fungus Frolic\n1 Trailtracker Scout\n1 Thickest in the Thicket\n1 Ghalta, Primal Hunger\n1 Esika's Chariot\n1 Unnatural Growth\n1 Greater Good\n1 Kodama of the East Tree\n1 Grothama, All-Devouring\n1 Rampaging Baloths\n1 Bootleggers' Stash\n1 Primeval Bounty\n1 Gilded Lotus\n1 Spine of Ish Sah\n1 Temple of Abandon\n1 Karplusan Forest\n1 Exotic Orchard\n1 Sheltered Thicket\n1 Game Trail\n1 Raging Ravine\n1 Copperline Gorge\n1 Mossfire Valley\n1 Cinder Glade\n1 Rootbound Crag\n1 Mosswort Bridge\n1 Blasphemous Act\n1 Llanowar Loamspeaker\n1 Tendershoot Dryad\n1 Goreclaw, Terror of Qal Sisma\n1 Path of Discovery\n1 Decimate\n1 Rolling Hamsphere\n1 Teapot Slinger\n1 Explore\n1 Farseek\n1 Cultivate\n1 Grumgully, the Generous\n1 Wandertale Mentor\n1 Thought Vessel\n1 Arcane Signet\n1 Wooded Ridgeline\n1 Big Score\n1 Abrade\n1 Rampant Growth\n1 Sakura-Tribe Elder\n1 Beast Within\n1 Garruk's Packleader\n1 Harmonize\n1 Garruk's Uprising\n1 Gruul Signet\n1 Burnished Hart\n1 Hedron Archive\n1 Fellwar Stone\n1 Thran Dynamo\n1 Sol Ring\n1 Mind Stone\n1 Talisman of Impulse\n1 Terramorphic Expanse\n1 Path of Ancestry\n1 Gruul Turf\n1 Evolving Wilds\n1 Forgotten Cave\n1 Tranquil Thicket\n1 Command Tower\n1 Reliquary Tower\n4 Mountain\n4 Mountain\n5 Forest\n5 Forest\n\n1 Bello, Bard of the Brambles" },
    { key: "blc_family", name: "Bloomburrow Commander: Family Matters (Commander precon)", colors: ["W", "U", "R"], desc: "Jeskai Zinnia, Valley's Voice: creatures with base power 1, offspring and token copies (Wizards' official Bloomburrow Commander deck, BLC)", checked: '2026-12-11', text: "1 Arthur, Marigold Knight\n1 Elspeth, Sun's Champion\n1 Jazal Goldmane\n1 Martial Coup\n1 Storm of Souls\n1 Selfless Spirit\n1 Murmuration\n1 Blade Splicer\n1 Hanged Executioner\n1 Loyal Warhound\n1 Restoration Angel\n1 Jacked Rabbit\n1 Skyclave Apparition\n1 Dusk // Dawn\n1 Boss's Chauffeur\n1 Angel of the Ruins\n1 Luminous Broodmoth\n1 Sun Titan\n1 Pollywog Prodigy\n1 Fortune Teller's Talent\n1 Aether Channeler\n1 Pull from Tomorrow\n1 Shield Broker\n1 Stolen by the Fae\n1 Rapid Augmenter\n1 Bident of Thassa\n1 Curiosity Crafter\n1 Devilish Valet\n1 Siege-Gang Commander\n1 Echoing Assault\n1 Agate Instigator\n1 Calamity of Cinders\n1 Rose Room Treasurer\n1 Combat Celebrant\n1 Inferno Titan\n1 Time Wipe\n1 Solemn Simulacrum\n1 Helm of the Host\n1 Glacial Fortress\n1 Adarkar Wastes\n1 Temple of Enlightenment\n1 Castle Ardenvale\n1 Seachrome Coast\n1 Sulfur Falls\n1 Cascade Bluffs\n1 Exotic Orchard\n1 Clifftop Retreat\n1 Shivan Reef\n1 Temple of Triumph\n1 Battlefield Forge\n1 Skycloud Expanse\n1 Temple of Epiphany\n1 Ferrous Lake\n1 Rugged Prairie\n1 Sunscorched Divide\n1 Spirited Companion\n1 Inspiring Overseer\n1 Cut a Deal\n1 Path to Exile\n1 Illusory Ambusher\n1 Rowdy Research\n1 Plumecreed Escort\n1 Rapid Hybridization\n1 Junk Winder\n1 Aetherize\n1 Chart a Course\n1 Tetsuko Umezawa, Fugitive\n1 Thopter Engineer\n1 Cloudblazer\n1 Arcane Signet\n1 Boros Signet\n1 Ornithopter of Paradise\n1 Azorius Signet\n1 Izzet Signet\n1 Circuit Mender\n1 Fellwar Stone\n1 Sol Ring\n1 Mind Stone\n1 Terramorphic Expanse\n1 Path of Ancestry\n1 Thriving Heath\n1 Evolving Wilds\n1 Thriving Isle\n1 Thriving Bluff\n1 Command Tower\n1 Mystic Monastery\n3 Plains\n2 Plains\n2 Island\n2 Island\n2 Mountain\n2 Mountain\n\n1 Zinnia, Valley's Voice" },
    { key: "blc_peace", name: "Bloomburrow Commander: Peace Offering (Commander precon)", colors: ["G", "W", "U"], desc: "Bant Ms. Bumbleflower: gifts, group hug and a pile of tokens (Wizards' official Bloomburrow Commander deck, BLC)", checked: '2026-12-11', text: "1 Mr. Foxglove\n1 Tamiyo, Field Researcher\n1 Tenuous Truce\n1 Loran of the Third Path\n1 Steelburr Champion\n1 Tempt with Bunnies\n1 Perch Protection\n1 Sunscorch Regent\n1 Promise of Loyalty\n1 Hoofprints of the Stag\n1 Mangara, the Diplomat\n1 Realm-Cloaked Giant // Cast Off\n1 Sphinx of Enlightenment\n1 Forgotten Ancient\n1 Bloodroot Apothecary\n1 Communal Brewing\n1 Managorger Hydra\n1 Rishkar, Peema Renegade\n1 Rites of Flourishing\n1 Tempt with Discovery\n1 Kalonian Hydra\n1 Faeburrow Elder\n1 Exotic Orchard\n1 Simic Ascendancy\n1 Ghirapur Orrery\n1 Psychosis Crawler\n1 Adarkar Wastes\n1 Temple of Enlightenment\n1 Seachrome Coast\n1 Glacial Fortress\n1 Hinterland Harbor\n1 Razorverge Thicket\n1 Flooded Grove\n1 Skycloud Expanse\n1 Canopy Vista\n1 Prairie Stream\n1 Brushland\n1 Temple of Mystery\n1 Yavimaya Coast\n1 Overflowing Basin\n1 Sungrass Prairie\n1 Sunpetal Grove\n1 Triskaidekaphile\n1 Octomancer\n1 Twenty-Toed Toad\n1 Intellectual Offering\n1 Illusionist's Gambit\n1 Body of Knowledge\n1 Chasm Skulker\n1 Perplexing Test\n1 Jolrael, Mwonvuli Recluse\n1 Fisher's Talent\n1 Selvala, Explorer Returned\n1 Kwain, Itinerant Meddler\n1 Coveted Jewel\n1 Temple of Plenty\n1 Generous Gift\n1 Swords to Plowshares\n1 Secret Rendezvous\n1 Baird, Steward of Argive\n1 An Offer You Can't Refuse\n1 Wizard Class\n1 Cultivate\n1 Farseek\n1 Broken Wings\n1 Spore Frog\n1 Wear Down\n1 Peerless Recycling\n1 Coiling Oracle\n1 Riot Control\n1 Martial Impetus\n1 Jolly Gerbils\n1 Long River's Pull\n1 Thought Vessel\n1 Arcane Signet\n1 Swiftfoot Boots\n1 Fellwar Stone\n1 Sol Ring\n1 Mind Stone\n1 Thriving Heath\n1 Thriving Isle\n1 Thriving Grove\n1 Terramorphic Expanse\n1 Command Tower\n1 Evolving Wilds\n1 Reliquary Tower\n1 Seaside Citadel\n2 Plains\n2 Plains\n2 Island\n2 Island\n2 Forest\n2 Forest\n\n1 Ms. Bumbleflower" },
    { key: "blc_squirrel", name: "Bloomburrow Commander: Squirreled Away (Commander precon)", colors: ["B", "G"], desc: "Golgari Hazel of the Rootbloom: Squirrel tokens, Food and sacrifice (Wizards' official Bloomburrow Commander deck, BLC)", checked: '2026-12-11', text: "1 The Odd Acorn Gang\n1 Garruk, Cursed Huntsman\n1 Chittering Witch\n1 Insatiable Frugivore\n1 Moonstone Eulogist\n1 Swarmyard Massacre\n1 Hazel's Brewmaster\n1 Woe Strider\n1 Saw in Half\n1 Ogre Slumlord\n1 Decree of Pain\n1 Gourmand's Talent\n1 Rootcast Apprenticeship\n1 Scurry of Squirrels\n1 End-Raze Forerunners\n1 Arasta of the Endless Web\n1 Deep Forest Hermit\n1 Toski, Bearer of Secrets\n1 Beastmaster Ascension\n1 Second Harvest\n1 Shamanic Revelation\n1 Chatterfang, Squirrel General\n1 Temple of Malady\n1 Casualties of War\n1 Windgrace's Judgment\n1 Maskwood Nexus\n1 Academy Manufactor\n1 Woodland Cemetery\n1 Necroblossom Snarl\n1 Oran-Rief, the Vastwood\n1 Swarmyard\n1 Exotic Orchard\n1 Llanowar Wastes\n1 Grim Backwoods\n1 Viridescent Bog\n1 Twilight Mire\n1 Gilded Goose\n1 Chitterspitter\n1 Maelstrom Pulse\n1 Beledros Witherbloom\n1 Idol of Oblivion\n1 Sword of the Squeak\n1 Morbid Opportunist\n1 Nadier's Nightblade\n1 Plumb the Forbidden\n1 Bastion of Remembrance\n1 Plaguecrafter\n1 Cache Grab\n1 Chatterstorm\n1 Poison-Tip Archer\n1 Moldervine Reclamation\n1 Ravenous Squirrel\n1 Skyfisher Spider\n1 Binding the Old Gods\n1 Golgari Rot Farm\n1 Jungle Hollow\n1 Haunted Mire\n1 Nested Shambler\n1 Deadly Dispute\n1 Zulaport Cutthroat\n1 Squirrel Sovereign\n1 Prosperous Innkeeper\n1 Haywire Mite\n1 Tireless Provisioner\n1 Squirrel Nest\n1 Honored Dreyleader\n1 Tear Asunder\n1 Wolfwillow Haven\n1 Putrefy\n1 Arcane Signet\n1 Golgari Signet\n1 Talisman of Resilience\n1 Sol Ring\n1 Skullclamp\n1 Terramorphic Expanse\n1 Path of Ancestry\n1 Evolving Wilds\n1 Command Tower\n1 Tranquil Thicket\n1 Bojuka Bog\n1 Tainted Wood\n1 Barren Moor\n4 Swamp\n4 Swamp\n5 Forest\n4 Forest\n\n1 Hazel of the Rootbloom" },
    { key: "dsc_death", name: "Duskmourn Commander: Death Toll (Commander precon)", colors: ["U", "B", "G"], desc: "Sultai Winter, Cynical Opportunist: card types in the graveyard, delirium and mill (Wizards' official Duskmourn Commander deck, DSC)", checked: '2026-12-11', text: "1 Rendmaw, Creaking Nest\n1 Deluge of Doom\n1 Demonic Covenant\n1 Into the Pit\n1 Polluted Cistern // Dim Oubliette\n1 Demolisher Spawn\n1 Formless Genesis\n1 Ursine Monstrosity\n1 Convert to Slime\n1 Moldgraf Monstrosity\n1 Culling Ritual\n1 Cemetery Tampering\n1 Noxious Gearhulk\n1 Ob Nixilis Reignited\n1 Professor Onyx\n1 Reanimate\n1 Whip of Erebos\n1 Arachnogenesis\n1 Deathcap Cultivator\n1 Giant Adephage\n1 Hornet Queen\n1 Inscription of Abundance\n1 Ishkanah, Grafwidow\n1 Scavenging Ooze\n1 Titania, Nature's Force\n1 Wrenn and Seven\n1 Deadbridge Chant\n1 Grim Flayer\n1 Grist, the Hunger Tide\n1 Old Stickfingers\n1 Solemn Simulacrum\n1 Dryad Arbor\n1 Exotic Orchard\n1 Grim Backwoods\n1 Llanowar Wastes\n1 Necroblossom Snarl\n1 Temple of Malady\n1 Twilight Mire\n1 Viridescent Bog\n1 Woodland Cemetery\n1 Vile Mutilator\n1 Terramorphic Expanse\n1 Night's Whisper\n1 Grapple with the Past\n1 Deathreap Ritual\n1 Putrefy\n1 Arcane Signet\n1 Sol Ring\n1 Suspicious Bookcase\n1 Command Tower\n1 Carrion Grub\n1 Stitcher's Supplier\n1 Crawling Sensation\n1 Gnarlwood Dryad\n1 Harmonize\n1 Harrow\n1 Moldgraf Millipede\n1 Mulch\n1 Obsessive Skinner\n1 Rampant Growth\n1 Sakura-Tribe Elder\n1 Skola Grovedancer\n1 Binding the Old Gods\n1 Grisly Salvage\n1 Nyx Weaver\n1 Burnished Hart\n1 Commander's Sphere\n1 Golgari Signet\n1 Haywire Mite\n1 Mind Stone\n1 Talisman of Resilience\n1 Whispersilk Cloak\n1 Ash Barrens\n1 Barren Moor\n1 Bojuka Bog\n1 Darkmoss Bridge\n1 Evolving Wilds\n1 Golgari Rot Farm\n1 Jungle Hollow\n1 Reliquary Tower\n1 Tainted Wood\n1 Temple of the False God\n1 Tranquil Thicket\n1 Tree of Tales\n1 Vault of Whispers\n4 Swamp\n3 Swamp\n4 Forest\n3 Forest\n\n1 Winter, Cynical Opportunist" },
    { key: "dsc_endless", name: "Duskmourn Commander: Endless Punishment (Commander precon)", colors: ["B", "R"], desc: "Rakdos Valgavoth, Harrower of Souls: life loss, graveyard exile and damage to every opponent (Wizards' official Duskmourn Commander deck, DSC)", checked: '2026-12-11', text: "1 The Lord of Pain\n1 Persistent Constrictor\n1 Sadistic Shell Game\n1 Suspended Sentence\n1 Barbflare Gremlin\n1 Gleeful Arsonist\n1 Spiked Corridor // Torture Pit\n1 Star Athlete\n1 Séance Board\n1 Bedevil\n1 Mogis, God of Slaughter\n1 Braids, Arisen Nightmare\n1 Decree of Pain\n1 Fate Unraveler\n1 Kederekt Parasite\n1 Mask of Griselbrand\n1 Massacre Girl\n1 Massacre Wurm\n1 Nightshade Harvester\n1 Blasphemous Act\n1 Brash Taunter\n1 Chaos Warp\n1 Combustible Gearhulk\n1 Enchanter's Bane\n1 Harsh Mentor\n1 Rampaging Ferocidon\n1 Tectonic Giant\n1 Florian, Voldaren Scion\n1 Kaervek the Merciless\n1 Rakdos, Lord of Riots\n1 Spiteful Visions\n1 Stormfist Crusader\n1 Theater of Horrors\n1 Vial Smasher the Fierce\n1 Basilisk Collar\n1 Solemn Simulacrum\n1 Blackcleave Cliffs\n1 Canyon Slough\n1 Dragonskull Summit\n1 Exotic Orchard\n1 Foreboding Ruins\n1 Graven Cairns\n1 Shadowblood Ridge\n1 Shivan Gorge\n1 Smoldering Marsh\n1 Spinerock Knoll\n1 Sulfurous Springs\n1 Temple of Malice\n1 Witch's Clinic\n1 Fear of Burning Alive\n1 Grab the Prize\n1 Terramorphic Expanse\n1 Blood Pact\n1 Blood Seeker\n1 Feed the Swarm\n1 Arcane Signet\n1 Lightning Greaves\n1 Sol Ring\n1 Command Tower\n1 Bastion of Remembrance\n1 Blood Artist\n1 Falkenrath Noble\n1 Gray Merchant of Asphodel\n1 Infernal Grasp\n1 Morbid Opportunist\n1 Sign in Blood\n1 Syr Konrad, the Grim\n1 Light Up the Stage\n1 Kardur, Doomscourge\n1 Mayhem Devil\n1 Rakdos Charm\n1 Fellwar Stone\n1 Mind Stone\n1 Rakdos Signet\n1 Talisman of Indulgence\n1 Thought Vessel\n1 Ash Barrens\n1 Bloodfell Caves\n1 Evolving Wilds\n1 Geothermal Bog\n1 Leechridden Swamp\n1 Tainted Peak\n1 Temple of the False God\n4 Swamp\n4 Swamp\n4 Mountain\n4 Mountain\n\n1 Valgavoth, Harrower of Souls" },
    { key: "dsc_jump", name: "Duskmourn Commander: Jump Scare! (Commander precon)", colors: ["G", "U"], desc: "Simic Zimone, Mystery Unraveler: Rooms, manifest dread and landfall (Wizards' official Duskmourn Commander deck, DSC)", checked: '2026-12-11', text: "1 Kianne, Corrupted Memory\n1 Glitch Interpreter\n1 They Came from the Pipes\n1 Zimone's Hypothesis\n1 Curator Beastie\n1 Disorienting Choice\n1 Experimental Lab // Staff Room\n1 Shriekwood Devourer\n1 Giggling Skitterspike\n1 Cackling Counterpart\n1 Citanul Hierophants\n1 Aether Gale\n1 Body of Knowledge\n1 Dig Through Time\n1 Kefnet the Mindful\n1 Kheru Spellsnatcher\n1 Primordial Mist\n1 Skaab Ruinator\n1 Ashaya, Soul of the Wild\n1 Augur of Autumn\n1 Deathmist Raptor\n1 Ezuri's Predation\n1 Hydra Omnivore\n1 Multani, Yavimaya's Avatar\n1 Overwhelming Stampede\n1 Sandwurm Convergence\n1 Scute Swarm\n1 Shigeki, Jukai Visionary\n1 Temur War Shaman\n1 Thunderfoot Baloth\n1 Trail of Mystery\n1 Whisperwood Elemental\n1 Worldspine Wurm\n1 Aesi, Tyrant of Gyre Strait\n1 Arixmethes, Slumbering Isle\n1 Biomass Mutation\n1 Oversimplify\n1 Rashmi, Eternities Crafter\n1 Scroll of Fate\n1 Castle Vantress\n1 Drownyard Temple\n1 Flooded Grove\n1 Hinterland Harbor\n1 Mosswort Bridge\n1 Overflowing Basin\n1 Temple of Mystery\n1 Vineglimmer Snarl\n1 Yavimaya Coast\n1 Overgrown Zealot\n1 Growing Dread\n1 Terramorphic Expanse\n1 Beast Within\n1 Growth Spiral\n1 Arcane Signet\n1 Sol Ring\n1 Command Tower\n1 Counterspell\n1 Reality Shift\n1 Retreat to Coralhelm\n1 Beanstalk Giant // Fertile Footsteps\n1 Cultivate\n1 Explosive Vegetation\n1 Greater Tanuki\n1 Rampant Growth\n1 Sakura-Tribe Elder\n1 Wilderness Reclamation\n1 Yavimaya Elder\n1 Yedora, Grave Gardener\n1 Eureka Moment\n1 Tatyova, Benthic Druid\n1 Trygon Predator\n1 Simic Signet\n1 Ash Barrens\n1 Evolving Wilds\n1 Myriad Landscape\n1 Quandrix Campus\n1 Reliquary Tower\n1 Simic Growth Chamber\n1 Tangled Islet\n1 Temple of the False God\n1 Thornwood Falls\n5 Island\n4 Island\n5 Forest\n4 Forest\n\n1 Zimone, Mystery Unraveler" },
    { key: "dsc_miracle", name: "Duskmourn Commander: Miracle Worker (Commander precon)", colors: ["W", "U", "B"], desc: "Esper Aminatou, Veil Piercer: enchantments, miracle and graveyard recursion (Wizards' official Duskmourn Commander deck, DSC)", checked: '2026-12-11', text: "1 The Master of Keys\n1 Redress Fate\n1 Secret Arcade // Dusty Parlor\n1 Soaring Lightbringer\n1 Fear of Sleep Paralysis\n1 Ancient Cellarspawn\n1 Cramped Vents // Access Maze\n1 Metamorphosis Fanatic\n1 Phenomenon Investigators\n1 Mesa Enchantress\n1 Terminus\n1 Aminatou's Augury\n1 Utter End\n1 Entreat the Angels\n1 Monologue Tax\n1 Ondu Spiritdancer\n1 Sigil of the Empty Throne\n1 Starfield Mystic\n1 Timely Ward\n1 Verge Rangers\n1 Dream Eater\n1 Extravagant Replication\n1 Mirrormade\n1 One with the Multiverse\n1 Prognostic Sphinx\n1 Shark Typhoon\n1 Arvinox, the Mind Flail\n1 Demon of Fate's Design\n1 Doomwake Giant\n1 Nightmare Shepherd\n1 Athreos, Shroud-Veiled\n1 Inkshield\n1 Life Insurance\n1 Spirit-Sister's Call\n1 Time Wipe\n1 Solemn Simulacrum\n1 Adarkar Wastes\n1 Caves of Koilos\n1 Hall of Heliod's Generosity\n1 Temple of Deceit\n1 Temple of Enlightenment\n1 Temple of Silence\n1 Underground River\n1 Bottomless Pool // Locker Room\n1 Terramorphic Expanse\n1 Auramancer\n1 Swords to Plowshares\n1 Moon-Blessed Cleric\n1 Ponder\n1 Portent\n1 Telling Time\n1 Diabolic Vision\n1 Arcane Signet\n1 Sol Ring\n1 Command Tower\n1 Cast Out\n1 Return to Dust\n1 Sphere of Safety\n1 Arcane Denial\n1 Archetype of Imagination\n1 Brainstorm\n1 Otherworldly Gaze\n1 Thirst for Meaning\n1 The Eldest Reborn\n1 Read the Bones\n1 Azorius Signet\n1 Brainstone\n1 Burnished Hart\n1 Commander's Sphere\n1 Mind Stone\n1 Orzhov Signet\n1 Arcane Sanctum\n1 Ash Barrens\n1 Azorius Chancery\n1 Bojuka Bog\n1 Dimir Aqueduct\n1 Evolving Wilds\n1 Halimar Depths\n1 Obscura Storefront\n1 Orzhov Basilica\n1 Tainted Field\n1 Tainted Isle\n1 Thriving Heath\n1 Thriving Isle\n1 Thriving Moor\n3 Plains\n2 Plains\n2 Island\n2 Island\n3 Swamp\n2 Swamp\n\n1 Aminatou, Veil Piercer" },
    { key: "drc_eternal", name: "Aetherdrift Commander: Eternal Might (Commander precon)", colors: ["W", "U", "B"], desc: "Esper Temmet, Naktamun's Will: Zombies, embalm and eternalize (Wizards' official Aetherdrift Commander deck, DRC)", checked: '2026-12-11', text: "1 Hashaton, Scarab's Fist\n1 On Wings of Gold\n1 Priest of the Crossing\n1 Renewed Solidarity\n1 Wizened Mentor\n1 Prophet of the Scarab\n1 Rhet-Tomb Mystic\n1 Lost Monarch of Ifnir\n1 Accursed Duneyard\n1 Commence the Endgame\n1 Cryptbreaker\n1 Grave Titan\n1 Gravecrawler\n1 Midnight Reaper\n1 Murderous Rider // Swift End\n1 Zombie Master\n1 Angel of Sanctions\n1 Dusk // Dawn\n1 God-Eternal Oketra\n1 Timeless Dragon\n1 Champion of Wits\n1 Forgotten Creation\n1 Pull from Tomorrow\n1 Vizier of Many Faces\n1 Archfiend of Ifnir\n1 Cemetery Reaper\n1 Crowded Crypt\n1 Damn\n1 Dread Summons\n1 Dreadhorde Invasion\n1 Liliana, Death's Majesty\n1 Never // Return\n1 Plague Belcher\n1 Rot Hulk\n1 The Scarab God\n1 God-Pharaoh's Gift\n1 Maskwood Nexus\n1 Adarkar Wastes\n1 Caves of Koilos\n1 Drowned Catacomb\n1 Exotic Orchard\n1 Fetid Pools\n1 Glacial Fortress\n1 Irrigated Farmland\n1 Isolated Chapel\n1 Prairie Stream\n1 Sunken Hollow\n1 Temple of Deceit\n1 Temple of Silence\n1 Underground River\n1 Unholy Grotto\n1 Swords to Plowshares\n1 Corpse Augur\n1 Corpse Knight\n1 Arcane Signet\n1 Sol Ring\n1 Command Tower\n1 Path of Ancestry\n1 Binding Mummy\n1 Cast Out\n1 Eternal Skylord\n1 Fleshbag Marauder\n1 Gempalm Polluter\n1 Lord of the Accursed\n1 Twisted Abomination\n1 Undead Augur\n1 Despark\n1 Gleaming Overseer\n1 Lazotep Chancellor\n1 Wayward Servant\n1 Bontu's Monument\n1 Commander's Sphere\n1 Dimir Signet\n1 Gate to the Afterlife\n1 Orzhov Signet\n1 Talisman of Dominance\n1 Talisman of Hierarchy\n1 Arcane Sanctum\n1 Ash Barrens\n1 Desert of the Glorified\n1 Desert of the Mindful\n1 Desert of the True\n1 Evolving Wilds\n1 Orzhov Basilica\n1 Terramorphic Expanse\n5 Plains\n4 Island\n5 Swamp\n\n1 Temmet, Naktamun's Will" },
    { key: "drc_energy", name: "Aetherdrift Commander: Living Energy (Commander precon)", colors: ["U", "R"], desc: "Izzet Saheeli, Radiant Creator: energy, artifacts and Vehicles (Wizards' official Aetherdrift Commander deck, DRC)", checked: '2026-12-11', text: "1 Pia Nalaar, Chief Mechanic\n1 Territorial Aetherkite\n1 Nissa, Worldsoul Speaker\n1 Peema Trailblazer\n1 Rampaging Aetherhood\n1 Adaptive Omnitool\n1 Aetherflux Conduit\n1 Aetheric Amplifier\n1 Stridehangar Automaton\n1 Chain Reaction\n1 Chaos Warp\n1 Druid of Purification\n1 Chromatic Lantern\n1 Duplicant\n1 Academy Ruins\n1 Aethersquall Ancient\n1 Aethertide Whale\n1 Confiscation Coup\n1 Disallow\n1 Midnight Clock\n1 One with the Machine\n1 Sai, Master Thopterist\n1 Thopter Spy Network\n1 Blasphemous Act\n1 Combustible Gearhulk\n1 Lightning Runner\n1 Pia and Kiran Nalaar\n1 Aetherwind Basker\n1 Architect of the Untamed\n1 Bootleggers' Stash\n1 Elder Gargaroth\n1 Aetherworks Marvel\n1 Conjurer's Closet\n1 Cultivator's Caravan\n1 Panharmonicon\n1 Retrofitter Foundry\n1 Solemn Simulacrum\n1 Triplicate Titan\n1 Exotic Orchard\n1 Frostboil Snarl\n1 Hinterland Harbor\n1 Karplusan Forest\n1 Overflowing Basin\n1 Rootbound Crag\n1 Sheltered Thicket\n1 Shivan Reef\n1 Spire of Industry\n1 Sulfur Falls\n1 Temple of Epiphany\n1 Treasure Vault\n1 Vineglimmer Snarl\n1 Yavimaya Coast\n1 Reality Shift\n1 Arcane Signet\n1 Lightning Greaves\n1 Sol Ring\n1 Command Tower\n1 Arcane Denial\n1 Bespoke Battlewagon\n1 Era of Innovation\n1 Glimmer of Genius\n1 Whirler Rogue\n1 Loyal Apprentice\n1 Reckless Fireweaver\n1 Attune with Aether\n1 Explosive Vegetation\n1 Peema Aether-Seer\n1 Servant of the Conduit\n1 Rogue Refiner\n1 Saheeli, Sublime Artificer\n1 Whirler Virtuoso\n1 Commander's Sphere\n1 Decoction Module\n1 Ornithopter of Paradise\n1 Solar Transformer\n1 Soul-Guide Lantern\n1 Talisman of Curiosity\n1 Aether Hub\n1 Evolving Wilds\n1 Frontier Bivouac\n1 Path of Ancestry\n1 Slagwoods Bridge\n1 Tanglepool Bridge\n5 Island\n5 Mountain\n6 Forest\n\n1 Saheeli, Radiant Creator" },
    { key: "tdc_abzan", name: "Tarkir Dragonstorm Commander: Abzan Armor (Commander precon)", colors: ["W", "B", "G"], desc: "Abzan Felothar the Steadfast: defenders, toughness and walls (Wizards' official Tarkir: Dragonstorm Commander deck, TDC)", checked: '2026-12-11', text: "1 Betor, Ancestor's Voice\n1 Protector of the Wastes\n1 Reunion of the House\n1 Jaws of Defeat\n1 Tip the Scales\n1 Will of the Abzan\n1 Arbor Adherent\n1 Canopy Gargantuan\n1 Rampart Architect\n1 Tree of Redemption\n1 Ikra Shidiqi, the Usurper\n1 Baldin, Century Herdmaster\n1 Expel the Interlopers\n1 Indomitable Ancients\n1 Rhox Faithmender\n1 Shalai, Voice of Plenty\n1 Wakestone Gargoyle\n1 Wall of Reverence\n1 Welcoming Vampire\n1 Zetalpa, Primal Dawn\n1 Arasta of the Endless Web\n1 Assault Formation\n1 Hornet Nest\n1 Seedborn Muse\n1 Sylvan Caryatid\n1 Towering Titan\n1 Anguished Unmaking\n1 Dragonlord Dromoka\n1 Faeburrow Elder\n1 Shadrix Silverquill\n1 Sidar Kondo of Jamuraa\n1 Colfenor's Urn\n1 Staff of Compleation\n1 Weathered Sentinels\n1 Canopy Vista\n1 Exotic Orchard\n1 Fortified Village\n1 Isolated Chapel\n1 Overgrown Farmland\n1 Sungrass Prairie\n1 Sunpetal Grove\n1 Temple of Malady\n1 Temple of Plenty\n1 Temple of Silence\n1 Twilight Mire\n1 Woodland Cemetery\n1 Arcane Signet\n1 Sol Ring\n1 Command Tower\n1 Nyx-Fleece Ram\n1 Slaughter the Strong\n1 Swords to Plowshares\n1 Wall of Omens\n1 Wingmantle Chaplain\n1 Behind the Scenes\n1 Blight Pile\n1 Feed the Swarm\n1 Infernal Grasp\n1 Wall of Limbs\n1 Arboreal Grazer\n1 Axebane Guardian\n1 Carven Caryatid\n1 Evolving Wilds\n1 Jaddi Offshoot\n1 Overgrown Battlement\n1 Sandsteppe Citadel\n1 Tower Defense\n1 Wall of Blossoms\n1 Wall of Roots\n1 Despark\n1 Indulging Patrician\n1 Crashing Drawbridge\n1 Orzhov Signet\n1 Selesnya Signet\n1 Swiftfoot Boots\n1 Walking Bulwark\n1 Access Tunnel\n1 Bojuka Bog\n1 Deceptive Landscape\n1 Path of Ancestry\n1 Radiant Grove\n3 Plains\n3 Plains\n3 Swamp\n2 Swamp\n4 Forest\n3 Forest\n\n1 Felothar the Steadfast" },
    { key: "tdc_jeskai", name: "Tarkir Dragonstorm Commander: Jeskai Striker (Commander precon)", colors: ["W", "U", "R"], desc: "Jeskai Shiko and Narset, Unified: instants and sorceries, flashback and copy spells (Wizards' official Tarkir: Dragonstorm Commander deck, TDC)", checked: '2026-12-11', text: "1 Elsha, Threefold Master\n1 Aligned Heart\n1 Tempest Technique\n1 Adaptive Training Post\n1 Transcendent Dragon\n1 Voracious Bibliophile\n1 Caldera Pyremaw\n1 Transforming Flourish\n1 Will of the Jeskai\n1 Vanquish the Horde\n1 Narset's Reversal\n1 Dismantling Wave\n1 Mangara, the Diplomat\n1 Monastery Mentor\n1 Ancestral Vision\n1 Archmage Emeritus\n1 Baral's Expertise\n1 Curse of the Swine\n1 Haughty Djinn\n1 Lier, Disciple of the Drowned\n1 Rite of Replication\n1 Sublime Epiphany\n1 Electrodominance\n1 Manaform Hellkite\n1 Baral and Kari Zev\n1 Expansion // Explosion\n1 Magma Opus\n1 Prismari Command\n1 Time Wipe\n1 Velomachus Lorehold\n1 Veyran, Voice of Duality\n1 Whirlwind of Thought\n1 Adarkar Wastes\n1 Battlefield Forge\n1 Cascade Bluffs\n1 Clifftop Retreat\n1 Exotic Orchard\n1 Ferrous Lake\n1 Glacial Fortress\n1 Irrigated Farmland\n1 Prairie Stream\n1 Rugged Prairie\n1 Shivan Reef\n1 Skycloud Expanse\n1 Sulfur Falls\n1 Temple of Enlightenment\n1 Temple of Epiphany\n1 Temple of Triumph\n1 Young Pyromancer\n1 Goblin Electromancer\n1 Arcane Signet\n1 Sol Ring\n1 Command Tower\n1 Ghostly Prison\n1 Swords to Plowshares\n1 Compulsive Research\n1 Consider\n1 Deep Analysis\n1 Frantic Search\n1 Opt\n1 Ponder\n1 Pongify\n1 Preordain\n1 Think Twice\n1 Abrade\n1 Big Score\n1 Curse of Opulence\n1 Faithless Looting\n1 Guttersnipe\n1 Mana Geyser\n1 Shiny Impetus\n1 Storm-Kiln Artist\n1 Evolving Wilds\n1 Mystic Monastery\n1 Expressive Iteration\n1 Third Path Iconoclast\n1 Azorius Signet\n1 Boros Signet\n1 Fellwar Stone\n1 Izzet Signet\n1 Talisman of Progress\n1 Ash Barrens\n1 Path of Ancestry\n1 Perilous Landscape\n1 Reliquary Tower\n2 Plains\n2 Plains\n3 Island\n2 Island\n3 Mountain\n2 Mountain\n\n1 Shiko and Narset, Unified" },
    { key: "tdc_mardu", name: "Tarkir Dragonstorm Commander: Mardu Surge (Commander precon)", colors: ["B", "R", "W"], desc: "Mardu Zurgo Stormrender: Warriors, mobilize and attacking tokens (Wizards' official Tarkir: Dragonstorm Commander deck, TDC)", checked: '2026-12-11', text: "1 Neriv, Crackling Vanguard\n1 Ainok Strike Leader\n1 Ironwill Forger\n1 Will of the Mardu\n1 Bone Devourer\n1 Within Range\n1 Goldlust Triad\n1 Infantry Shield\n1 Redoubled Stormsinger\n1 Adeline, Resplendent Cathar\n1 Angel of Invention\n1 Commander's Insignia\n1 Divine Visitation\n1 Emeria Angel\n1 Grand Crescendo\n1 Hero of Bladehold\n1 Hour of Reckoning\n1 Legion Loyalty\n1 Selfless Spirit\n1 Sun Titan\n1 Tocasia's Welcome\n1 Twilight Drover\n1 Chittering Witch\n1 Eliminate the Competition\n1 Gix, Yawgmoth Praetor\n1 Mindblade Render\n1 Ophiomancer\n1 Yahenni, Undying Partisan\n1 Grenzo, Havoc Raiser\n1 Legion Warboss\n1 Ogre Battledriver\n1 Siege-Gang Commander\n1 Tempt with Vengeance\n1 Kaya, Geist Hunter\n1 Blade of Selves\n1 Idol of Oblivion\n1 Myr Battlesphere\n1 Solemn Simulacrum\n1 Battlefield Forge\n1 Canyon Slough\n1 Castle Ardenvale\n1 Castle Embereth\n1 Caves of Koilos\n1 Clifftop Retreat\n1 Dragonskull Summit\n1 Exotic Orchard\n1 Fetid Heath\n1 Isolated Chapel\n1 Shattered Sanctum\n1 Smoldering Marsh\n1 Temple of Silence\n1 Temple of Triumph\n1 Vault of the Archangel\n1 Windbrisk Heights\n1 Shadow Summoning\n1 Lightning Greaves\n1 Skullclamp\n1 Arcane Signet\n1 Sol Ring\n1 Command Tower\n1 Goldnight Commander\n1 Lingering Souls\n1 Release the Dogs\n1 Stroke of Midnight\n1 Swords to Plowshares\n1 Bastion of Remembrance\n1 Bitter Triumph\n1 Deadly Dispute\n1 Morbid Opportunist\n1 Viscera Seer\n1 Abrade\n1 Beetleback Chief\n1 Loyal Apprentice\n1 Nomad Outpost\n1 Aron, Benalia's Ruin\n1 Thalisse, Reverent Medium\n1 Fellwar Stone\n1 Talisman of Conviction\n1 Talisman of Hierarchy\n1 Wayfarer's Bauble\n1 Bojuka Bog\n1 Path of Ancestry\n1 Shattered Landscape\n1 Terramorphic Expanse\n3 Plains\n2 Plains\n3 Swamp\n2 Swamp\n3 Mountain\n2 Mountain\n\n1 Zurgo Stormrender" },
    { key: "tdc_sultai", name: "Tarkir Dragonstorm Commander: Sultai Arisen (Commander precon)", colors: ["U", "B", "G"], desc: "Sultai Teval, the Balanced Scale: graveyard recursion and Zombie Druids (Wizards' official Tarkir: Dragonstorm Commander deck, TDC)", checked: '2026-12-11', text: "1 Kotis, Sibsig Champion\n1 Diviner of Mist\n1 Afterlife from the Loam\n1 Teval's Judgment\n1 Welcome the Dead\n1 Floral Evoker\n1 Steward of the Harvest\n1 Will of the Sultai\n1 Colossal Grave-Reaver\n1 Gravecrawler\n1 Life from the Loam\n1 Casualties of War\n1 Amphin Mutineer\n1 River Kelpie\n1 Dauthi Voidwalker\n1 Disciple of Bolas\n1 Junji, the Midnight Sky\n1 Lethal Scheme\n1 Living Death\n1 Lord of the Forsaken\n1 Necromantic Selection\n1 Necropolis Fiend\n1 Noxious Gearhulk\n1 Ob Nixilis, the Fallen\n1 Tasigur, the Golden Fang\n1 Woe Strider\n1 Avenger of Zendikar\n1 Conduit of Worlds\n1 Multani, Yavimaya's Avatar\n1 Shigeki, Jukai Visionary\n1 Consuming Aberration\n1 Jarad, Golgari Lich Lord\n1 Lord of Extinction\n1 Meren of Clan Nel Toth\n1 Command Beacon\n1 Crypt of Agadeem\n1 Darkwater Catacombs\n1 Dreamroot Cascade\n1 Drownyard Temple\n1 Exotic Orchard\n1 Fetid Pools\n1 Hinterland Harbor\n1 Llanowar Wastes\n1 Sunken Hollow\n1 Temple of Malady\n1 Woodland Cemetery\n1 Essence Anchor\n1 Arcane Signet\n1 Sol Ring\n1 Command Tower\n1 Forbidden Alchemy\n1 Hedron Crab\n1 Treasure Cruise\n1 Wonder\n1 Phyrexian Reclamation\n1 Reassembling Skeleton\n1 Stitcher's Supplier\n1 Victimize\n1 Kishla Skimmer\n1 Crawling Sensation\n1 Cultivate\n1 Farseek\n1 Grapple with the Past\n1 Harrow\n1 Opulent Palace\n1 Rampant Growth\n1 Sakura-Tribe Elder\n1 Satyr Wayfinder\n1 Springbloom Druid\n1 Tear Asunder\n1 Timeless Witness\n1 Grisly Salvage\n1 Nyx Weaver\n1 Putrefy\n1 Skull Prophet\n1 Millikin\n1 Cephalid Coliseum\n1 Contaminated Aquifer\n1 Foreboding Landscape\n1 Golgari Rot Farm\n1 Haunted Mire\n1 Memorial to Folly\n1 Myriad Landscape\n1 Terramorphic Expanse\n2 Island\n2 Island\n3 Swamp\n2 Swamp\n3 Forest\n3 Forest\n\n1 Teval, the Balanced Scale" },
    { key: "tdc_temur", name: "Tarkir Dragonstorm Commander: Temur Roar (Commander precon)", colors: ["G", "U", "R"], desc: "Temur Eshki, Temur's Roar: Dragons and spells (Wizards' official Tarkir: Dragonstorm Commander deck, TDC)", checked: '2026-12-11', text: "1 Ureni of the Unwritten\n1 Deceptive Frostkite\n1 Hammerhead Tyrant\n1 Will of the Temur\n1 Parapet Thrasher\n1 Thundermane Dragon\n1 Zenith Festival\n1 Become the Avalanche\n1 Broodcaller Scourge\n1 Keiga, the Tide Star\n1 Reflections of Littjara\n1 Atsushi, the Blazing Sky\n1 Blasphemous Act\n1 Chaos Warp\n1 Dragonmaster Outcast\n1 Gadrak, the Crown-Scourge\n1 Glorybringer\n1 Hellkite Courser\n1 Lathliss, Dragon Queen\n1 Leyline Tyrant\n1 Nesting Dragon\n1 Nogi, Draco-Zealot\n1 Opportunistic Dragon\n1 Scourge of the Throne\n1 Skarrgan Hellkite\n1 Spit Flame\n1 Storm's Wrath\n1 Stormbreath Dragon\n1 Taurean Mauler\n1 Territorial Hellkite\n1 Thunderbreak Regent\n1 Vengeful Ancestor\n1 Verix Bladewing\n1 Frontier Siege\n1 Selvala's Stampede\n1 Atarka, World Render\n1 Dragonlord Atarka\n1 Harbinger of the Hunt\n1 Sarkhan, Soul Aflame\n1 Temur Ascendancy\n1 Dragon's Hoard\n1 Steel Hellkite\n1 Cinder Glade\n1 Exotic Orchard\n1 Flooded Grove\n1 Haven of the Spirit Dragon\n1 Hinterland Harbor\n1 Karplusan Forest\n1 Kessig Wolf Run\n1 Mossfire Valley\n1 Mosswort Bridge\n1 Rockfall Vale\n1 Rootbound Crag\n1 Sheltered Thicket\n1 Shivan Reef\n1 Sulfur Falls\n1 Temple of Abandon\n1 Temple of Mystery\n1 Yavimaya Coast\n1 Dragon Tempest\n1 Breaching Dragonstorm\n1 Temple of the Dragon Queen\n1 Arcane Signet\n1 Sol Ring\n1 Command Tower\n1 Stormshriek Feral // Flush Out\n1 Encroaching Dragonstorm\n1 Draconic Lore\n1 Rapid Hybridization\n1 Reality Shift\n1 Dragonlord's Servant\n1 Rapacious Dragon\n1 Whirlwing Stormbrood // Dynamic Soar\n1 Beast Within\n1 Elemental Bond\n1 Farseek\n1 Evolving Wilds\n1 Frontier Bivouac\n1 Kodama's Reach\n1 Migration Path\n1 Fellwar Stone\n1 Talisman of Creativity\n1 Talisman of Impulse\n1 Bountiful Landscape\n1 Path of Ancestry\n2 Island\n1 Island\n3 Mountain\n3 Mountain\n3 Forest\n2 Forest\n\n1 Eshki, Temur's Roar" },
    { key: "fic_counter", name: "Final Fantasy Commander: Counter Blitz (Commander precon)", colors: ["W", "U", "G"], desc: "Bant Tidus, Yuna's Guardian: counters, proliferate and guardians (Wizards' official Final Fantasy Commander deck, FIC)", checked: '2026-12-11', text: "1 Yuna, Grand Summoner\n1 Auron, Venerated Guardian\n1 Chocobo Knights\n1 Gatta and Luzzu\n1 Lord Jyscal Guado\n1 Protection Magic\n1 Summon: Ixion\n1 Summon: Yojimbo\n1 Summoner's Sending\n1 Blitzball Stadium\n1 Lulu, Stern Guardian\n1 O'aka, Traveling Merchant\n1 Rikku, Resourceful Guardian\n1 Summon: Valefor\n1 Maester Seymour\n1 Sphere Grid\n1 Summon: Magus Sisters\n1 Tromell, Seymour's Butler\n1 Yuna's Decision\n1 Yuna's Whistle\n1 Kimahri, Valiant Guardian\n1 Shelinda, Yevon Acolyte\n1 Sin, Unending Cataclysm\n1 Wakka, Devoted Guardian\n1 Collective Effort\n1 Damning Verdict\n1 Farewell\n1 Luminous Broodmoth\n1 Promise of Loyalty\n1 Resourceful Defense\n1 Scholar of New Horizons\n1 Sunscorch Regent\n1 Together Forever\n1 Chasm Skulker\n1 Inexorable Tide\n1 Pull from Tomorrow\n1 Bane of Progress\n1 Fight Rigging\n1 Forgotten Ancient\n1 Generous Patron\n1 Gyre Sage\n1 Hardened Scales\n1 Incubation Druid\n1 Path of Discovery\n1 Rampant Rejuvenator\n1 Tireless Tracker\n1 Altered Ego\n1 Endless Detour\n1 Fathom Mage\n1 Walking Ballista\n1 Brushland\n1 Canopy Vista\n1 Exotic Orchard\n1 Flooded Grove\n1 Fortified Village\n1 Glacial Fortress\n1 Hinterland Harbor\n1 Overflowing Basin\n1 Port Town\n1 Prairie Stream\n1 Skycloud Expanse\n1 Sungrass Prairie\n1 Sunpetal Grove\n1 Temple of Enlightenment\n1 Temple of Mystery\n1 Temple of Plenty\n1 Vineglimmer Snarl\n1 Destroy Evil\n1 Grateful Apparition\n1 Path to Exile\n1 An Offer You Can't Refuse\n1 Duskshell Crawler\n1 Farseek\n1 Inspiring Call\n1 Three Visits\n1 Bred for the Hunt\n1 Arcane Signet\n1 Everflowing Chalice\n1 Sol Ring\n1 Ash Barrens\n1 Evolving Wilds\n1 Forge of Heroes\n1 Idyllic Beachfront\n1 Nesting Grounds\n1 Path of Ancestry\n1 Radiant Grove\n1 Seaside Citadel\n1 Tangled Islet\n1 Temple of the False God\n1 Command Tower\n1 Island\n1 Island\n1 Island\n1 Forest\n1 Forest\n1 Forest\n1 Plains\n1 Plains\n1 Plains\n\n1 Tidus, Yuna's Guardian" },
    { key: "fic_limit", name: "Final Fantasy Commander: Limit Break (Commander precon)", colors: ["R", "W", "G"], desc: "Naya Cloud, Ex-SOLDIER: Equipment, Vehicles and Auras (Wizards' official Final Fantasy Commander deck, FIC)", checked: '2026-12-11', text: "1 Tifa, Martial Artist\n1 Cid, Freeflier Pilot\n1 Cloud's Limit Break\n1 Elena, Turk Recruit\n1 Heidegger, Shinra Executive\n1 Helitrooper\n1 SOLDIER Military Program\n1 Ultimate Magic: Holy\n1 Avalanche of Sector 7\n1 Cait Sith, Fortune Teller\n1 Summon: Kujata\n1 Ultimate Magic: Meteor\n1 Vincent, Vengeful Atoner\n1 Yuffie, Materia Hunter\n1 Bugenhagen, Wise Elder\n1 Lifestream's Blessing\n1 Professor Hojo\n1 Summoning Materia\n1 Aerith, Last Ancient\n1 Barret, Avalanche Leader\n1 Red XIII, Proud Warrior\n1 Sephiroth, Fallen Hero\n1 Conformer Shuriken\n1 Wrecking Ball Arm\n1 Austere Command\n1 Bastion Protector\n1 Bronze Guardian\n1 Clever Concealment\n1 Puresteel Paladin\n1 Unfinished Business\n1 Vanquish the Horde\n1 Chaos Warp\n1 Hellkite Tyrant\n1 Professional Face-Breaker\n1 Decimate\n1 Armory Automaton\n1 Champion's Helm\n1 Conqueror's Flail\n1 Darksteel Plate\n1 Inspiring Statuary\n1 Sword of the Animist\n1 Battlefield Forge\n1 Bonders' Enclave\n1 Brushland\n1 Canopy Vista\n1 Cinder Glade\n1 Clifftop Retreat\n1 Exotic Orchard\n1 Fire-Lit Thicket\n1 Fortified Village\n1 Furycalm Snarl\n1 Game Trail\n1 Mossfire Valley\n1 Rootbound Crag\n1 Rugged Prairie\n1 Scavenger Grounds\n1 Slayers' Stronghold\n1 Spire of Industry\n1 Sungrass Prairie\n1 Sunpetal Grove\n1 Sunscorched Divide\n1 Zack Fair\n1 Barret Wallace\n1 Dispatch\n1 Secret Rendezvous\n1 Furious Rise\n1 Vandalblast\n1 Cultivate\n1 Harmonize\n1 Nature's Lore\n1 Rampant Growth\n1 Behemoth Sledge\n1 Arcane Signet\n1 Colossus Hammer\n1 Explorer's Scope\n1 Hero's Blade\n1 Hero's Heirloom\n1 Lightning Greaves\n1 Mask of Memory\n1 Skullclamp\n1 Sol Ring\n1 Trailblazer's Boots\n1 Ash Barrens\n1 Evolving Wilds\n1 Jungle Shrine\n1 Path of Ancestry\n1 Radiant Grove\n1 Sacred Peaks\n1 Wooded Ridgeline\n1 Command Tower\n1 Mountain\n1 Mountain\n1 Mountain\n1 Forest\n1 Forest\n1 Forest\n1 Plains\n1 Plains\n1 Plains\n\n1 Cloud, Ex-SOLDIER" },
    { key: "fic_revival", name: "Final Fantasy Commander: Revival Trance (Commander precon)", colors: ["W", "B", "R"], desc: "Mardu Terra, Herald of Hope: recursion from the graveyard (Wizards' official Final Fantasy Commander deck, FIC)", checked: '2026-12-11', text: "1 Celes, Rune Knight\n1 Coin of Fate\n1 Cyan, Vengeful Samurai\n1 General Leo Cristophe\n1 Espers to Magicite\n1 The Falcon, Airship Restored\n1 Interceptor, Shadow's Hound\n1 Rejoin the Fight\n1 Shadow, Mysterious Assassin\n1 Siegfried, Famed Swordsman\n1 Gau, Feral Youth\n1 Gogo, Mysterious Mime\n1 Sabin, Master Monk\n1 Snort\n1 Strago and Relm\n1 Summon: Esper Valigarmanda\n1 Umaro, Raging Yeti\n1 Banon, the Returners' Leader\n1 Edgar, Master Machinist\n1 Kefka, Dancing Mad\n1 Locke, Treasure Hunter\n1 Mog, Moogle Warrior\n1 Setzer, Wandering Gambler\n1 The Warring Triad\n1 Sun Titan\n1 Tragic Arrogance\n1 Archfiend of Depravity\n1 Reanimate\n1 Rise of the Dark Realms\n1 Sepulchral Primordial\n1 Combustible Gearhulk\n1 Flayer of the Hatebound\n1 Ruin Grinder\n1 Bedevil\n1 Legions to Ashes\n1 Priest of Fell Rites\n1 Ruinous Ultimatum\n1 Key to the City\n1 Solemn Simulacrum\n1 Battlefield Forge\n1 Clifftop Retreat\n1 Desolate Mire\n1 Dragonskull Summit\n1 Exotic Orchard\n1 Fetid Heath\n1 Foreboding Ruins\n1 Furycalm Snarl\n1 Graven Cairns\n1 High Market\n1 Isolated Chapel\n1 Rugged Prairie\n1 Shadowblood Ridge\n1 Shineshadow Snarl\n1 Smoldering Marsh\n1 Sulfurous Springs\n1 Sunscorched Divide\n1 Phoenix Down\n1 Laughing Mad\n1 Angel of the Ruins\n1 Palace Jailer\n1 Morbid Opportunist\n1 Night's Whisper\n1 Pitiless Plunderer\n1 Stitch Together\n1 Stitcher's Supplier\n1 Anger\n1 Big Score\n1 Crackling Doom\n1 Mortify\n1 Arcane Signet\n1 Commander's Sphere\n1 Meteor Golem\n1 Millikin\n1 Mind Stone\n1 Sol Ring\n1 Swiftfoot Boots\n1 Talisman of Conviction\n1 Talisman of Indulgence\n1 Wayfarer's Bauble\n1 Ash Barrens\n1 Demolition Field\n1 Evolving Wilds\n1 Geothermal Bog\n1 Nomad Outpost\n1 Path of Ancestry\n1 Rogue's Passage\n1 Sacred Peaks\n1 Sunlit Marsh\n1 Command Tower\n2 Plains\n1 Plains\n1 Plains\n1 Swamp\n1 Swamp\n1 Swamp\n1 Mountain\n1 Mountain\n1 Mountain\n\n1 Terra, Herald of Hope" },
    { key: "fic_scions", name: "Final Fantasy Commander: Scions & Spellcraft (Commander precon)", colors: ["W", "U", "B"], desc: "Esper Y'shtola, Night's Blessed: noncreature spells and life loss (Wizards' official Final Fantasy Commander deck, FIC)", checked: '2026-12-11', text: "1 G'raha Tia, Scion Reborn\n1 Alisaie Leveilleur\n1 Champions from Beyond\n1 Dancer's Chakrams\n1 Summon: Good King Mog XII\n1 Tataru Taru\n1 Thancred Waters\n1 Alphinaud Leveilleur\n1 Blue Mage's Cane\n1 Hermes, Overseer of Elpis\n1 Hraesvelgr of the First Brood\n1 Observed Stasis\n1 Eye of Nidhogg\n1 Fandaniel, Telophoroi Ascian\n1 Astrologian's Planisphere\n1 Reaper's Scythe\n1 Transpose\n1 Ardbert, Warrior of Darkness\n1 Emet-Selch of the Third Seat\n1 Estinien Varlineau\n1 Hildibrand Manderville // Gentleman's Rise\n1 Krile Baldesion\n1 Lyse Hext\n1 Papalymo Totolymo\n1 Urianger Augurelt\n1 Archaeomancer's Map\n1 Authority of the Consuls\n1 Cleansing Nova\n1 Final Judgment\n1 Archmage Emeritus\n1 Dig Through Time\n1 Rite of Replication\n1 Sublime Epiphany\n1 Torrential Gearhulk\n1 Crux of Fate\n1 Lethal Scheme\n1 Murderous Rider // Swift End\n1 Baleful Strix\n1 Vindicate\n1 Void Rend\n1 Coveted Jewel\n1 Tome of Legends\n1 Choked Estuary\n1 Darkwater Catacombs\n1 Desolate Mire\n1 Drowned Catacomb\n1 Exotic Orchard\n1 Fetid Heath\n1 Glacial Fortress\n1 Isolated Chapel\n1 Port Town\n1 Prairie Stream\n1 Scavenger Grounds\n1 Shineshadow Snarl\n1 Skycloud Expanse\n1 Sunken Hollow\n1 Sunken Ruins\n1 Underground River\n1 White Auracite\n1 Sage's Nouliths\n1 Circle of Power\n1 Cut a Deal\n1 Lingering Souls\n1 Swords to Plowshares\n1 Hypnotic Sprite // Mesmeric Glare\n1 Into the Story\n1 Propaganda\n1 Bastion of Remembrance\n1 Exsanguinate\n1 Snuff Out\n1 Syphon Mind\n1 Arcane Signet\n1 Relic of Legends\n1 Sol Ring\n1 Talisman of Dominance\n1 Talisman of Hierarchy\n1 Talisman of Progress\n1 Thought Vessel\n1 Arcane Sanctum\n1 Ash Barrens\n1 Command Tower\n1 Contaminated Aquifer\n1 Demolition Field\n1 Evolving Wilds\n1 Idyllic Beachfront\n1 Path of Ancestry\n1 Sunlit Marsh\n1 Temple of the False God\n1 Island\n1 Island\n1 Island\n2 Swamp\n1 Swamp\n1 Swamp\n2 Plains\n1 Plains\n1 Plains\n\n1 Y'shtola, Night's Blessed" },
    { key: "eoc_counter", name: "Edge of Eternities Commander: Counter Intelligence (Commander precon)", colors: ["W", "U", "R"], desc: "Jeskai Inspirit, Flagship Vessel: charge counters, proliferate and artifacts (Wizards' official Edge of Eternities Commander deck, EOC)", checked: '2026-12-12', text: "1 Kilo, Apogee Mind\n1 Patrolling Peacemaker\n1 Insight Engine\n1 Uthros Research Craft\n1 Depthshaker Titan\n1 Long-Range Sensor\n1 Moxite Refinery\n1 Solar Array\n1 Surge Conductor\n1 Glittering Massif\n1 Radiant Summit\n1 Swan Song\n1 Chaos Warp\n1 Cloud Key\n1 Gavel of the Righteous\n1 Battlefield Forge\n1 Angel of the Ruins\n1 Fumigate\n1 Organic Extinction\n1 Resourceful Defense\n1 Chrome Host Seedshark\n1 Cyberdrive Awakener\n1 Deepglow Skate\n1 Emry, Lurker of the Loch\n1 Kappa Cannoneer\n1 Phyrexian Metamorph\n1 Pull from Tomorrow\n1 Ripples of Potential\n1 Tekuthal, Inquiry Dominus\n1 Thought Monitor\n1 Universal Surveillance\n1 Chain Reaction\n1 Alibou, Ancient Witness\n1 Jhoira, Weatherlight Captain\n1 Wake the Past\n1 Astral Cornucopia\n1 Crystalline Crawler\n1 Darksteel Reactor\n1 Empowered Autogenerator\n1 Hangarback Walker\n1 Lux Artillery\n1 Lux Cannon\n1 Steel Overseer\n1 Threefold Thunderhulk\n1 Titan Forge\n1 Adarkar Wastes\n1 Cascade Bluffs\n1 Clifftop Retreat\n1 Exotic Orchard\n1 Glacial Fortress\n1 Irrigated Farmland\n1 Karn's Bastion\n1 The Mycosynth Gardens\n1 Rugged Prairie\n1 Shivan Reef\n1 Skycloud Expanse\n1 Spire of Industry\n1 Sulfur Falls\n1 Temple of Enlightenment\n1 Temple of Epiphany\n1 Temple of Triumph\n1 Swords to Plowshares\n1 Tezzeret's Gambit\n1 Thirst for Knowledge\n1 Arcane Signet\n1 Pentad Prism\n1 Sol Ring\n1 Command Tower\n1 Dispatch\n1 Etherium Sculptor\n1 Experimental Augury\n1 Thrummingbird\n1 Enthusiastic Mechanaut\n1 Coretapper\n1 Etched Oracle\n1 Everflowing Chalice\n1 Golem Foundry\n1 Mindless Automaton\n1 Soul-Guide Lantern\n1 Ancient Den\n1 Buried Ruin\n1 Evolving Wilds\n1 Great Furnace\n1 Lonely Sandbar\n1 Mystic Monastery\n1 Razortide Bridge\n1 Rustvale Bridge\n1 Seat of the Synod\n1 Secluded Steppe\n1 Silverbluff Bridge\n2 Plains\n1 Plains\n2 Island\n1 Island\n2 Mountain\n1 Mountain\n\n1 Inspirit, Flagship Vessel" },
    { key: "eoc_world", name: "Edge of Eternities Commander: World Shaper (Commander precon)", colors: ["B", "R", "G"], desc: "Jund Hearthhull, the Worldseed: sacrificing lands and recursion (Wizards' official Edge of Eternities Commander deck, EOC)", checked: '2026-12-12', text: "1 Szarel, Genesis Shepherd\n1 Eumidian Wastewaker\n1 Evendo Brushrazer\n1 Planetary Annihilation\n1 Baloth Prime\n1 Exploration Broodship\n1 Horizon Explorer\n1 Scouring Swarm\n1 Eumidian Hatchery\n1 Festering Thicket\n1 Vernal Fen\n1 Fabled Passage\n1 Braids, Arisen Nightmare\n1 God-Eternal Bontu\n1 Blasphemous Act\n1 Hammer of Purphoros\n1 Moraug, Fury of Akoum\n1 Augur of Autumn\n1 Centaur Vinecrasher\n1 Formless Genesis\n1 Loamcrafter Faun\n1 Multani, Yavimaya's Avatar\n1 Oracle of Mul Daya\n1 Pest Infestation\n1 Rampaging Baloths\n1 Splendid Reclamation\n1 Tireless Tracker\n1 Titania, Protector of Argoth\n1 World Breaker\n1 Escape to the Wilds\n1 Gaze of Granite\n1 The Gitrog Monster\n1 Korvold, Fae-Cursed King\n1 Mazirek, Kraul Death Priest\n1 Omnath, Locus of Rage\n1 Soul of Windgrace\n1 Windgrace's Judgment\n1 Worldsoul's Rage\n1 Canyon Slough\n1 Cinder Glade\n1 Karplusan Forest\n1 Llanowar Wastes\n1 Sheltered Thicket\n1 Smoldering Marsh\n1 Sulfurous Springs\n1 Twilight Mire\n1 Viridescent Bog\n1 Farseek\n1 Springbloom Druid\n1 Binding the Old Gods\n1 Arcane Signet\n1 Sol Ring\n1 Command Tower\n1 Mountain Valley\n1 Terramorphic Expanse\n1 Infernal Grasp\n1 Night's Whisper\n1 Sprouting Goblin\n1 Aftermath Analyst\n1 Beast Within\n1 Cultivate\n1 Groundskeeper\n1 Harrow\n1 Nature's Lore\n1 Roiling Regrowth\n1 Satyr Wayfinder\n1 Skyshroud Claim\n1 Tear Asunder\n1 Juri, Master of the Revue\n1 Mayhem Devil\n1 Putrefy\n1 Rakdos Charm\n1 Uurg, Spawn of Turg\n1 Bojuka Bog\n1 Cabaretti Courtyard\n1 Dakmor Salvage\n1 Escape Tunnel\n1 Evolving Wilds\n1 Maestros Theater\n1 Myriad Landscape\n1 Riveteers Overlook\n1 Rocky Tar Pit\n1 Wastes\n3 Swamp\n2 Swamp\n2 Mountain\n1 Mountain\n4 Forest\n4 Forest\n\n1 Hearthhull, the Worldseed" },
    { key: "ecc_blight", name: "Lorwyn Eclipsed Commander: Blight Curse (Commander precon)", colors: ["B", "R", "G"], desc: "Jund Auntie Ool, Cursewretch: -1/-1 counters and blight (Wizards' official Lorwyn Eclipsed Commander deck, ECC)", checked: '2026-12-12', text: "1 The Reaper, King No More\n1 Wickersmith's Tools\n1 Sinister Gnarlbark\n1 Eventide's Shadow\n1 Aberrant Return\n1 Dread Tiller\n1 Grave Venerations\n1 Oft-Nabbed Goat\n1 Village Pillagers\n1 Puca's Covenant\n1 Ferrafor, Young Yew\n1 Tree of Perdition\n1 Vernal Fen\n1 Festering Thicket\n1 Necroskitter\n1 Ignoble Hierarch\n1 Nesting Grounds\n1 Massacre Girl, Known Killer\n1 Grave Titan\n1 Vraska, Betrayal's Sting\n1 The Scorpion God\n1 Liliana, Death Wielder\n1 Chimil, the Inner Sun\n1 Carnifex Demon\n1 Puppeteer Clique\n1 Dusk Urchins\n1 Black Sun's Zenith\n1 Painful Truths\n1 Persist\n1 Midnight Banshee\n1 Chain Reaction\n1 Archfiend of Ifnir\n1 Channeler Initiate\n1 Hapatra, Vizier of Poisons\n1 Glissa Sunslayer\n1 Everlasting Torment\n1 Assassin's Trophy\n1 Grim Poppet\n1 Canyon Slough\n1 Sheltered Thicket\n1 Exotic Orchard\n1 Smoldering Marsh\n1 Cinder Glade\n1 Dragonskull Summit\n1 Rootbound Crag\n1 Woodland Cemetery\n1 Lasting Tarfire\n1 Burning Curiosity\n1 Hoarder's Greed\n1 Blowfly Infestation\n1 Fire Covenant\n1 Sol Ring\n1 Arcane Signet\n1 Command Tower\n1 Cathartic Reunion\n1 Skinrender\n1 Soul Snuffers\n1 Incremental Blight\n1 Infernal Grasp\n1 Evolution Sage\n1 Devoted Druid\n1 Flourishing Defenses\n1 Harmonize\n1 Putrefy\n1 Binding the Old Gods\n1 Kulrath Knight\n1 Contagion Clasp\n1 Savage Lands\n1 Ifnir Deadlands\n1 Night's Whisper\n1 Wickerbough Elder\n1 Terminate\n1 Commander's Sphere\n1 Cathartic Pyre\n1 Evolving Wilds\n1 Terramorphic Expanse\n1 Path of Ancestry\n1 Riveteers Overlook\n1 Rakdos Carnarium\n1 Gruul Turf\n1 Golgari Rot Farm\n8 Swamp\n4 Mountain\n6 Forest\n\n1 Auntie Ool, Cursewretch" },
    { key: "ecc_dance", name: "Lorwyn Eclipsed Commander: Dance of the Elements (Commander precon)", colors: ["W", "U", "B", "R", "G"], desc: "Five-color Ashling, the Limitless: Elementals, evoke and vivid (Wizards' official Lorwyn Eclipsed Commander deck, ECC)", checked: '2026-12-12', text: "1 Mass of Mysteries\n1 Elemental Spectacle\n1 Springleaf Parade\n1 Jubilation\n1 Impulsivity\n1 Lamentation\n1 Belonging\n1 Subterfuge\n1 Rain-Slicked Copse\n1 Sodden Verdure\n1 Abundant Countryside\n1 Endurance\n1 Fury\n1 Haunting Voyage\n1 Avenger of Zendikar\n1 Cavalier of Thorns\n1 Greenwarden of Murasa\n1 Selvala, Heart of the Wilds\n1 Titan of Industry\n1 Muldrotha, the Gravetide\n1 Omnath, Locus of Rage\n1 Yarok, the Desecrated\n1 Omnath, Locus of the Roil\n1 Timeless Lotus\n1 Shatter the Sky\n1 Hoofprints of the Stag\n1 Slithermuse\n1 Descendants' Fury\n1 Blasphemous Act\n1 Cream of the Crop\n1 Kindred Summons\n1 Bane of Progress\n1 Realmwalker\n1 Return of the Wildspeaker\n1 Faeburrow Elder\n1 Vernal Sovereign\n1 Horde of Notions\n1 Maelstrom Wanderer\n1 Jegantha, the Wellspring\n1 Chromatic Lantern\n1 Primal Beyond\n1 Raging Ravine\n1 Exotic Orchard\n1 Flamekin Village\n1 Path to Exile\n1 Mulldrifter\n1 Reality Shift\n1 Shriekmaw\n1 Shimmercreep\n1 Flamebraider\n1 Crib Swap\n1 Secluded Courtyard\n1 Sol Ring\n1 Command Tower\n1 Arcane Signet\n1 Distant Melody\n1 Incandescent Soulstoke\n1 Eclipsed Flamekin\n1 Foundation Breaker\n1 Garruk's Uprising\n1 Risen Reef\n1 Fellwar Stone\n1 Unclaimed Territory\n1 Ancient Ziggurat\n1 Frontier Bivouac\n1 Sandsteppe Citadel\n1 Savage Lands\n1 Opulent Palace\n1 Seaside Citadel\n1 Jungle Shrine\n1 Smokebraider\n1 Ingot Chewer\n1 Fertile Ground\n1 Abundant Growth\n1 Kodama's Reach\n1 Cultivate\n1 Path of Ancestry\n1 Thriving Grove\n1 Thriving Heath\n1 Thriving Isle\n1 Opal Palace\n1 Thriving Bluff\n1 Thriving Moor\n2 Plains\n2 Island\n2 Swamp\n2 Mountain\n8 Forest\n\n1 Ashling, the Limitless" },
    { key: "onc_corrupting", name: "Phyrexia: All Will Be One Commander: Corrupting Influence (Commander precon)", colors: ["W", "B", "G"], desc: "Abzan Ixhel, Scion of Atraxa: toxic and poison counters, proliferate and stealing from poisoned opponents. (Wizards' official Phyrexia: All Will Be One Commander deck, ONC)", checked: '2026-12-24', text: "1 Bilious Skulldweller\n1 Blight Mamba\n1 Blightbelly Rat\n1 Cankerbloom\n1 Contaminant Grafter\n1 Evolution Sage\n1 Glissa's Retriever\n1 Grateful Apparition\n1 Ichor Rats\n1 Ichorclaw Myr\n1 Mycosynth Fiend\n1 Myr Convert\n1 Norn's Choirmaster\n1 Pestilent Syphoner\n1 Phyrexian Swarmlord\n1 Plague Myr\n1 Plague Stinger\n1 Scavenging Ooze\n1 Venomous Brutalizer\n1 Viridian Corrupter\n1 Vishgraz, the Doomhive\n1 Windborn Muse\n1 Caress of Phyrexia\n1 Culling Ritual\n1 Cultivate\n1 Expand the Sphere\n1 Feed the Infection\n1 Fumigate\n1 Geth's Summons\n1 Infectious Inquiry\n1 Merciless Eviction\n1 Night's Whisper\n1 Noxious Assault\n1 Painful Truths\n1 Phyresis Outbreak\n1 Phyrexian Rebirth\n1 Unnatural Restoration\n1 Vat Emergence\n1 Wurmquake\n1 Beast Within\n1 Carrion Call\n1 Mortify\n1 Noxious Revival\n1 Putrefy\n1 Swords to Plowshares\n1 Vraska's Fall\n1 Ghostly Prison\n1 Moldervine Reclamation\n1 Norn's Decree\n1 Arcane Signet\n1 Chromatic Lantern\n1 Commander's Sphere\n1 Contagion Clasp\n1 Fellwar Stone\n1 Glistening Sphere\n1 Golgari Signet\n1 Grafted Exoskeleton\n1 Norn's Annex\n1 Phyrexian Atlas\n1 Sol Ring\n1 Trailblazer's Boots\n1 Bojuka Bog\n1 Canopy Vista\n1 Command Tower\n1 Exotic Orchard\n1 Fortified Village\n1 Karn's Bastion\n1 Krosan Verge\n1 Myriad Landscape\n1 Necroblossom Snarl\n1 Path of Ancestry\n1 Sandsteppe Citadel\n1 Shineshadow Snarl\n1 Sungrass Prairie\n1 Tainted Field\n1 Tainted Wood\n1 Temple of Malady\n1 Temple of Plenty\n1 Temple of Silence\n6 Plains\n6 Swamp\n8 Forest\n\n1 Ixhel, Scion of Atraxa" },
    { key: "onc_rebellion", name: "Phyrexia: All Will Be One Commander: Rebellion Rising (Commander precon)", colors: ["R", "W"], desc: "Boros Neyali, Suns' Vanguard: tokens, Equipment and extra combats. (Wizards' official Phyrexia: All Will Be One Commander deck, ONC)", checked: '2026-12-24', text: "1 Elspeth Tirel\n1 Adriana, Captain of the Guard\n1 Dragonmaster Outcast\n1 Emeria Angel\n1 Goldnight Commander\n1 Harmonious Archon\n1 Jor Kadeen, the Prevailer\n1 Legion Warboss\n1 Loyal Apprentice\n1 Mentor of the Meek\n1 Myr Battlesphere\n1 Otharri, Suns' Glory\n1 Phantom General\n1 Prava of the Steel Legion\n1 Siege-Gang Commander\n1 Silverwing Squadron\n1 Solemn Simulacrum\n1 Boros Charm\n1 Call the Coppercoats\n1 Clever Concealment\n1 Flawless Maneuver\n1 Generous Gift\n1 Midnight Haunting\n1 Path to Exile\n1 White Sun's Zenith\n1 Battle Screech\n1 Chain Reaction\n1 Collective Effort\n1 Cut a Deal\n1 Finale of Glory\n1 Goldwardens' Gambit\n1 Hate Mirage\n1 Heroic Reinforcements\n1 Hordeling Outburst\n1 Hour of Reckoning\n1 Increasing Devotion\n1 Martial Coup\n1 Rip Apart\n1 Assemble the Legion\n1 Court of Grace\n1 Felidar Retreat\n1 Intangible Virtue\n1 Roar of Resistance\n1 Arcane Signet\n1 Boros Signet\n1 Commander's Sphere\n1 Fellwar Stone\n1 Glimmer Lens\n1 Hexplate Wallbreaker\n1 Idol of Oblivion\n1 Kemba's Banner\n1 Loxodon Warhammer\n1 Mace of the Valiant\n1 Mask of Memory\n1 Maul of the Skyclaves\n1 Mind Stone\n1 Sol Ring\n1 Soul-Guide Lantern\n1 Staff of the Storyteller\n1 Talisman of Conviction\n1 Vulshok Factory\n1 Boros Garrison\n1 Buried Ruin\n1 Castle Ardenvale\n1 Castle Embereth\n1 Command Tower\n1 Exotic Orchard\n1 Forgotten Cave\n1 Furycalm Snarl\n1 Kher Keep\n1 Myriad Landscape\n1 Path of Ancestry\n1 Secluded Steppe\n1 Slayers' Stronghold\n1 Temple of Triumph\n1 Temple of the False God\n1 Windbrisk Heights\n11 Plains\n11 Mountain\n\n1 Neyali, Suns' Vanguard" },
    { key: "afc_aura", name: "Forgotten Realms Commander: Aura of Courage (Commander precon)", colors: ["W", "G"], desc: "Selesnya Galea, Kindler of Hope: Auras, Equipment and casting them from the top of your library. (Wizards' official Adventures in the Forgotten Realms Commander deck)", checked: '2026-12-27', text: "1 Angel of Finality\n1 Puresteel Paladin\n1 Realm-Cloaked Giant // Cast Off\n1 Sram, Senior Edificer\n1 Prognostic Sphinx\n1 Cold-Eyed Selkie\n1 Fleecemane Lion\n1 Knight of Autumn\n1 Riverwise Augur\n1 Acidic Slime\n1 Paradise Druid\n1 Winds of Rath\n1 Serum Visions\n1 Nature's Lore\n1 Heroic Intervention\n1 Valorous Stance\n1 Brainstorm\n1 Bant Charm\n1 Argentum Armor\n1 Basilisk Collar\n1 Masterwork of Ingenuity\n1 Moonsilver Spear\n1 Sword of the Animist\n1 Behemoth Sledge\n1 Arcane Signet\n1 Colossus Hammer\n1 Explorer's Scope\n1 Sol Ring\n1 Swiftfoot Boots\n1 Viridian Longbow\n1 Imprisoned in the Moon\n1 Greater Good\n1 Verdant Embrace\n1 Angelic Gift\n1 Gryff's Boon\n1 Curse of Verbosity\n1 Eel Umbra\n1 Psychic Impetus\n1 Abundant Growth\n1 Fertile Ground\n1 Kenrith's Transformation\n1 Rancor\n1 Utopia Sprawl\n1 Wild Growth\n1 Shielding Plax\n1 Canopy Vista\n1 Exotic Orchard\n1 Fortified Village\n1 Lumbering Falls\n1 Port Town\n1 Prairie Stream\n1 Skycloud Expanse\n1 Sungrass Prairie\n1 Evolving Wilds\n1 Azorius Chancery\n1 Bant Panorama\n1 Command Tower\n1 Flood Plain\n1 Grasslands\n1 Halimar Depths\n1 Mishra's Factory\n1 Path of Ancestry\n1 Seaside Citadel\n1 Simic Growth Chamber\n1 Terramorphic Expanse\n1 Thriving Grove\n1 Thriving Heath\n1 Thriving Isle\n1 Vitu-Ghazi, the City-Tree\n4 Island\n8 Forest\n2 Plains\n1 Storvald, Frost Giant Jarl\n1 Fey Steed\n1 Holy Avenger\n1 Mantle of the Ancients\n1 Robe of Stars\n1 Valiant Endeavor\n1 Diviner's Portent\n1 Netherese Puzzle-Ward\n1 Winged Boots\n1 Belt of Giant Strength\n1 Song of Inspiration\n1 Catti-brie of Mithral Hall\n1 Ride the Avalanche\n1 Clay Golem\n1 Ebony Fly\n1 Sword of Hours\n\n1 Galea, Kindler of Hope" },
    { key: "afc_draconic", name: "Forgotten Realms Commander: Draconic Rage (Commander precon)", colors: ["R", "G"], desc: "Gruul Vrondiss, Rage of Ancients: dice rolls, Dragons and Barbarians. (Wizards' official Adventures in the Forgotten Realms Commander deck)", checked: '2026-12-27', text: "1 Bogardan Hellkite\n1 Demanding Dragon\n1 Dragonmaster Outcast\n1 Hoard-Smelter Dragon\n1 Opportunistic Dragon\n1 Scourge of Valkas\n1 Shivan Hellkite\n1 Skyline Despot\n1 Skyship Stalker\n1 Taurean Mauler\n1 Terror of Mount Velus\n1 Thunderbreak Regent\n1 Chameleon Colossus\n1 Atarka, World Render\n1 Anger\n1 Dragonlord's Servant\n1 Savage Ventmaw\n1 Dragonspeaker Shaman\n1 Chain Reaction\n1 Rishkar's Expertise\n1 Shamanic Revelation\n1 Rile\n1 Cultivate\n1 Explore\n1 Rampant Growth\n1 Magmaquake\n1 Spit Flame\n1 Decree of Savagery\n1 Kindred Summons\n1 Return of the Wildspeaker\n1 Beast Within\n1 Return to Nature\n1 Dragon's Hoard\n1 Arcane Signet\n1 Commander's Sphere\n1 Gruul Signet\n1 Heirloom Blade\n1 Sol Ring\n1 Gratuitous Violence\n1 Outpost Siege\n1 Warstorm Surge\n1 Colossal Majesty\n1 Garruk's Uprising\n1 Cinder Glade\n1 Crucible of the Spirit Dragon\n1 Exotic Orchard\n1 Game Trail\n1 Haven of the Spirit Dragon\n1 Mossfire Valley\n1 Mosswort Bridge\n1 Command Tower\n1 Desert\n1 Gruul Turf\n1 Path of Ancestry\n12 Mountain\n15 Forest\n1 Klauth, Unrivaled Ancient\n1 Berserker's Frenzy\n1 Chaos Dragon\n1 Maddening Hex\n1 Vengeful Ancestor\n1 Bag of Tricks\n1 Druid of Purification\n1 Indomitable Might\n1 Neverwinter Hydra\n1 Wild Endeavor\n1 Dragonborn Champion\n1 Klauth's Will\n1 Wulfgar of Icewind Dale\n1 Barbarian Class\n1 Earth-Cult Elemental\n1 Component Pouch\n1 Sword of Hours\n1 Underdark Rift\n\n1 Vrondiss, Rage of Ancients" },
    { key: "afc_dungeons", name: "Forgotten Realms Commander: Dungeons of Death (Commander precon)", colors: ["W", "U", "B"], desc: "Esper Sefris of the Hidden Ways: venturing into dungeons and reanimating from the graveyard. (Wizards' official Adventures in the Forgotten Realms Commander deck)", checked: '2026-12-27', text: "1 Cataclysmic Gearhulk\n1 Eternal Dragon\n1 Karmic Guide\n1 Sun Titan\n1 Sunblast Angel\n1 Champion of Wits\n1 Curator of Mysteries\n1 Phantasmal Image\n1 Doomed Necromancer\n1 Ashen Rider\n1 Baleful Strix\n1 Hostage Taker\n1 Solemn Simulacrum\n1 Ronom Unicorn\n1 Wall of Omens\n1 Merfolk Looter\n1 Mulldrifter\n1 Murder of Crows\n1 Plaguecrafter\n1 Reassembling Skeleton\n1 Shriekmaw\n1 Cloudblazer\n1 Necrotic Sliver\n1 Obsessive Stitcher\n1 Burnished Hart\n1 Meteor Golem\n1 Necromantic Selection\n1 Unburial Rites\n1 Victimize\n1 Utter End\n1 Swords to Plowshares\n1 Forbidden Alchemy\n1 Despark\n1 Vanish into Memory\n1 Arcane Signet\n1 Commander's Sphere\n1 Fellwar Stone\n1 Sol Ring\n1 Wayfarer's Bauble\n1 Lightning Greaves\n1 Propaganda\n1 Choked Estuary\n1 Darkwater Catacombs\n1 Exotic Orchard\n1 Geier Reach Sanitarium\n1 High Market\n1 Nimbus Maze\n1 Port Town\n1 Prairie Stream\n1 Sunken Hollow\n1 Evolving Wilds\n1 Arcane Sanctum\n1 Azorius Chancery\n1 Command Tower\n1 Dimir Aqueduct\n1 Esper Panorama\n1 Orzhov Basilica\n1 Terramorphic Expanse\n1 Thriving Heath\n1 Thriving Isle\n1 Thriving Moor\n7 Plains\n5 Island\n7 Swamp\n1 Nihiloor\n1 Immovable Rod\n1 Radiant Solar\n1 Revivify\n1 Thorough Investigation\n1 Arcane Endeavor\n1 Minn, Wily Illusionist\n1 Phantom Steed\n1 Rod of Absorption\n1 Grave Endeavor\n1 Wand of Orcus\n1 Extract Brain\n1 Midnight Pathlighter\n1 Minimus Containment\n1 Hama Pashar, Ruin Seeker\n1 Dungeon Map\n1 Bucknard's Everfull Purse\n1 Clay Golem\n1 Component Pouch\n\n1 Sefris of the Hidden Ways" },
    { key: "afc_portal", name: "Forgotten Realms Commander: Planar Portal (Commander precon)", colors: ["U", "B", "R"], desc: "Grixis Prosper, Tome-Bound: exile and cast cards, dice and the d20. (Wizards' official Adventures in the Forgotten Realms Commander deck)", checked: '2026-12-27', text: "1 Chittering Witch\n1 Fiend of the Shadows\n1 Gonti, Lord of Luxury\n1 Marionette Master\n1 Ogre Slumlord\n1 Piper of the Swarm\n1 Pontiff of Blight\n1 Dark-Dweller Oracle\n1 Dire Fleet Daredevil\n1 Dream Pillager\n1 Etali, Primal Storm\n1 Izzet Chemister\n1 Tectonic Giant\n1 Loyal Apprentice\n1 Consuming Vapors\n1 Hex\n1 Apex of Power\n1 Disrupt Decorum\n1 Ignite the Future\n1 Phthisis\n1 Light Up the Stage\n1 Throes of Chaos\n1 Vandalblast\n1 Chaos Warp\n1 Commune with Lava\n1 Bedevil\n1 Bituminous Blast\n1 Rakdos Charm\n1 Terminate\n1 Chaos Wand\n1 Arcane Signet\n1 Commander's Sphere\n1 Fellwar Stone\n1 Mind Stone\n1 Orazca Relic\n1 Rakdos Signet\n1 Sol Ring\n1 Talisman of Indulgence\n1 Unstable Obelisk\n1 Dead Man's Chest\n1 Theater of Horrors\n1 Shiny Impetus\n1 Exotic Orchard\n1 Foreboding Ruins\n1 Shadowblood Ridge\n1 Smoldering Marsh\n1 Spinerock Knoll\n1 Bojuka Bog\n1 Command Tower\n1 Mortuary Mire\n1 Rakdos Carnarium\n1 Tainted Peak\n1 Zhalfirin Void\n14 Swamp\n13 Mountain\n1 Karazikar, the Eye Tyrant\n1 Bag of Devouring\n1 Danse Macabre\n1 Death Tyrant\n1 Grim Hireling\n1 Hellish Rebuke\n1 Lorcan, Warlock Collector\n1 Fiendlash\n1 Reckless Endeavor\n1 Share the Spoils\n1 Wild-Magic Sorcerer\n1 Fevered Suspicion\n1 Hurl Through Hell\n1 Warlock Class\n1 Chaos Channeler\n1 You Find Some Prisoners\n1 Bucknard's Everfull Purse\n1 Ebony Fly\n1 Underdark Rift\n\n1 Prosper, Tome-Bound" },
    { key: "mic_coven", name: "Midnight Hunt Commander: Coven Counters (Commander precon)", colors: ["W","G"], desc: "Leinore, Autumn Sovereign: Humans, +1/+1 counters and coven (three different powers). (Wizards' official Innistrad: Midnight Hunt Commander deck)", checked: '2026-12-27', text: "1 Angel of Glory's Rise\n1 Bastion Protector\n1 Custodi Soulbinders\n1 Dearly Departed\n1 Herald of War\n1 Knight of the White Orchid\n1 Mikaeus, the Lunarch\n1 Odric, Master Tactician\n1 Riders of Gavony\n1 Victory's Envoy\n1 Champion of Lambholt\n1 Gyre Sage\n1 Kessig Cagebreakers\n1 Somberwald Sage\n1 Verdurous Gearhulk\n1 Wild Beastmaster\n1 Heron's Grace Champion\n1 Sigarda, Heron's Grace\n1 Abzan Falconer\n1 Ainok Bond-Kin\n1 Elite Scaleguard\n1 Orzhov Advokist\n1 Avacyn's Pilgrim\n1 Eternal Witness\n1 Yavimaya Elder\n1 Enduring Scalelord\n1 Juniper Order Ranger\n1 Trostani's Summoner\n1 Cleansing Nova\n1 Hour of Reckoning\n1 Shamanic Revelation\n1 Bestial Menace\n1 Biogenic Upgrade\n1 Growth Spasm\n1 Unbreakable Formation\n1 Return to Dust\n1 Swords to Plowshares\n1 Beast Within\n1 Inspiring Call\n1 Lifecrafter's Bestiary\n1 Arcane Signet\n1 Sol Ring\n1 Swiftfoot Boots\n1 Talisman of Unity\n1 Citadel Siege\n1 Death's Presence\n1 Canopy Vista\n1 Exotic Orchard\n1 Fortified Village\n1 Sungrass Prairie\n1 Temple of Plenty\n1 Blighted Woodland\n1 Command Tower\n1 Krosan Verge\n1 Myriad Landscape\n1 Path of Ancestry\n1 Rogue's Passage\n1 Selesnya Sanctuary\n1 Temple of the False God\n12 Forest\n12 Plains\n1 Kyler, Sigardian Emissary\n1 Celestial Judgment\n1 Curse of Conformity\n1 Moorland Rescuer\n1 Sigarda's Vanguard\n1 Stalwart Pathlighter\n1 Wall of Mourning\n1 Celebrate the Harvest\n1 Curse of Clinging Webs\n1 Heronblade Elite\n1 Kurbis, Harvest Celebrant\n1 Ruinous Intrusion\n1 Sigardian Zealot\n1 Somberwald Beastmaster\n1 Dawnhart Wardens\n1 Moonsilver Key\n\n1 Leinore, Autumn Sovereign" },
    { key: "mic_undead", name: "Midnight Hunt Commander: Undead Unleashed (Commander precon)", colors: ["U","B"], desc: "Wilhelt, the Rotcleaver: Zombies, decayed tokens and mill. (Wizards' official Innistrad: Midnight Hunt Commander deck)", checked: '2026-12-27', text: "1 Liliana, Death's Majesty\n1 Forgotten Creation\n1 Havengul Runebinder\n1 Stitcher Geralf\n1 Undead Alchemist\n1 Butcher of Malakir\n1 Cemetery Reaper\n1 Death Baron\n1 Diregraf Colossus\n1 Eater of Hope\n1 Gravespawn Sovereign\n1 Midnight Reaper\n1 Overseer of the Damned\n1 Gisa and Geralf\n1 Eternal Skylord\n1 Corpse Augur\n1 Fleshbag Marauder\n1 Liliana's Devotee\n1 Lord of the Accursed\n1 Spark Reaper\n1 Undead Augur\n1 Diregraf Captain\n1 Gleaming Overseer\n1 Ruthless Deathfang\n1 Hour of Eternity\n1 Army of the Damned\n1 Dark Salvation\n1 Dread Summons\n1 Zombie Apocalypse\n1 Distant Melody\n1 Feed the Swarm\n1 Syphon Flesh\n1 Aetherspouts\n1 Go for the Throat\n1 Arcane Signet\n1 Charcoal Diamond\n1 Commander's Sphere\n1 Sky Diamond\n1 Sol Ring\n1 Talisman of Dominance\n1 Rooftop Storm\n1 Dreadhorde Invasion\n1 Endless Ranks of the Dead\n1 Liliana's Mastery\n1 Open the Graves\n1 Choked Estuary\n1 Darkwater Catacombs\n1 Exotic Orchard\n1 Sunken Hollow\n1 Temple of Deceit\n1 Bojuka Bog\n1 Command Tower\n1 Dimir Aqueduct\n1 Mortuary Mire\n1 Myriad Landscape\n1 Path of Ancestry\n1 Tainted Isle\n1 Unclaimed Territory\n12 Island\n15 Swamp\n1 Eloise, Nephalia Sleuth\n1 Cleaver Skaab\n1 Curse of Unbinding\n1 Drown in Dreams\n1 Empty the Laboratory\n1 Hordewing Skaab\n1 Shadow Kin\n1 Crowded Crypt\n1 Curse of the Restless Dead\n1 Ghouls' Night Out\n1 Gorex, the Tombshell\n1 Prowling Geistcatcher\n1 Ravenous Rotbelly\n1 Tomb Tyrant\n\n1 Wilhelt, the Rotcleaver" },
    { key: "voc_spirit", name: "Crimson Vow Commander: Spirit Squadron (Commander precon)", colors: ["W","U"], desc: "Millicent, Restless Revenant: flying Spirits, tapping down attackers and making more Spirit tokens. (Wizards' official Innistrad: Crimson Vow Commander deck)", checked: '2026-12-26', text: "1 Dovin, Grand Arbiter\n1 Donal, Herald of Wings\n1 Rhoda, Geist Avenger\n1 Timin, Youthful Geist\n1 Drogskol Reinforcements\n1 Priest of the Blessed Graf\n1 Ethereal Investigator\n1 Spectral Arcanist\n1 Angel of Flight Alabaster\n1 Boreas Charger\n1 Bygone Bishop\n1 Custodi Soulbinders\n1 Hallowed Spiritkeeper\n1 Hanged Executioner\n1 Karmic Guide\n1 Knight of the White Orchid\n1 Mentor of the Meek\n1 Mirror Entity\n1 Oyobi, Who Split the Heavens\n1 Remorseful Cleric\n1 Twilight Drover\n1 Windborn Muse\n1 Ghostly Pilferer\n1 Kami of the Crescent Moon\n1 Rattlechains\n1 Shacklegeist\n1 Supreme Phantom\n1 Geist of Saint Traft\n1 Custodi Squire\n1 Spectral Shepherd\n1 Nebelgast Herald\n1 Sire of the Storm\n1 Spectral Sailor\n1 Drogskol Captain\n1 Storm of Souls\n1 Haunting Imitation\n1 Fell the Mighty\n1 Kirtar's Wrath\n1 Flood of Tears\n1 Distant Melody\n1 Sudden Salvation\n1 Occult Epiphany\n1 Disorder in the Court\n1 Benevolent Offering\n1 Crush Contraband\n1 Swords to Plowshares\n1 Arcane Denial\n1 Midnight Clock\n1 Arcane Signet\n1 Azorius Locket\n1 Azorius Signet\n1 Commander's Sphere\n1 Marble Diamond\n1 Sky Diamond\n1 Sol Ring\n1 Haunted Library\n1 Breath of the Sleepless\n1 Promise of Bunrei\n1 Imprisoned in the Moon\n1 Verity Circle\n1 Darksteel Mutation\n1 Field of Souls\n1 Ghostly Prison\n1 Reconnaissance Mission\n1 Exotic Orchard\n1 Moorland Haunt\n1 Port Town\n1 Prairie Stream\n1 Skycloud Expanse\n1 Temple of Enlightenment\n1 Azorius Chancery\n1 Command Tower\n1 Myriad Landscape\n1 Path of Ancestry\n1 Temple of the False God\n1 Unclaimed Territory\n12 Plains\n11 Island\n\n1 Millicent, Restless Revenant" },
    { key: "voc_vampire", name: "Crimson Vow Commander: Vampiric Bloodline (Commander precon)", colors: ["B","R"], desc: "Strefan, Maurer Progenitor: Vampires, Blood tokens and madness. (Wizards' official Innistrad: Crimson Vow Commander deck)", checked: '2026-12-26', text: "1 Timothar, Baron of Bats\n1 Crossway Troublemakers\n1 Kamber, the Plunderer\n1 Shadowgrange Archfiend\n1 Laurine, the Diversion\n1 Markov Enforcer\n1 Midnight Arsonist\n1 Scion of Opulence\n1 Anowon, the Ruin Sage\n1 Bloodlord of Vaasgoth\n1 Bloodtracker\n1 Butcher of Malakir\n1 Champion of Dusk\n1 Cordial Vampire\n1 Dark Impostor\n1 Malakir Bloodwitch\n1 Necropolis Regent\n1 Nirkana Revenant\n1 Patron of the Vein\n1 Sanctum Seeker\n1 Stromkirk Condemned\n1 Anje's Ravager\n1 Bloodsworn Steward\n1 Crimson Honor Guard\n1 Falkenrath Gorger\n1 Stromkirk Occultist\n1 Vampiric Dragon\n1 Bloodtithe Harvester\n1 Blood Artist\n1 Bloodline Necromancer\n1 Falkenrath Noble\n1 Indulgent Aristocrat\n1 Vampire Nighthawk\n1 Rakish Heir\n1 Stromkirk Captain\n1 Olivia's Wrath\n1 Predators' Hour\n1 Imposing Grandeur\n1 Sinister Waltz\n1 Damnable Pact\n1 Avacyn's Judgment\n1 Blasphemous Act\n1 Mob Rule\n1 Ancient Craving\n1 Feed the Swarm\n1 Night's Whisper\n1 Vandalblast\n1 Urge to Feed\n1 Rakdos Charm\n1 Glass-Cast Heart\n1 Arcane Signet\n1 Charcoal Diamond\n1 Commander's Sphere\n1 Fire Diamond\n1 Rakdos Signet\n1 Sol Ring\n1 Swiftfoot Boots\n1 Unstable Obelisk\n1 Arterial Alchemy\n1 Underworld Connections\n1 Molten Echoes\n1 Stensia Masquerade\n1 Exotic Orchard\n1 Foreboding Ruins\n1 Shadowblood Ridge\n1 Smoldering Marsh\n1 Temple of Malice\n1 Command Tower\n1 Myriad Landscape\n1 Path of Ancestry\n1 Rakdos Carnarium\n1 Tainted Peak\n1 Temple of the False God\n1 Unclaimed Territory\n14 Swamp\n11 Mountain\n\n1 Strefan, Maurer Progenitor" },
    { key: "who_blast", name: "Doctor Who Commander: Blast from the Past (Commander precon)", colors: ["W","U","G"], desc: "Historic Doctors from the Fourth to the Eighth, with the Time Lords and their companions: cast historic spells from the top of your library. (Wizards' official Doctor Who Commander deck)", checked: '2026-12-26', text: "1 Romana II\n1 Jo Grant\n1 Tegan Jovanka\n1 Barbara Wright\n1 Ian Chesterton\n1 Peri Brown\n1 Crisis of Conscience\n1 The Caves of Androzani\n1 The War Games\n1 Trial of a Time Lord\n1 The Night of the Doctor\n1 Traverse Eternity\n1 K-9, Mark I\n1 Adric, Mathematical Genius\n1 Nyssa of Traken\n1 Reverse the Polarity\n1 Five Hundred Year Diary\n1 An Unearthly Child\n1 Leela, Sevateem Warrior\n1 Ace, Fearless Rebel\n1 Susan Foreman\n1 The Five Doctors\n1 Jamie McCrimmon\n1 The Sea Devils\n1 City of Death\n1 Gallifrey Stands\n1 Alistair, the Brigadier\n1 The First Doctor\n1 The Second Doctor\n1 The Third Doctor\n1 The Fifth Doctor\n1 The Sixth Doctor\n1 The Seventh Doctor\n1 The Eighth Doctor\n1 Vrestin, Menoptra Leader\n1 Sergeant John Benton\n1 The Curse of Fenric\n1 Duggan, Private Detective\n1 Bessie, the Doctor's Roadster\n1 Ace's Baseball Bat\n1 Gallifrey Council Chamber\n1 Day of Destiny\n1 Heroic Intervention\n1 Time Wipe\n1 Heroes' Podium\n1 Trenzalore Clocktower\n1 Twice Upon a Time // Unlikely Meeting\n1 Port Town\n1 Exotic Orchard\n1 Temple of Enlightenment\n1 Fortified Village\n1 Prairie Stream\n1 Canopy Vista\n1 Sungrass Prairie\n1 Temple of Plenty\n1 Irrigated Farmland\n1 Temple of Mystery\n1 Vineglimmer Snarl\n1 Scattered Groves\n1 Celestial Colonnade\n1 Deserted Beach\n1 Glacial Fortress\n1 Horizon Canopy\n1 Overgrown Farmland\n1 Waterlogged Grove\n1 Dreamroot Cascade\n1 Skycloud Expanse\n1 Banish to Another Universe\n1 Time Lord Regeneration\n1 Displaced Dinosaurs\n1 Sonic Screwdriver\n1 TARDIS\n1 Swords to Plowshares\n1 Path to Exile\n1 Return to Dust\n1 Explore\n1 Three Visits\n1 Arcane Signet\n1 Sol Ring\n1 Talisman of Unity\n1 Hero's Blade\n1 Talisman of Progress\n1 Thought Vessel\n1 Mind Stone\n1 Thriving Isle\n1 Thriving Grove\n1 Thriving Heath\n1 Ash Barrens\n1 Seaside Citadel\n1 Command Tower\n1 Path of Ancestry\n2 Plains\n2 Island\n3 Forest\n\n1 The Fourth Doctor\n1 Sarah Jane Smith" },
    { key: "who_evil", name: "Doctor Who Commander: Masters of Evil (Commander precon)", colors: ["U","B","R"], desc: "Davros, the Master, the Daleks and the Cybermen: villainous choices, goad and artifact creatures. (Wizards' official Doctor Who Commander deck)", checked: '2026-12-26', text: "1 Missy\n1 Auton Soldier\n1 The Flood of Mars\n1 Cyber Conversion\n1 Hunted by The Family\n1 Dalek Drone\n1 Vashta Nerada\n1 Time Reaper\n1 Doomsday Confluence\n1 The Toymaker's Trap\n1 Vislor Turlough\n1 Genesis of the Daleks\n1 This Is How It Ends\n1 Death in Heaven\n1 Delete\n1 Ensnared by the Mara\n1 Day of the Moon\n1 The Master, Multiplied\n1 The Master, Mesmerist\n1 Rassilon, the War President\n1 The Master, Gallifrey's End\n1 The Valeyard\n1 Weeping Angel\n1 The Beast, Deathless Prince\n1 The Rani\n1 Sycorax Commander\n1 The Cyber-Controller\n1 Cult of Skaro\n1 The Dalek Emperor\n1 Ashad, the Lone Cyberman\n1 Blink\n1 The Master, Formed Anew\n1 Cybermen Squadron\n1 Cybership\n1 Wound Reflection\n1 Blasphemous Act\n1 Solemn Simulacrum\n1 The Sound of Drums\n1 River of Tears\n1 Foreboding Ruins\n1 Shadowblood Ridge\n1 Smoldering Marsh\n1 Temple of Deceit\n1 Choked Estuary\n1 Sunken Hollow\n1 Darkwater Catacombs\n1 Fetid Pools\n1 Temple of Malice\n1 Canyon Slough\n1 Exotic Orchard\n1 Temple of Epiphany\n1 Frostboil Snarl\n1 Stormcarved Coast\n1 Fiery Islet\n1 Lavaclaw Reaches\n1 Shipwreck Marsh\n1 Drowned Catacomb\n1 Haunted Ridge\n1 Dragonskull Summit\n1 Creeping Tar Pit\n1 Gallifrey Council Chamber\n1 Renegade Silent\n1 Zygon Infiltrator\n1 Don't Blink\n1 Exterminate!\n1 Dalek Squadron\n1 Sontaran General\n1 Great Intelligence's Plan\n1 Cyberman Patrol\n1 Cybermat\n1 Clockwork Droid\n1 Midnight Crusader Shuttle\n1 Laser Screwdriver\n1 Arcane Signet\n1 Sol Ring\n1 Thought Vessel\n1 Mind Stone\n1 Lightning Greaves\n1 Propaganda\n1 Feed the Swarm\n1 Snuff Out\n1 Commander's Sphere\n1 Wayfarer's Bauble\n1 Talisman of Dominance\n1 Talisman of Indulgence\n1 Command Tower\n1 Terramorphic Expanse\n1 Thriving Moor\n1 Path of Ancestry\n1 Temple of the False God\n1 Reliquary Tower\n1 Crumbling Necropolis\n1 Ominous Cemetery\n2 Island\n2 Swamp\n2 Mountain\n\n1 Davros, Dalek Creator" },
    { key: "who_paradox", name: "Doctor Who Commander: Paradox Power (Commander precon)", colors: ["W","U","R","G"], desc: "The Thirteenth Doctor and Yasmin Khan: cast spells from anywhere other than your hand. (Wizards' official Doctor Who Commander deck)", checked: '2026-12-26', text: "1 Danny Pink\n1 Osgood, Operation Double\n1 Twice Upon a Time // Unlikely Meeting\n1 Become the Pilot\n1 Quantum Misalignment\n1 Nardole, Resourceful Cyborg\n1 Flatline\n1 Bill Potts\n1 Into the Time Vortex\n1 Dan Lewis\n1 Flaming Tyrannosaurus\n1 Ryan Sinclair\n1 Return the Past\n1 Impending Flux\n1 The Flux\n1 Sisterhood of Karn\n1 Graham O'Brien\n1 Karvanista, Loyal Lupari // Lupari Shield\n1 The Foretold Soldier\n1 Fugitive of the Judoon\n1 River Song\n1 Madame Vastra\n1 Jenny Flint\n1 Strax, Sontaran Nurse\n1 The Twelfth Doctor\n1 The Fugitive Doctor\n1 Me, the Immortal\n1 Frost Fair Lure Fish\n1 Lunar Hatchling\n1 Heaven Sent\n1 Last Night Together\n1 River Song's Diary\n1 Confession Dial\n1 Clara Oswald\n1 Chaos Warp\n1 Cursed Mirror\n1 Carpet of Flowers\n1 Dreamroot Cascade\n1 Temple of Mystery\n1 Vineglimmer Snarl\n1 Waterlogged Grove\n1 Desolate Lighthouse\n1 Rockfall Vale\n1 Rootbound Crag\n1 Temple of Abandon\n1 Cinder Glade\n1 Sheltered Thicket\n1 Temple of Epiphany\n1 Frostboil Snarl\n1 Stormcarved Coast\n1 Fiery Islet\n1 Game Trail\n1 Exotic Orchard\n1 Gallifrey Council Chamber\n1 Psychic Paper\n1 TARDIS\n1 Sonic Screwdriver\n1 Start the TARDIS\n1 Surge of Brilliance\n1 Iraxxa, Empress of Mars\n1 Memory Worm\n1 Decaying Time Loop\n1 Thijarian Witness\n1 Truth or Consequences\n1 Bigger on the Inside\n1 Wreck and Rebuild\n1 Arcane Signet\n1 Sol Ring\n1 Ponder\n1 Think Twice\n1 Preordain\n1 Throes of Chaos\n1 Cultivate\n1 Search for Tomorrow\n1 Farseek\n1 Beast Within\n1 Growth Spiral\n1 Talisman of Curiosity\n1 Talisman of Impulse\n1 Rogue's Passage\n1 Frontier Bivouac\n1 Reliquary Tower\n1 Myriad Landscape\n1 Temple of the False God\n1 Path of Ancestry\n1 Command Tower\n1 Ominous Cemetery\n4 Island\n3 Mountain\n4 Forest\n\n1 The Thirteenth Doctor\n1 Yasmin Khan" },
    { key: "who_timey", name: "Doctor Who Commander: Timey-Wimey (Commander precon)", colors: ["W","U","B","R"], desc: "The Tenth Doctor and Rose Tyler: time counters, suspend and time travel. (Wizards' official Doctor Who Commander deck)", checked: '2026-12-26', text: "1 Wilfred Mott\n1 Everybody Lives!\n1 Everything Comes to Dust\n1 Four Knocks\n1 The Pandorica\n1 The Wedding of River Song\n1 Adipose Offspring\n1 Astrid Peth\n1 Crack in Time\n1 The Girl in the Fireplace\n1 Martha Jones\n1 Nanogene Conversion\n1 Flesh Duplicate\n1 The Eleventh Hour\n1 All of History, All at Once\n1 Donna Noble\n1 Amy Pond\n1 Ecstatic Beauty\n1 RMS Titanic\n1 Coward // Killer\n1 The Parting of the Ways\n1 The Ninth Doctor\n1 Sally Sparrow\n1 Jenny, Generated Anomaly\n1 Rory Williams\n1 The Eleventh Doctor\n1 The War Doctor\n1 Regenerations Restored\n1 Idris, Soul of the TARDIS\n1 The Face of Boe\n1 Run for Your Life\n1 The Day of the Doctor\n1 Gallifrey Falls // No More\n1 Dinosaurs on a Spaceship\n1 Kate Stewart\n1 Rotating Fireplace\n1 The Moment\n1 Trenzalore Clocktower\n1 Grasp of Fate\n1 Farewell\n1 Out of Time\n1 Wedding Ring\n1 Inspiring Refrain\n1 As Foretold\n1 Fractured Identity\n1 Port Town\n1 Temple of Triumph\n1 Exotic Orchard\n1 Temple of Enlightenment\n1 Prairie Stream\n1 Irrigated Farmland\n1 Deserted Beach\n1 Glacial Fortress\n1 Skycloud Expanse\n1 Temple of Epiphany\n1 Frostboil Snarl\n1 Thespian's Stage\n1 Furycalm Snarl\n1 War Room\n1 Sunbaked Canyon\n1 Sundown Pass\n1 Stormcarved Coast\n1 Fiery Islet\n1 Atraxi Warden\n1 Wibbly-wobbly, Timey-wimey\n1 Time Beetle\n1 Star Whale\n1 Sibylline Soothsayer\n1 Judoon Enforcers\n1 Psychic Paper\n1 TARDIS\n1 Sonic Screwdriver\n1 Arcane Signet\n1 Sol Ring\n1 Clockspinning\n1 Thought Vessel\n1 Mind Stone\n1 Talisman of Creativity\n1 Lightning Greaves\n1 Talisman of Conviction\n1 Evolving Wilds\n1 Command Tower\n1 Path of Ancestry\n1 Temple of the False God\n1 Myriad Landscape\n1 Thriving Bluff\n1 Mystic Monastery\n1 Ominous Cemetery\n1 Rogue's Passage\n3 Plains\n3 Island\n3 Mountain\n\n1 The Tenth Doctor\n1 Rose Tyler" },
    { key: "40k_imperium", name: "Warhammer 40,000 Commander: Forces of the Imperium (Commander precon)", colors: ["W","U"], desc: "White-blue Imperium led by Inquisitor Greyfax. (Wizards' official Warhammer 40,000 Commander deck)", checked: '2026-12-26', text: "1 Bastion Protector\n1 Collective Effort\n1 Deploy to the Front\n1 Fell the Mighty\n1 Hour of Reckoning\n1 Launch the Fleet\n1 Martial Coup\n1 Entrapment Maneuver\n1 Utter End\n1 Swords to Plowshares\n1 Mortify\n1 Everflowing Chalice\n1 Mind Stone\n1 Skullclamp\n1 Sol Ring\n1 Talisman of Dominance\n1 Talisman of Hierarchy\n1 Talisman of Progress\n1 Arcane Signet\n1 Commander's Sphere\n1 Reconnaissance Mission\n1 Choked Estuary\n1 Darkwater Catacombs\n1 Exotic Orchard\n1 Port Town\n1 Prairie Stream\n1 Skycloud Expanse\n1 Sunken Hollow\n1 Arcane Sanctum\n1 Ash Barrens\n1 Memorial to Glory\n1 Command Tower\n1 Dismal Backwater\n1 Evolving Wilds\n1 Path of Ancestry\n1 Scoured Barrens\n1 Terramorphic Expanse\n1 Tranquil Cove\n5 Island\n7 Swamp\n8 Plains\n1 Marneus Calgar\n1 Celestine, the Living Saint\n1 Defenders of Humanity\n1 For the Emperor!\n1 Space Marine Devastator\n1 Triumph of Saint Katherine\n1 Ultramarines Honour Guard\n1 Vexilus Praetor\n1 Zephyrim\n1 Sister of Silence\n1 Vanguard Suppressor\n1 Arco-Flagellant\n1 Primaris Eliminator\n1 Assault Intercessor\n1 Belisarius Cawl\n1 Birth of the Imperium\n1 Callidus Assassin\n1 Commissar Severina Raine\n1 Company Commander\n1 Cybernetica Datasmith\n1 Epistolary Librarian\n1 Exterminatus\n1 The Flesh Is Weak\n1 Inquisitor Eisenhorn\n1 Neyam Shai Murad\n1 Sister Hospitaller\n1 Sister Repentia\n1 The Golden Throne\n1 Inquisitorial Rosette\n1 Knight Paladin\n1 Reaver Titan\n1 Redemptor Dreadnought\n1 Thunderhawk Gunship\n1 And They Shall Know No Fear\n1 Grey Knight Paragon\n1 Space Marine Scout\n1 Thunderwolf Cavalry\n1 Sicarian Infiltrator\n1 Sanguinary Priest\n1 Deny the Witch\n1 Primaris Chaplain\n\n1 Inquisitor Greyfax" },
    { key: "40k_necron", name: "Warhammer 40,000 Commander: Necron Dynasties (Commander precon)", colors: ["U","B"], desc: "Blue-black Necron reanimator led by Szarekh, the Silent King. (Wizards' official Warhammer 40,000 Commander deck)", checked: '2026-12-26', text: "1 Beacon of Unrest\n1 Living Death\n1 Mutilate\n1 Dread Return\n1 Defile\n1 Darkness\n1 Go for the Throat\n1 Caged Sun\n1 Endless Atlas\n1 Gilded Lotus\n1 Mystic Forge\n1 Sculpting Steel\n1 Cranial Plating\n1 Hedron Archive\n1 Mask of Memory\n1 Sol Ring\n1 Arcane Signet\n1 Commander's Sphere\n1 Mind Stone\n1 Thought Vessel\n1 Unstable Obelisk\n1 Wayfarer's Bauble\n1 Barren Moor\n1 Myriad Landscape\n1 Reliquary Tower\n1 Desert of the Glorified\n1 Polluted Mire\n1 Vault of Whispers\n10 Swamp\n10 Swamp\n10 Swamp\n1 Imotekh the Stormlord\n1 Anrakyr the Traveller\n1 Biotransference\n1 Chronomancer\n1 Cryptek\n1 Illuminor Szeras\n1 Lokhust Heavy Destroyer\n1 Lychguard\n1 Necron Deathmark\n1 Necron Overlord\n1 Out of the Tombs\n1 Royal Warden\n1 Shard of the Nightbringer\n1 Shard of the Void Dragon\n1 Skorpekh Lord\n1 Technomancer\n1 Their Name Is Death\n1 Their Number Is Legion\n1 Tomb Blade\n1 Trazyn the Infinite\n1 Triarch Stalker\n1 The War in Heaven\n1 Canoptek Scarab Swarm\n1 Canoptek Spyder\n1 Canoptek Tomb Sentinel\n1 Canoptek Wraith\n1 Convergence of Dominion\n1 Cryptothrall\n1 Ghost Ark\n1 Necron Monolith\n1 Resurrection Orb\n1 Sceptre of Eternal Glory\n1 Tomb Fortress\n1 Flayed One\n1 Hexmark Destroyer\n1 Plasmancer\n1 Psychomancer\n1 Sautekh Immortal\n1 Skorpekh Destroyer\n1 Triarch Praetorian\n1 Night Scythe\n\n1 Szarekh, the Silent King" },
    { key: "40k_ruinous", name: "Warhammer 40,000 Commander: The Ruinous Powers (Commander precon)", colors: ["U","B","R"], desc: "Chaos Demons led by Abaddon the Despoiler. (Wizards' official Warhammer 40,000 Commander deck)", checked: '2026-12-26', text: "1 Past in Flames\n1 Decree of Pain\n1 Blasphemous Act\n1 Deny Reality\n1 Chaos Warp\n1 Reverberate\n1 Bile Blight\n1 Bituminous Blast\n1 Brainstorm\n1 Dark Ritual\n1 Chromatic Lantern\n1 Assault Suit\n1 Sol Ring\n1 Talisman of Creativity\n1 Talisman of Dominance\n1 Talisman of Indulgence\n1 Worn Powerstone\n1 Commander's Sphere\n1 Wayfarer's Bauble\n1 Warstorm Surge\n1 Exotic Orchard\n1 Foreboding Ruins\n1 Sunken Hollow\n1 Barren Moor\n1 Crumbling Necropolis\n1 Molten Slagheap\n1 Temple of the False God\n1 Command Tower\n1 Dismal Backwater\n1 Evolving Wilds\n1 Forgotten Cave\n1 Path of Ancestry\n1 Swiftwater Cliffs\n1 Terramorphic Expanse\n8 Mountain\n8 Swamp\n8 Island\n1 Be'lakor, the Dark Master\n1 Lord of Change\n1 Blight Grenade\n1 Great Unclean One\n1 Mandate of Abaddon\n1 Mortarion, Daemon Primarch\n1 Nurgle's Conscription\n1 Plague Drone\n1 Poxwalkers\n1 Sloppity Bilepiper\n1 Tallyman of Nurgle\n1 Venomcrawler\n1 Aspiring Champion\n1 Bloodthirster\n1 Dark Apostle\n1 Keeper of Secrets\n1 Kh\u00e2rn the Betrayer\n1 Knight Rampager\n1 Let the Galaxy Burn\n1 Blood for the Blood God!\n1 Chaos Defiler\n1 Chaos Mutation\n1 Drach'Nyen\n1 Exalted Flamer of Tzeentch\n1 Helbrute\n1 The Horus Heresy\n1 Kill! Maim! Burn!\n1 Lucius the Eternal\n1 Magnus the Red\n1 Mutalith Vortex Beast\n1 Pink Horror\n1 The Ruinous Powers\n1 Tzaangor Shaman\n1 Heralds of Tzeentch\n1 Nurgle's Rot\n1 Bloodcrusher of Khorne\n1 Chaos Terminator Lord\n1 Herald of Slaanesh\n1 Noise Marine\n1 Seeker of Slaanesh\n1 The Lost and the Damned\n\n1 Abaddon the Despoiler" },
    { key: "40k_tyranid", name: "Warhammer 40,000 Commander: Tyranid Swarm (Commander precon)", colors: ["G","U"], desc: "Green-blue counters and Tyranids led by The Swarmlord. (Wizards' official Warhammer 40,000 Commander deck)", checked: '2026-12-26', text: "1 Hull Breach\n1 Cultivate\n1 Explore\n1 Farseek\n1 Rampant Growth\n1 Starstorm\n1 Aetherize\n1 Inspiring Call\n1 Harrow\n1 Icon of Ancestry\n1 Herald's Horn\n1 Sol Ring\n1 Arcane Signet\n1 Abundance\n1 Death's Presence\n1 Hardened Scales\n1 Bred for the Hunt\n1 New Horizons\n1 Overgrowth\n1 Cinder Glade\n1 Exotic Orchard\n1 Game Trail\n1 Temple of Abandon\n1 Temple of Epiphany\n1 Temple of Mystery\n1 Ash Barrens\n1 Frontier Bivouac\n1 Unclaimed Territory\n1 Cave of Temptation\n1 Command Tower\n1 Evolving Wilds\n1 Opal Palace\n1 Path of Ancestry\n1 Rugged Highlands\n1 Terramorphic Expanse\n1 Thornwood Falls\n7 Mountain\n7 Island\n8 Forest\n1 Magus Lucea Kane\n1 Genestealer Patriarch\n1 Exocrine\n1 The Red Terror\n1 Screamer-Killer\n1 Biophagus\n1 Bone Sabres\n1 Broodlord\n1 Clamavus\n1 Haruspex\n1 Hierophant Bio-Titan\n1 Hormagaunt Horde\n1 Lictor\n1 Nexos\n1 Old One Eye\n1 Sporocyst\n1 Termagant Swarm\n1 Tervigon\n1 Toxicrene\n1 Tyrant Guard\n1 Atalan Jackal\n1 Deathleaper, Terror Weapon\n1 The First Tyrannic War\n1 Gargoyle Flock\n1 Ghyrson Starn, Kelermorph\n1 Malanthrope\n1 Mawloc\n1 Ravener\n1 Shadow in the Warp\n1 Tyranid Harridan\n1 Tyranid Prime\n1 Winged Hive Tyrant\n1 Zoanthrope\n1 Genestealer Locus\n1 Acolyte Hybrid\n1 Aberrant\n1 Purestrain Genestealer\n1 Tyranid Invasion\n1 Trygon Prime\n1 Venomthrope\n1 Goliath Truck\n\n1 The Swarmlord" },
    { key: "scd_flight", name: "Starter Commander Deck: First Flight (Commander precon)", colors: ["W","U"], desc: "White-blue fliers led by Isperia, Supreme Judge. (Wizards' official Starter Commander Deck, SCD)", checked: '2026-12-26', text: "1 Archon of Redemption\n1 Cartographer's Hawk\n1 Cleansing Nova\n1 Emeria Angel\n1 Gideon Jura\n1 Hanged Executioner\n1 Remorseful Cleric\n1 Sephara, Sky's Blade\n1 Steel-Plume Marshal\n1 Storm Herd\n1 True Conviction\n1 Angler Turtle\n1 Bident of Thassa\n1 Diluvian Primordial\n1 Ever-Watching Threshold\n1 Faerie Formation\n1 Gravitational Shift\n1 Inspired Sphinx\n1 Sharding Sphinx\n1 Sphinx of Enlightenment\n1 Windreader Sphinx\n1 Absorb\n1 Skycat Sovereign\n1 Sphinx's Revelation\n1 Time Wipe\n1 Moorland Haunt\n1 Port Town\n1 Prairie Stream\n1 Temple of Enlightenment\n1 Aven Gagglemaster\n1 Banishing Light\n1 Condemn\n1 Crush Contraband\n1 Disenchant\n1 Generous Gift\n1 Kangee's Lieutenant\n1 Rally of Wings\n1 Soul Snare\n1 Swords to Plowshares\n1 Vow of Duty\n1 Aetherize\n1 Counterspell\n1 Favorable Winds\n1 Negate\n1 Tide Skimmer\n1 Warden of Evos Isle\n1 Winged Words\n1 Cloudblazer\n1 Empyrean Eagle\n1 Jubilant Skybonder\n1 Kangee, Sky Warden\n1 Migratory Route\n1 Staggering Insight\n1 Thunderclap Wyvern\n1 Arcane Signet\n1 Azorius Signet\n1 Commander's Sphere\n1 Hedron Archive\n1 Pilgrim's Eye\n1 Sky Diamond\n1 Skyscanner\n1 Sol Ring\n1 Talisman of Progress\n1 Thought Vessel\n1 Coastal Tower\n1 Command Tower\n1 Meandering River\n1 Sejiri Refuge\n1 Tranquil Cove\n4 Plains\n4 Plains\n4 Plains\n3 Plains\n4 Island\n4 Island\n4 Island\n3 Island\n\n1 Isperia, Supreme Judge" },
    { key: "scd_grave", name: "Starter Commander Deck: Grave Danger (Commander precon)", colors: ["U","B"], desc: "Blue-black Zombies led by Gisa and Geralf. (Wizards' official Starter Commander Deck, SCD)", checked: '2026-12-26', text: "1 Geralf's Mindcrusher\n1 Laboratory Drudge\n1 Army of the Damned\n1 Cemetery Reaper\n1 Champion of the Perished\n1 Crippling Fear\n1 Gravespawn Sovereign\n1 Josu Vess, Lich Knight\n1 Liliana, Untouched by Death\n1 Liliana's Mastery\n1 Liliana's Standard Bearer\n1 Midnight Reaper\n1 Necromantic Selection\n1 Necrotic Hex\n1 Open the Graves\n1 Overseer of the Damned\n1 Scourge of Nel Toth\n1 Unbreathing Horde\n1 Zombie Apocalypse\n1 Enter the God-Eternals\n1 Havengul Lich\n1 Undermine\n1 Vela the Night-Clad\n1 Grimoire of the Dead\n1 Choked Estuary\n1 Sunken Hollow\n1 Temple of Deceit\n1 Deep Analysis\n1 Distant Melody\n1 Eternal Skylord\n1 Lazotep Plating\n1 Sinister Sabotage\n1 Cruel Revival\n1 Curse of Disturbance\n1 Feed the Swarm\n1 Fleshbag Marauder\n1 Gray Merchant of Asphodel\n1 Lazotep Reaver\n1 Liliana's Devotee\n1 Lord of the Accursed\n1 Lotleth Giant\n1 Loyal Subordinate\n1 Mire Triton\n1 Murder\n1 Spark Reaper\n1 Syphon Flesh\n1 Undead Augur\n1 Vampiric Rites\n1 Vengeful Dead\n1 Victimize\n1 Vizier of the Scorpion\n1 Withered Wretch\n1 Diregraf Captain\n1 Gleaming Overseer\n1 Pilfered Plans\n1 Arcane Signet\n1 Commander's Sphere\n1 Dimir Signet\n1 Heraldic Banner\n1 Sol Ring\n1 Talisman of Dominance\n1 Unstable Obelisk\n1 Wayfarer's Bauble\n1 Command Tower\n1 Dismal Backwater\n1 Jwar Isle Refuge\n1 Salt Marsh\n1 Submerged Boneyard\n4 Island\n3 Island\n3 Island\n3 Island\n5 Swamp\n5 Swamp\n4 Swamp\n4 Swamp\n\n1 Gisa and Geralf" },
    { key: "cmm_planeswalker", name: "Commander Masters Commander: Planeswalker Party (Commander precon)", colors: ["W","U","R"], desc: "Boros-Izzet-style planeswalker control led by Commodore Guff. (Wizards' official Commander Masters Commander deck, CMM)", checked: '2026-12-25', text: "1 Leori, Sparktouched Hunter\n1 Mangara, the Diplomat\n1 Gatewatch Beacon\n1 Onakke Oathkeeper\n1 Teyo, Geometric Tactician\n1 Sparkshaper Visionary\n1 Vronos, Masked Inquisitor\n1 Chandra, Legacy of Fire\n1 Guff Rewrites History\n1 Jaya's Phoenix\n1 Ajani Steadfast\n1 Deploy the Gatewatch\n1 Elspeth, Sun's Champion\n1 Gideon Jura\n1 Norn's Annex\n1 Oath of Gideon\n1 Promise of Loyalty\n1 Semester's End\n1 Urza's Ruinous Blast\n1 Deepglow Skate\n1 Jace Beleren\n1 Jace, Architect of Thought\n1 Jace, Mirror Mage\n1 Oath of Jace\n1 Spark Double\n1 Blasphemous Act\n1 Chandra, Awakened Inferno\n1 Chandra, Torch of Defiance\n1 Repeated Reverberation\n1 Sarkhan the Masterless\n1 Nahiri, the Harbinger\n1 Narset of the Ancient Way\n1 Narset, Enlightened Master\n1 Oath of Teferi\n1 The Chain Veil\n1 Nevinyrral's Disk\n1 Silent Arbiter\n1 Cascade Bluffs\n1 Exotic Orchard\n1 Frostboil Snarl\n1 Furycalm Snarl\n1 Karn's Bastion\n1 Mobilized District\n1 Mystic Gate\n1 Port Town\n1 Prairie Stream\n1 Rugged Prairie\n1 Skycloud Expanse\n1 Temple of Enlightenment\n1 Temple of Epiphany\n1 Temple of Triumph\n1 Cartographer's Hawk\n1 Path to Exile\n1 Kazuul, Tyrant of the Cliffs\n1 Arcane Signet\n1 Fellwar Stone\n1 Sol Ring\n1 Command Tower\n1 Myriad Landscape\n1 Reliquary Tower\n1 Grateful Apparition\n1 Oreskos Explorer\n1 Swords to Plowshares\n1 The Wanderer\n1 Flux Channeler\n1 Fog Bank\n1 Narset, Parter of Veils\n1 Thrummingbird\n1 Saheeli, Sublime Artificer\n1 Wall of Denial\n1 Azorius Signet\n1 Boros Signet\n1 Honor-Worn Shaku\n1 Izzet Signet\n1 Talisman of Conviction\n1 Talisman of Creativity\n1 Talisman of Progress\n1 Wayfarer's Bauble\n1 Forge of Heroes\n1 Interplanar Beacon\n1 Mystic Monastery\n7 Island\n4 Mountain\n7 Plains\n\n1 Commodore Guff" },
    { key: "dmc_legends", name: "Dominaria United Commander: Legends' Legacy (Commander precon)", colors: ["W","B","R"], desc: "Legendary creatures led by Dihada, Binder of Wills. (Wizards' official Dominaria United Commander deck, DMC)", checked: '2026-12-25', text: "1 Adriana, Captain of the Guard\n1 Alesha, Who Smiles at Death\n1 Anafenza, Kin-Tree Spirit\n1 Arvad the Cursed\n1 Ashling the Pilgrim\n1 Bell Borca, Spectral Sergeant\n1 Captain Lannery Storm\n1 Kothophed, Soul Hoarder\n1 Drana, Liberator of Malakir\n1 Etali, Primal Storm\n1 Garna, the Bloodflame\n1 Jazal Goldmane\n1 Josu Vess, Lich Knight\n1 Kari Zev, Skyship Raider\n1 Krenko, Tin Street Kingpin\n1 Neheb, Dreadhorde Champion\n1 Odric, Lunarch Marshal\n1 Tajic, Blade of the Legion\n1 Teshar, Ancestor's Apostle\n1 Traxos, Scourge of Kroog\n1 Zetalpa, Primal Dawn\n1 Primevals' Glorious Rebirth\n1 Urza's Ruinous Blast\n1 Faithless Looting\n1 Kaya's Wrath\n1 Night's Whisper\n1 Read the Bones\n1 Ambition's Cost\n1 Bedevil\n1 Generous Gift\n1 Hero's Downfall\n1 Mortify\n1 Thrill of Possibility\n1 Unbreakable Formation\n1 Wear // Tear\n1 Blackblade Reforged\n1 Bontu's Monument\n1 Commander's Sphere\n1 Arcane Signet\n1 Fellwar Stone\n1 Hazoret's Monument\n1 Hedron Archive\n1 Hero's Blade\n1 Heroes' Podium\n1 Honor-Worn Shaku\n1 Oketra's Monument\n1 Sol Ring\n1 Sword of the Chosen\n1 Tenza, Godo's Maul\n1 The Circle of Loyalty\n1 Day of Destiny\n1 Battlefield Forge\n1 Bojuka Bog\n1 Boros Garrison\n1 Command Tower\n1 Dragonskull Summit\n1 Evolving Wilds\n1 Foreboding Ruins\n1 Geier Reach Sanitarium\n1 Mikokoro, Center of the Sea\n1 Mobilized District\n1 Nomad Outpost\n1 Orzhov Basilica\n1 Rakdos Carnarium\n1 Reliquary Tower\n1 Shivan Gorge\n1 Shizo, Death's Storehouse\n1 Smoldering Marsh\n1 Temple of Malice\n1 Temple of Silence\n1 Temple of Triumph\n1 Terramorphic Expanse\n1 Tyrite Sanctum\n1 Caves of Koilos\n1 Shanid, Sleepers' Scourge\n1 Zeriam, Golden Wind\n1 Bladewing, Deathless Tyrant\n1 Cadric, Soul Kindler\n1 Gerrard's Hourglass Pendant\n1 Moira, Urborg Haunt\n1 The Peregrine Dynamo\n1 Verrak, Warped Sengir\n1 The Reaver Cleaver\n5 Mountain\n6 Plains\n5 Swamp\n\n1 Dihada, Binder of Wills" },
    { key: "dmc_painbow", name: "Dominaria United Commander: Painbow (Commander precon)", colors: ["W","U","B","R","G"], desc: "Five-color multicolored legends led by Jared Carthalion. (Wizards' official Dominaria United Commander deck, DMC)", checked: '2026-12-25', text: "1 Archelos, Lagoon Mystic\n1 Atla Palani, Nest Tender\n1 Baleful Strix\n1 Chromanticore\n1 Coiling Oracle\n1 O-Kagachi, Vengeful Kami\n1 Faeburrow Elder\n1 Fusion Elemental\n1 Zaxara, the Exemplary\n1 Hero of Precinct One\n1 Illuna, Apex of Wishes\n1 Knight of New Alara\n1 Maelstrom Archangel\n1 Nethroi, Apex of Death\n1 Rienne, Angel of Rebirth\n1 Selvala, Explorer Returned\n1 Solemn Simulacrum\n1 Surrak Dragonclaw\n1 Transguild Courier\n1 Glint-Eye Nephilim\n1 Xyris, the Writhing Storm\n1 Cultivate\n1 Duneblast\n1 Explore\n1 Explosive Vegetation\n1 Farseek\n1 Kodama's Reach\n1 Lavalanche\n1 Merciless Eviction\n1 Migration Path\n1 Painful Truths\n1 Radiant Flames\n1 Search for Tomorrow\n1 Time Wipe\n1 Abzan Charm\n1 Beast Within\n1 Echoing Truth\n1 Growth Spiral\n1 Terminate\n1 Naya Charm\n1 Path to Exile\n1 Sultai Charm\n1 Sylvan Reclamation\n1 Arcane Signet\n1 Coalition Relic\n1 Fellwar Stone\n1 Commander's Sphere\n1 Prophetic Prism\n1 Abundant Growth\n1 Maelstrom Nexus\n1 Path to the World Tree\n1 Bad River\n1 Arcane Sanctum\n1 Canopy Vista\n1 Cascading Cataracts\n1 Cinder Glade\n1 Command Tower\n1 Crumbling Necropolis\n1 Crystal Quarry\n1 Evolving Wilds\n1 Exotic Orchard\n1 Flood Plain\n1 Frontier Bivouac\n1 Grasslands\n1 Jungle Shrine\n1 Krosan Verge\n1 Mountain Valley\n1 Murmuring Bosk\n1 Mystic Monastery\n1 Nomad Outpost\n1 Opulent Palace\n1 Prairie Stream\n1 Rocky Tar Pit\n1 Sandsteppe Citadel\n1 Savage Lands\n1 Seaside Citadel\n1 Smoldering Marsh\n1 Sunken Hollow\n1 Terramorphic Expanse\n1 Jenson Carthalion, Druid Exile\n1 Two-Headed Hellkite\n1 Tiller Engine\n1 Unite the Coalition\n1 Fallaji Wayfarer\n1 Iridian Maelstrom\n1 Mana Cannons\n1 Primeval Spawn\n1 Obsidian Obelisk\n3 Forest\n2 Mountain\n2 Island\n2 Plains\n2 Swamp\n\n1 Jared Carthalion" },
    { key: "cmm_eldrazi", name: "Commander Masters Commander: Eldrazi Unbound (Commander precon)", colors: [], desc: "Colorless Eldrazi led by Zhulodok, Void Gorger. (Wizards' official Commander Masters Commander deck, CMM)", checked: '2026-12-25', text: "1 Omarthis, Ghostfire Initiate\n1 Kozilek, the Great Distortion\n1 Abstruse Archaic\n1 Calamity of the Titans\n1 Desecrate Reality\n1 Flayer of Loyalties\n1 Rise of the Eldrazi\n1 Skittering Cicada\n1 Ugin's Mastery\n1 Darksteel Monolith\n1 All Is Dust\n1 Endbringer\n1 Endless One\n1 It That Betrays\n1 Matter Reshaper\n1 Oblivion Sower\n1 Ugin, the Ineffable\n1 Ancient Stone Idol\n1 Duplicant\n1 Endless Atlas\n1 Forsaken Monument\n1 Hangarback Walker\n1 Investigator's Journal\n1 Kaldra Compleat\n1 Mazemind Tome\n1 Metalwork Colossus\n1 Mirage Mirror\n1 Myriad Construct\n1 Mystic Forge\n1 Perilous Vault\n1 Phyrexian Triniform\n1 Solemn Simulacrum\n1 Soul of New Phyrexia\n1 Steel Hellkite\n1 Stonecoil Serpent\n1 Transmogrifying Wand\n1 Arch of Orazca\n1 Blast Zone\n1 Bonders' Enclave\n1 Geier Reach Sanitarium\n1 Mirrorpool\n1 Ruins of Oran-Rief\n1 Scavenger Grounds\n1 Sea Gate Wreckage\n1 Shrine of the Forsaken Gods\n1 Tyrite Sanctum\n1 War Room\n1 Burnished Hart\n1 Geode Golem\n1 Lightning Greaves\n1 Meteor Golem\n1 Sol Ring\n1 Thought Vessel\n1 Thran Dynamo\n1 Unstable Obelisk\n1 Reliquary Tower\n1 Rogue's Passage\n1 Artisan of Kozilek\n1 Bane of Bala Ged\n1 Not of This World\n1 Spatial Contortion\n1 Titan's Presence\n1 Warping Wail\n1 Crashing Drawbridge\n1 Dreamstone Hedron\n1 Everflowing Chalice\n1 Fireshrieker\n1 Hedron Archive\n1 Mind Stone\n1 Ornithopter of Paradise\n1 Palladium Myr\n1 Scaretiller\n1 Suspicious Bookcase\n1 Worn Powerstone\n1 Arcane Lighthouse\n1 Eldrazi Temple\n1 Forge of Heroes\n1 Guildless Commons\n1 Mage-Ring Network\n1 Temple of the False God\n1 Tomb of the Spirit Dragon\n1 Urza's Mine\n1 Urza's Power Plant\n1 Urza's Tower\n15 Wastes\n\n1 Zhulodok, Void Gorger\n" },
    { key: "cmm_enduring", name: "Commander Masters Commander: Enduring Enchantments (Commander precon)", colors: ["W", "B", "G"], desc: "Abzan enchantress led by Anikthea, Hand of Erebos. (Wizards' official Commander Masters Commander deck, CMM)", checked: '2026-12-25', text: "1 Narci, Fable Singer\n1 Battle at the Helvault\n1 Boon of the Spirit Realm\n1 Ondu Spiritdancer\n1 Cacophony Unleashed\n1 Demon of Fate's Design\n1 Ghoulish Impetus\n1 Composer of Spring\n1 Nyxborn Behemoth\n1 Archon of Sun's Grace\n1 Felidar Retreat\n1 Grasp of Fate\n1 Heliod, God of the Sun\n1 Mesa Enchantress\n1 Sigil of the Empty Throne\n1 Starfield Mystic\n1 Starfield of Nyx\n1 Cunning Rhetoric\n1 Doomwake Giant\n1 Dreadhorde Invasion\n1 Erebos, Bleak-Hearted\n1 Abundance\n1 Arasta of the Endless Web\n1 Courser of Kruphix\n1 Dryad of the Ilysian Grove\n1 Eidolon of Blossoms\n1 Enchantress's Presence\n1 Herald of the Pantheon\n1 The Mending of Dominaria\n1 Sanctum Weaver\n1 Sandwurm Convergence\n1 Setessan Champion\n1 Verduran Enchantress\n1 Battle for Bretagard\n1 Calix, Destiny's Hand\n1 Culling Ritual\n1 Mirari's Wake\n1 Sythis, Harvest's Hand\n1 Canopy Vista\n1 Exotic Orchard\n1 Fortified Village\n1 Necroblossom Snarl\n1 Shineshadow Snarl\n1 Sungrass Prairie\n1 Temple of Malady\n1 Temple of Plenty\n1 Temple of Silence\n1 Path to Exile\n1 Extinguish All Hope\n1 Kodama's Reach\n1 Arcane Signet\n1 Sol Ring\n1 Ash Barrens\n1 Command Tower\n1 Cast Out\n1 Love Song of Night and Day\n1 Omen of the Sun\n1 Spirited Companion\n1 The Eldest Reborn\n1 Mindwrack Harpy\n1 The Binding of the Titans\n1 Destiny Spinner\n1 Farseek\n1 Font of Fertility\n1 Greater Tanuki\n1 Khalni Heart Expedition\n1 Nessian Wanderer\n1 Omen of the Hunt\n1 Rampant Growth\n1 Binding the Old Gods\n1 Jukai Naturalist\n1 Nyx Weaver\n1 Satyr Enchanter\n1 Golgari Rot Farm\n1 Krosan Verge\n1 Orzhov Basilica\n1 Sandsteppe Citadel\n1 Selesnya Sanctuary\n1 Tainted Field\n1 Tainted Wood\n6 Plains\n5 Swamp\n8 Forest\n\n1 Anikthea, Hand of Erebos\n" },
    { key: "cmm_sliver", name: "Commander Masters Commander: Sliver Swarm (Commander precon)", colors: ["W","U","B","R","G"], desc: "Five-color Sliver tribal, led by Sliver Gravemother. (Wizards' official Commander Masters Commander deck, CMM)", checked: '2026-12-25', text: "1 Rukarumel, Biologist\n1 Regal Sliver\n1 Taunting Sliver\n1 Titan of Littjara\n1 Lazotep Sliver\n1 Capricious Sliver\n1 Descendants' Fury\n1 For the Ancestors\n1 Hatchery Sliver\n1 Bonescythe Sliver\n1 Cleansing Nova\n1 Harsh Mercy\n1 Galerider Sliver\n1 Synapse Sliver\n1 Crippling Fear\n1 Syphon Sliver\n1 Spiteful Sliver\n1 Brood Sliver\n1 Megantic Sliver\n1 Realmwalker\n1 Cloudshredder Sliver\n1 Decimate\n1 Sliver Hivelord\n1 Icon of Ancestry\n1 Vanquisher's Banner\n1 Canopy Vista\n1 Cinder Glade\n1 Exotic Orchard\n1 Irrigated Farmland\n1 Prairie Stream\n1 Scattered Groves\n1 Sheltered Thicket\n1 Smoldering Marsh\n1 Sunken Hollow\n1 Arcane Signet\n1 Fellwar Stone\n1 Sol Ring\n1 Ash Barrens\n1 Command Tower\n1 Path of Ancestry\n1 Constricting Sliver\n1 Sentinel Sliver\n1 Sinew Sliver\n1 Diffusion Sliver\n1 Distant Melody\n1 Shifting Sliver\n1 Windfall\n1 Winged Sliver\n1 Clot Sliver\n1 Crypt Sliver\n1 Blade Sliver\n1 Blur Sliver\n1 Bonesplitter Sliver\n1 Cleaving Sliver\n1 Hollowhead Sliver\n1 Striking Sliver\n1 Two-Headed Sliver\n1 Cultivate\n1 Farseek\n1 Gemhide Sliver\n1 Manaweft Sliver\n1 Might Sliver\n1 Nature's Lore\n1 Quick Sliver\n1 Three Visits\n1 Venom Sliver\n1 Crystalline Sliver\n1 Firewake Sliver\n1 Harmonic Sliver\n1 Hibernation Sliver\n1 Lavabelly Sliver\n1 Necrotic Sliver\n1 Herald's Horn\n1 Pillar of Origins\n1 Flood Plain\n1 Frontier Bivouac\n1 Grasslands\n1 Jungle Shrine\n1 Mountain Valley\n1 Mystic Monastery\n1 Nomad Outpost\n1 Opulent Palace\n1 Rocky Tar Pit\n1 Sandsteppe Citadel\n1 Savage Lands\n1 Seaside Citadel\n1 Secluded Courtyard\n1 Unclaimed Territory\n2 Plains\n2 Island\n2 Swamp\n2 Mountain\n3 Forest\n\n1 Sliver Gravemother\n" },
    { key: "nec_buckle", name: "Kamigawa: Neon Dynasty Commander: Buckle Up (Commander precon)", colors: ["W", "U"], desc: "Azorius Kotori, Pilot Prodigy: Vehicles, artifacts and crewing. (Wizards' official Kamigawa: Neon Dynasty Commander deck, NEC)", checked: '2026-12-25', text: "1 Shorikai, Genesis Engine\n1 Jace, Architect of Thought\n1 Drumbellower\n1 Ironsoul Enforcer\n1 Cyberdrive Awakener\n1 Kappa Cannoneer\n1 Katsumasa, the Animator\n1 Research Thief\n1 Aeronaut Admiral\n1 Cataclysmic Gearhulk\n1 Indomitable Archangel\n1 Myrsmith\n1 Sram, Senior Edificer\n1 Teshar, Ancestor's Apostle\n1 Emry, Lurker of the Loch\n1 Etherium Sculptor\n1 Master of Etherium\n1 Riddlesmith\n1 Sai, Master Thopterist\n1 Vedalken Engineer\n1 Whirler Rogue\n1 Arcanist's Owl\n1 Hanna, Ship's Navigator\n1 Raff Capashen, Ship's Mage\n1 Foundry Inspector\n1 Gold Myr\n1 Shimmer Myr\n1 Silver Myr\n1 Solemn Simulacrum\n1 Organic Extinction\n1 Universal Surveillance\n1 Thoughtcast\n1 Dance of the Manse\n1 Release to Memory\n1 Access Denied\n1 Armed and Armored\n1 Crush Contraband\n1 Dispatch\n1 Generous Gift\n1 Swords to Plowshares\n1 Reality Shift\n1 Aerial Surveyor\n1 Imposter Mech\n1 Imperial Recovery Unit\n1 Mobilizer Mech\n1 Prodigy's Prototype\n1 Surgehacker Mech\n1 Parhelion II\n1 Arcane Signet\n1 Azorius Signet\n1 Colossal Plow\n1 Cultivator's Caravan\n1 Fellwar Stone\n1 Mirage Mirror\n1 Peacewalker Colossus\n1 Raiders' Karve\n1 Skysovereign, Consul Flagship\n1 Smuggler's Copter\n1 Sol Ring\n1 Weatherlight\n1 Swift Reconfiguration\n1 Thopter Spy Network\n1 Command Tower\n1 Exotic Orchard\n1 Port Town\n1 Prairie Stream\n1 Skycloud Expanse\n1 Spire of Industry\n1 Temple of Enlightenment\n8 Plains\n7 Plains\n8 Island\n7 Island\n\n1 Kotori, Pilot Prodigy\n" },
    { key: "nec_upgrades", name: "Kamigawa: Neon Dynasty Commander: Upgrades Unleashed (Commander precon)", colors: ["R", "G"], desc: "Gruul Chishiro, the Shattered Blade: modified creatures, Auras, Equipment and counters. (Wizards' official Kamigawa: Neon Dynasty Commander deck, NEC)", checked: '2026-12-25', text: "1 Kaima, the Fractured Calm\n1 Ox of Agonas\n1 Akki Battle Squad\n1 Kami of Celebration\n1 Komainu Battle Armor\n1 Ascendant Acolyte\n1 Kosei, Penitent Warlord\n1 Rampant Rejuvenator\n1 Tanuki Transplanter\n1 Orochi Merge-Keeper\n1 Towashi Guide-Bot\n1 Walking Skyscraper\n1 Agitator Ant\n1 Goblin Razerunners\n1 Krenko, Tin Street Kingpin\n1 Taurean Mauler\n1 Acidic Slime\n1 Champion of Lambholt\n1 Fertilid\n1 Forgotten Ancient\n1 Genesis Hydra\n1 Loyal Guardian\n1 Primeval Protector\n1 Rishkar, Peema Renegade\n1 Sakura-Tribe Elder\n1 Spearbreaker Behemoth\n1 Whiptongue Hydra\n1 Grumgully, the Generous\n1 Ulasht, the Hate Seed\n1 Collision of Realms\n1 Smoke Spirits' Aid\n1 Chain Reaction\n1 Kodama's Reach\n1 Rampant Growth\n1 Rishkar's Expertise\n1 Shamanic Revelation\n1 Soul's Majesty\n1 Vastwood Surge\n1 Decimate\n1 Silkguard\n1 Chaos Warp\n1 Starstorm\n1 Beast Within\n1 Hunter's Insight\n1 Mage Slayer\n1 Arcane Signet\n1 Blackblade Reforged\n1 Bonehoard\n1 Fireshrieker\n1 Sol Ring\n1 Swiftfoot Boots\n1 Sword of Vengeance\n1 Unquenchable Fury\n1 Concord with the Kami\n1 One with the Kami\n1 Invigorating Hot Spring\n1 Elemental Mastery\n1 Shifting Shadow\n1 Bear Umbra\n1 Ordeal of Nylea\n1 Snake Umbra\n1 Rhythm of the Wild\n1 Cinder Glade\n1 Command Tower\n1 Exotic Orchard\n1 Game Trail\n1 Gruul Turf\n1 Mossfire Valley\n1 Opal Palace\n1 Oran-Rief, the Vastwood\n1 Raging Ravine\n1 Temple of Abandon\n6 Mountain\n6 Mountain\n8 Forest\n7 Forest\n\n1 Chishiro, the Shattered Blade\n" },
    { key: "clb_dissent", name: "Baldur's Gate Commander: Draconic Dissent (Commander precon)", colors: ["U", "R"], desc: "Izzet Firkraag, Cunning Instigator: goad your opponents' creatures, Dragons, Wizards and political cards. (Wizards' official Commander Legends: Battle for Baldur's Gate Commander deck, CLB)", checked: '2026-12-25', text: "1 Will Kenrith\n1 Rowan Kenrith\n1 Keiga, the Tide Star\n1 Pursued Whale\n1 Sly Instigator\n1 Agitator Ant\n1 Avatar of Slaughter\n1 Brash Taunter\n1 Chaos Dragon\n1 Drakuseth, Maw of Flames\n1 Geode Rager\n1 Goblin Spymaster\n1 Kazuul, Tyrant of the Cliffs\n1 Ryusei, the Falling Star\n1 Territorial Hellkite\n1 Thunder Dragon\n1 Vengeful Ancestor\n1 Warmonger Hellkite\n1 Niv-Mizzet, Parun\n1 Solemn Simulacrum\n1 Steel Hellkite\n1 Stuffy Doll\n1 Burnished Hart\n1 Sprite Dragon\n1 Aether Gale\n1 Curse of the Swine\n1 Blasphemous Act\n1 Chain Reaction\n1 Disrupt Decorum\n1 Compulsive Research\n1 Domineering Will\n1 Reins of Power\n1 Chaos Warp\n1 Midnight Clock\n1 Dragon's Hoard\n1 Arcane Signet\n1 Mind Stone\n1 Wayfarer's Bauble\n1 Bloodthirsty Blade\n1 Fellwar Stone\n1 Hedron Archive\n1 Izzet Signet\n1 Sol Ring\n1 Talisman of Creativity\n1 Dissipation Field\n1 The Akroan War\n1 Psychic Impetus\n1 Shiny Impetus\n1 Curse of Verbosity\n1 Propaganda\n1 Curse of Opulence\n1 Castle Vantress\n1 Desolate Lighthouse\n1 Kher Keep\n1 Temple of Epiphany\n1 Wandering Fumarole\n1 Command Tower\n1 Ash Barrens\n1 Izzet Boilerworks\n1 Myriad Landscape\n1 Path of Ancestry\n1 Prismari Campus\n1 Reliquary Tower\n1 Temple of the False God\n1 Terrain Generator\n3 Island\n3 Island\n3 Island\n3 Island\n3 Mountain\n3 Mountain\n3 Mountain\n3 Mountain\n1 Baeloth Barrityl, Entertainer\n1 Clan Crafter\n1 Artificer Class\n1 Astral Dragon\n1 Mocking Doppelganger\n1 Bothersome Quasit\n1 Death Kiss\n1 Loot Dispute\n1 Spectacular Showdown\n1 Angler Turtle\n\n1 Firkraag, Cunning Instigator\n" },
    { key: "clb_exile", name: "Baldur's Gate Commander: Exit from Exile (Commander precon)", colors: ["R", "G"], desc: "Gruul Faldorn, Dread Wolf Herald: cast spells from exile, foretell, suspend and the initiative. (Wizards' official Commander Legends: Battle for Baldur's Gate Commander deck, CLB)", checked: '2026-12-25', text: "1 Vivien, Champion of the Wilds\n1 Xenagos, the Reveler\n1 Aurora Phoenix\n1 Bonecrusher Giant // Stomp\n1 Dire Fleet Daredevil\n1 Dream Pillager\n1 Etali, Primal Storm\n1 Greater Gargadon\n1 Izzet Chemister\n1 Laelia, the Blade Reforged\n1 Tectonic Giant\n1 Urabrask the Hidden\n1 Wild-Magic Sorcerer\n1 Arasta of the Endless Web\n1 Battle Mammoth\n1 End-Raze Forerunners\n1 Hornet Queen\n1 Lovestruck Beast // Heart's Desire\n1 Managorger Hydra\n1 Sweet-Gum Recluse\n1 Embereth Shieldbreaker // Battle Display\n1 Sakura-Tribe Elder\n1 Bloodbraid Elf\n1 Grumgully, the Generous\n1 Ignite the Future\n1 Jeska's Will\n1 Mizzium Mortars\n1 Ezuri's Predation\n1 Escape to the Wilds\n1 Nature's Lore\n1 Light Up the Stage\n1 Beanstalk Giant // Fertile Footsteps\n1 Cultivate\n1 Explore\n1 Kodama's Reach\n1 Search for Tomorrow\n1 Terramorph\n1 Three Visits\n1 Return of the Wildspeaker\n1 Demon Bolt\n1 Beast Within\n1 Natural Reclamation\n1 Chaos Wand\n1 Arcane Signet\n1 Sol Ring\n1 Outpost Siege\n1 Stolen Strategy\n1 Warstorm Surge\n1 Primeval Bounty\n1 Sandwurm Convergence\n1 Castle Embereth\n1 Cinder Glade\n1 Game Trail\n1 Kessig Wolf Run\n1 Mossfire Valley\n1 Mosswort Bridge\n1 Raging Ravine\n1 Spinerock Knoll\n1 Temple of Abandon\n1 Command Tower\n1 Ash Barrens\n1 Blighted Woodland\n1 Gruul Turf\n1 Highland Forest\n1 Myriad Landscape\n1 Temple of the False God\n3 Mountain\n3 Mountain\n3 Mountain\n2 Mountain\n3 Forest\n3 Forest\n3 Forest\n3 Forest\n1 Durnan of the Yawning Portal\n1 Passionate Archaeologist\n1 Delayed Blast Fireball\n1 Nalfeshnee\n1 Green Slime\n1 Journey to the Lost City\n1 Tlincalli Hunter // Retrieve Prey\n1 Venture Forth\n1 Sarevok's Tome\n1 Volcanic Torrent\n\n1 Faldorn, Dread Wolf Herald\n" },
    { key: "clb_flayarrrs", name: "Baldur's Gate Commander: Mind Flayarrrs (Commander precon)", colors: ["U", "B"], desc: "Dimir Captain N'ghathrod: Horrors, exploit, mill and stealing from graveyards. (Wizards' official Commander Legends: Battle for Baldur's Gate Commander deck, CLB)", checked: '2026-12-25', text: "1 Chasm Skulker\n1 Forgotten Creation\n1 Grazilaxx, Illithid Scholar\n1 Hullbreaker Horror\n1 Mind Flayer\n1 Overcharged Amalgam\n1 Sludge Monster\n1 Wharf Infiltrator\n1 Dark Hatchling\n1 Dross Harvester\n1 Guiltfeeder\n1 Hunted Horror\n1 Nighthowler\n1 Nihilith\n1 Sewer Nemesis\n1 Woe Strider\n1 Consuming Aberration\n1 Nemesis of Reason\n1 Phyrexian Revoker\n1 Psychosis Crawler\n1 Spellskite\n1 Dauthi Horror\n1 Dusk Mangler\n1 Phyrexian Rager\n1 Plague Spitter\n1 Ravenous Chupacabra\n1 Fractured Sanity\n1 Crippling Fear\n1 Hex\n1 In Garruk's Wake\n1 Feed the Swarm\n1 Syphon Mind\n1 Extract from Darkness\n1 Pull from Tomorrow\n1 Curtains' Call\n1 Memory Plunder\n1 Fact or Fiction\n1 Drown in the Loch\n1 Arcane Signet\n1 Mind Stone\n1 Dimir Keyrune\n1 Dimir Signet\n1 Everflowing Chalice\n1 Herald's Horn\n1 Lightning Greaves\n1 Mindcrank\n1 Sol Ring\n1 Talisman of Dominance\n1 Thought Vessel\n1 Leyline of Anticipation\n1 Reflections of Littjara\n1 Black Market\n1 Choked Estuary\n1 Creeping Tar Pit\n1 Darkwater Catacombs\n1 Drownyard Temple\n1 Exotic Orchard\n1 Nephalia Drownyard\n1 River of Tears\n1 Sunken Hollow\n1 Temple of Deceit\n1 Command Tower\n1 Ash Barrens\n1 Dimir Aqueduct\n1 Myriad Landscape\n1 Path of Ancestry\n1 Port of Karfell\n1 Rogue's Passage\n1 Tainted Isle\n1 Temple of the False God\n3 Island\n2 Island\n2 Island\n2 Island\n3 Swamp\n3 Swamp\n3 Swamp\n2 Swamp\n1 Zellix, Sanity Flayer\n1 Haunted One\n1 Aboleth Spawn\n1 Endless Evil\n1 Grell Philosopher\n1 Psionic Ritual\n1 Brainstealer Dragon\n1 From the Catacombs\n1 Uchuulon\n\n1 Captain N'ghathrod\n" },
    { key: "clb_party", name: "Baldur's Gate Commander: Party Time (Commander precon)", colors: ["W", "B"], desc: "Orzhov Nalia de'Arnise: a full party of Clerics, Rogues, Warriors and Wizards. (Wizards' official Commander Legends: Battle for Baldur's Gate Commander deck, CLB)", checked: '2026-12-25', text: "1 Archpriest of Iona\n1 Bygone Bishop\n1 Eight-and-a-Half-Tails\n1 Frontline Medic\n1 Galepowder Mage\n1 Glorious Protector\n1 Jazal Goldmane\n1 Magus of the Balance\n1 Mikaeus, the Lunarch\n1 Mirror Entity\n1 Order of Whiteclay\n1 Selfless Spirit\n1 Solemn Recruit\n1 Squad Commander\n1 Bloodsoaked Champion\n1 Butcher of Malakir\n1 Calculating Lich\n1 Dire Fleet Ravager\n1 Gonti, Lord of Luxury\n1 Grim Haruspex\n1 Grim Hireling\n1 Mardu Strike Leader\n1 Mindblade Render\n1 Nighthawk Scavenger\n1 Pontiff of Blight\n1 Puppeteer Clique\n1 Felisa, Fang of Silverquill\n1 High Priest of Penance\n1 Aven Mindcensor\n1 Irregular Cohort\n1 Mage's Attendant\n1 Mother of Runes\n1 Priest of Ancient Lore\n1 Rumor Gatherer\n1 Valiant Changeling\n1 Changeling Outcast\n1 Corpse Augur\n1 Malakir Blood-Priest\n1 Zulaport Cutthroat\n1 Austere Command\n1 Dusk // Dawn\n1 Sevinne's Reclamation\n1 Thwart the Grave\n1 Unbreakable Formation\n1 Despark\n1 Maskwood Nexus\n1 Arcane Signet\n1 Orzhov Signet\n1 Skullclamp\n1 Sol Ring\n1 Talisman of Hierarchy\n1 Firja's Retribution\n1 Castle Locthwain\n1 Mutavault\n1 Shambling Vent\n1 Temple of Silence\n1 Vault of the Archangel\n1 War Room\n1 Windbrisk Heights\n1 Command Tower\n1 Ash Barrens\n1 Bojuka Bog\n1 Mortuary Mire\n1 Myriad Landscape\n1 Orzhov Basilica\n1 Path of Ancestry\n1 Snowfield Sinkhole\n1 Starlit Sanctum\n1 Tainted Field\n3 Plains\n3 Plains\n2 Plains\n2 Plains\n3 Swamp\n3 Swamp\n2 Swamp\n2 Swamp\n1 Burakos, Party Leader\n1 Folk Hero\n1 Deep Gnome Terramancer\n1 Harper Recruiter\n1 Seasoned Dungeoneer\n1 Stick Together\n1 Black Market Connections\n1 Solemn Doomguide\n1 Multiclass Baldric\n1 Crib Swap\n\n1 Nalia de'Arnise\n" },
    { key: "ncc_brokers", name: "Streets of New Capenna Commander: Bedecked Brokers (Commander precon)", colors: ["G", "W", "U"], desc: "Bant Perrie, the Pulverizer: counters of every kind, shield counters, flying counters and proliferate. (Wizards' official Streets of New Capenna Commander deck, NCC)", checked: '2026-12-24', text: "1 Kros, Defense Contractor\n1 Ajani Unyielding\n1 Angelic Sleuth\n1 Aven Courier\n1 Aven Mimeomancer\n1 Avenging Huntbonder\n1 Bribe Taker\n1 Crystalline Giant\n1 Devoted Druid\n1 Denry Klin, Editor in Chief\n1 Evolution Sage\n1 Fathom Mage\n1 Forgotten Ancient\n1 Grateful Apparition\n1 Incubation Druid\n1 Jenara, Asura of War\n1 Luminarch Aspirant\n1 Park Heights Maverick\n1 Rishkar, Peema Renegade\n1 Roalesk, Apex Hybrid\n1 Scavenging Ooze\n1 Shield Broker\n1 Skyboon Evangelist\n1 Skyship Plunderer\n1 Slippery Bogbonder\n1 Steelbane Hydra\n1 Thrummingbird\n1 Vorel of the Hull Clade\n1 Wall of Roots\n1 Wickerbough Elder\n1 Wingspan Mentor\n1 Declaration in Stone\n1 Damning Verdict\n1 Planar Outburst\n1 Tezzeret's Gambit\n1 Rishkar's Expertise\n1 Urban Evolution\n1 Bant Charm\n1 Brokers Charm\n1 Brokers Confluence\n1 Contractual Safeguard\n1 Exotic Pets\n1 Generous Gift\n1 Storm of Forms\n1 Family's Favor\n1 Hoofprints of the Stag\n1 Primal Empathy\n1 Resourceful Defense\n1 Together Forever\n1 Agent's Toolkit\n1 Arcane Signet\n1 Commander's Sphere\n1 Everflowing Chalice\n1 Fellwar Stone\n1 Gavel of the Righteous\n1 Midnight Clock\n1 Oblivion Stone\n1 Oracle's Vault\n1 Power Conduit\n1 Sol Ring\n1 Swiftfoot Boots\n1 Ash Barrens\n1 Bant Panorama\n1 Brokers Hideout\n1 Canopy Vista\n1 Command Tower\n1 Exotic Orchard\n1 Flooded Grove\n1 Fortified Village\n1 Gavony Township\n1 Karn's Bastion\n1 Littjara Mirrorlake\n1 Llanowar Reborn\n1 Myriad Landscape\n1 Nesting Grounds\n1 Path of Ancestry\n1 Port Town\n1 Prairie Stream\n1 Seaside Citadel\n1 Skycloud Expanse\n1 Sungrass Prairie\n1 Temple of Mystery\n1 Vivid Creek\n1 Vivid Grove\n1 Vivid Meadow\n3 Forest\n2 Forest\n2 Island\n2 Island\n3 Plains\n2 Plains\n\n1 Perrie, the Pulverizer\n" },
    { key: "ncc_cabaretti", name: "Streets of New Capenna Commander: Cabaretti Cacophony (Commander precon)", colors: ["R", "G", "W"], desc: "Naya Kitt Kanto, Mayhem Diva: Citizens, goad, big attacks and parties. (Wizards' official Streets of New Capenna Commander deck, NCC)", checked: '2026-12-24', text: "1 Phabine, Boss's Confidant\n1 Leafkin Druid\n1 Sakura-Tribe Elder\n1 Agitator Ant\n1 Bess, Soul Nourisher\n1 Champion of Lambholt\n1 Magus of the Wheel\n1 Orzhov Advokist\n1 Rumor Gatherer\n1 Scute Swarm\n1 Selvala, Explorer Returned\n1 Wood Elves\n1 Zurzoth, Chaos Rider\n1 Arasta of the Endless Web\n1 Life of the Party\n1 Master of Ceremonies\n1 Rose Room Treasurer\n1 Sizzling Soloist\n1 Boss's Chauffeur\n1 Gahiji, Honored One\n1 Kazuul, Tyrant of the Cliffs\n1 Thunderfoot Baloth\n1 Cabaretti Confluence\n1 Camaraderie\n1 Cultivate\n1 Fell the Mighty\n1 Harmonize\n1 Indulge // Excess\n1 Martial Coup\n1 Seize the Spotlight\n1 Shamanic Revelation\n1 Sylvan Offering\n1 Vivien's Stampede\n1 Artifact Mutation\n1 Aura Mutation\n1 Beast Within\n1 Boros Charm\n1 Cabaretti Charm\n1 Crash the Party\n1 Call the Coppercoats\n1 Grand Crescendo\n1 March of the Multitudes\n1 Path to Exile\n1 Sol Ring\n1 Arcane Signet\n1 Bloodthirsty Blade\n1 Fellwar Stone\n1 Idol of Oblivion\n1 Commander's Sphere\n1 Scepter of Celebration\n1 False Floor\n1 Intangible Virtue\n1 Awakening Zone\n1 Beastmaster Ascension\n1 Duelist's Heritage\n1 Killer Service\n1 Prosperous Partnership\n1 Felidar Retreat\n1 Outpost Siege\n1 Assemble the Legion\n1 Sandwurm Convergence\n1 Ash Barrens\n1 Cabaretti Courtyard\n1 Canopy Vista\n1 Castle Ardenvale\n1 Castle Embereth\n1 Cinder Glade\n1 Command Tower\n1 Exotic Orchard\n1 Fortified Village\n1 Game Trail\n1 Jungle Shrine\n1 Mossfire Valley\n1 Myriad Landscape\n1 Naya Panorama\n1 Path of Ancestry\n1 Rugged Prairie\n1 Sungrass Prairie\n1 Temple of Triumph\n1 Thriving Bluff\n1 Thriving Grove\n1 Thriving Heath\n1 Windbrisk Heights\n2 Plains\n2 Plains\n2 Mountain\n2 Mountain\n4 Forest\n4 Forest\n\n1 Kitt Kanto, Mayhem Diva\n" },
    { key: "ncc_maestros", name: "Streets of New Capenna Commander: Maestros Massacre (Commander precon)", colors: ["U", "B", "R"], desc: "Grixis Anhelo, the Painter: instants and sorceries, copying spells and casting them again. (Wizards' official Streets of New Capenna Commander deck, NCC)", checked: '2026-12-24', text: "1 Parnesse, the Subtle Brush\n1 Bloodsoaked Champion\n1 Cormela, Glamour Thief\n1 Dogged Detective\n1 Goblin Electromancer\n1 Kess, Dissident Mage\n1 Puppeteer Clique\n1 Rekindling Phoenix\n1 Spellbinding Soprano\n1 Squee, the Immortal\n1 Sinister Concierge\n1 Syrix, Carrier of the Flame\n1 Skyclave Shade\n1 Woe Strider\n1 Army of the Damned\n1 Bedevil\n1 Call the Skybreaker\n1 Chain Reaction\n1 Clone Legion\n1 Damnable Pact\n1 Deep Analysis\n1 Drawn from Dreams\n1 Dread Summons\n1 Feed the Swarm\n1 Flawless Forgery\n1 Hex\n1 Maestros Confluence\n1 Make an Example\n1 Ponder\n1 Preordain\n1 Reign of the Pit\n1 River's Rebuke\n1 Sever the Bloodline\n1 Talrand's Invocation\n1 Xander's Pact\n1 Zndrsplt's Judgment\n1 A Little Chat\n1 Dig Through Time\n1 Fact or Fiction\n1 Frantic Search\n1 Maestros Charm\n1 Mystic Confluence\n1 Waste Management\n1 Arcane Signet\n1 Audacious Swap\n1 Body Count\n1 Commander's Sphere\n1 Dimir Signet\n1 Fellwar Stone\n1 Izzet Signet\n1 Lightning Greaves\n1 Rakdos Signet\n1 Sol Ring\n1 Mimic Vat\n1 Smuggler's Buggy\n1 Twinning Staff\n1 Wayfarer's Bauble\n1 Cryptic Pursuit\n1 Determined Iteration\n1 Double Vision\n1 Extravagant Replication\n1 Rite of the Raging Storm\n1 Maestros Theater\n1 Ash Barrens\n1 Command Tower\n1 Crumbling Necropolis\n1 Grixis Panorama\n1 Myriad Landscape\n1 Path of Ancestry\n1 Thriving Bluff\n1 Thriving Isle\n1 Thriving Moor\n1 Cascade Bluffs\n1 Choked Estuary\n1 Darkwater Catacombs\n1 Exotic Orchard\n1 Foreboding Ruins\n1 Shadowblood Ridge\n1 Smoldering Marsh\n1 Sunken Hollow\n1 Temple of Epiphany\n4 Island\n3 Island\n3 Swamp\n3 Swamp\n3 Mountain\n2 Mountain\n\n1 Anhelo, the Painter\n" },
    { key: "ncc_obscura", name: "Streets of New Capenna Commander: Obscura Operation (Commander precon)", colors: ["W", "U", "B"], desc: "Esper Kamiz, Obscura Oculus: connive, unblockable attackers, the monarch and copies. (Wizards' official Streets of New Capenna Commander deck, NCC)", checked: '2026-12-24', text: "1 Tivit, Seller of Secrets\n1 Aerial Extortionist\n1 Cephalid Facetaker\n1 Skyway Robber\n1 Misfortune Teller\n1 Oskar, Rubbish Reclaimer\n1 Silent-Blade Oni\n1 Wrexial, the Risen Deep\n1 Alela, Artful Provocateur\n1 Fallen Shinobi\n1 Drana, Liberator of Malakir\n1 Archon of Coronation\n1 Sun Titan\n1 Champion of Wits\n1 Chasm Skulker\n1 Ghostly Pilferer\n1 Identity Thief\n1 Nadir Kraken\n1 Custodi Lich\n1 Graveblade Marauder\n1 Daxos of Meletis\n1 Dragonlord Ojutai\n1 Shadowmage Infiltrator\n1 Thief of Sanity\n1 Daring Saboteur\n1 Looter il-Kor\n1 Whirler Rogue\n1 Inkfathom Witch\n1 Jailbreak\n1 Writ of Return\n1 Austere Command\n1 Dusk // Dawn\n1 Stolen Identity\n1 Nightmare Unmaking\n1 Profane Command\n1 Treasure Cruise\n1 An Offer You Can't Refuse\n1 Change of Plans\n1 Lethal Scheme\n1 Obscura Charm\n1 Obscura Confluence\n1 Commit // Memory\n1 Utter End\n1 Swords to Plowshares\n1 In Too Deep\n1 Life Insurance\n1 Smuggler's Share\n1 Arcane Signet\n1 Azorius Signet\n1 Commander's Sphere\n1 Currency Converter\n1 Dimir Signet\n1 Fellwar Stone\n1 Mask of Riddles\n1 Mask of the Schemer\n1 Orzhov Signet\n1 Quietus Spike\n1 Strionic Resonator\n1 Sol Ring\n1 Swiftfoot Boots\n1 Wayfarer's Bauble\n1 Fetid Heath\n1 Creeping Tar Pit\n1 Sunken Hollow\n1 Choked Estuary\n1 Arcane Sanctum\n1 Darkwater Catacombs\n1 Exotic Orchard\n1 Port Town\n1 Prairie Stream\n1 Skycloud Expanse\n1 Temple of Silence\n1 Ash Barrens\n1 Command Tower\n1 Esper Panorama\n1 Myriad Landscape\n1 Obscura Storefront\n1 Path of Ancestry\n1 Rogue's Passage\n1 Thriving Heath\n1 Thriving Isle\n1 Thriving Moor\n3 Plains\n2 Plains\n3 Island\n3 Island\n3 Swamp\n3 Swamp\n\n1 Kamiz, Obscura Oculus\n" },
    { key: "ncc_riveteers", name: "Streets of New Capenna Commander: Riveteers Rampage (Commander precon)", colors: ["B", "R", "G"], desc: "Jund Henzie \"Toolbox\" Torre: blitz creatures, Treasures and sacrifice. (Wizards' official Streets of New Capenna Commander deck, NCC)", checked: '2026-12-24', text: "1 The Beamtown Bullies\n1 Jolene, the Plunder Queen\n1 Caldaia Guardian\n1 Mezzio Mugger\n1 Wave of Rats\n1 Weathered Sentinels\n1 Bellowing Mauler\n1 Grime Gorger\n1 First Responder\n1 Deathbringer Regent\n1 Disciple of Bolas\n1 Noxious Gearhulk\n1 Etali, Primal Storm\n1 Inferno Titan\n1 Stalking Vengeance\n1 Avenger of Zendikar\n1 Giant Adephage\n1 Greenwarden of Murasa\n1 Mitotic Slime\n1 Thragtusk\n1 Treeshaker Chimera\n1 Woodfall Primus\n1 World Shaper\n1 Kresh the Bloodbraided\n1 Solemn Simulacrum\n1 Artisan of Kozilek\n1 Indrik Stomphowler\n1 Overgrown Battlement\n1 Temur Sabertooth\n1 Riveteers Confluence\n1 Aether Snap\n1 Painful Truths\n1 Blasphemous Act\n1 Life's Legacy\n1 Victimize\n1 Explore\n1 Farseek\n1 Kodama's Reach\n1 Migration Path\n1 Rampant Growth\n1 Chaos Warp\n1 Riveteers Charm\n1 Windgrace's Judgment\n1 Terminate\n1 Arcane Signet\n1 Commander's Sphere\n1 Fellwar Stone\n1 Sol Ring\n1 Dodgy Jalopy\n1 Glittering Stockpile\n1 Lifecrafter's Bestiary\n1 Protection Racket\n1 Industrial Advancement\n1 Rain of Riches\n1 Turf War\n1 Next of Kin\n1 Evolutionary Leap\n1 Warstorm Surge\n1 Garruk's Uprising\n1 Deathreap Ritual\n1 Cinder Glade\n1 Exotic Orchard\n1 Foreboding Ruins\n1 Game Trail\n1 Kessig Wolf Run\n1 Mossfire Valley\n1 Mosswort Bridge\n1 Shadowblood Ridge\n1 Smoldering Marsh\n1 Spinerock Knoll\n1 Temple of Malady\n1 Twilight Mire\n1 Ash Barrens\n1 Blighted Woodland\n1 Command Tower\n1 Jund Panorama\n1 Myriad Landscape\n1 Path of Ancestry\n1 Riveteers Overlook\n1 Savage Lands\n1 Temple of the False God\n1 Thriving Bluff\n1 Thriving Grove\n1 Thriving Moor\n2 Swamp\n2 Swamp\n3 Mountain\n2 Mountain\n3 Forest\n3 Forest\n\n1 Henzie \"Toolbox\" Torre\n" },
    { key: "woc_fae", name: "Wilds of Eldraine Commander: Fae Dominion (Commander precon)", colors: ["U", "B"], desc: "Dimir Tegwyll, Duke of Splendor: Faeries that goad, copy and steal on other players' turns. (Wizards' official Wilds of Eldraine Commander deck, WOC)", checked: '2026-12-24', text: "1 Alela, Cunning Conqueror\n1 Archmage of Echoes\n1 Malleable Impostor\n1 Misleading Signpost\n1 Shadow Puppeteers\n1 Blightwing Bandit\n1 Faerie Bladecrafter\n1 Nettling Nuisance\n1 Tegwyll's Scouring\n1 Brazen Borrower // Petty Theft\n1 Dig Through Time\n1 Faerie Formation\n1 Glen Elendra Archmage\n1 Hullbreaker Horror\n1 Illusionist's Gambit\n1 Midnight Clock\n1 Perplexing Test\n1 Reflections of Littjara\n1 Scion of Oona\n1 Sower of Temptation\n1 Theoretical Duplication\n1 Kindred Dominance\n1 Nightmare Unmaking\n1 Puppeteer Clique\n1 Rankle, Master of Pranks\n1 Thrilling Encore\n1 Glen Elendra Liege\n1 Nymris, Oona's Trickster\n1 Oona, Queen of the Fae\n1 Choked Estuary\n1 Darkwater Catacombs\n1 Exotic Orchard\n1 Secluded Glen\n1 Sunken Hollow\n1 Temple of Deceit\n1 Mocking Sprite\n1 Picklock Prankster // Free the Fae\n1 Spell Stutter\n1 Obyra, Dreaming Duelist\n1 Spellscorn Coven // Take It Back\n1 Arcane Denial\n1 Cloud of Faeries\n1 Consider\n1 Distant Melody\n1 Fact or Fiction\n1 Faerie Seer\n1 Frantic Search\n1 Hypnotic Sprite // Mesmeric Glare\n1 Keep Watch\n1 Nightveil Sprite\n1 Opt\n1 Quickling\n1 Reality Shift\n1 Reconnaissance Mission\n1 Repulse\n1 Run Away Together\n1 Snap\n1 Reckless Spite\n1 Halo Forager\n1 Arcane Signet\n1 Dimir Signet\n1 Fellwar Stone\n1 Mind Stone\n1 Sol Ring\n1 Talisman of Dominance\n1 Wayfarer's Bauble\n1 Bojuka Bog\n1 Command Tower\n1 Dimir Aqueduct\n1 Faerie Conclave\n1 Myriad Landscape\n1 Path of Ancestry\n1 Tainted Isle\n1 Temple of the False God\n7 Island\n6 Island\n6 Swamp\n6 Swamp\n\n1 Tegwyll, Duke of Splendor" },
    { key: "woc_virtue", name: "Wilds of Eldraine Commander: Virtue and Valor (Commander precon)", colors: ["G", "W"], desc: "Selesnya Ellivere of the Wild Court: Role tokens and Auras. (Wizards' official Wilds of Eldraine Commander deck, WOC)", checked: '2026-12-24', text: "1 Gylwain, Casting Director\n1 Liberated Livestock\n1 Ox Drover\n1 Songbirds' Blessing\n1 Unfinished Business\n1 Giant Inheritance\n1 Knickknack Ouphe\n1 Loamcrafter Faun\n1 Timber Paladin\n1 Ajani's Chosen\n1 Angelic Destiny\n1 Archon of Sun's Grace\n1 Austere Command\n1 Celestial Archon\n1 Daybreak Coronet\n1 Eidolon of Countless Battles\n1 Kor Spiritdancer\n1 Mantle of the Ancients\n1 Realm-Cloaked Giant // Cast Off\n1 Retether\n1 Shalai, Voice of Plenty\n1 Starfield Mystic\n1 Sun Titan\n1 Timely Ward\n1 Tithe Taker\n1 Umbra Mystic\n1 Winds of Rath\n1 Bear Umbra\n1 Eidolon of Blossoms\n1 Enchantress's Presence\n1 Indomitable Might\n1 Rishkar's Expertise\n1 Sanctum Weaver\n1 Setessan Champion\n1 Verdant Embrace\n1 Canopy Vista\n1 Castle Ardenvale\n1 Fortified Village\n1 Hall of Heliod's Generosity\n1 Sungrass Prairie\n1 Temple of Plenty\n1 Danitha Capashen, Paragon\n1 Ethereal Armor\n1 Generous Gift\n1 Sage's Reverie\n1 Spectral Steel\n1 Swords to Plowshares\n1 Transcendent Envoy\n1 Ancestral Mask\n1 Aura Gnarlid\n1 Careful Cultivation\n1 Destiny Spinner\n1 Fertile Ground\n1 Kenrith's Transformation\n1 Paradise Druid\n1 Snake Umbra\n1 Sylvan Ranger\n1 Utopia Sprawl\n1 Warbriar Blessing\n1 Jukai Naturalist\n1 Pollenbright Wings\n1 Siona, Captain of the Pyleas\n1 Arcane Signet\n1 Sol Ring\n1 Command Tower\n1 Krosan Verge\n1 Myriad Landscape\n1 Vitu-Ghazi, the City-Tree\n1 Tanglespan Lookout\n1 Syr Armont, the Redeemer\n8 Forest\n7 Forest\n7 Plains\n7 Plains\n\n1 Ellivere of the Wild Court" },
    { key: "ltc_elven", name: "The Lord of the Rings Commander: Elven Council (Commander precon)", colors: ["G", "U"], desc: "Simic Galadriel, Elven-Queen: Elves, voting, copying big spells and making the Ring tempt you. (Wizards' official Lord of the Rings: Tales of Middle-earth Commander deck, LTC)", checked: '2026-12-24', text: "1 Gandalf, Westward Voyager\n1 Raise the Palisade\n1 Trap the Trespassers\n1 Arwen, Weaver of Hope\n1 Galadhrim Ambush\n1 Haldir, Lórien Lieutenant\n1 Legolas Greenleaf\n1 Mirkwood Elk\n1 Travel Through Caradhras\n1 Windswift Slice\n1 Círdan the Shipwright\n1 Elrond of the White Council\n1 Erestor of the Council\n1 Mirkwood Trapper\n1 Radagast, Wizard of Wilds\n1 Sail into the West\n1 Song of Eärendil\n1 Lothlórien Blade\n1 Model of Unity\n1 Colossal Whale\n1 Devastation Tide\n1 Mystic Confluence\n1 Plea for Power\n1 Swan Song\n1 Asceticism\n1 Elvish Archdruid\n1 Elvish Piper\n1 Elvish Warmaster\n1 Genesis Wave\n1 Heroic Intervention\n1 Hornet Queen\n1 Inscription of Abundance\n1 Overwhelming Stampede\n1 Realm Seekers\n1 Seeds of Renewal\n1 Sylvan Offering\n1 Exotic Orchard\n1 Flooded Grove\n1 Hinterland Harbor\n1 Rejuvenating Springs\n1 Vineglimmer Snarl\n1 Lórien Revealed\n1 Celeborn the Wise\n1 Elven Farsight\n1 Wose Pathfinder\n1 Learn from the Past\n1 Opt\n1 Preordain\n1 Arbor Elf\n1 Beast Within\n1 Cultivate\n1 Elvish Mystic\n1 Elvish Visionary\n1 Farhaven Elf\n1 Mirror of Galadriel\n1 Lignify\n1 Paradise Druid\n1 Rampant Growth\n1 Reclamation Sage\n1 Wood Elves\n1 Growth Spiral\n1 Arcane Signet\n1 Commander's Sphere\n1 Lightning Greaves\n1 Sol Ring\n1 Whispersilk Cloak\n1 Ash Barrens\n1 Command Tower\n1 Field of Ruin\n1 Lonely Sandbar\n1 Thornwood Falls\n1 Tranquil Thicket\n1 Woodland Stream\n11 Island\n15 Forest\n\n1 Galadriel, Elven-Queen" },
    { key: "ltc_food", name: "The Lord of the Rings Commander: Food and Fellowship (Commander precon)", colors: ["W", "B", "G"], desc: "Abzan Frodo and Sam: Foods, lifegain and Halflings. (Wizards' official Lord of the Rings: Tales of Middle-earth Commander deck, LTC)", checked: '2026-12-24', text: "1 Field-Tested Frying Pan\n1 The Gaffer\n1 Gwaihir, Greatest of the Eagles\n1 Of Herbs and Stewed Rabbit\n1 Gollum, Obsessed Stalker\n1 Lobelia, Defender of Bag End\n1 Rapacious Guest\n1 Assemble the Entmoot\n1 Feasting Hobbit\n1 Motivated Pony\n1 Prize Pig\n1 Banquet Guests\n1 Bilbo, Birthday Celebrant\n1 Farmer Cotton\n1 Merry, Warden of Isengard\n1 Pippin, Warden of Isengard\n1 Treebeard, Gracious Host\n1 Hithlain Rope\n1 Call for Unity\n1 Dawn of Hope\n1 Dusk // Dawn\n1 Fell the Mighty\n1 Fumigate\n1 Mentor of the Meek\n1 Sanguine Bond\n1 Toxic Deluge\n1 Birds of Paradise\n1 Gilded Goose\n1 Woodfall Primus\n1 Anguished Unmaking\n1 Chromatic Lantern\n1 Trading Post\n1 Well of Lost Dreams\n1 Brushland\n1 Canopy Vista\n1 Exotic Orchard\n1 Fortified Village\n1 Isolated Chapel\n1 Murmuring Bosk\n1 Necroblossom Snarl\n1 Scattered Groves\n1 Shineshadow Snarl\n1 Sunpetal Grove\n1 Woodland Cemetery\n1 Eagles of the North\n1 Landroval, Horizon Witness\n1 Rosie Cotton of South Lane\n1 Shire Shirriff\n1 Mirkwood Bats\n1 Generous Ent\n1 Path to Exile\n1 Swords to Plowshares\n1 Revive the Shire\n1 Butterbur, Bree Innkeeper\n1 Crypt Incursion\n1 Go for the Throat\n1 Night's Whisper\n1 Cultivate\n1 Essence Warden\n1 Farseek\n1 Great Oak Guardian\n1 Harmonize\n1 Orchard Strider\n1 Prosperous Innkeeper\n1 Shire Terrace\n1 Tireless Provisioner\n1 Mortify\n1 Savvy Hunter\n1 Arcane Signet\n1 Commander's Sphere\n1 Pristine Talisman\n1 Sol Ring\n1 Access Tunnel\n1 Ash Barrens\n1 Command Tower\n1 Evolving Wilds\n1 Ghost Quarter\n1 Graypelt Refuge\n1 Path of Ancestry\n1 Rogue's Passage\n1 Sandsteppe Citadel\n1 Scoured Barrens\n4 Plains\n4 Swamp\n8 Forest\n\n1 Frodo, Adventurous Hobbit\n1 Sam, Loyal Attendant" },
    { key: "ltc_hosts", name: "The Lord of the Rings Commander: The Hosts of Mordor (Commander precon)", colors: ["U", "B", "R"], desc: "Grixis Sauron, Lord of the Rings: Orc Army tokens, Wraiths and the Ring. (Wizards' official Lord of the Rings: Tales of Middle-earth Commander deck, LTC)", checked: '2026-12-24', text: "1 Saruman, the White Hand\n1 Corsairs of Umbar\n1 Monstrosity of the Lake\n1 Subjugate the Hobbits\n1 Shelob, Dread Weaver\n1 Cavern-Hoard Dragon\n1 Orcish Siegemaster\n1 Rampaging War Mammoth\n1 The Balrog of Moria\n1 Gríma, Saruman's Footman\n1 In the Darkness Bind Them\n1 Lidless Gaze\n1 Lord of the Nazgûl\n1 Moria Scavenger\n1 Summons of Saruman\n1 Too Greedily, Too Deep\n1 Wake the Dragon\n1 Relic of Sauron\n1 The Black Gate\n1 Decree of Pain\n1 Languish\n1 Living Death\n1 Reanimate\n1 Blasphemous Act\n1 Goblin Dark-Dwellers\n1 Inferno Titan\n1 Knollspine Dragon\n1 Scourge of the Throne\n1 Siege-Gang Commander\n1 Treasure Nabber\n1 Hostage Taker\n1 Notion Thief\n1 Choked Estuary\n1 Desolate Lighthouse\n1 Dragonskull Summit\n1 Drowned Catacomb\n1 Foreboding Ruins\n1 Frostboil Snarl\n1 Smoldering Marsh\n1 Sulfur Falls\n1 Sulfurous Springs\n1 Sunken Hollow\n1 Underground River\n1 Treason of Isengard\n1 Bitter Downfall\n1 Troll of Khazad-dûm\n1 Voracious Fell Beast\n1 Fiery Inscription\n1 Grishnákh, Brash Instigator\n1 Arcane Denial\n1 Boon of the Wish-Giver\n1 Consider\n1 Deep Analysis\n1 Fact or Fiction\n1 Forbidden Alchemy\n1 Feed the Swarm\n1 Merciless Executioner\n1 Revenge of Ravens\n1 Anger\n1 Faithless Looting\n1 The Mouth of Sauron\n1 Goblin Cratermaker\n1 Guttersnipe\n1 Shiny Impetus\n1 Thrill of Possibility\n1 Extract from Darkness\n1 Arcane Signet\n1 Basalt Monolith\n1 Commander's Sphere\n1 Everflowing Chalice\n1 Mind Stone\n1 Sol Ring\n1 Worn Powerstone\n1 Command Tower\n1 Crumbling Necropolis\n1 Evolving Wilds\n1 Field of Ruin\n1 Path of Ancestry\n1 Rogue's Passage\n1 Terramorphic Expanse\n6 Island\n6 Swamp\n7 Mountain\n\n1 Sauron, Lord of the Rings" },
    { key: "ltc_riders", name: "The Lord of the Rings Commander: Riders of Rohan (Commander precon)", colors: ["U", "R", "W"], desc: "Jeskai Éowyn, Shieldmaiden: Humans, the monarch and going wide. (Wizards' official Lord of the Rings: Tales of Middle-earth Commander deck, LTC)", checked: '2026-12-24', text: "1 Aragorn, King of Gondor\n1 Beregond of the Guard\n1 Champions of Minas Tirith\n1 Gilraen, Dúnedain Protector\n1 Grey Host Reinforcements\n1 Lossarnach Captain\n1 Archivist of Gondor\n1 Denethor, Stone Seer\n1 Fealty to the Realm\n1 Call for Aid\n1 Gimli of the Glittering Caves\n1 Boromir, Gondor's Hope\n1 Éomer, King of Rohan\n1 Faramir, Steward of Gondor\n1 Forth Eorlingas!\n1 Oath of Eorl\n1 Riders of Rohan\n1 Taunt from the Rampart\n1 Crown of Gondor\n1 Bastion Protector\n1 Dearly Departed\n1 Frontline Medic\n1 Increasing Devotion\n1 Marshal's Anthem\n1 Selfless Squire\n1 Unbreakable Formation\n1 Verge Rangers\n1 Visions of Glory\n1 Weathered Wayfarer\n1 Combat Celebrant\n1 Court of Ire\n1 Earthquake\n1 Flamerush Rider\n1 Frontier Warmonger\n1 Harsh Mentor\n1 Shared Animosity\n1 Zealous Conscripts\n1 Supreme Verdict\n1 Door of Destinies\n1 Vanquisher's Banner\n1 Battlefield Forge\n1 Clifftop Retreat\n1 Exotic Orchard\n1 Furycalm Snarl\n1 Glacial Fortress\n1 Port Town\n1 Prairie Stream\n1 Sulfur Falls\n1 Throne of the High City\n1 Windbrisk Heights\n1 Lost to Legend\n1 Erkenbrand, Lord of Westfold\n1 Banishing Light\n1 Fiend Hunter\n1 Palace Jailer\n1 Path to Exile\n1 Sunset Revelry\n1 Swords to Plowshares\n1 Village Bell-Ringer\n1 Prince Imrahil the Fair\n1 Humble Defector\n1 Théoden, King of Rohan\n1 Arcane Signet\n1 Commander's Sphere\n1 Heirloom Blade\n1 Herald's Horn\n1 Sol Ring\n1 Talisman of Conviction\n1 Talisman of Progress\n1 Thought Vessel\n1 Wayfarer's Bauble\n1 Command Tower\n1 Evolving Wilds\n1 Field of Ruin\n1 Path of Ancestry\n1 Rogue's Passage\n1 Secluded Courtyard\n1 Terramorphic Expanse\n1 Tranquil Cove\n1 Wind-Scarred Crag\n9 Plains\n5 Island\n5 Mountain\n\n1 Éowyn, Shieldmaiden" },
    { key: "moc_backup", name: "March of the Machine Commander: Call for Backup (Commander precon)", colors: ["R", "G", "W"], desc: "Naya Bright-Palm, Soul Awakener: +1/+1 counters, backup, and creatures that gain flying and lifelink from them. (Wizards' official March of the Machine Commander deck, MOC)", checked: '2026-12-23', text: "1 Shalai and Hallar\n1 Death-Greeter's Champion\n1 Uncivil Unrest\n1 Ichor Elixir\n1 Mirror-Style Master\n1 Guardian Scalelord\n1 Emergent Woodwurm\n1 Path of the Pyromancer\n1 Conclave Sledge-Captain\n1 Kalonian Hydra\n1 Mikaeus, the Lunarch\n1 Canopy Vista\n1 Champion of Lambholt\n1 Cinder Glade\n1 Dromoka's Command\n1 Exotic Orchard\n1 Flamerush Rider\n1 Flameshadow Conjuring\n1 Forgotten Ancient\n1 Fortified Village\n1 Furycalm Snarl\n1 Game Trail\n1 Gavony Township\n1 Genesis Hydra\n1 Gyre Sage\n1 Heaven // Earth\n1 High Sentinels of Arashin\n1 Incubation Druid\n1 Inscription of Abundance\n1 Ion Storm\n1 Kessig Wolf Run\n1 Krenko, Tin Street Kingpin\n1 Managorger Hydra\n1 Mossfire Valley\n1 Mosswort Bridge\n1 Restoration Angel\n1 Rishkar, Peema Renegade\n1 Semester's End\n1 Strionic Resonator\n1 Sungrass Prairie\n1 Sunscorch Regent\n1 Temple of Abandon\n1 Temple of Plenty\n1 Temple of Triumph\n1 Together Forever\n1 Triskelion\n1 Command Tower\n1 Commander's Sphere\n1 Cultivate\n1 Evolving Wilds\n1 Fertilid\n1 Fractured Powerstone\n1 Kodama's Reach\n1 Path of Ancestry\n1 Pridemalkin\n1 Return to Nature\n1 Terramorphic Expanse\n1 Wood Elves\n1 Abzan Battle Priest\n1 Abzan Falconer\n1 Alharu, Solemn Ritualist\n1 Arcane Signet\n1 Armorcraft Judge\n1 Brawn\n1 Bretagard Stronghold\n1 Conclave Mentor\n1 Constable of the Realm\n1 Elite Scaleguard\n1 Enduring Scalelord\n1 Falkenrath Exterminator\n1 Field of Ruin\n1 Generous Gift\n1 Good-Fortune Unicorn\n1 Hamza, Guardian of Arashin\n1 Hindervines\n1 Inspiring Call\n1 Jungle Shrine\n1 Juniper Order Ranger\n1 Krosan Verge\n1 Llanowar Reborn\n1 Mindless Automaton\n1 Rogue's Passage\n1 Slurrk, All-Ingesting\n1 Sol Ring\n1 Swords to Plowshares\n1 Temple of the False God\n5 Plains\n2 Mountain\n6 Forest\n\n1 Bright-Palm, Soul Awakener\n" },
    { key: "moc_cavalry", name: "March of the Machine Commander: Cavalry Charge (Commander precon)", colors: ["W", "U", "B"], desc: "Esper Sidar Jabari of Zhalfir: Knights, drains, equipment and Elenda and Azor. (Wizards' official March of the Machine Commander deck, MOC)", checked: '2026-12-23', text: "1 Elenda and Azor\n1 Exsanguinator Cavalry\n1 Ichor Elixir\n1 Herald of Hoofbeats\n1 Locthwain Lancer\n1 Chivalric Alliance\n1 Path of the Enigma\n1 Vodalian Wave-Knight\n1 Conjurer's Mantle\n1 Ethersworn Adjudicator\n1 Hero of Bladehold\n1 Vona, Butcher of Magan\n1 Acclaimed Contender\n1 Adeline, Resplendent Cathar\n1 Aryel, Knight of Windgrace\n1 Choked Estuary\n1 Exotic Orchard\n1 Fell the Mighty\n1 Haakon, Stromgald Scourge\n1 Josu Vess, Lich Knight\n1 Knight Exemplar\n1 Knight of the White Orchid\n1 Knights' Charge\n1 Liliana's Standard Bearer\n1 Maul of the Skyclaves\n1 Midnight Reaper\n1 Murderous Rider // Swift End\n1 Painful Truths\n1 Port Town\n1 Prairie Stream\n1 Promise of Loyalty\n1 Pull from Tomorrow\n1 Shineshadow Snarl\n1 Sigiled Sword of Valeron\n1 Silverwing Squadron\n1 Sunken Hollow\n1 Temple of Deceit\n1 Temple of Enlightenment\n1 Temple of Silence\n1 Time Wipe\n1 Unbreakable Formation\n1 Valiant Knight\n1 Vanquisher's Banner\n1 Worthy Knight\n1 Bojuka Bog\n1 Command Tower\n1 Commander's Sphere\n1 Distant Melody\n1 Evolving Wilds\n1 Fractured Powerstone\n1 Orzhov Signet\n1 Path of Ancestry\n1 Read the Bones\n1 Smitten Swordmaster // Curry Favor\n1 Terramorphic Expanse\n1 Thriving Heath\n1 Thriving Isle\n1 Thriving Moor\n1 Arcane Sanctum\n1 Arcane Signet\n1 Arvad the Cursed\n1 Corpse Knight\n1 Despark\n1 Fellwar Stone\n1 Foulmire Knight // Profane Insight\n1 Herald's Horn\n1 Knight of the Last Breath\n1 Knights of the Black Rose\n1 Mind Stone\n1 Myriad Landscape\n1 Order of Midnight // Alter Fate\n1 Path to Exile\n1 Return to Dust\n1 Sol Ring\n1 Swords to Plowshares\n1 Syr Elenora, the Discerning\n1 Syr Konrad, the Grim\n1 Temple of the False God\n1 Wintermoor Commander\n1 Xerex Strobe-Knight\n8 Plains\n6 Island\n5 Swamp\n\n1 Sidar Jabari of Zhalfir\n" },
    { key: "moc_convocation", name: "March of the Machine Commander: Divine Convocation (Commander precon)", colors: ["R", "W", "U"], desc: "Jeskai Kasla, the Broken Halo: convoke spells, tapping triggers and Saint Traft and Rem Karolus. (Wizards' official March of the Machine Commander deck, MOC)", checked: '2026-12-23', text: "1 Saint Traft and Rem Karolus\n1 Wand of the Worldsoul\n1 Flockchaser Phantom\n1 Wildfire Awakener\n1 Ichor Elixir\n1 Path of the Ghosthunter\n1 Deluxe Dragster\n1 Mistmeadow Vanisher\n1 Nesting Dovehawk\n1 Kykar, Wind's Fury\n1 Elspeth, Sun's Champion\n1 The Locust God\n1 Angel of Finality\n1 Angel of Salvation\n1 Austere Command\n1 Chasm Skulker\n1 Cultivator's Caravan\n1 Emeria Angel\n1 Exotic Orchard\n1 Frostboil Snarl\n1 Furycalm Snarl\n1 Hour of Reckoning\n1 Keeper of the Accord\n1 Kher Keep\n1 Mentor of the Meek\n1 Nadir Kraken\n1 Port Town\n1 Prairie Stream\n1 Secure the Wastes\n1 Skycloud Expanse\n1 Temple of Enlightenment\n1 Temple of Epiphany\n1 Temple of Triumph\n1 Venerated Loxodon\n1 Whirlwind of Thought\n1 Cloud of Faeries\n1 Command Tower\n1 Commander's Sphere\n1 Ephemeral Shields\n1 Evolving Wilds\n1 Fractured Powerstone\n1 Goblin Instigator\n1 Goblin Medics\n1 Impact Tremors\n1 Spirited Companion\n1 Suture Priest\n1 Terramorphic Expanse\n1 Village Bell-Ringer\n1 Banisher Priest\n1 Arcane Signet\n1 Battle Screech\n1 Chant of Vitu-Ghazi\n1 Conclave Tribunal\n1 Devouring Light\n1 Duergar Hedge-Mage\n1 Fallowsage\n1 Flight of Equenauts\n1 Improbable Alliance\n1 Migratory Route\n1 Mystic Monastery\n1 Rogue's Passage\n1 Seraph of the Masses\n1 Skullclamp\n1 Sol Ring\n1 Stoke the Flames\n1 Swords to Plowshares\n1 Tetsuko Umezawa, Fugitive\n1 Wear // Tear\n1 Temporal Cleansing\n1 Meeting of Minds\n1 Shatter the Source\n1 Wrenn's Resolve\n1 Cut Short\n1 Joyful Stormsculptor\n1 Artistic Refusal\n8 Plains\n8 Island\n8 Mountain\n\n1 Kasla, the Broken Halo\n" },
    { key: "moc_threat", name: "March of the Machine Commander: Growing Threat (Commander precon)", colors: ["W", "B"], desc: "Orzhov Brimaz, Blight of Oreskos: Phyrexians, incubate and proliferate. (Wizards' official March of the Machine Commander deck, MOC)", checked: '2026-12-23', text: "1 Moira and Teshar\n1 Ichor Elixir\n1 Blight Titan\n1 Darksteel Splicer\n1 Excise the Imperfect\n1 Filigree Vector\n1 Path of the Schemer\n1 Bitterthorn, Nissa's Animus\n1 Vulpine Harvester\n1 Cataclysmic Gearhulk\n1 Massacre Wurm\n1 Noxious Gearhulk\n1 Phyrexian Scriptures\n1 Phyrexian Triniform\n1 Soul of New Phyrexia\n1 Ancient Stone Idol\n1 Angel of the Ruins\n1 Blade Splicer\n1 Coveted Jewel\n1 Duplicant\n1 Exotic Orchard\n1 Fetid Heath\n1 Karn's Bastion\n1 Myr Battlesphere\n1 Nettlecyst\n1 Phyrexian Delver\n1 Phyrexian Rebirth\n1 Psychosis Crawler\n1 Scrap Trawler\n1 Sculpting Steel\n1 Scytheclaw\n1 Shineshadow Snarl\n1 Spire of Industry\n1 Temple of Silence\n1 Utter End\n1 Vault of the Archangel\n1 Yawgmoth's Vile Offering\n1 Bojuka Bog\n1 Command Tower\n1 Commander's Sphere\n1 Evolving Wilds\n1 First-Sphere Gargantua\n1 Fractured Powerstone\n1 Goldmire Bridge\n1 Night's Whisper\n1 Orzhov Locket\n1 Orzhov Signet\n1 Path of Ancestry\n1 Phyrexian Ghoul\n1 Phyrexian Rager\n1 Silverquill Campus\n1 Terramorphic Expanse\n1 Wayfarer's Bauble\n1 Hedron Archive\n1 Ambition's Cost\n1 Arcane Signet\n1 Bloodline Pretender\n1 Bone Shredder\n1 Burnished Hart\n1 Despark\n1 Go for the Throat\n1 Graveshifter\n1 Keskit, the Flesh Sculptor\n1 Master Splicer\n1 Meteor Golem\n1 Mind Stone\n1 Mortify\n1 Shattered Angel\n1 Shimmer Myr\n1 Sol Ring\n1 Swords to Plowshares\n1 Tainted Field\n1 Talisman of Hierarchy\n1 Victimize\n1 Compleated Huntmaster\n1 Phyrexian Gargantua\n10 Plains\n13 Swamp\n\n1 Brimaz, Blight of Oreskos\n" },
    { key: "moc_tinker", name: "March of the Machine Commander: Tinker Time (Commander precon)", colors: ["G", "U", "R"], desc: "Temur Gimbal, Gremlin Prodigy: artifact tokens, Treasures, Gremlins and Everquill Phoenix. (Wizards' official March of the Machine Commander deck, MOC)", checked: '2026-12-23', text: "1 Rashmi and Ragavan\n1 Schema Thief\n1 Sandsteppe War Riders\n1 Cutthroat Negotiator\n1 Hedron Detonator\n1 Ichor Elixir\n1 Path of the Animist\n1 Pain Distributor\n1 Dance with Calamity\n1 Pia and Kiran Nalaar\n1 Feldon of the Third Path\n1 Chaos Warp\n1 Stroke of Genius\n1 Academy Manufactor\n1 Aid from the Cowl\n1 Bloodforged Battle-Axe\n1 Brass's Bounty\n1 Cinder Glade\n1 Echo Storm\n1 Everquill Phoenix\n1 Exotic Orchard\n1 Fiery Confluence\n1 Frostboil Snarl\n1 Game Trail\n1 Gilded Goose\n1 Hellkite Igniter\n1 Imprisoned in the Moon\n1 Inspiring Statuary\n1 Master of Etherium\n1 Masterful Replication\n1 Perplexing Test\n1 Rise and Shine\n1 Saheeli's Artistry\n1 Sharding Sphinx\n1 Shimmer Dragon\n1 Skyclave Relic\n1 Spell Swindle\n1 Spine of Ish Sah\n1 Temple of Abandon\n1 Temple of Epiphany\n1 Temple of Mystery\n1 Thopter Assembly\n1 Thopter Spy Network\n1 Tireless Tracker\n1 Vedalken Humiliator\n1 Vineglimmer Snarl\n1 Workshop Elders\n1 Command Tower\n1 Crack Open\n1 Evolving Wilds\n1 Fractured Powerstone\n1 Gruul Signet\n1 Izzet Signet\n1 Path of Ancestry\n1 Reverse Engineer\n1 Root Out\n1 Simic Growth Chamber\n1 Simic Signet\n1 Terramorphic Expanse\n1 Thoughtcast\n1 Replicating Ring\n1 Arcane Signet\n1 Combine Chrysalis\n1 Curse of Opulence\n1 Frontier Bivouac\n1 Ghirapur Aether Grid\n1 Junk Winder\n1 Myriad Landscape\n1 Reality Shift\n1 Saheeli, Sublime Artificer\n1 Sol Ring\n1 Struggle // Survive\n1 Tireless Provisioner\n1 Vampires' Vengeance\n1 Weirding Wood\n1 Whirler Rogue\n8 Island\n8 Mountain\n7 Forest\n\n1 Gimbal, Gremlin Prodigy\n" },
    { key: "lcc_ahoy", name: "Lost Caverns of Ixalan Commander: Ahoy Mateys (Commander precon)", colors: ["U", "B", "R"], desc: "Grixis Admiral Brass, Unsinkable: Pirates, Treasures and Maps, stolen creatures and extra combats, with the Indomitable returning from the graveyard. (Wizards' official Lost Caverns of Ixalan Commander deck, LCC)", checked: '2026-12-23', text: "1 Don Andres, the Renegade\n1 The Indomitable\n1 Storm Fleet Negotiator\n1 Francisco, Fowl Marauder\n1 The Grim Captain's Locker\n1 Skeleton Crew\n1 Broadside Bombardiers\n1 Gemcutter Buccaneer\n1 Arm-Mounted Anchor\n1 Amphin Mutineer\n1 Bident of Thassa\n1 Corsair Captain\n1 Evacuation\n1 Timestream Navigator\n1 Warkite Marauder\n1 Black Market Connections\n1 Blood Money\n1 Dire Fleet Ravager\n1 Fathom Fleet Captain\n1 Lethal Scheme\n1 Angrath's Marauders\n1 Blasphemous Act\n1 Captain Lannery Storm\n1 Captivating Crew\n1 Chaos Warp\n1 Coercive Recruiter\n1 Dire Fleet Daredevil\n1 Kari Zev, Skyship Raider\n1 Port Razer\n1 Shared Animosity\n1 Admiral Beckett Brass\n1 Hostage Taker\n1 King Narfi's Betrayal\n1 Prismari Command\n1 Zara, Renegade Recruiter\n1 Icon of Ancestry\n1 Vanquisher's Banner\n1 Choked Estuary\n1 Desolate Lighthouse\n1 Exotic Orchard\n1 Foreboding Ruins\n1 Frostboil Snarl\n1 Geier Reach Sanitarium\n1 Nephalia Drownyard\n1 Smoldering Marsh\n1 Sulfur Falls\n1 Sunken Hollow\n1 Azure Fleet Admiral\n1 Enterprising Scallywag\n1 Daring Saboteur\n1 Departed Deckhand\n1 Distant Melody\n1 Ghost of Ramirez DePietro\n1 Malcolm, Keen-Eyed Navigator\n1 Merchant Raiders\n1 Siren Stormtamer\n1 Spectral Sailor\n1 Windfall\n1 Feed the Swarm\n1 Pitiless Plunderer\n1 Breeches, Brazen Plunderer\n1 Faithless Looting\n1 Rakdos Charm\n1 Ramirez DePietro, Pillager\n1 Arcane Signet\n1 Commander's Sphere\n1 Dimir Signet\n1 Herald's Horn\n1 Izzet Signet\n1 Rakdos Signet\n1 Sol Ring\n1 Wayfarer's Bauble\n1 Command Tower\n1 Crumbling Necropolis\n1 Evolving Wilds\n1 Path of Ancestry\n1 Port of Karfell\n1 Rogue's Passage\n1 Secluded Courtyard\n1 Terramorphic Expanse\n1 Thriving Bluff\n1 Thriving Isle\n1 Thriving Moor\n1 Unclaimed Territory\n6 Island\n4 Swamp\n5 Mountain\n\n1 Admiral Brass, Unsinkable\n" },
    { key: "lcc_blood", name: "Lost Caverns of Ixalan Commander: Blood Rites (Commander precon)", colors: ["W", "B"], desc: "Orzhov Clavile\u00f1o, First of the Blessed: Vampires, Blood tokens and drain, with chosen-type anthems and Sorin's emblem. (Wizards' official Lost Caverns of Ixalan Commander deck, LCC)", checked: '2026-12-23', text: "1 Carmen, Cruel Skymarcher\n1 Charismatic Conqueror\n1 Elenda's Hierophant\n1 March of the Canonized\n1 Redemption Choir\n1 Dusk Legion Sergeant\n1 Master of Dark Rites\n1 Promise of Aclazotz // Foul Rebirth\n1 Order of Sacred Dusk\n1 Austere Command\n1 Kindred Boon\n1 Mavren Fein, Dusk Apostle\n1 Radiant Destiny\n1 Welcoming Vampire\n1 Bloodghast\n1 Bloodtracker\n1 Butcher of Malakir\n1 Champion of Dusk\n1 Cordial Vampire\n1 Crossway Troublemakers\n1 Damn\n1 Drana, Liberator of Malakir\n1 Exquisite Blood\n1 Glass-Cast Heart\n1 New Blood\n1 Nighthawk Scavenger\n1 Olivia's Wrath\n1 Pact of the Serpent\n1 Patron of the Vein\n1 Sanctum Seeker\n1 Timothar, Baron of Bats\n1 Twilight Prophet\n1 Yahenni, Undying Partisan\n1 Elenda, the Dusk Rose\n1 Sorin, Lord of Innistrad\n1 Utter End\n1 Vona, Butcher of Magan\n1 Blade of the Bloodchief\n1 Isolated Chapel\n1 Shineshadow Snarl\n1 Temple of Silence\n1 Vault of the Archangel\n1 Voldaren Estate\n1 Windbrisk Heights\n1 Martyr of Dusk\n1 Return to Dust\n1 Swords to Plowshares\n1 Blood Artist\n1 Bloodline Necromancer\n1 Dusk Legion Zealot\n1 Falkenrath Noble\n1 Indulgent Aristocrat\n1 Oathsworn Vampire\n1 Village Rites\n1 Viscera Seer\n1 Bartolom\u00e9 del Presidio\n1 Cruel Celebrant\n1 Etchings of the Chosen\n1 Legion Lieutenant\n1 Arcane Signet\n1 Commander's Sphere\n1 Heirloom Blade\n1 Mind Stone\n1 Orzhov Signet\n1 Sol Ring\n1 Swiftfoot Boots\n1 Talisman of Hierarchy\n1 Wayfarer's Bauble\n1 Bojuka Bog\n1 Command Tower\n1 Myriad Landscape\n1 Orzhov Basilica\n1 Path of Ancestry\n1 Rogue's Passage\n1 Secluded Courtyard\n1 Tainted Field\n1 Temple of the False God\n1 Unclaimed Territory\n8 Plains\n13 Swamp\n\n1 Clavile\u00f1o, First of the Blessed\n" },
    { key: "lcc_explorers", name: "Lost Caverns of Ixalan Commander: Explorers of the Deep (Commander precon)", colors: ["G", "U"], desc: "Simic Hakbal of the Surging Soul: Merfolk, explore twice, Merfolk flash and library casting, and Kumena's tapping. (Wizards' official Lost Caverns of Ixalan Commander deck, LCC)", checked: '2026-12-23', text: "1 Xolatoyac, the Smiling Flood\n1 Mist Dancer\n1 Ripples of Potential\n1 Wave Goodbye\n1 Bygone Marvels\n1 Deeproot Historian\n1 Topography Tracker\n1 Tributary Instructor\n1 Singer of Swift Rivers\n1 Benthic Biomancer\n1 Commit // Memory\n1 Coralhelm Commander\n1 Curse of the Swine\n1 Emperor Mihail II\n1 Herald of Secret Streams\n1 Kindred Discovery\n1 Kopala, Warden of Waves\n1 Master of the Pearl Trident\n1 Merfolk Sovereign\n1 Reflections of Littjara\n1 Seafloor Oracle\n1 Surgespanner\n1 Svyelun of Sea and Sky\n1 Thassa, God of the Sea\n1 Thieving Skydiver\n1 Branching Evolution\n1 Deeproot Elite\n1 Hardened Scales\n1 Realmwalker\n1 Ruinous Intrusion\n1 Cold-Eyed Selkie\n1 Kumena, Tyrant of Orazca\n1 Prime Speaker Zegana\n1 Quandrix Command\n1 Simic Ascendancy\n1 Tishana, Voice of Thunder\n1 Vorel of the Hull Clade\n1 Zegana, Utopian Speaker\n1 Metallic Mimic\n1 Alchemist's Refuge\n1 Hinterland Harbor\n1 Karn's Bastion\n1 Mosswort Bridge\n1 Temple of Mystery\n1 Vineglimmer Snarl\n1 Merfolk Cave-Diver\n1 Aetherize\n1 Deeproot Waters\n1 Merrow Reejerey\n1 Rapid Hybridization\n1 Ravenform\n1 Sage of Fables\n1 Stonybrook Banneret\n1 Beast Within\n1 Nicanzil, Current Conductor\n1 Evolution Sage\n1 Explore\n1 Inspiring Call\n1 Kodama's Reach\n1 Growth Spiral\n1 Kiora's Follower\n1 Merfolk Mistbinder\n1 Merfolk Skydiver\n1 Tatyova, Benthic Druid\n1 Arcane Signet\n1 Commander's Sphere\n1 Simic Signet\n1 Sol Ring\n1 Swiftfoot Boots\n1 Command Tower\n1 Llanowar Reborn\n1 Myriad Landscape\n1 Path of Ancestry\n1 Reliquary Tower\n1 Rogue's Passage\n1 Secluded Courtyard\n1 Simic Growth Chamber\n1 Temple of the False God\n1 Unclaimed Territory\n7 Forest\n13 Island\n\n1 Hakbal of the Surging Soul\n" },
    { key: "lcc_veloci", name: "Lost Caverns of Ixalan Commander: Veloci-Ramp-Tor (Commander precon)", colors: ["R", "G", "W"], desc: "Naya Pantlaza, Sun-Favored: Dinosaurs, discover, trample payoffs and Wayta's doubled triggers. (Wizards' official Lost Caverns of Ixalan Commander deck, LCC)", checked: '2026-12-23', text: "1 Wayta, Trainer Prodigy\n1 Bronzebeak Foragers\n1 From the Rubble\n1 Wrathful Raptors\n1 Curious Altisaur\n1 Dinosaur Egg\n1 Scion of Calamity\n1 Sunfrill Imitator\n1 Progenitor's Icon\n1 Akroma's Will\n1 Kinjalli's Sunwing\n1 Temple Altisaur\n1 Wakening Sun's Avatar\n1 Zetalpa, Primal Dawn\n1 Chandra's Ignition\n1 Etali, Primal Storm\n1 Fiery Confluence\n1 Marauding Raptor\n1 Apex Altisaur\n1 Deathgorge Scavenger\n1 Descendants' Path\n1 Rampaging Brontodon\n1 Regal Behemoth\n1 Return of the Wildspeaker\n1 Ripjaw Raptor\n1 Rishkar's Expertise\n1 Runic Armasaur\n1 Shifting Ceratops\n1 Topiary Stomper\n1 Verdant Sun's Avatar\n1 Wayward Swordtooth\n1 Quartzwood Crasher\n1 Regisaur Alpha\n1 Xenagos, God of Revels\n1 Zacama, Primal Calamity\n1 Lifecrafter's Bestiary\n1 Arch of Orazca\n1 Canopy Vista\n1 Cinder Glade\n1 Clifftop Retreat\n1 Exotic Orchard\n1 Fortified Village\n1 Furycalm Snarl\n1 Game Trail\n1 Kessig Wolf Run\n1 Mosswort Bridge\n1 Bellowing Aegisaur\n1 Generous Gift\n1 Majestic Heliopterus\n1 Path to Exile\n1 Earthshaker Dreadmaw\n1 Ixalli's Lorekeeper\n1 Thrashing Brontodon\n1 Otepec Huntmaster\n1 Itzquinth, Firstborn of Gishath\n1 Cultivate\n1 Drover of the Mighty\n1 Farseek\n1 Migration Path\n1 Rampant Growth\n1 Ranging Raptors\n1 Savage Stomp\n1 Thunderherd Migration\n1 Thundering Spineback\n1 Atzocan Seer\n1 Raging Regisaur\n1 Raging Swordtooth\n1 Rhythm of the Wild\n1 Arcane Signet\n1 Sol Ring\n1 Command Tower\n1 Evolving Wilds\n1 Jungle Shrine\n1 Myriad Landscape\n1 Path of Ancestry\n1 Rogue's Passage\n1 Secluded Courtyard\n1 Temple of the False God\n1 Terramorphic Expanse\n1 Thriving Bluff\n1 Thriving Grove\n1 Thriving Heath\n1 Unclaimed Territory\n8 Forest\n4 Plains\n4 Mountain\n\n1 Pantlaza, Sun-Favored\n" },
    { key: "pip_hail", name: "Fallout Commander: Hail, Caesar (Commander precon)", colors: ["R", "W", "B"], desc: "Mardu Caesar, Legion's Emperor: Soldiers, sacrifice and the Legion's attacks, with Mr. House's dice and Robot tokens, Junk and Treasure, and Overseer's quest counters. (Wizards' official Fallout Commander deck, PIP)", checked: '2026-12-23', text: "1 Mr. House, President and CEO\n1 Aradesh, the Founder\n1 Battle of Hoover Dam\n1 Overseer of Vault 76\n1 Securitron Squadron\n1 Sierra, Nuka's Biggest Fan\n1 Vault 75: Middle School\n1 Yes Man, Personal Securitron\n1 V.A.T.S.\n1 Wasteland Raider\n1 Mysterious Stranger\n1 Powder Ganger\n1 Rose, Cutthroat Raider\n1 Thrill-Kill Disciple\n1 Wild Wasteland\n1 Boomer Scrapper\n1 Colonel Autumn\n1 Desdemona, Freedom's Edge\n1 Elder Arthur Maxson\n1 Kellogg, Dangerous Mind\n1 MacCready, Lamplight Mayor\n1 The Nipton Lottery\n1 Paladin Elizabeth Taggerdy\n1 Vault 11: Voter's Dilemma\n1 ED-E, Lonesome Eyebot\n1 Desolate Mire\n1 Diamond City\n1 Captain of the Watch\n1 Entrapment Maneuver\n1 Hour of Reckoning\n1 Keeper of the Accord\n1 Marshal's Anthem\n1 Martial Coup\n1 Secure the Wastes\n1 Black Market\n1 Lethal Scheme\n1 Stolen Strategy\n1 Anguished Unmaking\n1 Assemble the Legion\n1 Fervent Charge\n1 Ruinous Ultimatum\n1 Canyon Slough\n1 Clifftop Retreat\n1 Dragonskull Summit\n1 Isolated Chapel\n1 Shadowblood Ridge\n1 Smoldering Marsh\n1 Temple of Malice\n1 Temple of Silence\n1 Temple of Triumph\n1 Windbrisk Heights\n1 Gary Clone\n1 Butch DeLoria, Tunnel Snake\n1 Ruthless Radrat\n1 Craig Boone, Novac Guard\n1 Legate Lanius, Caesar's Ace\n1 White Glove Gourmand\n1 Charisma Bobblehead\n1 Luck Bobblehead\n1 Survivor's Med Kit\n1 Impassioned Orator\n1 Intangible Virtue\n1 Bastion of Remembrance\n1 Deadly Dispute\n1 Morbid Opportunist\n1 Pitiless Plunderer\n1 General's Enforcer\n1 Heroic Reinforcements\n1 Wear // Tear\n1 Arcane Signet\n1 Skullclamp\n1 Sol Ring\n1 Talisman of Conviction\n1 Talisman of Hierarchy\n1 Talisman of Indulgence\n1 Ash Barrens\n1 Command Tower\n1 Evolving Wilds\n1 Memorial to Glory\n1 Myriad Landscape\n1 Nomad Outpost\n1 Path of Ancestry\n1 Tainted Field\n1 Tainted Peak\n1 Terramorphic Expanse\n5 Plains\n4 Swamp\n5 Mountain\n\n1 Caesar, Legion's Emperor\n" },
    { key: "pip_mutant", name: "Fallout Commander: Mutant Menace (Commander precon)", colors: ["U", "B", "G"], desc: "Sultai The Wise Mothman: rad counters, milling and the Mutants they feed, with Vaults, Zombies and Harold and Bob. (Wizards' official Fallout Commander deck, PIP)", checked: '2026-12-23', text: "1 The Master, Transcendent\n1 Jason Bright, Glowing Prophet\n1 Mirelurk Queen\n1 Piper Wright, Publick Reporter\n1 Radstorm\n1 Struggle for Project Purity\n1 Feral Ghoul\n1 Hancock, Ghoulish Mayor\n1 Nuclear Fallout\n1 Screeching Scorchbeast\n1 Vault 12: The Necropolis\n1 Harold and Bob, First Numens\n1 Lily Bowen, Raging Grandma\n1 Power Fist\n1 Rampaging Yao Guai\n1 Strong, the Brutish Thespian\n1 Tato Farmer\n1 Watchful Radstag\n1 Agent Frank Horrigan\n1 Alpha Deathclaw\n1 Atomize\n1 Marcus, Mutant Mayor\n1 Mutational Advantage\n1 Vault 87: Forced Evolution\n1 Nuka-Nuke Launcher\n1 Recon Craft Theta\n1 Mariposa Military Base\n1 Overflowing Basin\n1 Viridescent Bog\n1 Fraying Sanity\n1 Inexorable Tide\n1 Branching Evolution\n1 Guardian Project\n1 Hardened Scales\n1 Tireless Tracker\n1 Biomass Mutation\n1 Casualties of War\n1 Find // Finality\n1 Darkwater Catacombs\n1 Drowned Catacomb\n1 Exotic Orchard\n1 Fetid Pools\n1 Hinterland Harbor\n1 Nesting Grounds\n1 Sunken Hollow\n1 Temple of Deceit\n1 Temple of Malady\n1 Temple of Mystery\n1 Woodland Cemetery\n1 Vexing Radgull\n1 Bloatfly Swarm\n1 Infesting Radroach\n1 Cathedral Acolyte\n1 Glowing One\n1 Lumbering Megasloth\n1 Contaminated Drink\n1 Nightkin Ambusher\n1 Raul, Trouble Shooter\n1 Young Deathclaws\n1 Strength Bobblehead\n1 Cultivate\n1 Farseek\n1 Harmonize\n1 Inspiring Call\n1 Rampant Growth\n1 Corpsejack Menace\n1 Putrefy\n1 Winding Constrictor\n1 Arcane Signet\n1 Contagion Clasp\n1 Sol Ring\n1 Talisman of Curiosity\n1 Talisman of Dominance\n1 Talisman of Resilience\n1 Ash Barrens\n1 Command Tower\n1 Evolving Wilds\n1 Mortuary Mire\n1 Opulent Palace\n1 Path of Ancestry\n1 Tainted Isle\n1 Tainted Wood\n1 Temple of the False God\n1 Terramorphic Expanse\n5 Swamp\n5 Forest\n5 Island\n\n1 The Wise Mothman\n" },
    { key: "pip_science", name: "Fallout Commander: Science! (Commander precon)", colors: ["W", "U", "R"], desc: "Jeskai Dr. Madison Li: energy and artifact creatures, Synths and Robots, Bobbleheads, and Vault sagas. (Wizards' official Fallout Commander deck, PIP)", checked: '2026-12-23', text: "1 Liberty Prime, Recharged\n1 Automated Assembly Line\n1 Brotherhood Scribe\n1 Overencumbered\n1 The Prydwen, Steel Flagship\n1 Sentry Bot\n1 Vault 13: Dweller's Journey\n1 Curie, Emergent Intelligence\n1 James, Wandering Dad // Follow Him\n1 Nick Valentine, Private Eye\n1 Synth Infiltrator\n1 Assaultron Dominator\n1 The Motherlode, Excavator\n1 Plasma Caster\n1 Synth Eradicator\n1 Arcade Gannon\n1 Electrosiphon\n1 Red Death, Shipwrecker\n1 Rex, Cyber-Hound\n1 Sentinel Sarah Lyons\n1 Shaun, Father of Synths\n1 Vault 112: Sadistic Simulation\n1 Brotherhood Vertibird\n1 T-45 Power Armor\n1 Ferrous Lake\n1 HELIOS One\n1 Austere Command\n1 Open the Vaults\n1 Mechanized Production\n1 One with the Machine\n1 Wake the Past\n1 Mystic Forge\n1 Panharmonicon\n1 Solemn Simulacrum\n1 Steel Overseer\n1 Clifftop Retreat\n1 Exotic Orchard\n1 Glacial Fortress\n1 Irrigated Farmland\n1 Prairie Stream\n1 Skycloud Expanse\n1 Spire of Industry\n1 Sulfur Falls\n1 Temple of Enlightenment\n1 Temple of Epiphany\n1 Treasure Vault\n1 Paladin Danse, Steel Maverick\n1 Nerd Rage\n1 Robobrain War Mind\n1 Bottle-Cap Blast\n1 Elder Owyn Lyons\n1 Behemoth of Vault 0\n1 C.A.M.P.\n1 Endurance Bobblehead\n1 Expert-Level Safe\n1 Intelligence Bobblehead\n1 Nuka-Cola Vending Machine\n1 Crush Contraband\n1 Dispatch\n1 Swords to Plowshares\n1 Glimmer of Genius\n1 Thirst for Knowledge\n1 Whirler Rogue\n1 Loyal Apprentice\n1 Unexpected Windfall\n1 Arcane Signet\n1 Everflowing Chalice\n1 Lightning Greaves\n1 Mind Stone\n1 Sol Ring\n1 Talisman of Conviction\n1 Talisman of Creativity\n1 Talisman of Progress\n1 Thought Vessel\n1 Wayfarer's Bauble\n1 Ash Barrens\n1 Buried Ruin\n1 Command Tower\n1 Evolving Wilds\n1 Myriad Landscape\n1 Mystic Monastery\n1 Path of Ancestry\n1 Razortide Bridge\n1 Rustvale Bridge\n1 Silverbluff Bridge\n1 Terramorphic Expanse\n5 Island\n4 Mountain\n4 Plains\n\n1 Dr. Madison Li\n" },
    { key: "pip_scrappy", name: "Fallout Commander: Scrappy Survivors (Commander precon)", colors: ["R", "W", "G"], desc: "Naya Dogmeat, Ever Loyal: Auras and Equipment, Junk tokens, Bobbleheads and the Vaults. (Wizards' official Fallout Commander deck, PIP)", checked: '2026-12-23', text: "1 Preston Garvey, Minuteman\n1 Codsworth, Handy Helper\n1 Idolized\n1 Pre-War Formalwear\n1 Vault 101: Birthday Party\n1 Duchess, Wayward Tavernkeep\n1 Grim Reaper's Sprint\n1 Junk Jet\n1 Megaton's Fate\n1 Vault 21: House Gambit\n1 Veronica, Dissident Scribe\n1 Animal Friend\n1 Strong Back\n1 Almost Perfect\n1 Armory Paladin\n1 Cait, Cage Brawler\n1 Cass, Hand of Vengeance\n1 Inventory Management\n1 Moira Brown, Guide Author\n1 Three Dog, Galaxy News DJ\n1 Mister Gutsy\n1 Pip-Boy 3000\n1 Junktown\n1 Sunscorched Divide\n1 Mantle of the Ancients\n1 Puresteel Paladin\n1 Single Combat\n1 Blasphemous Act\n1 Chaos Warp\n1 Heroic Intervention\n1 Basilisk Collar\n1 Bloodforged Battle-Axe\n1 Champion's Helm\n1 Masterwork of Ingenuity\n1 Canopy Vista\n1 Cinder Glade\n1 Clifftop Retreat\n1 Exotic Orchard\n1 Mossfire Valley\n1 Rootbound Crag\n1 Scattered Groves\n1 Scavenger Grounds\n1 Sheltered Thicket\n1 Sungrass Prairie\n1 Sunpetal Grove\n1 Temple of Abandon\n1 Temple of Plenty\n1 Temple of Triumph\n1 Brotherhood Outcast\n1 Commander Sofia Daguerre\n1 Acquired Mutation\n1 Crimson Caravaneer\n1 Ian the Reckless\n1 Bighorner Rancher\n1 Break Down\n1 Gunner Conscript\n1 Super Mutant Scavenger\n1 Well Rested\n1 Agility Bobblehead\n1 Perception Bobblehead\n1 Silver Shroud Costume\n1 All That Glitters\n1 Path to Exile\n1 Valorous Stance\n1 Sticky Fingers\n1 Abundant Growth\n1 Fertile Ground\n1 Rancor\n1 Squirrel Nest\n1 Wild Growth\n1 Behemoth Sledge\n1 Arcane Signet\n1 Brass Knuckles\n1 Explorer's Scope\n1 Fireshrieker\n1 Sol Ring\n1 Swiftfoot Boots\n1 Ash Barrens\n1 Buried Ruin\n1 Command Tower\n1 Evolving Wilds\n1 Jungle Shrine\n1 Path of Ancestry\n1 Roadside Reliquary\n1 Rogue's Passage\n1 Temple of the False God\n1 Terramorphic Expanse\n4 Mountain\n4 Forest\n4 Plains\n\n1 Dogmeat, Ever Loyal\n" },
    { key: "mkc_blame", name: "Murders at Karlov Manor Commander: Blame Game (Commander precon)", colors: ["R", "W"], desc: "Boros Nelly Borca, Impulsive Accuser: suspect and goad creatures, damage prevention and redirection, and the secret votes and choices of Mob Verdict and Prisoner's Dilemma. (Wizards' official Murders at Karlov Manor Commander deck, MKC)", checked: '2026-12-23', text: "1 Feather, Radiant Arbiter\n1 Immortal Obligation\n1 Otherworldly Escort\n1 Redemption Arc\n1 Trouble in Pairs\n1 Havoc Eater\n1 Hot Pursuit\n1 Mob Verdict\n1 Prisoner's Dilemma\n1 Take the Bait\n1 Ransom Note\n1 Angel of the Ruins\n1 Comeuppance\n1 Darien, King of Kjeldor\n1 Duelist's Heritage\n1 Elspeth, Sun's Champion\n1 Keeper of the Accord\n1 Loran of the Third Path\n1 Promise of Loyalty\n1 Selfless Squire\n1 Sevinne's Reclamation\n1 Smuggler's Share\n1 Stalking Leonin\n1 Sun Titan\n1 Windborn Muse\n1 Winds of Rath\n1 Agitator Ant\n1 Brash Taunter\n1 Disrupt Decorum\n1 Etali, Primal Storm\n1 Fiendish Duo\n1 Frontier Warmonger\n1 Kazuul, Tyrant of the Cliffs\n1 Spectacular Showdown\n1 Vengeful Ancestor\n1 Anya, Merciless Angel\n1 Boros Reckoner\n1 Deflecting Palm\n1 Gisela, Blade of Goldnight\n1 Ancient Stone Idol\n1 Solemn Simulacrum\n1 Steel Hellkite\n1 Tome of Legends\n1 Castle Ardenvale\n1 Exotic Orchard\n1 Furycalm Snarl\n1 Kher Keep\n1 Labyrinth of Skophos\n1 Needle Spires\n1 Scavenger Grounds\n1 Slayers' Stronghold\n1 Temple of Triumph\n1 Throne of the High City\n1 War Room\n1 Ghostly Prison\n1 Gideon's Sacrifice\n1 Martial Impetus\n1 Orzhov Advokist\n1 Seal of Cleansing\n1 Soul Snare\n1 Vow of Duty\n1 Wall of Omens\n1 Curse of Opulence\n1 Rite of the Raging Storm\n1 Shiny Impetus\n1 Vow of Lightning\n1 Arcane Signet\n1 Bloodthirsty Blade\n1 Fellwar Stone\n1 Mind Stone\n1 Sol Ring\n1 Talisman of Conviction\n1 Thought Vessel\n1 Access Tunnel\n1 Ash Barrens\n1 Boros Garrison\n1 Command Tower\n1 Escape Tunnel\n1 Myriad Landscape\n1 Reliquary Tower\n1 Rogue's Passage\n1 Sunhome, Fortress of the Legion\n1 Temple of the False God\n9 Plains\n7 Mountain\n\n1 Nelly Borca, Impulsive Accuser" },
    { key: "mkc_disguise", name: "Murders at Karlov Manor Commander: Deadly Disguise (Commander precon)", colors: ["R", "G", "W"], desc: "Naya Kaust, Eyes of the Glade: face-down creatures (disguise, manifest and cloak) and turning them face up for bonuses. (Wizards' official Murders at Karlov Manor Commander deck, MKC)", checked: '2026-12-23', text: "1 Duskana, the Rage Mother\n1 True Identity\n1 Unexplained Absence\n1 Veiled Ascension\n1 Boltbender\n1 Showstopping Surprise\n1 Tesak, Judith's Hellhound\n1 Experiment Twelve\n1 Printlifter Ooze\n1 Panoptic Projektor\n1 Ransom Note\n1 Ugin's Mastery\n1 Austere Command\n1 Dusk // Dawn\n1 Exalted Angel\n1 Fell the Mighty\n1 Hidden Dragonslayer\n1 Master of Pearls\n1 Mastery of the Unseen\n1 Mirror Entity\n1 Welcoming Vampire\n1 Akroma, Angel of Fury\n1 Ashcloud Phoenix\n1 Chaos Warp\n1 Imperial Hellkite\n1 Jeska's Will\n1 Neheb, the Eternal\n1 Scourge of the Throne\n1 Beast Whisperer\n1 Deathmist Raptor\n1 Den Protector\n1 Hooded Hydra\n1 Krosan Cloudscraper\n1 Krosan Colossus\n1 Obscuring Aether\n1 Ohran Frostfang\n1 Return of the Wildspeaker\n1 Root Elemental\n1 Saryth, the Viper's Fang\n1 Seedborn Muse\n1 Temur War Shaman\n1 Thelonite Hermit\n1 Toski, Bearer of Secrets\n1 Trail of Mystery\n1 Whisperwood Elemental\n1 Yedora, Grave Gardener\n1 Decimate\n1 Sidar Kondo of Jamuraa\n1 Lifecrafter's Bestiary\n1 Scroll of Fate\n1 Canopy Vista\n1 Cinder Glade\n1 Exotic Orchard\n1 Fortified Village\n1 Furycalm Snarl\n1 Game Trail\n1 Kessig Wolf Run\n1 Mossfire Valley\n1 Mosswort Bridge\n1 Scattered Groves\n1 Sheltered Thicket\n1 Shrine of the Forsaken Gods\n1 Sungrass Prairie\n1 Temple of Abandon\n1 Temple of Plenty\n1 Temple of Triumph\n1 Path to Exile\n1 Ainok Survivalist\n1 Broodhatch Nantuko\n1 Nervous Gardener\n1 Nantuko Vigilante\n1 Nature's Lore\n1 Sakura-Tribe Elder\n1 Salt Road Ambushers\n1 Three Visits\n1 Wild Growth\n1 Arcane Signet\n1 Sol Ring\n1 Boros Garrison\n1 Command Tower\n1 Branch of Vitu-Ghazi\n1 Gruul Turf\n1 Jungle Shrine\n1 Krosan Verge\n1 Sacred Peaks\n1 Selesnya Sanctuary\n1 Temple of the False God\n1 Zoetic Cavern\n4 Plains\n3 Mountain\n4 Forest\n\n1 Kaust, Eyes of the Glade" },
    { key: "mkc_clue", name: "Murders at Karlov Manor Commander: Deep Clue Sea (Commander precon)", colors: ["G", "U"], desc: "Simic Morska, Undersea Sleuth: Clues, investigating and Clues that become Equipment and creatures. (Wizards' official Murders at Karlov Manor Commander deck, MKC)", checked: '2026-12-23', text: "1 Sophia, Dogged Detective\n1 Armed with Proof\n1 Merchant of Truth\n1 Serene Sleuth\n1 Detective of the Month\n1 Follow the Bodies\n1 Tangletrove Kelp\n1 Innocuous Researcher\n1 On the Trail\n1 Knowledge Is Power\n1 Ransom Note\n1 Aerial Extortionist\n1 Bennie Bracks, Zoologist\n1 Farewell\n1 Fumigate\n1 Organic Extinction\n1 Search the Premises\n1 Alandra, Sky Dreamer\n1 Confirm Suspicions\n1 Ethereal Investigator\n1 Finale of Revelation\n1 Kappa Cannoneer\n1 Mechanized Production\n1 Nadir Kraken\n1 Shimmer Dragon\n1 Teferi's Ageless Insight\n1 Tezzeret, Betrayer of Flesh\n1 Thought Monitor\n1 Hornet Queen\n1 Jolrael, Mwonvuli Recluse\n1 Killer Service\n1 Tireless Tracker\n1 Adrix and Nev, Twincasters\n1 Chulane, Teller of Tales\n1 Disorder in the Court\n1 Esix, Fractal Bloom\n1 Hydroid Krasis\n1 Koma, Cosmos Serpent\n1 Lonis, Cryptozoologist\n1 Selvala, Explorer Returned\n1 Academy Manufactor\n1 Idol of Oblivion\n1 Inspiring Statuary\n1 Nettlecyst\n1 Psychosis Crawler\n1 Canopy Vista\n1 Exotic Orchard\n1 Irrigated Farmland\n1 Prairie Stream\n1 Scattered Groves\n1 Skycloud Expanse\n1 Spire of Industry\n1 Sungrass Prairie\n1 Temple of Enlightenment\n1 Temple of Mystery\n1 Temple of Plenty\n1 Swords to Plowshares\n1 Erdwal Illuminator\n1 Junk Winder\n1 Ongoing Investigation\n1 Whirler Rogue\n1 Graf Mole\n1 Ulvenwald Mysteries\n1 Wilderness Reclamation\n1 Wavesifter\n1 Arcane Signet\n1 Azorius Signet\n1 Simic Signet\n1 Sol Ring\n1 Talisman of Curiosity\n1 Talisman of Progress\n1 Talisman of Unity\n1 Azorius Chancery\n1 Magnifying Glass\n1 Command Tower\n1 Krosan Verge\n1 Lonely Sandbar\n1 Path of Ancestry\n1 Reliquary Tower\n1 Seaside Citadel\n1 Secluded Steppe\n1 Selesnya Sanctuary\n1 Simic Growth Chamber\n1 Temple of the False God\n1 Tranquil Thicket\n3 Plains\n6 Island\n5 Forest\n\n1 Morska, Undersea Sleuth" },
    { key: "mkc_revenant", name: "Murders at Karlov Manor Commander: Revenant Recon (Commander precon)", colors: ["B", "U"], desc: "Dimir Mirko, Obsessive Theorist: surveil, the graveyard and returning creatures with finality counters. (Wizards' official Murders at Karlov Manor Commander deck, MKC)", checked: '2026-12-23', text: "1 Marvo, Deep Operative\n1 Case of the Shifting Visage\n1 Copy Catchers\n1 Final-Word Phantom\n1 Watcher of Hours\n1 Charnel Serenade\n1 Eye of Duskmantle\n1 Foreboding Steamboat\n1 Unshakable Tail\n1 Counterpoint\n1 Ransom Note\n1 Amphin Mutineer\n1 Dream Eater\n1 Mission Briefing\n1 Phyrexian Metamorph\n1 Sphinx of the Second Sun\n1 Vizier of Many Faces\n1 Black Sun's Zenith\n1 Dogged Detective\n1 Doom Whisperer\n1 Grave Titan\n1 Massacre Wurm\n1 Overseer of the Damned\n1 Phyrexian Arena\n1 Pile On\n1 Reanimate\n1 Rise of the Dark Realms\n1 Toxic Deluge\n1 Twilight Prophet\n1 Baleful Strix\n1 Connive // Concoct\n1 Lazav, the Multifarious\n1 Master of Death\n1 Choked Estuary\n1 Darkwater Catacombs\n1 Drownyard Temple\n1 Fetid Pools\n1 Hostile Desert\n1 River of Tears\n1 Sunken Hollow\n1 Brainstorm\n1 Consider\n1 Curate\n1 Deep Analysis\n1 Enhanced Surveillance\n1 Ephara's Dispersal\n1 Mulldrifter\n1 Nightveil Sprite\n1 Otherworldly Gaze\n1 Thoughtbound Phantasm\n1 Animate Dead\n1 Necromancy\n1 Price of Fame\n1 Ravenous Chupacabra\n1 Shriekmaw\n1 Sinister Starfish\n1 Syr Konrad, the Grim\n1 Whispering Snitch\n1 Dimir Spybug\n1 Discovery // Dispersal\n1 Disinformation Campaign\n1 Notion Rain\n1 Arcane Signet\n1 Dimir Signet\n1 Everflowing Chalice\n1 Mind Stone\n1 Sol Ring\n1 Talisman of Dominance\n1 Thought Vessel\n1 Ash Barrens\n1 Bojuka Bog\n1 Command Tower\n1 Dimir Aqueduct\n1 Myriad Landscape\n1 Mystic Sanctuary\n1 Port of Karfell\n1 Reliquary Tower\n1 Rogue's Passage\n1 Tainted Isle\n1 Temple of the False God\n1 Tocasia's Dig Site\n9 Island\n9 Swamp\n\n1 Mirko, Obsessive Theorist" },
    { key: "otc_desert", name: "Outlaws of Thunder Junction Commander: Desert Bloom (Commander precon)", colors: ["R", "G", "W"], desc: "Naya Yuma, Proud Protector: lands in the graveyard, Deserts and Plant Warriors, with Hazezon and Dune Chanter (Wizards' official Outlaws of Thunder Junction Commander deck, OTC)", checked: '2026-12-23', text: "1 Kirri, Talented Sprout\n1 Scavenger Grounds\n1 Sun Titan\n1 Omnath, Locus of Rage\n1 Descend upon the Sinful\n1 Chromatic Lantern\n1 Marshal's Anthem\n1 Sheltered Thicket\n1 Scute Swarm\n1 Hour of Promise\n1 Oracle of Mul Daya\n1 Ramunap Excavator\n1 Scattered Groves\n1 World Shaper\n1 Nesting Dragon\n1 Turntimber Sower\n1 Sevinne's Reclamation\n1 Ancient Greenwarden\n1 Titania, Protector of Argoth\n1 Return of the Wildspeaker\n1 Perennial Behemoth\n1 Avenger of Zendikar\n1 Hazezon, Shaper of Sand\n1 Escape to the Wilds\n1 Heaven // Earth\n1 Genesis Hydra\n1 Sunscorched Divide\n1 The Mending of Dominaria\n1 Decimate\n1 Sand Scout\n1 Embrace the Unknown\n1 Dune Chanter\n1 Cataclysmic Prospecting\n1 Vengeful Regrowth\n1 Angel of Indemnity\n1 Cactus Preserve\n1 Rumbleweed\n1 Terramorphic Expanse\n1 Evolving Wilds\n1 Swiftfoot Boots\n1 Explore\n1 Sol Ring\n1 Satyr Wayfinder\n1 Perpetual Timepiece\n1 Crawling Sensation\n1 Painted Bluffs\n1 Command Tower\n1 Magmatic Insight\n1 Krosan Verge\n1 Desert of the True\n1 Skullwinder\n1 Desert of the Indomitable\n1 Jungle Shrine\n1 Bitter Reunion\n1 Desert of the Fervent\n1 Valorous Stance\n1 Dunes of the Dead\n1 Shefet Dunes\n1 Hashep Oasis\n1 Elvish Rejuvenator\n1 Winding Way\n1 Springbloom Druid\n1 Arcane Signet\n1 Unholy Heat\n1 Thrilling Discovery\n1 Electric Revelation\n1 Eccentric Farmer\n1 Harrow\n1 Ramunap Ruins\n1 Path to Exile\n1 Requisition Raid\n1 Bovine Intervention\n1 Map the Frontier\n1 Conduit Pylons\n1 Mirage Mesa\n1 Wreck and Rebuild\n1 Angel of the Ruins\n1 Bristling Backwoods\n1 Creosote Heath\n1 Abraded Bluffs\n1 Scaretiller\n1 Nantuko Cultivator\n3 Plains\n3 Plains\n2 Mountain\n2 Mountain\n4 Forest\n3 Forest\n\n1 Yuma, Proud Protector" },
    { key: "otc_larceny", name: "Outlaws of Thunder Junction Commander: Grand Larceny (Commander precon)", colors: ["B", "G", "U"], desc: "Sultai Gonti, Canny Acquisitor: steal and play your opponents' cards, with Hostage Taker, Ninja and manifest effects (Wizards' official Outlaws of Thunder Junction Commander deck, OTC)", checked: '2026-12-23', text: "1 Felix Five-Boots\n1 Thieving Skydiver\n1 Sage of the Beyond\n1 Ghostly Pilferer\n1 Diluvian Primordial\n1 Stolen Goods\n1 Curse of the Swine\n1 Dazzling Sphinx\n1 Arcane Heist\n1 Smirking Spelljacker\n1 Mind's Dilation\n1 Gonti, Lord of Luxury\n1 Predators' Hour\n1 Brainstealer Dragon\n1 Cunning Rhetoric\n1 Thieving Amalgam\n1 Orochi Soul-Reaver\n1 Thieving Varmint\n1 Heartless Conscription\n1 Nashi, Moon Sage's Scion\n1 Baleful Mastery\n1 Ohran Frostfang\n1 Savvy Trader\n1 Tower Winder\n1 Cazur, Ruthless Stalker\n1 Silent-Blade Oni\n1 Hostage Taker\n1 Edric, Spymaster of Trest\n1 Fallen Shinobi\n1 Cold-Eyed Selkie\n1 Siphon Insight\n1 Extract Brain\n1 Shadowmage Infiltrator\n1 Baleful Strix\n1 Culling Ritual\n1 Thief of Sanity\n1 Villainous Wealth\n1 The Mimeoplasm\n1 Plasm Capture\n1 Ukkima, Stalking Shadow\n1 Bladegriff Prototype\n1 Chaos Wand\n1 Dream-Thief's Bandana\n1 Oblivion Sower\n1 Overflowing Basin\n1 Drowned Catacomb\n1 Temple of Deceit\n1 Temple of Malady\n1 Darkwater Catacombs\n1 Fetid Pools\n1 Yavimaya Coast\n1 Viridescent Bog\n1 Exotic Orchard\n1 Underground River\n1 Woodland Cemetery\n1 Sunken Hollow\n1 Temple of Mystery\n1 Hinterland Harbor\n1 Darkslick Shores\n1 Flooded Grove\n1 Twilight Mire\n1 Llanowar Wastes\n1 Slither Blade\n1 Whirler Rogue\n1 Triton Shorestalker\n1 Feed the Swarm\n1 Silhana Ledgewalker\n1 Rampant Growth\n1 Kodama's Reach\n1 Void Attendant\n1 Three Visits\n1 Putrefy\n1 Trygon Predator\n1 Doc Aurlock, Grizzled Genius\n1 Arcane Signet\n1 Darksteel Ingot\n1 Fellwar Stone\n1 Prismatic Lens\n1 Sol Ring\n1 Command Tower\n1 Reliquary Tower\n1 Access Tunnel\n1 Dimir Aqueduct\n1 Opulent Palace\n3 Island\n2 Island\n3 Swamp\n3 Swamp\n2 Forest\n2 Forest\n\n1 Gonti, Canny Acquisitor" },
    { key: "otc_wanted", name: "Outlaws of Thunder Junction Commander: Most Wanted (Commander precon)", colors: ["W", "B", "R"], desc: "Mardu Olivia, Opulent Outlaw: outlaws, Treasures and crimes, with Rankle, Vihaan and Mari (Wizards' official Outlaws of Thunder Junction Commander deck, OTC)", checked: '2026-12-23', text: "1 Vihaan, Goldwaker\n1 Council's Judgment\n1 Heliod's Intervention\n1 Angelic Sell-Sword\n1 We Ride at Dawn\n1 Massacre Girl\n1 Fain, the Broker\n1 Witch of the Moors\n1 Nighthawk Scavenger\n1 Curtains' Call\n1 Misfortune Teller\n1 Painful Truths\n1 Kamber, the Plunderer\n1 Ogre Slumlord\n1 Hex\n1 Mari, the Killing Quill\n1 Discreet Retreat\n1 Charred Graverobber\n1 Back in Town\n1 Marshland Bloodcaster\n1 Veinwitch Coven\n1 Rankle, Master of Pranks\n1 Dire Fleet Ravager\n1 Mirror Entity\n1 Dire Fleet Daredevil\n1 Captain Lannery Storm\n1 Seize the Spotlight\n1 Grenzo, Havoc Raiser\n1 Angrath's Marauders\n1 Captivating Crew\n1 Rain of Riches\n1 Laurine, the Diversion\n1 Mass Mutiny\n1 Dead Before Sunrise\n1 Graywater's Fixer\n1 Life Insurance\n1 Breena, the Demagogue\n1 Queen Marchesa\n1 Idol of Oblivion\n1 Academy Manufactor\n1 Bounty Board\n1 Fetid Heath\n1 Command Beacon\n1 Vault of the Archangel\n1 Dragonskull Summit\n1 Temple of Silence\n1 Temple of Malice\n1 Exotic Orchard\n1 Temple of Triumph\n1 Clifftop Retreat\n1 Isolated Chapel\n1 Bonders' Enclave\n1 Caves of Koilos\n1 Battlefield Forge\n1 Sulfurous Springs\n1 Rugged Prairie\n1 Desolate Mire\n1 Shadowblood Ridge\n1 Canyon Slough\n1 Smoldering Marsh\n1 Blackcleave Cliffs\n1 Mistmeadow Skulk\n1 Requisition Raid\n1 Changeling Outcast\n1 Feed the Swarm\n1 Deadly Dispute\n1 Morbid Opportunist\n1 Aetherborn Marauder\n1 Tenured Inkcaster\n1 Shoot the Sheriff\n1 Lightning Greaves\n1 Impulsive Pilferer\n1 Shiny Impetus\n1 Humble Defector\n1 Glittering Stockpile\n1 Boros Charm\n1 Arcane Signet\n1 Trailblazer's Boots\n1 Bandit's Haul\n1 Orzhov Signet\n1 Sol Ring\n1 Rakdos Signet\n1 Command Tower\n1 Bojuka Bog\n1 Path of Ancestry\n1 Rogue's Passage\n1 Demolition Field\n1 Tainted Peak\n1 Sunhome, Fortress of the Legion\n1 Nomad Outpost\n1 Temple of the False God\n1 Plains\n1 Plains\n2 Swamp\n2 Swamp\n1 Mountain\n1 Mountain\n\n1 Olivia, Opulent Outlaw" },
    { key: "otc_draw", name: "Outlaws of Thunder Junction Commander: Quick Draw (Commander precon)", colors: ["U", "R"], desc: "Izzet Stella Lee, Wild Card: casting instants and sorceries again and again, with Eris, Octavia and Finale of Promise (Wizards' official Outlaws of Thunder Junction Commander deck, OTC)", checked: '2026-12-23', text: "1 Eris, Roar of the Storm\n1 Archmage Emeritus\n1 Baral's Expertise\n1 Tezzeret's Gambit\n1 Midnight Clock\n1 Haughty Djinn\n1 Dig Through Time\n1 Winged Boots\n1 Talrand, Sky Summoner\n1 Octavia, Living Thesis\n1 Thunderclap Drake\n1 Lock and Load\n1 Forger's Foundry\n1 Finale of Revelation\n1 Curse of the Swine\n1 Mizzix's Mastery\n1 Chaos Warp\n1 Crackling Spellslinger\n1 Pyretic Charge\n1 Smoldering Stagecoach\n1 Elemental Eruption\n1 Rousing Refrain\n1 Cursed Mirror\n1 Bloodthirsty Adversary\n1 Finale of Promise\n1 Arcane Bombardment\n1 Niv-Mizzet, Parun\n1 Kaza, Roil Chaser\n1 Shark Typhoon\n1 Galvanic Iteration\n1 Epic Experiment\n1 Veyran, Voice of Duality\n1 Leyline Dowser\n1 Exotic Orchard\n1 Shivan Reef\n1 Sulfur Falls\n1 Frostboil Snarl\n1 Temple of Epiphany\n1 Cascade Bluffs\n1 Ferrous Lake\n1 Treasure Cruise\n1 Preordain\n1 Ponder\n1 Murmuring Mystic\n1 Deep Analysis\n1 Radical Idea\n1 Opt\n1 Think Twice\n1 Arcane Denial\n1 Pteramander\n1 Vandalblast\n1 Pongify\n1 Serum Visions\n1 Faithless Looting\n1 Big Score\n1 Storm-Kiln Artist\n1 Young Pyromancer\n1 Electrostatic Field\n1 Guttersnipe\n1 Volcanic Torrent\n1 Windfall\n1 Goblin Electromancer\n1 Third Path Iconoclast\n1 Expressive Iteration\n1 Arcane Signet\n1 Izzet Signet\n1 Sol Ring\n1 Command Tower\n1 Temple of the False God\n1 Reliquary Tower\n1 Izzet Boilerworks\n1 Propaganda\n7 Island\n7 Island\n7 Mountain\n6 Mountain\n\n1 Stella Lee, Wild Card" },
    { key: "m3c_terrain", name: "Modern Horizons 3 Commander: Tricky Terrain (Commander precon)", colors: ["G", "U"], desc: "Simic Omo, Queen of Vesuva: lands that become creatures, Deserts, Gates and Caves, with Dark Depths, Uro and Nissa (Wizards' official Modern Horizons 3 Commander deck, M3C)", checked: '2026-12-22', text: "1 Jyoti, Moag Ancient\n1 March from Velis Vel\n1 Wonderscape Sage\n1 Copy Land\n1 Desert Warfare\n1 Trenchpost\n1 Sage of the Maze\n1 Lazotep Quarry\n1 Rampant Frogantua\n1 Sunken Palace\n1 Horizon of Progress\n1 Planar Nexus\n1 Aggressive Biomancy\n1 Talon Gates of Madara\n1 Hydroid Krasis\n1 Terastodon\n1 Lair of the Hydra\n1 Nissa, Steward of Elements\n1 Magus of the Candelabra\n1 Lumbering Falls\n1 Blast Zone\n1 Apex Devastator\n1 Dreamroot Cascade\n1 Summary Dismissal\n1 Yavimaya Coast\n1 Flooded Grove\n1 Hour of Promise\n1 Ramunap Excavator\n1 Hydra Broodmaster\n1 Drown in Dreams\n1 Vineglimmer Snarl\n1 Vivien Reid\n1 Yavimaya, Cradle of Growth\n1 Dryad of the Ilysian Grove\n1 Mirage Mirror\n1 Overflowing Basin\n1 Temple of Mystery\n1 Chromatic Lantern\n1 Oblivion Stone\n1 Scute Swarm\n1 Ulvenwald Hydra\n1 Evacuation\n1 Replication Technique\n1 Finale of Revelation\n1 Mana Reflection\n1 Uro, Titan of Nature's Wrath\n1 Curse of the Swine\n1 Vesuva\n1 Dark Depths\n1 Thespian's Stage\n1 Avenger of Zendikar\n1 Seer's Sundial\n1 Rampaging Baloths\n1 Fog Bank\n1 Urza's Power Plant\n1 Urza's Tower\n1 Urza's Mine\n1 Satyr Wayfinder\n1 Arcane Denial\n1 Simic Guildgate\n1 Treasure Cruise\n1 Sol Ring\n1 Basilisk Gate\n1 Beast Within\n1 Tatyova, Benthic Druid\n1 Propaganda\n1 Simic Growth Chamber\n1 Floriferous Vinewall\n1 Arcane Signet\n1 Desert of the Indomitable\n1 Hashep Oasis\n1 Expedition Map\n1 Hidden Cataract\n1 Hidden Nursery\n1 Volatile Fault\n1 Growth Spiral\n1 Elvish Rejuvenator\n1 Urban Evolution\n1 Harmonize\n1 Thornwood Falls\n1 Cloudpost\n1 Sylvan Scrying\n1 Acidic Slime\n1 Pongify\n1 Lush Oasis\n1 Skullwinder\n1 Desert of the Mindful\n1 Command Tower\n1 Poison Dart Frog\n1 Glimmerpost\n1 Eureka Moment\n1 Quandrix Campus\n2 Island\n1 Island\n2 Forest\n2 Forest\n\n1 Omo, Queen of Vesuva" },
    { key: "m3c_energy", name: "Modern Horizons 3 Commander: Creative Energy (Commander precon)", colors: ["W", "U", "R"], desc: "Jeskai Satya, Aetherflux Genius: energy counters, Vehicles and Aetherborn, with Aether Refinery, Blaster Hulk and Razorfield Ripper (Wizards' official Modern Horizons 3 Commander deck, M3C)", checked: '2026-12-22', text: "1 Cayth, Famed Mechanist\n1 Sphinx of the Revelation\n1 Filigree Racer\n1 Localized Destruction\n1 Aether Refinery\n1 Hourglass of the Lost\n1 Salvation Colossus\n1 Blaster Hulk\n1 Razorfield Ripper\n1 Silverquill Lecturer\n1 Overclocked Electromancer\n1 Stone Idol Generator\n1 Aurora Shifter\n1 Conversion Apparatus\n1 Gonti's Aether Heart\n1 Lightning Runner\n1 Aethertide Whale\n1 Aethergeode Miner\n1 Aethersphere Harvester\n1 Bident of Thassa\n1 Temple of Enlightenment\n1 Battlefield Forge\n1 Myr Battlesphere\n1 Grenzo, Havoc Raiser\n1 Brudiclad, Telchor Engineer\n1 Coveted Jewel\n1 Goldspan Dragon\n1 Legion Loyalty\n1 Mystic Gate\n1 Akroma's Will\n1 Adarkar Wastes\n1 Shivan Reef\n1 Coalition Relic\n1 Combustible Gearhulk\n1 Aetherworks Marvel\n1 Angel of Invention\n1 Confiscation Coup\n1 Aetherstorm Roc\n1 Aethersquall Ancient\n1 Frostboil Snarl\n1 Austere Command\n1 Furycalm Snarl\n1 Midnight Clock\n1 Professional Face-Breaker\n1 Farewell\n1 Port Town\n1 Temple of Triumph\n1 Solemn Simulacrum\n1 Temple of Epiphany\n1 Prairie Stream\n1 Skyclave Apparition\n1 Castle Vantress\n1 Jolted Awake\n1 Bespoke Battlewagon\n1 Roil Cartographer\n1 Unstable Amulet\n1 Amped Raptor\n1 Solar Transformer\n1 Scurry of Gremlins\n1 Izzet Generatorium\n1 Talisman of Conviction\n1 Tezzeret's Gambit\n1 Izzet Boilerworks\n1 Azorius Chancery\n1 Talisman of Progress\n1 Command Tower\n1 Burnished Hart\n1 Arcane Signet\n1 Sol Ring\n1 Era of Innovation\n1 Aether Hub\n1 Decoction Module\n1 Glimmer of Genius\n1 Whirler Virtuoso\n1 Talisman of Creativity\n1 Swords to Plowshares\n1 Wayfarer's Bauble\n1 Demolition Field\n1 Mystic Monastery\n5 Plains\n5 Plains\n3 Island\n2 Island\n3 Mountain\n2 Mountain\n\n1 Satya, Aetherflux Genius" },
    { key: "m3c_graveyard", name: "Modern Horizons 3 Commander: Graveyard Overdrive (Commander precon)", colors: ["B", "R", "G"], desc: "Jund Disa the Restless: Lhurgoyfs, mill and the graveyards, with Tarmogoyf tokens, Coram, Pyrogoyf and Garruk (Wizards' official Modern Horizons 3 Commander deck, M3C)", checked: '2026-12-22', text: "1 Coram, the Undertaker\n1 Bloodbraid Challenger\n1 Broodmate Tyrant\n1 Tempt with Mayhem\n1 Gluttonous Hellkite\n1 Pyrogoyf\n1 Polygoyf\n1 Barrowgoyf\n1 Sawhorn Nemesis\n1 Infested Thrinax\n1 Final Act\n1 Siege-Gang Lieutenant\n1 Tarmogoyf Nest\n1 Exterminator Magmarch\n1 Liliana, Death's Majesty\n1 Maelstrom Pulse\n1 Junji, the Midnight Sky\n1 Garruk, Apex Predator\n1 The Reaver Cleaver\n1 Temple of Malady\n1 Deadbridge Chant\n1 Kolaghan's Command\n1 Izoni, Thousand-Eyed\n1 Lhurgoyf\n1 Selvala, Heart of the Wilds\n1 Kessig Wolf Run\n1 Archon of Cruelty\n1 Maskwood Nexus\n1 Grist, the Hunger Tide\n1 Ignoble Hierarch\n1 Necrogoyf\n1 Mortivore\n1 Chandra's Ignition\n1 Viridescent Bog\n1 Find // Finality\n1 Mossfire Valley\n1 Ziatora, the Incinerator\n1 Canyon Slough\n1 Cinder Glade\n1 Exotic Orchard\n1 Shadowblood Ridge\n1 Sheltered Thicket\n1 Smoldering Marsh\n1 Temple of Abandon\n1 Temple of Malice\n1 Raging Ravine\n1 Terminate\n1 Demolition Field\n1 Command Tower\n1 Twisted Landscape\n1 Grisly Salvage\n1 Yavimaya Elder\n1 Bituminous Blast\n1 Bloodbraid Elf\n1 Eternal Witness\n1 Savage Lands\n1 Tainted Wood\n1 Burnished Hart\n1 Deathreap Ritual\n1 Arcane Signet\n1 Syr Konrad, the Grim\n1 Grapple with the Past\n1 Dakmor Salvage\n1 Accursed Marauder\n1 Brawn\n1 Faithless Looting\n1 Rampant Growth\n1 Anger\n1 Tranquil Thicket\n1 Stitcher's Supplier\n1 Graveshifter\n1 Talisman of Resilience\n1 Altar of the Goyf\n1 Syphon Mind\n1 Talisman of Indulgence\n1 Sakura-Tribe Elder\n1 Terramorphic Expanse\n1 Tainted Peak\n1 Riveteers Overlook\n1 Riveteers Charm\n1 Forgotten Cave\n1 Path of Ancestry\n1 Lightning Greaves\n1 Myriad Landscape\n1 Sol Ring\n1 Talisman of Impulse\n1 Evolving Wilds\n2 Swamp\n2 Swamp\n2 Mountain\n1 Mountain\n3 Forest\n2 Forest\n\n1 Disa the Restless" },
    { key: "tmc_turtle", name: "Teenage Mutant Ninja Turtles Commander: Turtle Power! (Commander precon)", colors: ["W", "U", "B", "R", "G"], desc: "Five-color Heroes in a Half Shell: Mutants, Ninjas and Turtles deal combat damage for counters and cards, with Mutagen tokens, Food and the four Turtles (Wizards' official Teenage Mutant Ninja Turtles Commander deck, TMC)", checked: '2026-12-22', text: "1 Leonardo, the Balance\n1 Donatello, the Brains\n1 Splinter, the Mentor\n1 Raphael, the Muscle\n1 Michelangelo, the Heart\n1 Continue?\n1 Endless Foot Assault\n1 April O'Neil, Live on the Scene\n1 Baxter, Fly in the Ointment\n1 Here Comes a New Hero!\n1 Irma, Part-Time Mutant\n1 Krang, the All-Powerful\n1 Ray Fillet, Wave Warrior\n1 Bebop, Skull & Crossbones\n1 Dimension X Pizzasaur\n1 Foot Chopper\n1 Game Over\n1 Rat King, Pale Piper\n1 Shredder, Shadow Master\n1 Swift Demise\n1 Casey Jones, Back Alley Brute\n1 Electric Seaweed\n1 Fast Forward\n1 Shellshock\n1 Special Move\n1 Tempestra, Dame of Games\n1 Tokka & Rahzar, Unsupervised\n1 High Score\n1 Leatherhead, Iron Gator\n1 Level Up\n1 Ninja Pizza\n1 Rocksteady, Mutant Marauder\n1 Super Combo\n1 Double Jump // Flying Kick\n1 Arcade Cabinet\n1 Big Mother Mouser\n1 Coin of Mastery\n1 Exploding Barrel\n1 Mole Module\n1 Roadkill Rodney\n1 Big Apple, 3 a.m.\n1 Hidden Hideout\n1 Together Forever\n1 Vanquish the Horde\n1 Wave Goodbye\n1 Blasphemous Act\n1 Biogenic Ooze\n1 Steelbane Hydra\n1 Vigor\n1 Voracious Hydra\n1 Assassin's Trophy\n1 Corpsejack Menace\n1 Chromatic Lantern\n1 Cinder Glade\n1 City of Brass\n1 Dragonskull Summit\n1 Exotic Orchard\n1 Fabled Passage\n1 Grand Coliseum\n1 Hinterland Harbor\n1 Rain-Slicked Copse\n1 Rootbound Crag\n1 Smoldering Marsh\n1 Sodden Verdure\n1 Spire Garden\n1 Sunken Hollow\n1 Undergrowth Stadium\n1 Vernal Fen\n1 Lita, Little Orphan Amphibian\n1 Mona Lisa, Science Geek\n1 Lessons from Life\n1 Everything Pizza\n1 Escape Tunnel\n1 Turtle Lair\n1 Acidic Slime\n1 Cultivate\n1 Harmonize\n1 Arcane Signet\n1 Sol Ring\n1 Ash Barrens\n1 Command Tower\n1 Evolving Wilds\n1 Path of Ancestry\n1 Thriving Grove\n1 Thriving Isle\n1 Thriving Moor\n1 Vibrant Cityscape\n2 Plains\n2 Island\n2 Swamp\n2 Mountain\n4 Forest\n\n1 Heroes in a Half Shell" },
    { key: "trk_federation", name: "Star Trek: Federation Fleet (Commander precon)", colors: ["W", "U", "R"], desc: "Izzet-Boros-Azorius Federation: Jean-Luc Picard and Captain Janeway lead Officers, Spacecraft and Seek out card draw (Wizards' official Star Trek Commander deck, TRC)", checked: '2026-10-30', text: "1 Captain Janeway, Endgame\n1 Ambassador K'Ehleyr\n1 Beverly Crusher, Ship's Doctor\n1 Dr. Pulaski, Cynical Clinician\n1 Ensign Harry Kim, Operations\n1 Ezri Dax, Newly Joined\n1 Guinan, Ancient Advisor\n1 Julian Bashir, Frontier Doctor\n1 Spot, Felis catus\n1 U.S.S. Enterprise-E, Sovereign\n1 Chief Miles O'Brien\n1 Data, Exploring Humanity\n1 Geordi La Forge, Innovator\n1 Kes, Evolving Telepath\n1 On the Shoulders of Giants\n1 Seven of Nine, Tertiary Adjunct\n1 Temporal Tribulation\n1 Tuvok, Chief Tactical Officer\n1 Ro Laren, Double Agent\n1 Rom and Leeta, Unlikely Pair\n1 B'Elanna Torres, Scrapper\n1 Cmdr. Troi, Outgoing Empath\n1 Commander William Riker\n1 Reg Barclay, Fidgety Fantasist\n1 Tom Paris, Risk-Taker\n1 Unification\n1 Vic Fontaine, One Night Only\n1 Worf, Son of Mogh\n1 U.S.S. Defiant, Tough Little Ship\n1 U.S.S. Enterprise-C, Time-Tossed\n1 U.S.S. Prometheus, Prototype\n1 U.S.S. Stargazer, Here and There\n1 Grand Crescendo\n1 Loran of the Third Path\n1 Promise of Loyalty\n1 Cryptic Command\n1 Chain Reaction\n1 Fevered Visions\n1 Fractured Identity\n1 Supreme Verdict\n1 Alhammarret's Archive\n1 Howling Mine\n1 Battlefield Forge\n1 Clifftop Retreat\n1 Coastal Peak\n1 Command Beacon\n1 Desolate Lighthouse\n1 Exotic Orchard\n1 Fabled Passage\n1 Frostboil Snarl\n1 Furycalm Snarl\n1 Glacial Fortress\n1 Glittering Massif\n1 Irrigated Farmland\n1 Port Town\n1 Prairie Stream\n1 Radiant Summit\n1 Scorched Geyser\n1 Sulfur Falls\n1 Training Center\n1 Malfunctioning Holodeck\n1 Chronomantic Escape\n1 Swords to Plowshares\n1 Frantic Search\n1 Negate\n1 Pongify\n1 Abrade\n1 Thrill of Possibility\n1 Faithful Mending\n1 Arcane Signet\n1 Commander's Sphere\n1 Hedron Archive\n1 Mind Stone\n1 Sol Ring\n1 Stonespeaker Crystal\n1 Talisman of Conviction\n1 Talisman of Creativity\n1 Talisman of Progress\n1 Thought Vessel\n1 Command Tower\n1 Evolving Wilds\n1 Mystic Monastery\n1 Path of Ancestry\n1 Perilous Landscape\n1 Reliquary Tower\n1 Terramorphic Expanse\n5 Island\n4 Plains\n4 Mountain\n\n1 Jean-Luc Picard, Luminary" },
    { key: "trk_landing", name: "Star Trek: Landing Party (Commander precon)", colors: ["G", "U", "W"], desc: "Bant-Simic exploration: Commander Spock and Captain Kirk with differently named lands, Strange new worlds and landfall (Wizards' official Star Trek Commander deck, TRC)", checked: '2026-10-30', text: "1 Captain Kirk, Boldly Going\n1 Balance of Terror\n1 Merciful Mandate\n1 M'Ress, Crew Coordinator\n1 Shuttlecraft Galileo\n1 Tribble Cluster\n1 Colossal Clone Master\n1 Fleet Captain Christopher Pike\n1 Giant Space Amoeba\n1 Lieutenant Nyota Uhura\n1 Sam Kirk, Xenoanthropologist\n1 Temporal Tribulation\n1 Amanda Grayson, Logic's Link\n1 Christine Chapel, Combat Medic\n1 Janice Rand, Essential Aide\n1 Lieutenant Hikaru Sulu\n1 Chief Kyle, Transporter Tech\n1 Chief Montgomery Scott\n1 Lt. Arex, Ever-Adapting\n1 McCoy, Not a Bricklayer\n1 Pavel Chekov, First Posting\n1 T'Pring, Never Parted\n1 Command Chair\n1 The Guardian of Forever\n1 Jefferies Tube\n1 Planet Killer\n1 S.S. Botany Bay\n1 Starfleet Communicator\n1 Starship Enterprise\n1 U.S.S. Defiant, Mirror Migrant\n1 U.S.S. Farragut, Bold Explorer\n1 Shore Leave Planet\n1 Austere Command\n1 Sun Titan\n1 Wrath of God\n1 Echo of Eons\n1 Ancient Greenwarden\n1 Augur of Autumn\n1 Exploration\n1 Guardian Project\n1 Heroic Intervention\n1 Lotus Cobra\n1 Scute Swarm\n1 Tireless Tracker\n1 Canopy Vista\n1 Exotic Orchard\n1 Fabled Passage\n1 Fortified Village\n1 Glacial Fortress\n1 Hinterland Harbor\n1 Irrigated Farmland\n1 Mosswort Bridge\n1 Mutavault\n1 Port Town\n1 Prairie Stream\n1 Rain-Slicked Copse\n1 Scattered Groves\n1 Sea of Clouds\n1 Sodden Verdure\n1 Sunpetal Grove\n1 Temple of Enlightenment\n1 Temple of Mystery\n1 Temple of Plenty\n1 Vineglimmer Snarl\n1 Cold-Blooded Crew\n1 Syndicate Liquidators\n1 Earth, Sector 001\n1 Risa\n1 Vulcan\n1 Path to Exile\n1 Brainstorm\n1 Ponder\n1 Reality Shift\n1 Beast Within\n1 Cultivate\n1 Farseek\n1 Harmonize\n1 Nature's Lore\n1 Rampant Growth\n1 Satyr Wayfinder\n1 Growth Spiral\n1 Arcane Signet\n1 Sol Ring\n1 Command Tower\n1 Evolving Wilds\n1 Path of Ancestry\n1 Reliquary Tower\n1 Seaside Citadel\n1 Temple of the False God\n1 Terramorphic Expanse\n1 Tranquil Landscape\n4 Forest\n2 Plains\n2 Island\n\n1 Commander Spock" },
    { key: "trk_klingon", name: "Star Trek: Klingon Fury (Commander precon)", colors: ["B", "R", "W"], desc: "Mardu Klingons: Worf and Kor attack several opponents with Battlefront payoffs, Warrior tokens and goad (Wizards' official Star Trek Commander deck, TRC)", checked: '2026-10-30', text: "1 Kor, Cause of Vengeance\n1 Ambassador K'Ehleyr\n1 Imperial Hullbreachers\n1 Indelicate Healer\n1 Korok, Liberated Rage\n1 Martok, Hero of the Empire\n1 Merciful Mandate\n1 Right of Vengeance\n1 Blood-Sport Champion\n1 Kurn, Son of Mogh\n1 The Promise of Kahless\n1 Voq, Torchbearer\n1 The Beacon of Kahless\n1 Ferocious Colonist\n1 Gagh Slinger\n1 Galvanizing Tenor\n1 Glory to the Empire!\n1 Gnarling Targ\n1 Grilka, Widowed Warrior\n1 Kang, Suspicious Captain\n1 Koloth, Tribble Hunter\n1 Own the Day\n1 Qo'noS Quartermaster\n1 Alexander, Ship's Fool\n1 Chancellor Gorkon\n1 Curzon Dax, Bound by Blood\n1 Rite of Ascension\n1 Sins of the Father\n1 I.K.S. Negh'Var, Imperial Flagship\n1 K't'inga-Class Battle Cruiser\n1 K'Vort-Class Raider\n1 The Sword of Kahless\n1 Concerted Effort\n1 Duelist's Heritage\n1 Vanquish the Horde\n1 Painful Truths\n1 Combat Celebrant\n1 Disrupt Decorum\n1 Professional Face-Breaker\n1 Shared Animosity\n1 World at War\n1 Pest Control\n1 Ruinous Ultimatum\n1 Vindicate\n1 Warleader's Call\n1 Sword of Light and Shadow\n1 Battlefield Forge\n1 Canyon Slough\n1 Clifftop Retreat\n1 Dragonskull Summit\n1 Eclipsed Steppe\n1 Exotic Orchard\n1 Foreboding Ruins\n1 Furycalm Snarl\n1 Glittering Massif\n1 Isolated Chapel\n1 Radiant Summit\n1 Shineshadow Snarl\n1 Smoldering Marsh\n1 Temple of Malice\n1 Umbral Expanse\n1 Vault of Champions\n1 Cha'DIch Investigator\n1 Path to Exile\n1 Return to Dust\n1 Valorous Stance\n1 Night's Whisper\n1 Rite of Oblivion\n1 Terminate\n1 Arcane Signet\n1 Herald's Horn\n1 Lightning Greaves\n1 Mind Stone\n1 Sol Ring\n1 Talisman of Conviction\n1 Talisman of Hierarchy\n1 Talisman of Indulgence\n1 Command Tower\n1 Evolving Wilds\n1 Nomad Outpost\n1 Path of Ancestry\n1 Rogue's Passage\n1 Shattered Landscape\n1 Terramorphic Expanse\n5 Mountain\n5 Plains\n5 Swamp\n\n1 Worf, Defiant Commander" },
    { key: "trk_borg", name: "Star Trek: We Are the Borg (Commander precon)", colors: ["W", "U", "B"], desc: "Esper Borg: The Borg Queen and Locutus assimilate creatures, with artifact creatures, Borg tokens and Spacecraft (Wizards' official Star Trek Commander deck, TRC)", checked: '2026-10-30', text: "1 Locutus of Borg\n1 Borg Incursion\n1 Emergency Regeneration\n1 Join the Collective\n1 Korok, Liberated Rage\n1 Maturation Chamber\n1 Stratagem Emulator\n1 Supplementation Node\n1 Type-03 Borg Vessel\n1 Ambulatory Reactor\n1 Borg Scout Sphere\n1 Co-Option Adjutant\n1 Gift of Perfection\n1 Optimization Annex\n1 Seven of Nine, Tertiary Adjunct\n1 Transwarp Hub\n1 V\u00f5x, Child of the Collective\n1 Assimilate the Wounded\n1 Assimilation Assessor\n1 Battle of Wolf 359\n1 Extraction Integrant\n1 Reclamation Specialist\n1 The Best of Both Worlds\n1 Collective Override\n1 Deliver from Chaos\n1 Hugh, First of Many\n1 Jurati, Cordial Queen\n1 One, Borg Evolved\n1 Class-4 Tactical Cube\n1 Queen's Diamond\n1 Reconnaissance Partition\n1 Shore Leave Planet\n1 Tempered Steel\n1 Disallow\n1 Toxic Deluge\n1 Anguished Unmaking\n1 Astral Cornucopia\n1 Darksteel Plate\n1 Door of Destinies\n1 Forsaken Monument\n1 The Immortal Sun\n1 Skullclamp\n1 Unwinding Clock\n1 Academy Ruins\n1 Choked Estuary\n1 Drowned Catacomb\n1 Eclipsed Steppe\n1 Exotic Orchard\n1 Fetid Pools\n1 Glacial Fortress\n1 Irrigated Farmland\n1 Isolated Chapel\n1 Morphic Pool\n1 Port Town\n1 Prairie Stream\n1 Shineshadow Snarl\n1 Skycloud Expanse\n1 Spire of Industry\n1 Sunken Hollow\n1 Umbral Expanse\n1 Underground River\n1 Command Subadjunct\n1 Conquest Mission\n1 Hive Mind Coprocessor\n1 Locutus, the One Who Speaks\n1 Dispatch\n1 Return to Dust\n1 Thirst for Knowledge\n1 Thoughtcast\n1 Bitter Triumph\n1 Arcane Signet\n1 Commander's Sphere\n1 Everflowing Chalice\n1 Sol Ring\n1 Stonespeaker Crystal\n1 Swiftfoot Boots\n1 Talisman of Dominance\n1 Talisman of Hierarchy\n1 Talisman of Progress\n1 Wayfarer's Bauble\n1 Arcane Sanctum\n1 Command Tower\n1 Contaminated Landscape\n1 Evolving Wilds\n1 Path of Ancestry\n1 Rogue's Passage\n1 Terramorphic Expanse\n4 Plains\n4 Island\n4 Swamp\n\n1 The Borg Queen" },
    { key: "hugh", name: "Hugh, First of Many (Esper artifacts)", colors: ["W", "U", "B"], desc: "Esper artifacts: Hugh gives every artifact spell you cast replicate, backed by Vehicles, mana rocks, Gearhulks and the Cyber-Controller (the owner's list; Thran Dynamo stands in for Vibranium Dynamo)", checked: '2026-10-31', text: "1 Ancient Stone Idol\n1 Antagonist Incorporator\n1 Arc Reactor\n1 Arcade Cabinet\n1 Arcane Signet\n1 Baleful Strix\n1 Battle of Wolf 359\n1 Bronze Guardian\n1 Brotherhood Vertibird\n1 Careening Mine Cart\n1 Cargo Ship\n1 Chromatic Lantern\n1 Coin of Fate\n1 Coin of Mastery\n1 Colossal Plow\n1 Consulate Dreadnought\n1 Cultivator's Caravan\n1 Cyberdrive Awakener\n1 Cybermat\n1 Dalek Drone\n1 Dalek Squadron\n1 Demonic Junker\n1 Dependable Quinjet\n1 Edgar, King of Figaro\n1 Etherium Sculptor\n1 Ethersworn Shieldmage\n1 Ethersworn Sphinx\n1 Everflowing Chalice\n1 Extraction Integrant\n1 Fateful Discovery\n1 Foundry Inspector\n1 Gilded Lotus\n1 Great Gilded Boat\n1 Hedron Archive\n1 Hot Dog Cart\n1 Hulldrifter\n1 Jhoira's Familiar\n1 Kappa Cannoneer\n1 Knight Paladin\n1 Luxurious Locomotive\n1 Maturation Chamber\n1 Millikin\n1 Mind Stone\n1 Mole Module\n1 Noxious Gearhulk\n1 Nuka-Cola Vending Machine\n1 One, Borg Evolved\n1 Organic Extinction\n1 Panther Robot\n1 Planet Killer\n1 Reconnaissance Partition\n1 Refurbished Familiar\n1 Replicator\n1 Sicarian Infiltrator\n1 Sol Ring\n1 Solemn Simulacrum\n1 The Cyber-Controller\n1 Thought Monitor\n1 Thoughtcast\n1 Torrential Gearhulk\n1 Type-03 Borg Vessel\n1 Thran Dynamo\n1 Voyage Home\n1 Voyager Quickwelder\n1 Weeping Angel\n1 Worn Powerstone\n1 Adarkar Wastes\n1 Ancient Den\n1 Arcane Sanctum\n1 Bojuka Bog\n1 Caves of Koilos\n1 Command Tower\n1 Darksteel Citadel\n1 Drowned Catacomb\n1 Exotic Orchard\n1 Glacial Fortress\n1 Godless Shrine\n1 Hallowed Fountain\n1 Inventors' Fair\n1 Isolated Chapel\n1 Morphic Pool\n1 Prairie Stream\n1 Raffine's Tower\n1 Sea of Clouds\n1 Seat of the Synod\n1 Spire of Industry\n1 Sunken Hollow\n1 Underground River\n1 Vault of Champions\n1 Vault of Whispers\n1 Watery Grave\n3 Island\n3 Plains\n2 Swamp\n\n1 Hugh, First of Many" },
    { key: "hughfood", name: "Hugh, First of Many (Food and mana rocks)", colors: ["W", "U", "B"], desc: "Esper Food tokens and mana rocks: Hugh gives every artifact spell replicate, so Food, Treasure-makers and rocks multiply (Academy Manufactor, Powerstone Shard, Lembas, Drafna) with Norn's Annex and God-Pharaoh's Statue to hold the table back (the owner's list)", checked: "2026-11-04", text: "1 Academy Manufactor\n1 Adarkar Wastes\n1 Anchovy & Banana Pizza\n1 Arcane Sanctum\n1 Bag End Banquet\n1 Bake into a Pie\n1 Baral's Expertise\n1 Barbed Servitor\n1 Battle of Wolf 359\n1 Big Apple, 3 a.m.\n1 Bumbleflower's Sharepot\n1 Buried Ruin\n1 Carrot Cake\n1 Caves of Koilos\n1 Circuit Mender\n1 Class-F Shuttlecraft\n1 Colossal Plow\n1 Command Tower\n1 Cosmos Elixir\n1 Cyberdrive Awakener\n1 Desculpting Blast\n1 Deserted Beach\n1 Dimension X Pizzasaur\n1 Drafna, Founder of Lat-Nam\n1 Drowned Catacomb\n1 Dubious Delicacy\n1 Eclipsed Steppe\n1 Edgar, King of Figaro\n1 Eriette's Tempting Apple\n1 Etherium Sculptor\n1 Ethersworn Sphinx\n1 Exotic Orchard\n1 Fetid Heath\n1 Field-Tested Frying Pan\n1 Foundry Inspector\n1 Glacial Fortress\n1 God-Pharaoh's Statue\n1 Godless Shrine\n1 Hall of Tagsin\n1 Hallowed Fountain\n1 Hidden Hideout\n1 Hot Dog Cart\n7 Island\n1 Isolated Chapel\n1 Isolinear Processor\n1 Ivory Tower\n1 Kimoyo Beads\n1 Late to Dinner\n1 Lembas\n1 Machine Over Matter\n1 Mandroid Squadron\n1 Moonsilver Spear\n1 Mystic Gate\n1 Netherborn Phalanx\n1 Norn's Annex\n1 Nuka-Cola Vending Machine\n1 Nutrient Block\n1 Organic Extinction\n1 Pactdoll Terror\n1 Panther Robot\n1 Paradise Plume\n1 Phyrexian Metamorph\n6 Plains\n1 Powerstone Shard\n1 Prairie Stream\n1 Pristine Talisman\n1 Raffine's Tower\n1 Reflecting Pool\n1 Replicator\n1 Scour for Scrap\n1 Shuri's Fabricator\n1 Sickbay\n1 Sinister Monolith\n1 Skyclave Relic\n1 Spectrum Sentinel\n1 Sphinx of the Revelation\n6 Swamp\n1 The Great Mound\n1 Thought Monitor\n1 Thoughtcast\n1 Vibranium Mining Mech\n1 Voyage Home\n1 Voyager Quickwelder\n\n1 Hugh, First of Many" },
    { key: "spiderman", name: "Astonishing Spider-Man (Izzet discard and wheels)", colors: ["U", "R"], desc: "Izzet discard payoffs and wheels: Astonishing Spider-Man discards your hand to draw it back, and Spider-Man, Glint-Horn Buccaneer, Magmakin Artillerist, Mako and Skyray turn every discard into damage or counters (the owner's list; Thran Dynamo stands in for Vibranium Dynamo)", checked: "2026-11-05", text: "1 Abomination, World Ravager\n1 Arcane Signet\n1 Ash Barrens\n1 Ashling, Rekindled\n1 Big Score\n1 Brass's Tunnel-Grinder\n1 Captain Howler, Sea Scourge\n1 Cascade Bluffs\n1 Chameleon, Master of Disguise\n1 Change of Fortune\n1 Coastal Peak\n1 Collector's Vault\n1 Commit/Memory\n1 Cool but Rude\n1 Daily Bugle Newspaper\n1 Dismissive Denial\n1 Elixir\n1 Fiery Islet\n1 Flame Blitz\n1 Flameblade Adept\n1 Fractured Sanity\n1 Frostboil Snarl\n1 Glint-Horn Buccaneer\n1 Hieroglyphic Illumination\n1 Hobgoblin, Mantled Marauder\n1 Imaginary Threats\n11 Island\n1 Ivora, Insatiable Heir\n1 Jwari Disruption\n1 Kazuul's Fury\n1 Kiora, the Rising Tide\n1 Living Laser\n1 Lórien Revealed\n1 Magmakin Artillerist\n1 Marauding Mako\n1 Memory Deluge\n1 Mirrorshell Crab\n1 Misty Knight, Hero for Hire\n1 Monstrosity of the Lake\n12 Mountain\n1 Multiversal Recruitment\n1 Mystic Redaction\n1 Neutralize\n1 Nimble Obstructionist\n1 Oliphaunt\n1 Ominous Seas\n1 Otawara, Soaring City\n1 Path of the Pyromancer\n1 PuPu UFO\n1 Pyretic Ritual\n1 Reed Richards, Smartest Man\n1 Rite of Flame\n1 Riverglide Pathway\n1 Rush of Inspiration\n1 Scorched Geyser\n1 Scrounging Skyray\n1 Seething Song\n1 Shivan Reef\n1 Simian Spirit Guide\n1 Skycrash\n1 Sokenzan, Crucible of Defiance\n1 Sol Ring\n1 Sphinx's Tutelage\n1 Spider-Man, New Champion\n1 Steam Vents\n1 Step Between Worlds\n1 Stormcarved Coast\n1 Sulfur Falls\n1 Teferi's Ageless Insight\n1 Teferi's Tutelage\n1 The Locust God\n1 Training Center\n1 Traumatic Critique\n1 Turnabout\n1 Underworld Breach\n1 Unexpected Windfall\n1 Thran Dynamo\n1 Worn Powerstone\n\n1 Astonishing Spider-Man" },
    { key: "reed", name: "Reed Richards, Smartest Man (Mono-blue tutelage and curses)", colors: ["U"], desc: "Mono-blue Tutelage, Curse and mill-yourself tricks: Reed Richards leads Teferi's Tutelage, Sphinx's Tutelage, Jace's Erasure and a pile of Curses, with High Tide, Gilded Lotus and artifact mana (the owner's list; Thran Dynamo stands in for Vibranium Dynamo)", checked: "2026-11-19", text: "1 Aether Spellbomb\n1 Aether Syphon\n1 Archaeomancer\n1 Bag of Holding\n1 Baxter Building\n1 Baxter, Fly in the Ointment\n1 Blasted Landscape\n1 Boon of the Wish-Giver\n1 Capital City\n1 Cloud of Faeries\n1 Collector's Vault\n1 Confounding Conundrum\n1 Curse of Surveillance\n1 Curse of Verbosity\n1 Daily Bugle Newspaper\n1 Desert of the Mindful\n1 Donnie & April, Adorkable Duo\n1 Fantastic Elasticity\n1 Fractured Sanity\n1 Frantic Search\n1 Ghostly Flicker\n1 Gilded Lotus\n1 H.E.R.B.I.E. Scout Unit\n1 Hieroglyphic Illumination\n1 High Tide\n1 Homunculus Horde\n1 Illusionist's Stratagem\n1 Interdict\n32 Island\n1 Jace's Erasure\n1 Kang the Conqueror\n1 Kiora, the Rising Tide\n1 Lonely Sandbar\n1 L\u00f3rien Revealed\n1 Lyla, Holographic Assistant\n1 Moonsilver Key\n1 Muddle the Mixture\n1 Nimble Obstructionist\n1 Ominous Seas\n1 Peter Parker's Camera\n1 Psychosis Crawler\n1 PuPu UFO\n1 Reconnaissance Mission\n1 Remote Isle\n1 Scrounging Skyray\n1 Shadow of the Second Sun\n1 Snap\n1 Sol Ring\n1 Sol Talisman\n1 Sphinx's Tutelage\n1 Squelch\n1 Striped Riverwinder\n1 Struggle for Project Purity\n1 Sublime Epiphany\n1 Super Intelligence\n1 Teferi's Tutelage\n1 The Unagi of Kyoshi Island\n1 Thr\u00f3r's Map\n1 Trade the Helm\n1 Troop of Ponies\n1 Turnabout\n1 Uncover the Moon-Letters\n1 Thran Dynamo\n1 Vizier of Tumbling Sands\n1 Voidmage Husher\n1 Waxen Shapethief\n1 Weather Maker\n1 Worn Powerstone\n\n1 Reed Richards, Smartest Man" },
    { key: "nephilim", name: "Nephilim Epochal (Changeling tribal aggro)", colors: ["W","U","B","R","G"], desc: "Five-color Nephilim and Changeling tribal: every changeling counts as a Nephilim, so Nephilim Epochal and Orvar, Chameleon and Moritte push stats and attack for aggro (the owner's list)", checked: "2026-11-19", text: "1 Abundant Countryside\n1 Aggressive Urge\n1 Balduvian Rage\n1 Belonging\n1 Blood Crypt\n1 Brainspoil\n1 Breeding Pool\n1 Chameleon, Master of Disguise\n1 Changeling Wayfinder\n1 Chomping Changeling\n1 Chronicle of Victory\n1 Clutch of the Undercity\n1 Command Tower\n1 Dune-Brood Nephilim\n1 Echocasting Symposium\n1 Ember Island Production\n1 Enter the Enigma\n1 Feisty Spikeling\n1 Felidar Guardian\n1 Firdoch Core\n1 Fire-Belly Changeling\n1 Flicker\n1 Flickerwisp\n1 Flock Impostor\n4 Forest\n1 Gangly Stompling\n1 Glint-Eye Nephilim\n1 Godless Shrine\n1 Graveshifter\n1 Hallowed Fountain\n1 Harmonized Crescendo\n1 Indatha Triome\n1 Ink-Treader Nephilim\n1 Irenicus's Vile Duplication\n4 Island\n1 Ketria Triome\n1 Kindred Dominance\n1 Lavaspur Boots\n1 Legion Leadership\n1 Leyline of the Guildpact\n1 L\u00f3rien Revealed\n1 Mirror Entity\n1 Mischievous Sneakling\n1 Moritte of the Frost\n3 Mountain\n1 Mutable Explorer\n1 Omni-Changeling\n1 Orcrist, Goblin-cleaver\n1 Orvar, the All-Form\n1 Overgrown Tomb\n1 Personify\n3 Plains\n1 Prideful Feastling\n1 Prismatic Undercurrents\n1 Realmbreaker, the Invasion Tree\n1 Relic of Sauron\n1 Revitalizing Repast\n1 Rite of Replication\n1 Sacred Foundry\n1 Shamanic Revelation\n1 Skateboard\n1 Skeletal Changeling\n1 Skyclave Relic\n1 Skyshroud Claim\n1 Sol Ring\n1 Springleaf Parade\n1 Steam Vents\n1 Stomping Ground\n1 Stump Stomp\n3 Swamp\n1 Temple Garden\n1 The World Tree\n1 Three Tree Mascot\n1 Three Visits\n1 Timeless Lotus\n1 Turbulent Fen\n1 Turbulent Moor\n1 Turbulent Springs\n1 Turbulent Steppe\n1 Turbulent Wilderness\n1 Universal Automaton\n1 Venomous Changeling\n1 Watery Grave\n1 Witch-Maw Nephilim\n1 Woodland Changeling\n1 Yore-Tiller Nephilim\n1 Zagoth Triome\n\n1 Nephilim Epochal" },
    { key: "ulalek", name: "Ulalek, Fused Atrocity (Eldrazi copies)", colors: ["W", "U", "B", "R", "G"], desc: "Colorless Eldrazi and Scions: cast an Eldrazi spell, pay {C}{C} and Ulalek copies every spell and ability you control (the owner's list; Kings Bay Clock Tower is Midnight Clock)", checked: "2026-11-21", text: "1 Adarkar Wastes\n1 All Is Dust\n1 Ancient Tomb\n1 Artisan of Kozilek\n1 Ash Barrens\n1 Awakening Zone\n1 Battlefield Forge\n1 Bismuth Mindrender\n1 Bonders' Enclave\n1 Brushland\n1 Cascading Cataracts\n1 Caves of Koilos\n1 Chromatic Lantern\n1 Command Bridge\n1 Command Tower\n1 Corrupted Crossroads\n1 Deepfathom Skulker\n1 Dreamstone Hedron\n1 Drowner of Hope\n1 Eldrazi Confluence\n1 Eldrazi Conscription\n1 Eldrazi Displacer\n1 Eldrazi Linebreaker\n1 Eldrazi Monument\n1 Eldrazi Temple\n1 Eldritch Immunity\n1 Emrakul, the Exigent Doom\n1 Emrakul, the World Anew\n1 Endbringer\n1 Everflowing Chalice\n1 Exotic Orchard\n1 Forest\n1 Forsaken Monument\n1 Garruk's Uprising\n1 Glaring Fleshraker\n1 Hedron Archive\n1 Herald's Horn\n1 Hideous Taskmaster\n1 Horn of the Mark\n1 Imprisoned in the Moon\n2 Island\n1 Jodah, Archmage Eternal\n1 Karplusan Forest\n1 Midnight Clock\n1 Liberator, Urza's Battlethopter\n1 Llanowar Wastes\n1 Morophon, the Boundless\n1 Mountain\n1 Mutated Cultist\n1 Mystic Forge\n1 Oblivion Sower\n1 Omnath, Locus of the Void\n1 Opal Palace\n1 Path of Ancestry\n1 Reliquary Tower\n1 Return of the Wildspeaker\n1 Rishkar's Expertise\n1 Ruins of Oran-Rief\n1 Secluded Courtyard\n1 Selective Obliteration\n1 Shivan Reef\n1 Shrine of the Forsaken Gods\n1 Sire of Seven Deaths\n1 Sire of Stagnation\n1 Skittering Invasion\n1 Snapping Voidcraw\n1 Sol Ring\n1 Sowing Mycospawn\n1 Spawnbed Protector\n1 Spawning Bed\n1 Suffer the Past\n1 Sulfurous Springs\n1 Swamp\n1 Talisman of Curiosity\n1 Talisman of Dominance\n1 Talisman of Impulse\n1 Talisman of Resilience\n1 Temple of Malady\n1 Temple of Silence\n1 Titans' Vanguard\n1 Tomb of the Spirit Dragon\n1 Tranquil Landscape\n1 Twins of Discord\n1 Ugin, Eye of the Storms\n1 Ugin's Labyrinth\n1 Ulamog, the Defiler\n1 Ulamog's Crusher\n1 Ulamog's Dreadsire\n1 Ultima, Origin of Oblivion\n1 Warping Wail\n5 Wastes\n1 Wastescape Battlemage\n1 World Breaker\n1 Yavimaya Coast\n\n1 Ulalek, Fused Atrocity\n" },
    { key: "tifa", name: "Tifa, Martial Artist (equipment)", colors: ["W", "R", "G"], desc: "Boros and Gruul equipment: attach every Equipment you own to a hard-hitting creature, Bruenor, Cloud and Buster Sword for card advantage and damage doubling (the owner's list)", checked: "2026-11-21", text: "1 Adventurer's Inn\n1 Adventurous Impulse\n1 Aettir and Priwen\n1 Aggravated Assault\n1 Arcane Signet\n1 Ardenn, Intrepid Archaeologist\n1 Blackblade Reforged\n1 Blade of Selves\n1 Bolt Bend\n1 Bonders' Enclave\n1 Boros Charm\n1 Boros Signet\n1 Bronze Guardian\n1 Bruenor Battlehammer\n1 Buster Sword\n1 Chaos Warp\n1 Chariot of Victory\n1 Clever Concealment\n1 Cloud, Ex-SOLDIER\n1 Cloud, Midgar Mercenary\n1 Cloud, Planet's Champion\n1 Cloud's Limit Break\n1 Colossus Hammer\n1 Command Tower\n1 Conqueror's Flail\n1 Cultivate\n1 Darksteel Plate\n1 Dispatch\n1 Dragonfire Blade\n1 Exotic Orchard\n1 Fire-Lit Thicket\n1 Fireshrieker\n5 Forest\n1 Gruul War Chant\n1 Hard-Won Jitte\n1 Hold at Bay\n1 Hulkbuster Armor\n1 Jungle Shrine\n1 Kaldra Compleat\n1 Land Tax\n1 Lavaspur Boots\n1 Lifestream's Blessing\n1 Lightning Greaves\n1 Hanweir Garrison\n1 Mayael's Aria\n1 Michelangelo, Mutant BFF\n1 Mj\u00f6lnir, Hammer of Thor\n1 Mj\u00f6lnir, Storm Hammer\n1 Mossfire Valley\n4 Mountain\n1 Nemesis Mask\n1 Nettlecyst\n1 New Generation's Technique\n1 Phoenix Down\n6 Plains\n1 Pledge of Unity\n1 Professor Hojo\n1 Prowler's Helm\n1 Puresteel Paladin\n1 Radiant Grove\n1 Rampant Growth\n1 Reclaim the Wastes\n1 Restoration Magic\n1 Rogue's Passage\n1 Rugged Prairie\n1 Sacred Peaks\n1 Scavenger Grounds\n1 Selesnya Signet\n1 Slash of Light\n1 Sol Ring\n1 SOLDIER Military Program\n1 Steelshaper's Gift\n1 Summoning Materia\n1 Sungrass Prairie\n1 Sunscorched Divide\n1 Sword of Vengeance\n1 The Earth Crystal\n1 Thran Power Suit\n1 Trailblazer's Boots\n1 Ultima Weapon\n1 Ultimate Magic: Holy\n1 Vanquish the Horde\n1 Whispersilk Cloak\n1 Wooded Ridgeline\n1 Worn Powerstone\n1 Wrecking Ball Arm\n1 Yuffie, Materia Hunter\n\n1 Tifa, Martial Artist\n" },
    { key: "progenitus", name: "Progenitus (five-color)", colors: ["W", "U", "B", "R", "G"], desc: "Five-color Progenitus with Omniscience, Fires of Invention, Nyxbloom Ancient and Doubling Season: ramp, free spells, protection and fog effects (the owner's list; one Forest added to reach 100)", checked: "2026-11-21", text: "1 Aetherize\n1 Arcane Adaptation\n1 Arcane Signet\n1 Archetype of Imagination\n1 Atraxa, Praetors' Voice\n1 Avacyn, Angel of Hope\n1 Azusa, Lost but Seeking\n1 By Invitation Only\n1 Cave of Temptation\n1 Chimil, the Inner Sun\n1 Chulane, Teller of Tales\n1 Command Tower\n1 Commencement of Festivities\n1 Convolute\n1 Copperhorn Scout\n1 Crypt Incursion\n1 Cultivate\n1 Daybreak Combatants\n1 Defense of the Heart\n1 Doubling Season\n1 Drannith Magistrate\n1 Elspeth, Sun's Champion\n1 Etched Cornfield\n1 Exocrine\n1 Exotic Orchard\n1 Explore\n1 Farseek\n1 Fires of Invention\n7 Forest\n1 Frontier Bivouac\n1 Game Trail\n1 Gloomlake Verge\n1 Imperial Seal\n1 In Garruk's Wake\n6 Island\n1 Kira, Great Glass-Spinner\n1 Kodama's Reach\n1 Lightning Greaves\n1 Magma Pummeler\n1 Malanthrope\n1 Mindstatic\n1 Morophon, the Boundless\n6 Mountain\n1 Myrel, Shield of Argive\n1 Neglected Manor\n1 Nissa, Who Shakes the World\n1 Nyxbloom Ancient\n1 Omniscience\n1 Opal Palace\n1 Path of Ancestry\n6 Plains\n1 Rampant Growth\n1 Raucous Carnival\n1 Repel the Darkness\n1 Riot Control\n1 Safe Passage\n1 Screamer-Killer\n1 Shalai, Voice of Plenty\n1 Shard Convergence\n1 Shock\n1 Sol Ring\n1 Starstorm\n6 Swamp\n1 Temple of Epiphany\n1 Temple of Mystery\n1 The Wanderer\n1 Thought Vessel\n1 Three Tree Rootweaver\n1 Toxrill, the Corrosive\n1 Trygon Predator\n1 Vampiric Tutor\n1 Viashino Slaughtermaster\n1 Zimone, Quandrix Prodigy\n\n1 Progenitus\n" },
    { key: "bumbleflower", name: "Ms. Bumbleflower (five-color combo)", colors: ["W", "U", "B", "R", "G"], desc: "Five-color tempo combo: free counterspells, Food Chain, Kinnan, Displacer Kitten and a pile of mana rocks (the owner's list; Secret Lair names Hope's Aero Magic, Knights of San d'Oria, Lifelong Friendship, Paradise Chocobo, Porom's Silence Magic and Seymour Guado are Cyclonic Rift, Ranger-Captain of Eos, Eladamri's Call, Birds of Paradise, Silence and Kinnan, Bonder Prodigy; one Island added to reach 100)", checked: "2026-11-21", text: "1 Aetherflux Reservoir\n1 Ancient Tomb\n1 Arcane Signet\n1 Banishing Knack\n1 Barkchannel Pathway\n1 Bloom Tender\n1 Boseiju, Who Endures\n1 Branchloft Pathway\n1 Breeding Pool\n1 Chain of Vapor\n1 Chrome Mox\n1 City of Brass\n1 Cloud of Faeries\n1 Command Tower\n1 Consecrated Sphinx\n1 Dark Sphere\n1 Delif's Cone\n1 Devoted Druid\n1 Displacer Kitten\n1 Dryad Arbor\n1 Emergence Zone\n1 Enduring Vitality\n1 Enlightened Tutor\n1 Esper Sentinel\n1 Eternal Scourge\n1 Evolution Witness\n1 Exotic Orchard\n1 Faeburrow Elder\n1 Fierce Guardianship\n1 Flooded Strand\n1 Flusterstorm\n1 Food Chain\n1 Force of Negation\n1 Force of Will\n1 Freed from the Real\n1 Gaea's Cradle\n1 Gemstone Caverns\n1 Generous Patron\n1 Grand Abolisher\n1 Green Sun's Zenith\n1 Hallowed Fountain\n1 Island\n1 Hengegate Pathway\n1 Cyclonic Rift\n1 Hullbreaker Horror\n1 Incubation Druid\n1 Ranger-Captain of Eos\n1 Kutzil, Malamet Exemplar\n1 Eladamri's Call\n1 Lotus Petal\n1 Mana Confluence\n1 Mana Vault\n1 Mental Misstep\n1 Mindbreak Trap\n1 Mishra's Bauble\n1 Misthollow Griffin\n1 Misty Rainforest\n1 Mockingbird\n1 Mox Diamond\n1 Mystic Remora\n1 Mystical Tutor\n1 Nature's Rhythm\n1 Noble Hierarch\n1 Otawara, Soaring City\n1 Birds of Paradise\n1 Path to Exile\n1 Polluted Delta\n1 Pollywog Prodigy\n1 Silence\n1 Retraction Helix\n1 Rhystic Study\n1 Savannah\n1 Scalding Tarn\n1 Seedborn Muse\n1 Kinnan, Bonder Prodigy\n1 Shrieking Drake\n1 Smothering Tithe\n1 Snap\n1 Sol Ring\n1 Stern Scolding\n1 Swan Song\n1 Swift Reconfiguration\n1 Swords to Plowshares\n1 Temple Garden\n1 The One Ring\n1 Tormod's Crypt\n1 Tropical Island\n1 Tundra\n1 Urza's Bauble\n1 Urza's Saga\n1 Valley Floodcaller\n1 Verdant Catacombs\n1 View from Above\n1 Vigean Graftmage\n1 Voice of Victory\n1 Walking Ballista\n1 Whitemane Lion\n1 Windswept Heath\n1 Wooded Foothills\n\n1 Ms. Bumbleflower\n" },
    { key: "kardur", name: "Kardur, Doomscourge (Rakdos politics)", colors: ["B", "R"], desc: "Rakdos group slug: Kardur forces opposing creatures to attack, drains when attackers die, with Valgavoth, Havoc Festival and Wound Reflection (the owner's list)", checked: "2026-11-21", text: "1 Act of Treason\n1 Akul the Unrepentant\n1 Arcane Signet\n1 Archfiend of Depravity\n1 Archfiend of Despair\n1 Basilisk Collar\n1 Bladewing, Deathless Tyrant\n1 Blasphemous Act\n1 Bonecache Overseer\n1 Chain Reaction\n1 Champion's Helm\n1 Chaos Warp\n1 Chimil, the Inner Sun\n1 Command Tower\n1 Conjurer's Closet\n1 Corrupt\n1 Coruscation Mage\n1 Darkstar Augur\n1 Daybreak Combatants\n1 Delete\n1 Demon's Horn\n1 Diabolic Tutor\n1 Emergency Weld\n1 Exocrine\n1 Exotic Orchard\n1 Exquisite Blood\n1 Feed the Swarm\n1 Fiery Emancipation\n1 God-Pharaoh's Statue\n1 Grave Betrayal\n1 Havoc Festival\n1 Hidden Grotto\n1 Imperial Seal\n1 In Garruk's Wake\n1 Journeyer's Kite\n1 Kaervek the Merciless\n1 Kessig Flamebreather\n1 Lightning Greaves\n1 Mishra, Tamer of Mak Fawa\n17 Mountain\n1 No One Left Behind\n1 Ob Nixilis, the Fallen\n1 Ob Nixilis, Unshackled\n1 Opal Palace\n1 Overwhelming Remorse\n1 Parasitic Grasp\n1 Path of Ancestry\n1 Shady Informant\n1 Shock\n1 Sol Ring\n1 Solemn Simulacrum\n1 Staff of the Death Magus\n1 Starlit Soothsayer\n1 Starstorm\n1 Sure Strike\n17 Swamp\n1 Swiftfoot Boots\n1 Temple of the False God\n1 Tendrils of Corruption\n1 The Lord of Pain\n1 Thought Vessel\n1 Valgavoth, Harrower of Souls\n1 Valgavoth, Terror Eater\n1 Valgavoth's Faithful\n1 Vampiric Tutor\n1 Village Rites\n1 Wound Reflection\n\n1 Kardur, Doomscourge\n" },
    { key: "captainamerica", name: "Captain America, Team Leader (Avengers)", colors: ["W", "U", "R"], desc: "Boros, Azorius and Izzet Avengers: legendary heroes, Collective Inferno, flicker and counters (the owner's list; Avengers Monitoring Station, S.H.I.E.L.D. Spy Satellite, Raise Repulsor Shields and Shadowbringers are Herald's Horn, Fellwar Stone, Raise the Palisade and Dovin's Veto)", checked: "2026-11-21", text: "1 Ant-Man, Elusive Avenger\n1 Arcane Denial\n1 Arcane Signet\n1 Austere Command\n1 Avenge\n1 Herald's Horn\n1 Avengers Tower\n1 Black Widow, Agile Avenger\n1 Blade Historian\n1 Bolt Bend\n1 Captain America, Living Legend\n1 Captain Marvel, Apex Avenger\n1 Chain Reaction\n1 Clever Concealment\n1 Clifftop Retreat\n1 Collective Inferno\n1 Command Tower\n1 Counterspell\n1 Deflecting Palm\n1 Destroy Evil\n1 Director Nick Fury\n1 Door of Destinies\n1 Exotic Orchard\n1 Falcon and Redwing\n1 Firebird, Blazing Ranger\n1 Frostboil Snarl\n1 Furycalm Snarl\n1 Glacial Fortress\n1 Hallowed Fountain\n1 Hawkeye, Avenging Archer\n1 Hindering Light\n1 Human Torch, Johnny Storm\n1 Iron Man, Armored Avenger\n5 Island\n1 Jocasta, Automaton Avenger\n1 Karn's Bastion\n1 Key to the City\n1 Kindred Discovery\n1 Land Tax\n1 Make Your Move\n1 Methods of the Mighty\n1 Monica Rambeau\n1 Morningtide's Light\n5 Mountain\n1 Multiversal Incursion\n1 Mystic Gate\n1 Mystic Monastery\n1 Path of Ancestry\n1 Photon, Mighty Marvel\n6 Plains\n1 Port Town\n1 Prairie Stream\n1 Professor Hulk\n1 Propaganda\n1 Radiant Summit\n1 Raise the Palisade\n1 Relic of Legends\n1 Render Silent\n1 Rewind\n1 Roaming Throne\n1 Fellwar Stone\n1 Sacred Foundry\n1 Scarlet Witch, Chaotic Avenger\n1 Secluded Courtyard\n1 Dovin's Veto\n1 Shang-Chi and the Ten Rings\n1 She-Hulk, Wallbreaker\n1 Silver Sable, Mercenary Leader\n1 Slip Out the Back\n1 Sol Ring\n1 Spectator Seating\n1 Speed, Young Avenger\n1 Steam Vents\n1 Sulfur Falls\n1 Supreme Verdict\n1 Swords to Plowshares\n1 Talisman of Conviction\n1 Tamiyo, Upriser Crowned\n1 The Mind Stone\n1 The Ozolith\n1 Thor, Asgard's Avenger\n1 Thought Vessel\n1 Unclaimed Territory\n1 Winter Soldier, Reborn Avenger\n1 Wonder\n1 Wraith, Vicious Vigilante\n\n1 Captain America, Team Leader\n" },
    { key: "lavinia", name: "Lavinia, Azorius Renegade (stax control)", colors: ["W", "U"], desc: "Azorius hatebears and control: Lavinia stops free spells, with Teferis, Rest in Peace, Hushbringer, Narset and Thassa's Oracle (the owner's list; Vault Boy, Cap Collector is Grand Arbiter Augustin IV)", checked: "2026-11-21", text: "1 Akroma's Memorial\n1 Akroma's Vengeance\n1 Akroma's Will\n1 An Offer You Can't Refuse\n1 Ascend from Avernus\n1 Authority of the Consuls\n1 Avacyn, Angel of Hope\n1 Avacyn's Memorial\n1 Azorius Signet\n1 Blind Obedience\n1 By Invitation Only\n1 Consecrated Sphinx\n1 Containment Priest\n1 Counterspell\n1 Cyclonic Rift\n1 Deep Analysis\n1 Dovin's Veto\n1 Drannith Magistrate\n1 Eiganjo, Seat of the Empire\n1 Enlightened Tutor\n1 Faerie Mastermind\n1 Farewell\n1 Flusterstorm\n1 Ghostly Prison\n1 Grafdigger's Cage\n1 Grand Abolisher\n1 Hushbringer\n14 Island\n1 Jace, Wielder of Mysteries\n1 Kami of the Crescent Moon\n1 Knowledge Pool\n1 Laboratory Maniac\n1 Land Tax\n1 Leyline of Anticipation\n1 Lightning Greaves\n1 Linvala, Keeper of Silence\n1 Mana Drain\n1 Mithril Coat\n1 Mystic Gate\n1 Narset, Parter of Veils\n1 Nimbus Maze\n1 Otawara, Soaring City\n1 Path to Exile\n13 Plains\n1 Ponder\n1 Proft's Eidetic Memory\n1 Propaganda\n1 Reliquary Tower\n1 Rest in Peace\n1 Rhystic Study\n1 Sea Gate Restoration\n1 Sensei's Divining Top\n1 Silence\n1 Slaughter the Strong\n1 Smothering Tithe\n1 Sol Ring\n1 Solemnity\n1 Soulless Jailer\n1 Supreme Verdict\n1 Swan Song\n1 Swords to Plowshares\n1 Teferi, Hero of Dominaria\n1 Teferi, Mage of Zhalfir\n1 Teferi, Time Raveler\n1 Teferi's Protection\n1 Thalia, Heretic Cathar\n1 Thassa, Deep-Dwelling\n1 Thassa's Oracle\n1 Thought Vessel\n1 Thran Dynamo\n1 Time Wipe\n1 Triskaidekaphile\n1 Grand Arbiter Augustin IV\n1 Weathered Runestone\n\n1 Lavinia, Azorius Renegade\n" },
    { key: "grizzlegom", name: "Grizzlegom, Hurloon Hero (domain lands)", colors: ["R", "G"], desc: "Domain and lands: Grizzlegom makes Soldiers, draws, drains, grows and gains life for every basic land type you control, so the deck packs every dual, triome and ramp spell (the owner's list; the Secret Lair names Charge of Eternia and Hikaru Sulu, Peerless Pilot are Full Throttle and Loot, Exuberant Explorer)", checked: "2026-11-09", text: "1 Atalan Jackal\n1 Beast Within\n1 Blood Crypt\n1 Boots of Speed\n1 Branching Timeline\n1 Breeding Pool\n1 Canopy Vista\n1 Canyon Slough\n1 Captain Kathryn Janeway\n1 Chaos Warp\n1 Full Throttle\n1 Cinder Glade\n1 Coastal Peak\n1 Dal R'El, Augment Orphan\n1 Eclipsed Steppe\n1 Elemental Teachings\n1 Escape to the Wilds\n1 Fblthp, Knows the Way\n1 Festering Thicket\n1 Fetid Pools\n2 Forest\n1 Garruk's Uprising\n1 Genesis Wave\n1 Gladiolus Amicitia\n1 Glittering Massif\n1 Godless Shrine\n1 Gogo, Mysterious Mime\n1 Hallowed Fountain\n1 Harrow\n1 Loot, Exuberant Explorer\n1 Hit It!\n1 Horizon Explorer\n1 Indatha Triome\n1 Irrigated Farmland\n2 Island\n1 Jaheira's Respite\n1 Jetmir's Garden\n1 Ketria Triome\n1 Lavaspur Boots\n1 Lumbering Worldwagon\n1 Momentous Fall\n2 Mountain\n1 Overgrown Tomb\n2 Plains\n1 Prairie Stream\n1 Primeval Herald\n1 Prismatic Undercurrents\n1 Purestrain Genestealer\n1 Radiant Summit\n1 Raffine's Tower\n1 Rain-Slicked Copse\n1 Raugrin Triome\n1 Return of the Wildspeaker\n1 Sacred Foundry\n1 Savai Triome\n1 Scattered Groves\n1 Scorched Geyser\n1 Seize the Day\n1 Sheltered Thicket\n1 Sickbay\n1 Simulacrum Shaper\n1 Skateboard\n1 Smoldering Marsh\n1 Sodden Verdure\n1 Sowing Mycospawn\n1 Spara's Headquarters\n1 Sporocyst\n1 Stable Wormhole\n1 Steam Vents\n1 Stomping Ground\n1 Studious First-Year\n1 Summer Bloom\n1 Summon: Fenrir\n1 Sunken Hollow\n1 Sutina, Speaker of the Tajuru\n2 Swamp\n1 Swiftfoot Boots\n1 Temple Garden\n1 The Earth King\n1 The Holodeck\n1 The Weatherseed Treaty\n1 Through the Forest Gate\n1 Timeless Witness\n1 Travel Through Caradhras\n1 Tromp the Domains\n1 Troop of Ponies\n1 U.S.S. Voyager, Lone Wanderer\n1 Ulvenwald Hydra\n1 Umbral Expanse\n1 Vernal Fen\n1 Watery Grave\n1 Xander's Lounge\n1 Zagoth Triome\n1 Ziatora's Proving Ground\n\n1 Grizzlegom, Hurloon Hero" },
    { key: "piru", name: "Piru, the Volatile (Mardu tokens and drain)", colors: ["W","B","R"], desc: "Mardu tokens, drain and politics: Piru, the Volatile leads Kambal, Judith, Kazuul, Zurgo and Athreos with token makers, Akroan Horse and Plague of Vermin (the owner's list)", checked: "2026-12-02", text: "1 Adeline, Resplendent Cathar\n1 Akroan Horse\n1 Anim Pakal, Thousandth Moon\n1 Arcane Signet\n1 Astral Cornucopia\n1 Athreos, Shroud-Veiled\n1 Barbed Servitor\n1 Battlefield Forge\n1 Benevolent Offering\n1 Big Apple, 3 a.m.\n1 Blood Crypt\n1 Brainspoil\n1 Brash Taunter\n1 Brass Infiniscope\n1 Call the Coppercoats\n1 Caves of Koilos\n1 Chromatic Lantern\n1 Chromatic Orrery\n1 Circle of Power\n1 Combat Calligrapher\n1 Command Chair\n1 Command Tower\n1 Cut of the Profits\n1 Damnable Pact\n1 Dimir Machinations\n1 Eiganjo Uprising\n1 Endless Foot Assault\n1 Exotic Orchard\n1 Fire Covenant\n1 Genesis Chamber\n1 Germinate Recruits\n1 Goblin Spymaster\n1 Grand Crescendo\n1 Hedron Archive\n1 Illicit Shipment\n1 Join the Collective\n1 Judith, Carnage Connoisseur\n1 Kambal, Profiteering Mayor\n1 Kazuul, Tyrant of the Cliffs\n1 Kazuul's Fury // Kazuul's Cliffs\n1 Koloth, Tribble Hunter\n1 Krenko, Tin Street Kingpin\n1 Luxury Suite\n1 M'Ress, Crew Coordinator\n8 Mountain\n1 Nasty End\n1 Nomad Outpost\n1 Ob Nixilis, the Adversary\n1 Otharri, Suns' Glory\n1 Plague of Vermin\n8 Plains\n1 Reanimate\n1 Reflecting Pool\n1 Rise of the Dark Realms\n1 Rise of the Deathbringer\n1 Royal Talon Fighter Jet\n1 Rugged Prairie\n1 Sacred Foundry\n1 Sanguine Bond\n1 Skyclave Relic\n1 Slaughter Specialist\n1 Sol Ring\n1 Song of Totentanz\n1 Spectator Seating\n1 Stuffy Doll\n1 Sulfurous Springs\n8 Swamp\n1 Tempt with Vengeance\n1 The Eternity Elevator\n1 The Guardian of Forever\n1 The Queen of Dale\n1 The Sentry, Golden Guardian\n1 Turbulent Crater\n1 Turbulent Moor\n1 Turbulent Steppe\n1 Vito, Thorn of the Dusk Rose\n1 Yes Man, Personal Securitron\n1 Zurgo, Thunder's Decree\n\n1 Piru, the Volatile" },
    { key: "aerid", name: "Aerid Konstrari", colors: ["R", "G"], desc: "Gruul artifacts and Heartwood tokens: Aerid and its helpers make artifact tokens that ping, ramp and double up (Doubling Season, Parallel Lives, Stridehangar Automaton), with Agatha, Orthion and Svella as engines (the owner's list)", checked: "2026-11-25", text: "1 Agatha of the Vile Cauldron\n1 Arcane Signet\n1 Beast Within\n1 Big Score\n1 Birds of Paradise\n1 Blade of Selves\n1 Blasphemous Act\n1 Chaos Warp\n1 Cinder Glade\n1 City of Death\n1 Command Tower\n1 Commercial District\n1 Craterclaw Colossus\n1 Cursed Mirror\n1 Darksteel Citadel\n1 Depthshaker Titan\n1 Disciple of Freyalise // Garden of Freyalise\n1 Displaced Dinosaurs\n1 Doubling Season\n1 Fellwar Stone\n1 Fire-Lit Thicket\n14 Forest\n1 Game Trail\n1 Garruk's Uprising\n1 Goblin Anarchomancer\n1 Great Furnace\n1 Gruul Signet\n1 Heartwood Crafter // Soul Tether\n1 Hellkite Tyrant\n1 Helm of the Host\n1 Herd Heirloom\n1 Heroic Intervention\n1 Hungering Puppetbeast\n1 Idol of Oblivion\n1 Improvised Arsenal\n1 Ingenious Artillerist\n1 Jaxis, the Troublemaker\n1 Jiang Yanggu, Never Alone\n1 Karplusan Forest\n1 Kessig Wolf Run\n12 Mountain\n1 Nature's Lore\n1 Orthion, Hero of Lavabrink\n1 Parallel Lives\n1 Reckless Fireweaver\n1 Return of the Wildspeaker\n1 Rhythm of the Wild\n1 Rishkar's Expertise\n1 Rockfall Vale\n1 Rootbound Crag\n1 Roxanne, Starfall Savant\n1 Sarinth Greatwurm\n1 Sarinth Steelseeker\n1 Second Harvest\n1 Slagwoods Bridge\n1 Sol Ring\n1 Spire Garden\n1 Stomping Ground\n1 Stridehangar Automaton\n1 Svella, Ice Shaper\n1 Swiftfoot Boots\n1 Talisman of Impulse\n1 Tempestra, Dame of Games\n1 Tenured Tethermage\n1 The Reaver Cleaver\n1 Thornspire Verge\n1 Three Visits\n1 Tireless Provisioner\n1 Tree of Tales\n1 Unexpected Windfall\n1 Unwinding Clock\n1 Vandalblast\n1 Weftstalker Ardent\n1 Wooded Foothills\n1 Woodwork Prodigy // Soul Tether\n\n1 Aerid Konstrari" },
    { key: "roxanne", name: "Roxanne, Starfall Savant", colors: ["R", "G"], desc: "Gruul mana and artifacts: Roxanne and a pile of mana makers (Rok-Tahk makes every creature tap for {G}{G}, Autumn Willow adds extra {G} from land creatures, Bighorner Rancher, Heartwood Crafter) feed big finishes: Fireball, Devastating Onslaught and Storm King's Thunder, with Doc Samson and Staff of Domination as an infinite-mana combo (the owner's list).", checked: "2026-12-07", text: "1 Aerid Konstrari\n1 Altar of Dementia\n1 Arcane Signet\n1 Autumn Willow, Harmony\n1 Bala Ged Recovery\n1 Big Score\n1 Bighorner Rancher\n1 Brass Infiniscope\n1 Brass's Bounty\n1 Cinder Glade\n1 Command Tower\n1 Cragcrown Pathway\n1 Cursed Mirror\n1 David and Carol Marcus, Creators\n1 Devastating Onslaught\n1 Disciple of Freyalise\n1 Doc Samson, Super Psychiatrist\n1 Dryad's Revival\n1 Emeritus of Abundance\n1 Escape to the Wilds\n1 Fire-Lit Thicket\n1 Fireball\n10 Forest\n1 Fyndhorn Elves\n1 Game Trail\n1 Goblin Cannon\n1 Groundchuck & Dirtbag\n1 Heartwood Crafter\n1 Inferno of the Star Mounts\n1 Inspired Tinkering\n1 Kami of Whispered Hopes\n1 Karplusan Forest\n1 Kessig Wolf Run\n1 Konstrari Improviser\n1 Lavaspur Boots\n1 Lifestream's Blessing\n1 Mole Man, Moloid Master\n1 Momentous Fall\n11 Mountain\n1 Mutable Explorer\n1 Overlord of the Hauntwoods\n1 Pair o' Dice Lost\n1 Pinnacle Monk\n1 Prismatic Undercurrents\n1 Reap the Past\n1 Regrowth\n1 Replicating Ring\n1 Rockfall Vale\n1 Rok-Tahk, Budding Scientist\n1 Rootbound Crag\n1 Sarinth Greatwurm\n1 Saurian Explorer\n1 Second Harvest\n1 Shamanic Revelation\n1 Skateboard\n1 Skyclave Relic\n1 Sol Ring\n1 Spatial Anomaly\n1 Spider-Man, Brooklyn Visionary\n1 Spire Garden\n1 Springleaf Parade\n1 Stable Wormhole\n1 Staff of Domination\n1 Stomping Ground\n1 Storm King's Thunder\n1 Stump Stomp\n1 Svella, Ice Shaper\n1 Sword of the Paruns\n1 Temporal Anomaly\n1 Temur Sabertooth\n1 Tenured Tethermage\n1 The Ooze\n1 Thornspire Verge\n1 Timeless Witness\n1 Travel Through Caradhras\n1 Treacherous Terrain\n1 Treasure Vault\n1 Umbral Mantle\n1 Verdant Kraken\n1 Woodwork Prodigy\n\n1 Roxanne, Starfall Savant" },
    { key: "superskrull", name: "Super-Skrull (five-color defenders)", colors: ["W", "U", "B", "R", "G"], desc: "Five-color walls and toughness: Super-Skrull makes 0/4 Walls, and High Alert, Doran and The Kingpin of Crime turn toughness into damage, with Zirda and Training Grounds for cheap abilities (the owner's list; Chaos Emerald and Glittering Caves of Aglarond are the Secret Lair names of Lotus Petal and Gemstone Caverns)", checked: "2026-11-12", text: "1 Arcane Signet\n1 Arid Mesa\n1 Astral Cornucopia\n1 Atraxa, Grand Unifier\n1 Auroral Procession\n1 Beast Within\n1 Bender's Waterskin\n1 Bhaal's Invoker\n1 Biomancer's Familiar\n1 Blight Pile\n1 Blightstep Pathway\n1 Blood Crypt\n1 Bloodstained Mire\n1 Boseiju, Who Endures\n1 Brass Infiniscope\n1 Brightclimb Pathway\n1 Caves of Koilos\n1 Lotus Petal\n1 Clearwater Pathway\n1 Colossal Skyturtle\n1 Command Tower\n1 Commit // Memory\n1 Dark Ritual\n1 Darkbore Pathway\n1 Deathcap Glade\n1 Debt to the Deathless\n1 Demonic Tutor\n1 Dimir Infiltrator\n1 Dizzy Spell\n1 Donnie & April, Adorkable Duo\n1 Doran, Besieged by Time\n1 Drift of Phantasms\n1 Drown in Dreams\n1 Dryad's Revival\n1 Everflowing Chalice\n1 Exotic Orchard\n1 Exsanguinate\n1 Fell the Profane\n1 Fetid Heath\n1 Flooded Strand\n1 Generous Gift\n1 Gemstone Caverns\n1 Godless Shrine\n1 Hagra Mauling\n1 Healing Technique\n1 Hedron Archive\n1 Heroic Intervention\n1 High Alert\n1 Jadzi, Oracle of Arcavios\n1 Lifestream's Blessing\n1 Luxury Suite\n1 Mana Confluence\n1 Misty Rainforest\n1 Moonsilver Key\n1 Muddle the Mixture\n1 Noxious Revival\n1 Otawara, Soaring City\n1 Overgrown Tomb\n1 Perplex\n1 Polluted Delta\n1 Raffine's Tower\n1 Reanimate\n1 Reap the Past\n1 Relic of Sauron\n1 Sarinth Greatwurm\n1 Savannah\n1 Scour for Scrap\n1 Shadow of the Second Sun\n1 Skyclave Relic\n1 Skyshroud Claim\n1 Sol Ring\n1 Spara's Headquarters\n1 Spry and Mighty\n1 Surge of Salvation\n6 Swamp\n1 Taiga\n1 Tellah, Great Sage\n1 The Eternity Elevator\n1 The Kingpin of Crime\n1 Thran Dynamo\n1 Three Visits\n1 Training Grounds\n1 Turnabout\n1 Undergrowth Stadium\n1 Unstoppable Plan\n1 Vampiric Tutor\n1 Vault of Champions\n1 Verdant Catacombs\n1 Victory Chimes\n1 Watery Grave\n1 Wilderness Reclamation\n1 Worn Powerstone\n1 Wreck Hunter\n1 Zirda, the Dawnwaker\n\n1 Super-Skrull" },
    { key: "aurelialaw", name: "Aurelia, the Law Above (Boros angels and phoenixes)", colors: ["R", "W"], desc: "Boros go-wide: Aurelia draws whenever anyone attacks with three or more creatures and burns the table at five, with angels, phoenixes that come back attacking, Gisela doubling damage and The Warring Triad", checked: "2026-11-12", text: "1 Adult Gold Dragon\n1 Angel of Indemnity\n1 Angel of the Ruins\n1 Angelic Sell-Sword\n1 Anya, Merciless Angel\n1 Arcane Signet\n1 Arid Archway\n1 Ascend from Avernus\n1 Aurelia, the Warleader\n1 Avacyn, Angel of Hope\n1 Basandra, Battle Seraph\n1 Battlefield Forge\n1 Big Score\n1 Bitterthorn, Nissa's Animus\n1 Boon-Bringer Valkyrie\n1 Borrowed Knowledge\n1 Brass Infiniscope\n1 Cartographer's Hawk\n1 Clifftop Retreat\n1 Collector's Vault\n1 Command Tower\n1 Continue?\n1 Count on Luck\n1 Courier Hawk\n1 Dazzling Angel\n1 Emerge from the Cocoon\n1 Enter the Avatar State\n1 Excava, the Risen Past\n1 Firemane Commando\n1 Flamewake Phoenix\n1 Flumph\n1 Furycalm Snarl\n1 Gilded Lotus\n1 Gisela, Blade of Goldnight\n1 Glittering Massif\n1 Hall\n1 Healer's Hawk\n1 Hobgoblin, Mantled Marauder\n1 Inspiring Overseer\n1 Joshua, Phoenix's Dominant\n1 Karmic Guide\n1 Late to Dinner\n1 Laughing Mad\n1 Lorehold, the Historian\n1 Magmaquake\n1 Mind Stone\n1 Mines of Moria\n1 Molten Disaster\n9 Mountain\n1 Needleverge Pathway\n1 Ornithopter of Paradise\n1 Phoenix Chick\n13 Plains\n1 PuPu UFO\n1 Radiant Summit\n1 Rescue Skiff\n1 Resurrection\n1 RMS Titanic\n1 Rugged Prairie\n1 Sacred Foundry\n1 Seize the Spoils\n1 Sejiri Shelter\n1 Sol Ring\n1 Song of Totentanz\n1 Spectator Seating\n1 Sundown Pass\n1 Sword of the Animist\n1 The Eternity Elevator\n1 The Night of the Doctor\n1 The Warring Triad\n1 Thran Dynamo\n1 Timeless Dragon\n1 Triple Triad\n1 Turbulent Steppe\n1 Unexpected Windfall\n1 Warcry Phoenix\n1 What Must Be Done\n1 Wingnut, Bat on the Belfry\n1 Worn Powerstone\n\n1 Aurelia, the Law Above" },
    { key: "docsamson", name: "Doc Samson, Super Psychiatrist (mono-green counters)", colors: ["G"], desc: "Mono-green +1/+1 counters: Doc Samson adds an extra counter of each kind and taps for mana equal to his power, with Hardened Scales, Kalonian Hydra, the Ozolith and counter-moving artifacts (Moxite Refinery, Coalition Relic, Magistrate's Scepter)", checked: "2026-11-12", text: "1 Armorcraft Judge\n1 Astral Cornucopia\n1 Biosynthic Burst\n1 Blast Zone\n1 Boon of Boseiju\n1 Cankerbloom\n1 Centaur Glade\n1 Coalition Relic\n1 Contagion Clasp\n1 Disciple of Freyalise\n1 Dryad's Revival\n1 Duskwatch Recruiter\n1 Empowered Autogenerator\n1 Everflowing Chalice\n1 Fangs of Kalonia\n31 Forest\n1 Fyndhorn Elves\n1 Gamma Grotesque\n1 Goblin Cannon\n1 Goliath, Mass Manipulator\n1 Gyre Sage\n1 Hardened Scales\n1 Hydra Broodmaster\n1 Incubation Druid\n1 Jugan Defends the Temple\n1 Kalonian Hydra\n1 Kami of Whispered Hopes\n1 Karn's Bastion\n1 Lavaspur Boots\n1 Leatherhead, Iron Gator\n1 Lifestream's Blessing\n1 Lily Bowen, Raging Grandma\n1 Llanowar Reborn\n1 Mage-Ring Network\n1 Magistrate's Scepter\n1 Manifold Key\n1 Michelangelo, Weirdness to 11\n1 Mindless Automaton\n1 Mister Hyde, Monster Within\n1 Moxite Refinery\n1 Nature's Chosen\n1 Origin of the Hulk\n1 Ornery Tumblewagg\n1 Ozolith, the Shattered Spire\n1 Peema Trailblazer\n1 Regrowth\n1 Return of the Wildspeaker\n1 Ring of Three Wishes\n1 Rishkar, Peema Renegade\n1 Rishkar's Expertise\n1 Sazh Katzroy\n1 Screaming Shield\n1 Seeker of Skybreak\n1 Silkguard\n1 Skateboard\n1 Sol Ring\n1 Spike Feeder\n1 Staff of Domination\n1 Surestrike Trident\n1 Swashbuckler's Whip\n1 Sword of the Paruns\n1 Tangled Florahedron\n1 Temur Sabertooth\n1 The Aesir Escape Valhalla\n1 The Eternity Elevator\n1 The First Iroan Games\n1 The Ooze\n1 Tyvar's Stand\n1 Umbral Mantle\n\n1 Doc Samson, Super Psychiatrist" },
    { key: "plargg", name: "Plargg and Nassari (mono-red chaos)", colors: ["R"], desc: "Mono-red chaos: Plargg and Nassari cast spells from every player's library, with Eldrazi annihilators, goad (Grenzo, Havoc Eater, Disrupt Decorum), copies of spells cast from exile (Nalfeshnee, Spider-Verse) and Wand of Wonder", checked: "2026-11-12", text: "1 Alexios, Deimos of Kosmos\n1 Artisan of Kozilek\n1 Atsushi, the Blazing Sky\n1 Avatar of Slaughter\n1 Big Score\n1 Brass's Bounty\n1 Burnished Hart\n1 Chandra, Awakened Inferno\n1 Chaos Terminator Lord\n1 Chaos Warp\n1 Colossus of Akros\n1 Count on Luck\n1 Curse of Obsession\n1 Deflecting Swat\n1 Disrupt Decorum\n1 Dreamstone Hedron\n1 Etali, Primal Storm\n1 Fanatic of Mogis\n1 Fear of Burning Alive\n1 Fire Diamond\n1 Grenzo, Havoc Raiser\n1 Hamletback Goliath\n1 Havoc Eater\n1 Hideous Taskmaster\n1 Hill Gigas\n1 Inspired Tinkering\n1 Interdimensional Web Watch\n1 Invasion of Karsus\n1 Kazuul, Tyrant of the Cliffs\n1 Knight Rampager\n1 Koth, Fire of Resistance\n1 Laelia, the Blade Reforged\n1 Lithoform Engine\n1 Maelstrom Colossus\n1 Maximum Carnage\n40 Mountain\n1 Nalfeshnee\n1 Oliphaunt\n1 Pathrazer of Ulamog\n1 Peter Parker's Camera\n1 Pirate's Pillage\n1 Planetary Annihilation\n1 PuPu UFO\n1 Rampaging War Mammoth\n1 Realmbreaker, the Invasion Tree\n1 Return the Favor\n1 Sol Ring\n1 Spider-Verse\n1 Stolen Strategy\n1 Stonespeaker Crystal\n1 Summon: Kujata\n1 The Fire Crystal\n1 Thran Dynamo\n1 Triple Triad\n1 Unexpected Windfall\n1 Urabrask the Hidden\n1 Urabrask, Heretic Praetor\n1 Urabrask's Forge\n1 Wand of Wonder\n1 Wild Magic Surge\n\n1 Plargg and Nassari" },
    { key: "rukarumel", name: "Rukarumel, Biologist (five-color changelings and Slivers)", colors: ["W", "U", "B", "R", "G"], desc: "Five-color typal: Rukarumel makes every nontoken creature and Sliver the chosen type, backed by changelings, Slivers, Maskwood Nexus, Herald's Horn and Mirror Entity", checked: "2026-11-12", text: "1 Amoeboid Changeling\n1 Blight Mound\n1 Bloodline Pretender\n1 Boon of the Wish-Giver\n1 Call the Spirit Dragons\n1 Canopy Vista\n1 Canyon Slough\n1 Capricious Sliver\n1 Chameleon, Master of Disguise\n1 Changeling Wayfinder\n1 Chitinous Graspling\n1 Chomping Changeling\n1 Cinder Glade\n1 Circle of Power\n1 Cloudshredder Sliver\n1 Command Tower\n1 Crib Swap\n1 Crystalline Sliver\n1 Deathcap Glade\n1 Deserted Beach\n1 Double Down\n1 Dragon Tempest\n1 Dragon's Hoard\n1 Dragonstorm Globe\n1 Dreamroot Cascade\n1 Dromoka, the Eternal\n1 Eternal Witness\n1 Exotic Orchard\n1 Feisty Spikeling\n1 Festering Thicket\n1 Fetid Pools\n1 Firdoch Core\n1 Flock Impostor\n4 Forest\n1 Formless Genesis\n1 Gangly Stompling\n1 Gathering Stone\n1 Genesis of the Daleks\n1 Glissa, Herald of Predation\n1 Glittering Massif\n1 Graveshifter\n1 Guardian Gladewalker\n1 Haunted Ridge\n1 Herald's Horn\n1 Irrigated Farmland\n3 Island\n1 Krenko, Mob Boss\n1 Lórien Revealed\n1 Maskwood Nexus\n1 Mirror Entity\n1 Mischievous Sneakling\n1 Moritte of the Frost\n3 Mountain\n1 Mutable Explorer\n1 Mysterio, Master of Illusion\n1 Omni-Changeling\n1 Personify\n3 Plains\n1 Prairie Stream\n1 Prideful Feastling\n1 Prismatic Undercurrents\n1 Quickbeam, Upstart Ent\n1 Radiant Summit\n1 Rain-Slicked Copse\n1 Realmbreaker, the Invasion Tree\n1 Risen Reef\n1 Rockfall Vale\n1 Roiling Dragonstorm\n1 Rooftop Percher\n1 Scattered Groves\n1 Shattered Sanctum\n1 Sheltered Thicket\n1 Smoldering Marsh\n1 Sodden Verdure\n1 Springleaf Parade\n1 Spry and Mighty\n1 Stormcarved Coast\n1 Sundown Pass\n1 Sunken Hollow\n3 Swamp\n1 Thrumming Hivepool\n1 Timeless Witness\n1 Universal Automaton\n1 Urtet, Remnant of Memnarch\n1 Vernal Fen\n1 Vial Smasher, Gleeful Grenadier\n1 Virulent Sliver\n1 Ward Sliver\n\n1 Rukarumel, Biologist" },
    { key: "astarion", name: "Astarion, the Decadent (Orzhov life drain)", colors: ["W", "B"], desc: "Orzhov drain: Astarion doubles the life an opponent lost or the life you gained each end step, with Gray Merchant, Exsanguinate, Blood Tribute, Elenda and vampire lifelink", checked: "2026-11-12", text: "1 Abstruse Appropriation\n1 Adventurer's Inn\n1 Agent Venom\n1 Angelic Sell-Sword\n1 Arcane Signet\n1 Arterial Flow\n1 Assassin Initiate\n1 Authority of the Consuls\n1 Azula, On the Hunt\n1 Blood Tribute\n1 Boggart Trawler\n1 Boon-Bringer Valkyrie\n1 Campfire\n1 Caves of Koilos\n1 Circle of Power\n1 Clavileño, First of the Blessed\n1 Collector's Vault\n1 Command Beacon\n1 Command Tower\n1 Congregate\n1 Crowded Crypt\n1 Death Grasp\n1 Debt to the Deathless\n1 Desperate Bloodseeker\n1 Disciple of Bolas\n1 Divinity of Pride\n1 Dusk Legion Sergeant\n1 Elenda, Saint of Dusk\n1 Espers to Magicite\n1 Essence Pulse\n1 Exemplar of Light\n1 Exsanguinate\n1 Feed the Swarm\n1 Fetid Heath\n1 Final Act\n1 Gifted Aetherborn\n1 Glasswing Grace\n1 Godless Shrine\n1 Gray Merchant of Asphodel\n1 Greed\n1 Gruesome Realization\n1 Hot Dog Cart\n1 Lantern of Revealing\n1 Malboro\n1 March of the Canonized\n1 Matzalantli, the Great Door\n1 Mind Stone\n1 Noxious Gearhulk\n1 Nurgle's Conscription\n1 Ondu Inversion\n1 Order of Sacred Dusk\n1 Phyrexian Arena\n13 Plains\n1 Radiant Fountain\n1 Razorgrass Ambush\n1 Reanimate\n1 Rhox Faithmender\n1 Ripples of Undeath\n1 Rosa, Resolute White Mage\n1 Rush of Dread\n1 Senu, Keen-Eyed Protector\n1 Shadowheart, Dark Justiciar\n1 Smoke Bomb\n1 Sol Ring\n1 Stonespeaker Crystal\n1 Sunlit Marsh\n13 Swamp\n1 The Grim Captain's Locker\n1 Thran Dynamo\n1 Troll of Khazad-dûm\n1 Unburial Rites\n1 Victimize\n1 Vito, Thorn of the Dusk Rose\n1 Westvale Abbey\n1 What Must Be Done\n\n1 Astarion, the Decadent" },
    { key: "usagent", name: "U.S. Agent, John Walker (Orzhov blink)", colors: ["W", "B"], desc: "Orzhov blink and equipment: U.S. Agent's Sturdy Shield, cycling and flicker tricks (Astral Slide, Flickerwisp, Panharmonicon, Elesh Norn) with Auras and Equipment attached (the owner's list)", checked: "2026-11-02", text: "1 Acrobatic Maneuver\n1 Airbender's Reversal\n1 Angel of the Ruins\n1 Angelsong\n1 Arcane Signet\n1 Archfiend of Ifnir\n1 Ardenn, Intrepid Archaeologist\n1 Armory Automaton\n1 Ash Barrens\n1 Astral Drift\n1 Astral Slide\n1 Auriok Steelshaper\n1 Barren Moor\n1 Beatrix, Loyal General\n1 Bleachbone Verge\n1 Brainspoil\n1 Brightclimb Pathway\n1 Caves of Koilos\n1 Charcoal Diamond\n1 Charming Prince\n1 Cloudshift\n1 Command Tower\n1 Conciliator's Duelist\n1 Conjurer's Closet\n1 Costly Plunder\n1 Deadly Dispute\n1 Desolate Mire\n1 Dimir Machinations\n1 Distinguished Conjurer\n1 Dune Drifter\n1 Eclipsed Steppe\n1 Elesh Norn\n1 Elesh Norn, Mother of Machines\n1 Emerge from the Cocoon\n1 Envoy of the Ancestors\n1 Ephemerate\n1 Evil Reawakened\n1 Eviscerator's Insight\n1 Far Traveler\n1 Flickerwisp\n1 Getaway Glamer\n1 Gix, Yawgmoth Praetor\n1 God-Eternal Bontu\n1 Godless Shrine\n1 Guardian of Ghirapur\n1 Heavenly Blademaster\n1 Infernal Rebirth\n1 Late to Dinner\n1 Lazotep Quarry\n1 Malboro\n1 Mantle of the Ancients\n1 Marble Diamond\n1 Moon-Blessed Cleric\n1 Morningtide's Light\n1 Netherborn Phalanx\n1 Orzhov Signet\n1 Panharmonicon\n1 Pitiless Carnage\n14 Plains\n1 Realmbreaker, the Invasion Tree\n1 Scrollshift\n1 Secluded Steppe\n1 Sol Ring\n1 Spectacular Pileup\n1 Street Wraith\n1 Susurian Voidborn\n11 Swamp\n1 Talisman of Hierarchy\n1 Teleportation Circle\n1 Timeless Dragon\n1 Troll of Khazad-d\u00fbm\n1 Turbulent Moor\n1 Umbral Expanse\n1 Unburden\n1 Unforgiving One\n1 Void Beckoner\n\n1 U.S.Agent, John Walker" },
    { key: "kang", name: "Kang the Conqueror (mono-blue end the turn)", colors: ["U"], desc: "Mono-blue flicker, copy and extra-turn tricks: Kang takes extra turns while Time Stop, Discontinuity and Hurkyl's Final Meditation end the turn (the owner's list; Thran Dynamo stands in for Vibranium Dynamo)", checked: "2026-11-02", text: "1 Arcane Signet\n1 Archaeomancer\n1 Blur\n1 Boon of the Wish-Giver\n1 Borne Upon a Wind\n1 Chameleon, Master of Disguise\n1 Collector's Vault\n1 Commit/Memory\n1 Curse of the Swine\n1 Daily Bugle Newspaper\n1 Discontinuity\n1 Dismissive Denial\n1 Displacer Kitten\n1 Donnie & April, Adorkable Duo\n1 Echo, Perceptive Prodigy\n1 Edgar, King of Figaro\n1 Ember Island Production\n1 Essence Flux\n1 Fantastic Elasticity\n1 Frantic Search\n1 Ghostly Flicker\n1 Gilded Lotus\n1 Glasses of Urza\n1 H.E.R.B.I.E. Scout Unit\n1 Hurkyl's Final Meditation\n1 Immortus, Master of Eternity\n1 Insidious Will\n1 Inventive Iteration\n38 Island\n1 L\u00f3rien Revealed\n1 March of Swirling Mist\n1 Meneldor, Swift Savior\n1 Mind Stone\n1 Ms. Marvel, Kamala Khan\n1 Panharmonicon\n1 Peregrine Drake\n1 Planar Incision\n1 Professor Hulk\n1 Ravenform\n1 Reality Shift\n1 Reed Richards, Smartest Man\n1 Roil Cartographer\n1 Ruin Crab\n1 Scavenged Brawler\n1 See Double\n1 Silver Surfer, Cosmic Voyager\n1 Siren's Ruse\n1 Sky Diamond\n1 Skycoach Conductor\n1 Snap\n1 Sol Ring\n1 Solemn Simulacrum\n1 Spaceshift\n1 Stone of Erech\n1 The Vision\n1 The Wondrous Wasp\n1 Time Stop\n1 Turnabout\n1 Thran Dynamo\n1 Vision, Synthezoid Avenger\n1 Weather Maker\n1 Worn Powerstone\n\n1 Kang the Conqueror" },
    { key: "lorehold", name: "Lorehold, the Historian (Boros artifacts)", colors: ["R", "W"], desc: "Boros artifacts and reanimation: Lorehold gives every instant and sorcery miracle {2}, backed by Gearhulks, Vehicles, Summon sagas and mass recursion (the owner's list)", checked: "2026-11-02", text: "1 Aerial Surveyor\n1 Angel of the Ruins\n1 Arcane Signet\n1 Ash Barrens\n1 Battlefield Forge\n1 Big Apple, 3 a.m.\n1 Big Score\n1 Boros Garrison\n1 Borrowed Knowledge\n1 Brass's Bounty\n1 Brass's Tunnel-Grinder\n1 Breath of Life\n1 Brilliant Restoration\n1 Canoptek Spyder\n1 Cataclysmic Gearhulk\n1 Chaotic Transformation\n1 Clifftop Retreat\n1 Coin of Fate\n1 Colossus of the Blood Age\n1 Combustible Gearhulk\n1 Command Tower\n1 Conduit Pylons\n1 Cool but Rude\n1 Count on Luck\n1 Crystal Grotto\n1 Dreamstone Hedron\n1 Emerge from the Cocoon\n1 Everflowing Chalice\n1 Fields of Strife\n1 Furycalm Snarl\n1 Ghost Ark\n1 Gilded Lotus\n1 Glittering Massif\n1 Grand Coliseum\n1 Guildless Commons\n1 Hall\n1 Hedron Archive\n1 Inspired Tinkering\n1 Invoke Justice\n1 Iron Spider, Stark Upgrade\n1 Ironsoul Enforcer\n1 Jhoira's Familiar\n1 Knight Rampager\n1 Krang, Utrom Warlord\n1 Late to Dinner\n1 Lorehold Campus\n1 Millikin\n1 Mind Stone\n1 Miraculous Recovery\n4 Mountain\n1 Necron Monolith\n1 Needleverge Pathway\n1 Ondu Inversion\n1 Parhelion II\n5 Plains\n1 PuPu UFO\n1 Radiant Summit\n1 Razorgrass Ambush\n1 Resurrection\n1 Reunion of the House\n1 Rugged Prairie\n1 Ruin Grinder\n1 Sacred Foundry\n1 Salvation Colossus\n1 Sandstone Oracle\n1 Scavenged Brawler\n1 Seize the Spoils\n1 Shardless Outlander\n1 Snort\n1 Sol Ring\n1 Song-Mad Treachery\n1 Spectator Seating\n1 Storm of Souls\n1 Summon: Bahamut\n1 Summon: G.F. Ifrit\n1 Summon: Knights of Round\n1 Summon: Kujata\n1 Sunbillow Verge\n1 Sundering Eruption\n1 Sunscorched Divide\n1 Temple of Triumph\n1 The Capitoline Triad\n1 The Warring Triad\n1 Thran Dynamo\n1 Tocasia's Dig Site\n1 Triple Triad\n1 Tune Up\n1 Ultima\n1 Unexpected Windfall\n1 Valakut Awakening\n1 What Must Be Done\n1 Worn Powerstone\n\n1 Lorehold, the Historian" },
    { key: "jadzi", name: "Jadzi, Oracle of Arcavios (Simic)", colors: ["G", "U"], desc: "Simic bounce lands, copies and extra draws: Jadzi, Genesis Wave, Doppelgang, Sphinx's Tutelage and Teferi's Tutelage (the owner's list)", checked: "2026-11-02", text: "1 Aesi, Tyrant of Gyre Strait\n1 Alchemist's Refuge\n1 Amazing Acrobatics\n1 Arch of Orazca\n1 Arid Archway\n1 Avenger of Zendikar\n1 Beanstalk Giant\n1 Bridgeworks Battle\n1 Command Tower\n1 Commit/Memory\n1 Coral Atoll\n1 Crashing Drawbridge\n1 Cultivate\n1 Cultivator Colossus\n1 Damage Control Crew\n1 Disciple of Freyalise\n1 Doppelgang\n1 Dreamroot Cascade\n1 Drown in Dreams\n1 Ember Island Production\n1 Eternal Witness\n1 Exotic Orchard\n1 Feed the Pack\n1 Flooded Grove\n12 Forest\n1 Frantic Search\n1 Game Plan\n1 Garruk's Uprising\n1 Geier Reach Sanitarium\n1 Genesis Wave\n1 Guadosalam, Farplane Gateway\n1 Guildless Commons\n1 Harmonious Grovestrider\n1 Hunting Pack\n1 Hydroelectric Specimen\n12 Island\n1 Jidoor, Aristocratic Capital\n1 Journey of Discovery\n1 Jungle Basin\n1 Jwari Disruption\n1 Kitchen\n1 Lifestream's Blessing\n1 Lush Oasis\n1 Multani, Yavimaya's Avatar\n1 Nylea's Intervention\n1 Overflowing Basin\n1 Propaganda\n1 Psychosis Crawler\n1 Pull from Tomorrow\n1 Rampant Frogantua\n1 Rewind\n1 Sandman, Shifting Scoundrel\n1 School Daze\n1 Simic Growth Chamber\n1 Sink into Stupor\n1 Snap\n1 Sphinx's Tutelage\n1 Step Between Worlds\n1 Tangled Florahedron\n1 Tangled Islet\n1 Tatyova, Benthic Druid\n1 Teferi's Tutelage\n1 Temple of the False God\n1 Temporal Cascade\n1 Timeless Witness\n1 Turnabout\n1 Ulvenwald Hydra\n1 Urza's Mine\n1 Urza's Power Plant\n1 Urza's Tower\n1 Vineglimmer Snarl\n1 War Room\n1 Weather the Storm\n1 Windfall\n1 Wonderscape Sage\n1 Yavimaya Coast\n1 Zanarkand, Ancient Metropolis\n\n1 Jadzi, Oracle of Arcavios" },
    { key: "torgaar", name: "Torgaar, Famine Incarnate (mono-black)", colors: ["B"], desc: "Mono-black sacrifice and recursion: Torgaar halves a life total, with Shredder, Midnight Reaper, Exsanguinate and Finale of Eternity (the owner's list)", checked: "2026-11-02", text: "1 Agent Venom\n1 Ancient Vendetta\n1 Another Chance\n1 Armaggon, Future Shark\n1 Bastion of Remembrance\n1 Big Mother Mouser\n1 Blight Mound\n1 Boggart Trawler\n1 Cadaver Imp\n1 Callous Bloodmage\n1 Chalice of Life\n1 Circle of Power\n1 Clattering Augur\n1 Cornered by Black Mages\n1 Corpse Augur\n1 Court of Ambition\n1 Cryptolith Fragment\n1 Deadly Embrace\n1 Disciple of Perdition\n1 Dogged Detective\n1 Exsanguinate\n1 Fell the Profane\n1 Finale of Eternity\n1 Foot Chopper\n1 Game Over\n1 Hedron Archive\n1 Hierophant's Chalice\n1 Idol of Oblivion\n1 Intimidation Tactics\n1 Malboro\n1 Marketback Walker\n1 Midnight Reaper\n1 Morbid Opportunist\n1 No Mercy\n1 Nullpriest of Oblivion\n1 Nurgle's Conscription\n1 Nyla, Shirshu Sleuth\n1 Obsessive Pursuit\n1 Oversold Cemetery\n1 Rabid Attack\n1 Reassembling Skeleton\n1 Revenge of Ravens\n1 Ruthless Technomancer\n1 Send in the Pest\n1 Shredder, Shadow Master\n1 Shredder's Revenge\n1 Sol Ring\n1 Splinter's Technique\n37 Swamp\n1 Tallyman of Nurgle\n1 The Eternity Elevator\n1 The Falcon, Airship Restored\n1 Thran Dynamo\n1 Tithing Blade\n1 Transmogrant Altar\n1 Transpose\n1 Trespasser's Curse\n1 Troll of Khazad-d\u00fbm\n1 Underworld Hermit\n1 Victimize\n1 Worn Powerstone\n1 Young Necromancer\n1 Zuko's Conviction\n\n1 Torgaar, Famine Incarnate" },
    { key: 'bertha', name: "Big Bertha", colors: ["G"], desc: "Mono-green Mutant counters: Big Bertha grows every turn, with counter doublers (Fangs of Kalonia, Study the Classics, Hardened Scales), Mutagen tokens and big green mana (the owner's list)", checked: '2026-10-27', text: "1 Atraxa's Fall\n1 Beast Within\n1 Big Mother Mouser\n1 Bighorner Rancher\n1 Biophagus\n1 Branching Evolution\n1 Brass Infiniscope\n1 Bushmaster, Coiled Henchman\n1 Claim the Kingdom\n1 Doc Samson, Super Psychiatrist\n1 Earthbender Ascension\n1 Elementalist's Palette\n1 Emil, Vastlands Roamer\n1 Fangs of Kalonia\n1 Fertilid\n1 Flopsie, Bumi's Buddy\n36 Forest\n1 Galuf's Final Act\n1 Gamma Grotesque\n1 Goldvein Hydra\n1 Goliath, Mass Manipulator\n1 Groundchuck & Dirtbag\n1 Gyre Sage\n1 Hardened Scales\n1 Incubation Druid\n1 Inspiring Call\n1 Jocasta, Automaton Avenger\n1 Ka-Zar of the Savage Land\n1 Kami of Whispered Hopes\n1 Knight of Wundagore\n1 Leatherhead, Iron Gator\n1 Lifeblood Hydra\n1 Lily Bowen, Raging Grandma\n1 Mana Bloom\n1 Medusa, Inhuman Queen\n1 Michelangelo, Weirdness to 11\n1 Mister Hyde, Monster Within\n1 Mona Lisa, Science Geek\n1 Mutagen Man, Living Ooze\n1 Nesting Grounds\n1 Nev, the Practical Dean\n1 Origin of Metalbending\n1 Ornery Tumblewagg\n1 Ozolith, the Shattered Spire\n1 Palazzo Archers\n1 Pest Infestation\n1 Power Fist\n1 Railway Brawler\n1 Rampaging Yao Guai\n1 Sazh's Chocobo\n1 Scythecat Cub\n1 Shang-Chi, Martial Mentor\n1 Silkguard\n1 Sporocyst\n1 Study the Classics\n1 Summon: Fenrir\n1 Synchronized Charge\n1 The Earth King\n1 The Ooze\n1 Training Regimen\n1 Unbound Flourishing\n1 Vision, Synthezoid Avenger\n1 Voracious Brood\n1 Yavimaya Bloomsage\n1 Zanarkand, Ancient Metropolis\n\n1 Big Bertha\n" },
    { key: 'samutdf', name: "Samut, the Driving Force", colors: ["W","R","G"], desc: "Naya speed: Samut gives your other creatures +X/+0 where X is your speed, with Mercenary tokens, Paradigm lessons, convoke legends and big attackers (the owner's list)", checked: '2026-10-27', text: "1 Adeline, Resplendent Cathar\n1 Amonkhet Raceway\n1 An Unexpected Party\n1 Angelic Sell-Sword\n1 Anim Pakal, Thousandth Moon\n1 Animist's Awakening\n1 Arcane Signet\n1 Astral Cornucopia\n1 Avishkar Raceway\n1 Battlefield Forge\n1 Become the Avalanche\n1 Blunt the Assault\n1 Borrowed Knowledge\n1 Brass Infiniscope\n1 Burnout Bashtronaut\n1 Clifftop Retreat\n1 Collector's Vault\n1 Command Tower\n1 Congregate\n1 Daily Bugle Newspaper\n1 Decree of Savagery\n1 Devastating Onslaught\n1 Elementalist's Palette\n1 Elixir\n1 Endless Foot Assault\n1 Endrider Catalyzer\n1 Exotic Orchard\n7 Forest\n1 Form a Posse\n1 Forth Eorlingas!\n1 Garruk's Uprising\n1 Germination Practicum\n1 Gogo, Mysterious Mime\n1 Hazoret, Godseeker\n1 Horn of Valhalla\n1 Howlsquad Heavy\n1 Hulkling, Young Avenger\n1 Hunting Pack\n1 Improvisation Capstone\n1 Jaheira's Respite\n1 Jetmir's Garden\n1 Krenko, Tin Street Kingpin\n1 Lifestream's Blessing\n1 March of the Multitudes\n1 Mirage Mirror\n7 Mountain\n1 Muraganda Raceway\n1 Myr Battlesphere\n1 Open the Way\n1 Overgrown Farmland\n1 Oviya, Automech Artisan\n1 Parhelion II\n1 Phylath, World Sculptor\n7 Plains\n1 Point the Way\n1 Primeval Herald\n1 Racers' Scoreboard\n1 Radha, Heir to Keld\n1 Rampant Frogantua\n1 Restoration Seminar\n1 Return of the Wildspeaker\n1 Rockfall Vale\n1 Rolling Hamsphere\n1 Rootbound Crag\n1 Royal Talon Fighter Jet\n1 Sacred Foundry\n1 Sol Ring\n1 Song of Totentanz\n1 Spectator Seating\n1 Spire Garden\n1 Stomping Ground\n1 Sunpetal Grove\n1 Temple Garden\n1 The Earth King\n1 Threefold Thunderhulk\n1 Travel Through Caradhras\n1 Treacherous Terrain\n1 True Conviction\n1 Thran Dynamo\n1 We Ride at Dawn\n1 World Map\n1\n\n1 Samut, the Driving Force" },
    { key: 'othelm', name: "Othelm and Wernog", colors: ["W","B","G"], desc: "Abzan Clues and recursion: Wernog and Othelm (partners) with sacrifice outlets, Clues, Reveillark, The Gitrog and plenty of ways to bring creatures back (the owner's list, with both as commanders (Friends forever); the list's 35 Command Towers are one Command Tower and 34 basics, since Commander is singleton)", checked: '2026-10-27', text: "1 Angel of the Ruins\n1 Arcane Signet\n1 Athreos, God of Passage\n1 Bala Ged Recovery\n1 Bebop & Rocksteady\n1 Behold the Sinister Six!\n1 Brainspoil\n1 Braulios of Pheres Band\n1 Burning-Rune Demon\n1 Burnished Hart\n1 Cauldron of Essence\n1 Command Tower\n14 Swamp\n12 Forest\n8 Plains\n1 Crash of Rhino Beetles\n1 Dawntreader Elk\n1 Deadly Dispute\n1 Demonic Taskmaster\n1 Dimir House Guard\n1 Dimir Machinations\n1 Dryad's Revival\n1 Eternal Witness\n1 Genesis Wave\n1 Havengul Laboratory\n1 Healing Technique\n1 High Market\n1 Insidious Fungus\n1 June, Bounty Hunter\n1 Karmic Guide\n1 Lazotep Quarry\n1 Lifestream's Blessing\n1 Magus of the Balance\n1 Malboro\n1 Merchant of Truth\n1 Mind Stone\n1 Moldervine Reclamation\n1 Momentous Fall\n1 Netherborn Phalanx\n1 Noble Heritage\n1 Nurgle's Conscription\n1 Nyla, Shirshu Sleuth\n1 Obsessive Pursuit\n1 Persuasive Interrogators\n1 Pitiless Carnage\n1 Priest of Fell Rites\n1 Primeval Herald\n1 Prismatic Undercurrents\n1 Raven Eagle\n1 Reveillark\n1 Rise of the Dark Realms\n1 Sakura-Tribe Elder\n1 Sandman, Shifting Scoundrel\n1 Shadowheart, Dark Justiciar\n1 Shred Memory\n1 Sol Ring\n1 Summon: Fenrir\n1 Summon: Titan\n1 Sylvan Reclamation\n1 The Gitrog, Ravenous Ride\n1 The Soul Stone\n1 Timeless Witness\n1 Troll of Khazad-d\u00fbm\n1 Ulvenwald Hydra\n1 What Must Be Done\n1 Witch Enchanter\n1 Yavimaya Elder\n\n1 Othelm, Sigardian Outcast\n1 Wernog, Rider's Chaplain\n" },
    { key: 'gishath', name: "Gishath, Sun's Avatar", colors: ["R", "G", "W"], desc: "Naya Dinosaurs: ramp into huge Dinosaurs and cast free spells, with a 8-mana haste commander that puts more Dinosaurs onto the battlefield when it connects (the owner's list)", checked: '2026-10-15', text: "1 Order // Chaos\n1 Ornery Dilophosaur\n1 Giant Cindermaw\n1 Soaring Sandwing\n1 Snakeskin Veil\n1 Annoyed Altisaur\n1 Rampaging Ceratops\n1 Tyrranax Atrocity\n1 Feat of Resistance\n1 Ravenous Sailback\n1 Game Trail\n1 Commander's Sphere\n1 Nurturing Bristleback\n1 Panicked Altisaur\n1 Scytheclaw Raptor\n1 Zetalpa, Primal Dawn\n1 Sheltering Landscape\n1 Earthshaker Dreadmaw\n1 Rampaging Brontodon\n1 Burning Sun's Avatar\n1 Ancestors' Aid\n1 Cinder Glade\n9 Plains\n1 Terminus\n1 Etali, Primal Storm\n1 Farseek\n1 Wakening Sun's Avatar\n1 Kinjalli's Sunwing\n1 Cultivate\n1 Gaea's Gift\n1 Regal Behemoth\n1 Rampant Growth\n1 Regisaur Alpha\n1 Karplusan Forest\n1 Marauding Raptor\n1 Tyvar's Stand\n1 Ghalta and Mavren\n1 Inspiring Vantage\n1 Kodama's Reach\n1 Impact Tremors\n6 Mountain\n1 Crop Rotation\n1 Eldritch Evolution\n1 Command Tower\n1 Thran Dynamo\n1 Trumpeting Carnosaur\n7 Forest\n1 Rampaging Ferocidon\n1 Virtue of Strength\n1 Nature's Rhythm\n1 Rebuff the Wicked\n1 Tyrranax Rex\n1 Zacama, Primal Calamity\n1 Monster Manual\n1 Temple Garden\n1 Stomping Ground\n1 Don't Move\n1 Command Beacon\n1 Sol Ring\n1 The Skullspore Nexus\n1 Titanoth Rex\n1 Lightning Greaves\n1 Bonehoard Dracosaur\n1 Helm of the Host\n1 Pantlaza, Sun-Favored\n1 Polyraptor\n1 Jetmir's Garden\n1 Flawless Maneuver\n1 Windswept Heath\n1 Reflecting Pool\n1 Sacred Foundry\n1 Etali, Primal Conqueror\n1 Worldly Tutor\n1 Arid Mesa\n1 Savage Order\n1 Ghalta, Stampede Tyrant\n1 Enlightened Tutor\n1 Roaming Throne\n1 Cavern of Souls\n1 Arcane Signet\n\n1 Gishath, Sun's Avatar\n" },
    { key: 'samut', name: "Samut, Hazoret's Champion", colors: ["R"], style: 'ramp', desc: "Mono-red ramp into bombs: about 29 mana rocks, rituals and mana creatures (plus 29 lands) get dragons, Titans and Embercleave out early, with card draw to find them. Samut gives every creature haste, so the big things attack the turn they land. About $284 at the cheapest printings (Scryfall prices, 2026-10-15)", checked: '2026-10-15', text: "24 Mountain\n1 Castle Embereth\n1 Sokenzan, Crucible of Defiance\n1 Myriad Landscape\n1 Treasure Vault\n1 Kher Keep\n1 Sol Ring\n1 Arcane Signet\n1 Mind Stone\n1 Fellwar Stone\n1 Thought Vessel\n1 Commander's Sphere\n1 Everflowing Chalice\n1 Worn Powerstone\n1 Fire Diamond\n1 Prismatic Lens\n1 Gilded Lotus\n1 Thran Dynamo\n1 Basalt Monolith\n1 Hedron Archive\n1 Dragon's Hoard\n1 Burnished Hart\n1 Solemn Simulacrum\n1 Palladium Myr\n1 Ornithopter of Paradise\n1 Iron Myr\n1 Mana Geyser\n1 Jeska's Will\n1 Seething Song\n1 Rite of Flame\n1 Big Score\n1 Seize the Spoils\n1 Unexpected Windfall\n1 Wheel of Fortune\n1 Tormenting Voice\n1 Thrill of Possibility\n1 Faithless Looting\n1 Light Up the Stage\n1 Skullclamp\n1 Outpost Siege\n1 Terror of the Peaks\n1 Goldspan Dragon\n1 Bonehoard Dracosaur\n1 Glorybringer\n1 Inferno Titan\n1 Etali, Primal Storm\n1 Lathliss, Dragon Queen\n1 Scourge of the Throne\n1 Hellkite Tyrant\n1 Utvara Hellkite\n1 Drakuseth, Maw of Flames\n1 Angrath's Marauders\n1 Skyline Despot\n1 Hellkite Charger\n1 Myr Battlesphere\n1 Combustible Gearhulk\n1 Steel Hellkite\n1 Siege-Gang Commander\n1 Thundermane Dragon\n1 Hellrider\n1 Torbran, Thane of Red Fell\n1 Krenko, Mob Boss\n1 Embercleave\n1 Fiery Emancipation\n1 Fireball\n1 Lightning Bolt\n1 Abrade\n1 Mizzium Mortars\n1 Mana Vault\n1 Ruby Medallion\n1 Pyretic Ritual\n1 Simian Spirit Guide\n1 Wayfarer's Bauble\n1 Springleaf Drum\n1 Shimmer Myr\n1 Pristine Talisman\n\n1 Samut, Hazoret's Champion" },
    { key: 'giada', name: "Giada, Font of Hope (Calling All Angels)", colors: ["W"], desc: "Mono-white Angels and lifegain: Angels that gain you life as they enter, with a 2-mana flying commander (Commander precon, FDC)", checked: '2026-10-15', text: "1 Always Watching\n1 Angel of the Ruins\n1 Angelic Destiny\n1 Angelic Field Marshal\n1 Angelic Sleuth\n1 Archangel of Tithes\n1 Austere Command\n1 Bishop of Wings\n1 Cleansing Nova\n1 Court of Grace\n1 Day of Judgment\n1 Emeria Shepherd\n1 Exemplar of Light\n1 Fateful Absence\n1 Firemane Commando\n1 Grasp of Fate\n1 Herald of Eternal Dawn\n1 Herald of War\n1 Linvala, the Preserver\n1 Lyra Dawnbringer\n1 Merchant of Truth\n1 Metropolis Reformer\n1 Norn's Choirmaster\n1 Reya Dawnbringer\n1 Righteous Valkyrie\n1 Search the Premises\n1 Sephara, Sky's Blade\n1 Seraph of the Sword\n1 Serra Avenger\n1 Speaker of the Heavens\n1 Sunblast Angel\n1 Wojek Investigator\n1 Endless Atlas\n1 Metallic Mimic\n1 Tome of Legends\n1 Vanquisher's Banner\n1 Bonders' Enclave\n1 War Room\n1 Angel of Finality\n1 Angel of Vitality\n1 Cut a Deal\n1 Dazzling Angel\n1 Defy Death\n1 Destroy Evil\n1 Exorcise\n1 Inspiring Overseer\n1 Invoke the Divine\n1 Secret Rendezvous\n1 Segovian Angel\n1 Starnheim Aspirant\n1 Swords to Plowshares\n1 Thraben Watcher\n1 Valorous Stance\n1 Vanguard Seraph\n1 Youthful Valkyrie\n1 Arcane Signet\n1 Commander's Sphere\n1 Heraldic Banner\n1 Marble Diamond\n1 Mind Stone\n1 Patchwork Banner\n1 Sol Ring\n1 Swiftfoot Boots\n1 Radiant Fountain\n1 Secluded Steppe\n1 Seraph Sanctuary\n1 Temple of the False God\n16 Plains\n16 Plains\n\n1 Giada, Font of Hope" },
    { key: 'sai', name: "Sai, Master Thopterist (Keen Engineering)", colors: ["U"], desc: "Mono-blue artifacts and Thopters: card draw, copies and artifact tricks around Sai (Commander precon, FDC)", checked: '2026-10-15', text: "1 All Is Dust\n1 Broodstar\n1 Kappa Cannoneer\n1 Master of Etherium\n1 Master Transmuter\n1 Misleading Signpost\n1 Pull from Tomorrow\n1 Research Thief\n1 Shimmer Dragon\n1 Thopter Fabricator\n1 Thopter Spy Network\n1 Thought Monitor\n1 Vedalken Archmage\n1 Adaptive Omnitool\n1 Cultivator's Caravan\n1 Darksteel Juggernaut\n1 Duplicant\n1 Forsaken Monument\n1 Graaz, Unstoppable Juggernaut\n1 Mazemind Tome\n1 Mind's Eye\n1 Myr Battlesphere\n1 Nettlecyst\n1 Nevinyrral's Disk\n1 Psychosis Crawler\n1 Scrawling Crawler\n1 Skysovereign, Consul Flagship\n1 Steel Hellkite\n1 Steel Overseer\n1 War Room\n1 Aetherize\n1 Counterspell\n1 Etherium Sculptor\n1 Fall from Favor\n1 Launch Mishap\n1 Memory Guardian\n1 Negate\n1 Padeem, Consul of Innovation\n1 Propaganda\n1 Tamiyo's Logbook\n1 Thirst for Knowledge\n1 Thoughtcast\n1 Whirler Rogue\n1 Aether Spellbomb\n1 Arcane Signet\n1 Chief of the Foundry\n1 Foundry Inspector\n1 Hedron Archive\n1 Ichor Wellspring\n1 Meteor Golem\n1 Mind Stone\n1 Myr Retriever\n1 Ornithopter of Paradise\n1 Palladium Myr\n1 Shimmer Myr\n1 Silver Myr\n1 Sol Ring\n1 Soul-Guide Lantern\n1 Spire Golem\n1 Thought Vessel\n1 Buried Ruin\n1 Darksteel Citadel\n1 Foundry of the Consuls\n1 Lonely Sandbar\n1 Remote Isle\n17 Island\n17 Island\n\n1 Sai, Master Thopterist" },
    { key: 'lathliss', name: "Lathliss, Dragon Queen (Reign of Dragons)", colors: ["R"], desc: "Mono-red Dragons: mana, burn and big fliers around Lathliss, who makes more Dragons (Commander precon, FDC)", checked: '2026-10-15', text: "1 Atsushi, the Blazing Sky\n1 Blasphemous Act\n1 Chain Reaction\n1 Chandra's Ignition\n1 Chaos Warp\n1 Count on Luck\n1 Crucible of Fire\n1 Cursed Mirror\n1 Dragon Tempest\n1 Dragonhawk, Fate's Tempest\n1 Dragonmaster Outcast\n1 Drakuseth, Maw of Flames\n1 The Elder Dragon War\n1 Goddric, Cloaked Reveler\n1 Goldlust Triad\n1 Hellkite Charger\n1 Hit the Mother Lode\n1 Leyline Tyrant\n1 Magmaquake\n1 Minion of the Mighty\n1 Nogi, Draco-Zealot\n1 Orb of Dragonkind\n1 Outpost Siege\n1 Parapet Thrasher\n1 Sarkhan, Dragon Ascendant\n1 Scourge of the Throne\n1 Scourge of Valkas\n1 Shivan Devastator\n1 Spit Flame\n1 Taurean Mauler\n1 Terror of Mount Velus\n1 Thunderbreak Regent\n1 Thundermane Dragon\n1 Tyrant's Familiar\n1 Utvara Hellkite\n1 Warstorm Surge\n1 Basilisk Collar\n1 Dragon's Hoard\n1 Bonders' Enclave\n1 Haven of the Spirit Dragon\n1 Spinerock Knoll\n1 War Room\n1 Abrade\n1 Anger\n1 Bitter Reunion\n1 Breaching Dragonstorm\n1 Breath Weapon\n1 Carnelian Orb of Dragonkind\n1 Dragonlord's Servant\n1 Dragonspeaker Shaman\n1 Firespitter Whelp\n1 Lightning Bolt\n1 Mana Geyser\n1 Rapacious Dragon\n1 Skyline Despot\n1 Thrill of Possibility\n1 Unexpected Windfall\n1 Arcane Signet\n1 Commander's Sphere\n1 Dragonstorm Globe\n1 Fire Diamond\n1 Hazoret's Monument\n1 Herald's Horn\n1 Sol Ring\n1 Swiftfoot Boots\n1 Forgotten Cave\n1 Temple of the False God\n16 Mountain\n16 Mountain\n\n1 Lathliss, Dragon Queen" },
    { key: 'ghalta', name: "Ghalta, Primal Hunger (Tramplesaurus Rex)", colors: ["G"], desc: "Mono-green stompy: cost reducers and huge trampling creatures, with Ghalta to cast for almost nothing (Commander precon, FDC)", checked: '2026-10-15', text: "1 Arachnogenesis\n1 Arasta of the Endless Web\n1 Beast Whisperer\n1 Birds of Paradise\n1 Carnage Tyrant\n1 Curious Altisaur\n1 Dungrove Elder\n1 Elder Gargaroth\n1 Ezuri's Predation\n1 Gigantosaurus\n1 Hulking Raptor\n1 Loot, Exuberant Explorer\n1 Managorger Hydra\n1 Overwhelming Stampede\n1 Pugnacious Hammerskull\n1 Regal Imperiosaur\n1 Rhonas the Indomitable\n1 Ripjaw Raptor\n1 Rishkar's Expertise\n1 Scavenging Ooze\n1 Scrapshooter\n1 Shamanic Revelation\n1 Steel Leaf Champion\n1 Surrak and Goreclaw\n1 Surrak, the Hunt Caller\n1 Tangleweave Armor\n1 Thickest in the Thicket\n1 Unnatural Growth\n1 Verdant Sun's Avatar\n1 Whiptongue Hydra\n1 Yeva, Nature's Herald\n1 Bonders' Enclave\n1 Mosswort Bridge\n1 Scavenger Grounds\n1 War Room\n1 Witch's Clinic\n1 Beast Within\n1 Bite Down\n1 Challenger Troll\n1 Clifftop Lookout\n1 Collective Resistance\n1 Colossal Majesty\n1 Elemental Bond\n1 Elvish Mystic\n1 Fyndhorn Elves\n1 Garruk's Packleader\n1 Garruk's Uprising\n1 Goreclaw, Terror of Qal Sisma\n1 Harmonize\n1 Ilysian Caryatid\n1 Kenrith's Transformation\n1 Llanowar Elves\n1 Llanowar Tribe\n1 Monstrous Onslaught\n1 Paradise Druid\n1 Ram Through\n1 Rishkar, Peema Renegade\n1 Tamiyo's Safekeeping\n1 Terrian, World Tyrant\n1 Thrashing Brontodon\n1 Whisperer of the Wilds\n1 Commander's Sphere\n1 Rhonas's Monument\n1 Sol Ring\n1 Swiftfoot Boots\n1 Rogue's Passage\n1 Tranquil Thicket\n16 Forest\n16 Forest\n\n1 Ghalta, Primal Hunger" },
    { key: 'gisa', name: "Ghoulcaller Gisa (Wretched Ranks)", colors: ["B"], desc: "Mono-black Zombies and sacrifice: Gisa raises the dead and the deck feeds on its own graveyard (Commander precon, FDC)", checked: '2026-10-15', text: "1 Army of the Damned\n1 Ayara, First of Locthwain\n1 Bad Moon\n1 Cemetery Reaper\n1 Champion of the Perished\n1 Cryptbreaker\n1 Death Baron\n1 Diregraf Colossus\n1 Endless Ranks of the Dead\n1 God-Eternal Bontu\n1 Grave Titan\n1 Graveborn Muse\n1 Gravecrawler\n1 Headless Rider\n1 Josu Vess, Lich Knight\n1 Kalitas, Traitor of Ghet\n1 Liliana's Mastery\n1 Liliana's Reaver\n1 Lord of the Undead\n1 Midnight Reaper\n1 Mutilate\n1 Necrotic Hex\n1 Open the Graves\n1 Oversold Cemetery\n1 Phyrexian Arena\n1 Razorlash Transmogrant\n1 Zul Ashur, Lich Lord\n1 Castle Locthwain\n1 Geier Reach Sanitarium\n1 Ambition's Cost\n1 Carrion Feeder\n1 Cemetery Recruitment\n1 Consumed by Greed\n1 Consuming Corruption\n1 Eternal Taskmaster\n1 Fleshbag Marauder\n1 Go for the Throat\n1 Gray Merchant of Asphodel\n1 Lord of the Accursed\n1 Marchesa's Decree\n1 Mire Triton\n1 Moan of the Unhallowed\n1 Night's Whisper\n1 Noxious Ghoul\n1 Sign in Blood\n1 Soulless One\n1 Syphon Flesh\n1 Tendrils of Corruption\n1 Undead Augur\n1 Undead Butler\n1 Undead Warchief\n1 Vengeful Dead\n1 Wight of Precinct Six\n1 Withering Torment\n1 Arcane Signet\n1 Bontu's Monument\n1 Charcoal Diamond\n1 Commander's Sphere\n1 Infernal Idol\n1 Mind Stone\n1 Patchwork Banner\n1 Sol Ring\n1 Barren Moor\n1 Bojuka Bog\n1 Memorial to Folly\n1 Witch's Cottage\n17 Swamp\n16 Swamp\n\n1 Ghoulcaller Gisa" },
    { key: 'jace-multiverse', name: "Jace, Multiverse Architect (Multiverse Reforged)", colors: ["W", "U", "B", "R"], desc: "Four-color Jace spells and tricks: planeswalker tokens, bounce, counters and big mana (Commander precon, FRC)", checked: '2026-10-15', text: "1 Nissa, Leyline Tamer\n1 Omnath, Locus of the Void\n1 Dack Fayden, Helping Hand\n1 Ob Nixilis, the Ascended\n1 Teferi's Reproach\n1 Avacyn, Angel of Horror\n1 Jhoira, Weatherlight Corsair\n1 Venser, Fervent Forger\n1 Niv-Mizzet, Ghost Counsel\n1 Tamiyo, Upriser Crowned\n1 The Ur-Sphinx\n1 Darksteel Angel\n1 Ginger, Queen of Sweets\n1 Memnarch, the Warden\n1 Turbulent Crater\n1 Turbulent Shore\n1 Turbulent Wetlands\n1 Akroma, Angel of Fury\n1 Reflecting Pool\n1 Elspeth, Sun's Champion\n1 Flawless Maneuver\n1 Grand Crescendo\n1 Martial Coup\n1 Overlord of the Mistmoors\n1 Secure the Wastes\n1 Serra's Emissary\n1 Skrelv's Hive\n1 Staff of the Storyteller\n1 Sunfall\n1 White Sun's Twilight\n1 Mass Polymorph\n1 Occult Epiphany\n1 Shark Typhoon\n1 Synthetic Destiny\n1 Archfiend of Despair\n1 Archon of Cruelty\n1 Dreadhorde Invasion\n1 Cursed Mirror\n1 Whirlwind of Thought\n1 Windcrag Siege\n1 Chromatic Lantern\n1 Currency Converter\n1 Proteus Staff\n1 Battlefield Forge\n1 Caves of Koilos\n1 Clifftop Retreat\n1 Drowned Catacomb\n1 Exotic Orchard\n1 Fabled Passage\n1 Fetid Heath\n1 Glacial Fortress\n1 Isolated Chapel\n1 Kher Keep\n1 Mystic Gate\n1 Prairie Stream\n1 Radiant Summit\n1 Restless Anchorage\n1 Restless Spire\n1 Shivan Reef\n1 Sulfur Falls\n1 Sulfurous Springs\n1 Sunken Ruins\n1 Underground River\n1 Plan for All Outcomes\n1 Fatehold Charm\n1 Arcane Signet\n1 Sol Ring\n1 Command Tower\n1 Lingering Souls\n1 Path to Exile\n1 Stroke of Midnight\n1 Swords to Plowshares\n1 Brainstorm\n1 Brainsurge\n1 Fact or Fiction\n1 Despark\n1 Azorius Signet\n1 Dimir Signet\n1 Fellwar Stone\n1 Izzet Signet\n1 Rakdos Signet\n1 Talisman of Creativity\n1 Talisman of Dominance\n1 Talisman of Indulgence\n1 Talisman of Progress\n1 Contaminated Landscape\n1 Path of Ancestry\n1 Perilous Landscape\n2 Plains\n2 Plains\n2 Island\n1 Island\n1 Swamp\n1 Swamp\n1 Mountain\n1 Mountain\n\n1 Jace, Multiverse Architect" },
    { key: 'captain-america', name: "Captain America, Team Leader (Avengers Assemble)", colors: ["W", "U", "R"], desc: "Jeskai Heroes: Captain America grows the team and Hero payoffs, equipment and tricks (Commander precon, MSC)", checked: '2026-10-15', text: "1 Avenge\n1 Falcon and Redwing\n1 Hercules, Olympian Hero\n1 Heroic Return\n1 Heroic Sacrifice\n1 Methods of the Mighty\n1 Winter Soldier, Reborn Avenger\n1 Iron Man, Armored Avenger\n1 Jarvis, Earth's Mightiest Butler\n1 Professor Hulk\n1 The Wasp, Winsome Avenger\n1 West Coast Expansion\n1 Firebird, Blazing Ranger\n1 Photon, Mighty Marvel\n1 She-Hulk, Wallbreaker\n1 War Machine, Avenging Arsenal\n1 Ant-Man, Elusive Avenger\n1 Black Widow, Agile Avenger\n1 Captain Marvel, Apex Avenger\n1 Director Nick Fury\n1 Hawkeye, Avenging Archer\n1 Love on the Battlefield\n1 Quicksilver, Speedster\n1 Scarlet Witch, Chaotic Avenger\n1 Shang-Chi and the Ten Rings\n1 Avengers Quinjet\n1 Hulkbuster Armor\n1 Jocasta, Automaton Avenger\n1 Vision, Synthezoid Avenger\n1 Austere Command\n1 Bastion Protector\n1 Dismantling Wave\n1 Folk Hero\n1 Gift of Immortality\n1 Kindred Discovery\n1 Door of Destinies\n1 Metallic Mimic\n1 Tome of Legends\n1 Clifftop Retreat\n1 Coastal Peak\n1 Exotic Orchard\n1 Frostboil Snarl\n1 Furycalm Snarl\n1 Glacial Fortress\n1 Glittering Massif\n1 Irrigated Farmland\n1 Plaza of Heroes\n1 Port Town\n1 Prairie Stream\n1 Radiant Summit\n1 Scavenger Grounds\n1 Scorched Geyser\n1 Spectator Seating\n1 Sulfur Falls\n1 Raise the Palisade\n1 Thor, Asgard's Avenger\n1 Captain Mar-Vell, Space-Born\n1 Patriot, Shield Wielder\n1 Speed, Young Avenger\n1 Captain America, Living Legend\n1 Avengers Tower\n1 Destroy Evil\n1 Make Your Move\n1 Swords to Plowshares\n1 Arcane Denial\n1 Reconnaissance Mission\n1 Rip Apart\n1 Arcane Signet\n1 Hero's Blade\n1 Relic of Legends\n1 Sol Ring\n1 Talisman of Conviction\n1 Talisman of Creativity\n1 Talisman of Progress\n1 Thought Vessel\n1 Command Tower\n1 Mystic Monastery\n1 Path of Ancestry\n1 Secluded Courtyard\n1 Unclaimed Territory\n1 Fellwar Stone\n1 Herald's Horn\n1 Rescue, Pepper Potts\n3 Plains\n3 Plains\n3 Island\n2 Island\n3 Mountain\n2 Mountain\n\n1 Captain America, Team Leader" },
    { key: 'doctor-doom', name: "Doctor Doom, King of Latveria (Doom Prevails)", colors: ["U", "B", "R"], desc: "Grixis Villains: connive, discard, goad and steal with Doctor Doom (Commander precon, MSC)", checked: '2026-10-15', text: "1 Molecule Man\n1 Extract Power\n1 Glorious Purpose\n1 Helmut Zemo, Mastermind\n1 Kang Dynasty\n1 Age of Ultron\n1 Damocles Base, Sword of Kang\n1 Endless Ranks of HYDRA\n1 The Frightful Four\n1 Iron Monger, Sadistic Tycoon\n1 Klaw, Master of Sound\n1 Abomination, World Ravager\n1 Batroc the Leaper\n1 Killmonger, Ruthless Usurper\n1 Lady Loki, Agent of Chaos\n1 Living Laser\n1 Loki's Scepter\n1 Puppet Master, String Puller\n1 Stilt-Man, Towering Terror\n1 Titania, Proud Pummeler\n1 Archnemesis\n1 Kang Prime\n1 Loki, the Deceiver\n1 Red Ghost, Intangible Genius\n1 The Squadron Sinister\n1 Typhoid Mary, Fractured\n1 Ultron, Unlimited\n1 Doom's Time Platform\n1 Tri-Sentinel, Act of Vengeance\n1 Black Market Connections\n1 Kindred Dominance\n1 Lethal Scheme\n1 Toxic Deluge\n1 Blasphemous Act\n1 Chaos Warp\n1 Bedevil\n1 Currency Converter\n1 Progenitor's Icon\n1 Skullclamp\n1 Canyon Slough\n1 Choked Estuary\n1 Coastal Peak\n1 Dragonskull Summit\n1 Drowned Catacomb\n1 Exotic Orchard\n1 Fetid Pools\n1 Foreboding Ruins\n1 Frostboil Snarl\n1 Luxury Suite\n1 Scavenger Grounds\n1 Scorched Geyser\n1 Smoldering Marsh\n1 Sulfur Falls\n1 Sunken Hollow\n1 Spark Double\n1 Titan of Littjara\n1 Baron Strucker, HYDRA Overlord\n1 Moonstone, Harsh Mistress\n1 Kang, Temporal Tyrant\n1 Madame Hydra\n1 Villainous Hideout\n1 Containment Construct\n1 Chameleon, Master of Disguise\n1 Propaganda\n1 Night's Whisper\n1 Syphon Mind\n1 Tombstone, Career Criminal\n1 Withering Torment\n1 Superior Foes of Spider-Man\n1 Vandalblast\n1 Prowler, Clawed Thief\n1 Terminate\n1 Arcane Signet\n1 Patchwork Banner\n1 Sol Ring\n1 Swiftfoot Boots\n1 Talisman of Dominance\n1 Talisman of Indulgence\n1 Command Tower\n1 Crumbling Necropolis\n1 Path of Ancestry\n1 Secluded Courtyard\n1 Terramorphic Expanse\n1 Unclaimed Territory\n2 Island\n2 Island\n3 Swamp\n3 Swamp\n3 Mountain\n2 Mountain\n\n1 Doctor Doom, King of Latveria" },
    { key: 'invisible-woman', name: "Invisible Woman (The Fantastic Four)", colors: ["W", "U", "R", "G"], desc: "Four-color Fantastic Four: tokens, copies and big spells powered by the {R}{G}{W}{U} abilities (Commander precon, MSC)", checked: '2026-10-15', text: "1 Mister Fantastic\n1 Human Torch\n1 The Thing\n1 Galactus, Devourer of Worlds\n1 Silver Surfer, Galactus's Herald\n1 Invisible Force Field\n1 Ultimate Nullification\n1 Council of Reeds\n1 Fantastic Elasticity\n1 Lockjaw, Slobbering Teleporter\n1 Valeria Richards, Precocious\n1 Alicia Masters, Skilled Sculptor\n1 Flame On!\n1 Franklin Richards, Ascendant\n1 Nova Flame\n1 It's Clobberin' Time!\n1 Medusa, Inhuman Queen\n1 Black Bolt, Inhuman King\n1 Cosmic Crucible\n1 Crystal, Inhuman Princess\n1 Dragon Man, Reformed Robot\n1 First Family\n1 Namor, Atlantean King\n1 Power Pack\n1 Willie Lumpkin, Postman\n1 The Fantasticar\n1 H.E.R.B.I.E., Lovable Robot\n1 Negative Zone Portal\n1 Unstable Molecule Suit\n1 Cleansing Nova\n1 Clever Concealment\n1 Collective Effort\n1 Monologue Tax\n1 Promise of Loyalty\n1 Tragic Arrogance\n1 Quantum Misalignment\n1 Recurring Insight\n1 Into the Time Vortex\n1 Seize the Day\n1 Path of Discovery\n1 Galvanic Iteration\n1 Taunt from the Rampart\n1 Whirlwind of Thought\n1 Chromatic Lantern\n1 Mirage Mirror\n1 Canopy Vista\n1 Cinder Glade\n1 Clifftop Retreat\n1 Exotic Orchard\n1 Fabled Passage\n1 Glacial Fortress\n1 Hinterland Harbor\n1 Prairie Stream\n1 Radiant Summit\n1 Rejuvenating Springs\n1 Rootbound Crag\n1 Scorched Geyser\n1 Sodden Verdure\n1 Sulfur Falls\n1 Sunpetal Grove\n1 Terramorphic Expanse\n1 Mind's Dilation\n1 Annie Joins Up\n1 Genesis Ultimatum\n1 Mister Fantastic, Reed Richards\n1 Baxter Building\n1 Bovine Intervention\n1 Cut a Deal\n1 Path to Exile\n1 Deep Analysis\n1 Cultivate\n1 Farseek\n1 Terramorph\n1 Three Visits\n1 Expressive Iteration\n1 Hull Breach\n1 Arcane Signet\n1 Lightning Greaves\n1 Sol Ring\n1 Command Tower\n1 Evolving Wilds\n1 Path of Ancestry\n3 Plains\n2 Plains\n2 Island\n2 Island\n2 Mountain\n1 Mountain\n3 Forest\n2 Forest\n\n1 Invisible Woman" },
    { key: 'tchalla', name: "T'Challa, the Black Panther (Wakanda Forever)", colors: ["W", "G"], desc: "Selesnya Vibranium and the monarch: artifacts, counters and royal protection around T'Challa (Commander precon, MSC)", checked: '2026-10-15', text: "1 Dora Milaje Elite\n1 Everett K. Ross, Hapless Attach\u00e9\n1 Hatut Zeraze Strike Force\n1 King Solomon's Frogs\n1 Midnight Angel Armor\n1 Queen Mother Ramonda\n1 Royal Talon Fighter Jet\n1 The Spear of Bashenga\n1 Ancestral Communion\n1 Fight for the Throne\n1 M'Baku, Jabari Chieftain\n1 Nakia, Wakandan Operative\n1 W'Kabi, Shield of the Nation\n1 Wakanda Forever!\n1 Zuri, Warrior of Wakanda\n1 Bast, Panther Goddess\n1 Okoye, Mighty and Adored\n1 Shuri, the Black Panther\n1 Storm, Queen of Wakanda\n1 T'Chaka, Venerable King\n1 Heart-Shaped Herb\n1 Kimoyo Beads\n1 N'Yami-Class Mother Ship\n1 Panther Habit\n1 Panther Robot\n1 Shuri's Fabricator\n1 Vibranium Mining Mech\n1 Vibranium Strike Gauntlets\n1 The Great Mound\n1 Divine Visitation\n1 Loyal Retainers\n1 Martial Coup\n1 Vanquish the Horde\n1 Birds of Paradise\n1 Conduit of Worlds\n1 Greater Good\n1 Nature's Lore\n1 Overwhelming Stampede\n1 Coveted Jewel\n1 Gilded Lotus\n1 Helm of the Host\n1 Metalwork Colossus\n1 Solemn Simulacrum\n1 Trading Post\n1 Bountiful Promenade\n1 Canopy Vista\n1 Fortified Village\n1 Razorverge Thicket\n1 Scattered Groves\n1 Scavenger Grounds\n1 Sungrass Prairie\n1 Sunpetal Grove\n1 Throne of the High City\n1 Scourglass\n1 Fleecemane Lion\n1 Hammer of Nazahn\n1 Mind's Eye\n1 Sword of the Animist\n1 Thran Dynamo\n1 Dispatch\n1 Generous Gift\n1 Ingenious Smith\n1 Palace Jailer\n1 Valorous Stance\n1 Beast Within\n1 Harmonize\n1 Loyal Guardian\n1 Arcane Signet\n1 Meteor Golem\n1 Sol Ring\n1 Whispersilk Cloak\n1 Command Tower\n1 Evolving Wilds\n1 Path of Ancestry\n1 Terramorphic Expanse\n6 Plains\n6 Plains\n6 Forest\n6 Forest\n\n1 T'Challa, the Black Panther" },
    { key: 'quintorius', name: "Quintorius, History Chaser (Lorehold Spirit)", colors: ["W", "R"], desc: "Boros graveyard Spirits: cards leaving your graveyard make Spirit tokens and prepare your creatures (Commander precon, SOC)", checked: '2026-10-15', text: "1 Excava, the Risen Past\n1 Lorehold Archivist // Restore Relic\n1 Augusta, Order Returned\n1 Ceaseless Conflict\n1 Vanguard of the Restless\n1 Advanced Reconstruction\n1 Fateful Tempest\n1 Naktamun Lorespinner // Wheel of Fortune\n1 Relic Retriever\n1 Spirit of Resilience\n1 Turbulent Steppe\n1 Moonshaker Cavalry\n1 Staff of the Storyteller\n1 Wave of Reckoning\n1 Fabled Passage\n1 Angel of Indemnity\n1 Ao, the Dawn Sky\n1 Archaeomancer's Map\n1 Claim Jumper\n1 Drumbellower\n1 Guardian of Faith\n1 Guardian Scalelord\n1 Karmic Guide\n1 Monologue Tax\n1 Remorseful Cleric\n1 Selfless Spirit\n1 Serra Paragon\n1 Sevinne's Reclamation\n1 Skyclave Apparition\n1 Sun Titan\n1 Tocasia's Welcome\n1 Tragic Arrogance\n1 White Orchid Phantom\n1 Atsushi, the Blazing Sky\n1 Conspiracy Theorist\n1 Laelia, the Blade Reforged\n1 Balefire Liege\n1 Hofri Ghostforge\n1 Quintorius, Loremaster\n1 Venerable Warsinger\n1 Bitterthorn, Nissa's Animus\n1 Currency Converter\n1 Battlefield Forge\n1 Clifftop Retreat\n1 Emeria, the Sky Ruin\n1 Exotic Orchard\n1 Furycalm Snarl\n1 Glittering Massif\n1 Lotus Field\n1 Radiant Summit\n1 Rugged Prairie\n1 Sunscorched Divide\n1 Temple of Triumph\n1 Arcane Signet\n1 Sol Ring\n1 Command Tower\n1 Primary Research\n1 Seize the Spoils\n1 Kirol, History Buff // Pack a Punch\n1 Lorehold Charm\n1 Fields of Strife\n1 Terramorphic Expanse\n1 Kami of Ancient Law\n1 Path to Exile\n1 Secret Rendezvous\n1 Swords to Plowshares\n1 Teshar, Ancestor's Apostle\n1 Anger\n1 Faithless Looting\n1 Squee, Goblin Nabob\n1 Quintorius, Field Historian\n1 Rip Apart\n1 Containment Construct\n1 Fellwar Stone\n1 Millikin\n1 Mind Stone\n1 Patchwork Banner\n1 Perpetual Timepiece\n1 Lorehold Campus\n1 Mistveil Plains\n1 Sacred Peaks\n1 Study Hall\n6 Plains\n5 Plains\n3 Mountain\n3 Mountain\n\n1 Quintorius, History Chaser" },
    { key: 'rootha', name: "Rootha, Mastering the Moment (Prismari Artistry)", colors: ["U", "R"], desc: "Izzet spells: casting instants and sorceries makes Elemental tokens, copies and big dragons (Commander precon, SOC)", checked: '2026-10-15', text: "1 Muddle, the Ever-Changing\n1 Inspired Skypainter // Maestro's Gift\n1 Abstract Performance\n1 Dirgur Focusmage // Braingeyser\n1 Leitmotif Composer\n1 Furygale Flocking\n1 Prismari Pianist\n1 Renegade Bull\n1 Coastal Peak\n1 Scorched Geyser\n1 Turbulent Springs\n1 Faerie Mastermind\n1 Chain Reaction\n1 Determined Iteration\n1 Harmonic Prodigy\n1 Fabled Passage\n1 Archmage Emeritus\n1 Brazen Borrower // Petty Theft\n1 Curiosity Crafter\n1 Dig Through Time\n1 Replication Technique\n1 Rite of Replication\n1 Thunderclap Drake\n1 Blasphemous Act\n1 Chaos Warp\n1 Creative Technique\n1 Cursed Mirror\n1 Dance with Calamity\n1 Goldspan Dragon\n1 Manaform Hellkite\n1 Mirrorwing Dragon\n1 Plargg and Nassari\n1 Redoubled Stormsinger\n1 Rionya, Fire Dancer\n1 Rousing Refrain\n1 Surge to Victory\n1 Twinflame\n1 Volcanic Salvo\n1 Brudiclad, Telchor Engineer\n1 Galazeth Prismari\n1 Magma Opus\n1 Prismari Command\n1 Veyran, Voice of Duality\n1 Solemn Simulacrum\n1 Cascade Bluffs\n1 Exotic Orchard\n1 Ferrous Lake\n1 Frostboil Snarl\n1 Hall of Oracles\n1 Restless Spire\n1 Shivan Reef\n1 Sulfur Falls\n1 Temple of Epiphany\n1 Arcane Signet\n1 Sol Ring\n1 Command Tower\n1 Prismari Charm\n1 Spectacle Summit\n1 Terramorphic Expanse\n1 Aether Gale\n1 Arcane Denial\n1 Deep Analysis\n1 Reality Shift\n1 Resculpt\n1 Treasure Cruise\n1 Abrade\n1 Big Score\n1 Mana Geyser\n1 Storm-Kiln Artist\n1 Throes of Chaos\n1 Volcanic Torrent\n1 Expressive Iteration\n1 Rootha, Mercurial Artist\n1 Stormcatch Mentor\n1 Fellwar Stone\n1 Lightning Greaves\n1 Talisman of Creativity\n1 Molten Tributary\n1 Mystic Sanctuary\n1 Path of Ancestry\n1 Prismari Campus\n1 Reliquary Tower\n1 Study Hall\n1 Temple of the False God\n4 Island\n4 Island\n4 Mountain\n3 Mountain\n\n1 Rootha, Mastering the Moment" },
    { key: 'zimone', name: "Zimone, Infinite Analyst (Quandrix Unlimited)", colors: ["U", "G"], desc: "Simic counters and X spells: Fractals, doubling and hydras with Zimone (Commander precon, SOC)", checked: '2026-10-15', text: "1 Primo, the Unbounded\n1 Owlin Spiralmancer\n1 Expansion Algorithm\n1 Nexus Mentality\n1 Kinetic Ooze\n1 Lattice Library\n1 Nev, the Practical Dean\n1 Yavimaya Bloomsage // Channel\n1 Striding Shotcaller // Run the Play\n1 Brass Infiniscope\n1 Turbulent Wilderness\n1 Commander's Insight\n1 Ingenious Prodigy\n1 Pull from Tomorrow\n1 Benevolent Hydra\n1 Unbound Flourishing\n1 Fabled Passage\n1 Curse of the Swine\n1 Deekah, Fractal Theorist\n1 Entrancing Melody\n1 Perplexing Test\n1 Stroke of Genius\n1 Zimone's Hypothesis\n1 Animist's Awakening\n1 Forgotten Ancient\n1 Fractal Harness\n1 Goldvein Hydra\n1 Guardian Augmenter\n1 Hardened Scales\n1 Lifeblood Hydra\n1 Mana Bloom\n1 Open the Way\n1 Ozolith, the Shattered Spire\n1 Primal Might\n1 Primordial Hydra\n1 Silkguard\n1 Steelbane Hydra\n1 Altered Ego\n1 Biomass Mutation\n1 Elusive Otter // Grove's Bounty\n1 The Goose Mother\n1 Hydroid Krasis\n1 Oversimplify\n1 Quandrix Command\n1 Tanazir Quandrix\n1 Zimone, All-Questioning\n1 Astral Cornucopia\n1 Elementalist's Palette\n1 Hangarback Walker\n1 Stonecoil Serpent\n1 Alchemist's Refuge\n1 Exotic Orchard\n1 Flooded Grove\n1 Hinterland Harbor\n1 Oran-Rief, the Vastwood\n1 Overflowing Basin\n1 Rain-Slicked Copse\n1 Sodden Verdure\n1 Temple of Mystery\n1 Vineglimmer Snarl\n1 Yavimaya Coast\n1 Arcane Signet\n1 Sol Ring\n1 Command Tower\n1 Quandrix Charm\n1 Paradox Gardens\n1 Terramorphic Expanse\n1 Rapid Hybridization\n1 Beast Within\n1 Kami of Whispered Hopes\n1 Nature's Lore\n1 Three Visits\n1 Tyvar's Stand\n1 Decisive Denial\n1 Eureka Moment\n1 Quandrix Apprentice\n1 Troyan, Gutsy Explorer\n1 Zimone, Quandrix Prodigy\n1 Opal Palace\n1 Path of Ancestry\n1 Quandrix Campus\n1 Reliquary Tower\n1 Rogue's Passage\n1 Study Hall\n1 Tangled Islet\n1 Temple of the False God\n4 Island\n3 Island\n3 Forest\n3 Forest\n\n1 Zimone, Infinite Analyst" },
    { key: 'killian', name: "Killian, Decisive Mentor (Silverquill Influence)", colors: ["W", "B"], desc: "Orzhov Auras and Inklings: goad and enchantment tricks with Killian (Commander precon, SOC)", checked: '2026-10-15', text: "1 Scriv, the Obligator\n1 Eiganjo Dynastorian // Replenish\n1 Forum Filibuster\n1 Herald of Amity\n1 Changing Loyalty\n1 Coercive Impetus\n1 Intermediate Chirography\n1 Defacing Duskmage // Vandal's Edit\n1 Eclipsed Steppe\n1 Turbulent Moor\n1 Umbral Expanse\n1 Fabled Passage\n1 Eldrazi Conscription\n1 Ajani's Chosen\n1 Angelic Destiny\n1 Archon of Sun's Grace\n1 Armored Skyhunter\n1 Combat Calligrapher\n1 Eidolon of Countless Battles\n1 Firemane Commando\n1 Gift of Immortality\n1 Kor Spiritdancer\n1 Land Tax\n1 Mangara, the Diplomat\n1 Nils, Discipline Enforcer\n1 Pearl-Ear, Imperial Advisor\n1 Promise of Loyalty\n1 Redemption Arc\n1 Shielded by Faith\n1 Songbirds' Blessing\n1 Sram, Senior Edificer\n1 Starfield Mystic\n1 Winds of Rath\n1 Doomwake Giant\n1 Ghoulish Impetus\n1 Keen Duelist\n1 Anguished Unmaking\n1 Breena, the Demagogue\n1 Eriette of the Charmed Apple\n1 Inkshield\n1 Shadrix Silverquill\n1 Tomik, Wielder of Law\n1 Vanishing Verse\n1 Caves of Koilos\n1 Desolate Mire\n1 Exotic Orchard\n1 Fetid Heath\n1 Isolated Chapel\n1 Shineshadow Snarl\n1 Temple of Silence\n1 War Room\n1 Flickering Ward\n1 Fallen Ideal\n1 Screams from Within\n1 Arcane Signet\n1 Sol Ring\n1 Command Tower\n1 Forum of Amity\n1 Terramorphic Expanse\n1 Chains of Custody\n1 Darksteel Mutation\n1 Ghostly Prison\n1 Martial Impetus\n1 Raffine's Guidance\n1 Sage's Reverie\n1 Secret Rendezvous\n1 Sentinel's Eyes\n1 Sheltered by Ghosts\n1 Spirit Mantle\n1 Transcendent Envoy\n1 Animate Dead\n1 Hateful Eidolon\n1 Parasitic Impetus\n1 Fracture\n1 Killian, Ink Duelist\n1 Fellwar Stone\n1 Talisman of Hierarchy\n1 Arcane Lighthouse\n1 Bojuka Bog\n1 Path of Ancestry\n1 Silverquill Campus\n1 Study Hall\n1 Sunlit Marsh\n4 Plains\n4 Plains\n4 Swamp\n4 Swamp\n\n1 Killian, Decisive Mentor" },
    { key: 'dina', name: "Dina, Essence Brewer (Witherbloom Pestilence)", colors: ["B", "G"], desc: "Golgari sacrifice and Pests: gain life, sacrifice creatures and drain with Dina (Commander precon, SOC)", checked: '2026-10-15', text: "1 Gorma, the Gullet\n1 Merchant of Venom\n1 Defiling Daemogoth\n1 Ominous Harvest\n1 Stensian Sanguinist // Exsanguinate\n1 Feral Appetite\n1 Pest Rescuer\n1 Ribtruss Roaster\n1 Eccentric Pestfinder // Turn Stones\n1 Immoral Bargain\n1 Turbulent Fen\n1 Ophiomancer\n1 Toxic Deluge\n1 Tendershoot Dryad\n1 Fabled Passage\n1 Blight Mound\n1 Bloodghast\n1 Final Act\n1 Jadar, Ghoulcaller of Nephalia\n1 Nether Traitor\n1 Priest of Forgotten Gods\n1 Smothering Abomination\n1 Veinwitch Coven\n1 Witch of the Moors\n1 Woe Strider\n1 Yahenni, Undying Partisan\n1 Awakening Zone\n1 Blossoming Bogbeast\n1 Gilded Goose\n1 Mycoloth\n1 Ohran Frostfang\n1 Pest Infestation\n1 Trudge Garden\n1 Assassin's Trophy\n1 Beledros Witherbloom\n1 Casualties of War\n1 Creakwood Liege\n1 Culling Ritual\n1 Gyome, Master Chef\n1 Mazirek, Kraul Death Priest\n1 Wight of the Reliquary\n1 Witherbloom Command\n1 Exotic Orchard\n1 Festering Thicket\n1 Grim Backwoods\n1 High Market\n1 Llanowar Wastes\n1 Necroblossom Snarl\n1 Temple of Malady\n1 Twilight Mire\n1 Vernal Fen\n1 Viridescent Bog\n1 Woodland Cemetery\n1 Arcane Signet\n1 Sol Ring\n1 Command Tower\n1 Teacher's Pest\n1 Witherbloom Charm\n1 Terramorphic Expanse\n1 Titan's Grave\n1 Blood Artist\n1 Infernal Grasp\n1 Morbid Opportunist\n1 Night's Whisper\n1 Pawn of Ulamog\n1 Plumb the Forbidden\n1 Umbral Collar Zealot\n1 Viscera Seer\n1 Zulaport Cutthroat\n1 Cultivate\n1 Elvish Mystic\n1 Sakura-Tribe Elder\n1 Springbloom Druid\n1 Deadly Brew\n1 Dina, Soul Steeper\n1 Moldervine Reclamation\n1 Mortality Spear\n1 Haywire Mite\n1 Bojuka Bog\n1 Haunted Mire\n1 Path of Ancestry\n1 Study Hall\n1 Witherbloom Campus\n4 Swamp\n4 Swamp\n4 Forest\n4 Forest\n\n1 Dina, Essence Brewer" },
    { key: "nog", name: "Nog, Ambitious Cadet (Golgari lands and Planets)", colors: ["B", "G"], desc: "Golgari lands and graveyard: Nog grows from Rogue to Officer, the Gitrog Monster, Planet tokens, landfall and land recursion (the owner's list; Loot, Exuberant Explorer is the printed card for \"Hikaru Sulu, Peerless Pilot\")", checked: "2026-11-15", text: "1 Aftermath Analyst\n1 Arid Archway\n1 Armaggon, Future Shark\n1 Army of the Damned\n1 Artificial Anomaly\n1 Avacyn, Angel of Horror\n1 Avenger of Zendikar\n1 Beast Within\n1 Behold the Sinister Six!\n1 Betrayal of Flesh\n1 Bloodghast\n1 Bojuka Bog\n1 Brainspoil\n1 Captain Kathryn Janeway\n1 Case of the Locked Hothouse\n1 Chocobo Racetrack\n1 Command Tower\n1 Damnable Pact\n1 Dancing from Dark to Dawn\n1 Deathcap Glade\n1 Demolition Field\n1 Diregraf Rebirth\n1 Disciple of Freyalise\n1 Drownyard Temple\n1 Druid Class\n1 Dryad's Revival\n1 Earthbender Ascension\n1 Eden, Seat of the Sanctum\n1 Elfsworn Giant\n1 Emergence Zone\n1 Enter the Unknown\n1 Eusocial Engineering\n1 Exploration\n1 Exploration Broodship\n1 Explore\n1 Fabled Passage\n1 Fell the Profane\n1 Festering Thicket\n11 Forest\n1 Guildless Commons\n1 Hagra Mauling\n1 Loot, Exuberant Explorer\n1 Icetill Explorer\n1 In Garruk's Wake\n1 Iridescent Vinelasher\n1 Jake Sisko, War Correspondent\n1 Lotus Cobra\n1 Lull\n1 Mole Man, Moloid Master\n1 Moment's Peace\n1 Nissa, Worldsoul Speaker\n1 Nurgle's Conscription\n1 Ob Nixilis, the Fallen\n1 Omnath, Locus of the Void\n1 Overgrown Tomb\n1 Primeval Bounty\n1 Prismatic Undercurrents\n1 Rampaging Baloths\n1 Retreat to Hagra\n1 Retreat to Kazandu\n1 Rise of the Dark Realms\n1 Sapling Nursery\n1 Saurian Explorer\n1 Scrib Nibblers\n1 Shamanic Revelation\n1 Summer Bloom\n10 Swamp\n1 Syndicate Liquidators\n1 Temporal Anomaly\n1 The Gitrog Monster\n1 The Holodeck\n1 Tifa Lockhart\n1 Tireless Tracker\n1 Titania, Protector of Argoth\n1 Turbulent Fen\n1 Vernal Fen\n1 Volatile Fault\n1 Wayward Swordtooth\n1 Weather Maker\n1 Zendikar's Roil\n\n1 Nog, Ambitious Cadet\n" },
    { key: "terra", name: "Terra, Magical Adept (Summon sagas)", colors: ["W", "U", "B", "R", "G"], desc: "Five-color Summon sagas: Terra, Final Fantasy Summon creatures, Yuna, Sylvan Library and recursion (the owner's list; Chromatic Lantern is the printed card for \"Crystal of Altar Cave\")", checked: "2026-11-15", text: "1 Arcane Signet\n1 Behold the Sinister Six!\n1 Bender's Waterskin\n1 Blood Beckoning\n1 Bountiful Promenade\n1 Brilliant Restoration\n1 Colossal Majesty\n1 Command Tower\n1 Contentious Plan\n1 Chromatic Lantern\n1 Deathcap Glade\n1 Decorum Dissertation\n1 Desynchronization\n1 Dreamroot Cascade\n1 Eerie Ultimatum\n1 Elemental Bond\n1 Enchantress's Presence\n1 Esper Origins\n1 Exotic Orchard\n1 Expansion Algorithm\n1 Experimental Augury\n1 Fabled Passage\n2 Forest\n1 Garnet, Princess of Alexandria\n1 Gilded Lotus\n1 Hall of Heliod's Generosity\n1 Hidden Hideout\n2 Island\n1 Karn's Bastion\n1 Lotus Field\n1 Luxury Suite\n1 Mirage Mirror\n1 Mirari's Wake\n1 Morphic Pool\n2 Mountain\n1 Mutational Advantage\n1 Phyrexian Arena\n2 Plains\n1 Prismatic Undercurrents\n1 Radstorm\n1 Rejuvenating Springs\n1 Rise of the Dark Realms\n1 Rydia, Summoner of Mist\n1 Sea of Clouds\n1 Serum Snare\n1 Shattered Sanctum\n1 Skyclave Relic\n1 Smell Fear\n1 Sol Ring\n1 Spectator Seating\n1 Spire Garden\n1 Steady Progress\n1 Stormcarved Coast\n1 Summon: Anima\n1 Summon: Bahamut\n1 Summon: Brynhildr\n1 Summon: Choco/Mog\n1 Summon: Esper Ramuh\n1 Summon: Esper Valigarmanda\n1 Summon: Fat Chocobo\n1 Summon: Fenrir\n1 Summon: G.F. Cerberus\n1 Summon: G.F. Ifrit\n1 Summon: Good King Mog XII\n1 Summon: Ixion\n1 Summon: Knights of Round\n1 Summon: Kujata\n1 Summon: Leviathan\n1 Summon: Magus Sisters\n1 Summon: Primal Garuda\n1 Summon: Primal Odin\n1 Summon: Shiva\n1 Summon: Titan\n1 Summon: Valefor\n1 Summon: Yojimbo\n1 Summoner's Grimoire\n1 Sundown Pass\n2 Swamp\n1 Sylvan Library\n1 Tezzeret's Gambit\n1 Thirsting Roots\n1 Timeless Lotus\n1 Training Center\n1 Turbulent Fen\n1 Turbulent Moor\n1 Turbulent Springs\n1 Turbulent Steppe\n1 Turbulent Wilderness\n1 Undergrowth Stadium\n1 Unnatural Restoration\n1 Vat Emergence\n1 Vault of Champions\n1 Yuna, Grand Summoner\n1 Yuna, Hope of Spira\n\n1 Terra, Magical Adept\n" },
    { key: "urianger", name: "Urianger Augurelt (Azorius angels and untappers)", colors: ["W", "U"], desc: "Azorius angels, untappers and the initiative: Urianger plays cards from exile, with Lyra, Absolute Virtue, Teferi and the Ring (the owner's list; Archangel of Thune and Dovin's Veto are the printed cards for \"Heaven-Sent Marvel\" and \"Shadowbringers\")", checked: "2026-11-15", text: "1 Absolute Virtue\n1 Aerith Gainsborough\n1 Aetherflux Reservoir\n1 Akroma, Vision of Ixidor\n1 Angel of Vitality\n1 Angelic Field Marshal\n1 Aphetto Alchemist\n1 Arcane Signet\n1 Avacyn, Angel of Hope\n1 Bender's Waterskin\n1 Captain America, Living Legend\n1 Chromatic Lantern\n1 Command Tower\n1 Commander's Sphere\n1 Counterspell\n1 Decanter of Endless Water\n1 Deserted Beach\n1 Drumbellower\n1 Elenda's Hierophant\n1 Ethereal Valkyrie\n1 Exemplar of Light\n1 Fatestitcher\n1 Forensic Researcher\n1 Freed from the Real\n1 Giada, Font of Hope\n1 Gilded Lotus\n1 Glacial Fortress\n1 Hallowed Fountain\n1 Archangel of Thune\n1 Ioreth of the Healing House\n12 Island\n1 Kelpie Guide\n1 Lyra Dawnbringer\n1 Lyra, Archangel of Dawn\n1 Magic Damper\n1 MJ, Rising Star\n1 Moon-Blessed Cleric\n1 Moonsilver Key\n1 Mystic Gate\n1 Nyx Lotus\n1 Ob Nixilis, the Ascended\n1 Octopus Form\n1 Parhelion II\n1 Path to Exile\n1 Patriar's Seal\n1 Pemmin's Aura\n12 Plains\n1 Port Town\n1 Prairie Stream\n1 Qala, Ajani's Pridemate\n1 Reliquary Tower\n1 Righteous Valkyrie\n1 Saw It Coming\n1 Sephara, Sky's Blade\n1 Seraph of the Sword\n1 Serra's Emissary\n1 Serra's Guardian\n1 Sewer-veillance Cam\n1 Shadow of the Second Sun\n1 Dovin's Veto\n1 Skycloud Expanse\n1 Slip Out the Back\n1 Spell Pierce\n1 Swords to Plowshares\n1 Talisman of Progress\n1 Teferi, Who Slows the Sunset\n1 The Holodeck\n1 The Seriema\n1 Thousand-Year Elixir\n1 Thraben Watcher\n1 Ultimate Magic: Holy\n1 Unbender Tine\n1 Unstoppable Plan\n1 Valkyrie Harbinger\n1 Vizier of Tumbling Sands\n1 War of the Last Alliance\n1 White Plume Adventurer\n\n1 Urianger Augurelt\n" },
    { key: "jenova2", name: "Jenova, Ancient Calamity (second list)", colors: ["B", "G"], desc: "Golgari graveyard, sacrifice and Mutants, the owner's second Jenova list: Doomgape, Hapatra, Pizza Face and Ruric Thar join the first deck's core", checked: "2026-11-15", text: "1 Agadeem's Awakening\n1 Ancestral Communion\n1 Archenemy's Charm\n1 Archfiend of Ifnir\n1 Badlands Revival\n1 Bala Ged Recovery\n1 Behold the Sinister Six!\n1 Bojuka Bog\n1 Campfire\n1 Cauldron of Essence\n1 Command Tower\n1 Deadly Brew\n1 Deathcap Glade\n1 Desperate Plea\n1 Dimension X Pizzasaur\n1 Dina, Essence Brewer\n1 Dina's Guidance\n1 Doc Samson, Super Psychiatrist\n1 Doomgape\n1 Dryad's Revival\n1 Eldritch Evolution\n1 Evil Reawakened\n1 Evolution Witness\n1 Fell the Profane\n1 Find // Finality\n1 Flare of Malice\n8 Forest\n1 Galuf's Final Act\n1 Gardenize\n1 Ghalta the Unstoppable\n1 Ghalta, Primal Hunger\n1 Groundchuck & Dirtbag\n1 Hapatra, the Desert Fang\n1 Heroic Intervention\n1 High Market\n1 Kami of Whispered Hopes\n1 Leatherhead, Iron Gator\n1 Llanowar Wastes\n1 Malakir Rebirth\n1 Mona Lisa, Science Geek\n1 Necroblossom Snarl\n1 Origin of Metalbending\n1 Overgrown Tomb\n1 Overkill\n1 Pizza Face, Gastromancer\n1 Primeval Herald\n1 Psychosis Crawler\n1 Reanimate\n1 Regrowth\n1 Revitalizing Repast\n1 Rise of the Dark Realms\n1 Ruric Thar, Magecrusher\n1 Ruthless Technomancer\n1 Sephiroth, Fabled SOLDIER\n1 Splinter, the Mentor\n1 Squirrelanoids\n1 Strength of Will\n1 Summon: Fenrir\n1 Super Shredder\n8 Swamp\n1 The Earth King\n1 The Ooze\n1 The Warring Triad\n1 Tom, Bert, and William\n1 Topiary Lecturer\n1 Travel Through Caradhras\n1 Troop of Ponies\n1 Turbulent Fen\n1 Twilight Mire\n1 Undergrowth Stadium\n1 Vastwood Fortification\n1 Vat Emergence\n1 Verdant Kraken\n1 Vernal Fen\n1 Victimize\n1 Viridescent Bog\n1 Warden of the Grove\n1 Witherbloom, the Balancer\n1 Wolverine, Claws Out\n1 Woodland Cemetery\n1 X-23, Deadly Weapon\n1 Yavimaya Bloomsage\n1 Yavimaya, Cradle of Growth\n1 Zero Point Ballad\n1 Zodiark, Umbral God\n\n1 Jenova, Ancient Calamity\n" },
    { key: "gogo", name: "Gogo, Master of Mimicry (mono-blue copies)", colors: ["U"], desc: "Mono-blue copies, Urza lands and artifacts: Kang, Replicating Ring, Extravagant Replication, Aetherflux Conduit and Wurmcoil Engine (the owner's list; Raise the Palisade is the printed card for \"Raise Repulsor Shields\")", checked: "2026-11-15", text: "1 Aetherflux Conduit\n1 Aetheric Amplifier\n1 Arcane Signet\n1 Arcanis the Omnipotent\n1 Artisan of Kozilek\n1 Benthic Anomaly\n1 Big Mother Mouser\n1 Brokers Hideout\n1 Counterspell\n1 Dizzy Spell\n1 Drift of Phantasms\n1 Endless Atlas\n1 Eriette's Tempting Apple\n1 Escape Tunnel\n1 Ethereal Usher\n1 Evolving Wilds\n1 Expedition Map\n1 Extravagant Replication\n1 Fabled Passage\n1 Fishing Gear\n1 Flash Photography\n1 Grixis Panorama\n1 Grozoth\n1 High Tide\n1 Honest Work\n1 Horizon of Progress\n18 Island\n1 Jill, Shiva's Dominant\n1 Kang the Conqueror\n1 Keiga, the Tide Star\n1 Lembas\n1 Maestros Theater\n1 Magic Damper\n1 Moonsilver Key\n1 Muddle the Mixture\n1 Myriad Landscape\n1 Navigation Orb\n1 Obscura Storefront\n1 Observed Stasis\n1 Octopus Form\n1 Oracle's Vault\n1 Phyrexian Triniform\n1 Planar Nexus\n1 Promising Vein\n1 Propaganda\n1 Prototype Portal\n1 Raise the Palisade\n1 Replicating Ring\n1 Replication Technique\n1 Rishadan Cutpurse\n1 Scour for Scrap\n1 Scuttling Doom Engine\n1 Shadow of the Second Sun\n1 Shire Terrace\n1 Slip Out the Back\n1 Snap\n1 Sol Ring\n1 Solemn Simulacrum\n1 Struggle for Project Purity\n1 Stuck in Summoner's Sanctum\n1 Summon: Bahamut\n1 Summon: Shiva\n1 Summon: Valefor\n1 Surgical Skullbomb\n1 Talon Gates of Madara\n1 Terisian Mindbreaker\n1 The Eternity Elevator\n1 The Millennium Calendar\n1 The Theorist, Jace Beleren\n1 The Water Crystal\n1 Thran Dynamo\n1 Tishana's Tidebinder\n1 Tolaria West\n1 Training Grounds\n1 Turnabout\n1 Urza's Cave\n1 Urza's Mine\n1 Urza's Power Plant\n1 Urza's Tower\n1 Urza's Workshop\n1 Wayfarer's Bauble\n1 Wurmcoil Engine\n\n1 Gogo, Master of Mimicry\n" },
    { key: "beorn", name: "Beorn the Fierce (mono-green bears)", colors: ["G"], desc: "Mono-green bears and big creatures: Beorn the Fierce, Famished Worldsire, Selvala, Wargling, Part in Friendship and mana dorks (the owner's list)", checked: "2026-11-15", text: "1 Beast Whisperer\n1 Beast Within\n1 Bejeweled Warg\n1 Beorn, Reluctant Host\n1 Beorn's Hospitality\n1 Bighorner Rancher\n1 Circle of Dreams Druid\n1 Claim the Kingdom\n1 Cultivate\n1 Dancing from Dark to Dawn\n1 Diamond Weapon\n1 Doc Samson, Super Psychiatrist\n1 Famished Worldsire\n36 Forest\n1 Formidable Speaker\n1 Genesis Wave\n1 Germination Practicum\n1 Ghalta, Stampede Tyrant\n1 Gigantic Big Bear\n1 Greensleeves, Maro-Sorcerer\n1 Groundchuck & Dirtbag\n1 Hit-Monkey\n1 Jubilation\n1 Jumbo Cactuar\n1 Kodama's Reach\n1 Leatherhead, Iron Gator\n1 Lifestream's Blessing\n1 Little Bear\n1 Llanowar Elves\n1 Lumra, Bellow of the Woods\n1 Michelangelo, On the Scene\n1 Mirkwood Pathmaker\n1 Mole Man, Moloid Master\n1 Mona Lisa, Science Geek\n1 Moon-Vigil Adherents\n1 Multani, Yavimaya's Avatar\n1 Nature's Lore\n1 Necklace of Girion\n1 Ordinary Bear\n1 Overwhelming Stampede\n1 Part in Friendship\n1 Radagast of Rhosgobel\n1 Rampant Growth\n1 Restorative Technique\n1 Return of the Wildspeaker\n1 Ride the Shoopuf\n1 Rocksteady, Mutant Marauder\n1 Sandman, Shifting Scoundrel\n1 Savage Land Dinosaur\n1 Seismic Sense\n1 Selvala, Heart of the Wilds\n1 Shang-Chi, Martial Mentor\n1 Shared Roots\n1 Skyshroud Claim\n1 Studious First-Year\n1 Summon: Fenrir\n1 Thickest in the Thicket\n1 Three Visits\n1 Through the Forest Gate\n1 Tifa's Limit Break\n1 Vastlands Scavenger\n1 Wargling\n1 Wilderland Scrounger\n1 Wood Elves\n\n1 Beorn the Fierce\n" },
    { key: 'zeriam', name: "Zeriam, Golden Wind (Griffin flock)", colors: ["W"], desc: "Strong power. Mono-white Griffins: every Griffin that connects makes another one, and a few anthems turn the flock lethal", checked: '2026-12-25', text: "1 Abbey Griffin\n1 Adaptive Automaton\n1 Always Watching\n1 Arcane Signet\n1 Assault Griffin\n1 Banishing Light\n1 Bladegriff Prototype\n1 Castle Ardenvale\n1 Cleansing Nova\n1 Commander's Sphere\n1 Courier Griffin\n1 Crib Swap\n1 Dazzling Angel\n1 Diving Griffin\n1 Duelist's Heritage\n1 Ekundu Griffin\n1 Emeria, the Sky Ruin\n1 Fearless Fledgling\n1 Fell the Mighty\n1 Fledgling Griffin\n1 Generous Gift\n1 Glorious Anthem\n1 Goldnight Commander\n1 Griffin Dreamfinder\n1 Griffin Guide\n1 Griffin Protector\n1 Griffin Rider\n1 Griffin Sentinel\n1 Herald of Amity\n1 Herald's Horn\n1 Heraldic Banner\n1 Icon of Ancestry\n1 Inspiring Overseer\n1 Kinsbaile Cavalier\n1 Kor Cartographer\n1 Makindi Griffin\n1 Mangara, the Diplomat\n1 Marshal's Anthem\n1 Mentor of the Meek\n1 Metallic Mimic\n1 Mind Stone\n1 Obelisk of Urd\n1 Patchwork Banner\n1 Path of Ancestry\n1 Path to Exile\n1 Peregrine Griffin\n1 Prized Griffin\n1 Roaming Throne\n1 Rogue's Passage\n1 Secluded Courtyard\n1 Secluded Steppe\n1 Selfless Spirit\n1 Sephara, Sky's Blade\n1 Serra's Guardian\n1 Silverbeak Griffin\n1 Sol Ring\n1 Solemn Simulacrum\n1 Sunspire Griffin\n1 Swiftfoot Boots\n1 Swords to Plowshares\n1 Thraben Watcher\n1 Transcendent Envoy\n1 Unclaimed Territory\n1 Valorous Stance\n1 Vanquisher's Banner\n1 Wall of Omens\n1 Welcoming Vampire\n1 Windborn Muse\n1 Windbrisk Heights\n1 Winds of Rath\n29 Plains\n\n1 Zeriam, Golden Wind" },
    { key: 'tuktuk', name: "Tuktuk the Explorer (die and come back bigger)", colors: ["R"], desc: "Focused power. Mono-red sacrifice: a 1/1 Goblin who leaves a 5/5 Golem every time he dies, and a deck full of ways to make him", checked: '2026-12-25', text: "1 Abrade\n1 Altar of Dementia\n1 Arcane Signet\n1 Beetleback Chief\n1 Blade of Selves\n1 Blasphemous Act\n1 Blasting Station\n1 Brash Taunter\n1 Broadside Bombardiers\n1 Buried Ruin\n1 Castle Embereth\n1 Chain Reaction\n1 Chaos Warp\n1 Combustible Gearhulk\n1 Commander's Sphere\n1 Dark-Dweller Oracle\n1 Dragon Fodder\n1 Etali, Primal Storm\n1 Faithless Looting\n1 Feldon of the Third Path\n1 Fire Diamond\n1 Fling\n1 Forgotten Cave\n1 Goblin Bombardment\n1 Goblin Chieftain\n1 Goblin Chirurgeon\n1 Goblin Matron\n1 Goblin Warchief\n1 Great Furnace\n1 Grenzo, Havoc Raiser\n1 Hangarback Walker\n1 Helm of the Host\n1 High Market\n1 Hordeling Outburst\n1 Impact Tremors\n1 Inferno Titan\n1 Jaxis, the Troublemaker\n1 Kazuul's Fury // Kazuul's Cliffs\n1 Krenko's Command\n1 Krenko, Mob Boss\n1 Lightning Bolt\n1 Loyal Apprentice\n1 Makeshift Munitions\n1 Meteor Golem\n1 Mimic Vat\n1 Mind Stone\n1 Mirage Mirror\n1 Mogg War Marshal\n1 Muxus, Goblin Grandee\n1 Outpost Siege\n1 Pashalik Mons\n1 Path of Ancestry\n1 Pia Nalaar\n1 Pia and Kiran Nalaar\n1 Purphoros, God of the Forge\n1 Sculpting Steel\n1 Siege-Gang Commander\n1 Siege-Gang Lieutenant\n1 Skirk Prospector\n1 Skullclamp\n1 Sol Ring\n1 Solemn Simulacrum\n1 Steel Hellkite\n1 Swiftfoot Boots\n1 Terror of the Peaks\n1 Trading Post\n1 War Room\n1 Warstorm Surge\n1 Wurmcoil Engine\n30 Mountain\n\n1 Tuktuk the Explorer" },
    { key: 'skeletonship', name: "Skeleton Ship (ghost ship and -1/-1 counters)", colors: ["U", "B"], desc: "Casual power. Dimir haunted harbor: the Ship shrinks one creature a turn, untappers and proliferate do it again, and Necroskitter takes what dies", checked: '2026-12-25', text: "1 Animate Dead\n1 Arcane Denial\n1 Arcane Signet\n1 Archfiend of Ifnir\n1 Baleful Strix\n1 Black Sun's Zenith\n1 Blowfly Infestation\n1 Captain N'ghathrod\n1 Carnifex Demon\n1 Cemetery Reaper\n1 Choked Estuary\n1 Command Tower\n1 Contagion Clasp\n1 Counterspell\n1 Crypt Ghast\n1 Damnation\n1 Death Baron\n1 Dimir Aqueduct\n1 Dimir Guildgate\n1 Dimir Signet\n1 Dismal Backwater\n1 Drown in Ichor\n1 Drowned Catacomb\n1 Evolving Wilds\n1 Fatestitcher\n1 Feed the Swarm\n1 Flux Channeler\n1 Freed from the Real\n1 Glen Elendra Archmage\n1 Grave Titan\n1 Gray Merchant of Asphodel\n1 Grim Affliction\n1 Hero's Downfall\n1 Hostage Taker\n1 Ifnir Deadlands\n1 Infernal Grasp\n1 Ioreth of the Healing House\n1 Junji, the Midnight Sky\n1 Karn's Bastion\n1 Keiga, the Tide Star\n1 Kelpie Guide\n1 Kokusho, the Evening Star\n1 Lightning Greaves\n1 Massacre Girl, Known Killer\n1 Massacre Wurm\n1 Midnight Banshee\n1 Minamo, School at Water's Edge\n1 Mulldrifter\n1 Necroskitter\n1 Noxious Gearhulk\n1 Phyrexian Arena\n1 Puppeteer Clique\n1 Ravenous Chupacabra\n1 Reanimate\n1 Reassembling Skeleton\n1 Reliquary Tower\n1 Resculpt\n1 River Kelpie\n1 Sheoldred, Whispering One\n1 Skeletal Vampire\n1 Sol Ring\n1 Solemn Simulacrum\n1 Soul Snuffers\n1 Sunken Hollow\n1 Swiftfoot Boots\n1 Talisman of Dominance\n1 Tekuthal, Inquiry Dominus\n1 Terramorphic Expanse\n1 Tezzeret's Gambit\n1 Thousand-Year Elixir\n1 Thrummingbird\n1 Tragic Slip\n1 Umbral Mantle\n1 Voltaic Key\n1 Watery Grave\n1 Whisper of the Dross\n14 Island\n9 Swamp\n\n1 Skeleton Ship" },
    { key: 'chorus', name: "Chorus of the Conclave (creatures of any size)", colors: ["G", "W"], desc: "Focused power. Selesnya ramp: extra mana becomes +1/+1 counters, so even a late mana Elf arrives as a giant", checked: '2026-12-25', text: "1 Abzan Falconer\n1 Angel of Invention\n1 Arcane Signet\n1 Armorcraft Judge\n1 Avenger of Zendikar\n1 Beast Whisperer\n1 Beast Within\n1 Blossoming Sands\n1 Canopy Vista\n1 Cathars' Crusade\n1 Champion of Lambholt\n1 Command Tower\n1 Cultivate\n1 Duskshell Crawler\n1 Elite Scaleguard\n1 Elvish Mystic\n1 Eternal Witness\n1 Evolving Wilds\n1 Explosive Vegetation\n1 Farhaven Elf\n1 Forgotten Ancient\n1 Fortified Village\n1 Fyndhorn Elves\n1 Gavony Township\n1 Generous Gift\n1 Ghalta, Primal Hunger\n1 Gilded Lotus\n1 Gyre Sage\n1 Hangarback Walker\n1 Hardened Scales\n1 Heartbeat of Spring\n1 High Sentinels of Arashin\n1 Hooded Hydra\n1 Incubation Druid\n1 Inspiring Call\n1 Juniper Order Ranger\n1 Kalonian Hydra\n1 Karn's Bastion\n1 Kitchen Finks\n1 Kodama's Reach\n1 Krosan Verge\n1 Llanowar Elves\n1 Managorger Hydra\n1 Mycoloth\n1 Oran-Rief, the Vastwood\n1 Path to Exile\n1 Primeval Bounty\n1 Rampaging Baloths\n1 Rampant Growth\n1 Reclamation Sage\n1 Rishkar, Peema Renegade\n1 Sakura-Tribe Elder\n1 Selesnya Guildgate\n1 Selesnya Sanctuary\n1 Selesnya Signet\n1 Shalai, Voice of Plenty\n1 Shamanic Revelation\n1 Sol Ring\n1 Soul of the Harvest\n1 Sun Titan\n1 Sunpetal Grove\n1 Swords to Plowshares\n1 Sylvan Caryatid\n1 Temple Garden\n1 Terastodon\n1 Terramorphic Expanse\n1 Trollbred Guardian\n1 Trostani, Selesnya's Voice\n1 Verdant Force\n1 Vitu-Ghazi, the City-Tree\n1 Walking Ballista\n1 Wall of Blossoms\n1 Wall of Roots\n1 Wood Elves\n1 Woodfall Primus\n1 Zendikar Resurgent\n16 Forest\n7 Plains\n\n1 Chorus of the Conclave" },
    { key: 'koloth', name: "Koloth, Tribble Hunter (Tribbles for everyone)", colors: ["R"], desc: "Casual power. Mono-red goad and chaos: every player gets Tribbles, and all of them have to attack somebody else", checked: '2026-12-25', text: "1 Abrade\n1 Agate Instigator\n1 Agitator Ant\n1 Alexios, Deimos of Kosmos\n1 Arcane Signet\n1 Avatar of Slaughter\n1 Baeloth Barrityl, Entertainer\n1 Beetleback Chief\n1 Big Score\n1 Blasphemous Act\n1 Bloodthirsty Blade\n1 Bothersome Quasit\n1 Burnished Hart\n1 Castle Embereth\n1 Chain Reaction\n1 Chandra's Ignition\n1 Chaos Warp\n1 Coat of Arms\n1 Commander's Sphere\n1 Curse of Opulence\n1 Disrupt Decorum\n1 Earthquake\n1 Empty the Warrens\n1 End the Festivities\n1 Faithless Looting\n1 Fire Diamond\n1 Font of Mythos\n1 Forgotten Cave\n1 Geier Reach Sanitarium\n1 Geode Rager\n1 Goblin Bombardment\n1 Goblin Spymaster\n1 Goblin War Drums\n1 Gratuitous Violence\n1 Grenzo, Havoc Raiser\n1 Hedron Archive\n1 Howling Mine\n1 Impact Tremors\n1 Insurrection\n1 Life of the Party\n1 Lightning Greaves\n1 Loyal Apprentice\n1 Maximum Carnage\n1 Mikokoro, Center of the Sea\n1 Mind Stone\n1 Mogg War Marshal\n1 Molten Gatekeeper\n1 Professional Face-Breaker\n1 Purphoros, God of the Forge\n1 Pyrohemia\n1 Reliquary Tower\n1 Ruby Medallion\n1 Seize the Spotlight\n1 Shared Animosity\n1 Shiny Impetus\n1 Shivan Gorge\n1 Siege-Gang Commander\n1 Skullclamp\n1 Sol Ring\n1 Solemn Simulacrum\n1 Spectacular Showdown\n1 Temple Bell\n1 Tempt with Vengeance\n1 Unexpected Windfall\n1 Vengeful Ancestor\n1 War Room\n1 Warmonger Hellkite\n1 Warstorm Surge\n1 Whispersilk Cloak\n1 Witty Roastmaster\n29 Mountain\n\n1 Koloth, Tribble Hunter" },
    { key: 'mbaku', name: "M'Baku, Jabari Chieftain (fight for the crown)", colors: ["G"], desc: "Focused power. Mono-green politics: he crowns an opponent, and creatures that attack the monarch get bigger and trample", checked: '2026-12-25', text: "1 Ancient Silverback\n1 Arcane Signet\n1 Beast Within\n1 Beastmaster Ascension\n1 Blackblade Reforged\n1 Brawn\n1 Bridgeworks Battle // Tanglespan Bridgeworks\n1 Castle Garenbrig\n1 Crown of Gondor\n1 Cultivate\n1 Elder Gargaroth\n1 Elvish Mystic\n1 Esika's Chariot\n1 Eternal Witness\n1 Ezuri's Predation\n1 Fanatic of Rhonas\n1 Fight for the Throne\n1 Garruk's Packleader\n1 Garruk's Uprising\n1 Ginger, Queen of Sweets\n1 Goreclaw, Terror of Qal Sisma\n1 Gorilla Chieftain\n1 Heart-Shaped Herb\n1 Heroic Intervention\n1 Hornet Queen\n1 Ilysian Caryatid\n1 Inscription of Abundance\n1 Kalonian Hydra\n1 Kodama of the West Tree\n1 Kogla, the Titan Ape\n1 Krosan Grip\n1 Lightning Greaves\n1 Llanowar Elves\n1 Loyal Guardian\n1 Managorger Hydra\n1 Moment's Peace\n1 Mosswort Bridge\n1 Nakia, Wakandan Operative\n1 Nature's Lore\n1 Nylea, God of the Hunt\n1 Ohran Frostfang\n1 Oran-Rief, the Vastwood\n1 Overwhelming Stampede\n1 Pathbreaker Ibex\n1 Ram Through\n1 Rampaging Baloths\n1 Rampant Growth\n1 Reclamation Sage\n1 Regal Behemoth\n1 Return of the Wildspeaker\n1 Rishkar's Expertise\n1 Rogue's Passage\n1 Sakura-Tribe Elder\n1 Silverback Shaman\n1 Sol Ring\n1 Soul of the Harvest\n1 Staunch Throneguard\n1 Steel Leaf Champion\n1 Surrak and Goreclaw\n1 Swiftfoot Boots\n1 Throne of the High City\n1 Thunderfoot Baloth\n1 Toski, Bearer of Secrets\n1 Tranquil Thicket\n1 Uktabi Orangutan\n1 Wall of Blossoms\n1 War Room\n1 Wood Elves\n1 Yavimaya, Cradle of Growth\n1 Yeva, Nature's Herald\n29 Forest\n\n1 M'Baku, Jabari Chieftain" },
    { key: 'tibor', name: "Tibor and Lumia (storm over the ground)", colors: ["U", "R"], desc: "Casual power. Izzet spells: blue spells give flying, red spells hit everything on the ground, so watch where you stand", checked: '2026-12-25', text: "1 Abrade\n1 Arcane Denial\n1 Arcane Signet\n1 Archaeomancer\n1 Archmage of Runes\n1 Atsushi, the Blazing Sky\n1 Balmor, Battlemage Captain\n1 Basilisk Collar\n1 Big Score\n1 Blasphemous Act\n1 Brainstorm\n1 Chaos Warp\n1 Command Tower\n1 Consider\n1 Counterspell\n1 Crash Through\n1 Crimson Wisps\n1 Curiosity Crafter\n1 Curse of the Swine\n1 Desolate Lighthouse\n1 Earthquake\n1 Electrolyze\n1 Electrostatic Field\n1 Emrakul's Messenger\n1 Evolving Wilds\n1 Expedite\n1 Expressive Iteration\n1 Fact or Fiction\n1 Faithless Looting\n1 Fire // Ice\n1 Frostboil Snarl\n1 Goldspan Dragon\n1 Grapeshot\n1 Guttersnipe\n1 Harmonic Prodigy\n1 Izzet Boilerworks\n1 Izzet Charm\n1 Izzet Guildgate\n1 Izzet Signet\n1 Ledger Shredder\n1 Lightning Bolt\n1 Magma Opus\n1 Mulldrifter\n1 Murmuring Mystic\n1 Niv-Mizzet, Parun\n1 Opt\n1 Peregrine Drake\n1 Ponder\n1 Preordain\n1 Prismari Charm\n1 Prismari Command\n1 Rapid Hybridization\n1 Reliquary Tower\n1 Rite of the Dragoncaller\n1 Riverglide Pathway // Lavaglide Pathway\n1 Shark Typhoon\n1 Shivan Reef\n1 Slip Through Space\n1 Snap\n1 Sol Ring\n1 Steam Vents\n1 Stormcatch Mentor\n1 Sulfur Falls\n1 Swan Song\n1 Swiftfoot Boots\n1 Swiftwater Cliffs\n1 Talisman of Creativity\n1 Talrand, Sky Summoner\n1 Temple of Epiphany\n1 Terramorphic Expanse\n1 Thermo-Alchemist\n1 Third Path Iconoclast\n1 Thrill of Possibility\n1 Thunderclap Drake\n1 Treasure Cruise\n1 Whirler Rogue\n1 Wonder\n1 Young Pyromancer\n11 Island\n10 Mountain\n\n1 Tibor and Lumia" },
    { key: 'adun', name: "Adun Oakenshield (nothing stays buried)", colors: ["B", "R", "G"], desc: "Focused power. Jund value: creatures that destroy something when they enter, sacrificed and bought back again and again", checked: '2026-12-25', text: "1 Acidic Slime\n1 Animate Dead\n1 Arcane Signet\n1 Assassin's Trophy\n1 Avenger of Zendikar\n1 Beast Within\n1 Blasphemous Act\n1 Blood Artist\n1 Blood Crypt\n1 Braids, Arisen Nightmare\n1 Burnished Hart\n1 Command Tower\n1 Cultivate\n1 Disciple of Bolas\n1 Dragonskull Summit\n1 Etali, Primal Storm\n1 Eternal Witness\n1 Evolving Wilds\n1 Exotic Orchard\n1 Farhaven Elf\n1 Fellwar Stone\n1 Flametongue Kavu\n1 Fleshbag Marauder\n1 Goblin Bombardment\n1 Golgari Rot Farm\n1 Grave Titan\n1 Gray Merchant of Asphodel\n1 Greater Good\n1 Grim Haruspex\n1 Grisly Salvage\n1 Gruul Turf\n1 High Market\n1 Hornet Queen\n1 Inferno Titan\n1 Jarad, Golgari Lich Lord\n1 Kodama's Reach\n1 Korvold, Fae-Cursed King\n1 Life from the Loam\n1 Lightning Greaves\n1 Living Death\n1 Llanowar Elves\n1 Llanowar Wastes\n1 Massacre Wurm\n1 Mayhem Devil\n1 Meren of Clan Nel Toth\n1 Midnight Reaper\n1 Noxious Gearhulk\n1 Overgrown Tomb\n1 Path of Ancestry\n1 Phyrexian Tower\n1 Plaguecrafter\n1 Puppeteer Clique\n1 Putrefy\n1 Rakdos Carnarium\n1 Ravenous Chupacabra\n1 Reanimate\n1 Reclamation Sage\n1 Riveteers Overlook\n1 Rootbound Crag\n1 Sakura-Tribe Elder\n1 Satyr Wayfinder\n1 Savage Lands\n1 Sheoldred, Whispering One\n1 Shriekmaw\n1 Siege-Gang Commander\n1 Skullclamp\n1 Sol Ring\n1 Solemn Simulacrum\n1 Spore Frog\n1 Stitcher's Supplier\n1 Stomping Ground\n1 Terminate\n1 Terramorphic Expanse\n1 Thousand-Year Elixir\n1 Victimize\n1 Viscera Seer\n1 Woe Strider\n1 Wood Elves\n1 Woodland Cemetery\n1 Wurmcoil Engine\n1 Yahenni, Undying Partisan\n1 Zulaport Cutthroat\n7 Forest\n7 Swamp\n3 Mountain\n\n1 Adun Oakenshield" },
    { key: 'kyle', name: "Chief Kyle, Transporter Tech (beam out, beam in)", colors: ["W", "U"], desc: "Focused power. Azorius blink: every land drop beams a creature out and back, so its enter ability happens again", checked: '2026-12-25', text: "1 Adarkar Wastes\n1 Aether Channeler\n1 Angel of Invention\n1 Arcane Signet\n1 Archaeomancer\n1 Archaeomancer's Map\n1 Arid Archway\n1 Ash Barrens\n1 Azorius Chancery\n1 Azorius Signet\n1 Brago, King Eternal\n1 Brokers Hideout\n1 Burnished Hart\n1 Cabaretti Courtyard\n1 Captain of the Watch\n1 Charming Prince\n1 Claim Jumper\n1 Cloudblazer\n1 Command Tower\n1 Conjurer's Closet\n1 Counterspell\n1 Cyclonic Rift\n1 Eerie Interlude\n1 Emeria Angel\n1 Emeria Shepherd\n1 Emeria, the Sky Ruin\n1 Ephemerate\n1 Escape Tunnel\n1 Ethereal Investigator\n1 Evolving Wilds\n1 Fabled Passage\n1 Felidar Retreat\n1 Fiend Hunter\n1 Flickerwisp\n1 Flooded Strand\n1 Generous Gift\n1 Glacial Fortress\n1 Guildless Commons\n1 Hallowed Fountain\n1 Inspiring Overseer\n1 Karmic Guide\n1 Knight of the White Orchid\n1 Kor Cartographer\n1 Land Tax\n1 Lightning Greaves\n1 Loyal Warhound\n1 Meteor Golem\n1 Moonshaker Cavalry\n1 Mulldrifter\n1 Myr Battlesphere\n1 Myriad Landscape\n1 Obscura Storefront\n1 Palace Jailer\n1 Panharmonicon\n1 Path to Exile\n1 Peregrine Drake\n1 Prairie Stream\n1 Prismatic Vista\n1 Restoration Angel\n1 Retreat to Coralhelm\n1 Retreat to Emeria\n1 Roil Elemental\n1 Ruin Crab\n1 Seachrome Coast\n1 Skyclave Apparition\n1 Sol Ring\n1 Solemn Simulacrum\n1 Sower of Temptation\n1 Spirited Companion\n1 Sun Titan\n1 Supreme Verdict\n1 Sword of the Animist\n1 Swords to Plowshares\n1 Talisman of Progress\n1 Teleportation Circle\n1 Terramorphic Expanse\n1 Thassa, Deep-Dwelling\n1 Venser, Shaper Savant\n1 Vibrant Cityscape\n1 Walking Atlas\n1 Wall of Omens\n1 Wayfarer's Bauble\n1 Whirler Rogue\n8 Island\n8 Plains\n\n1 Chief Kyle, Transporter Tech" },
    { key: 'vishkal', name: "Vish Kal, Blood Arbiter (feed the Arbiter)", colors: ["W", "B"], desc: "Strong power. Orzhov sacrifice: tokens become counters on a flying lifelinker, or come off to shoot your best creature", checked: '2026-12-25', text: "1 Anguished Unmaking\n1 Arcane Signet\n1 Archangel of Thune\n1 Ashnod's Altar\n1 Bastion of Remembrance\n1 Bitterblossom\n1 Blood Artist\n1 Bloodghast\n1 Bloodsoaked Champion\n1 Bojuka Bog\n1 Brightclimb Pathway // Grimclimb Pathway\n1 Butcher of Malakir\n1 Captain of the Watch\n1 Caves of Koilos\n1 Command Tower\n1 Cruel Celebrant\n1 Crypt Ghast\n1 Dictate of Erebos\n1 Doomed Traveler\n1 Elas il-Kor, Sadistic Pilgrim\n1 Elenda, the Dusk Rose\n1 Enduring Innocence\n1 Evolving Wilds\n1 Fetid Heath\n1 Generous Gift\n1 God-Eternal Oketra\n1 Godless Shrine\n1 Grave Titan\n1 Grim Haruspex\n1 Hangarback Walker\n1 High Market\n1 Isolated Chapel\n1 Karmic Guide\n1 Kokusho, the Evening Star\n1 Liesa, Forgotten Archangel\n1 Lightning Greaves\n1 Lingering Souls\n1 Luminous Broodmoth\n1 Midnight Reaper\n1 Morbid Opportunist\n1 Mortify\n1 Nether Traitor\n1 Night's Whisper\n1 Ogre Slumlord\n1 Ophiomancer\n1 Orzhov Basilica\n1 Orzhov Signet\n1 Path to Exile\n1 Pawn of Ulamog\n1 Phyrexian Obliterator\n1 Phyrexian Tower\n1 Read the Bones\n1 Reanimate\n1 Reassembling Skeleton\n1 Rotting Regisaur\n1 Sanguine Bond\n1 Scoured Barrens\n1 Shineshadow Snarl\n1 Skullclamp\n1 Sol Ring\n1 Solemn Simulacrum\n1 Spectral Procession\n1 Sun Titan\n1 Swords to Plowshares\n1 Talisman of Hierarchy\n1 Temple of Silence\n1 Teysa Karlov\n1 Thran Dynamo\n1 Toxic Deluge\n1 Urborg, Tomb of Yawgmoth\n1 Vengeful Bloodwitch\n1 Victimize\n1 Vindicate\n1 Viscera Seer\n1 Welcoming Vampire\n1 Westvale Abbey // Ormendahl, Profane Prince\n1 Wurmcoil Engine\n1 Yahenni, Undying Partisan\n1 Yargle, Glutton of Urborg\n1 Zulaport Cutthroat\n11 Swamp\n8 Plains\n\n1 Vish Kal, Blood Arbiter" },
    { key: "isshin", name: "Isshin, Two Heavens as One (War Drums)", colors: ["W", "B", "R"], style: "midrange", desc: "Mardu attack triggers: Isshin makes every attack ability happen twice, so tokens, Titans and extra combats snowball (designed by Claude)", checked: "2026-12-25", text: "1 Adeline, Resplendent Cathar\n1 Alesha, Who Smiles at Death\n1 Anguished Unmaking\n1 Anim Pakal, Thousandth Moon\n1 Arcane Signet\n1 Aurelia, the Warleader\n1 Arabella, Abandoned Doll\n1 Battlefield Forge\n1 Black Market Connections\n1 Blasphemous Act\n1 Blood Crypt\n1 Bojuka Bog\n1 Boros Charm\n1 Boros Signet\n1 Breena, the Demagogue\n1 Caesar, Legion's Emperor\n1 Caves of Koilos\n1 Chaos Warp\n1 Clifftop Retreat\n1 Combat Celebrant\n1 Command Tower\n1 Despark\n1 Dragonskull Summit\n1 Esper Sentinel\n1 Etali, Primal Storm\n1 Exotic Orchard\n1 Fellwar Stone\n1 Flawless Maneuver\n1 Generous Gift\n1 Goblin Rabblemaster\n1 Godless Shrine\n1 Grave Titan\n1 Hellrider\n1 Hero of Bladehold\n1 Impact Tremors\n1 Inferno Titan\n1 Iroas, God of Victory\n1 Isolated Chapel\n1 Kari Zev, Skyship Raider\n1 Krenko, Tin Street Kingpin\n1 Legion Warboss\n1 Lightning Greaves\n1 Lightning Helix\n1 Loyal Apprentice\n1 Hanweir Garrison\n1 Moraug, Fury of Akoum\n1 Mortify\n1 Karlach, Fury of Avernus\n1 Neyali, Suns' Vanguard\n1 Night's Whisper\n1 Nomad Outpost\n1 Orzhov Signet\n1 Path of Ancestry\n1 Path to Exile\n1 Phyrexian Arena\n1 Professional Face-Breaker\n1 Sacred Foundry\n1 Savai Triome\n1 Shared Animosity\n1 Siege-Gang Commander\n1 Sign in Blood\n1 Skullclamp\n1 Sol Ring\n1 Sulfurous Springs\n1 Sun Titan\n1 Swiftfoot Boots\n1 Swords to Plowshares\n1 Talisman of Conviction\n1 Talisman of Hierarchy\n1 Talisman of Indulgence\n1 Tectonic Giant\n1 Akroma's Will\n1 Unbreakable Formation\n1 Mondrak, Glory Dominus\n1 Voice of Victory\n1 Warleader's Call\n1 Welcoming Vampire\n1 Windbrisk Heights\n1 Zurgo Stormrender\n8 Mountain\n7 Plains\n5 Swamp\n\n1 Isshin, Two Heavens as One" },
    // Version 2 of the five Aetherdrift Tyrant decks (owner, 2026-12-25); the originals above stay as they were
    { key: 'tyrox2', name: "Tyrox, Saurid Tyrant (v2)", colors: ['R'], desc: "Version 2, mono-red Dragons and double damage: Treasures and rocks into hasty Dragons, damage doublers (Fiery Emancipation, City on Fire, Gratuitous Violence) and Embercleave", checked: '2026-12-25', style: 'midrange', text: "1 Ancient Copper Dragon\n1 Ancient Tomb\n1 Arcane Signet\n1 Atsushi, the Blazing Sky\n1 Balefire Dragon\n1 Batterskull\n1 Berserkers' Onslaught\n1 Bonehoard Dracosaur\n1 Bonesplitter\n1 Castle Embereth\n1 Chrome Mox\n1 City on Fire\n1 Combat Celebrant\n1 Commander's Plate\n1 Drakuseth, Maw of Flames\n1 Embercleave\n1 Etali, Primal Storm\n1 Fervor\n1 Fiery Emancipation\n1 Glorybringer\n1 Goblin Rabblemaster\n1 Goldspan Dragon\n1 Gratuitous Violence\n1 Hanweir Garrison\n1 Hellkite Charger\n1 Hellkite Courser\n1 Hellkite Tyrant\n1 Hellrider\n1 Inferno Titan\n1 Inferno of the Star Mounts\n1 Jeska's Will\n1 Kaldra Compleat\n1 Karlach, Fury of Avernus\n1 Krenko, Mob Boss\n1 Legion Warboss\n1 Lightning Bolt\n1 Lightning Greaves\n1 Loxodon Warhammer\n1 Mana Vault\n1 Mizzium Mortars\n26 Mountain\n1 Mutavault\n1 Muxus, Goblin Grandee\n1 Neheb, the Eternal\n1 Nykthos, Shrine to Nyx\n1 Outpost Siege\n1 Professional Face-Breaker\n1 Purphoros, God of the Forge\n1 Ragavan, Nimble Pilferer\n1 Rampaging Ferocidon\n1 Rionya, Fire Dancer\n1 Rogue's Passage\n1 Ruby Medallion\n1 Samut, Hazoret's Champion\n1 Shinka, the Bloodsoaked Keep\n1 Shivan Devastator\n1 Skullclamp\n1 Sokenzan, Crucible of Defiance\n1 Sol Ring\n1 Solphim, Mayhem Dominus\n1 Sword of Feast and Famine\n1 Sword of Fire and Ice\n1 Tectonic Giant\n1 Territorial Hellkite\n1 Terror of the Peaks\n1 The Reaver Cleaver\n1 Thran Dynamo\n1 Thundermaw Hellkite\n1 Torbran, Thane of Red Fell\n1 Unexpected Windfall\n1 Walking Ballista\n1 Wheel of Fortune\n1 Wurmcoil Engine\n1 Zealous Conscripts\n\n1 Tyrox, Saurid Tyrant" },
    { key: 'terrian2', name: "Terrian, World Tyrant (v2)", colors: ['G'], desc: "Version 2, mono-green stampede: mana creatures into Terrian and other giants that draw cards, then one overrun turn (Craterhoof Behemoth, Overwhelming Stampede, Triumph of the Hordes)", checked: '2026-12-25', style: 'aggro', text: "1 Ancient Tomb\n1 Apex Altisaur\n1 Arcane Signet\n1 Avenger of Zendikar\n1 Beast Whisperer\n1 Beast Within\n1 Birds of Paradise\n1 Bloom Tender\n1 Bonders' Enclave\n1 Boseiju, Who Endures\n1 Castle Garenbrig\n1 Craterhoof Behemoth\n1 Cultivate\n1 Defense of the Heart\n1 Elder Gargaroth\n1 Elvish Archdruid\n1 Elvish Mystic\n1 Emerald Medallion\n1 End-Raze Forerunners\n1 Fanatic of Rhonas\n26 Forest\n1 Fyndhorn Elves\n1 Gaea's Cradle\n1 Garruk's Uprising\n1 Ghalta the Unstoppable\n1 Ghalta, Primal Hunger\n1 Ghalta, Stampede Tyrant\n1 Giant Adephage\n1 Gigantosaurus\n1 Goreclaw, Terror of Qal Sisma\n1 Greater Good\n1 Green Sun's Zenith\n1 Hulking Raptor\n1 Impervious Greatwurm\n1 Kamahl, Heart of Krosa\n1 Kodama's Reach\n1 Kura, the Boundless Sky\n1 Life's Legacy\n1 Llanowar Elves\n1 Mana Reflection\n1 Mosswort Bridge\n1 Natural Order\n1 Nykthos, Shrine to Nyx\n1 Nylea, God of the Hunt\n1 Nyxbloom Ancient\n1 Ohran Frostfang\n1 Old Gnawbone\n1 Ouroboroid\n1 Overwhelming Stampede\n1 Priest of Titania\n1 Rancor\n1 Return of the Wildspeaker\n1 Rishkar's Expertise\n1 Rogue's Passage\n1 Sakura-Tribe Elder\n1 Selvala, Heart of the Wilds\n1 Silverback Elder\n1 Skyshroud Claim\n1 Sol Ring\n1 Soul's Majesty\n1 Springbloom Druid\n1 Steel Leaf Champion\n1 Summon: Fenrir\n1 Surrak and Goreclaw\n1 Sylvan Library\n1 The Great Henge\n1 The Skullspore Nexus\n1 Three Visits\n1 Thunderfoot Baloth\n1 Triumph of the Hordes\n1 Unnatural Growth\n1 Worldspine Wurm\n1 Yavimaya, Cradle of Growth\n1 Zendikar Resurgent\n\n1 Terrian, World Tyrant" },
    { key: 'kalakscion2', name: "Kalakscion, Hunger Tyrant (v2)", colors: ['B'], desc: "Version 2, mono-black Demons and drain: removal, reanimation and Grave Pact effects, then Sheoldred, Archon of Cruelty, Bloodletter and Gray Merchant finish the table", checked: '2026-12-25', style: 'midrange', text: "1 Accursed Marauder\n1 Ancient Tomb\n1 Animate Dead\n1 Arcane Signet\n1 Archfiend of Despair\n1 Archon of Cruelty\n1 Bastion of Remembrance\n1 Batterskull\n1 Black Market Connections\n1 Blood Artist\n1 Bloodletter of Aclazotz\n1 Bloodthirsty Conqueror\n1 Bojuka Bog\n1 Braids, Arisen Nightmare\n1 Butcher of Malakir\n1 Cabal Coffers\n1 Cabal Ritual\n1 Cabal Stronghold\n1 Cat-Gator\n1 Charcoal Diamond\n1 Crypt Ghast\n1 Dark Ritual\n1 Deadly Dispute\n1 Demonic Tutor\n1 Dictate of Erebos\n1 Disciple of Bolas\n1 Doom Whisperer\n1 Dread Presence\n1 Exsanguinate\n1 Falthis, Shadowcat Familiar\n1 Feed the Swarm\n1 Go for the Throat\n1 Grave Pact\n1 Grave Titan\n1 Gray Merchant of Asphodel\n1 High Market\n1 Infernal Grasp\n1 Jet Medallion\n1 Kaldra Compleat\n1 Kokusho, the Evening Star\n1 Lightning Greaves\n1 Loxodon Warhammer\n1 Massacre Wurm\n1 Metamorphosis Fanatic\n1 Midnight Reaper\n1 Mind Stone\n1 Morbid Opportunist\n1 Myriad Landscape\n1 Necromancy\n1 Night's Whisper\n1 Nirkana Revenant\n1 Nykthos, Shrine to Nyx\n1 Orcish Bowmasters\n1 Phyresis\n1 Phyrexian Obliterator\n1 Phyrexian Tower\n1 Quietus Spike\n1 Razaketh, the Foulblooded\n1 Reanimate\n1 Rogue's Passage\n1 Rune-Scarred Demon\n1 Sheoldred, Whispering One\n1 Sheoldred, the Apocalypse\n1 Sol Ring\n25 Swamp\n1 Sword of Feast and Famine\n1 Thought Vessel\n1 Thran Dynamo\n1 Trailblazer's Boots\n1 Urborg, Tomb of Yawgmoth\n1 Victimize\n1 Whispersilk Cloak\n1 Withering Torment\n1 Worn Powerstone\n1 Yargle, Glutton of Urborg\n\n1 Kalakscion, Hunger Tyrant" },
    { key: 'sundial2', name: "Sundial, Dawn Tyrant (v2)", colors: ['W'], desc: "Version 2, mono-white artifacts and Angels: a fast artifact board, anthems (Tempered Steel, Cathars' Crusade, Elesh Norn), then Avacyn, Baneslayer, Lyra and friends in the air", checked: '2026-12-25', style: 'midrange', text: "1 Adeline, Resplendent Cathar\n1 Akroma's Will\n1 Akroma, Angel of Wrath\n1 All That Glitters\n1 Ancient Den\n1 Ancient Tomb\n1 Angel of Invention\n1 Arcane Signet\n1 Archangel of Thune\n1 Avacyn, Angel of Hope\n1 Baneslayer Angel\n1 Batterskull\n1 Bronze Guardian\n1 Buried Ruin\n1 Castle Ardenvale\n1 Cathars' Crusade\n1 Chief of the Foundry\n1 Chrome Mox\n1 Commander's Plate\n1 Darksteel Citadel\n1 Darksteel Juggernaut\n1 Eiganjo, Seat of the Empire\n1 Elesh Norn, Grand Cenobite\n1 Elesh Norn, Mother of Machines\n1 Elspeth, Knight-Errant\n1 Elspeth, Sun's Champion\n1 Esper Sentinel\n1 Etched Champion\n1 Farewell\n1 Foundry Inspector\n1 Ghostly Prison\n1 Gold Myr\n1 Grim Monolith\n1 Hangarback Walker\n1 Hero of Bladehold\n1 Inkmoth Nexus\n1 Inventors' Fair\n1 Kaldra Compleat\n1 Loxodon Warhammer\n1 Luminarch Aspirant\n1 Lyra Dawnbringer\n1 Maul of the Skyclaves\n1 Metalwork Colossus\n1 Mind Stone\n1 Mondrak, Glory Dominus\n1 Myr Battlesphere\n1 Myr Enforcer\n1 Nettlecyst\n1 Nykthos, Shrine to Nyx\n1 Palladium Myr\n1 Path to Exile\n1 Pearl Medallion\n24 Plains\n1 Platoon Dispenser\n1 Salvation Engine\n1 Serra Ascendant\n1 Signal Pest\n1 Smothering Tithe\n1 Sol Ring\n1 Steel Overseer\n1 Stoneforge Mystic\n1 Sun Titan\n1 Swiftfoot Boots\n1 Sword of Fire and Ice\n1 Swords to Plowshares\n1 Tempered Steel\n1 The Eternal Wanderer\n1 The Seriema\n1 Thran Dynamo\n1 Triplicate Titan\n1 Urza's Saga\n1 Walking Ballista\n1 Welcoming Vampire\n1 Windbrisk Heights\n1 Worn Powerstone\n1 Wurmcoil Engine\n\n1 Sundial, Dawn Tyrant" },
    { key: 'caelorna2', name: "Caelorna, Coral Tyrant (v2)", colors: ['U'], desc: "Version 2, mono-blue sea monsters: hold the ground with Caelorna's 8 toughness, ramp with rocks, then Krakens and Leviathans, extra turns, stolen and copied creatures and Cyclonic Rift", checked: '2026-12-25', style: 'midrange', text: "1 Academy Ruins\n1 Alrund's Epiphany\n1 Ancient Tomb\n1 Arcane Signet\n1 Archmage Emeritus\n1 Batterskull\n1 Brinelin, the Moon Kraken\n1 Buster Sword\n1 Capture of Jingzhou\n1 Castle Vantress\n1 Chasm Skulker\n1 Clever Impersonator\n1 Coastal Piracy\n1 Consecrated Sphinx\n1 Counterspell\n1 Cryptic Command\n1 Cyclonic Rift\n1 Deepglow Skate\n1 Elder Deep-Fiend\n1 Extraplanar Lens\n1 Fellwar Stone\n1 Gilded Lotus\n1 Hedron Archive\n1 Helm of the Host\n1 Hullbreaker Horror\n23 Island\n1 Karn's Temporal Sundering\n1 Lorthos, the Tidemaker\n1 Mana Drain\n1 Master of Etherium\n1 Mechanized Production\n1 Minamo, School at Water's Edge\n1 Mind Flayer\n1 Mind Stone\n1 Murmuring Mystic\n1 Myriad Landscape\n1 Mystic Sanctuary\n1 Nexus of Fate\n1 Nezahal, Primal Tide\n1 Nykthos, Shrine to Nyx\n1 Nyx Lotus\n1 Ominous Seas\n1 Opt\n1 Otawara, Soaring City\n1 Pearl Lake Ancient\n1 Peregrine Drake\n1 Propaganda\n1 Pull from Tomorrow\n1 Reconnaissance Mission\n1 Reliquary Tower\n1 Rhystic Study\n1 Rite of Replication\n1 Rogue's Passage\n1 Roil Elemental\n1 Shark Typhoon\n1 Sky Diamond\n1 Slinn Voda, the Rising Deep\n1 Sol Ring\n1 Sower of Temptation\n1 Spark Double\n1 Sphinx of the Second Sun\n1 Steel Hellkite\n1 Stunt Double\n1 Sublime Epiphany\n1 Summon: Leviathan\n1 Swan Song\n1 Sword of Fire and Ice\n1 Tempest Djinn\n1 Temporal Mastery\n1 Thassa, Deep-Dwelling\n1 Thassa, God of the Sea\n1 The Unagi of Kyoshi Island\n1 Thought Vessel\n1 Thran Dynamo\n1 Time Warp\n1 Treachery\n1 Worn Powerstone\n\n1 Caelorna, Coral Tyrant" },
];
function verifiedDecksHTML(onclick, pressedKey, ctx = 'ready') {
    return dgView(ctx, () => VERIFIED_DECKS.map(v => ({ colors: v.colors, kind: dgVerifiedKind(v), html: `<button type="button" class="opp" aria-pressed="${pressedKey === v.key}" onclick="${onclick}('${v.key}')">
        <strong>${v.colors.map(c => `<span class="pip ${c}"></span>`).join('')} ${esc(v.name)}</strong>${dgBadge(dgVerifiedKind(v))}<small>${esc(v.desc)}</small></button>` })), { grid: true });
}
async function makeVerifiedStarter(key) {
    const v = VERIFIED_DECKS.find(x => x.key === key);
    const status = $('starterStatus');
    if (status) status.innerHTML = '<span class="loading">Building the deck from live card data...</span>';
    try {
        const gen = await listToOppDeck(v.text, 'commander');
        const deck = generatedToDeck(gen, `${v.name} (starter)`); deck.srcKey = v.key;
        profile.decks.push(deck);
        saveProfile();
        closeModal();
        toast(`Added "${deck.name}" to your decks.`);
        renderDeckPicker();
        renderPlayView();
    } catch (e) {
        console.error(e);
        if (status) status.innerHTML = `<span class="warn">Couldn't build that deck: ${esc(e.message)}</span>`;
    }
}
async function starterPicker() {
    let cmdOptions = '<option disabled>Loading trending commanders...</option>';
    showModal(`<h2>🎁 Starter decks</h2>
        <p class="note">Ready-made decks to play right away. They don't use your collection.</p>
        <div style="text-align:left; margin-top:12px;"><h3 style="font-size:1rem;">✅ Fully working Commander decks</h3>
            <p class="note" style="margin-bottom:6px;">Every card in these decks is automated and was checked one by one.</p>
            ${verifiedDecksHTML('makeVerifiedStarter', null, 'starter')}</div>
        <div class="grid-2" style="text-align:left; margin-top:12px;">
            <div><h3 style="font-size:1rem;">Modern (60 cards)</h3>
                <select id="starterTheme" style="width:100%; margin:6px 0;">${MODERN_THEMES.map(t => `<option value="${t.key}">${esc(t.name)} - ${esc(t.desc)}</option>`).join('')}</select>
                <button class="btn primary" onclick="makeStarter('modern')">Build this deck</button></div>
            <div><h3 style="font-size:1rem;">Commander (100 cards)</h3>
                <select id="starterCmd" style="width:100%; margin:6px 0;">${cmdOptions}</select>
                <button class="btn primary" onclick="makeStarter('commander')">Build this deck</button>
                <div class="note" style="margin-top:4px;">This week's trending commanders on EDHREC, with their average deck.</div></div>
        </div>
        <div id="starterStatus" class="note" style="margin-top:10px;"></div>
        <div class="row" style="justify-content:center; margin-top:12px;"><button class="btn" onclick="closeModal()">Close</button></div>`);
    try {
        const list = await loadTrendingCommanders();
        if ($('starterCmd')) $('starterCmd').innerHTML = list.map(c => `<option value="${esc(c.slug)}">${esc(c.name)}</option>`).join('');
    } catch (e) {
        if ($('starterCmd')) $('starterCmd').innerHTML = '<option disabled>EDHREC is unavailable right now</option>';
    }
}

async function makeStarter(format) {
    const status = $('starterStatus');
    status.innerHTML = '<span class="loading">Building the deck from live card data...</span>';
    try {
        let deck;
        if (format === 'modern') {
            const theme = MODERN_THEMES.find(t => t.key === $('starterTheme').value);
            deck = generatedToDeck(await buildThemeDeck(theme), `${theme.name} (starter)`);
        } else {
            const slug = $('starterCmd').value;
            const gen = await buildCommanderDeck(slug);
            deck = generatedToDeck(gen, `${gen.name} (starter)`);
        }
        profile.decks.push(deck);
        saveProfile();
        closeModal();
        toast(`Added "${deck.name}" to your decks.`);
        renderDeckPicker();
        renderPlayView();
    } catch (e) {
        console.error(e);
        status.innerHTML = `<span class="warn">Couldn't build that deck: ${esc(e.message)}</span>`;
    }
}

function showModal(html) { $('modalHost').innerHTML = `<div class="modal"><div class="box" role="dialog">${html}</div></div>`; }
function closeModal() { $('modalHost').innerHTML = ''; }

// ---------------------------------------------------------------------
// Play setup
// ---------------------------------------------------------------------
let chosenOpponent = null;
// How many players at the table (Commander decks only): 2 = a duel, 3 or 4 = a free-for-all pod against random playable decks
let podSize = Number(store.get('podSize', 2)) || 2;
function setPodSize(n) { podSize = n; store.set('podSize', n); if (n > 2 && !chosenOpponent) chosenOpponent = { type: 'random', fmt: 'commander', name: 'Random playable deck' }; renderOpponents(); }
function podChipsHTML(deck) {
    if (deck.format !== 'commander') return '';
    return `<div class="chips" style="margin:0 0 10px;" role="group" aria-label="Players at the table"><span class="note" style="align-self:center;">Table:</span>${[[2, '⚔️ 1 vs 1'], [3, '👥 3 players'], [4, '👥 4 players']].map(([n, t]) => `<button type="button" class="chip${podSize === n ? ' on' : ''}" onclick="setPodSize(${n})">${t}</button>`).join('')}</div>${podSize > 2 ? `<p class="note" style="margin-bottom:10px;">Free-for-all: pick a deck for every seat below; each one is a random playable Commander deck unless you choose. Last player standing wins; 21 damage from one commander knocks a player out.</p>${podSeatPickersHTML(deck)}` : ''}`;
}
// Choose the deck for each extra seat of a pod (2026-11-11, owner: "choose every one of my opponents decks, or randomize them so I always have a choice"). Default is a new random deck every game.
let podSeatPick = store.get('podSeatPick', []) || [];
function setPodSeat(k, v) { podSeatPick[k] = v; store.set('podSeatPick', podSeatPick); renderVs(); }
function podSeatOptions(deck) {
    const groups = savedOpponentGroups(deck);
    return `<option value="random">🎲 Random deck (new every game)</option>
        <optgroup label="✅ Fully working decks">${VERIFIED_DECKS.map(v => `<option value="v|${esc(v.key)}">${esc(v.name || v.key)}</option>`).join('')}</optgroup>
        ${groups.map(g => `<optgroup label="${esc(g.label)}">${g.decks.map(({ d, i }) => `<option value="s|${esc(g.who)}|${i}">${esc(d.name)}</option>`).join('')}</optgroup>`).join('')}`;
}
// Seat 2 (the opponent next to you) works like the other seats (2026-11-11, owner: "make seat 2 work just like seat 3 and 4"): the same drop-down. It sets the same
// chosenOpponent the tabs below set, so "Pick a commander" and "Paste a list" still work and show up here as "Chosen below".
function seat2Value() {
    const o = chosenOpponent;
    if (!o) return 'random';
    if (o.type === 'random') return 'random';
    if (o.type === 'verified') return 'v|' + o.key;
    if (o.type === 'saved') return 's|' + o.who + '|' + o.idx;
    return 'custom';
}
function setSeat2(v) {
    const [kind, a, b] = v.split('|');
    if (kind === 'v') chooseVerifiedOpp(a);
    else if (kind === 's') chooseSavedOpponent(a, Number(b));
    else if (kind === 'random') chooseOpponent({ type: 'random', fmt: 'commander', name: 'Random playable deck' });
}
function podSeatPickersHTML(deck) {
    const opts = podSeatOptions(deck), rows = [];
    const cur2 = seat2Value(), custom = cur2 === 'custom' ? `<option value="custom" selected>✔ Chosen below: ${esc(oppName())}</option>` : '';
    rows.push(`<label class="pod-seat"><span class="note"><b class="seat-no">2</b>Seat 2 (next to you)</span><select aria-label="Deck for seat 2" onchange="setSeat2(this.value)">${custom}${cur2 === 'custom' ? opts : opts.replace(`value="${cur2.replace(/"/g, '&quot;')}"`, `value="${cur2.replace(/"/g, '&quot;')}" selected`)}</select></label>`);
    for (let k = 0; k < podSize - 2; k++) {
        const cur = podSeatPick[k] || 'random';
        rows.push(`<label class="pod-seat"><span class="note"><b class="seat-no">${k + 3}</b>Seat ${k + 3}</span><select aria-label="Deck for seat ${k + 3}" onchange="setPodSeat(${k}, this.value)">${opts.replace(`value="${cur.replace(/"/g, '&quot;')}"`, `value="${cur.replace(/"/g, '&quot;')}" selected`)}</select></label>`);
    }
    return `<div class="pod-seats">${rows.join('')}</div><div class="row" style="margin:0 0 10px;"><button type="button" class="btn small" onclick="podSeatPick = []; store.set('podSeatPick', []); chosenOpponent = { type: 'random', fmt: 'commander', name: 'Random playable deck' }; renderOpponents()">🎲 All random</button></div><p class="note" style="margin:-2px 0 8px;">More ways to choose seat 2 (type a commander, paste a list, saved decks):</p>`;
}
const OPPSEL = { kind: 'all', q: '', tab: '' };
function oppSel(k, v) { OPPSEL[k] = v; renderOpponents(); }
// Step 1 of the Play tab: pick a TYPE of deck (Commander, Modern, Casual, Limited), then one of your decks of that type.
// The hidden #playDeck select still holds the choice (value = index in profile.decks), so the rest of the game reads it as before.
const PLAYSEL = { type: null, q: '', getOpen: false };
const DECK_TYPE_ICONS = { commander: '👑', modern: '⚔️', casual: '🎴', limited: '🃏' };
function playPickType(t) { PLAYSEL.type = t; PLAYSEL.q = ''; const first = profile.decks.findIndex(d => d.format === t); if (first >= 0 && profile.decks[$('playDeck').value] && profile.decks[$('playDeck').value].format !== t) $('playDeck').value = String(first); renderPlayView(); }
function playPickDeck(i) { $('playDeck').value = String(i); renderPlayView(); }
function playDeckSearch(v) { PLAYSEL.q = v; renderPlayView(); const el = $('playDeckQ'); if (el) { el.focus(); el.setSelectionRange(v.length, v.length); } }
const _playArtAsked = new Set();
function renderPlayView() {
    const sel = $('playDeck');
    const prev = sel.value;
    sel.innerHTML = profile.decks.map((d, i) => `<option value="${i}">${esc(d.name)} · ${FORMATS[d.format].name}</option>`).join('');
    if (prev !== '' && profile.decks[prev]) sel.value = prev; else if (profile.decks.length) sel.value = '0';
    const cur = profile.decks[sel.value];
    const counts = {}; profile.decks.forEach(d => { counts[d.format] = (counts[d.format] || 0) + 1; });
    const types = ['commander', 'modern', 'casual', 'limited'].filter(k => counts[k]);
    if (!PLAYSEL.type || !counts[PLAYSEL.type]) PLAYSEL.type = cur ? cur.format : types[0] || null;
    if (cur && cur.format !== PLAYSEL.type) { const i = profile.decks.findIndex(d => d.format === PLAYSEL.type); if (i >= 0) sel.value = String(i); }
    const box = $('deckPick');
    const randomBuild = `<details class="get-deck" style="margin-top:12px;"${PLAYSEL.getOpen ? ' open' : ''} ontoggle="PLAYSEL.getOpen = this.open"><summary>➕ Get a new deck</summary><div class="row" style="margin-top:10px; gap:8px; flex-wrap:wrap; align-items:center;"><button type="button" class="btn" id="randomDeckBtn" onclick="buildRandomPlayerDeck()" title="Builds a new themed Commander deck from a random fully automated commander and adds it to your decks">🎲 Build me a random Commander deck</button><span class="note" id="randomDeckNote" style="margin:0;">A random commander and deck, saved to your decks. Uses the theme picked under Surprise me.</span></div>
        <div class="row" style="margin-top:10px; gap:8px; flex-wrap:wrap; align-items:center;"><input type="search" id="topCmdFind" list="topCmdSuggest" placeholder="Type a fully automated commander" aria-label="Commander for a top-played deck" oninput="suggestTopCommanders(this.value)" onkeydown="if (event.key === 'Enter') buildTopPlayerDeck()" style="flex:1 1 220px;"><datalist id="topCmdSuggest"></datalist><button type="button" class="btn" id="topDeckBtn" onclick="buildTopPlayerDeck()" title="Builds EDHREC's most-played version of this commander's deck, using only fully automated cards, and adds it to your decks">🏆 Build its top-played deck</button></div><div class="note" id="topDeckNote" style="margin-top:4px;">Type a commander (only fully automated ones are suggested): you get the deck EDHREC players play most, saved to your decks.</div></details>`;
    if (!profile.decks.length) box.innerHTML = `<p class="note">No decks yet.</p>${randomBuild}`;
    else {
        const q = PLAYSEL.q.trim().toLowerCase();
        const lane = PLAYSEL.lane || 'all';
        const byFmt = profile.decks.map((d, i) => [d, i]).filter(([d]) => d.format === PLAYSEL.type && (!q || d.name.toLowerCase().includes(q)));
        const isPreconDeck = d => typeof dgDeckKind === 'function' ? dgDeckKind(d) !== 'yours' : !!d.starter;
        const nPrecon = byFmt.filter(([d]) => isPreconDeck(d)).length;
        const nCustom = byFmt.length - nPrecon;
        const mine = lane === 'precon' ? byFmt.filter(([d]) => isPreconDeck(d))
            : lane === 'custom' ? byFmt.filter(([d]) => !isPreconDeck(d))
            : byFmt;
        const chosen = Number(sel.value);
        // Lazily hydrate cover-card art for decks whose commander/lead card isn't cached yet
        const needArt = [];
        mine.forEach(([d]) => {
            const lead = d.commander || Object.keys(d.cards || {})[0];
            if (lead && !CARDS.get(lead) && !_playArtAsked.has(lead)) { _playArtAsked.add(lead); needArt.push(lead); }
        });
        if (needArt.length && typeof cardsByIds === 'function') {
            cardsByIds(needArt.slice(0, 24)).then(() => { if ($('view-play') && !$('view-play').classList.contains('hidden')) renderPlayView(); }).catch(() => {});
        }
        const tileOf = ([d, i]) => {
            const pr = deckProblems(d);
            const ci = deckTileColors(d);
            const art = playDeckArt(d);
            const cmdr = d.commander && CARDS.get(d.commander);
            const isSel = i === chosen;
            const bar = ci.length ? (ci.length === 1 ? `var(--mana-${ci[0]})` : `linear-gradient(90deg, ${ci.map(c => `var(--mana-${c})`).join(', ')})`) : 'var(--mana-C)';
            const artLayer = art ? `<span class="dk-art" style="background-image:url('${esc(art)}')" aria-hidden="true"></span>` : `<span class="dk-art dk-art-fallback" aria-hidden="true"></span>`;
            const sup = typeof deckSupportSummary === 'function' ? deckSupportSummary(d) : null;
            const supTag = sup && sup.total ? (sup.pct < 100 ? ` · ${sup.pct}% Auto` : ' · 100% Auto') : '';
            return `<button type="button" class="opp dk dk-card${pr.length ? ' fix' : ''}${isSel ? ' is-sel' : ''}" style="--dk:${bar}" aria-pressed="${isSel}" onclick="playPickDeck(${i})">${artLayer}<span class="dk-top"><span class="dk-badges">${dgBadge(dgDeckKind(d))}</span>${isSel ? '<span class="dk-sel-pill">✓ Selected</span>' : ''}</span><span class="dk-body"><strong>${esc(d.name)}</strong>${cmdr && cmdr.name !== d.name ? `<span class="dk-cmdr">${esc(cmdr.name)}</span>` : ''}<span class="dk-meta"><span class="dk-pips" aria-label="Colors: ${ci.join('') || 'colorless'}">${(ci.length ? ci : ['C']).map(c => `<i style="background:var(--mana-${c})"></i>`).join('')}</span><small>${deckCount(d)} cards${pr.length ? ` · ⚠ ${pr.length} to fix` : supTag || ' · ✓ Ready'}</small></span></span></button>`;
        };
        const laneBar = (nPrecon > 0 && nCustom > 0) ? `<div class="chips" style="margin:0 0 10px;" role="group" aria-label="Precons vs Custom Decks">
            <button type="button" class="chip${lane === 'all' ? ' on' : ''}" onclick="PLAYSEL.lane='all'; renderPlayView()">All (${byFmt.length})</button>
            <button type="button" class="chip${lane === 'precon' ? ' on' : ''}" onclick="PLAYSEL.lane='precon'; renderPlayView()">📚 Precons &amp; Starters (${nPrecon})</button>
            <button type="button" class="chip${lane === 'custom' ? ' on' : ''}" onclick="PLAYSEL.lane='custom'; renderPlayView()">🛠️ Your Custom Decks (${nCustom})</button>
        </div>` : '';
        const curSup = cur && typeof deckSupportSummary === 'function' ? deckSupportSummary(cur) : null;
        const curMiss = curSup ? (curSup.none.length + curSup.partial.length) : 0;
        const reqRow = cur && curMiss > 0
            ? `<div class="row" style="margin-top:8px; justify-content:space-between; align-items:center; gap:8px; padding:7px 10px; border:1px solid var(--border); border-radius:8px; background:var(--bg-inset);"><span class="note" style="margin:0;"><strong>${esc(cur.name)}</strong> is ${curSup.pct}% automated (${curMiss} card${curMiss === 1 ? '' : 's'} partly/not yet supported).</span><button type="button" class="btn small gold" onclick="reportDeckSupportPanel(profile.decks[Number($('playDeck').value)])">🛠️ Request Card Support</button></div>`
            : '';
        box.innerHTML = `<div class="chips" style="margin:0 0 8px;" role="group" aria-label="Deck type">${types.map(k => `<button type="button" class="chip${PLAYSEL.type === k ? ' on' : ''}" aria-pressed="${PLAYSEL.type === k}" onclick="playPickType('${k}')">${DECK_TYPE_ICONS[k] || ''} ${esc(FORMATS[k].name)} (${counts[k]})</button>`).join('')}</div>
            ${laneBar}
            ${counts[PLAYSEL.type] > 6 ? `<input type="search" id="playDeckQ" value="${esc(PLAYSEL.q)}" placeholder="Find one of your ${esc(FORMATS[PLAYSEL.type].name)} decks" aria-label="Find a deck" oninput="playDeckSearch(this.value)" style="width:100%; margin-bottom:10px;">` : ''}
            ${PLAYSEL.type === 'commander' && mine.length > 12 ? dgView('play', () => mine.map(([d, i]) => ({ colors: deckTileColors(d), kind: dgDeckKind(d), html: tileOf([d, i]) })), { grid: true, gridClass: 'deck-pick' }) : `<div class="opp-grid deck-pick">${mine.map(tileOf).join('') || '<p class="note">No deck matches.</p>'}</div>`}${reqRow}${randomBuild}`;
    }
    $('oppHead').innerHTML = `<span class="step-n">2</span> Your opponent${cur ? ` <small>${esc(FORMATS[PLAYSEL.type].name)} decks, so it's a fair match</small>` : ''}`;
    renderOpponents();
}

// ---- The opponent picker (cleaned up 2026-10-26, owner's request): one tab at a time instead of one long stack ----
const OPP_TABS = {
    commander: [['surprise', '🎲 Surprise me'], ['cmd', '👑 Pick a commander'], ['ready', '✅ Ready decks'], ['saved', '📚 Saved decks'], ['paste', '📋 Paste a list']],
    modern: [['surprise', '🎲 Surprise me'], ['themes', '🎨 Themed decks'], ['saved', '📚 Saved decks'], ['paste', '📋 Paste a list']],
    casual: [['precon', '📦 Precons'], ['saved', '📚 Saved decks'], ['paste', '📋 Paste a list']]
};
function oppTabKey(deck) { const tabs = OPP_TABS[deck.format === 'limited' ? 'casual' : deck.format]; return tabs.some(t => t[0] === OPPSEL.tab) ? OPPSEL.tab : tabs[0][0]; }
function setOppTab(k) { OPPSEL.tab = k; renderOpponents(); }
// Every saved deck of the same format that could be the opponent: yours first, then the other players' on this device
function savedOpponentGroups(deck) {
    const groups = [{ who: accounts.current, label: 'Your decks', decks: profile.decks.map((d, i) => ({ d, i })).filter(x => x.d.format === deck.format) }];
    accounts.list.filter(n => n !== accounts.current).forEach(n => {
        const prof = store.get(`profile:${n}`, null);
        groups.push({ who: n, label: `${n}'s decks`, decks: ((prof && prof.decks) || []).map((d, i) => ({ d, i })).filter(x => x.d.format === deck.format) });
    });
    return groups.filter(g => g.decks.length);
}
function savedOppHTML(deck) {
    const groups = savedOpponentGroups(deck);
    if (!groups.length) return `<p class="note">You have no other saved ${esc(FORMATS[deck.format].name)} decks yet. Build one in Collection &amp; Decks, or add it with "Get a new deck" above.</p>`;
    return `<p class="note" style="margin-bottom:8px;">Any saved ${esc(FORMATS[deck.format].name)} deck, yours or another player's on this device. The computer plays it; cards the game can't run yet become basic lands of its colors.</p>` + groups.map(g => `<h3 class="opp-h">${esc(g.label)}</h3><div class="opp-grid">${g.decks.map(({ d, i }) => {
        const on = chosenOpponent && chosenOpponent.type === 'saved' && chosenOpponent.who === g.who && chosenOpponent.idx === i;
        const cmdr = d.commander && CARDS.get(d.commander);
        return `<button type="button" class="opp" aria-pressed="${!!on}" onclick="chooseSavedOpponent(${JSON.stringify(g.who).replace(/"/g, '&quot;')}, ${i})"><strong>${esc(d.name)}</strong><small>${cmdr ? `${esc(cmdr.name)} · ` : ''}${deckCount(d)} cards</small></button>`;
    }).join('')}</div>`).join('');
}
function chooseSavedOpponent(who, idx) {
    const prof = who === accounts.current ? profile : store.get(`profile:${who}`, null), d = prof && prof.decks[idx];
    if (!d) return;
    chooseOpponent({ type: 'saved', who, idx, fmt: d.format, name: d.name });
}
// A saved deck as an opponent: the same shape as a pasted list; cards the game can't cast become basics of its colors
async function savedToOppDeck(who, idx) {
    const prof = who === accounts.current ? profile : store.get(`profile:${who}`, null), d = prof && prof.decks[idx];
    if (!d) throw new Error('That deck is gone.');
    await loadBasics();
    await cardsByIds([...Object.keys(d.cards), d.commander, d.commander2].filter(Boolean));
    const commander = d.commander ? CARDS.get(d.commander) : null, commander2 = d.commander2 ? CARDS.get(d.commander2) : null;
    const ci = (commander ? [...new Set([...commander.ci, ...(commander2 ? commander2.ci : [])])] : [...new Set(Object.keys(d.cards).map(id => CARDS.get(id)).filter(Boolean).flatMap(c => c.ci))]).filter(c => BASIC_IDS[c]);
    const entries = []; let swapped = 0;
    Object.entries(d.cards).forEach(([id, n]) => {
        const card = CARDS.get(id);
        if (!card) { swapped += n; return; }
        if (rulesFor(card).support === 'none' && !isBasic(card)) { swapped += n; return; }
        entries.push({ card, n });
    });
    for (let i = 0; i < swapped; i++) {
        const id = BASIC_IDS[ci.length ? ci[i % ci.length] : 'W'];
        const e = entries.find(x => x.card.id === id);
        if (e) e.n++; else entries.push({ card: CARDS.get(id), n: 1 });
    }
    return { name: d.name, format: d.format, commander, commander2, entries, swapped, source: `${who}'s saved deck${swapped ? `, ${swapped} cards swapped for lands` : ''}` };
}
function oppName() {
    const o = chosenOpponent;
    if (!o) return '';
    return o.name || (o.type === 'random' ? 'Random playable deck' : o.type === 'theme' ? (MODERN_THEMES.find(t => t.key === o.key) || {}).name : o.type === 'verified' ? (VERIFIED_DECKS.find(v => v.key === o.key) || {}).name : o.key) || o.type;
}
function oppChosenLine() {
    if (!chosenOpponent) return '<div class="note" style="margin-bottom:8px;">No opponent picked yet.</div>';
    return `<div class="note" style="margin-bottom:8px;">Opponent: <strong>${esc(oppName())}</strong></div>`;
}
// The "you vs them" strip above the Start button (2026-11-10, game-style Play tab)
// A deck's colors for its tile on the Play tab: the commanders' identity, else the colors of the cards the game already knows
function deckTileColors(d) {
    try {
        const cmds = [d.commander, d.commander2].map(id => id && CARDS.get(id)).filter(Boolean);
        const from = cmds.length ? cmds : Object.keys(d.cards || {}).map(id => CARDS.get(id)).filter(Boolean);
        const set = new Set(from.flatMap(c => c.ci || []));
        return ['W', 'U', 'B', 'R', 'G'].filter(c => set.has(c));
    } catch (e) { return []; }
}
// What a seat's pick is called on the "who is playing" strip
function seatPickLabel(v) {
    const [kind, a, b] = String(v || 'random').split('|');
    if (kind === 'v') { const x = VERIFIED_DECKS.find(y => y.key === a); return x ? x.name : 'Deck'; }
    if (kind === 's') { const prof = a === accounts.current ? profile : store.get(`profile:${a}`, null), d = prof && prof.decks[Number(b)]; return d ? d.name : 'Saved deck'; }
    return '🎲 Random deck';
}
function playDeckArt(d) {
    if (!d) return '';
    const c = (d.commander && CARDS.get(d.commander)) || Object.keys(d.cards || {}).map(id => CARDS.get(id)).find(x => x && (x.imgS || x.img));
    return c ? (c.imgS || c.img || '') : '';
}
function playQuickMatch() {
    const deck = profile.decks[$('playDeck').value];
    if (!deck) return;
    const fmt = deck.format === 'commander' ? 'commander' : 'modern';
    chooseOpponent({ type: 'random', fmt, name: 'Random playable deck' });
    startMatch();
}
function renderVs() {
    const el = $('vsStrip'); if (!el) return;
    const deck = profile.decks[$('playDeck').value], opp = chosenOpponent ? oppName() : '';
    const pod = deck && deck.format === 'commander' && podSize > 2;
    const ci = deck ? deckTileColors(deck) : [];
    const art = playDeckArt(deck);
    const pips = ci.length ? `<span class="dk-pips">${ci.map(c => `<i style="background:var(--mana-${c})"></i>`).join('')}</span>` : '';
    const fmtInfo = deck ? `${FORMATS[deck.format].name} · ${deckCount(deck)} cards · ${deck.format === 'commander' ? '40' : '20'} life` : 'Pick or build a deck to begin';
    const side = (label, name, sub, empty, cls, thumb) =>
        `<div class="vs-side${empty ? ' empty' : ''}${cls || ''}">${thumb ? `<img class="vs-thumb" src="${thumb}" alt="">` : ''}<div class="vs-txt"><small>${label}</small><strong>${name}</strong>${sub ? `<span class="vs-sub">${sub}</span>` : ''}</div></div>`;
    const seat2 = opp ? (chosenOpponent.type === 'random' ? '🎲 Random playable deck' : esc(opp)) : 'Pick an opponent on the left';
    el.classList.toggle('pod', !!pod);
    setHTML(el, pod
        ? `${side('Your Deck', esc(deck.name), `${pips} ${esc(fmtInfo)}`, false, ' me', art)}<div class="vs-x">VS · ${podSize}P POD</div><div class="vs-foes">${side('Seat 2', seat2, '', !opp)}${Array.from({ length: podSize - 2 }, (x, k) => side(`Seat ${k + 3}`, esc(seatPickLabel(podSeatPick[k])), '', false)).join('')}</div>`
        : `${side('Your Deck', deck ? esc(deck.name) : 'No deck yet', `${pips} ${esc(fmtInfo)}`, !deck, ' me', art)}<div class="vs-x">VS</div>${side('Opponent', opp ? (chosenOpponent.type === 'random' ? '🎲 Random playable deck' : esc(opp)) : 'Pick an opponent on the left', opp ? (deck && deck.format === 'commander' ? 'AI Commander opponent' : 'AI opponent') : '', !opp)}`);
    const isReady = !!(deck && chosenOpponent);
    $('startBtn').classList.toggle('ready', isReady);
    const st = $('pbStatus');
    if (st) {
        st.textContent = isReady ? (pod ? `✓ ${podSize}P Pod Ready` : '✓ Match Ready') : (deck ? 'Pick Opponent' : 'Need Deck');
        st.classList.toggle('on', isReady);
    }
    const qb = $('pbQuickBtn');
    if (qb) qb.classList.toggle('hidden', !deck || isReady || (deck.format !== 'commander' && deck.format !== 'modern'));
    const mg = $('playMobGo');
    if (mg) {
        if (!deck) { mg.classList.add('hidden'); mg.innerHTML = ''; }
        else {
            mg.classList.remove('hidden');
            const oppLbl = opp ? (chosenOpponent.type === 'random' ? '🎲 Random opponent' : esc(opp)) : (deck.format === 'commander' || deck.format === 'modern' ? 'Tap Quick Match or pick foe' : 'Pick an opponent below');
            const btn = isReady
                ? `<button type="button" class="btn primary" onclick="startMatch()">⚔️ Start</button>`
                : (deck.format === 'commander' || deck.format === 'modern'
                    ? `<button type="button" class="btn primary" onclick="playQuickMatch()">🎲 Quick Match</button>`
                    : `<button type="button" class="btn" onclick="const o=$('oppHead'); if(o) o.scrollIntoView({behavior:'smooth'});">Pick Foe</button>`);
            mg.innerHTML = `<div class="pmg-txt"><strong>${esc(deck.name)}</strong><small>${pod ? `${podSize}P Pod · ` : ''}${oppLbl}</small></div>${btn}`;
        }
    }
}
async function renderOpponents() {
    const deck = profile.decks[$('playDeck').value];
    const list = $('oppList');
    $('startBtn').disabled = !deck;
    if (!deck) {
        renderVs();
        $('playDeckNote').innerHTML = '';
        list.innerHTML = '<p class="note">Make a deck first: build one in Collection &amp; Decks, or <button class="btn small gold" onclick="starterPicker()">🎁 get a starter deck</button>.</p>';
        return;
    }
    const probs = deckProblems(deck);
    $('playDeckNote').innerHTML = probs.length ? `<span class="warn">⚠ ${esc(probs[0])}${probs.length > 1 ? ` (+${probs.length - 1} more)` : ''}</span>` : '<span class="ok">✓ Ready</span>';
    const pasted = chosenOpponent && chosenOpponent.type === 'list' ? `<div class="opp-custom"><button type="button" class="opp" aria-pressed="true" onclick="pasteOpponentDialog()"><strong>📋 ${esc(chosenOpponent.name)}</strong><small>Your pasted list${chosenOpponent.gen.swapped ? ` · ${chosenOpponent.gen.swapped} cards swapped for lands` : ''} · tap to change</small></button></div>` : '';
    const pasteBtn = `<button type="button" class="btn small" onclick="pasteOpponentDialog()">📋 Face a pasted decklist (Moxfield)</button>`;
    const fmtKey = deck.format === 'limited' ? 'casual' : deck.format;
    const tab = oppTabKey(deck);
    const head = `${deck.format === 'commander' ? podChipsHTML(deck) : ''}<div class="chips" style="margin:0 0 8px;" role="tablist" aria-label="Where the opponent's deck comes from">${OPP_TABS[fmtKey].map(t => `<button type="button" class="chip${tab === t[0] ? ' on' : ''}" role="tab" aria-selected="${tab === t[0]}" onclick="setOppTab('${t[0]}')">${t[1]}</button>`).join('')}</div>${oppChosenLine()}`;
    const set = html => { list.innerHTML = head + html; };
    const stillHere = () => $('playDeck').value === String(profile.decks.indexOf(deck)) && oppTabKey(deck) === tab;
    if (tab === 'saved') set(savedOppHTML(deck));
    else if (tab === 'paste') set(`<p class="note" style="margin-bottom:8px;">Paste any list (Moxfield, MTGA or plain text) and the computer plays it.</p>${pasted}<div class="row">${pasteBtn}</div>`);
    else if (tab === 'surprise') set(`${randomOppHTML(deck.format === 'commander' ? 'commander' : 'modern')}`);
    else if (tab === 'themes') {
        set(`<p class="note" style="margin-bottom:8px;">Themed decks built live from Scryfall: the most-played Modern-legal cards for each theme that the game can run (not tournament lists).</p>
            <div class="opp-grid">${MODERN_THEMES.map(t => `<button type="button" class="opp" aria-pressed="${chosenOpponent && chosenOpponent.key === t.key}" onclick="chooseOpponent({ type: 'theme', key: '${t.key}' })">
                <strong>${t.colors.map(c => `<span class="pip ${c}"></span>`).join('')} ${esc(t.name)}</strong><small>${esc(t.desc)}</small></button>`).join('')}</div>`);
    } else if (tab === 'ready') set(verifiedOppHTML());
    else if (tab === 'precon') {
        set('<div class="loading">Loading precons...</div>');
        try {
            const pl = await loadPreconList(); await loadPreconReady(); const nm = await setNames();
            if (!stillHere()) return;
            const q = OPPSEL.q.trim().toLowerCase();
            const kinds = PRECON_GROUPS.filter(g => pl.some(p => p.type === g[0] && preconIsReady(p)));
            const shown = pl.filter(p => preconIsReady(p) && (OPPSEL.kind === 'all' || p.type === OPPSEL.kind) && (!q || `${p.name} ${nm[(p.code || '').toUpperCase()] || ''}`.toLowerCase().includes(q)));
            set(`<p class="note" style="margin-bottom:8px;">Precons the game plays in full, the same kind of ${esc(FORMATS[deck.format].name)} game as yours. Pick a type, then a deck.</p>
                <div class="chips" style="margin:0 0 8px;"><button type="button" class="chip${OPPSEL.kind === 'all' ? ' on' : ''}" onclick="oppSel('kind','all')">All</button>${kinds.map(g => `<button type="button" class="chip${OPPSEL.kind === g[0] ? ' on' : ''}" onclick="oppSel('kind','${g[0]}')">${esc(g[1])}</button>`).join('')}</div>
                <input type="search" id="oppQ" value="${esc(OPPSEL.q)}" placeholder="Find a precon" aria-label="Find a precon" oninput="oppSel('q', this.value)" style="width:100%; margin-bottom:8px;">
                <div class="opp-grid" style="max-height:420px; overflow-y:auto;">${shown.map(p => `<button type="button" class="opp" aria-pressed="${chosenOpponent && chosenOpponent.type === 'precon' && chosenOpponent.key === p.file}" onclick="chooseOpponent({ type: 'precon', key: '${esc(p.file)}', name: '${esc(p.name).replace(/'/g, "\\'")}' })"><strong>${esc(p.name)}</strong><small>${esc(nm[(p.code || '').toUpperCase()] || p.code || '')} · ${esc((p.date || '').slice(0, 4))} · ${esc(p.type)}</small></button>`).join('') || '<p class="note">No precon matches.</p>'}</div>`);
            if (OPPSEL.q) { const el = $('oppQ'); if (el) { el.focus(); el.setSelectionRange(OPPSEL.q.length, OPPSEL.q.length); } }
        } catch (e) { set(`<p class="warn">${esc(e.message)}</p>`); }
    } else if (tab === 'cmd') {
        set('<div class="loading">Loading this week\'s trending commanders from EDHREC...</div>');
        const finder = `<div class="row" style="margin-bottom:6px;"><input type="search" id="cmdFind" list="cmdSuggest" placeholder="Type a commander's name" aria-label="Commander to face" oninput="suggestCommanders(this.value)" onkeydown="if (event.key === 'Enter') faceCommander()" style="flex:1 1 220px;"><datalist id="cmdSuggest"></datalist>
                <button class="btn" onclick="faceCommander()">👑 Face this commander</button><button class="btn" onclick="faceCommander(true)" title="A different deck every time, drawn from the cards EDHREC players use with this commander">🎲 Random build</button></div>
                <div class="note" id="cmdFindNote" style="margin-bottom:8px;">Any commander EDHREC has decks for: "Face" plays its average deck, "Random build" draws a new deck from the cards EDHREC players use with it.</div>`;
        try {
            const cmds = await loadTrendingCommanders();
            if (!stillHere()) return;
            const custom = chosenOpponent && chosenOpponent.type === 'commander' && !cmds.some(c => c.slug === chosenOpponent.key) ? `<div class="opp-custom"><button type="button" class="opp" aria-pressed="true"><strong>👑 ${esc(chosenOpponent.name || chosenOpponent.key)}</strong><small>EDHREC average deck</small></button></div>` : '';
            set(`${finder}${custom}
                <h3 class="opp-h">Trending this week</h3>
                <p class="note" style="margin-bottom:8px;">This week's trending commanders on EDHREC, each playing its EDHREC average deck (cards the game can't run yet are swapped for basic lands).</p>
                <div class="opp-grid">${cmds.map(c => `<button type="button" class="opp" aria-pressed="${chosenOpponent && chosenOpponent.key === c.slug}" onclick="chooseOpponent({ type: 'commander', key: '${esc(c.slug)}' })">
                    <strong>👑 ${esc(c.name)}</strong><small>${c.decks ? `${c.decks.toLocaleString()} decks on EDHREC` : ''}</small></button>`).join('')}</div>`);
        } catch (e) {
            if (stillHere()) set(`${finder}<p class="warn">EDHREC is unavailable right now, so its trending commanders aren't listed. Try again later.</p>`);
        }
    }
    const oppIsCmd = chosenOpponent && (chosenOpponent.type === 'commander' || chosenOpponent.type === 'verified' || (chosenOpponent.type === 'random' && chosenOpponent.fmt === 'commander') || (chosenOpponent.type === 'list' && chosenOpponent.gen.format === 'commander') || (chosenOpponent.type === 'saved' && chosenOpponent.fmt === 'commander'));
    if (chosenOpponent && (deck.format === 'commander') !== !!oppIsCmd) chosenOpponent = null;
    if (chosenOpponent && ((chosenOpponent.type === 'precon') !== (deck.format === 'casual' || deck.format === 'limited') && chosenOpponent.type !== 'list' && chosenOpponent.type !== 'saved')) chosenOpponent = null;
    if (chosenOpponent && chosenOpponent.type === 'saved' && chosenOpponent.fmt !== deck.format) chosenOpponent = null;
    if (chosenOpponent && chosenOpponent.type === 'theme' && deck.format !== 'modern') chosenOpponent = null;
    $('startNote').textContent = chosenOpponent ? '' : 'Pick an opponent.';
    renderVs();
}
// One tap: a random fully automated commander with a themed random deck (the "Surprise me" opponent), and the game starts
function playRandomCommander() {
    chooseOpponent({ type: 'random', fmt: 'commander', name: 'Random playable deck' });
    startMatch();
}
function randomOppHTML(fmt) {
    const on = chosenOpponent && chosenOpponent.type === 'random' && chosenOpponent.fmt === fmt;
    return `<h3 class="opp-h">🎲 Surprise me</h3><div class="opp-grid" style="margin-bottom:12px;"><button type="button" class="opp" aria-pressed="${!!on}" onclick="chooseOpponent({ type: 'random', fmt: '${fmt}', name: 'Random playable deck' })"><strong>🎲 A random playable ${fmt === 'commander' ? 'Commander' : 'Modern'} deck</strong><small>${fmt === 'commander' ? 'A random commander and a shuffle of the popular cards in its colors' : 'Two random colors and popular cards in them'}. Every card is fully automated; a new deck each game.</small></button></div>${fmt === 'commander' ? randomThemeSelectHTML() : ''}`;
}
function verifiedOppHTML() {
    return `<h3 class="opp-h">✅ Fully working decks</h3><p class="note" style="margin-bottom:8px;">Every card in these decks is automated and was checked one by one.</p>${verifiedDecksHTML('chooseVerifiedOpp', chosenOpponent && chosenOpponent.type === 'verified' ? chosenOpponent.key : null)}`;
}
function chooseVerifiedOpp(key) { chooseOpponent({ type: 'verified', key, name: VERIFIED_DECKS.find(v => v.key === key).name }); }
function chooseOpponent(o) {
    chosenOpponent = o;
    renderOpponents();
}


// Sandbox Play tab (owner, 2026-10-24): build a new random themed Commander deck for yourself, saved to your decks, to try a new commander.
// Suggestions for the top-played deck box: commanders the game fully automates
let topSuggestTimer = null;
function suggestTopCommanders(q) {
    clearTimeout(topSuggestTimer);
    if (q.trim().length < 2) return;
    topSuggestTimer = setTimeout(async () => {
        try {
            const cards = await searchCards(`is:commander game:paper ${q}`, 2, 'edhrec');
            const names = cards.filter(c => isFullAuto(c) && canBeCommander(c)).slice(0, 12).map(c => c.name);
            if ($('topCmdSuggest')) $('topCmdSuggest').innerHTML = names.map(n => `<option value="${esc(n)}">`).join('');
            if ($('topDeckNote') && !names.length) $('topDeckNote').textContent = 'No fully automated commander matches that yet.';
        } catch (e) { /* suggestions are optional */ }
    }, 250);
}
// Type a commander: add EDHREC's most-played version of its deck (fully automated cards only) to your decks
async function buildTopPlayerDeck() {
    const btn = $('topDeckBtn'), note = $('topDeckNote'), name = ($('topCmdFind') || {}).value ? $('topCmdFind').value.trim() : '';
    if (!name) { if (note) note.textContent = 'Type a commander first.'; return; }
    if (btn) btn.disabled = true;
    if (note) note.textContent = 'Reading EDHREC and building the deck...';
    try {
        const gen = await buildEdhrecRandomDeck(edhrecSlug(name), true);
        const deck = generatedToDeck(gen, `${gen.name} (top-played)`);
        profile.decks.push(deck);
        saveProfile();
        PLAYSEL.type = 'commander'; PLAYSEL.q = '';
        toast(`Added "${deck.name}" to your decks.`);
        renderDeckPicker();
        renderPlayView();
        const sel = $('playDeck'); if (sel) { sel.value = String(profile.decks.length - 1); renderPlayView(); }
    } catch (e) {
        console.error(e);
        if (note) note.textContent = `Couldn't build that deck: ${e.message}`;
        if (btn) btn.disabled = false;
    }
}
async function buildRandomPlayerDeck() {
    const btn = $('randomDeckBtn'), note = $('randomDeckNote');
    if (btn) btn.disabled = true;
    if (note) note.textContent = 'Building a random Commander deck from live card data...';
    try {
        const gen = await buildRandomCommanderDeck(null, null, randomThemeChoice || undefined);
        const deck = generatedToDeck(gen, `${gen.name} (random)`);
        profile.decks.push(deck);
        saveProfile();
        PLAYSEL.type = 'commander'; PLAYSEL.q = '';
        toast(`Added "${deck.name}" to your decks.`);
        renderDeckPicker();
        renderPlayView();
        const sel = $('playDeck'); if (sel) { sel.value = String(profile.decks.length - 1); renderPlayView(); }
    } catch (e) {
        console.error(e);
        if (note) note.textContent = `Couldn't build a deck: ${e.message}`;
        if (btn) btn.disabled = false;
    }
}
