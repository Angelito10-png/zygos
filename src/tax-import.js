/**
 * Reads the transaction files that Binance, Coinbase, Kraken, OKX and Bybit export (CSV) into the transactions
 * of tax.js. Pure functions, unit-tested; files are read in the browser and never uploaded.
 *
 * The rule throughout: nothing is guessed. A row this file doesn't fully understand is returned under
 * `problems` with its line number, so the page can say the tax is incomplete, instead of being dropped.
 *
 * Expected files (formats checked December 2026):
 *  - Binance: "Transaction History" (User_ID, UTC_Time, Account, Operation, Coin, Change, Remark).
 *    One trade is several rows of the same second. Not the "Trade History" file: that one leaves out
 *    conversions and rewards, and reading both would count every trade twice.
 *  - Coinbase: transaction statement, one row per transaction with euro amounts.
 *  - Kraken: "Ledgers", one row per asset, joined by refid.
 *  - OKX (and OKX Europe): "Trading history" and "Funding history".
 *  - Bybit (and Bybit EU): the transaction log of the Unified Trading Account and of the Funding Account.
 * Times in the files are UTC, except OKX where the visitor picks the zone; they become Greek time, because the tax year is the Greek calendar year.
 */
import { txError } from "./tax.js?v=cef3f49";

export const SOURCES = { binance: "Binance", coinbase: "Coinbase", kraken: "Kraken", okx: "OKX", bybit: "Bybit" };
const FIAT = new Set("EUR USD GBP CHF AUD CAD JPY PLN RON BGN CZK HUF SEK NOK DKK TRY BRL UAH RUB AED ZAR MXN ARS NGN KZT COP".split(" "));

/* ---------------------------------------------------------------- reading the file */

/** CSV text → rows of cells, with quotes, and the separator the file uses. Each row keeps its line number. */
export function parseCsv(text) {
  const s = text.replace(/^\ufeff/, "");
  const head = s.split(/\r?\n/, 15).find((l) => /[,;\t]/.test(l)) || "";
  const sep = [",", ";", "\t"].map((c) => [c, head.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = [];
  let row = [], cell = "", quoted = false, line = 1, start = 1;
  const endRow = () => { row.push(cell); if (row.some((c) => c.trim())) rows.push({ line: start, cells: row.map((c) => c.trim()) }); row = []; cell = ""; };
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "\n") line++;
    if (quoted) { if (c !== '"') cell += c; else if (s[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"') quoted = true;
    else if (c === sep) { row.push(cell); cell = ""; }
    else if (c === "\n") { endRow(); start = line; }
    else if (c !== "\r") cell += c;
  }
  endRow();
  return { rows, sep };
}

/** A number as exchanges write it: dot for decimals, commas only between thousands. Otherwise null. */
export function readNum(text) {
  const s = String(text ?? "").replace(/[€$£\s]/g, "").replace(/^\((.*)\)$/, "-$1");
  if (!/^[-+]?(\d+|\d{1,3}(,\d{3})+)?(\.\d*)?(e[-+]?\d+)?$/i.test(s) || !/\d/.test(s)) return null;
  const v = Number(s.replace(/,/g, ""));
  return isFinite(v) ? v : null;
}

const athens = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Athens", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });

/** "2027-01-31 22:15:00" (also with T, UTC, fractions, two-digit year) at the given UTC offset → { ts, date, time } in Greek time, or null. */
export function readTime(text, offsetHours = 0) {
  const m = String(text ?? "").match(/^(\d{4}|\d{2})-(\d{2})-(\d{2})[T ](\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?\s*(?:Z|UTC|\+00:?00)?$/);
  if (!m) return null;
  const [y, mo, d, h, mi, s] = m.slice(1).map((x) => Number(x || 0));
  const year = y < 100 ? 2000 + y : y;
  const utc = Date.UTC(year, mo - 1, d, h, mi, s), back = new Date(utc);
  if (back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d || h > 23 || mi > 59 || s > 59) return null;
  const ts = utc - offsetHours * 3600_000;
  const p = Object.fromEntries(athens.formatToParts(new Date(ts)).map((x) => [x.type, x.value]));
  return { ts, date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}:${p.second}` };
}

const norm = (h) => h.toLowerCase().replace(/[^a-z0-9+-]/g, "");

/** Which exchange file this is: { kind, at (header row index) }. kind may be one we recognise but don't read. */
export function detect(rows) {
  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const h = rows[i].cells.map(norm), has = (...k) => k.every((x) => h.includes(x));
    if (has("account", "operation", "coin", "change")) return { kind: "binance", at: i };
    if (has("orderid", "tradetype", "balancechange")) return { kind: "okx-trades", at: i };
    if (has("time", "type", "amount", "beforebalance", "afterbalance", "symbol")) return { kind: "okx-funding", at: i };
    if (has("currency", "contract", "type", "direction", "change", "feepaid")) return { kind: "bybit-uta", at: i };
    if (has("coin", "qty", "type", "description") && h.some((x) => x.startsWith("datetime"))) return { kind: "bybit-funding", at: i };
    if (has("uid", "asset", "chain", "txid") || has("uid", "type", "coin", "amount", "walletbalance")) return { kind: "bybit-other", at: i };
    if (has("orderid", "side") && h.some((x) => x.startsWith("ordertime"))) return { kind: "okx-orders", at: i };
    if (has("timestamp", "transactiontype", "asset", "quantitytransacted")) return { kind: "coinbase", at: i };
    if (has("txid", "refid", "time", "type", "asset", "amount", "fee")) return { kind: "kraken", at: i };
    if (has("txid", "ordertxid", "pair")) return { kind: "kraken-trades", at: i };
    if ((has("pair", "side", "executed") || has("market", "type", "price", "total") || has("dateutc", "pair")) && h.some((x) => x.startsWith("date"))) return { kind: "binance-trades", at: i };
  }
  return null;
}

/* ---------------------------------------------------------------- euros */

/** European Central Bank rate (units of currency per euro) on a day, or the last one before it (weekends, holidays). */
export function rateOn(fx, cur, date) {
  const days = fx && fx[cur];
  if (!days) return null;
  for (let i = 0, t = Date.parse(date); i <= 7; i++, t -= 864e5) {
    const r = days[new Date(t).toISOString().slice(0, 10)];
    if (r > 0) return r;
  }
  return null;
}
function toEur(amount, cur, date, fx) {
  if (cur === "EUR") return amount;
  const r = rateOn(fx, cur, date);
  return r ? amount / r : null;
}

/* ---------------------------------------------------------------- one movement of money → transactions */

class Problem extends Error { constructor(reason, detail = "") { super(reason); this.reason = reason; this.detail = detail; } }

/**
 * legs: [{ coin, amount }] signed (minus = given); fees: [{ coin, qty }].
 * → [{ tx, need, original }]. need is what the file doesn't say:
 *   "cost": what was paid in euros (left empty it counts as zero, which never lowers the tax),
 *   "value": what was received in euros (required).
 */
function trade(legs, fees, at, fx) {
  const out = new Map(), into = new Map();
  for (const { coin, amount } of legs) { if (!amount) continue; const side = amount < 0 ? out : into; side.set(coin, (side.get(coin) || 0) + Math.abs(amount)); }
  if (!out.size || !into.size) throw new Problem("oneSided");
  // the same coin on both sides means two trades in one second: netting them could hide a sale for euros
  if ([...out.keys()].some((c) => into.has(c)) || into.size > 1) throw new Problem("mixed");
  const [[got, gotQty]] = into;
  let inQty = gotQty, fee = 0, extra = null;
  for (const f of fees) {
    if (!f.qty) continue;
    if (FIAT.has(f.coin)) { const e = toEur(f.qty, f.coin, at.date, fx); if (e === null) throw new Problem("noRate", f.coin); fee += e; }
    else if (f.coin === got) inQty -= f.qty;
    else if (out.has(f.coin)) out.set(f.coin, out.get(f.coin) + f.qty);
    else if (extra && extra.coin !== f.coin) throw new Problem("manyFees");
    else extra = { coin: f.coin, qty: (extra ? extra.qty : 0) + f.qty };
  }
  if (!(inQty > 0)) throw new Problem("oneSided");
  const n = out.size;
  if (n > 1 && [...out.keys()].some((c) => FIAT.has(c))) throw new Problem("mixed");
  // Several small coins turned into one (dust): the total cost and proceeds don't depend on how the result is split.
  return [...out].map(([gave, qty], i) => {
    const tx = { date: at.date, time: at.time, fee: i === 0 ? fee : 0 };
    if (i === 0 && extra) { tx.feeCoin = extra.coin; tx.feeQty = extra.qty; }
    if (FIAT.has(gave) && FIAT.has(got)) return null;
    if (FIAT.has(gave)) {
      const v = toEur(qty, gave, at.date, fx);
      return { tx: { ...tx, type: "buy", coin: got, qty: inQty, value: v ?? 0 }, need: v === null ? "cost" : null, original: `${qty} ${gave}` };
    }
    if (FIAT.has(got)) {
      const v = toEur(gotQty / n, got, at.date, fx);
      return { tx: { ...tx, type: "sell", coin: gave, qty, value: v ?? 0 }, need: v === null ? "value" : null, original: `${gotQty / n} ${got}` };
    }
    return { tx: { ...tx, type: "swap", coin: gave, qty, to: got, toQty: inQty / n }, need: null };
  }).filter(Boolean);
}
const reward = (coin, qty, at, value) => [{ tx: { date: at.date, time: at.time, type: "reward", coin, qty, value: value ?? 0, fee: 0 }, need: value == null ? "price" : null }];
/** Coins given for free (airdrop, bonus): no purchase price to prove, so zero cost. */
const free = (coin, qty, at) => [{ tx: { date: at.date, time: at.time, type: "buy", coin, qty, value: 0, fee: 0 }, need: null, free: true }];

/* ---------------------------------------------------------------- Binance */

const BN_TRADE = new Set(["buy", "sell", "fee", "transaction related", "transaction buy", "transaction spend", "transaction sold", "transaction revenue", "transaction fee"]);
const BN_CONVERT = new Set(["binance convert", "large otc trading", "small assets exchange bnb", "bnb fee deduction", "token swap - redenomination/rebranding", "stablecoins auto-conversion", "asset conversion transfer", "leverage token redemption", "eth 2.0 staking", "buy crypto with card", "buy crypto"]);
const BN_REWARD = /^(eth 2\.0 staking rewards|staking rewards|pos savings interest|savings (interest|distribution)|simple earn (flexible interest|locked rewards)|launchpool (interest|earnings withdrawal)|bnb vault rewards|liquid swap rewards|swap farming rewards|dot slot auction rewards)$/;
const BN_FREE = /airdrop|voucher|cashback|rebate|kickback|referral|commission|megadrop rewards|mission reward|campaign related reward|^distribution$/;
const BN_INTERNAL = /^(transfer_(in|out)|transfer between .*|(simple earn (flexible|locked)|staking|savings|pos savings|launchpool) .*(subscription|purchase|redemption).*)$/;

function readBinance(rows, head, fx, add) {
  const h = head.cells.map(norm), col = (...k) => h.findIndex((x) => k.includes(x));
  const cT = h.findIndex((x) => /^(utctime|time|timeutc.*|dateutc.*)$/.test(x));
  const cA = col("account"), cO = col("operation"), cC = col("coin"), cN = col("change");
  const off = cT >= 0 && head.cells[cT].match(/UTC\s*([+-]\d{1,2})/i);
  const trades = [], converts = new Map();
  for (const { line, cells } of rows) {
    const op = cells[cO] || "", o = op.toLowerCase(), coin = (cells[cC] || "").toUpperCase(), amount = readNum(cells[cN]);
    const at = cT >= 0 ? readTime(cells[cT], off ? Number(off[1]) : 0) : null;
    const text = `${op} ${cells[cN] || ""} ${coin}`.trim();
    if (!at) { add.problem([line], "time", text); continue; }
    add.seen(at);
    if (!coin || amount === null) { add.problem([line], "number", text, at); continue; }
    const r = { line, at, op: o, coin, amount, text };
    if (/futures|margin/i.test(cells[cA] || "")) { if (!BN_INTERNAL.test(o)) add.unsupported(at); continue; }
    if (!/^(spot|funding|earn|savings|pool)$/i.test(cells[cA] || "")) { add.problem([line], "unknown", `${cells[cA]}: ${text}`, at); continue; }
    if (BN_TRADE.has(o)) trades.push(r);
    else if (BN_CONVERT.has(o)) { const k = o + "|" + at.ts; if (!converts.has(k)) converts.set(k, []); converts.get(k).push(r); }
    else if (BN_REWARD.test(o)) { if (amount < 0) add.problem([line], "unknown", text, at); else if (FIAT.has(coin)) add.skip("fiat"); else if (amount) add.items(reward(coin, amount, at), [r]); }
    else if (BN_INTERNAL.test(o)) add.skip("internal");
    else if (/deposit|^fiat ocbs/.test(o)) add.skip(FIAT.has(coin) ? "fiat" : "in");
    else if (/withdraw|^send$/.test(o)) add.skip(FIAT.has(coin) ? "fiat" : "out");
    else if (o === "binance card spending" && amount < 0) { if (FIAT.has(coin)) add.skip("fiat"); else add.items([{ tx: { date: at.date, time: at.time, type: "spend", coin, qty: -amount, value: 0, fee: 0 }, need: "price" }], [r]); }
    else if (BN_FREE.test(o) && amount > 0) { if (FIAT.has(coin)) add.skip("fiat"); else add.items(free(coin, amount, at), [r]); }
    else add.problem([line], "unknown", text, at);
  }

  const isFee = (r) => r.op === "fee" || r.op === "transaction fee";
  const build = (g) => trade(g.filter((r) => !isFee(r)), g.filter(isFee).map((r) => ({ coin: r.coin, qty: -r.amount })), g[0].at, fx);
  // rows of one trade carry the same second, but Binance may write some of them a second later
  const groups = [];
  for (const r of trades.sort((a, b) => a.at.ts - b.at.ts || a.line - b.line)) {
    const g = groups[groups.length - 1];
    if (g && g[0].at.ts === r.at.ts) g.push(r); else groups.push([r]);
  }
  for (let i = 0; i < groups.length; i++) {
    let g = groups[i];
    const next = groups[i + 1], close = next && next[0].at.ts - g[0].at.ts <= 1000;
    if (close && next.every(isFee)) { g = g.concat(next); i++; }
    try { add.items(build(g), g); } catch (e) {
      if (!(e instanceof Problem)) throw e;
      if (close && e.reason === "oneSided" && g === groups[i]) {
        try { const both = g.concat(next); add.items(build(both), both); i++; continue; } catch (e2) { if (!(e2 instanceof Problem)) throw e2; }
      }
      add.failed(e, g);
    }
  }
  for (const g of converts.values()) {
    // card purchases may list only the crypto: the file doesn't say what was paid
    if (/^buy crypto/.test(g[0].op) && g.every((r) => r.amount > 0 && !FIAT.has(r.coin))) {
      for (const r of g) add.items([{ tx: { date: r.at.date, time: r.at.time, type: "buy", coin: r.coin, qty: r.amount, value: 0, fee: 0 }, need: "cost" }], [r]);
      continue;
    }
    try { add.items(trade(g, [], g[0].at, fx), g); } catch (e) { if (!(e instanceof Problem)) throw e; add.failed(e, g); }
  }
}

/* ---------------------------------------------------------------- Coinbase */

const CB_BUY = new Set(["buy", "advanced trade buy", "advance trade buy"]);
const CB_SELL = new Set(["sell", "advanced trade sell", "advance trade sell"]);
const CB_REWARD = new Set(["rewards income", "reward income", "inflation reward", "staking income", "interest payout"]);
const CB_FREE = new Set(["coinbase earn", "learning reward", "subscription rebate", "subscription rebates (24 hours)"]);
const CB_SPEND = new Set(["card spend", "subscription"]);
const CB_INTERNAL = new Set(["vault withdrawal", "cash to savings", "savings to cash", "transfer", "retail staking transfer", "retail unstaking transfer", "retail eth2 deprecation", "exchange deposit", "exchange withdrawal", "pro deposit", "pro withdrawal", "prime deposit"]);
const QTY = "([\\d,]*\\.?\\d+)";
const RE_TRADE = new RegExp(`^(?:Bought|Sold) ${QTY} (\\S+) for [£€$]?${QTY} ([A-Z0-9]+)\\b`);
const RE_CONVERT = new RegExp(`^Converted ${QTY} (\\S+) to ${QTY} (\\S+)`);

function readCoinbase(rows, head, fx, add) {
  const find = (re) => head.cells.findIndex((c) => re.test(c));
  const c = { t: find(/^timestamp$/i), type: find(/^transaction type$/i), coin: find(/^asset$/i), qty: find(/^quantity transacted$/i), cur: find(/^(spot )?price currency$/i), price: find(/price at transaction$/i), sub: find(/subtotal$/i), total: find(/total \(inclusive/i), notes: find(/^notes$/i) };
  const inHead = c.price >= 0 && head.cells[c.price].match(/^([A-Z]{3}) /); // older files name the currency in the header
  const eth = (x) => (x === "ETH2" ? "ETH" : x);
  for (const { line, cells } of rows) {
    const type = cells[c.type] || "", o = type.toLowerCase(), coin = eth((cells[c.coin] || "").toUpperCase());
    const signed = readNum(cells[c.qty]), qty = signed === null ? null : Math.abs(signed);
    const at = readTime(cells[c.t]), notes = cells[c.notes] || "", text = `${type} ${cells[c.qty] || ""} ${coin}`.trim();
    if (!at) { add.problem([line], "time", text); continue; }
    add.seen(at);
    if (!coin || qty === null) { add.problem([line], "number", text, at); continue; }
    const r = { line, at, op: o, coin, amount: signed, text };
    const cur = (c.cur >= 0 ? cells[c.cur] : inHead ? inHead[1] : "").toUpperCase();
    const money = (i) => { const v = i >= 0 ? readNum(cells[i]) : null; return v === null ? null : Math.abs(v); };
    const total = money(c.total), sub = money(c.sub), price = money(c.price);
    const worth = () => { const v = price ? price * qty : total; return v === null ? null : toEur(v, cur, at.date, fx); };
    try {
      if (CB_BUY.has(o) || CB_SELL.has(o)) {
        const buying = CB_BUY.has(o), m = notes.match(RE_TRADE);
        if (!m) throw new Problem("notes");
        const quote = eth(m[4].toUpperCase()), quoted = readNum(m[3]);
        let amount = quoted, unit = quote;
        if (FIAT.has(quote) && quote === cur) {
          // Total is what left or reached the account, fees included: more than the subtotal when buying, less when selling
          if (total === null || (sub !== null && (buying ? total < sub - 0.02 : total > sub + 0.02))) throw new Problem("totals");
          amount = total;
        }
        if (amount === null) throw new Problem("number");
        add.items(trade(buying ? [{ coin, amount: qty }, { coin: unit, amount: -amount }] : [{ coin, amount: -qty }, { coin: unit, amount }], [], at, fx), [r]);
      } else if (o === "convert") {
        const m = notes.match(RE_CONVERT), got = m && readNum(m[3]);
        if (!got) throw new Problem("notes");
        add.items(trade([{ coin, amount: -qty }, { coin: eth(m[4].toUpperCase()), amount: got }], [], at, fx), [r]);
      } else if (CB_REWARD.has(o)) { if (FIAT.has(coin)) add.skip("fiat"); else if (signed < 0) throw new Problem("unknown"); else if (qty) add.items(reward(coin, qty, at, worth()), [r]); }
      else if (CB_FREE.has(o) || (o === "receive" && /coinbase (referral|earn|rewards)/i.test(notes))) { if (FIAT.has(coin)) add.skip("fiat"); else add.items(free(coin, qty, at), [r]); }
      else if (CB_SPEND.has(o)) {
        if (FIAT.has(coin)) add.skip("fiat");
        else { const v = total === null ? null : toEur(total, cur, at.date, fx); add.items([{ tx: { date: at.date, time: at.time, type: "spend", coin, qty, value: v ?? 0, fee: 0 }, need: v === null ? "price" : null }], [r]); }
      } else if (CB_INTERNAL.has(o)) add.skip("internal");
      else if (o === "deposit" || o === "withdrawal" || o === "receive" || o === "send") add.skip(FIAT.has(coin) ? "fiat" : o === "deposit" || o === "receive" ? "in" : "out");
      else throw new Problem("unknown");
    } catch (e) { if (!(e instanceof Problem)) throw e; add.failed(e, [r]); }
  }
}

/* ---------------------------------------------------------------- Kraken */

const KR_NAMES = { XXBT: "BTC", XBT: "BTC", XXDG: "DOGE", XDG: "DOGE", XETH: "ETH", ETH2: "ETH", XETC: "ETC", XLTC: "LTC", XMLN: "MLN", XREP: "REP", XXLM: "XLM", XXMR: "XMR", XXRP: "XRP", XZEC: "ZEC", ZEUR: "EUR", ZUSD: "USD", ZGBP: "GBP", ZCAD: "CAD", ZAUD: "AUD", ZJPY: "JPY", ZPLN: "PLN", ZSEK: "SEK" };
/** Kraken's own names → common tickers; ".S", "28.S", ".F", ".HOLD" and the like mark staked or held balances of the same coin. */
export const krakenCoin = (a) => { const x = a.toUpperCase().replace(/(03|04|07|14|21|28)?\.(S|M|B|F|P|HOLD|CORE|INK)$/, ""); return KR_NAMES[x] || x; };

function readKraken(rows, head, fx, add) {
  const h = head.cells.map(norm), col = (k) => h.indexOf(k);
  const c = { tx: col("txid"), ref: col("refid"), t: col("time"), type: col("type"), sub: col("subtype"), cls: col("aclass"), coin: col("asset"), n: col("amount"), fee: col("fee") };
  const groups = new Map();
  for (const { line, cells } of rows) {
    const type = (cells[c.type] || "").toLowerCase(), sub = (c.sub >= 0 ? cells[c.sub] || "" : "").toLowerCase();
    if (!cells[c.tx]) continue; // a request that hasn't gone through; the final entry has its own row
    const coin = krakenCoin(cells[c.coin] || ""), amount = readNum(cells[c.n]), fee = readNum(cells[c.fee] || "0");
    const at = readTime(cells[c.t]), text = `${type}${sub ? "/" + sub : ""} ${cells[c.n] || ""} ${coin}`.trim();
    if (!at) { add.problem([line], "time", text); continue; }
    add.seen(at);
    if (!coin || amount === null || fee === null) { add.problem([line], "number", text, at); continue; }
    const r = { line, at, op: type, coin, amount, fee, text, id: cells[c.tx] };
    if (coin === "KFEE") { add.skip("internal"); continue; }
    if (["margin", "margin trade", "rollover", "settled"].includes(type)) { add.unsupported(at); continue; }
    if (c.cls >= 0 && cells[c.cls] && cells[c.cls].toLowerCase() !== "currency") { add.problem([line], "unknown", text, at); continue; }
    if (["trade", "spend", "receive", "adjustment"].includes(type) || sub === "delistingconversion") { const k = cells[c.ref]; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); }
    else if (type === "staking" || (type === "earn" && (sub === "reward" || (!sub && fee)))) {
      const net = amount - fee;
      if (net < 0) add.problem([line], "unknown", text, at); else if (FIAT.has(coin)) add.skip("fiat"); else if (net) add.items(reward(coin, net, at), [r]);
    } else if (type === "earn" && /^(allocation|deallocation|autoallocat(e|ion)|migration)$/.test(sub)) add.skip("internal");
    else if (type === "transfer" && /^(spottostaking|stakingtospot|spotfromstaking|stakingfromspot|spottofutures|spotfromfutures)$/.test(sub)) add.skip("internal");
    else if (type === "invite bonus" || ((type === "transfer" || type === "earn") && sub === "airdrop" && amount > 0)) { if (FIAT.has(coin)) add.skip("fiat"); else add.items(free(coin, amount - fee, at), [r]); }
    else if (type === "deposit" || type === "withdrawal") add.skip(FIAT.has(coin) ? "fiat" : type === "deposit" ? "in" : "out");
    else add.problem([line], "unknown", text, at);
  }
  for (const [ref, g] of groups) {
    try { add.items(trade(g, g.map((r) => ({ coin: r.coin, qty: Math.abs(r.fee) })), g[0].at, fx), g, ref); } catch (e) { if (!(e instanceof Problem)) throw e; add.failed(e, g); }
  }
}

/* ---------------------------------------------------------------- OKX and Bybit: files that list balance changes */

/** One trade from net balance changes (fees already inside them). Exactly one coin out and one in, or it isn't understood. */
function netTrade(g, fx) {
  if (new Set(g.map((r) => r.coin)).size > 2) throw new Problem("mixed");
  return trade(g, [], g[0].at, fx);
}
function groupBy(list, keyOf) {
  const m = new Map();
  for (const r of list) { const k = keyOf(r); if (!m.has(k)) m.set(k, []); m.get(k).push(r); }
  return m;
}
function addNet(g, fx, add, id) {
  try { add.items(netTrade(g, fx), g, id); } catch (e) { if (!(e instanceof Problem)) throw e; add.failed(e, g); }
}
const sided = (g) => g.some((r) => r.amount > 0) && g.some((r) => r.amount < 0);
const freeOrReward = (kind, r, add) => {
  if (r.amount < 0) add.problem([r.line], "unknown", r.text, r.at);
  else if (FIAT.has(r.coin)) add.skip("fiat");
  else if (r.amount) add.items(kind === "reward" ? reward(r.coin, r.amount, r.at) : free(r.coin, r.amount, r.at), [r]);
};

/**
 * OKX "Trading history": two rows for each spot trade, one per coin, with the same order ID.
 * Balance Change should already have the fee inside; each row is checked against its own amount and fee.
 */
function readOkxTrades(rows, head, fx, add, offset) {
  const h = head.cells.map(norm), col = (...k) => h.findIndex((x) => k.includes(x)), last = (...k) => h.findLastIndex((x) => k.includes(x));
  const c = { order: col("orderid"), t: h.findIndex((x) => x.startsWith("time")), kind: col("tradetype"), act: col("action", "type"), n: col("amount"), unit: col("tradingunit", "unit"), price: col("filledprice"), fee: col("fee"), feeUnit: col("feeunit"), ch: col("balancechange"), bal: last("balanceunit", "unit") };
  const spot = [];
  for (const { line, cells } of rows) {
    const kind = (cells[c.kind] || "").toLowerCase(), coin = (cells[c.bal] || "").toUpperCase(), change = readNum(cells[c.ch]);
    const at = readTime(cells[c.t], offset), text = `${cells[c.kind] || ""} ${cells[c.act] || ""} ${cells[c.ch] || ""} ${coin}`.trim();
    if (!at) { add.problem([line], "time", text); continue; }
    add.seen(at);
    if (kind === "transfer") { add.skip("internal"); continue; }
    if (/margin|perpetual|swap|futures|option/.test(kind)) { add.unsupported(at); continue; }
    if (kind !== "spot") { add.problem([line], "unknown", text, at); continue; }
    if (!coin || change === null) { add.problem([line], "number", text, at); continue; }
    const r = { line, at, op: "spot", coin, amount: change, text, order: cells[c.order] || "" };
    const fee = readNum(cells[c.fee] || "0"), feeCoin = ((c.feeUnit >= 0 && cells[c.feeUnit]) || coin).toUpperCase();
    if (fee === null) r.bad = "number";
    else if (fee && feeCoin !== coin) r.feeCoin = feeCoin; // fine when it is the other coin of the trade, whose own row carries it
    else if (fee) {
      const n = Math.abs(readNum(cells[c.n]) ?? NaN), price = c.price >= 0 ? readNum(cells[c.price]) : null;
      const gross = (cells[c.unit] || "").toUpperCase() === coin ? n : n * (price ?? NaN);
      const off = (v) => Math.abs(Math.abs(change) - v) <= Math.abs(fee) * 0.1;
      if (off(gross + fee) || off(gross - fee)) { /* the fee is inside the change */ }
      else if (off(gross) && fee < 0) r.amount = change + fee;
      else r.bad = "totals";
    }
    spot.push(r);
  }
  for (const [order, all] of groupBy(spot, (r) => r.order || "@" + r.at.ts)) {
    // fills at different times stay apart, unless a trade's two rows were written at different times
    let parts = [...groupBy(all, (r) => r.at.ts).values()];
    if (!parts.every(sided)) parts = [all];
    for (const g of parts) {
      const bad = g.find((r) => r.bad), odd = g.find((r) => r.feeCoin && !g.some((x) => x.coin === r.feeCoin));
      if (bad || odd) add.failed(new Problem(bad ? bad.bad : "manyFees"), g);
      else addNet(g, fx, add, order + ":" + g.map((r) => r.amount + r.coin).sort().join("|"));
    }
  }
}

const OKX_INTERNAL = /^(stake|redeem staking|savings subscription|savings redemption|(from|to) .*(trading|funding|unified).*account)$/;

/** OKX "Funding history": deposits, withdrawals, earn. The balance before and after says what really moved. */
function readOkxFunding(rows, head, fx, add, offset) {
  const h = head.cells.map(norm), col = (k) => h.findIndex((x) => x.startsWith(k));
  const c = { t: col("time"), type: col("type"), before: col("beforebalance"), after: col("afterbalance"), coin: col("symbol") };
  const converts = [];
  for (const { line, cells } of rows) {
    const type = cells[c.type] || "", o = type.toLowerCase(), coin = (cells[c.coin] || "").toUpperCase();
    const a = readNum(cells[c.before]), b = readNum(cells[c.after]), at = readTime(cells[c.t], offset);
    const amount = a === null || b === null ? null : Number((b - a).toPrecision(12)), text = `${type} ${amount ?? ""} ${coin}`.trim();
    if (!at) { add.problem([line], "time", text); continue; }
    add.seen(at);
    if (!coin || amount === null) { add.problem([line], "number", text, at); continue; }
    const r = { line, at, op: o, coin, amount, text };
    if (OKX_INTERNAL.test(o)) add.skip("internal");
    else if (o === "deposit" || o === "withdrawal") add.skip(FIAT.has(coin) ? "fiat" : o === "deposit" ? "in" : "out");
    else if (/convert/.test(o)) converts.push(r);
    else if (/airdrop|rebate|bonus/.test(o)) freeOrReward("free", r, add);
    else if (/(staking|savings|earn).*(yield|interest|reward|earnings)/.test(o)) freeOrReward("reward", r, add);
    else add.problem([line], "unknown", text, at);
  }
  for (const g of groupBy(converts, (r) => r.at.ts).values()) addNet(g, fx, add);
}

/** Bybit transaction log of the Unified Trading Account: a row per coin; Change = cash flow + funding - fee. */
function readBybitUta(rows, head, fx, add) {
  const h = head.cells.map(norm), col = (k) => h.indexOf(k);
  const c = { coin: col("currency"), pair: col("contract"), type: col("type"), dir: col("direction"), n: col("change"), t: h.findIndex((x) => /^time(utc.*)?$/.test(x)) };
  const trades = [], converts = [];
  for (const { line, cells } of rows) {
    const type = cells[c.type] || "", o = type.toLowerCase().replace(/[^a-z]/g, ""), coin = (cells[c.coin] || "").toUpperCase(), amount = readNum(cells[c.n]);
    const at = readTime(cells[c.t]), text = `${type} ${cells[c.pair] || ""} ${cells[c.n] || ""} ${coin}`.replace(/ +/g, " ").trim();
    if (!at) { add.problem([line], "time", text); continue; }
    add.seen(at);
    if (!coin || amount === null) { add.problem([line], "number", text, at); continue; }
    const r = { line, at, op: o, coin, amount, text, pair: cells[c.pair] || "" };
    if (o === "trade") trades.push(r);
    else if (["currencybuy", "currencysell", "exchangein", "exchangeout"].includes(o)) converts.push(r);
    else if (/^(transfer(in|out)|(flexiblestaking|fixedstaking|onchainearn)(subscription|redemption|refund))$/.test(o)) add.skip("internal");
    else if (/^(settlement|delivery|liquidation|adl|borrow|repay|funding|.*(split|repayment|loan).*)$/.test(o) || (o === "interest" && amount < 0)) add.unsupported(at);
    else if (o === "interest" || o === "byusdtinterest") freeOrReward("reward", r, add);
    else if (o === "airdrop" || o === "bonus" || o === "feerefund") freeOrReward("free", r, add);
    else if (o === "deposit" || o === "withdraw") add.skip(FIAT.has(coin) ? "fiat" : o === "deposit" ? "in" : "out");
    else add.problem([line], "unknown", text, at);
  }
  for (const pair of groupBy(trades, (r) => r.pair).values()) {
    const g = [...groupBy(pair.sort((a, b) => a.at.ts - b.at.ts), (r) => r.at.ts).values()];
    for (let i = 0; i < g.length; i++) {
      const next = g[i + 1];
      if (sided(g[i])) addNet(g[i], fx, add);
      else if (next && !sided(next) && next[0].at.ts - g[i][0].at.ts <= 1000 && sided([...g[i], ...next]) && new Set([...g[i], ...next].map((r) => r.coin)).size === 2) { addNet([...g[i], ...next], fx, add); i++; }
      else if (new Set(g[i].map((r) => r.coin)).size === 1) g[i].forEach((r) => add.unsupported(r.at)); // a spot trade moves two coins; only futures move one
      else add.failed(new Problem("oneSided"), g[i]);
    }
  }
  for (const g of groupBy(converts, (r) => r.at.ts).values()) addNet(g, fx, add);
}

/** Bybit Funding Account history. Its wording isn't documented, so only clear words are taken and the rest is reported. */
function readBybitFunding(rows, head, fx, add) {
  const h = head.cells.map(norm), col = (k) => h.indexOf(k);
  const c = { t: h.findIndex((x) => x.startsWith("datetime")), coin: col("coin"), n: col("qty"), type: col("type"), note: col("description") };
  const converts = [];
  for (const { line, cells } of rows) {
    const words = [cells[c.type], c.note >= 0 ? cells[c.note] : ""].filter(Boolean).join(" / "), o = words.toLowerCase();
    const coin = (cells[c.coin] || "").toUpperCase(), amount = readNum(cells[c.n]), at = readTime(cells[c.t]), text = `${words} ${cells[c.n] || ""} ${coin}`.trim();
    if (!at) { add.problem([line], "time", text); continue; }
    add.seen(at);
    if (!coin || amount === null) { add.problem([line], "number", text, at); continue; }
    const r = { line, at, op: o, coin, amount, text };
    if (/convert/.test(o)) converts.push(r);
    else if (/card|p2p|buy|purchase|pay\b|payment|loan|borrow/.test(o)) add.problem([line], "unknown", text, at);
    else if (/airdrop|bonus|rebate|referral|cashback|voucher|coupon/.test(o)) freeOrReward("free", r, add);
    else if (/subscri|redempt|redeem|principal|unstak/.test(o)) add.skip("internal");
    else if (/(earn|saving|staking|launchpool|mining).*(interest|yield|reward|profit)|(interest|yield|reward|profit).*(earn|saving|staking|launchpool|mining)/.test(o)) freeOrReward("reward", r, add);
    else if (/transfer/.test(o)) add.skip("internal");
    else if (/deposit/.test(o)) add.skip(FIAT.has(coin) ? "fiat" : "in");
    else if (/withdraw/.test(o)) add.skip(FIAT.has(coin) ? "fiat" : "out");
    else add.problem([line], "unknown", text, at);
  }
  for (const g of groupBy(converts, (r) => r.at.ts).values()) addNet(g, fx, add);
}

/* ---------------------------------------------------------------- the whole file */

const READERS = {
  binance: ["binance", readBinance], coinbase: ["coinbase", readCoinbase], kraken: ["kraken", readKraken],
  "okx-trades": ["okx", readOkxTrades], "okx-funding": ["okx", readOkxFunding],
  "bybit-uta": ["bybit", readBybitUta], "bybit-funding": ["bybit", readBybitFunding],
};

/**
 * → { source, items: [{ tx, need, original, free, line }], problems: [{ lines, reason, text, date }],
 *     unsupported, skipped: { in, out, fiat, internal }, from, to }
 * or { error: "empty" | "format" | "edited" | "binance-trades" | "kraken-trades" | "bybit-other" | "okx-orders" }.
 * assumedUtc: the file doesn't name its time zone and the exchange lets the visitor pick one.
 * fx: { USD: { "2027-01-04": 1.1 }, … } from fx.json; without it, amounts in other currencies are asked for.
 */
export function readExchangeFile(text, fx = {}) {
  const { rows, sep } = parseCsv(text);
  if (!rows.length) return { error: "empty" };
  const found = detect(rows);
  if (!found) return { error: "format" };
  if (!READERS[found.kind]) return { error: found.kind };
  if (sep === ";") return { error: "edited" }; // saved again by a spreadsheet: decimals and dates may have changed
  const [source, read] = READERS[found.kind];
  const zone = rows.slice(0, found.at + 1).map((r) => r.cells.join(" ")).join(" ").match(/UTC\s*(?:([+-]\d{1,2})(?::?00)?)?(?![\d:])/i);
  const res = { source, assumedUtc: source === "okx" && !zone, items: [], problems: [], unsupported: 0, skipped: { in: 0, out: 0, fiat: 0, internal: 0 }, from: null, to: null };
  const counts = new Map();
  const add = {
    seen(at) { if (!res.from || at.date < res.from) res.from = at.date; if (!res.to || at.date > res.to) res.to = at.date; },
    skip(k) { res.skipped[k]++; },
    unsupported() { res.unsupported++; },
    problem(lines, reason, text, at) { res.problems.push({ lines, reason, text, date: at ? at.date : null }); },
    failed(e, g) { add.problem(g.map((r) => r.line), e.reason, g.map((r) => r.text).join(" · ") + (e.detail ? ` (${e.detail})` : ""), g[0].at); },
    items(list, g, id) {
      const bad = list.find((x) => txError(x.tx) !== null);
      if (bad) { add.problem(g.map((r) => r.line), "number", g.map((r) => r.text).join(" · "), g[0].at); return; }
      // Same content, same key, whichever export it comes from; true repeats within one file are numbered.
      const base = `${g[0].at.ts}|` + (id || g[0].id || g.map((r) => `${r.op}:${r.amount}${r.coin}`).sort().join("|"));
      const n = (counts.get(base) || 0) + 1;
      counts.set(base, n);
      list.forEach((x, i) => res.items.push({ ...x, line: g[0].line, tx: { ...x.tx, src: source, key: `${base}#${n}${i ? "." + i : ""}` } }));
    },
  };
  read(rows.slice(found.at + 1), rows[found.at], fx, add, zone && zone[1] ? Number(zone[1]) : 0);
  res.items.sort((a, b) => (a.tx.date + a.tx.time < b.tx.date + b.tx.time ? -1 : a.tx.date + a.tx.time > b.tx.date + b.tx.time ? 1 : 0));
  return res;
}

/** Items not already in the list (matched by exchange and key), and how many were. */
export function withoutKnown(items, txs) {
  const known = new Set(txs.filter((x) => x.key).map((x) => x.src + "|" + x.key));
  const fresh = items.filter((x) => { const k = x.tx.src + "|" + x.tx.key; if (known.has(k)) return false; known.add(k); return true; });
  return { fresh, known: items.length - fresh.length };
}

/** Hand-typed transactions that look like one of the imported ones: same day, kind, coin and (nearly) quantity. */
export function lookAlikes(items, txs) {
  const near = (a, b) => Math.abs(a - b) <= 0.005 * Math.max(a, b);
  return txs.filter((x) => !x.src && items.some(({ tx }) => tx.date === x.date && tx.type === x.type && tx.coin === x.coin && near(tx.qty, x.qty)));
}

/** Daily euro prices [[ms, price], …] → the price of a Greek calendar day (the first point of that day, else the one before within 2 days). */
export function priceOn(prices, date) {
  const t = Date.parse(date);
  const near = (prices || []).filter(([ms, p]) => p > 0 && ms >= t - 2 * 864e5 && ms < t + 864e5);
  const sameDay = near.find(([ms]) => ms >= t);
  return sameDay ? sameDay[1] : near.length ? near[near.length - 1][1] : null;
}
