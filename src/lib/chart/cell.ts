import { t } from "@/i18n";
import { dateText } from "./dates";
import { detectNumberStyle, isBlank, parseDate, parseNumber } from "./parse";

export interface CellReading {
  kind: "number" | "date" | "gap" | "name";
  text: string;
}

/** What the table makes of one cell when nothing else is known about its column. */
export function readCell(raw: string, lang: string): CellReading {
  const text = raw.trim();
  if (isBlank(text)) return { kind: "gap", text: t("a gap") };
  const number = parseNumber(text, detectNumberStyle([[text]]));
  if (number) {
    const { value, prefix, suffix } = number;
    return { kind: "number", text: `${value < 0 ? "\u2212" : ""}${prefix}${Math.abs(value).toLocaleString(lang, { maximumFractionDigits: 6 })}${suffix}` };
  }
  const time = parseDate(text, "dmy");
  return time === null ? { kind: "name", text: t("a name") } : { kind: "date", text: dateText(time) };
}
