// Spellslinger Duels - Deck health that moves with the deck (2026-12-30, owner: "dynamic land count, tapped-land score, commander-mana-value ramp alignment").
// Used by the Deck Lab's Roles tab and the Deck Tech slides. Reads card text only, so it works for any card. Guidelines, never rules.
//   - Tapped lands (The Command Zone's way of counting): a land that always enters tapped counts 1, one that only sometimes does counts 0.5.
//   - Land target: moves with the average mana value, the number of colors and the commander's mana value.
//   - Ramp: a mana source only speeds the commander out if it costs at least 2 less than the commander (or costs 1 or less).
const dhText = c => [c.text, c.back && c.back.text].filter(Boolean).join('\n').replace(/\([^)]*\)/g, '').replace(/[’]/g, "'");

// 0, 0.5 or 1 for one card that can be played as a land
function dhTapped(c) {
    const landText = /\bLand\b/.test(c.type || '') ? c.text : (cfLandBack(c) ? c.back.text : null);
    if (landText === null) return 0;
    const raw = String(landText || '').replace(/[’]/g, "'");
    const t = raw.replace(/\([^)]*\)/g, '');
    let worst = 0;
    const makesMana = /\{T\}[^:\n]*: Add |\(\{T\}: Add/i.test(raw);
    t.split(/\n/).forEach(line => {
        // "you may pay 2 life. If you don't, it enters tapped" (shock lands) only sometimes comes in tapped
        if (/if you don't[^.]*enters?(?: the battlefield)? tapped/i.test(line)) { worst = Math.max(worst, 0.5); return; }
        line.split(/(?<=\.)\s+/).forEach(s => {
            if (/(?:opponents control|other [\w ]+|creatures(?: you control)?) enters?(?: the battlefield)? tapped/i.test(s)) return; // about other permanents
            // A fetch land with no mana of its own: what it gets arrives tapped, so it plays like a tapped land
            const fetched = !makesMana && /search your library for [^.]*land[^]*onto the battlefield tapped/i.test(line);
            if (!/\benters?(?: the battlefield)? tapped\b/i.test(s) && !(fetched && /onto the battlefield tapped/i.test(s))) return;
            const sometimes = /\bunless\b|^\s*if\b|\bif it was\b/i.test(s) || (fetched && /untap that land/i.test(line));
            worst = Math.max(worst, sometimes ? 0.5 : 1);
        });
    });
    return worst;
}

// How many lands (double-faced lands included) suit this curve and commander
function dhLandTarget(avgMv, colors, cmdMv) {
    let min = 36, max = 38, why = 'a middling curve';
    if (colors >= 3 || avgMv >= 3.6) { min = 38; max = 40; why = colors >= 3 ? `${colors} colors` : `a high curve (average ${avgMv.toFixed(2)})`; }
    else if (avgMv && avgMv <= 2.8) { min = 34; max = 36; why = `a low curve (average ${avgMv.toFixed(2)})`; }
    if (cmdMv >= 6 && min < 36) { min = 36; max = Math.max(max, 38); why = `a commander that costs ${cmdMv}`; }
    return { min, max, why };
}

// ---- Bracket estimate (Wizards' brackets, update of December 14, 2026). Update the lists with the next announcement. ----
const DH_BRACKETS = ['Exhibition', 'Battlecruiser', 'Clash', 'High-Power', 'Unlimited'];
const DH_FAST_MANA = ['Ancient Tomb', 'Chrome Mox', 'Gaea\'s Cradle', 'Gemstone Caverns', 'Grim Monolith', 'Lion\'s Eye Diamond', 'Mana Vault', 'Mishra\'s Workshop', 'Mox Amber', 'Mox Diamond', 'Mox Opal', 'Serra\'s Sanctum'];
const DH_GAME_CHANGERS = new Set([...DH_FAST_MANA,
    'Aura Shards', 'Braids, Cabal Minion', 'Cyclonic Rift', 'Drannith Magistrate', 'Farewell', 'Fierce Guardianship', 'Force of Will', 'Glacial Chasm', 'Grand Arbiter Augustin IV', 'Humility', 'Narset, Parter of Veils', 'Notion Thief', 'Opposition Agent', 'Orcish Bowmasters', 'Teferi\'s Protection', 'Tergrid, God of Fright', 'The Tabernacle at Pendrell Vale',
    'Crop Rotation', 'Demonic Consultation', 'Demonic Tutor', 'Enlightened Tutor', 'Entomb', 'Gamble', 'Gifts Ungiven', 'Imperial Seal', 'Intuition', 'Mystical Tutor', 'Natural Order', 'Survival of the Fittest', 'Tainted Pact', 'Vampiric Tutor', 'Worldly Tutor',
    'Bolas\'s Citadel', 'Field of the Dead', 'Griselbrand', 'Jeska\'s Will', 'Mana Drain', 'Necropotence', 'Rhystic Study', 'Seedborn Muse', 'Smothering Tithe', 'Sylvan Primordial', 'The One Ring',
    'Ad Nauseam', 'Displacer Kitten', 'Thassa\'s Oracle', 'Underworld Breach']);
const dhFront = c => String(c.name || '').split(' // ')[0];
// The lowest bracket the cards allow. combos = two-card combos found in the deck, or null when nobody checked.
function dhBracket(all, avg, combos) {
    const names = f => all.filter(x => f(x.c)).map(x => dhFront(x.c));
    const gc = names(c => DH_GAME_CHANGERS.has(dhFront(c))), fast = gc.filter(n => DH_FAST_MANA.includes(n));
    const turns = names(c => /\btakes? an extra turn\b|\btakes? two extra turns\b/i.test(dhText(c)));
    const mld = names(c => /(?:destroy|exile) all (?:[\w ]+ and )?lands\b|(?:each player|players) sacrifices? (?:all|\w+) lands/i.test(dhText(c)));
    let min = 1; const why = [];
    const up = (n, text) => { min = Math.max(min, n); why.push(text); };
    if (gc.length > 6) up(5, `${gc.length} Game Changers`); else if (gc.length > 3) up(4, `${gc.length} Game Changers`); else if (gc.length) up(3, `${gc.length} Game Changer${gc.length === 1 ? '' : 's'}: ${gc.join(', ')}`);
    if (fast.length > 3) up(5, `${fast.length} fast-mana Game Changers`); else if (fast.length) up(4, `fast mana: ${fast.join(', ')}`);
    if (turns.length > 1) up(4, `${turns.length} extra-turn cards`);
    if (combos && combos.length) up(4, `two-card combo: ${combos[0].join(' + ')}`);
    if (mld.length) up(5, `mass land denial: ${mld.join(', ')}`);
    // Rule 0: allowed by the card lists, but likely to surprise a table
    const tutors = all.filter(x => !/\bLand\b/.test(x.c.type || '') && /search your library for (?:a|an|up to \w+) (?!(?:basic )?(?:land|plains|island|swamp|mountain|forest)\b)[\w ]*card/i.test(dhText(x.c))).length;
    const flags = [];
    if (min <= 3 && avg && avg < 2.3) flags.push(`very low curve (average ${avg.toFixed(2)})`);
    if (min <= 3 && tutors >= 5) flags.push(`${tutors} tutors`);
    const label = min === 1 ? 'Bracket 1 or 2' : min === 5 ? 'Bracket 5 (Unlimited)' : `Bracket ${min} (${DH_BRACKETS[min - 1]}) or higher`;
    const say = `${label}. ${why.length ? why.join('; ') : 'No Game Changers, mass land destruction or repeat extra turns'}.${flags.length ? ` May play stronger than that: ${flags.join(', ')}.` : ''}${combos ? '' : ' Two-card combos were not checked.'}`;
    return { min, label, why, flags, say };
}

const dhIsRamp = c => !/\bLand\b/.test(c.type || '') && dtRoles(c).includes('ramp');

// Everything the two screens show. list = [{ c, n }] without the commander(s).
function dhHealth(list, cmds, combos = null) {
    const spells = list.filter(x => !/\bLand\b/.test(x.c.type || ''));
    const nSp = spells.reduce((a, x) => a + x.n, 0);
    const avg = nSp ? spells.reduce((a, x) => a + (x.c.cmc || 0) * x.n, 0) / nSp : 0;
    const count = f => list.reduce((a, x) => a + (f(x.c) ? x.n : 0), 0);
    const cmdMv = cmds.length ? Math.min(...cmds.map(c => c.cmc || 0)) : 0; // with partners, the cheaper one is the early play
    const colors = new Set(cmds.flatMap(c => c.colorIdentity || c.ci || c.colors || [])).size;
    const lands = cfLandCount(list);
    const target = dhLandTarget(avg, colors, cmdMv);
    const tapped = list.reduce((a, x) => a + dhTapped(x.c) * x.n, 0);

    const rampAll = count(dhIsRamp);
    const earlyMv = Math.max(1, cmdMv - 2);
    const rampEarly = count(c => dhIsRamp(c) && (c.cmc || 0) <= earlyMv);

    const instant = count(c => !/\bLand\b/.test(c.type || '') && (/\bInstant\b/.test(c.type || '') || /(?:^|\n|, )flash\b/i.test(dhText(c))));
    const answers = spells.filter(x => dtRoles(x.c).some(r => r === 'removal' || r === 'wipe'));
    const nAns = answers.reduce((a, x) => a + x.n, 0);
    const etbAns = answers.filter(x => /\bCreature\b/.test(x.c.type || '') && /\bwhen(?:ever)? [^,.]*\benters\b/i.test(dhText(x.c))).reduce((a, x) => a + x.n, 0);
    const wipes = count(c => dtRoles(c).includes('wipe'));
    const mld = list.filter(x => /(?:destroy|exile) all (?:[\w ]+ and )?lands\b|(?:each player|players) sacrifices? (?:all|\w+) lands/i.test(dhText(x.c))).map(x => x.c.name);
    const finishers = count(c => /\byou win the game\b|creatures you control (?:get|gain)[^.]*(?:\+[2-9x]\/|\+\w+\/|double strike)|each opponent loses|damage to each opponent|take an extra turn|additional combat phase/i.test(dhText(c)));

    const tips = [];
    if (lands.total < target.min) tips.push(`${lands.total} lands is light for ${target.why}: ${target.min}–${target.max} fits better.`);
    else if (lands.total > target.max + 2) tips.push(`${lands.total} lands is a lot for ${target.why}: ${target.min}–${target.max} fits better.`);
    if (tapped > 10) tips.push(`Tapped-land score: ${tapped} (1 per always-tapped land, 0.5 per conditional), enough to slow your curve.`);
    if (cmdMv >= 4 && rampAll && rampEarly < Math.min(6, rampAll)) tips.push(`Only ${rampEarly} of ${rampAll} ramp cards cost ${earlyMv} or less, early enough to speed up your ${cmdMv}-mana commander.`);
    if (instant < 8) tips.push(`Only ${instant} instant-speed cards: you will do little on other players' turns. (Activated abilities aren't counted.)`);
    if (nAns >= 4 && etbAns / nAns > 0.6) tips.push(`${etbAns} of ${nAns} removal cards work when a creature enters. One Torpor Orb turns them off, so mix in some instants or sorceries.`);
    if ((wipes >= 6 || mld.length) && finishers < 3) tips.push(`${mld.length ? 'Mass land destruction' : `${wipes} board wipes`} with few ways to close the game can drag it out.`);
    const bracket = dhBracket([...list, ...cmds.map(c => ({ c, n: 1 }))], avg, combos);
    return { bracket, avg, lands, target, tapped, cmdMv, rampAll, rampEarly, earlyMv, instant, answers: nAns, etbAnswers: etbAns, wipes, mld, finishers, tips };
}
