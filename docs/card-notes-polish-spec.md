# Logic & Verbiage Audit — Card Notes, Downsides & Deck Health (for Claude)

> **Reviewed Commits:** `cc88ff2`, `67e1134`, `928536e` (`Creator_Slides.html`, `spellslinger/04n-deck-health.js`, `spellslinger/07o-engine-threats.js`).
> **Overall Take:** `NOTE_PAR` (real Scryfall P/T percentiles), `NOTE_TOUGH` (% of Commander creatures killed), live `findBetter()`, and putting downsides first are **strong, genuinely differentiated features**. Below are the **5 real logic bugs/gaps** and **7 verbiage fixes** that will make the slides read like a top MTG YouTuber instead of a parser.

---

## 1. Logic Bugs & Misplaced Notes (Fix First)

### Bug 1 — `pointNotes()` Puts Downsides Inside the LEFT `"✨ Why It's Good"` Box
- **Where:** `Creator_Slides.html` lines ~2800–2832 (`pointNotes`) merged directly into `good = [...rate, ...]` on line 3664.
- **Problem:** Negative/limiting lines like:
  - *"It can't hit everything: only a nonblack creature. Check what your table plays."*
  - *"It only hits creatures, so it can never go at a player's life total."*
  - *"It deals with a creature without removing it: get rid of the Aura and the creature is back to normal."*
  - *"6 to cast and 3 to equip: 9 mana before it does anything."*
  currently render under **`✨ WHY IT'S GOOD`**!
- **Fix:** Have `pointNotes(sc)` return `{ good: [], con: [] }` so positive stats (`"3 damage kills ~69% of Commander creatures"`) go to the **left** box and limits/costs (`"Only hits nonblack creatures"`, `"9 total mana to cast and equip"`) go to the **right** (`⚠️`) box.

### Bug 2 — `rateNotes()` Wastes Bullet #1 of `"✨ Why It's Good"` Calling Utility Creatures `"Small Body"`
- **Where:** `Creator_Slides.html` line ~2638 (`else if (p + u < par[0] + par[2]) rate.push(...)`).
- **Problem:** On cards like `Blood Artist` (`0/1` for 2), `Esper Sentinel`, `Birds of Paradise`, or `Orcish Bowmasters`, Bullet #1 under **`✨ WHY IT'S GOOD`** reads: *"0/1 for 2 mana is a small body for the price (the middle one is about 2/2), so what you are paying for is the text."* Nobody opens a breakdown of `Blood Artist` talking about its `0/1` stat line!
- **Fix:** Only emit `p/u` stat commentary in `rate` when the body is **actually notable** (above-par stats, vanilla creature, high power `>= 6`, or commander-damage clock) — skip the `"small body / normal body"` filler on creatures that already have real text (`!vanilla` and `p + u <= par[0] + par[2]`).

### Bug 3 — `NOTE_DOWN` `'land'` False-Positives on `Harrow`, `Roiling Regrowth`, & Optional Sac Abilities
- **Where:** `Creator_Slides.html` line ~2719.
- **Problem:** The prefix `(?:as an additional cost...|when ~ enters...)?` is optional, so it fires as a **heavy (`true`)** downside on:
  - Optional activated abilities (`Sylvan Safekeeper`, `Zuran Orb`, `Borborygmos`)
  - Land-sac ramp that puts you **UP** a land (`Harrow`, `Springbloom Druid`, `Roiling Regrowth` — *"sets your mana back"* is literally false for `Harrow`!)
- **Fix:** Exclude `"you may sacrifice"`, exclude activated costs unless it's a mandatory cast/ETB/upkeep cost, and exclude cards that search for 2+ lands onto the battlefield (`Harrow` / `Roiling Regrowth` — their real risk is **Additional cost paid even if countered**!).

### Bug 4 — `"Hardly anyone plays it"` Verdict Fires on Brand-New Sets & Hidden Gems
- **Where:** `Creator_Slides.html` line ~2770 (`else if (known && edh.pct < 0.3 && !f.land) verdict = "Honest take: hardly anyone plays it..."`).
- **Problem:** Brand-new cards (still climbing EDHREC) and legit sleeper gems get slapped with a negative `⚠️ Honest take: hardly anyone plays it` warning even when the card is strong or brand new.
- **Fix:** Only emit the negative low-playrate verdict if the card is **older than ~180 days** (`sc.released_at` / `sc.year`) AND has weak/ordinary text or `tiny` stats — otherwise don't treat `< 0.3%` EDHREC alone as a `⚠️` downside.

### Bug 5 — 6 High-Signal Downsides From `docs/card-downsides-spec.md` Still Missing
Claude nailed `pips`, `shared`, `wait` (upkeep), `grave`, `cumulative`, `echo`, `fade`, `untap`, `skip`, `noblock`, `mustattack`. Still worth adding to `softDownNotes` / `NOTE_DOWN`:
1. **Aura 2-for-1 risk** *(buff Auras, excluding `Bestow`, `Umbra armor`, `Rancor`-style returners)* → right box `⚠️`!
2. **Additional cost paid even if countered** (`As an additional cost to cast ~, sacrifice a creature/artifact...` — `Deadly Dispute`, `Village Rites`, `Natural Order`, `Diabolic Intent`, `Harrow`, `Crop Rotation`).
3. **Token / Counter Doubler empty-board floor** (`>= 4` MV `Doubling Season`, `Anointed Procession`, `Parallel Lives`, `Ojer Taq` with no ETB tokens).
4. **Fight / Bite spell fizzle & blowout risk** (`Prey Upon`, `Ram Through`, `Bite Down`).
5. **Multi-type Artifact/Enchantment Creature double-vulnerability** (`Solemn Simulacrum`, `Esper Sentinel`, `Nyxbloom Ancient`, excluding `indestructible`/`hexproof`).
6. **Wheels / Mill feeding opponents' graveyards** (`Windfall`, `Wheel of Fortune`, `Mesmeric Orb`, excluding exile).

---

## 2. Verbiage & YouTube-Delivery Polish (7 Concrete Rewrites)

| # | Current Wording (Problem) | Suggested Rewrite (Punchy, Spoken-Ready) |
|---|---|---|
| 1 | **`"for the price"`** (used 6× in `rateNotes` right underneath the green **`CURRENT PRICE ($11.84)`** box — confuses mana value with dollar price!) | Always say **`"for ${N} mana"`** or **`"at ${N} mana"`** — never `"for the price"`. |
| 2 | **`"coloured mana symbols"`** / **`"colour"`** (British spelling in `softDownNotes`) | Use US MTG spelling: **`"colored mana symbols"`** / **`"color"`** (`"Needs 3 black pips — tough to cast on curve outside mono-black or strong fixing."`). |
| 3 | **`"You throw away your whole hand, which is usually a disaster."`** (too hyperbolic for `LED`/Madness/hellbent cards) | **`"Discards your entire hand — only worth it when empty-handed or built around graveyard/madness payoffs."`** |
| 4 | **`"An opponent gets something out of it too: a token or more."`** (`"a token or more"` reads awkwardly) | **`"Gives an opponent a token (or cards/life) in return."`** |
| 5 | **`"3 damage kills a creature with toughness 3 or less: that is about 69% of creatures."`** (great stat, wordy delivery) | **`"3 damage kills ~69% of Commander creatures (3 toughness or less)."`** |
| 6 | **`"Its power is something other cards can use: Fling throws all 7 at any target, and Greater Good turns it into 7 cards (then you discard three)."`** (run-on sentence for a slide bullet) | **`"7 power fuels power-matters payoffs like Fling or Greater Good."`** |
| 7 | **`"About 12.5 lands come in tapped, which costs you tempo."`** (`04n-deck-health.js` line 101 — *"12.5 lands"* sounds odd!) | **`"Tapped-land score: 12.5 (1 per always-tapped, 0.5 per conditional) — enough to slow your curve."`** |

---

## 3. Small Bonus Upgrade in `07o-engine-threats.js`
- `ANSWER_ON_SIGHT` currently lists 8 great snowballs (`Krenko`, `Kaalia`, `Magda`, `K'rrik`, `Winota`, `Kinnan`, `Tergrid`, `Jodah`). Consider adding 6–8 more classic pod snowballs (`Korvold, Fae-Cursed King`, `Chulane, Teller of Tales`, `Urza, Lord High Artificer`, `Yuriko, the Tiger's Shadow`, `Najeela, the Blade-Blossom`, `Miirym, Sentinel Wyrm`, `Voja, Jaws of the Conclave`, `Prosper, Tome-Bound`).
