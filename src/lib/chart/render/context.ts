import { t } from "@/i18n";
import { formatList } from "../presentation";
import { formatValue, stepDecimals, type Scale } from "../format";
import { parseNumber } from "../parse";
import { seriesColors } from "../palettes";
import { el, textEl, truncate, wrapText, type Measure, type SvgNode } from "../svg";
import type { ChartSpec, Column, ColumnType, Dataset, FontId } from "../types";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** What the tooltip shows for one hover target. */
export interface Hit {
  title: string;
  rows: { label: string; value: string; color?: string }[];
  /** A band (w > 0) or a vertical guide line (w = 0) to highlight, in chart pixels. */
  guide?: Rect;
}

export interface Scene {
  width: number;
  height: number;
  svg: SvgNode;
  hits: Hit[];
  warnings: string[];
  /** The plotted values as a table, for the accessible data view. */
  table: { head: string[]; rows: string[][] };
  summary: string;
}

export const FONTS: Record<FontId, { label: string; stack: string }> = {
  system: { label: "System sans", stack: 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif' },
  arial: { label: "Arial / Helvetica", stack: "Arial, Helvetica, sans-serif" },
  verdana: { label: "Verdana", stack: "Verdana, Geneva, sans-serif" },
  trebuchet: { label: "Trebuchet", stack: '"Trebuchet MS", "Lucida Grande", sans-serif' },
  georgia: { label: "Georgia", stack: 'Georgia, "Times New Roman", serif' },
  times: { label: "Times", stack: '"Times New Roman", Times, serif' },
  mono: { label: "Monospace", stack: 'ui-monospace, "Cascadia Mono", Consolas, Menlo, monospace' },
};

export interface Inks {
  surface: string;
  ink: string;
  ink2: string;
  grid: string;
  axis: string;
}

export const THEMES: Record<"light" | "dark", Inks> = {
  light: { surface: "#ffffff", ink: "#191919", ink2: "#666666", grid: "#e7e7e7", axis: "#c2c2c2" },
  dark: { surface: "#191919", ink: "#efefef", ink2: "#9c9c9c", grid: "#303030", axis: "#474747" },
};

export interface Ctx {
  spec: ChartSpec;
  ds: Dataset;
  W: number;
  H: number;
  /** Base font size; every other size, stroke and gap is a multiple of it, so charts reflow at any canvas size. */
  base: number;
  /** Axis and label font size. */
  fs: number;
  pad: number;
  hair: number;
  lineW: number;
  ink: Inks;
  measure: Measure;
  hits: Hit[];
  warnings: string[];
  /** Drawn in order, on top of the background. */
  out: SvgNode[];
}

export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function makeCtx(ds: Dataset, spec: ChartSpec, measure: Measure): Ctx {
  const W = clamp(Math.round(spec.width) || 960, 200, 4000);
  const H = clamp(Math.round(spec.height) || 600, 150, 4000);
  const base = clamp(Math.min(W, H * 1.7) / 62, 9, 34) * clamp(spec.textScale || 1, 0.6, 1.8);
  return {
    spec,
    ds,
    W,
    H,
    base,
    fs: base * 0.92,
    pad: Math.round(base * 1.9),
    hair: Math.max(1, base / 13),
    lineW: Math.max(1.5, base / 6),
    ink: THEMES[spec.theme] ?? THEMES.light,
    measure,
    hits: [],
    warnings: [],
    out: [],
  };
}

export interface LabelOptions {
  size?: number;
  weight?: number;
  fill?: string;
  anchor?: "start" | "middle" | "end";
  rotate?: number;
}

const startsRTL = (text: string) => /^[^\p{L}]*[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(text);

/** A text node. `y` is the baseline. */
export function label(c: Ctx, text: string, x: number, y: number, o: LabelOptions = {}): SvgNode {
  // SVG start/end anchors are logical. Preserve the chart's physical alignment.
  const rightToLeft = startsRTL(text);
  const anchor = !rightToLeft || o.anchor === "middle" ? o.anchor : o.anchor === "end" ? "start" : "end";
  return textEl(text, {
    direction: rightToLeft ? "rtl" : "ltr",
    "unicode-bidi": "isolate",
    x,
    y,
    "font-size": o.size ?? c.fs,
    "font-weight": o.weight && o.weight !== 400 ? o.weight : undefined,
    fill: o.fill ?? c.ink.ink2,
    "text-anchor": anchor && anchor !== "start" ? anchor : undefined,
    transform: o.rotate ? `rotate(${o.rotate} ${Math.round(x * 100) / 100} ${Math.round(y * 100) / 100})` : undefined,
  });
}

export function addHit(c: Ctx, hit: Hit): number {
  c.hits.push(hit);
  return c.hits.length - 1;
}

/* ------------------------------------------------------------------ data */

export interface PSeries {
  col: Column;
  name: string;
  color: string;
  values: (number | null)[];
}

export interface Prepared {
  xCol: Column | null;
  xName: string;
  categories: string[];
  xNum: (number | null)[];
  xKind: ColumnType | "index";
  series: PSeries[];
}

/** Resolves the chosen columns into category labels and coloured series, optionally sorted by value. */
export function prepare(c: Ctx, sortable: boolean): Prepared {
  const { ds, spec } = c;
  const xCol = spec.x !== null ? (ds.columns[spec.x] ?? null) : null;
  const cols = spec.series.map((i) => ds.columns[i]).filter((col): col is Column => !!col && col.type === "number" && col.index !== xCol?.index);
  let rows = Array.from({ length: ds.rowCount }, (_, i) => i);
  if (sortable && spec.sort !== "none" && cols.length > 0) {
    const total = (r: number) => cols.reduce((sum, col) => sum + (col.num[r] ?? 0), 0);
    const dir = spec.sort === "asc" ? 1 : -1;
    rows = [...rows].sort((a, b) => (total(a) - total(b)) * dir || a - b);
  }
  const colors = seriesColors(spec.palette, cols.length, spec.theme);
  return {
    xCol,
    xName: xCol ? xCol.name : t("Row"),
    categories: rows.map((r) => (xCol ? xCol.raw[r] || t("(blank)") : String(r + 1))),
    xNum: rows.map((r) => (xCol ? (xCol.type === "date" ? xCol.time[r] : xCol.type === "number" ? xCol.num[r] : null) : r + 1)),
    xKind: xCol ? xCol.type : "index",
    series: cols.map((col, i) => ({
      col,
      name: col.name,
      color: spec.colors[col.index] || colors[i],
      values: rows.map((r) => col.num[r]),
    })),
  };
}

/* ------------------------------------------------------------------ number formatting */

export interface Unit {
  prefix: string;
  suffix: string;
}

/** The unit to print with a column's values: the format's own, or else what was found in the data ($, %, €). */
export function unitOf(c: Ctx, col?: Column | null): Unit {
  const nf = c.spec.number;
  if (nf.prefix || nf.suffix) return { prefix: nf.prefix, suffix: nf.suffix };
  return col ? { prefix: col.prefix, suffix: col.suffix } : { prefix: "", suffix: "" };
}

/** The unit shared by every column, or none if they differ (an axis cannot show two). */
export function sharedUnit(c: Ctx, cols: Column[]): Unit {
  const units = cols.map((col) => unitOf(c, col));
  const first = units[0] ?? { prefix: "", suffix: "" };
  return units.every((u) => u.prefix === first.prefix && u.suffix === first.suffix) ? first : { prefix: "", suffix: "" };
}

/** Axis tick: decimals follow the tick step; large numbers shorten to 12k unless that is switched off. */
export function fmtTick(c: Ctx, v: number, scale: Scale, unit: Unit): string {
  const nf = c.spec.number;
  const compact = nf.compact === "on" || (nf.compact === "auto" && Math.max(Math.abs(scale.min), Math.abs(scale.max)) >= 10000);
  const need = stepDecimals(scale.step);
  // A tick label must equal its gridline, so a fixed Decimals setting that would round it (0.5 to "1", 1.5M to "2M") is not used on the axis.
  const tickNf = nf.decimals !== "auto" && (compact || nf.decimals < need) ? { ...nf, decimals: "auto" as const } : nf;
  return formatValue(v, tickNf, { decimals: need, compact, step: scale.step, ...unit });
}

/** Data label: at most two decimals, shortened only when the format asks for it. */
export function fmtData(c: Ctx, v: number, col: Column | null, unit?: Unit): string {
  return formatValue(v, c.spec.number, {
    decimals: Math.min(2, col?.decimals ?? 0),
    compact: c.spec.number.compact === "on",
    ...(unit ?? unitOf(c, col)),
  });
}

/** Label for a value the user typed (a reference line): keeps the decimals they typed, even on whole-number data. */
export function fmtTyped(c: Ctx, v: number, decimals: number, col: Column | null, unit: Unit): string {
  return formatValue(v, c.spec.number, { decimals: Math.max(Math.min(2, col?.decimals ?? 0), Math.min(4, decimals)), compact: c.spec.number.compact === "on", ...unit });
}

/** Tooltip and table value: full precision, never shortened. */
export function fmtFull(c: Ctx, v: number | null, col: Column | null, unit?: Unit): string {
  if (v === null) return "–";
  return formatValue(v, c.spec.number, { decimals: col?.decimals ?? 0, compact: false, ...(unit ?? unitOf(c, col)) });
}

/* ------------------------------------------------------------------ frame: title, subtitle, legend, source */

export interface LegendItem {
  label: string;
  color: string;
  shape: "square" | "line" | "dot";
}

export interface LegendRequest {
  items: LegendItem[];
  pos: "top" | "bottom" | "right" | "none";
}

export interface Frame {
  nodes: SvgNode[];
  plot: Rect;
}

function legendKey(c: Ctx, item: LegendItem, x: number, cy: number, size: number): { node: SvgNode; width: number } {
  if (item.shape === "line") {
    const w = size * 1.35;
    return {
      width: w,
      node: el("line", { x1: x, y1: cy, x2: x + w, y2: cy, stroke: item.color, "stroke-width": c.lineW, "stroke-linecap": "round" }),
    };
  }
  const s = size * 0.78;
  if (item.shape === "dot") return { width: s, node: el("circle", { cx: x + s / 2, cy, r: s / 2, fill: item.color }) };
  return { width: s, node: el("rect", { x, y: cy - s / 2, width: s, height: s, rx: s * 0.18, fill: item.color }) };
}

const keyWidth = (item: LegendItem, size: number) => (item.shape === "line" ? size * 1.35 : size * 0.78);

/** Lays out everything around the plot and returns the rectangle left for the chart itself. */
export function frame(c: Ctx, legend: LegendRequest): Frame {
  const { spec, base, pad, W, H, measure, ink } = c;
  const nodes: SvgNode[] = [];
  const left = pad;
  let right = W - pad;
  let top = pad;
  let bottom = H - pad;
  const width = right - left;
  // Align an entire paragraph with its first strong character, including wrapped lines.
  const heading = (text: string, size: number, weight: number, baseline: number, leading: number) => {
    const rtl = startsRTL(text);
    for (const line of wrapText(text, width, size, weight, measure, 3)) {
      nodes.push(label(c, line, rtl ? right : left, top + size * baseline, { size, weight, anchor: rtl ? "end" : "start", fill: weight === 700 ? ink.ink : ink.ink2 }));
      top += size * leading;
    }
  };

  if (spec.title.trim()) {
    const size = base * 1.6;
    heading(spec.title, size, 700, 0.8, 1.22);
  }
  if (spec.subtitle.trim()) {
    const size = base * 1.05;
    top += base * 0.15;
    heading(spec.subtitle, size, 400, 0.82, 1.35);
  }
  if (spec.title.trim() || spec.subtitle.trim()) top += base * 0.7;

  if (spec.source.trim()) {
    const size = base * 0.82;
    const lines = wrapText(spec.source, width, size, 400, measure, 2);
    bottom -= lines.length * size * 1.35;
    const rtl = startsRTL(spec.source);
    lines.forEach((line, i) => nodes.push(label(c, line, rtl ? right : left, bottom + size * 0.95 + i * size * 1.35, { size, anchor: rtl ? "end" : "start" })));
    bottom -= base * 0.6;
  }

  const items = legend.pos === "none" ? [] : legend.items;
  if (items.length > 0) {
    const size = c.fs;
    const gapIn = size * 0.45;
    const rowH = size * 1.65;
    if (legend.pos === "right") {
      const maxText = width * 0.26;
      const texts = items.map((it) => truncate(it.label, maxText, size, 400, measure));
      const colW = Math.max(...items.map((it, i) => keyWidth(it, size) + gapIn + measure(texts[i], size)));
      const x = right - colW;
      const fit = Math.max(1, Math.floor((bottom - top) / rowH));
      items.slice(0, fit).forEach((it, i) => {
        const cy = top + rowH * (i + 0.5);
        const key = legendKey(c, it, x, cy, size);
        nodes.push(key.node, label(c, texts[i], x + key.width + gapIn, cy + size * 0.35, { size }));
      });
      right -= colW + base * 1.4;
    } else {
      const texts = items.map((it) => truncate(it.label, width * 0.6, size, 400, measure));
      const widths = items.map((it, i) => keyWidth(it, size) + gapIn + measure(texts[i], size));
      const rows: number[][] = [[]];
      let x = 0;
      widths.forEach((w, i) => {
        if (x > 0 && x + w > width) {
          rows.push([]);
          x = 0;
        }
        rows[rows.length - 1].push(i);
        x += w + size * 1.3;
      });
      const height = rows.length * rowH;
      const y0 = legend.pos === "top" ? top : bottom - height;
      rows.forEach((row, r) => {
        let cx = left;
        const cy = y0 + rowH * (r + 0.5);
        for (const i of row) {
          const key = legendKey(c, items[i], cx, cy, size);
          nodes.push(key.node, label(c, texts[i], cx + key.width + gapIn, cy + size * 0.35, { size }));
          cx += widths[i] + size * 1.3;
        }
      });
      if (legend.pos === "top") top += height + base * 0.5;
      else bottom -= height + base * 0.5;
    }
  }
  return { nodes, plot: { x: left, y: top, w: Math.max(10, right - left), h: Math.max(10, bottom - top) } };
}

export function emptyState(c: Ctx, message: string): void {
  const fr = frame(c, { items: [], pos: "none" });
  c.out.push(el("g", {}, fr.nodes));
  const { plot } = fr;
  c.out.push(
    el("rect", { x: plot.x, y: plot.y, width: plot.w, height: plot.h, rx: c.base * 0.6, fill: "none", stroke: c.ink.grid, "stroke-width": c.hair, "stroke-dasharray": `${c.base * 0.5} ${c.base * 0.4}` }),
  );
  const lines = wrapText(t(message), plot.w * 0.8, c.base * 1.05, 400, c.measure, 3);
  lines.forEach((line, i) =>
    c.out.push(label(c, line, plot.x + plot.w / 2, plot.y + plot.h / 2 + (i - (lines.length - 1) / 2) * c.base * 1.5, { size: c.base * 1.05, anchor: "middle" })),
  );
}

/* ------------------------------------------------------------------ shapes */

const r2 = (v: number) => Math.round(v * 100) / 100;

/** A bar with a rounded data end and a square baseline end. */
export function bar(x: number, y: number, w: number, h: number, radius: number, end: "top" | "bottom" | "left" | "right" | "none", attrs: SvgNode["attrs"]): SvgNode {
  const r = Math.min(radius, w / 2, h / 2, end === "top" || end === "bottom" ? h : w);
  if (end === "none" || r < 0.6) return el("rect", { x, y, width: Math.max(0, w), height: Math.max(0, h), ...attrs });
  const [x0, y0, x1, y1] = [r2(x), r2(y), r2(x + w), r2(y + h)];
  const rr = r2(r);
  let d: string;
  if (end === "top") d = `M${x0} ${y1}V${r2(y + r)}a${rr} ${rr} 0 0 1 ${rr} ${-rr}H${r2(x + w - r)}a${rr} ${rr} 0 0 1 ${rr} ${rr}V${y1}Z`;
  else if (end === "bottom") d = `M${x0} ${y0}H${x1}V${r2(y + h - r)}a${rr} ${rr} 0 0 1 ${-rr} ${rr}H${r2(x + r)}a${rr} ${rr} 0 0 1 ${-rr} ${-rr}Z`;
  else if (end === "right") d = `M${x0} ${y0}H${r2(x + w - r)}a${rr} ${rr} 0 0 1 ${rr} ${rr}V${r2(y + h - r)}a${rr} ${rr} 0 0 1 ${-rr} ${rr}H${x0}Z`;
  else d = `M${x1} ${y0}V${y1}H${r2(x + r)}a${rr} ${rr} 0 0 1 ${-rr} ${-rr}V${r2(y + r)}a${rr} ${rr} 0 0 1 ${rr} ${-rr}Z`;
  return el("path", { d, ...attrs });
}

export interface Pt {
  x: number;
  y: number;
}

/** Path commands through the points: straight segments, or a monotone curve that never overshoots the data. */
export function curve(pts: Pt[], smooth: boolean, start: "M" | "L" = "M"): string {
  if (pts.length === 0) return "";
  const head = `${start}${r2(pts[0].x)} ${r2(pts[0].y)}`;
  const k = pts.length;
  const h: number[] = [];
  const d: number[] = [];
  for (let i = 0; i < k - 1; i++) {
    h[i] = pts[i + 1].x - pts[i].x;
    d[i] = h[i] === 0 ? 0 : (pts[i + 1].y - pts[i].y) / h[i];
  }
  const sameDirection = h.every((v) => v > 0) || h.every((v) => v < 0);
  if (!smooth || k < 3 || !sameDirection) return head + pts.slice(1).map((p) => `L${r2(p.x)} ${r2(p.y)}`).join("");
  const t: number[] = [d[0]];
  for (let i = 1; i < k - 1; i++) t[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  t[k - 1] = d[k - 2];
  for (let i = 0; i < k - 1; i++) {
    if (d[i] === 0) {
      t[i] = 0;
      t[i + 1] = 0;
      continue;
    }
    const a = t[i] / d[i];
    const b = t[i + 1] / d[i];
    const s = a * a + b * b;
    if (s > 9) {
      const tau = 3 / Math.sqrt(s);
      t[i] = tau * a * d[i];
      t[i + 1] = tau * b * d[i];
    }
  }
  let path = head;
  for (let i = 0; i < k - 1; i++) {
    const p = pts[i];
    const q = pts[i + 1];
    path += `C${r2(p.x + h[i] / 3)} ${r2(p.y + (t[i] * h[i]) / 3)} ${r2(q.x - h[i] / 3)} ${r2(q.y - (t[i + 1] * h[i]) / 3)} ${r2(q.x)} ${r2(q.y)}`;
  }
  return path;
}

/* ------------------------------------------------------------------ annotations */

export interface AnnotationMap {
  plot: Rect;
  /** True when the value axis runs left to right (horizontal bars). */
  horizontal?: boolean;
  /** Pixel position of a value on the value axis, or null when it is off the axis. */
  value?: (v: number) => number | null;
  fmtValue?: (v: number, decimals?: number) => string;
  /** Pixel centre and extent of a category (or a number on a numeric x axis). */
  xPos?: (key: string) => { c: number; lo: number; hi: number } | null;
  /** Pixel position of one data point. */
  point?: (category: string, series: number) => Pt | null;
}

export interface AnnotationLayers {
  ranges: SvgNode[];
  lines: SvgNode[];
  over: SvgNode[];
}

/** Reads a typed value the way the data is read, so "1,000" is a thousand in dot-decimal data and "1,5" is 1.5 in comma-decimal data. */
const toNumber = (s: string, style: "dot" | "comma") => parseNumber(s, style)?.value ?? null;

/** Draws reference lines, highlighted ranges, highlighted points and text notes. */
export function annotate(c: Ctx, m: AnnotationMap): AnnotationLayers {
  const layers: AnnotationLayers = { ranges: [], lines: [], over: [] };
  const { plot } = m;
  const fs = c.fs;
  const dash = `${r2(c.base * 0.5)} ${r2(c.base * 0.33)}`;
  const skipped: string[] = [];

  /** A line across the plot at a fixed vertical position, labelled at its right end. */
  const hLine = (y: number, text: string) => {
    layers.lines.push(el("line", { x1: plot.x, y1: y, x2: plot.x + plot.w, y2: y, stroke: c.ink.ink2, "stroke-width": c.hair * 1.5, "stroke-dasharray": dash }));
    if (text) {
      const above = y - fs * 1.5 > plot.y;
      layers.over.push(label(c, text, plot.x + plot.w - fs * 0.2, above ? y - fs * 0.45 : y + fs * 1.15, { anchor: "end", fill: c.ink.ink, weight: 600 }));
    }
  };
  const vLine = (x: number, text: string) => {
    layers.lines.push(el("line", { x1: x, y1: plot.y, x2: x, y2: plot.y + plot.h, stroke: c.ink.ink2, "stroke-width": c.hair * 1.5, "stroke-dasharray": dash }));
    if (text) {
      const fits = x + fs * 0.5 + c.measure(text, fs, 600) < plot.x + plot.w;
      layers.over.push(label(c, text, fits ? x + fs * 0.45 : x - fs * 0.45, plot.y + fs * 0.95, { anchor: fits ? "start" : "end", fill: c.ink.ink, weight: 600 }));
    }
  };
  const band = (lo: number, hi: number, alongX: boolean, text: string) => {
    const a = Math.min(lo, hi);
    const b = Math.max(lo, hi);
    const rect = alongX ? { x: a, y: plot.y, width: b - a, height: plot.h } : { x: plot.x, y: a, width: plot.w, height: b - a };
    layers.ranges.push(el("rect", { ...rect, fill: c.ink.ink, "fill-opacity": 0.07 }));
    if (text) layers.over.push(label(c, text, rect.x + fs * 0.4, rect.y + fs * 1.15, { fill: c.ink.ink, weight: 600 }));
  };

  for (const a of c.spec.annotations) {
    if (a.kind === "note") {
      if (!a.text.trim()) continue;
      const x = plot.x + (clamp(a.x, 0, 100) / 100) * plot.w;
      const y = plot.y + (clamp(a.y, 0, 100) / 100) * plot.h;
      const maxW = Math.max(c.base * 6, Math.min(c.base * 17, plot.x + plot.w - x));
      wrapText(a.text, maxW, fs, 400, c.measure, 5).forEach((line, i) => layers.over.push(label(c, line, x, y + fs * 0.9 + i * fs * 1.3, { fill: c.ink.ink })));
      continue;
    }
    if (a.kind === "point") {
      const p = m.point?.(a.category, a.series) ?? null;
      if (!p) {
        if (a.category.trim()) skipped.push(a.label || a.category);
        continue;
      }
      const r = c.base * 0.62;
      layers.over.push(el("circle", { cx: p.x, cy: p.y, r, fill: "none", stroke: c.ink.ink, "stroke-width": c.hair * 1.6 }));
      if (a.label.trim()) {
        const w = c.measure(a.label, fs, 600);
        const above = p.y - r - fs * 1.6 > plot.y;
        const x = clamp(p.x, plot.x + w / 2, Math.max(plot.x + w / 2, plot.x + plot.w - w / 2));
        layers.over.push(label(c, a.label, x, above ? p.y - r - fs * 0.5 : p.y + r + fs * 1.2, { anchor: "middle", fill: c.ink.ink, weight: 600 }));
      }
      continue;
    }
    const onValue = a.axis === "value";
    // On horizontal bars the value axis runs along x, so the roles of the two line helpers swap.
    const along = onValue === !!m.horizontal;
    if (a.kind === "line") {
      let pos: number | null = null;
      let text = a.label.trim();
      if (onValue) {
        const typed = parseNumber(a.value, c.ds.decimal);
        const v = typed ? typed.value : null;
        pos = v === null ? null : (m.value?.(v) ?? null);
        if (typed && m.fmtValue) text = text ? `${text} ${m.fmtValue(typed.value, typed.decimals)}` : m.fmtValue(typed.value, typed.decimals);
      } else pos = m.xPos?.(a.value)?.c ?? null;
      if (pos === null) {
        if (a.value.trim()) skipped.push(a.label || a.value);
        continue;
      }
      if (along) vLine(pos, text);
      else hLine(pos, text);
    } else {
      let lo: number | null = null;
      let hi: number | null = null;
      if (onValue) {
        const v0 = toNumber(a.from, c.ds.decimal);
        const v1 = toNumber(a.to, c.ds.decimal);
        lo = v0 === null ? null : (m.value?.(v0) ?? null);
        hi = v1 === null ? null : (m.value?.(v1) ?? null);
      } else {
        const p0 = m.xPos?.(a.from);
        const p1 = m.xPos?.(a.to);
        if (p0 && p1) {
          lo = Math.min(p0.lo, p1.lo);
          hi = Math.max(p0.hi, p1.hi);
        }
      }
      if (lo === null || hi === null) {
        if (a.from.trim() || a.to.trim()) skipped.push(a.label || t("{from} to {to}", { from: a.from, to: a.to }));
        continue;
      }
      band(lo, hi, along, a.label.trim());
    }
  }
  if (skipped.length > 0) c.warnings.push(t("Annotation not shown because its position is not on the chart: {labels}.", { labels: formatList(skipped) }));
  return layers;
}

/** Tick label for a scale with a unit, convenience for the chart families. */
export const tickLabels = (c: Ctx, scale: Scale, unit: Unit) => scale.ticks.map((v) => fmtTick(c, v, scale, unit));
