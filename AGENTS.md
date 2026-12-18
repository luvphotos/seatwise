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

- **Live:** `c631843` from `claude/magical-fermi-v64onl`, Worker version `47ad627f-73eb-478c-8cda-9b2d609fadda`. Includes streaming Quick search, the resizable chat and personalized share cards. New links include a public preview query alongside the filter fragment. Run `npm ci` for the Inter artwork build dependencies.
- **Verified:** All 114 tests passed. On the live site Share produced movie-specific metadata and a 1200 × 630 PNG. Quick search had one network error, then successfully returned two adjacent seats at Regal Times Square on retry. The result card opened its seat map. Messages itself was not tested.
- **Not tested live:** asking for open captions, and a split group that has a match (the one tried, five people in IMAX, was sold out).
- **To roll back:** `2b913a68-d30a-4610-8ce2-b45f16adf109` (`717a7f7`) is the version before the rebuild. Ask the owner first.
- **Active branch:** `claude/magical-fermi-v64onl`. Not merged into `main` yet, so `main` is behind the live site.
- **Keep every tool field required** in `worker/assistant.ts`. When the dates were optional, Claude kept leaving them out and repeated the same search.
- **Not deployed yet:** the new Quick search interface on the active branch. Replies stream in with the real steps listed, the chat can be resized on a computer, and Quick search results use the regular results board and toolbar. It was tried in a local browser with real listings and scripted Claude replies.
- **Check first after deploying it:** the reply should appear gradually. The Worker asks for `eager_input_streaming` on `show_results` together with `strict`, which hasn't been tried against the real API. If it is refused, the Worker retries without it and the reply arrives in one piece.
- **Next:** deploy the new interface when the owner says so, then ask about merging into `main`. Broad requests take over 20 seconds, so speed is the next thing to improve.
