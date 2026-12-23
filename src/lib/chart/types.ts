export type ColumnType = "number" | "date" | "text";
/** The decimal mark: "dot" reads 1,234.5 and "comma" reads 1.234,5. */
export type NumberStyle = "dot" | "comma";
/** Which part of 03/04/2025 is the day. */
export type DateOrder = "dmy" | "mdy";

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
  | "heatmap"
  | "slope"
  | "waterfall"
  | "multiples";

export type StackMode = "none" | "stacked" | "percent";

export type FilterOp = "contains" | "notContains" | "eq" | "neq" | "gt" | "gte" | "lt" | "lte" | "empty" | "notEmpty";

export interface RowFilter {
  id: string;
  col: number;
  op: FilterOp;
  value: string;
}

/** The habits of a place. */
export interface Home {
  style?: NumberStyle;
  order?: DateOrder;
}

/** The raw grid the user edits, plus how to read it. */
export interface DataState {
  /** Every cell as text. Row 0 is the header row when `hasHeader` is true. */
  cells: string[][];
  /** Only built-in example cells remain marked. Editing or pasting clears the mark. */
  seeded?: boolean[][];
  hasHeader: boolean;
  numberStyle: "auto" | NumberStyle;
  /** Missing in tables from before there was a choice. */
  dateOrder?: "auto" | DateOrder;
  /** How numbers and dates are written where the table came from. It decides what the table itself leaves open. */
  home?: Home;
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
  /** What each row is called where it must not be mistaken: its name, or "Jan 2025" and "Jan (2)" where the name comes back. */
  ids: string[];
  /** Some names come back, and nothing in the table tells their rows apart. */
  doubles?: boolean;
  /** Parsed numbers (null where empty or unreadable). Filled for every column. */
  num: (number | null)[];
  /** Parsed dates as UTC milliseconds. */
  time: (number | null)[];
  /** Adornments seen on the numbers, used for a default number format. */
  prefix: string;
  suffix: string;
  decimals: number;
  /** Decimals of a number on the chart: two at most, or more when everything in the column is smaller than that. */
  shown: number;
}

/** A cell in a column of numbers or dates that is neither empty nor one of them. */
export interface Unread {
  col: number;
  row: number;
  text: string;
}

export interface Dataset {
  columns: Column[];
  rowCount: number;
  /** Rows before filters were applied. */
  totalRows: number;
  /** Where each row stands in the table, counted from its first line. */
  at: number[];
  decimal: NumberStyle;
  /** How 03/04/2025 is read, per column. Typed dates are read the same way. */
  dateOrder: DateOrder[];
  /** A number and a date that could be read in two ways, as long as nobody has decided. */
  open: { number: string | null; date: { text: string; col: number } | null };
  /** Cells that could not be read, in the rows that are used. */
  unread: Unread[];
}

export type Separators = "1,234.5" | "1.234,5" | "1 234,5" | "1 234.5" | "1\u2019234.5" | "12,34,567.8" | "1234.5";

export interface NumberFormat {
  decimals: number | "auto";
  separators: Separators;
  prefix: string;
  suffix: string;
  /** auto: axes shorten large numbers (12k), labels stay in full. */
  compact: "auto" | "on" | "off";
}

export type Annotation = {
  seeded?: boolean;
  /** Drawn for the story, so nobody has to be told when it does not suit this kind of chart. */
  told?: boolean;
} & (
  | { id: string; kind: "line"; axis: "value" | "x"; value: string; label: string }
  | { id: string; kind: "range"; axis: "value" | "x"; from: string; to: string; label: string }
  | { id: string; kind: "point"; category: string; series: number; label: string }
  /** The average of one series over a stretch of categories. It follows the data. */
  | { id: string; kind: "mean"; from: string; to: string; series: number; label: string }
  | { id: string; kind: "note"; text: string; x: number; y: number });

export type FontId = "franklin" | "system" | "arial" | "verdana" | "trebuchet" | "georgia" | "times" | "mono";

/** What the chart is about. These marks take the accent colour, everything else steps back. */
export interface Focus {
  /** Column indices of the series in focus. The first takes the accent. Empty means every series. */
  series: number[];
  /** Category keys in focus, as they stand in the data. Empty means every category. */
  keys: string[];
}

/** The finding behind the headline. While it is set, the chart keeps telling it as the numbers change. */
export interface Story {
  /** The id of a finding, or "auto" for whichever is strongest. */
  id: string;
  /** Write the title from it. */
  title: boolean;
  /** Colour the marks it is about and quieten the rest. */
  color: boolean;
  /** Draw its evidence, such as the two averages behind "doubled". */
  mark: boolean;
}

/** What the numbers said when a headline was written by hand. */
export interface Facts {
  /** Kind of chart and plotted columns. Only the same view can lose a finding. */
  view: string;
  /** Every plotted value in one short text. */
  sum: string;
  /** What the leading findings were about, by their id. */
  said: Record<string, Claim>;
  /** Figures in the headline that came from the table or from a finding. */
  figures: string[];
}

/** What one finding says, without its words. */
export interface Claim {
  way: string;
  much: number | null;
  series: number[];
  keys: string;
}

export type ChartTheme =
  | "light"
  | "dark"
  /** Colours come from the page's own CSS variables. Only for charts drawn on this site. */
  | "page";

export const SEEDED_FIELDS = ["title", "subtitle", "source", "palette", "number"] as const;
export type SeededField = (typeof SEEDED_FIELDS)[number];

export interface ChartSpec {
  type: ChartType;
  /** Category / x column. null uses the row number. */
  x: number | null;
  /** Value columns. */
  series: number[];
  /** Combo charts: the series drawn as lines. */
  lineSeries: number[];
  /** Combo charts: lines have an axis of their own at the right, share the one of the bars, or do what their numbers need. */
  lineAxis: "auto" | "own" | "shared";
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
  /** Fixed ends of the value axis, or null to fit the data. */
  axisMin: number | null;
  axisMax: number | null;
  smooth: boolean;
  points: boolean;
  /** A straight line through the data, or the average of the last few points. */
  trend: "none" | "linear" | "average";
  /** Points in the moving average. */
  window: number;
  /** Print the equation (or what the average covers) beside the trend line. */
  equation: boolean;
  /** Width of a bar as a share of its place, or 0 for slim bars that never grow wide. */
  barShare: number;
  /** Bars start at zero, because their length is the value. Only the page about chart mistakes breaks this rule. */
  cut?: true;
  /** Waterfall: close with a bar for the total. */
  closing: boolean;
  /** Waterfall: whether rows that hold the sum of those above them are totals, or one more step each. */
  sums: "auto" | "on" | "off";
  /** Small multiples: panels across, 0 for automatic. */
  across: number;
  /** Small multiples: every panel shares one value axis. */
  sameScale: boolean;
  /** Small multiples: the kind of panel. */
  panel: "auto" | "line" | "column";

  story: Story | null;
  focus: Focus | null;

  /** What came with a sample and nobody has changed since. It is translated, and it goes when other data comes. */
  seeded?: Partial<Record<SeededField, boolean>>;
  title: string;
  /** What a headline of somebody's own relied on, so that the desk can ask when that has changed. */
  checked?: Facts;
  subtitle: string;
  source: string;
  /** Alternative text written by hand. Empty uses the description made from the data. */
  alt: string;
  xTitle: string;
  yTitle: string;
  y2Title: string;

  sizePreset: string;
  width: number;
  height: number;
  theme: ChartTheme;
  /** "news" is blue-black on white, "neutral" is plain grey. */
  ink: "news" | "neutral";
  transparent: boolean;
  font: FontId;
  textScale: number;
  titleWeight: number;
  /** Size of the title against the default. */
  titleScale: number;
  /** Space around the chart against the default. */
  margin: number;
  /** The heavy rule above the title. */
  rule: boolean;
  /** Bars with round ends, instead of square ones. */
  round: boolean;
  /** Where the numbers of the value axis stand: on their grid lines, or beside the chart. */
  axisLabels: "on" | "beside";

  palette: string;
  /** The colours of the palette "own", in order. */
  ownColors: string[];
  /** Per-series colour overrides, keyed by column index. */
  colors: Record<number, string>;
  /** A series keeps its colour when others are switched off. */
  steady: boolean;
  grid: "auto" | "none" | "horizontal" | "vertical" | "both";
  legend: "auto" | "top" | "bottom" | "right" | "none";
  labels: "auto" | "on" | "off";
  /** The value of a bar stands at its end, or inside at its foot. */
  labelAt: "end" | "foot";
  number: NumberFormat;
  annotations: Annotation[];
}

export interface ChartDoc {
  /** The worksheet that the table came from, while its workbook is open. */
  sheet?: { book: string; at: number };
  id: string;
  name: string;
  seededName?: boolean;
  copies?: number;
  /** The chart of the classic design that this one was taken from, and when that was saved. */
  classic?: { id: string; at: number };
  updatedAt: number;
  data: DataState;
  spec: ChartSpec;
}

export const SIZE_PRESETS: { id: string; label: string; hint: string; width: number; height: number }[] = [
  { id: "slide", label: "16:9 slide", hint: "1280 × 720", width: 1280, height: 720 },
  { id: "square", label: "Square post", hint: "1080 × 1080", width: 1080, height: 1080 },
  { id: "blog", label: "Wide blog", hint: "1200 × 630", width: 1200, height: 630 },
  { id: "a4half", label: "A4 half page", hint: "1240 × 874", width: 1240, height: 874 },
  { id: "story", label: "Phone story", hint: "1080 × 1920", width: 1080, height: 1920 },
  { id: "custom", label: "Custom", hint: "any size", width: 960, height: 600 },
];

export const MIN_WIDTH = 200;
export const MIN_HEIGHT = 150;
export const MAX_SIDE = 4000;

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
  { id: "slope", label: "Slope", hint: "Who gained and who lost between two points" },
  { id: "waterfall", label: "Waterfall", hint: "How gains and losses add up" },
  { id: "multiples", label: "Small multiples", hint: "One small chart for each series" },
];

/** Types that plot a single value column. */
export const SINGLE_SERIES: readonly ChartType[] = ["pie", "donut", "histogram", "waterfall"];
/** Types whose x axis is a number instead of a category. */
export const NUMERIC_X: readonly ChartType[] = ["scatter", "bubble", "histogram"];

export function defaultSpec(): ChartSpec {
  return {
    type: "column",
    x: null,
    series: [],
    lineSeries: [],
    lineAxis: "auto",
    size: null,
    label: null,
    stack: "none",
    sort: "none",
    bins: 0,
    xScale: "auto",
    zero: false,
    axisMin: null,
    axisMax: null,
    smooth: false,
    points: false,
    trend: "none",
    window: 3,
    equation: true,
    barShare: 0.72,
    closing: true,
    sums: "auto",
    across: 0,
    sameScale: true,
    panel: "auto",
    story: null,
    focus: null,
    title: "",
    subtitle: "",
    source: "",
    alt: "",
    xTitle: "",
    yTitle: "",
    y2Title: "",
    sizePreset: "slide",
    width: 1280,
    height: 720,
    theme: "light",
    ink: "news",
    transparent: false,
    font: "franklin",
    textScale: 1,
    titleWeight: 900,
    titleScale: 1.35,
    margin: 1,
    rule: true,
    round: false,
    axisLabels: "on",
    palette: "desk",
    ownColors: [],
    colors: {},
    steady: true,
    grid: "auto",
    legend: "auto",
    labels: "auto",
    labelAt: "end",
    number: { decimals: "auto", separators: "1,234.5", prefix: "", suffix: "", compact: "auto" },
    annotations: [],
  };
}

/** What charts saved before the redesign looked like. Opening one must not restyle it. */
export const LEGACY_LOOK = {
  font: "system",
  titleWeight: 700,
  titleScale: 1,
  margin: 1,
  rule: false,
  round: true,
  axisLabels: "beside",
  ink: "neutral",
  palette: "snap",
  steady: false,
  barShare: 0,
} as const satisfies Partial<ChartSpec>;

export function emptyData(): DataState {
  return { cells: [["", ""]], hasHeader: true, numberStyle: "auto", types: {}, sort: null, filters: [] };
}

export const uid = () => Math.random().toString(36).slice(2, 10);
