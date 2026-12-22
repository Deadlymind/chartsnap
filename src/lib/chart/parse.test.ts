import { describe, expect, it } from "vitest";
import { MAX_COLS, MAX_ROWS, buildDataset, columnLetter, datasetToCsv, detectDelimiter, detectHeader, importGrid, parseDate, parseDelimited, parseNumber, suggestMapping, trimGrid } from "./parse";
import type { DataState, RowFilter } from "./types";

const table = (text: string, patch: Partial<DataState> = {}) => buildDataset({ ...importGrid(parseDelimited(text)), ...patch });
const value = (text: string, style: "dot" | "comma" = "dot") => parseNumber(text, style)?.value ?? null;
const day = (text: string, order: "dmy" | "mdy" = "dmy") => {
  const time = parseDate(text, order);
  return time === null ? null : new Date(time).toISOString().slice(0, 10);
};

describe("splitting text into cells", () => {
  it("finds the delimiter", () => {
    expect(detectDelimiter("a\tb\n1\t2")).toBe("\t");
    expect(detectDelimiter("Ort;Umsatz\nOslo;1.250,50")).toBe(";");
    expect(detectDelimiter("a,b,c\n1,2,3")).toBe(",");
    expect(detectDelimiter("a|b\n1|2")).toBe("|");
  });

  it("keeps one column of numbers with thousands separators together", () => {
    expect(parseDelimited("Sales\n1,200\n34,500")).toEqual([["Sales"], ["1,200"], ["34,500"]]);
  });

  it("reads quotes, doubled quotes and line breaks inside quotes", () => {
    expect(parseDelimited('Name,Note\r\n"Park, Ada","said ""hello""\nand left"\r\n')).toEqual([
      ["Name", "Note"],
      ["Park, Ada", 'said "hello"\nand left'],
    ]);
  });

  it("drops the byte order mark, empty rows and empty columns at the end", () => {
    expect(parseDelimited("\uFEFFa,b,\n\n1,2,\n,,\n")).toEqual([["a", "b"], ["1", "2"]]);
  });

  it("says how much it had to leave out", () => {
    const rows = Array.from({ length: MAX_ROWS + 41 }, (_, i) => Array.from({ length: MAX_COLS + 3 }, (_, c) => String(i + c)));
    const cut = trimGrid(rows);
    expect(cut.rows).toHaveLength(MAX_ROWS + 1);
    expect(cut.rows[0]).toHaveLength(MAX_COLS);
    expect([cut.total, cut.wide]).toEqual([MAX_ROWS + 41, MAX_COLS + 3]);
  });
});

describe("reading numbers", () => {
  it("understands signs, currencies, percent and short forms", () => {
    expect(["1,234.5", "$12,400", "-7", "\u22127", "(1,200)", "45%", "1.2k", "4.1M", "€ 20", "20 €", "CHF 12.50", "1 234", "$ -"].map((text) => value(text))).toEqual([1234.5, 12400, -7, -7, -1200, 45, 1200, 4100000, 20, 20, 12.5, 1234, 0]);
    expect(parseNumber("$12,400", "dot")).toMatchObject({ prefix: "$", suffix: "" });
    expect(parseNumber("45%", "dot")).toMatchObject({ suffix: "%" });
  });

  it("understands decimal commas", () => {
    expect(value("1.250,50", "comma")).toBe(1250.5);
    expect(value("0,75", "comma")).toBe(0.75);
    expect(value("1.250", "comma")).toBe(1250);
    expect(value("1.250", "dot")).toBe(1.25);
  });

  it("leaves codes, dates and words alone", () => {
    for (const text of ["INV-1001", "SKU 12", "10 MAY", "3 MON", "JAN 2024", "12-04", "1.2.3", "v2", "", "n/a"]) expect(value(text), text).toBeNull();
  });
});

describe("reading dates", () => {
  it("reads the usual ways of writing one", () => {
    expect(["2025-03-14", "14/03/2025", "14.03.25", "14 March 2025", "March 14, 2025", "Mar 2025", "2025 Mar", "Q3 2025", "2025-Q3"].map((text) => day(text))).toEqual(["2025-03-14", "2025-03-14", "2025-03-14", "2025-03-14", "2025-03-14", "2025-03-01", "2025-03-01", "2025-07-01", "2025-07-01"]);
    expect(day("03/14/2025", "mdy")).toBe("2025-03-14");
  });

  it("refuses days that do not exist", () => {
    expect(day("31/02/2025")).toBeNull();
    expect(day("2025-13-01")).toBeNull();
  });

  it("settles which number is the day from the whole column", () => {
    expect(table("When,Seen\n03/04/2025,1\n25/04/2025,2").dateOrder[0]).toBe("dmy");
    expect(table("When,Seen\n03/04/2025,1\n04/25/2025,2").dateOrder[0]).toBe("mdy");
  });
});

describe("finding the header", () => {
  it("knows labels, years above labels and plain numbers apart", () => {
    expect(detectHeader([["City", "Sales"], ["Oslo", "3"]])).toBe(true);
    expect(detectHeader([["Region", "2023", "2024"], ["North", "3", "4"]])).toBe(true);
    expect(detectHeader([["", "2023", "2024"], ["North", "3", "4"]])).toBe(true);
    expect(detectHeader([["1", "2"], ["3", "4"]])).toBe(false);
  });
});

describe("the table as columns", () => {
  const birds = "Bird,Seen,First seen\nWren,12,2025-04-02\nHeron,3,2025-01-19\nRobin,27,2025-02-11\nOwl,,2025-03-30";

  it("finds out what each column holds", () => {
    const ds = table(birds);
    expect(ds.columns.map((column) => column.type)).toEqual(["text", "number", "date"]);
    expect(ds.columns[1].num).toEqual([12, 3, 27, null]);
  });

  it("remembers where a row stands after sorting and filtering", () => {
    const only: RowFilter = { id: "f", col: 1, op: "gte", value: "10" };
    const ds = table(birds, { sort: { col: 1, dir: "desc" }, filters: [only] });
    expect(ds.columns[0].raw).toEqual(["Robin", "Wren"]);
    expect(ds.at).toEqual([3, 1]);
    expect([ds.rowCount, ds.totalRows]).toEqual([2, 4]);
  });

  it("puts empty cells last in both directions", () => {
    for (const dir of ["asc", "desc"] as const) expect(table(birds, { sort: { col: 1, dir } }).columns[0].raw.at(-1)).toBe("Owl");
  });

  it("filters words, numbers, dates and gaps", () => {
    const names = (op: RowFilter["op"], col: number, wanted: string) => table(birds, { filters: [{ id: "f", col, op, value: wanted }] }).columns[0].raw.join(" ");
    expect(names("contains", 0, "R")).toBe("Wren Heron Robin");
    expect(names("notContains", 0, "e")).toBe("Robin Owl");
    expect(names("lt", 1, "12")).toBe("Heron");
    expect(names("gt", 2, "2025-03-01")).toBe("Wren Owl");
    expect(names("empty", 1, "")).toBe("Owl");
    expect(names("notEmpty", 1, "")).toBe("Wren Heron Robin");
    expect(names("eq", 1, "27")).toBe("Robin");
    expect(names("neq", 0, "owl")).toBe("Wren Heron Robin");
  });

  it("notices decimal commas", () => {
    const ds = table("Ort;Umsatz\nOslo;1.250,50\nBergen;980,25");
    expect(ds.decimal).toBe("comma");
    expect(ds.columns[1].num).toEqual([1250.5, 980.25]);
  });

  it("starts with a chart that suits the table", () => {
    expect(suggestMapping(table(birds))).toMatchObject({ type: "column", x: 0, series: [1] });
    expect(suggestMapping(table("Day,Visits\n2025-01-01,3\n2025-01-02,4"))).toMatchObject({ type: "line", x: 0 });
    expect(suggestMapping(table("Width,Height\n3,4\n5,6"))).toMatchObject({ type: "scatter", x: 0, series: [1] });
    expect(suggestMapping(table("Year,Boats\n2023,4\n2024,6"))).toMatchObject({ type: "line", x: 0, series: [1] });
  });
});

describe("the cleaned table", () => {
  it("has plain numbers, ISO dates and quoted text, and reads back the same", () => {
    const ds = table('Name,Paid,On\n"Park, Ada","$1,200.50",14 March 2025\n"Silva ""B""",(300),1 April 2025');
    const csv = datasetToCsv(ds);
    expect(csv).toBe('Name,Paid,On\r\n"Park, Ada",1200.5,2025-03-14\r\n"Silva ""B""",-300,2025-04-01\r\n');
    const again = table(csv);
    expect(again.columns[1].num).toEqual(ds.columns[1].num);
    expect(again.columns[2].time).toEqual(ds.columns[2].time);
  });
});

it("names columns like a spreadsheet", () => {
  expect([0, 25, 26, 51, 52, 701, 702].map(columnLetter)).toEqual(["A", "Z", "AA", "AZ", "BA", "ZZ", "AAA"]);
});
