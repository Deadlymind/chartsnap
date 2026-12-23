import { locale, plural, t } from "@/i18n";
import { stepDecimals } from "../format";
import { colorCount, isCategorical } from "../palettes";
import { chartTypeName, formatList, rowCount } from "../presentation";
import { el, truncate, type Measure } from "../svg";
import { SINGLE_SERIES, type ChartSpec, type Dataset } from "../types";
import { FONTS, fmtFull, inFull, makeCtx, prepare, type Prepared, type Scene, type Ctx } from "./context";
import { emptyState } from "./frame";
import { drawHeatmap } from "./heatmap";
import { drawHistogram } from "./histogram";
import { drawHorizontal } from "./horizontal";
import { drawMultiples } from "./multiples";
import { drawPie } from "./pie";
import { drawScatter } from "./scatter";
import { drawSlope } from "./slope";
import { drawVertical } from "./vertical";
import { drawWaterfall } from "./waterfall";

export { FONTS, inksOf } from "./context";
export type { Hit, Scene, ValueAxis } from "./context";
export type { Mark, Pt, Rect, Shape } from "./shapes";

const SORTABLE: readonly ChartSpec["type"][] = ["column", "bar", "pie", "donut", "combo"];

/** What somebody hears who cannot see the chart: its kind, its columns, and its two ends. */
function describe(c: Ctx, P: Prepared): string {
  const { spec } = c;
  if (spec.alt.trim()) return spec.alt.trim();
  const type = chartTypeName(spec.type);
  const text = t("{chart}. {series} by {category}, {rows}.", {
    chart: spec.title.trim() ? t("{type} “{title}”", { type, title: spec.title.trim() }) : type,
    series: formatList(P.series.map((s) => s.name)) || t("No series"),
    category: P.xName,
    rows: rowCount(P.categories.length),
  });
  const shown = P.series;
  interface Place {
    s: number;
    i: number;
    v: number;
  }
  let high: Place | null = null;
  let low: Place | null = null;
  for (let s = 0; s < shown.length; s++) {
    for (let i = 0; i < shown[s].values.length; i++) {
      const v = shown[s].values[i];
      if (v === null) continue;
      if (!high || v > high.v) high = { s, i, v };
      if (!low || v < low.v) low = { s, i, v };
    }
  }
  const name = (at: Place) =>
    `${inFull(P, at.i)}${shown.length > 1 ? `, ${shown[at.s].name}` : ""}: ${fmtFull(c, at.v, shown[at.s].col)}`;
  if (!high || !low || spec.type === "histogram") return text;
  return `${text} ${t("Highest: {high}. Lowest: {low}.", { high: name(high), low: name(low) })}`;
}

/** Names the cells that should be numbers and are none. The chart has a gap in their place. */
function warnOfWords(c: Ctx, P: Prepared): void {
  const { spec, ds } = c;
  const plotted = [...P.series.map((s) => s.col.index), ...(spec.type === "bubble" && spec.size !== null ? [spec.size] : [])];
  const odd = ds.unread.filter((cell) => plotted.includes(cell.col));
  if (odd.length === 0) return;
  const vars = { cell: truncate(odd[0].text, 24, 1, 400, (text) => text.length), column: ds.columns[odd[0].col].name };
  c.warnings.push(
    odd.length === 1
      ? t("“{cell}” in “{column}” is not a number, so the chart leaves it out.", vars)
      : plural(odd.length, "{count} cell is not a number and is left out, such as “{cell}” in “{column}”.", "{count} cells are not numbers and are left out, such as “{cell}” in “{column}”.", vars),
  );
}

function draw(c: Ctx, P: Prepared): Scene["table"] | null {
  const { type } = c.spec;
  if (c.ds.rowCount === 0) emptyState(c, c.ds.totalRows > 0 ? t("Every row is filtered out. Loosen the filters to see the chart.") : t("Paste or type some data to see your chart."));
  else if (P.series.length === 0) emptyState(c, t("Pick at least one number column to plot."));
  else if (P.series.every((s) => s.values.every((v) => v === null))) emptyState(c, t("These columns hold no numbers to plot."));
  else if (type === "pie" || type === "donut") drawPie(c, P);
  else if (type === "scatter" || type === "bubble") drawScatter(c, P);
  else if (type === "heatmap") drawHeatmap(c, P);
  else if (type === "bar") drawHorizontal(c, P);
  else if (type === "slope") drawSlope(c, P);
  else if (type === "waterfall") drawWaterfall(c, P);
  else if (type === "multiples") drawMultiples(c, P);
  else if (type === "histogram") {
    const bins = drawHistogram(c, P);
    if (!bins) return null;
    const { name, col } = P.series[0];
    if (bins.single) return { head: [name, t("Count")], rows: bins.counts.map((count, i) => [fmtFull(c, bins.edges[0] + (i + 0.5) * bins.step, col), String(count)]) };
    // Bin edges can be finer than the data (1.5 between whole numbers).
    const edge = { ...col, decimals: Math.max(col.decimals, stepDecimals(bins.step)) };
    return {
      head: [t("{name} (from)", { name }), t("to"), t("Count")],
      rows: bins.counts.map((count, i) => [fmtFull(c, bins.edges[i], edge), fmtFull(c, bins.edges[i + 1], edge), String(count)]),
    };
  } else drawVertical(c, P);
  return null;
}

/** Turns data and a chart spec into a complete SVG document tree plus hover data and a table view. */
export function buildScene(ds: Dataset, spec: ChartSpec, measure: Measure): Scene {
  const c = makeCtx(ds, spec, measure);
  const { type } = spec;
  const P = prepare(c, SORTABLE.includes(type));
  warnOfWords(c, P);
  const table = draw(c, P) ?? {
    head: [P.xName, ...P.series.map((s) => s.name)],
    rows: P.categories.map((_, i) => [inFull(P, i), ...P.series.map((s) => fmtFull(c, s.values[i], s.col))]),
  };

  const separate = isCategorical(spec) && !c.spot && !SINGLE_SERIES.includes(type) && type !== "heatmap" && type !== "slope";
  if (separate && P.series.length > colorCount(spec)) {
    c.warnings.push(t("This palette has {count} colours, so some repeat. Plot fewer series, or set colours by hand.", { count: colorCount(spec) }));
  }
  if ((type === "column" || type === "combo") && P.categories.length > 60) c.warnings.push(t("That is a lot of columns. A line chart reads better for long series."));

  const summary = describe(c, P);
  const svg = el(
    "svg",
    {
      xmlns: "http://www.w3.org/2000/svg",
      lang: locale(),
      "xml:lang": locale(),
      direction: "ltr",
      width: c.W,
      height: c.H,
      viewBox: `0 0 ${c.W} ${c.H}`,
      "font-family": (FONTS[spec.font] ?? FONTS.system).stack,
      style: "font-variant-numeric:tabular-nums",
      role: "img",
      "aria-label": spec.title.trim() || chartTypeName(type),
    },
    [
      { tag: "desc", attrs: {}, children: [], text: summary },
      ...(spec.transparent ? [] : [el("rect", { width: c.W, height: c.H, fill: c.ink.surface, "data-part": "paper" })]),
      ...c.out,
    ],
  );
  return { width: c.W, height: c.H, svg, hits: c.hits, marks: c.marks, axis: c.axis, title: c.title, notes: c.notes, plot: c.plot, dual: c.dual, trends: c.trends, series: P.series.map(({ col, name, color }) => ({ col: col.index, name, color })), warnings: c.warnings, table, summary };
}
