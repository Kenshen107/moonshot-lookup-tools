# Spellslinger Duels: talking with the bots (build plan)

Written 2026-12-10 for the owner to hand to another session. Owner's goal: "improve my bots interactions ... a chat function is huge for this not just for human to human". The owner approved the direction and asked for a full plan; **each phase still needs the owner's go-ahead before it is built** (CLAUDE.md: no new features without approval).

Read this whole file first, then `CLAUDE.md` (the Spellslinger section, "Live play between two browsers", and the table talk / deals / politics bullets), then `docs/spellslinger-live-play.md` (the last two sections).

---

## 0. Rules for whoever builds this

- **One step at a time, no parallel agents** (CLAUDE.md, owner's hard rule). If a sub-agent is truly needed, ask the owner first.
- **No random numbers in game rules.** Bots' talk and deal decisions must stay deterministic (`pickLine` already is: it hashes turn, seat and a counter). Never call `Math.random` for anything that changes game state or what a bot says; use `grand()` if randomness is needed. Online games replay decisions on every browser, so the same inputs must give the same outputs everywhere.
- **Bots' game moves stay in the existing AI code.** Chat only changes what the existing systems already change (deals, trust, grudge, salt, mood, Ask/tips). The AI step (Phase 5) only turns words into one of the existing intents and writes the reply text; it never picks a move.
- **Run tests before every commit** (`tests/README.md`). On the owner's Windows PC the test tools need: `PYTHONUTF8=1`, `PLAYWRIGHT_MODULE=<scratch>/pw/node_modules/playwright` (installed outside the repo), `PW_CHROMIUM=C:/Users/Herro/AppData/Local/ms-playwright/chromium-1255/chrome-win64/chrome.exe`. The room server repo is cloned at `C:\Users\Herro\Documents\spellslinger-data` (its tests: `npm test`, 71 checks). Known failures that are not ours: `extracombat` (2/13), `addmoney` (1/13), `rk1`-`rk4`, `rk6` (missing data files). `precons` can fail under the parallel run and passes alone.
- **Ask before pushing or deploying.** Pushing the room server's `main` deploys it (Cloudflare Workers Builds watches `main`). Pushing the game's `main` puts it on GitHub Pages.
- Commit message trailer: use the attribution line the session's instructions give. Every reply to the owner ends with the "Retro Diffusion session" block and the links (CLAUDE.md).
- Update `CLAUDE.md` (short, in the Spellslinger section), the About log (`spellslinger/04d-about.js`, `ABOUT_LOG`) and `docs/spellslinger-live-play.md` or a new doc for every phase that ships.

---

## 1. What exists today (code map)

| Piece | Where | Notes |
|---|---|---|
| Characters | `07d-lines.js` `CHARACTERS` | greg, marcus, sarah, leo, trevor, sam, arthur, brenda, luke: `voice`, `salt`, `lie` (bluff chance), `prefer` (styles), `blurb`. Assigned per game by `assignCharacters()` (`07d-banter.js`). |
| Lines | `07d-lines.js`, `07d3*-voices*.js` (`addVoice`), `07d4-reactions.js`, `15ze-combo-talk.js` | `TALK[event][who]` / `who@mood`. Events include peaceYes, peaceNo, peaceOffer, kept, betrayed, betrayer, noMoreDeals, archenemy, tauntReply, complimentReply, drawYes, drawNo, askYes, askNo, askUnsure, askThreat, gossip, allianceOffer, allianceBroken, counterOffer, infoDeal, tradeRestraint, tips, lowLife, nearDeath, wrathCast, swing, comboGo, comboPanic, idle, intro, rival, win, lose... `tests/suites/dialogue.js` checks every line (placeholders, grammar, repeats, 90+ lines per character). |
| Saying things | `07c-politics.js` `botSay(P, mood, text, key)`, `07d-banter.js` `say(P, event, mood, ctx, key)`, `pickLine`, `fillLine` | `botSay` writes to `G.log` and shows a bubble (`showBubble`) only when `talkOn()`. A `key` limits repeats (once per 6 turns). |
| `talkOn()` | `07c-politics.js` | **False in any `G.hotseat` game, which includes live online games** (and autoplay, the lab, game over). So today bots say nothing in online games. |
| Moods | `botMood(P)` | worried / angry / confident / calm... from life, threats, grudges, archenemy. |
| Deals | `07c-politics.js` `DEAL_TYPES` (peace, spare = hands off, pact = gang up), `dealScore(bot, from, type, x)` → `{score, parts, reason}`, `proposeDeal(from, to, type, x)`, `makeDeal`, `breakDeal`, `dealsTick` (bots offer deals), `dealDialog` / `dealAsk` (the 🤝 Deals modal). `07f-deals2.js`: `DEAL_KINDS` (peace3, restraint, tipPeace, alliance), `dealScore2`, `counterFor` (a smaller deal instead), `proposeDeal2`, `offerKind`, `moreOffers`. `07g-characters.js`: `CHARACTER_HABITS`, `charAdjust` (wraps scoring), `emote(i, 'taunt'/'compliment')`, `offerDraw`, `botPacts` (bot-to-bot revenge pacts), `tableDealsHTML`. `07h-deal-tension.js`: `dealTension` (deals only matter when something is at stake; `G.dealsAlways` turns the gate off in tests). | **Deals, Ask and emotes only open in games of 3+ players** (`dealDialog`/`askDialog` return when `G.players.length < 3`). Deals change game state (`G.deals`, `trust`, `grudge`, `G.rep`, salt) without going through the live decision stream. |
| Ask | `07e-info.js` `QUESTIONS` (counter, removal, threat, attack, deal), `askDialog`, `askBot(i, q)`, `botAnswer(bot, to, q)` → `{text, mood}`, `wouldLie`, `pendingTip`/`checkTips` (the log later says whether the answer was true), `ASK_MAX` per turn. |
| Rivals memory | `07d-banter.js` `banterStart`/`banterEnd`, `profile.rivals[key]` (grudge, respect, trust carried between games). |
| Table chat (people) | `16h-live-chat.js` | `liveChatAdd`, `liveChatToggle`, `liveChatSend` (sends `{t:'say'}` to the room), dock `#liveDock`. Only in live rooms (`liveInRoom()`). The room stores chat and saves it to the hub with the game. |
| Live decisions | `16b-live.js` | Actions (`LIVE_ACTS`), prompts (`LIVE_PROMPTS`), ordered decisions `{k:'a'|'p'|'m'|'c'|'t'}`; `liveStep` applies queued ones; a takeover `{k:'t'}` is applied "the first time the game stands waiting for a person" (`liveHumanWait`). Protocol version in `cfg.pv` (now 3). |
| Records | `04e-game-records.js` `recAdd`, `recEv` (structured events), saved locally and uploaded to the hub (`16c-hub.js`) for games against the computer. |

---

## 2. Phase 1 (Stage A): chat with the bots, no AI

**Goal:** one chat panel in every game (solo, pods and online), where people can talk to the bots in plain words and with quick buttons; bots answer in their own voices and act through the existing systems.

### 2.1 The panel in every game
- New file `spellslinger/16i-bot-chat.js`, loaded after `16h-live-chat.js` in `Spellslinger_Duels.html` (`loadGame([...])` list).
- Reuse the 16h panel and dock. Today they only show when `liveInRoom()`. Add a local mode: in any game with at least one computer seat (`G.players.some(P => P.isAI)`), not autoplay, not the lab, the dock shows the 💬 button (no connection light). Messages in solo games never leave the browser.
- Recipient picker: "Everyone" plus each other seat, bots included ("🤖 Marcus (Guan Yu) only"). Addressing by name inside the text also works ("Marcus, peace?").
- Bots' existing bubbles (`botSay`) also go into the chat list (as messages from that seat), so the chat is the one place to read the table talk. Keep the bubbles.
- One device, two people (`G.hotseat` without `live`): leave chat off, as talk is today.

### 2.2 Intents (about 15)
Write `botChatParse(text, me, to)` → `{ intent, to, x, n, confidence }` with plain keyword and phrase rules (lower-case, strip punctuation, synonyms). No AI. Each intent maps to an existing function:

| Intent | Example words | Calls | Players |
|---|---|---|---|
| `peace` (+ `n` turns: 1 or 3) | "peace", "truce", "don't attack me", "leave me alone", "peace for 3 turns" | `proposeDeal(me, bot, 'peace')` or `proposeDeal2(..., 'peace3')` | 3+ |
| `spare` | "hands off", "leave my creatures/stuff alone", "don't target my" | `proposeDeal(..., 'spare')` | 3+ |
| `pact` (+ target) | "help me kill X", "gang up on X", "attack X with me" | `proposeDeal(..., 'pact', x)` | 3+ |
| `alliance` (+ target) | "alliance against X", "team up vs X" | `proposeDeal2(..., 'alliance', x)` | 3+ |
| `restraint` | "don't counter my spells", "no counterspells" | `proposeDeal2(..., 'restraint')` | 3+ |
| `askCounter` / `askRemoval` | "do you have a counterspell / removal?" | `botAnswer(bot, me, 'counter'/'removal')` | all |
| `askThreat` / `whoWinning` | "who's winning", "who's the biggest threat" | `botAnswer(..., 'threat')` | 3+ |
| `askAttack` | "will you attack me?" | `botAnswer(..., 'attack')` | all |
| `taunt` | "you're going down", "trash", "lol" | `emote(i, 'taunt')` | all |
| `compliment` | "nice play", "well played", "gg wp" mid-game | `emote(i, 'compliment')` | all |
| `draw` | "draw?", "call it a draw" (to Everyone) | `offerDraw()` | 3+ |
| `cardInfo` | "what does Sol Ring do?" (name on the table) | a short reply with the card's text (from `G` objects) | all |
| `hello` / `gg` | "hi", "good luck", "gg" | a line (`intro`, new `ggReply`) | all |
| `help` | "help", "what can I say" | list the things bots understand | all |
| `unknown` | anything else | in-character "huh?" (new event `chatConfused`) plus 2-3 suggestions | all |

- **Duels (2 players):** no deals (there is nobody else to deal about); taunts, compliments, questions, card info, hello/gg work. The current `G.players.length < 3` checks in `askDialog`/`dealDialog` stay for the modals; the chat calls the functions directly with its own table-size rules.
- Keep the existing limits: `ASK_MAX` questions per turn, `EMOTE_GAP`, `dealsRefused`, deal tension (`dealTension`; a no-tension refusal gives its reason in chat).
- Quick buttons above the input (inline, not floating): the five most common intents for the chosen recipient (peace, hands off, gang up…, will you attack me?, nice play). The 16h quick lines stay for people.

### 2.3 Replies
- Every intent answers through `say()`/`pickLine()` with the bot's character voice, and the result line of the system it called (`dealScore` reason, `botAnswer` text).
- New `TALK` events (written per character with `addVoice`, 20-40 lines each to start, then `tests/suites/dialogue.js` must pass): `chatConfused`, `chatHelp`, `ggReply`, `cardInfoReply`, `dealYesChat` (variants for each deal type), `dealNoChat`, `noTension` ("there's nothing to deal over right now"), `tooSoon` (emote gap).
- Replies are delayed like today's bubbles (typing dots), but the game state changes at once.

### 2.4 Online games (the hard part)
Bots run on every browser, so a person's message to a bot must reach every browser **at the same point of the game**:
- A message addressed to a bot (or "Everyone" when it parses to an intent) is sent as an ordered decision: `liveSendDec({ k: 'talk', s: mySeat, to: botSeat, intent: {...}, text })`, not only as chat. Parse on the sender's browser; send the parsed intent so other browsers don't need to agree on parsing.
- Apply it in `liveStep` the same way as the takeover (`{k:'t'}`): the first time the game stands waiting for a person after everything before it (`liveHumanWait()`). Every browser then runs the same `botChatHandle(intent)` at the same game point. In a rebuilt game (`liveReplayGame`) it is replayed the same way. Bump the protocol to `pv: 4` and only carry `talk` when `cfg.pv >= 4`.
- Turn bot talk on in live games: `talkOn()` must allow `G.hotseat && G.hotseat.live` (still off for one-device hotseat). Then check the existing bot-initiated offers in `dealsTick` and `offerKind`: when they ask a person, they use carried prompts (`askYes`) and must keep working online (test with `livepod`).
- The plain chat text also goes through `{t:'say'}` as today, so the room saves it.

### 2.5 Records and data
- Every exchange is recorded: `recEv({ e: 'chat', turn, from, to, text, intent, result: { ok, reason, deal } })`, solo and online. Games against the computer are already uploaded to the hub, so the bot chats arrive with them. The Game records panel note already says games are uploaded; add "including what you said to the bots".
- `node tests/records_report.js` gains a section: intents used, acceptance rate per deal type and character, deals then kept or broken, unknown messages (the list of things people typed that the parser did not understand: **the main input for improving the parser**).

### 2.6 Tests (Phase 1 is done when these pass)
- `tests/suites/botchat.js` (new, in the fast run): 
  - parser table: 80+ phrases → expected intent/target/turns, including names, nicknames, commander names, "you", typos ("peeace"), mixed case, emoji;
  - each intent calls the right function and changes the right state (a deal in `G.deals`, trust after a compliment, grudge after a taunt, `ASK_MAX` respected);
  - same message twice in two fresh games with the same seed gives the same reply and state (determinism);
  - duel rules: deal intents answer "nobody to deal about" in 2-player games;
  - the panel at 360 and 1280px: input, recipient picker, quick buttons, no sideways scroll.
- `tests/suites/livebots.js` or a new `livebotchat.js`: two browsers + one computer seat; a person proposes peace to the bot in chat; **both browsers show the same deal in `G.deals` and the same reply**, every turn still starts in the same state (the trace check the live suites already do), and a rebuilt page (rejoin) has the deal too.
- `tests/suites/dialogue.js` passes with the new lines; the 300-game lab baseline is unchanged (bots don't chat in the lab).

---

## 3. Phase 2: games always rebuild after an update (versioned builds)

**Why:** a live game can only be rebuilt by the code it started on. GitHub Pages serves only the newest files, and Cloudflare cannot serve old Worker versions' files for a Worker that has Durable Objects (Cloudflare's answer: no version URLs for Workers with DOs). The fix: keep every release's game files in R2 under its own folder.

- **Build id:** a GitHub Action on push to `main` writes `spellslinger/build.json` (`{ id: <git sha>, files: [...] }`) and uploads the page's script list, `styles.css` and the scripts to R2 at `builds/<sha>/...` (immutable). It needs a Cloudflare API token with R2 write as a GitHub secret: **the owner creates it** (dashboard → API Tokens), never pasted into chat.
- **Serving:** a route in the cloud Worker (`spellslinger-cloud`) or the rooms Worker: `GET /b/<sha>/<path>` from R2 with `Cache-Control: immutable` and CORS for the GitHub Pages origin.
- **Loading an old build on the same page:** the page stays on `kenshen107.github.io` (so the player's saved data, decks and seat tokens, which are per origin, are still there). `00-storage.js` `loadGame` learns `?build=<sha>`: it reads `builds/<sha>/build.json` and loads that build's scripts and stylesheet from the R2 URL instead of the local folder.
- **Rooms:** the host's setup carries `cfg.build` (the sha from `build.json`). When a rebuild ("Could not catch up") or a rejoin sees `cfg.build !== mine`, it reloads with `?build=<cfg.build>&join=CODE` instead of failing. New games always start on the newest build.
- Tests: a fake R2 (a local folder served by the test harness) with two builds; a game started on build A rejoins after the page moved to build B.

---

## 4. Phase 3: simple game statistics

- Workers Analytics Engine (`writeDataPoint`, included in Workers Paid, not billed at our size per Cloudflare's assistant) in the rooms Worker: room created, game started (seats, bots, format), game over (turns, reason), reconnect, desync, stuck, takeover; and, from hub uploads of bot games, counts of chat intents, deals made/kept/broken by character. No names, no chat text.
- A small owner-only report: `node tests/stats_report.js` querying the Analytics Engine SQL API (needs an API token with Account Analytics Read, held by the owner, read from the environment, never committed).

---

## 5. Phase 4 (Stage B): bots that talk back more

Use Phase 1's records (especially the "unknown" list) to choose. Planned pieces:
- **Bot-started chat:** the deals bots already offer (`dealsTick`, `offerKind`, `moreOffers`) appear in the chat with inline ✔ Accept / ✖ No buttons (still carried as prompts online), instead of only a modal.
- **Counter-offers in chat:** when `dealScore` says no, `counterFor` already finds a smaller deal; say it ("Not three turns. One turn, and you leave my creatures alone.") with buttons.
- **"Why did you attack me?" / "Why me?":** store the reason when the AI chooses a defender (`podPickDefender`: lethal, archenemy, grudge, pact, style habit, revenge) and a target for removal (`aiPickTarget`), e.g. `P.lastWhy = { turn, defender, reason }`. The intent `askWhy` answers from it in the character's voice.
- **Reminders and accusations:** a bot with a deal reminds its partner when they are about to break it (attack declared at it, a spell targeting it) and calls it out in chat when it is broken (`breakDeal` already says `betrayed`).
- **Bot-to-bot politics in the open:** `botPacts` and bot-to-bot peace offers post public lines ("Marcus and Sarah are teaming up on you"); private deals sometimes "leak" by gossip (deterministic hash of turn and seats, not random).
- **Reacting to people talking to each other:** a bot named in someone else's public message ("let's both hit Marcus") may answer ("I heard that.").
- Tests: the same style as Phase 1; plus lab counters for bot-started offers.

---

## 6. Phase 5: AI for free-form talk

**Where the AI runs:** Cloudflare Workers AI (open models on Cloudflare), called from the rooms Worker, through **AI Gateway** so there is a real spending cap (Workers AI itself has no hard cap; AI Gateway spend limits block requests past a budget). Logging in the gateway is on by default and can include prompts: **turn it off** (`cf-aig-collect-log: false` or the gateway setting). Workers AI does not keep or train on prompts (Cloudflare's assistant, 2026-12-10). Estimated cost at our volume: about $0 (inside the free daily allowance); keep replies to 1-2 sentences.

- **Owner steps first:** create an AI Gateway with a spend limit and logging off, and add the Workers AI binding (`[ai] binding = "AI"`) to the rooms Worker. Needs the owner's OK (cost) and either the dashboard or a Cloudflare connection with write access.
- **Endpoint:** `POST /api/talk` on the rooms Worker (allowed origins only, a per-address rate limit like the report endpoint, and a per-game message cap), body: the message, the recipient bot's character (name, voice, blurb, mood), the list of allowed intents for this table, the player names, and the bot's recent lines. Two calls:
  1. **Understand:** JSON mode (`response_format` with a `json_schema` of `{ intent, target, turns }` limited to the allowed intents). Model: start with `@cf/meta/llama-3.1-8b-instruct-fp8-fast` or `@cf/google/gemma-4-26b-a4b-it` (check the model catalog first; avoid deprecated models).
  2. **Reply:** after the game's own code decides (`dealScore` etc.), write one or two sentences in the character's voice, given the decision and its reason.
- **Online games:** the AI must run once, not on every browser. The sender's browser asks `/api/talk` for the parse, then sends the `{k:'talk'}` decision with the parsed intent **and** the reply text; every browser uses that text. In solo games the browser calls `/api/talk` directly.
- **Fallback:** no answer in ~2.5 s, an error, the cap reached, or an intent outside the allowed list → use the Phase 1 parser and lines. The game never waits on the AI to continue.
- **Moderation:** keep the game's own word filter for banter; Llama Guard (AI Gateway Guardrails) only for genuinely harmful text, and it adds ~0.5 s.
- **Measure first:** time 50 calls from the Worker before designing around speed (no published latency).
- Tests: mock `/api/talk` in the test server; check fallbacks, the cap, the online broadcast (both browsers get the same reply), and that no game state depends on AI text.

---

## 7. Phase 6 (Stage C): deeper personalities

- Time-limited and conditional deals in chat ("peace for 2 turns", "don't attack me and I won't counter your spells" = peace + restraint offered together).
- Bluffing in chat (characters' `lie` already drives Ask; extend to "I'm not holding anything", "I'll hit Greg next turn").
- Memory across games in chat ("You betrayed me last time"), from `profile.rivals` (trust, grudge).
- Threats ("Attack me and I'll wrath the board") that the bot keeps when it can (it remembers and acts on them through the existing AI weights).
- A large batch of new lines per character (aim for 60+ chat lines each), each with the voice rules the dialogue suite checks.

---

## 8. Open questions for the owner (ask before the phase that needs them)

1. Phase 1: allow chat to bots in 1v1 games (taunts, questions and card info only), or only in pods?
2. Phase 1: should the quick buttons replace the 🤝 Deals and 🗣️ Ask buttons in the opponent strip, or sit alongside them?
3. Phase 1: a word filter for player messages: block, star out, or only make bots react ("Language!")?
4. Phase 2: OK to add a GitHub Action and an R2 bucket, and to create the API token for it?
5. Phase 5: Cloudflare's own AI first (cheaper, data stays at Cloudflare), or an outside model like Claude through AI Gateway (smarter, needs a provider account and key, data goes to that provider)? What monthly spending cap?

---

## 9. Order and size

| # | Phase | Size | Depends on |
|---|---|---|---|
| 1 | Stage A: chat with the bots | medium | none |
| 2 | Versioned builds | medium | owner: token and R2 |
| 3 | Statistics | small | none |
| 4 | Stage B | medium | Phase 1 records |
| 5 | AI talk | medium | Phase 1, owner: AI Gateway + cap |
| 6 | Stage C | medium-large | Phases 1, 4 |

Each phase ships on its own, behind its own tests, with its own entry in the About log.
