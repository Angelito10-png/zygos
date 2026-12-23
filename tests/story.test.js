import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { normalize, score } from "../src/engine.js?v=__V__";
import { EXAMPLE, BACKTEST } from "../src/story-data.js?v=__V__";
import { STORY_KEYS } from "../src/i18n-story.js?v=__V__";
import { STOCKS, ETFS } from "../src/universe.js?v=__V__";
import { PATHS, DEFAULT_RATES } from "../src/montecarlo.js?v=__V__";

const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const { en, el } = STORY_KEYS;

test("case study: the Ethereum example is what the engine really gives", () => {
  const f = JSON.parse(read("tests/fixtures/live-2026-11-25.json"))[EXAMPLE.coin];
  const coin = normalize(f.info, null, f.gh, { defiLoaded: true });
  for (const [p, total] of Object.entries(EXAMPLE.totals)) {
    const r = score(coin, p);
    assert.equal(r.total, total, p);
    for (const x of r.factors) {
      const shown = EXAMPLE.factors[x.key];
      if (shown === null) assert.equal(x.score, null, x.key); else assert.ok(Math.abs(x.score - shown) <= 0.051, `${x.key}: ${x.score}`);
    }
  }
});

test("case study: the claims about the backtest match its numbers", () => {
  assert.ok(BACKTEST.aggressive.top > BACKTEST.aggressive.bottom && BACKTEST.defensive.top < BACKTEST.defensive.bottom);
  for (const p of Object.values(BACKTEST)) assert.ok(p.all > p.top);
});

test("case study: counts and assumptions quoted in the text match the app", () => {
  for (const L of [en, el]) {
    assert.ok(L.st_f_coversTxt.includes(String(STOCKS.length)) && L.st_f_coversTxt.includes(String(ETFS.length)));
    assert.equal(L.st_d5Txt.replace(/[.,](?=\d)/g, "").includes(String(PATHS)), true);
    assert.ok(L.st_d5Cost.includes(DEFAULT_RATES.crypto + "%"));
  }
});

test("case study: both languages are complete, and the page is linked and deployed", () => {
  assert.deepEqual(Object.keys(en).sort(), Object.keys(el).sort());
  const html = read("how-it-was-built.html");
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  for (const [, key, text] of html.matchAll(/data-i18n="(st_\w+)">([^<]*)</g)) assert.equal(text, esc(en[key]), key);
  for (const f of ["index", "crypto", "markets", "portfolio", "invest", "tax", "learn", "library", "news"]) assert.ok(read(f + ".html").includes('data-nav="how-it-was-built.html"'), f);
  for (const f of ["sw.js", ".github/workflows/pages.yml", ".github/workflows/media.yml", "scripts/articles-lib.mjs"]) assert.ok(read(f).includes("how-it-was-built.html"), f);
});
