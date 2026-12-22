import { appendFileSync } from "node:fs";
import { getAllSnapshots, getLastSuccessfulRun, markInterruptedRuns } from "../lib/db";
import type { GamesPayload } from "../lib/types";
import { exportSnapshots } from "./export";
import { runUpdate } from "./update";

/**
 * One worker run, as the GitHub Actions job (.github/workflows/publish.yml) uses it:
 *   node worker.mjs              → fetch all stores now, then export the lists
 *   node worker.mjs --if-stale   → fetch only when the last good update is older than STALE_AFTER_H
 *                                  (a push that only changes the site doesn't refetch everything)
 *   node worker.mjs --if-due     → fetch only when a giveaway in the stored lists started or ended
 *                                  since the last good update (the hourly check run; Epic switches
 *                                  its daily giveaway at a fixed hour, between the full runs)
 * Afterwards every stored list is written to OUT_DIR (default public/data) for the static build.
 *
 * On GitHub Actions it writes `fetched=true|false` to GITHUB_OUTPUT, so the workflow can skip
 * building and publishing when nothing was fetched.
 *
 * Exit code: 0 when the update succeeded or wasn't needed, 1 when it failed or some stores still
 * failed after the retries (the stored lists are exported anyway), 2 when there is no list at all.
 */
const OUT_DIR = process.env.OUT_DIR ?? "public/data";
/** A push refetches when the last good update is older than this (runs are 12 hours apart; e.g. one failed). */
const STALE_AFTER_H = Number(process.env.STALE_AFTER_H ?? 5);

/** Prints a line with a timestamp, like the update log. */
function log(message: string) {
  console.log(`[${new Date().toISOString()}] ${message}`);
}

/** Hours since the last successful update; Infinity when there was none. */
function hoursSinceLastSuccess(): number {
  const last = getLastSuccessfulRun();
  return last ? (Date.now() - new Date(last.startedAt).getTime()) / 3_600_000 : Infinity;
}

/**
 * True when a giveaway in the stored lists ended, or an upcoming one started, after `since`
 * (an ISO time) and before now: the lists on the site are then out of date.
 */
function giveawayChangedSince(since: string): boolean {
  const from = new Date(since).getTime();
  const now = Date.now();
  for (const row of getAllSnapshots()) {
    const payload = JSON.parse(row.payload) as GamesPayload;
    for (const game of payload.games) {
      if (game.offer !== "giveaway") {
        continue;
      }
      const boundary = game.upcoming ? game.startDate : game.endDate;
      const at = boundary ? new Date(boundary).getTime() : NaN;
      if (at > from && at <= now) {
        return true;
      }
    }
  }
  return false;
}

/** Tells the GitHub Actions workflow whether this run fetched the stores (no-op elsewhere). */
function reportFetched(fetched: boolean) {
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `fetched=${fetched}\n`);
  }
}

/** Runs the update when needed, exports the lists and sets the exit code. */
async function main() {
  markInterruptedRuns();

  let ok = true;
  let fetched = false;
  const ageH = hoursSinceLastSuccess();
  const last = getLastSuccessfulRun();
  if (process.argv.includes("--if-stale") && ageH <= STALE_AFTER_H) {
    log(`Last successful update is ${ageH.toFixed(1)}h old — no update needed`);
  } else if (process.argv.includes("--if-due") && last && !giveawayChangedSince(last.startedAt)) {
    log(`No giveaway started or ended since the last update (${last.startedAt}) — no update needed`);
  } else {
    fetched = true;
    ok = await runUpdate();
  }
  reportFetched(fetched);

  const count = exportSnapshots(OUT_DIR);
  log(`Exported ${count} game list(s) to ${OUT_DIR}`);
  if (count === 0) {
    process.exit(2);
  }
  process.exit(ok ? 0 : 1);
}

void main();
