import { t } from "@/i18n";
import { isScale } from "./stats";
import type { ChartSpec, ChartType, Column, ColumnType, DataState, Dataset, RowFilter } from "./types";

export const MAX_ROWS = 5000;
export const MAX_COLS = 60;

/* ------------------------------------------------------------------ delimited text */

const DELIMITERS = ["\t", ";", ",", "|"] as const;

function countOutsideQuotes(line: string, delimiter: string): number {
  let n = 0;
  let quoted = false;
  for (const ch of line) {
    if (ch === '"') quoted = !quoted;
    else if (ch === delimiter && !quoted) n += 1;
  }
  return n;
}

/** Picks tab, semicolon, comma or pipe by looking at how evenly each splits the first lines. */
export function detectDelimiter(text: string): string {
  const lines = text
    .split(/\r\n|\n|\r/)
    .filter((l) => l.trim() !== "")
    .slice(0, 40);
  if (lines.length === 0) return ",";
  // One column of numbers such as 1,200: the commas are thousands separators, not delimiters.
  const grouped = /^\s*[-+(]?\s*[$€£¥]?\s*\d{1,3}(,\d{3})+(\.\d+)?\s*[%)]?\s*$/;
  if (!/[\t;|]/.test(text) && lines.some((l) => l.includes(",")) && lines.every((l) => !l.includes(",") || grouped.test(l))) return "\t";
  let best = ",";
  let bestTotal = 0;
  for (const d of DELIMITERS) {
    const counts = lines.map((l) => countOutsideQuotes(l, d));
    const total = counts.reduce((a, b) => a + b, 0);
    if (total === 0) continue;
    const freq = new Map<number, number>();
    for (const c of counts) freq.set(c, (freq.get(c) ?? 0) + 1);
    const [mode, hits] = [...freq.entries()].sort((a, b) => b[1] - a[1])[0];
    // A delimiter that gives the same number of fields on (nearly) every line wins outright.
    if (mode > 0 && hits / lines.length >= 0.9) return d;
    if (total > bestTotal) {
      bestTotal = total;
      best = d;
    }
  }
  return best;
}

/** RFC 4180 style parser: quoted fields, doubled quotes and line breaks inside quotes. */
export function parseDelimited(text: string, delimiter = detectDelimiter(text), tidy = true): string[][] {
  const src = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  let wasQuoted = false;
  const endCell = () => {
    row.push(wasQuoted ? cell : cell.trim());
    cell = "";
    wasQuoted = false;
  };
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else quoted = false;
      } else cell += ch;
      continue;
    }
    if (ch === '"' && cell.trim() === "") {
      quoted = true;
      wasQuoted = true;
      cell = "";
    } else if (ch === delimiter) endCell();
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i += 1;
      endCell();
      rows.push(row);
      row = [];
    } else cell += ch;
  }
  if (cell !== "" || row.length > 0) {
    endCell();
    rows.push(row);
  }
  return tidy ? tidyGrid(rows) : rows;
}

export interface Trimmed {
  rows: string[][];
  /** Rows and columns with something in them, before the limits. */
  total: number;
  wide: number;
}

/** Drops empty rows and trailing empty columns, pads every row to the same width and stops at the limits. */
export function trimGrid(rows: string[][]): Trimmed {
  const filled = rows.filter((r) => r.some((c) => c.trim() !== ""));
  let wide = 0;
  for (const r of filled) {
    for (let c = r.length - 1; c >= wide; c--) {
      if (r[c].trim() !== "") {
        wide = c + 1;
        break;
      }
    }
  }
  const width = Math.min(wide, MAX_COLS);
  return { rows: filled.slice(0, MAX_ROWS + 1).map((r) => Array.from({ length: width }, (_, c) => (r[c] ?? "").trim())), total: filled.length, wide };
}

export const tidyGrid = (rows: string[][]): string[][] => trimGrid(rows).rows;

/** Copied cells or typed text as a table. */
export const tableOf = (text: string): Trimmed => trimGrid(parseDelimited(text, undefined, false));

/* ------------------------------------------------------------------ numbers */

const CUR = "$€£¥₹₩₽₺₫฿₪";
const NULLS = new Set(["", "-", "–", "—", "n/a", "na", "null", "nan", "#n/a", "..", "…"]);

export const isBlank = (raw: string) => NULLS.has(raw.trim().toLowerCase());

interface NumberParts {
  body: string;
  negative: boolean;
  prefix: string;
  suffix: string;
  multiplier: number;
}

/** Peels sign, currency, percent and k/M/B off a cell, leaving the digits and separators. */
function splitNumber(raw: string): NumberParts | null {
  let s = raw.trim().replace(/[\u00a0\u202f\u2009]/g, " ");
  if (!s || s.length > 40) return null;
  // Excel's Accounting format shows zero as "$ -" or "- €".
  if (new RegExp(`^(?:[${CUR}]\\s*[-−–—]|[-−–—]\\s*[${CUR}])$`).test(s)) return { body: "0", negative: false, prefix: "", suffix: "", multiplier: 1 };
  let negative = false;
  const takeParens = () => {
    if (/^\(.+\)$/.test(s)) {
      negative = !negative;
      s = s.slice(1, -1).trim();
    }
  };
  takeParens();
  const takeSign = () => {
    const m = /^[-−–+]\s*/.exec(s);
    if (m) {
      if (m[0][0] !== "+") negative = !negative;
      s = s.slice(m[0].length);
    }
  };
  let prefix = "";
  let suffix = "";
  let multiplier = 1;
  takeSign();
  // Only real currency codes count as a prefix: "INV-1001", "SKU 12" and "JAN 2024" are text or dates, not numbers.
  const ISO = "USD|EUR|GBP|JPY|CHF|CAD|AUD|NZD|CNY|INR|SEK|NOK|DKK|PLN|CZK|HUF|RON|BGN|BRL|MXN|ARS|CLP|COP|ZAR|KRW|TRY|RUB|UAH|SGD|HKD|TWD|AED|SAR|QAR|KWD|EGP|MAD|ILS|THB|IDR|MYR|PHP|VND|PKR|NGN";
  let m = new RegExp(`^([${CUR}]|[A-Z]{1,2}\\$|(?:${ISO})(?=[\\s\\d.,-]))\\s*`).exec(s);
  if (m) {
    prefix = /^[A-Z]{3}$/.test(m[1]) ? `${m[1]} ` : m[1];
    s = s.slice(m[0].length);
    takeParens();
  }
  takeSign();
  m = new RegExp(`\\s*(%|[${CUR}]|[A-Z]{3})$`).exec(s);
  // "10 MAY" and "3 MON" are dates that lost their year, not amounts with a unit.
  if (m && !/^(?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC|MON|TUE|WED|THU|FRI|SAT|SUN)$/.test(m[1])) {
    suffix = m[1] === "%" ? "%" : ` ${m[1]}`;
    s = s.slice(0, s.length - m[0].length);
    takeParens();
  }
  m = /\s?(k|K|M|B|bn)$/.exec(s);
  if (m && /\d$/.test(s.slice(0, s.length - m[0].length))) {
    multiplier = m[1].toLowerCase() === "k" ? 1e3 : m[1] === "M" ? 1e6 : 1e9;
    s = s.slice(0, s.length - m[0].length);
  }
  if (!/^(?=.*\d)[\d.,' ’]+(?:[eE][-+]?\d+)?$/.test(s)) return null;
  // Spaces and apostrophes are only allowed as thousands separators.
  const mantissa = s.replace(/[eE][-+]?\d+$/, "");
  if (/[ '’]/.test(mantissa)) {
    if (!/^\d{1,3}(?:[ '’]\d{3})+(?:[.,]\d+)?$/.test(mantissa)) return null;
    s = s.replace(/[ '’]/g, "");
  }
  return { body: s, negative, prefix, suffix, multiplier };
}

/** Which decimal mark a number must be using, or "either" when it could be both. */
function styleOf(body: string): "dot" | "comma" | "either" | null {
  const b = body.replace(/[eE][-+]?\d+$/, "");
  const dots = b.split(".").length - 1;
  const commas = b.split(",").length - 1;
  if (!dots && !commas) return /^\d+$/.test(b) ? "either" : null;
  if (dots && commas) {
    if (b.lastIndexOf(".") > b.lastIndexOf(",")) return /^\d{1,3}(,\d{3})+\.\d+$/.test(b) ? "dot" : null;
    return /^\d{1,3}(\.\d{3})+,\d+$/.test(b) ? "comma" : null;
  }
  const sep = dots ? "." : ",";
  const asThousands = sep === "," ? "dot" : "comma";
  const asDecimal = sep === "." ? "dot" : "comma";
  const grouped = new RegExp(`^\\d{1,3}(\\${sep}\\d{3})+$`).test(b);
  if (dots + commas > 1) return grouped ? asThousands : null;
  const [whole, frac] = b.split(sep);
  if (!/^\d*$/.test(whole) || !/^\d+$/.test(frac)) return null;
  if (grouped && whole !== "0") return "either";
  return asDecimal;
}

function toNumber(body: string, style: "dot" | "comma"): { value: number; decimals: number } | null {
  const expMatch = /[eE][-+]?\d+$/.exec(body);
  const exp = expMatch ? expMatch[0] : "";
  const mantissa = exp ? body.slice(0, -exp.length) : body;
  const attempt = (st: "dot" | "comma") => {
    const T = st === "dot" ? "," : ".";
    const D = st === "dot" ? "." : ",";
    const m = new RegExp(`^(?:\\d{1,3}(?:\\${T}\\d{3})+|\\d*)(?:\\${D}(\\d*))?$`).exec(mantissa);
    if (!m) return null;
    const value = Number(mantissa.split(T).join("").replace(D, ".") + exp);
    return Number.isFinite(value) ? { value, decimals: m[1]?.length ?? 0 } : null;
  };
  return attempt(style) ?? attempt(style === "dot" ? "comma" : "dot");
}

export interface ParsedNumber {
  value: number;
  prefix: string;
  suffix: string;
  decimals: number;
}

/** Every edit reads the whole table again, and most cells have not changed. */
function remember<T>(read: (raw: string) => T): (raw: string) => T {
  const known = new Map<string, T>();
  return (raw) => {
    if (known.has(raw)) return known.get(raw) as T;
    const result = read(raw);
    if (known.size > 60_000) known.clear();
    known.set(raw, result);
    return result;
  };
}

const numberIn = {
  dot: remember((raw) => readNumber(raw, "dot")),
  comma: remember((raw) => readNumber(raw, "comma")),
};
/** The number in a cell with its currency or percent sign, or null when it is something else. */
export const parseNumber = (raw: string, style: "dot" | "comma"): ParsedNumber | null => numberIn[style](raw);

function readNumber(raw: string, style: "dot" | "comma"): ParsedNumber | null {
  const parts = splitNumber(raw);
  if (!parts) return null;
  const n = toNumber(parts.body, style);
  if (!n) return null;
  // toPrecision drops the floating-point residue of 4.1 × 1e6 (4099999.9999999995).
  const value = Number(((parts.negative ? -n.value : n.value) * parts.multiplier).toPrecision(15));
  return { value, prefix: parts.prefix, suffix: parts.suffix, decimals: parts.multiplier === 1 ? n.decimals : 0 };
}

/** Votes across the grid: do the numbers use 1,234.5 or 1.234,5? */
export function detectNumberStyle(rows: string[][]): "dot" | "comma" {
  let dot = 0;
  let comma = 0;
  let seen = 0;
  outer: for (const row of rows) {
    for (const cell of row) {
      if (!/[.,]/.test(cell)) continue;
      const parts = splitNumber(cell);
      if (!parts) continue;
      const style = styleOf(parts.body);
      if (style === "dot") dot += 1;
      else if (style === "comma") comma += 1;
      if (++seen > 4000) break outer;
    }
  }
  return comma > dot ? "comma" : "dot";
}

/* ------------------------------------------------------------------ dates */

const MONTH_RE = /^(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sep(t(ember)?)?|oct(ober)?|nov(ember)?|dec(ember)?)$/i;
const MONTH_KEYS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

function monthOf(word: string): number {
  const w = word.replace(/\.$/, "");
  return MONTH_RE.test(w) ? MONTH_KEYS.indexOf(w.slice(0, 3).toLowerCase()) + 1 : 0;
}

const fullYear = (y: string) => (y.length === 4 ? Number(y) : Number(y) + (Number(y) < 70 ? 2000 : 1900));

function utc(y: number, m: number, d: number, hh = 0, mm = 0, ss = 0): number | null {
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1000 || y > 9999) return null;
  const t = Date.UTC(y, m - 1, d, hh, mm, ss);
  return new Date(t).getUTCDate() === d ? t : null;
}

const dateIn = {
  dmy: remember((raw) => readDate(raw, "dmy")),
  mdy: remember((raw) => readDate(raw, "mdy")),
};
/** The date in a cell as UTC milliseconds, or null. */
export const parseDate = (raw: string, order: "dmy" | "mdy"): number | null => dateIn[order](raw);

function readDate(raw: string, order: "dmy" | "mdy"): number | null {
  const s = raw.trim().replace(/\s+/g, " ");
  if (s.length < 4 || s.length > 32) return null;
  let m: RegExpExecArray | null;
  if ((m = /^(\d{4})[-/.](\d{1,2})(?:[-/.](\d{1,2}))?(?:[T ](\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)?$/.exec(s))) {
    return utc(Number(m[1]), Number(m[2]), Number(m[3] ?? 1), Number(m[4] ?? 0), Number(m[5] ?? 0), Number(m[6] ?? 0));
  }
  if ((m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(s))) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    return order === "dmy" ? utc(fullYear(m[3]), b, a) : utc(fullYear(m[3]), a, b);
  }
  if ((m = /^(\d{1,2})(?:st|nd|rd|th)?[ -]([A-Za-z]{3,9}\.?),?[ -](\d{2}|\d{4})$/.exec(s))) {
    const mo = monthOf(m[2]);
    return mo ? utc(fullYear(m[3]), mo, Number(m[1])) : null;
  }
  if ((m = /^([A-Za-z]{3,9}\.?) (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})$/.exec(s))) {
    const mo = monthOf(m[1]);
    return mo ? utc(Number(m[3]), mo, Number(m[2])) : null;
  }
  if ((m = /^([A-Za-z]{3,9}\.?)[ \-/]'?(\d{2}|\d{4})$/.exec(s))) {
    const mo = monthOf(m[1]);
    return mo ? utc(fullYear(m[2]), mo, 1) : null;
  }
  if ((m = /^(\d{4})[ -]([A-Za-z]{3,9}\.?)$/.exec(s))) {
    const mo = monthOf(m[2]);
    return mo ? utc(Number(m[1]), mo, 1) : null;
  }
  if ((m = /^Q([1-4])[ \-/]?'?(\d{2}|\d{4})$/i.exec(s))) return utc(fullYear(m[2]), (Number(m[1]) - 1) * 3 + 1, 1);
  if ((m = /^(\d{4})[ \-/]?Q([1-4])$/i.exec(s))) return utc(Number(m[1]), (Number(m[2]) - 1) * 3 + 1, 1);
  return null;
}

/** 03/04/2025 is ambiguous: look for a value above 12 in the column to settle it. */
function detectDateOrder(cells: string[]): "dmy" | "mdy" {
  let fallback: "dmy" | "mdy" = "mdy";
  for (const c of cells) {
    const m = /^(\d{1,2})([/.-])(\d{1,2})[/.-](\d{2}|\d{4})$/.exec(c.trim());
    if (!m) continue;
    if (Number(m[1]) > 12) return "dmy";
    if (Number(m[3]) > 12) return "mdy";
    if (m[2] !== "/") fallback = "dmy";
  }
  return fallback;
}

/* ------------------------------------------------------------------ grid helpers */

export function columnLetter(i: number): string {
  let s = "";
  for (let n = i; n >= 0; n = Math.floor(n / 26) - 1) s = String.fromCharCode(65 + (n % 26)) + s;
  return s;
}

/** A first row is a header when it holds labels (or years) rather than data. */
export function detectHeader(cells: string[][]): boolean {
  if (cells.length < 2) return false;
  const first = cells[0];
  const filled = first.filter((c) => c.trim() !== "");
  if (filled.length === 0) return false;
  const numeric = filled.filter((c) => parseNumber(c, "dot") !== null);
  if (numeric.length === 0) return true;
  // "Region | 2023 | 2024 | 2025": years in the header above numeric columns.
  const years = numeric.every((c) => /^(1[89]|20|21)\d{2}$/.test(c.trim()));
  if (years && numeric.length < filled.length) return true;
  // A crosstab copied with its empty corner cell: "(blank) | 2023 | 2024" above a column of labels.
  if (years && first[0].trim() === "" && cells.slice(1).some((r) => (r[0] ?? "").trim() !== "" && parseNumber(r[0], "dot") === null)) return true;
  if (years && numeric.length === filled.length && cells.length > 2) {
    const second = cells[1].filter((c) => c.trim() !== "");
    return second.some((c) => !/^(1[89]|20|21)\d{2}$/.test(c.trim()) && parseNumber(c, "dot") !== null) && numeric.length > 2;
  }
  return false;
}

/** Turns parsed rows into a fresh data state with the header and number style detected. */
export function importGrid(rows: string[][]): DataState {
  const cells = tidyGrid(rows);
  if (cells.length === 0) return { cells: [["", ""]], hasHeader: true, numberStyle: "auto", types: {}, sort: null, filters: [] };
  return { cells, hasHeader: detectHeader(cells), numberStyle: "auto", types: {}, sort: null, filters: [] };
}

export function transposeCells(cells: string[][]): string[][];
export function transposeCells(cells: boolean[][], empty: false): boolean[][];
export function transposeCells(cells: (string | boolean)[][], empty: string | boolean = ""): (string | boolean)[][] {
  let width = 0;
  for (const row of cells) width = Math.max(width, row.length);
  return Array.from({ length: width }, (_, c) => cells.map((r) => r[c] ?? empty));
}

/* ------------------------------------------------------------------ dataset */

function mostCommon(values: string[]): string {
  if (values.length === 0) return "";
  const freq = new Map<string, number>();
  for (const v of values) freq.set(v, (freq.get(v) ?? 0) + 1);
  const [top, n] = [...freq.entries()].sort((a, b) => b[1] - a[1])[0];
  return n / values.length > 0.5 ? top : "";
}

function matches(filter: RowFilter, col: Column, row: number, style: "dot" | "comma", order: "dmy" | "mdy"): boolean {
  const raw = col.raw[row] ?? "";
  const text = raw.trim().toLowerCase();
  const needle = filter.value.trim().toLowerCase();
  const want = col.type === "date" ? parseDate(filter.value, order) : (parseNumber(filter.value, style)?.value ?? null);
  const have = col.type === "date" ? col.time[row] : col.num[row];
  switch (filter.op) {
    case "empty":
      return isBlank(raw);
    case "notEmpty":
      return !isBlank(raw);
    case "contains":
      return text.includes(needle);
    case "notContains":
      return !text.includes(needle);
    case "eq":
      return want !== null && have !== null ? want === have : text === needle;
    case "neq":
      return want !== null && have !== null ? want !== have : text !== needle;
    default:
      if (want === null) return true;
      if (have === null) return false;
      if (filter.op === "gt") return have > want;
      if (filter.op === "gte") return have >= want;
      if (filter.op === "lt") return have < want;
      return have <= want;
  }
}

/** Reads the grid into typed columns, then applies the row filters and the sort. */
export function buildDataset(data: DataState, display = data.cells): Dataset {
  let width = 1;
  for (const row of data.cells) width = Math.max(width, row.length);
  const header = data.hasHeader ? (display[0] ?? []) : [];
  const start = data.hasHeader ? 1 : 0;
  const indices = data.cells.map((_, i) => i).filter((i) => i >= start && data.cells[i].some((c) => c.trim() !== ""));
  const body = indices.map((i) => data.cells[i]);
  const decimal = data.numberStyle === "auto" ? detectNumberStyle(body) : data.numberStyle;

  const columns: Column[] = [];
  const orders: ("dmy" | "mdy")[] = [];
  for (let c = 0; c < width; c++) {
    const raw = body.map((r) => (r[c] ?? "").trim());
    const filled = raw.filter((v) => !isBlank(v));
    const order = detectDateOrder(filled);
    orders.push(order);
    const parsed = raw.map((v) => (isBlank(v) ? null : parseNumber(v, decimal)));
    const time = raw.map((v) => (isBlank(v) ? null : parseDate(v, order)));
    const numCount = parsed.filter((p) => p !== null).length;
    const dateCount = time.filter((t) => t !== null).length;
    let detected: ColumnType = "text";
    if (filled.length > 0) {
      if (numCount === filled.length || (filled.length >= 12 && numCount / filled.length >= 0.92)) detected = "number";
      else if (dateCount === filled.length) detected = "date";
    }
    const good = parsed.filter((p): p is ParsedNumber => p !== null);
    columns.push({
      index: c,
      name: (header[c] ?? "").trim() || t("Column {letter}", { letter: columnLetter(c) }),
      type: data.types[c] ?? detected,
      detected,
      raw: display === data.cells ? raw : indices.map((i) => (display[i][c] ?? "").trim()),
      keys: display === data.cells ? undefined : raw,
      num: parsed.map((p) => (p ? p.value : null)),
      time,
      prefix: mostCommon(good.map((p) => p.prefix)),
      suffix: mostCommon(good.map((p) => p.suffix)),
      decimals: Math.min(4, good.reduce((most, p) => Math.max(most, p.decimals), 0)),
    });
  }

  let rows = body.map((_, i) => i);
  for (const f of data.filters) {
    const col = columns[f.col];
    if (!col) continue;
    if (f.value.trim() === "" && f.op !== "empty" && f.op !== "notEmpty") continue;
    rows = rows.filter((r) => matches(f, col, r, decimal, orders[f.col]));
  }
  if (data.sort && columns[data.sort.col]) {
    const col = columns[data.sort.col];
    const dir = data.sort.dir === "asc" ? 1 : -1;
    const key = col.type === "number" ? col.num : col.type === "date" ? col.time : null;
    rows = [...rows].sort((a, b) => {
      if (key) {
        const va = key[a];
        const vb = key[b];
        if (va === null && vb === null) return a - b;
        if (va === null) return 1;
        if (vb === null) return -1;
        return (va - vb) * dir || a - b;
      }
      return col.raw[a].localeCompare(col.raw[b], undefined, { numeric: true, sensitivity: "base" }) * dir || a - b;
    });
  }
  const pick = <T,>(arr: T[]) => rows.map((r) => arr[r]);
  return {
    columns: columns.map((col) => ({ ...col, raw: pick(col.raw), keys: col.keys && pick(col.keys), num: pick(col.num), time: pick(col.time) })),
    rowCount: rows.length,
    totalRows: body.length,
    at: pick(indices),
    decimal,
    dateOrder: orders,
  };
}

/* ------------------------------------------------------------------ defaults */

/** Picks a category column, value columns and a chart type that suit freshly loaded data. */
export function suggestMapping(ds: Dataset): Pick<ChartSpec, "type" | "x" | "series" | "lineSeries" | "size" | "label"> {
  const cols = ds.columns;
  const numeric = cols.filter((c) => c.type === "number");
  const firstLabel = cols.find((c) => c.type !== "number");
  let type: ChartType = "column";
  let x: number | null = firstLabel ? firstLabel.index : null;
  let series = numeric.map((c) => c.index);
  if (!firstLabel && numeric.length >= 2) {
    // No labels at all: years and even steps still make an x axis, otherwise it is a scatter.
    const first = numeric[0];
    x = first.index;
    series = numeric.slice(1).map((c) => c.index);
    type = isScale(first.num) ? "line" : "scatter";
  } else if (firstLabel?.type === "date") type = "line";
  else if (ds.rowCount > 24 && firstLabel) type = "line";
  // Percentages next to plain amounts would hug the baseline on a shared axis, so they start unticked.
  const percent = series.filter((i) => cols[i].suffix === "%");
  if (type !== "scatter" && percent.length > 0 && percent.length < series.length) series = series.filter((i) => !percent.includes(i));
  series = series.slice(0, 8);
  return { type, x, series, lineSeries: [], size: null, label: null };
}

/** The cleaned table as CSV: plain numbers, ISO dates, quoted text where needed. */
export function datasetToCsv(ds: Dataset): string {
  const quote = (v: string) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const lines = [ds.columns.map((c) => quote(c.name)).join(",")];
  for (let r = 0; r < ds.rowCount; r++) {
    lines.push(
      ds.columns
        .map((c) => {
          if (c.type === "number") return c.num[r] === null ? "" : String(c.num[r]);
          if (c.type === "date" && c.time[r] !== null) {
            const iso = new Date(c.time[r] as number).toISOString();
            return iso.endsWith("T00:00:00.000Z") ? iso.slice(0, 10) : iso.slice(0, 19).replace("T", " ");
          }
          return quote(c.raw[r]);
        })
        .join(","),
    );
  }
  return lines.join("\r\n") + "\r\n";
}
