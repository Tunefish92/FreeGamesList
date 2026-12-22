@AGENTS.md

# FreeGamesList

List of all free PC games (giveaways, free-to-play, free DLC) from Steam, Epic, GOG and more.
Public repo Tunefish92/FreeGamesList, hosted on GitHub Pages; no server, no Docker.

## Stack and layout

- Next.js 16 static export (`output: "export"` → `out/`), React 19, Tailwind 4, TypeScript
- `src/worker/` – the only code that calls the store APIs: fetches, stores per-source results and
  finished lists in SQLite (`node:sqlite`, `data/freegames.db`), then exports every list to
  `public/data/<CC>-<lang>.json` + `status.json` (`export.ts`)
- `src/components/GamesApp.tsx` – picks region/language in the browser (?cc= / ?lang=, else
  `navigator.languages`) and fetches the matching JSON; the HTML is the same for everyone
- `src/lib/sources/` – one fetcher per store
- `.github/workflows/publish.yml` – twice a day (06/18 CET = 05/17 UTC) + push to main + manual: restore the database
  from the Actions cache, run the worker, build, deploy to Pages. Hourly check (`23 * * * *`,
  `--if-due`): fetches and publishes only when a stored giveaway started or ended since the last
  update; otherwise it stops after the worker (scheduled runs were 6–7 h late in Dec 2026)

## Commands

```bash
npm run update                   # fetch all stores, write public/data (1–2 min, real network)
npm run update -- --if-stale     # only when the last good update is > 5 h old
npm run dev                      # http://localhost:3000, reads public/data
PAGES_BASE_PATH=/FreeGamesList npm run build   # static site in out/, as on github.io
```

`node_modules/.bin/*` are broken copies in this checkout (`Cannot find module '../lib/tsc.js'`):
call tools directly, e.g. `node node_modules/typescript/bin/tsc --noEmit -p .`,
`node node_modules/eslint/bin/eslint.js`, `node node_modules/next/dist/bin/next build`.
`next build` stops with `SecurityFatalError` when the installed Next.js has a known advisory
(it also breaks the publish run): upgrade `next` and `eslint-config-next` together.
After deleting a route, `rm -rf .next` (stale generated types break `tsc`).

## Rules

- No server features: no API routes, `headers()`, cookies, server actions, rewrites or `next/image`
  optimisation; everything dynamic happens in the browser. Security headers can't be set on
  Pages; the CSP is a `<meta>` tag in `layout.tsx`.
- Every path the code builds by hand (fetch, `<img src>`) gets `BASE_PATH` from `src/lib/basePath.ts`:
  the site lives under `/FreeGamesList` on github.io and at `/` on a custom domain
  (`actions/configure-pages` → `PAGES_BASE_PATH` → `basePath`). Test builds with
  `PAGES_BASE_PATH=/FreeGamesList` and serve `out/` under that prefix.
- Epic's free-games feed differs per country (`country=`): on 2026-12-20 it was empty for DE while
  AT, CH, US had Graveyard Keeper. Before calling a missing giveaway a bug, query the feed for that
  country and compare `public/data/<CC>-<lang>.json`.
- The browser drops ended giveaways itself (`withoutExpired` in `GamesApp`): lists are up to a day old.
- UI text only through `src/lib/i18n.ts` (`de` and `en`; `en` is typed `typeof de`, keys must match).
- The footer's transparency note (`footer.note`: hobby project, no money, no tracking, GitHub Pages
  and store servers see the IP, CheapShark redirect, AI, voluntary PayPal tip at paypal.me/tunefish92)
  must stay true: when the site starts storing something in the browser, loading from a new outside
  server, showing ads or adding affiliate links, update the note in both languages and the README's
  Privacy section in the same change. The footer's author link opens the repo (the user's wish).
- New worker setting: read it with a default in the worker, add it to the workflow's `env:` only if
  it differs from the default, and to the README settings table.
- Screenshots/visual checks: Chromium in `~/.cache/ms-playwright/chromium-*/chrome-linux64/chrome` (newest build; the number changes with Playwright updates)
  (`--headless=new --virtual-time-budget=15000 --dump-dom|--screenshot`, `--lang=de-AT` for the
  region guess); the mobile_audit script captures the spinner before the list arrives.

## Memory

- Open work: `docs/todo.md`. Lasting rules: this file. Corrections, decisions and state of work: project memory `~/.claude/memory/projects/FreeGamesList/`.
- Shared for every repo: `~/.claude/CLAUDE.md`, global memory `~/.claude/memory/global/`, shared skills `~/.claude/skills/` (all from the `_Skills/` base; see its README). Project memory is Claude's auto memory, pointed there by `autoMemoryDirectory` in the git-ignored `.claude/settings.local.json`.
- After every task: run `/memory-update`.
