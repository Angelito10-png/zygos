/**
 * Build step: turn the measurements of the "data" branch into the files the pages read.
 *   ranking.json          every coin's scores today, with the measurement of about a week before to compare with
 *   history/<coin>.json   that coin's weekly points
 * Usage: node scripts/build-scores.mjs <data-dir> <site-dir>
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ranges } from "../src/score-history.js?v=__V__";
import { weeklyDates } from "./measure-scores.mjs";

const point = (d, m, { t, f, i }) => ({ d, m, t, f, i });

/** latest: latest.json; weekly: the weekly files, oldest first. → { ranking, history: { id: file } } */
export function buildScores(latest, weekly) {
  const history = {};
  for (const w of weekly) for (const [id, x] of Object.entries(w.coins)) (history[id] ||= { v: 1, id, points: [] }).points.push(point(w.date, w.method, x));
  const coins = Object.entries(latest.coins).map(([id, x]) => {
    const past = (history[id] ? history[id].points : []).filter((p) => p.d < latest.date); // today against today says nothing
    const [week] = ranges(past, latest.date, latest.method);
    return { id, ...x, p: week ? { d: week.point.d, t: week.point.t, f: week.point.f, i: week.point.i } : null };
  });
  return { ranking: { v: 1, date: latest.date, at: latest.at, method: latest.method, since: weekly.length ? weekly[0].date : null, coins }, history };
}

if (process.argv[1] && process.argv[1].endsWith("build-scores.mjs")) {
  const [dir, out] = process.argv.slice(2), read = (f) => JSON.parse(readFileSync(f, "utf8"));
  if (!dir || !out) { console.error("Usage: node scripts/build-scores.mjs <data-dir> <site-dir>"); process.exit(1); }
  if (!existsSync(join(dir, "latest.json"))) { console.log("No measurements yet"); process.exit(0); }
  const { ranking, history } = buildScores(read(join(dir, "latest.json")), weeklyDates(dir).map((d) => read(join(dir, "weekly", `${d}.json`))));
  mkdirSync(join(out, "history"), { recursive: true });
  writeFileSync(join(out, "ranking.json"), JSON.stringify(ranking));
  let n = 0;
  for (const [id, h] of Object.entries(history)) if (/^[\w-][\w.-]*$/.test(id)) { writeFileSync(join(out, "history", `${id}.json`), JSON.stringify(h)); n++; }
  console.log(`Ranking: ${ranking.coins.length} coins from ${ranking.date}; history of ${n} coins since ${ranking.since}`);
}
