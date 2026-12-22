import { describe, expect, it } from "vitest";
import { dateNames, dateTicks, whenOf } from "./dates";

const at = (text: string) => Date.parse(`${text.replace(" ", "T")}${text.includes(":") ? ":00Z" : "T00:00:00Z"}`);
const named = (raw: string[], manner?: Parameters<typeof dateNames>[2]) => dateNames(raw, raw.map(at), manner);

describe("dates in figures", () => {
  it("are printed the way people say them", () => {
    expect(named(["2025-01-01", "2025-02-01", "2025-03-01"])).toEqual(["Jan 2025", "Feb 2025", "Mar 2025"]);
    expect(named(["2023-01-01", "2024-01-01"])).toEqual(["2023", "2024"]);
    expect(named(["2025-01-06", "2025-01-07", "2025-02-15"])).toEqual(["6 Jan 2025", "7 Jan", "15 Feb"]);
    expect(named(["2024-12-31", "2025-01-01"])).toEqual(["31 Dec 2024", "1 Jan 2025"]);
    expect(named(["2025-01-06 08:00", "2025-01-06 09:30"])[1]).toBe("09:30");
  });

  it("are written out in a sentence and complete in a tooltip", () => {
    const days = ["2025-01-06", "2025-01-07"];
    expect(named(days, "sentence")).toEqual(["6 January", "7 January"]);
    expect(named(days, "full")).toEqual(["6 Jan 2025", "7 Jan 2025"]);
  });

  it("leave names alone that have words in them, and cells without a date", () => {
    const words = ["1 Jan 2025", "1 Feb 2025"];
    expect(dateNames(words, words.map((text) => Date.parse(`${text} UTC`)))).toEqual(words);
    expect(dateNames(["2025-01-06", "later"], [at("2025-01-06"), null])).toEqual(["6 Jan 2025", "later"]);
    expect(dateNames(["Total"], [null])).toEqual(["Total"]);
  });
});

it("things happen in a month, on a day and at an hour", () => {
  const when = (...raw: string[]) => whenOf(raw, raw.map((text) => (/[a-z]/i.test(text) ? Date.parse(`${/^\d/.test(text) ? "" : "1 "}${text} UTC`) : at(text))));
  expect(when("2025-01-01", "2025-02-01")).toBe("in");
  expect(when("Jan 2025", "Feb 2025")).toBe("in");
  expect(when("1 Jan 2025", "1 Feb 2025")).toBe("on");
  expect(whenOf(["Q4 2024", "2025 Q1"], [at("2024-10-01"), at("2025-01-01")])).toBe("in");
  expect(when("2025-01-06", "2025-01-07")).toBe("on");
  expect(when("2025-01-06 08:00", "2025-01-06 09:00")).toBe("at");
  expect(when("2025-01-06 08:00", "2025-01-07 09:00")).toBe("on");
});

describe("an axis of dates", () => {
  it("stands on whole months and years", () => {
    const year = dateTicks(at("2024-01-15"), at("2025-01-15"), 6);
    expect(year.ticks.map((time) => new Date(time).getUTCDate())).toEqual(year.ticks.map(() => 1));
    expect(year.ticks.length).toBeGreaterThanOrEqual(2);
    const decade = dateTicks(at("2010-06-01"), at("2021-06-01"), 6);
    expect(decade.ticks.map(decade.text)).toEqual(["2012", "2014", "2016", "2018", "2020"]);
  });

  it("finds two places even when the span is shorter than a step", () => {
    expect(dateTicks(at("2025-03-10"), at("2025-10-20"), 1).ticks.length).toBeGreaterThanOrEqual(2);
    expect(dateTicks(at("2025-03-10"), at("2025-03-10"), 5).ticks.length).toBeGreaterThanOrEqual(1);
  });

  it("starts its weeks on a Monday", () => {
    const weeks = dateTicks(at("2025-01-01"), at("2025-02-05"), 5);
    expect(weeks.ticks.map((time) => new Date(time).getUTCDay())).toEqual(weeks.ticks.map(() => 1));
  });
});
