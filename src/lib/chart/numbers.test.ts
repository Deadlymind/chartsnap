import { describe, expect, it } from "vitest";
import { isBlank, parseNumber, readNotation, readTyped, separatorsIn } from "./numbers";
import type { NumberStyle } from "./types";

const value = (text: string, style: NumberStyle = "dot") => parseNumber(text, style)?.value ?? null;
const notation = (cells: string[], home?: NumberStyle) => readNotation(cells.map((cell) => [cell]), home);

describe("a number", () => {
  it("is read the way India writes it", () => {
    expect(["₹12,34,567", "₹1,20,000.50", "Rs. 5,000", "3 lakh", "2.5 crore"].map((text) => value(text))).toEqual([1_234_567, 120_000.5, 5000, 300_000, 25_000_000]);
  });

  it("is read the way Germany, Switzerland and France write it", () => {
    expect(["1.234,56 €", "1,2 Mio. €", "3 Tsd.", "3 Mrd. €", "1.234,56-"].map((text) => value(text, "comma"))).toEqual([1234.56, 1_200_000, 3000, 3_000_000_000, -1234.56]);
    expect(["Fr. 1'234.50", "1'234.–", "1’234’567.–", "CHF 12.–"].map((text) => value(text))).toEqual([1234.5, 1234, 1_234_567, 12]);
    expect(["1 234,56 €", "1\u202f234\u202f567", "12,5 %", "2,5 millions"].map((text) => value(text, "comma"))).toEqual([1234.56, 1_234_567, 12.5, 2_500_000]);
  });

  it("is read in the digits of other scripts, whatever the table around it does", () => {
    for (const style of ["dot", "comma"] as const) expect(["١٢٣٤", "١٬٢٣٤٫٥", "১২৩", "१२,३४,५६७", "１２３"].map((text) => value(text, style))).toEqual([1234, 1234.5, 123, 1_234_567, 123]);
  });

  it("may have its percent sign in front, as in Turkish", () => {
    expect(["%50", "%12,5", "-%5", "٪٥٠"].map((text) => value(text, "comma"))).toEqual([50, 12.5, -5, 50]);
    expect(parseNumber("%50", "comma")?.suffix).toBe("%");
  });

  it("may be millions with a small m, if it is money", () => {
    expect([value("£4.1m"), value("£850k"), value("$2.5bn")]).toEqual([4_100_000, 850_000, 2_500_000_000]);
    // 4.1 m alone may be a length. The column decides about that.
    expect(parseNumber("4.1m", "dot")).toMatchObject({ value: 4.1, suffix: "m", unit: true });
  });

  it("may carry a unit, but a class at a school is no amount", () => {
    expect(parseNumber("5 kg", "dot")).toMatchObject({ value: 5, suffix: " kg", unit: true });
    expect(parseNumber("-3 °C", "dot")).toMatchObject({ value: -3, suffix: " °C" });
    expect([value("5A"), value("16b"), value("10 MAY")]).toEqual([null, null, null]);
  });
});

it("cells without a number are known in several languages", () => {
  expect(["", "–", "n/a", "k.A.", "#DIV/0!", "#NV", "null", "…"].every(isBlank)).toBe(true);
  expect(["0", "closed", "none"].some(isBlank)).toBe(false);
});

describe("the decimal mark of a table", () => {
  it("is settled by the numbers that can only be read one way", () => {
    expect(notation(["1.250", "2,5"])).toEqual({ style: "comma", open: null });
    expect(notation(["1,250", "2.5"])).toEqual({ style: "dot", open: null });
    // Of 1.250 beside 950 only the thousands make sense, but it stays a question outside Germany.
    expect(notation(["1.250", "950", "12.400"], "dot")).toEqual({ style: "comma", open: "1.250" });
  });

  it("is that of the visitor's place when nothing settles it, and says so", () => {
    expect(notation(["1.250", "2.375"], "comma")).toEqual({ style: "comma", open: null });
    expect(notation(["1.250", "2.375"], "dot")).toEqual({ style: "dot", open: "1.250" });
    expect(notation(["1,250", "2,375"], "dot")).toEqual({ style: "dot", open: null });
    expect(notation(["1,250", "2,375"], "comma")).toEqual({ style: "comma", open: "1,250" });
  });
});

it("a typed limit means what the axis says", () => {
  expect(["4,000", "4000", "0,5", "1,234.5"].map((text) => readTyped(text, "dot"))).toEqual([4000, 4000, 0.5, 1234.5]);
  expect(["4.000", "1.000", "0.5", "1.234,5"].map((text) => readTyped(text, "comma"))).toEqual([4000, 1000, 0.5, 1234.5]);
  expect(readTyped("high", "dot")).toBeNull();
});

it("a table shows how it separates its numbers", () => {
  const marks = (cell: string, style: NumberStyle = "dot") => separatorsIn([["Name", cell]], style);
  expect(marks("1.250,50 €", "comma")).toBe("1.234,5");
  expect(marks("1 250,5", "comma")).toBe("1 234,5");
  expect(marks("1'250")).toBe("1\u2019234.5");
  expect(marks("12,34,567")).toBe("12,34,567.8");
  expect(marks("1250")).toBeNull();
});
