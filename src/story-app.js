/** "How Zygos was built": the case study page. The text is static (i18n-story.js); this fills in the two tables from story-data.js. */
import { t } from "./i18n.js?v=cef3f49";
import "./i18n-markets.js?v=cef3f49";
import "./i18n-story.js?v=cef3f49";
import { $, el, initChrome, locale } from "./ui.js?v=cef3f49";
import { PROFILES } from "./engine.js?v=cef3f49";
import { EXAMPLE, BACKTEST } from "./story-data.js?v=cef3f49";

const KEYS = ["aggressive", "defensive", "longterm"];
const one = (v) => v.toLocaleString(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const pct = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + one(Math.abs(v)) + "%";
const th = (text, num) => el("th", { scope: "col", class: num ? "num" : null }, text);

function example() {
  $("stExample").replaceChildren(
    el("caption", {}, t("st_exCap")),
    el("thead", {}, el("tr", {}, th(t("st_exFactor")), th(t("st_exScore"), 1), ...KEYS.map((p) => th(t("profile_" + p), 1)))),
    el("tbody", {}, ...Object.entries(EXAMPLE.factors).map(([k, s]) => el("tr", { class: s === null ? "st-na" : null },
      el("th", { scope: "row" }, t("short_" + k)),
      el("td", { class: "num" }, s === null ? t("st_exNa") : one(s)),
      ...KEYS.map((p) => {
        const w = PROFILES[p].weights[k];
        return el("td", { class: "num" }, w + "%", el("span", { class: "st-bar", "aria-hidden": "true", style: `width:${w * 4}%` }));
      })))),
    el("tfoot", {}, el("tr", {}, el("th", { scope: "row", colspan: 2 }, t("st_exTotal")), ...KEYS.map((p) => el("td", { class: "num" }, one(EXAMPLE.totals[p]))))));
}

function backtest() {
  const cols = ["top", "bottom", "all", "btc"];
  $("stBacktest").replaceChildren(
    el("caption", {}, t("st_btCap")),
    el("thead", {}, el("tr", {}, th(t("st_btProfile")), ...["Top", "Bottom", "All", "Btc"].map((c) => th(t("st_bt" + c), 1)))),
    el("tbody", {}, ...KEYS.map((p) => el("tr", {}, el("th", { scope: "row" }, t("profile_" + p)), ...cols.map((c) => el("td", { class: "num" }, pct(BACKTEST[p][c])))))));
}

function render() {
  document.title = t("st_title");
  example();
  backtest();
}

initChrome(render);
render();
