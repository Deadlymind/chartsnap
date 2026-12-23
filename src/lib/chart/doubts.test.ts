import { describe, expect, it } from "vitest";
import { doubtsOf } from "./doubts";
import { buildDataset, importGrid, tableOf } from "./parse";
import type { Home } from "./types";

const read = (text: string, home?: Home) => {
  const data = importGrid(tableOf(text).rows, home);
  return { data, ds: buildDataset(data), doubts: doubtsOf(data, buildDataset(data)) };
};

it("1.250 beside 950 is a thousand, and the other reading is one click away", () => {
  const { data, ds, doubts } = read("Ort\tUmsatz\nNord\t1.250\nOst\t950\nWest\t12.400\nSüd\t3.100", { style: "dot", order: "mdy" });
  expect(ds.columns[1].num).toEqual([1250, 950, 12_400, 3100]);
  expect(doubts).toHaveLength(1);
  expect(doubts[0].text).toBe("“1.250” in the table is read as 1250, not as 1.25.");
  expect(doubts[0].other).toBe("Read it as 1.25");
  const other = { ...data, ...doubts[0].wrong };
  expect(buildDataset(other).columns[1].num).toEqual([1.25, 950, 12.4, 3.1]);
  // Once somebody has answered, nobody is asked again.
  for (const answer of [doubts[0].right, doubts[0].wrong]) expect(doubtsOf({ ...data, ...answer }, buildDataset({ ...data, ...answer }))).toEqual([]);
});

it("01/02/2025 may be a day in January or in February", () => {
  const { data, doubts } = read("Day\tVisits\n01/02/2025\t5\n03/04/2025\t6", { style: "dot", order: "dmy" });
  expect(doubts[0].text).toBe("“01/02/2025” in the table is read as 1 Feb 2025, not as 2 Jan 2025.");
  const swapped = buildDataset({ ...data, ...doubts[0].wrong }).columns[0].time.map((time) => new Date(time ?? 0).toISOString().slice(0, 10));
  expect(swapped).toEqual(["2025-01-02", "2025-03-04"]);
});

it("nobody is asked about what the table settles itself", () => {
  expect(read("Day\tVisits\n01/02/2025\t5\n13/02/2025\t6").doubts).toEqual([]);
  expect(read("Ort\tUmsatz\nKiel\t1.250,50\nBonn\t950").doubts).toEqual([]);
});
