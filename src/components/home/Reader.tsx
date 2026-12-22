"use client";
import Link from "next/link";
import { useDeferredValue, useEffect, useId, useMemo, useState } from "react";
import { t } from "@/i18n";
import { toast, useIntake } from "@/kit";
import { blankDoc, datasetOf, replaceData } from "@/lib/chart/document";
import { readDoc } from "@/lib/chart/draw";
import { ACCEPT } from "@/lib/chart/files";
import { tableOf } from "@/lib/chart/parse";
import { leftOut } from "@/lib/chart/presentation";
import { handOver } from "@/lib/chart/storage";
import type { ChartDoc } from "@/lib/chart/types";
import { useLocale } from "@/use-locale";
import { FitChart } from "../chart/FitChart";
import { usePastedTable } from "../usePastedTable";
import { useCarry } from "./useCarry";

/** Postcards sold on the pier: dates with points, a number with a k, and a day without a count. */
const DAYS = [["14.03.25", "310"], ["15.03.25", "295"], ["16.03.25", "340"], ["17.03.25", "1.2k"], ["18.03.25", "n/a"], ["19.03.25", "325"], ["20.03.25", "290"]];
const SIZE = { width: 512, height: 288 };

/** The chart of a typed or pasted table, or null while there are no numbers to draw. */
function chartOf(text: string): ChartDoc | null {
  const { rows } = tableOf(text);
  if (rows.length < 2) return null;
  const doc = replaceData(blankDoc(), rows);
  return datasetOf(doc.data).columns.some((col) => col.type === "number") ? doc : null;
}

/** A whole table read the same way: paste one here, or anywhere on the page, and see its headline. */
export function Reader() {
  const lang = useLocale();
  const id = useId();
  const carry = useCarry();
  const [own, setOwn] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const text = own ?? [[t("Day"), t("Postcards")], ...DAYS].map((line) => line.join("\t")).join("\n");
  const late = useDeferredValue(text);
  const doc = useMemo(() => chartOf(late), [late]);
  const headline = useMemo(() => (doc ? readDoc(doc, lang).spec.title : t("There are no numbers in it yet. Copy at least one column of them, best with its names.")), [doc, lang]);
  const { pick, field } = useIntake({ accept: ACCEPT, dropText: t("Drop it here to chart it"), onFiles: ([file]) => carry(file) });
  usePastedTable(carry);

  // Only the last of a run of changes is read out.
  useEffect(() => {
    if (own === null) return;
    const timer = setTimeout(() => setSaid(headline), 700);
    return () => clearTimeout(timer);
  }, [own, headline]);

  return (
    <div className="reader">
      <label htmlFor={id}>Paste a table of your own</label>
      <div className="slip">
        <textarea
          id={id}
          dir="ltr"
          rows={8}
          spellCheck={false}
          autoComplete="off"
          data-user-content=""
          value={text}
          onFocus={(event) => {
            if (own === null) event.currentTarget.select();
          }}
          onPaste={(event) => {
            // A table takes the place of the old one, wherever the cursor stands.
            const pasted = event.clipboardData.getData("text/plain");
            if (own !== null && !/[\t\n\r]/.test(pasted.trim())) return;
            event.preventDefault();
            setOwn(pasted);
            const cut = leftOut(tableOf(pasted));
            if (cut) toast(cut, { id: "cut" });
          }}
          onChange={(event) => setOwn(event.currentTarget.value)}
        />
        <div className="result">{doc ? <FitChart doc={doc} start={SIZE} motion={240} readable /> : <p translate="no">{headline}</p>}</div>
      </div>
      <div className="reader-out">
        {doc ? (
          <Link href="/editor/" className="btn" onClick={() => handOver(doc)}>
            Open this in the editor
          </Link>
        ) : (
          <button type="button" className="btn" disabled>
            Open this in the editor
          </button>
        )}
        <button type="button" className="btn" onClick={pick}>
          Open file
        </button>
      </div>
      <p className="hint">You can also paste a table or drop a file anywhere on this page.</p>
      <p className="sr" role="status" translate="no">
        {said}
      </p>
      {field}
    </div>
  );
}
