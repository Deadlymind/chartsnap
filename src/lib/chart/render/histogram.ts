import { t } from "@/i18n";
import { formatValue, niceScale, niceStep, stepDecimals } from "../format";
import { parseNumber } from "../parse";
import { extent } from "../stats";
import { el, truncate, type SvgNode } from "../svg";
import { annotate } from "./annotate";
import { gutter, onLines, valueAxis } from "./axis";
import { addHit, fmtTick, label, layer, toneOf, unitOf, NO_UNIT, type Ctx, type Prepared } from "./context";
import { emptyState, frame } from "./frame";
import { take } from "./placing";
import { bar, clamp, type Rect } from "./shapes";

export interface Bins {
  edges: number[];
  counts: number[];
  step: number;
}

/** Sorts numbers into equal steps with round edges. */
export function binValues(values: number[], requested: number): Bins {
  const [min, max] = extent(values);
  if (min === max) return { edges: [min - 0.5, min + 0.5], counts: [values.length], step: 0.5 };
  const k = requested > 0 ? requested : clamp(Math.ceil(Math.log2(values.length)) + 1, 5, 30);
  const step = niceStep((max - min) / k);
  const start = Math.floor(min / step + 1e-9) * step;
  const edges: number[] = [];
  for (let i = 0; i < 200; i++) {
    const e = Number((start + i * step).toPrecision(12));
    edges.push(e);
    if (e > max || (e === max && i > 0)) break;
  }
  const counts = new Array<number>(edges.length - 1).fill(0);
  for (const v of values) counts[Math.min(counts.length - 1, Math.floor((v - start) / step + 1e-9))] += 1;
  return { edges, counts, step };
}

/** How one number is distributed: a bar for each step, its height the count. */
export function drawHistogram(c: Ctx, P: Prepared): Bins | null {
  const { spec, fs } = c;
  const series = P.series[0];
  const values = series.values.filter((v): v is number => v !== null);
  if (values.length === 0) {
    emptyState(c, t('A histogram needs numbers, and "{name}" has none.', { name: series.name }));
    return null;
  }
  if (P.series.length > 1) c.warnings.push(t('A histogram shows one column. Using "{name}".', { name: series.name }));
  const fill = c.spot && c.spot.keys === null ? series.color : toneOf(c, P, 0, null);
  const fr = frame(c, { items: [{ label: series.name, color: fill, shape: "square" }], pos: spec.legend === "auto" ? "none" : spec.legend });
  const plot: Rect = { ...fr.plot };
  const bins = binValues(values, spec.bins);
  const k = bins.counts.length;
  const unit = unitOf(c, series.col);
  const nf = spec.number;
  const need = stepDecimals(bins.step);
  // A bin edge must not be rounded away by a fixed Decimals setting.
  const edgeNf = nf.decimals !== "auto" && (nf.compact === "on" || nf.decimals < need) ? { ...nf, decimals: "auto" as const } : nf;
  const edgeText = (v: number) => formatValue(v, edgeNf, { decimals: need, compact: nf.compact === "on", ...unit });

  const on = onLines(c);
  const yTitle = spec.yTitle.trim() || t("Count");
  const xTitle = spec.xTitle.trim() || series.name;
  const labelBars = spec.labels === "on" || (spec.labels === "auto" && k <= 14);
  const bare = on && labelBars && spec.grid === "auto" && !spec.yTitle.trim();
  const yScale = niceScale(0, extent(bins.counts)[1], clamp(Math.round((plot.h - fs * 5) / (c.base * 3.4)), 2, 8));
  if (yScale.step < 1) {
    yScale.step = 1;
    yScale.max = Math.max(1, Math.ceil(yScale.max));
    yScale.ticks = Array.from({ length: yScale.max + 1 }, (_, i) => i);
  }
  const yTicks = yScale.ticks.map((v) => (bare ? "" : fmtTick(c, v, yScale, NO_UNIT)));
  const left = bare ? 0 : gutter(c, yTicks, yTitle);
  const head = labelBars || on ? fs * 1.6 : fs * 0.6;
  plot.x += left;
  plot.w = Math.max(20, plot.w - left - (on ? 0 : fs * 1.6));
  plot.y += head;
  plot.h = Math.max(20, plot.h - head - fs * 2 - fs * 1.9);

  const x0 = bins.edges[0];
  const x1 = bins.edges[k];
  const px = (v: number) => plot.x + ((v - x0) / (x1 - x0)) * plot.w;
  const py = (v: number) => plot.y + plot.h - (v / yScale.max) * plot.h;
  c.plot = plot;

  const marks: SvgNode[] = [];
  const words: SvgNode[] = [];
  const targets: SvgNode[] = [];
  const showH = !bare && ["auto", "horizontal", "both"].includes(spec.grid);
  const axis = valueAxis(c, { frame: fr.plot, plot, scale: yScale, texts: yTicks, title: bare ? "" : yTitle, y: py, side: "left", lines: showH });
  const grid = [...axis.grid];
  const axes = [...axis.words];
  let lastRight = -Infinity;
  for (const edge of bins.edges) {
    const text = edgeText(edge);
    const w = c.measure(text, fs);
    const x = px(edge);
    if (spec.grid === "vertical" || spec.grid === "both") grid.push(el("line", { x1: x, y1: plot.y, x2: x, y2: plot.y + plot.h, stroke: c.ink.grid, "stroke-width": c.hair }));
    const at = clamp(x, fr.plot.x + w / 2, c.W - c.pad * 0.5 - w / 2);
    if (at - w / 2 > lastRight + fs * 0.6) {
      axes.push(label(c, text, at, plot.y + plot.h + fs * 1.4, { anchor: "middle" }));
      lastRight = at + w / 2;
    }
  }
  axes.push(label(c, truncate(xTitle, plot.w, fs, 400, c.measure), on ? plot.x + plot.w : plot.x + plot.w / 2, plot.y + plot.h + fs * 2 + fs * 1.1, { anchor: on ? "end" : "middle" }));

  const gap = c.hair * 2;
  bins.counts.forEach((count, i) => {
    const a = px(bins.edges[i]);
    const b = px(bins.edges[i + 1]);
    const y = py(count);
    const w = Math.max(1, b - a - gap);
    if (count > 0) {
      const box = { x: a + gap / 2, y, w, h: plot.y + plot.h - y };
      marks.push(bar(box.x, box.y, box.w, box.h, spec.round ? c.base * 0.2 : 0, "top", { fill }));
      c.marks.push({ key: `bin:${i}`, col: series.col.index, row: -1, fill, shape: { kind: "box", ...box }, tip: { x: (a + b) / 2, y } });
    }
    const text = String(count);
    if (labelBars && count > 0 && c.measure(text, fs, 600) <= w + gap) {
      words.push(label(c, text, (a + b) / 2, y - fs * 0.45, { anchor: "middle", weight: 600, fill: c.ink.ink }));
      take(c, text, (a + b) / 2, y - fs * 0.45, { anchor: "middle", weight: 600 });
    }
    const last = i === k - 1;
    const hit = addHit(c, {
      title: t(last ? "{from} to {to}" : "{from} to under {to}", { from: edgeText(bins.edges[i]), to: edgeText(bins.edges[i + 1]) }),
      rows: [{ label: t("Count"), value: text, color: fill }],
      guide: { x: a, y: plot.y, w: b - a, h: plot.h },
    });
    targets.push(el("rect", { x: a, y: plot.y, width: b - a, height: plot.h, fill: "#000000", "fill-opacity": 0, "data-h": hit, "data-hit": 1 }));
  });

  const notes = annotate(c, {
    plot,
    value: (v) => (v >= 0 && v <= yScale.max ? py(v) : null),
    fmtValue: (v) => String(v),
    xPos: (key) => {
      const v = parseNumber(key, c.ds.decimal)?.value ?? null;
      return v === null || v < x0 || v > x1 ? null : { c: px(v), lo: px(v), hi: px(v) };
    },
  });
  c.out.push(
    layer("frame", fr.nodes),
    layer("grid", [...grid, ...axes]),
    layer("marks", marks),
    // A range on a histogram covers bars that touch each other, so it lies on top of them.
    layer("words", [...notes.ranges, ...notes.lines, ...words, ...notes.over]),
    layer("targets", targets),
  );
  return bins;
}
