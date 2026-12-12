# Spellslinger Duels online play: the server-authoritative redesign (plan for Antigravity)

Written 2026-12-12 for the owner, to hand to Antigravity. Read `CLAUDE.md` (the Spellslinger and "Live play" sections) and `docs/spellslinger-live-play.md` first. This plan replaces the "lockstep from one seed" design with a server that owns the game and shows each player only what that player may see.

## 1. The problem, and the goal

**Today** (`spellslinger/16b-live.js`, room server in the `spellslinger-club/spellslinger-data` repo): every browser runs the *whole* game from one shared seed, and only the players' decisions travel. So every browser holds both hands, both libraries (in order) and every face-down card. The interface hides them, but a player can read them from the page's memory (developer tools), and a whole class of bugs comes from it (the 2026-12-12 hand leak, desyncs, `liveDigest`, "panels shown to the wrong player").

**Goal (the owner's rule, 2026-12-12): in an online game a player must never be able to see an opponent's hidden information, "period".** That means a browser must never *receive* it, not merely not draw it.

Hidden information to protect: each player's **hand**, each player's **library** (contents and order), **face-down exile** (foretell, Asmodeus, Shared Fate, "exiled face down"), **face-down permanents** (morph, disguise, manifest: identity hidden from opponents), cards **revealed to one player only**, the **top card of a library after a scry or look** (known to the looker only), **deck lists** (opponents see the commander and card count only, never the list), and secret choices that are pending (a hidden vote, a chosen name before it is revealed).

Everything else is public: battlefield, graveyards, exile (face up), the stack, the command zone, life, counters, hand and library *sizes*, the turn structure and the log (with redaction, see 6).

## 2. The design in one paragraph

A Durable Object (the room) runs the **real engine headless** and is the only place the full game state exists. Each browser holds a **redacted replica** of the game state: the same `G` object shape the UI already reads, with the other players' hidden cards replaced by opaque placeholders that carry only a `uid`. A browser sends **intents** ("play this land", "answer prompt 12 with option 3", the same functions as today's `LIVE_ACTS`); the server checks them, runs them in the engine, and sends back a **per-seat snapshot or delta** plus the **prompt** (if the engine now needs an answer from that seat). The existing UI code runs unchanged against the replica. Computer seats run on the server once, so they never diverge. Nothing the server does depends on every browser running the same code in the same order, so the desync problems disappear.

Why this and not "placeholders in a lockstep game" (the cheaper idea): the engine reads `.hand` about 1,100 times and `.library` about 1,200 times in 109 files, and `drawCards` is called from 385 places. Keeping a lockstep game honest needs a question-and-answer step at every one of those reads. A server-authoritative game needs none of them: the full state lives in one place, and redaction happens in one function (`snapshotFor(seat)`) at the edge.

## 3. Facts about the codebase that make this feasible

- The engine is mostly DOM-free: `06-engine.js` is 465 KB with 15 `document`/`$()` references; `15-rules-conditions.js`, `02-card-reader.js`, `07-ai.js` have none. All Spellslinger scripts together are about 5.5 MB uncompressed (about 1 MB gzipped), which fits a Cloudflare Worker. The test lab already runs the engine with the display off (`tests/lib/lab-page.js`, `LAB`), in about 0.5 s a game.
- Every question the engine asks a person goes through a small set of prompt functions (`pickCard`, `askYes`, `askNumber`, `pickMode(s)`, `pickWord`, `pickPlayers`, `chooseTarget`, `chooseAttackTargets`, `pickDiscardMany`, `askName`, ...) and `LIVE_PROMPTS` in `16b-live.js` already has an `enc`/`dec` pair for each (a prompt answer as an index). That table is the prompt bridge you need. **Any prompt function missing from it is a bug.**
- Stored builds exist: `tools/build_bundle.js` in the server repo builds the game scripts into a bundle per build id (`liveCodeHash`), served at `/b/<id>/bundle.json`. The server can load the same bundle it serves, so server and client always run the same rules.
- The room server already has: lobby, seat tokens, rejoin, takeover by the computer after 5 minutes away, the games hub (saved finished games), chat, voice, the replay viewer, a heartbeat. Keep all of that; only the game-state part changes.
- Card data: the engine needs the slim card objects (`slimCard`) for both decks. The Cloudflare worker `spellslinger-cloud` already has a shared Scryfall cache at `/c/sf/...`; the room server can fetch decks through it, or hold `tests/data`-style slim cards in R2.

## 4. Architecture

```
 Browser A (seat 0)                    Room Durable Object                    Browser B (seat 1)
 redacted replica G  <--snapshot A--   headless engine, full G   --snapshot B-->  redacted replica G
 UI (08-table.js ...)  --intent-->     validates intent, runs it  <--intent--     UI
 prompt UI           <--prompt A--     prompt bridge (seat s)      --prompt B-->  prompt UI
```

### 4.1 Headless engine host (server)

- `spellslinger-data/src/engine-host.js`: loads the bundle into the Durable Object with a **small DOM shim** (`document`, `window`, `localStorage` stubs; `renderGame`, `toast`, `showModal`, `closeSheet`, sounds and animations as no-ops). The engine's 25 `showModal` sites and the 15 DOM references in `06-engine.js` are the only places to shim or move out; do that by making them go through a few UI hooks (`UI.render()`, `UI.toast()`...) that are no-ops on the server.
- A **prompt bridge** replaces the page pop-ups: when the engine calls a prompt function for a person, the host sends `{prompt:{id, kind, spec}}` to that seat and awaits `{answer:{id, idx...}}`. `spec` is the data the UI needs (title, option list as public card views plus uids, min/max). Use the existing `enc`/`dec` pairs for the answer. A prompt for a seat that has left is answered by the takeover logic already in the server.
- **Determinism is no longer needed for sync**, but keep the seeded `grand()` generator and the decision log: they give replays, bug reports and the lab. The server is the single source of truth, the decision log is for audit and the replay viewer.
- **Computer seats** run on the server inside the same engine, once. Their hands and libraries are hidden from every human exactly like a human's.
- **Limits:** Durable Objects have a CPU budget per event; a normal decision takes milliseconds, a big AI turn up to a few seconds. Keep the lab's step limit (`tests/lib/lab-page.js`) in the host so a runaway board can't hang a room, and raise the CPU limit in `wrangler.toml` (paid plan allows up to minutes). **If workerd's limits turn out to be a problem, the fallback is the same host code in a Node process (Cloudflare Containers or any small VM) behind the same WebSocket protocol; keep the host free of Cloudflare-only APIs except a thin storage adapter.**

### 4.2 Redaction: `snapshotFor(seat)`

One function, one file (`spellslinger/16n-snapshot.js`, loaded by both the host and the client). Given the full `G` and a seat it returns a plain JSON object with:

- every public zone in full (battlefield, graveyards, exile face up, stack, command zone), with each permanent's counters, damage, attachments, tapped state, temporary effects (everything the UI reads today);
- for the **viewer**: their own hand and library contents, their own face-down cards, anything revealed to them;
- for **everyone else's** hidden zones: arrays of `{uid, hidden: true}` placeholders only. Library: `count` only (no uids needed). Face-down permanents: placeholder card (a generic "face-down 2/2") with no identity;
- players: life, poison, energy, counters, `handCount`, `libraryCount`, mana pool, flags the UI reads;
- `knownTo`: cards that were revealed to a specific seat stay visible to that seat (a tutored card shown to one player, a Telepathy-style reveal, a scried top card for the scryer).

Rules: **no field may carry hidden identity by side channel**: not card ids, names, image URLs, `uid`s that encode the order (use opaque random uids per game, not a counter that reveals library order), the order of the placeholders, text in log lines, `_r`-style caches, or the deck list. Write the redaction as an **allow-list** (copy known-public fields) rather than a deny-list (delete secret fields), so new fields are hidden by default.

Send a full snapshot on join/rejoin and after each settled step; add **deltas** later (per-zone diffs keyed by uid) if the size matters (a 4-player mid-game snapshot is expected to be 100 to 300 KB; compress with the WebSocket extension or `CompressionStream`).

### 4.3 The client replica (`spellslinger/16m-auth-client.js`)

- A new live mode (call it `LIVE.mode = 'auth'`, protocol 6) in which the browser **does not run game logic**: `applySnapshot(G, snap)` rebuilds `G.players[*].{hand,library,bf,gy,exile,command}` with **stable object identity per uid** (reuse the existing object when the uid is unchanged, so the UI's references, hover state and animations keep working) and card objects built with `makeObj` from public card data. Hidden placeholders use a shared `BACK_CARD` (`name: 'Card'`, no image, kind `other`) so `Rx(o)` and every renderer still work.
- All engine mutators called by UI code (`humanCast`, `humanPlayLand`, `castSpell`, `endMyTurn`, `declareAttackers`, ...) are routed through the existing `liveWrapAct` mechanism, but in `auth` mode they **only send the intent** and return; they never touch `G`. The server's answer arrives as a snapshot. (This is the same wrapper layer as today; the difference is that nothing runs locally.)
- The UI is unchanged: `renderGame`, the hand dock, the board overview, the card sheet, the log panel, prompts, the stack, the phase rail. Prompts: the prompt UI is built from `spec`, the answer goes back by index.
- **Everything in the replica is read-only.** In development, freeze it (`Object.freeze` deep, or a Proxy that throws on write outside `applySnapshot`) so any UI code that still mutates `G` is found by the tests.
- Guard rails: `LIVE.seat` is the only viewing seat (no more `G.view`/`LIVE.actor` juggling in `auth` mode: delete `seatNow()`'s live branches there). The hotseat "play a friend on this device" mode and games against the computer in a single browser (no server) **stay as they are** (same engine, local), because there is no hidden information to protect there.

### 4.4 Intents and validation

The client sends `{k:'intent', fn, args, seat}` where `fn` is in a **whitelist** (today's `LIVE_ACTS`) and `args` are uids/indices, never objects. The host:

1. checks the seat token and that the seat may act now (`decider()`, priority, stops) using the engine's own `canCastNow`/`canActivate`/`canPlayLand`/`canAttackWith` checks;
2. looks the uids up in the *full* state (a seat may only name its own hidden cards: reject an intent that names a uid the seat can't see);
3. runs the same function the UI would have run, then settles the stack and any computer decisions;
4. sends each seat its snapshot and any prompt.

Rate-limit, size-limit and reject malformed messages. Never trust a client for anything except "what this seat chose".

## 5. What happens to the existing live-play features

| Feature (today) | In the new design |
|---|---|
| Lockstep from a seed, `liveDigest` sync check, `desync` reload | Removed for online play (keep the digest only in tests). The seed stays for the lab and replays. |
| Decision log, replay viewer (`16g-viewer.js`, `16f-replay.js`) | The host keeps the decision log and also periodic full snapshots. The viewer replays **headless on the host** (or from snapshots) and shows a redacted view per seat, or full view for a finished game in the owner's own hub. Old stored games (protocol 1 to 5) keep using the old replay code. |
| Rejoin / reload (`liveAutoResume`) | Fetch the current snapshot for the seat; no replay of decisions. Faster and exact. |
| Takeover by the computer after 5 minutes | Same rule, server side (it already writes `{k:'t', seat}`). |
| Take-back (`16l-live-extras.js`) | The host keeps a snapshot stack (one before each seat action); a yes restores it for everyone. Simpler than replaying filtered decisions. |
| Stops, deals between two people, chat, voice, hub saving | Same messages; chat/deals/stops become host state. Hub records get both the decision log and the final full state. |
| Computer seats (up to 2) | Run on the host. No more "everybody computes them the same". |
| Prompts shown to the wrong player | Impossible by construction: a prompt is only ever sent to its seat. |
| `LIVE_PROMPTS` table | Becomes the prompt bridge; **a prompt kind without an entry must fail loudly on the server** (throw in tests) instead of stalling. |

## 6. Logs and other text channels

The game log is the easiest place to leak. Today the engine writes one log line for everybody, using `you(P)` to decide wording. In the new design:

- Add `logFor(P, ownerText, publicText)` (and make plain `log(text)` public by default). Lines that name a hidden card ("X puts Land into their hand", a tutor's result, "you draw Y", a scry result, the discard choice before it is public) must call the two-text form. Audit with a script: grep `log(` for lines containing `card.name`/`pick.card.name`/`top.card.name` where the card is moving into or out of a hand or library.
- The host stores each log entry as `{id, public, forSeat: {seatIndex: text}}` and the snapshot carries the version for the viewing seat only.
- Same rule for: toasts, the action banner (`08-table.js` `showActBanner`), animation hooks (`ascFxHook` reads card names on `draw`/`cast` events), speech bubbles from bots, chat "card text" helpers, the game record exporter, bug-report text, and **any `title=`/tooltip text**. A draw event for another seat must carry no card.
- Reveal effects (Telepathy, "reveal your hand", "look at target player's hand", Duress, Thoughtseize, Cranial Extraction, tutors with "reveal", Eclipsed Flamekin): the engine marks the cards as `revealedTo = [seats]` (or `'all'`) for the duration the rules give; `snapshotFor` includes them for those seats. Add a small API: `reveal(cards, toSeats, until)`.

## 7. Code changes by area (where to start reading)

1. **Make the engine host-safe.** Move DOM calls behind `UI.*` hooks (`06-engine.js` 15 sites, `showModal` 25 sites across `04`/`06`/`15*`), prompts through one `ASK(kind, P, spec)` entry that is local (browser) or remote (host). Acceptance: `node tests/headless.js` (new) runs the 300-game lab baseline (`tests/baseline_lab2p.json`) under plain Node with the DOM shim and gets **identical results**.
2. **`16n-snapshot.js`**: `snapshotFor`, `applySnapshot`, `BACK_CARD`, uid scheme, allow-list tables, `reveal()`. Unit tests with fixture games (see 9).
3. **Server host** (`spellslinger-data/src/engine-host.js`, plus changes in `room.js`): load bundle, apply deck lists, start game, run intents, prompt bridge, per-seat sends, persistence (storage adapter: snapshot every N intents plus the decision log), alarms for takeover and idle timeouts (no decision timers, ever: the owner's rule).
4. **Client** `16m-auth-client.js`: connect, apply snapshots, send intents, show prompts, keep the old `liveWrap*` layer only as the intent sender; remove `LIVE.actor`/`liveAs` from the `auth` path.
5. **Protocol 6** in `cfg.pv`; the lobby shows a version mismatch like today (`liveCodeHash`). Old rooms keep working on the old code until they end.
6. **Log redaction** (6) and **reveal API**.
7. **Docs** (`docs/spellslinger-live-play.md`), `CLAUDE.md` section, `tests/README.md`.

## 8. Phases (each ends with tests passing and a merge to the dev branch; the owner merges to `main`)

- **Phase 0, headless proof (about 1 to 2 days).** Node harness running the engine with the DOM shim; parity with `baseline_lab2p.json`; list every `showModal`/DOM call reached. Decide host runtime (workerd or Node container) from a CPU-time measurement of a 4-player pod with a heavy deck (use `tests/decks/*.txt`).
- **Phase 1, snapshots and redaction (about 3 to 4 days).** `snapshotFor`/`applySnapshot`, the allow-list, the leak scanner (9). Round-trip test: for 200 lab games, `applySnapshot(snapshotFor(s))` renders the same board as the full game for seat s, and contains no hidden identity.
- **Phase 2, two humans (about 1 week).** Host + client `auth` mode for 2 players, prompt bridge, mulligans, the full turn including combat and the stack, stops, rejoin. Replace `tests/suites/live*.js` with `auth` equivalents and port the ones that matter (`live`, `livepod`, `liverejoin`, `livetakeback`, `livedeals`, `livechat`).
- **Phase 3, pods, computer seats, spectators (about 1 week).** 3 to 4 players, computer seats on the host, takeover, take-back from snapshots, replay viewer for protocol 6, hub records, voice.
- **Phase 4, polish and removal (a few days).** Log/toast/banner redaction audit completed, reveal effects tested, remove the lockstep-only code from the online path, update docs, an in-game notice "your opponent's cards are never sent to your browser".

Total: roughly 3 to 4 weeks of focused work. Stop after Phase 2 if needed: it already delivers the goal for two-player games.

## 9. Tests that prove the goal (write these first)

- **Leak scanner (`tests/suites/authleak.js`).** Start a live game with two real browser contexts and the host. Give every card in both decks a unique, recognisable name (use a fixture deck of made-up names such as "Zz Secret Card 017"). Then, after **every** message and every few hundred ms, in each page: (a) `JSON.stringify` of the whole `G`, of all `LIVE` state, of `window` keys that hold game data, of `localStorage`/IndexedDB and of the DOM (`document.documentElement.outerHTML`); (b) every WebSocket frame received. Assert that no name or card id from the *other* seat's hidden zones appears, except for cards that have been made public by that point (compute the public set from the host's own log). Run the scenario through: mulligans, draws, a cast, a discard, a tutor, a scry, a mill, a foretell, a morph, a reveal effect, a concede, a rejoin and a reload.
- **Mutation attempts.** Send intents naming the opponent's hidden uids, out-of-turn actions, wrong prompt ids, oversized or malformed messages: all rejected, nothing leaks in the error text.
- **Parity.** Lab games played through the host with scripted intents end the same as `tests/lab.js` for the same seeds.
- **UI.** Existing screen suites (`layout`, `podui`, `openboard`, `uiicons`, ...) run against a replica game (a fixture snapshot) and still pass.
- **Frozen replica.** In test mode the replica throws on any write outside `applySnapshot`; the whole `auth` suite must pass with the freeze on.
- Run the full `python3 tests/run_all.py` and `--cards`; nothing that passed may start failing.

## 10. Rules from the repo you must keep following

- No approximations when building cards; no new tabs or features without the owner's OK; do not remove or rework existing features without asking (this plan is the owner's request to rework online play; everything else stays).
- Plain scripts, no modules, no build step for the game; the server repo may keep its own bundle script. Keep the load order in `Spellslinger_Duels.html` (`loadGame([...])`), and add new scripts there.
- Never call `Math.random` for a game rule (use `grand()`); the replay check (`tests/replay_check.js`) must stay green.
- No decision timers in live play. A seat away 5 minutes is played by the computer (existing rule).
- Secrets (`HUB_KEY`, `OWNER_KEY`, Cloudflare tokens, RD key) never go in files, commits or chat.
- `backup/pre-redesign` is the rollback point of the earlier redesign: never push to or delete it.
- Keep `CLAUDE.md` current: add a section for this redesign when it ships, with the protocol number, the files, and the test names.

## 11. Risks and how to cut them

- **The engine reads hidden zones everywhere.** In the server design that is fine (it has the full state). The risk moves to *redaction completeness*: use an allow-list, and the leak scanner with unique card names.
- **UI code that writes to `G`.** The frozen replica finds it. Fix by sending an intent instead.
- **Prompt coverage.** Make an unknown prompt kind a hard error on the server; add a test that calls every prompt function once.
- **Snapshot size and speed.** Measure in Phase 1; add deltas only if a 4-player mid-game message is over about 300 KB or a step feels slow.
- **Durable Object CPU or memory limits.** Measured in Phase 0; the Node-container fallback keeps the same protocol.
- **Rules and card behaviour must not change.** The host runs the same scripts the lab tests; the 300-game baseline and the card suites are the guard.
- **Old saved games.** Keep the old replay code for protocols 1 to 5; mark new games `pv: 6`.

## 12. Definition of done

Two people play a full game online, each in a browser whose memory, network traffic and page source contain **nothing** about the other's hand, library or face-down cards beyond what the rules have made public; a reload or a lost connection rejoins instantly from a snapshot; the computer seats, deals, chat, voice, take-back and the hub all still work; the leak scanner, the parity test, the full suite and the lab pass; the owner has played it and agrees.
