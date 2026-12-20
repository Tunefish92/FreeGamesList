# Open items, newest last

## 1. Host FreeGamesList on GitHub instead of Unraid

**Status:** live at https://freegames.tunefishservers.net (2026-11-09), first scheduled run open · **Reported:** 2026-11-09

> Change everything in a way, it works on github, like its doing now.
> this is my repo: https://github.com/Tunefish92/FreeGamesList

The private Unraid install (Docker, `unraid/install-local.sh`) was dropped before it was ever run
on the server; the bundle in `/mnt/filesharing/unraid-share/freegameslist/` is obsolete.

**Plan**
- [x] Worker exports `public/data/<CC>-<lang>.json` + `status.json`, `--if-stale` for pushes
- [x] Static export, region/language chosen in the browser, CSP as meta tag, `BASE_PATH`
- [x] Workflow `publish.yml`: Actions cache for the database, worker, build, deploy to Pages
- [x] Tested locally: full update (30/30 lists), skip when fresh, build under `/FreeGamesList`,
      German/Austria and US/English guesses, fallback to "list is being built", actionlint clean
- [x] Push to GitHub, Settings → Pages → Source: GitHub Actions (set via API)
- [x] First workflow run: all stores answer GitHub's runners (30/30 lists, 0 failed, 68 s)
- [x] Second run (push) restores the database from the cache and skips fetching
- [x] Custom domain freegames.tunefishservers.net: Cloudflare CNAME → tunefish92.github.io
      (DNS only), Pages custom domain, HTTPS enforced; github.io forwards to it
- [ ] Delete the obsolete Unraid bundle from the share

**Done when** the site loads at its address with today's lists, and the next day's scheduled run
is green.

## 2. "Update and publish" sometimes fails in the Pages deploy step

**Status:** pushed 2026-11-28, waiting for a run whose first deploy try fails · **Reported:** 2026-11-28

> check why "Update and publish in Actions sometimes fails and fix it

**Cause (confirmed in the run logs, deleted with the run history on 2026-11-28):** 5 of the last 39 scheduled runs (2026-11-21 to 2026-11-27)
failed in "Publish to GitHub Pages": `actions/deploy-pages@v5` asked for the `github-pages`
artifact 0.3–0.4 s after its upload finished and got "Found 0 artifact(s)". The stores, the build
and the upload were fine every time; the site just kept the lists of the run before.

**Plan**
- [x] `publish.yml`: first deploy try may fail, second try 30 s later decides
- [x] Pushed 2026-11-28 (run green, first try worked, retry steps skipped)
- [ ] Watch the scheduled runs: a run whose first try fails must end green

**Done when** a run shows the "Found 0 artifact(s)" error in the first try and is green anyway.
