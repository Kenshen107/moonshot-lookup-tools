// Creator Studio card notes (2026-12-30): end-step sacrifice, gifts and shared draws, once-a-turn limits, deck counts, ramp turns, low-play cards.
'use strict';
const fs = require('fs'); const path = require('path');
const { launch, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');
(async () => {
    const checks = [], ok = (l, c, d) => checks.push(...formatChecks([[l, !!c, d]]));
    const h = await launch(), errs = [];
    await h.ctx.route(/json\.edhrec\.com|cloud\.spellslingerduels\.app|api\.scryfall\.com/, r => r.abort());
    const page = await h.ctx.newPage(); page.on('pageerror', e => errs.push(String(e)));
    await page.goto(new URL('Creator_Slides.html', h.server.url || h.server).href); await page.waitForTimeout(400);
    const raw = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'data', 'cards_all.json'), 'utf8'));
    const by = new Map(); raw.forEach(c => { by.set(c.name, c); if (!by.has(c.name.split(' // ')[0])) by.set(c.name.split(' // ')[0], c); });
    const slim = n => { const c = by.get(n); if (!c) throw new Error('not in the card file: ' + n); const f = c.card_faces && c.card_faces[0]; return { name: c.name, type: c.type_line, mana: c.mana_cost || (f && f.mana_cost) || '', cmc: c.cmc, oracle: c.oracle_text || (f && f.oracle_text) || '' }; };
    const run = (name, ctx, edh, cmd = '', syn = null) => page.evaluate(([sc, ctx, edh, cmd, syn]) => {
        const c = ctx ? { ...ctx, themes: [], deckNames: new Set() } : { themes: [], deckNames: new Set(), cards: [] };
        return autoAnalyzeCard(sc, edh, cmd, syn, c).why;
    }, [slim(name), ctx, edh, cmd, syn]);
    const each = async (names, re, ctx) => { const out = []; for (const n of names) { const why = await run(n, ctx); out.push([n, re.test(why), why]); } return out; };
    const all = (rows, want) => rows.filter(r => r[1] !== want);
    // End step sacrifice
    let bad = all(await each(['Ball Lightning', 'Sneak Attack', 'Purphoros, Bronze-Blooded', 'Spark Elemental'], /sacrificed, not exiled/), true);
    ok('a creature sacrificed at the end step is called a real sacrifice', !bad.length, bad);
    bad = all(await each(['Underworld Breach', 'Pyrohemia', 'Whip of Erebos', 'Hellspark Elemental'], /sacrificed, not exiled/), false);
    ok('not said of an enchantment that goes, or of a card that exiles', !bad.length, bad);
    // Gifts and shared draws
    bad = all(await each(['Secret Rendezvous', 'Loran of the Third Path'], /opponent you pick draws too/), true);
    ok('a shared draw is a catch', !bad.length, bad);
    bad = all(await each(['Flumph', 'Orcish Bowmasters', "Sheoldred, the Apocalypse", 'Rhystic Study'], /opponent you pick draws|Promising the gift/), false);
    ok('triggered draws are left alone', !bad.length, bad);
    bad = all(await each(["Dawn's Truce", 'Wear Down'], /Promising the gift hands an opponent a card/), true);
    ok('a gift says what the opponent gets', !bad.length, bad);
    ok('each gift names its own present', /a tapped fish/.test(await run('Into the Flood Maw')) && /a Treasure/.test(await run('Blooming Blast')) && /a Food/.test(await run('Valley Rally')));
    // Once a turn
    const once = await page.evaluate(() => [
        cardNotes({ name: 'A', type: 'Enchantment', mana: '{W}', cmc: 1, oracle: 'Whenever a creature you control dies, draw a card. This ability triggers only once each turn.' }).con,
        cardNotes({ name: 'B', type: 'Creature — Elf', mana: '{G}', cmc: 1, oracle: 'When this creature enters, you gain 2 life.\n{1}: This creature gets +1/+1 until end of turn. Activate only once each turn.' }).con,
        cardNotes({ name: 'C', type: 'Creature — Elf', mana: '{G}', cmc: 1, oracle: 'Once upon a time each turn, nothing happens.' }).con]);
    ok('a once-a-turn limit is said plainly', once[0].includes('Capped at once each turn.') && once[1].includes('One of its abilities is capped at once each turn.') && !once[2].some(x => /once each turn/.test(x)), once);
    // Deck counts
    const mk = (name, type, n = 1, isCommander = false) => Array.from({ length: n }, (_, i) => ({ name: name + i, type, qty: 1, isCommander }));
    const deck = [...mk('Land', 'Basic Land — Mountain', 37), ...mk('Rock', 'Artifact', 14), ...mk('Aura', 'Enchantment — Aura', 6), ...mk('Gob', 'Creature — Goblin Warrior', 12), ...mk('Elf', 'Creature — Elf', 3), ...mk('Bolt', 'Instant', 27), ...mk('Cmd', 'Legendary Creature — Goblin', 1, true)];
    ok('an artifact payoff counts the artifacts in the 99', /Your 99 has 14 artifacts\./.test(await run('Sai, Master Thopterist', { cards: deck })), await run('Sai, Master Thopterist', { cards: deck }));
    ok('a tribal card counts that creature type, without the commander', /Your 99 has 12 Goblins\./.test(await run('Goblin Chieftain', { cards: deck })), await run('Goblin Chieftain', { cards: deck }));
    ok('a spell payoff counts instants and sorceries', /Your 99 has 27 instants and sorceries\./.test(await run('Guttersnipe', { cards: deck })), await run('Guttersnipe', { cards: deck }));
    ok('the count is not a warning', !/⚠️ Your 99/.test(await run('Sai, Master Thopterist', { cards: deck })));
    ok('a card that does not care gets no count', !/Your 99/.test(await run('Lightning Bolt', { cards: deck })) && !/Your 99/.test(await run('Vandalblast', { cards: deck })));
    ok('part of a deck is not called the 99', !/Your 99/.test(await run('Sai, Master Thopterist', { cards: deck.slice(0, 50) })));
    // Ramp turns
    const cmd = (cmc, oracle = 'Flying') => ({ cards: [], cmdSc: { name: 'Big Boss', cmc, oracle, type: 'Legendary Creature — Dragon' } });
    const turn = async (card, ctx) => run(card, ctx, null, 'Big Boss');
    ok('3-mana ramp reaches a 5-mana commander on turn 4', /3-mana ramp still drops Big Boss on turn 4, assuming you hit your land drops/.test(await turn('Cultivate', cmd(5))), await turn('Cultivate', cmd(5)));
    ok('1 and 2-mana ramp reach a 4-mana commander on turn 3', /2-mana ramp puts Big Boss.*turn 3/.test(await turn('Arcane Signet', cmd(4))) && /1-mana ramp puts Big Boss.*turn 3/.test(await turn('Llanowar Elves', cmd(4))));
    const no = [];
    for (const [n, c] of [['Oashra Cultivator', cmd(4)], ['Elvish Reclaimer', cmd(4)], ['Dark Ritual', cmd(4)], ['Exploration', cmd(4)], ['Goblin Electromancer', cmd(4)], ['Sol Ring', cmd(4)], ['Cultivate', cmd(4)], ['Arcane Signet', cmd(6)], ['Arcane Signet', cmd(4, 'This spell costs {1} less to cast for each artifact.')], ['Arcane Signet', cmd(4, 'Ninjutsu {U}{B}')], ['Lightning Bolt', cmd(4)]]) { const w = await turn(n, c); if (/land drops/.test(w)) no.push([n, c.cmdSc.oracle, w]); }
    ok('no turn is promised for burst, extra land drops, cost reducers, other costs or discounted commanders', !no.length, no);
    // Low-play cards
    const rare = { numDecks: 600, potentialDecks: 90000, pct: 0.67 };
    ok('a little-played card says so with its numbers', /💎 Low-Play Pick: 0\.7% of the 90,000 EDHREC decks/.test(await run('Guttersnipe', null, rare)), await run('Guttersnipe', null, rare));
    ok('with high synergy it is a hidden gem', /💎 Hidden Gem/.test(await run('Guttersnipe', null, rare, 'Big Boss', 0.2)));
    ok('not on a small sample, a common card, a land or a staple', !/💎/.test(await run('Guttersnipe', null, { numDecks: 60, potentialDecks: 9000, pct: 0.67 })) && !/💎/.test(await run('Guttersnipe', null, { numDecks: 9000, potentialDecks: 90000, pct: 10 })) && !/💎/.test(await run('Command Tower', null, rare)) && !/💎/.test(await run('Sol Ring', null, rare)));
    // Rate notes: stat lines, spell rates and abilities used from the hand
    const full = (sc, cmdName) => page.evaluate(([sc, cmdName]) => { const a = autoAnalyzeCard(sc, null, cmdName || '', null, { themes: [], deckNames: new Set(), cards: [] }); return a.good + '\n' + a.why; }, [sc, cmdName]);
    const withPT = n => { const c = by.get(n); return { ...slim(n), power: c.power, toughness: c.toughness }; };
    const kal = await full(withPT('Kalakscion, Hunger Tyrant'));
    ok('a big vanilla creature gets its stat line, the commander damage math and the exchange', /7\/2 for 3 mana: far more power/.test(kal) && /three unblocked hits reach 21/.test(kal) && /2 power trades with it/.test(kal) && /No abilities/.test(kal), kal);
    const yar = await full(withPT('Yargle, Glutton of Urborg')), ym = await full(withPT('Yargle and Multani'));
    ok('Yargle and Yargle and Multani have talking points', /9\/3 for 5 mana/.test(yar) && /Fling throws all 9/.test(yar) && /two unblocked hits reach 21/.test(ym) && /\+3\/\+0 or more and one hit/.test(ym), [yar, ym]);
    const boon = await full(slim('Boon of the Wish-Giver'));
    ok('cycling is called an ability that counterspells miss, on a steep draw spell', /Cycling: pay 1 .*discard it to draw a card, at instant speed/.test(boon) && /Stifle/.test(boon) && /four cards is steep/.test(boon), boon);
    const rates = [['Lightning Bolt', /3 damage for 1 mana is as good as burn gets/], ['Swords to Plowshares', /as cheap as it gets/], ['Counterspell', /classic rate/], ['Wrath of God', /^(?![\s\S]*board wipe (?:for|is))/], ['Harmonize', /^(?![\s\S]*(?:strong rate|is steep))/], ['Final Fortune', /lose the game at the end of that extra turn/], ['Zahid, Djinn of the Lamp', /not the only way/]];
    bad = []; for (const [n, re] of rates) { const w = await full(withPT(n)); if (!re.test(w)) bad.push([n, w]); }
    ok('spells are measured against the usual rate, and odd costs are read', !bad.length, bad);
    ok('a high EDHREC rank is said with its number', /ranks #12 among/.test(await full({ ...slim('Cyclonic Rift'), edhrecRank: 12 })) && !/ranks #/.test(await full({ ...slim('Cyclonic Rift'), edhrecRank: 900 })));
    ok('every creature is weighed against its price', /2\/2 for 2 mana is a normal body/.test(await full(withPT('Sculptor of Winter'))) && /3\/2 for 4 mana is a small body/.test(await full(withPT('Snapping Drake'))));
    // Downsides, honest verdicts and plain talking points
    const orc = async (name, type, mana, cmc, oracle, power, toughness, extra, edh) => full({ name, type, mana, cmc, oracle, power, toughness, ...extra }) && page.evaluate(([sc, edh]) => { const a = autoAnalyzeCard(sc, edh, '', null, { themes: [], deckNames: new Set(), cards: [] }); return a.good + '\n' + a.why; }, [{ name, type, mana, cmc, oracle, power, toughness, ...extra }, edh]);
    const dn = [['Phyrexian Soulgorger', /Cumulative upkeep \(sacrifice a creature\)/, /usually buys/], ["Sorrow's Path", /damages you and your own creatures \(2 each\)/, /extra value/], ['One with Nothing', /throw away your whole hand[\s\S]*text is all cost/]];
    const wrong = []; for (const [n, want, not] of dn) { const w = await full(withPT(n)); if (!want.test(w) || (not && not.test(w))) wrong.push([n, w]); }
    ok('real downsides are said, and praise they cancel is not', !wrong.length, wrong);
    const fair = []; for (const n of ['Disciple of Bolas', 'Squirrel Wrangler', 'Redcap Melee', 'Deranged Hermit', 'Blind-Spot Giant']) { const w = await full(withPT(n)); if (/Honest take/.test(w)) fair.push([n, w]); }
    ok('no verdict on a card that still does something, or is big for its price', !fair.length, fair);
    ok('a gained-control drawback and a discard-to-draw are read correctly', !/gets something out of it too: life/.test(await full(withPT('Goblin Cadets'))) && !/disaster|extra card/.test(await full(withPT('Pyretic Charge'))));
    const imp = withPT('Chimney Imp'), rareImp = { numDecks: 196, potentialDecks: 500000, pct: 0.04 }, impW = await orc(imp.name, imp.type, imp.mana, imp.cmc, imp.oracle, imp.power, imp.toughness, {}, rareImp);
    ok('a weak, rarely played card gets an honest verdict and no gem badge', /Honest take: 1\/2 for 5 mana is weak/.test(impW) && !/💎/.test(impW), impW);
    const bear = await page.evaluate(() => [betterAmong({ name: 'Grizzly Bears', mana: '{1}{G}', oracle: '', power: '2', toughness: '2' }, [{ name: 'Grizzly Bears', mana_cost: '{1}{G}', oracle_text: '', power: '2', toughness: '2' }, { name: 'Catch', mana_cost: '{1}{G}', oracle_text: 'Defender', power: '4', toughness: '4' }, { name: 'Other', mana_cost: '{1}{G}', oracle_text: 'At the beginning of your upkeep, you lose 1 life.', power: '5', toughness: '5' }, { name: 'Ashcoat Bear', mana_cost: '{1}{G}', oracle_text: 'Flash', power: '2', toughness: '2' }]), betterAmong({ name: 'X', mana: '{1}{G}', oracle: 'Flying', power: '2', toughness: '2' }, [{ name: 'Y', mana_cost: '{1}{G}', oracle_text: '', power: '5', toughness: '5' }])]);
    ok('a better card is named only when it does everything and more', bear[0] && bear[0].name === 'Ashcoat Bear' && bear[1] === null, bear);
    const tp = [['Skullclamp', /1 to cast and 1 to equip: 2 mana/], ['Keldon Warlord', /Its size is counted: the number of non-wall creatures/], ['Hornet Sting', /toughness 1 or less: that is about 21%/], ['Jade Monolith', /Each use costs 1 mana/], ['Shackles', /without removing it/]];
    const miss = []; for (const [n, re] of tp) { const w = await full(withPT(n)); if (!re.test(w)) miss.push([n, w]); }
    ok('cost of use, gear, limited damage and counted sizes get talking points', !miss.length, miss);
    // Smaller catches, and two bugs: Omniscience had no cost warning, Avacyn said one thing twice
    const sm = [['Cryptic Command', /It needs 3 blue mana/], ['Howling Mine', /Your opponents get it too/], ['Heartbeat of Spring', /Your opponents get it too/], ['Phyrexian Arena', /waits for your next upkeep/], ['Meren of Clan Nel Toth', /leans on your graveyard/], ['Omniscience', /10 mana is usually your whole turn/]];
    const lost = []; for (const [n, re] of sm) { const w = await full(withPT(n)); if (!re.test(w)) lost.push([n, w]); }
    ok('colour cost, shared effects, upkeep waits, graveyard needs and Omniscience are warned', !lost.length, lost);
    const av = await full(withPT('Avacyn, Angel of Hope'));
    ok('the indestructible catch is said once', (av.match(/toughness loss/g) || []).length === 1, av);
    const quiet = []; for (const [n, re] of [['Black Market Connections', /next upkeep/], ['Living Tsunami', /next upkeep/], ['Wizened Snitches', /opponents get it too/], ['Trusty Retriever', /leans on your graveyard/], ['Solemn Simulacrum', /leans on your graveyard|opponents get it too/], ['Lightning Bolt', /coloured|graveyard/]]) { const w = await full(withPT(n)); if (re.test(w)) quiet.push([n, w]); }
    const mono = await page.evaluate(sc => autoAnalyzeCard(sc, null, 'Boss', null, { themes: [], deckNames: new Set(), cards: [], cmdSc: { name: 'Boss', cmc: 4, colors: ['U'], oracle: '', type: 'Legendary Creature' } }).why, slim('Cryptic Command'));
    ok('the new catches stay quiet where they do not apply', !quiet.length && !/It needs 3 blue/.test(mono), [quiet, mono]);
    ok('no page errors', !errs.length, errs.slice(0, 3));
    const good = printResults('studionotes', checks); writeOut('studionotes', checks); await h.close(); process.exit(good ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
