# Card Downsides Taxonomy & Implementation Spec (for Claude)

> **Grounded in:** 163 MTG Commander creator & gameplay transcripts (**1,030,720 spoken words** across Wave 1, Wave 2, and Wave 3) cross-checked against **every existing `C(priority, text)` rule** in `origin/claude/sharp-dirac-uv6u00:Creator_Slides.html`.
> **Golden Rule (matching `Creator_Slides.html`):** *Every downside line must follow strictly from the card's printed text/types and Magic's rules, with explicit false-positive exclusions so a rule only fires when it is genuinely true of every matched card.*

---

## 1. Corpus Signal Summary (163 Transcripts / 1,030,720 Words)

| Downside Theme | Docs Mentioning | Top Spoken Signals |
|---|---:|---|
| **Self-Cost / Restriction** | **86 / 163** (53%) | `discard a card` (75), `sacrifice a` (62), `defender` (40), `lose life` (24), `can't block` (24), `additional cost` (23) |
| **Mana / Pip / Tapped Friction** | **76 / 163** (47%) | `six mana` (100), `seven mana` (45), `enters tapped` (12), `overcosted` (7), `tapped land` (6) |
| **2-for-1 & Blowout Risk** | **75 / 163** (46%) | `in response` (96), `aura` (41), `countered` (38), `two for one` (12), `blowout` (7) |
| **Symmetrical / Helps Opponents** | **54 / 163** (33%) | `each player` (98), `group hug` (10), `symmetrical` (4) |
| **Targeting Restrictions** | **53 / 163** (33%) | `narrow` (32), `nonland` (31), `situational` (16), `attacking creature` (11) |
| **Hate-Piece / Multi-Type Fragility** | **43 / 163** (26%) | `farewell` (27), `graveyard hate` (24), `enchantment removal` (11), `dies to` (9), `artifact removal` (8) |
| **Sorcery-Speed / Telegraphed** | **21 / 163** (13%) | `sorcery speed` (15), `at sorcery` (10), `telegraphed` (5) |
| **Bad From Behind / Empty-Board Floor** | **19 / 163** (12%) | `win more` (26), `dead card` (5), `when you're behind` (4), `empty board` (3) |
| **Too Slow / Wait a Full Turn Cycle** | **17 / 163** (10%) | `too slow` (16), `next upkeep` (5), `summoning sick` (2) |

---

## 2. Already Built in `Creator_Slides.html` (Do NOT Duplicate)

Verified on `origin/claude/sharp-dirac-uv6u00`:
- Sorcery-speed pump/removal/wipes/overruns
- Combat-damage-to-player triggers stopped by blockers/fogs
- Scaling draw (`greatest power` / `number of creatures`) weak on empty board
- Tax draw (`unless pays {1}`) weaker late; impulse draw (`until end of turn`) use-or-lose
- Narrow removal / `destroy` misses indestructible / `until ~ leaves` returns card
- Symmetric wipes / counterspell restrictions / holding mana open / temporary bounce
- Mana dork summoning sickness / mana-rock enters tapped / rituals 1-use / extra land drops need lands in hand
- Attack triggers need haste & safe opponent / tap abilities need haste / `defender` / 1-toughness at 3+ MV / vanilla bodies / `p >= 6` no evasion
- Clones depend on board / team buffs need other creatures / `you lose the game` / `you win the game` / edicts weak vs tokens

---

## 3. 16 Missing, Card-DB-Verifiable Downside Rules (`C(priority, text)`)

### Family A — Card-Advantage & Blowout Traps

#### 1. Aura 2-for-1 Blowout Risk (`P = 8`)
- **Match:** `type_line` includes `Aura` AND `oracle_text` matches `/enchant (?:creature|permanent|artifact|commander)/i` AND is a buff/positive aura (does NOT match `/can't attack|can't block|loses all abilities|you control enchanted/i` and does NOT say `enchant creature an opponent controls`).
- **Exclusions (critical!):** Skip if `keywords` has `Bestow` or `Umbra armor` / `Totem armor`, OR `oracle_text` matches `/when ~ is put into a graveyard from the battlefield, return/i` (e.g., `Rancor`, `Gryff's Boon`), OR `Flash` + `hexproof`/`indestructible`.
- **Line:** `"Aura risk: if they remove the creature in response or afterward, you lose both cards (a 2-for-1)."`
- **Examples:** `Ethereal Armor`, `All That Glitters`, `Eldrazi Conscription`, `Colossification`.

#### 2. Additional Cost Paid Even If Countered (`P = 8`)
- **Match:** `oracle_text` matches `/as an additional cost to cast (?:this spell|~), (?:sacrifice|discard|exile|pay \d+ life)/i`.
- **Exclusions:** Skip if `oracle_text` says `this spell can't be countered` OR `or pay {` (optional alternative cost).
- **Line:** `"You pay the additional cost on cast — if the spell gets countered, you still lose what you sacrificed or discarded."`
- **Examples:** `Deadly Dispute`, `Village Rites`, `Big Score`, `Demand Answers`, `Fling`, `Natural Order`, `Diabolic Intent`.

#### 3. Equipment Tempo Tax & Empty-Board Floor (`P = 6`)
- **Match:** `type_line` includes `Equipment` AND `oracle_text` has `/equip\b/i`.
- **Exclusions (critical!):** Skip if `keywords` has `Living weapon`, `For Mirrodin!`, `Job select`, or `Reconfigure`, OR `oracle_text` matches `/when ~ enters[^.]*attach/i` (auto-attaches on ETB like `Embercleave`, `Mithril Coat`).
- **Line:** `"You pay twice — once to cast it and again to equip at sorcery speed — and it sits idle without a creature on board."`
- **Examples:** `Sword of Feast and Famine`, `Swiftfoot Boots`, `Lightning Greaves` *(note: if Equip `{0}`, adjust to `"Sits idle without a creature on board, and equipping only works at sorcery speed."`)*.

#### 4. Fight & Bite Spell Blowout / Fizzle Risk (`P = 7`)
- **Match (Fight):** `oracle_text` matches `/target creature you control fights/i`.
  - **Line:** `"Needs a creature big enough to win the fight — if they remove or shrink yours in response, it fizzles or you lose both."`
  - **Examples:** `Prey Upon`, `Bushwhack`, `Ulvenwald Tracker`.
- **Match (Bite):** `oracle_text` matches `/target creature you control deals damage equal to its power/i` (and NOT `fights`).
  - **Line:** `"Needs a creature on board with enough power; if they remove your creature in response, the spell fizzles."`
  - **Examples:** `Ram Through`, `Bite Down`, `Rabid Bite`.

---

### Family B — Timing & Turn-Cycle Traps

#### 5. Upkeep-Only Permanent ("Wait a Full Turn Cycle") (`P = 7`)
- **Match:** Non-instant, non-sorcery permanent (`perm && !f.land`) whose `oracle_text` matches `/at the beginning of your upkeep/i`.
- **Exclusions (critical!):** Skip if `oracle_text` ALSO has `/when ~ enters|as ~ enters|flash/i` (does something immediately!) OR is a pure downside upkeep (handled by Rule 15).
- **Line:** `"Does nothing the turn it lands — it has to survive a full turn cycle around the table before its first upkeep trigger."`
- **Examples:** `Phyrexian Arena`, `Bitterblossom`, `Black Market Connections`, `Monastery Siege` (no, that's draw step — `Assembled Alphas`, `Outpost Siege`? No, `Twilight Prophet`, `As Foretold`).

#### 6. Sorcery-Speed Activated Ability (`P = 6`)
- **Match:** Permanent whose `oracle_text` matches `/activate only as a sorcery/i`.
- **Exclusions:** Skip Planeswalkers (loyalty abilities are always sorcery-speed) and Equipment (already covered by Rule 3).
- **Line:** `"Sorcery-speed activation: you can't hold it up as a surprise during combat or on opponents' turns."`
- **Examples:** `Birthing Pod`, `Sundial of the Infinite` (says `during your turn`), `Time Sieve`? No, `Agatha's Soul Cauldron`? No, `Vannifar`, `Oswald Fiddlebender`, `Bolas's Citadel`-like sorcery activations.

#### 7. Can't Block / Forced to Attack (`P = 6`)
- **Match A (`can't block`):** `f.creature` AND `oracle_text` matches `/~ can't block\b/i` (and NOT `defender`).
  - **Line:** `"Can't block, so it leaves you open to crackbacks on defense."`
- **Match B (`attacks each combat if able`):** `f.creature` AND `oracle_text` matches `/attacks each (?:combat|turn) if able/i`.
  - **Line:** `"Forced to attack every combat, even into bigger blockers."`
- **Examples:** `Gravecrawler`, `Bloodghast`, `Juggernaut`, `Thundering Raiju`? No, `Zurgo Helmsmasher`.

---

### Family C — Mana, Color-Pip & Land-Tempo Friction

#### 8. Heavy Color-Pip Requirement (`P = 6`)
- **Match:** `mana_cost` has **3+ identical colored pips** (`{W}{W}{W}`, `{U}{U}{U}`, `{B}{B}{B}`, `{R}{R}{R}`, `{G}{G}{G}`) OR **4+ total colored pips** with `cmc <= 5` (excluding hybrid mana `{W/U}`).
- **Exclusions:** Skip if the deck is mono-color (when deck context is available!).
- **Line:** `"Heavy color-pip cost — tough to cast on curve in multi-color decks without strong mana fixing."`
- **Examples:** `Necropotence` (`{B}{B}{B}`), `Cryptic Command` (`{1}{U}{U}{U}`), `Archmage's Charm`, `Niv-Mizzet, Parun`, `Phyrexian Obliterator`.

#### 9. Unconditional Tapped Land (`P = 5`)
- **Match:** `f.land` AND `oracle_text` matches `/~ enters tapped\./i` AND does NOT match `/unless|you may pay|as ~ enters/i`.
- **Exclusions:** Skip MDFCs (having a spell on the front is the whole tradeoff — better noted as *"Enters tapped as a land, which is the tradeoff for the spell side."*).
- **Line:** `"Always enters tapped, putting you a mana behind the turn you play it."`
- **Examples:** Guildgates, Scrylands (`Temple of...`), Triomes, Bounce lands, Thriving lands.

#### 10. High-MV Card With No Discount or Early Mode (`P = 5`)
- **Match:** `!f.land && N >= 7 && !f.x` AND `oracle_text` does NOT match `/costs? \{[^}]+\} less|without paying|convoke|affinity|delve|emerge|evoke|cycling|channel|warp|plot|foretell|adventure|prototype|blitz|dash|ninjutsu|suspend/i` AND NOT an MDFC / split / aftermath card.
- **Line:** `"Costs ${N} mana with no built-in discount or early mode — can sit stuck in your opening hand until late game."`
- **Examples:** `Avacyn, Angel of Hope`, `Craterhoof Behemoth`, `Expropriate`, `Omniscience`, `Rise of the Dark Realms`.

---

### Family D — Symmetrical & Opponent-Upside Risks

#### 11. Symmetrical Global Effect ("Needs Parity Break") (`P = 7`)
- **Match:** Non-wipe permanent whose `oracle_text` matches `/\b(?:each player|whenever a player)\b/i` AND grants a positive resource (`draws?`, `adds?`, `may play`, `may put`, `untaps?`, `gains?`, `casts?`).
- **Exclusions (critical!):** Skip if `each opponent` (not symmetrical!), skip board wipes (`destroy all` / `exile all`), skip symmetric *pain/discard/sacrifice* stax (that's hate, not group-hug upside).
- **Line:** `"Symmetrical: opponents benefit too — and usually untap with it before you do — so you need a way to break parity."`
- **Examples:** `Howling Mine`, `Dictate of Kruphix`, `Mana Flare`, `Heartbeat of Spring`, `Horn of Greed`, `Aluren`, `Rites of Flourishing`.

#### 12. Feeds Opponents' Graveyards (`P = 6`)
- **Match:** `oracle_text` matches `/(?:each player|target opponent|each opponent)[^.]*(?:mills?|discards? their hand)/i` AND does NOT exile those cards (`exile`).
- **Exclusions:** Skip cards that simultaneously exile graveyards (`Timetwister`, `Wheel of Sun and Moon`, `Dauthi Voidwalker`).
- **Line:** `"Fills opponents' graveyards — risky against reanimator, flashback, or recursion decks."`
- **Examples:** `Windfall`, `Wheel of Fortune`, `Mesmeric Orb`, `Altar of the Brood`, `Maddening Cacophony`.

---

### Family E — Fragility, Self-Cost & Empty-Board Floor

#### 13. Graveyard-Dependent Engine / Payoff (`P = 6`)
- **Match:** `oracle_text` matches `/(?:from your graveyard|cards? in your graveyard|creature cards? in your graveyard)/i` OR `keywords` includes `Escape`, `Delve`, `Threshold`, `Delirium`, `Dredge`, `Undergrowth`.
- **Exclusions:** Skip self-contained 1-shot `Flashback` spells (Flashback is pure upside on a spell that already worked from hand!).
- **Line:** `"Relies on your graveyard — shuts down if an opponent drops Bojuka Bog, Rest in Peace, or Farewell."`
- **Examples:** `Meren of Clan Nel Toth`, `Muldrotha`, `Living Death`, `Underworld Breach`, `Reanimate`, `Karador`.

#### 14. Multi-Type Permanent Vulnerability (`P = 5`)
- **Match:** `f.creature` AND (`type_line` includes `Artifact` OR `Enchantment`), AND does NOT have `indestructible` or `hexproof`.
- **Line:** `"Carries two permanent types, so it gets hit by both creature removal and ${/artifact/i.test(typeLine) ? 'artifact' : 'enchantment'} hate."`
- **Examples:** `Solemn Simulacrum`, `Esper Sentinel`, `Walking Ballista`, `Nyxbloom Ancient`, `Sythis` (not enchant creature, e.g. `Eidolon of Blossoms`, `Courser of Kruphix`).

#### 15. Cumulative Upkeep / Echo / Vanishing / Recurring Life Drain (`P = 7`)
- **Match A (`Cumulative upkeep`):** `oracle_text` matches `/cumulative upkeep/i` → `"Cumulative upkeep grows every turn, so it gets expensive to keep around."`
- **Match B (`Echo`):** `keywords` has `Echo` → `"Echo makes you pay its cost a second time on your next upkeep or sacrifice it."`
- **Match C (Heavy Life Loss):** `oracle_text` matches `/you lose (?:[3-9]|\d{2,}|half your|x) life|pay (?:[4-9]|\d{2,}|half your) life/i` → `"Costs a real chunk of your own life total — risky when opponents are pressuring you."`
- **Examples:** `Mystic Remora`, `Glacial Chasm`, `Bolas's Citadel`, `Ad Nauseam`, `Toxic Deluge`, `K'rrik`.

#### 16. Token / Counter Doubler Empty-Board Floor (`P = 7`)
- **Match:** `perm && N >= 4` AND `oracle_text` matches `/if one or more (?:tokens|\+1\/\+1 counters) would be (?:created|put)[^.]*twice that many|three times that many/i` AND does NOT itself create tokens or counters on ETB (`when ~ enters`).
- **Line:** `"Does nothing by itself on an empty board — you need a second card to start getting value, making it a rough topdeck after a board wipe."`
- **Examples:** `Doubling Season`, `Anointed Procession`, `Parallel Lives`, `Mondrak`, `Ojer Taq`, `Branching Evolution` (3 MV, optional).

---

## 4. Suggested Sweep Verification Protocol (for Claude)

Before finalizing, sweep all 16 rules against the local card database (same workflow as Wave 1):
1. Check match counts per rule (flag any rule matching `> 15%` of all cards as too broad).
2. Spot-check 10 random matches per rule to confirm **zero false positives** on edge cases (`Bestow`, `Living weapon`, `For Mirrodin!`, `Flashback`, `Rancor`, `MDFCs`, `each opponent` vs `each player`).
3. Respect existing `con.slice(0, 3)` cap so slides stay crisp and scannable (higher `P` wins when a card has multiple downsides — e.g., `Necropotence` shows Heavy Color Pips + Heavy Life Loss rather than 5 walls of text).
