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
- `npm run dev` runs the Worker locally. Local chat uses real API credits.

## Current state

Updated 2026-12-18. Replace this section when it changes. Git keeps the history.

- **Not deployed yet:** a Filters / AI switch at the top of the side panel replaces the Quick search button, and the chat shows Claude's filters as chips the person can edit, remove or add (`web/ai-filters.mjs`, `web/filter-tray.js`). The system prompt also changed (`currentFilters`, `changedByPerson`).
- **Not deployed yet:** Claude writes short live notes while it works (the `note` field on `find_showtimes` and `check_seats`) and switches movies itself when the one on screen doesn't fit (`nowPlaying` lists formats). Versions of one movie are searched together, and long lists are spread across dates.
- **Not deployed yet, also affects Filters:** groups of three or more were wrongly told nothing was together. Some rooms only link their wheelchair seats, and AMC recliners are linked in twos. See `normalizeMap` and `pairedRuns` in `web/live-map.mjs`. The optional Python version (`cinema/seat_matching.py`) still has the old rule.
- **Check after deploying:** all 130 tests passed, and it was tried locally on desktop and phone sizes with real listings but scripted replies. With the real model, try "5 seats together with recliners, preferably Infinity Vision, from now till the 31st at an AMC" while Dune is on screen, then a follow-up after editing a filter.
- **Themes:** The Theme button opens 12 palettes with light, dark and system modes. Format badges, scores and actions have distinct colors.
- **Live:** `7bd461e`, Worker version `18da53bd-2b92-4b2a-864b-760521432eaa`. It is the theme update plus a clearer message when the connection drops during a Quick search reply.
- **Verified:** All 114 tests passed. The live site showed 12 palettes, retained Lagoon in light mode after reload, displayed format badges and answered a Quick search question about center seats.
- **Not tested live:** asking for open captions, and a split group that has a match (the one tried, five people in IMAX, was sold out).
- **To roll back:** `6ca9bf43-de1a-4faf-b497-ab65d8f98165` (`e0c56a9`) is the version before this one. Ask the owner first.
- **Branches:** `claude/magical-fermi-v64onl` was merged into `main` on 2026-12-18, so `main` matches the live site.
- **Keep every tool field required** in `worker/assistant.ts`. When the dates were optional, Claude kept leaving them out and repeated the same search.
- **Quick search replies verified with the real model:** two Dolby Cinema seats near Dix Hills, center, after 12 PM, Saturday or Sunday, gave two Dune picks in 12 s, and the reply streamed in. Anthropic accepts `eager_input_streaming` with `strict`.
- **Two agents deployed `c631843` about a second apart**, so `2a980572-549c-45ce-9a58-8210733fcc5a` is the same code. Before deploying, check that `HEAD` is the commit you mean to ship and that nobody else is working on the branch.
- **Seen once:** a live Quick search reply ended with a stray quotation mark. Look into it if it comes back.
- **Next:** broad requests can take over 20 seconds, so speed is the next thing to improve.
