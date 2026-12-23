"use client";
import { ChevronDown, Plus } from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ClipboardEvent, type KeyboardEvent, type ReactNode } from "react";
import { t } from "@/i18n";
import { toast } from "@/kit";
import { dropRow, insertColumn, insertRow, takeTable, widthOf, writeCells } from "@/lib/chart/document";
import { MAX_COLS, MAX_ROWS, columnLetter, detectDelimiter, isBlank, parseDate, parseDelimited, parseNumber, tableOf } from "@/lib/chart/parse";
import { dataRows, rowCount } from "@/lib/chart/presentation";
import { estimateWidth } from "@/lib/chart/svg";
import type { Scene } from "@/lib/chart/render";
import type { DataState, Dataset } from "@/lib/chart/types";
import { Menu } from "../ui/Menu";
import { arrived } from "../arrived";
import { ColumnMenu } from "./ColumnMenu";
import { useWork } from "./work";

/** Rows drawn above and below the ones in view. */
const SPARE = 8;
const coarse = "(pointer: coarse)";
const followPointer = (listener: () => void) => {
  const query = window.matchMedia(coarse);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
};
/** The height of a row, which has to be known before the row is drawn. */
const useRowHeight = () =>
  useSyncExternalStore(
    followPointer,
    () => (window.matchMedia(coarse).matches ? 44 : 31),
    () => 31,
  );

/** The width of a column that shows its name and its first cells in full, within reason. `tools` is the room its buttons take. */
function roomFor(name: string, cells: string[][], col: number, tools: number): number {
  const widest = cells.slice(0, 80).reduce((most, line) => Math.max(most, estimateWidth(line[col] ?? "", 15)), 0);
  return Math.round(Math.min(260, Math.max(104, estimateWidth(name, 15, 700) + 24 + tools, widest + 38)));
}

/** What each column is drawn in: its colour, or the accent beside the quiet tone when only some of its rows are in focus. */
function swatches(scene: Scene, focused: boolean): Map<number, string> {
  const out = new Map(scene.series.map((series) => [series.col, series.color]));
  if (!focused) return out;
  const seen = new Map<number, string[]>();
  for (const { col, fill } of scene.marks) {
    const fills = seen.get(col) ?? [];
    if (fills.length < 2 && !fills.includes(fill)) seen.set(col, [...fills, fill]);
  }
  for (const [col, [first, second]] of seen) if (out.has(col)) out.set(col, second ? `linear-gradient(90deg, ${first} 50%, ${second} 0)` : first);
  return out;
}

type Write = (row: number, col: number, value: string) => void;
type Keys = (event: KeyboardEvent<HTMLInputElement>, row: number, col: number) => void;
type Paste = (event: ClipboardEvent<HTMLInputElement>, row: number, col: number) => void;

interface CellsProps {
  row: number;
  /** The number at the start of the row. */
  n: number;
  /** The cells as they are kept, and as they are shown. */
  raw: string[];
  shown: string[];
  /** How each column is read: "n" for numbers, "d" or "m" for dates that start with the day or the month, "t" for text. */
  kinds: string;
  decimal: Dataset["decimal"];
  onWrite: Write;
  onKeys: Keys;
  onPaste: Paste;
}

const full = () => toast.error(t("Charts are limited to {rows}.", { rows: rowCount(MAX_ROWS) }));
const blankRow = (data: DataState, row: number): DataState => ({ ...data, cells: data.cells.map((line, i) => (i === row ? line.map(() => "") : line)) });

/** Why a cell is not read, or nothing when it is fine. */
function trouble(raw: string, kind: string, decimal: Dataset["decimal"]): string | undefined {
  if (kind === "t" || isBlank(raw)) return undefined;
  if (kind === "n") return parseNumber(raw, decimal) === null ? "Not read as a number" : undefined;
  return parseDate(raw, kind === "m" ? "mdy" : "dmy") === null ? "Not read as a date" : undefined;
}

const Cells = memo(function Cells({ row, n, raw, shown, kinds, decimal, onWrite, onKeys, onPaste }: CellsProps) {
  return [...kinds].map((kind, col) => {
    const wrong = trouble(raw[col] ?? "", kind, decimal);
    return (
      <td key={col} data-kind={kind === "n" ? "n" : undefined}>
        <input
          data-cell={`${row}:${col}`}
          data-user-content=""
          dir={kind === "n" ? "ltr" : "auto"}
          spellCheck={false}
          autoComplete="off"
          aria-label={t("Row {row}, column {letter}", { row: n, letter: columnLetter(col) })}
          aria-invalid={wrong ? true : undefined}
          title={wrong}
          value={shown[col] ?? ""}
          onChange={(event) => onWrite(row, col, event.currentTarget.value)}
          onKeyDown={(event) => onKeys(event, row, col)}
          onPaste={(event) => onPaste(event, row, col)}
        />
      </td>
    );
  });
});

/** The table behind the chart. Only the rows in view are on the page, so five thousand of them stay quick. */
export function Grid({ lit }: { lit: { row: number } | null }) {
  const { doc, data, ds, scene, spec, lit: focus, edit } = useWork();
  const { cells, hasHeader } = doc.data;
  /** For handlers that must not change with every keystroke, or every row would be drawn again. */
  const latest = useRef(doc);
  useEffect(() => {
    latest.current = doc;
  }, [doc]);
  const height = useRowHeight();
  const scroller = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ top: 0, tall: 420 });
  /** The row with the cursor stays on the page while it is scrolled out of view. */
  const [held, setHeld] = useState<number | null>(null);
  const wanted = useRef<string | null>(null);

  const body = hasHeader ? 1 : 0;
  const rows = cells.length - body;
  const width = widthOf(doc.data);
  const kinds = useMemo(
    () => Array.from({ length: width }, (_, i) => (ds.columns[i]?.type === "number" ? "n" : ds.columns[i]?.type === "date" ? (ds.dateOrder[i] === "mdy" ? "m" : "d") : "t")).join(""),
    [ds, width],
  );
  const kept = useMemo(() => (doc.data.filters.length > 0 ? new Set(ds.at) : null), [ds, doc.data.filters]);
  const colours = useMemo(() => swatches(scene, focus !== null && spec.type !== "heatmap"), [scene, focus, spec.type]);
  const names = [...kinds].map((_, col) => ds.columns[col]?.name ?? columnLetter(col));
  const widths = names.map((name, col) => roomFor(name, data.cells, col, (height > 31 ? 40 : 28) + (colours.has(col) ? 20 : 0)));

  const look = useCallback(() => {
    const box = scroller.current;
    if (!box) return;
    const top = Math.max(0, Math.floor(box.scrollTop / height) - SPARE);
    const tall = Math.ceil(box.clientHeight / height) * height + SPARE * 2 * height;
    setView((old) => (old.top === top && old.tall === tall ? old : { top, tall }));
  }, [height]);
  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const observer = new ResizeObserver(look);
    observer.observe(box);
    return () => observer.disconnect();
  }, [look]);

  /** Puts the cursor into the wanted cell, once that cell is on the page. */
  const land = useCallback(() => {
    const input = wanted.current && scroller.current?.querySelector<HTMLInputElement>(`[data-cell="${wanted.current}"]`);
    if (!input) return;
    wanted.current = null;
    input.focus();
    input.select();
  }, []);
  useEffect(() => land());
  const go = useCallback(
    (row: number, col: number) => {
      wanted.current = `${row}:${col}`;
      setHeld(row);
      land();
    },
    [land],
  );

  // A mark that was clicked on the chart shows where it comes from.
  useEffect(() => {
    const box = scroller.current;
    if (!lit || !box) return;
    const top = (lit.row - body) * height;
    if (top < box.scrollTop || top + height * 2.5 > box.scrollTop + box.clientHeight) box.scrollTo({ top: Math.max(0, top - box.clientHeight / 2 + height), behavior: "smooth" });
  }, [lit, body, height]);

  const write = useCallback<Write>((row, col, value) => edit((now) => ({ ...now, data: writeCells(now.data, row, col, [[value]]) }), `cell-${row}-${col}`), [edit]);
  const addRow = useCallback(
    (at: number, col = 0) => {
      if (rows >= MAX_ROWS) return void full();
      edit((now) => ({ ...now, data: insertRow(now.data, at) }));
      go(at, col);
    },
    [edit, go, rows],
  );
  const addColumn = () => {
    if (width >= MAX_COLS) return void toast.error(t("Charts are limited to {count} columns.", { count: MAX_COLS }));
    edit((now) => insertColumn(now, width));
    go(0, width);
  };

  const last = cells.length - 1;
  const keys = useCallback<Keys>(
    (event, row, col) => {
      const { key, currentTarget: input } = event;
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const mark = [input.selectionStart, input.selectionEnd];
      const whole = mark[0] === 0 && mark[1] === input.value.length;
      let to: [row: number, col: number] | null = null;
      if (key === "ArrowUp" || (key === "Enter" && event.shiftKey)) to = [row - 1, col];
      else if (key === "ArrowDown" || key === "Enter") to = [row + 1, col];
      else if (key === "ArrowLeft" && !event.shiftKey && (whole || mark[1] === 0)) to = [row, col - 1];
      else if (key === "ArrowRight" && !event.shiftKey && (whole || mark[0] === input.value.length)) to = [row, col + 1];
      else if (key === "Escape") input.blur();
      if (!to) return;
      event.preventDefault();
      if (to[0] > last) {
        if (key === "Enter") addRow(to[0], col);
        return;
      }
      if (to[0] >= 0 && to[1] >= 0 && to[1] < width) go(...to);
    },
    [addRow, go, last, width],
  );

  const { decimal } = ds;
  /** Several cells fill the table from the one with the cursor. Over the first cell they replace the whole table. */
  const paste = useCallback<Paste>(
    (event, row, col) => {
      const text = event.clipboardData.getData("text/plain");
      if (!/[\t\n\r]/.test(text.trim())) return;
      event.preventDefault();
      const block = parseDelimited(text, text.includes("\t") ? "\t" : detectDelimiter(text, decimal === "comma"), false);
      while (block.length > 0 && block[block.length - 1].every((cell) => cell === "")) block.pop();
      if (block.length === 0) return;
      const { cells: old, hasHeader: headed } = latest.current.data;
      const empty = old.slice(headed ? 1 : 0).every((line) => line.every((cell) => cell.trim() === ""));
      if (empty || (row === 0 && col === 0)) {
        const table = tableOf(text);
        const next = takeTable(latest.current, table);
        edit(() => next.doc);
        arrived({ table, rows: dataRows(next.doc.data), said: next.said });
        return;
      }
      const fits = block.slice(0, MAX_ROWS + body - row).map((line) => line.slice(0, MAX_COLS - col));
      edit((now) => ({ ...now, data: writeCells(now.data, row, col, fits) }));
      toast.success(t("Pasted {size} cells", { size: `${fits.length} × ${Math.max(...fits.map((line) => line.length))}` }));
    },
    [body, edit, decimal],
  );

  const drop = (row: number) => edit((now): typeof now => ({ ...now, data: rows > 1 ? dropRow(now.data, row) : blankRow(now.data, row) }));

  const shown: number[] = [];
  const bottom = Math.min(rows, view.top + Math.ceil(view.tall / height));
  for (let i = Math.min(view.top, Math.max(0, rows - 1)); i < bottom; i++) shown.push(i + body);
  if (held !== null && held >= body && held <= last && !shown.includes(held)) shown.push(held);
  shown.sort((a, b) => a - b);

  const lines: ReactNode[] = [];
  const gap = (from: number, to: number) => {
    if (to > from) lines.push(<tr key={`gap-${from}`} aria-hidden="true" style={{ height: (to - from) * height }} />);
  };
  let next = body;
  for (const row of shown) {
    gap(next, row);
    const n = row + 1 - body;
    lines.push(
      <tr key={row} style={{ height }} data-out={(kept && !kept.has(row) && cells[row].some((cell) => cell.trim() !== "")) || undefined} data-lit={lit?.row === row || undefined}>
        <th scope="row">
          <Menu className="row-n" face={<span translate="no">{n}</span>} aria-label={t("Options for row {n}", { n })}>
            <button type="button" onClick={() => addRow(row)}>
              Insert a row above
            </button>
            <button type="button" onClick={() => addRow(row + 1)}>
              Insert a row below
            </button>
            <button type="button" onClick={() => drop(row)}>
              Delete this row
            </button>
          </Menu>
        </th>
        <Cells row={row} n={n} raw={cells[row]} shown={data.cells[row]} kinds={kinds} decimal={ds.decimal} onWrite={write} onKeys={keys} onPaste={paste} />
        <td />
      </tr>,
    );
    next = row + 1;
  }
  gap(next, cells.length);

  return (
    <div
      className="grid"
      ref={scroller}
      onScroll={look}
      onFocus={(event) => {
        const at = (event.target as HTMLElement).dataset.cell;
        if (at) setHeld(Number(at.split(":")[0]));
      }}
    >
      <table style={{ minWidth: widths.reduce((sum, wide) => sum + wide, 96) }}>
        <colgroup>
          <col style={{ width: 52 }} />
          {widths.map((wide, col) => (
            <col key={col} style={{ width: wide }} />
          ))}
          <col />
        </colgroup>
        <thead>
          <tr>
            <td />
            {[...kinds].map((kind, col) => {
              const name = names[col];
              const colour = colours.get(col);
              return (
                <th key={col} scope="col" data-kind={kind === "n" ? "n" : undefined} data-x={spec.x === col || undefined}>
                  <div>
                    {colour ? <i style={{ background: colour }} title={t("On the chart")} /> : null}
                    {hasHeader ? (
                      <input
                        data-cell={`0:${col}`}
                        data-user-content=""
                        dir="auto"
                        spellCheck={false}
                        autoComplete="off"
                        placeholder={t("Column {letter}", { letter: columnLetter(col) })}
                        aria-label={t("Name of column {letter}", { letter: columnLetter(col) })}
                        value={data.cells[0]?.[col] ?? ""}
                        onChange={(event) => write(0, col, event.currentTarget.value)}
                        onKeyDown={(event) => keys(event, 0, col)}
                        onPaste={(event) => paste(event, 0, col)}
                      />
                    ) : (
                      <span translate="no">{name}</span>
                    )}
                    <Menu className="icon" face={<ChevronDown size={16} strokeWidth={2} aria-hidden="true" />} aria-label={t("Options for {column}", { column: name })}>
                      <ColumnMenu col={col} onGo={go} />
                    </Menu>
                  </div>
                </th>
              );
            })}
            <th className="add">
              <button type="button" className="icon" aria-label="Add a column" title="Add a column" onClick={addColumn}>
                <Plus size={18} strokeWidth={2} aria-hidden="true" />
              </button>
            </th>
          </tr>
        </thead>
        <tbody>
          {lines}
          <tr className="add">
            <td colSpan={width + 2}>
              <button type="button" className="link" onClick={() => addRow(cells.length)}>
                Add a row
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
