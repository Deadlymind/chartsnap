import { t } from "@/i18n";
import type { DataShape } from "../shape";
import { ascending, extent, findOutliers, findShift, fitLine, longestRun, mean, median, quantile, sum } from "../stats";
import { runningSteps } from "../steps";
import type { ChartSpec, Dataset, Focus } from "../types";
import { isPercent, keyOf, nameOf, pointNote, sayShift, sayTrend, seriesName, wayOf, type Finding, type Speaker, type Walk } from "./speak";

/** What one series says about itself. Categories in a row first, then names without an order. */

export function shiftFinding(shape: DataShape, w: Walk, say: Speaker): Finding | null {
  const n = w.values.length;
  if (n < 6) return null;
  const cut = findShift(w.values, n >= 8 ? 3 : 2);
  const line = fitLine(w.values.map((_, i) => i), w.values);
  if (!cut || !line || cut.r2 < 0.6 || cut.r2 < line.r2 + 0.02) return null;
  const { before, after } = cut;
  const ratio = before > 0 && after > 0 ? after / before : null;
  if (ratio !== null && ratio < 1.12 && ratio > 0.89) return null;
  const { col } = w;
  const category = nameOf(shape.x, w.rows[cut.at - 1]);
  const old = say.value(before, col, 1);
  const now = say.value(after, col, 1);
  const strength = ratio === null || isPercent(col) ? 0.7 : Math.min(1, Math.abs(Math.log2(ratio)) / 0.8);
  const key = (i: number) => keyOf(shape.x, w.rows[i]);
  return {
    id: `shift:${col.index}`,
    title: sayShift(say, col, category, before, after),
    proof: t("The average was {before} up to {category} and {after} from then on.", { before: old, after: now, category }),
    score: 50 + 45 * cut.r2 * strength,
    ...wayOf(before, after),
    focus: { series: [col.index], keys: w.rows.slice(cut.at).map((r) => keyOf(shape.x, r)) },
    notes: [
      { id: `before:${col.index}`, kind: "mean", told: true, series: col.index, from: key(0), to: key(cut.at - 1), label: t("Average {value}", { value: old }) },
      { id: `after:${col.index}`, kind: "mean", told: true, series: col.index, from: key(cut.at), to: key(n - 1), label: t("Average {value}", { value: now }) },
    ],
  };
}

export function trendFinding(shape: DataShape, w: Walk, say: Speaker): Finding | null {
  const n = w.values.length;
  if (n < 3) return null;
  const { col } = w;
  const first = w.values[0];
  const last = w.values[n - 1];
  const line = fitLine(w.values.map((_, i) => i), w.values);
  if (!line) return null;
  const [from, to] = [nameOf(shape.x, w.rows[0]), nameOf(shape.x, w.rows[n - 1])];
  const [low, high] = extent(w.values);
  const focus = { series: [col.index], keys: [] };
  const middle = Math.abs(mean(w.values));
  if (middle > 0 && (high - low) / middle < 0.06) {
    return {
      id: `trend:${col.index}`,
      title: t("{series} barely moved between {from} and {to}", { series: seriesName(col), from, to }),
      proof: t("Every value lies between {low} and {high}.", { low: say.value(low, col), high: say.value(high, col) }),
      score: 58,
      way: "flat",
      focus,
      notes: [],
    };
  }
  if (line.r2 < 0.45 || Math.sign(line.slope) !== Math.sign(last - first)) return null;
  const ratio = first > 0 && last > 0 ? last / first : null;
  if (ratio !== null && ratio > 0.95 && ratio < 1.05) return null;
  const strength = ratio === null ? 0.7 : Math.min(1, Math.abs(Math.log2(ratio)) / 0.9);
  const change = ratio !== null && !isPercent(col) ? (ratio > 1 ? "+" : "\u2212") + say.percent(Math.abs(ratio - 1)) : say.change(last - first, col);
  return {
    id: `trend:${col.index}`,
    title: sayTrend(say, col, from, to, first, last),
    proof: t("From {first} to {last}. A straight line explains {percent} of the movement.", { first: say.value(first, col), last: say.value(last, col), percent: say.percent(line.r2) }),
    score: 40 + 40 * line.r2 * strength,
    ...wayOf(first, last),
    focus,
    notes: [pointNote(`last:${col.index}`, keyOf(shape.x, w.rows[n - 1]), col.index, change)],
  };
}

export function stepFindings(shape: DataShape, w: Walk, say: Speaker): Finding[] {
  const out: Finding[] = [];
  const n = w.values.length;
  if (n < 4) return out;
  const { col } = w;
  const steps = w.values.slice(1).map((v, i) => v - w.values[i]);
  const usual = median(steps.map(Math.abs));
  for (const up of [true, false]) {
    let at = -1;
    steps.forEach((s, i) => {
      if ((up ? s > 0 : s < 0) && (at < 0 || Math.abs(s) > Math.abs(steps[at]))) at = i;
    });
    if (at < 0 || (usual > 0 && Math.abs(steps[at]) < usual * 2)) continue;
    const row = w.rows[at + 1];
    const vars = { category: nameOf(shape.x, row), change: say.change(steps[at], col) };
    const key = keyOf(shape.x, row);
    const title = up
      ? { in: t("The biggest jump came in {category}: {change}", vars), on: t("The biggest jump came on {category}: {change}", vars), at: t("The biggest jump came at {category}: {change}", vars) }
      : { in: t("The biggest drop came in {category}: {change}", vars), on: t("The biggest drop came on {category}: {change}", vars), at: t("The biggest drop came at {category}: {change}", vars) };
    out.push({
      id: `${up ? "jump" : "drop"}:${col.index}`,
      title: title[shape.when],
      proof: t("{series} went from {before} to {after}. The usual step is {usual}.", { series: seriesName(col), before: say.value(w.values[at], col), after: say.value(w.values[at + 1], col), usual: say.value(usual, col, 1) }),
      score: 38 + 22 * Math.min(1, usual > 0 ? Math.abs(steps[at]) / usual / 8 : 1),
      focus: { series: [col.index], keys: [key] },
      notes: [pointNote(`${up ? "jump" : "drop"}:${col.index}`, key, col.index, vars.change)],
    });
  }
  const run = longestRun(w.values);
  if (run && run.to - run.from >= 4 && (run.to - run.from) / (n - 1) >= 0.5) {
    const vars = { series: seriesName(col), from: nameOf(shape.x, w.rows[run.from]), to: nameOf(shape.x, w.rows[run.to]) };
    out.push({
      id: `run:${col.index}`,
      title: run.up ? t("{series} rose without a break from {from} to {to}", vars) : t("{series} fell without a break from {from} to {to}", vars),
      proof: t("{count} steps in a row went the same way.", { count: run.to - run.from }),
      score: 34 + 32 * ((run.to - run.from) / (n - 1)),
      way: run.up ? "up" : "down",
      focus: { series: [col.index], keys: w.rows.slice(run.from, run.to + 1).map((r) => keyOf(shape.x, r)) },
      notes: [],
    });
  }
  return out;
}

export function peakFindings(shape: DataShape, w: Walk, say: Speaker): Finding[] {
  if (w.values.length < 3) return [];
  const [low, high] = extent(w.values);
  if (low === high) return [];
  const middle = median(w.values);
  const { col } = w;
  return [true, false].map((top) => {
    const value = top ? high : low;
    const row = w.rows[w.values.indexOf(value)];
    const key = keyOf(shape.x, row);
    const vars = { series: seriesName(col), category: nameOf(shape.x, row), value: say.value(value, col) };
    const title = top
      ? { in: t("{series} peaked in {category} at {value}", vars), on: t("{series} peaked on {category} at {value}", vars), at: t("{series} peaked at {category} with {value}", vars) }
      : { in: t("{series} hit a low in {category} at {value}", vars), on: t("{series} hit a low on {category} at {value}", vars), at: t("{series} hit a low at {category} with {value}", vars) };
    return {
      id: `${top ? "peak" : "low"}:${col.index}`,
      title: title[shape.when],
      proof: t("The middle value is {middle}.", { middle: say.value(middle, col, 1) }),
      score: (top ? 34 : 24) + 16 * (Math.abs(value - middle) / (high - low)),
      focus: { series: [col.index], keys: [key] },
      notes: [pointNote(`${top ? "peak" : "low"}:${col.index}`, key, col.index, vars.value)],
    };
  });
}

/** Who leads, how much of the whole, and who trails. */
export function rankFindings(shape: DataShape, w: Walk, say: Speaker, type: ChartSpec["type"]): Finding[] {
  const out: Finding[] = [];
  const n = w.values.length;
  if (n < 2) return out;
  const rank = w.values.map((_, i) => i).sort((a, b) => w.values[b] - w.values[a] || a - b);
  const at = (i: number) => ({ value: w.values[rank[i]], name: nameOf(shape.x, w.rows[rank[i]]), key: keyOf(shape.x, w.rows[rank[i]]) });
  const [top, second, bottom] = [at(0), at(1), at(n - 1)];
  const { col } = w;
  const one = (key: string): Focus => ({ series: [col.index], keys: [key] });
  if (top.value > second.value) {
    const lead = second.value > 0 ? top.value / second.value - 1 : 0;
    const ahead = { second: second.name, value: say.value(second.value, col), percent: say.percent(lead), times: say.times(lead + 1) };
    const proof =
      lead >= 1.05
        ? t("{times} times as much as {second}, which came second.", ahead)
        : lead >= 1
          ? t("Twice as much as {second}, which came second.", ahead)
          : lead >= 0.9
            ? t("Nearly twice as much as {second}, which came second.", ahead)
            : lead > 0
              ? t("{percent} more than {second}, which came second.", ahead)
              : t("{second} came second with {value}.", ahead);
    out.push({
      id: `lead:${col.index}`,
      title: t("{category} came out on top with {value}", { category: top.name, value: say.value(top.value, col) }),
      proof,
      score: 50 + 22 * Math.min(1, lead),
      focus: one(top.key),
      notes: [],
    });
  }
  const total = sum(w.values);
  if (shape.additive && n >= 3 && total > 0) {
    const share = top.value / total;
    const round = type === "pie" || type === "donut";
    out.push({
      id: `share:${col.index}`,
      title: t("{category} made up {percent} of the total", { category: top.name, percent: say.percent(share) }),
      proof: t("{value} of {total}.", { value: say.value(top.value, col), total: say.value(total, col) }),
      score: 36 + 46 * Math.min(1, share / 0.6) + (round ? 12 : 0),
      much: share,
      focus: one(top.key),
      notes: [],
    });
    let running = 0;
    for (let k = 1; k <= Math.floor(n / 2); k++) {
      running += w.values[rank[k - 1]];
      const part = running / total;
      if (k < 2 || part < 0.6) continue;
      out.push({
        id: `few:${col.index}`,
        title: t("The top {count} made up {percent} of the total", { count: k, percent: say.percent(part) }),
        proof: t("{value} of {total}.", { value: say.value(running, col), total: say.value(total, col) }),
        // Three of seven with 60% is nothing special. Two of twenty is.
        score: 28 + 90 * (part - k / n),
        focus: { series: [col.index], keys: rank.slice(0, k).map((i) => keyOf(shape.x, w.rows[i])) },
        notes: [],
      });
      break;
    }
    if (n >= 4) {
      const third = at(2);
      if (third.value > 0 && top.value > second.value + third.value) {
        out.push({
          id: `together:${col.index}`,
          title: t("{first} beat {second} and {third} together", { first: top.name, second: second.name, third: third.name }),
          proof: t("{first} against {sum}.", { first: say.value(top.value, col), sum: say.value(second.value + third.value, col) }),
          score: 66,
          focus: one(top.key),
          notes: [],
        });
      }
    }
  }
  if (n >= 3 && bottom.value < at(n - 2).value) {
    out.push({
      id: `last:${col.index}`,
      title: t("{category} came last with {value}", { category: bottom.name, value: say.value(bottom.value, col) }),
      proof: t("The middle value is {middle}.", { middle: say.value(median(w.values), col, 1) }),
      score: 26,
      focus: one(bottom.key),
      notes: [],
    });
  }
  return out;
}

export function outlierFinding(shape: DataShape, w: Walk, say: Speaker): Finding | null {
  const found = findOutliers(w.values)[0];
  if (!found) return null;
  const { col } = w;
  const row = w.rows[found.index];
  const key = keyOf(shape.x, row);
  const value = say.value(w.values[found.index], col);
  return {
    id: `outlier:${col.index}`,
    title: t("{category} stood out at {value}", { category: nameOf(shape.x, row), value }),
    proof: t("The middle value is {middle}. This one lies {score} times the usual distance away from it.", { middle: say.value(median(w.values), col, 1), score: say.times(Math.abs(found.score)) }),
    score: 46 + Math.min(24, Math.abs(found.score) * 1.6),
    way: found.score > 0 ? "up" : "down",
    focus: { series: [col.index], keys: [key] },
    notes: [pointNote(`outlier:${col.index}`, key, col.index, value)],
  };
}

/** What a waterfall is about: the largest gain, the largest loss, and where it ended. */
export function waterfallFindings(shape: DataShape, w: Walk, say: Speaker): Finding[] {
  const steps = runningSteps(w.rows.map((r) => nameOf(shape.x, r)), w.values, false, "").filter((s, i) => !s.total && i > 0);
  const { col } = w;
  return [true, false].flatMap((up) => {
    const best = steps.filter((s) => (up ? s.to > s.from : s.to < s.from)).sort((a, b) => Math.abs(b.to - b.from) - Math.abs(a.to - a.from))[0];
    if (!best) return [];
    const change = best.to - best.from;
    return [
      {
        id: `${up ? "added" : "took"}:${col.index}`,
        title: up ? t("{category} added the most: {change}", { category: best.name, change: say.change(change, col) }) : t("{category} took away the most: {change}", { category: best.name, change: say.change(change, col) }),
        proof: t("It took the running total from {before} to {after}.", { before: say.value(best.from, col), after: say.value(best.to, col) }),
        score: 60 + (up ? 0 : 4),
        focus: { series: [col.index], keys: [keyOf(shape.x, w.rows[best.i])] },
        notes: [],
      },
    ];
  });
}

/** Where the middle of a distribution lies, and which way it leans. */
export function spreadFindings(ds: Dataset, shape: DataShape, say: Speaker): Finding[] {
  const col = shape.series[0];
  if (!col) return [];
  const values = ascending(col.num.filter((v): v is number => v !== null));
  if (values.length < 8) return [];
  const [q1, q2, q3] = [0.25, 0.5, 0.75].map((share) => quantile(values, share));
  // Notes are typed values, so they are written the way the table writes its numbers.
  const typed = (v: number) => String(Number(v.toPrecision(12))).replace(".", ds.decimal === "comma" ? "," : ".");
  const focus = { series: [col.index], keys: [] };
  const out: Finding[] = [
    {
      id: `half:${col.index}`,
      title: t("Half of the results fell between {low} and {high}", { low: say.value(q1, col), high: say.value(q3, col) }),
      proof: t("The middle value is {middle}, from {count} results.", { middle: say.value(q2, col), count: values.length }),
      score: 72,
      focus,
      notes: [{ id: `half:${col.index}`, kind: "range", axis: "x", told: true, from: typed(q1), to: typed(q3), label: t("Middle half") }],
    },
  ];
  const average = mean(values);
  const spread = Math.sqrt(mean(values.map((v) => (v - average) ** 2)));
  if (spread > 0 && Math.abs(average - q2) / spread > 0.2) {
    const vars = { mean: say.value(average, col, 1), middle: say.value(q2, col, 1) };
    out.push({
      id: `skew:${col.index}`,
      title: average > q2 ? t("A few high values pulled the average up to {mean}", vars) : t("A few low values pulled the average down to {mean}", vars),
      proof: t("The middle value is {middle}.", vars),
      score: 66,
      way: average > q2 ? "up" : "down",
      focus,
      notes: [{ id: `mean:${col.index}`, kind: "line", axis: "x", told: true, value: typed(average), label: t("Average {value}", { value: vars.mean }) }],
    });
  }
  return out;
}
