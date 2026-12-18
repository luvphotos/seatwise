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

- **Live:** `7d2b07f` (`main`), with shared searches and open-caption hiding. Worker version `bc893c0d-7943-4be6-a187-da12fd6d0038`.
- **Active branch:** `claude/magical-fermi-v64onl`. It has everything in `main` plus the new Quick search, where Claude uses tools to pick results. Not live yet.
- **Next:** deploy the active branch when the owner says so, test it, then ask about merging it into `main`.
