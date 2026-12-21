export type ColumnType = "number" | "date" | "text";

export type ChartType =
  | "column"
  | "bar"
  | "line"
  | "area"
  | "combo"
  | "pie"
  | "donut"
  | "scatter"
  | "bubble"
  | "histogram"
  | "heatmap";

export type StackMode = "none" | "stacked" | "percent";

export type FilterOp = "contains" | "notContains" | "eq" | "neq" | "gt" | "gte" | "lt" | "lte" | "empty" | "notEmpty";

export interface RowFilter {
  id: string;
  col: number;
  op: FilterOp;
  value: string;
}

/** The raw grid the user edits, plus how to read it. */
export interface DataState {
  /** Every cell as text. Row 0 is the header row when `hasHeader` is true. */
  cells: string[][];
  /** Only built-in example cells remain marked. Editing or pasting clears the mark. */
  seeded?: boolean[][];
  hasHeader: boolean;
  /** Decimal mark: "dot" reads 1,234.5 and "comma" reads 1.234,5. */
  numberStyle: "auto" | "dot" | "comma";
  /** Column type overrides, keyed by column index. */
  types: Record<number, ColumnType>;
  sort: { col: number; dir: "asc" | "desc" } | null;
  filters: RowFilter[];
}

export interface Column {
  index: number;
  name: string;
  type: ColumnType;
  /** The type found by detection, before any override. */
  detected: ColumnType;
  raw: string[];
  /** Stable category keys when the displayed example text changes language. */
  keys?: string[];
  /** Parsed numbers (null where empty or unreadable). Filled for every column. */
  num: (number | null)[];
  /** Parsed dates as UTC milliseconds. */
  time: (number | null)[];
  /** Adornments seen on the numbers, used for a default number format. */
  prefix: string;
  suffix: string;
  decimals: number;
}

export interface Dataset {
  columns: Column[];
  rowCount: number;
  /** Rows before filters were applied. */
  totalRows: number;
  decimal: "dot" | "comma";
}

export type Separators = "1,234.5" | "1.234,5" | "1 234,5" | "1234.5";

export interface NumberFormat {
  decimals: number | "auto";
  separators: Separators;
  prefix: string;
  suffix: string;
  /** auto: axes shorten large numbers (12k), labels stay in full. */
  compact: "auto" | "on" | "off";
}

export type Annotation = { seeded?: boolean } & (
  | { id: string; kind: "line"; axis: "value" | "x"; value: string; label: string }
  | { id: string; kind: "range"; axis: "value" | "x"; from: string; to: string; label: string }
  | { id: string; kind: "point"; category: string; series: number; label: string }
  | { id: string; kind: "note"; text: string; x: number; y: number });

export type FontId = "system" | "arial" | "verdana" | "trebuchet" | "georgia" | "times" | "mono";

export interface ChartSpec {
  type: ChartType;
  /** Category / x column. null uses the row number. */
  x: number | null;
  /** Value columns. */
  series: number[];
  /** Combo charts: the series drawn as lines. */
  lineSeries: number[];
  /** Combo charts: lines get their own axis on the right. */
  secondAxis: boolean;
  /** Bubble charts: the column that sets bubble area. */
  size: number | null;
  /** Scatter and bubble: the column used to name each point. */
  label: number | null;
  stack: StackMode;
  sort: "none" | "asc" | "desc";
  /** Histogram bin count, 0 for automatic. */
  bins: number;
  /** Line and area charts: space points by their date or number instead of evenly. */
  xScale: "auto" | "even";
  /** Line and scatter value axes: always include zero. Bars always do. */
  zero: boolean;
  smooth: boolean;
  points: boolean;

  seeded?: Partial<Record<"title" | "subtitle" | "source", boolean>>;
  title: string;
  subtitle: string;
  source: string;
  xTitle: string;
  yTitle: string;
  y2Title: string;

  sizePreset: string;
  width: number;
  height: number;
  theme: "light" | "dark";
  transparent: boolean;
  font: FontId;
  textScale: number;

  palette: string;
  /** Per-series colour overrides, keyed by column index. */
  colors: Record<number, string>;
  grid: "auto" | "none" | "horizontal" | "vertical" | "both";
  legend: "auto" | "top" | "bottom" | "right" | "none";
  labels: "auto" | "on" | "off";
  number: NumberFormat;
  annotations: Annotation[];
}

export interface ChartDoc {
  id: string;
  name: string;
  seededName?: boolean;
  copies?: number;
  updatedAt: number;
  data: DataState;
  spec: ChartSpec;
}

export const SIZE_PRESETS: { id: string; label: string; hint: string; width: number; height: number }[] = [
  { id: "slide", label: "16:9 slide", hint: "1280 × 720", width: 1280, height: 720 },
  { id: "square", label: "Square post", hint: "1080 × 1080", width: 1080, height: 1080 },
  { id: "blog", label: "Wide blog", hint: "1200 × 630", width: 1200, height: 630 },
  { id: "a4half", label: "A4 half page", hint: "1240 × 874", width: 1240, height: 874 },
  { id: "custom", label: "Custom", hint: "any size", width: 960, height: 600 },
];

export const CHART_TYPES: { id: ChartType; label: string; hint: string }[] = [
  { id: "column", label: "Column", hint: "Compare values across categories" },
  { id: "bar", label: "Bar", hint: "Horizontal bars, good for long labels" },
  { id: "line", label: "Line", hint: "Change over time" },
  { id: "area", label: "Area", hint: "Volume over time" },
  { id: "combo", label: "Combo", hint: "Bars and lines together" },
  { id: "pie", label: "Pie", hint: "Parts of one whole" },
  { id: "donut", label: "Donut", hint: "Parts of a whole, with the total" },
  { id: "scatter", label: "Scatter", hint: "How two numbers relate" },
  { id: "bubble", label: "Bubble", hint: "Scatter with a third number as size" },
  { id: "histogram", label: "Histogram", hint: "How one number is distributed" },
  { id: "heatmap", label: "Heatmap", hint: "A table coloured by value" },
];

export function defaultSpec(): ChartSpec {
  return {
    type: "column",
    x: null,
    series: [],
    lineSeries: [],
    secondAxis: true,
    size: null,
    label: null,
    stack: "none",
    sort: "none",
    bins: 0,
    xScale: "auto",
    zero: false,
    smooth: false,
    points: false,
    title: "",
    subtitle: "",
    source: "",
    xTitle: "",
    yTitle: "",
    y2Title: "",
    sizePreset: "slide",
    width: 1280,
    height: 720,
    theme: "light",
    transparent: false,
    font: "system",
    textScale: 1,
    palette: "snap",
    colors: {},
    grid: "auto",
    legend: "auto",
    labels: "auto",
    number: { decimals: "auto", separators: "1,234.5", prefix: "", suffix: "", compact: "auto" },
    annotations: [],
  };
}

export function emptyData(): DataState {
  return { cells: [["", ""]], hasHeader: true, numberStyle: "auto", types: {}, sort: null, filters: [] };
}

export const uid = () => Math.random().toString(36).slice(2, 10);
