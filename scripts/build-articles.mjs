/**
 * Build the Articles section: articles/*.md → <out>/articles.html, <out>/articles/<slug>.html,
 * <out>/articles/feed.xml, and copies the images each article uses from articles/img/.
 * Usage: node scripts/build-articles.mjs <out-dir>   (the deploy runs it on _site; "." builds a local preview)
 * Fails with the file name when an article is broken, so a bad article never replaces the live section.
 */
import { readFileSync, writeFileSync, readdirSync, mkdirSync, copyFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { loadArticle, loadTranslation, attachTranslations, isTranslation, sortArticles, renderArticle, renderIndex, renderFeed, mdToHtml } from "./articles-lib.mjs";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(repo, "articles");
const out = process.argv[2];
if (!out) { console.error("Usage: node scripts/build-articles.mjs <out-dir>"); process.exit(1); }

const settings = existsSync(join(src, "settings.json")) ? JSON.parse(readFileSync(join(src, "settings.json"), "utf8")) : {};
const opts = { substack: settings.substack || "" };

const files = existsSync(src) ? readdirSync(src).filter((f) => f.endsWith(".md") && f.toLowerCase() !== "readme.md") : [];
const read = (f) => readFileSync(join(src, f), "utf8");
const list = sortArticles(files.filter((f) => !isTranslation(f)).map((f) => loadArticle(f, read(f))).filter(Boolean));
attachTranslations(list, files.filter(isTranslation).map((f) => loadTranslation(f, read(f))), files);

mkdirSync(join(out, "articles", "img"), { recursive: true });
for (const a of list) {
  const images = [...mdToHtml(a.body).images, ...(a.en ? mdToHtml(a.en.body).images : [])];
  for (const img of new Set([...images, ...(a.image ? [a.image] : [])])) {
    const from = join(src, "img", img);
    if (!existsSync(from)) throw new Error(`${a.file}: image "${img}" is not in articles/img/`);
    copyFileSync(from, join(out, "articles", "img", img));
  }
  writeFileSync(join(out, "articles", a.slug + ".html"), renderArticle(a, opts));
}
writeFileSync(join(out, "articles.html"), renderIndex(list, opts));
writeFileSync(join(out, "articles", "feed.xml"), renderFeed(list, process.env.SITE_URL));
console.log(`Articles: ${list.length} published${list.length ? " (" + list.map((a) => a.slug + (a.en ? " +en" : "")).join(", ") + ")" : ""}`);
