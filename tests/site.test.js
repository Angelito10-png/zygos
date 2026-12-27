import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { simulate, requiredMonthly, requiredRate, lumpSum, monthlyRate, monthlyFromWeekly, backtestDca } from "../src/dca.js?v=__V__";
import { SYNC_KEYS, snapshot, mergeSync, withoutOther, visibleChanges, validEmail, validPassword, errorKey, linkErrorKey, linkIsOld } from "../src/account.js?v=__V__";
import { accountsEnabled } from "../src/config.js?v=__V__";
import { SITE_KEYS } from "../src/i18n-site.js?v=__V__";
import { LANGS } from "../src/i18n.js?v=__V__";
import { findAssets, coinItems, assetPage } from "../src/search.js?v=__V__";

const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${a} ≈ ${b}`);

test("monthly plan: compounding matches the closed form, and goals invert it", () => {
  close(Math.pow(1 + monthlyRate(7), 12), 1.07);
  const zero = simulate({ monthly: 100, years: 10, rate: 0 });
  assert.equal(zero.invested, 12000); close(zero.value, 12000); assert.equal(zero.rows.length, 121);
  const s = simulate({ monthly: 200, years: 20, rate: 7, initial: 1000 });
  const r = monthlyRate(7), n = 240, g = Math.pow(1 + r, n);
  close(s.value, 1000 * g + 200 * ((g - 1) / r) * (1 + r));
  assert.equal(s.invested, 1000 + 200 * 240);
  close(requiredMonthly({ target: s.value, years: 20, rate: 7, initial: 1000 }), 200);
  close(requiredRate({ target: s.value, years: 20, monthly: 200, initial: 1000 }), 7, 1e-6);
  assert.equal(requiredMonthly({ target: 500, years: 5, rate: 5, initial: 1000 }), 0, "already there");
  assert.equal(requiredRate({ target: 1e12, years: 5, monthly: 10 }), null, "out of reach");
  close(lumpSum({ total: 1000, years: 2, rate: 10 }), 1210);
});

test("monthly plan: a yearly raise adds money from the second year on", () => {
  const s = simulate({ monthly: 100, years: 2, rate: 0, stepUp: 10 });
  assert.equal(s.invested, 12 * 100 + 12 * 110);
});

test("backtest: buys on the first week of each month, values on the last month", () => {
  const bars = [];
  for (let i = 0; i < 60; i++) bars.push({ t: Date.UTC(2020, 0, 3) + i * 7 * 864e5, c: 100 + i, a: 100 + i });
  const m = monthlyFromWeekly(bars);
  assert.equal(new Set(m.map((x) => x.d.slice(0, 7))).size, m.length);
  assert.equal(m[0].d, "2020-01-03");
  const r = backtestDca(bars, { monthly: 100, years: 1 });
  assert.equal(r.months, 12); assert.equal(r.invested, 1200);
  assert.ok(r.value > r.invested, "rising prices → gain");
  assert.ok(r.lump > r.value, "on a steady rise, investing at once beats spreading it");
  assert.equal(r.worstDrop, 0);
  // a crash in the middle shows up as the worst moment
  const crash = bars.map((b, i) => ({ ...b, a: i > 20 && i < 40 ? 50 : 100 }));
  assert.ok(backtestDca(crash, { monthly: 100, years: 2 }).worstDrop < -30);
  assert.equal(backtestDca([], { monthly: 100, years: 1 }), null);
});

test("accounts: snapshot and merge keep the account's data and fill gaps from the browser", () => {
  const ls = { "pf-holdings": "[1]", "cs-theme": "dark", "ms-av-key": "SECRET", other: "x" };
  const snap = snapshot({ getItem: (k) => (k in ls ? ls[k] : null) });
  assert.deepEqual(Object.keys(snap).sort(), ["cs-theme", "pf-holdings"]);
  assert.ok(!SYNC_KEYS.includes("ms-av-key"), "the price key never leaves the browser");
  assert.deepEqual(mergeSync(snap, null, null), snap);
  assert.deepEqual(mergeSync(snap, { "pf-holdings": "[2]", "cs-theme": "light" }, null), { "pf-holdings": "[2]", "cs-theme": "light" });
});

test("accounts: nothing is lost between two devices or when a save didn't get through", () => {
  const H = (...xs) => JSON.stringify(xs.map(([id, value]) => ({ kind: "crypto", id, value })));
  const pf = (mine, theirs, base) => mergeSync({ "pf-holdings": mine }, { "pf-holdings": theirs }, base && { "pf-holdings": base })["pf-holdings"];
  const a = ["bitcoin", 100], b = ["solana", 50], c = ["dogecoin", 5];
  assert.equal(pf(H(a, b), H(a), H(a)), H(a, b), "added here, page closed before it was saved");
  assert.equal(pf(H(a), H(a, b), H(a)), H(a, b), "added on another device");
  assert.equal(pf(H(a, b), H(a, c), H(a)), H(a, b, c), "added on both");
  assert.equal(pf(H(a), H(a, b, c), H(a, b)), H(a, c), "removed here, added there");
  assert.equal(pf(H(a, b, c), H(a), H(a, b)), H(a, c), "removed there, added here");
  assert.equal(pf(H(), H(a, b), H(a)), H(b), "emptied here, the new one from there stays");
  assert.equal(pf(H(["bitcoin", 200]), H(a, b), H(a)), H(["bitcoin", 200], b), "amount changed here");
  assert.equal(pf(H(["bitcoin", 7], b), H(a), null), H(a, b), "first log in: the account's amounts, plus what only this browser has");
  assert.equal(mergeSync({ "ms-watchlist": '["VOO"]' }, { "ms-watchlist": '["AAPL"]' }, null)["ms-watchlist"], '["VOO","AAPL"]');
  assert.equal(mergeSync({ "cs-profile": "defensive" }, { "cs-profile": "longterm" }, { "cs-profile": "longterm" })["cs-profile"], "defensive");
  assert.equal(mergeSync({}, { "cs-profile": "longterm" }, { "cs-profile": "longterm" })["cs-profile"], "longterm", "a cleared browser deletes nothing");
});

test("accounts: another person's data on the same browser stays out of this account", () => {
  const theirs = { "ms-watchlist": '["AAPL"]', "dca-plan": '{"monthly":1}', "cs-lang": "el" };
  assert.deepEqual(withoutOther(theirs, theirs), { "cs-lang": "el" });
  assert.deepEqual(withoutOther({ ...theirs, "ms-watchlist": '["AAPL","VOO"]' }, theirs), { "ms-watchlist": '["VOO"]', "cs-lang": "el" });
});

test("accounts: fresh prices alone are not a change worth a reload", () => {
  const w = (price, ...ids) => ({ "cs-watchlist": JSON.stringify(ids.map((id) => ({ id, coin: { price } }))) });
  assert.deepEqual(visibleChanges(w(1, "a", "b"), w(2, "b", "a")), []);
  assert.deepEqual(visibleChanges(w(1, "a"), w(1, "a", "b")), ["cs-watchlist"]);
  assert.deepEqual(visibleChanges({ "cs-theme": "dark" }, {}), ["cs-theme"]);
});

test("accounts: validation, error messages, off without settings", () => {
  assert.ok(validEmail(" a@b.gr ")); assert.ok(!validEmail("a@b")); assert.ok(!validEmail(""));
  assert.ok(validPassword("12345678")); assert.ok(!validPassword("1234567"));
  assert.equal(errorKey({ code: "invalid_credentials" }), "ac_err_creds");
  assert.equal(errorKey({ message: "User already registered" }), "ac_err_exists");
  assert.equal(errorKey({ message: "Email not confirmed" }), "ac_err_confirm");
  assert.equal(errorKey({ message: "TypeError: Failed to fetch" }), "ac_err_net");
  assert.equal(errorKey({ message: "weird" }), null);
  assert.equal(errorKey({ code: "over_email_send_rate_limit", message: "email rate limit exceeded" }), "ac_err_mailRate");
  assert.equal(errorKey({ code: "over_email_send_rate_limit", message: "For security purposes, you can only request this after 37 seconds." }), "ac_err_rate");
  assert.equal(linkErrorKey("#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired"), "ac_err_link");
  assert.equal(linkIsOld(null, 9e12), true); assert.equal(linkIsOld("junk", 9e12), true);
  assert.equal(linkIsOld(String(9e12 - 5 * 60e3), 9e12), false); assert.equal(linkIsOld(String(9e12 - 4 * 3600e3), 9e12), true);
  assert.equal(linkErrorKey("#error=server_error&error_code=unexpected_failure"), "ac_err_linkOther");
  assert.equal(linkErrorKey("#access_token=x&type=signup"), null); assert.equal(linkErrorKey("#risk"), null); assert.equal(linkErrorKey(""), null);
  assert.equal(accountsEnabled(), false, "placeholders mean no accounts");
});

test("site strings exist in English and Greek with the same parameters", () => {
  const { en, el } = SITE_KEYS;
  assert.deepEqual(Object.keys(en).sort(), Object.keys(el).sort());
  for (const k of Object.keys(en)) {
    assert.equal(typeof en[k], typeof el[k], k);
    if (typeof en[k] === "function") assert.equal(en[k].length, el[k].length, k);
  }
  assert.equal(LANGS.el.nav_invest, el.nav_invest);
});

test("every page has the five section links, the settings button and the account script", () => {
  const main = ["crypto.html", "markets.html", "portfolio.html", "tax.html", "learn.html"], learn = ["invest.html", "library.html", "articles.html", "news.html"];
  for (const page of ["index.html", "how-it-was-built.html", "privacy.html", "compare.html", "ranking.html", ...main, ...learn.filter((f) => f !== "articles.html")]) {
    const html = readFileSync(new URL("../" + page, import.meta.url), "utf8");
    const nav = html.match(/<nav class="sections"[\s\S]*?<\/nav>/)[0], sub = (html.match(/<nav class="subnav"[\s\S]*?<\/nav>/) || [""])[0];
    assert.deepEqual([...nav.matchAll(/data-nav="([^"]+)"/g)].map((m) => m[1]), main, page);
    if (main.includes(page)) assert.ok(nav.includes(`data-nav="${page}" href="${page}" aria-current="page"`), `${page} marks itself`);
    if (learn.includes(page)) {
      assert.deepEqual([...sub.matchAll(/data-nav="([^"]+)"/g)].map((m) => m[1]), learn, page);
      assert.ok(sub.includes(`data-nav="${page}" href="${page}" aria-current="page"`), `${page} marks itself`);
      assert.ok(nav.includes('href="learn.html" aria-current="true"'), `${page} sits under Learn`);
    } else assert.equal(sub, "", page);
    assert.equal(html.match(/data-lang="/g).length, 2, `${page}: one language switch`);
    assert.match(html, /<details class="prefs" id="prefs">[\s\S]*data-lang="el"[\s\S]*data-theme-btn="dark"[\s\S]*<\/details>/);
    assert.ok(html.includes('id="content"'), `${page}: the skip link has a target`);
    assert.ok(html.includes("src/account.js?v=__V__"), page);
  }
  assert.ok(readFileSync(new URL("../index.html", import.meta.url), "utf8").includes('location.replace("crypto.html"'), "old ?coin= links still open the crypto page");
});

test("home search: coins, stocks and funds by name, ticker or everyday word", () => {
  const coins = coinItems([{ id: "bitcoin", symbol: "btc", name: "Bitcoin" }, { id: "ethereum", symbol: "eth", name: "Ethereum" }, { id: "bitcoin-cash", symbol: "bch", name: "Bitcoin Cash" }]);
  const first = (q) => { const x = findAssets(q, coins)[0]; return x && x.id; };
  assert.equal(first("btc"), "bitcoin"); assert.equal(first("Bitcoin"), "bitcoin"); assert.equal(first("bit"), "bitcoin");
  assert.equal(first("aapl"), "AAPL"); assert.equal(first("micros"), "MSFT"); assert.equal(first(" voo "), "VOO");
  assert.equal(first("χρυσος"), "GLD"); assert.equal(first("ΧΡΥΣΌΣ"), "GLD"); assert.equal(first("google"), "GOOGL");
  assert.equal(first("zzzz"), undefined); assert.deepEqual(findAssets("  ", coins), []);
  assert.ok(findAssets("a", coins).length <= 7);
  assert.deepEqual(assetPage(coins[0]), ["crypto.html", { coin: "bitcoin" }]);
  assert.deepEqual(assetPage(findAssets("KO")[0]), ["markets.html", { t: "KO" }]);
});

test("every page's own script loads the text of every label on the page", () => {
  const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
  // files a script pulls in through static imports, itself included
  const graph = (file, seen = new Set()) => {
    if (seen.has(file)) return seen;
    seen.add(file);
    for (const [, dep] of read("src/" + file).matchAll(/^import\s(?:[^;]*?from\s)?"\.\/([\w-]+\.js)/gm)) graph(dep, seen);
    return seen;
  };
  for (const page of ["index", "crypto", "markets", "portfolio", "invest", "tax", "learn", "library", "news", "how-it-was-built", "privacy", "compare", "ranking"]) {
    const html = read(page + ".html");
    const script = html.match(/<script type="module" src="src\/([\w-]+\.js)/)[1];
    const texts = [...graph(script)].filter((f) => f.startsWith("i18n")).map((f) => read("src/" + f)).join("\n");
    for (const [, key] of html.matchAll(/data-i18n(?:-\w+)?="(\w+)"/g)) assert.match(texts, new RegExp(`\\b${key}:`), `${page}.html: ${key}`);
  }
});

test("motion: loads without a page, and the headlines show even if their script never runs", async () => {
  await import("../src/effects.js?v=__V__");
  const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\) and \(scripting: enabled\) \{ \.typed:not\(\.ready\) \{ animation: title-wait [\d.]+s steps\(1\) forwards; \} \}/);
  for (const [page, app] of Object.entries({ index: "home", crypto: "app", markets: "markets-app", portfolio: "portfolio-app", tax: "tax-app", learn: "learn" })) {
    assert.equal(readFileSync(new URL(`../${page}.html`, import.meta.url), "utf8").match(/class="(?:hero-lede )?typed"/g).length, 2, page);
    assert.match(readFileSync(new URL(`../src/${app}.js`, import.meta.url), "utf8"), /^\s*typeTitle\(\);$/m, app);
  }
  assert.match(css, /@keyframes title-wait \{ from \{ visibility: hidden; \} to \{ visibility: visible; \} \}/);
});

test("3D balance: level at the middle of the scale, leaning evenly both ways", async () => {
  const { lean, lathe } = await import("../src/scale3d.js?v=__V__");
  assert.equal(lean(5.5), 0); close(lean(10), -lean(1)); assert.ok(lean(8) > lean(6)); assert.equal(lean(99), lean(10));
  const tube = lathe([[1, 0], [1, 1]], 0, 0, 0, 8);
  assert.equal(tube.length, 8 * 6 * 6); assert.ok(tube.every(Number.isFinite)); close(tube[3], 1); // the side faces outwards
});

test("menu icons: the stylesheet's drawings are the ones on the cards", async () => {
  const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8"), cards = readFileSync(new URL("../src/section-cards.js", import.meta.url), "utf8");
  for (const k of ["crypto", "markets", "portfolio", "tax", "learn"]) {
    const uri = css.match(new RegExp(`data-nav\\$="${k}\\.html"\\] \\{ --ic: url\\('data:image/svg\\+xml,([^']+)'\\)`))[1];
    assert.ok(decodeURIComponent(uri).includes(cards.match(new RegExp(`\\b${k}: '([^']+)'`))[1]), k);
  }
});

test("page changes: every page prepares its own script before the first paint", async () => {
  const { renderIndex } = await import("../scripts/articles-lib.mjs");
  const pages = ["index", "crypto", "markets", "portfolio", "invest", "tax", "learn", "library", "news", "how-it-was-built", "privacy", "compare", "ranking"].map((p) => [p, readFileSync(new URL(`../${p}.html`, import.meta.url), "utf8")]);
  for (const [name, html] of [...pages, ["articles", renderIndex([])]]) {
    const app = html.match(/<script type="module" src="[^"]*src\/([\w-]+\.js)/)[1], head = html.slice(0, html.indexOf("</head>"));
    assert.ok(new RegExp(`<script src="[^"]*src/arrive\\.js\\?v=__V__" data-app="${app}"></script>`).test(head), name);
  }
});
