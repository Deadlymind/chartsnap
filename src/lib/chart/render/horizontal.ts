import { t } from "@/i18n";
import { inkOn } from "../palettes";
import { el, truncate, wrapText, type SvgNode } from "../svg";
import { annotate, hasLevels } from "./annotate";
import { PERCENT, PERCENT_UNIT, countsWhole, onLines, valueScale } from "./axis";
import { addHit, addMark, fmtData, fmtFull, fmtTyped, inFocus, inFull, label, layer, printed, sharedUnit, tickLabels, toneOf, type Ctx, type Prepared } from "./context";
import { frame, legendAt } from "./frame";
import { flag, take } from "./placing";
import { bar, clamp, namedRows, type Rect } from "./shapes";
import { crowned, findCategory, hasNegative, isOuter, shareText, stackSeries, stretchMean, warnOfHoles } from "./stack";

/** Bars that run left to right, with room for long names. */
export function drawHorizontal(c: Ctx, P: Prepared): void {
  const { spec, fs } = c;
  const n = P.categories.length;
  const all = P.series.map((_, s) => s);
  const { stack } = spec;
  const stacked = stack !== "none";
  const st = stackSeries(P, all, stack);
  if (stack === "percent" && hasNegative(P, all)) c.warnings.push(t("100% stacking ignores negative values."));
  if (stacked) warnOfHoles(c, P, all, false);

  let lo = Infinity;
  let hi = -Infinity;
  P.series.forEach((series, s) => {
    for (let i = 0; i < n; i++) {
      const v = series.values[i];
      for (const end of stacked ? [st.from[s][i], st.to[s][i]] : v === null ? [] : [v]) {
        lo = Math.min(lo, end);
        hi = Math.max(hi, end);
      }
    }
  });

  /** Segments of a stack cannot turn grey: they would run together. Side by side, two greys keep the pairs apart. */
  const barTone = (s: number, i: number) => toneOf(c, P, s, stacked && P.series.length > 1 ? null : P.ids[i], !stacked && s % 2 === 1 ? c.quietLine : c.quiet);
  const strong = (s: number) => !!c.spot && c.spot.series.length > 0 && c.spot.series.includes(P.series[s].col.index);
  const fr = frame(c, { items: P.series.map((s, i) => ({ label: s.name, color: toneOf(c, P, i, null), shape: "square" as const, strong: strong(i) })), pos: legendAt(c, P.series.length) });
  const plot: Rect = { ...fr.plot };
  const on = onLines(c);
  const cols = P.series.map((s) => s.col);
  const unit = stack === "percent" ? PERCENT_UNIT : sharedUnit(c, cols);
  const slots = stacked ? 1 : Math.max(1, P.series.length);
  const atFoot = spec.labelAt === "foot" || hasLevels(spec);

  const boldNames = !!c.spot?.keys;
  const names = printed(P);
  const widest = names.reduce((most, name) => Math.max(most, c.measure(name, fs, boldNames ? 700 : 400)), 0);
  const catW = Math.min(widest, c.W * (on ? 0.34 : 0.3));
  const yTitle = spec.yTitle.trim();
  const xTitle = spec.xTitle.trim();
  const left = catW + fs * 0.9 + (yTitle ? fs * 1.7 : 0);

  const gap = c.hair * 2;
  const share = clamp(spec.barShare, 0, 1);
  const groupOf = (band: number) => (share > 0 ? Math.min(band * share, slots * c.base * 4.4 + (slots - 1) * gap) : Math.min(band * 0.78, slots * c.base * 2.6 + (slots - 1) * gap));
  const barOf = (band: number) => Math.max(1, (groupOf(band) - gap * (slots - 1)) / slots);

  // Which bars get their number printed. Those that carry all their numbers need neither grid nor scale.
  const texts = P.series.map((s, k) => s.values.map((v, i) => (v === null ? "" : stack === "percent" ? shareText(c, st, k, i) : fmtData(c, v, s.col))));
  const high = (fr.plot.h - (on ? 0 : fs * 0.2) - (xTitle ? fs * 1.9 : 0)) / Math.max(1, n);
  const legible = (band: number) => barOf(band) + gap >= fs * 1.05 || (slots === 1 && band >= fs * 0.9);
  const labelTips = !stacked && (spec.labels === "on" || (spec.labels === "auto" && P.series.length === 1)) && legible(high - (on && spec.grid === "auto" && !xTitle && slots === 1 ? 0 : (fs * 2) / Math.max(1, n)));
  if (!stacked && spec.labels === "on" && !labelTips) c.warnings.push(t("Some numbers are left out, because they would cover each other."));
  const labelSegments = stacked && spec.labels !== "off";
  const fits = (s: number, i: number, width: number, height: number) => height >= fs * 1.25 && c.measure(texts[s][i], fs * 0.92, 600) <= width - fs * 0.6;
  const complete = stack === "percent" && labelSegments && all.every((s) => P.rows.every((_, i) => !st.share[s][i] || fits(s, i, ((st.share[s][i] ?? 0) / 100) * (fr.plot.w - left) - gap, barOf(high))));
  const bare = on && spec.grid === "auto" && !xTitle && ((labelTips && P.series.length === 1) || complete);
  // Where there is no room for all the numbers, the one that the headline is about is still printed.
  const told = labelTips || stacked ? [] : crowned(c, P, all);

  let tipW = 0;
  if (labelTips) for (const row of texts) for (const text of row) tipW = Math.max(tipW, c.measure(text, fs, 600));
  for (const { s, i } of told) tipW = Math.max(tipW, c.measure(texts[s][i], fs, 700));
  const axisH = bare ? 0 : fs * 2;
  plot.x += left;
  plot.w = Math.max(20, plot.w - left - Math.max(tipW > 0 ? tipW + fs * 0.6 : 0, bare ? 0 : fs * 1.2));
  const head = on ? axisH : fs * 0.2;
  const foot = (on ? 0 : axisH) + (xTitle ? fs * 1.9 : 0);
  plot.y += head;
  plot.h = Math.max(20, plot.h - head - foot);

  const target = clamp(Math.round(plot.w / (c.base * 7.5)), 2, 10);
  const scale = stack === "percent" ? PERCENT : valueScale(c, lo, hi, { zero: true, target, bars: true, whole: countsWhole(P.series.map((s) => s.col)) });
  const ticks = tickLabels(c, scale, unit);
  // Bars with their own numbers run to the edge instead of the next round number.
  const end = bare && stack !== "percent" && spec.axisMax === null && hi > 0 ? hi : scale.max;
  const start = bare && stack !== "percent" && spec.axisMin === null && lo < 0 ? lo * 1.02 : scale.min;
  // Below zero the numbers stand to the left of their bars, so the longest one needs room next to the names.
  const edge = plot.x;
  let dip = 0;
  if (((labelTips && !atFoot) || told.length > 0) && start < 0) {
    P.series.forEach((series, s) => {
      series.values.forEach((v, i) => {
        if (v !== null && v < 0 && (labelTips || told.some((one) => one.s === s && one.i === i))) dip = Math.max(dip, c.measure(texts[s][i], fs, 600) + fs * 0.7 - ((clamp(v, start, end) - start) / (end - start)) * (plot.w - tipW));
      });
    });
    dip = Math.min(dip, plot.w * 0.4);
  }
  plot.x += dip;
  plot.w -= dip;
  const px = (v: number) => plot.x + ((clamp(v, start, end) - start) / (end - start)) * plot.w;
  const zero = px(0);

  const band = plot.h / Math.max(1, n);
  const cy = (i: number) => plot.y + band * (i + 0.5);
  const groupH = groupOf(band);
  const barH = barOf(band);
  const radius = spec.round ? c.base * 0.3 : 0;

  c.plot = plot;
  c.axis = { dir: "x", min: start, max: end, from: plot.x, to: plot.x + plot.w };
  const grid: SvgNode[] = [];
  const axes: SvgNode[] = [];
  const marks: SvgNode[] = [];
  const base: SvgNode[] = [];
  const words: SvgNode[] = [];
  const targets: SvgNode[] = [];

  const showV = !bare && ["auto", "vertical", "both"].includes(spec.grid);
  let lastRight = -Infinity;
  scale.ticks.forEach((v, i) => {
    const x = px(v);
    const isBase = v === 0 || (!scale.ticks.includes(0) && i === 0);
    if (isBase) base.push(el("line", { x1: x, y1: plot.y, x2: x, y2: plot.y + plot.h, stroke: on ? c.ink.ink : c.ink.axis, "stroke-width": on ? c.hair * 1.5 : c.hair }));
    else if (showV) grid.push(el("line", { x1: x, y1: on ? plot.y - fs * 0.5 : plot.y, x2: x, y2: plot.y + plot.h, stroke: c.ink.grid, "stroke-width": c.hair }));
    if (bare) return;
    const w = c.measure(ticks[i], fs);
    if (x - w / 2 > lastRight + fs * 0.6) {
      axes.push(label(c, ticks[i], x, on ? plot.y - fs * 0.75 : plot.y + plot.h + fs * 1.4, { anchor: "middle" }));
      lastRight = x + w / 2;
    }
  });
  if (spec.grid === "horizontal" || spec.grid === "both") for (let i = 1; i < n; i++) grid.push(el("line", { x1: plot.x, y1: plot.y + band * i, x2: plot.x + plot.w, y2: plot.y + band * i, stroke: c.ink.grid, "stroke-width": c.hair }));
  if (xTitle) axes.push(label(c, truncate(xTitle, plot.w, fs, 400, c.measure), plot.x + plot.w / 2, plot.y + plot.h + foot - fs * 0.8, { anchor: "middle" }));
  if (yTitle) axes.push(label(c, truncate(yTitle, plot.h, fs, 400, c.measure), fr.plot.x + fs * 0.85, plot.y + plot.h / 2, { anchor: "middle", rotate: -90 }));

  // Names: at the page margin on the desk's charts, next to the bars otherwise. Long ones take two lines.
  const every = Math.max(1, Math.ceil((fs * 1.15) / band));
  const isHot = (i: number) => !!c.spot?.keys?.has(P.ids[i]);
  for (const i of namedRows(n, every, isHot)) {
    const hot = isHot(i);
    const o = { anchor: on ? ("start" as const) : ("end" as const), fill: c.ink.ink, weight: hot ? 700 : 400 };
    const x = on ? edge - left + (yTitle ? fs * 1.7 : 0) : edge - fs * 0.7;
    const room = Math.max(1, Math.min(3, Math.floor((band * every) / (fs * 1.2))));
    const lines = widest > catW && room > 1 ? wrapText(names[i], catW, fs, o.weight, c.measure, room) : [truncate(names[i], catW, fs, o.weight, c.measure)];
    lines.forEach((line, k) => axes.push(label(c, line, x, cy(i) + fs * 0.35 + (k - (lines.length - 1) / 2) * fs * 1.15, o)));
  }

  P.series.forEach((series, s) => {
    for (let i = 0; i < n; i++) {
      const v = series.values[i];
      if (v === null) continue;
      const fill = barTone(s, i);
      if (stacked) {
        const a = st.from[s][i];
        const b = st.to[s][i];
        if (a === b) continue;
        let x0 = px(a);
        const x1 = px(b);
        if (a !== 0 && Math.abs(x1 - x0) > gap * 1.5) x0 += b > a ? gap : -gap;
        const box = { x: Math.min(x0, x1), y: cy(i) - barH / 2, w: Math.abs(x1 - x0), h: barH };
        marks.push(bar(box.x, box.y, box.w, box.h, radius, isOuter(st, all.slice(s + 1), i, b > a) ? (b > a ? "right" : "left") : "none", { fill }));
        addMark(c, P, s, i, fill, { kind: "box", ...box }, { x: x1, y: cy(i) });
        if (labelSegments) {
          if (fits(s, i, box.w, barH)) {
            words.push(label(c, texts[s][i], on && s === 0 ? box.x + fs * 0.45 : box.x + box.w / 2, cy(i) + fs * 0.33, { anchor: on && s === 0 ? "start" : "middle", size: fs * 0.92, weight: 600, fill: inkOn(fill) }));
          }
        }
        continue;
      }
      const y = cy(i) - groupH / 2 + s * (barH + gap);
      const x = px(v);
      const box = { x: Math.min(x, zero), y, w: Math.abs(x - zero), h: barH };
      marks.push(bar(box.x, box.y, box.w, box.h, radius, v >= 0 ? "right" : "left", { fill }));
      addMark(c, P, s, i, fill, { kind: "box", ...box }, { x, y: y + barH / 2 });
      if (labelTips) {
        const near = !c.spot || inFocus(c, series.col.index, P.ids[i]);
        const anchor = v >= 0 ? "start" : "end";
        const inside = atFoot && barH >= fs * 0.95 && c.measure(texts[s][i], fs, 600) <= box.w - fs;
        const from = inside ? zero : x;
        const at = { x: v >= 0 ? from + fs * 0.45 : from - fs * 0.45, y: y + barH / 2 + fs * 0.35 };
        words.push(label(c, texts[s][i], at.x, at.y, { anchor, weight: near ? 600 : 400, fill: inside ? inkOn(fill) : near ? c.ink.ink : c.ink.ink2 }));
        take(c, texts[s][i], at.x, at.y, { anchor, weight: 600 });
      }
    }
  });
  for (const { s, i } of told) {
    const v = P.series[s].values[i] as number;
    const [w, h] = [c.measure(texts[s][i], fs, 700), fs * 1.2];
    const y = cy(i) - groupH / 2 + s * (barH + gap) + barH / 2 - h / 2;
    // Beside the longest of the bars that the number is higher than.
    const beside = c.marks.flatMap(({ shape }) => (shape.kind === "box" && shape.y < y + h && shape.y + shape.h > y ? [shape] : []));
    const x = v >= 0 ? Math.max(zero, ...beside.map((box) => box.x + box.w)) + fs * 0.45 : Math.min(zero, ...beside.map((box) => box.x)) - fs * 0.45 - w;
    words.push(...flag(c, texts[s][i], { x: clamp(x, fr.plot.x, fr.plot.x + fr.plot.w - w), y, w, h }, { weight: 700, fill: c.ink.ink }));
  }

  for (let i = 0; i < n; i++) {
    const hit = addHit(c, {
      title: inFull(P, i),
      rows: P.series.map((series, s) => {
        const part = stack === "percent" && st.share[s][i] !== null ? ` (${texts[s][i]})` : "";
        return { label: series.name, value: fmtFull(c, series.values[i], series.col) + part, color: barTone(s, i) };
      }),
      guide: { x: plot.x, y: plot.y + band * i, w: fr.plot.x + fr.plot.w - plot.x, h: band },
    });
    targets.push(el("rect", { x: fr.plot.x, y: plot.y + band * i, width: fr.plot.w, height: band, fill: "#000000", "fill-opacity": 0, "data-h": hit, "data-hit": 1 }));
  }

  const notes = annotate(c, {
    plot,
    horizontal: true,
    value: (v) => (v >= start && v <= end ? px(v) : null),
    fmtValue: (v, d = 0) => fmtTyped(c, v, d, cols[0] ?? null, unit),
    xPos: (key) => {
      const i = findCategory(P, key);
      return i < 0 ? null : { c: cy(i), lo: plot.y + band * i, hi: plot.y + band * (i + 1) };
    },
    point: (category, col) => {
      const i = findCategory(P, category);
      const s = P.series.findIndex((series) => series.col.index === col);
      const v = s < 0 || i < 0 ? null : P.series[s].values[i];
      if (v === null) return null;
      return { x: px(stacked ? st.to[s][i] : v), y: stacked ? cy(i) : cy(i) - groupH / 2 + s * (barH + gap) + barH / 2 };
    },
    mean: (from, to, col) => {
      const at = stretchMean(P, from, to, col);
      // The segments of a stack float, all but the first, and shares have no average in the numbers of the table.
      if (!at || (stacked && (stack === "percent" || P.series[0].col.index !== col))) return null;
      return { value: at.value, lo: cy(at.first) - groupH / 2 - fs * 0.2, hi: cy(at.last) + groupH / 2 + fs * 0.2 };
    },
  });

  c.out.push(
    layer("frame", fr.nodes),
    layer("grid", [...notes.ranges, ...grid, ...axes]),
    layer("marks", marks),
    layer("words", [...base, ...notes.lines, ...words, ...notes.over]),
    layer("targets", targets),
  );
}
