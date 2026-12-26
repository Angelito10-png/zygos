/**
 * Market news page: crypto / stocks / economy tabs.
 * Reads market-news.json (built by scripts/fetch-market-news.mjs).
 */
import { t, getLang } from "./i18n.js?v=cef3f49";
import "./i18n-markets.js?v=cef3f49"; // the menu labels; brings i18n-site.js along
import { initChrome, el, locale, safeUrl } from "./ui.js?v=cef3f49";

let data = null;
let current = "crypto";

function ago(iso) {
  if (!iso) return "";
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (!isFinite(s) || s < 60) return t("justNow");
  const rtf = new Intl.RelativeTimeFormat(locale(), { numeric: "auto" });
  if (s < 3600) return rtf.format(-Math.round(s / 60), "minute");
  if (s < 86400) return rtf.format(-Math.round(s / 3600), "hour");
  return rtf.format(-Math.round(s / 86400), "day");
}

function render() {
  const list = document.getElementById("newsList");
  if (!list) return;
  if (!data) { list.replaceChildren(el("p", { class: "muted" }, t("loading"))); return; }
  const items = (data[current] || []).filter((x) => safeUrl(x.url));
  if (!items.length) { list.replaceChildren(el("p", { class: "muted" }, t("news_none"))); return; }
  const ul = el("ul", { class: "news", style: "margin:0" });
  for (const it of items) {
    const a = el("a", { href: it.url, target: "_blank", rel: "noopener" }, it.title);
    const meta = el("span", { class: "muted" }, [it.source, it.published ? ago(it.published) : null].filter(Boolean).join(" · "));
    ul.append(el("li", {}, a, meta));
  }
  list.replaceChildren(ul);
}

function setTab(cat) {
  current = cat;
  document.querySelectorAll("#newsTabs button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.cat === cat)));
  render();
}

async function init() {
  document.querySelectorAll("#newsTabs button").forEach((b) => {
    b.addEventListener("click", () => setTab(b.dataset.cat));
  });
  try {
    const r = await fetch("market-news.json");
    if (r.ok) data = await r.json();
  } catch { /* missing file is fine */ }
  render();
}

initChrome(() => { document.title = t("news_title"); render(); });
init();
