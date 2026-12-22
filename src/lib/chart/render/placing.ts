import { el, type SvgNode } from "../svg";
import { label, type Ctx, type LabelOptions } from "./context";
import type { Mark, Pt, Rect } from "./shapes";

/** The area that two boxes share. */
export const overlap = (a: Rect, b: Rect) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/** True when the straight line from p to q passes through the box. */
function crosses(box: Rect, p: Pt, q: Pt): boolean {
  let from = 0;
  let to = 1;
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  for (const [d, start, lo, hi] of [
    [dx, p.x, box.x, box.x + box.w],
    [dy, p.y, box.y, box.y + box.h],
  ]) {
    if (d === 0) {
      if (start < lo || start > hi) return false;
      continue;
    }
    const a = (lo - start) / d;
    const b = (hi - start) / d;
    from = Math.max(from, Math.min(a, b));
    to = Math.min(to, Math.max(a, b));
    if (from > to) return false;
  }
  return true;
}

/** True when a line through all the points passes through the box. */
export function meets(box: Rect, pts: Pt[]): boolean {
  for (let i = 1; i < pts.length; i++) if (crosses(box, pts[i - 1], pts[i])) return true;
  return false;
}

/** How much of a box one mark takes. */
export function covers({ shape }: Mark, box: Rect): number {
  switch (shape.kind) {
    case "box": {
      const part = overlap(shape, box) / (box.w * box.h);
      // Even a sliver shows, because the words lie on a scrap of paper that cuts into the bar.
      return part > 0.002 ? 0.12 + part : 0;
    }
    case "disc": {
      const dx = shape.x - Math.max(box.x, Math.min(shape.x, box.x + box.w));
      const dy = shape.y - Math.max(box.y, Math.min(shape.y, box.y + box.h));
      return dx * dx + dy * dy < shape.r * shape.r ? 0.7 : 0;
    }
    case "strip":
      return meets(box, shape.pts) ? 0.6 : 0;
    case "slab":
      return meets(box, shape.top) ? 0.6 : 0;
    default:
      return 0;
  }
}

/** How much a box would sit on the marks and on the words already there. 0 is a clear place. */
export function crowding(c: Ctx, box: Rect): number {
  const inside = overlap(box, { x: 0, y: 0, w: c.W, h: c.H }) / (box.w * box.h);
  let score = (1 - inside) * 12;
  for (const other of c.taken) score += (overlap(box, other) / (box.w * box.h)) * 4;
  for (const mark of c.marks) score += covers(mark, box);
  for (const path of c.paths) if (meets(box, path)) score += 0.65;
  return score;
}

/** The paper to the left and right of words that lie on a scrap of it, as a share of their size. */
const RIM = 0.22;

/** The first of the boxes that sits clear, or else the least crowded one. `cost` is what every step down the list counts. */
export function clearest(c: Ctx, boxes: Rect[], cost = 0.004): Rect {
  const rim = c.spec.transparent ? 0 : c.fs * RIM;
  let best = boxes[0];
  let least = Infinity;
  for (let i = 0; i < boxes.length; i++) {
    const crowd = crowding(c, { ...boxes[i], x: boxes[i].x - rim, w: boxes[i].w + rim * 2 });
    const score = crowd + i * cost;
    if (score < least) {
      least = score;
      best = boxes[i];
    }
    if (crowd <= 0) break;
  }
  return best;
}

/** Words on a scrap of paper, so that they stay readable on top of bars and lines. `box` holds the text. */
export function flag(c: Ctx, text: string, box: Rect, o: LabelOptions = {}): SvgNode[] {
  c.taken.push(box);
  const size = o.size ?? c.fs;
  const words = label(c, text, box.x + box.w / 2, box.y + box.h / 2 + size * 0.35, { ...o, anchor: "middle" });
  if (c.spec.transparent) return [words];
  return [el("rect", { x: box.x - size * RIM, y: box.y, width: box.w + size * RIM * 2, height: box.h, fill: c.ink.surface }), words];
}

/** Notes the box of a label that has been drawn, so that later labels keep clear of it. `y` is the baseline. */
export function take(c: Ctx, text: string, x: number, y: number, o: { size?: number; weight?: number; anchor?: "start" | "middle" | "end" } = {}): void {
  const size = o.size ?? c.fs;
  const w = c.measure(text, size, o.weight ?? 400);
  c.taken.push({ x: o.anchor === "end" ? x - w : o.anchor === "middle" ? x - w / 2 : x, y: y - size * 0.85, w, h: size * 1.1 });
}
