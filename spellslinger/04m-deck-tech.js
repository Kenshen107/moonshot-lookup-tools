// Spellslinger Duels - Deck Tech for the Creator Studio (2026-12-28, owner's request). Reads a saved Commander deck and works out what a deck-tech video needs:
// themes, how it wins, package counts and curve, the signature cards, budget gems and upgrades. 04l-creator-studio.js sends the result to Creator_Slides.html, which draws it.
//   - What a card DOES is read from its own text here, so it works for any card, also ones the game can't play yet. It is pattern matching: the cards behind every number
//     are on the slide's edit panel, so a person can check and change them.
//   - What OTHER decks do (deck counts, synergy, themes, combos) comes from EDHREC's page for the commander. Without it the slides still build and say so.
const dtText = c => [c.text, c.back && c.back.text].filter(Boolean).join('\n').replace(/\([^)]*\)/g, '').replace(/[’]/g, "'");
const dtType = c => [c.type, c.back && c.back.type].filter(Boolean).join(' // ');
const dtLand = c => /\bLand\b/.test(c.type || '');
const dtShort = c => String(c.name || '').split(',')[0].split(' // ')[0];

// ---- Packages (a card counts in every package it fills) ----
const DT_PACKAGES = [
    { key: 'lands', name: 'Lands', min: 33, max: 38 }, { key: 'ramp', name: 'Ramp', min: 10, max: 14 }, { key: 'draw', name: 'Card draw', min: 10, max: 14 },
    { key: 'removal', name: 'Targeted removal', min: 8, max: 12 }, { key: 'wipe', name: 'Board wipes', min: 2, max: 4 }, { key: 'protect', name: 'Protection', min: 3, max: 6 }
];
const DT_NUM = '(?:a|an|one|two|three|four|five|six|seven|eight|ten|x|\\d+|that many|cards equal|up to \\w+)';
function dtRoles(c) {
    if (dtLand(c)) return [];
    const t = dtText(c), ty = dtType(c), out = [];
    const perm = !/\b(Instant|Sorcery)\b/.test(c.type || '');
    if (/\badd (?:\{|(?:one|two|three|four|five|x|\d+|an amount of|an additional|twice|that much|mana)\b)/i.test(t) || /search your library for [^.]*\b(?:land|plains|island|swamp|mountain|forest)\b[^.]*\bput[^.]*onto the battlefield/i.test(t)
        || /create [^.]*treasure tokens?/i.test(t) || /put (?:a|up to \w+) land cards? from your hand onto the battlefield/i.test(t) || /play (?:an|two|any number of) additional lands?/i.test(t)) out.push('ramp');
    // Your own draws only: "target opponent draws" and "each opponent draws" don't count
    if (t.split(/(?<=[.\n])/).map(s => s.replace(/^\s*(?:whenever|when|if) [^,]*,/i, '')).some(s => new RegExp(`\\bdraws? ${DT_NUM}\\b[^.]*\\bcards?|\\bdraw cards equal`, 'i').test(s) && !/\b(?:opponents?|its controller|that player|its owner) (?:may )?draws?\b/i.test(s))
        || /(?:look at|reveal) the top [^.]*cards?[^]*\bput[^.]*into your hand/i.test(t) || /exile the top [^]*you may (?:play|cast)/i.test(t)) out.push('draw');
    const wipe = /\b(?:destroy|exile) (?:all|each)\b(?! other cards| cards)[^.]*\b(?:creatures?|permanents?|artifacts?|enchantments?|planeswalkers?|nonland)/i.test(t) || /\b(?:all|each) (?:other )?creatures? (?:gets?|get) -/i.test(t)
        || /damage to each (?:other )?(?:creature|nontoken)/i.test(t) || /return (?:all|each) [^.]*(?:creatures|permanents)[^.]*owners?'? hands?/i.test(t) || /each (?:player|opponent) sacrifices (?:all|\w+ creatures)/i.test(t) || /\boverload\b/i.test(t) && /\b(?:destroy|return|damage)\b/i.test(t);
    if (wipe) out.push('wipe');
    const aim = '(?:up to \\w+ )?(?:other )?target (?:[\\w,\\- ]+ )?(?:creature|permanent|artifact|enchantment|planeswalker)s?\\b';
    if (new RegExp(`\\b(?:destroy|exile) ${aim}(?! card)(?! you control)`, 'i').test(t) && !/exile (?:up to \w+ )?(?:other |another )?target [^.]*you control/i.test(t) || /\bcounter target (?:[\w,\- ]+ )?(?:spell|ability)/i.test(t)
        || /deals? (?:\d+|x|damage equal[^.]*?|that much) ?damage[^.]* to (?:any target|(?:up to \w+ )?target (?:[\w\- ]+ )?creature)/i.test(t) || new RegExp(`return ${aim}[^.]*to its owner's hand`, 'i').test(t) && !/target creature you control/i.test(t)
        || /target (?:opponent|player) sacrifices (?:a|an)\b/i.test(t) || /each (?:opponent|player) sacrifices an? (?:nontoken )?creature/i.test(t) || /target creature gets -\d+\/-[1-9x]/i.test(t) || /\bfights? (?:up to one )?target creature/i.test(t)) out.push('removal');
    if (/\b(?:creatures?|permanents?|you|commander)\b[^.]*\b(?:gains?|have|has) [^.]*\b(?:hexproof|indestructible|shroud|protection from)/i.test(t) || /equipped creature [^.]*\b(?:hexproof|shroud|indestructible|protection from)/i.test(t)
        || /\bphases? out\b/i.test(t) || /prevent all (?:combat )?damage/i.test(t) || /can't be countered/i.test(t) && perm && /spells/i.test(t)) out.push('protect');
    return out;
}

// ---- Themes. `need`: how many cards make it clearly this deck's plan. `slug`: EDHREC's name(s) for it. `does`: finishes the sentence "This deck ..." ----
const DT_THEMES = [
    { key: 'aristocrats', name: 'Aristocrats', need: 9, slug: ['aristocrats', 'sacrifice'], does: 'sacrifices its own creatures for value and makes every death hurt the table', re: /sacrifice (?:a|an|another|x|two|three|any number of|one or more)\b[^.:]*\b(?:creature|permanent|token)s?\b[^.]*:|you may sacrifice (?:a|another)[^.]*creature|whenever [^.,]*\b(?:creature|token|~)s?\b[^.,]*\bdies?\b/i },
    { key: 'tokens', name: 'Tokens', need: 14, slug: ['tokens'], does: 'fills the board with creature tokens and then makes them count', re: /create [^.]*creature tokens?|\bpopulate\b|(?:creature )?tokens you control/i },
    { key: 'counters', name: '+1/+1 Counters', need: 14, slug: ['p1-p1-counters', 'counters', '+1-+1-counters', 'plus-1-plus-1-counters'], does: 'grows its creatures with +1/+1 counters until they outclass everything else', re: /\+1\/\+1 counters?/i },
    { key: 'poison', name: 'Infect / Toxic', need: 7, slug: ['infect', 'toxic', 'poison'], does: 'poisons its opponents instead of dealing with their life totals', re: /\b(?:infect|toxic \d|poison(?:ous)? counters?|corrupted)\b/i },
    { key: 'proliferate', name: 'Proliferate', need: 7, slug: ['proliferate'], does: 'keeps multiplying every kind of counter on the table', re: /\bproliferate/i },
    { key: 'spells', name: 'Spellslinger', need: 9, slug: ['spellslinger', 'storm', 'cantrips'], does: 'chains instants and sorceries and gets paid for each one', re: /\b(?:instant (?:or|and) sorcery|instants and sorceries|noncreature spell|magecraft|prowess|storm)\b/i },
    { key: 'artifacts', name: 'Artifacts', need: 10, slug: ['artifacts'], does: 'builds a machine of artifacts and rewards every new piece', re: /\b(?:artifacts? (?:you control|spell|card|creature you|enters)|artifacts? [^.]*enters?|for each artifact|affinity for artifacts|improvise|metalcraft|sacrifice an artifact)\b/i },
    { key: 'enchantments', name: 'Enchantress', need: 8, slug: ['enchantress', 'enchantments'], does: 'plays enchantment after enchantment and draws its deck doing it', re: /\b(?:enchantment (?:spell|card|you control)|enchantments you control|enchantment[^.]*enters|constellation|for each enchantment)\b/i },
    { key: 'voltron', name: 'Voltron', need: 9, slug: ['voltron', 'equipment', 'auras'], does: 'suits up one creature and swings for lethal commander damage', test: c => /\bEquipment\b/.test(c.type) || /\bAura\b/.test(c.type) && /enchanted creature (?:gets|has)/i.test(dtText(c)) || /\b(?:equipped creature|equipment you control|attach (?:any number|target|all)[^.]*equipment)\b/i.test(dtText(c)) },
    { key: 'landfall', name: 'Landfall', need: 8, slug: ['landfall', 'lands-matter', 'lands'], does: 'drops extra lands and gets a trigger from every one', re: /\blandfall\b|whenever a land [^.]*enters|additional lands?\b|land cards? from your graveyard/i },
    { key: 'reanimator', name: 'Reanimator', need: 7, slug: ['reanimator', 'graveyard', 'self-mill'], does: 'fills its graveyard and brings back the best things in it', re: /(?:return|put) [^.]*\bcards?\b[^.]*from (?:your|a|any|target player's) graveyards?[^.]*(?:onto|to) the battlefield|\bmills? (?:a|two|three|four|five|x|\d+)/i, not: /(?:opponent|target player)s? mills/i },
    { key: 'lifegain', name: 'Lifegain', need: 11, slug: ['lifegain', 'life-gain'], does: 'gains life at every turn and turns it into cards, counters and damage', re: /\b(?:you gain (?:\d+|x|that much) life|whenever you gain life|lifelink|gained life this turn)\b/i },
    { key: 'treasure', name: 'Treasure', need: 9, slug: ['treasure'], does: 'piles up Treasure and spends it on something nobody else can afford yet', re: /\btreasures?\b/i },
    { key: 'blink', name: 'Blink', need: 6, slug: ['blink', 'flicker', 'etb'], does: 'flickers its own permanents to use their enters abilities again and again', re: /exile [^.]*(?:\.|,) ?(?:then )?(?:return (?:it|that card|those cards|the exiled card|them)|[^.]*return (?:it|that card|those cards))[^.]*to the battlefield|creatures? entering[^.]*trigger[^.]*additional time/i, not: /until ~? ?leaves/i },
    { key: 'walkers', name: 'Superfriends', need: 8, slug: ['superfriends', 'planeswalkers'], does: 'lands planeswalker after planeswalker and protects them while they take over', test: c => /\bPlaneswalker\b/.test(c.type) || /\b(?:planeswalkers? you control|loyalty (?:abilit|counter))/i.test(dtText(c)) },
    { key: 'stax', name: 'Stax', need: 8, slug: ['stax', 'hatebears'], does: 'taxes and locks the table so it is the only deck playing its own game', re: /\b(?:opponents?|players?|creatures) (?:can't (?:cast|attack|search|draw|untap|activate)|don't untap)|spells (?:your opponents|they) cast[^.]*cost[^.]*more|noncreature spells cost[^.]*more|doesn't untap during/i },
    { key: 'attack', name: 'Attack Triggers', need: 14, slug: ['combat', 'aggro', 'attack-triggers', 'extra-combats'], does: 'gets value from every attack, so sitting back is never the plan', re: /whenever [^.,]*\battacks?\b|additional combat phase|\bmyriad\b|\bmobilize\b|\bbattle cry\b/i },
    { key: 'politics', name: 'Politics', need: 7, slug: ['politics', 'goad', 'monarch', 'forced-combat'], does: 'points the rest of the table at each other and profits', re: /\bgoads?\b|\bgoaded\b|\bvotes?\b|the monarch|attacks each combat if able/i },
    { key: 'slug', name: 'Group Slug', need: 9, slug: ['group-slug', 'burn', 'drain', 'pingers'], does: 'bleeds every opponent a little at a time until the life totals give out', re: /each opponent loses|damage to each (?:opponent|player)|(?:opponent|that player) loses \d+ life/i },
    { key: 'hug', name: 'Group Hug', need: 6, slug: ['group-hug'], does: 'gives the whole table gifts and hopes to be the one who uses them best', re: /each player (?:may )?(?:draws?|puts? a land|gains)|each other player draws|target opponent (?:may )?draws/i },
    { key: 'discard', name: 'Wheels & Discard', need: 7, slug: ['wheels', 'discard', 'madness'], does: 'churns through hands, everyone\'s included, and punishes the cards that fall out', re: /each (?:player|opponent) discards|discards? (?:their|your) hand|whenever [^.,]*discards?|\bmadness\b/i },
    { key: 'mill', name: 'Mill', need: 7, slug: ['mill'], does: 'empties libraries instead of life totals', re: /(?:opponents?|target player|that player)s? mills?/i },
    { key: 'clones', name: 'Clones & Copies', need: 7, slug: ['clones', 'copy', 'spell-copy'], does: 'copies the best thing on the table, whoever owns it', re: /\bcopy of\b|\bcopy (?:target|that|it)\b/i },
    { key: 'control', name: 'Control', need: 9, slug: ['control', 'counterspells'], does: 'answers what matters, keeps mana up and wins late', re: /counter target [^.]*spell/i },
    { key: 'energy', name: 'Energy', need: 8, slug: ['energy'], does: 'banks energy and spends it at the worst moment for everyone else', re: /\{E\}/ },
    { key: 'vehicles', name: 'Vehicles', need: 7, slug: ['vehicles'], does: 'crews up a garage of Vehicles and drives them through blockers', re: /\bvehicles?\b|\bcrew \d/i, test: c => /\bVehicle\b/.test(c.type) || /\bvehicles?\b/i.test(dtText(c)) },
    { key: 'exile', name: 'Play from Exile', need: 7, slug: ['exile', 'impulse-draw', 'cascade'], does: 'treats exile as a second hand', re: /exile the top[^]*(?:may (?:play|cast))|cast (?:a |\w+ )?spells? from exile|\bcascade\b|\bdiscover \d/i }
];
const dtHas = (T, c) => (T.test ? T.test(c) : T.re.test(dtText(c))) && !(T.not && T.not.test(dtText(c)));
const DT_TRIBE_SKIP = new Set(['Human', 'Phyrexian']);
const dtPlural = s => ({ Elf: 'Elves', Dwarf: 'Dwarves', Wolf: 'Wolves', Werewolf: 'Werewolves', Merfolk: 'Merfolk', Kithkin: 'Kithkin', Faerie: 'Faeries', Ally: 'Allies', Mercenary: 'Mercenaries', Pegasus: 'Pegasuses', Phoenix: 'Phoenixes', Cyberman: 'Cybermen', Eldrazi: 'Eldrazi' }[s] || s + (/(?:s|x|ch|sh)$/.test(s) ? 'es' : 's'));
// Themes of a list, strongest first: [{ key, name, does, cards: [card], score, edh }]
function dtThemes(cards, cmds, edh) {
    const spells = cards.filter(c => !dtLand(c));
    const tags = (edh && edh.themes) || [];
    const boost = slugs => { const i = tags.findIndex(x => slugs.includes(x.slug)); return i < 0 ? null : { at: i, ...tags[i] }; };
    const out = DT_THEMES.map(T => {
        const hit = spells.filter(c => dtHas(T, c)), lead = cmds.some(c => dtHas(T, c)), b = boost(T.slug);
        return { key: T.key, name: T.name, does: T.does, cards: hit, lead, edh: b, n: hit.length, score: hit.length >= Math.ceil(T.need * 0.6) ? (hit.length / T.need) * (lead ? 1.45 : 1) * (b ? 1.3 - Math.min(b.at, 10) * 0.015 : 1) : 0 };
    });
    const types = {};
    spells.concat(cmds).forEach(c => { if (/\bCreature\b/.test(c.type)) (String(c.type).split('//')[0].split('—')[1] || '').trim().split(/\s+/).filter(Boolean).forEach(s => { types[s] = (types[s] || 0) + 1; }); });
    Object.entries(types).forEach(([t, n]) => {
        if (n < 8) return;
        const pl = dtPlural(t), re = new RegExp(`\\b(?:${t}|${pl})\\b`), says = c => re.test(dtText(c).split(c.name).join('~'));
        const isType = c => re.test((String(c.type).split('—')[1] || ''));
        const pay = spells.filter(says), lead = cmds.some(says);
        if (pay.length + (lead ? 4 : 0) < (DT_TRIBE_SKIP.has(t) ? 8 : 4)) return;
        const hit = spells.filter(c => isType(c) || says(c)), b = boost([pl.toLowerCase(), t.toLowerCase()]);
        out.push({ key: `tribe-${t}`, name: `${t} Tribal`, does: `runs on ${pl} and the cards that reward playing them`, cards: hit, lead, edh: b, n: hit.length, score: (hit.length / 20) * (lead ? 1.6 : 1) * (b ? 1.3 : 1) });
    });
    return out.filter(x => x.score >= 0.6).sort((a, b) => b.score - a.score);
}

// ---- How it wins: [{ label, note, cards }] in the order worth talking about ----
function dtWins(cards, cmds, themes, edh) {
    const S = cards.filter(c => !dtLand(c)), T = new Map(S.map(c => [c, dtText(c)])), out = [];
    // Cards a combo already names are left out when the group has others
    const add = (label, note, l0) => { const inCombo = new Set(out.filter(w => w.combo).flatMap(w => w.cards)), l1 = l0.filter(c => !inCombo.has(c)), list = l1.length ? l1 : l0; if (list.length) out.push({ label, note, cards: list }); };
    const names = new Map(cards.concat(cmds).flatMap(c => [[c.name.toLowerCase(), c], [String(c.fullName || c.name).toLowerCase(), c]]));
    const combos = ((edh && edh.combos) || []).filter(x => x.cards.length > 1 && x.cards.every(n => names.has(n.toLowerCase()) || names.has(n.split(' // ')[0].toLowerCase()))).slice(0, 3);
    combos.forEach(x => out.push({ label: 'Combo', combo: true, does: x.does || '', note: x.cards.join(' + '), cards: x.cards.map(n => names.get(n.toLowerCase()) || names.get(n.split(' // ')[0].toLowerCase())) }));
    add('Alternate win', 'Wins the game outright', S.filter(c => /\byou win the game\b|(?:opponent|player)s? loses? the game/i.test(T.get(c)) && !/you lose the game/i.test(T.get(c))));
    const mass = S.filter(c => /creatures you control (?:get|gain)[^.]*(?:\+[2-9x]\/|\+\w+\/|double strike)|additional combat phase|double the power|deals? (?:double|twice) that (?:damage|much)|double that damage/i.test(T.get(c)) && !/get \+1\/\+[01]\b(?![^.]*double strike)/i.test(T.get(c)));
    add('Combat finish', 'Turns one attack into a lethal one', mass);
    add('Drain and burn', 'Hits every opponent without attacking', S.filter(c => /each opponent loses|damage to each opponent|each opponent [^.]*loses \w+ life|pay 50 life/i.test(T.get(c))));
    add('Extra turns', 'Takes another turn', S.filter(c => /take an extra turn/i.test(T.get(c))));
    if (themes.slice(0, 3).some(t => t.key === 'poison')) add('Poison', 'Ten poison counters', themes.find(t => t.key === 'poison').cards);
    if (themes.slice(0, 3).some(t => t.key === 'voltron')) add('Commander damage', '21 from one commander', themes.find(t => t.key === 'voltron').cards);
    if (themes.slice(0, 3).some(t => t.key === 'mill')) add('Mill', 'Empties a library', themes.find(t => t.key === 'mill').cards);
    const used = new Set(out.flatMap(w => w.cards));
    add('Big threats', 'Has to be answered or it ends the game', S.filter(c => !used.has(c) && /\bCreature\b/.test(c.type) && (Number(c.power) >= 6 || Number(c.power) >= 5 && /flying|trample|can't be blocked/i.test(T.get(c)))).sort((a, b) => Number(b.power) - Number(a.power)));
    return out;
}

// ---- EDHREC's page for the commander(s), or null ----
function dtEdhParse(j, comboJ) {
    const d = (j && j.container && j.container.json_dict) || {}, card = d.card || {}, p = (j && j.panels) || {};
    const cards = new Map();
    (d.cardlists || []).forEach(l => (l.cardviews || []).forEach(v => {
        if (!v || !v.name || !v.potential_decks || v.potential_decks < 15) return;
        const e = { name: v.name, syn: Number(v.synergy) || 0, inc: v.num_decks / v.potential_decks, decks: v.num_decks, tag: l.tag || '' }, cur = cards.get(v.name.toLowerCase());
        if (!cur || Math.abs(e.syn) > Math.abs(cur.syn)) cards.set(v.name.toLowerCase(), e);
    }));
    const num = x => (x === null || x === undefined || x === '' || isNaN(Number(x)) ? null : Number(x));
    const combos = ((((comboJ || {}).container || {}).json_dict || {}).cardlists || []).map(l => ({ cards: (l.cardviews || []).map(v => v.name).filter(Boolean), decks: num((l.combo || {}).count), does: ((l.combo || {}).results || [])[0] || '' }));
    if (!combos.length) (p.combocounts || []).forEach(x => { const c = String(x.value || '').split(' + ').map(s => s.trim()).filter(Boolean); if (c.length > 1) combos.push({ cards: c, decks: num(x.count) }); });
    return { decks: num(card.num_decks), rank: num(card.rank), salt: num(card.salt), themes: (p.taglinks || []).filter(t => t && t.slug).map(t => ({ slug: t.slug, name: t.value, decks: num(t.count) })), combos, cards };
}
async function dtEdhLoad(cmds) {
    const get = async path => { try { const r = await fetch(`${EDH}/${path}.json`); return r.ok ? await r.json() : null; } catch (e) { return null; } };
    const s = cmds.map(c => edhrecSlug(c.name));
    const tries = s.length > 1 ? [`${s[0]}-${s[1]}`, `${s[1]}-${s[0]}`, s[0]] : s; // a pair has one page, under one of the two orders
    for (let slug of tries) {
        let j = await get(`commanders/${slug}`);
        const to = j && typeof j.redirect === 'string' && j.redirect.match(/commanders\/([a-z0-9-]+)/); // the other order of a pair, or a renamed page
        if (to && to[1] !== slug) { slug = to[1]; j = await get(`commanders/${slug}`); }
        if (!j || !j.container) continue;
        const e = dtEdhParse(j, await get(`combos/${slug}`));
        return Object.assign(e, { slug, forPair: slug !== s[0] || s.length === 1 });
    }
    return null;
}

// ---- The whole analysis ----
const dtMoney = v => (v >= 1000 ? `$${Math.round(v).toLocaleString('en-US')}` : `$${v.toFixed(2)}`);
const dtPct = v => `${v >= 0 ? '+' : '−'}${Math.abs(Math.round(v * 100))}%`;
function deckTechAnalyze(d, edh) {
    const cmds = [d.commander, d.commander2].map(id => id && CARDS.get(id)).filter(Boolean);
    const all = Object.entries(d.cards || {}).map(([id, n]) => ({ c: CARDS.get(id), n })).filter(x => x.c && x.n > 0);
    const unknown = Object.keys(d.cards || {}).filter(id => !CARDS.get(id)).length;
    const cards = all.map(x => x.c), L = cfLandCount(all);
    const by = {}; DT_PACKAGES.forEach(p => { by[p.key] = []; });
    all.forEach(({ c }) => dtRoles(c).forEach(r => by[r].push(c)));
    const health = dhHealth(all, cmds);
    const packages = DT_PACKAGES.map(p => ({ ...p, ...(p.key === 'lands' ? health.target : {}), n: p.key === 'lands' ? L.total : by[p.key].length, cards: p.key === 'lands' ? [] : by[p.key].map(c => c.name) }));
    const spells = all.filter(x => !dtLand(x.c)), nSp = spells.reduce((a, x) => a + x.n, 0);
    const curve = [0, 0, 0, 0, 0, 0, 0, 0]; spells.forEach(x => { curve[Math.min(7, Math.floor(x.c.cmc || 0))] += x.n; });
    const avg = nSp ? spells.reduce((a, x) => a + (x.c.cmc || 0) * x.n, 0) / nSp : 0;
    const priced = all.filter(x => !isBasic(x.c)).concat(cmds.map(c => ({ c, n: 1 })));
    const cost = priced.reduce((a, x) => a + (Number(x.c.usd) || 0) * x.n, 0), noPrice = priced.filter(x => !Number(x.c.usd)).length;
    const themes = dtThemes(cards, cmds, edh), wins = dtWins(cards, cmds, themes, edh);
    // With EDHREC's combo list the bracket estimate can check two-card combos
    if (edh) health.bracket = dhBracket([...all, ...cmds.map(c => ({ c, n: 1 }))], health.avg, wins.filter(w => w.combo && w.cards.length === 2).map(w => w.cards.map(x => x.name || x)));
    const syn = c => (edh && (edh.cards.get(c.name.toLowerCase()) || edh.cards.get(String(c.fullName || '').toLowerCase()))) || null;
    const top = themes.slice(0, 2);
    // Signature order: EDHREC synergy first; a card EDHREC doesn't list is ranked by how many of this deck's own themes it serves
    const own = c => top.reduce((a, t, i) => a + (t.cards.includes(c) ? (i ? 0.06 : 0.1) : 0), 0) + (wins.some(w => w.cards.includes(c)) ? 0.03 : 0);
    const ranked = cards.filter(c => !dtLand(c)).map(c => ({ c, e: syn(c), own: own(c) })).map(x => ({ ...x, v: (x.e ? x.e.syn : -0.02) + x.own })).sort((a, b) => b.v - a.v || (a.c.name < b.c.name ? -1 : 1));
    const signature = ranked.slice(0, 5);
    const sig = new Set(signature.map(x => x.c));
    const gems = ranked.filter(x => !sig.has(x.c) && Number(x.c.usd) > 0 && Number(x.c.usd) < 2 && (x.e ? x.e.syn >= 0.05 : x.own > 0)).slice(0, 4);
    const have = new Set(cards.concat(cmds).flatMap(c => [c.name.toLowerCase(), String(c.fullName || '').toLowerCase()]));
    const upgrades = edh ? [...edh.cards.values()].filter(e => e.syn >= 0.15 && e.inc >= 0.15 && !/land/i.test(e.tag) && !have.has(e.name.toLowerCase()) && !have.has(e.name.split(' // ')[0].toLowerCase())).sort((a, b) => b.syn - a.syn).slice(0, 4) : [];
    return { cmds, count: all.reduce((a, x) => a + x.n, 0), unknown, packages, lands: L, curve, avg, cost, noPrice, themes, wins, health, ranked: ranked.map(x => x.c), signature, gems, upgrades, edh };
}

// ---- Words. Everything stated here is counted from the deck or read from EDHREC; opinions are left to the person making the video ----
const dtWho = A => A.cmds.map(dtShort).join(' and ') || 'this commander';
function dtPitch(d, A) {
    const [a, b] = A.themes, leads = A.cmds.length > 1 ? 'lead' : 'leads', who = A.cmds.map(c => c.name).join(' and ');
    const w = A.wins.slice(0, 2).map(x => ({ Combo: 'a combo', 'Alternate win': 'an alternate win condition', 'Combat finish': 'one huge attack', 'Drain and burn': 'draining the table', 'Extra turns': 'extra turns', Poison: 'poison', 'Commander damage': 'commander damage', Mill: 'milling the table out', 'Big threats': 'threats that must be answered' }[x.label]));
    const s1 = a ? `${who} ${leads} ${/^[AEIOU]/.test(a.name) ? 'an' : 'a'} ${a.name} deck that ${a.does}.` : `${who} ${leads} a deck of ${A.count} hand-picked cards.`;
    return `${s1} ${b ? `It has ${/^[AEIOU]/.test(b.name) ? 'an' : 'a'} ${b.name} side too (${b.n} cards)` : 'It'}${b ? ', and it' : ''} closes games with ${[...new Set(w)].join(' or ') || 'steady pressure'}.`;
}
function dtDoes(c, t) { // the card's ability that matters to the theme, else its first one that says something, as printed
    const l = dtText(c).split('\n').map(s => s.trim()).filter(s => s.length > 24 && !/^(?:enchant|equip|crew|partner|choose a background|friends forever)\b/i.test(s));
    const s = ((t && t.re && l.flatMap(x => x.split(/(?<=\.)\s/)).find(x => x.length > 24 && t.re.test(x))) || l.find(x => /\b(?:whenever|when|at the beginning|if|you may)\b/i.test(x)) || l[0] || dtText(c)).split(/(?<=\.)\s/)[0].trim();
    return s.length > 150 ? s.slice(0, 147).replace(/\s+\S*$/, '') + '…' : s;
}
const DT_ROLE_NAMES = { ramp: 'Ramp', draw: 'Card draw', removal: 'Removal', wipe: 'Board wipe', protect: 'Protection' };
function dtCardSlide(A, x, rank) {
    const c = x.c, who = dtWho(A), mine = A.themes.slice(0, 4).filter(t => t.cards.includes(c)), t = mine[0], r = dtRoles(c);
    const good = [dtDoes(c, t && DT_THEMES.find(z => z.key === t.key))], why = [];
    if (r.length) good.push(`Counts as ${r.map(k => DT_ROLE_NAMES[k].toLowerCase()).join(' and ')} in this deck.`);
    if (x.e) why.push(`${Math.round(x.e.inc * 100)}% of ${A.edh.forPair ? who : dtShort(A.cmds[0])} decks on EDHREC play it, ${Math.abs(Math.round(x.e.syn * 100))} points ${x.e.syn >= 0 ? 'more' : 'less'} than other decks in these colors.`);
    if (t) {
        const pals = A.signature.map(s => s.c).concat(t.cards).filter((p, i, l) => p !== c && t.cards.includes(p) && l.indexOf(p) === i).slice(0, 2).map(p => p.name);
        why.push(`One of ${t.n} ${t.name} cards here${pals.length ? `, next to ${pals.join(' and ')}` : ''}.`);
    }
    const w = A.wins.find(z => z.cards.includes(c));
    if (w) why.push(w.combo ? `Part of a combo in this deck: ${w.note}${w.does ? ` (${w.does.toLowerCase()})` : ''}.` : `Helps close the game: ${w.label.toLowerCase()}.`);
    return { kind: 'card', rank: `#${rank}`, scry: c.id, name: c.name, roles: mine.slice(0, 2).map(m => m.name).concat(r.map(k => DT_ROLE_NAMES[k])).slice(0, 3).join(', '), good: good.join('\n'), why: why.join('\n'), syn: x.e ? { v: x.e.syn, text: dtPct(x.e.syn), sub: `with ${A.edh.forPair ? who : dtShort(A.cmds[0])}` } : null };
}
// Slides for Creator_Slides.html. Lists are text, one "Name | note" per line, so the Studio can edit them
function deckTechSlides(d, A, up = []) {
    const e = A.edh, pics = {}, pic = c => { if (c && c.img) pics[c.name] = c.img; };
    const who = dtWho(A), src = `${e ? 'EDHREC and Scryfall' : 'Scryfall'} · ${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;
    const slides = [];
    slides.push({ kind: 'cmd', kicker: 'Meet the commander', title: A.cmds.map(c => c.name).join(' & '), roles: A.themes.slice(0, 2).map(t => t.name).join(', '), pitch: dtPitch(d, A), imgs: A.cmds.map(c => c.img).filter(Boolean), colors: deckCi(d), src,
        stats: [e && e.decks ? { k: 'Decks on EDHREC', v: e.decks.toLocaleString('en-US'), s: e.rank ? `Commander rank #${e.rank.toLocaleString('en-US')}` : e.forPair ? '' : `for ${dtShort(A.cmds[0])} alone` } : { k: 'Cards', v: String(A.count + A.cmds.length), s: 'commander included' },
            { k: 'Deck price', v: dtMoney(A.cost), s: A.noPrice ? `${A.noPrice} card${A.noPrice === 1 ? '' : 's'} without a price` : 'these printings, basics free' }, { k: 'Average mana value', v: A.avg.toFixed(2), s: 'lands left out' }] });
    const t = A.themes.slice(0, 2), seen = new Set(), engine = [];
    const note = c => { const x = A.signature.find(z => z.c === c), g = e && e.cards.get(c.name.toLowerCase()), th = t.filter(z => z.cards.includes(c)).map(z => z.name); return [th.join(' + '), (x && x.e) || g ? `${dtPct(((x && x.e) || g).syn)} synergy` : ''].filter(Boolean).join(', '); };
    // Three for the main theme and two for the second one, best first
    t.forEach((th, i) => A.ranked.filter(c => th.cards.includes(c) && !seen.has(c)).slice(0, t.length === 1 ? 5 : i ? 2 : 3).forEach(c => { seen.add(c); engine.push(`${c.name} | ${note(c)}`); pic(c); }));
    const wins = [];
    A.wins.slice(0, 5).forEach(w => { if (w.combo) { w.cards.slice(0, 3).forEach(pic); wins.push(`${w.note} | ${w.does || 'Combo'}`); } else { const l = w.cards.slice(0, 2); l.forEach(pic); wins.push(`${l.map(c => c.name).join(' / ')} | ${w.label}`); } });
    slides.push({ kind: 'plan', kicker: 'The game plan', title: 'How it works, how it wins', headA: t.length ? `Core engine: ${t.map(x => `${x.name} (${x.n})`).join(', ')}` : 'Core cards', listA: (engine.length ? engine : A.signature.map(x => x.c.name)).join('\n'), headB: 'Ways to win', listB: wins.join('\n') || 'Combat damage | Attack until it works', pics, src: e && !e.combos.length ? `${src} · no combo list from EDHREC` : src });
    slides.push({ kind: 'health', kicker: 'Deck health', title: 'Does the math work?', packs: A.packages.map(p => ({ name: p.name, n: p.n, min: p.min, max: p.max, cards: p.cards })), curve: A.curve, note: dtHealthNote(A), src: `Counted from the card text; a card can count twice. Bars show common Commander guidelines · ${src}`, colors: deckCi(d) });
    A.signature.forEach((x, i) => slides.push(dtCardSlide(A, x, i + 1)));
    slides.splice(3, 5, ...slides.slice(3, 8).reverse()); // countdown: #5 first, #1 last
    const gp = {}; A.gems.forEach(x => { if (x.c.img) gp[x.c.name] = x.c.img; }); up.forEach(u => { if (u.img) gp[u.name] = u.img; });
    if (A.gems.length || A.upgrades.length) slides.push({ kind: 'plan', upgrades: true, kicker: 'Budget and upgrades', title: 'Secret tech', headA: 'Budget gems already in the deck', listA: A.gems.map(x => `${x.c.name} | ${dtMoney(Number(x.c.usd))}${x.e ? `, ${dtPct(x.e.syn)} synergy` : ''}`).join('\n'), headB: 'Worth adding next',
        listB: A.upgrades.map(u => { const c = up.find(z => z.name === u.name); return `${u.name} | ${dtPct(u.syn)} synergy${c && Number(c.usd) ? `, ${dtMoney(Number(c.usd))}` : ''}`; }).join('\n') || (e ? 'Nothing big is missing | The high-synergy cards are all here' : 'EDHREC could not be reached | Add your own picks'), pics: gp, src });
    return slides;
}
function dtHealthNote(A) {
    const lo = A.packages.filter(p => p.n < p.min), hi = A.packages.filter(p => p.n > p.max + 2);
    const say = l => l.map(p => `${p.name.toLowerCase()} (${p.n})`).join(', ');
    return [lo.length ? `Light on ${say(lo)}.` : 'Every package meets the guideline.', hi.length ? `Heavy on ${say(hi)}.` : '', A.lands.mdfc ? `${A.lands.mdfc} of the lands are on the back of a spell.` : '', A.health.tapped ? `Tapped-land score ${A.health.tapped}.` : '', `${A.health.bracket.label}.`].filter(Boolean).join(' ');
}
// A saved deck -> { title, slides, edh: true|false }. Prices are refreshed first; every outside request may fail and the slides still build
async function deckTechBuild(d) {
    const ids = [...new Set([d.commander, d.commander2, ...Object.keys(d.cards || {})].filter(Boolean))];
    try { await cardsByIds(ids); } catch (e) { /* what is cached is used */ }
    try { await fetchCollection(ids.map(id => ({ id }))); } catch (e) { /* cached prices are used */ }
    const cmds = [d.commander, d.commander2].map(id => id && CARDS.get(id)).filter(Boolean);
    if (!cmds.length) throw new Error('This deck has no commander.');
    const edh = await dtEdhLoad(cmds), A = deckTechAnalyze(d, edh);
    let up = [];
    if (A.upgrades.length) try {
        const { found } = await fetchCollection(A.upgrades.map(u => ({ name: u.name.split(' // ')[0] })));
        up = A.upgrades.map(u => { const c = found.map(f => CARDS.get(f.id) || f).find(f => [f.name, f.fullName].includes(u.name) || f.name === u.name.split(' // ')[0]); return c ? { name: u.name, usd: c.usd, img: c.img } : null; }).filter(Boolean);
    } catch (e) { /* shown without prices */ }
    return { title: `${d.name}: Commander Deck Tech`, slides: deckTechSlides(d, A, up), edh: !!edh, unknown: A.unknown };
}
