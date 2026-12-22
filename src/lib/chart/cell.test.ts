import { describe, expect, it } from "vitest";
import { readCell } from "./cell";

describe("a single cell", () => {
  it.each([
    ["1.250,50 €", "number", "1,250.50 €"],
    ["(340)", "number", "\u2212340"],
    ["4.1M", "number", "4,100,000"],
    ["$ -", "number", "0"],
    ["£3.2k", "number", "£3,200"],
    ["14.03.25", "date", "14 Mar 2025"],
    ["Q3 2025", "date", "1 Jul 2025"],
    ["n/a", "gap", "a gap"],
    ["SKU 12", "name", "a name"],
    ["10 MAY", "name", "a name"],
  ])("%s", (raw, kind, text) => {
    expect(readCell(raw, "en")).toEqual({ kind, text });
  });
});
