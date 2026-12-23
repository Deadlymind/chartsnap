import { plural, t } from "@/i18n";
import { sameThingTwice } from "./calendar";
import { keepsTime } from "./gaps";
import { comparable, readShape } from "./shape";
import { fitLine, isScale, sum } from "./stats";
import { NUMERIC_X, type ChartSpec, type ChartType, type Column, type Dataset } from "./types";

export interface Fit {
  type: ChartType;
  /** 0 to 100. */
  score: number;
  /** One line that says why, or why not. */
  reason: string;
}

/** How closely two columns follow each other, from 0 to 1. */
function link(a: Column, b: Column): number {
  const both = a.num.map((v, i) => [v, b.num[i]]).filter((pair): pair is [number, number] => pair[0] !== null && pair[1] !== null);
  return both.length < 5 ? 0 : Math.abs(fitLine(both.map(([x]) => x), both.map(([, y]) => y))?.r ?? 0);
}

/** Ranks every kind of chart for the shape of this data, with the reason for its place. */
export function rankFits(ds: Dataset, spec: ChartSpec): Fit[] {
  // The question is about the data, not about the chart on screen: a scatter goes back to its names first.
  const xy = NUMERIC_X.includes(spec.type) && spec.x !== null && ds.columns[spec.x]?.type === "number";
  const names = xy ? (spec.label ?? ds.columns.find((c) => c.type !== "number")?.index ?? spec.x) : spec.x;
  const plotted = xy && spec.x !== null && names !== spec.x ? [spec.x, ...spec.series].sort((a, b) => a - b) : spec.series;
  const shape = readShape(ds, { x: names, series: plotted });
  const { rows, ordered, timed, series, numeric, additive, negative, longest } = shape;
  const S = series.length;
  const numbered = timed || shape.x?.type === "number" || !shape.x;
  /** Two measurements for each row. Years and even steps are no measurement but a scale to walk along. */
  const measured = shape.x?.type === "number" && !isScale(shape.x.num);
  const N = numeric.length;
  const M = N + (shape.x?.type === "number" ? 1 : 0);
  const alike = series.every((col) => comparable(col, series[0]));
  const unitOf = (col: Column) => `${col.prefix}|${col.suffix}`;
  const units = new Set(series.map(unitOf)).size;
  const overTime = shape.x !== null && keepsTime(shape.x);
  const twice = S === 2 && sameThingTwice(series[0].name, series[1].name);
  /** Several columns on one axis: a problem when they differ in unit, or when some would lie flat. */
  const clash = S > 1 && units > 1 ? t("The columns have different units and cannot share one axis.") : S > 1 && !alike ? t("Next to the largest column the smallest one would lie flat.") : null;
  const single = S === 1 ? series[0] : null;
  const gains = single ? single.num.some((v) => v !== null && v > 0) : false;
  /** Shares of 40%, 35% and 25% are parts of one whole, too. */
  const whole = single !== null && (additive || (!negative && Math.abs(sum(single.num.map((v) => v ?? 0)) - 100) < 1));
  /** The second column of a combination: the one that is plotted, or the one it would bring in. */
  const others = numeric.filter((c) => c !== series[0]);
  const second = S > 1 ? (series.find((c) => unitOf(c) !== unitOf(series[0])) ?? series[S - 1]) : S === 1 ? (others.find((c) => unitOf(c) !== unitOf(series[0])) ?? others[0]) : undefined;
  const count = plural(S, "{count} column", "{count} columns");
  const pair = shape.x?.type === "number" ? [shape.x, series[0]] : numeric;
  const linked = pair.length > 1 && !!pair[1] && link(pair[0], pair[1]) >= 0.6;

  const table: Record<ChartType, [score: number, reason: string]> = {
    line: !ordered
      ? [14, t("The rows have no order, and a line would suggest one.")]
      : rows < 3
        ? [20, t("A line needs at least three points.")]
        : clash
          ? [42, clash]
          : [timed || (numbered && !measured && rows > 12) ? 92 : shape.x?.type === "number" && !measured ? 89 : 84, timed ? t("Dates in a row: a line shows where things are heading.") : t("The rows follow each other, and a line shows the direction.")],
    column: rows > 24
      ? [24, t("With this many rows the columns turn into a comb.")]
      : clash
        ? [30, clash]
        : longest > 16
          ? [48, t("The names are too long to stand under columns.")]
          : [ordered ? (S > 2 ? 60 : rows > 14 ? 66 : 88) : S > 3 ? 62 : 90, rows > 12 ? t("Short names: heights are easy to compare.") : t("Few rows with short names: heights are easy to compare.")],
    bar: ordered
      ? [40, overTime ? t("Time reads better from left to right.") : t("Rows in an order read better from left to right.")]
      : rows > 40
        ? [34, t("Too many rows to print every name.")]
        : clash
          ? [29, clash]
          : [longest > 16 ? 95 : 86, longest > 16 ? t("Long names get the room they need.") : t("Lengths side by side, with the names in front.")],
    area: !ordered || rows < 3
      ? [10, t("An area needs rows that follow each other.")]
      : negative
        ? [18, t("Areas below zero are hard to read.")]
        : S === 1
          ? [70, overTime ? t("One amount over time: the filled area shows how much.") : t("One amount from row to row: the filled area shows how much.")]
          : [additive && alike ? 64 : 24, additive && alike ? t("Stacked areas show the total and its parts.") : t("Several areas cover each other.")],
    combo: !second
      ? [6, t("Needs a second number column.")]
      : unitOf(second) !== unitOf(series[0])
        ? [S > 1 ? 87 : 34, t("The columns have different units, so one gets its own axis.")]
        : !comparable(second, series[0])
          ? [S > 1 ? 60 : 34, t("The numbers differ much in size, so one column gets its own axis.")]
          : [34, unitOf(second) === "|" ? t("The numbers are alike in size, so one kind of mark is enough.") : t("The columns share one unit, so one kind of mark is enough.")],
    donut: negative
      ? [4, t("Parts of a whole cannot be negative.")]
      : ordered
        ? [16, t("A circle hides the order of the rows.")]
        : rows > 7
          ? [22, t("More than seven slices are hard to compare.")]
          : [whole ? 80 : 30, whole ? t("A few parts of one whole, with the total in the middle.") : S > 1 ? t("A circle shows only one of the columns.") : t("The numbers are not parts of one whole.")],
    pie: negative
      ? [3, t("Parts of a whole cannot be negative.")]
      : ordered
        ? [12, t("A circle hides the order of the rows.")]
        : rows > 7
          ? [18, t("More than seven slices are hard to compare.")]
          : [whole ? 72 : 26, whole ? t("A few parts of one whole.") : S > 1 ? t("A circle shows only one of the columns.") : t("The numbers are not parts of one whole.")],
    scatter: M < 2
      ? [28, t("With one number column it works as a dot plot.")]
      : rows < 5
        ? [18, t("Too few rows to show a pattern.")]
        : [measured ? 95 : ordered ? 34 : alike && units === 1 && additive ? 52 : linked ? 93 : 82, t("Two numbers for each row: see whether they move together.")],
    bubble: M < 3
      ? [5, t("Needs three number columns.")]
      : rows < 5 || rows > 60
        ? [20, rows < 5 ? t("Too few rows to show a pattern.") : t("Too many bubbles cover each other.")]
        : [ordered && !measured ? 26 : units > 1 ? (linked ? 94 : 88) : 56, t("Three numbers for each row: place and size show them all.")],
    histogram: rows < 20
      ? [8, t("Needs about twenty values to show a shape.")]
      : [ordered && timed ? 36 : S === 1 ? 93 : 58, t("Many single values: see where most of them fall.")],
    heatmap: S < 3
      ? [12, t("Needs at least three number columns.")]
      : [alike && rows >= 3 ? (rows * S >= 20 ? 85 : 64) : 30, alike ? t("A full table of numbers: colour finds the high spots.") : t("The columns differ too much to share one colour scale.")],
    slope: S < 2
      ? [7, t("Needs the same thing measured twice.")]
      : twice && !ordered
        ? [rows <= 20 ? 96 : 50, t("The same rows measured twice: see who gained and who lost.")]
        : [ordered && alike ? 56 : 22, ordered ? t("Only the first and the last row, one line for each column.") : t("The two columns should measure the same thing.")],
    waterfall: S !== 1
      ? [8, t("Adds up one column at a time.")]
      : negative && gains && !ordered
        ? [97, t("Gains and losses in one column: see how they add up.")]
        : [negative && gains ? 74 : 20, negative && gains ? t("Gains and losses in one column: see how they add up.") : t("Works best when gains and losses mix.")],
    multiples: S < 2
      ? [9, t("Needs several number columns.")]
      : [S >= 5 ? (rows >= 8 ? 91 : 80) : clash ? 85 : S >= 3 ? 74 : 38, t("{count} side by side, each in its own small chart.", { count })],
  };
  return (Object.keys(table) as ChartType[]).map((type) => ({ type, score: table[type][0], reason: table[type][1] })).sort((a, b) => b.score - a.score);
}
