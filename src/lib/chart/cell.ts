import { t } from "@/i18n";
import { dateText } from "./dates";
import { homeOf } from "../home";
import { readNotation } from "./numbers";
import { isBlank, parseDate, parseNumber } from "./parse";
import { readDateOrder } from "./when";
import type { Column } from "./types";

export interface CellReading {
  kind: "number" | "date" | "gap" | "name";
  text: string;
}

/** As many decimals as were written: 1.250,50 stays 1,250.50. */
const print = (value: number, decimals: number, prefix: string, suffix: string, lang: string) =>
  `${value < 0 ? "\u2212" : ""}${prefix}${Math.abs(value).toLocaleString(lang, { minimumFractionDigits: Math.min(6, decimals), maximumFractionDigits: 6 })}${suffix}`;

/** One cell of a table that has been read. A cell that does not fit its column stays as it is. */
export function printCell(col: Column, row: number, lang: string): string {
  const value = col.num[row];
  const time = col.time[row];
  if (col.type === "number" && value !== null) return print(value, col.decimals, col.prefix, col.suffix, lang);
  return col.type === "date" && time !== null ? dateText(time) : col.raw[row];
}

/** What the table makes of one cell when nothing else is known about its column. */
export function readCell(raw: string, lang: string): CellReading {
  const text = raw.trim();
  if (isBlank(text)) return { kind: "gap", text: t("a gap") };
  const home = homeOf();
  const number = parseNumber(text, readNotation([[text]], home?.style).style);
  if (number) return { kind: "number", text: print(number.value, number.decimals, number.prefix, number.suffix, lang) };
  const time = parseDate(text, readDateOrder([text], home?.order ?? "dmy").order);
  return time === null ? { kind: "name", text: t("a name") } : { kind: "date", text: dateText(time) };
}
