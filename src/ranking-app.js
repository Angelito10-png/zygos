/** Ranking page: the 100 largest coins in order of score, from the daily measurement (ranking.json, see scripts/measure-scores.mjs). */
import * as E from "./engine.js?v=cef3f49";
import { t } from "./i18n.js?v=cef3f49";
import "./i18n-scores.js?v=cef3f49";
import { $, el, store, coinLogo, safeUrl, initChrome } from "./ui.js?v=cef3f49";
import { href } from "./section-cards.js?v=cef3f49";
import { CATEGORIES } from "./categories.js?v=cef3f49";
import { PROFILE_KEYS, explain, rankTable } from "./score-history.js?v=cef3f49";
import { day, signed } from "./history-panel.js?v=cef3f49";

const TOPS = [0, 50, 20], SORTS = ["score", "change", "mcap", "month"];
const query = new URLSearchParams(location.search), pick = (v, list, or) => (list.includes(v) ? v : or);
const state = {
  profile: [query.get("profile"), store.get("cs-profile")].find((p) => PROFILE_KEYS.includes(p)) || "longterm",
  cat: pick(query.get("cat"), CATEGORIES.map((c) => c.key), ""), top: pick(Number(query.get("top")), TOPS, 0), q: "",
  sort: pick(query.get("sort"), SORTS, "score"), dir: query.get("dir") === "up" ? 1 : -1,
};
let data; // undefined = loading, null = nothing published yet

function saveUrl() {
  const p = { profile: state.profile };
  if (state.cat) p.cat = state.cat;
  if (state.top) p.top = state.top;
  if (state.sort !== "score") p.sort = state.sort;
  if (state.dir === 1) p.dir = "up";
  history.replaceState(null, "", href("ranking.html", p));
}
const change = (patch) => { Object.assign(state, patch); saveUrl(); render(); };

function changeCell(x) {
  if (x.change === null) return el("td", { class: "num muted" }, "–");
  const top = x.change ? explain(x.p, x, state.profile).parts.find((q) => (q.d > 0) === (x.change > 0)) : null;
  const size = Math.abs(x.change).toFixed(1);
  return el("td", { class: "num rk-ch", title: t("sh_from", day(x.p.d)) },
    el("span", { class: x.change > 0 ? "pos" : x.change < 0 ? "neg" : "muted", "aria-label": x.change ? t(x.change > 0 ? "rk_up" : "rk_down", size) : t("rk_same") }, x.change ? (x.change > 0 ? "▲ " : "▼ ") + size : "="),
    top ? el("small", { class: "muted" }, t("short_" + top.key)) : null);
}

function row(x, changes) {
  const [text, key] = E.verdict(x.score), month = x.i.m ?? null;
  return el("tr", {},
    el("td", { class: "num rk-pos" }, String(x.pos)),
    el("th", { scope: "row" }, el("a", { class: "rk-coin", href: href("crypto.html", { coin: x.id, profile: state.profile }) }, coinLogo(safeUrl(x.l), x.s), el("span", {}, el("b", {}, x.n), el("small", { class: "muted mono" }, x.s)))),
    el("td", { class: "rk-score" }, el("b", { class: "num" }, x.score.toFixed(1)), el("span", { class: "pill sm v-" + key }, text)),
    changes ? changeCell(x) : null,
    el("td", { class: "num rk-wide" }, E.fmtBig(x.mc)),
    el("td", { class: "num rk-wide " + (month === null ? "" : month >= 0 ? "pos" : "neg") }, month === null ? "–" : signed(month) + "%"));
}

function head(key, label, cls) {
  const on = state.sort === key, b = el("button", { type: "button", class: "rk-sort", id: "sort-" + key }, label, el("span", { "aria-hidden": "true" }, on ? (state.dir < 0 ? " ↓" : " ↑") : ""));
  b.addEventListener("click", () => { change(on ? { dir: -state.dir } : { sort: key, dir: -1 }); $("sort-" + key).focus(); });
  return el("th", { scope: "col", class: cls, "aria-sort": on ? (state.dir < 0 ? "descending" : "ascending") : null }, b);
}

function renderTable() {
  if (data === undefined) { $("rank").replaceChildren(el("div", { class: "panel skeleton" }, t("loading"))); return; }
  if (!data) { $("rank").replaceChildren(el("div", { class: "panel skeleton" }, t("rk_missing"))); return; }
  const rows = rankTable(data.coins, state), dates = data.coins.filter((x) => x.p).map((x) => x.p.d), changes = dates.length > 0;
  const since = dates.sort((a, b) => dates.filter((d) => d === b).length - dates.filter((d) => d === a).length)[0]; // the date most coins are compared with
  const clear = el("button", { type: "button", class: "ghost" }, t("rk_clear"));
  clear.addEventListener("click", () => { $("rkSearch").value = ""; change({ cat: "", top: 0, q: "" }); });
  $("rank").replaceChildren(el("section", { class: "panel" },
    el("div", { class: "section-head" }, el("h2", { "aria-live": "polite" }, t("rk_count", rows.length, E.PROFILES[state.profile].label)), el("span", { class: "muted sh-fine" }, t("rk_measured", day(data.date, true)))),
    rows.length ? el("table", { class: "ctable rk-table" },
      el("thead", {}, el("tr", {}, el("th", { scope: "col", class: "num" }, el("span", { class: "rk-place" }, t("rk_place"))), el("th", { scope: "col" }, t("rk_coin")), head("score", t("rk_score"), ""), changes ? head("change", t("rk_change"), "num") : null, head("mcap", t("rk_mcap"), "num rk-wide"), head("month", t("rk_month"), "num rk-wide"))),
      el("tbody", {}, ...rows.map((x) => row(x, changes)))) : el("div", { class: "rk-none" }, el("p", {}, t("rk_none")), clear),
    el("p", { class: "muted sh-fine" }, changes ? t("rk_since", day(since)) : t("rk_noChange"), " ", t("rk_note"))));
}

function render() {
  document.title = t("rk_title");
  $("rkNote").textContent = E.PROFILES[state.profile].blurb;
  $("rkTops").replaceChildren(...TOPS.map((n) => {
    const b = el("button", { type: "button", "aria-pressed": String(state.top === n) }, n ? t("rk_top", n) : t("rk_all"));
    b.addEventListener("click", () => { change({ top: n }); $("rkTops").querySelector('[aria-pressed="true"]').focus(); });
    return b;
  }));
  const present = new Set((data ? data.coins : []).map((x) => x.cat)), cats = CATEGORIES.filter((c) => present.has(c.key) || c.key === state.cat);
  $("rkCat").replaceChildren(...[["", t("rk_catAll")], ...cats.map((c) => [c.key, t("cat_" + c.key)])].map(([v, label]) => el("option", { value: v, selected: v === state.cat }, label)));
  renderTable();
}

initChrome(() => { saveUrl(); render(); });
document.querySelectorAll('input[name="profile"]').forEach((r) => {
  r.checked = r.value === state.profile;
  r.addEventListener("change", () => { store.set("cs-profile", r.value); change({ profile: r.value }); });
});
$("rkCat").addEventListener("change", (e) => change({ cat: e.target.value }));
$("rkSearch").addEventListener("input", (e) => { state.q = e.target.value; renderTable(); });
render();
fetch("ranking.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((j) => { data = j && Array.isArray(j.coins) && j.coins.length ? j : null; render(); });
