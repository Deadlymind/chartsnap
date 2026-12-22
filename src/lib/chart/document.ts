/** Every change that touches a chart and its table together, as plain functions from one document to the next. */
import { NO_FACTS, moveFacts } from "./findings/check";
import { buildDataset, detectHeader, importGrid, suggestMapping, transposeCells } from "./parse";
import { defaultSpec, uid, type Annotation, type ChartDoc, type ChartSpec, type DataState, type Dataset, type Story } from "./types";

/** The chart writes its own headline, colours it and draws the evidence. */
export const AUTO_STORY: Story = { id: "auto", title: true, color: true, mark: true };

export function blankDoc(): ChartDoc {
  return {
    id: uid(),
    name: "Untitled chart",
    seededName: true,
    updatedAt: Date.now(),
    data: { seeded: [[true, true]], cells: [["Category", "Value"], ["", ""], ["", ""], ["", ""], ["", ""]], hasHeader: true, numberStyle: "auto", types: {}, sort: null, filters: [] },
    spec: { ...defaultSpec(), x: 0, series: [1], story: AUTO_STORY },
  };
}

const readings: { data: DataState; ds: Dataset }[] = [];

/** The table as columns. The last two readings are kept, because dragging a slider asks for the same one every time. */
export function datasetOf(data: DataState): Dataset {
  const known = readings.find((reading) => reading.data === data);
  if (known) return known.ds;
  const ds = buildDataset(data);
  readings.unshift({ data, ds });
  readings.length = Math.min(readings.length, 2);
  return ds;
}

/** If none of the chosen series is a number column any more, fall back to a sensible pick. */
export function healSpec(spec: ChartSpec, ds: Dataset): ChartSpec {
  const numeric = ds.columns.filter((c) => c.type === "number");
  const xOk = spec.x === null || !!ds.columns[spec.x];
  const valid = spec.series.filter((i) => ds.columns[i]?.type === "number" && i !== spec.x);
  if (xOk && (valid.length > 0 || numeric.length === 0)) return valid.length === spec.series.length ? spec : { ...spec, series: valid };
  const guess = suggestMapping(ds);
  const x = xOk ? spec.x : guess.x;
  const series = valid.length > 0 ? valid : numeric.map((c) => c.index).filter((i) => i !== x).slice(0, 8);
  return { ...spec, x, series };
}

const pointsAt = (a: Annotation, col: number) => (a.kind === "point" || a.kind === "mean") && a.series === col;

/** Renumbers every column a chart points at. `to` gives the new place, or null when the column is gone. */
function remapColumns(doc: ChartDoc, to: (col: number) => number | null, cells: (row: string[]) => string[], marks: (row: boolean[]) => boolean[]): ChartDoc {
  const { data, spec } = doc;
  const record = <T,>(from: Record<number, T>) => {
    const out: Record<number, T> = {};
    for (const [key, value] of Object.entries(from)) {
      const next = to(Number(key));
      if (next !== null) out[next] = value;
    }
    return out;
  };
  const list = (cols: number[]) => cols.map(to).filter((i): i is number => i !== null);
  const one = (col: number | null) => (col === null ? null : to(col));
  const sortCol = data.sort ? to(data.sort.col) : null;
  return {
    ...doc,
    data: {
      ...data,
      cells: data.cells.map(cells),
      seeded: data.seeded?.map(marks),
      types: record(data.types),
      sort: data.sort && sortCol !== null ? { ...data.sort, col: sortCol } : null,
      filters: data.filters.flatMap((f) => {
        const col = to(f.col);
        return col === null ? [] : [{ ...f, col }];
      }),
    },
    spec: {
      ...spec,
      x: one(spec.x),
      series: list(spec.series),
      lineSeries: list(spec.lineSeries),
      size: one(spec.size),
      label: one(spec.label),
      colors: record(spec.colors),
      focus: spec.focus && { ...spec.focus, series: list(spec.focus.series) },
      checked: spec.checked && moveFacts(spec.checked, to),
      annotations: spec.annotations
        .filter((a) => !((a.kind === "point" || a.kind === "mean") && to(a.series) === null))
        .map((a) => (a.kind === "point" || a.kind === "mean" ? { ...a, series: to(a.series) as number } : a)),
    },
  };
}

/** Removes a column and renumbers everything that pointed at a later one. */
export const dropColumn = (doc: ChartDoc, col: number): ChartDoc =>
  remapColumns(doc, (i) => (i === col ? null : i > col ? i - 1 : i), (row) => row.filter((_, i) => i !== col), (row) => row.filter((_, i) => i !== col));

/** Puts an empty column in front of `at`. */
export function insertColumn(doc: ChartDoc, at: number): ChartDoc {
  const put = <T,>(row: T[], empty: T, width: number) => {
    const full = [...row, ...Array.from({ length: Math.max(0, width - row.length) }, () => empty)];
    return [...full.slice(0, at), empty, ...full.slice(at)];
  };
  const width = widthOf(doc.data);
  return remapColumns(doc, (i) => (i >= at ? i + 1 : i), (row) => put(row, "", width), (row) => put(row, false, width));
}

export function widthOf(data: DataState): number {
  let width = 1;
  for (const row of data.cells) width = Math.max(width, row.length);
  return width;
}

export function dropRow(data: DataState, row: number): DataState {
  return { ...data, cells: data.cells.filter((_, i) => i !== row), seeded: data.seeded?.filter((_, i) => i !== row) };
}

export function insertRow(data: DataState, at: number): DataState {
  const empty = Array.from({ length: widthOf(data) }, () => "");
  const seeded = data.seeded && [...Array.from({ length: at }, (_, i) => data.seeded?.[i] ?? []), [], ...data.seeded.slice(at)];
  return { ...data, cells: [...data.cells.slice(0, at), empty, ...data.cells.slice(at)], seeded };
}

/** Writes a block of cells, such as a paste, and grows the table when it reaches over the edge. */
export function writeCells(data: DataState, row: number, col: number, block: string[][]): DataState {
  const cells = data.cells.slice();
  const seeded = data.seeded?.slice();
  const wide = widthOf(data);
  block.forEach((line, r) => {
    const at = row + r;
    while (cells.length <= at) cells.push(Array.from({ length: wide }, () => ""));
    const next = cells[at].slice();
    const marks = seeded?.[at]?.slice();
    line.forEach((value, c) => {
      while (next.length <= col + c) next.push("");
      next[col + c] = value;
      if (marks) marks[col + c] = false;
    });
    cells[at] = next;
    if (seeded && marks) seeded[at] = marks;
  });
  return { ...data, cells, seeded };
}

/**
 * Starts over with another table. The look of the chart stays, and so do words that somebody wrote.
 * Everything that belonged to the old numbers goes, and everything that came with a sample.
 */
export function replaceData(doc: ChartDoc, rows: string[][], name?: string): ChartDoc {
  const data = importGrid(rows);
  const parsed = buildDataset(data);
  const mapping = suggestMapping(parsed);
  const { spec } = doc;
  // Charts made from 1.234,5 data print their numbers the same way.
  const separators = parsed.decimal === "comma" ? "1.234,5" : spec.number.separators === "1.234,5" ? "1,234.5" : spec.number.separators;
  const base = defaultSpec();
  const lent = spec.seeded ?? {};
  const fresh = lent.title || !!spec.story || !spec.title.trim();
  return {
    ...doc,
    name: name ?? (doc.seededName ? "Untitled chart" : doc.name),
    seededName: name === undefined && doc.seededName,
    copies: name === undefined && !doc.seededName ? doc.copies : undefined,
    data,
    spec: {
      ...spec,
      ...mapping,
      ...(fresh ? { story: AUTO_STORY, title: "", checked: undefined } : { checked: NO_FACTS }),
      subtitle: lent.subtitle ? "" : spec.subtitle,
      source: lent.source ? "" : spec.source,
      palette: lent.palette ? base.palette : spec.palette,
      seeded: undefined,
      alt: "",
      number: { ...(lent.number ? base.number : spec.number), separators },
      colors: {},
      focus: null,
      annotations: [],
      sort: "none",
      stack: "none",
      trend: "none",
      axisMin: null,
      axisMax: null,
      xTitle: "",
      yTitle: "",
      y2Title: "",
    },
  };
}

/** Swaps rows and columns. */
export function transposeDoc(doc: ChartDoc): ChartDoc {
  const cells = transposeCells(doc.data.cells);
  const data: DataState = { cells, seeded: doc.data.seeded && transposeCells(doc.data.seeded, false), hasHeader: detectHeader(cells) || doc.data.hasHeader, numberStyle: doc.data.numberStyle, types: {}, sort: null, filters: [] };
  const mapping = suggestMapping(buildDataset(data));
  return { ...doc, data, spec: { ...doc.spec, ...mapping, type: doc.spec.type, colors: {}, focus: null, annotations: [] } };
}

/** Leaves out a series together with the notes that point at it. */
export const withoutNotesOn = (spec: ChartSpec, col: number): Annotation[] => spec.annotations.filter((a) => !pointsAt(a, col));
