/** Articles pages (built from articles/*.md by scripts/build-articles.mjs): language and theme toggles only. */
import { t } from "./i18n.js?v=__V__";
import "./i18n-markets.js?v=__V__";
import { initChrome } from "./ui.js?v=__V__";

// The articles stay in Greek; only the page around them follows the language switch.
const title = () => { if (document.querySelector(".art-list")) document.title = t("art_title"); };
initChrome(title);
title();
