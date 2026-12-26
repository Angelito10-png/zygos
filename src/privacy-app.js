/** The privacy page: static text (i18n-privacy.js) with the language and theme switches. Update the text whenever the app starts to keep or send something new. */
import { t } from "./i18n.js?v=cef3f49";
import "./i18n-markets.js?v=cef3f49"; // the menu
import "./i18n-site.js?v=cef3f49";
import "./i18n-privacy.js?v=cef3f49";
import { initChrome } from "./ui.js?v=cef3f49";

const title = () => { document.title = t("pv_title"); };
initChrome(title);
title();
