import { labelsInOrder } from "../calendar";
import { snugScale } from "../format";
import { extent } from "../stats";
import { el, truncate, type SvgNode } from "../svg";
import { annotate } from "./annotate";
import { countsWhole, scaleFor, softZero } from "./axis";
import { addHit, addMark, fmtFull, fmtTick, inFull, label, layer, printed, toneOf, unitOf, type Ctx, type Prepared } from "./context";
import { frame } from "./frame";
import { bar, clamp, curve, type Pt, type Rect } from "./shapes";

/** Panels across, so that each stays wider than it is high. */
export function panelsAcross(count: number, w: number, h: number, wish: number): number {
  if (wish > 0) return Math.min(count, wish);
  let best = 1;
  let least = Infinity;
  for (let across = 1; across <= Math.min(count, 6); across++) {
    const down = Math.ceil(count / across);
    const shape = w / across / (h / down);
    // An empty corner costs a little, a stretched panel costs more.
    const cost = Math.abs(Math.log(shape / 1.45)) + ((across * down - count) / count) * 0.35;
    if (cost < least) {
      least = cost;
      best = across;
    }
  }
  return best;
}

/** One small chart for each series, all drawn alike so that they can be compared at a glance. */
export function drawMultiples(c: Ctx, P: Prepared): void {
  const { spec, fs } = c;
  const fr = frame(c, { items: [], pos: "none" });
  const area = fr.plot;
  const count = P.series.length;
  const n = P.categories.length;
  const across = panelsAcross(count, area.w, area.h, spec.across);
  const down = Math.ceil(count / across);
  const gapX = fs * 2;
  const gapY = fs * 1.5;
  const panelW = (area.w - gapX * (across - 1)) / across;
  const panelH = (area.h - gapY * (down - 1)) / down;
  const ordered = P.xKind !== "text" || labelsInOrder(P.xCol?.keys ?? P.categories);
  const line = spec.panel === "line" || (spec.panel === "auto" && ordered && n > 2);
  const units = P.series.map((s) => unitOf(c, s.col));
  const alike = units.every((u) => u.prefix === units[0].prefix && u.suffix === units[0].suffix);
  const same = spec.sameScale && alike;
  const [allLo, allHi] = extent(P.series.flatMap((s) => s.values));
  c.plot = area;

  const grid: SvgNode[] = [];
  const back: SvgNode[] = [];
  const marks: SvgNode[] = [];
  const words: SvgNode[] = [];
  const targets: SvgNode[] = [];
  const order = P.categories.map((_, i) => i);
  const xs = P.xNum;
  const continuous = line && spec.xScale === "auto" && (P.xKind === "date" || P.xKind === "number") && n >= 2 && xs.every((v) => v !== null) && xs.some((v) => v !== xs[0]);
  if (continuous) order.sort((a, b) => (xs[a] as number) - (xs[b] as number) || a - b);
  const names = printed({ categories: order.map((i) => P.categories[i]), xNum: order.map((i) => xs[i]), xKind: P.xKind });

  P.series.forEach((series, s) => {
    const x0 = area.x + (s % across) * (panelW + gapX);
    const y0 = area.y + Math.floor(s / across) * (panelH + gapY);
    const near = !c.spot || c.spot.series.length === 0 || c.spot.series.includes(series.col.index);
    const color = toneOf(c, P, s, null);
    grid.push(el("line", { x1: x0, y1: y0, x2: x0 + panelW, y2: y0, stroke: c.ink.ink, "stroke-width": c.hair * (near && c.spot ? 3 : 1.5) }));
    words.push(label(c, truncate(series.name, panelW, fs * 1.08, 700, c.measure), x0, y0 + fs * 1.5, { size: fs * 1.08, weight: 700, fill: near ? c.ink.ink : c.ink.ink2 }));

    const plot: Rect = { x: x0, y: y0 + fs * 3.5, w: panelW, h: Math.max(16, panelH - fs * 3.5 - fs * 1.9) };
    const [lo, hi] = same ? [allLo, allHi] : extent(series.values);
    const scale = snugScale(scaleFor(lo, hi, spec.zero || !line, clamp(Math.round(plot.h / (c.base * 3.4)), 2, 4), countsWhole(same ? P.series.map((s) => s.col) : [series.col])), ...softZero(lo, hi, spec.zero || !line));
    const unit = unitOf(c, series.col);
    const py = (v: number) => plot.y + plot.h - ((v - scale.min) / (scale.max - scale.min)) * plot.h;
    const zero = py(clamp(0, scale.min, scale.max));
    scale.ticks.forEach((v) => {
      const base = v === 0 || (!scale.ticks.includes(0) && v === scale.min);
      if (spec.grid !== "none" || base) grid.push(el("line", { x1: plot.x, y1: py(v), x2: plot.x + plot.w, y2: py(v), stroke: base ? c.ink.axis : c.ink.grid, "stroke-width": c.hair }));
      grid.push(label(c, fmtTick(c, v, scale, unit), plot.x, py(v) - fs * 0.3, { size: fs * 0.86 }));
    });
    const gutter = Math.max(...scale.ticks.map((v) => c.measure(fmtTick(c, v, scale, unit), fs * 0.86))) + fs * 0.8;
    const inner = { x: plot.x + gutter, w: Math.max(12, plot.w - gutter - (line ? fs * 0.5 : 0)) };
    const band = inner.w / Math.max(1, n);
    const [x1, x2] = continuous ? [xs[order[0]] as number, xs[order[n - 1]] as number] : [0, 1];
    const cx = (k: number) => (line ? (continuous ? inner.x + (((xs[order[k]] as number) - x1) / (x2 - x1)) * inner.w : n === 1 ? inner.x + inner.w / 2 : inner.x + (k / (n - 1)) * inner.w) : inner.x + band * (k + 0.5));
    const pathOf = (values: (number | null)[]): Pt[][] => {
      const runs: Pt[][] = [[]];
      order.forEach((i, k) => {
        const v = values[i];
        if (v === null) runs.push([]);
        else runs[runs.length - 1].push({ x: cx(k), y: py(clamp(v, scale.min, scale.max)) });
      });
      return runs.filter((run) => run.length > 0);
    };

    if (line) {
      // The others stay behind in grey: a small panel needs its neighbours to be judged by.
      if (same && count <= 16) for (const other of P.series) if (other !== series) for (const run of pathOf(other.values)) back.push(el("path", { d: curve(run, spec.smooth), fill: "none", stroke: c.quiet, "stroke-opacity": 0.55, "stroke-width": c.lineW * 0.55 }));
      for (const run of pathOf(series.values)) {
        if (run.length === 1 || spec.points) for (const p of run) marks.push(el("circle", { cx: p.x, cy: p.y, r: c.lineW * 1.3, fill: color }));
        if (run.length > 1) marks.push(el("path", { d: curve(run, spec.smooth), fill: "none", stroke: color, "stroke-width": c.lineW * 0.95, "stroke-linejoin": "round", "stroke-linecap": spec.round ? "round" : "butt" }));
      }
    }
    order.forEach((i, k) => {
      const v = series.values[i];
      if (v !== null) {
        const tip = { x: cx(k), y: py(clamp(v, scale.min, scale.max)) };
        const fill = line ? color : toneOf(c, P, s, P.categories[i]);
        if (line) {
          const mid = (j: number): Pt[] => {
            const o = j < 0 || j >= n ? null : series.values[order[j]];
            return o === null ? [] : [{ x: (cx(j) + tip.x) / 2, y: (py(o) + tip.y) / 2 }];
          };
          addMark(c, P, s, i, fill, { kind: "strip", pts: [...mid(k - 1), tip, ...mid(k + 1)], width: c.lineW }, tip);
        } else {
          const w = Math.max(1, Math.min(band * 0.76, c.base * 6));
          const box = { x: tip.x - w / 2, y: Math.min(tip.y, zero), w, h: Math.abs(tip.y - zero) };
          marks.push(bar(box.x, box.y, box.w, box.h, spec.round ? c.base * 0.25 : 0, v >= 0 ? "top" : "bottom", { fill }));
          addMark(c, P, s, i, fill, { kind: "box", ...box }, tip);
        }
      }
      const half = line ? inner.w / Math.max(1, n - 1) / 2 : band / 2;
      const hit = addHit(c, {
        title: inFull(P, i),
        rows: P.series.length <= 6 && same ? P.series.map((other, o) => ({ label: other.name, value: fmtFull(c, other.values[i], other.col), color: o === s ? color : undefined })) : [{ label: series.name, value: fmtFull(c, v, series.col), color }],
        guide: { x: line ? cx(k) : cx(k) - half, y: plot.y, w: line ? 0 : half * 2, h: plot.h },
      });
      targets.push(el("rect", { x: cx(k) - half, y: plot.y, width: half * 2, height: plot.h, fill: "#000000", "fill-opacity": 0, "data-h": hit, "data-hit": 1 }));
    });

    // Along the bottom: every name if they fit, otherwise the first and the last.
    const y = plot.y + plot.h + fs * 1.3;
    const size = fs * 0.86;
    const fits = !line && names.every((name) => c.measure(name, size) <= band - fs * 0.25);
    if (fits) names.forEach((name, k) => grid.push(label(c, name, cx(k), y, { size, anchor: "middle" })));
    else if (n > 0) {
      const half = panelW * 0.48;
      grid.push(label(c, truncate(names[0], half, size, 400, c.measure), inner.x, y, { size }));
      if (n > 1) grid.push(label(c, truncate(names[n - 1], half, size, 400, c.measure), x0 + panelW, y, { size, anchor: "end" }));
    }
  });

  const notes = annotate(c, { plot: c.plot ?? fr.plot });
  c.out.push(layer("frame", fr.nodes), layer("grid", grid), layer("grid", back), layer("marks", marks), layer("words", [...words, ...notes.over]), layer("targets", targets));
}
