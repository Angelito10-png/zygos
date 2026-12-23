import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { renderIndex } from "../scripts/articles-lib.mjs";

const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const all = JSON.parse(read("deploy/vercel-site.json")).headers.find((h) => h.source === "/(.*)").headers;
const csp = all.find((h) => h.key === "Content-Security-Policy").value;

test("security headers: every inline script is allowed by its hash, so a changed one fails here and not on the live site", () => {
  const pages = readdirSync(new URL("..", import.meta.url)).filter((f) => f.endsWith(".html")).map((f) => [f, read(f)]);
  pages.push(["articles.html", renderIndex([])]);
  let n = 0;
  for (const [name, html] of pages) {
    for (const [, code] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
      n++;
      assert.ok(csp.includes(`'sha256-${createHash("sha256").update(code).digest("base64")}'`), `${name}: inline script not in the policy`);
    }
    assert.ok(!/<[^>]+\son\w+=/i.test(html), `${name}: inline event handlers are blocked by the policy`);
  }
  assert.ok(n >= pages.length);
  assert.ok(!/script-src[^;]*unsafe-inline/.test(csp));
});

test("security headers: every service the code calls is in the policy", () => {
  const connect = csp.match(/connect-src ([^;]+)/)[1];
  for (const f of ["src/api.js", "src/markets-api.js"]) {
    for (const [, origin] of read(f).matchAll(/[`"](https:\/\/(?:api\.|www\.alphavantage)[a-z.]+)/g)) assert.ok(connect.includes(origin), `${f}: ${origin}`);
  }
  assert.ok(!/cdn\.jsdelivr\.net/.test(read("src/account.js")), "the log in library is served from our own site");
});
