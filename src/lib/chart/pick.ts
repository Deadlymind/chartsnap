/** Pointing at a finished drawing: which mark lies under the pointer, what a click puts into focus, and where a note finds room. */
import { keyOf } from "./findings/speak";
import type { Mark, Pt, Rect, Scene } from "./render";
import { covers } from "./render/placing";
import { NUMERIC_X, type ChartSpec, type Dataset, type Focus } from "./types";

function toSegment(p: Pt, a: Pt, b: Pt): number {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const length = dx * dx + dy * dy;
  const share = length === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length));
  return Math.hypot(p.x - a.x - dx * share, p.y - a.y - dy * share);
}

function toPath(p: Pt, pts: Pt[]): number {
  let least = pts.length === 1 ? Math.hypot(p.x - pts[0].x, p.y - pts[0].y) : Infinity;
  for (let i = 1; i < pts.length; i++) least = Math.min(least, toSegment(p, pts[i - 1], pts[i]));
  return least;
}

function inside(p: Pt, ring: Pt[]): boolean {
  let odd = false;
  for (let i = 0, k = ring.length - 1; i < ring.length; k = i++) {
    const [a, b] = [ring[i], ring[k]];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) odd = !odd;
  }
  return odd;
}

/** How far a point is from a mark. 0 means that it lies on it. */
export function gapTo({ shape }: Mark, p: Pt): number {
  switch (shape.kind) {
    case "box":
      return Math.hypot(Math.max(shape.x - p.x, 0, p.x - shape.x - shape.w), Math.max(shape.y - p.y, 0, p.y - shape.y - shape.h));
    case "disc":
      return Math.max(0, Math.hypot(p.x - shape.x, p.y - shape.y) - shape.r);
    case "slice": {
      const far = Math.hypot(p.x - shape.x, p.y - shape.y);
      let angle = Math.atan2(p.y - shape.y, p.x - shape.x);
      while (angle < shape.a0) angle += Math.PI * 2;
      if (angle > shape.a1) return Infinity;
      return Math.max(shape.r0 - far, 0, far - shape.r1);
    }
    case "strip":
      return Math.max(0, toPath(p, shape.pts) - shape.width / 2);
    case "slab":
      return inside(p, [...shape.top, ...[...shape.low].reverse()]) ? 0 : toPath(p, shape.top);
  }
}

/** The mark under the pointer, or the nearest within `reach`. What was drawn later lies on top. */
export function markAt(marks: Mark[], p: Pt, reach: number): Mark | null {
  let best: Mark | null = null;
  let least = reach;
  for (const mark of marks) {
    const gap = gapTo(mark, p);
    if (gap > least) continue;
    best = mark;
    least = gap;
  }
  return best;
}

/** What a click on this mark is about: a line, a row of the table, or one value where both meet. */
export function focusOf(marks: Mark[], spec: Pick<ChartSpec, "type" | "x" | "label">, ds: Dataset, mark: Mark): Focus | null {
  if (mark.row < 0) return null;
  const several = marks.some((other) => other.col !== mark.col);
  const numeric = NUMERIC_X.includes(spec.type) && (spec.x === null || ds.columns[spec.x]?.type !== "text");
  const names = numeric ? spec.label : spec.x;
  const key = numeric && names === null ? null : keyOf(names === null ? null : (ds.columns[names] ?? null), mark.row);
  const whole = several && (mark.shape.kind === "strip" || mark.shape.kind === "slab");
  if (whole || key === null) return several ? { series: [mark.col], keys: [] } : null;
  return { series: several ? [mark.col] : [], keys: [key] };
}

const same = (a: Focus, b: Focus) => a.series.join() === b.series.join() && a.keys.join("\u0000") === b.keys.join("\u0000");
const flip = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((one) => one !== item) : [...list, item]);

/** The next focus after a click. The same mark again lets go; with `add`, marks join the ones already in focus. */
export function refocus(now: Focus | null, pick: Focus, add: boolean): Focus | null {
  if (!now) return pick;
  if (!add) return same(now, pick) ? null : pick;
  const next = pick.keys.length > 0 ? { series: pick.series.length > 0 ? pick.series : now.series, keys: flip(now.keys, pick.keys[0]) } : { series: flip(now.series, pick.series[0]), keys: [] };
  return next.series.length + next.keys.length > 0 ? next : null;
}

/** An empty place in the plot for a new note, as the percentages that notes are kept in. */
export function freeSpot({ plot, marks, notes }: Pick<Scene, "plot" | "marks" | "notes">): Pt {
  if (!plot) return { x: 5, y: 5 };
  const [w, h] = [plot.w * 0.26, plot.h * 0.12];
  let best: Pt = { x: 3, y: 3 };
  let least = Infinity;
  for (let y = 3; y <= 80; y += 7) {
    for (let x = 3; x <= 72; x += 6) {
      const box: Rect = { x: plot.x + (plot.w * x) / 100, y: plot.y + (plot.h * y) / 100, w, h };
      let score = (x + y) * 0.0004;
      for (const mark of marks) score += covers(mark, box);
      for (const note of notes) if (note.x < box.x + w && note.x + note.w > box.x && note.y < box.y + h && note.y + note.h > box.y) score += 2;
      if (score >= least) continue;
      least = score;
      best = { x, y };
    }
  }
  return best;
}
