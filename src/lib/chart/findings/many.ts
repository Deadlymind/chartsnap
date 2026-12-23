import { t } from "@/i18n";
import { sameThingTwice } from "../calendar";
import { fitText } from "../format";
import { keyOf } from "../rows";
import { comparable, type DataShape } from "../shape";
import { extent, findCrossings, fitLine, mean, sum } from "../stats";
import type { ChartSpec, Column, Dataset, Focus } from "../types";
import { isPercent, nameOf, pointNote, sayTrend, seriesName, type Finding, type Speaker } from "./speak";

/** What happens between several series: who overtakes whom, who leads, who gained. */
export function raceFindings(shape: DataShape, say: Speaker): Finding[] {
  const out: Finding[] = [];
  const cols = shape.series.slice(0, 8).filter((col) => comparable(col, shape.series[0]));
  if (cols.length < 2) return out;
  // Nobody leads a race that others ran in another unit, or far ahead of everyone here.
  const everyone = cols.length === shape.series.length;
  const rows = shape.order.filter((r) => cols.every((col) => col.num[r] !== null));
  if (rows.length < 3) return out;
  const values = cols.map((col) => rows.map((r) => col.num[r] as number));
  const end = rows.length - 1;
  const standing = (i: number) => cols.map((_, s) => s).sort((a, b) => values[b][i] - values[a][i]);
  const start = standing(0);
  const finish = standing(end);
  const winner = finish[0];
  const others = values.filter((_, s) => s !== winner);
  const joined = (i: number) => i > 0 && (shape.steps[rows[i]] ?? NaN) - (shape.steps[rows[i - 1]] ?? NaN) === 1;

  if (shape.ordered && !shape.repeats) {
    if (everyone && cols.length >= 3 && others.every((list) => list[0] > values[winner][0] && list[end] < values[winner][end])) {
      out.push({
        id: "lastfirst",
        title: t("{series} went from last to first", { series: seriesName(cols[winner]) }),
        proof: t("{from}: {first}. {to}: {last}.", { first: say.value(values[winner][0], cols[winner]), last: say.value(values[winner][end], cols[winner]), from: nameOf(shape.x, rows[0]), to: nameOf(shape.x, rows[end]) }),
        score: 90,
        focus: { series: [cols[winner].index], keys: [] },
        notes: [],
      });
    }
    // The most telling crossing: the final leader passing whoever led before.
    let best: { a: number; b: number; at: number; score: number } | null = null;
    for (let a = 0; a < cols.length; a++) {
      for (let b = 0; b < cols.length; b++) {
        if (a === b) continue;
        const crossings = findCrossings(values[a], values[b]);
        const final = crossings[crossings.length - 1];
        // With a gap before it, nobody knows when it happened.
        if (!final?.up || crossings.length > 2 || !joined(final.at)) continue;
        const score = 60 + (a === winner ? 12 : 0) + (b === start[0] ? 10 : 0) - (crossings.length - 1) * 8;
        if (!best || score > best.score) best = { a, b, at: final.at, score };
      }
    }
    if (best) {
      const { a, b, at } = best;
      const category = nameOf(shape.x, rows[at]);
      const vars = { a: seriesName(cols[a]), b: seriesName(cols[b]), category };
      out.push({
        id: "cross",
        title: { in: t("{a} overtook {b} in {category}", vars), on: t("{a} overtook {b} on {category}", vars), at: t("{a} overtook {b} at {category}", vars) }[shape.when],
        proof: t("{a} stood at {valueA}, {b} at {valueB}.", { ...vars, valueA: say.value(values[a][at], cols[a]), valueB: say.value(values[b][at], cols[b]) }),
        score: best.score,
        way: keyOf(shape.x, rows[at]),
        focus: { series: [cols[a].index, cols[b].index], keys: [] },
        notes: [pointNote("cross", keyOf(shape.x, rows[at]), cols[a].index, category)],
      });
    }
    const [a, b] = finish;
    const before = Math.abs(values[a][0] - values[b][0]);
    const after = Math.abs(values[a][end] - values[b][end]);
    const [, high] = extent(values.flat());
    if (Math.max(before, after) > high * 0.08 && (after > before * 1.6 || after < before * 0.62)) {
      const vars = { a: seriesName(cols[a]), b: seriesName(cols[b]), value: say.distance(after, cols[a]) };
      out.push({
        id: "gap",
        title: after > before ? t("The gap between {a} and {b} grew to {value}", vars) : t("The gap between {a} and {b} shrank to {value}", vars),
        proof: t("At the start, {category}, it was {before}.", { before: say.distance(before, cols[a]), category: nameOf(shape.x, rows[0]) }),
        score: 52,
        way: after > before ? "up" : "down",
        focus: { series: [cols[a].index, cols[b].index], keys: [] },
        notes: [],
      });
    }
  }
  const leads = cols.map((_, s) => rows.filter((_, i) => cols.every((__, o) => o === s || values[s][i] > values[o][i])).length);
  const leader = leads.indexOf(Math.max(...leads));
  if (everyone && leads[leader] > rows.length / 2) {
    const series = seriesName(cols[leader]);
    const all = leads[leader] === rows.length && shape.order.every((r) => cols.every((col) => col.num[r] !== null));
    out.push({
      id: "ahead",
      title: all && shape.ordered && !shape.repeats ? t("{series} led from start to finish", { series }) : t("{series} led in {count} of {total}", { series, count: leads[leader], total: rows.length }),
      proof: cols.length === 2 ? t("Compared with {other} row by row.", { other: seriesName(cols[1 - leader]) }) : t("Compared row by row."),
      score: all ? 48 : 40,
      way: all ? "all" : undefined,
      focus: { series: [cols[leader].index], keys: [] },
      notes: [],
    });
  }
  return out;
}

interface Move {
  name: string;
  before: number;
  after: number;
  /** The columns of the two numbers, for their decimals. */
  cols: [from: Column, to: Column];
  /** The row, or for a column measured over time the column. */
  row: number | null;
}

/** Everything that was measured at two times: rows in two columns, or in a slope chart also columns in the first and the last row. */
function movesOf(shape: DataShape, type: ChartSpec["type"]): { from: string; to: string; moves: Move[] } | null {
  const { series } = shape;
  const [first, last] = [series[0], series[series.length - 1]];
  if (type === "slope" && (shape.ordered || series.length < 2)) {
    const rows = shape.order.filter((r) => shape.along[r] !== null);
    if (rows.length < 2) return null;
    const [start, end] = [rows[0], rows[rows.length - 1]];
    const moves = series.flatMap((col): Move[] => {
      const [before, after] = [col.num[start], col.num[end]];
      return before === null || after === null ? [] : [{ name: seriesName(col), before, after, cols: [col, col], row: null }];
    });
    return shape.oneUnit ? { from: nameOf(shape.x, start), to: nameOf(shape.x, end), moves } : null;
  }
  if (series.length < 2 || !comparable(first, last)) return null;
  if (type !== "slope" && (shape.ordered || !sameThingTwice(first.name, last.name))) return null;
  const moves = shape.order.flatMap((row): Move[] => {
    const [before, after] = [first.num[row], last.num[row]];
    return before === null || after === null ? [] : [{ name: nameOf(shape.x, row), before, after, cols: [first, last], row }];
  });
  return { from: first.name, to: last.name, moves };
}

/** Things measured twice, such as regions in 2024 and 2025: who gained, who lost. */
export function pairFindings(shape: DataShape, say: Speaker, type: ChartSpec["type"]): Finding[] {
  const out: Finding[] = [];
  const pair = movesOf(shape, type);
  if (!pair) return out;
  const { from, to, moves } = pair;
  const total = moves.length;
  if (total < (type === "slope" ? 1 : 3)) return out;
  const focus = (list: Move[]): Focus => ({ series: list.flatMap((m) => (m.row === null ? [m.cols[1].index] : [])), keys: list.flatMap((m) => (m.row === null ? [] : [keyOf(shape.x, m.row)])) });
  const proof = (m: Move) => t("From {before} to {after}.", { before: say.value(m.before, m.cols[0]), after: say.value(m.after, m.cols[1]) });
  const ups = moves.filter((m) => m.after > m.before);
  const downs = moves.filter((m) => m.after < m.before);
  if (total === 1) {
    const [only] = moves;
    if (only.after === only.before || only.name.trim() === "") return out;
    return [{ id: "change", title: sayTrend(say, only.name, only.cols[1], from, to, only.before, only.after), proof: proof(only), score: 80, way: only.after > only.before ? "up" : "down", focus: focus([only]), notes: [] }];
  }
  // Two rows with one name are two lines, and no headline could say which of them it means.
  const clear = (m: Move | undefined): m is Move => !!m && m.name.trim() !== "" && moves.filter((other) => other.name === m.name).length === 1;
  const lone = downs.length === 1 && ups.length === total - 1 ? downs[0] : ups.length === 1 && downs.length === total - 1 ? ups[0] : undefined;
  if (total > 2 && clear(lone)) {
    const category = lone.name;
    out.push({
      id: "lone",
      title: lone.after < lone.before ? t("Only {category} went down", { category }) : t("Only {category} went up", { category }),
      proof: proof(lone),
      score: 78,
      way: lone.after < lone.before ? "down" : "up",
      focus: focus([lone]),
      notes: [],
    });
  }
  const names = { from, to };
  const compared = type === "slope" && shape.ordered ? t("Compared column by column.") : t("Compared row by row.");
  if (total > 2 && (ups.length === total || downs.length === total)) {
    out.push({
      id: "every",
      title: ups.length === total ? t("All {total} went up from {from} to {to}", { total, ...names }) : t("All {total} went down from {from} to {to}", { total, ...names }),
      proof: compared,
      score: 64,
      way: ups.length === total ? "up" : "down",
      focus: { series: moves[0].row === null ? [] : [moves[0].cols[1].index], keys: [] },
      notes: [],
    });
  } else if (total > 2 && ups.length + downs.length > 0) {
    const up = ups.length >= downs.length;
    const list = up ? ups : downs;
    out.push({
      id: "most",
      title: up ? t("{count} of {total} went up from {from} to {to}", { count: list.length, total, ...names }) : t("{count} of {total} went down from {from} to {to}", { count: list.length, total, ...names }),
      proof: compared,
      score: 56,
      way: `${up ? "up" : "down"} ${list.length}`,
      focus: focus(list),
      notes: [],
    });
  }
  // From nothing to something is no percentage, and between percentages the points count.
  const percent = moves.every((m) => m.before > 0 && m.after > 0 && !isPercent(m.cols[1]));
  const change = (m: Move) => (percent ? m.after / m.before - 1 : m.after - m.before);
  for (const grew of [true, false]) {
    const [best, next] = [...(grew ? ups : downs)].sort((a, b) => Math.abs(change(b)) - Math.abs(change(a)));
    if (!clear(best) || (next && change(best) === change(next))) continue;
    const vars = { category: best.name, percent: percent ? (grew ? "+" : "\u2212") + say.percent(Math.abs(change(best))) : say.change(change(best), best.cols[1]) };
    out.push({
      id: grew ? "gain" : "loss",
      title: grew ? t("{category} grew the most: {percent}", vars) : t("{category} fell the most: {percent}", vars),
      proof: proof(best),
      score: grew === (ups.length >= downs.length) ? 58 : 52,
      focus: focus([best]),
      notes: [],
    });
  }
  return out;
}

/** The whole table at once: its highest cell, its largest row, and how the shares lean. */
export function tableFindings(shape: DataShape, say: Speaker, spec: ChartSpec): Finding[] {
  const out: Finding[] = [];
  // A small column counts as much as a large one, so either all of them are looked at or none.
  const cols = shape.series;
  const heat = spec.type === "heatmap";
  if (cols.length < 2 || !shape.oneUnit) return out;
  let best: { row: number; col: Column; value: number } | null = null;
  let ties = 0;
  let count = 0;
  for (const col of cols) {
    for (const row of shape.order) {
      const value = col.num[row];
      if (value === null) continue;
      count++;
      if (best && value === best.value) ties++;
      if (best && value <= best.value) continue;
      best = { row, col, value };
      ties = 0;
    }
  }
  if (best && ties === 0 && (heat || cols.length >= 3) && nameOf(shape.x, best.row).trim() !== "") {
    out.push({
      id: "summit",
      title: t("The high point: {row}, {column} with {value}", { row: nameOf(shape.x, best.row), column: best.col.name, value: say.value(best.value, best.col) }),
      proof: t("The highest of {count} values.", { count }),
      score: heat ? 84 : 36,
      focus: { series: [best.col.index], keys: [keyOf(shape.x, best.row)] },
      notes: [],
    });
  }
  if (!shape.additive || shape.rows < 3) return out;
  // The total of a row with a gap is not known, and neither are its shares.
  const totals = shape.order.filter((row) => cols.every((col) => col.num[row] !== null) && nameOf(shape.x, row).trim() !== "").map((row) => ({ row, total: sum(cols.map((col) => col.num[row] as number)) }));
  if ((heat || spec.stack === "stacked") && totals.length >= 3) {
    const [top, next] = [...totals].sort((a, b) => b.total - a.total);
    if (top.total > next.total) {
      out.push({
        id: "row",
        title: t("{category} had the highest total: {value}", { category: nameOf(shape.x, top.row), value: say.value(top.total, cols[0]) }),
        proof: t("Added up over {count} columns.", { count: cols.length }),
        score: heat ? 66 : 62,
        focus: { series: [], keys: [keyOf(shape.x, top.row)] },
        notes: [],
      });
    }
  }
  if (spec.stack === "percent" && !heat) {
    const col = cols[0];
    const shares = totals.filter((r) => r.total > 0).map((r) => ({ row: r.row, share: (col.num[r.row] as number) / r.total })).sort((a, b) => a.share - b.share);
    const n = shares.length;
    if (n >= 3) {
      const [low, high] = [shares[0], shares[n - 1]];
      const proof = t("The shares of {series} run from {low} to {high}.", { series: col.name, low: say.percent(low.share), high: say.percent(high.share) });
      const make = (id: string, at: typeof low, title: string, score: number): Finding => ({ id, title, proof, score, focus: { series: [], keys: [keyOf(shape.x, at.row)] }, notes: [] });
      if (low.share < shares[1].share) out.push(make("least", low, t("Lowest share of {series}: {category}, {percent}", { series: col.name, category: nameOf(shape.x, low.row), percent: say.percent(low.share) }), 82));
      if (high.share > shares[n - 2].share) out.push(make("largest", high, t("Highest share of {series}: {category}, {percent}", { series: col.name, category: nameOf(shape.x, high.row), percent: say.percent(high.share) }), 74));
    }
  }
  return out;
}

/** Two measures against each other: do they move together, and who does not follow? */
export function linkFindings(ds: Dataset, spec: ChartSpec, shape: DataShape, say: Speaker): Finding[] {
  const { x } = shape;
  if (!x || x.type !== "number") return [];
  const out: Finding[] = [];
  const label = spec.label !== null ? (ds.columns[spec.label] ?? null) : null;
  // A bubble without a size is not on the chart.
  const size = spec.type === "bubble" && spec.size !== null ? ds.columns[spec.size] : null;
  for (const col of shape.series.slice(0, 3)) {
    const rows = shape.order.filter((r) => x.num[r] !== null && col.num[r] !== null && (!size || (size.num[r] ?? 0) > 0));
    if (rows.length < 5) continue;
    const xs = rows.map((r) => x.num[r] as number);
    const ys = rows.map((r) => col.num[r] as number);
    const line = fitLine(xs, ys);
    if (!line) continue;
    const strength = Math.abs(line.r);
    const vars = { x: seriesName(x), y: seriesName(col) };
    const focus = { series: [col.index], keys: [] };
    const proof = t("Correlation {r} over {count} points, where 1 is a perfect line and 0 is no link.", { r: fitText(line.r, { ...spec.number, prefix: "", suffix: "" }), count: rows.length });
    if (strength >= 0.5) out.push({ id: `link:${col.index}`, title: line.r > 0 ? t("{y} rose with {x}", vars) : t("{y} fell as {x} rose", vars), proof, score: 44 + 44 * strength, way: line.r > 0 ? "up" : "down", focus, notes: [] });
    else if (strength < 0.3) out.push({ id: `link:${col.index}`, title: t("No clear link between {x} and {y}", vars), proof, score: 60, way: "none", focus, notes: [] });
    const rest = ys.map((y, i) => y - (line.intercept + line.slope * xs[i]));
    const spread = Math.sqrt(mean(rest.map((v) => v * v)));
    if (!label || spread === 0) continue;
    const far = rest.map((_, i) => i).sort((a, b) => Math.abs(rest[b]) - Math.abs(rest[a]))[0];
    if (Math.abs(rest[far]) <= spread * 1.9) continue;
    const key = keyOf(label, rows[far]);
    const name = nameOf(label, rows[far]);
    if (name.trim() === "") continue;
    out.push({
      id: `off:${col.index}`,
      title: rest[far] > 0 ? t("{name} beat the trend by {value}", { name, value: say.distance(rest[far], col) }) : t("{name} fell short of the trend by {value}", { name, value: say.distance(rest[far], col) }),
      proof: t("The trend line expects {expected}. The real value is {value}.", { expected: say.value(ys[far] - rest[far], col, 1), value: say.value(ys[far], col) }),
      score: 70,
      way: rest[far] > 0 ? "up" : "down",
      focus: { series: [col.index], keys: [key] },
      notes: [],
    });
  }
  return out;
}
