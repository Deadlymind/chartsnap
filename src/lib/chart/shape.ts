import { areClockTimes, areWeekdays, labelsInOrder } from "./calendar";
import { whenOf, type When } from "./dates";
import { extent } from "./stats";
import type { ChartSpec, Column, Dataset } from "./types";

/** What kind of table this is, for choosing a chart and for reading facts from it. */
export interface DataShape {
  rows: number;
  x: Column | null;
  /** The categories follow each other: dates, numbers, months, "Week 3". */
  ordered: boolean;
  /** The x column holds real dates. */
  timed: boolean;
  /** Things happen in March, on Mondays and at 14:00. */
  when: When;
  /** Row numbers in reading order: by date or number when there is one. */
  order: number[];
  /** The plotted number columns. */
  series: Column[];
  /** Every number column that could be plotted. */
  numeric: Column[];
  /** The plotted values can be added up: one unit, and not percentages or scores. */
  additive: boolean;
  negative: boolean;
  /** Characters in the longest category. */
  longest: number;
}

const sameUnit = (cols: Column[]) => cols.every((c) => c.prefix === cols[0].prefix && c.suffix === cols[0].suffix);

export function readShape(ds: Dataset, spec: Pick<ChartSpec, "x" | "series">): DataShape {
  const x = spec.x !== null ? (ds.columns[spec.x] ?? null) : null;
  const numeric = ds.columns.filter((c) => c.type === "number" && c.index !== x?.index);
  const series = spec.series.map((i) => numeric.find((c) => c.index === i)).filter((c): c is Column => !!c);
  const order = Array.from({ length: ds.rowCount }, (_, i) => i);
  const key = x?.type === "date" ? x.time : x?.type === "number" ? x.num : null;
  if (key) order.sort((a, b) => (key[a] ?? Infinity) - (key[b] ?? Infinity) || a - b);
  const labels = x ? x.raw : [];
  const words = x?.keys ?? labels;
  const times = x?.type === "date" ? order.map((r) => x.time[r]).filter((time): time is number => time !== null) : [];
  let negative = false;
  for (const col of series) if (extent(col.num)[0] < 0) negative = true;
  return {
    rows: ds.rowCount,
    x,
    ordered: !x || x.type !== "text" || labelsInOrder(words) || labelsInOrder(labels),
    timed: x?.type === "date",
    when: times.length > 0 ? whenOf(labels, times) : areClockTimes(labels) ? "at" : areWeekdays(words) || areWeekdays(labels) ? "on" : "in",
    order,
    series,
    numeric,
    additive: series.length > 0 && !negative && sameUnit(series) && series[0].suffix !== "%",
    negative,
    longest: labels.reduce((most, label) => Math.max(most, label.length), 0),
  };
}

/** Columns that measure the same thing, so that comparing them makes sense. */
export function comparable(a: Column, b: Column): boolean {
  if (a.prefix !== b.prefix || a.suffix !== b.suffix) return false;
  const [, highA] = extent(a.num.map((v) => (v === null ? null : Math.abs(v))));
  const [, highB] = extent(b.num.map((v) => (v === null ? null : Math.abs(v))));
  return highA > 0 && highB > 0 && highA / highB < 8 && highB / highA < 8;
}
