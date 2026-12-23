import { expect, it } from "vitest";
import { homeOf, separatorsOf } from "./home";

it("a place has its habits for numbers and dates", () => {
  expect(homeOf("en-GB")).toEqual({ style: "dot", order: "dmy" });
  expect(homeOf("en-US")).toEqual({ style: "dot", order: "mdy" });
  expect(homeOf("de-DE")).toEqual({ style: "comma", order: "dmy" });
  expect(homeOf("de-CH")).toEqual({ style: "dot", order: "dmy" });
  // Where the year comes first, 03/04/2025 is a foreign date.
  expect(homeOf("ja-JP")).toEqual({ style: "dot", order: undefined });
  expect(["en-GB", "de-DE", "fr-FR", "de-CH", "en-IN"].map((tag) => separatorsOf(tag))).toEqual(["1,234.5", "1.234,5", "1 234,5", "1\u2019234.5", "12,34,567.8"]);
});

it("without a place nothing is guessed", () => {
  expect(homeOf()).toBeUndefined();
  expect(homeOf("no such place")).toBeUndefined();
  expect(separatorsOf("no such place")).toBe("1,234.5");
});
