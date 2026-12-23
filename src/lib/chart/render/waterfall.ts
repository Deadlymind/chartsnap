import { t } from "@/i18n";
import { inkOn, seriesColors } from "../palettes";
import { runningSteps, type Step } from "../steps";
import { el, truncate, type SvgNode } from "../svg";
import { annotate } from "./annotate";
import { countsWhole, drawNames, gutter, onLines, planNames, scaleFor, valueAxis } from "./axis";
import { addHit, fmtChange, fmtData, fmtFull, fmtTyped, inFull, label, layer, printed, startOver, tickLabels, unitOf, type Ctx, type Prepared } from "./context";
import { emptyState, frame } from "./frame";
import { covers, overlap, take } from "./placing";
import { bar, clamp, type Rect } from "./shapes";
import { findCategory } from "./stack";

/** Gains and losses that lead from a first value to a total. */
export function drawWaterfall(c: Ctx, P: Prepared): void {
  const { spec } = c;
  const [{ values, name, col }] = P.series;
  const steps = runningSteps(P.categories, values, spec.closing, t("Total"), spec.sums, col.decimals);
  if (steps.length === 0) {
    emptyState(c, t('A waterfall needs numbers, and "{name}" has none.', { name }));
    return;
  }
  for (const s of steps.filter((s) => s.odd).slice(0, 2)) {
    const row = { name: inFull(P, s.i) };
    if (s.odd === "total") c.warnings.push(t("“{name}” is the sum of the rows above it, so it is drawn as a total.", row));
    else if (s.odd === "step") c.warnings.push(t("“{name}” is also the sum of the rows above it, but is drawn as one more step.", row));
    else c.warnings.push(t("“{name}” says {value}, but the rows above it add up to {sum}.", { ...row, value: fmtFull(c, s.to, col), sum: fmtFull(c, s.above, col) }));
  }
  const before = c.warnings.length;
  // Bars that carry all their numbers need neither grid nor scale.
  if (onLines(c) && spec.labels !== "off" && spec.grid === "auto" && !spec.yTitle.trim()) {
    if (paint(c, P, steps, true)) return;
    startOver(c, before);
  }
  paint(c, P, steps, false);
}

/** False when a number found no room, which only matters without a scale at the side. */
function paint(c: Ctx, P: Prepared, steps: Step[], bare: boolean): boolean {
  const { spec, fs } = c;
  const { col } = P.series[0];
  const fr = frame(c, { items: [], pos: "none" });
  const plot: Rect = { ...fr.plot };
  const on = onLines(c);
  const labels = spec.labels !== "off";
  let lo = 0;
  let hi = 0;
  for (const s of steps) {
    lo = Math.min(lo, s.from, s.to);
    hi = Math.max(hi, s.from, s.to);
  }
  const scale = scaleFor(lo, hi, true, clamp(Math.round((plot.h - fs * 3) / (c.base * 3.4)), 2, 8), countsWhole([col]));
  const unit = unitOf(c, col);
  const ticks = tickLabels(c, scale, unit);
  const left = bare ? 0 : gutter(c, ticks, spec.yTitle.trim());
  const head = labels || on ? fs * 1.7 : fs * 0.6;
  plot.x += left;
  plot.w = Math.max(20, plot.w - left);
  plot.y += head;
  plot.h -= head;
  const n = steps.length;
  const band = plot.w / n;
  const cx = (i: number) => plot.x + band * (i + 0.5);
  const xTitle = spec.xTitle.trim();
  const ids = steps.map((s) => (s.i < 0 ? "\u0000total" : P.ids[s.i]));
  const named: Prepared = { ...P, categories: steps.map((s) => s.name), ids, rows: steps.map((s) => (s.i < 0 ? -1 : P.rows[s.i])), xKind: "text" };
  const shown = printed(P);
  const names = planNames(c, { ...named, xCol: null, categories: steps.map((s) => (s.i < 0 ? s.name : shown[s.i])) }, band, { bars: true, continuous: false, bounds: [fr.plot.x, c.W - c.pad * 0.6] });
  plot.h = Math.max(20, plot.h - names.height - (xTitle ? fs * 1.9 : 0));
  // Without a scale at the side the bars can fill the height exactly.
  const [min, max] = bare ? [lo < 0 ? lo - (hi - lo) * 0.08 : 0, hi > 0 ? hi : 0] : [scale.min, scale.max];
  const py = (v: number) => plot.y + plot.h - ((v - min) / (max - min || 1)) * plot.h;
  c.plot = plot;

  const axis = valueAxis(c, { frame: fr.plot, plot, scale: bare ? { ...scale, ticks: [0] } : scale, texts: bare ? [""] : ticks, title: spec.yTitle.trim(), y: py, side: "left", lines: !bare && ["auto", "horizontal", "both"].includes(spec.grid) });
  const [up, down] = seriesColors(spec, 2);
  const keys = c.spot?.keys ?? null;
  const barW = Math.max(1, Math.min(band * (spec.barShare > 0 ? spec.barShare : 0.78), c.base * 9));
  const marks: SvgNode[] = [];
  const words: SvgNode[] = [];
  const targets: SvgNode[] = [];
  const values: { i: number; text: string; short: string; y: number; weight: number; fill: string; rank: number }[] = [];
  steps.forEach((s, i) => {
    const size = s.to - s.from;
    const own = spec.colors[col.index];
    const fill = keys ? (keys.has(ids[i]) ? c.accent : c.quiet) : s.total ? c.ink.ink2 : size >= 0 ? own || up : own ? c.quiet : down;
    const box = { x: cx(i) - barW / 2, y: Math.min(py(s.from), py(s.to)), w: barW, h: Math.max(c.hair, Math.abs(py(s.to) - py(s.from))) };
    marks.push(bar(box.x, box.y, box.w, box.h, spec.round ? c.base * 0.3 : 0, size >= 0 ? "top" : "bottom", { fill }));
    if (i < n - 1) marks.push(el("line", { x1: cx(i) + barW / 2, y1: py(s.to), x2: cx(i + 1) - barW / 2, y2: py(s.to), stroke: c.ink.axis, "stroke-width": c.hair }));
    c.marks.push({ key: `${col.index}:${s.i < 0 ? -1 : P.rows[s.i]}`, col: col.index, row: s.i < 0 ? -1 : P.rows[s.i], fill, shape: { kind: "box", ...box }, tip: { x: cx(i), y: py(s.to) } });
    if (labels) {
      const text = s.total || (i === 0 && size >= 0) ? fmtData(c, s.to, col) : fmtChange(c, size, col);
      const short = s.total || (i === 0 && size >= 0) ? fmtData(c, s.to, col, undefined, true) : (size > 0 ? "+" : "") + fmtData(c, size, col, undefined, true);
      const rank = keys?.has(ids[i]) ? 2 : s.total || i === 0 ? 1 : 0;
      // Losses hang below their start, so their number goes below the bar when there is room.
      const below = size < 0 && box.y + box.h + fs * 1.3 < plot.y + plot.h;
      const inside = size < 0 && !below && box.h > fs * 1.5;
      const y = below ? box.y + box.h + fs * 1.1 : inside ? box.y + box.h - fs * 0.5 : box.y - fs * 0.45;
      values.push({ i, text, short, y, weight: rank > 0 ? 700 : 600, fill: inside ? inkOn(fill) : c.ink.ink, rank });
    }
    const hit = addHit(c, {
      title: s.i < 0 ? s.name : inFull(P, s.i),
      rows: s.total ? [{ label: t("Total"), value: fmtFull(c, s.to, col), color: fill }] : [{ label: t("Change"), value: fmtChange(c, size, col), color: fill }, { label: t("Running total"), value: fmtFull(c, s.to, col) }],
      guide: { x: plot.x + band * i, y: plot.y, w: band, h: plot.h },
    });
    targets.push(el("rect", { x: plot.x + band * i, y: plot.y, width: band, height: plot.h, fill: "#000000", "fill-opacity": 0, "data-h": hit, "data-hit": 1 }));
  });
  // The bar that the headline is about has the first word, then the two ends, then whoever still has room.
  let lost = 0;
  for (const { i, text, short, y, weight, fill, rank } of values.sort((a, b) => b.rank - a.rank)) {
    const rim = fs * 0.2;
    // The number of the headline would rather be short than missing.
    const found = (rank === 2 && !bare ? [text, short] : [text]).flatMap((words) => {
      const w = c.measure(words, fs, weight);
      if (w > band * 2) return [];
      // A number that is wider than the gap between its neighbours may step aside a little, or away from the edge.
      const aside = Math.max(0, w / 2 + rim + barW / 2 - band) + c.hair;
      const edge = clamp(cx(i), w / 2, c.W - w / 2) - cx(i);
      // The headline's number and the totals may also float a little higher.
      const spots = (rank > 0 ? [0, 0.25, 0.5, 0.75] : [0]).flatMap((lift) => [0, aside, -aside, edge].map((step) => ({ words, x: cx(i) + step, y: y - fs * lift })));
      return spots.filter((spot) => {
        const place = { x: spot.x - w / 2 - rim, y: spot.y - fs * 0.85, w: w + rim * 2, h: fs * 1.1 };
        return place.x >= -rim && place.x + place.w <= c.W + rim && !c.taken.some((other) => overlap(other, place) > 0) && ![c.marks[i - 1], c.marks[i + 1]].some((mark) => mark && covers(mark, place) > 0);
      }).slice(0, 1);
    })[0];
    if (!found) {
      lost++;
      continue;
    }
    take(c, found.words, found.x, found.y, { anchor: "middle", weight });
    words.push(label(c, found.words, found.x, found.y, { anchor: "middle", weight, fill }));
  }
  if (bare && lost > 0) return false;
  if (lost > 0 && spec.labels === "on") c.warnings.push(t("Some numbers are left out, because they would cover each other."));
  const axes = [...axis.words, ...drawNames(c, names, names.labels(cx), plot.y + plot.h, (i) => i >= 0 && (steps[i].total || !!keys?.has(ids[i])))];
  if (xTitle) axes.push(label(c, truncate(xTitle, plot.w, fs, 400, c.measure), plot.x + plot.w / 2, plot.y + plot.h + names.height + fs * 1.1, { anchor: "middle" }));

  const notes = annotate(c, {
    plot,
    value: (v) => (v >= min && v <= max ? py(v) : null),
    fmtValue: (v, d = 0) => fmtTyped(c, v, d, col, unit),
    xPos: (key) => {
      const i = findCategory(named, key);
      return i < 0 ? null : { c: cx(i), lo: plot.x + band * i, hi: plot.x + band * (i + 1) };
    },
    point: (category) => {
      const i = findCategory(named, category);
      return i < 0 ? null : { x: cx(i), y: py(Math.max(steps[i].from, steps[i].to)), bar: true };
    },
  });
  c.out.push(layer("frame", fr.nodes), layer("grid", [...notes.ranges, ...axis.grid, ...axes]), layer("marks", marks), layer("words", [...notes.lines, ...words, ...notes.over]), layer("targets", targets));
  return true;
}
