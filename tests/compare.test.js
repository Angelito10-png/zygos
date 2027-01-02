import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as E from "../src/engine.js?v=__V__";
import { normalizeAsset } from "../src/markets-engine.js?v=__V__";
import { setLang } from "../src/i18n.js?v=__V__";
import { COMPARE_KEYS } from "../src/i18n-compare.js?v=__V__";
import { ASSETS, PAIRS, pairSlug, pairPath } from "../src/compare-pairs.js?v=__V__";
import { kindOf, cleanId, scoreOf, leader, factorPairs, pulls, tilt, figures } from "../src/compare.js?v=__V__";
import { renderPair, withLinks } from "../scripts/compare-lib.mjs";
import { sitemap } from "../scripts/build-sitemap.mjs";

const row = (o) => ({ id: "x", name: "X", symbol: "x", current_price: 10, market_cap: 1e11, market_cap_rank: 5, total_volume: 5e9, circulating_supply: 9e9, total_supply: 1e10, max_supply: 1e10, price_change_percentage_7d_in_currency: 1, price_change_percentage_30d_in_currency: 5, price_change_percentage_1y_in_currency: 20, ath: 20, ath_change_percentage: -50, ...o });
const coin = (o) => E.normalize(null, row(o), null);

test("compare: tells coins, stocks, funds and commodities apart, and drops ids that can't be one", () => {
  assert.deepEqual(["bitcoin", "AAPL", "VOO", "GLD"].map(kindOf), ["coin", "stock", "etf", "commodity"]);
  assert.equal(cleanId(" shiba-inu "), "shiba-inu");
  for (const bad of ["", null, "a b", "<img>", "../x/y", "x".repeat(81)]) assert.equal(cleanId(bad), null);
});

test("compare: a leader needs a real gap; the balance leans to the higher score", () => {
  assert.equal(leader({ total: 7.2 }, { total: 7 }), null);
  assert.equal(leader({ total: 7.3 }, { total: 7 }), 0);
  assert.equal(leader({ total: 5 }, { total: 7 }), 1);
  assert.equal(tilt(6, 6), 0); assert.ok(tilt(5, 7) > 0); assert.equal(tilt(1, 10), 9); assert.equal(tilt(10, 1), -9);
});

test("compare: factors line up heaviest first, and each side gets the ones that favour it", () => {
  const big = coin(), small = coin({ id: "y", market_cap: 1e8, market_cap_rank: 400, total_volume: 1e5, price_change_percentage_30d_in_currency: 60, price_change_percentage_1y_in_currency: 200 });
  const pairs = factorPairs(scoreOf("coin", big, "defensive"), scoreOf("coin", small, "defensive"));
  assert.equal(pairs[0].key, "size");
  assert.ok(pairs.every((p) => p.a.key === p.key && p.b.key === p.key));
  assert.equal(pairs.at(-1).weight, 0, "factors the profile ignores come last");
  const [toBig, toSmall] = pulls(pairs);
  assert.equal(toBig[0], pairs[0].name);
  assert.ok(toSmall.some((n) => /momentum/i.test(n)));
  assert.deepEqual(pulls(factorPairs(scoreOf("coin", big, "longterm"), scoreOf("coin", big, "longterm"))), [[], []]);
});

test("compare: figures use the same rows for both sides, and only shared ones across kinds", () => {
  setLang("en");
  const a = coin(), b = coin({ max_supply: null });
  const same = figures("coin", a, "coin", b);
  assert.equal(same.at(-1)[1], E.fmtNum(1e10)); assert.notEqual(same.at(-1)[2], E.fmtNum(1e10));
  const gold = normalizeAsset({ t: "GLD", name: "Gold" }, "commodity");
  const mixed = figures("coin", a, "commodity", gold);
  assert.ok(mixed.length >= 3 && mixed.length <= 5);
  assert.ok(mixed.every((r) => r[1] !== null || r[2] !== null));
});

test("compare: texts exist in both languages, take the same parameters and never tell anyone to buy", () => {
  const { en, el } = COMPARE_KEYS;
  assert.deepEqual(Object.keys(en).sort(), Object.keys(el).sort());
  for (const k of Object.keys(en)) { assert.equal(typeof en[k], typeof el[k], k); if (typeof en[k] === "function") assert.equal(en[k].length, el[k].length, k); }
  const all = [en, el].flatMap((d) => Object.values(d).map((v) => (typeof v === "function" ? v("A", ["B"], "C", "D") : v))).concat(Object.values(ASSETS).flatMap((a) => [a.en, a.el])).join("\n");
  assert.doesNotMatch(all, /\b(buy|avoid|better (choice|investment)|winner|should)\b|αγόρασε|απόφυγε|καλύτερη επιλογή|νικητ|πρέπει/i);
});

test("ready-made comparisons: known assets, unique addresses, complete pages in both languages", () => {
  assert.equal(new Set(PAIRS.map(pairSlug)).size, PAIRS.length);
  for (const id of PAIRS.flat()) { assert.ok(ASSETS[id] && ASSETS[id].en && ASSETS[id].el, id); assert.equal(kindOf(id), "coin", `${id}: only coins open without a key`); }
  const template = readFileSync(new URL("../compare.html", import.meta.url), "utf8");
  const data = { bitcoin: row({ id: "bitcoin" }), ethereum: row({ id: "ethereum", max_supply: null }) };
  const el = renderPair(template, ["bitcoin", "ethereum"], "el", data, "2026-12-24"), en = renderPair(template, ["bitcoin", "ethereum"], "en", {}, "2026-12-24");
  assert.match(el, /<html lang="el">/); assert.match(el, /<h1 id="cpH1">Bitcoin vs Ethereum<\/h1>/);
  assert.match(el, /<title>Bitcoin vs Ethereum: σύγκριση δίπλα δίπλα · Zygos<\/title>/);
  assert.ok(el.includes('rel="canonical" href="__SITE__/compare/el/bitcoin-vs-ethereum.html"') && el.includes('hreflang="en" href="__SITE__/compare/bitcoin-vs-ethereum.html"'));
  assert.ok(el.includes("24 Δεκεμβρίου 2026") && el.includes("$100.00B"), "dated figures in the page itself");
  assert.ok(el.includes('data-pair="bitcoin,ethereum"') && el.includes('src="../../src/compare-app.js') && el.includes('data-nav="../../learn.html"') && !el.includes("pwa.js"));
  assert.ok(!/(?:href|src)="(?:src|fonts|icons|styles|[\w-]+\.html)/.test(el), "no address left relative to the root");
  assert.ok(!en.includes("cp-dated") && en.includes("Digital money"), "without figures the page still stands");
  assert.ok(withLinks(template).includes(pairPath(PAIRS[0], "en")));
  const theme = (h) => h.match(/<script>(try[\s\S]*?)<\/script>/)[1];
  assert.equal(theme(el), theme(template), "the inline script keeps the hash the security policy allows");
});

test("sitemap: every page once, the home page as the bare address", () => {
  const xml = sitemap(["crypto.html", "index.html", "compare/el/a-vs-b.html"], "https://x.app/");
  assert.ok(xml.includes("<loc>https://x.app/</loc>") && xml.includes("<loc>https://x.app/compare/el/a-vs-b.html</loc>"));
  assert.equal(xml.match(/<url>/g).length, 3);
});
