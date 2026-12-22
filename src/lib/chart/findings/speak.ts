import { locale, t } from "@/i18n";
import { spell } from "../calendar";
import { dateNames } from "../dates";
import { formatValue, honestShare } from "../format";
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
}

export interface Speaker {
  value: (v: number, col: Column, extra?: number) => string;
  change: (v: number, col: Column) => string;
  percent: (share: number) => string;
  times: (ratio: number) => string;
  /** A difference between two percentages. */
  points: (v: number) => string;
}

const printLocale = () => (locale() === "en" ? "en-GB" : locale());

/** Prints numbers for sentences the way the chart prints them. */
export function speaker(spec: ChartSpec): Speaker {
  const nf = { ...spec.number, compact: "off" as const };
  const unit = (col: Column) => (nf.prefix || nf.suffix ? { prefix: nf.prefix, suffix: nf.suffix } : { prefix: col.prefix, suffix: col.suffix });
  const value = (v: number, col: Column, extra = 0) => {
    const decimals = Math.min(3, Math.min(2, col.decimals) + extra);
    const rounded = Number(v.toFixed(decimals));
    return formatValue(v, nf, { decimals: Number.isInteger(rounded) ? 0 : decimals, compact: Math.abs(v) >= 1e6, ...unit(col) });
  };
  const local = (v: number, options: Intl.NumberFormatOptions) => v.toLocaleString(printLocale(), { ...options, numberingSystem: "latn" });
  return {
    value,
    change: (v, col) => (v > 0 ? "+" : "") + value(v, col),
    percent: (share) => {
      const { pct, decimals } = honestShare(Math.abs(share) * 100, Math.abs(share) < 0.02 ? 1 : 0);
      return local((Math.sign(share) * pct) / 100, { style: "percent", maximumFractionDigits: decimals });
    },
    times: (ratio) => local(ratio, { maximumFractionDigits: ratio < 10 ? 1 : 0 }),
    points: (v) => local(v, { maximumFractionDigits: 1 }),
  };
}

/** The name of a category as the data knows it. It survives a change of language. */
export const keyOf = (x: Column | null, row: number) => (x ? (x.keys?.[row] ?? x.raw[row]) : String(row + 1));
const saidDates = new WeakMap<Column, { lang: string; names: string[] }>();

/** The name of a category in a sentence: "March" for Mar, "6 January" for 2025-01-06. */
export function nameOf(x: Column | null, row: number): string {
  if (!x) return String(row + 1);
  if (x.type !== "date") return spell(x.raw[row]);
  let said = saidDates.get(x);
  if (said?.lang !== locale()) saidDates.set(x, (said = { lang: locale(), names: dateNames(x.raw, x.time, "sentence") }));
  return spell(said.names[row]);
}
/** The name of a series in a sentence, without the unit in brackets. */
export const seriesName = (col: Column) => col.name.replace(/\s*[([][^)\]]*[)\]]\s*$/, "") || col.name;

/** Shares grow by points: from 20% to 30% is ten points, not half as much again. */
export const isPercent = (col: Column) => col.suffix.trim() === "%";

export const walk = (shape: DataShape, col: Column): Walk => {
  const rows = shape.order.filter((r) => col.num[r] !== null && nameOf(shape.x, r).trim() !== "");
  return { col, rows, values: rows.map((r) => col.num[r] as number) };
};

export const pointNote = (id: string, category: string, series: number, label: string): Annotation => ({ id, kind: "point", category, series, label, told: true });

/** "doubled", "halved" and friends, or null when a percentage says it better. */
export type Leap = "nearly doubled" | "doubled" | "more than doubled" | "tripled" | "quadrupled" | "many times" | "halved" | "fell by two thirds";
export function leap(ratio: number): Leap | null {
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
  if (isPercent(col)) return after > before ? t("{series} rose {points} points after {category}", { ...vars, points: say.points(after - before) }) : t("{series} fell {points} points after {category}", { ...vars, points: say.points(before - after) });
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
export function sayTrend(say: Speaker, col: Column, from: string, to: string, first: number, last: number): string {
  const vars = { series: seriesName(col), from, to };
  if (isPercent(col)) return last > first ? t("{series} rose {points} points from {from} to {to}", { ...vars, points: say.points(last - first) }) : t("{series} fell {points} points from {from} to {to}", { ...vars, points: say.points(first - last) });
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
