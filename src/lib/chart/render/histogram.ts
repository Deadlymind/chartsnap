import { t } from "@/i18n";
import { formatValue, niceScale, niceStep, stepDecimals } from "../format";
import { divisor } from "../gaps";
import { parseNumber } from "../numbers";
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
  /** Each bar stands for one number: the faces of a die, half stars, marks from 1 to 6. */
  single: boolean;
}

const tidy = (v: number) => Number(v.toPrecision(12));

/** The widest step on which all the numbers lie: 1 for goals, 0.5 for half stars, 10 for rounded tens. 0 when there is none. */
function spacing(values: number[], min: number): number {
  for (let decimals = 0; decimals <= 4; decimals++) {
    const size = 10 ** decimals;
    if (values.every((v) => Math.abs(v * size - Math.round(v * size)) < 1e-6)) return tidy(values.reduce((all, v) => divisor(Math.round((v - min) * size), all), 0) / size || 1 / size);
  }
  return 0;
}

/** Sorts numbers into equal steps with round edges. */
export function binValues(values: number[], requested: number): Bins {
  const [min, max] = extent(values);
  const grid = spacing(values, min) || (min === max ? 1 : 0);
  // A few numbers that come back again and again are counted one by one. A bar from 5 to 6 would throw two of them together.
  const faces = grid > 0 ? Math.round((max - min) / grid) + 1 : 0;
  if (faces > 0 && (requested > 0 ? requested >= faces : faces <= 12)) {
    const counts = new Array<number>(faces).fill(0);
    for (const v of values) counts[Math.round((v - min) / grid)] += 1;
    return { edges: Array.from({ length: faces + 1 }, (_, i) => tidy(min + (i - 0.5) * grid)), counts, step: grid, single: true };
  }
  const k = requested > 0 ? requested : clamp(Math.ceil(Math.log2(values.length)) + 1, 5, 30);
  const step = niceStep((max - min) / k, values.every(Number.isInteger));
  const start = Math.floor(min / step + 1e-9) * step;
  // The highest value belongs into the last bar, unless that would make it stand for far more numbers than the others.
  const closed = step >= grid * 5 * (1 - 1e-9);
  const edges: number[] = [];
  for (let i = 0; i < 200; i++) {
    const e = tidy(start + i * step);
    edges.push(e);
    if (e > max || (closed && e === max && i > 0)) break;
  }
  const counts = new Array<number>(edges.length - 1).fill(0);
  for (const v of values) counts[Math.min(counts.length - 1, Math.floor((v - start) / step + 1e-9))] += 1;
  return { edges, counts, step, single: false };
}

/** How one number is distributed: a bar for each step, its height the count. */
export function drawHistogram(c: Ctx, P: Prepared): Bins | null {
  const { spec, fs } = c;
  const series = P.series[0];
  const values = series.values.filter((v): v is number => v !== null);
  if (values.length === 0) {
    emptyState(c, t("A histogram needs numbers, and “{name}” has none.", { name: series.name }));
    return null;
  }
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
  const gap = c.hair * 2;
  // Bars that carry all their numbers need neither grid nor scale.
  const roomy = bins.counts.every((count) => count === 0 || c.measure(String(count), fs, 600) <= Math.max(1, plot.w / k - gap) + gap);
  const bare = on && labelBars && roomy && spec.grid === "auto" && !spec.yTitle.trim();
  const yScale = niceScale(0, extent(bins.counts)[1], clamp(Math.round((plot.h - fs * 5) / (c.base * 3.4)), 2, 8), true);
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
  // Under a bar for one number stands that number, otherwise the borders between the bars have theirs.
  const places = bins.single ? bins.counts.map((_, i) => tidy(bins.edges[0] + (i + 0.5) * bins.step)) : bins.edges;
  for (const edge of places) {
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
    const last = i === k - 1 && extent(values)[1] === bins.edges[k];
    const range = { from: edgeText(bins.edges[i]), to: edgeText(bins.edges[i + 1]) };
    const hit = addHit(c, {
      title: bins.single ? edgeText(places[i]) : last ? t("{from} to {to}", range) : t("{from} to under {to}", range),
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
