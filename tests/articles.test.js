import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { parseFrontMatter, slugify, safeHref, inline, mdToHtml, loadArticle, loadTranslation, attachTranslations, isTranslation, sortArticles, renderArticle, renderIndex, renderFeed, dateEl, dateEn, readingMinutes } from "../scripts/articles-lib.mjs";
import { SITE_KEYS } from "../src/i18n-site.js?v=__V__";

test("front matter: quoted and plain values, booleans, body kept", () => {
  const { meta, body } = parseFrontMatter('---\ntitle: "Ένα: άρθρο"\ndate: 2026-12-20\ndraft: false\n---\n\nΚείμενο');
  assert.deepEqual(meta, { title: "Ένα: άρθρο", date: "2026-12-20", draft: false });
  assert.equal(body.trim(), "Κείμενο");
  assert.deepEqual(parseFrontMatter("no front matter").meta, {});
});

test("page names: from the slug or the file name, date prefix dropped, ASCII only", () => {
  assert.equal(slugify("2026-12-20-defi.md"), "defi");
  assert.equal(slugify("Bitcoin & Nasdaq 2026"), "bitcoin-nasdaq-2026");
});

test("links: web and relative files only, script links dropped", () => {
  assert.equal(safeHref("https://a.gr/x?y=1"), "https://a.gr/x?y=1");
  assert.equal(safeHref("chart.png"), "chart.png");
  assert.equal(safeHref("javascript:alert(1)"), null);
  assert.equal(safeHref("../secret"), null);
  assert.equal(inline("[x](javascript:alert)"), "x");
  assert.match(inline("[πηγή](https://a.gr)"), /<a href="https:\/\/a.gr" target="_blank" rel="noopener">πηγή<\/a>/);
});

test("text is escaped; bold, italic and code work", () => {
  assert.equal(inline("<b>hi</b> & **bold** *it*"), "&lt;b&gt;hi&lt;/b&gt; &amp; <strong>bold</strong> <em>it</em>");
  assert.equal(inline("`a*b*`"), "<code>a*b*</code>");
  assert.equal(inline("2 * 3 * 4"), "2 * 3 * 4", "lone asterisks are not italics");
});

test("markdown blocks: headings, lists, table, rule, image", () => {
  const md = "# Τίτλος\n\n## Ενότητα\n\nΠρώτη γραμμή\nδεύτερη\n\n- α\n- β\n\n1. ένα\n2. δύο\n\n| A | B |\n| --- | ---: |\n| 1 | 2 |\n\n---\n\n![Διάγραμμα](chart.png)";
  const { html, images } = mdToHtml(md, { imgSrc: (f) => "img/" + f });
  assert.match(html, /<h2>Τίτλος<\/h2>/, "only the page title is an h1");
  assert.match(html, /<h2>Ενότητα<\/h2>/);
  assert.match(html, /<p>Πρώτη γραμμή<br>δεύτερη<\/p>/);
  assert.match(html, /<ul><li>α<\/li><li>β<\/li><\/ul>/);
  assert.match(html, /<ol><li>ένα<\/li><li>δύο<\/li><\/ol>/);
  assert.match(html, /<th>A<\/th><th style="text-align:right">B<\/th>/);
  assert.match(html, /<td>1<\/td>/);
  assert.match(html, /<hr>/);
  assert.match(html, /<img src="img\/chart.png" alt="Διάγραμμα" loading="lazy">/);
  assert.deepEqual(images, ["chart.png"]);
});

test("articles: required fields, drafts skipped, newest first, duplicate pages refused", () => {
  assert.throws(() => loadArticle("a.md", "---\ndate: 2026-01-01\n---\nx"), /a.md: missing "title"/);
  assert.throws(() => loadArticle("a.md", "---\ntitle: A\ndate: 1/1/2026\n---\nx"), /YYYY-MM-DD/);
  assert.equal(loadArticle("a.md", "---\ntitle: A\ndate: 2026-01-01\ndraft: true\n---\nx"), null);
  const a = loadArticle("2026-01-01-old.md", "---\ntitle: Old\ndate: 2026-01-01\nsubtitle: Sub\n---\nx");
  const b = loadArticle("new.md", "---\ntitle: New\ndate: 2026-02-01\n---\nx");
  assert.equal(a.slug, "old"); assert.equal(a.description, "Sub");
  assert.deepEqual(sortArticles([a, b]).map((x) => x.slug), ["new", "old"]);
  assert.throws(() => sortArticles([a, { ...b, slug: "old" }]), /Two articles use the page name "old"/);
});

test("pages: article and index carry the site shell, links and previews", () => {
  const a = loadArticle("x.md", "---\ntitle: Τίτλος <1>\nsubtitle: Υπότιτλος\ndate: 2026-12-20\nimage: c.png\n---\nΚείμενο.");
  const page = renderArticle(a, { substack: "https://zygos.substack.com" });
  assert.match(page, /<h1>Τίτλος &lt;1&gt;<\/h1>/);
  assert.match(page, /data-nav="\.\.\/articles.html" href="\.\.\/articles.html" aria-current="page"/);
  assert.match(page, /\.\.\/src\/articles-app\.js\?v=__V__/);
  assert.match(page, /og:image" content="__SITE__\/articles\/img\/c.png"/);
  assert.match(page, /20 Δεκεμβρίου 2026/);
  assert.match(page, /href="https:\/\/zygos.substack.com"/);
  assert.doesNotMatch(renderArticle(a), /substack/i, "no subscribe box until a Substack address is set");
  const index = renderIndex([a]);
  assert.match(index, /href="articles\/x.html"/);
  assert.match(index, /data-nav="crypto.html"/);
  assert.match(renderIndex([]), /art_none/);
  const feed = renderFeed([a], "https://z.app/");
  assert.match(feed, /<link>https:\/\/z.app\/articles\/x.html<\/link>/);
  assert.match(feed, /<title>Τίτλος &lt;1&gt;<\/title>/);
  assert.equal(dateEl("2026-05-01"), "1 Μαΐου 2026");
  assert.equal(readingMinutes("λέξη ".repeat(660)), 3);
});

test("the articles in the repository all build, and their images exist", () => {
  const dir = new URL("../articles/", import.meta.url);
  const files = readdirSync(dir).filter((f) => f.endsWith(".md") && f.toLowerCase() !== "readme.md");
  const read = (f) => readFileSync(new URL(f, dir), "utf8");
  const list = sortArticles(files.filter((f) => !isTranslation(f)).map((f) => loadArticle(f, read(f))).filter(Boolean));
  attachTranslations(list, files.filter(isTranslation).map((f) => loadTranslation(f, read(f))), files);
  for (const a of list) {
    for (const img of [...mdToHtml(a.body).images, ...(a.en ? mdToHtml(a.en.body).images : []), ...(a.image ? [a.image] : [])]) assert.ok(existsSync(new URL("img/" + img, dir)), `${a.file}: ${img}`);
  }
});

test("articles strings exist in both languages", () => {
  for (const k of ["nav_articles", "art_title", "art_h1", "art_lede", "art_back", "art_foot", "art_subBtn", "h_c_articles", "h_c_articlesTxt"]) {
    assert.ok(SITE_KEYS.en[k], "en " + k); assert.ok(SITE_KEYS.el[k], "el " + k);
  }
});

test("English versions: paired by file name, shown next to the Greek one, Greek-only note otherwise", () => {
  assert.ok(isTranslation("2026-12-20-defi.en.md")); assert.ok(!isTranslation("2026-12-20-defi.md"));
  const a = loadArticle("2026-12-20-x.md", '---\ntitle: "Τίτλος"\ndate: 2026-12-20\n---\n\nΚείμενο');
  const b = loadArticle("2026-12-21-y.md", '---\ntitle: "Άλλο"\ndate: 2026-12-21\n---\n\nΚείμενο');
  const en = loadTranslation("2026-12-20-x.en.md", '---\ntitle: "Title"\nsubtitle: "Sub"\n---\n\nText');
  attachTranslations([a, b], [en]);
  assert.equal(a.en.title, "Title"); assert.equal(b.en, undefined);
  const page = renderArticle(a);
  assert.match(page, /<article class="art" lang="el" data-art-lang="el">/);
  assert.match(page, /<article class="art" lang="en" data-art-lang="en" hidden>/);
  assert.match(page, />20 December 2026<\/time> · 1 min read/);
  assert.match(page, /id="art-titles">\{"el":"Τίτλος · Zygos","en":"Title · Zygos"\}/);
  assert.doesNotMatch(page, /art_greekOnly/);
  assert.match(renderArticle(b), /data-i18n="art_greekOnly"/);
  assert.doesNotMatch(renderArticle(b), /data-art-lang="en"/);
  const index = renderIndex([b, a]);
  assert.match(index, /<h2>Title<\/h2>/);
  assert.equal((index.match(/data-i18n="art_inGreek"/g) || []).length, 1, "only the Greek-only article is marked");
  assert.throws(() => attachTranslations([a], [loadTranslation("2026-12-25-z.en.md", '---\ntitle: "Z"\n---\n')], ["2026-12-25-z.en.md"]), /no Greek article/);
  assert.throws(() => loadTranslation("q.en.md", "---\nsubtitle: x\n---\n"), /missing "title"/);
  assert.equal(dateEn("2026-05-01"), "1 May 2026");
});
