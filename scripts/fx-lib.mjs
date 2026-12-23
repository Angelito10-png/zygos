/** ECB "csvdata" (columns CURRENCY, TIME_PERIOD, OBS_VALUE among others) → { USD: { "2027-01-04": 1.1 }, … } */
export function parseEcb(csv) {
  const [head, ...lines] = csv.trim().split(/\r?\n/);
  const h = head.split(","), c = h.indexOf("CURRENCY"), d = h.indexOf("TIME_PERIOD"), v = h.indexOf("OBS_VALUE");
  if (c < 0 || d < 0 || v < 0) throw new Error("Unexpected ECB columns: " + head.slice(0, 200));
  const out = {};
  for (const l of lines) {
    const x = l.split(","), rate = Number(x[v]);
    if (/^\d{4}-\d{2}-\d{2}$/.test(x[d]) && rate > 0) (out[x[c]] ||= {})[x[d]] = rate;
  }
  return out;
}
