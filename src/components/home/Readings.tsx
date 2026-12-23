"use client";
import { useState } from "react";
import { readCell } from "@/lib/chart/cell";
import { useLocale } from "@/use-locale";
import { Reader } from "./Reader";
import "./readings.css";

/** Cells the way they arrive, and why they are read as they are. */
const CELLS: { raw: string; why: string }[] = [
  { raw: "1.250,50 €", why: "The comma is the decimal mark here." },
  { raw: "(340)", why: "Brackets are how accountants write a loss." },
  { raw: "4.1M", why: "M stands for a million, k for a thousand." },
  { raw: "$ -", why: "This is how Excel prints no money at all." },
  { raw: "14.03.25", why: "Two points make it a date, not a number." },
  { raw: "Q3 2025", why: "A quarter counts from its first day." },
  { raw: "n/a", why: "Not zero. A zero would pull the line down." },
  { raw: "SKU 12", why: "It starts with letters, so it stays a name." },
];

const START = "£3.2k";

/** The reader at work on a whole table and on single cells: eight awkward ones, and one of the visitor's own. */
export function Readings() {
  const lang = useLocale();
  const [own, setOwn] = useState(START);
  const { kind, text } = readCell(own, lang);
  return (
    <section className="readings" aria-labelledby="readings">
      <div>
        <h2 id="readings">It reads numbers the way people write them</h2>
        <p>Copy cells from Excel, Google Sheets or Numbers, or open a CSV, TSV, XLSX, XLS or ODS file of up to 25 MB. A title above the table, a source below it and a total at the end are recognised.</p>
        <Reader />
      </div>
      <table>
        <thead>
          <tr>
            <th scope="col">In your table</th>
            <th scope="col">On the chart</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">
              <input aria-label="A number, written your way" autoComplete="off" spellCheck={false} dir="ltr" maxLength={40} value={own} onFocus={(event) => event.currentTarget.select()} onChange={(event) => setOwn(event.currentTarget.value)} />
            </th>
            <td>
              <output translate="no" data-kind={kind}>
                {text}
              </output>
              <p>Write a number your way and see what becomes of it.</p>
            </td>
          </tr>
          {CELLS.map(({ raw, why }) => {
            const read = readCell(raw, lang);
            return (
              <tr key={raw}>
                <th scope="row">
                  <bdi translate="no">{raw}</bdi>
                </th>
                <td>
                  <strong translate="no" data-kind={read.kind}>
                    {read.text}
                  </strong>
                  <p>{why}</p>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
