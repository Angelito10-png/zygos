import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseAmount, settleYear, quickTax, ledger, txError, cliffEnd, cents } from "../src/tax.js?v=__V__";
import { SYNC_KEYS } from "../src/account.js?v=__V__";
import { TAX_KEYS } from "../src/i18n-tax.js?v=__V__";

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ≈ ${b}`);
const buy = (date, coin, qty, value, fee = 0) => ({ date, type: "buy", coin, qty, value, fee });
const sell = (date, coin, qty, value, fee = 0) => ({ date, type: "sell", coin, qty, value, fee });

test("500 € is a cliff: exempt up to 500.00, then everything is taxed from the first euro", () => {
  assert.equal(settleYear(500).tax, 0);
  assert.equal(settleYear(500).exempt, true);
  assert.equal(settleYear(500.01).tax, 50);
  assert.equal(settleYear(501).tax, 50.1);
  assert.equal(settleYear(2000).tax, 200);
  assert.equal(settleYear(500.004).tax, 0, "fractions of a cent don't cross the limit");
  assert.equal(settleYear(0).tax, 0);
  assert.equal(cliffEnd, 555.56);
  assert.equal(cents(cliffEnd - settleYear(cliffEnd).tax), 500);
  assert.ok(555.5 - settleYear(555.5).tax < 500);
});

test("published example (Taxheaven): two purchases with fees, partial sale → 384 €", () => {
  const r = ledger([buy("2027-02-01", "BTC", 0.5, 30000, 100), buy("2027-03-01", "BTC", 0.5, 40000, 100), sell("2027-06-01", "btc", 0.4, 32000, 80)]);
  near(r.sales[0].cost, 28080); near(r.sales[0].proceeds, 31920); near(r.sales[0].avg, 70200);
  assert.equal(r.years[0].gain, 3840); assert.equal(r.years[0].tax, 384);
  near(r.holdings[0].qty, 0.6); near(r.holdings[0].cost, 42120);
});

test("a loss over 500 € is carried in full; a smaller one is not", () => {
  assert.equal(settleYear(-500).newLoss, 0); assert.equal(settleYear(-500).lostLoss, 500);
  assert.equal(settleYear(-500.01).newLoss, 500.01);
  assert.equal(settleYear(-800).tax, 0);
});

test("carried losses come off before the 500 € check", () => {
  assert.deepEqual([settleYear(1200, 800).net, settleYear(1200, 800).tax], [400, 0]);
  assert.deepEqual([settleYear(2000, 800).net, settleYear(2000, 800).tax], [1200, 120]);
  assert.equal(settleYear(300, 800).used, 300);
});

test("losses last five years, oldest first, and other years' losses aren't mixed in", () => {
  const year = (y, gain) => [buy(`${y}-01-10`, "X" + y, 1, 5000), sell(`${y}-02-10`, "X" + y, 1, 5000 + gain)];
  const last = (list) => ledger(list.flat()).years.at(-1);
  assert.equal(last([year(2027, -2000), year(2032, 3000)]).tax, 100, "fifth year still counts");
  assert.equal(last([year(2027, -2000), year(2033, 3000)]).tax, 300, "sixth year is too late");
  const r = ledger([year(2027, -1000), year(2028, -2000), year(2032, 1500), year(2033, 3000)].flat());
  assert.deepEqual(r.years.map((y) => y.tax), [0, 0, 0, 150]);
  assert.deepEqual(r.years.map((y) => y.carriedLeft), [1000, 3000, 1500, 0]);
});

test("gains and losses of the same year are netted, a small loss included", () => {
  const r = ledger([buy("2027-01-01", "A", 1, 1000), buy("2027-01-01", "B", 1, 1000), sell("2027-05-01", "A", 1, 1900), sell("2027-06-01", "B", 1, 600)]);
  assert.equal(r.years[0].gain, 500); assert.equal(r.years[0].tax, 0);
});

test("crypto to crypto is not taxed and the old cost moves to the new coin", () => {
  const r = ledger([buy("2026-05-01", "BTC", 1, 10000), { date: "2027-02-01", type: "swap", coin: "BTC", qty: 0.5, to: "USDC", toQty: 20000, fee: 10 }]);
  assert.deepEqual(r.years, []); assert.equal(r.sales.length, 0);
  near(r.holdings.find((h) => h.coin === "USDC").cost, 5010);
  const s = ledger([buy("2026-05-01", "BTC", 1, 10000), { date: "2027-02-01", type: "swap", coin: "BTC", qty: 0.5, to: "USDC", toQty: 20000, fee: 10 }, sell("2027-03-01", "USDC", 20000, 18000)]);
  assert.equal(s.years[0].gain, 12990); assert.equal(s.years[0].tax, 1299);
});

test("paying with crypto is taxed like a sale", () => {
  const r = ledger([buy("2026-01-01", "ETH", 2, 2000), { date: "2027-04-01", type: "spend", coin: "ETH", qty: 1, value: 3000, fee: 0 }]);
  assert.equal(r.years[0].tax, 200);
});

test("coins without a recorded purchase count as zero cost, and are reported", () => {
  const r = ledger([buy("2027-01-01", "SOL", 10, 1000), sell("2027-02-01", "SOL", 15, 3000)]);
  assert.equal(r.years[0].gain, 2000); assert.equal(r.years[0].tax, 200);
  assert.deepEqual(r.missing, [{ date: "2027-02-01", coin: "SOL", qty: 5 }]);
  assert.equal(ledger([buy("2027-01-01", "S", 0.1, 10), buy("2027-01-02", "S", 0.2, 20), sell("2027-02-01", "S", 0.3, 40)]).missing.length, 0, "float dust is not a missing purchase");
});

test("a later purchase doesn't change the cost of an earlier sale, whatever order it is typed in", () => {
  const list = [sell("2027-03-01", "BTC", 1, 3000), buy("2027-04-01", "BTC", 1, 9000), buy("2027-01-01", "BTC", 1, 1000)];
  assert.equal(ledger(list).years[0].gain, 2000);
});

test("sales before 2027 use up coins but are kept apart from the new tax", () => {
  const r = ledger([buy("2025-01-01", "BTC", 2, 20000), sell("2026-12-31", "BTC", 1, 40000), sell("2027-01-01", "BTC", 1, 40000)]);
  assert.equal(r.before.gain, 30000); assert.equal(r.before.sales, 1);
  assert.deepEqual(r.years.map((y) => [y.year, y.tax]), [[2027, 3000]]);
  const loss = ledger([buy("2025-01-01", "A", 1, 9000), sell("2026-02-01", "A", 1, 1000), buy("2027-01-01", "B", 1, 1000), sell("2027-02-01", "B", 1, 3000)]);
  assert.equal(loss.years[0].tax, 200, "a loss before 2027 is not carried in");
});

test("rewards: 15% with no 500 € limit, and their value becomes the cost", () => {
  const r = ledger([{ date: "2027-03-01", type: "reward", coin: "ETH", qty: 0.1, value: 200, fee: 0 }, sell("2027-09-01", "ETH", 0.1, 900)]);
  assert.equal(r.years[0].rewardTax, 30); assert.equal(r.years[0].gain, 700); assert.equal(r.years[0].tax, 70); assert.equal(r.years[0].total, 100);
});

test("quick totals", () => {
  assert.equal(quickTax({ proceeds: 25000, cost: 15000 }).tax, 1000);
  assert.equal(quickTax({ proceeds: 6000, cost: 0 }).tax, 600);
  assert.equal(quickTax({ proceeds: 1600, cost: 1000, fees: 100 }).tax, 0);
});

test("amounts typed the Greek or the English way", () => {
  const money = { "1.500": 1500, "1,500": 1500, "1500": 1500, "1.500,50": 1500.5, "1,500.50": 1500.5, "12,5": 12.5, "12.50": 12.5, "1.234.567": 1234567, "0,125": 0.125, "2.000 €": 2000, "1.234.567,8": 1234567.8 };
  for (const [s, v] of Object.entries(money)) assert.equal(parseAmount(s), v, s);
  assert.equal(parseAmount("1.500", "qty"), 1.5); assert.equal(parseAmount("0,00012345", "qty"), 0.00012345);
  for (const bad of ["", "abc", "-5", "1.2.3", "1,5,", "1e5", "12.34,5", "1.500,50,1", null]) assert.equal(parseAmount(bad), null, String(bad));
  assert.equal(cents(1.005), 1.01);
});

test("bad transactions are named, not counted", () => {
  assert.equal(txError(buy("2027-02-31", "BTC", 1, 1)), "date");
  assert.equal(txError(buy("2027-02-01", " ", 1, 1)), "coin");
  assert.equal(txError(buy("2027-02-01", "BTC", 0, 1)), "qty");
  assert.equal(txError(buy("2027-02-01", "BTC", 1, null)), "value");
  assert.equal(txError({ date: "2027-02-01", type: "swap", coin: "BTC", qty: 1, to: "btc", toQty: 1 }), "to");
  assert.deepEqual(ledger([buy("nope", "BTC", 1, 1)]).years, []);
});

test("tax page: strings in both languages, and the page is linked everywhere", () => {
  const { en, el } = TAX_KEYS;
  assert.deepEqual(Object.keys(en).sort(), Object.keys(el).sort());
  for (const k of Object.keys(en)) assert.equal(typeof en[k], typeof el[k], k);
  const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
  const page = read("tax.html");
  for (const [, k] of page.matchAll(/data-i18n(?:-aria)?="(x_\w+)"/g)) assert.ok(k in el, k);
  for (const f of ["index.html", "crypto.html", "markets.html", "portfolio.html", "invest.html", "library.html", "news.html", "tax.html", "learn.html"]) assert.ok(read(f).includes('data-nav="tax.html"'), f);
  assert.ok(page.includes('data-nav="tax.html" href="tax.html" aria-current="page"'));
  for (const f of ["sw.js", ".github/workflows/pages.yml", ".github/workflows/media.yml", "scripts/articles-lib.mjs"]) assert.ok(read(f).includes("tax.html"), f);
});

test("transactions stay in the browser: not synced to the account, not read by the AI helper", () => {
  const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
  const key = read("src/tax-app.js").match(/const KEY = "([^"]+)"/)[1];
  assert.ok(!SYNC_KEYS.includes(key));
  assert.ok(!/#tax/.test(read("src/helpbot.js")));
});
