# Attack planner: how other bots decide, and what ours does now

2026-12-25. Owner: "do more ai bot design updates by researching how other bot[s] do theirs and how we could do better."
Code: `spellslinger/07n-attack-planner.js`. Test: `tests/suites/attackplanner.js`.

## What other bots do

| Bot | How it decides | What we took from it |
|---|---|---|
| **XMage "Mad" bot** (read from its source, MIT licence) | Tries chains of spells to a small depth (minimax with alpha-beta pruning, 5,000 positions at most) and scores the table: life, permanents, cards in hand. **Combat is not searched**: it checks for a kill, then sends creatures no blocker can kill, and a comment there says the combat search "does not work at the moment". Its table score reads one opponent only (marked as a to-do). | Score the whole table after an attack, but do it for combat, and for every opponent. |
| **XMage Monte Carlo bot** (same source) | Plays many quick random games from here. Shuffles the hidden cards first, so it can't peek. | Never look at a hidden hand. Random playouts are too slow for a browser. |
| **Research bot for Magic** (Cowling, Ward and Powley, 2012) | Monte Carlo search over several guesses at the hidden cards, with choices cut into small yes/no steps. | Improving a plan one creature at a time. |
| **Prismata** (Churchill and Buro, 2015, "Hierarchical Portfolio Search") | Keeps a portfolio of simple rules that each suggest a move, plays the suggestions out, and picks the best. Built on top of a game's existing rules. | The main design. |
| **Forge** (public posts only; its source was not read) | Rule based: separate attack and block controllers, helped by personality files (Default, Cautious, Reckless...). | We already had playstyles and characters. |
| **Hearthstone AI competition** | Tree searches (MCTS) were the most common entries; a simple one-step look with tuned weights came second one year. | A shallow look with good weights goes a long way. Ours is tuned in the lab. |

## What was wrong with ours

The old code picked one opponent by habit (threat, weakest, revenge), then asked of each creature on its own "is it safe to send at that player?". If that player had good blockers nobody
attacked, even with an open player next door. It never compared one whole attack with another.

## What it does now (3 and 4 player games, normal and hard bots)

1. **Suggestions.** The old choice, staying home, and for each opponent: everybody, only what is safe, only what can't be blocked. Plus one where each creature goes where it is safest.
2. **Play each one out.** The defender's blocks come from the bots' own blocking code. Then: who dies, what gets through, "deals combat damage to a player" abilities, lifelink, trample, commander damage, poison.
3. **Look at the swing back.** What the surviving opponents could hit it with while its attackers are tapped, against the blockers left at home.
4. **Improve the best plan** one creature at a time: home, or at another player. This is where split attacks come from.
5. **Switch only if clearly better** than the old choice (`apMargin`).

Kept as before: easy bots, peace and gang-up deals, quiet bots that are hiding, doomed bots, forced attackers, creatures a game plan keeps home, an attack backed by a trick in hand and a creature held back from open mana (table sense).
Asked "why did you attack me?", a bot that switched says so honestly (`whyOpen`, `whyLethal`).
It reads only what is on the table and how many cards are in a hand, rolls no dice and reads no clock, so seeded and online games stay in step.

## Knobs (`AI_TUNE`, or a seat's `P.tune`)

`attackSearch` 0 off, 1 pods, 2 duels too. `apMargin` how much better a new plan must be. `apDmg` + `apDmgLow` / life: worth of one damage. `apKill` worth of knocking a player out.
`apTrade` worth of killing a creature against losing one. `apBack` fear of the swing back. `apFocus` extra for the player it already wanted to hit.


## Results (2026-12-26)

Four-player lab pods with two planner seats against two old seats (seats swapped halfway, so an even match is 50%).

| Run | Games finished | Planner seats won | Damage dealt per seat | Creatures lost per seat |
|---|---|---|---|---|
| First version | 195 | 60.0% (±7) | 35.1 vs 23.5 | 4.69 vs 5.28 |
| Final version, seeds 92000+ | 157 of 160 | 56.7% (±8) | 32.5 vs 26.0 | 4.57 vs 5.30 |

- The margin on the final run still touches 50%, so read it as "very likely better", not as an exact size of gain.
- Planning cost about 230 ms of a 10,000 ms game. The 3 unfinished games were stopped on very large token boards (Scute Swarm and the like).
- Duels: 600 games showed no gain (51.8%, ±4), so duels keep the old code (300 two-player games match `main` exactly).
- Not measured: play against people.
