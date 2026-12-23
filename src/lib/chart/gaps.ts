/** The even steps of dates, months, weeks and years, so that a missing one is noticed. */
import { countsTime, placesOf } from "./calendar";
import { monthsOf } from "./dates";
import { isYear } from "./rows";
import type { Column } from "./types";

const DAY = 86_400_000;
/** The largest number that divides both. */
export const divisor = (a: number, b: number): number => (b === 0 ? a : divisor(b, a % b));
const rest = (value: number, by: number) => ((value % by) + by) % by;
const middleOf = (list: number[]) => [...list].sort((a, b) => a - b)[Math.floor((list.length - 1) / 2)];
/** Places on even steps, the first at 0. */
const evenly = (far: number[]) => {
  const step = far.reduce((all, value) => divisor(value, all), 0);
  return { step, at: far.map((value) => value / step) };
};

export interface Grid {
  /** The place of each date, counted from the first. */
  at: number[];
  /** The date of a place, whether it has a row or not. */
  time: (place: number) => number;
}

/** Monday to Friday, counted without the weekends: five for every week. 1 January 1970 was a Thursday. */
const workday = (day: number) => Math.floor((day + 3) / 7) * 5 + rest(day + 3, 7);
const dayOf = (work: number) => Math.floor(work / 5) * 7 + rest(work, 5) - 3;
const lastOf = (month: number) => new Date(Date.UTC(Math.floor(month / 12), rest(month, 12) + 1, 0)).getUTCDate();

/**
 * Puts dates on even steps of months, workdays, days or hours, whichever fits them all. Null when they come back,
 * run to and fro, or lie so far apart that most of the places would be empty.
 */
export function gridOf(times: number[]): Grid | null {
  const n = times.length;
  if (n < 3) return null;
  const way = Math.sign(times[1] - times[0]);
  if (way === 0 || times.some((time, i) => i > 0 && Math.sign(time - times[i - 1]) !== way)) return null;
  const clock = rest(times[0], DAY);
  const daily = times.every((time) => rest(time, DAY) === clock);
  const monthly = monthsOf(times);

  let count = times;
  let back = (value: number) => value;
  if (monthly) {
    const day = monthly.atEnd ? 31 : new Date(times[0]).getUTCDate();
    count = monthly.months;
    back = (month) => Date.UTC(Math.floor(month / 12), rest(month, 12), Math.min(day, lastOf(month))) + clock;
  } else if (daily) {
    const days = times.map((time) => Math.floor(time / DAY));
    const usual = middleOf(days.slice(1).map((day, i) => Math.abs(day - days[i])));
    // Monday follows Friday where nobody works at the weekend.
    const work = usual === 1 && times.every((time) => new Date(time).getUTCDay() % 6 !== 0);
    count = work ? days.map(workday) : days;
    back = (value) => (work ? dayOf(value) : value) * DAY + clock;
  }
  const { step, at } = evenly(count.map((value) => Math.abs(value - count[0])));
  // Hours have their nights, and those are no gaps to fill.
  if (at[n - 1] + 1 > n * (daily ? 3 : 1.5)) return null;
  return { at, time: (place) => back(count[0] + way * place * step) };
}

/** True when the names along the axis are dates, months, weeks or years, so that a missing one can leave a gap. */
export const keepsTime = (x: Column): boolean => x.type === "date" || (x.type === "text" ? countsTime(x.keys ?? x.raw) : x.raw.length > 2 && x.raw.every(isYear));

/** The same for months, weeks and years that are only words or numbers. */
export function stepsOf(words: string[]): number[] | null {
  const years = words.length > 0 && words.every(isYear);
  if (!years && !countsTime(words)) return null;
  const places = years ? words.map((year) => Math.abs(Number(year) - Number(words[0]))) : placesOf(words);
  if (!places || places.length < 3 || places.some((place, i) => i > 0 && place <= places[i - 1])) return null;
  const { at } = evenly(places);
  return at[at.length - 1] + 1 <= at.length * 3 ? at : null;
}
