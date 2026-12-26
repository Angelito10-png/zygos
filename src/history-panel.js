/** Crypto page: "What changed in the score". The live score against the weekly measurements (history/<coin>.json, built from the "data" branch). */
import * as E from "./engine.js?v=cef3f49";
import { t } from "./i18n.js?v=cef3f49";
import "./i18n-scores.js?v=cef3f49";
import { el, locale } from "./ui.js?v=cef3f49";
import { PROFILE_KEYS, record, explain, ranges, isoDay } from "./score-history.js?v=cef3f49";

export const day = (d, year) => new Date(d + "T12:00:00Z").toLocaleDateString(locale(), { day: "numeric", month: "short", ...(year ? { year: "numeric" } : {}), timeZone: "UTC" });
export const signed = (v, digits = 1) => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(digits);
const pct = (v) => v.toFixed(Math.abs(v) < 10 ? 1 : 0) + "%", plus = (v) => (v > 0 ? "+" : "") + pct(v), times = (v) => v.toFixed(v < 100 ? 2 : 0) + "x";
const FMT = { rank: (v) => "#" + v, to: pct, fl: pct, fdv: times, w: plus, m: plus, y: plus, ath: plus, rg: pct, cm: E.fmtNum, ct: E.fmtNum, push: (v) => String(Math.round(v)), watch: E.fmtNum, sent: pct, pf: times, tvl: E.fmtBig };
/** "30 days +12% → −8%" for each indicator whose shown figure really differs. */
const whyText = (why) => why.map(({ k, from, to }) => [t("si_" + k), FMT[k](from), FMT[k](to)]).filter(([, a, b]) => a !== b).map(([l, a, b]) => `${l} ${a} → ${b}`).join(" · ");

/* One small file per coin; null when the coin has no history (or none is published yet). */
const files = new Map();
const load = (id) => {
  if (!files.has(id)) files.set(id, fetch(`history/${encodeURIComponent(id)}.json`, { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((v) => { files.set(id, v); return v; }));
  return files.get(id);
};

/** Score by date on one axis; the last point is the live score. pts: [{ d, v, now? }] */
function chart(pts, label) {
  const NS = "http://www.w3.org/2000/svg", mk = (tag, a, txt) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); if (txt != null) e.textContent = txt; return e; };
  const small = innerWidth < 560, W = small ? 360 : 460, H = 200, L = 34, R = 40, T = 14, B = 26;
  const vals = pts.map((p) => p.v), lo = Math.max(1, Math.floor(Math.min(...vals) - 0.5)), hi = Math.min(10, Math.ceil(Math.max(...vals) + 0.5));
  const ms = pts.map((p) => Date.parse(p.d)), span = ms.at(-1) - ms[0] || 1;
  const X = (i) => L + ((ms[i] - ms[0]) / span) * (W - L - R), Y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const svg = mk("svg", { viewBox: `0 0 ${W} ${H}`, class: "kchart", role: "img", "aria-label": t("sh_chartAria", pts.length, vals[0].toFixed(1), vals.at(-1).toFixed(1)) });
  for (let v = lo; v <= hi; v++) svg.append(mk("line", { x1: L, x2: W - R, y1: Y(v), y2: Y(v), class: "grid" }), mk("text", { x: L - 8, y: Y(v) + 4, "text-anchor": "end", class: "tick" }, String(v)));
  svg.append(mk("path", { class: "ln-val", d: pts.map((p, i) => `${i ? "L" : "M"}${X(i).toFixed(1)} ${Y(p.v).toFixed(1)}`).join("") }));
  if (pts.length <= 26) pts.forEach((p, i) => svg.append(mk("circle", { cx: X(i), cy: Y(p.v), r: 4, class: "dot-val" })));
  svg.append(mk("text", { x: W - R + 9, y: Y(vals.at(-1)) + 5, class: "sh-last" }, vals.at(-1).toFixed(1)), mk("text", { x: L, y: H - 7, class: "tick" }, day(pts[0].d)), mk("text", { x: W - R, y: H - 7, "text-anchor": "end", class: "tick" }, t("sh_now")));
  const cross = mk("line", { y1: T, y2: H - B, class: "cross", visibility: "hidden" }), hit = mk("rect", { x: L, y: 0, width: W - L - R, height: H, fill: "transparent" }), tip = el("div", { class: "ktip sh-tip", hidden: true });
  svg.append(cross, hit);
  const show = (e) => {
    const box = svg.getBoundingClientRect(), x = ((e.clientX - box.left) / box.width) * W;
    const i = pts.reduce((b, _, k) => (Math.abs(X(k) - x) < Math.abs(X(b) - x) ? k : b), 0);
    cross.setAttribute("x1", X(i)); cross.setAttribute("x2", X(i)); cross.setAttribute("visibility", "visible");
    tip.replaceChildren(el("b", {}, pts[i].now ? t("sh_now") : day(pts[i].d, true)), el("span", { class: "num" }, pts[i].v.toFixed(1) + " / 10"));
    tip.hidden = false; tip.style.top = "4px"; tip.style.left = Math.min(box.width - 130, Math.max(0, (X(i) / W) * box.width + 10)) + "px";
  };
  hit.addEventListener("pointermove", show); hit.addEventListener("pointerdown", show);
  hit.addEventListener("pointerleave", () => { tip.hidden = true; cross.setAttribute("visibility", "hidden"); });
  return el("div", {}, el("h3", { class: "sh-h" }, label), el("div", { class: "kchart-box" }, svg, tip));
}

const names = (parts) => parts.map((p) => t("f_" + p.key)).join(", ");
function reasons(x) {
  const rows = x.parts.map((p) => [t("f_" + p.key), p.d, [t("sh_factor", p.from.toFixed(1), p.to.toFixed(1)), whyText(p.why)].filter(Boolean).join(" · ")]);
  if (x.data) rows.push([t("sh_data"), x.data.d, ["lost", "gained"].filter((k) => x.data[k].length).map((k) => t("sh_" + k, x.data[k].map((f) => t("f_" + f)).join(", "))).join(" ")]);
  if (x.limit) rows.push([t("sh_limit"), x.limit, t("sh_limitTxt")]);
  const most = Math.max(0.4, ...rows.map(([, d]) => Math.abs(d)));
  return el("ul", { class: "sh-rows" }, ...rows.map(([name, d, why]) => el("li", {},
    el("b", {}, name), el("span", { class: "sh-bar", "aria-hidden": "true" }, el("i", { class: d > 0 ? "up" : "down", style: `width:${(Math.abs(d) / most) * 50}%` })),
    el("span", { class: "num sh-d" }, signed(d, 2)), el("small", { class: "muted" }, why))));
}

let range = "week"; // the visitor's choice, kept from coin to coin
function body(file, c, pk, custom, again) {
  const label = E.PROFILES[pk].label, p = PROFILE_KEYS.indexOf(pk), today = isoDay(Date.now());
  if (!file || !file.points.length) return [el("p", { class: "muted" }, t("sh_none"))];
  const list = ranges(file.points, today, E.METHOD);
  if (!list.length) return [el("p", { class: "muted" }, t("sh_method"))];
  const { point } = list.find((r) => r.key === range) || list[0], x = explain(point, record(c), pk);
  const lead = x.parts.filter((q) => (x.delta < 0 ? q.d < 0 : q.d > 0)), other = x.parts.filter((q) => !lead.includes(q));
  const picks = list.length < 2 ? null : el("div", { class: "tgl", role: "group", "aria-label": t("sh_rangeAria") }, ...list.map((r) => {
    const b = el("button", { type: "button", "aria-pressed": String(r.point === point) }, t("sh_" + r.key));
    b.addEventListener("click", () => { range = r.key; again(); });
    return b;
  }));
  const same = file.points.filter((q) => q.m === E.METHOD && q.d < today), pts = [...same.map((q) => ({ d: q.d, v: q.t[p] })), { d: today, v: x.to, now: true }];
  return [
    picks,
    el("p", { class: "sh-lead" }, x.delta ? t("sh_moved", label, x.from.toFixed(1), day(point.d), x.to.toFixed(1), signed(x.delta)) : t("sh_stayed", label, x.to.toFixed(1), day(point.d))),
    x.delta && lead.length ? el("p", {}, t("sh_main", x.delta > 0, names(lead.slice(0, 2))), other.length ? " " + t("sh_against", names(other.slice(0, 2))) : "") : null,
    el("div", { class: "sh-cols" },
      el("div", {}, x.parts.length || x.data || x.limit ? [reasons(x), el("p", { class: "muted sh-fine" }, t("sh_pts"))] : el("p", { class: "muted" }, t("sh_quiet"))),
      same.length > 1 ? chart(pts, t("sh_chart", label)) : el("p", { class: "muted sh-fine" }, t("sh_first", day(file.points[0].d, true)))),
    custom ? el("p", { class: "muted sh-fine" }, t("sh_custom")) : null,
  ];
}

/** The panel for the coin on screen. It fills itself once the coin's history has arrived. */
export function historyPanel(c, pk, custom) {
  const note = el("span", { class: "muted sh-fine" }), box = el("div", { class: "sh-body" }, el("p", { class: "muted" }, t("loading")));
  const fill = (file) => {
    note.textContent = file && file.points.length ? t("sh_note", day(file.points[0].d, true)) : "";
    box.replaceChildren(...body(file, c, pk, custom, () => { fill(file); box.querySelector('[aria-pressed="true"]')?.focus(); }).filter(Boolean));
  };
  const got = load(c.id);
  if (got && got.then) got.then(fill); else fill(got);
  return el("section", { class: "panel", id: "historyPanel" }, el("div", { class: "section-head" }, el("h2", {}, t("sh_title")), note), box);
}
