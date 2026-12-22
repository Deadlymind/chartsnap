import { locale, t } from "@/i18n";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

type Unit = "minute" | "hour" | "day" | "month" | "year";
const STEPS: [unit: Unit, every: number, ms: number][] = [
  ["minute", 1, MINUTE],
  ["minute", 5, 5 * MINUTE],
  ["minute", 15, 15 * MINUTE],
  ["minute", 30, 30 * MINUTE],
  ["hour", 1, HOUR],
  ["hour", 3, 3 * HOUR],
  ["hour", 6, 6 * HOUR],
  ["hour", 12, 12 * HOUR],
  ["day", 1, DAY],
  ["day", 2, 2 * DAY],
  ["day", 7, 7 * DAY],
  ["day", 14, 14 * DAY],
  ["month", 1, 30.4 * DAY],
  ["month", 3, 91.3 * DAY],
  ["month", 6, 182.6 * DAY],
  ...[1, 2, 5, 10, 20, 50, 100, 200, 500].map((n): [Unit, number, number] => ["year", n, n * 365.25 * DAY]),
];

const CLOCK = { hour: "2-digit", minute: "2-digit" } as const;
const SHAPES = {
  minute: CLOCK,
  hour: CLOCK,
  day: { day: "numeric", month: "short" },
  month: { month: "short", year: "numeric" },
  year: { year: "numeric" },
  date: { day: "numeric", month: "short", year: "numeric" },
  moment: { day: "numeric", month: "short", year: "numeric", ...CLOCK },
} satisfies Record<string, Intl.DateTimeFormatOptions>;
type Shape = keyof typeof SHAPES;
export type When = "in" | "on" | "at";

/** A format is slow to make and quick to use, and a chart may print thousands of dates: one for each language and shape. */
const formats = new Map<string, Intl.DateTimeFormat>();

/** British order in English, the local one everywhere else. In a sentence the months are written out. */
function printDate(time: number, shape: Shape, said = false): string {
  const place = locale() === "en" ? "en-GB" : locale();
  const key = `${place} ${shape} ${said}`;
  let format = formats.get(key);
  if (!format) {
    const parts: Intl.DateTimeFormatOptions = SHAPES[shape];
    formats.set(key, (format = new Intl.DateTimeFormat(place, { ...parts, ...(said && parts.month ? { month: "long" } : {}), timeZone: "UTC" })));
  }
  return format.format(time);
}

/** Ticks on whole years, months, days or hours, never on equal fractions of the span. */
export function dateTicks(min: number, max: number, count: number): { ticks: number[]; text: (time: number) => string } {
  const span = Math.max(max - min, MINUTE);
  const start = Math.max(0, STEPS.findIndex(([, , ms]) => span / ms <= Math.max(1, count)));
  // A step can miss the data entirely (one year, seen from March to October), so go finer until two ticks fit.
  for (let at = start; at >= 0; at--) {
    const [unit, every, ms] = STEPS[at];
    const ticks: number[] = [];
    if (unit === "year" || unit === "month") {
      const months = unit === "year" ? every * 12 : every;
      const first = new Date(min);
      const from = Math.ceil((first.getUTCFullYear() * 12 + first.getUTCMonth()) / months) * months;
      for (let m = from; ticks.length < 40; m += months) {
        const time = Date.UTC(Math.floor(m / 12), ((m % 12) + 12) % 12, 1);
        if (time > max) break;
        if (time >= min) ticks.push(time);
      }
    } else {
      // Weeks start on a Monday: 1 January 1970 was a Thursday.
      const shift = unit === "day" && every % 7 === 0 ? 4 * DAY : 0;
      for (let time = Math.ceil((min - shift) / ms) * ms + shift; time <= max && ticks.length < 40; time += ms) ticks.push(time);
    }
    if (ticks.length >= 2 || at === 0) return { ticks: ticks.length > 0 ? ticks : [min], text: (time) => printDate(time, unit) };
  }
  return { ticks: [min, max], text: (time) => printDate(time, "day") };
}

/** One date in full, for tooltips and sentences. */
export const dateText = (time: number): string => printDate(time, time % DAY === 0 ? "date" : "moment");

/** A date written in figures only, the way databases and spreadsheets hand it over: 2025-03-01. */
export const inFigures = (raw: string) => /^\d[\d\s./:TZ+-]*$/.test(raw.trim());

/** The shortest way to print these dates that still tells them apart. */
function shapeOf(times: number[]): Shape {
  const dates = times.map((time) => new Date(time));
  const alike = (part: (date: Date) => number) => dates.every((date) => part(date) === part(dates[0]));
  if (times.some((time) => time % DAY !== 0)) return alike((date) => Math.floor(date.getTime() / DAY)) ? "hour" : "moment";
  if (times.length > 1 && dates.every((date) => date.getUTCDate() === 1)) return dates.every((date) => date.getUTCMonth() === 0) ? "year" : "month";
  return alike((date) => date.getUTCFullYear()) ? "day" : "date";
}

/**
 * Dates in figures are for tables. A chart prints them as people say them: Mar 2025, or 6 Jan 2025
 * and from then on 7 Jan. Dates with words in them stay as they were written.
 * "axis" names the year once, "sentence" leaves it out and spells the month, "full" repeats it.
 */
export function dateNames(raw: string[], times: (number | null)[], manner: "axis" | "sentence" | "full" = "axis"): string[] {
  const known = times.filter((time): time is number => time !== null);
  if (known.length === 0 || raw.some((text, i) => times[i] !== null && !inFigures(text))) return raw;
  const usual = shapeOf(known);
  const full = usual === "day" ? "date" : usual === "hour" ? "moment" : usual;
  let first = manner === "axis";
  return raw.map((text, i) => {
    const time = times[i];
    if (time === null) return text;
    const shape = first || manner === "full" ? full : usual;
    first = false;
    return printDate(time, shape, manner === "sentence");
  });
}

/** Things happen in March and in 2025, on 6 January, and at 14:00. */
export function whenOf(raw: string[], times: number[]): When {
  const shape = shapeOf(times);
  const figures = raw.every(inFigures);
  if (shape === "hour" && figures) return "at";
  // "Mar 2025" and "Q1 2025" name a stretch, "1 Mar 2025" a day, although all start at the same moment.
  if (shape === "month" || shape === "year") return !figures && raw.some((text) => /(?:^|\D)0?1(?:st)?(?=\D|$)/.test(text.replace(/Q[1-4]/i, ""))) ? "on" : "in";
  return "on";
}

/** The usual distance between dates, for "3.2 more a month". */
export function rhythm(times: number[]): { ms: number; per: (change: string) => string } {
  const gaps = times.slice(1).map((time, i) => time - times[i]).filter((gap) => gap > 0).sort((a, b) => a - b);
  const gap = gaps[Math.floor(gaps.length / 2)] ?? DAY;
  if (gap >= 300 * DAY) return { ms: 365.25 * DAY, per: (change) => t("{change} a year", { change }) };
  if (gap >= 27 * DAY) return { ms: 30.4375 * DAY, per: (change) => t("{change} a month", { change }) };
  if (gap >= 6.5 * DAY) return { ms: 7 * DAY, per: (change) => t("{change} a week", { change }) };
  if (gap >= 0.9 * DAY) return { ms: DAY, per: (change) => t("{change} a day", { change }) };
  return { ms: HOUR, per: (change) => t("{change} an hour", { change }) };
}
