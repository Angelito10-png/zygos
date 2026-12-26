/** The privacy page: static text (i18n-privacy.js) with the language and theme switches. Update the text whenever the app starts to keep or send something new. */
import { t } from "./i18n.js?v=__V__";
import "./i18n-markets.js?v=__V__"; // the menu
import "./i18n-site.js?v=__V__";
import "./i18n-privacy.js?v=__V__";
import { initChrome } from "./ui.js?v=__V__";

const title = () => { document.title = t("pv_title"); };
initChrome(title);
title();
