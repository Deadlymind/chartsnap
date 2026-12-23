import { locale } from "@/i18n";

interface Calendar {
  /** As they are written in a sentence: "March". */
  long: string[];
  /** Everything that counts as the same name, in lower case: "march", "mar". */
  names: Set<string>[];
}
type Part = "month" | "weekday";

/** A table may come from anywhere, whatever language the page is in. */
const LANGS = ["en", "de", "fr", "es", "it", "pt", "nl", "pl", "ru", "uk", "tr", "sv", "da", "nb", "cs", "ro", "hu", "id", "vi", "ar", "hi", "bn", "ur", "ja"];
/** What spreadsheets write and browsers do not. */
const ALSO: Record<string, [word: string, place: number][]> = { de: [["mrz", 2], ["jänner", 0], ["jän", 0]], nl: [["mrt", 2]], id: [["ags", 7]] };

const lower = (text: string) => text.toLowerCase().replace(/[.\u0970]$/, "");
/** Without accents: "fevr" is février too. */
const plain = (text: string) => lower(text).normalize("NFD").replace(/[\u0300-\u036f]/g, "");

const made = new Map<string, Calendar>();

function calendar(lang: string, part: Part): Calendar {
  const key = `${part} ${lang}`;
  const known = made.get(key);
  if (known) return known;
  const count = part === "month" ? 12 : 7;
  // 1 January 2024 was a Monday.
  const times = Array.from({ length: count }, (_, i) => (part === "month" ? Date.UTC(2024, i, 1) : Date.UTC(2024, 0, 1 + i)));
  const print = (tag: string, options: Intl.DateTimeFormatOptions) => {
    const format = new Intl.DateTimeFormat(tag, { ...options, timeZone: "UTC", numberingSystem: "latn" });
    return times.map((time) => format.formatToParts(time).find((one) => one.type === part)?.value ?? "");
  };
  const long = times.map((time) => new Date(time).toLocaleDateString(lang, { [part]: "long", timeZone: "UTC" }));
  const short = (tag: string) => times.map((time) => new Date(time).toLocaleDateString(tag, { [part]: "short", timeZone: "UTC" }));
  // "stycznia" stands beside a day where "styczeń" stands alone.
  const forms = [long, ...(lang === "en" ? ["en-GB", "en-US"] : [lang]).map(short), ...(part === "month" ? [print(lang, { day: "numeric", month: "long" })] : [])];
  const starts = long.map((name) => plain(name).slice(0, 3));
  const names = times.map((_, i) => {
    const all = forms.map((form) => form[i]).filter((name) => /\p{L}/u.test(name));
    if (starts[i].length === 3 && /\p{L}{3}/u.test(starts[i]) && starts.indexOf(starts[i]) === starts.lastIndexOf(starts[i])) all.push(starts[i]);
    for (const [word, place] of (part === "month" && ALSO[lang]) || []) if (place === i) all.push(word);
    return new Set(all.map(plain));
  });
  const fresh = { long, names };
  made.set(key, fresh);
  return fresh;
}

/** English and the language of the page, and with `everywhere` the others after them. */
const calendars = (part: Part, everywhere = false) => [...new Set(["en", locale(), ...(everywhere ? LANGS : [])])].map((lang) => calendar(lang, part));

const months = new Map<string, number>();
/** The place of a month in the year, in any of the languages, short or in full, or -1. */
export function monthPlace(word: string): number {
  if (months.size === 0) {
    for (const { names } of LANGS.map((lang) => calendar(lang, "month"))) {
      names.forEach((all, i) => all.forEach((name) => !months.has(name) && months.set(name, i)));
    }
  }
  return months.get(plain(word)) ?? -1;
}

/** The place of an English month in the year, short or in full, or -1. */
export const englishMonth = (word: string) => calendar("en", "month").names.findIndex((names) => names.has(plain(word)));

function placesIn(one: Calendar, labels: string[]): number[] | null {
  const places: number[] = [];
  for (const label of labels) {
    const place = one.names.findIndex((names) => names.has(label));
    if (place < 0) return null;
    places.push(place);
  }
  return places;
}

/** True when every label is a weekday. */
export const areWeekdays = (labels: string[]) => labels.length > 0 && calendars("weekday", true).some((days) => placesIn(days, labels.map(plain)) !== null);

/** True when every label is a time of day: 08:00, 9 am. */
export const areClockTimes = (labels: string[]) => labels.length > 0 && labels.every((label) => /^\s*\d{1,2}(?:[:.h]\d{2}(?:\s*[ap]\.?m\.?)?|\s*[ap]\.?m\.?)\s*$/i.test(label));

/**
 * Where labels stand in their own order, or null when they have none: Jan, Feb, Apr are 0, 1 and 3,
 * Week 1, Week 2 are 0 and 1, and 18–24, 25–34, 65+ simply follow each other.
 */
export function placesOf(labels: string[]): number[] | null {
  const list = labels.map((label) => plain(label.trim()));
  if (list.length < 3 || list.some((label) => label === "")) return null;
  for (const part of ["month", "weekday"] as const) {
    for (const one of calendars(part, true)) {
      const places = placesIn(one, list);
      if (!places) continue;
      const round = one.long.length;
      // Names may be left out on the way, but the year or the week only starts again after its end.
      if (!places.every((at, k) => k === 0 || at > places[k - 1] || (at === 0 && places[k - 1] === round - 1))) return null;
      let turns = 0;
      return places.map((at, k) => (k > 0 && at < places[k - 1] ? ++turns : turns) * round + at - places[0]);
    }
  }
  const parts = list.map((label) => /^(\D*)(\d+)(.*)$/.exec(label));
  if (parts.some((part) => part === null)) return null;
  const numbers = parts.map((part) => Number(part?.[2]));
  const rising = (values: number[]) => values.every((v, k) => k === 0 || v > values[k - 1]);
  const alike = parts.every((part) => part?.[1] === parts[0]?.[1]);
  // "Week 1, Week 2" share their words. "18–24, 25–34, 65+" start with the number.
  if (rising(numbers) && alike) return parts.every((part) => part?.[3] === parts[0]?.[3]) ? numbers.map((v) => v - numbers[0]) : numbers.map((_, k) => k);
  if (rising(numbers) && parts.every((part) => (part?.[1] ?? "").length <= 2)) return numbers.map((_, k) => k);
  // "Q3 2024, Q4 2024, Q1 2025": the year counts first.
  const quarters = list.map((label) => /^(\D{0,3})(\d{1,2})\D+((?:19|20)\d\d)$/.exec(label));
  if (quarters.some((part) => part === null)) return null;
  return rising(quarters.map((part) => Number(part?.[3]) * 100 + Number(part?.[2]))) ? numbers.map((_, k) => k) : null;
}

let counted: Set<string> | null = null;
/** "Week", "Day" and their like, in every language. */
function timeWords(): Set<string> {
  if (counted) return counted;
  counted = new Set(["q", "w", "wk", "kw", "cw"]);
  for (const lang of [...LANGS, "ko", "zh"]) {
    try {
      const names = new Intl.DisplayNames(lang, { type: "dateTimeField" });
      for (const field of ["year", "quarter", "month", "weekOfYear", "day", "hour"]) counted.add(plain(names.of(field) ?? ""));
    } catch {
      // A browser that cannot name them only misses a few empty places.
    }
  }
  counted.delete("");
  return counted;
}

/** True for months, weekdays, and "Week 3" or "Day 12". A missing week leaves a gap, and a missing "Shop 3" does not. */
export function countsTime(labels: string[]): boolean {
  if (labels.length === 0) return false;
  const list = labels.map((label) => plain(label.trim()));
  const part = /^(\D*)\d+(\D*)$/.exec(list[0]);
  if (!part) return (["month", "weekday"] as const).some((one) => calendars(one, true).some((all) => placesIn(all, list) !== null));
  return [part[1], part[2]].some((word) => timeWords().has(word.replace(/[^\p{L}\p{M}]/gu, "")));
}

/** True when text labels carry their own order: Jan, Feb, Mar or Week 1, Week 2 or 18–24, 25–34. */
export const labelsInOrder = (labels: string[]): boolean => placesOf(labels) !== null;

/**
 * "Mar" is fine on an axis, but a headline says "March", and says it in the language of the page.
 * The labels decide together: "Jan" among Ada and Chidi is a person, and "mar" among lun and mer is a Tuesday.
 */
export function spellAll(labels: string[]): string[] {
  const words = labels.map((label) => /^(\p{L}{2,12})\.?(?=$|\s+\d)/u.exec(label.trim()));
  let best: { places: number[]; long: string[]; hits: number } | null = null;
  for (const all of [calendars("month"), calendars("weekday")]) {
    for (const one of all) {
      const places = words.map((word) => (word ? one.names.findIndex((names) => names.has(plain(word[1]))) : -1));
      const hits = places.filter((at) => at >= 0).length;
      if (hits > (best?.hits ?? 0)) best = { places, long: all[all.length - 1].long, hits };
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
  return calendars("month", true).some((one) => placesIn(one, pair) !== null);
}
