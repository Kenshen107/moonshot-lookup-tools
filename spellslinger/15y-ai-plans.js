// Computer play, round 2 (2026-11-15, owner: "run the audit ... some of the decks need a game plan to understand what is the win con. Like Doc Samson is all about making
// infinite mana with him and activating and casting as much stuff as possible"). Two parts, loaded after 15x-casting.js:
//
// 1. ABILITY GUARDS (from `node tests/ability_audit.js`, which puts every card of every deck on the computer's battlefield with plenty of mana and lets it use its
//    abilities). Found: manlands (Mutavault, Firdoch Core) animated again and again for {1} / {4} with nothing gained, Nog's abilities (fixed earlier), Dal R'El
//    sacrificing a land for a card three times in a row, Maturation Chamber with no charge counters, Aetheric Amplifier with nothing to double.
//    `AI_ACT_GUARDS` (by card name) and the generic "already animated this turn" rule only apply to the computer.
// 2. GAME PLANS (`DECK_PLANS`, by commander name): what a deck is trying to do. A plan names the win condition in words (`win`), the cards that start the engine
//    (`engine`: cast sooner), the payoffs that only make sense once it runs (`payoff`: held back until `ready`), the creatures to keep home (`protect`), equipment
//    that belongs on one creature (`equipTo`), and, for combos, a loop (`loops`). A loop is an infinite combo the engine can't play out one activation at a time: when
//    its pieces are on the battlefield and working, the computer is given a large pool of mana for the turn (and the loop's pump), the log says so, and it then casts
//    and activates as much as it can. It is an approximation of "infinite" (30 mana), marked in the log with 🔁. `AI_TUNE.plans = 0` (lab: `--tune plans=0`, seat A)
//    turns plans off for comparing. Plans only steer the computer; people play their own decks.
'use strict';
AI_TUNE.plans = 1;
const planOn = P => !!P && P.isAI && tn(P, 'plans') !== 0 && P.aiLevel !== 'easy';
const plPol = k => { if (typeof pol !== 'function') return; const p = pol(); p.plan = p.plan || {}; p.plan[k] = (p.plan[k] || 0) + 1; };
const onBfNamed = (P, n) => P.bf.find(x => x.card.name === n);
const countNamed = (P, names) => names.filter(n => P.bf.some(x => x.card.name === n)).length;

// ---------- 1. Ability guards ----------
const AI_ACT_GUARDS = {
    'Maturation Chamber': (P, o) => (o.ctr.charge || 0) >= 2,
    'Aetheric Amplifier': (P, o) => P.bf.some(x => x !== o && (x.counters >= 2 || Object.values(x.ctr || {}).some(v => v >= 2))),
    'Dal R\'El, Augment Orphan': (P, o, a) => !a.cost || !a.cost.sacPerm || (P.bf.filter(x => /\bLand\b/.test(x.card.type)).length >= 8 && P.hand.length <= 3),
    'Duskwatch Recruiter': (P, o) => P.library.some(c => /\bCreature\b/.test(c.card.type)),
    // Peema Trailblazer drew 15 to 18 cards at a time and the computer then discarded 30 to hand size (pod record 2026-11-18): only with an almost empty hand
    'Peema Trailblazer': (P, o) => P.hand.length <= 2,
    'Gamma Grotesque': (P, o) => P.hand.length <= 3,
};
{
    const base = canActivate;
    canActivate = function (P, o, a) {
        if (P && P.isAI && o && a && a.effects) {
            // A token ability that doubles the board (The Unbeatable Squirrel Girl: "create X tokens, where X is the number of Squirrels you control") stops at 40 tokens: past that the computer only slows the game (lab seed 115 reached 8,600 tokens)
            if (/^\{[^}]+\}.*: Create X .*tokens?, where X is (?:the number of|equal to)/i.test(String(a.text || '')) && P.bf.filter(x => x.token).length >= 40) return false;
            // A "becomes a creature until end of turn" ability does nothing the second time in a turn
            if (a.effects.some(e => e.t === 'animate') && o.animated && o.animated.turn === G.turn) return false;
            if (a.effects.some(e => e.t === 'draw' && (e.target === 'player' || !e.target)) && P.library.length < 12) return false; // never draw itself out with an ability
            if (P.infMana === G.turn && P.infTurn === G.turn && (P.infTurnActs || 0) >= INF_ACT_CAP && o.card.name !== 'Goblin Cannon') return false; // bounded: the board stays playable
            const g = AI_ACT_GUARDS[o.card.name];
            if (g && !g(P, o, a)) return false;
        }
        return base.apply(this, arguments);
    };
}

// ---------- Infinite mana (2026-11-16, owner: "make the infinite mana truly infinite") ----------
// A combo that makes more mana than it costs gives the player unlimited mana for the turn (`P.infMana = G.turn`). The pool holds INF_PER of every color and
// paying from the pool no longer removes anything (a `tapSource` wrapper), so nothing in the engine can run out: any number of spells, abilities and X spells
// (X is capped by the pool, 90). It lasts until the turn ends (`keepPoolTurn`), like the loop it stands for.
const INF_PER = 15;
const INF_ACT_CAP = 60; // most abilities the computer uses in one infinite-mana turn
const infiniteNow = P => !!P && P.infMana === G.turn;
function giveInfiniteMana(P, why) {
    P.infMana = G.turn; P.keepPoolTurn = G.turn;
    P.pool = (P.pool || []).filter(c => c.includes(':'));
    ['W', 'U', 'B', 'R', 'G', 'C'].forEach(c => { for (let i = 0; i < INF_PER; i++) P.pool.push(c); });
    log(`🔁 ${P.name} ${you(P) ? 'loop' : 'loops'} ${why}: untap, tap for mana, repeat. That is infinite mana this turn.`);
    plPol('loops');
}
{
    const ts = tapSource;
    tapSource = function (P, s) { if (s && s.pool && !s.channel && !s.virtual && infiniteNow(P)) return; return ts.apply(this, arguments); };
}

// With infinite mana a tap ability repeats: Staff of Domination untaps a creature ({3}) and itself ({1}), and a creature with Umbral Mantle untaps itself. So after an
// activation that tapped the source, the source untaps when one of those is in play. Non-creature tap abilities (Ozolith, the Ring) stay once a turn.
{
    const act = activate;
    activate = async function (P, o, a) {
        const was = o && o.tapped;
        const r = await act.apply(this, arguments);
        if (r && P && infiniteNow(P) && a && a.cost && a.cost.tap && o && !was && o.tapped && onBf(o.uid)) {
            const staff = P.bf.find(x => x.card.name === 'Staff of Domination' && !lostAbilities(x));
            const mantle = P.bf.some(x => x.card.name === 'Umbral Mantle' && x.attachedTo === o.uid);
            if ((o.card.name === 'Staff of Domination') || (isCreature(o) && (staff || mantle))) { o.tapped = false; P.infUntaps = (P.infUntaps || 0) + 1; }
        }
        if (r && P && infiniteNow(P)) { P.infActs = (P.infActs || 0) + 1; if (P.infTurn !== G.turn) { P.infTurn = G.turn; P.infTurnActs = 0; } P.infTurnActs++; }
        return r;
    };
}
// Use every repeatable ability, round after round, until a round does nothing (bounded)
async function useInfiniteAbilities(P) {
    let rounds = 0;
    while (rounds < 8 && !G.over) {
        const before = P.infActs || 0;
        await aiUseAbilities(P);
        await settle();
        rounds++;
        if ((P.infActs || 0) === before) break;
    }
    if (rounds > 1 || (P.infActs || 0) > 0) plPol('infiniteAbilityRounds');
}

// ---------- 2. Game plans ----------
// Fields: win (words), style (playstyle if the deck names none), engine / payoff / protect (card names), payoffNeed (engine pieces or mana sources before payoffs are
// "ready", default 1 engine piece or 8 sources), cmdr (extra score for casting the commander), equipTo { equipment: creature }, loops [{ name, online(P) -> bool, mana, color, pump }]

// Storm planner (2026-11-25, owner: "storm spells are meant as finishers ... you are working up towards"; Jadzi). Jadzi's Magecraft reveals the top card for every instant or sorcery cast OR COPIED
// (a nonland card is cast for {1}, a land goes onto the battlefield), and Weather the Storm has storm: it makes a copy for each spell cast before it. So the finish is a chain of spells that give
// their mana back (Frantic Search untaps three lands, Snap two), then Weather the Storm last. `stormPlan` counts what the hand can chain with the mana available and says whether it is worth it.
const STORM_CHAIN = { 'Frantic Search': { cost: 3, back: 3 }, 'Snap': { cost: 2, back: 2, needsCreature: true } };
function stormPlan(P) {
    const jadzi = onBfNamed(P, 'Jadzi, Oracle of Arcavios');
    const fin = P.hand.find(o => o.card.name === 'Weather the Storm');
    if (!fin) return null;
    const lands = P.bf.filter(o => /\bLand\b/.test(o.card.type)).length;
    let avail = availableMana(P); const reserve = 2; // {1}{G} for Weather the Storm itself
    const mine = P.bf.filter(isCreature).sort((a, b) => permValue(a) - permValue(b));
    const chain = [];
    const opts = P.hand.filter(o => STORM_CHAIN[o.card.name] && (!STORM_CHAIN[o.card.name].needsCreature || mine.length));
    // cast the ones that give the most mana back first
    opts.sort((a, b) => (STORM_CHAIN[b.card.name].back - STORM_CHAIN[b.card.name].cost) - (STORM_CHAIN[a.card.name].back - STORM_CHAIN[a.card.name].cost) || STORM_CHAIN[b.card.name].back - STORM_CHAIN[a.card.name].back);
    for (const o of opts) { const c = STORM_CHAIN[o.card.name]; if (avail >= c.cost && avail - c.cost + c.back >= reserve) { chain.push(o); avail = Math.min(lands, avail - c.cost + c.back); } }
    const storm = (G.castThisTurn || 0) + chain.length;
    const triggers = jadzi ? storm + 1 + storm : 0; // each spell, Weather itself, and each copy: one Magecraft trigger apiece
    const castable = avail >= reserve && P.hand.includes(fin);
    return { fin, chain, storm, triggers, jadzi: !!jadzi, castable, go: castable && !!jadzi && storm >= 2 && triggers >= 5 };
}

const DECK_PLANS = {
    // ---- Ten rarely played commanders (2026-12-25, owner: "unique low ranking commanders ... various power levels but fun and interesting to play against") ----
    'Zeriam, Golden Wind': {
        win: 'Griffins: get a flier or two through early, every Griffin that connects makes another one, then anthems turn the flock lethal.',
        style: 'tokens', cmdr: 6,
        engine: ['Fearless Fledgling', 'Griffin Rider', 'Transcendent Envoy', 'Silverbeak Griffin', 'Fledgling Griffin', 'Metallic Mimic', 'Adaptive Automaton', 'Herald\'s Horn', 'Sol Ring', 'Arcane Signet', 'Mind Stone', 'Patchwork Banner', 'Heraldic Banner'],
        payoff: ['Sephara, Sky\'s Blade', 'Marshal\'s Anthem', 'Thraben Watcher', 'Serra\'s Guardian', 'Kinsbaile Cavalier'], payoffNeed: 2
    },
    'Tuktuk the Explorer': {
        win: 'Let Tuktuk die: every sacrifice outlet turns a 1/1 into a 5/5 Golem, and recasting (or copying) him does it again.',
        style: 'midrange', cmdr: 8,
        engine: ['Goblin Bombardment', 'Altar of Dementia', 'Blasting Station', 'Trading Post', 'Makeshift Munitions', 'Impact Tremors', 'Goblin Chirurgeon', 'Skirk Prospector', 'Dark-Dweller Oracle', 'Skullclamp', 'Mimic Vat', 'Feldon of the Third Path', 'Helm of the Host', 'Sol Ring', 'Arcane Signet', 'Mind Stone'],
        payoff: ['Fling', 'Kazuul\'s Fury'], payoffNeed: 2,
        // Tuktuk is worth more dead: after combat he goes to any sacrifice outlet, unless the last Golem is still around (it is legendary)
        async abilities(P) {
            const t = onBfNamed(P, 'Tuktuk the Explorer');
            if (!t || lostAbilities(t) || onBfNamed(P, 'Tuktuk the Returned') || (G.phase === 'main1' && canAttackWith(t))) return;
            for (const o of P.bf.slice()) for (const a of actsOf(o)) {
                if (!a.cost || !(a.cost.sacCreature || /creature/.test(a.cost.sacPerm || '')) || !canActivate(P, o, a)) continue;
                const te = a.effects.find(needsTarget), target = te ? aiPickTarget(P, te, o) : null; if (te && !target) continue;
                P.sacPrefer = t; let did; try { did = await activate(P, o, a, target); } finally { P.sacPrefer = null; }
                await settle(); if (did && !onBf(t.uid)) { plPol('tuktukFed'); return; }
            }
        }
    },
    'Skeleton Ship': {
        win: 'Shrink the table one -1/-1 counter at a time, untap the Ship to do it twice, proliferate, and steal what dies with Necroskitter.',
        style: 'control', cmdr: 6, protect: ['Skeleton Ship'],
        gate: P => P.bf.some(x => /\bIsland\b/.test(x.card.type)), // it is sacrificed when its controller has no Islands
        engine: ['Thousand-Year Elixir', 'Umbral Mantle', 'Freed from the Real', 'Thrummingbird', 'Flux Channeler', 'Necroskitter', 'Blowfly Infestation', 'Contagion Clasp', 'Kelpie Guide', 'Sol Ring', 'Arcane Signet', 'Dimir Signet', 'Talisman of Dominance'],
        payoff: ['Midnight Banshee', 'Carnifex Demon', 'Tekuthal, Inquiry Dominus'], payoffNeed: 2
    },
    'Chorus of the Conclave': {
        win: 'Ramp hard, then every creature arrives as big as the mana you have left: a late Llanowar Elves is a 10/10.',
        style: 'ramp', cmdr: 9, protect: ['Chorus of the Conclave'],
        engine: ['Llanowar Elves', 'Elvish Mystic', 'Fyndhorn Elves', 'Wood Elves', 'Farhaven Elf', 'Sakura-Tribe Elder', 'Cultivate', 'Kodama\'s Reach', 'Explosive Vegetation', 'Gilded Lotus', 'Heartbeat of Spring', 'Hardened Scales', 'Sol Ring', 'Arcane Signet'],
        payoff: ['Inspiring Call', 'Armorcraft Judge', 'Abzan Falconer', 'Shamanic Revelation'], payoffNeed: 4
    },
    'Koloth, Tribble Hunter': {
        win: 'Everybody gets Tribbles, and all of them are goaded: the other players chew on each other while Impact Tremors and Purphoros count every new Tribble.',
        style: 'midrange', cmdr: 8, protect: ['Koloth, Tribble Hunter'],
        engine: ['Impact Tremors', 'Purphoros, God of the Forge', 'Witty Roastmaster', 'Molten Gatekeeper', 'Agate Instigator', 'Goblin Bombardment', 'Curse of Opulence', 'Sol Ring', 'Arcane Signet', 'Mind Stone', 'Fire Diamond', 'Ruby Medallion'],
        payoff: ['Shared Animosity', 'Insurrection', 'Coat of Arms', 'Avatar of Slaughter'], payoffNeed: 2
    },
    'M\'Baku, Jabari Chieftain': {
        win: 'Hand the crown to somebody else and let the whole table fight over it: creatures that attack the monarch get bigger and trample.',
        style: 'midrange', cmdr: 8,
        engine: ['Llanowar Elves', 'Elvish Mystic', 'Fanatic of Rhonas', 'Sakura-Tribe Elder', 'Toski, Bearer of Secrets', 'Garruk\'s Uprising', 'Beastmaster Ascension', 'Sol Ring', 'Arcane Signet'],
        payoff: ['Overwhelming Stampede', 'Pathbreaker Ibex', 'Rishkar\'s Expertise', 'Return of the Wildspeaker'], payoffNeed: 2
    },
    'Tibor and Lumia': {
        win: 'Blue spells lift a friend into the air, red spells sweep the ground for 1: stay above the storm with fliers and burn everybody else out.',
        style: 'spellslinger', cmdr: 6, protect: ['Tibor and Lumia'],
        engine: ['Guttersnipe', 'Talrand, Sky Summoner', 'Murmuring Mystic', 'Harmonic Prodigy', 'Archmage of Runes', 'Stormcatch Mentor', 'Basilisk Collar', 'Thermo-Alchemist', 'Sol Ring', 'Arcane Signet', 'Izzet Signet', 'Talisman of Creativity'],
        payoff: ['Rite of the Dragoncaller', 'Magma Opus', 'Grapeshot'], payoffNeed: 2
    },
    'Adun Oakenshield': {
        win: 'Nothing stays buried: creatures that kill something when they enter are sacrificed and bought back every turn with Adun.',
        style: 'midrange', cmdr: 7, protect: ['Adun Oakenshield'],
        engine: ['Stitcher\'s Supplier', 'Satyr Wayfinder', 'Sakura-Tribe Elder', 'Viscera Seer', 'Goblin Bombardment', 'Thousand-Year Elixir', 'Lightning Greaves', 'Grisly Salvage', 'Sol Ring', 'Arcane Signet', 'Fellwar Stone'],
        payoff: ['Living Death', 'Victimize', 'Greater Good'], payoffNeed: 2
    },
    'Vish Kal, Blood Arbiter': {
        win: 'Feed Vish Kal: a board of tokens becomes +1/+1 counters on a flying lifelinker, or the counters come off to shoot a creature.',
        style: 'midrange', cmdr: 7,
        engine: ['Bitterblossom', 'Ophiomancer', 'Pawn of Ulamog', 'Blood Artist', 'Zulaport Cutthroat', 'Cruel Celebrant', 'Bastion of Remembrance', 'Crypt Ghast', 'Thran Dynamo', 'Sol Ring', 'Arcane Signet', 'Orzhov Signet', 'Talisman of Hierarchy'],
        payoff: ['Victimize', 'Dictate of Erebos', 'Butcher of Malakir', 'Sanguine Bond'], payoffNeed: 2,
        // His two abilities are free, so the computer uses them for a reason: feed him for a lethal swing, or feed him just enough to shoot the best creature it can reach
        async abilities(P) {
            const v = onBfNamed(P, 'Vish Kal, Blood Arbiter'); if (!v || lostAbilities(v)) return;
            const grow = actsOf(v).find(a => a.cost && a.cost.sacPerm), kill = actsOf(v).find(a => a.p3RemoveAll); if (!grow || !kill) return;
            const cheap = () => P.bf.filter(x => x !== v && isCreature(x) && !x.isCommander && pow(x) > 0 && (x.token || creatureValue(x) <= 4 || /^(Bloodghast|Nether Traitor|Reassembling Skeleton|Bloodsoaked Champion|Kokusho, the Evening Star)$/.test(x.card.name))).sort((a, b) => pow(b) / permValue(b) - pow(a) / permValue(a));
            const feed = async need => { // sacrifice until he has `need` counters
                for (let i = 0; i < 25 && !G.over && onBf(v.uid) && v.counters < need; i++) {
                    const f = cheap()[0]; if (!f) return false;
                    P.sacPrefer = f; const did = await activate(P, v, grow); P.sacPrefer = null; await settle(); if (!did) return false;
                }
                return !G.over && onBf(v.uid) && v.counters >= need;
            };
            const food = cheap().reduce((a, x) => a + pow(x), 0);
            P.vishGo = G.turn;
            try {
                if (G.phase === 'main1' && canAttackWith(v)) { // a flying lifelinker nobody can block, big enough to finish somebody
                    const open = foes(P).filter(F => !F.bf.some(c => isCreature(c) && !c.tapped && canBlock(c, v)) && !(typeof hasPeace === 'function' && hasPeace(P.i, F.i))).sort((a, b) => a.life - b.life)[0];
                    if (open && open.life > pow(v) && open.life <= pow(v) + food) { plPol('vishLethal'); P.vishKeep = G.turn; await feed(v.counters + open.life - pow(v)); return; }
                }
                const reach = Math.max(0, v.counters) + food;
                const x = foes(P).flatMap(F => F.bf).filter(c => isCreature(c) && tou(c) - (c.dmg || 0) <= reach && creatureValue(c) >= 9 && validTargets(P, kill.effects[0], v).some(y => y.o === c)).sort((a, b) => creatureValue(b) - creatureValue(a))[0];
                if (x && await feed(tou(x) - (x.dmg || 0)) && onBf(x.uid)) { plPol('vishShot'); await activate(P, v, kill, { o: x }); await settle(); }
            } finally { P.vishGo = 0; P.sacPrefer = null; }
        }
    },
    'Chief Kyle, Transporter Tech': {
        win: 'Every land drop beams a creature out and back: Mulldrifter, Angel of Invention and Sower of Temptation all enter again and again.',
        style: 'midrange', cmdr: 9, protect: ['Chief Kyle, Transporter Tech'],
        engine: ['Wall of Omens', 'Spirited Companion', 'Cloudblazer', 'Mulldrifter', 'Panharmonicon', 'Conjurer\'s Closet', 'Land Tax', 'Archaeomancer\'s Map', 'Sword of the Animist', 'Burnished Hart', 'Claim Jumper', 'Sol Ring', 'Arcane Signet', 'Azorius Signet'],
        payoff: ['Moonshaker Cavalry', 'Eerie Interlude', 'Brago, King Eternal'], payoffNeed: 2
    },
    'Doc Samson, Super Psychiatrist': {
        win: 'Combo: Doc Samson taps for mana equal to his power. With an untapper (Staff of Domination: {3},{T} untap, {1} untap itself; or Umbral Mantle: {3},{Q} +2/+2) and power 5 (or 3 with the Mantle) every tap makes more than it costs: infinite mana. Cast and activate everything, then attack with a huge Samson or Kalonian Hydra.',
        style: 'ramp',
        engine: ['Hardened Scales', 'Ozolith, the Shattered Spire', 'Incubation Druid', 'Staff of Domination', 'Umbral Mantle', 'Kalonian Hydra', 'Sol Ring', 'Fyndhorn Elves', 'Gyre Sage', 'Moxite Refinery', 'Surestrike Trident', 'Magistrate\'s Scepter'],
        payoff: ['Hydra Broodmaster', 'Fangs of Kalonia', 'The Ooze', 'Ring of Three Wishes', 'Goblin Cannon', 'Return of the Wildspeaker', 'Temur Sabertooth', 'Gamma Grotesque', 'Origin of the Hulk'],
        protect: ['Doc Samson, Super Psychiatrist'], cmdr: 6,
        // With infinite mana the deck wins with Surestrike Trident: equip it, tap Samson to hit a player for his power, untap him (Staff {3} or Mantle), repeat.
        // Find the Trident (draw with Staff of Domination: {5},{T} draw, {1} untap it), cast it, then every opponent takes lethal.
        async post(P) {
            if (!infiniteNow(P) || G.over) return;
            const s = onBfNamed(P, 'Doc Samson, Super Psychiatrist'); if (!s || lostAbilities(s)) return;
            // Every other repeatable ability is worth doing over and over: counters, tokens, draw, pump, damage (owner, 2026-11-16)
            if (!P.infBusy) { P.infBusy = true; try { P.infActs = 0; await useInfiniteAbilities(P); if (P.infActs && !G.over) { await aiMain(P); await useInfiniteAbilities(P); } } finally { P.infBusy = false; } }
            // Goblin Cannon: its sacrifice happens as the ability resolves, so with infinite mana it is activated over and over (owner, 2026-11-18)
            { const gc = onBfNamed(P, 'Goblin Cannon'); if (gc && !G.over) { const ga = actsOf(gc)[0]; if (ga) { await activate(P, gc, ga); await settle(); } } }
            if (G.over) return;
            const isTr = o => o.card.name === 'Surestrike Trident';
            let tr = onBfNamed(P, 'Surestrike Trident');
            if (!tr && !P.hand.some(isTr) && onBfNamed(P, 'Staff of Domination')) {
                let n = 0;
                while (n < 90 && P.library.length > 6 && !P.hand.some(isTr) && !G.over) { drawCards(P, 1, true); n++; }
                if (n) log(`🔁 ${P.name} draws ${n} card${n === 1 ? '' : 's'} with Staff of Domination (untap it for {1} each time) looking for Surestrike Trident.`);
                await settle();
            }
            if (!tr) { const h = P.hand.find(isTr); if (h && canCastNow(P, h) && canPay(P, h)) { await castSpell(P, h, null); await settle(); } tr = onBfNamed(P, 'Surestrike Trident'); }
            if (!tr) return;
            const power = Math.max(1, pow(s));
            log(`🔁 ${P.name} equips Surestrike Trident to ${s.card.name}, taps him to deal ${power} to a player, untaps him and does it again, once for every opponent.`);
            plPol('tridentKill');
            for (const f of foes(P)) { if (G.over) break; damage(f, Math.max(power, f.life + 1), s); }
            await settle();
        },
        equipTo: { 'Umbral Mantle': 'Doc Samson, Super Psychiatrist', 'Sword of the Paruns': 'Doc Samson, Super Psychiatrist' },
        loops: [{
            name: 'Doc Samson, an untapper and his own mana',
            online(P) {
                const s = onBfNamed(P, 'Doc Samson, Super Psychiatrist'); if (!s || s.tapped || s.sick || lostAbilities(s)) return null;
                const x = pow(s);
                const staff = onBfNamed(P, 'Staff of Domination');
                if (staff && !staff.tapped && x >= 5) return { pump: 0, infinite: true };
                const mantle = P.bf.find(m => m.card.name === 'Umbral Mantle' && m.attachedTo === s.uid);
                if (mantle && x >= 3) return { pump: 999, target: s, infinite: true };
                return null;
            }, mana: 16, color: 'G',
        }],
    },
    'Hugh, First of Many': {
        win: 'Replicate every cheap artifact: rocks first, then pay for copies of Gearhulks, Vehicles and the Cyber-Controller. Big artifacts come down late, with lots of mana.',
        engine: ['Etherium Sculptor', 'Foundry Inspector', 'Sol Ring', 'Mind Stone', 'Arcane Signet', 'Thran Dynamo', 'Gilded Lotus', 'Cargo Ship', 'Worn Powerstone', 'Academy Manufactor', 'Powerstone Shard', 'Drafna, Founder of Lat-Nam'],
        payoff: ['Torrential Gearhulk', 'Noxious Gearhulk', 'The Cyber-Controller', 'Planet Killer', 'Consulate Dreadnought', 'Wurmcoil Engine', 'Ethersworn Sphinx', 'Organic Extinction', 'Battle of Wolf 359'], payoffNeed: 7, cmdr: 4,
    },
    'Kang the Conqueror': {
        win: 'Extra turns and "end the turn": Kang copies and flickers value, Time Stop and Discontinuity end the turn while Hurkyl\'s Final Meditation and Panharmonicon double up. Ramp, then chain turns.',
        engine: ['Panharmonicon', 'Displacer Kitten', 'Archaeomancer', 'Sol Ring', 'Mind Stone', 'Arcane Signet', 'Thran Dynamo', 'Gilded Lotus', 'Reed Richards, Smartest Man', 'Immortus, Master of Eternity'],
        payoff: ['Time Stop', 'Discontinuity', 'Hurkyl\'s Final Meditation', 'Silver Surfer, Cosmic Voyager', 'The Vision', 'Snap', 'See Double'], payoffNeed: 7, cmdr: 4,
    },
    'Gogo, Master of Mimicry': {
        win: 'Copy and ramp: Urza lands and rocks make mana, Replicating Ring, Aetherflux Conduit, Extravagant Replication and Kang copy the best thing on the table; Wurmcoil Engine and Conduit end games.',
        engine: ['Replicating Ring', 'Urza\'s Workshop', 'Urza\'s Tower', 'Urza\'s Mine', 'Urza\'s Power Plant', 'Sol Ring', 'Thran Dynamo', 'Arcane Signet', 'Grozoth', 'Aetheric Amplifier', 'High Tide', 'The Theorist, Jace Beleren'],
        payoff: ['Aetherflux Conduit', 'Extravagant Replication', 'Wurmcoil Engine', 'Kang the Conqueror', 'Artisan of Kozilek', 'Keiga, the Tide Star', 'Scuttling Doom Engine'], payoffNeed: 7, cmdr: 4,
    },
    'Astonishing Spider-Man': {
        win: 'Discard and wheel: Spider-Man discards the hand and draws it back; every discard pays off in damage (Glint-Horn Buccaneer, Magmakin Artillerist, Cool but Rude) and Underworld Breach / Teferi\'s Tutelage turn it into a win.',
        style: 'spellslinger',
        engine: ['Glint-Horn Buccaneer', 'Magmakin Artillerist', 'Marauding Mako', 'Scrounging Skyray', 'Cool but Rude', 'Sphinx\'s Tutelage', 'Teferi\'s Tutelage', 'Hobgoblin, Mantled Marauder', 'Misty Knight, Hero for Hire', 'Ivora, Insatiable Heir', 'Ashling, Rekindled'],
        payoff: ['Underworld Breach', 'Memory Deluge', 'Rush of Inspiration', 'Flame Blitz', 'Kazuul\'s Fury', 'Skycrash'], payoffNeed: 2, cmdr: 5,
    },
    // Piru (owner, 2026-12-02): make as many creatures as possible, THEN cast Piru for a huge life gain (lifelink) to fluff the life total so opponents can't race you; his death
    // deals 7 to every nonlegendary creature, so he only comes down once the board is wide (or the player is in trouble). The win is "whenever you gain life, target opponent loses that much".
    'Piru, the Volatile': {
        win: 'Go wide with tokens, then cast Piru and lifelink for a huge life total that opponents have to chew through; Sanguine Bond and Vito turn every point of life gained into life lost for an opponent, and Kambal drains for each token.',
        forceStyle: 'midrange', tune: { quiet: 0 },
        engine: ['Sanguine Bond', 'Vito, Thorn of the Dusk Rose', 'Kambal, Profiteering Mayor', 'Krenko, Tin Street Kingpin', 'Adeline, Resplendent Cathar', 'Rise of the Dark Realms', 'Genesis Chamber', 'Goblin Spymaster', 'Brash Taunter', 'The Queen of Dale', 'Judith, Carnage Connoisseur', 'Combat Calligrapher', 'Sol Ring', 'Arcane Signet', 'Command Chair'],
        payoff: ['Benevolent Offering', 'Call the Coppercoats', 'Germinate Recruits', 'Endless Foot Assault', 'Join the Collective', 'Cut of the Profits', 'Plague of Vermin', 'Grand Crescendo'], payoffNeed: 2, mana: 7, cmdr: 8,
        protect: ['Kambal, Profiteering Mayor', 'Vito, Thorn of the Dusk Rose'],
        // Piru waits for a wide board and enough mana to keep paying {R}{W}{B} each upkeep; he is cast anyway late, or when life is low (his lifelink is the defense)
        gate(P) {
            const creatures = P.bf.filter(isCreature).length, srcs = manaSources(P).length;
            if (P.life <= 15 || G.turn >= 14) return true;
            return creatures >= 4 && srcs >= 6;
        },
    },
    'Astarion, the Decadent': {
        win: 'Drain: gain or drain once, then Astarion doubles it at end step. Gray Merchant, Exsanguinate and Blood Tribute with a board of lifelinkers finish.',
        style: 'midrange',
        engine: ['Gifted Aetherborn', 'Vito, Thorn of the Dusk Rose', 'Elenda, Saint of Dusk', 'Rhox Faithmender', 'Phyrexian Arena', 'Sol Ring', 'Mind Stone'],
        payoff: ['Gray Merchant of Asphodel', 'Exsanguinate', 'Blood Tribute', 'Boon-Bringer Valkyrie', 'Debt to the Deathless', 'Essence Pulse'], payoffNeed: 2, cmdr: 5,
    },
    'Aurelia, the Law Above': {
        win: 'Go wide: attack with three or more creatures so Aurelia draws, five and she burns the table. Phoenixes come back attacking, Gisela doubles the damage.',
        style: 'tokens',
        engine: ['Flamewake Phoenix', 'Warcry Phoenix', 'Phoenix Chick', 'Inspiring Overseer', 'Healer\'s Hawk', 'Courier Hawk', 'Cartographer\'s Hawk', 'Sol Ring', 'Mind Stone'],
        payoff: ['Gisela, Blade of Goldnight', 'The Warring Triad', 'Anya, Merciless Angel', 'Avacyn, Angel of Hope', 'Magmaquake', 'Seize the Spoils'], payoffNeed: 3, cmdr: 5,
    },
    'Grizzlegom, Hurloon Hero': {
        win: 'Domain: land after land, every basic land type you control makes Grizzlegom\'s attack trigger count for more. Ramp, fix, attack with a huge Grizzlegom.',
        engine: ['Harrow', 'Branching Timeline', 'Summer Bloom', 'Escape to the Wilds', 'Primeval Herald', 'Fblthp, Knows the Way', 'Through the Forest Gate', 'Dal R\'El, Augment Orphan', 'Return of the Wildspeaker'],
        payoff: ['Genesis Wave', 'Full Throttle', 'Tromp the Domains', 'The Weatherseed Treaty', 'Seize the Day'], payoffNeed: 3, cmdr: 5,
    },
    'Super-Skrull': {
        win: 'Ramp into the activated abilities (owner, 2026-11-16): make as much mana as possible, then spend it every turn on Super-Skrull\'s four abilities: {5}{U} draw four, {2}{W} a 0/4 Wall, {3}{G} +4/+4, {4}{R} 4 damage. Rocks, rituals and cost reducers (Training Grounds, Zirda, Biomancer\'s Familiar) come first; High Alert, Doran and The Kingpin of Crime turn the Walls into damage.',
        style: 'ramp',
        engine: ['Sol Ring', 'Arcane Signet', 'Thran Dynamo', 'Worn Powerstone', 'Everflowing Chalice', 'Hedron Archive', 'Lotus Petal', 'Dark Ritual', 'Astral Cornucopia', 'Relic of Sauron', 'Moonsilver Key', 'Training Grounds', 'Zirda, the Dawnwaker', 'Biomancer\'s Familiar', 'Wilderness Reclamation', 'Three Visits', 'Skyshroud Claim', 'Demonic Tutor', 'Vampiric Tutor', 'Victory Chimes'],
        payoff: ['High Alert', 'The Kingpin of Crime', 'Doran, Besieged by Time', 'Exsanguinate', 'Atraxa, Grand Unifier'], payoffNeed: 4, mana: 8, cmdr: 8,
        // With mana to spare, draw four before small removal: mana turns into cards
        async abilities(P) {
            const sk = onBfNamed(P, 'Super-Skrull'); if (!sk || lostAbilities(sk)) return;
            for (let k = 0; k < 3 && !G.over; k++) {
                const a = actsOf(sk).find(x => x.effects.some(e => e.t === 'draw' && e.n === 4));
                if (!a || !canActivate(P, sk, a) || availableMana(P) < 6 || P.hand.length > 5 || P.library.length < 10) return;
                if (!await activate(P, sk, a, { p: P })) return;
                plPol('skrullDraw');
            }
        },
    },
    'Jadzi, Oracle of Arcavios': {
        win: 'Ramp and draw until the library is nearly empty: Journey to the Oracle (Jadzi\'s back side) and bounce lands jump the mana forward, draw triggers (Tutelages, Tatyova, landfall creatures) turn every land into cards, token copies of lands and Rampant Frogantua / big landfall bodies put on pressure, and a storm spell (Temporal Cascade, Genesis Wave, Windfall, Pull from Tomorrow, Avenger of Zendikar) finishes.',
        // A slow start and a huge end game, but not a hiding deck: it attacks when its big creatures are safe (owner, 2026-11-25)
        forceStyle: 'midrange', tune: { quiet: 0, openAttack: 1 },
        pushers: ['Rampant Frogantua', 'Beanstalk Giant', 'Multani, Yavimaya\'s Avatar', 'Cultivator Colossus', 'Ulvenwald Hydra', 'Harmonious Grovestrider', 'Sandman, Shifting Scoundrel', 'Aesi, Tyrant of Gyre Strait', 'Tangled Florahedron'],
        engine: ['Tatyova, Benthic Druid', 'Sphinx\'s Tutelage', 'Teferi\'s Tutelage', 'Cultivate', 'Sol Ring', 'Eternal Witness', 'Timeless Witness', 'Rampant Frogantua', 'Aesi, Tyrant of Gyre Strait', 'Wonderscape Sage', 'Disciple of Freyalise', 'Journey of Discovery', 'Simic Growth Chamber', 'Frantic Search', 'Game Plan', 'Cultivator Colossus', 'Beanstalk Giant', 'Ulvenwald Hydra', 'Urza\'s Tower', 'Urza\'s Mine', 'Urza\'s Power Plant', 'Hunting Pack'],
        payoff: ['Genesis Wave', 'Temporal Cascade', 'Doppelgang', 'Avenger of Zendikar', 'Windfall', 'Pull from Tomorrow', 'Feed the Pack', 'Hydroelectric Specimen', 'Step Between Worlds'], payoffNeed: 3, mana: 8, cmdr: 6,
        // The storm finish: Weather the Storm waits until the planner finds a chain; then the cheap spells that untap lands go first (each one a Magecraft trigger), Weather the Storm last.
        hold: ['Weather the Storm'],
        async pre(P) {
            if (P.stormTried === G.turn || G.over) return; P.stormTried = G.turn;
            const sp = stormPlan(P); if (!sp || !sp.go) return;
            log(`🌩️ ${P.name} lines up a storm: ${sp.chain.map(o => o.card.name).join(', ') || 'no cantrips'}, then Weather the Storm for ${sp.storm} copies (about ${sp.triggers} Magecraft triggers).`);
            for (const o of sp.chain) {
                if (G.over || !P.hand.includes(o) || !canCastNow(P, o) || !canPay(P, o)) continue;
                const tgt = o.card.name === 'Snap' ? { o: P.bf.filter(isCreature).sort((a, b) => permValue(a) - permValue(b))[0] } : null;
                await castSpell(P, o, tgt); await settle();
            }
            if (G.over) return;
            const fin = P.hand.find(o => o.card.name === 'Weather the Storm');
            if (fin && canCastNow(P, fin) && canPay(P, fin)) { P.stormGoTurn = G.turn; await castSpell(P, fin, null); await settle(); plPol('stormFinish'); }
        },
    },
    'Torgaar, Famine Incarnate': {
        win: 'Sacrifice and recursion: fill the graveyard, sacrifice creatures (Torgaar halves every life total, Exsanguinate and Finale finish) and rebuy them with Midnight Reaper and Reassembling Skeleton.',
        style: 'midrange',
        engine: ['Midnight Reaper', 'Reassembling Skeleton', 'Morbid Opportunist', 'Boggart Trawler', 'Hedron Archive', 'Sol Ring', 'Victimize', 'Another Chance'],
        payoff: ['Exsanguinate', 'Finale of Eternity', 'Game Over', 'Torgaar, Famine Incarnate', 'Tallyman of Nurgle', 'Shredder, Shadow Master'], payoffNeed: 3, cmdr: 5,
    },
    'Nog, Ambitious Cadet': {
        win: 'Lands and the graveyard: grow Nog from Rogue to Scout to Officer (extra land drops, lands from the graveyard), Gitrog and landfall draw cards, Planet tokens and recursion refill the table.',
        engine: ['The Gitrog Monster', 'Scrib Nibblers', 'Exploration Broodship'], payoff: [], cmdr: 5,
    },
    'Rukarumel, Biologist': {
        win: 'Typal: Rukarumel makes every nontoken creature the chosen type, so Slivers, changelings, Herald\'s Horn and Mirror Entity all work together; go wide and pump.',
        style: 'tokens',
        engine: ['Maskwood Nexus', 'Herald\'s Horn', 'Sol Ring', 'Mind Stone', 'Arcane Signet'], payoff: ['Mirror Entity', 'Crystalline Sliver', 'Virulent Sliver', 'Ward Sliver'], payoffNeed: 3, cmdr: 5,
    },
    'U.S. Agent, John Walker': {
        win: 'Blink and Equipment: Panharmonicon and Elesh Norn double enters triggers, Astral Slide and Flickerwisp flicker them, Auras and Equipment stay on the right creature.',
        engine: ['Panharmonicon', 'Elesh Norn, Mother of Machines', 'Sol Ring', 'Mind Stone', 'Arcane Signet'], payoff: [], cmdr: 5,
    },
    'Lorehold, the Historian': {
        win: 'Miracle: every instant and sorcery has miracle {2}. Draw big spells (Gearhulks, mass recursion) at the top of the library with mana ready.',
        engine: ['Sol Ring', 'Mind Stone', 'Arcane Signet', 'Thran Dynamo', 'Worn Powerstone'], payoff: ['Torrential Gearhulk', 'Noxious Gearhulk'], payoffNeed: 6, cmdr: 5,
    },
    'Plargg and Nassari': {
        win: 'Chaos: cast spells from every library, goad everything (Disrupt Decorum, Grenzo), copy spells cast from exile and let the Eldrazi annihilate the table.',
        style: 'aggro',
        engine: ['Spider-Verse', 'Nalfeshnee', 'Wand of Wonder', 'Sol Ring', 'Mind Stone', 'Arcane Signet'], payoff: ['Disrupt Decorum', 'Grenzo, Havoc Raiser'], payoffNeed: 4, cmdr: 5,
    },
    'Jenova, Ancient Calamity': {
        win: 'Graveyard, sacrifice and Mutants: mill and sacrifice to fill the graveyard, then reanimate and put counters on Mutants; Ruric Thar, Doomgape and Hapatra end games.',
        style: 'midrange',
        engine: ['Sol Ring', 'Mind Stone', 'Arcane Signet', 'Thran Dynamo', 'Hapatra, the Desert Fang', 'Pizza Face, Gastromancer'],
        payoff: ['Doomgape', 'Ruric Thar, Magecrusher', 'Behold the Sinister Six!', 'Agadeem\'s Awakening'], payoffNeed: 3, cmdr: 5,
    },
    'Terra, Magical Adept': {
        win: 'Summon sagas: five colors of mana (Chromatic Lantern, Yuna, Sylvan Library), then Final Fantasy Summon sagas and recursion every turn.',
        engine: ['Chromatic Lantern', 'Yuna, Grand Summoner', 'Sylvan Library', 'Sol Ring', 'Arcane Signet', 'Mind Stone'], payoff: ['Summon: Primal Odin', 'Summon: Anima', 'Summon: Valefor', 'Summon: Shiva'], payoffNeed: 3, cmdr: 5,
    },
    'Urianger Augurelt': {
        win: 'Abuse the commander\'s tap abilities (owner, 2026-11-16): Draw Arcanum exiles the top card face down, Play Arcanum lets you play those exiled cards for {2} less (and gain 2 life). Both need {T}, so untappers (Unbender Tine, Vizier of Tumbling Sands, Fatestitcher, Freed from the Real, Thousand-Year Elixir) let him do both in a turn. Stock up the exile with Draw Arcanum, then cast bombs (Lyra, Archangel of Thune, Absolute Virtue, Serra\'s Emissary, Teferi) two mana cheaper.',
        style: 'midrange',
        engine: ['Unbender Tine', 'Vizier of Tumbling Sands', 'Fatestitcher', 'Freed from the Real', 'Thousand-Year Elixir', 'Patriar\'s Seal', 'Sol Ring', 'Arcane Signet', 'Talisman of Progress', 'Gilded Lotus', 'Chromatic Lantern', 'Commander\'s Sphere', 'Moonsilver Key'],
        payoff: ['Lyra, Archangel of Dawn', 'Lyra Dawnbringer', 'Archangel of Thune', 'Avacyn, Angel of Hope', 'Absolute Virtue', 'Serra\'s Emissary', 'Teferi, Who Slows the Sunset', 'Ob Nixilis, the Ascended', 'Ultimate Magic: Holy', 'Seraph of the Sword'], payoffNeed: 2, cmdr: 8,
        // Before the main phase: with cards waiting in exile and mana to cast them, Play Arcanum first (cheaper spells). After it: Draw Arcanum to fill the exile.
        async pre(P) {
            const u = onBfNamed(P, 'Urianger Augurelt'); if (!u || u.tapped || u.sick || lostAbilities(u)) return;
            const a = actsOf(u).find(x => x.effects.some(e => e.id === 'sl_urianger2'));
            const waiting = P.exile.filter(c => c.slUri === u.uid);
            const worth = waiting.some(c => Rx(c).kind === 'land' ? P.landsPlayed < landLimit(P) : availableMana(P) >= Math.max(1, (c.card.cmc || 0) - 2));
            if (a && worth && canActivate(P, u, a) && await activate(P, u, a)) plPol('uriPlay');
        },
        async post(P) {
            const u = onBfNamed(P, 'Urianger Augurelt'); if (!u || u.tapped || u.sick || lostAbilities(u)) return;
            const a = actsOf(u).find(x => x.effects.some(e => e.id === 'sl_urianger1'));
            if (a && P.library.length > 6 && canActivate(P, u, a) && await activate(P, u, a)) plPol('uriDraw');
        },
    },
    'Beorn the Fierce': {
        win: 'Mana dorks into big green creatures: Famished Worldsire, Wargling and Selvala, then attack with the biggest bears.',
        style: 'ramp',
        engine: ['Llanowar Elves', 'Fyndhorn Elves', 'Selvala, Heart of the Wilds', 'Sol Ring', 'Wood Elves'], payoff: ['Famished Worldsire', 'Wargling', 'Part in Friendship'], payoffNeed: 3, cmdr: 5,
    },
    'Big Bertha': {
        win: 'Mutant counters: grow creatures with +1/+1 counters and mana from the biggest creature, then trample over the table.',
        style: 'ramp', engine: ['Incubation Druid', 'Bighorner Rancher', 'Sol Ring'], payoff: [], cmdr: 5,
    },
    'Othelm, Sigardian Outcast': {
        win: 'A toolbox of sacrifice and recursion: creatures with enter and leave triggers (Wernog, Karmic Guide, Reveillark, Eternal Witness, Priest of Fell Rites) die or are sacrificed, Othelm ({2},{T}) returns what died this turn, and every cycle makes Clues, draws and drains.',
        forceStyle: 'midrange', tune: { quiet: 0, openAttack: 1 },
        pushers: ['Troll of Khazad-dûm', 'Ulvenwald Hydra', 'Burning-Rune Demon', 'Crash of Rhino Beetles', 'Braulios of Pheres Band', 'Sandman, Shifting Scoundrel', 'Malboro', 'Angel of the Ruins', 'Reveillark'],
        engine: ['Sol Ring', 'Mind Stone', 'Arcane Signet', 'Wernog, Rider\'s Chaplain', 'Karmic Guide', 'Reveillark', 'Eternal Witness', 'Timeless Witness', 'Priest of Fell Rites', 'Deadly Dispute', 'Cauldron of Essence', 'High Market', 'Havengul Laboratory', 'Sakura-Tribe Elder', 'Burnished Hart', 'Dimir House Guard', 'Merchant of Truth', 'Athreos, God of Passage', 'Shadowheart, Dark Justiciar', 'Obsessive Pursuit', 'Witch Enchanter', 'Nyla, Shirshu Sleuth', 'Yavimaya Elder', 'Primeval Herald'],
        payoff: ['Momentous Fall', 'Pitiless Carnage', 'Behold the Sinister Six!', 'Bala Ged Recovery', 'Nurgle\'s Conscription', 'Rise of the Dark Realms', 'Genesis Wave', 'Magus of the Balance', 'What Must Be Done', 'Sylvan Reclamation'], payoffNeed: 2, cmdr: 6,
        // Othelm: {2}, {T}: return a creature card that went to the graveyard from the battlefield this turn. Bring back the one with the best enter trigger (Wernog first) with spare mana.
        async abilities(P) {
            const o = onBfNamed(P, 'Othelm, Sigardian Outcast'); if (!o || lostAbilities(o) || o.tapped || o.sick) return;
            // The loop: with a free or cheap sacrifice outlet (High Market, Cauldron of Essence) and 2 spare mana, sacrifice a creature with enter and leave triggers, then Othelm returns it
            if (!P.othLoop || P.othLoop.turn !== G.turn) P.othLoop = { turn: G.turn, n: 0 };
            const LOOP = new Set(['Wernog, Rider\'s Chaplain', 'Karmic Guide', 'Reveillark', 'Eternal Witness', 'Timeless Witness', 'Priest of Fell Rites', 'Primeval Herald', 'Sakura-Tribe Elder', 'Burnished Hart']);
            while (P.othLoop.n < 2 && !G.over && !o.tapped) {
                const tgt = P.bf.find(c => isCreature(c) && LOOP.has(c.card.name) && !c.token && c !== o);
                const outlet = P.bf.find(x => !x.tapped && /^(High Market|Cauldron of Essence)$/.test(x.card.name) && actsOf(x).some(ac => ac.cost && (ac.cost.sacCreature || ac.cost.sacPerm) && canActivate(P, x, ac)));
                if (!tgt || !outlet || availableMana(P) < (outlet.card.name === 'High Market' ? 2 : 6)) break;
                const oa = actsOf(outlet).find(ac => ac.cost && (ac.cost.sacCreature || ac.cost.sacPerm));
                P.sacPrefer = tgt; let did = false; try { did = await activate(P, outlet, oa, oa.effects.some(e => /target/i.test(JSON.stringify(e))) ? { o: P.gy.find(c => /Creature/.test(c.card.type)) } : undefined); } finally { P.sacPrefer = null; }
                P.othLoop.n++; if (!did) break; await settle(); plPol('othelmLoop');
                break;
            }
            const a = actsOf(o).find(x => /Return it to the battlefield/i.test(JSON.stringify(x.effects || '')) || x.cost && x.cost.tap);
            if (!a || !canActivate(P, o, a) || availableMana(P) < 2) return;
            const fresh = P.gy.filter(c => /Creature/.test(c.card.type) && (c.diedAtTurn === G.turn || c.sx_leftBf === G.turn));
            if (!fresh.length) return;
            const best = fresh.slice().sort((x, y) => (/Wernog/.test(y.card.name) - /Wernog/.test(x.card.name)) || ((DECK_PLANS['Othelm, Sigardian Outcast'].engineSet || new Set()).has(y.card.name) - (DECK_PLANS['Othelm, Sigardian Outcast'].engineSet || new Set()).has(x.card.name)) || ((y.card.cmc || 0) - (x.card.cmc || 0)))[0];
            if (await activate(P, o, a, { o: best })) plPol('othelmBack');
        },
    },
    'Samut, Hazoret\'s Champion': {
        win: 'Red ramp into bombs: rocks, rituals and Skullclamp / Wheel of Fortune draw, then Terror of the Peaks, Goldspan Dragon, Inferno Titan and Embercleave with 7 or 8 mana.',
        style: 'ramp',
        engine: ['Sol Ring', 'Mana Vault', 'Gilded Lotus', 'Thran Dynamo', 'Jeska\'s Will', 'Seething Song', 'Skullclamp', 'Wheel of Fortune'],
        payoff: ['Terror of the Peaks', 'Goldspan Dragon', 'Inferno Titan', 'Bonehoard Dracosaur', 'Embercleave'], payoffNeed: 3, mana: 7, cmdr: 3,
    },
    'Samut, the Driving Force': {
        win: 'Speed: start your engines, hit opponents to raise speed to max, then Paradigm and Mercenary payoffs and extra combats.',
        style: 'aggro', engine: ['Sol Ring'], payoff: ['Devastating Onslaught', 'Become the Avalanche', 'Full Throttle'], payoffNeed: 2, cmdr: 5,
    },
    'Odric, Lunarch Marshal': {
        win: 'Keyword sharing: Odric gives every creature the keywords any creature has; build a board of different keywords and attack.',
        style: 'midrange', engine: ['Sol Ring', 'Mind Stone'], payoff: [], cmdr: 5,
    },
    'Jean-Luc Picard, Luminary': {
        win: 'Officers, Spacecraft and card draw: station the Spacecraft, draw with Seek, and attack with Officers.', style: 'midrange', engine: ['Sol Ring'], payoff: [], cmdr: 5,
    },
    'Worf, Defiant Commander': {
        win: 'Battlefront: attack several opponents at once for Klingon payoffs, Warrior tokens and goad.', style: 'aggro', engine: ['Sol Ring'], payoff: [], cmdr: 5,
    },
    'Commander Spock': {
        win: 'Exploration: differently named lands, Strange new worlds and landfall.', style: 'ramp', engine: ['Sol Ring'], payoff: [], cmdr: 5,
    },
    'The Borg Queen': {
        win: 'Assimilate creatures, make Borg tokens and build Spacecraft, then overwhelm with the assimilated board.', style: 'midrange', engine: ['Sol Ring'], payoff: [], cmdr: 5,
    },
};

// Auto plans (2026-11-19, owner: "use EDHREC synergy"): for a commander with no hand-written plan, the cards EDHREC says its decks play far more than other decks (synergy 0.25+,
// in 20%+ of decks) are its engine, so the computer casts them sooner. spellslinger/data/auto-plans.json is written by `node tools/build_auto_plans.js`.
// `AI_TUNE.autoPlans` (lab: `--tune autoPlans=0` to disable, default 1): switches on EDHREC auto-plans for 1,354 commanders.
AI_TUNE.autoPlans = 1;
const AUTO_PLANS = {}; let autoPlansLoaded = false;
async function loadAutoPlans() {
    try { const r = await fetch('spellslinger/data/auto-plans.json'); const j = r.ok ? await r.json() : null; if (j && j.plans) Object.assign(AUTO_PLANS, j.plans); } catch (e) { /* no data: auto plans stay off */ }
    autoPlansLoaded = true;
}
loadAutoPlans();
const AUTO_PLAN_OBJ = {};
function autoPlanFor(name, P) {
    if (!tn(P, 'autoPlans') || !AUTO_PLANS[name]) return null;
    return AUTO_PLAN_OBJ[name] || (AUTO_PLAN_OBJ[name] = { win: 'EDHREC synergy: play the cards its decks play far more than other decks', engine: AUTO_PLANS[name], payoff: [], payoffNeed: 2, cmdr: 0, auto: true });
}
// Which plan a player is playing: found by commander name, cached
function planOf(P) {
    if (!P || P.planKey === null) return null;
    if (P.planKey === undefined) {
        const c = [...P.command, ...P.bf, ...P.hand, ...P.gy].find(x => x.isCommander && (DECK_PLANS[x.card.name] || autoPlanFor(x.card.name, P)));
        P.planKey = c ? c.card.name : (autoPlansLoaded ? null : undefined);
        if (P.planKey) { const pl = DECK_PLANS[P.planKey] || autoPlanFor(P.planKey, P); pl.engineSet = pl.engineSet || new Set(pl.engine); pl.payoffSet = pl.payoffSet || new Set(pl.payoff); pl.protectSet = pl.protectSet || new Set(pl.protect || []); if (pl.forceStyle && PLAYSTYLES[pl.forceStyle]) P.aiStyle = pl.forceStyle; if (pl.tune) P.tune = Object.assign({}, pl.tune, P.tune || {}); if (pl.style && !P.aiStyle && PLAYSTYLES[pl.style]) P.aiStyle = pl.style; }
    }
    return P.planKey ? (DECK_PLANS[P.planKey] || autoPlanFor(P.planKey, P)) : null;
}
// Is the engine running? Enough engine pieces on the battlefield, or enough mana sources, or a loop is online
function planReady(P, pl) {
    if (P.planLoopTurn === G.turn) return true;
    const key = `${G.turn}:${P.bf.length}`; // scores are asked for many times a turn; the answer only changes when the battlefield does
    if (P.planReadyKey === key) return P.planReadyVal;
    const need = pl.payoffNeed || 1;
    const v = countNamed(P, pl.engine) >= need || manaSources(P).length >= (pl.mana || 8);
    P.planReadyKey = key; P.planReadyVal = v;
    return v;
}

// Scores: engine pieces come sooner, payoffs wait for the engine, the commander is worth casting
{
    const base = aiScoreBase;
    aiScoreBase = function (P, o, target) {
        let s = base.apply(this, arguments);
        if (!planOn(P)) return s;
        const pl = planOf(P); if (!pl || !o || !o.card) return s;
        const n = o.card.name;
        if (pl.hold && pl.hold.includes(n) && P.stormGoTurn !== G.turn) { plPol('stormHeld'); return 0; } // a storm finisher waits for the storm planner (Jadzi)
        if (pl.gate && o.isCommander && s > 0 && pl.gate(P, o) === false) { plPol('gateHeld'); return 0; } // the commander waits for its setup (Piru: a wide board first)
        if (pl.engineSet.has(n)) { if (s <= 0 && ['artifact', 'enchantment', 'creature'].includes(Rx(o).kind)) s = 4; if (s > 0) { s += 5; plPol('engineScore'); } }
        else if (pl.payoffSet.has(n) && s > 0) { if (planReady(P, pl)) s += 4; else { s = s * 0.6; plPol('payoffHeld'); } }
        if (s > 0 && pl.cmdr && o.isCommander) s += pl.cmdr;
        return s;
    };
}


// A plan can name the creature it wants to sacrifice next (Othelm's loop: sacrifice Wernog, bring him back, get the Clues again)
{
    const sf = sacFodder;
    sacFodder = function (P, src, kind) {
        if (P && P.sacPrefer && /creature/.test(String(kind))) { const c = P.bf.find(x => x === P.sacPrefer && isCreature(x)); if (c) return c; }
        return sf.apply(this, arguments);
    };
}

// Keep the engine creature home unless the attack is lethal or the loop already ran this turn
{
    const base = aiChooseAttackers;
    aiChooseAttackers = function (P) {
        let chosen = base.apply(this, arguments);
        if (planOn(P) && chosen) {
            // Plan "pushers" (owner, 2026-11-25: Rampant Frogantua is in the Jadzi deck to attack): a creature the deck wants to swing with attacks whenever no untapped blocker at the table kills it
            const pp = planOf(P);
            if (pp && pp.pushers) {
                const names = new Set(pp.pushers), foesBf = foes(P).flatMap(F => F.bf.filter(o => isCreature(o) && !o.tapped));
                const add = P.bf.filter(o => names.has(o.card.name) && !chosen.includes(o) && canAttackWith(o) && adm(o) > 0 && !foesBf.some(b => canBlock(b, o) && combatKills(b, o)));
                if (add.length) { chosen = [...chosen, ...add]; plPol('pushers'); }
            }
        }
        if (!planOn(P) || !chosen || !chosen.length) return chosen;
        const pl = planOf(P); if (!pl || !pl.protectSet.size || P.planLoopTurn === G.turn) return chosen;
        const lowest = Math.min(...foes(P).map(x => x.life), 99);
        const keep = chosen.filter(o => !(pl.protectSet.has(o.card.name) && pow(o) < lowest));
        if (keep.length < chosen.length) plPol('protected');
        return keep;
    };
}

const pre_ = (P, pl) => pl.pre(P);
// Combos: at the start of the computer's main phase (and again after it has played more), check each loop
async function planGoOff(P) {
    const pl = planOf(P); if (!pl || !pl.loops || P.planLoopTurn === G.turn) return;
    for (const lp of pl.loops) {
        const on = lp.online(P); if (!on) continue;
        P.planLoopTurn = G.turn;
        if (on.infinite) giveInfiniteMana(P, lp.name);
        else { P.keepPoolTurn = G.turn; P.pool = (P.pool || []).concat(Array(lp.mana).fill(lp.color)); log(`🔁 ${P.name} loops ${lp.name} (counted as ${lp.mana} mana this turn).`); plPol('loops'); }
        if (on.pump && on.target) { on.target.tp += on.pump; on.target.tq += on.pump; log(`${on.target.card.name} gets +${on.pump}/+${on.pump} from the loop (every pass pumps him again).`); }
        return;
    }
}
{
    const am = aiMain;
    aiMain = async function (P) {
        if (planOn(P) && G.active === P.i && !G.over) {
            const pl = planOf(P);
            if (pl) {
                // Equipment that belongs on one creature goes there first
                for (const [eq, who] of Object.entries(pl.equipTo || {})) {
                    const e = onBfNamed(P, eq), c = onBfNamed(P, who);
                    if (e && c && e.attachedTo !== c.uid && Rx(e).isEquipment) { try { if (await equip(P, e, c)) plPol('equips'); } catch (err) { /* keep playing */ } }
                }
                await planGoOff(P);
                if (pl.pre) { try { await pre_(P, pl); } catch (err) { /* keep playing */ } }
            }
        }
        let r = await am.apply(this, arguments);
        if (planOn(P) && G.active === P.i && !G.over && planOf(P)) {
            const before = P.planLoopTurn;
            await planGoOff(P);
            if (P.planLoopTurn === G.turn && !G.over && (before !== G.turn || true)) r = await am.apply(this, arguments);
        }
        if (planOn(P) && G.active === P.i && !G.over) { const pl2 = planOf(P); if (pl2 && pl2.post) { try { await pl2.post(P); } catch (err) { /* keep playing */ } } }
        return r;
    };
}

// Abilities: a plan may spend mana on its commander's abilities before the generic ability loop does (Super-Skrull: draw four before small removal)
{
    const ab = aiUseAbilities;
    aiUseAbilities = async function (P) {
        if (planOn(P) && !G.over) { const pl = planOf(P); if (pl && pl.abilities) { try { await pl.abilities(P); } catch (err) { /* keep playing */ } } }
        return ab.apply(this, arguments);
    };
}

// A person at the table is offered the loop too: when the combo is online in their main phase, once a turn, they choose to loop (nothing happens by itself)
function loopOfferFor(P) {
    const pl = planOf(P); if (!pl || !pl.loops || P.isAI) return null;
    for (const lp of pl.loops) { const on = lp.online(P); if (on && on.infinite) return { lp, on }; }
    return null;
}
async function offerLoop(P) {
    const f = loopOfferFor(P); if (!f) return;
    P.loopAsked = G.turn;
    const card = onBfNamed(P, 'Doc Samson, Super Psychiatrist');
    const yes = await askYes(P, `${f.lp.name}: tap, pay to untap, repeat. That makes infinite mana this turn. Loop it?`, { card: card && card.card, yes: 'Loop (infinite mana)', no: 'Not now' });
    if (!yes || G.over) return;
    P.planLoopTurn = G.turn; giveInfiniteMana(P, f.lp.name);
    if (f.on.pump && f.on.target) { f.on.target.tp += f.on.pump; f.on.target.tq += f.on.pump; log(`${f.on.target.card.name} gets +${f.on.pump}/+${f.on.pump} from the loop.`); }
    renderGame();
}
setInterval(() => {
    try {
        if (typeof G === 'undefined' || !G || G.over || AUTOPLAY || window.__LAB || G.hotseat) return;
        const P = G.players.find(x => !x.isAI && !x.out); if (!P || G.active !== P.i || !MAIN.includes(G.phase) || G.busy || G.mode || G.stack.length || window.__ask || document.querySelector('#modalHost .modal') || P.loopAsked === G.turn || P.planLoopTurn === G.turn) return;
        if (loopOfferFor(P)) offerLoop(P);
    } catch (e) { /* ignore */ }
}, 800);
