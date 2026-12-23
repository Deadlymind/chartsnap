/** Numbers and dates that can be read in two ways. The chart takes one of them, says which, and lets the reader choose. */
import { locale, t } from "@/i18n";
import { dateText } from "./dates";
import { parseDate, parseNumber } from "./parse";
import type { DataState, Dataset } from "./types";

export interface Doubt {
  /** What is asked, as a whole sentence. */
  text: string;
  /** The label of the button that changes the reading. */
  other: string;
  /** What the table is set to when the reading was right, and when it was wrong. */
  right: Partial<DataState>;
  wrong: Partial<DataState>;
}

/** Without separators, which are what the question is about. */
const plainly = (value: number) => value.toLocaleString(locale() === "en" ? "en-GB" : locale(), { useGrouping: false, maximumFractionDigits: 8, numberingSystem: "latn" });

export function doubtsOf(data: DataState, ds: Dataset): Doubt[] {
  const out: Doubt[] = [];
  const { number, date } = ds.open;
  const asked = (cell: string, now: string, other: string) => ({
    text: t("“{cell}” in the table is read as {now}, not as {other}.", { cell, now, other }),
    other: t("Read it as {value}", { value: other }),
  });
  if (number !== null && data.numberStyle === "auto") {
    const style = ds.decimal === "dot" ? "comma" : "dot";
    const [now, other] = [parseNumber(number, ds.decimal), parseNumber(number, style)];
    if (now && other && now.value !== other.value) out.push({ ...asked(number, plainly(now.value), plainly(other.value)), right: { numberStyle: ds.decimal }, wrong: { numberStyle: style } });
  }
  if (date !== null && (data.dateOrder ?? "auto") === "auto") {
    const order = ds.dateOrder[date.col];
    const swapped = order === "dmy" ? "mdy" : "dmy";
    const [now, other] = [parseDate(date.text, order), parseDate(date.text, swapped)];
    if (now !== null && other !== null && now !== other) out.push({ ...asked(date.text, dateText(now), dateText(other)), right: { dateOrder: order }, wrong: { dateOrder: swapped } });
  }
  return out;
}
