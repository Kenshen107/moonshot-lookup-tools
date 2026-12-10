# Cloudflare checklist for the bot-chat phases

Written 2026-12-10 for whoever (a person, or a session with Cloudflare access) switches the server side on. The game side of all six phases is already on `main` of this repo. The server side is on branch `claude/relaxed-noether-z2mdux` of `spellslinger-club/spellslinger-data` (the room server), **not merged yet**: pushing that repo's `main` deploys it.

Rules: never paste or commit a token (set secrets in the dashboard or GitHub settings); ask the owner before deploying or turning on anything that costs money; do the steps in order.

## A. Stored builds (Phase 2): games always rebuild after an update

- [ ] **A1.** Create the R2 bucket `spellslinger-builds` (`npx wrangler r2 bucket create spellslinger-builds`, or Dashboard > R2). *It must exist before the room server is deployed with the R2 binding, or the deploy fails.*
- [ ] **A2.** Create an API token: Account > Workers R2 Storage > **Edit**. (Owner.)
- [ ] **A3.** In this repo, Settings > Secrets and variables > Actions, add `CLOUDFLARE_API_TOKEN` (the token) and `CLOUDFLARE_ACCOUNT_ID` (Dashboard > Workers & Pages). (Owner.) Without them `.github/workflows/spellslinger-build.yml` only packs the release and warns.
- [ ] **A4.** Optional: an R2 lifecycle rule on prefix `builds/` that deletes objects after ~30 days (rooms do not live that long; each release is ~1.6 MB gzipped).

## B. Deploy the room server (Phases 2, 3 and 5 live there)

- [ ] **B1.** Only after A1: merge `claude/relaxed-noether-z2mdux` into `spellslinger-data`'s `main` (Workers Builds deploys it). Its tests: `npm test` (stats 12, AI talk 33, room 81).
- [ ] **B2.** Check the deploy has: the `BUILDS` R2 binding, the `LIMITER` Durable Object (migration `v3`), the `STATS` Analytics Engine dataset `spellslinger_events` (Analytics Engine may need enabling once for the account), and the existing `HUB_KEY` secret and `ALLOWED_ORIGINS`.
- [ ] **B3.** `GET https://spellslinger-rooms.herroovi.workers.dev/health` is `{ok:true}`. `POST /api/rooms` from the game page still makes a room (nothing old broke).

## C. Check stored builds

- [ ] **C1.** Push anything under `spellslinger/` (or run the workflow by hand: Actions > Store the game build > Run workflow). The run prints `Build id: xxxxxxxx` and `Stored build xxxxxxxx`.
- [ ] **C2.** From an allowed origin, `GET /b/<id>/bundle.json` returns 200 with `content-encoding: gzip` and `cache-control: ... immutable`. Open `Spellslinger_Duels.html?build=<id>`: a banner says an older version is loaded and the game works.

## D. Statistics (Phase 3, optional report)

- [ ] **D1.** Play or start a room; Analytics Engine should show `room_created`, `join`, `start`, `over`.
- [ ] **D2.** For the report: a token with Account > Analytics > **Read**, kept on the owner's machine as `CF_API_TOKEN` (with `CF_ACCOUNT_ID`), then `node tools/stats_report.mjs 7` in the room server repo. Counts only; there are no names or chat texts in it.

## E. AI talk (Phase 5, optional, off until all of this is done)

- [ ] **E1.** Create an **AI Gateway** with a **spend limit** (ask the owner for the monthly cap; the plan's open question 5) and **logging off** (prompts hold what players type).
- [ ] **E2.** In the room server's `wrangler.toml`: uncomment `[ai] binding = "AI"` and set in `[vars]`: `AI_TALK = "1"`, `AI_GATEWAY = "<gateway id>"`. Decide Cloudflare's own model (default) or an outside one such as Claude through the gateway (needs a provider key stored as a gateway secret and the owner's yes: data goes to that provider).
- [ ] **E3.** Look at the Workers AI model catalog first; the default `@cf/meta/llama-3.1-8b-instruct-fp8-fast` may be retired. Set `AI_MODEL` if so.
- [ ] **E4.** **Measure**: time ~50 `/api/talk` calls from the Worker (both modes). The game gives up after 2.5 s (understand) and 2 s (reply), so the model should answer in about a second. If it is slower, raise `AI_TIMEOUT_MS` only together with the client's timeouts in `spellslinger/16i-bot-chat.js` (`bcAiSend`).
- [ ] **E5.** Limits (defaults): `TALK_PER_IP_HOUR` 120, `TALK_PER_ROOM` 150. Keep them.
- [ ] **E6.** Test: `POST /api/talk` with `{"mode":"understand","message":"let us bury the hatchet","character":{"name":"Greg"},"players":["Bravo"]}` from an allowed origin returns 200 with `intent: "peace"` instead of 503. In the game, 💬 > 🧠 AI > turn on; type something the bots do not know; the bot answers after a second or two.
- [ ] **E7.** Confirm in the gateway's dashboard that nothing is logged.

## If something goes wrong

- The game never depends on any of this: a missing build shows a warning and loads the newest files; AI talk off / slow / over its limits falls back to the bots' own word list; statistics failing never touches a game.
- Details and tests for every phase: `docs/spellslinger-live-play.md`; the plan: `docs/spellslinger-bot-chat-plan.md`; the room server's `README.md`.
