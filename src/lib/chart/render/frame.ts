import { balanceText, el, truncate, wrapText, type SvgNode } from "../svg";
import { layer, label, startsRTL, type Ctx } from "./context";
import type { Rect } from "./shapes";

/** The widest a name may be in a legend beside the chart, as a share of the room between the margins. */
export const SIDE_LEGEND = 0.26;

export interface LegendItem {
  label: string;
  color: string;
  shape: "square" | "line" | "dot";
  /** What the headline is about: printed in full ink. */
  strong?: boolean;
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
    return { width: w, node: el("line", { x1: x, y1: cy, x2: x + w, y2: cy, stroke: item.color, "stroke-width": c.lineW, "stroke-linecap": c.spec.round ? "round" : "butt" }) };
  }
  const s = size * 0.78;
  if (item.shape === "dot") return { width: s, node: el("circle", { cx: x + s / 2, cy, r: s / 2, fill: item.color }) };
  return { width: s, node: el("rect", { x, y: cy - s / 2, width: s, height: s, rx: c.spec.round ? s * 0.18 : undefined, fill: item.color }) };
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
  const heading = (lines: string[], text: string, size: number, weight: number, fill: string, baseline: number, leading: number) => {
    // Align an entire paragraph with its first strong character, including wrapped lines.
    const rtl = startsRTL(text);
    for (const line of lines) {
      nodes.push(label(c, line, rtl ? right : left, top + size * baseline, { size, weight, anchor: rtl ? "end" : "start", fill }));
      top += size * leading;
    }
  };

  const words = spec.title.trim() || spec.subtitle.trim();
  if (spec.rule && words) {
    nodes.push(el("rect", { x: left, y: top, width, height: base * 0.34, fill: ink.ink }));
    top += base * 1.15;
  }
  if (spec.title.trim()) {
    const size = base * 1.6 * spec.titleScale;
    const tight = spec.titleWeight >= 800;
    const from = top;
    const lines = balanceText(spec.title, width, size, spec.titleWeight, measure, 3);
    const [baseline, leading] = tight ? [0.78, 1.1] : [0.8, 1.22];
    heading(lines, spec.title, size, spec.titleWeight, ink.ink, baseline, leading);
    const last = Math.min(width, measure(lines[lines.length - 1] ?? "", size, spec.titleWeight));
    const foot = top - size * (leading - baseline - 0.09);
    c.title = { x: left, y: from, w: width, h: top - from, size, under: { x: startsRTL(spec.title) ? right - last : left, y: foot, w: last, h: size * 0.18 } };
    if (tight) top += size * 0.06;
  }
  if (spec.subtitle.trim()) {
    const size = base * 1.05;
    top += base * 0.15;
    heading(wrapText(spec.subtitle, width, size, 400, measure, 3), spec.subtitle, size, 400, ink.ink2, 0.82, 1.35);
  }
  if (words) top += base * 0.7;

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
    const name = (item: LegendItem, text: string, x: number, cy: number) => label(c, text, x, cy + size * 0.35, { size, weight: item.strong ? 700 : 400, fill: item.strong ? ink.ink : ink.ink2 });
    const weigh = (item: LegendItem, text: string) => measure(text, size, item.strong ? 700 : 400);
    if (legend.pos === "right") {
      const maxText = width * SIDE_LEGEND;
      const texts = items.map((it) => truncate(it.label, maxText, size, it.strong ? 700 : 400, measure));
      const colW = Math.max(...items.map((it, i) => keyWidth(it, size) + gapIn + weigh(it, texts[i])));
      const x = right - colW;
      const fit = Math.max(1, Math.floor((bottom - top) / rowH));
      items.slice(0, fit).forEach((it, i) => {
        const cy = top + rowH * (i + 0.5);
        const key = legendKey(c, it, x, cy, size);
        nodes.push(key.node, name(it, texts[i], x + key.width + gapIn, cy));
      });
      right -= colW + base * 1.4;
    } else {
      const texts = items.map((it) => truncate(it.label, width * 0.6, size, it.strong ? 700 : 400, measure));
      const widths = items.map((it, i) => keyWidth(it, size) + gapIn + weigh(it, texts[i]));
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
          nodes.push(key.node, name(items[i], texts[i], cx + key.width + gapIn, cy));
          cx += widths[i] + size * 1.3;
        }
      });
      if (legend.pos === "top") top += height + base * 0.5;
      else bottom -= height + base * 0.5;
    }
  }
  return { nodes, plot: { x: left, y: top, w: Math.max(10, right - left), h: Math.max(10, bottom - top) } };
}

/** Words in an empty frame, for a chart that has nothing to draw. */
export function emptyState(c: Ctx, message: string): void {
  const fr = frame(c, { items: [], pos: "none" });
  const { plot } = fr;
  const lines = wrapText(message, plot.w * 0.8, c.base * 1.05, 400, c.measure, 4);
  c.out.push(
    layer("frame", fr.nodes),
    layer("words", [
      el("rect", { x: plot.x, y: plot.y, width: plot.w, height: plot.h, fill: "none", stroke: c.ink.axis, "stroke-width": c.hair, "stroke-dasharray": `${c.base * 0.5} ${c.base * 0.4}` }),
      ...lines.map((line, i) => label(c, line, plot.x + plot.w / 2, plot.y + plot.h / 2 + (i - (lines.length - 1) / 2) * c.base * 1.5, { size: c.base * 1.05, anchor: "middle", fill: c.ink.ink2 })),
    ]),
  );
}

export const legendAt = (c: Ctx, count: number) => (c.spec.legend === "auto" ? (count > 1 ? "top" : "none") : c.spec.legend);
