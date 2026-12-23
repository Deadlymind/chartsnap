import { describe, expect, it } from "vitest";
import { areDatesInFigures, areNoDates, parseDate, readDateOrder } from "./when";

const day = (text: string) => {
  const time = parseDate(text, "dmy");
  return time === null ? null : new Date(time).toISOString().slice(0, 10);
};

describe("a date", () => {
  it("may name its month in other languages than the page", () => {
    expect(["Mrz 2025", "Mai 2025", "févr. 2025", "14. März 2025", "14 de marzo de 2025", "15 марта 2025", "2025年3月14日"].map(day)).toEqual(["2025-03-01", "2025-05-01", "2025-02-01", "2025-03-14", "2025-03-14", "2025-03-15", "2025-03-14"]);
  });

  it("may be a week, a quarter or a half-year", () => {
    // The first week of 2025 began on Monday, 30 December 2024.
    expect(["2025-W01", "KW 7/2025", "1Q25", "H2 2025"].map(day)).toEqual(["2024-12-30", "2025-02-10", "2025-01-01", "2025-07-01"]);
  });

  it("exists", () => {
    expect([day("29.02.2024"), day("29.02.2025"), day("31/04/2025")]).toEqual(["2024-02-29", null, null]);
  });
});

describe("the day and the month in 01/02/2025", () => {
  it("are told apart by the other cells", () => {
    expect(readDateOrder(["01/02/2025", "13/02/2025"])).toEqual({ order: "dmy", open: null });
    expect(readDateOrder(["01/02/2025", "02/13/2025"])).toEqual({ order: "mdy", open: null });
    expect(readDateOrder(["1.2.2025", "3.4.2025"])).toEqual({ order: "dmy", open: null });
    const firsts = Array.from({ length: 12 }, (_, i) => `01/${String(i + 1).padStart(2, "0")}/2025`);
    expect(readDateOrder(firsts, "mdy")).toEqual({ order: "dmy", open: null });
  });

  it("follow the visitor's place otherwise, and stay a question", () => {
    expect(readDateOrder(["01/02/2025", "03/04/2025"], "dmy")).toEqual({ order: "dmy", open: "01/02/2025" });
    expect(readDateOrder(["01/02/2025", "03/04/2025"], "mdy")).toEqual({ order: "mdy", open: "01/02/2025" });
    // The third of March is the same day in both.
    expect(readDateOrder(["03/03/2025"], "mdy").open).toBeNull();
  });
});

describe("a column", () => {
  it("of 11.2024 and 12.2024 holds months, and one of 1.2024 and 1.2031 holds rates", () => {
    expect(areDatesInFigures(["11.2024", "12.2024", "01.2025"])).toBe(true);
    expect(areDatesInFigures(["20250314", "20250315"])).toBe(true);
    expect(areDatesInFigures(["1.2024", "1.2031", "1.2050"])).toBe(false);
    expect(areDatesInFigures(["11.2024", "10.2024", "12.2024"])).toBe(false);
  });

  it("of 2009/10 and 2010/11 holds seasons", () => {
    expect(areNoDates(["2009/10", "2010/11", "2011/12"])).toBe(true);
    expect(areNoDates(["Mar 25", "Apr 25"])).toBe(false);
    expect(areNoDates(["Mar 25", "Mar 26", "Mar 27"])).toBe(true);
  });
});
