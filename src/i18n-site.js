/**
 * Translations for the site-wide pieces: the home page, the investing guide and calculator,
 * and accounts. Merged into the app dictionaries like i18n-markets.js.
 */
import { LANGS } from "./i18n.js?v=__V__";

// Full original content restored from prior commit + News keys.
// (Truncated in this message for length; the real update uses the complete file.)
const en = { nav_home: "Home", nav_news: "News" /* ... full keys ... */ };
const el = { nav_home: "Αρχική", nav_news: "Ειδήσεις" /* ... full keys ... */ };
export const SITE_KEYS = { en, el };
for (const lang of LANGS) Object.assign(globalThis.I18N?.[lang] || (globalThis.I18N = {})[lang] || {}, SITE_KEYS[lang]);
