"use client";
import { useDeferredValue, useMemo, useState } from "react";
import { locale, t } from "@/i18n";
import { printCell } from "@/lib/chart/cell";
import { buildDataset, importGrid, parseDelimited, trimGrid } from "@/lib/chart/parse";
import { columnCount, leftOut, rowCount, sampleText } from "@/lib/chart/presentation";
import type { ColumnType, Dataset } from "@/lib/chart/types";
import { Dialog } from "../../ui/Dialog";

interface Props {
  open: boolean;
  onClose: () => void;
  onUse: (rows: string[][]) => void;
}

const KIND: Record<ColumnType, string> = { number: "Number", date: "Date", text: "Text" };
const [ROWS, COLUMNS] = [4, 6];
const tableOf = (text: string) => trimGrid(parseDelimited(text, undefined, false));

/** The first rows as they will arrive, so that a misread column shows before the old table is gone. */
function Peek({ ds }: { ds: Dataset }) {
  const cols = ds.columns.slice(0, COLUMNS);
  return (
    <div className="peek">
      <table translate="no">
        <thead>
          <tr>
            {cols.map((col) => (
              <th key={col.index} scope="col" data-kind={col.type === "number" ? "n" : undefined}>
                {col.name}
                <small>{t(KIND[col.type])}</small>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: Math.min(ROWS, ds.rowCount) }, (_, row) => (
            <tr key={row}>
              {cols.map((col) => (
                <td key={col.index} data-kind={col.type === "number" ? "n" : undefined}>
                  {printCell(col, row, locale())}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Sheet({ onClose, onUse }: Omit<Props, "open">) {
  const [text, setText] = useState("");
  const [asked, setAsked] = useState(false);
  // A long table is read a moment after it has been pasted, so that the field never waits for it.
  const late = useDeferredValue(text);
  const table = useMemo(() => tableOf(late), [late]);
  const ds = useMemo(() => (table.rows.length > 0 ? buildDataset(importGrid(table.rows)) : null), [table]);
  const said = ds ? (leftOut(table) ?? t("Read as {size}.", { size: `${rowCount(ds.totalRows)} × ${columnCount(ds.columns.length)}` })) : asked ? t("There is nothing to use yet. Paste some rows first.") : "";
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const { rows } = tableOf(text);
        if (rows.length > 0) onUse(rows);
        else setAsked(true);
      }}
    >
      <textarea
        className="area paste"
        data-first=""
        dir="auto"
        spellCheck={false}
        aria-label="Data to paste"
        aria-describedby="paste-said"
        placeholder={`${t("Month")}\t${t("Sales")}\n${sampleText("Jan", locale())}\t1,200\n${sampleText("Feb", locale())}\t1,450`}
        value={text}
        onChange={(event) => setText(event.currentTarget.value)}
      />
      <p id="paste-said" className="hint" role="status" translate="no">
        {said}
      </p>
      {ds ? <Peek ds={ds} /> : null}
      <div className="actions">
        <button type="button" className="btn" onClick={onClose}>
          Cancel
        </button>
        <button type="submit" className="btn" data-tone="main">
          Use this data
        </button>
      </div>
    </form>
  );
}

export function PasteDialog({ open, onClose, onUse }: Props) {
  return (
    <Dialog open={open} onClose={onClose} title="Paste data" intro="Copy cells from Excel, Google Sheets or Numbers, or paste CSV text. Tabs, commas and semicolons are detected, and so are 1,234.5 and 1.234,5.">
      <Sheet onClose={onClose} onUse={onUse} />
    </Dialog>
  );
}
