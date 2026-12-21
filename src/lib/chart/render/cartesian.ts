import { t } from "@/i18n";
import { niceScale, niceScaleFixed, type Scale } from "../format";
import { inkOn } from "../palettes";
import { el, truncate, type SvgNode } from "../svg";
import type { StackMode } from "../types";
import {
  addHit,
  annotate,
  bar,
  clamp,
  curve,
  fmtData,
  fmtFull,
  fmtTyped,
  frame,
  label,
  sharedUnit,
  tickLabels,
  type Ctx,
  type LegendItem,
  type Prepared,
  type Pt,
  type Rect,
  type Unit,
} from "./context";

const PERCENT: Scale = { min: 0, max: 100, step: 25, ticks: [0, 25, 50, 75, 100] };
const PERCENT_UNIT: Unit = { prefix: "", suffix: "%" };

/** Axis bounds: bars always include zero; lines include it when it is close anyway or when asked. */
export function scaleFor(min: number, max: number, forceZero: boolean, target: number): Scale {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return niceScale(0, 1, target);
  if (forceZero || (min > 0 && min <= max * 0.5) || (max < 0 && max >= min * 0.5)) {
    min = Math.min(0, min);
    max = Math.max(0, max);
  }
  return niceScale(min, max, target);
}

interface Stacked {
  from: number[][];
  to: number[][];
  /** Each value as a share of its category total, for 100% stacks. */
  share: (number | null)[][];
}

/** Stacks the chosen series: positives pile up from zero, negatives pile down. */
function stackSeries(P: Prepared, which: number[], mode: StackMode): Stacked {
  const n = P.categories.length;
  const from = P.series.map(() => new Array<number>(n).fill(0));
  const to = P.series.map(() => new Array<number>(n).fill(0));
  const share = P.series.map(() => new Array<number | null>(n).fill(null));
  for (let i = 0; i < n; i++) {
    const total = which.reduce((sum, s) => sum + Math.max(0, P.series[s].values[i] ?? 0), 0);
    let pos = 0;
    let neg = 0;
    for (const s of which) {
      const raw = P.series[s].values[i] ?? 0;
      const pct = total > 0 ? (Math.max(0, raw) / total) * 100 : 0;
      if (P.series[s].values[i] !== null) share[s][i] = pct;
      const v = mode === "percent" ? pct : raw;
      if (v >= 0) {
        from[s][i] = pos;
        pos += v;
        to[s][i] = pos;
      } else {
        from[s][i] = neg;
        neg += v;
        to[s][i] = neg;
      }
    }
  }
  return { from, to, share };
}

function hasNegative(P: Prepared, which: number[]): boolean {
  return which.some((s) => P.series[s].values.some((v) => v !== null && v < 0));
}

function reorder(P: Prepared, order: number[]): Prepared {
  return {
    ...P,
    categories: order.map((i) => P.categories[i]),
    xNum: order.map((i) => P.xNum[i]),
    series: P.series.map((s) => ({ ...s, values: order.map((i) => s.values[i]) })),
  };
}

const findCategory = (P: Prepared, key: string) => {
  const k = key.trim().toLowerCase();
  return k === "" ? -1 : P.categories.findIndex((cat) => cat.trim().toLowerCase() === k);
};

/* ------------------------------------------------------------------ column, line, area, combo */

type Role = "bar" | "line" | "area";

export function drawVertical(c: Ctx, input: Prepared): void {
  const { spec } = c;
  const type = spec.type;
  const fs = c.fs;

  const lineSet = new Set(spec.lineSeries);
  const roles: Role[] = input.series.map((s) =>
    type === "column" ? "bar" : type === "line" ? "line" : type === "area" ? "area" : lineSet.has(s.col.index) ? "line" : "bar",
  );
  if (type === "combo" && roles.length > 1 && !roles.includes("line")) roles[roles.length - 1] = "line";
  if (type === "combo" && roles.length > 0 && !roles.includes("bar")) roles[0] = "bar";
  const hasBars = roles.includes("bar");
  const stack: StackMode = type === "line" ? "none" : type === "combo" && spec.stack === "percent" ? "stacked" : spec.stack;
  const dual = type === "combo" && spec.secondAxis && roles.includes("line") && hasBars;
  const axisOf = roles.map((r) => (dual && r === "line" ? 1 : 0));

  // Lines and areas space their points by date or number when the x column has one.
  let P = input;
  const count = P.categories.length;
  const xs = P.xNum;
  const continuous =
    !hasBars &&
    spec.xScale === "auto" &&
    (P.xKind === "date" || P.xKind === "number") &&
    count >= 2 &&
    xs.every((v) => v !== null) &&
    Math.max(...(xs as number[])) > Math.min(...(xs as number[]));
  if (continuous) {
    const order = xs.map((_, i) => i).sort((a, b) => (xs[a] as number) - (xs[b] as number) || a - b);
    P = reorder(P, order);
  }
  const n = count;

  const stackable = P.series.map((_, s) => s).filter((s) => roles[s] === (type === "area" ? "area" : "bar"));
  const stacked = stack !== "none" && stackable.length > 0;
  const st = stackSeries(P, stackable, stack);
  if (stack === "percent" && hasNegative(P, stackable)) c.warnings.push(t("100% stacking ignores negative values."));
  const isStacked = (s: number) => stacked && stackable.includes(s);

  // Value domains for the left axis (0) and, for dual-axis combos, the right axis (1).
  const lo = [Infinity, Infinity];
  const hi = [-Infinity, -Infinity];
  P.series.forEach((s, si) => {
    const a = axisOf[si];
    for (let i = 0; i < n; i++) {
      const vals = isStacked(si) ? [st.from[si][i], st.to[si][i]] : s.values[i] === null ? [] : [s.values[i] as number];
      for (const v of vals) {
        lo[a] = Math.min(lo[a], v);
        hi[a] = Math.max(hi[a], v);
      }
    }
  });
  const zero0 = spec.zero || roles.some((r, i) => axisOf[i] === 0 && r !== "line");

  const legendItems: LegendItem[] = P.series.map((s, i) => ({ label: s.name, color: s.color, shape: roles[i] === "line" ? "line" : "square" }));
  const legendPos = spec.legend === "auto" ? (P.series.length > 1 ? "top" : "none") : spec.legend;
  const wantEndLabels = spec.legend === "auto" && !hasBars && P.series.length >= 2 && P.series.length <= 6;

  const run = (endLabels: boolean): boolean => {
    const fr = frame(c, endLabels ? { items: [], pos: "none" } : { items: legendItems, pos: legendPos });
    const plot: Rect = { ...fr.plot };
    const target = clamp(Math.round((plot.h - fs * 3) / (c.base * 3.4)), 2, 8);
    const s0 = stack === "percent" ? PERCENT : scaleFor(lo[0], hi[0], zero0, target);
    const s1 = dual ? niceScaleFixed(...softZero(lo[1], hi[1], spec.zero), s0.ticks.length - 1) : null;
    const scales = [s0, s1 ?? s0];

    const cols0 = P.series.filter((_, i) => axisOf[i] === 0).map((s) => s.col);
    const cols1 = P.series.filter((_, i) => axisOf[i] === 1).map((s) => s.col);
    const unit0 = stack === "percent" ? PERCENT_UNIT : sharedUnit(c, cols0);
    const unit1 = sharedUnit(c, cols1);
    const ticks0 = tickLabels(c, s0, unit0);
    const ticks1 = s1 ? tickLabels(c, s1, unit1) : [];
    const yTitle = spec.yTitle.trim() || (dual ? cols0.map((col) => col.name).join(", ") : "");
    const y2Title = dual ? spec.y2Title.trim() || cols1.map((col) => col.name).join(", ") : "";

    // Which bars get a value on top.
    const barIdx = P.series.map((_, s) => s).filter((s) => roles[s] === "bar");
    const slots = stacked && hasBars ? 1 : Math.max(1, barIdx.length);
    const labelBars = hasBars && !stacked && (spec.labels === "on" || (spec.labels === "auto" && barIdx.length === 1 && n <= 24));
    const labelSegments = hasBars && stacked && (spec.labels === "on" || (spec.labels === "auto" && n <= 16));
    const labelPoints = spec.labels === "on" && roles.some((r) => r !== "bar");

    let left = Math.max(...ticks0.map((t) => c.measure(t, fs))) + fs * 0.7 + (yTitle ? fs * 1.7 : 0);
    let right = fs * 0.8;
    if (s1) right = Math.max(...ticks1.map((t) => c.measure(t, fs))) + fs * 0.7 + (y2Title ? fs * 1.7 : 0);
    const endNames = P.series.map((s) => truncate(s.name, c.W * 0.2, fs, 500, c.measure));
    if (endLabels) right = Math.max(...endNames.map((t) => c.measure(t, fs, 500))) + fs * 1.9;
    left = Math.min(left, plot.w * 0.4);
    const topExtra = labelBars || labelPoints ? fs * 1.6 : fs * 0.6;
    plot.x += left;
    plot.w = Math.max(20, plot.w - left - right);
    plot.y += topExtra;
    plot.h -= topExtra;

    // Horizontal positions.
    const band = plot.w / Math.max(1, n);
    const inset = Math.min(c.base * 0.9, plot.w * 0.04);
    const xMin = continuous ? Math.min(...(P.xNum as number[])) : 0;
    const xMax = continuous ? Math.max(...(P.xNum as number[])) : 1;
    const cx = (i: number): number => {
      if (hasBars) return plot.x + band * (i + 0.5);
      if (continuous) return plot.x + inset + (((P.xNum[i] as number) - xMin) / (xMax - xMin)) * (plot.w - inset * 2);
      return n === 1 ? plot.x + plot.w / 2 : plot.x + inset + (i / (n - 1)) * (plot.w - inset * 2);
    };
    const edges = (i: number): [number, number] => {
      if (hasBars) return [plot.x + band * i, plot.x + band * (i + 1)];
      return [i === 0 ? plot.x : (cx(i - 1) + cx(i)) / 2, i === n - 1 ? plot.x + plot.w : (cx(i) + cx(i + 1)) / 2];
    };

    // X labels: flat when they fit, thinned for time series, otherwise rotated.
    const xTitleH = spec.xTitle.trim() ? fs * 1.9 : 0;
    const widths = P.categories.map((t) => c.measure(t, fs));
    const maxW = Math.max(0, ...widths);
    const flat = !hasBars || maxW <= band - fs * 0.5 || P.xKind === "date" || P.xKind === "number" || P.xKind === "index";
    const rotLen = Math.min(maxW, c.H * 0.2);
    const bottom = flat ? fs * 2 : Math.sin((40 * Math.PI) / 180) * rotLen + fs * 1.6;
    plot.h = Math.max(20, plot.h - bottom - xTitleH);

    const py = (v: number, axis: number): number => {
      const s = scales[axis];
      return plot.y + plot.h - ((v - s.min) / (s.max - s.min)) * plot.h;
    };
    const base0 = (axis: number) => py(clamp(0, scales[axis].min, scales[axis].max), axis);

    // End-of-line labels: keep them only if they sit clear of each other.
    let endY: number[] = [];
    if (endLabels) {
      const targets: number[] = [];
      for (let s = 0; s < P.series.length; s++) {
        const v = P.series[s].values[n - 1];
        if (v === null) return false;
        targets.push(isStacked(s) ? (py(st.from[s][n - 1], 0) + py(st.to[s][n - 1], 0)) / 2 : py(v, 0));
      }
      const order = targets.map((_, i) => i).sort((a, b) => targets[a] - targets[b]);
      const gap = fs * 1.2;
      const placed = order.map((i) => targets[i]);
      for (let k = 1; k < placed.length; k++) placed[k] = Math.max(placed[k], placed[k - 1] + gap);
      const over = placed[placed.length - 1] - (plot.y + plot.h);
      if (over > 0) for (let k = placed.length - 1; k >= 0; k--) placed[k] = Math.min(placed[k], plot.y + plot.h - (placed.length - 1 - k) * gap);
      endY = new Array(targets.length);
      for (let k = 0; k < order.length; k++) {
        if (Math.abs(placed[k] - targets[order[k]]) > fs * 1.3) return false;
        endY[order[k]] = placed[k];
      }
    }

    const grid: SvgNode[] = [];
    const axes: SvgNode[] = [];
    const marks: SvgNode[] = [];
    const lines: SvgNode[] = [];
    const labels: SvgNode[] = [];
    const targetsLayer: SvgNode[] = [];

    // Gridlines and value-axis labels.
    const showH = spec.grid === "auto" || spec.grid === "horizontal" || spec.grid === "both";
    const showV = spec.grid === "vertical" || spec.grid === "both";
    const hasZeroTick = s0.ticks.includes(0);
    s0.ticks.forEach((t, i) => {
      const y = py(t, 0);
      const isBase = hasZeroTick ? t === 0 : i === 0;
      if (showH || isBase) grid.push(el("line", { x1: plot.x, y1: y, x2: plot.x + plot.w, y2: y, stroke: isBase ? c.ink.axis : c.ink.grid, "stroke-width": c.hair }));
      axes.push(label(c, ticks0[i], plot.x - fs * 0.6, y + fs * 0.35, { anchor: "end" }));
      if (s1) axes.push(label(c, ticks1[i], plot.x + plot.w + fs * 0.6, y + fs * 0.35));
    });
    if (yTitle) {
      const x = fr.plot.x + fs * 0.85;
      axes.push(label(c, truncate(yTitle, plot.h, fs, 400, c.measure), x, plot.y + plot.h / 2, { anchor: "middle", rotate: -90 }));
    }
    if (y2Title) {
      const x = fr.plot.x + fr.plot.w - fs * 0.3;
      axes.push(label(c, truncate(y2Title, plot.h, fs, 400, c.measure), x, plot.y + plot.h / 2, { anchor: "middle", rotate: -90 }));
    }

    // X labels.
    const labelled: number[] = [];
    if (flat) {
      // Show every k-th label, with the smallest k that keeps neighbours apart.
      const at = (i: number) => clamp(cx(i), fr.plot.x + widths[i] / 2, Math.max(fr.plot.x + widths[i] / 2, c.W - c.pad * 0.5 - widths[i] / 2));
      let every = 1;
      for (; every < n; every++) {
        let ok = true;
        for (let i = every; i < n && ok; i += every) ok = at(i) - widths[i] / 2 >= at(i - every) + widths[i - every] / 2 + fs * 0.8;
        if (ok) break;
      }
      for (let i = 0; i < n; i += every) {
        axes.push(label(c, P.categories[i], at(i), plot.y + plot.h + fs * 1.4, { anchor: "middle", fill: c.ink.ink2 }));
        labelled.push(i);
      }
    } else {
      const every = Math.max(1, Math.ceil((fs * 1.25) / band));
      for (let i = 0; i < n; i += every) {
        const text = truncate(P.categories[i], rotLen, fs, 400, c.measure);
        axes.push(label(c, text, cx(i) + fs * 0.3, plot.y + plot.h + fs * 1.1, { anchor: "end", rotate: -40 }));
        labelled.push(i);
      }
    }
    if (showV) for (const i of labelled) grid.push(el("line", { x1: cx(i), y1: plot.y, x2: cx(i), y2: plot.y + plot.h, stroke: c.ink.grid, "stroke-width": c.hair }));
    if (spec.xTitle.trim()) {
      axes.push(label(c, spec.xTitle.trim(), plot.x + plot.w / 2, plot.y + plot.h + bottom + fs * 1.1, { anchor: "middle" }));
    }

    // Bars.
    const gap = c.hair * 2;
    const groupW = Math.min(band * 0.78, slots * c.base * 3.4 + (slots - 1) * gap);
    const barW = Math.max(1, (groupW - gap * (slots - 1)) / slots);
    const radius = c.base * 0.3;
    const valueSize = fs;
    barIdx.forEach((s, slot) => {
      const series = P.series[s];
      const texts = series.values.map((v) => (v === null ? "" : fmtData(c, v, series.col)));
      const roomy = texts.every((t) => c.measure(t, valueSize, 500) <= (slots === 1 ? band - fs * 0.3 : barW + gap));
      for (let i = 0; i < n; i++) {
        const v = series.values[i];
        if (v === null) continue;
        if (stacked) {
          const a = st.from[s][i];
          const b = st.to[s][i];
          if (a === b) continue;
          let y0 = py(a, 0);
          const y1 = py(b, 0);
          if (a !== 0 && Math.abs(y1 - y0) > gap * 1.5) y0 += b > a ? -gap : gap;
          const outer = !barIdx.slice(slot + 1).some((o) => {
            const ov = st.to[o][i] - st.from[o][i];
            return ov !== 0 && ov > 0 === b > a;
          });
          const top = Math.min(y0, y1);
          const h = Math.abs(y1 - y0);
          const x = cx(i) - barW / 2;
          marks.push(bar(x, top, barW, h, radius, outer ? (b > a ? "top" : "bottom") : "none", { fill: series.color }));
          if (labelSegments) {
            const text = stack === "percent" ? fmtData(c, st.share[s][i] ?? 0, null, PERCENT_UNIT) : texts[i];
            if (h >= valueSize * 1.5 && c.measure(text, valueSize * 0.92, 500) <= barW - fs * 0.3) {
              labels.push(label(c, text, cx(i), top + h / 2 + valueSize * 0.33, { anchor: "middle", size: valueSize * 0.92, weight: 500, fill: inkOn(series.color) }));
            }
          }
        } else {
          const x = cx(i) - groupW / 2 + slot * (barW + gap);
          const y = py(v, 0);
          const zero = base0(0);
          marks.push(bar(x, Math.min(y, zero), barW, Math.abs(y - zero), radius, v >= 0 ? "top" : "bottom", { fill: series.color }));
          if (labelBars && (roomy || spec.labels === "on") && c.measure(texts[i], valueSize, 500) <= (slots === 1 ? band : barW + gap * 2 + fs * 0.4)) {
            labels.push(label(c, texts[i], x + barW / 2, v >= 0 ? y - fs * 0.45 : y + fs * 1.15, { anchor: "middle", size: valueSize, weight: 500, fill: c.ink.ink }));
          }
        }
      }
    });

    // Areas.
    const pointR = c.lineW * 1.7;
    const dots = (pts: Pt[], color: string) => {
      for (const p of pts) lines.push(el("circle", { cx: p.x, cy: p.y, r: pointR, fill: color, stroke: spec.transparent ? undefined : c.ink.surface, "stroke-width": spec.transparent ? undefined : c.hair * 1.5 }));
    };
    /** Runs of consecutive points, split at missing values. */
    const runs = (s: number, yOf: (i: number) => number): { pts: Pt[]; idx: number[] }[] => {
      const out: { pts: Pt[]; idx: number[] }[] = [];
      let cur: { pts: Pt[]; idx: number[] } | null = null;
      for (let i = 0; i < n; i++) {
        if (P.series[s].values[i] === null && !isStacked(s)) {
          cur = null;
          continue;
        }
        if (!cur) out.push((cur = { pts: [], idx: [] }));
        cur.pts.push({ x: cx(i), y: yOf(i) });
        cur.idx.push(i);
      }
      return out;
    };
    P.series.forEach((series, s) => {
      if (roles[s] !== "area") return;
      if (isStacked(s)) {
        const topPts = Array.from({ length: n }, (_, i) => ({ x: cx(i), y: py(st.to[s][i], 0) }));
        const lowPts = Array.from({ length: n }, (_, i) => ({ x: cx(i), y: py(st.from[s][i], 0) })).reverse();
        const d = `${curve(topPts, spec.smooth)}${curve(lowPts, spec.smooth, "L")}Z`;
        marks.push(el("path", { d, fill: series.color, "fill-opacity": 0.86, stroke: spec.transparent ? undefined : c.ink.surface, "stroke-width": spec.transparent ? undefined : c.hair }));
        if (spec.points) dots(topPts, series.color);
        return;
      }
      const zero = base0(0);
      for (const seg of runs(s, (i) => py(series.values[i] as number, 0))) {
        const first = seg.pts[0];
        const last = seg.pts[seg.pts.length - 1];
        if (seg.pts.length > 1) {
          marks.push(el("path", { d: `${curve(seg.pts, spec.smooth)}L${last.x.toFixed(2)} ${zero.toFixed(2)}L${first.x.toFixed(2)} ${zero.toFixed(2)}Z`, fill: series.color, "fill-opacity": 0.16 }));
          lines.push(el("path", { d: curve(seg.pts, spec.smooth), fill: "none", stroke: series.color, "stroke-width": c.lineW, "stroke-linejoin": "round", "stroke-linecap": "round" }));
        }
        if (spec.points || seg.pts.length === 1) dots(seg.pts, series.color);
      }
    });

    // Lines.
    P.series.forEach((series, s) => {
      if (roles[s] !== "line") return;
      const axis = axisOf[s];
      for (const seg of runs(s, (i) => py(series.values[i] as number, axis))) {
        if (seg.pts.length > 1) {
          lines.push(el("path", { d: curve(seg.pts, spec.smooth), fill: "none", stroke: series.color, "stroke-width": c.lineW, "stroke-linejoin": "round", "stroke-linecap": "round" }));
        }
        if (spec.points || seg.pts.length === 1) dots(seg.pts, series.color);
      }
    });

    // Value labels on line and area points: every point when there are few, otherwise the last one.
    if (labelPoints) {
      P.series.forEach((series, s) => {
        if (roles[s] === "bar") return;
        const idx = series.values.map((v, i) => (v === null ? -1 : i)).filter((i) => i >= 0);
        const chosen = n <= 12 ? idx : idx.slice(-1);
        for (const i of chosen) {
          if (endLabels && i === n - 1) continue;
          const v = series.values[i] as number;
          const y = isStacked(s) ? py(st.to[s][i], 0) : py(v, axisOf[s]);
          const text = fmtData(c, v, series.col);
          const w = c.measure(text, fs, 500);
          const x = clamp(cx(i), plot.x + w / 2, plot.x + plot.w + right - w / 2 - 2);
          labels.push(label(c, text, x, y - fs * 0.65, { anchor: "middle", weight: 500, fill: c.ink.ink }));
        }
      });
    }

    // Names at the line ends, in place of a legend.
    if (endLabels) {
      P.series.forEach((series, s) => {
        const x = plot.x + plot.w + fs * 0.45;
        const y = endY[s];
        const lastY = isStacked(s) ? py(st.to[s][n - 1], 0) : py(series.values[n - 1] as number, 0);
        if (!isStacked(s)) lines.push(el("circle", { cx: cx(n - 1), cy: lastY, r: pointR, fill: series.color, stroke: spec.transparent ? undefined : c.ink.surface, "stroke-width": spec.transparent ? undefined : c.hair * 1.5 }));
        labels.push(el("circle", { cx: x + fs * 0.3, cy: y, r: fs * 0.3, fill: series.color }));
        labels.push(label(c, endNames[s], x + fs * 0.95, y + fs * 0.35, { weight: 500, fill: c.ink.ink }));
      });
    }

    // Hover targets: one per category, listing every series.
    for (let i = 0; i < n; i++) {
      const [x0, x1] = edges(i);
      const hit = addHit(c, {
        title: P.categories[i],
        rows: P.series.map((series, s) => {
          const v = series.values[i];
          const pct = stack === "percent" && isStacked(s) && st.share[s][i] !== null ? ` (${fmtData(c, st.share[s][i] as number, null, PERCENT_UNIT)})` : "";
          return { label: series.name, value: fmtFull(c, v, series.col) + (v === null ? "" : pct), color: series.color };
        }),
        guide: hasBars ? { x: x0, y: plot.y, w: x1 - x0, h: plot.h } : { x: cx(i), y: plot.y, w: 0, h: plot.h },
      });
      targetsLayer.push(el("rect", { x: x0, y: plot.y, width: x1 - x0, height: plot.h, fill: "#000000", "fill-opacity": 0, "data-h": hit, "data-hit": 1 }));
    }

    const notes = annotate(c, {
      plot,
      value: (v) => (v >= s0.min && v <= s0.max ? py(v, 0) : null),
      fmtValue: (v, d = 0) => fmtTyped(c, v, d, cols0[0] ?? null, unit0),
      xPos: (key) => {
        const i = findCategory(P, key);
        if (i < 0) return null;
        const [a, b] = edges(i);
        return { c: cx(i), lo: a, hi: b };
      },
      point: (category, col) => {
        const i = findCategory(P, category);
        const s = P.series.findIndex((ser) => ser.col.index === col);
        if (i < 0 || s < 0 || P.series[s].values[i] === null) return null;
        const y = isStacked(s) ? py(st.to[s][i], 0) : py(P.series[s].values[i] as number, axisOf[s]);
        const slot = barIdx.indexOf(s);
        const x = slot >= 0 && !stacked ? cx(i) - groupW / 2 + slot * (barW + gap) + barW / 2 : cx(i);
        return { x, y };
      },
    });

    c.out.push(
      el("g", {}, fr.nodes),
      el("g", {}, notes.ranges),
      el("g", {}, grid),
      el("g", {}, marks),
      el("g", {}, notes.lines),
      el("g", {}, lines),
      el("g", {}, axes),
      el("g", {}, labels),
      el("g", {}, notes.over),
      el("g", {}, targetsLayer),
    );
    return true;
  };

  if (wantEndLabels) {
    const marker = c.warnings.length;
    if (run(true)) return;
    c.hits.length = 0;
    c.warnings.length = marker;
    c.out.length = 0;
  }
  run(false);
}

/** Lines keep zero in view when it is nearby or when the chart asks for it. */
function softZero(min: number, max: number, force: boolean): [number, number] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0, 1];
  if (force || (min > 0 && min <= max * 0.5) || (max < 0 && max >= min * 0.5)) return [Math.min(0, min), Math.max(0, max)];
  return [min, max];
}

/* ------------------------------------------------------------------ horizontal bars */

export function drawHorizontal(c: Ctx, P: Prepared): void {
  const { spec } = c;
  const fs = c.fs;
  const n = P.categories.length;
  const all = P.series.map((_, s) => s);
  const stack = spec.stack;
  const stacked = stack !== "none";
  const st = stackSeries(P, all, stack);
  if (stack === "percent" && hasNegative(P, all)) c.warnings.push(t("100% stacking ignores negative values."));

  let lo = Infinity;
  let hi = -Infinity;
  P.series.forEach((s, si) => {
    for (let i = 0; i < n; i++) {
      const vals = stacked ? [st.from[si][i], st.to[si][i]] : s.values[i] === null ? [] : [s.values[i] as number];
      for (const v of vals) {
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
      }
    }
  });

  const legendPos = spec.legend === "auto" ? (P.series.length > 1 ? "top" : "none") : spec.legend;
  const fr = frame(c, { items: P.series.map((s) => ({ label: s.name, color: s.color, shape: "square" as const })), pos: legendPos });
  const plot: Rect = { ...fr.plot };
  const cols = P.series.map((s) => s.col);
  const unit = stack === "percent" ? PERCENT_UNIT : sharedUnit(c, cols);

  const slots = stacked ? 1 : Math.max(1, P.series.length);
  const labelTips = !stacked && (spec.labels === "on" || (spec.labels === "auto" && P.series.length === 1));
  const labelSegments = stacked && spec.labels !== "off";

  const catW = Math.min(Math.max(0, ...P.categories.map((t) => c.measure(t, fs))), c.W * 0.3);
  const yTitle = spec.yTitle.trim();
  const tipTexts = P.series.map((s) => s.values.map((v) => (v === null ? "" : fmtData(c, v, s.col))));
  const tipW = labelTips ? Math.max(0, ...tipTexts.flat().map((t) => c.measure(t, fs, 500))) + fs * 0.8 : 0;
  const left = catW + fs * 0.8 + (yTitle ? fs * 1.7 : 0);
  const xTitleH = spec.xTitle.trim() ? fs * 1.9 : 0;
  plot.x += left;
  plot.w = Math.max(20, plot.w - left - Math.max(tipW, fs * 1.6));
  plot.y += fs * 0.2;
  plot.h = Math.max(20, plot.h - fs * 0.2 - fs * 2 - xTitleH);

  const target = clamp(Math.round(plot.w / (c.base * 7.5)), 2, 10);
  const scale = stack === "percent" ? PERCENT : scaleFor(lo, hi, true, target);
  const ticks = tickLabels(c, scale, unit);
  const px = (v: number) => plot.x + ((v - scale.min) / (scale.max - scale.min)) * plot.w;
  const zero = px(clamp(0, scale.min, scale.max));

  const band = plot.h / Math.max(1, n);
  const cy = (i: number) => plot.y + band * (i + 0.5);
  const gap = c.hair * 2;
  const groupH = Math.min(band * 0.78, slots * c.base * 2.6 + (slots - 1) * gap);
  const barH = Math.max(1, (groupH - gap * (slots - 1)) / slots);
  const radius = c.base * 0.3;

  const grid: SvgNode[] = [];
  const axes: SvgNode[] = [];
  const marks: SvgNode[] = [];
  const labels: SvgNode[] = [];
  const targetsLayer: SvgNode[] = [];

  const showV = spec.grid === "auto" || spec.grid === "vertical" || spec.grid === "both";
  const showH = spec.grid === "horizontal" || spec.grid === "both";
  let lastRight = -Infinity;
  scale.ticks.forEach((t, i) => {
    const x = px(t);
    const isBase = t === 0 || (!scale.ticks.includes(0) && i === 0);
    if (showV || isBase) grid.push(el("line", { x1: x, y1: plot.y, x2: x, y2: plot.y + plot.h, stroke: isBase ? c.ink.axis : c.ink.grid, "stroke-width": c.hair }));
    const w = c.measure(ticks[i], fs);
    if (x - w / 2 > lastRight + fs * 0.6) {
      axes.push(label(c, ticks[i], x, plot.y + plot.h + fs * 1.4, { anchor: "middle" }));
      lastRight = x + w / 2;
    }
  });
  if (showH) for (let i = 1; i < n; i++) grid.push(el("line", { x1: plot.x, y1: plot.y + band * i, x2: plot.x + plot.w, y2: plot.y + band * i, stroke: c.ink.grid, "stroke-width": c.hair }));
  if (spec.xTitle.trim()) axes.push(label(c, spec.xTitle.trim(), plot.x + plot.w / 2, plot.y + plot.h + fs * 2 + fs * 1.1, { anchor: "middle" }));
  if (yTitle) axes.push(label(c, truncate(yTitle, plot.h, fs, 400, c.measure), fr.plot.x + fs * 0.85, plot.y + plot.h / 2, { anchor: "middle", rotate: -90 }));

  const every = Math.max(1, Math.ceil((fs * 1.15) / band));
  for (let i = 0; i < n; i += every) {
    axes.push(label(c, truncate(P.categories[i], catW, fs, 400, c.measure), plot.x - fs * 0.7, cy(i) + fs * 0.35, { anchor: "end", fill: c.ink.ink }));
  }

  P.series.forEach((series, s) => {
    for (let i = 0; i < n; i++) {
      const v = series.values[i];
      if (v === null) continue;
      if (stacked) {
        const a = st.from[s][i];
        const b = st.to[s][i];
        if (a === b) continue;
        let x0 = px(a);
        const x1 = px(b);
        if (a !== 0 && Math.abs(x1 - x0) > gap * 1.5) x0 += b > a ? gap : -gap;
        const outer = !all.slice(s + 1).some((o) => {
          const ov = st.to[o][i] - st.from[o][i];
          return ov !== 0 && ov > 0 === b > a;
        });
        const x = Math.min(x0, x1);
        const w = Math.abs(x1 - x0);
        marks.push(bar(x, cy(i) - barH / 2, w, barH, radius, outer ? (b > a ? "right" : "left") : "none", { fill: series.color }));
        if (labelSegments) {
          const text = stack === "percent" ? fmtData(c, st.share[s][i] ?? 0, null, PERCENT_UNIT) : tipTexts[s][i];
          if (barH >= fs * 1.25 && c.measure(text, fs * 0.92, 500) <= w - fs * 0.6) {
            labels.push(label(c, text, x + w / 2, cy(i) + fs * 0.33, { anchor: "middle", size: fs * 0.92, weight: 500, fill: inkOn(series.color) }));
          }
        }
      } else {
        const y = cy(i) - groupH / 2 + s * (barH + gap);
        const x = px(v);
        marks.push(bar(Math.min(x, zero), y, Math.abs(x - zero), barH, radius, v >= 0 ? "right" : "left", { fill: series.color }));
        if (labelTips && (barH + gap >= fs * 1.05 || slots === 1)) {
          labels.push(label(c, tipTexts[s][i], v >= 0 ? x + fs * 0.4 : x - fs * 0.4, y + barH / 2 + fs * 0.35, { anchor: v >= 0 ? "start" : "end", weight: 500, fill: c.ink.ink }));
        }
      }
    }
  });

  for (let i = 0; i < n; i++) {
    const hit = addHit(c, {
      title: P.categories[i],
      rows: P.series.map((series, s) => {
        const v = series.values[i];
        const pct = stack === "percent" && st.share[s][i] !== null ? ` (${fmtData(c, st.share[s][i] as number, null, PERCENT_UNIT)})` : "";
        return { label: series.name, value: fmtFull(c, v, series.col) + (v === null ? "" : pct), color: series.color };
      }),
      guide: { x: plot.x, y: plot.y + band * i, w: plot.w, h: band },
    });
    targetsLayer.push(el("rect", { x: fr.plot.x, y: plot.y + band * i, width: fr.plot.w, height: band, fill: "#000000", "fill-opacity": 0, "data-h": hit, "data-hit": 1 }));
  }

  const notes = annotate(c, {
    plot,
    horizontal: true,
    value: (v) => (v >= scale.min && v <= scale.max ? px(v) : null),
    fmtValue: (v, d = 0) => fmtTyped(c, v, d, cols[0] ?? null, unit),
    xPos: (key) => {
      const i = findCategory(P, key);
      return i < 0 ? null : { c: cy(i), lo: plot.y + band * i, hi: plot.y + band * (i + 1) };
    },
    point: (category, col) => {
      const i = findCategory(P, category);
      const s = P.series.findIndex((ser) => ser.col.index === col);
      if (i < 0 || s < 0 || P.series[s].values[i] === null) return null;
      const x = stacked ? px(st.to[s][i]) : px(P.series[s].values[i] as number);
      return { x, y: stacked ? cy(i) : cy(i) - groupH / 2 + s * (barH + gap) + barH / 2 };
    },
  });

  c.out.push(
    el("g", {}, fr.nodes),
    el("g", {}, notes.ranges),
    el("g", {}, grid),
    el("g", {}, marks),
    el("g", {}, notes.lines),
    el("g", {}, axes),
    el("g", {}, labels),
    el("g", {}, notes.over),
    el("g", {}, targetsLayer),
  );
}
