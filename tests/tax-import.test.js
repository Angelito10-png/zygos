import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ledger, txError } from "../src/tax.js?v=__V__";
import { parseCsv, readNum, readTime, readExchangeFile, withoutKnown, lookAlikes, rateOn, priceOn, krakenCoin } from "../src/tax-import.js?v=__V__";
import { TAX_KEYS } from "../src/i18n-tax.js?v=__V__";
import { parseEcb } from "../scripts/fx-lib.mjs";

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ≈ ${b}`);
const BN = "User_ID,UTC_Time,Account,Operation,Coin,Change,Remark\n";
const bn = (...rows) => readExchangeFile(BN + rows.map((r) => (r.split(",").length > 4 ? `1,${r}` : `1,${r.split(",")[0]},Spot,${r.split(",").slice(1).join(",")},""`)).join("\n"), FX);
const CB = '\nTransactions\nUser,Someone,abc\nID,Timestamp,Transaction Type,Asset,Quantity Transacted,Price Currency,Price at Transaction,Subtotal,Total (inclusive of fees and/or spread),Fees and/or Spread,Notes\n';
const cb = (...rows) => readExchangeFile(CB + rows.join("\n"), FX);
const KR = '"txid","refid","time","type","subtype","aclass","asset","wallet","amount","fee","balance"\n';
const kr = (...rows) => readExchangeFile(KR + rows.join("\n"), FX);
const FX = { USD: { "2027-01-08": 1.25 }, GBP: { "2027-01-08": 0.8 } };
const only = (r) => { assert.deepEqual(r.problems, []); assert.equal(r.items.length, 1); return r.items[0].tx; };

test("CSV: quotes, separators, line numbers, byte order mark", () => {
  const { rows } = parseCsv('\ufeffa,b\r\n"x, ""y""\nz",2\r\n\r\n3,4');
  assert.deepEqual(rows.map((r) => r.cells), [["a", "b"], ['x, "y"\nz', "2"], ["3", "4"]]);
  assert.deepEqual(rows.map((r) => r.line), [1, 2, 5]);
});

test("numbers and times are read exactly or not at all", () => {
  assert.equal(readNum("-1,234.50"), -1234.5); assert.equal(readNum("€1,234.5"), 1234.5); assert.equal(readNum("(2.5)"), -2.5); assert.equal(readNum("1E-8"), 1e-8);
  for (const bad of ["", "1,5", "1.234,5", "abc", "-", "1,23,456", "."]) assert.equal(readNum(bad), null, bad);
  assert.deepEqual([readTime("2026-12-31 22:30:00").date, readTime("2026-12-31 22:30:00").time], ["2027-01-01", "00:30:00"], "Greek new year");
  assert.equal(readTime("2027-07-01T21:30:00Z").date, "2027-07-02", "summer time");
  assert.equal(readTime("27-01-05 10:00:00").date, "2027-01-05");
  assert.equal(readTime("2027-01-05 10:00:00.1234 UTC").time, "12:00:00");
  for (const bad of ["05/01/2027 10:00", "2027-02-30 10:00:00", "1/5/27", ""]) assert.equal(readTime(bad), null, bad);
});

test("Binance: buy with euros and BNB fee, then a sale", () => {
  const r = bn("2027-01-05 10:00:00,Buy,BTC,0.1", "2027-01-05 10:00:00,Fee,BNB,-0.01", "2027-01-05 10:00:00,Transaction Related,EUR,-5000");
  const x = only(r);
  assert.deepEqual([x.type, x.coin, x.qty, x.value, x.feeCoin, x.feeQty], ["buy", "BTC", 0.1, 5000, "BNB", 0.01]);
  const s = only(bn("2027-02-05 10:00:00,Transaction Sold,BTC,-0.1", "2027-02-05 10:00:00,Transaction Revenue,EUR,6000", "2027-02-05 10:00:01,Transaction Fee,EUR,-6"));
  assert.deepEqual([s.type, s.qty, s.value, s.fee], ["sell", 0.1, 6000, 6]);
  const L = ledger([{ date: "2027-01-01", type: "buy", coin: "BNB", qty: 1, value: 600, fee: 0 }, x, s]);
  near(L.years[0].gain, 6000 - 6 - 5000 - 6);
  near(L.holdings[0].qty, 0.99); near(L.holdings[0].cost, 594);
});

test("Binance: fee in the coin received or given, partial fills, old files that write Buy on both sides", () => {
  const a = only(bn("2027-01-05 10:00:00,Buy,ETH,1", "2027-01-05 10:00:00,Buy,USDT,-2000", "2027-01-05 10:00:00,Buy,ETH,1", "2027-01-05 10:00:00,Buy,USDT,-2000", "2027-01-05 10:00:00,Fee,ETH,-0.001", "2027-01-05 10:00:00,Fee,ETH,-0.001"));
  assert.equal(a.type, "swap"); assert.equal(a.coin, "USDT"); assert.equal(a.qty, 4000); assert.equal(a.to, "ETH"); near(a.toQty, 1.998);
  const b = only(bn("2027-01-05 10:00:00,Sell,BNB,-1", "2027-01-05 10:00:00,Sell,USDT,600", "2027-01-05 10:00:00,Fee,BNB,-0.001"));
  near(b.qty, 1.001); assert.equal(b.toQty, 600);
});

test("Binance: what can't be told apart is a problem, not a guess", () => {
  const r = bn("2027-01-05 10:00:00,Buy,ETH,1", "2027-01-05 10:00:00,Buy,EUR,-2000", "2027-01-05 10:00:00,Sell,ETH,-1", "2027-01-05 10:00:00,Sell,EUR,2100");
  assert.equal(r.items.length, 0); assert.equal(r.problems[0].reason, "mixed"); assert.deepEqual(r.problems[0].lines, [2, 3, 4, 5]);
  assert.equal(bn("2027-01-05 10:00:00,Buy,ETH,1").problems[0].reason, "oneSided");
  assert.equal(bn("2027-01-05 10:00:00,Something New,ETH,1").problems[0].reason, "unknown");
  assert.equal(bn("05/01/2027 10:00,Buy,ETH,1").problems[0].reason, "time");
  assert.equal(bn("2027-01-05 10:00:00,Buy,ETH,x").problems[0].reason, "number");
});

test("Binance: legs a second apart, conversions, dust, rewards, gifts, moves, futures", () => {
  assert.equal(only(bn("2027-01-05 10:00:00,Buy,ETH,1", "2027-01-05 10:00:01,Buy,EUR,-2000")).value, 2000);
  assert.equal(only(bn("2027-01-05 10:00:00,Binance Convert,EUR,-50", "2027-01-05 10:00:00,Binance Convert,USDC,55")).type, "buy");
  const dust = bn("2027-01-05 10:00:00,Small Assets Exchange BNB,ADA,-1", "2027-01-05 10:00:00,Small Assets Exchange BNB,BNB,0.001", "2027-01-05 10:00:00,Small Assets Exchange BNB,XRP,-1", "2027-01-05 10:00:00,Small Assets Exchange BNB,BNB,0.003");
  assert.deepEqual(dust.items.map((x) => [x.tx.coin, x.tx.to]), [["ADA", "BNB"], ["XRP", "BNB"]]); near(dust.items[0].tx.toQty * 2, 0.004);
  const r = bn("2027-01-05 10:00:00,Simple Earn Flexible Interest,SOL,0.01", "2027-01-05 10:00:00,Airdrop Assets,NEW,5", "2027-01-05 10:00:00,Simple Earn Flexible Subscription,SOL,-1", "2027-01-05 10:00:00,Deposit,BTC,1", "2027-01-05 10:00:00,Withdraw,BTC,-1", "2027-01-05 10:00:00,Fiat Deposit,EUR,100", "2027-01-05 10:00:00,USD-M Futures,Realized Profit and Loss,USDT,5,x");
  assert.deepEqual(r.items.map((x) => [x.tx.type, x.need, !!x.free]), [["reward", "price", false], ["buy", null, true]]);
  assert.deepEqual(r.skipped, { in: 1, out: 1, fiat: 1, internal: 1 }); assert.equal(r.unsupported, 1); assert.deepEqual(r.problems, []);
  assert.equal(bn("2027-01-05 10:00:00,Buy Crypto,BTC,0.01").items[0].need, "cost");
});

test("Coinbase: euro and dollar trades, crypto pairs, conversions", () => {
  const b = only(cb('1,2027-01-05 10:00:00 UTC,Buy,BTC,0.01,EUR,€50000,€500.00,€507.45,€7.45,Bought 0.01 BTC for 507.45 EUR'));
  assert.deepEqual([b.type, b.value, b.fee, b.key.endsWith("#1")], ["buy", 507.45, 0, true]);
  const s = only(cb('2,2027-01-09 10:00:00 UTC,Advanced Trade Sell,BTC,-0.01,USD,$62500,$625.00,$623.75,$1.25,Sold 0.01 BTC for 623.75 USD on BTC-USD at 62500 USD/BTC'));
  assert.deepEqual([s.type, s.qty], ["sell", 0.01]); near(s.value, 623.75 / 1.25); // Saturday: Friday's rate
  const q = only(cb('3,2027-01-05 10:00:00 UTC,Advanced Trade Buy,ETH,1,EUR,€2000,€2000,€2010,€10,"Bought 1 ETH for 2,211.5 USDC on ETH-USDC at 2200 USDC/ETH"'));
  assert.deepEqual([q.type, q.coin, q.qty, q.to, q.toQty], ["swap", "USDC", 2211.5, "ETH", 1]);
  const c = only(cb('4,2027-01-05 10:00:00 UTC,Convert,ETH,-1,EUR,€2000,€2000,€2010,€10,Converted 1 ETH to 0.039 BTC'));
  assert.deepEqual([c.coin, c.to, c.toQty], ["ETH", "BTC", 0.039]);
});

test("Coinbase: rewards have a value, moves don't count, odd lines are problems", () => {
  const r = cb('1,2027-01-05 10:00:00 UTC,Staking Income,ETH,0.01,EUR,€2000,€20,€20,€0,', '2,2027-01-05 10:00:00 UTC,Send,BTC,-0.1,EUR,€1,€1,€1,€0,Sent', '3,2027-01-05 10:00:00 UTC,Deposit,EUR,100,EUR,€1,€100,€100,€0,', '4,2027-01-05 10:00:00 UTC,Learning Reward,GRT,5,EUR,€0.1,€0.5,€0.5,€0,');
  assert.deepEqual(r.items.map((x) => [x.tx.type, x.tx.value, x.need]), [["reward", 20, null], ["buy", 0, null]]);
  assert.deepEqual([r.skipped.out, r.skipped.fiat], [1, 1]);
  assert.equal(cb('1,2027-01-05 10:00:00 UTC,Buy,BTC,0.01,EUR,€50000,€500,€490,€7,Bought 0.01 BTC for 490 EUR').problems[0].reason, "totals");
  assert.equal(cb('1,2027-01-05 10:00:00 UTC,Buy,BTC,0.01,EUR,€50000,€500,€507,€7,').problems[0].reason, "notes");
  assert.equal(cb('1,2027-01-05 10:00:00 UTC,Mystery,BTC,0.01,EUR,€50000,€500,€507,€7,').problems[0].reason, "unknown");
  const jpy = cb('1,2027-01-05 10:00:00 UTC,Sell,BTC,0.01,JPY,9,¥,90000,10,Sold 0.01 BTC for 90000 JPY');
  assert.equal(jpy.items[0].need, "value", "no rate for the currency: ask, don't assume");
});

test("Kraken: ledger rows joined by refid, fees, rewards, staked balances", () => {
  const b = only(kr('"L1","T1","2027-01-05 10:00:00","trade","","currency","ZEUR","spot / main",-1000.0000,2.6000,0', '"L2","T1","2027-01-05 10:00:00","trade","","currency","XXBT","spot / main",0.02,0,0.02'));
  assert.deepEqual([b.type, b.coin, b.qty, b.value, b.fee, b.key], ["buy", "BTC", 0.02, 1000, 2.6, b.key]);
  const c = only(kr('"L1","T1","2027-01-05 10:00:00","trade","","currency","XETH","m",-1,0,0', '"L2","T1","2027-01-05 10:00:00","trade","","currency","USDC","m",2000,3,0'));
  assert.deepEqual([c.type, c.coin, c.to, c.toQty], ["swap", "ETH", "USDC", 1997]);
  const r = kr('"","R0","2027-01-05 10:00:00","staking","","currency","SOL","m",9,0,0', '"L1","R1","2027-01-05 10:00:00","earn","reward","currency","SOL03.S","m",0.10,0.02,0', '"L2","R2","2027-01-05 10:00:00","earn","allocation","currency","SOL","m",-1,0,0', '"L3","R3","2027-01-05 10:00:00","deposit","","currency","XXBT","m",1,0,1', '"L4","R4","2027-01-05 10:00:00","margin","","currency","ZEUR","m",5,0,1', '"L5","R5","2027-01-05 10:00:00","trade","","currency","XXBT","m",1,0,1');
  assert.equal(r.items.length, 1); near(r.items[0].tx.qty, 0.08); assert.equal(r.items[0].tx.coin, "SOL"); assert.equal(r.items[0].need, "price");
  assert.equal(r.unsupported, 1); assert.deepEqual(r.problems.map((p) => p.reason), ["oneSided"]);
  assert.deepEqual(["XXBT", "XBT.M", "ETH2.S", "DOT28.S", "XTZ", "ZEUR", "EUR.HOLD", "XXDG"].map(krakenCoin), ["BTC", "BTC", "ETH", "DOT", "XTZ", "EUR", "EUR", "DOGE"]);
});

const OK = "User ID,Order ID,Time,Trade Type,Symbol,Action,Amount,Trading Unit,Filled Price,PnL,Fee,Fee Unit,Position Change,Position Balance,Balance Change,Balance,Balance Unit\n";
const ok = (...rows) => readExchangeFile(OK + rows.join("\n"), FX);
test("OKX trading history: the fee is in the balance change, once", () => {
  const t = "2027-01-05 10:00:00";
  const b = ok(`1,A,${t},Spot,BTC-EUR,Buy,0.1,BTC,50000,0,-0.0001,BTC,0,0,0.0999,1,BTC`, `1,A,${t},Spot,BTC-EUR,Sell,5000,EUR,50000,0,0,EUR,0,0,-5000,1,EUR`);
  const x = only(b); assert.deepEqual([x.type, x.coin, x.qty, x.value, b.assumedUtc], ["buy", "BTC", 0.0999, 5000, true]);
  const s = only(ok(`1,B,${t},Spot,BTC-EUR,Sell,0.1,BTC,50000,0,0,,0,0,-0.1,1,BTC`, `1,B,${t},Spot,BTC-EUR,Buy,5000,EUR,50000,0,-5,EUR,0,0,5000,1,EUR`));
  assert.deepEqual([s.type, s.qty, s.value], ["sell", 0.1, 4995], "a change without the fee gets it taken off");
  assert.equal(ok(`1,B,${t},Spot,BTC-EUR,Sell,0.1,BTC,1,0,0,,0,0,-0.1,1,BTC`, `1,B,${t},Spot,BTC-EUR,Buy,5000,EUR,1,0,-5,EUR,0,0,4800,1,EUR`).problems[0].reason, "totals");
  const m = ok(`1,C,${t},Perpetual,BTC-USDT,Buy,1,BTC,1,0,0,USDT,0,0,-1,1,USDT`, `1,D,${t},Transfer,,Transfer in,1,BTC,,,,,,,1,1,BTC`, `1,E,${t},Spot,BTC-EUR,Buy,0.1,BTC,1,0,0,,0,0,0.1,1,BTC`);
  assert.deepEqual([m.unsupported, m.skipped.internal, m.problems[0].reason], [1, 1, "oneSided"]);
  const z = readExchangeFile(OK.replace("Time,", "Time(UTC+2),") + `1,B,2027-01-01 00:30:00,Transfer,,,,,,,,,,,1,1,BTC`); assert.equal(z.assumedUtc, false); assert.equal(z.from, "2027-01-01");
});
test("OKX: older columns, and funding history from the balances", () => {
  const old = "id,Order id,Time,Trade Type,Instrument,Type,Amount,Unit,PL,Fee,Position Change,Position Balance,Balance Change,Balance,Unit\n1,9,2027-01-05 10:00:00,Spot,ETH-USDC,Buy,1,ETH,0,-0.001,0,0,0.999,1,ETH\n1,9,2027-01-05 10:00:00,Spot,ETH-USDC,Sell,2000,USDC,0,0,0,0,-2000,1,USDC";
  const x = only(readExchangeFile(old)); assert.deepEqual([x.type, x.coin, x.qty, x.to, x.toQty], ["swap", "USDC", 2000, "ETH", 0.999]);
  const r = readExchangeFile("id,Time,Type,Amount,Before Balance,After Balance,Fee,Symbol\n" + ["Deposit,1,0,1,0,BTC", "Staking Yield,0.1,1,1.1,0,SOL", "Fee rebate,1,1,2,0,USDT", "To unified trading account,-1,1,0,0,BTC", "Convert,1,1,0,0,ETH", "Convert,2000,0,2000,0,EUR", "Strange,1,0,1,0,BTC"].map((l) => "1,2027-01-05 10:00:00," + l).join("\n"));
  assert.deepEqual(r.items.map((i) => i.tx.type).sort(), ["buy", "reward", "sell"]); near(r.items.find((i) => i.tx.type === "reward").tx.qty, 0.1);
  assert.deepEqual([r.skipped.in, r.skipped.internal, r.problems.length], [1, 1, 1]);
});
const by = (...rows) => readExchangeFile("UID: 1,,\nUid,Currency,Contract,Type,Direction,Quantity,Position,Filled Price,Funding,Fee Paid,Cash Flow,Change,Wallet Balance,Action,Time(UTC)\n" + rows.map((r) => { const [c, p, ty, d, ch, t] = r.split(","); return `1,${c},${p},${ty},${d},0,0,0,0,0,0,${ch},0,--,${t || "2027-01-05 10:00:00"}`; }).join("\n"), FX);
test("Bybit transaction log: spot trades from net changes, futures apart", () => {
  const x = only(by("BTC,BTCEUR,TRADE,BUY,0.0999", "EUR,BTCEUR,TRADE,BUY,-5000")); assert.deepEqual([x.type, x.qty, x.value, x.src], ["buy", 0.0999, 5000, "bybit"]);
  assert.equal(by("BTC,BTCEUR,TRADE,SELL,-0.1", "EUR,BTCEUR,TRADE,SELL,4995", "ETH,ETHEUR,TRADE,SELL,-1", "EUR,ETHEUR,TRADE,SELL,1998").items.length, 2, "two pairs in one second");
  assert.equal(only(by("BTC,BTCEUR,TRADE,SELL,-0.1", "EUR,BTCEUR,TRADE,SELL,4995,2027-01-05 10:00:01")).value, 4995);
  const r = by("USDT,BTCUSDT,TRADE,BUY,-0.5", "USDT,BTCUSDT,SETTLEMENT,,1", "BTC,,TRANSFER_IN,,1", "SOL,,INTEREST,,0.1", "BTC,,NEW_THING,,1", "USDC,,CURRENCY_BUY,,100", "EUR,,CURRENCY_SELL,,-90");
  assert.deepEqual([r.unsupported, r.skipped.internal, r.problems.length, r.items.map((i) => i.tx.type).sort().join()], [2, 1, 1, "buy,reward"]);
  assert.equal(by("BTC,BTCEUR,TRADE,BUY,0.1", "EUR,BTCEUR,TRADE,BUY,-5000", "BTC,BTCEUR,TRADE,SELL,-0.1", "EUR,BTCEUR,TRADE,SELL,5001").problems[0].reason, "mixed");
});
test("Bybit funding account: clear words only", () => {
  const r = readExchangeFile("Uid,Date & Time(UTC),Coin,QTY,Type,Account Balance,Description\n" + ["SOL,0.1,Earn,1,Flexible Savings Interest", "SOL,-5,Earn,1,Flexible Savings Subscription", "BTC,1,Deposit,1,Deposit", "BTC,-1,Transfer out,1,Transfer to Unified Trading Account", "BTC,0.1,Fiat,1,Card purchase", "EUR,-100,Convert,1,Convert", "USDC,110,Convert,1,Convert"].map((l) => "1,2027-01-05 10:00:00," + l).join("\n"));
  assert.deepEqual(r.items.map((i) => i.tx.type).sort(), ["buy", "reward"]); assert.deepEqual([r.skipped.internal, r.skipped.in, r.problems.length], [2, 1, 1]);
});

test("wrong files are named", () => {
  assert.equal(readExchangeFile("Uid,Date,Type,Asset,Chain,Amount,Tx ID,Status,Received Address\n").error, "bybit-other");
  assert.equal(readExchangeFile("Order ID,Order Time,Instrument,Side\n").error, "okx-orders");
  assert.equal(readExchangeFile("").error, "empty");
  assert.equal(readExchangeFile("a,b\n1,2").error, "format");
  assert.equal(readExchangeFile("Date(UTC),Pair,Side,Price,Executed,Amount,Fee\n").error, "binance-trades");
  assert.equal(readExchangeFile('"txid","ordertxid","pair","time","type"\n').error, "kraken-trades");
  assert.equal(readExchangeFile(BN.replaceAll(",", ";") + "1;2027-01-05 10:00:00;Spot;Buy;BTC;0,1;").error, "edited");
});

test("overlapping files add nothing twice, but real repeats within a file stay", () => {
  const same = ["2027-01-05 10:00:00,Simple Earn Flexible Interest,SOL,0.01", "2027-01-05 10:00:00,Simple Earn Flexible Interest,SOL,0.01"];
  const one = bn(...same), two = bn("2027-01-04 10:00:00,Simple Earn Flexible Interest,SOL,0.01", ...same);
  assert.equal(one.items.length, 2);
  const r = withoutKnown(two.items, one.items.map((x) => x.tx));
  assert.equal(r.fresh.length, 1); assert.equal(r.known, 2);
  assert.equal(withoutKnown([...one.items, ...two.items], []).fresh.length, 3, "two files chosen together");
  const typed = { date: "2027-01-05", type: "reward", coin: "SOL", qty: 0.01, value: 1, fee: 0 };
  assert.equal(lookAlikes(one.items, [typed, { ...typed, date: "2027-01-06" }]).length, 1);
});

test("within a day the clock decides, and a sale before the purchase has no cost", () => {
  const at = (time, type, value) => ({ date: "2027-01-05", time, type, coin: "BTC", qty: 1, value, fee: 0 });
  assert.equal(ledger([at("12:00:00", "sell", 900), at("10:00:00", "buy", 800)]).years[0].gain, 100);
  assert.equal(ledger([at("12:00:00", "buy", 800), at("10:00:00", "sell", 900)]).missing.length, 1);
  assert.equal(ledger([at("10:00:00", "sell", 900), at(undefined, "buy", 800)]).missing.length, 0, "a typed purchase that day counts first");
});

test("euro rates and prices of the day", () => {
  assert.equal(rateOn(FX, "USD", "2027-01-10"), 1.25); assert.equal(rateOn(FX, "USD", "2027-01-20"), null); assert.equal(rateOn({}, "USD", "2027-01-10"), null);
  assert.deepEqual(parseEcb("KEY,FREQ,CURRENCY,CURRENCY_DENOM,EXR_TYPE,EXR_SUFFIX,TIME_PERIOD,OBS_VALUE\nx,D,USD,EUR,SP00,A,2027-01-04,1.1\nx,D,USD,EUR,SP00,A,2027-01-05,"), { USD: { "2027-01-04": 1.1 } });
  const d = Date.parse("2027-01-05"), p = [[d - 864e5, 1], [d, 2], [d + 3600e3, 3]];
  assert.equal(priceOn(p, "2027-01-05"), 2); assert.equal(priceOn(p, "2027-01-06"), 3); assert.equal(priceOn(p, "2027-02-06"), null); assert.equal(priceOn(p, "2027-01-01"), null);
});

test("every imported transaction is one the calculator accepts, and every reason has a text", () => {
  const src = readFileSync(new URL("../src/tax-import.js", import.meta.url), "utf8");
  const reasons = new Set([...src.matchAll(/Problem\("(\w+)"|problem\([^;]*?, "(\w+)", /g)].map((m) => m[1] || m[2]));
  assert.ok(reasons.size >= 8);
  for (const lang of ["en", "el"]) for (const r of [...reasons, "unsupported"]) assert.ok(TAX_KEYS[lang]["xi_p_" + r], `${lang} ${r}`);
  for (const x of bn("2027-01-05 10:00:00,Buy,BTC,0.1", "2027-01-05 10:00:00,Buy,EUR,-10").items) assert.equal(txError(x.tx), null);
});
