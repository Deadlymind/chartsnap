"use client";
import { ArrowLeftRight, ChevronDown, Eraser, PanelBottomClose, PanelBottomOpen } from "lucide-react";
import { useRef, type KeyboardEvent } from "react";
import { t } from "@/i18n";
import { transposeDoc, widthOf } from "@/lib/chart/document";
import { MAX_COLS } from "@/lib/chart/parse";
import { columnCount, printCount, rowCount } from "@/lib/chart/presentation";
import { emptyData, type DataState } from "@/lib/chart/types";
import { useSize } from "../chart/useSize";
import { Check, Select } from "../ui/fields";
import { Menu } from "../ui/Menu";
import { Grid } from "./Grid";
import { SortFilter } from "./SortFilter";
import { useWork } from "./work";

/** Limits for the height of the sheet, in pixels. */
const LEAST = 130;
const MOST = 640;

interface Props {
  open: boolean;
  onOpen: (open: boolean) => void;
  onHeight: (height: number) => void;
  onFile: () => void;
  onPaste: () => void;
  /** The worksheets of the workbook that is open. */
  book: { names: string[]; at: number } | null;
  onWorksheet: (at: number) => void;
  lit: { row: number } | null;
}

const fit = (height: number) => Math.round(Math.min(MOST, Math.max(LEAST, height)));

/** The numbers under the chart, as a sheet that can be pulled up and down by its black rule. */
export function DataSheet({ open, onOpen, onHeight, onFile, onPaste, book, onWorksheet, lit }: Props) {
  const { doc, ds, edit } = useWork();
  const { data } = doc;
  const [frame, { height }] = useSize<HTMLElement>({ width: 700, height: 250 });
  const start = useRef<{ y: number; height: number } | null>(null);
  const change = (patch: Partial<DataState>) => edit((now) => ({ ...now, data: { ...now.data, ...patch } }));
  const width = widthOf(data);
  const used = data.filters.length + (data.sort ? 1 : 0);

  const nudge = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === "ArrowUp" ? 1 : event.key === "ArrowDown" ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    onHeight(fit(height + step * (event.shiftKey ? 80 : 20)));
  };
  const release = () => {
    start.current = null;
  };

  return (
    <section ref={frame} className="data" aria-label={t("Data")} data-open={open || undefined}>
      <div
        className="data-rule"
        role="separator"
        aria-orientation="horizontal"
        aria-label="Height of the table"
        aria-valuemin={LEAST}
        aria-valuemax={MOST}
        aria-valuenow={fit(height)}
        tabIndex={open ? 0 : -1}
        onKeyDown={nudge}
        onPointerDown={(event) => {
          if (event.button !== 0 || !open) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          start.current = { y: event.clientY, height };
        }}
        onPointerMove={(event) => {
          if (start.current) onHeight(fit(start.current.height + start.current.y - event.clientY));
        }}
        onPointerUp={release}
        onPointerCancel={release}
      />
      <header>
        <h2>{t("Data")}</h2>
        <button type="button" className="btn small" onClick={onPaste}>
          Paste data
        </button>
        <button type="button" className="btn small data-file" onClick={onFile}>
          Open file
        </button>
        {book ? (
          <select className="select worksheet" aria-label="Worksheet" value={book.at} onChange={(event) => onWorksheet(Number(event.currentTarget.value))}>
            {book.names.map((name, i) => (
              <option key={i} value={i} translate="no">
                {name}
              </option>
            ))}
          </select>
        ) : null}
        <Menu className="btn small" menuClass="wide" face={<>Sort and filter {used > 0 ? <b translate="no">{used}</b> : null} <ChevronDown size={16} strokeWidth={2} aria-hidden="true" /></>}>
          <SortFilter />
        </Menu>
        <Menu className="btn small" menuClass="wide" face={<>How to read it <ChevronDown size={16} strokeWidth={2} aria-hidden="true" /></>}>
          <div className="reading" data-stay="">
            <Check label="First row is the header" checked={data.hasHeader} onChange={(hasHeader) => change({ hasHeader })} />
            <Select
              label="Number format in the data"
              value={data.numberStyle}
              options={[
                { value: "auto", label: "Detect automatically" },
                { value: "dot", label: "1,234.5 (decimal point)" },
                { value: "comma", label: "1.234,5 (decimal comma)" },
              ]}
              onChange={(numberStyle) => change({ numberStyle })}
              hint={data.numberStyle === "auto" ? (ds.decimal === "comma" ? "Read with a decimal comma: 1.234,5" : "Read with a decimal point: 1,234.5") : undefined}
            />
            <Select
              label="Dates such as 3/4/2025"
              value={data.dateOrder ?? "auto"}
              options={[
                { value: "auto", label: "Detect automatically" },
                { value: "dmy", label: "3 April (the day comes first)" },
                { value: "mdy", label: "4 March (the month comes first)" },
              ]}
              onChange={(dateOrder) => change({ dateOrder })}
            />
          </div>
          <hr />
          <button type="button" disabled={data.cells.length > MAX_COLS} onClick={() => edit(transposeDoc)}>
            <ArrowLeftRight size={18} strokeWidth={2} aria-hidden="true" />
            <span>
              Transpose
              <small>{data.cells.length > MAX_COLS ? "Too many rows to turn them into columns." : "Rows become columns"}</small>
            </span>
          </button>
          <button type="button" onClick={() => edit((now) => ({ ...now, data: { ...emptyData(), cells: [["", ""], ["", ""], ["", ""], ["", ""], ["", ""]] } }))}>
            <Eraser size={18} strokeWidth={2} aria-hidden="true" />
            <span>Clear</span>
          </button>
        </Menu>
        <p translate="no">
          {ds.rowCount < ds.totalRows ? t("Showing {visible} of {total} rows.", { visible: printCount(ds.rowCount), total: printCount(ds.totalRows) }) : `${rowCount(ds.totalRows)} × ${columnCount(width)}`}
        </p>
        <button type="button" className="icon data-fold" aria-expanded={open} aria-label={open ? "Hide the table" : "Show the table"} title={open ? "Hide the table" : "Show the table"} onClick={() => onOpen(!open)}>
          {open ? <PanelBottomClose size={20} strokeWidth={2} aria-hidden="true" /> : <PanelBottomOpen size={20} strokeWidth={2} aria-hidden="true" />}
        </button>
      </header>
      <Grid lit={lit} />
    </section>
  );
}
