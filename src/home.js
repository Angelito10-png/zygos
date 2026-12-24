/** Home page: one search for every asset, a live example score, the sections and how to use them. Text from i18n-site.js. */
import { t, getLang } from "./i18n.js?v=__V__";
import "./i18n-markets.js?v=__V__";
import { $, el, store, dial, coinLogo, barClass, priceFmt, locale, initChrome } from "./ui.js?v=__V__";
import { sectionCards, href, arrow } from "./section-cards.js?v=__V__";
import { findAssets, coinItems, assetPage } from "./search.js?v=__V__";
import { topCoins, searchCoins } from "./api.js?v=__V__";
import { loadCoin } from "./coin-data.js?v=__V__";
import * as E from "./engine.js?v=__V__";
import { typeOut } from "./effects.js?v=__V__";
import { EXAMPLE, EXAMPLE_DATE } from "./story-data.js?v=__V__";

const PROFILES = Object.keys(E.PROFILES);
let profile = PROFILES.includes(store.get("cs-profile")) ? store.get("cs-profile") : "longterm";
const pageFor = (x) => { const [page, params] = assetPage(x); return href(page, { ...params, profile }); };

/* ---------- search ---------- */
const QUICK = [
  { type: "coin", id: "bitcoin", name: "Bitcoin" }, { type: "coin", id: "solana", name: "Solana" },
  { type: "stock", id: "AAPL", name: "Apple" }, { type: "etf", id: "VOO", name: "S&P 500" }, { type: "etf", id: "GLD", key: "h_gold" },
];
let coins = [], coinsAsked = null, hits = [], active = -1;

/** The coin list is fetched when someone starts to search, not on every visit. */
function askCoins() {
  coinsAsked ||= topCoins().then((rows) => { coins = coinItems(rows); if (document.activeElement === $("find")) suggest(); }).catch(() => { coinsAsked = null; });
  return coinsAsked;
}
function closeList() { hits = []; active = -1; drawList(); }
function suggest() { hits = findAssets($("find").value, coins); active = -1; drawList(); $("findMsg").textContent = hits.length ? t("h_findCount", hits.length) : ""; }
function drawList() {
  const input = $("find");
  $("findList").hidden = !hits.length;
  $("findList").replaceChildren(...hits.map((x, i) => {
    const li = el("li", { role: "option", id: "find-" + i, "aria-selected": String(i === active) }, el("b", {}, x.name), el("span", { class: "num" }, x.sym), el("span", { class: "find-t" }, t("h_t_" + x.type)));
    li.addEventListener("pointerdown", (e) => e.preventDefault()); // keep the focus in the field
    li.addEventListener("click", () => go(x));
    return li;
  }));
  input.setAttribute("aria-expanded", String(hits.length > 0));
  if (active >= 0) { input.setAttribute("aria-activedescendant", "find-" + active); $("find-" + active).scrollIntoView({ block: "nearest" }); } else input.removeAttribute("aria-activedescendant");
}
function go(x) { location.href = pageFor(x); }

async function submit() {
  const text = $("find").value.trim(), msg = $("findMsg");
  if (hits[active]) return go(hits[active]);
  if (!text) { msg.textContent = t("h_findEmpty"); $("find").focus(); return; }
  $("findGo").disabled = true; msg.textContent = t("h_findBusy");
  await askCoins();
  let hit = findAssets(text, coins, 1)[0];
  if (!hit) { try { const [c] = await searchCoins(text); if (c) hit = { type: "coin", id: c.id }; } catch { /* reported as not found */ } }
  $("findGo").disabled = false;
  if (hit) return go(hit);
  closeList();
  msg.textContent = t("h_findNone", text);
}

function initSearch() {
  const input = $("find");
  input.addEventListener("focus", askCoins);
  input.addEventListener("input", suggest);
  input.addEventListener("blur", closeList);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeList();
    if ((e.key !== "ArrowDown" && e.key !== "ArrowUp") || !hits.length) return;
    e.preventDefault();
    active = e.key === "ArrowDown" ? (active + 1) % hits.length : (active <= 0 ? hits.length : active) - 1;
    drawList();
  });
  $("findForm").addEventListener("submit", (e) => { e.preventDefault(); submit(); });
}

/* ---------- example: Ethereum's score, live, or the dated snapshot when the free APIs don't answer ---------- */
let live = null, dated = false;

/** The 3D balance beside the headline: the example's factors drop on it as weights. Loaded after the page is ready to use. */
let scale = null, leanFor = null, weighed = "";
async function loadScale() {
  const canvas = $("scale3d");
  try { const mod = await import("./scale3d.js?v=__V__"); scale = mod.mountScale(canvas); leanFor = mod.lean; } catch { /* the page works without it */ }
  if (!scale) { canvas.hidden = true; return; }
  if (live || dated) weigh(exampleScore());
}
/** Strong factors go on the left pan, weak ones on the right, thicker the more they count; the beam follows the score so far. */
function weigh(r) {
  const used = r.factors.filter((f) => f.score !== null && f.effWeight > 0), key = used.map((f) => f.score.toFixed(1) + ":" + Math.round(f.effWeight)).join();
  if (!scale || key === weighed) return; // the same score drawn again, as after a language change
  weighed = key;
  let sum = 0, weight = 0;
  scale.load(used.map((f, i) => {
    sum += f.score * f.effWeight; weight += f.effWeight;
    const soFar = i === used.length - 1 ? r.total : 1 + (sum / weight) * 0.9; // the last step is the score itself, limits included
    return { left: f.score >= 5.5, height: 0.075 + f.effWeight * 0.0035, tone: barClass(f.score).slice(2), lean: leanFor(soFar) };
  }));
}

/** The same shape from both sources: total and factors for the chosen profile. */
function exampleScore() {
  if (live) return E.score(live.c, profile);
  const w = E.PROFILES[profile].weights;
  return { total: EXAMPLE.totals[profile], factors: E.FACTORS.map((F) => ({ name: F.name, score: EXAMPLE.factors[F.key], effWeight: EXAMPLE.factors[F.key] === null ? 0 : w[F.key] })) };
}

function drawExample() {
  const box = $("homeExample");
  if (!live && !dated) { box.replaceChildren(el("p", { class: "muted ex-wait" }, t("h_exLoading"))); return; }
  const r = exampleScore(), [text, vKey] = E.verdict(r.total);
  weigh(r);
  const top = r.factors.filter((f) => f.score !== null && f.effWeight > 0).sort((a, b) => b.effWeight - a.effWeight).slice(0, 4);
  const ch = live ? live.c.ch24 : null, focused = box.contains(document.activeElement) ? document.activeElement.id : null;
  const seg = el("div", { class: "seg", role: "radiogroup", "aria-label": t("investorProfile") }, ...PROFILES.map((k) => {
    const input = el("input", { type: "radio", name: "ex-profile", id: "ex-" + k, value: k, checked: k === profile });
    input.addEventListener("change", () => { profile = k; store.set("cs-profile", k); render(); });
    return el("label", {}, input, el("span", {}, E.PROFILES[k].label));
  }));
  box.replaceChildren(
    el("div", { class: "eyebrow" + (live ? " live" : "") }, live ? t("h_exLive") : t("h_exDated", new Date(EXAMPLE_DATE).toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric" }))),
    el("div", { class: "ex-head" },
      coinLogo(live && live.meta.logo, "ETH"),
      el("h2", {}, "Ethereum"),
      live ? el("div", { class: "ex-px num" }, priceFmt(live.c.price), ch === null ? null : el("small", { class: ch >= 0 ? "pos" : "neg" }, E.fmtPct(ch) + " " + t("sb_24h"))) : null),
    seg,
    el("div", { class: "ex-score", "aria-live": "polite" }, dial(r.total, vKey), el("span", { class: "pill v-" + vKey }, t("fitFor", text, E.PROFILES[profile].label))),
    el("div", { class: "ex-why" }, el("h3", {}, t("h_exWhy")), ...top.map((f) => el("div", { class: "ex-row" }, el("span", {}, f.name), el("div", { class: "bar10" }, el("i", { class: barClass(f.score), style: `width:${f.score * 10}%` })), el("span", { class: "num" }, f.score.toFixed(1))))),
    el("a", { class: "card-go", href: pageFor({ type: "coin", id: EXAMPLE.coin }) }, t("h_exFull") + " ", arrow()));
  if (focused && $(focused)) $(focused).focus(); // redrawing must not lose the keyboard's place
}

async function loadExample() {
  const slow = setTimeout(() => { dated = true; drawExample(); }, 5000); // a busy API retries for 8 s; don't keep the visitor waiting
  try { live = await loadCoin(EXAMPLE.coin); } catch { dated = true; }
  clearTimeout(slow);
  drawExample();
}

/* ---------- page ---------- */
function render() {
  document.title = t("h_title");
  $("findQuick").replaceChildren(el("span", { class: "muted" }, t("h_findTry")), ...QUICK.map((x) => el("a", { href: pageFor(x) }, x.key ? t(x.key) : x.name)));
  drawExample(); drawList();
  $("homeCards").replaceChildren(...sectionCards(["crypto", "markets", "portfolio", "tax", "learn"]));
  $("homeSteps").replaceChildren(...[1, 2, 3, 4, 5].map((n) => el("li", {}, el("b", {}, t("h_step" + n)), el("span", { class: "muted" }, t("h_step" + n + "Txt")))));
  $("homeTrust").replaceChildren(...[1, 2, 3].map((n) => el("div", { class: "card panel flat" }, el("h3", {}, t("h_trust" + n)), el("p", { class: "muted" }, t("h_trust" + n + "Txt")))));
}

initChrome(render);
initSearch();
render();
typeOut([{ node: document.querySelector(".home-front h1"), letter: 80, rest: 140 }, { node: document.querySelector(".home-front .hero-lede"), letter: 30, rest: 45 }]);
loadExample();
loadScale();
