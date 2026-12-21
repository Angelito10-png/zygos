/**
 * Build step: general market news (crypto / stocks / economy) from free RSS feeds.
 * Deduplicates by normalized title. Writes market-news.json next to the site.
 *
 * Usage: node scripts/fetch-market-news.mjs <out.json>
 */
import { writeFileSync } from "node:fs";
import { parseRss } from "./news-lib.mjs";

const OUT = process.argv[2] || "market-news.json";
const UA = { "user-agent": "zygos-news/1.0 (+https://github.com/Angelito10-png/zygos)" };

const FEEDS = {
  crypto: [
    ["CoinDesk", "https://www.coindesk.com/arc/outboundfeeds/rss/"],
    ["Cointelegraph", "https://cointelegraph.com/rss"],
    ["Decrypt", "https://decrypt.co/feed"],
    ["CryptoSlate", "https://cryptoslate.com/feed/"],
  ],
  stocks: [
    ["MarketWatch", "https://feeds.marketwatch.com/marketwatch/topstories"],
    ["CNBC", "https://www.cnbc.com/id/100003114/device/rss/rss.html"],
    ["Seeking Alpha", "https://seekingalpha.com/feed.xml"],
  ],
  economy: [
    ["Federal Reserve", "https://www.federalreserve.gov/feeds/press_all.xml"],
    ["ECB", "https://www.ecb.europa.eu/rss/press.html"],
    ["Bloomberg Markets", "https://www.bloomberg.com/feeds/markets/news.rss"],
  ],
};

function normalizeTitle(title) {
  return String(title || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\b(breaking|update|live|just in|exclusive|watch)\b/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    .slice(0, 12)
    .join(" ");
}

function dedupe(items) {
  const seen = new Map();
  for (const item of items) {
    const key = normalizeTitle(item.title);
    if (!key) continue;
    const prev = seen.get(key);
    if (!prev || (item.published || "") > (prev.published || "")) {
      seen.set(key, item);
    }
  }
  return [...seen.values()].sort((a, b) => (b.published || "").localeCompare(a.published || ""));
}

async function get(url) {
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.text();
}

async function main() {
  const out = { crypto: [], stocks: [], economy: [], updated: new Date().toISOString() };
  for (const [cat, feeds] of Object.entries(FEEDS)) {
    const all = [];
    for (const [name, url] of feeds) {
      try {
        const items = parseRss(await get(url), name);
        all.push(...items);
        console.log(`${cat} / ${name}: ${items.length} items`);
      } catch (e) {
        console.warn(`${cat} / ${name} failed:`, e.message);
      }
    }
    out[cat] = dedupe(all).slice(0, 12);
  }
  writeFileSync(OUT, JSON.stringify(out, null, 2));
  console.log(`Wrote ${OUT}`);
}

if (process.argv[1] && process.argv[1].endsWith("fetch-market-news.mjs")) main().catch((e) => { console.error(e); process.exit(1); });
