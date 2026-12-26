/** The cards that lead to a section: on the home page and on the Learn page. */
import { t, getLang } from "./i18n.js?v=cef3f49";
import { el } from "./ui.js?v=cef3f49";

/** Line icons by page. The first five are also in the menu (styles.css, "menu icons"). */
export const ICONS = {
  crypto: '<circle cx="12" cy="12" r="8.5"/><path d="M9.5 8h4a2 2 0 0 1 0 4h-4m0 0h4.5a2 2 0 0 1 0 4H9.5m0-8v8m1.5-9.5v1.5m0 8v1.5"/>',
  markets: '<path d="M4 19V5m0 14h16"/><path d="M7 15l4-4 3 3 5-6"/>',
  portfolio: '<rect x="3.5" y="7.5" width="17" height="12" rx="1.5"/><path d="M8.5 7.5V5.8a1.3 1.3 0 0 1 1.3-1.3h4.4a1.3 1.3 0 0 1 1.3 1.3v1.7M3.5 12.5h17M12 11.5v2.5"/>',
  tax: '<path d="M6 3.5h12v17l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4-2 1.4z"/><path d="M9.5 14.5l5-6"/><circle cx="9.8" cy="9" r="1"/><circle cx="14.2" cy="14" r="1"/>',
  learn: '<path d="M12 6.5C10 5 7 4.5 4 4.8v13.4c3-.3 6 .2 8 1.8 2-1.6 5-2.1 8-1.8V4.8c-3-.3-6 .2-8 1.7zM12 6.5V20"/>',
  compare: '<path d="M12 4v16M8 20h8M4 7h16M4 7l-2.5 6h5zM20 7l-2.5 6h5z"/>',
  ranking: '<path d="M3.5 19.5h17M5 19.5v-6h4.6v6M9.6 19.5v-13h4.8v13M14.4 19.5v-9H19v9"/>',
  invest: '<path d="M4 19h16"/><rect x="5.5" y="13" width="3" height="6"/><rect x="10.5" y="9" width="3" height="10"/><rect x="15.5" y="5" width="3" height="14"/>',
  library: '<path d="M5 4.5h4v15H5zM10 4.5h4v15h-4z"/><path d="M15.2 5.6l3.8-1 3.9 14.6-3.9 1z"/>',
  articles: '<path d="M6 3.5h9l3 3v14H6z"/><path d="M15 3.5v3h3M9 11h6M9 14.5h6M9 18h4"/>',
  news: '<path d="M4 6h16M4 10h16M4 14h10"/><path d="M4 18h6"/>',
};

/** A page's address, carrying the language. */
export const href = (page, params = {}) => {
  const p = new URLSearchParams(params);
  if (getLang() !== "en") p.set("lang", getLang());
  const q = p.toString();
  return page + (q ? "?" + q : "");
};

function icon(k) {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true"); s.setAttribute("class", "card-ic");
  s.innerHTML = ICONS[k]; // fixed markup above, no user data
  return s;
}

/** The arrow after a link; it moves a little when the link is pointed at. */
export const arrow = () => el("span", { class: "go-arrow", "aria-hidden": "true" }, "→");

/** One card per key; each key is also its page's name (crypto → crypto.html). */
export const sectionCards = (keys, heading = "h3") => keys.map((k) => el("a", { class: "card panel", href: href(k + ".html") },
  icon(k), el(heading, {}, t("h_c_" + k)), el("p", { class: "muted" }, t("h_c_" + k + "Txt")), el("span", { class: "card-go" }, t("h_open") + " ", arrow())));
