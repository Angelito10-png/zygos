/**
 * Build compare/<a>-vs-<b>.html (English) and compare/el/<a>-vs-<b>.html (Greek) from compare.html.
 * Usage: node scripts/build-compare.mjs <site-dir>   ("." builds a local preview)
 * The figures come from one CoinGecko call. If that fails, the pages are built without them.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { renderPair, withLinks } from "./compare-lib.mjs";
import { PAIRS, ASSETS, pairPath } from "../src/compare-pairs.js?v=__V__";

const out = process.argv[2];
if (!out) { console.error("Usage: node scripts/build-compare.mjs <site-dir>"); process.exit(1); }
const template = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "compare.html"), "utf8");

async function coinRows() {
  try {
    const r = await fetch(`https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=${Object.keys(ASSETS).join(",")}&sparkline=false&price_change_percentage=7d,30d,1y`, { signal: AbortSignal.timeout(20_000) });
    if (!r.ok) throw new Error(`CoinGecko answered ${r.status}`);
    return Object.fromEntries((await r.json()).map((x) => [x.id, x]));
  } catch (e) { console.warn("No coin figures this run:", e.message); return {}; }
}

const coins = await coinRows();
const today = new Date().toISOString().slice(0, 10);
mkdirSync(join(out, "compare", "el"), { recursive: true });
for (const pair of PAIRS) for (const lang of ["en", "el"]) writeFileSync(join(out, pairPath(pair, lang)), renderPair(template, pair, lang, coins, today));
const main = join(out, "compare.html"), page = readFileSync(main, "utf8");
if (page.includes('id="popular"></div>') && out !== ".") writeFileSync(main, withLinks(page));
console.log(`Comparisons: ${PAIRS.length} pairs in 2 languages, figures for ${Object.keys(coins).length} coins`);
