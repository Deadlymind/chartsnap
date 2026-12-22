import { locale, t } from "@/i18n";
import { formatValue, niceScale, niceStep, stepDecimals, type Scale } from "../format";
import { heatStops, inkOn, rampColor, seriesColors } from "../palettes";
import { parseNumber } from "../parse";
import { el, truncate, type SvgNode } from "../svg";
import type { Column } from "../types";
import { scaleFor } from "./cartesian";
import {
  addHit,
  annotate,
  bar,
  clamp,
  fmtData,
  fmtFull,
  fmtTick,
  fmtTyped,
  frame,
  label,
  tickLabels,
  unitOf,
  type Ctx,
  type LegendItem,
  type Prepared,
  type Rect,
} from "./context";

const r2 = (v: number) => Math.round(v * 100) / 100;

function percentText(c: Ctx, pct: number): string {
  return formatValue(pct, { ...c.spec.number, decimals: "auto" }, { decimals: pct >= 10 || Math.abs(pct - Math.round(pct)) < 0.05 ? 0 : 1, compact: false, suffix: "%" });
}

/* ------------------------------------------------------------------ pie and donut */

export function drawPie(c: Ctx, P: Prepared): void {
  const { spec } = c;
  const fs = c.fs;
  const series = P.series[0];
  const donut = spec.type === "donut";

  let slices = P.categories.map((name, i) => ({ name, value: series.values[i] ?? 0 })).filter((s) => s.value > 0);
  if (slices.length < P.categories.length) c.warnings.push(t("Pie charts only show positive values: empty, zero and negative rows were left out."));
  if (P.series.length > 1) c.warnings.push(t('A pie shows one column. Using "{name}".', { name: series.name }));
  let hasOther = false;
  if (slices.length > 9) {
    const keep = new Set([...slices].sort((a, b) => b.value - a.value).slice(0, 8));
    const rest = slices.filter((s) => !keep.has(s));
    slices = [...slices.filter((s) => keep.has(s)), { name: t("Other"), value: rest.reduce((sum, s) => sum + s.value, 0) }];
    hasOther = true;
    c.warnings.push(t('The {count} smallest slices were combined into "Other". A bar chart shows many categories more clearly.', { count: rest.length }));
  }
  const total = slices.reduce((sum, s) => sum + s.value, 0);
  const palette = seriesColors(spec.palette, slices.length, spec.theme);
  const colors = slices.map((_, i) => (hasOther && i === slices.length - 1 ? (spec.theme === "dark" ? "#6c727b" : "#a3a8b0") : palette[i]));
  const pcts = slices.map((s) => (s.value / total) * 100);

  const labelsOn = spec.labels !== "off";
  const legendPos = spec.legend === "auto" ? (labelsOn ? "none" : "right") : spec.legend;
  const items: LegendItem[] = slices.map((s, i) => ({ label: labelsOn ? s.name : `${s.name}  ${percentText(c, pcts[i])}`, color: colors[i], shape: "square" }));
  const fr = frame(c, { items, pos: legendPos });
  const plot = fr.plot;

  const maxName = plot.w * 0.24;
  const names = slices.map((s) => truncate(s.name, maxName, fs, 500, c.measure));
  const pctTexts = pcts.map((p) => percentText(c, p));
  const labelW = labelsOn ? Math.max(...names.map((t, i) => c.measure(t, fs, 500) + c.measure(` ${pctTexts[i]}`, fs))) : 0;
  let R = labelsOn ? Math.min(plot.w / 2 - labelW - fs * 2, plot.h / 2 - fs * 1.6) : Math.min(plot.w, plot.h) / 2 - fs * 0.3;
  R = Math.max(R, Math.min(plot.w, plot.h) * 0.2);
  const inner = donut ? R * 0.6 : 0;
  const cx = plot.x + plot.w / 2;
  const cy = plot.y + plot.h / 2;

  const marks: SvgNode[] = [];
  const labels: SvgNode[] = [];
  const padAngle = slices.length > 1 ? (c.hair * 1.4) / R : 0;
  const at = (angle: number, radius: number) => ({ x: cx + Math.cos(angle) * radius, y: cy + Math.sin(angle) * radius });
  let angle = -Math.PI / 2;
  const mids: number[] = [];
  slices.forEach((s, i) => {
    const sweep = (s.value / total) * Math.PI * 2;
    const a0 = angle + Math.min(padAngle, sweep / 4);
    const a1 = angle + sweep - Math.min(padAngle, sweep / 4);
    mids.push(angle + sweep / 2);
    angle += sweep;
    const hit = addHit(c, {
      title: s.name,
      rows: [
        { label: series.name, value: fmtFull(c, s.value, series.col), color: colors[i] },
        { label: t("Share"), value: pctTexts[i] },
      ],
    });
    if (slices.length === 1) {
      marks.push(
        donut
          ? el("circle", { cx, cy, r: (R + inner) / 2, fill: "none", stroke: colors[i], "stroke-width": R - inner, "data-h": hit })
          : el("circle", { cx, cy, r: R, fill: colors[i], "data-h": hit }),
      );
      return;
    }
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const p0 = at(a0, R);
    const p1 = at(a1, R);
    let d = `M${r2(p0.x)} ${r2(p0.y)}A${r2(R)} ${r2(R)} 0 ${large} 1 ${r2(p1.x)} ${r2(p1.y)}`;
    if (donut) {
      const q1 = at(a1, inner);
      const q0 = at(a0, inner);
      d += `L${r2(q1.x)} ${r2(q1.y)}A${r2(inner)} ${r2(inner)} 0 ${large} 0 ${r2(q0.x)} ${r2(q0.y)}Z`;
    } else d += `L${r2(cx)} ${r2(cy)}Z`;
    marks.push(el("path", { d, fill: colors[i], "data-h": hit }));
  });

  if (labelsOn) {
    const shown = slices.map((_, i) => i).filter((i) => spec.labels === "on" || pcts[i] >= 2.5 || slices.length <= 6);
    for (const side of [1, -1]) {
      const group = shown.filter((i) => (Math.cos(mids[i]) >= 0 ? 1 : -1) === side).sort((a, b) => Math.sin(mids[a]) - Math.sin(mids[b]));
      const ys = group.map((i) => cy + Math.sin(mids[i]) * (R + fs * 1.1));
      const gap = fs * 1.3;
      for (let k = 1; k < ys.length; k++) ys[k] = Math.max(ys[k], ys[k - 1] + gap);
      const floor = plot.y + plot.h - fs * 0.4;
      for (let k = ys.length - 1; k >= 0; k--) ys[k] = Math.min(ys[k], floor - (ys.length - 1 - k) * gap);
      group.forEach((i, k) => {
        const y = ys[k];
        const edge = at(mids[i], R + fs * 0.25);
        const clear = Math.sqrt(Math.max(0, Math.pow(R + fs * 0.9, 2) - Math.pow(y - cy, 2)));
        const x = cx + side * Math.max(Math.abs(Math.cos(mids[i])) * (R + fs * 1.1), clear);
        labels.push(el("path", { d: `M${r2(edge.x)} ${r2(edge.y)}L${r2(x)} ${r2(y)}`, fill: "none", stroke: c.ink.axis, "stroke-width": c.hair }));
        const tx = x + side * fs * 0.35;
        const nameW = c.measure(names[i], fs, 500);
        const pctW = c.measure(pctTexts[i], fs);
        const space = c.measure(" ", fs) + fs * 0.15;
        if (side === 1) {
          labels.push(label(c, names[i], tx, y + fs * 0.35, { weight: 500, fill: c.ink.ink }));
          labels.push(label(c, pctTexts[i], tx + nameW + space, y + fs * 0.35));
        } else {
          labels.push(label(c, pctTexts[i], tx, y + fs * 0.35, { anchor: "end" }));
          labels.push(label(c, names[i], tx - pctW - space, y + fs * 0.35, { anchor: "end", weight: 500, fill: c.ink.ink }));
        }
      });
    }
  }

  if (donut) {
    const text = fmtData(c, total, series.col);
    let size = c.base * 1.9;
    const w = c.measure(text, size, 700);
    if (w > inner * 1.55) size *= (inner * 1.55) / w;
    labels.push(label(c, text, cx, cy + size * 0.2, { anchor: "middle", size, weight: 700, fill: c.ink.ink }));
    labels.push(label(c, t("Total"), cx, cy + size * 0.2 + fs * 1.35, { anchor: "middle" }));
  }

  const notes = annotate(c, { plot });
  c.out.push(el("g", {}, fr.nodes), el("g", {}, marks), el("g", {}, labels), el("g", {}, notes.over));
}

/* ------------------------------------------------------------------ scatter and bubble */

function dateTicks(min: number, max: number, count: number): { ticks: number[]; text: (t: number) => string } {
  const day = 86400000;
  const span = max - min;
  const gap = span / count;
  const text = (t: number) => {
    if (locale() !== "en") return new Date(t).toLocaleString(locale(), {
      timeZone: "UTC", year: "numeric", month: gap < 366 * day ? "short" : undefined,
      day: gap < 31 * day ? "numeric" : undefined, hour: gap < day ? "2-digit" : undefined,
      minute: gap < day ? "2-digit" : undefined,
    });
    const iso = new Date(t).toISOString();
    return gap >= 366 * day ? iso.slice(0, 4) : gap >= 31 * day ? iso.slice(0, 7) : gap >= day ? iso.slice(0, 10) : iso.slice(0, 16).replace("T", " ");
  };
  return { ticks: Array.from({ length: count + 1 }, (_, i) => min + (span * i) / count), text };
}

export function drawScatter(c: Ctx, P: Prepared): void {
  const { spec, ds } = c;
  const fs = c.fs;
  const bubble = spec.type === "bubble";
  const n = P.categories.length;
  const isDate = P.xKind === "date";
  let xs = P.xNum;
  if (P.xKind === "text") {
    c.warnings.push(t('"{name}" is text, so points are spread by row order. Choose a number column for X.', { name: P.xName }));
    xs = xs.map((_, i) => i + 1);
  }
  const sizeCol: Column | null = bubble && spec.size !== null ? (ds.columns[spec.size] ?? null) : null;
  const labelCol: Column | null = spec.label !== null ? (ds.columns[spec.label] ?? null) : null;
  if (bubble && !sizeCol) c.warnings.push(t("Choose a size column to scale the bubbles."));

  interface Dot {
    s: number;
    i: number;
    x: number;
    y: number;
    size: number | null;
  }
  const dots: Dot[] = [];
  P.series.forEach((series, s) => {
    for (let i = 0; i < n; i++) {
      const x = xs[i];
      const y = series.values[i];
      if (x === null || y === null) continue;
      dots.push({ s, i, x, y, size: sizeCol ? sizeCol.num[i] : null });
    }
  });

  const legendPos = spec.legend === "auto" ? (P.series.length > 1 ? "top" : "none") : spec.legend;
  const fr = frame(c, { items: P.series.map((s) => ({ label: s.name, color: s.color, shape: "dot" as const })), pos: legendPos });
  const plot: Rect = { ...fr.plot };
  if (dots.length === 0) {
    c.warnings.push(t("No rows have both an X and a Y number."));
    c.out.push(el("g", {}, fr.nodes));
    return;
  }

  const xMin = Math.min(...dots.map((d) => d.x));
  const xMax = Math.max(...dots.map((d) => d.x));
  const yMin = Math.min(...dots.map((d) => d.y));
  const yMax = Math.max(...dots.map((d) => d.y));
  const cols = P.series.map((s) => s.col);
  const yUnit = cols.every((col) => unitOf(c, col).prefix === unitOf(c, cols[0]).prefix && unitOf(c, col).suffix === unitOf(c, cols[0]).suffix)
    ? unitOf(c, cols[0])
    : { prefix: "", suffix: "" };
  const xUnit = P.xCol && P.xKind === "number" ? { prefix: P.xCol.prefix, suffix: P.xCol.suffix } : { prefix: "", suffix: "" };

  const yTitle = spec.yTitle.trim() || (P.series.length === 1 ? P.series[0].name : "");
  const xTitle = spec.xTitle.trim() || P.xName;
  const yScale = scaleFor(yMin, yMax, spec.zero, clamp(Math.round((plot.h - fs * 4) / (c.base * 3.4)), 2, 8));
  const yTicks = tickLabels(c, yScale, yUnit);
  const left = Math.max(...yTicks.map((t) => c.measure(t, fs))) + fs * 0.7 + (yTitle ? fs * 1.7 : 0);
  plot.x += left;
  plot.w = Math.max(20, plot.w - left - fs * 1.4);
  plot.y += fs * 0.6;
  plot.h = Math.max(20, plot.h - fs * 0.6 - fs * 2 - fs * 1.9);

  const xTarget = clamp(Math.round(plot.w / (c.base * 8)), 2, 10);
  let xScale: Scale;
  let xTickText: string[];
  if (isDate) {
    const dt = dateTicks(xMin, xMax === xMin ? xMin + 86400000 : xMax, Math.min(xTarget, 6));
    xScale = { min: dt.ticks[0], max: dt.ticks[dt.ticks.length - 1], step: 1, ticks: dt.ticks };
    xTickText = dt.ticks.map(dt.text);
  } else {
    xScale = scaleFor(xMin, xMax, false, xTarget);
    xTickText = xScale.ticks.map((v) => fmtTick(c, v, xScale, xUnit));
  }

  const maxSize = Math.max(0, ...dots.map((d) => d.size ?? 0));
  const rMax = clamp(Math.min(plot.w, plot.h) / 11, c.base * 0.9, c.base * 3.4);
  const rMin = c.base * 0.3;
  const rDot = c.base * 0.42;
  const radius = (d: Dot) => (!sizeCol ? rDot : d.size !== null && d.size > 0 && maxSize > 0 ? Math.max(rMin, Math.sqrt(d.size / maxSize) * rMax) : rMin);
  const inset = sizeCol ? rMax : rDot + c.hair;
  const px = (v: number) => plot.x + inset + ((v - xScale.min) / (xScale.max - xScale.min)) * (plot.w - inset * 2);
  const py = (v: number) => plot.y + plot.h - inset - ((v - yScale.min) / (yScale.max - yScale.min)) * (plot.h - inset * 2);

  const grid: SvgNode[] = [];
  const axes: SvgNode[] = [];
  const marks: SvgNode[] = [];
  const labels: SvgNode[] = [];
  const targets: SvgNode[] = [];
  const showH = spec.grid !== "none" && spec.grid !== "vertical";
  const showV = spec.grid === "auto" || spec.grid === "vertical" || spec.grid === "both";
  yScale.ticks.forEach((t, i) => {
    const y = py(t);
    const isBase = t === 0;
    if (showH || isBase) grid.push(el("line", { x1: plot.x, y1: y, x2: plot.x + plot.w, y2: y, stroke: isBase ? c.ink.axis : c.ink.grid, "stroke-width": c.hair }));
    axes.push(label(c, yTicks[i], plot.x - fs * 0.6, y + fs * 0.35, { anchor: "end" }));
  });
  let lastRight = -Infinity;
  xScale.ticks.forEach((t, i) => {
    const x = px(t);
    const isBase = !isDate && t === 0;
    if (showV || isBase) grid.push(el("line", { x1: x, y1: plot.y, x2: x, y2: plot.y + plot.h, stroke: isBase ? c.ink.axis : c.ink.grid, "stroke-width": c.hair }));
    const w = c.measure(xTickText[i], fs);
    if (x - w / 2 > lastRight + fs * 0.6) {
      axes.push(label(c, xTickText[i], x, plot.y + plot.h + fs * 1.4, { anchor: "middle" }));
      lastRight = x + w / 2;
    }
  });
  axes.push(label(c, truncate(xTitle, plot.w, fs, 400, c.measure), plot.x + plot.w / 2, plot.y + plot.h + fs * 2 + fs * 1.1, { anchor: "middle" }));
  if (yTitle) axes.push(label(c, truncate(yTitle, plot.h, fs, 400, c.measure), fr.plot.x + fs * 0.85, plot.y + plot.h / 2, { anchor: "middle", rotate: -90 }));

  const ordered = [...dots].sort((a, b) => radius(b) - radius(a));
  const showNames = !!labelCol && (spec.labels === "on" || (spec.labels === "auto" && dots.length <= 14));
  const xText = (v: number) => (isDate ? (locale() === "en" ? new Date(v).toISOString().slice(0, 10) : new Date(v).toLocaleDateString(locale(), { timeZone: "UTC" })) : P.xCol ? fmtFull(c, v, P.xCol, xUnit) : String(v));
  for (const d of ordered) {
    const series = P.series[d.s];
    const x = px(d.x);
    const y = py(d.y);
    const r = radius(d);
    const name = labelCol?.raw[d.i] ?? "";
    marks.push(el("circle", { cx: x, cy: y, r, fill: series.color, "fill-opacity": sizeCol ? 0.62 : 0.8, stroke: spec.transparent ? series.color : c.ink.surface, "stroke-width": c.hair }));
    const rows = [
      { label: P.xName, value: xText(d.x) },
      { label: series.name, value: fmtFull(c, d.y, series.col), color: series.color },
    ];
    if (sizeCol) rows.push({ label: sizeCol.name, value: fmtFull(c, d.size, sizeCol) });
    const hit = addHit(c, { title: name || series.name, rows });
    targets.push(el("circle", { cx: x, cy: y, r: r + c.base * 0.35, fill: "#000000", "fill-opacity": 0, "data-h": hit, "data-hit": 1 }));
    if (showNames && name) {
      const w = c.measure(name, fs);
      const fits = x + r + fs * 0.35 + w < plot.x + plot.w + fs;
      labels.push(label(c, name, fits ? x + r + fs * 0.35 : x - r - fs * 0.35, y + fs * 0.35, { anchor: fits ? "start" : "end", fill: c.ink.ink }));
    }
  }

  const notes = annotate(c, {
    plot,
    value: (v) => (v >= yScale.min && v <= yScale.max ? py(v) : null),
    fmtValue: (v, d = 0) => fmtTyped(c, v, d, cols[0] ?? null, yUnit),
    xPos: (key) => {
      const v = parseNumber(key, c.ds.decimal)?.value ?? null;
      if (v === null || v < xScale.min || v > xScale.max) return null;
      return { c: px(v), lo: px(v), hi: px(v) };
    },
    point: (category, col) => {
      const key = category.trim().toLowerCase();
      const d = dots.find((dot) => P.series[dot.s].col.index === col && (labelCol?.raw[dot.i] ?? "").trim().toLowerCase() === key);
      return d ? { x: px(d.x), y: py(d.y) } : null;
    },
  });

  c.out.push(el("g", {}, fr.nodes), el("g", {}, notes.ranges), el("g", {}, grid), el("g", {}, notes.lines), el("g", {}, marks), el("g", {}, axes), el("g", {}, labels), el("g", {}, notes.over), el("g", {}, targets));
}

/* ------------------------------------------------------------------ histogram */

export interface Bins {
  edges: number[];
  counts: number[];
  step: number;
}

export function binValues(values: number[], requested: number): Bins {
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (min === max) return { edges: [min - 0.5, min + 0.5], counts: [values.length], step: 0.5 };
  const k = requested > 0 ? requested : clamp(Math.ceil(Math.log2(values.length)) + 1, 5, 30);
  const step = niceStep((max - min) / k);
  const start = Math.floor(min / step + 1e-9) * step;
  const edges: number[] = [];
  for (let i = 0; i < 200; i++) {
    const e = Number((start + i * step).toPrecision(12));
    edges.push(e);
    if (e > max || (e === max && i > 0)) break;
  }
  const counts = new Array<number>(edges.length - 1).fill(0);
  for (const v of values) counts[Math.min(counts.length - 1, Math.floor((v - start) / step + 1e-9))] += 1;
  return { edges, counts, step };
}

export function drawHistogram(c: Ctx, P: Prepared): Bins | null {
  const { spec } = c;
  const fs = c.fs;
  const series = P.series[0];
  const values = series.values.filter((v): v is number => v !== null);
  if (P.series.length > 1) c.warnings.push(t('A histogram shows one column. Using "{name}".', { name: series.name }));
  const fr = frame(c, { items: [{ label: series.name, color: series.color, shape: "square" }], pos: spec.legend === "auto" ? "none" : spec.legend });
  const plot: Rect = { ...fr.plot };
  if (values.length === 0) {
    c.out.push(el("g", {}, fr.nodes));
    return null;
  }
  const bins = binValues(values, spec.bins);
  const k = bins.counts.length;
  const unit = unitOf(c, series.col);
  const nf = c.spec.number;
  const edgeNeed = Math.max(stepDecimals(bins.step), 0);
  // A bin edge must not be rounded away by a fixed Decimals setting.
  const edgeNf = nf.decimals !== "auto" && (nf.compact === "on" || nf.decimals < edgeNeed) ? { ...nf, decimals: "auto" as const } : nf;
  const edgeText = (v: number) => formatValue(v, edgeNf, { decimals: edgeNeed, compact: nf.compact === "on", ...unit });

  const yTitle = spec.yTitle.trim() || t("Count");
  const xTitle = spec.xTitle.trim() || series.name;
  const labelBars = spec.labels === "on" || (spec.labels === "auto" && k <= 14);
  const yScale = niceScale(0, Math.max(...bins.counts), clamp(Math.round((plot.h - fs * 5) / (c.base * 3.4)), 2, 8));
  if (yScale.step < 1) {
    yScale.step = 1;
    yScale.max = Math.max(1, Math.ceil(yScale.max));
    yScale.ticks = Array.from({ length: yScale.max + 1 }, (_, i) => i);
  }
  const yTicks = yScale.ticks.map((v) => fmtTick(c, v, yScale, { prefix: "", suffix: "" }));
  const left = Math.max(...yTicks.map((t) => c.measure(t, fs))) + fs * 0.7 + fs * 1.7;
  const topExtra = labelBars ? fs * 1.6 : fs * 0.6;
  plot.x += left;
  plot.w = Math.max(20, plot.w - left - fs * 1.6);
  plot.y += topExtra;
  plot.h = Math.max(20, plot.h - topExtra - fs * 2 - fs * 1.9);

  const x0 = bins.edges[0];
  const x1 = bins.edges[k];
  const px = (v: number) => plot.x + ((v - x0) / (x1 - x0)) * plot.w;
  const py = (v: number) => plot.y + plot.h - (v / yScale.max) * plot.h;

  const grid: SvgNode[] = [];
  const axes: SvgNode[] = [];
  const marks: SvgNode[] = [];
  const labels: SvgNode[] = [];
  const targets: SvgNode[] = [];
  const showH = spec.grid === "auto" || spec.grid === "horizontal" || spec.grid === "both";
  yScale.ticks.forEach((t, i) => {
    const y = py(t);
    if (showH || t === 0) grid.push(el("line", { x1: plot.x, y1: y, x2: plot.x + plot.w, y2: y, stroke: t === 0 ? c.ink.axis : c.ink.grid, "stroke-width": c.hair }));
    axes.push(label(c, yTicks[i], plot.x - fs * 0.6, y + fs * 0.35, { anchor: "end" }));
  });
  let lastRight = -Infinity;
  bins.edges.forEach((e) => {
    const text = edgeText(e);
    const w = c.measure(text, fs);
    const x = px(e);
    if (spec.grid === "vertical" || spec.grid === "both") grid.push(el("line", { x1: x, y1: plot.y, x2: x, y2: plot.y + plot.h, stroke: c.ink.grid, "stroke-width": c.hair }));
    if (x - w / 2 > lastRight + fs * 0.6) {
      axes.push(label(c, text, x, plot.y + plot.h + fs * 1.4, { anchor: "middle" }));
      lastRight = x + w / 2;
    }
  });
  axes.push(label(c, truncate(xTitle, plot.w, fs, 400, c.measure), plot.x + plot.w / 2, plot.y + plot.h + fs * 2 + fs * 1.1, { anchor: "middle" }));
  axes.push(label(c, yTitle, fr.plot.x + fs * 0.85, plot.y + plot.h / 2, { anchor: "middle", rotate: -90 }));

  const gap = c.hair * 2;
  bins.counts.forEach((count, i) => {
    const a = px(bins.edges[i]);
    const b = px(bins.edges[i + 1]);
    const y = py(count);
    const w = Math.max(1, b - a - gap);
    if (count > 0) marks.push(bar(a + gap / 2, y, w, plot.y + plot.h - y, c.base * 0.2, "top", { fill: series.color }));
    const text = String(count);
    if (labelBars && count > 0 && c.measure(text, fs, 500) <= w + gap) {
      labels.push(label(c, text, (a + b) / 2, y - fs * 0.45, { anchor: "middle", weight: 500, fill: c.ink.ink }));
    }
    const last = i === k - 1;
    const hit = addHit(c, {
      title: t(last ? "{from} to {to}" : "{from} to under {to}", { from: edgeText(bins.edges[i]), to: edgeText(bins.edges[i + 1]) }),
      rows: [{ label: t("Count"), value: String(count), color: series.color }],
      guide: { x: a, y: plot.y, w: b - a, h: plot.h },
    });
    targets.push(el("rect", { x: a, y: plot.y, width: b - a, height: plot.h, fill: "#000000", "fill-opacity": 0, "data-h": hit, "data-hit": 1 }));
  });

  const notes = annotate(c, {
    plot,
    value: (v) => (v >= 0 && v <= yScale.max ? py(v) : null),
    fmtValue: (v) => String(v),
    xPos: (key) => {
      const v = parseNumber(key, c.ds.decimal)?.value ?? null;
      if (v === null || v < x0 || v > x1) return null;
      return { c: px(v), lo: px(v), hi: px(v) };
    },
  });
  c.out.push(el("g", {}, fr.nodes), el("g", {}, notes.ranges), el("g", {}, grid), el("g", {}, marks), el("g", {}, notes.lines), el("g", {}, axes), el("g", {}, labels), el("g", {}, notes.over), el("g", {}, targets));
  return bins;
}

/* ------------------------------------------------------------------ heatmap */

export function drawHeatmap(c: Ctx, P: Prepared): void {
  const { spec } = c;
  const fs = c.fs;
  const n = P.categories.length;
  const k = P.series.length;
  const heat = heatStops(spec.palette);
  let stops = heat.stops;
  if (spec.theme === "dark") stops = heat.diverging ? stops.map((s) => (s === "#eaeaea" ? "#383838" : s)) : [...stops].reverse();

  const all = P.series.flatMap((s) => s.values.filter((v): v is number => v !== null));
  const min = all.length ? Math.min(...all) : 0;
  const max = all.length ? Math.max(...all) : 1;
  const centre = min < 0 && max > 0 ? 0 : (min + max) / 2;
  const reach = Math.max(max - centre, centre - min) || 1;
  const position = (v: number) => (heat.diverging ? 0.5 + (v - centre) / (2 * reach) : max === min ? 0.6 : (v - min) / (max - min));
  const lowT = heat.diverging ? position(min) : 0;
  const highT = heat.diverging ? position(max) : 1;

  const fr = frame(c, { items: [], pos: "none" });
  const plot: Rect = { ...fr.plot };
  const showScale = spec.legend !== "none" && all.length > 0;
  const scaleH = showScale ? fs * 2.3 : 0;
  const rowW = Math.min(Math.max(0, ...P.categories.map((t) => c.measure(t, fs))), c.W * 0.26);
  const headH = fs * 1.8;
  const gridX = plot.x + rowW + fs * 0.8;
  const gridW = Math.max(20, plot.x + plot.w - gridX);
  const cellW = gridW / k;
  const cellH = Math.min((plot.h - headH - scaleH) / Math.max(1, n), c.base * 4.6);
  const gridY = plot.y + headH;
  const gap = c.hair * 2;
  const unit = P.series.every((s) => unitOf(c, s.col).prefix === unitOf(c, P.series[0].col).prefix && unitOf(c, s.col).suffix === unitOf(c, P.series[0].col).suffix)
    ? unitOf(c, P.series[0].col)
    : null;

  const marks: SvgNode[] = [];
  const axes: SvgNode[] = [];
  const labels: SvgNode[] = [];
  P.series.forEach((s, j) => {
    axes.push(label(c, truncate(s.name, cellW - fs * 0.3, fs, 500, c.measure), gridX + cellW * (j + 0.5), plot.y + fs * 1.1, { anchor: "middle", weight: 500, fill: c.ink.ink }));
  });
  const every = Math.max(1, Math.ceil((fs * 1.15) / cellH));
  for (let i = 0; i < n; i += every) {
    axes.push(label(c, truncate(P.categories[i], rowW, fs, 400, c.measure), gridX - fs * 0.8, gridY + cellH * (i + 0.5) + fs * 0.35, { anchor: "end", fill: c.ink.ink }));
  }
  const showValues = spec.labels !== "off";
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < k; j++) {
      const s = P.series[j];
      const v = s.values[i];
      const x = gridX + cellW * j + gap / 2;
      const y = gridY + cellH * i + gap / 2;
      const w = Math.max(1, cellW - gap);
      const h = Math.max(1, cellH - gap);
      const hit = addHit(c, { title: P.categories[i], rows: [{ label: s.name, value: fmtFull(c, v, s.col) }] });
      if (v === null) {
        marks.push(el("rect", { x, y, width: w, height: h, rx: c.base * 0.2, fill: c.ink.grid, "fill-opacity": 0.5, "data-h": hit }));
        continue;
      }
      const fill = rampColor(stops, position(v));
      marks.push(el("rect", { x, y, width: w, height: h, rx: c.base * 0.2, fill, "data-h": hit }));
      const text = fmtData(c, v, s.col, unit ?? unitOf(c, s.col));
      if (showValues && h >= fs * 1.25 && c.measure(text, fs * 0.95, 500) <= w - fs * 0.3) {
        labels.push(label(c, text, x + w / 2, y + h / 2 + fs * 0.33, { anchor: "middle", size: fs * 0.95, weight: 500, fill: inkOn(fill) }));
      }
    }
  }

  const extra: SvgNode[] = [];
  if (showScale) {
    const id = `cs-ramp-${spec.palette}-${spec.theme}`;
    const barW = Math.min(gridW * 0.4, c.base * 15);
    const y = gridY + cellH * n + fs * 1.1;
    const lowText = fmtData(c, min, P.series[0].col, unit ?? { prefix: "", suffix: "" });
    const highText = fmtData(c, max, P.series[0].col, unit ?? { prefix: "", suffix: "" });
    const x = gridX + c.measure(lowText, fs) + fs * 0.6;
    const steps = 8;
    extra.push(
      el("defs", {}, [
        el(
          "linearGradient",
          { id, x1: 0, y1: 0, x2: 1, y2: 0 },
          Array.from({ length: steps + 1 }, (_, i) => el("stop", { offset: r2(i / steps), "stop-color": rampColor(stops, lowT + ((highT - lowT) * i) / steps) })),
        ),
      ]),
      label(c, lowText, gridX, y + fs * 0.75),
      el("rect", { x, y, width: barW, height: fs * 0.8, rx: fs * 0.2, fill: `url(#${id})` }),
      label(c, highText, x + barW + fs * 0.6, y + fs * 0.75),
    );
  }

  const notes = annotate(c, { plot });
  c.out.push(el("g", {}, fr.nodes), el("g", {}, marks), el("g", {}, axes), el("g", {}, labels), el("g", {}, extra), el("g", {}, notes.over));
}
