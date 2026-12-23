import { describe, expect, it } from "vitest";
import { extent, findCrossings, findOutliers, findShift, fitLine, isScale, longestRun, median, movingAverage, quantile } from "./stats";

it("finds the middle and the quarters", () => {
  expect(median([5, 1, 3])).toBe(3);
  expect(median([4, 1, 3, 2])).toBe(2.5);
  expect(quantile([0, 10, 20, 30, 40], 0.25)).toBe(10);
  expect(quantile([], 0.5)).toBe(0);
});

it("measures very long lists", () => {
  const long = Array.from({ length: 300_000 }, (_, i) => (i === 7 ? null : i));
  expect(extent(long)).toEqual([0, 299_999]);
});

it("tells a scale from a measurement", () => {
  expect(isScale([0, 0.1, 0.2, 0.3, 0.4])).toBe(true);
  expect(isScale([2019, 2020, 2022, 2025])).toBe(true);
  expect(isScale([50, 40, 30, 20])).toBe(true);
  expect(isScale([10, 15, 30, 40, 45])).toBe(false);
  expect(isScale([3, 5])).toBe(false);
  expect(isScale([7, 7, 7, 7])).toBe(false);
  expect(isScale([])).toBe(false);
});

describe("the straight line", () => {
  it("is exact on points that lie on one", () => {
    const line = fitLine([1, 2, 3, 4], [5, 7, 9, 11]);
    expect(line?.slope).toBeCloseTo(2, 10);
    expect(line?.intercept).toBeCloseTo(3, 10);
    expect(line?.r2).toBeCloseTo(1, 10);
  });

  it("agrees with a fit worked out by hand", () => {
    // Means 3 and 4, sum of products 6, sum of squares 10: slope 0.6, intercept 2.2, r² 36 / (10 × 6).
    const line = fitLine([1, 2, 3, 4, 5], [2, 4, 5, 4, 5]);
    expect(line?.slope).toBeCloseTo(0.6, 10);
    expect(line?.intercept).toBeCloseTo(2.2, 10);
    expect(line?.r2).toBeCloseTo(0.6, 10);
  });

  it("does not exist for one point or a wall of points", () => {
    expect(fitLine([1], [2])).toBeNull();
    expect(fitLine([3, 3, 3], [1, 2, 3])).toBeNull();
  });
});

it("averages the values up to each point", () => {
  expect(movingAverage([1, 2, 3, 4, 5], 3)).toEqual([null, null, 2, 3, 4]);
  // A gap is stepped over: a 2-point average is one of two points, (1 + 3) / 2 and (3 + 5) / 2.
  expect(movingAverage([1, null, 3, 5], 2)).toEqual([null, null, 2, 4]);
});

describe("finding what is special", () => {
  it("cuts a series where its level changes", () => {
    const shift = findShift([42, 38, 45, 81, 88, 79, 92, 86]);
    expect(shift?.at).toBe(3);
    expect(shift?.before).toBeCloseTo(41.67, 2);
    expect(shift?.after).toBeCloseTo(85.2, 10);
    expect(findShift([5, 5, 5, 5])).toBeNull();
  });

  it("finds values far from the rest, and none in a calm row", () => {
    expect(findOutliers([10, 11, 9, 10, 12, 60, 11])[0]?.index).toBe(5);
    expect(findOutliers([10, 11, 9, 10, 12, 11])).toEqual([]);
    expect(findOutliers([3, 3, 3, 3, 3])).toEqual([]);
  });

  it("finds the longest climb", () => {
    expect(longestRun([3, 1, 2, 4, 7, 6])).toEqual({ from: 1, to: 4, up: true });
    expect(longestRun([5, 5, 5])).toBeNull();
  });

  it("finds where one line passes another, ties and gaps included", () => {
    expect(findCrossings([1, 2, 5, 6], [3, 3, 3, 3])).toEqual([{ at: 2, up: true }]);
    expect(findCrossings([1, 3, 5], [3, 3, 3])).toEqual([{ at: 2, up: true }]);
    expect(findCrossings([1, null, 5, 1], [3, 3, 3, 3])).toEqual([{ at: 2, up: true }, { at: 3, up: false }]);
  });
});
