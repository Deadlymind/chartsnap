import { t } from "@/i18n";
import { homeOf } from "../home";
import { labelsInOrder } from "./calendar";
import { isBlank, parseNumber, readNotation, type ParsedNumber } from "./numbers";
import { isYear, tellApart } from "./rows";
import { isScale, sum } from "./stats";
import { addsUp, isTotal } from "./totals";
import type { ChartSpec, ChartType, Column, ColumnType, DataState, Dataset, DateOrder, Home, NumberStyle, RowFilter, Unread } from "./types";
import { areDatesInFigures, areNoDates, parseDate, readDateOrder } from "./when";

export { isBlank, parseNumber } from "./numbers";
export { parseDate } from "./when";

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

/** Picks tab, semicolon, comma or pipe by looking at how evenly each splits the first lines. `comma` says that numbers are written as 1,5 here. */
export function detectDelimiter(text: string, comma = false): string {
  const lines = text
    .split(/\r\n|\n|\r/)
    .filter((l) => l.trim() !== "")
    .slice(0, 40);
  if (lines.length === 0) return ",";
  if (lines.length > 1 && lines.every((l) => /^\s*\|.*\|\s*$/.test(l))) return "|";
  // One column of numbers such as 1,200: the commas are thousands separators, not delimiters.
  // 1,5 is one number as well when a line without a comma, such as the header, shows that there is one column.
  if (!/[\t;|]/.test(text) && lines.some((l) => l.includes(","))) {
    const whole = (l: string) => /^[^,]*\d(?:,\d{3})+(?:\.\d+)?[^,\d]*$/.test(l) && parseNumber(l, "dot") !== null;
    const decimal = (l: string) => /^[^,]*\d,\d+[^,\d]*$/.test(l) && parseNumber(l, "comma") !== null;
    if (lines.every((l) => !l.includes(",") || whole(l))) return "\t";
    if ((comma || lines.some((l) => !l.includes(","))) && lines.every((l) => !l.includes(",") || decimal(l))) return "\t";
  }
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
  /** The cells were divided by semicolons, because the comma is the decimal mark where the table came from. */
  semicolons?: boolean;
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

const tidyGrid = (rows: string[][]): string[][] => trimGrid(rows).rows;

/** Copied cells or typed text as a table. */
export function tableOf(text: string): Trimmed {
  const delimiter = detectDelimiter(text, homeOf()?.style === "comma");
  let rows = parseDelimited(text, delimiter, false);
  // A table in Markdown has a frame of its own, and a line of dashes under the header.
  if (delimiter === "|") rows = rows.filter((row) => !row.every((cell) => /^(?::?-+:?)?$/.test(cell.trim())));
  return { ...trimGrid(rows), semicolons: delimiter === ";" || undefined };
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
  // "5 km" above plain numbers is the name of a column.
  const isName = (c: number) => {
    const number = parseNumber(first[c], "dot");
    if (!number) return true;
    if (!number.suffix) return false;
    const below = cells.slice(1, 40).map((row) => parseNumber(row[c] ?? "", "dot")).filter((one) => one !== null);
    return below.length > 0 && below.every((one) => one.suffix !== number.suffix);
  };
  const numeric = first.filter((c, i) => c.trim() !== "" && !isName(i));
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

/** Turns parsed rows into a fresh data state with the header detected. `home` tells how the place writes that they come from. */
export function importGrid(rows: string[][], home?: Home): DataState {
  const cells = tidyGrid(rows);
  const settings = { numberStyle: "auto", dateOrder: "auto", home, types: {}, sort: null, filters: [] } as const;
  if (cells.length === 0) return { ...settings, filters: [], cells: [["", ""]], hasHeader: true };
  return { ...settings, filters: [], cells, hasHeader: detectHeader(cells) };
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

function matches(filter: RowFilter, col: Column, row: number, style: NumberStyle, order: DateOrder): boolean {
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

/** How many decimals a number needs so that the largest of its column keeps this many digits. */
const fineness = (values: (number | null)[], digits: number) => {
  let most = 0;
  for (const v of values) if (v !== null) most = Math.max(most, Math.abs(v));
  return most > 0 ? digits - 1 - Math.floor(Math.log10(most)) : 0;
};

/** The numbers of one column. "4.1m" are millions beside "850k" and metres beside "3.9m". Different units cannot share a chart. */
function readNumbers(raw: string[], style: NumberStyle): (ParsedNumber | null)[] {
  const parsed = raw.map((v) => (isBlank(v) ? null : parseNumber(v, style)));
  const units = new Set(parsed.flatMap((p) => (p?.unit ? [p.suffix.trim()] : [])));
  if (units.size === 0) return parsed;
  const millions = units.has("m") && parsed.some((p) => p?.sized);
  if (!millions && units.size === 1) return parsed;
  return parsed.map((p) => (!p?.unit ? p : millions && p.suffix.trim() === "m" ? { ...p, value: Number((p.value * 1e6).toPrecision(15)), decimals: 0, suffix: "", sized: true, unit: false } : null));
}

/** What a column holds. A few words among its numbers do not make it a column of words. */
function typeOf(filled: string[], numbers: (ParsedNumber | null)[], dates: number, lead: boolean): ColumnType {
  const count = numbers.filter((p) => p !== null).length;
  const all = filled.length;
  if (all === 0) return "text";
  if (areDatesInFigures(filled)) return "date";
  if (count === all || (all >= 12 && count / all >= 0.92)) return "number";
  if (dates === all ? !areNoDates(filled) : dates >= 4 && dates / all >= 0.8) return "date";
  // Behind the first column, which may hold house numbers such as 12, 14 and 16b.
  const bare = numbers.filter((p) => p && !p.sized && !p.unit).length;
  return !lead && bare >= 2 && bare / all >= 0.6 ? "number" : "text";
}

/** Reads the grid into typed columns, then applies the row filters and the sort. */
export function buildDataset(data: DataState, display = data.cells): Dataset {
  let width = 1;
  for (const row of data.cells) width = Math.max(width, row.length);
  const header = data.hasHeader ? (display[0] ?? []) : [];
  const start = data.hasHeader ? 1 : 0;
  const indices = data.cells.map((_, i) => i).filter((i) => i >= start && data.cells[i].some((c) => c.trim() !== ""));
  const body = indices.map((i) => data.cells[i]);
  const notation = data.numberStyle === "auto" ? readNotation(body, data.home?.style) : { style: data.numberStyle, open: null };
  const decimal = notation.style;
  // "Total" at the end of a column of months does not make them words.
  const totals = new Set(body.flatMap((row, r) => (isTotal(row.find((c) => c.trim() !== "") ?? "") ? [r] : [])));

  const columns: Column[] = [];
  const orders: DateOrder[] = [];
  let openDate: Dataset["open"]["date"] = null;
  for (let c = 0; c < width; c++) {
    const raw = body.map((r) => (r[c] ?? "").trim());
    const lead = columns.every((col) => col.raw.every(isBlank));
    const known = raw.map((v, r) => !isBlank(v) && !(totals.has(r) && isTotal(v)));
    const filled = raw.filter((_, r) => known[r]);
    const fixed = data.dateOrder && data.dateOrder !== "auto" ? data.dateOrder : null;
    const reading = readDateOrder(filled, data.home?.order);
    const order = fixed ?? reading.order;
    orders.push(order);
    const parsed = readNumbers(raw, decimal);
    const time = raw.map((v) => (isBlank(v) ? null : parseDate(v, order)));
    const detected = typeOf(filled, parsed.filter((_, r) => known[r]), time.filter((v) => v !== null).length, lead);
    const type = data.types[c] ?? detected;
    if (type === "date" && !fixed && reading.open) openDate ??= { text: reading.open, col: c };
    const good = parsed.filter((p): p is ParsedNumber => p !== null);
    const decimals = good.reduce((most, p) => Math.max(most, p.decimals), 0);
    const num = parsed.map((p) => (p ? p.value : null));
    columns.push({
      index: c,
      name: (header[c] ?? "").trim() || t("Column {letter}", { letter: columnLetter(c) }),
      type,
      detected,
      raw: display === data.cells ? raw : indices.map((i) => (display[i][c] ?? "").trim()),
      keys: display === data.cells ? undefined : raw,
      ids: raw,
      num,
      time,
      prefix: mostCommon(good.map((p) => p.prefix)),
      suffix: mostCommon(good.map((p) => p.suffix)),
      decimals: Math.min(decimals, Math.max(4, Math.min(8, fineness(num, 3)))),
      shown: Math.min(decimals, Math.max(2, Math.min(8, fineness(num, 2)))),
    });
  }
  // "5 km | 25 min": with nothing else to name the rows, the first column does it.
  const lead = columns.find((col) => col.raw.some((v) => !isBlank(v)));
  if (lead?.type === "number" && !(lead.index in data.types) && lead.raw.every((v) => isBlank(v) || parseNumber(v, decimal)?.unit) && columns.every((col) => col === lead || col.type === "number" || col.raw.every(isBlank)) && columns.some((col) => col !== lead && col.type === "number")) {
    lead.type = lead.detected = "text";
  }
  tellApart(columns);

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
  const unread: Unread[] = [];
  for (const col of columns) {
    if (col.type === "text") continue;
    const values = col.type === "number" ? col.num : col.time;
    const texts = col.keys ?? col.raw;
    rows.forEach((r, row) => {
      if (values[r] === null && !isBlank(texts[r])) unread.push({ col: col.index, row, text: texts[r] });
    });
  }
  const openNumber = notation.open?.trim();
  return {
    columns: columns.map((col) => ({ ...col, raw: pick(col.raw), keys: col.keys && pick(col.keys), ids: pick(col.ids), num: pick(col.num), time: pick(col.time) })),
    rowCount: rows.length,
    totalRows: body.length,
    at: pick(indices),
    decimal,
    dateOrder: orders,
    open: { number: openNumber && columns.some((col) => col.type === "number" && (col.keys ?? col.raw).includes(openNumber)) ? openNumber : null, date: openDate },
    unread,
  };
}

/* ------------------------------------------------------------------ defaults */

const YEARS = /year|jahr|ann[ée]e|jaar|tahun|founded|built|born|since|^(?:an|a[ñn]o|anno|rok|год|рік|y[ıi]l|år|năm|年|年份|년|연도|साल|वर्ष|سنة|السنة|سال|বছর)$/iu;
/** "No" without a full stop is an answer, as in Yes and No. */
const CODES = /^(?:#|id|nr\.?|no\.|code|zip(?: code)?|plz|postcode|phone|lat(?:itude)?|lon(?:gitude)?|lng)$|[\s_-](?:id|code)$/i;
/** These count the rows, or measure something: a price index does. */
const PLACES = /^(?:index|rank|rang|pos\.?)$/i;

const filledIn = (col: Column) => (col.keys ?? col.raw).filter((v) => !isBlank(v));
/** Every row has a name of its own. */
const isUnique = (col: Column) => {
  const names = filledIn(col);
  return names.length > 0 && new Set(names).size === names.length;
};
/** 1, 2, 3 in any order. */
const inARow = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length > 1 && sorted.every((v, i) => Number.isInteger(v) && v === sorted[0] + i);
};
const isYears = (col: Column) => {
  const cells = filledIn(col);
  return cells.length > 1 && cells.every(isYear);
};

/** Number columns that measure nothing beside the others: years, running numbers and codes, and sums of the rest. */
export function besideThePoint(ds: Dataset): Column[] {
  const numeric = ds.columns.filter((c) => c.type === "number");
  const label = ds.columns.find((c) => c.type !== "number" && filledIn(c).length > 0);
  const names = numeric.filter((col) => {
    if (CODES.test(col.name)) return true;
    const values = col.num.filter((v): v is number => v !== null);
    if (PLACES.test(col.name)) return inARow(values);
    if (!label) return false;
    const before = col.index < label.index;
    if (isYears(col)) return YEARS.test(col.name) || (before && values.every((v, i) => i === 0 || v >= values[i - 1]));
    return before && values.length > 1 && values[0] <= 1 && values.every((v, i) => v === values[0] + i);
  });
  const rest = numeric.filter((col) => !names.includes(col));
  const sums = rest.filter((col, i) => {
    const named = isTotal(col.name);
    if (!named && i < rest.length - 1) return false;
    const parts = rest.filter((one) => one !== col && !isTotal(one.name) && one.prefix === col.prefix && one.suffix === col.suffix);
    if (parts.length < 2) return false;
    let [rows, right] = [0, 0];
    col.num.forEach((total, r) => {
      const values = parts.map((part) => part.num[r]).filter((v) => v !== null);
      if (total === null || values.length === 0) return;
      rows++;
      if (addsUp(total, values.length, sum(values), Math.min(col.decimals, ...parts.map((part) => part.decimals)))) right++;
    });
    return named ? rows > 0 && right / rows >= 0.9 : rows >= 3 && right === rows;
  });
  return names.length + sums.length < numeric.length ? [...names, ...sums] : [];
}

/** Picks a category column, value columns and a chart type that suit freshly loaded data. */
export function suggestMapping(ds: Dataset): Pick<ChartSpec, "type" | "x" | "series" | "lineSeries" | "size" | "label"> {
  const cols = ds.columns;
  const beside = besideThePoint(ds);
  const all = cols.filter((c) => c.type === "number");
  let numeric = all.filter((c) => !beside.includes(c));
  const labels = cols.filter((c) => c.type !== "number" && (all.length === 0 || filledIn(c).length > 0));
  // A column where every row has its own name says more than one that repeats itself.
  let label: Column | undefined = labels[0] && !isUnique(labels[0]) ? (labels.find(isUnique) ?? labels[0]) : labels[0];
  // One country, year by year: the years are the names.
  const years = all.find((c) => isYears(c) && isUnique(c));
  if (label && years && numeric.some((c) => c !== years) && !isUnique(label)) {
    label = undefined;
    numeric = [years, ...numeric.filter((c) => c !== years)];
  }
  let type: ChartType = "column";
  let x: number | null = label ? label.index : null;
  let measures = numeric;
  if (!label && numeric.length >= 2) {
    // No labels at all: years and even steps still make an x axis, otherwise it is a scatter.
    const first = numeric[0];
    x = first.index;
    measures = numeric.slice(1);
    type = isScale(first.num) ? "line" : "scatter";
  } else if (label?.type === "date") type = "line";
  else if (ds.rowCount > 24 && label) type = labelsInOrder(label.keys ?? label.raw) ? "line" : "bar";
  // Percentages next to plain amounts would hug the baseline on a shared axis, so they start unticked, and so does any
  // other unit that is far from the first one.
  if (type !== "scatter") {
    const amounts = measures.filter((c) => c.suffix !== "%");
    if (amounts.length > 0) measures = amounts.filter((c) => (c.prefix === amounts[0].prefix && c.suffix === amounts[0].suffix) || !farApart(c, amounts[0]));
  }
  return { type, x, series: measures.slice(0, 8).map((c) => c.index), lineSeries: [], size: null, label: null };
}

/** One is more than eight times as high as the other. */
function farApart(a: Column, b: Column): boolean {
  const high = (col: Column) => col.num.reduce<number>((most, v) => Math.max(most, Math.abs(v ?? 0)), 0);
  const [one, two] = [high(a), high(b)];
  return Math.max(one, two) > Math.min(one, two) * 8;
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
