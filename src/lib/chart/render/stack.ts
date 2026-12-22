import type { StackMode } from "../types";
import type { Prepared } from "./context";

export interface Stacked {
  from: number[][];
  to: number[][];
  /** Each value as a share of its category total, for 100% stacks. */
  share: (number | null)[][];
}

/** Stacks the chosen series: positives pile up from zero, negatives pile down. */
export function stackSeries(P: Prepared, which: number[], mode: StackMode): Stacked {
  const n = P.categories.length;
  const from = P.series.map(() => new Array<number>(n).fill(0));
  const to = P.series.map(() => new Array<number>(n).fill(0));
  const share = P.series.map(() => new Array<number | null>(n).fill(null));
  for (let i = 0; i < n; i++) {
    const total = which.reduce((sum, s) => sum + Math.max(0, P.series[s].values[i] ?? 0), 0);
    let pos = 0;
    let neg = 0;
    for (const s of which) {
      const raw = P.series[s].values[i] ?? 0;
      const pct = total > 0 ? (Math.max(0, raw) / total) * 100 : 0;
      if (P.series[s].values[i] !== null) share[s][i] = pct;
      const v = mode === "percent" ? pct : raw;
      if (v >= 0) {
        from[s][i] = pos;
        pos += v;
        to[s][i] = pos;
      } else {
        from[s][i] = neg;
        neg += v;
        to[s][i] = neg;
      }
    }
  }
  return { from, to, share };
}

export const hasNegative = (P: Prepared, which: number[]) => which.some((s) => P.series[s].values.some((v) => v !== null && v < 0));

/** True for the segment at the far end of its stack, the only one with a rounded end. */
export function isOuter(st: Stacked, later: number[], i: number, up: boolean): boolean {
  return !later.some((o) => {
    const size = st.to[o][i] - st.from[o][i];
    return size !== 0 && size > 0 === up;
  });
}

/** Finds a category by the words somebody typed. */
export function findCategory(P: Prepared, key: string): number {
  const k = key.trim().toLowerCase();
  return k === "" ? -1 : P.categories.findIndex((name) => name.trim().toLowerCase() === k);
}

/** The average of a series between two categories. */
export function stretchMean(P: Prepared, from: string, to: string, col: number): { value: number; first: number; last: number } | null {
  const a = findCategory(P, from);
  const b = findCategory(P, to);
  const series = P.series.find((s) => s.col.index === col);
  if (a < 0 || b < 0 || !series) return null;
  const [first, last] = [Math.min(a, b), Math.max(a, b)];
  const values = series.values.slice(first, last + 1).filter((v): v is number => v !== null);
  return values.length === 0 ? null : { value: values.reduce((sum, v) => sum + v, 0) / values.length, first, last };
}
