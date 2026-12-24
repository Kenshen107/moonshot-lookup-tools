# Commander precon build plan (audit of 2026-12-16)

Owner's ask: rerun the Commander precon audit, sort from quickest gains to most work, plan, then build on approval. Audit method: every MTGJSON "Commander Deck" and "MTGO Commander Deck" (208 decks), each card read by the game's own card reader (`rulesFor`) against `tests/data/cards_all.json` (dated 2026-12-09). A deck is **Ready** when every non-basic card reads as fully Automated. The audit script is `tests/precon_audit.js` run against the Commander list (`tests/precon_audit.py` with the type list changed to `Commander Deck`, `MTGO Commander Deck`).

## Where we stand
- **54 of 208 Commander precons are Ready.** That includes the 42 decks already built as presets (FDC to ECC, Star Trek).
- **154 are not.** None is within 3 cards: every remaining deck needs **8 or more** cards built (median about 20; 18 decks need 30 or more).
- 16 of the 154 are reprint or collector's-edition twins whose cards are built by another deck in the list (cost 0 once their twin is done).
- About **2,365 distinct cards** are not fully Automated across all 154 decks (483 of them cannot be cast at all). Cards repeat across decks, so the order below counts only the cards a deck needs that earlier decks did not already build ("New").

## Tiers (by new cards when built in this order)
| Tier | Rule | Decks |
|---|---|---|
| Free | twin of a deck above it | 16 |
| A | 12 new cards or fewer | 14 |
| B | 13 to 15 new | 44 |
| C | 16 to 20 new | 61 |
| D | 21 or more new | 19 |

## Biggest shared unlockers (build these wordings first, each frees cards in many decks)
Terastodon (8 decks), Fell the Mighty (9), Oreskos Explorer (8), Heirloom Blade (8), Vow of Duty (8), Soul Snare (8), Skullwinder (7), Tribute to the Wild (7), Orzhov Advokist (7), Scaretiller (7), Great Oak Guardian (6), Hex (6), Phyrexian Rebirth (6), Marshal's Anthem (6), Molten Slagheap (6), Cold-Eyed Selkie (6), Comet Storm (6), Bloodthirsty Blade (6). Two whole families unlock together: the **Vow** cycle (Duty, Malice, Flight, Wildness, Lightning: "can't attack you or planeswalkers you control") and the **Charm** cycle (Naya, Bant, Sultai, Temur, Riveteers, Brokers, Maestros, Obscura: "choose one"). Do these as a Round 0.

## Proposed phases (same method as the last rounds: one rules pack and one engine file per round, a suite per round, no approximations, targets and modes chosen as cast)
- **Round 0, shared wordings** (about 45 cards): the unlockers above. Ready-count gain: none by itself, but it removes 2 to 4 cards from about 60 decks.
- **Rounds 1 to 3, Tier A and free twins** (30 decks, about 200 new cards): C18 Exquisite Invention, C21 Lorehold Legacies, SCD Token Triumph, C21 Witherbloom Witchcraft, SCD Draconic Destruction, M3C Eldrazi Incursion (+ Collector's), CMR Arm for Battle, BRC Mishra's Burnished Banner and Urza's Iron Alliance, C15 Call the Spirits, SCD Chaos Incarnate, C19 Primal Genesis, ONC Rebellion Rising, C14 Built From Scratch (+ CM2). Ready count 54 to about 84.
- **Rounds 4 to 9, Tier B** (44 decks, about 640 new cards): 5 to 8 decks per round, grouped by set so shared cards land together.
- **Rounds 10 to 17, Tier C** (61 decks, about 1,000 new cards).
- **Rounds 18 to 20, Tier D** (19 decks, the hardest: Warhammer 40K Tyranid Swarm, Doctor Who Blast from the Past, Jumpstart-size lists, 30+ cards each).
- After each round: `node tests/precon_audit.js --write` style audit, `CARD_COVERAGE`, coverage and rules-snapshot baselines, a verified-deck preset (`VERIFIED_DECKS` + `DG_OFFICIAL`) and a 12-pod lab check, like the earlier Commander rounds.

## Honest scale
About 2,365 cards is roughly the size of everything built in the last month across all the precon rounds. At the recent pace (one set's decks, 4 to 5 precons and 100 to 130 cards, per round) the full list is about 20 rounds. If we stop after Tier A and B, that is about 88 decks for about 840 cards, roughly 9 rounds, and a Ready count of about 142 of 208.

## Notes and risks
- The offline card file stops at 2026-12-09, so a few newest cards (7 listed as missing: split or transform faces whose names use `//` twice) need a Scryfall refresh first.
- 483 distinct cards cannot be cast at all (planeswalkers with unusual abilities, X spells, unusual costs); several need engine systems rather than a wording (see the "known gaps" lists in the earlier rounds).
- Secret Lair decks (SLD) and Warhammer / Doctor Who decks hold cards with unusual rules text; they are placed by cost, not by interest.

## Full order
Columns: n = order, New = cards this deck adds that earlier decks did not, Tot = cards in the deck that are not yet Automated, Cant = how many of those cannot be cast.

| n | Deck | Set | Year | New | Tot | Cant |
|---|---|---|---|---|---|---|
| 1 | Exquisite Invention | C18 | 2018 | 8 | 8 | 1 |
| 2 | Lorehold Legacies | C21 | 2021 | 7 | 8 | 0 |
| 3 | Token Triumph | SCD | 2022 | 8 | 8 | 2 |
| 4 | Witherbloom Witchcraft | C21 | 2021 | 9 | 9 | 3 |
| 5 | Draconic Destruction | SCD | 2022 | 10 | 11 | 2 |
| 6 | Eldrazi Incursion | M3C | 2024 | 11 | 11 | 3 |
| 7 | Eldrazi Incursion Collector's Edition | M3C | 2024 | 0 | 11 | 3 |
| 8 | Arm for Battle | CMR | 2020 | 12 | 12 | 4 |
| 9 | Mishra's Burnished Banner | BRC | 2022 | 12 | 13 | 1 |
| 10 | Urza's Iron Alliance | BRC | 2022 | 12 | 14 | 2 |
| 11 | Call the Spirits | C15 | 2015 | 12 | 14 | 1 |
| 12 | Chaos Incarnate | SCD | 2022 | 12 | 14 | 7 |
| 13 | Primal Genesis | C19 | 2019 | 11 | 14 | 6 |
| 14 | Rebellion Rising | ONC | 2023 | 12 | 13 | 3 |
| 15 | Built From Scratch | C14 | 2014 | 13 | 14 | 5 |
| 16 | Built From Scratch | CM2 | 2018 | 0 | 14 | 5 |
| 17 | Reap the Tides | CMR | 2020 | 13 | 14 | 3 |
| 18 | Tinker Time | MOC | 2023 | 13 | 17 | 3 |
| 19 | Growing Threat | MOC | 2023 | 12 | 16 | 3 |
| 20 | Graveyard Overdrive | M3C | 2024 | 14 | 14 | 3 |
| 21 | Graveyard Overdrive Collector's Edition | M3C | 2024 | 0 | 14 | 3 |
| 22 | Open Hostility | C16 | 2016 | 14 | 16 | 4 |
| 23 | Plunder the Graves | C15 | 2015 | 14 | 17 | 3 |
| 24 | Plunder the Graves | CMA | 2017 | 0 | 17 | 3 |
| 25 | Call for Backup | MOC | 2023 | 14 | 18 | 1 |
| 26 | Divine Convocation | MOC | 2023 | 14 | 18 | 5 |
| 27 | Counterpunch | CMD | 2011 | 14 | 18 | 5 |
| 28 | Veloci-Ramp-Tor | LCC | 2023 | 15 | 15 | 0 |
| 29 | Quick Draw | OTC | 2024 | 15 | 15 | 5 |
| 30 | 20 Ways to Win | SLD | 2024 | 15 | 15 | 3 |
| 31 | Land's Wrath | ZNC | 2020 | 14 | 20 | 3 |
| 32 | Food and Fellowship | LTC | 2023 | 15 | 16 | 1 |
| 33 | Quantum Quandrix | C21 | 2021 | 15 | 16 | 2 |
| 34 | Angels: They're Just Like Us but Cooler and with Wings | SLD | 2023 | 15 | 16 | 2 |
| 35 | Hatsune Miku | SLD | 2026 | 14 | 17 | 4 |
| 36 | Nature's Vengeance | C18 | 2018 | 15 | 17 | 4 |
| 37 | Entropic Uprising | C16 | 2016 | 15 | 18 | 10 |
| 38 | Invent Superiority | C16 | 2016 | 13 | 20 | 9 |
| 39 | Breed Lethality | C16 | 2016 | 14 | 22 | 8 |
| 40 | Breed Lethality | CM2 | 2018 | 0 | 22 | 8 |
| 41 | Buckle Up | NEC | 2022 | 15 | 17 | 5 |
| 42 | Enduring Enchantments | CMM | 2023 | 15 | 18 | 1 |
| 43 | Swell the Host | C15 | 2015 | 15 | 21 | 2 |
| 44 | Phantom Premonition | KHC | 2021 | 15 | 18 | 3 |
| 45 | Enchantress Rubinia | TD0 | 2009 | 15 | 16 | 3 |
| 46 | Deathdancer Xira | TD0 | 2009 | 15 | 16 | 4 |
| 47 | Sworn To Darkness | C14 | 2014 | 15 | 17 | 6 |
| 48 | Grave Danger | SCD | 2022 | 15 | 17 | 4 |
| 49 | Vampiric Bloodlust | C17 | 2017 | 14 | 20 | 5 |
| 50 | Wade into Battle | C15 | 2015 | 15 | 20 | 4 |
| 51 | Wade into Battle | CM2 | 2018 | 0 | 20 | 4 |
| 52 | Forged In Stone | C14 | 2014 | 15 | 21 | 6 |
| 53 | Legends' Legacy | DMC | 2022 | 16 | 17 | 4 |
| 54 | Creative Energy | M3C | 2024 | 16 | 17 | 2 |
| 55 | Creative Energy Collector's Edition | M3C | 2024 | 0 | 17 | 2 |
| 56 | Fae Dominion | WOC | 2023 | 16 | 18 | 6 |
| 57 | Prismari Performance | C21 | 2021 | 16 | 20 | 10 |
| 58 | Mind Seize | C13 | 2013 | 16 | 19 | 3 |
| 59 | Cabaretti Cacophony | NCC | 2022 | 16 | 20 | 8 |
| 60 | Guided By Nature | C14 | 2014 | 15 | 21 | 4 |
| 61 | Guided by Nature | CMA | 2017 | 0 | 21 | 4 |
| 62 | Silverquill Statement | C21 | 2021 | 15 | 26 | 6 |
| 63 | Elven Council | LTC | 2023 | 16 | 18 | 6 |
| 64 | Stalwart Unity | C16 | 2016 | 14 | 22 | 6 |
| 65 | Seize Control | C15 | 2015 | 15 | 22 | 15 |
| 66 | Mirror Mastery | CMD | 2011 | 15 | 23 | 8 |
| 67 | Devour for Power | CM2 | 2018 | 13 | 25 | 6 |
| 68 | Devour for Power | CMD | 2011 | 0 | 25 | 6 |
| 69 | Heavenly Inferno | CMA | 2017 | 15 | 25 | 7 |
| 70 | Heavenly Inferno | CMD | 2011 | 0 | 25 | 7 |
| 71 | Draconic Domination | C17 | 2017 | 15 | 19 | 1 |
| 72 | Draconic Rage | AFC | 2021 | 15 | 20 | 3 |
| 73 | Deep Clue Sea | MKC | 2024 | 16 | 20 | 4 |
| 74 | Cavalry Charge | MOC | 2023 | 16 | 21 | 2 |
| 75 | Riders of Rohan | LTC | 2023 | 16 | 21 | 4 |
| 76 | Blame Game | MKC | 2024 | 15 | 26 | 8 |
| 77 | Desert Bloom | OTC | 2024 | 16 | 22 | 6 |
| 78 | Blood Rites | LCC | 2023 | 16 | 22 | 2 |
| 79 | Vampiric Bloodline | VOC | 2021 | 16 | 27 | 6 |
| 80 | Corrupting Influence | ONC | 2023 | 17 | 19 | 7 |
| 81 | Everyone's Invited! | SLD | 2025 | 17 | 19 | 3 |
| 82 | Raining Cats and Dogs | SLD | 2024 | 16 | 22 | 2 |
| 83 | Feline Ferocity | C17 | 2017 | 13 | 26 | 4 |
| 84 | Tricky Terrain | M3C | 2024 | 17 | 20 | 5 |
| 85 | Tricky Terrain Collector's Edition | M3C | 2024 | 0 | 20 | 5 |
| 86 | Eldrazi Unbound | CMM | 2023 | 17 | 21 | 5 |
| 87 | First Flight | SCD | 2022 | 17 | 21 | 1 |
| 88 | Riveteers Rampage | NCC | 2022 | 17 | 21 | 2 |
| 89 | Most Wanted | OTC | 2024 | 16 | 23 | 8 |
| 90 | Painbow | DMC | 2022 | 17 | 22 | 9 |
| 91 | Evasive Maneuvers | C13 | 2013 | 17 | 23 | 4 |
| 92 | Evasive Maneuvers | CMA | 2017 | 0 | 23 | 4 |
| 93 | Nature of the Beast | C13 | 2013 | 14 | 24 | 4 |
| 94 | Eternal Bargain | C13 | 2013 | 16 | 24 | 6 |
| 95 | Ruthless Regiment | C20 | 2020 | 16 | 26 | 4 |
| 96 | Adaptive Enchantment | C18 | 2018 | 17 | 24 | 6 |
| 97 | Draconic Dissent | CLB | 2022 | 17 | 24 | 6 |
| 98 | Peer Through Time | C14 | 2014 | 17 | 22 | 5 |
| 99 | Aura of Courage | AFC | 2021 | 17 | 22 | 7 |
| 100 | Obscura Operation | NCC | 2022 | 17 | 24 | 7 |
| 101 | Subjective Reality | C18 | 2018 | 16 | 24 | 9 |
| 102 | Odds and Ends | SLD | 2026 | 16 | 22 | 5 |
| 103 | Political Puppets | CMD | 2011 | 17 | 33 | 13 |
| 104 | The Hosts of Mordor | LTC | 2023 | 18 | 18 | 5 |
| 105 | Goblin Storm | SLD | 2026 | 17 | 21 | 7 |
| 106 | Sneak Attack | ZNC | 2020 | 17 | 25 | 5 |
| 107 | Mind Flayarrrs | CLB | 2022 | 17 | 26 | 7 |
| 108 | Turtle Power! | TMC | 2026 | 18 | 18 | 7 |
| 109 | Explorers of the Deep | LCC | 2023 | 18 | 20 | 1 |
| 110 | Deadly Disguise | MKC | 2024 | 18 | 21 | 3 |
| 111 | Faceless Menace | C19 | 2019 | 17 | 30 | 7 |
| 112 | Grand Larceny | OTC | 2024 | 17 | 31 | 7 |
| 113 | Merciless Rage | C19 | 2019 | 17 | 32 | 9 |
| 114 | Undead Unleashed | MIC | 2021 | 18 | 24 | 5 |
| 115 | Mystic Intellect | C19 | 2019 | 18 | 25 | 11 |
| 116 | Exit from Exile | CLB | 2022 | 18 | 22 | 4 |
| 117 | Arcane Wizardry | C17 | 2017 | 17 | 27 | 6 |
| 118 | Power Hungry | C13 | 2013 | 18 | 26 | 6 |
| 119 | Coven Counters | MIC | 2021 | 18 | 28 | 5 |
| 120 | Planar Portal | AFC | 2021 | 18 | 31 | 11 |
| 121 | Dungeons of Death | AFC | 2021 | 18 | 23 | 6 |
| 122 | Virtue and Valor | WOC | 2023 | 19 | 21 | 2 |
| 123 | Symbiotic Swarm | C20 | 2020 | 19 | 24 | 6 |
| 124 | Ahoy Mateys | LCC | 2023 | 19 | 24 | 1 |
| 125 | Upgrades Unleashed | NEC | 2022 | 19 | 24 | 4 |
| 126 | Maestros Massacre | NCC | 2022 | 19 | 25 | 12 |
| 127 | Bedecked Brokers | NCC | 2022 | 19 | 25 | 6 |
| 128 | Arcane Maelstrom | C20 | 2020 | 19 | 32 | 11 |
| 129 | Heads I Win, Tails You Lose | SLD | 2022 | 20 | 23 | 3 |
| 130 | Party Time | CLB | 2022 | 20 | 26 | 4 |
| 131 | Spirit Squadron | VOC | 2021 | 19 | 28 | 5 |
| 132 | Forces of the Imperium | 40K | 2022 | 21 | 22 | 4 |
| 133 | Forces of the Imperium Collector's Edition | 40K | 2022 | 0 | 22 | 4 |
| 134 | Elven Empire | KHC | 2021 | 21 | 25 | 7 |
| 135 | Revenant Recon | MKC | 2024 | 22 | 28 | 4 |
| 136 | Timeless Wisdom | C20 | 2020 | 21 | 29 | 1 |
| 137 | Sliver Swarm | CMM | 2023 | 23 | 28 | 3 |
| 138 | Planeswalker Party | CMM | 2023 | 23 | 29 | 7 |
| 139 | Enhanced Evolution | C20 | 2020 | 22 | 32 | 4 |
| 140 | From Cute to Brute | SLD | 2023 | 24 | 26 | 0 |
| 141 | Tyranid Swarm | 40K | 2022 | 25 | 29 | 1 |
| 142 | Tyranid Swarm Collector's Edition | 40K | 2022 | 0 | 29 | 1 |
| 143 | Necron Dynasties | 40K | 2022 | 27 | 30 | 2 |
| 144 | Necron Dynasties Collector's Edition | 40K | 2022 | 0 | 30 | 2 |
| 145 | Hail, Caesar | PIP | 2024 | 27 | 31 | 2 |
| 146 | Mutant Menace | PIP | 2024 | 28 | 28 | 1 |
| 147 | Science! | PIP | 2024 | 29 | 30 | 3 |
| 148 | The Ruinous Powers | 40K | 2022 | 29 | 32 | 6 |
| 149 | The Ruinous Powers Collector's Edition | 40K | 2022 | 0 | 32 | 6 |
| 150 | Scrappy Survivors | PIP | 2024 | 32 | 34 | 5 |
| 151 | Blast from the Past | WHO | 2023 | 37 | 38 | 5 |
| 152 | Paradox Power | WHO | 2023 | 39 | 43 | 9 |
| 153 | Masters of Evil | WHO | 2023 | 40 | 43 | 7 |
| 154 | Timey-Wimey | WHO | 2023 | 40 | 45 | 10 |

## Progress

- 2026-12-16: Rounds 0, 1 and 2 built (102 cards): 54 to 62 of 208 decks fully Automated.
- 2026-12-17: **Round 3** built (59 cards: Eldrazi Incursion, Mishra's Burnished Banner, Chaos Incarnate, Built From Scratch (and its CM2 twin), Counterpunch): **69 of 208** fully Automated, 17,883 Automated paper cards. Re-run the audit (`node tests/.out/cmdr_audit_run.js`) before picking the next round.

## Next five sets (audit of 2026-12-23, after the OTC decks)

80 of 208 Commander precons are fully Automated. Skipping Secret Lair drops (they need whole systems) and Collector's Edition twins, newest first, the next five sets are:

| Set | Decks (cards not Automated) | Unique cards to build |
|---|---|---|
| MKC (Murders at Karlov Manor, 2024) | Blame Game 21, Deadly Disguise 20, Deep Clue Sea 18, Revenant Recon 27 | 83 |
| PIP (Fallout, 2024) | Hail, Caesar 29, Mutant Menace 28, Science! 30, Scrappy Survivors 34 | 121 |
| LCC (Lost Caverns of Ixalan, 2023) | Ahoy Mateys 21, Blood Rites 20, Explorers of the Deep 18, Veloci-Ramp-Tor 15 | 74 |
| MOC (March of the Machine, 2023) | Call for Backup 15, Cavalry Charge 20, Divine Convocation 17, Growing Threat 14, Tinker Time 13 | 71 |
| LTC (Lord of the Rings, 2023) | Elven Council 18, Food and Fellowship 14, Riders of Rohan 18, The Hosts of Mordor 17 | 67 |

Total about 416 cards, so one set per round. Rad counters (`addRad`, `P.rad`) and Junk tokens (`ART_TOKENS.junk`) already exist for the Fallout decks.

**Done 2026-12-23 and 24:** Murders at Karlov Manor, Fallout, Lost Caverns of Ixalan, March of the Machine and Lord of the Rings and Wilds of Eldraine (all twenty-three decks). Run the audit again to pick the next set (Commander Masters, Phyrexia: Corrupting Influence and the Dominaria United decks are next).
