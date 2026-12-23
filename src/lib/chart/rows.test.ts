import { describe, expect, it } from "vitest";
import { buildDataset, importGrid, tableOf } from "./parse";
import { choicesOf, keyOf, rowsOf, tailOf } from "./rows";

const columns = (text: string) => buildDataset(importGrid(tableOf(text).rows)).columns;

describe("rows with the same name", () => {
  it("take the year or the word that stands beside them", () => {
    expect(columns("Year\tMonth\tVisits\n2024\tJan\t1\n2024\tFeb\t2\n2025\tJan\t3")[1].ids).toEqual(["Jan 2024", "Feb", "Jan 2025"]);
    expect(columns("Shop\tFruit\tSold\nNorth\tPears\t1\nNorth\tPlums\t2\nSouth\tPears\t3")[0].ids).toEqual(["North (Pears)", "North (Plums)", "South"]);
  });

  it("are numbered when nothing tells them apart, and never get a name that is taken", () => {
    const [cities] = columns("City\tSold\nLeeds\t30\nYork\t20\nLeeds\t10");
    expect(cities.ids).toEqual(["Leeds (1)", "York", "Leeds (2)"]);
    expect(cities.doubles).toBe(true);
    expect([keyOf(cities, 2), tailOf(cities, 2), tailOf(cities, 1)]).toEqual(["Leeds (2)", " (2)", ""]);
    expect(columns("City\tSold\nLeeds\t30\nLeeds\t10\nLeeds (1)\t5")[0].ids).toEqual(["Leeds (2)", "Leeds (3)", "Leeds (1)"]);
  });

  it("are all meant by a name from an older chart", () => {
    const [cities] = columns("City\tSold\nLeeds\t30\nYork\t20\nLeeds\t10");
    expect(rowsOf(cities, 3, ["Leeds"])).toEqual([0, 2]);
    expect(rowsOf(cities, 3, ["Leeds (2)"])).toEqual([2]);
    expect(rowsOf(cities, 3, [" york", "Paris"])).toEqual([1]);
    expect(rowsOf(null, 3, ["2"])).toEqual([1]);
  });
});

it("a list of rows holds the chosen ones, however long the table is", () => {
  const [names] = columns(`Name\tSold\n${Array.from({ length: 900 }, (_, i) => `Shop ${i + 1}\t${i}`).join("\n")}`);
  const list = choicesOf(names, 900, ["Shop 850"]);
  expect(list).toHaveLength(401);
  expect(list.at(-1)).toEqual({ key: "Shop 850", label: "Shop 850" });
});
