import { el, type SvgNode } from "../svg";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Pt {
  x: number;
  y: number;
}

/**
 * The outline of one mark, kept next to the drawing. The transitions between chart types are made
 * from these, and so are the grips for pulling a bar.
 */
export type Shape =
  | ({ kind: "box" } & Rect)
  /** A stretch of a line, `width` thick. */
  | { kind: "strip"; pts: Pt[]; width: number }
  /** A stretch of an area: along the top, back along the bottom. */
  | { kind: "slab"; top: Pt[]; low: Pt[] }
  | { kind: "disc"; x: number; y: number; r: number }
  | { kind: "slice"; x: number; y: number; r0: number; r1: number; a0: number; a1: number };

export interface Mark {
  /** Column and row in the data, so the same value is recognised in the next drawing. */
  key: string;
  col: number;
  row: number;
  fill: string;
  shape: Shape;
  /** Where the value itself sits: the top of a bar, the point on a line. */
  tip: Pt;
}

export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Two decimals are enough for a path. */
export const r2 = (v: number) => Math.round(v * 100) / 100;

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

/** Which of many rows have their name printed: every so many of them, and always the ones that matter. */
export function namedRows(n: number, every: number, matters: (i: number) => boolean): number[] {
  const out: number[] = [];
  const free = (i: number) => out.every((other) => Math.abs(other - i) >= every);
  if (every > 1) for (let i = 0; i < n; i++) if (matters(i) && free(i)) out.push(i);
  for (let i = 0; i < n; i += every) if (every === 1 || free(i)) out.push(i);
  return out;
}

/** The parts of a path that lie between two heights. */
export function within(pts: Pt[], top: number, bottom: number): Pt[][] {
  const out: Pt[][] = [];
  let part: Pt[] = [];
  const inside = (p: Pt) => p.y >= top - 1e-6 && p.y <= bottom + 1e-6;
  const at = (p: Pt, q: Pt, y: number): Pt => ({ x: p.x + ((q.x - p.x) * (y - p.y)) / (q.y - p.y), y });
  const close = () => {
    if (part.length > 1) out.push(part);
    part = [];
  };
  pts.forEach((q, i) => {
    const p = pts[i - 1];
    if (p && p.y !== q.y) {
      // Where the way from p to q comes in, and where it leaves again.
      const cuts = [top, bottom].filter((y) => (p.y < y && q.y > y) || (p.y > y && q.y < y)).map((y) => at(p, q, y));
      if (cuts.length === 2 && p.y > q.y) cuts.reverse();
      for (const cut of cuts) {
        part.push(cut);
        if (part.length > 1 && !(cuts.length === 2 && cut === cuts[0])) close();
      }
    }
    if (inside(q)) part.push(q);
    else close();
  });
  close();
  return out;
}

/** The same path with only its two ends, when everything between lies on the straight line. */
export function straightened(pts: Pt[]): Pt[] {
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts[pts.length - 1]];
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  return length > 0 && pts.every((p) => Math.abs((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / length < 0.3) ? [a, b] : pts;
}

/** Moves labels apart along one axis: each stays as close to its place as the gap allows. */
export function spread(places: number[], gap: number, low: number, high: number): number[] {
  const order = places.map((_, i) => i).sort((a, b) => places[a] - places[b] || a - b);
  const out = order.map((i) => Math.max(low, places[i]));
  for (let k = 1; k < out.length; k++) out[k] = Math.max(out[k], out[k - 1] + gap);
  for (let k = out.length - 1; k >= 0; k--) out[k] = Math.min(out[k], high - (out.length - 1 - k) * gap);
  const back = new Array<number>(places.length);
  order.forEach((i, k) => (back[i] = out[k]));
  return back;
}
