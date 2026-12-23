import { locale } from "@/i18n";
import type { Home, Separators } from "./chart/types";

/** The visitor's own place, as a language tag, or null on the server and in tests. */
function tagHere(): string | null {
  if (typeof window === "undefined") return null;
  const own = navigator.language || "en";
  // The browser knows the country too, as long as it speaks the language of the page.
  return locale() === "en" || own.split("-")[0] === locale() ? own : locale();
}

/** How numbers and dates are written where the visitor is. It settles what a table leaves open. */
export function homeOf(tag = tagHere()): Home | undefined {
  if (!tag) return undefined;
  try {
    const mark = new Intl.NumberFormat(tag, { minimumFractionDigits: 1 }).formatToParts(1.5).find((part) => part.type === "decimal")?.value;
    const parts = new Intl.DateTimeFormat(tag).formatToParts(0).map((part) => part.type);
    const [year, month, day] = [parts.indexOf("year"), parts.indexOf("month"), parts.indexOf("day")];
    // Where the year comes first, 03/04/2025 is a foreign date.
    return { style: mark === "," ? "comma" : "dot", order: year < month ? undefined : day < month ? "dmy" : "mdy" };
  } catch {
    return undefined;
  }
}

/** The separators that numbers get there. */
export function separatorsOf(tag = tagHere()): Separators {
  if (!tag) return "1,234.5";
  try {
    const parts = new Intl.NumberFormat(tag, { minimumFractionDigits: 1, numberingSystem: "latn" }).formatToParts(1234567.5);
    const group = parts.find((part) => part.type === "group")?.value ?? "";
    if (parts.some((part) => part.type === "decimal" && part.value === ",")) return group === "." ? "1.234,5" : "1 234,5";
    if (/['\u2019]/.test(group)) return "1\u2019234.5";
    return parts.filter((part) => part.type === "integer").length === 3 && parts.find((part) => part.type === "integer")?.value === "12" ? "12,34,567.8" : "1,234.5";
  } catch {
    return "1,234.5";
  }
}
