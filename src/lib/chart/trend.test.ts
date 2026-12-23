import { describe, expect, it } from "vitest";
import { defaultSpec } from "./types";
import { digits, trendOf } from "./trend";

const { number } = defaultSpec();
const linear = { trend: "linear", window: 3, number } as const;

describe("a trend line", () => {
  it("through points on a line gives that line", () => {
    const trend = trendOf(linear, "number", [0, 1, 2, 3], [14, 17.2, 20.4, 23.6]);
    expect(trend?.equation).toBe("y = 3.2x + 14, R² 1.00");
    expect(trend?.text).toBe("y = 3.2x + 14, R² 1.00");
    expect(trend?.values.map((v) => Math.round((v ?? 0) * 10) / 10)).toEqual([14, 17.2, 20.4, 23.6]);
  });

  it("speaks of months when the dates are months", () => {
    const months = [0, 1, 2, 3, 4, 5].map((month) => Date.UTC(2025, month, 1));
    const trend = trendOf(linear, "date", months, [10, 20, 30, 40, 50, 60]);
    expect(trend?.text).toBe("+10 a month, R² 1.00");
    expect(trend?.equation).toBe("y = 10x + 10, R² 1.00");
    expect(trend?.meaning).toBe("x counts the months since the first date.");
  });

  it("counts days that lie unevenly by the calendar", () => {
    // Days 0, 1, 4 and 10 after the first, on the line 4x + 10.
    const days = [1, 2, 5, 11].map((day) => Date.UTC(2025, 0, day));
    const trend = trendOf(linear, "date", days, [10, 14, 26, 50]);
    expect(trend?.equation).toBe("y = 4x + 10, R² 1.00");
    expect(trend?.text).toBe("+4 a day, R² 1.00");
    expect(trend?.values.map((v) => Math.round(v ?? 0))).toEqual([10, 14, 26, 50]);
  });

  it("agrees with a fit worked out by hand", () => {
    // Means 4 and 176 / 7, products −419, squares 28 and 8500.857: slope −14.96, start 85, R² 419² / (28 × 8500.857) = 0.7376.
    const trend = trendOf(linear, "step", [1, 2, 3, 4, 5, 6, 7], [100, 50, 20, 5, 1, 0, 0]);
    expect(trend?.line?.slope).toBeCloseTo(-419 / 28, 9);
    expect(trend?.line?.intercept).toBeCloseTo(85, 9);
    expect(trend?.line?.r2).toBeCloseTo(0.7376, 4);
    expect(trend?.equation).toBe("y = \u221215x + 85, R² 0.74");
  });

  it("says nothing about the fit of a flat row", () => {
    expect(trendOf(linear, "step", [1, 2, 3], [0.1, 0.1, 0.1])).toMatchObject({ equation: "y = 0.1", text: "0 per step" });
  });

  it("uses a real minus and leaves gaps alone", () => {
    const trend = trendOf(linear, "step", [1, 2, 3, 4], [6, null, 2, 0]);
    expect(trend?.equation).toBe("y = \u22122x + 8, R² 1.00");
    expect(trend?.values[1]).toBeCloseTo(4, 9);
    expect(trendOf(linear, "step", [1, 2, 3], [5, null, 3])).toBeNull();
  });

  it("can be the average of the last few points", () => {
    const trend = trendOf({ trend: "average", window: 3, number }, "step", [1, 2, 3, 4], [3, 6, 9, 12]);
    expect(trend?.values).toEqual([null, null, 6, 9]);
    expect(trend?.text).toBe("3-point average");
    expect(trendOf({ ...linear, trend: "none" }, "step", [1, 2, 3], [1, 2, 3])).toBeNull();
  });

  it("is written with as many digits as one needs to use it", () => {
    expect(digits(0.000123456, number)).toBe("0.000123");
    expect(digits(3.14159, number)).toBe("3.14");
    expect(digits(271.828, number)).toBe("271.8");
    expect(digits(48213.4, number)).toBe("48,213");
    expect(digits(0, number)).toBe("0");
  });
});
