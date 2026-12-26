/** Greek crypto tax page: a quick calculator from yearly totals, and one that works through a list of transactions. */
import { t } from "./i18n.js?v=cef3f49";
import "./i18n-markets.js?v=cef3f49";
import "./i18n-tax.js?v=cef3f49";
import { $, el, store, initChrome, locale } from "./ui.js?v=cef3f49";
import { typeTitle } from "./effects.js?v=cef3f49";
import { TYPES, RULES, parseAmount, quickTax, ledger, txError, cliffEnd, cents, coinKey } from "./tax.js?v=cef3f49";
import { SOURCES } from "./tax-import.js?v=cef3f49";
import { importer, issueList } from "./tax-files.js?v=cef3f49";

const KEY = "tax-calc"; // stays in this browser: deliberately not in account.js SYNC_KEYS
const QUICK = ["proceeds", "cost", "fees", "carried"];
const EXAMPLE = [
  { date: "2026-03-10", type: "buy", coin: "BTC", qty: 0.05, value: 3000, fee: 10 },
  { date: "2026-09-15", type: "buy", coin: "BTC", qty: 0.05, value: 4000, fee: 10 },
  { date: "2027-02-20", type: "swap", coin: "BTC", qty: 0.02, to: "ETH", toQty: 0.6, fee: 5 },
  { date: "2027-05-05", type: "reward", coin: "ETH", qty: 0.01, value: 25, fee: 0 },
  { date: "2027-06-12", type: "sell", coin: "BTC", qty: 0.04, value: 4000, fee: 8 },
];

let state = load();
let form = blank(), editing = -1, formError = null, year = null, sure = false, allRows = false;
const PAGE = 100; // rows of a long list shown at first

function load() {
  const base = { mode: "quick", quick: {}, noProof: false, txs: [], example: false, issues: [] };
  try {
    const v = JSON.parse(store.get(KEY) || "null");
    if (!v || typeof v !== "object") return base;
    return { ...base, ...v, quick: v.quick && typeof v.quick === "object" ? v.quick : {}, txs: Array.isArray(v.txs) ? v.txs.filter((x) => txError(x) === null) : [], issues: Array.isArray(v.issues) ? v.issues : [] };
  } catch { return base; }
}
/** false when the browser refused to keep it (storage full or blocked). */
const save = () => { const s = JSON.stringify(state); store.set(KEY, s); return store.get(KEY) === s; };
function blank(type = "buy") { return { type, date: "", coin: "", qty: "", value: "", fee: "", to: "", toQty: "" }; }

const eur = (v) => new Intl.NumberFormat(locale(), { style: "currency", currency: "EUR" }).format(cents(v));
const qtyS = (v) => v.toLocaleString(locale(), { maximumSignificantDigits: 10 });
const dateS = (d) => new Date(d + "T12:00:00Z").toLocaleDateString(locale(), { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const plain = (v) => String(v ?? 0).includes("e") ? v.toFixed(18).replace(/0+$/, "") : String(v ?? 0);
const button = (cls, text, onClick, attrs) => { const b = el("button", { type: "button", class: cls, ...attrs }, text); b.addEventListener("click", onClick); return b; };
const feeS = (x) => [x.fee ? eur(x.fee) : null, x.feeCoin ? `${qtyS(x.feeQty)} ${x.feeCoin}` : null].filter(Boolean).join(" + ") || "–";
/** A button that asks once more before it acts. */
function twice(cls, text, sureText, act) {
  let armed = false;
  const b = button(cls, text, () => {
    if (armed) { act(); return; }
    armed = true; b.textContent = sureText;
    setTimeout(() => { armed = false; b.textContent = text; }, 5000);
  });
  return b;
}
const flag = (kind, text) => el("li", { class: kind }, el("span", {}, text));

/** A text field for an amount, which shows how the number was read (or that it wasn't). */
function amount(id, label, value, kind, onInput, { hint, disabled, optional = true } = {}) {
  const input = el("input", { type: "text", id, value, inputmode: "decimal", autocomplete: "off", class: "num-in", disabled, "aria-describedby": id + "-r" });
  const read = el("small", { class: "x-read muted", id: id + "-r" });
  const show = () => {
    const raw = input.value.trim(), v = parseAmount(raw, kind);
    const bad = raw !== "" && v === null;
    read.textContent = bad ? t("x_badNum") : raw === "" ? hint || "" : t("x_reads", kind === "money" ? eur(v) : qtyS(v)) + (hint ? " · " + hint : "");
    read.classList.toggle("bad", bad);
    input.setAttribute("aria-invalid", String(bad));
  };
  input.addEventListener("input", () => { show(); onInput(input.value); });
  show();
  return el("div", { class: "k-field x-field" }, el("label", { class: "l", for: id }, label), input, read);
}

function radios(name, options, value, onPick, aria) {
  const g = el("div", { class: "seg seg-auto x-seg", role: "radiogroup", "aria-label": aria });
  for (const [v, label] of options) {
    const r = el("input", { type: "radio", name, value: v, checked: v === value });
    r.addEventListener("change", () => { onPick(v); const again = document.querySelector(`input[name="${name}"][value="${v}"]`); if (again) again.focus(); });
    g.append(el("label", {}, r, el("span", {}, label)));
  }
  return g;
}

/* ---------------------------------------------------------------- result, shared by both ways */

const tile = (k, v, cls) => el("div", { class: "metric" + (cls ? " " + cls : "") }, el("span", { class: "k" }, k), el("span", { class: "v" }, v));

/** r: a settled year; extra: { label, total, rewards, rewardTax } */
function result(r, { label = t("x_taxLabel"), rewards = 0, rewardTax = 0, total = r.tax, rows = [] } = {}) {
  const notes = [];
  if (r.used > 0) notes.push(flag("info", t("x_usedTxt", eur(r.used))));
  if (r.gain < 0) notes.push(flag("info", r.newLoss ? t("x_lossCarry", eur(r.newLoss)) : t("x_lossLost", eur(r.lostLoss))));
  else if (r.tax > 0) {
    notes.push(flag("mid", t("x_taxed", eur(r.net), eur(r.tax))));
    if (r.net < cliffEnd) notes.push(flag("mid", t("x_cliff", eur(r.net - RULES.threshold), eur(cliffEnd))));
  } else if (r.gain > 0) {
    notes.push(flag("ok", t("x_exempt", eur(r.net)) + (r.net < RULES.threshold ? " " + t("x_room", eur(RULES.threshold - r.net)) : "")));
  } else if (!rewards) notes.push(flag("info", t("x_zero")));
  if (rewards > 0) notes.push(flag("mid", t("x_rewardTxt", eur(rewards), eur(rewardTax))));
  return [
    el("div", { class: "k-answer" }, el("p", {}, label), el("p", {}, el("b", { class: "num big x-tax" }, eur(total)))),
    el("div", { class: "metrics k-kpi" },
      tile(t(r.gain < 0 ? "x_loss" : "x_gain"), eur(Math.abs(r.gain)), r.gain < 0 ? "down" : "up"),
      tile(t("x_used"), eur(r.used)),
      tile(t("x_taxable"), eur(r.tax > 0 ? r.net : 0)),
      r.gain < 0 ? tile(t("x_carries"), eur(r.newLoss)) : tile(t("x_keep"), eur(r.gain - r.tax))),
    el("ul", { class: "flags" }, ...notes, ...rows),
    el("p", { class: "k-note x-warn" }, t("x_warn")),
  ];
}

/* ---------------------------------------------------------------- quick calculator */

function renderQuick() {
  const field = (k) => amount("q-" + k, t("x_" + k), k === "cost" && state.noProof ? "0" : state.quick[k] || "", "money",
    (v) => { state.quick[k] = v; save(); renderQuickOut(); }, { hint: t(`x_${k}Hint`), disabled: k === "cost" && state.noProof });
  const proof = el("input", { type: "checkbox", checked: state.noProof });
  proof.addEventListener("change", () => { state.noProof = proof.checked; save(); renderQuick(); document.querySelector(".x-check input").focus(); });
  $("taxBody").replaceChildren(
    el("p", { class: "muted" }, t("x_quickTxt")),
    el("div", { class: "k-grid x-grid" }, ...QUICK.map(field)),
    el("label", { class: "x-check" }, proof, el("span", {}, t("x_noProof"), " ", el("small", { class: "muted" }, t("x_noProofTxt")))),
    el("div", { id: "taxOut", class: "x-out", "aria-live": "polite" }));
  renderQuickOut();
}

function renderQuickOut() {
  const v = {};
  let bad = false;
  for (const k of QUICK) {
    const raw = k === "cost" && state.noProof ? "0" : (state.quick[k] || "").trim();
    v[k] = raw === "" ? 0 : parseAmount(raw);
    if (v[k] === null) bad = true;
  }
  // No tax figure from half-typed input: an empty cost would silently mean "zero cost".
  const ready = (state.quick.proceeds || "").trim() !== "" && (state.noProof || (state.quick.cost || "").trim() !== "");
  $("taxOut").replaceChildren(...(bad ? [el("p", { class: "x-warn" }, t("x_fix"))] : !ready ? [el("p", { class: "muted" }, t("x_empty"))] : result(quickTax(v))));
}

/* ---------------------------------------------------------------- transactions */

function describe(x) {
  return `${t("x_t_" + x.type)} ${qtyS(x.qty)} ${coinKey(x.coin)}${x.type === "swap" ? ` → ${qtyS(x.toQty)} ${coinKey(x.to)}` : ""}, ${dateS(x.date)}`;
}

function readForm() {
  const f = form, x = { date: f.date, type: f.type, coin: coinKey(f.coin), qty: parseAmount(f.qty, "qty"), fee: String(f.fee).trim() === "" ? 0 : parseAmount(f.fee) };
  if (f.type === "swap") { x.to = coinKey(f.to); x.toQty = parseAmount(f.toQty, "qty"); } else x.value = parseAmount(f.value);
  // an imported transaction keeps where it came from (so the same file doesn't add it again), its time and a fee paid in another coin
  const old = editing >= 0 ? state.txs[editing] : {};
  for (const k of ["src", "key", "feeCoin", "feeQty"]) if (old[k] !== undefined) x[k] = old[k];
  if (old.time && old.date === x.date) x.time = old.time;
  // parseAmount gives null for unreadable text; txError treats a missing fee as 0, so check it here
  return { x, err: x.fee === null ? "fee" : txError(x) };
}

function submit() {
  const { x, err } = readForm();
  formError = err;
  if (err) { renderList(); const n = $("f-" + err); if (n) n.focus(); return; }
  if (state.example) { state.txs = []; state.example = false; }
  if (editing >= 0) state.txs[editing] = x; else state.txs.push(x);
  if (Number(x.date.slice(0, 4)) >= RULES.from && x.type !== "buy" && x.type !== "swap") year = Number(x.date.slice(0, 4));
  editing = -1; form = { ...blank(form.type), date: x.date };
  save(); renderList();
  $("f-coin").focus();
}

function txForm() {
  const text = (k, label, ph) => {
    const i = el("input", { type: "text", id: "f-" + k, value: form[k], placeholder: ph, autocomplete: "off", spellcheck: "false", maxlength: 24, "aria-invalid": String(formError === k) });
    i.addEventListener("input", () => { form[k] = i.value; });
    return el("div", { class: "k-field x-field" }, el("label", { class: "l", for: "f-" + k }, label), i);
  };
  const num = (k, label, kind) => amount("f-" + k, label, form[k], kind, (v) => { form[k] = v; });
  const date = el("input", { type: "date", id: "f-date", class: "num-in", value: form.date, min: "2009-01-01", "aria-invalid": String(formError === "date") });
  date.addEventListener("input", () => { form.date = date.value; });
  const swap = form.type === "swap";
  const f = el("form", { class: "x-form", novalidate: true },
    radios("txType", TYPES.map((k) => [k, t("x_t_" + k)]), form.type, (v) => { form.type = v; formError = null; renderList(); }, t("x_type")),
    el("p", { class: "muted k-note" }, t("x_th_" + form.type)),
    el("div", { class: "k-grid x-grid" },
      el("div", { class: "k-field x-field" }, el("label", { class: "l", for: "f-date" }, t("x_date")), date),
      text("coin", t("x_coin"), t("x_coinPh")), num("qty", t("x_qty"), "qty"),
      ...(swap ? [text("to", t("x_to"), t("x_toPh")), num("toQty", t("x_toQty"), "qty")] : [num("value", t("x_v_" + form.type), "money")]),
      num("fee", t("x_fee"), "money")),
    editing >= 0 && state.txs[editing].feeCoin ? el("p", { class: "muted k-note" }, t("xi_feeCoin", `${qtyS(state.txs[editing].feeQty)} ${state.txs[editing].feeCoin}`)) : null,
    formError ? el("p", { class: "ac-msg err", role: "alert" }, t("x_e_" + formError)) : null,
    el("div", { class: "x-row" },
      el("button", { type: "submit", class: "primary" }, t(editing >= 0 ? "x_save" : "x_add")),
      editing >= 0 ? button("ghost", t("x_cancel"), () => { editing = -1; form = blank(); formError = null; renderList(); }) : null,
      !state.txs.length ? button("ghost", t("x_example"), () => { state.txs = EXAMPLE.map((x) => ({ ...x })); state.example = true; year = null; save(); renderList(); }) : null));
  f.addEventListener("submit", (e) => { e.preventDefault(); submit(); });
  return f;
}

function edit(i) {
  const x = state.txs[i];
  // write amounts back in a form parseAmount reads the same way: a decimal comma with at least 4 digits never looks like thousands
  const back = (v, kind) => { const s = plain(v).replace(".", ","); return parseAmount(s, kind) === v ? s : s + "0"; };
  editing = i; formError = null;
  form = { ...blank(x.type), date: x.date, coin: x.coin, qty: back(x.qty, "qty"), fee: x.fee ? back(x.fee, "money") : "", ...(x.type === "swap" ? { to: x.to, toQty: back(x.toQty, "qty") } : { value: back(x.value, "money") }) };
  renderList();
  $("taxBody").scrollIntoView({ block: "start" });
  $("f-date").focus();
}

const table = (head, rows) => el("div", { class: "ctable-wrap" }, el("table", { class: "ctable" },
  el("thead", {}, el("tr", {}, ...head.map(([h, n]) => el("th", { scope: "col", class: n ? "num" : null }, h)))),
  el("tbody", {}, ...rows)));

function txTable() {
  const order = state.txs.map((x, i) => ({ x, i })).sort((a, b) => (a.x.date < b.x.date ? -1 : a.x.date > b.x.date ? 1 : (a.x.time && b.x.time && a.x.time !== b.x.time ? (a.x.time < b.x.time ? -1 : 1) : a.i - b.i)));
  const shown = allRows ? order : order.slice(-PAGE);
  const more = shown.length < order.length ? button("linkbtn", t("xi_showAll", order.length), () => { allRows = true; renderList(); }) : null;
  return [more, table([[t("x_date")], [t("x_type")], [t("x_qty"), 1], [t("x_value"), 1], [t("x_fee"), 1]], shown.map(({ x, i }) => el("tr", {},
    el("td", {}, dateS(x.date)), el("td", {}, t("x_t_" + x.type), x.src ? el("small", { class: "muted" }, " " + SOURCES[x.src]) : null, el("div", { class: "x-acts" },
      button("linkbtn", t("x_edit"), () => edit(i), { "aria-label": t("x_editAria", describe(x)) }),
      button("linkbtn", t("x_delete"), () => {
        state.txs.splice(i, 1);
        if (!state.txs.length) state.example = false;
        if (editing >= 0) { editing = -1; form = blank(); }
        save(); renderList();
      }, { "aria-label": t("x_deleteAria", describe(x)) }))),
    el("td", { class: "num" }, `${qtyS(x.qty)} ${coinKey(x.coin)}`, x.type === "swap" ? el("div", {}, `→ ${qtyS(x.toQty)} ${coinKey(x.to)}`) : null),
    el("td", { class: "num" }, x.type === "swap" ? "–" : eur(x.value)), el("td", { class: "num" }, feeS(x)))))].filter(Boolean);
}

function listResult() {
  const L = ledger(state.txs), out = [], shared = [];
  if (state.issues.length) shared.push(flag("high", t("xi_issues", state.issues.length)));
  const gaps = L.missing.length > 5 ? null : L.missing;
  if (!gaps) { // many gaps, as after an import with a file missing: one total per coin reads better
    const by = new Map();
    for (const m of L.missing) by.set(m.coin, (by.get(m.coin) || 0) + m.qty);
    shared.push(flag("high", t("x_missing", [...by].map(([c, q]) => `${qtyS(Number(q.toPrecision(8)))} ${c}`).join(", "))));
  } else if (gaps.length) shared.push(flag("high", t("x_missing", gaps.map((m) => `${qtyS(cents(m.qty) === m.qty ? m.qty : Number(m.qty.toPrecision(8)))} ${m.coin} (${dateS(m.date)})`).join(", "))));
  if (L.before.sales) shared.push(flag("info", t("x_before", L.before.sales, eur(L.before.gain))));
  if (L.before.rewardCount) shared.push(flag("info", t("x_beforeRewards", eur(L.before.rewards))));
  if (!L.years.length) out.push(el("p", { class: "muted" }, t("x_noYear")), shared.length ? el("ul", { class: "flags" }, ...shared) : null);
  else {
    const y = L.years.find((r) => r.year === year) || L.years[L.years.length - 1];
    if (L.years.length > 1) out.push(radios("taxYear", L.years.map((r) => [String(r.year), String(r.year)]), String(y.year), (v) => { year = Number(v); renderList(); }, t("x_year")));
    out.push(...result(y, { label: t("x_taxFor", y.year), rewards: y.rewards, rewardTax: y.rewardTax, total: y.total,
      rows: [...(y.carriedLeft && !y.newLoss ? [flag("info", t("x_carryLeft", eur(y.carriedLeft)))] : []), ...shared] }));
    const all = L.sales.filter((s) => s.date.startsWith(y.year + "-")), sales = allRows ? all : all.slice(-PAGE);
    if (sales.length) out.push(el("h3", {}, t("x_salesTitle")), table([[t("x_date")], [t("x_sold")], [t("x_proceedsCol"), 1], [t("x_costCol"), 1], [t("x_gainCol"), 1]], sales.map((s) => el("tr", {},
      el("td", {}, dateS(s.date)), el("td", {}, `${qtyS(s.qty)} ${s.coin}`), el("td", { class: "num" }, eur(s.proceeds)), el("td", { class: "num" }, eur(s.cost)), el("td", { class: "num" }, eur(s.gain))))));
  }
  if (L.holdings.length) out.push(el("h3", {}, t("x_holdTitle")), table([[t("x_coin")], [t("x_qty"), 1], [t("x_avg"), 1], [t("x_costTotal"), 1]], L.holdings.map((h) => el("tr", {},
    el("td", {}, h.coin), el("td", { class: "num" }, qtyS(h.qty)), el("td", { class: "num" }, eur(h.avg)), el("td", { class: "num" }, eur(h.cost))))));
  if (state.issues.length) out.push(issueList(state.issues, UI), el("div", { class: "x-row" }, twice("ghost", t("xi_issuesDone"), t("xi_issuesSure"), () => { state.issues = []; save(); renderList(); })));
  return out.filter(Boolean);
}

const UI = { amount, button, flag, table, eur, qtyS, dateS, describe, feeS };
const files = importer({ ui: UI, getTxs: () => (state.example ? [] : state.txs), onAdd: addImported });

/** All or nothing: a list the browser can't keep would be half gone on the next visit. */
function addImported(txs, issues) {
  const old = state;
  const had = new Set(old.issues.map((p) => p.src + p.date + p.text));
  state = { ...old, example: false, txs: [...(old.example ? [] : old.txs), ...txs], issues: [...old.issues, ...issues.filter((p) => !had.has(p.src + p.date + p.text))] };
  if (!save()) { state = old; save(); return false; }
  editing = -1; form = blank(); formError = null; year = null; allRows = false;
  renderList();
  return true;
}

/** Undo for a whole exchange: its transactions leave, hand-typed ones stay. */
function sourceRow() {
  const used = Object.keys(SOURCES).filter((k) => state.txs.some((x) => x.src === k));
  if (!used.length) return null;
  return el("div", { class: "x-row" }, ...used.map((k) => twice("linkbtn", t("xi_remove", SOURCES[k], state.txs.filter((x) => x.src === k).length), t("xi_removeSure", SOURCES[k]), () => {
    state.txs = state.txs.filter((x) => x.src !== k); state.issues = state.issues.filter((p) => p.src !== k);
    editing = -1; form = blank(); save(); renderList(); files.render();
  })));
}

function renderList() {
  const clear = button("linkbtn x-clear", t(sure ? "x_clearSure" : "x_clear"), () => {
    if (!sure) { sure = true; renderList(); document.querySelector(".x-clear").focus(); return; }
    sure = false; formError = null; state.txs = []; state.issues = []; state.example = false; editing = -1; form = blank(); year = null; save(); renderList(); files.render();
  });
  const has = state.txs.length > 0 || state.issues.length > 0;
  $("taxBody").replaceChildren(...[
    el("p", { class: "muted" }, t("x_listTxt")),
    files.node,
    el("h3", {}, t("xi_byHand")),
    txForm(),
    state.example ? el("div", { class: "ac-msg ok x-row" }, el("span", {}, t("x_exampleOn")), button("linkbtn", t("x_exampleClear"), () => { state.txs = []; state.example = false; editing = -1; form = blank(); save(); renderList(); })) : null,
    has ? el("div", { class: "x-out", id: "taxOut", "aria-live": "polite" }, ...listResult()) : null,
    el("div", { class: "x-row x-head" }, el("h3", {}, t("x_listTitle")), has && !state.example ? clear : null),
    sourceRow(),
    ...(state.txs.length ? txTable() : [ el("p", { class: "muted" }, t("x_none"))]),
    el("p", { class: "muted k-note" }, t("x_private")),
  ].filter(Boolean));
  if (!sure) return;
  setTimeout(() => { if (sure) { sure = false; const b = document.querySelector(".x-clear"); if (b) b.textContent = t("x_clear"); } }, 5000);
}

/* ---------------------------------------------------------------- page */

function render() {
  document.title = t("x_title");
  $("taxMode").replaceChildren(radios("taxMode", [["quick", t("x_modeQuick")], ["list", t("x_modeList")]], state.mode, (v) => { state.mode = v; save(); render(); }, t("x_modeAria")));
  $("taxRules").replaceChildren(...["sell", "swap", "limit", "loss", "reward", "proof"].map((k) => el("tr", {}, el("th", { scope: "row" }, t("x_r_" + k)), el("td", {}, t(`x_r_${k}V`)))));
  files.render();
  if (state.mode === "list") renderList(); else renderQuick();
}

initChrome(render, "el"); // the page is about Greek tax, so Greek unless the visitor chose otherwise
typeTitle();
render();
