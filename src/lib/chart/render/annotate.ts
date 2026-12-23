import { t } from "@/i18n";
import { parseNumber, type ParsedNumber } from "../numbers";
import { formatList } from "../presentation";
import { el, truncate, wrapText, type SvgNode } from "../svg";
import type { ChartSpec } from "../types";
import { label, type Ctx } from "./context";
import { clearest, flag } from "./placing";
import { clamp, r2, type Pt, type Rect } from "./shapes";

/** How the marks of one chart are found again, for everything that points at them. */
export interface AnnotationMap {
  plot: Rect;
  /** True when the value axis runs left to right (horizontal bars). */
  horizontal?: boolean;
  /** Pixel position of a value, or null when it is off the axis. 0 is the main axis, 1 the one of the lines at the right. */
  value?: (v: number, axis?: number) => number | null;
  fmtValue?: (v: number, decimals?: number, axis?: number) => string;
  /** The axis that a typed value is meant for, by its unit. */
  axisOf?: (typed: ParsedNumber) => number;
  /** Pixel centre and extent of a category (or a number on a numeric x axis). */
  xPos?: (key: string) => { c: number; lo: number; hi: number } | null;
  /** Pixel position of one data point. `bar` marks the end of a bar, which needs no ring. */
  point?: (category: string, series: number) => (Pt & { bar?: boolean; below?: boolean }) | null;
  /** Average of a series over a stretch, and where that stretch starts and ends. */
  mean?: (from: string, to: string, series: number) => { value: number; lo: number; hi: number; axis?: number } | null;
}

export interface AnnotationLayers {
  ranges: SvgNode[];
  lines: SvgNode[];
  over: SvgNode[];
}

/** True when lines run across the bars at a value. They pass close to the ends of the bars, so the numbers move to the feet. */
export const hasLevels = (spec: ChartSpec) => spec.annotations.some((a) => a.kind === "mean" || (a.kind === "line" && a.axis === "value"));

/** Draws reference lines, averages, highlighted ranges, highlighted points and text notes. */
export function annotate(c: Ctx, m: AnnotationMap): AnnotationLayers {
  const layers: AnnotationLayers = { ranges: [], lines: [], over: [] };
  const { plot } = m;
  const fs = c.fs;
  const bold = { fill: c.ink.ink, weight: 600 };
  const boxH = fs * 1.35;
  const dash = `${r2(c.base * 0.5)} ${r2(c.base * 0.33)}`;
  const skipped: string[] = [];
  const widthOf = (text: string) => c.measure(text, fs, 600);

  /** Words beside a horizontal line: just above or below it, wherever the marks leave room. */
  const besideRow = (y: number, x0: number, x1: number, text: string, fromEnd: boolean) => {
    const w = widthOf(text);
    const room = Math.max(0, x1 - x0 - w);
    const steps = 12;
    const spots = Array.from({ length: steps + 1 }, (_, i) => x0 + (room * (fromEnd ? steps - i : i)) / steps);
    const above = y - boxH - fs * 0.12;
    // On the line, or higher where bars or numbers reach over it. Below it only when nothing else is free.
    const boxes = [
      ...[0, 0.4, 0.8, 1.2, 1.6, 2, 2.4].map((lift) => above - fs * lift).filter((top) => top > plot.y - fs * 1.4).flatMap((top) => spots.map((x) => ({ x, y: top, w, h: boxH }))),
      ...spots.map((x) => ({ x, y: y + fs * 0.15, w, h: boxH })),
    ];
    layers.over.push(...flag(c, text, clearest(c, boxes, 0.002), bold));
  };
  const besideColumn = (x: number, y0: number, y1: number, text: string) => {
    const w = widthOf(text);
    const room = Math.max(0, y1 - y0 - boxH);
    const steps = 10;
    const boxes = Array.from({ length: steps + 1 }, (_, i) => y0 + (room * i) / steps).flatMap((y) => {
      const right = { x: x + fs * 0.45, y, w, h: boxH };
      const left = { x: x - fs * 0.45 - w, y, w, h: boxH };
      return right.x + w <= c.W - c.pad * 0.4 ? [right, left] : [left];
    });
    layers.over.push(...flag(c, text, clearest(c, boxes), bold));
  };
  const line = (x1: number, y1: number, x2: number, y2: number, solid = false) => {
    c.paths.push([{ x: x1, y: y1 }, { x: x2, y: y2 }]);
    layers.lines.push(el("line", { x1, y1, x2, y2, stroke: c.ink.ink, "stroke-width": c.hair * (solid ? 2 : 1.5), "stroke-dasharray": solid ? undefined : dash }));
  };

  for (const a of c.spec.annotations) {
    if (a.kind === "note") {
      if (!a.text.trim()) continue;
      const x = plot.x + (clamp(a.x, 0, 100) / 100) * plot.w;
      const y = plot.y + (clamp(a.y, 0, 100) / 100) * plot.h;
      const maxW = Math.max(c.base * 6, Math.min(c.base * 17, plot.x + plot.w - x));
      const lines = wrapText(a.text, maxW, fs, 400, c.measure, 5);
      const w = Math.max(...lines.map((text) => c.measure(text, fs)));
      const box = { x, y, w, h: lines.length * fs * 1.3 };
      if (!c.spec.transparent) layers.over.push(el("rect", { x: box.x - fs * 0.25, y: box.y - fs * 0.1, width: box.w + fs * 0.5, height: box.h + fs * 0.2, fill: c.ink.surface, "fill-opacity": 0.88 }));
      lines.forEach((text, i) => layers.over.push(label(c, text, x, y + fs * 0.95 + i * fs * 1.3, { fill: c.ink.ink })));
      c.notes.push({ id: a.id, ...box });
      c.taken.push(box);
      continue;
    }
    if (a.kind === "mean") {
      const at = m.mean?.(a.from, a.to, a.series) ?? null;
      const pos = at ? (m.value?.(at.value, at.axis) ?? null) : null;
      if (!at || pos === null) {
        if (!a.told) skipped.push(a.label || t("{from} to {to}", { from: a.from, to: a.to }));
        continue;
      }
      if (m.horizontal) {
        line(pos, at.lo, pos, at.hi, true);
        if (a.label.trim()) besideColumn(pos, at.lo, at.hi, a.label.trim());
      } else {
        line(at.lo, pos, at.hi, pos, true);
        if (a.label.trim()) besideRow(pos, at.lo, at.hi, a.label.trim(), false);
      }
      continue;
    }
    if (a.kind === "point") {
      const p = m.point?.(a.category, a.series) ?? null;
      if (!p) {
        if (a.category.trim() && !a.told) skipped.push(a.label || a.category);
        continue;
      }
      const r = p.bar ? fs * 0.1 : c.base * 0.62;
      if (!p.bar) layers.over.push(el("circle", { cx: p.x, cy: p.y, r, fill: "none", stroke: c.ink.ink, "stroke-width": c.hair * 1.6 }));
      if (a.label.trim()) {
        const text = truncate(a.label, plot.w * 0.6, fs, 600, c.measure);
        const w = widthOf(text);
        const x = clamp(p.x - w / 2, plot.x, Math.max(plot.x, plot.x + plot.w - w));
        const up = { x, y: p.y - r - boxH - fs * 0.1, w, h: boxH };
        const down = { x, y: p.y + r + fs * 0.1, w, h: boxH };
        const lift = { ...up, y: up.y - fs * 1.25 };
        const boxes = p.bar
          ? p.below ? [down, { ...down, y: down.y + fs * 1.25 }] : [up, lift]
          : [up, down, { ...up, x: p.x + r + fs * 0.3, y: p.y - boxH / 2 }, { ...up, x: p.x - r - fs * 0.3 - w, y: p.y - boxH / 2 }, lift];
        layers.over.push(...flag(c, text, clearest(c, boxes), bold));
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
        // "1,000" is a thousand in a table with decimal points, and "1,5" is one and a half in one with commas.
        const typed = parseNumber(a.value, c.ds.decimal);
        const axis = typed ? m.axisOf?.(typed) : undefined;
        pos = typed ? (m.value?.(typed.value, axis) ?? null) : null;
        const value = typed && m.fmtValue ? m.fmtValue(typed.value, typed.decimals, axis) : "";
        text = [text, value].filter((part) => part !== "").join(" ");
      } else pos = m.xPos?.(a.value)?.c ?? null;
      if (pos === null) {
        if (a.value.trim()) skipped.push(a.label || a.value);
        continue;
      }
      if (along) {
        line(pos, plot.y, pos, plot.y + plot.h);
        if (text) besideColumn(pos, plot.y, plot.y + plot.h, text);
      } else {
        line(plot.x, pos, plot.x + plot.w, pos);
        if (text) besideRow(pos, plot.x, plot.x + plot.w, text, true);
      }
      continue;
    }
    let lo: number | null = null;
    let hi: number | null = null;
    if (onValue) {
      const ends = [a.from, a.to].map((text) => parseNumber(text, c.ds.decimal));
      const axis = ends.reduce((most, typed) => Math.max(most, typed ? (m.axisOf?.(typed) ?? 0) : 0), 0);
      [lo, hi] = ends.map((typed) => (typed ? (m.value?.(typed.value, axis) ?? null) : null));
    } else {
      const p0 = m.xPos?.(a.from);
      const p1 = m.xPos?.(a.to);
      if (p0 && p1) {
        lo = Math.min(p0.lo, p1.lo);
        hi = Math.max(p0.hi, p1.hi);
      }
    }
    if (lo === null || hi === null) {
      if ((a.from.trim() || a.to.trim()) && !a.told) skipped.push(a.label || t("{from} to {to}", { from: a.from, to: a.to }));
      continue;
    }
    const start = Math.min(lo, hi);
    const length = Math.abs(hi - lo);
    const rect = along ? { x: start, y: plot.y, w: length, h: plot.h } : { x: plot.x, y: start, w: plot.w, h: length };
    layers.ranges.push(el("rect", { x: rect.x, y: rect.y, width: rect.w, height: rect.h, fill: c.ink.ink, "fill-opacity": 0.07 }));
    if (a.label.trim()) {
      const w = widthOf(a.label.trim());
      const boxes = [rect.x + fs * 0.35, rect.x + rect.w - w - fs * 0.35].flatMap((x) => [rect.y + fs * 0.2, rect.y + rect.h - boxH - fs * 0.2].map((y) => ({ x: clamp(x, plot.x, plot.x + plot.w - w), y, w, h: boxH })));
      layers.over.push(...flag(c, a.label.trim(), clearest(c, boxes), bold));
    }
  }
  if (skipped.length > 0) c.warnings.push(t("Annotation not shown because its position is not on the chart: {labels}.", { labels: formatList(skipped) }));
  return layers;
}
