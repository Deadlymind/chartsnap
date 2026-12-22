import { locale } from "@/i18n";

interface Calendar {
  /** As they are written in a sentence: "March". */
  long: string[];
  /** Everything that counts as the same name, in lower case: "march", "mar". */
  names: Set<string>[];
}

let madeFor = "";
let calendars: { months: Calendar[]; days: Calendar[] } = { months: [], days: [] };

const plain = (text: string) => text.toLowerCase().replace(/\.$/, "");

/** Months and weekdays in English and in the language of the page, in their order. */
function known(): typeof calendars {
  if (madeFor === locale()) return calendars;
  madeFor = locale();
  const make = (lang: string, part: "month" | "weekday"): Calendar => {
    const count = part === "month" ? 12 : 7;
    // 1 January 2024 was a Monday.
    const time = (i: number) => (part === "month" ? Date.UTC(2024, i, 1) : Date.UTC(2024, 0, 1 + i));
    const print = (tag: string, i: number, width: "long" | "short") => new Date(time(i)).toLocaleDateString(tag, { [part]: width, timeZone: "UTC" });
    const long = Array.from({ length: count }, (_, i) => print(lang, i, "long"));
    const tags = lang === "en" ? ["en-GB", "en-US"] : [lang];
    return { long, names: long.map((name, i) => new Set([plain(name), ...tags.map((tag) => plain(print(tag, i, "short")))])) };
  };
  const langs = [...new Set(["en", locale()])];
  calendars = { months: langs.map((lang) => make(lang, "month")), days: langs.map((lang) => make(lang, "weekday")) };
  return calendars;
}

/** The place of an English month in the year, short or in full, or -1. */
export const englishMonth = (word: string) => known().months[0].names.findIndex((names) => names.has(plain(word)));

function placesIn(calendar: Calendar, labels: string[]): number[] | null {
  const places = labels.map((label) => calendar.names.findIndex((names) => names.has(label)));
  return places.includes(-1) ? null : places;
}

/** True when every label is a weekday. */
export const areWeekdays = (labels: string[]) => labels.length > 0 && known().days.some((days) => placesIn(days, labels.map(plain)) !== null);

/** True when every label is a time of day: 08:00, 9 am. */
export const areClockTimes = (labels: string[]) => labels.length > 0 && labels.every((label) => /^\s*\d{1,2}(?:[:.h]\d{2}(?:\s*[ap]\.?m\.?)?|\s*[ap]\.?m\.?)\s*$/i.test(label));

/** True when text labels carry their own order: Jan, Feb, Mar or Week 1, Week 2 or 18–24, 25–34. */
export function labelsInOrder(labels: string[]): boolean {
  const list = labels.map((label) => plain(label.trim()));
  if (list.length < 3 || list.some((label) => label === "")) return false;
  for (const calendar of [...known().months, ...known().days]) {
    const places = placesIn(calendar, list);
    if (places) return places.slice(1).every((at, k) => at === (places[k] + 1) % calendar.long.length);
  }
  const parts = list.map((label) => /^(\D*)(\d+)(.*)$/.exec(label));
  if (parts.some((part) => part === null)) return false;
  const rising = parts.slice(1).every((part, k) => Number(part?.[2]) > Number(parts[k]?.[2]));
  const alike = parts.every((part) => part?.[1] === parts[0]?.[1]);
  // "Week 1, Week 2" share their words. "18–24, 25–34, 65+" start with the number.
  if (rising && (alike || parts.every((part) => (part?.[1] ?? "").length <= 2))) return true;
  // "Q3 2024, Q4 2024, Q1 2025": the year counts first.
  const quarters = list.map((label) => /^(\D{0,3})(\d{1,2})\D+((?:19|20)\d\d)$/.exec(label));
  if (quarters.some((part) => part === null)) return false;
  const time = quarters.map((part) => Number(part?.[3]) * 100 + Number(part?.[2]));
  return time.slice(1).every((v, k) => v > time[k]);
}

/**
 * "Mar" is fine on an axis, but a headline says "March", and says it in the language of the page.
 * The labels decide together: "Jan" among Ada and Chidi is a person, and "mar" among lun and mer is a Tuesday.
 */
export function spellAll(labels: string[]): string[] {
  const words = labels.map((label) => /^(\p{L}{2,12})\.?(?=$|\s+\d)/u.exec(label.trim()));
  let best: { places: number[]; long: string[]; hits: number } | null = null;
  for (const calendars of [known().months, known().days]) {
    for (const calendar of calendars) {
      const places = words.map((word) => (word ? calendar.names.findIndex((names) => names.has(plain(word[1]))) : -1));
      const hits = places.filter((at) => at >= 0).length;
      if (hits > (best?.hits ?? 0)) best = { places, long: calendars[calendars.length - 1].long, hits };
    }
  }
  const filled = labels.filter((label) => label.trim() !== "").length;
  if (!best || best.hits < filled * 0.6) return labels;
  const { places, long } = best;
  return labels.map((label, i) => (places[i] < 0 ? label : long[places[i]] + label.trim().slice(words[i]?.[0].length)));
}

const TIMES = /^(?:before|after|then|now|start|end|last|this|previous|current|old|new)\b/i;

/** Two columns that measure the same thing at two times: "Revenue 2024" and "Revenue 2025", or "Before" and "After". */
export function sameThingTwice(a: string, b: string): boolean {
  if (TIMES.test(a) && TIMES.test(b)) return true;
  const digits = /\d+/g;
  if (a !== b && digits.test(a) && a.replace(/\d+/g, "#") === b.replace(/\d+/g, "#")) return true;
  const pair = [plain(a.trim()), plain(b.trim())];
  return known().months.some((months) => placesIn(months, pair) !== null);
}
