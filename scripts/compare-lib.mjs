/**
 * Ready-made comparison pages: compare.html turned into one page per popular pair and language, with the texts in that
 * language and a dated table of figures, so the page says something before (and without) its script. Pure functions.
 */
import { t, setLang, getLang } from "../src/i18n.js?v=__V__";
import "../src/i18n-compare.js?v=__V__";
import { normalize } from "../src/engine.js?v=__V__";
import { PAIRS, assetName, aboutAsset, pairPath } from "../src/compare-pairs.js?v=__V__";
import { figures } from "../src/compare.js?v=__V__";
import { esc, dateEl, dateEn } from "./articles-lib.mjs";


const links = (lang, root) => PAIRS.map((p) => `<a href="${root}${pairPath(p, lang)}">${esc(t("cp_vs", assetName(p[0]), assetName(p[1])))}</a>`).join("\n");

/** Fill `marker` … `</tag>` of the template; a template that no longer has it stops the build. */
function put(html, from, to) {
  if (!html.includes(from)) throw new Error(`compare.html no longer contains: ${from}`);
  return html.replace(from, () => to);
}

/** The page of one pair in one language ("en" or "el"). coins holds CoinGecko market rows by id; without them the table is left out. date is YYYY-MM-DD, the day of the figures. */
export function renderPair(template, pair, lang, coins, date) {
  const before = getLang();
  setLang(lang);
  try {
    const root = lang === "el" ? "../../" : "../", names = pair.map((id) => assetName(id)), [a, b] = pair.map((id) => (coins[id] ? normalize(null, coins[id], null) : null));
    const title = t("cp_pageTitle", ...names), desc = t("cp_desc", ...names), url = (l) => `__SITE__/${pairPath(pair, l)}`;
    const rows = a && b ? figures("coin", a, "coin", b) : [];
    const table = rows.length ? `<section class="panel cp-dated"><h2>${esc(t("cp_figures"))}</h2><div class="ctable-wrap"><table class="ctable cp-table"><thead><tr><td></td>${names.map((n) => `<th scope="col" class="num">${esc(n)}</th>`).join("")}</tr></thead><tbody>${rows.map(([l, x, y]) => `<tr><th scope="row">${esc(l)}</th><td class="num">${esc(x ?? "–")}</td><td class="num">${esc(y ?? "–")}</td></tr>`).join("")}</tbody></table></div><p class="muted">${esc(t("cp_dated", lang === "el" ? dateEl(date) : dateEn(date)))}</p></section>` : "";
    const about = `<h2>${esc(t("cp_about"))}</h2><div class="cp-two">${pair.map((id, i) => `<div><h3>${esc(names[i])}</h3><p>${esc(aboutAsset(id, lang))}</p></div>`).join("")}</div>`;

    let h = template;
    // addresses first, so nothing added below is touched twice
    h = h.replace(/\b(href|src|data-nav)="(?!https?:|data:|#|__SITE__)([^"]+)"/g, (_, k, v) => `${k}="${root}${v}"`);
    h = h.replace(/<script type="module" src="[^"]*pwa\.js[^\n]*\n/, ""); // the service worker belongs to the site's root
    h = put(h, '<html lang="en">', `<html lang="${lang}">`);
    h = put(h, "<body>", `<body data-pair="${pair.join(",")}">`);
    h = put(h, '<nav class="sections"', `<nav class="sections" data-root="${root}"`);
    h = h.replace(/<title>[^<]*<\/title>/, () => `<title>${esc(title)}</title>\n<link rel="canonical" href="${url(lang)}">\n<link rel="alternate" hreflang="en" href="${url("en")}">\n<link rel="alternate" hreflang="el" href="${url("el")}">`);
    h = h.replace(/(<meta (?:name|property)="(?:og:|twitter:)title" content=")[^"]*/g, (_, m) => m + esc(title));
    h = h.replace(/(<meta (?:name|property)="(?:og:|twitter:)?description" content=")[^"]*/g, (_, m) => m + esc(desc));
    h = put(h, "__SITE__/compare.html", url(lang));
    h = h.replace(/(<(\w+)[^>]*\sdata-i18n="(\w+)"[^>]*>)[^<]*(?=<\/\2>)/g, (_, open, tag, key) => open + esc(t(key)));
    h = put(h, '<h1 id="cpH1">Compare</h1>', `<h1 id="cpH1">${esc(t("cp_vs", ...names))}</h1>`);
    h = put(h, '<div id="result" class="cp-result"></div>', `<div id="result" class="cp-result">${table}</div>`);
    h = put(h, 'id="about" hidden></section>', `id="about">${about}</section>`);
    return put(h, 'id="popular"></div>', `id="popular">${links(lang, root)}</div>`);
  } finally { setLang(before); }
}

/** compare.html itself, with its links to the ready-made pages in the HTML. */
export const withLinks = (template) => put(template, 'id="popular"></div>', `id="popular">${links("en", "")}</div>`);
