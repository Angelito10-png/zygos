/**
 * Write sitemap.xml and robots.txt, so search engines find every page of the built site.
 * Usage: node scripts/build-sitemap.mjs <site-dir> <site-url>
 */
import { readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** Page files (relative to the site's root) → sitemap XML. */
export function sitemap(pages, site) {
  const base = site.replace(/\/$/, "");
  const urls = [...pages].sort().map((p) => `  <url><loc>${base}/${p === "index.html" ? "" : p}</loc></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [out, site] = process.argv.slice(2);
  if (!out || !site) { console.error("Usage: node scripts/build-sitemap.mjs <site-dir> <site-url>"); process.exit(1); }
  const pages = readdirSync(out, { recursive: true }).map((f) => f.replaceAll("\\", "/")).filter((f) => f.endsWith(".html"));
  writeFileSync(join(out, "sitemap.xml"), sitemap(pages, site));
  writeFileSync(join(out, "robots.txt"), `User-agent: *\nAllow: /\n\nSitemap: ${site.replace(/\/$/, "")}/sitemap.xml\n`);
  console.log(`Sitemap: ${pages.length} pages`);
}
