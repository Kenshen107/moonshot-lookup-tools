# Bot AI Table-Talk & Politics Tuning Spec (127-Game Gameplay Corpus)

> **Grounded in:** 127 full 4-player Commander gameplay transcripts (**1,671,452 spoken words** across Commander At Home [43], The Spike Feeders [39], Tolarian Community College Shuffle Up & Play [35], The Command Zone [9], Elder Dragon Hijinks [1]; stored locally in untracked `art-inbox/youtube-transcripts/wave3/commander_gameplay/`).
> **Cross-checked against:** `spellslinger/07c-politics.js`, `07d-lines.js`, `07d-banter.js`, `07d4-reactions.js`, `07g-characters.js`, `07h-deal-tension.js`, `07i-table-sense.js`, `07o-engine-threats.js`, and `docs/notes/spellslinger-bots.md`.
> **Constraints respected:** Deterministic (no `Math.random()` so seeded lab games replay identically), off in `AUTOPLAY` / `__LAB`, pods only (3–4 players so 2-player lab baseline stays untouched), zero third-party transcripts committed.

---

## 1. Real-Table Communication Frequency (127 Full Commander Games)

| Table-Talk Category | Games Present | Top Natural Table Signals |
|---|---:|---|
| **Stack, Combat & Priority** | **126 / 127** (99%) | `i'll take` (461), `go to combat` (406), `in response` (331), `resolves` (211), `on the stack` (207) |
| **Reactions & Sportsmanship** | **122 / 127** (96%) | `oh no` (460), `good game` (151), `classic` (98), `gg` (63), `gotcha` (50), `respect` (42) |
| **Open Mana & Hand Reads** | **101 / 127** (80%) | `tapped out` (96), `cards in hand` (88), `top deck` (23), `no cards in hand` (21), `holding up` (16) |
| **Attack Excuses & Commander Dmg** | **101 / 127** (80%) | `commander damage` (259), `no blockers` (40), `revenge` (39), `highest life` (32), `most life` (14), `spread the love` (7) |
| **Threat Callouts & Deflection** | **94 / 127** (74%) | `the problem` (189), `i have nothing` (43), `biggest threat` (22), `don't look at me` (15), `does anyone have a` (6) |
| **Deals & Conditional Offers** | **86 / 127** (68%) | `if i don't` (72), `alliance` (36), `leave me alone` (23), `won't attack you` (17), `make a deal` (16), `handshake` (14) |
| **Tax & Trigger Reminders** | **77 / 127** (61%) | `esper sentinel` (65), `pay the one` (44), `pay the two` (31), `do you pay` (26), `trigger on the stack` (23) |

---

## 2. Six Missing Table-Talk Events (`TALK` Keys for `07d-lines.js` / `07d4-reactions.js`)

All 6 map cleanly onto existing hooks (`fire`, `banterTurnStart`, `aiRespond`, `aiCastFog`, `07i-table-sense.js`) with the existing 6-turn per-event cooldown (`talkSeen`) so chat stays lively without spamming:

### 1. `deflect` — "Look at Their Board, Not Mine!" (94 / 127 games)
- **Trigger:** Bot is attacked or targeted by `{foe}` while another living player `{arch}` has higher `podThreat` (or `>= 6` cards in hand) and the bot is NOT the archenemy.
- **Sample lines (by character voice):**
  - `_`: `"Why me, {foe}? Look at {arch}'s board!"`, `"Don't look at me — {arch} is the real problem."`
  - `greg`: `"Hey now, {foe}, I'm just sitting here! {arch} is running away with it."`
  - `marcus`: `"Misplaced aggression, {foe}. Check {arch}'s hand size."`
  - `trevor`: `"{arch} is ahead on board and cards, {foe}. Check the math."`
  - `luke`: `"I have nothing! Literally a harmless little guy. Hit {arch}!"`

### 2. `taxAsk` — "Do You Pay the 1?" (77 / 127 games)
- **Trigger:** Bot controls a tax trigger (`Rhystic Study`, `Smothering Tithe`, `Esper Sentinel`, `Mystic Remora`) when an opponent triggers it (respecting the 6-turn cooldown so it fires once in a while as a fun running joke, not every single spell!).
- **Sample lines:**
  - `_`: `"Trigger on the stack — paying the {n}, {foe}?"`, `"Do you pay the {n}?"`
  - `greg`: `"Gotta ask, {foe} — paying the {n}?"`
  - `sam`: `"Don't pay it, {foe}, be brave!"`
  - `marcus`: `"Pay {n}, or feed my hand."`
  - `brenda`: `"That's {n} mana or free value for me."`

### 3. `openMana` / `tappedOut` / `topDeck` — Reading the Table Out Loud (101 / 127 games)
- **Trigger A (`openMana`):** When `showsMana` (`07i-table-sense.js`) holds a bot's attacker back from a player with open blue/interaction mana.
  - `_`: `"{foe} has open mana and cards in hand... I'm not walking into that."`
  - `marcus`: `"Two open mana from {foe}. Noted."`
- **Trigger B (`tappedOut`):** When the current archenemy finishes their turn with 0 untapped lands/mana sources.
  - `_`: `"{foe} is completely tapped out — shields are down, table!"`
- **Trigger C (`topDeck`):** When a bot casts a non-land spell with `0` cards left in hand right after drawing for turn.
  - `_`: `"Right off the top!"`, `"Living off the top of the deck."`

### 4. `atkPolite` & `cmdDmgWarn` — Early Diplomatic Excuses & 21-Damage Callouts (101 / 127 games)
- **Trigger A (`atkPolite`):** Turn `<= 5`, non-grudge attack at the highest-life opponent (no blocks / chip damage).
  - `_`: `"Nothing personal, {foe} — just trimming the highest life total."`, `"Spreading the love, {foe}. You're at {n}."`
- **Trigger B (`cmdDmgWarn`):** Any player reaches `14+` commander damage from a single commander (`P.cmdDmg >= 14`).
  - `_`: `"Heads up table — {foe} is at {n} commander damage!"`
  - `trevor`: `"Fourteen-plus commander damage on {foe}. One more big hit is lethal."`

### 5. `stackCall` & `inResponse` — Table Stack Check (126 / 127 games)
- **Trigger A (`stackCall`):** A high-threat spell (`cmc >= 6`, wipe, or `engineKind` / `ANSWER_ON_SIGHT` commander) hits the stack and a bot has NO response.
  - `_`: `"Can anyone answer {card}? I've got nothing."`, `"Does {card} resolve? Somebody stop that!"`
- **Trigger B (`inResponse`):** When a bot casts a counterspell, fog (`aiCastFog`), or combat trick (`aiCombatTricks`).
  - `_`: `"Hold on — in response to {card}!"`, `"Not so fast — gotcha!"`

### 6. `respectPlay` & `gg` — Sportsmanship Reactions (122 / 127 games)
- **Trigger A (`respectPlay`):** A bot's attacker gets blown out by a human combat trick or instant removal.
  - `_`: `"Walked right into that one. Nice play, {foe}."`, `"Fair enough — respect, {foe}."`
- **Trigger B (`gg`):** Short character-voiced closing line in `banterEnd` when the game ends.

---

## 3. Three Deterministic Politics Mechanics Updates (`07c-politics.js` / `07h-deal-tension.js`)

1. **Early Chip-Damage Grudge Discount (Real Commander Etiquette):**
   - In `noteGrudge`, when `G.turn <= 5`, the attack dealt `<= 3` damage, and the defender was tied for **highest life total** at the table, halve the grudge added (and skip `hitAgain` anger). Real tables don't go to blood-feud war over a turn-3 2/2 hitting the 40-life player!
2. **Engine-Removal Deal Trigger (`07h-deal-tension.js` + `07o-engine-threats.js`):**
   - Currently `dealTension` checks salt, grudge, archenemy, low life, runaway threat, and win threat. Add **`+1.5` deal tension** when any player has **2+ active engines** (`engineKind(o)` from `07o-engine-threats.js`) or an **`ANSWER_ON_SIGHT`** commander on board — making pacts against snowballing engine players kick in *before* they bury the table.
3. **Monarch & Goad Banter Hooks:**
   - Fill the gap noted in `docs/notes/spellslinger-bots.md` line 37: add `monarchTake` (*"I'll take that crown, thank you."*) and `goaded` (*"Forced to swing — blame {foe}, not me!"*) lines so bots acknowledge table-wide political mechanics out loud.

---

## 4. Suggested Rollout Order (For Claude)
1. **Lines & Hooks (`07d-lines.js`, `07d4-reactions.js`):** Add the 6 new `TALK` events (`deflect`, `taxAsk`, `openMana`/`tappedOut`/`topDeck`, `atkPolite`/`cmdDmgWarn`, `stackCall`/`inResponse`, `respectPlay`).
2. **Politics Polish (`07c-politics.js`, `07h-deal-tension.js`):** Early highest-life chip-damage grudge discount + engine-stacking deal tension (`+1.5`).
3. **Verification:** Run `tests/suites/pod.js`, `tests/suites/tension.js`, `tests/suites/tablesense.js`, and confirm 2-player lab baseline stays 100% unchanged.
