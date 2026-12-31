# Architecture Spec: "Gate → Payoff → Unlock" Card Analysis & Mechanics Balancing Tables

> **Grounded in:** Wave 4 MTG Card Evaluation & Mechanics Corpus (22 transcripts / 89,114 spoken words across Tolarian Community College, Nizzahon Magic, Rhystic Studies, The Trinket Mage & MaldHound, Salubrious Snail, Based Deck Department; stored locally in untracked `art-inbox/youtube-transcripts/wave4_card_eval_and_mechanics/`) + live sweep of all **32,642 Commander-legal cards** in `tests/data/cards_all.json` (2026-12-31).
> **Rules respected:** US spelling, `N mana` (never `"for the price"`), every note strictly checkable from printed card text/data, zero invented "power level" numbers, zero third-party transcripts committed.

---

## 1. The Problem Illustrated by `Fruit of the First Tree`

`Fruit of the First Tree` (`{3}{G}`, Enchantment — Aura):
> *"Enchant creature. When enchanted creature dies, you gain X life and draw X cards, where X is its toughness."*

- **Current flat-regex output:**
  - *Left:* "The draw has no fixed limit. It counts its toughness." / "The life gain can be big..."
  - *Right:* "💎 Low-Play Pick: 0.2%..." / "In 8,220 decks on EDHREC." *(repeats the stat box above it; zero real downsides or unlock synergies!)*
- **What a Gate → Payoff → Unlock table automatically produces:**
  - *Left (Strength + Hidden Flex):* "Scales with toughness for big draw and lifegain." / "Says 'Enchant creature', not 'creature you control' — you can put it on an opponent's biggest creature as board-wipe insurance."
  - *Right (Locked Potential + How to Unlock):* "⚠️ Locked behind a death trigger: 4 mana at sorcery speed for zero cards right away. Exile, bounce, Aura removal, or opponents ignoring the creature can leave you empty-handed." / "🎯 Unlock it with a sacrifice outlet (to cash in on demand) and high-toughness creatures."

---

## 2. Table 1 — The Gate / Lock Taxonomy (32,642-Card Sweep)

Before writing prose bullets, classify **how a card's main payoff is gated**. Each gate maps directly to a **Floor/Counterplay Downside** and an **Unlock Synergy**:

| Gate ID | Detection Pattern (Checkable on Card Text) | Commander Pool Count | Floor / Counterplay (`⚠️`) | How to Unlock It (`🎯`) |
|---|---|---:|---|---|
| **`unlocked_etb`** | Creature with `When ~ enters` + draw/tutor/removal/token/ramp | **1,392** | *(High floor — no lock penalty)* | Blink, reanimation, and ETB doublers |
| **`aura_death_lock`** | `Aura` + `When enchanted creature dies` | **52** | "Zero payoff on cast: the creature has to die, so exile, bounce, or removing the Aura first leaves you empty-handed." | Sacrifice outlets (cash in on demand) or board-wipe insurance |
| **`aura_any_creature`** | `Aura` + `Enchant creature` *(without `you control` or `an opponent controls`)* + death/draw/steal/trigger upside | **906** *(subset with trigger)* | *(Hidden upside, not a downside!)* | "Says 'Enchant creature', so you can also attach it to an opponent's creature." |
| **`death_lock`** | Creature with `When ~ dies,` *(and no ETB)* | **636** | "Payoff is locked behind dying — exile and bounce skip the trigger." | Sacrifice outlets and death-trigger doublers |
| **`combat_lock`** | `Whenever ~ deals combat damage to a player` | **680** | "Locked behind connecting in combat — blockers, fogs, and instant removal stop it." | Evasion, trample, double strike, or haste |
| **`upkeep_lock`** | Non-instant/sorcery/land with `At the beginning of your upkeep,` *(no ETB / no Flash)* | **635** | "Waits a full turn cycle around the table before triggering once." | Flash enablers (cast on the prior end step) or protection |
| **`punisher_lock`** | `(?:target\|an\|any) opponent may` / `unless (?:an\|any\|target) opponent` / `Tribute` | **26+** | "Opponent's choice (punisher effect): they will always pick whichever mode hurts them least." | Cards that punish both choices or reduce their options |
| **`board_pt_lock`** | `greatest power/toughness` or `where X is its power/toughness` | **142** | "Scales with your board — weak or dead right after a board wipe, and instant removal in response can shrink it to zero." | High-power/toughness commanders and instant-speed protection |
| **`board_count_lock`** | `for each creature/artifact/enchantment you control` | **236** | "Explosive on a wide board, rough topdeck on an empty board." | Token generators and board-wipe protection |

---

## 3. Table 2 — Mechanics Balancing Tiers (From Wave 4 Design & Balancing Corpus)

Distilled from TCC (*Best Mechanics Ever* / *Worst Mechanics Ever*), Nizzahon (*Most Broken Mechanics*), and Rhystic Studies — grouped by **why** a mechanic is inherently strong or fragile in Magic's resource economy:

### A. Resource-Breaking / Cost-Cheat Mechanics (**664 Commander-legal cards**)
- **Keywords:** `Delve`, `Affinity`, `Convoke`, `Cascade`, `Discover`, `Emerge`, `Improvise`, `Phyrexian mana`, `without paying its mana cost`.
- **Why designers rate them high:** They convert non-mana resources (graveyard, board, life, free cast) into mana, breaking the normal turn-by-turn curve.
- **Note angle:** Highlight *what resource pays the discount* (e.g., *"Delve turns your graveyard into mana — strong with fetchlands and self-mill, weaker against graveyard hate"*).

### B. Floor-Raising / Smoothing Mechanics (**1,804 Commander-legal cards**)
- **Keywords:** `Cycling`, `Kicker` / `Multikicker`, `Flashback`, `Spree`, `Escalate`, `Entwine`, `Channel`, `Adventure`, `Foretell`, `Plot`, `MDFCs` (spell // land), `Surveil`.
- **Why designers rate them high:** They raise a card's **floor** by preventing dead draws early or late (a high-MV card with `Cycling`/`Channel`/`Adventure` is playable on turn 2 *and* turn 7; `MDFCs` prevent mana screw without causing flood).
- **Note angle:** Explicitly call out *"High floor: useful early and late instead of sitting stuck in hand."*

### C. Fragile / Parasitic / High-Setup Mechanics
- **Patterns:** `Punisher` (opponent chooses), `Aura` without self-return/Bestow/Umbra armor, `Delayed Death-Trigger Auras`, `Vanilla / Upkeep-only enchantments`, `Narrow tribal/mechanic payoffs` (e.g., `Venture`/`Energy`/`Splice` needing heavy deck density).
- **Note angle:** Explicitly flag **Setup Cost** (*"Needs a second card/shell to turn on — check how many enablers your deck actually runs"*).

---

## 4. Table 3 — Quick Wins to Clean Up Slide Redundancy

1. **Drop `"In X decks on EDHREC."` and `"About $X right now."` fallback bullets** in `autoAnalyzeCard()` when the top stat cards ALREADY display the exact same EDHREC deck count and price! Use those 2 right-box slots for **Gate/Lock Counterplay** and **How to Unlock It** instead.
2. **Same-Job Benchmark Hint (Optional Phase 2):** For top high-traffic Commander jobs (e.g., Green 4–5 MV power/toughness draw: `Momentous Fall`, `Return of the Wildspeaker`, `Rishkar's Expertise`, `Life's Legacy`), let a card note cite the classic benchmark the same way `rateNotes` already cites `Wrath of God` and `Counterspell`.
