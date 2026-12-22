/** The made-up numbers behind the corrections on the front page. */
import { sampleDoc } from "./samples";
import type { ChartSpec } from "./types";

const make = (text: string, spec: Partial<ChartSpec>) => sampleDoc({ id: "lesson", name: "Umbrella sales", blurb: "", text, spec: { source: "", ...spec } });

export const TEAPOTS = { old: 71, new: 75 };

/** Two teapots that are nearly equally good. */
export const teapots = make(`Teapot\tPours without dripping\nOld teapot\t${TEAPOTS.old}%\nNew teapot\t${TEAPOTS.new}%`, {
  type: "column",
  labels: "on",
  subtitle: "Tea drinkers who say the teapot pours without dripping",
});

export const SPILLS = [
  { name: "Tea", share: 30 },
  { name: "Coffee", share: 30 },
  { name: "Soup", share: 22 },
  { name: "Biscuit crumbs", share: 18 },
];

export const spills = make(`Spill\tShare\n${SPILLS.map((s) => `${s.name}\t${s.share}%`).join("\n")}`, {
  type: "bar",
  labels: "on",
  title: "Tea and coffee are level at 30%",
  subtitle: "What office keyboards are fed",
  focus: { series: [], keys: ["Tea", "Coffee"] },
});

/** Average minutes late for eight bus routes. One of them has a problem. */
const LATE: Record<string, number[]> = {
  "Route 1": [4.1, 4.3, 3.9, 4.4, 4.0, 4.2, 4.5, 4.1, 4.3, 4.0, 4.2, 4.4],
  "Route 2": [6.8, 6.2, 6.5, 5.9, 6.1, 5.6, 5.8, 5.2, 5.5, 5.1, 4.8, 4.9],
  "Route 3": [3.0, 3.4, 2.9, 3.3, 3.6, 3.1, 3.5, 3.2, 3.7, 3.4, 3.1, 3.5],
  "Route 5": [3.2, 3.5, 4.1, 4.0, 4.9, 5.6, 5.8, 6.9, 7.4, 8.1, 8.8, 9.6],
  "Route 7": [7.9, 7.4, 7.7, 7.1, 7.3, 6.8, 7.0, 6.4, 6.7, 6.1, 6.3, 5.8],
  "Route 9": [5.1, 5.6, 4.9, 5.4, 5.9, 5.2, 5.7, 5.3, 5.8, 5.5, 5.0, 5.4],
  "Route 12": [2.1, 2.4, 2.0, 2.6, 2.2, 2.7, 2.3, 2.8, 2.5, 2.9, 2.4, 2.6],
  "Route 14": [8.8, 8.1, 8.5, 7.9, 8.3, 7.6, 7.9, 7.2, 7.5, 6.9, 7.1, 6.6],
};
export const ROUTES = Object.keys(LATE);
/** The route the correction is about, as a column of the table. */
export const WORST = ROUTES.indexOf("Route 5") + 1;

const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const routes = make([["Month", ...ROUTES].join("\t"), ...months.map((month, i) => [month, ...ROUTES.map((name) => LATE[name][i].toFixed(1))].join("\t"))].join("\n"), {
  type: "line",
  subtitle: "Minutes late on average, by bus route",
});

/** The chart on the page for addresses that lead nowhere. */
export const missing = make("Pages\tCount\nAsked for\t1\nFound\t0", { type: "column", labels: "on", rule: false, margin: 0, focus: { series: [], keys: ["Asked for"] } });
