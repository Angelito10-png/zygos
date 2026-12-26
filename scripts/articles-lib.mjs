/**
 * Articles: turns the Markdown files in articles/ into static pages at build time.
 * Pure functions (no file access) so every rule is unit-tested; build-articles.mjs does the reading and writing.
 *
 * An article is a .md file with a small front matter block:
 *   ---
 *   title: "…"            (required)
 *   subtitle: "…"         (optional, shown under the title)
 *   date: 2026-12-20      (required, YYYY-MM-DD)
 *   slug: my-article      (optional, defaults to the file name; becomes articles/<slug>.html)
 *   description: "…"      (optional, for Google and link previews; defaults to the subtitle)
 *   image: chart.png      (optional, a file in articles/img/ used for link previews)
 *   draft: true           (optional, skipped by the build)
 *   ---
 * An English version sits next to it with ".en.md" instead of ".md" (2026-12-20-defi.md → 2026-12-20-defi.en.md).
 * It needs only title (subtitle and description optional) and shares the Greek article's page, date and slug;
 * the page shows the version that matches the language switch, Greek when there is no English one.
 * The body supports ## and ### headings, paragraphs, - and 1. lists, tables, --- rules,
 * images ![alt](file.png) from articles/img/, links [text](https://…), **bold** and *italic*.
 */

export const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** Split the front matter from the body. Values may be quoted; unknown keys are kept. */
export function parseFrontMatter(src) {
  const text = String(src).replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const m = text.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!m) return { meta: {}, body: text };
  const meta = {};
  for (const line of m[1].split("\n")) {
    const kv = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
    if (!kv) continue;
    let v = kv[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1).replace(/\\"/g, '"');
    meta[kv[1]] = v === "true" ? true : v === "false" ? false : v;
  }
  return { meta, body: text.slice(m[0].length) };
}

export const slugify = (s) => String(s).toLowerCase().replace(/\.md$/, "").replace(/^\d{4}-\d{2}-\d{2}-/, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

/** Only web links and plain relative file names; anything else (javascript:, data:…) is dropped. */
export function safeHref(u) {
  const s = String(u).trim();
  if (/^https?:\/\//i.test(s) || /^mailto:/i.test(s)) return s;
  if (/^[\w./#-]+$/.test(s) && !s.includes("..") && !/^\/\//.test(s)) return s;
  return null;
}

/** Bold, italic, links and inline code inside one line of text. Text is escaped first. */
export function inline(s, opts = {}) {
  const codes = [];
  let out = esc(s).replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (all, label, url) => {
    const h = safeHref(url.replace(/&amp;/g, "&"));
    if (!h) return label;
    const ext = /^https?:/i.test(h);
    return `<a href="${esc(h)}"${ext ? ' target="_blank" rel="noopener"' : ""}>${label}</a>`;
  });
  out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/(^|[^*\w])\*(?=\S)([^*\n]+?)(?<=\S)\*(?!\w)/g, "$1<em>$2</em>");
  return out.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[i]}</code>`);
}

const isTableRow = (l) => /^\s*\|.*\|\s*$/.test(l);
const isRule = (l) => /^\s*(---+|\*\*\*+)\s*$/.test(l);
const cells = (l) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());

/**
 * Markdown body → HTML. imgSrc maps an image file name to its URL on the page.
 * Returns { html, images } so the build can copy the images an article uses.
 */
export function mdToHtml(md, { imgSrc = (f) => f } = {}) {
  const lines = String(md).replace(/\r\n?/g, "\n").split("\n");
  const out = [], images = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    let m;
    if ((m = line.match(/^(#{1,4})\s+(.*)$/))) {
      const level = Math.min(4, Math.max(2, m[1].length)); // the page title is the only h1
      out.push(`<h${level}>${inline(m[2])}</h${level}>`); i++; continue;
    }
    if (isRule(line)) { out.push("<hr>"); i++; continue; }
    if ((m = line.match(/^!\[([^\]]*)\]\(([^)\s]+)\)\s*$/))) {
      const file = safeHref(m[2]);
      if (file) {
        if (!/^https?:/i.test(file)) images.push(file);
        out.push(`<figure><img src="${esc(/^https?:/i.test(file) ? file : imgSrc(file))}" alt="${esc(m[1])}" loading="lazy">${m[1] ? `<figcaption>${inline(m[1])}</figcaption>` : ""}</figure>`);
      }
      i++; continue;
    }
    if (isTableRow(line) && i + 1 < lines.length && /^\s*\|?\s*:?-{3,}/.test(lines[i + 1])) {
      const head = cells(line);
      const align = cells(lines[i + 1]).map((c) => (/^:-+:$/.test(c) ? "center" : /-:$/.test(c) ? "right" : ""));
      i += 2;
      const rows = [];
      while (i < lines.length && isTableRow(lines[i])) rows.push(cells(lines[i++]));
      const td = (tag, c, j) => `<${tag}${align[j] ? ` style="text-align:${align[j]}"` : ""}>${inline(c)}</${tag}>`;
      out.push(`<div class="art-table"><table><thead><tr>${head.map((c, j) => td("th", c, j)).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, j) => td("td", c, j)).join("")}</tr>`).join("")}</tbody></table></div>`);
      continue;
    }
    if (/^\s*[-*]\s+/.test(line) || /^\s*\d+[.)]\s+/.test(line)) {
      const ordered = /^\s*\d+[.)]\s+/.test(line);
      const re = ordered ? /^\s*\d+[.)]\s+/ : /^\s*[-*]\s+/;
      const items = [];
      while (i < lines.length && lines[i].trim() && (re.test(lines[i]) || /^\s{2,}\S/.test(lines[i]))) {
        if (re.test(lines[i])) items.push(lines[i].replace(re, "")); else items[items.length - 1] += " " + lines[i].trim();
        i++;
      }
      const tag = ordered ? "ol" : "ul";
      out.push(`<${tag}>${items.map((x) => `<li>${inline(x)}</li>`).join("")}</${tag}>`);
      continue;
    }
    // paragraph: consecutive plain lines
    const para = [];
    while (i < lines.length && lines[i].trim() && !/^#{1,4}\s/.test(lines[i]) && !isRule(lines[i]) && !isTableRow(lines[i]) && !/^\s*([-*]|\d+[.)])\s+/.test(lines[i]) && !/^!\[/.test(lines[i])) para.push(lines[i++].trim());
    if (!para.length) { out.push(`<p>${inline(lines[i++].trim())}</p>`); continue; }
    out.push(`<p>${para.map((p) => inline(p)).join("<br>")}</p>`);
  }
  return { html: out.join("\n"), images };
}

/** Rough reading time in minutes (220 words a minute, at least 1). */
export const readingMinutes = (md) => Math.max(1, Math.round(String(md).split(/\s+/).filter(Boolean).length / 220));

/** Greek date, e.g. 20 Δεκεμβρίου 2026. */
const MONTHS_EL = ["Ιανουαρίου", "Φεβρουαρίου", "Μαρτίου", "Απριλίου", "Μαΐου", "Ιουνίου", "Ιουλίου", "Αυγούστου", "Σεπτεμβρίου", "Οκτωβρίου", "Νοεμβρίου", "Δεκεμβρίου"];
export function dateEl(iso) {
  const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${Number(m[3])} ${MONTHS_EL[Number(m[2]) - 1]} ${m[1]}` : String(iso);
}

/** English date, e.g. 20 December 2026. */
const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export function dateEn(iso) {
  const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${Number(m[3])} ${MONTHS_EN[Number(m[2]) - 1]} ${m[1]}` : String(iso);
}

/** True for an English version file (name ends in .en.md). */
export const isTranslation = (fileName) => /\.en\.md$/i.test(fileName);

/** Read an English version. Throws with the file name when the title is missing. */
export function loadTranslation(fileName, src) {
  const { meta, body } = parseFrontMatter(src);
  if (!meta.title) throw new Error(`${fileName}: missing "title" in the front matter`);
  const description = meta.description || meta.subtitle || "";
  return { file: fileName, title: meta.title, subtitle: meta.subtitle || "", description, body, minutes: readingMinutes(body) };
}

/**
 * Give each article its English version (a.en), matched by file name. An English file without a Greek article
 * is an error; one whose Greek article is a draft is skipped with it.
 */
export function attachTranslations(list, translations, allFiles = []) {
  const byFile = new Map(list.map((a) => [a.file, a]));
  for (const tr of translations) {
    const original = tr.file.replace(/\.en\.md$/i, ".md");
    const a = byFile.get(original);
    if (a) a.en = tr;
    else if (!allFiles.includes(original)) throw new Error(`${tr.file}: there is no Greek article ${original} for this English version`);
  }
  return list;
}

/**
 * Read one article file. Returns null for drafts; throws with the file name when a required field is missing,
 * so a broken article stops the build with a clear message instead of publishing a blank page.
 */
export function loadArticle(fileName, src) {
  const { meta, body } = parseFrontMatter(src);
  if (meta.draft === true) return null;
  if (!meta.title) throw new Error(`${fileName}: missing "title" in the front matter`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(meta.date || ""))) throw new Error(`${fileName}: "date" must be YYYY-MM-DD`);
  const slug = slugify(meta.slug || fileName);
  if (!slug) throw new Error(`${fileName}: could not make a page name from it`);
  const description = meta.description || meta.subtitle || "";
  return { file: fileName, slug, title: meta.title, subtitle: meta.subtitle || "", date: meta.date, description, image: meta.image || "", body, minutes: readingMinutes(body) };
}

/** Newest first; same day → by title. Duplicate slugs are an error. */
export function sortArticles(list) {
  const seen = new Map();
  for (const a of list) { if (seen.has(a.slug)) throw new Error(`Two articles use the page name "${a.slug}": ${seen.get(a.slug)} and ${a.file}`); seen.set(a.slug, a.file); }
  return [...list].sort((a, b) => (a.date === b.date ? a.title.localeCompare(b.title, "el") : a.date < b.date ? 1 : -1));
}

/* ---------------------------------------------------------------- page templates */

const NAV = [["crypto.html", "nav_crypto", "Crypto"], ["markets.html", "nav_markets", "Stocks &amp; ETFs", "nav_marketsS", "Stocks"], ["portfolio.html", "nav_portfolio", "Portfolio"], ["tax.html", "nav_tax", "Crypto tax", "nav_taxS", "Tax"], ["learn.html", "nav_learn", "Learn"]];
const LEARN = [["invest.html", "nav_invest", "How to invest"], ["library.html", "nav_library", "Library"], ["articles.html", "nav_articles", "Articles"], ["news.html", "nav_news", "News"]];
/** One menu link. A second, shorter label (phones) is optional. */
const navLink = (root, [p, k, label, kShort, short], current = "") => `    <a data-nav="${root}${p}" href="${root}${p}"${current ? ` aria-current="${current}"` : ""}${kShort ? `><span class="nav-l" data-i18n="${k}">${label}</span><span class="nav-s" data-i18n="${kShort}">${short}</span></a>` : ` data-i18n="${k}">${label}</a>`}`;

const ICON = "data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 64 64%22%3E%3Crect x=%222%22 y=%222%22 width=%2260%22 height=%2260%22 rx=%228%22 fill=%22%231a1814%22/%3E%3Cg fill=%22none%22 stroke=%22%23f2ede3%22 stroke-width=%223.4%22 stroke-linecap=%22round%22 stroke-linejoin=%22round%22%3E%3Cpath d=%22M32 14v32M23 48h18M12 20h40%22/%3E%3Cpath d=%22M12 20 7.5 33M12 20l4.5 13M52 20l-4.5 13M52 20l4.5 13%22 stroke-width=%222.2%22/%3E%3C/g%3E%3Cpath fill=%22%232a3d9e%22 d=%22M6 33h12a6 6 0 0 1-12 0zM46 33h12a6 6 0 0 1-12 0z%22/%3E%3Ccircle cx=%2232%22 cy=%2213%22 r=%223.4%22 fill=%22%232a3d9e%22/%3E%3C/svg%3E";

const PREFS = `<details class="prefs" id="prefs">
    <summary data-i18n-aria="prefs_aria" aria-label="Settings, EN"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1.5 4.5h6M11.5 4.5h3M1.5 11.5h3M8.5 11.5h6"/><circle cx="9.5" cy="4.5" r="2"/><circle cx="6.5" cy="11.5" r="2"/></svg><span class="prefs-lang" aria-hidden="true"></span></summary>
    <div class="prefs-pop toggles">
      <span class="l" data-i18n="language">Language</span>
      <div class="tgl" role="group" data-i18n-aria="language" aria-label="Language">
        <button type="button" data-lang="en" aria-pressed="true" lang="en">EN</button>
        <button type="button" data-lang="el" aria-pressed="false" lang="el">ΕΛ</button>
      </div>
      <span class="l" data-i18n="theme">Theme</span>
      <div class="tgl" role="group" data-i18n-aria="theme" aria-label="Theme">
        <button type="button" data-theme-btn="system" aria-pressed="true" data-i18n-aria="themeSystem" aria-label="System" title="System"><svg viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="2.5" width="13" height="9" rx="1.5"/><path d="M5.5 14h5M8 11.5V14"/></svg></button>
        <button type="button" data-theme-btn="light" aria-pressed="false" data-i18n-aria="themeLight" aria-label="Light" title="Light"><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="3"/><path d="M8 1v1.5M8 13.5V15M1 8h1.5M13.5 8H15M3 3l1 1M12 12l1 1M3 13l1-1M12 4l1-1"/></svg></button>
        <button type="button" data-theme-btn="dark" aria-pressed="false" data-i18n-aria="themeDark" aria-label="Dark" title="Dark"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M13.5 10A6 6 0 0 1 6 2.5a6 6 0 1 0 7.5 7.5z"/></svg></button>
      </div>
    </div>
  </details>`;

/** The page shell shared with the rest of the site. root is "" for articles.html and "../" for articles/<slug>.html. */
function shell({ root, path, title, description, image, ogType = "website", jsonLd, main, titles = null }) {
  const url = `__SITE__/${path}`;
  const img = image ? `__SITE__/articles/img/${encodeURI(image)}` : "__SITE__/icons/og.png";
  return `<!doctype html>
<html lang="el">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${url}">
<link rel="alternate" type="application/rss+xml" title="Zygos · Άρθρα" href="__SITE__/articles/feed.xml">
<link rel="icon" href="${ICON}">
<link rel="manifest" href="${root}manifest.webmanifest">
<meta name="theme-color" content="#f2ede3" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#13120f" media="(prefers-color-scheme: dark)">
<link rel="apple-touch-icon" href="${root}icons/apple-touch-icon.png">
<meta property="og:type" content="${ogType}">
<meta property="og:site_name" content="Zygos">
<meta property="og:locale" content="el_GR">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${img}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${img}">
<link rel="preload" href="${root}fonts/literata-greek-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="${root}fonts/commissioner-greek-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${root}styles.css?v=__V__">
<script src="${root}src/arrive.js?v=__V__" data-app="articles-app.js"></script>
<script>try{var th=localStorage.getItem("cs-theme");if(th==="light"||th==="dark")document.documentElement.dataset.theme=th;}catch(e){}</script>${jsonLd ? `\n<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, "\\u003c")}</script>` : ""}
</head>
<body>
<a class="skip" href="#content" data-i18n="skip">Skip to content</a>
<div class="wrap">
  <nav class="sections" data-root="${root}" data-i18n-aria="navAria" aria-label="Sections">
${NAV.map((n) => navLink(root, n, n[0] === "learn.html" ? "true" : "")).join("\n")}
  </nav>
  ${PREFS}
  <nav class="subnav" data-i18n-aria="nav_learn" aria-label="Learn">
${LEARN.map((n) => navLink(root, n, n[0] === "articles.html" ? "page" : "")).join("\n")}
  </nav>
${main}
  <p class="foot"><span data-i18n="art_foot">Articles are for information only; they are not financial or tax advice.</span> <a data-nav="${root}how-it-was-built.html" href="${root}how-it-was-built.html" data-i18n="howBuilt">How it was built</a> · <a href="https://github.com/Angelito10-png/zygos" target="_blank" rel="noopener" data-i18n="sourceCode">Source code</a> · <a data-nav="${root}privacy.html" href="${root}privacy.html" data-i18n="privacy">Privacy</a></p>
</div>
${titles ? `<script type="application/json" id="art-titles">${JSON.stringify(titles).replace(/</g, "\\u003c")}</script>\n` : ""}<script type="module" src="${root}src/articles-app.js?v=__V__"></script>
<script type="module" src="${root}src/account.js?v=__V__"></script>
<script type="module" src="${root}src/visits.js?v=__V__"></script>
<script type="module" src="${root}src/helpbot.js?v=__V__"></script>
</body>
</html>
`;
}

function subscribeBox(substack) {
  const u = substack && /^https:\/\//.test(substack) ? substack : null;
  return u ? `<aside class="panel art-sub"><p data-i18n="art_subTxt">Get every new article by email. It is free.</p><a class="btn primary" href="${esc(u)}" target="_blank" rel="noopener" data-i18n="art_subBtn">Sign up free</a></aside>` : "";
}

/** One article's page (articles/<slug>.html). */
export function renderArticle(a, { substack = "" } = {}) {
  const version = (v, lang) => {
    const { html } = mdToHtml(v.body, { imgSrc: (f) => "img/" + f });
    const date = lang === "en" ? dateEn(a.date) : dateEl(a.date);
    const read = lang === "en" ? `${v.minutes} min read` : `${v.minutes}′ ανάγνωση`;
    return `  <article class="art" lang="${lang}" data-art-lang="${lang}"${lang === "en" ? " hidden" : ""}>
    <header class="art-head">
      <h1>${inline(v.title)}</h1>
      ${v.subtitle ? `<p class="art-sub-title">${inline(v.subtitle)}</p>` : ""}
      <p class="art-meta muted"><time datetime="${esc(a.date)}">${esc(date)}</time> · ${read}</p>
    </header>
    <div class="art-body">
${html}
    </div>
  </article>`;
  };
  const main = `  <header class="top art-top" id="content" tabindex="-1">
    <div>
      <div class="eyebrow"><a href="../articles.html" data-nav="../articles.html" data-i18n="art_back">All articles</a></div>
    </div>
  </header>
${a.en ? "" : `  <p class="muted art-lang art-only-el" data-i18n="art_greekOnly">This article is only in Greek for now.</p>\n`}
${version(a, "el")}${a.en ? "\n" + version(a.en, "en") : ""}
  ${subscribeBox(substack)}`;
  const jsonLd = { "@context": "https://schema.org", "@type": "Article", headline: a.title, description: a.description, datePublished: a.date, inLanguage: a.en ? ["el", "en"] : "el", author: { "@type": "Organization", name: "Zygos" }, mainEntityOfPage: `__SITE__/articles/${a.slug}.html` };
  return shell({ root: "../", path: `articles/${a.slug}.html`, title: `${a.title} · Zygos`, description: a.description, image: a.image, ogType: "article", jsonLd, main, titles: a.en ? { el: `${a.title} · Zygos`, en: `${a.en.title} · Zygos` } : null });
}

/** The list of articles (articles.html), newest first. */
export function renderIndex(list, { substack = "" } = {}) {
  const items = list.length
    ? list.map((a) => {
      const card = (v, lang) => `<span class="art-card-in" lang="${lang}" data-art-lang="${lang}"${lang === "en" ? " hidden" : ""}>
        <span class="art-meta muted"><time datetime="${esc(a.date)}">${esc(lang === "en" ? dateEn(a.date) : dateEl(a.date))}</time> · ${v.minutes}′${lang === "el" && !a.en ? ' <span class="art-el-tag" data-i18n="art_inGreek"></span>' : ""}</span>
        <h2>${inline(v.title)}</h2>
        ${v.subtitle ? `<p class="muted">${inline(v.subtitle)}</p>` : ""}
      </span>`;
      return `    <a class="panel art-card" href="articles/${esc(a.slug)}.html">
      ${card(a, "el")}${a.en ? "\n      " + card(a.en, "en") : ""}
    </a>`;
    }).join("\n")
    : `    <p class="panel muted" data-i18n="art_none">No articles yet.</p>`;
  const main = `  <header class="top" id="content" tabindex="-1">
    <div>
      <div class="eyebrow" data-i18n="art_eyebrow">Notes from Zygos</div>
      <h1 data-i18n="art_h1">Articles</h1>
      <p data-i18n="art_lede">Crypto and investing explained in plain words: what the numbers say, what changes for you, and the risks.</p>
    </div>
  </header>

  <section class="art-list" aria-label="Articles" data-i18n-aria="art_h1">
${items}
  </section>
  ${subscribeBox(substack)}`;
  return shell({ root: "", path: "articles.html", title: "Zygos · Άρθρα", description: "Άρθρα για crypto και επενδύσεις με απλά λόγια: τι λένε τα νούμερα, τι αλλάζει για σένα και ποιοι είναι οι κίνδυνοι.", main });
}

/** RSS 2.0 feed of the newest 20 articles (articles/feed.xml). */
export function renderFeed(list, site) {
  const base = String(site || "__SITE__").replace(/\/$/, "");
  const x = (s) => esc(s);
  const items = list.slice(0, 20).map((a) => `  <item>
    <title>${x(a.title)}</title>
    <link>${base}/articles/${a.slug}.html</link>
    <guid isPermaLink="true">${base}/articles/${a.slug}.html</guid>
    <pubDate>${new Date(a.date + "T08:00:00Z").toUTCString()}</pubDate>
    <description>${x(a.description)}</description>
  </item>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
<channel>
  <title>Zygos · Άρθρα</title>
  <link>${base}/articles.html</link>
  <description>Crypto και επενδύσεις με απλά λόγια.</description>
  <language>el</language>
${items}
</channel>
</rss>
`;
}
