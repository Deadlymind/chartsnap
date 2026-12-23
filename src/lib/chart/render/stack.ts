import { t } from "@/i18n";
import { formatList } from "../presentation";
import type { StackMode } from "../types";
import { fmtShare, inFocus, inFull, type Ctx, type Prepared } from "./context";

export interface Stacked {
  from: number[][];
  to: number[][];
  /** Each value as a share of its category total, for 100% stacks. */
  share: (number | null)[][];
  /** Decimals of the shares: none, unless eight equal parts of 13% would make 104%. */
  decimals: number;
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
  const off = (i: number) => Math.abs(which.reduce((sum, s) => sum + Math.round(share[s][i] ?? 0), 0) - 100);
  const decimals = P.categories.some((_, i) => which.some((s) => (share[s][i] ?? 0) > 0) && off(i) > 1) ? 1 : 0;
  return { from, to, share, decimals };
}

/** The share of one segment, as it is printed. */
export const shareText = (c: Ctx, st: Stacked, s: number, i: number) => fmtShare(c, st.share[s][i] ?? 0, c.spec.number.decimals === "auto" ? st.decimals : c.spec.number.decimals);

/** A list of names in a sentence. After the first few it only counts them. */
export function fewOf(names: string[]): string {
  const most = names.length > 4 ? 3 : 4;
  return formatList([...names.slice(0, most), ...(names.length > most ? [t("{count} more", { count: names.length - most })] : [])]);
}

/** Says where a stack is not complete. A blank cell can be a zero or a number that nobody knows. */
export function warnOfHoles(c: Ctx, P: Prepared, which: number[], areas: boolean): void {
  const known = (i: number) => which.filter((s) => P.series[s].values[i] !== null).length;
  const places = P.rows.flatMap((row, i) => (row >= 0 && known(i) > 0 && known(i) < which.length ? [i] : []));
  if (places.length === 0) return;
  const names = fewOf(places.map((i) => inFull(P, i)));
  c.warnings.push(areas ? t("A value is missing at {names}. The areas have a gap there.", { names }) : t("A value is missing at {names}. It counts as zero in the stack.", { names }));
}

export const hasNegative = (P: Prepared, which: number[]) => which.some((s) => P.series[s].values.some((v) => v !== null && v < 0));

/** True for the segment at the far end of its stack, the only one with a rounded end. */
export function isOuter(st: Stacked, later: number[], i: number, up: boolean): boolean {
  return !later.some((o) => {
    const size = st.to[o][i] - st.from[o][i];
    return size !== 0 && size > 0 === up;
  });
}

/** Finds the row that a note was put on: by its own id, or by its name as it stands in the table or on the page. */
export function findCategory(P: Pick<Prepared, "ids" | "categories" | "rows" | "xCol">, key: string): number {
  const plain = (word: string) => word.trim().toLowerCase();
  const k = plain(key);
  if (k === "") return -1;
  const own = P.ids.indexOf(key);
  if (own >= 0) return own;
  const words = P.xCol?.keys;
  return P.categories.findIndex((name, i) => plain(name) === k || (!!words && P.rows[i] >= 0 && plain(words[P.rows[i]]) === k));
}

/** The few bars that the headline is about. A bar whose note already says something needs no number on top. */
export function crowned(c: Ctx, P: Prepared, which: number[]): { s: number; i: number }[] {
  if (c.spec.labels !== "auto" || !c.spot?.keys) return [];
  const lit = which.flatMap((s) => P.ids.flatMap((id, i) => (P.series[s].values[i] !== null && inFocus(c, P.series[s].col.index, id) ? [{ s, i }] : [])));
  const noted = ({ s, i }: { s: number; i: number }) => c.spec.annotations.some((a) => a.kind === "point" && a.series === P.series[s].col.index && a.label.trim() !== "" && findCategory(P, a.category) === i);
  return lit.length > 3 ? [] : lit.filter((one) => !noted(one));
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
