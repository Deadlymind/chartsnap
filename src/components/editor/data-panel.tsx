"use client";

import { locale, t } from "@/i18n";
import { columnCount, rowCount, sampleText } from "@/lib/chart/presentation";

import { useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import { ArrowLeftRight, ClipboardPaste, Eraser, FileSpreadsheet, Filter, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ACCEPT, readDataFile, type LoadedSheet } from "@/lib/chart/files";
import { MAX_COLS, MAX_ROWS, columnLetter, detectDelimiter, isBlank, parseDelimited, parseNumber } from "@/lib/chart/parse";
import { uid, type ColumnType, type DataState, type Dataset, type FilterOp } from "@/lib/chart/types";
import { cn } from "@/lib/utils";
import { Field, Pick, Section, SwitchRow, type Option } from "./controls";

interface DataPanelProps {
  data: DataState;
  ds: Dataset;
  /** Edits that keep the chart's column choices. */
  onData: (update: (d: DataState) => DataState) => void;
  /** Replaces everything and picks columns again. */
  onReplace: (rows: string[][], name?: string) => void;
  onDropColumn: (col: number) => void;
  onTranspose: () => void;
  onClear: () => void;
}

const TYPE_OPTIONS: Option<ColumnType>[] = [
  { value: "number", label: "Number" },
  { value: "date", label: "Date" },
  { value: "text", label: "Text" },
];

const FILTER_OPS: Option<FilterOp>[] = [
  { value: "contains", label: "contains" },
  { value: "notContains", label: "does not contain" },
  { value: "eq", label: "equals" },
  { value: "neq", label: "is not" },
  { value: "gt", label: "greater than" },
  { value: "gte", label: "at least" },
  { value: "lt", label: "less than" },
  { value: "lte", label: "at most" },
  { value: "empty", label: "is empty" },
  { value: "notEmpty", label: "is not empty" },
];

const ROW_PAGE = 60;

export function DataPanel({ data, ds, onData, onReplace, onDropColumn, onTranspose, onClear }: DataPanelProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [sheets, setSheets] = useState<{ file: string; list: LoadedSheet[]; index: number } | null>(null);
  const [showAll, setShowAll] = useState(false);

  const width = Math.max(1, ...data.cells.map((r) => r.length));
  const bodyStart = data.hasHeader ? 1 : 0;
  const visible = showAll ? data.cells.length : Math.min(data.cells.length, ROW_PAGE + bodyStart);
  const columnOptions: Option<string>[] = ds.columns.map((c) => ({ value: String(c.index), label: c.name, literal: true }));

  const setCell = (r: number, c: number, value: string) =>
    onData((d) => {
      const cells = d.cells.slice();
      const row = Array.from({ length: Math.max(width, c + 1) }, (_, i) => cells[r]?.[i] ?? "");
      row[c] = value;
      cells[r] = row;
      const seeded = d.seeded?.slice();
      if (seeded?.[r]) {
        seeded[r] = seeded[r].slice();
        seeded[r][c] = false;
      }
      return { ...d, cells, seeded };
    });

  const focusCell = (r: number, c: number) => {
    requestAnimationFrame(() => gridRef.current?.querySelector<HTMLInputElement>(`[data-cell="${r}:${c}"]`)?.focus());
  };

  const addRow = () => {
    if (data.cells.length > MAX_ROWS) return toast.error(`Charts are limited to ${MAX_ROWS.toLocaleString("en-US")} rows.`);
    onData((d) => ({ ...d, cells: [...d.cells, Array.from({ length: width }, () => "")] }));
    setShowAll(true);
    focusCell(data.cells.length, 0);
  };
  const addColumn = () => {
    if (width >= MAX_COLS) return toast.error(`Charts are limited to ${MAX_COLS} columns.`);
    onData((d) => ({ ...d, cells: d.cells.map((r) => [...Array.from({ length: width }, (_, i) => r[i] ?? ""), ""]) }));
    focusCell(0, width);
  };
  const deleteRow = (r: number) => onData((d) => ({ ...d, seeded: d.seeded?.filter((_, i) => i !== r), cells: d.cells.length > 1 ? d.cells.filter((_, i) => i !== r) : [Array.from({ length: width }, () => "")] }));

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>, r: number, c: number) => {
    if (e.key === "Enter" || e.key === "ArrowDown") {
      e.preventDefault();
      if (r + 1 >= data.cells.length) {
        if (e.key === "Enter") addRow();
        return;
      }
      if (r + 1 >= visible) setShowAll(true);
      focusCell(r + 1, c);
    } else if (e.key === "ArrowUp" && r > 0) {
      e.preventDefault();
      focusCell(r - 1, c);
    }
  };

  /** Pasting several cells fills the grid from the focused cell, like a spreadsheet. */
  const onPaste = (e: ClipboardEvent<HTMLInputElement>, r: number, c: number) => {
    const text = e.clipboardData.getData("text/plain");
    if (!/[\t\n\r]/.test(text.trim())) return;
    e.preventDefault();
    const delimiter = text.includes("\t") ? "\t" : detectDelimiter(text);
    const block = parseDelimited(text, delimiter);
    if (block.length === 0) return;
    const empty = data.cells.every((row) => row.every((cell) => cell.trim() === ""));
    if (empty || (r === 0 && c === 0)) {
      onReplace(block);
      toast.success(block.length === 1 ? t("Pasted 1 row") : t("Pasted {rows}", { rows: rowCount(block.length) }));
      return;
    }
    // Filling part of the grid keeps blank rows and cells, or everything below a gap moves up a row.
    const fill = parseDelimited(text, delimiter, false);
    while (fill.length > 0 && fill[fill.length - 1].every((cell) => cell === "")) fill.pop();
    if (fill.length === 0) return;
    onData((d) => {
      const rows = Math.min(MAX_ROWS + 1, Math.max(d.cells.length, r + fill.length));
      const cols = Math.min(MAX_COLS, Math.max(width, c + Math.max(...fill.map((b) => b.length))));
      const cells = Array.from({ length: rows }, (_, i) => Array.from({ length: cols }, (_, j) => d.cells[i]?.[j] ?? ""));
      const seeded = d.seeded?.map((row) => row.slice());
      fill.forEach((line, i) => line.forEach((value, j) => {
        if (r + i < rows && c + j < cols) {
          cells[r + i][c + j] = value;
          if (seeded?.[r + i]) seeded[r + i][c + j] = false;
        }
      }));
      return { ...d, cells, seeded };
    });
    toast.success(t("Pasted {size} cells", { size: `${fill.length} × ${Math.max(...fill.map((b) => b.length))}` }));
  };

  const openFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const list = await readDataFile(file);
      const name = file.name.replace(/\.[^.]+$/, "");
      setSheets(list.length > 1 ? { file: name, list, index: 0 } : null);
      onReplace(list[0].rows, name);
      const sheets = list.length > 1 ? " · " + t("{count} worksheets", { count: list.length }) : "";
      toast.success(<span translate="no">{t("Opened {file}", { file: file.name })}</span>, { description: rowCount(list[0].rows.length) + sheets });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "That file could not be read.");
    }
  };

  const usePasted = () => {
    const rows = parseDelimited(pasteText);
    if (rows.length === 0) return toast.error("There is nothing to use yet. Paste some rows first.");
    onReplace(rows);
    setSheets(null);
    setPasteOpen(false);
    setPasteText("");
    toast.success(rows.length === 1 ? t("Loaded 1 row") : t("Loaded {rows}", { rows: rowCount(rows.length) }));
  };

  const hidden = ds.totalRows - ds.rowCount;

  return (
    <div>
      <Section title="Your data">
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => setPasteOpen(true)}>
            <ClipboardPaste /> Paste data
          </Button>
          <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()}>
            <FileSpreadsheet /> Open file
          </Button>
          <Button size="sm" variant="ghost" onClick={onTranspose} title="Swap rows and columns">
            <ArrowLeftRight /> Transpose
          </Button>
          <Button size="sm" variant="ghost" onClick={onClear}>
            <Eraser /> Clear
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept={ACCEPT}
            className="sr-only"
            tabIndex={-1}
            aria-label="Open a CSV, TSV or Excel file"
            onChange={(e) => {
              void openFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </div>
        {sheets && (
          <Field label="Worksheet">
            <Pick
              label="Worksheet"
              value={String(sheets.index)}
              options={sheets.list.map((s, i) => ({ value: String(i), label: s.name, literal: true }))}
              onChange={(v) => {
                const index = Number(v);
                setSheets({ ...sheets, index });
                onReplace(sheets.list[index].rows, sheets.file);
              }}
            />
          </Field>
        )}
        <p className="text-xs text-muted-foreground">
          Type in the grid, or paste cells from a spreadsheet straight into it. Files are read on your device and never uploaded.
        </p>

        <div ref={gridRef} className="max-h-[22rem] overflow-auto rounded-lg border bg-background">
          <table className="w-full border-separate border-spacing-0 text-[13px]">
            <thead className="sticky top-0 z-20">
              <tr>
                <th scope="col" className="sticky start-0 z-30 w-8 border-r border-b bg-muted" />
                {Array.from({ length: width }, (_, c) => {
                  const col = ds.columns[c];
                  return (
                    <th key={c} scope="col" className="min-w-28 border-r border-b bg-muted px-1 py-1 text-left font-normal last:border-r-0">
                      <div className="flex items-center gap-1">
                        <span translate="no" dir="ltr" className="w-4 shrink-0 text-center font-mono text-[11px] text-muted-foreground">{columnLetter(c)}</span>
                        <Pick<ColumnType | "auto">
                          label={`Type of column ${columnLetter(c)}`}
                          className="h-6 flex-1 px-1.5 text-xs"
                          value={data.types[c] ?? "auto"}
                          options={[{ value: "auto", label: `Auto: ${col?.detected ?? "text"}` }, ...TYPE_OPTIONS]}
                          onChange={(v) =>
                            onData((d) => {
                              const types = { ...d.types };
                              if (v === "auto") delete types[c];
                              else types[c] = v;
                              return { ...d, types };
                            })
                          }
                        />
                        <button
                          type="button"
                          className="grid size-5 shrink-0 place-items-center rounded text-muted-foreground hover:bg-background hover:text-destructive disabled:opacity-30"
                          onClick={() => onDropColumn(c)}
                          disabled={width <= 1}
                          aria-label={`Delete column ${columnLetter(c)}`}
                          title="Delete column"
                        >
                          <X className="size-3.5" />
                        </button>
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {data.cells.slice(0, visible).map((row, r) => {
                const isHeader = data.hasHeader && r === 0;
                return (
                  <tr key={r} className="group">
                    <th scope="row" className="sticky start-0 z-10 border-r border-b bg-muted text-center text-[11px] font-normal text-muted-foreground tabular">
                      <span className="block group-focus-within:hidden group-hover:hidden">{isHeader ? "H" : r + 1 - bodyStart}</span>
                      <button
                        type="button"
                        className="hidden size-full place-items-center py-1.5 hover:text-destructive group-focus-within:grid group-hover:grid"
                        onClick={() => deleteRow(r)}
                        aria-label={isHeader ? "Delete header row" : t("Delete row {n}", { n: r + 1 - bodyStart })}
                        title="Delete row"
                      >
                        <Trash2 className="size-3" />
                      </button>
                    </th>
                    {Array.from({ length: width }, (_, c) => {
                      const value = row[c] ?? "";
                      const type = ds.columns[c]?.type;
                      const bad = !isHeader && type === "number" && !isBlank(value) && parseNumber(value, ds.decimal) === null;
                      return (
                        <td key={c} className="border-r border-b p-0 last:border-r-0">
                          <input
                            dir={type === "number" && !isHeader ? "ltr" : "auto"}
                            data-cell={`${r}:${c}`}
                            value={value}
                            onChange={(e) => setCell(r, c, e.target.value)}
                            onKeyDown={(e) => onKeyDown(e, r, c)}
                            onPaste={(e) => onPaste(e, r, c)}
                            aria-label={isHeader ? `Header of column ${columnLetter(c)}` : t("Row {row}, column {letter}", { row: r + 1 - bodyStart, letter: columnLetter(c) })}
                            aria-invalid={bad || undefined}
                            title={bad ? "Not read as a number" : undefined}
                            spellCheck={false}
                            autoComplete="off"
                            className={cn(
                              "h-7 w-full min-w-0 bg-transparent px-2 outline-none focus:bg-brand-soft/60 focus:ring-2 focus:ring-brand focus:ring-inset",
                              isHeader && "bg-muted/60 font-semibold",
                              !isHeader && type === "number" && "text-right tabular",
                              bad && "text-destructive",
                            )}
                          />
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="xs" variant="outline" onClick={addRow}>
            <Plus /> Row
          </Button>
          <Button size="xs" variant="outline" onClick={addColumn}>
            <Plus /> Column
          </Button>
          {data.cells.length > visible && (
            <Button size="xs" variant="ghost" onClick={() => setShowAll(true)}>
              {t("Show all {rows}", { rows: rowCount(data.cells.length - bodyStart) })}
            </Button>
          )}
          <span translate="no" className="ms-auto text-xs text-muted-foreground tabular">
            {rowCount(ds.totalRows)} × {columnCount(width)}
          </span>
        </div>
      </Section>

      <Section title="How to read it">
        <SwitchRow label="First row is the header" hint="Column names come from row H." checked={data.hasHeader} onChange={(hasHeader) => onData((d) => ({ ...d, hasHeader }))} />
        <Field label="Number format in the data" hint={data.numberStyle === "auto" ? `Detected: ${ds.decimal === "comma" ? "1.234,5 (decimal comma)" : "1,234.5 (decimal point)"}` : undefined}>
          <Pick
            label="Number format in the data"
            value={data.numberStyle}
            options={[
              { value: "auto", label: "Detect automatically" },
              { value: "dot", label: "1,234.5 (decimal point)" },
              { value: "comma", label: "1.234,5 (decimal comma)" },
            ]}
            onChange={(numberStyle) => onData((d) => ({ ...d, numberStyle }))}
          />
        </Field>
      </Section>

      <Section
        title="Sort and filter rows"
        action={
          <Button
            size="xs"
            variant="outline"
            onClick={() => onData((d) => ({ ...d, filters: [...d.filters, { id: uid(), col: ds.columns[0]?.index ?? 0, op: "contains", value: "" }] }))}
          >
            <Filter /> Add filter
          </Button>
        }
      >
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <Pick
            label="Sort rows by"
            value={data.sort ? String(data.sort.col) : "none"}
            options={[{ value: "none", label: "Keep the original order" }, ...columnOptions.map((o) => ({ value: o.value, label: t("Sort by {column}", { column: o.label }), literal: true }))]}
            onChange={(v) => onData((d) => ({ ...d, sort: v === "none" ? null : { col: Number(v), dir: d.sort?.dir ?? "asc" } }))}
          />
          <Pick
            label="Sort direction"
            className="w-32"
            disabled={!data.sort}
            value={data.sort?.dir ?? "asc"}
            options={[
              { value: "asc", label: "Ascending" },
              { value: "desc", label: "Descending" },
            ]}
            onChange={(dir) => onData((d) => (d.sort ? { ...d, sort: { ...d.sort, dir } } : d))}
          />
        </div>
        {data.filters.map((f) => {
          const set = (patch: Partial<typeof f>) => onData((d) => ({ ...d, filters: d.filters.map((x) => (x.id === f.id ? { ...x, ...patch } : x)) }));
          const needsValue = f.op !== "empty" && f.op !== "notEmpty";
          return (
            <div key={f.id} className="grid grid-cols-[1fr_1fr_auto] items-center gap-1.5 rounded-lg border bg-muted/30 p-1.5">
              <Pick label="Filter column" value={String(f.col)} options={columnOptions} onChange={(v) => set({ col: Number(v) })} />
              <Pick label="Filter condition" value={f.op} options={FILTER_OPS} onChange={(op) => set({ op })} />
              <Button size="icon-sm" variant="ghost" aria-label="Remove filter" onClick={() => onData((d) => ({ ...d, filters: d.filters.filter((x) => x.id !== f.id) }))}>
                <X />
              </Button>
              {needsValue && <Input className="col-span-3 h-7 text-[13px]" dir="auto" value={f.value} placeholder="Value" aria-label="Filter value" onChange={(e) => set({ value: e.target.value })} />}
            </div>
          );
        })}
        {(data.filters.length > 0 || hidden > 0) && (
          <p className="text-xs text-muted-foreground" role="status">
            {t("Showing {visible} of {total} rows.", { visible: ds.rowCount, total: ds.totalRows })}
          </p>
        )}
      </Section>

      <Dialog open={pasteOpen} onOpenChange={setPasteOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Paste data</DialogTitle>
            <DialogDescription>
              Copy cells from Excel, Google Sheets or Numbers, or paste CSV text. Tabs, commas and semicolons are detected, and so are 1,234.5 and 1.234,5.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            dir="auto"
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            placeholder={`${t("Month")}\t${t("Sales")}\n${sampleText("Jan", locale())}\t1,200\n${sampleText("Feb", locale())}\t1,450`}
            aria-label="Data to paste"
            spellCheck={false}
            className="h-56 font-mono text-xs whitespace-pre"
            autoFocus
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setPasteOpen(false)}>
              Cancel
            </Button>
            <Button onClick={usePasted} className="bg-brand text-brand-foreground hover:bg-brand/90">
              Use this data
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
