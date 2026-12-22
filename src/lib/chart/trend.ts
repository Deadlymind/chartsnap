import { t } from "@/i18n";
import { rhythm } from "./dates";
import { formatValue } from "./format";
import { extent, fitLine, movingAverage, type Line } from "./stats";
import type { ChartSpec, NumberFormat } from "./types";

/** What a trend line says, in words short enough for the chart and exact enough for a report. */
export interface Trend {
  /** Values along the line, one for each x, null where there is no line. */
  values: (number | null)[];
  /** "+3.2 a month, R² 0.91" or "3-point average". */
  text: string;
  /** "y = 3.2x + 14", with what x stands for. Empty for an average. */
  equation: string;
  meaning: string;
  line: Line | null;
}

/** Enough digits to use the equation, never a row of noise. */
export function digits(v: number, nf: NumberFormat): string {
  const size = Math.abs(v);
  const decimals = size === 0 || size >= 1000 ? 0 : size >= 100 ? 1 : Math.min(8, 2 - Math.floor(Math.log10(size)));
  const text = formatValue(v, { ...nf, decimals: "auto" }, { decimals, compact: false });
  const mark = nf.separators === "1,234.5" || nf.separators === "1234.5" ? "." : ",";
  return text.includes(mark) ? text.replace(/0+$/, "").replace(/[.,]$/, "") : text;
}

/**
 * The trend through one series. `xs` are the positions (dates in milliseconds, numbers, or 1, 2, 3
 * when the categories are only names in a row).
 */
export function trendOf(spec: Pick<ChartSpec, "trend" | "window" | "number">, kind: "date" | "number" | "step", xs: number[], ys: (number | null)[]): Trend | null {
  const nf = spec.number;
  if (spec.trend === "none") return null;
  if (spec.trend === "average") {
    const size = Math.max(2, Math.min(Math.round(spec.window) || 3, Math.max(2, ys.length)));
    const values = movingAverage(ys, size);
    if (values.filter((v) => v !== null).length < 2) return null;
    return { values, text: t("{count}-point average", { count: size }), equation: "", meaning: "", line: null };
  }
  const known = ys.map((y, i) => (y === null ? -1 : i)).filter((i) => i >= 0);
  if (known.length < 3) return null;
  // Dates in milliseconds are far from zero, so the fit runs on steps from the first one.
  const pace = kind === "date" ? rhythm([...xs].sort((a, b) => a - b)) : null;
  const [origin] = extent(xs);
  const at = (x: number) => (pace ? (x - origin) / pace.ms : x);
  const line = fitLine(known.map((i) => at(xs[i])), known.map((i) => ys[i] as number));
  if (!line) return null;
  const change = (line.slope > 0 ? "+" : "") + digits(line.slope, nf);
  const r2 = formatValue(line.r2, { ...nf, decimals: "auto" }, { decimals: 2, compact: false });
  const sign = line.intercept < 0 ? "\u2212" : "+";
  const equation = `y = ${digits(line.slope, nf)}x ${sign} ${digits(Math.abs(line.intercept), nf)}`;
  return {
    values: xs.map((x) => line.intercept + line.slope * at(x)),
    text: `${kind === "number" ? equation : pace ? pace.per(change) : t("{change} per step", { change })}, R\u00b2 ${r2}`,
    equation: `${equation}, R\u00b2 ${r2}`,
    meaning: kind === "number" ? "" : pace ? t("x counts from the first date.") : t("x counts the rows from 1."),
    line,
  };
}
