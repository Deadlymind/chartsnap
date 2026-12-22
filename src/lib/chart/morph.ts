/**
 * The way from one drawing to the next. Every datum leaves its outline in the scene; here the
 * outlines are read as the same number of points in the same order, so that a bar can become the
 * stretch of a line, a dot or a slice of a donut by moving point by point.
 */
import type { Mark, Pt, Shape } from "./render/shapes";

/** Points on each of the four sides: along the top, down the right, back along the bottom, up the left. */
const SIDE = 12;
export const POINTS = SIDE * 4;

export type Outline = Float64Array;

/** Evenly spaced points along a path, first and last included. */
function along(pts: Pt[], count: number): Pt[] {
  if (pts.length === 1) return Array.from({ length: count }, () => pts[0]);
  const lengths = [0];
  for (let i = 1; i < pts.length; i++) lengths.push(lengths[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  const total = lengths[lengths.length - 1];
  let at = 1;
  return Array.from({ length: count }, (_, k) => {
    const want = (total * k) / (count - 1);
    while (at < pts.length - 1 && lengths[at] < want) at++;
    const span = lengths[at] - lengths[at - 1];
    const share = span === 0 ? 0 : (want - lengths[at - 1]) / span;
    return { x: pts[at - 1].x + (pts[at].x - pts[at - 1].x) * share, y: pts[at - 1].y + (pts[at].y - pts[at - 1].y) * share };
  });
}

const arc = (x: number, y: number, r: number, from: number, to: number, count: number): Pt[] =>
  Array.from({ length: count }, (_, k) => {
    const angle = from + ((to - from) * k) / (count - 1);
    return { x: x + Math.cos(angle) * r, y: y + Math.sin(angle) * r };
  });

/** Moves a path sideways, to give a line its two edges. */
function offset(pts: Pt[], by: number): Pt[] {
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: p.x - ((b.y - a.y) / length) * by, y: p.y + ((b.x - a.x) / length) * by };
  });
}

function sides(shape: Shape): [top: Pt[], right: Pt[], bottom: Pt[], left: Pt[]] {
  const line = (a: Pt, b: Pt) => along([a, b], SIDE);
  switch (shape.kind) {
    case "box": {
      const { x, y, w, h } = shape;
      const [a, b, c, d] = [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }];
      return [line(a, b), line(b, c), line(c, d), line(d, a)];
    }
    case "strip": {
      const path = shape.pts.length > 1 ? shape.pts : [{ x: shape.pts[0].x - shape.width, y: shape.pts[0].y }, { x: shape.pts[0].x + shape.width, y: shape.pts[0].y }];
      const top = along(offset(path, -shape.width / 2), SIDE);
      const bottom = along(offset(path, shape.width / 2), SIDE).reverse();
      return [top, line(top[SIDE - 1], bottom[0]), bottom, line(bottom[SIDE - 1], top[0])];
    }
    case "slab": {
      const top = along(shape.top, SIDE);
      const bottom = along(shape.low, SIDE).reverse();
      return [top, line(top[SIDE - 1], bottom[0]), bottom, line(bottom[SIDE - 1], top[0])];
    }
    case "disc": {
      const { x, y, r } = shape;
      const q = Math.PI / 4;
      return [arc(x, y, r, -3 * q, -q, SIDE), arc(x, y, r, -q, q, SIDE), arc(x, y, r, q, 3 * q, SIDE), arc(x, y, r, 3 * q, 5 * q, SIDE)];
    }
    case "slice": {
      const { x, y, r0, r1, a0, a1 } = shape;
      const outer = arc(x, y, r1, a0, a1, SIDE);
      const inner = arc(x, y, r0, a1, a0, SIDE);
      return [outer, line(outer[SIDE - 1], inner[0]), inner, line(inner[SIDE - 1], outer[0])];
    }
  }
}

export function outlineOf(shape: Shape): Outline {
  const out = new Float64Array(POINTS * 2);
  let k = 0;
  for (const side of sides(shape)) {
    for (const p of side) {
      out[k++] = p.x;
      out[k++] = p.y;
    }
  }
  return out;
}

/** All points on one spot: where a mark comes from, or goes to, when it has no partner. */
export function pointOutline(p: Pt): Outline {
  const out = new Float64Array(POINTS * 2);
  for (let k = 0; k < out.length; k += 2) {
    out[k] = p.x;
    out[k + 1] = p.y;
  }
  return out;
}

export function between(a: Outline, b: Outline, share: number): Outline {
  const out = new Float64Array(a.length);
  for (let k = 0; k < a.length; k++) out[k] = a[k] + (b[k] - a[k]) * share;
  return out;
}

export function pathOf(outline: Outline): string {
  let d = "";
  for (let k = 0; k < outline.length; k += 2) d += `${k === 0 ? "M" : "L"}${Math.round(outline[k] * 10) / 10} ${Math.round(outline[k + 1] * 10) / 10}`;
  return `${d}Z`;
}

/** One mark on its way. */
export interface Tween {
  key: string;
  from: Outline;
  to: Outline;
  fillFrom: string;
  fillTo: string;
  /** Set when the mark has no partner on one of the two sides. */
  fade: "in" | "out" | null;
}

/** Above this, moving everything takes longer than it explains. */
export const MOST_MARKS = 400;

/** What an earlier drawing left behind: outlines on their places, or in the middle of a move. */
export type Standing = Map<string, { outline: Outline; fill: string }>;

export const standingOf = (marks: Mark[]): Standing => new Map(marks.map((m) => [m.key, { outline: outlineOf(m.shape), fill: m.fill }]));

/** Pairs the marks of two drawings by their place in the data. */
export function pairMarks(before: Standing, after: Mark[], scale = 1): Tween[] {
  const out: Tween[] = [];
  const seen = new Set<string>();
  const sized = (outline: Outline) => (scale === 1 ? outline : outline.map((v) => v * scale));
  for (const mark of after) {
    const to = outlineOf(mark.shape);
    const old = before.get(mark.key);
    seen.add(mark.key);
    if (old) out.push({ key: mark.key, from: sized(old.outline), to, fillFrom: old.fill, fillTo: mark.fill, fade: null });
    else out.push({ key: mark.key, from: pointOutline(mark.tip), to, fillFrom: mark.fill, fillTo: mark.fill, fade: "in" });
  }
  for (const [key, old] of before) {
    if (seen.has(key)) continue;
    const from = sized(old.outline);
    out.push({ key, from, to: from, fillFrom: old.fill, fillTo: old.fill, fade: "out" });
  }
  return out;
}

/** Starts at full speed and settles, like something that was let go. */
export const settle = (t: number) => 1 - Math.pow(1 - t, 3);
