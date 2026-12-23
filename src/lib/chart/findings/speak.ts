import { locale, plural, t } from "@/i18n";
import { spellAll } from "../calendar";
import { dateNames } from "../dates";
import { formatValue, honestShare } from "../format";
import { tailOf } from "../rows";
import type { DataShape } from "../shape";
import type { Annotation, ChartSpec, Column, Focus } from "../types";

export interface Finding {
  /** Stays the same while the numbers change, so a headline can keep following it. */
  id: string;
  /** One sentence, ready to be a headline. */
  title: string;
  /** The numbers behind it. */
  proof: string;
  /** 0 to 100: how much of a story it is. */
  score: number;
  /** Which way it goes, for findings that can turn round while they stay about the same thing. */
  way?: string;
  /** How far: a ratio or a share. */
  much?: number | null;
  focus: Focus;
  notes: Annotation[];
}

/** More than this is not news any more. */
export const MOST_FINDINGS = 12;

/** One series in reading order, without its gaps. */
export interface Walk {
  col: Column;
  rows: number[];
  values: number[];
  /** Where each value stands along the axis, for fitting a line. */
  along: number[];
  /** True for a value that comes right after the one before it, with nothing missing in between. */
  joined: boolean[];
}

export interface Speaker {
  value: (v: number, col: Column, extra?: number) => string;
  /** "+89", or "+10 points" between two percentages. */
  change: (v: number, col: Column) => string;
  /** The same as a distance, without a sign. */
  distance: (v: number, col: Column) => string;
  percent: (share: number) => string;
  times: (ratio: number) => string;
  /** A difference between two percentages: the number to print, and the one that decides between point and points. */
  points: (v: number) => { points: string; count: number };
}

const printLocale = () => (locale() === "en" ? "en-GB" : locale());

/** Prints numbers for sentences the way the chart prints them. */
export function speaker(spec: ChartSpec): Speaker {
  const nf = { ...spec.number, compact: "off" as const };
  const unit = (col: Column) => (nf.prefix || nf.suffix ? { prefix: nf.prefix, suffix: nf.suffix } : { prefix: col.prefix, suffix: col.suffix });
  const value = (v: number, col: Column, extra = 0) => {
    const usual = Math.min(8, col.shown);
    const most = Math.min(8, col.shown + extra);
    // An average gets one more decimal than the numbers it comes from, if that says more.
    const decimals = Number(v.toFixed(most)) === Number(v.toFixed(usual)) ? usual : most;
    const rounded = Number(v.toFixed(decimals));
    return formatValue(v, nf, { decimals: Number.isInteger(rounded) ? 0 : decimals, compact: Math.abs(v) >= 1e6, ...unit(col) });
  };
  const local = (v: number, options: Intl.NumberFormatOptions) => v.toLocaleString(printLocale(), { ...options, numberingSystem: "latn" });
  const points = (v: number) => {
    // Half a point stays half a point, and a hundredth of one is still not nothing.
    const decimals = v === 0 ? 0 : Math.min(8, Math.max(1, -Math.floor(Math.log10(Math.abs(v)))));
    const count = Number(Math.abs(v).toFixed(decimals));
    return { points: local(count, { maximumFractionDigits: decimals }), count };
  };
  const inPoints = (v: number, sign: string) => {
    const { points: text, count } = points(v);
    return plural(count, "{change} point", "{change} points", { change: sign + text });
  };
  return {
    value,
    change: (v, col) => (isPercent(col) ? inPoints(v, v > 0 ? "+" : v < 0 ? "\u2212" : "") : (v > 0 ? "+" : "") + value(v, col)),
    distance: (v, col) => {
      if (isPercent(col)) return inPoints(v, "");
      const size = Math.abs(v);
      // As many decimals as it takes to be more than a zero.
      return value(size, col, size === 0 || size >= 10 ? 0 : Math.max(col.shown > 0 ? 0 : 1, 1 - Math.floor(Math.log10(size)) - col.shown));
    },
    percent: (share) => {
      const { pct, decimals } = honestShare(Math.abs(share) * 100, Math.abs(share) < 0.02 ? 1 : 0);
      return local((Math.sign(share) * pct) / 100, { style: "percent", maximumFractionDigits: decimals });
    },
    times: (ratio) => local(ratio, { maximumFractionDigits: ratio < 10 ? 1 : 0 }),
    points,
  };
}

const spoken = new WeakMap<Column, { lang: string; names: string[] }>();

/** What tells a row from others with its name, unless that is only a number: nobody sees "(2)" on the chart. */
function saidTail(x: Column, row: number): string {
  const tail = tailOf(x, row);
  return x.doubles && /^ \(\d+\)$/.test(tail) ? "" : tail;
}

/** The name of a category in a sentence: "March" for Mar, "6 January" for 2025-01-06, "March 2025" where there is a March in every year. */
export function nameOf(x: Column | null, row: number): string {
  if (!x) return String(row + 1);
  let said = spoken.get(x);
  if (said?.lang !== locale()) {
    const tails = x.raw.map((_, i) => saidTail(x, i));
    const years = tails.every((tail) => !tail.startsWith(" ("));
    const names = x.type === "date" ? dateNames(x.raw, x.time, "sentence") : x.raw;
    const spelled = spellAll(years ? names.map((name, i) => name + tails[i]) : names);
    spoken.set(x, (said = { lang: locale(), names: years ? spelled : spelled.map((name, i) => name + tails[i]) }));
  }
  return said.names[row];
}

/** The name of a series in a sentence, without the unit in brackets. */
export const seriesName = (col: Column) => col.name.replace(/\s*[([][^)\]]*[)\]]\s*$/, "") || col.name;

/** Shares grow by points: from 20% to 30% is ten points, not half as much again. */
export const isPercent = (col: Column) => col.suffix.trim() === "%";

/** The values of a series with their places. A row without a date is left out where the dates lead, and counted where only its number matters. */
export function walk(shape: DataShape, col: Column, every = false): Walk {
  const rows = shape.order.filter((r) => col.num[r] !== null && (every || shape.along[r] !== null));
  const step = (i: number) => shape.steps[rows[i]] ?? NaN;
  return { col, rows, values: rows.map((r) => col.num[r] as number), along: rows.map((r) => shape.along[r] ?? 0), joined: rows.map((_, i) => i > 0 && step(i) - step(i - 1) === 1) };
}

/** How many times a value comes up. A record that is held twice is nobody's record. */
export const often = (values: number[], value: number) => values.filter((v) => v === value).length;

export const pointNote = (id: string, category: string, series: number, label: string): Annotation => ({ id, kind: "point", category, series, label, told: true });

/** "doubled", "halved" and friends, or null when a percentage says it better. */
export type Leap = "nearly doubled" | "doubled" | "more than doubled" | "tripled" | "quadrupled" | "many times" | "halved" | "fell by two thirds";
function leap(ratio: number): Leap | null {
  if (ratio >= 1.88 && ratio < 1.96) return "nearly doubled";
  if (ratio >= 1.96 && ratio <= 2.09) return "doubled";
  if (ratio > 2.09 && ratio <= 2.5) return "more than doubled";
  if (ratio >= 2.9 && ratio <= 3.15) return "tripled";
  if (ratio >= 3.88 && ratio <= 4.2) return "quadrupled";
  if (ratio > 3.15) return "many times";
  if (ratio >= 0.475 && ratio <= 0.525) return "halved";
  if (ratio >= 0.32 && ratio <= 0.345) return "fell by two thirds";
  return null;
}

/** Direction and size of a change, for holding a headline against it later. */
export const wayOf = (from: number, to: number): Pick<Finding, "way" | "much"> => ({ way: to > from ? "up" : "down", much: from > 0 && to > 0 ? to / from : null });

/** From one level to another after a turning point. */
export function sayShift(say: Speaker, col: Column, category: string, before: number, after: number): string {
  const vars = { series: seriesName(col), category };
  if (isPercent(col)) {
    const { points, count } = say.points(after - before);
    return after > before
      ? plural(count, "{series} rose {points} point after {category}", "{series} rose {points} points after {category}", { ...vars, points })
      : plural(count, "{series} fell {points} point after {category}", "{series} fell {points} points after {category}", { ...vars, points });
  }
  const ratio = before > 0 && after > 0 ? after / before : null;
  if (ratio === null) return after > before ? t("{series} moved up after {category}", vars) : t("{series} moved down after {category}", vars);
  switch (leap(ratio)) {
    case "nearly doubled":
      return t("{series} nearly doubled after {category}", vars);
    case "doubled":
      return t("{series} doubled after {category}", vars);
    case "more than doubled":
      return t("{series} more than doubled after {category}", vars);
    case "tripled":
      return t("{series} tripled after {category}", vars);
    case "quadrupled":
      return t("{series} quadrupled after {category}", vars);
    case "many times":
      return t("{series} jumped to {times} times the old level after {category}", { ...vars, times: say.times(ratio) });
    case "halved":
      return t("{series} halved after {category}", vars);
    case "fell by two thirds":
      return t("{series} fell by two thirds after {category}", vars);
    default:
      return ratio > 1 ? t("{series} rose {percent} after {category}", { ...vars, percent: say.percent(ratio - 1) }) : t("{series} fell {percent} after {category}", { ...vars, percent: say.percent(1 - ratio) });
  }
}

/** From the first value to the last. */
export function sayTrend(say: Speaker, series: string, col: Column, from: string, to: string, first: number, last: number): string {
  const vars = { series, from, to };
  if (isPercent(col)) {
    const { points, count } = say.points(last - first);
    return last > first
      ? plural(count, "{series} rose {points} point from {from} to {to}", "{series} rose {points} points from {from} to {to}", { ...vars, points })
      : plural(count, "{series} fell {points} point from {from} to {to}", "{series} fell {points} points from {from} to {to}", { ...vars, points });
  }
  const ratio = first > 0 && last > 0 ? last / first : null;
  if (ratio === null) return last > first ? t("{series} rose by {change} from {from} to {to}", { ...vars, change: say.value(last - first, col) }) : t("{series} fell by {change} from {from} to {to}", { ...vars, change: say.value(first - last, col) });
  switch (leap(ratio)) {
    case "nearly doubled":
      return t("{series} nearly doubled from {from} to {to}", vars);
    case "doubled":
      return t("{series} doubled from {from} to {to}", vars);
    case "more than doubled":
      return t("{series} more than doubled from {from} to {to}", vars);
    case "tripled":
      return t("{series} tripled from {from} to {to}", vars);
    case "quadrupled":
      return t("{series} quadrupled from {from} to {to}", vars);
    case "many times":
      return t("{series} reached {times} times the {from} level", { ...vars, times: say.times(ratio) });
    case "halved":
      return t("{series} halved from {from} to {to}", vars);
    case "fell by two thirds":
      return t("{series} fell by two thirds from {from} to {to}", vars);
    default:
      return ratio > 1 ? t("{series} rose {percent} from {from} to {to}", { ...vars, percent: say.percent(ratio - 1) }) : t("{series} fell {percent} from {from} to {to}", { ...vars, percent: say.percent(1 - ratio) });
  }
}
