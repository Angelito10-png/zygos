/**
 * Score history: what a coin scored on each weekly measurement, and why it moved since.
 * Pure functions, no DOM or network: used by the daily job, the build, the pages and the tests.
 *
 * A record is what one measurement keeps of a coin:
 *   t  the three published totals, in PROFILE_KEYS order
 *   f  the eight factor scores (0-10, or null), in the engine's factor order
 *   i  the few indicators that explain a move (percentages, ratios and counts; never a price)
 */
import { FACTORS, PROFILES, score } from "./engine.js?v=cef3f49";

export const PROFILE_KEYS = ["aggressive", "defensive", "longterm"];
export const DAY = 864e5;
const KEYS = FACTORS.map((F) => F.key);
const ok = (v) => typeof v === "number" && isFinite(v);
const sig = (v) => (ok(v) ? Number(v.toPrecision(4)) : undefined); // undefined is left out of the JSON
const r2 = (v) => Math.round(v * 100) / 100;

export const isoDay = (d) => new Date(d).toISOString().slice(0, 10);
export const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);

/** The indicators behind a normalised coin's factor scores. */
function indicators(c) {
  const cap = c.max || c.total, d = c.defi, fees = d ? d.fees1y ?? (ok(d.fees30d) ? d.fees30d * 12 : null) : null;
  return Object.fromEntries(Object.entries({
    rank: c.rank, to: ok(c.vol24) && c.mcap ? (c.vol24 / c.mcap) * 100 : null,
    fl: c.circ && cap ? Math.min(1, c.circ / cap) * 100 : null, fdv: c.fdv && c.mcap ? c.fdv / c.mcap : null,
    w: c.ch7d, m: c.ch30d, y: c.ch1y, ath: c.athChange,
    rg: c.high24 && c.low24 && c.price ? ((c.high24 - c.low24) / c.price) * 100 : null,
    cm: c.commits4w, ct: c.contributors, push: c.daysSincePush, watch: c.watchlist, sent: c.sentimentUp,
    pf: fees > 0 && c.mcap ? c.mcap / fees : null, tvl: d ? d.tvl : null,
  }).map(([k, v]) => [k, sig(v)]).filter(([, v]) => v !== undefined));
}

/** What a measurement keeps of a normalised coin. */
export function record(c) {
  const runs = PROFILE_KEYS.map((k) => score(c, k));
  return { t: runs.map((r) => r.total), f: runs[0].factors.map((x) => (x.score === null ? null : r2(x.score))), i: indicators(c) };
}

/** Per factor: the indicators worth naming, most telling first, and which way each one pulls the factor (0: smaller moves are better). */
const DRIVERS = {
  size: [["rank", -1], ["to", 1]], tokenomics: [["fl", 1], ["fdv", -1]], momentum: [["m", 1], ["y", 1], ["w", 1]],
  stability: [["ath", 1], ["rg", -1], ["w", 0]], development: [["cm", 1], ["ct", 1], ["push", -1]], maturity: [],
  community: [["watch", 1], ["sent", 1]], usage: [["pf", -1], ["tvl", 1]],
};
/** Up to two indicators that moved the same way as the factor: [{ k, from, to }]. */
function drivers(key, up, a, b) {
  return DRIVERS[key].filter(([k, dir]) => {
    if (!ok(a[k]) || !ok(b[k]) || a[k] === b[k]) return false;
    const better = dir === 0 ? Math.abs(b[k]) < Math.abs(a[k]) : (b[k] - a[k]) * dir > 0;
    return better === up;
  }).slice(0, 2).map(([k]) => ({ k, from: a[k], to: b[k] }));
}

/** The score a set of factors gives before any safety limit. */
const plain = (f, w, use) => {
  const on = KEYS.map((k, i) => [f[i], w[k], i]).filter(([s, x, i]) => s !== null && x > 0 && (!use || use.has(i)));
  const sum = on.reduce((s, [, x]) => s + x, 0);
  return sum ? 1 + (0.9 * on.reduce((s, [v, x]) => s + v * x, 0)) / sum : 1;
};

/**
 * Why a coin's score for one profile moved from record a to record b.
 * → { from, to, delta, parts: [{ key, d, from, to, why }], data: { d, gained, lost } | null, limit: points | null }
 * parts are score points and only cover factors both records have, biggest first. A factor that only one of them has
 * shifts the average without anything happening to the coin, so that goes to `data`; `limit` is what a safety limit did.
 */
export function explain(a, b, profileKey) {
  const p = PROFILE_KEYS.indexOf(profileKey), w = PROFILES[profileKey].weights;
  const both = new Set(KEYS.map((_, i) => i).filter((i) => w[KEYS[i]] > 0 && a.f[i] !== null && b.f[i] !== null));
  const sum = [...both].reduce((s, i) => s + w[KEYS[i]], 0);
  const parts = [...both].map((i) => {
    const d = (0.9 * w[KEYS[i]] * (b.f[i] - a.f[i])) / sum;
    return { key: KEYS[i], d, from: a.f[i], to: b.f[i], why: drivers(KEYS[i], d > 0, a.i || {}, b.i || {}) };
  }).filter((x) => Math.abs(x.d) >= 0.045).sort((x, y) => Math.abs(y.d) - Math.abs(x.d));
  const only = (x, y) => KEYS.filter((k, i) => w[k] > 0 && x.f[i] !== null && y.f[i] === null);
  const gained = only(b, a), lost = only(a, b);
  const [pa, pb] = [plain(a.f, w), plain(b.f, w)];
  const dataD = pb - plain(b.f, w, both) - (pa - plain(a.f, w, both));
  const held = [a.t[p] - pa, b.t[p] - pb].map((x) => (x < -0.06 ? x : 0)); // more than rounding: a limit held the score down
  const limit = held[1] - held[0];
  return { from: a.t[p], to: b.t[p], delta: Math.round((b.t[p] - a.t[p]) * 10) / 10, parts, data: gained.length || lost.length ? { d: dataD, gained, lost } : null, limit: Math.abs(limit) >= 0.05 ? limit : null };
}

/**
 * The points a visitor can compare with, for `today` (YYYY-MM-DD): about a week ago, a month ago, and the first one.
 * A point counts as "a week" from 5 days on; before there is one, the first point stands in. Points measured with
 * another scoring method are left out: a change of rules is not a change in the coin.
 */
export function ranges(points, today, method) {
  const same = points.filter((x) => x.m === method && daysBetween(x.d, today) >= 0);
  if (!same.length) return [];
  const back = (n) => same.filter((x) => daysBetween(x.d, today) >= n).at(-1);
  const out = [{ key: "week", point: back(5) || same[0] }];
  const month = back(26);
  if (month && month !== out[0].point) out.push({ key: "month", point: month });
  if (!out.some((x) => x.point === same[0])) out.push({ key: "start", point: same[0] });
  return out;
}

/**
 * Filter and sort the ranking. rows: ranking.json's coins; opts: { profile, cat, top, q, sort, dir }.
 * → [{ ...row, pos, score, change }], where pos is the place by score for that profile among all coins, equal scores sharing it.
 */
export function rankTable(rows, { profile, cat = "", top = 0, q = "", sort = "score", dir = -1 }) {
  const p = PROFILE_KEYS.indexOf(profile), text = q.trim().toLowerCase();
  const all = rows.map((x) => ({ ...x, score: x.t[p], change: x.p ? Math.round((x.t[p] - x.p.t[p]) * 10) / 10 : null }));
  all.sort((a, b) => b.score - a.score || a.r - b.r);
  all.forEach((x, i) => { x.pos = i && all[i - 1].score === x.score ? all[i - 1].pos : i + 1; });
  const bySize = [...all].sort((a, b) => a.r - b.r), large = top ? new Set(bySize.slice(0, top).map((x) => x.id)) : null;
  const val = { score: (x) => x.score, change: (x) => x.change, mcap: (x) => x.mc, month: (x) => x.i.m ?? null }[sort] || ((x) => x.score);
  return all.filter((x) => (!cat || x.cat === cat) && (!large || large.has(x.id)) && (!text || x.n.toLowerCase().includes(text) || x.s.toLowerCase().includes(text)))
    .sort((a, b) => { const [x, y] = [val(a), val(b)]; return x === null || y === null ? (x === null) - (y === null) : (x - y) * dir || a.pos - b.pos || a.r - b.r; });
}
