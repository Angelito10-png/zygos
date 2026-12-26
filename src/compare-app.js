/** Comparison page: two assets on one balance, then factor by factor. Also runs the ready-made pages in compare/ (data-pair on <body>). */
import { t, getLang } from "./i18n.js?v=cef3f49";
import "./i18n-compare.js?v=cef3f49";
import { $, el, store, coinLogo, priceFmt, barClass, initChrome } from "./ui.js?v=cef3f49";
import { href } from "./section-cards.js?v=cef3f49";
import { assetPicker } from "./asset-picker.js?v=cef3f49";
import { loadCoin } from "./coin-data.js?v=cef3f49";
import { loadSnapshot, weeklyBars, getKey, setKey, PriceError } from "./markets-api.js?v=cef3f49";
import { priceStats } from "./prices.js?v=cef3f49";
import { normalizeAsset } from "./markets-engine.js?v=cef3f49";
import { stockByTicker, etfByTicker } from "./universe.js?v=cef3f49";
import { verdict } from "./engine.js?v=cef3f49";
import { PAIRS, assetName, aboutAsset, pairPath } from "./compare-pairs.js?v=cef3f49";
import { kindOf, cleanId, scoreOf, profilesOf, leader, factorPairs, pulls, tilt, figures } from "./compare.js?v=cef3f49";

const KEYS = ["aggressive", "defensive", "longterm"];
const root = document.querySelector("nav.sections").dataset.root || "";
const page = (name, params) => root + href(name, params);

const query = new URLSearchParams(location.search), preset = (document.body.dataset.pair || "").split(",").filter(Boolean);
const pageLang = document.documentElement.lang;
const start = preset.length === 2 ? preset : query.has("a") || query.has("b") ? [cleanId(query.get("a")), cleanId(query.get("b"))] : PAIRS[0];
let profile = [query.get("profile"), store.get("cs-profile")].find((p) => KEYS.includes(p)) || "longterm";

/** One side: { id, kind, state: "empty" | "loading" | "ok" | "error", c, logo, name } */
const blank = (id) => ({ id, kind: id ? kindOf(id) : null, state: id ? "loading" : "empty", c: null, logo: null, name: null });
let sides = start.map(blank);
const known = (id) => assetName(id) || (stockByTicker(id) || [])[1] || (etfByTicker(id) || {}).name || null;
const nameOf = (s) => known(s.id) || s.name || s.id || "";

// The free price service allows one request a second, so prices are asked for one after the other.
let queue = Promise.resolve();
const bars = (ticker) => {
  const mine = queue.then(() => weeklyBars(ticker));
  queue = mine.then((r) => (r.source === "live" ? new Promise((ok) => setTimeout(ok, 1200)) : null), () => null);
  return mine.then((r) => r.bars);
};

async function loadSide(i) {
  const s = sides[i];
  if (!s.id) return;
  try {
    if (s.kind === "coin") {
      const r = await loadCoin(s.id);
      Object.assign(s, { c: r.c, logo: r.meta.logo, name: r.c.name, state: "ok" });
    } else {
      const snap = await loadSnapshot(), st = stockByTicker(s.id);
      const saved = snap && (st ? snap.stocks : snap.etfs)[s.id];
      const own = await bars(s.id); // without prices a stock isn't compared: half its factors would be missing
      const spy = s.id === "SPY" ? null : await bars("SPY").catch(() => null); // only feeds beta
      Object.assign(s, { c: normalizeAsset({ t: s.id, name: nameOf(s), ...(st ? { sector: st[2] } : {}), ...(saved || {}), px: priceStats(own, spy) }, s.kind), state: "ok" });
    }
  } catch (e) { s.state = "error"; s.why = e instanceof PriceError ? e.kind : null; }
  if (sides[i] === s) render();
}

/* ---------- drawing ---------- */
/** The balance: each score sits in its pan, and the heavier one goes down. */
function balance(ta, tb, label) {
  const NS = "http://www.w3.org/2000/svg", deg = tilt(ta, tb), rad = (deg * Math.PI) / 180;
  const mk = (tag, a, text) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(a)) n.setAttribute(k, v); if (text) n.textContent = text; return n; };
  const svg = mk("svg", { viewBox: "0 0 640 236", class: "cp-balance", role: "img", "aria-label": label });
  svg.append(mk("path", { class: "post", d: "M320 34V222M272 222h96" }));
  const ends = [-1, 1].map((s) => [320 + s * 168 * Math.cos(rad), 44 + s * 168 * Math.sin(rad)]);
  svg.append(mk("path", { class: "beam", d: `M${ends[0].join(" ")}L${ends[1].join(" ")}` }), mk("circle", { class: "pivot", cx: 320, cy: 34, r: 9 }));
  ends.forEach(([x, y], i) => svg.append(
    mk("path", { class: "cord", d: `M${x} ${y}L${x - 74} ${y + 112}M${x} ${y}L${x + 74} ${y + 112}` }),
    mk("path", { class: "pan p" + (i + 1), d: `M${x - 86} ${y + 112}h172a86 30 0 0 1-172 0z` }),
    mk("text", { x, y: y + 102, "text-anchor": "middle", class: "cp-num" }, (i ? tb : ta).toFixed(1))));
  return svg;
}

function sideCard(s, r) {
  const [text, key] = verdict(r.total), ch = s.kind === "coin" ? s.c.ch24 : null;
  const full = s.kind === "coin" ? page("crypto.html", { coin: s.id, profile }) : page("markets.html", { t: s.id, profile });
  return el("div", { class: "cp-side" },
    el("div", { class: "cp-name" }, coinLogo(s.logo, s.c.symbol), el("h2", {}, nameOf(s))),
    el("div", { class: "num cp-px" }, s.c.price === null ? s.c.symbol : priceFmt(s.c.price), ch === null ? null : el("small", { class: ch >= 0 ? "pos" : "neg" }, ` ${ch > 0 ? "+" : ""}${ch.toFixed(1)}% ${t("sb_24h")}`)),
    el("span", { class: "pill v-" + key }, text),
    r.caps.length ? el("p", { class: "caps" }, r.caps.join(" ")) : null,
    el("p", { class: "muted cp-cov" }, t("coverage", r.coverage)),
    el("a", { class: "card-go", href: full }, t("cp_full") + " →"));
}

const scoreText = (f) => (f.score === null ? "–" : f.score.toFixed(1));
const bar = (f, slot) => el("div", { class: "cp-bar b" + slot }, f.score === null ? null : el("i", { style: `width:${f.score * 10}%` }));

function factorRow(p, names) {
  const [a, b] = [p.a.score, p.b.score], win = a === null || b === null || a.toFixed(1) === b.toFixed(1) ? 0 : a > b ? 1 : 2;
  const why = (f, i) => el("div", {}, el("b", {}, names[i]), el("ul", {}, ...f.notes.map((n) => el("li", {}, n))));
  // a missing score is explained once, under the name
  const gap = [p.a, p.b].map((f, i) => (f.score !== null ? null : (p.a.score === p.b.score && p.a.na === p.b.na ? "" : names[i] + ": ") + t(f.na ? "notApplicable" : "cp_noData"))).filter(Boolean);
  const under = [p.weight ? t("cp_weight", p.weight) : t("cp_unused"), ...new Set(gap)].join(" · ");
  return el("details", { class: "cp-row" + (p.weight ? "" : " off") },
    el("summary", {},
      el("span", { class: "cp-fn" }, el("b", {}, p.name), el("small", { class: "muted" }, under)),
      el("span", { class: "num s1" + (win === 1 ? " win" : "") }, scoreText(p.a)), bar(p.a, 1), bar(p.b, 2), el("span", { class: "num s2" + (win === 2 ? " win" : "") }, scoreText(p.b))),
    el("div", { class: "cp-why" }, why(p.a, 0), why(p.b, 1)));
}

/** Different kinds of asset have different factors: each keeps its own list. */
const ownFactors = (s, r) => el("div", {}, el("h3", {}, nameOf(s)), ...r.factors.filter((f) => f.weight > 0).sort((x, y) => y.weight - x.weight).map((f) =>
  el("div", { class: "ex-row" }, el("span", {}, f.name), el("div", { class: "bar10" }, f.score === null ? null : el("i", { class: barClass(f.score), style: `width:${f.score * 10}%` })), el("span", { class: "num" }, f.score === null ? "–" : f.score.toFixed(1)))));

const table = (names, rows) => el("div", { class: "ctable-wrap" }, el("table", { class: "ctable cp-table" },
  el("thead", {}, el("tr", {}, el("td", {}), ...names.map((n) => el("th", { scope: "col", class: "num" }, n)))),
  el("tbody", {}, ...rows.map(([label, a, b, best]) => el("tr", {}, el("th", { scope: "row" }, label), ...[a, b].map((v, i) => el("td", { class: "num" + (best === i ? " best" : "") }, v ?? "–")))))));

function resultView() {
  const [A, B] = sides, names = sides.map(nameOf), same = A.kind === B.kind, label = profilesOf(A.kind)[profile].label;
  const [ra, rb] = sides.map((s) => scoreOf(s.kind, s.c, profile)), lead = leader(ra, rb);
  const pairs = same ? factorPairs(ra, rb) : [], sway = same ? pulls(pairs) : [[], []];
  const order = lead === 1 ? [1, 0] : [0, 1];
  const flags = (r, i) => el("div", {}, el("h3", {}, names[i]), r.flags.length ? el("ul", { class: "flags" }, ...r.flags.map(([k, txt]) => el("li", { class: k }, el("span", {}, txt)))) : el("p", { class: "muted" }, t("noFlags")));
  const totals = KEYS.map((k) => { const [x, y] = sides.map((s) => scoreOf(s.kind, s.c, k)); return [profilesOf(A.kind)[k].label, x.total.toFixed(1), y.total.toFixed(1), leader(x, y)]; });
  return [
    el("section", { class: "panel cp-hero" },
      balance(ra.total, rb.total, t("cp_balance", names[0], ra.total.toFixed(1), names[1], rb.total.toFixed(1))),
      el("div", { class: "cp-sides" }, sideCard(A, ra), sideCard(B, rb)),
      el("div", { class: "cp-says" },
        el("p", { class: "cp-lead" }, lead === null ? t("cp_level", label) : t("cp_lead", names[lead], [ra, rb][lead].total.toFixed(1), [ra, rb][1 - lead].total.toFixed(1), label)),
        ...order.filter((i) => sway[i].length).map((i) => el("p", {}, t("cp_pull", names[i], sway[i]))),
        same ? null : el("p", { class: "muted" }, t("cp_mixed")))),
    el("section", { class: "panel" },
      el("div", { class: "section-head" }, el("h2", {}, t("cp_factors")), same ? el("span", { class: "muted cp-note" }, t("cp_factorsNote")) : null),
      same ? el("div", { class: "cp-rows" }, el("div", { class: "cp-heads" }, ...names.map((n, i) => el("span", {}, el("i", { style: `background:var(--s${i + 1})` }), n))), ...pairs.map((p) => factorRow(p, names)))
        : el("div", { class: "cp-two" }, ownFactors(A, ra), ownFactors(B, rb))),
    el("div", { class: "cp-tables" },
      el("section", { class: "panel" }, el("h2", {}, t("cp_figures")), table(names, figures(A.kind, A.c, B.kind, B.c))),
      el("section", { class: "panel" }, el("h2", {}, t("cp_profiles")), table(names, totals))),
    el("section", { class: "panel" }, el("h2", {}, t("cp_flags")), el("div", { class: "cp-two" }, flags(ra, 0), flags(rb, 1))),
  ];
}

function aboutView() {
  const items = sides.filter((s) => s.id && aboutAsset(s.id, getLang()));
  return items.length === 2 ? [el("h2", {}, t("cp_about")), el("div", { class: "cp-two" }, ...items.map((s) => el("div", {}, el("h3", {}, nameOf(s)), el("p", {}, aboutAsset(s.id, getLang())))))] : [];
}

/** Load again whatever failed. */
function retry() {
  const again = sides.map((s) => s.state === "error");
  sides = sides.map((s, i) => (again[i] ? blank(s.id) : s));
  render();
  again.forEach((yes, i) => { if (yes) loadSide(i); });
}

/** Coins compare for everyone. Stocks and funds open with the visitor's own free price key. */
function keyView() {
  if (getKey() && !sides.some((s) => s.why === "bad_key")) return [el("p", { class: "muted" }, t("cp_keyOn"))];
  const input = el("input", { type: "password", id: "cpKey", autocomplete: "off", spellcheck: "false", placeholder: t("m_pxKeyPh"), "aria-label": t("m_pxKeyPh") }), save = el("button", { type: "submit", class: "primary" }, t("m_pxSave"));
  const form = el("form", { class: "cmp-add" }, input, save);
  form.addEventListener("submit", (e) => { e.preventDefault(); if (!input.value.trim()) return; setKey(input.value); $("cpMsg").textContent = ""; retry(); });
  return [el("h2", {}, t("cp_keyTitle")), el("p", { class: "muted" }, t("cp_keyTxt"), " ", el("a", { href: "https://www.alphavantage.co/support/#api-key", target: "_blank", rel: "noopener" }, t("m_pxGetKey"))), form];
}

function waiting() {
  const failed = sides.findIndex((s) => s.state === "error");
  if (failed >= 0) {
    const s = sides[failed];
    if (s.why === "no_key") return el("div", { class: "notice", "data-k": "info", role: "status" }, el("p", {}, t("cp_keyNeeded", nameOf(s))));
    const again = el("button", { type: "button", class: "ghost" }, t("cp_retry"));
    again.addEventListener("click", retry);
    return el("div", { class: "notice", "data-k": "warn", role: "alert" }, el("p", {}, el("b", {}, t("cp_fail", nameOf(s)))), el("p", {}, t(s.why ? "m_pxErr_" + s.why : "cp_failBody")), el("div", {}, again));
  }
  if (sides.some((s) => s.state === "empty")) return el("div", { class: "panel skeleton" }, t("cp_need"));
  if (sides[0].id === sides[1].id) return el("div", { class: "panel skeleton" }, t("cp_same"));
  return el("div", { class: "panel skeleton" }, t("cp_loading", sides.filter((s) => s.state === "loading").map(nameOf).join(", ")));
}

function render() {
  const both = sides.every((s) => s.id), names = sides.map(nameOf), ready = both && sides.every((s) => s.state === "ok") && sides[0].id !== sides[1].id;
  document.title = both ? t("cp_pageTitle", ...names) : t("cp_title");
  $("cpH1").textContent = both ? t("cp_vs", ...names) : t("cp_h1");
  sides.forEach((s, i) => { const input = $("pick" + i); if (document.activeElement !== input) input.value = nameOf(s); });
  $("cpNote").textContent = profilesOf(sides.every((s) => s.kind && s.kind !== "coin") ? sides[0].kind : "coin")[profile].blurb;
  const open = new Set([...document.querySelectorAll(".cp-row")].map((d, i) => (d.open ? i : -1))); // keep opened rows open on a language switch
  // A ready-made page arrives with dated figures in its own language; they stay until both live sides are in.
  const dated = $("result").querySelector(".cp-dated"), loading = sides.every((s) => s.state === "ok" || s.state === "loading");
  if (ready || !dated || !loading || getLang() !== pageLang) $("result").replaceChildren(...(ready ? resultView() : [waiting()]));
  if (ready) document.querySelectorAll(".cp-row").forEach((d, i) => { d.open = open.has(i); });
  if (!$("cpKey") || !$("cpKey").value || document.activeElement !== $("cpKey")) $("keyBox").replaceChildren(...keyView()); // never wipe a key being typed
  $("about").replaceChildren(...aboutView()); $("about").hidden = !$("about").childElementCount;
  $("popular").replaceChildren(...PAIRS.map((p) => el("a", { href: root + pairPath(p, getLang()) }, t("cp_vs", assetName(p[0]), assetName(p[1])))));
}

function choose(i, x) {
  const ids = sides.map((s) => s.id); ids[i] = x.id;
  if (preset.length) { location.href = page("compare.html", { a: ids[0], b: ids[1], profile }); return; } // a ready-made page keeps its own pair
  sides[i] = { ...blank(x.id), name: x.name };
  $("pick" + i).blur();
  saveUrl(); render(); loadSide(i);
}
function saveUrl() {
  if (preset.length) return;
  const p = Object.fromEntries([["a", sides[0].id], ["b", sides[1].id], ["profile", profile]].filter(([, v]) => v));
  history.replaceState(null, "", href("compare.html", p));
}

initChrome(() => { saveUrl(); render(); }, preset.length ? pageLang : undefined);
[0, 1].forEach((i) => assetPicker({ input: $("pick" + i), list: $("list" + i), msg: $("cpMsg"), onPick: (x) => choose(i, x), allow: (x) => x.type === "coin" || !!getKey(), refused: (x) => t("cp_keyNeeded", x.name) }));
document.querySelectorAll('input[name="profile"]').forEach((r) => {
  r.checked = r.value === profile;
  r.addEventListener("change", () => { profile = r.value; store.set("cs-profile", profile); saveUrl(); render(); });
});
render();
loadSide(0); loadSide(1);
