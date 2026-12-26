/**
 * Portfolio page: the Monte Carlo section. Shows the bad, middle and good scenario, a fan chart
 * of the simulated values, the main risk numbers and every assumption. The maths is in montecarlo.js.
 */
import { t } from "./i18n.js?v=cef3f49";
import "./i18n-risk.js?v=cef3f49";
import { el, locale } from "./ui.js?v=cef3f49";
import { riskModel, simulatePortfolio, DEFAULT_RATES, PATHS } from "./montecarlo.js?v=cef3f49";

const SOURCE = "https://am.jpmorgan.com/content/dam/jpm-am-aem/global/en/insights/ltcma-2026-us-matrix_usd.pdf";
const YEARS = [1, 3, 5, 10];
let years = 5, rates = { ...DEFAULT_RATES }, open = new Set();
let cache = { key: "", sim: null };

const nf = (o) => new Intl.NumberFormat(locale(), o);
/** Three significant digits: the simulation isn't more exact than that. */
const usd = (v) => "$" + nf({ maximumFractionDigits: 0 }).format(Number(v.toPrecision(3)));
/** Axis labels: the same short units in both languages, because Greek "χιλ." doesn't fit. */
const usdShort = (v) => { const [d, u] = v >= 1e9 ? [1e9, "B"] : v >= 1e6 ? [1e6, "M"] : v >= 1e3 ? [1e3, "k"] : [1, ""]; return "$" + nf({ maximumFractionDigits: 1 }).format(v / d) + u; };
const pct = (v) => { const r = Math.round(v); return (r > 0 ? "+" : r < 0 ? "−" : "") + nf({ maximumFractionDigits: 0 }).format(Math.abs(r)) + "%"; };
const chance = (v) => (v > 0 && v < 1 ? "<1%" : v < 100 && v > 99 ? ">99%" : Math.round(v) + "%");

/** items: the scored holdings, each with its current `value`. Returns the section, which fills itself in. */
export function riskPanel(items) {
  const model = riskModel(items);
  const body = el("div", { class: "ph-body" });
  const panel = el("section", { class: "panel ph mc", id: "mcPanel" }, body);
  if (!model) { panel.hidden = true; return panel; }

  const results = el("div", { class: "ph-body", "aria-live": "off" });
  const buttons = el("div", { class: "ph-years", role: "group", "aria-label": t("mc_title") }, ...YEARS.map((n) => {
    const b = el("button", { type: "button", "aria-pressed": String(n === years) }, t("mc_years", n));
    b.addEventListener("click", () => { years = n; [...buttons.children].forEach((x) => x.setAttribute("aria-pressed", String(x === b))); update(); });
    return b;
  }));

  let turn = 0;
  const update = () => {
    const key = JSON.stringify([years, rates, model.assets.map((a) => [a.item.kind, a.item.id, a.item.value, a.vol]), model.corr]);
    if (cache.key === key) { results.replaceChildren(...view(cache.sim, model)); return; }
    // First time: let the page paint before the calculation. Later changes keep the old numbers until the new ones are ready.
    if (!results.childElementCount) results.append(el("p", { class: "muted", style: "margin:0" }, t("mc_running")));
    const mine = ++turn;
    setTimeout(() => {
      if (mine !== turn) return;
      cache = { key, sim: simulatePortfolio(model, { years, rates }) };
      results.replaceChildren(...view(cache.sim, model));
    }, 30);
  };
  body.append(el("div", { class: "ph-head" }, el("h2", {}, t("mc_title")), buttons), results, assumptions(model, update), method(model));
  update();
  return panel;
}

/* ---------------------------------------------------------------- results */

function view(sim, model) {
  const { start, end } = sim;
  const scenario = (k, v, cls) => el("div", { class: "metric " + cls }, el("span", { class: "k" }, t("mc_" + k)), el("span", { class: "v num" }, usd(v)), el("b", { class: "num mc-ch" }, pct((v / start - 1) * 100)), el("small", { class: "muted" }, t(`mc_${k}Note`)));
  const tile = (k, v, note) => el("div", { class: "metric" }, el("span", { class: "k" }, t("mc_k_" + k)), el("span", { class: "v num" }, v), el("small", { class: "muted" }, note));
  const typical = model.assets.filter((a) => !a.weeks && a.cls !== "stable").map((a) => a.item);
  const names = (list) => list.map((h) => h.symbol).join(", ");
  const coins = typical.filter((h) => h.kind === "crypto"), funds = typical.filter((h) => h.kind !== "crypto");
  const notes = [
    end.mid < start && end.mean > start * 1.005 ? t("mc_drag") : null,
    funds.length ? t("mc_typical", names(funds)) : null,
    coins.length ? t("mc_typicalCoin", names(coins)) : null,
    t("mc_nominal"),
  ].filter(Boolean);
  const rows = sim.bands.filter((b) => b.m && b.m % 12 === 0);
  return [
    el("p", { class: "muted", style: "margin:0;font-size:.86rem" }, t("mc_intro", nf({}).format(sim.paths), t("mc_years", sim.years))),
    el("div", { class: "metrics mc-scen" }, scenario("bad", end.bad, "mc-bad"), scenario("mid", end.mid, "mc-mid"), scenario("good", end.good, "mc-good")),
    el("p", { class: "notice-inline" }, t("mc_warn")),
    fanChart(sim),
    el("div", { class: "metrics k-kpi" },
      tile("loss", chance(sim.lossChance), t("mc_k_lossNote")),
      tile("drop", pct(sim.drop.typical), t("mc_k_dropNote", pct(sim.drop.bad))),
      tile("var", pct(sim.var95), t("mc_k_varNote")),
      tile("cvar", pct(sim.cvar95), t("mc_k_cvarNote"))),
    el("ul", { class: "ph-notes" }, ...notes.map((n) => el("li", {}, n))),
    fold("table", t("mc_table"), el("div", { class: "tbl-wrap" }, el("table", {},
      el("thead", {}, el("tr", {}, el("th", {}, t("mc_col_year")), ...["mc_bad", "mc_mid", "mc_good"].map((k) => el("th", {}, t(k))))),
      el("tbody", {}, ...rows.map((b) => el("tr", {}, el("td", {}, t("mc_years", b.m / 12)), ...[b.p10, b.p50, b.p90].map((v) => el("td", { class: "num" }, usd(v))))))))),
  ];
}

/** A <details> that stays open when the section is drawn again. */
function fold(id, title, ...kids) {
  const d = el("details", { class: "k-table" }, el("summary", {}, title), ...kids);
  d.open = open.has(id);
  d.addEventListener("toggle", () => { if (d.isConnected) open[d.open ? "add" : "delete"](id); });
  return d;
}

function assumptions(model, update) {
  const classes = Object.keys(DEFAULT_RATES).filter((k) => k !== "stable" && model.assets.some((a) => a.cls === k));
  if (!classes.length) return null;
  const fields = classes.map((k) => {
    const input = el("input", { type: "number", id: "mcRate-" + k, min: "-50", max: "100", step: "any", inputmode: "decimal", value: String(rates[k]) });
    input.addEventListener("change", () => {
      const v = input.value.trim() === "" ? NaN : Number(input.value);
      rates = { ...rates, [k]: Number.isFinite(v) ? Math.max(-50, Math.min(100, v)) : DEFAULT_RATES[k] };
      input.value = String(rates[k]);
      update();
    });
    return { k, input, node: el("div", {}, el("label", { class: "l", for: "mcRate-" + k }, t("mc_cls_" + k) + " (%)"), input) };
  });
  const reset = el("button", { type: "button", class: "ghost" }, t("mc_reset"));
  reset.addEventListener("click", () => { rates = { ...DEFAULT_RATES }; fields.forEach((f) => { f.input.value = String(rates[f.k]); }); update(); });
  return fold("rates", t("mc_assume"),
    el("p", { class: "muted mc-small" }, t("mc_assumeNote"), " ", el("a", { href: SOURCE, target: "_blank", rel: "noopener" }, t("mc_source"))),
    el("div", { class: "mc-rates" }, ...fields.map((f) => f.node), reset));
}

function method(model) {
  return fold("method", t("mc_method"),
    el("ul", { class: "sbt-method" }, el("li", {}, t("mc_m1", nf({}).format(PATHS))), ...["mc_m2", "mc_m3", "mc_m4"].map((k) => el("li", {}, t(k)))),
    el("div", { class: "tbl-wrap" }, el("table", {},
      el("thead", {}, el("tr", {}, ...["mc_col_asset", "mc_col_vol", "mc_col_src"].map((k) => el("th", {}, t(k))))),
      el("tbody", {}, ...model.assets.map((a) => el("tr", {}, el("td", {}, a.item.symbol), el("td", { class: "num" }, Math.round(a.vol) + "%"), el("td", {}, a.weeks ? t("mc_srcOwn", a.weeks) : t("mc_srcTyp"))))))));
}

/* ---------------------------------------------------------------- fan chart */

const NS = "http://www.w3.org/2000/svg";
const mk = (tag, a, txt) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); if (txt != null) e.textContent = txt; return e; };

function niceStep(raw) {
  const p = Math.pow(10, Math.floor(Math.log10(raw || 1))), f = raw / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
}

function fanChart({ bands, start, years: ys, end }) {
  const narrow = innerWidth < 560;
  const W = narrow ? 360 : 640, H = narrow ? 250 : 280, L = narrow ? 48 : 56, R = narrow ? 52 : 64, T = 12, B = 28;
  const n = bands.length - 1, step = niceStep(Math.max(...bands.map((b) => b.p90)) / 4), top = Math.ceil(Math.max(...bands.map((b) => b.p90)) / step) * step;
  const X = (m) => L + (m / n) * (W - L - R), Y = (v) => T + (1 - v / top) * (H - T - B);
  const line = (k, list = bands) => list.map((b) => X(b.m).toFixed(1) + " " + Y(b[k]).toFixed(1)).join("L");
  const area = (hi, lo) => "M" + line(hi) + "L" + line(lo, [...bands].reverse()) + "Z";
  const svg = mk("svg", { viewBox: `0 0 ${W} ${H}`, class: "kchart", role: "img", "aria-label": t("mc_aria", t("mc_years", ys), usd(end.bad), usd(end.mid), usd(end.good)) });
  for (let v = 0; v <= top + 1e-6; v += step) svg.append(mk("line", { x1: L, x2: W - R, y1: Y(v), y2: Y(v), class: v ? "grid" : "base" }), mk("text", { x: L - 6, y: Y(v) + 4, "text-anchor": "end", class: "tick" }, usdShort(v)));
  const ticks = ys === 1 ? [0, 1] : ys === 10 ? (narrow ? [0, 5, 10] : [0, 2, 4, 6, 8, 10]) : ys === 5 && narrow ? [0, 3, 5] : Array.from({ length: ys + 1 }, (_, i) => i);
  for (const y of ticks) svg.append(mk("text", { x: X(y * 12), y: H - 8, "text-anchor": y === 0 ? "start" : "middle", class: "tick" }, y ? t("mc_axis", y) : t("mc_now")));
  svg.append(mk("path", { d: area("p90", "p10"), class: "fan80" }), mk("path", { d: area("p75", "p25"), class: "fan50" }),
    mk("line", { x1: L, x2: W - R, y1: Y(start), y2: Y(start), class: "fan-start" }), mk("path", { d: "M" + line("p50"), class: "ln-val" }));
  // names at the right end, kept at least 13px apart
  const names = [["mc_lGood", Y(end.good)], ["mc_lMid", Y(end.mid)], ["mc_lBad", Y(end.bad)]];
  names[0][1] = Math.min(names[0][1], names[1][1] - 13);
  names[2][1] = Math.max(names[2][1], names[1][1] + 13);
  for (const [k, y] of names) svg.append(mk("text", { x: W - R + 6, y: y + 4, class: "fan-name" }, t(k)));

  const cross = mk("line", { y1: T, y2: H - B, class: "cross", visibility: "hidden" });
  const dots = ["p90", "p50", "p10"].map((k) => [k, mk("circle", { r: 4, class: "dot-val", visibility: "hidden" })]);
  const hit = mk("rect", { x: L, y: T, width: W - L - R, height: H - T - B, fill: "transparent" });
  svg.append(cross, ...dots.map(([, d]) => d), hit);
  const tip = el("div", { class: "ktip", hidden: true });
  const show = (evt) => {
    const box = svg.getBoundingClientRect(), px = ((evt.clientX - box.left) / box.width) * W;
    const b = bands[Math.max(0, Math.min(n, Math.round(((px - L) / (W - L - R)) * n)))], x = X(b.m);
    cross.setAttribute("x1", x); cross.setAttribute("x2", x); cross.setAttribute("visibility", "visible");
    for (const [k, d] of dots) { d.setAttribute("cx", x); d.setAttribute("cy", Y(b[k])); d.setAttribute("visibility", "visible"); }
    tip.replaceChildren(el("b", {}, b.m === 0 ? t("mc_now") : b.m % 12 ? t("mc_month", b.m) : t("mc_years", b.m / 12)), ...[["mc_good", b.p90], ["mc_mid", b.p50], ["mc_bad", b.p10]].map(([k, v]) => el("span", {}, t(k) + ": ", el("span", { class: "num" }, usd(v)))));
    tip.hidden = false;
    const at = (x / W) * box.width;
    tip.style.left = Math.max(0, at + 12 + tip.offsetWidth > box.width ? at - 12 - tip.offsetWidth : at + 12) + "px";
    tip.style.top = "8px";
  };
  const hide = () => { tip.hidden = true; cross.setAttribute("visibility", "hidden"); dots.forEach(([, d]) => d.setAttribute("visibility", "hidden")); };
  hit.addEventListener("pointermove", show); hit.addEventListener("pointerdown", show); hit.addEventListener("pointerleave", hide);
  const key = (cls, k) => el("span", {}, el("i", { class: "fan-key " + cls }), t(k));
  return el("div", { class: "kchart-wrap" }, el("div", { class: "legend" }, key("k80", "mc_band80"), key("k50", "mc_band50"), key("kmid", "mc_mid"), key("kstart", "mc_start")), el("div", { class: "kchart-box" }, svg, tip));
}
