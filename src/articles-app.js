/** Articles pages (built from articles/*.md by scripts/build-articles.mjs): language and theme toggles,
 *  and the article text itself: the English version when English is on and one exists, Greek otherwise. */
import { t, getLang } from "./i18n.js?v=cef3f49";
import "./i18n-markets.js?v=cef3f49";
import { initChrome } from "./ui.js?v=cef3f49";

const titles = (() => { try { return JSON.parse(document.getElementById("art-titles")?.textContent || "null"); } catch { return null; } })();

function show() {
  const lang = getLang();
  // each parent holds one Greek block and maybe one English block (an article page, or one card on the list)
  const parents = new Set([...document.querySelectorAll("[data-art-lang]")].map((n) => n.parentElement));
  for (const p of parents) {
    const blocks = [...p.children].filter((n) => n.dataset.artLang);
    const want = blocks.some((n) => n.dataset.artLang === lang) ? lang : "el";
    for (const n of blocks) n.hidden = n.dataset.artLang !== want;
  }
  if (document.querySelector(".art-list")) document.title = t("art_title");
  else if (titles) document.title = titles[lang] || titles.el;
}
initChrome(show);
show();
