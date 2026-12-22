import { locale } from "@/i18n";
import type { NumberFormat, Separators } from "./types";

const SEPARATORS: Record<Separators, [string, string]> = {
  "1,234.5": [",", "."],
  "1.234,5": [".", ","],
  "1 234,5": ["\u202f", ","],
  "1234.5": ["", "."],
};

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

/** Formats a number for a chart: grouping, decimal mark, prefix/suffix and optional 1.2k shortening. */
export function formatValue(v: number, nf: NumberFormat, opts: FormatOptions): string {
  if (!Number.isFinite(v)) return "";
  const [T, D] = SEPARATORS[nf.separators] ?? SEPARATORS["1,234.5"];
  let n = Math.abs(v);
  let unit = "";
  if (opts.compact) {
    if (n >= 1e3 && locale() !== "en") [n, unit] = localizedCompact(n, locale());
    else if (n >= 1e12) [n, unit] = [n / 1e12, "T"];
    else if (n >= 1e9) [n, unit] = [n / 1e9, "B"];
    else if (n >= 1e6) [n, unit] = [n / 1e6, "M"];
    else if (n >= 1e3) [n, unit] = [n / 1e3, "k"];
  }
  let fixed: string;
  if (nf.decimals !== "auto") fixed = n.toFixed(nf.decimals);
  else if (unit) {
    const need = opts.step ? stepDecimals((opts.step * n) / Math.abs(v)) : 0;
    fixed = trimZeros(n.toFixed(Math.min(8, Math.max(n >= 100 ? 0 : n >= 10 ? 1 : 2, need))));
  }
  else fixed = n.toFixed(Math.max(0, Math.min(8, opts.decimals)));
  const [whole, frac] = fixed.split(".");
  const grouped = T ? whole.replace(/\B(?=(\d{3})+(?!\d))/g, T) : whole;
  const sign = v < 0 && Number(fixed) !== 0 ? "\u2212" : "";
  return `${sign}${opts.prefix ?? ""}${grouped}${frac ? D + frac : ""}${unit}${opts.suffix ?? ""}`;
}

export function niceStep(raw: number): number {
  if (!(raw > 0) || !Number.isFinite(raw)) return 1;
  const pow = Math.pow(10, Math.floor(Math.log10(raw)));
  const f = raw / pow;
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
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
export function niceScale(min: number, max: number, target: number): Scale {
  if (!Number.isFinite(min) || !Number.isFinite(max)) [min, max] = [0, 1];
  if (min === max) {
    if (min === 0) max = 1;
    else if (min > 0) min = 0;
    else max = 0;
  }
  const step = niceStep((max - min) / Math.max(1, target));
  const lo = clean(Math.floor(min / step + 1e-9) * step);
  const hi = clean(Math.ceil(max / step - 1e-9) * step);
  const ticks: number[] = [];
  for (let i = 0; lo + i * step <= hi + step * 1e-6; i++) ticks.push(clean(lo + i * step));
  return { min: lo, max: hi, step, ticks };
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

/** How many decimals a tick step needs (0.25 needs 2). */
export function stepDecimals(step: number): number {
  for (let d = 0; d <= 8; d++) {
    if (Math.abs(step * Math.pow(10, d) - Math.round(step * Math.pow(10, d))) < 1e-7) return d;
  }
  return 8;
}
