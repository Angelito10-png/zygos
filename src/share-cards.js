/**
 * The scores that have a ready picture for link previews. scripts/build-share.mjs draws them at every deploy and writes
 * one small page for each: X, LinkedIn, WhatsApp and the rest show its picture by themselves, and people are taken to the score.
 */
export const COINS = ["bitcoin", "ethereum", "ripple", "binancecoin", "solana", "tron", "dogecoin", "cardano", "chainlink", "avalanche-2", "stellar", "sui", "bitcoin-cash", "hedera-hashgraph", "litecoin", "the-open-network", "shiba-inu", "polkadot", "uniswap", "aave", "near", "pepe", "internet-computer", "arbitrum", "cosmos", "render-token", "monero", "ethereum-classic", "algorand", "hyperliquid"];
export const TICKERS = ["AAPL", "MSFT", "NVDA", "AMZN", "GOOGL", "META", "TSLA", "JPM", "V", "KO", "MCD", "JNJ", "NFLX", "DIS", "AMD", "NKE", "WMT", "XOM", "VOO", "SPY", "QQQ", "VT", "GLD"];
export const LANGS = ["en", "el"];

/** The name of a score's card: coin-ethereum-longterm, asset-AAPL-defensive. */
export const cardKey = (type, id, profile) => `${type}-${id}-${profile}`;
/** Its page, from the site's root. */
export const cardPath = (key, lang) => `s/${lang}/${key}.html`;

/** Where people go from a card's page: the score itself. null when the address isn't one of ours. */
export function target(path) {
  const m = /\/s\/(en|el)\/(coin|asset)-([\w.-]+)-(aggressive|defensive|longterm)(?:\.html)?$/.exec(path);
  if (!m) return null;
  const [, lang, type, id, profile] = m;
  const q = new URLSearchParams({ [type === "coin" ? "coin" : "t"]: id, profile });
  if (lang !== "en") q.set("lang", lang);
  return `/${type === "coin" ? "crypto" : "markets"}.html?${q}`;
}

/**
 * The link to share for the score on screen, or null when there is no ready picture or it shows another score by now.
 * index: s/index.json, { made, scores: { key: score } }. The day in the link makes X read the page again instead of showing an older picture.
 */
export function cardLink(index, key, score, lang, base) {
  const ready = index && key ? index.scores[key] : undefined;
  if (typeof ready !== "number" || Math.abs(ready - score) > 0.3) return null;
  return new URL(`${cardPath(key, lang)}?d=${index.made.slice(0, 10).replaceAll("-", "")}`, base).href;
}
