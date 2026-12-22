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

/** British order in English, the local one everywhere else. */
const place = () => (locale() === "en" ? "en-GB" : locale());

function printDate(time: number, unit: Unit): string {
  const options: Intl.DateTimeFormatOptions =
    unit === "year"
      ? { year: "numeric" }
      : unit === "month"
        ? { month: "short", year: "numeric" }
        : unit === "day"
          ? { day: "numeric", month: "short" }
          : { hour: "2-digit", minute: "2-digit" };
  return new Date(time).toLocaleString(place(), { ...options, timeZone: "UTC" });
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
export function dateText(time: number): string {
  const whole = time % DAY === 0;
  return new Date(time).toLocaleString(place(), { day: "numeric", month: "short", year: "numeric", ...(whole ? {} : { hour: "2-digit", minute: "2-digit" }), timeZone: "UTC" });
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
