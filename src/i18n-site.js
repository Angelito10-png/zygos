/**
 * Translations for the site-wide pieces: the home page, the investing guide and calculator,
 * and accounts. Merged into the app dictionaries like i18n-markets.js.
 */
import { LANGS } from "./i18n.js?v=__V__";

const en = {
  nav_home: "Home", nav_invest: "How to invest", skip: "Skip to content",
  nav_library: "Library", lib_title: "Zygos · Library",
  nav_articles: "Articles", art_title: "Zygos · Articles",
  nav_news: "News", news_title: "Zygos · News",
  news_eyebrow: "Headlines", news_h1: "News",
  news_lede: "Recent headlines on crypto, stocks and the economy, collected from free public sources.",
  news_crypto: "Crypto", news_stocks: "Stocks", news_economy: "Economy",
  news_none: "No headlines right now.", news_note: "Updated every few hours. Not investment advice.",
};

const el = {
  nav_home: "Αρχική", nav_invest: "Πώς να επενδύσεις", skip: "Μετάβαση στο περιεχόμενο",
  nav_library: "Βιβλιοθήκη", lib_title: "Zygos · Βιβλιοθήκη",
  nav_articles: "Άρθρα", art_title: "Zygos · Άρθρα",
  nav_news: "Ειδήσεις", news_title: "Zygos · Ειδήσεις",
  news_eyebrow: "Τίτλοι", news_h1: "Ειδήσεις",
  news_lede: "Πρόσφατοι τίτλοι για κρύπτο, μετοχές και την οικονομία, από δωρεάν δημόσιες πηγές.",
  news_crypto: "Κρύπτο", news_stocks: "Μετοχές", news_economy: "Οικονομία",
  news_none: "Δεν υπάρχουν τίτλοι αυτή τη στιγμή.", news_note: "Ενημερώνεται κάθε λίγες ώρες. Δεν αποτελεί επενδυτική συμβουλή.",
};

export const SITE_KEYS = { en, el };
for (const lang of LANGS) Object.assign(globalThis.I18N?.[lang] || (globalThis.I18N = {})[lang] || {}, SITE_KEYS[lang]);
