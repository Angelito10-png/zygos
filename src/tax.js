/**
 * Greek tax on crypto gains (Law 5354/2026, art. 42B of the Income Tax Code), for individuals and
 * tax years from 2027. Pure functions, unit-tested. An estimate, not a tax return.
 *
 * The rules this file applies:
 *  - Taxable: selling for money and paying with crypto. Swapping one crypto for another is not.
 *  - Gain = (proceeds − selling costs) − (average purchase price incl. buying costs × quantity sold).
 *  - Unknown purchase price counts as zero.
 *  - 10% on the year's net gain. Exempt when the net gain, after losses, is 500 € or less;
 *    above that the whole gain is taxed, from the first euro.
 *  - A yearly loss of more than 500 € is carried forward 5 years, against crypto gains only.
 *  - Staking, lending and liquidity rewards are interest: 15%, outside the 500 € limit. The value
 *    taxed becomes the purchase price of the coins received.
 * The law does not spell out two points; the choices made here are shown on the page:
 *  - after a swap, the new coin keeps the cost of the old one;
 *  - the average price is the running average of what was bought before each sale.
 */

export const RULES = { rate: 0.10, interestRate: 0.15, threshold: 500, carryYears: 5, from: 2027 };
export const TYPES = ["buy", "sell", "spend", "swap", "reward"];

/** Round to cents, halves away from zero, without 1.005-style float slips. */
export const cents = (v) => { const r = Math.sign(v) * Math.round(Math.abs(v) * 100 + 1e-6) / 100; return r === 0 ? 0 : r; };

/**
 * Read an amount typed the Greek or the English way. Returns null when it isn't a clear number.
 * One separator followed by exactly three digits is ambiguous ("1.500"): for euros it is a
 * thousands separator, since cents never have three digits; for quantities it is a decimal point.
 * The page always shows back how it read the number.
 */
export function parseAmount(text, kind = "money") {
  const s = String(text ?? "").replace(/[\s\u00a0€]/g, "");
  if (!/^\d[\d.,]*$|^[.,]\d+$/.test(s)) return null;
  const seps = s.match(/[.,]/g) || [];
  const groups = (x, sep) => { const p = x.split(sep); return /^\d{1,3}$/.test(p[0]) && p.slice(1).every((g) => /^\d{3}$/.test(g)) ? p.join("") : null; };
  let clean;
  if (!seps.length) clean = s;
  else if (new Set(seps).size === 2) {
    const dec = seps[seps.length - 1], at = s.lastIndexOf(dec);
    if (seps.filter((c) => c === dec).length > 1) return null;
    const whole = groups(s.slice(0, at), dec === "," ? "." : ",");
    if (whole === null) return null;
    clean = whole + "." + s.slice(at + 1);
  } else if (seps.length > 1) {
    clean = groups(s, seps[0]);
    if (clean === null) return null;
  } else {
    const [a, b] = s.split(seps[0]);
    clean = kind === "money" && b.length === 3 && /^[1-9]\d{0,2}$/.test(a) ? a + b : (a || "0") + "." + (b || "0");
  }
  const v = Number(clean);
  return isFinite(v) ? v : null;
}

/**
 * One tax year. gain: the year's net result from sales (may be negative); carried: older losses still usable.
 * → { gain, used, net, exempt, tax, newLoss (carried to later years), lostLoss (too small to carry) }
 */
export function settleYear(gain, carried = 0) {
  const g = cents(gain);
  if (g <= 0) {
    const loss = -g || 0;
    const carries = loss > RULES.threshold;
    return { gain: g, used: 0, net: g, exempt: false, tax: 0, newLoss: carries ? loss : 0, lostLoss: carries ? 0 : loss };
  }
  const used = Math.min(g, cents(Math.max(0, carried)));
  const net = cents(g - used);
  const exempt = net <= RULES.threshold;
  return { gain: g, used, net, exempt, tax: exempt ? 0 : cents(net * RULES.rate), newLoss: 0, lostLoss: 0 };
}

/** The quick calculator: totals of one year. */
export function quickTax({ proceeds = 0, cost = 0, fees = 0, carried = 0 } = {}) {
  return settleYear(proceeds - cost - fees, carried);
}

/** Just over the limit, the tax takes more than the extra gain: up to this net gain you keep less than with 500 €. */
export const cliffEnd = cents(RULES.threshold / (1 - RULES.rate));

const pos = (v) => typeof v === "number" && isFinite(v) && v > 0;
const nonNeg = (v) => typeof v === "number" && isFinite(v) && v >= 0;
const realDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || "") && !isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;
export const coinKey = (c) => String(c || "").trim().toUpperCase();

/** The first problem with a transaction ("date" | "coin" | "qty" | "to" | "toQty" | "value" | "fee"), or null. */
export function txError(x) {
  if (!x || !TYPES.includes(x.type)) return "type";
  if (!realDate(x.date) || x.date < "2009-01-01" || x.date > "2100-12-31") return "date";
  if (!coinKey(x.coin)) return "coin";
  if (!pos(x.qty)) return "qty";
  if (x.type === "swap") {
    if (!coinKey(x.to) || coinKey(x.to) === coinKey(x.coin)) return "to";
    if (!pos(x.toQty)) return "toQty";
  } else if (!nonNeg(x.value)) return "value";
  if (!nonNeg(x.fee ?? 0)) return "fee";
  return null;
}

/**
 * Work through a list of transactions
 * [{ date, type, coin, qty, value (€, total), fee (€), to, toQty }], and for imported ones also
 * time ("HH:MM:SS", orders the day) and feeCoin, feeQty: a fee taken in another coin. That coin leaves at
 * its own cost, which becomes the fee: the same total as taxing it as spent and deducting its value.
 * → { years: [{ year, gain, used, net, exempt, tax, newLoss, lostLoss, carriedLeft, rewards, rewardTax, total }],
 *     sales: [{ date, type, coin, qty, proceeds, cost, gain, avg, missing }],
 *     before: { gain, rewards, sales, rewardCount },   // earlier than 2027, not taxed by these rules
 *     holdings: [{ coin, qty, cost, avg }],
 *     missing: [{ date, coin, qty }] }                  // sold or swapped without a recorded purchase: zero cost
 */
export function ledger(txs) {
  // Within a day: by time when known. Hand-typed rows have none; beside timed ones, what came in counts first, what left last.
  const timed = new Set((txs || []).filter((x) => x && x.time).map((x) => x.date));
  const clock = (x) => x.time || (x.type === "buy" || x.type === "reward" ? "00:00:00" : "23:59:59");
  const list = (txs || []).filter((x) => txError(x) === null).map((x, i) => ({ x, i }))
    .sort((a, b) => (a.x.date < b.x.date ? -1 : a.x.date > b.x.date ? 1 : 0)
      || (timed.has(a.x.date) ? (clock(a.x) < clock(b.x) ? -1 : clock(a.x) > clock(b.x) ? 1 : 0) : 0) || a.i - b.i).map((o) => o.x);
  const pools = new Map(), sales = [], missing = [], byYear = new Map();
  const before = { gain: 0, rewards: 0, sales: 0, rewardCount: 0 };
  const pool = (c) => { const k = coinKey(c); if (!pools.has(k)) pools.set(k, { qty: 0, cost: 0 }); return pools.get(k); };
  const add = (c, qty, cost) => { const p = pool(c); p.qty += qty; p.cost += cost; };
  const yearOf = (y) => { if (!byYear.has(y)) byYear.set(y, { gain: 0, rewards: 0 }); return byYear.get(y); };
  /** Take qty out at average cost. What isn't covered by a recorded purchase leaves with zero cost. */
  const take = (x) => {
    const p = pool(x.coin), short = x.qty - p.qty;
    if (short >= -1e-9 * x.qty) { // everything (or more than everything) goes
      const cost = p.cost, gap = short > 1e-9 * x.qty ? short : 0;
      p.qty = 0; p.cost = 0;
      if (gap) missing.push({ date: x.date, coin: coinKey(x.coin), qty: gap });
      return { cost, gap };
    }
    const cost = p.cost * (x.qty / p.qty);
    p.qty -= x.qty; p.cost -= cost;
    return { cost, gap: 0 };
  };

  for (const x of list) {
    const year = Number(x.date.slice(0, 4)), taxed = year >= RULES.from;
    const fee = (x.fee ?? 0) + (x.feeCoin && pos(x.feeQty) ? take({ date: x.date, coin: x.feeCoin, qty: x.feeQty }).cost : 0);
    if (x.type === "buy") add(x.coin, x.qty, x.value + fee);
    else if (x.type === "swap") { const { cost } = take(x); add(x.to, x.toQty, cost + fee); }
    else if (x.type === "reward") {
      add(x.coin, x.qty, x.value + fee);
      if (taxed) yearOf(year).rewards += x.value; else { before.rewards += x.value; before.rewardCount++; }
    } else {
      const { cost, gap } = take(x);
      const proceeds = x.value - fee, gain = proceeds - cost;
      sales.push({ date: x.date, type: x.type, coin: coinKey(x.coin), qty: x.qty, proceeds, cost, gain, avg: cost / x.qty, missing: gap });
      if (taxed) yearOf(year).gain += gain; else { before.gain += gain; before.sales++; }
    }
  }

  // Losses are used oldest first and expire five years after the year they were made.
  let losses = [];
  const years = [...byYear.keys()].sort((a, b) => a - b).map((year) => {
    losses = losses.filter((l) => l.left > 0 && year - l.year <= RULES.carryYears);
    const { gain, rewards } = byYear.get(year);
    const s = settleYear(gain, losses.reduce((sum, l) => sum + l.left, 0));
    let use = s.used;
    for (const l of losses) { const d = Math.min(use, l.left); l.left = cents(l.left - d); use = cents(use - d); }
    if (s.newLoss) losses.push({ year, left: s.newLoss });
    const rewardTax = cents(cents(rewards) * RULES.interestRate);
    return { year, ...s, carriedLeft: cents(losses.reduce((sum, l) => sum + l.left, 0)), rewards: cents(rewards), rewardTax, total: cents(s.tax + rewardTax) };
  });

  const holdings = [...pools].filter(([, p]) => p.qty > 0).map(([coin, p]) => ({ coin, qty: p.qty, cost: p.cost, avg: p.cost / p.qty }));
  return { years, sales, before: { ...before, gain: cents(before.gain), rewards: cents(before.rewards) }, holdings, missing };
}
