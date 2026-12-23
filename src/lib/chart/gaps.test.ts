import { describe, expect, it } from "vitest";
import { gridOf, stepsOf } from "./gaps";

const grid = (...days: string[]) => gridOf(days.map((day) => Date.parse(`${day}T00:00:00Z`)));
const day = (time: number | undefined) => new Date(time ?? 0).toISOString().slice(0, 10);

describe("dates on even steps", () => {
  it("leave a place for a month that is missing", () => {
    const months = grid("2025-01-01", "2025-02-01", "2025-04-01", "2025-05-01");
    expect(months?.at).toEqual([0, 1, 3, 4]);
    expect(day(months?.time(2))).toBe("2025-03-01");
    const ends = grid("2025-01-31", "2025-02-28", "2025-04-30", "2025-05-31");
    expect(ends?.at).toEqual([0, 1, 3, 4]);
    expect(day(ends?.time(2))).toBe("2025-03-31");
    expect(grid("2024-01-01", "2024-04-01", "2024-10-01")?.at).toEqual([0, 1, 3]);
  });

  it("go from Friday to Monday where nobody works at the weekend", () => {
    // 7 March 2025 was a Friday. Tuesday the 11th is missing.
    const week = grid("2025-03-05", "2025-03-06", "2025-03-07", "2025-03-10", "2025-03-12");
    expect(week?.at).toEqual([0, 1, 2, 3, 5]);
    expect(day(week?.time(4))).toBe("2025-03-11");
  });

  it("are given up when dates come back or most places would be empty", () => {
    expect(grid("2025-04-01", "2025-06-01", "2025-05-01")).toBeNull();
    expect(grid("2020-01-01", "2020-01-02", "2025-01-01")).toBeNull();
  });
});

it("months, weekdays and years that are only words have gaps as well", () => {
  expect(stepsOf(["Jan", "Feb", "Apr"])).toEqual([0, 1, 3]);
  expect(stepsOf(["Nov", "Dec", "Jan"])).toEqual([0, 1, 2]);
  expect(stepsOf(["Mon", "Tue", "Thu"])).toEqual([0, 1, 3]);
  expect(stepsOf(["2019", "2020", "2022"])).toEqual([0, 1, 3]);
  expect(stepsOf(["Tea", "Cake", "Jam"])).toBeNull();
  expect(stepsOf(["Jan", "Mar", "Feb"])).toBeNull();
});
