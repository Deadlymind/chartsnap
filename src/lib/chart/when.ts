/** Dates the way people write them: 14/03/2025, 14. März 2025, Mrz 25, Q1 2025, 2025-W07 and 2025年3月. */
import { monthPlace } from "./calendar";
import { latin, remember } from "./numbers";
import type { DateOrder } from "./types";

const DAY = 86_400_000;
const fullYear = (y: string) => (y.length === 4 ? Number(y) : Number(y) + (Number(y) < 70 ? 2000 : 1900));

function utc(y: number, m: number, d: number, clock: (string | undefined)[] = []): number | null {
  const [hh, mm, ss, half] = clock;
  let hour = Number(hh ?? 0);
  if (half) hour = (hour % 12) + (/^p/i.test(half) ? 12 : 0);
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1000 || y > 9999 || hour > 23) return null;
  const time = Date.UTC(y, m - 1, d, hour, Number(mm ?? 0), Number(ss ?? 0));
  return new Date(time).getUTCDate() === d ? time : null;
}

/** The Monday of a week. The first one of a year holds its fourth of January. */
function weekOf(y: number, week: number): number | null {
  if (week < 1 || week > 53) return null;
  const fourth = Date.UTC(y, 0, 4);
  return fourth - ((new Date(fourth).getUTCDay() + 6) % 7) * DAY + (week - 1) * 7 * DAY;
}

const FIGURES = /^(\d{1,2})([/.-])(\d{1,2})[/.-](\d{2}|\d{4})(?:[ T,]+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(?:\s?([AaPp])\.?[Mm]\.?)?)?$/;
const ISO = /^(\d{4})[-/.](\d{1,2})(?:[-/.](\d{1,2}))?(?:[T ](\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;

function readDate(raw: string, order: DateOrder): number | null {
  // "Monday, March 3, 2025" is how Excel writes a long date.
  const s = latin(raw.trim()).replace(/\s+/g, " ").replace(/^\p{L}{2,}\.?(?:-\p{L}+)?, /u, "");
  if (s.length < 4 || s.length > 32 || !/\d/.test(s)) return null;
  let m: RegExpExecArray | null;
  if ((m = ISO.exec(s))) return utc(Number(m[1]), Number(m[2]), Number(m[3] ?? 1), m.slice(4));
  if ((m = FIGURES.exec(s))) {
    const [a, b] = [Number(m[1]), Number(m[3])];
    return order === "dmy" ? utc(fullYear(m[4]), b, a, m.slice(5)) : utc(fullYear(m[4]), a, b, m.slice(5));
  }
  if ((m = /^(\d{1,2})[/.]((?:19|20)\d{2})$/.exec(s))) return utc(Number(m[2]), Number(m[1]), 1);
  if ((m = /^((?:19|20)\d{2})(\d{2})(\d{2})$/.exec(s))) return utc(Number(m[1]), Number(m[2]), Number(m[3]));
  if ((m = /^(\d{4})[年년] ?(\d{1,2})[月월] ?(?:(\d{1,2})[日일])?$/.exec(s))) return utc(Number(m[1]), Number(m[2]), Number(m[3] ?? 1));
  if ((m = /^(\d{1,2})(?:st|nd|rd|th|er|\.)?[ -](?:de |of )?([\p{L}\p{M}]{2,}\.?),?[ -](?:de |del )?(\d{2}|\d{4})$/u.exec(s))) {
    const month = monthPlace(m[2]);
    return month < 0 ? null : utc(fullYear(m[3]), month + 1, Number(m[1]));
  }
  if ((m = /^([\p{L}\p{M}]{2,}\.?) (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})$/u.exec(s))) {
    const month = monthPlace(m[1]);
    return month < 0 ? null : utc(Number(m[3]), month + 1, Number(m[2]));
  }
  if ((m = /^([\p{L}\p{M}]{2,}\.?)[ \-/](?:de |of )?'?(\d{2}|\d{4})$/u.exec(s))) {
    const month = monthPlace(m[1]);
    return month < 0 ? null : utc(fullYear(m[2]), month + 1, 1);
  }
  if ((m = /^(\d{4})[ -]([\p{L}\p{M}]{2,}\.?)$/u.exec(s))) {
    const month = monthPlace(m[2]);
    return month < 0 ? null : utc(Number(m[1]), month + 1, 1);
  }
  // Q1 2025, 1Q25 and 2025-Q1, and the same for half-years.
  if ((m = /^(?:([QH])([1-4])|([1-4])([QH]))[ \-/]?'?(\d{2}|\d{4})$/i.exec(s)) || (m = /^(?:\d{4})[ \-/]?([QH])([1-4])$/i.exec(s))) {
    const months = /q/i.test(m[1] ?? m[4]) ? 3 : 6;
    const part = Number(m[2] ?? m[3]);
    return part * months > 12 ? null : utc(fullYear(m[5] ?? s.slice(0, 4)), (part - 1) * months + 1, 1);
  }
  if ((m = /^(\d{4})[ -]?(?:W|KW|CW)[ -]?(\d{1,2})$/i.exec(s))) return weekOf(Number(m[1]), Number(m[2]));
  if ((m = /^(?:W|KW|CW|Week) ?(\d{1,2})[ \-/.,]+(\d{4})$/i.exec(s))) return weekOf(Number(m[2]), Number(m[1]));
  return null;
}

const dateIn: Record<DateOrder, (raw: string) => number | null> = {
  dmy: remember((raw) => readDate(raw, "dmy")),
  mdy: remember((raw) => readDate(raw, "mdy")),
};
/** The date in a cell as UTC milliseconds, or null. */
export const parseDate = (raw: string, order: DateOrder): number | null => dateIn[order](raw);

export interface DateReading {
  order: DateOrder;
  /** A date that could be read both ways, when nothing in the column settles it. */
  open: string | null;
}

/** 03/04/2025 is ambiguous: a value above 12 in the column settles it, or the place where the table came from makes a guess. */
export function readDateOrder(cells: string[], home?: DateOrder): DateReading {
  let open: string | null = null;
  let guess: DateOrder = home ?? "mdy";
  let dotted = false;
  const [firsts, seconds] = [new Set<number>(), new Set<number>()];
  for (const cell of cells) {
    const m = FIGURES.exec(latin(cell.trim()));
    if (!m) continue;
    const [a, b] = [Number(m[1]), Number(m[3])];
    if (a > 12) return { order: "dmy", open: null };
    if (b > 12) return { order: "mdy", open: null };
    dotted ||= m[2] === ".";
    if (m[2] !== "/") guess = home ?? "dmy";
    if (a !== b) open ??= cell.trim();
    firsts.add(a);
    seconds.add(b);
  }
  // Whoever writes 5.3.2025 puts the day first.
  if (dotted) return { order: "dmy", open: null };
  // The first of every month through a whole year. Days in a row would go on after the twelfth.
  if (firsts.size === 1 && firsts.has(1) && seconds.size === 12) return { order: "dmy", open: null };
  if (seconds.size === 1 && seconds.has(1) && firsts.size === 12) return { order: "mdy", open: null };
  return { order: guess, open };
}

const SEASON = /^(\d{4})[-/\u2013](\d{2})$/;
/** 2009/10 and 2010/11 are seasons, although the first one alone could be October 2009. */
const areSeasons = (cells: string[]) => cells.length > 1 && cells.every((cell) => (Number(SEASON.exec(cell)?.[1]) + 1) % 100 === Number(SEASON.exec(cell)?.[2]));
/** "Mar 25, Mar 26, Mar 27" are days, and "Set 10, Set 12" are sizes. Only the year of a date stays the same for so long. */
function sameMonth(cells: string[]): boolean {
  const words = cells.map((cell) => /^(\p{L}{3,}\.?)[ -]'?\d{2}$/u.exec(cell)?.[1]);
  return cells.length > 1 && words.every((word) => word !== undefined && word === words[0]);
}

/** A column of cells that are dates, one by one, may still be something else as a whole. */
export const areNoDates = (cells: string[]) => areSeasons(cells) || sameMonth(cells);

/** 11.2024, 12.2024 and 20250314 could be numbers. In a row, one after the other, they are dates. */
export function areDatesInFigures(cells: string[]): boolean {
  if (cells.length < 2 || !cells.every((cell) => /^(?:\d{1,2}\.(?:19|20)\d{2}|(?:19|20)\d{6})$/.test(cell))) return false;
  const times = cells.map((cell) => parseDate(cell, "dmy"));
  if (times.includes(null)) return false;
  const way = Math.sign((times[1] as number) - (times[0] as number));
  const steady = way !== 0 && times.every((time, i) => i === 0 || Math.sign((time as number) - (times[i - 1] as number)) === way);
  // Rates such as 1.2024 and 1.2031 would all be Januaries.
  return steady && (cells[0].length === 8 || new Set(cells.map((cell) => cell.split(".")[0])).size > 1);
}
