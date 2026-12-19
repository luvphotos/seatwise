# Working on MovieSeats

Shared notes for every coding agent on this project (Codex, Claude Code) and for people. `CLAUDE.md` only points here, so edit this file. The [README](README.md) explains how the app works.

## One at a time

Only one agent works on the project at a time. GitHub is the handoff: work that isn't pushed is invisible to the next agent.

**Starting**

1. Run `git fetch origin`, `git status` and `git log --oneline -5`.
2. If there are uncommitted changes you didn't make, show them to the owner and stop.
3. Read [Current state](#current-state) and continue on the active branch. Don't start a second branch for the same work.

**Handing over**

1. Run `npm run check`.
2. Commit everything and push the branch.
3. Update [Current state](#current-state) in the same push.

## Ask the owner first

- Merging anything into `main`.
- Deploying. Wait until the owner says to deploy.
- Force-pushing, or deleting a branch or tag.

## Deploying

- Use `./scripts/deploy.sh` on the owner's computer, not `wrangler deploy` on its own. If it finds no Cloudflare login, run `npx wrangler login`.
- Deploy only a clean, pushed commit that contains `origin/main`. This command must succeed first: `git fetch origin && git merge-base --is-ancestor origin/main HEAD`. Deploying a branch that is behind `main` removes live features.
- Afterwards, try Quick search on https://movieseats.app and report the commit and Worker version ID.
- Once a deploy is confirmed, ask to merge the branch into `main` so `main` matches the live site.

## Secrets

Never print, log or commit a token or API key. The Anthropic key is the Worker secret `ANTHROPIC_API_KEY`. Local keys go in `.dev.vars`, which Git ignores.

## Commands

- `npm ci` installs dependencies.
- `npm run check` runs the type check and tests.
- `node scripts/compare-models.mjs` runs the same chats through Sonnet and Haiku and compares mistakes, speed and cost. It needs `npm run dev` running and a key, and uses API credits (stops at $5). Add `--dry` to check it without a key.
- `npm run dev` runs the Worker locally. Local chat uses real API credits.

## Current state

Updated 2026-12-19. Replace this section when it changes. Git keeps the history.

- **Auditorium seat map:** Codex's theater pages are in `main`. Lincoln Square room 13 (`#theaters/amc-lincoln-square-13-1998-broadway-new-york-ny-10023/rooms/13`) shows our own seat map, drawn by `draw` in `web/maps.js` from `hallSeats` in `web/hall-model.mjs`. The owner swapped out the 3D view because its walls and slope weren't accurate. It's in Git at `44be3fa` if they want it back. The owner wants this page to be a plain viewer: choosing a showtime shows the open seats, with no group finder. The map uses the Dec 18 chart's 520 positions. Only overlay a showing after matching its room, IDs and rows. Don't use bare `aside` or `form` there without resetting them: `web/style.css` sizes both for the Explore sidebar.
- **Showtime maps:** the IMAX 70mm box on Home, theater pages and the room page only show which seats are open. `checkShowing` in `web/main.js` returns `viewOnly` results, so `inspect` hides groups and matching, and a full map still opens. Fandango answers 410 `PerformanceSoldOut` with no map for many sold-out showings, though its listings still call them available. The Worker passes that on as `soldOut`. Group finding belongs in Explore and AI search.
- **Theater directory:** open `#theaters`. The regional lookup covers 68 venues, with 41 existing room records across five theaters. Other theaters use live listings and amenity data. The room guide is an estimate, independent of live map verification.
- **Theater and showtime sharing:** result cards and maps share one screening, and theater pages share the selected day (`web/venue-share.mjs`). Links use the theater's address, so they don't change or reveal anyone's saved location. The exact showing is verified before its map opens.
- **Home:** Home is the default page. Explore uses `#explore` and shared searches still open directly. [Discovery](web/discovery.mjs) groups existing listings. Home requests maps only on demand. See README for artwork and score sources. Browser checks covered the mobile and desktop homepage, a venue search, a shared link and the IMAX map flow with a simulated matching pair.
- **Home look:** a shorter top bar, a Home hero led by its artwork, small cards with Rotten Tomatoes and Metacritic scores, and a location button in the top bar. Home hides theaters, showtimes and the day switch until the visitor sets a location (`located` in `web/main.js`). The owner wants the artwork to dominate, with no showtime cards in the hero. They also want the real Rotten Tomatoes and Metacritic logos once permission is given. Featured movies now pick themselves from showtimes (`featured` in `web/discovery.mjs`). Cards name the best format of each kind (`topFormats`), with a distance when it's outside the chosen radius. Scores stay typed in by hand: Rotten Tomatoes' terms ban collecting them with scripts without written permission, so don't scrape them.
- **Live:** `1472b6b`, Worker version `747a12b5-6e02-479a-aa08-875a74d1a497`, deployed Dec 19 with all 173 tests passing. It includes everything described here. Home, an all-times AI search and a chat question during a search were checked on the live site. `/king` answers "No password is set yet." until the owner sets `ADMIN_PASSWORD`. The nightly job first runs Dec 20 at 8:00 UTC, so until then Home shows the typed scores.
- **Verified live with the real model:** with Dune on screen, "5 seats together with recliners, preferably Infinity Vision, till the 31st at an AMC" switched to Avengers: Doomsday and gave three picks in 37 s. The follow-up "anything earlier in the day?" took 12 s. Removing the Avengers 3D fan event by hand also held through a follow-up.
- **Also deployed:** a custom seat map for the Lincoln Square IMAX (auditorium 13). Every seat has its own view and scores, worked out in `eyeView` and `seatViews` in `web/room-model.mjs` from the room's `geometry` in `web/room-catalog.mjs`. The README lists the sources. Rows I to M could be off by about one row.
- **Room models that don't match the live chart** (so they show a layout estimate): Empire 4, 5, 10, 12, 15, 16, 17, 18 and 23, and Lincoln Square 4 and 5. The owner wants only the IMAX room worked on for now.
- **Changing `web/room-catalog.mjs`** needs a higher IndexedDB version in `web/auditoriums.mjs`, or returning visitors keep the old copy.
- **Seat grouping, also used by Filters:** some rooms only link their wheelchair seats, and AMC recliners are linked in twos, so groups were wrongly told nothing was together. See `normalizeMap` and `pairedRuns` in `web/live-map.mjs`. The optional Python version (`cinema/seat_matching.py`) still has the old rule.
- **IMAX 70mm theaters:** `web/imax70.mjs` is a fixed list of the 25 US theaters, checked Dec 18, 2026. Update it when a big IMAX 70mm release changes the list. Fort Lauderdale and Chattanooga link to their own sites because we can't check their seats.
- **Theme:** Graphite is the only theme, with light, dark and system modes in the settings box behind the gear (`web/settings-box.js`). The owner asked for just this one. Colors sit at the top of `web/style.css`: neutral grays, with color kept for format badges, scores, seats, AI, saved and share.
- **AI results match its filters:** `examine` in `web/agent-session.js` shows only showtimes the current search covers. Older maps stay in `session.past` for reuse. `exclude_theaters` (`avoid` in the filters, shown as a "Not …" chip) leaves a theater out.
- **No pick limit:** Claude can pick up to 24. After each answer, `finish` in `web/chat.js` checks every remaining showtime the filters cover, until it ends, the person stops it or they send a new message. The owner wants the filters to apply to everything on the board, not only the picks.
- **Split groups in AI search:** `blocks` such as `either|2:back/center|3:back/center` tries both ways, and `splits` in `web/seat-agent.mjs` returns up to three choices. Everyone together comes first only with a good view (70 or more) or one no worse than the split. Not tried with the real model yet, and neither is `exclude_theaters`.
- **Measurements:** the owner wants feet everywhere, with a Feet / Meters switch in Settings. Data stays in meters. Show every room measurement with `length` from `web/units.mjs` so the switch updates it in place.
- **Also verified live on Dec 18 with the real model:** "everything after 12 pm" for two Dolby seats gave six picks in 20 s, then all 122 showtimes were checked 5 s later with no morning times. "Not empire or lincoln square" removed both. "2 together and 3 together, one of them top or center" used the either-way split and found 13 matches in 38 showtimes.
- **Owner's page and nightly job:** `/king` needs the Worker secret `ADMIN_PASSWORD`, which the owner sets. The README explains both. `AiBudget` extends `SiteStats`, so no Durable Object migration is needed and rolling back still works. The "stats" object holds the counts and the "site" object the AI limits. Don't scrape Rotten Tomatoes or Metacritic: scores come from Wikipedia. Not built yet: automatic trailers and big-card artwork for new movies, which need a free TMDB key from the owner.
- **Chat or search:** the prompt in `worker/assistant.ts` has Claude decide first whether a message is chat or a search, and messages arrive in `<message>` tags. The filters say "Setting filters…" only once a search starts. A question leaves results alone and resumes an unfinished check. Tried with the real model on Dec 18: every question got a plain answer, including in the middle of a search, with no lookups.
- **Sonnet or Haiku (tested Dec 18, staying on Sonnet):** over the same chats twice, a search cost about $0.052 with Sonnet 5.5 and $0.004 with Haiku 5.5. Both followed the filters, but Haiku took about 23 s of model time against 12 s, its top pick scored 72 on average against 80, and it once called row B "two-thirds back". Low effort brought Haiku to 15 s and 70. A small sample, so rerun `scripts/compare-models.mjs` before switching.
- **All times in AI search:** `every_showtime` (`every` in the filters, shown as "Every showtime") keeps showtimes where the wanted seats are gone, marked `loose` with their closest open seats. See `everyShowtime` in `web/seat-agent.mjs`. Listings now give Claude a rough end time (runtime plus 20 minutes of previews), and the prompt tells it to search past the radius when someone names a place. The chat that went wrong is "Huntington" in `scripts/compare-models.mjs`. With the real model on Dec 19, 11 of 12 replies were clean. The miss had no Huntington match on the board but did say Huntington was checked.
- **Known gap:** when a chat uses different rules per place, the filter chips can't show both. They may list only the last place, and editing one then searches just what the chips say.
- **Known gap:** Claude answers from the dozen or so maps it checks, before the rest are in. Its "best" can score below a later match (85% against 91% in the split test), and it said shows were mostly sold out when 121 of 122 had two seats together.
- **Not tested live:** asking for open captions.
- **To roll back:** `5de372a`, Worker version `6eb2c734-8c0e-4827-98d8-33a052adff90`, is the version before this one. Ask the owner first.
- **Branches:** on Dec 19 the owner had everything merged into `main` and the other GitHub branches deleted. `main` matches the live site. Start new work on a new branch from `main`, and ask the owner before merging it.
- **All dates (on `claude/all-dates`, not deployed):** there is no limit on how far ahead a search goes, because the owner wants every presale. Don't add one back. "All" uses the end date `openEnd` (2099-12-31) in `web/listings.mjs`. Past two weeks, `listedDates` in `web/search-worker.mjs` asks Fandango's calendar for each theater (`/api/calendar`) which dates have showtimes, and loads only those. On Dec 19 the furthest near New York was June 9, 2027. The AI also checks every seat map a search covers, with no cap. Showtimes Fandango marks `restricted` aren't on sale and have no seat maps, so Explore lists them under "Not on sale yet" and the AI says so. Listings now ask for up to 500 theaters, because 100 cut a 50-mile search near New York off at 28 miles. The optional Python version still stops at 14 days.
- **Leaving things out in AI search (same branch):** "no 3D" sets `exclude_formats` (`without` in the filters), so it clears the whole board. `exclude_theaters` also matches a city. `reachable` in `web/listings.mjs` drops theaters across Long Island Sound, since AMC Majestic in Stamford is 12 miles from Huntington in a straight line. On Dec 19 the "No 3D" chat in `scripts/compare-models.mjs` was clean in 4 of 4 replies with the real model.
- **Recliners in AI search (same branch):** the owner expects "I prefer recliners" to take rooms without them off the board, not only change the picks. The prompt puts preferred formats and seat types in `formats`, and `testsFor` in `web/claude-agent.mjs` needs a seat type as well as a screen format, not either one. Rooms count as recliners only when Fandango lists them.
- **Named areas in AI search (same branch):** when someone names boroughs or counties, the prompt has Claude use `areas`, not a ZIP with a wide radius. The owner saw Regal Nanuet after asking for Nassau, Suffolk and Queens. The "Named areas" chat in `scripts/compare-models.mjs` covers it. The owner said to stop testing with the real model before that run was finished.
- **Chat history (same branch):** `web/chat-log.mjs` keeps the last 30 AI chats in the browser's local storage, never on the server. Reopening one shows its text, and "Show these results again" reruns its filters with live seats unless its dates have passed.
- **Keep every tool field required** in `worker/assistant.ts`. When the dates were optional, Claude kept leaving them out and repeated the same search.
- **Quick search replies verified with the real model:** two Dolby Cinema seats near Dix Hills, center, after 12 PM, Saturday or Sunday, gave two Dune picks in 12 s, and the reply streamed in. Anthropic accepts `eager_input_streaming` with `strict`.
- **Two agents deployed `c631843` about a second apart**, so `2a980572-549c-45ce-9a58-8210733fcc5a` is the same code. Before deploying, check that `HEAD` is the commit you mean to ship and that nobody else is working on the branch.
- **Seen once:** a live Quick search reply ended with a stray quotation mark. Look into it if it comes back.
- **Next:** broad requests can take over 30 seconds, with about 12 before the first note, so speed is the next thing to improve.
