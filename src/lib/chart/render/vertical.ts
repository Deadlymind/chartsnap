import { t } from "@/i18n";
import { niceScaleFixed, type Scale } from "../format";
import { parseNumber, type ParsedNumber } from "../numbers";
import { inkOn } from "../palettes";
import { comparable } from "../shape";
import { el, truncate, type SvgNode } from "../svg";
import { trendOf } from "../trend";
import type { StackMode } from "../types";
import { annotate, hasLevels } from "./annotate";
import { PERCENT, PERCENT_UNIT, countsWhole, drawNames, gutter, onLines, planNames, softZero, valueAxis, valueScale } from "./axis";
import { addHit, addMark, fmtData, fmtFull, fmtTyped, inFocus, inFull, label, layer, sharedUnit, startOver, tickLabels, toneOf, type Ctx, type Prepared, type Unit } from "./context";
import { frame, legendAt, type LegendItem } from "./frame";
import { clearest, flag, overlap, take } from "./placing";
import { alongX, sideBySide } from "./places";
import { bar, clamp, curve, r2, spread, straightened, within, type Pt, type Rect } from "./shapes";
import { crowned, findCategory, hasNegative, isOuter, shareText, stackSeries, stretchMean, warnOfHoles, type Stacked } from "./stack";

type Role = "bar" | "line" | "area";

interface Plan {
  P: Prepared;
  n: number;
  roles: Role[];
  /** Series drawn as bars, in slot order. */
  bars: number[];
  stack: StackMode;
  st: Stacked;
  isStacked: (s: number) => boolean;
  /** Places where a stack of areas has a gap, because one of its values is missing. */
  holes: boolean[];
  /** 1 for lines on their own axis at the right. */
  axisOf: number[];
  dual: boolean;
  /** Where the points stand: at their date, their number or their month. Null for even steps. */
  xs: number[] | null;
  lo: number[];
  hi: number[];
  zero: boolean;
}

function makePlan(c: Ctx, input: Prepared): Plan {
  const { spec } = c;
  const { type } = spec;
  const lineSet = new Set(spec.lineSeries);
  const roles: Role[] = input.series.map((s) => (type === "column" ? "bar" : type === "line" ? "line" : type === "area" ? "area" : lineSet.has(s.col.index) ? "line" : "bar"));
  if (type === "combo" && roles.length > 1 && !roles.includes("line")) roles[roles.length - 1] = "line";
  if (type === "combo" && roles.length > 0 && !roles.includes("bar")) roles[0] = "bar";
  const bars = roles.map((_, s) => s).filter((s) => roles[s] === "bar");
  const stack: StackMode = type === "line" ? "none" : type === "combo" && spec.stack === "percent" ? "stacked" : spec.stack;
  // Two scales for one unit would let a small line rise above a tall bar.
  const alike = input.series.every((one, s) => roles[s] === "bar" || bars.every((b) => comparable(one.col, input.series[b].col)));
  const dual = type === "combo" && roles.includes("line") && bars.length > 0 && (spec.lineAxis === "own" || (spec.lineAxis === "auto" && !alike));
  const axisOf = roles.map((r) => (dual && r === "line" ? 1 : 0));

  const { P, xs } = bars.length > 0 ? { P: sideBySide(c, input), xs: null } : alongX(c, input);
  const n = P.categories.length;

  const stackable = roles.map((_, s) => s).filter((s) => roles[s] === (type === "area" ? "area" : "bar"));
  const stacked = stack !== "none" && stackable.length > 0;
  const st = stackSeries(P, stackable, stack);
  if (stack === "percent" && hasNegative(P, stackable)) c.warnings.push(t("100% stacking ignores negative values."));
  const isStacked = (s: number) => stacked && stackable.includes(s);
  const areas = stacked && bars.length === 0;
  const holes = P.rows.map((_, i) => areas && stackable.some((s) => P.series[s].values[i] === null));
  if (stacked) warnOfHoles(c, P, stackable, areas);

  // Value domains for the left axis (0) and, for combos with two axes, the right one (1).
  const lo = [Infinity, Infinity];
  const hi = [-Infinity, -Infinity];
  P.series.forEach((series, s) => {
    const a = axisOf[s];
    for (let i = 0; i < n; i++) {
      const v = series.values[i];
      const ends = isStacked(s) ? (holes[i] ? [] : [st.from[s][i], st.to[s][i]]) : v === null ? [] : [v];
      for (const end of ends) {
        lo[a] = Math.min(lo[a], end);
        hi[a] = Math.max(hi[a], end);
      }
    }
  });
  c.dual = dual;
  return { P, n, roles, bars, stack, st, isStacked, holes, axisOf, dual, xs, lo, hi, zero: spec.zero || roles.some((r, s) => axisOf[s] === 0 && r !== "line") };
}

/** Columns, lines, areas and their combinations: categories along the bottom, values up the side. */
export function drawVertical(c: Ctx, input: Prepared): void {
  const plan = makePlan(c, input);
  const count = plan.P.series.length;
  if (c.spec.legend === "auto" && plan.bars.length === 0 && count >= 2 && count <= 6) {
    // Names at the ends of the lines beat a legend, as long as they fit.
    const before = c.warnings.length;
    if (paint(c, plan, true)) return;
    startOver(c, before);
  }
  paint(c, plan, false);
}

function paint(c: Ctx, plan: Plan, endNames: boolean): boolean {
  const { spec, fs } = c;
  const { P, n, roles, bars, stack, st, isStacked, holes, axisOf, dual, xs } = plan;
  const hasBars = bars.length > 0;
  const stacked = hasBars && isStacked(bars[0]);
  const on = onLines(c);
  const solo = P.series.length === 1;
  /** Lines step back as a whole, and the stretch in focus is drawn on top. A line on its own is the whole chart, so it stays dark. */
  const strokeOf = (s: number) => {
    if (!c.spot?.keys || roles[s] === "bar") return toneOf(c, P, s, null, roles[s] === "line" ? c.quietLine : c.quiet);
    if (!solo && inFocus(c, P.series[s].col.index, null)) return P.series[s].color;
    return roles[s] === "area" ? c.quiet : solo ? c.ink.ink2 : c.quietLine;
  };
  /** Segments of a stack cannot turn grey: they would run together. Side by side, two greys keep the pairs apart. */
  const barTone = (s: number, i: number) => toneOf(c, P, s, stacked && P.series.length > 1 ? null : P.ids[i], bars.length > 1 && bars.indexOf(s) % 2 === 1 ? c.quietLine : c.quiet);
  const strong = (s: number) => !!c.spot && c.spot.series.length > 0 && c.spot.series.includes(P.series[s].col.index);

  const items: LegendItem[] = P.series.map((s, i) => ({ label: s.name, color: strokeOf(i), shape: roles[i] === "line" ? "line" : "square", strong: strong(i) }));
  const fr = frame(c, endNames ? { items: [], pos: "none" } : { items, pos: legendAt(c, P.series.length) });
  const plot: Rect = { ...fr.plot };
  const target = clamp(Math.round((plot.h - fs * 3) / (c.base * 3.4)), 2, 8);
  const s0 = stack === "percent" ? PERCENT : valueScale(c, plan.lo[0], plan.hi[0], { zero: plan.zero, target, bars: hasBars, areas: roles.includes("area"), whole: countsWhole(P.series.filter((_, s) => axisOf[s] === 0).map((s) => s.col)) });
  const s1 = dual ? niceScaleFixed(...softZero(plan.lo[1], plan.hi[1], spec.zero), s0.ticks.length - 1) : null;
  const scales: Scale[] = [s0, s1 ?? s0];

  const cols0 = P.series.filter((_, s) => axisOf[s] === 0).map((s) => s.col);
  const cols1 = P.series.filter((_, s) => axisOf[s] === 1).map((s) => s.col);
  const unit0 = stack === "percent" ? PERCENT_UNIT : sharedUnit(c, cols0);
  const ticks0 = tickLabels(c, s0, unit0);
  const unit1 = sharedUnit(c, cols1);
  const ticks1 = s1 ? tickLabels(c, s1, unit1) : [];
  const yTitle = spec.yTitle.trim() || (dual ? cols0.map((col) => col.name).join(", ") : "");
  const y2Title = dual ? spec.y2Title.trim() || cols1.map((col) => col.name).join(", ") : "";

  // Which marks get their value printed.
  const texts = P.series.map((series) => series.values.map((v) => (v === null ? "" : fmtData(c, v, series.col))));
  const slots = stacked ? 1 : Math.max(1, bars.length);
  const gap = c.hair * 2;
  const share = clamp(spec.barShare, 0, 1);
  const groupOf = (band: number) => (share > 0 ? Math.min(band * share, slots * c.base * 9 + (slots - 1) * gap) : Math.min(band * 0.78, slots * c.base * 3.4 + (slots - 1) * gap));
  const barOf = (band: number) => Math.max(1, (groupOf(band) - gap * (slots - 1)) / slots);
  /** Without a scale at its side a chart has more room, and has to print every number. */
  const wide = fr.plot.w / Math.max(1, n);
  const roomy = bars.every((s) => texts[s].every((text) => c.measure(text, fs, 600) <= (slots === 1 ? wide - fs * 0.3 : barOf(wide) + gap)));
  const labelBars = hasBars && !stacked && (spec.labels === "on" || (spec.labels === "auto" && bars.length === 1 && n <= 24 && roomy));
  const labelSegments = stacked && (spec.labels === "on" || (spec.labels === "auto" && n <= 16));
  const labelPoints = spec.labels === "on" && roles.some((r) => r !== "bar");
  /** Numbers of bars stand at their feet, out of the way of lines. */
  const atFoot = spec.labelAt === "foot" || spec.trend !== "none" || hasLevels(spec);
  // Bars that carry their own numbers need neither grid nor scale.
  const bare = on && labelBars && roomy && spec.grid === "auto" && !spec.yTitle.trim() && bars.length === P.series.length && spec.trend === "none";

  // On a small chart a fifth of the width is not enough for one word.
  const names = P.series.map((s) => truncate(s.name, Math.min(c.W * 0.34, Math.max(c.W * 0.22, fs * 9)), fs, 600, c.measure));
  const left = bare ? 0 : Math.min(gutter(c, ticks0, yTitle), plot.w * 0.4);
  let right = on || bare ? 0 : fs * 0.8;
  if (s1) right = gutter(c, ticks1, y2Title);
  if (endNames) right = Math.max(...names.map((name) => c.measure(name, fs, 600))) + fs * 1.1;
  // Where there is no room for all the numbers, the one that the headline is about is still printed.
  const told = stacked || labelBars ? [] : crowned(c, P, bars);
  const topExtra = labelBars || labelPoints || told.length > 0 || (on && !bare) ? fs * 1.6 : fs * 0.6;
  plot.x += left;
  plot.w = Math.max(20, plot.w - left - right);
  plot.y += topExtra;
  plot.h -= topExtra;

  // Horizontal positions.
  const band = plot.w / Math.max(1, n);
  const inset = Math.min(c.base * 0.9, plot.w * 0.04);
  const xAt = (v: number) => (xs ? plot.x + inset + ((v - xs[0]) / (xs[n - 1] - xs[0])) * (plot.w - inset * 2) : plot.x);
  const cx = (i: number): number => {
    if (hasBars) return plot.x + band * (i + 0.5);
    if (xs) return xAt(xs[i]);
    return n === 1 ? plot.x + plot.w / 2 : plot.x + inset + (i / (n - 1)) * (plot.w - inset * 2);
  };
  const edges = (i: number): [number, number] => {
    if (hasBars) return [plot.x + band * i, plot.x + band * (i + 1)];
    return [i === 0 ? plot.x : (cx(i - 1) + cx(i)) / 2, i === n - 1 ? plot.x + plot.w : (cx(i) + cx(i + 1)) / 2];
  };
  const xTitle = spec.xTitle.trim();
  const xPlan = planNames(c, P, band, { bars: hasBars, continuous: xs !== null && P.xKind !== "text", bounds: [fr.plot.x, endNames ? plot.x + plot.w + right : c.W - c.pad * 0.6], at: xs ? xAt : undefined });
  plot.h = Math.max(20, plot.h - xPlan.height - (xTitle ? fs * 1.9 : 0));
  // Below zero the numbers hang under their bars and points, so the lowest one needs room above the names.
  const hanging = s0.min < 0 && ((labelBars && !atFoot) || labelPoints);
  const dip = hanging ? clamp(fs * 1.75 - ((plan.lo[0] - s0.min) / (s0.max - s0.min)) * plot.h, 0, plot.h * 0.3) : 0;
  plot.h -= dip;
  const under = plot.y + plot.h + dip;

  /** The height of a value, even beyond the ends of the axis. */
  const height = (v: number, axis = 0) => plot.y + plot.h - ((v - scales[axis].min) / (scales[axis].max - scales[axis].min)) * plot.h;
  const py = (v: number, axis = 0) => height(clamp(v, scales[axis].min, scales[axis].max), axis);
  const zero = py(0);
  const topOf = (s: number, i: number) => (isStacked(s) ? py(st.to[s][i]) : py(P.series[s].values[i] ?? 0, axisOf[s]));

  // Names at the line ends: keep them only if each stays next to its line.
  let endY: number[] = [];
  if (endNames) {
    if (P.series.some((s) => s.values[n - 1] === null)) return false;
    const targets = P.series.map((_, s) => (isStacked(s) ? (py(st.from[s][n - 1]) + py(st.to[s][n - 1])) / 2 : topOf(s, n - 1)));
    endY = spread(targets, fs * 1.2, plot.y, plot.y + plot.h - fs * 0.55);
    if (endY.some((y, s) => Math.abs(y - targets[s]) > fs * 1.4)) return false;
  }

  c.plot = plot;
  c.axis = { dir: "y", min: s0.min, max: s0.max, from: plot.y + plot.h, to: plot.y };
  const areas: SvgNode[] = [];
  const marks: SvgNode[] = [];
  const lines: SvgNode[] = [];
  const words: SvgNode[] = [];
  const targets: SvgNode[] = [];

  const showH = !bare && ["auto", "horizontal", "both"].includes(spec.grid);
  const axisLeft = valueAxis(c, { frame: fr.plot, plot, scale: s0, texts: bare ? s0.ticks.map(() => "") : ticks0, title: yTitle, y: (v) => py(v), side: "left", lines: showH });
  const axisRight = s1 ? valueAxis(c, { frame: fr.plot, plot, scale: s1, texts: ticks1, title: y2Title, y: (v) => py(v, 1), side: "right", lines: false }) : { grid: [], words: [] };
  const grid = [...axisLeft.grid];
  const xLabels = xPlan.labels(cx);
  if (spec.grid === "vertical" || spec.grid === "both") {
    for (const name of xLabels) {
      const x = name.i >= 0 ? cx(name.i) : name.x;
      grid.push(el("line", { x1: x, y1: plot.y, x2: x, y2: plot.y + plot.h, stroke: c.ink.grid, "stroke-width": c.hair }));
    }
  }
  const axes = [...axisLeft.words, ...axisRight.words, ...drawNames(c, xPlan, xLabels, under, (i) => i >= 0 && !!c.spot?.keys?.has(P.ids[i]))];
  if (xTitle) axes.push(label(c, truncate(xTitle, plot.w, fs, 400, c.measure), plot.x + plot.w / 2, under + xPlan.height + fs * 1.1, { anchor: "middle" }));

  /* ---- bars */
  const groupW = groupOf(band);
  const barW = barOf(band);
  const radius = spec.round ? c.base * 0.3 : 0;
  /** Numbers that were asked for and found no room. */
  let lost = 0;
  const slotX = (s: number, i: number) => (stacked ? cx(i) - barW / 2 : cx(i) - groupW / 2 + bars.indexOf(s) * (barW + gap));
  bars.forEach((s, slot) => {
    const series = P.series[s];
    for (let i = 0; i < n; i++) {
      const v = series.values[i];
      if (v === null) continue;
      const fill = barTone(s, i);
      const x = slotX(s, i);
      if (stacked) {
        const a = st.from[s][i];
        const b = st.to[s][i];
        if (a === b) continue;
        let y0 = py(a);
        const y1 = py(b);
        if (a !== 0 && Math.abs(y1 - y0) > gap * 1.5) y0 += b > a ? -gap : gap;
        const box = { x, y: Math.min(y0, y1), w: barW, h: Math.abs(y1 - y0) };
        marks.push(bar(box.x, box.y, box.w, box.h, radius, isOuter(st, bars.slice(slot + 1), i, b > a) ? (b > a ? "top" : "bottom") : "none", { fill }));
        addMark(c, P, s, i, fill, { kind: "box", ...box }, { x: cx(i), y: y1 });
        if (labelSegments) {
          const text = stack === "percent" ? shareText(c, st, s, i) : texts[s][i];
          if (box.h >= fs * 1.5 && c.measure(text, fs * 0.92, 600) <= barW - fs * 0.3) words.push(label(c, text, cx(i), box.y + box.h / 2 + fs * 0.33, { anchor: "middle", size: fs * 0.92, weight: 600, fill: inkOn(fill) }));
        }
        continue;
      }
      const y = py(v);
      const box = { x, y: Math.min(y, zero), w: barW, h: Math.abs(y - zero) };
      marks.push(bar(box.x, box.y, box.w, box.h, radius, v >= 0 ? "top" : "bottom", { fill }));
      addMark(c, P, s, i, fill, { kind: "box", ...box }, { x: x + barW / 2, y });
      const text = texts[s][i];
      if (!labelBars) continue;
      const w = c.measure(text, fs, 600);
      const near = !c.spot || inFocus(c, series.col.index, P.ids[i]);
      const foot = atFoot && box.h >= fs * 2 && w <= barW - fs * 0.3;
      const at = { x: x + barW / 2, y: foot ? (v >= 0 ? zero - fs * 0.55 : zero + fs * 1.25) : v >= 0 ? y - fs * 0.45 : y + fs * 1.15 };
      const spot = { x: at.x - w / 2, y: at.y - fs * 0.85, w, h: fs * 1.1 };
      // A number may be a little wider than its bar, as long as the one beside it stands higher or lower.
      if (w > (slots === 1 ? band : barW + gap * 2 + fs * 0.4) || c.taken.some((other) => overlap(spot, other) > w * fs * 0.02)) {
        lost++;
        continue;
      }
      words.push(label(c, text, at.x, at.y, { anchor: "middle", weight: near ? 600 : 400, fill: foot ? inkOn(fill) : near ? c.ink.ink : c.ink.ink2 }));
      c.taken.push(spot);
    }
  });
  for (const { s, i } of told) {
    const { values, col } = P.series[s];
    const v = values[i] as number;
    const weight = 700;
    const text = c.measure(texts[s][i], fs, weight) <= plot.w * 0.4 ? texts[s][i] : fmtData(c, v, col, undefined, true);
    const [w, h] = [c.measure(text, fs, weight), fs * 1.2];
    const x = clamp(slotX(s, i) + barW / 2 - w / 2, plot.x, Math.max(plot.x, plot.x + plot.w - w));
    // Over the tallest of the bars that the number is wider than.
    const beside = c.marks.flatMap(({ shape }) => (shape.kind === "box" && shape.x < x + w && shape.x + shape.w > x ? [shape] : []));
    const y = v >= 0 ? Math.min(zero, ...beside.map((box) => box.y)) - h - fs * 0.2 : Math.max(zero, ...beside.map((box) => box.y + box.h)) + fs * 0.2;
    words.push(...flag(c, text, { x, y, w, h }, { weight, fill: c.ink.ink }));
  }

  /* ---- areas and lines */
  const dotR = c.lineW * 1.7;
  const widthOf = (s: number) => c.lineW * (solo ? 1.3 : strong(s) ? 1.25 : 1);
  const dot = (p: Pt, color: string, r = dotR) => el("circle", { cx: p.x, cy: p.y, r, fill: color, stroke: spec.transparent ? undefined : c.ink.surface, "stroke-width": spec.transparent ? undefined : c.hair * 1.5 });
  const stroke = (pts: Pt[], color: string, width = c.lineW) => el("path", { d: curve(pts, spec.smooth), fill: "none", stroke: color, "stroke-width": width, "stroke-linejoin": "round", "stroke-linecap": spec.round ? "round" : "butt" });
  const middle = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  /** Runs of consecutive points, split at missing values. */
  const runs = (s: number): { pts: Pt[]; idx: number[] }[] => {
    const out: { pts: Pt[]; idx: number[] }[] = [];
    let cur: { pts: Pt[]; idx: number[] } | null = null;
    for (let i = 0; i < n; i++) {
      // A place that is empty because its date is missing is no gap in the line. An empty cell is one.
      if (P.rows[i] < 0) continue;
      if (P.series[s].values[i] === null || holes[i]) {
        cur = null;
        continue;
      }
      if (!cur) out.push((cur = { pts: [], idx: [] }));
      cur.pts.push({ x: cx(i), y: topOf(s, i) });
      cur.idx.push(i);
    }
    return out;
  };
  // Lines in focus are drawn last, on top of the others.
  const order = P.series.map((_, s) => s).sort((a, b) => Number(!!c.spot && inFocus(c, P.series[a].col.index, null)) - Number(!!c.spot && inFocus(c, P.series[b].col.index, null)) || a - b);
  for (const s of order) {
    if (roles[s] === "bar") continue;
    const series = P.series[s];
    const color = strokeOf(s);
    const filled = roles[s] === "area";
    for (const run of runs(s)) {
      const { pts, idx } = run;
      const floor = (i: number) => (isStacked(s) ? py(st.from[s][i]) : zero);
      idx.forEach((i, k) => {
        const p = pts[k];
        const stretch = [...(k > 0 ? [middle(pts[k - 1], p)] : []), p, ...(k < pts.length - 1 ? [middle(p, pts[k + 1])] : [])];
        const low = [...(k > 0 ? [{ x: (pts[k - 1].x + p.x) / 2, y: (floor(idx[k - 1]) + floor(i)) / 2 }] : []), { x: p.x, y: floor(i) }, ...(k < pts.length - 1 ? [{ x: (p.x + pts[k + 1].x) / 2, y: (floor(i) + floor(idx[k + 1])) / 2 }] : [])];
        addMark(c, P, s, i, color, filled ? { kind: "slab", top: stretch, low } : { kind: "strip", pts: stretch, width: widthOf(s) }, p);
      });
      if (filled && pts.length > 1) {
        const back = idx.map((i, k) => ({ x: pts[k].x, y: floor(i) })).reverse();
        const d = isStacked(s)
          ? `${curve(pts, spec.smooth)}${curve(back, spec.smooth, "L")}Z`
          : `${curve(pts, spec.smooth)}L${r2(back[0].x)} ${r2(zero)}L${r2(back[back.length - 1].x)} ${r2(zero)}Z`;
        areas.push(el("path", { d, fill: color, "fill-opacity": isStacked(s) ? (on ? 1 : 0.86) : on && solo ? 0.9 : 0.16, stroke: isStacked(s) && !spec.transparent ? c.ink.surface : undefined, "stroke-width": isStacked(s) && !spec.transparent ? c.hair : undefined }));
      }
      // On top of bars a line needs an edge of paper to stay visible.
      if (hasBars && pts.length > 1 && !spec.transparent) lines.push(stroke(pts, c.ink.surface, c.lineW * 2.4));
      if (!isStacked(s) && pts.length > 1) lines.push(stroke(pts, color, widthOf(s)));
      if (spec.points || pts.length === 1) pts.forEach((p) => lines.push(dot(p, color)));
      if (c.spot?.keys && inFocus(c, series.col.index, null)) {
        // The stretch the headline is about, in the accent colour on top of its own line.
        const hot = idx.map((i) => c.spot?.keys?.has(P.ids[i]) ?? false);
        for (let k = 0; k < idx.length; k++) {
          if (!hot[k] || (k > 0 && hot[k - 1])) continue;
          let end = k;
          while (end + 1 < idx.length && hot[end + 1]) end++;
          const part = pts.slice(k, end + 1);
          if (filled && !isStacked(s) && part.length > 1) areas.push(el("path", { d: `${curve(part, spec.smooth)}L${r2(part[part.length - 1].x)} ${r2(zero)}L${r2(part[0].x)} ${r2(zero)}Z`, fill: c.accent, "fill-opacity": on && solo ? 0.9 : 0.16 }));
          if (part.length > 1) lines.push(stroke(part, c.accent, c.lineW * 1.7));
          else lines.push(dot(pts[k], c.accent, dotR * 1.25));
        }
      }
    }
  }

  /** The average of a stretch, and how far its line reaches. */
  const meanOf = (from: string, to: string, col: number) => {
    const at = stretchMean(P, from, to, col);
    const s = P.series.findIndex((series) => series.col.index === col);
    // The segments of a stack float, all but the lowest, and a line of shares has no average in the numbers of the table.
    if (!at || (isStacked(s) && (stack === "percent" || s !== roles.findIndex((_, one) => isStacked(one))))) return null;
    return hasBars
      ? { value: at.value, axis: axisOf[s], lo: cx(at.first) - groupW / 2 - fs * 0.25, hi: cx(at.last) + groupW / 2 + fs * 0.25 }
      : { value: at.value, axis: axisOf[s], lo: cx(at.first), hi: cx(at.last) };
  };

  /** "4%" belongs to the axis of the percentages. A value without a unit belongs to the bars. */
  const axisFor = ({ prefix, suffix }: Pick<ParsedNumber, "prefix" | "suffix">) => {
    const is = (unit: Unit) => prefix.trim() === unit.prefix.trim() && suffix.trim() === unit.suffix.trim();
    return dual && prefix + suffix !== "" && is(unit1) && !is(unit0) ? 1 : 0;
  };

  // Values on points: every one when there are few, otherwise the last.
  if (labelPoints) {
    // Averages and other level lines are drawn later, but they run close to the points. So they claim their room first.
    const across = (value: number, axis = 0) => ({ value, axis, lo: plot.x, hi: plot.x + plot.w });
    const typed = (text: string) => {
      const value = parseNumber(text, c.ds.decimal);
      return value && across(value.value, axisFor(value));
    };
    const levels = [
      s0.min < 0 && s0.max > 0 ? across(0) : null,
      ...spec.annotations.map((a) => (a.kind === "mean" ? meanOf(a.from, a.to, a.series) : a.kind === "line" && a.axis === "value" ? typed(a.value) : null)),
    ].flatMap((at) => (at && at.value >= scales[at.axis].min && at.value <= scales[at.axis].max ? [{ ...at, y: py(at.value, at.axis) }] : []));
    c.paths.push(...levels.map(({ lo, hi, y }) => [{ x: lo, y }, { x: hi, y }]));
    // What the headline is about has the first choice of places.
    for (const s of [...order].reverse()) {
      const series = P.series[s];
      if (roles[s] === "bar") continue;
      const idx = series.values.flatMap((v, i) => (v === null || holes[i] ? [] : [i]));
      for (const i of n <= 12 ? idx : idx.slice(-1)) {
        const v = series.values[i] as number;
        if (isStacked(s)) {
          // Inside its own area, where nobody can take it for the number of the next one.
          const text = stack === "percent" ? shareText(c, st, s, i) : texts[s][i];
          const w = c.measure(text, fs * 0.92, 600);
          const [low, high] = [py(st.from[s][i]), py(st.to[s][i])];
          const spot = { x: clamp(cx(i) - w / 2, plot.x + fs * 0.3, Math.max(plot.x + fs * 0.3, plot.x + plot.w - w - fs * 0.3)), y: (low + high) / 2 - fs * 0.55, w, h: fs * 1.1 };
          if (Math.abs(low - high) < fs * 1.5 || c.taken.some((other) => overlap(spot, other) > 0)) lost++;
          else {
            words.push(label(c, text, spot.x + w / 2, spot.y + fs * 0.88, { anchor: "middle", size: fs * 0.92, weight: 600, fill: inkOn(strokeOf(s)) }));
            c.taken.push(spot);
          }
          continue;
        }
        if (endNames && i === n - 1) continue;
        const text = texts[s][i];
        const w = c.measure(text, fs, 600);
        const top = topOf(s, i);
        const box = (aside: number, y: number): Rect => ({ x: clamp(cx(i) + aside * fs - w / 2, plot.x, plot.x + plot.w + right - w - 2), y: y - fs * 0.85, w, h: fs * 1.1 });
        // As much air below a point as above it, enough for the ring that a point has while it can be pulled.
        const above = (aside: number, lift = 0) => box(aside, top - fs * (0.72 + lift));
        const below = (aside: number, drop = 0) => box(aside, top + fs * (1.44 + drop));
        const free = (one: Rect) => one.y + one.h <= under;
        // Where two lines run close together, the number of the upper one stands above and that of the lower one below.
        const gaps = P.series.map((other, o) => (roles[o] === "bar" || other.values[i] === null ? 0 : topOf(o, i) - top)).filter((gapTo) => Math.abs(gapTo) < fs * 2.4);
        const upper = gaps.some((gapTo) => gapTo < 0);
        const lower = gaps.some((gapTo) => gapTo > 0);
        const wanted = upper === lower ? [above, below] : upper ? [below] : [above];
        // The filled side of an area is no place for words.
        const solid = roles[s] === "area" && on && solo;
        const open = (solid ? (v < 0 ? [below] : [above]) : wanted).filter((side) => side === above || free(below(0)));
        const sides = open.length > 0 ? open : [above];
        const spots = [
          ...sides.map((side) => side(0)),
          ...sides.flatMap((side) => [side(0.8), side(-0.8)]),
          ...(sides[0] === above ? levels.filter(({ y }) => y < top && top - y < fs * 2.5).map(({ y }) => box(0, y - fs * 0.4)) : []),
          ...sides.flatMap((side) => [side(0, 0.6), side(0, 1.2)]),
        ].filter(free);
        const spot = clearest(c, spots);
        // With many lines a missing number is better than two on top of each other.
        if (c.taken.some((other) => overlap(spot, other) > w * fs * 0.05)) {
          lost++;
          continue;
        }
        // On top of bars a number needs paper behind it.
        if (hasBars) words.push(...flag(c, text, spot, { weight: 600, fill: c.ink.ink }));
        else {
          words.push(label(c, text, spot.x + w / 2, spot.y + fs * 0.85, { anchor: "middle", weight: 600, fill: c.ink.ink }));
          c.taken.push(spot);
        }
      }
    }
  }
  if (lost > 0) c.warnings.push(t("Some numbers are left out, because they would cover each other."));
  if (endNames) {
    P.series.forEach((series, s) => {
      const x = plot.x + plot.w + fs * 0.1;
      const last = { x: cx(n - 1), y: topOf(s, n - 1) };
      if (!isStacked(s)) lines.push(dot(last, strokeOf(s)));
      const y = endY[s];
      if (Math.abs(y - last.y) > fs * 0.5 && !isStacked(s)) lines.push(el("line", { x1: last.x + dotR * 1.5, y1: last.y, x2: x + fs * 0.35, y2: y, stroke: c.ink.axis, "stroke-width": c.hair }));
      if (isStacked(s)) words.push(el("rect", { x: x + fs * 0.1, y: y - fs * 0.35, width: fs * 0.62, height: fs * 0.7, fill: strokeOf(s) }));
      const main = !c.spot || strong(s) || c.spot.series.length === 0;
      words.push(label(c, names[s], x + (isStacked(s) ? fs * 0.95 : fs * 0.5), y + fs * 0.35, { weight: main ? 600 : 400, fill: main ? c.ink.ink : c.ink.ink2 }));
      take(c, series.name, x + fs * 0.5, y + fs * 0.35, { weight: 600 });
    });
  }

  /* ---- trend */
  const overlay: SvgNode[] = [];
  if (spec.trend !== "none" && hasBars && spec.sort !== "none") c.warnings.push(t("Bars in order of size have no trend. Set their order to “As in data” to see one."));
  else if (spec.trend !== "none") {
    const kind = (P.xKind === "date" || P.xKind === "number") && P.xNum.every((x) => x !== null) ? P.xKind : "step";
    const places = kind === "step" ? P.categories.map((_, i) => (xs ? xs[i] : i) + 1) : (P.xNum as number[]);
    // An average of the last few looks back in time, also in a table with the newest row first.
    const along = places.map((_, i) => i).sort((a, b) => places[a] - places[b] || a - b);
    // What stands on a stack with a missing value, nobody knows.
    const whole = (i: number) => P.series.reduce<number | null>((sum, series, s) => (!isStacked(s) || sum === null ? sum : series.values[i] === null ? null : sum + (series.values[i] as number)), 0);
    const rows = P.series.some((_, s) => isStacked(s)) ? [{ s: -1, values: P.categories.map((_, i) => whole(i)) }] : P.series.map((series, s) => ({ s, values: series.values }));
    const shown = rows.filter((row) => row.s < 0 || !c.spot || c.spot.series.length === 0 || c.spot.series.includes(P.series[row.s].col.index)).slice(0, 4);
    for (const row of stack === "percent" ? [] : shown) {
      const trend = trendOf(spec, kind, along.map((i) => places[i]), along.map((i) => row.values[i]));
      if (!trend) continue;
      const axis = row.s < 0 ? 0 : axisOf[row.s];
      const all = along.flatMap((i, k) => (trend.values[k] === null ? [] : [{ x: cx(i), y: height(trend.values[k] as number, axis) }]));
      // The line goes through its own value at every place, and ends where the chart does.
      const parts = within(all, plot.y, plot.y + plot.h).map(straightened);
      const pts = all.filter((p) => p.y >= plot.y && p.y <= plot.y + plot.h);
      const tone = solo || row.s < 0 ? c.ink.ink : strokeOf(row.s);
      for (const part of parts) overlay.push(el("path", { d: curve(part, false), fill: "none", stroke: tone, "stroke-width": c.hair * 2, "stroke-dasharray": trend.line ? `${r2(c.base * 0.5)} ${r2(c.base * 0.33)}` : undefined, "stroke-linejoin": "round" }));
      c.paths.push(...parts);
      c.trends.push({ name: row.s < 0 ? t("Total") : P.series[row.s].name, text: trend.text, equation: trend.equation, meaning: trend.meaning });
      if (!spec.equation) continue;
      const w = c.measure(trend.text, fs, 600);
      const h = fs * 1.35;
      const boxes = pts.slice().reverse().flatMap((p) => [
        { x: clamp(p.x - w, plot.x, plot.x + plot.w - w), y: p.y - h - fs * 0.35, w, h },
        { x: clamp(p.x - w, plot.x, plot.x + plot.w - w), y: p.y + fs * 0.35, w, h },
      ]).filter((box) => box.y > plot.y - fs * 1.4 && box.y + h < plot.y + plot.h);
      if (boxes.length > 0) overlay.push(...flag(c, trend.text, clearest(c, boxes.slice(0, 80)), { weight: 600, fill: c.ink.ink }));
    }
  }

  // Hover targets: one per category, listing every series.
  for (let i = 0; i < n; i++) {
    if (P.rows[i] < 0) continue;
    const [x0, x1] = edges(i);
    const hit = addHit(c, {
      title: inFull(P, i),
      rows: P.series.map((series, s) => {
        const v = series.values[i];
        const part = stack === "percent" && isStacked(s) && st.share[s][i] !== null ? ` (${shareText(c, st, s, i)})` : "";
        return { label: series.name, value: fmtFull(c, v, series.col) + part, color: roles[s] === "bar" ? barTone(s, i) : strokeOf(s) };
      }),
      guide: hasBars ? { x: x0, y: plot.y, w: x1 - x0, h: plot.h } : { x: cx(i), y: plot.y, w: 0, h: plot.h },
    });
    targets.push(el("rect", { x: x0, y: plot.y, width: x1 - x0, height: plot.h, fill: "#000000", "fill-opacity": 0, "data-h": hit, "data-hit": 1 }));
  }

  const notes = annotate(c, {
    plot,
    value: (v, axis = 0) => (v >= scales[axis].min && v <= scales[axis].max ? py(v, axis) : null),
    fmtValue: (v, d = 0, axis = 0) => (axis === 1 ? fmtTyped(c, v, d, cols1[0] ?? null, unit1) : fmtTyped(c, v, d, cols0[0] ?? null, unit0)),
    axisOf: axisFor,
    xPos: (key) => {
      const i = findCategory(P, key);
      if (i < 0) return null;
      const [a, b] = edges(i);
      return { c: cx(i), lo: a, hi: b };
    },
    point: (category, col) => {
      const i = findCategory(P, category);
      const s = P.series.findIndex((series) => series.col.index === col);
      if (i < 0 || s < 0 || P.series[s].values[i] === null || (isStacked(s) && holes[i])) return null;
      const isBar = roles[s] === "bar";
      return { x: isBar ? slotX(s, i) + barW / 2 : cx(i), y: topOf(s, i), bar: isBar, below: isBar && (P.series[s].values[i] as number) < 0 };
    },
    mean: meanOf,
  });

  c.out.push(
    layer("frame", fr.nodes),
    layer("grid", [...notes.ranges, ...grid, ...axes]),
    layer("marks", [...areas, ...marks]),
    // The zero line runs over the feet of the bars.
    layer("marks", lines),
    layer("words", [...notes.lines, ...overlay, ...words, ...notes.over]),
    layer("targets", targets),
  );
  return true;
}
