// Spellslinger Duels - "Learn to play" (2026-12-26, approved plan): four short lessons, each a real game against an easy
// computer player with fixed decks and hands, plus coach tips during a player's first five games. The coach only
// highlights and explains; it never clicks for you. A step is done when the game shows it was done.
// Loaded after everything that wraps beginTurn / mulligan / endGame, so its checks run first.
const TUT_LESSONS = [
    { id: 'turn', title: 'Your first turn', blurb: 'Lands, mana and casting a creature.', colors: 'G',
        me: { hand: ['Forest', 'Forest', 'Llanowar Elves', 'Grizzly Bears'], top: ['Forest', 'Forest', 'Grizzly Bears'], fill: 'Forest' },
        opp: { hand: ['Mountain'], top: ['Mountain', 'Mountain'], fill: 'Mountain' },
        steps: [
            { text: 'Welcome! Every turn starts with your hand at the bottom. First, play a land: tap a Forest, then "Play land". Lands make the mana you need to cast spells.', spot: '#hand .hc', done: () => tutMine(o => Rx(o).kind === 'land') >= 1 },
            { text: 'Now cast Llanowar Elves. Tap it in your hand, choose Cast, then tap your glowing Forest to pay its one green mana.', spot: '#hand .hc', done: () => tutMine(o => o.card.name === 'Llanowar Elves') >= 1 },
            { text: 'Nicely done. A creature can\'t attack the turn it arrives ("summoning sick"). Press End turn.', spot: '#turnBtn', done: () => G.turn >= 2 },
            { text: 'Wait while your opponent takes a turn. On your turn you untap, draw a card and can play one more land.', done: () => G.active === 0 && G.turn >= 3 && tutMine(o => Rx(o).kind === 'land') >= 2 },
            { text: 'With two Forests you can make two mana. Cast Grizzly Bears.', spot: '#hand .hc', done: () => tutMine(o => o.card.name === 'Grizzly Bears') >= 1 }
        ] },
    { id: 'combat', title: 'Combat', blurb: 'Attacking, blocking and damage.', colors: 'GR',
        me: { board: ['Grizzly Bears', 'Grizzly Bears', 'Forest', 'Forest'], hand: ['Forest', 'Grizzly Bears'], top: ['Forest'], fill: 'Forest' },
        opp: { board: ['Crazed Goblin', 'Mountain'], hand: ['Mountain'], top: ['Mountain', 'Mountain'], fill: 'Mountain' },
        steps: [
            { text: 'You have two Grizzly Bears (2/2 each: 2 power, 2 toughness). Press Go to combat.', spot: '.act-go, #midBar', done: () => G.attackedTurn === G.turn || (G.mode && G.mode.type === 'attack') || tutFlag('atk') },
            { text: 'Tap ONE Bears to choose it as an attacker (keep the other home to block), then press Attack. Your opponent may block.', spot: '#meSide .perm', done: () => tutFlag('atk') },
            { text: 'Damage removes life: that\'s how you win (bring your opponent to 0). Press End turn.', spot: '#turnBtn', done: () => G.active === 1 },
            { text: 'The Goblin attacks every turn. When asked to block, tap your untapped Bears, then the Goblin, and confirm. A 2/2 beats a 1/1. (The Bears that attacked is still tapped, so it can\'t block.)', done: () => tutFlag('block') || G.players[1].gy.some(o => o.card.name === 'Crazed Goblin') || G.turn >= 6 }
        ] },
    { id: 'stack', title: 'Instants and the stack', blurb: 'Answering a spell before it happens.', colors: 'UR', start: 1,
        me: { board: ['Island', 'Island', 'Mountain'], hand: ['Counterspell', 'Lightning Bolt'], top: ['Island'], fill: 'Island' },
        opp: { board: ['Forest', 'Forest', 'Grizzly Bears'], hand: ['Grizzly Bears'], top: ['Forest'], fill: 'Forest' },
        steps: [
            { text: 'Spells wait on the "stack" before they happen, and you may answer with an instant. When your opponent casts a creature, cast Counterspell (tap it, choose Cast, tap two Islands). Or press "Let it resolve" to let it happen.', spot: '#hand .hc', done: () => tutFlag('counter') || G.players[1].bf.filter(o => isCreature(o)).length >= 2 },
            { text: 'Instants work at almost any time. Your opponent already has a Grizzly Bears: cast Lightning Bolt on it. Tap Bolt, choose Cast, pick the Bears, then tap your Mountain.', spot: '#hand .hc', done: () => tutFlag('bolt') }
        ] },
    { id: 'commander', title: 'Commander basics', blurb: 'The command zone, 40 life and commander tax.', colors: 'W', commander: 'Isamaru, Hound of Konda',
        me: { hand: ['Plains', 'Plains'], top: ['Plains', 'Plains'], fill: 'Plains' },
        opp: { hand: ['Swamp'], top: ['Swamp', 'Swamp'], fill: 'Swamp', commander: true },
        steps: [
            { text: 'Commander is 100-card decks with a leader, your commander, waiting in the command zone. Everyone starts at 40 life. Play a Plains.', spot: '#hand .hc', done: () => tutMine(o => Rx(o).kind === 'land') >= 1 },
            { text: 'Cast Isamaru from the command zone (the 👑 button by your name). It costs one white mana.', spot: '.cmd-chip', done: () => tutMine(o => o.isCommander) >= 1 },
            { text: 'If your commander dies or is exiled, you may put it back in the command zone. Each new cast costs 2 more ("commander tax"). Press Got it.', ok: true },
            { text: '21 combat damage from one commander also defeats a player. Attack with Isamaru next turn: End turn, then Go to combat.', spot: '#turnBtn', done: () => tutFlag('atk') }
        ] }
];
let TUT = null; // { id, lesson, step, started, flags } while a lesson is being played
let tutTimer = null;
const tutProfile = () => { if (!profile.tutorial) profile.tutorial = { done: [], coachGames: 0, coachOff: false, seen: [] }; return profile.tutorial; };
const tutFlag = k => !!(TUT && TUT.flags[k]);
const tutMine = f => (G && G.players[0] ? G.players[0].bf.filter(o => f(o)).length : 0);

// ---- the lessons screen ----
function tutorialPanel() {
    const t = tutProfile();
    showModal(`<div class="tut-panel"><h2>🎓 Learn to play</h2><p class="note">Four short games. Each shows you the next move; you make it yourself.</p>
        ${TUT_LESSONS.map((l, i) => `<button type="button" class="opp tut-lesson" onclick="closeModal(); tutStart('${l.id}')"><strong>${t.done.includes(l.id) ? '✅ ' : ''}${i + 1}. ${esc(l.title)}</strong><span class="note">${esc(l.blurb)}</span></button>`).join('')}
        <label class="a11y-opt"><input type="checkbox"${t.coachOff ? '' : ' checked'} onchange="tutProfile().coachOff = !this.checked; saveProfile();"> Show coach tips during my first five games</label>
        <div class="row" style="justify-content:center; margin-top:10px;"><button class="btn" onclick="closeModal()">Close</button></div></div>`);
}
async function tutStart(id) {
    const L = TUT_LESSONS.find(l => l.id === id);
    if (!L) return;
    showModal('<h2>Setting up the lesson…</h2><p class="loading">Getting the cards…</p>');
    try {
        const names = [...new Set([L.me.fill, L.opp.fill, ...L.me.hand, ...L.me.top, ...(L.me.board || []), ...L.opp.hand, ...L.opp.top, ...(L.opp.board || []), ...(L.commander ? [L.commander] : [])])];
        const rows = await resolveDeckCards(parseDeckText(names.map(n => '1 ' + n).join('\n')).main);
        const C = {}; rows.forEach(r => { if (r.card) C[r.card.name] = r.card; });
        const missing = names.filter(n => !C[n]);
        if (missing.length) throw new Error('Could not load: ' + missing.join(', '));
        const deck = (side, name) => ({ name, format: L.commander ? 'commander' : 'casual', commander: L.commander ? C[L.commander] : null,
            entries: [{ card: C[side.fill], n: 40 }, ...[...side.hand, ...side.top, ...(side.board || [])].map(n => ({ card: C[n], n: 1 }))], source: 'tutorial', aiLevel: 'easy' });
        closeModal();
        TUT = { id, L, C, step: 0, started: false, flags: {} };
        const oppDeck = deck(L.opp, 'Practice partner');
        await newGame(deck(L.me, 'Lesson deck'), oppDeck);
    } catch (e) { TUT = null; showModal(`<h2>Couldn't start the lesson</h2><p class="note">${esc(e.message || String(e))}</p><div class="row" style="justify-content:center;"><button class="btn primary" onclick="closeModal()">OK</button></div>`); }
}
// put each side's cards where the lesson says (the deck is shuffled, so take the named cards out first)
function tutArrange(side, P) {
    const take = name => { const i = P.library.findIndex(o => o.card.name === name); return i >= 0 ? P.library.splice(i, 1)[0] : makeObj(TUT.C[name], P.i); };
    P.library.push(...P.hand.splice(0));
    const board = (side.board || []).map(take), hand = side.hand.map(take), top = side.top.map(take);
    board.forEach(o => { o.sick = false; o.enteredTurn = 0; P.bf.push(o); });
    P.hand.push(...hand);
    P.library.push(...top.reverse()); // the last element is the top card
}
{
    const mg = mulligan;
    mulligan = async function (P) { if (TUT) return; return mg.apply(this, arguments); };
    const bt = beginTurn;
    beginTurn = async function () {
        if (TUT && G && !TUT.started) {
            TUT.started = true;
            tutArrange(TUT.L.me, G.players[0]); tutArrange(TUT.L.opp, G.players[1]);
            G.active = TUT.L.start || 0;
            log(`Lesson: ${TUT.L.title}.`);
            clearInterval(tutTimer); tutTimer = setInterval(tutTick, 400);
        }
        return bt.apply(this, arguments);
    };
    const at = declareAttackers;
    declareAttackers = function (P, list) { if (TUT && P.i === 0 && list && list.length) TUT.flags.atk = true; return at.apply(this, arguments); };
    const cb = combatDamage;
    combatDamage = function () { if (TUT && G.active === 1 && Object.values(G.blocks || {}).some(b => b.length)) TUT.flags.block = true; return cb.apply(this, arguments); };
    const cs = castSpell;
    castSpell = async function (P, o) { const r = await cs.apply(this, arguments); if (TUT && P && P.i === 0 && r !== false && o && o.card) { if (o.card.name === 'Counterspell') TUT.flags.counter = true; if (o.card.name === 'Lightning Bolt') TUT.flags.bolt = true; } return r; };
    const eg = endGame;
    endGame = function (winner, reason) {
        if (!TUT) return eg.apply(this, arguments);
        if (G.over) return;
        G.over = true; G.busy = true; G.mode = null; actReset();
        log(`Game over: ${reason}`); renderGame(); tutFinish(winner === 0);
    };
    const lg = leaveGame;
    leaveGame = function () { tutStop(); return lg.apply(this, arguments); };
}
function tutStop() { TUT = null; clearInterval(tutTimer); tutTimer = null; tutHideBubble(); }
function tutHideBubble() { const b = $('tutBubble'); if (b) b.remove(); document.querySelectorAll('.tut-spot').forEach(e => e.classList.remove('tut-spot')); }
function tutShowBubble(html, spot) {
    let b = $('tutBubble');
    if (!b) { b = document.createElement('div'); b.id = 'tutBubble'; b.setAttribute('role', 'status'); document.body.appendChild(b); }
    if (b.dataset.h !== html) { b.dataset.h = html; b.innerHTML = html; }
    document.querySelectorAll('.tut-spot').forEach(e => e.classList.remove('tut-spot'));
    if (spot) { const el = document.querySelector(spot); if (el) el.classList.add('tut-spot'); }
}
function tutFinish(won) {
    const L = TUT.L, t = tutProfile();
    if (!t.done.includes(L.id)) { t.done.push(L.id); saveProfile(); }
    const next = TUT_LESSONS[TUT_LESSONS.indexOf(L) + 1];
    tutStop();
    showModal(`<div class="end-summary win"><h2>🎓 ${esc(L.title)}: done!</h2><p>${won ? 'You won the practice game too.' : 'That\'s the lesson. You can practise more any time.'}</p>
        <div class="row" style="justify-content:center; gap:8px; margin-top:12px;">${next ? `<button class="btn primary" onclick="closeModal(); leaveGame(); tutStart('${next.id}')">Next lesson: ${esc(next.title)}</button>` : ''}<button class="btn" onclick="closeModal(); leaveGame(); showView('home')">Back to Home</button></div></div>`);
}
function tutSkip() { tutStop(); }
function tutTick() {
    if (!TUT || !G || G.over || $('game').classList.contains('hidden')) return;
    const L = TUT.L;
    while (TUT.step < L.steps.length && !L.steps[TUT.step].ok && L.steps[TUT.step].done()) TUT.step++;
    if (TUT.step >= L.steps.length) { if ($('modalHost').innerHTML) return; const t = tutProfile(); if (!t.done.includes(L.id)) { t.done.push(L.id); saveProfile(); } tutShowBubble(`<strong>Lesson complete! 🎓</strong> Keep playing if you like, or finish up.<div class="tut-btns"><button type="button" class="btn small primary" onclick="tutFinish(false)">Finish lesson</button></div>`); return; }
    const s = L.steps[TUT.step];
    tutShowBubble(`<span class="note">Step ${TUT.step + 1} of ${L.steps.length}</span> ${esc(s.text)}<div class="tut-btns">${s.ok ? '<button type="button" class="btn small primary" onclick="TUT.step++; tutTick()">Got it</button>' : ''}<button type="button" class="btn small" onclick="tutSkip()">Hide tips</button></div>`, s.spot);
}

// ---- coach tips for a player's first five games ----
const COACH_TIPS = {
    target: 'Choose a target: tap a glowing card or a player\'s life total. Cancel backs out without spending anything.',
    pay: 'Pay the cost: tap your glowing lands (or press "Auto-pay the rest"). Cancel untaps what you tapped.',
    attack: 'Choose attackers: tap your creatures, then Attack. Attacking with none returns to your main phase.',
    block: 'You\'re being attacked. Tap one of your creatures, then the attacker it should block, then confirm.',
    respond: 'Something is on the stack. Cast an instant now, or press "Let it resolve".'
};
let coachShown = null;
function coachTick() {
    if (TUT || typeof profile === 'undefined' || !profile) return;
    const t = tutProfile();
    const open = !!(G && !G.over && !G.hotseat && !AUTOPLAY && !/[?&]uilab=/.test(location.search) && $('game') && !$('game').classList.contains('hidden'));
    if (!open || t.coachOff || t.coachGames > 5) { if (coachShown) { coachShown = null; tutHideBubble(); } return; }
    const type = G.mode && G.mode.type;
    if (coachShown && coachShown !== type) { coachShown = null; tutHideBubble(); }
    if (!coachShown && type && COACH_TIPS[type] && !t.seen.includes(type)) {
        coachShown = type;
        tutShowBubble(`<strong>💡 Tip</strong> ${esc(COACH_TIPS[type])}<div class="tut-btns"><button type="button" class="btn small primary" onclick="tutCoachOk('${type}')">Got it</button><button type="button" class="btn small" onclick="tutCoachOff()">Turn tips off</button></div>`);
    }
}
function tutCoachOk(type) { const t = tutProfile(); if (!t.seen.includes(type)) t.seen.push(type); saveProfile(); coachShown = null; tutHideBubble(); }
function tutCoachOff() { tutProfile().coachOff = true; saveProfile(); coachShown = null; tutHideBubble(); }
{
    const ng = newGame;
    newGame = function (myDeck, oppDeck, friend) {
        if (!TUT && !friend && !AUTOPLAY && typeof profile !== 'undefined' && profile) { const t = tutProfile(); t.coachGames = (t.coachGames || 0) + 1; }
        return ng.apply(this, arguments);
    };
    if (!AUTOPLAY) setInterval(coachTick, 700);
}
