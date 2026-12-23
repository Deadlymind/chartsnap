import { describe, expect, it } from "vitest";
import { fitText, formatValue, honestShare, niceScale, niceScaleFixed, pinScale, shareDecimals, snugScale, stepDecimals } from "./format";
import type { NumberFormat } from "./types";

const plain: NumberFormat = { decimals: "auto", separators: "1,234.5", prefix: "", suffix: "", compact: "auto" };
const short = (v: number, step?: number) => formatValue(v, plain, { decimals: 0, compact: true, step });

describe("printing numbers", () => {
  it("groups thousands the way it is asked to", () => {
    const print = (separators: NumberFormat["separators"]) => formatValue(1234567.5, { ...plain, separators }, { decimals: 1, compact: false });
    expect(print("1,234.5")).toBe("1,234,567.5");
    expect(print("1.234,5")).toBe("1.234.567,5");
    expect(print("1 234,5")).toBe("1\u202f234\u202f567,5");
    expect(print("1234.5")).toBe("1234567.5");
    expect(print("1\u2019234.5")).toBe("1\u2019234\u2019567.5");
    expect(print("12,34,567.8")).toBe("12,34,567.5");
  });

  it("shortens large numbers without inventing 1,000k", () => {
    expect([950, 1200, 12_400, 999_499, 999_950, 1_000_000, 2_350_000, 999_999_999, 4.1e12].map((v) => short(v))).toEqual(["950", "1.2k", "12.4k", "999k", "1M", "1M", "2.35M", "1B", "4.1T"]);
  });

  it("keeps the decimals that a small axis step needs", () => {
    expect([1000, 1005, 1010].map((v) => short(v, 5))).toEqual(["1k", "1.005k", "1.01k"]);
  });

  it("puts the minus in front of the currency and drops it from zero", () => {
    expect(formatValue(-1200, plain, { decimals: 0, compact: false, prefix: "$" })).toBe("\u2212$1,200");
    expect(formatValue(-0.001, plain, { decimals: 1, compact: false })).toBe("0.0");
    expect(formatValue(Number.NaN, plain, { decimals: 1, compact: false })).toBe("");
  });
});

describe("axes", () => {
  it("covers the values with round steps", () => {
    for (const [min, max] of [[0, 92], [38, 92], [-980, 1340], [0.001, 0.0042], [1e15, 1e15 + 1], [5, 5], [0, 0], [-3, -3]]) {
      const scale = niceScale(min, max, 5);
      expect(scale.min, `${min} to ${max}`).toBeLessThanOrEqual(min);
      expect(scale.max, `${min} to ${max}`).toBeGreaterThanOrEqual(max);
      expect(scale.ticks.length).toBeGreaterThan(1);
      expect(scale.ticks.length).toBeLessThan(14);
    }
    expect(niceScale(0, 92, 5).ticks).toEqual([0, 20, 40, 60, 80, 100]);
  });

  it("counts whole things in whole steps", () => {
    expect(niceScale(0, 9, 4).ticks).toEqual([0, 2.5, 5, 7.5, 10]);
    expect(niceScale(0, 9, 4, true).ticks).toEqual([0, 2, 4, 6, 8, 10]);
    expect(niceScale(0, 1, 5, true).ticks).toEqual([0, 1]);
    expect(niceScale(0, 95, 4, true).ticks).toEqual([0, 25, 50, 75, 100]);
    expect(pinScale(niceScale(0, 3, 4, true), 0.2, 0.8, 3, true).ticks.length).toBeGreaterThan(1);
  });

  it("survives numbers that are not finite", () => {
    expect(niceScale(Number.NaN, Infinity, 5).ticks.every(Number.isFinite)).toBe(true);
    expect(niceScaleFixed(-Infinity, 3, 4).ticks).toHaveLength(5);
  });

  it("pins its ends, unless that would turn it over", () => {
    const scale = niceScale(0, 92, 5);
    expect(pinScale(scale, 10, 60, 5)).toMatchObject({ min: 10, max: 60 });
    expect(pinScale(scale, 200, null, 5)).toBe(scale);
  });

  it("gives a second axis the same number of steps", () => {
    const scale = niceScaleFixed(0.2, 0.38, 6);
    expect(scale.ticks).toHaveLength(7);
    expect(scale.max).toBeGreaterThanOrEqual(0.38);
  });

  it("cuts an empty top off a small panel, never the data", () => {
    const scale = snugScale(niceScale(0, 210, 3), 0, 210);
    expect(scale.max).toBeGreaterThanOrEqual(210);
    expect(scale.max).toBeLessThan(300);
  });

  it("does not round nearly all to all, or a crumb to nothing", () => {
    expect(honestShare(99.75, 0)).toEqual({ pct: 99.75, decimals: 1 });
    expect(honestShare(99.98, 0)).toEqual({ pct: 99.9, decimals: 1 });
    expect(honestShare(100, 0)).toEqual({ pct: 100, decimals: 0 });
    expect(honestShare(0.004, 1)).toEqual({ pct: 0.004, decimals: 3 });
    expect(honestShare(42.3, 0)).toEqual({ pct: 42.3, decimals: 0 });
  });

  it("prints shares of one whole so that they add up", () => {
    // Eight times 13 would be 104, eight times 12.5 is 100.
    expect(shareDecimals(Array.from({ length: 8 }, () => 12.5))).toBe(1);
    expect(shareDecimals([50, 25, 25])).toBe(0);
    // Three thirds never do, with or without a decimal.
    expect(shareDecimals([100 / 3, 100 / 3, 100 / 3])).toBe(0);
  });

  it("calls a fit perfect only when it is", () => {
    expect([1, 0.996, -0.9996, 0.99999, 0.5].map((r) => fitText(r, plain))).toEqual(["1.00", "0.996", "\u22120.9996", "0.9999", "0.50"]);
  });

  it("counts the decimals of a step", () => {
    expect([1, 20, 0.5, 0.25, 0.001].map(stepDecimals)).toEqual([0, 0, 1, 2, 3]);
  });
});
