import { describe, expect, it } from "vitest";
import { detectDelimiter, parseDelimited, tableOf } from "./parse";
import { arrive } from "./tidy";

const come = (text: string) => arrive(tableOf(text));
const numbers = (text: string) => {
  const { ds, mapping } = come(text);
  return mapping.series.map((col) => ds.columns[col].num);
};

describe("a table from an office", () => {
  it("gives its title and its source to the chart", () => {
    const { data, title, source } = come("Visitors to the harbour, 2025\n\nMonth\tVisitors\nJan\t310\nFeb\t295\nMar\t340\nSource: Harbour office");
    expect(data.cells).toEqual([["Month", "Visitors"], ["Jan", "310"], ["Feb", "295"], ["Mar", "340"]]);
    expect([title, source]).toEqual(["Visitors to the harbour, 2025", "Source: Harbour office"]);
  });

  it("counts nothing twice when a row adds up the others", () => {
    const { ds, data, said } = come("Item\tMarch\nTea\t10\nCoffee\t20\nCake\t15\nTotal\t45");
    expect(ds.columns[1].num).toEqual([10, 20, 15]);
    // The row stays in the table, and a filter says why it is not on the chart.
    expect(data.cells).toHaveLength(5);
    expect(data.filters).toEqual([expect.objectContaining({ col: 0, op: "neq", value: "Total" })]);
    expect(said).toEqual(["The row “Total” adds up the others, so a filter leaves it out."]);
  });

  it("keeps a row that is only called a total", () => {
    const { ds, said } = come("Item\tMarch\nTea\t10\nCoffee\t20\nTotal\t99");
    expect(ds.columns[1].num).toEqual([10, 20, 99]);
    expect(said).toEqual([]);
  });

  it("plots neither the sum of the other columns nor a year nor a number of the row", () => {
    expect(numbers("Region\tQ1\tQ2\tTotal\nNorth\t10\t20\t30\nSouth\t5\t7\t12\nEast\t1\t2\t3")).toEqual([[10, 5, 1], [20, 7, 2]]);
    expect(numbers("Year\tMonth\tVisits\n2024\tJan\t100\n2024\tFeb\t110\n2024\tMar\t95")).toEqual([[100, 110, 95]]);
    expect(numbers("ID\tCity\tSales\n101\tOslo\t3\n107\tRome\t5")).toEqual([[3, 5]]);
    expect(numbers("City\tRank\tSales\nOslo\t2\t3\nRome\t1\t5\nKyiv\t3\t1")).toEqual([[3, 5, 1]]);
    expect(come("Region\tQ1\tQ2\tTotal\nNorth\t10\t20\t30\nSouth\t5\t7\t12\nEast\t1\t2\t3").said).toEqual(["The column “Total” is not plotted. Tick it under Chart if you need it."]);
  });

  it("plots the answers Yes and No, and a price index", () => {
    expect(numbers("Day\tYes\tNo\nMon\t97\t3\nTue\t50\t50")).toEqual([[97, 50], [3, 50]]);
    expect(numbers("Month\tIndex\tSales\nJan\t103.2\t3\nFeb\t104.1\t5")).toEqual([[103.2, 104.1], [3, 5]]);
  });

  it("says that only eight of twelve columns are plotted", () => {
    const line = (name: string, from: number) => [name, ...Array.from({ length: 12 }, (_, i) => String(from + i * 2))].join("\t");
    const { mapping, said } = come([["Region", ..."ABCDEFGHIJKL"].join("\t"), line("North", 3), line("South", 10)].join("\n"));
    expect(mapping.series).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(said).toEqual(["The first 8 of 12 number columns are plotted. Tick others under Chart."]);
  });

  it("is sorted by date when the latest one comes first", () => {
    const { ds, said } = come("Month\tVisits\nApr 2025\t40\nMar 2025\t30\nFeb 2025\t20\nJan 2025\t10");
    expect(ds.columns[1].num).toEqual([10, 20, 30, 40]);
    expect(said).toEqual(["The latest date came first, so the rows are sorted by date."]);
  });

  it("joins two rows of headers", () => {
    expect(come("\t2024\t\t2025\t\nRegion\tQ1\tQ2\tQ1\tQ2\nNorth\t1\t2\t3\t4\nSouth\t5\t6\t7\t8").data.cells[0]).toEqual(["Region", "2024 Q1", "2024 Q2", "2025 Q1", "2025 Q2"]);
  });

  it("leaves a word among its numbers empty, and remembers it", () => {
    const { ds } = come("Day\tVisits\nMon\t10\nTue\tclosed\nWed\t30\nThu\t40");
    expect(ds.columns[1]).toMatchObject({ type: "number", num: [10, null, 30, 40] });
    expect(ds.unread).toEqual([{ col: 1, row: 1, text: "closed" }]);
  });
});

describe("one column of 1,5 and 2,5", () => {
  it("stays one column", () => {
    const { data, ds } = come("Wert\n1,5\n2,5\n3,75");
    expect(data.cells).toEqual([["Wert"], ["1,5"], ["2,5"], ["3,75"]]);
    expect(ds.columns[0].num).toEqual([1.5, 2.5, 3.75]);
  });

  it("needs no header where numbers are written like that", () => {
    const split = (text: string, comma: boolean) => parseDelimited(text, detectDelimiter(text, comma));
    expect(split("1,5\n2,5", true)).toEqual([["1,5"], ["2,5"]]);
    expect(split("1,5\n2,5", false)).toEqual([["1", "5"], ["2", "5"]]);
    expect(split("x,y\n1,5\n2,5", true)).toEqual([["x", "y"], ["1", "5"], ["2", "5"]]);
  });
});

it("semicolons tell that the comma is the decimal mark", () => {
  const text = "Ort;Umsatz\nKiel;1.250\nBonn;2.375";
  expect(arrive(tableOf(text), { style: "dot", order: "mdy" }).ds.columns[1].num).toEqual([1250, 2375]);
});

it("a table in Markdown loses its frame", () => {
  expect(come("| City | Sales |\n| --- | ---: |\n| Oslo | 3 |\n| Rome | 5 |").data.cells).toEqual([["City", "Sales"], ["Oslo", "3"], ["Rome", "5"]]);
});
