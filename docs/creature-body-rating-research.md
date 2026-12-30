# Research Findings: Creature Body Rating & Card Notes Audit

> **Prepared for:** Claude (`docs/card-notes-handoff.md` on `claude/sharp-dirac-uv6u00`)
> **Data tested:** `tests/data/cards_all.json` (17,340 Commander-legal creatures with integer power/toughness and MV >= 1, plus live VM sweep of `origin/claude/sharp-dirac-uv6u00:Creator_Slides.html` on 75 Commander staples, 2026-12-30).
> **Scope:** Research only — zero code edited, zero third-party transcripts or articles committed.

---

## 1. How Players, Set Designers & Limited Reviewers Judge Stats for Mana ("Vanilla Test" & "Rate")

Across Wizards R&D, Limited theory, and Commander analysis, stat-for-mana evaluation rests on four named frameworks:

1. **The Vanilla Test & French Vanilla Baseline (Mark Rosewater, *Making Magic* / *Drive to Work*):**
   - Pretend the text box is blank and ask whether the raw power/toughness is acceptable for `N` mana. Classic benchmark: **2/2 for 2 mana** (`Grizzly Bears`), **3/3 for 3 mana** — scaling roughly with mana value, with 1-mana vanilla `1/1`s below playable rate.
   - **French Vanilla** (evergreen keywords only, e.g., `Serra Angel`) is priced as a direct stat tax off the vanilla baseline, governed by the **Mechanical Color Pie** (Wizards' *Mechanical Color Pie 2021*, [magic.wizards.com](https://magic.wizards.com/en/news/making-magic/mechanical-color-pie-2021)): Green gets the highest base stats, Blue the lowest power, and each color pays less for its primary keywords.
2. **Quadrant Theory (*Limited Resources*, Brian Wong & Marshall Sutcliffe / LSV):**
   - Evaluates cards across four board states: **Developing**, **Ahead**, **Parity**, and **Behind**. Raw stats mostly matter in Developing and Parity; in Commander, high toughness stalls while high power pressures life totals, and abilities that break Parity or catch up from Behind outweigh raw stats.
3. **Baneslayer vs. Mulldrifter (Patrick Chapin, *Next Level Magic*):**
   - Separates creatures whose value is their **body + combat keywords** (`Baneslayer Angel`, `Sheoldred, the Apocalypse`) from creatures whose value is an **immediate ETB / static engine** (`Mulldrifter`, `Blood Artist`, `Birds of Paradise`).
   - **Direct takeaway for a body rating:** Showing a red/low `"Body 0.27x, below"` badge on `Blood Artist` or `0.63x` on `Mulldrifter` misleads casual viewers into thinking a staple is weak unless the badge is **suppressed on pure utility/ETB/engine creatures** or clearly labeled as *combat body only*.
4. **FIRE Design Era Shift (Wizards R&D, 2019–present; Frank Karsten & 17Lands data):**
   - Starting around *War of the Spark* / *Throne of Eldraine* (2019), baseline creature stats rose sharply (see Section 4 below: `+0.43` to `+0.86` total stats per creature at MV 2–6). A classic 1993 vanilla `2/2` for 2 mana (`Grizzly Bears`) is no longer `"above"` modern rate — it is **below** the 2019+ average (`3.59` total stats at 2 mana, and even higher for pure combat bodies).

---

## 2. Is `Power + Toughness` the Right Measure, or Should Power and Toughness Be Rated Separately?

**`Power + Toughness` alone is misleading on skewed creatures.** Our controlled OLS on 17,340 Commander-legal creatures shows `P + T` hides massive offensive vs. defensive asymmetry:

| Card | P/T | MV | `P+T` Ratio | Power Ratio | Toughness Ratio | Why `P+T` Misleads |
|---|---|---:|---:|---:|---:|---|
| `Charix, the Raging Isle` | `0/17` | 4 | **2.82x** | **0.00x** | **4.90x** | Scores *higher* than `Yargle and Multani` (`2.34x`) despite 0 power |
| `Tree of Perdition` | `0/13` | 4 | **1.88x** | **0.00x** | **2.67x** | Scores *higher* than `Kalakscion` (`1.79x`) despite 0 power + Defender |
| `Kalakscion, Hunger Tyrant` | `7/2` | 3 | **1.79x** | **2.87x** | **0.77x** | Glass cannon: huge power, fragile toughness hidden by sum |
| `Yargle, Glutton of Urborg` | `9/3` | 5 | **1.64x** | **2.54x** | **0.80x** | Same: `2.54x` offense, `0.80x` defense |
| `Yargle and Multani` | `18/6` | 6 | **2.34x** | **3.55x** | **1.15x** | Extreme power, normal toughness |
| `Sheoldred, the Apocalypse` | `4/5` | 4 | **1.43x** | **1.38x** | **1.46x** | Truly balanced above-rate body |

**Recommendation:**
- Keep `P + T` only as the **overall size** check, **AND** check `power / expectedPower` and `toughness / expectedToughness` separately to classify the **shape** of the body:
  - Both `>= 1.20x` → **Big body** (e.g., `Sheoldred, the Apocalypse`)
  - Power `>= 1.50x` and Toughness `< 0.90x` → **Glass cannon** (e.g., `Kalakscion`, `Yargle`)
  - Toughness `>= 1.50x` and Power `< 0.70x` → **Wall / defensive body** (e.g., `Charix`, `Tree of Perdition`)
- This directly prevents `Charix (0/17)` from ever sharing the same badge as `Yargle and Multani (18/6)`.

---

## 3. Why Trample, Ward & Indestructible Came Out Backwards — And How to Derive Honest Ability Prices

### Why Naive OLS Flipped Their Signs (Selection Confounding)
Even after adding color dummies (`W/U/B/R/G/C`) to OLS on 17,340 creatures, `trample` (`+1.18`), `ward` (`+0.92`), `indestructible` (`+1.84`), `vigilance` (`+0.37`), and `reach` (`+0.45`) **still** came out positive. Checking the distribution in `cards_all.json` proves why — Wizards disproportionately prints these keywords on already-pushed fatties, Mythics, and post-2019 cards:

| Keyword | Count | Avg MV | % Green | % Rare/Mythic | % 2019+ |
|---|---:|---:|---:|---:|---:|
| `trample` | 898 | **4.99** | **56.2%** | **55.2%** | 66.7% |
| `ward` | 120 | **4.81** | 40.0% | **58.3%** | **100.0%** |
| `indestructible` | 84 | **5.25** | 28.6% | **90.5%** | 72.6% |
| `flying` | 2,945 | 4.31 | 6.6% | 44.7% | 60.3% |
| `deathtouch` | 325 | 3.48 | 32.6% | 41.8% | 84.3% |

### The Fix: Exact Matched-Pair French Vanilla vs. Vanilla Pricing
When we compare **pure 1-keyword French Vanilla creatures** (zero other rules text) against **pure Vanilla creatures** at the **exact same MV, exact same color identity, and exact same rarity** in `cards_all.json`, **every single positive keyword flips to its true negative stat tax — zero backwards signs**:

| Keyword | Matched Pairs (`n`) | `d(P+T)` | `dPower` | `dToughness` | Direction |
|---|---:|---:|---:|---:|---|
| `double strike` | 6 | **-2.41** | -1.69 | -0.72 | ✅ True tax |
| `hexproof` | 10 | **-1.65** | -0.60 | -1.06 | ✅ True tax |
| `first strike` | 16 | **-1.44** | -0.48 | -0.97 | ✅ True tax |
| `flying` | 79 | **-1.28** | -0.35 | -0.93 | ✅ True tax |
| `haste` | 22 | **-0.89** | -0.48 | -0.41 | ✅ True tax |
| `trample` | 33 | **-0.78** | -0.07 | -0.71 | ✅ Flipped from `+1.31`! |
| `deathtouch` | 21 | **-0.71** | -0.41 | -0.30 | ✅ True tax |
| `reach` | 29 | **-0.71** | -0.82 | +0.11 | ✅ Flipped from `+0.45`! |
| `lifelink` | 20 | **-0.65** | -0.35 | -0.30 | ✅ True tax |
| `vigilance` | 22 | **-0.57** | -0.56 | -0.01 | ✅ Flipped from `+0.37`! |
| `prowess` | 8 | **-0.29** | -0.38 | +0.09 | ✅ True tax |
| `flash` | 6 | **-0.13** | +0.21 | -0.34 | ✅ True tax |
| `menace` | 15 | **-0.05** | -0.32 | +0.27 | ✅ True tax |
| `defender` *(drawback)* | 16 | **+1.47** | -0.86 | +2.33 | ✅ True drawback bonus |

**Recommendation:** Derive keyword weights from **exact MV × Color × Rarity matched pairs** (pure French Vanilla vs. pure Vanilla), and for rare-only keywords with too few pure French Vanilla pairs (`ward`, `indestructible`), either leave them at `0` (as Claude suggested) or cap all positive keyword weights at `<= 0` via non-positive constrained regression.

---

## 4. Should the Baseline Be Only Recent Sets, and Only Creatures?

1. **Only creatures:** Yes — spells have no body, and non-creature vehicles/planeswalkers follow completely different stat rules.
2. **Beware `released_at` reprint contamination in `cards_all.json`:**
   - Verified directly in `cards_all.json`: `Birds of Paradise` (1993) has `released_at: "2026-06-26"` (`msc`), `Llanowar Elves` (1993) has `released_at: "2024-11-15"` (`fdn`), and `Serra Angel` (1993) has `released_at: "2026-04-24"` (`fdn`).
   - Because `cards_all.json` stores the *default printing's* `released_at` (not first-printing date), filtering by `released_at >= '2019'` pulls in hundreds of 1993–2010 reprints from *Foundations* and Commander precons.
3. **Even with reprint noise, the 2019+ stat creep is large and real:**
   - MV 1: `2.30 → 2.44` (`+0.14`)
   - MV 2: `3.16 → 3.59` (`+0.43`)
   - MV 3: `4.09 → 4.74` (`+0.65`)
   - MV 4: `5.37 → 6.13` (`+0.76`)
   - MV 5: `6.81 → 7.66` (`+0.85`)
   - MV 6: `8.55 → 9.41` (`+0.86`)
4. **Recommendation:** Compare against **all Commander-legal creatures** (since Commander is an Eternal format where 1993–2026 cards all share the same pool!) **OR**, if you want a modern-standard baseline, pull true `first_released_at` during `fetch_cards.py` (never use a single printing's `released_at` as era). Also drop `"printed 2019 or later"` as a predictor when computing a card's own expected stats — otherwise an old card gets graded on an easier curve than a 2025 card at the same table!

---

## 5. Can Card Text Beyond Keywords Be Valued in Any Checkable Way?

**Honest answer: No — not reliably enough for a single number.**
- In Claude's trial, adding text regexes only moved `R²` from `0.58` to `0.65`. Why? Because two 1-line ETB triggers (`"draw a card"` vs. `"gain 1 life"` vs. `"win the game if your library is empty"`) have completely different power levels despite matching the same syntactic bucket.
- **What IS checkable and useful:**
  - Broad structural tags for **suppressing** false "weak body" badges: if a creature is a **mana dork**, **draw engine**, **sacrifice/death trigger**, or **ETB value creature**, it is a *Mulldrifter* — do **not** grade its body as `"Below"`!
  - Leave complex text valuation to the **prose notes** (`cardNotes`), never a synthetic point score.

---

## 6. What Would a Viewer Understand Fastest: a Number, a Word Band, or Both?

**A plain word band first — with the ratio optional/secondary, and ONLY when the body is notable.**
- On a 16:9 YouTube slide watched on a phone, viewers immediately parse **`Above-rate body`**, **`Huge power · Fragile`**, or **`Wall / Defensive`** in `< 0.5s`.
- A raw decimal like **`Body 1.30x`** forces mental math (*"Wait, 1.30x of what? Is Grizzly Bears really 1.30x?"* — and notice in Claude's trial `Grizzly Bears` scored **1.30x**, which would badge a 1993 vanilla 2/2 as `"above"`!).
- **Recommended display rule:**
  - Show **no badge** for normal bodies (`0.85x–1.20x`) and **no "Below" badge** for utility/engine creatures (`Blood Artist`, `Mulldrifter`, `Birds of Paradise`).
  - When a body genuinely stands out, show a crisp word band + concrete anchor (e.g., **`Huge Power (7/2 for 3 mana)`** or **`Defensive Wall (0/17 for 4 mana)`**), optionally with the `1.79x` multiplier in smaller muted text only if the creator toggles advanced stats.

---

## 7. Real Card-Note Mistakes Found (Live Sweep of `origin/claude/sharp-dirac-uv6u00:Creator_Slides.html`)

Every mistake below was verified by executing `cardNotes`, `drawbackNotes`, and `pointNotes` directly against `tests/data/cards_all.json`:

| # | Card Name | Exact Slide Line Produced | Why It Is Wrong |
|---|---|---|---|
| 1 | **`Crop Rotation`** | **GOOD:** `"Ramp: a land straight onto the battlefield, on top of your normal land drop."` **CON:** `"You give up your own land for it, which sets your mana back."` | Both lines contradict reality: sacrificing 1 land to fetch 1 land is **net 0 lands** (it's a land tutor, not ramp, and doesn't set your mana back unless countered). |
| 2 | **`Necropotence`** | **CON:** `"It leans on your graveyard, so graveyard hate like Rest in Peace or Bojuka Bog weakens it."` | `Necropotence` has a replacement/trigger that exiles discarded cards from your graveyard — it does **not** rely on your graveyard. `Bojuka Bog` does nothing to it. |
| 3 | **`Rancor`** | **CON:** `"If the creature is removed, you lose the Aura too: two of your cards for one of theirs."` | `Rancor` returns to your hand whenever it goes from the battlefield to the graveyard. It specifically avoids the Aura 2-for-1 once resolved. |
| 4 | **`Lightning Greaves`** | **CON:** `"You pay the equip cost each time you move it, and only on your own turn at sorcery speed."` | `Lightning Greaves` has **Equip `{0}`** — moving it costs 0 mana. Only the sorcery-speed timing is a catch. |
| 5 | **`Embercleave`** | **CON:** `"9 total mana to cast and equip."` | `Embercleave` **auto-attaches on ETB** (and discounts itself by attackers). You never pay `{3}` to equip on cast. |
| 6 | **`Charix, the Raging Isle`** | **CON:** `"It can cost more than printed."` | `Charix`'s text is `"Spells your opponents cast that target Charix cost {2} more"` — that is a **protection tax on opponents**, not a self-tax on casting `Charix`. |
| 7 | **`Force of Will`** | **GOOD:** `"5 mana for a counter is expensive: Counterspell does the core job for 2."` **CON:** `"It costs you life, so keep an eye on your total."` | Calling `Force of Will` expensive in the **GOOD** box misses its free alternate cost (`flexible` guard missing on counterspell rate); and 1 life in 40-life Commander is trivial — the real downside is **exiling a blue card from hand (2-for-1)**. |
| 8 | **`Death's Shadow`** & **`Phyrexian Dreadnought`** | **GOOD:** `"13/13 for 1 mana: far more power than 1 mana usually buys..."` / `"12/12 for 1 mana: far more power than 1 mana usually buys..."` | Neither card gets **any** downside warning about dying immediately at 13+ life (`Death's Shadow`) or requiring 12 power sacrificed on ETB (`Phyrexian Dreadnought`). |
| 9 | **`Swords to Plowshares`** | **GOOD:** `"One mana for removal with no conditions is as cheap as it gets (Swords to Plowshares territory)."` | Self-referential comparison (`Swords to Plowshares` compared to `Swords to Plowshares`). Skip the parenthetical when `sc.name === 'Swords to Plowshares'` (and same for `Counterspell`, `Wrath of God`, `Lightning Strike`, `Divination`, `Harmonize`). |
| 10 | **`Ancient Tomb`** | **CON:** `"It damages you (2 at a time), so it costs you life."` **AND** `"It hurts you when you use it, so keep an eye on your life."` | Duplicate back-to-back downside bullets saying the exact same thing (`NOTE_DOWN` `'pain'` and `cardNotes` life-loss note failed to deduplicate). |
| 11 | **`Thassa's Oracle`** | **CON:** `"Everyone will see it coming, so be ready to protect it."` | `Thassa's Oracle` wins on its **ETB trigger** — nobody sees it sitting on board a turn early, and removing `Thassa's Oracle` in response doesn't even stop the trigger (only counterspells/Stifle do). |
