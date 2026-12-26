/**
 * Daily job: score the 100 largest coins exactly as the crypto page would, and keep one measurement a week.
 * Runs in GitHub Actions (.github/workflows/scores.yml), which commits the result to the "data" branch:
 *   latest.json            today's scores, for the ranking page
 *   weekly/YYYY-MM-DD.json one measurement a week; what it says about a coin is never changed, for the score history
 *
 * It runs the site's own loader (src/coin-data.js), so a stored score is the one a visitor would have seen.
 * A coin whose sources did not all answer is left out rather than stored with a gap. No prices are kept.
 *
 * Usage: node scripts/measure-scores.mjs <data-dir> <defi.json>
 * GITHUB_TOKEN lifts GitHub's limit. COINS=5 measures only the first five (a trial: it never writes a weekly file).
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { categoryOf } from "../src/categories.js?v=__V__";
import { METHOD, isStableCategory } from "../src/engine.js?v=__V__";
import { isoDay, daysBetween, record } from "../src/score-history.js?v=__V__";
import { skipCoin } from "./fetch-backtest.mjs";

const SIZE = 100, KEEP = 130; // a coin already followed stays until it leaves the first 130, so the ones near the edge don't come and go
const GAP_MS = Number(process.env.CG_GAP_MS) || 7000, STOP = Date.now() + 75 * 60_000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const readJson = (f) => JSON.parse(readFileSync(f, "utf8"));

/** Stable coins that the name doesn't give away: a price that hasn't moved in a week, a month or a year. */
const still = (r) => ["7d", "30d", "1y"].every((k) => { const v = r[`price_change_percentage_${k}_in_currency`]; return typeof v !== "number" || Math.abs(v) < 2.5; });
/** The coins that may be measured, largest first. Which of them are stable or tokenised assets shows only once they load. */
export const candidates = (rows) => rows.filter((r) => r && r.id && r.market_cap > 0 && !skipCoin(r) && !still(r)).slice(0, KEEP);
/** Whether to measure the next candidate: until there are 100, and after that only coins already followed. */
export const wanted = (row, taken, followed, size = SIZE) => taken < size || followed.has(row.id);
/** CoinGecko's categories for things that aren't coins of their own: stablecoins, tokenised cash, bonds, gold or shares. */
export const notCoin = (categories) => categories.some((x) => isStableCategory(x) || /tokenized/i.test(x));
/** A week has passed since the last weekly file (or there is none). */
export const weekDue = (dates, today) => !dates.length || daysBetween(dates.at(-1), today) >= 7;
/** The weekly file after another run on its own day: coins the first run missed are added, the ones already there stay as they were. */
export const complete = (week, latest) => (week.method === latest.method ? { ...week, coins: { ...latest.coins, ...week.coins } } : week);
export const weeklyDates = (dir) => (existsSync(join(dir, "weekly")) ? readdirSync(join(dir, "weekly")).filter((f) => /^\d{4}-\d\d-\d\d\.json$/.test(f)).map((f) => f.slice(0, 10)).sort() : []);

async function main() {
  const [dir, defiFile] = process.argv.slice(2);
  if (!dir || !defiFile) throw new Error("Usage: node scripts/measure-scores.mjs <data-dir> <defi.json>");
  const defi = readFileSync(defiFile, "utf8"), realFetch = globalThis.fetch;
  if (!(Object.keys(JSON.parse(defi).coins || {}).length > 50)) throw new Error("no DeFi figures: scores would miss a factor");
  let gone = false; // the coin's GitHub link leads nowhere: that is an answer, not a busy source
  // The page's own code does the loading. Here it reads defi.json from disk, signs its GitHub calls, and waits while GitHub is still counting (202).
  globalThis.fetch = async (input, init = {}) => {
    const url = String(input);
    if (url.endsWith("/defi.json")) return new Response(defi, { headers: { "content-type": "application/json" } });
    const opts = { signal: AbortSignal.timeout(30_000), ...init };
    if (new URL(url).hostname !== "api.github.com") return realFetch(url, opts);
    if (process.env.GITHUB_TOKEN) opts.headers = { ...opts.headers, authorization: `Bearer ${process.env.GITHUB_TOKEN}` };
    for (let i = 0; ; i++) {
      const r = await realFetch(url, { ...opts, signal: AbortSignal.timeout(30_000) });
      if (r.status === 404 || r.status === 422) gone = true;
      if (r.status !== 202 || i >= 5) return r;
      await sleep(3000);
    }
  };
  const { topCoins, ApiError } = await import("../src/api.js?v=__V__");
  const { loadCoin } = await import("../src/coin-data.js?v=__V__");
  /** CoinGecko's free limit counts by the minute: wait it out. */
  const patient = async (run) => {
    for (let i = 0; ; i++) {
      try { return await run(); } catch (e) { if (i >= 3 || (e instanceof ApiError && e.kind === "not_found")) throw e; await sleep(65_000); }
    }
  };

  const latestFile = join(dir, "latest.json"), before = existsSync(latestFile) ? readJson(latestFile) : null;
  const trial = Number(process.env.COINS) || 0, size = trial || SIZE, followed = new Set(before && !trial ? Object.keys(before.coins) : []);
  const list = candidates(await patient(topCoins));
  if (list.length < size) throw new Error(`only ${list.length} coins listed`);

  const coins = {};
  /** Scores one coin; false when it is not a coin of its own. */
  const measure = async (row) => {
    gone = false;
    const { c, meta } = await patient(() => loadCoin(row.id, { row: () => row }));
    if (notCoin(c.categories)) { console.log(`  ${c.symbol}: skipped (a stable or tokenised asset)`); return false; }
    if (meta.ghStatus !== "ok" && meta.ghStatus !== "none" && !gone) throw new Error("GitHub did not answer");
    if (c.ghRepo && c.commits4w === null) throw new Error("GitHub is still counting commits");
    if (meta.sec && meta.sec.state === "error") throw new Error("the contract check did not answer");
    const cat = categoryOf(c.categories);
    coins[c.id] = { n: c.name, s: c.symbol, l: meta.logo, r: c.rank, mc: c.mcap === null ? null : Number(c.mcap.toPrecision(4)), cat: cat ? cat.key : null, ...record(c) };
    return true;
  };
  let taken = 0;
  const failed = [];
  for (const row of list) {
    if (!wanted(row, taken, followed, size)) continue;
    if (Date.now() > STOP) { console.log("Out of time"); break; }
    try { if (await measure(row)) taken++; } catch (e) { taken++; failed.push(row); console.log(`  ${row.symbol}: ${e.message}`); }
    await sleep(GAP_MS);
  }
  for (const row of failed) { // once more, for coins whose sources were busy
    if (Date.now() > STOP) break;
    try { await measure(row); } catch (e) { console.log(`  ${row.symbol}: left out (${e.message})`); }
    await sleep(GAP_MS);
  }
  const n = Object.keys(coins).length;
  if (n < size * 0.8) throw new Error(`only ${n} of ${size} coins measured: nothing is stored, the next run tries again`);

  const now = new Date(), today = isoDay(now), out = { v: 1, date: today, at: now.toISOString(), method: METHOD, coins };
  mkdirSync(join(dir, "weekly"), { recursive: true });
  writeFileSync(latestFile, JSON.stringify(out));
  const dates = weeklyDates(dir), due = !trial && weekDue(dates, today), weekFile = join(dir, "weekly", `${today}.json`);
  if (due) writeFileSync(weekFile, JSON.stringify(out));
  else if (!trial && dates.at(-1) === today) writeFileSync(weekFile, JSON.stringify(complete(readJson(weekFile), out)));
  console.log(`Measured ${n} coins${due ? ", kept as this week's measurement" : ""}`);
}

if (process.argv[1] && process.argv[1].endsWith("measure-scores.mjs")) main().catch((e) => { console.error("Measuring failed:", e.message); process.exit(1); });
