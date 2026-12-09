# Live play (prototype, started 2026-12-09)

Two people on two devices play one game. Owner's decision (2026-12-09): "Go ahead with the Cloudflare prototype" and use the spellslinger-club GitHub
organization for the server (repo `spellslinger-club/spellslinger-data`, branch `cloud-prototype`). The game stays in this repo (one copy of the engine).
This is the one backend the project has; it carries no game rules and no accounts.

## How it works
- **Room server** (`spellslinger-data`, `src/index.js`, a Cloudflare Worker + one Durable Object per room): join codes, up to 4 seats, per-player deck info,
  one numbered order for everyone's decisions, a stored log. 23 tests (`npm test` there).
- **The game runs in both browsers.** Both start from the same seed (`GAME_RNG` in `spellslinger/01-core.js`: every random choice the rules make goes through
  `grand()` / `rand()` / `shuffle()`; pictures and effects keep `Math.random`) and the same two decks, so the rules play out identically.
  `tests/suites/livedet.js` proves two pages given one seed play the same 38-turn game.
- **Decisions travel** (`spellslinger/16b-live.js`):
  - *Actions* (play a land, cast, attack, end turn...): `LIVE_ACTS`. Sent when the player clicks (only real clicks count: `liveIsUserEvent`; scripts use
    `liveDo(name, ...args)`), and run on the other browser by `liveDrive` once its game is waiting on that seat.
  - *Prompts* (target, yes/no, number, mode, scry, pick a card, opening hand): `LIVE_PROMPTS`. Both browsers reach the same prompt; the deciding seat shows it
    and sends the answer, the other waits for it. They are numbered in the order they come up.
  - It reuses pass-and-play (`G.hotseat`, `G.view` follows whoever decides); the table is always drawn from this browser's own seat.
- **Lobby:** Play tab -> "Play online (test)" -> Host / Join with a code, each picks a deck, the host starts. The room server address is typed in once
  (`store` key `liveServer`) or set as `LIVE_SERVER_DEFAULT` after the first deploy.

## Test
`node tests/suites/live.js` starts the room server locally (`wrangler dev`, found at `../spellslinger-data` or `LIVE_SERVER_REPO`), opens two browsers, plays a
whole game (lands, creatures, attacks, blocks) and checks every turn starts in the same state on both. 7/7 on 2026-12-09 (13 turns, 62 + 61 actions).

## Not built yet (known gaps)
- **Deployed (2026-12-09):** `https://spellslinger-rooms.herroovi.workers.dev` (Cloudflare Workers Paid plan, owner's account; `wrangler deploy` from `spellslinger-data`, branch `cloud-prototype`). Checked live from a browser at the GitHub Pages origin: health, two seats, start, decisions in one order, foreign and non-browser requests refused. The game's default is `LIVE_SERVER_DEFAULT` in `16b-live.js`. To redeploy: from `spellslinger-data`, `npx wrangler deploy` (a session with the Cloudflare network secret and `CLOUDFLARE_ACCOUNT_ID` can do it with a placeholder `CLOUDFLARE_API_TOKEN`).
- **Manual mana tapping (built 2026-12-10):** each seat chooses Auto-pay or Tap lands myself; the choice is an ordered decision (`{k:'m'}`, `liveManaMode(P)` in `16b-live.js`, read by `manual()` in `06-engine.js`), so both browsers open the same payment step. The payer's taps (`tapForMana`, `autoPayRest`, `cancelPay`) travel as actions and are repeated on the other browser inside that seat's pay step. Everyone starts on Auto-pay. The first real game (2026-12-09) showed the need: one player switched Auto-pay off and the other browser asked its own player to tap lands for the card it was replaying.
- **Concede** (2026-12-10): the ⋯ menu on your own bar (desktop) and the phone game menu; it asks first, then an out-of-band `{k:'c'}` decision ends the game on both browsers at once (any turn).
- **Prompts not carried yet:** `pickPlayers`, `askName`, `chooseCrew`, `choosePodTargets`, `chooseSac*`/`chooseDiscard` (those use `pickCard`, so they work), the hand-size discard panel
  (`pickDiscardMany`), vote prompts, "choose any number of targets" (`frMultiChoose`), attack-target dialogs. A card that asks one of these in a live game
  will leave the other browser waiting. Add each to `LIVE_PROMPTS` with an `enc` / `dec` and a test.
- **Hidden hands:** both browsers hold both decks and hands (needed to run the game), so a determined player could read them from the page. Fine among friends.
- Spectators and chat. (Rejoining, the disconnect timer and the computer taking a seat are built: see the last section.)
- **3-4 player pods** (priority round the table, deals, per-attacker targets).
- Only two-player games; both decks must be in each player's own deck list (the deck itself is sent, so the other player doesn't need it).
- The 2-player lab baseline was not re-run after the `grand()` change in the session that made it (`tests/data/cards_all.json` was missing there); it should be unchanged
  because `grand()` calls `Math.random` when no seed is installed.


## Tables of three or four, computer seats and the games hub (2026-12-10)
- **Seats:** 2 to 4 people, each on their own device, and up to 2 computer seats to fill the table (host's choice in the lobby; "Fill empty seats with computer players"). A table of three or four plays Commander (every person needs a Commander deck). `liveBegin` builds `friend = { accounts, live: true, decks, bots }` and `newGame` (06-engine.js) makes the people's seats first, then the computer seats.
- **Computer seats cost nothing on the wire:** the host builds their decks once (`liveBuildBots`: random themed Commander decks, a different playstyle each, at most one quiet style) and sends them in the setup; every browser then plays them with the same seeded randomness, so they decide identically. Tested: 2+1, 3+1, 4+0 and 2+2 tables (`tests/suites/livepod.js`, `HUMANS=3 BOTS=1 node tests/suites/livepod.js`) with every turn starting in the same state on every browser, and a player conceding out of a pod while the others play on.
- **Pod prompts carried:** the attack-target dialog (`choosePodTargets`). Not carried yet: deals and talk (they are off in games on one device and live play is built on that), the Ask / Deals buttons, vote prompts, `pickPlayers`.
- **Games hub:** the room server keeps finished games in a Durable Object (`Hub`, SQLite). Live games are saved by the room when a player's browser reports the end (`{t:'over', result}`): decks, seed, build, every decision, names replaced by seat numbers. Games against the computer are sent by the browser (`spellslinger/16c-hub.js`, `hubUpload`) always (owner, 2026-12-10: "uploaded period"; no switch, a notice in 📋 Game records; names scrubbed to Player N). Reading needs the `HUB_KEY` secret (set it in the Cloudflare dashboard: Workers > spellslinger-rooms > Settings > Variables and Secrets); without it reads answer 503. `GET /api/games?source=live&limit=100` (list, summary rows), `GET /api/games/stats`, `GET /api/games/<id>` (the whole record), `DELETE /api/games/<id>`, all with `Authorization: Bearer <HUB_KEY>`. Live records can be replayed offline from seed + decks + decisions.
- **Visible entries:** a "Play online" tile on Home, a banner at the top of the Play tab and an entry in the ⚙️ Menu.

## Rejoining, the computer taking a seat and the room rules (2026-12-10)

Owner's plan (agreed with the session building the owner dashboard and the replay test): rejoin and bot takeover first, as a reusable "fast replay of a stored decision list", then the replay viewer.

**Room rules** (server, `src/index.js`; short versions for tests come from `--var ROOM_TTL_MS / IDLE_END_MS / PAUSED_TTL_MS / TAKEOVER_MS / LOG_CHUNK`):
- A room nobody has started, or a finished one, is deleted after 24 hours.
- A game in progress with **everybody gone is paused**: it keeps its stored decisions; each player comes back with their token. **After 30 days paused** it is saved to the hub as abandoned (`result.abandoned`) and deleted.
- A game where players are **connected but nobody has acted for 24 hours** is ended (`over`, reason "abandoned: nobody moved for a day") and saved to the hub.
- A seat **away for 5 minutes while another player is connected** is handed to the computer: the server writes `{ k:'t', seat }` into the ordered decisions (`from: -1`), once, and stops taking that seat's decisions (the person gets an error). A seat can't be handed back (the returning person watches).
- 20,000 decisions are kept per game (`MAX_LOG`).
- `hello` carries the first 400 stored decisions and the rest follow as `logmore` chunks (`last: true` on the final one). `GET /api/rooms/<CODE>?token=<token>` says which seat is yours (`mine`), whether the computer has it (`taken`) and how many decisions are stored.

**Client** (`16b-live.js`, `16f-replay.js`):
- The seat token is kept on the device (`store` key `liveTok:<code>`, plus the list `liveGames`), not just in the tab. The Play online window lists "Your games" with Resume / Watch / Rejoin (`liveFillResume`).
- **A dropped connection** is retried by itself (`liveReconnect`, up to 40 tries): the page still has the game, so only the decisions missed are fed (decisions carry their `seq`; ones already seen are skipped).
- **A closed page or another device:** `hello` for a game in progress starts `liveResumeGo`: collect the whole stored list, then `liveReplayGame` rebuilds the game and carries on live.
- **`liveReplayGame(rec, { upTo, maxMs, keepFast })`** is the reusable function (resume against the computer, bug reports and the replay viewer should call it). `rec` = `{ cfg: { seed, bots, ... }, infos: [{ seat, info: { deck } }], decisions: [{ seq, from, d }] }`; a hub record works through `liveRecInfos(rec)`. It builds the game from the seed and decks, feeds every decision in (this seat's own too: `liveFeed(m, true)`), and runs until the list is used up and the game stands waiting. **Fast** means `window.__LIVE_FAST`: `sleep()` and `toast()` return at once, `renderGame` is skipped (draw once at the end), and the loop yields with a `MessageChannel` (no 4 ms timer clamp). A prompt of this seat that has a stored answer is answered from the list (`liveFromLog`); the first one without an answer is asked for real, so live play carries on without a gap. It stops with an error (instead of hanging) when the game and the list disagree: "stuck on decision N", and warns when stored answers were never asked for. `LIVE.replaying` / `LIVE.fast` are on while it runs; `keepFast` leaves them on for a viewer that wants to step on.
- **The computer taking a seat** (`liveStep` item `{k:'t'}`, `liveTakeApply`, `liveKick`): the takeover waits in the queue like an action and is carried out the first time the game stands waiting for a person after everything before it (`liveHumanWait`: nothing moved for two ticks and a person is expected). The seat becomes `isAI`; if it was being asked something right then, open questions get plain stand-in answers (`def` in `LIVE_PROMPTS`: no / cancel / first choice / keep), a block step blocks nothing, a payment is cancelled, a response passes, and on its own turn the turn ends; from then on the engine uses its normal computer play for that seat (`beginTurn` -> `aiTurn`). The stored list gets the same `t` entry, so a rebuilt game switches at the same point.
- A banner says who is away (and, to the person whose seat was taken, that the computer plays it now). Decisions that arrive while the page is loading or catching up are held (`LIVE.buffered`) and fed in order afterwards (before, they could be dropped at the start of a game).
- Tests: `node tests/suites/liverejoin.js` (two browsers on a local room server: Bo's page is closed at turn 4 and comes back with the token, the rebuilt game matches Ana's turn by turn, the game goes on, Bo leaves for good, the computer takes his seat after the wait and Ana's game does not stall, Bo returns again and sees the computer in his seat with every turn matching) and the server's `npm test` (47 checks: chunks, paused games, takeover once, idle end, 30-day deletion, abandoned games in the hub).
- **Not done:** handing a seat back to its person, spectators, a computer that answers the open question with real judgement (it uses stand-in answers once), rejoin with a different build of the game than the one that started it (it stops with the "disagree" message), a rejoin test with a 3-4 player pod and computer seats (the same code path; `livepod` covers the pod play itself).

## The replay viewer (2026-12-10)

`spellslinger/16g-viewer.js`, opened from 🎞️ Replay a game (⚙️ Menu, and the Play online window). It rebuilds a stored online game with `liveReplayGame` and shows it on the real table with a control bar at the top (`#replayBar`: start, back, play / pause, forward, end, a slider, "View as" a seat, close). A **step** is the state just before each action with that action's questions and answers going in together (`viewMarks`); going forward feeds the next decisions into the running replay (`liveReplayRun`), going back rebuilds from the start up to that step. Read only: `LIVE.viewer` makes clicks on the table do nothing and send nothing (`liveWrapAct`, `setManaMode`, concede), treats every seat's questions as answered from the list, and wraps `endFriendGame` so a replay never pays coins, wins or losses (the names in a hub game are "Player N", but a device's own game would otherwise pay out again).
- **Where a game comes from:** the last three online games on this device (`store` key `liveRecent`, saved when a live game ends, with Watch and Save file); a file (`tests/hub_fetch.js` writes one game per line; one `.json` record also works); or the hub (`viewHubFetch`: the hub key is typed into the page and kept in that tab's sessionStorage only; the room server now allows the `Authorization` header from the allowed pages, so a browser can read the hub with the key).
- **Only games between people can be replayed:** they are stored with every decision. Games against the computer are stored as a play log without the decisions (the computer's moves come from the seeded engine, which only the live games share). A pod with computer seats replays too (the computer seats are in `cfg.bots`).
- A concede takes effect the moment it arrives when played (it jumps ahead of moves still waiting on a slow browser) but in line with the earlier moves in a replay, so the very last details of a conceded game (a card or two) can differ from what a browser showed; the turns and the result are the same.
- A replay needs the same version of the game that played it; when the game and the stored decisions disagree it stops with "stuck on decision N" (`viewFail`).
- Tests: `node tests/suites/replayviewer.js` (two browsers play an online game and one concedes; a third page lists and opens it from the hub with the key, steps to the end and gets the same finished game and turn-by-turn states, nothing is paid out, back and forward again end in the same state, Play / Pause, clicks send nothing, viewing from the other seat, opening a hub game file, closing leaves the table).
- **Not done:** share-a-game links (a link would need a public replay token on the server), a replay of a game against the computer, a "jump to turn N" box, seeing both hands at once.
