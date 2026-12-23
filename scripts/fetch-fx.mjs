/**
 * Build step: euro reference rates (fx.json) for the crypto tax calculator, so exchange files with
 * amounts in dollars, pounds or francs can be turned into euros without sending anything anywhere.
 * Source: European Central Bank, daily reference rates (units of currency per euro). Free, no key.
 *
 * Usage: node scripts/fetch-fx.mjs <out.json>
 */
import { writeFileSync } from "node:fs";
import { parseEcb } from "./fx-lib.mjs";

const OUT = process.argv[2] || "fx.json";
const URL = "https://data-api.ecb.europa.eu/service/data/EXR/D.USD+GBP+CHF.EUR.SP00.A?startPeriod=2013-01-01&format=csvdata&detail=dataonly";

const res = await fetch(URL, { signal: AbortSignal.timeout(60000) });
if (!res.ok) throw new Error(`ECB answered ${res.status}`);
const fx = parseEcb(await res.text());
for (const cur of ["USD", "GBP", "CHF"]) {
  const days = Object.keys(fx[cur] || {}).sort(), last = days[days.length - 1];
  if (days.length < 2500 || Date.now() - Date.parse(last) > 10 * 864e5) throw new Error(`${cur}: ${days.length} days, last ${last}. Keeping the published file.`);
  console.log(`${cur}: ${days.length} days, ${days[0]} to ${last} (${fx[cur][last]})`);
}
writeFileSync(OUT, JSON.stringify(fx));
