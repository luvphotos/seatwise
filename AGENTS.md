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

Updated 2026-12-18. Replace this section when it changes; Git keeps the history.

- **Live:** `717a7f7` from `claude/magical-fermi-v64onl`, Worker version `2b913a68-d30a-4610-8ce2-b45f16adf109`. It has everything in `main` plus the new Quick search, where Claude uses tools to pick results.
- **Tested live:** "2 seats together in the center tonight" went through both status steps, showed three picks, and the first card opened its seat map on the picked seats.
- **To roll back:** the previous Worker version is `bc893c0d-7943-4be6-a187-da12fd6d0038` (`7d2b07f`). Ask the owner first.
- **Active branch:** `claude/magical-fermi-v64onl`. Not merged into `main` yet, so `main` is behind the live site.
- **Not live yet:** Quick search now treats the manual filters as hints, searches every movie by place, dates, time and format, lets Claude choose its own seats (the app verifies them), keeps open captions hidden, and writes 12-hour times. Tests pass, and the browser side worked on real listings with scripted replies. **The new instructions have not been tried with the real model.**
- **Why the live version fails:** "2 tickets near Dix Hills, Dolby Cinema, after 12 PM, Saturday or Sunday" repeated Friday's search until it ran out of steps. The date fields were optional, so Claude kept leaving them out. Every tool field is now required.
- **Known problem:** with a long movie title, **Clear chat** is pushed outside the Quick search panel once **Undo** appears (seen at a 1024 px wide window). The owner asked for no UI changes in this work, so leave it unless asked.
- **Next:** try real requests locally with an Anthropic key in `.dev.vars` (the owner adds it), then deploy when the owner says so.
