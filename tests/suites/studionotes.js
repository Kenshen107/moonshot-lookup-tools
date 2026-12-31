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
    ok('Yargle and Yargle and Multani have talking points', /9\/3 for 5 mana/.test(yar) && /9 power fuels payoffs like Fling/.test(yar) && /two unblocked hits reach 21/.test(ym) && /\+3\/\+0 or more and one hit/.test(ym), [yar, ym]);
    const boon = await full(slim('Boon of the Wish-Giver'));
    ok('cycling is called an ability that counterspells miss, on a steep draw spell', /Cycling: pay 1 .*discard it to draw a card, at instant speed/.test(boon) && /Stifle/.test(boon) && /four cards is steep/.test(boon), boon);
    const rates = [['Lightning Bolt', /3 damage for 1 mana is as good as burn gets/], ['Swords to Plowshares', /as cheap as it gets/], ['Counterspell', /classic rate/], ['Wrath of God', /^(?![\s\S]*board wipe (?:for|is))/], ['Harmonize', /^(?![\s\S]*(?:strong rate|is steep))/], ['Final Fortune', /lose the game at the end of that extra turn/], ['Zahid, Djinn of the Lamp', /not the only way/]];
    bad = []; for (const [n, re] of rates) { const w = await full(withPT(n)); if (!re.test(w)) bad.push([n, w]); }
    ok('spells are measured against the usual rate, and odd costs are read', !bad.length, bad);
    ok('a high EDHREC rank is said with its number', /ranks #12 among/.test(await full({ ...slim('Cyclonic Rift'), edhrecRank: 12 })) && !/ranks #/.test(await full({ ...slim('Cyclonic Rift'), edhrecRank: 900 })));
    const art = await page.evaluate(sc => autoAnalyzeCard(sc, null, '', null, { themes: [], deckNames: new Set(), cards: [] }).good.split('\n'), withPT('Blood Artist'));
    ok('every creature gets a stat line with its damage clock, after its talking points', /2\/2 for 2 mana is above|2\/2 for 2 mana/.test(await full(withPT('Sculptor of Winter'))) && art.length > 1 && /^0\/1 for 2 mana is below average\. No power/.test(art[art.length - 1]) && /20 unblocked hits/.test(await full(withPT('Sculptor of Winter'))), art);
    ok('a small keyword creature is called below average', /3\/2 for 4 mana is below average/.test(await full(withPT('Snapping Drake'))));
    // Downsides, honest verdicts and plain talking points
    const orc = async (name, type, mana, cmc, oracle, power, toughness, extra, edh) => full({ name, type, mana, cmc, oracle, power, toughness, ...extra }) && page.evaluate(([sc, edh]) => { const a = autoAnalyzeCard(sc, edh, '', null, { themes: [], deckNames: new Set(), cards: [] }); return a.good + '\n' + a.why; }, [{ name, type, mana, cmc, oracle, power, toughness, ...extra }, edh]);
    const dn = [['Phyrexian Soulgorger', /Cumulative upkeep \(sacrifice a creature\)/, /usually buys/], ["Sorrow's Path", /damages you and your own creatures \(2 each\)/, /extra value/], ['One with Nothing', /Discards your entire hand[\s\S]*text is all cost/]];
    const wrong = []; for (const [n, want, not] of dn) { const w = await full(withPT(n)); if (!want.test(w) || (not && not.test(w))) wrong.push([n, w]); }
    ok('real downsides are said, and praise they cancel is not', !wrong.length, wrong);
    const fair = []; for (const n of ['Disciple of Bolas', 'Squirrel Wrangler', 'Redcap Melee', 'Deranged Hermit', 'Blind-Spot Giant']) { const w = await full(withPT(n)); if (/Honest take/.test(w)) fair.push([n, w]); }
    ok('no verdict on a card that still does something, or is big for its price', !fair.length, fair);
    ok('a gained-control drawback and a discard-to-draw are read correctly', !/gets something out of it too: life/.test(await full(withPT('Goblin Cadets'))) && !/disaster|extra card/.test(await full(withPT('Pyretic Charge'))));
    const imp = withPT('Chimney Imp'), rareImp = { numDecks: 196, potentialDecks: 500000, pct: 0.04 }, impW = await orc(imp.name, imp.type, imp.mana, imp.cmc, imp.oracle, imp.power, imp.toughness, { released: '2003-07-28' }, rareImp);
    ok('a weak, rarely played card gets an honest verdict and no gem badge', /Honest take: 1\/2 for 5 mana is weak/.test(impW) && !/💎/.test(impW), impW);
    const fresh = await orc(imp.name, imp.type, imp.mana, imp.cmc, imp.oracle, imp.power, imp.toughness, { released: new Date().toISOString().slice(0, 10) }, rareImp);
    ok('a brand-new card is not judged by how few play it yet', !/Honest take/.test(fresh), fresh);
    const bear = await page.evaluate(() => [betterAmong({ name: 'Grizzly Bears', mana: '{1}{G}', oracle: '', power: '2', toughness: '2' }, [{ name: 'Grizzly Bears', mana_cost: '{1}{G}', oracle_text: '', power: '2', toughness: '2' }, { name: 'Catch', mana_cost: '{1}{G}', oracle_text: 'Defender', power: '4', toughness: '4' }, { name: 'Other', mana_cost: '{1}{G}', oracle_text: 'At the beginning of your upkeep, you lose 1 life.', power: '5', toughness: '5' }, { name: 'Ashcoat Bear', mana_cost: '{1}{G}', oracle_text: 'Flash', power: '2', toughness: '2' }]), betterAmong({ name: 'X', mana: '{1}{G}', oracle: 'Flying', power: '2', toughness: '2' }, [{ name: 'Y', mana_cost: '{1}{G}', oracle_text: '', power: '5', toughness: '5' }])]);
    ok('a better card is named only when it does everything and more', bear[0] && bear[0].name === 'Ashcoat Bear' && bear[1] === null, bear);
    const tp = [['Skullclamp', /2 mana to cast and equip/], ['Keldon Warlord', /Its size grows with the number of non-wall creatures/], ['Hornet Sting', /kills about 21% of Commander creatures/], ['Jade Monolith', /1 mana per use/], ['Shackles', /remove the Aura and it is back/]];
    const miss = []; for (const [n, re] of tp) { const w = await full(withPT(n)); if (!re.test(w)) miss.push([n, w]); }
    ok('cost of use, gear, limited damage and counted sizes get talking points', !miss.length, miss);
    // Smaller catches, and two bugs: Omniscience had no cost warning, Avacyn said one thing twice
    const sm = [['Cryptic Command', /Needs 3 blue mana/], ['Howling Mine', /Your opponents get it too/], ['Heartbeat of Spring', /Your opponents get it too/], ['Phyrexian Arena', /waits for your next upkeep/], ['Meren of Clan Nel Toth', /leans on your graveyard/], ['Omniscience', /10 mana is usually your whole turn/]];
    const lost = []; for (const [n, re] of sm) { const w = await full(withPT(n)); if (!re.test(w)) lost.push([n, w]); }
    ok('colour cost, shared effects, upkeep waits, graveyard needs and Omniscience are warned', !lost.length, lost);
    const av = await full(withPT('Avacyn, Angel of Hope'));
    ok('the indestructible catch is said once', (av.match(/toughness loss/g) || []).length === 1, av);
    const quiet = []; for (const [n, re] of [['Black Market Connections', /next upkeep/], ['Living Tsunami', /next upkeep/], ['Wizened Snitches', /opponents get it too/], ['Trusty Retriever', /leans on your graveyard/], ['Solemn Simulacrum', /leans on your graveyard|opponents get it too/], ['Lightning Bolt', /coloured|graveyard/]]) { const w = await full(withPT(n)); if (re.test(w)) quiet.push([n, w]); }
    const mono = await page.evaluate(sc => autoAnalyzeCard(sc, null, 'Boss', null, { themes: [], deckNames: new Set(), cards: [], cmdSc: { name: 'Boss', cmc: 4, colors: ['U'], oracle: '', type: 'Legendary Creature' } }).why, slim('Cryptic Command'));
    ok('the new catches stay quiet where they do not apply', !quiet.length && !/Needs 3 blue/.test(mono), [quiet, mono]);
    // The polish spec: limits go right, land sacrifices only count when forced and behind, two more catches
    const boxes = n => page.evaluate(sc => { const a = autoAnalyzeCard(sc, null, '', null, { themes: [], deckNames: new Set(), cards: [] }); return [a.good, a.why]; }, withPT(n));
    const split = []; for (const [n, re] of [['Hornet Sting', /Only hits/], ['Sword of Feast and Famine', /total mana to cast and equip/]]) { const [g, w] = await boxes(n); if (re.test(g)) split.push([n, g, w]); }
    const [, doom] = await boxes('Doom Blade');
    ok('limits and costs are in the warning box, not under why it is good', !split.length && /⚠️ Only hits a nonblack creature/.test(doom), [split, doom]);
    const land = []; for (const n of ['Harrow', 'Sylvan Safekeeper', 'Zuran Orb', 'Springbloom Druid', 'Roiling Regrowth']) { const w = await full(withPT(n)); if (/mana back/.test(w)) land.push([n, w]); }
    ok('optional or profitable land sacrifices are not a setback, and Harrow still warns about counters', !land.length && /countered/.test(await full(withPT('Harrow'))) && /mana back/.test(await full(withPT('Wood Elemental'))), land);
    ok('graveyard-filling and two card types are warned', /Fills opponents' graveyards/.test(await full(withPT('Windfall'))) && /artifact removal hits it/.test(await full(withPT('Solemn Simulacrum'))));
    ok('no slide says "for the price" or uses British spelling', !/for the price|colour/.test(await full(withPT('Chimney Imp')) + await full(withPT('Cryptic Command')) + await full(withPT('Yargle and Multani'))));
    // Mistakes found by the outside audit, and cards whose printed stats are not their size
    const missed = [];
    for (const [n, bad, good] of [['Crop Rotation', /mana back|on top of your normal|tends to stick/, /Trades one of your lands/], ['Necropotence', /graveyard hate/], ['Rancor', /lose the Aura/],
      ['Lightning Greaves', /pay the equip cost/, /Moving it is free/], ['Embercleave', /total mana to cast/, /Moving it to another creature/], ['Charix, the Raging Isle', /cost more than printed/],
      ['Force of Will', /is expensive|costs you life/, /second card from your hand/], ["Death's Shadow", /far more power|13 power/, /only big when your life/], ['Phyrexian Dreadnought', null, /sacrifice condition/],
      ['Swords to Plowshares', /Swords to Plowshares territory/], ["Thassa's Oracle", /see it coming/, /enter trigger/], ['Spike Feeder', /0\/0|No power/, /2\/2 for 3 mana, counting the counters/],
      ['Triskelion', /1\/1 for|1 toughness/, /4\/4 for 6 mana, counting/]]) {
      const w = await full(withPT(n)); if ((bad && bad.test(w)) || (good && !good.test(w))) missed.push([n, w]);
    }
    ok('audit mistakes are gone and printed stats are not mistaken for real size', !missed.length, missed);
    const shaped = [];
    for (const [n, re] of [['Sheoldred, the Apocalypse', /Big body: 4\/5/], ['Kalakscion, Hunger Tyrant', /Glass cannon: 7\/2/], ['Charix, the Raging Isle', /Wall: 0\/17/]]) { const w = await full(withPT(n)); if (!re.test(w)) shaped.push([n, w]); }
    for (const n of ['Blood Artist', 'Grizzly Bears', 'Serra Angel']) { const w = await full(withPT(n)); if (/Big body|Glass cannon|Wall:/.test(w)) shaped.push([n, w]); }
    ok('big bodies, glass cannons and walls are labeled, ordinary bodies are not', !shaped.length, shaped);
    // Gate, payoff, unlock (docs/card-gate-payoff-and-mechanics-spec.md)
    const both = (name, edh) => page.evaluate(([sc, edh]) => { const r = autoAnalyzeCard(sc, edh, '', null, { themes: [], deckNames: new Set(), cards: [] }); return { good: r.good, why: r.why }; }, [slim(name), edh || null]);
    const fruit = await both('Fruit of the First Tree', { numDecks: 8220, potentialDecks: 4000000, pct: 0.2 });
    ok('a death-trigger Aura says what locks it, what unlocks it, and that it fits any creature', /empty-handed/.test(fruit.why) && /sacrifice outlet.*high-toughness/.test(fruit.why) && /opponent's creature/.test(fruit.good), fruit);
    ok('the deck count and price are not repeated from the stat boxes', !/decks on EDHREC\.|right now\./.test(fruit.why), fruit.why);
    const gate = async (n, re) => { const r = await both(n); return [n, re.test(r.good + '\n' + r.why), r]; };
    const hits = [await gate('Kokusho, the Evening Star', /exile and bounce skip it[\s\S]*sacrifice outlet/), await gate("Rishkar's Expertise", /high-power creatures/), await gate('Browbeat', /pick whatever hurts them least/), await gate('Treasure Cruise', /Delve turns your graveyard into mana/), await gate('Phyrexian Arena', /flash enabler/), await gate('Boseiju, Who Endures', /channel ability|straight from your hand/)];
    ok('each gate and mechanic gets its line', hits.every(h => h[1]), hits.filter(h => !h[1]));
    const hush = [await gate('Solemn Simulacrum', /exile and bounce skip it|empty-handed/), await gate('Grizzly Bears', /Unlock it with/), await gate('Sol Ring', /Unlock it with/), await gate('Secret Rendezvous', /get a say/)];
    ok('and stays quiet where it does not apply', hush.every(h => !h[1]), hush.filter(h => h[1]));
    ok('no page errors', !errs.length, errs.slice(0, 3));
    const good = printResults('studionotes', checks); writeOut('studionotes', checks); await h.close(); process.exit(good ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
