"use client";
import { useMemo, useState } from "react";
import { locale, t } from "@/i18n";
import { parseDelimited, trimGrid } from "@/lib/chart/parse";
import { columnCount, leftOut, rowCount, sampleText } from "@/lib/chart/presentation";
import { Dialog } from "../../ui/Dialog";

interface Props {
  open: boolean;
  onClose: () => void;
  onUse: (rows: string[][]) => void;
}

function Sheet({ onClose, onUse }: Omit<Props, "open">) {
  const [text, setText] = useState("");
  const [asked, setAsked] = useState(false);
  const table = useMemo(() => trimGrid(parseDelimited(text, undefined, false)), [text]);
  const ready = table.rows.length > 0;
  const said = ready ? (leftOut(table) ?? t("Read as {size}.", { size: `${rowCount(table.rows.length)} × ${columnCount(table.rows[0].length)}` })) : asked ? t("There is nothing to use yet. Paste some rows first.") : "";
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (ready) onUse(table.rows);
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
