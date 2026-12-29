// =====================================================================
// Links from Creator Studio
//   #deck=<data>  add the deck to your decks and play it
//   #test=<data>  before-and-after test of an upgraded precon (computer players), results sent back to the Studio
// <data> is made by encodeShare() in Creator_Slides.html. Anyone can write a link, so everything in it is checked and escaped,
// and nothing happens until the person taps a button.
// =====================================================================
(function () {
    'use strict';
    if (typeof document === 'undefined' || !document.body) return;
    const RESULT_KEY = 'spellslingerStudioTestV1';
    const RE = /^#(deck|test)=([jz][A-Za-z0-9_-]{4,20000})$/;
    let SL = null; // the open link: { data, lists, gen }
    let stop = false, running = false;
    let arrived = location.hash; // kept now: showing the first view rewrites the address

    const str = (v, n = 150) => String(v == null ? '' : v).replace(/[\r\n]+/g, ' ').slice(0, n);
    const names = v => (Array.isArray(v) ? v : []).slice(0, 250).map(x => str(x)).filter(Boolean);

    async function decode(code) {
        let bytes = Uint8Array.from(atob(code.slice(1).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
        if (code[0] === 'z') {
            const out = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
            const reader = out.getReader(), parts = [];
            let size = 0;
            for (;;) {
                const { done, value } = await reader.read();
                if (done) break;
                if ((size += value.length) > 60000) throw new Error('too long');
                parts.push(value);
            }
            bytes = new Uint8Array(size);
            parts.reduce((at, p) => { bytes.set(p, at); return at + p.length; }, 0);
        }
        const d = JSON.parse(new TextDecoder().decode(bytes));
        if (!d || d.v !== 1) throw new Error('unknown link');
        return d;
    }

    // The deck lists as text: after = what the link shares; before = the unchanged precon (upgrade links only)
    async function lists(d) {
        const name = str(d.n, 80) || 'Shared deck';
        if (d.p) {
            if (!/^[\w.-]{1,120}$/.test(d.p)) throw new Error('unknown precon');
            const r = await fetch(`https://mtgjson.com/api/v5/decks/${d.p}.json`);
            if (!r.ok) throw new Error("the precon list didn't load");
            const deck = (await r.json()).data;
            const line = (c, n) => `${n} ${c.name}${c.setCode && c.number ? ` (${c.setCode}) ${c.number}` : ''}`;
            const cmd = (deck.commander || []).map(c => line(c, c.count || 1) + ' *CMDR*');
            const main = (deck.mainBoard || []).map(c => ({ c, n: c.count || 1 }));
            const before = [...cmd, ...main.map(x => line(x.c, x.n))].join('\n');
            const cuts = names(d.c), adds = names(d.a);
            cuts.forEach(cut => { const x = main.find(m => m.n > 0 && m.c.name === cut); if (x) x.n--; });
            const after = [...cmd, ...main.filter(x => x.n > 0).map(x => line(x.c, x.n)), ...adds.map(a => `1 ${a}`)].join('\n');
            return { name, before: cuts.length || adds.length ? before : null, after, cuts, adds };
        }
        const cmd = names(d.cmd);
        const rows = (Array.isArray(d.l) ? d.l : []).slice(0, 250)
            .map(x => [str(x[0]), Math.min(99, Math.max(1, parseInt(x[1], 10) || 1))]).filter(x => x[0] && !cmd.includes(x[0]));
        if (!rows.length && !cmd.length) throw new Error('the link has no cards');
        return { name, before: null, after: [...cmd.map(c => `1 ${c} *CMDR*`), ...rows.map(([c, n]) => `${n} ${c}`)].join('\n'), cuts: [], adds: [] };
    }

    // Cards of a list the game can't play fully
    async function notWorking(text) {
        const parsed = parseDeckText(text);
        const rows = await resolveDeckCards([...parsed.commander, ...parsed.main]);
        const out = { none: [], partial: [] };
        rows.forEach(r => {
            if (!r.card) { out.none.push(r.name); return; }
            const s = isBasic(r.card) ? 'full' : rulesFor(r.card).support;
            if (s !== 'full') out[s === 'none' ? 'none' : 'partial'].push(r.card.name);
        });
        return out;
    }
    function warnHTML(w) {
        const list = a => esc(a.slice(0, 12).join(', ')) + (a.length > 12 ? ` and ${a.length - 12} more` : '');
        return (w.none.length ? `<p class="note">⚠ The game can't play these yet, so basic lands stand in for them: ${list(w.none)}.</p>` : '')
            + (w.partial.length ? `<p class="note">⚡ Only partly working: ${list(w.partial)}.</p>` : '');
    }

    function panel(html) {
        let el = document.getElementById('slPanel');
        if (!el) {
            el = document.createElement('div');
            el.id = 'slPanel';
            el.className = 'modal';
            el.style.zIndex = 'var(--z-jackpot)';
            el.setAttribute('role', 'dialog');
            el.setAttribute('aria-modal', 'true');
            document.body.appendChild(el);
        }
        el.innerHTML = `<div class="box" style="max-height:90dvh;overflow:auto;">${html}</div>`;
        el.classList.remove('hidden');
    }
    function close() {
        stop = true;
        const el = document.getElementById('slPanel');
        if (el) el.remove();
    }
    const closeBtn = label => `<button type="button" class="btn" onclick="studioLinkClose()">${label || 'Not now'}</button>`;

    async function open(kind, code) {
        if (running) return;
        stop = false;
        panel('<h2>🎬 A deck from Creator Studio</h2><p class="loading">Loading the deck...</p>' + closeBtn('Cancel'));
        try {
            const data = await decode(code);
            const l = await lists(data);
            await loadBasics();
            const gen = await listToOppDeck(l.after, 'commander');
            const warn = await notWorking(l.after);
            if (stop) return;
            SL = { data, l, gen, warn };
            if (kind === 'test' && l.before) testSetup();
            else deckOffer();
        } catch (e) {
            console.warn('Studio link', e);
            panel(`<h2>🎬 That link didn't load</h2><p class="note">${esc(e.message || 'Unknown problem')}. Check your connection and open the link again.</p>${closeBtn('Close')}`);
        }
    }

    function deckOffer() {
        const { l, gen, warn } = SL;
        const count = gen.entries.reduce((a, e) => a + e.n, 0) + (gen.commander ? 1 : 0) + (gen.commander2 ? 1 : 0);
        panel(`<h2>🎬 ${esc(l.name)}</h2>
            <p>${count} cards · Commander${gen.commander ? `: <strong>${esc(gen.commander.name)}${gen.commander2 ? ' and ' + esc(gen.commander2.name) : ''}</strong>` : ''}</p>
            ${l.adds.length || l.cuts.length ? `<p class="note">An upgraded precon: ${l.adds.length} card${l.adds.length === 1 ? '' : 's'} added, ${l.cuts.length} taken out.</p>` : ''}
            ${warnHTML(warn)}
            <p class="note">Free: the deck is added to your decks as a starter deck. Nothing is bought.</p>
            <div class="row" style="flex-wrap:wrap;justify-content:center;gap:8px;">
                <button type="button" class="btn primary" onclick="studioLinkPlay()">➕ Add to my decks and play</button>
                ${l.before ? '<button type="button" class="btn" onclick="studioLinkTest()">🧪 Test it against the precon</button>' : ''}
                ${closeBtn()}
            </div>`);
    }

    function play() {
        if (!SL) return;
        const { l, gen } = SL;
        if (modeKey() !== 'sandbox') setMode('sandbox');
        const sig = d => JSON.stringify([d.commander, d.commander2, Object.keys(d.cards).sort().map(k => [k, d.cards[k]])]);
        const deck = generatedToDeck(gen, l.name);
        let idx = profile.decks.findIndex(d => d.name === deck.name && sig(d) === sig(deck));
        if (idx < 0) { profile.decks.push(deck); idx = profile.decks.length - 1; saveProfile(); }
        close();
        renderDeckPicker();
        showView('play');
        if (typeof playPickDeck === 'function') playPickDeck(idx);
        toast(`"${deck.name}" is ready. Pick an opponent and start.`);
    }

    function testSetup() {
        const { l, warn } = SL;
        panel(`<h2>🧪 Before and after: ${esc(l.name)}</h2>
            <p class="note">The computer plays your deck in four-player games, first as the precon, then upgraded (${l.adds.length} added, ${l.cuts.length} out). Both versions meet the same opponents.</p>
            ${warnHTML(warn)}
            <p><label>Games for each version <select id="slGames"><option value="5">5 (quick)</option><option value="10" selected>10</option><option value="20">20 (steadier)</option></select></label></p>
            <p class="note">This can take several minutes. Keep this tab on screen while it runs: browsers slow down hidden tabs.</p>
            <div class="row" style="flex-wrap:wrap;justify-content:center;gap:8px;">
                <button type="button" class="btn primary" onclick="studioLinkRun()">▶ Run the test</button>
                ${closeBtn()}
            </div>`);
    }

    const side = v => ({ wins: v.wins, played: v.played, winRate: v.winRate, avgPlace: v.avgPlace, cmdTurn: v.cmdTurn, screwPct: v.screwPct });

    async function run() {
        if (!SL || running) return;
        const games = Number(document.getElementById('slGames').value) || 10;
        const { data, l, gen, warn } = SL;
        running = true; stop = false;
        panel(`<h2>🧪 Testing ${esc(l.name)}</h2><p id="slProg" role="status">Loading the decks...</p><button type="button" class="btn" onclick="studioLinkStop()">■ Stop</button>`);
        try {
            const before = await listToOppDeck(l.before, 'commander');
            const after = { ...gen };
            before.name = `${l.name} (precon)`; after.name = `${l.name} (upgraded)`;
            const r = await deckLabCompare(before, after, games, (i, k, turn) => {
                const el = document.getElementById('slProg');
                if (el) el.textContent = `Game ${i} of ${games}: ${k ? 'upgraded' : 'precon'}, turn ${turn}`;
            }, () => stop);
            if (stop) { if (document.getElementById('slPanel')) testSetup(); return; }
            const result = {
                id: str(data.id, 40), at: Date.now(), name: l.name, games, before: side(r.before), after: side(r.after),
                adds: l.adds.map(n => {
                    const c = r.after.cardMap[n] || r.after.cardMap[n.split(' // ')[0]] || {};
                    return { name: n, seen: c.seen || 0, cast: c.cast || 0, wins: c.winsWhenCast || 0 };
                }),
                left: warn.none
            };
            try { localStorage.setItem(RESULT_KEY, JSON.stringify(result)); } catch (e) { /* storage blocked: the numbers are still shown here */ }
            const row = (label, a, b) => `<tr><th>${label}</th><td>${a}</td><td>${b}</td></tr>`;
            const na = v => v === null || v === undefined ? '—' : v;
            panel(`<h2>🧪 Results: ${esc(l.name)}</h2>
                <table class="pos-table" style="margin:0 auto;"><tr><th></th><th>Precon</th><th>Upgraded</th></tr>
                ${row('Games won', `${result.before.wins} of ${result.before.played}`, `${result.after.wins} of ${result.after.played}`)}
                ${row('Average finish (1st to 4th)', na(result.before.avgPlace), na(result.after.avgPlace))}
                ${row('Commander out on turn', na(result.before.cmdTurn), na(result.after.cmdTurn))}
                ${row('Games stuck on lands', `${result.before.screwPct}%`, `${result.after.screwPct}%`)}</table>
                <p class="note">Computer players and a small number of games, so treat a difference of a few wins as luck.</p>
                <p><strong>Go back to your Studio tab: the results slide is added there.</strong></p>
                <div class="row" style="flex-wrap:wrap;justify-content:center;gap:8px;">
                    <button type="button" class="btn" onclick="studioLinkPlay()">➕ Add the upgraded deck and play it</button>
                    ${closeBtn('Close')}
                </div>`);
        } catch (e) {
            console.warn('Studio test', e);
            panel(`<h2>🧪 The test stopped</h2><p class="note">${esc(e.message || 'Unknown problem')}</p>${closeBtn('Close')}`);
        } finally { running = false; }
    }

    window.studioLinkClose = close;
    window.studioLinkPlay = play;
    window.studioLinkTest = testSetup;
    window.studioLinkRun = run;
    window.studioLinkStop = () => { stop = true; };
    // Start-up (16-startup.js) and a link pasted into a tab that is already open
    window.studioLinkCheck = function () {
        const m = (arrived || location.hash || '').match(RE);
        arrived = '';
        if (!m || AUTOPLAY) return false;
        try { if (location.hash === m[0]) history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* the address stays */ }
        open(m[1], m[2]);
        return true;
    };
    window.addEventListener('hashchange', () => window.studioLinkCheck());
})();
