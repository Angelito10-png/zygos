/**
 * Draw the ready share cards and write their pages: s/<lang>/<card>.jpg and .html, plus s/index.json with the scores on them.
 * Usage: node scripts/build-share.mjs <built-site-dir> <site-url>
 * It opens the built site in Chrome and uses the site's own code, so a card always matches what the page would show.
 * Needs playwright-core and Chrome (CHROME_PATH, else the installed one). GITHUB_TOKEN lifts GitHub's limit for the development factor.
 * CARDS=bitcoin,AAPL draws only those. Whatever fails is left out: its link then shows the general preview picture.
 */
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { COINS, TICKERS, LANGS, cardKey, cardPath } from "../src/share-cards.js?v=__V__";
import { cardPage } from "./share-lib.mjs";

const [out, siteArg] = process.argv.slice(2);
if (!out || !siteArg) { console.error("Usage: node scripts/build-share.mjs <built-site-dir> <site-url>"); process.exit(1); }
const site = siteArg.replace(/\/$/, ""), version = /const VERSION = "([^"]+)"/.exec(readFileSync(join(out, "sw.js"), "utf8"))[1];
const only = process.env.CARDS ? new Set(process.env.CARDS.split(",")) : null, wanted = (list) => list.filter((x) => !only || only.has(x));
const STOP = Date.now() + 9 * 60_000; // never hold a deploy longer than this
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

for (const lang of LANGS) mkdirSync(join(out, "s", lang), { recursive: true });
// First the page for every other address under /s/ (see the rewrite in deploy/vercel-site.json), so no shared link ever breaks.
writeFileSync(join(out, "s", "go.html"), cardPage({ title: "Zygos", text: "Scores crypto, US stocks and ETFs from 1 to 10 for your investor profile.", image: "icons/og.png", w: 1200, h: 630 }, site, version));

const { chromium } = await import("playwright-core");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".woff2": "font/woff2", ".png": "image/png" };
const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname));
  try { const body = await readFile(join(out, path)); res.writeHead(200, { "Content-Type": TYPES[extname(path)] || "application/octet-stream" }); res.end(body); } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const browser = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" }), args: ["--enable-unsafe-swiftshader"] });
const scores = {};
let failed = 0; // in a row
try {
  const page = await browser.newPage();
  if (process.env.GITHUB_TOKEN) await page.route("https://api.github.com/**", (r) => r.continue({ headers: { ...r.request().headers(), authorization: `Bearer ${process.env.GITHUB_TOKEN}` } }));
  await page.goto(`http://127.0.0.1:${server.address().port}/library.html`); // a page with the site's fonts and no live data of its own
  await page.evaluate(async (v) => {
    const load = (f) => import(`/src/${f}.js?v=${v}`);
    const [S, I, E, C, M, U] = await Promise.all(["share", "i18n", "engine", "coin-data", "markets-engine", "universe"].map(load));
    await load("i18n-markets");
    let snap = null;
    window.cards = {
      /** Loads one coin or stock; false when a source that counts in the score didn't answer. */
      async load(type, id) {
        if (type === "coin") { const { c, meta } = await C.loadCoin(id); this.now = { c, logo: meta.logoLarge }; return meta.ghStatus === "ok" || meta.ghStatus === "none"; }
        snap = snap || await (await fetch("/markets.json")).json();
        const stock = U.stockByTicker(id), kind = stock ? "stock" : U.isCommodity(id) ? "commodity" : "etf";
        const entry = stock ? { t: id, name: stock[1], sector: stock[2], ...snap.stocks[id] } : { t: id, name: U.etfByTicker(id).name, ...snap.etfs[id] };
        this.now = { c: M.normalizeAsset(entry, kind) }; // without prices, as for a visitor with no price key
        return M.score(this.now.c, "longterm").coverage > 0; // no data is not a score of 1
      },
      async draw(type, profile, lang) {
        I.setLang(lang);
        const { c, logo } = this.now, X = type === "coin" ? E : M, r = X.score(c, profile), [verdict, vKey] = X.verdict(r.total);
        const label = r.profile.label, name = c.name;
        const cv = await S.drawCard({ name, symbol: type === "coin" ? c.symbol : c.t, kind: type === "coin" ? I.t("nav_crypto") : I.t("m_kind_" + c.kind), score: r.total, vKey, verdict, profile: label, capped: r.caps.length > 0, coverage: r.coverage, factors: r.factors, logo }, "wide", false);
        return { score: r.total, title: `${name}: ${r.total.toFixed(1)}/10 · Zygos`, text: `${I.t("fitFor", verdict, label)}. ${I.t("share_foot")}`, w: cv.width, h: cv.height, jpg: cv.toDataURL("image/jpeg", 0.88).split(",")[1] };
      },
    };
  }, version);

  for (const [type, id] of [...wanted(TICKERS).map((t) => ["asset", t]), ...wanted(COINS).map((c) => ["coin", c])]) {
    if (failed >= 4) { console.warn("A source is down: the rest is left out this run"); break; }
    if (Date.now() > STOP) { console.warn("Out of time: the rest is left out this run"); break; }
    try {
      let ok;
      for (let attempt = 0; ; attempt++) {
        try { ok = await page.evaluate(([a, b]) => window.cards.load(a, b), [type, id]); break; }
        catch (e) { if (attempt >= 2) throw e; await sleep(20_000); } // CoinGecko's free limit counts by the minute
      }
      if (!ok) throw new Error("incomplete data");
      for (const profile of ["aggressive", "defensive", "longterm"]) {
        const key = cardKey(type, id, profile);
        for (const lang of LANGS) {
          const { score, jpg, ...card } = await page.evaluate((a) => window.cards.draw(...a), [type, profile, lang]);
          const file = cardPath(key, lang), image = file.replace(/html$/, "jpg");
          writeFileSync(join(out, image), Buffer.from(jpg, "base64"));
          writeFileSync(join(out, file), cardPage({ key, lang, image: `${image}?v=${Date.now()}`, ...card }, site, version));
          scores[key] = Math.round(score * 10) / 10;
        }
      }
      failed = 0;
    } catch (e) { failed++; console.warn(`${id}: ${e.message.split("\n")[0]}`); }
    if (type === "coin") await sleep(2500);
  }
} finally { await browser.close(); server.close(); }
writeFileSync(join(out, "s", "index.json"), JSON.stringify({ made: new Date().toISOString(), scores }));
console.log(`Share cards: ${Object.keys(scores).length} scores in ${LANGS.length} languages`);
if (!Object.keys(scores).length) process.exit(1);
