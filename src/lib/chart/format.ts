import { locale } from "@/i18n";
import type { NumberFormat, Separators } from "./types";

const SEPARATORS: Record<Separators, [string, string]> = {
  "1,234.5": [",", "."],
  "1.234,5": [".", ","],
  "1 234,5": ["\u202f", ","],
  "1 234.5": ["\u202f", "."],
  "1\u2019234.5": ["\u2019", "."],
  "12,34,567.8": [",", "."],
  "1234.5": ["", "."],
};

/** The mark between a whole number and its parts. */
export const decimalMark = (nf: Pick<NumberFormat, "separators">) => (SEPARATORS[nf.separators] ?? SEPARATORS["1,234.5"])[1];

export interface FormatOptions {
  /** Decimals to use when the format says "auto". */
  decimals: number;
  compact: boolean;
  prefix?: string;
  suffix?: string;
  /** Axis ticks: the tick step, so a shortened label keeps the decimals the step needs. */
  step?: number;
}

function trimZeros(s: string): string {
  return s.includes(".") ? s.replace(/0+$/, "").replace(/\.$/, "") : s;
}

// Read the local compact scale (including lakh and ten-thousand units), but
// leave separators, digit precision and currency under the chart's control.
const compactFormats = new Map<string, Intl.NumberFormat>();
function localizedCompact(value: number, lang: string): [number, string] {
  let format = compactFormats.get(lang);
  if (!format) {
    format = new Intl.NumberFormat(lang, {
      notation: "compact", maximumSignificantDigits: 15, numberingSystem: "latn", useGrouping: false,
    });
    compactFormats.set(lang, format);
  }
  const parts = format.formatToParts(value);
  if (!parts.some((p) => p.type === "compact")) return [value, ""];
  const amount = parts.filter((p) => p.type === "integer" || p.type === "fraction").map((p) => p.value).join(".");
  const suffix = parts.filter((p) => p.type === "compact" || p.type === "literal").map((p) => p.value).join("");
  return [Number(amount), suffix];
}

/** Splits a large number into a short amount and its unit: 1,200 is 1.2 and "k". */
function shorten(n: number): [number, string] {
  if (n < 1e3) return [n, ""];
  if (locale() !== "en") return localizedCompact(n, locale());
  if (n >= 1e12) return [n / 1e12, "T"];
  if (n >= 1e9) return [n / 1e9, "B"];
  if (n >= 1e6) return [n / 1e6, "M"];
  return [n / 1e3, "k"];
}

/** Formats a number for a chart: grouping, decimal mark, prefix/suffix and optional 1.2k shortening. */
export function formatValue(v: number, nf: NumberFormat, opts: FormatOptions): string {
  if (!Number.isFinite(v)) return "";
  const [T, D] = SEPARATORS[nf.separators] ?? SEPARATORS["1,234.5"];
  const size = Math.abs(v);
  const [short, unit] = opts.compact ? shorten(size) : [size, ""];
  const print = (n: number, of: string): string => {
    if (nf.decimals !== "auto") return n.toFixed(nf.decimals);
    if (!of) return n.toFixed(Math.max(0, Math.min(8, opts.decimals)));
    const need = opts.step ? stepDecimals((opts.step * n) / size) : 0;
    return trimZeros(n.toFixed(Math.min(8, Math.max(n >= 100 ? 0 : n >= 10 ? 1 : 2, need))));
  };
  let fixed = print(short, unit);
  let suffix = unit;
  // Rounding can reach the next unit: 999,950 reads 1M, not 1,000k.
  if (unit && Number(fixed) >= 1000) {
    const [n, next] = shorten((size / short) * Number(fixed));
    if (next !== unit) {
      fixed = print(n, next);
      suffix = next;
    }
  }
  const [whole, frac] = fixed.split(".");
  // Lakhs and crores are grouped in pairs before the last three.
  const groups = nf.separators === "12,34,567.8" ? /\B(?=(\d{2})*\d{3}(?!\d))/g : /\B(?=(\d{3})+(?!\d))/g;
  const grouped = T ? whole.replace(groups, T) : whole;
  const sign = v < 0 && Number(fixed) !== 0 ? "\u2212" : "";
  return `${sign}${opts.prefix ?? ""}${grouped}${frac ? D + frac : ""}${suffix}${opts.suffix ?? ""}`;
}

/** The next round step: 1, 2, 2.5, 5 or 10 of the size that is needed. Whole things are never counted in halves. */
export function niceStep(raw: number, whole = false): number {
  if (!(raw > 0) || !Number.isFinite(raw) || (whole && raw < 1)) return 1;
  const pow = Math.pow(10, Math.floor(Math.log10(raw)));
  const f = raw / pow;
  const nice = f <= 1 ? 1 : f <= 2 || (whole && pow === 1 && f <= 2.5) ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return nice * pow;
}

const clean = (v: number) => Number(v.toPrecision(12));

export interface Scale {
  min: number;
  max: number;
  step: number;
  ticks: number[];
}

/** Round axis bounds and ticks that cover [min, max] with about `target` intervals. */
export function niceScale(min: number, max: number, target: number, whole = false): Scale {
  if (!Number.isFinite(min) || !Number.isFinite(max)) [min, max] = [0, 1];
  if (min === max) {
    if (min === 0) max = 1;
    else if (min > 0) min = 0;
    else max = 0;
  }
  // Close to the limits of a double (1e15 and 1e15 + 1) the step has to stay large enough to be told apart.
  const step = niceStep(Math.max((max - min) / Math.max(1, target), Math.max(Math.abs(min), Math.abs(max)) * 1e-9), whole);
  const lo = clean(Math.floor(min / step + 1e-9) * step);
  const hi = clean(Math.ceil(max / step - 1e-9) * step);
  const ticks: number[] = [];
  for (let i = 0; lo + i * step <= hi + step * 1e-6; i++) ticks.push(clean(lo + i * step));
  return { min: lo, max: hi, step, ticks };
}

/** Pins one or both ends of a scale and keeps round ticks between them. */
export function pinScale(scale: Scale, min: number | null, max: number | null, target: number, whole = false): Scale {
  const lo = min ?? scale.min;
  const hi = max ?? scale.max;
  if (!(hi > lo) || (lo === scale.min && hi === scale.max)) return scale;
  // Between 0.2 and 0.8 there is no whole number to stand on.
  const step = niceStep((hi - lo) / Math.max(1, target), whole && hi - lo >= 2);
  const ticks: number[] = [];
  for (let i = Math.ceil(lo / step - 1e-9); i * step <= hi + step * 1e-9; i++) ticks.push(clean(i * step));
  return { min: lo, max: hi, step, ticks };
}

/** Cuts an empty top or bottom off a scale. In a small panel the room is worth more than a last round number. */
export function snugScale(scale: Scale, lo: number, hi: number): Scale {
  const air = (scale.max - scale.min) * 0.04;
  const max = scale.ticks.length > 2 && scale.max - hi > scale.step * 0.4 ? Math.max(hi + air, scale.ticks[scale.ticks.length - 2]) : scale.max;
  const min = scale.ticks.length > 2 && lo - scale.min > scale.step * 0.4 ? Math.min(lo - air, scale.ticks[1]) : scale.min;
  if (max === scale.max && min === scale.min) return scale;
  return { ...scale, min, max, ticks: scale.ticks.filter((v) => v >= min && v <= max) };
}

/** A round scale with exactly `intervals` steps, so a second axis lines up with the first one's gridlines. */
export function niceScaleFixed(min: number, max: number, intervals: number): Scale {
  if (!Number.isFinite(min) || !Number.isFinite(max)) [min, max] = [0, 1];
  if (min === max) {
    if (min === 0) max = 1;
    else if (min > 0) min = 0;
    else max = 0;
  }
  let step = niceStep((max - min) / intervals);
  for (let guard = 0; guard < 40; guard++) {
    const lo = clean(Math.floor(min / step + 1e-9) * step);
    if (lo + step * intervals >= max - step * 1e-9) {
      const ticks = Array.from({ length: intervals + 1 }, (_, i) => clean(lo + i * step));
      return { min: lo, max: ticks[intervals], step, ticks };
    }
    step = niceStep(step * 1.01);
  }
  return niceScale(min, max, intervals);
}

/** A share as it is printed, in percent: 99.7 is not all of it, and a crumb is not nothing. `usual` holds for everything between. */
export function honestShare(pct: number, usual: number): { pct: number; decimals: number } {
  if (pct < 100 && Number(pct.toFixed(usual)) >= 100) return { pct: Math.min(pct, 99.9), decimals: Math.max(1, usual) };
  if (pct > 0 && Number(pct.toFixed(usual)) === 0) return { pct, decimals: Math.min(4, Math.ceil(-Math.log10(pct))) };
  return { pct, decimals: usual };
}

/** Decimals for shares of one whole that are read together: one where only that adds up to 100, otherwise none. */
export function shareDecimals(shares: number[]): number {
  const adds = (size: number) => shares.reduce((sum, share) => sum + Math.round(share * size), 0) === 100 * size;
  return !adds(1) && adds(10) ? 1 : 0;
}

/** How well a line fits, from -1 to 1. It only says 1 when it is exact. */
export function fitText(r: number, nf: NumberFormat): string {
  const size = Math.abs(r);
  let decimals = 2;
  while (size < 1 - 1e-9 && decimals < 4 && Number(size.toFixed(decimals)) === 1) decimals++;
  const shown = size < 1 - 1e-9 ? Math.min(size, 0.9999) : 1;
  return formatValue(Math.sign(r) * shown, { ...nf, decimals: "auto" }, { decimals, compact: false });
}

/** How many decimals a tick step needs (0.25 needs 2). */
export function stepDecimals(step: number): number {
  for (let d = 0; d <= 8; d++) {
    if (Math.abs(step * Math.pow(10, d) - Math.round(step * Math.pow(10, d))) < 1e-7) return d;
  }
  return 8;
}
