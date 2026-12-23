import { t } from "@/i18n";
import { dateNames } from "../dates";
import { formatValue, honestShare, stepDecimals, type Scale } from "../format";
import { accentColor, quietColor, quietLine, seriesColors } from "../palettes";
import { keyOf, namesOf, rowsOf, tailOf } from "../rows";
import { el, textEl, type Measure, type SvgNode } from "../svg";
import type { Trend } from "../trend";
import { MAX_SIDE, MIN_HEIGHT, MIN_WIDTH, SINGLE_SERIES, type ChartSpec, type Column, type ColumnType, type Dataset, type FontId } from "../types";
import { clamp, type Mark, type Pt, type Rect } from "./shapes";

/** What the tooltip shows for one hover target. */
export interface Hit {
  title: string;
  rows: { label: string; value: string; color?: string }[];
  /** A band (w > 0) or a vertical guide line (w = 0) to highlight, in chart pixels. */
  guide?: Rect;
}

/** Which way the value axis runs and what its ends stand for, in chart pixels. */
export interface ValueAxis {
  dir: "x" | "y";
  min: number;
  max: number;
  from: number;
  to: number;
}

export interface Scene {
  width: number;
  height: number;
  svg: SvgNode;
  hits: Hit[];
  /** Outlines of the data marks, for transitions and grips. */
  marks: Mark[];
  axis: ValueAxis | null;
  /** Where the title and the free notes stand, so they can be picked up on the page. `under` is the strip below its last line. */
  title: (Rect & { size: number; under: Rect }) | null;
  notes: ({ id: string } & Rect)[];
  plot: Rect | null;
  /** Lines have an axis of their own at the right. */
  dual: boolean;
  /** What the trend lines say, for the panel that sets them. */
  trends: (Pick<Trend, "text" | "equation" | "meaning"> & { name: string })[];
  /** The plotted columns with the colours they have outside of a story. */
  series: { col: number; name: string; color: string }[];
  warnings: string[];
  /** The plotted values as a table, for the accessible data view. */
  table: { head: string[]; rows: string[][] };
  summary: string;
}

const FRANKLIN = '"Libre Franklin", "Franklin Gothic Medium", "Helvetica Neue", Arial, sans-serif';
export const FONTS: Record<FontId, { label: string; stack: string }> = {
  franklin: { label: "Libre Franklin", stack: FRANKLIN },
  system: { label: "System sans", stack: 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif' },
  arial: { label: "Arial / Helvetica", stack: "Arial, Helvetica, sans-serif" },
  verdana: { label: "Verdana", stack: "Verdana, Geneva, sans-serif" },
  trebuchet: { label: "Trebuchet", stack: '"Trebuchet MS", "Lucida Grande", sans-serif' },
  georgia: { label: "Georgia", stack: 'Georgia, "Times New Roman", serif' },
  times: { label: "Times", stack: '"Times New Roman", Times, serif' },
  mono: { label: "Monospace", stack: 'ui-monospace, "Cascadia Mono", Consolas, Menlo, monospace' },
};

export interface Inks {
  surface: string;
  ink: string;
  ink2: string;
  grid: string;
  axis: string;
}

const INKS: Record<ChartSpec["ink"], Record<"light" | "dark", Inks>> = {
  news: {
    light: { surface: "#ffffff", ink: "#0f2233", ink2: "#51647a", grid: "#dde6ed", axis: "#8fa1b3" },
    dark: { surface: "#152536", ink: "#eaf1f7", ink2: "#a9bacb", grid: "#2b4056", axis: "#5d7690" },
  },
  neutral: {
    light: { surface: "#ffffff", ink: "#191919", ink2: "#666666", grid: "#e7e7e7", axis: "#c2c2c2" },
    dark: { surface: "#191919", ink: "#efefef", ink2: "#9c9c9c", grid: "#303030", axis: "#474747" },
  },
};
const PAGE_INKS: Inks = { surface: "var(--paper)", ink: "var(--ink)", ink2: "var(--ink-2)", grid: "var(--grid)", axis: "var(--axis)" };

export const inksOf = (spec: Pick<ChartSpec, "theme" | "ink">): Inks => (spec.theme === "page" ? PAGE_INKS : INKS[spec.ink][spec.theme]);

export interface Ctx {
  spec: ChartSpec;
  ds: Dataset;
  W: number;
  H: number;
  /** Base font size; every other size, stroke and gap is a multiple of it, so charts reflow at any canvas size. */
  base: number;
  /** Axis and label font size. */
  fs: number;
  pad: number;
  hair: number;
  lineW: number;
  ink: Inks;
  accent: string;
  quiet: string;
  /** The quiet colour of thin marks. */
  quietLine: string;
  /** The focus with the ids of its rows, or null when every mark keeps its colour. */
  spot: { series: number[]; keys: Set<string> | null } | null;
  measure: Measure;
  hits: Hit[];
  marks: Mark[];
  axis: ValueAxis | null;
  title: Scene["title"];
  notes: Scene["notes"];
  plot: Rect | null;
  dual: boolean;
  trends: Scene["trends"];
  /** Boxes of the words already on the chart, so that later ones keep clear of them. */
  taken: Rect[];
  /** Trend lines and reference lines, which words keep clear of as well. */
  paths: Pt[][];
  warnings: string[];
  /** Drawn in order, on top of the background. */
  out: SvgNode[];
}

export function makeCtx(ds: Dataset, spec: ChartSpec, measure: Measure): Ctx {
  const W = clamp(Math.round(spec.width) || 960, MIN_WIDTH, MAX_SIDE);
  const H = clamp(Math.round(spec.height) || 600, MIN_HEIGHT, MAX_SIDE);
  const base = clamp(Math.min(W, H * 1.7) / 62, 9, 34) * clamp(spec.textScale || 1, 0.6, 1.8);
  const { focus } = spec;
  return {
    spec,
    ds,
    W,
    H,
    base,
    fs: base * 0.92,
    pad: Math.round(base * 1.9 * clamp(spec.margin, 0, 3)),
    hair: Math.max(1, base / 13),
    lineW: Math.max(1.5, base / 6),
    ink: inksOf(spec),
    accent: accentColor(spec),
    quiet: quietColor(spec.theme),
    quietLine: quietLine(spec.theme),
    spot: focus && (focus.series.length > 0 || focus.keys.length > 0) ? { series: focus.series, keys: focus.keys.length > 0 ? new Set(focus.keys) : null } : null,
    measure,
    hits: [],
    marks: [],
    axis: null,
    title: null,
    notes: [],
    plot: null,
    dual: false,
    trends: [],
    taken: [],
    paths: [],
    warnings: [],
    out: [],
  };
}

/** Forgets everything drawn so far, for a second attempt with another layout. */
export function startOver(c: Ctx, warnings: number): void {
  c.hits.length = 0;
  c.marks.length = 0;
  c.notes.length = 0;
  c.trends.length = 0;
  c.taken.length = 0;
  c.paths.length = 0;
  c.out.length = 0;
  c.warnings.length = warnings;
}

export interface LabelOptions {
  size?: number;
  weight?: number;
  fill?: string;
  anchor?: "start" | "middle" | "end";
  rotate?: number;
  style?: string;
}

export const startsRTL = (text: string) => /^[^\p{L}]*[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(text);

/** Where a text stands without being cut off at the side. A chart may have no margin at all. */
function inPicture(c: Ctx, text: string, x: number, o: LabelOptions): number {
  const size = o.size ?? c.fs;
  // Hardly any letter is wider than high, so most words need no measuring.
  const most = text.length * size * 1.1;
  if (o.rotate || (x >= most && x + most <= c.W)) return x;
  const w = c.measure(text, size, o.weight ?? 400);
  const from = o.anchor === "middle" ? x - w / 2 : o.anchor === "end" ? x - w : x;
  return w > c.W ? x : x + clamp(from, 0, c.W - w) - from;
}

/** A text node. `y` is the baseline. */
export function label(c: Ctx, text: string, x: number, y: number, o: LabelOptions = {}): SvgNode {
  // SVG start/end anchors are logical. Preserve the chart's physical alignment.
  const rightToLeft = startsRTL(text);
  const anchor = !rightToLeft || o.anchor === "middle" ? o.anchor : o.anchor === "end" ? "start" : "end";
  return textEl(text, {
    direction: rightToLeft ? "rtl" : "ltr",
    "unicode-bidi": "isolate",
    x: inPicture(c, text, x, o),
    y,
    "font-size": o.size ?? c.fs,
    "font-weight": o.weight && o.weight !== 400 ? o.weight : undefined,
    fill: o.fill ?? c.ink.ink2,
    style: o.style,
    "text-anchor": anchor && anchor !== "start" ? anchor : undefined,
    transform: o.rotate ? `rotate(${o.rotate} ${Math.round(x * 100) / 100} ${Math.round(y * 100) / 100})` : undefined,
  });
}

export function addHit(c: Ctx, hit: Hit): number {
  c.hits.push(hit);
  return c.hits.length - 1;
}

/** Layers by name. Transitions fade the frame and move the marks. */
export const layer = (part: "frame" | "marks" | "grid" | "words" | "targets", nodes: SvgNode[]): SvgNode => el("g", { "data-part": part }, nodes);

/* ------------------------------------------------------------------ data */

export interface PSeries {
  col: Column;
  name: string;
  color: string;
  values: (number | null)[];
}

export interface Prepared {
  xCol: Column | null;
  xName: string;
  /** The names as they stand in the table. */
  categories: string[];
  /** What highlights and notes know each row by. No two are the same. */
  ids: string[];
  /** The row of the data behind each category, or -1 for a place that stays empty because its date is missing. */
  rows: number[];
  xNum: (number | null)[];
  xKind: ColumnType | "index";
  series: PSeries[];
}

/** Resolves the chosen columns into category labels and coloured series, optionally sorted by value. */
export function prepare(c: Ctx, sortable: boolean): Prepared {
  const { ds, spec } = c;
  const xCol = spec.x !== null ? (ds.columns[spec.x] ?? null) : null;
  const plottable = ds.columns.filter((col) => col.type === "number" && col.index !== xCol?.index);
  const chosen = spec.series.map((i) => plottable.find((col) => col.index === i)).filter((col): col is Column => !!col);
  const cols = SINGLE_SERIES.includes(spec.type) ? chosen.slice(0, 1) : chosen;
  let rows = Array.from({ length: ds.rowCount }, (_, i) => i);
  if (sortable && spec.sort !== "none" && cols.length > 0) {
    const total = (r: number) => cols.reduce((sum, col) => sum + (col.num[r] ?? 0), 0);
    const dir = spec.sort === "asc" ? 1 : -1;
    rows = [...rows].sort((a, b) => (total(a) - total(b)) * dir || a - b);
  }
  // A series keeps its colour when others are switched off. One series alone takes the first colour.
  const slots = spec.steady && cols.length > 1 ? cols.map((col) => plottable.indexOf(col)) : cols.map((_, i) => i);
  const colors = seriesColors(spec, Math.max(0, ...slots) + 1);
  if (c.spot?.keys) {
    const names = namesOf(spec, ds);
    const ids = rowsOf(names, ds.rowCount, [...c.spot.keys]).map((r) => keyOf(names, r));
    // A row that was filtered out or deleted cannot be in focus. The others keep their colours then.
    c.spot = ids.length > 0 ? { ...c.spot, keys: new Set(ids) } : c.spot.series.length > 0 ? { ...c.spot, keys: null } : null;
  }
  return {
    xCol,
    xName: xCol ? xCol.name : t("Row"),
    categories: rows.map((r) => (xCol ? xCol.raw[r] || t("(blank)") : String(r + 1))),
    ids: rows.map((r) => keyOf(xCol, r)),
    rows,
    xNum: rows.map((r) => (xCol ? (xCol.type === "date" ? xCol.time[r] : xCol.type === "number" ? xCol.num[r] : null) : r + 1)),
    xKind: xCol ? xCol.type : "index",
    series: cols.map((col, i) => ({
      col,
      name: col.name,
      color: spec.colors[col.index] || colors[slots[i]],
      values: rows.map((r) => col.num[r]),
    })),
  };
}

const apart = (P: Pick<Prepared, "xCol" | "rows">, i: number) => (P.rows[i] < 0 ? "" : tailOf(P.xCol, P.rows[i]));

/** The names as they stand on the chart: dates as people say them, and the year with the first of its months. */
export function printed(P: Pick<Prepared, "categories" | "xNum" | "xKind" | "xCol" | "rows">): string[] {
  if (P.xKind === "date") return dateNames(P.categories, P.xNum);
  let year = "";
  return P.categories.map((name, i) => {
    const tail = apart(P, i);
    if (!/^ \d/.test(tail) || tail === year) return name;
    year = tail;
    return name + tail;
  });
}

const fullNames = new WeakMap<Prepared, string[]>();

/** One name in full, for a tooltip or a description: 7 Jan 2025 where the axis says 7 Jan, and nothing that could be another row. */
export function inFull(P: Prepared, i: number): string {
  let names = fullNames.get(P);
  if (!names) fullNames.set(P, (names = (P.xKind === "date" ? dateNames(P.categories, P.xNum, "full") : P.categories).map((name, k) => name + apart(P, k))));
  return names[i];
}

/** The colour of one mark: its series colour, or the accent and the quiet tone when the chart has a focus. `id` is its row. */
export function toneOf(c: Ctx, P: Prepared, s: number, id: string | null, quiet = c.quiet): string {
  const series = P.series[s];
  const { spot } = c;
  if (!spot) return series.color;
  const place = spot.series.indexOf(series.col.index);
  const meant = (spot.series.length === 0 || place >= 0) && (!spot.keys || id === null || spot.keys.has(id));
  if (!meant) return quiet;
  // The accent goes to the one series that matters. A second one keeps its own colour.
  const accent = place === 0 || (spot.series.length === 0 && P.series.length === 1);
  return accent && !c.spec.colors[series.col.index] ? c.accent : series.color;
}

/** True when this mark belongs to what the headline is about. */
export function inFocus(c: Ctx, col: number, id: string | null): boolean {
  const { spot } = c;
  return !!spot && (spot.series.length === 0 || spot.series.includes(col)) && (!spot.keys || id === null || spot.keys.has(id));
}

export function addMark(c: Ctx, P: Prepared, s: number, i: number, fill: string, shape: Mark["shape"], tip: Pt): void {
  const col = P.series[s].col.index;
  const row = P.rows[i];
  c.marks.push({ key: `${col}:${row}`, col, row, fill, shape, tip });
}

/* ------------------------------------------------------------------ number formatting */

export interface Unit {
  prefix: string;
  suffix: string;
}

export const NO_UNIT: Unit = { prefix: "", suffix: "" };

/** The unit to print with a column's values: the format's own, or else what was found in the data ($, %, €). */
export function unitOf(c: Ctx, col?: Column | null): Unit {
  const nf = c.spec.number;
  if (nf.prefix || nf.suffix) return { prefix: nf.prefix, suffix: nf.suffix };
  return col ? { prefix: col.prefix, suffix: col.suffix } : NO_UNIT;
}

/** The unit shared by every column, or none if they differ (an axis cannot show two). */
export function sharedUnit(c: Ctx, cols: Column[]): Unit {
  const units = cols.map((col) => unitOf(c, col));
  const first = units[0] ?? NO_UNIT;
  return units.every((u) => u.prefix === first.prefix && u.suffix === first.suffix) ? first : NO_UNIT;
}

/** Axis tick: decimals follow the tick step; large numbers shorten to 12k unless that is switched off. */
export function fmtTick(c: Ctx, v: number, scale: Scale, unit: Unit): string {
  const nf = c.spec.number;
  const compact = nf.compact === "on" || (nf.compact === "auto" && Math.max(Math.abs(scale.min), Math.abs(scale.max)) >= 10000);
  const need = stepDecimals(scale.step);
  // A tick label must equal its gridline, so a fixed Decimals setting that would round it (0.5 to "1", 1.5M to "2M") is not used on the axis.
  const tickNf = nf.decimals !== "auto" && (compact || nf.decimals < need) ? { ...nf, decimals: "auto" as const } : nf;
  return formatValue(v, tickNf, { decimals: need, compact, step: scale.step, ...unit });
}

/** Tick labels for a whole scale. */
export const tickLabels = (c: Ctx, scale: Scale, unit: Unit) => scale.ticks.map((v) => fmtTick(c, v, scale, unit));

/** Data label: at most two decimals, more where everything is smaller than that. Shortened only when the format or the room asks for it. */
export function fmtData(c: Ctx, v: number, col: Column | null, unit?: Unit, short = false): string {
  return formatValue(v, c.spec.number, {
    decimals: col?.shown ?? 0,
    compact: short || c.spec.number.compact === "on",
    ...(unit ?? unitOf(c, col)),
  });
}

/** A share in percent. 99.7 is not all of it, and 0.3 is not nothing. */
export function fmtShare(c: Ctx, share: number, usual = 0): string {
  const { pct, decimals } = honestShare(share, usual);
  return formatValue(pct, { ...c.spec.number, decimals: "auto" }, { decimals, compact: false, suffix: "%" });
}

/** A change with its sign: +36 or −12. */
export const fmtChange = (c: Ctx, v: number, col: Column | null) => (v > 0 ? "+" : "") + fmtData(c, v, col);

/** Label for a value the user typed (a reference line): keeps the decimals they typed, even on whole-number data. */
export function fmtTyped(c: Ctx, v: number, decimals: number, col: Column | null, unit: Unit): string {
  return formatValue(v, c.spec.number, { decimals: Math.max(col?.shown ?? 0, Math.min(4, decimals)), compact: c.spec.number.compact === "on", ...unit });
}

/** Tooltip and table value: full precision, never shortened. */
export function fmtFull(c: Ctx, v: number | null, col: Column | null, unit?: Unit): string {
  if (v === null) return "–";
  return formatValue(v, c.spec.number, { decimals: col?.decimals ?? 0, compact: false, ...(unit ?? unitOf(c, col)) });
}
