// Shared deckbuilding room (16q-deck-room.js): two browsers in one room on a local copy of the room server (../spellslinger-data, as for live.js). Adding, cutting, pitching, voting,
// chat with a card, the same test hands on both screens, a dropped connection, saving a copy, and no sideways scroll at 360 / 768 / 1280. Cards come from the offline card file.
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { spawn } = require('child_process');
const { launch, openTestPage, formatChecks, printResults, ROOT } = require('../lib/harness');
const REPO = process.env.LIVE_SERVER_REPO || path.resolve(__dirname, '..', '..', '..', 'spellslinger-data');
const PORT = 8793, OUT = path.join(ROOT, 'tests', '.out');
const NAMES = ['Krenko, Mob Boss', 'Goblin Guide', 'Lightning Bolt', 'Sol Ring', 'Skullclamp', 'Goblin Chieftain', 'Counterspell', 'Mountain', 'Goblin Warchief', 'Arcane Signet'];

(async () => {
    if (!fs.existsSync(path.join(REPO, 'src', 'deckroom.js'))) { console.log('SKIP: the room server repo (with src/deckroom.js) was not found at ' + REPO); process.exit(0); }
    const all = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'data', 'cards_all.json'))), cards = NAMES.map(n => all.find(c => c.name === n)).filter(Boolean);
    const dev = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1', '--local', '--persist-to', fs.mkdtempSync(os.tmpdir() + '/dr-'), '--var', 'ALLOWED_ORIGINS:http://spellslinger.test', '--var', 'AI_TALK:0'], { cwd: REPO, detached: process.platform !== 'win32', shell: process.platform === 'win32', stdio: ['ignore', 'pipe', 'pipe'] });
    const stop = () => { try { if (process.platform === 'win32') require('child_process').spawnSync('taskkill', ['/pid', String(dev.pid), '/T', '/F']); else process.kill(-dev.pid, 'SIGTERM'); } catch (e) { /* gone */ } };
    let log = ''; dev.stdout.on('data', d => { log += d; }); dev.stderr.on('data', d => { log += d; });
    for (let i = 0; i < 120 && !/Ready on/.test(log); i++) await new Promise(r => setTimeout(r, 500));
    if (!/Ready on/.test(log)) { console.log('room server did not start\n' + log.slice(-1000)); stop(); process.exit(1); }
    const out = [], ok = (l, c, d) => out.push([l, !!c, d]);
    let h, errs = [];
    try {
        h = await launch({ args: ['--disable-features=LocalNetworkAccessChecks,PrivateNetworkAccessSendPreflights,PrivateNetworkAccessRespectPreflightResults,BlockInsecurePrivateNetworkRequests'] });
        const A = await openTestPage(h.ctx, h.server, 'format=none'), B = await openTestPage(h.ctx, h.server, 'format=none'); errs = [A.errors, B.errors]; const a = A.page, b = B.page;
        for (const [p, who] of [[a, 'Ana'], [b, '<b>Bo</b>']]) {
            await p.setViewportSize({ width: 1280, height: 860 });
            await p.evaluate(([cs, port, who]) => { closeModal(); cs.forEach(c => CARDS.set(c.id, slimCard(c))); window.ID = Object.fromEntries(cs.map(c => [c.name, c.id])); BASIC_IDS.R = ID.Mountain; window.loadBasics = async () => {}; window.persistCards = () => {}; store.set('liveServer', 'ws://127.0.0.1:' + port); store.set('deckRooms', []); window.WHO = who;
                window.cardsByIds = async ids => ids.map(i => CARDS.get(i)).filter(Boolean);
                window.searchCards = async q => { window.lastQ = q; const w = q.replace(/^\(|\).*$/g, '').toLowerCase(); return [...CARDS.values()].filter(c => c.name.toLowerCase().includes(w)); }; }, [cards, PORT, who]);
        }
        const until = (p, f, arg) => p.waitForFunction(f, arg, { timeout: 8000 });
        const both = (f, arg) => Promise.all([until(a, f, arg), until(b, f, arg)]);
        // open from a saved deck, join by link code
        await a.evaluate(async () => { profile.decks.push({ id: 't1', name: 'Goblins', format: 'commander', cards: { [ID.Mountain]: 30, [ID['Goblin Guide']]: 1 }, commander: ID['Krenko, Mob Boss'], commander2: null }); showView('decks'); await renderDeckPicker(); document.getElementById('dkTogether').click(); });
        ok('Build together on the Decks tab opens the start panel with my decks', await a.evaluate(() => [...$('drFrom').options].some(o => o.text === 'Goblins')));
        await a.evaluate(async () => { $('drMe').value = 'Ana'; $('drFrom').value = [...$('drFrom').options].find(o => o.text === 'Goblins').value; await drStart(); });
        await until(a, () => DR.joined && drCount() === 32);
        ok('a room starts from a saved deck, commander included', await a.evaluate(() => DR.deck.name === 'Goblins' && DR.deck.cmd1.name === 'Krenko, Mob Boss'));
        ok('the invite shows a link that carries the code', await a.evaluate(() => $('drLinkBox').value.includes('deck=' + DR.code)));
        await a.evaluate(() => closeModal());
        const code = await a.evaluate(() => DR.code);
        await b.evaluate(async c => { drPanel(c); $('drMe').value = WHO; await drEnter(); }, code);
        await both(() => DR.people.length === 2 && DR.people.every(p => p.on));
        ok('the second player sees the same deck', await b.evaluate(() => drCount() === 32 && $('drList').textContent.includes('Goblin Guide')));
        ok('a name with markup in it is shown as plain text', await a.evaluate(() => !$('drHead').querySelector('.dkr-people b')));
        // search with the color filter, add, one-of rule
        await b.evaluate(async () => { $('drFind').value = 'Skullclamp'; drFind(true); }); await until(b, () => DR.hits.length === 1);
        ok('search keeps to the commander\'s colors', await b.evaluate(() => / id<=r$/.test(lastQ)), await b.evaluate(() => lastQ));
        await b.evaluate(() => document.querySelector('#drHits .btn.primary').click());
        await both(() => !!DR.deck.cards[ID.Skullclamp]);
        ok('an added card appears on both screens with who added it', await a.evaluate(() => { const r = [...document.querySelectorAll('.dkr-row')].find(x => x.textContent.includes('Skullclamp')); return r && r.querySelector('.dkr-dot').title.includes('Bo') && !!r.closest('.dkr-group'); }));
        await Promise.all([a.evaluate(() => drAdd(ID['Sol Ring'])), b.evaluate(() => drAdd(ID['Sol Ring']))]); await both(() => !!DR.deck.cards[ID['Sol Ring']]); await new Promise(r => setTimeout(r, 300));
        ok('two people adding Sol Ring at once leaves one Sol Ring', await a.evaluate(() => DR.deck.cards[ID['Sol Ring']].n) === 1);
        // maybe pile
        await b.evaluate(() => drPitch(ID['Goblin Chieftain'])); await b.evaluate(() => drPitch(ID.Counterspell)); await both(() => Object.keys(DR.deck.maybe).length === 2);
        await a.evaluate(() => { drTab('maybe'); drVote(ID['Goblin Chieftain'], 1); drVote(ID.Counterspell, -1); }); await both(() => drScore(DR.deck.maybe[ID['Goblin Chieftain']]) === 2 && drScore(DR.deck.maybe[ID.Counterspell]) === 0);
        ok('the Maybe pile puts the best-liked card first', await a.evaluate(() => document.querySelector('.dkr-pitch .nm').textContent === 'Goblin Chieftain'));
        await a.evaluate(() => drPromote(ID['Goblin Chieftain'])); await both(() => !!DR.deck.cards[ID['Goblin Chieftain']] && !DR.deck.maybe[ID['Goblin Chieftain']]);
        ok('a card voted in keeps the credit of its pitcher', await b.evaluate(() => DR.deck.cards[ID['Goblin Chieftain']].by === DR.you));
        // cut and put back
        await a.evaluate(() => { drCut(ID['Goblin Guide']); drTab('log'); }); await both(() => !DR.deck.cards[ID['Goblin Guide']]);
        ok('the activity list says who cut what, with a way back', await a.evaluate(() => /Ana cut Goblin Guide/.test($('drSide').textContent) && [...document.querySelectorAll('#drSide .linkish')].some(x => (x.click(), true)))); await both(() => !!DR.deck.cards[ID['Goblin Guide']]);
        // chat with a card
        await a.evaluate(() => drTab('chat')); await b.evaluate(() => { drTab('chat'); $('drSayBox').value = '<img src=x onerror=window.hacked=1> this one?'; drSay(); drPostCard(ID['Lightning Bolt']); }); await both(() => DR.chat.length === 2);
        ok('chat shows text as text and a card as a card', await a.evaluate(() => !window.hacked && $('drSide').textContent.includes('<img src=x') && !!document.querySelector('.dkr-say .dkr-chip')));
        // the same hands on both screens
        await a.evaluate(() => drDeal()); await both(() => !!document.querySelector('.dkr-hands')); 
        const hands = await Promise.all([a, b].map(p => p.evaluate(() => JSON.stringify([0, 1].map(s => drHandFor(DR.hand, s))))));
        ok('both screens show the same two hands of seven', hands[0] === hands[1] && JSON.parse(hands[0]).every(x => x.length === 7) && JSON.parse(hands[0])[0].join() !== JSON.parse(hands[0])[1].join());
        await a.screenshot({ path: path.join(OUT, 'deckroom-hands.png') }); for (const p of [a, b]) await p.evaluate(() => closeModal());
        // a dropped connection catches up; edits are refused meanwhile
        await b.evaluate(() => { DR.ws.close(); }); await a.evaluate(() => drAdd(ID['Arcane Signet'])); await until(b, () => DR.link === 'ok' && !!DR.deck.cards[ID['Arcane Signet']]);
        ok('after a dropped connection the player is back in the same place with the missed change', await b.evaluate(() => DR.you === 1 && DR.people.length === 2));
        ok('the panel says when an edit cannot go out', await b.evaluate(() => { const ws = DR.ws; DR.ws = null; const r = drSend({ t: 'deal' }); DR.ws = ws; return r === false; }));
        // voice belongs to the room
        ok('voice asks the deck room for its pass', await a.evaluate(async () => { const real = window.fetch; let url = ''; window.fetch = async u => { url = u; return { ok: false, json: async () => ({ error: 'off', code: 'off' }) }; }; await voiceJoin(); window.fetch = real; closeSheet(); return url.endsWith(`/api/decks/${DR.code}/voice`); }));
        for (const [w, hh, name] of [[1280, 860, 'desktop'], [768, 900, 'tablet'], [360, 740, 'phone']]) {
            await a.setViewportSize({ width: w, height: hh });
            for (const t of ['deck', 'find', 'maybe', 'chat', 'log']) { const r = await a.evaluate(t => { if (t === 'find') { $('drFind').value = 'goblin'; drFind(true); } drTab(t); const R = $('deckRoom'); return new Promise(res => setTimeout(() => { const cut = [...R.querySelectorAll('button, input, select')].filter(e => { const b = e.getBoundingClientRect(); return b.width && (b.right > innerWidth + 1 || b.left < -1); }).map(e => e.textContent || e.id); res({ over: R.scrollWidth - innerWidth, cut }); }, 150)); }, t); ok(`${w}px, ${t}: nothing runs off the side`, r.over <= 0 && !r.cut.length, r); await a.screenshot({ path: path.join(OUT, `deckroom-${name}-${t}.png`) }); }
        }
        // save a copy through the normal import, room kept in the background
        await a.setViewportSize({ width: 1280, height: 860 }); const n0 = await a.evaluate(() => profile.decks.length);
        await a.evaluate(() => { drSaveCopy(); finishImport(true); });
        const sv = await a.evaluate(n0 => { const d = profile.decks[n0]; return { n: d && deckCount(d), cmd: d && CARDS.get(d.commander).name, live: DR.joined, shared: drCount(), back: ($('dkTogether') || {}).textContent }; }, n0);
        ok('saving puts the same deck, commander and all, in my decks; the room stays open behind a Back button', sv.n === sv.shared && sv.cmd === 'Krenko, Mob Boss' && sv.live && /Back to Goblins/.test(sv.back), sv);
        await b.evaluate(() => drLeaveNow()); await until(a, () => DR.people.find(p => p.seat === 1).left);
        ok('leaving clears the room from the page', await b.evaluate(() => !DR.joined && !$('deckRoom') && !drRooms().length));
        const gone = await b.evaluate(async () => { drPanel(); $('drCode').value = 'ZZZZZZ'; await drEnter(); return $('drNote').textContent; }); ok('a wrong code says there is no such room', /no room with that code/.test(gone), gone);
        // an invite link: the page asks a newcomer for a name, and the code leaves the address
        const inv = await b.evaluate(async c => { closeModal(); history.replaceState(null, '', '?deck=' + c + '&v=1'); window.__TEST = false; const r = drInviteCheck(); window.__TEST = true; const pre = $('drCode').value === c && !DR.joined && !/deck=/.test(location.search); $('drMe').value = 'Cy'; await drEnter(); return r && pre && DR.you === 2 && drCount() > 30; }, code); ok('an invite link leads into the room', inv);
        // from the builder, unsaved changes included, and back to the same unsaved deck
        await b.evaluate(() => drLeaveNow()); const bld = await b.evaluate(async () => { profile.decks.push({ id: 't2', name: 'Draft idea', format: 'casual', cards: { [ID.Mountain]: 9 }, commander: null, commander2: null, starter: true }); showView('decks'); editDeck(profile.decks.length - 1); await new Promise(r => setTimeout(r, 300)); editing.cards[ID.Mountain] = 12; drFromBuilder(); await drStart(); await new Promise(r => setTimeout(r, 500)); const n = drCount(); closeModal(); drHide(); showView('decks'); return { n, name: DR.deck.name, kept: !!editing && editing.cards[ID.Mountain] === 12, seen: !$('builder').classList.contains('hidden') }; });
        ok('a room can start from the deck open in the builder, and the builder is still there after', bld.n === 12 && bld.name === 'Draft idea' && bld.kept && bld.seen, bld);
    } catch (e) { if (h) for (const p of h.ctx.pages()) console.log('STATE', await p.evaluate(() => JSON.stringify({ link: DR.link, ws: DR.ws && DR.ws.readyState, joined: DR.joined, tries: DR.tries, rev: DR.deck && DR.deck.rev, cards: DR.deck && Object.values(DR.deck.cards).map(c => c.name), modal: ($('modalHost').textContent || '').slice(0, 80), toast: (document.querySelector('.toast') || {}).textContent })).catch(() => '')); ok('test ran', false, String(e.stack || e).slice(0, 500)); }
    ok('no page errors', errs.every(e => !e.length), errs);
    const good = printResults('deckroom', formatChecks(out)); if (h) await h.close(); stop(); process.exit(good ? 0 : 1);
})();
