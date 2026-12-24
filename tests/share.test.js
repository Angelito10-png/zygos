import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { COINS, TICKERS, LANGS, cardKey, cardPath, cardLink, target } from "../src/share-cards.js?v=__V__";
import { cardPage } from "../scripts/share-lib.mjs";
import { ALL_TICKERS } from "../src/universe.js";

const SITE = "https://zygos-app.vercel.app";

test("share cards: every card's page leads back to its own score, and other addresses lead nowhere else", () => {
  assert.equal(target("/s/el/coin-bitcoin-cash-longterm.html"), "/crypto.html?coin=bitcoin-cash&profile=longterm&lang=el");
  assert.equal(target("/s/en/asset-AAPL-defensive.html"), "/markets.html?t=AAPL&profile=defensive");
  for (const bad of ["/s/fr/coin-x-longterm.html", "/s/el/coin-x-other.html", "/s/el/coin-//evil.com-longterm.html", "/crypto.html"]) assert.equal(target(bad), null, bad);
  for (const [type, list] of [["coin", COINS], ["asset", TICKERS]]) for (const id of list) for (const lang of LANGS) assert.ok(target("/" + cardPath(cardKey(type, id, "longterm"), lang)).includes(`=${id}&`), id);
  for (const id of TICKERS) assert.ok(ALL_TICKERS.includes(id), id);
});

test("share cards: the link is used only while the picture shows about the same score", () => {
  const index = { made: "2026-12-24T12:51:00.000Z", scores: { "coin-ethereum-longterm": 8.6 } }, key = "coin-ethereum-longterm";
  assert.equal(cardLink(index, key, 8.5, "el", SITE + "/"), SITE + "/s/el/coin-ethereum-longterm.html?d=20261224");
  assert.equal(cardLink(index, key, 7.9, "el", SITE + "/"), null);
  assert.equal(cardLink(index, null, 8.6, "el", SITE + "/"), null); // custom weights
  assert.equal(cardLink(index, "coin-pepe-longterm", 5, "el", SITE + "/"), null);
  assert.equal(cardLink(null, key, 8.6, "el", SITE + "/"), null);
});

test("share cards: the page has an absolute picture for X and the rest, and escapes names", () => {
  const html = cardPage({ key: "coin-x-longterm", lang: "el", title: 'A "<b>" & co', text: "t", image: "s/el/coin-x-longterm.jpg?v=1", w: 1200, h: 675 }, SITE, "abc");
  assert.match(html, /<meta name="twitter:card" content="summary_large_image">/);
  assert.ok(html.includes(`<meta name="twitter:image" content="${SITE}/s/el/coin-x-longterm.jpg?v=1">`));
  assert.ok(html.includes(`<meta property="og:url" content="${SITE}/s/el/coin-x-longterm.html">`));
  assert.ok(html.includes("A &quot;&lt;b&gt;&quot; &amp; co")); assert.ok(!html.includes("<b>"));
  const { rewrites } = JSON.parse(readFileSync(new URL("../deploy/vercel-site.json", import.meta.url), "utf8"));
  assert.equal(rewrites[0].destination, "/s/go.html"); // links to cards that are gone still work
});
