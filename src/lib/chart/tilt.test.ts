import { describe, expect, it } from "vitest";
import { seenRatio, tiltedPie } from "./tilt";

const flat = { cx: 100, cy: 100, radius: 80, depth: 30, from: 0 };

describe("a pie lying on its back", () => {
  it("shows every slice at its share when seen from above", () => {
    for (const { share, ink, wall } of tiltedPie([4, 3, 2, 1], { ...flat, tilt: 0 })) {
      expect(ink).toBeCloseTo(share, 9);
      expect(wall).toBe("");
    }
  });

  it("gives its front more ink than it deserves, and the rest less", () => {
    const slices = tiltedPie([1, 1, 1, 1], { ...flat, tilt: 60, from: 45 });
    expect(slices.reduce((sum, slice) => sum + slice.ink, 0)).toBeCloseTo(1, 6);
    // From 45 to 135 degrees lies the front.
    expect(slices[0].ink).toBeGreaterThan(0.3);
    expect(slices[2].ink).toBeLessThan(0.25);
    expect(slices[2].wall).toBe("");
  });
});

it("a cut axis makes a small difference look large", () => {
  expect(seenRatio(95, 98, 0)).toBeCloseTo(98 / 95, 9);
  expect(seenRatio(95, 98, 94)).toBeCloseTo(4, 9);
});
