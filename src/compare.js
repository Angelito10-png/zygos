/** Comparing two assets: scores, what pulls the balance each way, and the figures worth putting next to each other. No DOM, no network. */
import * as E from "./engine.js?v=cef3f49";
import * as M from "./markets-engine.js?v=cef3f49";
import { t } from "./i18n.js?v=cef3f49";
import { stockByTicker, etfByTicker, isCommodity } from "./universe.js?v=cef3f49";

/** "coin", "stock", "etf" or "commodity". Tickers are upper case, CoinGecko ids lower case. */
export const kindOf = (id) => (stockByTicker(id) ? "stock" : isCommodity(id) ? "commodity" : etfByTicker(id) ? "etf" : "coin");

/** Only what can be a CoinGecko id or one of our tickers; anything else in the address is ignored. */
export const cleanId = (s) => { const v = String(s || "").trim(); return /^[\w.-]{1,80}$/.test(v) ? v : null; };

export const scoreOf = (kind, c, profile) => (kind === "coin" ? E : M).score(c, profile);
export const profilesOf = (kind) => (kind === "coin" ? E.PROFILES : M.KINDS[kind].profiles);

/** Below this difference the two totals are treated as level: smaller gaps come and go with a day's prices. */
export const LEVEL = 0.3;
export const leader = (ra, rb) => { if (ra.total === null || rb.total === null) return null; const d = Math.round((ra.total - rb.total) * 10) / 10; return Math.abs(d) < LEVEL ? null : d > 0 ? 0 : 1; };

/** The factors of two assets of the same kind side by side, heaviest for the profile first. */
export function factorPairs(ra, rb) {
  return ra.factors.map((a, i) => ({ key: a.key, name: a.name, what: a.what, weight: a.weight, a, b: rb.factors[i] })).sort((x, y) => (y.weight > 0) - (x.weight > 0) || y.weight - x.weight);
}

/** Names of the factors that tip the balance to each side: [towards a, towards b], strongest first. Near-ties (under half a point) are left out. */
export function pulls(pairs, max = 3) {
  const both = pairs.filter((p) => p.weight > 0 && p.a.score !== null && p.b.score !== null).map((p) => ({ name: p.name, gap: p.a.score - p.b.score, pull: (p.a.score - p.b.score) * p.weight }));
  const side = (s) => both.filter((x) => x.gap * s >= 0.5).sort((x, y) => (y.pull - x.pull) * s).slice(0, max).map((x) => x.name);
  return [side(1), side(-1)];
}

/** How far the balance leans, in degrees; positive when b is heavier (its side goes down). */
export const tilt = (ta, tb) => Math.max(-9, Math.min(9, (tb - ta) * 3));

const price = (v) => (v === null || v === undefined ? null : v >= 1 ? "$" + v.toLocaleString("en-US", { maximumFractionDigits: 2 }) : "$" + v.toPrecision(4));
const pct = (v) => (v === null || v === undefined ? null : E.fmtPct(v));
const big = (v) => (v === null || v === undefined ? null : E.fmtBig(v));
const fix = (v, d, suf = "") => (v === null || v === undefined ? null : v.toFixed(d) + suf);

const ROWS = {
  coin: (c) => [["m_price", price(c.price)], ["m_mcap", big(c.mcap)], ["m_vol", big(c.vol24)], ["m_30d", pct(c.ch30d)], ["m_1y", pct(c.ch1y)], ["m_ath", pct(c.athChange)], ["cp_circ", c.circ === null ? null : E.fmtNum(c.circ)], ["cp_max", c.max ? E.fmtNum(c.max) : t("i_uncapped")]],
  stock: (c) => [["mm_price", price(c.price)], ["mi_mcap", big(c.mcap)], ["mi_pe", fix(c.pe, 1)], ["mi_revenue", big(c.revenue)], ["mi_revGrowth", pct(c.revGrowth)], ["mi_netIncome", big(c.netIncome)], ["mi_netMargin", fix(c.netMargin, 1, "%")], ["mi_roe", fix(c.roe, 1, "%")], ["mi_debt", big(c.debt)], ["mi_yield", fix(c.yield, 2, "%")], ["mi_1y", pct(c.r1y)]],
  etf: (c) => [["mm_price", price(c.price)], ["mi_er", fix(c.er, 2, "%")], ["mi_aum", big(c.aum)], ["mi_holdings", c.holdings === null ? null : c.holdings.toLocaleString("en-US")], ["mi_top10", fix(c.top10, 0, "%")], ["mi_since", c.since === null ? null : String(c.since)], ["mi_yield", fix(c.yield, 2, "%")], ["mi_1y", pct(c.r1y)], ["mi_cagr5", pct(c.cagr5y)]],
  commodity: (c) => [["mm_price", price(c.price)], ["mi_commodity", c.metal ? t("mcm_" + c.metal) : null], ["mi_form", c.form ? t("mform_" + c.form) : null], ["mi_er", fix(c.er, 2, "%")], ["mi_aum", big(c.aum)], ["mi_since", c.since === null ? null : String(c.since)], ["mi_1y", pct(c.r1y)]],
};
/** What still compares when the two are different kinds of asset. */
const MIXED = (kind, c) => [["mm_price", price(c.price)], ["cp_size", big(kind === "coin" || kind === "stock" ? c.mcap : c.aum)], ["mi_1y", pct(kind === "coin" ? c.ch1y : c.r1y)], ["cp_cost", kind === "etf" || kind === "commodity" ? fix(c.er, 2, "%") : t("cp_noFee")], ["mi_since", kind === "coin" ? (c.genesis ? String(c.genesis.getFullYear()) : null) : c.since ? String(c.since) : null]];

/** [[label, a, b]]; a figure one side doesn't have is null, and rows neither side has are dropped. */
export function figures(ka, ca, kb, cb) {
  const [a, b] = ka === kb ? [ROWS[ka](ca), ROWS[kb](cb)] : [MIXED(ka, ca), MIXED(kb, cb)];
  return a.map(([key, v], i) => [t(key), v, b[i][1]]).filter(([, x, y]) => x !== null || y !== null);
}
