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
- **Rejoining** a game in progress (the server keeps the log; the client doesn't replay it yet), a disconnect timer and bot takeover, spectators, chat.
- **3-4 player pods** (priority round the table, deals, per-attacker targets).
- Only two-player games; both decks must be in each player's own deck list (the deck itself is sent, so the other player doesn't need it).
- The 2-player lab baseline was not re-run after the `grand()` change in the session that made it (`tests/data/cards_all.json` was missing there); it should be unchanged
  because `grand()` calls `Math.random` when no seed is installed.


## Tables of three or four, computer seats and the games hub (2026-12-10)
- **Seats:** 2 to 4 people, each on their own device, and up to 2 computer seats to fill the table (host's choice in the lobby; "Fill empty seats with computer players"). A table of three or four plays Commander (every person needs a Commander deck). `liveBegin` builds `friend = { accounts, live: true, decks, bots }` and `newGame` (06-engine.js) makes the people's seats first, then the computer seats.
- **Computer seats cost nothing on the wire:** the host builds their decks once (`liveBuildBots`: random themed Commander decks, a different playstyle each, at most one quiet style) and sends them in the setup; every browser then plays them with the same seeded randomness, so they decide identically. Tested: 2+1, 3+1, 4+0 and 2+2 tables (`tests/suites/livepod.js`, `HUMANS=3 BOTS=1 node tests/suites/livepod.js`) with every turn starting in the same state on every browser, and a player conceding out of a pod while the others play on.
- **Pod prompts carried:** the attack-target dialog (`choosePodTargets`). Not carried yet: deals and talk (they are off in games on one device and live play is built on that), the Ask / Deals buttons, vote prompts, `pickPlayers`.
- **Games hub:** the room server keeps finished games in a Durable Object (`Hub`, SQLite). Live games are saved by the room when a player's browser reports the end (`{t:'over', result}`): decks, seed, build, every decision, names replaced by seat numbers. Games against the computer are sent by the browser (`spellslinger/16c-hub.js`, `hubUpload`) only when the player switches on "Share my finished games" in 📋 Game records (off by default; names scrubbed to Player N). Reading needs the `HUB_KEY` secret (set it in the Cloudflare dashboard: Workers > spellslinger-rooms > Settings > Variables and Secrets); without it reads answer 503. `GET /api/games?source=live&limit=100` (list, summary rows), `GET /api/games/stats`, `GET /api/games/<id>` (the whole record), `DELETE /api/games/<id>`, all with `Authorization: Bearer <HUB_KEY>`. Live records can be replayed offline from seed + decks + decisions.
- **Visible entries:** a "Play online" tile on Home, a banner at the top of the Play tab and an entry in the ⚙️ Menu.
