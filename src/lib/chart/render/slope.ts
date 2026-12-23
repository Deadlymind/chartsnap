import { t } from "@/i18n";
import { seriesColors } from "../palettes";
import { labelsInOrder } from "../calendar";
import { extent } from "../stats";
import { el, truncate, type SvgNode } from "../svg";
import { annotate } from "./annotate";
import type { Column } from "../types";
import { addHit, fmtChange, fmtData, fmtFull, inFull, label, layer, printed, toneOf, type Ctx, type Prepared } from "./context";
import { emptyState, frame } from "./frame";
import { clamp, spread, type Rect } from "./shapes";
import { fewOf } from "./stack";

interface Move {
  name: string;
  full: string;
  /** Column and row of the later end, for the focus and the transitions. */
  col: number;
  row: number;
  from: number;
  to: number;
  /** The columns that the two numbers stand in, for their decimals and units. */
  source: [from: Column, to: Column];
  color: string;
  near: boolean;
}

/** Two points in time, one line for each thing measured twice. */
export function drawSlope(c: Ctx, P: Prepared): void {
  const { spec, fs } = c;
  // Dates or months down the side: each column is one line, from the first row to the last.
  const overTime = P.xKind !== "text" || labelsInOrder(P.xCol?.keys ?? P.categories) || P.series.length < 2;
  const first = P.series[0];
  const last = P.series[P.series.length - 1];
  const inTime = P.xKind === "date" || P.xKind === "number";
  const order = P.categories.map((_, i) => i).filter((i) => !inTime || P.xNum[i] !== null);
  if (inTime) order.sort((a, b) => (P.xNum[a] as number) - (P.xNum[b] as number) || a - b);
  const start = order[0] ?? 0;
  const end = order[order.length - 1] ?? 0;
  const [up, down] = seriesColors(spec, 2);
  const keys = c.spot?.keys ?? null;

  const moves: Move[] = [];
  /** Things that have only one of their two numbers. */
  const lost: string[] = [];
  if (overTime) {
    P.series.forEach((s, i) => {
      const [from, to] = [s.values[start], s.values[end]];
      if (from === null || to === null || start === end) {
        if (start !== end) lost.push(s.name);
        return;
      }
      const near = !c.spot || c.spot.series.length === 0 || c.spot.series.includes(s.col.index);
      moves.push({ name: s.name, full: s.name, col: s.col.index, row: P.rows[end], from, to, source: [s.col, s.col], color: toneOf(c, P, i, null, c.quietLine), near });
    });
  } else {
    P.categories.forEach((name, i) => {
      const [from, to] = [first.values[i], last.values[i]];
      if (from === null || to === null) {
        if (from !== to) lost.push(inFull(P, i));
        return;
      }
      const near = !keys || keys.has(P.ids[i]);
      moves.push({ name, full: inFull(P, i), col: last.col.index, row: P.rows[i], from, to, source: [first.col, last.col], color: keys ? (near ? c.accent : c.quietLine) : to >= from ? up : down, near });
    });
  }
  if (moves.length === 0) {
    emptyState(c, t("A slope chart needs two number columns, or a list of dates with at least two rows."));
    return;
  }
  const when = overTime ? printed(P) : [];
  const heads = overTime ? [when[start], when[end]] : [first.name, last.name];
  if (!overTime && P.series.length > 2) c.warnings.push(t("A slope chart shows two columns: “{first}” and “{last}”.", { first: first.name, last: last.name }));
  if (lost.length > 0) c.warnings.push(t("Left out, because one of two numbers is missing: {names}.", { names: fewOf(lost) }));

  const fr = frame(c, { items: [], pos: "none" });
  const plot: Rect = { ...fr.plot };
  const texts = moves.map((m) => [fmtData(c, m.from, m.source[0]), fmtData(c, m.to, m.source[1])]);
  const weightOf = (m: Move) => (m.near ? 600 : 400);
  const space = fs * 0.55;
  const [fromW, toW] = [0, 1].map((side) => moves.reduce((most, m, i) => Math.max(most, c.measure(texts[i][side], fs, weightOf(m))), 0));
  const namesFor = (share: number) => moves.map((m) => truncate(m.name, plot.w * share, fs, weightOf(m), c.measure));
  const widest = (names: string[]) => Math.max(...moves.map((m, i) => c.measure(names[i], fs, weightOf(m)))) + space;
  let names = namesFor(0.24);
  // On a narrow chart the names stand only at the end of the lines, where they are read first.
  const both = plot.w - fromW - toW - widest(names) * 2 - fs * 2.2 > plot.w * 0.36;
  if (!both) names = namesFor(0.36);
  const leftW = fromW + (both ? widest(names) : 0);
  const rightW = toW + widest(names);
  const x0 = plot.x + leftW + fs * 1.1;
  const x1 = Math.max(x0 + 20, plot.x + plot.w - rightW - fs * 1.1);
  const head = fs * 2.4;
  plot.y += head;
  plot.h = Math.max(20, plot.h - head - fs * 0.6);
  c.plot = { x: x0, y: plot.y, w: x1 - x0, h: plot.h };

  const [min, max] = extent(moves.flatMap((m) => [m.from, m.to]));
  const lo = spec.axisMin !== null ? Math.min(spec.axisMin, min) : spec.zero ? Math.min(0, min) : min;
  const hi = spec.axisMax !== null ? Math.max(spec.axisMax, max) : max;
  const py = (v: number) => (hi === lo ? plot.y + plot.h / 2 : plot.y + plot.h - fs * 0.6 - ((v - lo) / (hi - lo)) * (plot.h - fs * 1.2));
  const gap = fs * 1.25;
  const leftY = spread(moves.map((m) => py(m.from)), gap, plot.y, plot.y + plot.h);
  const rightY = spread(moves.map((m) => py(m.to)), gap, plot.y, plot.y + plot.h);

  const grid: SvgNode[] = [x0, x1].map((x) => el("line", { x1: x, y1: plot.y - fs * 0.6, x2: x, y2: plot.y + plot.h, stroke: c.ink.axis, "stroke-width": c.hair }));
  const headY = plot.y - fs * 1.1;
  // Each heading stands over its own line as far as its half of the chart allows.
  const half = (x0 + x1) / 2;
  [
    { text: heads[0], x: x0, from: plot.x, to: half - fs * 0.4 },
    { text: heads[1], x: x1, from: half + fs * 0.4, to: plot.x + plot.w },
  ].forEach((head) => {
    const text = truncate(head.text, head.to - head.from, fs, 700, c.measure);
    const w = c.measure(text, fs, 700);
    grid.push(label(c, text, clamp(head.x, head.from + w / 2, head.to - w / 2), headY, { anchor: "middle", weight: 700, fill: c.ink.ink }));
  });

  const marks: SvgNode[] = [];
  const words: SvgNode[] = [];
  const targets: SvgNode[] = [];
  const dot = c.lineW * 1.6;
  // Without a number for every line, thirty names would only be a grey column.
  const room = Math.floor(plot.h / gap);
  const labelled = new Set(moves.map((_, i) => i).sort((a, b) => Number(moves[b].near) - Number(moves[a].near) || Math.abs(moves[b].to - moves[b].from) - Math.abs(moves[a].to - moves[a].from)).slice(0, room));
  moves.map((_, i) => i).sort((a, b) => Number(moves[a].near) - Number(moves[b].near)).forEach((i) => {
    const m = moves[i];
    const [a, b] = [{ x: x0, y: py(m.from) }, { x: x1, y: py(m.to) }];
    const width = m.near && c.spot ? c.lineW * 1.5 : c.lineW;
    marks.push(el("line", { x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: m.color, "stroke-width": width }));
    for (const p of [a, b]) marks.push(el("circle", { cx: p.x, cy: p.y, r: dot, fill: m.color, stroke: spec.transparent ? undefined : c.ink.surface, "stroke-width": spec.transparent ? undefined : c.hair }));
    c.marks.push({ key: `${m.col}:${m.row}`, col: m.col, row: m.row, fill: m.color, shape: { kind: "strip", pts: [a, b], width }, tip: b });
    const [before, after] = m.source;
    const hit = addHit(c, {
      title: m.full,
      rows: [
        { label: heads[0], value: fmtFull(c, m.from, before), color: m.color },
        { label: heads[1], value: fmtFull(c, m.to, after), color: m.color },
        { label: t("Change"), value: fmtChange(c, m.to - m.from, { ...after, shown: Math.max(before.shown, after.shown) }) },
      ],
    });
    targets.push(el("line", { x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: "#000000", "stroke-opacity": 0, "stroke-width": Math.max(c.base * 1.4, width), "data-h": hit, "data-hit": 1, "pointer-events": "stroke" }));
    if (!labelled.has(i)) return;
    const ink = { weight: weightOf(m), fill: m.near ? c.ink.ink : c.ink.ink2 };
    const values = texts[i];
    // The number stands next to the line, the name outside of it.
    words.push(label(c, values[0], x0 - fs * 0.7, leftY[i] + fs * 0.35, { anchor: "end", ...ink }));
    if (both) words.push(label(c, names[i], x0 - fs * 0.7 - c.measure(values[0], fs, ink.weight) - space, leftY[i] + fs * 0.35, { anchor: "end", weight: ink.weight, fill: c.ink.ink2 }));
    words.push(label(c, values[1], x1 + fs * 0.7, rightY[i] + fs * 0.35, ink));
    words.push(label(c, names[i], x1 + fs * 0.7 + c.measure(values[1], fs, ink.weight) + space, rightY[i] + fs * 0.35, { weight: ink.weight, fill: c.ink.ink2 }));
  });

  const notes = annotate(c, { plot: c.plot, value: (v) => (v >= lo && v <= hi ? clamp(py(v), plot.y, plot.y + plot.h) : null), fmtValue: (v) => fmtData(c, v, last.col) });
  c.out.push(layer("frame", fr.nodes), layer("grid", grid), layer("marks", marks), layer("words", [...notes.lines, ...words, ...notes.over]), layer("targets", targets));
}
