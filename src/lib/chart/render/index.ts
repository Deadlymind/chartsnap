import { locale, t } from "@/i18n";
import { rowCount } from "../presentation";
import { stepDecimals } from "../format";
import { getPalette } from "../palettes";
import { el, type Measure } from "../svg";
import { CHART_TYPES, type ChartSpec, type Dataset } from "../types";
import { drawHorizontal, drawVertical } from "./cartesian";
import { FONTS, emptyState, fmtFull, makeCtx, prepare, type Scene } from "./context";
import { drawHeatmap, drawHistogram, drawPie, drawScatter } from "./others";

export { FONTS, THEMES } from "./context";
export type { Hit, Scene } from "./context";

/** Turns data and a chart spec into a complete SVG document tree plus hover data and a table view. */
export function buildScene(ds: Dataset, spec: ChartSpec, measure: Measure): Scene {
  const c = makeCtx(ds, spec, measure);
  const type = spec.type;
  const sortable = type === "column" || type === "bar" || type === "pie" || type === "donut" || type === "combo";
  const P = prepare(c, sortable);

  let table = {
    head: [P.xName, ...P.series.map((s) => s.name)],
    rows: P.categories.map((cat, i) => [cat, ...P.series.map((s) => fmtFull(c, s.values[i], s.col))]),
  };

  if (ds.rowCount === 0) emptyState(c, ds.totalRows > 0 ? "Every row is filtered out. Loosen the filters to see the chart." : "Paste or type some data to see your chart.");
  else if (P.series.length === 0) emptyState(c, "Pick at least one number column to plot.");
  else if (type === "pie" || type === "donut") drawPie(c, P);
  else if (type === "scatter" || type === "bubble") drawScatter(c, P);
  else if (type === "histogram") {
    const bins = drawHistogram(c, P);
    if (bins) {
      // Bin edges can be finer than the data (1.5 between whole numbers).
      const edgeCol = { ...P.series[0].col, decimals: Math.max(P.series[0].col.decimals, stepDecimals(bins.step)) };
      table = {
        head: [t("{name} (from)", { name: P.series[0].name }), t("to"), t("Count")],
        rows: bins.counts.map((count, i) => [fmtFull(c, bins.edges[i], edgeCol), fmtFull(c, bins.edges[i + 1], edgeCol), String(count)]),
      };
    }
  } else if (type === "heatmap") drawHeatmap(c, P);
  else if (type === "bar") drawHorizontal(c, P);
  else drawVertical(c, P);

  const palette = getPalette(spec.palette);
  const cycles = palette.kind === "categorical" && type !== "heatmap" && type !== "histogram" && type !== "pie" && type !== "donut";
  if (cycles && P.series.length > palette.colors.length) {
    c.warnings.push(t(`This palette has ${palette.colors.length} colours, so some repeat. Plot fewer series, or set colours by hand.`));
  }
  if ((type === "column" || type === "combo") && P.categories.length > 60) c.warnings.push(t("That is a lot of columns. A line chart reads better for long series."));

  const typeLabel = CHART_TYPES.find((t) => t.id === type)?.label ?? "Chart";
  const chart = t("{type} chart", { type: t(typeLabel) });
  const summary = t("{chart}. {series} by {category}, {rows}.", {
    chart: spec.title.trim() ? `${chart}: ${spec.title.trim()}` : chart,
    series: P.series.map((s) => s.name).join(", ") || t("No series"),
    category: P.xName,
    rows: rowCount(P.categories.length),
  });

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
      role: "img",
      "aria-label": spec.title.trim() || chart,
    },
    [
      { tag: "desc", attrs: {}, children: [], text: summary },
      ...(spec.transparent ? [] : [el("rect", { width: c.W, height: c.H, fill: c.ink.surface })]),
      ...c.out,
    ],
  );
  return { width: c.W, height: c.H, svg, hits: c.hits, warnings: c.warnings, table, summary };
}
