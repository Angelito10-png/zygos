import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { pageOnly, shouldCount } from "../src/visits.js?v=__V__";
import { PRIVACY_KEYS } from "../src/i18n-privacy.js?v=__V__";
import { renderIndex } from "../scripts/articles-lib.mjs";

const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const { en, el } = PRIVACY_KEYS;

test("visitor statistics: a portfolio or a log in link in the address is never sent", () => {
  const site = "https://zygos-app.vercel.app/";
  assert.deepEqual(pageOnly({ type: "pageview", url: site + "portfolio.html?h=c:bitcoin:5000&profile=defensive#access_token=x" }), { type: "pageview", url: site + "portfolio.html" });
  assert.equal(pageOnly({ url: site }).url, site);
  // the script also reports the page before this one, so its address must not carry the "?…" part either
  const policy = JSON.parse(read("deploy/vercel-site.json")).headers.flatMap((h) => h.headers).find((h) => h.key === "Referrer-Policy");
  assert.equal(policy.value, "strict-origin");
});

test("visitor statistics: off on a developer's computer and when the browser asks not to be tracked", () => {
  assert.equal(shouldCount("zygos-app.vercel.app", {}), true);
  assert.equal(shouldCount("zygos-app.vercel.app", { doNotTrack: "1" }), false);
  assert.equal(shouldCount("zygos-app.vercel.app", { globalPrivacyControl: true }), false);
  assert.equal(shouldCount("localhost", {}), false);
});

test("privacy page: complete in both languages, linked from every page, deployed", () => {
  assert.deepEqual(Object.keys(en).sort(), Object.keys(el).sort());
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  for (const [, key, text] of read("privacy.html").matchAll(/data-i18n="(pv_\w+)">([^<]*)</g)) assert.equal(text, esc(en[key]), key);
  const pages = readdirSync(new URL("..", import.meta.url)).filter((f) => f.endsWith(".html")).map((f) => [f, read(f)]);
  for (const [name, html] of [...pages, ["articles.html", renderIndex([])]]) {
    if (name !== "privacy.html") assert.ok(html.includes('data-nav="privacy.html"'), `${name} links to it`);
    assert.ok(html.includes("src/visits.js?v=__V__"), `${name} is counted`);
  }
  for (const f of ["sw.js", ".github/workflows/pages.yml", ".github/workflows/media.yml"]) assert.ok(read(f).includes("privacy.html"), f);
});
