/** Where dates, months and weeks stand. A month without a row is a gap on the chart, and its neighbours stay apart. */
import { plural, t } from "@/i18n";
import { placesOf } from "../calendar";
import { gridOf, stepsOf } from "../gaps";
import type { Ctx, Prepared } from "./context";

/** Leaves an empty place for every date, month, week or year that the table has no row for. */
export function withGaps(P: Prepared): Prepared {
  const n = P.categories.length;
  const grid = P.xKind === "date" && P.xNum.every((time) => time !== null) ? gridOf(P.xNum as number[]) : null;
  const words = P.xCol?.keys ?? P.xCol?.raw;
  const at = P.xKind === "date" ? (grid?.at ?? null) : words && P.xKind !== "index" ? stepsOf(P.rows.map((row) => words[row])) : null;
  if (!at || n < 3 || at[n - 1] === n - 1) return P;
  const from = new Map(at.map((place, i) => [place, i]));
  const pick = <T,>(list: T[], empty: (place: number) => T) =>
    Array.from({ length: at[n - 1] + 1 }, (_, place) => {
      const i = from.get(place);
      return i === undefined ? empty(place) : list[i];
    });
  const figures = P.categories.every((name) => /^\d[\d\s./:TZ+-]*$/.test(name.trim()));
  const year = P.xKind === "number" ? (place: number) => Number(P.categories[0]) + (place * (Number(P.categories[1]) - Number(P.categories[0]))) / at[1] : null;
  // A date in figures is printed by the chart. The words of a table are its own, and their gaps stay without a name.
  const name = (place: number) => (year ? String(year(place)) : grid && figures ? new Date(grid.time(place)).toISOString().slice(0, 16).replace("T", " ") : "");
  return {
    ...P,
    categories: pick(P.categories, name),
    ids: pick(P.ids, (place) => `\u0000${place}`),
    rows: pick(P.rows, () => -1),
    xNum: pick(P.xNum, (place) => (grid ? grid.time(place) : year ? year(place) : null)),
    series: P.series.map((series) => ({ ...series, values: pick(series.values, () => null) })),
  };
}

/** The longest step between two dates against the shortest. */
export function unevenness(times: number[]): number {
  const sorted = [...times].sort((a, b) => a - b);
  const steps = sorted.slice(1).map((time, i) => time - sorted[i]).filter((step) => step > 0);
  return steps.length < 2 ? 1 : Math.max(...steps) / Math.min(...steps);
}

function reorder(P: Prepared, order: number[]): Prepared {
  const pick = <T,>(list: T[]) => order.map((i) => list[i]);
  return { ...P, categories: pick(P.categories), ids: pick(P.ids), rows: pick(P.rows), xNum: pick(P.xNum), series: P.series.map((s) => ({ ...s, values: pick(s.values) })) };
}

/** Columns stand side by side. Where a month has no row, an empty place says so. */
export function sideBySide(c: Ctx, P: Prepared): Prepared {
  const { spec } = c;
  if (spec.sort !== "none" || spec.xScale === "even") return P;
  const spaced = withGaps(P);
  if (spaced !== P || P.xKind !== "date" || P.xNum.some((time) => time === null)) return spaced;
  const times = P.xNum as number[];
  const steps = times.slice(1).map((time, i) => Math.sign(time - times[i]));
  if (steps.includes(1) && steps.includes(-1)) c.warnings.push(t("The dates are not in order. Sort the table by “{name}” to put them right.", { name: P.xName }));
  else if (times.length > 2 && !steps.includes(0) && !gridOf(times) && unevenness(times) >= 2) c.warnings.push(t("These dates are not evenly spaced. A line chart shows the true distances."));
  return P;
}

/** Lines and areas space their points by date, number or month, and go from the first to the last. */
export function alongX(c: Ctx, P: Prepared): { P: Prepared; xs: number[] | null } {
  const even = c.spec.xScale === "even";
  if (P.xKind === "text") {
    const words = P.xCol?.keys ?? P.xCol?.raw;
    const places = even || !words ? null : placesOf(P.rows.map((row) => words[row]));
    return { P, xs: places };
  }
  if (P.xKind === "index" || (P.xKind === "number" && even)) return { P, xs: null };
  const known = P.xNum.flatMap((x, i) => (x === null ? [] : [i]));
  if (known.length < 2 || known.every((i) => P.xNum[i] === P.xNum[known[0]])) return { P, xs: null };
  // A row without a date has no place on the axis. Nobody misses one that has no number either.
  const lost = P.xNum.filter((x, i) => x === null && P.series.some((series) => series.values[i] !== null)).length;
  if (lost > 0) {
    const name = P.xName;
    c.warnings.push(
      P.xKind === "date"
        ? plural(lost, "{count} row has no date in “{name}” and is left out.", "{count} rows have no date in “{name}” and are left out.", { name })
        : plural(lost, "{count} row has no number in “{name}” and is left out.", "{count} rows have no number in “{name}” and are left out.", { name }),
    );
  }
  const placed = reorder(P, known.sort((a, b) => (P.xNum[a] as number) - (P.xNum[b] as number) || a - b));
  return { P: placed, xs: even ? null : (placed.xNum as number[]) };
}
