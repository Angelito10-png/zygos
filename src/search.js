/** One search over coins, US stocks and ETFs for the home page. Pure functions, no network. */
import { STOCKS, ETFS } from "./universe.js?v=cef3f49";

/** Lower case without accents, so "χρυσός" and "χρυσος" are the same word. */
export const fold = (s) => String(s || "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ς/g, "σ");

/** Everyday names that aren't in the official ones: ticker → words. */
const ALIASES = { GLD: ["gold", "χρυσός"], SLV: ["silver", "ασήμι"], CPER: ["copper", "χαλκός"], USO: ["oil", "πετρέλαιο"], GOOGL: ["google"], META: ["facebook", "instagram"] };

const FIXED = [
  ...STOCKS.map(([sym, name]) => ({ type: "stock", id: sym, sym, name })),
  ...ETFS.map((e) => ({ type: "etf", id: e.t, sym: e.t, name: e.name })),
].map((x) => ({ ...x, alias: (ALIASES[x.sym] || []).map(fold) }));

/** CoinGecko market rows → searchable items. */
export const coinItems = (rows) => (rows || []).map((r) => ({ type: "coin", id: r.id, sym: String(r.symbol || "").toUpperCase(), name: r.name || r.id }));

/** How well an item matches a folded query: 0 is exact, higher is weaker, null is no match. */
function rank(x, q) {
  const sym = fold(x.sym), name = fold(x.name), alias = x.alias || [];
  if (sym === q || name === q || alias.includes(q)) return 0;
  if (name.startsWith(q) || alias.some((a) => a.startsWith(q))) return 1;
  if (sym.startsWith(q)) return 2;
  if (name.split(/[\s\-&.]+/).some((w) => w.startsWith(q))) return 3;
  return q.length >= 3 && name.includes(q) ? 4 : null;
}

/** Best matches first. Within a rank, list order decides: coins by market cap, stocks and funds as listed. */
export function findAssets(query, coins = [], max = 7) {
  const q = fold(query);
  if (!q) return [];
  const hits = [];
  for (const list of [coins, FIXED]) list.forEach((x, i) => { const r = rank(x, q); if (r !== null) hits.push({ x, r, i }); });
  return hits.sort((a, b) => a.r - b.r || a.i - b.i).slice(0, max).map((h) => h.x);
}

/** The page and its parameters for one result. */
export const assetPage = (x) => (x.type === "coin" ? ["crypto.html", { coin: x.id }] : ["markets.html", { t: x.id }]);
