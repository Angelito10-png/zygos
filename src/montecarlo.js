/**
 * Monte Carlo simulation of a portfolio: thousands of random futures, then the bad, middle and
 * good outcomes. Pure functions, no DOM or network: used by the portfolio page and the tests.
 *
 * - Risk: each holding's volatility and the correlations between holdings come from its weekly
 *   returns. They are blended with typical values for its kind of asset, which count as one year
 *   of data, so one calm year isn't taken at face value and a holding without prices still counts.
 * - Growth: NOT taken from the past year, which says almost nothing about the next five. It is one
 *   assumed average return per asset class, which the visitor can change.
 * - Shocks: monthly. About one month in ten is "stormy", with swings 2.5 times as large for every
 *   holding at once. That gives fatter tails than a bell curve, and crashes that hit together.
 * - The mix is bought and held, without rebalancing, as in portfolioHistory.
 */
export const PATHS = 5000;
export const STORM = { p: 0.1, k: 2.5 };
/** How many weeks of data the typical values count for. */
export const PRIOR_WEEKS = 52;
const MIN_WEEKS = 26;

/**
 * Assumed average (arithmetic) return a year, %. Stocks, bonds, gold and commodities are rounded from
 * J.P. Morgan Asset Management's 2026 Long-Term Capital Market Assumptions (US dollars, Sep 2025).
 * Crypto has no accepted figure: 15% is our own cautious pick. Stablecoins pay nothing by themselves.
 */
export const DEFAULT_RATES = { equity: 8, bonds: 5, gold: 7, commodity: 6, crypto: 15, stable: 0 };

/* ---------------------------------------------------------------- typical values */

/** Large stablecoins by CoinGecko id, so they are still recognised when the market data didn't load. */
const STABLE_IDS = new Set(["tether", "usd-coin", "dai", "usds", "ethena-usde", "first-digital-usd", "paypal-usd", "true-usd"]);
export const riskClass = (h) => (h.stable || (h.kind === "crypto" && STABLE_IDS.has(h.id)) ? "stable" : h.kind === "crypto" ? "crypto" : h.assetClass || "equity");

/** Typical volatility a year (%) for this kind of asset. */
export function typicalVol(h) {
  switch (riskClass(h)) {
    case "stable": return 1;
    case "crypto": return h.id === "bitcoin" ? 55 : 70;
    case "bonds": return h.id === "TLT" ? 15 : 6;
    case "gold": return h.metal && h.metal !== "gold" ? 30 : 17;
    case "commodity": return h.metal === "oil" || h.metal === "gas" ? 40 : 18;
    default: return h.kind === "stock" ? 32 : ["sector", "thematic", "realestate"].includes(h.cat) ? 23 : 17;
  }
}

const CROSS = {
  "bonds|equity": 0.3, "equity|gold": 0.1, "commodity|equity": 0.45, "crypto|equity": 0.5,
  "bonds|gold": 0.4, "bonds|commodity": 0, "bonds|crypto": 0.15, "commodity|gold": 0.35, "crypto|gold": 0.05, "commodity|crypto": 0.05,
};
const WITHIN = { bonds: 0.8, gold: 0.8, commodity: 0.5, crypto: 0.75, stable: 0 };
/** Typical correlation between two different holdings. */
export function typicalCorr(a, b) {
  const x = riskClass(a), y = riskClass(b);
  if (x === "stable" || y === "stable") return 0;
  if (x !== y) return CROSS[[x, y].sort().join("|")];
  if (x === "equity") { const stocks = (a.kind === "stock") + (b.kind === "stock"); return stocks === 2 ? 0.4 : stocks === 1 ? 0.6 : 0.85; }
  if (a.metal && a.metal === b.metal) return 0.95; // two funds holding the same commodity
  return WITHIN[x];
}

/* ---------------------------------------------------------------- the risk model */

const mean = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length;
const hasSeries = (h) => !!(h.series && h.series.r && h.series.r.length >= MIN_WEEKS);

/** Measured correlation over shared weeks → { c, n } | null. */
function measuredCorr(a, b) {
  const m = new Map(b.weeks.map((w, i) => [w, b.r[i]])), xs = [], ys = [];
  a.weeks.forEach((w, i) => { if (m.has(w)) { xs.push(a.r[i]); ys.push(m.get(w)); } });
  if (xs.length < MIN_WEEKS) return null;
  const mx = mean(xs), my = mean(ys);
  let c = 0, vx = 0, vy = 0;
  xs.forEach((x, i) => { c += (x - mx) * (ys[i] - my); vx += (x - mx) ** 2; vy += (ys[i] - my) ** 2; });
  return vx && vy ? { c: c / Math.sqrt(vx * vy), n: xs.length } : null;
}

/** Lower-triangular L with L·Lᵀ = m, or null when m isn't positive definite. */
export function cholesky(m) {
  const n = m.length, L = Array.from({ length: n }, () => new Float64Array(n));
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) {
    let s = m[i][j];
    for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
    if (i === j) { if (s <= 1e-9) return null; L[i][i] = Math.sqrt(s); } else L[i][j] = s / L[j][j];
  }
  return L;
}

/**
 * items: [{ kind, id, value, assetClass, cat?, metal?, stable?, series? (weeklySeries) }]
 * → { assets: [{ item, cls, vol (% a year), weeks (of own prices, 0 = typical only) }], corr, chol } | null
 */
export function riskModel(items) {
  const hs = items.filter((h) => h && h.value > 0);
  if (!hs.length) return null;
  const assets = hs.map((h) => {
    const typical = typicalVol(h), weeks = hasSeries(h) ? h.series.r.length : 0;
    if (!weeks) return { item: h, cls: riskClass(h), vol: typical, weeks: 0 };
    const m = mean(h.series.r), yearly = (h.series.r.reduce((s, x) => s + (x - m) ** 2, 0) / (weeks - 1)) * 52 * 1e4;
    return { item: h, cls: riskClass(h), vol: Math.sqrt((weeks * yearly + PRIOR_WEEKS * typical ** 2) / (weeks + PRIOR_WEEKS)), weeks };
  });
  let corr = hs.map((a, i) => hs.map((b, j) => {
    if (i === j) return 1;
    const typical = typicalCorr(a, b), own = hasSeries(a) && hasSeries(b) ? measuredCorr(a.series, b.series) : null;
    return own ? (own.n * own.c + PRIOR_WEEKS * typical) / (own.n + PRIOR_WEEKS) : typical;
  }));
  // Correlations measured over different periods can contradict each other: pull them towards zero until they fit.
  let chol = cholesky(corr);
  while (!chol) { corr = corr.map((row, i) => row.map((c, j) => (i === j ? 1 : c * 0.97))); chol = cholesky(corr); }
  return { assets, corr, chol };
}

/* ---------------------------------------------------------------- the simulation */

/** Small seeded generator (mulberry32), so the same portfolio always gives the same answer. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Value at quantile q (0–1) of an ascending array, interpolated. */
export function quantile(sorted, q) {
  const x = (sorted.length - 1) * q, i = Math.floor(x), f = x - i;
  return f ? sorted[i] * (1 - f) + sorted[i + 1] * f : sorted[i];
}

/**
 * Run the simulation.
 * model: riskModel(); opts: years, rates (average % a year per class), paths, seed.
 * → { start, years, paths, bands: [{ m, p10, p25, p50, p75, p90 }] (m = months, from 0),
 *     end: { bad, mid, good, mean }, lossChance %, var95 % and cvar95 % (change from the start: the 5% point,
 *     and the average of the 5% worst), drop: { typical %, bad % } (largest fall from a peak, month by month) }
 */
export function simulatePortfolio(model, { years = 5, rates = DEFAULT_RATES, paths = PATHS, seed = 20261223 } = {}) {
  const { assets, chol } = model, n = assets.length, steps = Math.round(years * 12);
  const start = assets.reduce((s, a) => s + a.item.value, 0);
  const calm = 1 / Math.sqrt(1 - STORM.p + STORM.p * STORM.k ** 2); // keeps the overall variance unchanged
  const sd = assets.map((a) => (a.vol / 100 / Math.sqrt(12)) * calm);
  // Drift chosen so that the average growth of each holding is exactly its assumed return.
  const drift = assets.map((a, i) => Math.log(1 + (rates[a.cls] ?? DEFAULT_RATES[a.cls]) / 100) / 12
    - Math.log((1 - STORM.p) * Math.exp(sd[i] ** 2 / 2) + STORM.p * Math.exp((STORM.k * sd[i]) ** 2 / 2)));
  const rand = rng(seed);
  let spare = null;
  const normal = () => {
    if (spare !== null) { const s = spare; spare = null; return s; }
    const r = Math.sqrt(-2 * Math.log(1 - rand())), th = 2 * Math.PI * rand();
    spare = r * Math.sin(th);
    return r * Math.cos(th);
  };
  const byMonth = Array.from({ length: steps }, () => new Float64Array(paths));
  const drops = new Float64Array(paths), z = new Float64Array(n), v = new Float64Array(n);
  for (let p = 0; p < paths; p++) {
    for (let i = 0; i < n; i++) v[i] = assets[i].item.value;
    let peak = start, drop = 0;
    for (let m = 0; m < steps; m++) {
      const scale = rand() < STORM.p ? STORM.k : 1;
      for (let i = 0; i < n; i++) z[i] = normal();
      let total = 0;
      for (let i = 0; i < n; i++) {
        let s = 0;
        const L = chol[i];
        for (let k = 0; k <= i; k++) s += L[k] * z[k];
        v[i] *= Math.exp(drift[i] + sd[i] * scale * s);
        total += v[i];
      }
      byMonth[m][p] = total;
      if (total > peak) peak = total;
      else drop = Math.min(drop, total / peak - 1);
    }
    drops[p] = drop;
  }
  const bands = [{ m: 0, p10: start, p25: start, p50: start, p75: start, p90: start }];
  byMonth.forEach((xs, i) => { xs.sort(); bands.push({ m: i + 1, p10: quantile(xs, 0.1), p25: quantile(xs, 0.25), p50: quantile(xs, 0.5), p75: quantile(xs, 0.75), p90: quantile(xs, 0.9) }); });
  const last = byMonth[steps - 1], end = bands[steps];
  const worst = last.subarray(0, Math.max(1, Math.round(paths * 0.05)));
  drops.sort();
  const change = (x) => (x / start - 1) * 100;
  return {
    start, years, paths, bands,
    end: { bad: end.p10, mid: end.p50, good: end.p90, mean: mean(last) },
    lossChance: (last.filter((x) => x < start).length / paths) * 100,
    var95: change(quantile(last, 0.05)), cvar95: change(mean(worst)),
    drop: { typical: quantile(drops, 0.5) * 100, bad: quantile(drops, 0.1) * 100 },
  };
}
