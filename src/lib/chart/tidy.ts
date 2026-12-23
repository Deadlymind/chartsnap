/**
 * Tables from offices arrive with a title on top, two rows of headers, a total at the end and a source below.
 * This takes them apart, and says what it did.
 */
import { plural, t } from "@/i18n";
import { besideThePoint, buildDataset, detectHeader, importGrid, isBlank, parseNumber, suggestMapping, type Trimmed } from "./parse";
import { formatList } from "./presentation";
import { sum } from "./stats";
import { addsUp, isTotal } from "./totals";
import { uid, type DataState, type Dataset, type Home } from "./types";

export interface Arrival {
  data: DataState;
  ds: Dataset;
  mapping: ReturnType<typeof suggestMapping>;
  /** Words from above and below the table. */
  title: string;
  source: string;
  /** What else was left out or put in order, in whole sentences. */
  said: string[];
}

const filled = (row: string[]) => row.filter((cell) => cell.trim() !== "").length;
const inOne = (row: string[]) => row.map((cell) => cell.trim()).filter((cell) => cell !== "").join(", ");

const SOURCE = "sources?|quellen?|notes?|hinweis(?:e)?|anmerkung(?:en)?|fuentes?|notas?|fontes?|font[ei]|remarques?|bron(?:nen)?|źródło|uwaga|источник|примечание|джерело|примітка|kaynak|sumber|nguồn|المصدر|स्रोत|সূত্র|ماخذ|来源|來源|資料|出典|출처";
const NAMED = new RegExp(`^(?:${SOURCE})\\s*[:：]`, "iu");
/** "Source: the office", "* estimated", or a sentence. A name without a number is still a row. */
const isNote = (text: string) => NAMED.test(text) || new RegExp(`^(?:${SOURCE})(?=\\s)`, "iu").test(text) || /^[*†‡¹²³©]/.test(text) || /^\S+(?: \S+)?: ./.test(text) || text.split(/\s+/).length > 6;

/** Titles on top and notes below fill one cell of their row, and the table more. A comma in them makes two cells of one line. */
function takeEdges(rows: string[][]): { rows: string[][]; title: string[]; notes: string[] } {
  const plain = { rows, title: [], notes: [] };
  let first = rows.findIndex((row) => filled(row) >= 2);
  if (first < 0 || rows.filter((row) => filled(row) >= 2).length < 2) return plain;
  const [line, below] = [rows[first], rows[first + 1]];
  if (first + 2 < rows.length && filled(line) < filled(below) && line.slice(0, filled(line)).every((cell) => cell.trim() !== "") && detectHeader(rows.slice(first + 1))) first++;
  let [from, to] = [0, rows.length];
  // Without a header under it, a line on top may be the name of the first column.
  if (first > 0 && first <= 8 && detectHeader(rows.slice(first))) from = first;
  const named = rows.filter((row) => NAMED.test(inOne(row))).length;
  while (to - from > 3 && (filled(rows[to - 1]) === 1 ? isNote(inOne(rows[to - 1])) : named <= 2 && NAMED.test(inOne(rows[to - 1])))) to--;
  if (from === 0 && to === rows.length) return plain;
  return { rows: rows.slice(from, to), title: rows.slice(0, from).map(inOne), notes: rows.slice(to).map(inOne) };
}

/** A table may start in the second column of a sheet. */
function dropEmptyStart(rows: string[][]): string[][] {
  const start = Math.min(...rows.map((row) => row.findIndex((cell) => cell.trim() !== "")).map((at) => (at < 0 ? Infinity : at)));
  return start > 0 && Number.isFinite(start) ? rows.map((row) => row.slice(start)) : rows;
}

/** "2024 | | 2025 |" above "Q1 | Q2 | Q1 | Q2" makes "2024 Q1", "2024 Q2" and so on. */
function joinHeaders(rows: string[][]): string[][] {
  if (rows.length < 4 || !detectHeader(rows)) return rows;
  const [top, second, ...body] = rows;
  const isNumber = (cell: string | undefined) => !!cell && !isBlank(cell) && parseNumber(cell, "dot") !== null;
  const measured = second.map((_, c) => {
    const cells = body.map((row) => row[c] ?? "").filter((cell) => !isBlank(cell));
    return cells.length > 0 && cells.filter(isNumber).length / cells.length >= 0.6;
  });
  const numbers = measured.flatMap((yes, c) => (yes ? [c] : []));
  if (numbers.length === 0 || !numbers.every((c) => !isBlank(second[c]) && !isNumber(second[c]))) return rows;
  let above = "";
  const joined = second.map((name, c) => {
    if (top[c]?.trim()) above = top[c].trim();
    if (!measured[c]) return top[c]?.trim() || name;
    return above && above !== name ? `${above} ${name}` : name;
  });
  return [joined, ...body];
}

/** The rows that add up others, if the numbers prove it. */
function totalRows(ds: Dataset, x: number, series: number[]): number[] {
  const label = ds.columns[x];
  const suspects = ds.at.map((_, r) => r).filter((r) => isTotal(label.raw[r]));
  if (suspects.length === 0 || ds.rowCount - suspects.length < 2) return [];
  const proven = (row: number, parts: number[]) =>
    series.some((c) => {
      const col = ds.columns[c];
      const total = col.num[row];
      const values = parts.map((r) => col.num[r]).filter((v) => v !== null);
      return total !== null && values.length >= 2 && addsUp(total, values.length, sum(values), col.decimals);
    });
  return suspects.filter((row, k) => {
    const others = ds.at.map((_, r) => r).filter((r) => !suspects.includes(r));
    const since = k > 0 ? suspects[k - 1] : -1;
    return proven(row, others) || proven(row, others.filter((r) => r > since && r < row)) || proven(row, others.filter((r) => r > row && r < (suspects[k + 1] ?? Infinity)));
  });
}

/** Turns loose rows into a table, a chart that suits it, and the words that stood around it. */
export function arrive(table: Pick<Trimmed, "rows" | "semicolons">, here?: Home): Arrival {
  const edges = takeEdges(table.rows);
  const rows = joinHeaders(dropEmptyStart(edges.rows));
  // A file with semicolons comes from a place where the comma divides whole numbers from their parts.
  const home: Home | undefined = table.semicolons ? { ...here, style: "comma", order: "dmy" } : here;
  let data = importGrid(rows, home);
  let ds = buildDataset(data);
  let mapping = suggestMapping(ds);
  const said: string[] = [];
  const quote = (text: string) => t("“{text}”", { text: text.length > 60 ? `${text.slice(0, 58).trim()}…` : text });

  const { x } = mapping;
  if (x !== null && ds.columns[x].type !== "number") {
    const totals = totalRows(ds, x, mapping.series);
    if (totals.length > 0) {
      const names = [...new Set(totals.map((r) => ds.columns[x].raw[r]))];
      data = { ...data, filters: names.map((value) => ({ id: uid(), col: x, op: "neq", value })) };
      said.push(plural(names.length, "The row {names} adds up the others, so a filter leaves it out.", "The rows {names} add up others, so filters leave them out.", { names: formatList(names.map(quote)) }));
    }
    const time = ds.columns[x].type === "date" ? ds.columns[x].time.filter((v) => v !== null) : [];
    if (time.length > 2 && time.every((v, i) => i === 0 || v < time[i - 1])) {
      data = { ...data, sort: { col: x, dir: "asc" } };
      said.push(t("The latest date came first, so the rows are sorted by date."));
    }
    if (data.filters.length > 0 || data.sort) {
      ds = buildDataset(data);
      mapping = suggestMapping(ds);
    }
  }
  const beside = new Set(besideThePoint(ds).map((col) => col.index));
  const rest = ds.columns.filter((col) => col.type === "number" && col.index !== mapping.x && !mapping.series.includes(col.index));
  const many = rest.filter((col) => !beside.has(col.index));
  if (mapping.series.length === 8 && many.length > 0) said.push(t("The first {count} of {total} number columns are plotted. Tick others under Chart.", { count: 8, total: 8 + many.length }));
  else if (rest.length > 0) said.push(plural(rest.length, "The column {names} is not plotted. Tick it under Chart if you need it.", "The columns {names} are not plotted. Tick them under Chart if you need them.", { names: formatList(rest.slice(0, 4).map((col) => quote(col.name))) }));
  return { data, ds, mapping, title: edges.title.join(". "), source: edges.notes.join(" "), said };
}

