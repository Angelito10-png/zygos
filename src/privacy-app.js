/** The privacy page: static text (i18n-privacy.js) with the language and theme switches. Update the text whenever the app starts to keep or send something new. */
import { t } from "./i18n.js?v=7aaf07f";
import "./i18n-markets.js?v=7aaf07f"; // the menu
import "./i18n-site.js?v=7aaf07f";
import "./i18n-privacy.js?v=7aaf07f";
import { initChrome } from "./ui.js?v=7aaf07f";

const title = () => { document.title = t("pv_title"); };
initChrome(title);
title();
