/** Small, exact statistics. Nothing here knows about charts or languages. */

export const sum = (values: number[]) => values.reduce((total, v) => total + v, 0);
export const mean = (values: number[]) => (values.length > 0 ? sum(values) / values.length : 0);

/** The value a given share of the way through sorted numbers, between two of them when needed. */
export function quantile(sorted: number[], share: number): number {
  if (sorted.length === 0) return 0;
  const at = Math.max(0, Math.min(1, share)) * (sorted.length - 1);
  const low = Math.floor(at);
  const high = Math.ceil(at);
  return sorted[low] + (sorted[high] - sorted[low]) * (at - low);
}

export const ascending = (values: number[]) => [...values].sort((a, b) => a - b);
export const median = (values: number[]) => quantile(ascending(values), 0.5);

/** Smallest and largest without spreading, which fails on very long lists. */
export function extent(values: Iterable<number | null>): [min: number, max: number] {
  let min = Infinity;
  let max = -Infinity;
  for (const v of values) {
    if (v === null) continue;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return [min, max];
}

export interface Line {
  slope: number;
  intercept: number;
  /** Correlation, from -1 to 1. */
  r: number;
  /** Share of the movement that the line explains. */
  r2: number;
  /** Every value is the same, so there is no movement to explain. */
  flat: boolean;
  n: number;
}

/** The straight line with the least squared distance to the points. */
export function fitLine(xs: number[], ys: number[]): Line | null {
  const n = Math.min(xs.length, ys.length);
  if (n < 2) return null;
  const mx = mean(xs.slice(0, n));
  const my = mean(ys.slice(0, n));
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx;
    const dy = ys[i] - my;
    sxx += dx * dx;
    sxy += dx * dy;
    syy += dy * dy;
  }
  if (sxx === 0) return null;
  // The average of three times 0.1 is not quite 0.1, so equal values are compared and not measured.
  const flat = ys.slice(0, n).every((y) => y === ys[0]);
  if (flat) return { slope: 0, intercept: ys[0], r: 0, r2: 0, flat, n };
  const slope = sxy / sxx;
  const r = sxy / Math.sqrt(sxx * syy);
  return { slope, intercept: my - slope * mx, r, r2: r * r, flat, n };
}

/** The average of each value and the ones before it, always of as many as were asked for. Gaps are stepped over. */
export function movingAverage(values: (number | null)[], window: number): (number | null)[] {
  const size = Math.max(1, Math.round(window));
  const last: number[] = [];
  return values.map((v) => {
    if (v === null) return null;
    last.push(v);
    if (last.length > size) last.shift();
    return last.length === size ? mean(last) : null;
  });
}

export interface Shift {
  /** The first index of the second stretch. */
  at: number;
  before: number;
  after: number;
  /** Share of the variation that two flat stretches explain. */
  r2: number;
}

/** The place where a series moves from one level to another, if it can be cut in two. */
export function findShift(values: number[], least = 2): Shift | null {
  const n = values.length;
  if (n < least * 2) return null;
  const all = mean(values);
  const total = sum(values.map((v) => (v - all) ** 2));
  if (total === 0) return null;
  let best: Shift | null = null;
  let left = 0;
  let leftSquares = 0;
  const squares = sum(values.map((v) => v * v));
  const everything = sum(values);
  for (let i = 1; i < n; i++) {
    left += values[i - 1];
    leftSquares += values[i - 1] ** 2;
    if (i < least || n - i < least) continue;
    const right = everything - left;
    const within = leftSquares - (left * left) / i + (squares - leftSquares) - (right * right) / (n - i);
    const r2 = 1 - within / total;
    if (!best || r2 > best.r2) best = { at: i, before: left / i, after: right / (n - i), r2 };
  }
  return best;
}

/** Values far from the rest, measured against the median so that they cannot hide themselves. */
export function findOutliers(values: number[], limit = 3.5): { index: number; score: number }[] {
  if (values.length < 5) return [];
  const middle = median(values);
  const spread = median(values.map((v) => Math.abs(v - middle)));
  // When more than half of the values are equal, the average distance takes over.
  const scale = spread > 0 ? spread / 0.6745 : mean(values.map((v) => Math.abs(v - middle))) * 1.2533;
  if (scale === 0) return [];
  return values
    .map((v, index) => ({ index, score: (v - middle) / scale }))
    .filter((o) => Math.abs(o.score) >= limit)
    .sort((a, b) => Math.abs(b.score) - Math.abs(a.score));
}

/** Years, or numbers that go on in even steps: a scale to walk along, and not a second measurement. */
export function isScale(values: (number | null)[]): boolean {
  const known = values.filter((v): v is number => v !== null);
  if (known.length > 0 && known.every((v) => Number.isInteger(v) && v >= 1800 && v <= 2200)) return true;
  if (known.length < 4) return false;
  const step = known[1] - known[0];
  return step !== 0 && known.every((v, i) => i === 0 || Math.abs(v - known[i - 1] - step) <= Math.abs(step) * 1e-6);
}

/** The longest stretch that only goes one way. `from` and `to` are indices. `joined` says which values come right after the one before them. */
export function longestRun(values: number[], joined?: boolean[]): { from: number; to: number; up: boolean } | null {
  let best: { from: number; to: number; up: boolean } | null = null;
  let from = 0;
  for (let i = 1; i < values.length; i++) {
    const way = joined && !joined[i] ? 0 : Math.sign(values[i] - values[i - 1]);
    const before = i - 1 > from ? Math.sign(values[i - 1] - values[i - 2]) : way;
    if (way === 0 || way !== before) from = way === 0 ? i : i - 1;
    if (way !== 0 && (!best || i - from > best.to - best.from)) best = { from, to: i, up: way > 0 };
  }
  return best;
}

/** Indices where `a` moves from below or level with `b` to above it, and the other way round. */
export function findCrossings(a: (number | null)[], b: (number | null)[]): { at: number; up: boolean }[] {
  const out: { at: number; up: boolean }[] = [];
  let side = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    const x = a[i];
    const y = b[i];
    if (x === null || y === null) continue;
    const now = Math.sign(x - y);
    if (now === 0) continue;
    if (side !== 0 && now !== side) out.push({ at: i, up: now > 0 });
    side = now;
  }
  return out;
}
