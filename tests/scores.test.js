import { test } from "node:test";
import assert from "node:assert/strict";
import * as E from "../src/engine.js?v=__V__";
import { categoryOf } from "../src/categories.js?v=__V__";
import { setLang } from "../src/i18n.js?v=__V__";
import { SCORE_KEYS } from "../src/i18n-scores.js?v=__V__";
import { PROFILE_KEYS, record, explain, ranges, rankTable, daysBetween } from "../src/score-history.js?v=__V__";
import { candidates, wanted, notCoin, weekDue, complete } from "../scripts/measure-scores.mjs";
import { buildScores } from "../scripts/build-scores.mjs";

setLang("en");
const row = (o) => ({ id: "x", name: "X", symbol: "x", current_price: 10, market_cap: 1e11, market_cap_rank: 5, total_volume: 5e9, circulating_supply: 9e9, total_supply: 1e10, max_supply: 1e10, fully_diluted_valuation: 1.1e11, high_24h: 10.2, low_24h: 9.9, price_change_percentage_7d_in_currency: 1, price_change_percentage_30d_in_currency: 12, price_change_percentage_1y_in_currency: 20, ath: 20, ath_change_percentage: -50, ath_date: "2020-01-01", ...o });
const gh = { repo: "x/x", commits4w: 80, commits52w: 900, contributors: 100, stars: 5000, forks: 10, daysSincePush: 1 };
const coin = (o, g = gh, extra) => E.normalize({ id: "x", links: { repos_url: { github: ["https://github.com/x/x"] } } }, row(o), g, extra);
const near = (a, b, e = 0.011) => assert.ok(Math.abs(a - b) <= e, `${a} ≈ ${b}`);
const total = (x) => x.parts.reduce((s, p) => s + p.d, 0) + (x.data ? x.data.d : 0) + (x.limit || 0);

test("score record: the page's totals and factors, and no price", () => {
  const c = coin(), r = record(c);
  assert.deepEqual(r.t, PROFILE_KEYS.map((k) => E.score(c, k).total));
  assert.equal(r.f.length, E.FACTORS.length);
  assert.equal(r.i.m, 12); assert.equal(r.i.rank, 5); assert.equal(r.i.cm, 80);
  assert.ok(!JSON.stringify(r).includes("price"));
});

test("why a score moved: the parts add up, biggest first, with the figures that moved the same way", () => {
  const a = record(coin()), b = record(coin({ price_change_percentage_30d_in_currency: -20, ath_change_percentage: -62, price_change_percentage_7d_in_currency: 3 }));
  for (const k of PROFILE_KEYS) {
    const x = explain(a, b, k);
    near(total(x), x.to - x.from, 0.2); // what is left is rounding and moves too small to list
    assert.ok(x.parts.every((p, i) => !i || Math.abs(x.parts[i - 1].d) >= Math.abs(p.d)));
    assert.equal(x.data, null); assert.equal(x.limit, null);
  }
  const x = explain(a, b, "aggressive");
  assert.equal(x.parts[0].key, "momentum"); assert.ok(x.parts[0].d < 0);
  assert.deepEqual(x.parts[0].why, [{ k: "m", from: 12, to: -20 }], "the 7-day gain is not given as a reason for a fall");
  assert.deepEqual(explain(a, a, "longterm").parts, []); assert.equal(explain(a, a, "longterm").delta, 0);
});

test("why a score moved: missing data and safety limits are not blamed on a factor", () => {
  const a = record(coin()), noGh = coin({}, null);
  const x = explain(a, record(noGh), "longterm");
  assert.deepEqual(x.data.lost, ["development"]); assert.deepEqual(x.data.gained, []); assert.deepEqual(x.parts, []);
  near(x.data.d, x.to - x.from, 0.1);
  assert.deepEqual(explain(record(noGh), a, "longterm").data.gained, ["development"]);
  const capped = explain(a, record(coin({}, gh, { security: { cap: 2, checks: [] } })), "longterm");
  assert.equal(capped.to, 2); near(capped.limit, capped.to - capped.from, 0.1); assert.deepEqual(capped.parts, []);
});

test("comparison points: about a week, about a month, the start; never across scoring methods", () => {
  const pts = ["2026-01-01", "2026-01-08", "2026-01-15", "2026-01-22", "2026-01-29", "2026-02-05"].map((d) => ({ d, m: 1 }));
  const pick = (list, day) => ranges(list, day, 1).map((r) => [r.key, r.point.d]);
  assert.deepEqual(pick(pts, "2026-02-06"), [["week", "2026-01-29"], ["month", "2026-01-08"], ["start", "2026-01-01"]]);
  assert.deepEqual(pick(pts.slice(0, 1), "2026-01-02"), [["week", "2026-01-01"]]);
  assert.deepEqual(pick(pts.slice(0, 2), "2026-01-13"), [["week", "2026-01-08"], ["start", "2026-01-01"]]);
  assert.deepEqual(ranges(pts, "2026-02-06", 2), []);
  assert.equal(daysBetween("2026-03-28", "2026-03-30"), 2);
});

test("measuring: which coins, and when a week is due", () => {
  const rows = Array.from({ length: 130 }, (_, i) => row({ id: "c" + i, symbol: "c" + i, name: "C" + i }));
  rows.splice(3, 0, row({ id: "tether", symbol: "usdt", name: "Tether" }), row({ id: "quiet", symbol: "q", name: "Q", price_change_percentage_7d_in_currency: 0, price_change_percentage_30d_in_currency: 0.1, price_change_percentage_1y_in_currency: -0.2 }));
  const list = candidates(rows).map((r) => r.id);
  assert.equal(list.length, 130); assert.ok(!list.includes("tether") && !list.includes("quiet"));
  assert.ok(wanted({ id: "a" }, 99, new Set())); assert.ok(!wanted({ id: "a" }, 100, new Set())); assert.ok(wanted({ id: "a" }, 100, new Set(["a"])));
  assert.ok(notCoin(["Tokenized Treasuries"]) && notCoin(["EUR Stablecoin"])); assert.ok(!notCoin(["Layer 1 (L1)", "Real World Assets (RWA)"]));
  assert.ok(!notCoin(["Stablecoin Issuer", "Exchange-based Tokens"]), "Aave and Curve issue a stablecoin, they aren't one");
  assert.equal(categoryOf(["Stablecoin Issuer", "Decentralized Finance (DeFi)"]).key, "defi"); assert.equal(categoryOf(["USD Stablecoin"]).key, "stable");
  assert.deepEqual(complete({ method: 1, coins: { a: 1 } }, { method: 1, coins: { a: 2, b: 2 } }).coins, { a: 1, b: 2 });
  assert.ok(weekDue([], "2026-01-01")); assert.ok(!weekDue(["2026-01-01"], "2026-01-07")); assert.ok(weekDue(["2026-01-01"], "2026-01-08"));
});

test("build: ranking compares with last week, history keeps every weekly point", () => {
  const file = (date, o) => ({ v: 1, date, at: date + "T05:00:00Z", method: 1, coins: { x: { n: "X", s: "X", l: null, r: 5, mc: 1e11, cat: null, ...record(coin(o)) } } });
  const weekly = [file("2026-01-01", {}), file("2026-01-08", { price_change_percentage_30d_in_currency: 0 }), file("2026-01-15", {})];
  const { ranking, history } = buildScores(file("2026-01-15", {}), weekly);
  assert.equal(ranking.coins[0].p.d, "2026-01-08"); assert.equal(ranking.since, "2026-01-01");
  assert.deepEqual(history.x.points.map((p) => p.d), ["2026-01-01", "2026-01-08", "2026-01-15"]);
  assert.equal(buildScores(weekly[0], [weekly[0]]).ranking.coins[0].p, null);
});

test("ranking: order, shared places, filters", () => {
  const mk = (id, r, t, cat, prev) => ({ id, n: id, s: id.slice(0, 2), r, mc: 1e9 / r, cat, t: [t, 1, t], f: [], i: {}, p: prev ? { d: "2026-01-01", t: [prev, 1, prev] } : null });
  const rows = [mk("alpha", 1, 5, "ai", 6), mk("beta", 2, 7, "defi", 6.9), mk("gamma", 3, 7, "ai"), mk("delta", 4, 3, "ai", 3)];
  const ids = (o) => rankTable(rows, { profile: "longterm", ...o }).map((x) => x.id + x.pos);
  assert.deepEqual(ids({}), ["beta1", "gamma1", "alpha3", "delta4"]);
  assert.deepEqual(ids({ cat: "ai" }), ["gamma1", "alpha3", "delta4"], "a filter keeps each coin's place");
  assert.deepEqual(ids({ top: 2 }), ["beta1", "alpha3"]); assert.deepEqual(ids({ q: " GAM" }), ["gamma1"]);
  assert.deepEqual(ids({ sort: "change" }), ["beta1", "delta4", "alpha3", "gamma1"], "coins with no change to show come last");
  assert.deepEqual(ids({ sort: "mcap", dir: 1 }), ["delta4", "gamma1", "beta1", "alpha3"]);
});

test("scoring method: raise METHOD in engine.js when the same data gets a different score", () => {
  // If this fails, the rules changed: add 1 to METHOD, then update both lines below.
  assert.equal(E.METHOD, 1);
  const c = coin({}, gh, { defi: { kind: "protocol", name: "X", tvl: 5e9, tvl30dAgo: 4e9, fees1y: 1e9, rev1y: 5e8 }, defiLoaded: true });
  Object.assign(c, { sentimentUp: 80, watchlist: 1e5, genesis: new Date(Date.now() - 5 * 365.25 * 864e5) });
  assert.deepEqual([record(c).f, record(c).t, record(coin({ market_cap_rank: 150 })).t[1]], [[8.59, 9.68, 4.84, 7.37, 8.4, 6, 6.84, 2.72], [7.1, 7.6, 7.5], 5]);
});

test("score texts exist in English and Greek with the same parameters", () => {
  const { en, el } = SCORE_KEYS;
  assert.deepEqual(Object.keys(en).sort(), Object.keys(el).sort());
  for (const k of Object.keys(en)) { assert.equal(typeof en[k], typeof el[k], k); if (typeof en[k] === "function") assert.equal(en[k].length, el[k].length, k); }
});
