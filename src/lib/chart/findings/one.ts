import { t } from "@/i18n";
import type { DataShape } from "../shape";
import { ascending, extent, findOutliers, findShift, fitLine, longestRun, mean, median, quantile, sum } from "../stats";
import { keyOf } from "../rows";
import { runningSteps } from "../steps";
import type { ChartSpec, Dataset, Focus } from "../types";
import { isPercent, nameOf, often, pointNote, sayShift, sayTrend, seriesName, wayOf, type Finding, type Speaker, type Walk } from "./speak";

/** What one series says about itself. Categories in a row first, then names without an order. */

export function shiftFinding(shape: DataShape, w: Walk, say: Speaker): Finding | null {
  const n = w.values.length;
  if (n < 6) return null;
  const cut = findShift(w.values, n >= 8 ? 3 : 2);
  const line = fitLine(w.along, w.values);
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
  const line = fitLine(w.along, w.values);
  if (!line) return null;
  const [from, to] = [nameOf(shape.x, w.rows[0]), nameOf(shape.x, w.rows[n - 1])];
  const [low, high] = extent(w.values);
  const focus = { series: [col.index], keys: [] };
  const middle = Math.abs(mean(w.values));
  if (low === high) {
    return {
      id: `trend:${col.index}`,
      title: t("{series} stayed at {value} from {from} to {to}", { series: seriesName(col), value: say.value(low, col), from, to }),
      proof: t("Every value is the same."),
      score: 58,
      way: "flat",
      focus,
      notes: [],
    };
  }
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
    title: sayTrend(say, seriesName(col), col, from, to, first, last),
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
  // Over a gap there is no telling when it happened, so only neighbours count.
  const steps = w.values.slice(1).map((v, i) => (w.joined[i + 1] ? v - w.values[i] : 0));
  const sizes = steps.flatMap((s, i) => (w.joined[i + 1] ? [Math.abs(s)] : []));
  const usual = median(sizes);
  for (const up of [true, false]) {
    let at = -1;
    steps.forEach((s, i) => {
      if ((up ? s > 0 : s < 0) && (at < 0 || Math.abs(s) > Math.abs(steps[at]))) at = i;
    });
    if (sizes.length < 3 || at < 0 || (usual > 0 && Math.abs(steps[at]) < usual * 2)) continue;
    // 0.3 - 0.2 and 0.2 - 0.1 are the same step, whatever a computer makes of them.
    if (steps.filter((s) => Math.abs(s - steps[at]) <= Math.abs(steps[at]) * 1e-9).length > 1) continue;
    const row = w.rows[at + 1];
    const vars = { category: nameOf(shape.x, row), change: say.change(steps[at], col) };
    const key = keyOf(shape.x, row);
    const title = up
      ? { in: t("The biggest jump came in {category}: {change}", vars), on: t("The biggest jump came on {category}: {change}", vars), at: t("The biggest jump came at {category}: {change}", vars) }
      : { in: t("The biggest drop came in {category}: {change}", vars), on: t("The biggest drop came on {category}: {change}", vars), at: t("The biggest drop came at {category}: {change}", vars) };
    out.push({
      id: `${up ? "jump" : "drop"}:${col.index}`,
      title: title[shape.when],
      proof: t("{series} went from {before} to {after}. The usual step is {usual}.", { series: seriesName(col), before: say.value(w.values[at], col), after: say.value(w.values[at + 1], col), usual: say.distance(usual, col) }),
      score: 38 + 22 * Math.min(1, usual > 0 ? Math.abs(steps[at]) / usual / 8 : 1),
      focus: { series: [col.index], keys: [key] },
      notes: [pointNote(`${up ? "jump" : "drop"}:${col.index}`, key, col.index, vars.change)],
    });
  }
  const run = longestRun(w.values, w.joined);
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
  return [true, false].filter((top) => often(w.values, top ? high : low) === 1).map((top) => {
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

interface Place {
  name: string;
  keys: string[];
  value: number;
}

/** The values from the largest to the smallest. Leeds in two rows is still one Leeds, and its numbers count together. */
function placesFor(shape: DataShape, w: Walk): Place[] {
  const all = w.rows.map((r, i): Place => ({ name: nameOf(shape.x, r), keys: [keyOf(shape.x, r)], value: w.values[i] }));
  if (!shape.x?.doubles) return all.sort((a, b) => b.value - a.value);
  const byName = new Map<string, Place>();
  for (const place of all) {
    const same = place.name.trim() ? byName.get(place.name) : undefined;
    if (same) byName.set(place.name, { ...same, keys: [...same.keys, ...place.keys], value: same.value + place.value });
    else byName.set(place.name.trim() ? place.name : place.keys[0], place);
  }
  return [...byName.values()].sort((a, b) => b.value - a.value);
}

/** Who leads, how much of the whole, and who trails. */
export function rankFindings(shape: DataShape, w: Walk, say: Speaker, type: ChartSpec["type"]): Finding[] {
  const out: Finding[] = [];
  const twice = shape.x?.doubles ?? false;
  // A name with two scores has no place in a ranking, and there is nothing to add up.
  if (w.values.length < 2 || (twice && !shape.additive)) return out;
  const places = placesFor(shape, w);
  const n = places.length;
  if (n < 2) return out;
  const [top, second] = places;
  const bottom = places[n - 1];
  const { col } = w;
  const named = (...list: Place[]) => list.every((place) => place.name.trim() !== "");
  const on = (...list: Place[]): Focus => ({ series: [col.index], keys: list.flatMap((place) => place.keys) });
  if (top.value > second.value && !twice && named(top, second)) {
    // One share against another is a matter of points: 30% is not half as much again as 20%.
    const lead = second.value > 0 && !isPercent(col) ? top.value / second.value - 1 : 0;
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
      focus: on(top),
      notes: [],
    });
  }
  const total = sum(w.values);
  if (shape.additive && w.values.length >= 3 && total > 0) {
    const share = top.value / total;
    const round = type === "pie" || type === "donut";
    if (top.value > second.value && named(top)) {
      out.push({
        id: `share:${col.index}`,
        title: t("{category} made up {percent} of the total", { category: top.name, percent: say.percent(share) }),
        proof: t("{value} of {total}.", { value: say.value(top.value, col), total: say.value(total, col) }),
        score: 36 + 46 * Math.min(1, share / 0.6) + (round ? 12 : 0),
        much: share,
        focus: on(top),
        notes: [],
      });
    }
    let running = 0;
    for (let k = 1; k <= Math.floor(n / 2); k++) {
      running += places[k - 1].value;
      const part = running / total;
      // Where the next one is just as large, "the top 2" would be a matter of luck.
      if (k < 2 || part < 0.6 || places[k - 1].value === places[k].value) continue;
      out.push({
        id: `few:${col.index}`,
        title: t("The top {count} made up {percent} of the total", { count: k, percent: say.percent(part) }),
        proof: t("{value} of {total}.", { value: say.value(running, col), total: say.value(total, col) }),
        // Three of seven with 60% is nothing special. Two of twenty is.
        score: 28 + 90 * (part - k / n),
        focus: on(...places.slice(0, k)),
        notes: [],
      });
      break;
    }
    if (n >= 4 && !twice) {
      const third = places[2];
      if (third.value > 0 && top.value > second.value + third.value && named(top, second, third)) {
        out.push({
          id: `together:${col.index}`,
          title: t("{first} beat {second} and {third} together", { first: top.name, second: second.name, third: third.name }),
          proof: t("{first} against {sum}.", { first: say.value(top.value, col), sum: say.value(second.value + third.value, col) }),
          score: 66,
          focus: on(top),
          notes: [],
        });
      }
    }
  }
  if (n >= 3 && !twice && named(bottom) && bottom.value < places[n - 2].value) {
    out.push({
      id: `last:${col.index}`,
      title: t("{category} came last with {value}", { category: bottom.name, value: say.value(bottom.value, col) }),
      proof: t("The middle value is {middle}.", { middle: say.value(median(w.values), col, 1) }),
      score: 26,
      focus: on(bottom),
      notes: [],
    });
  }
  return out;
}

export function outlierFinding(shape: DataShape, w: Walk, say: Speaker): Finding | null {
  const found = findOutliers(w.values)[0];
  if (!found || often(w.values, w.values[found.index]) > 1) return null;
  const { col } = w;
  const row = w.rows[found.index];
  if (nameOf(shape.x, row).trim() === "") return null;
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

/** What a waterfall is about: the largest gain and the largest loss. It runs down the table, whatever stands beside the numbers. */
export function waterfallFindings(shape: DataShape, spec: ChartSpec, say: Speaker): Finding[] {
  const [col] = shape.series;
  const steps = runningSteps(shape.x?.raw ?? [], col.num, false, "", spec.sums, col.decimals).filter((s, i) => !s.total && i > 0);
  return [true, false].flatMap((up) => {
    const [best, next] = steps.filter((s) => (up ? s.to > s.from : s.to < s.from)).sort((a, b) => Math.abs(b.to - b.from) - Math.abs(a.to - a.from));
    const category = best ? nameOf(shape.x, best.i) : "";
    if (!best || category.trim() === "" || (next && col.num[next.i] === col.num[best.i])) return [];
    const change = col.num[best.i] ?? 0;
    return [
      {
        id: `${up ? "added" : "took"}:${col.index}`,
        title: up ? t("{category} added the most: {change}", { category, change: say.change(change, col) }) : t("{category} took away the most: {change}", { category, change: say.change(change, col) }),
        proof: t("It took the running total from {before} to {after}.", { before: say.value(best.from, col), after: say.value(best.to, col) }),
        score: 60 + (up ? 0 : 4),
        focus: { series: [col.index], keys: [keyOf(shape.x, best.i)] },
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
  // From one result to another, so that the sentence can be counted: between 47 and 62, and not between 47.25 and 61.5.
  const low = values.find((v) => v >= q1) ?? q1;
  const high = values.findLast((v) => v <= q3) ?? q3;
  const part = values.filter((v) => v >= low && v <= high).length / values.length;
  const half = part >= 0.45 && part <= 0.58;
  // Notes are typed values, so they are written the way the table writes its numbers.
  const typed = (v: number) => String(Number(v.toPrecision(12))).replace(".", ds.decimal === "comma" ? "," : ".");
  const focus = { series: [col.index], keys: [] };
  const vars = { low: say.value(low, col), high: say.value(high, col), percent: say.percent(part) };
  const id = `half:${col.index}`;
  const out: Finding[] = [
    {
      id,
      title:
        low === high
          ? t("{percent} of the results were exactly {value}", { percent: vars.percent, value: vars.low })
          : half
            ? t("Half of the results fell between {low} and {high}", vars)
            : t("{percent} of the results fell between {low} and {high}", vars),
      proof: t("The middle value is {middle}, from {count} results.", { middle: say.value(q2, col, 1), count: values.length }),
      score: 72,
      focus,
      notes: low === high ? [{ id, kind: "line", axis: "x", told: true, value: typed(low), label: vars.percent }] : [{ id, kind: "range", axis: "x", told: true, from: typed(low), to: typed(high), label: half ? t("Middle half") : vars.percent }],
    },
  ];
  const average = mean(values);
  const spread = Math.sqrt(mean(values.map((v) => (v - average) ** 2)));
  if (spread > 0 && Math.abs(average - q2) / spread > 0.2) {
    const both = { mean: say.value(average, col, 1), middle: say.value(q2, col, 1) };
    out.push({
      id: `skew:${col.index}`,
      title: average > q2 ? t("A few high values pulled the average up to {mean}", both) : t("A few low values pulled the average down to {mean}", both),
      proof: t("The middle value is {middle}.", both),
      score: 66,
      way: average > q2 ? "up" : "down",
      focus,
      notes: [{ id: `mean:${col.index}`, kind: "line", axis: "x", told: true, value: typed(average), label: t("Average {value}", { value: both.mean }) }],
    });
  }
  return out;
}
