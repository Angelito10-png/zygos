import { test } from "node:test";
import assert from "node:assert/strict";
import { riskModel, simulatePortfolio, cholesky, typicalVol, typicalCorr, riskClass, quantile, rng, DEFAULT_RATES, PATHS } from "../src/montecarlo.js?v=__V__";
import { RISK_KEYS } from "../src/i18n-risk.js?v=__V__";

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ""} ${a} ≈ ${b} (±${tol})`);
const stock = (id, value, extra = {}) => ({ kind: "stock", id, symbol: id, value, assetClass: "equity", ...extra });
const etf = (id, value, extra = {}) => ({ kind: "etf", id, symbol: id, value, assetClass: "equity", cat: "us_broad", ...extra });
const coin = (id, value, extra = {}) => ({ kind: "crypto", id, symbol: id, value, assetClass: "crypto", ...extra });
/** Weekly log returns alternating ±x, or any list. */
const series = (r) => ({ end: r.length, weeks: r.map((_, i) => i + 1), r });

test("Monte Carlo text exists in English and Greek with the same parameters", () => {
  const { en, el } = RISK_KEYS;
  assert.deepEqual(Object.keys(en).sort(), Object.keys(el).sort());
  for (const k of Object.keys(en)) { assert.equal(typeof en[k], typeof el[k], k); if (typeof en[k] === "function") assert.equal(en[k].length, el[k].length, k); }
});

test("average growth equals the assumed return, whatever the volatility", () => {
  const stocks = simulatePortfolio(riskModel([etf("VTI", 10000)]), { years: 5, paths: 40000 });
  near(stocks.end.mean / 10000, 1.08 ** 5, 0.02, "stocks");
  const btc = simulatePortfolio(riskModel([coin("bitcoin", 10000)]), { years: 1, paths: 40000 });
  near(btc.end.mean / 10000, 1.15, 0.03, "crypto");
});

test("yearly volatility of the simulated returns matches the model, with fatter tails than a bell curve", () => {
  const m = riskModel([etf("VTI", 100)]);
  const s = simulatePortfolio(m, { years: 1, paths: 40000 });
  // over a year the shocks nearly add up to a bell curve: 10% and 90% points sit 1.28 standard deviations away
  const p = s.bands[12];
  near(Math.log(p.p90 / p.p10) / (2 * 1.2816), 0.17, 0.008);
  const month = s.bands[1];
  assert.ok(Math.log(month.p90 / month.p10) / (2 * 1.2816) < 0.17 / Math.sqrt(12), "one month: calmer middle, because storms hold part of the variance");
});

test("same portfolio, same answer; scenarios are ordered and start from today's value", () => {
  const m = riskModel([etf("VTI", 6000), coin("bitcoin", 4000)]);
  const a = simulatePortfolio(m, { years: 3 }), b = simulatePortfolio(m, { years: 3 });
  assert.deepEqual(a, b);
  assert.equal(a.paths, PATHS); assert.equal(a.start, 10000); assert.equal(a.bands.length, 37); assert.equal(a.bands[0].p10, 10000);
  for (const x of a.bands) assert.ok(x.p10 <= x.p25 && x.p25 <= x.p50 && x.p50 <= x.p75 && x.p75 <= x.p90);
  assert.ok(a.cvar95 < a.var95 && a.var95 < (a.end.bad / a.start - 1) * 100, "the worst cases are worse than the bad scenario");
  assert.ok(a.drop.bad < a.drop.typical && a.drop.typical < 0);
  assert.ok(a.lossChance > 0 && a.lossChance < 100);
});

test("diversification narrows the range; more crypto widens it", () => {
  const spread = (items) => { const s = simulatePortfolio(riskModel(items), { years: 5, rates: { equity: 0, bonds: 0, crypto: 0 } }); return s.end.good - s.end.bad; };
  const one = spread([stock("AAPL", 10000)]), four = spread(["AAPL", "JNJ", "XOM", "JPM"].map((x) => stock(x, 2500)));
  assert.ok(four < one * 0.85);
  const mix = (c) => spread([etf("VTI", 10000 - c), coin("bitcoin", c)]);
  assert.ok(mix(5000) > mix(1000));
});

test("own prices are blended with the typical value; one year counts for half", () => {
  const x = 0.02, year = series(Array.from({ length: 52 }, (_, i) => (i % 2 ? x : -x)));
  const own = Math.sqrt((52 * x * x) / 51 * 52) * 100;
  const [a] = riskModel([coin("bitcoin", 1, { series: year })]).assets;
  near(a.vol, Math.sqrt((own ** 2 + 55 ** 2) / 2), 1e-9);
  assert.equal(a.weeks, 52);
  const [none] = riskModel([coin("bitcoin", 1)]).assets;
  assert.equal(none.vol, 55); assert.equal(none.weeks, 0);
  const [short] = riskModel([coin("bitcoin", 1, { series: series([0.1, -0.1, 0.1]) })]).assets;
  assert.equal(short.weeks, 0, "three weeks are not a history");
});

test("typical values: each kind of asset, stablecoins stay flat", () => {
  assert.equal(riskClass(coin("tether", 1, { stable: true, assetClass: "bonds" })), "stable");
  assert.equal(riskClass(coin("tether", 1)), "stable", "also when its market data didn't load");
  assert.ok(typicalVol(stock("AAPL", 1)) > typicalVol(etf("VTI", 1)));
  assert.ok(typicalVol(etf("BND", 1, { assetClass: "bonds", cat: "bonds" })) < typicalVol(etf("VTI", 1)));
  const gold = (id) => etf(id, 1, { assetClass: "gold", cat: "commodity", metal: "gold" });
  assert.equal(typicalCorr(gold("GLD"), gold("IAU")), 0.95);
  assert.equal(typicalCorr(stock("A", 1), coin("bitcoin", 1)), typicalCorr(coin("bitcoin", 1), stock("A", 1)));
  const all = [stock("A", 1), etf("BND", 1, { assetClass: "bonds" }), gold("GLD"), etf("DBC", 1, { assetClass: "commodity", metal: "broad" }), coin("bitcoin", 1), coin("tether", 1, { stable: true })];
  for (const a of all) { assert.ok(riskClass(a) in DEFAULT_RATES); for (const b of all) if (a !== b) assert.ok(Number.isFinite(typicalCorr(a, b)), `${a.id} ${b.id}`); }
  const usdt = simulatePortfolio(riskModel([coin("tether", 1000, { stable: true })]), { years: 5 });
  near(usdt.end.bad, 1000, 40); near(usdt.end.good, 1000, 40);
});

test("contradicting correlations are repaired; a full list of 40 holdings works", () => {
  assert.equal(cholesky([[1, 0.9, -0.9], [0.9, 1, 0.9], [-0.9, 0.9, 1]]), null);
  // a and b move together over early weeks, b and c over middle weeks, a and c opposite over late weeks
  const r = rng(1), noise = Array.from({ length: 1200 }, () => (r() - 0.5) * 0.1);
  const part = (from, to, f) => { const weeks = [], out = []; for (let i = from; i < to; i++) { weeks.push(i); out.push(f(noise[i])); } return { weeks, out }; };
  const join = (...ps) => ({ weeks: ps.flatMap((p) => p.weeks), r: ps.flatMap((p) => p.out) });
  const same = (x) => x, opp = (x) => -x;
  const m = riskModel([stock("A", 1, { series: join(part(0, 400, same), part(800, 1200, same)) }), stock("B", 1, { series: join(part(0, 800, same)) }), stock("C", 1, { series: join(part(400, 800, same), part(800, 1200, opp)) })]);
  assert.ok(m.chol); assert.ok(m.corr[0][1] > 0 && m.corr[0][2] < 0);
  const many = riskModel(Array.from({ length: 40 }, (_, i) => (i % 3 ? stock("S" + i, 100) : coin("c" + i, 100))));
  assert.ok(simulatePortfolio(many, { years: 1, paths: 200 }).end.mid > 0);
  assert.equal(riskModel([]), null);
  assert.equal(quantile([1, 2, 3], 0.25), 1.5);
});
