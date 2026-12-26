/** The "from exchange files" part of the tax page: choose CSV files, look over what was read, add it to the list. */
import { t } from "./i18n.js?v=cef3f49";
import { el } from "./ui.js?v=cef3f49";
import { eurHistory } from "./api.js?v=cef3f49";
import { RULES, TYPES, parseAmount } from "./tax.js?v=cef3f49";
import { SOURCES, readExchangeFile, withoutKnown, lookAlikes, priceOn } from "./tax-import.js?v=cef3f49";

/** CoinGecko ids for the coins people most often earn or pay with. Tickers aren't unique, so other coins are asked for, not guessed. */
const GECKO = Object.fromEntries(("BTC:bitcoin ETH:ethereum USDT:tether USDC:usd-coin BNB:binancecoin XRP:ripple SOL:solana TRX:tron DOGE:dogecoin LINK:chainlink ADA:cardano DAI:dai XLM:stellar BCH:bitcoin-cash LTC:litecoin NEAR:near UNI:uniswap AVAX:avalanche-2 SUI:sui TON:the-open-network HBAR:hedera-hashgraph SHIB:shiba-inu PEPE:pepe AAVE:aave ALGO:algorand DOT:polkadot ICP:internet-computer ARB:arbitrum POL:polygon-ecosystem-token ATOM:cosmos EURC:euro-coin INJ:injective-protocol FIL:filecoin VET:vechain APT:aptos FDUSD:first-digital-usd TIA:celestia SEI:sei-network XTZ:tezos GRT:the-graph OP:optimism EGLD:elrond-erd-2 MINA:mina-protocol KSM:kusama KAVA:kava FLOW:flow").split(" ").map((p) => p.split(":")));
const PAGE = 100; // rows shown at first in a long list
const taxed = (x) => Number(x.tx.date.slice(0, 4)) >= RULES.from;

/** File bytes → text, or an error name for things that aren't CSV. */
export function decodeFile(buf) {
  const b = new Uint8Array(buf);
  if (b[0] === 0x50 && b[1] === 0x4b) return { error: "zip" }; // zip, and also xlsx
  if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return { error: "pdf" };
  const enc = b[0] === 0xff && b[1] === 0xfe ? "utf-16le" : b[0] === 0xfe && b[1] === 0xff ? "utf-16be" : "utf-8";
  return { text: new TextDecoder(enc).decode(b) };
}

/**
 * ui: the page's own helpers { amount, button, flag, table, eur, qtyS, dateS, describe }.
 * getTxs() → the current list; onAdd(txs, issues) stores the new ones and returns false if the browser had no room.
 */
export function importer({ ui, getTxs, onAdd }) {
  const node = el("div", { class: "x-import" });
  let files = null, answers = {}, message = null, busy = false, prices = null, fx = null, showAll = false;
  const reset = () => { files = null; answers = {}; message = null; prices = null; showAll = false; };

  async function choose(list) {
    reset(); busy = true; render();
    if (!fx) fx = await fetch("fx.json").then((r) => (r.ok ? r.json() : null)).catch(() => null);
    files = [];
    for (const f of list) {
      let r;
      try { const d = decodeFile(await f.arrayBuffer()); r = d.error ? d : readExchangeFile(d.text, fx || {}); } catch (e) { console.error(e); r = { error: "format" }; }
      files.push({ name: f.name, ...r });
    }
    busy = false; render();
    const h = node.querySelector("h4"); if (h) h.focus();
  }

  /** Everything read, minus what is already in the list, with the visitor's answers filled in. */
  function gather() {
    const good = files.filter((f) => !f.error);
    const { fresh, known } = withoutKnown(good.flatMap((f) => f.items), getTxs());
    const waiting = [];
    const items = fresh.map((x) => {
      if (!x.need) return x;
      const byCoin = x.need === "price", raw = (answers[byCoin ? "c:" + x.tx.coin : "i:" + x.tx.src + x.tx.key] || "").trim();
      const typed = raw === "" ? null : parseAmount(raw, "qty");
      const daily = byCoin && prices && prices[x.tx.coin] ? priceOn(prices[x.tx.coin], x.tx.date) : null;
      const bad = raw !== "" && typed === null;
      // A day's own price beats an average typed for the coin; no answer at all is allowed only where zero is the cautious reading.
      const value = daily !== null ? daily * x.tx.qty : typed !== null ? (byCoin ? typed * x.tx.qty : typed) : null;
      if (bad || (value === null && x.need !== "cost" && taxed(x))) waiting.push(x);
      return { ...x, value, daily: daily !== null, tx: { ...x.tx, value: value ?? 0 } };
    });
    // the same line can sit in two overlapping files
    const seen = new Set(), problems = good.flatMap((f) => f.problems.map((p) => ({ ...p, src: f.source, file: f.name })))
      .filter((p) => { const k = p.src + p.date + p.text; if (seen.has(k)) return false; seen.add(k); return true; });
    return { good, items, known, waiting, problems, unsupported: good.filter((f) => f.unsupported) };
  }

  async function fetchPrices(coins) {
    busy = true; message = null; render();
    prices ||= {};
    const failed = [];
    for (const c of coins) {
      if (prices[c]) continue;
      try { prices[c] = await eurHistory(GECKO[c]); } catch { failed.push(c); }
    }
    message = failed.length ? ["mid", t("xi_priceFail", failed.join(", "))] : null;
    busy = false; render();
  }

  function priceBox(g) {
    const need = g.items.filter((x) => x.need === "price");
    if (!need.length) return null;
    const open = need.filter((x) => !x.daily), coins = [...new Set(open.map((x) => x.tx.coin))].sort();
    if (!coins.length) return el("ul", { class: "flags" }, ui.flag("ok", t("xi_priceOk")));
    const canFetch = coins.filter((c) => GECKO[c] && !(prices && prices[c]));
    return el("div", { class: "x-need" },
      el("h5", {}, t("xi_priceTitle")), el("p", { class: "muted" }, t("xi_priceTxt")),
      canFetch.length ? el("div", { class: "x-row" }, ui.button("ghost", t("xi_priceGet"), () => fetchPrices(canFetch)), el("small", { class: "muted" }, t("xi_priceGetTxt"))) : null,
      el("div", { class: "k-grid x-grid" }, ...coins.map((c) => {
        const mine = open.filter((x) => x.tx.coin === c), must = mine.some(taxed), days = mine.map((x) => x.tx.date).sort();
        const span = days[0] === days[days.length - 1] ? ui.dateS(days[0]) : `${ui.dateS(days[0])} – ${ui.dateS(days[days.length - 1])}`;
        return ui.amount("xi-c-" + c, t("xi_avgPrice", c), answers["c:" + c] || "", "qty", (v) => { answers["c:" + c] = v; foot(); }, { hint: `${span}${must ? "" : " · " + t("xi_optional")}` });
      })));
  }

  function moneyBox(g) {
    const need = g.items.filter((x) => x.need === "cost" || x.need === "value");
    if (!need.length) return null;
    return el("div", { class: "x-need" }, el("h5", {}, t("xi_moneyTitle")), el("p", { class: "muted" }, t("xi_moneyTxt")),
      el("div", { class: "k-grid x-grid" }, ...need.map((x, i) => {
        const k = "i:" + x.tx.src + x.tx.key;
        return ui.amount("xi-m-" + i, `${ui.describe(x.tx)}${x.original ? ` (${x.original})` : ""}`, answers[k] || "", "qty", (v) => { answers[k] = v; foot(); },
          { hint: x.need === "cost" ? t("xi_costEmpty") : taxed(x) ? "" : t("xi_optional") });
      })));
  }

  const footNode = el("div", { class: "x-row" });
  /** The buttons, redrawn alone while amounts are typed so the field keeps the focus. */
  function foot() {
    const g = gather(), n = g.items.length;
    footNode.replaceChildren(...[
      n ? ui.button("primary", t("xi_add", n), add, { disabled: g.waiting.length > 0 || busy }) : null,
      ui.button("ghost", t(n || g.problems.length ? "x_cancel" : "xi_close"), () => { reset(); render(); }),
      n && g.waiting.length ? el("small", { class: "x-warn" }, t("xi_waiting", g.waiting.length)) : null,
      !n && (g.problems.length || g.unsupported.length) ? ui.button("ghost", t("xi_keepIssues"), add) : null].filter(Boolean));
  }

  function add() {
    const g = gather();
    if (g.waiting.length) return;
    const issues = g.problems.map((p) => ({ src: p.src, date: p.date, text: p.text.slice(0, 300), reason: p.reason }));
    for (const f of g.unsupported) issues.push({ src: f.source, date: f.from, text: `${f.name}: ${f.unsupported}`, reason: "unsupported" });
    const n = g.items.length, ok = onAdd(g.items.map((x) => x.tx), issues);
    reset();
    message = ok ? ["ok", n ? t("xi_added", n) : t("xi_kept")] : ["high", t("xi_full")];
    render();
  }

  function fileLine(f) {
    if (f.error) return ui.flag("high", `${f.name}: ${t("xi_e_" + f.error)}`);
    const s = f.skipped, range = f.from ? `${ui.dateS(f.from)} – ${ui.dateS(f.to)}` : t("xi_noRows");
    const count = TYPES.map((k) => [k, f.items.filter((x) => x.tx.type === k).length]).filter(([, n]) => n).map(([k, n]) => `${t("x_t_" + k)}: ${n}`).join(", ");
    return ui.flag("info", `${f.name}: ${SOURCES[f.source]}, ${range}. ${count || t("xi_nothing")}.${s.in + s.out ? " " + t("xi_moves", s.in, s.out) : ""}`);
  }

  function preview() {
    const g = gather(), out = [el("h4", { tabindex: "-1" }, t("xi_preview")), el("ul", { class: "flags" }, ...files.map(fileLine))];
    if (!g.good.length) { out.push(el("div", { class: "x-row" }, ui.button("ghost", t("xi_close"), () => { reset(); render(); }))); return out; }
    const notes = [], moved = g.good.reduce((n, f) => n + f.skipped.in + f.skipped.out, 0), gifts = g.items.filter((x) => x.free).length;
    const twins = lookAlikes(g.items, getTxs());
    if (g.unsupported.length) notes.push(ui.flag("high", t("xi_unsupported", g.unsupported.reduce((n, f) => n + f.unsupported, 0))));
    if (g.problems.length) notes.push(ui.flag("high", t("xi_problems", g.problems.length)));
    if (twins.length) notes.push(ui.flag("mid", t("xi_twins", twins.slice(0, 5).map(ui.describe).join(" · "))));
    if (g.known) notes.push(ui.flag("info", t("xi_known", g.known)));
    if (g.good.some((f) => f.assumedUtc && f.items.length)) notes.push(ui.flag("info", t("xi_utc")));
    if (moved) notes.push(ui.flag("info", t("xi_movesTxt")));
    if (gifts) notes.push(ui.flag("info", t("xi_free", gifts)));
    if (notes.length) out.push(el("ul", { class: "flags" }, ...notes));
    if (g.problems.length) out.push(issueList(g.problems.map((p) => ({ ...p, where: t("xi_line", p.lines.join(", ")) })), ui));
    out.push(priceBox(g), moneyBox(g));
    if (g.items.length) {
      const rows = (showAll ? g.items : g.items.slice(0, PAGE)).map((x) => el("tr", {},
        el("td", {}, ui.dateS(x.tx.date)), el("td", {}, t("x_t_" + x.tx.type) + (x.free ? ` (${t("xi_gift")})` : "")),
        el("td", { class: "num" }, `${ui.qtyS(x.tx.qty)} ${x.tx.coin}`, x.tx.type === "swap" ? el("div", {}, `→ ${ui.qtyS(x.tx.toQty)} ${x.tx.to}`) : null),
        el("td", { class: "num" }, x.tx.type === "swap" ? "–" : x.need && x.value === null ? "?" : ui.eur(x.tx.value)),
        el("td", { class: "num" }, ui.feeS(x.tx))));
      const list = el("details", { class: "x-lines", open: showAll || g.items.length <= 12 }, el("summary", {}, t("xi_list", g.items.length)),
        ui.table([[t("x_date")], [t("x_type")], [t("x_qty"), 1], [t("x_value"), 1], [t("x_fee"), 1]], rows),
        !showAll && g.items.length > PAGE ? ui.button("linkbtn", t("xi_showAll", g.items.length), () => { showAll = true; render(); }) : null);
      out.push(list);
    }
    foot();
    out.push(footNode);
    return out;
  }

  function render() {
    const input = el("input", { type: "file", id: "xi-file", accept: ".csv,text/csv", multiple: true, disabled: busy, "aria-describedby": "xi-note" });
    input.addEventListener("change", () => { if (input.files.length) choose([...input.files]); });
    node.replaceChildren(...[
      el("h3", {}, t("xi_title")),
      el("p", { class: "muted", id: "xi-note" }, t("xi_txt")),
      files ? null : el("label", { class: "x-file", for: "xi-file" }, el("span", {}, t("xi_choose")), input),
      files ? null : el("details", { class: "x-lines" }, el("summary", {}, t("xi_how")),
        el("dl", { class: "x-how" }, ...Object.entries(SOURCES).flatMap(([k, name]) => [el("dt", {}, name), el("dd", {}, t("xi_how_" + k))])),
        el("p", { class: "muted" }, t("xi_howAll"))),
      busy ? el("p", { class: "muted", role: "status" }, t("xi_busy")) : null,
      message ? el("ul", { class: "flags", role: "status" }, ui.flag(...message)) : null,
      ...(files && !busy ? preview() : [])].filter(Boolean));
  }
  render();
  return { node, render };
}

/** Lines that were not understood, with the reason: in the preview, and kept above the tax afterwards. */
export function issueList(list, ui) {
  return el("details", { class: "x-lines" }, el("summary", {}, t("xi_issueList", list.length)),
    el("ul", { class: "x-issues" }, ...list.slice(0, 200).map((p) => el("li", {}, el("b", {}, [SOURCES[p.src], p.date ? ui.dateS(p.date) : null, p.where].filter(Boolean).join(", ")), " ", p.text, " ", el("span", { class: "muted" }, t("xi_p_" + p.reason))))));
}
