import { t } from "@/i18n";
import { sameThingTwice } from "../calendar";
import { formatValue } from "../format";
import { comparable, type DataShape } from "../shape";
import { extent, findCrossings, fitLine, mean, sum } from "../stats";
import type { ChartSpec, Column, Dataset } from "../types";
import { keyOf, nameOf, pointNote, seriesName, type Finding, type Speaker } from "./speak";

/** What happens between several series: who overtakes whom, who leads, who gained. */
export function raceFindings(shape: DataShape, say: Speaker): Finding[] {
  const out: Finding[] = [];
  const cols = shape.series.slice(0, 8).filter((col) => comparable(col, shape.series[0]));
  if (cols.length < 2) return out;
  const rows = shape.order.filter((r) => cols.every((col) => col.num[r] !== null));
  if (rows.length < 3) return out;
  const values = cols.map((col) => rows.map((r) => col.num[r] as number));
  const end = rows.length - 1;
  const standing = (i: number) => cols.map((_, s) => s).sort((a, b) => values[b][i] - values[a][i]);
  const start = standing(0);
  const finish = standing(end);
  const winner = finish[0];

  if (shape.ordered) {
    if (cols.length >= 3 && start[cols.length - 1] === winner) {
      out.push({
        id: "lastfirst",
        title: t("{series} went from last to first", { series: seriesName(cols[winner]) }),
        proof: t("From {first} in {from} to {last} in {to}.", { first: say.value(values[winner][0], cols[winner]), last: say.value(values[winner][end], cols[winner]), from: nameOf(shape.x, rows[0]), to: nameOf(shape.x, rows[end]) }),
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
        if (!final?.up || crossings.length > 2) continue;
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
      const vars = { a: seriesName(cols[a]), b: seriesName(cols[b]), value: say.value(after, cols[a]) };
      out.push({
        id: "gap",
        title: after > before ? t("The gap between {a} and {b} grew to {value}", vars) : t("The gap between {a} and {b} shrank to {value}", vars),
        proof: t("At the start, {category}, it was {before}.", { before: say.value(before, cols[a]), category: nameOf(shape.x, rows[0]) }),
        score: 52,
        way: after > before ? "up" : "down",
        focus: { series: [cols[a].index, cols[b].index], keys: [] },
        notes: [],
      });
    }
  }
  const leads = cols.map((_, s) => rows.filter((_, i) => cols.every((__, o) => o === s || values[s][i] > values[o][i])).length);
  const leader = leads.indexOf(Math.max(...leads));
  if (leads[leader] > rows.length / 2) {
    const series = seriesName(cols[leader]);
    const all = leads[leader] === rows.length;
    out.push({
      id: "ahead",
      title: all && shape.ordered ? t("{series} led from start to finish", { series }) : t("{series} led in {count} of {total}", { series, count: leads[leader], total: rows.length }),
      proof: cols.length === 2 ? t("Compared with {other} row by row.", { other: seriesName(cols[1 - leader]) }) : t("Compared row by row."),
      score: all ? 48 : 40,
      way: all ? "all" : undefined,
      focus: { series: [cols[leader].index], keys: [] },
      notes: [],
    });
  }
  return out;
}

/** Rows measured twice, such as regions in 2024 and 2025: who gained, who lost. */
export function pairFindings(shape: DataShape, say: Speaker, type: ChartSpec["type"]): Finding[] {
  const out: Finding[] = [];
  const from = shape.series[0];
  const to = shape.series[shape.series.length - 1];
  if (shape.ordered || shape.series.length < 2 || !comparable(from, to)) return out;
  if (type !== "slope" && !sameThingTwice(from.name, to.name)) return out;
  const moves = shape.order
    .filter((r) => from.num[r] !== null && to.num[r] !== null)
    .map((row) => ({ row, before: from.num[row] as number, after: to.num[row] as number }));
  if (moves.length < 3) return out;
  const ups = moves.filter((m) => m.after > m.before);
  const downs = moves.filter((m) => m.after < m.before);
  const total = moves.length;
  const keys = (list: typeof moves) => list.map((m) => keyOf(shape.x, m.row));
  const proof = (m: (typeof moves)[number]) => t("From {before} to {after}.", { before: say.value(m.before, from), after: say.value(m.after, to) });
  const lone = downs.length === 1 && ups.length === total - 1 ? downs[0] : ups.length === 1 && downs.length === total - 1 ? ups[0] : null;
  if (lone) {
    const category = nameOf(shape.x, lone.row);
    out.push({
      id: "lone",
      title: lone.after < lone.before ? t("Only {category} went down", { category }) : t("Only {category} went up", { category }),
      proof: proof(lone),
      score: 78,
      way: lone.after < lone.before ? "down" : "up",
      focus: { series: [], keys: keys([lone]) },
      notes: [],
    });
  }
  const names = { from: from.name, to: to.name };
  if (ups.length === total || downs.length === total) {
    out.push({
      id: "every",
      title: ups.length === total ? t("All {total} went up from {from} to {to}", { total, ...names }) : t("All {total} went down from {from} to {to}", { total, ...names }),
      proof: t("Compared row by row."),
      score: 64,
      way: ups.length === total ? "up" : "down",
      focus: { series: [to.index], keys: [] },
      notes: [],
    });
  } else {
    const up = ups.length >= downs.length;
    const list = up ? ups : downs;
    out.push({
      id: "most",
      title: up ? t("{count} of {total} went up from {from} to {to}", { count: list.length, total, ...names }) : t("{count} of {total} went down from {from} to {to}", { count: list.length, total, ...names }),
      proof: t("Compared row by row."),
      score: 56,
      way: `${up ? "up" : "down"} ${list.length}`,
      focus: { series: [], keys: keys(list) },
      notes: [],
    });
  }
  const best = moves.filter((m) => m.before > 0).map((m) => ({ ...m, change: m.after / m.before - 1 })).sort((a, b) => b.change - a.change)[0];
  if (best && best.change > 0 && moves.length > 1) {
    out.push({
      id: "gain",
      title: t("{category} grew the most: {percent}", { category: nameOf(shape.x, best.row), percent: `+${say.percent(best.change)}` }),
      proof: proof(best),
      score: 58,
      focus: { series: [], keys: keys([best]) },
      notes: [],
    });
  }
  return out;
}

/** The whole table at once: its highest cell, its largest row, and how the shares lean. */
export function tableFindings(shape: DataShape, say: Speaker, spec: ChartSpec): Finding[] {
  const out: Finding[] = [];
  const cols = shape.series.filter((col) => comparable(col, shape.series[0]));
  const heat = spec.type === "heatmap";
  if (cols.length < 2) return out;
  let best: { row: number; col: Column; value: number } | null = null;
  for (const col of cols) {
    for (const row of shape.order) {
      const value = col.num[row];
      if (value !== null && (!best || value > best.value)) best = { row, col, value };
    }
  }
  if (best && (heat || cols.length >= 3)) {
    out.push({
      id: "summit",
      title: t("The high point: {row}, {column} with {value}", { row: nameOf(shape.x, best.row), column: best.col.name, value: say.value(best.value, best.col) }),
      proof: t("The highest of {count} values.", { count: cols.length * shape.order.length }),
      score: heat ? 84 : 36,
      focus: { series: [best.col.index], keys: [keyOf(shape.x, best.row)] },
      notes: [],
    });
  }
  if (!shape.additive || shape.rows < 3) return out;
  const totals = shape.order.map((row) => ({ row, total: sum(cols.map((col) => col.num[row] ?? 0)) }));
  if (heat || spec.stack === "stacked") {
    const top = totals.reduce((a, b) => (b.total > a.total ? b : a));
    out.push({
      id: "row",
      title: t("{category} had the highest total: {value}", { category: nameOf(shape.x, top.row), value: say.value(top.total, cols[0]) }),
      proof: t("Added up over {count} columns.", { count: cols.length }),
      score: heat ? 66 : 62,
      focus: { series: [], keys: [keyOf(shape.x, top.row)] },
      notes: [],
    });
  }
  if (spec.stack === "percent" && !heat) {
    const col = cols[0];
    const shares = totals.filter((r) => r.total > 0 && col.num[r.row] !== null).map((r) => ({ row: r.row, share: (col.num[r.row] as number) / r.total })).sort((a, b) => a.share - b.share);
    if (shares.length >= 3) {
      const [low, high] = [shares[0], shares[shares.length - 1]];
      const proof = t("The shares of {series} run from {low} to {high}.", { series: col.name, low: say.percent(low.share), high: say.percent(high.share) });
      const make = (id: string, at: typeof low, title: string, score: number): Finding => ({ id, title, proof, score, focus: { series: [], keys: [keyOf(shape.x, at.row)] }, notes: [] });
      out.push(make("least", low, t("Lowest share of {series}: {category}, {percent}", { series: col.name, category: nameOf(shape.x, low.row), percent: say.percent(low.share) }), 82));
      out.push(make("largest", high, t("Highest share of {series}: {category}, {percent}", { series: col.name, category: nameOf(shape.x, high.row), percent: say.percent(high.share) }), 74));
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
  for (const col of shape.series.slice(0, 3)) {
    const rows = shape.order.filter((r) => x.num[r] !== null && col.num[r] !== null);
    if (rows.length < 5) continue;
    const xs = rows.map((r) => x.num[r] as number);
    const ys = rows.map((r) => col.num[r] as number);
    const line = fitLine(xs, ys);
    if (!line) continue;
    const strength = Math.abs(line.r);
    const vars = { x: seriesName(x), y: seriesName(col) };
    const focus = { series: [col.index], keys: [] };
    const proof = t("Correlation {r} over {count} points, where 1 is a perfect line and 0 is no link.", { r: formatValue(line.r, { ...spec.number, prefix: "", suffix: "" }, { decimals: 2, compact: false }), count: rows.length });
    if (strength >= 0.5) out.push({ id: `link:${col.index}`, title: line.r > 0 ? t("{y} rose with {x}", vars) : t("{y} fell as {x} rose", vars), proof, score: 44 + 44 * strength, way: line.r > 0 ? "up" : "down", focus, notes: [] });
    else if (strength < 0.3) out.push({ id: `link:${col.index}`, title: t("No clear link between {x} and {y}", vars), proof, score: 60, way: "none", focus, notes: [] });
    const rest = ys.map((y, i) => y - (line.intercept + line.slope * xs[i]));
    const spread = Math.sqrt(mean(rest.map((v) => v * v)));
    if (!label || spread === 0) continue;
    const far = rest.map((_, i) => i).sort((a, b) => Math.abs(rest[b]) - Math.abs(rest[a]))[0];
    if (Math.abs(rest[far]) <= spread * 1.9) continue;
    const key = keyOf(label, rows[far]);
    const name = nameOf(label, rows[far]);
    out.push({
      id: `off:${col.index}`,
      title: rest[far] > 0 ? t("{name} beat the trend by {value}", { name, value: say.value(Math.round(rest[far]), col) }) : t("{name} fell short of the trend by {value}", { name, value: say.value(Math.round(-rest[far]), col) }),
      proof: t("The trend line expects {expected}. The real value is {value}.", { expected: say.value(Math.round(ys[far] - rest[far]), col), value: say.value(ys[far], col) }),
      score: 70,
      way: rest[far] > 0 ? "up" : "down",
      focus: { series: [col.index], keys: [key] },
      notes: [],
    });
  }
  return out;
}
