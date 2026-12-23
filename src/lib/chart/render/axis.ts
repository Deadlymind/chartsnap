import { t } from "@/i18n";
import { dateTicks } from "../dates";
import { niceScale, niceStep, pinScale, type Scale } from "../format";
import { el, truncate, wrapText, type SvgNode } from "../svg";
import { label, printed, type Ctx, type Prepared, type Unit } from "./context";
import type { Column } from "../types";
import { clamp, type Rect } from "./shapes";

export const PERCENT: Scale = { min: 0, max: 100, step: 25, ticks: [0, 25, 50, 75, 100] };
export const PERCENT_UNIT: Unit = { prefix: "", suffix: "%" };

/** Axis bounds: bars always include zero; lines include it when it is close anyway or when asked. */
export function softZero(min: number, max: number, force: boolean): [number, number] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0, 1];
  if (force || (min > 0 && min <= max * 0.5) || (max < 0 && max >= min * 0.5)) return [Math.min(0, min), Math.max(0, max)];
  return [min, max];
}

/** Umbrellas are counted in ones, so their axis has no halves. */
export const countsWhole = (cols: Column[]) => cols.every((col) => col.decimals === 0);

export const scaleFor = (min: number, max: number, forceZero: boolean, target: number, whole: boolean): Scale => niceScale(...softZero(min, max, forceZero), target, whole);

/** The value axis with the limits set by hand, if they make sense for this chart. */
export function valueScale(c: Ctx, lo: number, hi: number, o: { zero: boolean; target: number; bars: boolean; areas?: boolean; whole: boolean }): Scale {
  const { spec } = c;
  let { axisMin, axisMax } = spec;
  if ((o.bars || o.areas) && !spec.cut && ((axisMin !== null && axisMin > 0) || (axisMax !== null && axisMax < 0))) {
    c.warnings.push(o.bars ? t("Bars start at zero, because their length is the value. Use a line chart to zoom in.") : t("Areas start at zero, because their height is the value. Use a line chart to zoom in."));
    if (axisMin !== null && axisMin > 0) axisMin = null;
    if (axisMax !== null && axisMax < 0) axisMax = null;
  }
  const scale = pinScale(scaleFor(lo, hi, o.zero && !spec.cut, o.target, o.whole), axisMin, axisMax, o.target, o.whole);
  if (!spec.cut && (lo < scale.min || hi > scale.max)) c.warnings.push(t("Some values lie beyond the limits of the axis and are cut off."));
  return scale;
}

/** Numbers on their grid lines (the desk's way) or beside the chart. */
export const onLines = (c: Ctx) => c.spec.axisLabels === "on";

export function gutter(c: Ctx, texts: string[], title: string): number {
  const widest = Math.max(0, ...texts.map((text) => c.measure(text, c.fs)));
  return onLines(c) ? widest + c.fs * 0.9 : widest + c.fs * 0.7 + (title ? c.fs * 1.7 : 0);
}

interface ValueAxisDrawing {
  frame: Rect;
  plot: Rect;
  scale: Scale;
  texts: string[];
  title: string;
  y: (v: number) => number;
  side: "left" | "right";
  /** Draw the grid lines. The right axis shares those of the left one. */
  lines: boolean;
}

/** Grid lines and numbers of a vertical value axis. */
export function valueAxis(c: Ctx, o: ValueAxisDrawing): { grid: SvgNode[]; words: SvgNode[] } {
  const { fs } = c;
  const { plot, frame, scale } = o;
  const grid: SvgNode[] = [];
  const words: SvgNode[] = [];
  const on = onLines(c);
  const left = o.side === "left";
  const right = plot.x + plot.w;
  const hasZero = scale.ticks.includes(0);
  const floor = (y: number) => el("line", { x1: on ? frame.x : plot.x, y1: y, x2: on ? frame.x + frame.w : right, y2: y, stroke: on ? c.ink.ink : c.ink.axis, "stroke-width": on ? c.hair * 1.5 : c.hair });
  // An axis that was pinned between two round numbers still stands on a line.
  const loose = !hasZero && scale.ticks[0] !== scale.min;
  if (left && loose) grid.push(floor(o.y(scale.min)));
  scale.ticks.forEach((v, i) => {
    const y = o.y(v);
    const base = hasZero ? v === 0 : i === 0 && !loose;
    if (left && (o.lines || base)) {
      grid.push(base ? floor(y) : el("line", { x1: on ? frame.x : plot.x, y1: y, x2: on ? frame.x + frame.w : right, y2: y, stroke: c.ink.grid, "stroke-width": c.hair }));
    }
    if (on) words.push(label(c, o.texts[i], left ? frame.x : frame.x + frame.w, y - fs * 0.34, { anchor: left ? "start" : "end" }));
    else words.push(label(c, o.texts[i], left ? plot.x - fs * 0.6 : right + fs * 0.6, y + fs * 0.35, { anchor: left ? "end" : "start" }));
  });
  if (o.title && on) {
    // The title of the axis reads on from its highest number: "120 umbrellas".
    const last = o.texts.length - 1;
    const shift = c.measure(o.texts[last] ?? "", fs) + fs * 0.45;
    const y = o.y(scale.ticks[last]) - fs * 0.34;
    words.push(label(c, truncate(o.title, frame.w * 0.45, fs, 400, c.measure), left ? frame.x + shift : frame.x + frame.w - shift, y, { anchor: left ? "start" : "end" }));
  } else if (o.title) {
    const x = left ? frame.x + fs * 0.85 : frame.x + frame.w - fs * 0.3;
    words.push(label(c, truncate(o.title, plot.h, fs, 400, c.measure), x, plot.y + plot.h / 2, { anchor: "middle", rotate: -90 }));
  }
  return { grid, words };
}

/* ------------------------------------------------------------------ names along the bottom */

export interface XLabel {
  x: number;
  lines: string[];
  /** Row of `Prepared` it names, or -1 for a round number or date between the points. */
  i: number;
}

export interface XPlan {
  height: number;
  /** Degrees the names are turned by. */
  turn: number;
  /** Works out the labels once the positions are known. */
  labels: (cx: (i: number) => number) => XLabel[];
}

/** Chooses how to print the names: in one line, wrapped, thinned out, or turned when nothing else fits. */
export function planNames(c: Ctx, P: Prepared, band: number, o: { bars: boolean; continuous: boolean; bounds: [number, number]; at?: (v: number) => number }): XPlan {
  const { fs } = c;
  const names = printed(P);
  const n = names.length;
  const widths = names.map((name) => c.measure(name, fs));
  const widest = widths.reduce((most, w) => Math.max(most, w), 0);
  const flat = { height: fs * 2, turn: 0 };
  const place = (x: number, w: number) => clamp(x, o.bounds[0] + w / 2, Math.max(o.bounds[0] + w / 2, o.bounds[1] - w / 2));
  const thin = (cx: (i: number) => number): XLabel[] => {
    // Show every k-th label, with the smallest k that keeps neighbours apart.
    const at = (i: number) => place(cx(i), widths[i]);
    let every = 1;
    for (; every < n; every++) {
      let ok = true;
      for (let i = every; i < n && ok; i += every) ok = at(i) - widths[i] / 2 >= at(i - every) + widths[i - every] / 2 + fs * 0.8;
      if (ok) break;
    }
    return names.map((name, i) => ({ x: at(i), lines: [name], i })).filter((_, i) => i % every === 0);
  };
  // A long series gets round dates or numbers instead of every 23rd name.
  if (o.continuous && o.at && n > 12 && widest * n > (o.bounds[1] - o.bounds[0]) * 1.1) {
    const at = o.at;
    const xs = P.xNum as number[];
    const [min, max] = [xs[0], xs[n - 1]];
    const count = Math.max(2, Math.floor((o.bounds[1] - o.bounds[0]) / (fs * 6.5)));
    if (P.xKind === "date") {
      const dates = dateTicks(min, max, count);
      return { ...flat, labels: () => dates.ticks.map((time) => ({ x: place(at(time), c.measure(dates.text(time), fs)), lines: [dates.text(time)], i: -1 })) };
    }
    const step = niceStep((max - min) / count, xs.every(Number.isInteger));
    const ticks: number[] = [];
    for (let k = Math.ceil(min / step - 1e-9); k * step <= max + step * 1e-9; k++) ticks.push(Number((k * step).toPrecision(12)));
    if (ticks.length >= 2) return { ...flat, labels: () => ticks.map((v) => ({ x: place(at(v), c.measure(String(v), fs)), lines: [String(v)], i: -1 })) };
  }
  if (!o.bars || P.xKind !== "text" || widest <= band - fs * 0.5) return { ...flat, labels: thin };
  // Names of bars: wrap at the spaces before turning anything.
  const room = band - fs * 0.5;
  const wrapped = names.map((name) => wrapText(name, room, fs, 400, c.measure, 4));
  const whole = names.every((name) => name.split(/\s+/).every((word) => c.measure(word, fs) <= room));
  const most = wrapped.reduce((count, lines) => Math.max(count, lines.length), 1);
  if (whole && most <= 3) return { height: fs * (0.8 + most * 1.2), turn: 0, labels: (cx) => names.map((_, i) => ({ x: cx(i), lines: wrapped[i], i })) };
  const long = Math.min(widest, c.H * 0.24);
  const every = Math.max(1, Math.ceil((fs * 1.25) / band));
  // A slanting word runs to the left. Where the first names have no room for that, all stand upright.
  const slant = (40 * Math.PI) / 180;
  const room40 = (x: number) => (x - fs * 0.3) / Math.cos(slant);
  const upright = names.slice(0, 4).some((_, i) => Math.min(widths[i], long) > room40(o.bounds[0] + band * (i + 0.5)) + fs);
  return {
    height: upright ? long + fs * 1.4 : Math.sin(slant) * long + fs * 1.6,
    turn: upright ? 90 : 40,
    labels: (cx) => names.map((name, i) => ({ x: cx(i) + fs * 0.3, lines: [truncate(name, upright ? long : Math.min(long, room40(cx(i))), fs, 400, c.measure)], i })).filter((_, i) => i % every === 0),
  };
}

export function drawNames(c: Ctx, plan: XPlan, names: XLabel[], top: number, strong: (i: number) => boolean): SvgNode[] {
  const { fs } = c;
  return names.flatMap((name) => {
    const o = strong(name.i) ? { weight: 700, fill: c.ink.ink } : {};
    if (plan.turn > 0) return [label(c, name.lines[0], name.x, top + fs * (plan.turn === 90 ? 0.6 : 1.1), { anchor: "end", rotate: -plan.turn, ...o })];
    return name.lines.map((line, k) => label(c, line, name.x, top + fs * (1.4 + k * 1.2), { anchor: "middle", ...o }));
  });
}
