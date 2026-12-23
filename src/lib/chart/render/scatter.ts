import { plural, t } from "@/i18n";
import { dateText, dateTicks } from "../dates";
import { snugScale, type Scale } from "../format";
import { parseNumber } from "../numbers";
import { tailOf } from "../rows";
import { extent } from "../stats";
import { el, truncate, type SvgNode } from "../svg";
import { trendOf } from "../trend";
import type { Column } from "../types";
import { parseDate } from "../when";
import { annotate } from "./annotate";
import { countsWhole, drawNames, gutter, onLines, planNames, scaleFor, valueAxis, valueScale } from "./axis";
import { addHit, fmtFull, fmtTick, fmtTyped, inFocus, label, layer, sharedUnit, tickLabels, toneOf, NO_UNIT, type Ctx, type Prepared } from "./context";
import { emptyState, frame, legendAt } from "./frame";
import { clearest, covers, crowding, flag, meets, take } from "./placing";
import { clamp, r2, straightened, within, type Rect } from "./shapes";
import { findCategory, stretchMean } from "./stack";

interface Dot {
  s: number;
  i: number;
  x: number;
  y: number;
  size: number | null;
}

/** Scatter and bubble: two numbers against each other, with a third as the area of the dot. */
export function drawScatter(c: Ctx, P: Prepared): void {
  const { spec, ds, fs } = c;
  const bubble = spec.type === "bubble";
  const n = P.categories.length;
  const isDate = P.xKind === "date";
  let xs = P.xNum;
  // Names instead of numbers along the bottom make a dot plot.
  const named = P.xKind === "text";
  if (named) xs = xs.map((_, i) => i + 1);
  const sizeCol: Column | null = bubble && spec.size !== null ? (ds.columns[spec.size] ?? null) : null;
  const labelCol: Column | null = spec.label !== null ? (ds.columns[spec.label] ?? null) : null;
  if (bubble && !sizeCol) c.warnings.push(t("Choose a size column to scale the bubbles."));
  const nameOf = (i: number) => labelCol?.raw[P.rows[i]] ?? (named ? P.categories[i] : "");
  const idOf = (i: number) => (named ? P.ids[i] : (labelCol?.ids[P.rows[i]] ?? ""));

  const dots: Dot[] = [];
  P.series.forEach((series, s) => {
    for (let i = 0; i < n; i++) {
      const x = xs[i];
      const y = series.values[i];
      if (x !== null && y !== null) dots.push({ s, i, x, y, size: sizeCol ? sizeCol.num[P.rows[i]] : null });
    }
  });
  if (dots.length === 0) {
    emptyState(c, t("No rows have both an X and a Y number."));
    return;
  }

  // A point needs both of its numbers. Rows that are blank altogether are missed by nobody.
  const lost = xs.filter((x, i) => {
    const some = P.series.some((series) => series.values[i] !== null);
    return named ? false : (x === null) === some;
  }).length;
  if (lost > 0) c.warnings.push(plural(lost, "{count} row is left out, because one of its numbers is missing.", "{count} rows are left out, because one of their numbers is missing."));
  if (sizeCol) {
    const odd = new Set(dots.filter((d) => d.size === null || d.size <= 0).map((d) => d.i)).size;
    if (odd > 0) c.warnings.push(plural(odd, "{count} point has no size above zero in “{name}” and is drawn as the smallest dot.", "{count} points have no size above zero in “{name}” and are drawn as the smallest dots.", { name: sizeCol.name }));
  }

  const strong = (s: number) => !!c.spot && c.spot.series.length > 0 && c.spot.series.includes(P.series[s].col.index);
  const fr = frame(c, { items: P.series.map((s, i) => ({ label: s.name, color: toneOf(c, P, i, null), shape: "dot" as const, strong: strong(i) })), pos: legendAt(c, P.series.length) });
  const plot: Rect = { ...fr.plot };
  const [xMin, xMax] = extent(dots.map((d) => d.x));
  const [yMin, yMax] = extent(dots.map((d) => d.y));
  const cols = P.series.map((s) => s.col);
  const yUnit = sharedUnit(c, cols);
  const xUnit = P.xCol && P.xKind === "number" ? { prefix: P.xCol.prefix, suffix: P.xCol.suffix } : NO_UNIT;

  const on = onLines(c);
  const yTitle = spec.yTitle.trim() || (P.series.length === 1 ? P.series[0].name : "");
  const xTitle = spec.xTitle.trim() || P.xName;
  const yScale = valueScale(c, yMin, yMax, { zero: spec.zero, target: clamp(Math.round((plot.h - fs * 4) / (c.base * 3.4)), 2, 8), bars: false, whole: countsWhole(cols) });
  const yTicks = tickLabels(c, yScale, yUnit);
  const left = gutter(c, yTicks, yTitle);
  const head = on ? fs * 1.6 : fs * 0.6;
  plot.x += left;
  plot.w = Math.max(20, plot.w - left - (on ? fs * 0.4 : fs * 1.4));
  plot.y += head;
  const names = named ? planNames(c, P, plot.w / Math.max(1, n), { bars: true, continuous: false, bounds: [fr.plot.x, c.W - c.pad * 0.6] }) : null;
  plot.h = Math.max(20, plot.h - head - (names ? names.height : fs * 2) - (names && !spec.xTitle.trim() ? 0 : fs * 1.9));

  const xTarget = clamp(Math.round(plot.w / (c.base * 8)), 2, 10);
  let xScale: Scale;
  let xTickText: string[];
  if (named) {
    xScale = { min: 0.5, max: n + 0.5, step: 1, ticks: [] };
    xTickText = [];
  } else if (isDate) {
    const last = xMax === xMin ? xMin + 86_400_000 : xMax;
    const dates = dateTicks(xMin, last, Math.min(xTarget, 7));
    xScale = { min: xMin, max: last, step: 1, ticks: dates.ticks };
    xTickText = dates.ticks.map(dates.text);
  } else {
    xScale = snugScale(scaleFor(xMin, xMax, false, xTarget, !!P.xCol && countsWhole([P.xCol])), xMin, xMax);
    xTickText = xScale.ticks.map((v) => fmtTick(c, v, xScale, xUnit));
  }

  let maxSize = 0;
  for (const d of dots) maxSize = Math.max(maxSize, d.size ?? 0);
  const rMax = clamp(Math.min(plot.w, plot.h) / 11, c.base * 0.9, c.base * 3.4);
  const rMin = c.base * 0.3;
  const rDot = c.base * (dots.length > 400 ? 0.26 : 0.46);
  const radius = (d: Dot) => (!sizeCol ? rDot : d.size !== null && d.size > 0 && maxSize > 0 ? Math.max(rMin, Math.sqrt(d.size / maxSize) * rMax) : rMin);
  const inset = sizeCol ? rMax : rDot + c.hair;
  const px = (v: number) => plot.x + inset + ((v - xScale.min) / (xScale.max - xScale.min)) * (plot.w - inset * 2);
  const height = (v: number) => plot.y + plot.h - inset - ((v - yScale.min) / (yScale.max - yScale.min)) * (plot.h - inset * 2);
  const py = (v: number) => height(clamp(v, yScale.min, yScale.max));
  const keys = c.spot?.keys ?? null;
  c.plot = plot;
  c.axis = { dir: "y", min: yScale.min, max: yScale.max, from: py(yScale.min), to: py(yScale.max) };

  const marks: SvgNode[] = [];
  const words: SvgNode[] = [];
  const targets: SvgNode[] = [];
  const showH = spec.grid !== "none" && spec.grid !== "vertical";
  const showV = (spec.grid === "auto" && !on) || spec.grid === "vertical" || spec.grid === "both";
  const axis = valueAxis(c, { frame: fr.plot, plot, scale: yScale, texts: yTicks, title: yTitle, y: py, side: "left", lines: showH });
  const grid = [...axis.grid];
  const axes = [...axis.words];
  // On their lines the numbers of the axis stand in the way of names.
  if (on) yTicks.forEach((text, i) => take(c, text, fr.plot.x, py(yScale.ticks[i]) - fs * 0.34));
  let lastRight = -Infinity;
  xScale.ticks.forEach((v, i) => {
    const x = px(v);
    if (showV || (!isDate && v === 0 && xScale.min < 0)) grid.push(el("line", { x1: x, y1: plot.y, x2: x, y2: plot.y + plot.h, stroke: !isDate && v === 0 ? c.ink.axis : c.ink.grid, "stroke-width": c.hair }));
    else grid.push(el("line", { x1: x, y1: plot.y + plot.h, x2: x, y2: plot.y + plot.h + fs * 0.35, stroke: c.ink.axis, "stroke-width": c.hair }));
    const w = c.measure(xTickText[i], fs);
    const at = clamp(x, fr.plot.x + w / 2, c.W - c.pad * 0.5 - w / 2);
    if (at - w / 2 > lastRight + fs * 0.6) {
      axes.push(label(c, xTickText[i], at, plot.y + plot.h + fs * 1.4, { anchor: "middle" }));
      lastRight = at + w / 2;
    }
  });
  if (names) axes.push(...drawNames(c, names, names.labels((i) => px(i + 1)), plot.y + plot.h, (i) => i >= 0 && !!keys?.has(P.ids[i])));
  if (!names || spec.xTitle.trim()) axes.push(label(c, truncate(xTitle, plot.w, fs, 400, c.measure), on ? plot.x + plot.w : plot.x + plot.w / 2, plot.y + plot.h + (names ? names.height : fs * 2) + fs * 1.1, { anchor: on ? "end" : "middle" }));

  const xText = (v: number) => (isDate ? dateText(v) : P.xCol ? fmtFull(c, v, P.xCol, xUnit) : String(v));
  const ordered = [...dots].sort((a, b) => radius(b) - radius(a));
  for (const d of ordered) {
    const series = P.series[d.s];
    const [x, y, r] = [px(d.x), py(d.y), radius(d)];
    const name = nameOf(d.i);
    const fill = toneOf(c, P, d.s, keys ? idOf(d.i) : null, c.quietLine);
    marks.push(el("circle", { cx: x, cy: y, r, fill, "fill-opacity": sizeCol ? 0.66 : 0.85, stroke: spec.transparent ? fill : c.ink.surface, "stroke-width": c.hair }));
    c.marks.push({ key: `${series.col.index}:${P.rows[d.i]}`, col: series.col.index, row: P.rows[d.i], fill, shape: { kind: "disc", x, y, r }, tip: { x, y } });
    const rows = [
      { label: P.xName, value: named ? P.categories[d.i] : xText(d.x) },
      { label: series.name, value: fmtFull(c, d.y, series.col), color: fill },
    ];
    if (sizeCol) rows.push({ label: sizeCol.name, value: fmtFull(c, d.size, sizeCol), color: "" });
    const full = name && labelCol ? name + tailOf(labelCol, P.rows[d.i]) : name;
    const hit = addHit(c, { title: full || series.name, rows: rows.map((row) => ("color" in row && !row.color ? { label: row.label, value: row.value } : row)) });
    targets.push(el("circle", { cx: x, cy: y, r: Math.max(r + c.base * 0.35, c.base * 0.7), fill: "#000000", "fill-opacity": 0, "data-h": hit, "data-hit": 1 }));
  }

  // Names keep clear of the reference lines, which are drawn later.
  for (const a of spec.annotations) {
    const typed = a.kind === "line" && a.axis === "value" ? parseNumber(a.value, ds.decimal) : null;
    if (typed && typed.value >= yScale.min && typed.value <= yScale.max) c.taken.push({ x: plot.x, y: py(typed.value) - fs * 0.15, w: plot.w, h: fs * 0.3 });
  }
  // The trend goes in before the names for the same reason.
  const overlay: SvgNode[] = [];
  if (spec.trend !== "none") {
    P.series.forEach((series, s) => {
      if (c.spot && c.spot.series.length > 0 && !strong(s)) return;
      const own = dots.filter((d) => d.s === s).sort((a, b) => a.x - b.x);
      const trend = trendOf(spec, isDate ? "date" : named ? "step" : "number", own.map((d) => d.x), own.map((d) => d.y));
      if (!trend) return;
      const all = own.flatMap((d, i) => (trend.values[i] === null ? [] : [{ x: px(d.x), y: height(trend.values[i] as number) }]));
      // The line goes through its own value at every point, and ends where the chart does.
      const parts = within(all, py(yScale.max), py(yScale.min)).map(straightened);
      if (parts.length === 0) return;
      const tone = P.series.length === 1 ? c.ink.ink : toneOf(c, P, s, null);
      for (const part of parts) overlay.push(el("path", { d: `M${part.map((p) => `${r2(p.x)} ${r2(p.y)}`).join("L")}`, fill: "none", stroke: tone, "stroke-width": c.hair * 2, "stroke-dasharray": trend.line ? `${r2(c.base * 0.5)} ${r2(c.base * 0.33)}` : undefined, "stroke-linejoin": "round" }));
      c.paths.push(...parts);
      const path = parts[parts.length - 1];
      c.trends.push({ name: series.name, text: trend.text, equation: trend.equation, meaning: trend.meaning });
      if (!spec.equation) return;
      const w = c.measure(trend.text, fs, 600);
      const h = fs * 1.35;
      // From the end of the line backwards: above it or below it, on the side that the line leaves free.
      const boxes = Array.from({ length: 24 }, (_, k) => {
        const share = 1 - k / 24;
        const p = path.length === 2 ? { x: path[0].x + (path[1].x - path[0].x) * share, y: path[0].y + (path[1].y - path[0].y) * share } : path[Math.round((path.length - 1) * share)];
        return [1, 0.5, 0].flatMap((part) => {
          const x = clamp(p.x - w * part + fs * (0.5 - part), plot.x, Math.max(plot.x, plot.x + plot.w - w));
          return [{ x, y: p.y - h - fs * 0.5, w, h }, { x, y: p.y + fs * 0.6, w, h }];
        });
      }).flat().filter((box) => box.y > plot.y - fs && box.y + h < plot.y + plot.h - fs * 0.5);
      if (boxes.length > 0) overlay.push(...flag(c, trend.text, clearest(c, boxes), { weight: 600, fill: c.ink.ink }));
    });
  }

  if (labelCol && (spec.labels === "on" || (spec.labels === "auto" && dots.length <= 30))) {
    // The points in focus are named first, then the rest wherever there is room.
    const queue = [...dots].sort((a, b) => Number(keys?.has(idOf(b.i)) ?? false) - Number(keys?.has(idOf(a.i)) ?? false) || b.y - a.y);
    for (const d of queue) {
      const name = nameOf(d.i);
      if (!name) continue;
      const near = !c.spot || inFocus(c, P.series[d.s].col.index, idOf(d.i));
      const weight = near && keys ? 700 : 400;
      const [x, y, r] = [px(d.x), py(d.y), radius(d)];
      const w = c.measure(name, fs, weight);
      const h = fs * 1.1;
      const boxes = [
        { x: x + r + fs * 0.35, y: y - h / 2, w, h },
        { x: x - r - fs * 0.35 - w, y: y - h / 2, w, h },
        { x: x - w / 2, y: y - r - h - fs * 0.15, w, h },
        { x: x - w / 2, y: y + r + fs * 0.15, w, h },
        // Beside a slanting line only the corners are free.
        { x: x + r * 0.8, y: y - r - h, w, h },
        { x: x - r * 0.8 - w, y: y + r, w, h },
        { x: x + r * 0.8, y: y + r, w, h },
        { x: x - r * 0.8 - w, y: y - r - h, w, h },
      ].filter((box) => box.x >= fr.plot.x && box.x + w <= c.W - c.pad * 0.5);
      if (boxes.length === 0) continue;
      const box = clearest(c, boxes);
      // On a crowded chart a missing name is better than two on top of each other.
      if (spec.labels === "auto" && !near && crowding(c, box) > 0.5) continue;
      if (spec.labels === "auto" && crowding(c, box) > (dots.length > 14 ? 0.9 : 1.3)) continue;
      const look = { weight, fill: near ? c.ink.ink : c.ink.ink2 };
      // A line that has to run through a name stops for it.
      if (c.paths.some((path) => meets(box, path)) && !c.marks.some((mark) => covers(mark, box) > 0)) {
        words.push(...flag(c, name, box, look));
        continue;
      }
      words.push(label(c, name, box.x, box.y + h / 2 + fs * 0.35, look));
      take(c, name, box.x, box.y + h / 2 + fs * 0.35, { weight });
    }
  }

  const notes = annotate(c, {
    plot,
    value: (v) => (v >= yScale.min && v <= yScale.max ? py(v) : null),
    fmtValue: (v, d = 0) => fmtTyped(c, v, d, cols[0] ?? null, yUnit),
    xPos: (key) => {
      // Dates are typed the way they stand in the table.
      const order = P.xCol ? (ds.dateOrder[P.xCol.index] ?? "dmy") : "dmy";
      if (named) {
        const i = findCategory(P, key);
        return i < 0 ? null : { c: px(i + 1), lo: px(i + 0.5), hi: px(i + 1.5) };
      }
      const v = isDate ? parseDate(key, order) : (parseNumber(key, ds.decimal)?.value ?? null);
      return v === null || v < xScale.min || v > xScale.max ? null : { c: px(v), lo: px(v), hi: px(v) };
    },
    point: (category, col) => {
      const key = category.trim().toLowerCase();
      const own = dots.filter((dot) => P.series[dot.s].col.index === col);
      const d = own.find((dot) => idOf(dot.i) === category) ?? own.find((dot) => nameOf(dot.i).trim().toLowerCase() === key);
      return d ? { x: px(d.x), y: py(d.y) } : null;
    },
    mean: (from, to, col) => {
      const at = named ? stretchMean(P, from, to, col) : null;
      return at && { value: at.value, lo: px(at.first + 0.65), hi: px(at.last + 1.35) };
    },
  });

  c.out.push(
    layer("frame", fr.nodes),
    layer("grid", [...notes.ranges, ...grid, ...axes]),
    layer("marks", marks),
    layer("words", [...notes.lines, ...overlay, ...words, ...notes.over]),
    layer("targets", targets),
  );
}
